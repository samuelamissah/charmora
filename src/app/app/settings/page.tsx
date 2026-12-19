"use client";

import { PlaybackSettings } from "@/components/workspace/playback-settings";
import { VoicePicker } from "@/components/workspace/voice-picker";
import { useMounted } from "@/hooks/use-mounted";
import { ListeningPrefs } from "@/components/workspace/listening-prefs";

export default function SettingsPage() {
  const mounted = useMounted();

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-[clamp(2.1rem,6vw,2.6rem)] leading-[1.05] tracking-[-0.01em] text-plum dark:text-foreground">
        Settings
      </h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted-foreground">Saved in this browser.</p>

      <section className="mt-10 border-t border-border pt-8" aria-labelledby="voice-heading">
        <p className="kicker">Voice</p>
        <h2 id="voice-heading" className="mt-2 font-display text-2xl">
          Who reads to you
        </h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          Neural sounds best and runs entirely on your device once downloaded; it works offline and has no limits.
          System starts instantly. Cloud starts fast on any phone but has a small daily allowance, so it suits short
          texts.
        </p>
        <div className="mt-6">{mounted && <VoicePicker />}</div>
      </section>

      <section className="mt-12 border-t border-border pt-8" aria-labelledby="playback-heading">
        <p className="kicker">Listening</p>
        <h2 id="playback-heading" className="mt-2 font-display text-2xl">
          Playback
        </h2>
        <div className="mt-6 max-w-xl">{mounted && <PlaybackSettings />}</div>
      </section>

      <section className="mt-12 border-t border-border pt-8" aria-labelledby="mood-heading">
        <p className="kicker">Atmosphere</p>
        <h2 id="mood-heading" className="mt-2 font-display text-2xl">
          Sound and sleep
        </h2>
        <div className="mt-6 max-w-xl">{mounted && <ListeningPrefs />}</div>
      </section>
    </div>
  );
}
