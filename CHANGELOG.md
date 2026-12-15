# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

The section named after a release tag (`## [0.1.0-rc2]` for `v0.1.0-rc2`) becomes that release's notes on GitHub.

## [Unreleased]

## [0.1.8] - 2026-12-15
**Waterfalls and lava that look the part.** The app's landscapes get real-looking running water and
lava with splashes, and the project website gains a presentation page, a 404 game and a lot of motion.

### Install
- **From 0.1.3 or later:** Settings → Updates → **Update to v0.1.8**, or the **Update now** button on the start screen. Meetings and settings are kept.
- **Windows 10 / 11:** `PrivMeet_0.1.8_x64-setup.exe` or `PrivMeet_0.1.8_x64_en-US.msi`.
- **Linux, one command:** `curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh`.
- **Debian / Ubuntu:** `sudo apt install ./PrivMeet_0.1.8_amd64.deb`. **Other distributions:** `PrivMeet_0.1.8_amd64.AppImage`.
- **Arch, CachyOS, Manjaro, EndeavourOS:** download `privmeet-bin-0.1.8-1-x86_64.pkg.tar.zst`, then `sudo pacman -U ./privmeet-bin-0.1.8-1-x86_64.pkg.tar.zst` (from a URL, pacman also asks for a signature file, which is not published).
- **Docker only:** `docker compose pull && docker compose up -d`. Images: `ghcr.io/kashish1809/privmeet:0.1.8` (CPU) and `:0.1.8-gpu` (NVIDIA).

### Changed in the app
- **Water and lava** in the Ancient City, Nether Gate and other worlds now fall as uneven pixel
  streams that move one pixel at a time, water fast and lava slow and heavy, with mist or a glow
  where they land and droplets that splash up and out. They replace the old evenly spaced stripes,
  and pause with the rest of the scenery when nobody is looking.

### Website and project
#### Added
- The website has a **Presentation** page: the project slides with keyboard, click and swipe
  navigation, thumbnails, a link to each slide, a full-screen slideshow mode and a download of the
  `.pptx`. Slides change with a slide-in transition in presentation mode and always fit the screen.
- A second deck on that page, **PrivMeet style**: the same slides in the website's look, in any of
  the thirteen themes, each with its own landscape.
- Presentation mode gains a control bar with a timer, jumping to a slide by number, a black or white
  screen (B, W), a laser pointer (L) and a list of keys (?).
- The website's landscapes move like the app's (lanterns, lights, sparks, water, beams, fires, kites,
  planes, stars), pausing when off screen or idle; a loading screen builds the PrivMeet bubble pixel
  by pixel; the hero gets a shimmer, a button shine and a hover light on the feature cards.
- `docs/HANDOFF.md`: the state of the project and each team member's work and next tasks.
- `docs/testing/stress.md` (the 0.1.6 stress test), `docs/testing/README.md`, `scripts/README.md`,
  `report/README.md` and `report/build.sh` for building the report on Linux.

#### Changed
- The final report fills the pages around the Chapter 7 screenshots, and the presentation has no
  footer.
- The old-backend cleanup scripts moved to `scripts/legacy/`; the two earlier report PDFs moved to
  `report/archive/`.
- The user guide, FAQ, README, architecture and desktop docs describe recording as it works since
  0.1.6: noise reduction, the "PrivMeet system audio" input and Share again in the Linux app.

#### Fixed
- The release notes page kept only the first four themes; it now keeps whichever theme was picked.
- Presentation mode stretched and cut off slides on screens that are not 16:9.
- Website updates could stay hidden for up to four hours behind the browser cache; the pages now
  link versioned CSS and JS.
- The website also has a 404 page with the lost PrivMeet bubble and **Data Defender**, a small game
  that opens only when asked; `/releases` and `/presentation` are its addresses now.

## [0.1.7] - 2026-12-15
**Sharing a window in the Linux desktop app no longer dead-ends.** A small fix release on top of 0.1.6.

### Install
- **From 0.1.3 or later:** Settings → Updates → **Update to v0.1.7**, or the **Update now** button on the start screen. Meetings and settings are kept.
- **Windows 10 / 11:** `PrivMeet_0.1.7_x64-setup.exe` or `PrivMeet_0.1.7_x64_en-US.msi`.
- **Linux, one command:** `curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh`.
- **Debian / Ubuntu:** `sudo apt install ./PrivMeet_0.1.7_amd64.deb`. **Other distributions:** `PrivMeet_0.1.7_amd64.AppImage`.
- **Arch, CachyOS, Manjaro, EndeavourOS:** download `privmeet-bin-0.1.7-1-x86_64.pkg.tar.zst`, then `sudo pacman -U ./privmeet-bin-0.1.7-1-x86_64.pkg.tar.zst` (from a URL, pacman also asks for a signature file, which is not published).
- **Docker only:** `docker compose pull && docker compose up -d`. Images: `ghcr.io/kashish1809/privmeet:0.1.7` (CPU) and `:0.1.7-gpu` (NVIDIA).

### Fixed
- **Sharing a window failed with "No screen sharing was found"** in the Linux desktop app, then worked after a few tries: KDE's sharing service and the app's webview sometimes miss each other when a single window is picked. The message now says so, with a **Share again** button, and suggests Full screen, which does not have the problem; the meeting's sound is recorded either way.
- Share asks for the screen straight from the click instead of waiting for the audio engine first, which WebKit can refuse.

## [0.1.6] - 2026-12-15
**Share with sound and a working camera in the Linux desktop app, steadier processing, and many small fixes.** Tested on the release build with Groq: all ten file formats, ten uploads at once, five 5-minute recordings, over 40,000 requests under load with no errors, every meeting feature, cancel, backup and restore, and the recorder (camera, Share with sound) in the Linux desktop app's engine.

### Install
- **From 0.1.3 or 0.1.4:** Settings → Updates → **Update to v0.1.6**, or the **Update now** button on the start screen. Meetings and settings are kept.
- **Windows 10 / 11:** `PrivMeet_0.1.6_x64-setup.exe` or `PrivMeet_0.1.6_x64_en-US.msi`.
- **Linux, one command:** `curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh`.
- **Debian / Ubuntu:** `sudo apt install ./PrivMeet_0.1.6_amd64.deb`. **Other distributions:** `PrivMeet_0.1.6_amd64.AppImage`.
- **Arch, CachyOS, Manjaro, EndeavourOS:** `sudo pacman -U privmeet-bin-0.1.6-1-x86_64.pkg.tar.zst`.
- **Docker only:** `docker compose pull && docker compose up -d`. Images: `ghcr.io/kashish1809/privmeet:0.1.6` (CPU) and `:0.1.6-gpu` (NVIDIA).

### Fixed
- **Share works in the Linux desktop app, with the call's sound.** It used to crash the app. The app now draws video without GStreamer's OpenGL path, and adds an input called "PrivMeet system audio" (everything the computer plays), which Share records along with the picture. To record just one browser tab with its sound, open PrivMeet in Chromium and pick the tab with "Share tab audio"; the `.deb` now recommends Chromium and the Arch package suggests it.
- **The camera crashed the Linux desktop app**, for the same OpenGL reason, and a webcam that only offers 30 frames a second was refused ("No camera was found"). Both are fixed. In the Linux desktop app the camera and shared-screen previews are not drawn (a note says so); the recording is unaffected, and the previews work in a browser.
- **Background noise on the microphone is reduced**: hum, hiss and the room noise between sentences are cut before recording (More → "Reduce background noise", on by default).
- **The backgrounds were blurry in the Linux desktop app.** They are drawn sharp again.
- **A meeting was marked "the worker was killed or crashed" when it was not**: after the computer slept in the middle of processing, or after waiting more than 20 minutes behind long meetings. A meeting still being processed or waiting in line now stays as it is.
- **One network blip or rate limit from a cloud provider failed the whole meeting.** Transcription, summaries and questions sent to Groq, OpenAI or another cloud provider are now tried again after a dropped connection, a rate limit (429) or a server error, waiting as long as the provider asks.
- **Silence was transcribed as "you"** by cloud transcription (two minutes of silence gave four lines of "you"). Words a provider hears in silence are now dropped, and a lone "Thank you." or "you" with silence around it is dropped anywhere in a recording, not only at the end.
- **The Live audio waveform stayed empty until Record was pressed.** It now shows the microphone as soon as the Record page opens.
- **Settings scrolled sideways on a phone** when a cloud model with a long name was chosen.
- **A local summary that got stuck repeating itself failed the whole meeting.** PrivMeet now tries once more with a repeat penalty, and if the summary still fails, the meeting says its transcript is ready and points to **Regenerate summary**, which redoes only the summary.
- **A damaged file was accepted and then failed with a wall of ffmpeg output.** A file that does not decode to any sound is refused at upload, and a file that fails later says "This file could not be read as audio: it may be damaged or cut short."
- A recording with no speech (silence, music) now says "No speech was found in this recording" instead of "No summary was written".
- **Settings recommended an old model for OpenAI, Anthropic and Gemini accounts** (the first match alphabetically, such as Claude 3.5 Haiku or Gemini 1.5 Flash), so summaries could fail. It now picks the newest stable model the account offers, and lists Gemini's models by their plain names.
- The Models page no longer scrolls sideways on a phone.
- The audio player shows a recording's real length and seeks correctly, and plays the server's MP3 copy where WebKit cannot seek a browser recording.
- Every dropdown, including playback speed, is drawn in the app's theme and stays inside the window.
- The desktop app says "your user can't use Docker" when that is the problem, instead of "Docker is not running", and names each image while the first download runs.
- The desktop app's first-run disk check asks for 12 GB, the real size of the first download and models, and the docs give the real sizes.
- The upload area's hidden file input has a name for screen readers.

## [0.1.4] - 2026-12-14
**Recording works in the Linux desktop app and is smooth on low-end machines.** A fix release on top of 0.1.3.

### Install
- **From 0.1.3:** Settings → Updates → **Update to v0.1.4**, or the **Update now** button on the start screen. Meetings and settings are kept.
- **Windows 10 / 11:** `PrivMeet_0.1.4_x64-setup.exe` or `PrivMeet_0.1.4_x64_en-US.msi`.
- **Linux, one command:** `curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh`.
- **Debian / Ubuntu:** `sudo apt install ./PrivMeet_0.1.4_amd64.deb`. **Other distributions:** `PrivMeet_0.1.4_amd64.AppImage`.
- **Arch, CachyOS, Manjaro, EndeavourOS:** `sudo pacman -U privmeet-bin-0.1.4-1-x86_64.pkg.tar.zst`.
- **Docker only:** `docker compose pull && docker compose up -d`. Images: `ghcr.io/kashish1809/privmeet:0.1.4` (CPU) and `:0.1.4-gpu` (NVIDIA).
- **AppImage users on Linux:** the app records through GStreamer. If Record does nothing or the microphone meter stays flat, install its plugins: `sudo pacman -S gst-plugins-good gst-plugins-base` (Arch) or `sudo apt install gstreamer1.0-plugins-good gstreamer1.0-plugins-base` (Debian, Ubuntu). The `.deb` and Arch packages now install them for you.

### Fixed
- **Record did nothing in the Linux desktop app** when GStreamer's plugins were missing: the recorder waited forever for the audio engine and the microphone meter stayed flat. It now gives up after a moment, records the microphone directly and says which plugins are missing; the Arch package and the `.deb` now depend on them.
- A recording that receives no audio stops with a clear message after a few seconds instead of "recording" silence. Stopping a recorder that has already failed no longer hangs.
- **The Record screen lagged on low-end machines.** The camera preview uses 640 x 360 at 15 fps instead of 720p, and the level meter and waveform do a fraction of the work per frame.
- Clicking Camera or Record twice while it was still starting could open a second camera stream that stayed on; extra clicks are now ignored. Leaving the Record page while the browser is still asking for the microphone no longer leaves it on.

## [0.1.3] - 2026-12-13
**Update now installs the update.** In 0.1.1 and 0.1.2, Settings → Updates → **Update to vX** downloaded and checked the new version, then closed PrivMeet without installing it.

### Install
- **From 0.1.1 or 0.1.2, once by hand:** those versions cannot update themselves, so install 0.1.3 from the files below. Your meetings and settings are kept. From 0.1.3 on, **Update now** works.
- **Windows 10 / 11:** `PrivMeet_0.1.3_x64-setup.exe` or `PrivMeet_0.1.3_x64_en-US.msi`.
- **Linux, one command:** `curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh`.
- **Debian / Ubuntu:** `sudo apt install ./PrivMeet_0.1.3_amd64.deb`. **Other distributions:** `PrivMeet_0.1.3_amd64.AppImage`.
- **Arch, CachyOS, Manjaro, EndeavourOS:** `sudo pacman -U privmeet-bin-0.1.3-1-x86_64.pkg.tar.zst`.
- **Docker only:** `docker compose pull && docker compose up -d`. Images: `ghcr.io/kashish1809/privmeet:0.1.3` (CPU) and `:0.1.3-gpu` (NVIDIA).

### Fixed
- **Update now closed PrivMeet but never installed the update (Windows).** The hidden helper that waits for PrivMeet to close, runs the installer and opens the new version was started in a way that made it quit at once. It now runs: the installer runs silently and PrivMeet opens again on the new version, then starts the matching server.

## [0.1.2] - 2026-12-13
**Closing PrivMeet is instant, and a new version starts even before its GPU image is out.** A small fix release on top of 0.1.1.

### Install
- **From 0.1.1:** Settings → Updates → **Update to v0.1.2**, or the **Update now** button on the start screen. Meetings and settings are kept.
- **Windows 10 / 11:** `PrivMeet_0.1.2_x64-setup.exe` or `PrivMeet_0.1.2_x64_en-US.msi`.
- **Linux, one command:** `curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh`.
- **Debian / Ubuntu:** `sudo apt install ./PrivMeet_0.1.2_amd64.deb`. **Other distributions:** `PrivMeet_0.1.2_amd64.AppImage`.
- **Arch, CachyOS, Manjaro, EndeavourOS:** `sudo pacman -U privmeet-bin-0.1.2-1-x86_64.pkg.tar.zst`.
- **Docker only:** `docker compose pull && docker compose up -d`. Images: `ghcr.io/kashish1809/privmeet:0.1.2` (CPU) and `:0.1.2-gpu` (NVIDIA).

### Fixed
- **Closing the app took several seconds.** The window stayed open while PrivMeet stopped, and the server ignored the stop request, so Docker waited out a timeout and then forced it to quit. The server now stops at once when asked (about 0.25 s instead of a timeout), and the window closes the moment you click close while PrivMeet finishes stopping behind it.
- **"Failed to resolve ...-gpu: not found" right after a release.** On a computer with an NVIDIA GPU, a new version could not start until its GPU server image was published, which comes well after the rest of a release. PrivMeet now runs on the CPU server image in the meantime, and uses the GPU image from the next start once it is there.

## [0.1.1] - 2026-12-13
**A fix release for 0.1.0, and PrivMeet can now update itself.** Everyone on 0.1.0 should install it: on most computers 0.1.0's server stopped as soon as a meeting reached the transcription step.

### Install
- **Windows 10 / 11:** `PrivMeet_0.1.1_x64-setup.exe` or `PrivMeet_0.1.1_x64_en-US.msi`. On first launch the app installs Docker Desktop if it is missing.
- **Linux, one command:** `curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh`.
- **Debian / Ubuntu:** `sudo apt install ./PrivMeet_0.1.1_amd64.deb`. **Other distributions:** `PrivMeet_0.1.1_amd64.AppImage`.
- **Arch, CachyOS, Manjaro, EndeavourOS:** `sudo pacman -U privmeet-bin-0.1.1-1-x86_64.pkg.tar.zst`.
- **Docker only:** `docker compose pull && docker compose up -d`. Images: `ghcr.io/kashish1809/privmeet:0.1.1` (CPU) and `:0.1.1-gpu` (NVIDIA); `latest` moves to 0.1.1.

From 0.1.0, install 0.1.1 once by hand as above. Your meetings, settings and models are kept: they live in Docker, not in the app. From 0.1.1 on, updates are one click.

### Added
- **Settings → Updates.** Shows the version you have, checks GitHub for a newer one when you press **Check for updates**, and in the desktop app offers **Update to vX**: PrivMeet downloads the installer from the GitHub release, checks it against the SHA-256 GitHub publishes, installs it and opens again with the matching server. Nothing is checked until you press the button. The start screen's "new version" notice has the same **Update now** button.

### Fixed
- **The server crashed during transcription on most computers** ("The server stopped while this was processing"). The 0.1.0 images were compiled for the build machine's processor and used instructions (AVX-512) that most desktop and laptop processors do not have. The images now run on any 64-bit processor with AVX2 (Intel from 2013, AMD from 2015), with or without an NVIDIA GPU.
- **Right after installing Docker, the app said Docker was not installed.** On a computer without Docker, the app installed Docker Desktop, waited for it and then gave up while Docker was running, until the app was restarted. It now finds Docker straight away.
- **The sidebar kept saying "Self-hosted" after picking a cloud provider.** After switching to Groq or another cloud provider in Settings, the privacy card and the top bar's AI pill showed the old state until the app was reloaded. They now change as soon as the setting is saved.
- **The Linux install command could install a test build.** Once a test release (such as 0.1.2-rc1) is published, `install.sh` would have installed it instead of the stable one. It now installs the newest stable release.

### Known issues
- The same as 0.1.0: diarization can find one speaker too many on some MP3 recordings.
- Updating from inside the app was tested up to the hand-over to the installer; the first real update will be from 0.1.1 to the next release.

## [0.1.0] - 2026-12-13
**The first release of PrivMeet**, self-hosted AI meeting notes. You upload or record a meeting and get back a transcript with speaker labels, a summary, key points, action items, search across every meeting, and answers to your questions with clickable timestamps. Everything runs on your own computer: no account, no telemetry, and nothing leaves the machine unless you turn on a cloud provider yourself. About 6 GB of RAM and no GPU is enough; an NVIDIA GPU is used when there is one.

### Install
- **Windows 10 / 11:** `PrivMeet_0.1.0_x64-setup.exe` or `PrivMeet_0.1.0_x64_en-US.msi`. On first launch the app installs Docker Desktop if it is missing (Windows asks for permission once).
- **Linux, one command:** `curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh`. It installs Docker if it is missing, then PrivMeet.
- **Debian / Ubuntu:** `sudo apt install ./PrivMeet_0.1.0_amd64.deb`. **Other distributions:** `PrivMeet_0.1.0_amd64.AppImage`.
- **Arch, CachyOS, Manjaro, EndeavourOS:** `sudo pacman -U privmeet-bin-0.1.0-2-x86_64.pkg.tar.zst`.
- **Docker only, no desktop app:** `docker compose up -d` in a clone of the repository, then open http://127.0.0.1:8000. `latest` is now published, so there is no version to pin. Images: `ghcr.io/kashish1809/privmeet:0.1.0` (CPU) and `:0.1.0-gpu` (NVIDIA).

Everything is also on the project site, https://privmeet.olittechnologies.co.in, with copyable commands, screenshots and these notes.

The first meeting downloads the speech and summary models, about 2 GB on a low-end computer. Later meetings start at once.

### Meetings in
- **Upload** audio or video: MP3, WAV, M4A, MP4, WebM, OGG, Opus, FLAC, MKV and MOV. Drop several files at once and they are processed one after another.
- **Record** in the app: your microphone, and the audio of a shared browser tab or window, so a Meet, Zoom or Teams call in the browser can be recorded. Pause, resume and mute; title, notes and tags can be typed while recording.
- **Language:** detected automatically, or chosen when uploading; any language can also be translated to English.
- **Processing** shows each step (converting, transcribing, finding speakers, summarizing), how many meetings are ahead, a Cancel button, and an optional browser notification when the meeting is ready. A failed meeting keeps its reason and a Retry button.

### Notes out
- **Transcript** with speaker labels, synced to the audio player: the current line is highlighted, a click seeks, and the list follows playback. Filter by speaker, search with a match count, copy a line or everything, fix a line's text, or move it to another speaker.
- **Summary and key points** written by a local AI model, with an automatic title for untitled meetings. **Regenerate summary** reruns only that step, optionally with another template.
- **Action items** with owner and due date, checked off, edited or added by hand, and collected across all meetings on Home.
- **Participants** with talk time, renamed in place; the app suggests names it heard said in the meeting, and two speakers can be merged into one.
- **Ask a question** about a meeting and get an answer with `[mm:ss]` timestamps that jump to the moment.
- **Your own notes and tags** on every meeting, saved as you type.
- **Note templates** steer what the summary focuses on: General, Stand-up, One-on-one, Client call, Interview and Lecture built in, plus your own.

### Find, share and keep
- **Meetings list** with search across titles, notes, summaries and transcripts, filters for status, date and tag, sorting, and bulk delete or download.
- **Download** notes as PDF, Word, OpenDocument, Markdown, plain text or JSON; the transcript as SRT, VTT or CSV; action items as CSV or a calendar file; the audio as the original, MP3 or Opus; or a self-contained HTML page to send to someone. **Share** copies a clean summary for an email.
- **Models page:** your hardware tier, pick and download Whisper and summary models with progress, turn speaker labels on or off, and see the disk used by recordings, models and the database. Audio can be deleted after processing while notes and transcripts stay.
- **Backup and restore** every meeting, transcript, template and setting in one zip, with or without the audio. API keys are never included.
- **Keyboard shortcuts** for the list and meeting pages; press `?` to see them.

### Privacy
- Speech-to-text (Whisper via whisper.cpp), speaker labels (sherpa-onnx) and summaries (Ollama) all run locally.
- A cloud provider (ChatGPT, Claude, Gemini, Groq, OpenRouter or any OpenAI-compatible server) can be turned on in Settings, after a warning, to write summaries and answers. It receives the transcript text, never the audio.
- **Transcribe with this provider instead of on this machine** is the one setting that sends audio out. It is off by default.
- The sidebar shows "Self-hosted" with a green dot while everything is local, and turns amber and names the provider when either cloud setting is on. API keys stay on your machine and are never written into a backup.
- There is no login, so the app listens on 127.0.0.1 only. Do not expose port 8000 to a network.

### Look
- Eleven themes, each with its own pixel landscape: Indigo, Teal, Amber, Slate, Sakura, Pine, Dawn, Glacier, Neon Drive, Meadow, and a **custom theme** made from one colour, shareable as a code.
- A pixel font with pixel buttons, or a normal font with flat buttons.
- Works on phones and tablets, from the keyboard alone, and with screen readers.

### Desktop app (Windows and Linux)
- Installs Docker if it is missing (Docker Desktop through winget on Windows, Docker from your distribution on Linux), starts it if it is stopped, and says why with a button to try again if that fails. It downloads PrivMeet on first run with "Downloading n of m parts", and opens it in its own window. It uses the NVIDIA GPU automatically when there is one.
- Starts fast: its checks run at the same time, and a PrivMeet that is already running opens straight away.
- Checks free disk space, port 8000 and Docker's memory before starting, and explains each problem in plain words.
- System tray with Open, Start / Stop and Quit; keep running in the background, start on login, GPU on or off, a pinned version, and "Delete all PrivMeet data".
- The PrivMeet speech-bubble logo and the app's pixel font from the first screen on.
- Help menu: copy diagnostics (no meeting content is ever included), save logs, report a problem, and a check for new releases that never downloads anything by itself.

### Known issues
- Speaker labels can find one speaker too many in some MP3 recordings. Merge the extra speaker into the right one from the Participants card.
- "Copy link" gives an address that opens only on the computer running PrivMeet. Use the HTML share page or a download to send notes to someone.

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
