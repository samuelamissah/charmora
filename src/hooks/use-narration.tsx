"use client";

import * as React from "react";
import { useAppStore } from "@/lib/store/app-store";
import { NarrationController, type NarrationState } from "@/lib/tts/narration";
import type { ModelProgress } from "@/lib/tts/engine";
import type { SpeechSegment } from "@/lib/types";

export interface NarrationStatus {
  state: NarrationState;
  statusMessage: string;
  currentIndex: number;
  currentSegment: SpeechSegment | undefined;
  modelProgress: ModelProgress | null;
  synthesis: { done: number; total: number } | null;
  engineReady: boolean;
}

export interface NarrationActions {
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

  const status = React.useMemo<NarrationStatus>(
    () => ({
      state,
      statusMessage,
      currentIndex,
      currentSegment: segments[currentIndex],
      modelProgress,
      synthesis,
      engineReady,
    }),
    [state, statusMessage, currentIndex, segments, modelProgress, synthesis, engineReady],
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
      loadModel,
      controller,
    }),
    [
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
