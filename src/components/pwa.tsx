"use client";

import * as React from "react";
import { Download, Share, X } from "lucide-react";

import { cn } from "@/lib/utils";

/** Registers the service worker in production builds. */
export function ServiceWorkerRegistration() {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/**
 * "Install app" in the header. Chrome, Edge and Android get the native prompt;
 * iPhone and iPad (no prompt API) get short Add to Home Screen steps.
 */
export function InstallButton({ className }: { className?: string }) {
  const [deferred, setDeferred] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [iosHelp, setIosHelp] = React.useState(false);
  const [showIos, setShowIos] = React.useState(false);

  React.useEffect(() => {
    if (isStandalone()) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setDeferred(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    setShowIos(isIos());
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!deferred && !showIos) return null;

  return (
    <div className={cn("relative", className)}>
      <button
        type="button"
        onClick={async () => {
          if (deferred) {
            await deferred.prompt();
            await deferred.userChoice.catch(() => undefined);
            setDeferred(null);
          } else setIosHelp((v) => !v);
        }}
        className="flex h-8 items-center gap-1.5 rounded-full border border-white/20 px-3 text-xs transition-colors hover:border-gold hover:text-gold"
      >
        <Download className="h-3.5 w-3.5" />
        <span className="sr-only sm:not-sr-only">Install app</span>
      </button>

      {iosHelp && (
        <div
          role="dialog"
          aria-label="Add Charmora to your Home Screen"
          className="absolute right-0 top-11 z-50 w-[min(18rem,calc(100vw-2rem))] rounded-lg border border-border bg-popover p-4 text-sm text-popover-foreground shadow-xl"
        >
          <button
            type="button"
            onClick={() => setIosHelp(false)}
            aria-label="Close"
            className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
          <p className="font-display text-lg text-plum dark:text-foreground">Add to Home Screen</p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[13px] leading-relaxed text-muted-foreground">
            <li>
              Tap <Share className="inline h-3.5 w-3.5 align-[-2px] text-foreground" /> Share in Safari&apos;s toolbar.
            </li>
            <li>
              Choose <span className="text-foreground">Add to Home Screen</span>.
            </li>
            <li>Open Charmora from your Home Screen. Audio then keeps playing with the screen locked.</li>
          </ol>
        </div>
      )}
    </div>
  );
}
