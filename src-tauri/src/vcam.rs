//! Virtual camera: a picture of the app as a webcam for Zoom, Teams, a browser... A camera driver of its own would have to be
//! signed and installed; OBS brings one (free, Windows), and it shows whatever is put in its shared memory, also when OBS
//! is not running. So OBS must be installed once, and in Zoom the camera is called "OBS Virtual Camera".
//! The memory: a header, then 3 pictures (NV12, each with a 32 byte head), written in turn.
use std::io::Read;
use std::sync::atomic::{fence, Ordering};

const NAME: &str = "OBSVirtualCamVideo";
const HEAD: usize = 32;
const STARTING: u32 = 1;
const READY: u32 = 2;
const STOPPING: u32 = 3;
// where the numbers of the header are, in bytes: write_idx 0, read_idx 4, state 8, offsets 12 16 20, type 24, cx 28, cy 32, interval 40 (u64)
const HEADER: usize = 80;
fn up(n: usize) -> usize { n.div_ceil(32) * 32 }
fn layout(w: usize, h: usize) -> ([usize; 3], usize) {
    let mut size = up(HEADER); let mut at = [0; 3];
    for a in at.iter_mut() { *a = size; size = up(size + w * h * 3 / 2 + HEAD); }
    (at, size)
}

pub struct Out { mem: map::Map, w: usize, h: usize, at: [usize; 3] }
unsafe impl Send for Out {}
impl Out {
    pub fn open(w: usize, h: usize, fps: usize) -> Result<Out, String> {
        if !installed() { return Err("OBS is not on this computer. Install OBS once (obsproject.com, free): its virtual camera is used. OBS does not have to run.".into()); }
        let (at, size) = layout(w, h);
        let (mem, old) = map::Map::open(NAME, size)?;
        let o = Out { mem, w, h, at };
        // still there: a program is looking at it (left over: used again), or OBS itself is sending now
        if old && (o.get(8) != STOPPING || o.get(28) as usize != w || o.get(32) as usize != h) {
            return Err("The virtual camera is in use: stop it in OBS, or close the program that shows it (Zoom, Teams…) and try again.".into());
        }
        if !old { o.put(0, 0); o.put(4, 0); }
        for (i, a) in at.iter().enumerate() { o.put(12 + 4 * i, *a as u32); }
        o.put(24, 0); o.put(28, w as u32); o.put(32, h as u32);
        let gap = 10_000_000u64 / fps.max(1) as u64; o.put(40, gap as u32); o.put(44, (gap >> 32) as u32);
        fence(Ordering::SeqCst); o.put(8, STARTING);
        Ok(o)
    }
    fn put(&self, off: usize, v: u32) { unsafe { std::ptr::write_volatile(self.mem.ptr().add(off) as *mut u32, v) } }
    fn get(&self, off: usize) -> u32 { unsafe { std::ptr::read_volatile(self.mem.ptr().add(off) as *const u32) } }
    fn write(&self, pic: &[u8], ts: u64) {
        let n = self.get(0).wrapping_add(1); self.put(0, n);
        let at = self.at[(n % 3) as usize];
        unsafe {
            std::ptr::copy_nonoverlapping(ts.to_le_bytes().as_ptr(), self.mem.ptr().add(at), 8);
            std::ptr::copy_nonoverlapping(pic.as_ptr(), self.mem.ptr().add(at + HEAD), self.w * self.h * 3 / 2);
        }
        fence(Ordering::SeqCst); self.put(4, n); self.put(8, READY);
    }
    /// pictures from ffmpeg (raw NV12) until it ends
    pub fn run(self, mut pic: std::process::ChildStdout) {
        std::thread::spawn(move || {
            let mut b = vec![0u8; self.w * self.h * 3 / 2]; let t0 = std::time::Instant::now();
            while pic.read_exact(&mut b).is_ok() { self.write(&b, t0.elapsed().as_nanos() as u64); }
        });
    }
}
impl Drop for Out { fn drop(&mut self) { if self.get(8) != 0 { self.put(8, STOPPING); } } }

/// is OBS's camera registered on this computer?
#[cfg(windows)]
pub fn installed() -> bool {
    ["/reg:64", "/reg:32"].iter().any(|v| crate::stream::command(std::path::Path::new("reg")).args(["query", r"HKLM\SOFTWARE\Classes\CLSID\{A3FCE0F5-3493-419F-958A-ABA1250EC20B}", v])
        .stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).status().map(|s| s.success()).unwrap_or(false))
}
#[cfg(not(windows))]
pub fn installed() -> bool { std::env::var("IH_VCAM_TEST").is_ok() }

#[cfg(windows)]
mod map {
    use std::ffi::c_void;
    #[link(name = "kernel32")]
    extern "system" {
        fn CreateFileMappingW(file: *mut c_void, sec: *const c_void, protect: u32, hi: u32, lo: u32, name: *const u16) -> *mut c_void;
        fn MapViewOfFile(h: *mut c_void, access: u32, hi: u32, lo: u32, bytes: usize) -> *mut c_void;
        fn UnmapViewOfFile(p: *const c_void) -> i32;
        fn CloseHandle(h: *mut c_void) -> i32;
        fn GetLastError() -> u32;
    }
    pub struct Map { h: *mut c_void, p: *mut u8 }
    impl Map {
        /// the shared memory of that name, and whether it was there already
        pub fn open(name: &str, size: usize) -> Result<(Map, bool), String> {
            let n: Vec<u16> = name.encode_utf16().chain([0]).collect();
            unsafe {
                // INVALID_HANDLE_VALUE: memory only, no file; PAGE_READWRITE 4; ERROR_ALREADY_EXISTS 183; FILE_MAP_ALL_ACCESS 0xF001F
                let h = CreateFileMappingW(-1isize as *mut c_void, std::ptr::null(), 4, 0, size as u32, n.as_ptr());
                let old = GetLastError() == 183;
                if h.is_null() { return Err("The virtual camera could not be opened.".into()); }
                // (bytes given: a smaller one that is still there fails here, and is not written past its end)
                let p = MapViewOfFile(h, 0xF001F, 0, 0, size) as *mut u8;
                if p.is_null() { CloseHandle(h); return Err("The virtual camera is in use by another program: close it and try again.".into()); }
                Ok((Map { h, p }, old))
            }
        }
        pub fn ptr(&self) -> *mut u8 { self.p }
    }
    impl Drop for Map { fn drop(&mut self) { unsafe { UnmapViewOfFile(self.p as *const c_void); CloseHandle(self.h); } } }
}
// not Windows: a file instead, only for testing the layout (IH_VCAM_TEST)
#[cfg(not(windows))]
mod map {
    use std::cell::UnsafeCell;
    use std::io::{Seek, Write};
    pub struct Map { b: UnsafeCell<Vec<u8>> }
    impl Map {
        pub fn open(_name: &str, size: usize) -> Result<(Map, bool), String> { Ok((Map { b: UnsafeCell::new(vec![0; size]) }, false)) }
        pub fn ptr(&self) -> *mut u8 { unsafe { (*self.b.get()).as_mut_ptr() } }
    }
    impl Drop for Map { fn drop(&mut self) {
        let Ok(p) = std::env::var("IH_VCAM_TEST") else { return };
        if let Ok(mut f) = std::fs::File::create(p) { let _ = f.rewind(); let _ = f.write_all(unsafe { &*self.b.get() }); }
    } }
}
