"use client";

import { Gauge, RotateCcw, SlidersHorizontal, Waves } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useAppStore } from "@/lib/store/app-store";
import { DEFAULT_SETTINGS } from "@/lib/store/app-store";

const SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 2];

export function PlaybackSettings() {
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const resetSettings = useAppStore((s) => s.resetSettings);

  const dirty =
    settings.speed !== DEFAULT_SETTINGS.speed ||
    settings.pitch !== DEFAULT_SETTINGS.pitch ||
    settings.gap !== DEFAULT_SETTINGS.gap;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <SlidersHorizontal className="h-4 w-4 text-primary" />
          Playback
        </CardTitle>
        {dirty && (
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={resetSettings}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Speed */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-2 text-[13px]">
              <Gauge className="h-3.5 w-3.5 text-muted-foreground" />
              Reading speed
            </Label>
            <span className="font-mono text-xs font-semibold text-primary">
              {settings.speed.toFixed(2)}×
            </span>
          </div>
          <Slider
            value={[settings.speed]}
            min={0.5}
            max={2}
            step={0.05}
            onValueChange={([value]) => setSettings({ speed: value })}
          />
          <div className="flex flex-wrap gap-1.5">
            {SPEED_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSettings({ speed: preset })}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  Math.abs(settings.speed - preset) < 0.001
                    ? "border-primary/50 bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:bg-accent"
                }`}
              >
                {preset}×
              </button>
            ))}
          </div>
        </div>

        {/* Pitch */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-2 text-[13px]">
              <Waves className="h-3.5 w-3.5 text-muted-foreground" />
              Pitch
            </Label>
            <span className="font-mono text-xs font-semibold text-primary">
              {settings.pitch.toFixed(2)}
            </span>
          </div>
          <Slider
            value={[settings.pitch]}
            min={0.5}
            max={1.5}
            step={0.05}
            onValueChange={([value]) => setSettings({ pitch: value })}
          />
          <p className="text-xs text-muted-foreground">
            Lower values deepen the voice, higher values raise it.
          </p>
        </div>

        {/* Gap */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-[13px]">Pause between sentences</Label>
            <span className="font-mono text-xs font-semibold text-primary">
              {settings.gap.toFixed(2)}s
            </span>
          </div>
          <Slider
            value={[settings.gap]}
            min={0}
            max={1}
            step={0.05}
            onValueChange={([value]) => setSettings({ gap: value })}
          />
        </div>
      </CardContent>
    </Card>
  );
}
