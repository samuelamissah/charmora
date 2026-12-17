"use client";

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useNarrationActions } from "@/hooks/use-narration";
import { createAudioExporter, downloadAudio, type AudioExporter } from "@/lib/tts/encoder";
import { useAppStore } from "@/lib/store/app-store";
import { voiceLabel } from "@/lib/tts/voices";
import { cn, formatBytes, formatDuration, slugify } from "@/lib/utils";

type ExportFormat = "mp3" | "wav";

interface ExportResult {
  filename: string;
  size: number;
  duration: number;
  blob: Blob;
}

const CANCELLED = "Export cancelled";

export function ExportPanel() {
  const { controller } = useNarrationActions();
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const settings = useAppStore((s) => s.settings);
  const addHistory = useAppStore((s) => s.addHistory);

  const [format, setFormat] = React.useState<ExportFormat>("mp3");
  const [kbps, setKbps] = React.useState(128);
  const [splitByChapter, setSplitByChapter] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [progress, setProgress] = React.useState({ done: 0, total: 0, label: "" });
  const [result, setResult] = React.useState<ExportResult | null>(null);
  const exporterRef = React.useRef<AudioExporter | null>(null);
  const cancelledRef = React.useRef(false);

  const isKokoro = settings.engine !== "webspeech";
  const chapterCount = React.useMemo(() => new Set(segments.map((s) => s.chapterId)).size, [segments]);
  const estimate = React.useMemo(() => controller.totalDuration(), [controller, segments, settings.speed]); // eslint-disable-line react-hooks/exhaustive-deps

  const baseName = React.useMemo(
    () => slugify(document?.name.replace(/\.[^.]+$/, "") ?? "audiobook") || "audiobook",
    [document],
  );

  const runRange = React.useCallback(
    async (from: number, to: number, label: string, doneBefore: number, total: number) => {
      const exporter = createAudioExporter({ format, sampleRate: 24000, kbps, gapSeconds: settings.gap });
      exporterRef.current = exporter;
      let done = 0;
      for await (const chunk of controller.synthesizeRange(from, to)) {
        exporter.addChunk(chunk.samples);
        controller.evict(chunk.index);
        done += 1;
        setProgress({ done: doneBefore + done, total, label });
      }
      if (cancelledRef.current) {
        exporter.cancel();
        throw new Error(CANCELLED);
      }
      if (done < to - from) {
        // The generator stops early when playback starts; don't save a cut-off file.
        exporter.cancel();
        throw new Error("Playback started during the export, so it stopped. Pause playback and try again.");
      }
      return exporter.finish();
    },
    [controller, format, kbps, settings.gap],
  );

  const handleExport = React.useCallback(async () => {
    if (!document || segments.length === 0) return;
    if (!isKokoro) {
      toast.error("Switch to the Neural voice to export", {
        description: "System voices play through your OS and can't be recorded to a file.",
      });
      return;
    }
    cancelledRef.current = false;
    setExporting(true);
    setResult(null);
    setProgress({ done: 0, total: segments.length, label: "Preparing" });
    controller.stop();

    const record = (blob: Blob, duration: number, name: string) =>
      addHistory({
        documentId: document.id,
        documentName: name,
        format: document.format,
        exportFormat: format,
        voiceId: settings.voiceId,
        voiceName: voiceLabel(settings.voiceId),
        size: blob.size,
        duration,
        objectUrl: URL.createObjectURL(blob),
      });

    try {
      await controller.ensureModel();

      if (splitByChapter) {
        const ranges: { chapterId: string; from: number; to: number }[] = [];
        segments.forEach((segment, index) => {
          const last = ranges[ranges.length - 1];
          if (last && last.chapterId === segment.chapterId) last.to = index + 1;
          else ranges.push({ chapterId: segment.chapterId, from: index, to: index + 1 });
        });

        for (let n = 0; n < ranges.length; n += 1) {
          const range = ranges[n];
          const title = document.chapters.find((c) => c.id === range.chapterId)?.title ?? `Part ${n + 1}`;
          const out = await runRange(range.from, range.to, title, range.from, segments.length);
          const filename = `${baseName} - ${String(n + 1).padStart(2, "0")} ${slugify(title)}.${format}`;
          downloadAudio(out.blob, filename);
          record(out.blob, out.duration, `${document.name} · ${title}`);
        }
        toast.success(`${ranges.length} chapter files saved`);
      } else {
        const out = await runRange(0, segments.length, "Whole document", 0, segments.length);
        const filename = `${baseName}.${format}`;
        downloadAudio(out.blob, filename);
        setResult({ filename, size: out.blob.size, duration: out.duration, blob: out.blob });
        record(out.blob, out.duration, document.name);
        toast.success("Audiobook saved", { description: `${filename} · ${formatBytes(out.blob.size)}` });
      }
    } catch (error) {
      const message = (error as Error).message;
      if (message !== CANCELLED) toast.error("Export failed", { description: message });
    } finally {
      setExporting(false);
      exporterRef.current = null;
    }
  }, [addHistory, baseName, controller, document, format, isKokoro, runRange, segments, settings.voiceId, splitByChapter]);

  const cancel = () => {
    cancelledRef.current = true;
    exporterRef.current?.cancel();
    // Bumps the controller's token so synthesis stops instead of running on.
    controller.stop();
  };

  if (!document) return null;

  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  // Rough size: MP3 is bitrate × time, WAV is 16-bit mono at 24 kHz.
  const sizeGuess = format === "mp3" ? (kbps * 1000 * estimate) / 8 : estimate * 24000 * 2;

  return (
    <div className="space-y-6">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Render the queued chapters to an audio file you can keep. It&apos;s made on this device, so a long book takes a
        while. You can keep reading or switch tabs meanwhile.
      </p>

      <fieldset>
        <legend className="mb-2 text-[13px] font-medium">Format</legend>
        <div className="grid grid-cols-2 border border-input text-[13px]">
          {(
            [
              { id: "mp3", title: "MP3", hint: "Small, plays anywhere" },
              { id: "wav", title: "WAV", hint: "Lossless, about 10× larger" },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              disabled={exporting}
              aria-pressed={format === option.id}
              onClick={() => setFormat(option.id)}
              className={cn(
                "px-3 py-2 text-left transition-colors first:border-r first:border-input",
                format === option.id ? "bg-plum text-plum-foreground" : "hover:bg-accent",
              )}
            >
              <span className="block font-medium">{option.title}</span>
              <span className={cn("block text-[11px]", format === option.id ? "opacity-70" : "text-muted-foreground")}>
                {option.hint}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      {format === "mp3" && (
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">Quality</legend>
          <div className="flex gap-4 text-[13px]">
            {[64, 96, 128, 192].map((rate) => (
              <label key={rate} className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="kbps"
                  checked={kbps === rate}
                  disabled={exporting}
                  onChange={() => setKbps(rate)}
                  className="accent-[hsl(var(--primary))]"
                />
                {rate}
                <span className="text-muted-foreground">kbps</span>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">96 kbps is plenty for speech.</p>
        </fieldset>
      )}

      <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
        <input
          type="checkbox"
          checked={splitByChapter}
          disabled={exporting || chapterCount < 2}
          onChange={(e) => setSplitByChapter(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
        />
        <span>
          One file per chapter
          <span className="block text-xs text-muted-foreground">
            {chapterCount < 2 ? "Only one chapter is queued." : `${chapterCount} files. Easier to skip around in a long book.`}
          </span>
        </span>
      </label>

      <dl className="grid grid-cols-3 border-y border-border py-3 text-xs">
        <div>
          <dt className="text-muted-foreground">Length</dt>
          <dd className="mt-0.5 font-mono tabular-nums">~{formatDuration(estimate)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">File size</dt>
          <dd className="mt-0.5 font-mono tabular-nums">~{formatBytes(sizeGuess)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Voice</dt>
          <dd className="mt-0.5 truncate">{voiceLabel(settings.voiceId)}</dd>
        </div>
      </dl>

      {!isKokoro && (
        <p className="text-xs text-primary">Exports need the Neural or Cloud voice. Switch in the Voice tab.</p>
      )}

      {exporting ? (
        <div className="space-y-2" role="status">
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="truncate">{progress.label}</span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {progress.done.toLocaleString()} / {progress.total.toLocaleString()} sentences
            </span>
          </div>
          <Progress value={percent} className="h-1" />
          <Button variant="outline" size="sm" className="w-full" onClick={cancel}>
            Cancel export
          </Button>
        </div>
      ) : (
        <Button className="w-full" disabled={segments.length === 0 || !isKokoro} onClick={handleExport}>
          Make {format.toUpperCase()}
          {splitByChapter && chapterCount > 1 ? ` files (${chapterCount})` : ""}
        </Button>
      )}

      {result && !exporting && (
        <p className="text-[13px]">
          Saved <span className="font-medium">{result.filename}</span>{" "}
          <span className="text-muted-foreground">
            ({formatBytes(result.size)}, {formatDuration(result.duration)}).
          </span>{" "}
          <button type="button" className="link" onClick={() => downloadAudio(result.blob, result.filename)}>
            Download again
          </button>
        </p>
      )}
    </div>
  );
}
