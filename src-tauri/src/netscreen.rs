// Network screens (Screens › Add a screen): a smart TV, a tablet, a phone or another computer on the local network
// shows a hall screen in its web browser (and from there it can go on to an Apple TV or a Chromecast).
// It listens on the app's port + 10, and only while a network screen is switched on (output.json: a screen with
// "net": true and "on": true). Read only: GET / HEAD of what the hall screen page needs, passed on to the app's own
// server on 127.0.0.1; nothing can be changed through it, and the control page is not reachable.
use serde_json::Value;
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

/// the files and feeds of the hall screen page (output.html), nothing else
const ALLOW: &[&str] = &["/output.html", "/common.js", "/mixes.js", "/graphic.html", "/stage.html", "/stage.js", "/lyrics.js", "/gfxdraw.js", "/designs.js", "/output.js", "/brand.json", "/__state", "/__events", "/__bibleshow", "/favicon.ico"];
const ALLOW_DIR: &[&str] = &["/vendor/", "/gfx/", "/__file/", "/__slide/", "/__plugin/"];
/// request headers passed on (video seeking needs Range)
const KEEP: &[&str] = &["range", "if-none-match", "if-modified-since", "accept", "user-agent"];

fn wanted(conf: &Path) -> bool {
    fs::read_to_string(conf.join("output.json")).ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v["screens"].as_array().map(|a| a.iter().any(|x| x["net"].as_bool() == Some(true) && x["on"].as_bool() == Some(true))))
        .unwrap_or(false)
}

/// runs for the life of the app: listens while a network screen is on, lets the port go when none is
pub fn run(conf: PathBuf, port: u16) {
    let mut l: Option<TcpListener> = None;
    let mut on = false;
    let mut checked: Option<Instant> = None;
    loop {
        if checked.map(|t| t.elapsed() >= Duration::from_secs(2)).unwrap_or(true) { on = wanted(&conf); checked = Some(Instant::now()); }
        if on {
            if l.is_none() {
                l = TcpListener::bind(("0.0.0.0", port + 10)).ok();
                if let Some(x) = &l { let _ = x.set_nonblocking(true); }
            }
            if let Some(x) = &l {
                while let Ok((s, _)) = x.accept() { thread::spawn(move || { let _ = pass(s, port); }); }
            }
        } else { l = None; }
        thread::sleep(Duration::from_millis(100));
    }
}

fn reply(mut s: TcpStream, status: &str, extra: &str, msg: &str) -> std::io::Result<()> {
    write!(s, "HTTP/1.1 {}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\n{}Connection: close\r\n\r\n{}", status, msg.len(), extra, msg)?;
    let _ = s.flush();
    let _ = s.shutdown(Shutdown::Both);
    Ok(())
}

fn pass(s: TcpStream, port: u16) -> std::io::Result<()> {
    s.set_nonblocking(false)?;
    s.set_read_timeout(Some(Duration::from_secs(10)))?;
    let mut r = BufReader::new(s.try_clone()?);
    let mut line = String::new();
    r.read_line(&mut line)?;
    let mut head: Vec<String> = Vec::new();
    loop {
        let mut h = String::new();
        if r.read_line(&mut h)? <= 2 { break; }
        head.push(h);
        if head.len() > 100 { return reply(s, "400 Bad Request", "", "bad request"); }
    }
    let mut it = line.split_whitespace();
    let (method, target) = (it.next().unwrap_or("").to_string(), it.next().unwrap_or("").to_string());
    let path = target.split('?').next().unwrap_or("").to_string();
    if method != "GET" && method != "HEAD" { return reply(s, "405 Method Not Allowed", "", "read only"); }
    if path == "/" { return reply(s, "302 Found", "Location: /output.html\r\n", ""); }
    if path.contains("..") || !(ALLOW.contains(&path.as_str()) || ALLOW_DIR.iter().any(|d| path.starts_with(d))) {
        return reply(s, "404 Not Found", "", "not shared");
    }
    let mut b = TcpStream::connect(("127.0.0.1", port))?;
    let mut req = format!("{} {} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\n", method, target, port);
    for h in &head {
        let name = h.split(':').next().unwrap_or("").trim().to_ascii_lowercase();
        if KEEP.contains(&name.as_str()) { req.push_str(h.trim_end()); req.push_str("\r\n"); }
    }
    req.push_str("\r\n");
    b.write_all(req.as_bytes())?;
    // the answer goes back as it comes (the /__events stream stays open while the page is shown)
    s.set_read_timeout(None)?;
    let mut out = s;
    let _ = std::io::copy(&mut b, &mut out);
    let _ = out.flush();
    let _ = out.shutdown(Shutdown::Both);
    Ok(())
}
