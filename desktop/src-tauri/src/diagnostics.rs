//! "Copy diagnostics", "Save logs to file" and "Report a problem": what is needed to see why a
//! start failed, and nothing from a meeting.
//!
//! The server logs ids, stages and errors, not titles or transcripts. But an error can quote
//! anything (a provider's answer, the model's broken JSON) and can run over several lines. So
//! only lines of a known shape are kept, without the error text of a meeting, and every other
//! line of the server is dropped.

use std::process::Stdio;

use tauri::{AppHandle, Manager};

use crate::backend;

const REPO: &str = "https://github.com/kashish1809/PrivMeet";
const LOG_LINES: &str = "200";
const MAX_LINE: usize = 300;
/// Browsers and GitHub refuse very long addresses, so the issue gets the start of the text.
const MAX_ISSUE_BODY: usize = 4000;

/// Run a command and give its output, or one line that says it failed.
async fn output(mut cmd: tokio::process::Command) -> String {
    match cmd.stdin(Stdio::null()).output().await {
        Ok(out) => {
            let mut text = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !out.status.success() {
                text = format!("{text}\n(failed) {}", String::from_utf8_lossy(&out.stderr).trim());
            }
            let text = text.trim().to_string();
            if text.is_empty() { "(nothing)".to_string() } else { text }
        }
        Err(e) => format!("(could not run: {e})"),
    }
}

async fn docker(args: &[&str]) -> String {
    let mut cmd = tokio::process::Command::new("docker");
    cmd.args(args);
    output(cmd).await
}

async fn compose(app: &AppHandle, args: &[&str]) -> String {
    match backend::compose(app, None).await {
        Ok(mut cmd) => {
            cmd.args(args);
            output(cmd).await
        }
        Err(e) => format!("({e})"),
    }
}

/// "CachyOS (linux x86_64)", "windows x86_64".
fn system_name() -> String {
    let base = format!("{} {}", std::env::consts::OS, std::env::consts::ARCH);
    let pretty = std::fs::read_to_string("/etc/os-release").ok().and_then(|text| {
        text.lines()
            .find_map(|line| line.strip_prefix("PRETTY_NAME="))
            .map(|name| name.trim_matches('"').to_string())
    });
    match pretty {
        Some(name) => format!("{name} ({base})"),
        None => base,
    }
}

/// How a server line may start, and whether the rest of it is safe too. False keeps only the
/// part before "failed".
const KNOWN: &[(&str, bool)] = &[
    ("privmeet-server", true),
    ("downloading ", true),
    ("pull of ", true),
    ("diarization", true),
    ("voice activity", true),
    ("no speech found", true),
    ("VAD failed", true),
    ("freed ", true),
    ("dropping ", true),
    ("notes still ", true),
    ("whisper_", true),
    ("ggml_", true),
    ("thread '", true), // where it panicked; the message is on the next line and is dropped
    ("meeting ", false),
    ("summary of ", false),
    ("summary check failed", false),
    ("audio export of ", false),
];

/// One log line with nothing from a meeting in it, or None to leave it out.
fn clean_line(line: &str) -> Option<String> {
    let (service, message) = line.split_once(" | ").map_or(("", line), |(s, m)| (s.trim(), m.trim()));
    let kept = if service.contains("web") {
        let (_, safe) = KNOWN.iter().find(|(start, _)| message.starts_with(start))?;
        match message.split_once("failed") {
            Some((before, _)) if !safe => format!("{service} | {before}failed (reason left out)"),
            _ => format!("{service} | {message}"),
        }
    } else if message.contains("prompt") {
        return None; // Ollama with OLLAMA_DEBUG on logs what it is asked
    } else {
        line.to_string()
    };
    if kept.chars().count() <= MAX_LINE {
        return Some(kept);
    }
    Some(kept.chars().take(MAX_LINE).chain("…".chars()).collect())
}

async fn logs(app: &AppHandle) -> String {
    let text = compose(app, &["logs", "--tail", LOG_LINES, "--no-color"]).await;
    text.lines().filter_map(clean_line).collect::<Vec<_>>().join("\n")
}

/// Versions and container states: the part that also goes into a new issue.
async fn summary(app: &AppHandle) -> String {
    format!(
        "PrivMeet desktop {}\nSystem: {}\nDocker: {}\nDocker server: {}\nCompose: {}\n\nContainers:\n{}",
        env!("CARGO_PKG_VERSION"),
        system_name(),
        docker(&["--version"]).await,
        docker(&["info", "--format", "{{.ServerVersion}}"]).await,
        docker(&["compose", "version", "--short"]).await,
        compose(app, &["ps", "--all"]).await,
    )
}

/// Everything for "Copy diagnostics". `problem` is what the launcher shows: a container that was
/// never created has no log, so Docker's own message is often the only reason there is.
#[tauri::command]
pub async fn diagnostics(app: AppHandle, problem: Option<String>) -> String {
    let problem = problem.filter(|p| !p.trim().is_empty()).unwrap_or_else(|| "(none)".to_string());
    let problem: String = problem.chars().take(2000).collect();
    format!(
        "{}\n\nProblem shown:\n{problem}\n\nLast {LOG_LINES} log lines:\n{}\n",
        summary(&app).await,
        logs(&app).await
    )
}

/// Write the same text to the logs folder and say where.
#[tauri::command]
pub async fn save_logs(app: AppHandle, problem: Option<String>) -> Result<String, String> {
    let dir = app.path().app_log_dir().map_err(|e| format!("Could not find the logs folder: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    let seconds = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or_default();
    let path = dir.join(format!("privmeet-{seconds}.log"));
    let text = diagnostics(app.clone(), problem).await;
    std::fs::write(&path, text).map_err(|e| format!("Could not write {}: {e}", path.display()))?;
    Ok(path.display().to_string())
}

/// The releases page. The update check itself runs in the launcher page (one request to the
/// GitHub releases API, which "Check for updates automatically" in the settings turns off);
/// nothing is downloaded or installed by the app.
#[tauri::command]
pub async fn open_releases(app: AppHandle) -> Result<(), String> {
    backend::open_link(app, format!("{REPO}/releases")).await
}

/// Open a new issue in the browser with the versions filled in. The user reads it, adds the
/// rest and sends it: nothing is posted from here. The log is left for the user to paste.
#[tauri::command]
pub async fn report_problem(app: AppHandle) -> Result<(), String> {
    let body = issue_body(&summary(&app).await);
    backend::open_link(app, format!("{REPO}/issues/new?title={}&body={}", encode("Desktop app: "), encode(&body))).await
}

fn issue_body(summary: &str) -> String {
    let short: String = summary.chars().take(MAX_ISSUE_BODY).collect();
    format!(
        "**What happened**\n\n\n**What I expected**\n\n\n**Diagnostics**\n```\n{short}\n```\n\n\
         If it helps, paste the text from \"Copy diagnostics\" here. Read it first: this page is public.\n"
    )
}

/// Percent-encode for a query value: everything except the unreserved characters of RFC 3986.
fn encode(text: &str) -> String {
    let mut out = String::with_capacity(text.len() * 2);
    for byte in text.bytes() {
        if byte.is_ascii_alphanumeric() || b"-._~".contains(&byte) {
            out.push(byte as char);
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_nothing_a_meeting_could_have_said() {
        let line = "web-1  | meeting 1111-aaaa failed: 400 from the provider: \"Salary talk with Rohan\"";
        assert_eq!(clean_line(line).unwrap(), "web-1 | meeting 1111-aaaa failed (reason left out)");
        let line = "web-1  | summary check failed (bad answer: Rohan resigned), keeping the original";
        assert!(!clean_line(line).unwrap().contains("Rohan"));
        // the second line of an error, a panic message, anything unknown
        assert_eq!(clean_line("web-1  | {\"summary\": \"Rohan resigned\"}"), None);
        assert_eq!(clean_line("web-1  | [00:01] Rohan: hello"), None);
        assert_eq!(clean_line("ollama-1  | level=DEBUG msg=chat prompt=\"Rohan said\""), None);
    }

    #[test]
    fn keeps_what_explains_a_failed_start() {
        for line in [
            "web-1 | privmeet-server: cannot listen on 127.0.0.1:8000: address in use",
            "web-1 | pull of qwen2.5:1.5b failed: connection refused",
            "ollama-1  | time=2026 level=ERROR msg=\"model requires more system memory\"",
            "Error response from daemon: no such container",
        ] {
            assert_eq!(clean_line(line).as_deref(), Some(line));
        }
    }

    #[test]
    fn cuts_long_lines() {
        let long = format!("ollama-1 | {}", "é".repeat(900));
        assert_eq!(clean_line(&long).unwrap().chars().count(), MAX_LINE + 1);
    }

    #[test]
    fn encodes_a_query_value() {
        assert_eq!(encode("a b&c=#\n`é"), "a%20b%26c%3D%23%0A%60%C3%A9");
        assert_eq!(encode("v1.0-rc_2~"), "v1.0-rc_2~");
    }

    #[test]
    fn keeps_the_issue_short() {
        assert!(issue_body(&"x".repeat(100_000)).len() < MAX_ISSUE_BODY + 400);
    }
}
