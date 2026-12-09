// The meeting page's processing view: the pipeline steps, queue position, Cancel, Retry and
// "Notify me when it is ready".

import { useEffect, useState } from "react";
import { AlertTriangle, Bell, BellRing, Check, Circle, Loader2, RotateCcw, X } from "lucide-react";

import { duration, isProcessing } from "../format";
import { Button, Card, ConfirmDialog, cx, ProgressBar } from "../ui";
import { canNotify, isWatching, notifyWhenReady } from "./notifyWhenReady";

/** The pipeline in order, in the words the rest of the app uses (see ui/Badge.jsx). */
const STEPS = [
  ["queued", "Queued"],
  ["converting", "Converting"],
  ["transcribing", "Transcribing"],
  ["diarizing", "Finding speakers"],
  ["summarizing", "Summarizing"],
];

// When this tab first saw a meeting in a step, so leaving the page and coming back keeps counting.
// shortcut: lost on a reload, because the server does not report when a step started.
const firstSeen = new Map();

/** Seconds since this tab first saw the meeting in its current step. */
function useElapsed(meeting) {
  const [now, setNow] = useState(() => Date.now());
  const key = `${meeting.id} ${meeting.status}`;
  const working = isProcessing(meeting);

  useEffect(() => {
    if (!working) {
      // The run is over: a retry has to start counting from zero.
      for (const [status] of STEPS) firstSeen.delete(`${meeting.id} ${status}`);
      return;
    }
    if (!firstSeen.has(key)) firstSeen.set(key, Date.now());
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [key, working, meeting.id]);

  return Math.max(0, (now - (firstSeen.get(key) ?? now)) / 1000);
}

/** Asks for permission on the click, as browsers require, then says what will happen. */
function NotifyButton({ meeting }) {
  const [on, setOn] = useState(() => isWatching(meeting.id));
  const [refused, setRefused] = useState(false);

  async function ask() {
    const granted = await notifyWhenReady(meeting.id).catch(() => false);
    setOn(granted);
    setRefused(!granted);
  }

  if (refused) {
    return (
      <p role="status" className="text-xs text-zinc-500 dark:text-zinc-400">
        Notifications are blocked for PrivMeet. Allow them in the browser’s site settings.
      </p>
    );
  }
  return (
    <Button variant="secondary" size="sm" icon={on ? BellRing : Bell} disabled={on} onClick={ask}>
      {on ? "We will notify you" : "Notify me when it is ready"}
    </Button>
  );
}

function Failed({ meeting, onRetry }) {
  const cancelled = meeting.error === "Cancelled.";
  const noAudio = meeting.has_audio === false;
  return (
    <Card className="flex flex-wrap items-start justify-between gap-3 border-red-200 px-5 py-4 dark:border-red-900">
      <div className="flex min-w-0 items-start gap-3">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-red-700 dark:text-red-300">
            {cancelled ? "Processing was cancelled" : "Processing failed"}
          </h2>
          {!cancelled && (
            <p role="alert" className="mt-1 text-sm break-words text-red-700 dark:text-red-300">
              {meeting.error || "The worker stopped without saying why."}
            </p>
          )}
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {noAudio
              ? "The recording was deleted, so it cannot be processed again."
              : "Retry runs the whole pipeline again from the uploaded file."}
          </p>
        </div>
      </div>
      {!noAudio && (
        <Button variant="secondary" icon={RotateCcw} onClick={onRetry}>
          Retry
        </Button>
      )}
    </Card>
  );
}

/**
 * What the pipeline is doing, or why it stopped:
 * - processing: every step in order, the current one with its percentage and time so far.
 * - failed: the error and a Retry button.
 * - done: nothing at all.
 * `onCancel` is passed only when the server has the `cancel` flag.
 */
export default function ProcessingSteps({ meeting, onRetry, onCancel }) {
  const elapsed = useElapsed(meeting);
  const [asking, setAsking] = useState(false);
  const [cancelling, setCancelling] = useState(false); // asked for, but the stage has not stopped yet

  useEffect(() => setCancelling(false), [meeting.id, isProcessing(meeting)]);

  async function cancel() {
    setAsking(false);
    setCancelling(true);
    if (!(await onCancel())) setCancelling(false);
  }

  if (meeting.status === "failed") return <Failed meeting={meeting} onRetry={onRetry} />;
  if (!isProcessing(meeting)) return null;

  const at = STEPS.findIndex(([status]) => status === meeting.status);
  const label = STEPS[at]?.[1] || "Processing";
  const ahead = meeting.status === "queued" ? meeting.queue_position : null;

  return (
    <Card className="flex flex-col gap-3 px-5 py-4">
      <ol aria-label="Processing steps" className="flex flex-wrap gap-x-5 gap-y-2">
        {STEPS.map(([status, name], i) => {
          const state = i < at ? "done" : i === at ? "current" : "waiting";
          const Icon = { done: Check, current: Loader2, waiting: Circle }[state];
          return (
            <li
              key={status}
              aria-current={state === "current" ? "step" : undefined}
              className={cx(
                "flex items-center gap-1.5 text-sm",
                state === "current"
                  ? "font-semibold text-zinc-900 dark:text-zinc-100"
                  : state === "done"
                    ? "text-zinc-600 dark:text-zinc-300"
                    : "text-zinc-400 dark:text-zinc-500",
              )}
            >
              <Icon
                className={cx(
                  "size-4 shrink-0",
                  state !== "waiting" && "text-primary-600 dark:text-primary-400",
                  state === "current" && "motion-safe:animate-spin",
                )}
                aria-hidden="true"
              />
              {name}
              {state === "done" && <span className="sr-only">(finished)</span>}
            </li>
          );
        })}
      </ol>

      <ProgressBar value={meeting.progress} label={`${label} progress`} />

      <p className="flex flex-wrap gap-x-3 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
        <span>{Math.round(meeting.progress || 0)}%</span>
        <span>{duration(elapsed)} in this step</span>
        {typeof ahead === "number" && (
          <span>{ahead === 0 ? "Next in line" : `${ahead} ${ahead === 1 ? "meeting" : "meetings"} ahead`}</span>
        )}
      </p>

      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        The transcript and notes appear here as each step finishes.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {canNotify() && <NotifyButton key={meeting.id} meeting={meeting} />}
        {onCancel && (
          <Button variant="secondary" size="sm" icon={X} disabled={cancelling} onClick={() => setAsking(true)}>
            {cancelling ? "Cancelling…" : "Cancel"}
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={asking}
        title="Cancel processing?"
        confirmLabel="Cancel processing"
        onConfirm={cancel}
        onCancel={() => setAsking(false)}
      >
        PrivMeet stops working on “{meeting.title}”. The recording is kept, and Retry starts again from the beginning.
      </ConfirmDialog>
    </Card>
  );
}
