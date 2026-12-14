//! "Update now": download the newer release's installer from GitHub, check it against the
//! SHA-256 GitHub publishes for it, install it and start the new version.
//!
//! The server needs no step of its own: the desktop build picks the server image of its own
//! version (backend::image_version), so the new app pulls the matching image on its first start.
//! Meetings live in the Docker volume and are kept.
//!
//! No new crate: curl does the HTTPS (Windows 10 and 11 ship curl.exe), and the hash comes from
//! Get-FileHash or sha256sum.

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::backend;

const REPO: &str = "kashish1809/PrivMeet";

/// What this installation is, which decides the file to fetch and how to install it.
#[derive(Debug, Clone, PartialEq)]
#[cfg_attr(not(target_os = "linux"), allow(dead_code))] // the Linux kinds
enum Kind {
    /// The NSIS setup .exe (the Windows install the site and the release offer first).
    #[cfg_attr(not(windows), allow(dead_code))] // made only on Windows; the tests use it everywhere
    WindowsSetup,
    /// A single AppImage file, replaced in place.
    AppImage(PathBuf),
    /// The Arch package from pacman.
    Pacman,
    /// The .deb from apt or dpkg.
    Deb,
}

impl Kind {
    /// The release file this kind installs from.
    fn matches(&self, name: &str) -> bool {
        match self {
            Kind::WindowsSetup => name.ends_with("_x64-setup.exe"),
            Kind::AppImage(_) => name.ends_with("_amd64.AppImage"),
            Kind::Pacman => name.ends_with("-x86_64.pkg.tar.zst"),
            Kind::Deb => name.ends_with("_amd64.deb"),
        }
    }
}

#[cfg(windows)]
fn kind() -> Option<Kind> {
    cfg!(target_arch = "x86_64").then_some(Kind::WindowsSetup)
}

#[cfg(target_os = "linux")]
fn kind() -> Option<Kind> {
    if !cfg!(target_arch = "x86_64") {
        return None;
    }
    if let Some(path) = std::env::var_os("APPIMAGE").map(PathBuf::from).filter(|p| p.is_file()) {
        return Some(Kind::AppImage(path));
    }
    let exe = std::env::current_exe().ok()?;
    let owned_by = |program: &str, args: &[&str]| {
        std::process::Command::new(program).args(args).arg(&exe).output().map(|o| o.status.success()).unwrap_or(false)
    };
    if owned_by("pacman", &["-Qqo"]) {
        Some(Kind::Pacman)
    } else if owned_by("dpkg", &["-S"]) {
        Some(Kind::Deb)
    } else {
        None
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
fn kind() -> Option<Kind> {
    None
}

/// True when "Update now" can install here; otherwise the launcher opens the release page.
#[tauri::command]
pub fn update_supported() -> bool {
    kind().is_some()
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Deserialize, Clone, Debug)]
struct Asset {
    name: String,
    browser_download_url: String,
    #[serde(default)]
    digest: Option<String>,
}

/// Sent to the launcher as `update-progress` while an update runs.
#[derive(Serialize, Clone)]
struct Progress {
    text: String,
}

fn say(app: &AppHandle, text: impl Into<String>) {
    let _ = app.emit("update-progress", Progress { text: text.into() });
}

/// `v0.1.1` or `v0.2.0-rc1`; anything else is refused before it reaches a URL or a path.
fn valid_tag(tag: &str) -> bool {
    let Some(rest) = tag.strip_prefix('v') else { return false };
    !rest.is_empty()
        && rest.len() <= 32
        && rest.starts_with(|c: char| c.is_ascii_digit())
        && rest.chars().all(|c| c.is_ascii_alphanumeric() || ".-".contains(c))
}

/// The installer for `kind` in `release`, with the SHA-256 GitHub lists for it.
fn pick(release: &Release, kind: &Kind) -> Result<(Asset, String), String> {
    let asset = release
        .assets
        .iter()
        .find(|a| kind.matches(&a.name))
        .ok_or_else(|| format!("{} has no installer for this computer.", release.tag_name))?;
    let sha = asset
        .digest
        .as_deref()
        .and_then(|d| d.strip_prefix("sha256:"))
        .filter(|h| h.len() == 64 && h.chars().all(|c| c.is_ascii_hexdigit()))
        .ok_or_else(|| format!("GitHub lists no checksum for {}, so it was not installed.", asset.name))?;
    Ok((asset.clone(), sha.to_ascii_lowercase()))
}

/// `curl` with the flags every call here needs. Its error text is the last line it printed.
async fn curl(args: &[&str]) -> Result<Vec<u8>, String> {
    let out = backend::command("curl")
        .args(["-fsSL", "--retry", "3", "--connect-timeout", "20", "-H", "User-Agent: PrivMeet-desktop"])
        .args(args)
        .output()
        .await
        .map_err(|e| format!("Could not run curl ({e})."))?;
    if out.status.success() {
        Ok(out.stdout)
    } else {
        let err = String::from_utf8_lossy(&out.stderr);
        Err(err.lines().last().unwrap_or("curl failed").trim().to_string())
    }
}

/// SHA-256 of a file, lower-case hex.
async fn sha256(path: &Path) -> Result<String, String> {
    #[cfg(windows)]
    let out = {
        let quoted = path.to_string_lossy().replace('\'', "''");
        backend::command("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command"])
            .arg(format!("(Get-FileHash -Algorithm SHA256 -LiteralPath '{quoted}').Hash"))
            .output()
            .await
    };
    #[cfg(not(windows))]
    let out = backend::command("sha256sum").arg(path).output().await;
    let out = out.map_err(|e| format!("Could not check the download ({e})."))?;
    let text = String::from_utf8_lossy(&out.stdout);
    let hash = text.split_whitespace().next().unwrap_or("").to_ascii_lowercase();
    if out.status.success() && hash.len() == 64 {
        Ok(hash)
    } else {
        Err("Could not check the download.".to_string())
    }
}

/// Download, check and install release `tag`, then quit so the new version can start. Returns
/// only on failure, or just before the app exits.
#[tauri::command]
pub async fn install_update(app: AppHandle, tag: String) -> Result<(), String> {
    if !valid_tag(&tag) {
        return Err(format!("{tag} is not a release name."));
    }
    let kind = kind().ok_or("Updating from inside the app is not supported on this computer.")?;

    say(&app, format!("Asking GitHub for {tag}…"));
    let url = format!("https://api.github.com/repos/{REPO}/releases/tags/{tag}");
    let body = curl(&["-H", "Accept: application/vnd.github+json", &url]).await.map_err(|e| format!("GitHub did not answer: {e}"))?;
    let release: Release = serde_json::from_slice(&body).map_err(|_| "GitHub gave an answer this app cannot read.".to_string())?;
    if release.draft || release.tag_name != tag {
        return Err(format!("{tag} is not a published release."));
    }
    let (asset, want) = pick(&release, &kind)?;

    let dir = app.path().app_cache_dir().map_err(|e| format!("Could not find the cache folder: {e}"))?.join("update");
    let _ = std::fs::remove_dir_all(&dir); // an earlier, unfinished download
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    let file = dir.join(&asset.name);

    say(&app, format!("Downloading {}…", asset.name));
    let out = file.to_string_lossy().to_string();
    curl(&["-o", &out, &asset.browser_download_url]).await.map_err(|e| format!("The download failed: {e}"))?;

    say(&app, "Checking the download…");
    let got = sha256(&file).await?;
    if got != want {
        let _ = std::fs::remove_file(&file);
        return Err("The download does not match the checksum GitHub publishes, so it was not installed.".to_string());
    }

    say(&app, "Installing… PrivMeet restarts by itself.");
    install(&kind, &file).await?;

    // Stop the running server first: the new version starts the image of its own version, and
    // would otherwise find the old one answering and open it as it is. Then quit, after the
    // command has answered the launcher.
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let _ = backend::stop_stack(&handle, None).await;
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
        handle.exit(0);
    });
    Ok(())
}

/// Windows: the installer cannot replace a running privmeet.exe, so a hidden PowerShell waits for
/// this process to exit, runs the setup silently and starts the new version.
#[cfg(windows)]
async fn install(_kind: &Kind, file: &Path) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| format!("Could not find this app: {e}"))?;
    let q = |p: &Path| p.to_string_lossy().replace('\'', "''");
    let script = format!(
        "Wait-Process -Id {pid} -Timeout 180 -ErrorAction SilentlyContinue; \
         Start-Process -Wait -FilePath '{setup}' -ArgumentList '/S'; \
         Start-Process -FilePath '{exe}'",
        pid = std::process::id(),
        setup = q(file),
        exe = q(&exe),
    );
    std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .creation_flags_detached()
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not start the installer: {e}"))
}

/// Linux: install now (pkexec asks for the password for a package), then start the new
/// version once this one has gone.
#[cfg(target_os = "linux")]
async fn install(kind: &Kind, file: &Path) -> Result<(), String> {
    let exe = match kind {
        Kind::AppImage(path) => {
            let next = path.with_extension("AppImage.new");
            std::fs::copy(file, &next).map_err(|e| format!("Could not write {}: {e}", next.display()))?;
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&next, std::fs::Permissions::from_mode(0o755)).map_err(|e| format!("Could not make the update runnable: {e}"))?;
            std::fs::rename(&next, path).map_err(|e| format!("Could not replace {}: {e}", path.display()))?;
            path.clone()
        }
        Kind::Pacman | Kind::Deb => {
            let mut cmd = backend::command("pkexec");
            if *kind == Kind::Pacman {
                cmd.args(["pacman", "-U", "--noconfirm"]).arg(file);
            } else {
                cmd.args(["apt-get", "install", "-y"]).arg(file);
            }
            let out = cmd.output().await.map_err(|e| format!("Could not run pkexec ({e})."))?;
            match out.status.code() {
                Some(0) => {}
                Some(126) | Some(127) => return Err("The update was not installed: the password prompt was cancelled.".to_string()),
                _ => {
                    let err = String::from_utf8_lossy(&out.stderr);
                    return Err(format!("The package could not be installed. {}", err.lines().last().unwrap_or("").trim()));
                }
            }
            std::env::current_exe().map_err(|e| format!("Could not find this app: {e}"))?
        }
        Kind::WindowsSetup => return Err("Wrong installer for Linux.".to_string()),
    };
    std::process::Command::new("sh")
        .args(["-c", "sleep 2; exec \"$0\"", &exe.to_string_lossy()])
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Installed, but could not restart PrivMeet ({e}). Open it again."))
}

#[cfg(not(any(windows, target_os = "linux")))]
async fn install(_kind: &Kind, _file: &Path) -> Result<(), String> {
    Err("Updating from inside the app is not supported on this computer.".to_string())
}

/// Windows: a child that outlives this process and opens no window.
///
/// Not DETACHED_PROCESS: PowerShell started without a console quits at once and silently, so
/// 0.1.1 and 0.1.2 downloaded the update, closed, and never ran the installer. CREATE_NO_WINDOW
/// gives it a console nobody sees; a child process on Windows outlives its parent either way.
#[cfg(windows)]
trait Detached {
    fn creation_flags_detached(&mut self) -> &mut Self;
}

#[cfg(windows)]
impl Detached for std::process::Command {
    fn creation_flags_detached(&mut self) -> &mut Self {
        use std::os::windows::process::CommandExt;
        // CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW
        self.creation_flags(0x0000_0200 | 0x0800_0000)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(names: &[(&str, Option<&str>)]) -> Release {
        Release {
            tag_name: "v0.1.1".into(),
            draft: false,
            assets: names
                .iter()
                .map(|(n, d)| Asset { name: n.to_string(), browser_download_url: format!("https://x/{n}"), digest: d.map(str::to_string) })
                .collect(),
        }
    }

    const SHA: &str = "sha256:40206a9a0000000000000000000000000000000000000000000000000000efe7";

    #[test]
    fn tags_are_checked_before_use() {
        assert!(valid_tag("v0.1.1"));
        assert!(valid_tag("v0.2.0-rc1"));
        assert!(!valid_tag("0.1.1"));
        assert!(!valid_tag("v"));
        assert!(!valid_tag("v0.1.1/../x"));
        assert!(!valid_tag("v0.1.1 && x"));
    }

    #[test]
    fn picks_the_installer_for_each_kind() {
        let r = release(&[
            ("PrivMeet_0.1.1_x64_en-US.msi", Some(SHA)),
            ("PrivMeet_0.1.1_x64-setup.exe", Some(SHA)),
            ("PrivMeet_0.1.1_amd64.deb", Some(SHA)),
            ("PrivMeet_0.1.1_amd64.AppImage", Some(SHA)),
            ("privmeet-bin-0.1.1-1-x86_64.pkg.tar.zst", Some(SHA)),
        ]);
        assert_eq!(pick(&r, &Kind::WindowsSetup).unwrap().0.name, "PrivMeet_0.1.1_x64-setup.exe");
        assert_eq!(pick(&r, &Kind::Deb).unwrap().0.name, "PrivMeet_0.1.1_amd64.deb");
        assert_eq!(pick(&r, &Kind::AppImage(PathBuf::from("/a"))).unwrap().0.name, "PrivMeet_0.1.1_amd64.AppImage");
        assert_eq!(pick(&r, &Kind::Pacman).unwrap().0.name, "privmeet-bin-0.1.1-1-x86_64.pkg.tar.zst");
        assert_eq!(pick(&r, &Kind::WindowsSetup).unwrap().1, SHA.trim_start_matches("sha256:"));
    }

    #[test]
    fn refuses_a_file_without_a_checksum() {
        let r = release(&[("PrivMeet_0.1.1_x64-setup.exe", None)]);
        assert!(pick(&r, &Kind::WindowsSetup).unwrap_err().contains("no checksum"));
        let bad = release(&[("PrivMeet_0.1.1_x64-setup.exe", Some("sha256:abc"))]);
        assert!(pick(&bad, &Kind::WindowsSetup).is_err());
        assert!(pick(&release(&[]), &Kind::Deb).unwrap_err().contains("no installer"));
    }
}
