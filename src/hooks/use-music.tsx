"use client";

/**
 * The music player behind the Music section. One <audio> element for the
 * whole app, so a song keeps playing while you move between pages. Music and
 * the narration voice never play over each other: starting one pauses the
 * other, and whichever played last owns the bottom bar and the lock screen.
 */
import * as React from "react";
import { toast } from "sonner";

import { useNarrationActions, useNarrationStatus } from "@/hooks/use-narration";
import { useMusicStore } from "@/lib/music/store";
import type { MusicTrack } from "@/lib/music/types";

interface MusicStatus {
  track: MusicTrack | null;
  playing: boolean;
  loading: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
}

interface MusicActions {
  playQueue: (queue: MusicTrack[], index: number) => void;
  toggle: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  stop: () => void;
}

const StatusContext = React.createContext<MusicStatus | null>(null);
const ActionsContext = React.createContext<MusicActions | null>(null);
const TimeContext = React.createContext<{ current: number; duration: number }>({ current: 0, duration: 0 });

export function MusicProvider({ children }: { children: React.ReactNode }) {
  const queue = useMusicStore((s) => s.queue);
  const index = useMusicStore((s) => s.index);
  const track = queue[index] ?? null;
  const narration = useNarrationActions();
  const { state: narrationState } = useNarrationStatus();
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [time, setTime] = React.useState({ current: 0, duration: 0 });

  const audio = React.useCallback(() => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const next = React.useCallback(() => {
    const { queue: q, index: i, setIndex } = useMusicStore.getState();
    if (i < q.length - 1) setIndex(i + 1);
    else {
      audio().pause();
      audio().currentTime = 0;
    }
  }, [audio]);

  // Wire up the element once.
  React.useEffect(() => {
    const el = audio();
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onWaiting = () => setLoading(true);
    const onPlaying = () => setLoading(false);
    const onTime = () => setTime({ current: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : 0 });
    const onEnded = () => next();
    const onError = () => {
      setLoading(false);
      if (!el.src) return;
      toast.error("That song wouldn't play", { description: "Skipping to the next one." });
      next();
    };
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("waiting", onWaiting);
    el.addEventListener("playing", onPlaying);
    el.addEventListener("canplay", onPlaying);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onTime);
    el.addEventListener("ended", onEnded);
    el.addEventListener("error", onError);
    return () => {
      el.pause();
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("waiting", onWaiting);
      el.removeEventListener("playing", onPlaying);
      el.removeEventListener("canplay", onPlaying);
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onTime);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("error", onError);
    };
  }, [audio, next]);

  // A new track: load and play it (and step the voice aside).
  const wantPlay = React.useRef(false);
  React.useEffect(() => {
    const el = audio();
    if (!track) {
      el.removeAttribute("src");
      el.load();
      return;
    }
    if (el.src !== track.stream) {
      el.src = track.stream;
      setTime({ current: 0, duration: track.preview ? 30 : track.duration });
    }
    if (wantPlay.current) {
      setLoading(true);
      void el.play().catch(() => setLoading(false));
      useMusicStore.getState().addRecent(track);
    }
  }, [track, audio]);

  // The voice started: music steps aside.
  React.useEffect(() => {
    if (narrationState === "playing" || narrationState === "loading") {
      if (!audio().paused) audio().pause();
      useMusicStore.getState().setFocus("narration");
    }
  }, [narrationState, audio]);

  const takeFocus = React.useCallback(() => {
    narration.pause();
    useMusicStore.getState().setFocus("music");
  }, [narration]);

  const playQueue = React.useCallback(
    (q: MusicTrack[], i: number) => {
      takeFocus();
      wantPlay.current = true;
      const current = useMusicStore.getState();
      const same = current.queue[current.index]?.id === q[i]?.id;
      useMusicStore.getState().setQueue(q, i);
      // Same song tapped again: just (re)start it; the effect above won't fire.
      if (same) {
        audio().currentTime = 0;
        void audio().play().catch(() => undefined);
      }
    },
    [takeFocus, audio],
  );

  const toggle = React.useCallback(() => {
    const el = audio();
    if (!el.src) return;
    if (el.paused) {
      takeFocus();
      wantPlay.current = true;
      void el.play().catch(() => undefined);
    } else el.pause();
  }, [audio, takeFocus]);

  const pause = React.useCallback(() => audio().pause(), [audio]);

  const previous = React.useCallback(() => {
    const el = audio();
    const { index: i, setIndex } = useMusicStore.getState();
    if (el.currentTime > 4 || i === 0) el.currentTime = 0;
    else setIndex(i - 1);
  }, [audio]);

  const seek = React.useCallback(
    (seconds: number) => {
      const el = audio();
      el.currentTime = Math.max(0, Math.min(seconds, Number.isFinite(el.duration) ? el.duration : seconds));
    },
    [audio],
  );

  const stop = React.useCallback(() => {
    audio().pause();
    useMusicStore.getState().setQueue([], 0);
    useMusicStore.getState().setFocus("narration");
  }, [audio]);

  // Lock screen and media keys while music has focus.
  const focus = useMusicStore((s) => s.focus);
  React.useEffect(() => {
    if (focus !== "music" || !track || !("mediaSession" in navigator)) return;
    const artwork = track.coverLarge ?? track.cover;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album ?? (track.preview ? "Preview" : "Charmora"),
      artwork: artwork ? [{ src: artwork, sizes: "512x512" }] : [],
    });
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => toggle()],
      ["pause", () => pause()],
      ["nexttrack", () => next()],
      ["previoustrack", () => previous()],
      ["seekto", (d) => d.seekTime !== undefined && seek(d.seekTime)],
    ];
    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        /* unsupported */
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          navigator.mediaSession.setActionHandler(action, null);
        } catch {
          /* ignore */
        }
      }
    };
  }, [focus, track, toggle, pause, next, previous, seek]);

  const status = React.useMemo<MusicStatus>(
    () => ({ track, playing, loading, hasNext: index < queue.length - 1, hasPrevious: index > 0 }),
    [track, playing, loading, index, queue.length],
  );
  const actions = React.useMemo<MusicActions>(
    () => ({ playQueue, toggle, pause, next, previous, seek, stop }),
    [playQueue, toggle, pause, next, previous, seek, stop],
  );

  return (
    <ActionsContext.Provider value={actions}>
      <StatusContext.Provider value={status}>
        <TimeContext.Provider value={time}>{children}</TimeContext.Provider>
      </StatusContext.Provider>
    </ActionsContext.Provider>
  );
}

export function useMusic() {
  const status = React.useContext(StatusContext);
  const actions = React.useContext(ActionsContext);
  if (!status || !actions) throw new Error("useMusic must be used inside <MusicProvider>");
  return { ...status, ...actions };
}

export function useMusicTime() {
  return React.useContext(TimeContext);
}
