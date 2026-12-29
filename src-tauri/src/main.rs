// In House Media Controller: lyrics, Bible, media and graphics on the hall screen (projector / TV), for one church.
// Two windows: Control (what the operator clicks) and Output (borderless, full screen on the display the operator picks).
// Both are pages of a small server that only this computer can reach (127.0.0.1): see README, Network, for what others can reach. Share (share.rs, off
// until turned on) adds a read-only words feed for the livestream app on another computer.
// The church (name, colours, graphics) comes from brand/ in the app's resources, made by scripts/use-brand.sh.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backup;
mod ndi;
mod netcam;
mod netscreen;
mod server;
mod plugins;
mod ptz;
mod remote;
mod share;
mod slides;
mod songs;
mod stream;
mod vcam;

use std::sync::Arc;
use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, WindowEvent};

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let res = app.path().resource_dir()?;
            let conf = app.path().app_config_dir()?;
            let _ = std::fs::create_dir_all(&conf);
            let brand: serde_json::Value = std::fs::read_to_string(res.join("brand").join("brand.json")).ok()
                .and_then(|s| serde_json::from_str(s.trim_start_matches('\u{feff}')).ok()).unwrap_or(serde_json::json!({}));
            let name = brand["app"].as_str().unwrap_or("In House Media Controller").to_string();
            let port = brand["port"].as_u64().unwrap_or(8197) as u16;
            // the operator's own pictures and videos: Documents/<app name>/Hall Media
            let media = dirs::document_dir().or_else(dirs::home_dir).unwrap_or_default().join(&name).join("Hall Media");
            let _ = std::fs::create_dir_all(&media);
            for d in server::MEDIA_DIRS { let _ = std::fs::create_dir_all(media.join(d)); }
            let pres = media.parent().map(|d| d.join("Presentations")).unwrap_or_default();
            let _ = std::fs::create_dir_all(&pres);
            let songs = media.parent().map(|d| d.join("Songs")).unwrap_or_default();
            let _ = std::fs::create_dir_all(&songs);
            // the church's hymns (SDAH English, English + Twi, Twi), built in: copied to Documents/<app>/Hymns the first time
            if let Some(docs) = media.parent() { songs::seed_hymns(&res.join("hymns"), docs, &conf); }
            // Share (off until the operator turns it on): the read-only words feed for the livestream app, see share.rs
            { let (c, d, p) = (conf.clone(), pres.clone(), port); std::thread::spawn(move || share::run(c, d, p)); }
            { let (c, p) = (conf.clone(), port); std::thread::spawn(move || netscreen::run(c, p)); }
            // network cameras (this computer only), and the remote control (off until the operator turns it on)
            std::thread::spawn(move || netcam::run(port));
            { let (c, w, p) = (conf.clone(), res.join("web"), port); std::thread::spawn(move || remote::run(c, w, p)); }
            // the settings, kept once a day (Settings, Backup)
            if let Some(d) = media.parent() { let (c, d, b) = (conf.clone(), d.to_path_buf(), name.clone()); std::thread::spawn(move || backup::daily(c, d, b)); }
            // which graphics chips can encode: found out while the app starts, so Go live does not wait
            std::thread::spawn(|| { stream::encoders(false); });
            let ctx = Arc::new(server::Ctx { web: res.join("web"), brand: res.join("brand"), conf, media, pres, songs, port, app: app.handle().clone() });
            server::start(ctx.clone())?;
            let base = format!("http://127.0.0.1:{}", port);
            WebviewWindowBuilder::new(app, "control", WebviewUrl::External(format!("{}/control.html", base).parse().unwrap()))
                .title(name.clone()).inner_size(1440.0, 900.0).min_inner_size(1100.0, 700.0).additional_browser_args(server::WV_ARGS).build()?;
            WebviewWindowBuilder::new(app, "output", WebviewUrl::External(format!("{}/output.html", base).parse().unwrap()))
                .title(format!("{} - Output", name)).inner_size(960.0, 540.0).decorations(false).visible(false).additional_browser_args(server::WV_ARGS).build()?;
            // puts the Output on its display, and again whenever a display is plugged in or taken away
            std::thread::spawn(move || server::watch_displays(ctx));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("could not start")
        .run(|app, e| {
            // the app is closing: a live stream is ended properly
            if matches!(e, RunEvent::Exit) { stream::stop_all(); }
            if let RunEvent::WindowEvent { label, event, .. } = e {
                match event {
                    // the Output is never closed by accident (Alt+F4 on the hall screen): it is hidden, Control shows it again
                    WindowEvent::CloseRequested { api, .. } if label == "output" => {
                        api.prevent_close();
                        if let Some(w) = app.get_webview_window("output") { let _ = w.hide(); }
                    }
                    // closing Control quits the app
                    WindowEvent::Destroyed if label == "control" => app.exit(0),
                    _ => {}
                }
            }
        });
}
