# Frontend test pass (T2.6)

Date: 2026-12-09. Branch `d6/kashish/T2.6-api-tests`, on `main` at `c1a7a08`.

## Setup

- `privmeet-server` (release build of `main`) on `127.0.0.1:8765`, a fresh `DATA_DIR`, the
  React build served by the server (`FRONTEND_DIST`), and `privmeet-server seed-demo`:
  Project Sync, Design Review, Team Sync ("Processed"), Sprint Planning (left at
  transcribing, failed by the startup reaper) and Client Onboarding (failed).
- `GET /api/system/` lists all 20 feature flags, so every flag-gated control should show.
- Ollama was not running, so nothing that asks the model was checked (Q&A answers,
  Regenerate summary finishing). Its failure path is covered by `cargo test`.

## API tests

`native/server/src/api_tests.rs` drives the axum router in-process (`tower::ServiceExt::oneshot`,
a temp `DATA_DIR`, no pipeline thread). `cargo test --release`: **53 passed, 0 failed**, of
which 9 are API tests:

| Test | Covers |
|---|---|
| `host_and_csrf_guard_the_api` | `/api/system/` sets `csrftoken` and lists the flags; a foreign Host is 400; a write with no token, or from another Origin, is 403 and changes nothing |
| `upload_accepted_with_fields` | a real 1 s WAV is 201 `queued`, titled from the file, ~1 s long, notes and tags saved; skipped when `ffprobe` is missing |
| `upload_rejects_bad_files` | `.txt` 400, an `.mp3` with no audio stream 400, 6 MB over the 5 MB limit 413, an unknown template or language 400; nothing rejected stays on disk |
| `list_and_search` | list rows carry `speakers` and `has_summary`; `?q=` finds the line and needs every word; a bad `status` is 400 |
| `patch_validates_and_saves` | non-object, bad JSON, non-string notes, more than 10 tags or a tag over 30 chars: 400; wrong-shaped title, names or items are ignored; a good PATCH saves |
| `delete_removes_the_file` | the row and the audio file are gone, the detail is 404 |
| `audio_ranges` | 200 with `Accept-Ranges`; `0-99` and `-10` are 206 with the right `Content-Range`; past the end is 416 `bytes */size` |
| `ask_only_when_done` | 409 unless `done`, 400 for an empty question, else a `pending` question readable at `/api/questions/<id>/` |
| `export_markdown` | `export.md` is Markdown named after the meeting; an unknown export is 404 |

## Manual checklist

Chrome 1xx (headless over CDP, and the desktop app's built-in Chromium pane). Firefox is not
installed on this machine: **the Firefox column was not run** and is left for someone who has it.

| Check | Chrome | Firefox |
|---|---|---|
| Home, Meetings, search, New Meeting, meeting page (all 4 tabs, `?t=`), Record, Templates, Models, Settings open with no page error, in Indigo, Teal, Amber and Slate, at 1280, 900 and 390 px | pass (156 page loads, 0 errors) | not run |
| `#/meetings?q=error` shows the matching lines under each meeting | pass | not run |
| **Download** (flags `exports`, `exports-office`, `exports-ics`, `audio-exports`): PDF, Markdown, Plain text, JSON, Word, OpenDocument, Transcript CSV, SRT, VTT, Action items CSV, Calendar, original audio, MP3, Opus | pass, all 14 entries shown | not run |
| **Share** (`share-page`): Copy summary, Copy link "Opens only on this computer", Download share page | pass | not run |
| Meeting kebab: Regenerate summary (`summarize`), Delete meeting | pass, both shown | not run |
| Transcript: speaker chips, search, Copy all, Copy line, Edit line (`transcript-edit`), player with play, ±10 s and mute | pass | not run |
| Participants: names, talk time, "Merge into another speaker" (`speaker-merge`) | pass | not run |
| Notes tab (`notes`, `tags`): editor and tag field enabled | pass | not run |
| New Meeting: template picker (`templates`, 6 options, General default), spoken language (`language`, 101 options, auto first), Translate to English, Record instead | pass | not run |
| Meetings: Status, Date, Tag (`tags`), Sort, Select mode | pass | not run |
| Failed meeting: error text and Retry | pass | not run |
| Keyboard: Tab reaches every control with a visible focus ring | pass (first 30 stops on every route) | not run |
| Cancel (`cancel`) and processing steps | not run: needs a meeting that is processing, and the pipeline had no Whisper model in this setup | not run |

## Found

- No bug in the API tests or in the Chrome pass.
- `UploadDropzone`'s hidden file input (`sr-only`) has no label of its own; Chrome names it
  through the drop zone, so the accessibility tree is fine, but axe may flag it. Worth an
  `aria-label` in a later polish task.

## Player: browser recordings (2026-12-15)

A recording made in the browser (MediaRecorder WebM, camera on) stores no length, and its
clock need not start at 0. On a real 65 s recording (`ffprobe`: start 1100.93 s, no duration):

| Engine | Before | After |
|---|---|---|
| WebKitGTK 4.1 (desktop app) | length shown as what had played so far ("01:03 / 00:01"); no seeking past it; `?t=30` cut to 2 s | plays the server's MP3 copy from memory: "00:30 / 01:05" for `?t=30`, skips and line clicks land |
| Chromium | clock from 1100.93 s; line clicks asked for times before the file's start | times and seeks shifted by the offset: `?t=30`, +10 s, line clicks and the seek bar land |
| Firefox | not run | not run |

- The copy needs the `audio-exports` flag. Without it, WebKitGTK shows the right length but
  still cannot seek past what it has played.
- **Server (Vinayak):** `audio.mp3` and `audio.opus` are sent without byte ranges, so the player
  has to fetch the copy whole. Range support there, or remuxing browser recordings at upload
  (`ffmpeg -c copy`, which writes the length and starts the clock at 0), would fix it at the root.
