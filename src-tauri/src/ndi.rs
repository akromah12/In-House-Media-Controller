//! NDI in and out. The app does not carry NDI itself: it uses the free NDI runtime (it comes with NDI Tools, or on its
//! own from ndi.video), found and loaded only when NDI is used. NDI® is a registered trademark of Vizrt NDI AB.
//!   sources()   the NDI sources on the network
//!   Out         a picture of this app (the hall, Live or another mix) as an NDI source: raw pictures from ffmpeg
//!   In          a source's pictures and sound, for a camera of the Cameras page (netcam.rs)
use libloading::{Library, Symbol};
use std::ffi::{c_char, c_void, CStr, CString};
use std::io::Read;
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

#[repr(C)] #[derive(Clone, Copy)] struct Source { name: *const c_char, url: *const c_char }
#[repr(C)] struct FindCreate { local: bool, groups: *const c_char, ips: *const c_char }
#[repr(C)] struct SendCreate { name: *const c_char, groups: *const c_char, clock_video: bool, clock_audio: bool }
#[repr(C)] struct RecvCreate { source: Source, color: i32, bandwidth: i32, fields: bool, name: *const c_char }
#[repr(C)] pub struct Video { w: i32, h: i32, fourcc: u32, fps_n: i32, fps_d: i32, aspect: f32, format: i32, timecode: i64, data: *mut u8, stride: i32, meta: *const c_char, timestamp: i64 }
#[repr(C)] pub struct Audio { rate: i32, ch: i32, n: i32, timecode: i64, data: *mut f32, stride: i32, meta: *const c_char, timestamp: i64 }
#[repr(C)] struct Audio16 { rate: i32, ch: i32, n: i32, timecode: i64, reference: i32, data: *mut i16 }
type P = *mut c_void;

struct Lib {
    _l: Library,
    find_create: unsafe extern "C" fn(*const FindCreate) -> P,
    find_get: unsafe extern "C" fn(P, *mut u32) -> *const Source,
    send_create: unsafe extern "C" fn(*const SendCreate) -> P,
    send_video: unsafe extern "C" fn(P, *const Video),
    send_audio: unsafe extern "C" fn(P, *const Audio16),
    send_destroy: unsafe extern "C" fn(P),
    recv_create: unsafe extern "C" fn(*const RecvCreate) -> P,
    recv_capture: unsafe extern "C" fn(P, *mut Video, *mut Audio, *mut c_void, u32) -> i32,
    recv_free_v: unsafe extern "C" fn(P, *const Video),
    recv_free_a: unsafe extern "C" fn(P, *const Audio),
    recv_destroy: unsafe extern "C" fn(P),
    version: String,
}
unsafe impl Send for Lib {}
unsafe impl Sync for Lib {}

const NONE: &str = "NDI is not on this computer yet: install the free NDI Tools (ndi.video/tools), then try again.";

fn places() -> Vec<PathBuf> {
    let file: &[&str] = if cfg!(windows) { &["Processing.NDI.Lib.x64.dll"] } else if cfg!(target_os = "macos") { &["libndi.dylib"] } else { &["libndi.so.6", "libndi.so.5", "libndi.so"] };
    let mut dirs: Vec<PathBuf> = ["NDI_RUNTIME_DIR_V6", "NDI_RUNTIME_DIR_V5", "NDI_RUNTIME_DIR_V4"].iter().filter_map(|k| std::env::var_os(k)).map(PathBuf::from).collect();
    if cfg!(windows) {
        for r in ["ProgramFiles", "ProgramW6432"] { if let Some(p) = std::env::var_os(r) {
            for d in ["NDI/NDI 6 Runtime/v6", "NDI/NDI 6 Tools/Runtime", "NDI/NDI 5 Runtime/v5", "NDI/NDI 5 Tools/Runtime"] { dirs.push(PathBuf::from(&p).join(d)); }
        } }
    } else { for d in ["/usr/local/lib", "/opt/homebrew/lib", "/Library/NDI SDK for Apple/lib/macOS", "/usr/lib"] { dirs.push(d.into()); } }
    // full paths only: never a library from whatever folder the app was started in
    dirs.iter().filter(|d| d.is_absolute()).flat_map(|d| file.iter().map(move |f| d.join(f))).filter(|p| p.is_file()).collect()
}
fn open(p: PathBuf) -> Option<Lib> {
    unsafe {
        let l = Library::new(p).ok()?;
        macro_rules! f { ($n:literal) => {{ let s: Symbol<_> = l.get($n).ok()?; *s }} }
        let init: unsafe extern "C" fn() -> bool = f!(b"NDIlib_initialize\0");
        if !init() { return None; }
        let ver: unsafe extern "C" fn() -> *const c_char = f!(b"NDIlib_version\0");
        let version = CStr::from_ptr(ver()).to_string_lossy().to_string();
        Some(Lib {
            find_create: f!(b"NDIlib_find_create_v2\0"), find_get: f!(b"NDIlib_find_get_current_sources\0"),
            send_create: f!(b"NDIlib_send_create\0"), send_video: f!(b"NDIlib_send_send_video_v2\0"),
            send_audio: f!(b"NDIlib_util_send_send_audio_interleaved_16s\0"), send_destroy: f!(b"NDIlib_send_destroy\0"),
            recv_create: f!(b"NDIlib_recv_create_v3\0"), recv_capture: f!(b"NDIlib_recv_capture_v2\0"),
            recv_free_v: f!(b"NDIlib_recv_free_video_v2\0"), recv_free_a: f!(b"NDIlib_recv_free_audio_v2\0"), recv_destroy: f!(b"NDIlib_recv_destroy\0"),
            version, _l: l,
        })
    }
}
/// the runtime: once found it stays loaded; not found is asked again (it can be installed while the app is open)
fn lib() -> Result<&'static Lib, String> {
    static L: OnceLock<Lib> = OnceLock::new();
    static LOOK: Mutex<()> = Mutex::new(());
    if let Some(l) = L.get() { return Ok(l); }
    let _g = LOOK.lock().unwrap();
    if let Some(l) = L.get() { return Ok(l); }
    match places().into_iter().find_map(open) { Some(l) => Ok(L.get_or_init(|| l)), None => Err(NONE.into()) }
}

struct Finder(P);
unsafe impl Send for Finder {}
/// the sources on the network now (the finder keeps looking from the first time it is asked)
pub fn sources() -> serde_json::Value {
    static F: Mutex<Option<Finder>> = Mutex::new(None);
    let l = match lib() { Ok(l) => l, Err(e) => return serde_json::json!({ "found": false, "error": e, "sources": [] }) };
    let mut g = F.lock().unwrap();
    if g.is_none() {
        let p = unsafe { (l.find_create)(&FindCreate { local: true, groups: std::ptr::null(), ips: std::ptr::null() }) };
        if p.is_null() { return serde_json::json!({ "found": true, "version": l.version, "sources": [] }); }
        *g = Some(Finder(p));
        std::thread::sleep(Duration::from_millis(1200));
    }
    let mut n = 0u32; let mut v = Vec::new();
    unsafe {
        let s = (l.find_get)(g.as_ref().unwrap().0, &mut n);
        if !s.is_null() { for i in 0..n as usize { let x = *s.add(i); if !x.name.is_null() { v.push(CStr::from_ptr(x.name).to_string_lossy().to_string()); } } }
    }
    v.sort();
    serde_json::json!({ "found": true, "version": l.version, "sources": v })
}

/// NDI out: one source. The pictures come from ffmpeg's stdout (UYVY), the sound from a local socket (16-bit stereo).
struct Sender(P);
unsafe impl Send for Sender {}
unsafe impl Sync for Sender {}
impl Drop for Sender { fn drop(&mut self) { if let Ok(l) = lib() { unsafe { (l.send_destroy)(self.0) } } } }
pub struct Out { s: Arc<Sender>, w: i32, h: i32, fps: i32, audio: TcpListener }
impl Out {
    pub fn open(name: &str, w: i32, h: i32, fps: i32) -> Result<Out, String> {
        let l = lib()?;
        let n = CString::new(name).map_err(|_| "bad name".to_string())?;
        let p = unsafe { (l.send_create)(&SendCreate { name: n.as_ptr(), groups: std::ptr::null(), clock_video: true, clock_audio: false }) };
        if p.is_null() { return Err(format!("NDI could not start \"{}\": is another source with this name on this computer?", name)); }
        let audio = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| e.to_string())?;
        Ok(Out { s: Arc::new(Sender(p)), w, h, fps, audio })
    }
    pub fn audio_url(&self) -> String { format!("tcp://127.0.0.1:{}", self.audio.local_addr().map(|a| a.port()).unwrap_or(0)) }
    /// sends until ffmpeg ends
    pub fn run(self, mut pic: std::process::ChildStdout) {
        let Ok(l) = lib() else { return };
        let Out { s, w, h, fps, audio } = self;
        let done = Arc::new(AtomicBool::new(false));
        let (s2, d2) = (s.clone(), done.clone());
        std::thread::spawn(move || {
            let _ = audio.set_nonblocking(true);
            let mut c = loop {
                if let Ok((c, a)) = audio.accept() { if a.ip().is_loopback() { break c; } }
                if d2.load(Ordering::Relaxed) { return; }
                std::thread::sleep(Duration::from_millis(20));
            };
            let _ = c.set_nonblocking(false);
            let mut b = vec![0u8; 960 * 4];
            let mut pcm = vec![0i16; 960 * 2];
            while c.read_exact(&mut b).is_ok() {
                for (i, x) in b.chunks_exact(2).enumerate() { pcm[i] = i16::from_le_bytes([x[0], x[1]]); }
                unsafe { (l.send_audio)(s2.0, &Audio16 { rate: 48000, ch: 2, n: 960, timecode: i64::MAX, reference: 0, data: pcm.as_mut_ptr() }) }
            }
        });
        std::thread::spawn(move || {
            let mut b = vec![0u8; (w * h * 2) as usize];
            while pic.read_exact(&mut b).is_ok() {
                let v = Video { w, h, fourcc: u32::from_le_bytes(*b"UYVY"), fps_n: fps * 1000, fps_d: 1000, aspect: w as f32 / h as f32, format: 1, timecode: i64::MAX, data: b.as_mut_ptr(), stride: w * 2, meta: std::ptr::null(), timestamp: 0 };
                unsafe { (l.send_video)(s.0, &v) }
            }
            done.store(true, Ordering::Relaxed);
        });
    }
}

/// NDI in: one source, connected until dropped (it connects again by itself when the source comes back)
pub struct In { p: P }
unsafe impl Send for In {}
pub enum Got { Video { w: i32, h: i32, uyvy: Vec<u8> }, Audio { rate: i32, pcm: Vec<i16> }, Nothing }
impl In {
    pub fn open(source: &str) -> Result<In, String> {
        let l = lib()?;
        let n = CString::new(source).map_err(|_| "bad name".to_string())?;
        let me = CString::new("In House Media Controller").unwrap();
        // 0 = BGRX/BGRA, 1 = UYVY (with BGRA for see-through sources), bandwidth 100 = the full picture
        let p = unsafe { (l.recv_create)(&RecvCreate { source: Source { name: n.as_ptr(), url: std::ptr::null() }, color: 1, bandwidth: 100, fields: false, name: me.as_ptr() }) };
        if p.is_null() { return Err("NDI could not connect.".into()); }
        Ok(In { p })
    }
    pub fn next(&mut self, wait_ms: u32) -> Got {
        let Ok(l) = lib() else { return Got::Nothing };
        unsafe {
            let (mut v, mut a): (Video, Audio) = (std::mem::zeroed(), std::mem::zeroed());
            match (l.recv_capture)(self.p, &mut v, &mut a, std::ptr::null_mut(), wait_ms) {
                1 => {
                    let mut out = Vec::new();
                    // UYVY, or UYVA (its picture first, then the see-through part, which is left out)
                    let known = v.fourcc == u32::from_le_bytes(*b"UYVY") || v.fourcc == u32::from_le_bytes(*b"UYVA");
                    let bgr = v.fourcc == u32::from_le_bytes(*b"BGRA") || v.fourcc == u32::from_le_bytes(*b"BGRX");
                    let (w, h) = (v.w & !1, v.h);
                    if !v.data.is_null() && w > 0 && h > 0 && v.stride > 0 {
                        for y in 0..h as usize {
                            let row = v.data.add(y * v.stride as usize);
                            if known { out.extend_from_slice(std::slice::from_raw_parts(row, w as usize * 2)); }
                            else if bgr {
                                let r = std::slice::from_raw_parts(row, w as usize * 4);
                                for p in r.chunks_exact(8) {
                                    let y = |p: &[u8]| (16.0 + 0.0620 * p[0] as f32 + 0.6142 * p[1] as f32 + 0.1826 * p[2] as f32) as u8;
                                    let (b, g, r) = ((p[0] as f32 + p[4] as f32) / 2.0, (p[1] as f32 + p[5] as f32) / 2.0, (p[2] as f32 + p[6] as f32) / 2.0);
                                    out.extend([(128.0 + 0.4392 * b - 0.3386 * g - 0.1006 * r) as u8, y(&p[0..4]), (128.0 - 0.0403 * b - 0.3989 * g + 0.4392 * r) as u8, y(&p[4..8])]);
                                }
                            }
                        }
                    }
                    (l.recv_free_v)(self.p, &v);
                    if out.is_empty() { Got::Nothing } else { Got::Video { w, h, uyvy: out } }
                }
                2 => {
                    let mut pcm = Vec::new();
                    if !a.data.is_null() && a.ch > 0 && a.n > 0 {
                        let ch = |c: usize| std::slice::from_raw_parts((a.data as *const u8).add(c * a.stride as usize) as *const f32, a.n as usize);
                        let (x, y) = (ch(0), ch(if a.ch > 1 { 1 } else { 0 }));
                        for i in 0..a.n as usize { for s in [x[i], y[i]] { pcm.push((s.clamp(-1.0, 1.0) * 32767.0) as i16); } }
                    }
                    let rate = a.rate;
                    (l.recv_free_a)(self.p, &a);
                    if pcm.is_empty() { Got::Nothing } else { Got::Audio { rate, pcm } }
                }
                _ => Got::Nothing,
            }
        }
    }
}
impl Drop for In { fn drop(&mut self) { if let Ok(l) = lib() { unsafe { (l.recv_destroy)(self.p) } } } }
