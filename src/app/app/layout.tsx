"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Wordmark } from "@/components/wordmark";
import { InstallButton } from "@/components/pwa";
import { NarrationProvider } from "@/hooks/use-narration";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/app/workspace", label: "Listen" },
  { href: "/app", label: "Library", exact: true },
  { href: "/app/voices", label: "Voices" },
  { href: "/app/downloads", label: "Downloads" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 bg-plum pt-[env(safe-area-inset-top)] text-plum-foreground">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-10 px-4 sm:px-8">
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
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-md text-plum-muted hover:bg-white/10 hover:text-plum-foreground md:hidden"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open && (
          <nav className="border-t border-white/10 px-4 py-2 md:hidden" aria-label="App">
            {NAV.map(({ href, label, exact }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "block py-2.5 text-[15px]",
                  isActive(href, exact) ? "text-gold" : "text-plum-muted",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1320px] animate-rise px-4 py-8 sm:px-8 sm:py-12">
        <NarrationProvider>{children}</NarrationProvider>
      </main>
    </div>
  );
}
