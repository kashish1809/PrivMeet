// New Meeting's file queue: one row per picked file with its progress, error and Retry.

import { AlertTriangle, CheckCircle2, FileAudio, RotateCcw, X } from "lucide-react";

import { Button, IconButton, ProgressBar } from "../ui";
import { fileSize } from "./UploadDropzone";

const ICONS = { done: CheckCircle2, failed: AlertTriangle };

/** What the second line of a row says. */
function detail(item) {
  const size = fileSize(item.file.size);
  if (item.status === "uploading") {
    return item.progress < 1
      ? `${fileSize(item.file.size * item.progress)} of ${size} · ${Math.round(item.progress * 100)}%`
      : "Uploaded, starting the pipeline…";
  }
  if (item.status === "done") return `${size} · Uploaded`;
  return size;
}

/**
 * The picked files, uploaded one after another. Each row has its own progress bar; a file
 * that failed stays with its error and a Retry button, unless retrying cannot help (a file
 * type PrivMeet does not take).
 *   items: [{ id, file, status: "waiting" | "uploading" | "done" | "failed", progress, error, final }]
 */
export default function UploadQueue({ items, busy, onRetry, onRemove }) {
  return (
    <ul aria-label="Files to upload" className="flex flex-col gap-2">
      {items.map((item) => {
        const Icon = ICONS[item.status] || FileAudio;
        return (
          <li
            key={item.id}
            className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-700 dark:bg-zinc-900/60"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-950 dark:text-primary-400">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{item.file.name}</p>
                <p className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">{detail(item)}</p>
              </div>
              {item.status === "failed" && !item.final && (
                <Button variant="secondary" size="sm" icon={RotateCcw} disabled={busy} onClick={() => onRetry(item.id)}>
                  Retry
                </Button>
              )}
              {item.status !== "done" && item.status !== "uploading" && (
                <IconButton icon={X} label={`Remove ${item.file.name}`} size="sm" disabled={busy} onClick={() => onRemove(item.id)} />
              )}
            </div>
            {item.status === "uploading" && <ProgressBar value={item.progress * 100} label={`Uploading ${item.file.name}`} />}
            {item.error && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-300">
                {item.error}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
