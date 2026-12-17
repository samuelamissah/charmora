"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  ExtractedDocument,
  HistoryItem,
  ReadingProgress,
  SpeechSegment,
  SynthesisSettings,
} from "@/lib/types";
import { DEFAULT_VOICE_ID } from "@/lib/tts/voices";
import { uid } from "@/lib/utils";

/** Max characters of document text we are willing to persist to localStorage. */
const PERSIST_TEXT_LIMIT = 250_000;

export const DEFAULT_SETTINGS: SynthesisSettings = {
  engine: "kokoro",
  voiceId: DEFAULT_VOICE_ID,
  speed: 1,
  pitch: 1,
  gap: 0.25,
};

interface AppState {
  hydrated: boolean;
  document: ExtractedDocument | null;
  segments: SpeechSegment[];
  settings: SynthesisSettings;
  history: HistoryItem[];
  readingProgress: Record<string, ReadingProgress>;

  setHydrated: (value: boolean) => void;
  setDocument: (doc: ExtractedDocument | null, segments: SpeechSegment[]) => void;
  setSegments: (segments: SpeechSegment[]) => void;
  setSettings: (patch: Partial<SynthesisSettings>) => void;
  resetSettings: () => void;
  addHistory: (item: Omit<HistoryItem, "id" | "createdAt">) => HistoryItem;
  removeHistory: (id: string) => void;
  clearHistory: () => void;
  saveProgress: (progress: ReadingProgress) => void;
  getProgress: (documentId: string) => ReadingProgress | undefined;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      document: null,
      segments: [],
      settings: DEFAULT_SETTINGS,
      history: [],
      readingProgress: {},

      setHydrated: (value) => set({ hydrated: value }),

      setDocument: (document, segments) =>
        set((state) => {
          const persistDoc = document && document.characterCount <= PERSIST_TEXT_LIMIT ? document : null;
          if (document && !persistDoc) {
            // Document too large to persist safely; keep it in memory only.
            return { document, segments };
          }
          return { document, segments };
        }),

      setSegments: (segments) => set({ segments }),

      setSettings: (patch) => set((state) => ({ settings: { ...state.settings, ...patch } })),

      resetSettings: () => set({ settings: DEFAULT_SETTINGS }),

      addHistory: (item) => {
        const full: HistoryItem = { ...item, id: uid("hist"), createdAt: Date.now() };
        set((state) => ({ history: [full, ...state.history].slice(0, 100) }));
        return full;
      },

      removeHistory: (id) =>
        set((state) => ({ history: state.history.filter((h) => h.id !== id) })),

      clearHistory: () => set({ history: [] }),

      saveProgress: (progress) =>
        set((state) => ({
          readingProgress: { ...state.readingProgress, [progress.documentId]: progress },
        })),

      getProgress: (documentId) => get().readingProgress[documentId],
    }),
    {
      name: "doc2voice-store",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        settings: state.settings,
        history: state.history.map(({ objectUrl: _objectUrl, ...rest }) => rest),
        readingProgress: state.readingProgress,
        document:
          state.document && state.document.characterCount <= PERSIST_TEXT_LIMIT
            ? state.document
            : null,
        segments:
          state.document && state.document.characterCount <= PERSIST_TEXT_LIMIT
            ? state.segments
            : [],
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
