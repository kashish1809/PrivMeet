// The recording's clock for the player and the transcript: where the file's own time starts,
// and how long it really is. Browser recordings (MediaRecorder WebM) carry neither.

/** Seconds a file's clock is ahead of the transcript's. Chromium starts some recordings at
 *  1100.93 s instead of 0; below half a second it is ordinary encoder delay, not an offset. */
const OFFSET_MIN = 0.5;

/** Read the offset once the file's start is known, the first time anyone asks. */
function offset(el) {
  if (el.dataset.offset === undefined && el.readyState >= 1) {
    el.dataset.offset = String(el.currentTime > OFFSET_MIN ? el.currentTime : 0);
  }
  return Number(el.dataset.offset) || 0;
}

/** A new file has its own clock: forget the old offset when the source changes. */
export function resetClock(el) {
  delete el.dataset.offset;
}

/** Where playback is, in transcript seconds. */
export function mediaTime(el) {
  return Math.max(0, el.currentTime - offset(el));
}

/** Seek to transcript seconds. */
export function seekMedia(el, seconds) {
  el.currentTime = Math.max(0, seconds) + offset(el);
}

/**
 * The length to show and seek within. The server measured the file, so a shorter answer from
 * the browser is a guess from what it has read so far (WebKitGTK does this with recordings
 * that carry no length), and Infinity is no answer at all.
 */
export function mediaLength(elementDuration, serverDuration) {
  const element = Number.isFinite(elementDuration) && elementDuration > 0 ? elementDuration : 0;
  return Math.max(element, serverDuration > 0 ? serverDuration : 0);
}

/** The browser gives a length, but well short of the server's: it cannot seek past what it
 *  has played, and the player should use the server's converted copy instead. */
export function guessingLength(elementDuration, serverDuration) {
  return Number.isFinite(elementDuration) && serverDuration > 0 && elementDuration < serverDuration * 0.9;
}
