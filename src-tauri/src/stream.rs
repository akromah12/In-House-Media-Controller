//! Stream and Record the Program, through ffmpeg (it comes with the app).
//! The Program comes in a second at a time (MediaRecorder): on Windows from the Program feed, a window of its own off
//! screen at the Program size (Settings › Program output) that records itself (server.rs feed_open, output.js); on the
//! Mac from the Output window. ffmpeg makes it the size and bitrate asked for (H.264 + AAC, a keyframe every 2 seconds),
//! mixes in the sound input (the mixer feed: ffmpeg takes it from the computer itself) and sends it to every destination
//! that is on, all from one encoding, or into a file in Hall Media › Recordings. A stream and a recording run at the
//! same time, each with its own ffmpeg (kind "stream": live or the 20-second test run; kind "rec": the Program recording).
//! Stream keys are kept in this computer's settings folder (stream-keys.json): never in the shared state, never sent
//! back to a page (only the last 4 characters, to tell them apart), and taken out of every message ffmpeg writes.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::io::{BufReader, Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

struct Job { sid: u64, kind: String, child: Child, since: u64, file: String, test: bool, dests: Vec<String>, feed: bool, open: bool, paused: bool, vb: u64 }
struct Info { sid: u64, kind: String, fps: f64, kbps: f64, speed: f64, drop: f64, size_kb: f64, log: Vec<String>, ended: bool, code: Option<i32>, failed: Vec<usize>, secrets: Vec<String> }
type Pipe = Arc<Mutex<Option<ChildStdin>>>;

static JOBS: Mutex<Vec<Job>> = Mutex::new(Vec::new());
// the pipes into ffmpeg, apart from JOBS: a piece being written never holds up the status, Stop or the other job
static PIPES: Mutex<Vec<(u64, Pipe)>> = Mutex::new(Vec::new());
static INFOS: Mutex<Vec<Info>> = Mutex::new(Vec::new());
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

/// how loud a Hall Media video or song is (Settings › Sound › Even out the sound): ffmpeg's mean volume in dB over its
/// first 5 minutes. None: no sound in it, or no ffmpeg.
pub fn level(p: &Path) -> Option<f64> {
    let ff = ffmpeg()?;
    let out = command(&ff)
        .args(["-hide_banner", "-nostdin", "-t", "300", "-i"])
        .arg(p)
        .args(["-vn", "-sn", "-dn", "-af", "volumedetect", "-f", "null", "-"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output()
        .ok()?;
    let e = String::from_utf8_lossy(&out.stderr);
    let i = e.find("mean_volume:")?;
    let num: String = e[i + 12..].trim_start().chars().take_while(|c| c.is_ascii_digit() || *c == '-' || *c == '.').collect();
    let v: f64 = num.parse().ok()?;
    if v.is_finite() && v > -90.0 { Some(v) } else { None }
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

/// the sound inputs as ffmpeg sees them (DirectShow on Windows, AVFoundation on the Mac)
pub fn devices() -> Vec<String> {
    let Some(p) = ffmpeg() else { return Vec::new() };
    let args: Vec<&str> = if cfg!(windows) { vec!["-hide_banner", "-list_devices", "true", "-f", "dshow", "-i", "dummy"] }
        else { vec!["-hide_banner", "-f", "avfoundation", "-list_devices", "true", "-i", ""] };
    let Ok(o) = command(&p).args(&args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped()).output() else { return Vec::new() };
    let text = String::from_utf8_lossy(&o.stderr).to_string();
    let mut v: Vec<String> = Vec::new();
    if cfg!(windows) {
        // [dshow @ ...] "Microphone Array (...)" (audio)
        for l in text.lines() {
            if !l.trim_end().ends_with("(audio)") { continue; }
            if let (Some(a), Some(b)) = (l.find('"'), l.rfind('"')) { if b > a + 1 { v.push(l[a + 1..b].to_string()); } }
        }
    } else {
        // AVFoundation audio devices:  [AVFoundation ...] [0] MacBook Pro Microphone
        let mut audio = false;
        for l in text.lines() {
            if l.contains("audio devices") { audio = true; continue; }
            if l.contains("video devices") { audio = false; continue; }
            if !audio { continue; }
            if let Some(i) = l.rfind("] ") { let n = l[i + 2..].trim(); if !n.is_empty() { v.push(n.to_string()); } }
        }
    }
    v
}
/// the ffmpeg name of the sound input the page knows by its label ("Default - " and the like taken off; DirectShow may
/// shorten long names)
fn device_for(label: &str) -> Option<String> {
    let mut l = label.trim();
    for p in ["Default - ", "Communications - "] { if let Some(x) = l.strip_prefix(p) { l = x; } }
    let all = devices();
    if let Some(d) = all.iter().find(|d| d.as_str() == l) { return Some(d.clone()); }
    all.iter().filter(|d| d.len() >= 8 && (l.starts_with(d.as_str()) || d.starts_with(l))).max_by_key(|d| d.len()).cloned()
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

fn new_file(media: &Path, name: &str, fallback: &str) -> Result<PathBuf, String> {
    let stem: String = name.chars().filter(|c| c.is_alphanumeric() || " -_()".contains(*c)).take(100).collect();
    let stem = if stem.trim().is_empty() { fallback.to_string() } else { stem.trim().to_string() };
    let d = media.join("Recordings");
    if fs::create_dir_all(&d).is_err() { return Err("The Recordings folder could not be made.".into()); }
    let mut q = d.join(format!("{}.mp4", stem)); let mut i = 2;
    while q.exists() { q = d.join(format!("{} ({}).mp4", stem, i)); i += 1; }
    Ok(q)
}

// ------------------------------------------------------------------ start / add / stop
/// start a job. body: { kind: "stream" | "rec", dests: [{ id, name, url }], w, h, fps, vk, ak, preset, snd (the pieces
/// have sound), dev (a sound input's label: ffmpeg takes it from the computer), ch (one channel of it, 1..), test, name,
/// feed (the Program feed sends the pieces) }. A job of the same kind already running is ended first (Reconnect).
pub fn start(conf: &Path, media: &Path, body: &Value) -> Value {
    let Some(ff) = ffmpeg() else { return json!({ "error": "ffmpeg is not here. Reinstall the app (it comes with it)." }) };
    let kind: String = (if body["kind"].as_str() == Some("rec") { "rec" } else { "stream" }).to_string();
    stop(&kind);
    let n = |k: &str, d: u64, lo: u64, hi: u64| body[k].as_u64().unwrap_or(d).clamp(lo, hi);
    let (w, h, fps, vk, ak) = (n("w", 1920, 320, 3840) / 2 * 2, n("h", 1080, 240, 2160) / 2 * 2, n("fps", 30, 10, 60), n("vk", 6000, 300, 60000), n("ak", 160, 64, 320));
    let preset = match body["preset"].as_str().unwrap_or("") { "superfast" => "superfast", "ultrafast" => "ultrafast", "faster" => "faster", _ => "veryfast" };
    let snd = body["snd"].as_bool().unwrap_or(false);
    let test = kind == "stream" && body["test"].as_bool().unwrap_or(false);
    let feed = body["feed"].as_bool().unwrap_or(false);
    let ch = body["ch"].as_u64().unwrap_or(0).min(64);
    // the sound input, by its ffmpeg name
    let label = body["dev"].as_str().unwrap_or("").trim().to_string();
    let dev = if label.is_empty() { None } else {
        match device_for(&label) { Some(d) => Some(d), None => return json!({ "error": format!("The sound input \"{}\" was not found. Is it plugged in? Pick it again on this page.", label) }) }
    };
    // where it goes
    let k = keys(conf);
    let mut outs: Vec<String> = Vec::new();
    let mut secrets: Vec<String> = Vec::new();
    let mut file = String::new();
    if kind == "rec" || test {
        let q = match new_file(media, body["name"].as_str().unwrap_or(""), if test { "Stream test" } else { "Program" }) { Ok(q) => q, Err(e) => return json!({ "error": e }) };
        file = q.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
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
    // the sound input first: it starts with ffmpeg, as the Program's first piece is made (in time with the picture)
    let mut idx = 0;
    let di = if let Some(d) = &dev {
        if cfg!(windows) { a.extend(["-f", "dshow", "-rtbufsize", "64M", "-audio_buffer_size", "50", "-i"].map(s)); a.push(format!("audio={}", d)); }
        else { a.extend(["-f", "avfoundation", "-i"].map(s)); a.push(format!(":{}", d)); }
        idx += 1; Some(idx - 1)
    } else { None };
    a.extend(["-i", "pipe:0"].map(s));
    let pi = idx; idx += 1;
    let silent = !snd && di.is_none();
    if silent { a.extend(["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"].map(s)); }
    let ni = idx;
    let pan = if ch > 0 { format!("pan=stereo|c0=c{c}|c1=c{c},", c = ch - 1) } else { String::new() };
    let mut fc = format!("[{pi}:v:0]scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,fps={fps},format=yuv420p[v]");
    match (snd, di) {
        (true, Some(d)) => fc.push_str(&format!(";[{pi}:a:0]aresample=48000,aformat=channel_layouts=stereo[pa];[{d}:a:0]{pan}aresample=48000:async=1,aformat=channel_layouts=stereo[da];[pa][da]amix=inputs=2:duration=first:normalize=0[a]")),
        (true, None) => fc.push_str(&format!(";[{pi}:a:0]aresample=48000,aformat=channel_layouts=stereo[a]")),
        (false, Some(d)) => fc.push_str(&format!(";[{d}:a:0]{pan}aresample=48000:async=1,aformat=channel_layouts=stereo[a]")),
        (false, None) => {}
    }
    a.push(s("-filter_complex")); a.push(fc);
    a.extend(["-map", "[v]"].map(s));
    if silent { a.push(s("-map")); a.push(format!("{}:a:0", ni)); } else { a.extend(["-map", "[a]"].map(s)); }
    let g = (fps * 2).to_string();
    a.extend(["-c:v", "libx264", "-preset", preset, "-profile:v", "high", "-g", g.as_str(), "-keyint_min", g.as_str(), "-sc_threshold", "0"].map(s));
    let maxk = if kind == "rec" { vk * 3 / 2 } else { vk };
    a.extend(["-b:v".to_string(), format!("{}k", vk), "-maxrate".to_string(), format!("{}k", maxk), "-bufsize".to_string(), format!("{}k", vk * 2)]);
    a.extend(["-c:a".to_string(), "aac".to_string(), "-b:a".to_string(), format!("{}k", ak), "-ar".to_string(), "48000".to_string(), "-ac".to_string(), "2".to_string()]);
    // ends with the Program (a sound input never ends by itself)
    if silent || di.is_some() { a.push(s("-shortest")); }
    if kind == "rec" {
        // a fragmented MP4: what was recorded plays even if the computer stops halfway
        a.extend(["-movflags", "+frag_keyframe+empty_moov+default_base_moof", "-f", "mp4"].map(s));
        a.push(outs[0].clone());
    } else if test {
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
        let mut i = INFOS.lock().unwrap();
        i.retain(|x| x.kind != kind);
        i.push(Info { sid, kind: kind.clone(), fps: 0.0, kbps: 0.0, speed: 0.0, drop: 0.0, size_kb: 0.0, log: Vec::new(), ended: false, code: None, failed: Vec::new(), secrets });
    }
    if let Some(stdin) = child.stdin.take() { PIPES.lock().unwrap().push((sid, Arc::new(Mutex::new(Some(stdin))))); }
    if let Some(err) = child.stderr.take() { std::thread::spawn(move || read_log(sid, err)); }
    let dests: Vec<String> = if kind == "stream" && !test { body["dests"].as_array().map(|v| v.iter().map(|d| d["name"].as_str().unwrap_or("").to_string()).collect()).unwrap_or_default() } else { Vec::new() };
    // what the Program feed records for this job (a little more than ffmpeg makes, so nothing is lost on the way)
    let vb = (vk * 2500).clamp(8_000_000, 80_000_000);
    JOBS.lock().unwrap().push(Job { sid, kind: kind.clone(), child, since: now_ms(), file: file.clone(), test, dests, feed, open: true, paused: false, vb });
    json!({ "ok": true, "sid": sid, "test": if test { file.clone() } else { String::new() }, "file": file, "dev": dev.unwrap_or_default() })
}

fn pipe_of(sid: u64) -> Option<Pipe> { PIPES.lock().unwrap().iter().find(|x| x.0 == sid).map(|x| x.1.clone()) }
fn drop_pipe(sid: u64) { PIPES.lock().unwrap().retain(|x| x.0 != sid); }

/// one piece of the Program, into ffmpeg
pub fn add(sid: u64, r: &mut BufReader<TcpStream>, len: u64) -> Value {
    if len > 32 * 1024 * 1024 { return json!({ "error": "too big" }); }
    let mut buf = vec![0u8; len as usize];
    if r.read_exact(&mut buf).is_err() { return json!({ "error": "not received" }); }
    let Some(p) = pipe_of(sid) else { return json!({ "error": "ended", "ended": true }) };
    let wrote = { let mut g = p.lock().unwrap(); let w = match g.as_mut() { Some(stdin) => stdin.write_all(&buf).is_ok(), None => false }; w };
    if wrote { return json!({ "ok": true }); }
    drop_pipe(sid);
    json!({ "error": "ended", "ended": true })
}

/// the Program feed's work: the jobs it sends pieces to (a job being ended is left out: the feed sends its last piece)
pub fn feed_jobs() -> Value {
    let j = JOBS.lock().unwrap();
    let v: Vec<Value> = j.iter().filter(|x| x.feed && x.open).map(|x| json!({ "sid": x.sid, "kind": x.kind, "vb": x.vb, "paused": x.paused })).collect();
    json!({ "jobs": v })
}
/// Pause / resume a recording (the feed pauses its recorder: the file goes on from where it paused)
pub fn pause(sid: u64, on: bool) -> Value {
    let mut j = JOBS.lock().unwrap();
    let r = match j.iter_mut().find(|x| x.sid == sid) { Some(x) => { x.paused = on; json!({ "ok": true }) } None => json!({ "error": "not running" }) };
    r
}
/// the first step of ending (soft): the feed stops sending, and sends what it still has
pub fn release(kind: &str) {
    let mut j = JOBS.lock().unwrap();
    for x in j.iter_mut().filter(|x| x.kind == kind) { x.open = false; }
}

/// end a job: ffmpeg is told the Program has ended (so it finishes the stream or the file properly), and is made to
/// stop if it has not in 8 seconds
pub fn stop(kind: &str) {
    let jobs: Vec<Job> = { let mut j = JOBS.lock().unwrap(); let (out, keep): (Vec<Job>, Vec<Job>) = j.drain(..).partition(|x| x.kind == kind); *j = keep; out };
    for mut job in jobs {
        let p = pipe_of(job.sid);
        drop_pipe(job.sid);
        let closed = match p { Some(p) => { let ok = if let Ok(mut g) = p.try_lock() { *g = None; true } else { false }; ok } None => true };
        if !closed { let _ = job.child.kill(); }
        std::thread::spawn(move || {
            for _ in 0..80 {
                if let Ok(Some(_)) = job.child.try_wait() { return; }
                std::thread::sleep(Duration::from_millis(100));
            }
            let _ = job.child.kill();
            let _ = job.child.wait();
        });
    }
}
/// the app is closing: everything ends properly
pub fn stop_all() { stop("stream"); stop("rec"); }

/// what the page shows: running or not, since when, ffmpeg's speed, bitrate and size, what went wrong (keys taken out)
pub fn status(kind: &str) -> Value {
    let kind = if kind == "rec" { "rec" } else { "stream" };
    let j = JOBS.lock().unwrap();
    let l = j.iter().find(|x| x.kind == kind);
    let infos = INFOS.lock().unwrap();
    let i = infos.iter().filter(|x| x.kind == kind).max_by_key(|x| x.sid);
    let Some(i) = i else { return json!({ "live": false, "sid": 0 }) };
    let v = json!({
        "live": l.is_some(), "sid": i.sid, "since": l.map(|x| x.since).unwrap_or(0), "test": l.filter(|x| x.test).map(|x| x.file.clone()).unwrap_or_default(),
        "file": l.map(|x| x.file.clone()).unwrap_or_default(), "dests": l.map(|x| x.dests.clone()).unwrap_or_default(),
        "fps": i.fps, "kbps": i.kbps, "speed": i.speed, "drop": i.drop, "size": (i.size_kb * 1024.0) as u64, "ended": i.ended, "code": i.code, "failed": i.failed, "log": i.log,
    });
    v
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
    let job = { let mut j = JOBS.lock().unwrap(); let pos = j.iter().position(|x| x.sid == sid); let r = pos.map(|p| j.remove(p)); r };
    let code = job.map(|mut x| x.child.wait().ok().and_then(|s| s.code()));
    drop_pipe(sid);
    let mut infos = INFOS.lock().unwrap();
    if let Some(i) = infos.iter_mut().find(|x| x.sid == sid) { i.ended = true; if let Some(c) = code { i.code = c; } }
}
fn on_line(sid: u64, s: &str) {
    let mut infos = INFOS.lock().unwrap();
    let Some(i) = infos.iter_mut().find(|x| x.sid == sid) else { return };
    if s.contains("bitrate=") && s.contains("speed=") {
        i.fps = field(s, "fps=").unwrap_or(i.fps);
        i.kbps = field(s, "bitrate=").unwrap_or(i.kbps);
        i.speed = field(s, "speed=").unwrap_or(i.speed);
        i.drop = field(s, "drop=").unwrap_or(i.drop);
        i.size_kb = field(s, "size=").unwrap_or(i.size_kb);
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
