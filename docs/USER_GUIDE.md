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
