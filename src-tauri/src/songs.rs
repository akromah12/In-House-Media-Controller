// Songs: the app's own lyrics (no LyricDisplay needed). Each song is a text file in Documents/<app>/Songs, written the
// same way as for LyricDisplay, so the church's existing song files work as they are:
//   file name "214 - We Have This Hope · Twi title.txt" (number, English title, Twi title after " · ")
//   [Verse 1] / [Chorus] on their own line, a Twi line in brackets right under its English line, // for stage-only notes,
//   [ar:Artist] or "# Artist: ..." at the top for the credit. .lrc files work too (the time stamps are ignored).
// The pages turn the text into slides (web/lyrics.js). Online search asks LRCLIB and lyrics.ovh, the free lyric
// libraries LyricDisplay also uses; a found song is only saved when the operator presses Save.
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

const KINDS: &[&str] = &["txt", "lrc"];
const MAX: u64 = 2 << 20;

fn ext_of(p: &Path) -> String { p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default() }

/// the file of a song by its name (no folders, no ..), whichever of .txt / .lrc exists (new songs: .txt)
fn file_of(root: &Path, name: &str) -> Option<PathBuf> {
    let n = name.trim();
    if n.is_empty() || n.contains(['/', '\\', ':']) || n.contains("..") { return None; }
    for k in KINDS { let p = root.join(format!("{}.{}", n, k)); if p.is_file() { return Some(p); } }
    Some(root.join(format!("{}.txt", n)))
}

pub fn list(root: &Path, conf: &Path) -> Value {
    let mut v: Vec<String> = fs::read_dir(root).map(|rd| rd.flatten().map(|e| e.path())
        .filter(|p| p.is_file() && KINDS.contains(&ext_of(p).as_str()))
        .filter_map(|p| p.file_stem().map(|s| s.to_string_lossy().to_string())).collect()).unwrap_or_default();
    // hymn numbers in number order ("9 - ..." before "10 - ..."), then the rest by name
    v.sort_by_key(|s| num_key(s));
    v.dedup();
    // then each library folder's songs
    for (l, dir) in labelled(conf) { v.extend(lib_songs(&l, &dir)); }
    let mut info = libs_info(conf);
    info["folder"] = json!(root.to_string_lossy());
    info["songs"] = json!(v);
    info
}

pub fn read(root: &Path, conf: &Path, name: &str) -> Option<String> {
    let p = resolve(root, conf, name)?;
    if fs::metadata(&p).map(|m| m.len() > MAX).unwrap_or(true) { return None; }
    fs::read(&p).ok().map(|b| String::from_utf8_lossy(&b).trim_start_matches('\u{feff}').to_string())
}

/// save (new or changed); old = the id it had before (a rename), so the old file goes. A library song stays in its folder.
pub fn save(root: &Path, conf: &Path, name: &str, old: &str, text: &str) -> Value {
    // the name as typed (with "·" before a Twi title), without the characters a file name cannot have;
    // a library song keeps its folder part ("SDAH English/...")
    let (pre, last) = match name.rsplit_once('/') { Some((a, b)) => (format!("{}/", a), b), None => (String::new(), name) };
    let n: String = last.chars().filter(|c| !"/\\:*?\"<>|".contains(*c) && !c.is_control()).collect();
    let n = format!("{}{}", pre, n.trim().trim_matches('.').trim());
    if n.ends_with('/') || n.trim().is_empty() { return json!({ "error": "Give the song a name." }); }
    let Some(p) = resolve(root, conf, &n) else { return json!({ "error": "Give the song a name." }) };
    if text.len() as u64 > MAX { return json!({ "error": "That song is too long." }); }
    if let Some(d) = p.parent() { let _ = fs::create_dir_all(d); }
    if let Err(e) = fs::write(&p, text) { return json!({ "error": e.to_string() }); }
    if !old.trim().is_empty() && old.trim() != n {
        if let Some(o) = resolve(root, conf, old) { if o != p { let _ = fs::remove_file(o); } }
    }
    json!({ "ok": true, "name": n })
}

pub fn delete(root: &Path, conf: &Path, name: &str) -> Value {
    if let Some(p) = resolve(root, conf, name) { if p.is_file() { let _ = fs::remove_file(p); } }
    json!({ "ok": true })
}

/// copy the .txt / .lrc songs of a folder (for example LyricDisplay's songs) into the library; existing names are kept
pub fn import(root: &Path) -> Value {
    let Some(src) = crate::slides::pick(true, "Choose the folder with your song files (.txt / .lrc)") else { return json!({ "cancel": true }) };
    let (mut added, mut kept) = (0, 0);
    let mut walk = vec![src];
    while let Some(d) = walk.pop() {
        for e in fs::read_dir(&d).map(|rd| rd.flatten().collect::<Vec<_>>()).unwrap_or_default() {
            let p = e.path();
            if p.is_dir() { if walk.len() < 200 { walk.push(p); } continue; }
            if !KINDS.contains(&ext_of(&p).as_str()) { continue; }
            let Some(name) = p.file_name() else { continue };
            let to = root.join(name);
            if to.exists() { kept += 1; continue; }
            if fs::copy(&p, &to).is_ok() { added += 1; }
        }
    }
    json!({ "ok": true, "added": added, "kept": kept })
}

// ------------------------------------------------------------------ library folders (used where they are, not copied)
// Song ids: a song of the app's own folder is its name ("214 - We Have This Hope"); a song of a library folder is
// "<folder name>/<path in it>" ("SDAH English + Twi/214 - We Have This Hope · Yɛwɔ Anidaso Yi"). The folders are kept in
// <conf>/libraries.json; the first time, LyricDisplay's own song folders are taken from its settings.

fn libs_file(conf: &Path) -> PathBuf { conf.join("libraries.json") }

/// LyricDisplay's song folders (its file-navigator.json), on this computer
fn ld_roots() -> Vec<PathBuf> {
    let base = if cfg!(windows) { std::env::var("APPDATA").map(PathBuf::from).ok() }
        else { std::env::var("HOME").map(|h| PathBuf::from(h).join("Library/Application Support")).ok() };
    let Some(f) = base.map(|b| b.join("LyricDisplay").join("file-navigator.json")) else { return vec![] };
    fs::read_to_string(f).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v["roots"].as_array().cloned()).unwrap_or_default()
        .iter().filter_map(|r| r.as_str().map(PathBuf::from)).collect()
}

pub fn libs(conf: &Path) -> Vec<PathBuf> {
    match fs::read_to_string(libs_file(conf)).ok().and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok()) {
        Some(v) => v.into_iter().map(PathBuf::from).collect(),
        None => { let v: Vec<PathBuf> = ld_roots().into_iter().filter(|p| !church_copy(p)).collect(); libs_save(conf, &v); v }
    }
}
fn libs_save(conf: &Path, v: &[PathBuf]) {
    let s: Vec<String> = v.iter().map(|p| p.to_string_lossy().to_string()).collect();
    let _ = fs::create_dir_all(conf);
    let _ = fs::write(libs_file(conf), serde_json::to_string_pretty(&s).unwrap_or_default());
}
/// each folder with its label (its own name; "Lyrics 2" when two have the same name)
fn labelled(conf: &Path) -> Vec<(String, PathBuf)> {
    let mut out: Vec<(String, PathBuf)> = Vec::new();
    for p in libs(conf) {
        let base = p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| "Library".into());
        let mut l = base.clone(); let mut n = 2;
        while out.iter().any(|(x, _)| x == &l) { l = format!("{} {}", base, n); n += 1; }
        out.push((l, p));
    }
    out
}
/// the file of a song id: the app's own folder, or a library folder
fn resolve(root: &Path, conf: &Path, id: &str) -> Option<PathBuf> {
    let id = id.trim();
    let Some((label, rest)) = id.split_once('/') else { return file_of(root, id) };
    if rest.is_empty() || rest.contains("..") || rest.contains(['\\', ':']) { return None; }
    let (_, dir) = labelled(conf).into_iter().find(|(l, _)| l == label)?;
    for k in KINDS { let p = dir.join(format!("{}.{}", rest, k)); if p.is_file() { return Some(p); } }
    Some(dir.join(format!("{}.txt", rest)))
}
fn num_key(s: &str) -> (u64, String) {
    let last = s.rsplit('/').next().unwrap_or(s);
    let d: String = last.chars().take_while(|c| c.is_ascii_digit()).collect();
    (d.parse::<u64>().unwrap_or(u64::MAX), last.to_lowercase())
}
/// the songs of one library folder (and its folders, a few deep), as ids
fn lib_songs(label: &str, dir: &Path) -> Vec<String> {
    let mut out = Vec::new();
    let mut walk = vec![(dir.to_path_buf(), String::new(), 0)];
    while let Some((d, pre, depth)) = walk.pop() {
        for e in fs::read_dir(&d).map(|rd| rd.flatten().collect::<Vec<_>>()).unwrap_or_default() {
            let p = e.path(); let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with('.') || name.starts_with('_') { continue; }
            if p.is_dir() { if depth < 4 { walk.push((p, format!("{}{}/", pre, name), depth + 1)); } continue; }
            if !KINDS.contains(&ext_of(&p).as_str()) { continue; }
            if let Some(stem) = p.file_stem() { out.push(format!("{}/{}{}", label, pre, stem.to_string_lossy())); }
            if out.len() >= 20000 { return out; }
        }
    }
    out.sort_by_key(|s| num_key(s));
    out.dedup();
    out
}
pub fn libs_info(conf: &Path) -> Value {
    json!({ "libs": labelled(conf).iter().map(|(l, p)| json!({ "label": l, "path": p.to_string_lossy(), "found": p.is_dir() })).collect::<Vec<_>>() })
}
pub fn lib_add(conf: &Path) -> Value {
    let Some(dir) = crate::slides::pick(true, "Choose a folder of song files (.txt / .lrc), for example your hymns") else { return json!({ "cancel": true }) };
    let mut v = libs(conf);
    if !v.contains(&dir) { v.push(dir); libs_save(conf, &v); }
    libs_info(conf)
}
pub fn lib_remove(conf: &Path, path: &str) -> Value {
    let mut v = libs(conf);
    v.retain(|p| p.to_string_lossy() != path);
    libs_save(conf, &v);
    libs_info(conf)
}

// ------------------------------------------------------------------ the church's hymns (SDAH English, English + Twi, Twi)
// Built into the app (hymns/ in its resources). The first time, they are copied to Documents/<app>/Hymns (so they can be
// edited like any song) and their folders added to the library, before LyricDisplay's folders. A folder taken out of the
// library stays out: hymns-added marks that it was done once.
fn copy_tree(from: &Path, to: &Path) {
    let _ = fs::create_dir_all(to);
    for e in fs::read_dir(from).map(|rd| rd.flatten().collect::<Vec<_>>()).unwrap_or_default() {
        let (p, q) = (e.path(), to.join(e.file_name()));
        if p.is_dir() { copy_tree(&p, &q); } else if !q.exists() { let _ = fs::copy(&p, &q); }
    }
}
/// the livestream app's copies of the same hymns (…\Hymns\English, Twi, English + Twi), so they are not listed twice
fn church_copy(p: &Path) -> bool {
    let up = p.parent().and_then(|d| d.file_name()).map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let me = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    up.eq_ignore_ascii_case("Hymns") && ["English", "Twi", "English + Twi", "SDAH English", "SDAH Twi", "SDAH English + Twi"].contains(&me.as_str())
}
pub fn seed_hymns(built_in: &Path, docs: &Path, conf: &Path) {
    let mut ours: Vec<PathBuf> = Vec::new();
    let mut names: Vec<String> = fs::read_dir(built_in).map(|rd| rd.flatten().filter(|e| e.path().is_dir())
        .map(|e| e.file_name().to_string_lossy().to_string()).collect()).unwrap_or_default();
    names.sort();
    for n in names {
        let to = docs.join("Hymns").join(&n);
        if !to.exists() { copy_tree(&built_in.join(&n), &to); }
        ours.push(to);
    }
    let mark = conf.join("hymns-added");
    if ours.is_empty() || mark.exists() { return; }
    let mut v: Vec<PathBuf> = libs(conf).into_iter().filter(|p| !(church_copy(p) && !ours.contains(p))).collect();
    for (i, p) in ours.iter().enumerate() { if !v.contains(p) { v.insert(i.min(v.len()), p.clone()); } }
    libs_save(conf, &v);
    let _ = fs::write(mark, "1");
}

// ------------------------------------------------------------------ online search (LRCLIB, lyrics.ovh)
fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new().timeout(Duration::from_secs(8)).user_agent("InHouseMediaController/0.2").build()
}
fn enc(s: &str) -> String { percent_encoding::utf8_percent_encode(s, percent_encoding::NON_ALPHANUMERIC).to_string() }

/// songs matching the words typed: [{src, title, artist, lyrics?}] (lyrics.ovh gives the words only when one is chosen)
pub fn search(q: &str) -> Value {
    let q = q.trim();
    if q.is_empty() { return json!({ "results": [] }); }
    let a = agent();
    let mut out: Vec<Value> = Vec::new();
    let mut errors: Vec<String> = Vec::new();
    match a.get(&format!("https://lrclib.net/api/search?q={}", enc(q))).call().ok().and_then(|r| r.into_json::<Value>().ok()) {
        Some(Value::Array(items)) => for it in items.iter().take(15) {
            let words = it["plainLyrics"].as_str().unwrap_or("").trim().to_string();
            if words.is_empty() { continue; }
            out.push(json!({ "src": "LRCLIB", "title": it["trackName"], "artist": it["artistName"], "lyrics": words }));
        },
        _ => errors.push("LRCLIB did not answer".into()),
    }
    match a.get(&format!("https://api.lyrics.ovh/suggest/{}", enc(q))).call().ok().and_then(|r| r.into_json::<Value>().ok()) {
        Some(v) => for it in v["data"].as_array().cloned().unwrap_or_default().iter().take(10) {
            out.push(json!({ "src": "lyrics.ovh", "title": it["title"], "artist": it["artist"]["name"] }));
        },
        None => errors.push("lyrics.ovh did not answer".into()),
    }
    json!({ "results": out, "errors": errors })
}

pub fn fetch(artist: &str, title: &str) -> Value {
    let url = format!("https://api.lyrics.ovh/v1/{}/{}", enc(artist.trim()), enc(title.trim()));
    match agent().get(&url).call().ok().and_then(|r| r.into_json::<Value>().ok()) {
        Some(v) if v["lyrics"].as_str().map(|s| !s.trim().is_empty()).unwrap_or(false) => json!({ "lyrics": v["lyrics"].as_str().unwrap().trim() }),
        _ => json!({ "error": "No words found for that song." }),
    }
}

/// Google: opens the computer's web browser on a Google search for the song's lyrics (the operator copies the words and
/// pastes them with Paste lyrics); only this one address is ever opened
pub fn google(q: &str) -> Value {
    let q = q.trim();
    if q.is_empty() { return json!({ "error": "Type a song title first." }); }
    let url = format!("https://www.google.com/search?q={}", enc(&format!("{} lyrics", q)));
    let r = if cfg!(windows) { std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", url.as_str()]).spawn() }
        else if cfg!(target_os = "macos") { std::process::Command::new("open").arg(&url).spawn() }
        else { std::process::Command::new("xdg-open").arg(&url).spawn() };
    match r { Ok(_) => json!({ "ok": true }), Err(e) => json!({ "error": e.to_string() }) }
}
