import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Mic, Plus, SearchX } from "lucide-react";

import { deleteMeeting, getTags, useFeatures } from "../api";
import { navigate, useRoute } from "../App";
import ListFilters from "../components/ListFilters";
import MeetingRow from "../components/MeetingRow";
import { applyFilters, fetchMeetings, filtersHash, hasFilters, readFilters } from "../components/meetingFilters";
import { groupByDay } from "../components/meetingGroups";
import { isProcessing } from "../format";
import { Button, Card, ConfirmDialog, EmptyState, SearchInput } from "../ui";

const POLL_MS = 2000;

/**
 * "Meetings" screen: search, filters and sort, rows grouped by day, status badge with
 * progress, kebab actions and a 2 s poll while anything is still processing.
 *
 * Search, filters and sort live in the URL (`#/meetings?q=budget&status=ready`), because the
 * top bar's field (R1.5) navigates here with `q` instead of reaching into this page, and so a
 * reload or a bookmark keeps them.
 */
export default function MeetingList() {
  const { query: route } = useRoute();
  const features = useFeatures();

  const [meetings, setMeetings] = useState(null);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState(() => readFilters(route));
  const [asked, setAsked] = useState(filters); // debounced: what the server was asked for
  const [tags, setTags] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);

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
      })
      .catch((e) => ticket === latest.current && setError(e.message));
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

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Meetings</h1>
        <Button icon={Plus} onClick={() => navigate("/new")}>New Meeting</Button>
      </div>

      <SearchInput
        label="Search meetings"
        placeholder="Search meetings and transcripts…"
        value={filters.q}
        onChange={(e) => change({ ...filters, q: e.target.value })}
        className="w-full max-w-md"
      />

      <ListFilters filters={filters} onChange={change} tags={withTags ? tags : null} />

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      {meetings === null && !error && (
        <p className="px-1 py-6 text-sm text-zinc-500 dark:text-zinc-400">Loading meetings…</p>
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
            <MeetingRow key={m.id} meeting={m} onDelete={setPendingDelete} />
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
    </section>
  );
}
