"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import type { MusicTrack } from "./types";

/** Which player owns the bottom bar, lock screen and media keys. */
export type MediaFocus = "narration" | "music";

interface MusicState {
  focus: MediaFocus;
  queue: MusicTrack[];
  index: number;
  /** Online songs played recently (songs on the device can't be kept). */
  recent: MusicTrack[];
  setFocus: (focus: MediaFocus) => void;
  setQueue: (queue: MusicTrack[], index: number) => void;
  setIndex: (index: number) => void;
  addRecent: (track: MusicTrack) => void;
}

export const useMusicStore = create<MusicState>()(
  persist(
    (set) => ({
      focus: "narration",
      queue: [],
      index: 0,
      recent: [],
      setFocus: (focus) => set({ focus }),
      setQueue: (queue, index) => set({ queue, index }),
      setIndex: (index) => set({ index }),
      addRecent: (track) =>
        set((state) =>
          track.source === "local"
            ? state
            : { recent: [track, ...state.recent.filter((t) => t.id !== track.id)].slice(0, 24) },
        ),
    }),
    {
      name: "charmora-music",
      storage: createJSONStorage(() => localStorage),
      // Preview links expire, so only Audius songs are worth keeping.
      partialize: (state) => ({ recent: state.recent.filter((t) => t.source === "audius") }),
    },
  ),
);
