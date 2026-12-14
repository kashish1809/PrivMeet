//! Microphone and camera access for the PrivMeet page inside the app window.
//!
//! The window shows the bundled launcher first and then navigates to
//! `http://127.0.0.1:8000`, which is a *remote* URL as far as the webview is
//! concerned: by default neither WebKitGTK nor WebView2 hands a remote page the
//! microphone or the camera, and the prompt WebKitGTK shows for it is a native
//! dialog outside the page. The Record / Live screen (U1.3) calls `getUserMedia`
//! for the mic and an optional camera preview, so the shell has to answer those
//! permission requests itself.
//!
//! What this module allows, and nothing else: microphone and camera for the page
//! on `127.0.0.1:8000`. Any other origin, including the bundled launcher and any
//! site the window is ever pointed at, keeps the default answer (deny). Clipboard,
//! notifications, geolocation and the rest are never touched.
//!
//! # Platforms
//!
//! | | microphone, camera | screen capture (`getDisplayMedia`) |
//! |---|---|---|
//! | Linux, WebKitGTK 2.54 | granted, verified in the app window | works with GL off (see `prepare_environment`): screen or window, video only; the sound comes from the system-audio input |
//! | Linux, WebKitGTK < 2.48 | granted, verified | absent from the API; U1.3 falls back to mic-only |
//! | Windows, WebView2 | granted, **not run on Windows yet** | WebView2's own picker, not this module |
//! | macOS | not a target of the desktop app yet | — |
//!
//! Linux: WebKitGTK needs `enable-media-stream` to make `getUserMedia` exist at
//! all, and `permission-request` to stop the native dialog. Both media request
//! types are answered — `UserMediaPermissionRequest` for `getUserMedia` and
//! `DeviceInfoPermissionRequest` for `enumerateDevices` and for device labels.
//! Matching only the first one is not enough: on WebKitGTK 2.54.2 an
//! `enumerateDevices()` call hangs on the native prompt without the second.
//!
//! Screen capture on Linux is the webview's business, not this module's: the page
//! calls `navigator.mediaDevices.getDisplayMedia`, WebKitGTK asks PipeWire (through
//! xdg-desktop-portal) for a source, and the user picks a window in the desktop's
//! own dialog. Nothing is granted here. On WebKitGTK 2.54.2 the method is present;
//! whether the portal dialog appears inside the app window was not tested. The Record /
//! Live screen shows a clear message and keeps mic-only recording when the call is
//! missing or rejected, so both cases are safe.
//!
//! Windows: WebView2 has no settings switch; the host answers each request through
//! `ICoreWebView2.PermissionRequested`. The handler below allows only the
//! microphone and the camera for the app origin. Screen capture in WebView2 goes
//! through `getDisplayMedia` and WebView2's own source picker, and is left alone.
//!
//! The app page itself uses no Tauri API, so `capabilities/default.json` stays
//! scoped to the bundled launcher window and no remote URL is added to it.

use tauri::{AppHandle, Manager, WebviewWindow};

/// The only origin allowed to open the microphone or camera: the app the launcher
/// starts on this machine. Plain HTTP on the loopback address, so a page on any
/// other host, or the same host on another port, is refused.
pub const ALLOWED_ORIGIN: &str = "http://127.0.0.1:8000";

/// Whether a page URL is the PrivMeet app on this machine. Compared by origin, not by
/// prefix: `http://127.0.0.1:8000.example.com/` and `http://127.0.0.1:80001/` are both
/// different origins and both have to come out false.
pub fn is_app_origin(url: &str) -> bool {
    match url.strip_prefix(ALLOWED_ORIGIN) {
        Some(rest) => {
            rest.is_empty()
                || rest.starts_with('/')
                || rest.starts_with('?')
                || rest.starts_with('#')
        }
        None => false,
    }
}

/// Name and label of the input that carries this computer's sound on Linux.
pub const SYSTEM_AUDIO_SOURCE: &str = "privmeet_system_audio";
pub const SYSTEM_AUDIO_LABEL: &str = "PrivMeet_system_audio";

/// The module id of the system-audio input this run created, to remove it on exit.
static SYSTEM_AUDIO_MODULE: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

/// Environment the webview's processes must start with. Call first thing in `run()`,
/// before any window exists: the WebKit web process inherits it.
///
/// Linux: WebKitGTK draws live video (the camera preview, a shared screen) through
/// GStreamer's OpenGL elements. On the 5.7 GB test laptop (Mesa, a USB UVC webcam) those
/// crashed the web process in `gst_gl_upload_perform_with_buffer`, or left the camera tile
/// black, and Share crashed the same way. With the GL elements ranked out, GStreamer uses
/// its software path: camera preview, Share and recording all worked, with no crash.
/// A user's own GST_PLUGIN_FEATURE_RANK is kept and ours appended.
pub fn prepare_environment() {
    #[cfg(target_os = "linux")]
    {
        const NO_GL: &str = "glupload:NONE,glimagesink:NONE,gldownload:NONE,glcolorconvert:NONE";
        let ranks = match std::env::var("GST_PLUGIN_FEATURE_RANK") {
            Ok(v) if v.contains("glupload") => v,
            Ok(v) if !v.trim().is_empty() => format!("{v},{NO_GL}"),
            _ => NO_GL.to_string(),
        };
        // Called before Tauri starts any thread, so nothing reads the environment meanwhile.
        std::env::set_var("GST_PLUGIN_FEATURE_RANK", ranks);
        // Ranks alone were not enough: WebKit builds its GL video sink by name, and the
        // crash came back on a later run. Without the GL sink no run crashed (camera, Share,
        // recording); the cost is that live previews stay dark in this webview.
        // shortcut: no camera/screen preview in the Linux app; drop this once WebKitGTK's
        // GL upload stops crashing on this hardware (Mesa, USB UVC webcam).
        if std::env::var_os("WEBKIT_GST_DISABLE_GL_SINK").is_none() {
            std::env::set_var("WEBKIT_GST_DISABLE_GL_SINK", "1");
        }
    }
}

/// Linux: make this computer's sound a microphone-like input called
/// "PrivMeet_system_audio" (a PipeWire/PulseAudio remap of the speakers' monitor).
///
/// Why: WebKitGTK's screen sharing gives video only, and it lists no monitor sources, so
/// the page could not record a call's sound. A remapped source is an ordinary input: the
/// Record page opens it next to the microphone when sharing, and mixes it in. Removed again
/// by `stop_system_audio` on exit. Without `pactl` nothing happens and Share stays
/// video-only, as before.
/// shortcut: follows the default output at start-up only; a headset plugged in later is not
/// heard until the app restarts. Upgrade by remapping `@DEFAULT_MONITOR@` once PipeWire's
/// pulse layer resolves it inside module arguments.
pub fn start_system_audio() {
    #[cfg(target_os = "linux")]
    {
        use std::process::Command;
        let out = |args: &[&str]| -> Option<String> {
            let o = Command::new("pactl").args(args).output().ok()?;
            o.status.success().then(|| String::from_utf8_lossy(&o.stdout).trim().to_string())
        };
        let Some(sources) = out(&["list", "short", "sources"]) else { return };
        if sources.lines().any(|l| l.split_whitespace().nth(1) == Some(SYSTEM_AUDIO_SOURCE)) {
            return; // left by a run that did not exit cleanly: reuse it
        }
        let Some(sink) = out(&["get-default-sink"]).filter(|s| !s.is_empty()) else { return };
        let master = format!("master={sink}.monitor");
        let name = format!("source_name={SYSTEM_AUDIO_SOURCE}");
        let props = format!("source_properties=device.description={SYSTEM_AUDIO_LABEL}");
        match out(&["load-module", "module-remap-source", &master, &name, &props]) {
            Some(id) if !id.is_empty() => {
                *SYSTEM_AUDIO_MODULE.lock().unwrap_or_else(|p| p.into_inner()) = Some(id);
            }
            _ => eprintln!("PrivMeet: could not add the system-audio input; Share records no sound"),
        }
    }
}

/// Remove the input `start_system_audio` added. Called when the app exits.
pub fn stop_system_audio() {
    #[cfg(target_os = "linux")]
    if let Some(id) = SYSTEM_AUDIO_MODULE.lock().unwrap_or_else(|p| p.into_inner()).take() {
        let _ = std::process::Command::new("pactl").args(["unload-module", &id]).status();
    }
}

/// Wire up media capture on the main window. Called once from `setup`.
pub fn install(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return; // no window yet: nothing to grant, and nothing to log about
    };
    grant(&window);
}

#[cfg(target_os = "linux")]
fn grant(window: &WebviewWindow) {
    use webkit2gtk::glib::ObjectExt;
    use webkit2gtk::{
        DeviceInfoPermissionRequest, PermissionRequestExt, SettingsExt, UserMediaPermissionRequest,
        WebViewExt,
    };

    let done = window.with_webview(|webview| {
        let view = webview.inner();

        // `enable-media-stream` is what makes getUserMedia exist at all, and
        // `webrtc` covers the peer-connection path a future live mode would use.
        // The user-gesture switch lets playback start from the Record button
        // instead of a raw click on an <audio> element.
        if let Some(settings) = WebViewExt::settings(&view) {
            settings.set_enable_media_stream(true);
            settings.set_enable_mediasource(true);
            settings.set_enable_webrtc(true);
            settings.set_media_playback_requires_user_gesture(false);
        }

        view.connect_permission_request(|view, request| {
            let from_app = view.uri().map(|uri| is_app_origin(&uri)).unwrap_or(false);
            // enumerateDevices() asks for the device list, getUserMedia() for the device.
            let wants_media = request.is::<UserMediaPermissionRequest>()
                || request.is::<DeviceInfoPermissionRequest>();
            if from_app && wants_media {
                request.allow();
                return true; // handled: WebKitGTK shows no dialog
            }
            false // everything else keeps WebKitGTK's own answer
        });
    });

    if let Err(err) = done {
        // Not fatal: the app still runs, the recorder just has no microphone.
        eprintln!("PrivMeet: could not enable media capture: {err}");
    }
}

#[cfg(windows)]
fn grant(window: &WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2PermissionRequestedEventArgs, COREWEBVIEW2_PERMISSION_KIND_CAMERA,
        COREWEBVIEW2_PERMISSION_KIND_MICROPHONE, COREWEBVIEW2_PERMISSION_KIND_UNKNOWN_PERMISSION,
        COREWEBVIEW2_PERMISSION_STATE_ALLOW,
    };
    use webview2_com::PermissionRequestedEventHandler;
    use windows::core::PWSTR;

    let done = window.with_webview(|webview| {
        let controller = webview.controller();
        let Ok(core) = (unsafe { controller.CoreWebView2() }) else {
            return;
        };

        // WebView2 asks once per request; Allow is the same answer as pressing
        // "Allow" in Edge's own prompt. Microphone and camera only, app origin only.
        let handler = PermissionRequestedEventHandler::create(Box::new(
            |_sender, args: Option<ICoreWebView2PermissionRequestedEventArgs>| {
                let Some(args) = args else { return Ok(()) };

                let mut kind = COREWEBVIEW2_PERMISSION_KIND_UNKNOWN_PERMISSION;
                unsafe { args.PermissionKind(&mut kind)? };
                if kind != COREWEBVIEW2_PERMISSION_KIND_MICROPHONE
                    && kind != COREWEBVIEW2_PERMISSION_KIND_CAMERA
                {
                    return Ok(());
                }

                let mut raw = PWSTR::null();
                unsafe { args.Uri(&mut raw)? };
                let uri = unsafe { raw.to_string() }?;
                if is_app_origin(&uri) {
                    unsafe { args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW)? };
                }
                Ok(())
            },
        ));

        let mut token = 0;
        // The handler lives as long as the webview, so the token is not kept.
        let _ = unsafe { core.add_PermissionRequested(&handler, &mut token) };
    });

    if let Err(err) = done {
        eprintln!("PrivMeet: could not enable media capture: {err}");
    }
}

#[cfg(not(any(target_os = "linux", windows)))]
fn grant(_window: &WebviewWindow) {
    // macOS is not a target for the desktop app yet; the web UI falls back to
    // mic-only recording when the browser asks and gets no device.
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_the_app_and_its_pages() {
        assert!(is_app_origin("http://127.0.0.1:8000"));
        assert!(is_app_origin("http://127.0.0.1:8000/"));
        assert!(is_app_origin("http://127.0.0.1:8000/#/m/42?t=90"));
        assert!(is_app_origin("http://127.0.0.1:8000/api/system/"));
    }

    #[test]
    fn rejects_the_launcher_and_other_hosts() {
        assert!(!is_app_origin("tauri://localhost/index.html"));
        assert!(!is_app_origin("https://127.0.0.1:8000/"));
        assert!(!is_app_origin("http://localhost:8000/"));
        assert!(!is_app_origin("http://127.0.0.1:8001/"));
        assert!(!is_app_origin("http://192.168.1.10:8000/"));
        assert!(!is_app_origin("http://example.com/"));
        assert!(!is_app_origin(""));
    }

    #[test]
    fn rejects_lookalike_hosts_and_ports() {
        assert!(!is_app_origin("http://127.0.0.1:8000.example.com/"));
        assert!(!is_app_origin("http://127.0.0.1:80000/"));
        assert!(!is_app_origin("http://127.0.0.1:8000@evil.example/"));
    }
}
