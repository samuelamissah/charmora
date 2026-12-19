"use client";

/**
 * Listening time per day and finished books, for the weekly summary.
 * Kept apart from the main store, which also holds the open document, so
 * ticking the clock every few seconds doesn't re-save a whole book.
 */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

interface Finished {
  name: string;
  at: number;
}

interface StatsState {
  /** Seconds listened, keyed by local date "YYYY-MM-DD". */
  days: Record<string, number>;
  finished: Record<string, Finished>;
  addListening: (seconds: number) => void;
  markFinished: (documentId: string, name: string) => void;
}

export function dayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const useStatsStore = create<StatsState>()(
  persist(
    (set) => ({
      days: {},
      finished: {},
      addListening: (seconds) =>
        set((state) => {
          const key = dayKey();
          const days = { ...state.days, [key]: (state.days[key] ?? 0) + seconds };
          // A year of history is plenty.
          const keys = Object.keys(days).sort();
          for (const old of keys.slice(0, Math.max(0, keys.length - 370))) delete days[old];
          return { days };
        }),
      markFinished: (documentId, name) =>
        set((state) =>
          state.finished[documentId] ? state : { finished: { ...state.finished, [documentId]: { name, at: Date.now() } } },
        ),
    }),
    { name: "charmora-stats", storage: createJSONStorage(() => localStorage) },
  ),
);

/** The current week, Monday first, with seconds listened each day. */
export function weekSummary(days: Record<string, number>, finished: Record<string, Finished>, now = new Date()) {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + i);
    return { date, key: dayKey(date), seconds: days[dayKey(date)] ?? 0, future: date > now };
  });
  const total = week.reduce((n, d) => n + d.seconds, 0);
  const booksFinished = Object.values(finished).filter((f) => f.at >= monday.getTime()).length;
  return { week, total, booksFinished };
}
