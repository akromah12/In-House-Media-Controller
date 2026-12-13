// Share: a read-only "words feed" for the livestream app on another computer (vMix / OBS), off until the operator
// clicks Share. It listens on the app's port + 1 on the local network and answers only these questions:
//   GET /__words            what is shared: {"app","lyrics":"app"|"ld","bible":"app"|"bs","ld":LyricDisplay port}
//   GET /__words/lyrics     the app's own song on the screen: {song, items, index, credit, on} (hymn-feed.js feed=http://...)
//   GET /__words/bibleshow  the verse on the hall screen: the built-in Bible's, or BibleShow's (its Data output), as BibleShow's XML
// Nothing can be changed through it, and nothing else of the app is reachable. LyricDisplay needs no feed: it already
// answers other computers itself (its own port, normally 4000), so the livestream app reads it straight from there.
use serde_json::{json, Value};
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;

static ON: AtomicBool = AtomicBool::new(false);

fn flag(conf: &Path) -> PathBuf { conf.join("share.json") }

/// the app's settings (state.json, written by the server on every change)
fn settings(conf: &Path) -> Value {
    fs::read_to_string(conf.join("state.json")).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .map(|v| v["settings"].clone()).unwrap_or(Value::Null)
}
/// the whole state (state.json)
fn state(conf: &Path) -> Value {
    fs::read_to_string(conf.join("state.json")).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()).unwrap_or(Value::Null)
}
/// when the state last changed, as a Windows file time (BibleShow's TimeCode: 100 ns steps since 1601)
fn changed(conf: &Path) -> u64 {
    let t = fs::metadata(conf.join("state.json")).and_then(|m| m.modified()).unwrap_or(std::time::SystemTime::now());
    let ms = t.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
    (ms + 11_644_473_600_000) * 10_000
}
fn xml(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;") }
fn ld_port(conf: &Path) -> u16 {
    settings(conf)["ld"].as_str().and_then(|s| s.rsplit(':').next()).and_then(|p| p.trim().parse().ok()).unwrap_or(4000)
}
fn bs_dir(conf: &Path) -> PathBuf {
    let d = settings(conf)["bs"].as_str().unwrap_or("").trim().to_string();
    PathBuf::from(if d.is_empty() { r"C:\BibleShow5\Output".to_string() } else { d })
}

/// this computer's addresses on the local network (no packet is sent: connecting a UDP socket only picks the route)
pub fn addresses() -> Vec<String> {
    let mut v = Vec::new();
    if let Ok(s) = std::net::UdpSocket::bind("0.0.0.0:0") {
        if s.connect("192.168.0.1:9").is_ok() || s.connect("10.0.0.1:9").is_ok() {
            if let Ok(a) = s.local_addr() { if !a.ip().is_loopback() && !a.ip().is_unspecified() { v.push(a.ip().to_string()); } }
        }
    }
    v
}
fn host_name() -> String {
    std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")).unwrap_or_default()
}

/// what the Share box in the app shows
pub fn info(conf: &Path, port: u16) -> Value {
    json!({ "on": ON.load(Ordering::Relaxed), "port": port + 1, "addresses": addresses(), "name": host_name(), "ld": ld_port(conf) })
}
pub fn set(conf: &Path, on: bool) {
    ON.store(on, Ordering::Relaxed);
    let _ = fs::write(flag(conf), json!({ "on": on }).to_string());
}

/// runs for the life of the app: listens while Share is on, lets the port go when it is turned off
pub fn run(conf: PathBuf, port: u16) {
    ON.store(fs::read_to_string(flag(&conf)).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v["on"].as_bool()).unwrap_or(false), Ordering::Relaxed);
    let mut l: Option<TcpListener> = None;
    loop {
        if ON.load(Ordering::Relaxed) {
            if l.is_none() {
                l = TcpListener::bind(("0.0.0.0", port + 1)).ok();
                if let Some(x) = &l { let _ = x.set_nonblocking(true); }
            }
            if let Some(x) = &l {
                while let Ok((s, _)) = x.accept() {
                    let c = conf.clone();
                    thread::spawn(move || { let _ = answer(s, &c); });
                }
            }
        } else { l = None; }
        thread::sleep(Duration::from_millis(150));
    }
}

fn answer(s: TcpStream, conf: &Path) -> std::io::Result<()> {
    s.set_nonblocking(false)?;
    s.set_read_timeout(Some(Duration::from_secs(5)))?;
    let mut r = BufReader::new(s.try_clone()?);
    let mut line = String::new();
    r.read_line(&mut line)?;
    loop { let mut h = String::new(); if r.read_line(&mut h)? <= 2 { break; } }   // the headers are not needed
    let mut it = line.split_whitespace();
    let (method, path) = (it.next().unwrap_or(""), it.next().unwrap_or("").split('?').next().unwrap_or(""));
    let (status, ctype, body): (&str, &str, Vec<u8>) = if method != "GET" {
        ("405 Method Not Allowed", "text/plain", b"read only".to_vec())
    } else if path == "/__words" {
        let st = settings(conf);
        let (ly, bi) = (st["lyrics"].as_str().unwrap_or("app").to_string(), st["bible"].as_str().unwrap_or("app").to_string());
        ("200 OK", "application/json", json!({ "app": "In House Media Controller", "lyrics": ly, "bible": bi, "ld": ld_port(conf) }).to_string().into_bytes())
    } else if path == "/__words/lyrics" {
        // the app's own song: {song, items, index, credit, on}; on = the lyrics are up on the hall screen with the words on
        let s = state(conf);
        let own = s["settings"]["lyrics"].as_str() != Some("ld");
        let pg = &s["program"];
        let on = own && pg["main"]["type"].as_str() == Some("lyrics") && pg["words"].as_bool() != Some(false);
        let mut l = if own && s["live"].is_object() { s["live"].clone() } else { json!({ "song": null, "items": [] }) };
        l["on"] = json!(on);
        ("200 OK", "application/json", l.to_string().into_bytes())
    } else if path == "/__words/bibleshow" {
        let s = state(conf);
        if s["settings"]["bible"].as_str() != Some("bs") {
            // the built-in Bible: the verse on the hall screen, written like BibleShow's Data output so the livestream reads it alike
            let m = &s["program"]["main"];
            if m["type"].as_str() == Some("bible") && !m["follow"].as_bool().unwrap_or(false) && m["text"].as_str().map(|t| !t.trim().is_empty()).unwrap_or(false) {
                let x = format!("<?xml version=\"1.0\" encoding=\"utf-8\"?><BibleShow><TimeCode>{}</TimeCode><Reference>{}</Reference><Scripture>{}</Scripture><BibleVersion>{}</BibleVersion></BibleShow>",
                    changed(conf), xml(m["ref"].as_str().unwrap_or("")), xml(m["text"].as_str().unwrap_or("")), xml(m["version"].as_str().unwrap_or("")));
                ("200 OK", "text/xml; charset=utf-8", x.into_bytes())
            } else { ("404 Not Found", "text/plain", b"no verse".to_vec()) }
        } else {
        let dir = bs_dir(conf);
        let newest = (1..=4).map(|n| dir.join(format!("data{}.xml", n)))
            .filter_map(|f| fs::metadata(&f).and_then(|m| m.modified()).ok().map(|t| (t, f))).max_by_key(|x| x.0);
        match newest.and_then(|(_, f)| fs::read_to_string(f).ok()) {
            Some(x) => ("200 OK", "text/xml; charset=utf-8", x.trim_start_matches('\u{feff}').as_bytes().to_vec()),
            None => ("404 Not Found", "text/plain", b"no verse".to_vec()),
        }
        }
    } else {
        ("404 Not Found", "text/plain", b"not shared".to_vec())
    };
    let mut o = s;
    write!(o, "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n", status, ctype, body.len())?;
    o.write_all(&body)?;
    o.flush()?;
    let _ = o.shutdown(Shutdown::Both);
    Ok(())
}
