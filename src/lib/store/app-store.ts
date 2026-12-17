"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  Bookmark,
  ExtractedDocument,
  HistoryItem,
  ReadingProgress,
  SpeechSegment,
  SynthesisSettings,
} from "@/lib/types";
import { DEFAULT_VOICE_ID } from "@/lib/tts/voices";
import { buildSegments } from "@/lib/extraction/segment";
import { selectChapters as sliceChapters } from "@/lib/extraction/chapters";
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
  /** The listener's own Groq key. Kept only in this browser. */
  groqKey: string;
  history: HistoryItem[];
  readingProgress: Record<string, ReadingProgress>;
  bookmarks: Record<string, Bookmark[]>;
  /** Chapters of the current document that are queued for narration/export. */
  selectedChapterIds: string[];
  /** In-memory snapshot used to undo AI cleanup or "listen to summary". */
  undoSnapshot: { label: string; document: ExtractedDocument; selectedChapterIds: string[] } | null;

  setHydrated: (value: boolean) => void;
  setDocument: (doc: ExtractedDocument | null, segments: SpeechSegment[]) => void;
  setSegments: (segments: SpeechSegment[]) => void;
  /** Select a subset of chapters and rebuild the speech segments for them. */
  setSelectedChapters: (ids: string[]) => void;
  /** Swap in a new version of the document, remembering the old one for undo. */
  replaceDocument: (doc: ExtractedDocument, label: string, selectedIds?: string[]) => void;
  undoReplace: () => void;
  setSettings: (patch: Partial<SynthesisSettings>) => void;
  setGroqKey: (key: string) => void;
  resetSettings: () => void;
  addHistory: (item: Omit<HistoryItem, "id" | "createdAt">) => HistoryItem;
  removeHistory: (id: string) => void;
  clearHistory: () => void;
  saveProgress: (progress: ReadingProgress) => void;
  getProgress: (documentId: string) => ReadingProgress | undefined;
  addBookmark: (bookmark: Omit<Bookmark, "id" | "createdAt">) => Bookmark;
  removeBookmark: (documentId: string, id: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      document: null,
      segments: [],
      settings: DEFAULT_SETTINGS,
      groqKey: "",
      history: [],
      readingProgress: {},
      bookmarks: {},
      selectedChapterIds: [],
      undoSnapshot: null,

      setHydrated: (value) => set({ hydrated: value }),

      setDocument: (document, segments) =>
        set({
          document,
          segments,
          selectedChapterIds: document ? document.chapters.map((c) => c.id) : [],
          undoSnapshot: null,
        }),

      setSegments: (segments) => set({ segments }),

      setSelectedChapters: (ids) => {
        const doc = get().document;
        if (!doc) return;
        const { blocks, chapters } = sliceChapters(doc.blocks, doc.chapters, new Set(ids));
        set({ selectedChapterIds: ids, segments: buildSegments(blocks, chapters) });
      },

      replaceDocument: (doc, label, selectedIds) => {
        const { document: previous, selectedChapterIds } = get();
        const known = new Set(doc.chapters.map((c) => c.id));
        const ids = (selectedIds ?? doc.chapters.map((c) => c.id)).filter((id) => known.has(id));
        const { blocks, chapters } = sliceChapters(doc.blocks, doc.chapters, new Set(ids));
        set({
          document: doc,
          selectedChapterIds: ids,
          segments: buildSegments(blocks, chapters),
          undoSnapshot: previous ? { label, document: previous, selectedChapterIds } : null,
        });
      },

      undoReplace: () => {
        const snapshot = get().undoSnapshot;
        if (!snapshot) return;
        const { document: doc, selectedChapterIds: ids } = snapshot;
        const { blocks, chapters } = sliceChapters(doc.blocks, doc.chapters, new Set(ids));
        set({
          document: doc,
          selectedChapterIds: ids,
          segments: buildSegments(blocks, chapters),
          undoSnapshot: null,
        });
      },

      setSettings: (patch) => set((state) => ({ settings: { ...state.settings, ...patch } })),

      resetSettings: () => set({ settings: DEFAULT_SETTINGS }),

      setGroqKey: (groqKey) => set({ groqKey: groqKey.trim() }),

      addHistory: (item) => {
        const full: HistoryItem = { ...item, id: uid("hist"), createdAt: Date.now() };
        set((state) => ({ history: [full, ...state.history].slice(0, 100) }));
        return full;
      },

      removeHistory: (id) =>
        set((state) => ({ history: state.history.filter((h) => h.id !== id) })),

      clearHistory: () => set({ history: [] }),

      saveProgress: (progress) =>
        set((state) => {
          const next = { ...state.readingProgress, [progress.documentId]: progress };
          // Keep the 40 most recent documents; covers make entries a few KB each.
          const entries = Object.values(next).sort((a, b) => b.updatedAt - a.updatedAt);
          if (entries.length > 40) {
            for (const old of entries.slice(40)) delete next[old.documentId];
          }
          return { readingProgress: next };
        }),

      addBookmark: (bookmark) => {
        const full: Bookmark = { ...bookmark, id: uid("bm"), createdAt: Date.now() };
        set((state) => ({
          bookmarks: {
            ...state.bookmarks,
            [bookmark.documentId]: [...(state.bookmarks[bookmark.documentId] ?? []), full],
          },
        }));
        return full;
      },

      removeBookmark: (documentId, id) =>
        set((state) => ({
          bookmarks: {
            ...state.bookmarks,
            [documentId]: (state.bookmarks[documentId] ?? []).filter((b) => b.id !== id),
          },
        })),

      getProgress: (documentId) => get().readingProgress[documentId],
    }),
    {
      name: "doc2voice-store",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        settings: state.settings,
        groqKey: state.groqKey,
        history: state.history.map(({ objectUrl: _objectUrl, ...rest }) => rest),
        readingProgress: state.readingProgress,
        bookmarks: state.bookmarks,
        document:
          state.document && state.document.characterCount <= PERSIST_TEXT_LIMIT
            ? state.document
            : null,
        segments:
          state.document && state.document.characterCount <= PERSIST_TEXT_LIMIT
            ? state.segments
            : [],
        selectedChapterIds:
          state.document && state.document.characterCount <= PERSIST_TEXT_LIMIT
            ? state.selectedChapterIds
            : [],
      }),
      onRehydrateStorage: () => (state) => {
        // Older saves have no selection: derive it from the persisted segments.
        if (state?.document && (!state.selectedChapterIds || state.selectedChapterIds.length === 0)) {
          const ids = Array.from(new Set(state.segments.map((s) => s.chapterId)));
          state.selectedChapterIds = ids.length ? ids : state.document.chapters.map((c) => c.id);
        }
        state?.setHydrated(true);
      },
    },
  ),
);
