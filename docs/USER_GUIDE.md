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
   model, about 2 GB on a low-end laptop. The status card says what it is doing. Later meetings
   start at once, and the models stay on disk.
3. The hardware tier is picked for you: `low` on a laptop without a GPU, `mid` with 8 GB of RAM,
   `high` with an NVIDIA GPU. The [README](../README.md#hardware-tiers) has the table and the
   environment variables that override it.

A five-minute tour: upload a file on **New Meeting**, wait for the status pill to read
**Summary Ready**, rename a speaker in the **Participants** card, download the notes with
**Download**, then pick another theme in **Settings → Appearance**.

## Home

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
   - **More** opens the input device picker, the "include tab or system audio" switch, a
     download of the recording and a discard.
   - **Leave** stops the recording and uploads it. **Stop Recording** in the header does the
     same.
6. The right column has a live waveform and your notes and tags for the meeting. They are
   uploaded with the recording.

After the upload the meeting page opens and processing starts. If the microphone is refused,
you can still record a shared tab's audio. If sharing is not available in the browser or the
desktop window, a note says so and the microphone still records. If the upload fails, the
recording stays in the tab with **Retry upload** and **Download**, so nothing is lost.

## The meeting page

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

The player sits above the transcript: play/pause, a seek bar, back and forward 10 seconds,
playback speed (0.75× to 2×, remembered), volume, and the current and total time. With the
recording removed, the player says "Audio was removed. Notes and transcript are kept."

- Click a line to jump the audio to that moment. The line being played is highlighted, and
  **Follow playback** keeps it in view; turn the switch off to scroll freely.
- **Search transcript** filters the lines and highlights the matches.
- The question box under the transcript answers questions about this meeting. Answers cite
  their moments as `[mm:ss]`; click a citation to seek there. It works on a finished meeting.

### Action Items

A table of the tasks the meeting produced: a checkbox, the task, the owner and the due date.
Task, owner and due are editable in place; leaving a field saves it. **Add Action Item** adds a
blank row, the bin removes one, and the checkbox marks it done. The same card appears in the
right column in its compact form.

### Notes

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

