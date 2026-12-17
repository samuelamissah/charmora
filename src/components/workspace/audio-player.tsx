"use client";

import * as React from "react";
import { Loader2, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";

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

  const isPlaying = state === "playing";
  const isLoading = state === "loading";
  const total = segments.length;
  const overall = total > 0 ? Math.min(1, (currentIndex + time.segmentProgress) / total) : 0;

  const chapterTitle = React.useMemo(() => {
    const chapterId = segments[currentIndex]?.chapterId;
    return document?.chapters.find((c) => c.id === chapterId)?.title;
  }, [document, segments, currentIndex]);

  // Space toggles playback, arrows step sentences, unless the user is typing.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable], [role=slider], button, [role=button]")) return;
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

  const seekFromPointer = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!total) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    seekTo(Math.round(ratio * (total - 1)));
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      {/* Seek line along the top edge of the bar */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Position in document"
        aria-valuemin={1}
        aria-valuemax={Math.max(1, total)}
        aria-valuenow={currentIndex + 1}
        aria-valuetext={`Sentence ${currentIndex + 1} of ${total}`}
        onClick={seekFromPointer}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") skipForward();
          if (e.key === "ArrowLeft") skipBackward();
          if (e.key === "Home") seekTo(0);
          if (e.key === "End") seekTo(total - 1);
        }}
        className="group absolute inset-x-0 -top-[5px] h-[10px] cursor-pointer focus-visible:outline-none"
      >
        <div className="absolute inset-x-0 top-[4px] h-[2px] bg-border transition-[height,top] group-hover:top-[3px] group-hover:h-[4px] group-focus-visible:h-[4px]">
          <div className="h-full bg-primary" style={{ width: `${overall * 100}%` }} />
        </div>
      </div>

      {(isLoading || state === "error") && (
        <div className="border-b border-border px-4 py-2 text-xs sm:px-6">
          <div className="mx-auto flex max-w-[1320px] items-center gap-3">
            {isLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                <span>
                  {modelProgress?.status === "fallback"
                    ? "This browser has no WebGPU, switching to the slower CPU path…"
                    : "Downloading the voice model. This happens once, then it's cached."}
                </span>
                <span className="ml-auto font-mono tabular-nums text-muted-foreground">
                  {Math.round((modelProgress?.progress ?? 0) * 100)}%
                </span>
              </>
            ) : (
              <>
                <span className="text-destructive">The voice model didn't load: {statusMessage || "unknown error"}.</span>
                <button
                  type="button"
                  className="link ml-auto font-medium"
                  onClick={() => setSettings({ engine: "webspeech", voiceId: "__default__" })}
                >
                  Use the system voice instead
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-[1320px] items-center gap-4 px-4 py-3 sm:gap-6 sm:px-6">
        <div className="flex items-center gap-1">
          <IconButton label="Previous sentence" onClick={skipBackward} disabled={!total}>
            <SkipBack className="h-[17px] w-[17px]" />
          </IconButton>
          <button
            type="button"
            disabled={!total}
            onClick={() => (isPlaying ? pause() : play())}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="grid h-11 w-11 place-items-center rounded-full bg-foreground text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-40"
          >
            {isLoading ? (
              <Loader2 className="h-[18px] w-[18px] animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-[18px] w-[18px] fill-current" />
            ) : (
              <Play className="h-[18px] w-[18px] translate-x-[1px] fill-current" />
            )}
          </button>
          <IconButton label="Next sentence" onClick={skipForward} disabled={!total}>
            <SkipForward className="h-[17px] w-[17px]" />
          </IconButton>
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[15px] leading-tight">
            {chapterTitle ?? document?.name ?? "Nothing loaded"}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {state === "paused" ? "Paused · " : ""}
            {voiceLabel(settings.voiceId)} · sentence {total ? currentIndex + 1 : 0} of {total.toLocaleString()}
          </p>
        </div>

        <span className="hidden font-mono text-xs tabular-nums text-muted-foreground sm:block">
          {formatDuration(time.currentTime)} / {time.duration > 0 ? formatDuration(time.duration) : "--:--"}
        </span>

        <button
          type="button"
          onClick={cycleSpeed}
          title="Reading speed"
          aria-label={`Reading speed ${settings.speed}x. Click to change.`}
          className="w-14 rounded border border-input py-1 text-center font-mono text-xs tabular-nums hover:bg-accent"
        >
          {Number(settings.speed.toFixed(2))}×
        </button>

        <IconButton label="Back to the start" onClick={() => seekTo(0)} disabled={!total} className="hidden sm:grid">
          <RotateCcw className="h-4 w-4" />
        </IconButton>
      </div>
    </div>
  );
}

function IconButton({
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
        "grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
