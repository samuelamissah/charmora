"use client";

import * as React from "react";
import { Headphones, Highlighter, Type } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useNarrationActions, useNarrationStatus } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { cn } from "@/lib/utils";
import type { DocumentBlock, SpeechSegment } from "@/lib/types";

const WINDOW_SIZE = 140;

export function ReaderPanel() {
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const { currentSegment, currentIndex, state } = useNarrationStatus();
  const { seekTo, play } = useNarrationActions();
  const [autoScroll, setAutoScroll] = React.useState(true);
  const [fontSize, setFontSize] = React.useState<"sm" | "base" | "lg">("base");
  const activeRef = React.useRef<HTMLElement | null>(null);
  const viewportRef = React.useRef<HTMLDivElement>(null);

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

  // Ordered, de-duplicated block list derived from the active segments.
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

  // Sliding window keeps the DOM small for very long books.
  const [windowStart, setWindowStart] = React.useState(0);
  React.useEffect(() => {
    setWindowStart((prev) => {
      const half = Math.floor(WINDOW_SIZE / 2);
      if (activeBlockIndex < prev + 8 || activeBlockIndex > prev + WINDOW_SIZE - 8) {
        return Math.max(0, Math.min(activeBlockIndex - half, Math.max(0, orderedBlocks.length - WINDOW_SIZE)));
      }
      return Math.min(prev, Math.max(0, orderedBlocks.length - WINDOW_SIZE));
    });
  }, [activeBlockIndex, orderedBlocks.length]);

  React.useEffect(() => {
    if (autoScroll && activeRef.current) {
      activeRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [currentIndex, autoScroll]);

  if (!document) return null;

  const windowEnd = Math.min(orderedBlocks.length, windowStart + WINDOW_SIZE);
  const visible = orderedBlocks.slice(windowStart, windowEnd);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-3">
        <span className="flex items-center gap-2 font-display text-sm font-semibold">
          <Highlighter className="h-4 w-4 text-primary" />
          Reading view
        </span>
        <Badge variant="secondary" className="font-normal">
          {orderedBlocks.length.toLocaleString()} paragraphs
        </Badge>
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setFontSize((s) => (s === "sm" ? "base" : s === "base" ? "lg" : "sm"))}
            title="Text size"
          >
            <Type className="h-4 w-4" />
          </Button>
          <Button
            variant={autoScroll ? "secondary" : "ghost"}
            size="sm"
            className="h-8 text-xs"
            onClick={() => setAutoScroll((v) => !v)}
          >
            Follow along
          </Button>
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1" viewportRef={viewportRef}>
        <div
          className={cn(
            "mx-auto max-w-3xl px-5 py-6 leading-relaxed sm:px-8",
            fontSize === "sm" && "text-[13.5px]",
            fontSize === "base" && "text-[15px]",
            fontSize === "lg" && "text-[17px]",
          )}
        >
          {windowStart > 0 && (
            <p className="mb-4 text-center text-xs text-muted-foreground">
              … {windowStart.toLocaleString()} earlier paragraphs hidden for performance …
            </p>
          )}

          {visible.map((block, i) => {
            const blockSegments = segmentsByBlock.get(block.id) ?? [];
            const isActive = currentSegment?.blockId === block.id;
            const globalIndex = windowStart + i;
            return (
              <div
                key={block.id}
                ref={isActive ? (el) => void (activeRef.current = el) : undefined}
                className={cn(
                  "group relative -mx-3 mb-3 rounded-xl px-3 py-2.5 transition-colors",
                  isActive && "bg-primary/[0.06]",
                )}
              >
                {block.kind === "heading" || block.kind === "title" ? (
                  <h3
                    className={cn(
                      "font-display font-bold tracking-tight",
                      block.kind === "title" ? "text-xl" : "mt-2 text-lg",
                    )}
                  >
                    <BlockText
                      block={block}
                      segments={blockSegments}
                      isActiveBlock={isActive}
                      currentSegment={currentSegment}
                      onSeek={seekTo}
                    />
                  </h3>
                ) : block.kind === "list" ? (
                  <p className="pl-4 text-muted-foreground [text-indent:-1rem]">
                    •{" "}
                    <BlockText
                      block={block}
                      segments={blockSegments}
                      isActiveBlock={isActive}
                      currentSegment={currentSegment}
                      onSeek={seekTo}
                    />
                  </p>
                ) : block.kind === "quote" ? (
                  <blockquote className="border-l-2 border-primary/40 pl-4 italic text-muted-foreground">
                    <BlockText
                      block={block}
                      segments={blockSegments}
                      isActiveBlock={isActive}
                      currentSegment={currentSegment}
                      onSeek={seekTo}
                    />
                  </blockquote>
                ) : (
                  <p className="text-foreground/90">
                    <BlockText
                      block={block}
                      segments={blockSegments}
                      isActiveBlock={isActive}
                      currentSegment={currentSegment}
                      onSeek={seekTo}
                    />
                  </p>
                )}

                {isActive && (
                  <span className="absolute -left-1 top-3 hidden h-6 w-1 rounded-full bg-primary group-hover:block sm:block" />
                )}
                <span className="sr-only">Paragraph {globalIndex + 1}</span>
              </div>
            );
          })}

          {windowEnd < orderedBlocks.length && (
            <p className="mt-4 text-center text-xs text-muted-foreground">
              … {orderedBlocks.length - windowEnd} more paragraphs below …
            </p>
          )}
        </div>
      </ScrollArea>

      <div className="flex items-center gap-3 border-t border-border/60 px-4 py-3 text-xs text-muted-foreground">
        <Headphones className="h-3.5 w-3.5" />
        {state === "idle" ? (
          <span>Press play to start listening. Sentences highlight as they are read.</span>
        ) : (
          <span className="truncate">
            Now reading: <span className="text-foreground">{currentSegment?.text.slice(0, 80)}…</span>
          </span>
        )}
        {state !== "playing" && (
          <Button size="sm" variant="ghost" className="ml-auto h-7 text-xs" onClick={() => play()}>
            Resume
          </Button>
        )}
      </div>
    </div>
  );
}

function BlockText({
  block,
  segments,
  isActiveBlock,
  currentSegment,
  onSeek,
}: {
  block: DocumentBlock;
  segments: SpeechSegment[];
  isActiveBlock: boolean;
  currentSegment: SpeechSegment | undefined;
  onSeek: (index: number) => void;
}) {
  if (segments.length === 0) return <>{block.text}</>;

  // Rebuild the block from its sentences so each is individually clickable.
  const ordered = [...segments].sort((a, b) => a.offset - b.offset);
  return (
    <>
      {ordered.map((segment, i) => {
        const gapBefore = i === 0 ? 0 : segment.offset - (ordered[i - 1].offset + ordered[i - 1].text.length);
        const isCurrent = isActiveBlock && currentSegment?.id === segment.id;
        return (
          <React.Fragment key={segment.id}>
            {gapBefore > 0 && " "}
            <span
              role="button"
              tabIndex={0}
              onClick={() => onSeek(segment.index)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSeek(segment.index);
              }}
              className={cn(
                "cursor-pointer rounded transition-colors duration-150",
                isCurrent
                  ? "bg-primary/20 text-foreground box-decoration-clone"
                  : "hover:bg-accent",
              )}
            >
              {segment.text}
            </span>
          </React.Fragment>
        );
      })}
    </>
  );
}
