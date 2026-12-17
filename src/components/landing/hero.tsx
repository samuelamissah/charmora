"use client";

import Link from "next/link";
import { ArrowRight, Lock, Pause, SkipBack, SkipForward } from "lucide-react";

import { Button } from "@/components/ui/button";

const FORMATS = ["PDF", "DOCX", "EPUB", "PPTX", "TXT", "MD", "HTML", "DOC", "RTF"];
const WAVE_BARS = Array.from({ length: 64 }, (_, i) => {
  const first = Math.sin(i * 1.7) * 0.5 + 0.5;
  const second = Math.sin(i * 0.6 + 2) * 0.5 + 0.5;
  return 18 + Math.round((first * 0.6 + second * 0.4) * 74);
});

export function Hero() {
  return (
    <section className="border-b border-border pt-32 pb-20 sm:pt-40 sm:pb-28">
      <div className="container">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="animate-fade-in">
            <p className="mb-5 text-sm font-medium text-primary">
              A quieter way to listen to what you read
            </p>
            <h1 className="font-display text-[2.75rem] font-semibold leading-[1.04] tracking-tight sm:text-6xl lg:text-[4.25rem]">
              Your documents,
              <br />
              read out loud.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              Drop in a PDF, EPUB, Word document, slide deck or scan. Chamora turns it into audio
              right in your browser. Your files stay on your device.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="group">
                <Link href="/app/workspace">
                  Try it with a document
                  <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/app/voices">Listen to the voices</Link>
              </Button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted-foreground">
              <span className="flex items-center gap-2">
                <Lock className="h-4 w-4" />
                Files stay on this device
              </span>
              <span>No account needed</span>
              <span>50+ voices in 9 languages</span>
            </div>
          </div>

          <div className="animate-scale-in">
            <div className="mx-auto max-w-md overflow-hidden rounded-lg border border-border bg-card">
              <div className="flex items-center gap-3 border-b border-border px-5 py-4">
                <div className="grid h-11 w-11 place-items-center rounded-md border border-border bg-secondary font-mono text-xs font-semibold">
                  EPUB
                </div>
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-semibold">
                    The Design of Everyday Things
                  </p>
                  <p className="text-xs text-muted-foreground">Chapter 3 · 12 min left</p>
                </div>
                <span className="ml-auto shrink-0 text-xs text-primary">Playing</span>
              </div>

              <div className="flex h-28 items-center gap-[3px] px-5">
                {WAVE_BARS.map((height, i) => (
                  <span
                    key={i}
                    className="w-full rounded-sm"
                    style={{
                      height: `${height}%`,
                      background: i < 34 ? "hsl(var(--primary))" : "hsl(var(--border))",
                    }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1 px-5 text-xs text-muted-foreground">
                <span className="font-mono">04:12</span>
                <div className="mx-3 h-1 flex-1 overflow-hidden rounded-full bg-secondary">
                  <div className="h-full w-[46%] rounded-full bg-primary" />
                </div>
                <span className="font-mono">09:07</span>
              </div>

              <div className="flex items-center justify-center gap-5 px-5 pb-5 pt-4">
                <SkipBack className="h-5 w-5 text-muted-foreground" />
                <button
                  className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-foreground"
                  aria-label="Pause audio"
                >
                  <Pause className="h-4 w-4" />
                </button>
                <SkipForward className="h-5 w-5 text-muted-foreground" />
              </div>

              <div className="border-t border-border bg-secondary/60 px-5 py-3.5">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Good design is actually a lot harder to notice than poor design,
                  </span>{" "}
                  in part because good designs fit our needs so well that the design is invisible.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-wrap items-center justify-center gap-2">
          <span className="mr-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Works with
          </span>
          {FORMATS.map((format) => (
            <span
              key={format}
              className="rounded border border-border bg-card px-2.5 py-1 font-mono text-xs text-muted-foreground"
            >
              {format}
            </span>
          ))}
          <span className="px-2.5 py-1 text-xs text-muted-foreground">Scanned PDFs too</span>
        </div>
      </div>
    </section>
  );
}
