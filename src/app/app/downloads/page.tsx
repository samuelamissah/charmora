"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";

import { useAppStore } from "@/lib/store/app-store";
import { useMounted } from "@/hooks/use-mounted";
import { formatBytes, formatDuration, formatRelativeTime } from "@/lib/utils";

export default function DownloadsPage() {
  const mounted = useMounted();
  const history = useAppStore((s) => s.history);
  const removeHistory = useAppStore((s) => s.removeHistory);
  const clearHistory = useAppStore((s) => s.clearHistory);
  const [confirming, setConfirming] = React.useState(false);

  const totalSeconds = history.reduce((sum, h) => sum + h.duration, 0);
  const totalBytes = history.reduce((sum, h) => sum + h.size, 0);

  const remove = (id: string) => {
    const item = history.find((h) => h.id === id);
    if (item?.objectUrl) URL.revokeObjectURL(item.objectUrl);
    removeHistory(id);
  };

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-[2.6rem] leading-[1.05] text-plum dark:text-foreground tracking-[-0.01em]">Downloads</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted-foreground">
        Audio you&apos;ve exported. The files themselves were saved to your downloads folder; this page can re-download
        them until you close the tab.
      </p>

      {!mounted ? (
        <div className="skeleton mt-10 h-40 rounded" />
      ) : history.length === 0 ? (
        <div className="mt-10 border-y border-border py-10">
          <p className="font-display text-xl">No exports yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Open a document in the{" "}
            <Link href="/app/workspace" className="link text-foreground">
              workspace
            </Link>{" "}
            and use the Export tab.
          </p>
        </div>
      ) : (
        <>
          <p className="mt-8 text-sm text-muted-foreground">
            {history.length} file{history.length === 1 ? "" : "s"} · {formatDuration(totalSeconds)} of audio ·{" "}
            {formatBytes(totalBytes)}
          </p>
          <table className="mt-3 w-full border-y border-border text-sm">
            <thead className="sr-only">
              <tr>
                <th>Format</th>
                <th>Name</th>
                <th>Details</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {history.map((item) => (
                <tr key={item.id} className="align-baseline">
                  <td className="w-12 py-3 font-mono text-[11px] uppercase text-muted-foreground">{item.exportFormat}</td>
                  <td className="max-w-0 py-3 pr-4">
                    <p className="truncate">{item.documentName}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {item.voiceName} · {formatDuration(item.duration)} · {formatBytes(item.size)} ·{" "}
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </td>
                  <td className="whitespace-nowrap py-3 text-right text-xs">
                    {item.objectUrl ? (
                      <a
                        href={item.objectUrl}
                        download={`${item.documentName.replace(/[\\/:*?"<>|]/g, "-")}.${item.exportFormat}`}
                        className="link mr-4 font-medium"
                      >
                        Download
                      </a>
                    ) : (
                      <span className="mr-4 text-muted-foreground" title="The file was saved when you made it.">
                        Saved earlier
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      className="link text-muted-foreground hover:text-foreground"
                      aria-label={`Remove ${item.documentName} from the list`}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 text-xs text-muted-foreground">
            {confirming ? (
              <span>
                Clear the whole list? Files already in your downloads folder are not touched.{" "}
                <button
                  type="button"
                  className="link font-medium text-destructive"
                  onClick={() => {
                    history.forEach((h) => h.objectUrl && URL.revokeObjectURL(h.objectUrl));
                    clearHistory();
                    setConfirming(false);
                    toast("List cleared");
                  }}
                >
                  Clear
                </button>{" "}
                ·{" "}
                <button type="button" className="link" onClick={() => setConfirming(false)}>
                  Keep it
                </button>
              </span>
            ) : (
              <button type="button" className="link hover:text-foreground" onClick={() => setConfirming(true)}>
                Clear this list
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
