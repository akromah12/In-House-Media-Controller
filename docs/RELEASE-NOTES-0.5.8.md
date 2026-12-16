## In House Media Controller 0.5.8: Master sound, like vMix and OBS

### Master: what goes live
- New at the top of **Audio**: **Master**. Everything the stream and the recording send passes through it: the
  Program's own sound (videos and music, with its own fader and mute) and every audio input set to **M**.
- Bring the whole band in: send the mixer's livestream / aux mix (mics, piano, band, guitar, bass...) into this computer
  through a USB audio interface or line in, add it under **Sound coming in**, and press **M**. It goes live with the
  videos and music, through the Master fader, mute and a limiter (so it never distorts).
- Each input on Master has its own fader and mute, and a **delay** (in its settings) if the sound is ahead of the picture.
- **Check the levels**: the Master meters run before going live, without sending anything anywhere.
- The hall speakers are not changed by Master: it is only what goes live.
- Stream and Record: the first sound choice is now **Master**. An input already on Master is not added a second time.

### Fixed
- The "no sound on the stream / recording" warning now reads the Master level through the app, so it works in the
  installed app (0.5.7's warning could not hear the Program feed).

### Updating
Install the new version over the old one. There is no need to uninstall first: your settings, rundowns and Hall Media
are kept. Windows: the first stream or recording after updating may take a few seconds longer to start.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)

Master works on Windows (it is mixed in the Program feed, which records itself). On a Mac, Stream and Record keep
taking one sound input as before.
