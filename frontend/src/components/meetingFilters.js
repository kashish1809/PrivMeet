/**
 * The Meetings list's search, filters and sort: how they live in the address, what is sent
 * to the server, and the same rules applied to the rows in the browser.
 *
 * The rules always run in the browser. With the `filters` / `tags` flags the server narrows
 * the list first, which matters because it sends at most 200 rows.
 */

import { api } from "../api";
import { isProcessing } from "../format";

export const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "processing", label: "Processing" },
  { value: "ready", label: "Ready" },
  { value: "failed", label: "Failed" },
];

export const DATE_OPTIONS = [
  { value: "", label: "Any date" },
  { value: "today", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "custom", label: "Custom range" },
];

export const SORT_OPTIONS = [
  { value: "", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "longest", label: "Longest" },
  { value: "title", label: "Title" },
];

const KEYS = ["q", "status", "date", "from", "to", "tag", "sort"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const known = (options, value) => (options.some((o) => o.value === value) ? value : "");

/** The address -> { q, status, date, from, to, tag, sort }. Anything unknown becomes "". */
export function readFilters(query) {
  const get = (key) => query.get(key) || "";
  return {
    q: get("q"),
    status: known(STATUS_OPTIONS, get("status")),
    date: known(DATE_OPTIONS, get("date")),
    from: DAY.test(get("from")) ? get("from") : "",
    to: DAY.test(get("to")) ? get("to") : "",
    tag: get("tag"),
    sort: known(SORT_OPTIONS, get("sort")),
  };
}

/** The same thing back as a hash, leaving out what is not set. */
export function filtersHash(filters) {
  const query = new URLSearchParams();
  for (const key of KEYS) {
    const value = (filters[key] || "").trim();
    const unused = (key === "from" || key === "to") && filters.date !== "custom";
    if (value && !unused) query.set(key, value);
  }
  const text = query.toString();
  return text ? `#/meetings?${text}` : "#/meetings";
}

export const hasFilters = (f) => !!(f.status || f.tag || f.date);

/** Midnight at the start of a local day: "2026-10-28" -> Date, or null. */
function localDay(text) {
  if (!DAY.test(text)) return null;
  const [y, m, d] = text.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** The chosen dates as [start, end) in the visitor's own days; null means open. */
export function dateRange(filters, now = new Date()) {
  const midnight = (back) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  if (filters.date === "today") return [midnight(0), null];
  if (filters.date === "7") return [midnight(6), null];
  if (filters.date === "30") return [midnight(29), null];
  if (filters.date === "custom") {
    const end = localDay(filters.to);
    if (end) end.setDate(end.getDate() + 1); // "to" includes that whole day
    return [localDay(filters.from), end];
  }
  return [null, null];
}

/** The rows that match, in the chosen order. */
export function applyFilters(meetings, filters, now = new Date()) {
  const [start, end] = dateRange(filters, now);
  const tag = filters.tag.toLowerCase();
  const rows = meetings.filter((m) => {
    const created = new Date(m.created);
    if (filters.status === "processing" && !isProcessing(m)) return false;
    if (filters.status === "ready" && m.status !== "done") return false;
    if (filters.status === "failed" && m.status !== "failed") return false;
    if (start && created < start) return false;
    if (end && created >= end) return false;
    if (tag && !(m.tags || []).some((t) => t.toLowerCase() === tag)) return false;
    return true;
  });
  const age = (m) => new Date(m.created).getTime();
  const order = {
    "": (a, b) => age(b) - age(a),
    oldest: (a, b) => age(a) - age(b),
    longest: (a, b) => (b.duration || 0) - (a.duration || 0),
    title: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }),
  }[filters.sort];
  return rows.sort(order);
}

/**
 * GET /api/meetings/ with whatever this server can narrow by. Its dates are UTC days, so the
 * range is sent as the UTC days that cover it and applyFilters() cuts it exactly.
 */
export function fetchMeetings(filters, features) {
  const query = new URLSearchParams();
  if (filters.q.trim()) query.set("q", filters.q.trim());
  if (features.has("filters")) {
    const [start, end] = dateRange(filters);
    if (filters.status) query.set("status", filters.status);
    if (start) query.set("from", start.toISOString().slice(0, 10));
    if (end) query.set("to", end.toISOString().slice(0, 10));
  }
  if (features.has("tags") && filters.tag) query.set("tag", filters.tag);
  const text = query.toString();
  return api(`/api/meetings/${text ? `?${text}` : ""}`);
}
