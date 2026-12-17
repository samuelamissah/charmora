"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  AudioLines,
  BookOpen,
  Clock,
  Download,
  FileText,
  Mic2,
  Sparkles,
  Upload,
  Wallet,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useAppStore } from "@/lib/store/app-store";
import { useMounted } from "@/hooks/use-mounted";
import { formatDuration, formatRelativeTime } from "@/lib/utils";
import { KOKORO_VOICE_OPTIONS } from "@/lib/tts/voices";

export default function DashboardPage() {
  const mounted = useMounted();
  const history = useAppStore((s) => s.history);
  const document = useAppStore((s) => s.document);
  const readingProgress = useAppStore((s) => s.readingProgress);

  const totalSeconds = history.reduce((sum, h) => sum + h.duration, 0);
  const totalWords = document?.wordCount ?? 0;

  const stats = [
    {
      label: "Conversions",
      value: history.length.toString(),
      hint: "Audio files generated",
      icon: AudioLines,
    },
    {
      label: "Audio generated",
      value: formatDuration(totalSeconds),
      hint: "Across all exports",
      icon: Clock,
    },
    {
      label: "Cost to date",
      value: "$0.00",
      hint: "Local synthesis, no API fees",
      icon: Wallet,
    },
    {
      label: "Voices available",
      value: KOKORO_VOICE_OPTIONS.length.toString(),
      hint: "Across 9 languages",
      icon: Mic2,
    },
  ];

  const recent = history.slice(0, 5);
  const progressEntries = Object.values(readingProgress)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 3);

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-border/70 bg-card p-7 sm:p-9">
        <div className="pointer-events-none absolute inset-0 -z-0 aurora opacity-70" />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <Badge variant="outline" className="mb-3 border-primary/30 bg-primary/5 text-primary">
              <Sparkles className="h-3 w-3" /> Zero-cost workspace
            </Badge>
            <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Welcome back to Doc2Voice
            </h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
              Drop a document into the workspace and hear it read aloud with natural, locally
              synthesised voices. No uploads, no accounts, no limits.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button asChild variant="gradient">
              <Link href="/app/workspace">
                <Upload />
                Convert a document
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/app/voices">
                <Mic2 />
                Explore voices
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, hint, icon: Icon }) => (
          <Card key={label} className="overflow-hidden">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {label}
                </span>
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-primary">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-display text-2xl font-extrabold tracking-tight">{value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Recent conversions */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Recent conversions</CardTitle>
            <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
              <Link href="/app/downloads">
                View all <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {!mounted ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skeleton h-14 rounded-xl" />
                ))}
              </div>
            ) : recent.length === 0 ? (
              <EmptyState
                icon={Download}
                title="No conversions yet"
                body="Generated audio files will appear here, ready to re-download."
                cta={{ href: "/app/workspace", label: "Create your first audiobook" }}
              />
            ) : (
              recent.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-border/60 bg-background/50 p-3 transition-colors hover:border-primary/30"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent font-display text-[10px] font-bold uppercase text-primary">
                    {item.exportFormat}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.documentName}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.voiceName} · {formatDuration(item.duration)} ·{" "}
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                  {item.objectUrl ? (
                    <Button asChild size="icon-sm" variant="ghost">
                      <a href={item.objectUrl} download>
                        <Download className="h-4 w-4" />
                      </a>
                    </Button>
                  ) : (
                    <Badge variant="secondary" className="shrink-0">
                      session
                    </Badge>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Continue / quick facts */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Continue listening</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {progressEntries.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Reading positions are saved automatically as you listen, and restored here.
                </p>
              ) : (
                progressEntries.map((entry) => (
                  <div key={entry.documentId} className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate font-medium">{entry.documentName}</span>
                      <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                        {Math.round(entry.ratio * 100)}%
                      </span>
                    </div>
                    <Progress value={entry.ratio * 100} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Current document</CardTitle>
            </CardHeader>
            <CardContent>
              {document ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-lg bg-accent">
                      <FileText className="h-5 w-5 text-primary" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{document.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {document.format.toUpperCase()} · {document.chapters.length} chapters ·{" "}
                        {totalWords.toLocaleString()} words
                      </p>
                    </div>
                  </div>
                  <Button asChild variant="outline" size="sm" className="w-full">
                    <Link href="/app/workspace">
                      <BookOpen />
                      Open in workspace
                    </Link>
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nothing loaded yet. Your most recent document will appear here.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  body,
  cta,
}: {
  icon: typeof Download;
  title: string;
  body: string;
  cta: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-border bg-background/40 px-6 py-10 text-center">
      <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-accent text-primary">
        <Icon className="h-5 w-5" />
      </span>
      <p className="font-display text-sm font-semibold">{title}</p>
      <p className="mt-1 max-w-xs text-xs text-muted-foreground">{body}</p>
      <Button asChild size="sm" variant="outline" className="mt-4">
        <Link href={cta.href}>{cta.label}</Link>
      </Button>
    </div>
  );
}
