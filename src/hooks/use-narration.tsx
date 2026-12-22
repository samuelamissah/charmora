"use client";

import * as React from "react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store/app-store";
import { useStatsStore } from "@/lib/store/stats-store";
import { getAmbientPlayer } from "@/lib/ambient";
import { NarrationController, type NarrationState } from "@/lib/tts/narration";
import type { ModelProgress } from "@/lib/tts/engine";
import type { SpeechSegment } from "@/lib/types";

/** Where to jump: a sentence inside a paragraph (search results, bookmarks) or a chapter. */
export interface JumpTarget {
  chapterId: string;
  blockId?: string;
  offset?: number;
}

export type SleepTimer =
  | { kind: "time"; minutes: number; endsAt: number }
  | { kind: "chapter"; chapterId: string };

/** The voice and background sound fade out over this long before the timer stops playback. */
const SLEEP_FADE_SECONDS = 45;
export const SLEEP_ENDED_EVENT = "charmora:sleep-ended";

export type SleepOption = number | "chapter" | null;

/** Ask the reader to scroll the current sentence into view. */
export function revealCurrentSentence() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("charmora:reveal"));
}

export interface NarrationStatus {
  state: NarrationState;
  statusMessage: string;
  currentIndex: number;
  currentSegment: SpeechSegment | undefined;
  modelProgress: ModelProgress | null;
  synthesis: { done: number; total: number } | null;
  engineReady: boolean;
  sleep: SleepTimer | null;
}

export interface NarrationActions {
  play: (fromIndex?: number) => void;
  pause: () => void;
  toggle: () => void;
  stop: () => void;
  skipForward: () => void;
  skipBackward: () => void;
  seekTo: (index: number) => void;
  /** Start reading at a chapter, selecting it first if it isn't queued. */
  playChapter: (chapterId: string) => void;
  /** Go to a sentence or chapter, queueing its chapter if needed. */
  jumpTo: (target: JumpTarget, options?: { play?: boolean }) => void;
  skipSeconds: (delta: number) => void;
  nextChapter: () => void;
  previousChapter: () => void;
  setSleepTimer: (option: SleepOption) => void;
  loadModel: () => Promise<void>;
  controller: NarrationController;
}

export interface NarrationValue extends NarrationStatus, NarrationActions {
  time: { currentTime: number; duration: number; segmentProgress: number };
}

const NarrationStatusContext = React.createContext<NarrationStatus | null>(null);
const NarrationActionsContext = React.createContext<NarrationActions | null>(null);
const NarrationTimeContext = React.createContext<NarrationValue["time"] | null>(null);

export function NarrationProvider({ children }: { children: React.ReactNode }) {
  const settings = useAppStore((s) => s.settings);
  const segments = useAppStore((s) => s.segments);
  const documentId = useAppStore((s) => s.document?.id);
  const documentName = useAppStore((s) => s.document?.name);
  const saveProgress = useAppStore((s) => s.saveProgress);

  const controllerRef = React.useRef<NarrationController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new NarrationController(settings);
  }
  const controller = controllerRef.current;

  const [state, setState] = React.useState<NarrationState>("idle");
  const [statusMessage, setStatusMessage] = React.useState("");
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [modelProgress, setModelProgress] = React.useState<ModelProgress | null>(null);
  const [synthesis, setSynthesis] = React.useState<{ done: number; total: number } | null>(null);
  const [time, setTime] = React.useState({ currentTime: 0, duration: 0, segmentProgress: 0 });
  const [engineReady, setEngineReady] = React.useState(false);
  const lastProgressUpdate = React.useRef(0);

  React.useEffect(() => {
    controller.setCallbacks({
      onState: (next, message) => {
        setState(next);
        if (next === "loading") setModelProgress(null);
        if (message) setStatusMessage(message);
        if (next === "ready" || next === "playing") setEngineReady(true);
      },
      onSegment: (index) => setCurrentIndex(index),
      onProgress: (info) => {
        const now = performance.now();
        if (now - lastProgressUpdate.current >= 100 || info.segmentProgress >= 1) {
          lastProgressUpdate.current = now;
          setTime(info);
        }
      },
      onModelProgress: (progress) => {
        // Only re-render when the shown percentage or the stage actually changes.
        setModelProgress((prev) =>
          prev &&
          prev.status === progress.status &&
          prev.file === progress.file &&
          Math.round(prev.progress * 100) === Math.round(progress.progress * 100)
            ? prev
            : progress,
        );
        if (progress.status === "ready") {
          setTimeout(() => setModelProgress(null), 800);
        }
      },
      onSynthesis: (info) => setSynthesis(info),
      onError: (message) => {
        setStatusMessage(message);
        if (useAppStore.getState().settings.engine === "groq") {
          toast.error("The Cloud voice stopped", {
            description: message,
 action: {
              label: "Use Neural",
              onClick: () => useAppStore.getState().setSettings({ engine: "kokoro", voiceId: "af_heart" }),
            },
          });
        }
      },
      onSlow: () => {
        toast("This device is slow to make the Neural voice", {
          description: "The System voice starts instantly and never pauses, though it sounds flatter.",
          duration: 12000,
          action: {
            label: "Use System",
            onClick: () => useAppStore.getState().setSettings({ engine: "webspeech", voiceId: "__default__" }),
          },
        });
      },
      onSpeech: (speaking) => {
        if (useAppStore.getState().prefs.duck) getAmbientPlayer().duck(speaking);
      },
      onCloudLimit: (index) => {
        // Carry on with the on-device voice from the same sentence.
        const { settings, setSettings } = useAppStore.getState();
        const next = { ...settings, engine: "kokoro" as const, voiceId: "af_heart" };
        setSettings(next);
        controller.setSettings(next);
        void controller.play(index);
        toast("Switched to the Neural voice", {
          description: "Today's Cloud voice allowance is used up, so reading carries on with the on-device voice.",
          duration: 8000,
        });
      },
    });
    return () => controller.setCallbacks({});
  }, [controller]);

  React.useEffect(() => {
    controller.setSettings(settings);
  }, [controller, settings]);

  // Where to start when the segment list next changes (set by jumpTo).
  const pendingStart = React.useRef<(JumpTarget & { play: boolean }) | null>(null);
  const loadedDocId = React.useRef<string | undefined>(undefined);

  React.useEffect(() => {
    let start = 0;
    let autoplay = false;
    const pending = pendingStart.current;
    pendingStart.current = null;

    if (pending) {
      start = Math.max(0, findTarget(segments, pending));
      autoplay = pending.play;
    } else if (documentId && loadedDocId.current !== documentId) {
      // A different document was opened: pick up where the reader left off.
      const saved = useAppStore.getState().readingProgress[documentId];
      if (saved && saved.segmentIndex < segments.length) start = saved.segmentIndex;
    }
    loadedDocId.current = documentId;

    controller.setSegments(segments, start);
    setSynthesis(null);
    setTime({ currentTime: 0, duration: 0, segmentProgress: 0 });
    if (autoplay && segments.length) void controller.play(start);
    if (pending) requestAnimationFrame(revealCurrentSentence);
  }, [controller, segments, documentId]);

  // Persist reading position locally (throttled via the segment index).
  React.useEffect(() => {
    if (!documentId || !documentName) return;
    const total = Math.max(1, segments.length);
    saveProgress({
      documentId,
      documentName,
      segmentIndex: currentIndex,
      chapterId: segments[currentIndex]?.chapterId ?? "root",
      updatedAt: Date.now(),
      ratio: Math.min(1, currentIndex / total),
      cover: useAppStore.getState().document?.metadata.cover,
      format: useAppStore.getState().document?.format,
    });
  }, [currentIndex, documentId, documentName, segments, saveProgress]);

  // Background sound: started inside the tap (phones only allow audio to
  // start there), then kept in step with the voice.
  const startAmbient = React.useCallback(() => {
    if (useAppStore.getState().prefs.ambient) getAmbientPlayer().play();
  }, []);
  const play = React.useCallback(
    (fromIndex?: number) => {
      startAmbient();
      void controller.play(fromIndex);
    },
    [controller, startAmbient],
  );
  const pause = React.useCallback(() => controller.pause(), [controller]);
  const stop = React.useCallback(() => controller.stop(), [controller]);
  const skipForward = React.useCallback(() => controller.skipForward(), [controller]);
  const skipBackward = React.useCallback(() => controller.skipBackward(), [controller]);
  const seekTo = React.useCallback((index: number) => controller.seekTo(index), [controller]);
  const loadModel = React.useCallback(() => controller.ensureModel(), [controller]);
  const jumpTo = React.useCallback(
    (target: JumpTarget, options: { play?: boolean } = {}) => {
      const index = findTarget(controller.getSegments(), target);
      if (index >= 0) {
        if (options.play && controller.getState() !== "playing") void controller.play(index);
        else controller.seekTo(index);
        requestAnimationFrame(revealCurrentSentence);
        return;
      }
      // The chapter isn't queued: queue it (in document order), then jump once segments rebuild.
      const { document, selectedChapterIds, setSelectedChapters } = useAppStore.getState();
      if (!document || !document.chapters.some((c) => c.id === target.chapterId)) return;
      const order = new Map(document.chapters.map((c, i) => [c.id, i]));
      const ids = [...selectedChapterIds, target.chapterId].sort(
        (a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0),
      );
      pendingStart.current = { ...target, play: Boolean(options.play) };
      setSelectedChapters(ids);
    },
    [controller],
  );
  const playChapter = React.useCallback(
    (chapterId: string) => jumpTo({ chapterId }, { play: true }),
    [jumpTo],
  );
  const skipSeconds = React.useCallback((delta: number) => controller.seekBySeconds(delta), [controller]);
  const nextChapter = React.useCallback(() => {
    const segs = controller.getSegments();
    const index = controller.getIndex();
    const chapter = segs[index]?.chapterId;
    let i = index;
    while (i < segs.length && segs[i].chapterId === chapter) i += 1;
    if (i < segs.length) {
      controller.seekTo(i);
      requestAnimationFrame(revealCurrentSentence);
    }
  }, [controller]);
  const previousChapter = React.useCallback(() => {
    const segs = controller.getSegments();
    const index = controller.getIndex();
    if (!segs.length) return;
    const startOf = (at: number) => {
      let i = at;
      while (i > 0 && segs[i - 1].chapterId === segs[at].chapterId) i -= 1;
      return i;
    };
    const start = startOf(index);
    // Like a music player: first press restarts the chapter, a second goes back one.
    const target = index - start > 2 || start === 0 ? start : startOf(start - 1);
    controller.seekTo(target);
    requestAnimationFrame(revealCurrentSentence);
  }, [controller]);

  const ambient = useAppStore((s) => s.prefs.ambient);
  const ambientVolume = useAppStore((s) => s.prefs.ambientVolume);
  React.useEffect(() => {
    getAmbientPlayer().setSound(ambient);
  }, [ambient]);
  React.useEffect(() => {
    getAmbientPlayer().setVolume(ambientVolume);
  }, [ambientVolume]);
  React.useEffect(() => {
    const player = getAmbientPlayer();
    if (state === "playing" || state === "loading") player.play();
    else player.pause();
  }, [state]);

  // Listening time for the weekly summary, and finished books.
  React.useEffect(() => {
    if (state !== "playing") return;
    const timer = setInterval(() => useStatsStore.getState().addListening(5), 5000);
    return () => clearInterval(timer);
  }, [state]);
  const previousState = React.useRef<NarrationState>("idle");
  React.useEffect(() => {
    const was = previousState.current;
    previousState.current = state;
    if (was === "playing" && state === "ready" && segments.length > 0 && currentIndex >= segments.length - 1) {
      const { document } = useAppStore.getState();
      if (document) useStatsStore.getState().markFinished(document.id, document.metadata.title || document.name);
    }
  }, [state, currentIndex, segments.length]);

  // Sleep timer
  const [sleep, setSleep] = React.useState<SleepTimer | null>(null);
  const setSleepTimer = React.useCallback(
    (option: SleepOption) => {
      if (option === null) setSleep(null);
      else if (option === "chapter") {
        const chapterId = controller.getSegments()[controller.getIndex()]?.chapterId;
        if (chapterId) setSleep({ kind: "chapter", chapterId });
      } else setSleep({ kind: "time", minutes: option, endsAt: Date.now() + option * 60_000 });
    },
    [controller],
  );

  /** Stop where we are: pressing play later restarts the current sentence. */
  const finishSleep = React.useCallback(() => {
    const index = controller.getIndex();
    controller.pause();
    controller.seekTo(index);
    controller.setVolume(1);
    setSleep(null);
    window.dispatchEvent(new Event(SLEEP_ENDED_EVENT));
    toast("Sleep timer ended", { description: "Press play to carry on from here." });
  }, [controller]);

  // Timed: fade the voice and the background sound out over the last stretch.
  React.useEffect(() => {
    if (sleep?.kind !== "time") return;
    let fading = false;
    const timer = setInterval(() => {
      const left = (sleep.endsAt - Date.now()) / 1000;
      if (left <= SLEEP_FADE_SECONDS && !fading && controller.getState() === "playing") {
        fading = true;
        controller.setVolume(0, Math.max(0.5, left));
        getAmbientPlayer().fade(0, Math.max(0.5, left));
      }
      if (left <= 0) finishSleep();
    }, 500);
    return () => {
      clearInterval(timer);
      // Cancelled part-way through the fade: bring the sound back.
      if (fading) {
        controller.setVolume(1, 0.8);
        getAmbientPlayer().fade(1, 0.8);
      }
    };
  }, [sleep, controller, finishSleep]);

  // End of chapter: soften the last sentence, then stop when the next chapter begins.
  React.useEffect(() => {
    if (sleep?.kind !== "chapter") return;
    const segment = segments[currentIndex];
    if (!segment) return;
    if (segment.chapterId !== sleep.chapterId) {
      finishSleep();
      return;
    }
    if (segments[currentIndex + 1]?.chapterId !== sleep.chapterId && state === "playing") {
      const seconds = controller.estimateSegmentDuration(currentIndex);
      controller.setVolume(0.25, seconds);
      getAmbientPlayer().fade(0.25, seconds);
    }
  }, [sleep, currentIndex, segments, state, controller, finishSleep]);

  React.useEffect(() => {
    if (sleep) return;
    controller.setVolume(1, 0.5);
  }, [sleep, controller]);

  // Stop the timer if playback stops by other means at the end of the document.
  React.useEffect(() => {
    if (state === "ready" && sleep && currentIndex >= segments.length - 1) setSleep(null);
  }, [state, sleep, currentIndex, segments.length]);

  const toggle = React.useCallback(() => {
    if (controller.getState() === "playing") controller.pause();
    else {
      startAmbient();
      void controller.play();
    }
  }, [controller, startAmbient]);

  React.useEffect(() => () => controller.stop(), [controller]);

  const status = React.useMemo<NarrationStatus>(
    () => ({
      state,
      statusMessage,
      currentIndex,
      currentSegment: segments[currentIndex],
      modelProgress,
      synthesis,
      engineReady,
      sleep,
    }),
    [state, statusMessage, currentIndex, segments, modelProgress, synthesis, engineReady, sleep],
  );
  const actions = React.useMemo<NarrationActions>(
    () => ({
      play,
      pause,
      toggle,
      stop,
      skipForward,
      skipBackward,
      seekTo,
      playChapter,
      jumpTo,
      skipSeconds,
      nextChapter,
      previousChapter,
      setSleepTimer,
      loadModel,
      controller,
    }),
    [
      playChapter,
      jumpTo,
      skipSeconds,
      nextChapter,
      previousChapter,
      setSleepTimer,
      play,
      pause,
      toggle,
      stop,
      skipForward,
      skipBackward,
      seekTo,
      loadModel,
      controller,
    ],
  );

  return (
    <NarrationActionsContext.Provider value={actions}>
      <NarrationStatusContext.Provider value={status}>
        <NarrationTimeContext.Provider value={time}>{children}</NarrationTimeContext.Provider>
      </NarrationStatusContext.Provider>
    </NarrationActionsContext.Provider>
  );
}

export function useNarrationActions(): NarrationActions {
  const ctx = React.useContext(NarrationActionsContext);
  if (!ctx) throw new Error("useNarration must be used inside a <NarrationProvider>");
  return ctx;
}

export function useNarrationStatus(): NarrationStatus {
  const ctx = React.useContext(NarrationStatusContext);
  if (!ctx) throw new Error("useNarrationStatus must be used inside a <NarrationProvider>");
  return ctx;
}

export function useNarrationTime(): NarrationValue["time"] {
  const ctx = React.useContext(NarrationTimeContext);
  if (!ctx) throw new Error("useNarrationTime must be used inside a <NarrationProvider>");
  return ctx;
}

export function useNarration(): NarrationValue {
  return {
    ...useNarrationActions(),
    ...useNarrationStatus(),
    time: useNarrationTime(),
  };
}

/** Index of the segment matching a jump target, or -1 if its chapter isn't queued. */
function findTarget(segments: SpeechSegment[], target: JumpTarget): number {
  if (target.blockId) {
    let best = -1;
    for (let i = 0; i < segments.length; i += 1) {
      const s = segments[i];
      if (s.blockId !== target.blockId) continue;
      if (best === -1 || s.offset <= (target.offset ?? 0)) best = i;
      if (s.offset > (target.offset ?? 0)) break;
    }
    if (best >= 0) return best;
  }
  return segments.findIndex((s) => s.chapterId === target.chapterId);
}
