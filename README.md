# In House Media Controller

A desktop app (Windows and Mac) for the **hall screen** (projector or TV): lyrics, Bible verses, announcements, lower
thirds, a ticker, backgrounds, videos and logo animations, full screen on a second display (HDMI, or a wireless display
such as Miracast or AirPlay). It is separate from the livestream apps and does not touch vMix, OBS or the stream.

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
- **No network.** The app's pages come from a small server on 127.0.0.1 that other computers cannot reach. There is no
  PIN and no remote control. LyricDisplay and BibleShow are read on the same laptop.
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
