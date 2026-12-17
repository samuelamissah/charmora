import type { VoiceOption } from "@/lib/types";

/**
 * Voice catalogue.
 *
 * Kokoro-82M ships ~54 voices across 9 languages. We surface a curated set with
 * human-readable labels, plus the browser's built-in voices as an instant,
 * zero-download fallback.
 */

const KOKORO_MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
export { KOKORO_MODEL };

interface RawVoice {
  id: string;
  name: string;
  gender: "female" | "male";
}

const KOKORO_VOICES: RawVoice[] = [
  // American English
  { id: "af_heart", name: "Heart", gender: "female" },
  { id: "af_bella", name: "Bella", gender: "female" },
  { id: "af_nicole", name: "Nicole", gender: "female" },
  { id: "af_aoede", name: "Aoede", gender: "female" },
  { id: "af_kore", name: "Kore", gender: "female" },
  { id: "af_sarah", name: "Sarah", gender: "female" },
  { id: "af_nova", name: "Nova", gender: "female" },
  { id: "af_sky", name: "Sky", gender: "female" },
  { id: "af_river", name: "River", gender: "female" },
  { id: "am_michael", name: "Michael", gender: "male" },
  { id: "am_adam", name: "Adam", gender: "male" },
  { id: "am_fenrir", name: "Fenrir", gender: "male" },
  { id: "am_puck", name: "Puck", gender: "male" },
  { id: "am_onyx", name: "Onyx", gender: "male" },
  { id: "am_echo", name: "Echo", gender: "male" },
  { id: "am_eric", name: "Eric", gender: "male" },
  { id: "am_liam", name: "Liam", gender: "male" },
  { id: "am_santa", name: "Santa", gender: "male" },
  // British English
  { id: "bf_emma", name: "Emma", gender: "female" },
  { id: "bf_alice", name: "Alice", gender: "female" },
  { id: "bf_isabella", name: "Isabella", gender: "female" },
  { id: "bf_lily", name: "Lily", gender: "female" },
  { id: "bm_george", name: "George", gender: "male" },
  { id: "bm_daniel", name: "Daniel", gender: "male" },
  { id: "bm_lewis", name: "Lewis", gender: "male" },
  { id: "bm_fable", name: "Fable", gender: "male" },
  // Spanish
  { id: "ef_dora", name: "Dora", gender: "female" },
  { id: "em_alex", name: "Alex", gender: "male" },
  // French
  { id: "ff_siwis", name: "Siwis", gender: "female" },
  // Hindi
  { id: "hf_alpha", name: "Alpha", gender: "female" },
  { id: "hf_beta", name: "Beta", gender: "female" },
  { id: "hm_omega", name: "Omega", gender: "male" },
  { id: "hm_psi", name: "Psi", gender: "male" },
  // Italian
  { id: "if_sara", name: "Sara", gender: "female" },
  { id: "im_nicola", name: "Nicola", gender: "male" },
  // Portuguese
  { id: "pf_dora", name: "Dora", gender: "female" },
  { id: "pm_alex", name: "Alex", gender: "male" },
  // Japanese
  { id: "jf_alpha", name: "Alpha", gender: "female" },
  { id: "jf_gongitsune", name: "Gongitsune", gender: "female" },
  { id: "jm_kumo", name: "Kumo", gender: "male" },
  // Mandarin Chinese
  { id: "zf_xiaobei", name: "Xiaobei", gender: "female" },
  { id: "zf_xiaoni", name: "Xiaoni", gender: "female" },
  { id: "zf_xiaoxiao", name: "Xiaoxiao", gender: "female" },
  { id: "zf_xiaoyi", name: "Xiaoyi", gender: "female" },
  { id: "zm_yunjian", name: "Yunjian", gender: "male" },
  { id: "zm_yunxi", name: "Yunxi", gender: "male" },
  { id: "zm_yunyang", name: "Yunyang", gender: "male" },
];

const LANG_BY_PREFIX: Record<string, { lang: string; langLabel: string; accent: string }> = {
  a: { lang: "en-US", langLabel: "English (US)", accent: "American" },
  b: { lang: "en-GB", langLabel: "English (UK)", accent: "British" },
  e: { lang: "es", langLabel: "Spanish", accent: "Castilian" },
  f: { lang: "fr-FR", langLabel: "French", accent: "Standard" },
  h: { lang: "hi", langLabel: "Hindi", accent: "Standard" },
  i: { lang: "it", langLabel: "Italian", accent: "Standard" },
  p: { lang: "pt-BR", langLabel: "Portuguese", accent: "Brazilian" },
  j: { lang: "ja", langLabel: "Japanese", accent: "Standard" },
  z: { lang: "zh", langLabel: "Chinese", accent: "Mandarin" },
};

export const KOKORO_VOICE_OPTIONS: VoiceOption[] = KOKORO_VOICES.map((voice) => {
  const prefix = voice.id[0];
  const lang = LANG_BY_PREFIX[prefix] ?? { lang: "en-US", langLabel: "English", accent: "Standard" };
  return {
    id: voice.id,
    name: voice.name,
    engine: "kokoro" as const,
    lang: lang.lang,
    langLabel: lang.langLabel,
    accent: lang.accent,
    gender: voice.gender,
    quality: "high" as const,
  };
});

export const DEFAULT_VOICE_ID = "af_heart";

export function voiceById(id: string): VoiceOption | undefined {
  return KOKORO_VOICE_OPTIONS.find((v) => v.id === id);
}

export function voiceLabel(id: string): string {
  if (id.startsWith("groq:")) {
    const name = id.slice(5);
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} · Cloud`;
  }
  if (id === "__default__") return "System voice";
  const voice = voiceById(id);
  if (!voice) return id;
  return `${voice.name} · ${voice.langLabel}`;
}

export const KOKORO_LANGUAGES = Array.from(
  new Set(KOKORO_VOICE_OPTIONS.map((v) => JSON.stringify({ lang: v.lang, label: v.langLabel }))),
).map((s) => JSON.parse(s) as { lang: string; label: string });

/** Best-effort language code for a Kokoro voice (used for OCR + segmentation). */
export function langForVoice(id: string): string {
  return voiceById(id)?.lang ?? "en-US";
}

/* ------------------------------------------------------------------ *
 * Web Speech API voices (fallback engine, no download required)
 * ------------------------------------------------------------------ */

export interface BrowserVoiceOption extends VoiceOption {}

export function getBrowserVoices(): BrowserVoiceOption[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  return window.speechSynthesis.getVoices().map((v) => ({
    id: v.voiceURI,
    name: v.name,
    engine: "webspeech" as const,
    lang: v.lang,
    langLabel: v.lang,
    accent: v.localService ? "Local" : "Network",
    gender: "neutral" as const,
    quality: "standard" as const,
  }));
}

export const FALLBACK_VOICES: BrowserVoiceOption[] = [
  {
    id: "__default__",
    name: "Browser default",
    engine: "webspeech",
    lang: "en-US",
    langLabel: "System",
    accent: "System",
    gender: "neutral",
    quality: "standard",
  },
];
