//! Getting Docker onto the machine and running it, for the launcher's "Docker is not installed"
//! and "Docker is not running" panels. The user starts the install with a button; the system
//! asks for permission (UAC on Windows, a polkit password prompt on Linux). Every program runs
//! with list arguments, never through a shell string.

use std::process::Output;

use tauri::AppHandle;
#[cfg(target_os = "linux")]
use tauri::Manager;

use crate::backend;

/// The website's installer (site/install.sh), compiled in so an AppImage, whose files root
/// cannot read, still has it. The app runs it with `--docker-only`.
#[cfg(target_os = "linux")]
const INSTALL_SH: &str = include_str!("../../../site/install.sh");

/// The same installer for a terminal, named in error messages.
#[cfg(target_os = "linux")]
const INSTALL_ONE_LINER: &str =
    "curl -fsSL https://privmeet.olittechnologies.co.in/install.sh | sh -s -- --docker-only";

/// The last lines a failed installer printed, for the launcher's panel.
fn tail(out: &Output) -> String {
    let mut text = String::from_utf8_lossy(&out.stderr).trim().to_string();
    if text.is_empty() {
        text = String::from_utf8_lossy(&out.stdout).trim().to_string();
    }
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    let start = lines.len().saturating_sub(4);
    lines[start..].join(" ")
}

/// Install Docker (Docker Desktop on Windows, the distribution's packages on Linux).
#[tauri::command]
pub async fn install_docker(app: AppHandle) -> Result<String, String> {
    install(&app).await
}

#[cfg(windows)]
async fn install(_app: &AppHandle) -> Result<String, String> {
    let out = backend::command("winget")
        .args([
            "install",
            "--exact",
            "--id",
            "Docker.DockerDesktop",
            "--source",
            "winget",
            "--accept-package-agreements",
            "--accept-source-agreements",
            "--disable-interactivity",
        ])
        .output()
        .await
        .map_err(|e| format!("Could not run winget ({e}). Install Docker Desktop from the install guide instead."))?;
    if out.status.success() {
        Ok("Docker Desktop is installed.".to_string())
    } else {
        Err(format!("winget could not install Docker Desktop. {}", tail(&out)))
    }
}

#[cfg(target_os = "linux")]
async fn install(app: &AppHandle) -> Result<String, String> {
    let dir = app.path().app_cache_dir().map_err(|e| format!("Could not find the cache folder: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    let script = dir.join("install-docker.sh");
    // A Windows checkout may have given the file CRLF line ends, which sh cannot run.
    std::fs::write(&script, INSTALL_SH.replace("\r\n", "\n"))
        .map_err(|e| format!("Could not write {}: {e}", script.display()))?;

    let mut cmd = backend::command("pkexec");
    cmd.arg("/bin/sh").arg(&script).arg("--docker-only");
    if let Ok(user) = std::env::var("USER") {
        if !user.is_empty() && user != "root" {
            cmd.arg("--user").arg(user);
        }
    }
    let result = cmd.output().await;
    let _ = std::fs::remove_file(&script);
    let out = result.map_err(|e| format!("Could not run pkexec ({e}). In a terminal, run: {INSTALL_ONE_LINER}"))?;
    match out.status.code() {
        Some(0) => Ok("Docker is installed and running.".to_string()),
        // pkexec: 126 = the password prompt was dismissed, 127 = not authorised.
        Some(126) | Some(127) => Err("Docker was not installed: the password prompt was cancelled.".to_string()),
        _ => Err(format!("Docker could not be installed. {} In a terminal, run: {INSTALL_ONE_LINER}", tail(&out))),
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
async fn install(_app: &AppHandle) -> Result<String, String> {
    Err("Install Docker Desktop from the install guide, then press Retry.".to_string())
}

/// Add this user to the docker group, for the launcher's "can't use Docker" panel. The system
/// asks for the password; the change counts from the next login, which the launcher then says.
#[tauri::command]
pub async fn join_docker_group() -> Result<String, String> {
    join().await
}

#[cfg(target_os = "linux")]
async fn join() -> Result<String, String> {
    let out = backend::command("id").arg("-un").output().await.map_err(|e| format!("Could not run id: {e}"))?;
    let user = String::from_utf8_lossy(&out.stdout).trim().to_string();
    // The name goes to usermod as one argument; still, only a plain login name is passed on.
    let plain = !user.is_empty() && user.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c));
    if !plain || user == "root" || user.starts_with('-') {
        return Err("Could not tell which user to add. In a terminal, run: sudo usermod -aG docker $USER".to_string());
    }
    let out = backend::command("pkexec")
        .args(["usermod", "-aG", "docker", &user])
        .output()
        .await
        .map_err(|e| format!("Could not run pkexec ({e}). In a terminal, run: sudo usermod -aG docker $USER"))?;
    match out.status.code() {
        Some(0) => Ok(format!("{user} was added to the docker group.")),
        Some(126) | Some(127) => Err("Nothing was changed: the password prompt was cancelled.".to_string()),
        _ => Err(format!("Could not add {user} to the docker group. {}", tail(&out))),
    }
}

#[cfg(not(target_os = "linux"))]
async fn join() -> Result<String, String> {
    Err("Only Linux has a docker group to join.".to_string())
}

/// Start Docker when it is installed but stopped. Returns once it was asked to start; the
/// launcher then waits for `docker info` to answer.
#[tauri::command]
pub async fn start_docker() -> Result<String, String> {
    start().await
}

#[cfg(windows)]
async fn start() -> Result<String, String> {
    for var in ["ProgramFiles", "ProgramW6432", "LOCALAPPDATA"] {
        let Ok(base) = std::env::var(var) else { continue };
        let exe = std::path::Path::new(&base).join("Docker").join("Docker").join("Docker Desktop.exe");
        if exe.is_file() {
            // Not awaited: Docker Desktop keeps running after this call returns.
            return backend::command(&exe.to_string_lossy())
                .spawn()
                .map(|_| "Starting Docker Desktop…".to_string())
                .map_err(|e| format!("Could not start Docker Desktop: {e}"));
        }
    }
    Err("Docker Desktop was not found. Start it from the Start menu.".to_string())
}

#[cfg(target_os = "linux")]
async fn start() -> Result<String, String> {
    // Docker Desktop for Linux is a user service and needs no password.
    let desktop = backend::command("systemctl").args(["--user", "start", "docker-desktop"]).output().await;
    if desktop.map(|o| o.status.success()).unwrap_or(false) {
        return Ok("Starting Docker Desktop…".to_string());
    }
    let out = backend::command("pkexec")
        .args(["systemctl", "start", "docker.service"])
        .output()
        .await
        .map_err(|e| format!("Could not run pkexec ({e}). In a terminal, run: sudo systemctl start docker"))?;
    match out.status.code() {
        Some(0) => Ok("Docker is starting…".to_string()),
        Some(126) | Some(127) => Err("Docker was not started: the password prompt was cancelled.".to_string()),
        _ => Err(format!("Docker could not be started. {}", tail(&out))),
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
async fn start() -> Result<String, String> {
    let out = backend::command("open").args(["-a", "Docker"]).output().await.map_err(|e| e.to_string())?;
    if out.status.success() { Ok("Starting Docker Desktop…".to_string()) } else { Err(tail(&out)) }
}
