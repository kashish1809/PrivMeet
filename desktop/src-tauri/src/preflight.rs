//! Checks the launcher makes before it starts the stack: disk space, port 8000, Docker's
//! memory, and whether the images still have to be downloaded. What to say about each is the
//! launcher's job; this module only measures.

use std::collections::HashMap;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{AppHandle, Manager};
use tokio::net::{TcpListener, TcpStream};

use crate::backend::{self, API_HOST, API_PORT, PROJECT};

#[derive(Serialize)]
pub struct Preflight {
    /// "free", "privmeet" (it answers, or its container is starting) or "other".
    pub port: &'static str,
    /// An image is missing, so starting means downloading.
    pub first_run: bool,
    /// Free space where Docker stores images, in bytes. None when it could not be read.
    pub free_bytes: Option<u64>,
    /// Memory Docker may use, in bytes.
    pub docker_memory: Option<u64>,
}

#[tauri::command]
pub async fn preflight(app: AppHandle) -> Result<Preflight, String> {
    // Independent checks, run together: this used to be a row of docker calls one after another.
    let (port, first_run, free_bytes, docker_memory) =
        tokio::join!(port_state(), images_missing(&app), free_space(&app), docker_memory());
    Ok(Preflight { port, first_run: first_run?, free_bytes, docker_memory })
}

async fn docker_memory() -> Option<u64> {
    backend::docker_info().await.ok()?.mem_total
}

/// Who has port 8000. An answer from PrivMeet wins; then anything that accepts a connection or
/// holds the port is someone else, unless our own container is still starting.
async fn port_state() -> &'static str {
    let status = backend::backend_status().await;
    let ours = status.running && status.system.is_some_and(|s| s.get("tier").is_some());
    if ours {
        return "privmeet";
    }
    if !taken(API_PORT).await {
        return "free";
    }
    let project = format!("label=com.docker.compose.project={PROJECT}");
    let web = backend::docker_capture(&[
        "ps", "-q", "--filter", &project, "--filter", "label=com.docker.compose.service=web",
    ])
    .await
    .unwrap_or_default();
    if web.is_empty() { "other" } else { "privmeet" }
}

/// Whether something on this computer holds the port. Connecting finds a program listening on
/// every address, which Windows would still let us bind; binding finds one that does not answer.
async fn taken(port: u16) -> bool {
    TcpStream::connect((API_HOST, port)).await.is_ok()
        || matches!(
            TcpListener::bind((API_HOST, port)).await,
            Err(e) if matches!(e.kind(), ErrorKind::AddrInUse | ErrorKind::PermissionDenied)
        )
}

/// Ask compose which images the stack uses (that follows a pinned version) and look for each.
async fn images_missing(app: &AppHandle) -> Result<bool, String> {
    let out = backend::compose(app, None)
        .await?
        .args(["config", "--images"])
        .output()
        .await
        .map_err(|e| format!("Could not run docker compose: {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    let images: Vec<&str> = stdout.lines().map(str::trim).filter(|l| !l.is_empty()).collect();
    if images.is_empty() {
        return Ok(false);
    }
    // One inspect for all of them: it fails when any one is missing.
    let mut args = vec!["image", "inspect", "--format", "{{.Id}}"];
    args.extend(images);
    Ok(backend::docker_capture(&args).await.is_err())
}

/// Free space on Docker's own disk where this machine can see it, else on the app's. With
/// Docker Desktop the images are inside a virtual disk, which lives on the app's disk.
async fn free_space(app: &AppHandle) -> Option<u64> {
    let root = backend::docker_info().await.map(|info| info.root_dir).unwrap_or_default();
    if !root.is_empty() {
        if let Some(free) = free_at(Path::new(&root)).await {
            return Some(free);
        }
    }
    let data: PathBuf = app.path().app_data_dir().ok()?;
    free_at(&data).await
}

#[cfg(unix)]
async fn free_at(path: &Path) -> Option<u64> {
    let out = backend::command("df").arg("-Pk").arg(path).output().await.ok()?;
    if !out.status.success() {
        return None;
    }
    parse_df(&String::from_utf8_lossy(&out.stdout))
}

/// `df -Pk`: a header, then one line whose fourth column is the free 1 KiB blocks. The first
/// column can contain spaces on macOS, so count from the capacity column ("42%") instead.
#[cfg(unix)]
fn parse_df(text: &str) -> Option<u64> {
    let columns: Vec<&str> = text.lines().nth(1)?.split_whitespace().collect();
    let capacity = columns.iter().position(|c| c.ends_with('%'))?;
    columns.get(capacity.checked_sub(1)?)?.parse::<u64>().ok().map(|kib| kib * 1024)
}

#[cfg(windows)]
async fn free_at(path: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;

    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    let mut free = 0u64;
    unsafe { GetDiskFreeSpaceExW(PCWSTR(wide.as_ptr()), Some(&mut free), None, None).ok()? };
    Some(free)
}

/// Counts image parts while `docker compose pull` runs, from its plain output:
/// ` 4f4fb700ef54 Pulling fs layer`, ` 4f4fb700ef54 Download complete`, ...
#[derive(Default)]
pub struct PullCount(HashMap<String, bool>);

impl PullCount {
    /// Read one line. True when the counts may have changed.
    pub fn read(&mut self, line: &str) -> bool {
        let line = line.trim();
        let Some((id, rest)) = line.split_once(' ') else { return false };
        if id.len() != 12 || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
            return false;
        }
        let rest = rest.trim_start();
        let here = ["Already exists", "Download complete", "Pull complete", "Extracting"]
            .iter()
            .any(|word| rest.starts_with(word));
        let part = self.0.entry(id.to_string()).or_insert(false);
        *part |= here;
        true
    }

    /// (downloaded, seen so far)
    pub fn counts(&self) -> (usize, usize) {
        (self.0.values().filter(|here| **here).count(), self.0.len())
    }
}

/// One image starting or ending in `docker compose pull`'s plain output, which names images
/// (Compose 5: ` Image ollama/ollama Pulling`) or services (Compose 2: ` ollama Pulling`).
/// Layer lines start with a 12-digit hex id and are left to PullCount.
pub fn image_event(line: &str) -> Option<(String, ImageState)> {
    let mut words: Vec<&str> = line.split_whitespace().collect();
    let state = match *words.last()? {
        "Pulling" => ImageState::Started,
        "Pulled" => ImageState::Done,
        "Error" => ImageState::Failed,
        _ => return None,
    };
    words.pop();
    if words.first() == Some(&"Image") {
        words.remove(0);
    }
    let [name] = words[..] else { return None };
    let layer = name.len() == 12 && name.bytes().all(|b| b.is_ascii_hexdigit());
    (!layer).then(|| (name.to_string(), state))
}

#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ImageState {
    Started,
    Done,
    Failed,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    #[test]
    fn reads_free_space_from_df() {
        let linux = "Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/nvme0n1p4 241664000 60000000 181000000 25% /home\n";
        assert_eq!(parse_df(linux), Some(181_000_000 * 1024));
        let spaces = "Filesystem 1024-blocks Used Available Capacity Mounted on\nmap auto home 10 4 6 40% /System/Volumes\n";
        assert_eq!(parse_df(spaces), Some(6 * 1024));
        assert_eq!(parse_df("df: no such file\n"), None);
    }

    #[test]
    fn sees_a_taken_port_and_a_free_one() {
        tauri::async_runtime::block_on(async {
            let held = TcpListener::bind((API_HOST, 0)).await.unwrap();
            let port = held.local_addr().unwrap().port();
            assert!(taken(port).await);
            drop(held);
            assert!(!taken(port).await);
        });
    }

    #[test]
    fn names_the_image_being_downloaded() {
        let event = |l: &str| image_event(l).map(|(n, s)| (n, s));
        assert_eq!(event(" Image ollama/ollama Pulling "), Some(("ollama/ollama".into(), ImageState::Started)));
        assert_eq!(event(" Image ghcr.io/kashish1809/privmeet:0.1.4 Pulled "), Some(("ghcr.io/kashish1809/privmeet:0.1.4".into(), ImageState::Done)));
        assert_eq!(event(" ollama Pulling "), Some(("ollama".into(), ImageState::Started)));
        assert_eq!(event(" web Error "), Some(("web".into(), ImageState::Failed)));
        assert_eq!(event(" 4f4fb700ef54 Pulling fs layer "), None);
        assert_eq!(event(" 4f4fb700ef54 Pulling "), None);
        assert_eq!(event("Error response from daemon: no such host"), None);
        assert_eq!(event(""), None);
    }

    #[test]
    fn counts_the_parts_of_a_download() {
        let mut pull = PullCount::default();
        for line in [
            " ollama Pulling ",
            " 4f4fb700ef54 Pulling fs layer ",
            " a2318d6c47ec Already exists ",
            " 0011223344ff Pulling fs layer ",
            " 4f4fb700ef54 Downloading [=>   ]  1.2MB/30MB",
        ] {
            pull.read(line);
        }
        assert_eq!(pull.counts(), (1, 3));
        pull.read(" 4f4fb700ef54 Download complete ");
        pull.read(" 4f4fb700ef54 Pull complete ");
        assert_eq!(pull.counts(), (2, 3));
        assert!(!pull.read(" web Pulled "));
        assert!(!pull.read(" Error response from daemon: no such host"));
    }
}
