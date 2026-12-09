# Benchmarks

## Rust pipeline speed, R1.22 (2026-11-18)

Same laptop (Ryzen 5 3500U, 4 cores / 8 threads, 5.7 GB, `cpu_threads` 4), the 150 s test
meeting, Whisper `base` and diarization on this machine, one run at a time with nothing else
heavy running. Stage times come from the meeting's status changes polled every 0.2 s; peak is
the server's tree RSS (`scripts/mem.py`). WER is against the Groq `whisper-large-v3` transcript
of the same file (3.8 % from the script itself), as the script is not in the repo; read it as a
change against the baseline, not as an absolute number. The summary stage was taken out of the
later runs (Groq's daily token limit was reached), so "local" is converting + transcribing +
diarizing.

| Change | Transcribe | Diarize | Local total | WER | Speakers | Peak RSS |
|---|---|---|---|---|---|---|
| Before (3 runs) | 35–36 s | 46 s | 81 s | 3.3 % | 3 | 441–489 MB |
| + diarization on 4 threads (3 runs) | 37–41 s | 30–31 s | 66–72 s | 3.3 % | 3 | 441–488 MB |
| + `base-q8_0` and Silero VAD (2 runs) | 25–30 s | 29–31 s | 54–61 s | 3.6 % | 3 | 379–414 MB |

Tried and dropped: `flash_attn` (transcription 48 s, slower), 8 Whisper threads (no gain), 8
diarization threads (37 s, slower), no temperature fallback (no gain), `base-q5_1` (35 s, no
gain over 16-bit). Summary with Groq adds 7–11 s, so a whole meeting is now about 62–72 s
against 91 s before and Python's ~51 s.

**Silence:** 5 minutes of silence took 33 s to transcribe; with VAD Whisper is not loaded
and the stage takes 1.8 s. Diarization now reads only the speech VAD found, and nothing when
there is no transcript: the whole 5 minutes of silence go through in 2.2 s (1.8 s + 14.5 s
before). The test meeting with 3 minutes of silence inserted (330 s): diarization 38.0 s ->
27.5 s, the same 150.6 s of speech as the plain meeting.

**Where diarization's time goes:** on the test meeting the models load in 1.2 s and the audio
takes 23.5–28.5 s on 4 threads (the server now logs both). sherpa-onnx's own CLI from the same
bundled build (v1.12.9) takes 23.6 s, so the server adds nothing; the stage time is the
library's. The Python environment is gone, so its share of the 51 s cannot be measured again.

**Speaker clustering is on an edge on this meeting.** The same audio always gives the same
labels, but moving it by about half a second (silence inserted at a pause, then glued out)
gives 3 speakers instead of 4 at threshold 0.8. The plain test meeting is 100 % speech, so it
is diarized whole and keeps its 4.

**Final (R1.22 cut, 2026-12-09):** the target, no more time than Python, was not reached: a
whole meeting stays at ~65 s against Python's ~51 s, with diarization (24–28 s) the gap. The
team cut the task here so Day 6 testing can start; the gains above are kept. The untried step,
for a later task: sherpa-onnx v2.0.1 (a newer ONNX Runtime) against the bundled v1.12.9 with
the CLI on the same file, which means a newer `sherpa-rs-sys`.

## Rust server vs the Django stack (2026-11-18)

The backend moved from Django + Celery + Redis + Postgres to one Rust binary (`native/server`).
Both were measured on the same 5.7 GB laptop, **one at a time with nothing else running**, on
the same data (the five demo meetings, then the 150 s English test meeting with 4 speakers).

**Method.** `scripts/mem.py` sums the RSS of a server and all its child processes, sampled every
0.1 s; PSS (shared pages split between processes) is read from `smaps_rollup`. Idle numbers are
taken after the same warm-up requests on both (every page's endpoints, each meeting's detail and
Word export, three times). `scripts/bench.sh <audio> [runs] [settings.json]` repeats the
processing runs for the Rust server.

### Idle, production setup

| | Processes | RSS | PSS |
|---|---|---|---|
| Django: gunicorn, master + 2 workers (as in the Docker image) | 3 | 132 MB | 97 MB |
| Celery worker, idle (`--concurrency 1`, in-memory broker) | 2 | 131 MB | 73 MB |
| **Django web + worker together** | 5 | **263 MB** | **170 MB** |
| **Rust server** (API, web app and pipeline) | 1 | **20 MB** | **11 MB** |

Postgres and Redis come on top of the Django column in Docker (their containers were capped at
256 MB and 64 MB); they were not measured here, as there is no Docker on this machine. The Rust
stack has neither.

### Processing the 150 s test meeting

Local Whisper `base` with diarization, summary by Groq (`openai/gpt-oss-120b`), names in the
vocabulary. Django ran as `runserver` with `CELERY_EAGER=1`, where each job runs in a child
process, as the Celery worker runs one task per child.

| | Run 1 | Run 2 | Run 3 | Server before | Server after 3 runs |
|---|---|---|---|---|---|
| Django (faster-whisper, sherpa-onnx) peak | 563 MB | 564 MB | 543 MB | 51 MB | 31 MB |
| Django wall time | 51 s | 51 s | 50 s | | |
| **Rust (whisper.cpp, sherpa-rs) peak** | **441 MB** | **488 MB** | **486 MB** | **16 MB** | **39 MB** |
| Rust wall time | 113 s | 109 s | 104 s | | |

- **Memory:** the Rust server peaks about 15 % lower, and idles 13 to 15 times lower than Django's web + worker. After a
  meeting it keeps about 25 MB of library code (ONNX Runtime, whisper.cpp) mapped, where Django's
  child process exits; `malloc_trim` after each job returns the freed heap.
- **Speed:** the Rust pipeline takes about twice as long. Of its ~105 s, transcription is ~40 s,
  diarization ~47 s and the summary ~15 s. Python had voice activity detection and multithreaded
  diarization; Rust had neither then. R1.22 (above) added both and brought it to ~65 s.

### Quality on the same meeting

| | WER | Names right | Speakers | Owners right |
|---|---|---|---|---|
| Django, cloud transcription (Groq) | 3.8 % | 17 of 17 | 4 | 3 of 5 |
| Rust, cloud transcription (Groq) | 3.8 % | 17 of 17 | 4 | 3 of 5 |
| Rust, local whisper.cpp `base` | 5.8 % | 16 of 17 | 4 | 3 of 5 |

### API parity

With Django's database imported into the Rust server (`privmeet-server import-django`), 68
requests answered identically on both: the list, search and filters, tags, action items,
templates, every meeting's detail, all nine export formats (the Word and OpenDocument files
compared part by part) and both audio conversions. List order and search ranking were compared
as sets, since Django's list order is undefined (its `GROUP BY` drops `Meta.ordering`) and its
SQLite search has no ranking. A further 32 requests on templates, the Models page and Test
Connection answered the same, apart from the wording of one socket error.

## Django stack, by stage (2026-11-14)

The sections below were measured on the earlier Python backend, with `scripts/bench.py` (removed
with it).


`scripts/bench.py` runs each pipeline stage in its own child process with `TIER=` forced,
the way the Celery worker runs one task per child, and records wall time, the Whisper
real-time factor (RTF = wall / audio length) and peak RSS per stage. For the LLM it also
records what `ollama ps` reports for the loaded model, since the model lives in the
Ollama process, not in the worker.

```
cd backend && uv venv -p 3.12 .venv && uv pip install -p .venv -r requirements.txt
.venv/bin/python ../scripts/bench.py meeting.mp3 --tiers low,mid --markdown
```

Needs ffmpeg, a running Ollama and, for diarization, `scripts/download_models.sh`. The first
run of a tier downloads its models; run it twice and keep the second numbers.

## Results, 10 min meeting (2026-11-14)

- **Audio:** the first 10 minutes of a synthetic planning meeting. Five voices from Windows text-to-speech, continuous speech, 64 kb/s MP3.
- **Machine:** Windows 11, AMD Ryzen 5 5600 (6 cores / 12 threads), 16 GB RAM, NVIDIA GTX 1650 4 GB (Turing, no tensor cores).
- **Setup:** Ollama 0.40, Python 3.12, faster-whisper on CTranslate2 4.9.
- **Low and mid** ran with Ollama forced onto the CPU (`CUDA_VISIBLE_DEVICES=-1`, `OLLAMA_VULKAN=false`), as on a machine without a GPU. `cpu_threads` = 6, half the threads.
- **Peak RSS** is the worker child. The LLM's memory is in the Ollama column.

| Tier | Stage | Model | Wall (s) | RTF | Peak RSS (MB) | Notes |
|---|---|---|---:|---:|---:|---|
| low | convert | ffmpeg | 0.2 | | 77 | |
| low | transcribe | base (cpu, int8, beam 1) | 16.1 | 0.03 | 769 | 74 segments |
| low | diarize | | | | | off for this tier |
| low | summarize | qwen2.5:1.5b, ctx 4096 | 27.7 | | 118 | Ollama: 1119 MB RAM |
| mid | convert | ffmpeg | 0.2 | | 77 | |
| mid | transcribe | small (cpu, int8, beam 5) | 69.4 | 0.12 | 936 | 43 segments |
| mid | diarize | sherpa-onnx | 32.9 | | 340 | 4 speakers |
| mid | summarize | qwen2.5:3b, ctx 8192 | 41.9 | | 118 | Ollama: 2308 MB RAM |
| high (before) | transcribe | large-v3-turbo (cuda, float16) | 255.8 | 0.43 | 1774 | |
| high (before) | diarize | sherpa-onnx | 33.1 | | 340 | 4 speakers |
| high (before) | summarize | qwen2.5:7b | 74.3 | | 118 | Ollama: 5158 MB, only 2153 MB in VRAM (58% on CPU) |
| **high (tuned)** | transcribe | large-v3-turbo (cuda, **int8_float16**) | 61.8 | 0.10 | 2026 | 67 segments |
| **high (tuned)** | diarize | sherpa-onnx | 32.9 | | 339 | 4 speakers |
| **high (tuned)** | summarize | **qwen2.5:3b** (GPU < 6 GB) | 29.6 | | 118 | Ollama: 2211 MB, all in VRAM |

**Totals for 10 minutes of audio:**
| Tier | Total | Peak RAM |
|---|---|---|
| Low | 44 s | worker 0.8 GB, then Ollama 1.1 GB; the two never overlap |
| Mid | 144 s | worker 0.9 GB, Ollama 2.3 GB |
| High, before | 363 s | |
| High, tuned | 125 s | 2.9x faster |

### Whisper on the 4 GB GPU, same file
| Model | Compute type | Beam | Wall (s) | RTF |
|---|---|---:|---:|---:|
| large-v3-turbo | float16 | 5 | 255.8 | 0.43 |
| large-v3-turbo | float16 | 1 | 222.1 | 0.37 |
| large-v3-turbo | int8_float16 | 5 | 62.2 | 0.10 |
| small | float16 | 5 | 62.0 | 0.10 |
| small | int8_float16 | 5 | 24.4 | 0.04 |

## What changed in `hw.py`
- **Low tier: no change.** Peak is 0.8 GB in the worker plus 1.1 GB in Ollama, far under the 2.5 GB limit, and RTF is 0.03, far under 1.0. The 5.7 GB / 8-thread target laptop is slower, but it has ~30x headroom on RTF. T3.6 measures it there.
- **High tier Whisper: `float16` → `int8_float16`.** It is 4x faster on a GPU without tensor cores and uses less VRAM. On tensor-core GPUs (RTX 20xx and later) the two are close, so one default covers both.
- **High tier on a GPU under 6 GB: the LLM drops to the mid tier's model (qwen2.5:3b).** qwen2.5:7b does not fit in 4 GB, so Ollama split it 58/42 CPU/GPU and it took 2.5x longer. `hw.gpu_vram_gb()` reads the size from `nvidia-smi`. `LLM_MODEL` still overrides it.
- **`hw.total_ram_gb()` now also works on Windows and macOS.** It used to read only `/proc/meminfo`, so a local Windows run reported 0 GB and always picked the low tier. Docker is unaffected.

## Notes
- **CUDA on a local Windows run** needs `cublas64_12.dll` and cuDNN 9 on `PATH`, e.g. `pip install nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*"` plus their `bin` folders. Without them, loading the high-tier Whisper fails with `Library cublas64_12.dll is not found`. T1.5 adds the CPU fallback for that case. The Docker image installs them with `GPU=1`.
- **Ollama on Windows** also uses Vulkan. Hiding a GPU from it needs `OLLAMA_VULKAN=false` as well as `CUDA_VISIBLE_DEVICES=-1`.
- **Accuracy is not measured here.** The summaries were checked by hand in T1.3.

## GPU path and CPU fallback (T1.5)

**How the GPU is used:**
- `compose.gpu.yml` gives the worker (Whisper) and Ollama the NVIDIA GPU. The web container gets none.
- The worker runs the GPU image: `ghcr.io/kashish1809/privmeet:<version>-gpu`, built from the same Dockerfile with `GPU=1`, which adds cuBLAS 12 and cuDNN 9.
- Its `build:` section lets `up --build` make that image from source.

**The fallback:** if loading the CUDA model or decoding the first segment fails, `pipeline/transcribe.py`:
1. logs the error,
2. switches the profile to `device="cpu", compute_type="int8"` (`hw.cpu_fallback`),
3. retries once.

The rest of the task (the LLM thread count) sees the CPU profile.

### Checked on this machine (GTX 1650 4 GB, Windows, no Docker)
Full pipeline, `TIER=high`, 3 min stand-up recording, `CELERY_EAGER=1`:

| Case | Whisper ran on | Result | Time |
|---|---|---|---:|
| CUDA libraries missing (no cuBLAS on PATH) | cpu / int8, after `CUDA transcription failed (Library cublas64_12.dll is not found or cannot be loaded); retrying on the CPU with int8` | done, 35 segments | 116 s |
| CUDA libraries present | cuda / int8_float16, no fallback | done, 34 segments | 60 s |

The CPU path on the low and mid tiers is unchanged; see the table above.

### Docker on an NVIDIA host: not run here (no Docker on this machine)
Steps to check it:
1. Install the NVIDIA driver and the NVIDIA Container Toolkit, then confirm the toolkit works:
   `docker run --rm --gpus all nvidia/cuda:12.4.1-base-ubuntu22.04 nvidia-smi`
2. Start the stack with the override:
   `docker compose -f compose.yml -f compose.gpu.yml up -d --build`
   `--build` makes the `-gpu` worker image locally until a release publishes it.
3. `docker compose exec worker python -c "import ctranslate2; print(ctranslate2.get_cuda_device_count())"` prints `1` or more.
4. `curl -s 127.0.0.1:8000/api/system/` shows `"tier": "high"` and `"device": "cuda"`.
5. Upload a file and confirm the worker log has no `retrying on the CPU` line.
6. `docker compose exec ollama ollama ps` shows the model at `100% GPU`.
7. To check the fallback, run with `NVIDIA_VISIBLE_DEVICES=void`. The worker logs the retry and the meeting still finishes.

Two follow-ups for other owners:
- `docker.yml` (Karthik) tags the GPU image only as `<version>-gpu`. A `latest-gpu` tag would let `compose.gpu.yml` work with the default `PRIVMEET_VERSION`.
- The desktop app (Kashish) copies `compose.gpu.yml`, but `tauri.conf.json` bundles only `compose.yml`.

## Idle footprint (R1.21, 2026-11-17)

5.7 GB laptop, CPU only, cloud mode (Groq), dev servers. Memory is resident plus swapped.

### Backend web process

| When | Before | After |
|---|---|---|
| Fresh, after `django.setup()` and the URLs | 78 MB | 48 MB |
| After `GET` system, meetings, models, templates, settings | 122 MB | 55 MB |
| After 3 meetings with `CELERY_EAGER=1` | ~157 MB (one day of use) | 58 MB (57 before them) |

What changed:
- **Pipeline imports:** LangChain, faster-whisper and the diarizer are imported inside the tasks.
- **`/api/system/`:** it reached `providers.py`'s module-level LangChain import; that import is now inside `chat()`.
- **`/api/models/`:** it imported faster-whisper for a repo table; it now finds the cache folders by name.
- **`has_cuda()`:** it skips importing ctranslate2 when `nvidia-smi` is missing.
- **Eager tasks:** with `CELERY_EAGER` each one runs as `manage.py runtask` in a child process, so its memory leaves when it exits.

### Whole app, idle

| Process | Memory |
|---|---|
| Django web process | 58 MB |
| Ollama, no model loaded | 19 MB |
| Browser tab | 16.6 MB JS heap |
| Django autoreloader (dev only) | 48 MB |
| Vite dev server (dev only) | ~300 MB |

### Browser CPU (headless Chromium, software compositing, Home at 1440 x 900)

| Theme | Before, idle | After, 60 s without input |
|---|---|---|
| Indigo | 4-6 % of a core | paused |
| Nether Gate | 18.7 % | 1.4 % |
| Ancient City | 15.4 % | paused |

While the page is in use, the blocky themes still cost about 16-19 % without a GPU. No single animation type dominates: switching any one off saved nothing measurable. With a GPU the compositor carries most of it.

How it was measured: CDP `Performance.getMetrics`, `TaskDuration` over 5 s; `ru_maxrss`; `/proc/<pid>/status` `VmRSS + VmSwap`.
