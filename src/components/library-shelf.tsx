"use client";

import { Loader2 } from "lucide-react";

import { DocumentCover } from "@/components/document-cover";
import { useOpenSource } from "@/hooks/use-open-source";
import { LIBRARY, formatListening } from "@/lib/library/catalog";
import { useAppStore } from "@/lib/store/app-store";
import { cn } from "@/lib/utils";

/** The free classics as a shelf of covers. Tapping one opens it in the reader. */
export function LibraryShelf({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { openBook, busy } = useOpenSource();
  const progress = useAppStore((s) => s.readingProgress);

  return (
    <ul
      className={cn(
        // Phones: a row you swipe through, like a real shelf. Wider screens: a grid.
        "no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:overflow-visible sm:px-0",
        compact ? "sm:grid-cols-6 sm:gap-4" : "sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-6",
        className,
      )}
    >
      {LIBRARY.map((book) => {
        const saved = progress[`library-${book.slug}`];
        const loading = busy?.kind === "book" && busy.slug === book.slug;
        return (
          <li key={book.slug} className={cn("shrink-0 snap-start", compact ? "w-[96px] sm:w-auto" : "w-[150px] sm:w-auto")}>
            <button
              type="button"
              onClick={() => void openBook(book.slug)}
              disabled={Boolean(busy)}
              className="group block w-full text-left focus-visible:outline-none disabled:cursor-progress"
              aria-label={`Listen to ${book.title} by ${book.author}`}
            >
              <span className="relative block">
                <DocumentCover
                  title={book.title}
                  format=""
                  author={book.author}
                  size={compact ? "md" : "lg"}
                  className={cn(
                    "transition-transform duration-300 group-hover:-translate-y-1 group-focus-visible:ring-2 group-focus-visible:ring-ring",
                    !compact && "h-[206px] w-[150px] sm:h-auto sm:w-full sm:aspect-[8/11]",
                  )}
                />
                {loading && (
                  <span className="absolute inset-0 grid place-items-center rounded-[3px] bg-black/35">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  </span>
                )}
              </span>
              {saved && saved.ratio > 0 && (
                <span className="mt-2 block h-[3px] overflow-hidden rounded-full bg-border">
                  <span className="block h-full bg-gold" style={{ width: `${Math.max(3, saved.ratio * 100)}%` }} />
                </span>
              )}
              {!compact && (
                <span className="mt-3 block">
                  <span className="block font-display text-[16px] leading-tight text-foreground">{book.title}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {book.author} · {formatListening(book.words)}
                  </span>
                  <span className="mt-2 hidden text-xs leading-relaxed text-muted-foreground sm:block">{book.blurb}</span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
