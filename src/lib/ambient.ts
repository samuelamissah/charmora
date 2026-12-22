/**
 * Background sounds played quietly under the narration: rain, a fireplace,
 * the sea and soft noise. Everything is synthesised in the browser, so there
 * is nothing to download. Each sound is a 16-second stereo loop whose ends are
 * cross-faded, which makes the seam inaudible.
 */
import type { AmbientSound } from "@/lib/types";
import { AmbientMusic } from "@/lib/music-gen";
import { loadFile, saveFile } from "@/lib/file-store";

export const AMBIENT_SOUNDS: { id: AmbientSound; label: string; hint: string; music?: boolean }[] = [
  { id: "rain", label: "Rain", hint: "Steady rain on a window" },
  { id: "fire", label: "Fireplace", hint: "A low fire, crackling" },
  { id: "waves", label: "Sea", hint: "Slow waves on a shore" },
  { id: "noise", label: "Soft noise", hint: "Deep, even hush" },
  { id: "piano", label: "Quiet piano", hint: "Slow notes, never the same twice", music: true },
  { id: "pads", label: "Warm pads", hint: "Soft chords drifting by", music: true },
  { id: "own", label: "Your music", hint: "A song from your phone, on repeat", music: true },
];

const OWN_TRACK_KEY = "background-track";
/** How far the background drops while the voice speaks (1 = not at all). */
const DUCK_LEVEL: Partial<Record<AmbientSound, number>> = { piano: 0.4, pads: 0.45, own: 0.3 };
const DUCK_NATURE = 0.7;

const LOOP_SECONDS = 16;
const FADE_SECONDS = 1.5;

/* ------------------------------ synthesis ------------------------------ */

type Channel = Float32Array;

function lowpassCoef(cutoff: number, rate: number) {
  return 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
}

function brown(length: number): Channel {
  const out = new Float32Array(length);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    out[i] = last * 3.5;
  }
  return out;
}

function pink(length: number): Channel {
  const out = new Float32Array(length);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    out[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
  }
  return out;
}

function lowpass(input: Channel, cutoff: number, rate: number): Channel {
  const a = lowpassCoef(cutoff, rate);
  const out = new Float32Array(input.length);
  let y = 0;
  for (let i = 0; i < input.length; i += 1) {
    y += a * (input[i] - y);
    out[i] = y;
  }
  return out;
}

function highpass(input: Channel, cutoff: number, rate: number): Channel {
  const low = lowpass(input, cutoff, rate);
  const out = new Float32Array(input.length);
  for (let i = 0; i < input.length; i += 1) out[i] = input[i] - low[i];
  return out;
}

/** Adds a short decaying burst (a drop, a crackle) at `at`. */
function addBurst(out: Channel, at: number, amp: number, decaySamples: number, tone: number, rate: number) {
  const length = Math.min(out.length - at, decaySamples * 6);
  let y = 0;
  const a = lowpassCoef(tone, rate);
  for (let i = 0; i < length; i += 1) {
    y += a * (Math.random() * 2 - 1 - y);
    out[at + i] += y * amp * Math.exp(-i / decaySamples);
  }
}

function makeChannel(sound: AmbientSound, length: number, rate: number, phase: number): Channel {
  // (Music styles are played live by AmbientMusic, not rendered here.)
  switch (sound) {
    case "rain": {
      const hiss = highpass(pink(length), 400, rate);
      const body = lowpass(brown(length), 900, rate);
      const out = new Float32Array(length);
      for (let i = 0; i < length; i += 1) out[i] = hiss[i] * 0.9 + body[i] * 0.35;
      // Individual drops: many small ones, a few close to the window.
      const drops = Math.round((length / rate) * 38);
      for (let d = 0; d < drops; d += 1) {
        const near = Math.random() < 0.12;
        addBurst(
          out,
          Math.floor(Math.random() * length),
          near ? 0.35 + Math.random() * 0.3 : 0.06 + Math.random() * 0.12,
          rate * (near ? 0.006 : 0.003),
          2500 + Math.random() * 3500,
          rate,
        );
      }
      return out;
    }
    case "fire": {
      const rumble = lowpass(brown(length), 220, rate);
      const hiss = highpass(pink(length), 2500, rate);
      const out = new Float32Array(length);
      for (let i = 0; i < length; i += 1) {
        const flicker = 0.75 + 0.25 * Math.sin((2 * Math.PI * i) / (rate * 2.7) + phase);
        out[i] = rumble[i] * 1.3 * flicker + hiss[i] * 0.06;
      }
      const crackles = Math.round((length / rate) * 9);
      for (let c = 0; c < crackles; c += 1) {
        const at = Math.floor(Math.random() * length);
        // Crackles come in little clusters.
        const count = 1 + Math.floor(Math.random() * 4);
        for (let k = 0; k < count; k += 1) {
          addBurst(
            out,
            Math.min(length - 1, at + Math.floor(Math.random() * rate * 0.05)),
            0.25 + Math.random() * 0.6,
            rate * (0.0008 + Math.random() * 0.0015),
            3000 + Math.random() * 5000,
            rate,
          );
        }
      }
      const pops = Math.round((length / rate) * 0.6);
      for (let p = 0; p < pops; p += 1) {
        addBurst(out, Math.floor(Math.random() * length), 0.7, rate * 0.008, 900, rate);
      }
      return out;
    }
    case "waves": {
      const surf = lowpass(pink(length), 1400, rate);
      const foam = highpass(pink(length), 3000, rate);
      const out = new Float32Array(length);
      const period = rate * 8; // two waves per loop
      for (let i = 0; i < length; i += 1) {
        const t = ((i / period) * 2 * Math.PI + phase) % (2 * Math.PI);
        const swell = Math.pow(0.5 - 0.5 * Math.cos(t), 2);
        out[i] = surf[i] * (0.18 + 1.5 * swell) + foam[i] * swell * 0.25;
      }
      return out;
    }
    case "noise":
    default:
      return lowpass(brown(length), 700, rate);
  }
}

function normalize(channels: Channel[], peak = 0.6) {
  let max = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i += 1) max = Math.max(max, Math.abs(ch[i]));
  const scale = max > 0 ? peak / max : 1;
  for (const ch of channels) for (let i = 0; i < ch.length; i += 1) ch[i] *= scale;
}

/** Renders a seamless loop: the extra tail is faded into the start. */
export function renderAmbient(sound: AmbientSound, rate: number): Channel[] {
  const length = Math.round(LOOP_SECONDS * rate);
  const fade = Math.round(FADE_SECONDS * rate);
  const channels = [0, 1].map((c) => {
    const full = makeChannel(sound, length + fade, rate, c * 0.9);
    const loop = full.slice(0, length);
    for (let i = 0; i < fade; i += 1) {
      const t = i / fade;
      loop[i] = loop[i] * t + full[length + i] * (1 - t);
    }
    return loop;
  });
  normalize(channels);
  return channels;
}

/* ------------------------------- player -------------------------------- */

class AmbientPlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  /** Lowers the background while the voice is speaking. */
  private duckGain: GainNode | null = null;
  private duckTimer: ReturnType<typeof setTimeout> | null = null;
  private music: AmbientMusic | null = null;
  private ownBuffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  private mediaEl: HTMLAudioElement | null = null;
  private buffers = new Map<AmbientSound, AudioBuffer>();
  private sound: AmbientSound | null = null;
  private volume = 0.35;
  private playing = false;

  private context(): AudioContext {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.gain = ctx.createGain();
      this.gain.gain.value = 0;
      this.duckGain = ctx.createGain();
      this.duckGain.connect(this.gain);
      // Phones stop Web Audio when the screen locks unless a media element plays it.
      const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      if (mobile && typeof ctx.createMediaStreamDestination === "function") {
        const destination = ctx.createMediaStreamDestination();
        const el = new Audio();
        el.setAttribute("playsinline", "");
        el.srcObject = destination.stream;
        this.mediaEl = el;
        this.gain.connect(destination);
      } else {
        this.gain.connect(ctx.destination);
      }
    }
    return this.ctx;
  }

  private buffer(sound: AmbientSound): AudioBuffer | null {
    const ctx = this.context();
    if (sound === "own") return this.ownBuffer;
    let buffer = this.buffers.get(sound);
    if (!buffer) {
      const channels = renderAmbient(sound, ctx.sampleRate);
      buffer = ctx.createBuffer(2, channels[0].length, ctx.sampleRate);
      channels.forEach((data, i) => buffer!.getChannelData(i).set(data));
      this.buffers.set(sound, buffer);
    }
    return buffer;
  }

  private stopSource() {
    try {
      this.source?.stop();
    } catch {
      /* not started */
    }
    this.source = null;
    this.music?.stop();
    this.music = null;
  }

  private startSource() {
    if (!this.sound || !this.duckGain) return;
    const ctx = this.context();
    this.stopSource();
    if (this.sound === "piano" || this.sound === "pads") {
      this.music = new AmbientMusic(ctx, this.duckGain, this.sound);
      this.music.start();
      return;
    }
    const buffer = this.buffer(this.sound);
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(this.duckGain);
    source.start();
    this.source = source;
  }

  private get running() {
    return Boolean(this.source || this.music);
  }

  /** The background song the listener picked, kept in the browser between visits. */
  async setOwnTrack(file: Blob): Promise<void> {
    const ctx = this.context();
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    this.ownBuffer = buffer;
    await saveFile(OWN_TRACK_KEY, file);
    if (this.sound === "own" && this.playing) {
      this.startSource();
      this.ramp(this.volume, 1);
    }
  }

  private async ensureOwnTrack(): Promise<boolean> {
    if (this.ownBuffer) return true;
    const blob = await loadFile(OWN_TRACK_KEY).catch(() => null);
    if (!blob) return false;
    this.ownBuffer = await this.context().decodeAudioData(await blob.arrayBuffer());
    return true;
  }

  /**
   * Ducking: dip while the voice speaks, rise gently in the pauses, like a
   * presenter talking over a song.
   */
  duck(speaking: boolean) {
    if (!this.ctx || !this.duckGain || !this.sound) return;
    const level = DUCK_LEVEL[this.sound] ?? DUCK_NATURE;
    const g = this.duckGain.gain;
    if (this.duckTimer) clearTimeout(this.duckTimer);
    const apply = (target: number, time: number) => {
      const now = this.ctx!.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.setTargetAtTime(target, now, time);
    };
    if (speaking) apply(level, 0.12);
    // Short gaps between sentences only lift it a little; longer pauses bring it back up.
    else this.duckTimer = setTimeout(() => apply(1, 0.5), 180);
  }

  private ramp(target: number, seconds: number) {
    if (!this.ctx || !this.gain) return;
    const now = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(this.gain.gain.value, now);
    this.gain.gain.linearRampToValueAtTime(target, now + Math.max(0.01, seconds));
  }

  setSound(sound: AmbientSound | null) {
    if (sound === this.sound) return;
    this.sound = sound;
    if (!sound) {
      this.ramp(0, 0.4);
      setTimeout(() => {
        if (!this.sound) this.stopSource();
      }, 450);
      return;
    }
    if (this.playing) void this.restart();
  }

  private async restart() {
    if (this.sound === "own" && !(await this.ensureOwnTrack())) return;
    this.startSource();
    this.ramp(this.volume, 1.2);
  }

  setVolume(volume: number) {
    this.volume = volume;
    if (this.playing && this.sound) this.ramp(volume, 0.15);
  }

  /** Start (fading in). Call from a user gesture the first time. */
  play() {
    if (!this.sound) {
      this.playing = true;
      return;
    }
    const ctx = this.context();
    void ctx.resume();
    void this.mediaEl?.play().catch(() => undefined);
    this.playing = true;
    if (!this.running) void this.restart();
    else this.ramp(this.volume, 1.5);
  }

  pause() {
    this.playing = false;
    this.ramp(0, 0.6);
    // Live music keeps composing otherwise; stop it once it's faded.
    if (this.music) {
      setTimeout(() => {
        if (!this.playing) this.stopSource();
      }, 700);
    }
  }

  /** Fade to a fraction of the chosen volume (the sleep timer's fade-out). */
  fade(fraction: number, seconds: number) {
    if (!this.playing || !this.sound) return;
    this.ramp(this.volume * fraction, seconds);
  }
}

let shared: AmbientPlayer | null = null;
export function getAmbientPlayer(): AmbientPlayer {
  if (!shared) shared = new AmbientPlayer();
  return shared;
}
