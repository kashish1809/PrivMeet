// The Meetings page's filter row: status, date range, tag and sort, kept in the hash query.

import { Button, Input, Select } from "../ui";
import { DATE_OPTIONS, hasFilters, SORT_OPTIONS, STATUS_OPTIONS } from "./meetingFilters";

/** Status, date, tag and sort for the Meetings list. `tags` is null without the `tags` flag. */
export default function ListFilters({ filters, onChange, tags }) {
  const set = (key) => (e) => onChange({ ...filters, [key]: e.target.value });
  // A tag from a bookmark may be gone from the server; it has to stay visible to be cleared.
  const names = (tags || []).map((t) => t.name);
  const tagOptions = [
    { value: "", label: "All tags" },
    ...(tags || []).map((t) => ({ value: t.name, label: `${t.name} (${t.count})` })),
    ...(filters.tag && !names.includes(filters.tag) ? [{ value: filters.tag, label: filters.tag }] : []),
  ];

  return (
    <div className="flex flex-wrap items-end gap-3">
      <Select label="Status" className="w-36" value={filters.status} onChange={set("status")} options={STATUS_OPTIONS} />
      <Select label="Date" className="w-40" value={filters.date} onChange={set("date")} options={DATE_OPTIONS} />
      {filters.date === "custom" && (
        <>
          <Input label="From" type="date" className="w-40" value={filters.from} max={filters.to || undefined} onChange={set("from")} />
          <Input label="To" type="date" className="w-40" value={filters.to} min={filters.from || undefined} onChange={set("to")} />
        </>
      )}
      {tags && <Select label="Tag" className="w-40" value={filters.tag} onChange={set("tag")} options={tagOptions} />}
      <Select label="Sort" className="w-32" value={filters.sort} onChange={set("sort")} options={SORT_OPTIONS} />
      {hasFilters(filters) && (
        <Button
          variant="ghost"
          onClick={() => onChange({ ...filters, status: "", date: "", from: "", to: "", tag: "" })}
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}
