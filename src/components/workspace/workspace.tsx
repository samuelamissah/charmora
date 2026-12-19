"use client";

import * as React from "react";
import { toast } from "sonner";

import { UploadZone } from "./upload-zone";
import { ReaderPanel } from "./reader-panel";
import { ChapterList } from "./chapter-list";
import { VoicePicker } from "./voice-picker";
import { PlaybackSettings } from "./playback-settings";
import { ExportPanel } from "./export-panel";
import { AssistPanel } from "./assist-panel";
import { FindPanel } from "./find-panel";
import { RecapCard } from "./recap-card";
import { useOpenSource } from "@/hooks/use-open-source";
import { normalizeLink } from "@/lib/extraction/web";
import { libraryBook } from "@/lib/library/catalog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDocumentIngest } from "@/hooks/use-document-ingest";
import { useMounted } from "@/hooks/use-mounted";
import { useAppStore } from "@/lib/store/app-store";
import { DocumentCover } from "@/components/document-cover";
import { cn, formatBytes, formatDuration } from "@/lib/utils";

const TABS = [
  { value: "voice", label: "Voice" },
  { value: "chapters", label: "Chapters" },
  { value: "find", label: "Find" },
  { value: "assist", label: "Assist" },
  { value: "export", label: "Export" },
  { value: "settings", label: "Settings" },
] as const;

export function Workspace() {
  const mounted = useMounted();
  const hydrated = useAppStore((s) => s.hydrated) && mounted;
  const document = useAppStore((s) => s.document);
  const selectedChapterIds = useAppStore((s) => s.selectedChapterIds);
  const setDocument = useAppStore((s) => s.setDocument);
  const undoSnapshot = useAppStore((s) => s.undoSnapshot);
  const undoReplace = useAppStore((s) => s.undoReplace);
  const { ingestFile, ingestText, stage, busy } = useDocumentIngest();
  const { openBook, openLink, busy: sourceBusy, cancel: cancelSource } = useOpenSource();
  const openLibrarySlug = useAppStore((s) => s.openLibrarySlug);

  // Things arriving from outside: a link or text shared to the installed app
  // (Android share sheet), a book picked on the home page, or the library book
  // that was open last time (its text isn't stored, so fetch it again).
  const handledIncoming = React.useRef(false);
  React.useEffect(() => {
    if (!hydrated || handledIncoming.current) return;
    handledIncoming.current = true;
    const params = new URLSearchParams(window.location.search);
    const book = params.get("book");
    const shared = [params.get("url"), params.get("text")].filter(Boolean).join(" ").trim();
    if (book || shared || params.has("title")) window.history.replaceState(null, "", "/app/workspace");
    if (book && libraryBook(book)) {
      void openBook(book, { navigate: false });
      return;
    }
    if (shared) {
      const link = normalizeLink(shared);
      if (link) void openLink(link, { navigate: false });
      else void ingestText(shared, params.get("title") || "Shared text");
      return;
    }
    if (!useAppStore.getState().document && openLibrarySlug) {
      void openBook(openLibrarySlug, { navigate: false, quiet: true });
    }
  }, [hydrated, openBook, openLink, ingestText, openLibrarySlug]);

  const [ocrLang, setOcrLang] = React.useState("eng");
  const [tab, setTab] = React.useState<string>("voice");
  const [panelOpen, setPanelOpen] = React.useState(false);

  // "/" opens the Find tab and focuses the search box, like many reading apps.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      setTab("find");
      setPanelOpen(true);
      requestAnimationFrame(() => window.dispatchEvent(new Event("charmora:focus-search")));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleClear = React.useCallback(() => {
    setDocument(null, []);
    toast("Document closed", { description: "Your place in it has been saved." });
  }, [setDocument]);

  // Wait for the saved session before deciding between "upload" and "reader",
  // otherwise a returning visitor sees the upload screen flash first.
  if (!hydrated) {
    return (
      <div className="space-y-4" aria-busy>
        <div className="skeleton h-8 w-72 rounded" />
        <div className="skeleton h-4 w-96 rounded" />
        <div className="skeleton mt-8 h-[50vh] rounded" />
      </div>
    );
  }

  if (!document && sourceBusy) {
    return (
      <div className="mx-auto max-w-2xl pt-10" role="status">
        <p className="kicker">One moment</p>
        <p className="mt-3 font-display text-[2rem] leading-tight text-plum dark:text-foreground">
          {sourceBusy.kind === "book" ? `Opening ${libraryBook(sourceBusy.slug)?.title ?? "the book"}…` : `${sourceBusy.message}…`}
        </p>
        <div className="mt-6 h-[3px] w-64 overflow-hidden rounded-full bg-border">
          <div className="h-full w-full animate-pulse rounded-full bg-gold/70" />
        </div>
        <button type="button" className="link mt-6 text-sm text-muted-foreground" onClick={cancelSource}>
          Cancel
        </button>
      </div>
    );
  }

  if (!document) {
    return (
      <UploadZone
        onLink={(url) => void openLink(url, { navigate: false })}
        busy={busy}
        stage={stage}
        ocrLang={ocrLang}
        onOcrLangChange={setOcrLang}
        onFile={(file, options) => void ingestFile(file, options)}
        onText={(text) => void ingestText(text)}
      />
    );
  }

  const selected = new Set(selectedChapterIds);
  const selectedWords = document.chapters
    .filter((c) => selected.has(c.id))
    .reduce((sum, c) => sum + c.wordCount, 0);
  // ~160 words a minute at 1x is a fair guess for Kokoro voices.
  const listenSeconds = (selectedWords / 160) * 60;
  const title = document.metadata.title || document.name.replace(/\.[^.]+$/, "");

  return (
    <div>
      {/* Document heading */}
      {/* On phones this stays compact so the text itself is on the first screen. */}
      <header className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-border pb-5 sm:mb-10 sm:flex-nowrap sm:items-end sm:gap-8 sm:pb-8">
        <DocumentCover
          title={title}
          format={document.format}
                image={document.metadata.cover}
          author={document.metadata.author}
          size="lg"
          className="hidden sm:flex"
        />
        <DocumentCover
          title={title}
          format={document.format}
          image={document.metadata.cover}
          size="sm"
          className="shrink-0 sm:hidden"
        />
        <div className="min-w-0 flex-1">
          <p className="kicker mb-1.5 sm:mb-3">
            {document.format.toUpperCase()}
            {document.usedOcr && " · read with OCR"}
            {document.method === "pasted" && " · pasted text"}
          </p>
          <h1 className="font-display text-[clamp(1.4rem,6vw,2.75rem)] leading-[1.08] tracking-[-0.01em] text-plum [overflow-wrap:anywhere] dark:text-foreground">
            {title}
          </h1>
          {document.metadata.author && (
            <p className="mt-2 font-reading text-[15px] italic text-muted-foreground">{document.metadata.author}</p>
          )}
          <p className="mt-1.5 text-[13px] text-muted-foreground sm:hidden">
            {document.wordCount.toLocaleString()} words · about {formatDuration(listenSeconds)}
            {document.chapters.length > 1 ? ` · ${document.chapters.length} chapters` : ""}
          </p>
          <dl className="mt-5 hidden flex-wrap gap-x-8 gap-y-3 text-sm sm:flex">
            <Fact label="Length" value={`${document.wordCount.toLocaleString()} words`} />
            <Fact label="Listening time" value={`about ${formatDuration(listenSeconds)}`} />
            <Fact
              label="Chapters"
              value={
                selected.size < document.chapters.length
                  ? `${selected.size} of ${document.chapters.length} queued`
                  : `${document.chapters.length}`
              }
            />
            {document.metadata.pageCount ? <Fact label="Pages" value={`${document.metadata.pageCount}`} /> : null}
            <Fact label="File" value={formatBytes(document.size)} />
          </dl>
        </div>
        <div className="flex w-full items-center gap-5 text-[13px] sm:w-auto sm:self-start sm:text-sm">
          <label className="link cursor-pointer text-muted-foreground hover:text-foreground">
            Open another
            <input
              type="file"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void ingestFile(file, { ocr: true, ocrLang });
                e.target.value = "";
              }}
            />
          </label>
          <button type="button" className="link text-muted-foreground hover:text-foreground" onClick={handleClear}>
            Close
          </button>
        </div>
      </header>

      {busy && stage && (
        <p className="mb-6 text-sm text-muted-foreground" role="status">
          {stage.message}… {Math.round(stage.progress * 100)}%
        </p>
      )}

      {undoSnapshot && (
        <div className="mb-6 flex animate-rise flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-gold/60 bg-gold/10 px-4 py-3 text-sm">
          <span>{undoSnapshot.label}</span>
          <button type="button" className="link font-medium" onClick={undoReplace}>
            Undo
          </button>
        </div>
      )}

      {document.warnings.length > 0 && (
        <details className="mb-6 text-sm text-muted-foreground">
          <summary className="cursor-pointer select-none">
            {document.warnings.length} note{document.warnings.length > 1 ? "s" : ""} from reading this file
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {document.warnings.slice(0, 8).map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-14">
        <div className="min-w-0">
          <RecapCard />
          <ReaderPanel />
        </div>

        <aside className="order-first min-w-0 lg:sticky lg:top-24 lg:order-none lg:max-h-[calc(100vh-13rem)] lg:self-start lg:overflow-y-auto">
          {/* On phones the panel sits above the text and starts folded away. */}
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            aria-expanded={panelOpen}
            className="flex w-full items-center justify-between rounded-md border border-border bg-card px-4 py-3 text-sm lg:hidden"
          >
            <span className="min-w-0 text-left">Voice, chapters, search, clean-up and export</span>
            <span className="font-mono text-muted-foreground">{panelOpen ? "−" : "+"}</span>
          </button>
          <Tabs
            value={tab}
            onValueChange={setTab}
            className={cn(
              "min-w-0 rounded-lg border border-border bg-card px-4 pb-6 pt-3 max-lg:mt-2 sm:px-5 lg:block",
              !panelOpen && "hidden",
            )}
          >
            <TabsList className="grid grid-cols-3 gap-x-4 sm:flex sm:gap-4">
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value} className="text-[13px]">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="voice">
              <VoicePicker compact />
            </TabsContent>
            <TabsContent value="chapters">
              <ChapterList />
            </TabsContent>
            <TabsContent value="find">
              <FindPanel />
            </TabsContent>
            <TabsContent value="assist">
              <AssistPanel />
            </TabsContent>
            <TabsContent value="export">
              <ExportPanel />
            </TabsContent>
            <TabsContent value="settings">
              <PlaybackSettings />
            </TabsContent>
          </Tabs>
        </aside>
      </div>

    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="kicker">{label}</dt>
      <dd className="mt-1 text-foreground">{value}</dd>
    </div>
  );
}
