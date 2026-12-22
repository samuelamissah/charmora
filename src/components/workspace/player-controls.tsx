"use client";

/**
 * Pieces shared by the docked player bar and the full-screen "Now Playing" view.
 * Everything here sits on the plum background.
 */
import * as React from "react";
import { Bookmark, BookmarkCheck, CloudRain, Loader2, Moon, Pause, Play, Quote, SkipBack, SkipForward } from "lucide-react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useNarration, type SleepTimer } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { AMBIENT_SOUNDS, getAmbientPlayer } from "@/lib/ambient";
import { cn, formatDuration } from "@/lib/utils";

export const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export function useCycleSpeed() {
  const speed = useAppStore((s) => s.settings.speed);
  const setSettings = useAppStore((s) => s.setSettings);
  return React.useCallback(() => {
    const next = SPEEDS.find((s) => s > speed + 0.001) ?? SPEEDS[0];
    setSettings({ speed: next });
  }, [speed, setSettings]);
}

/** Position through the queued text, 0..1, including progress within the sentence. */
export function useOverallProgress() {
  const { currentIndex, time } = useNarration();
  const total = useAppStore((s) => s.segments.length);
  return total > 0 ? Math.min(1, (currentIndex + time.segmentProgress) / total) : 0;
}

export function PlayButton({ size = "md" }: { size?: "md" | "lg" }) {
  const { state, play, pause } = useNarration();
  const total = useAppStore((s) => s.segments.length);
  const isPlaying = state === "playing";
  const icon = size === "lg" ? "h-7 w-7" : "h-[18px] w-[18px]";

  return (
    <button
      type="button"
      disabled={!total}
      onClick={() => (isPlaying ? pause() : play())}
      aria-label={isPlaying ? "Pause" : "Play"}
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-gold text-gold-foreground transition-transform duration-200 hover:scale-[1.04] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-plum disabled:opacity-40",
        size === "lg" ? "h-16 w-16 sm:h-[72px] sm:w-[72px]" : "h-11 w-11",
      )}
    >
      {state === "loading" ? (
        <Loader2 className={cn(icon, "animate-spin")} />
      ) : isPlaying ? (
        <Pause className={cn(icon, "fill-current")} />
      ) : (
        <Play className={cn(icon, "translate-x-[1px] fill-current")} />
      )}
    </button>
  );
}

export function TransportButton({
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
        "grid h-10 w-10 place-items-center rounded-full text-plum-muted sm:h-9 sm:w-9 transition-colors hover:bg-white/10 hover:text-plum-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70 disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** Seek line with elapsed / total time either side. */
export function SeekBar({ size = "md", className }: { size?: "md" | "lg"; className?: string }) {
  const { time, currentIndex, seekTo, skipForward, skipBackward } = useNarration();
  const total = useAppStore((s) => s.segments.length);
  const overall = useOverallProgress();
  const [hover, setHover] = React.useState<number | null>(null);

  const ratioAt = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  };

  const timeClass = cn(
    "font-mono tabular-nums text-plum-muted",
    size === "lg" ? "text-xs" : "w-11 text-[11px]",
  );

  const track = (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Position in document"
      aria-valuemin={1}
      aria-valuemax={Math.max(1, total)}
      aria-valuenow={currentIndex + 1}
      aria-valuetext={`Sentence ${currentIndex + 1} of ${total}`}
      onClick={(e) => total && seekTo(Math.round(ratioAt(e) * (total - 1)))}
      onMouseMove={(e) => setHover(ratioAt(e))}
      onMouseLeave={() => setHover(null)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") skipForward();
        if (e.key === "ArrowLeft") skipBackward();
        if (e.key === "Home") seekTo(0);
        if (e.key === "End") seekTo(total - 1);
      }}
      className={cn("group relative flex-1 cursor-pointer focus-visible:outline-none", size === "lg" ? "h-6" : "h-4")}
    >
      <div
        className={cn(
          "absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-white/15 group-focus-visible:ring-2 group-focus-visible:ring-gold/60",
          size === "lg" ? "h-1 group-hover:h-1.5" : "h-[3px]",
        )}
      >
        {hover !== null && (
          <div className="absolute inset-y-0 left-0 bg-white/15" style={{ width: `${hover * 100}%` }} />
        )}
        <div className="relative h-full rounded-full bg-gold" style={{ width: `${overall * 100}%` }} />
      </div>
      <div
        className={cn(
          "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
          size === "lg" ? "h-3.5 w-3.5 opacity-100" : "h-3 w-3 opacity-0",
        )}
        style={{ left: `${overall * 100}%` }}
      />
    </div>
  );

  const elapsed = formatDuration(time.currentTime);
  const length = time.duration > 0 ? formatDuration(time.duration) : "--:--";

  if (size === "lg") {
    return (
      <div className={className}>
        {track}
        <div className={cn("mt-1 flex justify-between", timeClass)}>
          <span>{elapsed}</span>
          <span>{length}</span>
        </div>
      </div>
    );
  }
  return (
    <div className={cn("flex w-full items-center gap-3", className)}>
      <span className={cn(timeClass, "text-right")}>{elapsed}</span>
      {track}
      <span className={timeClass}>{length}</span>
    </div>
  );
}

/* ------------------------- skipping and chapters ------------------------- */

/** Circular-arrow icon with the number of seconds in the middle. */
function SecondsIcon({ seconds, direction, className }: { seconds: number; direction: "back" | "forward"; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.7">
      <g transform={direction === "forward" ? "translate(24 0) scale(-1 1)" : undefined}>
        <path d="M5.5 8.2A8 8 0 1 1 4 12.6" strokeLinecap="round" />
        <path d="M5.2 3.8v4.6h4.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <text x="12" y="15.6" textAnchor="middle" fontSize="7.6" fontWeight="600" fill="currentColor" stroke="none" fontFamily="var(--font-sans)">
        {seconds}
      </text>
    </svg>
  );
}

export function SkipSecondsButton({
  direction,
  size = "md",
  className,
}: {
  direction: "back" | "forward";
  size?: "md" | "lg";
  className?: string;
}) {
  const { skipSeconds } = useNarration();
  const total = useAppStore((s) => s.segments.length);
  return (
    <TransportButton
      label={direction === "back" ? "Back 15 seconds" : "Forward 15 seconds"}
      onClick={() => skipSeconds(direction === "back" ? -15 : 15)}
      disabled={!total}
      className={cn(size === "lg" && "h-11 w-11 sm:h-12 sm:w-12", className)}
    >
      <SecondsIcon seconds={15} direction={direction} className={size === "lg" ? "h-7 w-7" : "h-[22px] w-[22px]"} />
    </TransportButton>
  );
}

export function ChapterButton({
  direction,
  size = "md",
  className,
}: {
  direction: "previous" | "next";
  size?: "md" | "lg";
  className?: string;
}) {
  const { nextChapter, previousChapter } = useNarration();
  const chapters = useAppStore((s) => new Set(s.segments.map((x) => x.chapterId)).size);
  const icon = size === "lg" ? "h-5 w-5" : "h-4 w-4";
  return (
    <TransportButton
      label={direction === "previous" ? "Previous chapter" : "Next chapter"}
      onClick={direction === "previous" ? previousChapter : nextChapter}
      disabled={chapters < 2 && direction === "next"}
      className={cn(size === "lg" && "h-10 w-10 sm:h-11 sm:w-11", className)}
    >
      {direction === "previous" ? <SkipBack className={cn(icon, "fill-current")} /> : <SkipForward className={cn(icon, "fill-current")} />}
    </TransportButton>
  );
}

/* -------------------------------- bookmarks ------------------------------ */

export function useCurrentBookmark() {
  const { currentSegment } = useNarration();
  const documentId = useAppStore((s) => s.document?.id);
  const bookmarks = useAppStore((s) => (documentId ? s.bookmarks[documentId] : undefined));
  return React.useMemo(
    () =>
      currentSegment && bookmarks
        ? bookmarks.find((b) => b.blockId === currentSegment.blockId && b.offset === currentSegment.offset)
        : undefined,
    [bookmarks, currentSegment],
  );
}

export function BookmarkButton({ className }: { className?: string }) {
  const { currentSegment } = useNarration();
  const documentId = useAppStore((s) => s.document?.id);
  const addBookmark = useAppStore((s) => s.addBookmark);
  const removeBookmark = useAppStore((s) => s.removeBookmark);
  const existing = useCurrentBookmark();

  const toggle = () => {
    if (!currentSegment || !documentId) return;
    if (existing) {
      removeBookmark(documentId, existing.id);
      toast("Bookmark removed");
      return;
    }
    addBookmark({
      documentId,
      blockId: currentSegment.blockId,
      offset: currentSegment.offset,
      chapterId: currentSegment.chapterId,
      text: currentSegment.text,
    });
    toast("Bookmarked", { description: "Find it again in the Find tab." });
  };

  return (
    <TransportButton
      label={existing ? "Remove bookmark" : "Bookmark this sentence"}
      onClick={toggle}
      disabled={!currentSegment}
      aria-pressed={Boolean(existing)}
      className={cn(existing && "text-gold hover:text-gold", className)}
    >
      {existing ? <BookmarkCheck className="h-[18px] w-[18px] fill-current" /> : <Bookmark className="h-[18px] w-[18px]" />}
    </TransportButton>
  );
}

/* ------------------------------- sleep timer ----------------------------- */

const SLEEP_MINUTES = [5, 10, 15, 30, 45, 60];

function useCountdown(sleep: SleepTimer | null) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (sleep?.kind !== "time") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sleep]);
  if (sleep?.kind !== "time") return null;
  return Math.max(0, Math.round((sleep.endsAt - now) / 1000));
}

export function SleepTimerMenu({ className, align = "end" }: { className?: string; align?: "start" | "center" | "end" }) {
  const { sleep, setSleepTimer } = useNarration();
  const left = useCountdown(sleep);
  const label =
    left !== null
      ? formatDuration(left)
      : sleep?.kind === "chapter"
        ? "End of chapter"
        : null;
  const bedtime = useAppStore((s) => s.prefs.bedtime);
  const setPrefs = useAppStore((s) => s.setPrefs);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label ? `Sleep timer: ${label}` : "Sleep timer"}
          title="Sleep timer"
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-full px-2 text-plum-muted transition-colors hover:bg-white/10 hover:text-plum-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70",
            label && "text-gold hover:text-gold",
            className,
          )}
        >
          <Moon className={cn("h-[17px] w-[17px]", label && "fill-current")} />
          {label && <span className="font-mono text-[11px] tabular-nums">{label}</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} side="top" className="z-[60] min-w-[12rem]">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Stop playing after…</DropdownMenuLabel>
        {SLEEP_MINUTES.map((minutes) => (
          <DropdownMenuItem key={minutes} onSelect={() => setSleepTimer(minutes)}>
            {minutes} minutes
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onSelect={() => setSleepTimer("chapter")}>End of this chapter</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={bedtime}
          onCheckedChange={(value) => setPrefs({ bedtime: Boolean(value) })}
          onSelect={(e) => e.preventDefault()}
        >
          Dim the screen while it runs
        </DropdownMenuCheckboxItem>
        <p className="px-2 pb-1.5 text-[11px] leading-snug text-muted-foreground">
          The voice fades out gently at the end.
        </p>
        {sleep && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setSleepTimer(null)}>Turn off timer</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ---------------------------- background sound --------------------------- */

export function AmbientMenu({ className, align = "end" }: { className?: string; align?: "start" | "center" | "end" }) {
  const ambient = useAppStore((s) => s.prefs.ambient);
  const volume = useAppStore((s) => s.prefs.ambientVolume);
  const ownTrack = useAppStore((s) => s.prefs.ownTrackName);
  const setPrefs = useAppStore((s) => s.setPrefs);
  const { state } = useNarration();
  const current = AMBIENT_SOUNDS.find((s) => s.id === ambient);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={current ? `Background sound: ${current.label}` : "Background sound"}
          title="Background sound"
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-full px-2 text-plum-muted transition-colors hover:bg-white/10 hover:text-plum-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70",
            current && "text-gold hover:text-gold",
            className,
          )}
        >
          <CloudRain className="h-[17px] w-[17px]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} side="top" className="z-[60] w-[15rem]">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Play quietly underneath</DropdownMenuLabel>
        {/* "Your music" appears once a song has been chosen in Settings. */}
        {AMBIENT_SOUNDS.filter((sound) => sound.id !== "own" || ownTrack).map((sound) => (
          <DropdownMenuCheckboxItem
            key={sound.id}
            checked={ambient === sound.id}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(on) => {
              setPrefs({ ambient: on ? sound.id : null });
              // Start right away inside the tap if the voice is already going.
              if (on && state === "playing") {
                const player = getAmbientPlayer();
                player.setSound(sound.id);
                player.play();
              }
            }}
          >
            <span className="flex flex-col">
              <span>{sound.label}</span>
              <span className="text-[11px] text-muted-foreground">
                {sound.id === "own" && ownTrack ? ownTrack : sound.hint}
              </span>
            </span>
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <div className="px-2 pb-2 pt-1">
          <div className="mb-2 flex items-baseline justify-between text-xs">
            <span className="text-muted-foreground">Volume</span>
            <span className="font-mono tabular-nums text-muted-foreground">{Math.round(volume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setPrefs({ ambientVolume: Number(e.target.value) })}
            aria-label="Background sound volume"
            // Keep arrow keys for the slider, not the menu.
            onKeyDown={(e) => e.stopPropagation()}
            className="w-full accent-[hsl(var(--primary))]"
          />
        </div>
        {ambient && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setPrefs({ ambient: null })}>Turn off</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ------------------------------- share a line ---------------------------- */

export function ShareLineButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const { currentSegment } = useNarration();
  return (
    <TransportButton label="Share this line" onClick={onClick} disabled={!currentSegment} className={className}>
      <Quote className="h-[17px] w-[17px]" />
    </TransportButton>
  );
}
