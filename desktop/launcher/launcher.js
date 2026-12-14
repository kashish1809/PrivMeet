/*
 * Launcher flow: check Docker, start the stack, wait for /api/system/, then hand the
 * window to the app. Plain JS on purpose — no bundler, no React.
 *
 * The Rust side is desktop/src-tauri/src/backend.rs. Every call below is a Tauri
 * command from that module, and the log pane listens for its "backend-log" events.
 */

const APP_URL = "http://127.0.0.1:8000";
const POLL_MS = 500; // a refused connection answers at once, so polling fast costs nothing
const FIRST_RUN_MS = 15 * 60 * 1000; // pulling the image plus model downloads on a slow line

// First-run checks (R2.18).
// Measured with v0.1.4 on the low tier: the Ollama image is 8.55 GB on disk, PrivMeet's 0.89 GB
// and the first models about 1.1 GB, so about 10.5 GB, plus room to unpack.
const NEED_DISK = 12e9;
const NEED_DOCKER_MEMORY = 4e9; // Docker Desktop's "4 GB" reports a little more than this

const tauri = window.__TAURI__ || {};
const invoke = tauri.core?.invoke;
const listen = tauri.event?.listen;

const el = {
  status: document.getElementById("status"),
  statusText: document.getElementById("status-text"),
  steps: Array.from(document.querySelectorAll("#steps li")),
  panel: document.getElementById("panel"),
  panelTitle: document.getElementById("panel-title"),
  panelText: document.getElementById("panel-text"),
  panelList: document.getElementById("panel-list"),
  docs: document.getElementById("docs"),
  panelAction: document.getElementById("panel-action"),
  retry: document.getElementById("retry"),
  goOn: document.getElementById("go-on"),
  toggleLogs: document.getElementById("toggle-logs"),
  logs: document.getElementById("logs"),
  settings: document.getElementById("settings"),
  settingsDialog: document.getElementById("settings-dialog"),
  settingsMessage: document.getElementById("settings-message"),
  settingsClose: document.getElementById("settings-close"),
  keepRunning: document.getElementById("keep-running"),
  checkUpdatesAuto: document.getElementById("check-updates-auto"),
  update: document.getElementById("update"),
  updateText: document.getElementById("update-text"),
  updateOpen: document.getElementById("update-open"),
  updateInstall: document.getElementById("update-install"),
  autostart: document.getElementById("autostart"),
  gpu: document.getElementById("gpu"),
  pinned: document.getElementById("pinned"),
  openData: document.getElementById("open-data"),
  openLogs: document.getElementById("open-logs"),
  deleteAll: document.getElementById("delete-all"),
  deleteDialog: document.getElementById("delete-dialog"),
  deleteForm: document.getElementById("delete-form"),
  deleteWord: document.getElementById("delete-word"),
  deleteCancel: document.getElementById("delete-cancel"),
  deleteGo: document.getElementById("delete-go"),
  help: document.getElementById("help"),
  helpDialog: document.getElementById("help-dialog"),
  helpMessage: document.getElementById("help-message"),
  helpClose: document.getElementById("help-close"),
  installed: document.getElementById("installed"),
  copyDiagnostics: document.getElementById("copy-diagnostics"),
  saveLogs: document.getElementById("save-logs"),
  checkUpdates: document.getElementById("check-updates"),
  report: document.getElementById("report"),
  about: document.getElementById("about"),
  aboutDialog: document.getElementById("about-dialog"),
  aboutVersion: document.getElementById("about-version"),
  aboutAuthors: document.getElementById("about-authors"),
  aboutLicense: document.getElementById("about-license"),
  aboutHome: document.getElementById("about-home"),
  aboutClose: document.getElementById("about-close"),
  version: document.getElementById("version"),
};

let logLines = [];
let logStreamStarted = false;
let docsUrl = "";
let running = false; // guards against a second Retry while a start is in flight
let problem = ""; // what the failure panel says, for the diagnostics
let abandoned = false; // the data was deleted while a start was waiting for the server
let currentStep = ""; // the step in flight, so a thrown error can mark the right one failed
let panelAction = null; // what the panel's action button does, when it shows one
let autoDockerTried = false; // install / start Docker by itself once per launch, then ask
const DOCKER_START_MS = 3 * 60 * 1000; // Docker Desktop's first start after an install is slow

/** The window title follows this page, so say which step the launcher is on. */
function setTitle(text) {
  document.title = `PrivMeet — ${text}`;
}

/** "busy" | "done" | "error" — drives the spinner and the colours in launcher.css. */
function setStatus(text, state = "busy") {
  el.statusText.textContent = text;
  el.status.classList.remove("done", "error");
  if (state !== "busy") el.status.classList.add(state);
}

/** What each state is called next to the step. */
const STATE_NAMES = { active: "Running", done: "Done", failed: "Failed" };

function showState(item, state) {
  item.classList.remove("active", "done", "failed");
  if (state) item.classList.add(state);
  item.querySelector(".step-state").textContent = STATE_NAMES[state] || "Waiting";
}

/** Mark one step active, done or failed; every other step keeps its own state. */
function setStep(name, state) {
  for (const item of el.steps) {
    if (item.dataset.step !== name) continue;
    showState(item, state === "idle" ? "" : state);
    if (state === "active") {
      item.setAttribute("aria-current", "step");
      currentStep = name;
    }
    else item.removeAttribute("aria-current");
  }
}

function resetSteps() {
  for (const item of el.steps) {
    showState(item, "");
    item.removeAttribute("aria-current");
  }
}

function appendLog(line) {
  logLines.push(line);
  if (logLines.length > 400) logLines = logLines.slice(-400);
  el.logs.textContent = logLines.join("\n");
  el.logs.scrollTop = el.logs.scrollHeight;
}

function showLogs(show) {
  el.logs.hidden = !show;
  el.toggleLogs.setAttribute("aria-expanded", String(show));
  el.toggleLogs.textContent = show ? "Hide logs" : "Show logs";
}

function hidePanel() {
  problem = "";
  el.panel.hidden = true;
  el.retry.hidden = true;
  el.goOn.hidden = true;
  el.panelAction.hidden = true;
  panelAction = null;
}

/** `action`: an optional {label, run} for a button in the panel, such as "Install Docker". */
function fail({ title, text, items = [], docs = "", logs = false, action = null, docsLabel = "Open the install guide" }) {
  // Docker problems are not in the container logs; start-up problems are.
  if (logs) showLogs(true);
  problem = `${title}: ${text}`;
  el.panel.hidden = false;
  el.panel.setAttribute("tabindex", "-1");
  el.panel.focus();
  // The status line already carries the headline; the panel heading stays "What to do".
  el.panelText.textContent = text;
  el.panelList.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement("li");
      // Items mix plain text with a <code> hint; textContent keeps this injection-free.
      li.textContent = item;
      return li;
    }),
  );
  setTitle("Needs attention");
  docsUrl = docs;
  el.docs.hidden = !docs;
  el.docs.textContent = docsLabel;
  panelAction = action;
  el.panelAction.hidden = !action;
  el.panelAction.disabled = false;
  if (action) el.panelAction.textContent = action.label;
  el.retry.hidden = false;
  setStatus(title, "error");
}

function isWindows() {
  return /windows/i.test(navigator.userAgent);
}

function isMac() {
  return /mac os|macintosh/i.test(navigator.userAgent);
}

function dockerHelp(kind, docker = {}) {
  if (kind === "denied" && docker.in_group) {
    return {
      title: "Log out and back in to use Docker",
      text: "Your user is in the docker group now, but this login started before that. Log out of your desktop and back in (or restart), then open PrivMeet again.",
      items: ["A new terminal or restarting PrivMeet is not enough: the whole login has to restart", "Check with: docker info"],
      docs: "https://docs.docker.com/engine/install/linux-postinstall/",
      docsLabel: "Open Docker's guide",
    };
  }
  if (kind === "denied") {
    return {
      title: "Your user can't use Docker yet",
      text: "Docker is running, but only members of the docker group may use it. Add yourself, then log out and back in.",
      items: [
        "Or in a terminal: sudo usermod -aG docker $USER",
        "Then log out and back in (a new terminal is not enough), and open PrivMeet again",
        "Members of the docker group can control this computer as root through Docker",
      ],
      docs: "https://docs.docker.com/engine/install/linux-postinstall/",
      docsLabel: "Open Docker's guide",
      action: { label: "Add me to the docker group", run: joinDockerGroup },
      manual: true, // a change to the user's groups is never made without a click
    };
  }
  if (kind === "missing") {
    if (isWindows()) {
      return {
        title: "Docker Desktop is not installed",
        text: "PrivMeet runs its stack in Docker. Press Install Docker Desktop and allow it when Windows asks; PrivMeet starts once Docker is up.",
        items: ["Or by hand: winget install -e --id Docker.DockerDesktop", "Windows may ask for a restart after the first install"],
        docs: "https://docs.docker.com/desktop/setup/install/windows-install/",
        action: { label: "Install Docker Desktop", run: installDocker },
      };
    }
    if (isMac()) {
      return {
        title: "Docker is not installed",
        text: "PrivMeet runs its stack in Docker. Install Docker Desktop, start it, then press Retry.",
        items: ["brew install --cask docker", "Open Docker from Applications"],
        docs: "https://docs.docker.com/desktop/setup/install/mac-install/",
      };
    }
    return {
      title: "Docker is not installed",
      text: "PrivMeet runs its stack in Docker. Press Install Docker and enter your password when asked; PrivMeet starts once Docker is up.",
      action: { label: "Install Docker", run: installDocker },
      items: [
        "Or in a terminal: curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh -s -- --docker-only",
        "Arch / CachyOS: sudo pacman -S docker docker-compose",
        "Debian / Ubuntu: sudo apt install docker.io docker-compose-v2",
        "Fedora: sudo dnf install docker docker-compose",
      ],
      docs: "https://docs.docker.com/engine/install/",
    };
  }
  if (kind === "stopped") {
    return {
      title: "Docker is installed but not running",
      text: "Start the Docker service, wait for it to report ready, then press Retry.",
      items: isWindows() || isMac()
        ? ["Open Docker Desktop and wait until it says it is running"]
        : ["Or in a terminal: sudo systemctl start docker", "Check with: docker info"],
      docs: "https://docs.docker.com/engine/daemon/start/",
      action: isWindows() || isMac() ? null : { label: "Start Docker", run: startDocker },
    };
  }
  return {
    title: "Docker Compose v2 is missing",
    text: "The launcher starts the stack with `docker compose`, which ships with current Docker releases.",
    items: [
      "Update Docker, or install the compose plugin for your distribution",
      "Check with: docker compose version",
    ],
    // On Linux the installer adds the compose plugin from the distribution's packages.
    action: isWindows() || isMac() ? null : { label: "Install Docker Compose", run: installDocker },
    docs: "https://docs.docker.com/compose/install/",
  };
}

/** "4.2 GB" */
function gigabytes(bytes) {
  return `${(bytes / 1e9).toFixed(1)} GB`;
}

/** Remember a warning the user has accepted, so it is not shown on every start. */
const MEMORY_KEY = "privmeet.memoryWarned";

function memoryWarned() {
  try {
    return localStorage.getItem(MEMORY_KEY) === "1";
  } catch {
    return false; // storage is blocked: the worst case is seeing the warning again
  }
}

/** What is worth saying before starting. Each entry is one line of the panel. */
function warnings(check) {
  const lines = [];
  if (check.first_run && check.free_bytes !== null && check.free_bytes < NEED_DISK) {
    lines.push(
      `Only ${gigabytes(check.free_bytes)} of disk space is free. The first start downloads about 5 GB, which takes about 10.5 GB once unpacked, so free up space until at least ${gigabytes(NEED_DISK)} is left.`,
    );
  }
  const lowMemory = check.docker_memory !== null && check.docker_memory < NEED_DOCKER_MEMORY;
  if (lowMemory && (check.first_run || !memoryWarned())) {
    lines.push(
      `Docker may use only ${gigabytes(check.docker_memory)} of memory. Long meetings can fail. ${
        isWindows() || isMac()
          ? "Raise the limit in Docker Desktop: Settings, Resources, Memory."
          : "Close other programs while a meeting is processed, or use a machine with more memory."
      }`,
    );
  }
  return lines;
}

/** Poll check_docker until the daemon answers or the deadline passes; returns the last report. */
async function waitForDocker(deadline) {
  const started = Date.now();
  for (;;) {
    const report = await invoke("check_docker");
    // A fresh install answers "permission denied" until the next login: no point waiting.
    if (report.running || report.denied || Date.now() > deadline) return report;
    setStatus(`Waiting for Docker to start · ${Math.round((Date.now() - started) / 1000)}s`);
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

/** The panel's "Install Docker": install, start it where that needs no password, then go on. */
async function installDocker() {
  // A second try from the panel: clear the old failure, so it does not sit beside the new attempt.
  hidePanel();
  setStep("docker", "active");
  setTitle("Installing Docker");
  el.retry.disabled = true;
  setStatus(isWindows() ? "Installing Docker Desktop… allow it when Windows asks" : "Installing Docker… enter your password when asked");
  try {
    appendLog(await invoke("install_docker"));
    if (isWindows() || isMac()) appendLog(await invoke("start_docker"));
    await waitForDocker(Date.now() + DOCKER_START_MS);
    el.retry.disabled = false;
    run();
  } catch (err) {
    el.retry.disabled = false;
    setStep("docker", "failed");
    const help = dockerHelp("missing");
    fail({ ...help, text: String(err && err.message ? err.message : err) });
  }
}

/** The panel's "Add me to the docker group" (Linux): ask for the password, then explain the re-login. */
async function joinDockerGroup() {
  hidePanel();
  setStep("docker", "active");
  setStatus("Adding you to the docker group… enter your password when asked");
  try {
    appendLog(await invoke("join_docker_group"));
    setStep("docker", "failed");
    fail(dockerHelp("denied", { in_group: true }));
  } catch (err) {
    setStep("docker", "failed");
    fail({ ...dockerHelp("denied"), text: String(err && err.message ? err.message : err) });
  }
}

/** The panel's "Start Docker" (Linux): ask for the password, wait for the daemon, go on. */
async function startDocker() {
  hidePanel();
  setStep("docker", "active");
  setTitle("Starting Docker");
  el.retry.disabled = true;
  setStatus("Starting Docker… enter your password when asked");
  try {
    appendLog(await invoke("start_docker"));
    await waitForDocker(Date.now() + DOCKER_START_MS);
    el.retry.disabled = false;
    run();
  } catch (err) {
    el.retry.disabled = false;
    setStep("docker", "failed");
    fail({ ...dockerHelp("stopped"), text: String(err && err.message ? err.message : err) });
  }
}

/** Wait until /api/system/ answers, printing how long it has been trying. */
async function waitForServer(deadline) {
  const started = Date.now();
  for (;;) {
    const status = await invoke("backend_status");
    if (status.running || abandoned) return status.running;
    if (Date.now() > deadline) return false;
    const seconds = Math.round((Date.now() - started) / 1000);
    setStatus(`Waiting for the server on 127.0.0.1:8000 · ${seconds}s`);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

async function startLogStream() {
  if (logStreamStarted) return;
  logStreamStarted = true;
  try {
    await listen("backend-log", (event) => appendLog(String(event.payload)));
    await listen("backend-log-end", () => appendLog("-- log stream closed --"));
    await invoke("backend_logs");
  } catch (err) {
    appendLog(`Could not read the container logs: ${err}`);
  }
}

/** Hand the window to the app, once no settings or help panel is open over the launcher. */
async function openApp() {
  if (el.settingsDialog.open || el.helpDialog.open) setStatus("PrivMeet is ready. Close this panel to open it.", "done");
  await panelsClosed();
  if (abandoned) return;
  setTitle("Opening");
  setStatus("Opening PrivMeet…", "done");
  window.location.replace(appUrl());
}

/** `accepted`: the user read the warnings and chose to go on. */
async function run({ accepted = false } = {}) {
  if (running) return;
  if (!invoke) {
    fail({
      title: "Open PrivMeet from the app window",
      text: "This page drives the Docker stack, so it only works inside the desktop app.",
    });
    return;
  }
  running = true;
  abandoned = false;
  el.retry.disabled = true;
  el.deleteAll.disabled = true; // not while containers are being created
  hidePanel();
  resetSteps();
  showLogs(false);
  appendLog("");
  setTitle("Checking Docker");
  setStatus("Checking Docker…");
  setStep("docker", "active");

  try {
    // Fast path: PrivMeet already answers (kept running, or started from the tray), so the
    // Docker checks have nothing to add. Open it at once.
    const up = await invoke("backend_status");
    if (up.running && up.system && "tier" in up.system) {
      for (const step of ["docker", "start", "wait"]) setStep(step, "done");
      await openApp();
      return;
    }

    let docker = await invoke("check_docker");
    // Docker Desktop installed but not started: start it and wait, instead of asking the user.
    if (docker.installed && !docker.running && (isWindows() || isMac())) {
      try {
        appendLog(await invoke("start_docker"));
        docker = await waitForDocker(Date.now() + DOCKER_START_MS);
      } catch (err) {
        appendLog(String(err));
      }
    }
    // Docker missing, stopped (Linux) or without compose: fix it once on our own, so a first
    // launch goes straight on to PrivMeet. The system still asks for permission or a password.
    // If that fails or is cancelled, the panel explains and offers the same button again.
    const kind = !docker.installed
      ? "missing"
      : docker.denied
        ? "denied"
        : !docker.running
          ? "stopped"
          : !docker.compose
            ? "compose"
            : "";
    if (kind) {
      const help = dockerHelp(kind, docker);
      if (help.action && !help.manual && !autoDockerTried) {
        autoDockerTried = true;
        setTitle(kind === "missing" ? "Installing Docker" : "Starting Docker");
        help.action.run(); // calls run() again once Docker is up; `finally` below frees the guard
        return;
      }
      setStep("docker", "failed");
      fail(help);
      return;
    }
    appendLog(`Docker: ${docker.version || "running"}`);
    setStep("docker", "done");
    setStep("start", "active");

    const check = await invoke("preflight");
    if (check.port === "other") {
      setStep("start", "failed");
      fail({
        title: "Port 8000 is in use",
        text: "Another program on this computer is using port 8000, which PrivMeet needs. PrivMeet was not started.",
        items: [
          "Close that program, then press Retry",
          isWindows() ? "To find it: netstat -ano | findstr :8000" : "To find it: ss -ltnp 'sport = :8000'",
        ],
      });
      return;
    }
    const concerns = accepted ? [] : warnings(check);
    if (concerns.length) {
      setStep("start", "idle");
      fail({
        title: "Before PrivMeet starts",
        text: "PrivMeet can start, but you may run into this:",
        items: concerns,
      });
      el.goOn.hidden = false;
      return;
    }

    // Someone may have left the stack up ("keep running"): reuse it instead of restarting.
    const already = await invoke("backend_status");
    if (!already.running) {
      setTitle("Starting PrivMeet");
      if (check.first_run) {
        setStatus("Downloading PrivMeet (several GB on the first start)…");
        const note = await invoke("pull_backend");
        if (note) appendLog(note); // the GPU image is not out yet: it runs on the CPU one
      }
      setStatus("Starting PrivMeet…");
      await startLogStream();
      const output = await invoke("start_backend");
      if (output) appendLog(output);
    }
    el.deleteAll.disabled = false;
    setStep("start", "done");
    setStep("wait", "active");
    setTitle("Waiting for the server");
    setStatus("Waiting for the server on 127.0.0.1:8000…");

    const ready = await waitForServer(Date.now() + FIRST_RUN_MS);
    if (abandoned) return;
    if (!ready) {
      setStep("wait", "failed");
      fail({
        title: "The server did not answer",
        text: "The containers are up but the app never reached /api/system/. The logs below are from docker compose.",
        items: ["Check the log pane for a failed service", "Press Retry, or run docker compose logs -f in the app data folder"],
        logs: true,
      });
      return;
    }

    setStep("wait", "done");
    await openApp();
  } catch (err) {
    if (currentStep) setStep(currentStep, "failed");
    setStatus("PrivMeet could not start", "error");
    await startLogStream();
    fail({
      title: "PrivMeet could not start",
      text: String(err && err.message ? err.message : err),
      items: ["The log pane has the last lines from docker compose", "Press Retry after fixing the cause"],
      logs: true,
    });
  } finally {
    running = false;
    el.retry.disabled = false;
    el.deleteAll.disabled = false;
  }
}

// --- settings -------------------------------------------------------------------

function say(text, isError = false) {
  el.settingsMessage.textContent = text;
  el.settingsMessage.classList.toggle("error", isError);
}

/** Put what is saved into the controls. Each part is read on its own, so one failing is not all. */
async function loadSettings() {
  if (!invoke) return;
  try {
    const settings = await invoke("get_settings");
    el.keepRunning.checked = !!settings.keep_running;
    el.checkUpdatesAuto.checked = settings.check_updates !== false;
    el.gpu.value = settings.gpu || "auto";
    el.pinned.value = settings.version || "";
  } catch (err) {
    say(`Could not read the settings: ${err}`, true);
  }
  try {
    el.autostart.checked = await invoke("get_autostart");
  } catch (err) {
    el.autostart.disabled = true; // a desktop without login entries
    appendLog(String(err));
  }
}

async function saveSettings() {
  if (!invoke) return;
  try {
    const saved = await invoke("set_settings", {
      settings: {
        keep_running: el.keepRunning.checked,
        gpu: el.gpu.value,
        version: el.pinned.value,
        check_updates: el.checkUpdatesAuto.checked,
      },
    });
    el.pinned.value = saved?.version ?? el.pinned.value;
    say("Saved.");
  } catch (err) {
    say(String(err), true);
  }
}

async function saveAutostart() {
  const on = el.autostart.checked;
  try {
    await invoke("set_autostart", { on });
    say("Saved.");
  } catch (err) {
    el.autostart.checked = !on; // it did not happen
    say(String(err), true);
  }
}

async function openFolder(which) {
  try {
    await invoke("open_folder", { which });
  } catch (err) {
    say(String(err), true);
  }
}

function openSettings() {
  say("");
  if (!el.settingsDialog.open) el.settingsDialog.showModal();
}

/** Resolves once no panel is open: the app must not open over one the user is reading. */
async function panelsClosed() {
  for (;;) {
    const open = [el.settingsDialog, el.helpDialog].find((dialog) => dialog.open);
    if (!open) return;
    await new Promise((resolve) => open.addEventListener("close", resolve, { once: true }));
  }
}

async function deleteEverything() {
  abandoned = true; // before the dialog closes: a finished start must not open the app now
  el.deleteDialog.close();
  el.settingsDialog.close();
  setStatus("Deleting all PrivMeet data…");
  resetSteps();
  try {
    await invoke("delete_all_data", { confirm: el.deleteWord.value });
    fail({
      title: "All PrivMeet data was deleted",
      text: "PrivMeet is stopped. Press Retry to start again from empty.",
    });
  } catch (err) {
    fail({ title: "The data could not be deleted", text: String(err) });
  }
}

// --- help -----------------------------------------------------------------------

/** The clipboard API needs a secure page, which not every webview counts this one as. */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // fall through to the old way
  }
  const box = document.createElement("textarea");
  box.value = text;
  // Inside the open dialog: everything outside it is inert and cannot be selected.
  el.helpDialog.appendChild(box);
  box.select();
  const copied = document.execCommand("copy");
  box.remove();
  if (!copied) throw new Error("The text could not be copied. Use Save logs to file.");
}

/** Run one help action and say what happened; its button is off meanwhile. */
async function help(button, busy, action) {
  button.disabled = true;
  el.helpMessage.classList.remove("error");
  el.helpMessage.textContent = busy;
  try {
    el.helpMessage.textContent = (await action()) || "";
  } catch (err) {
    el.helpMessage.classList.add("error");
    el.helpMessage.textContent = String(err?.message || err);
  } finally {
    button.disabled = false;
  }
}

// --- update check ---------------------------------------------------------------
// One request to the GitHub releases API, at launch (when the setting is on) or from Help.
// It says that a newer release exists. "Update now" (here, or Settings → Updates in the app,
// which opens this page with #update) downloads, checks and installs it through updater.rs.

const RELEASES_API = "https://api.github.com/repos/kashish1809/PrivMeet/releases?per_page=30";
const RELEASE_PAGE = "https://github.com/kashish1809/PrivMeet/releases/tag/";
let appInfo = null;
let updateUrl = "";
let updateTag = "";

const installedTag = () => appInfo?.tag || (appInfo ? `v${appInfo.version}` : "this version");

/** "v0.1.0-rc3" -> {nums: [0, 1, 0], pre: "rc3"}, or null for anything else. */
function parseTag(tag) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(tag || "").trim());
  return m ? { nums: [+m[1], +m[2], +m[3]], pre: m[4] || "" } : null;
}

/** Semantic-version order: 0.1.0-rc2 < 0.1.0-rc10 < 0.1.0 < 0.1.1. Negative when a < b. */
function compareTags(a, b) {
  for (let i = 0; i < 3; i++) if (a.nums[i] !== b.nums[i]) return a.nums[i] - b.nums[i];
  if (a.pre === b.pre) return 0;
  if (!a.pre) return 1; // a release is newer than its own candidates
  if (!b.pre) return -1;
  return a.pre.localeCompare(b.pre, "en", { numeric: true });
}

/** The newest published release above this build, or null. Test builds also follow test builds. */
async function checkForUpdate() {
  if (!appInfo) appInfo = await invoke("app_info");
  const mine = parseTag(installedTag());
  if (!mine) return null;
  const res = await fetch(RELEASES_API, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}. Try again later.`);
  let best = null;
  for (const r of await res.json()) {
    const tag = parseTag(r.tag_name);
    if (!tag || r.draft || (r.prerelease && !mine.pre)) continue;
    if (compareTags(tag, mine) > 0 && (!best || compareTags(tag, best.parsed) > 0)) best = { parsed: tag, tag: r.tag_name };
  }
  if (!best) return null;
  return { tag: best.tag, url: RELEASE_PAGE + encodeURIComponent(best.tag) };
}

/** At launch: say so under the status line and in the tray. Never stops the start. */
async function autoCheck() {
  try {
    const settings = await invoke("get_settings");
    if (settings.check_updates === false) return;
    const found = await checkForUpdate();
    if (!found) return;
    updateUrl = found.url;
    updateTag = found.tag;
    el.updateText.textContent = `PrivMeet ${found.tag} is out (you have ${installedTag()}).`;
    el.updateInstall.hidden = !(await invoke("update_supported"));
    el.update.hidden = false;
    await invoke("set_update", { tag: found.tag });
  } catch (err) {
    appendLog(`Update check skipped: ${err?.message || err}`);
  }
}

// --- about ----------------------------------------------------------------------

let homepage = "";

async function loadAppInfo() {
  if (!invoke) return; // opened outside the app window: the footer keeps its plain label
  try {
    const info = await invoke("app_info");
    appInfo = info;
    homepage = info.homepage || "";
    el.version.textContent = installedTag(); // the release tag for a CI build: rc builds differ
    el.installed.textContent = `${installedTag()} is installed. Asks GitHub for the newest release.`;
    el.aboutVersion.textContent = `Version ${installedTag().replace(/^v/, "")}`;
    el.aboutAuthors.textContent = `By ${info.authors}`;
    el.aboutLicense.textContent = `${info.license} licensed · self-hosted, no account`;
  } catch (err) {
    appendLog(`Could not read the app version: ${err}`);
  }
}

// --- wiring ---------------------------------------------------------------------

el.retry.addEventListener("click", () => run());
el.panelAction.addEventListener("click", () => panelAction?.run());
el.goOn.addEventListener("click", () => {
  try {
    localStorage.setItem(MEMORY_KEY, "1");
  } catch {
    // see memoryWarned()
  }
  run({ accepted: true });
});
el.toggleLogs.addEventListener("click", () => showLogs(el.logs.hidden));
el.settings.addEventListener("click", openSettings);
el.settingsClose.addEventListener("click", () => el.settingsDialog.close());
for (const control of [el.keepRunning, el.gpu, el.pinned, el.checkUpdatesAuto]) control.addEventListener("change", saveSettings);
el.autostart.addEventListener("change", saveAutostart);
el.openData.addEventListener("click", () => openFolder("data"));
el.openLogs.addEventListener("click", () => openFolder("logs"));
el.deleteAll.addEventListener("click", () => {
  el.deleteWord.value = "";
  el.deleteGo.disabled = true;
  el.deleteDialog.showModal();
});
el.deleteWord.addEventListener("input", () => {
  el.deleteGo.disabled = el.deleteWord.value !== "DELETE";
});
el.deleteCancel.addEventListener("click", () => el.deleteDialog.close());
el.deleteForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (el.deleteWord.value === "DELETE") deleteEverything();
});
el.docs.addEventListener("click", async () => {
  if (!docsUrl || !invoke) return;
  try {
    await invoke("open_link", { url: docsUrl });
  } catch (err) {
    appendLog(`Could not open the browser: ${err}`);
  }
});

el.help.addEventListener("click", () => {
  el.helpMessage.textContent = "";
  el.helpDialog.showModal();
});
el.helpClose.addEventListener("click", () => el.helpDialog.close());
el.copyDiagnostics.addEventListener("click", () =>
  help(el.copyDiagnostics, "Collecting…", async () => {
    await copyText(await invoke("diagnostics", { problem }));
    return "Copied. Paste it wherever you ask for help.";
  }),
);
el.saveLogs.addEventListener("click", () =>
  help(el.saveLogs, "Collecting…", async () => `Saved to ${await invoke("save_logs", { problem })}`),
);
el.checkUpdates.addEventListener("click", () =>
  help(el.checkUpdates, "Asking GitHub…", async () => {
    const found = await checkForUpdate();
    if (!found) return `You have the newest release (${installedTag()}).`;
    await invoke("open_link", { url: found.url });
    return `${found.tag} is out. Its page is open in your browser.`;
  }),
);
el.updateInstall.addEventListener("click", () => {
  if (updateTag) installUpdate({ tag: updateTag, url: updateUrl });
});
el.updateOpen.addEventListener("click", () => {
  if (updateUrl && invoke) invoke("open_link", { url: updateUrl }).catch((err) => appendLog(String(err)));
});
el.report.addEventListener("click", () => help(el.report, "Collecting…", () => invoke("report_problem")));

el.about.addEventListener("click", () => el.aboutDialog.showModal());
el.aboutClose.addEventListener("click", () => el.aboutDialog.close());
el.aboutHome.addEventListener("click", async () => {
  if (!homepage || !invoke) return;
  try {
    await invoke("open_link", { url: homepage });
  } catch (err) {
    appendLog(`Could not open the project page: ${err}`);
  }
});

// The images being downloaded (Compose pulls them side by side), for the status line; the log
// keeps one line per image.
const pulling = new Set();

listen?.("pull-image", ({ payload }) => {
  if (payload.state === "started") {
    pulling.add(payload.image);
    appendLog(`Downloading ${payload.image}…`);
  } else {
    pulling.delete(payload.image);
    appendLog(`Downloaded ${payload.image}`);
  }
});

listen?.("pull-progress", ({ payload }) => {
  const parts = `${payload.done} of ${payload.total} parts`;
  setStatus(pulling.size ? `Downloading ${[...pulling].join(", ")} · ${parts}` : `Downloading ${parts}`);
});

/** The app page, told it runs in the desktop app: its version, and this page's address so
 *  Settings → Updates can send the window back here with #update. */
function appUrl() {
  if (!invoke) return APP_URL;
  const back = window.location.origin + window.location.pathname;
  const tag = appInfo ? installedTag() : "";
  return `${APP_URL}/?desktop=${encodeURIComponent(tag)}&launcher=${encodeURIComponent(back)}`;
}

listen?.("update-progress", ({ payload }) => setStatus(payload.text));

/** Download, check and install `found`, then the app restarts by itself. On failure explain,
 *  and offer to open PrivMeet as it is. */
async function installUpdate(found) {
  hidePanel();
  el.update.hidden = true;
  setTitle("Updating");
  setStatus(`Updating to ${found.tag}…`);
  if (!(await invoke("update_supported"))) {
    await invoke("open_link", { url: found.url }).catch(() => {});
    fail({
      title: "Update from the release page",
      text: `This install cannot update itself. ${found.tag}'s page is open in your browser: download the installer for your system there.`,
      action: { label: "Open PrivMeet", run: () => run() },
    });
    return;
  }
  try {
    await invoke("install_update", { tag: found.tag });
    setTitle("Restarting");
    setStatus(`Installing ${found.tag}. PrivMeet opens again by itself.`, "done");
  } catch (err) {
    setTitle("Needs attention");
    fail({
      title: "The update did not finish",
      text: String(err?.message || err),
      items: ["PrivMeet is unchanged and still works", `Or download ${found.tag} from its release page`],
      action: { label: "Open PrivMeet", run: () => run() },
    });
  }
}

/** Settings → Updates → Update now lands here with #update. */
async function updateFromApp() {
  setTitle("Updating");
  setStatus("Asking GitHub for the newest release…");
  try {
    const found = await checkForUpdate();
    if (found) return installUpdate(found);
    setStatus(`You have the newest release (${installedTag()}).`, "done");
  } catch (err) {
    appendLog(`Update check failed: ${err?.message || err}`);
    setStatus("Could not reach GitHub. Opening PrivMeet as it is.");
  }
  history.replaceState(null, "", window.location.pathname);
  run();
}

/** The tray opens this page with #settings: show the panel, and start nothing until it is closed. */
async function begin() {
  if (invoke) appInfo = await invoke("app_info").catch(() => null);
  loadAppInfo();
  loadSettings();
  if (window.location.hash === "#update" && invoke) return updateFromApp();
  if (invoke) autoCheck();
  if (window.location.hash === "#settings") {
    openSettings();
    setTitle("Settings");
    setStatus("Close the settings to open PrivMeet.", "done");
    await panelsClosed();
    if (abandoned) return; // the data was deleted from this panel: do not start again
  }
  run();
}

window.addEventListener("hashchange", () => {
  if (window.location.hash === "#settings") openSettings();
});
begin();
