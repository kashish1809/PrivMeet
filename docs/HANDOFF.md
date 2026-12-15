# PrivMeet handoff

Where the project stands on 2026-12-15, after release **0.1.7**, and what each person picks up next.
Read this first if you are taking over a part of PrivMeet. The task history is in
[TASKS.md](TASKS.md); the design in [ARCHITECTURE.md](ARCHITECTURE.md).

## State of the project

| Area | State |
|---|---|
| Latest release | **0.1.7** (2026-12-15): Windows `.exe` and `.msi`, Linux `.deb`, AppImage and Arch package, Docker images (CPU and GPU) |
| Releases so far | 0.1.0, 0.1.1, 0.1.2, 0.1.3, 0.1.4, 0.1.6, 0.1.7 (0.1.5 was skipped); notes in [CHANGELOG.md](../CHANGELOG.md) |
| Project site | http://privmeet.olittechnologies.co.in/ (GitHub Pages from `site/`, 13 themes with the app's own landscapes) |
| Report | `report/PrivMeet_Project_Report_Final.pdf` (45 pages), built from `report/main.tex` with XeLaTeX |
| Presentation | `report/PrivMeet_Final_Presentation.pptx` (15 slides, college template) |
| Architecture diagram | the Miro board "PrivMeet architecture" (components and pipeline) |
| Tests | 76 server tests (`cargo test` in `native/server`), desktop crate tests, CI on every pull request |

## How to work on it

- **Run it locally:** see "Running locally" in [AGENTS.md](../AGENTS.md) (Rust server, then `npm run dev` in `frontend`).
- **Release:** follow [RELEASING.md](RELEASING.md). Bump the version in the four version files, the two
  lock files and `packaging/arch/PKGBUILD`, add a `CHANGELOG.md` section, merge, then push the tag
  `vX.Y.Z`. The workflows build the installers, the images and the GitHub release.
- **Install the Arch package from a release:** download the `.pkg.tar.zst` first, then
  `sudo pacman -U ./privmeet-bin-<version>-1-x86_64.pkg.tar.zst`. `pacman -U <url>` fails because no
  signature file is published.
- **Rebuild the report:** `cd report && xelatex main.tex` three times (TeX Live on Linux or MiKTeX on
  Windows). On Linux it is set in TeX Gyre Termes, on Windows in Times New Roman.
- **Rebuild the site's landscapes:** `npm run build:site` in `frontend` regenerates `site/js/pixelart.js`
  and `site/css/themes.css` from the app's own code.

## Known limits (open for everyone)

- In the **Linux desktop app** the camera and shared-screen previews are not shown. WebKitGTK crashed
  drawing live video with OpenGL, so `desktop/src-tauri/src/media.rs` turns that drawing off. Recording
  is not affected.
- In the Linux desktop app, sharing a **single window** sometimes fails the first time; the page then
  shows **Share again**. The whole screen always works.
- Recording **one browser tab with its sound** works only in Chrome and Edge. The desktop app and
  Firefox record the whole computer's sound through the "PrivMeet system audio" input instead.
- **Cancel** during speaker detection on a long meeting can take minutes; during transcription it stops
  within seconds.
- An upload over the size limit (2 GB) shows "network error" instead of "file too big".
- Diarization sometimes finds one speaker too many on compressed MP3 files.
