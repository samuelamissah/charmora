"use client";

import * as React from "react";
import { Loader2, Play, Square } from "lucide-react";
import { toast } from "sonner";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getKokoroEngine } from "@/lib/tts/engine";
import { DEFAULT_GROQ_VOICE, GROQ_VOICES, synthesizeGroq } from "@/lib/tts/groq-voice";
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
import { DialogueVoiceSetting } from "./dialogue-voice";

const PREVIEW_TEXT =
  "It was a bright cold day in April, and I had a long document to get through before dinner.";

/** The voices Kokoro's own release notes grade highest. */
const RECOMMENDED = new Set(["af_heart", "af_bella", "af_nicole", "bf_emma", "am_michael", "am_fenrir"]);

type Preview = { id: string; stop: () => void } | null;

export function VoicePicker({ compact = false }: { compact?: boolean }) {
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const [query, setQuery] = React.useState("");
  const [lang, setLang] = React.useState("all");
  const [gender, setGender] = React.useState<"all" | "female" | "male">("all");
  const [browserVoices, setBrowserVoices] = React.useState<BrowserVoiceOption[]>([]);
  const [preview, setPreview] = React.useState<Preview>(null);
  const [loadingId, setLoadingId] = React.useState<string | null>(null);
  const previewRef = React.useRef<Preview>(null);
  previewRef.current = preview;

  React.useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => setBrowserVoices(getBrowserVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  // Stop any preview when the picker goes away.
  React.useEffect(() => () => previewRef.current?.stop(), []);

  const pool: VoiceOption[] =
    settings.engine === "kokoro"
      ? KOKORO_VOICE_OPTIONS
      : settings.engine === "groq"
        ? GROQ_VOICES
        : browserVoices.length
          ? browserVoices
          : FALLBACK_VOICES;

  const languages = React.useMemo(() => {
    const map = new Map<string, string>();
    pool.forEach((v) => map.set(v.lang, v.langLabel));
    return Array.from(map.entries());
  }, [pool]);

  // Reset the language filter if it no longer exists for this engine.
  React.useEffect(() => {
    if (lang !== "all" && !languages.some(([value]) => value === lang)) setLang("all");
  }, [languages, lang]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return pool.filter((v) => {
      if (lang !== "all" && v.lang !== lang) return false;
      if (gender !== "all" && v.gender !== gender) return false;
      if (q && !v.name.toLowerCase().includes(q) && !v.langLabel.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [pool, lang, gender, query]);

  const stopPreview = React.useCallback(() => {
    previewRef.current?.stop();
    setPreview(null);
  }, []);

  const startPreview = React.useCallback(
    async (voice: VoiceOption) => {
      stopPreview();
      if (voice.engine === "webspeech") {
        window.speechSynthesis.cancel();
        speak(PREVIEW_TEXT, { voiceId: voice.id, lang: voice.lang, onEnd: () => setPreview(null) });
        setPreview({ id: voice.id, stop: () => window.speechSynthesis.cancel() });
        return;
      }
      setLoadingId(voice.id);
      try {
        let result;
        if (voice.engine === "groq") {
          result = await synthesizeGroq(PREVIEW_TEXT, voice.id, 1, { priority: -1 });
        } else {
          const engine = getKokoroEngine();
          if (!engine.isReady()) await engine.init();
          result = await engine.synthesize(PREVIEW_TEXT, voice.id, 1, { priority: -1 });
        }
        const ctx = new AudioContext();
        const buffer = ctx.createBuffer(1, result.samples.length, result.sampleRate);
        buffer.getChannelData(0).set(result.samples);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        const stop = () => {
          try {
            source.stop();
          } catch {
            /* already ended */
          }
          void ctx.close();
        };
        source.onended = () => {
          void ctx.close();
          setPreview((p) => (p?.id === voice.id ? null : p));
        };
        source.start();
        setPreview({ id: voice.id, stop });
      } catch (error) {
        toast.error("Couldn't play that preview", { description: (error as Error).message });
      } finally {
        setLoadingId(null);
      }
    },
    [stopPreview],
  );

  return (
    <div>
      <div className="mb-4 grid grid-cols-3 divide-x divide-input border border-input text-[13px]" role="radiogroup" aria-label="Voice engine">
        {(
          [
            { id: "kokoro", label: "Neural", hint: "Natural, ~80 MB once" },
            { id: "groq", label: "Cloud", hint: "Short texts only" },
            { id: "webspeech", label: "System", hint: "Instant, robotic" },
          ] as const
        ).map((option) => {
          const active = settings.engine === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                if (active) return;
                stopPreview();
                setSettings({
                  engine: option.id,
                  voiceId:
                    option.id === "kokoro" ? "af_heart" : option.id === "groq" ? DEFAULT_GROQ_VOICE : "__default__",
                });
              }}
              className={cn(
                "min-w-0 px-2.5 py-2 text-left transition-colors sm:px-3",
                active ? "bg-plum text-plum-foreground" : "hover:bg-accent",
              )}
            >
              <span className="block font-medium">{option.label}</span>
              <span className={cn("block text-[11px]", active ? "opacity-70" : "text-muted-foreground")}>
                {option.hint}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mb-3 flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name"
          aria-label="Search voices"
          className="h-9 min-w-0 flex-1 rounded-md border border-input bg-card px-3 text-[13px] outline-none placeholder:text-muted-foreground focus:border-ring"
        />
        <Select value={lang} onValueChange={setLang}>
          <SelectTrigger className="h-9 w-[118px] shrink-0 text-[13px] sm:w-[132px]" aria-label="Language">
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
      </div>

      <div className="mb-3 flex gap-4 text-xs" role="radiogroup" aria-label="Voice type">
        {(["all", "female", "male"] as const).map((g) => (
          <button
            key={g}
            type="button"
            role="radio"
            aria-checked={gender === g}
            onClick={() => setGender(g)}
            className={cn(
              "capitalize",
              gender === g ? "font-medium text-foreground underline underline-offset-4" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {g === "all" ? "Any voice" : g}
          </button>
        ))}
        <span className="ml-auto text-muted-foreground">{filtered.length} voices</span>
      </div>

      <ul
        className={cn(
          "divide-y divide-border border-y border-border",
          // On phones the page scrolls; a second scroll area inside it is fiddly.
          compact ? "max-h-[46vh] overflow-y-auto" : "lg:max-h-[620px] lg:overflow-y-auto",
        )}
      >
        {filtered.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">No voices match.</li>}
        {filtered.map((voice) => {
          const selected = settings.voiceId === voice.id;
          const playing = preview?.id === voice.id;
          return (
            <li key={voice.id} className={cn("flex items-center", selected && "bg-accent")}>
              <button
                type="button"
                onClick={() => setSettings({ voiceId: voice.id })}
                aria-pressed={selected}
                className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2.5 text-left"
              >
                <span
                  className={cn(
                    "h-2 w-2 shrink-0 rounded-full border",
                    selected ? "border-primary bg-primary" : "border-muted-foreground/50",
                  )}
                />
                <span className="min-w-0">
                  <span className={cn("block truncate text-[13px]", selected && "font-medium")}>{voice.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {voice.langLabel}
                    {voice.gender !== "neutral" && ` · ${voice.gender}`}
                    {RECOMMENDED.has(voice.id) && <span className="text-primary"> · recommended</span>}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => (playing ? stopPreview() : void startPreview(voice))}
                aria-label={playing ? `Stop preview of ${voice.name}` : `Preview ${voice.name}`}
                className={cn(
                  "mr-1 flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition-colors",
                  playing
                    ? "border-gold bg-gold text-gold-foreground"
                    : "border-border text-foreground hover:border-foreground/40",
                )}
              >
                {loadingId === voice.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : playing ? (
                  <Square className="h-3 w-3 fill-current" />
                ) : (
                  <Play className="h-3 w-3 fill-current" />
                )}
                {loadingId === voice.id ? "Loading" : playing ? "Stop" : "Listen"}
              </button>
            </li>
          );
        })}
      </ul>

      {settings.engine === "kokoro" && (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          The first preview downloads the voice model. It&apos;s kept in your browser afterwards.
        </p>
      )}
      {settings.engine === "groq" && (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Cloud voices are made on a server (Groq), so they start straight away on any phone. They
          have a small daily allowance (roughly 15 minutes of speech a day), so they suit articles
          and previews rather than books. When it runs out, reading carries on with the Neural voice.
          The text is sent to Groq; the Neural and System voices never leave your device.
        </p>
      )}

      <DialogueVoiceSetting className="mt-6 border-t border-border pt-5" />
    </div>
  );
}
