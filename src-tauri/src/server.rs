// The app's own small web server, on 127.0.0.1 only (other computers cannot reach it; Share in share.rs is separate).
//   /control.html, /output.html, ...   the app's pages (web/)
//   /gfx/...                           the church's graphics (brand/gfx: overlays, fonts, backgrounds, logos)
//   /brand.json                        the church's name and settings
//   /__state      GET / POST           what Preview and the Output show (saved, so a restart comes back the same)
//   /__events                          the same, pushed to the pages whenever it changes (server-sent events)
//   /__displays                        the displays, and where the Output is
//   /__output     POST                 put the Output on a display / full screen / show or hide it
//   /__media                           the operator's pictures and videos (Documents/<app>/Hall Media); /__file/NAME serves one
//   /__list?dir=backgrounds|overlays  the church's graphics by name
//   /__share                              Share on / off, and what to type in the livestream app (share.rs)
//   /__songs, /__song, /__lyrics/search   the app's own songs and online lyric search (songs.rs)
//   /__pres, /__slide/DECK/FILE           presentations as slide pictures (slides.rs)
//   /__bibleshow                       the verse BibleShow shows now (its Data output, Output\data1.xml)
use serde_json::{json, Value};
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::Manager;

pub struct Ctx {
    pub web: PathBuf,
    pub brand: PathBuf,
    pub conf: PathBuf,
    pub media: PathBuf,
    pub pres: PathBuf,
    pub songs: PathBuf,
    pub port: u16,
    pub app: tauri::AppHandle,
}

// (change number, state as JSON); BELL wakes the /__events streams when it changes
static STATE: Mutex<(u64, String)> = Mutex::new((0, String::new()));
static BELL: Condvar = Condvar::new();
// each Program feed's last word, by its picture ("" = the hall's, else a mix): when (ms), and { ok, w, h, audio } or { ok: false, err }
static FEED: Mutex<Vec<(String, u64, Value)>> = Mutex::new(Vec::new());
// commands for the control page (remote.rs): the last ones, numbered; pushed on /__events like the state
static CMDS: Mutex<(u64, Vec<(u64, String)>)> = Mutex::new((0, Vec::new()));
pub fn command(v: &Value) {
    { let mut g = CMDS.lock().unwrap(); g.0 += 1; let n = g.0; let mut v = v.clone(); v["id"] = json!(n); v["at"] = json!(now_ms()); g.1.push((n, v.to_string())); if g.1.len() > 50 { g.1.remove(0); } }
    let _g = STATE.lock().unwrap(); BELL.notify_all();
}
/// a network camera of the Cameras page, by its id: { ndi: name } or { url: address } (netcam.rs)
pub fn cam_net(id: &str) -> Option<Value> {
    let v: Value = serde_json::from_str(&STATE.lock().unwrap().1).ok()?;
    v["settings"]["cams"].as_array()?.iter().find(|c| c["id"].as_str() == Some(id)).map(|c| c["net"].clone()).filter(|n| n.is_object())
}
/// a display of this computer, by its name: x, y, width, height, which one (for capturing it: netcam.rs)
static APP: Mutex<Option<tauri::AppHandle>> = Mutex::new(None);
pub fn monitor(name: &str) -> Option<(i32, i32, u32, u32, usize)> {
    let a = APP.lock().unwrap().clone()?;
    let l = a.available_monitors().ok()?;
    l.iter().enumerate().find(|(_, m)| mon_name(m) == name).map(|(i, m)| (m.position().x, m.position().y, m.size().width / 2 * 2, m.size().height / 2 * 2, i))
}
fn docs(ctx: &Ctx) -> PathBuf { ctx.media.parent().map(|p| p.to_path_buf()).unwrap_or_default() }
fn brand_id(ctx: &Ctx) -> String { fs::read_to_string(ctx.brand.join("brand.json")).ok().and_then(|s| serde_json::from_str::<Value>(s.trim_start_matches('\u{feff}')).ok()).and_then(|v| v["app"].as_str().map(String::from)).unwrap_or_default() }
fn mix_id(s: &str) -> String { s.chars().filter(|c| c.is_ascii_alphanumeric()).take(16).collect() }
fn now_ms() -> u64 { std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) }

const VIDEO: &[&str] = &["mp4", "m4v", "mov", "webm"];
const IMAGE: &[&str] = &["png", "jpg", "jpeg", "webp", "gif", "svg"];
const AUDIO: &[&str] = &["mp3", "m4a", "wav", "ogg", "aac", "flac"];

pub fn start(ctx: Arc<Ctx>) -> std::io::Result<()> {
    *APP.lock().unwrap() = Some(ctx.app.clone());
    if let Ok(s) = fs::read_to_string(ctx.conf.join("state.json")) {
        if let Ok(v) = serde_json::from_str::<Value>(&s) { STATE.lock().unwrap().1 = v.to_string(); }
    }
    let l = TcpListener::bind(("127.0.0.1", ctx.port))?;
    thread::spawn(move || {
        for s in l.incoming().flatten() {
            let c = ctx.clone();
            thread::spawn(move || { let _ = handle(s, &c); });
        }
    });
    Ok(())
}

// ------------------------------------------------------------------ request / response
struct Req { method: String, path: String, query: String, headers: Vec<(String, String)>, len: u64 }
impl Req {
    fn header(&self, n: &str) -> Option<&str> { self.headers.iter().find(|(k, _)| k == n).map(|(_, v)| v.as_str()) }
    fn q(&self, name: &str) -> String {
        for part in self.query.split('&') {
            let mut it = part.splitn(2, '=');
            if it.next() == Some(name) { return decode(&it.next().unwrap_or("").replace('+', " ")); }
        }
        String::new()
    }
}
fn decode(s: &str) -> String { percent_encoding::percent_decode_str(s).decode_utf8_lossy().to_string() }

struct Out { s: TcpStream }
impl Out {
    fn send(&mut self, status: u16, ctype: &str, extra: &[(&str, String)], body: &[u8]) -> std::io::Result<()> {
        let reason = match status { 200 => "OK", 206 => "Partial Content", 302 => "Found", 400 => "Bad Request", 403 => "Forbidden", 404 => "Not Found", 413 => "Payload Too Large", 416 => "Range Not Satisfiable", _ => "Error" };
        let mut h = format!("HTTP/1.1 {} {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n", status, reason, ctype, body.len());
        for (k, v) in extra { h.push_str(&format!("{}: {}\r\n", k, v)); }
        h.push_str("\r\n");
        self.s.write_all(h.as_bytes())?;
        self.s.write_all(body)?;
        self.s.flush()
    }
    fn json(&mut self, v: &Value) -> std::io::Result<()> { self.send(200, "application/json; charset=utf-8", &[("Cache-Control", "no-store".into())], v.to_string().as_bytes()) }
    fn status(&mut self, code: u16) -> std::io::Result<()> { self.send(code, "text/plain; charset=utf-8", &[], b"") }
}

fn read_req(r: &mut BufReader<TcpStream>) -> Option<Req> {
    let mut line = String::new();
    if r.read_line(&mut line).ok()? == 0 { return None; }
    let mut p = line.split_whitespace();
    let method = p.next()?.to_string();
    let target = p.next()?.to_string();
    let mut headers = Vec::new();
    loop {
        let mut l = String::new();
        if r.read_line(&mut l).ok()? == 0 { break; }
        let l = l.trim_end();
        if l.is_empty() { break; }
        if let Some((k, v)) = l.split_once(':') { headers.push((k.trim().to_ascii_lowercase(), v.trim().to_string())); }
        if headers.len() > 100 { return None; }
    }
    let (raw, query) = match target.split_once('?') { Some((a, b)) => (a.to_string(), b.to_string()), None => (target.clone(), String::new()) };
    let len = headers.iter().find(|(k, _)| k == "content-length").and_then(|(_, v)| v.parse().ok()).unwrap_or(0);
    Some(Req { method, path: decode(&raw), query, headers, len })
}

/// WebView2 (Windows): the cameras on the Cameras page open without a question popping up on the hall screen. Sound may
/// play and be measured without a click first (the Audio meters, videos with sound). Record › Program records the window
/// called "... - Output" (the hall screen) without asking which window, where WebView2 allows it. Every window of
/// the app must be made with the same arguments (they share one WebView2), and these keep Tauri's own defaults.
const CAP_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";
pub const WV_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion --use-fake-ui-for-media-stream --autoplay-policy=no-user-gesture-required --auto-select-desktop-capture-source=Output";
// the Program feed: its own WebView2 (its own folder, so its own switches): itself shared without asking (its own tab,
// picked by its title "Output": the fake media UI alone could pick the whole screen; output.js refuses anything but
// its tab), never slowed down off screen; the Audio inputs (Audio › Master) open without a question and are listed by
// name (the fake media UI; --auto-accept-camera-and-microphone-capture opens only the default input, with no names)
pub const FEED_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion --auto-accept-this-tab-capture --use-fake-ui-for-media-stream --auto-select-tab-capture-source-by-title=Output --autoplay-policy=no-user-gesture-required --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --disable-background-timer-throttling";

/// the Program feed (Windows): output.html as the main hall screen sees it, in a window off screen at the Program size
/// (Settings › Program output). It records itself and sends the pieces to ffmpeg (stream.rs feed_jobs). Opened again at
/// a new size, it is only resized.
/// Each picture (the hall's, Live, another mix) has its own feed window, in its own WebView2 folder: so each records only itself.
fn feed_open(ctx: &Ctx, mix: &str, w: u32, h: u32) -> Value {
    if !cfg!(windows) { return json!({ "error": "unsupported" }); }
    let (w, h) = (w.clamp(640, 3840) / 2 * 2, h.clamp(360, 2160) / 2 * 2);
    let label = format!("feed{}", mix);
    if let Some(win) = ctx.app.get_webview_window(&label) {
        let _ = win.set_size(tauri::PhysicalSize::new(w, h));
        return json!({ "ok": true, "w": w, "h": h });
    }
    let name = ctx.app.get_webview_window("control").and_then(|c| c.title().ok()).unwrap_or_default();
    let u = format!("http://127.0.0.1:{}/output.html?feed=1&screen=1&mix={}", ctx.port, mix);
    let Ok(url) = u.parse::<tauri::Url>() else { return json!({ "error": "bad address" }) };
    let b = tauri::WebviewWindowBuilder::new(&ctx.app, label.as_str(), tauri::WebviewUrl::External(url))
        .title(format!("{} - Program feed", name)).decorations(false).skip_taskbar(true).focused(false).resizable(false)
        .position(-12000.0, -12000.0).inner_size(w as f64, h as f64)
        .data_directory(ctx.conf.join(format!("feed-webview{}", mix))).additional_browser_args(FEED_ARGS);
    match b.build() {
        Ok(win) => {
            let _ = win.set_size(tauri::PhysicalSize::new(w, h));
            let _ = win.set_position(tauri::PhysicalPosition::new(-12000, -12000));
            json!({ "ok": true, "w": w, "h": h })
        }
        Err(e) => json!({ "error": format!("The Program feed could not open: {}", e) }),
    }
}

fn body_json(r: &mut BufReader<TcpStream>, req: &Req, max: u64) -> Option<Value> {
    if req.len > max { return None; }
    let mut buf = vec![0u8; req.len as usize];
    r.read_exact(&mut buf).ok()?;
    serde_json::from_slice(&buf).ok()
}

fn handle(s: TcpStream, ctx: &Ctx) -> std::io::Result<()> {
    s.set_read_timeout(Some(Duration::from_secs(30)))?;
    let mut r = BufReader::new(s.try_clone()?);
    let mut o = Out { s };
    let req = match read_req(&mut r) { Some(q) => q, None => return Ok(()) };
    if route(&req, &mut r, &mut o, ctx).is_err() { let _ = o.status(500); }
    let _ = o.s.shutdown(Shutdown::Both);
    Ok(())
}

fn route(req: &Req, r: &mut BufReader<TcpStream>, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    let post = req.method == "POST";
    // changes come only from the app's own pages (a web page in a browser on this computer cannot send this header)
    if post && req.header("x-app") != Some("1") { return o.status(403); }
    match req.path.as_str() {
        "/" => o.send(302, "text/plain", &[("Location", "/control.html".into())], b""),
        "/__state" if post => {
            let v = match body_json(r, req, 8 << 20) { Some(v) => v, None => return o.status(400) };
            let s = v.to_string();
            { let mut g = STATE.lock().unwrap(); g.0 += 1; g.1 = s.clone(); }
            BELL.notify_all();
            let _ = fs::write(ctx.conf.join("state.json"), s);
            o.json(&json!({ "ok": true }))
        }
        "/__state" => { let m = message(); o.send(200, "application/json; charset=utf-8", &[("Cache-Control", "no-store".into())], m.as_bytes()) }
        "/__events" => events(o),
        "/__displays" => { let v = displays(ctx); o.json(&v) }
        "/__output" if post => {
            let v = match body_json(r, req, 65536) { Some(v) => v, None => return o.status(400) };
            let mut c = out_cfg(ctx);
            if let (Some(c), Some(v)) = (c.as_object_mut(), v.as_object()) { for (k, x) in v { c.insert(k.clone(), x.clone()); } }
            let _ = fs::write(ctx.conf.join("output.json"), c.to_string());
            place_output(ctx);
            o.json(&json!({ "ok": true, "output": c }))
        }
        // the church's backgrounds and graphics (for the Backgrounds tab)
        "/__list" => {
            let dir = req.q("dir");
            if dir != "backgrounds" && dir != "overlays" { return o.status(404); }
            let mut names: Vec<String> = fs::read_dir(ctx.brand.join("gfx").join(&dir)).map(|rd| rd.flatten().filter(|e| e.path().is_file()).map(|e| e.file_name().to_string_lossy().to_string()).collect()).unwrap_or_default();
            names.sort();
            o.json(&json!({ "items": names }))
        }
        // songs (songs.rs): the app's own lyrics library and online search
        "/__songs" => { let v = crate::songs::list(&ctx.songs, &ctx.conf); o.json(&v) }
        "/__libs" => { let v = crate::songs::libs_info(&ctx.conf); o.json(&v) }
        "/__libs/add" if post => { let v = crate::songs::lib_add(&ctx.conf); o.json(&v) }
        "/__libs/remove" if post => { let v = crate::songs::lib_remove(&ctx.conf, &req.q("path")); o.json(&v) }
        "/__song" if post => {
            let v = match body_json(r, req, 4 << 20) { Some(v) => v, None => return o.status(400) };
            let res = crate::songs::save(&ctx.songs, &ctx.conf, v["name"].as_str().unwrap_or(""), v["old"].as_str().unwrap_or(""), v["text"].as_str().unwrap_or(""));
            o.json(&res)
        }
        "/__song" => match crate::songs::read(&ctx.songs, &ctx.conf, &req.q("name")) {
            Some(t) => o.send(200, "text/plain; charset=utf-8", &[("Cache-Control", "no-store".into())], t.as_bytes()),
            None => o.status(404),
        },
        "/__song/delete" if post => { let v = crate::songs::delete(&ctx.songs, &ctx.conf, &req.q("name")); o.json(&v) }
        "/__songs/import" if post => { let v = crate::songs::import(&ctx.songs); o.json(&v) }
        "/__songs/open" if post => { open_folder(&ctx.songs); o.json(&json!({ "ok": true })) }
        "/__lyrics/search" => { let v = crate::songs::search(&req.q("q")); o.json(&v) }
        "/__lyrics/google" if post => { let v = crate::songs::google(&req.q("q")); o.json(&v) }
        "/__lyrics/get" => { let v = crate::songs::fetch(&req.q("artist"), &req.q("title")); o.json(&v) }
        // presentations (slides.rs): list, import (asks for a file or a folder of pictures), delete, open the folder
        "/__pres" => { let v = crate::slides::list(&ctx.pres); o.json(&v) }
        "/__pres/import" if post => { let v = crate::slides::import(&ctx.pres, &ctx.conf, req.q("kind") == "folder"); o.json(&v) }
        "/__pres/delete" if post => { let v = crate::slides::delete(&ctx.pres, &req.q("name")); o.json(&v) }
        "/__pres/open" if post => { open_folder(&ctx.pres); o.json(&json!({ "ok": true })) }
        p if p.starts_with("/__slide/") => static_file(req, o, &ctx.pres, &p[9..]),
        // Share: the read-only words feed for the livestream app on another computer (share.rs)
        // Cameras âº Multiview: every camera in a window of its own, to drag onto any monitor
        "/__multiview" if post => {
            if let Some(w) = ctx.app.get_webview_window("multiview") { let _ = w.show(); let _ = w.unminimize(); let _ = w.set_focus(); return o.json(&json!({ "ok": true })); }
            let u = format!("http://127.0.0.1:{}/multiview.html", ctx.port);
            let ok = match u.parse() {
                Ok(u) => tauri::WebviewWindowBuilder::new(&ctx.app, "multiview", tauri::WebviewUrl::External(u)).title("Multiview").inner_size(1280.0, 760.0).additional_browser_args(WV_ARGS).build().is_ok(),
                Err(_) => false,
            };
            o.json(&json!({ "ok": ok }))
        }
        // a window of this computer as a camera: a small window that asks which one (capture.html). Its own browser folder:
        // the other windows take the Output by themselves when something asks for a window
        "/__capture" if post => {
            let id = mix_id(&req.q("id")); if cam_net(&id).map(|n| n["win"].is_string()) != Some(true) { return o.json(&json!({ "error": "not a window camera" })); }
            let label = format!("cap-{}", id);
            if let Some(w) = ctx.app.get_webview_window(&label) { let _ = w.show(); let _ = w.unminimize(); let _ = w.set_focus(); return o.json(&json!({ "ok": true })); }
            let name = percent_encoding::utf8_percent_encode(&req.q("name"), percent_encoding::NON_ALPHANUMERIC).to_string();
            let ok = match format!("http://127.0.0.1:{}/capture.html?id={}&name={}", ctx.port, id, name).parse() {
                Ok(u) => tauri::WebviewWindowBuilder::new(&ctx.app, label.as_str(), tauri::WebviewUrl::External(u)).title("Window to camera").inner_size(460.0, 430.0)
                    .data_directory(ctx.conf.join("capture-webview")).additional_browser_args(CAP_ARGS).build().is_ok(),
                Err(_) => false,
            };
            o.json(&json!({ "ok": ok }))
        }
        // PTZ cameras: one command at a time, sent from this computer to a camera on the local network (ptz.rs)
        "/__ptz" if post => {
            let b = body_json(r, req, 4096).map(|v| v.to_string()).unwrap_or_default();
            match crate::ptz::send(&b) { Ok(()) => o.json(&json!({ "ok": true })), Err(e) => o.json(&json!({ "error": e })) }
        }
        "/__share" if post => { crate::share::set(&ctx.conf, req.q("on") == "1"); let v = crate::share::info(&ctx.conf, ctx.port); o.json(&v) }
        "/__share" => { let v = crate::share::info(&ctx.conf, ctx.port); o.json(&v) }
        "/__netscreen" => { let v = json!({ "port": ctx.port + 10, "addresses": crate::share::addresses() }); o.json(&v) }
        "/__cast" if post => { open_cast(); o.json(&json!({ "ok": true })) }
        // Record: a recording is saved a piece at a time into Hall Media › Recordings
        "/__rec/start" if post => { let v = rec_start(&ctx.media, &req.q("name"), &req.q("ext")); o.json(&v) }
        "/__rec/add" if post => { let v = rec_add(&ctx.media, &req.q("f"), r, req.len); o.json(&v) }
        "/__rec/list" => { let v = rec_list(&ctx.media); o.json(&v) }
        // Stream (stream.rs): live to YouTube, Facebook or any RTMP address through ffmpeg; the keys stay on this computer
        "/__stream/check" => { let v = crate::stream::check(); o.json(&v) }
        "/__stream/keys" => { let v = crate::stream::key_info(&ctx.conf); o.json(&v) }
        "/__stream/key" if post => { let v = match body_json(r, req, 8192) { Some(b) => crate::stream::key_set(&ctx.conf, &b), None => json!({ "error": "bad request" }) }; o.json(&v) }
        "/__stream/start" if post => { let v = match body_json(r, req, 65536) { Some(b) => crate::stream::start(&ctx.conf, &ctx.media, &b), None => json!({ "error": "bad request" }) }; o.json(&v) }
        "/__stream/add" if post => { let v = crate::stream::add(req.q("sid").parse().unwrap_or(0), r, req.len); o.json(&v) }
        "/__stream/stop" if post => { let k = req.q("kind"); if req.q("soft") == "1" { crate::stream::release(&k); } else { crate::stream::stop(&k); } o.json(&json!({ "ok": true })) }
        "/__stream/status" => { let v = crate::stream::status(&req.q("kind")); o.json(&v) }
        "/__stream/encoders" => { let v = crate::stream::encoder_info(req.q("again") == "1"); o.json(&v) }
        "/__replay/save" if post => { let v = crate::stream::replay_save(&ctx.conf, &ctx.media, req.q("s").parse().unwrap_or(15), &req.q("name")); o.json(&v) }
        "/__clip" if post => {
            let v = match body_json(r, req, 8192) { Some(b) => match media_name(b["src"].as_str().unwrap_or("")) { Some(n) => crate::stream::clip(&ctx.media, &ctx.media.join(n), &b), None => json!({ "error": "not found" }) }, None => json!({ "error": "bad request" }) };
            o.json(&v)
        }
        // NDI (ndi.rs) and network cameras (netcam.rs)
        "/__ndi" => { let v = crate::ndi::sources(); o.json(&v) }
        "/__netcams" => { let v = crate::netcam::status(); o.json(&v) }
        // the remote control (remote.rs)
        "/__remote" if post => { crate::remote::set(&ctx.conf, req.q("on") == "1", req.q("new") == "1"); let v = crate::remote::info(&ctx.conf, ctx.port); o.json(&v) }
        "/__remote" => { let v = crate::remote::info(&ctx.conf, ctx.port); o.json(&v) }
        "/__remote/summary" if post => { if let Some(b) = body_json(r, req, 262144) { crate::remote::summary(&b); } o.json(&json!({ "ok": true })) }
        // a mix in a window of its own (Outputs › Open in a window)
        "/__mixwin" if post => {
            let m = mix_id(&req.q("mix")); let label = format!("mix{}", m);
            if let Some(w) = ctx.app.get_webview_window(&label) { let _ = w.show(); let _ = w.unminimize(); let _ = w.set_focus(); return o.json(&json!({ "ok": true })); }
            let ok = match format!("http://127.0.0.1:{}/output.html?screen=1&mix={}&quiet=1", ctx.port, m).parse() {
                Ok(u) => tauri::WebviewWindowBuilder::new(&ctx.app, label.as_str(), tauri::WebviewUrl::External(u)).title(format!("{} - Output", req.q("name").chars().filter(|c| !c.is_control()).take(40).collect::<String>())).inner_size(1280.0, 720.0).additional_browser_args(WV_ARGS).build().is_ok(),
                Err(_) => false,
            };
            o.json(&json!({ "ok": ok }))
        }
        "/__stream/devices" => { let v = json!({ "devices": crate::stream::devices() }); o.json(&v) }
        // the Program feed (Windows): a window of its own, off screen at the Program size, that records itself
        "/__feed/open" if post => { let v = feed_open(ctx, &mix_id(&req.q("mix")), req.q("w").parse().unwrap_or(1920), req.q("h").parse().unwrap_or(1080)); o.json(&v) }
        "/__feed/close" if post => { let m = mix_id(&req.q("mix")); if let Some(w) = ctx.app.get_webview_window(&format!("feed{}", m)) { let _ = w.close(); } FEED.lock().unwrap().retain(|x| x.0 != m); o.json(&json!({ "ok": true })) }
        "/__feed/status" if post => { let b = body_json(r, req, 32768).unwrap_or(json!(null)); { let m = mix_id(&req.q("mix")); let mut g = FEED.lock().unwrap(); g.retain(|x| x.0 != m); g.push((m, now_ms(), b)); } o.json(&json!({ "ok": true })) }
        "/__feed/status" => { let m = mix_id(&req.q("mix")); let (t, v) = FEED.lock().unwrap().iter().find(|x| x.0 == m).map(|x| (x.1, x.2.clone())).unwrap_or((0, json!(null))); let open = ctx.app.get_webview_window(&format!("feed{}", m)).is_some(); o.json(&json!({ "open": open, "age": if t == 0 { u64::MAX } else { now_ms().saturating_sub(t) }, "feed": v })) }
        "/__feed/jobs" => { let v = crate::stream::feed_jobs(&mix_id(&req.q("mix"))); o.json(&v) }
        "/__feed/pause" if post => { let v = crate::stream::pause(req.q("sid").parse().unwrap_or(0), req.q("on") == "1"); o.json(&v) }
        "/__media" => { let v = media_list(&ctx.media); o.json(&v) }
        "/__media/open" if post => { let s = req.q("sub"); open_folder(&if MEDIA_DIRS.contains(&s.as_str()) { ctx.media.join(&s) } else { ctx.media.clone() }); o.json(&json!({ "ok": true })) }
        "/__media/add" if post => { let v = media_add(&ctx.media, &req.q("to")); o.json(&v) }
        "/__media/put" if post => { let v = media_put(&ctx.media, &req.q("to"), &req.q("name"), r, req.len); o.json(&v) }
        "/__media/delete" if post => { let v = media_delete(&ctx.media, &req.q("name")); o.json(&v) }
        "/__media/level" if post => { let v = media_level(&ctx.media, &req.q("name")); o.json(&v) }
        // plug-ins (plugins.rs)
        "/__plugins" => { let v = crate::plugins::list(&ctx.web, &docs(ctx)); o.json(&v) }
        "/__plugins/install" if post => {
            if req.len == 0 || req.len > 200 << 20 { return o.json(&json!({ "error": "The file is too big for a plug-in." })); }
            let mut b = vec![0u8; req.len as usize]; r.read_exact(&mut b)?;
            let v = crate::plugins::install(&docs(ctx), std::io::Cursor::new(b), req.q("look") == "1"); o.json(&v)
        }
        "/__plugins/remove" if post => { let v = crate::plugins::remove(&docs(ctx), &req.q("id")); o.json(&v) }
        "/__plugins/open" if post => { open_folder(&crate::plugins::dir(&docs(ctx))); o.json(&json!({ "ok": true })) }
        p if p.starts_with("/__plugin/") => match crate::plugins::file(&ctx.web, &docs(ctx), &p[10..]) {
            Some(f) => { let b = fs::read(&f)?; o.send(200, ctype(&f), &[("Cache-Control", "no-cache".into()), ("Content-Security-Policy", crate::plugins::CSP.into()), ("Access-Control-Allow-Origin", "*".into()), ("X-Content-Type-Options", "nosniff".into())], &b) }
            None => o.status(404),
        },
        // backup (backup.rs)
        "/__backup" if post => { let v = match body_json(r, req, 8192) { Some(b) => crate::backup::make(&ctx.conf, &docs(ctx), &brand_id(ctx), &b), None => json!({ "error": "bad request" }) }; o.json(&v) }
        "/__backup" => { let mut v = crate::backup::list(&docs(ctx)); v["job"] = crate::backup::job(); v["brand"] = json!(brand_id(ctx)); o.json(&v) }
        "/__backup/upload" if post => { let v = crate::backup::upload(&docs(ctx), &req.q("name"), r, req.len); o.json(&v) }
        "/__backup/size" => { let v = crate::backup::size(&ctx.conf, &docs(ctx)); o.json(&v) }
        "/__backup/look" => { let v = crate::backup::look(&docs(ctx), &req.q("name")); o.json(&v) }
        "/__backup/delete" if post => { let v = crate::backup::delete(&docs(ctx), &req.q("name")); o.json(&v) }
        "/__backup/open" if post => { open_folder(&crate::backup::dir(&docs(ctx))); o.json(&json!({ "ok": true })) }
        "/__backup/restore" if post => {
            let v = crate::backup::restore(&ctx.conf, &docs(ctx), &brand_id(ctx), &req.q("name"), |s| { { let mut g = STATE.lock().unwrap(); g.0 += 1; g.1 = s; } BELL.notify_all(); });
            o.json(&v)
        }
        "/__vcam" => { let v = json!({ "installed": crate::vcam::installed(), "windows": cfg!(windows) }); o.json(&v) }
        "/__bibleshow" => bibleshow(req, o),
        p if p.starts_with("/__file/") => match media_name(&p[8..]) { Some(n) => stream_file(req, o, &ctx.media.join(n)), None => o.status(404) },
        p if p.starts_with("/gfx/") => static_file(req, o, &ctx.brand.join("gfx"), &p[5..]),
        "/brand.json" => static_file(req, o, &ctx.brand, "brand.json"),
        p => static_file(req, o, &ctx.web, p),
    }
}

// ------------------------------------------------------------------ state, pushed to the pages
fn message() -> String {
    let g = STATE.lock().unwrap();
    format!("{{\"rev\":{},\"state\":{}}}", g.0, if g.1.is_empty() { "null" } else { g.1.as_str() })
}
fn events(o: &mut Out) -> std::io::Result<()> {
    o.s.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n")?;
    let mut seen = u64::MAX;
    let mut cmd = CMDS.lock().unwrap().0;
    loop {
        // commands from the remote control, before the wait
        let cs: Vec<(u64, String)> = CMDS.lock().unwrap().1.iter().filter(|x| x.0 > cmd).cloned().collect();
        for (n, c) in cs { cmd = n; o.s.write_all(format!("event: cmd\ndata: {}\n\n", c).as_bytes())?; o.s.flush()?; }
        let rev = {
            let g = STATE.lock().unwrap();
            let g = if g.0 == seen && CMDS.lock().unwrap().0 == cmd { BELL.wait_timeout(g, Duration::from_secs(15)).unwrap().0 } else { g };
            g.0
        };
        let line = if rev != seen { seen = rev; format!("data: {}\n\n", message()) } else { ": still here\n\n".to_string() };
        o.s.write_all(line.as_bytes())?;
        o.s.flush()?;
    }
}

// ------------------------------------------------------------------ displays and the Output window
fn out_cfg(ctx: &Ctx) -> Value {
    fs::read_to_string(ctx.conf.join("output.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).filter(|v: &Value| v.is_object()).unwrap_or(json!({}))
}
fn mon_name(m: &tauri::Monitor) -> String { m.name().cloned().unwrap_or_default() }

fn displays(ctx: &Ctx) -> Value {
    let primary = ctx.app.primary_monitor().ok().flatten().map(|m| mon_name(&m));
    let list: Vec<Value> = ctx.app.available_monitors().unwrap_or_default().iter().map(|m| {
        let (p, s) = (m.position(), m.size());
        json!({ "name": mon_name(m), "x": p.x, "y": p.y, "w": s.width, "h": s.height, "scale": m.scale_factor(), "main": primary.as_deref() == Some(mon_name(m).as_str()) })
    }).collect();
    let visible = ctx.app.get_webview_window("output").and_then(|w| w.is_visible().ok()).unwrap_or(false);
    json!({ "displays": list, "output": out_cfg(ctx), "visible": visible, "os": if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "mac" } else { "other" } })
}

/// extra hall screens (Screens tab): output.json screens = [{ id, display, label, on }]. Each one that is on and plugged
/// in gets its own Output window covering that display (output.html?screen=<id>); the others are closed.
fn place_extras(ctx: &Ctx) {
    let c = out_cfg(ctx);
    let mons = ctx.app.available_monitors().unwrap_or_default();
    let all_off = c["show"].as_bool() == Some(false);
    let mut keep: Vec<String> = Vec::new();
    for sc in c["screens"].as_array().cloned().unwrap_or_default() {
        let id: String = sc["id"].as_str().unwrap_or("").chars().filter(|ch| ch.is_ascii_alphanumeric()).collect();
        if id.is_empty() || id == "1" || sc["on"].as_bool() != Some(true) || all_off { continue; }
        let want = sc["display"].as_str().unwrap_or("");
        let Some(m) = mons.iter().find(|m| !want.is_empty() && mon_name(m) == want) else { continue };
        // what this screen shows: the hall (""), Live or another mix (Outputs)
        let mix = mix_id(sc["mix"].as_str().unwrap_or(""));
        let label = if mix.is_empty() { format!("out-{}", id) } else { format!("out-{}-{}", id, mix) };
        keep.push(label.clone());
        let w = match ctx.app.get_webview_window(&label) {
            Some(w) => w,
            None => {
                // "stage" = the stage screen (stage.html) instead of a picture
                let url = if mix == "stage" { format!("http://127.0.0.1:{}/stage.html?screen={}", ctx.port, id) } else { format!("http://127.0.0.1:{}/output.html?screen={}&mix={}", ctx.port, id, mix) };
                let Ok(u) = url.parse() else { continue };
                let title = format!("Screen: {}", sc["label"].as_str().unwrap_or(id.as_str()));
                match tauri::WebviewWindowBuilder::new(&ctx.app, label.as_str(), tauri::WebviewUrl::External(u)).title(title).decorations(false).visible(false).additional_browser_args(WV_ARGS).build() {
                    Ok(w) => w,
                    Err(_) => continue,
                }
            }
        };
        let (p, s) = (*m.position(), *m.size());
        let _ = w.set_fullscreen(false);
        let _ = w.set_position(tauri::PhysicalPosition::new(p.x, p.y));
        let _ = w.set_size(tauri::PhysicalSize::new(s.width, s.height));
        let _ = w.set_position(tauri::PhysicalPosition::new(p.x, p.y));
        if cfg!(target_os = "macos") { let _ = w.set_fullscreen(true); }
        let _ = w.show();
    }
    for (label, w) in ctx.app.webview_windows() {
        if label.starts_with("out-") && !keep.contains(&label) { let _ = w.destroy(); }
    }
}

/// Output settings (output.json): display = name of the display, full = cover it (default: yes when there is a second
/// display), show = false hides the Output. Without a chosen display it goes on the first display that is not the main one.
pub fn place_output(ctx: &Ctx) {
    place_extras(ctx);
    let Some(w) = ctx.app.get_webview_window("output") else { return };
    let c = out_cfg(ctx);
    if c["show"].as_bool() == Some(false) { let _ = w.hide(); return; }
    let mons = ctx.app.available_monitors().unwrap_or_default();
    let primary = ctx.app.primary_monitor().ok().flatten().map(|m| mon_name(&m));
    let want = c["display"].as_str().unwrap_or("");
    let m = mons.iter().find(|m| !want.is_empty() && mon_name(m) == want)
        .or_else(|| mons.iter().find(|m| Some(mon_name(m)) != primary))
        .or_else(|| mons.first());
    let Some(m) = m else { let _ = w.show(); return };
    let full = c["full"].as_bool().unwrap_or(mons.len() > 1);
    let (p, s) = (*m.position(), *m.size());
    let _ = w.set_fullscreen(false);
    if full {
        let _ = w.set_position(tauri::PhysicalPosition::new(p.x, p.y));
        let _ = w.set_size(tauri::PhysicalSize::new(s.width, s.height));
        let _ = w.set_position(tauri::PhysicalPosition::new(p.x, p.y));   // again: moving to a display with other scaling can shift it
        if cfg!(target_os = "macos") { let _ = w.set_fullscreen(true); }   // Mac: hides the menu bar on that display
    } else {
        let _ = w.set_size(tauri::PhysicalSize::new(s.width / 2, s.height / 2));
        let _ = w.set_position(tauri::PhysicalPosition::new(p.x + (s.width / 4) as i32, p.y + (s.height / 4) as i32));
    }
    let _ = w.show();
}

pub fn watch_displays(ctx: Arc<Ctx>) {
    thread::sleep(Duration::from_millis(600));
    place_output(&ctx);
    // the displays as one line: changes when one is plugged in, taken away, moved or set to another size
    fn sig(ctx: &Ctx) -> String {
        ctx.app.available_monitors().unwrap_or_default().iter()
            .map(|m| format!("{}@{},{} {}x{};", mon_name(m), m.position().x, m.position().y, m.size().width, m.size().height)).collect()
    }
    let mut last = sig(&ctx);
    loop {
        thread::sleep(Duration::from_secs(3));
        let now = sig(&ctx);
        if now != last { thread::sleep(Duration::from_secs(1)); place_output(&ctx); last = sig(&ctx); }
    }
}

// ------------------------------------------------------------------ files
fn ext_of(p: &Path) -> String { p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default() }
fn one_name(s: &str) -> Option<String> {
    let n = s.trim();
    if n.is_empty() || n.contains('/') || n.contains('\\') || n.contains(':') || n.starts_with('.') { None } else { Some(n.to_string()) }
}
fn ctype(p: &Path) -> &'static str {
    match ext_of(p).as_str() {
        "html" | "htm" => "text/html; charset=utf-8", "js" => "application/javascript; charset=utf-8", "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8", "svg" => "image/svg+xml", "png" => "image/png", "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp", "gif" => "image/gif", "ttf" => "font/ttf", "otf" => "font/otf", "woff" => "font/woff", "woff2" => "font/woff2",
        "mp4" | "m4v" => "video/mp4", "mov" => "video/quicktime", "webm" => "video/webm",
        "mp3" => "audio/mpeg", "m4a" => "audio/mp4", "aac" => "audio/aac", "flac" => "audio/flac", "wav" => "audio/wav", "ogg" => "audio/ogg", "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}
fn static_file(req: &Req, o: &mut Out, root: &Path, rel: &str) -> std::io::Result<()> {
    let mut p = root.to_path_buf();
    for seg in rel.split('/').filter(|s| !s.is_empty()) {
        if seg == ".." || seg.contains('\\') || seg.contains(':') { return o.status(404); }
        p.push(seg);
    }
    if !p.is_file() { return o.status(404); }
    if VIDEO.contains(&ext_of(&p).as_str()) { return stream_file(req, o, &p); }
    let bytes = fs::read(&p)?;
    o.send(200, ctype(&p), &[("Cache-Control", "no-cache".into())], &bytes)
}
/// videos and big files in parts (the video player asks for byte ranges)
fn stream_file(req: &Req, o: &mut Out, fp: &Path) -> std::io::Result<()> {
    if !fp.is_file() { return o.status(404); }
    let mut f = fs::File::open(fp)?;
    let len = f.metadata()?.len();
    if len == 0 { return o.status(404); }
    let (mut start, mut end, mut partial) = (0u64, len - 1, false);
    if let Some(rg) = req.header("range").and_then(|v| v.strip_prefix("bytes=")) {
        let (a, b) = rg.split_once('-').unwrap_or((rg, ""));
        if !a.is_empty() { start = a.parse().unwrap_or(0); if !b.is_empty() { end = b.parse().unwrap_or(len - 1); } }
        else if !b.is_empty() { start = len.saturating_sub(b.parse().unwrap_or(0)); }
        partial = true;
    }
    end = end.min(start + 8 * 1048576 - 1).min(len - 1);
    if !partial && end < len - 1 { partial = true; }
    if start > end { return o.status(416); }
    let count = end - start + 1;
    let mut h = format!("HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nCache-Control: no-cache\r\nConnection: close\r\n",
        if partial { "206 Partial Content" } else { "200 OK" }, ctype(fp), count);
    // a vector picture can hold scripts: opened by itself it may not run any (inside a page, as a picture, it never can)
    if ext_of(fp) == "svg" { h.push_str("Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:\r\nX-Content-Type-Options: nosniff\r\n"); }
    if partial { h.push_str(&format!("Content-Range: bytes {}-{}/{}\r\n", start, end, len)); }
    h.push_str("\r\n");
    o.s.write_all(h.as_bytes())?;
    use std::io::Seek;
    f.seek(std::io::SeekFrom::Start(start))?;
    std::io::copy(&mut f.take(count), &mut o.s)?;
    Ok(())
}
/// Hall Media's own folders; files straight in Hall Media still work (older installs)
pub const MEDIA_DIRS: &[&str] = &["Backgrounds", "Logos", "Photos", "Music", "Videos", "Stingers", "Recordings"];
fn media_kind(p: &Path) -> Option<&'static str> {
    let e = ext_of(p);
    if VIDEO.contains(&e.as_str()) { Some("video") } else if IMAGE.contains(&e.as_str()) { Some("image") } else if AUDIO.contains(&e.as_str()) { Some("audio") } else { None }
}
/// a Hall Media file by its name: "name.png" or "Videos/name.mp4" (only Hall Media's own folders)
fn media_name(s: &str) -> Option<String> {
    match s.trim().split_once('/') {
        Some((d, n)) => if MEDIA_DIRS.contains(&d) { one_name(n).map(|n| format!("{}/{}", d, n)) } else { None },
        None => one_name(s),
    }
}
fn media_list(dir: &Path) -> Value {
    let mut items: Vec<Value> = Vec::new();
    for sub in std::iter::once("").chain(MEDIA_DIRS.iter().copied()) {
        let d = if sub.is_empty() { dir.to_path_buf() } else { dir.join(sub) };
        let Ok(rd) = fs::read_dir(&d) else { continue };
        let mut files: Vec<PathBuf> = rd.flatten().map(|e| e.path()).filter(|p| p.is_file()).collect();
        files.sort_by_key(|p| p.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default());
        for p in files {
            let Some(kind) = media_kind(&p) else { continue };
            let file = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            if file.starts_with('.') { continue; }
            let name = if sub.is_empty() { file.clone() } else { format!("{}/{}", sub, file) };
            items.push(json!({ "name": name, "file": file, "folder": sub, "kind": kind }));
        }
    }
    json!({ "folder": dir.to_string_lossy(), "items": items })
}
/// Delete (Media, Videos, Music): the file is moved into Hall Media › Deleted (not shown in the app), so it can be got
/// back from there; only Hall Media's own files.
fn media_delete(dir: &Path, name: &str) -> Value {
    let Some(n) = media_name(name) else { return json!({ "error": "That is not a Hall Media file." }) };
    let p = dir.join(&n);
    if !p.is_file() { return json!({ "error": "The file is not there any more." }); }
    let d = dir.join("Deleted"); let _ = fs::create_dir_all(&d);
    let stem = p.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| "file".into());
    let ext = ext_of(&p);
    let mut q = d.join(format!("{}.{}", stem, ext)); let mut k = 2;
    while q.exists() { q = d.join(format!("{} ({}).{}", stem, k, ext)); k += 1; }
    let moved = fs::rename(&p, &q).is_ok() || (fs::copy(&p, &q).is_ok() && fs::remove_file(&p).is_ok());
    if moved { json!({ "ok": true }) } else { let _ = fs::remove_file(&q); json!({ "error": "It could not be deleted: it is in use. Take it off the screens and try again." }) }
}
/// How loud a Hall Media video or song is (mean dB), for Even out the sound. lv: null = no sound in it / no ffmpeg.
fn media_level(dir: &Path, name: &str) -> Value {
    let Some(n) = media_name(name) else { return json!({ "error": "That is not a Hall Media file." }) };
    let p = dir.join(&n);
    if !p.is_file() { return json!({ "error": "The file is not there any more." }); }
    match crate::stream::level(&p) { Some(db) => json!({ "ok": true, "lv": db }), None => json!({ "ok": true, "lv": Value::Null }) }
}
/// Add files: the operator picks files anywhere; each is copied into its folder (pictures: Backgrounds, or Logos when
/// to = Logos; music: Music; videos: Videos). A name already there gets " (2)".
fn media_add(dir: &Path, to: &str) -> Value {
    let what = match to { "Logos" | "Photos" => "Pictures", "Music" => "Music", "Videos" | "Stingers" => "Videos", _ => "" };
    let mut added: Vec<String> = Vec::new();
    for p in crate::slides::pick_many(what) {
        let Some(kind) = media_kind(&p) else { continue };
        let sub = match kind { "audio" => "Music", "video" => match to { "Stingers" => "Stingers", "Backgrounds" => "Backgrounds", _ => "Videos" }, _ => match to { "Logos" => "Logos", "Photos" => "Photos", _ => "Backgrounds" } };
        let d = dir.join(sub); let _ = fs::create_dir_all(&d);
        let stem = p.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| "file".into());
        let ext = ext_of(&p);
        let mut q = d.join(format!("{}.{}", stem, ext)); let mut n = 2;
        while q.exists() { q = d.join(format!("{} ({}).{}", stem, n, ext)); n += 1; }
        if fs::copy(&p, &q).is_ok() { added.push(format!("{}/{}", sub, q.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default())); }
    }
    json!({ "ok": true, "added": added })
}
/// a picture or video dropped or pasted in a page (Design, a plug-in): into Hall Media
fn media_put(dir: &Path, to: &str, name: &str, r: &mut BufReader<TcpStream>, len: u64) -> Value {
    let p = Path::new(name); let e = ext_of(p);
    let sub = if IMAGE.contains(&e.as_str()) { if to == "Logos" { "Logos" } else { "Photos" } } else if VIDEO.contains(&e.as_str()) { "Videos" } else { return json!({ "error": "Only pictures (PNG, JPG, WebP, GIF, SVG) and videos (MP4, MOV, WebM)." }) };
    if len == 0 || len > 1 << 30 { return json!({ "error": "The file is too big." }); }
    let stem: String = p.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default().chars().filter(|c| c.is_alphanumeric() || " -_()".contains(*c)).take(80).collect();
    let stem = if stem.trim().is_empty() { "Picture".to_string() } else { stem.trim().to_string() };
    let d = dir.join(sub); let _ = fs::create_dir_all(&d);
    let mut q = d.join(format!("{}.{}", stem, e)); let mut n = 2;
    while q.exists() { q = d.join(format!("{} ({}).{}", stem, n, e)); n += 1; }
    let ok = fs::File::create(&q).and_then(|mut f| std::io::copy(&mut r.take(len), &mut f)).map(|k| k == len).unwrap_or(false);
    if !ok { let _ = fs::remove_file(&q); return json!({ "error": "The file could not be saved." }); }
    json!({ "ok": true, "added": [format!("{}/{}", sub, q.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default())] })
}
/// Record (the Record page): the recording is sent here a few seconds at a time while it records, and each piece is
/// added to its file in Hall Media âº Recordings, so a long recording is never held in memory and what was recorded
/// is kept even if the app closes. Only files in Recordings, only .webm / .mp4.
fn rec_start(dir: &Path, stem: &str, ext: &str) -> Value {
    let ext = if ext == "mp4" { "mp4" } else { "webm" };
    let stem: String = stem.chars().filter(|c| c.is_alphanumeric() || " -_()".contains(*c)).take(80).collect();
    let stem = if stem.trim().is_empty() { "Recording".to_string() } else { stem.trim().to_string() };
    let d = dir.join("Recordings");
    if fs::create_dir_all(&d).is_err() { return json!({ "error": "The Recordings folder could not be made." }); }
    let mut q = d.join(format!("{}.{}", stem, ext)); let mut n = 2;
    while q.exists() { q = d.join(format!("{} ({}).{}", stem, n, ext)); n += 1; }
    match fs::File::create(&q) {
        Ok(_) => json!({ "ok": true, "file": q.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default() }),
        Err(e) => json!({ "error": format!("The recording could not be started: {}", e) }),
    }
}
fn rec_add(dir: &Path, f: &str, r: &mut BufReader<TcpStream>, len: u64) -> Value {
    if len > 64 * 1024 * 1024 { return json!({ "error": "too big" }); }
    let mut buf = vec![0u8; len as usize];
    if r.read_exact(&mut buf).is_err() { return json!({ "error": "not received" }); }
    let Some(f) = one_name(f) else { return json!({ "error": "bad name" }) };
    let p = dir.join("Recordings").join(&f);
    if !p.is_file() || !matches!(ext_of(&p).as_str(), "webm" | "mp4") { return json!({ "error": "no such recording" }); }
    match fs::OpenOptions::new().append(true).open(&p).and_then(|mut x| x.write_all(&buf)) {
        Ok(()) => json!({ "ok": true, "size": fs::metadata(&p).map(|m| m.len()).unwrap_or(0) }),
        Err(e) => json!({ "error": format!("Could not save (is the disk full?): {}", e) }),
    }
}
fn rec_list(dir: &Path) -> Value {
    let d = dir.join("Recordings");
    let mut v: Vec<(u64, Value)> = Vec::new();
    if let Ok(rd) = fs::read_dir(&d) {
        for e in rd.flatten() {
            let p = e.path();
            if !p.is_file() || !matches!(ext_of(&p).as_str(), "webm" | "mp4") { continue; }
            let m = e.metadata().ok();
            let t = m.as_ref().and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
            let file = p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
            v.push((t, json!({ "file": file, "name": format!("Recordings/{}", file), "size": m.map(|m| m.len()).unwrap_or(0), "at": t * 1000 })));
        }
    }
    v.sort_by(|a, b| b.0.cmp(&a.0));
    json!({ "folder": d.to_string_lossy(), "items": v.into_iter().map(|x| x.1).collect::<Vec<_>>() })
}
/// the computer's own panel for wireless displays (Windows: Connect / Cast, Win+K; Mac: Displays, with AirPlay)
fn open_cast() {
    if cfg!(windows) { let _ = std::process::Command::new("explorer").arg("ms-settings-connectabledevices:devicediscovery").spawn(); }
    else if cfg!(target_os = "macos") { let _ = std::process::Command::new("open").arg("x-apple.systempreferences:com.apple.preference.displays").spawn(); }
}
fn open_folder(p: &Path) {
    let _ = fs::create_dir_all(p);
    let prog = if cfg!(windows) { "explorer" } else if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    let _ = std::process::Command::new(prog).arg(p).spawn();
}

/// BibleShow's Data output writes the verse it shows to Output\data1.xml (data2-4: more BibleShow windows); the newest is sent.
/// d = the Output folder, when BibleShow keeps it somewhere else.
fn bibleshow(req: &Req, o: &mut Out) -> std::io::Result<()> {
    let d = req.q("d");
    let dir = PathBuf::from(if d.trim().is_empty() { r"C:\BibleShow5\Output" } else { d.trim() });
    let newest = (1..=4).map(|n| dir.join(format!("data{}.xml", n)))
        .filter_map(|f| fs::metadata(&f).and_then(|m| m.modified()).ok().map(|t| (t, f))).max_by_key(|x| x.0);
    match newest.and_then(|(_, f)| fs::read_to_string(f).ok()) {
        Some(x) => o.send(200, "text/xml; charset=utf-8", &[("Cache-Control", "no-store".into())], x.trim_start_matches('\u{feff}').as_bytes()),
        None => o.status(404),
    }
}
