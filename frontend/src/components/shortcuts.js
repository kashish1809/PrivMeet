/**
 * Keyboard shortcuts for the Meetings, New Meeting and meeting pages.
 *
 * One rule for all of them: a shortcut never fires while the key means something else, such as
 * typing in a field, moving in a menu, or the tab list's own arrow keys. Ctrl/Cmd+K belongs to
 * the top bar, and no shortcut here uses a modifier key.
 */

import { useEffect, useRef } from "react";

/** What ShortcutsDialog lists, per page. */
export const SHORTCUTS = {
  list: [
    ["/", "Search"],
    ["n", "New meeting"],
    ["↑ ↓", "Move between meetings"],
    ["Enter", "Open the meeting"],
    ["?", "Show this list"],
  ],
  detail: [
    ["Space", "Play or pause (Transcript tab)"],
    ["← →", "Back or forward 10 seconds (Transcript tab)"],
    ["1 to 4", "Summary, Transcript, Action Items, Notes"],
    ["e", "Rename the meeting"],
    ["?", "Show this list"],
  ],
  new: [["?", "Show this list"]],
};

const TYPING = "input:not([type=checkbox]), textarea, select, [contenteditable]";
// These have arrow keys of their own.
const ARROWS = "[role=tab], [role=slider], [role=menu], [role=menuitem], input, audio";
// Space presses these, so it is theirs.
const SPACE = "button, a, input, summary, audio, [role=slider]";

function takenBy(key, target) {
  if (!(target instanceof Element)) return false;
  if (target.closest(TYPING)) return true;
  if (key.startsWith("Arrow")) return !!target.closest(ARROWS);
  if (key === " ") return !!target.closest(SPACE);
  return !!target.closest("[role=menu]");
}

/** useShortcuts({ n: () => ..., ArrowDown: () => ... }). Keys are KeyboardEvent.key values. */
export function useShortcuts(actions) {
  const current = useRef(actions);
  useEffect(() => {
    current.current = actions; // the newest closures, without re-adding the listener
  });

  useEffect(() => {
    function onKeyDown(e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.code === "Space" ? " " : e.key;
      const action = current.current[key];
      if (!action || takenBy(key, e.target)) return;
      if (document.querySelector("dialog[open]")) return; // a dialog is in front of the page
      // Holding a key repeats it: fine for moving, not for toggling or opening.
      if (e.repeat && !key.startsWith("Arrow")) return;
      e.preventDefault();
      action();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
