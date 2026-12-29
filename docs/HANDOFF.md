# Handoff: In House Media Controller

The brief is section 5 of `docs/HANDOFF.md` in the livestream repos (ANZGAC-Livestream-Desktop / MGSDAC-Livestream-Desktop).
Same ground rules: never enter the operator's PINs or passwords, keep their personal details out of anything sent
outside, ask before merging or building. Build only when asked, and give each release notes with the Mac `xattr` line.

## Done in 0.1.0 (2026-12-13)
Steps 1-4 of the suggested build order, plus the logo animations:
- Repo, Tauri shell, Control + Output windows, display picker (remembers the display by name, moves the Output back
  when displays change, Output hidden rather than closed).
- Backgrounds: brand stills, brand moving backgrounds (MOTION pages), Hall Media pictures and videos (loop or once,
  with or without sound), black; keys 1-9 / 0, wipe in the church's colours.
- Lyrics following LyricDisplay (FS / LT - Hymn Lyrics), Bible following BibleShow or typed (FS / LT - Bible Verse),
  Preview + Take, Space, Esc, A.
- Lower thirds (Speaker, Program item, Up Next, Custom), ticker, announcement (FS - Announcement).
- Logo opener, camp reveal (ANZGAC only), spin logo loop.
- 0.1.1: Presentations (slides.rs, convert-win.ps1, convert-mac.applescript): PowerPoint / PDF (Windows), Keynote /
  PowerPoint / PDF (Mac, with Keynote) or a folder of pictures, made into slide pictures once in Documents/<app>/Presentations.
  Tested on Windows: the PDF renderer and PowerPoint export (PowerPoint closes again afterwards), the tab, P, Take,
  arrows. Not tested: the file picker in the real app, and the Mac script (no Mac here).
- 0.1.2: Share (share.rs): a read-only words feed on port + 1 (ANZGAC 8198, MGSDAC 8200), only `GET /__words` and
  `GET /__words/bibleshow`, off until Share is pressed (`conf/share.json`). The livestream app 1.0.16 reads it (box "Words
  laptop"); LyricDisplay needs no feed (it answers other computers on 4000 itself, checked on this PC). Tested: the Share box
  in the page. Not tested: share.rs itself (Rust not run here), two real computers.
- Songs without a hymn number show "Song" in the HTML hymn graphics (FS / LT - Hymn Lyrics, Lyrics Band) here. The
  livestream repos still have the old label in those HTML files (their vMix titles were fixed in 1.0.15).

Tested in a browser on the vMix PC with a test server (the pages only; the Rust has not run yet): the real LyricDisplay
7.0.4 (lyrics, credit, "Song" label), BibleShow Data output (verse, next verse), lower thirds, ticker, Up Next,
backgrounds with the wipe, moving background, words off / clear, camp reveal, spin loop, both brands.

## Done in 0.2.0
Own song library (with library folders and LyricDisplay's folders), built-in KJV with search and a Bible set list,
own designs (full screen / lower third), overlays 1-4, Preview / Out / Hide everywhere, logo bug, program rundown, auto
play, footer words, Bootstrap look with light / dark. Lyrics from / Bible from choose the app or LyricDisplay / BibleShow;
Share passes on either. Livestream 1.0.16 (PRs) has the matching Lyrics from / Bible from.

## Done in 0.3.0
Screens (extra hall screens, one window each: server.rs place_extras; output.html?screen=ID; a cue for some screens
leaves the others on held[ID], common.js APP.change), rundown P / play / H and a screen per cue, Graphics (the church's
FS graphics with editable words, Offering QR, Countdown end time, background per graphic: settings.gfx), Videos and
Music players with set lists, Hall Media folders and Add files, 4 stingers with the logo plus own videos, SDAH hymns built
in (hymns/, songs.rs seed_hymns), Google + Paste lyrics, overlays 1-8, announcement list, sticky Preview / Out / Hide.

## Done for 0.5.11 (branch share-presentations): Share passes on the slide
share.rs `GET /__words/slide` ({on, deck, index, count, key, next}) and `/__words/slide/picture?k=KEY` (only the slide on the
hall screen and the next one in Preview). The livestream graphic `FS - Presentation` (1.0.22) follows it. Tested: the real share.rs
with the real pages and stand-in vMix / OBS. Not tested: real vMix / OBS, two real computers.

## Done for 0.6.0 (branch streaming-platform): a streaming platform of its own
- `web/mixes.js` holds who gets what: `settings.dest`, `settings.mixes`, `state.mix`. Every change of the Program goes through
  `APP.change`; use `{ raw: true }` for settings. When the hall and Live part, the side that stays keeps its own place in the
  song (`main.ly`; `APP.songNow` for hymn-feed.js).
- `web/studio.js` (Outputs, Inputs, edit what is up, remote, replay, sound tools) and `web/designer.js` sit on top of
  control.js through `window.IH`; they load before it.
- Rust: `ndi.rs`, `netcam.rs`, `remote.rs`; `stream.rs` got encoders, replay, clips and NDI out; one feed window per picture.
- Tested on Linux with the real Rust code (a stand-in for the Tauri windows), Chrome and ffmpeg: In House / Live / Both with
  songs, slides and the clicker; two RTMP servers, one dropped; recording, replay, clip; SRT camera; NDI in and out;
  green screen; loudness; the phone remote; Design.
- `web/extras.js` + `web/pump.js`: stage screen, guests, plug-ins, web pages, virtual camera, window capture, backup. Pictures made in a
  page (a guest, a window) go to `netcam.rs` (`/pushcam`, `/pushaud`) and are a camera like any other. Window capture has its own
  small window (`cap-ID`), because WV_ARGS makes the Control window take "Output" for every screen request.
- Tested too: the virtual camera's memory read by OBS's own source code; a plug-in that tries to break out; a .zip that tries
  to write outside; guests against a stand-in for the VDO.Ninja server; restore after a loss.
- **Not tested**: VDO.Ninja itself, OBS Virtual Camera in Zoom / Teams on Windows, display capture on Windows and Mac, the built apps on Windows and Mac, real graphics chips, YouTube / Facebook, real NDI cameras, a Stream Deck.
- Not made: signing in to YouTube / Facebook (needs the operator's own Google / Meta developer project).

## Still to do (next steps of the brief)
1. Try the built app on the real hall screen: HDMI and a wireless display, unplug / replug, Mac full screen.
2. Try Presentations on a Mac (Keynote export, PDFKit) and the file picker in the built app.
3. Try several hall screens on real displays (HDMI and wireless), and the Add files pickers on Windows and Mac.
4. Credit on the HTML hymn graphics (the vMix titles have it since livestream 1.0.15).
5. Keep idle loops light (the spin loop and MOTION pages animate all the time).
6. Virtual camera on the Mac (OBS's camera extension there has another way in).

## Testing without building
`bash scripts/use-brand.sh anz`, then a small server that serves `web/`, `brand/gfx` at `/gfx/`, `brand/brand.json`, and
answers `/__displays`, `/__output`, `/__state` (GET: `{"rev":N,"state":...}`, POST with header `X-App: 1`), `/__list?dir=backgrounds|overlays`,
`/__media`, `/__file/NAME`, `/__pres`, `/__slide/DECK/FILE` and `/__bibleshow`. Without `/__events` the pages ask every half second.
