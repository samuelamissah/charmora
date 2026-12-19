"use client";

/**
 * The home page's live demo: a passage from Walden, recorded ahead of time
 * with the same Kokoro voices the app uses, highlighted sentence by sentence
 * as it plays. Visitors hear the product before opening anything.
 */
import * as React from "react";

import { DocumentCover } from "@/components/document-cover";
import { cn, formatDuration } from "@/lib/utils";
import timings from "./demo-timings.json";

const VOICES = [
  { id: "af_heart", label: "Heart", accent: "American" },
  { id: "am_michael", label: "Michael", accent: "American" },
  { id: "bf_emma", label: "Emma", accent: "British" },
] as const;
type VoiceId = (typeof VOICES)[number]["id"];

export function DemoPlayer() {
  const [voice, setVoice] = React.useState<VoiceId>("af_heart");
  const [playing, setPlaying] = React.useState(false);
  const [time, setTime] = React.useState(0);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const info = timings.voices[voice];

  // One <audio> element; swapping voices keeps the position.
  React.useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";
    audioRef.current = audio;
    const onEnd = () => {
      setPlaying(false);
      setTime(0);
    };
    audio.addEventListener("ended", onEnd);
    audio.addEventListener("pause", () => setPlaying(false));
    audio.addEventListener("play", () => setPlaying(true));
    return () => {
      audio.pause();
      audio.removeEventListener("ended", onEnd);
      audioRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      if (audioRef.current) setTime(audioRef.current.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const load = (id: VoiceId, at: number) => {
    const audio = audioRef.current!;
    const src = `/demo/${id}.mp3`;
    if (!audio.src.endsWith(src)) {
      audio.src = src;
      audio.load();
    }
    audio.currentTime = at;
  };

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      return;
    }
    load(voice, time);
    void audio.play().catch(() => setPlaying(false));
  };

  const switchVoice = (id: VoiceId) => {
    if (id === voice) return;
    // Carry on from the same sentence in the new voice.
    const sentence = Math.max(0, info.marks.findIndex(([, end]) => time < end));
    const at = timings.voices[id].marks[sentence]?.[0] ?? 0;
    setVoice(id);
    setTime(at);
    const audio = audioRef.current;
    if (!audio) return;
    const wasPlaying = playing;
    load(id, at);
    if (wasPlaying) void audio.play().catch(() => setPlaying(false));
  };

  const seek = (ratio: number) => {
    const at = ratio * info.duration;
    setTime(at);
    if (audioRef.current?.src) audioRef.current.currentTime = at;
  };

  const active = info.marks.findIndex(([start, end]) => time >= start && time < end + 0.3);
  const shown = playing || time > 0 ? active : 0;
  const progress = Math.min(1, time / info.duration);

  return (
    <figure>
      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-[0_30px_60px_-30px_rgba(84,43,70,0.35)]">
        <div className="flex gap-6 border-b border-border p-6 sm:p-8">
          <DocumentCover title="Walden" format="epub" author="H. D. Thoreau" size="md" />
          <div className="min-w-0 self-end">
            <p className="kicker">Chapter 2</p>
            <p className="mt-1 font-display text-2xl leading-tight text-plum dark:text-foreground">
              Where I Lived, and What I Lived For
            </p>
          </div>
        </div>
        <p className="px-6 py-6 font-reading text-[16px] leading-[1.75] text-foreground/85 sm:px-8 sm:text-[16.5px]">
          {timings.sentences.map((sentence, i) => (
            <React.Fragment key={i}>
              <span
                className={cn(
                  "rounded-[2px] transition-colors duration-300",
                  shown === i ? "reading-mark text-foreground" : i < shown ? "text-foreground/60" : "",
                )}
              >
                {sentence}
              </span>{" "}
            </React.Fragment>
          ))}
        </p>
        <div className="flex flex-wrap items-center gap-2 px-6 pb-5 sm:px-8" role="radiogroup" aria-label="Voice">
          <span className="mr-1 text-xs text-muted-foreground">Voice</span>
          {VOICES.map((v) => (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={voice === v.id}
              onClick={() => switchVoice(v.id)}
              className={cn(
                "h-8 rounded-full border px-3 text-[12.5px] transition-colors",
                voice === v.id
                  ? "border-plum bg-plum text-plum-foreground dark:border-gold dark:bg-gold dark:text-gold-foreground"
                  : "border-border hover:border-foreground/40",
              )}
            >
              {v.label} <span className="opacity-70">· {v.accent}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4 bg-plum px-6 py-4 text-plum-foreground sm:px-8">
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? "Pause the sample" : "Play the sample"}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gold text-gold-foreground transition-transform hover:scale-[1.04] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-plum"
          >
            {playing ? (
              <svg viewBox="0 0 12 12" className="h-3.5 w-3.5" aria-hidden>
                <rect x="2" y="1.5" width="2.6" height="9" rx="0.6" fill="currentColor" />
                <rect x="7.4" y="1.5" width="2.6" height="9" rx="0.6" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 12 12" className="h-3.5 w-3.5 translate-x-[1px]" aria-hidden>
                <path d="M2.5 1.2v9.6L10.5 6z" fill="currentColor" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className="group relative h-5 flex-1 cursor-pointer"
            aria-label="Position in the sample"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              seek(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)));
            }}
          >
            <span className="absolute inset-x-0 top-1/2 block h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-white/15">
              <span className="block h-full rounded-full bg-gold" style={{ width: `${progress * 100}%` }} />
            </span>
          </button>
          <span className="font-mono text-[11px] tabular-nums text-plum-muted">
            {formatDuration(time)} / {formatDuration(info.duration)}
          </span>
        </div>
      </div>
      <figcaption className="mt-3 text-xs text-muted-foreground">
        {playing ? "This is the voice you get in the app, made on a laptop." : "Press play: no download, no sign-up."} Text:
        Henry David Thoreau, 1854.
      </figcaption>
    </figure>
  );
}
