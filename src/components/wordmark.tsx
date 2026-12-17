import { cn } from "@/lib/utils";

/** Charmora set in DM Serif Display, with a gold sound-wave mark. Inherits text colour. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 22 22" className="h-5 w-5 shrink-0 text-gold" aria-hidden>
        <circle cx="11" cy="11" r="10.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <rect x="6" y="9" width="1.8" height="4" rx="0.9" fill="currentColor" />
        <rect x="9.1" y="6.5" width="1.8" height="9" rx="0.9" fill="currentColor" />
        <rect x="12.2" y="8" width="1.8" height="6" rx="0.9" fill="currentColor" />
        <rect x="15.2" y="9.75" width="1.6" height="2.5" rx="0.8" fill="currentColor" />
      </svg>
      <span className="font-display text-[23px] leading-none tracking-[-0.01em]">Charmora</span>
    </span>
  );
}
