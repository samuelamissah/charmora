"use client";

import * as React from "react";
import { toast } from "sonner";

import { UploadZone } from "./upload-zone";
import { AudioPlayer } from "./audio-player";
import { ReaderPanel } from "./reader-panel";
import { ChapterList } from "./chapter-list";
import { VoicePicker } from "./voice-picker";
import { PlaybackSettings } from "./playback-settings";
import { ExportPanel } from "./export-panel";
import { AssistPanel } from "./assist-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDocumentIngest } from "@/hooks/use-document-ingest";
import { useMounted } from "@/hooks/use-mounted";
import { useAppStore } from "@/lib/store/app-store";
import { formatBytes, formatDuration } from "@/lib/utils";

const TABS = [
  { value: "voice", label: "Voice" },
  { value: "chapters", label: "Chapters" },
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

  const [ocrLang, setOcrLang] = React.useState("eng");
  const [tab, setTab] = React.useState<string>("voice");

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

  if (!document) {
    return (
      <UploadZone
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
    <div className="pb-36">
      {/* Document heading */}
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-border pb-6">
        <div className="min-w-0 max-w-3xl">
          <p className="kicker mb-2">
            {document.format.toUpperCase()}
            {document.usedOcr && " · read with OCR"}
          </p>
          <h1 className="font-display text-3xl font-medium leading-tight tracking-tight sm:text-[2.5rem]">
            {title}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {document.metadata.author && <>{document.metadata.author} · </>}
            {document.wordCount.toLocaleString()} words
            {document.metadata.pageCount ? ` · ${document.metadata.pageCount} pages` : ""} ·{" "}
            {formatBytes(document.size)}
            {selected.size < document.chapters.length && (
              <>
                {" "}
                · <span className="text-foreground">{selected.size} of {document.chapters.length} chapters queued</span>
              </>
            )}{" "}
            · about {formatDuration(listenSeconds)} to listen
          </p>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <label className="link cursor-pointer text-muted-foreground hover:text-foreground">
            Open another file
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
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-l-2 border-primary bg-card px-4 py-3 text-sm">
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

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-14">
        <ReaderPanel />

        <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-12rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="gap-4 overflow-x-auto no-scrollbar">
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

      <AudioPlayer />
    </div>
  );
}
