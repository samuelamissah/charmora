"use client";

import { VoicePicker } from "@/components/workspace/voice-picker";
import { KOKORO_LANGUAGES, KOKORO_VOICE_OPTIONS } from "@/lib/tts/voices";

export default function VoicesPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="max-w-md">
        <h1 className="font-display text-[clamp(2.1rem,6vw,2.6rem)] leading-[1.05] text-plum dark:text-foreground tracking-[-0.01em]">Voices</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          {KOKORO_VOICE_OPTIONS.length} neural voices across {KOKORO_LANGUAGES.length} languages, from the open-source
          Kokoro model. Press Listen next to any name to hear it, and tap the name to make it your reading voice.
        </p>

        <h2 className="kicker mb-2 mt-10">Languages</h2>
        <p className="text-sm leading-relaxed">{KOKORO_LANGUAGES.map((l) => l.label).join(", ")}.</p>

        <h2 className="kicker mb-2 mt-10">A few notes</h2>
        <ul className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <li>
            The voices marked <span className="text-primary">recommended</span> sound the most natural. Start with
            one of those.
          </li>
          <li>Pick a voice that matches the document&apos;s language. An English voice reading French sounds odd.</li>
          <li>
            The first preview downloads the model (about 80 MB). After that, voices work offline.
          </li>
          <li>
            <span className="text-foreground">System</span> voices come with your operating system. They start
            instantly but sound flatter, and they can&apos;t be exported.
          </li>
        </ul>
      </div>

      <div className="min-w-0">
        <VoicePicker />
      </div>
    </div>
  );
}
