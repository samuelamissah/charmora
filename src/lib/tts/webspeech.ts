/**
 * Web Speech API engine — an instant, zero-download fallback.
 *
 * Uses whatever voices the operating system already provides. Quality is lower
 * than Kokoro but playback starts immediately, which is useful for previews and
 * for devices without enough memory for the neural model.
 */
export interface SpeakOptions {
  voiceId?: string;
  lang?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
  /** Called with the character index of the word boundary being spoken. */
  onBoundary?: (charIndex: number) => void;
}

export function isWebSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string, options: SpeakOptions): SpeechSynthesisUtterance {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = clampRate(options.rate ?? 1);
  utterance.pitch = clampPitch(options.pitch ?? 1);
  utterance.volume = options.volume ?? 1;
  if (options.lang) utterance.lang = options.lang;

  if (options.voiceId && options.voiceId !== "__default__") {
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find((v) => v.voiceURI === options.voiceId || v.name === options.voiceId);
    if (match) utterance.voice = match;
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = (event) => options.onError?.(event.error ?? "speech-error");
  utterance.onboundary = (event) => {
    if (event.name === "word" || event.charIndex >= 0) options.onBoundary?.(event.charIndex);
  };

  window.speechSynthesis.speak(utterance);
  return utterance;
}

export function pauseWebSpeech(): void {
  if (isWebSpeechSupported()) window.speechSynthesis.pause();
}

export function resumeWebSpeech(): void {
  if (isWebSpeechSupported()) window.speechSynthesis.resume();
}

export function cancelWebSpeech(): void {
  if (isWebSpeechSupported()) window.speechSynthesis.cancel();
}

function clampRate(rate: number): number {
  return Math.min(3, Math.max(0.5, rate));
}

function clampPitch(pitch: number): number {
  return Math.min(2, Math.max(0.1, pitch));
}
