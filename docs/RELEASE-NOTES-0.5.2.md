## Fix: Stream and Record › Program would not start

- 0.5.1 stopped straight away with "Error opening input files": the ffmpeg that comes with the app (version 9)
  no longer takes one of the options the app gave it. Fixed.
- A stream, test run or recording with a sound input now ends properly when you press End / Stop (the test file
  and the recording are finished and play).

Everything in 0.5.1 (the Program feed, Settings › Program output 4K / 1080p / 720p) is included.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
