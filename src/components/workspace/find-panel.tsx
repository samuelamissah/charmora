"use client";

import * as React from "react";
import { BookmarkX } from "lucide-react";

import { useNarrationActions } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { formatRelativeTime } from "@/lib/utils";
import { splitSentences } from "@/lib/extraction/segment";

const MAX_RESULTS = 60;

interface Hit {
  key: string;
  chapterId: string;
  chapterTitle: string;
  blockId: string;
  offset: number;
  sentence: string;
  matchStart: number;
}

/** Search the whole document (not just queued chapters) plus the bookmark list. */
export function FindPanel() {
  const document = useAppStore((s) => s.document);
  const bookmarks = useAppStore((s) => (s.document ? s.bookmarks[s.document.id] : undefined));
  const removeBookmark = useAppStore((s) => s.removeBookmark);
  const { jumpTo } = useNarrationActions();
  const [query, setQuery] = React.useState("");
  const deferred = React.useDeferredValue(query);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // The "/" shortcut in the workspace asks for focus here.
  React.useEffect(() => {
    const focus = () => inputRef.current?.focus();
    window.addEventListener("charmora:focus-search", focus);
    return () => window.removeEventListener("charmora:focus-search", focus);
  }, []);

  const chapterOf = React.useMemo(() => {
    const map = new Map<number, { id: string; title: string }>();
    document?.chapters.forEach((c) => {
      for (let i = c.startBlock; i <= c.endBlock; i += 1) map.set(i, { id: c.id, title: c.title });
    });
    return map;
  }, [document]);

  const { hits, more } = React.useMemo(() => {
    const q = deferred.trim().toLowerCase();
    const out: Hit[] = [];
    if (!document || q.length < 2) return { hits: out, more: false };
    let more = false;
    document.blocks.forEach((block, blockIndex) => {
      if (more || !block.text.toLowerCase().includes(q)) return;
      let cursor = 0;
      for (const sentence of splitSentences(block.text)) {
        const offset = block.text.indexOf(sentence, cursor);
        cursor = offset >= 0 ? offset + sentence.length : cursor;
        const at = sentence.toLowerCase().indexOf(q);
        if (at < 0) continue;
        if (out.length >= MAX_RESULTS) {
          more = true;
          return;
        }
        const chapter = chapterOf.get(blockIndex);
        out.push({
          key: `${block.id}:${offset}`,
          chapterId: chapter?.id ?? document.chapters[0]?.id ?? "",
          chapterTitle: chapter?.title ?? "",
          blockId: block.id,
          offset: Math.max(0, offset),
          sentence,
          matchStart: at,
        });
      }
    });
    return { hits: out, more };
  }, [deferred, document, chapterOf]);

  if (!document) return null;
  const q = deferred.trim();
  const sortedBookmarks = [...(bookmarks ?? [])].sort((a, b) => b.createdAt - a.createdAt);
  const chapterTitle = (id: string) => document.chapters.find((c) => c.id === id)?.title;

  return (
    <div className="space-y-8">
      <section>
        <label htmlFor="find-input" className="mb-2 block text-[13px] font-medium">
          Search this document
        </label>
        <input
          id="find-input"
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="A word or phrase"
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring"
        />
        <p className="mt-1.5 text-xs text-muted-foreground">
          Press <kbd className="rounded border border-border px-1 font-mono text-[10px]">/</kbd> anywhere to search.
        </p>

        {q.length >= 2 && (
          <div className="mt-4" aria-live="polite">
            <p className="mb-2 text-xs text-muted-foreground">
              {hits.length === 0
                ? "No matches."
                : `${hits.length}${more ? "+" : ""} match${hits.length === 1 ? "" : "es"}. Click one to go there.`}
            </p>
            <ul className="max-h-[42vh] divide-y divide-border overflow-y-auto border-y border-border">
              {hits.map((hit) => (
                <li key={hit.key}>
                  <button
                    type="button"
                    onClick={() =>
                      jumpTo({ chapterId: hit.chapterId, blockId: hit.blockId, offset: hit.offset })
                    }
                    className="block w-full px-1 py-2.5 text-left transition-colors hover:bg-accent"
                  >
                    {hit.chapterTitle && (
                      <span className="kicker block truncate text-[10px]">{hit.chapterTitle}</span>
                    )}
                    <Snippet sentence={hit.sentence} start={hit.matchStart} length={q.length} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-[13px] font-medium">Bookmarks</h3>
        {sortedBookmarks.length === 0 ? (
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            None yet. Press the bookmark button on the player to save the sentence being read.
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {sortedBookmarks.map((bookmark) => (
              <li key={bookmark.id} className="group flex items-start gap-2">
                <button
                  type="button"
                  onClick={() =>
                    jumpTo(
                      { chapterId: bookmark.chapterId, blockId: bookmark.blockId, offset: bookmark.offset },
                    )
                  }
                  className="min-w-0 flex-1 px-1 py-2.5 text-left transition-colors hover:bg-accent"
                >
                  <span className="kicker block truncate text-[10px]">
                    {chapterTitle(bookmark.chapterId) ?? "Bookmark"} · {formatRelativeTime(bookmark.createdAt)}
                  </span>
                  <span className="mt-0.5 line-clamp-2 font-reading text-[14px] leading-snug">{bookmark.text}</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeBookmark(document.id, bookmark.id)}
                  aria-label="Delete bookmark"
                  className="mt-2 grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground opacity-60 transition hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <BookmarkX className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Snippet({ sentence, start, length }: { sentence: string; start: number; length: number }) {
  // Trim long sentences around the match so it's always visible.
  const from = Math.max(0, start - 60);
  const to = Math.min(sentence.length, start + length + 90);
  return (
    <span className="mt-0.5 block font-reading text-[14px] leading-snug text-foreground/85">
      {from > 0 && "…"}
      {sentence.slice(from, start)}
      <mark className="rounded-[2px] bg-gold/45 px-0.5 text-foreground">{sentence.slice(start, start + length)}</mark>
      {sentence.slice(start + length, to)}
      {to < sentence.length && "…"}
    </span>
  );
}
