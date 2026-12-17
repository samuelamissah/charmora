/**
 * Main-thread client for the streaming export worker.
 *
 * Usage:
 *   const exporter = createAudioExporter({ format: "mp3", sampleRate: 24000 });
 *   for await (const chunk of chunks) exporter.addChunk(chunk.samples);
 *   const { blob, duration } = await exporter.finish();
 */
import { downloadBlob } from "@/lib/utils";

export interface EncodeResult {
  blob: Blob;
  duration: number;
}

export interface ExporterOptions {
  format: "wav" | "mp3";
  sampleRate: number;
  kbps?: number;
  gapSeconds?: number;
  onProgress?: (chunksEncoded: number) => void;
}

export interface AudioExporter {
  addChunk(samples: Float32Array): void;
  finish(): Promise<EncodeResult>;
  cancel(): void;
  readonly chunks: number;
}

export function createAudioExporter(options: ExporterOptions): AudioExporter {
  const worker = new Worker(new URL("./encode.worker.ts", import.meta.url), { type: "module" });
  const id = Math.floor(Math.random() * 1e9);
  let chunks = 0;
  let settled = false;

  let resolveFinish: (value: EncodeResult) => void = () => {};
  let rejectFinish: (reason: Error) => void = () => {};
  const done = new Promise<EncodeResult>((resolve, reject) => {
    resolveFinish = resolve;
    rejectFinish = reject;
  });
  // A cancel before finish() is called would otherwise surface as an unhandled rejection.
  done.catch(() => {});

  worker.addEventListener("message", (event: MessageEvent) => {
    const data = event.data;
    if (data.id !== id) return;
    if (data.type === "progress") {
      options.onProgress?.(data.received as number);
    } else if (data.type === "done") {
      settled = true;
      worker.terminate();
      resolveFinish({ blob: data.blob as Blob, duration: data.duration as number });
    } else if (data.type === "error") {
      settled = true;
      worker.terminate();
      rejectFinish(new Error(data.message || "Export failed"));
    }
  });

  worker.addEventListener("error", (event) => {
    if (!settled) {
      settled = true;
      rejectFinish(new Error(event.message || "Export worker crashed"));
    }
  });

  worker.postMessage({
    type: "start",
    id,
    format: options.format,
    sampleRate: options.sampleRate,
    kbps: options.kbps ?? 128,
    gapSeconds: options.gapSeconds ?? 0,
  });

  return {
    addChunk(samples: Float32Array) {
      if (settled) return;
      chunks += 1;
      // Copy so the caller keeps ownership of its buffer for playback caching.
      const copy = samples.slice();
      worker.postMessage({ type: "chunk", id, samples: copy }, [copy.buffer]);
    },
    finish() {
      worker.postMessage({ type: "finish", id });
      return done;
    },
    cancel() {
      if (settled) return;
      worker.postMessage({ type: "cancel", id });
      settled = true;
      worker.terminate();
      rejectFinish(new Error("Export cancelled"));
    },
    get chunks() {
      return chunks;
    },
  };
}

export function downloadAudio(blob: Blob, filename: string): void {
  downloadBlob(blob, filename);
}
