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
