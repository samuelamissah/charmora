"use client";

/**
 * Bedtime mode: while a sleep timer runs, the screen goes almost black after a
 * few quiet seconds, with only a faint countdown. A tap brings the app back;
 * it dims again when left alone. Browsers can't change the real brightness,
 * so this is as dark as a web page gets.
 */
import * as React from "react";
import { createPortal } from "react-dom";

import { SLEEP_ENDED_EVENT, useNarrationStatus } from "@/hooks/use-narration";
import { useAppStore } from "@/lib/store/app-store";
import { formatDuration } from "@/lib/utils";

const DIM_AFTER_MS = 8000;

export function BedtimeOverlay() {
  const { sleep, state } = useNarrationStatus();
  const bedtime = useAppStore((s) => s.prefs.bedtime);
  const [dimmed, setDimmed] = React.useState(false);
  const [goodnight, setGoodnight] = React.useState(false);
  const [now, setNow] = React.useState(() => Date.now());
  const active = bedtime && Boolean(sleep) && state === "playing";

  // Dim after a few seconds without a touch, and again after each wake-up.
  React.useEffect(() => {
    if (!active) {
      setDimmed(false);
      return;
    }
    let timer = setTimeout(() => setDimmed(true), DIM_AFTER_MS);
    const wake = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setDimmed(true), DIM_AFTER_MS);
    };
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [active]);

  // When the timer ends with the screen dimmed, stay dark rather than flash the app back.
  React.useEffect(() => {
    const onEnded = () => {
      if (useAppStore.getState().prefs.bedtime) setGoodnight(true);
    };
    window.addEventListener(SLEEP_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SLEEP_ENDED_EVENT, onEnded);
  }, []);

  React.useEffect(() => {
    if (!dimmed || sleep?.kind !== "time") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [dimmed, sleep]);

  const show = (active && dimmed) || goodnight;
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted || !show) return null;

  const left = sleep?.kind === "time" ? Math.max(0, Math.round((sleep.endsAt - now) / 1000)) : null;

  return createPortal(
    <button
      type="button"
      aria-label="Wake the screen"
      onClick={() => {
        setDimmed(false);
        setGoodnight(false);
      }}
      className="fixed inset-0 z-[80] flex animate-in fade-in cursor-default flex-col items-center justify-center bg-black duration-1000"
    >
      <span className="font-display text-[28px] text-[#4a3742]">{goodnight ? "Goodnight." : "Sleep well."}</span>
      <span className="mt-3 font-mono text-xs tabular-nums text-[#3a2c34]">
        {goodnight ? "Tap to wake" : left !== null ? `Stops in ${formatDuration(left)}` : "Stops at the end of the chapter"}
      </span>
    </button>,
    window.document.body,
  );
}
