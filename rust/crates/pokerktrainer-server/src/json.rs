#![forbid(unsafe_code)]

use std::collections::HashMap;

/// Minimal, strict JSON value for zero-dependency hardened API endpoints.
#[allow(dead_code)]
#[derive(Debug, Clone)]
pub enum JsonVal {
    Str(String),
    Num(f64),
    Bool(bool),
    Null,
}

impl JsonVal {
    pub fn as_str(&self) -> Option<&str> {
        match self {
            JsonVal::Str(s) => Some(s),
            _ => None,
        }
    }

    pub fn as_f64(&self) -> Option<f64> {
        match self {
            JsonVal::Num(n) => Some(*n),
            JsonVal::Str(s) => s.parse::<f64>().ok(),
            _ => None,
        }
    }
}

/// Parse a flat JSON object (`{"key": value, ...}`) safely without recursion bombs.
pub fn parse_flat_object(input: &str) -> Result<HashMap<String, JsonVal>, String> {
    let bytes = input.as_bytes();
    let mut i = 0;
    skip_ws(bytes, &mut i);
    if i >= bytes.len() || bytes[i] != b'{' {
        return Err("expected JSON object".into());
    }
    i += 1;
    let mut map = HashMap::new();
    skip_ws(bytes, &mut i);
    if i < bytes.len() && bytes[i] == b'}' {
        return Ok(map);
    }

    while i < bytes.len() {
        skip_ws(bytes, &mut i);
        let key = parse_string(bytes, &mut i)?;
        skip_ws(bytes, &mut i);
        if i >= bytes.len() || bytes[i] != b':' {
            return Err("expected ':' after key".into());
        }
        i += 1;
        skip_ws(bytes, &mut i);
        let val = parse_value(bytes, &mut i)?;
        map.insert(key, val);
        skip_ws(bytes, &mut i);
        if i < bytes.len() && bytes[i] == b',' {
            i += 1;
            continue;
        }
        if i < bytes.len() && bytes[i] == b'}' {
            return Ok(map);
        }
        return Err("expected ',' or '}' in JSON object".into());
    }
    Err("unterminated JSON object".into())
}

fn skip_ws(b: &[u8], i: &mut usize) {
    while *i < b.len() && matches!(b[*i], b' ' | b'\t' | b'\r' | b'\n') {
        *i += 1;
    }
}

fn parse_string(b: &[u8], i: &mut usize) -> Result<String, String> {
    if *i >= b.len() || b[*i] != b'"' {
        return Err("expected JSON string".into());
    }
    *i += 1;
    let mut out = String::new();
    while *i < b.len() {
        let ch = b[*i];
        *i += 1;
        match ch {
            b'"' => return Ok(out),
            b'\\' => {
                if *i >= b.len() {
                    return Err("unterminated escape".into());
                }
                let esc = b[*i];
                *i += 1;
                match esc {
                    b'"' => out.push('"'),
                    b'\\' => out.push('\\'),
                    b'/' => out.push('/'),
                    b'n' => out.push('\n'),
                    b'r' => out.push('\r'),
                    b't' => out.push('\t'),
                    _ => return Err("unsupported JSON escape".into()),
                }
            }
            c if c < 0x20 => return Err("control character in JSON string".into()),
            c => out.push(c as char),
        }
    }
    Err("unterminated JSON string".into())
}

fn parse_value(b: &[u8], i: &mut usize) -> Result<JsonVal, String> {
    if *i >= b.len() {
        return Err("unexpected end of JSON".into());
    }
    match b[*i] {
        b'"' => Ok(JsonVal::Str(parse_string(b, i)?)),
        b't' if b[*i..].starts_with(b"true") => {
            *i += 4;
            Ok(JsonVal::Bool(true))
        }
        b'f' if b[*i..].starts_with(b"false") => {
            *i += 5;
            Ok(JsonVal::Bool(false))
        }
        b'n' if b[*i..].starts_with(b"null") => {
            *i += 4;
            Ok(JsonVal::Null)
        }
        b'-' | b'0'..=b'9' => {
            let start = *i;
            while *i < b.len()
                && matches!(
                    b[*i],
                    b'-' | b'+' | b'.' | b'e' | b'E' | b'0'..=b'9'
                )
            {
                *i += 1;
            }
            let s = std::str::from_utf8(&b[start..*i]).map_err(|_| "bad number")?;
            let n: f64 = s.parse().map_err(|_| format!("invalid number '{s}'"))?;
            Ok(JsonVal::Num(n))
        }
        _ => Err("unsupported JSON value".into()),
    }
}

pub fn escape_json(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {}
            c => out.push(c),
        }
    }
    out.push('"');
    out
}
