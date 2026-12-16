## Fix: a still Program no longer stalls the stream

- With nothing moving on the Program (a slide, a verse, a still background), the Program feed sent almost no
  pictures, so the stream started late and YouTube could see a stalled frame rate. The Program feed now always
  sends 30 pictures a second.

Everything in 0.5.1 and 0.5.2 (the Program feed, Settings › Program output 4K / 1080p / 720p, the ffmpeg fix)
is included.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
