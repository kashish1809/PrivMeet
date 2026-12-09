# Desktop app test (AT2.6)

Date: 2026-12-09. Branch `d6/kashish/AT2.6-desktop-test`, on `main` at `c1a7a08`.

## Machine and build

- Windows 11 Pro (26300), Ryzen 5 5600, 6 cores, WebView2 from the system.
- **Docker is not installed** on this machine, so this run covers the Docker-missing path and
  everything the app does without the stack. Linux was not available.
- Built from `desktop/` with `npx tauri build --no-bundle`: release build in 3 min 03 s,
  `privmeet.exe` 7.2 MB. No installer was built here (`--no-bundle`); the NSIS and MSI
  bundles come from `build-installers.yml` (WT3.6).
- The launcher was driven through WebView2's DevTools port
  (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=…`) and the window through
  Windows (`CloseMainWindow`), so nothing was clicked by hand.

## Results

| Check | Result |
|---|---|
| Cold start, Docker missing | **pass.** "Checking Docker" turns Failed, the other two steps stay Waiting, the title reads "PrivMeet — Needs attention" and the "What to do" panel gives `winget install -e --id Docker.DockerDesktop`, "Start Docker Desktop from the Start menu", "Open the install guide", Retry, Show logs and Help. |
| Launcher look (R2.16) | **pass.** Indigo card, the pixel logo, tagline, the step list with a state each, `v0.1.0 · Local only · no account · MIT`, About. |
| Second instance (single-instance plugin) | **pass.** A second `privmeet.exe` exits at once (code 0); one process stays. |
| Second launch shows a hidden window | **pass.** With the window hidden to the tray, a second launch brings it back (window handle and title return). |
| "Keep running in background" on, close the window | **pass.** The process stays and the window hides (tray present). |
| Same setting off, close the window | **pass.** The app quits (0 processes). With no stack there was nothing to stop. |
| Settings survive a restart (R2.19) | **pass.** `keep_running: true, gpu: "off", version: "0.1.0"` saved, app killed and started again, the same values read back; then reset to the defaults. |
| About / `app_info` | **pass.** PrivMeet 0.1.0, MIT, Kashish R Shetty, K Vinayak Kamath, HM Karthik. |
| GPU detection | `has_nvidia` true (GTX-class card present). |
| Copy diagnostics (R2.20) | **pass.** Version, OS, Docker / server / Compose lines ("could not run: program not found"), containers, "Problem shown" and the last 200 log lines; nothing from a meeting. Enough to see why the start failed. |
| First-run checks (R2.18) | **partly.** With no Docker, `preflight` stops at "Could not run docker compose: program not found"; the disk, port 8000 and Docker-memory checks need Docker to run and were not reached. The launcher already stopped at the Docker step, so the user sees the right message. |
| Window JS cannot close the window | expected: `plugin:window|close` is not in the capability ACL, so page script cannot close the app. |
| RAM of the app | `privmeet.exe` 33 MB; with its 6 WebView2 child processes **381 MB working set, 218 MB private**, idle on the launcher. |
| Desktop crate tests | **pass.** `cargo test --release` in `desktop/src-tauri`: 14 passed, 0 failed (diagnostics filtering, preflight parsing, settings checks). |

## Not run here

| Check | Why |
|---|---|
| Install from `.msi` / `.exe`, `.deb`, AppImage | no installers built locally; Linux not available. Next: the WT3.6 dry-run artifacts. |
| Start the stack, open the UI, record with the mic, upload a file, quit stops the containers | needs Docker. |
| Tray menu (Open, status, Start / Stop, Quit) | the tray icon was present (closing hid the window instead of quitting), but its menu needs a click by a person. |
| Start on login | turning it on writes a Run key for this Windows user; left alone on a shared machine. |

## Screenshot

`docs/testing/desktop-docker-missing.png`: the launcher with Docker missing.
