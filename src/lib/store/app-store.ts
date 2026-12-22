"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  AmbientSound,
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
  dialogueVoiceId: "",
};

export interface ListeningPrefs {
  /** Background sound under the voice; null = silence. */
  ambient: AmbientSound | null;
  /** 0..1 */
  ambientVolume: number;
  /** Darken the screen while a sleep timer runs. */
  bedtime: boolean;
  /** Lower the background while the voice speaks. */
  duck: boolean;
  /** Name of the listener's own background song, if they picked one. */
  ownTrackName: string | null;
}

export const DEFAULT_PREFS: ListeningPrefs = {
  ambient: null,
  ambientVolume: 0.35,
  bedtime: true,
  duck: true,
  ownTrackName: null,
};

interface AppState {
  hydrated: boolean;
  document: ExtractedDocument | null;
  segments: SpeechSegment[];
  settings: SynthesisSettings;
  prefs: ListeningPrefs;
  history: HistoryItem[];
  readingProgress: Record<string, ReadingProgress>;
  bookmarks: Record<string, Bookmark[]>;
  /** Chapters of the current document that are queued for narration/export. */
  selectedChapterIds: string[];
  /** The free-library book that's open. Its text isn't saved: it's fetched again on return. */
  openLibrarySlug: string | null;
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
  setPrefs: (patch: Partial<ListeningPrefs>) => void;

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
      prefs: DEFAULT_PREFS,
      history: [],
      readingProgress: {},
      bookmarks: {},
      selectedChapterIds: [],
      openLibrarySlug: null,
      undoSnapshot: null,

      setHydrated: (value) => set({ hydrated: value }),

      setDocument: (document, segments) =>
        set({
          document,
          segments,
          selectedChapterIds: document ? document.chapters.map((c) => c.id) : [],
          openLibrarySlug: document?.id.startsWith("library-") ? document.id.slice("library-".length) : null,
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

      setPrefs: (patch) => set((state) => ({ prefs: { ...state.prefs, ...patch } })),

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
      partialize: (state) => {
        // Library books are fetched again on return, so their text needn't fill up storage.
        const keepDoc =
          Boolean(state.document) &&
          !state.openLibrarySlug &&
          (state.document?.characterCount ?? Infinity) <= PERSIST_TEXT_LIMIT;
        return {
        settings: state.settings,
        openLibrarySlug: state.openLibrarySlug,
        prefs: state.prefs,
        history: state.history.map(({ objectUrl: _objectUrl, ...rest }) => rest),
        readingProgress: state.readingProgress,
        bookmarks: state.bookmarks,
        document: keepDoc ? state.document : null,
        segments: keepDoc ? state.segments : [],
        selectedChapterIds: keepDoc ? state.selectedChapterIds : [],
        };
      },
      // Older saves lack newer fields: fill them from the defaults.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<AppState>;
        return {
          ...current,
          ...saved,
          settings: { ...DEFAULT_SETTINGS, ...saved.settings },
          prefs: { ...DEFAULT_PREFS, ...saved.prefs },
        };
      },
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
