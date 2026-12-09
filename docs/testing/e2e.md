# End-to-end and resource test (T3.6)

Date: 2026-12-09. Branch `d6/karthik/T3.6-e2e`, on `main` at `c1a7a08`.

## What was run, and what was not

T3.6 asks for `docker compose up` from a fresh clone on the 5.7 GB laptop. **Neither Docker nor
that laptop was available**, so this run is the same pipeline without Docker:

- Windows 11, Ryzen 5 5600 (6 cores), 15.9 GB RAM, GTX 1650 4 GB (not used: CPU build).
- `privmeet-server` release build of `main`, a fresh `DATA_DIR`, `TIER=low` forced, so the
  low-end laptop's settings: Whisper `base` (8-bit file, Silero VAD), local diarization
  (sherpa-onnx models present, switched on through `PATCH /api/settings/`), Ollama
  `qwen2.5:1.5b` on the same machine.
- Memory is the peak working set, sampled every 500 ms, of `privmeet-server` and of the Ollama
  processes. These stand in for `docker stats` `web` and `ollama`.

**Still to do with Docker:** the fresh-clone `docker compose up` on the low-end laptop, and the
`docker stats` peaks, as the task describes. Nothing below depends on Docker, so the pipeline
results should carry over; the container's own overhead is not measured here.

## Input

A 57 s two-person meeting (two Windows voices, "Asha" and "Rohan": a login crash to fix by
Friday, icons from Priya, launch on 12 December, release notes by Wednesday, an ad budget of ten
thousand rupees) encoded four ways:

| File | Format | Size |
|---|---|---|
| `meeting.mp3` | MP3 64 kb/s | 455 KB |
| `meeting.wav` | 16 kHz mono PCM | 1.8 MB |
| `meeting.mp4` | H.264 video + AAC | 449 KB |
| `meeting.webm` | Opus 32 kb/s, as the browser recorder makes | 183 KB |

## Processing (second, clean run)

| File | Result | Stages | Total time | Peak server | Peak Ollama | Speakers |
|---|---|---|---|---|---|---|
| MP3 | done | transcribing → diarizing → summarizing | 63.5 s | 392 MB | 759 MB | 3 |
| WAV | done | same | 65.0 s | 392 MB | 759 MB | 2 |
| MP4 | done | same | 59.7 s | 391 MB | 760 MB | 2 |
| WebM (browser recording) | done | same | 58.7 s | 392 MB | 760 MB | 2 |

The first run (taken while a Rust build was compiling on the same CPU) gave 58–113 s and the
same memory; the first file there also paid for loading the models from disk.

All four: language "English", 9 transcript lines, a summary naming the launch date, the
login crash, the release notes and the budget, and action items with due dates ("Friday",
"Wednesday").

## Features on the finished meetings

| Check | Result |
|---|---|
| Search `login crash` | all 4 meetings, with the matching line |
| Q&A "Who fixes the login crash and by when?" | answered in 4 s with `[00:11] [00:17]` citations |
| Export `.md`, `.srt`, `.docx`, `.ics`, `audio.mp3` | all 200 (1.4 KB, 1.1 KB, 5.5 KB, 0.6 KB, 455 KB) |
| Retry with Ollama unreachable (`ollama_url` pointed at a closed port) | `failed`: "Could not reach Ollama at http://127.0.0.1:9: error sending request" |
| Retry with Ollama back | `done`, new summary |
| Delete | the meeting is gone (404) |

Ollama itself was not stopped (it serves other work on this machine); pointing the server
at a closed port gives the same failure path.

## Bugs found, for their owners

| Owner | Issue |
|---|---|
| Vinayak (LLM quality, `llm.rs` / diarization) | **Wrong owner** (**fixed** on `fix/vinayak/llm-owner`). Rohan says "I will fix the login crash by Friday", but every run listed "Asha: fix the login crash (Friday)": Asha asks, Rohan agrees, and the prompt's own example used the name Asha. Now the examples use no real name, the prompt says the owner is the one who agrees, `ground()` gives a task to the speaker whose "I will" clause matches it, and greetings ("Good morning Rohan", "Morning Asha") name the speakers. Re-summarizing the four meetings three times each: Rohan in all 21 runs. The extra ads-budget item (about half the runs) and the "Priya" suggestion for the split third speaker are **fixed** on `fix/vinayak/llm-grounding`: an item whose source lines neither ask for it nor take it on is dropped, and a model name for a speaker needs that speaker to be addressed by it or to say it. 28 more runs: one budget item left, worded so it matches no line. |
| Vinayak (`diarize.rs`) | **Three speakers on the MP3** in both runs, two on the other formats. The 64 kb/s MP3 shifts one turn's embedding past the clustering threshold. Seen before on silent-padded audio (BENCHMARKS.md, R1.22); worth a look at the threshold. |
| Vinayak (`llm.rs`) | **Duplicate items on one run**: the MP4 run in the first pass listed "write the release notes" and "Draft the release notes" with an empty owner beside the right one. **Fixed** on `fix/vinayak/llm-grounding`: draft and write count as the same task, and "Rohan, please draft" fills an empty owner. |

None of these blocks a release; the notes are still useful and editable.

## Not run

- Docker Compose, `docker stats`, the low-end laptop (above).
- A mid or GPU machine with the CUDA build.

## Reproduce: the test meeting

Windows PowerShell, with ffmpeg on `PATH`. Two built-in voices read the lines, ffmpeg joins
them and writes the four formats:

```powershell
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = $s.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name }
$dir = "$env:TEMP\pm-e2e"; New-Item -ItemType Directory -Force $dir | Out-Null
$lines = @(
 @(0,"Good morning Rohan. Let's go over the launch plan for the mobile app."),
 @(1,"Morning Asha. The beta build is ready, but the login screen still crashes on older phones."),
 @(0,"Then fixing the login crash comes first. Can you take that and finish it by Friday?"),
 @(1,"Yes, I will fix the login crash by Friday. I also need the final icons from design."),
 @(0,"I will ask Priya for the icons today. We agreed to launch on the twelfth of December."),
 @(1,"Good. Should we also write the release notes?"),
 @(0,"Yes. Rohan, please draft the release notes by Wednesday, and I will review them."),
 @(1,"Okay. One more thing, the budget for ads is still ten thousand rupees, right?"),
 @(0,"Correct, ten thousand rupees for the first month. That's all for today, thanks Rohan.")
)
$i = 0; $parts = @()
foreach ($l in $lines) {
  $s.SelectVoice($voices[$l[0] % $voices.Count]); $f = "$dir\p$i.wav"
  $s.SetOutputToWaveFile($f); $s.Speak($l[1]); $parts += $f; $i++
}
$s.Dispose()
($parts | ForEach-Object { "file '$($_ -replace '\\','/')'" }) -join "`n" | Set-Content "$dir\list.txt" -Encoding ascii
ffmpeg -y -f concat -safe 0 -i "$dir\list.txt" -af "apad=pad_dur=0.6" -ar 16000 -ac 1 "$dir\meeting.wav"
ffmpeg -y -i "$dir\meeting.wav" -b:a 64k "$dir\meeting.mp3"
ffmpeg -y -f lavfi -i "color=c=0x151d36:s=640x360:r=10" -i "$dir\meeting.wav" -shortest -c:v libx264 -pix_fmt yuv420p -c:a aac "$dir\meeting.mp4"
ffmpeg -y -i "$dir\meeting.wav" -c:a libopus -b:a 32k "$dir\meeting.webm"
```

## Reproduce: the measurement

Start the server on a fresh `DATA_DIR` (here `TIER=low PORT=8766`), then, per file, upload it
with the CSRF cookie and header, poll `GET /api/meetings/<id>/` every 500 ms until `done` or
`failed`, and keep the highest working set of the server and of Ollama seen while polling:

```powershell
$base = "http://127.0.0.1:8766"
$web = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-RestMethod "$base/api/system/" -WebSession $web | Out-Null
$token = ($web.Cookies.GetCookies($base) | Where-Object Name -eq "csrftoken").Value
$h = @{ "X-CSRFToken" = $token }
Invoke-RestMethod "$base/api/settings/" -Method Patch -WebSession $web -Headers $h -ContentType "application/json" -Body '{"diarize": true}'
$m = curl.exe -s -b "csrftoken=$token" -H "X-CSRFToken: $token" -F "file=@$env:TEMP\pm-e2e\meeting.mp3" "$base/api/meetings/" | ConvertFrom-Json
$t0 = Get-Date; $peak = 0
do {
  Start-Sleep -Milliseconds 500
  $m = Invoke-RestMethod "$base/api/meetings/$($m.id)/" -WebSession $web
  $mb = (Get-Process privmeet-server, ollama* -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum / 1MB
  $peak = [math]::Max($peak, $mb)
} while ($m.status -notin "done", "failed")
"{0} in {1:n1} s, peak {2:n0} MB" -f $m.status, ((Get-Date) - $t0).TotalSeconds, $peak
```

With Docker, read the same peaks from `docker stats --no-stream web ollama` in the loop instead
of `Get-Process`.
