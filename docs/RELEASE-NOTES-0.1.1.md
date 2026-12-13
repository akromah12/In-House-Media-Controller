## Presentations on the hall screen

- New **Presentations** tab: **Import a presentation** (PowerPoint or PDF; on a Mac also Keynote) or **Import a folder of pictures** (slides exported as pictures).
- The app turns each slide into a picture once, so the show never depends on PowerPoint during the service.
  - Windows: PowerPoint files need PowerPoint installed. PDF works without anything else.
  - Mac: Keynote, PowerPoint and PDF files need Keynote (free from the App Store). PDF works without anything else.
  - Videos and animations inside a presentation do not come across: put videos in Hall Media.
- Click a slide to put it in Preview, double-click to show it now. **P** puts the chosen presentation in Preview.
- On the hall screen **→ / PgDn** next slide, **← / PgUp** back, so a presentation clicker works. Preview always shows the next slide.
- Slides are kept in `Documents/<app name>/Presentations`; **Delete** removes only those pictures, never your file.

### Mac: if the app "is damaged" or will not open
```
xattr -cr "/Applications/ANZGAC In House Media Controller.app"
```
(MGSDAC: `xattr -cr "/Applications/MGSDAC In House Media Controller.app"`)
