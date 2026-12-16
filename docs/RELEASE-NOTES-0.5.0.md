## Record, Stream, camera types, transitions

- **Record**: the Program (the hall screen as the hall sees it) with the sound you pick, and **single recordings** (a
  camera, a screen, or a sound input, each in its own file, e.g. the pulpit camera for the sermon). **Record all**,
  pause, 4K / 1080p / 720p / 480p. Saved a few seconds at a time into Hall Media › Recordings, so nothing is lost if
  the app closes. Play them back on the Record page.
- **Stream**: the Program live to **YouTube, Facebook, Twitch** or any RTMP address, to several at once, in up to
  **4K** (YouTube) or 1080p / 720p / 480p.
  - Stream keys are kept on this computer only (shown as the last 4 characters).
  - **Go live** and **End** ask first. If the internet drops it reconnects by itself until you press End.
  - **Test run (20 s)**: what the viewers would get, saved into Recordings, without going live.
  - Streaming and recording can run at the same time.
- **Cameras**: pick the kind: **USB webcam, capture card, NDI** (through NDI Tools: NDI Webcam Input on Windows, NDI
  Virtual Input on Mac) or a **virtual camera**; the picture size (up to 4K). A camera unplugged and plugged back in
  comes back by itself. **Cameras on this computer** lists them with Test and Add.
- **Transitions** under Take: **Cut, Fade, Dip to black, Slide, Zoom, Wipe, Stinger**, 0.3 to 2.5 s, for Take, Clear
  and Words. **Take with a cut** and each transition can have a key (Settings › Shortcuts).
- Dashboard cards and Checks for Record and Stream.

### First start
Windows may ask once to allow the camera and microphone for the app; Mac asks for both (System Settings › Privacy).
Record › Program and Stream use the **Output** window: if a list of windows comes up, pick it.

### YouTube: a private test stream
YouTube Studio › Create › Go live › Stream: set **Visibility** to **Private**, copy the **Stream key**, paste it in
Stream › YouTube › Save. Delete the test afterwards in YouTube Studio › Content › Live.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)

The app includes ffmpeg (LGPL/GPL, ffmpeg.org) for streaming.
