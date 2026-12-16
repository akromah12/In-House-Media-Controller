## In House Media Controller 0.5.7

### Rundown: a video cue takes over the screen
- Going to a cue with a picture (a video, a background, a song's words, a verse, a graphic) now replaces what is waiting
  in Preview. Before, a video or background cue kept any words left in Preview, and both went to the hall screen
  together: the video played behind the old words.
- A cue that is only a lower third, a ticker or music now goes on top of what is on the hall screen, and leaves the
  words or graphic there as they are.

### Updating
Install the new version over the old one. There is no need to uninstall first: your settings, rundowns and Hall Media
are kept.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
