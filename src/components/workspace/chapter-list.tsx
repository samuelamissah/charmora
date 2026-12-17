"use client";

import * as React from "react";
import { Play } from "lucide-react";

import { useNarrationActions, useNarrationStatus } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { cn } from "@/lib/utils";

export function ChapterList() {
  const document = useAppStore((s) => s.document);
  const selectedIds = useAppStore((s) => s.selectedChapterIds);
  const setSelectedChapters = useAppStore((s) => s.setSelectedChapters);
  const { playChapter } = useNarrationActions();
  const { currentSegment } = useNarrationStatus();
  const [query, setQuery] = React.useState("");

  if (!document) return null;

  const selected = new Set(selectedIds);
  const q = query.trim().toLowerCase();
  const chapters = document.chapters
    .map((chapter, i) => ({ chapter, number: i + 1 }))
    .filter(({ chapter }) => !q || chapter.title.toLowerCase().includes(q));

  const toggle = (id: string) => {
    const next = selected.has(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id];
    // Keep document order so playback and exports run front to back.
    const order = new Map(document.chapters.map((c, i) => [c.id, i]));
    next.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    setSelectedChapters(next);
  };

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between text-xs text-muted-foreground">
        <span>
          {selected.size} of {document.chapters.length} queued
        </span>
        <span className="flex gap-3">
          <button
            type="button"
            className="link hover:text-foreground"
            onClick={() => setSelectedChapters(document.chapters.map((c) => c.id))}
          >
            All
          </button>
          <button type="button" className="link hover:text-foreground" onClick={() => setSelectedChapters([])}>
            None
          </button>
        </span>
      </div>

      {document.chapters.length > 8 && (
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a chapter"
          aria-label="Find a chapter"
          className="mb-3 h-9 w-full rounded-md border border-input bg-card px-3 text-[13px] outline-none placeholder:text-muted-foreground focus:border-ring"
        />
      )}

      {chapters.length === 0 && <p className="py-6 text-sm text-muted-foreground">No chapter titles match.</p>}

      <ol className="divide-y divide-border border-y border-border">
        {chapters.map(({ chapter, number }) => {
          const isSelected = selected.has(chapter.id);
          const isCurrent = currentSegment?.chapterId === chapter.id;
          return (
            <li key={chapter.id} className="group flex items-center gap-3 py-2.5">
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => toggle(chapter.id)}
                aria-label={`Queue “${chapter.title}”`}
                className="h-4 w-4 shrink-0 cursor-pointer accent-[hsl(var(--primary))]"
              />
              <span className="w-8 shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                {chapter.page ? `p.${chapter.page}` : String(number).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block truncate text-[13px]",
                    isSelected ? "text-foreground" : "text-muted-foreground",
                    isCurrent && "font-medium",
                  )}
                >
                  {isCurrent && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-primary align-middle" />}
                  {chapter.title}
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  {chapter.wordCount.toLocaleString()} words
                </span>
              </span>
              <button
                type="button"
                onClick={() => playChapter(chapter.id)}
                aria-label={`Play from “${chapter.title}”`}
                title="Play from here"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground opacity-60 transition hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
