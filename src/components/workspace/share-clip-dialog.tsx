"use client";

/**
 * "Share this line": a quote card (image), the line read aloud (MP3) and a
 * short video of the card with the words lighting up as they're spoken.
 * Everything is made in the browser.
 */
import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { useNarration } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { encodeMp3 } from "@/lib/tts/audio";
import {
  CARD_SIZE,
  drawCard,
  layoutCard,
  recordCardVideo,
  renderCardImage,
  shareOrDownload,
  videoMimeType,
  type CardContent,
} from "@/lib/share/card";
import { slugify } from "@/lib/utils";

const MAX_SENTENCES = 4;
const MAX_CHARS = 420;

type Busy = null | { what: "image" | "audio" | "video"; label: string; progress?: number };

export function ShareClipDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { currentIndex, controller } = useNarration();
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const [count, setCount] = React.useState(1);
  const [start, setStart] = React.useState(currentIndex);
  const [busy, setBusy] = React.useState<Busy>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const audioCache = React.useRef<{ key: string; samples: Float32Array; sampleRate: number } | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  // Each time it opens, start from the sentence being read.
  React.useEffect(() => {
    if (open) {
      setStart(currentIndex);
      setCount(1);
    } else {
      abortRef.current?.abort();
      setBusy(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const picked = React.useMemo(() => {
    const first = segments[start];
    if (!first) return [];
    const out = [first];
    for (let i = start + 1; i < segments.length && out.length < count; i += 1) {
      if (segments[i].chapterId !== first.chapterId) break;
      out.push(segments[i]);
    }
    return out;
  }, [segments, start, count]);
  const quote = picked.map((s) => s.text).join(" ");
  const nextFits =
    count < MAX_SENTENCES &&
    segments[start + count]?.chapterId === segments[start]?.chapterId &&
    quote.length + (segments[start + count]?.text.length ?? 0) <= MAX_CHARS;

  const title = document ? document.metadata.title || document.name.replace(/\.[^.]+$/, "") : "";
  const content: CardContent = React.useMemo(
    () => ({ quote, title, author: document?.metadata.author }),
    [quote, title, document?.metadata.author],
  );

  // Live preview.
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      await window.document.fonts?.ready;
      const canvas = canvasRef.current;
      if (cancelled || !canvas || !quote) return;
      const ctx = canvas.getContext("2d")!;
      drawCard(ctx, content, layoutCard(ctx, content.quote));
    })();
    return () => {
      cancelled = true;
    };
  }, [open, content, quote]);

  const fileBase = `${slugify(title).slice(0, 40) || "charmora"}-quote`;
  const shareText = `“${quote.length > 200 ? `${quote.slice(0, 197)}…` : quote}” — ${title}${
    document?.metadata.author ? `, ${document.metadata.author}` : ""
  }`;

  const getAudio = async (signal: AbortSignal) => {
    const key = `${quote}|${JSON.stringify(useAppStore.getState().settings)}`;
    if (audioCache.current?.key === key) return audioCache.current;
    const audio = await controller.synthesizeText(quote, { signal });
    audioCache.current = { key, samples: audio.samples, sampleRate: audio.sampleRate };
    return audioCache.current;
  };

  const run = async (what: "image" | "audio" | "video") => {
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      let file: File;
      if (what === "image") {
        setBusy({ what, label: "Drawing the card" });
        file = new File([await renderCardImage(content)], `${fileBase}.png`, { type: "image/png" });
      } else if (what === "audio") {
        setBusy({ what, label: "Reading it aloud" });
        const audio = await getAudio(abort.signal);
        const blob = await encodeMp3([audio.samples], audio.sampleRate, 128);
        file = new File([blob], `${fileBase}.mp3`, { type: "audio/mpeg" });
      } else {
        setBusy({ what, label: "Reading it aloud" });
        const audio = await getAudio(abort.signal);
        setBusy({ what, label: "Recording the video", progress: 0 });
        const blob = await recordCardVideo(
          content,
          audio,
          (progress) => setBusy({ what, label: "Recording the video", progress }),
          abort.signal,
        );
        const ext = blob.type.includes("mp4") ? "mp4" : "webm";
        file = new File([blob], `${fileBase}.${ext}`, { type: blob.type });
      }
      if (abort.signal.aborted) return;
      const result = await shareOrDownload(file, shareText);
      if (result === "downloaded") toast("Saved to your downloads", { description: file.name });
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return;
      toast.error("Couldn't make that", { description: (error as Error).message });
    } finally {
      if (abortRef.current === abort) setBusy(null);
    }
  };

  const videoType = typeof window !== "undefined" ? videoMimeType() : null;
  const seconds = Math.max(3, Math.round(quote.split(/\s+/).length * 0.4 + 2));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-normal">Share this line</DialogTitle>
          <DialogDescription>
            A card, the line read aloud, or a short video of both. Made on this device.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_200px]">
          <canvas
            ref={canvasRef}
            width={CARD_SIZE}
            height={CARD_SIZE}
            className="aspect-square w-full rounded-md shadow-[0_20px_40px_-24px_rgba(42,22,34,0.6)]"
            aria-label={`Quote card: ${quote}`}
          />
          <div className="flex flex-col gap-4">
            <div>
              <p className="kicker mb-2">Length</p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9"
                  disabled={count <= 1 || Boolean(busy)}
                  onClick={() => setCount((c) => Math.max(1, c - 1))}
                  aria-label="One sentence fewer"
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="min-w-[6.5rem] text-center text-sm">
                  {picked.length} sentence{picked.length > 1 ? "s" : ""}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9"
                  disabled={!nextFits || Boolean(busy)}
                  onClick={() => setCount((c) => c + 1)}
                  aria-label="One more sentence"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="mt-2 flex gap-4 text-xs">
                <button
                  type="button"
                  className="link text-muted-foreground hover:text-foreground disabled:opacity-40"
                  disabled={start <= 0 || Boolean(busy)}
                  onClick={() => setStart((s) => Math.max(0, s - 1))}
                >
                  Start earlier
                </button>
                <button
                  type="button"
                  className="link text-muted-foreground hover:text-foreground disabled:opacity-40"
                  disabled={start >= segments.length - 1 || Boolean(busy)}
                  onClick={() => setStart((s) => Math.min(segments.length - 1, s + 1))}
                >
                  Start later
                </button>
              </div>
            </div>

            <div className="grid gap-2">
              <Button onClick={() => void run("video")} disabled={Boolean(busy) || !videoType} className="justify-between">
                Video <span className="text-xs opacity-70">about {seconds}s</span>
              </Button>
              <Button variant="outline" onClick={() => void run("image")} disabled={Boolean(busy)} className="justify-between">
                Image <span className="text-xs text-muted-foreground">PNG</span>
              </Button>
              <Button variant="outline" onClick={() => void run("audio")} disabled={Boolean(busy)} className="justify-between">
                Audio <span className="text-xs text-muted-foreground">MP3</span>
              </Button>
            </div>

            {busy ? (
              <div role="status" className="text-xs text-muted-foreground">
                <p>{busy.label}…</p>
                {busy.progress !== undefined && <Progress value={busy.progress * 100} className="mt-2 h-1" />}
                <button type="button" className="link mt-2" onClick={() => abortRef.current?.abort()}>
                  Cancel
                </button>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {videoType
                  ? "The video records in real time, so it takes as long as the clip."
                  : "This browser can't record video; the image and audio still work."}
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
