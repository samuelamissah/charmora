"use client";

import * as React from "react";
import { Globe2, Mic2, Sparkles, Users } from "lucide-react";

import { VoicePicker } from "@/components/workspace/voice-picker";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { KOKORO_LANGUAGES, KOKORO_VOICE_OPTIONS } from "@/lib/tts/voices";

export default function VoicesPage() {
  const female = KOKORO_VOICE_OPTIONS.filter((v) => v.gender === "female").length;
  const male = KOKORO_VOICE_OPTIONS.filter((v) => v.gender === "male").length;

  const stats = [
    { label: "Neural voices", value: KOKORO_VOICE_OPTIONS.length, icon: Mic2 },
    { label: "Languages", value: KOKORO_LANGUAGES.length, icon: Globe2 },
    { label: "Female", value: female, icon: Users },
    { label: "Male", value: male, icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl border border-border/70 bg-card p-7 sm:p-9">
        <div className="pointer-events-none absolute inset-0 aurora opacity-60" />
        <div className="relative z-10 max-w-2xl">
          <Badge variant="outline" className="mb-3 border-primary/30 bg-primary/5 text-primary">
            <Sparkles className="h-3 w-3" /> Voice library
          </Badge>
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Choose the perfect voice
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Kokoro-82M ships a rich set of British, American, Spanish, French, Hindi, Italian,
            Portuguese, Japanese and Mandarin voices. Preview any of them instantly — the model is
            downloaded once and then runs entirely offline on your device.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="flex items-center gap-4 p-5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-2xl font-extrabold tracking-tight">{value}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <VoicePicker />

        <Card className="h-fit">
          <CardContent className="space-y-4 p-5">
            <p className="font-display text-sm font-semibold">Languages available</p>
            <div className="flex flex-wrap gap-2">
              {KOKORO_LANGUAGES.map((l) => (
                <Badge key={l.lang} variant="secondary" className="font-normal">
                  {l.label}
                </Badge>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Need an instant fallback with zero download? Switch the engine toggle to{" "}
              <span className="font-medium text-foreground">System</span> to use the voices already
              installed on your operating system.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
