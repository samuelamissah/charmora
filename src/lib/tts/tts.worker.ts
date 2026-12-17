/// <reference lib="webworker" />
/**
 * Kokoro TTS worker.
 *
 * Runs Kokoro-82M entirely inside a Web Worker so the interface never freezes
 * while a long document is synthesized. The model weights are downloaded once
 * from Hugging Face (public, free, no token) and cached by the browser.
 */
import { KokoroTTS } from "kokoro-js";

type Device = "wasm" | "webgpu" | "cpu";

interface InitMessage {
  type: "init";
  device?: Device;
  dtype?: "fp32" | "fp16" | "q8" | "q4" | "q4f16";
}

interface GenerateMessage {
  type: "generate";
  id: number;
  text: string;
  voice: string;
  speed: number;
}

interface DisposeMessage {
  type: "dispose";
}

type Incoming = InitMessage | GenerateMessage | DisposeMessage;

interface ReadyReply {
  type: "ready";
  device: Device;
  voices: string[];
}

interface ProgressReply {
  type: "progress";
  status: string;
  file?: string;
  progress: number;
  loaded?: number;
  total?: number;
}

interface ResultReply {
  type: "result";
  id: number;
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

interface ErrorReply {
  type: "error";
  id?: number;
  message: string;
}

interface DisposedReply {
  type: "disposed";
}

type Outgoing = ReadyReply | ProgressReply | ResultReply | ErrorReply | DisposedReply;

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let ttsInstance: KokoroTTS | null = null;
let loadingPromise: Promise<KokoroTTS> | null = null;
let currentDevice: Device = "wasm";
let lastProgressPost = 0;
let lastProgressStatus = "";
let lastProgressFile: string | undefined;

function post(message: Outgoing, transfer?: Transferable[]) {
  if (transfer?.length) ctx.postMessage(message, transfer);
  else ctx.postMessage(message);
}

async function detectDevice(preferred?: Device): Promise<Device> {
  if (preferred) return preferred;
  // On phones, WebGPU means the full-precision model (~300 MB) and lots of
  // memory. The 8-bit WebAssembly model (~90 MB) is the better trade there.
  const ua = ctx.navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return "wasm";
  try {
    const nav = ctx.navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } };
    if (nav.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return "webgpu";
    }
  } catch {
    /* ignore */
  }
  return "wasm";
}

async function getModel(device: Device, dtype?: InitMessage["dtype"]): Promise<KokoroTTS> {
  if (ttsInstance) return ttsInstance;
  if (loadingPromise) return loadingPromise;

  currentDevice = device;
  loadingPromise = KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
    dtype: dtype ?? (device === "webgpu" ? "fp32" : "q8"),
    device,
    progress_callback: (info: {
      status: string;
      file?: string;
      progress?: number;
      loaded?: number;
      total?: number;
    }) => {
      // transformers.js reports 0-100 and fires on every network chunk, which
      // can be hundreds of times a second. Normalise to 0-1 and send at most
      // ~6 updates a second (plus every status change) so the page stays smooth.
      const now = performance.now();
      const statusChanged = info.status !== lastProgressStatus || info.file !== lastProgressFile;
      if (!statusChanged && info.status === "progress" && now - lastProgressPost < 160) return;
      lastProgressPost = now;
      lastProgressStatus = info.status;
      lastProgressFile = info.file;
      post({
        type: "progress",
        status: info.status,
        file: info.file,
        progress: Math.min(1, Math.max(0, (info.progress ?? 0) / 100)),
        loaded: info.loaded,
        total: info.total,
      });
    },
  })
    .then((model) => {
      ttsInstance = model;
      return model;
    })
    .finally(() => {
      loadingPromise = null;
    });

  return loadingPromise;
}

ctx.addEventListener("message", async (event: MessageEvent<Incoming>) => {
  const data = event.data;

  if (data.type === "init") {
    try {
      let device = await detectDevice(data.device);
      let model: KokoroTTS;
      try {
        model = await getModel(device, data.dtype);
      } catch (error) {
        if (device !== "webgpu") throw error;
        post({
          type: "progress",
          status: "fallback",
          file: "Switching to WebAssembly",
          progress: 0,
        });
        device = "wasm";
        model = await getModel(device, "q8");
      }
      let voices: string[] = [];
      try {
        // `list_voices` is typed as void in kokoro-js but returns the catalogue
        // at runtime, so we narrow it manually.
        const list = model.list_voices() as unknown as { name: string }[];
        voices = Array.isArray(list) ? list.map((v) => v.name) : [];
      } catch {
        voices = [];
      }
      post({ type: "ready", device, voices });
    } catch (error) {
      post({ type: "error", message: describeError(error) });
    }
    return;
  }

  if (data.type === "generate") {
    try {
      const model = await getModel(currentDevice);
      const audio = await model.generate(data.text, {
        voice: data.voice as never,
        speed: data.speed,
      });
      const samples = audio.audio instanceof Float32Array ? audio.audio : new Float32Array(audio.audio as ArrayLike<number>);
      const sampleRate = audio.sampling_rate ?? 24000;
      post(
        {
          type: "result",
          id: data.id,
          samples,
          sampleRate,
          duration: samples.length / sampleRate,
        },
        [samples.buffer],
      );
    } catch (error) {
      post({ type: "error", id: data.id, message: describeError(error) });
    }
    return;
  }

  if (data.type === "dispose") {
    ttsInstance = null;
    post({ type: "disposed" });
  }
});

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return "Unknown synthesis error";
  }
}
