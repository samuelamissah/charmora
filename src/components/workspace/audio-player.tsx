"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronUp, Loader2 } from "lucide-react";

import { DocumentCover } from "@/components/document-cover";
import { useNarration } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { voiceLabel } from "@/lib/tts/voices";
import { useMusicStore } from "@/lib/music/store";
import { NowPlaying } from "./now-playing";
import { ShareClipDialog } from "./share-clip-dialog";
import { BedtimeOverlay } from "./bedtime-overlay";
import {
  AmbientMenu,
  BookmarkButton,
  ChapterButton,
  PlayButton,
  SeekBar,
  ShareLineButton,
  SkipSecondsButton,
  SleepTimerMenu,
  TransportButton,
  useCycleSpeed,
  useOverallProgress,
} from "./player-controls";

export function AudioPlayer() {
  const {
    state,
    statusMessage,
    currentIndex,
    modelProgress,
    play,
    pause,
    skipForward,
    skipBackward,
    skipSeconds,
    nextChapter,
    previousChapter,
  } = useNarration();
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const cycleSpeed = useCycleSpeed();
  const musicFocus = useMusicStore((s) => s.focus);
  const hasMusic = useMusicStore((s) => s.queue.length > 0);
  // The lock screen belongs to the music while it has the floor.
  const ownsMediaSession = !(musicFocus === "music" && hasMusic);
  const overall = useOverallProgress();
  const [expanded, setExpanded] = React.useState(false);
  const [sharing, setSharing] = React.useState(false);

  const isPlaying = state === "playing";
  const isLoading = state === "loading";
  const total = segments.length;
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
      // Space controls the music instead while a song has the floor.
      const music = useMusicStore.getState();
      if (music.focus === "music" && music.queue.length) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (isPlaying) pause();
        else play();
      } else if (e.key === "ArrowRight") {
        if (e.shiftKey) nextChapter();
        else skipForward();
      } else if (e.key === "ArrowLeft") {
        if (e.shiftKey) previousChapter();
        else skipBackward();
      } else if (e.key === "j" || e.key === "J") skipSeconds(-15);
      else if (e.key === "l" || e.key === "L") skipSeconds(15);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isPlaying, pause, play, skipForward, skipBackward, skipSeconds, nextChapter, previousChapter]);

  // Lock screen, notification and hardware media keys, where the browser supports it.
  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !document || !ownsMediaSession) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: chapterTitle ?? title,
      artist: document.metadata.author || title,
      album: "Charmora",
    });
  }, [document, chapterTitle, title, ownsMediaSession]);

  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !ownsMediaSession) return;
    navigator.mediaSession.playbackState = isPlaying ? "playing" : state === "paused" ? "paused" : "none";
  }, [isPlaying, state, ownsMediaSession]);

  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !ownsMediaSession) return;
    const session = navigator.mediaSession;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => play()],
      ["pause", () => pause()],
      // Lock-screen buttons behave like an audiobook app: ±15 s and chapters.
      ["seekbackward", () => skipSeconds(-15)],
      ["seekforward", () => skipSeconds(15)],
      ["previoustrack", () => previousChapter()],
      ["nexttrack", () => nextChapter()],
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        /* action not supported */
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null);
        } catch {
          /* ignore */
        }
      }
    };
  }, [play, pause, skipSeconds, previousChapter, nextChapter, ownsMediaSession]);

  // Rendered into <body> so no transformed or overflow-clipped ancestor can
  // pull it out of its place at the bottom of the screen.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  // While music has the floor, its own bar takes this place.
  if (!mounted || !document || (musicFocus === "music" && hasMusic)) return null;

  return createPortal(
    <>
      <div className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-30 border-b border-white/10 bg-plum md:bottom-0 md:border-b-0 text-plum-foreground shadow-[0_-10px_30px_-18px_rgba(42,22,34,0.6)]">
        {(isLoading || state === "error") && (
          // Floats above the bar so the bar itself never changes height.
          <div className="absolute inset-x-0 bottom-full border-b border-white/10 bg-plum px-4 py-2 text-xs sm:px-8">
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
                  <span className="text-[#F3B7A8]">
                    {settings.engine === "groq"
                      ? `The Cloud voice stopped: ${statusMessage || "unknown error"}`
                      : `The voice model didn't load: ${statusMessage || "unknown error"}.`}
                  </span>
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

        <div className="mx-auto grid max-w-[1320px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2.5 sm:py-3 sm:gap-x-6 sm:px-8 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-x-8">
          {/* Now playing: opens the full-screen view */}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            disabled={!document}
            aria-label="Open now playing"
            className="group flex min-w-0 items-center gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70"
          >
            {document && (
              <DocumentCover
                title={title}
                format={document.format}
                image={document.metadata.cover}
                size="sm"
                className="hidden transition-transform duration-300 group-hover:-translate-y-0.5 sm:flex"
              />
            )}
            <span className="min-w-0">
              <span className="flex items-center gap-2 truncate font-display text-[16px] leading-tight">
                <span className="truncate">{chapterTitle ?? title}</span>
              </span>
              <span className="mt-0.5 block truncate text-xs text-plum-muted">
                {state === "paused" ? "Paused · " : ""}
                {voiceLabel(settings.voiceId)}
              </span>
            </span>
          </button>

          {/* Transport + seek */}
          <div className="order-first flex flex-col items-center md:order-none md:w-[min(40vw,520px)]">
            <div className="flex items-center gap-1 sm:gap-2">
              <ChapterButton direction="previous" className="hidden md:grid" />
              <SkipSecondsButton direction="back" />
              <PlayButton />
              <SkipSecondsButton direction="forward" />
              <ChapterButton direction="next" className="hidden md:grid" />
            </div>
            <SeekBar className="mt-2 hidden md:flex" />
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
              className="hidden h-8 min-w-[3.25rem] rounded-full border border-white/20 px-2 font-mono text-xs tabular-nums transition-colors hover:border-gold hover:text-gold lg:block"
            >
              {Number(settings.speed.toFixed(2))}×
            </button>
            <ShareLineButton onClick={() => setSharing(true)} className="hidden lg:grid" />
            <BookmarkButton className="hidden sm:grid" />
            <AmbientMenu className="hidden sm:flex" />
            <SleepTimerMenu className="hidden sm:flex" />
            <TransportButton label="Open now playing" onClick={() => setExpanded(true)} disabled={!document}>
              <ChevronUp className="h-5 w-5" />
            </TransportButton>
          </div>
        </div>

        {/* Clear the iPhone home indicator when installed */}
        {/* On phones the tab bar below already covers the home-indicator area. */}
        <div className="hidden h-[env(safe-area-inset-bottom)] md:block" />
        {/* Mobile progress line */}
        <div className="h-[3px] bg-white/10 md:hidden">
          <div className="h-full bg-gold" style={{ width: `${overall * 100}%` }} />
        </div>
      </div>

      <NowPlaying open={expanded} onOpenChange={setExpanded} onShare={() => setSharing(true)} />
      <ShareClipDialog open={sharing} onOpenChange={setSharing} />
      <BedtimeOverlay />
    </>,
    window.document.body,
  );
}
