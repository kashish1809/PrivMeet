# PrivMeet handoff

Where the project stands on 2026-12-15, after release **0.1.8**, and what each person picks up next.
Read this first if you are taking over a part of PrivMeet. The task history is in
[TASKS.md](TASKS.md); the design in [ARCHITECTURE.md](ARCHITECTURE.md).

## State of the project

| Area | State |
|---|---|
| Latest release | **0.1.8** (2026-12-15), real-looking water and lava with splashes in the app: Windows `.exe` and `.msi`, Linux `.deb`, AppImage and Arch package, Docker images (CPU and GPU) |
| Releases so far | 0.1.0, 0.1.1, 0.1.2, 0.1.3, 0.1.4, 0.1.6, 0.1.7, 0.1.8 (0.1.5 was skipped); notes in [CHANGELOG.md](CHANGELOG.md) |
| Project site | https://privmeet.olittechnologies.co.in/ (GitHub Pages from `site/`): 13 themes with the app's animated landscapes, a loading screen, `/releases`, `/presentation` (two decks, presenter keys) and a 404 page with the Data Defender game; [site/README.md](../site/README.md) maps the files |
| Report | `report/PrivMeet_Project_Report_Final.pdf` (45 pages), built from `report/main.tex` with XeLaTeX |
| Presentation | `report/PrivMeet_Final_Presentation.pptx` (15 slides, college template, no footer); the site's copy is in `site/slides/`, rendered by `scripts/render-slides.sh` |
| Architecture diagram | the Miro board "PrivMeet architecture" (components and pipeline) |
| Repository layout | The root keeps only README, LICENSE, the Docker files and `opencode.json`; agent rules are in `agents/` ([agents/README.md](../agents/README.md)), community files in `.github/`, all other documents in `docs/` |
| Tests | 76 server tests (`cargo test` in `native/server`), desktop crate tests, CI on every pull request; every test pass is listed in [testing/README.md](testing/README.md) |

## How to work on it

- **Run it locally:** see "Running locally" in [AGENTS.md](../agents/AGENTS.md) (Rust server, then `npm run dev` in `frontend`).
- **Release:** follow [RELEASING.md](RELEASING.md). Bump the version in the four version files, the two
  lock files and `packaging/arch/PKGBUILD`, add a `docs/CHANGELOG.md` section, merge, then push the tag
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

## Handoff by person

Each person keeps the files the ownership table in [TASKS.md](TASKS.md) gives them. Changes another
person made in your files during the 0.1.4–0.1.7 releases are listed under "Review", so you know what
to look at first.

### K Vinayak Kamath: backend pipeline, AI, UI and recorder

**Tasks done:** T1.1–T1.6, U1.1–U1.5, UT1.6, R1.1–R1.21 (R1.22 cut), the Rust backend rewrite, the
themes and scenes beyond the task list, the desktop update and Docker-install features, releases 0.1.4
to 0.1.7 with their stress tests, the project report, the presentation and the site's themes.

**What was built, by area:**
- **Server (`native/server/src/`):** the single Rust program that replaced Django, Celery, Redis and
  PostgreSQL.
  - `web.rs` (routes, feature flags, Host check, serving the built UI), `csrf.rs`, `api.rs`.
  - The pipeline: `pipeline.rs` (job queue, one job at a time, stale-worker handling), `audio.rs`
    (FFmpeg and upload checks), `stt.rs` (whisper.cpp, Silero VAD, cloud transcription, silence
    filtering), `diarize.rs` (sherpa-onnx, speaker assignment), `names.rs`, `llm.rs` (map-reduce
    summaries, grounding, Q&A), `providers.rs` (Ollama and cloud providers, retries on rate limits).
  - `hw.rs` (hardware tiers), `db.rs` (migrations), `meetings.rs`, `settings.rs`, `templates.rs`,
    `models.rs`, `export.rs` (all export formats), `backup.rs` (backup and restore), `cli.rs`.
- **Design system and shell:** `frontend/src/ui/**` (components, `theme.css`, `useTheme.js`, 13 themes
  plus Custom, `PixelScape.jsx` landscapes and the Nether/Overworld portal, `Logo.jsx`, toasts),
  `frontend/src/layout/**` (AppShell, Sidebar, TopBar), `frontend/src/App.jsx`.
- **Pages:** `Home.jsx`, `RecordLive.jsx`, `Settings.jsx` (including Updates), `Templates.jsx`,
  `Models.jsx`, `CustomTheme.jsx`.
- **Recorder (`frontend/src/record/`):** `session.js` (mic, camera, Share, fallbacks), `mixer.js` (mixing
  and noise reduction), `Tile.jsx`, `ControlBar.jsx`, `OptionsDialog.jsx`, `meters.jsx`.
- **Desktop features:** `desktop/src-tauri/src/updater.rs` (one-click updates), `docker_setup.rs` (Docker
  installed on first launch), and the 0.1.6 WebKitGTK and system-audio work in `media.rs`.
- **Site:** `site/js/scene.js`, `site/js/site.js`, `site/css/site.css`, and the generators
  `frontend/vite.site.config.js`, `frontend/scripts/site-themes.mjs`, `frontend/src/ui/siteScene.js`.
- **Docs and tools:** `docs/API.md`, `docs/BENCHMARKS.md`, `docs/ui/**`, `compose.gpu.yml`,
  `scripts/bench.sh`, `scripts/mem.py`, the `report/` sources and both final PDFs/decks.

**Open:**
- Make Cancel stop speaker detection quickly on long meetings (`native/server/src/diarize.rs`).
- Show "file too big" instead of "network error" for uploads over the limit.
- Look again at the extra speaker on MP3 files (`docs/testing/e2e.md`).
- Stretch S1, a live transcript preview, if there is time.

### Kashish R Shetty: meeting pages and desktop app

**Tasks done:** T2.1–T2.6, A2.1–A2.5, AT2.6 and R2.1–R2.20.

**What was built, by area:**
- **API helpers:** `frontend/src/api.js` (requests with the CSRF token, uploads with progress, feature
  flags through `getSystem()`, `hasFeature()` and `useFeatures()`), `frontend/src/format.js`,
  `frontend/src/index.css`.
- **Meetings list:** `pages/MeetingList.jsx`, `components/MeetingRow.jsx`, `meetingGroups.js`,
  `ListFilters.jsx` and `meetingFilters.js` (status, date, tag, sort), `BulkBar.jsx` (select, delete,
  download).
- **New Meeting:** `pages/NewMeeting.jsx`, `UploadDropzone.jsx`, `UploadQueue.jsx` (several files with a
  progress bar each), `UploadOptions.jsx` and `languages.js` (template, language, translate).
- **Meeting page:** `pages/MeetingDetail.jsx`, `MeetingHeader.jsx`, `TranscriptPanel.jsx`,
  `TranscriptRow.jsx`, `SpeakerFilter.jsx`, `transcriptText.js`, `Player.jsx` and `mediaClock.js`,
  `ParticipantsCard.jsx` (rename, talk time, suggestions, merge), `NotesTab.jsx` (autosave, tags),
  `ProcessingSteps.jsx` and `notifyWhenReady.js`, `RegenerateDialog.jsx`.
- **Share and export:** `DownloadMenu.jsx`, `exportCsv.js` (CSV with formula guard), `ShareMenu.jsx`,
  `printMeeting.js` (print and PDF).
- **Quality of use:** `shortcuts.js` and `ShortcutsDialog.jsx`, `PageBoundary.jsx`, `Skeletons.jsx`,
  `ConnectionBanner.jsx`.
- **Desktop app (`desktop/`):** `src-tauri/src/lib.rs` (app setup, single instance, About),
  `backend.rs` (starting and stopping the Docker stack, image pulls), `media.rs` (mic, camera and screen
  permissions in the web view), `tray.rs`, `preflight.rs` (first-run checks), `diagnostics.rs`,
  `window_title.rs`, `capabilities/`, `tauri.conf.json`, and the launcher `launcher/index.html`,
  `launcher.js`, `launcher.css` with desktop settings, help and diagnostics.
- **Tests and docs:** `native/server/src/api_tests.rs` (9 API tests), `docs/testing/frontend.md`,
  `docs/testing/desktop.md`, `desktop/README.md`.

**Review** (changed by Vinayak for 0.1.6 and 0.1.7, in your area):
- `desktop/src-tauri/src/media.rs`: `prepare_environment()` turns off WebKitGTK's OpenGL video drawing,
  and the app creates and removes the "PrivMeet system audio" input with `pactl`.
- `desktop/src-tauri/src/lib.rs`: the app now uses `build().run()` so the audio input is removed on exit.
- `desktop/src-tauri/tauri.conf.json`: the `.deb` depends on `gstreamer1.0-plugins-good` and `-base`.

**Open:**
- Run the installed 0.1.7 app on Linux through `docs/testing/desktop.md`: Share with a YouTube video,
  the transcript, the camera note and "Share again".
- The Firefox column of `docs/testing/frontend.md`.
- Bring back the camera and screen previews in the Linux app once WebKitGTK draws video without
  crashing.

### HM Karthik: Docker, security, CI and packaging

**Tasks done:** T3.1–T3.5, W3.1–W3.5, T3.6 (partly), WT3.6 and the PKGBUILD fix (#83).

**What was built, by area:**
- **Docker:** the `Dockerfile` (UI build stage, runtime stage, GPU build argument), `.dockerignore`,
  `compose.yml` with the web app and Ollama services, `.env.example` listing every setting.
- **Security:** the security pass of T3.3: a real secret key required, huge uploads refused before their
  body is read, upload checks, CSRF and audio range requests verified.
- **Notes panels:** `frontend/src/components/SummaryPanel.jsx` (AI Summary and Key Points),
  `ActionItemsPanel.jsx` (the table and the compact card), `QABox.jsx` (questions with [mm:ss] citations
  that seek the audio).
- **Workflows (`.github/workflows/`):** `ci.yml` (server tests, frontend build, desktop check),
  `docker.yml` (CPU and GPU images to GHCR, `latest` only for real releases), `build-installers.yml`
  (Windows NSIS and MSI, Linux deb and AppImage, a release that fails when the tag is not the app
  version).
- **Packaging (`packaging/`):** `arch/PKGBUILD` for `privmeet-bin`, the Windows installer images in
  `windows/` (NSIS header and sidebar, WiX banner and dialog) and `render_logo.py`; the `.deb`
  dependencies and publisher in `desktop/src-tauri/tauri.conf.json`.
- **Launchers and docs:** `scripts/privmeet.sh` and `scripts/privmeet.ps1` (up, down, logs, update,
  status), `README.md`, `docs/ARCHITECTURE.md`, `docs/RELEASING.md`, `docs/testing/e2e.md` (the
  end-to-end and resource test) and `docs/testing/release.md` (the release dry run).

**Review** (changed by Vinayak for 0.1.4, in your area):
- `packaging/arch/PKGBUILD`: `depends` now has `gst-plugins-good` and `gst-plugins-base`, which the
  recorder needs in the Linux app.

**Open:**
- The Docker Compose run of T3.6 on the 5.7 GB laptop with `docker stats` per service. The 0.1.6 stress
  test ran the image on that laptop (results in `docs/CHANGELOG.md` and the report, section 6.8), so this is
  mostly a write-up in `docs/testing/e2e.md`.
- Decide whether to publish a signature for the Arch package. Until then the "download first"
  install line stays; `docs/RELEASING.md` and the README already give it.

### Harsha GP: documentation

**Tasks done:** D4.1–D4.6.

**What was built, by area:**
- **Docs index and glossary:** `docs/README.md`, every document with what it is for and who reads it, a
  start-by-role table and a twelve-term glossary (D4.1).
- **User guide:** `docs/USER_GUIDE.md`, every screen in the order a user meets it, the recorder controls,
  the meeting tabs with Share and Download, the settings, what leaves the machine, and troubleshooting
  (D4.2).
- **Screenshots:** `docs/screenshots/`, 20 PNGs at 1280×800 of every screen in Indigo plus Home and the
  meeting page in Teal, Amber and Slate, placed in the user guide with alt text (D4.3). These are also the
  screenshots in the project report and the presentation.
- **FAQ:** `docs/FAQ.md`, privacy, hardware, data and use, each answer linking to the full document
  (D4.4).
- **Code comments:** stale comments about the old Django backend rewritten or removed across
  `native/server/src/`, `frontend/src/`, `desktop/src-tauri/src/` and `desktop/launcher/` (D4.5), and a
  header comment on every file in `frontend/src/` and `desktop/launcher/` (D4.6).

**Open:**
- The 0.1.4–0.1.7 recording behaviour is now in `docs/USER_GUIDE.md` and `docs/FAQ.md` (noise
  reduction, "PrivMeet system audio", Share again, tab sound in Chrome and Edge). Read it through
  once and take new screenshots of the Record page and the site's presentation page if wanted.
