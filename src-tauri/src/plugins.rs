//! Plug-ins: small web pages that add graphics or panels to the app. A plug-in is a folder with plugin.json (see
//! docs/PLUGINS.md): the ones that come with the app (web/plugins) and the operator's (Documents/<app>/Plug-ins).
//! They are only web pages: nothing in them runs on the computer itself, and every file is sent with "Content-Security-
//! Policy: sandbox", so a plug-in cannot read or change the app except through the messages the app answers.
use serde_json::{json, Value};
use std::fs;
use std::io::{Read, Seek};
use std::path::{Path, PathBuf};

pub fn dir(docs: &Path) -> PathBuf { docs.join("Plug-ins") }
pub const CSP: &str = "sandbox allow-scripts; default-src 'self' data: blob: https:; script-src 'self' 'unsafe-inline' blob: https:; style-src 'self' 'unsafe-inline' https:; connect-src https: wss: data: blob:; frame-src https: http:; form-action 'none'";
fn good_id(s: &str) -> bool { !s.is_empty() && s.len() <= 40 && s.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') }
fn read(d: &Path, own: bool) -> Option<Value> {
    let id = d.file_name()?.to_string_lossy().to_string();
    if !good_id(&id) { return None; }
    let t = fs::read_to_string(d.join("plugin.json")).ok()?;
    let mut v: Value = match serde_json::from_str(t.trim_start_matches('\u{feff}')) { Ok(v) => v, Err(e) => json!({ "name": id, "error": format!("plugin.json: {}", e) }) };
    if !v.is_object() { return None; }
    v["id"] = json!(id); v["own"] = json!(own); Some(v)
}
fn found(root: &Path, own: bool) -> Vec<Value> { let mut l: Vec<PathBuf> = fs::read_dir(root).map(|r| r.flatten().map(|e| e.path()).filter(|p| p.is_dir()).collect()).unwrap_or_default(); l.sort(); l.iter().filter_map(|d| read(d, own)).collect() }
pub fn list(web: &Path, docs: &Path) -> Value {
    let mine = found(&dir(docs), true);
    // one with the same id takes the place of the app's own
    let mut v: Vec<Value> = found(&web.join("plugins"), false).into_iter().filter(|x| !mine.iter().any(|m| m["id"] == x["id"])).collect(); v.extend(mine);
    json!({ "items": v })
}
/// a file of a plug-in: "ID/path"
pub fn file(web: &Path, docs: &Path, rel: &str) -> Option<PathBuf> {
    let (id, rest) = rel.split_once('/')?;
    if !good_id(id) || rest.is_empty() || rest.split('/').any(|s| s.is_empty() || s.starts_with('.') || s.contains('\\') || s.contains(':')) { return None; }
    [dir(docs).join(id), web.join("plugins").join(id)].into_iter().find(|d| d.join("plugin.json").is_file()).map(|d| d.join(rest)).filter(|p| p.is_file())
}
/// from a .zip: plugin.json at the top, or in the one folder that is in it
pub fn install(docs: &Path, z: impl Read + Seek, only_look: bool) -> Value { match put(docs, z, only_look) { Ok(v) => json!({ "ok": true, "plugin": v }), Err(e) => json!({ "error": e }) } }
fn put(docs: &Path, z: impl Read + Seek, only_look: bool) -> Result<Value, String> {
    let mut z = zip::ZipArchive::new(z).map_err(|_| "This is not a plug-in (.zip).".to_string())?;
    if z.len() > 2000 { return Err("Too many files for a plug-in.".into()); }
    let top = z.file_names().filter(|n| *n == "plugin.json" || n.ends_with("/plugin.json") && n.matches('/').count() == 1).map(|n| n.trim_end_matches("plugin.json").to_string()).min_by_key(|x| x.len()).ok_or("There is no plugin.json in it: this is not a plug-in for this app.")?;
    let mut t = String::new(); z.by_name(&format!("{}plugin.json", top)).map_err(|e| e.to_string())?.take(262144).read_to_string(&mut t).map_err(|_| "plugin.json could not be read.".to_string())?;
    let mut v: Value = serde_json::from_str(t.trim_start_matches('\u{feff}')).map_err(|e| format!("plugin.json is not right: {}", e))?;
    let id = v["id"].as_str().unwrap_or("").to_string();
    if !good_id(&id) { return Err("The plug-in's id must be small letters, numbers and - only.".into()); }
    if v["name"].as_str().unwrap_or("").is_empty() || !["graphic", "panel"].contains(&v["kind"].as_str().unwrap_or("")) { return Err("plugin.json needs a name, and kind: graphic or panel.".into()); }
    v["own"] = json!(true); v["there"] = json!(dir(docs).join(&id).is_dir());
    if only_look { return Ok(v); }
    let (to, tmp) = (dir(docs).join(&id), dir(docs).join(format!(".new-{}", id)));
    let _ = fs::remove_dir_all(&tmp); fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    let mut room: u64 = 200 << 20;
    let r = (|| -> Result<(), String> {
        for i in 0..z.len() {
            let mut f = z.by_index(i).map_err(|e| e.to_string())?;
            if f.is_dir() { continue; }
            let Some(n) = f.enclosed_name() else { continue };
            let n = n.to_string_lossy().replace('\\', "/");
            let Some(rel) = n.strip_prefix(top.as_str()) else { continue };
            if rel.is_empty() || rel.split('/').any(|s| s.starts_with('.') || s.contains(':')) { continue; }
            let p = rel.split('/').fold(tmp.clone(), |a, s| a.join(s));
            if let Some(d) = p.parent() { fs::create_dir_all(d).map_err(|e| e.to_string())?; }
            let mut o = fs::File::create(&p).map_err(|e| e.to_string())?;
            // counted as it is written: what the zip says about sizes is not trusted
            let k = std::io::copy(&mut f.by_ref().take(room + 1), &mut o).map_err(|e| e.to_string())?;
            if k > room { return Err("The plug-in is too big (200 MB at most).".into()); }
            room -= k;
        }
        Ok(())
    })();
    if let Err(e) = r { let _ = fs::remove_dir_all(&tmp); return Err(e); }
    let _ = fs::remove_dir_all(&to);
    fs::rename(&tmp, &to).map_err(|e| e.to_string())?;
    Ok(v)
}
pub fn remove(docs: &Path, id: &str) -> Value { if good_id(id) && fs::remove_dir_all(dir(docs).join(id)).is_ok() { json!({ "ok": true }) } else { json!({ "error": "It could not be removed." }) } }
