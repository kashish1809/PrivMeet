// One meeting row: icon tile, title, date, length, participants, status pill and kebab.
// Used by the Meetings list, Home's Recent Meetings and the search hits.

import { ExternalLink, FileText, MoreVertical, Trash2, Users } from "lucide-react";

import { useFeatures } from "../api";
import { Badge, Card, Checkbox, cx, focusRing, ProgressBar } from "../ui";
import DownloadMenu from "./DownloadMenu";
import { duration, isProcessing, minutes, participants, shortDate, statusBadge } from "../format";

/** Matches shown per row in search results (the API returns up to 100 across meetings). */
const MAX_HITS = 3;

/** Five or more people reads as a group call rather than a document. */
const GROUP_SIZE = 5;

/**
 * One meeting row, as "Recent Meetings" in the mockup: an icon tile, the title, the
 * "Oct 28, 2026 · 42 min · 4 participants" line, the status pill and a kebab. The title is
 * the link, so the menu button is never nested inside an anchor. With `onSelect` (select mode)
 * the row starts with a checkbox.
 */
export default function MeetingRow({ meeting, onDelete, selected, onSelect }) {
  const features = useFeatures();
  const people = participants(meeting);
  const processing = isProcessing(meeting);
  const TileIcon = people >= GROUP_SIZE ? Users : FileText;
  const meta = [shortDate(meeting.created), minutes(meeting.duration), people ? `${people} participants` : ""]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card className="px-4 py-3 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {onSelect && (
            <Checkbox
              checked={selected}
              onChange={(on) => onSelect(meeting.id, on)}
              label={`Select ${meeting.title}`}
              hideLabel
              className="mt-2"
            />
          )}
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-950 dark:text-primary-400">
            <TileIcon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <a
              href={`#/m/${meeting.id}`}
              data-meeting-link
              className={cx(
                "block truncate rounded text-sm font-medium text-zinc-900 hover:text-primary-700 dark:text-zinc-100 dark:hover:text-primary-300",
                focusRing,
              )}
            >
              {meeting.title}
            </a>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{meta}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {processing && (
            <span className="text-xs font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
              {meeting.progress}%
            </span>
          )}
          <Badge {...statusBadge(meeting)} />
          <DownloadMenu
            variant="kebab"
            label={`Actions for ${meeting.title}`}
            icon={MoreVertical}
            meeting={meeting}
            features={features}
            leading={[
              {
                label: "Open",
                icon: ExternalLink,
                onSelect: () => {
                  window.location.hash = `/m/${meeting.id}`;
                },
              },
            ]}
            trailing={[{ label: "Delete", icon: Trash2, danger: true, onSelect: () => onDelete(meeting) }]}
          />
        </div>
      </div>

      {processing && <ProgressBar value={meeting.progress} label={`${meeting.title} progress`} className="mt-3" />}

      {meeting.hits?.length > 0 && (
        <ul className="mt-2 flex flex-col gap-0.5 border-t border-zinc-100 pt-2 dark:border-zinc-800">
          {meeting.hits.slice(0, MAX_HITS).map((hit, i) => (
            <li key={i}>
              <a
                href={`#/m/${meeting.id}?t=${hit.start.toFixed(1)}`}
                className="flex gap-2 rounded px-1 py-0.5 text-xs text-zinc-600 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <span className="shrink-0 font-mono text-[11px] text-primary-600 dark:text-primary-400">
                  {duration(hit.start)}
                </span>
                <span className="truncate">{hit.text}</span>
              </a>
            </li>
          ))}
          {meeting.hits.length > MAX_HITS && (
            <li className="px-1 text-xs text-zinc-400 dark:text-zinc-500">
              +{meeting.hits.length - MAX_HITS} more matches in this meeting
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}
