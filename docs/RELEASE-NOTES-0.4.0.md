## Dashboard, cameras, audio, checks before the service

- **Dashboard** (opens first): every input as a card with its preview, the overlay it uses, Preview / Out / Hide,
  and a gear that opens its page.
- **Checks**: press **Run the checks** before the program or service. It says **Ready**, **Almost ready**, or how many
  problems, each with a button to fix it: the hall screen (shown, displays, full screen), LyricDisplay / songs and the
  song set list, BibleShow, the rundown (every slide, picture, video, music file and song its cues use), cameras, sound,
  mute, and that nothing is on the screen yet. **Your own list** for what the app cannot see (projector on, mics...).
- **Audio**:
  - The sound coming in (the mixer feed through a USB audio interface or line in, a microphone, a capture card's
    sound), with a live meter each. **Sound devices on this computer** lists every input with its kind, a **Test**
    meter to find the one with the sound, and **Add**. Multi-channel interfaces: pick the channel.
  - **No sound warning**: a watched input quieter than -50 dB for 10 s (both can be changed) turns red, and the top bar
    and the Audio button flash its name. No beep reaches the hall.
  - **Listen** on headphones. **Mute** the app's sound to the hall: all (**M**), music, or videos.
- **Cameras**: your cameras on the hall screen, full or in **Layouts** (picture in picture, side by side, two, four).
  **Multiview** (all cameras in a grid: automatic, 1 big + 5, 2x2, 3x3, 4x4) in a window you can drag to another
  monitor. **PTZ** works like the camera controller: Cam 1, Cam 2..., 16 named presets, any preset number, arrows,
  zoom, home (VISCA: FoMaKo, PTZOptics, Sony and others).
- **Media** (was Backgrounds): sections for Photos, Backgrounds, Moving backgrounds, Videos, each with its own Add.
- **Screens**: more hall screens on other displays, and network screens (a smart TV, tablet or another computer's
  browser).
- **Shortcuts**: every action can have its own key (Settings › Shortcuts).
- **Settings** in sections, with Designs now inside Settings.

### First start
Windows may ask once to allow the camera and microphone for the app; Mac asks for both (System Settings › Privacy).

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
