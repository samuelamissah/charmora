"use client";

import * as React from "react";
import {
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useNarration } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { cn, formatDuration } from "@/lib/utils";
import { voiceLabel } from "@/lib/tts/voices";

const BAR_COUNT = 140;
const SPEED_PRESETS = [1, 1.25, 1.5, 2];

function barHeight(index: number): number {
  const a = Math.sin(index * 1.7) * 0.5 + 0.5;
  const b = Math.sin(index * 0.53 + 1.3) * 0.5 + 0.5;
  const c = Math.sin(index * 0.19 + 4.1) * 0.5 + 0.5;
  return 16 + Math.round((a * 0.45 + b * 0.35 + c * 0.2) * 80);
}

export function AudioPlayer() {
  const {
    state,
    statusMessage,
    time,
    currentIndex,
    modelProgress,
    synthesis,
    play,
    pause,
    stop,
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
  const hasError = state === "error";
  const total = segments.length;
  const overall = total > 0 ? (currentIndex + time.segmentProgress) / total : 0;
  const activeBar = Math.floor(overall * BAR_COUNT);

  const bars = React.useMemo(() => Array.from({ length: BAR_COUNT }, (_, i) => barHeight(i)), []);

  const currentChapter = React.useMemo(() => {
    const chapterId = segments[currentIndex]?.chapterId;
    return document?.chapters.find((c) => c.id === chapterId);
  }, [document, segments, currentIndex]);

  const duration = time.duration || 0;

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-border/60 px-5 py-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-border bg-secondary font-mono text-[10px] font-semibold uppercase text-foreground">
          {document?.format ?? "doc"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-semibold">
            {document?.name ?? "No document loaded"}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {voiceLabel(settings.voiceId)} · {settings.speed.toFixed(1)}× ·{" "}
            {currentChapter ? currentChapter.title : `${total.toLocaleString()} segments`}
          </p>
        </div>
        {isPlaying && (
          <Badge variant="success" className="shrink-0">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </span>
            Playing
          </Badge>
        )}
        {state === "paused" && (
          <Badge variant="warning" className="shrink-0">
            Paused
          </Badge>
        )}
      </div>

      {/* Loading / model progress */}
      {isLoading && (
        <div className="border-b border-border/60 bg-primary/5 px-5 py-4">
          <div className="flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span className="font-medium">
              {modelProgress?.status === "fallback"
                ? "WebGPU unavailable — switching to WebAssembly…"
                : modelProgress?.status === "progress"
                ? `Downloading voice model — ${modelProgress.file ?? "weights"}`
                : "Preparing the neural voice model…"}
            </span>
            <span className="ml-auto font-mono text-xs text-muted-foreground">
              {Math.round((modelProgress?.progress ?? 0) * 100)}%
            </span>
          </div>
          <Progress value={(modelProgress?.progress ?? 0) * 100} className="mt-3 h-1.5" />
          <p className="mt-2 text-xs text-muted-foreground">
            This happens once. The model is cached in your browser for future sessions.
          </p>
        </div>
      )}

      {hasError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-destructive/20 bg-destructive/5 px-5 py-4"
        >
          <p className="min-w-0 flex-1 text-sm text-destructive">
            Voice model could not load: {statusMessage || "Unknown error"}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSettings({ engine: "webspeech", voiceId: "__default__" })}
          >
            Use system voice
          </Button>
        </div>
      )}

      {/* Waveform */}
      <div className="px-5 pt-5">
        <div
          className="group relative flex h-24 cursor-pointer items-center gap-[2px]"
          role="slider"
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={currentIndex}
          tabIndex={0}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            seekTo(Math.round(ratio * (total - 1)));
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") skipForward();
            if (e.key === "ArrowLeft") skipBackward();
          }}
        >
          {bars.map((height, i) => {
            const played = i <= activeBar;
            const isActive = i === activeBar;
            return (
              <span
                key={i}
                className={cn(
                  "w-full shrink-0 rounded-full transition-all duration-150",
                  isActive && "ring-1 ring-primary/40",
                )}
                style={{
                  height: `${played ? height : Math.max(10, height * 0.55)}%`,
                  background: played ? "hsl(var(--primary))" : "hsl(var(--border))",
                }}
              />
            );
          })}
        </div>

        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono tabular-nums">{formatDuration(time.currentTime)}</span>
          <span className="flex items-center gap-1.5">
            {synthesis && (
              <span className="text-[11px]">
                synthesised {synthesis.done}/{synthesis.total}
              </span>
            )}
            <span className="font-mono tabular-nums">
              {duration > 0 ? formatDuration(duration) : "--:--"}
            </span>
          </span>
        </div>
      </div>

      <div className="flex items-center justify-center gap-1.5 px-5 pt-4">
        <span className="mr-1 text-xs text-muted-foreground">Speed</span>
        {SPEED_PRESETS.map((speed) => (
          <button
            key={speed}
            type="button"
            aria-pressed={Math.abs(settings.speed - speed) < 0.001}
            onClick={() => setSettings({ speed })}
            className={cn(
              "rounded border px-2 py-1 text-xs font-medium",
              Math.abs(settings.speed - speed) < 0.001
                ? "border-primary bg-accent text-primary"
                : "border-border text-muted-foreground hover:bg-secondary",
            )}
          >
            {speed}×
          </button>
        ))}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-2 px-5 pb-5 pt-4">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={() => seekTo(0)} disabled={!total}>
              <RotateCcw className="h-[18px] w-[18px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Restart</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="secondary" size="icon" onClick={skipBackward} disabled={!total}>
              <SkipBack className="h-[18px] w-[18px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Previous sentence</TooltipContent>
        </Tooltip>

        <Button
          size="icon-lg"
          className="h-14 w-14 rounded-full"
          disabled={!total}
          onClick={() => (isPlaying ? pause() : play())}
          aria-label={isPlaying ? "Pause" : "Play"}
        >
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="h-5 w-5" />
          ) : (
            <Play className="h-5 w-5 translate-x-[1px]" />
          )}
        </Button>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="secondary" size="icon" onClick={skipForward} disabled={!total}>
              <SkipForward className="h-[18px] w-[18px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Next sentence</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={stop} disabled={!total}>
              <Square className="h-[15px] w-[15px] fill-current" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Stop</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
