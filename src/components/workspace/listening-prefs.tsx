"use client";

import * as React from "react";
import { Play, Square } from "lucide-react";

import { Slider } from "@/components/ui/slider";
import { useNarrationStatus } from "@/hooks/use-narration";
import { AMBIENT_SOUNDS, getAmbientPlayer } from "@/lib/ambient";
import { useAppStore } from "@/lib/store/app-store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

/** Background sound and bedtime settings (Settings page). */
export function ListeningPrefs() {
  const prefs = useAppStore((s) => s.prefs);
  const setPrefs = useAppStore((s) => s.setPrefs);
  const { state } = useNarrationStatus();
  const [previewing, setPreviewing] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const narrating = state === "playing" || state === "loading";

  // Stop a preview when leaving the page, unless the voice is playing anyway.
  React.useEffect(
    () => () => {
      const s = useAppStore.getState();
      if (s.prefs.ambient) getAmbientPlayer().pause();
    },
    [],
  );

  const pick = (id: (typeof AMBIENT_SOUNDS)[number]["id"] | null) => {
    setPrefs({ ambient: id });
    const player = getAmbientPlayer();
    player.setSound(id);
    if (id && (previewing || narrating)) player.play();
    if (!id) setPreviewing(false);
  };

  const togglePreview = () => {
    const player = getAmbientPlayer();
    if (previewing) {
      if (!narrating) player.pause();
      setPreviewing(false);
    } else if (prefs.ambient) {
      player.setSound(prefs.ambient);
      player.play();
      setPreviewing(true);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-[13px] font-medium">Background sound</p>
          {prefs.ambient && !narrating && (
            <button
              type="button"
              onClick={togglePreview}
              className="flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-[12.5px] hover:border-foreground/40"
            >
              {previewing ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
              {previewing ? "Stop" : "Listen"}
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Plays quietly under the voice and pauses with it. Made on your device; nothing to download.
        </p>
        {(
          [
            ["Sounds", [{ id: null, label: "None", hint: "Just the voice" }, ...AMBIENT_SOUNDS.filter((s) => !s.music)]],
            ["Music", AMBIENT_SOUNDS.filter((s) => s.music)],
          ] as const
        ).map(([group, sounds]) => (
        <div key={group} className="mt-4">
        <p className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">{group}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label={`Background ${group.toLowerCase()}`}>
          {sounds.map((sound) => {
            const active = prefs.ambient === sound.id;
            const needsFile = sound.id === "own" && !prefs.ownTrackName;
            return (
              <button
                key={sound.label}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => (needsFile ? fileRef.current?.click() : pick(sound.id))}
                className={cn(
                  "rounded-md border px-3 py-2.5 text-left transition-colors",
                  active ? "border-plum bg-plum text-plum-foreground dark:border-gold dark:bg-gold dark:text-gold-foreground" : "border-border hover:border-foreground/40",
                )}
              >
                <span className="block text-[13px]">{sound.label}</span>
                <span className={cn("block text-[11px]", active ? "opacity-80" : "text-muted-foreground")}>
                  {sound.id === "own" && prefs.ownTrackName ? prefs.ownTrackName : sound.hint}
                </span>
              </button>
            );
          })}
        </div>
        </div>
        ))}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <button type="button" className="link" onClick={() => fileRef.current?.click()}>
            {prefs.ownTrackName ? "Choose a different song" : "Choose a song from your phone"}
          </button>
          <span>It stays in this browser and loops under the voice.</span>
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              void getAmbientPlayer()
                .setOwnTrack(file)
                .then(() => {
                  setPrefs({ ownTrackName: file.name.replace(/\.[^.]+$/, "") });
                  pick("own");
                })
                .catch(() => toast.error("That file couldn't be played. Try an MP3 or M4A."));
            }}
          />
        </div>
        <div className={cn("mt-5", !prefs.ambient && "opacity-50")}>
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-[13px]">Volume</span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {Math.round(prefs.ambientVolume * 100)}%
            </span>
          </div>
          <Slider
            value={[prefs.ambientVolume]}
            min={0.05}
            max={1}
            step={0.05}
            disabled={!prefs.ambient}
            onValueChange={([value]) => setPrefs({ ambientVolume: value })}
            aria-label="Background sound volume"
          />
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-3 border-t border-border pt-6">
        <input
          type="checkbox"
          checked={prefs.duck}
          onChange={(e) => setPrefs({ duck: e.target.checked })}
          className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
        />
        <span>
          <span className="block text-[13px] font-medium">Lower it while the voice speaks</span>
          <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
            The background dips under each sentence and rises gently in the pauses, like a radio presenter talking
            over a song. Music dips more than rain or the sea.
          </span>
        </span>
      </label>

      <label className="flex cursor-pointer items-start gap-3 border-t border-border pt-6">
        <input
          type="checkbox"
          checked={prefs.bedtime}
          onChange={(e) => setPrefs({ bedtime: e.target.checked })}
          className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
        />
        <span>
          <span className="block text-[13px] font-medium">Bedtime mode</span>
          <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
            With a sleep timer on, the screen goes dark after a few seconds and the voice fades out gently over the
            last minute instead of stopping mid-word. Set the timer from the moon on the player.
          </span>
        </span>
      </label>
    </div>
  );
}
