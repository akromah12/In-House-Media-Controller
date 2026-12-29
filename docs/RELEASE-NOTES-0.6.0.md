## In House Media Controller 0.6.0: your own streaming platform

### New
- **In House / Live / Both**, beside Take: send to the hall only, the stream only, or both. A third monitor shows **Live**.
- **Live has its own look** (Outputs): for example full words in the hall, and a lower third over the camera on the stream.
  One Next or a clicker moves both.
- **Screens for Live**: Starting soon, Back soon, Thank you. The hall is not changed.
- **Design**: make your own lower thirds, titles, tickers and countdowns, with animations in and out. 8 ready-made ones to start from. Drop or paste
  your own pictures and **vectors (SVG)** on it, give a logo any colour, and use 13 vector shapes (star, heart, cross, ribbon...).
- **Inputs**: every camera, sound, song, slide and graphic in one list, each with **Edit**. The pencil on a monitor changes the
  words that are up now.
- **Outputs**: up to 6 pictures (mixes), each to its own display, window, NDI, stream or recording.
- **Graphics chips make the video**: NVIDIA, AMD, Intel, and Apple M1 and later. 30 or 60 pictures a second.
- **Safer streaming**: the quality goes down by itself when the internet or the computer is too slow; one lost destination does
  not stop the others; a YouTube backup server; record while live.
- **Replay** (last 10 seconds to 2 minutes) and **Clip** (cut the sermon out of a recording).
- **Sound**: tone, compressor, noise gate, music down under voices, and a loudness meter.
- **Cameras**: NDI, RTSP, SRT and RTMP cameras, colour, crop, mirror and green screen.
- **Stage screen**: the words now and next, song notes, a clock, a sermon timer, and messages from you. On a display, or a tablet
  on the same Wi-Fi.
- **Guests**: people join by a link on their phone or computer. Each one is a camera and a sound input.
- **Plug-ins**: more graphics and panels, or any web page as a graphic. Seven to start with: birthdays this week, ways to give with a
  QR code, a countdown to an event, a prayer list, a goal bar, a service sign and big buttons. How to make one: docs/PLUGINS.md.
- **A display or a window as a camera**: show a browser, Zoom or another program.
- **Virtual camera** (Windows): your picture in Zoom, Teams and others.
- **Full backup** in one file, and back again, also on another computer.
- **Remote control** from a phone, a tablet or a Stream Deck, with a PIN (Outputs › Remote control).

### Good to know
- NDI needs the free **NDI Tools** on this computer (ndi.video/tools).
- The **virtual camera** uses the one in **OBS Studio** (free): install OBS once. For sound in Zoom, also a virtual cable (VB-Cable).
- **Guests** connect through **VDO.Ninja**, a free service on the internet.
- **Windows only**: the virtual camera, NDI out, Replay, Master sound, and streaming Live without a window. On the Mac, press **Open in a window**
  on Outputs and pick that window when you go live.
- The first time the remote control is turned on, Windows may ask to allow the app on the network: choose **private networks**.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
