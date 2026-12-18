/**
 * Client wrapper around the Kokoro synthesis worker.
 *
 * The worker is created lazily and reused for the whole session. Requests are
 * matched to replies by incrementing id, so multiple synthesis jobs can be
 * pipelined without blocking one another.
 */
import type { TtsEngineId } from "@/lib/types";
import { SerialQueue, type QueueOptions } from "./queue";

export interface ModelProgress {
  status: string;
  file?: string;
  progress: number;
  loaded?: number;
  total?: number;
}

export interface SynthesisResult {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

interface PendingRequest {
  resolve: (value: SynthesisResult) => void;
  reject: (reason: Error) => void;
}

type WorkerMessage =
  | { type: "ready"; device: string; voices: string[] }
  | { type: "progress"; status: string; file?: string; progress: number; loaded?: number; total?: number }
  | { type: "result"; id: number; samples: Float32Array; sampleRate: number; duration: number }
  | { type: "error"; id?: number; message: string }
  | { type: "disposed" };

export class KokoroEngine {
  /**
   * Give up only when the download has made no progress for this long. A slow
   * phone connection can take many minutes for the whole model, and that's fine.
   */
  private static readonly INIT_STALL_MS = 90_000;
  private initWorker: Worker | null = null;
  readonly id: TtsEngineId = "kokoro";
  private worker: Worker | null = null;
  private ready = false;
  private readyPromise: Promise<{ device: string; voices: string[] }> | null = null;
  private readyResolve: ((v: { device: string; voices: string[] }) => void) | null = null;
  private readyReject: ((e: Error) => void) | null = null;
  private initTimeout: ReturnType<typeof setTimeout> | null = null;
  private onProgress: ((p: ModelProgress) => void) | null = null;
  private pending = new Map<number, PendingRequest>();
  private nextId = 1;
  device = "wasm";

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("./tts.worker.ts", import.meta.url), { type: "module" });
    this.worker = worker;
    worker.addEventListener("message", (event: MessageEvent<WorkerMessage>) => this.handle(event.data));
    worker.addEventListener("error", (event) => {
      if (this.worker !== worker) return;
      const message = event.message || "The synthesis worker crashed.";
      this.failInitialization(new Error(message), worker);
      for (const req of this.pending.values()) req.reject(new Error(message));
      this.pending.clear();
    });
    return worker;
  }

  private handle(message: WorkerMessage) {
    switch (message.type) {
      case "progress":
        this.armStallTimer();
        this.onProgress?.({
          status: message.status,
          file: message.file,
          progress: message.progress,
          loaded: message.loaded,
          total: message.total,
        });
        break;
      case "ready":
        this.ready = true;
        this.device = message.device;
        this.readyResolve?.({ device: message.device, voices: message.voices });
        this.onProgress?.({ status: "ready", progress: 1 });
        this.clearInitialization();
        break;
      case "result": {
        const req = this.pending.get(message.id);
        if (req) {
          this.pending.delete(message.id);
          req.resolve({
            samples: message.samples,
            sampleRate: message.sampleRate,
            duration: message.duration,
          });
        }
        break;
      }
      case "error": {
        if (message.id !== undefined) {
          const req = this.pending.get(message.id);
          if (req) {
            this.pending.delete(message.id);
            req.reject(new Error(message.message));
          }
        } else {
          this.failInitialization(new Error(message.message));
        }
        break;
      }
      default:
        break;
    }
  }

  /** Load the model. Resolves once weights are in memory and voices are known. */
  init(onProgress?: (p: ModelProgress) => void): Promise<{ device: string; voices: string[] }> {
    if (this.ready) return Promise.resolve({ device: this.device, voices: [] });
    if (this.readyPromise) return this.readyPromise;
    this.onProgress = onProgress ?? null;
    const worker = this.ensureWorker();
    this.readyPromise = new Promise((resolve, reject) => {
      this.readyResolve = resolve;
      this.readyReject = reject;
    });
    this.initWorker = worker;
    this.armStallTimer();
    worker.postMessage({ type: "init" });
    return this.readyPromise;
  }

  private armStallTimer() {
    const worker = this.initWorker;
    if (!worker || this.ready) return;
    if (this.initTimeout) clearTimeout(this.initTimeout);
    this.initTimeout = setTimeout(() => {
      this.failInitialization(
        new Error("The voice download stalled. Check your connection; it carries on from where it stopped."),
        worker,
      );
    }, KokoroEngine.INIT_STALL_MS);
  }

  private clearInitialization() {
    this.initWorker = null;
    if (this.initTimeout) clearTimeout(this.initTimeout);
    this.initTimeout = null;
    this.readyPromise = null;
    this.readyResolve = null;
    this.readyReject = null;
  }

  private failInitialization(error: Error, worker?: Worker) {
    this.readyReject?.(error);
    this.ready = false;
    this.clearInitialization();
    if (worker) {
      worker.terminate();
      if (this.worker === worker) this.worker = null;
    }
  }

  isReady(): boolean {
    return this.ready;
  }

  private queue = new SerialQueue();

  /**
   * Generate speech for one sentence. Requests run one at a time, most urgent
   * (lowest priority) first, so read-ahead never slows down the sentence the
   * listener is waiting for.
   */
  synthesize(text: string, voice: string, speed: number, options: QueueOptions = {}): Promise<SynthesisResult> {
    return this.queue.add(() => {
      const worker = this.ensureWorker();
      const id = this.nextId++;
      return new Promise<SynthesisResult>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        worker.postMessage({ type: "generate", id, text, voice, speed });
      });
    }, options);
  }

  dispose(): void {
    this.worker?.postMessage({ type: "dispose" });
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.clearInitialization();
    this.pending.clear();
    this.queue.clear();
  }
}

let sharedEngine: KokoroEngine | null = null;

export function getKokoroEngine(): KokoroEngine {
  if (!sharedEngine) sharedEngine = new KokoroEngine();
  return sharedEngine;
}
