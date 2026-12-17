import { cn } from "@/lib/utils";

/** Charmora set in DM Serif Display, with a gold bookmark ribbon. Inherits text colour. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-start gap-2", className)}>
      <svg viewBox="0 0 12 20" className="-mt-0.5 h-[22px] w-[13px] shrink-0 text-gold" aria-hidden>
        <path d="M0 0H12V19.5L6 15L0 19.5Z" fill="currentColor" />
      </svg>
      <span className="font-display text-[23px] leading-none tracking-[-0.01em]">Charmora</span>
    </span>
  );
}
