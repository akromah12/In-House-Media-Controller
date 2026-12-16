## In House Media Controller 0.5.9: Master finds every sound input

### Fixed
- **Master: inputs now open on the stream and the recording.** In 0.5.8 the Program feed (the window that makes the
  stream and the recording) could not see the computer's sound inputs by name, so an input set to **M** showed
  "not found" on the Audio page and was not heard live. Now the feed sees every input (USB audio interfaces and mixers,
  line in, microphones, capture cards) and opens the ones set to M.
- An input added as "the computer's default input" is opened as the default if it cannot be found by name.

### Updating
Install the new version over the old one. There is no need to uninstall first: your settings, rundowns and Hall Media
are kept.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
