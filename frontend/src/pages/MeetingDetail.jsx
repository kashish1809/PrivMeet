// The meeting page: header, the Summary / Transcript / Action Items / Notes tabs, the
// right column, the 2 s poll while processing, and Retry when a run fails.

import { useCallback, useEffect, useId, useState } from "react";
import { SearchX } from "lucide-react";
import { cancelMeeting, deleteMeeting, getMeeting, patchMeeting, patchSegment, retryMeeting, useFeatures } from "../api";
import { isProcessing } from "../format";
import { Button, Card, ConfirmDialog, EmptyState, Tabs, tabPanelProps } from "../ui";
import { navigate, useRoute } from "../App";
import ActionItemsPanel from "../components/ActionItemsPanel";
import ConnectionBanner from "../components/ConnectionBanner";
import MeetingHeader from "../components/MeetingHeader";
import NotesTab from "../components/NotesTab";
import PageBoundary from "../components/PageBoundary";
import ParticipantsCard from "../components/ParticipantsCard";
import ProcessingSteps from "../components/ProcessingSteps";
import RegenerateDialog, { canRegenerate } from "../components/RegenerateDialog";
import { useShortcuts } from "../components/shortcuts";
import ShortcutsDialog from "../components/ShortcutsDialog";
import { DetailSkeleton } from "../components/Skeletons";
import SummaryPanel from "../components/SummaryPanel";
import TranscriptPanel from "../components/TranscriptPanel";

const POLL_MS = 2000;

const TABS = [
  { value: "summary", label: "Summary" },
  { value: "transcript", label: "Transcript" },
  { value: "actions", label: "Action Items" },
  { value: "notes", label: "Notes" },
];

/**
 * Meeting detail, laid out like docs/ui/mockup.webp: breadcrumb and Share/Download, the
 * logo tile and title, then Summary | Transcript | Action Items | Notes with the compact
 * action items and the participants in the right column.
 *
 * The page polls every 2 s while the pipeline works. `?t=<seconds>` opens the Transcript
 * tab and seeks there.
 */
function Detail({ id }) {
  const { query } = useRoute();
  const features = useFeatures();
  const [meeting, setMeeting] = useState(null);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState("summary");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const tabsId = useId();

  const startAt = Math.max(0, Number(query.get("t")) || 0);

  const load = useCallback(() => {
    getMeeting(id)
      .then((m) => {
        setMeeting(m);
        setError("");
        setOffline(false);
      })
      .catch((e) => {
        setOffline(!!e.offline);
        setMissing(e.status === 404);
        setError(e.offline ? "" : e.message);
      });
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Poll every 2 s only while the pipeline is still working (AGENTS.md project rules).
  useEffect(() => {
    if (!isProcessing(meeting)) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [meeting?.status, load]);

  // ?t= means "show me this moment", so it wins over whichever tab was open.
  useEffect(() => {
    if (startAt) setTab("transcript");
  }, [startAt, id]);

  const onSave = useCallback(
    async (patch) => {
      const updated = await patchMeeting(id, patch);
      setMeeting(updated);
      return updated;
    },
    [id],
  );

  /** Save one transcript line. Throws the server's reason, which the line itself shows. */
  const onEditLine = useCallback(
    async (segmentId, patch) => {
      const line = await patchSegment(segmentId, patch);
      setMeeting((m) => ({ ...m, segments: m.segments.map((s) => (s.id === line.id ? { ...s, ...line } : s)) }));
      if ("speaker" in patch) load(); // the header's participant count comes from the server
    },
    [load],
  );

  /** True once the server has taken the request; the stage itself may take a few seconds to stop. */
  async function cancel() {
    try {
      await cancelMeeting(id);
      load();
      return true;
    } catch (e) {
      setError(e.message || "Could not cancel this meeting.");
      return false;
    }
  }

  const closeRegenerate = useCallback(() => setRegenerating(false), []);

  useShortcuts(Object.fromEntries(TABS.map((t, i) => [String(i + 1), () => setTab(t.value)])));

  async function removeMeeting() {
    setConfirmingDelete(false);
    try {
      await deleteMeeting(id);
      navigate("/meetings");
    } catch (e) {
      setError(e.message || "Could not delete this meeting.");
    }
  }

  if (missing) {
    return (
      <Card className="mx-auto max-w-3xl">
        <EmptyState
          icon={SearchX}
          title="Meeting not found"
          action={<Button onClick={() => navigate("/meetings")}>Go to Meetings</Button>}
        >
          It may have been deleted, or the link is wrong.
        </EmptyState>
      </Card>
    );
  }

  if (error && !meeting) {
    return (
      <div className="mx-auto max-w-3xl">
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
        <Button className="mt-4" variant="secondary" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="flex flex-col gap-4">
        <ConnectionBanner offline={offline} onRetry={load} />
        <DetailSkeleton />
      </div>
    );
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <ConnectionBanner offline={offline} onRetry={load} />

      <MeetingHeader
        meeting={meeting}
        onRename={(title) => onSave({ title })}
        onDelete={() => setConfirmingDelete(true)}
        onRegenerate={
          !isProcessing(meeting) && canRegenerate(meeting, features) ? () => setRegenerating(true) : undefined
        }
      />

      {/* A failed rename, retry or delete has to be visible, not only a failed first load. */}
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      )}

      <ProcessingSteps
        meeting={meeting}
        onRetry={() => retryMeeting(id).then(load).catch((e) => setError(e.message))}
        onCancel={features.has("cancel") ? cancel : undefined}
      />

      {/* A new summary that failed leaves the meeting finished, with the reason in `error`. */}
      {meeting.status === "done" && meeting.error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {meeting.error} The earlier notes are still here.
        </p>
      )}

      {/* Phones: the four labels do not fit, so they scroll sideways instead of wrapping. */}
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          id={tabsId}
          tabs={TABS}
          value={tab}
          onChange={setTab}
          label="Meeting sections"
          className="min-w-max"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div {...tabPanelProps(tabsId, tab)} className="min-w-0">
          {tab === "summary" && <SummaryPanel meeting={meeting} onSave={onSave} />}

          {tab === "transcript" && (
            <Card className="px-4 py-4 sm:px-5">
              <TranscriptPanel
                meeting={meeting}
                startAt={startAt}
                onEditLine={features.has("transcript-edit") ? onEditLine : undefined}
              />
            </Card>
          )}

          {tab === "actions" && <ActionItemsPanel meeting={meeting} onSave={onSave} />}

          {tab === "notes" && <NotesTab meeting={meeting} onSave={onSave} features={features} />}
        </div>

        <aside className="flex flex-col gap-4">
          <ActionItemsPanel meeting={meeting} onSave={onSave} compact />

          <ParticipantsCard meeting={meeting} onSave={onSave} features={features} />
        </aside>
      </div>

      <RegenerateDialog
        open={regenerating}
        meeting={meeting}
        features={features}
        onClose={closeRegenerate}
        onStarted={() => {
          setTab("summary");
          load(); // the status is now "processing", which starts the 2 s poll again
        }}
      />

      <ShortcutsDialog page="detail" />

      <ConfirmDialog
        open={confirmingDelete}
        title="Delete meeting?"
        confirmLabel="Delete"
        onConfirm={removeMeeting}
        onCancel={() => setConfirmingDelete(false)}
      >
        “{meeting.title}” and its audio file will be removed. This cannot be undone.
      </ConfirmDialog>
    </section>
  );
}

export default function MeetingDetail({ id }) {
  // The key gives every meeting a fresh page, so nothing of the last one can linger.
  return (
    <PageBoundary key={id}>
      <Detail id={id} />
    </PageBoundary>
  );
}
