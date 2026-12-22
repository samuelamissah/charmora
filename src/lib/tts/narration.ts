/**
 * NarrationController — orchestrates text-to-speech synthesis and playback.
 *
 * Design goals:
 *  • Never block the UI: synthesis runs in a Web Worker (Kokoro) or off-thread
 *    (Web Speech), and audio is scheduled through the Web Audio API.
 *  • Stream, don't buffer: segments are synthesised on demand with a small
 *    read-ahead window, so a 300-page book plays in constant memory.
 *  • Resume-friendly: playback position is a segment index, which is cheap to
 *    persist to localStorage.
 */
import type { SpeechSegment, SynthesisSettings } from "@/lib/types";
import { pitchShift } from "./audio";
import { KokoroEngine, type ModelProgress } from "./engine";
import { getKokoroEngine } from "./engine";
import { GroqVoiceError, synthesizeGroq } from "./groq-voice";
import { endsInsideQuote, hasDialogue, splitDialogue } from "./dialogue";
import type { QueueOptions } from "./queue";
import { backoff, isNetworkError, isOffline } from "@/lib/net";
import {
  cancelWebSpeech,
  isWebSpeechSupported,
  pauseWebSpeech,
  resumeWebSpeech,
  speak,
} from "./webspeech";

export type NarrationState = "idle" | "loading" | "ready" | "playing" | "paused" | "error";

export interface NarrationCallbacks {
  onState?: (state: NarrationState, message?: string) => void;
  onSegment?: (index: number) => void;
  onProgress?: (info: { currentTime: number; duration: number; segmentProgress: number }) => void;
  onModelProgress?: (progress: ModelProgress) => void;
  onSynthesis?: (info: { done: number; total: number }) => void;
  onError?: (message: string) => void;
  /** The listener keeps waiting for sentences: this device generates speech slower than it plays. */
  onSlow?: () => void;
  /** The Cloud voice's daily allowance ran out while reading sentence `index`. */
  onCloudLimit?: (index: number) => void;
  /** The voice started or stopped speaking (for ducking background music). */
  onSpeech?: (speaking: boolean) => void;
}

interface CachedAudio {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

/** Sentences generated ahead of the one playing, so there's no wait between them. */
const READ_AHEAD = 4;
/** Sentences kept behind the current one, for instant "previous sentence". */
const KEEP_BEHIND = 3;

export class NarrationController {
  private engine: KokoroEngine = getKokoroEngine();
  private audioCtx: AudioContext | null = null;
  /** Where synthesized audio goes: the speakers, or a media element on phones. */
  private output: AudioNode | null = null;
  /** Plays the Web Audio output on phones so it keeps going when the screen locks. */
  private mediaEl: HTMLAudioElement | null = null;
  private elapsedInSegment = 0;
  /** Real durations of generated sentences; kept after their audio is freed. */
  private durations = new Map<number, number>();
  /** Bumped whenever cached audio becomes stale, so late results are discarded. */
  private generation = 0;
  private source: AudioBufferSourceNode | null = null;
  private segments: SpeechSegment[] = [];
  private settings: SynthesisSettings;
  private callbacks: NarrationCallbacks = {};
  private cache = new Map<number, CachedAudio>();
  private inflight = new Map<number, Promise<CachedAudio>>();
  /** Cancels a queued sentence that is no longer needed (after a jump). */
  private aborts = new Map<number, AbortController>();
  /** How often playback had to wait for speech; used to suggest a faster voice. */
  private stalls = 0;
  private slowReported = false;
  private index = 0;
  private state: NarrationState = "idle";
  private token = 0;
  private startedAt = 0;
  private elapsedBeforeSegment = 0;
  private modelLoading: Promise<void> | null = null;
  private utterance: SpeechSynthesisUtterance | null = null;
  /** Master volume, used by the sleep timer's fade-out. */
  private gain: GainNode | null = null;
  private volume = 1;

  constructor(settings: SynthesisSettings) {
    this.settings = settings;
  }

  setCallbacks(callbacks: NarrationCallbacks) {
    this.callbacks = callbacks;
  }

  setSettings(settings: SynthesisSettings) {
    const voiceChanged = settings.voiceId !== this.settings.voiceId;
    const engineChanged = settings.engine !== this.settings.engine;
    // Kokoro bakes the speed into the audio, so a new speed needs new audio too.
    const speedChanged = settings.speed !== this.settings.speed;
    const dialogueChanged = (settings.dialogueVoiceId ?? "") !== (this.settings.dialogueVoiceId ?? "");
    this.settings = settings;
    if (voiceChanged || engineChanged || speedChanged || dialogueChanged) {
      this.resetAudio();
      this.stalls = 0;
      if (this.state === "playing") {
        for (let i = 1; i <= READ_AHEAD; i += 1) this.prefetch(this.index + i);
      }
    }
  }

  /** Forget all generated audio and cancel queued work. */
  private resetAudio() {
    for (const controller of this.aborts.values()) controller.abort();
    this.aborts.clear();
    this.cache.clear();
    this.inflight.clear();
    this.durations.clear();
    this.generation += 1;
  }

  /** Cancel queued sentences outside the window around `index`. */
  private cancelOutside(index: number) {
    for (const [key, controller] of this.aborts) {
      if (key < index || key > index + READ_AHEAD) {
        controller.abort();
        this.aborts.delete(key);
        this.inflight.delete(key);
      }
    }
  }

  getSettings() {
    return this.settings;
  }

  /** Replace the segment list (e.g. after selecting chapters). */
  setSegments(segments: SpeechSegment[], startIndex = 0) {
    this.stop();
    this.segments = segments;
    this.index = Math.min(Math.max(0, startIndex), Math.max(0, segments.length - 1));
    this.resetAudio();
    this.elapsedBeforeSegment = this.estimateDurationUpTo(this.index);
    this.callbacks.onSegment?.(this.index);
    this.setState("ready");
  }

  getSegments() {
    return this.segments;
  }

  getIndex() {
    return this.index;
  }

  getState() {
    return this.state;
  }

  async ensureModel(): Promise<void> {
    if (this.settings.engine !== "kokoro") return;
    if (this.modelLoading) return this.modelLoading;
    this.setState("loading", "Loading the neural voice model (first run only)");
    this.modelLoading = (async () => {
      // Finished files are cached by the browser, so each retry picks up where
      // the last one stopped. Connection problems are retried quietly.
      for (let attempt = 0; ; attempt += 1) {
        try {
          await this.engine.init((p) => this.callbacks.onModelProgress?.(p));
          this.setState("ready");
          return;
        } catch (error) {
          const retryable = isOffline() || isNetworkError(error);
          if (!retryable || attempt >= 8) {
            this.modelLoading = null;
            const message = (error as Error).message;
            this.setState("error", message);
            this.callbacks.onError?.(message);
            throw error;
          }
          this.setState("loading", "Waiting for the connection to finish downloading the voice");
          await backoff(attempt);
          this.setState("loading", "Loading the neural voice model (first run only)");
        }
      }
    })();
    return this.modelLoading;
  }

  async play(fromIndex?: number) {
    if (this.segments.length === 0) return;
    // Must happen synchronously inside the user's tap: iOS only unlocks audio there.
    if (this.settings.engine !== "webspeech") this.audioContext();
    if (fromIndex !== undefined) {
      // Jumping somewhere new: drop whatever is paused or playing first,
      // otherwise "resume" below would continue the old sentence.
      if (this.state === "paused" || this.state === "playing") this.haltOutput();
      this.index = Math.min(Math.max(0, fromIndex), this.segments.length - 1);
      this.cancelOutside(this.index);
      this.elapsedBeforeSegment = this.estimateDurationUpTo(this.index);
      this.callbacks.onSegment?.(this.index);
    }

    if (this.state === "paused" && this.settings.engine !== "webspeech") {
      await this.audioCtx?.resume();
      void this.mediaEl?.play().catch(() => undefined);
      this.restartClock();
      this.setState("playing");
      return;
    }
    if (this.state === "paused" && this.settings.engine === "webspeech") {
      resumeWebSpeech();
      this.restartClock();
      this.setState("playing");
      return;
    }

    try {
      await this.ensureModel();
    } catch {
      return;
    }
    this.setState("playing");
    this.restartClock();
    this.token += 1;
    const token = this.token;
    void this.pump(token);
  }

  pause() {
    if (this.state !== "playing") return;
    if (this.settings.engine === "webspeech") {
      pauseWebSpeech();
    } else {
      void this.audioCtx?.suspend();
      this.mediaEl?.pause();
      this.accumulateElapsed();
    }
    this.setState("paused");
  }

  stop() {
    this.token += 1;
    this.source?.stop();
    this.source = null;
    cancelWebSpeech();
    this.utterance = null;
    if (this.audioCtx?.state === "suspended") void this.audioCtx.resume();
    if (this.state === "playing" || this.state === "paused" || this.state === "loading") {
      this.setState("ready");
    }
  }

  skipForward() {
    this.seekTo(this.index + 1);
  }

  skipBackward() {
    this.seekTo(this.index - 1);
  }

  seekTo(index: number) {
    if (this.segments.length === 0) return;
    const target = Math.min(Math.max(0, index), this.segments.length - 1);
    const wasPlaying = this.state === "playing";
    this.haltOutput();
    this.index = target;
    this.cancelOutside(target);
    this.elapsedInSegment = 0;
    this.elapsedBeforeSegment = this.estimateDurationUpTo(target);
    this.callbacks.onSegment?.(target);
    if (wasPlaying) {
      this.token += 1;
      const token = this.token;
      void this.pump(token);
    } else {
      this.setState("ready");
    }
  }

  /** Silence current output and un-pause the audio backends, keeping the position. */
  private haltOutput() {
    this.token += 1;
    try {
      this.source?.stop();
    } catch {
      /* already stopped */
    }
    this.source = null;
    cancelWebSpeech();
    resumeWebSpeech();
    if (this.audioCtx?.state === "suspended") void this.audioCtx.resume();
    if (this.state === "paused") this.state = "ready";
  }

  /** Jump by roughly `delta` seconds, landing on the start of a sentence. */
  seekBySeconds(delta: number) {
    if (this.segments.length === 0) return;
    const now = this.estimateDurationUpTo(this.index) + this.elapsedInSegment;
    const target = Math.max(0, now + delta);
    let acc = 0;
    let i = 0;
    for (; i < this.segments.length; i += 1) {
      const duration = this.durations.get(i) ?? this.estimateSegmentDuration(i);
      if (acc + duration > target) break;
      acc += duration;
    }
    // Going forward should always move at least one sentence.
    if (delta > 0 && i <= this.index) i = this.index + 1;
    if (i >= this.segments.length) i = this.segments.length - 1;
    this.seekTo(i);
  }

  dispose() {
    this.stop();
    this.resetAudio();
    void this.audioCtx?.close();
    this.audioCtx = null;
    this.mediaEl?.pause();
    this.mediaEl = null;
    this.output = null;
  }

  /* --------------------------- internals --------------------------- */

  private async pump(token: number) {
    while (token === this.token && this.index < this.segments.length) {
      const index = this.index;
      this.callbacks.onSegment?.(index);
      // Start generating the next sentences now, while this one plays.
      // (Doing it after playback finished is what caused the pause between sentences.)
      for (let i = 1; i <= READ_AHEAD; i += 1) this.prefetch(index + i);
      this.evictBehind(index);

      if (this.settings.engine === "webspeech") {
        await this.speakSegmentWebSpeech(index, token);
      } else {
        try {
          await this.playSegmentAudio(index, token);
        } catch (error) {
          if (token !== this.token || isAbort(error)) return;
          // Don't leave the player "playing" silently: stop here and say why.
          this.token += 1;
          if (error instanceof GroqVoiceError && error.code === "daily_limit" && this.callbacks.onCloudLimit) {
            this.setState("ready");
            this.callbacks.onCloudLimit(index);
            return;
          }
          const message = error instanceof Error ? error.message : "Could not generate speech.";
          this.setState("error", message);
          this.callbacks.onError?.(message);
          return;
        }
      }

      if (token !== this.token) return;

      const pause = this.pauseAfter(index);
      if (pause > 0) await delay(pause * 1000);
      if (token !== this.token) return;

      this.elapsedBeforeSegment += this.estimateSegmentDuration(index);
      this.index += 1;
      this.callbacks.onSynthesis?.({ done: this.index, total: this.segments.length });
    }

    if (token === this.token && this.index >= this.segments.length) {
      this.setState("ready");
    }
  }

  private async playSegmentAudio(index: number, token: number) {
    const ready = this.cache.has(index);
    const waitStart = performance.now();
    const audio = await this.getAudio(index);
    if (token !== this.token) return;
    // A noticeable wait in the middle of listening (not the very first sentence)
    // means generation can't keep up. After a few, suggest something faster.
    if (!ready && performance.now() - waitStart > 1200 && this.elapsedInSegment > 0) {
      this.stalls += 1;
      if (this.stalls >= 3 && !this.slowReported && this.settings.engine === "kokoro") {
        this.slowReported = true;
        this.callbacks.onSlow?.();
      }
    }
    const ctx = this.audioContext();
    const samples = this.applyPitch(audio.samples);
    const buffer = ctx.createBuffer(1, samples.length, audio.sampleRate);
    buffer.getChannelData(0).set(samples);

    await new Promise<void>((resolve) => {
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(this.gain ?? this.output ?? ctx.destination);
      node.onended = () => {
        if (this.source === node) this.source = null;
        this.callbacks.onSpeech?.(false);
        resolve();
      };
      this.source = node;
      this.startedAt = ctx.currentTime;
      this.segmentDuration = buffer.duration;
      this.segmentElapsedBase = this.elapsedBeforeSegment;
      node.start();
      this.callbacks.onSpeech?.(true);
      this.tickProgress(token, buffer.duration);
    });
  }

  private segmentDuration = 0;
  private segmentElapsedBase = 0;

  private async speakSegmentWebSpeech(index: number, token: number) {
    if (!isWebSpeechSupported()) {
      const message = "This browser does not support the Web Speech API.";
      this.setState("error", message);
      this.callbacks.onError?.(message);
      this.token += 1;
      return;
    }
    const segment = this.segments[index];
    const estimated = this.estimateSegmentDuration(index);
    this.segmentDuration = estimated;
    this.segmentElapsedBase = this.elapsedBeforeSegment;

    await new Promise<void>((resolve) => {
      const startedAt = performance.now();
      const handle = speak(segment.text, {
        voiceId: this.settings.voiceId,
        lang: undefined,
        rate: this.settings.speed,
        pitch: this.settings.pitch,
        volume: this.volume,
        onStart: () => {
          this.callbacks.onSpeech?.(true);
          this.startedAt = performance.now();
          this.tickProgressWebSpeech(token, startedAt);
        },
        onEnd: () => {
          this.callbacks.onSpeech?.(false);
          resolve();
        },
        onError: (error) => {
          if (token === this.token && error !== "interrupted" && error !== "canceled") {
            this.callbacks.onError?.(`Speech error: ${error}`);
          }
          resolve();
        },
      });
      this.utterance = handle;
    });
  }

  private tickProgressWebSpeech(token: number, startedAt: number) {
    const step = () => {
      if (token !== this.token) return;
      const elapsed = (performance.now() - startedAt) / 1000;
      const segmentProgress = this.segmentDuration > 0 ? Math.min(1, elapsed / this.segmentDuration) : 0;
      this.emitProgress(segmentProgress, elapsed);
      if (segmentProgress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private tickProgress(token: number, duration: number) {
    const step = () => {
      if (token !== this.token || !this.audioCtx) return;
      const elapsed = Math.max(0, this.audioCtx.currentTime - this.startedAt);
      const segmentProgress = duration > 0 ? Math.min(1, elapsed / duration) : 0;
      this.emitProgress(segmentProgress, elapsed);
      if (segmentProgress < 1 && this.source) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private emitProgress(segmentProgress: number, elapsedInSegment: number) {
    this.elapsedInSegment = elapsedInSegment;
    const currentTime = this.segmentElapsedBase + elapsedInSegment;
    const duration = this.totalDuration();
    this.callbacks.onProgress?.({ currentTime: Math.min(currentTime, duration), duration, segmentProgress });
  }

  private applyPitch(samples: Float32Array): Float32Array {
    if (Math.abs(this.settings.pitch - 1) < 0.01) return samples;
    return pitchShift(samples, this.settings.pitch);
  }

  /** Free audio for sentences well behind the reader; long books otherwise eat memory. */
  private evictBehind(index: number) {
    for (const key of this.cache.keys()) {
      if (key < index - KEEP_BEHIND || key > index + READ_AHEAD * 4) this.cache.delete(key);
    }
    for (const [key, controller] of this.aborts) {
      if (key < index) {
        controller.abort();
        this.aborts.delete(key);
        this.inflight.delete(key);
      }
    }
  }

  private prefetch(index: number) {
    if (index < 0 || index >= this.segments.length) return;
    if (this.cache.has(index) || this.inflight.has(index)) return;
    if (this.settings.engine === "webspeech") return;
    void this.getAudio(index).catch(() => undefined);
  }

  private getAudio(index: number): Promise<CachedAudio> {
    const cached = this.cache.get(index);
    if (cached) return Promise.resolve(cached);
    const existing = this.inflight.get(index);
    if (existing) return existing;

    const segment = this.segments[index];
    const generation = this.generation;
    const controller = new AbortController();
    this.aborts.set(index, controller);
    // Sentence index as priority: the one being waited for always goes first.
    const options = { priority: index, signal: controller.signal };
    const request = this.synthesizeSpeech(segment.text, options, this.quotedAt(index));
    const promise = request
      .then((result) => {
        if (this.aborts.get(index) === controller) this.aborts.delete(index);
        const samples = trimSilence(result.samples, result.sampleRate);
        const audio: CachedAudio = {
          samples,
          sampleRate: result.sampleRate,
          duration: samples.length / result.sampleRate,
        };
        if (generation === this.generation) {
          this.cache.set(index, audio);
          this.durations.set(index, audio.duration);
          this.inflight.delete(index);
        }
        return audio;
      })
      .catch((error) => {
        if (this.aborts.get(index) === controller) this.aborts.delete(index);
        if (generation === this.generation && this.inflight.get(index) === promise) this.inflight.delete(index);
        throw error;
      });

    this.inflight.set(index, promise);
    return promise;
  }

  private audioContext(): AudioContext {
    if (!this.audioCtx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      this.audioCtx = ctx;
      this.output = ctx.destination;
      this.gain = ctx.createGain();
      this.gain.gain.value = this.volume;

      // Safari: treat this as media playback (ignores the mute switch, survives locking).
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      try {
        if (nav.audioSession) nav.audioSession.type = "playback";
      } catch {
        /* unsupported */
      }

      // Phones suspend Web Audio when the screen locks unless a media element
      // is playing, so route the output through an <audio> element there.
      if (isMobileDevice() && typeof ctx.createMediaStreamDestination === "function") {
        try {
          const destination = ctx.createMediaStreamDestination();
          const el = new Audio();
          el.setAttribute("playsinline", "");
          el.srcObject = destination.stream;
          this.mediaEl = el;
          this.output = destination;
        } catch {
          this.mediaEl = null;
        }
      }
      this.gain.connect(this.output);
    }
    if (this.audioCtx.state === "suspended") void this.audioCtx.resume();
    if (this.mediaEl?.paused) {
      this.mediaEl.play().catch(() => {
        // Element playback refused: fall back to the speakers directly.
        if (this.audioCtx) {
          this.output = this.audioCtx.destination;
          this.gain?.disconnect();
          this.gain?.connect(this.output);
        }
        this.mediaEl = null;
      });
    }
    return this.audioCtx;
  }

  private restartClock() {
    this.accumulateElapsed();
  }

  private accumulateElapsed() {
    this.elapsedBeforeSegment = Math.max(this.elapsedBeforeSegment, this.segmentElapsedBase);
  }

  /** Estimated duration of a single segment at the current speed. */
  estimateSegmentDuration(index: number): number {
    const segment = this.segments[index];
    if (!segment) return 0;
    const words = segment.text.trim().split(/\s+/).filter(Boolean).length || 1;
    const perWord = 0.36 / Math.max(0.5, this.settings.speed);
    return Math.max(0.6, words * perWord) + this.settings.gap;
  }

  estimateDurationUpTo(index: number): number {
    let total = 0;
    for (let i = 0; i < index; i += 1) total += this.durations.get(i) ?? this.estimateSegmentDuration(i);
    return total;
  }

  totalDuration(): number {
    let total = 0;
    for (let i = 0; i < this.segments.length; i += 1) {
      total += this.durations.get(i) ?? this.estimateSegmentDuration(i);
    }
    return total;
  }

  /** Synthesise every segment (used for full export) yielding each chunk. */
  async *synthesizeAll(token = ++this.token): AsyncGenerator<CachedAudio & { index: number }> {
    yield* this.synthesizeRange(0, this.segments.length, token);
  }

  /**
   * Synthesise a contiguous range of segments, yielding each chunk in order.
   * Cancellable through `stop()` (which bumps the internal token).
   */
  async *synthesizeRange(
    from: number,
    to: number,
    token = ++this.token,
  ): AsyncGenerator<CachedAudio & { index: number }> {
    const start = Math.max(0, from);
    const end = Math.min(this.segments.length, to);
    let done = 0;
    // Keep the voice busy: ask for the next few sentences while this one is
    // being encoded. Cloud requests overlap, so it looks further ahead.
    const lookahead = this.settings.engine === "groq" ? 6 : 2;
    try {
      for (let i = start; i < end; i += 1) {
        if (token !== this.token) return;
        for (let k = 1; k <= lookahead && i + k < end; k += 1) {
          if (!this.cache.has(i + k) && !this.inflight.has(i + k)) void this.getAudio(i + k).catch(() => undefined);
        }
        const audio = await this.getAudio(i);
        done += 1;
        this.callbacks.onSynthesis?.({ done, total: end - start });
        yield { ...audio, index: i };
        // Yield to the event loop so progress can paint.
        if (done % 4 === 0) await delay(0);
      }
    } finally {
      // Cancelled part-way: drop the sentences that were requested ahead.
      if (token !== this.token) {
        for (const [key, controller] of this.aborts) {
          if (key >= start && key < end) {
            controller.abort();
            this.aborts.delete(key);
            this.inflight.delete(key);
          }
        }
      }
    }
  }

  getCachedSegments(): CachedAudio[] {
    const out: CachedAudio[] = [];
    for (let i = 0; i < this.segments.length; i += 1) {
      const audio = this.cache.get(i);
      if (audio) out.push(audio);
    }
    return out;
  }

  /** Free a cached segment's PCM once it has been exported or is no longer needed. */
  evict(index: number) {
    this.cache.delete(index);
  }

  evictAll() {
    this.cache.clear();
  }

  getCacheFor(indices: number[]): CachedAudio[] {
    return indices.map((i) => this.cache.get(i)).filter((a): a is CachedAudio => !!a);
  }

  /**
   * Speech for one piece of text with the current settings: the narrator's
   * voice, with quoted speech in the dialogue voice when one is chosen.
   */
  private async synthesizeSpeech(text: string, options: QueueOptions, startsQuoted = false): Promise<CachedAudio> {
    const { engine, voiceId, speed } = this.settings;
    const dialogueVoice = this.dialogueVoice();
    const one = (piece: string, voice: string) =>
      engine === "groq"
        ? synthesizeGroq(piece, voice, speed, options)
        : this.engine.synthesize(piece, voice, speed, options);

    if (!dialogueVoice || (!hasDialogue(text) && !startsQuoted)) return one(text, voiceId);
    const runs = splitDialogue(text, startsQuoted);
    if (runs.length === 0) return one(text, voiceId);
    if (runs.length === 1) return one(runs[0].text, runs[0].quoted ? dialogueVoice : voiceId);

    const parts = await Promise.all(runs.map((run) => one(run.text, run.quoted ? dialogueVoice : voiceId)));
    const sampleRate = parts[0].sampleRate;
    const pause = Math.round(sampleRate * 0.12);
    const length = parts.reduce((n, p) => n + p.samples.length, 0) + pause * (parts.length - 1);
    const samples = new Float32Array(length);
    let offset = 0;
    parts.forEach((part, i) => {
      samples.set(part.samples, offset);
      offset += part.samples.length + (i < parts.length - 1 ? pause : 0);
    });
    return { samples, sampleRate, duration: length / sampleRate };
  }

  /** The dialogue voice, if one is set and belongs to the engine in use. */
  private dialogueVoice(): string | null {
    const id = this.settings.dialogueVoiceId;
    if (!id || id === this.settings.voiceId) return null;
    if (this.settings.engine === "groq") return id.startsWith("groq:") ? id : null;
    if (this.settings.engine === "kokoro") return id.startsWith("groq:") || id === "__default__" ? null : id;
    return null;
  }

  /** Whether sentence `index` starts inside a quotation opened earlier in its paragraph. */
  private quotedAt(index: number): boolean {
    const segment = this.segments[index];
    if (!segment || !this.dialogueVoice()) return false;
    let first = index;
    while (first > 0 && this.segments[first - 1].blockId === segment.blockId) first -= 1;
    let quoted = false;
    for (let i = first; i < index; i += 1) quoted = endsInsideQuote(this.segments[i].text, quoted);
    return quoted;
  }

  /**
   * One-off speech outside the reading queue (quote clips, recaps). The System
   * voice can't be recorded, so it uses the Neural voice instead.
   */
  async synthesizeText(text: string, options: QueueOptions = {}): Promise<CachedAudio> {
    if (this.settings.engine === "webspeech") {
      await this.engine.init((p) => this.callbacks.onModelProgress?.(p));
      return this.engine.synthesize(text, "af_heart", this.settings.speed, { priority: -1, ...options });
    }
    if (this.settings.engine === "kokoro") await this.engine.init((p) => this.callbacks.onModelProgress?.(p));
    const audio = await this.synthesizeSpeech(text, { priority: -1, ...options });
    return { ...audio, samples: this.applyPitch(audio.samples) };
  }

  /**
   * Silence after a piece: the full pause after a sentence, a longer one at the
   * end of a paragraph, and almost none where a long sentence was split in two.
   */
  pauseAfter(index: number): number {
    const segment = this.segments[index];
    const next = this.segments[index + 1];
    const gap = this.settings.gap;
    if (!segment) return gap;
    if (next && next.blockId !== segment.blockId) return gap + 0.2;
    return /[.!?…:;]["”’')\]]*$/.test(segment.text.trim()) ? gap : Math.min(gap, 0.06);
  }

  /** Set the master volume, optionally fading over `seconds`. */
  setVolume(volume: number, seconds = 0) {
    this.volume = Math.max(0, Math.min(1, volume));
    const gain = this.gain;
    if (!gain || !this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    if (seconds > 0) gain.gain.linearRampToValueAtTime(this.volume, now + seconds);
    else gain.gain.setValueAtTime(this.volume, now);
  }

  private setState(state: NarrationState, message?: string) {
    this.state = state;
    this.callbacks.onState?.(state, message);
  }
}

/**
 * Kokoro pads every clip with about 0.3 s of silence before and 0.45 s after.
 * Between sentences that added up to a second of dead air, so cut it back to a
 * natural breath; the pause setting then controls the gap. Edges are faded so
 * the cut never clicks.
 */
export function trimSilence(samples: Float32Array, sampleRate: number): Float32Array {
  const threshold = 0.01;
  let start = 0;
  while (start < samples.length && Math.abs(samples[start]) < threshold) start += 1;
  let end = samples.length - 1;
  while (end > start && Math.abs(samples[end]) < threshold) end -= 1;
  if (start >= end) return samples;
  start = Math.max(0, start - Math.round(sampleRate * 0.03));
  end = Math.min(samples.length, end + Math.round(sampleRate * 0.09));
  const out = samples.slice(start, end);
  const fade = Math.min(Math.round(sampleRate * 0.008), Math.floor(out.length / 2));
  for (let i = 0; i < fade; i += 1) {
    out[i] *= i / fade;
    out[out.length - 1 - i] *= i / fade;
  }
  return out;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** iPhone, iPad (including iPadOS reporting as a Mac) and Android. */
function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}
