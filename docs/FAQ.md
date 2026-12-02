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
a cloud provider if you turn one on. The desktop app's "Check for updates" opens the GitHub
releases page in your browser; the app itself makes no request.

### Why is there no login?

PrivMeet is a single-user app that runs on your own machine. There is no account to create and
no user table. The trade-off is that anyone who can reach port 8000 can read, upload and delete
every meeting, so the server binds to `127.0.0.1` and Docker publishes the port there only.
**Do not expose it to your network or the internet** without your own authentication in front of
it. [SECURITY.md](../SECURITY.md) has the threat model.

## Hardware

### Will it run on my laptop?

Probably. The low tier needs about 6 GB of RAM, 4 CPU threads and about 6 GB of free disk for
the images and the models. That tier transcribes with Whisper `base` on the CPU and turns
speaker labels off. A machine with 8 GB gets the mid tier: a larger Whisper model, a 3B summary
model and speaker labels. The [README](../README.md#hardware-tiers) has the table.

### Do I need a GPU?

No. Everything runs on the CPU, which is what the low tier is for. An NVIDIA GPU with the
Container Toolkit moves the tier to `high`: a larger Whisper model on CUDA and a 7B summary
model, so the transcript is more accurate and the summary better. Without a working driver the
server reports `"device": "cpu"` and carries on. See [Using an NVIDIA GPU](../README.md#using-an-nvidia-gpu).

### Why is my meeting so slow?

In order of likelihood:

1. **The first meeting downloads the models**, about 2 GB on the low tier. It waits at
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
