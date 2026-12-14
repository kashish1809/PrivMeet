// The drop area on New Meeting: drag or pick one audio or video file, checked against the
// allowed extensions before it is uploaded.

import { useRef, useState } from "react";
import { Upload } from "lucide-react";

import { cx, focusRing } from "../ui";

/** Mirrors ALLOWED_EXT in native/server/src/meetings.rs, so a bad pick fails here, not after a long upload. */
export const ALLOWED_EXT = [".mp3", ".wav", ".mp4", ".m4a", ".webm", ".ogg", ".opus", ".flac", ".mkv", ".mov"];

const ACCEPT = ALLOWED_EXT.join(",");

/** "4.2 MB" — one decimal, no dependency. */
export function fileSize(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** i;
  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

/** Extension of a File, lowercased. "" when the name has no dot. */
export function extensionOf(name = "") {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

/** Null when the file is acceptable, else the message to show. */
export function checkFile(file) {
  if (!file) return "Pick an audio or video file first.";
  const ext = extensionOf(file.name);
  if (!ALLOWED_EXT.includes(ext)) {
    return `${ext || "That file type"} is not supported. Use ${ALLOWED_EXT.join(", ")}.`;
  }
  return null;
}

/**
 * Drag-and-drop plus file picker for meeting files, one or many at once. The dashed area is a
 * button, so a keyboard user reaches it with Tab and opens the picker with Enter or Space;
 * dropping is an extra, never the only way in. `onSelect` gets an array of Files; the list
 * of what was picked is UploadQueue's job. `compact` is the small version shown above it.
 */
export default function UploadDropzone({ onSelect, disabled, compact }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  function pick(files) {
    const next = Array.from(files || []);
    if (next.length) onSelect(next);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    depth.current = 0;
    if (disabled) return;
    pick(e.dataTransfer?.files);
  }

  // dragenter/dragleave fire for every child element, so count them instead of toggling.
  const depth = useRef(0);
  const dragProps = {
    onDragEnter: (e) => {
      e.preventDefault();
      if (disabled) return;
      depth.current += 1;
      setDragging(true);
    },
    onDragOver: (e) => {
      e.preventDefault(); // without this the browser opens the file instead of dropping it
    },
    onDragLeave: (e) => {
      e.preventDefault();
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(false);
    },
    onDrop,
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      multiple
      accept={ACCEPT}
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      // Reached through the drop-zone button; the name is for checkers that look at it alone.
      aria-label="Choose audio or video files"
      onChange={(e) => {
        pick(e.target.files);
        e.target.value = ""; // picking the same file twice must still fire onChange
      }}
    />
  );

  return (
    <div {...dragProps}>
      {input}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        className={cx(
          "flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 text-center transition-colors disabled:opacity-60",
          compact ? "py-4" : "py-10",
          dragging
            ? "border-primary-500 bg-primary-50 dark:bg-primary-950/40"
            : "border-zinc-200 bg-zinc-50/60 hover:border-primary-400 hover:bg-primary-50/40 dark:border-zinc-700 dark:bg-zinc-900/40 dark:hover:border-primary-600 dark:hover:bg-primary-950/20",
          focusRing,
        )}
      >
        {!compact && (
          <span className="flex size-11 items-center justify-center rounded-full bg-white text-primary-600 shadow-sm dark:bg-zinc-800 dark:text-primary-400">
            <Upload className="size-5" aria-hidden="true" />
          </span>
        )}
        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
          {dragging ? "Drop to add" : compact ? "Add more files" : "Drag and drop audio or video files"}
        </span>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          or press Enter to choose · mp3, wav, m4a, mp4, webm, mkv, mov and more
        </span>
      </button>
    </div>
  );
}
