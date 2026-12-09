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
    // titles are tidied: spaces at the ends and line breaks go; a file with no name gets one
    let (_, j) = api.upload("a.wav", &tiny_wav(), &[("title", "  Weekly\n sync\t ")]).await;
    assert_eq!(j["title"].as_str(), Some("Weekly sync"));
    let (st, j) = api.upload("  .wav", &tiny_wav(), &[]).await;
    assert_eq!((st, j["title"].as_str()), (StatusCode::CREATED, Some("Untitled meeting")), "{j}");
    let (_, j) = api.json("PATCH", &format!("/api/meetings/{}/", j["id"].as_str().unwrap()), r#"{"title": "  Q3\r\nplan  "}"#).await;
    assert_eq!(j["title"].as_str(), Some("Q3 plan"));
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

/// test_meeting plus its audio file on disk, as an upload would leave it.
fn meeting_with_audio(api: &Api, id: &str) -> std::path::PathBuf {
    test_meeting(&api.app, id);
    let up = api.dir().join("media/uploads");
    std::fs::create_dir_all(&up).unwrap();
    let file = up.join("a.wav");
    std::fs::write(&file, tiny_wav()).unwrap();
    file
}

#[tokio::test]
async fn list_and_search() {
    let api = Api::new();
    test_meeting(&api.app, "m1");
    let (st, j) = api.json("GET", "/api/meetings/", "").await;
    assert_eq!((st, j["meetings"].as_array().unwrap().len()), (StatusCode::OK, 1));
    let row = &j["meetings"][0];
    assert_eq!((row["id"].as_str(), row["speakers"].as_i64(), row["has_summary"].as_bool()), (Some("m1"), Some(2), Some(true)));
    // a word in the transcript finds the meeting with the line; two words must both match
    let (_, j) = api.json("GET", "/api/meetings/?q=book%20room", "").await;
    assert_eq!(j["meetings"][0]["hits"][0]["text"], "Hello Rohan, can you book the room?");
    let (_, j) = api.json("GET", "/api/meetings/?q=giraffe", "").await;
    assert_eq!(j["meetings"].as_array().unwrap().len(), 0);
    let (st, _) = api.json("GET", "/api/meetings/?status=nonsense", "").await;
    assert_eq!(st, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn patch_validates_and_saves() {
    let api = Api::new();
    test_meeting(&api.app, "m1");
    let eleven: Vec<String> = (0..11).map(|i| format!("t{i}")).collect();
    let too_many = serde_json::json!({ "tags": eleven }).to_string();
    let long_tag = serde_json::json!({ "tags": ["x".repeat(31)] }).to_string();
    let many_items = serde_json::json!({ "action_items": vec![serde_json::json!({"task": "x"}); 201] }).to_string();
    for bad in [
        "[1]",
        "not json",
        r#"{"notes": 5}"#,
        r#"{"tags": 5}"#,
        too_many.as_str(),
        long_tag.as_str(),
        r#"{"speaker_names": [1]}"#,
        r#"{"speaker_names": {"0": 5}}"#,
        r#"{"speaker_names": {"Rohan": "x"}}"#,
        r#"{"action_items": "x"}"#,
        many_items.as_str(),
    ] {
        let (st, j) = api.json("PATCH", "/api/meetings/m1/", bad).await;
        assert_eq!(st, StatusCode::BAD_REQUEST, "{bad} -> {j}");
        assert!(j["error"].is_string());
    }
    // a title of the wrong shape is ignored and changes nothing
    let (st, j) = api.json("PATCH", "/api/meetings/m1/", r#"{"title": 5}"#).await;
    assert_eq!((st, j["title"].as_str(), &j["speaker_names"]), (StatusCode::OK, Some("Sync"), &serde_json::json!({})));
    // a blank name is dropped, so the transcript says "Speaker N" again; names are trimmed
    let (st, j) = api.json("PATCH", "/api/meetings/m1/", r#"{"speaker_names": {"0": "  Asha ", "1": "   "}}"#).await;
    assert_eq!((st, &j["speaker_names"]), (StatusCode::OK, &serde_json::json!({"0": "Asha"})));
    // a blank title is ignored, never saved as the name
    let (st, j) = api.json("PATCH", "/api/meetings/m1/", r#"{"title": "   "}"#).await;
    assert_eq!((st, j["title"].as_str()), (StatusCode::OK, Some("Sync")));
    let (st, j) = api.json("PATCH", "/api/meetings/m1/", r#"{"title": "Budget review", "tags": ["q3"], "speaker_names": {"0": "Asha"}}"#).await;
    assert_eq!((st, j["title"].as_str(), j["speaker_names"]["0"].as_str()), (StatusCode::OK, Some("Budget review"), Some("Asha")));
    assert_eq!(api.json("PATCH", "/api/meetings/nope/", "{}").await.0, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn delete_removes_the_file() {
    let api = Api::new();
    let file = meeting_with_audio(&api, "m1");
    let (st, _) = api.json("DELETE", "/api/meetings/m1/", "").await;
    assert!(st.is_success(), "{st}");
    assert!(!file.exists());
    assert_eq!(api.json("GET", "/api/meetings/m1/", "").await.0, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn audio_ranges() {
    let api = Api::new();
    let size = tiny_wav().len();
    meeting_with_audio(&api, "m1");
    let get = |range: Option<&str>| {
        let mut r = api.req("GET", "/api/meetings/m1/audio");
        if let Some(v) = range {
            r = r.header(header::RANGE, v);
        }
        r.body(Body::empty()).unwrap()
    };
    let (st, h, b) = api.send(get(None)).await;
    assert_eq!((st, b.len()), (StatusCode::OK, size));
    assert_eq!(h[header::ACCEPT_RANGES], "bytes");
    let (st, h, b) = api.send(get(Some("bytes=0-99"))).await;
    assert_eq!((st, b.len()), (StatusCode::PARTIAL_CONTENT, 100));
    assert_eq!(h[header::CONTENT_RANGE].to_str().unwrap(), format!("bytes 0-99/{size}"));
    assert_eq!(&b[..4], b"RIFF");
    let (st, _, b) = api.send(get(Some("bytes=-10"))).await; // the last 10 bytes
    assert_eq!((st, b.len()), (StatusCode::PARTIAL_CONTENT, 10));
    let (st, h, _) = api.send(get(Some(&format!("bytes={}-", size + 5)))).await;
    assert_eq!(st, StatusCode::RANGE_NOT_SATISFIABLE);
    assert_eq!(h[header::CONTENT_RANGE].to_str().unwrap(), format!("bytes */{size}"));
}

#[tokio::test]
async fn ask_only_when_done() {
    let api = Api::new();
    test_meeting(&api.app, "m1");
    api.app.db().execute("UPDATE meetings SET status = 'transcribing'", []).unwrap();
    let (st, j) = api.json("POST", "/api/meetings/m1/ask", r#"{"question": "Who books the room?"}"#).await;
    assert_eq!((st, j["error"].as_str()), (StatusCode::CONFLICT, Some("Meeting is not processed yet.")));
    api.app.db().execute("UPDATE meetings SET status = 'done'", []).unwrap();
    assert_eq!(api.json("POST", "/api/meetings/m1/ask", r#"{"question": "  "}"#).await.0, StatusCode::BAD_REQUEST);
    let (st, j) = api.json("POST", "/api/meetings/m1/ask", r#"{"question": "Who books the room?"}"#).await;
    assert!(st.is_success(), "{st} {j}");
    assert_eq!(j["status"], "pending");
    let (st, q) = api.json("GET", &format!("/api/questions/{}/", j["id"]), "").await;
    assert_eq!((st, q["question"].as_str()), (StatusCode::OK, Some("Who books the room?")));
}

#[tokio::test]
async fn export_markdown() {
    let api = Api::new();
    test_meeting(&api.app, "m1");
    let (st, h, b) = api.send(api.req("GET", "/api/meetings/m1/export.md").body(Body::empty()).unwrap()).await;
    assert_eq!(st, StatusCode::OK);
    assert!(h[header::CONTENT_TYPE].to_str().unwrap().starts_with("text/markdown"));
    assert!(h[header::CONTENT_DISPOSITION].to_str().unwrap().contains("Sync"));
    let md = String::from_utf8(b.to_vec()).unwrap();
    assert!(md.starts_with("# Sync") && md.contains("Old summary") && md.contains("Hello Rohan"), "{md}");
    assert_eq!(api.send(api.req("GET", "/api/meetings/m1/export.exe").body(Body::empty()).unwrap()).await.0, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn errors_are_json_and_paths_stay_inside() {
    let api = Api::new();
    test_meeting(&api.app, "m1");
    // a known path with the wrong method: 405 with the usual {"error": ...}
    let (st, j) = api.json("GET", "/api/segments/1/", "").await;
    assert_eq!((st, j["error"].as_str()), (StatusCode::METHOD_NOT_ALLOWED, Some("Method not allowed.")));
    // a Whisper model name becomes a file path: no ".." segments
    let (st, j) = api.json("PATCH", "/api/settings/", r#"{"whisper_model": "x/../../secret"}"#).await;
    assert_eq!(st, StatusCode::BAD_REQUEST, "{j}");
    let (st, _) = api.json("POST", "/api/models/pull", r#"{"model": "../../x"}"#).await;
    assert_eq!(st, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn blank_action_items_stay_in_the_panel_only() {
    let api = Api::new();
    test_meeting(&api.app, "m1");
    // "Add Action Item" saves an empty row at once; it is kept for the panel to fill in
    let body = r#"{"action_items": [{"task": "Ship it", "owner": "Asha"}, {"task": ""}, {"task": "  ", "owner": "Rohan"}]}"#;
    let (st, j) = api.json("PATCH", "/api/meetings/m1/", body).await;
    assert_eq!((st, j["action_items"].as_array().map(Vec::len)), (StatusCode::OK, Some(3)));
    // but neither Home's list nor an export shows it
    let (_, j) = api.json("GET", "/api/action-items/", "").await;
    let tasks: Vec<(&str, u64)> = j["action_items"].as_array().unwrap().iter().map(|i| (i["task"].as_str().unwrap(), i["index"].as_u64().unwrap())).collect();
    assert_eq!(tasks, vec![("Ship it", 0)]);
    let (_, _, md) = api.send(api.req("GET", "/api/meetings/m1/export.md").body(Body::empty()).unwrap()).await;
    let md = String::from_utf8_lossy(&md);
    assert!(md.contains("- [ ] Ship it (Asha)") && !md.contains("- [ ] 
") && !md.contains("(Rohan)"), "{md}");
}

