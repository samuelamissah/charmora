/**
 * Audio encoding utilities: PCM (Float32) → WAV and → MP3.
 *
 * Both encoders are pure functions so they can run inside a Web Worker without
 * touching the DOM. That keeps the UI responsive while exporting long books.
 */

/** Encode interleaved/mono float samples to a 16-bit PCM WAV file. */
export function encodeWav(
  samples: Float32Array,
  sampleRate: number,
  channels = 1,
): Blob {
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };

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

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

/** Convert Float32 [-1,1] samples to Int16 PCM. */
export function floatTo16BitPCM(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/**
 * Streaming MP3 encoder built on lamejs.
 *
 * `encodeMp3` accepts an iterable of Float32 chunks so we can stream an entire
 * audiobook through it with constant memory. Returns Blob parts.
 */
export async function encodeMp3(
  chunks: Iterable<Float32Array> | AsyncIterable<Float32Array>,
  sampleRate: number,
  kbps = 128,
  onProgress?: (encodedSamples: number) => void,
): Promise<Blob> {
  const lamejs = await import("@breezystack/lamejs");
  const Mp3Encoder = (lamejs as unknown as { Mp3Encoder: new (channels: number, sampleRate: number, kbps: number) => Mp3EncoderLike }).Mp3Encoder;
  const encoder = new Mp3Encoder(1, sampleRate, kbps);

  const parts: BlobPart[] = [];
  const blockSize = 1152;
  let pending = new Int16Array(0);
  let encoded = 0;

  const flushPending = (isFinal: boolean) => {
    let offset = 0;
    while (pending.length - offset >= blockSize) {
      const block = pending.subarray(offset, offset + blockSize);
      const buffer = encoder.encodeBuffer(block);
      if (buffer.length > 0) parts.push(new Uint8Array(buffer));
      offset += blockSize;
      encoded += blockSize;
    }
    if (isFinal) {
      if (offset < pending.length) {
        const tail = encoder.encodeBuffer(pending.subarray(offset));
        if (tail.length > 0) parts.push(new Uint8Array(tail));
      }
      const end = encoder.flush();
      if (end.length > 0) parts.push(new Uint8Array(end));
      pending = new Int16Array(0);
    } else {
      pending = pending.slice(offset);
    }
    onProgress?.(encoded);
  };

  for await (const chunk of toAsyncIterable(chunks)) {
    if (chunk.length === 0) continue;
    const pcm = floatTo16BitPCM(chunk);
    const merged = new Int16Array(pending.length + pcm.length);
    merged.set(pending, 0);
    merged.set(pcm, pending.length);
    pending = merged;
    flushPending(false);
  }
  flushPending(true);

  return new Blob(parts, { type: "audio/mpeg" });
}

interface Mp3EncoderLike {
  encodeBuffer(samples: Int16Array): Int8Array;
  flush(): Int8Array;
}

async function* toAsyncIterable(
  input: Iterable<Float32Array> | AsyncIterable<Float32Array>,
): AsyncGenerator<Float32Array> {
  if (Symbol.asyncIterator in Object(input)) {
    yield* input as AsyncIterable<Float32Array>;
  } else {
    yield* input as Iterable<Float32Array>;
  }
}

/**
 * Resample mono Float32 audio between sample rates using linear interpolation.
 * Used when mixing chunks produced at different rates or exporting.
 */
export function resample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = toRate / fromRate;
  const length = Math.round(input.length * ratio);
  const output = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const src = i / ratio;
    const idx = Math.floor(src);
    const frac = src - idx;
    const a = input[idx] ?? 0;
    const b = input[idx + 1] ?? a;
    output[i] = a + (b - a) * frac;
  }
  return output;
}

/**
 * Simple pitch shift via resample + time re-stretch (granular). Kept cheap and
 * deterministic because it runs per segment on the main thread.
 * factor > 1 raises pitch, < 1 lowers it.
 */
export function pitchShift(input: Float32Array, factor: number): Float32Array {
  if (Math.abs(factor - 1) < 0.01) return input;
  const ratio = 1 / factor; // resample ratio
  const stretched = resample(input, 1, ratio);
  // Overlap-add to restore original duration.
  const output = new Float32Array(input.length);
  const grain = 1024;
  const hop = Math.round(grain / 2);
  const outHop = Math.round(hop / ratio);
  let outPos = 0;
  let inPos = 0;
  const window = new Float32Array(grain);
  for (let i = 0; i < grain; i += 1) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / grain);
  while (inPos + grain < stretched.length && outPos + grain < output.length) {
    for (let i = 0; i < grain; i += 1) {
      output[outPos + i] += stretched[inPos + i] * window[i];
    }
    inPos += hop;
    outPos += outHop;
  }
  return output;
}
