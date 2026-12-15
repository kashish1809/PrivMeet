# PrivMeet user guide

PrivMeet turns a meeting recording into a transcript with speaker labels, a summary, key
points, action items and your own notes. You can search everything and ask questions about a
meeting. It runs on your own computer: the audio is processed there, and by default nothing is
sent anywhere else.

This guide walks through the app one screen at a time, in the order a new user meets them. If
you have not installed PrivMeet yet, start with the [README](../README.md) and come back here
once `http://127.0.0.1:8000` opens.

## Before the first meeting

1. Start PrivMeet, either with the desktop app or with `docker compose up -d`, then open
   `http://127.0.0.1:8000`. There is no login: anyone who can reach that address can read and
   delete your meetings, so keep it on your own machine.
2. The first meeting is slower than the rest. It downloads the speech model and the summary
   model, about 1 GB on a low-end laptop (the first start has already downloaded about 4 GB of
   Docker images; keep about 12 GB free for both). The status card says what it is doing. Later meetings
   start at once, and the models stay on disk.
3. The hardware tier is picked for you: `low` on a laptop without a GPU, `mid` with 8 GB of RAM,
   `high` with an NVIDIA GPU. The [README](../README.md#hardware-tiers) has the table and the
   environment variables that override it.

A five-minute tour: upload a file on **New Meeting**, wait for the status pill to read
**Summary Ready**, rename a speaker in the **Participants** card, download the notes with
**Download**, then pick another theme in **Settings → Appearance**.

## Home

![Home in the Indigo theme: the Welcome back hero with New Meeting, Quick Actions, and Recent Meetings with status pills](screenshots/home-indigo.png)

The page you land on. It has three parts.

- **Hero.** "Welcome back, <your name>" with a **New Meeting** button. The name comes from
  Settings → General; with no name it says just "Welcome back".
- **Quick Actions.** Start Recording (opens the recorder), Upload Audio (opens New Meeting) and
  View Templates.
- **Recent Meetings.** The five newest meetings. Each row has an icon, the title, the date, the
  length, the number of participants and a status pill. The kebab at the right offers **Open**,
  **Download** (the Markdown notes) and **Delete** (asks first). **View all** opens the Meetings
  page.

While a meeting is processing, its pill shows the stage and the percentage, and the list
refreshes by itself every two seconds until nothing is left to do.

## New Meeting

![New Meeting: the upload card with the drop zone, template and language options, and the Record instead card](screenshots/new-meeting-indigo.png)

Where a recording becomes a meeting. Reached from Home, and from **New Meeting** on the
Meetings page.

1. Drag an audio or video file onto the dashed area, or press Enter on it and pick one.
   Supported: `.mp3`, `.wav`, `.m4a`, `.mp4`, `.webm`, `.ogg`, `.opus`, `.flac`, `.mkv`, `.mov`.
   The default size limit is 2 GB (`MAX_UPLOAD_MB`).
2. Optionally type a **Title**. Leave it blank and the file name is used.
3. Press **Upload**. A progress bar shows the bytes going up; keep the tab open until it
   finishes.
4. The page opens the new meeting, which shows its processing status.

If the file is the wrong type or has no audio track, the message appears under the drop area
before or right after the upload, for example "No audio stream found".

The **Record instead** card opens the recorder. The **What happens next** card lists the three
stages, so you know what the wait is for: transcribe, label speakers, write notes.

## Record / Live

![Record / Live before recording starts: the You tile, the controls bar and the notes column](screenshots/record-indigo.png)

Records your microphone, optionally with the audio of a browser tab (a Meet, Zoom or Teams
call) and optionally the camera. It is not in the sidebar: open it from **Start Recording** on
Home, **Record instead** on New Meeting, or the red **Recording** pill in the top bar while a
recording is running.

1. Allow the microphone when the browser asks. The "You" tile shows the level.
2. Give the recording a title in the header. It is editable while you record.
3. Press **Start Recording**.
4. To capture an online meeting, press **Share**, pick the meeting tab and tick **Share tab
   audio**. A second tile shows what is being shared. The meeting's sound is mixed with your
   microphone.
5. The controls along the bottom:
   - **Mic** mutes and unmutes your microphone.
   - **Camera** turns the camera preview on or off. Video is recorded only if the camera is on
     before you press Record.
   - **Share** starts or stops sharing a tab or window.
   - **Record** starts, then pauses and resumes. A paused recording keeps its place.
   - **More** opens the input device picker, the "include tab or system audio" switch,
     **Reduce background noise** (on by default: it cuts hum, hiss and room noise between
     sentences from the microphone, and can be switched during a recording), a download of the
     recording and a discard.
   - **Leave** stops the recording and uploads it. **Stop Recording** in the header does the
     same.
6. The right column has a live waveform and your notes and tags for the meeting. They are
   uploaded with the recording.

**In the Linux desktop app** the window cannot share a single tab's sound. Press **Share** and pick
the screen or the window with the meeting; the app records the computer's sound through an input
called "PrivMeet system audio", and a note under the tiles says so. Everything the computer plays
is recorded, so mute other sounds during the meeting. If picking a window fails, the page shows
**Share again**; the whole screen always works. The camera and the shared screen are not previewed
in this app, but the recording is not affected. In Chrome or Edge you can still pick one tab with
**Share tab audio**.

After the upload the meeting page opens and processing starts. If the microphone is refused,
you can still record a shared tab's audio. If sharing is not available in the browser or the
desktop window, a note says so and the microphone still records. If the upload fails, the
recording stays in the tab with **Retry upload** and **Download**, so nothing is lost.

## The meeting page

![The Project Sync meeting page on the Summary tab: AI Summary and Key Points, with Action Items and Participants on the right](screenshots/meeting-summary-indigo.png)

Everything about one meeting. The header has the breadcrumb back to Meetings, the **Share** and
**Download** menus, and a kebab with **Delete meeting**. Below it are the logo tile, the title,
`date · length · participants` and a status pill.

- **Rename.** Click the title, type, then press Enter or click elsewhere. Escape cancels.
- **Status pill.** "Summary Ready" when the notes are written, "Processed" when the meeting is
  done but no summary was produced, and a stage with a percentage while it is still working.
- **Processing card.** Shows the stage (Queued, Converting the audio, Transcribing, Finding
  speakers, Writing the notes) and a progress bar. If a stage fails, the card shows the error
  and a **Retry** button, which runs the whole pipeline again from the uploaded file.

### Summary

One card: **AI Summary**, a paragraph, then **Key Points**, the decisions the model found.
While the meeting is still processing, the card says the summary appears when processing
finishes. A done meeting with no summary says so plainly.

### Transcript

![The Transcript tab: the audio player, speaker chips, transcript search and the speaker-coloured lines](screenshots/meeting-transcript-indigo.png)

The player sits above the transcript: play/pause, a seek bar, back and forward 10 seconds,
playback speed (0.75× to 2×, remembered), volume, and the current and total time. With the
recording removed, the player says "Audio was removed. Notes and transcript are kept."

- Click a line to jump the audio to that moment. The line being played is highlighted, and
  **Follow playback** keeps it in view; turn the switch off to scroll freely.
- **Search transcript** filters the lines and highlights the matches.
- The question box under the transcript answers questions about this meeting. Answers cite
  their moments as `[mm:ss]`; click a citation to seek there. It works on a finished meeting.

### Action Items

![The Action Items tab: a table of task, owner and due date with checkboxes](screenshots/meeting-action-items-indigo.png)

A table of the tasks the meeting produced: a checkbox, the task, the owner and the due date.
Task, owner and due are editable in place; leaving a field saves it. **Add Action Item** adds a
blank row, the bin removes one, and the checkbox marks it done. The same card appears in the
right column in its compact form.

### Notes

![The Notes tab: the notes editor with its saved hint and the tags under it](screenshots/meeting-notes-indigo.png)

Your own notes for the meeting, saved automatically a moment after you stop typing, and again
when you leave the page. The hint reads "Saving…" then "Saved". Tags sit under the editor: type
one and press Enter, remove it with the chip's ×. Up to 10 tags of 30 characters each.

### Right column

- **Action Items**, the compact card: checkbox, task and owner, with **Add Action Item**.
- **Participants**: everyone who spoke, with the share of talking time each had. Click a name
  to rename the speaker; the transcript updates at once. When the model guessed a name, a
  "Rename to <name>?" hint offers it. **Merge into…** moves every line of one speaker onto
  another, after a confirmation.

### Share and Download

**Share** copies the summary as plain text, copies the meeting link (which opens only on this
computer), opens the system share sheet where the browser has one, and, when the server
supports it, downloads a single-file `.html` page you can send to someone.

**Download** is grouped by what it produces:

- **Notes:** Markdown, plain text, JSON, and Word or OpenDocument where the server supports them.
- **Transcript:** CSV, and subtitles in SRT or VTT.
- **Action items:** CSV, and a calendar file (`.ics`) when an item has a due date the server
  can resolve.
- **Audio:** the original file, and MP3 or Opus conversions where the server supports them.

Every file is named after the meeting title. Empty groups do not appear.

## Meetings

![The Meetings list: search, the status, date, tag and sort filters, and meetings grouped by day](screenshots/meetings-indigo.png)

The full list, newest first, grouped by day. Each row has the icon, title,
`date · length · participants`, a status pill and a kebab with **Open**, **Download** and
**Delete**.

- **Search** looks at titles and transcript lines. Type in the box and the list narrows after a
  short pause; the search is kept in the address, so a reload keeps it.
- The top bar's search does the same thing from any page: press Enter there and you land here
  with the box filled in. `Ctrl+K` (or `Cmd+K`) jumps to that field.
- A meeting that is processing shows its stage and percentage, and the list refreshes every two
  seconds until everything is finished.

## Templates

![Templates: the six built-in note templates as cards, with the Default pill on General](screenshots/templates-indigo.png)

The note templates the summary can follow: General, Stand-up, One-on-one, Client call,
Interview and Lecture are built in. Each card shows the name, the description, a **Default**
pill on the one in use and a **Built-in** tag, plus **What it asks the AI** with the exact
instructions.

- **Set as default** makes a template the one new meetings are summarized with.
- **Use** opens New Meeting.
- **New Template** opens a dialog with a name, a description and the instructions. Your own
  templates get a pencil to edit and a bin to delete; built-ins cannot be changed.

## Models

![Models: the hardware card, the Whisper sizes, the summary model, speakers and storage](screenshots/models-indigo.png)

Everything that runs the pipeline, and what it costs in memory.

- **Hardware:** the tier, the memory, and whether it runs on the CPU or an NVIDIA GPU.
- **Speech to text:** the Whisper sizes with their memory and download size, the recommended
  one and the ones already downloaded. Pick one; a larger model hears better and is slower. A
  **Heavy** warning appears when the choice needs more memory than the machine is tuned for.
- **Summaries:** the Ollama models installed on this machine, the one in use and the
  recommended one. Pick one, delete one (not the one in use), or download another by name with
  a progress bar. A **Cloud** badge appears when Settings points at a cloud provider.
- **Speakers:** the switch that tells speakers apart, and whether the speaker models are
  present. Without them, speaker labels are skipped.
- **Storage:** the space used by recordings, models and the database, the free space on the
  disk, and **Keep recordings after processing**. Turn it off and the audio is deleted once a
  meeting is done; the transcript, notes and exports stay.

## Settings

Four tabs.

### General

![Settings, General tab: display name, title format and Your data backup and restore](screenshots/settings-general-indigo.png)

- **Display name:** shown on Home and as the initials in the top-right avatar.
- **Names and terms:** people, products and spellings the transcript should get right, comma
  separated.
- **Default title for new recordings:** the pattern used for a recording that has no title.
  Uploaded files keep their file name.
- **Your data:** download a backup (meetings, transcripts, notes, questions, your own templates
  and settings, with or without the recordings) and restore one. A restore adds the meetings
  this server does not have and never overwrites one it does.

### AI Model

![Settings, AI Model tab: provider, model, server URL with Test Connection](screenshots/settings-ai-model-indigo.png)

The provider that writes summaries, key points, action items and answers.

- **Ollama (on this machine)** is the default and keeps everything local. **Server URL** and
  **Test Connection** check the Ollama server; **Model name** picks the installed model. The
  next meeting uses the new choice.
- The cloud providers (ChatGPT, Claude, Gemini, Groq, OpenRouter, or any OpenAI-compatible
  server) ask for confirmation first, because the transcript is then sent to that provider.
  Paste an API key, press **Test Connection**, pick a model. The audio still stays on this
  machine unless you also turn on cloud transcription.
- **Transcribe with this provider instead of on this machine** sends the audio to that
  provider's speech API. It is off by default and is the one setting that moves audio off the
  machine.
- **Advanced options:** context length (`num_ctx`), CPU threads, and **Find speakers
  (diarization)**.

### Recording

![Settings, Recording tab: default microphone, system audio and camera defaults](screenshots/settings-recording-indigo.png)

- **Default microphone** for the recorder.
- **Include tab or system audio when sharing.**
- **Turn the camera on when the recorder opens.**

These three are stored in this browser, not on the server.

### Appearance

![Settings, Appearance tab: a card for each of the eleven themes, Custom last with its pencil](screenshots/settings-appearance-indigo.png)

A card per theme, with a small preview and a caption, and a ring on the chosen one. Eleven:
Indigo (default), Teal, Amber, Slate (light), Sakura, Pine, Dawn (light), Glacier (light), Neon
Drive, Meadow (light), and **Custom** last. The pencil on the Custom card opens its editor:
accent colour, light or dark, neutral tint, landscape, and Home's greeting, with a contrast
check for body text, links and buttons. **Font** switches between the pixel font (Monocraft)
and a normal one.

Picking a theme re-colours every screen at once, including the landscape behind the page.

The same two screens in the other three themes of the mockup:

| Theme | Home | Meeting page |
|---|---|---|
| Teal | ![Home in the Teal theme](screenshots/home-teal.png) | ![The meeting page in the Teal theme](screenshots/meeting-summary-teal.png) |
| Amber | ![Home in the Amber theme](screenshots/home-amber.png) | ![The meeting page in the Amber theme](screenshots/meeting-summary-amber.png) |
| Slate (light) | ![Home in the Slate light theme](screenshots/home-slate.png) | ![The meeting page in the Slate light theme](screenshots/meeting-summary-slate.png) |

## What stays on your machine

By default, everything: the audio, the transcript, the summary and the search index. The
speech model and the summary model run on your computer, and the app sends no telemetry. The
desktop app asks GitHub at launch whether a newer PrivMeet is out (it only tells you, and
**Check for updates automatically** in the desktop settings turns it off).

Two settings change that, and both are opt-in:

| Setting | What leaves the machine |
|---|---|
| A cloud provider in **Settings → AI Model** | The **transcript** (never the audio) is sent there to write summaries, key points, action items and answers. That provider bills your API key. |
| **Transcribe with this provider instead of on this machine** | The **audio** is sent to that provider's speech API. |

The sidebar card under the logo says **Self-hosted** with a green dot while everything is
local. It turns amber and names the provider when one of the two settings above is on. API keys
are stored on your machine, are never written into a backup, and can be removed with
**Unlink**.

## When something goes wrong

| What you see | What to do |
|---|---|
| The microphone is refused | Allow it in the browser's site settings, then press **Try again**. You can still record a shared tab's audio. |
| "No audio stream found" | The file has no audio track or is not really a media file. Convert it with ffmpeg or pick another file. |
| A meeting fails | Open it, read the error on the status card and press **Retry**. The uploaded file is kept. |
| "Ollama is not answering" | The local model server is down. Start it (`docker compose restart ollama`), then retry. |
| The first meeting takes minutes at "Writing the notes" | The summary model is still downloading. Watch `docker compose logs -f ollama`; later meetings are fast. |
| The page does not open | Check that the server is running and that port 8000 is free. [README](../README.md#troubleshooting) has the rest. |
