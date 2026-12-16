## In House Media Controller 0.5.7

### Rundown: a video cue takes over the screen
- Going to a cue with a picture (a video, a background, a song's words, a verse, a graphic) now replaces what is waiting
  in Preview. Before, a video or background cue kept any words left in Preview, and both went to the hall screen
  together: the video played behind the old words.
- A cue that is only a lower third, a ticker or music now goes on top of what is on the hall screen, and leaves the
  words or graphic there as they are.

### Preview is emptied after Take
- After Take, the words / verse / slide / graphic that went out leave Preview, so nothing old can go out again by
  mistake with the next cue. Settings › Program output › **Empty Preview after Take** (on) turns this off.

### Videos and music at the same loudness
- **Even out the sound** (Settings › Program output, on): the app measures each video and song once (in the background)
  and turns the quiet ones up and the loud ones down, through a limiter, so the hall, the stream and the recording do
  not jump in volume between a song and a video. Each item's own volume slider still works on top.

### A warning when the stream or recording goes silent
- While streaming or recording with only the Program's own sound (no microphone or mixer picked), the app warns when
  nothing has been heard for 10 seconds.

### Clearer
- Stream and Record: the first sound choice now says **Program sound only (no extra input)** instead of "No sound": the
  videos and music are always in the stream and the recording.
- Sample text in empty boxes (such as the announcement's "e.g. Youth Camp 2027") is dim and slanted, so an empty box is
  never taken for a filled one.

### Updating
Install the new version over the old one. There is no need to uninstall first: your settings, rundowns and Hall Media
are kept.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
