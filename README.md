# In House Media Controller

A desktop app (Windows and Mac) for the **hall screen** (projector or TV): lyrics, Bible verses, announcements, lower
thirds, a ticker, backgrounds, videos and logo animations, full screen on a second display (HDMI, or a wireless display
such as Miracast or AirPlay). It can also stream and record by itself. It is separate from the livestream apps and does not touch vMix or OBS.

One repo builds **two apps**, each in its church's look:

| App | Brand folder | Port (this computer only) |
|---|---|---|
| ANZGAC In House Media Controller | `brands/anz` | 8197 |
| MGSDAC In House Media Controller | `brands/mgs` | 8199 |

## How it works
- **Two windows.** *Control* is what the operator uses: Preview on the left, the hall screen on the right, **Take**
  (Enter) in the middle. *Output* is borderless and covers the display chosen at the top of Control ("Hall screen").
  It moves back onto that display when the display is plugged in again. Closing Output only hides it; closing Control quits.
- **Share** (off until pressed): a read-only words feed so the livestream app on the vMix / OBS computer can read the lyrics,
  Bible and the presentation slide on the hall screen from this laptop (see docs/RELEASE-NOTES-0.1.2.md, 0.5.11). Nothing can be changed through it.
- **In House / Live / Both** (`web/mixes.js`): the hall and the stream (Live) are two pictures. Live follows the hall in its
  own look (for example words as a lower third over a camera), or keeps its own content. Up to 6 pictures (Outputs).
- **Stream, record, replay** (`stream.rs`, ffmpeg): several destinations at once, on the graphics chip when there is one
  (NVIDIA, AMD, Intel, Apple M1 and later). On Windows each picture is recorded by an off-screen window; on the Mac the
  operator picks a window.
- **Design** (`web/designer.js`, `web/gfxdraw.js`, `web/graphic.html`): the operator's own lower thirds and full screen
  graphics with animations, kept in `settings.mygfx`.
- **Stage screen** (`web/stage.html`, Stage page): the words now and next, notes (song lines that start with `//`), a clock, a
  timer and messages, on a display or a tablet on the network.
- **Remote guests** (`web/extras.js`): by a link, through VDO.Ninja (its library is in `web/vendor`, MPL 2.0).
- **Plug-ins** (`plugins.rs`, `docs/PLUGINS.md`): graphics and panels made of web pages, shut in a sandbox; and any web page.
- **A display or a window as a camera** (Cameras): a display with ffmpeg; a window through `web/capture.html`.
- **Virtual camera** (`vcam.rs`, Windows): through the camera that comes with OBS Studio; OBS must be installed, not running.
- **Backup** (`backup.rs`, Settings): settings, songs, presentations, media and plug-ins in one .zip in `Documents/<app>/Backups`.
- **Network.** The app's pages come from a small server on 127.0.0.1 (the port in `brand.json`) that other computers cannot
  reach. Only these can be reached, and each is off until it is turned on: Share (port + 1, read only), a network screen
  (port + 10), and the **remote control** (`remote.rs`, port + 20: a 6 digit PIN, locked for a minute after 5 wrong ones).
  Port + 30 (127.0.0.1 only) brings network cameras into the app (`netcam.rs`: RTSP, SRT, RTMP, NDI).
- **NDI** (`ndi.rs`) uses the NDI library of the free NDI Tools when they are installed. It is not part of the app.
- **Remote / Stream Deck**: `http://ADDRESS:PORT/api/do/ACTION?pin=PIN` runs any shortcut, for example `take`, `next`,
  `destLive`, `ov1`; also `cam`, `livecam`, `hold`, `line`, `rd` with `&v=`.
- **Lyrics** from the app's own song library (`songs.rs`, `web/lyrics.js`): `Documents/<app name>/Songs` plus library
  folders used where they are (`libraries.json`; LyricDisplay's folders are added the first time). Or LyricDisplay
  (`gfx/overlays/shared/hymn-feed.js`, a read-only stage client on 127.0.0.1:4000): Lyrics from.
- **Bible** from the built-in KJV (`web/bible/kjv.json`, public domain, made by `scripts/make-kjv.ps1`; `web/bible.js`),
  or BibleShow's Data output (`C:\BibleShow5\Output\data1.xml`): Bible from.
- **Designs** (`web/designs.js`, `web/design.html`): the operator's own lyrics / Bible screens, kept in `settings.designs`.
- **Overlays 1-8** (`program.ov`), **Preview / Take** for everything, and the **rundown** (`state.rundown`): see `web/common.js`.
- The Control window uses Bootstrap 5, Bootstrap Icons and SweetAlert2, in `web/vendor` (MIT, see `LICENSES.txt`).
- **The graphics** are the church's own HTML graphics from the livestream app (`brands/<b>/gfx/overlays`), shown in
  layers: background / video, then the words, overlays 1-8, and on top the opener or the wipe.
- **Hall Media**: the operator's pictures and videos in `Documents/<app name>/Hall Media` (Backgrounds tab, Open folder).
- **Presentations**: PowerPoint, Keynote or PDF made into slide pictures once (Presentations tab), in
  `Documents/<app name>/Presentations`. Windows uses PowerPoint (for PowerPoint files) and its own PDF renderer; the Mac uses Keynote
  and its own PDF reader. Arrow keys, PgUp / PgDn and a clicker move the slides.

## Keys (Control window)
| Key | Does | Key | Does |
|---|---|---|---|
| `Enter` | Take (Preview to the hall screen) | `1`-`9` | background 1-9 to Preview |
| `Space` | hide / show the words (background stays) | `0` | black, now |
| `Esc` | clear the words / verse / announcement | `T` | ticker to Preview |
| `L` | lyrics to Preview | `N` | Up Next to Preview |
| `B` | Bible (follow BibleShow) to Preview | `O` | logo opener |
| `A` | the last of Lyrics / Bible straight to the hall screen | `C` | camp reveal (ANZGAC) |
| `S` | wipe on background change on / off | `R` | spin logo to Preview |
| `F` | Output full screen on / off | `P` | presentation to Preview |
| `→` `PgDn` | next slide (a clicker too) | `←` `PgUp` | slide back |
| `↓` `↑` | next / previous lyric line or verse | `F1`-`F8` | overlay 1-8 in / out |

## Files
- `src-tauri/` the app (Rust): `main.rs` makes the windows, `server.rs` is the local server, display handling, BibleShow.
  `slides.rs` presentations, with `convert-win.ps1` and `convert-mac.applescript` (built into the app).
- `web/` the pages: `control.*`, `output.*`, `common.js` (the shared state; see its top comment).
- `brands/<b>/` each church: `brand.json` (name, id, port), `gfx/` (graphics, fonts, backgrounds, logos), `icons/`.
- `scripts/use-brand.sh <b>` makes the app one church's app (copies `brands/<b>` to `brand/`, sets name and id).

## Building
GitHub Actions (`.github/workflows/build.yml`) builds both apps for Windows and Mac when the version in
`src-tauri/tauri.conf.json` changes on `main`, and puts them on the Releases page. Build only when the operator asks.
Mac: if macOS says the app is damaged, run `xattr -cr "/Applications/<App name>.app"` in Terminal.

Trying the pages without building: `bash scripts/use-brand.sh anz`, then serve the repo's `web/`, `brand/gfx` (at `/gfx/`)
and `brand/brand.json` with any small server that answers `/__state` (GET / POST). See `docs/HANDOFF.md`.
