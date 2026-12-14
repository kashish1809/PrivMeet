//! ffmpeg and ffprobe, always as list arguments, never through a shell.

use std::path::Path;
use std::process::{Command, Output, Stdio};
use std::time::{Duration, Instant};

/// Run a command, killing it when it takes longer than `limit` (std's Command has no timeout).
pub fn run(cmd: &mut Command, limit: Duration) -> Result<Output, String> {
    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("cannot run {:?}: {e}", cmd.get_program()))?;
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(_)) => return child.wait_with_output().map_err(|e| e.to_string()),
            Ok(None) if start.elapsed() > limit => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("{:?} took longer than {} s", cmd.get_program(), limit.as_secs()));
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(50)),
            Err(e) => return Err(e.to_string()),
        }
    }
}

/// Duration in seconds by decoding the file: a browser MediaRecorder WebM has no duration in
/// its header, so ffprobe says "N/A" (bug B3). The last ffmpeg "time=" stamp is the real end.
pub fn decoded_duration(path: &Path) -> Result<f64, String> {
    let out = run(
        Command::new("ffmpeg").args(["-nostdin", "-v", "error", "-stats", "-i"]).arg(path).args([
            "-vn", "-ac", "1", "-ar", "16000", "-f", "null", "-",
        ]),
        Duration::from_secs(600),
    )?;
    let err = String::from_utf8_lossy(&out.stderr);
    let last = err.rsplit("time=").next().filter(|_| err.contains("time=")).unwrap_or("");
    let stamp: String = last.chars().take_while(|c| c.is_ascii_digit() || *c == ':' || *c == '.').collect();
    let parts: Vec<f64> = stamp.split(':').filter_map(|p| p.parse().ok()).collect();
    Ok(match parts[..] {
        [h, m, s] => h * 3600.0 + m * 60.0 + s,
        _ => 0.0,
    })
}

/// The duration in seconds (0 if unknown) when the file has an audio stream, else None.
pub fn probe(path: &Path) -> Option<f64> {
    let out = run(
        Command::new("ffprobe")
            .args(["-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type:format=duration", "-of", "json"])
            .arg(path),
        Duration::from_secs(120),
    )
    .ok()
    .filter(|o| o.status.success())?;
    let data: serde_json::Value = serde_json::from_slice(&out.stdout).unwrap_or_default();
    if data["streams"].as_array().is_none_or(|s| s.is_empty()) {
        return None;
    }
    let duration = data["format"]["duration"].as_str().and_then(|d| d.parse::<f64>().ok()).unwrap_or(0.0);
    if duration > 0.0 {
        return Some(duration);
    }
    // No duration in the header (a browser MediaRecorder WebM): decode it to find out. A file
    // that decodes to nothing is not audio, whatever its streams claim: random bytes named
    // .mp3 probe as MPEG audio and used to be accepted, then failed with a raw ffmpeg dump.
    match decoded_duration(path) {
        Ok(d) if d > 0.0 => Some(d),
        Ok(_) => None,
        Err(_) => Some(0.0), // the decode timed out or could not run: let the pipeline decide
    }
}

/// ffmpeg's error output as one short line a user can read: "[mp3float @ 0x55bd…] " prefixes
/// and "Last message repeated" noise dropped, the last distinct message kept.
fn ffmpeg_reason(stderr: &str) -> String {
    let lines: Vec<String> = stderr
        .lines()
        .map(|l| {
            let l = l.trim();
            match (l.starts_with('['), l.find("] ")) {
                (true, Some(i)) => l[i + 2..].trim().to_string(),
                _ => l.to_string(),
            }
        })
        .filter(|l| !l.is_empty() && !l.starts_with("Last message repeated"))
        .collect();
    let last = lines.last().cloned().unwrap_or_default();
    last.chars().take(120).collect()
}

/// Any audio or video file to 16 kHz mono 16-bit PCM, what Whisper and the diarizer expect.
pub fn to_wav(src: &Path, dst: &Path) -> Result<(), String> {
    let out = run(
        Command::new("ffmpeg").args(["-nostdin", "-y", "-v", "error", "-i"]).arg(src).args([
            "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le",
        ]).arg(dst),
        Duration::from_secs(3 * 3600),
    )?;
    if out.status.success() {
        Ok(())
    } else {
        let reason = ffmpeg_reason(&String::from_utf8_lossy(&out.stderr));
        let mut msg = "This file could not be read as audio: it may be damaged or cut short.".to_string();
        if !reason.is_empty() {
            msg.push_str(&format!(" (ffmpeg: {reason})"));
        }
        Err(msg)
    }
}

/// `wav` cut into FLAC pieces of `seconds` for a provider's upload limit: (offset, bytes).
/// FLAC is lossless and about half the size of the WAV; a piece's timestamps are its own
/// plus the offset.
pub fn flac_chunks(wav: &Path, seconds: f64, limit_bytes: usize) -> Result<Vec<(f64, Vec<u8>)>, String> {
    let total = probe(wav).unwrap_or(0.0);
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    let mut offset = 0.0;
    while offset < total.max(0.1) {
        let piece = dir.path().join(format!("{}.flac", out.len()));
        let res = run(
            Command::new("ffmpeg")
                .args(["-nostdin", "-y", "-v", "error", "-ss", &format!("{offset:.3}"), "-t", &seconds.to_string(), "-i"])
                .arg(wav)
                .args(["-ac", "1", "-ar", "16000", "-c:a", "flac"])
                .arg(&piece),
            Duration::from_secs(3600),
        )?;
        if !res.status.success() {
            return Err("ffmpeg could not cut the audio".into());
        }
        let blob = std::fs::read(&piece).unwrap_or_default();
        if blob.is_empty() {
            break;
        }
        if blob.len() > limit_bytes {
            return Err(format!(
                "A {} s piece of this recording is {} MB, over what the provider accepts. Transcribe on this machine instead.",
                seconds as i64,
                blob.len() / 1024 / 1024
            ));
        }
        out.push((offset, blob));
        offset += seconds;
    }
    Ok(out)
}

/// The media type a browser needs to play a stored upload.
pub fn content_type(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).as_deref() {
        Some("mp3") => "audio/mpeg",
        Some("wav") => "audio/x-wav",
        Some("m4a") => "audio/mp4",
        Some("mp4") => "video/mp4",
        Some("webm") => "video/webm",
        Some("ogg" | "opus") => "audio/ogg",
        Some("flac") => "audio/flac",
        Some("mkv") => "video/x-matroska",
        Some("mov") => "video/quicktime",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn have_ffmpeg() -> bool {
        Command::new("ffprobe").arg("-version").output().is_ok() && Command::new("ffmpeg").arg("-version").output().is_ok()
    }

    #[test]
    fn ffmpeg_reason_is_short_and_readable() {
        let raw = "[mp3float @ 0x55bd33a47580] Header missing\n    Last message repeated 26 times\n\
                   [mp3float @ 0x55bd33a8bf00] Header missing\n\
                   Error while decoding stream #0:0: Invalid data found when processing input\n";
        assert_eq!(ffmpeg_reason(raw), "Error while decoding stream #0:0: Invalid data found when processing input");
        assert_eq!(ffmpeg_reason(""), "");
        assert!(ffmpeg_reason(&"x".repeat(500)).len() <= 120);
    }

    #[test]
    fn random_bytes_are_not_audio() {
        if !have_ffmpeg() {
            return; // CI and the Docker build have ffmpeg; skip on a bare machine
        }
        let dir = tempfile::tempdir().unwrap();
        let junk = dir.path().join("junk.mp3");
        // a fixed pseudo-random pattern, so the test is the same every run
        let mut x: u32 = 0x1234_5678;
        let bytes: Vec<u8> = (0..200_000)
            .map(|_| {
                x ^= x << 13;
                x ^= x >> 17;
                x ^= x << 5;
                x as u8
            })
            .collect();
        std::fs::write(&junk, bytes).unwrap();
        assert_eq!(probe(&junk), None);
        let err = to_wav(&junk, &dir.path().join("out.wav")).unwrap_err();
        assert!(err.starts_with("This file could not be read as audio"), "{err}");
        assert!(!err.contains("@ 0x"), "{err}");
    }

    #[test]
    fn real_audio_still_probes() {
        if !have_ffmpeg() {
            return;
        }
        let dir = tempfile::tempdir().unwrap();
        let wav = dir.path().join("tone.webm");
        let ok = Command::new("ffmpeg")
            .args(["-nostdin", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-c:a", "libopus"])
            .arg(&wav)
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
        if !ok {
            return; // an ffmpeg without libopus
        }
        let d = probe(&wav).expect("a 2 s tone is audio");
        assert!((d - 2.0).abs() < 0.2, "{d}");
    }
}
