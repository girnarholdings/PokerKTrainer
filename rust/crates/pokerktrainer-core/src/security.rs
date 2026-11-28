#![forbid(unsafe_code)]

use std::path::{Component, Path, PathBuf};

/// Maximum HTTP request body size (16 MiB) enforced by the hardened Rust server.
pub const MAX_BODY_BYTES: usize = 16 * 1024 * 1024;

/// Allowed UPI commands that may be sent through validated channels.
const FORBIDDEN_UPI_COMMANDS: &[&str] = &[
    "stdoutredi",
    "stderrredi",
    "exit",
    "shell",
    "exec",
    "system",
];

/// Validate a URL path against traversal, null bytes, and control characters.
pub fn validate_request_path(raw_path: &str) -> Result<String, String> {
    if raw_path.is_empty() || !raw_path.starts_with('/') {
        return Err("request path must start with '/'".into());
    }
    if raw_path.len() > 4096 {
        return Err("request path exceeds maximum length".into());
    }
    if raw_path.bytes().any(|b| b == 0 || b < 0x20 || b == 0x7f) {
        return Err("request path contains forbidden control bytes".into());
    }
    let path_only = raw_path.split('?').next().unwrap_or(raw_path);
    let decoded_check = path_only.to_ascii_lowercase();
    if decoded_check.contains("..")
        || decoded_check.contains("%2e%2e")
        || decoded_check.contains("%00")
        || decoded_check.contains('\\')
    {
        return Err("path traversal sequence rejected".into());
    }
    Ok(raw_path.to_string())
}

/// Safely resolve a static file path strictly inside `root_dir`.
pub fn resolve_static_path(root_dir: &Path, url_path: &str) -> Result<PathBuf, String> {
    let clean = url_path.split('?').next().unwrap_or("/");
    let rel = if clean == "/" {
        "index.html"
    } else {
        clean.trim_start_matches('/')
    };

    let candidate = Path::new(rel);
    for comp in candidate.components() {
        match comp {
            Component::Normal(_) => {}
            _ => return Err("illegal path component".into()),
        }
    }

    let joined = root_dir.join(candidate);
    let canon_root = root_dir
        .canonicalize()
        .map_err(|e| format!("static root error: {e}"))?;
    let canon_target = joined
        .canonicalize()
        .map_err(|_| "file not found".to_string())?;

    if !canon_target.starts_with(&canon_root) {
        return Err("path escapes static root".into());
    }
    if !canon_target.is_file() {
        return Err("target is not a regular file".into());
    }
    Ok(canon_target)
}

/// Sanitize and validate a single UPI line before forwarding to a solver process.
pub fn validate_upi_line(line: &str) -> Result<(), String> {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return Err("empty UPI command".into());
    }
    if trimmed.len() > 65536 {
        return Err("UPI command exceeds length limit".into());
    }
    if trimmed.bytes().any(|b| b == 0 || b == b'\n' || b == b'\r') {
        return Err("UPI command contains illegal newline or NUL byte".into());
    }
    let cmd = trimmed.split_whitespace().next().unwrap_or("").to_ascii_lowercase();
    if FORBIDDEN_UPI_COMMANDS.contains(&cmd.as_str()) {
        return Err(format!("forbidden UPI command '{cmd}'"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_traversal_and_control_chars() {
        assert!(validate_request_path("/api/state").is_ok());
        assert!(validate_request_path("/../../etc/passwd").is_err());
        assert!(validate_request_path("/%2e%2e/secret").is_err());
        assert!(validate_request_path("/foo\0bar").is_err());
        assert!(validate_request_path("relative/path").is_err());
    }

    #[test]
    fn validates_upi_commands() {
        assert!(validate_upi_line("show_node r:0").is_ok());
        assert!(validate_upi_line("stdoutredi /tmp/pwn").is_err());
        assert!(validate_upi_line("go\nexit").is_err());
    }
}
