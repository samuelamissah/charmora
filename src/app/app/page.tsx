"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useAppStore } from "@/lib/store/app-store";
import { useMounted } from "@/hooks/use-mounted";
import { formatBytes, formatDuration, formatRelativeTime } from "@/lib/utils";

export default function LibraryPage() {
  const mounted = useMounted();
  const history = useAppStore((s) => s.history);
  const document = useAppStore((s) => s.document);
  const readingProgress = useAppStore((s) => s.readingProgress);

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
      <h1 className="font-display text-4xl font-medium tracking-tight">Library</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">
        What you&apos;ve been listening to. It&apos;s all kept in this browser and nowhere else.
      </p>

      <section className="mt-10">
        <h2 className="kicker mb-3">Open now</h2>
        {document ? (
          <div className="flex flex-wrap items-end justify-between gap-6 border-y border-border py-6">
            <div className="min-w-0">
              <p className="font-display text-2xl leading-tight">
                {document.metadata.title || document.name.replace(/\.[^.]+$/, "")}
              </p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {document.format.toUpperCase()} · {document.wordCount.toLocaleString()} words ·{" "}
                {document.chapters.length} chapters
                {current ? ` · ${Math.round(current.ratio * 100)}% listened` : ""}
              </p>
              {current && (
                <div className="mt-3 h-[3px] w-64 max-w-full bg-border">
                  <div className="h-full bg-primary" style={{ width: `${current.ratio * 100}%` }} />
                </div>
              )}
            </div>
            <Button asChild>
              <Link href="/app/workspace">{current && current.ratio > 0 ? "Keep listening" : "Start listening"}</Link>
            </Button>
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
            {progressEntries.map((entry) => (
              <li key={entry.documentId} className="flex items-center gap-4 py-3 text-sm">
                <span className="min-w-0 flex-1 truncate">{entry.documentName}</span>
                <span className="hidden w-32 shrink-0 sm:block">
                  <span className="block h-[3px] bg-border">
                    <span className="block h-full bg-foreground/60" style={{ width: `${entry.ratio * 100}%` }} />
                  </span>
                </span>
                <span className="w-10 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {Math.round(entry.ratio * 100)}%
                </span>
                <span className="w-24 shrink-0 text-right text-xs text-muted-foreground">
                  {formatRelativeTime(entry.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Open the same file again and it picks up at the saved sentence.
          </p>
        </section>
      )}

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
                <span className="w-24 shrink-0 text-right text-xs text-muted-foreground">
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
