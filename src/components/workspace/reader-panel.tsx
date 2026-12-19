"use client";

import * as React from "react";

import { Loader2, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useNarrationActions, useNarrationStatus } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { cn } from "@/lib/utils";
import type { DocumentBlock, SpeechSegment } from "@/lib/types";

/** Only this many paragraphs are in the DOM at once, so long books stay fast. */
const WINDOW_SIZE = 140;
const SIZES = ["text-[16px]", "text-[18px]", "text-[20px]"] as const;

export function ReaderPanel() {
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const { currentSegment, currentIndex, state, modelProgress } = useNarrationStatus();
  const { seekTo, play } = useNarrationActions();
  const [follow, setFollow] = React.useState(true);
  const [size, setSize] = React.useState(1);
  const activeRef = React.useRef<HTMLElement | null>(null);

  const bookmarkList = useAppStore((s) => (s.document ? s.bookmarks[s.document.id] : undefined));
  const bookmarked = React.useMemo(
    () => new Set((bookmarkList ?? []).map((b) => `${b.blockId}:${b.offset}`)),
    [bookmarkList],
  );

  const blockById = React.useMemo(() => {
    const map = new Map<string, DocumentBlock>();
    document?.blocks.forEach((b) => map.set(b.id, b));
    return map;
  }, [document]);

  const segmentsByBlock = React.useMemo(() => {
    const map = new Map<string, SpeechSegment[]>();
    for (const segment of segments) {
      const list = map.get(segment.blockId);
      if (list) list.push(segment);
      else map.set(segment.blockId, [segment]);
    }
    return map;
  }, [segments]);

  const orderedBlocks = React.useMemo(() => {
    const seen = new Set<string>();
    const out: DocumentBlock[] = [];
    for (const segment of segments) {
      if (seen.has(segment.blockId)) continue;
      seen.add(segment.blockId);
      const block = blockById.get(segment.blockId);
      if (block) out.push(block);
    }
    return out;
  }, [segments, blockById]);

  const activeBlockIndex = React.useMemo(() => {
    if (!currentSegment) return 0;
    const idx = orderedBlocks.findIndex((b) => b.id === currentSegment.blockId);
    return idx >= 0 ? idx : 0;
  }, [currentSegment, orderedBlocks]);

  const [windowStart, setWindowStart] = React.useState(0);
  React.useEffect(() => {
    setWindowStart((prev) => {
      const half = Math.floor(WINDOW_SIZE / 2);
      const maxStart = Math.max(0, orderedBlocks.length - WINDOW_SIZE);
      if (activeBlockIndex < prev + 8 || activeBlockIndex > prev + WINDOW_SIZE - 8) {
        return Math.max(0, Math.min(activeBlockIndex - half, maxStart));
      }
      return Math.min(prev, maxStart);
    });
  }, [activeBlockIndex, orderedBlocks.length]);

  // Once the reader scrolls by hand, stop following until they ask to go back
  // (like lyrics in a music app). Our own scrolling doesn't fire these events.
  const [detached, setDetached] = React.useState(false);
  React.useEffect(() => {
    const onManual = () => setDetached(true);
    const onKey = (e: KeyboardEvent) => {
      if (["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"].includes(e.key)) onManual();
    };
    window.addEventListener("wheel", onManual, { passive: true });
    window.addEventListener("touchmove", onManual, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onManual);
      window.removeEventListener("touchmove", onManual);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Pressing play (or tapping a sentence) is a fresh start: follow again.
  React.useEffect(() => {
    if (state === "playing") setDetached(false);
  }, [state]);

  /**
   * The sentence being spoken (falling back to its paragraph). Following the
   * sentence, not the paragraph, matters: a long paragraph is always partly
   * off screen, which used to make the page jump back to its start each time
   * a new sentence began.
   */
  const activeSentence = React.useCallback(
    () => (window.document.querySelector("[data-current-sentence]") as HTMLElement | null) ?? activeRef.current,
    [],
  );

  /** Bring the spoken sentence to about a third of the way down the visible area. */
  const scrollToActive = React.useCallback((smooth: boolean) => {
    const el = activeSentence();
    if (!el) return;
    const top = window.scrollY + el.getBoundingClientRect().top - window.innerHeight * 0.3;
    window.scrollTo({ top: Math.max(0, top), behavior: smooth ? "smooth" : "auto" });
  }, [activeSentence]);

  const backToVoice = React.useCallback(() => {
    setDetached(false);
    scrollToActive(true);
  }, [scrollToActive]);

  // Search results, bookmarks and chapter jumps ask for the sentence to be shown.
  const [revealToken, setRevealToken] = React.useState(0);
  React.useEffect(() => {
    const onReveal = () => setRevealToken((t) => t + 1);
    window.addEventListener("charmora:reveal", onReveal);
    return () => window.removeEventListener("charmora:reveal", onReveal);
  }, []);
  React.useEffect(() => {
    if (!revealToken) return;
    setDetached(false);
    // Wait a beat: a far jump re-windows the paragraphs before the target exists.
    const timer = setTimeout(() => scrollToActive(true), 80);
    return () => clearTimeout(timer);
  }, [revealToken, scrollToActive]);

  // Follow the voice, but only move when the sentence is about to leave the
  // visible area (between the header and the player), so the page stays still
  // for several sentences at a time.
  React.useEffect(() => {
    const el = activeSentence();
    if (!follow || detached || state !== "playing" || !el) return;
    const rect = el.getBoundingClientRect();
    const reservedBottom = window.innerWidth < 768 ? 200 : 120;
    if (rect.top >= 72 && rect.bottom <= window.innerHeight - reservedBottom) return;
    scrollToActive(true);
  }, [currentIndex, follow, detached, state, scrollToActive, activeSentence]);

  // Clicking a sentence reads from it: jumps while playing, starts playback otherwise.
  const readFrom = React.useCallback(
    (index: number) => (state === "playing" ? seekTo(index) : play(index)),
    [state, seekTo, play],
  );

  if (!document) return null;

  if (orderedBlocks.length === 0) {
    return (
      <div className="py-16 text-center text-muted-foreground">
        <p className="font-display text-2xl text-foreground">Nothing queued to read.</p>
        <p className="mt-2 text-sm">Pick at least one chapter in the Chapters tab.</p>
      </div>
    );
  }

  const windowEnd = Math.min(orderedBlocks.length, windowStart + WINDOW_SIZE);
  const visible = orderedBlocks.slice(windowStart, windowEnd);

  return (
    <article className="min-w-0">
      {state !== "playing" && (
        <div className="mb-8 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button size="lg" onClick={() => play()} disabled={state === "loading"} className="gap-2.5">
            {state === "loading" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            {state === "loading"
              ? "Preparing the voice"
              : currentIndex > 0
                ? "Resume listening"
                : "Start listening"}
          </Button>
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {state === "loading"
              ? modelProgress && modelProgress.progress > 0
                ? `Downloading once, ${Math.round(modelProgress.progress * 100)}%. It starts by itself.`
                : "Getting the voice ready. It starts by itself."
              : currentIndex > 0
                ? `From sentence ${(currentIndex + 1).toLocaleString()} of ${segments.length.toLocaleString()}`
                : "Or tap any sentence to start reading from it."}
          </span>
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span>{orderedBlocks.length.toLocaleString()} paragraphs · click any sentence to read from there</span>
        <div className="ml-auto flex items-center gap-3">
          <span className="flex items-center" role="group" aria-label="Text size">
            {SIZES.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSize(i)}
                aria-pressed={size === i}
                className={cn(
                  // 36px square so it's easy to hit with a thumb.
                  "grid h-9 w-9 place-items-center font-reading leading-none transition-colors",
                  i === 0 ? "text-[13px]" : i === 1 ? "text-[16px]" : "text-[19px]",
                  size === i ? "text-foreground" : "text-muted-foreground/60 hover:text-foreground",
                )}
              >
                A
              </button>
            ))}
          </span>
          <label className="flex cursor-pointer select-none items-center gap-1.5">
            <input
              type="checkbox"
              checked={follow}
              onChange={(e) => {
                setFollow(e.target.checked);
                if (e.target.checked) backToVoice();
              }}
              className="h-3.5 w-3.5 accent-[hsl(var(--primary))]"
            />
            Follow along
          </label>
        </div>
      </div>

      <div className={cn("max-w-[66ch] font-reading leading-[1.75] text-foreground/90", SIZES[size])}>
        {windowStart > 0 && (
          <p className="mb-6 font-sans text-xs text-muted-foreground">
            {windowStart.toLocaleString()} earlier paragraphs are hidden to keep the page fast.
          </p>
        )}

        {visible.map((block) => {
          const blockSegments = segmentsByBlock.get(block.id) ?? [];
          const isActive = currentSegment?.blockId === block.id;
          const text = (
            <BlockText
              block={block}
              segments={blockSegments}
              isActiveBlock={isActive}
              currentSegment={currentSegment}
              onSeek={readFrom}
              bookmarked={bookmarked}
            />
          );
          const ref = isActive ? (el: HTMLElement | null) => void (activeRef.current = el) : undefined;

          if (block.kind === "title") {
            return (
              <h2 key={block.id} ref={ref} className="mb-6 mt-2 font-display text-[1.9em] leading-[1.1] text-foreground">
                {text}
              </h2>
            );
          }
          if (block.kind === "heading" || block.kind === "subtitle") {
            return (
              <h3 key={block.id} ref={ref} className="mb-3 mt-12 font-display text-[1.4em] leading-snug text-plum dark:text-gold">
                {text}
              </h3>
            );
          }
          if (block.kind === "list") {
            return (
              <p key={block.id} ref={ref} className="mb-2 pl-5 -indent-5">
                <span className="mr-2 text-muted-foreground">–</span>
                {text}
              </p>
            );
          }
          if (block.kind === "quote") {
            return (
              <blockquote key={block.id} ref={ref} className="my-6 border-l-2 border-gold pl-5 italic">
                {text}
              </blockquote>
            );
          }
          if (block.kind === "caption") {
            return (
              <p key={block.id} ref={ref} className="mb-4 font-sans text-[0.75em] text-muted-foreground">
                {text}
              </p>
            );
          }
          return (
            <p key={block.id} ref={ref} className="mb-[0.9em]">
              {text}
            </p>
          );
        })}

        {windowEnd < orderedBlocks.length && (
          <p className="mt-6 font-sans text-xs text-muted-foreground">
            {(orderedBlocks.length - windowEnd).toLocaleString()} more paragraphs load as the reading moves on.
          </p>
        )}
      </div>

      {follow && detached && state === "playing" && (
        <button
          type="button"
          onClick={backToVoice}
          className="fixed bottom-[calc(10.5rem+env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 rounded-full bg-plum px-4 py-2 text-[13px] text-plum-foreground shadow-md md:bottom-28"
        >
          Back to the voice
        </button>
      )}
    </article>
  );
}

function BlockText({
  block,
  segments,
  isActiveBlock,
  currentSegment,
  onSeek,
  bookmarked,
}: {
  block: DocumentBlock;
  segments: SpeechSegment[];
  isActiveBlock: boolean;
  currentSegment: SpeechSegment | undefined;
  onSeek: (index: number) => void;
  bookmarked: Set<string>;
}) {
  if (segments.length === 0) return <>{block.text}</>;

  const ordered = [...segments].sort((a, b) => a.offset - b.offset);
  return (
    <>
      {ordered.map((segment, i) => {
        const prev = ordered[i - 1];
        const gapBefore = prev ? segment.offset - (prev.offset + prev.text.length) : 0;
        const isCurrent = isActiveBlock && currentSegment?.id === segment.id;
        return (
          <React.Fragment key={segment.id}>
            {gapBefore > 0 && " "}
            <span
              role="button"
              tabIndex={0}
              data-current-sentence={isCurrent ? "" : undefined}
              onClick={() => onSeek(segment.index)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSeek(segment.index);
                }
              }}
              className={cn(
                "cursor-pointer rounded-[2px] transition-colors duration-150 focus-visible:outline focus-visible:outline-1 focus-visible:outline-ring",
                isCurrent ? "reading-mark text-foreground" : "hover:bg-accent",
                bookmarked.has(`${segment.blockId}:${segment.offset}`) &&
                  "underline decoration-gold decoration-2 underline-offset-[5px]",
              )}
              title={bookmarked.has(`${segment.blockId}:${segment.offset}`) ? "Bookmarked" : undefined}
            >
              {segment.text}
            </span>
          </React.Fragment>
        );
      })}
    </>
  );
}
