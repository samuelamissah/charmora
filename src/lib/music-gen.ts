/**
 * Quiet background music composed live in the browser: a slow chord
 * progression, played either as soft piano notes that wander over the chords
 * or as warm, drifting pads. A little randomness each bar means it never
 * repeats exactly. Everything goes through a gentle hall reverb.
 */

export type MusicStyle = "piano" | "pads";

/** MIDI notes: bass, then tones the melody may use. A slow I–vi–IV–V in D, with colour notes. */
const PROGRESSION = [
  { bass: [38, 45], tones: [62, 64, 66, 69, 73, 74] }, // Dmaj9
  { bass: [35, 42], tones: [62, 64, 66, 69, 71, 74] }, // Bm11
  { bass: [31, 38], tones: [59, 62, 66, 69, 71, 73] }, // Gmaj7(#11)
  { bass: [33, 40], tones: [61, 62, 64, 69, 71, 76] }, // A6sus
];
const BAR = 8; // seconds per chord
const BEAT = BAR / 10;

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function impulse(ctx: BaseAudioContext, seconds = 3.2, decay = 2.6): AudioBuffer {
  const length = Math.round(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c += 1) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
  }
  return buffer;
}

export class AmbientMusic {
  private out: GainNode;
  private dry: GainNode;
  private wet: GainNode;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBar = 0;
  private bar = 0;
  private voices = new Set<AudioScheduledSourceNode>();

  constructor(
    private ctx: AudioContext,
    destination: AudioNode,
    private style: MusicStyle,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = style === "pads" ? 0.55 : 0.8;
    this.out.connect(destination);
    this.dry = ctx.createGain();
    this.dry.gain.value = style === "pads" ? 0.5 : 0.65;
    this.dry.connect(this.out);
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx);
    this.wet = ctx.createGain();
    this.wet.gain.value = style === "pads" ? 0.7 : 0.45;
    reverb.connect(this.wet);
    this.wet.connect(this.out);
    this.send = reverb;
  }

  private send: AudioNode;

  start() {
    if (this.timer) return;
    this.nextBar = this.ctx.currentTime + 0.1;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 400);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const now = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, now, 0.4);
    const voices = [...this.voices];
    setTimeout(() => {
      for (const v of voices) {
        try {
          v.stop();
        } catch {
          /* already stopped */
        }
      }
      this.out.disconnect();
    }, 2500);
  }

  /** Schedules bars a little ahead of time so timing stays exact. */
  private schedule() {
    while (this.nextBar < this.ctx.currentTime + 2) {
      const chord = PROGRESSION[this.bar % PROGRESSION.length];
      if (this.style === "pads") this.padBar(this.nextBar, chord);
      else this.pianoBar(this.nextBar, chord);
      this.nextBar += BAR;
      this.bar += 1;
    }
  }

  private connect(node: AudioNode) {
    node.connect(this.dry);
    node.connect(this.send);
  }

  private track(node: AudioScheduledSourceNode, stopAt: number) {
    this.voices.add(node);
    node.onended = () => this.voices.delete(node);
    node.stop(stopAt);
  }

  /** A soft, felt-piano-like note: a few harmonics with a quick attack and long decay. */
  private piano(midi: number, at: number, velocity: number) {
    const ctx = this.ctx;
    const f = hz(midi);
    const length = Math.max(1.6, 5 - (midi - 48) * 0.05);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(velocity, at + 0.008);
    env.gain.exponentialRampToValueAtTime(velocity * 0.35, at + 0.4);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.setValueAtTime(Math.min(5000, f * 6), at);
    tone.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.5), at + length);
    env.connect(tone);
    this.connect(tone);
    [
      [1, 1],
      [2, 0.32],
      [3, 0.12],
      [4.01, 0.05],
    ].forEach(([mult, amp]) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f * mult;
      osc.detune.value = (Math.random() - 0.5) * 6;
      const g = ctx.createGain();
      g.gain.value = amp;
      osc.connect(g);
      g.connect(env);
      osc.start(at);
      this.track(osc, at + length + 0.05);
    });
  }

  private pianoBar(at: number, chord: (typeof PROGRESSION)[number]) {
    const swing = () => (Math.random() - 0.5) * 0.04;
    // Bass: root, and sometimes the fifth later in the bar.
    this.piano(chord.bass[0], at + swing(), 0.2);
    if (Math.random() < 0.6) this.piano(chord.bass[1], at + BEAT * 5 + swing(), 0.12);
    // A loose, sparse melody over the chord.
    let last = chord.tones[Math.floor(Math.random() * chord.tones.length)];
    for (let beat = 0; beat < 10; beat += 1) {
      if (Math.random() > (beat === 0 ? 0.9 : 0.45)) continue;
      // Prefer small steps, like someone noodling at a piano.
      const near = chord.tones.filter((n) => Math.abs(n - last) <= 5);
      const pool = near.length ? near : chord.tones;
      const note = pool[Math.floor(Math.random() * pool.length)];
      last = note;
      const t = at + beat * BEAT + swing();
      this.piano(note, t, 0.07 + Math.random() * 0.09);
      if (Math.random() < 0.15) this.piano(note - 12, t + 0.02, 0.05);
    }
  }

  /** Warm pad chord: detuned saws through a slowly breathing filter, fading in and out. */
  private padBar(at: number, chord: (typeof PROGRESSION)[number]) {
    const ctx = this.ctx;
    const fadeIn = 2.5;
    const end = at + BAR + 3;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(0.09, at + fadeIn);
    env.gain.setValueAtTime(0.09, at + BAR);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(500, at);
    filter.frequency.linearRampToValueAtTime(1100 + Math.random() * 400, at + BAR / 2);
    filter.frequency.linearRampToValueAtTime(600, end);
    env.connect(filter);
    this.connect(filter);
    const notes = [chord.bass[0] + 12, ...chord.tones.slice(0, 4)];
    for (const note of notes) {
      for (const detune of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = note < 50 ? "triangle" : "sawtooth";
        osc.frequency.value = hz(note);
        osc.detune.value = detune + (Math.random() - 0.5) * 4;
        const g = ctx.createGain();
        g.gain.value = note < 50 ? 0.5 : 0.18;
        osc.connect(g);
        g.connect(env);
        osc.start(at);
        this.track(osc, end + 0.05);
      }
    }
  }
}
