//! Remote control (Outputs › Remote control): a phone, a tablet, a Stream Deck or Companion on the same network. Off until it
//! is turned on; then it listens on the app's port + 20 and asks for the PIN (made by the app, 6 digits).
//!   GET  /                     the remote page (web/remote.html)
//!   POST /api/login {pin}      -> { token }; the page sends it as X-Token
//!   GET  /api/status           what is up (made by the control page: names and words only)
//!   POST /api/do {a, v}        an action by its name (the control page knows which there are)
//!   GET  /api/do/ACTION?pin=PIN[&v=VALUE]   the same for a Stream Deck "Website" button or Companion; also /api/status?pin=PIN
//! Five wrong PINs from a device: it waits a minute. Nothing else of the app (files, keys, settings) can be reached here.
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{IpAddr, Shutdown, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

static ON: Mutex<Option<String>> = Mutex::new(None);          // the PIN while it is on
static TOKENS: Mutex<Vec<String>> = Mutex::new(Vec::new());
static BAD: Mutex<Option<HashMap<IpAddr, (u32, Instant)>>> = Mutex::new(None);
static SUMMARY: Mutex<String> = Mutex::new(String::new());
static WEB: Mutex<Option<PathBuf>> = Mutex::new(None);

// each RandomState gets its keys from the system's random numbers
fn rnd() -> u64 { std::collections::hash_map::RandomState::new().build_hasher().finish() }
fn cfg(conf: &Path) -> Value { fs::read_to_string(conf.join("remote.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(json!({})) }
pub fn info(conf: &Path, port: u16) -> Value {
    let c = cfg(conf);
    json!({ "on": c["on"].as_bool() == Some(true), "pin": c["pin"], "port": port + 20, "addresses": crate::share::addresses() })
}
/// on / off, and a new PIN (which signs every device out)
pub fn set(conf: &Path, on: bool, new_pin: bool) {
    let mut c = cfg(conf);
    if new_pin || c["pin"].as_str().map(|p| p.len() != 6).unwrap_or(true) { c["pin"] = json!(format!("{:06}", rnd() % 1_000_000)); TOKENS.lock().unwrap().clear(); }
    if !on { TOKENS.lock().unwrap().clear(); }
    c["on"] = json!(on);
    let _ = fs::write(conf.join("remote.json"), c.to_string());
    *ON.lock().unwrap() = if on { c["pin"].as_str().map(|x| x.to_string()) } else { None };
}
pub fn summary(v: &Value) { *SUMMARY.lock().unwrap() = v.to_string(); }

pub fn run(conf: PathBuf, web: PathBuf, port: u16) {
    *WEB.lock().unwrap() = Some(web);
    let c = cfg(&conf);
    if c["on"].as_bool() == Some(true) { set(&conf, true, false); }
    let mut l: Option<TcpListener> = None;
    loop {
        let on = ON.lock().unwrap().is_some();
        if !on { l = None; } else if l.is_none() {
            l = TcpListener::bind(("0.0.0.0", port + 20)).ok();
            if let Some(x) = &l { let _ = x.set_nonblocking(true); }
        }
        if let Some(x) = &l { while let Ok((s, a)) = x.accept() { thread::spawn(move || { let _ = answer(s, a.ip()); }); } }
        thread::sleep(Duration::from_millis(if l.is_some() { 20 } else { 200 }));
    }
}

/// is this PIN right? None = too many wrong ones from this device
fn pin_ok(ip: IpAddr, pin: &str) -> Option<bool> {
    let mut g = BAD.lock().unwrap(); let m = g.get_or_insert_with(HashMap::new);
    m.retain(|_, x| x.1.elapsed() < Duration::from_secs(60));
    if m.get(&ip).map(|x| x.0 >= 5).unwrap_or(false) || m.values().map(|x| x.0).sum::<u32>() >= 40 { return None; }
    let ok = !pin.is_empty() && ON.lock().unwrap().as_deref() == Some(pin);
    if ok { m.remove(&ip); } else { let e = m.entry(ip).or_insert((0, Instant::now())); e.0 += 1; e.1 = Instant::now(); }
    Some(ok)
}
fn send(s: &mut TcpStream, status: &str, t: &str, b: &[u8]) -> std::io::Result<()> {
    write!(s, "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n", status, t, b.len())?;
    s.write_all(b)?; s.flush()?; let _ = s.shutdown(Shutdown::Write); Ok(())
}
fn answer(mut s: TcpStream, ip: IpAddr) -> std::io::Result<()> {
    s.set_nonblocking(false)?;
    s.set_read_timeout(Some(Duration::from_secs(5)))?;
    let mut r = BufReader::new(s.try_clone()?.take(64 * 1024));
    let mut line = String::new(); r.read_line(&mut line)?;
    let (mut len, mut token) = (0usize, String::new());
    loop {
        let mut h = String::new(); if r.read_line(&mut h)? <= 2 { break; }
        if let Some((k, v)) = h.split_once(':') { match k.trim().to_ascii_lowercase().as_str() { "content-length" => len = v.trim().parse().unwrap_or(0), "x-token" => token = v.trim().to_string(), _ => {} } }
    }
    let mut it = line.split_whitespace();
    let (method, url) = (it.next().unwrap_or("").to_string(), it.next().unwrap_or("").to_string());
    let (path, query) = url.split_once('?').unwrap_or((&url, ""));
    let q = |n: &str| query.split('&').find_map(|p| p.split_once('=').filter(|x| x.0 == n)).map(|x| percent_encoding::percent_decode_str(&x.1.replace('+', " ")).decode_utf8_lossy().to_string()).unwrap_or_default();
    let body: Value = if method == "POST" && len > 0 && len < 16384 { let mut b = vec![0u8; len]; r.read_exact(&mut b)?; serde_json::from_slice(&b).unwrap_or(Value::Null) } else { Value::Null };
    let js = "application/json; charset=utf-8";
    let no = |s: &mut TcpStream, wait: bool| send(s, if wait { "429 Too Many Requests" } else { "401 Unauthorized" }, js, json!({ "error": if wait { "Too many wrong PINs: wait a minute." } else { "PIN" } }).to_string().as_bytes());

    if !path.starts_with("/api/") {
        if method != "GET" { return send(&mut s, "405 Method Not Allowed", "text/plain", b""); }
        let f = match path { "/" | "/remote.html" => ("remote.html", "text/html; charset=utf-8"), "/remote.js" => ("remote.js", "application/javascript; charset=utf-8"),
            "/vendor/bootstrap-icons.min.css" => ("vendor/bootstrap-icons.min.css", "text/css"),
            p if p.starts_with("/vendor/fonts/") && p.ends_with(".woff2") && !p.contains("..") => (&p[1..], "font/woff2"), _ => ("", "") };
        let b = WEB.lock().unwrap().as_ref().filter(|_| !f.0.is_empty()).and_then(|w| fs::read(w.join(f.0)).ok());
        return match b { Some(b) => send(&mut s, "200 OK", f.1, &b), None => send(&mut s, "404 Not Found", "text/plain", b"") };
    }
    if path == "/api/login" && method == "POST" {
        return match pin_ok(ip, body["pin"].as_str().unwrap_or("")) {
            Some(true) => { let t = format!("{:016x}{:016x}", rnd(), rnd()); let mut g = TOKENS.lock().unwrap(); g.push(t.clone()); if g.len() > 60 { g.remove(0); } drop(g); send(&mut s, "200 OK", js, json!({ "token": t }).to_string().as_bytes()) }
            x => no(&mut s, x.is_none()),
        };
    }
    // signed in (the page), or the PIN in the address (Stream Deck, Companion)
    let pin = q("pin");
    if !(!token.is_empty() && TOKENS.lock().unwrap().contains(&token)) {
        match if pin.is_empty() { Some(false) } else { pin_ok(ip, &pin) } { Some(true) => {} x => return no(&mut s, x.is_none()) }
    }
    if path == "/api/status" { let t = SUMMARY.lock().unwrap().clone(); return send(&mut s, "200 OK", js, if t.is_empty() { b"{}" } else { t.as_bytes() }); }
    let (a, v) = if path == "/api/do" && method == "POST" { (body["a"].as_str().unwrap_or("").to_string(), body["v"].as_str().unwrap_or("").to_string()) }
        else if let (Some(a), "GET") = (path.strip_prefix("/api/do/"), method.as_str()) { (a.to_string(), q("v")) } else { return send(&mut s, "404 Not Found", js, b"{}") };
    if a.is_empty() || a.len() > 40 || !a.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') || v.len() > 2000 { return send(&mut s, "400 Bad Request", js, b"{\"error\":\"action\"}"); }
    crate::server::command(&json!({ "a": a, "v": v }));
    send(&mut s, "200 OK", js, b"{\"ok\":true}")
}
