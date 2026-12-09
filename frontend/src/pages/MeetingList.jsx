// The Meetings page: search (from #/meetings?q=), filters, sort and select mode, day groups,
// rows and the 2 s poll while anything is processing.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ListChecks, Mic, Plus, SearchX } from "lucide-react";

import { deleteMeeting, exportUrl, getTags, useFeatures } from "../api";
import { navigate, useRoute } from "../App";
import BulkBar from "../components/BulkBar";
import ConnectionBanner from "../components/ConnectionBanner";
import { downloadFile } from "../components/DownloadMenu";
import ListFilters from "../components/ListFilters";
import MeetingRow from "../components/MeetingRow";
import { applyFilters, fetchMeetings, filtersHash, hasFilters, readFilters } from "../components/meetingFilters";
import { groupByDay } from "../components/meetingGroups";
import PageBoundary from "../components/PageBoundary";
import { useShortcuts } from "../components/shortcuts";
import ShortcutsDialog from "../components/ShortcutsDialog";
import { ListSkeleton } from "../components/Skeletons";
import { isProcessing } from "../format";
import { Button, Card, ConfirmDialog, EmptyState, SearchInput, toast } from "../ui";

const POLL_MS = 2000;

/**
 * "Meetings" screen: search, filters and sort, rows grouped by day, status badge with
 * progress, kebab actions and a 2 s poll while anything is still processing.
 *
 * Search, filters and sort live in the URL (`#/meetings?q=budget&status=ready`), because the
 * top bar's field (R1.5) navigates here with `q` instead of reaching into this page, and so a
 * reload or a bookmark keeps them.
 */
function List() {
  const { query: route } = useRoute();
  const features = useFeatures();

  const [meetings, setMeetings] = useState(null);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [filters, setFilters] = useState(() => readFilters(route));
  const [asked, setAsked] = useState(filters); // debounced: what the server was asked for
  const [tags, setTags] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [picked, setPicked] = useState(null); // select mode: a Set of ids; null = off
  const [confirmingBulk, setConfirmingBulk] = useState(false);
  const [busy, setBusy] = useState(false);

  // The URL is the source of truth when it changes from outside this page (the top bar, a
  // bookmark, back/forward): useRoute() makes a new `route` only then.
  useEffect(() => setFilters(readFilters(route)), [route]);

  // Our own changes go into the URL with replaceState, which fires no hashchange: one history
  // entry per keystroke would make the back button useless.
  function change(next) {
    setFilters(next);
    const hash = filtersHash(next);
    if (window.location.hash !== hash) window.history.replaceState(null, "", hash);
  }

  // 300 ms debounce: one request per pause, not one per key press.
  useEffect(() => {
    const timer = setTimeout(() => setAsked(filters), 300);
    return () => clearTimeout(timer);
  }, [filters]);

  const latest = useRef(0);
  const load = useCallback(() => {
    const ticket = ++latest.current; // an older, slower answer must not replace a newer one
    return fetchMeetings(asked, features)
      .then((data) => {
        if (ticket !== latest.current) return;
        setMeetings(data.meetings);
        setError("");
        setOffline(false);
      })
      .catch((e) => {
        if (ticket !== latest.current) return;
        setOffline(!!e.offline);
        setError(e.offline ? "" : e.message);
      });
  }, [asked, features]);

  const withTags = features.has("tags");
  useEffect(() => {
    if (!withTags) return;
    getTags()
      .then((data) => setTags(data.tags || []))
      .catch(() => setTags([])); // the list still works without the tag filter
  }, [withTags]);

  useEffect(() => {
    load();
  }, [load]);

  // Poll only while something is still processing; a finished list stops the timer.
  const processing = (meetings || []).some(isProcessing);
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [processing, load]);

  // DELETE also removes the audio file on disk, so ask first.
  const confirmDelete = async () => {
    const target = pendingDelete;
    setPendingDelete(null);
    if (!target) return;
    try {
      await deleteMeeting(target.id);
      setMeetings((list) => (list || []).filter((m) => m.id !== target.id));
    } catch (e) {
      setError(e.message);
    }
  };

  const search = filters.q.trim();
  const filtering = hasFilters(filters);
  const shown = useMemo(() => applyFilters(meetings || [], filters), [meetings, filters]);
  // Day headings only make sense in date order; the other sorts are one plain list.
  const groups = useMemo(() => {
    if (filters.sort === "longest" || filters.sort === "title") return shown.length ? [["", shown]] : [];
    const days = groupByDay(shown);
    return filters.sort === "oldest" ? days.reverse() : days;
  }, [shown, filters.sort]);

  // Only what is on screen: a filter change must not leave hidden meetings picked for deletion.
  const chosen = picked ? shown.filter((m) => picked.has(m.id)) : [];

  function pick(id, on) {
    setPicked((old) => {
      const next = new Set(old);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /** Run one request per meeting, in order; returns the ones that failed. */
  async function forEachChosen(action) {
    setBusy(true);
    const failed = [];
    for (const m of chosen) {
      try {
        await action(m);
      } catch {
        failed.push(m);
      }
    }
    setBusy(false);
    return failed;
  }

  async function deleteChosen() {
    setConfirmingBulk(false);
    const failed = await forEachChosen(async (m) => {
      await deleteMeeting(m.id);
      setMeetings((list) => (list || []).filter((row) => row.id !== m.id));
    });
    const done = chosen.length - failed.length;
    if (failed.length) toast(`${done} deleted, ${failed.length} could not be deleted.`, "red");
    else toast(`${done} ${done === 1 ? "meeting" : "meetings"} deleted`, "green");
    setPicked(failed.length ? new Set(failed.map((m) => m.id)) : null);
  }

  async function downloadChosen() {
    const failed = await forEachChosen((m) => downloadFile(exportUrl(m.id, "md"), m.title, "md"));
    if (failed.length) toast(`Could not download ${failed.map((m) => m.title).join(", ")}.`, "red");
  }

  // Rows are reached through their title links, so Enter opens one with no code of ours.
  function moveFocus(step) {
    const links = [...document.querySelectorAll("[data-meeting-link]")];
    const at = links.indexOf(document.activeElement);
    const next = at < 0 ? (step > 0 ? 0 : links.length - 1) : Math.min(Math.max(at + step, 0), links.length - 1);
    links[next]?.focus();
  }

  useShortcuts({
    "/": () => document.querySelector("[data-list-search] input")?.focus(),
    n: () => navigate("/new"),
    ArrowDown: () => moveFocus(1),
    ArrowUp: () => moveFocus(-1),
  });

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-4">
      <ConnectionBanner offline={offline} onRetry={load} />

      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Meetings</h1>
        <div className="flex items-center gap-2">
          {!picked && shown.length > 0 && (
            <Button variant="secondary" icon={ListChecks} onClick={() => setPicked(new Set())}>
              Select
            </Button>
          )}
          <Button icon={Plus} onClick={() => navigate("/new")}>New Meeting</Button>
        </div>
      </div>

      <div data-list-search>
        <SearchInput
          label="Search meetings"
          placeholder="Search meetings and transcripts…"
          value={filters.q}
          onChange={(e) => change({ ...filters, q: e.target.value })}
          className="w-full max-w-md"
        />
      </div>

      <ListFilters filters={filters} onChange={change} tags={withTags ? tags : null} />

      {picked && (
        <BulkBar
          count={chosen.length}
          total={shown.length}
          busy={busy}
          onAll={(on) => setPicked(new Set(on ? shown.map((m) => m.id) : []))}
          onDownload={downloadChosen}
          onDelete={() => setConfirmingBulk(true)}
          onDone={() => setPicked(null)}
        />
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      {meetings === null && !error && (
        <ListSkeleton />
      )}

      {meetings && !shown.length && !search && !filtering && (
        <Card>
          <EmptyState
            icon={Mic}
            title="No meetings yet"
            action={<Button onClick={() => navigate("/new")}>Add your first meeting</Button>}
          >
            Upload an audio or video file to get a transcript, speaker labels and notes.
          </EmptyState>
        </Card>
      )}

      {meetings && !shown.length && (search || filtering) && (
        <Card>
          <EmptyState icon={SearchX} title={search ? `No matches for “${search}”` : "No meetings match these filters"}>
            {filtering
              ? "Clear a filter to see more meetings."
              : "Searches run over meeting titles and transcript lines. Try a shorter word."}
          </EmptyState>
        </Card>
      )}

      {groups.map(([label, items]) => (
        <div key={label} className="flex flex-col gap-2">
          {label && (
            <h2 className="px-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
              {label}
            </h2>
          )}
          {items.map((m) => (
            <MeetingRow
              key={m.id}
              meeting={m}
              onDelete={setPendingDelete}
              selected={picked?.has(m.id)}
              onSelect={picked ? pick : undefined}
            />
          ))}
        </div>
      ))}

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete meeting?"
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      >
        “{pendingDelete?.title}” and its audio file will be removed. This cannot be undone.
      </ConfirmDialog>

      <ShortcutsDialog page="list" />

      <ConfirmDialog
        open={confirmingBulk}
        title={`Delete ${chosen.length} ${chosen.length === 1 ? "meeting" : "meetings"}?`}
        confirmLabel={`Delete ${chosen.length}`}
        onConfirm={deleteChosen}
        onCancel={() => setConfirmingBulk(false)}
      >
        {chosen.length === 1 ? `“${chosen[0].title}” and its` : "These meetings and their"} audio will be removed. This
        cannot be undone.
      </ConfirmDialog>
    </section>
  );
}

export default function MeetingList() {
  return (
    <PageBoundary>
      <List />
    </PageBoundary>
  );
}
