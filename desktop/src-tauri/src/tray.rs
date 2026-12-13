//! The system tray icon: open the window, see whether PrivMeet runs, start or stop it, quit.
//!
//! | | menu | left click on the icon |
//! |---|---|---|
//! | Windows | right click | shows the window |
//! | Linux | any click (the desktop's own behavior) | opens the menu; "Open PrivMeet" is first |
//!
//! "Check for updates" opens the releases page; once the launcher has found a newer release
//! it reads "Update available: <tag>" and opens that release.
//!
//! Linux needs `libayatana-appindicator3` (or `libappindicator3`). The bundler adds it to the
//! .deb; where it is missing the app runs without a tray, and closing the window quits as it
//! did before.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Url, Wry};

use crate::backend;

const ID: &str = "main";
const POLL: Duration = Duration::from_secs(5);
const RELEASES: &str = "https://github.com/kashish1809/PrivMeet/releases";

/// The release the launcher found newer than this build, if any: "v0.1.0-rc3".
static UPDATE: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);
static UPDATE_ITEM: OnceLock<MenuItem<Wry>> = OnceLock::new();

/// A release tag as GitHub shows it: "v" and a version, nothing that could leave the URL path.
fn is_tag(tag: &str) -> bool {
    tag.len() <= 40 && tag.starts_with('v') && tag[1..].chars().all(|c| c.is_ascii_alphanumeric() || ".-".contains(c))
}

/// The page for a release tag, or the list of releases.
fn release_url(tag: Option<&str>) -> String {
    match tag {
        Some(t) if is_tag(t) => format!("{RELEASES}/tag/{t}"),
        _ => RELEASES.to_string(),
    }
}

/// Called by the launcher when its check finds a newer release: the tray entry names it.
#[tauri::command]
pub fn set_update(tag: String) -> Result<(), String> {
    if !is_tag(&tag) {
        return Err(format!("\"{tag}\" is not a release tag."));
    }
    if let Some(item) = UPDATE_ITEM.get() {
        let _ = item.set_text(format!("Update available: {tag}"));
    }
    *UPDATE.lock().map_err(|e| e.to_string())? = Some(tag);
    Ok(())
}

/// The menu entries whose text follows the stack.
struct Entries {
    status: MenuItem<Wry>,
    toggle: MenuItem<Wry>,
    running: AtomicBool,
    /// A start or stop is in flight: the poll must not overwrite "Starting…".
    busy: AtomicBool,
}

impl Entries {
    fn show(&self, running: bool) {
        self.running.store(running, Ordering::SeqCst);
        let (status, toggle) = if running { ("Running", "Stop PrivMeet") } else { ("Stopped", "Start PrivMeet") };
        let _ = self.status.set_text(format!("Status: {status}"));
        let _ = self.toggle.set_text(toggle);
        let _ = self.toggle.set_enabled(true);
    }

    fn working(&self, text: &str) {
        let _ = self.status.set_text(format!("Status: {text}"));
        let _ = self.toggle.set_enabled(false);
    }
}

/// Whether there is a tray to come back from. Without one a hidden window would be lost.
pub fn present(app: &AppHandle) -> bool {
    app.tray_by_id(ID).is_some()
}

/// Bring the window back, from hidden, minimized or behind other windows.
pub fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// The launcher's own address, which differs per platform, read before the window leaves it.
static LAUNCHER: OnceLock<Url> = OnceLock::new();

/// Go back to the launcher with its settings open. The app page has replaced the launcher by
/// the time anyone looks for them, and it is gone in a moment on the next start.
fn show_settings(app: &AppHandle) {
    let (Some(window), Some(launcher)) = (app.get_webview_window("main"), LAUNCHER.get()) else { return };
    let mut url = launcher.clone();
    url.set_fragment(Some("settings"));
    if let Err(e) = window.navigate(url) {
        eprintln!("PrivMeet: could not open the settings: {e}");
    }
    show_window(app);
}

/// Stop the stack unless "keep running in background" is on, then exit. The close button (with
/// no tray to hide in) and Quit both end here, so they can never follow different rules.
pub fn quit(app: &AppHandle) {
    static QUITTING: AtomicBool = AtomicBool::new(false);
    if QUITTING.swap(true, Ordering::SeqCst) {
        return; // a second click while `docker compose down` is still running
    }
    // The window goes at once; stopping the containers finishes out of sight, and the app
    // exits when it is done. A second launch meanwhile just shows the window again.
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if !backend::keep_running(&app) {
            let _ = backend::stop_stack(&app, None).await;
        }
        app.exit(0);
    });
}

/// Put the icon in the tray. Never fatal: a desktop without a tray still gets the app.
pub fn install(app: &AppHandle) {
    if let Some(url) = app.get_webview_window("main").and_then(|w| w.url().ok()) {
        let _ = LAUNCHER.set(url);
    }
    // The Linux library is loaded at run time and panics when it is missing.
    let built = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| build(app)));
    match built {
        Ok(Ok(())) => {}
        Ok(Err(e)) => eprintln!("PrivMeet: no tray icon: {e}"),
        Err(_) => eprintln!("PrivMeet: no tray icon: the appindicator library is not installed"),
    }
}

fn build(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open PrivMeet", true, None::<&str>)?;
    let status = MenuItem::with_id(app, "status", "Status: checking", false, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", "Start PrivMeet", false, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Desktop settings…", true, None::<&str>)?;
    let update = MenuItem::with_id(app, "update", "Check for updates", true, None::<&str>)?;
    if let Some(tag) = UPDATE.lock().ok().and_then(|u| u.clone()) {
        let _ = update.set_text(format!("Update available: {tag}"));
    }
    let _ = UPDATE_ITEM.set(update.clone());
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let line = || PredefinedMenuItem::separator(app);
    let menu = Menu::with_items(app, &[&open, &line()?, &status, &toggle, &line()?, &update, &settings, &quit_item])?;

    let entries = Arc::new(Entries { status, toggle, running: AtomicBool::new(false), busy: AtomicBool::new(false) });
    let for_menu = entries.clone();

    let mut tray = TrayIconBuilder::with_id(ID)
        .tooltip("PrivMeet")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "open" => show_window(app),
            "toggle" => toggle_stack(app, &for_menu),
            "settings" => show_settings(app),
            "update" => {
                let url = release_url(UPDATE.lock().ok().and_then(|u| u.clone()).as_deref());
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(e) = backend::open_link(app, url).await {
                        eprintln!("PrivMeet: {e}");
                    }
                });
            }
            "quit" => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            let click = matches!(
                event,
                TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. }
            );
            if click {
                show_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;

    tauri::async_runtime::spawn(async move {
        loop {
            let running = backend::backend_status().await.running;
            if !entries.busy.load(Ordering::SeqCst) {
                entries.show(running);
            }
            tokio::time::sleep(POLL).await;
        }
    });
    Ok(())
}

fn toggle_stack(app: &AppHandle, entries: &Arc<Entries>) {
    if entries.busy.swap(true, Ordering::SeqCst) {
        return;
    }
    let (app, entries) = (app.clone(), entries.clone());
    tauri::async_runtime::spawn(async move {
        let stopping = entries.running.load(Ordering::SeqCst);
        entries.working(if stopping { "stopping…" } else { "starting…" });
        let result = if stopping {
            backend::stop_stack(&app, None).await
        } else {
            backend::start_stack(&app, None).await
        };
        if let Err(e) = result {
            eprintln!("PrivMeet: {e}");
            show_window(&app); // the launcher or the app page can say more than a menu can
        }
        entries.show(backend::backend_status().await.running);
        entries.busy.store(false, Ordering::SeqCst);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn release_links_stay_on_the_releases_page() {
        assert_eq!(release_url(Some("v0.1.0-rc3")), format!("{RELEASES}/tag/v0.1.0-rc3"));
        for bad in ["0.1.0", "v1/../../evil", "v1?x=1", "v1#a", ""] {
            assert_eq!(release_url(Some(bad)), RELEASES, "{bad}");
            assert!(!is_tag(bad));
        }
        // set_update() itself is not called here: it touches the tray menu, and a test binary
        // has no Windows manifest for the menu's common controls, so it would not even load
    }
}
