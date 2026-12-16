## Program feed: Program goes to the stream, the recording and the screens

- **Like OBS or vMix**: whatever is in Program goes **live**, into the **recording** and onto **every hall screen**. A
  rundown cue set for some screens only stays on those screens and does not go live.
- **Settings › Program output**: pick **4K, 1080p or 720p**. Stream and Record › Program use that size, whatever
  size the hall screens are.
- **Windows**: the app makes the Program itself, in a window of its own off screen, so nothing has to be shared or
  picked any more. This fixes "Could not start video source" on computers where sharing a window does not work.
  - The Program's own sound (videos, music) goes with it; the sound input you pick (the mixer feed is best) is taken
    straight from the computer and mixed in.
  - The Program recording is now made by ffmpeg: an MP4 that plays even if the computer stops halfway.
  - Streaming and recording at the same time each get their own encoder.
- **Mac**: as before (pick the Output window if asked).

### YouTube: a private test stream
YouTube Studio › Create › Go live › Stream: set **Visibility** to **Private**, copy the **Stream key**, paste it in
Stream › YouTube › Save. Delete the test afterwards in YouTube Studio › Content › Live.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```

(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)

The app includes ffmpeg (LGPL/GPL, ffmpeg.org) for streaming.
