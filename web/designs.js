/* The operator's own designs for lyrics and Bible verses: one for each of lyrics-fs, lyrics-lt, bible-fs, bible-lt,
   kept in state.settings.designs[key] (only what was changed; the rest comes from here).
   design = { on: use it on the hall screen instead of the church's graphic,
              h, bottom: lower third only: its height and its distance from the bottom (% of the screen),
              bg: { src, kind: 'image' | 'video' | '' (none: the hall background shows through), name,
                    fit: 'cover' (crop to fill) | 'contain' (whole picture) | 'fill' (stretch), x, y (which part shows, %), zoom (%),
                    color, dim (the colour over the picture, 0-100 %) },
              shadow: a shadow under the texts,
              els: { name: { show, x, y, w, h (% of the design's box), size (px on a 1920 x 1080 screen; shrinks to fit the box),
                             color, align, bold, italic, upper, font, text (the footer's own words) } } } */
window.DESIGNS = (() => {
  const T = (x, y, w, h, size, more) => Object.assign({ show: true, x, y, w, h, size, color: '#ffffff', align: 'center', bold: false, italic: false, upper: false, font: 'Montserrat' }, more || {});
  const gold = '#ffc23d', soft = '#ffe3a3';
  const BASE = {
    'lyrics-fs': { on: false, bg: { kind: '', src: '', fit: 'cover', x: 50, y: 50, zoom: 100, color: '#000000', dim: 45 }, shadow: true, els: {
      title: T(6, 7, 88, 8, 40, { color: gold, bold: true, upper: true }),
      section: T(6, 16, 88, 6, 28, { color: soft, upper: true }),
      text: T(6, 26, 88, 40, 76, { bold: true }),
      tr: T(6, 67, 88, 14, 46, { color: soft, italic: true, font: 'Crimson' }),
      credit: T(6, 84, 88, 5, 26, { color: '#d8d8d8' }),
      foot: T(6, 91, 88, 5, 24, { show: false, color: '#d8d8d8', upper: true, text: '' }) } },
    'lyrics-lt': { on: false, h: 30, bottom: 3, bg: { kind: '', src: '', fit: 'cover', x: 50, y: 50, zoom: 100, color: '#04170e', dim: 85 }, shadow: true, els: {
      title: T(3, 5, 60, 14, 26, { color: gold, bold: true, upper: true, align: 'left' }),
      section: T(64, 5, 33, 14, 22, { color: soft, upper: true, align: 'right' }),
      text: T(3, 21, 94, 44, 58, { bold: true }),
      tr: T(3, 66, 94, 22, 38, { color: soft, italic: true, font: 'Crimson' }),
      credit: T(3, 88, 60, 10, 20, { show: false, color: '#d8d8d8', align: 'left' }),
      foot: T(60, 88, 37, 10, 20, { show: false, color: '#d8d8d8', align: 'right', text: '' }) } },
    'bible-fs': { on: false, bg: { kind: '', src: '', fit: 'cover', x: 50, y: 50, zoom: 100, color: '#000000', dim: 45 }, shadow: true, els: {
      ref: T(8, 9, 84, 10, 56, { color: gold, bold: true }),
      text: T(8, 22, 84, 60, 60, { font: 'Crimson' }),
      version: T(8, 84, 84, 6, 28, { color: '#d8d8d8', upper: true }),
      foot: T(8, 91, 84, 5, 24, { show: false, color: '#d8d8d8', upper: true, text: '' }) } },
    'bible-lt': { on: false, h: 30, bottom: 3, bg: { kind: '', src: '', fit: 'cover', x: 50, y: 50, zoom: 100, color: '#04170e', dim: 85 }, shadow: true, els: {
      ref: T(3, 6, 70, 20, 36, { color: gold, bold: true, align: 'left' }),
      version: T(74, 6, 23, 20, 24, { color: '#d8d8d8', align: 'right', upper: true }),
      text: T(3, 30, 94, 62, 40, { font: 'Crimson', align: 'left' }),
      foot: T(60, 88, 37, 10, 20, { show: false, color: '#d8d8d8', align: 'right', text: '' }) } },
  };
  const NAMES = { title: 'Song title', section: 'Verse / Chorus', text: 'The words', tr: 'Twi line (translation)', credit: 'Artist / credit', foot: 'Footer (your own words)', ref: 'Reference (John 3:16)', version: 'Version (KJV)' };
  const FONTS = ['Montserrat', 'Crimson', 'Segoe UI', 'Arial', 'Arial Black', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Impact', 'Calibri', 'Cambria'];
  const clone = x => JSON.parse(JSON.stringify(x));
  // the design as saved, on top of the defaults
  function get(state, key) {
    const d = clone(BASE[key]), own = ((state && state.settings && state.settings.designs) || {})[key] || {};
    for (const k of Object.keys(own)) if (k === 'bg') Object.assign(d.bg, own.bg); else if (k === 'els') { for (const e of Object.keys(own.els || {})) if (d.els[e]) Object.assign(d.els[e], own.els[e]); } else d[k] = own[k];
    return d;
  }
  return { BASE, NAMES, FONTS, get };
})();
