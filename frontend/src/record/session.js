/**
 * The recorder lives here, outside React, so a recording keeps running when the user opens
 * another page (the sidebar shows the red dot through layout/recording.js) and is still there
 * when they come back to #/record.
 *
 * State is one plain object replaced on every change; pages read it with useRecordSession().
 */
import { useSyncExternalStore } from "react";

import { upload } from "../api";
import { setRecording } from "../layout/recording";
import { createMixer } from "./mixer";
import { KEYS, formatTitle, readPrefs, writePref } from "./prefs";

// What we ask MediaRecorder for, best first. WebKitGTK and Safari only do MP4.
const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
const VIDEO_TYPES = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];

function pickType(types) {
  if (typeof MediaRecorder === "undefined") return null;
  return types.find((t) => MediaRecorder.isTypeSupported?.(t)) ?? "";
}

/** File extension the backend accepts for a recorder MIME type. */
export function extensionFor(type, video) {
  if (type.startsWith("audio/ogg")) return ".ogg";
  if (type.includes("mp4")) return video ? ".mp4" : ".m4a";
  return ".webm";
}

/**
 * WebKitGTK: the Linux desktop app's webview (and GNOME Web). Its screen sharing gives
 * video only, never a tab's or the system's sound, so the recorder adds the computer's
 * sound from an input instead (systemAudioInput). The desktop app starts WebKit with
 * GStreamer's GL elements off; with them on, sharing and the camera crashed the page.
 */
const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
export const webkitGtk = /Linux/.test(ua) && /AppleWebKit/.test(ua) && !/Chrome|Chromium|Android/.test(ua);

function defaultTitle(now = new Date()) {
  return formatTitle(readPrefs().titleFormat, now); // Settings -> General -> Default title
}

function initial() {
  const prefs = readPrefs();
  return {
    // idle -> recording <-> paused -> stopped -> uploading -> (navigates away) ; stopped also on upload error
    phase: "idle",
    elapsed: 0, // ms recorded, pauses excluded
    startedAt: null, // Date of the first Start, for the header
    mic: { status: "off", error: "", deviceId: prefs.mic, devices: [] }, // off | asking | on | error
    muted: false,
    camera: { on: false, stream: null, error: "", wanted: prefs.camera },
    // system: the share's sound comes from the computer's output, not from the share itself
    share: { stream: null, hasAudio: false, system: false, retry: false, error: "", supported: !!navigator.mediaDevices?.getDisplayMedia },
    systemAudio: prefs.systemAudio,
    noise: prefs.noise, // reduce background noise on the microphone
    videoRecorded: false, // decided at Start: camera on then = a video file
    direct: false, // true when the audio engine would not start and the mic is recorded as is
    blob: null, // the finished recording, kept until the upload succeeds
    progress: 0,
    uploadError: "",
    title: defaultTitle(),
    notes: "",
    tags: [],
    supported: typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
  };
}

let state = initial();
const listeners = new Set();

function set(patch) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  setRecording(state.phase === "recording" || state.phase === "paused");
  listeners.forEach((fn) => fn());
}

export function useRecordSession() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
}

// Resources that are not state: the audio graph, raw streams, the recorder and its chunks.
let mixer = null;
let micStream = null;
let recorder = null;
let chunks = [];
let tick = null;
let runStart = 0; // performance.now() when the current recording run (not paused) began
let banked = 0; // ms recorded in earlier runs
let micAsk = 0; // bumped by every openMic/release, so a late getUserMedia answer is dropped
let cameraBusy = false; // a camera request is in flight: ignore more clicks
let starting = false; // start() is waiting for the audio engine: ignore more clicks
let watchdog = null;

export function getMixer() {
  if (!mixer) {
    mixer = createMixer();
    mixer.setNoiseReduction(state.noise);
  }
  return mixer;
}

export function setNoise(on) {
  writePref(KEYS.noise, on);
  getMixer().setNoiseReduction(on);
  set({ noise: on });
}

const stopTracks = (stream) => stream?.getTracks().forEach((t) => t.stop());

function mediaError(e, what) {
  if (e?.name === "NotAllowedError" || e?.name === "SecurityError")
    return `${what} access was blocked. Allow it for this site in the browser's address bar, then try again.`;
  if (e?.name === "NotFoundError" || e?.name === "OverconstrainedError") return `No ${what.toLowerCase()} was found.`;
  if (e?.name === "NotReadableError") return `The ${what.toLowerCase()} is in use by another app.`;
  return `${what} could not start: ${e?.message || e}`;
}

async function listDevices() {
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    const mics = all
      .filter((d) => d.kind === "audioinput")
      .map((d, i) => ({ value: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
    set((s) => ({ mic: { ...s.mic, devices: mics } }));
  } catch {
    // device list is a nicety; the default mic still works
  }
}

/**
 * Try to wake the audio engine and remember whether it runs. On a page click it starts in
 * every browser; when it still will not (no audio output in the webview), `direct` turns on
 * and the page explains why the meters are flat.
 */
export async function checkEngine() {
  const running = await getMixer().resume();
  if (state.phase === "idle" && state.direct === running) set({ direct: !running });
  return running;
}

/** Open (or re-open with another device) the microphone and plug it into the mixer. */
export async function openMic(deviceId = state.mic.deviceId) {
  if (!state.supported) return;
  const ask = ++micAsk;
  set((s) => ({ mic: { ...s.mic, status: "asking", error: "", deviceId } }));
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: true,
        noiseSuppression: true,
      },
    });
    if (ask !== micAsk) {
      // The page was left (or the mic re-opened) while the browser was asking: let go.
      stopTracks(stream);
      return;
    }
    stopTracks(micStream);
    micStream = stream;
    getMixer().setMic(stream);
    getMixer().setMuted(state.muted);
    set((s) => ({ mic: { ...s.mic, status: "on", error: "" } }));
    listDevices(); // labels only appear once permission is granted
  } catch (e) {
    if (ask !== micAsk) return;
    if (deviceId && e?.name === "OverconstrainedError") {
      // The saved device is gone (headset unplugged): fall back to the default one.
      writePref(KEYS.mic, "");
      return openMic("");
    }
    set((s) => ({ mic: { ...s.mic, status: "error", error: mediaError(e, "Microphone") } }));
  }
}

export function setMicDevice(deviceId) {
  writePref(KEYS.mic, deviceId);
  return openMic(deviceId);
}

export function toggleMute() {
  const muted = !state.muted;
  getMixer().setMuted(muted);
  // Without the audio engine the raw mic track is recorded, so mute the track itself.
  if (state.direct) micStream?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  set({ muted });
}

export async function toggleCamera() {
  if (state.camera.on) {
    if (state.videoRecorded) {
      // The recording has a video track: black it out instead of ending the track,
      // which would end the video part of the file.
      state.camera.stream?.getVideoTracks().forEach((t) => (t.enabled = false));
    } else {
      stopTracks(state.camera.stream);
    }
    set((s) => ({ camera: { ...s.camera, on: false, stream: s.videoRecorded ? s.camera.stream : null } }));
    return;
  }
  if (state.videoRecorded && state.camera.stream) {
    state.camera.stream.getVideoTracks().forEach((t) => (t.enabled = true));
    set((s) => ({ camera: { ...s.camera, on: true } }));
    return;
  }
  if (cameraBusy) return; // a slow camera: a second click would open (and leak) a second stream
  cameraBusy = true;
  try {
    // Ask for 360p at 15 fps, as "ideal" only: a low-end CPU keeps up, and an ideal can never
    // make a camera refuse. A hard limit did: a webcam that offers only 30 fps answered
    // "max: 24" with OverconstrainedError in WebKitGTK, shown as "No camera was found".
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15 } },
      });
    } catch (e) {
      if (e?.name !== "OverconstrainedError") throw e;
      stream = await navigator.mediaDevices.getUserMedia({ video: true }); // whatever it offers
    }
    set((s) => ({ camera: { ...s.camera, on: true, stream, error: "" } }));
  } catch (e) {
    set((s) => ({ camera: { ...s.camera, on: false, error: mediaError(e, "Camera") } }));
  } finally {
    cameraBusy = false;
  }
}

let systemStream = null; // the computer's sound, opened while a share without its own audio runs

function endShare() {
  stopTracks(state.share.stream);
  stopTracks(systemStream);
  systemStream = null;
  getMixer().setShare(null);
  set((s) => ({ share: { ...s.share, stream: null, hasAudio: false, system: false } }));
}

/** The input that carries this computer's sound: the desktop app's "PrivMeet_system_audio"
 *  on Linux, else a speaker monitor where the browser lists one (Firefox on Linux). Opened
 *  raw: echo cancellation would cut the meeting's voices whenever the user talks. */
async function systemAudioInput() {
  try {
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
    const pick = inputs.find((d) => /privmeet.system.audio/i.test(d.label)) || inputs.find((d) => /monitor/i.test(d.label));
    if (!pick) return null;
    return await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: { exact: pick.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch {
    return null; // no such input, or it would not open: the share stays picture-only
  }
}

export async function toggleShare() {
  if (state.share.stream) return endShare();
  if (!state.share.supported) {
    set((s) => ({
      share: { ...s.share, error: "This browser cannot share a tab or window here. The microphone still records." },
    }));
    return;
  }
  // No await before getDisplayMedia: WebKit allows it only inside the click itself, and
  // waiting for the audio engine first (up to 1.5 s) used the click up, so Share was
  // refused and took several clicks. The engine wakes in parallel.
  const waking = getMixer().resume();
  try {
    // WebKitGTK shares no sound and answers any audio request after the user has picked a
    // screen with OverconstrainedError, and a second try is refused (it needs a fresh
    // click). So ask it for the picture only; the sound comes from systemAudioInput below.
    const stream = await navigator.mediaDevices.getDisplayMedia(
      webkitGtk
        ? { video: true }
        : {
            video: true,
            // Raw audio: echo cancellation would cut the meeting audio whenever the user talks.
            audio: state.systemAudio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false,
            systemAudio: state.systemAudio ? "include" : "exclude", // Chrome: offer "Also share system audio"
            selfBrowserSurface: "exclude", // do not offer this very tab
          },
    );
    await waking;
    let hasAudio = getMixer().setShare(stream);
    let system = false;
    // WebKitGTK and Firefox on Linux share the picture only: record the computer's sound.
    if (!hasAudio && state.systemAudio) {
      systemStream = await systemAudioInput();
      if (systemStream) hasAudio = system = getMixer().setShare(systemStream);
    }
    // The browser's own "Stop sharing" bar ends the track without telling us otherwise.
    stream.getVideoTracks()[0]?.addEventListener("ended", endShare);
    set((s) => ({
      share: {
        ...s.share,
        stream,
        hasAudio,
        system,
        retry: false,
        error: !state.systemAudio || hasAudio
          ? ""
          : webkitGtk
            ? "No sound is shared: the computer's sound input is missing. Restart PrivMeet, or record in Chrome or Chromium, where Share can include a tab's sound."
            : "No audio is shared. To record a meeting tab, share it again and tick “Share tab audio”.",
      },
    }));
  } catch (e) {
    // Closing the picker is a NotAllowedError too; that is not worth a red message.
    const cancelled = e?.name === "NotAllowedError" && !/permission/i.test(e?.message || "");
    // In the Linux desktop app a picked window sometimes fails to connect (KDE's portal and
    // WebKit race over its PipeWire stream) and works on the next try; the full screen does
    // not hit it. A retry needs a fresh click, so offer one instead of a dead end.
    const glitch = webkitGtk && (e?.name === "NotFoundError" || e?.name === "OverconstrainedError");
    set((s) => ({
      share: {
        ...s.share,
        retry: glitch,
        error: cancelled
          ? ""
          : glitch
            ? "That window could not be shared this time (a known glitch between KDE and the desktop app). Try again, or pick Full screen. The meeting's sound is recorded either way."
            : mediaError(e, "Screen sharing"),
      },
    }));
  }
}

export function setSystemAudio(on) {
  writePref(KEYS.systemAudio, on);
  set({ systemAudio: on });
}

export function setNotes(patch) {
  set(patch); // { title } | { notes } | { tags }
}

function startTick() {
  clearInterval(tick);
  // Twice a second is enough for a clock that shows seconds; each tick re-renders the page.
  tick = setInterval(() => set({ elapsed: banked + performance.now() - runStart }), 500);
}

/**
 * Start recording: whatever feeds the mixer, plus the camera's video if it is on now.
 * When the audio engine will not run (some webviews have no audio output), the microphone
 * track is recorded directly instead, so recording still works without the meters.
 */
export async function start() {
  if (state.phase !== "idle" || starting) return;
  starting = true;
  try {
    await startRecorder();
  } finally {
    starting = false;
  }
}

async function startRecorder() {
  const m = getMixer();
  // checkEngine() on the first click already knows a dead engine: do not wait for it again.
  const direct = !(await m.resume(state.direct ? 100 : 1500));
  const micTracks = micStream?.getAudioTracks().filter((t) => t.readyState === "live") || [];
  if (direct ? !micTracks.length : state.mic.status !== "on" && !state.share.hasAudio) {
    set((s) => ({ mic: { ...s.mic, error: s.mic.error || "Turn on the microphone or share a tab with audio first." } }));
    return;
  }
  if (direct) micTracks.forEach((t) => (t.enabled = !state.muted));
  const video = !!(state.camera.on && state.camera.stream);
  const type = pickType(video ? VIDEO_TYPES : AUDIO_TYPES);
  const audio = direct ? micTracks : m.stream.getAudioTracks();
  const tracks = [...audio, ...(video ? state.camera.stream.getVideoTracks() : [])];
  try {
    recorder = new MediaRecorder(new MediaStream(tracks), {
      ...(type ? { mimeType: type } : {}),
      audioBitsPerSecond: 64000, // speech: plenty for Whisper, ~30 MB an hour
      ...(video ? { videoBitsPerSecond: 500_000 } : {}),
    });
    chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onerror = (e) => failRecording(e?.error?.message || "the browser's recorder stopped");
    recorder.start(1000); // a chunk a second, so a long recording is not one huge buffer at the end
  } catch (e) {
    recorder = null;
    set((s) => ({ mic: { ...s.mic, error: `Recording could not start: ${e.message || e}` } }));
    return;
  }
  banked = 0;
  runStart = performance.now();
  startTick();
  // A recorder that never hands over data (no encoder in the webview) would otherwise
  // "record" silently for an hour and upload nothing.
  clearTimeout(watchdog);
  watchdog = setTimeout(() => {
    if (recorder?.state === "recording" && !chunks.length) failRecording("no audio data arrived from the recorder");
  }, 4000);
  set({
    phase: "recording",
    elapsed: 0,
    startedAt: new Date(),
    videoRecorded: video,
    direct,
    blob: null,
    uploadError: "",
  });
}

/** The recorder broke mid-way: keep what was captured (if anything) and say why. */
function failRecording(why) {
  const message = `Recording failed: ${why}. In the desktop app on Linux, install GStreamer's plugins (gst-plugins-good and gst-plugins-base) and restart it.`;
  if (state.phase !== "recording" && state.phase !== "paused") return;
  stop().then((blob) => {
    if (!blob?.size) {
      reset();
      openMic();
    }
    set((s) => ({ mic: { ...s.mic, error: message } }));
  });
}

export function pause() {
  if (state.phase !== "recording" || recorder?.state !== "recording") return;
  recorder.pause();
  clearInterval(tick);
  banked += performance.now() - runStart;
  set({ phase: "paused", elapsed: banked });
}

export function resume() {
  if (state.phase !== "paused" || recorder?.state !== "paused") return;
  getMixer().resume();
  recorder.resume();
  runStart = performance.now();
  startTick();
  set({ phase: "recording" });
}

/** Stop and keep the file in memory. Resolves to the Blob. */
export function stop() {
  if (state.phase !== "recording" && state.phase !== "paused") return Promise.resolve(state.blob);
  clearInterval(tick);
  clearTimeout(watchdog);
  if (state.phase === "recording") banked += performance.now() - runStart;
  return new Promise((resolve) => {
    const done = () => {
      const blob = new Blob(chunks, { type: recorder?.mimeType || chunks[0]?.type || "audio/webm" });
      chunks = [];
      set({ phase: "stopped", elapsed: banked, blob });
      resolve(blob);
    };
    // A recorder that already died (onerror) fires no second onstop: finish at once.
    if (!recorder || recorder.state === "inactive") return done();
    recorder.onstop = done;
    try {
      recorder.stop();
    } catch {
      done();
    }
  });
}

function fileName() {
  const safe = state.title.replace(/[^\w\- ]+/g, "").trim() || "recording";
  return safe + extensionFor(state.blob.type, state.videoRecorded);
}

/** Send the stopped recording with its title, notes and tags. Resolves to the new meeting. */
export async function save() {
  if (!state.blob) return null;
  const form = new FormData();
  form.append("file", new File([state.blob], fileName(), { type: state.blob.type }));
  form.append("title", state.title.trim() || defaultTitle(state.startedAt || new Date()));
  // Notes and tags go up with the recording and are stored on the meeting.
  if (state.notes.trim()) form.append("notes", state.notes.trim());
  if (state.tags.length) form.append("tags", JSON.stringify(state.tags));
  set({ phase: "uploading", progress: 0, uploadError: "" });
  try {
    const meeting = await upload("/api/meetings/", form, (p) => set({ progress: p }));
    reset();
    return meeting;
  } catch (e) {
    set({ phase: "stopped", uploadError: e.message || "Upload failed." });
    return null;
  }
}

/** Stop + upload in one go: the Leave and Stop Recording buttons. */
export async function stopAndSave() {
  await stop();
  return save();
}

/** Save the stopped recording to disk, for when the server is unreachable. */
export function downloadBlob() {
  if (!state.blob) return;
  const url = URL.createObjectURL(state.blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName() });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Drop everything (also used after a successful upload) and release the devices. */
export function reset() {
  clearInterval(tick);
  clearTimeout(watchdog);
  micAsk += 1;
  if (recorder && recorder.state !== "inactive") {
    recorder.onstop = null;
    recorder.stop();
  }
  recorder = null;
  chunks = [];
  stopTracks(micStream);
  micStream = null;
  stopTracks(state.camera.stream);
  stopTracks(state.share.stream);
  mixer?.close();
  mixer = null;
  state = initial();
  setRecording(false);
  listeners.forEach((fn) => fn());
}

/** True while closing the tab would lose audio. */
export function hasUnsaved() {
  return ["recording", "paused", "stopped", "uploading"].includes(state.phase);
}

/**
 * Called when the Record page unmounts. A recording keeps going (the user may be checking
 * another page); an idle recorder lets go of the mic and camera so the browser's "in use"
 * light goes off.
 */
export function release() {
  if (state.phase !== "idle") return;
  micAsk += 1; // an answer still on its way is stopped when it lands
  stopTracks(micStream);
  micStream = null;
  stopTracks(state.camera.stream);
  stopTracks(state.share.stream);
  mixer?.close();
  mixer = null;
  const keep = { title: state.title, notes: state.notes, tags: state.tags };
  state = { ...initial(), ...keep };
  listeners.forEach((fn) => fn());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    if (!hasUnsaved()) return;
    e.preventDefault();
    e.returnValue = ""; // older browsers need it set to show the prompt
  });
}
