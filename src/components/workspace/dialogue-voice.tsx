"use client";

/**
 * A second voice for speech in quotation marks, so novels sound like more
 * than one person is in the room.
 */
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GROQ_VOICES } from "@/lib/tts/groq-voice";
import { KOKORO_VOICE_OPTIONS } from "@/lib/tts/voices";
import { useAppStore } from "@/lib/store/app-store";
import { cn } from "@/lib/utils";

const OFF = "off";

export function DialogueVoiceSetting({ className }: { className?: string }) {
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);

  if (settings.engine === "webspeech") {
    return (
      <div className={cn("text-sm", className)}>
        <p className="font-medium">Voice for dialogue</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Choose the Neural or Cloud voice to have speech in quotation marks read by a second voice.
        </p>
      </div>
    );
  }

  const pool =
    settings.engine === "groq"
      ? GROQ_VOICES
      : // Same language family as the narrator, so accents match.
        KOKORO_VOICE_OPTIONS.filter((v) => v.lang.slice(0, 2) === (KOKORO_VOICE_OPTIONS.find((n) => n.id === settings.voiceId)?.lang ?? "en").slice(0, 2));
  const options = pool.filter((v) => v.id !== settings.voiceId);
  const current = options.some((v) => v.id === settings.dialogueVoiceId) ? settings.dialogueVoiceId! : OFF;

  return (
    <div className={cn("text-sm", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">Voice for dialogue</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Reads speech “in quotation marks”.</p>
        </div>
        <Select
          value={current}
          onValueChange={(value) => setSettings({ dialogueVoiceId: value === OFF ? "" : value })}
        >
          <SelectTrigger className="h-9 w-[170px] shrink-0 text-[13px]" aria-label="Voice for dialogue">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={OFF}>Same as narrator</SelectItem>
            {options.map((voice) => (
              <SelectItem key={voice.id} value={voice.id}>
                {voice.name}
                <span className="ml-1.5 text-muted-foreground">
                  {voice.gender === "female" ? "F" : voice.gender === "male" ? "M" : ""}
                  {voice.accent && voice.accent !== "Standard" ? ` · ${voice.accent}` : ""}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {current !== OFF && (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Tip: pick the opposite voice to the narrator (a man for a woman, or the other way round) for the clearest
          difference. Exports use it too.
        </p>
      )}
    </div>
  );
}
