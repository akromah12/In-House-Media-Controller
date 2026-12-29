// Presentations: each one is kept as slide pictures (001.png, 002.png, ...) in its own folder in
// Documents/<app>/Presentations/<name>. Importing turns a file into pictures:
//   Windows: PowerPoint files with PowerPoint's own export (PowerPoint must be installed), PDF with Windows' own PDF renderer
//   Mac:     Keynote / PowerPoint files with Keynote's export (Keynote must be installed), PDF with macOS's own PDF reader
//   both:    a folder of pictures (exported slides), copied in name order
// Videos inside a PowerPoint do not come across: add them to Hall Media.
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

const PICS: &[&str] = &["png", "jpg", "jpeg", "webp", "gif", "bmp"];

fn ext_of(p: &Path) -> String { p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default() }

fn quiet(c: &mut Command) -> &mut Command {
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }   // no console window
    c
}
fn powershell(script: &str) -> Option<String> {
    let wide: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    let enc = encode_b64(&wide);
    quiet(Command::new("powershell").args(["-NoProfile", "-STA", "-EncodedCommand", &enc])).output().ok()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
}
fn encode_b64(data: &[u8]) -> String {
    const T: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut s = String::new();
    for c in data.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        s.push(T[(n >> 18) as usize & 63] as char);
        s.push(T[(n >> 12) as usize & 63] as char);
        s.push(if c.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        s.push(if c.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    s
}

/// asks the operator for a presentation file (folder = true: a folder of pictures); None = cancelled
pub fn pick(folder: bool, prompt: &str) -> Option<PathBuf> {
    let prompt = prompt.replace(['"', '\''], "");
    let out = if cfg!(target_os = "macos") {
        let s: String = if folder { format!("POSIX path of (choose folder with prompt \"{}\")", prompt) }
                else { format!("POSIX path of (choose file with prompt \"{}\")", prompt) };
        Command::new("osascript").args(["-e", s.as_str()]).output().ok().map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
    } else if folder {
        powershell(&format!("Add-Type -AssemblyName System.Windows.Forms; $o = New-Object System.Windows.Forms.Form -Property @{{ TopMost = $true; ShowInTaskbar = $false }}; \
            $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = '{}'; \
            if ($d.ShowDialog($o) -eq 'OK') {{ [Console]::Out.Write($d.SelectedPath) }}", prompt))
    } else {
        powershell("Add-Type -AssemblyName System.Windows.Forms; $o = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }; \
            $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Title = 'Choose a presentation'; \
            $d.Filter = 'Presentations (PowerPoint, PDF)|*.pptx;*.ppt;*.pptm;*.ppsx;*.pps;*.odp;*.pdf|All files|*.*'; \
            if ($d.ShowDialog($o) -eq 'OK') { [Console]::Out.Write($d.FileName) }")
    };
    out.map(|s| s.trim_end_matches('/').to_string()).filter(|s| !s.is_empty()).map(PathBuf::from)
}

/// several files at once (Hall Media › Add files): what = Pictures / Music / Videos / all
pub fn pick_many(what: &str) -> Vec<PathBuf> {
    let (title, win, mac) = match what {
        "Pictures" => ("Choose pictures", "Pictures|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.svg", "{\"png\", \"jpg\", \"jpeg\", \"webp\", \"gif\", \"svg\", \"public.svg-image\", \"public.image\"}"),
        "Music" => ("Choose music", "Music|*.mp3;*.m4a;*.wav;*.ogg;*.aac;*.flac", "{\"mp3\", \"m4a\", \"wav\", \"ogg\", \"aac\", \"flac\", \"public.audio\"}"),
        "Videos" => ("Choose videos", "Videos|*.mp4;*.m4v;*.mov;*.webm", "{\"mp4\", \"m4v\", \"mov\", \"webm\", \"public.movie\"}"),
        _ => ("Choose pictures, music or videos", "Pictures, music and videos|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.svg;*.mp3;*.m4a;*.wav;*.ogg;*.aac;*.flac;*.mp4;*.m4v;*.mov;*.webm", ""),
    };
    let out = if cfg!(target_os = "macos") {
        let of = if mac.is_empty() { String::new() } else { format!(" of type {}", mac) };
        let s = format!("set fs to choose file with prompt \"{}\"{} with multiple selections allowed\nset t to \"\"\nrepeat with f in fs\nset t to t & POSIX path of f & linefeed\nend repeat\nreturn t", title, of);
        Command::new("osascript").args(["-e", s.as_str()]).output().ok().map(|o| String::from_utf8_lossy(&o.stdout).to_string())
    } else {
        powershell(&format!("Add-Type -AssemblyName System.Windows.Forms; $o = New-Object System.Windows.Forms.Form -Property @{{ TopMost = $true; ShowInTaskbar = $false }}; \
            $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Title = '{}'; $d.Multiselect = $true; $d.Filter = '{}|All files|*.*'; \
            if ($d.ShowDialog($o) -eq 'OK') {{ [Console]::Out.Write(($d.FileNames -join \"`n\")) }}", title, win))
    };
    out.unwrap_or_default().lines().map(|l| l.trim()).filter(|l| !l.is_empty()).map(PathBuf::from).filter(|p| p.is_file()).collect()
}

pub fn clean(s: &str) -> String {
    let c: String = s.chars().filter(|c| c.is_alphanumeric() || " -_()&',.".contains(*c)).collect();
    let c = c.trim().trim_matches('.').to_string();
    if c.is_empty() { "Presentation".into() } else { c }
}
/// slide pictures of one presentation, in order
fn slides_in(dir: &Path) -> Vec<String> {
    let mut v: Vec<String> = fs::read_dir(dir).map(|rd| rd.flatten().map(|e| e.path())
        .filter(|p| p.is_file() && PICS.contains(&ext_of(p).as_str()))
        .filter_map(|p| p.file_name().map(|n| n.to_string_lossy().to_string())).collect()).unwrap_or_default();
    v.sort();
    v
}

pub fn list(root: &Path) -> Value {
    let mut decks: Vec<(std::time::SystemTime, Value)> = Vec::new();
    if let Ok(rd) = fs::read_dir(root) {
        for e in rd.flatten() {
            let p = e.path();
            if !p.is_dir() { continue; }
            let slides = slides_in(&p);
            if slides.is_empty() { continue; }
            let t = fs::metadata(&p).and_then(|m| m.modified()).unwrap_or(std::time::UNIX_EPOCH);
            decks.push((t, json!({ "name": e.file_name().to_string_lossy(), "slides": slides })));
        }
    }
    decks.sort_by(|a, b| b.0.cmp(&a.0));   // newest first
    json!({ "folder": root.to_string_lossy(), "decks": decks.into_iter().map(|d| d.1).collect::<Vec<_>>() })
}

pub fn delete(root: &Path, name: &str) -> Value {
    let n = clean(name);
    if n != name { return json!({ "error": "no such presentation" }); }
    let _ = fs::remove_dir_all(root.join(n));
    json!({ "ok": true })
}

/// pick a file (or a folder of pictures), turn it into slide pictures; conf = where the converter scripts are written
pub fn import(root: &Path, conf: &Path, folder: bool) -> Value {
    let Some(src) = pick(folder, if folder { "Choose the folder with the slide pictures" } else { "Choose a presentation (Keynote, PowerPoint or PDF)" }) else { return json!({ "cancel": true }) };
    let base = clean(&src.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default());
    let mut name = base.clone();
    let mut k = 2;
    while root.join(&name).exists() { name = format!("{} ({})", base, k); k += 1; }
    let out = root.join(&name);
    let _ = fs::create_dir_all(&out);
    let res: Result<usize, String> = if src.is_dir() {
        let mut pics: Vec<PathBuf> = fs::read_dir(&src).map(|rd| rd.flatten().map(|e| e.path()).filter(|p| p.is_file() && PICS.contains(&ext_of(p).as_str())).collect()).unwrap_or_default();
        // natural order: "Slide2" before "Slide10"
        pics.sort_by_key(|p| { let s = p.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default(); let d: String = s.chars().filter(|c| c.is_ascii_digit()).collect(); (d.parse::<u64>().unwrap_or(0), s) });
        for (i, p) in pics.iter().enumerate() { let _ = fs::copy(p, out.join(format!("{:03}.{}", i + 1, ext_of(p)))); }
        if pics.is_empty() { Err("That folder has no pictures.".into()) } else { Ok(pics.len()) }
    } else {
        convert(&src, &out, conf)
    };
    match res {
        Ok(n) if n > 0 && !slides_in(&out).is_empty() => json!({ "ok": true, "name": name, "slides": slides_in(&out) }),
        Ok(_) => { let _ = fs::remove_dir_all(&out); json!({ "error": "No slides came out of that file." }) }
        Err(e) => { let _ = fs::remove_dir_all(&out); json!({ "error": e }) }
    }
}

fn convert(src: &Path, out: &Path, conf: &Path) -> Result<usize, String> {
    let _ = fs::create_dir_all(conf);
    let text = if cfg!(target_os = "macos") {
        let script = conf.join("convert-mac.applescript");
        fs::write(&script, include_str!("convert-mac.applescript")).map_err(|e| e.to_string())?;
        Command::new("osascript").arg(&script).arg(src).arg(out).output().map_err(|e| e.to_string())?
    } else {
        let script = conf.join("convert-win.ps1");
        // with a BOM, so Windows PowerShell reads the script as UTF-8
        fs::write(&script, format!("\u{feff}{}", include_str!("convert-win.ps1"))).map_err(|e| e.to_string())?;
        quiet(Command::new("powershell").args(["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File"]).arg(&script).arg("-Src").arg(src).arg("-Out").arg(out))
            .output().map_err(|e| e.to_string())?
    };
    let said = String::from_utf8_lossy(&text.stdout).to_string();
    let line = said.lines().rev().find(|l| l.starts_with("SLIDES ") || l.starts_with("ERROR ")).unwrap_or("").to_string();
    if let Some(n) = line.strip_prefix("SLIDES ") { return n.trim().parse().map_err(|_| "The slides could not be counted.".to_string()); }
    if let Some(e) = line.strip_prefix("ERROR ") { return Err(e.to_string()); }
    Err(format!("The presentation could not be turned into pictures. {}", String::from_utf8_lossy(&text.stderr).lines().next().unwrap_or("")))
}
