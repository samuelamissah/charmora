"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  CLEANUP_MAX_CHARS,
  SUMMARY_MAX_CHARS,
  cleanupDocument,
  getAiStatus,
  summarizeText,
  textForChapters,
  type AiProgress,
  type AiStatus,
} from "@/lib/ai/client";
import { documentFromText } from "@/lib/extraction";
import { useAppStore } from "@/lib/store/app-store";
import { copyToClipboard, uid } from "@/lib/utils";

type Job = { kind: "cleanup" | "summary"; progress: AiProgress } | null;

export function AssistPanel() {
  const document = useAppStore((s) => s.document);
  const selectedChapterIds = useAppStore((s) => s.selectedChapterIds);
  const replaceDocument = useAppStore((s) => s.replaceDocument);

  const [status, setStatus] = React.useState<AiStatus | null>(null);
  const [job, setJob] = React.useState<Job>(null);
  const [length, setLength] = React.useState<"short" | "detailed">("short");
  const [summary, setSummary] = React.useState<{ docId: string; text: string } | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const groqKey = useAppStore((s) => s.groqKey);
  React.useEffect(() => {
    void getAiStatus().then(setStatus);
  }, [groqKey]);
  React.useEffect(() => () => abortRef.current?.abort(), []);

  const selected = React.useMemo(() => new Set(selectedChapterIds), [selectedChapterIds]);
  const selectedChars = React.useMemo(
    () => (document ? textForChapters(document, selected).length : 0),
    [document, selected],
  );

  if (!document) return null;

  if (status === null) {
    return <p className="text-sm text-muted-foreground">Checking whether AI tools are set up…</p>;
  }

  if (!status.enabled) {
    return (
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
        <p className="text-foreground">Add a Groq key to use these tools.</p>
        <p>
          Tidying up messy text and summarising run on Groq&apos;s free API. Create a key at{" "}
          <a className="link text-foreground" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">
            console.groq.com
          </a>{" "}
          and paste it in Settings. It stays in this browser.
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/app/settings">Open Settings</Link>
        </Button>
      </div>
    );
  }

  const busy = job !== null;
  const nothingSelected = selected.size === 0;

  const start = (kind: "cleanup" | "summary") => {
    const controller = new AbortController();
    abortRef.current = controller;
    setJob({ kind, progress: { done: 0, total: 1 } });
    return controller.signal;
  };

  const runCleanup = async () => {
    if (selectedChars > CLEANUP_MAX_CHARS) {
      toast.error("That's a lot of text for the free tier", {
        description: "Queue fewer chapters in the Chapters tab and tidy them in batches.",
      });
      return;
    }
    const signal = start("cleanup");
    try {
      const result = await cleanupDocument(
        document,
        selected,
        (progress) => setJob({ kind: "cleanup", progress }),
        signal,
      );
      if (result.changed === 0) {
        toast("The text already looked clean", { description: "Nothing needed fixing." });
        return;
      }
      replaceDocument(
        result.document,
        `Tidied ${result.changed.toLocaleString()} paragraph${result.changed === 1 ? "" : "s"} with AI.`,
        selectedChapterIds,
      );
      if (result.skipped > 0) {
        toast.warning(`${result.skipped} paragraphs were left as they were`, {
          description: "The model's reply for them didn't look right.",
        });
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast.error("Tidy-up failed", { description: (error as Error).message });
    } finally {
      setJob(null);
    }
  };

  const runSummary = async () => {
    const signal = start("summary");
    try {
      const text = await summarizeText(
        textForChapters(document, selected),
        length,
        (progress) => setJob({ kind: "summary", progress }),
        signal,
      );
      setSummary({ docId: document.id, text });
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast.error("Summary failed", { description: (error as Error).message });
    } finally {
      setJob(null);
    }
  };

  const listenToSummary = () => {
    if (!summary) return;
    const title = document.metadata.title || document.name.replace(/\.[^.]+$/, "");
    const doc = documentFromText(summary.text, `Summary of ${title}`);
    replaceDocument({ ...doc, id: uid("doc") }, `Now reading the summary of “${title}”.`);
  };

  const visibleSummary = summary && summary.docId === document.id ? summary.text : null;

  return (
    <div className="space-y-8">
      <p className="text-xs leading-relaxed text-muted-foreground">
        These tools send the text of the queued chapters to Groq ({status.model}). Everything else stays in your
        browser. {nothingSelected && <span className="text-primary">Queue at least one chapter first.</span>}
      </p>

      {busy && <JobStatus job={job} onCancel={() => abortRef.current?.abort()} />}

      <section>
        <h3 className="font-display text-lg">Tidy up the text</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          Fixes words broken across lines, OCR typos, and page numbers or headers that would otherwise be read aloud. It
          doesn&apos;t reword anything. You can undo it.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          disabled={busy || nothingSelected}
          onClick={() => void runCleanup()}
        >
          Tidy {selected.size === document.chapters.length ? "the whole document" : `${selected.size} chapter${selected.size === 1 ? "" : "s"}`}
        </Button>
      </section>

      <section>
        <h3 className="font-display text-lg">Summarise</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          Plain prose written to be listened to: no bullet points or headings.
        </p>
        <div className="mt-3 flex items-center gap-4 text-[13px]">
          {(["short", "detailed"] as const).map((option) => (
            <label key={option} className="flex cursor-pointer items-center gap-1.5 capitalize">
              <input
                type="radio"
                name="summary-length"
                checked={length === option}
                onChange={() => setLength(option)}
                disabled={busy}
                className="accent-[hsl(var(--primary))]"
              />
              {option}
            </label>
          ))}
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            disabled={busy || nothingSelected || selectedChars > SUMMARY_MAX_CHARS}
            onClick={() => void runSummary()}
          >
            Summarise
          </Button>
        </div>
        {selectedChars > SUMMARY_MAX_CHARS && (
          <p className="mt-2 text-xs text-primary">Too long for one summary. Queue fewer chapters.</p>
        )}

        {visibleSummary && (
          <div className="mt-5 border-l-2 border-primary pl-4">
            <div className="space-y-3 font-display text-[15px] leading-relaxed">
              {visibleSummary.split(/\n\s*\n/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            <div className="mt-4 flex gap-4 text-[13px]">
              <button type="button" className="link font-medium" onClick={listenToSummary}>
                Listen to this
              </button>
              <button
                type="button"
                className="link text-muted-foreground hover:text-foreground"
                onClick={() =>
                  void copyToClipboard(visibleSummary).then((ok) => (ok ? toast("Summary copied") : undefined))
                }
              >
                Copy
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function JobStatus({ job, onCancel }: { job: NonNullable<Job>; onCancel: () => void }) {
  const { done, total, waitingSeconds } = job.progress;
  const [left, setLeft] = React.useState(waitingSeconds ?? 0);

  React.useEffect(() => {
    setLeft(waitingSeconds ?? 0);
    if (!waitingSeconds) return;
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [waitingSeconds, done]);

  return (
    <div className="space-y-2 border border-border bg-card p-3" role="status">
      <div className="flex items-baseline justify-between text-[13px]">
        <span>{job.kind === "cleanup" ? "Tidying up" : "Summarising"}…</span>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {done} / {total}
        </span>
      </div>
      <Progress value={total ? (done / total) * 100 : 0} className="h-1" />
      <div className="flex items-baseline justify-between text-xs text-muted-foreground">
        <span>
          {left > 0 ? `Free-tier limit reached, continuing in ${left}s.` : "Sent in small batches to stay within the free tier."}
        </span>
        <button type="button" className="link hover:text-foreground" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
