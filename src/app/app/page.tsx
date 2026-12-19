"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { DocumentCover } from "@/components/document-cover";
import { LibraryShelf } from "@/components/library-shelf";
import { WeekSummary } from "@/components/week-summary";
import { useOpenSource } from "@/hooks/use-open-source";
import { librarySlug } from "@/lib/library/catalog";
import { useAppStore } from "@/lib/store/app-store";
import { useMounted } from "@/hooks/use-mounted";
import { formatBytes, formatDuration, formatRelativeTime } from "@/lib/utils";

export default function LibraryPage() {
  const mounted = useMounted();
  const history = useAppStore((s) => s.history);
  const document = useAppStore((s) => s.document);
  const readingProgress = useAppStore((s) => s.readingProgress);
  const { openBook } = useOpenSource();

  const progressEntries = Object.values(readingProgress)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 8);
  const current = document ? readingProgress[document.id] : undefined;

  if (!mounted) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-10 w-64 rounded" />
        <div className="skeleton h-40 rounded" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-[2.6rem] leading-[1.05] text-plum dark:text-foreground tracking-[-0.01em]">Library</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        What you&apos;ve been listening to. It&apos;s all kept in this browser and nowhere else.
      </p>

      <section className="mt-10">
        <WeekSummary />
      </section>

      <section className="mt-10">
        <h2 className="kicker mb-3">Open now</h2>
        {document ? (
          <div className="flex flex-wrap items-end gap-6 rounded-lg border border-border bg-card p-6 sm:gap-8 sm:p-8">
            <Link href="/app/workspace" className="transition-transform duration-300 hover:-translate-y-1">
              <DocumentCover
                title={document.metadata.title || document.name.replace(/\.[^.]+$/, "")}
                format={document.format}
                image={document.metadata.cover}
                author={document.metadata.author}
                size="lg"
              />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="font-display text-[clamp(1.5rem,5.5vw,1.9rem)] leading-[1.1] text-plum [overflow-wrap:anywhere] dark:text-foreground">
                {document.metadata.title || document.name.replace(/\.[^.]+$/, "")}
              </p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {document.format.toUpperCase()} · {document.wordCount.toLocaleString()} words ·{" "}
                {document.chapters.length} chapters
                {current ? ` · ${Math.round(current.ratio * 100)}% listened` : ""}
              </p>
              {current && (
                <div className="mt-4 h-[3px] w-64 max-w-full overflow-hidden rounded-full bg-border">
                  <div className="h-full rounded-full bg-gold" style={{ width: `${current.ratio * 100}%` }} />
                </div>
              )}
              <Button asChild className="mt-6">
              <Link href="/app/workspace">{current && current.ratio > 0 ? "Keep listening" : "Start listening"}</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="border-y border-border py-8">
            <p className="font-display text-xl">Nothing open.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              <Link href="/app/workspace" className="link text-foreground">
                Open a document
              </Link>{" "}
              and it&apos;ll show up here, along with where you stopped.
            </p>
          </div>
        )}
      </section>

      {progressEntries.length > 0 && (
        <section className="mt-12">
          <h2 className="kicker mb-3">Recently read</h2>
          <ul className="divide-y divide-border border-y border-border">
            {progressEntries.map((entry) => {
              const slug = librarySlug(entry.documentId);
              return (
              <li key={entry.documentId} className="flex items-center gap-4 py-3 text-sm">
                <DocumentCover title={entry.documentName.replace(/\.[^.]+$/, "")} format="" image={entry.cover} size="sm" />
                {slug ? (
                  <button
                    type="button"
                    onClick={() => void openBook(slug)}
                    className="link min-w-0 flex-1 truncate text-left"
                  >
                    {entry.documentName}
                  </button>
                ) : (
                  <span className="min-w-0 flex-1 truncate">{entry.documentName}</span>
                )}
                <span className="hidden w-32 shrink-0 sm:block">
                  <span className="block h-[3px] bg-border">
                    <span className="block h-full bg-gold" style={{ width: `${entry.ratio * 100}%` }} />
                  </span>
                </span>
                <span className="w-10 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {Math.round(entry.ratio * 100)}%
                </span>
                <span className="hidden w-24 shrink-0 text-right text-xs text-muted-foreground sm:block">
                  {formatRelativeTime(entry.updatedAt)}
                </span>
              </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Open the same file again and it picks up at the saved sentence.
          </p>
        </section>
      )}

      <section className="mt-12" aria-labelledby="classics">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="classics" className="kicker">
            Free classics
          </h2>
          <span className="text-xs text-muted-foreground">Public-domain books, ready to play</span>
        </div>
        <LibraryShelf />
      </section>

      <section className="mt-12">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="kicker">Recent exports</h2>
          {history.length > 0 && (
            <Link href="/app/downloads" className="link text-xs text-muted-foreground hover:text-foreground">
              All downloads
            </Link>
          )}
        </div>
        {history.length === 0 ? (
          <p className="border-y border-border py-6 text-sm text-muted-foreground">
            No audio files made yet. The Export tab in the workspace turns a document into an MP3.
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {history.slice(0, 5).map((item) => (
              <li key={item.id} className="flex items-center gap-4 py-3 text-sm">
                <span className="w-10 shrink-0 font-mono text-[11px] uppercase text-muted-foreground">
                  {item.exportFormat}
                </span>
                <span className="min-w-0 flex-1 truncate">{item.documentName}</span>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                  {formatDuration(item.duration)} · {formatBytes(item.size)}
                </span>
                <span className="hidden w-24 shrink-0 text-right text-xs text-muted-foreground sm:block">
                  {formatRelativeTime(item.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
