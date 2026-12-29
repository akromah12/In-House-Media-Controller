//! Full backup (Settings › Backup): everything the operator made, in one .zip file, to keep or to take to another computer.
//!   settings/    the app's settings files      docs/    Documents/<app>: songs, hymns, presentations, media, plug-ins
//! The stream keys are only in it when asked for. A PIN for the remote control is never in it.
//! Every day the settings alone are kept too (Backups › Auto, the last 14).
use serde_json::{json, Value};
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use zip::write::SimpleFileOptions;

const NEVER: &[&str] = &["remote.json"];
const KEYS: &str = "stream-keys.json";
/// the folders of Documents/<app> that can be left out, by the name the page uses
const PARTS: &[(&str, &str)] = &[("songs", "Songs"), ("songs", "Hymns"), ("pres", "Presentations"), ("media", "Hall Media"), ("plugins", "Plug-ins")];
static JOB: Mutex<(bool, u64, u64, String, String)> = Mutex::new((false, 0, 0, String::new(), String::new()));      // busy, done, total (bytes), message, error

pub fn dir(docs: &Path) -> PathBuf { docs.join("Backups") }
pub fn job() -> Value { let j = JOB.lock().unwrap(); json!({ "busy": j.0, "done": j.1, "total": j.2, "msg": j.3, "error": j.4 }) }
fn end(msg: &str, err: &str) { let mut j = JOB.lock().unwrap(); j.0 = false; j.3 = msg.into(); j.4 = err.into(); }
/// one at a time; false = one is running
fn begin(total: u64) -> bool { let mut j = JOB.lock().unwrap(); if j.0 { return false; } *j = (true, 0, total, String::new(), String::new()); true }

fn walk(d: &Path, out: &mut Vec<PathBuf>, deep: u8) {
    if deep > 8 { return; }
    let Ok(rd) = fs::read_dir(d) else { return };
    for e in rd.flatten() {
        let Ok(t) = e.file_type() else { continue };
        if t.is_dir() { walk(&e.path(), out, deep + 1); } else if t.is_file() { out.push(e.path()); }
    }
}
/// the files of a backup: (path, name in the zip)
fn files(conf: &Path, docs: &Path, parts: &[&str], keys: bool) -> Vec<(PathBuf, String)> {
    let mut v = Vec::new();
    if let Ok(rd) = fs::read_dir(conf) { for e in rd.flatten() {
        let n = e.file_name().to_string_lossy().to_string();
        if n.ends_with(".json") && e.path().is_file() && !NEVER.contains(&n.as_str()) && (keys || n != KEYS) { v.push((e.path(), format!("settings/{}", n))); }
    } }
    for (p, sub) in PARTS { if parts.contains(p) {
        let mut l = Vec::new(); walk(&docs.join(sub), &mut l, 0);
        for f in l {
            let Ok(r) = f.strip_prefix(docs) else { continue };
            let n = r.to_string_lossy().replace('\\', "/");
            if n.starts_with("Hall Media/Recordings/") && !parts.contains(&"rec") { continue; }
            v.push((f, format!("docs/{}", n)));
        }
    } }
    v
}
pub fn size(conf: &Path, docs: &Path) -> Value {
    let sum = |parts: &[&str]| files(conf, docs, parts, true).iter().filter(|f| f.1.starts_with("docs/")).map(|f| fs::metadata(&f.0).map(|m| m.len()).unwrap_or(0)).sum::<u64>();
    let m = sum(&["media"]);
    json!({ "songs": sum(&["songs"]), "pres": sum(&["pres"]), "media": m, "rec": sum(&["media", "rec"]) - m, "plugins": sum(&["plugins"]) })
}
fn write(conf: &Path, docs: &Path, to: &Path, brand: &str, parts: &[&str], keys: bool, note: bool) -> Result<(), String> {
    let l = files(conf, docs, parts, keys);
    if note { JOB.lock().unwrap().2 = l.iter().map(|f| fs::metadata(&f.0).map(|m| m.len()).unwrap_or(0)).sum(); }
    if let Some(d) = to.parent() { fs::create_dir_all(d).map_err(|e| e.to_string())?; }
    // whole or not there: written under another name first
    let tmp = to.with_extension("part");
    let r = (|| -> Result<(), String> {
        let f = fs::File::create(&tmp).map_err(|e| format!("The file could not be made: {}", e))?;
        let mut z = zip::ZipWriter::new(std::io::BufWriter::new(f));
        let info = json!({ "app": "In House Media Controller", "brand": brand, "version": env!("CARGO_PKG_VERSION"), "docs": docs.to_string_lossy(), "parts": parts, "keys": keys });
        z.start_file("backup.json", SimpleFileOptions::default()).map_err(|e| e.to_string())?;
        z.write_all(info.to_string().as_bytes()).map_err(|e| e.to_string())?;
        let mut b = vec![0u8; 256 * 1024];
        for (p, n) in l {
            let Ok(mut f) = fs::File::open(&p) else { continue };       // taken away meanwhile, or in use
            // pictures, videos and sound are small already
            let packed = ["json", "txt", "lrc", "html", "js", "css", "xml", "svg"].iter().any(|x| n.to_lowercase().ends_with(&format!(".{}", x)));
            let o = SimpleFileOptions::default().large_file(true).compression_method(if packed { zip::CompressionMethod::Deflated } else { zip::CompressionMethod::Stored });
            z.start_file(&n, o).map_err(|e| e.to_string())?;
            loop {
                let k = f.read(&mut b).map_err(|e| format!("{}: {}", n, e))?; if k == 0 { break; }
                z.write_all(&b[..k]).map_err(|e| format!("The backup could not be written (is the disk full?): {}", e))?;
                if note { JOB.lock().unwrap().1 += k as u64; }
            }
        }
        z.finish().map_err(|e| e.to_string())?.flush().map_err(|e| e.to_string())
    })();
    if let Err(e) = r { let _ = fs::remove_file(&tmp); return Err(e); }
    let _ = fs::remove_file(to);
    fs::rename(&tmp, to).map_err(|e| e.to_string())
}
/// one .zip name, in Backups or Backups/Auto
fn good_name(n: &str) -> bool { let b = n.strip_prefix("Auto/").unwrap_or(n); n.len() < 200 && b.ends_with(".zip") && !b.starts_with('.') && !b.chars().any(|c| "/\\:*?\"<>|".contains(c) || c.is_control()) }

pub fn make(conf: &Path, docs: &Path, brand: &str, body: &Value) -> Value {
    let name = format!("{}.zip", body["name"].as_str().unwrap_or("Backup").trim());
    if !good_name(&name) { return json!({ "error": "That name cannot be used for a file." }); }
    if !begin(0) { return json!({ "error": "A backup is running." }); }
    let parts: Vec<String> = body["parts"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default();
    let (conf, docs, brand, keys) = (conf.to_path_buf(), docs.to_path_buf(), brand.to_string(), body["keys"].as_bool() == Some(true));
    std::thread::spawn(move || {
        let p: Vec<&str> = parts.iter().map(|s| s.as_str()).collect();
        match write(&conf, &docs, &dir(&docs).join(&name), &brand, &p, keys, true) { Ok(()) => end(&format!("Saved: {}", name), ""), Err(e) => end("", &e) }
    });
    json!({ "ok": true })
}
pub fn list(docs: &Path) -> Value {
    let mut v = Vec::new();
    for (d, pre) in [(dir(docs), ""), (dir(docs).join("Auto"), "Auto/")] { if let Ok(rd) = fs::read_dir(d) { for e in rd.flatten() {
        let n = format!("{}{}", pre, e.file_name().to_string_lossy());
        let Ok(m) = e.metadata() else { continue };
        if m.is_file() && good_name(&n) { v.push(json!({ "name": n, "size": m.len(), "at": m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0) })); }
    } } }
    v.sort_by_key(|x| std::cmp::Reverse(x["at"].as_u64().unwrap_or(0)));
    json!({ "items": v })
}
/// a backup from another computer, picked in the page: into Backups
pub fn upload(docs: &Path, name: &str, r: &mut impl Read, len: u64) -> Value {
    if !good_name(name) || name.contains('/') { return json!({ "error": "Pick a backup file (.zip)." }); }
    let (to, tmp) = (dir(docs).join(name), dir(docs).join(format!("{}.part", name)));
    let _ = fs::create_dir_all(dir(docs));
    let ok = fs::File::create(&tmp).and_then(|mut f| std::io::copy(&mut r.take(len), &mut f)).map(|n| n == len).unwrap_or(false);
    if !ok { let _ = fs::remove_file(&tmp); return json!({ "error": "The file could not be copied here." }); }
    if let Err(e) = open_zip(&tmp) { let _ = fs::remove_file(&tmp); return json!({ "error": e }); }
    let _ = fs::remove_file(&to);
    if fs::rename(&tmp, &to).is_ok() { json!({ "ok": true, "name": name }) } else { json!({ "error": "The file could not be copied here." }) }
}
pub fn delete(docs: &Path, name: &str) -> Value { if good_name(name) && fs::remove_file(dir(docs).join(name)).is_ok() { json!({ "ok": true }) } else { json!({ "error": "It could not be deleted." }) } }
fn open_zip(p: &Path) -> Result<(zip::ZipArchive<std::io::BufReader<fs::File>>, Value), String> {
    let bad = || "This is not a backup of this app.".to_string();
    let mut z = zip::ZipArchive::new(std::io::BufReader::new(fs::File::open(p).map_err(|_| "The file could not be opened.".to_string())?)).map_err(|_| bad())?;
    let mut t = String::new(); z.by_name("backup.json").map_err(|_| bad())?.take(65536).read_to_string(&mut t).map_err(|_| bad())?;
    let v: Value = serde_json::from_str(&t).map_err(|_| bad())?;
    if v["app"].as_str() != Some("In House Media Controller") { return Err(bad()); }
    Ok((z, v))
}
pub fn look(docs: &Path, name: &str) -> Value {
    if !good_name(name) { return json!({ "error": "not found" }); }
    match open_zip(&dir(docs).join(name)) { Ok((_, v)) => json!({ "ok": true, "info": v }), Err(e) => json!({ "error": e }) }
}
// folders written in the settings on the old computer (the hymn libraries): the same folders here
fn moved(v: &mut Value, from: &str, to: &str) {
    match v {
        Value::String(s) => if !from.is_empty() && s.starts_with(from) { let r = s[from.len()..].replace(['\\', '/'], std::path::MAIN_SEPARATOR_STR); *s = format!("{}{}", to, r); },
        Value::Array(a) => a.iter_mut().for_each(|x| moved(x, from, to)),
        Value::Object(o) => o.values_mut().for_each(|x| moved(x, from, to)),
        _ => {}
    }
}
/// puts a backup back: its settings replace the ones here, its files are added (one with the same name is replaced); nothing
/// is deleted. The settings of now are kept first (Auto). `done` gets the new state.json.
pub fn restore(conf: &Path, docs: &Path, brand: &str, name: &str, done: impl FnOnce(String) + Send + 'static) -> Value {
    if !good_name(name) { return json!({ "error": "not found" }); }
    let p = dir(docs).join(name);
    let (mut z, info) = match open_zip(&p) { Ok(x) => x, Err(e) => return json!({ "error": e }) };
    if !begin(0) { return json!({ "error": "A backup is running." }); }
    let (conf, docs, brand) = (conf.to_path_buf(), docs.to_path_buf(), brand.to_string());
    std::thread::spawn(move || {
        let r = (|| -> Result<Option<String>, String> {
            write(&conf, &docs, &dir(&docs).join("Auto").join(format!("Before restore {}.zip", stamp())), &brand, &[], true, false)?;
            { let mut t = 0; for i in 0..z.len() { t += z.by_index(i).map(|f| f.size()).unwrap_or(0); } JOB.lock().unwrap().2 = t; }
            let mut state = None;
            for i in 0..z.len() {
                let mut f = z.by_index(i).map_err(|e| format!("The backup is damaged: {}", e))?;
                if f.is_dir() { continue; }
                // never outside the two folders, whatever the file says
                let Some(n) = f.enclosed_name() else { continue };
                let parts: Vec<String> = n.components().map(|c| c.as_os_str().to_string_lossy().to_string()).collect();
                if parts.iter().any(|x| x.contains(':') || x.contains('\\')) || parts.len() < 2 { continue; }
                if parts[0] == "settings" && parts.len() == 2 && parts[1].ends_with(".json") && !NEVER.contains(&parts[1].as_str()) {
                    let mut t = String::new(); let k = f.by_ref().take(64 << 20).read_to_string(&mut t).map_err(|e| e.to_string())?;
                    let Ok(mut v) = serde_json::from_str::<Value>(&t) else { continue };
                    moved(&mut v, info["docs"].as_str().unwrap_or(""), &docs.to_string_lossy());
                    fs::write(conf.join(&parts[1]), v.to_string()).map_err(|e| e.to_string())?;
                    if parts[1] == "state.json" { state = Some(v.to_string()); }
                    JOB.lock().unwrap().1 += k as u64;
                } else if parts[0] == "docs" && PARTS.iter().any(|x| x.1 == parts[1]) && parts.len() > 2 {
                    let to = parts[1..].iter().fold(docs.clone(), |a, x| a.join(x));
                    if let Some(d) = to.parent() { fs::create_dir_all(d).map_err(|e| e.to_string())?; }
                    let tmp = to.with_file_name(format!("{}.part", parts[parts.len() - 1]));
                    let mut o = fs::File::create(&tmp).map_err(|e| format!("{}: {}", parts[parts.len() - 1], e))?;
                    let mut b = vec![0u8; 256 * 1024];
                    loop { let k = f.read(&mut b).map_err(|e| format!("The backup is damaged: {}", e))?; if k == 0 { break; } o.write_all(&b[..k]).map_err(|e| format!("Not enough room? {}", e))?; JOB.lock().unwrap().1 += k as u64; }
                    drop(o); let _ = fs::remove_file(&to); fs::rename(&tmp, &to).map_err(|e| e.to_string())?;
                }
            }
            Ok(state)
        })();
        match r { Ok(s) => { if let Some(s) = s { done(s); } end("restored", ""); } Err(e) => end("", &e) }
    });
    json!({ "ok": true })
}
/// date and time for a file name (UTC days are enough here: names only have to be new and in order)
fn stamp() -> String {
    let t = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    // days to year-month-day (Howard Hinnant's civil_from_days)
    let z = (t / 86400) as i64 + 719468; let era = z.div_euclid(146097); let doe = z.rem_euclid(146097); let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); let mp = (5 * doy + 2) / 153; let d = doy - (153 * mp + 2) / 5 + 1; let m = if mp < 10 { mp + 3 } else { mp - 9 };
    format!("{:04}-{:02}-{:02} {:02}-{:02}-{:02}", yoe + era * 400 + i64::from(m <= 2), m, d, t % 86400 / 3600, t % 3600 / 60, t % 60)
}
/// once a day while the app runs: the settings, the last 14 kept
pub fn daily(conf: PathBuf, docs: PathBuf, brand: String) {
    std::thread::sleep(std::time::Duration::from_secs(60));
    loop {
        let day = stamp()[..10].to_string(); let d = dir(&docs).join("Auto"); let f = d.join(format!("Settings {}.zip", day));
        if !f.exists() && conf.join("state.json").exists() {
            let _ = write(&conf, &docs, &f, &brand, &[], false, false);
            let mut l: Vec<PathBuf> = fs::read_dir(&d).map(|r| r.flatten().map(|e| e.path()).filter(|p| p.file_name().map(|n| n.to_string_lossy().starts_with("Settings ")).unwrap_or(false)).collect()).unwrap_or_default();
            l.sort(); while l.len() > 14 { let _ = fs::remove_file(l.remove(0)); }
        }
        std::thread::sleep(std::time::Duration::from_secs(3600));
    }
}
