//! privmeet-server: PrivMeet's backend.
//!
//! One process: it answers /api/, serves the built React app and runs the pipeline.
//! Configuration: config.rs.

mod api;
#[cfg(test)]
mod api_tests;
mod audio;
mod backup;
mod cli;
mod config;
mod csrf;
mod db;
mod diarize;
mod export;
mod hw;
mod llm;
mod meetings;
mod models;
mod names;
mod pipeline;
mod providers;
mod settings;
mod stt;
mod templates;
mod web;

use std::net::SocketAddr;

#[tokio::main]
async fn main() {
    let cfg = config::Config::from_env();
    let args: Vec<String> = std::env::args().skip(1).collect();
    if let Some(done) = cli::run(&args, &cfg) {
        match done {
            Ok(msg) => println!("{msg}"),
            Err(e) => {
                eprintln!("privmeet-server: {e}");
                std::process::exit(1);
            }
        }
        return;
    }
    if let Err(e) = std::fs::create_dir_all(&cfg.data_dir) {
        eprintln!("privmeet-server: cannot create {}: {e}", cfg.data_dir.display());
        std::process::exit(1);
    }
    let addr: SocketAddr = match format!("{}:{}", cfg.host, cfg.port).parse() {
        Ok(a) => a,
        Err(e) => {
            eprintln!("privmeet-server: bad HOST/PORT: {e}");
            std::process::exit(1);
        }
    };
    let app = match web::App::new(cfg.clone()) {
        Ok(a) => web::router(a),
        Err(e) => {
            eprintln!("privmeet-server: {e}");
            std::process::exit(1);
        }
    };
    let listener = match tokio::net::TcpListener::bind(addr).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("privmeet-server: cannot listen on {addr}: {e}");
            std::process::exit(1);
        }
    };
    eprintln!("privmeet-server listening on http://{addr}");
    // Ctrl+C, and SIGTERM, which `docker stop` and `docker compose down` send. Without the
    // second the server ignored the stop, Docker waited out its grace period and killed it
    // (exit 137), and closing the desktop app sat on that wait every time.
    let shutdown = async {
        #[cfg(unix)]
        {
            use tokio::signal::unix::{signal, SignalKind};
            match signal(SignalKind::terminate()) {
                Ok(mut term) => {
                    tokio::select! {
                        _ = tokio::signal::ctrl_c() => {}
                        _ = term.recv() => {}
                    }
                }
                Err(_) => {
                    let _ = tokio::signal::ctrl_c().await;
                }
            }
        }
        #[cfg(not(unix))]
        let _ = tokio::signal::ctrl_c().await;
        eprintln!("privmeet-server: stopping");
    };
    if let Err(e) = axum::serve(listener, app).with_graceful_shutdown(shutdown).await {
        eprintln!("privmeet-server: {e}");
        std::process::exit(1);
    }
}
