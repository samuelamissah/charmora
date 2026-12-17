"use client";

import * as React from "react";
import { useAppStore } from "@/lib/store/app-store";
import { NarrationController, type NarrationState } from "@/lib/tts/narration";
import type { ModelProgress } from "@/lib/tts/engine";
import type { SpeechSegment } from "@/lib/types";

export interface NarrationValue {
  state: NarrationState;
  statusMessage: string;
  currentIndex: number;
  currentSegment: SpeechSegment | undefined;
  modelProgress: ModelProgress | null;
  synthesis: { done: number; total: number } | null;
  time: { currentTime: number; duration: number; segmentProgress: number };
  engineReady: boolean;
  play: (fromIndex?: number) => void;
  pause: () => void;
  toggle: () => void;
  stop: () => void;
  skipForward: () => void;
  skipBackward: () => void;
  seekTo: (index: number) => void;
  loadModel: () => Promise<void>;
  controller: NarrationController;
}

const NarrationContext = React.createContext<NarrationValue | null>(null);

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

  React.useEffect(() => {
    controller.setCallbacks({
      onState: (next, message) => {
        setState(next);
        if (next === "loading") setModelProgress(null);
        if (message) setStatusMessage(message);
        if (next === "ready" || next === "playing") setEngineReady(true);
      },
      onSegment: (index) => setCurrentIndex(index),
      onProgress: (info) => setTime(info),
      onModelProgress: (progress) => {
        setModelProgress(progress);
        if (progress.status === "ready" || progress.progress >= 1) {
          setTimeout(() => setModelProgress(null), 800);
        }
      },
      onSynthesis: (info) => setSynthesis(info),
      onError: (message) => setStatusMessage(message),
    });
    return () => controller.setCallbacks({});
  }, [controller]);

  React.useEffect(() => {
    controller.setSettings(settings);
  }, [controller, settings]);

  React.useEffect(() => {
    controller.setSegments(segments, 0);
    setSynthesis(null);
    setTime({ currentTime: 0, duration: 0, segmentProgress: 0 });
  }, [controller, segments]);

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
  const toggle = React.useCallback(() => {
    if (controller.getState() === "playing") controller.pause();
    else void controller.play();
  }, [controller]);

  React.useEffect(() => () => controller.stop(), [controller]);

  const value = React.useMemo<NarrationValue>(
    () => ({
      state,
      statusMessage,
      currentIndex,
      currentSegment: segments[currentIndex],
      modelProgress,
      synthesis,
      time,
      engineReady,
      play,
      pause,
      toggle,
      stop,
      skipForward,
      skipBackward,
      seekTo,
      loadModel,
      controller,
    }),
    [
      state,
      statusMessage,
      currentIndex,
      segments,
      modelProgress,
      synthesis,
      time,
      engineReady,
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

  return <NarrationContext.Provider value={value}>{children}</NarrationContext.Provider>;
}

export function useNarration(): NarrationValue {
  const ctx = React.useContext(NarrationContext);
  if (!ctx) throw new Error("useNarration must be used inside a <NarrationProvider>");
  return ctx;
}
