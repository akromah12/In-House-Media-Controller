# Plug-ins

A plug-in is a folder with a web page and a file `plugin.json`. Zip the folder and add it on the **Plug-ins** page. The three in
`web/plugins` are good examples to copy.

## plugin.json
```json
{
  "id": "goal-bar",
  "name": "Goal bar",
  "version": "1.0",
  "author": "Your name",
  "about": "One line about it",
  "icon": "bar-chart-line",
  "kind": "graphic",
  "full": false,
  "fields": [
    { "k": "title", "label": "What it is for", "def": "Building fund" },
    { "k": "place", "label": "Where", "type": "select", "def": "bottom", "options": [["bottom", "Bottom"], ["top", "Top"]] }
  ]
}
```
- `id`: small letters, numbers and `-`. A plug-in with the same id is replaced.
- `kind`: `graphic` (goes on the screens) or `panel` (a page with buttons for the operator).
- `full` (graphic): true = full screen; false = over the picture, on an overlay.
- `fields` (graphic): what the operator can type. `type`: text, area, number, color, date, time, select or image (a picture or SVG; the field is its address). `hint`: a line of help under it; `rows`: the height of an area.
- `icon`: a name from icons.getbootstrap.com. `page`: another page than `index.html`. `height` (panel): in pixels.
- `can` (panel): `["control"]` lets it press the app's buttons. The operator is told when it is added.

## A graphic
The page is 1920 x 1080 with a see-through background. In its address: `f` = the fields, `c` = the church's colours and name.
```js
const Q = new URLSearchParams(location.search), f = JSON.parse(Q.get('f')), c = JSON.parse(Q.get('c')); // c.main, c.hi, c.dark, c.name
```

## What is on the screen
The app sends a message each time it changes:
```js
onmessage = e => { if (e.data.ih === 'state') console.log(e.data.now); }; // kind, song, line, ref, text, deck, slide, slides
```
A panel also gets `preview`, `dest`, `words`, `overlays`, `live` and `song`.

## Pressing a button (panel, with "can": ["control"])
```js
parent.postMessage({ ih: 'do', a: 'next' }, '*');              // any shortcut: take, next, back, clear, words, ov1, destLive...
parent.postMessage({ ih: 'do', a: 'stageMsg', v: 'Hello' }, '*');
```
Going live and recording cannot be done by a plug-in.

## What a plug-in cannot do
It runs in a closed box: no files, no settings, no stream keys, no saved data. It can load things from the internet over https.
