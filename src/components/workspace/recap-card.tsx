"use client";

/**
 * "Previously…": when you come back to a book part-way through, offer a short
 * recap of what you heard last, written by the clean-up/summary model, and read
 * it aloud if you like.
 */
import * as React from "react";
import { Loader2, Play, Square, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useNarrationActions, useNarrationStatus } from "@/hooks/use-narration";
import { getAiStatus, recapText } from "@/lib/ai/client";
import { useAppStore } from "@/lib/store/app-store";

/** Only offer a recap after this many sentences; earlier there's nothing to recap. */
const MIN_SENTENCES = 15;
const dismissed = new Set<string>();

export function RecapCard() {
  const document = useAppStore((s) => s.document);
  const segments = useAppStore((s) => s.segments);
  const { state } = useNarrationStatus();
  const { controller, play } = useNarrationActions();
  const [aiEnabled, setAiEnabled] = React.useState(false);
  const [recap, setRecap] = React.useState<{ index: number; text: string } | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [speaking, setSpeaking] = React.useState<"loading" | "playing" | null>(null);
  const [hidden, setHidden] = React.useState(false);
  const stopRef = React.useRef<(() => void) | null>(null);

  // The place the listener came back to (captured once per document).
  const [startIndex, setStartIndex] = React.useState<number | null>(null);
  const docId = document?.id;
  React.useEffect(() => {
    // Read the saved place before playback moves it (this runs before the player's own effects).
    setStartIndex(docId ? (useAppStore.getState().readingProgress[docId]?.segmentIndex ?? 0) : null);
    setRecap(null);
    setHidden(docId ? dismissed.has(docId) : false);
  }, [docId]);

  React.useEffect(() => {
    void getAiStatus().then((s) => setAiEnabled(s.enabled));
  }, []);

  // Once listening starts again the card has done its job.
  React.useEffect(() => {
    if (state === "playing" && !recap && docId) {
      dismissed.add(docId);
      setHidden(true);
    }
  }, [state, recap, docId]);

  React.useEffect(() => () => stopRef.current?.(), []);

  if (!document || hidden || startIndex === null || startIndex < MIN_SENTENCES) return null;

  const chapter = document.chapters.find((c) => c.id === segments[startIndex]?.chapterId);
  const percent = Math.round((startIndex / Math.max(1, segments.length)) * 100);
  const title = document.metadata.title || document.name;

  const dismiss = () => {
    stopRef.current?.();
    dismissed.add(document.id);
    setHidden(true);
  };

  const makeRecap = async () => {
    setLoading(true);
    try {
      // The last few thousand characters heard, ending at the sentence they stopped on.
      const parts: string[] = [];
      let size = 0;
      for (let i = startIndex; i >= 0 && size < 9_000; i -= 1) {
        parts.unshift(segments[i].text);
        size += segments[i].text.length + 1;
      }
      const text = await recapText(parts.join(" "), title);
      setRecap({ index: startIndex, text });
    } catch (error) {
      toast.error("Couldn't write a recap", { description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  };

  const listen = async () => {
    if (!recap) return;
    if (speaking) {
      stopRef.current?.();
      return;
    }
    setSpeaking("loading");
    try {
      const audio = await controller.synthesizeText(`Previously. ${recap.text}`);
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      const buffer = ctx.createBuffer(1, audio.samples.length, audio.sampleRate);
      buffer.getChannelData(0).set(audio.samples);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      const stop = () => {
        try {
          source.stop();
        } catch {
          /* already stopped */
        }
        void ctx.close();
        setSpeaking(null);
        stopRef.current = null;
      };
      source.onended = stop;
      stopRef.current = stop;
      await ctx.resume();
      source.start();
      setSpeaking("playing");
    } catch (error) {
      setSpeaking(null);
      toast.error("Couldn't read the recap aloud", { description: (error as Error).message });
    }
  };

  return (
    <section
      aria-label="Where you left off"
      className="relative mb-8 animate-rise rounded-lg border border-border bg-card px-5 py-5 sm:px-7 sm:py-6"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="kicker text-plum dark:text-gold">Previously</p>
      {recap ? (
        <p className="mt-3 max-w-[60ch] font-reading text-[17px] italic leading-[1.7] text-foreground/90">{recap.text}</p>
      ) : (
        <p className="mt-2 max-w-[56ch] pr-8 text-[15px] leading-relaxed text-muted-foreground">
          Welcome back. You stopped {percent}% of the way through
          {chapter && document.chapters.length > 1 ? (
            <>
              , in <span className="text-foreground">{chapter.title}</span>
            </>
          ) : null}
          .
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        {recap ? (
          <>
            <Button size="sm" variant="outline" onClick={() => void listen()} className="gap-2">
              {speaking === "loading" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : speaking === "playing" ? (
                <Square className="h-3 w-3 fill-current" />
              ) : (
                <Play className="h-3 w-3 fill-current" />
              )}
              {speaking === "playing" ? "Stop" : "Hear the recap"}
            </Button>
            <button
              type="button"
              className="link text-sm"
              onClick={() => {
                stopRef.current?.();
                dismiss();
                play();
              }}
            >
              Carry on listening
            </button>
          </>
        ) : aiEnabled ? (
          <Button size="sm" variant="outline" onClick={() => void makeRecap()} loading={loading}>
            {loading ? "Writing a recap" : "Remind me what happened"}
          </Button>
        ) : null}
      </div>
      {recap && (
        <p className="mt-3 text-[11px] text-muted-foreground">Written from the last few pages you heard, using Groq.</p>
      )}
    </section>
  );
}
