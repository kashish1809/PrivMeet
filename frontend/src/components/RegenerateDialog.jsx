// The meeting page's "Regenerate summary" dialog, summary-only with `summarize`, full rerun without.

import { useCallback, useState } from "react";

import { retryMeeting, summarizeMeeting } from "../api";
import { Button, Modal } from "../ui";
import { TemplatePicker } from "./UploadOptions";

/** Can this meeting get a new summary on this server? */
export function canRegenerate(meeting, features) {
  if (features.has("summarize")) return meeting.segments?.length > 0;
  return meeting.has_audio !== false; // the older way reads the recording again
}

/**
 * "Regenerate summary". With the `summarize` flag only the summary step runs, on the stored
 * transcript, with a note template to choose. Without it the only way is the whole pipeline
 * again, and the dialog says so. `onStarted` runs once the server has taken the request.
 */
export default function RegenerateDialog({ open, meeting, features, onClose, onStarted }) {
  const [template, setTemplate] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const summaryOnly = features.has("summarize");

  const close = useCallback(() => {
    setError("");
    onClose();
  }, [onClose]);

  async function start() {
    setSending(true);
    setError("");
    try {
      await (summaryOnly ? summarizeMeeting(meeting.id, template) : retryMeeting(meeting.id));
      close();
      onStarted();
    } catch (e) {
      setError(e.message || "Could not start.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Regenerate summary"
      footer={
        <>
          <Button variant="secondary" disabled={sending} onClick={close}>
            Cancel
          </Button>
          <Button disabled={sending} onClick={start}>
            {sending ? "Starting…" : summaryOnly ? "Regenerate" : "Process again"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p>
          {summaryOnly
            ? "The summary, key points and action items are written again from the transcript. Changes you made to the action items are replaced. The transcript and your notes stay."
            : "This server cannot rewrite only the summary. The whole recording is transcribed again, which can take a long time, and replaces the transcript, the summary and the action items."}
        </p>
        {summaryOnly && features.has("templates") && (
          <TemplatePicker value={template} onChange={setTemplate} wanted={meeting.template || ""} disabled={sending} />
        )}
        {error && (
          <p role="alert" className="text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
