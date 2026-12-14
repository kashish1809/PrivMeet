//! PrivMeet desktop shell.
//!
//! The window shows the bundled launcher page (`frontendDist` in
//! tauri.conf.json). The launcher drives the Docker stack through the commands
//! in [`backend`], then navigates to the app served on 127.0.0.1:8000.
//!
//! Only one copy runs at a time: `tauri-plugin-single-instance` hands a second
//! launch to the running window instead of letting it start a second stack.

mod backend;
mod diagnostics;
mod docker_setup;
mod media;
mod preflight;
mod tray;
mod updater;
mod window_title;

use tauri::Manager;

/// What the launcher's About box shows. Compiled into the binary from Cargo.toml and
/// tauri.conf.json, so the box can never disagree with the build that is running.
#[derive(serde::Serialize)]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub license: String,
    pub authors: String,
    pub homepage: String,
    /// The release tag this build was made for ("v0.1.0-rc3"), set by CI through
    /// PRIVMEET_TAG; empty for a local build. Tells test builds apart: they all say 0.1.0.
    pub tag: String,
}

#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo {
        name: "PrivMeet".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        license: "MIT".to_string(),
        authors: "Kashish R Shetty, K Vinayak Kamath, HM Karthik".to_string(),
        homepage: "https://github.com/kashish1809/PrivMeet".to_string(),
        tag: option_env!("PRIVMEET_TAG").unwrap_or("").to_string(),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Before any window: the webview's processes inherit it (camera and Share on Linux).
    media::prepare_environment();
    tauri::Builder::default()
        // Must come first: the plugin has to decide there is already a PrivMeet before the
        // rest of the app is set up, otherwise a second launch starts a second stack.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            tray::show_window(app);
        }))
        // Opens the per-OS Docker install guides from the launcher's failure panel.
        .plugin(tauri_plugin_opener::init())
        // "Start on login" in the launcher's settings; off until the user turns it on.
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        // Holds the running `docker compose logs -f` child so a retry replaces it.
        .manage(backend::Logs::default())
        // Backend-manager commands, called from the launcher with invoke(...).
        .invoke_handler(tauri::generate_handler![
            backend::check_docker,
            docker_setup::install_docker,
            docker_setup::start_docker,
            docker_setup::join_docker_group,
            backend::has_nvidia,
            backend::pull_backend,
            backend::start_backend,
            backend::stop_backend,
            backend::backend_status,
            backend::backend_logs,
            backend::get_settings,
            backend::set_settings,
            backend::get_autostart,
            backend::set_autostart,
            backend::open_folder,
            backend::delete_all_data,
            backend::open_link,
            preflight::preflight,
            diagnostics::diagnostics,
            diagnostics::save_logs,
            diagnostics::open_releases,
            tray::set_update,
            diagnostics::report_problem,
            updater::update_supported,
            updater::install_update,
            app_info,
        ])
        // The Record / Live screen needs the mic (and the camera, when it is on)
        // inside the window; media.rs grants that to 127.0.0.1:8000 only.
        .setup(|app| {
            media::install(app.handle());
            // This computer's sound as an input, for Share on Linux; removed on exit.
            std::thread::spawn(media::start_system_audio);
            window_title::install(app.handle());
            tray::install(app.handle());
            Ok(())
        })
        // Closing the window quits, which stops the containers unless "keep running in
        // background" is on. With that setting and a tray, it hides there instead.
        // `prevent_close` keeps the app alive while `docker compose down` runs; tray::quit
        // hides the window first, so closing feels instant.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                api.prevent_close();
                if backend::keep_running(app) && tray::present(app) {
                    let _ = window.hide();
                } else {
                    tray::quit(app);
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building PrivMeet")
        .run(|_app, event| {
            if let tauri::RunEvent::Exit = event {
                media::stop_system_audio();
            }
        });
}
