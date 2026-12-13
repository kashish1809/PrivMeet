# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

The section named after a release tag (`## [0.1.0-rc2]` for `v0.1.0-rc2`) becomes that release's notes on GitHub.

## [Unreleased]

## [0.1.0] - 2026-12-13
The first release of PrivMeet: self-hosted meeting notes. Upload or record a meeting and get a transcript, speaker labels, a summary, key points, action items, search and questions with timestamped answers. Everything runs on your own computer, about 6 GB of RAM is enough, and an NVIDIA GPU is used when there is one.

This is release candidate 4 with the changes below. Docker users no longer need to pin a version: `docker compose up` uses the `latest` image, which is now published.

### Added
- **Docker is installed for you.** When the desktop app starts on a computer without Docker, it installs it: Docker Desktop through winget on Windows (Windows asks for permission once), Docker from your distribution on Linux (one password prompt). If Docker is installed but stopped, the app starts it. When something goes wrong it says why and offers to try again.
- **One-line Linux install** from the project site, https://privmeet.olittechnologies.co.in:
  `curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh` installs Docker if it is missing, then PrivMeet (the .deb on Debian and Ubuntu, the pacman package on Arch, the AppImage elsewhere).
- **The project site**, with downloads for every platform, copyable Linux commands, screenshots and a theme switch.

### Changed
- **The desktop app starts faster.** Its checks run at the same time instead of one after another, Docker is asked once instead of three times, no console windows flash on Windows, and a PrivMeet that is already running opens straight away.
- The app icon, the tray icon and the Windows installers use the PrivMeet speech-bubble logo, and the start-up screen uses the same pixel font as the app.

## [0.1.0-rc4] - 2026-12-09
The final release candidate for PrivMeet 0.1.0: if no release-blocking bug turns up, 0.1.0 is this build. Please install it and report anything that goes wrong.

Docker users: `latest` is published only with 0.1.0 itself, so set `PRIVMEET_VERSION=0.1.0-rc4` in `.env` before `docker compose up`. The desktop app needs nothing: it now runs the server version it was released with.

### Fixed
- **The desktop app could not start the stack on a fresh install**: with no version pinned it asked for the server image `latest`, which no release candidate publishes. It now runs the server image it was released with (`0.1.0-rc4`); a version pinned in the settings still wins.
- An action item added with **Add Action Item** and never filled in no longer shows as an empty line in the exports (Markdown, text, Word, OpenDocument, share page, CSV, calendar) or in Home's action items, and the Download menu no longer offers an empty action-items CSV.
- Meeting titles are tidied on upload, rename, restore and from the summary: no spaces at the ends, no line breaks or tabs inside. A file named only `.wav` gets "Untitled meeting" instead of a blank title.
- The Markdown export includes the meeting's notes, calls the decisions "Key points" like every other export, and says "No summary yet" / "No transcript" instead of leaving a heading empty; the text export does the same for an empty transcript.
- A second file in one upload is skipped instead of being read into memory as a form field.
- A speaker name saved blank goes back to "Speaker N" instead of an empty label; the server refuses a name that is not text, and more than 200 action items.

## [0.1.0-rc3] - 2026-12-09
Third release candidate for PrivMeet 0.1.0, a test build.

### Added
- **Update check in the desktop app.** At launch it asks GitHub whether a newer PrivMeet is out and says so in the launcher and the tray, with a link to what's new. It never downloads or installs anything, and **Check for updates automatically** in the desktop settings turns it off. Test builds also hear about newer test builds.

### Fixed
- Summaries no longer list a task nobody asked for or agreed to (a figure that was only mentioned, such as an ads budget), no longer suggest a speaker name that was only mentioned, and merge "Draft" / "Write the release notes" into one task. A task asked of someone by name ("Rohan, please draft...") gets that owner.
- The server answers a wrong request method with a JSON error, and refuses model names with `..` in them.

## [0.1.0-rc2] - 2026-12-09
Second release candidate for PrivMeet 0.1.0. A test build: install it to try it out, and report what breaks.

### Added
- **Arch Linux package.** The release now carries `privmeet-bin-0.1.0-2-x86_64.pkg.tar.zst` for Arch, CachyOS, Manjaro and EndeavourOS: `sudo pacman -U privmeet-bin-*.pkg.tar.zst`. It is built from the `.deb` and installed once with pacman before the release is published.
- Release notes on every release, taken from this file.

### Fixed
- **Action items go to the person who agreed to do them.** When one person asked "can you fix the login crash?" and another answered "I will", the summary gave the task to the one who asked. Now the speaker who says "I will" is the owner, and speakers are named from greetings such as "Good morning Rohan".
- **Participants card** no longer cuts names short ("Vinay…") in the meeting page's right column; it drops to one column when two do not fit.
- The "Page not found" screen has a heading for screen readers.
- The Arch package reads the `.deb` whatever its inner archive format, and links to the right project page.

## [0.1.0-rc1] - 2026-12-09
First release candidate of PrivMeet: self-hosted AI meeting notes. Upload or record a meeting and get a transcript with speakers, a summary, key points, action items, search and questions with timestamps, all on your own computer.

### Added
- **Desktop app** for Windows (`.exe`, `.msi`) and Linux (`.deb`, `.AppImage`): it checks Docker, starts PrivMeet, and opens it in its own window, with a tray icon, start on login, first-run checks and a diagnostics page.
- **Server** in Rust (`ghcr.io/kashish1809/privmeet:0.1.0-rc1`, and `-gpu` for NVIDIA): Whisper speech to text, speaker detection, and summaries from a local Ollama model, or from a cloud provider you turn on yourself. Runs in about 6 GB of RAM with no GPU.
- **Meetings:** upload several files at once or record the microphone and a shared tab; follow each step while it processes, cancel or retry; rename speakers and accept suggested names; edit the transcript; regenerate the summary with a note template.
- **Exports:** Markdown, text, JSON, SRT, VTT, Word, OpenDocument, a self-contained HTML page, calendar to-dos, CSV, MP3 and Opus audio, and print to PDF.
- **Templates, Models and Settings pages:** your own summary templates, Whisper and Ollama models with downloads, storage and audio retention, backup and restore, and eleven themes.
- A user guide with screenshots (`docs/USER_GUIDE.md`) and an FAQ (`docs/FAQ.md`).

### Known issues
- On some recordings speaker detection finds one speaker too many.
- The small default model sometimes adds an action item nobody agreed to.
