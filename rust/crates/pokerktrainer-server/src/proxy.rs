#![forbid(unsafe_code)]

use crate::json::{escape_json, parse_flat_object};
use crate::supervisor::BackendSupervisor;
use pokerktrainer_core::equity::{compute_equity, EquityRequest};
use pokerktrainer_core::grader::grade_decision;
use pokerktrainer_core::range::parse_range;
use pokerktrainer_core::security::{resolve_static_path, validate_request_path, MAX_BODY_BYTES};
use pokerktrainer_core::ENGINE_VERSION;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

pub struct AppState {
    pub static_dir: PathBuf,
    pub supervisor: Arc<BackendSupervisor>,
    pub started_at: Instant,
    pub requests_served: AtomicU64,
    pub rust_api_calls: AtomicU64,
}

const SECURITY_HEADERS: &str = concat!(
    "X-Content-Type-Options: nosniff\r\n",
    "X-Frame-Options: DENY\r\n",
    "Referrer-Policy: no-referrer\r\n",
    "Cross-Origin-Opener-Policy: same-origin\r\n",
    "X-Engine: PokerKTrainer-Rust\r\n",
);

pub fn handle_connection(mut stream: TcpStream, state: Arc<AppState>) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(30)));

    let mut reader = match stream.try_clone() {
        Ok(s) => BufReader::new(s),
        Err(_) => return,
    };

    let mut request_line = String::new();
    match reader.read_line(&mut request_line) {
        Ok(0) | Err(_) => return,
        Ok(_) => {}
    }

    let parts: Vec<&str> = request_line.trim_end().split_whitespace().collect();
    if parts.len() < 2 {
        send_json_error(&mut stream, 400, "malformed HTTP request line");
        return;
    }
    let method = parts[0];
    let raw_target = parts[1];

    let target = match validate_request_path(raw_target) {
        Ok(t) => t,
        Err(msg) => {
            send_json_error(&mut stream, 400, &msg);
            return;
        }
    };

    let mut headers: Vec<(String, String)> = Vec::new();
    let mut content_length: usize = 0;
    loop {
        let mut line = String::new();
        match reader.read_line(&mut line) {
            Ok(0) | Err(_) => break,
            Ok(_) => {
                let trimmed = line.trim_end_matches(['\r', '\n']);
                if trimmed.is_empty() {
                    break;
                }
                if headers.len() >= 128 {
                    send_json_error(&mut stream, 431, "too many request headers");
                    return;
                }
                if let Some((k, v)) = trimmed.split_once(':') {
                    let key = k.trim().to_string();
                    let val = v.trim().to_string();
                    if key.eq_ignore_ascii_case("content-length") {
                        content_length = val.parse::<usize>().unwrap_or(0);
                    }
                    headers.push((key, val));
                }
            }
        }
    }

    if content_length > MAX_BODY_BYTES {
        send_json_error(&mut stream, 413, "request body exceeds 16 MiB safety limit");
        return;
    }

    let mut body = vec![0u8; content_length];
    if content_length > 0 && reader.read_exact(&mut body).is_err() {
        send_json_error(&mut stream, 400, "incomplete request body");
        return;
    }

    state.requests_served.fetch_add(1, Ordering::Relaxed);
    let path_only = target.split('?').next().unwrap_or(&target);

    // 1. Native hardened Rust endpoints
    if path_only.starts_with("/api/rust/") {
        state.rust_api_calls.fetch_add(1, Ordering::Relaxed);
        handle_rust_api(method, path_only, &body, &mut stream, &state);
        return;
    }

    // 2. Proxy all solver / viewer API endpoints to supervised backend
    if path_only.starts_with("/api/") {
        if let Err(e) = state.supervisor.ensure_alive() {
            send_json_error(&mut stream, 503, &e);
            return;
        }
        proxy_to_backend(method, &target, &headers, &body, &mut stream, &state);
        return;
    }

    // 3. Serve static frontend directly from hardened Rust server
    if method == "GET" || method == "HEAD" {
        serve_static(method == "HEAD", path_only, &mut stream, &state);
    } else {
        send_json_error(&mut stream, 405, "method not allowed");
    }
}

fn handle_rust_api(
    method: &str,
    path: &str,
    body: &[u8],
    stream: &mut TcpStream,
    state: &Arc<AppState>,
) {
    match (method, path) {
        ("GET", "/api/rust/health") => {
            let uptime = state.started_at.elapsed().as_secs();
            let cores = std::thread::available_parallelism()
                .map(|n| n.get())
                .unwrap_or(1);
            let reqs = state.requests_served.load(Ordering::Relaxed);
            let rust_calls = state.rust_api_calls.load(Ordering::Relaxed);
            let healthy = state.supervisor.is_healthy();
            let restarts = state.supervisor.restarts();
            let solver = state.supervisor.solver_path().display().to_string();

            let payload = format!(
                "{{\"status\":\"ok\",\"engine\":{},\"unsafe_code\":\"forbidden\",\"cpu_cores\":{},\"uptime_sec\":{},\"requests_served\":{},\"rust_api_calls\":{},\"backend_healthy\":{},\"backend_restarts\":{},\"solver_path\":{}}}",
                escape_json(ENGINE_VERSION),
                cores,
                uptime,
                reqs,
                rust_calls,
                healthy,
                restarts,
                escape_json(&solver)
            );
            send_json(stream, 200, &payload);
        }
        ("POST", "/api/rust/equity") => {
            let text = match std::str::from_utf8(body) {
                Ok(t) => t,
                Err(_) => return send_json_error(stream, 400, "invalid UTF-8 body"),
            };
            let obj = match parse_flat_object(text) {
                Ok(o) => o,
                Err(e) => return send_json_error(stream, 400, &e),
            };
            let hero = obj
                .get("hero")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let villain = obj
                .get("villain")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let board = obj
                .get("board")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let samples = obj
                .get("samples")
                .and_then(|v| v.as_f64())
                .map(|n| n as usize)
                .unwrap_or(120_000);

            match compute_equity(&EquityRequest {
                hero,
                villain,
                board,
                samples,
            }) {
                Ok(res) => {
                    let payload = format!(
                        "{{\"hero_equity\":{:.2},\"villain_equity\":{:.2},\"tie_pct\":{:.2},\"hero_combos\":{},\"villain_combos\":{},\"matchups\":{},\"exact\":{},\"iterations\":{},\"elapsed_ms\":{:.2},\"threads\":{}}}",
                        res.hero_equity,
                        res.villain_equity,
                        res.tie_pct,
                        res.hero_combos,
                        res.villain_combos,
                        res.matchup_count,
                        res.exact,
                        res.iterations,
                        res.elapsed_ms,
                        res.threads
                    );
                    send_json(stream, 200, &payload);
                }
                Err(e) => send_json_error(stream, 400, &e),
            }
        }
        ("POST", "/api/rust/validate-range") => {
            let text = match std::str::from_utf8(body) {
                Ok(t) => t,
                Err(_) => return send_json_error(stream, 400, "invalid UTF-8 body"),
            };
            let obj = match parse_flat_object(text) {
                Ok(o) => o,
                Err(e) => return send_json_error(stream, 400, &e),
            };
            let range = obj.get("range").and_then(|v| v.as_str()).unwrap_or("");
            match parse_range(range, 0) {
                Ok(sum) => {
                    let payload = format!(
                        "{{\"valid\":true,\"combos\":{},\"weighted_combos\":{:.2},\"pct_of_hands\":{:.2}}}",
                        sum.raw_combo_count, sum.weighted_combo_count, sum.pct_of_all_hands
                    );
                    send_json(stream, 200, &payload);
                }
                Err(e) => {
                    let payload = format!("{{\"valid\":false,\"error\":{}}}", escape_json(&e));
                    send_json(stream, 200, &payload);
                }
            }
        }
        ("POST", "/api/rust/grade") => {
            let text = match std::str::from_utf8(body) {
                Ok(t) => t,
                Err(_) => return send_json_error(stream, 400, "invalid UTF-8 body"),
            };
            let obj = match parse_flat_object(text) {
                Ok(o) => o,
                Err(e) => return send_json_error(stream, 400, &e),
            };
            let ev_chosen = obj.get("ev_chosen").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let ev_best = obj.get("ev_best").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let freq_chosen = obj
                .get("freq_chosen")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            let pot = obj.get("pot").and_then(|v| v.as_f64()).unwrap_or(100.0);

            let res = grade_decision(ev_chosen, ev_best, freq_chosen, pot);
            let payload = format!(
                "{{\"grade\":{},\"label\":{},\"ev_loss\":{:.4},\"ev_loss_pct_pot\":{:.2}}}",
                escape_json(res.grade.as_str()),
                escape_json(res.grade.label()),
                res.ev_loss,
                res.ev_loss_pct_pot
            );
            send_json(stream, 200, &payload);
        }
        _ => send_json_error(stream, 404, "unknown Rust API endpoint"),
    }
}

fn proxy_to_backend(
    method: &str,
    target: &str,
    headers: &[(String, String)],
    body: &[u8],
    client: &mut TcpStream,
    state: &Arc<AppState>,
) {
    let addr = format!("127.0.0.1:{}", state.supervisor.backend_port());
    let mut upstream = match TcpStream::connect(&addr) {
        Ok(s) => s,
        Err(e) => {
            send_json_error(client, 502, &format!("backend connection failed: {e}"));
            return;
        }
    };
    // SSE / long solve requests can stay open; don't prematurely time out reads
    let _ = upstream.set_read_timeout(None);
    let _ = upstream.set_write_timeout(Some(Duration::from_secs(30)));

    let mut req_buf = format!("{method} {target} HTTP/1.1\r\nHost: {addr}\r\nConnection: close\r\n");
    for (k, v) in headers {
        if k.eq_ignore_ascii_case("host") || k.eq_ignore_ascii_case("connection") {
            continue;
        }
        req_buf.push_str(&format!("{k}: {v}\r\n"));
    }
    req_buf.push_str("\r\n");

    if upstream.write_all(req_buf.as_bytes()).is_err()
        || (!body.is_empty() && upstream.write_all(body).is_err())
    {
        send_json_error(client, 502, "failed writing to backend");
        return;
    }

    // Stream response directly (supports JSON, binary, and SSE event streams seamlessly)
    let _ = client.set_write_timeout(None);
    let mut buf = [0u8; 16384];
    let mut injected_headers = false;
    loop {
        match upstream.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => {
                if !injected_headers {
                    injected_headers = true;
                    if let Some(pos) = find_header_end(&buf[..n]) {
                        let head = &buf[..pos];
                        let rest = &buf[pos + 4..n];
                        if client.write_all(head).is_err()
                            || client.write_all(b"\r\n").is_err()
                            || client.write_all(SECURITY_HEADERS.as_bytes()).is_err()
                            || client.write_all(b"\r\n").is_err()
                            || client.write_all(rest).is_err()
                        {
                            break;
                        }
                        let _ = client.flush();
                        continue;
                    }
                }
                if client.write_all(&buf[..n]).is_err() {
                    break;
                }
                let _ = client.flush();
            }
            Err(_) => break,
        }
    }
}

fn find_header_end(slice: &[u8]) -> Option<usize> {
    slice.windows(4).position(|w| w == b"\r\n\r\n")
}

fn serve_static(head_only: bool, path_only: &str, stream: &mut TcpStream, state: &Arc<AppState>) {
    let file_path = match resolve_static_path(&state.static_dir, path_only) {
        Ok(p) => p,
        Err(_) => {
            send_json_error(stream, 404, "asset not found");
            return;
        }
    };

    let bytes = match std::fs::read(&file_path) {
        Ok(b) => b,
        Err(_) => {
            send_json_error(stream, 500, "failed to read asset");
            return;
        }
    };

    let mime = match file_path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" | "mjs" => "application/javascript; charset=utf-8",
        "svg" => "image/svg+xml",
        "json" => "application/json; charset=utf-8",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    };

    let header = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nCache-Control: no-cache\r\nConnection: close\r\n{SECURITY_HEADERS}\r\n",
        bytes.len()
    );
    let _ = stream.write_all(header.as_bytes());
    if !head_only {
        let _ = stream.write_all(&bytes);
    }
}

fn send_json(stream: &mut TcpStream, status: u16, body: &str) {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        404 => "Not Found",
        405 => "Method Not Allowed",
        413 => "Payload Too Large",
        431 => "Request Header Fields Too Large",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        _ => "Internal Server Error",
    };
    let resp = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n{SECURITY_HEADERS}\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes());
}

fn send_json_error(stream: &mut TcpStream, status: u16, msg: &str) {
    let body = format!("{{\"error\":{}}}", escape_json(msg));
    send_json(stream, status, &body);
}
