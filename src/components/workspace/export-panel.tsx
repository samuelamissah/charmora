"use client";

import * as React from "react";
import { CheckCircle2, Download, FileAudio, Info, Loader2, Split, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useNarration } from "@/hooks/use-narration";
import { createAudioExporter, downloadAudio } from "@/lib/tts/encoder";
import { useAppStore } from "@/lib/store/app-store";
import { voiceLabel } from "@/lib/tts/voices";
import { cn, formatBytes, formatDuration, slugify } from "@/lib/utils";

type ExportFormat = "mp3" | "wav";

interface ExportResult {
  filename: string;
  size: number;
  duration: number;
  format: ExportFormat;
  blob: Blob;
}

export function ExportPanel() {
  const { controller } = useNarration();
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const settings = useAppStore((s) => s.settings);
  const addHistory = useAppStore((s) => s.addHistory);

  const [format, setFormat] = React.useState<ExportFormat>("mp3");
  const [kbps, setKbps] = React.useState("128");
  const [splitByChapter, setSplitByChapter] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [result, setResult] = React.useState<ExportResult | null>(null);
  const cancelRef = React.useRef<{ cancel: () => void } | null>(null);

  const estimate = controller.totalDuration();
  const isKokoro = settings.engine === "kokoro";

  const baseName = React.useMemo(
    () => slugify(document?.name.replace(/\.[^.]+$/, "") ?? "audiobook") || "audiobook",
    [document],
  );

  const runExport = React.useCallback(
    async (from: number, to: number, suffix: string) => {
      const sampleRate = 24000;
      const exporter = createAudioExporter({
        format,
        sampleRate,
        kbps: Number(kbps),
        gapSeconds: settings.gap,
      });
      cancelRef.current = exporter;

      const span = Math.max(1, to - from);
      let done = 0;
      for await (const chunk of controller.synthesizeRange(from, to)) {
        exporter.addChunk(chunk.samples);
        controller.evict(chunk.index);
        done += 1;
        setProgress(Math.round((done / span) * 100));
      }

      const { blob, duration } = await exporter.finish();
      const filename = `${baseName}${suffix}.${format}`;
      return { blob, duration, filename };
    },
    [baseName, controller, format, kbps, settings.gap],
  );

  const handleExport = React.useCallback(async () => {
    if (!document || segments.length === 0) return;
    if (!isKokoro) {
      toast.error("Export requires the Neural engine", {
        description: "System voices cannot be recorded to a file. Switch to Neural in the Voice panel.",
      });
      return;
    }
    setExporting(true);
    setResult(null);
    setProgress(0);
    controller.stop();

    try {
      await controller.ensureModel();

      if (splitByChapter) {
        // Chapters are contiguous in the segment list, so we can export each
        // as an independent index range and stream it straight to a file.
        const ranges = new Map<string, { from: number; to: number }>();
        segments.forEach((segment, index) => {
          const existing = ranges.get(segment.chapterId);
          if (existing) existing.to = index + 1;
          else ranges.set(segment.chapterId, { from: index, to: index + 1 });
        });

        let chapterNo = 0;
        for (const [chapterId, range] of ranges) {
          chapterNo += 1;
          const chapter = document.chapters.find((c) => c.id === chapterId);
          const suffix = ` - ${String(chapterNo).padStart(2, "0")} ${slugify(chapter?.title ?? "part")}`;
          const out = await runExport(range.from, range.to, suffix);
          downloadAudio(out.blob, out.filename);
          addHistory({
            documentId: document.id,
            documentName: `${document.name} · ${chapter?.title ?? "part"}`,
            format: document.format,
            exportFormat: format,
            voiceId: settings.voiceId,
            voiceName: voiceLabel(settings.voiceId),
            size: out.blob.size,
            duration: out.duration,
            objectUrl: URL.createObjectURL(out.blob),
          });
        }
        toast.success("All chapters exported", { description: `${chapterNo} files downloaded.` });
      } else {
        const out = await runExport(0, segments.length, "");
        downloadAudio(out.blob, out.filename);
        setResult({
          filename: out.filename,
          size: out.blob.size,
          duration: out.duration,
          format,
          blob: out.blob,
        });
        addHistory({
          documentId: document.id,
          documentName: document.name,
          format: document.format,
          exportFormat: format,
          voiceId: settings.voiceId,
          voiceName: voiceLabel(settings.voiceId),
          size: out.blob.size,
          duration: out.duration,
          objectUrl: URL.createObjectURL(out.blob),
        });
        toast.success("Audiobook ready", {
          description: `${out.filename} · ${formatBytes(out.blob.size)}`,
        });
      }
      setProgress(100);
    } catch (error) {
      const message = (error as Error).message;
      if (message !== "Export cancelled" && message !== "cancelled") {
        toast.error("Export failed", { description: message });
      }
    } finally {
      setExporting(false);
      cancelRef.current = null;
    }
  }, [
    addHistory,
    controller,
    document,
    format,
    isKokoro,
    runExport,
    segments,
    settings,
    splitByChapter,
  ]);

  if (!document) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileAudio className="h-4 w-4 text-primary" />
          Export audiobook
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Format */}
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: "mp3", title: "MP3", hint: "Small, universal" },
              { id: "wav", title: "WAV", hint: "Lossless, large" },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setFormat(option.id)}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left transition-all",
                format === option.id
                  ? "border-primary/50 bg-primary/[0.07]"
                  : "border-border/60 hover:border-primary/30",
              )}
            >
              <span className="block font-display text-sm font-semibold">{option.title}</span>
              <span className="block text-xs text-muted-foreground">{option.hint}</span>
            </button>
          ))}
        </div>

        {format === "mp3" && (
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-muted-foreground">Quality</span>
            <Select value={kbps} onValueChange={setKbps}>
              <SelectTrigger className="h-9 w-[140px] text-[13px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="96">96 kbps</SelectItem>
                <SelectItem value="128">128 kbps</SelectItem>
                <SelectItem value="192">192 kbps</SelectItem>
                <SelectItem value="256">256 kbps</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        <button
          type="button"
          onClick={() => setSplitByChapter((v) => !v)}
          className={cn(
            "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
            splitByChapter ? "border-primary/50 bg-primary/[0.06]" : "border-border/60",
          )}
        >
          <span
            className={cn(
              "grid h-5 w-5 shrink-0 place-items-center rounded-md border",
              splitByChapter ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
            )}
          >
            {splitByChapter && <CheckCircle2 className="h-3.5 w-3.5" />}
          </span>
          <span className="flex-1">
            <span className="flex items-center gap-1.5 text-[13px] font-medium">
              <Split className="h-3.5 w-3.5" /> Split into chapter files
            </span>
            <span className="text-xs text-muted-foreground">
              Best for very long books — one downloadable file per chapter.
            </span>
          </span>
        </button>

        {/* Info */}
        <div className="flex items-start gap-2 rounded-xl bg-secondary/60 px-3 py-2.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            {segments.length.toLocaleString()} sentences · ~{formatDuration(estimate)} of audio ·{" "}
            {voiceLabel(settings.voiceId)} at {settings.speed.toFixed(2)}×.
            {!isKokoro && " Switch to the Neural engine to enable export."}
          </p>
        </div>

        {/* Progress */}
        {exporting && (
          <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/[0.05] p-3">
            <div className="flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="font-medium">Synthesising & encoding…</span>
              <span className="ml-auto font-mono text-xs">{progress}%</span>
            </div>
            <Progress value={progress} className="h-1.5" />
            <p className="text-xs text-muted-foreground">
              You can keep this tab in the background. Long documents stream in sections.
            </p>
          </div>
        )}

        {result && !exporting && (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{result.filename}</p>
              <p className="text-xs text-muted-foreground">
                {formatBytes(result.size)} · {formatDuration(result.duration)} · {result.format.toUpperCase()}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => downloadAudio(result.blob, result.filename)}
            >
              <Download className="h-3.5 w-3.5" />
              Save
            </Button>
          </div>
        )}

        <div className="flex gap-2">
          <Button
            variant="gradient"
            className="flex-1"
            loading={exporting}
            disabled={segments.length === 0}
            onClick={handleExport}
          >
            {!exporting && <Download />}
            {exporting ? "Generating…" : `Generate ${format.toUpperCase()}`}
          </Button>
          {exporting && (
            <Button
              variant="outline"
              onClick={() => {
                cancelRef.current?.cancel();
                setExporting(false);
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <Badge variant="secondary" className="w-full justify-center py-1.5 font-normal">
          Generated locally · no uploads · no charge
        </Badge>
      </CardContent>
    </Card>
  );
}
