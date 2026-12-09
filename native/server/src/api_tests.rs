//! The HTTP API driven through the real router in-process (T2.6): Host check, CSRF, uploads
//! and the meeting endpoints, on a temporary DATA_DIR with no pipeline thread.

use axum::{
    body::{Body, Bytes},
    http::{header, Request, StatusCode},
    Router,
};
use serde_json::Value;
use tower::ServiceExt;

use crate::web::{routes, test_app, test_meeting, AppState};

const TOKEN: &str = "0123456789abcdef0123456789abcdef";

pub struct Api {
    pub app: AppState,
    router: Router,
    _dir: tempfile::TempDir,
}

impl Api {
    pub fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let app = test_app(dir.path());
        Api { router: routes(app.clone()), app, _dir: dir }
    }

    pub fn dir(&self) -> &std::path::Path {
        &self.app.cfg.data_dir
    }

    /// A request as the app sends it: our Host, the CSRF cookie and header.
    pub fn req(&self, method: &str, uri: &str) -> axum::http::request::Builder {
        Request::builder()
            .method(method)
            .uri(uri)
            .header(header::HOST, "127.0.0.1:8000")
            .header(header::COOKIE, format!("csrftoken={TOKEN}"))
            .header("x-csrftoken", TOKEN)
    }

    pub async fn send(&self, r: Request<Body>) -> (StatusCode, axum::http::HeaderMap, Bytes) {
        let resp = self.router.clone().oneshot(r).await.unwrap();
        let (parts, body) = resp.into_parts();
        (parts.status, parts.headers, axum::body::to_bytes(body, 64 << 20).await.unwrap())
    }

    pub async fn json(&self, method: &str, uri: &str, body: &str) -> (StatusCode, Value) {
        let r = self.req(method, uri).header(header::CONTENT_TYPE, "application/json").body(Body::from(body.to_string())).unwrap();
        let (st, _, b) = self.send(r).await;
        (st, if b.is_empty() { Value::Null } else { serde_json::from_slice(&b).unwrap_or(Value::Null) })
    }
}

#[tokio::test]
async fn host_and_csrf_guard_the_api() {
    let api = Api::new();
    // GET /api/system/ answers with the flags and sets the cookie
    let r = Request::get("/api/system/").header(header::HOST, "127.0.0.1").body(Body::empty()).unwrap();
    let (st, h, b) = api.send(r).await;
    assert_eq!(st, StatusCode::OK);
    assert!(h.get(header::SET_COOKIE).unwrap().to_str().unwrap().starts_with("csrftoken="));
    assert!(serde_json::from_slice::<Value>(&b).unwrap()["features"].as_array().unwrap().len() > 10);
    // another Host: refused (DNS rebinding)
    let r = Request::get("/api/system/").header(header::HOST, "evil.example").body(Body::empty()).unwrap();
    assert_eq!(api.send(r).await.0, StatusCode::BAD_REQUEST);
    // a write without the token, and with another site's Origin
    test_meeting(&api.app, "m1");
    let r = Request::delete("/api/meetings/m1/").header(header::HOST, "127.0.0.1").body(Body::empty()).unwrap();
    assert_eq!(api.send(r).await.0, StatusCode::FORBIDDEN);
    let r = api.req("DELETE", "/api/meetings/m1/").header(header::ORIGIN, "http://evil.example").body(Body::empty()).unwrap();
    assert_eq!(api.send(r).await.0, StatusCode::FORBIDDEN);
    assert!(crate::meetings::get(&api.app.db(), "m1").unwrap().is_some());
}

/// A real 1 s, 16 kHz mono WAV (a quiet tone), written without ffmpeg.
pub fn tiny_wav() -> Vec<u8> {
    let samples: Vec<i16> = (0..16000).map(|i| ((i as f32 * 0.05).sin() * 3000.0) as i16).collect();
    let data_len = (samples.len() * 2) as u32;
    let mut w = Vec::with_capacity(44 + data_len as usize);
    w.extend_from_slice(b"RIFF");
    w.extend_from_slice(&(36 + data_len).to_le_bytes());
    w.extend_from_slice(b"WAVEfmt ");
    w.extend_from_slice(&16u32.to_le_bytes());
    w.extend_from_slice(&1u16.to_le_bytes()); // PCM
    w.extend_from_slice(&1u16.to_le_bytes()); // mono
    w.extend_from_slice(&16000u32.to_le_bytes());
    w.extend_from_slice(&32000u32.to_le_bytes());
    w.extend_from_slice(&2u16.to_le_bytes());
    w.extend_from_slice(&16u16.to_le_bytes());
    w.extend_from_slice(b"data");
    w.extend_from_slice(&data_len.to_le_bytes());
    for s in samples {
        w.extend_from_slice(&s.to_le_bytes());
    }
    w
}

/// Whether ffprobe runs here: without it every upload is "No audio stream found".
fn have_ffprobe() -> bool {
    std::process::Command::new("ffprobe").arg("-version").output().is_ok_and(|o| o.status.success())
}

const BOUNDARY: &str = "----privmeet-test-boundary";

impl Api {
    /// POST /api/meetings/ with one file and text fields, as the browser's FormData sends it.
    pub async fn upload(&self, filename: &str, bytes: &[u8], fields: &[(&str, &str)]) -> (StatusCode, Value) {
        let mut body: Vec<u8> = Vec::new();
        for (k, v) in fields {
            body.extend_from_slice(format!("--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n").as_bytes());
        }
        body.extend_from_slice(
            format!("--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\nContent-Type: application/octet-stream\r\n\r\n").as_bytes(),
        );
        body.extend_from_slice(bytes);
        body.extend_from_slice(format!("\r\n--{BOUNDARY}--\r\n").as_bytes());
        let r = self
            .req("POST", "/api/meetings/")
            .header(header::CONTENT_TYPE, format!("multipart/form-data; boundary={BOUNDARY}"))
            .body(Body::from(body))
            .unwrap();
        let (st, _, b) = self.send(r).await;
        (st, serde_json::from_slice(&b).unwrap_or(Value::Null))
    }

    fn uploads(&self) -> usize {
        std::fs::read_dir(self.dir().join("media/uploads")).map(|d| d.count()).unwrap_or(0)
    }
}

#[tokio::test]
async fn upload_accepted_with_fields() {
    if !have_ffprobe() {
        eprintln!("upload_accepted_with_fields skipped: ffprobe is not on PATH");
        return;
    }
    let api = Api::new();
    let (st, j) = api.upload("Weekly sync.wav", &tiny_wav(), &[("notes", "bring the slides"), ("tags", "team, weekly")]).await;
    assert_eq!(st, StatusCode::CREATED, "{j}");
    assert_eq!((j["title"].as_str(), j["status"].as_str()), (Some("Weekly sync"), Some("queued")));
    assert!((j["duration"].as_f64().unwrap() - 1.0).abs() < 0.1);
    // the detail has what the form carried
    let (st, d) = api.json("GET", &format!("/api/meetings/{}/", j["id"].as_str().unwrap()), "").await;
    assert_eq!((st, d["notes"].as_str()), (StatusCode::OK, Some("bring the slides")));
    assert_eq!(d["tags"], serde_json::json!(["team", "weekly"]));
    assert_eq!(api.uploads(), 1);
}

#[tokio::test]
async fn upload_rejects_bad_files() {
    let api = Api::new();
    // bad extension: refused before anything is written
    let (st, j) = api.upload("notes.txt", b"hello", &[]).await;
    assert_eq!(st, StatusCode::BAD_REQUEST);
    assert!(j["error"].as_str().unwrap().starts_with("Unsupported file type"), "{j}");
    // an allowed name with no audio inside
    let (st, j) = api.upload("fake.mp3", b"this is not audio at all", &[]).await;
    assert_eq!((st, j["error"].as_str()), (StatusCode::BAD_REQUEST, Some("No audio stream found in this file.")));
    // over MAX_UPLOAD_MB (5 in test_app)
    let (st, j) = api.upload("big.wav", &vec![0u8; 6 * 1024 * 1024], &[]).await;
    assert_eq!(st, StatusCode::PAYLOAD_TOO_LARGE, "{j}");
    // no file part at all, and bad fields
    let (st, _) = api.upload("x.wav", &tiny_wav(), &[("template", "nope")]).await;
    assert_eq!(st, StatusCode::BAD_REQUEST);
    let (st, _) = api.upload("x.wav", &tiny_wav(), &[("language", "xx-not-a-code")]).await;
    assert_eq!(st, StatusCode::BAD_REQUEST);
    // nothing rejected is left on disk
    assert_eq!(api.uploads(), 0);
}
