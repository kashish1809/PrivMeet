//! Language models over HTTP: Ollama (the default, local) and the opt-in cloud providers
//! (OpenAI, OpenRouter, Anthropic, Groq, Gemini, any OpenAI-compatible server), plus cloud
//! transcription.

use std::time::Duration;

use serde_json::{json, Value};

use crate::hw::Profile;

pub const ANTHROPIC_VERSION: &str = "2023-06-01";
/// Groq's Cloudflare refuses a client that does not name itself (403, error code 1010).
pub const USER_AGENT: &str = "PrivMeet/1.0";
pub const TIMEOUT: Duration = Duration::from_secs(300);
/// Free Groq and OpenAI accounts refuse an upload over 25 MB; long audio goes in pieces.
pub const MAX_UPLOAD_BYTES: usize = 24 * 1024 * 1024;
pub const CHUNK_SECONDS: f64 = 600.0;

fn client(timeout: Duration) -> Result<reqwest::blocking::Client, String> {
    reqwest::blocking::Client::builder().timeout(timeout).user_agent(USER_AGENT).build().map_err(|e| e.to_string())
}

/// Where the provider lives; "custom" takes api_base_url from Settings.
pub fn base_url(p: &Profile) -> Result<String, String> {
    let url = match p.llm_provider.as_str() {
        "openai" => Some("https://api.openai.com/v1".to_string()),
        "openrouter" => Some("https://openrouter.ai/api/v1".into()),
        "anthropic" => Some("https://api.anthropic.com/v1".into()),
        "groq" => Some("https://api.groq.com/openai/v1".into()),
        "gemini" => Some("https://generativelanguage.googleapis.com/v1beta/openai".into()),
        "custom" => p.api_base_url.clone(),
        _ => None,
    };
    url.filter(|u| !u.is_empty()).map(|u| u.trim_end_matches('/').to_string()).ok_or_else(|| "No server URL set for this provider.".into())
}

fn with_headers(p: &Profile, req: reqwest::blocking::RequestBuilder) -> reqwest::blocking::RequestBuilder {
    let key = p.api_key.clone().unwrap_or_default();
    if p.llm_provider == "anthropic" {
        return req.header("x-api-key", key).header("anthropic-version", ANTHROPIC_VERSION);
    }
    let req = if key.is_empty() { req } else { req.bearer_auth(key) };
    if p.llm_provider == "openrouter" { req.header("x-title", "PrivMeet") } else { req }
}

/// A provider's error as one readable line: "401 from the provider: Invalid API Key".
fn read(resp: Result<reqwest::blocking::Response, reqwest::Error>) -> Result<Value, String> {
    let resp = resp.map_err(|e| format!("Could not reach the provider: {}", e.without_url()))?;
    let status = resp.status();
    let text = resp.text().unwrap_or_default();
    if !status.is_success() {
        return Err(format!("{} from the provider: {}", status.as_u16(), error_message(&text)));
    }
    serde_json::from_str(&text).map_err(|_| "The provider sent a reply PrivMeet could not read.".into())
}

/// How many times a cloud call is tried again after a temporary failure.
/// Five, over about two minutes: a per-minute rate limit (Groq's free tier allows 8000
/// tokens a minute) can need most of a minute to clear.
const RETRIES: u32 = 5;

/// How long to wait before trying a cloud call again, or None when another try cannot help:
/// only a dropped connection, a rate limit (429) or a server error (5xx) is temporary. The
/// provider's Retry-After wins over the backoff; both are capped at a minute.
fn retry_wait(status: Option<u16>, retry_after: Option<&str>, attempt: u32) -> Option<Duration> {
    let temporary = matches!(status, None | Some(429) | Some(500..=599));
    if !temporary || attempt >= RETRIES {
        return None;
    }
    let backoff = [2u64, 6, 15, 30, 60][attempt as usize];
    let hinted = retry_after.and_then(|v| v.trim().parse::<f64>().ok()).filter(|s| s.is_finite() && *s >= 0.0).map(|s| s.ceil() as u64);
    Some(Duration::from_secs(hinted.unwrap_or(backoff).clamp(1, 60)))
}

/// Send a cloud request, trying again on a temporary failure, and read the reply as `read`
/// does. `make` builds the request afresh each time (a multipart body cannot be sent twice).
/// Without this, one Wi-Fi blip or one 429 on any piece of a long recording failed the
/// whole meeting.
fn send(make: &dyn Fn() -> Result<reqwest::blocking::RequestBuilder, String>) -> Result<Value, String> {
    let mut attempt = 0;
    loop {
        let resp = make()?.send();
        let (status, after) = match &resp {
            Ok(r) if r.status().is_success() => return read(resp),
            Ok(r) => (Some(r.status().as_u16()), r.headers().get("retry-after").and_then(|v| v.to_str().ok()).map(String::from)),
            Err(_) => (None, None),
        };
        match retry_wait(status, after.as_deref(), attempt) {
            Some(wait) if !crate::pipeline::cancelled() => {
                eprintln!("cloud call failed ({}), trying again in {} s", status.map_or("no connection".into(), |s| s.to_string()), wait.as_secs());
                std::thread::sleep(wait);
                attempt += 1;
            }
            _ => return read(resp),
        }
    }
}

/// A provider's error body as one short line: its "error.message" (or "error") when the
/// body is JSON, else the text itself. The whole body is parsed before anything is cut:
/// cutting first broke the JSON, so the raw reply (with the account's organisation id)
/// was shown on the meeting page.
fn error_message(text: &str) -> String {
    let msg = serde_json::from_str::<Value>(text)
        .ok()
        .and_then(|v| match &v["error"] {
            Value::Object(o) => o.get("message").and_then(Value::as_str).map(String::from),
            Value::String(s) => Some(s.clone()),
            _ => None,
        })
        .unwrap_or_else(|| text.to_string());
    let mut msg = msg.split_whitespace().collect::<Vec<_>>().join(" ");
    // Groq names the account ("in organization `org_01…`"): not something to show on a page.
    while let Some(i) = msg.find(" in organization `") {
        let rest = &msg[i + " in organization `".len()..];
        let end = rest.find('`').map_or(msg.len(), |j| i + " in organization `".len() + j + 1);
        msg.replace_range(i..end, "");
    }
    if msg.chars().count() > 300 { msg.chars().take(299).collect::<String>() + "…" } else { msg }
}

/// GET a path of the provider's API as JSON ("/models", "/key"), errors as one line.
pub fn get(p: &Profile, path: &str, timeout: Duration) -> Result<Value, String> {
    let url = base_url(p)? + path;
    read(with_headers(p, client(timeout)?.get(url)).send())
}

/// One chat call: a system prompt and one user message. `json_mode` asks for a JSON object.
/// `num_predict` caps the reply on Ollama only (to keep prompt + reply inside num_ctx); a cloud
/// model gets no cap, since a reasoning model's hidden tokens count against it.
pub fn chat(p: &Profile, system: &str, user: &str, json_mode: bool, num_predict: Option<i64>) -> Result<String, String> {
    if p.llm_provider == "ollama" {
        return ollama_chat(p, system, user, json_mode, num_predict);
    }
    let model = p.api_model.clone().filter(|m| !m.is_empty()).ok_or("Choose a model for this provider in Settings.")?;
    let url = base_url(p)?;
    let http = client(TIMEOUT)?;
    if p.llm_provider == "anthropic" {
        let body = json!({
            "model": model, "max_tokens": 1024, "temperature": 0.1,
            "system": format!("{system}{}", if json_mode { "\nReply with JSON only." } else { "" }),
            "messages": [{"role": "user", "content": user}],
        });
        let data = send(&|| Ok(with_headers(p, http.post(format!("{url}/messages"))).json(&body)))?;
        return Ok(data["content"]
            .as_array()
            .map(|parts| parts.iter().filter(|x| x["type"] == "text").filter_map(|x| x["text"].as_str()).collect::<String>())
            .unwrap_or_default());
    }
    let mut body = json!({
        "model": model, "temperature": 0.1,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
    });
    if json_mode {
        body["response_format"] = json!({"type": "json_object"});
    }
    let data = send(&|| Ok(with_headers(p, http.post(format!("{url}/chat/completions"))).json(&body)))?;
    data["choices"][0]["message"]["content"]
        .as_str()
        .map(String::from)
        .or_else(|| data["choices"][0]["message"]["content"].is_null().then(String::new))
        .ok_or_else(|| "The provider sent a reply PrivMeet could not read.".into())
}

/// The Ollama server: the one in Settings, else OLLAMA_URL (App::profile fills it in).
pub fn ollama_url(p: &Profile) -> String {
    p.ollama_url.clone().filter(|u| !u.is_empty()).unwrap_or_else(|| "http://localhost:11434".into()).trim_end_matches('/').to_string()
}

/// Ollama's own words when it stops a reply that keeps repeating itself.
fn looped(err: &str) -> bool {
    let e = err.to_ascii_lowercase();
    e.contains("repeat limit") || e.contains("prediction aborted")
}

fn ollama_chat(p: &Profile, system: &str, user: &str, json_mode: bool, num_predict: Option<i64>) -> Result<String, String> {
    match ollama_chat_once(p, system, user, json_mode, num_predict, false) {
        // A small model (qwen2.5:1.5b) can loop on one line until Ollama aborts it; that used
        // to fail the whole meeting. One more try with a stronger repeat penalty and a little
        // more variety almost always gets through.
        Err(e) if looped(&e) => {
            eprintln!("ollama reply looped ({e}); trying once more with a repeat penalty");
            ollama_chat_once(p, system, user, json_mode, num_predict, true)
        }
        other => other,
    }
}

fn ollama_chat_once(p: &Profile, system: &str, user: &str, json_mode: bool, num_predict: Option<i64>, unstick: bool) -> Result<String, String> {
    let url = ollama_url(p);
    let mut options = json!({"num_ctx": p.num_ctx, "temperature": 0.1});
    if unstick {
        options["temperature"] = json!(0.4);
        options["repeat_penalty"] = json!(1.3);
        options["repeat_last_n"] = json!(256);
    }
    if let Some(n) = num_predict {
        options["num_predict"] = json!(n);
    }
    if p.device != "cuda" {
        options["num_thread"] = json!(p.cpu_threads);
    }
    let mut body = json!({
        "model": p.llm_model, "stream": false, "keep_alive": p.keep_alive, "options": options,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
    });
    if json_mode {
        body["format"] = json!("json");
    }
    let resp = client(TIMEOUT)?.post(format!("{url}/api/chat")).json(&body).send();
    let resp = resp.map_err(|e| format!("Could not reach Ollama at {url}: {}", e.without_url()))?;
    let status = resp.status();
    let data: Value = resp.json().unwrap_or_default();
    if !status.is_success() {
        return Err(format!("Ollama: {}", data["error"].as_str().unwrap_or(status.as_str())));
    }
    Ok(data["message"]["content"].as_str().unwrap_or("").to_string())
}

/// Pull the model on first use; a no-op when Ollama already has it, and for cloud providers.
pub fn ensure_model(p: &Profile) -> Result<(), String> {
    if p.llm_provider != "ollama" {
        return Ok(());
    }
    let url = ollama_url(p);
    let resp = client(Duration::from_secs(3 * 3600))?
        .post(format!("{url}/api/pull"))
        .json(&json!({"model": p.llm_model, "stream": false}))
        .send()
        .map_err(|e| format!("Could not reach Ollama at {url}: {}", e.without_url()))?;
    if resp.status().is_success() {
        Ok(())
    } else {
        Err(format!("Ollama could not get {}: {}", p.llm_model, resp.text().unwrap_or_default().chars().take(200).collect::<String>()))
    }
}

/// One /audio/transcriptions call (OpenAI-style, Groq, custom), or /audio/translations for
/// English text, which takes no language. The provider's verbose_json.
pub fn transcribe_chunk(p: &Profile, blob: Vec<u8>, model: &str, language: Option<&str>, translate: bool, prompt: &str) -> Result<Value, String> {
    let url = base_url(p)?;
    let http = client(TIMEOUT)?;
    let task = if translate { "translations" } else { "transcriptions" };
    let form = || -> Result<reqwest::blocking::multipart::Form, String> {
        let mut form = reqwest::blocking::multipart::Form::new()
            .text("model", model.to_string())
            .text("response_format", "verbose_json")
            .text("temperature", "0");
        if let Some(l) = language.filter(|l| !l.is_empty() && !translate) {
            form = form.text("language", l.to_string());
        }
        if !prompt.is_empty() {
            form = form.text("prompt", prompt.to_string());
        }
        let part = reqwest::blocking::multipart::Part::bytes(blob.clone()).file_name("audio.flac").mime_str("application/octet-stream").map_err(|e| e.to_string())?;
        Ok(form.part("file", part))
    };
    send(&|| Ok(with_headers(p, http.post(format!("{url}/audio/{task}"))).multipart(form()?)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retries_only_temporary_failures() {
        let s = |w: Option<Duration>| w.map(|d| d.as_secs());
        assert_eq!(s(retry_wait(None, None, 0)), Some(2)); // dropped connection
        assert_eq!(s(retry_wait(Some(503), None, 1)), Some(6));
        assert_eq!(s(retry_wait(Some(429), Some("12"), 0)), Some(12)); // the provider's hint wins
        assert_eq!(s(retry_wait(Some(429), Some("900"), 0)), Some(60)); // capped
        assert_eq!(s(retry_wait(Some(429), Some("soon"), 2)), Some(15));
        assert_eq!(s(retry_wait(Some(429), None, 4)), Some(60));
        assert_eq!(retry_wait(Some(429), None, RETRIES), None); // gave up
        for permanent in [400, 401, 403, 404, 413, 422] {
            assert_eq!(retry_wait(Some(permanent), None, 0), None, "{permanent}");
        }
    }

    #[test]
    fn long_json_errors_show_only_the_message() {
        let long = format!(
            r#"{{"error":{{"message":"Rate limit reached for model `openai/gpt-oss-120b` in organization `org_01abc` service tier `on_demand` on tokens per minute (TPM): Limit 8000. Please try again in 2.4s.","type":"tokens","code":"rate_limit_exceeded","org":"{}"}}}}"#,
            "x".repeat(400)
        );
        let m = error_message(&long);
        assert!(m.starts_with("Rate limit reached"), "{m}");
        assert!(!m.contains("rate_limit_exceeded") && !m.contains('{') && !m.contains("org_01abc"), "{m}");
        assert!(m.contains("service tier"), "only the organisation is cut: {m}");
        assert_eq!(error_message(r#"{"error":"bad key"}"#), "bad key");
        assert_eq!(error_message("Bad Gateway\n"), "Bad Gateway");
        assert!(error_message(&"y".repeat(1000)).chars().count() <= 300);
    }

    #[test]
    fn looped_reply_is_recognised() {
        assert!(looped("Ollama: prediction aborted, token repeat limit reached"));
        assert!(!looped("Could not reach Ollama at http://ollama:11434: connection refused"));
        assert!(!looped("Ollama: model 'x' not found"));
    }
}
