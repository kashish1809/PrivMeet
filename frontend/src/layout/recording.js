// Whether the Record / Live screen is capturing right now, read by the sidebar and the
// top bar to show the red recording pill.

import { useSyncExternalStore } from "react";

// Whether the Record / Live screen is capturing right now: session.js calls setRecording,
// and the sidebar and the top bar read it to show the red recording pill.
let recording = false;
const listeners = new Set();

export function setRecording(on) {
  recording = !!on;
  listeners.forEach((fn) => fn());
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const useRecording = () => useSyncExternalStore(subscribe, () => recording);
