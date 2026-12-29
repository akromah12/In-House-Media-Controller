/* Design: the operator's own graphics, drawn on a 1920 x 1080 canvas: lower thirds and full screens, with texts, shapes,
   pictures, videos, clocks, countdowns and tickers, each with its way in, its way out and its movement. See gfxdraw.js. */
window.IHdesign = function (IH) {
  const { $, $$, esc, clone, ask, askText, toast, tab, store, fieldRow } = IH, D = GFXD;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const T = (o) => Object.assign({ id: uid(), t: 'text', x: 200, y: 200, w: 800, h: 90, size: 60, color: '#ffffff', align: 'left', in: { k: 'fade', ms: 600, at: 0 }, out: { k: 'fade', ms: 400 } }, o);
  const X = (o) => T(Object.assign({ t: 'box', fill: 'main', size: undefined, color: undefined, align: undefined }, o));
  const I = (o) => T(Object.assign({ t: 'img', src: 'logo', size: undefined, color: undefined, align: undefined }, o));
  const TPL = [
    ['Clean bar', 'lt', () => [X({ name: 'Bar', x: 120, y: 850, w: 900, h: 140, fill: 'dark', radius: 10, shadow: 1, in: { k: 'wiper', ms: 600, at: 0 }, out: { k: 'wiper', ms: 400 } }), X({ name: 'Edge', x: 120, y: 850, w: 14, h: 140, fill: 'hi', in: { k: 'up', ms: 400, at: 0 } }), T({ name: 'Name', field: 'Name', text: 'Pastor John Mensah', x: 165, y: 862, w: 830, h: 70, size: 54, bold: 1, in: { k: 'left', ms: 600, at: 250 } }), T({ name: 'Title', field: 'Title', text: 'Senior Pastor', x: 165, y: 930, w: 830, h: 46, size: 32, color: 'hi', in: { k: 'fade', ms: 500, at: 500 } })]],
    ['Slanted', 'lt', () => [X({ name: 'Back', shape: 'slant', x: 90, y: 905, w: 980, h: 80, fill: 'main', fill2: 'dark', in: { k: 'left', ms: 700, at: 120 }, out: { k: 'left', ms: 450 } }), X({ name: 'Top', shape: 'slant', x: 130, y: 830, w: 760, h: 86, fill: '#ffffff', shadow: 1, in: { k: 'left', ms: 700, at: 0 }, out: { k: 'left', ms: 450 } }), T({ name: 'Name', field: 'Name', text: 'Sister Grace Owusu', x: 175, y: 832, w: 690, h: 82, size: 52, bold: 1, color: 'dark', in: { k: 'fade', ms: 400, at: 500 } }), T({ name: 'Title', field: 'Title', text: 'Choir director', x: 150, y: 908, w: 860, h: 74, size: 36, in: { k: 'fade', ms: 400, at: 650 } })]],
    ['With photo', 'lt', () => [X({ name: 'Card', x: 230, y: 830, w: 900, h: 160, fill: '#000000b3', radius: 80, blur: 14, in: { k: 'wiper', ms: 700, at: 200 } }), X({ name: 'Ring', shape: 'ellipse', x: 120, y: 790, w: 220, h: 220, fill: 'hi', in: { k: 'pop', ms: 600, at: 0 } }), I({ name: 'Photo', field: 'Photo', src: 'logo', x: 130, y: 800, w: 200, h: 200, fit: 'cover', radius: 100, in: { k: 'pop', ms: 600, at: 80 } }), T({ name: 'Name', field: 'Name', text: 'Elder Samuel Boateng', x: 370, y: 845, w: 720, h: 72, size: 52, bold: 1, in: { k: 'up', ms: 500, at: 500 } }), T({ name: 'Topic', field: 'Topic', text: 'Walking in faith', x: 370, y: 915, w: 720, h: 52, size: 34, color: 'hi', in: { k: 'up', ms: 500, at: 620 } })]],
    ['Social corner', 'lt', () => [X({ name: 'Pill', shape: 'pill', x: 1380, y: 60, w: 480, h: 84, fill: '#000000a6', blur: 12, in: { k: 'right', ms: 600, at: 0 }, out: { k: 'right', ms: 400 } }), I({ name: 'Logo', x: 1396, y: 70, w: 64, h: 64, in: { k: 'pop', ms: 500, at: 300 }, loop: { k: 'pulse', s: 4 } }), T({ name: 'Words', field: 'Words', text: '@ourchurch', x: 1474, y: 62, w: 370, h: 80, size: 38, bold: 1, in: { k: 'fade', ms: 400, at: 450 } })]],
    ['News ticker', 'lt', () => [X({ name: 'Strip', x: 0, y: 1000, w: 1920, h: 80, fill: 'dark', in: { k: 'up', ms: 500, at: 0 } }), T({ t: 'ticker', name: 'News', field: 'News (one per line)', text: 'Welcome to our service\nYouth meeting Friday 7 pm\nThank you for your giving', x: 330, y: 1000, w: 1590, h: 80, size: 38, speed: 140, in: { k: 'fade', ms: 500, at: 400 } }), X({ name: 'Label back', x: 0, y: 1000, w: 330, h: 80, fill: 'main', in: { k: 'left', ms: 500, at: 100 } }), T({ name: 'Label', field: 'Label', text: 'NEWS', x: 20, y: 1000, w: 290, h: 80, size: 40, bold: 1, align: 'center', in: { k: 'fade', ms: 400, at: 400 } })]],
    ['Title card', 'fs', () => [X({ name: 'Line', x: 760, y: 640, w: 400, h: 8, fill: 'hi', in: { k: 'zoom', ms: 700, at: 700 } }), T({ name: 'Small line', field: 'Small line', text: 'Today', x: 260, y: 330, w: 1400, h: 70, size: 44, align: 'center', color: 'hi', upper: 1, ls: 10, in: { k: 'down', ms: 600, at: 200 } }), T({ name: 'Title', field: 'Title', text: 'The God who hears', x: 160, y: 410, w: 1600, h: 200, size: 140, bold: 1, align: 'center', shadow: 1, in: { k: 'blur', ms: 900, at: 350 } }), T({ name: 'Line under', field: 'Line under', text: 'Psalm 34:17', x: 260, y: 680, w: 1400, h: 80, size: 54, align: 'center', in: { k: 'up', ms: 600, at: 900 } })], { color: 'dark', color2: 'main' }],
    ['Countdown', 'fs', () => [I({ name: 'Logo', x: 860, y: 120, w: 200, h: 200, in: { k: 'zoom', ms: 700, at: 0 }, loop: { k: 'float', s: 5 } }), T({ name: 'Words', field: 'Words', text: 'We start in', x: 260, y: 370, w: 1400, h: 90, size: 60, align: 'center', color: 'hi', in: { k: 'down', ms: 600, at: 200 } }), T({ t: 'count', name: 'Countdown', min: 10, done: 'Welcome!', x: 260, y: 460, w: 1400, h: 300, size: 260, bold: 1, align: 'center', shadow: 1, in: { k: 'zoom', ms: 700, at: 300 } }), T({ name: 'Line under', field: 'Line under', text: 'Grab a seat, we are glad you are here', x: 260, y: 800, w: 1400, h: 70, size: 44, align: 'center', in: { k: 'fade', ms: 600, at: 700 } })], { color: 'dark', color2: '#000000' }],
    ['Event', 'fs', () => [I({ name: 'Picture', field: 'Picture', src: 'logo', x: 0, y: 0, w: 960, h: 1080, fit: 'cover', in: { k: 'left', ms: 800, at: 0 }, out: { k: 'left', ms: 500 } }), X({ name: 'Edge', shape: 'slant', x: 900, y: -20, w: 80, h: 1120, fill: 'hi', in: { k: 'down', ms: 700, at: 200 } }), T({ name: 'Headline', field: 'Headline', text: 'Youth Camp', x: 1060, y: 250, w: 780, h: 220, size: 110, bold: 1, in: { k: 'right', ms: 700, at: 350 } }), T({ name: 'Details', field: 'Details', text: 'Three days of worship, friends and the outdoors.', x: 1060, y: 490, w: 780, h: 220, size: 46, valign: 'top', in: { k: 'fade', ms: 600, at: 700 } }), X({ name: 'Date back', shape: 'pill', x: 1060, y: 760, w: 520, h: 100, fill: 'main', in: { k: 'pop', ms: 600, at: 900 } }), T({ name: 'Date', field: 'Date', text: '12-14 January', x: 1080, y: 760, w: 480, h: 100, size: 46, bold: 1, align: 'center', in: { k: 'fade', ms: 400, at: 1100 } })], { color: 'dark' }],
    ['Empty lower third', 'lt', () => []], ['Empty full screen', 'fs', () => [], { color: 'dark' }],
  ];
  const all = () => APP.state.settings.mygfx || [], find = id => all().find(g => g.id === id);
  let g = null, sel = '', undo = [], redo = [], saveT = 0, busy = false, scale = .5;
  const vals = store.get('dgVals', {});      // the words typed for each graphic, for the next time it goes up
  const L = () => g && g.layers.find(x => x.id === sel);
  const fieldsOf = (x, v) => Object.fromEntries(D.fields(x).map(l => [l.id, (v || {})[l.id] != null ? v[l.id] : l.t === 'img' ? l.src || '' : l.text || '']));

  /* ---------- on the screens */
  const count = x => (x.layers || []).find(l => l.t === 'count' && !l.hide && !l.at);
  IH.ownItem = (x, v) => { const f = fieldsOf(x, v || vals[x.id]); return x.kind === 'fs' ? Object.assign({ type: 'own', own: x.id, label: x.name, fields: f }, count(x) ? { min: +count(x).min || 10 } : {}) : { kind: 'lt', lt: { kind: 'own', own: x.id, name: x.name, fields: f } }; };
  IH.ownCue = x => { const it = IH.ownItem(x); if (x.kind === 'fs') return { label: x.name, cue: { main: it } }; const ov = Array(8).fill(null); ov[IH.ovCh('lt') - 1] = it; return { label: x.name, cue: { ov, at: IH.ovCh('lt') } }; };
  const is = (o, id) => !!o && (o.own === id || o.lt && o.lt.own === id);
  const put = async out => { if (!g) return; await save(); const it = IH.ownItem(find(g.id) || g); if (g.kind === 'fs') { if (!out) return IH.toPreview(it, true); return APP.change(s => { s.program.main = IH.liveMain(it); s.program.words = true; }); } return IH.ovPut(it, IH.ovCh('lt') - 1, out, true); };
  const hide = () => g && APP.change(s => { if (is(s.program.main, g.id)) s.program.main = null; s.program.ov.forEach((o, i) => { if (is(o, g.id)) s.program.ov[i] = null; }); });
  // new words for a graphic that is up: they change where they are (the hall, Live, Preview)
  const swap = (id, f) => APP.change(s => APP.everywhere(s, p => { if (p.main && is(p.main, id)) p.main.fields = clone(f); (p.ov || []).forEach(o => { if (is(o, id)) o.lt.fields = clone(f); }); }), { raw: true });

  /* ---------- save, undo */
  const save = () => { clearTimeout(saveT); if (!g) return Promise.resolve(); const x = clone(g); busy = true; return APP.change(s => { const A = s.settings.mygfx = s.settings.mygfx || [], i = A.findIndex(y => y.id === x.id); if (i >= 0) A[i] = x; else A.push(x); }, { raw: true }).then(() => { busy = false; $('#dgSaved').textContent = 'Saved'; }); };
  const touched = () => { $('#dgSaved').textContent = '…'; clearTimeout(saveT); saveT = setTimeout(save, 500); };
  const mark = () => { undo.push(JSON.stringify(g)); if (undo.length > 80) undo.shift(); redo = []; };
  const edit = (fn, quiet) => { if (!g) return; if (!quiet) mark(); fn(g); draw(); touched(); };
  const back = (a, b) => { if (!a.length || !g) return; b.push(JSON.stringify(g)); g = JSON.parse(a.pop()); if (!L()) sel = ''; draw(); touched(); };

  /* ---------- draw the page */
  const canvas = $('#dgCanvas'), art = $('#dgArt');
  const fitCanvas = () => { const w = canvas.clientWidth; if (!w) return; scale = w / 1920; art.style.transform = `scale(${scale})`; };
  new ResizeObserver(fitCanvas).observe(canvas);
  function open(id) { const x = find(id); if (!x) return; if (g && g.id !== id) save(); g = clone(x); sel = ''; undo = []; redo = []; store.set('dgSel', id); draw(); }
  function drawList() {
    const A = all(), P = APP.state.program, V = APP.state.preview, up = (p, id) => is(p.main, id) || (p.ov || []).some(o => is(o, id));
    $('#dgList').innerHTML = A.length ? A.map(x => `<button class="dgit${g && g.id === x.id ? ' on' : ''}" data-id="${esc(x.id)}"><span class="dgth"><span data-th="${esc(x.id)}"></span></span><span class="min-w-0"><b>${esc(x.name)}</b><small>${x.kind === 'fs' ? 'Full screen' : 'Lower third / overlay'}</small></span>${up(P, x.id) ? '<em class="pg">OUT</em>' : up(V, x.id) ? '<em class="pv">PREVIEW</em>' : ''}</button>`).join('') : '<div class="hint">None yet. Press <b>New</b> and start from a ready-made one.</div>';
    $$('#dgList [data-th]').forEach(e => { const x = find(e.dataset.th); if (x) D.draw(e, x, { still: true }); });
  }
  const opt = (A, v) => A.map(x => Array.isArray(x) ? x : [x, x]).map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const N = (k, t, v, a) => `<label>${t}<input type="number" class="form-control form-control-sm" data-p="${k}" value="${v == null ? '' : v}" ${a || ''}></label>`;
  const S = (k, t, A, v) => `<label>${t}<select class="form-select form-select-sm" data-p="${k}">${opt(A, v)}</select></label>`;
  const C = (k, t, v, none) => { const own = /^#/.test(v || ''), hex = own ? v.slice(0, 7) : D.color(v || 'main').slice(0, 7), al = own && v.length === 9 ? Math.round(parseInt(v.slice(7), 16) / 2.55) : 100;
    return `<div class="dgcol" data-c="${k}"><span>${t}</span><div>${[['main', 'Church colour'], ['hi', 'Highlight'], ['dark', 'Dark']].map(([c, n]) => `<button type="button" class="${v === c ? 'on' : ''}" data-v="${c}" title="${n} (Settings, The church)" style="background:${D.color(c)}"></button>`).join('')}<input type="color" value="${/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#ffffff'}" title="Your own colour"><input type="range" min="0" max="100" value="${al}" title="See-through">${none ? `<button type="button" class="no${v ? '' : ' on'}" data-v="" title="None"><i class="bi bi-slash-circle"></i></button>` : ''}</div></div>`; };
  const B = (k, ic, v, t) => `<button type="button" class="btn btn-sm ${v ? 'btn-primary' : 'btn-outline-secondary'}" data-b="${k}" title="${t}">${ic}</button>`;
  const mediaOpts = (v, kinds, none) => (none ? `<option value="">${none}</option>` : '') + `<option value="logo" ${v === 'logo' ? 'selected' : ''}>The church's logo</option>` + IH.media.filter(i => kinds.includes(i.kind)).map(i => `<option ${i.name === v ? 'selected' : ''}>${esc(i.name)}</option>`).join('') + (v && v !== 'logo' && !IH.media.some(i => i.name === v) ? `<option selected>${esc(v)}</option>` : '');
  const ICON = { text: 'type', box: 'square-fill', img: 'image', video: 'film', clock: 'clock', count: 'stopwatch', ticker: 'text-indent-left' };
  const TN = { text: 'Text', box: 'Shape', img: 'Picture', video: 'Video', clock: 'Clock', count: 'Countdown', ticker: 'Ticker' };
  function props() {
    const l = L(), box = $('#dgProps'); if (box.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && box.dataset.id === (l ? l.id : g ? g.id : '')) return;
    box.dataset.id = l ? l.id : g ? g.id : '';
    if (!g) { box.innerHTML = ''; return; }
    if (!l) {
      const b = g.bg || {};
      box.innerHTML = `<h6>This graphic</h6><label>Name<input class="form-control form-control-sm" data-g="name" value="${esc(g.name)}"></label>
        <label>Kind<select class="form-select form-select-sm" data-g="kind">${opt([['lt', 'Over the picture (lower third, corner, ticker)'], ['fs', 'Full screen']], g.kind)}</select></label>
        ${g.kind === 'fs' ? C('bg.color', 'Background', b.color, true) + C('bg.color2', 'Fades to', b.color2, true) + `<label>Background picture or video<select class="form-select form-select-sm" data-g="bg.img">${mediaOpts(b.img, ['image', 'video'], 'None')}</select></label><button type="button" class="btn btn-sm btn-outline-secondary mb-2" data-l="bgadd"><i class="bi bi-plus-lg"></i> Bring in a picture or video</button><p class="hint">With no background colour or picture, the hall background shows behind it.</p>` : ''}
        <p class="hint">Click something on the picture to change it, or add a text, a shape or a picture above it.</p>`;
      return;
    }
    const text = ['text', 'ticker', 'clock', 'count'].includes(l.t), i = l.in || {}, o = l.out || {}, p = l.loop || {};
    box.innerHTML = `<div class="d-flex align-items-center gap-1 mb-2"><i class="bi bi-${ICON[l.t]}"></i><input class="form-control form-control-sm" data-p="name" value="${esc(l.name || TN[l.t])}" title="Its name">
        ${['dup', 'copy', 'Copy (Ctrl+D)', 'up', 'layer-forward', 'In front', 'down', 'layer-backward', 'Behind', 'del', 'trash', 'Delete (Del)'].reduce((a, x, k, A) => k % 3 ? a : a + `<button type="button" class="btn btn-sm btn-outline-secondary" data-l="${A[k]}" title="${A[k + 2]}"><i class="bi bi-${A[k + 1]}"></i></button>`, '')}</div>
      ${l.t === 'text' || l.t === 'ticker' ? `<label>Words<textarea class="form-control form-control-sm" rows="${l.t === 'ticker' ? 3 : 2}" data-p="text">${esc(l.text || '')}</textarea></label><label>Field name <input class="form-control form-control-sm" data-p="field" value="${esc(l.field || '')}" placeholder="empty = always these words"></label>` : ''}
      ${l.t === 'clock' ? S('fmt', 'Shows', [['', '7:30 pm'], ['12s', '7:30:15 pm'], ['24', '19:30'], ['24s', '19:30:15'], ['date', 'Saturday 2 January']], l.fmt) : ''}
      ${l.t === 'count' ? `<div class="dg3">${N('min', 'Minutes', l.min || 10, 'min="0.5" step="0.5"')}<label>Or until<input class="form-control form-control-sm" data-p="at" value="${esc(l.at || '')}" placeholder="10:30"></label><label>At 0<input class="form-control form-control-sm" data-p="done" value="${esc(l.done || '')}" placeholder="0:00"></label></div>` : ''}
      ${text ? `<div class="dg3"><label style="grid-column:span 2">Font<select class="form-select form-select-sm" data-p="font">${opt(D.FONTS, l.font || 'Church font')}</select></label>${N('size', 'Size', l.size, 'min="8" max="600"')}</div>
        <div class="d-flex gap-1 my-2 flex-wrap">${B('bold', '<b>B</b>', l.bold, 'Bold')}${B('italic', '<i>I</i>', l.italic, 'Italic')}${B('upper', 'AA', l.upper, 'Capitals')}${B('shadow', '<i class="bi bi-shadows"></i>', l.shadow, 'Shadow')}<span class="vr mx-1"></span>${['left', 'center', 'right'].map(a => B('align:' + a, `<i class="bi bi-text-${a}"></i>`, (l.align || 'left') === a, 'Align ' + a)).join('')}<span class="vr mx-1"></span>${[['top', 'top'], ['middle', 'middle'], ['bottom', 'bottom']].map(([a, c]) => B('valign:' + a, `<i class="bi bi-align-${c}"></i>`, (l.valign || 'middle') === a, 'Text at the ' + a)).join('')}</div>${C('color', 'Colour', l.color || '#ffffff')}
        <div class="dg3">${N('ls', 'Letter space', l.ls || 0)}${N('lh', 'Line height', l.lh || 1.15, 'step="0.05" min="0.6" max="3"')}${N('line', 'Outline', l.line || 0, 'min="0" max="30"')}</div>${l.t === 'ticker' ? N('speed', 'Speed', l.speed || 140, 'min="20" max="800" step="10"') : ''}` : ''}
      ${l.t === 'box' ? S('shape', 'Shape', [['rect', 'Box'], ['pill', 'Rounded'], ['ellipse', 'Circle / oval'], ['slant', 'Slanted'], ...Object.entries(D.VEC).map(([k, v]) => [k, v[0]])], l.shape || 'rect') + C('fill', 'Colour', l.fill || 'main') + C('fill2', 'Fades to', l.fill2, true) + `<div class="dg3">${N('radius', 'Corners', l.radius || 0, 'min="0"')}${N('angle', 'Fade angle', l.angle == null ? 90 : l.angle)}${N('blur', 'Frosted', l.blur || 0, 'min="0" max="60"')}</div><div class="dg3">${N('bw', 'Border', l.bw || 0, 'min="0"')}<div class="align-self-end">${B('shadow', '<i class="bi bi-shadows"></i> Shadow', l.shadow, 'Shadow')}</div></div>${+l.bw ? C('bcolor', 'Border colour', l.bcolor || '#ffffff') : ''}` : ''}
      ${l.t === 'img' || l.t === 'video' ? `<label>${TN[l.t]}<span class="d-flex gap-1"><select class="form-select form-select-sm" data-p="src">${mediaOpts(l.src, [l.t === 'video' ? 'video' : 'image'])}</select><button type="button" class="btn btn-sm btn-outline-secondary" data-l="add" title="Bring one in"><i class="bi bi-plus-lg"></i></button></span></label>${l.t === 'img' ? `<label>Field name <input class="form-control form-control-sm" data-p="field" value="${esc(l.field || '')}" placeholder="empty = always this picture"></label>${C('tint', 'One colour for all of it (logos, icons, vectors)', l.tint, true)}` : ''}<div class="dg3">${S('fit', 'Fit', [['contain', 'Whole'], ['cover', 'Fill'], ['fill', 'Stretch']], l.fit)}${N('radius', 'Corners', l.radius || 0, 'min="0"')}<div class="align-self-end">${B('shadow', '<i class="bi bi-shadows"></i>', l.shadow, 'Shadow')}</div></div>` : ''}
      <h6 class="mt-3">Place</h6><div class="dg4">${N('x', 'Left', Math.round(l.x))}${N('y', 'Top', Math.round(l.y))}${N('w', 'Width', Math.round(l.w), 'min="4"')}${N('h', 'Height', Math.round(l.h), 'min="4"')}</div><div class="dg4">${N('rot', 'Turn °', l.rot || 0)}${N('op', 'Visible %', l.op == null ? 100 : l.op, 'min="0" max="100"')}<div class="align-self-end d-flex gap-1" style="grid-column:span 2">${[['cx', 'align-center', 'Middle, left to right'], ['cy', 'align-middle', 'Middle, up and down']].map(([a, c, t]) => `<button type="button" class="btn btn-sm btn-outline-secondary flex-fill" data-l="${a}" title="${t}"><i class="bi bi-${c}"></i></button>`).join('')}</div></div>
      <h6 class="mt-3">Animation</h6><div class="dg3">${S('in.k', 'In', D.IN.filter(x => x[0] !== 'letters' || l.t === 'text'), i.k || 'none')}${N('in.at', 'After (s)', (i.at || 0) / 1000, 'min="0" step="0.1"')}${N('in.ms', 'Takes (s)', (i.ms == null ? 600 : i.ms) / 1000, 'min="0.1" step="0.1"')}</div>
      <div class="dg3">${S('out.k', 'Out', D.IN.filter(x => x[0] !== 'letters'), o.k || 'fade')}<span></span>${N('out.ms', 'Takes (s)', (o.ms == null ? 400 : o.ms) / 1000, 'min="0.1" step="0.1"')}</div><div class="dg3">${S('loop.k', 'While up', D.LOOP, p.k || 'none')}<span></span>${N('loop.s', 'Every (s)', p.s || 3, 'min="0.3" step="0.1"')}</div>`;
  }
  let player = null, playing = 0;
  function draw(play) {
    drawList();
    $('#dgWork').classList.toggle('none', !g); if (!g) { props(); return; }
    fitCanvas(); if (document.activeElement !== $('#dgTitle')) $('#dgTitle').textContent = g.name;
    player = D.draw($('#dgStage'), g, { still: !play, play: !!play });
    $('#dgLayers').innerHTML = g.layers.slice().reverse().map(l => `<div class="dgl${l.id === sel ? ' on' : ''}" data-id="${l.id}"><i class="bi bi-${ICON[l.t]}"></i><span>${esc(l.name || TN[l.t])}</span>${l.field ? '<small title="Can be changed each time">field</small>' : ''}<button type="button" data-eye title="Show / hide"><i class="bi bi-eye${l.hide ? '-slash' : ''}"></i></button></div>`).join('') || '<div class="hint m-0">Nothing on it yet.</div>';
    // the timeline: when each layer comes in
    const len = Math.max(1500, ...g.layers.map(l => ((l.in || {}).at || 0) + ((l.in || {}).ms || 600)));
    $('#dgTime').innerHTML = g.layers.slice().reverse().filter(l => l.in && l.in.k && l.in.k !== 'none').map(l => `<div class="dgt" data-id="${l.id}"><span>${esc(l.name || TN[l.t])}</span><div><i class="${l.id === sel ? 'on' : ''}" style="left:${(l.in.at || 0) / len * 100}%;width:${(l.in.ms || 600) / len * 100}%"></i></div></div>`).join('') + `<div class="dgtx">0 s <span>${(len / 1000).toFixed(1)} s</span></div>`; $('#dgTime').dataset.len = len;
    frame(); props(); words();
  }
  function frame() {
    const l = L(), f = $('#dgFrame'); f.style.display = l && !playing ? '' : 'none'; if (!l) return;
    Object.assign(f.style, { left: l.x + 'px', top: l.y + 'px', width: l.w + 'px', height: l.h + 'px', transform: l.rot ? `rotate(${l.rot}deg)` : '', '--k': 1 / scale });
  }
  // the words for this time: they go up with Preview / Out, and Update changes them where they are
  function words() {
    const F = D.fields(g), box = $('#dgWords'); if (box.contains(document.activeElement) && box.dataset.g === g.id) return; box.dataset.g = g.id;
    const v = fieldsOf(g, vals[g.id]);
    box.innerHTML = F.length ? F.map(l => l.t === 'img' ? `<label>${esc(l.field)}<select class="form-select form-select-sm" data-w="${l.id}">${mediaOpts(v[l.id], ['image'], 'None')}</select></label>` : l.t === 'ticker' ? `<label>${esc(l.field)}<textarea class="form-control form-control-sm" rows="3" data-w="${l.id}">${esc(v[l.id])}</textarea></label>` : `<label>${esc(l.field)}<input class="form-control form-control-sm" data-w="${l.id}" value="${esc(v[l.id])}"></label>`).join('') : '<p class="hint m-0">Give a text a <b>Field name</b> to be able to change its words each time.</p>';
  }
  $('#dgWords').oninput = $('#dgWords').onchange = e => { const k = e.target.dataset.w; if (!k || !g) return; const v = vals[g.id] = vals[g.id] || {}; v[k] = e.target.value; store.set('dgVals', vals); };
  $('#dgUpd').onclick = async () => { if (!g) return; await save(); swap(g.id, fieldsOf(g, vals[g.id])); toast('The words are updated where it is up'); };
  $('#dgPv').onclick = () => put(false); $('#dgOut').onclick = () => put(true); $('#dgHide').onclick = hide;
  $('#dgRd').onclick = async () => { if (!g) return; await save(); IH.rdPush([IH.ownCue(find(g.id))]); toast('Added to the rundown: ' + g.name); };
  $('#dgPlay').onclick = () => { if (!g) return; playing++; const n = playing; draw(true); $('#dgFrame').style.display = 'none'; setTimeout(() => { if (n !== playing) return; player.out(); setTimeout(() => { if (n === playing) { playing = 0; draw(); } }, 900); }, player.length + 1600); };
  $('#dgUndo').onclick = () => back(undo, redo); $('#dgRedo').onclick = () => back(redo, undo);

  /* ---------- new, copy, delete, take to another computer */
  $('#dgNew').onclick = async () => {
    let pick = null;
    await Swal.fire({ title: 'A new graphic', width: 860, showConfirmButton: false, showCancelButton: true, html: '<div class="dgtpl">' + TPL.map((t, i) => `<button type="button" data-i="${i}"><span class="dgth"><span></span></span><b>${t[0]}</b></button>`).join('') + '</div>',
      didOpen: () => $$('.dgtpl button').forEach((b, i) => { D.draw(b.querySelector('.dgth span'), { kind: TPL[i][1], bg: TPL[i][3], layers: TPL[i][2]() }, { still: true }); b.onclick = () => { pick = i; Swal.close(); }; }) });
    if (pick == null) return; const t = TPL[pick], n = all().filter(x => x.name.startsWith(t[0])).length;
    if (g) await save(); g = { id: 'g' + uid(), name: t[0] + (n ? ' ' + (n + 1) : ''), kind: t[1], bg: t[3] || {}, layers: t[2]() }; sel = ''; undo = []; redo = []; await save(); store.set('dgSel', g.id); draw();
  };
  $('#dgDup').onclick = async () => { if (!g) return; await save(); g = Object.assign(clone(g), { id: 'g' + uid(), name: g.name + ' copy' }); await save(); draw(); };
  $('#dgDel').onclick = async () => { if (!g || !await ask('Delete "' + g.name + '"?', 'It comes off the screens, and rundown cues with it show nothing.', 'Delete')) return; clearTimeout(saveT); const id = g.id; g = null; sel = ''; await APP.change(s => { s.settings.mygfx = (s.settings.mygfx || []).filter(x => x.id !== id); APP.everywhere(s, p => { if (is(p.main, id)) p.main = null; (p.ov || []).forEach((o, i) => { if (is(o, id)) p.ov[i] = null; }); }); }, { raw: true }); if (all()[0]) open(all()[0].id); else draw(); };
  $('#dgExp').onclick = () => { if (!g) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ inhouseGraphic: 1, graphic: g }, null, 1)], { type: 'application/json' })); a.download = g.name.replace(/[^\w -]/g, '') + '.graphic.json'; a.click(); };
  $('#dgImp').onclick = () => $('#dgFile').click();
  $('#dgFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const j = JSON.parse(await f.text()), x = j.graphic; if (!j.inhouseGraphic || !Array.isArray(x.layers)) throw 0; g = { id: 'g' + uid(), name: String(x.name || 'Imported').slice(0, 80), kind: x.kind === 'fs' ? 'fs' : 'lt', bg: x.bg || {}, layers: x.layers.filter(l => l && TN[l.t]).map(l => Object.assign(l, { id: uid(), x: +l.x || 0, y: +l.y || 0, w: +l.w || 100, h: +l.h || 100 })) }; sel = ''; await save(); draw(); toast('Imported: ' + g.name); }
    catch (x) { toast('That file is not a graphic from this app', 'error'); }
  };
  $('#dgList').onclick = e => { const b = e.target.closest('[data-id]'); if (b) open(b.dataset.id); };

  /* ---------- layers */
  const NEW = { text: () => T({ name: 'Text', field: 'Text', text: 'Your words', x: 560, y: 480, w: 800, h: 120, size: 80, align: 'center', bold: 1 }), box: () => X({ name: 'Shape', x: 660, y: 440, w: 600, h: 200 }), img: () => I({ name: 'Picture', x: 760, y: 340, w: 400, h: 400 }), video: () => I({ t: 'video', name: 'Video', src: '', x: 480, y: 270, w: 960, h: 540, fit: 'cover' }), clock: () => T({ t: 'clock', name: 'Clock', x: 1420, y: 60, w: 440, h: 100, size: 72, bold: 1, align: 'right' }), count: () => T({ t: 'count', name: 'Countdown', min: 10, x: 560, y: 400, w: 800, h: 260, size: 220, bold: 1, align: 'center' }), ticker: () => T({ t: 'ticker', name: 'Ticker', field: 'News (one per line)', text: 'First line\nSecond line', x: 0, y: 1000, w: 1920, h: 80, size: 40, speed: 140 }) };
  $('#dgAdd').onclick = e => { const b = e.target.closest('[data-t]'); if (!b || !g) return; const l = NEW[b.dataset.t](); edit(x => { x.layers.push(l); sel = l.id; }); };
  $('#dgLayers').onclick = e => { const r = e.target.closest('.dgl'); if (!r) return; if (e.target.closest('[data-eye]')) return edit(x => { const l = x.layers.find(y => y.id === r.dataset.id); l.hide = !l.hide; }); sel = r.dataset.id; draw(); };
  $('#dgTime').onclick = e => { const r = e.target.closest('.dgt'); if (r) { sel = r.dataset.id; draw(); } };
  const setP = (o, k, v) => { const p = k.split('.'); while (p.length > 1) { const a = p.shift(); o = o[a] = o[a] || {}; } o[p[0]] = v; };
  const act = a => {
    if (a === 'bgadd') return APP.post('/__media/add?to=Photos').then(async r => { if (r && r.added && r.added.length) { await IH.loadBgs(); edit(x => { (x.bg = x.bg || {}).img = r.added[0]; }); } });
    if (a === 'add') return APP.post('/__media/add?to=' + (L().t === 'video' ? 'Videos' : 'Photos')).then(async r => { if (r && r.added && r.added.length) { await IH.loadBgs(); edit(() => { L().src = r.added[0]; }); } });
    edit(x => {
      const i = x.layers.findIndex(y => y.id === sel); if (i < 0) return; const l = x.layers[i];
      if (a === 'del') { x.layers.splice(i, 1); sel = ''; } else if (a === 'dup') { const c = Object.assign(clone(l), { id: uid(), x: l.x + 30, y: l.y + 30 }); x.layers.splice(i + 1, 0, c); sel = c.id; }
      else if (a === 'up' && i < x.layers.length - 1) x.layers.splice(i + 1, 0, x.layers.splice(i, 1)[0]); else if (a === 'down' && i) x.layers.splice(i - 1, 0, x.layers.splice(i, 1)[0]);
      else if (a === 'cx') l.x = Math.round((1920 - l.w) / 2); else if (a === 'cy') l.y = Math.round((1080 - l.h) / 2);
    });
  };
  const P = $('#dgProps'); let marked = '';
  P.onfocusin = () => { if (g) marked = JSON.stringify(g); };
  P.oninput = e => {
    const t = e.target, k = t.dataset.p, q = t.dataset.g, c = t.closest('[data-c]'); if (!g) return;
    if (marked) { undo.push(marked); redo = []; marked = ''; }
    if (q) return edit(x => setP(x, q, t.value), true);
    if (c) { const a = Math.round(+c.querySelector('[type=range]').value * 2.55); return colour(c.dataset.c, c.querySelector('[type=color]').value + (a < 255 ? a.toString(16).padStart(2, '0') : ''), true); }
    if (k && L()) edit(() => { let v = t.value; if (t.type === 'number') { if (v === '') return; v = +v; if (/^(in|out)\./.test(k)) v = Math.round(v * 1000); if ((k === 'w' || k === 'h') && v < 4) v = 4; } setP(L(), k, v); const l = L(); if (k === 'shape' && D.VEC[v] && !['arrow', 'chevron', 'bubble', 'ribbon', 'wave', 'frame'].includes(v) && l.w / l.h > 1.4) { const n = Math.max(300, l.h); l.x = Math.round(l.x + (l.w - n) / 2); l.y = Math.round(l.y + (l.h - n) / 2); l.w = l.h = n; } }, true);
  };
  const colour = (k, v, quiet) => edit(x => setP(k.startsWith('bg.') ? x : L(), k, v), quiet);
  P.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; b.blur(); const c = b.closest('[data-c]');
    if (c) return colour(c.dataset.c, b.dataset.v);
    if (b.dataset.l) return act(b.dataset.l);
    if (b.dataset.b) { const [k, v] = b.dataset.b.split(':'); edit(() => { L()[k] = v || !L()[k]; }); }
  };

  // picture, vector (SVG) or video files dropped on the canvas or pasted: a layer each, where they were dropped
  async function bring(files, x, y) {
    if (!g) return; for (const f of [...files].slice(0, 12)) {
      const r = await IH.mediaPut(f); if (!r) continue; const vid = /^Videos\//.test(r), src = D.src(r);
      const [w, h] = await new Promise(ok => { const e = document.createElement(vid ? 'video' : 'img'); e.onload = e.onloadedmetadata = () => ok([e.naturalWidth || e.videoWidth || 400, e.naturalHeight || e.videoHeight || 400]); e.onerror = () => ok([400, 400]); e.src = src; });
      const k = Math.min(900 / w, 700 / h, /\.svg$/i.test(r) ? 9 : 1), W = Math.max(40, Math.round(w * k)), H = Math.max(40, Math.round(h * k)), l = I({ t: vid ? 'video' : 'img', name: f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Picture', src: r, w: W, h: H, x: Math.round((x == null ? 960 : x) - W / 2), y: Math.round((y == null ? 540 : y) - H / 2) });
      edit(z => { z.layers.push(l); }); sel = l.id; draw(); if (x != null) { x += 40; y += 40; }
    }
  }
  canvas.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); canvas.classList.add('drop'); } }); canvas.addEventListener('dragleave', () => canvas.classList.remove('drop'));
  canvas.addEventListener('drop', e => { e.preventDefault(); canvas.classList.remove('drop'); const r = canvas.getBoundingClientRect(); if (e.dataTransfer.files.length) bring(e.dataTransfer.files, (e.clientX - r.left) / scale, (e.clientY - r.top) / scale); });
  document.addEventListener('paste', e => { if (!$('#t-design').classList.contains('on') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName) || document.querySelector('.swal2-container')) return; const F = [...(e.clipboardData || {}).files || []]; if (F.length) { e.preventDefault(); return bring(F); } const t = (e.clipboardData.getData('text/plain') || '').trim(); if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(t)) { e.preventDefault(); bring([new File([t], 'Vector.svg', { type: 'image/svg+xml' })]); } });

  /* ---------- the picture: click, drag, size, snap to the middle, the edges and the other layers */
  art.onpointerdown = e => {
    if (!g || playing) return; const h = e.target.closest('[data-h]'), w = e.target.closest('.gxl');
    const at = ev => { const r = canvas.getBoundingClientRect(); return [(ev.clientX - r.left) / scale, (ev.clientY - r.top) / scale]; };
    if (!h) { const hit = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest && x.closest('#dgStage .gxl')).find(Boolean); const id = hit ? hit.dataset.id : e.target.id === 'dgFrame' ? sel : ''; if (id !== sel) { sel = id; draw(); } } void w;
    canvas.focus({ preventScroll: true }); const l = L(); if (!l) return; e.preventDefault();
    const [x0, y0] = at(e), o = { x: l.x, y: l.y, w: l.w, h: l.h }, k = h ? h.dataset.h : ''; let moved = false, was = JSON.stringify(g);
    const others = g.layers.filter(y => y.id !== l.id && !y.hide), GX = [0, 96, 960, 1824, 1920].concat(...others.map(y => [y.x, y.x + y.w / 2, y.x + y.w])), GY = [0, 54, 540, 1026, 1080].concat(...others.map(y => [y.y, y.y + y.h / 2, y.y + y.h]));
    const near = (v, A) => A.find(a => Math.abs(a - v) < 8 / scale / 1.4);
    const mv = ev => {
      let [dx, dy] = at(ev).map((v, i) => v - [x0, y0][i]); if (!moved && Math.hypot(dx, dy) < 3 / scale) return; moved = true; let gx = null, gy = null;
      if (!k) { l.x = o.x + dx; l.y = o.y + dy; if (!ev.altKey) { for (const f of [0, .5, 1]) { const s = near(l.x + l.w * f, GX); if (s != null) { l.x = s - l.w * f; gx = s; break; } } for (const f of [0, .5, 1]) { const s = near(l.y + l.h * f, GY); if (s != null) { l.y = s - l.h * f; gy = s; break; } } } }
      else {
        let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h; const sx = v => { const s = ev.altKey ? null : near(v, GX); if (s != null) gx = s; return s == null ? v : s; }, sy = v => { const s = ev.altKey ? null : near(v, GY); if (s != null) gy = s; return s == null ? v : s; };
        if (k.includes('l')) x1 = Math.min(sx(x1 + dx), x2 - 8); if (k.includes('r')) x2 = Math.max(sx(x2 + dx), x1 + 8); if (k.includes('t')) y1 = Math.min(sy(y1 + dy), y2 - 8); if (k.includes('b')) y2 = Math.max(sy(y2 + dy), y1 + 8);
        if (k.length === 2 && (ev.shiftKey !== (l.t === 'img' || l.t === 'video'))) { const h2 = (x2 - x1) * o.h / o.w; if (k.includes('t')) y1 = y2 - h2; else y2 = y1 + h2; }
        Object.assign(l, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
      }
      ['x', 'y', 'w', 'h'].forEach(q => { l[q] = Math.round(l[q]); }); $('#dgGx').style.cssText = gx == null ? 'display:none' : `left:${gx}px`; $('#dgGy').style.cssText = gy == null ? 'display:none' : `top:${gy}px`;
      D.draw($('#dgStage'), g, { still: true }); frame();
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); $('#dgGx').style.display = $('#dgGy').style.display = 'none'; if (moved) { undo.push(was); redo = []; draw(); touched(); } };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  };
  art.ondblclick = () => { const t = $('#dgProps [data-p="text"]'); if (t) { t.focus(); t.select(); } };
  // keys while the picture is picked: they stay here (an arrow does not change the slide in the hall)
  canvas.onkeydown = e => {
    if (!g) return; const k = e.key, c = e.ctrlKey || e.metaKey, l = L(); let did = true;
    if (c && k.toLowerCase() === 'z') back(e.shiftKey ? redo : undo, e.shiftKey ? undo : redo); else if (c && k.toLowerCase() === 'y') back(redo, undo); else if (c && k.toLowerCase() === 'd' && l) act('dup');
    else if ((k === 'Delete' || k === 'Backspace') && l) act('del'); else if (/^Arrow/.test(k) && l) { const n = e.shiftKey ? 10 : 1; edit(() => { l.x += k === 'ArrowLeft' ? -n : k === 'ArrowRight' ? n : 0; l.y += k === 'ArrowUp' ? -n : k === 'ArrowDown' ? n : 0; }); } else if (k === 'Escape') { sel = ''; draw(); } else did = c;
    if (did) { e.preventDefault(); e.stopPropagation(); }
  };
  APP.onState(() => { if (!$('#t-design').classList.contains('on')) return; if (g && !busy && !find(g.id)) g = null; drawList(); });
  document.addEventListener('bgs', () => { if ($('#t-design').classList.contains('on') && g) props(); });
  IH.designOpen = id => { tab('design'); if (id) open(id); else if (!g && all()[0]) open(find(store.get('dgSel')) ? store.get('dgSel') : all()[0].id); else draw(); };
  $('#tabs button[data-tab="design"]').addEventListener('click', () => IH.designOpen());
  if ($('#t-design').classList.contains('on')) IH.designOpen();
  Object.assign(IH, { ownAll: all, ownFind: find, ownFields: fieldsOf, ownSwap: swap, ownVals: vals });
};
