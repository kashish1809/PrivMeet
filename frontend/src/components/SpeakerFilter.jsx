// The speaker chips above the transcript in TranscriptPanel that narrow it to some people.

import { Avatar, cx, focusRing } from "../ui";

/**
 * Chips above the transcript: pick one or more people and only their lines stay. Nothing
 * picked means everyone, so there is no "All" state to get out of step.
 *   choices: speakerChoices(meeting), selected: Set of keys, onToggle(key), onClear()
 */
export default function SpeakerFilter({ choices, selected, onToggle, onClear }) {
  if (choices.length < 2) return null; // one voice: nothing to filter
  return (
    <div role="group" aria-label="Filter by speaker" className="flex flex-wrap items-center gap-2">
      {choices.map((choice) => {
        const on = selected.has(choice.key);
        return (
          <button
            key={choice.key}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(choice.key)}
            className={cx(
              "inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-1 text-xs font-medium transition-colors",
              on
                ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950 dark:text-primary-300"
                : "border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800",
              focusRing,
            )}
          >
            <Avatar name={choice.name} colorKey={choice.speaker ?? "?"} size="sm" />
            {choice.name}
          </button>
        );
      })}
      {selected.size > 0 && (
        <button
          type="button"
          onClick={onClear}
          className={cx("rounded px-1 text-xs font-medium text-primary-700 hover:underline dark:text-primary-300", focusRing)}
        >
          Show everyone
        </button>
      )}
    </div>
  );
}
