/**
 * "Notify me when it is ready": one browser notification when a meeting finishes or fails.
 *
 * It polls on its own instead of relying on the meeting page, so it still arrives after the
 * user moves to another page or another tab. Closing PrivMeet ends it.
 */

import { getMeeting } from "../api";
import { isProcessing } from "../format";

const POLL_MS = 5000; // the page itself polls every 2 s; this only has to notice the end
const watching = new Set();

export const canNotify = () => typeof Notification !== "undefined";
export const isWatching = (id) => watching.has(id);

function announce(meeting) {
  const failed = meeting.status === "failed";
  const note = new Notification(failed ? "Processing failed" : "Your meeting is ready", {
    body: meeting.title,
    tag: `privmeet-${meeting.id}`, // a second one for the same meeting replaces the first
  });
  note.onclick = () => {
    window.focus();
    window.location.hash = `/m/${meeting.id}`;
    note.close();
  };
}

function watch(id) {
  watching.add(id);
  const timer = setInterval(async () => {
    let meeting;
    try {
      meeting = await getMeeting(id);
    } catch (e) {
      // A server that is restarting comes back; a meeting that was deleted never does.
      if (e.message !== "Not found.") return;
    }
    if (meeting && isProcessing(meeting)) return;
    clearInterval(timer);
    // Two slow answers can overlap; only the first one may announce.
    if (watching.delete(id) && meeting) announce(meeting);
  }, POLL_MS);
}

/** Ask for permission (this has to run from a click) and start watching. Resolves to false when refused. */
export async function notifyWhenReady(id) {
  const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (permission !== "granted") return false;
  if (!watching.has(id)) watch(id);
  return true;
}
