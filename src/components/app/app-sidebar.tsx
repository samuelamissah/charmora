"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Download,
  LayoutDashboard,
  Mic2,
  MonitorPlay,
  Upload,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

const NAV = [
  { href: "/app", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/app/workspace", label: "Workspace", icon: Upload },
  { href: "/app/voices", label: "Voices", icon: Mic2 },
  { href: "/app/downloads", label: "Downloads", icon: Download },
];

export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col gap-2 p-4">
      <Link href="/" className="mb-2 px-2 py-1" onClick={onNavigate}>
        <span className="font-display text-2xl font-bold tracking-tight">
          Chamora<span className="text-primary">.</span>
        </span>
      </Link>

      <nav className="flex flex-col gap-1">
        {NAV.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                active
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <Icon className={cn("h-[18px] w-[18px]", active && "text-primary")} />
              {label}
              {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-3">
        <div className="rounded-lg border border-border bg-card p-4">
          <Badge variant="secondary" className="mb-2">On this device</Badge>
          <p className="font-display text-[13px] font-semibold">Kokoro-82M</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Neural speech runs on your device. Nothing is uploaded, ever.
          </p>
          <Link
            href="/app/workspace"
            onClick={onNavigate}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <MonitorPlay className="h-3.5 w-3.5" />
            Open workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
