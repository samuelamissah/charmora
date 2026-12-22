"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download, Headphones, Library, Music2, SlidersHorizontal, UserRound } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Wordmark } from "@/components/wordmark";
import { InstallButton } from "@/components/pwa";
import { ConnectionNotice } from "@/components/connection-notice";
import { NarrationProvider } from "@/hooks/use-narration";
import { AudioPlayer } from "@/components/workspace/audio-player";
import { MusicBar } from "@/components/music/music-player";
import { MusicProvider } from "@/hooks/use-music";
import { useMusicStore } from "@/lib/music/store";
import { useAppStore } from "@/lib/store/app-store";
import { useMounted } from "@/hooks/use-mounted";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/app/workspace", label: "Listen", icon: Headphones, phone: true },
  { href: "/app", label: "Library", exact: true, icon: Library, phone: true },
  { href: "/app/music", label: "Music", icon: Music2, phone: true },
  { href: "/app/voices", label: "Voices", icon: UserRound, phone: true },
  // Phones reach Downloads from the Library page, keeping the tab bar to five.
  { href: "/app/downloads", label: "Downloads", icon: Download, phone: false },
  { href: "/app/settings", label: "Settings", icon: SlidersHorizontal, phone: true },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Gate on mount: the saved document only exists in the browser, not on the server render.
  const mounted = useMounted();
  const hasDocument = useAppStore((s) => Boolean(s.document)) && mounted;
  const hasMusic = useMusicStore((s) => s.queue.length > 0) && mounted;
  const hasPlayer = hasDocument || hasMusic;

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 bg-plum pt-[env(safe-area-inset-top)] text-plum-foreground">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-4 px-4 sm:px-8 md:gap-10">
          <Link href="/" aria-label="Charmora home">
            <Wordmark />
          </Link>

          <nav className="hidden h-full items-stretch gap-6 md:flex" aria-label="App">
            {NAV.map(({ href, label, exact }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(href, exact) ? "page" : undefined}
                className={cn(
                  "relative flex items-center text-[14px] transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:transition-colors",
                  isActive(href, exact)
                    ? "text-plum-foreground after:bg-gold"
                    : "text-plum-muted after:bg-transparent hover:text-plum-foreground",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <span className="mr-3 hidden text-xs text-plum-muted lg:inline">
              Files stay in this browser
            </span>
            <InstallButton className="mr-1" />
            <ThemeToggle className="text-plum-muted hover:bg-white/10 hover:text-plum-foreground" />
          </div>
        </div>

      </header>

      <NarrationProvider>
        <MusicProvider>
        <main
          className={cn(
            "mx-auto w-full max-w-[1320px] animate-rise px-4 py-8 sm:px-8 sm:py-12",
            // Room for the docked player so it never covers the end of the page.
            // Phones: room for the tab bar, plus the player when there is one.
            hasPlayer
              ? "pb-[calc(10rem+env(safe-area-inset-bottom))] md:pb-[calc(9rem+env(safe-area-inset-bottom))]"
              : "pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12",
          )}
        >
          {children}
        </main>
        {/* Persists across Listen, Library, Voices and Downloads, like a music app. */}
        <AudioPlayer />
        <MusicBar />
        <ConnectionNotice />
        </MusicProvider>
      </NarrationProvider>

      {/* Phones: app sections as a tab bar at the thumb, like a music app. */}
      <nav
        aria-label="App"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-plum pb-[env(safe-area-inset-bottom)] text-plum-foreground md:hidden"
      >
        <ul className="mx-auto grid h-[3.75rem] max-w-md grid-cols-5">
          {NAV.filter((item) => item.phone).map(({ href, label, exact, icon: Icon }) => {
            const active = isActive(href, exact);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-full flex-col items-center justify-center gap-1 text-[10.5px] tracking-wide transition-colors",
                    active ? "text-gold" : "text-plum-muted active:text-plum-foreground",
                  )}
                >
                  {active && <span className="absolute inset-x-5 top-0 h-[2px] bg-gold" aria-hidden />}
                  <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2 : 1.6} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
