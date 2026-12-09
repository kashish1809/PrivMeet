// The ? dialog on the meeting pages that lists their keyboard shortcuts.

import { useState } from "react";

import { Modal } from "../ui";
import { SHORTCUTS, useShortcuts } from "./shortcuts";

/** Press ? to see a page's shortcuts. <ShortcutsDialog page="list" /> */
export default function ShortcutsDialog({ page }) {
  const [open, setOpen] = useState(false);
  useShortcuts({ "?": () => setOpen(true) });

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Keyboard shortcuts">
      <dl className="flex flex-col gap-2">
        {SHORTCUTS[page].map(([keys, what]) => (
          <div key={keys} className="flex items-baseline justify-between gap-4">
            <dt>
              <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100">
                {keys}
              </kbd>
            </dt>
            <dd className="text-right">{what}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
