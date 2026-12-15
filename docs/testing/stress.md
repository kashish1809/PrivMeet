# Stress and load test (0.1.6)

Date: 2026-12-14 to 2026-12-15. Run before the 0.1.6 release on the 5.7 GB laptop (CPU only), with the
PrivMeet Docker image built from the release branch and run as a separate test copy on port 8001, so
the real app on port 8000 was not touched.

## Setup

- Transcription and summaries: first local (Whisper `base`, `qwen2.5:1.5b` through Ollama, diarization
  on), then Groq as the cloud provider for both, with diarization still local.
- Test audio: a public talk downloaded once and cut into 60-second and 5-minute clips in ten formats
  (mp3, wav, m4a, mp4, webm, ogg, opus, flac, mkv, mov), plus two minutes of silence, a truncated MP3
  and random bytes named `.mp3`.
- The laptop was kept awake with `systemd-inhibit` during each run (see "Faults found", 1).

## Scenarios and results

| Scenario | Observed | Result |
|---|---|---|
| Upload and input checks | damaged file refused at upload with 400; bad extensions, oversize, missing CSRF, foreign Origin and Host refused | Pass |
| Ten uploads at once | accepted in 0.3 s and queued in the right order | Pass |
| All ten formats, 60 s each (local) | every meeting reached done | Pass |
| Five 5-minute meetings (Groq) | 70–110 s each, 85–95 transcript lines, all summarised | Pass |
| Load during processing | 54,401 requests in 60 s (local run, median 12 ms, worst 105 ms) and 44,858 in 60 s (Groq run), no errors | Pass |
| Groq rate limit | hit 5 times; each time the server waited ("trying again" in the log) and every summary finished | Pass |
| Silence and a truncated MP3 | both processed; silence gives no transcript lines and says no speech was found | Pass |
| Meeting features | exports, Q&A with timestamps, line edits, speaker rename and merge, regenerate summary, delete audio, templates | Pass |
| Cancel and retry | the meeting stopped and was reprocessed | Pass |
| Backup and restore | the backup restored into an empty copy | Pass |
| Interface | 168 page loads (every route, four themes, three widths) with no page errors | Pass |

Peak memory on the laptop with diarization on, the browser, the desktop and the test tools running was
4.4 of 5.7 GB.

## Faults found and fixed before 0.1.6

1. A meeting was marked "worker crashed" after the laptop slept for hours in the middle of a run; a
   meeting the live worker still holds is no longer marked stale.
2. Random bytes named `.mp3` were accepted and failed later with a raw FFmpeg message; they are now
   refused at upload, and FFmpeg errors are shown readably.
3. `qwen2.5:1.5b` sometimes repeated itself until Ollama stopped it; the server retries once with a
   repetition penalty.
4. A failed summary marked the whole meeting as failed although its transcript was complete; the
   message now says the transcript is ready and points to Regenerate summary.
5. The cloud model wrote "Thank you" and similar lines into silent recordings; those are dropped.
6. The Models page scrolled sideways on phones.

## Known limits seen in the run

- Cancel during speaker detection on a long meeting took minutes; during transcription it stops within
  seconds.
- An upload over the size limit shows "network error" instead of "file too big".

Both are open items in [HANDOFF.md](../HANDOFF.md).
