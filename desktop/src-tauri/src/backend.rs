//! Docker and backend lifecycle for the desktop app.
//!
//! Every command here is called from the launcher page with `invoke(...)`.
//! Nothing goes through a shell: `docker` runs as a list of arguments.

use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::path::BaseDirectory;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_opener::OpenerExt;
use tokio::io::{AsyncBufReadExt, AsyncRead, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpStream;
use tokio::process::{Child, Command};
use tokio::sync::OnceCell;

use crate::preflight::{image_event, ImageState, PullCount};

/// Compose project name, so `up`/`down`/`logs` always address the same stack.
pub const PROJECT: &str = "privmeet";

/// Where the app answers once the stack is healthy.
pub const API_HOST: &str = "127.0.0.1";
pub const API_PORT: u16 = 8000;
const API_PATH: &str = "/api/system/";

/// Timeout for the status probe, so a half-started stack cannot hang the launcher.
const PROBE_TIMEOUT: Duration = Duration::from_secs(3);

/// What `check_docker` reports to the launcher.
#[derive(Serialize)]
pub struct DockerReport {
    pub installed: bool,
    pub running: bool,
    pub compose: bool,
    pub version: String,
    /// Linux: the daemon answered "permission denied", so it runs but this user may not use it.
    pub denied: bool,
    /// With `denied`: the user is in the docker group on the system, but this login session
    /// started before that, so logging out and back in is all that is left.
    pub in_group: bool,
}

/// What `backend_status` reports to the launcher.
#[derive(Serialize)]
pub struct BackendStatus {
    pub running: bool,
    pub status: u16,
    pub system: Option<serde_json::Value>,
    pub error: String,
}

/// Holder for the running `docker compose logs -f` child, so a second call (or a
/// stop) can end the previous stream.
#[derive(Default)]
pub struct Logs(Mutex<Option<Child>>);

/// A program to run with no console window. On Windows every `docker` call would otherwise
/// open (and flash) a console of its own, which also slows each launcher check down.
pub fn command(program: &str) -> Command {
    #[cfg_attr(not(windows), allow(unused_mut))] // changed only on Windows
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        if let Some(path) = path_with_docker(
            std::env::var_os("PATH").unwrap_or_default(),
            ["ProgramFiles", "ProgramW6432"].iter().filter_map(std::env::var_os).map(PathBuf::from),
        ) {
            cmd.env("PATH", path);
        }
    }
    cmd
}

/// Windows never passes a PATH change to a program that is already running, so when the
/// launcher installs Docker Desktop on first start, `docker` (and the credential helper it runs
/// to pull images) stay out of reach until the app is restarted. Put Docker Desktop's bin folder
/// at the front of the PATH a child gets, when it exists and is not there yet. `bases` are the
/// Program Files folders; None means the PATH needs no change.
#[cfg_attr(not(windows), allow(dead_code))]
fn path_with_docker(path: std::ffi::OsString, bases: impl IntoIterator<Item = PathBuf>) -> Option<std::ffi::OsString> {
    let dirs: Vec<PathBuf> = std::env::split_paths(&path).collect();
    for base in bases {
        let bin = base.join("Docker").join("Docker").join("resources").join("bin");
        if !bin.join("docker.exe").is_file() {
            continue;
        }
        if dirs.iter().any(|d| d == &bin) {
            return None;
        }
        return std::env::join_paths(std::iter::once(bin).chain(dirs)).ok();
    }
    None
}

/// Run docker with `args` and return trimmed stdout, or the trimmed stderr as the error.
pub async fn docker_capture(args: &[&str]) -> Result<String, String> {
    let out = command("docker")
        .args(args)
        .output()
        .await
        .map_err(|e| format!("Could not run docker: {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if err.is_empty() { format!("docker {} failed", args.join(" ")) } else { err })
    }
}

/// What one `docker info` says. `docker info` is the slowest docker call (a second or more on
/// Docker Desktop), and the launcher needs three of its fields, so it runs once and is kept.
#[derive(Clone, Default)]
pub struct DockerInfo {
    pub server_version: String,
    pub mem_total: Option<u64>,
    pub root_dir: String,
}

/// How long a good `docker info` answer is reused: long enough for one launcher run.
const INFO_TTL: Duration = Duration::from_secs(30);
static INFO: Mutex<Option<(Instant, DockerInfo)>> = Mutex::new(None);

/// `docker info`, from the cache when it answered in the last 30 s. A failure is never cached,
/// so a daemon that comes up is seen on the next check.
pub async fn docker_info() -> Result<DockerInfo, String> {
    if let Some((at, info)) = INFO.lock().ok().and_then(|slot| slot.clone()) {
        if at.elapsed() < INFO_TTL {
            return Ok(info);
        }
    }
    let text = docker_capture(&["info", "--format", "{{.ServerVersion}}\t{{.MemTotal}}\t{{.DockerRootDir}}"]).await?;
    let info = parse_info(&text);
    if info.server_version.is_empty() {
        return Err("Docker answered without a server version".to_string());
    }
    if let Ok(mut slot) = INFO.lock() {
        *slot = Some((Instant::now(), info.clone()));
    }
    Ok(info)
}

fn parse_info(text: &str) -> DockerInfo {
    let mut parts = text.split('\t').map(str::trim);
    DockerInfo {
        server_version: parts.next().unwrap_or_default().to_string(),
        mem_total: parts.next().and_then(|v| v.parse().ok()),
        root_dir: parts.next().unwrap_or_default().to_string(),
    }
}

/// Installed, daemon running, compose v2 available, plus the client version string.
/// The three questions are independent, so they are asked at the same time.
#[tauri::command]
pub async fn check_docker() -> DockerReport {
    let (version, info, compose) = tokio::join!(
        docker_capture(&["--version"]),
        docker_info(),
        docker_capture(&["compose", "version", "--short"]),
    );
    let version = version.unwrap_or_default();
    let installed = !version.is_empty();
    let denied = installed && cfg!(target_os = "linux") && info.as_ref().is_err_and(|e| is_permission_denied(e));
    DockerReport {
        installed,
        running: installed && info.is_ok(),
        compose: installed && compose.map(|v| !v.is_empty()).unwrap_or(false),
        version,
        denied,
        in_group: denied && in_docker_group().await,
    }
}

/// `docker info` failing because the socket belongs to root and the docker group, not because
/// the daemon is down. Every Docker client release words it this way.
fn is_permission_denied(error: &str) -> bool {
    error.to_lowercase().contains("permission denied")
}

/// Whether the system lists this user in the docker group. `id -nG <name>` reads the group
/// database, not the groups this process started with, so it sees a change made after login.
async fn in_docker_group() -> bool {
    let Ok(user) = id(&["-un"]).await else { return false };
    id(&["-nG", &user]).await.is_ok_and(|groups| has_group(&groups, "docker"))
}

/// `id` with these arguments, trimmed stdout.
async fn id(args: &[&str]) -> Result<String, ()> {
    let out = command("id").args(args).output().await.map_err(|_| ())?;
    if !out.status.success() {
        return Err(());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

/// Whether a space-separated group list holds this group, as a whole word.
fn has_group(groups: &str, name: &str) -> bool {
    groups.split_whitespace().any(|g| g == name)
}

/// True when `nvidia-smi` succeeds, which is the signal for the compose GPU override.
/// A GPU does not come or go while the app runs, so it is asked once.
#[tauri::command]
pub async fn has_nvidia() -> bool {
    static NVIDIA: OnceCell<bool> = OnceCell::const_new();
    *NVIDIA
        .get_or_init(|| async {
            command("nvidia-smi")
                .arg("-L")
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .await
                .map(|s| s.success())
                .unwrap_or(false)
        })
        .await
}

/// Where compose runs from. Default is `<app data>/compose`, filled from the bundled
/// resources; `dir` lets a developer point at the repo checkout instead.
fn compose_dir(app: &AppHandle, dir: Option<String>) -> Result<PathBuf, String> {
    if let Some(dir) = dir {
        let dir = PathBuf::from(dir);
        return if dir.join("compose.yml").is_file() {
            Ok(dir)
        } else {
            Err(format!("{} does not contain a compose.yml", dir.display()))
        };
    }

    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not find the app data directory: {e}"))?;
    let dir = base.join("compose");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    for name in ["compose.yml", "compose.gpu.yml"] {
        if let Some(src) = bundled_compose(app, name) {
            std::fs::copy(&src, dir.join(name))
                .map_err(|e| format!("Could not copy {name} into the app data directory: {e}"))?;
        }
    }
    if !dir.join("compose.yml").is_file() {
        return Err("compose.yml is missing from the app bundle".to_string());
    }
    ensure_env(&dir)?;
    Ok(dir)
}

/// Bundled resource first, then the repo next to src-tauri so `tauri dev` works
/// before the resources are copied.
fn bundled_compose(app: &AppHandle, name: &str) -> Option<PathBuf> {
    let resource = Path::new("compose").join(name);
    if let Ok(path) = app.path().resolve(resource, BaseDirectory::Resource) {
        if path.is_file() {
            return Some(path);
        }
    }
    let dev = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..").join(name);
    dev.is_file().then_some(dev)
}

/// The compose file reads its settings from a `.env` beside it, and every one of them has a
/// working default, so the first run only leaves an empty file for the user (and R2.19) to fill.
fn ensure_env(dir: &Path) -> Result<(), String> {
    let path = dir.join(".env");
    if path.is_file() {
        return Ok(());
    }
    let body = "# PrivMeet's Docker settings. Written on first start; every value is optional.\n\
                # The names are listed in .env.example in the PrivMeet repository.\n";
    std::fs::write(&path, body).map_err(|e| format!("Could not write {}: {e}", path.display()))
}

/// `docker compose -p privmeet -f compose.yml [-f compose.gpu.yml]`, run inside `dir`
/// so the project's `.env` is the one compose reads.
fn compose_command(dir: &Path, gpu: bool) -> Command {
    let mut cmd = command("docker");
    cmd.arg("compose")
        .arg("-p")
        .arg(PROJECT)
        .arg("-f")
        .arg(dir.join("compose.yml"));
    if gpu {
        let override_file = dir.join("compose.gpu.yml");
        if override_file.is_file() {
            cmd.arg("-f").arg(override_file);
        }
    }
    cmd.current_dir(dir);
    cmd
}

/// The server image to run: the pinned version, else the one this app was released with
/// ("v0.1.0-rc4" -> "0.1.0-rc4"), so app and server always match and a test build never asks
/// for a `latest` that only a real release publishes. None for a local build: compose's default.
fn image_version(pinned: &str, build_tag: &str) -> Option<String> {
    if !pinned.is_empty() {
        return Some(pinned.to_string());
    }
    let v = build_tag.strip_prefix('v')?;
    let ok = v.chars().next().is_some_and(|c| c.is_ascii_digit()) && v.chars().all(|c| c.is_ascii_alphanumeric() || ".-".contains(c));
    ok.then(|| v.to_string())
}

/// The compose command for the bundled stack, following the launcher's settings: the GPU
/// override when there is a GPU and it is not turned off, and the server version (above).
pub async fn compose(app: &AppHandle, dir: Option<String>) -> Result<Command, String> {
    let settings = load_settings(app);
    let dir = compose_dir(app, dir)?;
    let gpu = settings.gpu != "off" && !GPU_IMAGE_MISSING.load(Ordering::Relaxed) && has_nvidia().await;
    let mut cmd = compose_command(&dir, gpu);
    if let Some(version) = image_version(&settings.version, option_env!("PRIVMEET_TAG").unwrap_or("")) {
        cmd.env("PRIVMEET_VERSION", version); // wins over the same name in .env
    }
    Ok(cmd)
}

/// Set when the registry has no GPU image for this version yet: the GPU image is built after
/// the CPU one and takes far longer, so for a while after a release only the CPU image exists.
/// From then on this run of the app uses the CPU image; the GPU setting is left as it is, so a
/// later start takes the GPU image once it is there.
static GPU_IMAGE_MISSING: AtomicBool = AtomicBool::new(false);

const GPU_FALLBACK_NOTE: &str =
    "The GPU image for this version is not published yet, so PrivMeet runs on the CPU image this time.";

/// True when docker's error says a `-gpu` image does not exist in the registry.
fn gpu_image_not_found(text: &str) -> bool {
    let t = text.to_ascii_lowercase();
    t.contains("-gpu") && (t.contains("not found") || t.contains("manifest unknown"))
}

/// Run `attempt`; when it fails because the GPU image is missing (and the CPU one was not
/// tried yet), switch to the CPU image and run it once more. Ok carries a note for the log.
async fn with_gpu_fallback<F, Fut, T>(attempt: F) -> Result<(T, Option<&'static str>), String>
where
    F: Fn() -> Fut,
    Fut: std::future::Future<Output = Result<T, String>>,
{
    match attempt().await {
        Ok(v) => Ok((v, None)),
        Err(e) if gpu_image_not_found(&e) && !GPU_IMAGE_MISSING.swap(true, Ordering::Relaxed) => {
            eprintln!("PrivMeet: {GPU_FALLBACK_NOTE} ({e})");
            attempt().await.map(|v| (v, Some(GPU_FALLBACK_NOTE)))
        }
        Err(e) => Err(e),
    }
}

/// How far a download is. Sent to the launcher as `pull-progress`.
#[derive(Serialize, Clone)]
struct PullProgress {
    done: usize,
    total: usize,
}

/// One image starting or finishing, sent to the launcher as `pull-image` for its log.
#[derive(Serialize, Clone)]
struct PullImage {
    image: String,
    state: ImageState,
}

/// Download the images, telling the launcher how many parts are here. Compose prints plain
/// lines when its output is not a terminal; the launcher never sees them unless it fails.
/// Returns a note for the log when it fell back to the CPU image, else an empty string.
#[tauri::command]
pub async fn pull_backend(app: AppHandle) -> Result<String, String> {
    let (_, note) = with_gpu_fallback(|| pull_once(&app)).await?;
    Ok(note.unwrap_or_default().to_string())
}

async fn pull_once(app: &AppHandle) -> Result<(), String> {
    let mut child = compose(app, None)
        .await?
        .arg("pull")
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not run docker compose pull: {e}"))?;
    let stderr = child.stderr.take().ok_or("docker compose pull gave no output")?;

    let mut count = PullCount::default();
    let mut last: Vec<String> = Vec::new(); // the end of the output, for an error message
    let mut lines = BufReader::new(stderr).lines();
    while let Ok(Some(line)) = lines.next_line().await {
        if count.read(&line) {
            let (done, total) = count.counts();
            let _ = app.emit("pull-progress", PullProgress { done, total });
        } else if let Some((image, state)) = image_event(&line).filter(|(_, s)| *s != ImageState::Failed) {
            let _ = app.emit("pull-image", PullImage { image, state });
        } else if !line.trim().is_empty() {
            last.push(line.trim().to_string());
            if last.len() > 5 {
                last.remove(0);
            }
        }
    }
    let status = child.wait().await.map_err(|e| format!("docker compose pull did not finish: {e}"))?;
    if status.success() {
        Ok(())
    } else {
        Err(format!("The download failed. {}", last.join(" ")))
    }
}

/// Start the stack in the background. Returns compose's output, or its error text.
#[tauri::command]
pub async fn start_backend(app: AppHandle, dir: Option<String>) -> Result<String, String> {
    start_stack(&app, dir).await
}

/// The body of `start_backend`, reusable from the tray. `up` pulls a missing image itself, so
/// it falls back to the CPU image the same way `pull_backend` does.
pub async fn start_stack(app: &AppHandle, dir: Option<String>) -> Result<String, String> {
    let (out, note) = with_gpu_fallback(|| up_once(app, dir.clone())).await?;
    Ok(match note {
        Some(note) => format!("{note}\n{out}"),
        None => out,
    })
}

async fn up_once(app: &AppHandle, dir: Option<String>) -> Result<String, String> {
    let out = compose(app, dir)
        .await?
        .args(["up", "-d", "--remove-orphans"])
        .output()
        .await
        .map_err(|e| format!("Could not run docker compose: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if out.status.success() {
        Ok(if stdout.is_empty() { "Stack started.".to_string() } else { stdout })
    } else {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if stderr.is_empty() { "docker compose up failed".to_string() } else { stderr })
    }
}

/// Stop and remove the containers. Named volumes (meetings, models) are kept.
#[tauri::command]
pub async fn stop_backend(app: AppHandle, dir: Option<String>) -> Result<String, String> {
    stop_stack(&app, dir).await
}

/// The body of `stop_backend`, reusable from the window-close handler.
pub async fn stop_stack(app: &AppHandle, dir: Option<String>) -> Result<String, String> {
    // A container that ignores the stop gets 5 s, not Docker's default grace period.
    down(app, dir, &["down", "--remove-orphans", "--timeout", "5"]).await?;
    Ok("Stack stopped.".to_string())
}

async fn down(app: &AppHandle, dir: Option<String>, args: &[&str]) -> Result<(), String> {
    let out = compose(app, dir)
        .await?
        .args(args)
        .output()
        .await
        .map_err(|e| format!("Could not run docker compose: {e}"))?;
    if out.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if stderr.is_empty() { "docker compose down failed".to_string() } else { stderr })
    }
}

/// Launcher settings, kept in the app data directory so a quit can read them without
/// the webview. Fields default, so an older file with fewer keys still loads.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct Settings {
    pub keep_running: bool,
    /// "auto" or "off". Off never adds compose.gpu.yml.
    pub gpu: String,
    /// A PrivMeet release to stay on, or empty for the latest.
    pub version: String,
    /// Ask GitHub at launch whether a newer PrivMeet is out. Only a notice: nothing is
    /// downloaded or installed.
    pub check_updates: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings { keep_running: false, gpu: "auto".to_string(), version: String::new(), check_updates: true }
    }
}

impl Settings {
    /// Trim, and refuse what the stack could not use. The version becomes part of an image name.
    fn checked(mut self) -> Result<Settings, String> {
        self.version = self.version.trim().to_string();
        let first = self.version.chars().next().map_or(true, |c| c.is_ascii_alphanumeric() || c == '_');
        let rest = self.version.chars().all(|c| c.is_ascii_alphanumeric() || "_.-".contains(c));
        if !first || !rest || self.version.len() > 128 {
            return Err(format!("\"{}\" is not a version. Use one such as 0.1.0.", self.version));
        }
        if self.gpu != "auto" && self.gpu != "off" {
            return Err("GPU must be auto or off.".to_string());
        }
        Ok(self)
    }
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not find the app data directory: {e}"))?;
    std::fs::create_dir_all(&base).map_err(|e| format!("Could not create {}: {e}", base.display()))?;
    Ok(base.join("launcher-settings.json"))
}

/// Read the settings file. A missing or unreadable file means "defaults", never an error
/// that would stop the launcher from opening.
fn load_settings(app: &AppHandle) -> Settings {
    settings_path(app)
        .ok()
        .and_then(|path| std::fs::read_to_string(path).ok())
        .and_then(|text| serde_json::from_str::<Settings>(&text).ok())
        .and_then(|settings| settings.checked().ok())
        .unwrap_or_default()
}

/// Whether the stack should outlive the window. Read by the close handler.
pub fn keep_running(app: &AppHandle) -> bool {
    load_settings(app).keep_running
}

/// Current launcher settings.
#[tauri::command]
pub fn get_settings(app: AppHandle) -> Settings {
    load_settings(&app)
}

/// Save the launcher settings and return what was stored.
#[tauri::command]
pub fn set_settings(app: AppHandle, settings: Settings) -> Result<Settings, String> {
    let settings = settings.checked()?;
    let path = settings_path(&app)?;
    let text = serde_json::to_string_pretty(&settings)
        .map_err(|e| format!("Could not serialise the settings: {e}"))?;
    std::fs::write(&path, text).map_err(|e| format!("Could not write {}: {e}", path.display()))?;
    Ok(settings)
}

/// Whether PrivMeet opens when the user logs in. The system holds this one, not our file.
#[tauri::command]
pub fn get_autostart(app: AppHandle) -> Result<bool, String> {
    app.autolaunch().is_enabled().map_err(|e| format!("Could not read \"Start on login\": {e}"))
}

#[tauri::command]
pub fn set_autostart(app: AppHandle, on: bool) -> Result<bool, String> {
    let manager = app.autolaunch();
    let changed = if on { manager.enable() } else { manager.disable() };
    changed.map_err(|e| format!("Could not change \"Start on login\": {e}"))?;
    Ok(on)
}

/// Open the folder with the compose files and settings, or the one for saved logs. The caller
/// names one of the two, so the page cannot open any other path.
#[tauri::command]
pub fn open_folder(app: AppHandle, which: String) -> Result<(), String> {
    let dir = match which.as_str() {
        "data" => app.path().app_data_dir(),
        "logs" => app.path().app_log_dir(),
        _ => return Err("Unknown folder.".to_string()),
    }
    .map_err(|e| format!("Could not find the folder: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    app.opener()
        .open_path(dir.to_string_lossy(), None::<&str>)
        .map_err(|e| format!("Could not open {}: {e}", dir.display()))
}

/// Remove the containers and the volumes with every meeting, recording and model. The typed
/// word is checked here too, so nothing but the confirm box can start it.
#[tauri::command]
pub async fn delete_all_data(app: AppHandle, confirm: String) -> Result<(), String> {
    if confirm != "DELETE" {
        return Err("Type DELETE to confirm.".to_string());
    }
    down(&app, None, &["down", "-v", "--remove-orphans"]).await
}

/// Open an install guide in the user's browser. Only http(s) is allowed, so a bad value
/// from the page cannot launch an arbitrary program.
#[tauri::command]
pub async fn open_link(app: AppHandle, url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only http and https links can be opened.".to_string());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| format!("Could not open the browser: {e}"))
}

/// Ask the app itself whether it is up. Never a shell call: one request on a socket
/// with a 3 s timeout, so a closed port fails fast.
#[tauri::command]
pub async fn backend_status() -> BackendStatus {
    match http_get(API_PATH).await {
        Ok((status, body)) => BackendStatus {
            running: (200..300).contains(&status),
            status,
            system: serde_json::from_str(&body).ok(),
            error: String::new(),
        },
        Err(error) => BackendStatus { running: false, status: 0, system: None, error },
    }
}

/// Minimal HTTP/1.1 GET with `Connection: close`; enough for a localhost JSON health check
/// and one less dependency than a full HTTP client.
async fn http_get(path: &str) -> Result<(u16, String), String> {
    let connect = tokio::time::timeout(PROBE_TIMEOUT, TcpStream::connect((API_HOST, API_PORT))).await;
    let mut stream = match connect {
        Ok(Ok(stream)) => stream,
        Ok(Err(e)) => return Err(format!("{API_HOST}:{API_PORT} is not reachable: {e}")),
        Err(_) => return Err(format!("Timed out connecting to {API_HOST}:{API_PORT}")),
    };

    let request = format!("GET {path} HTTP/1.1\r\nHost: {API_HOST}:{API_PORT}\r\nConnection: close\r\n\r\n");
    stream
        .write_all(request.as_bytes())
        .await
        .map_err(|e| format!("Could not send the request: {e}"))?;

    let mut raw = Vec::new();
    match tokio::time::timeout(PROBE_TIMEOUT, stream.read_to_end(&mut raw)).await {
        Ok(Ok(_)) => {}
        Ok(Err(e)) => return Err(format!("Could not read the response: {e}")),
        Err(_) => return Err("The backend did not answer in time".to_string()),
    }

    let text = String::from_utf8_lossy(&raw);
    let (head, body) = text
        .split_once("\r\n\r\n")
        .ok_or_else(|| "Malformed HTTP response from the backend".to_string())?;
    let status = head
        .split_whitespace()
        .nth(1)
        .and_then(|code| code.parse::<u16>().ok())
        .ok_or_else(|| "Malformed status line from the backend".to_string())?;
    Ok((status, body.to_string()))
}

/// Stream `docker compose logs -f` to the launcher as `backend-log` events, one line
/// per event, followed by `backend-log-end` when the stream closes. Stops any stream
/// started before, so repeated retries never stack up.
#[tauri::command]
pub async fn backend_logs(
    app: AppHandle,
    state: State<'_, Logs>,
    dir: Option<String>,
) -> Result<(), String> {
    stop_log_stream(&state).await;

    let mut child = compose(&app, dir)
        .await?
        .args(["logs", "-f", "--tail", "80", "--no-color"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not run docker compose logs: {e}"))?;
    let stdout = child.stdout.take().ok_or("docker compose logs gave no output pipe")?;
    let stderr = child.stderr.take().ok_or("docker compose logs gave no error pipe")?;

    pump(app.clone(), stdout);
    pump(app, stderr);

    *state.0.lock().map_err(|_| "The log stream state is poisoned".to_string())? = Some(child);
    Ok(())
}

/// Kill the previous `logs -f` child without holding the mutex across the await.
async fn stop_log_stream(state: &State<'_, Logs>) {
    let previous = match state.0.lock() {
        Ok(mut slot) => slot.take(),
        Err(_) => None,
    };
    if let Some(mut child) = previous {
        let _ = child.kill().await;
    }
}

/// Forward every line of `reader` as an event, then signal the end of the stream.
fn pump<R>(app: AppHandle, reader: R)
where
    R: AsyncRead + Unpin + Send + 'static,
{
    tauri::async_runtime::spawn(async move {
        let mut lines = BufReader::new(reader).lines();
        while let Ok(Some(line)) = lines.next_line().await {
            let _ = app.emit("backend-log", line);
        }
        let _ = app.emit("backend-log-end", ());
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tells_permission_denied_from_a_stopped_daemon() {
        let denied = "permission denied while trying to connect to the docker API at unix:///var/run/docker.sock";
        assert!(is_permission_denied(denied));
        assert!(is_permission_denied("Got Permission Denied while trying to connect to the Docker daemon socket"));
        let stopped = "Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?";
        assert!(!is_permission_denied(stopped));
    }

    #[test]
    fn finds_the_docker_group_as_a_whole_word() {
        assert!(has_group("kashish wheel audio docker", "docker"));
        assert!(!has_group("kashish wheel dockerusers audio", "docker"));
        assert!(!has_group("", "docker"));
    }

    #[test]
    fn spots_a_missing_gpu_image() {
        // As docker compose 2.x printed it for 0.1.1 before its GPU image was published.
        let err = "Image ghcr.io/kashish1809/privmeet:0.1.1-gpu failed to resolve reference \
                   \"ghcr.io/kashish1809/privmeet:0.1.1-gpu\": ghcr.io/kashish1809/privmeet:0.1.1-gpu: not found";
        assert!(gpu_image_not_found(err));
        assert!(gpu_image_not_found("manifest unknown: privmeet:0.2.0-gpu"));
        assert!(!gpu_image_not_found("ghcr.io/kashish1809/privmeet:0.1.1: not found"));
        assert!(!gpu_image_not_found("0.1.1-gpu: connection refused"));
    }

    #[test]
    fn falls_back_once_and_only_for_a_missing_gpu_image() {
        let rt = tokio::runtime::Builder::new_current_thread().build().unwrap();
        let calls = std::sync::atomic::AtomicUsize::new(0);
        GPU_IMAGE_MISSING.store(false, Ordering::Relaxed);
        let got = rt.block_on(with_gpu_fallback(|| async {
            if calls.fetch_add(1, Ordering::Relaxed) == 0 {
                Err("privmeet:0.1.1-gpu: not found".to_string())
            } else {
                Ok(7)
            }
        }));
        assert_eq!(got.unwrap(), (7, Some(GPU_FALLBACK_NOTE)));
        assert_eq!(calls.load(Ordering::Relaxed), 2);
        // Already on the CPU image: a second miss is an error, not another retry.
        let again = rt.block_on(with_gpu_fallback(|| async { Err::<(), _>("x-gpu: not found".to_string()) }));
        assert!(again.is_err());
        GPU_IMAGE_MISSING.store(false, Ordering::Relaxed);
        let other = rt.block_on(with_gpu_fallback(|| async { Err::<(), _>("disk full".to_string()) }));
        assert_eq!(other.unwrap_err(), "disk full");
        assert!(!GPU_IMAGE_MISSING.load(Ordering::Relaxed));
    }

    #[test]
    fn docker_bin_goes_first_on_path_once() {
        let base = std::env::temp_dir().join(format!("pm-path-{}", std::process::id()));
        let bin = base.join("Docker").join("Docker").join("resources").join("bin");
        std::fs::create_dir_all(&bin).unwrap();
        let other = std::env::temp_dir().join("pm-other");
        let path = std::env::join_paths([other.clone()]).unwrap();

        // No docker.exe yet: nothing to change.
        assert_eq!(path_with_docker(path.clone(), [base.clone()]), None);

        std::fs::write(bin.join("docker.exe"), b"").unwrap();
        let fixed = path_with_docker(path, [PathBuf::from("missing"), base.clone()]).unwrap();
        let dirs: Vec<PathBuf> = std::env::split_paths(&fixed).collect();
        assert_eq!(dirs, vec![bin.clone(), other]);
        // Already on the PATH: left alone.
        assert_eq!(path_with_docker(fixed, [base.clone()]), None);
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn reads_the_three_docker_info_fields() {
        let info = parse_info("27.3.1\t8231063552\t/var/lib/docker\n");
        assert_eq!(info.server_version, "27.3.1");
        assert_eq!(info.mem_total, Some(8231063552));
        assert_eq!(info.root_dir, "/var/lib/docker");
        let bare = parse_info("27.3.1");
        assert_eq!(bare.mem_total, None);
        assert!(bare.root_dir.is_empty());
    }

    #[test]
    fn older_settings_files_still_load() {
        let old: Settings = serde_json::from_str(r#"{"keep_running": true}"#).unwrap();
        // a file from before the update check turns it on, as for a new install
        assert_eq!(old, Settings { keep_running: true, gpu: "auto".into(), version: String::new(), check_updates: true });
        let off: Settings = serde_json::from_str(r#"{"check_updates": false}"#).unwrap();
        assert!(!off.check_updates);
    }

    #[test]
    fn runs_the_server_version_it_was_released_with() {
        assert_eq!(image_version("", "v0.1.0-rc4").as_deref(), Some("0.1.0-rc4"));
        assert_eq!(image_version("", "v0.1.0").as_deref(), Some("0.1.0"));
        assert_eq!(image_version("0.1.0-rc2", "v0.1.0-rc4").as_deref(), Some("0.1.0-rc2"));
        assert_eq!(image_version("", ""), None); // a local build: compose's default
        assert_eq!(image_version("", "vnext"), None);
        assert_eq!(image_version("", "v1/../x"), None);
    }

    #[test]
    fn refuses_a_version_that_is_not_an_image_tag() {
        let with = |version: &str| Settings { version: version.into(), ..Settings::default() }.checked();
        assert_eq!(with(" 0.2.1-rc1 ").unwrap().version, "0.2.1-rc1");
        assert!(with("").is_ok());
        for bad in ["1.0 latest", "../x", "-rc", "a/b", "1:2", "$(id)", &"9".repeat(129)] {
            assert!(with(bad).is_err(), "{bad}");
        }
        assert!(Settings { gpu: "on".into(), ..Settings::default() }.checked().is_err());
    }
}
