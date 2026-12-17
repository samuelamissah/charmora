import { cn } from "@/lib/utils";

/** The Chamora name set in the display serif, with a small sound-wave glyph. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-foreground", className)}>
      <svg viewBox="0 0 20 20" className="h-[18px] w-[18px] text-primary" aria-hidden>
        <rect x="2" y="7" width="2.2" height="6" rx="1.1" fill="currentColor" />
        <rect x="6.6" y="3" width="2.2" height="14" rx="1.1" fill="currentColor" />
        <rect x="11.2" y="5.5" width="2.2" height="9" rx="1.1" fill="currentColor" />
        <rect x="15.8" y="8" width="2.2" height="4" rx="1.1" fill="currentColor" />
      </svg>
      <span className="font-display text-[22px] font-medium leading-none tracking-tight">Chamora</span>
    </span>
  );
}
