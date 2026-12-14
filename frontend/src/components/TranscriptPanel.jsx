// The Transcript tab: the player, speaker filter chips, the speaker-coloured segment list that
// follows playback, transcript search with match jumps, copy, and the Q&A box underneath.

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Copy, FileText, SearchX } from "lucide-react";

import { meetingAudioUrl } from "../api";
import { duration, isProcessing } from "../format";
import { Button, EmptyState, SearchInput, toast, Toggle } from "../ui";
import { mediaLength, mediaTime, seekMedia } from "./mediaClock";
import Player from "./Player";
import QABox from "./QABox";
import { copyText } from "./ShareMenu";
import { useShortcuts } from "./shortcuts";
import SpeakerFilter from "./SpeakerFilter";
import TranscriptRow from "./TranscriptRow";
import { lineText, nextSpeaker, speakerChoices, speakerKey, speakerName, transcriptText } from "./transcriptText";

const NONE = [];
const SKIP = 10; // seconds, like the player's own buttons

/** Index of the segment being played: the last one that starts at or before `time`. */
export function segmentAt(segments, time) {
  let found = -1;
  for (let i = 0; i < segments.length; i += 1) {
    if (segments[i].start <= time) found = i;
    else break;
  }
  return found;
}

/**
 * Transcript tab: the meeting's audio player over the transcript list.
 *
 * - The segment being played is highlighted and scrolled into view; "Follow playback"
 *   turns the scrolling off for someone reading further down.
 * - Clicking a line (or its timestamp) seeks there and starts playing. Space plays and
 *   pauses and the left and right arrows skip 10 s, unless the focus is somewhere that needs
 *   the key itself (a field, a button).
 * - The search box filters the list and highlights the matches in place; it does not
 *   hit the server, because the whole transcript is already in the meeting JSON.
 * - With `onEditLine(segmentId, patch)` each line can be edited or given to another speaker.
 * - QABox sits under the list, and its [mm:ss] citations seek this same player.
 */
export default function TranscriptPanel({ meeting, startAt = 0, onEditLine }) {
  const segments = meeting.segments || NONE;
  const audio = useRef(null);
  const list = useRef(null);
  const [time, setTime] = useState(startAt);
  const [playing, setPlaying] = useState(false);
  const [follow, setFollow] = useState(true);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(-1); // which match Enter last jumped to
  const [people, setPeople] = useState(() => new Set()); // speaker keys to show; empty = everyone

  // The server refuses edits while the pipeline may still rewrite the transcript.
  const editable = !!onEditLine && !isProcessing(meeting);
  const current = segmentAt(segments, time);

  /** Scroll one line into view, if the filters have not hidden it. */
  const showLine = (index) =>
    list.current?.querySelector(`[data-line="${index}"]`)?.scrollIntoView({ block: "nearest" });

  const seek = useCallback((seconds) => {
    const el = audio.current;
    if (!el) return;
    seekMedia(el, seconds);
    setTime(Math.max(0, seconds));
    el.play().catch(() => {}); // autoplay may be blocked until the user interacts
  }, []);

  // ?t=<seconds> from the hash: seek once the browser knows how long the file is.
  useEffect(() => {
    const el = audio.current;
    if (!el || !startAt) return;
    const jump = () => {
      // Capped by the real length: WebKitGTK's own guess can be a few seconds for a recording.
      const at = Math.min(startAt, mediaLength(el.duration, meeting.duration) || startAt);
      seekMedia(el, at);
      setTime(at);
    };
    if (el.readyState >= 1) jump();
    else el.addEventListener("loadedmetadata", jump, { once: true });
  }, [startAt]);

  // The player only exists on this tab, so its keys live here. useShortcuts() keeps them out of
  // the way of typing and of the player's own controls.
  useShortcuts({
    " ": () => {
      const el = audio.current;
      if (!el) return;
      if (el.paused) el.play().catch(() => {});
      else el.pause();
    },
    ArrowLeft: () => skip(-SKIP),
    ArrowRight: () => skip(SKIP),
  });

  function skip(by) {
    const el = audio.current;
    if (!el) return;
    const end = mediaLength(el.duration, meeting.duration) || Infinity;
    const at = Math.min(Math.max(0, mediaTime(el) + by), end);
    seekMedia(el, at);
    setTime(at);
  }

  // Keep the playing line in view, but never yank the list while the user scrolls it.
  useEffect(() => {
    if (!follow || current < 0) return;
    showLine(current);
  }, [current, follow]);

  const needle = useDeferredValue(query.trim()); // typing stays smooth while hundreds of lines re-filter
  const choices = useMemo(() => speakerChoices(meeting), [meeting]);
  const newSpeaker = useMemo(() => nextSpeaker(meeting), [meeting]);
  // A merge or an edit can remove a speaker whose chip was on; a chip nobody can see must not filter.
  const wanted = useMemo(() => new Set(choices.map((c) => c.key).filter((key) => people.has(key))), [choices, people]);
  const lines = useMemo(
    () =>
      segments
        .map((segment, index) => ({ segment, index }))
        .filter(({ segment }) => !wanted.size || wanted.has(speakerKey(segment.speaker))),
    [segments, wanted],
  );
  const matches = useMemo(() => {
    if (!needle) return null;
    const lower = needle.toLowerCase();
    return lines.filter(({ segment }) => segment.text.toLowerCase().includes(lower));
  }, [lines, needle]);
  const shown = matches ?? lines;

  /** Next (or previous) match, wrapping round at both ends. */
  function jump(step) {
    if (!matches?.length) return;
    const next = found < 0 ? (step > 0 ? 0 : matches.length - 1) : (found + step + matches.length) % matches.length;
    setFound(next);
    showLine(matches[next].index);
  }

  function togglePerson(key) {
    setFound(-1);
    setPeople((old) => {
      const next = new Set(old);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  const copy = useCallback((text, what) => {
    copyText(text)
      .then(() => toast(`Copied ${what}`, "green"))
      .catch(() => toast(`Could not copy ${what}. Select it and copy it by hand.`, "red"));
  }, []);
  const copyLine = useCallback((segment) => copy(lineText(meeting, segment), "the line"), [copy, meeting]);

  if (!segments.length) {
    return (
      <EmptyState icon={FileText} title="No transcript yet">
        {isProcessing(meeting)
          ? "The transcript appears here when processing finishes."
          : "This meeting has no transcript. Retry the pipeline from the banner above."}
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          label="Search transcript"
          placeholder="Search transcript…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setFound(-1);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            jump(e.shiftKey ? -1 : 1);
          }}
          className="min-w-48 flex-1"
        />
        <Button variant="secondary" size="sm" icon={Copy} onClick={() => copy(transcriptText(meeting), "the transcript")}>
          Copy all
        </Button>
        <Toggle checked={follow} onChange={setFollow} label="Follow playback" />
        <span className="hidden text-xs text-zinc-400 sm:inline dark:text-zinc-500">
          Space plays and pauses
        </span>
        <p aria-live="polite" className="text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
          {matches
            ? `${found >= 0 && matches.length ? `${found + 1} of ` : ""}${matches.length} ${matches.length === 1 ? "match" : "matches"}`
            : wanted.size > 0 && `${lines.length} of ${segments.length} lines`}
        </p>
        {matches?.length > 1 && (
          <span className="hidden text-xs text-zinc-400 sm:inline dark:text-zinc-500">
            Enter for the next, Shift+Enter for the previous
          </span>
        )}
      </div>

      <SpeakerFilter
        choices={choices}
        selected={wanted}
        onToggle={togglePerson}
        onClear={() => {
          setPeople(new Set());
          setFound(-1);
        }}
      />

      <Player
        audioRef={audio}
        src={meetingAudioUrl(meeting.id)}
        label={`Recording of ${meeting.title}`}
        missing={meeting.has_audio === false}
        durationHint={meeting.duration}
        onTime={setTime}
        onPlayingChange={setPlaying}
      />

      <ol
        ref={list}
        className="max-h-[min(32rem,70vh)] space-y-0.5 overflow-y-auto rounded-xl border border-zinc-200 p-1 dark:border-zinc-800"
        aria-label="Transcript"
      >
        {shown.map(({ segment, index }) => (
          <TranscriptRow
            key={segment.id ?? index}
            segment={segment}
            index={index}
            name={speakerName(meeting, segment.speaker)}
            query={needle}
            active={index === current}
            found={found >= 0 && matches?.[found]?.index === index}
            onSeek={seek}
            onCopy={copyLine}
            choices={choices}
            newSpeaker={newSpeaker}
            onSave={editable ? onEditLine : undefined}
          />
        ))}
      </ol>

      {matches && !matches.length && (
        <div className="flex items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">
          <SearchX className="size-4 shrink-0" aria-hidden="true" />
          No line {wanted.size ? "from these speakers " : ""}contains “{needle}”.
        </div>
      )}

      {/* The player above is the one QABox seeks; the prop keeps QABox's contract unchanged. */}
      <QABox meetingId={meeting.id} onSeek={seek} />
      <span className="sr-only" aria-live="polite">
        {playing && current >= 0 ? `Playing ${duration(segments[current].start)}` : ""}
      </span>
    </div>
  );
}
