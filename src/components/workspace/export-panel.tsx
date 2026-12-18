"use client";

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useNarrationActions } from "@/hooks/use-narration";
import { makeAudiobookCover } from "@/lib/export/cover";
import { buildReadAlongEpub, type ReadAlongBlock, type ReadAlongChapter } from "@/lib/export/epub";
import { buildId3, type Id3Chapter } from "@/lib/export/id3";
import { createAudioExporter, downloadAudio, type AudioExporter } from "@/lib/tts/encoder";
import { useAppStore } from "@/lib/store/app-store";
import { voiceLabel } from "@/lib/tts/voices";
import type { DocumentBlock, SpeechSegment } from "@/lib/types";
import { cn, formatBytes, formatDuration } from "@/lib/utils";

/** audiobook: tagged MP3 with chapters, cover and text. readalong: EPUB 3 with synced text. */
type ExportFormat = "audiobook" | "readalong" | "wav";

interface ExportResult {
  filename: string;
  size: number;
  duration: number;
  blob: Blob;
}

interface RangeAudio {
  blob: Blob;
  duration: number;
  /** Start time (seconds) of each sentence in the range, relative to the range. */
  starts: number[];
}

const CANCELLED = "Export cancelled";
const SAMPLE_RATE = 24000;

const FORMATS = [
  { id: "audiobook", title: "Audiobook", hint: "MP3 with chapters, cover and text" },
  { id: "readalong", title: "Read-along book", hint: "EPUB: text lights up as it's read" },
  { id: "wav", title: "WAV", hint: "Lossless audio only, very large" },
] as const;

export function ExportPanel() {
  const { controller } = useNarrationActions();
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const settings = useAppStore((s) => s.settings);
  const addHistory = useAppStore((s) => s.addHistory);

  const [format, setFormat] = React.useState<ExportFormat>("audiobook");
  const [kbps, setKbps] = React.useState(96);
  const [splitByChapter, setSplitByChapter] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [progress, setProgress] = React.useState({ done: 0, total: 0, label: "" });
  const [result, setResult] = React.useState<ExportResult | null>(null);
  const exporterRef = React.useRef<AudioExporter | null>(null);
  const cancelledRef = React.useRef(false);
  const startedAt = React.useRef(0);
  const online = useOnline();

  const canExport = settings.engine !== "webspeech";
  const chapterCount = React.useMemo(() => new Set(segments.map((s) => s.chapterId)).size, [segments]);
  const estimate = React.useMemo(() => controller.totalDuration(), [controller, segments, settings.speed]); // eslint-disable-line react-hooks/exhaustive-deps

  const bookTitle = document ? document.metadata.title?.trim() || document.name.replace(/\.[^.]+$/, "") : "Audiobook";
  const fileBase = safeFilename(bookTitle) || "Audiobook";

  /** Synthesise and encode sentences [from, to) as one MP3/WAV, noting when each sentence starts. */
  const runRange = React.useCallback(
    async (
      from: number,
      to: number,
      label: string,
      doneBefore: number,
      total: number,
      encoding: "mp3" | "wav",
    ): Promise<RangeAudio> => {
      const exporter = createAudioExporter({ format: encoding, sampleRate: SAMPLE_RATE, kbps, gapSeconds: settings.gap });
      exporterRef.current = exporter;
      const gap = Math.round(SAMPLE_RATE * settings.gap) / SAMPLE_RATE;
      const starts: number[] = [];
      let time = 0;
      let done = 0;
      for await (const chunk of controller.synthesizeRange(from, to)) {
        // The encoder puts the pause before every sentence except the first.
        if (done > 0) time += gap;
        starts.push(time);
        time += chunk.samples.length / chunk.sampleRate;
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
      const out = await exporter.finish();
      return { ...out, starts };
    },
    [controller, kbps, settings.gap],
  );

  const handleExport = React.useCallback(async () => {
    if (!document || segments.length === 0) return;
    if (!canExport) {
      toast.error("Switch to the Neural or Cloud voice to export", {
        description: "System voices play through your device and can't be recorded to a file.",
      });
      return;
    }
    cancelledRef.current = false;
    setExporting(true);
    setResult(null);
    setProgress({ done: 0, total: segments.length, label: "Preparing" });
    startedAt.current = performance.now();
    controller.stop();

    const author = document.metadata.author?.trim() || undefined;
    const narrator = voiceLabel(settings.voiceId);
    const chapterTitle = (id: string, n: number) => document.chapters.find((c) => c.id === id)?.title ?? `Part ${n + 1}`;
    const ranges = chapterRanges(segments);

    const save = (blob: Blob, filename: string, duration: number, kind: "mp3" | "wav" | "epub", name = bookTitle) => {
      downloadAudio(blob, filename);
      addHistory({
        documentId: document.id,
        documentName: name,
        format: document.format,
        exportFormat: kind,
        voiceId: settings.voiceId,
        voiceName: narrator,
        size: blob.size,
        duration,
        objectUrl: URL.createObjectURL(blob),
      });
      setResult({ filename, size: blob.size, duration, blob });
    };

    try {
      await controller.ensureModel();
      const coverBlob =
        format === "wav" ? null : await makeAudiobookCover({ title: bookTitle, author, image: document.metadata.cover });
      const cover = coverBlob ? { mime: "image/jpeg", bytes: new Uint8Array(await coverBlob.arrayBuffer()) } : undefined;

      if (format === "readalong") {
        const blockById = new Map(document.blocks.map((b) => [b.id, b]));
        const chapters: ReadAlongChapter[] = [];
        for (let n = 0; n < ranges.length; n += 1) {
          const range = ranges[n];
          const title = chapterTitle(range.chapterId, n);
          const audio = await runRange(range.from, range.to, title, range.from, segments.length, "mp3");
          chapters.push({
            title,
            audio: audio.blob,
            duration: audio.duration,
            blocks: readAlongBlocks(segments.slice(range.from, range.to), audio, blockById),
          });
        }
        setProgress((p) => ({ ...p, label: "Putting the book together" }));
        const epub = await buildReadAlongEpub({
          title: bookTitle,
          author,
          narrator,
          language: guessLanguage(settings.voiceId),
          cover: coverBlob!,
          chapters,
        });
        const duration = chapters.reduce((sum, c) => sum + c.duration, 0);
        save(epub, `${fileBase}.epub`, duration, "epub");
        toast.success("Read-along book saved", { description: `${fileBase}.epub · ${formatBytes(epub.size)}` });
        return;
      }

      const encoding = format === "wav" ? "wav" : "mp3";

      if (splitByChapter && ranges.length > 1) {
        for (let n = 0; n < ranges.length; n += 1) {
          const range = ranges[n];
          const title = chapterTitle(range.chapterId, n);
          const audio = await runRange(range.from, range.to, title, range.from, segments.length, encoding);
          const number = String(n + 1).padStart(2, "0");
          const blob =
            encoding === "mp3"
              ? tagged(audio.blob, {
                  title: `${number}. ${title}`,
                  artist: author,
                  album: bookTitle,
                  cover,
                  lyrics: paragraphsText(segments.slice(range.from, range.to)),
                })
              : audio.blob;
          const filename = `${fileBase} - ${number} ${safeFilename(title)}.${encoding}`;
          save(blob, filename, audio.duration, encoding, `${bookTitle} · ${title}`);
        }
        toast.success(`${ranges.length} chapter files saved`);
        return;
      }

      const audio = await runRange(0, segments.length, "Whole book", 0, segments.length, encoding);
      let blob = audio.blob;
      if (encoding === "mp3") {
        const chapters: Id3Chapter[] = ranges.map((range, n) => ({
          title: chapterTitle(range.chapterId, n),
          startMs: audio.starts[range.from] * 1000,
          endMs: (range.to < segments.length ? audio.starts[range.to] : audio.duration) * 1000,
        }));
        blob = tagged(audio.blob, {
          title: bookTitle,
          artist: author,
          album: bookTitle,
          cover,
          chapters: chapters.length > 1 ? chapters : undefined,
          lyrics: paragraphsText(segments),
          comment: `Narrated by ${narrator}. Made with Charmora.`,
        });
      }
      const filename = `${fileBase}.${encoding}`;
      save(blob, filename, audio.duration, encoding);
      toast.success(encoding === "mp3" ? "Audiobook saved" : "Audio saved", {
        description: `${filename} · ${formatBytes(blob.size)}`,
      });
    } catch (error) {
      const message = (error as Error).message;
      if (message !== CANCELLED) toast.error("Export failed", { description: message });
    } finally {
      setExporting(false);
      exporterRef.current = null;
    }
  }, [
    addHistory,
    bookTitle,
    canExport,
    controller,
    document,
    fileBase,
    format,
    runRange,
    segments,
    settings.voiceId,
    splitByChapter,
  ]);

  const cancel = () => {
    cancelledRef.current = true;
    exporterRef.current?.cancel();
    // Bumps the controller's token so synthesis stops instead of running on.
    controller.stop();
  };

  if (!document) return null;

  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  // Rough size: MP3 is bitrate × time, WAV is 16-bit mono at 24 kHz.
  const sizeGuess = format === "wav" ? estimate * SAMPLE_RATE * 2 : (kbps * 1000 * estimate) / 8;
  const canSplit = format !== "readalong" && chapterCount > 1;

  return (
    <div className="space-y-6">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Save the queued chapters as a book you can keep. It&apos;s made on this device, so a long book takes a while.
        You can keep reading or switch tabs meanwhile.
      </p>

      <fieldset>
        <legend className="mb-2 text-[13px] font-medium">Make</legend>
        <div className="divide-y divide-input border border-input text-[13px]" role="radiogroup">
          {FORMATS.map((option) => {
            const active = format === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={exporting}
                onClick={() => setFormat(option.id)}
                className={cn(
                  "flex w-full items-baseline justify-between gap-3 px-3 py-2.5 text-left transition-colors",
                  active ? "bg-plum text-plum-foreground" : "hover:bg-accent",
                )}
              >
                <span className="font-medium">{option.title}</span>
                <span className={cn("text-right text-[11.5px]", active ? "opacity-75" : "text-muted-foreground")}>
                  {option.hint}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {format === "audiobook" &&
            "Opens in audiobook and podcast apps (BookPlayer, VLC, Pocket Casts) with the cover and chapter skipping. Apps that show lyrics show the text."}
          {format === "readalong" &&
            "Open it in Thorium Reader (free, every platform) or another EPUB 3 reader with read-aloud to read and listen at once, each sentence highlighted. Other readers still show the full text."}
          {format === "wav" && "Uncompressed audio for editing. No chapters or text."}
        </p>
      </fieldset>

      {format !== "wav" && (
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">Sound quality</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-[13px]">
            {[64, 96, 128].map((rate) => (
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
          <p className="mt-1.5 text-xs text-muted-foreground">96 kbps is plenty for a voice. 64 keeps long books small.</p>
        </fieldset>
      )}

      {format !== "readalong" && (
        <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
          <input
            type="checkbox"
            checked={splitByChapter && canSplit}
            disabled={exporting || !canSplit}
            onChange={(e) => setSplitByChapter(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
          />
          <span>
            One file per chapter
            <span className="block text-xs text-muted-foreground">
              {chapterCount < 2
                ? "Only one chapter is queued."
                : format === "audiobook"
                  ? "Usually not needed: the single file already has chapter markers."
                  : `${chapterCount} files.`}
            </span>
          </span>
        </label>
      )}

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
          <dt className="text-muted-foreground">Narrator</dt>
          <dd className="mt-0.5 truncate">{voiceLabel(settings.voiceId)}</dd>
        </div>
      </dl>

      {settings.engine === "groq" && (
        <p className="border-l-2 border-gold/70 pl-3 text-xs leading-relaxed text-muted-foreground">
          The Cloud voice allows only about 15 minutes of speech a day, so it can&apos;t make a whole book. Switch to the
          Neural voice for downloads: it has no limit and keeps working offline.
        </p>
      )}

      {!canExport && (
        <p className="text-xs text-primary">Exports need the Neural or Cloud voice. Switch in the Voice tab.</p>
      )}

      {exporting ? (
        <div className="space-y-2" role="status">
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate">{progress.label}</span>
            <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
              {progress.done.toLocaleString()} / {progress.total.toLocaleString()} sentences
            </span>
          </div>
          <Progress value={percent} className="h-1" />
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {!online
              ? "Waiting for the connection. It carries on by itself, nothing is lost."
              : timeLeft(progress.done, progress.total, startedAt.current)}
          </p>
          <Button variant="outline" size="sm" className="w-full" onClick={cancel}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button className="w-full" disabled={segments.length === 0 || !canExport} onClick={handleExport}>
          {format === "audiobook" && (splitByChapter && canSplit ? `Make ${chapterCount} chapter files` : "Make audiobook")}
          {format === "readalong" && "Make read-along book"}
          {format === "wav" && (splitByChapter && canSplit ? `Make ${chapterCount} WAV files` : "Make WAV")}
        </Button>
      )}

      {result && !exporting && (
        <p className="text-[13px]">
          Saved <span className="font-medium [overflow-wrap:anywhere]">{result.filename}</span>{" "}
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

/* ------------------------------- helpers ------------------------------- */

function tagged(audio: Blob, tags: Parameters<typeof buildId3>[0]): Blob {
  const id3 = buildId3(tags);
  return new Blob([id3 as BlobPart, audio], { type: "audio/mpeg" });
}

/** Consecutive runs of sentences that belong to the same chapter. */
function chapterRanges(segments: SpeechSegment[]) {
  const ranges: { chapterId: string; from: number; to: number }[] = [];
  segments.forEach((segment, index) => {
    const last = ranges[ranges.length - 1];
    if (last && last.chapterId === segment.chapterId) last.to = index + 1;
    else ranges.push({ chapterId: segment.chapterId, from: index, to: index + 1 });
  });
  return ranges;
}

/** Group a chapter's sentences back into paragraphs, with their timings. */
function readAlongBlocks(
  chapterSegments: SpeechSegment[],
  audio: RangeAudio,
  blockById: Map<string, DocumentBlock>,
): ReadAlongBlock[] {
  const blocks: ReadAlongBlock[] = [];
  let current: { blockId: string; block: ReadAlongBlock } | null = null;
  chapterSegments.forEach((segment, i) => {
    const begin = audio.starts[i] ?? 0;
    const end = audio.starts[i + 1] ?? audio.duration;
    if (!current || current.blockId !== segment.blockId) {
      const kind = blockById.get(segment.blockId)?.kind;
      current = {
        blockId: segment.blockId,
        block: {
          kind:
            kind === "title" || kind === "subtitle" || kind === "heading"
              ? "heading"
              : kind === "quote"
                ? "quote"
                : "paragraph",
          sentences: [],
        },
      };
      blocks.push(current.block);
    }
    current.block.sentences.push({ id: `s${segment.index}`, text: segment.text, begin, end });
  });
  return blocks;
}

/** The book's text with paragraph breaks, for the MP3's lyrics. */
function paragraphsText(segments: SpeechSegment[]) {
  const out: string[] = [];
  let lastBlock = "";
  for (const segment of segments) {
    if (out.length) out.push(segment.blockId !== lastBlock ? "\n\n" : " ");
    out.push(segment.text);
    lastBlock = segment.blockId;
  }
  return out.join("");
}

function safeFilename(name: string) {
  return name
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/** Kokoro voice ids start with a language letter (a = American English, b = British…). */
function guessLanguage(voiceId: string) {
  const map: Record<string, string> = { a: "en", b: "en", e: "es", f: "fr", h: "hi", i: "it", j: "ja", p: "pt", z: "zh" };
  if (voiceId.startsWith("groq:")) return "en";
  return map[voiceId.charAt(0)] ?? "en";
}

/** "About 4 minutes left", from the pace so far. */
function timeLeft(done: number, total: number, startedAt: number) {
  if (done < 3 || !startedAt) return "Working out how long this will take…";
  const perSentence = (performance.now() - startedAt) / 1000 / done;
  const seconds = perSentence * (total - done);
  if (seconds < 60) return "Less than a minute left.";
  const minutes = Math.round(seconds / 60);
  if (minutes < 90) return `About ${minutes} minute${minutes === 1 ? "" : "s"} left.`;
  return `About ${Math.round(minutes / 6) / 10} hours left. You can keep using the app meanwhile.`;
}

function useOnline() {
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
