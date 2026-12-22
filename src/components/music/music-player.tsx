"use client";

/**
 * The docked music bar and its full-screen view with lyrics, styled like the
 * reading player. Lyrics light up line by line when the song has timed
 * lyrics; otherwise the words are shown to read along.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronDown, ChevronUp, Loader2, Music2, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";

import { useMusic, useMusicTime } from "@/hooks/use-music";
import { currentLine, fetchLyrics } from "@/lib/music/lyrics";
import { useMusicStore } from "@/lib/music/store";
import type { Lyrics, MusicTrack } from "@/lib/music/types";
import { cn, formatDuration } from "@/lib/utils";

export function Artwork({ track, className }: { track: MusicTrack; className?: string }) {
  // The image, then the same path on each backup server, then a plain tile.
  const sources = React.useMemo(() => {
    if (!track.cover) return [];
    const list = [track.cover];
    try {
      const url = new URL(track.cover);
      for (const mirror of track.coverMirrors ?? []) list.push(`${mirror.replace(/\/$/, "")}${url.pathname}`);
    } catch {
      /* not a URL */
    }
    return list;
  }, [track.cover, track.coverMirrors]);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => setAttempt(0), [sources]);
  const failed = attempt >= sources.length;
  if (!track.cover || failed) {
    return (
      <span className={cn("grid shrink-0 place-items-center rounded-[4px] bg-plum text-gold", className)} aria-hidden>
        <Music2 className="h-1/3 w-1/3" />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={sources[attempt]}
      alt=""
      loading="lazy"
      onError={() => setAttempt((a) => a + 1)}
      className={cn("shrink-0 rounded-[4px] object-cover", className)}
    />
  );
}

function MusicPlayButton({ size = "md" }: { size?: "md" | "lg" }) {
  const { playing, loading, toggle, track } = useMusic();
  const icon = size === "lg" ? "h-7 w-7" : "h-[18px] w-[18px]";
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!track}
      aria-label={playing ? "Pause song" : "Play song"}
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-gold text-gold-foreground transition-transform duration-200 hover:scale-[1.04] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-plum disabled:opacity-40",
        size === "lg" ? "h-16 w-16 sm:h-[72px] sm:w-[72px]" : "h-11 w-11",
      )}
    >
      {loading && playing ? (
        <Loader2 className={cn(icon, "animate-spin")} />
      ) : playing ? (
        <Pause className={cn(icon, "fill-current")} />
      ) : (
        <Play className={cn(icon, "translate-x-[1px] fill-current")} />
      )}
    </button>
  );
}

function IconButton({ label, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "grid h-10 w-10 place-items-center rounded-full text-plum-muted transition-colors hover:bg-white/10 hover:text-plum-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70 disabled:opacity-40",
        className,
      )}
      {...props}
    />
  );
}

function MusicSeek({ className, large = false }: { className?: string; large?: boolean }) {
  const { current, duration } = useMusicTime();
  const { seek } = useMusic();
  const ratio = duration ? Math.min(1, current / duration) : 0;
  return (
    <div className={cn(large ? "" : "flex items-center gap-3", className)}>
      {!large && <span className="w-10 text-right font-mono text-[11px] tabular-nums text-plum-muted">{formatDuration(current)}</span>}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Position in song"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(current)}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          seek(((e.clientX - rect.left) / rect.width) * duration);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") seek(current + 5);
          if (e.key === "ArrowLeft") seek(current - 5);
        }}
        className={cn("group relative flex-1 cursor-pointer", large ? "h-6" : "h-4")}
      >
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-gold" style={{ width: `${ratio * 100}%` }} />
        </div>
        <div
          className={cn("absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold", !large && "opacity-0 group-hover:opacity-100")}
          style={{ left: `${ratio * 100}%` }}
        />
      </div>
      {large ? (
        <div className="mt-1 flex justify-between font-mono text-xs tabular-nums text-plum-muted">
          <span>{formatDuration(current)}</span>
          <span>{duration ? formatDuration(duration) : "--:--"}</span>
        </div>
      ) : (
        <span className="w-10 font-mono text-[11px] tabular-nums text-plum-muted">{duration ? formatDuration(duration) : "--:--"}</span>
      )}
    </div>
  );
}

/** Docked bar; shown instead of the reading bar while music has the focus. */
export function MusicBar() {
  const { track, next, previous, hasNext, stop } = useMusic();
  const focus = useMusicStore((s) => s.focus);
  const { current, duration } = useMusicTime();
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted || !track || focus !== "music") return null;

  return createPortal(
    <>
      <div className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-30 border-b border-white/10 bg-plum text-plum-foreground shadow-[0_-10px_30px_-18px_rgba(42,22,34,0.6)] md:bottom-0 md:border-b-0">
        <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2.5 sm:gap-x-6 sm:px-8 sm:py-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open the song"
            className="flex min-w-0 items-center gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70"
          >
            <Artwork track={track} className="h-11 w-11" />
            <span className="min-w-0">
              <span className="block truncate font-display text-[16px] leading-tight">{track.title}</span>
              <span className="mt-0.5 block truncate text-xs text-plum-muted">
                {track.artist}
                {track.preview ? " · 30-second preview" : ""}
              </span>
            </span>
          </button>
          <div className="flex flex-col items-center md:w-[min(40vw,520px)]">
            <div className="flex items-center gap-1 sm:gap-2">
              <IconButton label="Previous song" onClick={previous} className="hidden sm:grid">
                <SkipBack className="h-4 w-4 fill-current" />
              </IconButton>
              <MusicPlayButton />
              <IconButton label="Next song" onClick={next} disabled={!hasNext}>
                <SkipForward className="h-4 w-4 fill-current" />
              </IconButton>
            </div>
            <MusicSeek className="mt-2 hidden w-full md:flex" />
          </div>
          <div className="hidden items-center justify-end gap-1 md:flex">
            <IconButton label="Close the music player" onClick={stop}>
              <X className="h-[18px] w-[18px]" />
            </IconButton>
            <IconButton label="Open the song" onClick={() => setOpen(true)}>
              <ChevronUp className="h-5 w-5" />
            </IconButton>
          </div>
        </div>
        <div className="h-[3px] bg-white/10 md:hidden">
          <div className="h-full bg-gold" style={{ width: `${duration ? (current / duration) * 100 : 0}%` }} />
        </div>
        <div className="hidden h-[env(safe-area-inset-bottom)] md:block" />
      </div>
      <MusicNowPlaying open={open} onOpenChange={setOpen} />
    </>,
    window.document.body,
  );
}

function MusicNowPlaying({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { track, next, previous, hasNext, stop } = useMusic();
  const [view, setView] = React.useState<"lyrics" | "cover">("lyrics");
  if (!track) return null;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col bg-plum text-plum-foreground outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=open]:duration-500 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=closed]:duration-300 motion-reduce:!animate-none"
        >
          <DialogPrimitive.Title className="sr-only">
            {track.title} by {track.artist}
          </DialogPrimitive.Title>
          <div className="flex items-center gap-3 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-8 sm:pt-5">
            <DialogPrimitive.Close
              aria-label="Close"
              className="grid h-10 w-10 place-items-center rounded-full text-plum-muted hover:bg-white/10 hover:text-plum-foreground"
            >
              <ChevronDown className="h-6 w-6" />
            </DialogPrimitive.Close>
            <p className="kicker flex-1 text-center text-plum-muted">{track.preview ? "Preview" : "Now playing"}</p>
            <IconButton
              label="Stop the music"
              onClick={() => {
                onOpenChange(false);
                stop();
              }}
            >
              <X className="h-5 w-5" />
            </IconButton>
          </div>

          <div className="flex justify-center pb-2 lg:hidden" role="tablist" aria-label="View">
            <div className="flex rounded-full border border-white/15 p-0.5 text-[13px]">
              {(["lyrics", "cover"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={cn(
                    "rounded-full px-4 py-1.5 capitalize transition-colors",
                    view === v ? "bg-gold text-gold-foreground" : "text-plum-muted hover:text-plum-foreground",
                  )}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="mx-auto grid min-h-0 w-full max-w-[1280px] flex-1 gap-10 px-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:px-10 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-20 lg:pb-12 lg:pt-6">
            <div className={cn("no-scrollbar flex min-h-0 flex-col justify-center overflow-y-auto", view === "lyrics" && "max-lg:hidden")}>
              <div className="flex justify-center lg:justify-start [@media(max-height:480px)]:hidden">
                <Artwork
                  track={{ ...track, cover: track.coverLarge ?? track.cover }}
                  className="aspect-square w-[min(72vw,360px,42vh)] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)]"
                />
              </div>
              <div className="mt-8 min-w-0">
                <p className="truncate font-display text-[clamp(1.4rem,5vw,1.8rem)] leading-tight">{track.title}</p>
                <p className="mt-1 truncate text-sm text-plum-muted">
                  {track.artist}
                  {track.album ? ` · ${track.album}` : ""}
                </p>
              </div>
              <Transport className="mt-6" hasNext={hasNext} next={next} previous={previous} />
              <Credit track={track} />
            </div>

            <div className={cn("flex min-h-0 flex-col", view === "cover" && "max-lg:hidden")}>
              <div className="mb-4 flex items-center gap-3 lg:hidden">
                <Artwork track={track} className="h-12 w-12" />
                <div className="min-w-0">
                  <p className="truncate font-display text-lg leading-tight">{track.title}</p>
                  <p className="truncate text-xs text-plum-muted">{track.artist}</p>
                </div>
              </div>
              <div className="min-h-0 flex-1">
                <LyricsView track={track} />
              </div>
              <Transport className="shrink-0 pt-3 lg:hidden" hasNext={hasNext} next={next} previous={previous} />
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Transport({
  className,
  hasNext,
  next,
  previous,
}: {
  className?: string;
  hasNext: boolean;
  next: () => void;
  previous: () => void;
}) {
  return (
    <div className={className}>
      <MusicSeek large />
      <div className="mt-3 flex items-center justify-center gap-6">
        <IconButton label="Previous song" onClick={previous} className="h-12 w-12">
          <SkipBack className="h-5 w-5 fill-current" />
        </IconButton>
        <MusicPlayButton size="lg" />
        <IconButton label="Next song" onClick={next} disabled={!hasNext} className="h-12 w-12">
          <SkipForward className="h-5 w-5 fill-current" />
        </IconButton>
      </div>
    </div>
  );
}

function Credit({ track }: { track: MusicTrack }) {
  const label =
    track.source === "audius"
      ? "Free on Audius"
      : track.source === "deezer"
        ? "30-second preview from Deezer"
        : "From this device";
  return (
    <p className="mt-6 text-center text-xs text-plum-muted lg:text-left">
      {track.link ? (
        <a href={track.link} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-gold">
          {label}
        </a>
      ) : (
        label
      )}
      {" · "}Lyrics from LRCLIB
    </p>
  );
}

function LyricsView({ track }: { track: MusicTrack }) {
  const { current } = useMusicTime();
  const { seek } = useMusic();
  const [lyrics, setLyrics] = React.useState<Lyrics | null>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const lineRef = React.useRef<HTMLButtonElement | null>(null);
  const manualUntil = React.useRef(0);

  React.useEffect(() => {
    let live = true;
    setLyrics(null);
    void fetchLyrics(track).then((l) => live && setLyrics(l));
    return () => {
      live = false;
    };
  }, [track]);

  // A preview is a clip from the middle of the song, so timings can't line up.
  const synced = !track.preview && lyrics?.lines?.length ? lyrics.lines : null;
  const active = synced ? currentLine(synced, current) : -1;

  React.useLayoutEffect(() => {
    const box = boxRef.current;
    const line = lineRef.current;
    if (!box || !line || performance.now() < manualUntil.current) return;
    box.scrollTo({ top: line.offsetTop - box.clientHeight * 0.35, behavior: box.scrollTop === 0 ? "auto" : "smooth" });
  }, [active]);

  if (!lyrics) {
    return <p className="pt-10 text-sm text-plum-muted">Looking for the lyrics…</p>;
  }
  if (lyrics.instrumental) {
    return <p className="pt-10 font-display text-2xl text-plum-muted">Instrumental. Just listen.</p>;
  }
  if (!synced && !lyrics.plain) {
    return (
      <div className="pt-10">
        <p className="font-display text-2xl text-plum-foreground/70">No lyrics for this one.</p>
        <p className="mt-2 max-w-sm text-sm text-plum-muted">
          Lyrics come from LRCLIB, an open library that's strongest on well-known songs.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={boxRef}
      onWheel={() => (manualUntil.current = performance.now() + 4000)}
      onTouchMove={() => (manualUntil.current = performance.now() + 4000)}
      className="no-scrollbar relative h-full overflow-y-auto overscroll-contain [mask-image:linear-gradient(to_bottom,transparent,black_10%,black_82%,transparent)]"
    >
      {/* Timed lyrics start mid-screen so the sung line sits in the middle; plain words start at the top. */}
      <div className={synced ? "py-[28vh]" : "pb-[20vh] pt-8"}>
        {synced ? (
          synced.map((line, i) => (
            <button
              key={`${line.time}-${i}`}
              ref={i === active ? (el) => void (lineRef.current = el) : undefined}
              type="button"
              onClick={() => {
                manualUntil.current = 0;
                seek(line.time);
              }}
              className={cn(
                "block w-full py-1.5 text-left font-display text-[clamp(22px,5.4vw,34px)] leading-[1.25] transition-[color,opacity] duration-500",
                !line.text && "h-6",
                i === active ? "text-plum-foreground" : i < active ? "text-plum-foreground/30" : "text-plum-foreground/50",
              )}
            >
              {line.text || "♪"}
            </button>
          ))
        ) : (
          <>
            {track.preview && (
              <p className="kicker mb-6 text-gold">Lyrics for the full song</p>
            )}
            <p className="whitespace-pre-line font-display text-[clamp(20px,4.8vw,28px)] leading-[1.35] text-plum-foreground/80">
              {lyrics.plain}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
