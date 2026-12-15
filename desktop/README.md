# PrivMeet desktop app

Tauri 2 shell around the PrivMeet stack. It uses the system webview (WebKitGTK on
Linux, WebView2 on Windows), so installing it does not add a second browser engine
next to the web UI.

## What exists now (A2.3)

- `src-tauri/tauri.conf.json` — product name PrivMeet, identifier `com.privmeet.app`,
  one 1280×820 window (min 900×580, centered), `frontendDist` is `../launcher`,
  bundle targets `appimage`, `deb`, `nsis`, `msi`, `withGlobalTauri` on so the plain
  JS launcher can call `invoke`.
- `src-tauri/src/backend.rs` — the commands the launcher drives:
  `check_docker`, `has_nvidia`, `start_backend`, `stop_backend`, `backend_status`,
  `backend_logs`, `get_settings`, `set_settings`, `open_link`.
- `src-tauri/src/lib.rs` — registers those, mounts the opener plugin, and stops the
  stack on window close unless "keep running in background" is set.
- `launcher/` — plain HTML/CSS/JS start-up page (no React, no bundler).
- `icons/` — generated from `app-icon.png` with `npx tauri icon app-icon.png`.
  Re-run that after changing the logo.

## Launcher flow

1. **Checking Docker.** `check_docker` reports installed / daemon running /
   compose v2 / client version. Anything missing turns the step red and shows
   per-OS instructions plus a link to the official install guide, opened by the
   Rust `open_link` command through `tauri-plugin-opener` (http and https only).

   **Linux, "permission denied":** the daemon runs but the user is not allowed on
   `/var/run/docker.sock`. `check_docker` reports `denied`, and `in_group` when the
   system already lists the user in the `docker` group (`id -nG <name>`). Not in the
   group: the panel shows `sudo usermod -aG docker $USER` and an "Add me to the docker
   group" button (`join_docker_group`, `pkexec usermod`), never pressed on its own. In
   the group: only "log out and back in", which is the state right after the app
   installs Docker, because a new group counts from the next login.
2. **Starting PrivMeet.** If `/api/system/` already answers, the running stack is
   reused. Otherwise `docker compose -p privmeet -f compose.yml [-f compose.gpu.yml]
   up -d` runs with the compose files copied out of the bundle into
   `<app data>/compose`, where a first-run `.env` is written for the optional
   compose settings.
3. **Waiting for the server.** `/api/system/` is polled every 2 s for up to 15
   minutes, because the first start pulls the image. When it answers the window
   navigates to <http://127.0.0.1:8000>.

A failure shows the explanation, a Retry button and the `docker compose logs -f`
stream (`backend-log` events, last 400 lines kept in the page).

## Settings

The gear on the launcher, or "Desktop settings…" in the tray. `<app data>/launcher-settings.json`
holds them:

```json
{ "keep_running": false, "gpu": "auto", "version": "", "check_updates": true }
```

| Setting | What it does |
|---|---|
| Keep running in background | off: quitting runs `docker compose down` (volumes are kept). On: closing the window hides it to the tray and the containers stay up. |
| Check for updates automatically | on: at launch the launcher asks the GitHub releases API (`api.github.com/repos/kashish1809/PrivMeet/releases`) whether a newer release than this build's tag is out, and says so under the status line and in the tray. Nothing is downloaded or installed. A stable build ignores pre-releases; a test build (`v0.1.0-rc2`) follows them. Off: no request. |
| Start on login | `tauri-plugin-autostart`; the system holds this one. |
| GPU | Auto adds `compose.gpu.yml` when `nvidia-smi` works; Off never does. |
| Version | a release to run, passed to compose as `PRIVMEET_VERSION`. Empty is the version the app was released with (its build tag, `v0.1.0-rc4` -> `0.1.0-rc4`), so app and server match; a local build without a tag uses compose's default, `latest`. |
| Folders | the app data folder (compose files, settings) and the logs folder. |
| Delete all PrivMeet data | `docker compose down -v`, after DELETE is typed. |

GPU and version are used the next time the stack starts.

## Prerequisites

- Rust with rustup (`rustup.rs`) and a C linker.
- Linux: `webkit2gtk-4.1`, `gtk3`, `librsvg` (dev packages), plus the usual
  `base-devel` / `build-essential`.
- Windows: WebView2 runtime (bundled by the installer) and the MSVC build tools.
- Docker with the compose v2 plugin for the app to actually start the stack.
- Node 20+ to run the Tauri CLI.

## Run

```bash
cd desktop
npm install
npm run dev      # opens the launcher window
npm run build    # installers land in src-tauri/target/release/bundle/
```

The window loads `launcher/index.html` directly, so no web server is needed and
the app never bundles a second copy of the React UI.

To test the launcher page alone, without Rust, open `launcher/index.html` in a
browser: it detects the missing Tauri globals and says so instead of pretending to
start anything.

## Decisions

- **Identifier `com.privmeet.app`.** Used by the AppImage/deb/NSIS/MSI bundlers and
  stored per user, so changing it later strands existing settings. agents/AGENTS.md asks
  for it to be agreed with Vinayak; confirm before the first release.
- **No `devUrl`.** The launcher is static. `frontendDist` pointing at a folder with
  no dev server keeps `tauri dev` and `tauri build` on the same code path.
- **`withGlobalTauri`.** The launcher is plain JS, so it needs the injected
  `window.__TAURI__` to call `invoke`/`listen`; there is no bundler to import the
  npm API from.
- **Opener is Rust-side only.** `open_link` validates http(s) and calls the plugin
  from Rust, so `capabilities/default.json` keeps just `core:default` and the page
  cannot ask the plugin for anything else.

## Branding (A2.5)

- **About box.** The launcher footer has an About link that opens a native `<dialog>`:
  name, version, the four authors (from `authors` in `src-tauri/Cargo.toml`), "MIT licensed", the tagline, a Project page link
  (through the Rust `open_link` command) and Close. The version comes from the
  `app_info` command, which reads `env!("CARGO_PKG_VERSION")` from the binary that is
  running, so the box cannot drift from the build.
- **One instance.** `tauri-plugin-single-instance` is registered first in the builder;
  a second launch exits in under 100 ms and the callback unminimizes, shows and focuses
  the window that is already open instead of starting a second stack.
- **Window title.** `src/window_title.rs` mirrors the page's document title onto the
  window (WebKitGTK `title-notify`, WebView2 `DocumentTitleChanged`), with "PrivMeet"
  as the fallback for an empty title. The launcher names its own steps; the app page
  uses whatever `frontend/index.html` sets.
- **Linux categories.** `src-tauri/privmeet.desktop` is the deb's desktop template and
  pins `Categories=AudioVideo;Office;`. The AppImage still gets the bundler's own
  entry, so the two installers can differ until someone checks the artifact.
- **App icons are still the scaffold set.** A2.5 wants the icons rendered from
  `docs/ui/logo.svg`, and that file is not on `main` yet (R1.3 draws it). The mark in
  the launcher is still the hand-drawn "P" tile. When the logo lands, the whole set is
  one command:
  ```
  npm run tauri icon path/to/logo-1024.png
  ```
  which rewrites `src-tauri/icons/*` plus `desktop/app-icon.png`'s source. Redo it, then
  check the launcher/start-menu entry in a real install.

## Recording on Linux (0.1.6)

WebKitGTK needed two workarounds before the recorder worked inside the app window; both live in
`src-tauri/src/media.rs`.

- **No OpenGL video drawing.** WebKitGTK's GStreamer GL path crashed the page process on real camera
  frames and shared screens. `prepare_environment()` runs before the webview starts and sets
  `WEBKIT_GST_DISABLE_GL_SINK=1` and `GST_PLUGIN_FEATURE_RANK` with the GL elements at `NONE`. Nothing
  crashes; the price is that camera and screen previews are not drawn, so the recorder shows a note
  instead. Recording is not affected.
- **The computer's sound.** WebKitGTK shares a screen without sound. When the app starts it creates a
  PulseAudio/PipeWire input with `pactl load-module module-remap-source` from the default output's
  monitor, named `privmeet_system_audio` ("PrivMeet system audio"), and unloads it on exit
  (`build().run()` with `RunEvent::Exit` in `lib.rs`). The recorder adds it when the shared screen has
  no audio track.
- **Media plug-ins.** The recorder needs `gst-plugins-good` and `gst-plugins-base`; the `.deb`
  (`tauri.conf.json`) and the Arch package depend on them since 0.1.4.
- Sharing a single window sometimes fails on the first try (a PipeWire stream that disappears); the
  page then offers **Share again**.

## System tray (R2.17)

`src/tray.rs` adds a tray icon: Open PrivMeet, a status line, Start or Stop PrivMeet, Quit.
Closing the window hides it there when "keep running in background" is on; otherwise it quits.
Quit stops the stack unless that setting is on.

| | Result |
|---|---|
| Linux | Needs `libayatana-appindicator3` (the bundler adds it to the .deb; the Arch package needs `libayatana-appindicator`). Without it the app runs with no tray. A click opens the menu: the desktop gives the app no left-click event. |
| Windows | Left click shows the window, right click opens the menu. Compiled for `x86_64-pc-windows-msvc`, not run: no Windows machine was available. |

## First-run checks (R2.18)

`src/preflight.rs` measures, the launcher decides and explains. How to see each message:

| Check | Message when | Try it |
|---|---|---|
| Port 8000 | another program has it; PrivMeet is not started | `python3 -m http.server 8000`, then open the app |
| Disk | an image is missing and under 12 GB is free where Docker keeps images (a first start takes about 10.5 GB) | run with Docker's data on a small disk |
| Docker memory | Docker may use under 4 GB | Docker Desktop, Settings, Resources, Memory |
| Download | an image is missing: "Downloading <image> · n of m parts", and a log line as each image starts and finishes | `docker image rm ghcr.io/kashish1809/privmeet:latest` |

A PrivMeet that already answers on port 8000, or whose container is still starting, is reused.

## Diagnostics and help (R2.20)

Help on the launcher, `src/diagnostics.rs` behind it:

- **Copy diagnostics / Save logs to file:** app version, system, Docker and Compose versions,
  `docker compose ps`, the problem shown and the last 200 log lines.
- **Nothing from a meeting:** a server line is kept only when it starts in a known way, and a line
  about one meeting loses its error text. When the server gets a new log line, add its start to
  `KNOWN`, or it is left out.
- **Check for updates:** asks the GitHub releases API for the newest release (the one request the
  app makes itself, also at launch unless "Check for updates automatically" is off) and opens a
  newer release's page in the browser. Nothing is downloaded or installed.
- **Report a problem:** opens the browser; the user reads the issue before sending it.

## Verified

- `cargo build` (dev) and `cargo build --release` both finish with no warnings on
  Rust 1.99.1, GTK3 + webkit2gtk-4.1 2.54.2.
- The launcher page was rendered in Chromium with a stubbed `window.__TAURI__` for
  the three states: Docker missing, Docker stopped, and a failing
  `start_backend` with streamed logs. Each shows the right step, panel and links.
- A2.5: a second launch exits with status 0 and leaves one instance running; the
  single-instance callback was seen running and finding the main window. The About box
  was rendered in the real window and showed version 0.1.0, the three authors and the
  MIT line. `_NET_WM_NAME` on the running window reads "PrivMeet - Needs attention",
  so the title mirror works. The rendered deb desktop entry passes
  `desktop-file-validate`.

## Not verified here

- A real cold start: this machine has no Docker, so `start_backend`,
  `backend_logs` and the `/api/system/` poll have never run against containers.
- Quit behaviour: closing the window with `keep_running` on and off needs the
  containers to compare, and the window manager to close the app.
- The single-instance raise: this XWayland session refuses focus changes that no user
  action asked for, so the second launch could not be seen bringing the window forward.
- The Windows half of A2.4/A2.5 (media permissions, document title) is only
  cross-compiled with `cargo check --target x86_64-pc-windows-msvc`; no Windows
  machine was available.
- The installed desktop entry and icons: they need a built package, which needs Docker
  and the bundlers (W3.4, WT3.6).
