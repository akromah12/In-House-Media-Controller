//! Network cameras (Cameras › Add): NDI sources and camera addresses (RTSP, SRT, RTMP, HTTP), without NDI Tools' webcam or
//! OBS in between. Each camera is opened once, while a page shows it, and its pictures (JPEG) and sound (16-bit stereo at
//! 48 kHz) go to every page that asks, over a WebSocket on 127.0.0.1 (app port + 30):
//!   /cam/ID     a message per picture          /aud/ID     a message per bit of sound
//! A remote guest or a window of this computer comes in through the control page, which sends it here the same way
//! (/pushcam/ID, /pushaud/ID); a whole display is read with ffmpeg.
//! Only the app's own pages may ask, and only for a camera that is in the settings (by its id): the address, which can hold
//! a password, never goes to this port.
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::process::{Child, Stdio};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::{sync_channel, Receiver, SyncSender, TrySendError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tungstenite::handshake::server::{ErrorResponse, Request, Response};
use tungstenite::Message;

type Buf = Arc<Vec<u8>>;
#[derive(Default)]
struct Cam { key: String, pics: Mutex<Vec<SyncSender<Buf>>>, snds: Mutex<Vec<SyncSender<Buf>>>, state: Mutex<(String, u32, u32)>, frames: AtomicUsize, last: Mutex<Option<Instant>> }
static CAMS: Mutex<Option<HashMap<String, Arc<Cam>>>> = Mutex::new(None);

impl Cam {
    fn say(&self, s: &str) { self.state.lock().unwrap().0 = s.to_string(); }
    // a page that is slow misses pictures; it never holds the others up
    fn send(list: &Mutex<Vec<SyncSender<Buf>>>, b: Buf) { list.lock().unwrap().retain(|t| !matches!(t.try_send(b.clone()), Err(TrySendError::Disconnected(_)))); }
    fn pic(&self, b: Vec<u8>) { self.frames.fetch_add(1, Ordering::Relaxed); *self.last.lock().unwrap() = Some(Instant::now()); self.say("ok"); Self::send(&self.pics, Arc::new(b)); }
    fn snd(&self, b: Vec<u8>) { Self::send(&self.snds, Arc::new(b)); }
    fn used(&self) -> bool { !self.pics.lock().unwrap().is_empty() || !self.snds.lock().unwrap().is_empty() }
}
/// what the Cameras page shows about the network cameras that are open
pub fn status() -> Value {
    let g = CAMS.lock().unwrap();
    let mut m = serde_json::Map::new();
    if let Some(c) = g.as_ref() { for (id, x) in c {
        let fresh = x.last.lock().unwrap().map(|t| t.elapsed() < Duration::from_secs(3)).unwrap_or(false);
        let s = x.state.lock().unwrap().0.clone();
        m.insert(id.clone(), json!({ "ok": fresh, "say": if fresh { String::new() } else if s == "ok" { "No picture is coming in now.".into() } else { s } }));
    } }
    Value::Object(m)
}
/// is this an address ffmpeg may open? Only network video, never a file on this computer
pub fn good_url(u: &str) -> bool {
    ["rtsp://", "rtsps://", "srt://", "rtmp://", "rtmps://", "http://", "https://", "udp://", "rtp://"].iter().any(|p| u.starts_with(p)) && u.len() < 1000 && !u.chars().any(|c| c.is_control() || c == ' ')
}

pub fn run(port: u16) {
    let Ok(l) = TcpListener::bind(("127.0.0.1", port + 30)) else { return };
    for s in l.incoming().flatten() { std::thread::spawn(move || { let _ = serve(s, port); }); }
}
fn serve(s: TcpStream, port: u16) -> Result<(), Box<dyn std::error::Error>> {
    s.set_read_timeout(Some(Duration::from_secs(5)))?;
    s.set_nodelay(true)?;
    let mut path = String::new();
    #[allow(clippy::result_large_err)]
    let cb = |r: &Request, resp: Response| -> Result<Response, ErrorResponse> {
        // a web page in a browser on this computer cannot look at the cameras
        let me = format!("http://127.0.0.1:{}", port);
        if r.headers().get("origin").and_then(|v| v.to_str().ok()) != Some(me.as_str()) { return Err(ErrorResponse::new(Some("not allowed".into()))); }
        path = r.uri().path().to_string();
        Ok(resp)
    };
    let mut ws = tungstenite::accept_hdr(s, cb).map_err(|_| "handshake")?;
    if let Some((aud, id)) = path.strip_prefix("/pushcam/").map(|x| (false, x)).or(path.strip_prefix("/pushaud/").map(|x| (true, x))) { return push(ws, aud, id); }
    let (aud, id) = if let Some(x) = path.strip_prefix("/cam/") { (false, x.to_string()) } else if let Some(x) = path.strip_prefix("/aud/") { (true, x.to_string()) } else { return Ok(()) };
    let Some(net) = crate::server::cam_net(&id) else { return Ok(()) };
    let key = net.to_string();
    let (tx, rx): (SyncSender<Buf>, Receiver<Buf>) = sync_channel(if aud { 50 } else { 3 });
    {
        let mut g = CAMS.lock().unwrap();
        let m = g.get_or_insert_with(HashMap::new);
        let mut added = false;
        // its address was changed: the old one ends when its pages let go
        let c = match m.get(&id) { Some(c) if c.key == key => c.clone(), _ => {
            let c = Arc::new(Cam { key, ..Default::default() }); m.insert(id.clone(), c.clone());
            let (c2, id2) = (c.clone(), id.clone());
            (if aud { &c.snds } else { &c.pics }).lock().unwrap().push(tx.clone()); added = true;
            std::thread::spawn(move || {
                let mut free = Instant::now();
                while free.elapsed() < Duration::from_secs(5) {
                    if c2.used() { free = Instant::now(); }
                    c2.say("Connecting…");
                    if net["guest"].is_string() || net["win"].is_string() { waits(&c2, net["guest"].is_string()) } else if net["screen"].is_string() { from_screen(&c2, net["screen"].as_str().unwrap_or("")) } else if net["ndi"].is_string() { from_ndi(&c2, net["ndi"].as_str().unwrap_or("")) } else { from_url(&c2, net["url"].as_str().unwrap_or("")) }
                    if c2.used() { free = Instant::now(); }
                    std::thread::sleep(Duration::from_millis(1500));
                }
                let mut g = CAMS.lock().unwrap();
                if let Some(m) = g.as_mut() { if m.get(&id2).map(|x| Arc::ptr_eq(x, &c2)).unwrap_or(false) && !c2.used() { m.remove(&id2); } }
            });
            c
        } };
        if !added { (if aud { &c.snds } else { &c.pics }).lock().unwrap().push(tx); }
    }
    loop {
        match rx.recv_timeout(Duration::from_secs(10)) {
            Ok(b) => ws.send(Message::Binary(b.to_vec()))?,
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => ws.send(Message::Ping(Vec::new()))?,
            Err(_) => return Ok(()),
        }
    }
}

/// pictures or sound from the control page, passed on to whoever shows them; it is told "1" / "0" when that begins / ends,
/// so it does not make pictures for nobody
fn push(mut ws: tungstenite::WebSocket<TcpStream>, aud: bool, id: &str) -> Result<(), Box<dyn std::error::Error>> {
    ws.get_ref().set_read_timeout(Some(Duration::from_secs(20)))?;
    let mut told = None;
    loop {
        let m = ws.read()?;
        let c = CAMS.lock().unwrap().as_ref().and_then(|g| g.get(id).cloned());
        let on = c.as_ref().map(|c| !(if aud { &c.snds } else { &c.pics }).lock().unwrap().is_empty()).unwrap_or(false);
        if told != Some(on) { told = Some(on); ws.send(Message::Text(if on { "1" } else { "0" }.into()))?; }
        match m {
            Message::Binary(b) if b.len() < 8 << 20 => if let Some(c) = c { if aud { c.snd(b) } else if b.starts_with(&[0xff, 0xd8]) { c.pic(b) } },
            Message::Close(_) => return Ok(()),
            _ => {}
        }
    }
}
fn waits(c: &Arc<Cam>, guest: bool) {
    let mut free = Instant::now();
    loop {
        if c.used() { free = Instant::now(); } else if free.elapsed() > Duration::from_secs(4) { return; }
        if !c.last.lock().unwrap().map(|t| t.elapsed() < Duration::from_secs(3)).unwrap_or(false) { c.say(if guest { "Waiting for the guest to open the link." } else { "Pick the window again (Cameras)." }); }
        std::thread::sleep(Duration::from_millis(500));
    }
}
/// a whole display of this computer, by its name
fn from_screen(c: &Arc<Cam>, name: &str) {
    let Some((x, y, w, h, n)) = crate::server::monitor(name) else { return c.say("That display is not connected now.") };
    let s = |x: &str| x.to_string();
    let a = if cfg!(windows) { vec![s("-f"), s("gdigrab"), s("-framerate"), s("30"), s("-offset_x"), x.to_string(), s("-offset_y"), y.to_string(), s("-video_size"), format!("{}x{}", w, h), s("-i"), s("desktop")] }
        else if cfg!(target_os = "macos") { vec![s("-f"), s("avfoundation"), s("-capture_cursor"), s("1"), s("-framerate"), s("30"), s("-i"), format!("Capture screen {}:none", n)] }
        else { vec![s("-f"), s("x11grab"), s("-framerate"), s("30"), s("-video_size"), format!("{}x{}", w, h), s("-i"), format!("{}+{},{}", std::env::var("DISPLAY").unwrap_or(s(":0")), x, y)] };
    from_ffmpeg(c, &a, false);
}

/// ffmpeg's MJPEG, picture by picture (each ends with FF D9: inside the picture data FF is always followed by 00)
fn read_jpegs(mut r: impl Read, c: &Cam) {
    let mut buf: Vec<u8> = Vec::new(); let mut b = vec![0u8; 64 * 1024]; let mut from = 0;
    loop {
        let n = match r.read(&mut b) { Ok(0) | Err(_) => return, Ok(n) => n };
        buf.extend_from_slice(&b[..n]);
        while let Some(i) = buf[from..].windows(2).position(|w| w == [0xff, 0xd9]) {
            let end = from + i + 2;
            let pic: Vec<u8> = buf.drain(..end).collect(); from = 0;
            if pic.starts_with(&[0xff, 0xd8]) { c.pic(pic); }
        }
        from = buf.len().saturating_sub(1);
        if buf.len() > 32 << 20 { buf.clear(); from = 0; }
    }
}
fn end(mut c: Child) { let _ = c.kill(); let _ = c.wait(); }

fn from_url(c: &Arc<Cam>, url: &str) {
    if !good_url(url) { return c.say("The address must start with rtsp://, srt://, rtmp:// or http://"); }
    let mut a: Vec<String> = ["-analyzeduration", "2000000"].iter().map(|x| x.to_string()).collect();
    if url.starts_with("rtsp") { a.extend(["-rtsp_transport".to_string(), "tcp".to_string()]); }
    a.extend(["-i".to_string(), url.to_string()]);
    from_ffmpeg(c, &a, true);
}
fn from_ffmpeg(c: &Arc<Cam>, input: &[String], net: bool) {
    let Some(ff) = crate::stream::ffmpeg() else { return c.say("ffmpeg is not here.") };
    let mut with_sound = net;
    for _ in 0..2 {
        let Ok(l) = TcpListener::bind(("127.0.0.1", 0)) else { return };
        let mut a: Vec<String> = ["-hide_banner", "-nostdin", "-loglevel", "error", "-fflags", "nobuffer", "-flags", "low_delay"].iter().map(|x| x.to_string()).collect();
        a.extend_from_slice(input);
        a.extend(["-map", "0:v:0", "-an", "-vf", "scale='min(1920,iw)':-2,fps=30", "-c:v", "mjpeg", "-q:v", "4", "-pix_fmt", "yuvj420p", "-f", "mjpeg", "pipe:1"].iter().map(|x| x.to_string()));
        if with_sound { a.extend(["-map", "0:a:0", "-vn", "-ac", "2", "-ar", "48000", "-f", "s16le"].iter().map(|x| x.to_string())); a.push(format!("tcp://127.0.0.1:{}", l.local_addr().map(|x| x.port()).unwrap_or(0))); }
        let Ok(mut ch) = crate::stream::command(&ff).args(&a).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn() else { return c.say("ffmpeg could not start.") };
        let out = ch.stdout.take(); let mut err = ch.stderr.take();
        let ch = Arc::new(Mutex::new(Some(ch)));
        if with_sound {
            let c2 = c.clone(); let _ = l.set_nonblocking(true); let ch2 = ch.clone();
            std::thread::spawn(move || loop {
                if let Ok((mut s, _)) = l.accept() { let _ = s.set_nonblocking(false); let mut b = vec![0u8; 3840]; while s.read_exact(&mut b).is_ok() { c2.snd(b.clone()); } return; }
                if ch2.lock().unwrap().is_none() { return; }
                std::thread::sleep(Duration::from_millis(50));
            });
        }
        // no page shows it any more: ffmpeg is ended
        { let (c2, ch2) = (c.clone(), ch.clone()); std::thread::spawn(move || { let mut free = 0; loop {
            std::thread::sleep(Duration::from_millis(500));
            if ch2.lock().unwrap().is_none() { return; }
            free = if c2.used() { 0 } else { free + 1 };
            // the addresses that hang without an error: no picture for 15 s = connect again
            let stuck = c2.last.lock().unwrap().map(|t| t.elapsed() > Duration::from_secs(15)).unwrap_or(false);
            if free > 8 || stuck { *c2.last.lock().unwrap() = None; if let Some(x) = ch2.lock().unwrap().as_mut() { let _ = x.kill(); } return; }
        } }); }
        let before = c.frames.load(Ordering::Relaxed);
        if let Some(o) = out { read_jpegs(o, c); }
        if let Some(x) = ch.lock().unwrap().take() { end(x); }
        let mut t = String::new(); if let Some(e) = err.as_mut() { let _ = e.take(4000).read_to_string(&mut t); }
        if with_sound && c.frames.load(Ordering::Relaxed) == before && t.contains("matches no streams") { with_sound = false; continue; }   // a camera without sound
        if !net { return c.say(if cfg!(target_os = "macos") { "No picture: allow this app under System Settings, Privacy & Security, Screen Recording, then open the app again." } else { "The display could not be shown." }); }
        // never show the address: it can hold a password
        let l = t.to_lowercase();
        c.say(if l.contains("401") || l.contains("unauthorized") { "The camera wants a user name and password: rtsp://user:password@address" } else if l.contains("refused") { "The camera did not take the connection: check the address and port." } else if l.contains("404") { "The camera is there, but not this address (the part after the port)." } else { "No picture: check the address, and that the camera is on." });
        return;
    }
}

fn from_ndi(c: &Arc<Cam>, source: &str) {
    let mut r = match crate::ndi::In::open(source) { Ok(r) => r, Err(e) => return c.say(&e) };
    let Some(ff) = crate::stream::ffmpeg() else { return c.say("ffmpeg is not here.") };
    // UYVY pictures into ffmpeg (JPEG out); made again when the picture size changes
    let mut enc: Option<(i32, i32, Child)> = None;
    let mut free = Instant::now();
    c.say("Looking for the source on the network…");
    loop {
        if c.used() { free = Instant::now(); } else if free.elapsed() > Duration::from_secs(4) { break; }
        match r.next(500) {
            crate::ndi::Got::Video { w, h, uyvy } => {
                if enc.as_ref().map(|e| (e.0, e.1)) != Some((w, h)) {
                    if let Some(e) = enc.take() { end(e.2); }
                    let size = format!("{}x{}", w, h);
                    let Ok(mut ch) = crate::stream::command(&ff).args(["-hide_banner", "-loglevel", "error", "-fflags", "nobuffer", "-f", "rawvideo", "-pix_fmt", "uyvy422", "-s", &size, "-r", "30", "-i", "pipe:0",
                        "-vf", "scale='min(1920,iw)':-2", "-c:v", "mjpeg", "-q:v", "4", "-pix_fmt", "yuvj420p", "-fps_mode", "passthrough", "-flush_packets", "1", "-f", "mjpeg", "pipe:1"])
                        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn() else { c.say("ffmpeg could not start."); break };
                    if let Some(o) = ch.stdout.take() { let c2 = c.clone(); std::thread::spawn(move || read_jpegs(o, &c2)); }
                    enc = Some((w, h, ch));
                }
                let ok = enc.as_mut().and_then(|e| e.2.stdin.as_mut()).map(|i| i.write_all(&uyvy).is_ok()).unwrap_or(false);
                if !ok { if let Some(e) = enc.take() { end(e.2); } }
            }
            crate::ndi::Got::Audio { rate, pcm } => {
                // the pages play 48 kHz; the few sources at 44.1 kHz are stretched to it
                let out: Vec<u8> = if rate == 48000 { pcm.iter().flat_map(|x| x.to_le_bytes()).collect() } else {
                    let n = pcm.len() / 2; let m = n * 48000 / rate.max(1) as usize;
                    (0..m).flat_map(|i| { let j = (i * n / m.max(1)).min(n - 1); [pcm[j * 2], pcm[j * 2 + 1]] }).flat_map(|x| x.to_le_bytes()).collect()
                };
                c.snd(out);
            }
            crate::ndi::Got::Nothing => {}
        }
    }
    if let Some(e) = enc { end(e.2); }
}
