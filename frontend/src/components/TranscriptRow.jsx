// One line of the transcript in TranscriptPanel: play from it, copy it, edit it or move it.

import { memo, useState } from "react";
import { Copy, Pencil } from "lucide-react";

import { duration } from "../format";
import { Avatar, Button, cx, focusRing, IconButton, Select, Textarea } from "../ui";
import { speakerKey } from "./transcriptText";

const MAX_TEXT = 2000; // what the server accepts for one line

/** Split text around the query so matches can be wrapped in <mark> without innerHTML. */
export function highlighted(text, query) {
  if (!query) return text;
  const lower = text.toLowerCase();
  const needle = query.toLowerCase();
  const parts = [];
  let at = 0;
  for (;;) {
    const i = lower.indexOf(needle, at);
    if (i === -1) break;
    if (i > at) parts.push(text.slice(at, i));
    // primary-*, never amber-*: the theme remap (R1.1) only knows zinc, primary and the
    // Badge tones, so a fixed amber highlight would be the one thing that ignores the theme.
    parts.push(
      <mark key={i} className="rounded bg-primary-200/70 text-inherit dark:bg-primary-500/30">
        {text.slice(i, i + needle.length)}
      </mark>,
    );
    at = i + needle.length;
  }
  if (!parts.length) return text;
  parts.push(text.slice(at));
  return parts;
}

/** The form that replaces a line while it is edited. */
function LineEditor({ segment, start, choices, newSpeaker, onSubmit, onCancel }) {
  const [text, setText] = useState(start.text);
  const [speaker, setSpeaker] = useState(start.speaker);
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e?.preventDefault();
    if (saving || !text.trim()) return;
    setSaving(true);
    await onSubmit({ text: text.trim(), speaker });
    setSaving(false);
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          submit(e);
        }
      }}
      className="flex flex-col gap-2 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/60"
    >
      <Textarea
        label={`Text at ${duration(segment.start)}`}
        value={text}
        rows={3}
        maxLength={MAX_TEXT}
        autoFocus
        disabled={saving}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex flex-wrap items-end gap-2">
        <Select
          label="Speaker"
          value={speaker}
          disabled={saving}
          onChange={(e) => setSpeaker(e.target.value)}
          options={[
            ...choices.map((c) => ({ value: c.key, label: c.name })),
            { value: String(newSpeaker), label: `New person (Speaker ${newSpeaker + 1})` },
          ]}
          className="min-w-44 flex-1"
        />
        <Button variant="secondary" size="sm" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={saving || !text.trim()}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

/**
 * One transcript line: click it to play from there, copy it, and (when the page passes
 * `onSave`) edit its text or give it to another speaker.
 *
 * Memoised, because the panel re-renders several times a second while audio plays and a
 * long meeting has hundreds of these. Every prop has to stay the same between those renders.
 */
function TranscriptRow({ segment, index, name, query, active, found, choices, newSpeaker, onSeek, onCopy, onSave }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [unsaved, setUnsaved] = useState(null); // an edit the server refused, kept for another try

  async function submit(next) {
    const patch = {};
    if (next.text !== segment.text) patch.text = next.text;
    if (next.speaker !== speakerKey(segment.speaker)) patch.speaker = next.speaker === "none" ? null : Number(next.speaker);
    if (Object.keys(patch).length) {
      try {
        await onSave(segment.id, patch);
      } catch (e) {
        setUnsaved(next);
        setError(e.message || "Could not save this line.");
        setEditing(false); // the old text is back on screen; Edit reopens with what was typed
        return;
      }
    }
    setUnsaved(null);
    setError("");
    setEditing(false);
  }

  return (
    <li data-line={index} className={cx("group relative rounded-lg", found && "ring-2 ring-primary-500/60")}>
      {editing ? (
        <LineEditor
          segment={segment}
          start={unsaved || { text: segment.text, speaker: speakerKey(segment.speaker) }}
          choices={choices}
          newSpeaker={newSpeaker}
          onSubmit={submit}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          <button
            type="button"
            onClick={() => onSeek(segment.start)}
            aria-current={active ? "true" : undefined}
            className={cx(
              "flex w-full items-start gap-3 rounded-lg px-2 py-2 pr-20 text-left transition-colors",
              active ? "bg-primary-50 dark:bg-primary-950/60" : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60",
              focusRing,
            )}
          >
            <Avatar name={name} colorKey={segment.speaker ?? "?"} size="sm" className="mt-0.5" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline gap-2">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">{name}</span>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums dark:text-zinc-500">
                  {duration(segment.start)}
                </span>
              </span>
              <span className="mt-0.5 block text-sm text-zinc-700 dark:text-zinc-300">
                {highlighted(segment.text, query)}
              </span>
            </span>
          </button>

          {/* Beside the line, not inside it: a button cannot hold another button. Always shown
              on touch screens, where there is no hover to reveal them. */}
          <span className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
            <IconButton icon={Copy} label={`Copy the line at ${duration(segment.start)}`} size="sm" onClick={() => onCopy(segment)} />
            {onSave && (
              <IconButton icon={Pencil} label={`Edit the line at ${duration(segment.start)}`} size="sm" onClick={() => setEditing(true)} />
            )}
          </span>
        </>
      )}

      {error && !editing && (
        <p role="alert" className="px-2 pb-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </li>
  );
}

export default memo(TranscriptRow);
