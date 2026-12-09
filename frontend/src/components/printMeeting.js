/**
 * "Print / Save as PDF": a plain paper version of the meeting in a hidden frame, handed to
 * the browser's print dialog. Dark text on white whatever the theme.
 *
 * Every piece of meeting text goes in through textContent, never innerHTML: a transcript
 * can contain anything, including markup.
 */

import { duration, minutes, shortDate } from "../format";
import { speakerChoices, speakerName } from "./transcriptText";

const CSS = `
  @page { margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #111; background: #fff; font: 11pt/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; overflow-wrap: anywhere; }
  h1 { margin: 0 0 2mm; font-size: 20pt; line-height: 1.25; }
  h2 { margin: 8mm 0 2mm; font-size: 13pt; break-after: avoid; }
  p { margin: 0 0 2mm; orphans: 3; widows: 3; }
  .meta { color: #444; }
  .keep-lines { white-space: pre-wrap; }
  ul { margin: 0; padding-left: 6mm; }
  li { margin-bottom: 1mm; break-inside: avoid; }
  table { width: calc(100% - 0.6mm); border-collapse: collapse; } /* room for the outer border */
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td { padding: 1.5mm 2mm; border: 0.3mm solid #bbb; text-align: left; vertical-align: top; }
  .line { margin-bottom: 2.5mm; break-inside: avoid; }
  .who { font-weight: 600; }
  .time { color: #444; font-variant-numeric: tabular-nums; }
`;

/** Fill `doc` with the meeting. Empty sections are left out. */
export function buildPrintDocument(doc, meeting) {
  const add = (parent, tag, text, className) => {
    const el = doc.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    parent.appendChild(el);
    return el;
  };
  const list = (items) => {
    const ul = add(doc.body, "ul");
    for (const item of items) add(ul, "li", item);
  };

  doc.title = meeting.title;
  doc.documentElement.lang = meeting.language || "en";
  add(doc.head, "style", CSS);

  add(doc.body, "h1", meeting.title);
  const people = speakerChoices(meeting).filter((c) => c.key !== "none");
  add(doc.body, "p", [shortDate(meeting.created), minutes(meeting.duration)].filter(Boolean).join(" · "), "meta");
  if (people.length) add(doc.body, "p", `Participants: ${people.map((c) => c.name).join(", ")}`, "meta");

  if (meeting.summary?.trim()) {
    add(doc.body, "h2", "Summary");
    add(doc.body, "p", meeting.summary.trim(), "keep-lines");
  }

  const points = (meeting.decisions || []).map((d) => String(d).trim()).filter(Boolean);
  if (points.length) {
    add(doc.body, "h2", "Key points");
    list(points);
  }

  const actions = (meeting.action_items || []).filter((item) => (item.task || "").trim());
  if (actions.length) {
    add(doc.body, "h2", "Action items");
    const table = add(doc.body, "table");
    const head = add(add(table, "thead"), "tr");
    for (const name of ["Done", "Task", "Owner", "Due"]) add(head, "th", name);
    const body = add(table, "tbody");
    for (const item of actions) {
      const row = add(body, "tr");
      for (const value of [item.done ? "Yes" : "No", item.task, item.owner || "", item.due || ""]) add(row, "td", value);
    }
  }

  if (meeting.notes?.trim()) {
    add(doc.body, "h2", "Notes");
    add(doc.body, "p", meeting.notes.trim(), "keep-lines");
  }

  if (meeting.segments?.length) {
    add(doc.body, "h2", "Transcript");
    for (const segment of meeting.segments) {
      const line = add(doc.body, "p", undefined, "line");
      add(line, "span", `[${duration(segment.start)}] `, "time");
      add(line, "span", `${speakerName(meeting, segment.speaker)}: `, "who");
      add(line, "span", segment.text);
    }
  }
}

/** Build the document in a hidden frame and open the print dialog on it. */
export function printMeeting(meeting) {
  document.getElementById("pm-print")?.remove(); // an earlier one, if the browser never said it was done
  const frame = document.createElement("iframe");
  frame.id = "pm-print";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  // Off screen, not display:none: Firefox prints nothing from a frame that is not laid out.
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:800px;height:600px;border:0";
  document.body.appendChild(frame);

  const win = frame.contentWindow;
  buildPrintDocument(win.document, meeting);

  // Browsers suggest the page's title as the file name, so lend it the meeting's while printing.
  const title = document.title;
  document.title = meeting.title;
  win.addEventListener("afterprint", () => {
    document.title = title;
    setTimeout(() => frame.remove(), 1000); // removing it inside the event cancels Chrome's job
  });
  win.focus();
  win.print();
}
