"use client";

/**
 * Full-screen "Now Playing", in the spirit of a music app: a large cover and
 * transport on one side, and the text scrolling past like lyrics on the other,
 * with the spoken sentence lit. Any line can be clicked to jump there.
 */
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AlignLeft, ChevronDown, Image as ImageIcon } from "lucide-react";

import { DocumentCover } from "@/components/document-cover";
import { useNarration } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { voiceLabel } from "@/lib/tts/voices";
import { cn } from "@/lib/utils";
import {
  AmbientMenu,
  BookmarkButton,
  ChapterButton,
  PlayButton,
  SeekBar,
  ShareLineButton,
  SkipSecondsButton,
  SleepTimerMenu,
  useCycleSpeed,
} from "./player-controls";

/** How many sentences around the current one are rendered as "lyrics". */
const LINES_BEFORE = 40;
const LINES_WINDOW = 120;

export function NowPlaying({
  open,
  onOpenChange,
  onShare,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onShare: () => void;
}) {
  const { state, currentIndex } = useNarration();
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const settings = useAppStore((s) => s.settings);
  const cycleSpeed = useCycleSpeed();
  // Phones show one side at a time. Text first: this is a reading app.
  const [mobileView, setMobileViewState] = React.useState<"cover" | "text">("text");
  React.useEffect(() => {
    if (localStorage.getItem("charmora:np-view") === "cover") setMobileViewState("cover");
  }, []);
  const setMobileView = (view: "cover" | "text") => {
    setMobileViewState(view);
    localStorage.setItem("charmora:np-view", view);
  };
  const contentRef = React.useRef<HTMLDivElement>(null);

  // Swipe down on the top part of the sheet to close it (phones).
  const drag = React.useRef<{ startY: number; dy: number } | null>(null);
  const [dragY, setDragY] = React.useState(0);
  const onTouchStart = (e: React.TouchEvent) => {
    drag.current = { startY: e.touches[0].clientY, dy: 0 };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!drag.current) return;
    const dy = Math.max(0, e.touches[0].clientY - drag.current.startY);
    drag.current.dy = dy;
    setDragY(dy);
  };
  const onTouchEnd = () => {
    if (drag.current && drag.current.dy > 110) onOpenChange(false);
    drag.current = null;
    setDragY(0);
  };

  if (!document) return null;

  const title = document.metadata.title || document.name.replace(/\.[^.]+$/, "");
  const chapterId = segments[currentIndex]?.chapterId;
  const chapterIndex = document.chapters.findIndex((c) => c.id === chapterId);
  const chapter = chapterIndex >= 0 ? document.chapters[chapterIndex] : undefined;
  const total = segments.length;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          ref={contentRef}
          aria-describedby={undefined}
          // Focus the sheet itself, not the close button, so Space still plays/pauses.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            contentRef.current?.focus();
          }}
          style={dragY ? { transform: `translateY(${dragY}px)`, transition: "none" } : undefined}
          className={cn(
            "fixed inset-0 z-50 flex flex-col bg-plum text-plum-foreground outline-none",
            "data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=open]:duration-500",
            "data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=closed]:duration-300",
            "motion-reduce:!animate-none",
          )}
        >
          <DialogPrimitive.Title className="sr-only">Now playing: {title}</DialogPrimitive.Title>

          {/* Top bar */}
          <div
            className="relative flex items-center gap-3 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-8 sm:pt-5"
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
          >
            <span className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-white/20 sm:hidden" />
            <DialogPrimitive.Close
              aria-label="Close now playing"
              className="grid h-10 w-10 place-items-center rounded-full text-plum-muted transition-colors hover:bg-white/10 hover:text-plum-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70"
            >
              <ChevronDown className="h-6 w-6" />
            </DialogPrimitive.Close>
            <div className="min-w-0 flex-1 text-center">
              <p className="kicker text-plum-muted">Now playing</p>
              <p className="truncate text-sm">{title}</p>
            </div>
            {/* Balances the close button so the title stays centred. */}
            <span className="h-10 w-10" aria-hidden />
          </div>

          {/* Phones: switch between the text and the cover. */}
          <div className="flex justify-center pb-2 lg:hidden" role="tablist" aria-label="View">
            <div className="flex rounded-full border border-white/15 p-0.5 text-[13px]">
              {(
                [
                  ["text", "Text", AlignLeft],
                  ["cover", "Cover", ImageIcon],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={mobileView === value}
                  onClick={() => setMobileView(value)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-4 py-1.5 transition-colors",
                    mobileView === value ? "bg-gold text-gold-foreground" : "text-plum-muted hover:text-plum-foreground",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mx-auto grid min-h-0 w-full max-w-[1280px] flex-1 gap-10 px-6 pb-8 sm:px-10 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-20 pb-[calc(env(safe-area-inset-bottom)+2rem)] lg:pb-12 lg:pt-6">
            {/* Cover + controls */}
            <div
              className={cn(
                "no-scrollbar flex min-h-0 flex-col justify-center overflow-y-auto",
                mobileView === "text" && "max-lg:hidden",
              )}
            >
              <div
                // Phones held sideways have no room for the cover; the controls matter more.
                className="flex shrink-0 justify-center lg:justify-start [@media(max-height:480px)]:hidden"
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
              >
                <DocumentCover
                  title={title}
                  format={document.format}
                image={document.metadata.cover}
                  author={document.metadata.author}
                  size="xl"
                  className={cn(
                    "transition-transform duration-700 ease-out",
                    state === "playing" ? "scale-100" : "scale-[0.94]",
                  )}
                />
              </div>

              <div className="mt-8 flex items-end justify-between gap-4 [@media(max-height:480px)]:mt-0">
                <div className="min-w-0">
                  <p className="flex items-center gap-2.5 font-display text-[clamp(1.35rem,5vw,1.75rem)] leading-tight">
                    <span className="truncate">{chapter?.title ?? title}</span>
                  </p>
                  <p className="mt-1 truncate text-sm text-plum-muted">
                    {chapter && document.chapters.length > 1
                      ? `Chapter ${chapterIndex + 1} of ${document.chapters.length} · `
                      : ""}
                    {voiceLabel(settings.voiceId)}
                  </p>
                </div>
              </div>

              <SeekBar size="lg" className="mt-6" />

              <div className="mt-4 flex items-center justify-center gap-1 min-[380px]:gap-2 sm:gap-5">
                <ChapterButton direction="previous" size="lg" />
                <SkipSecondsButton direction="back" size="lg" />
                <PlayButton size="lg" />
                <SkipSecondsButton direction="forward" size="lg" />
                <ChapterButton direction="next" size="lg" />
              </div>

              <div className="mt-5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={cycleSpeed}
                  aria-label={`Reading speed ${settings.speed}x. Click to change.`}
                  className="h-9 min-w-[3.5rem] rounded-full border border-white/20 px-2.5 font-mono text-xs tabular-nums transition-colors hover:border-gold hover:text-gold"
                >
                  {Number(settings.speed.toFixed(2))}×
                </button>
                <div className="flex items-center gap-1">
                  <ShareLineButton onClick={onShare} />
                  <BookmarkButton />
                  <AmbientMenu />
                  <SleepTimerMenu />
                </div>
              </div>

              <p className="mt-6 hidden text-center text-xs text-plum-muted lg:block">
                Space play/pause · J L 15 seconds · ← → sentence · Shift ← → chapter · Esc close
              </p>
            </div>

            {/* Text as lyrics */}
            <div className={cn("flex min-h-0 flex-col", mobileView === "cover" && "max-lg:hidden")}>
              <div className="min-h-0 flex-1">
                <Lyrics key={mobileView} />
              </div>
              {/* Phones, text view: the controls stay in reach under the text. */}
              <div className="shrink-0 pt-3 lg:hidden">
                <SeekBar size="md" />
                <div className="mt-2 flex items-center justify-center gap-1 min-[380px]:gap-3">
                  <ChapterButton direction="previous" />
                  <SkipSecondsButton direction="back" />
                  <PlayButton size="lg" />
                  <SkipSecondsButton direction="forward" />
                  <ChapterButton direction="next" />
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={cycleSpeed}
                    aria-label={`Reading speed ${settings.speed}x. Click to change.`}
                    className="h-9 min-w-[3.25rem] rounded-full border border-white/20 px-2 font-mono text-xs tabular-nums"
                  >
                    {Number(settings.speed.toFixed(2))}×
                  </button>
                  <div className="flex items-center gap-0.5">
                    <ShareLineButton onClick={onShare} />
                    <BookmarkButton />
                    <AmbientMenu />
                    <SleepTimerMenu />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Lyrics() {
  const { currentIndex, state, seekTo, play } = useNarration();
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const currentRef = React.useRef<HTMLButtonElement | null>(null);
  const manualUntil = React.useRef(0);

  // Only re-window when the reader nears an edge, so lines don't jump around.
  const [start, setStart] = React.useState(() => Math.max(0, currentIndex - LINES_BEFORE));
  React.useEffect(() => {
    setStart((prev) => {
      if (currentIndex >= prev + 10 && currentIndex < prev + LINES_WINDOW - 30) return prev;
      return Math.max(0, currentIndex - LINES_BEFORE);
    });
  }, [currentIndex]);

  const chapterTitles = React.useMemo(
    () => new Map(document?.chapters.map((c) => [c.id, c.title]) ?? []),
    [document],
  );

  // Glide the spoken line to just above the middle, unless the user is scrolling.
  React.useLayoutEffect(() => {
    const box = scrollRef.current;
    const line = currentRef.current;
    if (!box || !line || performance.now() < manualUntil.current) return;
    const top = line.offsetTop - box.clientHeight * 0.32;
    box.scrollTo({ top, behavior: box.scrollTop === 0 ? "auto" : "smooth" });
  }, [currentIndex, start]);

  const lines = segments.slice(start, start + LINES_WINDOW);

  return (
    <div
      ref={scrollRef}
      onWheel={() => (manualUntil.current = performance.now() + 4000)}
      onTouchMove={() => (manualUntil.current = performance.now() + 4000)}
      className="relative h-full overflow-y-auto overscroll-contain no-scrollbar [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_80%,transparent)]"
    >
      <div className="py-[30vh]">
        {lines.map((segment, i) => {
          const prev = lines[i - 1] ?? segments[start - 1];
          const newChapter = !prev || prev.chapterId !== segment.chapterId;
          const newParagraph = prev && prev.blockId !== segment.blockId;
          const isCurrent = segment.index === currentIndex;
          const isPast = segment.index < currentIndex;
          return (
            <React.Fragment key={segment.id}>
              {newChapter && (
                <p className={cn("kicker text-gold", i === 0 ? "mb-4" : "mb-4 mt-14")}>
                  {chapterTitles.get(segment.chapterId)}
                </p>
              )}
              <button
                ref={isCurrent ? (el) => void (currentRef.current = el) : undefined}
                type="button"
                onClick={() => {
                  manualUntil.current = 0;
                  if (state === "playing") seekTo(segment.index);
                  else play(segment.index);
                }}
                aria-current={isCurrent ? "true" : undefined}
                className={cn(
                  "block w-full rounded-md py-1.5 text-left font-reading text-[clamp(19px,4.6vw,28px)] leading-[1.4] transition-[color,opacity] duration-500 hover:text-plum-foreground",
                  newParagraph && !newChapter && "mt-6",
                  isCurrent
                    ? "text-plum-foreground"
                    : isPast
                      ? "text-plum-foreground/30"
                      : "text-plum-foreground/50",
                )}
              >
                {segment.text}
              </button>
            </React.Fragment>
          );
        })}
        {start + LINES_WINDOW < segments.length && (
          <p className="mt-10 text-sm text-plum-muted">
            {(segments.length - start - LINES_WINDOW).toLocaleString()} more sentences follow.
          </p>
        )}
      </div>
    </div>
  );
}
