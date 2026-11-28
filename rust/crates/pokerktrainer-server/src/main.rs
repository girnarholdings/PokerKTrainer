#![forbid(unsafe_code)]

mod json;
mod proxy;
mod supervisor;

use pokerktrainer_core::ENGINE_VERSION;
use proxy::{handle_connection, AppState};
use std::env;
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::atomic::AtomicU64;
use std::sync::Arc;
use std::time::Instant;
use supervisor::BackendSupervisor;

struct Config {
    host: String,
    port: u16,
    repo_root: PathBuf,
    solver_path: PathBuf,
    library_dir: Option<PathBuf>,
}

fn parse_args() -> Result<Config, String> {
    let mut host = "127.0.0.1".to_string();
    let mut port: u16 = 8765;
    let mut repo_root = env::current_dir().map_err(|e| format!("cwd error: {e}"))?;
    let mut solver_path: Option<PathBuf> = None;
    let mut library_dir: Option<PathBuf> = None;

    let args: Vec<String> = env::args().collect();
    let mut i = 1;
    while i < args.len() {
        match args[i].as_str() {
            "--host" => {
                i += 1;
                host = args.get(i).ok_or("missing --host value")?.clone();
            }
            "--port" => {
                i += 1;
                port = args
                    .get(i)
                    .ok_or("missing --port value")?
                    .parse::<u16>()
                    .map_err(|_| "invalid --port")?;
            }
            "--root" => {
                i += 1;
                repo_root = PathBuf::from(args.get(i).ok_or("missing --root value")?);
            }
            "--solver" => {
                i += 1;
                solver_path = Some(PathBuf::from(args.get(i).ok_or("missing --solver value")?));
            }
            "--library" => {
                i += 1;
                library_dir = Some(PathBuf::from(args.get(i).ok_or("missing --library value")?));
            }
            "--help" | "-h" => {
                println!(
                    "{ENGINE_VERSION}\nUsage: pokerktrainer [--host 127.0.0.1] [--port 8765] [--root DIR] [--solver PATH] [--library DIR]"
                );
                std::process::exit(0);
            }
            other => return Err(format!("unknown argument '{other}'")),
        }
        i += 1;
    }

    let solver = solver_path.unwrap_or_else(|| repo_root.join("solver"));
    if !solver.is_file() {
        return Err(format!(
            "solver binary not found at {} (run `make` first)",
            solver.display()
        ));
    }

    Ok(Config {
        host,
        port,
        repo_root,
        solver_path: solver,
        library_dir,
    })
}

fn main() {
    let cfg = match parse_args() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("PokerKTrainer startup error: {e}");
            std::process::exit(1);
        }
    };

    let static_dir = cfg.repo_root.join("viewer").join("static");
    if !static_dir.is_dir() {
        eprintln!("Static directory missing: {}", static_dir.display());
        std::process::exit(1);
    }

    let supervisor = match BackendSupervisor::start(
        cfg.repo_root.clone(),
        cfg.solver_path.clone(),
        cfg.library_dir.clone(),
    ) {
        Ok(s) => s,
        Err(e) => {
            eprintln!("PokerKTrainer supervisor error: {e}");
            std::process::exit(1);
        }
    };

    let bind_addr = format!("{}:{}", cfg.host, cfg.port);
    let listener = match TcpListener::bind(&bind_addr) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("Failed to bind {bind_addr}: {e}");
            supervisor.shutdown();
            std::process::exit(1);
        }
    };

    let state = Arc::new(AppState {
        static_dir,
        supervisor,
        started_at: Instant::now(),
        requests_served: AtomicU64::new(0),
        rust_api_calls: AtomicU64::new(0),
    });

    println!("============================================================");
    println!("  {ENGINE_VERSION}");
    println!("  Hardened Rust Gateway : http://{bind_addr}");
    println!("  Memory Safety         : #![forbid(unsafe_code)]");
    println!("  Solver Engine         : {}", cfg.solver_path.display());
    println!("============================================================");

    for incoming in listener.incoming() {
        match incoming {
            Ok(stream) => {
                let st = Arc::clone(&state);
                std::thread::spawn(move || handle_connection(stream, st));
            }
            Err(e) => eprintln!("accept error: {e}"),
        }
    }
}
