## In House Media Controller 0.5.10

### Fixed
- **The app could start half-working when it opened on the Audio page.** In 0.5.8 and 0.5.9, if the app was closed on
  the Audio page, the next start stopped while drawing Master, and the Stream and Record pages that come after it were
  not set up. It now starts fully, on any page.

### Checked in the installed app (0.5.9)
- Master: an audio input set to **M** opens in the Program feed and is heard on Master (the meters show it), and the
  Program feed still records only itself.

### Updating
Install the new version over the old one. There is no need to uninstall first: your settings, rundowns and Hall Media
are kept.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
