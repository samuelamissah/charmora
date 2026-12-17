"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  FileUp,
  Info,
  Languages,
  ScanText,
  Settings2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { UploadZone } from "./upload-zone";
import { AudioPlayer } from "./audio-player";
import { ReaderPanel } from "./reader-panel";
import { ChapterList } from "./chapter-list";
import { VoicePicker } from "./voice-picker";
import { PlaybackSettings } from "./playback-settings";
import { ExportPanel } from "./export-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDocumentIngest } from "@/hooks/use-document-ingest";
import { useNarration } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { buildSegments } from "@/lib/extraction/segment";
import { selectChapters } from "@/lib/extraction/chapters";
import { formatBytes } from "@/lib/utils";

export function Workspace() {
  const router = useRouter();
  const document = useAppStore((s) => s.document);
  const setDocument = useAppStore((s) => s.setDocument);
  const setSegments = useAppStore((s) => s.setSegments);
  const { ingestFile, ingestText, stage, busy } = useDocumentIngest();
  const { play, seekTo } = useNarration();

  const [ocrLang, setOcrLang] = React.useState("eng");
  const [selected, setSelected] = React.useState<Set<string>>(new Set());

  React.useEffect(() => {
    if (document) setSelected(new Set(document.chapters.map((c) => c.id)));
  }, [document]);

  const applySelection = React.useCallback(
    (next: Set<string>) => {
      if (!document) return;
      setSelected(next);
      const { blocks, chapters } = selectChapters(document.blocks, document.chapters, next);
      const segmentList = buildSegments(blocks, chapters);
      setSegments(segmentList);
    },
    [document, setSegments],
  );

  const toggleChapter = React.useCallback(
    (id: string) => {
      const next = new Set(selected);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      applySelection(next);
    },
    [selected, applySelection],
  );

  const handlePlayChapter = React.useCallback(
    (chapter: { id: string }) => {
      if (!selected.has(chapter.id)) {
        const next = new Set(selected);
        next.add(chapter.id);
        applySelection(next);
      }
      // Jump to the first segment of this chapter after the segment list settles.
      setTimeout(() => {
        const segments = useAppStore.getState().segments;
        const index = segments.findIndex((s) => s.chapterId === chapter.id);
        if (index >= 0) {
          seekTo(index);
          play(index);
        }
      }, 60);
    },
    [selected, applySelection, seekTo, play],
  );

  const handleClear = React.useCallback(() => {
    setDocument(null, []);
    setSelected(new Set());
    toast.info("Document cleared", { description: "Your reading progress has been kept." });
  }, [setDocument]);

  if (!document) {
    return <UploadZone
      busy={busy}
      stage={stage}
      ocrLang={ocrLang}
      onOcrLangChange={setOcrLang}
      onFile={(file, options) => void ingestFile(file, options)}
      onText={(text) => void ingestText(text)}
    />;
  }

  const selectedWords = document.chapters
    .filter((c) => selected.has(c.id))
    .reduce((sum, c) => sum + c.wordCount, 0);

  return (
    <div className="space-y-5">
      {/* Document header */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 bg-card px-4 py-3.5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,hsl(var(--primary)),hsl(190_90%_52%))] font-display text-[10px] font-bold uppercase text-white">
          {document.format}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-display text-sm font-semibold">{document.name}</p>
            {document.usedOcr && (
              <Badge variant="warning">
                <ScanText className="h-3 w-3" /> OCR
              </Badge>
            )}
            <Badge variant="secondary" className="font-normal">
              {formatBytes(document.size)}
            </Badge>
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <span>{document.wordCount.toLocaleString()} words</span>
            <span>{document.chapters.length} chapters</span>
            {document.metadata.pageCount ? <span>{document.metadata.pageCount} pages</span> : null}
            <span className="flex items-center gap-1">
              <Languages className="h-3 w-3" /> {selectedWords.toLocaleString()} words selected
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <label className="cursor-pointer">
              <FileUp className="h-4 w-4" />
              Replace
              <input
                type="file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void ingestFile(file, { ocr: true, ocrLang });
                  e.target.value = "";
                }}
              />
            </label>
          </Button>
          <Button variant="ghost" size="icon" onClick={handleClear} title="Clear document">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Warnings */}
      {document.warnings.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div className="text-[13px]">
            <p className="font-medium text-amber-700 dark:text-amber-400">
              {document.warnings.length} note{document.warnings.length > 1 ? "s" : ""} about this document
            </p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              {document.warnings.slice(0, 4).map((warning, i) => (
                <li key={i}>• {warning}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        {/* Main column */}
        <div className="flex min-w-0 flex-col gap-5">
          <AudioPlayer />
          <div className="min-h-[520px] xl:min-h-[640px]">
            <ReaderPanel />
          </div>
        </div>

        {/* Side column */}
        <div className="flex flex-col gap-5">
          <Tabs defaultValue="voice">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="voice" className="px-1 text-xs">
                <Sparkles className="h-3.5 w-3.5" /> Voice
              </TabsTrigger>
              <TabsTrigger value="chapters" className="px-1 text-xs">
                Chapters
              </TabsTrigger>
              <TabsTrigger value="export" className="px-1 text-xs">
                Export
              </TabsTrigger>
              <TabsTrigger value="playback" className="px-1 text-xs">
                <Settings2 className="h-3.5 w-3.5" />
              </TabsTrigger>
            </TabsList>
            <TabsContent value="voice">
              <VoicePicker />
            </TabsContent>
            <TabsContent value="chapters">
              <ChapterList
                selected={selected}
                onToggle={toggleChapter}
                onSelectAll={() =>
                  applySelection(new Set(document.chapters.map((c) => c.id)))
                }
                onSelectNone={() => applySelection(new Set())}
                onPlayChapter={handlePlayChapter}
              />
            </TabsContent>
            <TabsContent value="export">
              <ExportPanel />
            </TabsContent>
            <TabsContent value="playback">
              <PlaybackSettings />
            </TabsContent>
          </Tabs>

          <div className="flex items-start gap-2.5 rounded-2xl border border-border/70 bg-secondary/40 px-4 py-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              Progress is saved to this browser automatically. Post-processing the full audiobook
              happens in a background worker, so you can keep browsing while it renders.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
