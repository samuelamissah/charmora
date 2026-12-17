/// <reference lib="webworker" />
/**
 * Streaming audio export worker.
 *
 * Chunks arrive one at a time as they are synthesised and are encoded
 * immediately, so exporting a multi-hour audiobook never holds more than a
 * couple of buffers in memory at once (MP3). WAV necessarily accumulates PCM
 * because the RIFF header needs the final size.
 */
import { encodeWav, floatTo16BitPCM } from "./audio";

type Incoming =
  | { type: "start"; id: number; format: "wav" | "mp3"; sampleRate: number; kbps?: number; gapSeconds?: number }
  | { type: "chunk"; id: number; samples: Float32Array }
  | { type: "finish"; id: number }
  | { type: "cancel"; id: number };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

interface Job {
  format: "wav" | "mp3";
  sampleRate: number;
  gap: Int16Array;
  first: boolean;
  received: number;
  totalSamples: number;
  // mp3
  encoder: Mp3EncoderLike | null;
  leftover: Int16Array;
  parts: BlobPart[];
  cancelled: boolean;
}

interface Mp3EncoderLike {
  encodeBuffer(samples: Int16Array): Int8Array;
  flush(): Int8Array;
}

const jobs = new Map<number, Job>();
const MP3_BLOCK = 1152;

ctx.addEventListener("message", async (event: MessageEvent<Incoming>) => {
  const data = event.data;

  if (data.type === "start") {
    const gapSamples = Math.max(0, Math.round(data.sampleRate * (data.gapSeconds ?? 0)));
    let encoder: Mp3EncoderLike | null = null;
    if (data.format === "mp3") {
      const lamejs = await import("@breezystack/lamejs");
      const Mp3Encoder = (lamejs as unknown as {
        Mp3Encoder: new (channels: number, sampleRate: number, kbps: number) => Mp3EncoderLike;
      }).Mp3Encoder;
      encoder = new Mp3Encoder(1, data.sampleRate, data.kbps ?? 128);
    }
    jobs.set(data.id, {
      format: data.format,
      sampleRate: data.sampleRate,
      gap: new Int16Array(gapSamples),
      first: true,
      received: 0,
      totalSamples: 0,
      encoder,
      leftover: new Int16Array(0),
      parts: [],
      cancelled: false,
    });
    return;
  }

  const job = jobs.get(data.id);
  if (!job) return;

  if (data.type === "cancel") {
    job.cancelled = true;
    jobs.delete(data.id);
    ctx.postMessage({ type: "error", id: data.id, message: "cancelled" });
    return;
  }

  if (data.type === "chunk") {
    if (job.cancelled) return;
    try {
      const pcm = floatTo16BitPCM(data.samples);
      job.received += 1;

      if (job.format === "mp3") {
        const prepend = job.first ? null : job.gap;
        const merged = new Int16Array((prepend?.length ?? 0) + job.leftover.length + pcm.length);
        let offset = 0;
        if (prepend) {
          merged.set(prepend, offset);
          offset += prepend.length;
        }
        merged.set(job.leftover, offset);
        offset += job.leftover.length;
        merged.set(pcm, offset);

        job.totalSamples += merged.length;

        let pos = 0;
        while (merged.length - pos >= MP3_BLOCK) {
          const block = merged.subarray(pos, pos + MP3_BLOCK);
          const out = job.encoder!.encodeBuffer(block);
          if (out.length > 0) job.parts.push(new Uint8Array(out));
          pos += MP3_BLOCK;
        }
        job.leftover = merged.slice(pos);
      } else {
        job.totalSamples += pcm.length + (job.first ? 0 : job.gap.length);
        if (!job.first) job.parts.push(job.gap.slice().buffer as ArrayBuffer);
        job.parts.push(pcm.buffer as ArrayBuffer);
      }

      job.first = false;
      ctx.postMessage({ type: "progress", id: data.id, received: job.received });
    } catch (error) {
      jobs.delete(data.id);
      ctx.postMessage({ type: "error", id: data.id, message: (error as Error).message });
    }
    return;
  }

  if (data.type === "finish") {
    if (job.cancelled) return;
    try {
      if (job.format === "mp3") {
        if (job.leftover.length > 0) {
          const out = job.encoder!.encodeBuffer(job.leftover);
          if (out.length > 0) job.parts.push(new Uint8Array(out));
        }
        const end = job.encoder!.flush();
        if (end.length > 0) job.parts.push(new Uint8Array(end));
        const blob = new Blob(job.parts, { type: "audio/mpeg" });
        jobs.delete(data.id);
        ctx.postMessage({ type: "done", id: data.id, blob, duration: job.totalSamples / job.sampleRate });
      } else {
        const header = wavHeader(job.totalSamples * 2, job.sampleRate, 1);
        const blob = new Blob([header, ...job.parts], { type: "audio/wav" });
        jobs.delete(data.id);
        ctx.postMessage({ type: "done", id: data.id, blob, duration: job.totalSamples / job.sampleRate });
      }
    } catch (error) {
      jobs.delete(data.id);
      ctx.postMessage({ type: "error", id: data.id, message: (error as Error).message });
    }
  }
});

function wavHeader(dataSize: number, sampleRate: number, channels: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);
  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };
  const blockAlign = channels * 2;
  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);
  return buffer;
}

// Keep the non-streaming helper exported for the simple path.
export { encodeWav };
