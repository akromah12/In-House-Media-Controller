## In House Media Controller 0.5.6

### Clicks no longer wait
- Take, Preview, backgrounds, music and every other click now reach the hall screen, the stream and the recording
  straight away. Before, each part of the app (the control window, its Preview and Hall screen monitors, the hall
  screens, the stream / recording feed, Multiview) kept its own update connection open. The app's browser allows only
  6 connections at once, so a click could wait in a queue for many seconds, or not go through at all.
- Now one part of the app holds a single update connection and passes every change to the others. If that part closes,
  another takes over by itself.

### Updating
Install the new version over the old one. There is no need to uninstall first: your settings, rundowns and Hall Media
are kept.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
