# Frequently asked questions

Short answers to what people ask before and after installing PrivMeet. Each answer points at
the document that goes into detail: the [README](../README.md) for running it, the
[user guide](USER_GUIDE.md) for using it, and [ARCHITECTURE.md](ARCHITECTURE.md) for how it
works.

## Privacy

### Does my audio leave my computer?

No, not by default. The recording, the transcript, the summary and the search index are all
made and kept on your machine by the PrivMeet server. Nothing is uploaded to a service.

There is one setting that changes this: **Settings → AI Model → "Transcribe with this provider
instead of on this machine"**. Turn it on and the audio is sent to that provider's speech API.
It is off unless you turn it on.

### What does a cloud provider see?

Only if you switch the summary model from **Ollama (on this machine)** to a cloud provider
(ChatGPT, Claude, Gemini, Groq, OpenRouter or your own OpenAI-compatible server). Then:

- The **transcript** is sent to that provider to write the summary, the key points, the action
  items and the answers to your questions.
- The **audio never leaves the machine** unless cloud transcription is also on.
- The provider sees your API key and your text, and its own privacy policy applies to it.

The sidebar card under the logo turns amber and names the provider whenever one of the two
settings is on, so the app never quietly stops being self-hosted. The full table is in the
[user guide](USER_GUIDE.md#what-stays-on-your-machine).

### Is there telemetry or analytics?

No. PrivMeet sends no usage data, crash reports or identifiers anywhere. The only network
traffic is what you ask for: pulling the Docker images and models, the local Ollama server, and
a cloud provider if you turn one on. The one request the desktop app makes by itself is an update
check: at launch it asks GitHub's releases API whether a newer PrivMeet is out, and only tells you.
It sends nothing about you or your meetings, downloads nothing, and stops when you turn off
**Check for updates automatically** in the desktop settings (the gear on the launcher).

### Why is there no login?

PrivMeet is a single-user app that runs on your own machine. There is no account to create and
no user table. The trade-off is that anyone who can reach port 8000 can read, upload and delete
every meeting, so the server binds to `127.0.0.1` and Docker publishes the port there only.
**Do not expose it to your network or the internet** without your own authentication in front of
it. [SECURITY.md](../.github/SECURITY.md) has the threat model.

## Hardware

### Will it run on my laptop?

Probably. The low tier needs about 6 GB of RAM, 4 CPU threads and about 12 GB of free disk for
the images and the models (they take about 10.5 GB). That tier transcribes with Whisper `base` on the CPU and turns
speaker labels off. A machine with 8 GB gets the mid tier: a larger Whisper model, a 3B summary
model and speaker labels. The [README](../README.md#hardware-tiers) has the table.

### Do I need a GPU?

No. Everything runs on the CPU, which is what the low tier is for. An NVIDIA GPU with the
Container Toolkit moves the tier to `high`: a larger Whisper model on CUDA and a 7B summary
model, so the transcript is more accurate and the summary better. Without a working driver the
server reports `"device": "cpu"` and carries on. See [Using an NVIDIA GPU](../README.md#using-an-nvidia-gpu).

### Why is my meeting so slow?

In order of likelihood:

1. **The first meeting downloads the models**, about 1 GB on the low tier. It waits at
   "Writing the notes" while the summary model arrives; later meetings are fast.
2. **A large model on a small machine.** The tier's recommended models are chosen to fit. A
   bigger Whisper model hears better and takes longer; a bigger summary model needs more RAM.
   The Models page warns with a **Heavy** badge.
3. **Speaker labels are on.** Diarization costs about 0.3 GB of memory and a noticeable share of
   the time. The low tier has it off.
4. **The recording is long.** Time grows with the length. A 10-minute file takes tens of seconds
   on the low tier and a couple of minutes on the mid tier; a two-hour meeting takes
   proportionally longer.
5. **The machine is busy.** The pipeline runs one meeting at a time and one heavy model at a
   time; other apps competing for RAM make it slower. Close them, or use `TIER=low`.

The measured numbers per stage are in [BENCHMARKS.md](BENCHMARKS.md).

## Your data

### Where are my meetings stored?

In one folder, `DATA_DIR`. It holds:

| Path | What is in it |
|---|---|
| `privmeet.sqlite3` | The database: meetings, transcript lines, notes, tags, questions, templates, settings. |
| `media/` | The uploaded recordings. |
| `models/` | The Whisper models and the speaker models, downloaded on first use. |

In Docker that folder is the `data` volume, mounted at `/data`; the Ollama models live in a
second volume, `ollama`. Without Docker the default is `native/server/data`, and `DATA_DIR`
moves it. Nothing is written outside that folder and the model volumes.

### How do I back up my meetings, or move them to another computer?

**Settings → General → Your data → Download backup.** The zip holds every meeting with its
transcript, notes, tags and questions, your own templates and your settings. API keys are never
included. Tick **Include recordings** for a much larger file that also carries the audio.

On the other machine, install PrivMeet, open the same page and press **Restore from backup**.
Meetings the server already has are skipped, never overwritten. The models are not in the
backup; they download again on the first meeting.

Copying the whole `data` folder (or the `data` volume) with the stack stopped works too, for
example `docker compose down` then copy the volume, then `docker compose up -d`.

### How do I bring meetings over from an install that ran the old Django backend?

Run the import command against the old SQLite database, with the same `DATA_DIR` the new server
uses:

```bash
privmeet-server import-django /path/to/old/backend/db.sqlite3
```

It copies the meetings, transcript lines, questions, your own templates and the audio files
(the old `media/` folder next to that database). Meetings already present are skipped. In
Docker, run it in the `web` container with the old database and media folder mounted.

### How do I delete a meeting?

Open it, use the kebab next to **Download** and choose **Delete meeting**; the same entry is on
each row of the Meetings list and on Home. It removes the meeting, its transcript and its audio
file from disk. There is no trash: the confirmation is the last step.

### How do I uninstall cleanly?

- **Docker:** `docker compose down -v` stops the stack and deletes both volumes, and with them
  every meeting and model. Then remove the images if you want the space back
  (`docker compose down --rmi all`).
- **Without Docker:** stop the server and delete the `DATA_DIR` folder and the folder you built
  it in.
- **Desktop app:** uninstall it as you would any app, then remove the PrivMeet containers and
  volumes with the two commands above; the app uses the same stack.
- **Arch package:** `pacman -R privmeet-bin`, then the same Compose cleanup.

Your browser also keeps small preferences (theme, font, recorder choices) in `localStorage`.
Clearing the site data for `127.0.0.1:8000` removes them.

## Using it

### Which file types work?

`.mp3`, `.wav`, `.m4a`, `.mp4`, `.webm`, `.ogg`, `.opus`, `.flac`, `.mkv` and `.mov`. The
server checks the extension, the size (2 GB by default, `MAX_UPLOAD_MB`) and then the file
itself with `ffprobe`, so a renamed file without an audio track is refused with "No audio
stream found" instead of failing later. The browser's own recorder produces `.webm` with Opus
audio, which is one of the supported types.

### Which languages does it understand?

Whisper detects the spoken language by itself and handles most of the languages it was trained
on, including English, Hindi, Tamil, Telugu, Bengali, Spanish, French and German. Accuracy
depends on the model: the low tier's `base` model is the weakest, and a larger model on the
Models page does noticeably better on accented speech and on languages other than English.

There is no language picker in the app yet. The upload endpoint already accepts `language` (an
ISO code such as `hi`, empty for auto-detect) and `translate=1` for English output; see
[API.md](API.md#post-apimeetings).

### How long can a meeting be?

There is no limit in the code beyond the 2 GB upload and your disk. Time grows with the length:
a 10-minute file takes tens of seconds on the low tier, and a 45–60 minute recording is the
case the pipeline is tested on. The summary is written in chunks and then combined, so a long
transcript does not overflow the model's context window. Very long recordings are best
processed on the mid or high tier.

### How do I record an online meeting's sound?

Open the meeting (Meet, Zoom, Teams) and PrivMeet's **Record** page, press **Share** and pick what to
share. Which sound you get depends on where PrivMeet is open:

- **Chrome or Edge:** pick the meeting's **tab** and tick **Share tab audio**. Only that tab's sound
  is recorded, mixed with your microphone.
- **The Linux desktop app and Firefox:** a single tab cannot be shared with its sound. Pick the
  screen or the meeting window; the computer's sound is recorded through the "PrivMeet system audio"
  input, so mute other sounds while recording.

The details are in [USER_GUIDE.md](USER_GUIDE.md#record--live).

### Why does the Linux desktop app show no camera or screen preview?

The Linux system web view (WebKitGTK) crashed when it drew live video, so the app turns that drawing
off. The camera and a shared screen are still recorded and processed; only the preview is missing,
and a note on the tile says so. If picking a window fails the first time, press **Share again**;
sharing the whole screen always works.

### Can I fix a name or a line in the transcript?

Yes for names: open the meeting, click the speaker's name in the **Participants** card and type
the right one. If two speakers are really one person, use **Merge into…**. Both survive a
reload and show up in search and in every export.

Lines can be fixed too: on the **Transcript** tab, use a line's edit button to correct its text or
move it to another speaker. The change shows in search and in the exports.

### Does it work without an internet connection?

Yes, once the Docker images and the models are on the machine. Transcription, speaker labels and
summaries all run locally. Without a connection the desktop app's update check simply fails and
says nothing. The first start and the
first meeting need the connection to download the images and the models.

### Can several people use one PrivMeet?

No. There are no accounts and no sharing between users: it is one person's app on one machine.
Two people can each run their own copy and move meetings between them with a backup zip
(above). Exposing one copy to a team means putting your own authentication in front of it; see
[SECURITY.md](../.github/SECURITY.md).

### Can I use it from my phone?

Not as it ships. The layout adapts to a phone-sized screen, but the server binds to
`127.0.0.1` and has no login, so another device cannot reach it safely. Use it on the machine
that runs it.

## Getting help

- Something in the app: the [user guide](USER_GUIDE.md), and the troubleshooting table at its
  end.
- Installing, Docker, the GPU or the environment variables: [README.md](../README.md).
- The HTTP API: [API.md](API.md).
- A bug or a security problem: [SECURITY.md](../.github/SECURITY.md) says how to report one privately;
  ordinary bugs go to the repository's issue tracker.


