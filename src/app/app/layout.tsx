"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, ShieldCheck } from "lucide-react";

import { AppSidebar } from "@/components/app/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { NarrationProvider } from "@/hooks/use-narration";
import { cn } from "@/lib/utils";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-secondary/25">
      <div className="mx-auto flex w-full max-w-[1600px]">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 border-r border-border/60 bg-background/70 backdrop-blur-xl lg:block">
          <AppSidebar />
        </aside>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="absolute left-0 top-0 h-full w-[264px] border-r border-border bg-background animate-fade-in">
              <AppSidebar onNavigate={() => setMobileOpen(false)} />
            </aside>
          </div>
        )}

        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 border-b border-border/60 glass">
            <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
              >
                <span className="flex flex-col gap-1">
                  <span className="block h-0.5 w-4 rounded bg-current" />
                  <span className="block h-0.5 w-4 rounded bg-current" />
                  <span className="block h-0.5 w-4 rounded bg-current" />
                </span>
              </Button>

              <div className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                <span>Private · processed on your device</span>
              </div>

              <div className="ml-auto flex items-center gap-2">
                <ThemeToggle />
                <Button asChild size="sm" variant="gradient">
                  <Link href="/app/workspace">
                    <Plus />
                    New conversion
                  </Link>
                </Button>
              </div>
            </div>
          </header>

          <main className={cn("flex-1 px-4 py-6 sm:px-6 sm:py-8")}>
            <NarrationProvider>{children}</NarrationProvider>
          </main>
        </div>
      </div>
    </div>
  );
}
