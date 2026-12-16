//! Stream: the Program sent live to YouTube, Facebook or any RTMP address, through ffmpeg (it comes with the app).
//! The Stream page sends the Program here a second at a time (MediaRecorder, like Record); ffmpeg makes it the size
//! and bitrate the sites ask for (H.264 + AAC, a keyframe every 2 seconds) and sends it to every destination that is
//! on, all from one encoding. A test run saves 20 seconds into Hall Media › Recordings instead of going live.
//! Stream keys are kept in this computer's settings folder (stream-keys.json): never in the shared state, never sent
//! back to a page (only the last 4 characters, to tell them apart), and taken out of every message ffmpeg writes.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::io::{BufReader, Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

struct Live { sid: u64, child: Child, since: u64, test: String, dests: Vec<String> }
struct Info { sid: u64, fps: f64, kbps: f64, speed: f64, drop: f64, log: Vec<String>, ended: bool, code: Option<i32>, failed: Vec<usize>, secrets: Vec<String> }

static LIVE: Mutex<Option<Live>> = Mutex::new(None);
// the pipe into ffmpeg, apart from LIVE: a piece being written never holds up the status or Stop
static PIPE: Mutex<Option<(u64, ChildStdin)>> = Mutex::new(None);
static INFO: Mutex<Info> = Mutex::new(Info { sid: 0, fps: 0.0, kbps: 0.0, speed: 0.0, drop: 0.0, log: Vec::new(), ended: false, code: None, failed: Vec::new(), secrets: Vec::new() });
static NEXT: Mutex<u64> = Mutex::new(0);

fn now_ms() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) }

/// ffmpeg: next to the app (where the installer puts it), else one installed on this computer
pub fn ffmpeg() -> Option<PathBuf> {
    let name = if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" };
    if let Some(d) = std::env::current_exe().ok().and_then(|e| e.parent().map(|p| p.to_path_buf())) {
        let p = d.join(name);
        if p.is_file() { return Some(p); }
    }
    for d in ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"] {
        let p = Path::new(d).join(name);
        if p.is_file() { return Some(p); }
    }
    if let Some(paths) = std::env::var_os("PATH") {
        for d in std::env::split_paths(&paths) { let p = d.join(name); if p.is_file() { return Some(p); } }
    }
    None
}
fn command(p: &Path) -> Command {
    #[allow(unused_mut)]
    let mut c = Command::new(p);
    // no black console window on Windows
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    c
}

/// is ffmpeg there, and which version (for the Stream page and the Checks)
pub fn check() -> Value {
    let Some(p) = ffmpeg() else { return json!({ "found": false }) };
    let out = command(&p).args(["-hide_banner", "-version"]).stdin(Stdio::null()).stderr(Stdio::null()).output();
    match out {
        Ok(o) if o.status.success() => {
            let v = String::from_utf8_lossy(&o.stdout).lines().next().unwrap_or("").to_string();
            json!({ "found": true, "version": v.split(" Copyright").next().unwrap_or("").trim() })
        }
        _ => json!({ "found": false, "broken": true }),
    }
}

// ------------------------------------------------------------------ stream keys
fn keys(conf: &Path) -> HashMap<String, String> {
    fs::read_to_string(conf.join("stream-keys.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}
/// which destinations have a key: id -> "••••" + its last 4 characters
pub fn key_info(conf: &Path) -> Value {
    let k = keys(conf);
    let mut m = serde_json::Map::new();
    for (id, key) in k.iter() {
        let tail: String = key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect();
        m.insert(id.clone(), Value::String(format!("••••{}", tail)));
    }
    json!({ "keys": Value::Object(m) })
}
/// save (or, empty, remove) one destination's key
pub fn key_set(conf: &Path, body: &Value) -> Value {
    let id: String = body["id"].as_str().unwrap_or("").chars().filter(|c| c.is_alphanumeric()).take(40).collect();
    if id.is_empty() { return json!({ "error": "bad id" }); }
    let key = body["key"].as_str().unwrap_or("").trim().to_string();
    if key.len() > 600 || key.chars().any(|c| c.is_control() || c == ' ') { return json!({ "error": "That does not look like a stream key." }); }
    let mut k = keys(conf);
    if key.is_empty() { k.remove(&id); } else { k.insert(id, key); }
    match fs::write(conf.join("stream-keys.json"), serde_json::to_string(&k).unwrap_or_default()) {
        Ok(()) => key_info(conf),
        Err(e) => json!({ "error": format!("Could not save the key: {}", e) }),
    }
}

// ------------------------------------------------------------------ live
/// go live (or the test run). body: { dests: [{ id, url }], w, h, fps, vk, ak, preset, snd, test, name }
/// A stream already running is ended first (Reconnect starts again this way).
pub fn start(conf: &Path, media: &Path, body: &Value) -> Value {
    let Some(ff) = ffmpeg() else { return json!({ "error": "ffmpeg is not here. Reinstall the app (it comes with it)." }) };
    stop();
    let n = |k: &str, d: u64, lo: u64, hi: u64| body[k].as_u64().unwrap_or(d).clamp(lo, hi);
    let (w, h, fps, vk, ak) = (n("w", 1920, 320, 3840) / 2 * 2, n("h", 1080, 240, 2160) / 2 * 2, n("fps", 30, 10, 60), n("vk", 6000, 300, 40000), n("ak", 160, 64, 320));
    let preset = match body["preset"].as_str().unwrap_or("") { "superfast" => "superfast", "ultrafast" => "ultrafast", "faster" => "faster", _ => "veryfast" };
    let snd = body["snd"].as_bool().unwrap_or(false);
    let test = body["test"].as_bool().unwrap_or(false);
    // where it goes
    let k = keys(conf);
    let mut outs: Vec<String> = Vec::new();
    let mut secrets: Vec<String> = Vec::new();
    let mut test_file = String::new();
    if test {
        let stem: String = body["name"].as_str().unwrap_or("").chars().filter(|c| c.is_alphanumeric() || " -_()".contains(*c)).take(80).collect();
        let stem = if stem.trim().is_empty() { "Stream test".to_string() } else { stem.trim().to_string() };
        let d = media.join("Recordings");
        if fs::create_dir_all(&d).is_err() { return json!({ "error": "The Recordings folder could not be made." }); }
        let mut q = d.join(format!("{}.mp4", stem)); let mut i = 2;
        while q.exists() { q = d.join(format!("{} ({}).mp4", stem, i)); i += 1; }
        test_file = q.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        outs.push(q.to_string_lossy().to_string());
    } else {
        for d in body["dests"].as_array().map(|a| a.as_slice()).unwrap_or(&[]) {
            let url = d["url"].as_str().unwrap_or("").trim().to_string();
            let id = d["id"].as_str().unwrap_or("");
            if !(url.starts_with("rtmp://") || url.starts_with("rtmps://")) || url.contains('|') || url.contains(' ') {
                return json!({ "error": format!("{}: the server address must start with rtmp:// or rtmps://", d["name"].as_str().unwrap_or("A destination")) });
            }
            let key = k.get(id).cloned().unwrap_or_default();
            if key.contains('|') { return json!({ "error": "A stream key has a | in it." }); }
            let full = if key.is_empty() { url.clone() } else if url.ends_with('/') { format!("{}{}", url, key) } else { format!("{}/{}", url, key) };
            if !key.is_empty() { secrets.push(key); }
            secrets.push(full.clone());
            outs.push(full);
        }
        if outs.is_empty() { return json!({ "error": "Turn on at least one destination." }); }
    }
    // the longest first, so a key inside an address is hidden with the address
    secrets.sort_by(|a, b| b.len().cmp(&a.len()));
    let mut a: Vec<String> = Vec::new();
    let s = |x: &str| x.to_string();
    a.extend(["-hide_banner", "-nostdin", "-loglevel", "warning", "-stats", "-stats_period", "1"].map(s));
    a.extend(["-thread_queue_size", "1024", "-i", "pipe:0"].map(s));
    a.extend(["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"].map(s));
    a.extend(["-map", "0:v:0", "-map", if snd { "0:a:0" } else { "1:a:0" }].map(s));
    a.push(s("-vf"));
    a.push(format!("scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,fps={fps},format=yuv420p"));
    let g = (fps * 2).to_string();
    a.extend(["-c:v", "libx264", "-preset", preset, "-profile:v", "high", "-g", g.as_str(), "-keyint_min", g.as_str(), "-sc_threshold", "0"].map(s));
    a.extend(["-b:v".to_string(), format!("{}k", vk), "-maxrate".to_string(), format!("{}k", vk), "-bufsize".to_string(), format!("{}k", vk * 2)]);
    a.extend(["-c:a".to_string(), "aac".to_string(), "-b:a".to_string(), format!("{}k", ak), "-ar".to_string(), "48000".to_string(), "-ac".to_string(), "2".to_string()]);
    if !snd { a.push(s("-shortest")); }
    if test {
        a.extend(["-movflags", "+faststart", "-f", "mp4"].map(s));
        a.push(outs[0].clone());
    } else if outs.len() == 1 {
        a.extend(["-flvflags", "no_duration_filesize", "-f", "flv"].map(s));
        a.push(outs[0].clone());
    } else {
        // one encoding to every destination; one that drops does not stop the others
        a.extend(["-flags", "+global_header", "-f", "tee"].map(s));
        a.push(outs.iter().map(|u| format!("[f=flv:flvflags=no_duration_filesize:onfail=ignore]{}", u)).collect::<Vec<_>>().join("|"));
    }
    let mut child = match command(&ff).args(&a).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn() {
        Ok(c) => c,
        Err(e) => return json!({ "error": format!("ffmpeg could not start: {}", e) }),
    };
    let sid = { let mut g = NEXT.lock().unwrap(); *g += 1; *g };
    {
        let mut i = INFO.lock().unwrap();
        *i = Info { sid, fps: 0.0, kbps: 0.0, speed: 0.0, drop: 0.0, log: Vec::new(), ended: false, code: None, failed: Vec::new(), secrets };
    }
    if let Some(stdin) = child.stdin.take() { *PIPE.lock().unwrap() = Some((sid, stdin)); }
    if let Some(err) = child.stderr.take() { std::thread::spawn(move || read_log(sid, err)); }
    let dests: Vec<String> = body["dests"].as_array().map(|v| v.iter().map(|d| d["name"].as_str().unwrap_or("").to_string()).collect()).unwrap_or_default();
    *LIVE.lock().unwrap() = Some(Live { sid, child, since: now_ms(), test: test_file.clone(), dests });
    json!({ "ok": true, "sid": sid, "test": test_file })
}

/// one piece of the Program, into ffmpeg
pub fn add(sid: u64, r: &mut BufReader<TcpStream>, len: u64) -> Value {
    if len > 32 * 1024 * 1024 { return json!({ "error": "too big" }); }
    let mut buf = vec![0u8; len as usize];
    if r.read_exact(&mut buf).is_err() { return json!({ "error": "not received" }); }
    let mut p = PIPE.lock().unwrap();
    let wrote = match p.as_mut() { Some((s, stdin)) if *s == sid => stdin.write_all(&buf).is_ok(), _ => false };
    if wrote { return json!({ "ok": true }); }
    *p = None;
    json!({ "error": "ended", "ended": true })
}

/// end it: ffmpeg is told the Program has ended (so it finishes the stream or the test file properly), and is made to
/// stop if it has not in 8 seconds
pub fn stop() {
    let live = LIVE.lock().unwrap().take();
    let Some(mut live) = live else { return };
    let closed = match PIPE.try_lock() { Ok(mut p) => { *p = None; true } Err(_) => false };
    if !closed { let _ = live.child.kill(); }
    std::thread::spawn(move || {
        for _ in 0..80 {
            if let Ok(Some(_)) = live.child.try_wait() { return; }
            std::thread::sleep(Duration::from_millis(100));
        }
        let _ = live.child.kill();
        let _ = live.child.wait();
    });
}

/// what the page shows: live or not, since when, ffmpeg's speed and bitrate, what went wrong (keys taken out)
pub fn status() -> Value {
    let l = LIVE.lock().unwrap();
    let i = INFO.lock().unwrap();
    json!({
        "live": l.is_some(), "sid": i.sid, "since": l.as_ref().map(|x| x.since).unwrap_or(0), "test": l.as_ref().map(|x| x.test.clone()).unwrap_or_default(),
        "dests": l.as_ref().map(|x| x.dests.clone()).unwrap_or_default(),
        "fps": i.fps, "kbps": i.kbps, "speed": i.speed, "drop": i.drop, "ended": i.ended, "code": i.code, "failed": i.failed, "log": i.log,
    })
}

fn hide(s: &str, secrets: &[String]) -> String {
    let mut s = s.to_string();
    for x in secrets { if !x.is_empty() { s = s.replace(x.as_str(), "••••"); } }
    s
}
fn field(s: &str, name: &str) -> Option<f64> {
    let i = s.find(name)? + name.len();
    let t: String = s[i..].trim_start().chars().take_while(|c| c.is_ascii_digit() || *c == '.').collect();
    t.parse().ok()
}
// ffmpeg's messages: the stats line (every second, ended by \r) and warnings / errors (ended by \n)
fn read_log(sid: u64, mut err: std::process::ChildStderr) {
    let mut buf = [0u8; 4096];
    let mut line: Vec<u8> = Vec::new();
    loop {
        match err.read(&mut buf) {
            Ok(0) | Err(_) => break,
            Ok(n) => for &b in &buf[..n] {
                if b == b'\r' || b == b'\n' {
                    if !line.is_empty() { on_line(sid, &String::from_utf8_lossy(&line)); line.clear(); }
                } else if line.len() < 2000 { line.push(b); }
            },
        }
    }
    // ffmpeg has ended (by Stop, or by itself: the internet dropped, the site refused it)
    let code = {
        let mut l = LIVE.lock().unwrap();
        let mine = l.as_ref().map(|x| x.sid == sid).unwrap_or(false);
        if mine {
            let mut x = l.take().unwrap();
            let c = x.child.wait().ok().and_then(|s| s.code());
            Some(c)
        } else { None }
    };
    let mut p = PIPE.lock().unwrap();
    if p.as_ref().map(|x| x.0 == sid).unwrap_or(false) { *p = None; }
    drop(p);
    let mut i = INFO.lock().unwrap();
    if i.sid == sid { i.ended = true; if let Some(c) = code { i.code = c; } }
}
fn on_line(sid: u64, s: &str) {
    let mut i = INFO.lock().unwrap();
    if i.sid != sid { return; }
    if s.contains("bitrate=") && s.contains("speed=") {
        i.fps = field(s, "fps=").unwrap_or(i.fps);
        i.kbps = field(s, "bitrate=").unwrap_or(i.kbps);
        i.speed = field(s, "speed=").unwrap_or(i.speed);
        i.drop = field(s, "drop=").unwrap_or(i.drop);
        return;
    }
    // the tee muxer: "Slave muxer #1 failed: ..., continuing with 1/2 slaves."
    if let Some(p) = s.find("Slave muxer #") {
        let n: String = s[p + 13..].chars().take_while(|c| c.is_ascii_digit()).collect();
        if let Ok(n) = n.parse::<usize>() { if !i.failed.contains(&n) { i.failed.push(n); } }
    }
    let t = hide(s.trim(), &i.secrets);
    i.log.push(t);
    let len = i.log.len();
    if len > 12 { i.log.drain(0..len - 12); }
}
