"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { PlaybackSettings } from "@/components/workspace/playback-settings";
import { useMounted } from "@/hooks/use-mounted";
import { getAiStatus, type AiStatus } from "@/lib/ai/client";
import { DEFAULT_GROQ_VOICE } from "@/lib/tts/groq-voice";
import { useAppStore } from "@/lib/store/app-store";

const KEY_PATTERN = /^gsk_[A-Za-z0-9]{20,}$/;

export default function SettingsPage() {
  const mounted = useMounted();
  const savedKey = useAppStore((s) => s.groqKey);
  const setGroqKey = useAppStore((s) => s.setGroqKey);
  const engine = useAppStore((s) => s.settings.engine);
  const setSettings = useAppStore((s) => s.setSettings);

  const [draft, setDraft] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [checking, setChecking] = React.useState(false);
  const [status, setStatus] = React.useState<AiStatus | null>(null);

  React.useEffect(() => {
    if (mounted) setDraft(savedKey);
  }, [mounted, savedKey]);

  // What the site offers without a personal key.
  React.useEffect(() => {
    if (mounted) void getAiStatus().then(setStatus);
  }, [mounted, savedKey]);

  const trimmed = draft.trim();
  const looksValid = trimmed === "" || KEY_PATTERN.test(trimmed);
  const changed = trimmed !== savedKey;

  const save = async () => {
    if (!looksValid) return;
    setGroqKey(trimmed);
    if (!trimmed) {
      toast("Key removed from this browser");
      return;
    }
    setChecking(true);
    const result = await getAiStatus(true);
    setChecking(false);
    setStatus(result);
    if (result.valid) toast.success("Key saved and working");
    else toast.error("Groq didn't accept that key", { description: "Check you copied all of it." });
  };

  const usingOwn = mounted && Boolean(savedKey);

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-[clamp(2.1rem,6vw,2.6rem)] leading-[1.05] tracking-[-0.01em] text-plum dark:text-foreground">
        Settings
      </h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted-foreground">
        Everything here is saved in this browser only.
      </p>

      <section className="mt-10 border-t border-border pt-8" aria-labelledby="groq-heading">
        <p className="kicker">Groq</p>
        <h2 id="groq-heading" className="mt-2 font-display text-2xl">
          Your own Groq API key
        </h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          Groq powers the Cloud voice, text clean-up and summaries. A free key gives you your own daily allowance, so
          you never share limits with other listeners.
        </p>

        <ol className="mt-5 space-y-1.5 text-[14px] leading-relaxed">
          <li>
            <span className="mr-2 font-mono text-xs text-muted-foreground">1</span>
            Sign in at{" "}
            <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer" className="link">
              console.groq.com/keys
            </a>{" "}
            and create a key. It&apos;s free.
          </li>
          <li>
            <span className="mr-2 font-mono text-xs text-muted-foreground">2</span>
            For the Cloud voice, open the{" "}
            <a
              href="https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english"
              target="_blank"
              rel="noreferrer"
              className="link"
            >
              Orpheus voice playground
            </a>{" "}
            once and accept its terms.
          </li>
          <li>
            <span className="mr-2 font-mono text-xs text-muted-foreground">3</span>
            Paste the key below.
          </li>
        </ol>

        <form
          className="mt-6 max-w-xl"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label htmlFor="groq-key" className="text-[13px] font-medium">
            API key
          </label>
          <div className="mt-1.5 flex gap-2">
            <div className="relative min-w-0 flex-1">
              <input
                id="groq-key"
                type={show ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                placeholder="gsk_…"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                aria-invalid={!looksValid}
                className="h-10 w-full rounded-md border border-input bg-background pl-3 pr-10 font-mono text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
                aria-label={show ? "Hide key" : "Show key"}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button type="submit" disabled={!mounted || !looksValid || checking || (!changed && !trimmed)}>
              {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : changed ? "Save" : "Test"}
            </Button>
          </div>
          {!looksValid && (
            <p className="mt-2 text-xs text-destructive">Groq keys start with gsk_ and are about 56 characters.</p>
          )}
          {usingOwn && (
            <button
              type="button"
              className="mt-3 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
              onClick={() => {
                setGroqKey("");
                setDraft("");
                toast("Key removed from this browser");
              }}
            >
              Remove my key
            </button>
          )}
        </form>

        <p className="mt-6 flex items-start gap-2 text-sm" role="status">
          {!mounted || !status ? (
            <span className="text-muted-foreground">Checking…</span>
          ) : usingOwn ? (
            status.valid === false ? (
              <span className="text-destructive">Your key was rejected by Groq.</span>
            ) : (
              <>
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <span>Using your key{status.valid ? ", and it works" : ""}.</span>
              </>
            )
          ) : status.enabled ? (
            <span className="text-muted-foreground">
              Without a key, this site&apos;s shared allowance is used. It can run out when many people listen.
            </span>
          ) : (
            <span className="text-muted-foreground">
              No key yet, so the Cloud voice, clean-up and summaries are off.
            </span>
          )}
        </p>

        <div className="mt-8 border-l-2 border-gold/70 pl-4 text-[13px] leading-relaxed text-muted-foreground">
          <p>
            <strong className="font-medium text-foreground">Privacy.</strong> Your key stays in this browser. It travels
            with each Groq request through this site&apos;s server and is never stored or logged there. Text you send to
            Groq (Cloud voice, clean-up, summaries) leaves your device; the Neural and System voices never do.
          </p>
        </div>

        {mounted && engine !== "groq" && (status?.enabled || usingOwn) && (
          <Button
            variant="outline"
            className="mt-6"
            onClick={() => {
              setSettings({ engine: "groq", voiceId: DEFAULT_GROQ_VOICE });
              toast.success("Switched to the Cloud voice");
            }}
          >
            Use the Cloud voice
          </Button>
        )}
      </section>

      <section className="mt-12 border-t border-border pt-8" aria-labelledby="playback-heading">
        <p className="kicker">Listening</p>
        <h2 id="playback-heading" className="mt-2 font-display text-2xl">
          Playback
        </h2>
        <p className="mt-3 text-[15px] text-muted-foreground">
          Choose the voice itself on the{" "}
          <Link href="/app/voices" className="link">
            Voices
          </Link>{" "}
          page.
        </p>
        <div className="mt-6 max-w-xl">{mounted && <PlaybackSettings />}</div>
      </section>
    </div>
  );
}
