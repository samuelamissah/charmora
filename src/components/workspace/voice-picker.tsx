"use client";

import * as React from "react";
import { Check, Loader2, Play, Search, Volume2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getKokoroEngine } from "@/lib/tts/engine";
import {
  FALLBACK_VOICES,
  KOKORO_VOICE_OPTIONS,
  getBrowserVoices,
  type BrowserVoiceOption,
} from "@/lib/tts/voices";
import { speak } from "@/lib/tts/webspeech";
import { useAppStore } from "@/lib/store/app-store";
import { cn } from "@/lib/utils";
import type { VoiceOption } from "@/lib/types";

const PREVIEW_TEXT = "Here is how this voice sounds. Doc2Voice brings your documents to life.";

export function VoicePicker({ compact = false }: { compact?: boolean }) {
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const [query, setQuery] = React.useState("");
  const [lang, setLang] = React.useState("all");
  const [gender, setGender] = React.useState<"all" | "female" | "male">("all");
  const [browserVoices, setBrowserVoices] = React.useState<BrowserVoiceOption[]>([]);
  const [previewing, setPreviewing] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => setBrowserVoices(getBrowserVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  const pool: VoiceOption[] =
    settings.engine === "kokoro"
      ? KOKORO_VOICE_OPTIONS
      : browserVoices.length
        ? browserVoices
        : FALLBACK_VOICES;

  const languages = React.useMemo(() => {
    const set = new Map<string, string>();
    pool.forEach((v) => set.set(v.lang, v.langLabel));
    return Array.from(set.entries());
  }, [pool]);

  const filtered = React.useMemo(() => {
    return pool.filter((v) => {
      if (lang !== "all" && v.lang !== lang) return false;
      if (gender !== "all" && v.gender !== gender) return false;
      if (query) {
        const q = query.toLowerCase();
        if (!v.name.toLowerCase().includes(q) && !v.langLabel.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [pool, lang, gender, query]);

  const preview = React.useCallback(
    async (voice: VoiceOption) => {
      setPreviewing(voice.id);
      try {
        if (voice.engine === "webspeech") {
          window.speechSynthesis.cancel();
          speak(PREVIEW_TEXT, { voiceId: voice.id, lang: voice.lang, onEnd: () => setPreviewing(null) });
          setTimeout(() => setPreviewing(null), 6000);
          return;
        }
        const engine = getKokoroEngine();
        if (!engine.isReady()) {
          await engine.init();
        }
        const result = await engine.synthesize(PREVIEW_TEXT, voice.id, 1);
        const ctx = new AudioContext();
        const buffer = ctx.createBuffer(1, result.samples.length, result.sampleRate);
        buffer.getChannelData(0).set(result.samples);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => {
          setPreviewing(null);
          void ctx.close();
        };
        source.start();
      } catch {
        setPreviewing(null);
      }
    },
    [],
  );

  const listHeight = compact ? "h-[320px]" : "h-[520px]";

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Volume2 className="h-4 w-4 text-primary" />
          Voice
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Engine toggle */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary/70 p-1">
          {(
            [
              { id: "kokoro", label: "Neural" },
              { id: "webspeech", label: "System" },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() =>
                setSettings({
                  engine: option.id,
                  voiceId: option.id === "kokoro" ? "af_heart" : "__default__",
                })
              }
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium transition-all",
                settings.engine === option.id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {settings.engine === "kokoro"
            ? "Kokoro-82M · downloaded once, then runs offline on your device."
            : "Uses voices already installed on your operating system. Instant, no download."}
        </p>

        {/* Filters */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search voices"
              className="h-9 pl-9 text-[13px]"
            />
          </div>
          <div className="flex gap-2">
            <Select value={lang} onValueChange={setLang}>
              <SelectTrigger className="h-9 text-[13px]">
                <SelectValue placeholder="Language" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All languages</SelectItem>
                {languages.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex shrink-0 rounded-lg bg-secondary/70 p-0.5">
              {(["all", "female", "male"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors",
                    gender === g
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {g === "all" ? "All" : g}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Voice list */}
        <ScrollArea className={listHeight}>
          <div className="space-y-1.5 pr-2">
            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No voices match these filters.
              </p>
            )}
            {filtered.map((voice) => {
              const selected = settings.voiceId === voice.id;
              return (
                <button
                  key={voice.id}
                  type="button"
                  onClick={() => setSettings({ voiceId: voice.id })}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all",
                    selected
                      ? "border-primary/50 bg-primary/[0.07]"
                      : "border-border/60 hover:border-primary/30 hover:bg-accent/60",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[10px] font-bold uppercase",
                      selected ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground",
                    )}
                  >
                    {voice.name.slice(0, 2)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{voice.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {voice.langLabel}
                      {voice.gender !== "neutral" && ` · ${voice.gender}`}
                    </span>
                  </span>
                  <span
                    role="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.stopPropagation();
                      void preview(voice);
                    }}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    {previewing === voice.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </span>
                  {selected && <Check className="h-4 w-4 shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>
        </ScrollArea>

        {!compact && (
          <div className="flex items-center gap-2 pt-1">
            <Badge variant="secondary" className="font-normal">
              {filtered.length} voices
            </Badge>
            {settings.engine === "kokoro" && (
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-7 text-xs"
                onClick={() => void getKokoroEngine().init()}
              >
                Preload model
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
