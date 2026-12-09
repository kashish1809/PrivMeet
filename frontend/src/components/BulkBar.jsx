// Select mode's bar on the Meetings page: the count picked, Select all, Download and Delete.

import { Download, Trash2, X } from "lucide-react";

import { Button, Card, Checkbox } from "../ui";

/** The bar above the list in select mode: how many are picked, and what to do with them. */
export default function BulkBar({ count, total, busy, onAll, onDownload, onDelete, onDone }) {
  return (
    <Card className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
      <Checkbox checked={total > 0 && count === total} disabled={busy || !total} onChange={onAll} label="Select all" />
      <p aria-live="polite" className="text-sm text-zinc-600 dark:text-zinc-300">
        {count} selected
      </p>
      <span className="flex-1" />
      <Button variant="secondary" size="sm" icon={Download} disabled={busy || !count} onClick={onDownload}>
        Download
      </Button>
      <Button variant="danger" size="sm" icon={Trash2} disabled={busy || !count} onClick={onDelete}>
        Delete
      </Button>
      <Button variant="ghost" size="sm" icon={X} disabled={busy} onClick={onDone}>
        Done
      </Button>
    </Card>
  );
}
