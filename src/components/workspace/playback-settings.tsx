"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useAppStore, DEFAULT_SETTINGS } from "@/lib/store/app-store";

export function PlaybackSettings() {
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);

  const dirty =
    settings.speed !== DEFAULT_SETTINGS.speed ||
    settings.pitch !== DEFAULT_SETTINGS.pitch ||
    settings.gap !== DEFAULT_SETTINGS.gap;

  return (
    <div className="space-y-7">
      <Setting
        label="Speed"
        value={`${settings.speed.toFixed(2)}×`}
        hint="Also on the player bar. 1.25× is comfortable for most non-fiction."
      >
        <Slider
          value={[settings.speed]}
          min={0.5}
          max={2}
          step={0.05}
          onValueChange={([value]) => setSettings({ speed: value })}
          aria-label="Speed"
        />
      </Setting>

      <Setting label="Pitch" value={settings.pitch.toFixed(2)} hint="Lower is deeper. Small changes go a long way.">
        <Slider
          value={[settings.pitch]}
          min={0.5}
          max={1.5}
          step={0.05}
          onValueChange={([value]) => setSettings({ pitch: value })}
          aria-label="Pitch"
        />
      </Setting>

      <Setting
        label="Pause between sentences"
        value={`${settings.gap.toFixed(2)} s`}
        hint="A longer pause helps with dense or technical text. Applies to exports too."
      >
        <Slider
          value={[settings.gap]}
          min={0}
          max={1}
          step={0.05}
          onValueChange={([value]) => setSettings({ gap: value })}
          aria-label="Pause between sentences"
        />
      </Setting>

      <div className="border-t border-border pt-4 text-xs text-muted-foreground">
        <p className="leading-relaxed">
          Keyboard: Space plays or pauses · J and L skip 15 seconds · ← → move a sentence · Shift ← → change
          chapter · / searches.
        </p>
        {dirty && (
          <button
            type="button"
            className="link mt-3 hover:text-foreground"
            onClick={() =>
              setSettings({ speed: DEFAULT_SETTINGS.speed, pitch: DEFAULT_SETTINGS.pitch, gap: DEFAULT_SETTINGS.gap })
            }
          >
            Reset to defaults
          </button>
        )}
      </div>
    </div>
  );
}

function Setting({
  label,
  value,
  hint,
  children,
}: {
  label: string;
  value: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between">
        <Label className="text-[13px] font-medium">{label}</Label>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">{value}</span>
      </div>
      {children}
      <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
    </div>
  );
}
