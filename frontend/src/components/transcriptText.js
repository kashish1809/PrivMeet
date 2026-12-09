/** What a transcript line is called and how it is copied, for the Transcript tab. */

import { duration } from "../format";

/** The saved name, else "Speaker 3"; a line with no speaker at all is just "Speaker". */
export function speakerName(meeting, speaker) {
  if (speaker === null || speaker === undefined) return "Speaker";
  return meeting?.speaker_names?.[speaker] || `Speaker ${speaker + 1}`;
}

/** "[12:05] Rohan: We ship on Friday." */
export function lineText(meeting, segment) {
  return `[${duration(segment.start)}] ${speakerName(meeting, segment.speaker)}: ${segment.text}`;
}

/** Every line of the meeting, one per row. */
export function transcriptText(meeting) {
  return (meeting?.segments || []).map((segment) => lineText(meeting, segment)).join("\n");
}

/** The value a filter chip or a <select> uses for a speaker; null is a speaker too here. */
export const speakerKey = (speaker) => (speaker === null || speaker === undefined ? "none" : String(speaker));

/** Who can be picked in this meeting, in order of first appearance: [{ key, speaker, name }]. */
export function speakerChoices(meeting) {
  const seen = new Map();
  for (const { speaker } of meeting?.segments || []) {
    const key = speakerKey(speaker);
    if (!seen.has(key)) {
      seen.set(key, { key, speaker: speaker ?? null, name: key === "none" ? "No speaker" : speakerName(meeting, speaker) });
    }
  }
  return [...seen.values()];
}

/** The number the server accepts for "a new person": one after every number in use. */
export function nextSpeaker(meeting) {
  const used = [
    ...(meeting?.segments || []).map((s) => s.speaker ?? -1),
    ...Object.keys(meeting?.speaker_names || {}).map(Number),
  ].filter(Number.isFinite);
  return Math.max(-1, ...used) + 1;
}
