"use client";

import * as React from "react";
import { Loader2, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";

import { DocumentCover } from "@/components/document-cover";
import { useNarration } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { cn, formatDuration } from "@/lib/utils";
import { voiceLabel } from "@/lib/tts/voices";

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export function AudioPlayer() {
  const {
    state,
    statusMessage,
    time,
    currentIndex,
    modelProgress,
    play,
    pause,
    skipForward,
    skipBackward,
    seekTo,
  } = useNarration();
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const [hoverRatio, setHoverRatio] = React.useState<number | null>(null);

  const isPlaying = state === "playing";
  const isLoading = state === "loading";
  const total = segments.length;
  const overall = total > 0 ? Math.min(1, (currentIndex + time.segmentProgress) / total) : 0;
  const title = document ? document.metadata.title || document.name.replace(/\.[^.]+$/, "") : "Nothing loaded";

  const chapterTitle = React.useMemo(() => {
    const chapterId = segments[currentIndex]?.chapterId;
    return document?.chapters.find((c) => c.id === chapterId)?.title;
  }, [document, segments, currentIndex]);

  // Space plays/pauses, arrows step a sentence, unless focus is in a control.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable], [role=slider], button, [role=button], a")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (isPlaying) pause();
        else play();
      } else if (e.key === "ArrowRight") skipForward();
      else if (e.key === "ArrowLeft") skipBackward();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isPlaying, pause, play, skipForward, skipBackward]);

  const cycleSpeed = () => {
    const next = SPEEDS.find((s) => s > settings.speed + 0.001) ?? SPEEDS[0];
    setSettings({ speed: next });
  };

  const ratioAt = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 bg-plum text-plum-foreground shadow-[0_-10px_30px_-18px_rgba(42,22,34,0.6)]">
      {(isLoading || state === "error") && (
        <div className="border-b border-white/10 px-4 py-2 text-xs sm:px-8">
          <div className="mx-auto flex max-w-[1320px] items-center gap-3">
            {isLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" />
                <span className="truncate">
                  {modelProgress?.status === "fallback"
                    ? "No WebGPU here, so switching to the slower CPU path…"
                    : "Downloading the voice model. This happens once; after that it's cached."}
                </span>
                <span className="ml-auto h-[3px] w-24 shrink-0 overflow-hidden rounded-full bg-white/15">
                  <span
                    className="block h-full bg-gold transition-[width] duration-300"
                    style={{ width: `${Math.round((modelProgress?.progress ?? 0) * 100)}%` }}
                  />
                </span>
                <span className="w-9 shrink-0 text-right font-mono tabular-nums text-plum-muted">
                  {Math.round((modelProgress?.progress ?? 0) * 100)}%
                </span>
              </>
            ) : (
              <>
                <span className="text-[#F3B7A8]">The voice model didn&apos;t load: {statusMessage || "unknown error"}.</span>
                <button
                  type="button"
                  className="ml-auto underline underline-offset-4 hover:text-gold"
                  onClick={() => setSettings({ engine: "webspeech", voiceId: "__default__" })}
                >
                  Use the system voice
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="mx-auto grid max-w-[1320px] grid-cols-[auto_1fr_auto] items-center gap-x-4 px-4 py-3 sm:gap-x-6 sm:px-8 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        {/* Now playing */}
        <div className="flex min-w-0 items-center gap-3">
          {document && <DocumentCover title={title} format={document.format} size="sm" className="hidden sm:flex" />}
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate font-display text-[16px] leading-tight">
              {isPlaying && <Equaliser />}
              <span className="truncate">{chapterTitle ?? title}</span>
            </p>
            <p className="mt-0.5 truncate text-xs text-plum-muted">
              {state === "paused" ? "Paused · " : ""}
              {voiceLabel(settings.voiceId)}
            </p>
          </div>
        </div>

        {/* Transport + seek */}
        <div className="order-first flex flex-col items-center md:order-none md:w-[min(46vw,520px)]">
          <div className="flex items-center gap-2 sm:gap-3">
            <TransportButton label="Previous sentence" onClick={skipBackward} disabled={!total}>
              <SkipBack className="h-[17px] w-[17px] fill-current" />
            </TransportButton>
            <button
              type="button"
              disabled={!total}
              onClick={() => (isPlaying ? pause() : play())}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="grid h-11 w-11 place-items-center rounded-full bg-gold text-gold-foreground transition-transform duration-200 hover:scale-[1.04] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-plum disabled:opacity-40"
            >
              {isLoading ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-[18px] w-[18px] fill-current" />
              ) : (
                <Play className="h-[18px] w-[18px] translate-x-[1px] fill-current" />
              )}
            </button>
            <TransportButton label="Next sentence" onClick={skipForward} disabled={!total}>
              <SkipForward className="h-[17px] w-[17px] fill-current" />
            </TransportButton>
          </div>

          <div className="mt-2 hidden w-full items-center gap-3 md:flex">
            <span className="w-11 text-right font-mono text-[11px] tabular-nums text-plum-muted">
              {formatDuration(time.currentTime)}
            </span>
            <div
              role="slider"
              tabIndex={0}
              aria-label="Position in document"
              aria-valuemin={1}
              aria-valuemax={Math.max(1, total)}
              aria-valuenow={currentIndex + 1}
              aria-valuetext={`Sentence ${currentIndex + 1} of ${total}`}
              onClick={(e) => total && seekTo(Math.round(ratioAt(e) * (total - 1)))}
              onMouseMove={(e) => setHoverRatio(ratioAt(e))}
              onMouseLeave={() => setHoverRatio(null)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") skipForward();
                if (e.key === "ArrowLeft") skipBackward();
                if (e.key === "Home") seekTo(0);
                if (e.key === "End") seekTo(total - 1);
              }}
              className="group relative h-4 flex-1 cursor-pointer focus-visible:outline-none"
            >
              <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-white/15 group-focus-visible:ring-2 group-focus-visible:ring-gold/60">
                {hoverRatio !== null && (
                  <div className="absolute inset-y-0 left-0 bg-white/15" style={{ width: `${hoverRatio * 100}%` }} />
                )}
                <div className="relative h-full rounded-full bg-gold" style={{ width: `${overall * 100}%` }} />
              </div>
              <div
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                style={{ left: `${overall * 100}%` }}
              />
            </div>
            <span className="w-11 font-mono text-[11px] tabular-nums text-plum-muted">
              {time.duration > 0 ? formatDuration(time.duration) : "--:--"}
            </span>
          </div>
        </div>

        {/* Options */}
        <div className="flex items-center justify-end gap-1 sm:gap-2">
          <span className="mr-2 hidden font-mono text-[11px] tabular-nums text-plum-muted lg:inline">
            {total ? currentIndex + 1 : 0} / {total.toLocaleString()}
          </span>
          <button
            type="button"
            onClick={cycleSpeed}
            title="Reading speed"
            aria-label={`Reading speed ${settings.speed}x. Click to change.`}
            className="h-8 min-w-[3.25rem] rounded-full border border-white/20 px-2 font-mono text-xs tabular-nums transition-colors hover:border-gold hover:text-gold"
          >
            {Number(settings.speed.toFixed(2))}×
          </button>
          <TransportButton label="Back to the start" onClick={() => seekTo(0)} disabled={!total} className="hidden sm:grid">
            <RotateCcw className="h-4 w-4" />
          </TransportButton>
        </div>
      </div>

      {/* Mobile progress line */}
      <div className="h-[3px] bg-white/10 md:hidden">
        <div className="h-full bg-gold" style={{ width: `${overall * 100}%` }} />
      </div>
    </div>
  );
}

function Equaliser() {
  return (
    <span className="flex h-3 shrink-0 items-end gap-[2px]" aria-hidden>
      {[0, 0.25, 0.5].map((delay) => (
        <span key={delay} className="eq-bar block h-full w-[2px] rounded-full bg-gold" style={{ animationDelay: `${delay}s` }} />
      ))}
    </span>
  );
}

function TransportButton({
  label,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "grid h-9 w-9 place-items-center rounded-full text-plum-muted transition-colors hover:bg-white/10 hover:text-plum-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70 disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
