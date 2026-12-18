"use client";

import * as React from "react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store/app-store";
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
  | { kind: "chapter"; chapterId: string }
  /** Time ran out: stop when the current sentence finishes. */
  | { kind: "sentence"; index: number };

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

  const play = React.useCallback(
    (fromIndex?: number) => void controller.play(fromIndex),
    [controller],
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

  React.useEffect(() => {
    if (sleep?.kind !== "time") return;
    const timer = setInterval(() => {
      if (Date.now() >= sleep.endsAt) setSleep({ kind: "sentence", index: controller.getIndex() });
    }, 1000);
    return () => clearInterval(timer);
  }, [sleep, controller]);

  React.useEffect(() => {
    if (!sleep || sleep.kind === "time") return;
    const reached =
      sleep.kind === "sentence"
        ? currentIndex !== sleep.index
        : segments[currentIndex] && segments[currentIndex].chapterId !== sleep.chapterId;
    if (!reached) return;
    // Stop at the start of the next sentence, so pressing play resumes cleanly there.
    controller.pause();
    controller.seekTo(currentIndex);
    setSleep(null);
    toast("Sleep timer ended", { description: "Press play to carry on from here." });
  }, [sleep, currentIndex, segments, controller]);

  // Stop the timer if playback stops by other means at the end of the document.
  React.useEffect(() => {
    if (state === "ready" && sleep && currentIndex >= segments.length - 1) setSleep(null);
  }, [state, sleep, currentIndex, segments.length]);

  const toggle = React.useCallback(() => {
    if (controller.getState() === "playing") controller.pause();
    else void controller.play();
  }, [controller]);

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
