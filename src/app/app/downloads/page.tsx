"use client";

import * as React from "react";
import Link from "next/link";
import { Download, FileAudio, History, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAppStore } from "@/lib/store/app-store";
import { useMounted } from "@/hooks/use-mounted";
import { formatBytes, formatDuration, formatRelativeTime } from "@/lib/utils";


export default function DownloadsPage() {
  const mounted = useMounted();
  const history = useAppStore((s) => s.history);
  const removeHistory = useAppStore((s) => s.removeHistory);
  const clearHistory = useAppStore((s) => s.clearHistory);

  const totalSeconds = history.reduce((sum, h) => sum + h.duration, 0);
  const totalBytes = history.reduce((sum, h) => sum + h.size, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Downloads</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your conversion history. Files are generated on this device — re-download any of them
            while the session is open.
          </p>
        </div>
        {mounted && history.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              clearHistory();
              toast.info("History cleared");
            }}
          >
            <Trash2 className="h-4 w-4" />
            Clear history
          </Button>
        )}
      </div>

      {mounted && history.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Files generated" value={history.length.toString()} icon={FileAudio} />
          <StatCard label="Total audio" value={formatDuration(totalSeconds)} icon={History} />
          <StatCard label="Total size" value={formatBytes(totalBytes)} icon={Download} />
        </div>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Conversion history</CardTitle>
          <Badge variant="secondary" className="font-normal">
            {history.length} item{history.length === 1 ? "" : "s"}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-2">
          {!mounted ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-16 rounded-xl" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-border bg-background/40 px-6 py-14 text-center">
              <span className="mb-3 grid h-12 w-12 place-items-center rounded-xl bg-accent text-primary">
                <Download className="h-5 w-5" />
              </span>
              <p className="font-display text-sm font-semibold">No conversions yet</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Convert a document in the workspace and your generated audiobook files will be
                listed here.
              </p>
              <Button asChild size="sm" variant="gradient" className="mt-4">
                <Link href="/app/workspace">
                  <Upload />
                  Open workspace
                </Link>
              </Button>
            </div>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl border border-border/60 bg-background/50 p-3 transition-colors hover:border-primary/30"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-accent font-display text-[10px] font-bold uppercase text-primary">
                  {item.exportFormat}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.documentName}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <Badge variant="outline" className="h-5 px-1.5 py-0 font-normal uppercase">
                      {item.format}
                    </Badge>
                    <span>{item.voiceName}</span>
                    <span>·</span>
                    <span>{formatDuration(item.duration)}</span>
                    <span>·</span>
                    <span>{formatBytes(item.size)}</span>
                    <span>·</span>
                    <span>{formatRelativeTime(item.createdAt)}</span>
                  </p>
                </div>
                {item.objectUrl ? (
                  <Button asChild size="sm" variant="outline">
                    <a href={item.objectUrl} download={`${item.documentName}.${item.exportFormat}`}>
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  </Button>
                ) : (
                  <Badge variant="secondary" className="shrink-0 font-normal">
                    session only
                  </Badge>
                )}
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Remove from history"
                  onClick={() => removeHistory(item.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        Audio is generated locally and never leaves your device. Clearing your browser storage
        removes this history permanently.
      </p>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof Download;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-primary">
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <p className="font-display text-xl font-extrabold tracking-tight">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}
