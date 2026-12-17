"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Wordmark } from "@/components/wordmark";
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
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-8 px-4 sm:px-6">
          <Link href="/" aria-label="Chamora home">
            <Wordmark />
          </Link>

          <nav className="hidden h-full items-stretch gap-6 md:flex" aria-label="App">
            {NAV.map(({ href, label, exact }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(href, exact) ? "page" : undefined}
                className={cn(
                  "-mb-px flex items-center border-b-2 text-sm transition-colors",
                  isActive(href, exact)
                    ? "border-foreground font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <span className="mr-3 hidden text-xs text-muted-foreground lg:inline">
              Files stay in this browser
            </span>
            <ThemeToggle />
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open && (
          <nav className="border-t border-border px-4 py-2 md:hidden" aria-label="App">
            {NAV.map(({ href, label, exact }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "block py-2.5 text-[15px]",
                  isActive(href, exact) ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1320px] px-4 py-8 sm:px-6 sm:py-10">
        <NarrationProvider>{children}</NarrationProvider>
      </main>
    </div>
  );
}
