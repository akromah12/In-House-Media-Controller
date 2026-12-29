/* The studio side of the Control window, on top of control.js (window.IH holds what it lends):
   In House / Live / Both and the Live monitor · Outputs (pictures, screens, NDI, remote control) · Inputs (everything in one
   list, each with Edit) · Edit what is up · camera picture · channel strip · replay and clips · encoders */
window.IHready = function (IH) {
  const { $, $$, esc, clone, ask, askText, toast, tab, store, what } = IH, LIVE = APP.LIVE;
  const S = () => APP.state, sw = (s, fn) => { s.settings.mixes = clone(APP.mixes(s)); fn(s.settings.mixes); };
  const mixSet = (id, fn) => APP.change(s => sw(s, L => { const m = L.find(x => x.id === id); if (m) fn(m); }), { raw: true });
  const stSet = (id, fn) => APP.change(s => { s.mix = s.mix || {}; fn(s.mix[id] = s.mix[id] || {}, s); }, { raw: true });
  const pics = () => (S().settings.cams || []).filter(c => c.dev || c.label || c.net);
  const sel = (A, v) => A.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const setHtml = (e, h) => { if (e && e.__h !== h) { e.__h = h; e.innerHTML = h; } };
  const swx = (id, on, t, d) => `<label class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" ${id} ${on ? 'checked' : ''}><span class="form-check-label">${t}</span>${d ? `<small class="d-block text-body-secondary">${d}</small>` : ''}</label>`;

  /* ---------- In House / Live / Both */
  const DEST = [['hall', 'In House', 'house', 'Take, Out, Words, Clear and overlays change the hall only: Live stays on what it shows'], ['live', 'Live', 'broadcast', 'They change Live (the stream) only: the hall stays'], ['both', 'Both', 'link-45deg', 'They change the hall, and Live follows']];
  $('#destSw').innerHTML = DEST.map(([k, t, ic, d]) => `<button type="button" data-d="${k}" title="${d}"><i class="bi bi-${ic}"></i><span>${t}</span></button>`).join('');
  const setDest = d => APP.change(s => { s.settings.dest = d; APP.songTo(s, d); }, { raw: true });
  $('#destSw').onclick = e => { const b = e.target.closest('[data-d]'); if (b) setDest(b.dataset.d); };

  /* ---------- screens for Live: Starting soon, Back soon, Thank you... (settings.holds = [{ id, name, src: a church graphic or own:ID, sound, min }]) */
  const HOLDS = [{ id: 'start', name: 'Starting soon', src: 'FS - Countdown', sound: 'music' }, { id: 'back', name: 'Back soon', src: 'FS - Be Right Back', sound: 'music' }, { id: 'end', name: 'Thank you', src: 'FS - Thank You', sound: 'music' }];
  const holds = () => S().settings.holds || HOLDS;
  const holdSet = fn => APP.change(s => { s.settings.holds = clone(s.settings.holds || HOLDS); fn(s.settings.holds); }, { raw: true });
  async function hold(id, hid) {
    const h = holds().find(x => x.id === hid); if (!h) return;
    const now = APP.mixSt(S(), id).hold; if (now && now.id === hid) return stSet(id, m => { m.hold = null; });
    let main;
    if (h.src.startsWith('own:')) { const g = IH.ownFind(h.src.slice(4)); if (!g) return toast('That design was deleted: pick another (Outputs, Screens for Live)', 'warning'); main = Object.assign(IH.ownItem(g), { type: 'own', own: g.id, label: g.name, fields: IH.ownFields(g, IH.ownVals[g.id]) }); }
    else { await IH.scLoad(h.src); main = IH.scMain(h.src); }
    main = IH.liveMain(main);
    return stSet(id, m => { m.black = false; m.hold = { id: hid, name: h.name, main, sound: h.sound || 'music' }; });
  }

  /* ---------- the Live monitor and its controls (also used for every picture on Outputs) */
  const ctl = id => `<div class="mxctl" data-mix="${esc(id)}">
      <select class="form-select form-select-sm" data-x="cam" title="The camera this picture uses"></select>
      <button class="btn btn-sm btn-outline-secondary" data-x="camOnly" title="Only the camera, whatever is up"><i class="bi bi-camera-video"></i> Camera only</button>
      <div class="dropdown"><button class="btn btn-sm btn-outline-secondary mxhold" data-x="holdMenu" title="A screen for the viewers: Starting soon, Back soon, Thank you"><i class="bi bi-easel"></i> <span>Screen</span> <i class="bi bi-chevron-down small"></i></button><div class="mxmenu" hidden></div></div>
      <button class="btn btn-sm btn-outline-secondary" data-x="black" title="Black, on this picture only"><i class="bi bi-square-fill"></i></button>
      <button class="btn btn-sm btn-outline-secondary" data-x="ed" title="Edit the words that are up here"><i class="bi bi-pencil"></i></button>
      <button class="btn btn-sm btn-warning" data-x="follow" title="It shows something of its own now: go back to following the hall" hidden><i class="bi bi-link-45deg"></i> Follow the hall</button></div>`;
  function ctlDraw(box, s) {
    const id = box.dataset.mix, st = APP.mixSt(s, id), cam = APP.mixCam(s, id), q = k => box.querySelector(`[data-x="${k}"]`);
    if (document.activeElement !== q('cam')) setHtml(q('cam'), pics().length ? sel(pics().map(c => [c.id, c.name]), cam && cam.id) : '<option value="">No camera yet</option>');
    const on = (b, v, c) => { b.classList.toggle(c || 'btn-primary', !!v); b.classList.toggle('btn-outline-secondary', !v); };
    on(q('camOnly'), st.camOnly); on(q('black'), st.black, 'btn-danger'); on(q('holdMenu'), st.hold, 'btn-danger'); q('holdMenu').querySelector('span').textContent = st.hold ? st.hold.name : 'Screen'; q('follow').hidden = !st.base;
    setHtml(box.querySelector('.mxmenu'), holds().map(h => `<button type="button" data-h="${esc(h.id)}" class="${st.hold && st.hold.id === h.id ? 'on' : ''}"><i class="bi bi-${st.hold && st.hold.id === h.id ? 'x-circle' : 'easel'}"></i> ${st.hold && st.hold.id === h.id ? 'Take off: ' : ''}${esc(h.name)}</button>`).join('') + '<button type="button" data-h="?"><i class="bi bi-pencil"></i> Change these screens…</button>');
  }
  document.addEventListener('click', e => {
    const box = e.target.closest('.mxctl'), menu = box && box.querySelector('.mxmenu'), h = e.target.closest('[data-h]');
    $$('.mxmenu').forEach(m => { if (m !== menu || h || !e.target.closest('.dropdown')) m.hidden = true; });
    if (!box) return; const id = box.dataset.mix;
    if (h && h.closest('.mxmenu')) { if (h.dataset.h === '?') { tab('outputs'); drawOut(S()); $('#outHolds').scrollIntoView({ behavior: 'smooth' }); } else hold(id, h.dataset.h); return; }
    const b = e.target.closest('button[data-x]'); if (!b) return;
    if (b.dataset.x === 'holdMenu') menu.hidden = !menu.hidden; else if (b.dataset.x === 'follow') stSet(id, m => { m.base = null; }); else if (b.dataset.x === 'ed') editUp('mix:' + id); else stSet(id, m => { m[b.dataset.x] = !m[b.dataset.x]; if (b.dataset.x === 'black') m.hold = null; });
  });
  document.addEventListener('change', e => { const t = e.target, box = t.closest && t.closest('.mxctl'); if (box && t.dataset.x === 'cam') stSet(box.dataset.mix, m => { m.cam = t.value; }); });
  $('#liveCtl').outerHTML = ctl(LIVE);
  const liveMon = () => S().settings.liveMon !== false;
  $('#liveMonBtn').onclick = () => APP.change(s => { s.settings.liveMon = !liveMon(); }, { raw: true });
  const mixWhat = (s, id) => { const st = APP.mixSt(s, id), P = APP.mixProgram(s, id); return st.black ? 'Black' : st.hold ? st.hold.name : [what(P.main) || (P.bg && P.bg.kind === 'cam' ? 'Camera: ' + IH.camName(P.bg.id) : ''), st.base ? '(its own)' : ''].filter(Boolean).join(' '); };
  APP.onState(s => {
    const d = APP.dest(s); $$('#destSw button').forEach(b => b.classList.toggle('on', b.dataset.d === d)); document.body.dataset.dest = d;
    $('.monitors').classList.toggle('three', liveMon()); $('#liveMonBtn').classList.toggle('btn-primary', liveMon()); $('#liveMonBtn').classList.toggle('btn-outline-secondary', !liveMon());
    const f = $('#lv'); if (liveMon() && !f.src) f.src = 'output.html?view=program&small=1&fx=1&mix=' + LIVE; if (!liveMon() && f.src) f.removeAttribute('src');
    $('#lvWhat').textContent = mixWhat(s, LIVE); $('#lvName').textContent = APP.mixOf(s, LIVE).name;
    const L = APP.now(s); $('#words').classList.toggle('off', L.words === false); $('#words').firstChild.textContent = L.words === false ? 'Words off' : 'Words on';
    $$('.mxctl').forEach(b => ctlDraw(b, s));
  });

  /* ---------- Edit what is up: every kind of content, changed where it is (the hall, Live, Preview, the rundown and its list) */
  const F = (l, k, v, big) => `<label class="d-block mb-2">${esc(l)}${big ? `<textarea class="form-control form-control-sm" rows="4" data-e="${esc(k)}">${esc(v || '')}</textarea>` : `<input class="form-control form-control-sm" data-e="${esc(k)}" value="${esc(v || '')}">`}</label>`;
  const unDash = v => v === '-' || v == null ? '' : v, dash = v => String(v).trim() || '-';
  const form = async (title, html, open) => { const r = await Swal.fire({ title, width: 640, showCancelButton: true, confirmButtonText: '<i class="bi bi-check-lg"></i> Update', reverseButtons: true, html: `<div class="text-start rform">${html}</div>`, didOpen: open, preConfirm: () => Object.fromEntries($$('.swal2-container [data-e]').map(i => [i.dataset.e, i.type === 'checkbox' ? i.checked : i.value])) }); return r.isConfirmed ? r.value : null; };
  const mainSwap = (old, nu) => { const j = JSON.stringify(old); return APP.change(s => {
    const hit = m => m && JSON.stringify(m) === j ? clone(nu) : m && m.with && JSON.stringify(m.with) === j ? Object.assign({}, m, { with: clone(nu) }) : m;
    APP.everywhere(s, p => { p.main = hit(p.main) || null; }); Object.values(s.mix || {}).forEach(m => { if (m.hold) m.hold.main = hit(m.hold.main); });
    (s.rundown || []).forEach(x => { if (x.cue && x.cue.main) x.cue.main = hit(x.cue.main); });
  }, { raw: true }); };
  async function editMain(m) {
    if (!m) return toast('Nothing with words is up there', 'info');
    if (m.type === 'cam' && m.with) return editMain(m.with);
    if (m.type === 'cam') { const c = IH.camById((m.cams || [])[0]); return c ? camPicture(c.id) : null; }
    if (m.type === 'lyrics') {
      const L = m.ly || S().live; if (S().settings.lyrics === 'ld') return toast('These words come from LyricDisplay: change them there', 'info'); if (!L || L.index == null) return toast('No line of a song is up', 'info');
      const it = L.items[L.index], two = it && typeof it === 'object', i = L.index, song = L.song;
      const v = await form('This line', F('Words', 'a', two ? it.mainLine : it, true) + (two ? F('Translation', 'b', it.translation, true) : '') + '<p class="hint">Changes the line that is up now, until the song is opened again. <b>Edit the song</b> keeps it for good.</p><button type="button" class="btn btn-sm btn-outline-secondary" id="edSong"><i class="bi bi-music-note-beamed"></i> Edit the song</button>', () => { $('#edSong').onclick = () => { Swal.close(); tab('lyrics'); $('#liveEdit').click(); }; });
      if (v) APP.change(s => { [s.live, APP.songOf(s, s.program), APP.songOf(s, APP.mixSt(s, LIVE).base)].forEach(L => { if (L && L.song === song && L.items[i] != null) L.items[i] = two ? Object.assign({}, it, { mainLine: v.a, translation: v.b }) : v.a; }); }, { raw: true }); return;
    }
    if (m.type === 'bible') { if (m.follow) return toast('This verse follows BibleShow: change it there', 'info'); const v = await form('This verse', F('Reference', 'ref', m.ref) + F('Words', 'text', m.text, true) + F('Version', 'version', unDash(m.version))); if (v) mainSwap(m, Object.assign({}, m, v)); return; }
    if (m.type === 'announce') { const f = m.fields || {}, v = await form('This announcement', F('Small line above', 'kicker', unDash(f.kicker)) + F('Headline', 'headline', unDash(f.headline)) + F('Details', 'body', unDash(f.body), true) + F('Date', 'date', unDash(f.date)) + F('Place', 'place', unDash(f.place))); if (v) { const nu = { type: 'announce', fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dash(x)])) }, same = x => JSON.stringify(IH.anMain(x)) === JSON.stringify(m); await mainSwap(m, nu); APP.change(s => { s.annList = s.annList.map(x => same(x) ? v : x); }, { raw: true }); } return; }
    if (m.type === 'screen') { const f = m.fields || {}, skip = ['end', 'total', 'bg'], K = Object.keys(f).filter(k => !skip.includes(k) && !/^\/__file/.test(f[k])); const v = await form(m.label || 'This graphic', K.map(k => F(IH.scLabel(k), k, unDash(f[k]), String(f[k]).length > 70)).join('') + '<p class="hint">Backgrounds and pictures: the Graphics page.</p>'); if (v) { const n = clone(m); K.forEach(k => { n.fields[k] = dash(v[k]); }); if (n.min && +v.min && +v.min !== +f.min) { n.min = +v.min; n.fields.end = Date.now() + n.min * 60000; n.fields.total = n.min * 60; } mainSwap(m, n); } return; }
    if (m.type === 'own') return ownWords(m.own, m.fields);
    if (['plug', 'web'].includes(m.type)) return IH.plugWords(m, n => mainSwap(m, n));
    if (m.type === 'slide') { tab('pres'); return toast('A slide is a picture: change it in the presentation and import it again, or change the order here', 'info'); }
  }
  async function ownWords(id, f) {
    const g = IH.ownFind(id); if (!g) return toast('That design was deleted', 'warning'); const L = GFXD.fields(g).filter(l => l.t !== 'img');
    const v = await form(esc(g.name), (L.length ? L.map(l => F(l.field, l.id, (f || {})[l.id], l.t === 'ticker')).join('') : '<p>This design has no words to fill in.</p>') + '<button type="button" class="btn btn-sm btn-outline-secondary" id="edDesign"><i class="bi bi-brush"></i> Change the design</button>', () => { $('#edDesign').onclick = () => { Swal.close(); IH.designOpen(id); }; });
    if (v) { const n = Object.assign({}, f, v); IH.ownVals[id] = n; store.set('dgVals', IH.ownVals); return IH.ownSwap(id, n); }
  }
  async function editOv(o) {
    if (!o) return;
    if (o.kind === 'lt' && o.lt.kind === 'own') return ownWords(o.lt.own, o.lt.fields);
    if (o.kind === 'lt' && ['plug', 'web'].includes(o.lt.kind)) { const j = JSON.stringify(o); return IH.plugWords(o.lt, n => APP.change(s => APP.everywhere(s, p => { p.ov = (p.ov || []).map(x => x && JSON.stringify(x) === j ? { kind: 'lt', lt: n } : x); }), { raw: true })); }
    const put = nu => APP.change(s => { IH.ovSwap(s, o, nu); const j = JSON.stringify(o); (s.rundown || []).forEach(x => ((x.cue || {}).ov || []).forEach((y, i) => { if (y && JSON.stringify(y) === j) x.cue.ov[i] = clone(nu); })); }, { raw: true });
    if (o.kind === 'lt') { const f = o.lt.fields || {}, v = await form(IH.LTKN[o.lt.kind] || 'Lower third', (IH.LTF[o.lt.kind] || []).map(([k, l]) => F(l, k, unDash(f[k]))).join('')); if (v) { const nu = { kind: 'lt', lt: { kind: o.lt.kind, fields: Object.assign({}, f, Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dash(x)]))) } }, j = JSON.stringify(o); await APP.change(s => { const i = (s.ltList || []).findIndex(x => JSON.stringify(IH.ltObj(x)) === j); if (i >= 0) s.ltList[i].fields = Object.assign({}, s.ltList[i].fields, v); }, { raw: true }); put(nu); } return; }
    if (o.kind === 'ticker') { const v = await form('Ticker', F('Label', 'label', unDash(o.label)) + F('Lines (one each)', 'items', o.items, true) + `<label>Speed<select class="form-select form-select-sm" data-e="speed">${sel([['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']], o.speed || 'normal')}</select></label>`); if (v) put(Object.assign({}, o, { label: dash(v.label), items: v.items.trim(), speed: v.speed })); return; }
    if (o.kind === 'bug') { const v = await form('Logo bug', `<label>Corner<select class="form-select form-select-sm" data-e="pos">${sel([['tr', 'Top right'], ['tl', 'Top left'], ['br', 'Bottom right'], ['bl', 'Bottom left']], o.pos || 'tr')}</select></label>` + F('Size (% of the width)', 'size', o.size || 12) + F('Visible (%)', 'alpha', o.alpha || 100)); if (v) put(Object.assign({}, o, { pos: v.pos, size: Math.max(2, Math.min(60, +v.size || 12)), alpha: Math.max(5, Math.min(100, +v.alpha || 100)) })); return; }
    toast('Nothing to change on this one', 'info');
  }
  function editUp(w) {
    const s = S(); if (w.startsWith('ov:')) { const i = +w.slice(3), o = APP.now(s).ov[i] || s.preview.ov[i] || APP.now(s).ovLast[i]; return o ? editOv(o) : toast('Overlay ' + (i + 1) + ' is empty', 'info'); }
    if (w.startsWith('mix:')) { const st = APP.mixSt(s, w.slice(4)); return editMain(st.hold ? st.hold.main : (st.base || s.program).main); }
    return editMain(w === 'preview' ? s.preview.main : s.program.main);
  }
  $$('[data-edit]').forEach(b => b.onclick = () => editUp(b.dataset.edit));
  $$('#ovs .ov').forEach(d => { const b = document.createElement('button'); b.className = 'x ovedit'; b.title = 'Change its words'; b.innerHTML = '<i class="bi bi-pencil"></i>'; b.onclick = () => editUp('ov:' + d.dataset.i); d.appendChild(b); });
  APP.onState(s => $$('#ovs .ov').forEach(d => { const i = +d.dataset.i, p = APP.now(s); d.classList.toggle('on', !!p.ov[i]); d.querySelector('.ovedit').style.visibility = p.ov[i] || s.preview.ov[i] || p.ovLast[i] ? '' : 'hidden'; }));
  IH.ownCueEdit = async it => {
    const c = it.cue, j = (c.ov || []).findIndex(Boolean), o = c.main || c.ov[j].lt, g = IH.ownFind(o.own); if (!g) return toast('That design was deleted', 'warning');
    const L = GFXD.fields(g).filter(l => l.t !== 'img'), v = await form(esc(g.name), F('Name in the rundown', '__n', it.label) + L.map(l => F(l.field, l.id, (o.fields || {})[l.id], l.t === 'ticker')).join(''));
    if (!v) return; const n = v.__n.trim() || it.label; delete v.__n;
    await APP.change(s => { const x = s.rundown.find(y => y.id === it.id); if (!x) return; x.label = n; const t = x.cue.main || x.cue.ov[j].lt; t.fields = Object.assign({}, t.fields, v); }, { raw: true }); toast('Saved: ' + n);
  };

  /* ---------- a camera's picture: colour, crop, mirror, green screen */
  async function camPicture(id) {
    const c0 = IH.camById(id); if (!c0) return; const was = clone(c0.look || {}); let look = clone(was); const K = () => look.key = look.key || {};
    const R = (k, t, a, b, d, st) => `<label class="cprow">${t}<input type="range" class="form-range" data-k="${k}" min="${a}" max="${b}" step="${st || 1}" value="${k.startsWith('key.') ? (K()[k.slice(4)] == null ? d : K()[k.slice(4)]) : look[k] == null ? d : look[k]}"><output></output></label>`;
    let t = 0; const push = () => { clearTimeout(t); t = setTimeout(() => APP.change(s => { const c = s.settings.cams.find(x => x.id === id); if (c) c.look = clone(look); }, { raw: true }), 60); };
    const html = () => `<div class="cpgrid"><div><div class="cpview" id="cpView"></div><p class="hint">What you change shows at once wherever this camera is up.</p></div><div class="text-start">
        <h6>Colour</h6>${R('bri', 'Brightness', 40, 180, 100)}${R('con', 'Contrast', 40, 180, 100)}${R('sat', 'Colour', 0, 220, 100)}${R('hue', 'Tint', -40, 40, 0)}
        <h6 class="mt-3">Crop</h6>${R('zoom', 'Zoom', 100, 400, 100)}${R('x', 'Left / right', 0, 100, 50)}${R('y', 'Up / down', 0, 100, 50)}${swx('data-c="flip"', look.flip, 'Mirror')}
        <h6 class="mt-3">Green screen</h6>${swx('data-c="key"', K().on, 'Take the background colour out', 'What is behind (the background, or the slides in a layout) shows through.')}
        <div id="cpKey" ${K().on ? '' : 'hidden'}><div class="d-flex align-items-center gap-2 my-2"><input type="color" id="cpCol" value="${/^#[0-9a-f]{6}$/i.test(K().color || '') ? K().color : '#00b140'}"><span class="hint m-0">Pick the colour, or click it in the picture</span></div>${R('key.sim', 'How much', 2, 60, 18)}${R('key.soft', 'Soft edge', 0, 30, 8)}${R('key.spill', 'Green on the edges', 0, 50, 12)}</div></div></div>`;
    const wire = () => {
      const v = $('#cpView'), e = APP.camEl(Object.assign({}, c0, { look })); v.innerHTML = ''; v.appendChild(e);
      const out = () => $$('.cprow').forEach(r => { r.querySelector('output').textContent = r.querySelector('input').value; }); out();
      const ap = () => { APP.camLook(e, Object.assign({}, c0, { look })); out(); push(); };
      $$('.cprow input').forEach(i => i.oninput = () => { const k = i.dataset.k; if (k.startsWith('key.')) K()[k.slice(4)] = +i.value; else look[k] = +i.value; ap(); });
      $('[data-c="flip"]').onchange = x => { look.flip = x.target.checked; ap(); }; $('[data-c="key"]').onchange = x => { K().on = x.target.checked; if (!K().color) K().color = $('#cpCol').value; $('#cpKey').hidden = !K().on; ap(); };
      $('#cpCol').oninput = x => { K().color = x.target.value; ap(); };
      v.onclick = x => { const q = e.querySelector('video'); if (!K().on || !q.videoWidth) return; const z = Math.max(1, (look.zoom || 100) / 100), r = v.getBoundingClientRect(); let fx = (x.clientX - r.left) / r.width, fy = (x.clientY - r.top) / r.height; if (look.flip) fx = 2 * (look.x == null ? 50 : look.x) / 100 - fx; const px = (look.x == null ? 50 : look.x) / 100, py = (look.y == null ? 50 : look.y) / 100; fx = px + (fx - px) / z; fy = py + (fy - py) / z; const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d'); g.drawImage(q, Math.max(0, fx * q.videoWidth - 4), Math.max(0, fy * q.videoHeight - 4), 8, 8, 0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; K().color = '#' + [...d].slice(0, 3).map(n => n.toString(16).padStart(2, '0')).join(''); $('#cpCol').value = K().color; ap(); };
    };
    const r = await Swal.fire({ title: 'Picture: ' + esc(c0.name), width: 980, html: '<div id="cpBox"></div>', showCancelButton: true, showDenyButton: true, confirmButtonText: 'Done', denyButtonText: 'Back to normal', cancelButtonText: 'Undo', reverseButtons: true, didOpen: () => { $('#cpBox').innerHTML = html(); wire(); }, preDeny: () => { look = {}; $('#cpBox').innerHTML = html(); wire(); push(); return false; } });
    if (!r.isConfirmed) { look = was; } push();
  }
  IH.camPicture = camPicture;

  /* ---------- a sound input's channel strip (on Master) */
  IH.stripOn = i => !!(i.lowcut || i.comp || i.voice || (i.gate != null && +i.gate > -80) || Object.values(i.eq || {}).some(v => +v));
  const STRIP = { voice: { lowcut: 90, eq: { lo: -2, mid: 2, hi: 2 }, comp: 45, gate: -52, voice: true }, music: { lowcut: 30, eq: { lo: 1, mid: 0, hi: 1 }, comp: 20, gate: -80, voice: false }, off: { lowcut: 0, eq: {}, comp: 0, gate: -80, voice: false } };
  async function strip(id) {
    const get = () => IH.AUD().inputs.find(x => x.id === id), i0 = get(); if (!i0) return; const was = clone(i0);
    const row = (k, t, a, b, u, v, st) => `<label class="cprow">${t}<input type="range" class="form-range" data-k="${k}" min="${a}" max="${b}" step="${st || 1}" value="${v}" data-u="${u}"><output></output></label>`;
    const draw = () => { const i = get(), E = i.eq || {}; $('#stripBox').innerHTML = `<div class="d-flex gap-2 mb-3 justify-content-center"><button class="btn btn-sm btn-outline-primary" data-pre="voice"><i class="bi bi-mic"></i> Good for speech</button><button class="btn btn-sm btn-outline-primary" data-pre="music"><i class="bi bi-music-note"></i> Good for the band</button><button class="btn btn-sm btn-outline-secondary" data-pre="off">All off</button></div>
        <h6>Tone</h6>${row('lowcut', 'Low cut (rumble)', 0, 300, 'Hz', i.lowcut || 0, 5)}${row('eq.lo', 'Bass', -12, 12, 'dB', E.lo || 0, .5)}${row('eq.mid', 'Middle (clearness)', -12, 12, 'dB', E.mid || 0, .5)}${row('eq.hi', 'Treble', -12, 12, 'dB', E.hi || 0, .5)}
        <h6 class="mt-3">Level</h6>${row('comp', 'Compressor (evens out loud and soft)', 0, 100, '%', i.comp || 0, 5)}${row('gate', 'Noise gate (silent when quieter than)', -80, -20, 'dB', i.gate == null ? -80 : i.gate, 1)}
        <div class="mt-3">${swx('data-v', i.voice, 'This is a voice', 'Music and videos go down on the stream while it speaks (how much: Master, Music under voices).')}</div>`;
      const out = () => $$('#stripBox .cprow input').forEach(x => { x.nextElementSibling.textContent = (x.dataset.k === 'gate' && +x.value <= -80) || (['lowcut', 'comp'].includes(x.dataset.k) && !+x.value) ? 'off' : x.value + ' ' + x.dataset.u; }); out();
      const set = fn => IH.audSet(a => { const x = a.inputs.find(y => y.id === id); if (x) fn(x); });
      let t = 0; $$('#stripBox .cprow input').forEach(x => x.oninput = () => { out(); clearTimeout(t); t = setTimeout(() => set(y => { const [a, b] = x.dataset.k.split('.'); if (b) { y.eq = y.eq || {}; y.eq[b] = +x.value; } else y[a] = +x.value; }), 60); });
      $('#stripBox [data-v]').onchange = e => set(y => { y.voice = e.target.checked; }); $$('#stripBox [data-pre]').forEach(b => b.onclick = () => set(y => Object.assign(y, clone(STRIP[b.dataset.pre]))).then(draw)); };
    const r = await Swal.fire({ title: 'Sound: ' + esc(i0.name), width: 620, html: '<div id="stripBox" class="text-start"></div><p class="hint">Heard on the stream and the recording (Master), not in the hall. Press <b>Check the levels</b> on the Audio page and listen while you change it.</p>', showCancelButton: true, confirmButtonText: 'Done', cancelButtonText: 'Undo', reverseButtons: true, didOpen: draw });
    if (!r.isConfirmed) await IH.audSet(a => { const n = a.inputs.findIndex(x => x.id === id); if (n >= 0) a.inputs[n] = was; }); IH.drawAudio();
  }
  $('#audList').addEventListener('click', e => { const b = e.target.closest('[data-a="strip"]'); if (b) { e.stopPropagation(); strip(b.closest('.acard').dataset.id); } }, true);
  $('#mstDuck').onchange = () => IH.audSet(a => { a.master = Object.assign({ vol: 0, mute: false, prog: 0, progMute: false }, a.master || {}, { duck: +$('#mstDuck').value }); });
  $('#netAud').onclick = async () => { const C = pics().filter(c => c.net); if (!C.length) return toast('Add an NDI or network camera first (Cameras)', 'info'); const r = await Swal.fire({ title: 'The sound of a network camera', input: 'select', inputOptions: Object.fromEntries(C.map(c => [c.id, c.name])), showCancelButton: true, confirmButtonText: 'Add' }); if (r.isConfirmed) { const c = C.find(x => x.id === r.value); await IH.audSet(a => { a.inputs.push({ id: 'a' + Date.now().toString(36), name: c.name + ' (sound)', dev: 'net:' + c.id, label: '', ch: 0, watch: true, bus: true, delay: 0 }); }); IH.drawAudio(); } };
  setInterval(() => { const l = IH.feedLv, e = $('#mstLufs'); if (!e || !$('#t-audio').classList.contains('on')) return; const v = l && l.lufs; e.textContent = v == null ? '–' : v.toFixed(1); e.parentElement.className = 'lufs ' + (v == null ? '' : v > -9 ? 'hot' : v > -19 ? 'good' : 'low'); $('#mstLufsT').textContent = v == null ? 'runs while live, or with Check the levels' : (v > -9 ? 'too loud' : v > -19 ? 'good for YouTube and Facebook' : 'too soft') + (l.duck ? ' · music is down for the voice' : ''); }, 500);
  APP.onState(s => { const m = ((s.settings.audio || {}).master) || {}; $('#mstDuck').value = String(m.duck || 0); });

  /* ---------- encoders: the graphics chip (Stream, Record) */
  let enc = null; const ENC = { cpu: 'Processor (x264)', apple: 'Apple chip', nvidia: 'NVIDIA', intel: 'Intel Quick Sync', amd: 'AMD', windows: 'Windows' };
  IH.encName = e => ENC[e] || '';
  async function encLoad(again) { $('#encSt').textContent = 'Trying the graphics chips…'; try { enc = await (await fetch('/__stream/encoders' + (again ? '?again=1' : ''), { cache: 'no-store' })).json(); } catch (e) { enc = null; } encDraw(); }
  function encDraw() {
    const E = enc && enc.encoders || [], v = IH.STRM().enc || 'auto'; ['#stEnc', '#setEnc'].forEach(q => { const e = $(q); if (document.activeElement !== e) setHtml(e, sel([['auto', 'Automatic: ' + (enc && enc.auto ? enc.auto.name : '…')], ...E.map(x => [x.id, x.name]), ['cpu', 'Processor (x264)']], v)); });
    $('#encSt').innerHTML = !enc ? 'Could not look for graphics chips here.' : E.length ? '<i class="bi bi-check-circle text-success"></i> Works on this computer: ' + E.map(x => esc(x.name)).join(', ') + '. Each was tried with a real 1080p video.' : '<i class="bi bi-info-circle"></i> No graphics chip here can make video, so the processor does it. A newer graphics driver may help; then press Look again.';
  }
  ['#stEnc', '#setEnc'].forEach(q => { $(q).onchange = e => IH.stSet(r => { r.enc = e.target.value; }); }); $('#encAgain').onclick = () => encLoad(true); setTimeout(encLoad, 1500);
  $('#stVk').onchange = e => IH.stSet(r => { r.vk = Math.max(0, Math.min(51000, Math.round(+e.target.value * 1000) || 0)) || 0; });
  $('#stMix').onchange = e => IH.stSet(r => { r.mix = e.target.value; }); $('#recMix').onchange = e => IH.recSet(r => { r.prog.mix = e.target.value; });
  $('#stRec').onchange = e => IH.stSet(r => { r.rec = e.target.checked; }); $('#stAuto').onchange = e => IH.stSet(r => { r.auto = e.target.checked; });
  $('#setFps').onchange = e => { APP.change(s => { s.settings.progFps = +e.target.value; }, { raw: true }); if (IH.live || IH.recs.prog) toast('From the next time you go live or record', 'info'); };
  const mixOpts = (s, hall) => [['', hall || 'In House (the hall screen)'], ...APP.mixes(s).map(m => [m.id, m.name])];
  APP.onState(s => { const T = IH.STRM(); [['#stMix', IH.stMix()], ['#recMix', IH.recMix()]].forEach(([q, v]) => { const e = $(q); if (document.activeElement !== e) { setHtml(e, sel(mixOpts(s), v)); e.value = v; } }); if (document.activeElement !== $('#stVk')) $('#stVk').value = T.vk ? T.vk / 1000 : ''; $('#stRec').checked = !!T.rec; $('#stAuto').checked = T.auto !== false; $('#setFps').value = s.settings.progFps === 60 ? '60' : '30'; encDraw(); });

  /* ---------- NDI out: a picture as an NDI source; kept on (it starts again with the app, or after a problem) */
  const ndi = {}, ndiKind = id => 'ndi' + (id || 'hall');
  const ndiWant = s => { const L = []; if (s.settings.ndiHall) L.push(''); APP.mixes(s).forEach(m => { if (m.ndi) L.push(m.id); }); return L; };
  async function ndiSync() {
    if (!IH.FEEDOK) return; const W = ndiWant(S());
    for (const id of Object.keys(ndi)) if (!W.includes(id === 'hall' ? '' : id)) { delete ndi[id]; delete IH.feedUse[ndiKind(id === 'hall' ? '' : id)]; await APP.post('/__stream/stop?kind=' + ndiKind(id === 'hall' ? '' : id)); IH.feedIdle(id === 'hall' ? '' : id); }
    for (const m of W) {
      const k = m || 'hall', o = ndi[k] = ndi[k] || { at: 0 }; let j = null; try { j = await (await fetch('/__stream/status?kind=' + ndiKind(m), { cache: 'no-store' })).json(); } catch (e) {}
      o.on = !!(j && j.live); if (o.on) { o.err = ''; o.fps = j.fps; continue; } if (o.busy || Date.now() - o.at < 8000) continue;
      o.busy = true; o.at = Date.now(); const f = await IH.feedUp(m); if (f.err) { o.err = f.err; o.busy = false; continue; } IH.feedUse[ndiKind(m)] = m;
      const [w, h] = IH.PROGQ[IH.progQ()], r = await APP.post('/__stream/start', { kind: ndiKind(m), mix: m, feed: true, w, h, fps: IH.progFps(), snd: f.f.audio > 0, name: (APP.church().name || APP.brand.key || 'In House').toString().toUpperCase().slice(0, 24) + ' ' + (m ? APP.mixOf(S(), m).name : 'In House') });
      if (!r || !r.ok) { o.err = (r && r.error) || 'NDI could not start'; delete IH.feedUse[ndiKind(m)]; IH.feedIdle(m); } o.busy = false;
    }
    if ($('#t-outputs').classList.contains('on')) ndiDraw();
  }
  let nsBusy = false; setInterval(async () => { if (nsBusy) return; nsBusy = true; try { await ndiSync(); } catch (e) { console.error(e); } nsBusy = false; }, 2000);
  const ndiDraw = () => $$('[data-ndi-st]').forEach(e => { const o = ndi[e.dataset.ndiSt]; e.className = 'small ' + (o && o.err ? 'text-warning' : 'text-body-secondary'); e.textContent = !o ? '' : o.err ? o.err : o.on ? 'Sending' : 'Starting…'; });

  /* ---------- the Outputs page */
  const LOOKK = [['lyrics', 'Lyrics'], ['bible', 'Bible verses'], ['slide', 'Presentation slides'], ['announce', 'Announcements'], ['screen', 'Graphics and designs'], ['video', 'Videos'], ['none', 'Nothing (only a background)']];
  const LOOKV = { same: 'As in the hall', lt: 'Lower third over the camera', over: 'Full words over the camera', side: 'Beside the camera', pip: 'With the camera in a corner', cam: 'Camera only' };
  const lookOpts = k => ['same', ...(['lyrics', 'bible'].includes(k) ? ['lt'] : []), ...(['video', 'none'].includes(k) ? [] : ['over', 'side', 'pip']), 'cam'].map(v => [v, k === 'announce' || k === 'screen' || k === 'slide' ? LOOKV[v].replace('Full words over', 'Over') : LOOKV[v]]);
  const openLook = {};
  function mixCard(m, s) {
    const nm = APP.lookName(m), look = Object.assign({}, APP.LOOKS.same[1], m.look), id = esc(m.id);
    return `<section class="mxcard" data-id="${id}"><div class="mxmon"><iframe src="output.html?view=program&small=1&mix=${id}" title="${esc(m.name)}"></iframe></div><div class="mxbody">
      <div class="d-flex gap-2 align-items-center"><input class="form-control form-control-sm fw-bold" data-m="name" value="${esc(m.name)}" title="Its name">${m.id === LIVE ? '<span class="badge text-bg-danger">Stream</span>' : `<button class="btn btn-sm btn-outline-primary text-nowrap" data-a="send" title="What is in Preview goes to this picture only"><i class="bi bi-arrow-right-circle"></i> Preview here</button><button class="btn btn-sm btn-outline-danger" data-a="del" title="Remove this picture"><i class="bi bi-trash"></i></button>`}</div>
      ${ctl(m.id)}
      <div class="mxlook"><span>Look</span><div class="btn-group btn-group-sm">${Object.entries(APP.LOOKS).map(([k, v]) => `<button class="btn ${nm === k ? 'btn-primary' : 'btn-outline-secondary'}" data-look="${k}">${v[0]}</button>`).join('')}<button class="btn ${nm === 'own' ? 'btn-primary' : 'btn-outline-secondary'}" data-a="own">My own <i class="bi bi-chevron-${openLook[m.id] ? 'up' : 'down'}"></i></button></div></div>
      ${openLook[m.id] ? `<div class="mxown">${LOOKK.map(([k, t]) => `<label>${t}<select class="form-select form-select-sm" data-lk="${k}">${sel(lookOpts(k), look[k])}</select></label>`).join('')}
        <label>Camera corner<select class="form-select form-select-sm" data-m="pos">${sel([['br', 'Bottom right'], ['bl', 'Bottom left'], ['tr', 'Top right'], ['tl', 'Top left']], m.pos || 'br')}</select></label><label>Corner size<select class="form-select form-select-sm" data-m="size">${sel([['22', 'Small'], ['30', 'Medium'], ['40', 'Large']], m.size || 30)}</select></label>
        <div style="grid-column:1/-1"><small class="text-body-secondary">Overlays that show here (click to leave one out)</small><div class="d-flex gap-1 mt-1">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<button class="btn btn-sm ${(m.hideOv || []).includes(n) ? 'btn-outline-secondary text-decoration-line-through' : 'btn-primary'}" data-ov="${n}">${n}</button>`).join('')}</div></div></div>` : ''}
      <div class="mxout"><button class="btn btn-sm btn-outline-secondary" data-a="win" title="In a window: drag it to a monitor, or let OBS, Zoom or Teams capture it"><i class="bi bi-window"></i> Open in a window</button>${swx('data-a="ndi"', m.ndi, 'NDI out')}<span data-ndi-st="${id}"></span></div></div></section>`;
  }
  let outKey = '';
  function drawOut(s) {
    if (!$('#t-outputs').classList.contains('on')) return; const L = APP.mixes(s), sc = (IH.out.output || {}).screens || [], D = IH.out.displays || [];
    const k = JSON.stringify([L, openLook, s.settings.ndiHall, s.settings.holds, sc, D, IH.stMix(), IH.recMix(), s.settings.vcam, (s.settings.mygfx || []).map(g => [g.id, g.name, g.kind])]); if (k === outKey || $('#outMix').contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox])')) return; outKey = k;
    const keep = {}; $$('#outMix .mxcard').forEach(c => { keep[c.dataset.id] = c.querySelector('.mxmon'); });
    // the pictures' monitors are kept as they are: only the controls are drawn again
    L.forEach((m, i) => { let c = $(`#outMix .mxcard[data-id="${CSS.escape(m.id)}"]`); const t = document.createElement('div'); t.innerHTML = mixCard(m, s); if (!c) { $('#outMix').insertBefore(t.firstChild, $('#outMix').children[i] || null); } else c.querySelector('.mxbody').replaceWith(t.querySelector('.mxbody')); });
    $$('#outMix .mxcard').forEach(c => { if (!L.find(m => m.id === c.dataset.id)) c.remove(); });
    $$('.mxctl').forEach(b => ctlDraw(b, s));
    const main = D.length ? (D.find(d => d.name === (IH.out.output || {}).display) || D.find(d => !d.main) || D[0]).name : '';
    $('#outWhere').innerHTML = [['broadcast', 'Stream', 'Go live sends', `<select class="form-select form-select-sm" data-w="stream">${sel(mixOpts(s), IH.stMix())}</select>`], ['record-circle', 'Recording', 'Record, Program keeps', `<select class="form-select form-select-sm" data-w="rec">${sel(mixOpts(s), IH.recMix())}</select>`],
      ...D.map(d => { const x = sc.find(y => y.display === d.name); return ['display', d.name || 'Display', d.w + ' × ' + d.h, d.name === main ? '<span class="badge text-bg-secondary">Main hall screen</span>' : `<select class="form-select form-select-sm" data-w="disp" data-d="${esc(d.name)}">${sel([['-', 'Off'], ...mixOpts(s), ['stage', 'Stage screen (words, next, clock)']], x && x.on ? x.mix || '' : '-')}</select>`]; }),
      ['camera-video', 'Virtual camera', '<span id="vcSt">for Zoom, Teams and other programs</span>', `<select class="form-select form-select-sm" data-w="vcam">${sel([['-', 'Off'], ...mixOpts(s)], (s.settings.vcam || {}).on ? s.settings.vcam.mix || '' : '-')}</select>`],
      ['reception-4', 'NDI: In House', '<span data-ndi-st="hall">the hall screen as an NDI source</span>', swx('data-w="ndiHall"', s.settings.ndiHall, '')]].map(([ic, t, d, c]) => `<div class="owrow"><i class="bi bi-${ic}"></i><div><b>${esc(t)}</b><small>${d}</small></div>${c}</div>`).join('');
    const own = (IH.ownAll ? IH.ownAll() : []).filter(g => g.kind === 'fs').map(g => ['own:' + g.id, 'My design: ' + g.name]);
    $('#outHolds').querySelector('.holdlist').innerHTML = holds().map(h => `<div class="holdrow" data-id="${esc(h.id)}"><input class="form-control form-control-sm" data-k="name" value="${esc(h.name)}"><select class="form-select form-select-sm" data-k="src">${sel([...IH.SCREENS.map(([n, t]) => [n, t]), ...own], h.src)}</select><select class="form-select form-select-sm" data-k="sound" title="What the viewers hear">${sel([['music', 'Microphones off, music on'], ['off', 'No sound'], ['all', 'All sound']], h.sound || 'music')}</select><button class="btn btn-sm btn-outline-secondary" data-a="ed" title="Change its words and background"><i class="bi bi-pencil"></i></button><button class="btn btn-sm btn-outline-danger" data-a="del" title="Remove"><i class="bi bi-trash"></i></button></div>`).join('');
    ndiDraw();
  }
  APP.onState(drawOut); document.addEventListener('displays', () => drawOut(S()));
  setInterval(() => { if ($('#t-outputs').classList.contains('on') && !document.hidden) ndiInfo(); }, 5000);
  $('#tabs button[data-tab="outputs"]').addEventListener('click', () => { drawOut(S()); remLoad(); ndiInfo(); });
  $('#mixAdd').onclick = () => APP.change(s => sw(s, L => { if (L.length >= 6) return toast('Up to 6 pictures', 'info'); let n = 2; while (L.some(m => m.id === 'm' + n)) n++; L.push({ id: 'm' + n, name: 'Mix ' + n, look: APP.LOOKS.same[1] }); }), { raw: true });
  const mid = e => e.target.closest('.mxcard').dataset.id;
  $('#outMix').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || b.closest('.mxctl')) return; const id = mid(e), a = b.dataset.a;
    if (b.dataset.look) return mixSet(id, m => { m.look = clone(APP.LOOKS[b.dataset.look][1]); });
    if (b.dataset.ov) return mixSet(id, m => { const n = +b.dataset.ov, H = new Set(m.hideOv || []); if (H.has(n)) H.delete(n); else H.add(n); m.hideOv = [...H]; });
    if (a === 'own') { openLook[id] = !openLook[id]; return drawOut(S()); }
    if (a === 'win') { const r = await APP.post('/__mixwin?mix=' + id + '&name=' + encodeURIComponent(APP.mixOf(S(), id).name)); if (!r || !r.ok) toast('Only in the app', 'info'); return; }
    if (a === 'send') return APP.change(s => { const m = (s.mix = s.mix || {})[id] = s.mix[id] || {}, P = clone(m.base || s.program); P.main = IH.liveMain(s.preview.main); P.words = true; if (s.preview.bg) P.bg = clone(s.preview.bg); s.preview.ov.forEach((o, i) => { if (o) P.ov[i] = clone(o); }); m.base = P; }, { raw: true });
    if (a === 'del' && await ask('Remove "' + APP.mixOf(S(), id).name + '"?', 'Screens, NDI and recordings that use it go back to the hall picture.', 'Remove')) { await APP.change(s => { sw(s, L => L.splice(L.findIndex(m => m.id === id), 1)); if (s.mix) delete s.mix[id]; }, { raw: true }); const L = clone((IH.out.output || {}).screens || []); if (L.some(x => x.mix === id)) { L.forEach(x => { if (x.mix === id) x.mix = ''; }); IH.setOut({ screens: L }); } }
  });
  $('#outMix').addEventListener('change', e => { const t = e.target, id = t.closest('.mxcard') && mid(e); if (!id || t.closest('.mxctl')) return; if (t.dataset.lk) mixSet(id, m => { m.look = Object.assign({}, APP.LOOKS.same[1], m.look, { [t.dataset.lk]: t.value }); }); else if (t.dataset.m) mixSet(id, m => { m[t.dataset.m] = t.dataset.m === 'size' ? +t.value : t.value.trim() || m[t.dataset.m]; }); else if (t.dataset.a === 'ndi') { if (!IH.FEEDOK) { t.checked = false; return toast('NDI out works on Windows. On a Mac: Open in a window, and use NDI Scan Converter', 'info'); } mixSet(id, m => { m.ndi = t.checked; }); } });
  $('#outWhere').onchange = e => { const t = e.target, w = t.dataset.w; if (w === 'stream') return IH.stSet(r => { r.mix = t.value; }); if (w === 'rec') return IH.recSet(r => { r.prog.mix = t.value; }); if (w === 'ndiHall') { if (!IH.FEEDOK) { t.checked = false; return toast('NDI out works on Windows', 'info'); } return APP.change(s => { s.settings.ndiHall = t.checked; }, { raw: true }); }
    if (w === 'vcam') return IH.vcamSet(t);
    if (w === 'disp') { const L = clone((IH.out.output || {}).screens || []); let x = L.find(y => y.display === t.dataset.d); if (!x) { x = { id: String(Math.max(1, ...L.map(y => +y.id || 1)) + 1), display: t.dataset.d, label: '', on: false }; L.push(x); } x.on = t.value !== '-'; x.mix = t.value === '-' ? '' : t.value; if (x.on && !x.label) x.label = 'Screen ' + x.id; IH.setOut({ screens: L }); } };
  $('#outHolds').onchange = e => { const r = e.target.closest('.holdrow'), k = e.target.dataset.k; if (r && k) holdSet(L => { const h = L.find(x => x.id === r.dataset.id); h[k] = e.target.value.trim() || h[k]; }); };
  $('#outHolds').onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'holdAdd') return holdSet(L => L.push({ id: 'h' + Date.now().toString(36), name: 'New screen', src: 'FS - Welcome', sound: 'music' })); const h = holds().find(x => x.id === b.closest('.holdrow').dataset.id); if (b.dataset.a === 'del') return holdSet(L => L.splice(L.findIndex(x => x.id === h.id), 1)); if (h.src.startsWith('own:')) return IH.designOpen(h.src.slice(4)); store.set('scSel', h.src); tab('graphics'); const p = $(`#scPick [data-n="${CSS.escape(h.src)}"]`); if (p) p.click(); };
  async function ndiInfo() { let j = {}; try { j = await (await fetch('/__ndi', { cache: 'no-store' })).json(); } catch (e) {} $('#ndiSt').innerHTML = j.found ? '<i class="bi bi-check-circle text-success"></i> ' + esc(j.version || 'NDI is ready') + '. Sources on the network: ' + (j.sources.length ? j.sources.map(esc).join(', ') : 'none now') + '.' : '<i class="bi bi-info-circle"></i> ' + esc(j.error || 'NDI could not be checked here.'); }

  /* ---------- remote control */
  let rem = {};
  async function remLoad() { try { rem = await (await fetch('/__remote', { cache: 'no-store' })).json(); } catch (e) { rem = {}; } remDraw(); }
  function remDraw() {
    const a = (rem.addresses || [])[0], u = a ? 'http://' + a + ':' + rem.port : '';
    $('#remBox').innerHTML = !rem.port ? '<p class="hint">Only in the app.</p>' : `<div class="d-flex align-items-center gap-3 mb-2">${swx('id="remOn"', rem.on, rem.on ? 'On' : 'Off')}${rem.on ? `<button class="btn btn-sm btn-outline-secondary ms-auto" id="remNew">New PIN</button>` : ''}</div>` + (rem.on ? `<div class="remadr"><div><small>1. On the phone, open</small><b>${esc(u || 'no network')}</b></div><div><small>2. Type the PIN</small><b class="pin">${esc(rem.pin || '')}</b></div></div>
        <details class="mt-2"><summary class="hint">Stream Deck, Companion or another program</summary><p class="hint">A “Website” button (with “GET in the background”), or Companion's HTTP request, to:</p><code class="d-block user-select-all">${esc(u)}/api/do/next?pin=${esc(rem.pin || '')}</code><p class="hint mb-0">Instead of <b>next</b>: back, take, takeCut, words, clear, black, destHall, destLive, destBoth, livecam1–livecam8, liveFollow, hold1–hold6, ov1–ov8, rdNext, rdGo, replay15, streamGo, streamEnd, recProg, muteAll, and every other shortcut. What is on air: <code>/api/status?pin=…</code></p></details>` : '<p class="hint mb-0">Next, Take, words, cameras, the rundown and the stream from a phone or tablet on the same network, with a PIN. It can only press buttons: files, keys and settings stay here.</p>');
    $('#remOn').onchange = async e => { rem = await APP.post('/__remote?on=' + (e.target.checked ? 1 : 0)); remDraw(); }; if ($('#remNew')) $('#remNew').onclick = async () => { rem = await APP.post('/__remote?on=1&new=1'); remDraw(); toast('A new PIN: every phone must sign in again'); };
  }
  if ($('#t-outputs').classList.contains('on')) { setTimeout(() => { drawOut(S()); remLoad(); ndiInfo(); }, 50); } else remLoad();
  const liveCam = n => { const c = pics()[n - 1]; if (c) return stSet(LIVE, m => { m.cam = c.id; }); };
  const CMD = {};      // more commands for the remote control (extras.js)
  APP.onCmd(IH.cmd = async c => {
    if (Date.now() - c.at > 10000) return; const v = c.v || '';
    const M = { cam: () => IH.camFull(v, true), livecam: () => stSet(LIVE, m => { if (APP.camOk(S(), v)) m.cam = v; }), hold: () => hold(LIVE, v), line: () => IH.goLine(+v), rd: async () => { const b = $$('#rdList .rd')[+v]; const x = b && b.querySelector('[data-a="go"]'); if (x) x.click(); }, streamGo: () => { if (!IH.live) IH.stGo(false, true); }, streamEnd: () => { if (IH.live && !IH.live.test) IH.stGo(false, true); } };
    const f = (CMD[c.a] && (() => CMD[c.a](v))) || M[c.a] || (IH.act && IH.act(c.a)); if (f) await f();
  });
  // what the phone shows: words and names only
  let sumT = 0, sumLast = '';
  const words1 = m => { const s = S(); if (!m) return ''; const L = m.ly || s.live; if (m.type === 'lyrics' && L && L.index != null) { const i = L.items[L.index]; return i ? (typeof i === 'object' ? i.mainLine : i) : ''; } if (m.type === 'bible') return (m.ref || '') + ' ' + (m.text || ''); return what(m); };
  function summary() {
    if (!rem.on) return; const s = S(), P = s.program, d = APP.dest(s), lv = APP.mixSt(s, LIVE), R = s.rundown || [], L = s.live;
    const j = { name: APP.church().name || APP.brand.app || '', dest: d, hall: words1(P.main), hallWhat: what(P.main), preview: what(s.preview.main), live: mixWhat(s, LIVE), words: APP.now(s).words !== false, camOnly: !!lv.camOnly, black: !!lv.black, follow: !lv.base, hold: lv.hold ? lv.hold.id : '', holds: holds().map(h => [h.id, h.name]), cams: pics().map(c => [c.id, c.name]), livecam: (APP.mixCam(s, LIVE) || {}).id || '',
      ov: APP.now(s).ov.map((o, i) => { const x = o || APP.now(s).ovLast[i]; return [!!o, x ? IH.OVNAME[x.kind] + (IH.ovDesc(x) ? ': ' + IH.ovDesc(x) : '') : '']; }), lines: L && s.settings.lyrics !== 'ld' ? L.items.slice(0, 200).map(i => typeof i === 'object' ? i.mainLine : i) : [], line: L ? L.index : null, song: L ? IH.short(L.song) : '', rundown: R.slice(0, 150).map(x => [x.label, !!x.head]),
      stream: IH.live && !IH.live.test ? { since: IH.live.t0, re: !!IH.live.reconnecting, slow: !!IH.live.step } : null, rec: IH.recs.prog ? { since: IH.recs.prog.t0 } : null, muted: !!(s.settings.mute || {}).all, stageMsg: (s.stage || {}).msg || '', quick: IH.quick ? IH.quick() : [] };
    const t = JSON.stringify(j); if (t !== sumLast) { sumLast = t; APP.post('/__remote/summary', j); }
  }
  APP.onState(() => { clearTimeout(sumT); sumT = setTimeout(summary, 80); }); setInterval(summary, 1000);

  // the Stream page: the picture that goes out (or would go out), as it is now
  const stPic = () => { const on = $('#t-stream').classList.contains('on') && !(IH.live && IH.live.stream), u = on ? 'output.html?view=program&small=1&mix=' + (IH.stMix() || '') : '', f = $('#stPvF'); if ((f.getAttribute('src') || '') !== u) { if (u) f.src = u; else f.removeAttribute('src'); f.style.display = u ? '' : 'none'; } $('#stPvNone').style.visibility = u ? 'hidden' : ''; };
  APP.onState(stPic); setInterval(stPic, 500);

  /* ---------- replay and clips (Record page) */
  let rpOn = false, rpT = 0;
  const rpMix = () => IH.stMix();
  const replayOn = async on => { await replayOn1(on); rpDraw(); };
  async function replayOn1(on) {
    if (on) { const f = await IH.feedUp(rpMix()); if (f.err) return toast(f.err, 'error'); IH.feedUse.replay = rpMix(); const [w, h] = IH.PROGQ[IH.progQ() === '2160' ? '1080' : IH.progQ()], r = await APP.post('/__stream/start', { kind: 'replay', mix: rpMix(), feed: true, w, h, fps: IH.progFps(), vk: 12000, ak: 192, enc: IH.STRM().enc || 'auto', snd: f.f.audio > 0 }); if (!r || !r.ok) { delete IH.feedUse.replay; IH.feedIdle(rpMix()); return toast((r && r.error) || 'Replay could not start', 'error'); } rpOn = true; rpT = Date.now(); }
    else { rpOn = false; const m = IH.feedUse.replay; delete IH.feedUse.replay; await APP.post('/__stream/stop?kind=replay'); IH.feedIdle(m); }
  }
  async function replay(n, out) {
    if (!rpOn) { toast('Turn Replay on first (Record page)', 'info'); return; } if (Date.now() - rpT < 6000) return toast('A few seconds more: Replay has just started', 'info');
    const r = await APP.post('/__replay/save?s=' + n + '&name=' + encodeURIComponent('Replay ' + IH.recStamp() + '-' + String(new Date().getSeconds()).padStart(2, '0'))); if (!r || !r.ok) return toast((r && r.error) || 'No replay', 'error');
    await IH.loadBgs(); const b = { kind: 'video', src: APP.media(r.name), name: r.name.split('/').pop(), loop: false, sound: false }; await IH.bgPreview(b); toast('The last ' + n + ' seconds are in Preview: Take plays them'); if (out) IH.take();
  }
  function rpDraw() { $('#rpOn').checked = rpOn; $$('[data-rp]').forEach(b => { b.disabled = !rpOn; }); $('#rpSt').textContent = !IH.FEEDOK ? 'Replay works on Windows.' : rpOn ? 'Keeping the last 3 minutes.' : ''; }
  $('#rpOn').onchange = e => { if (!IH.FEEDOK) { e.target.checked = false; return rpDraw(); } replayOn(e.target.checked); }; $$('[data-rp]').forEach(b => b.onclick = () => replay(+b.dataset.rp)); rpDraw();
  setInterval(async () => { if (!rpOn) return; let j = null; try { j = await (await fetch('/__stream/status?kind=replay', { cache: 'no-store' })).json(); } catch (e) {} if (j && !j.live) { rpOn = false; const m = IH.feedUse.replay; delete IH.feedUse.replay; IH.feedIdle(m); rpDraw(); toast('Replay stopped', 'warning'); } }, 5000);
  async function clip(name) {
    const base = name.split('/').pop().replace(/\.\w+$/, ''), tm = x => { const p = String(x).trim().split(':').map(Number); return p.some(isNaN) ? NaN : p.reduce((a, b) => a * 60 + b, 0); }, ft = t => (t >= 3600 ? Math.floor(t / 3600) + ':' : '') + String(Math.floor(t / 60) % 60).padStart(2, '0') + ':' + (t % 60).toFixed(1).padStart(4, '0');
    const r = await Swal.fire({ title: 'Cut a clip', width: 860, showCancelButton: true, confirmButtonText: 'Save the clip', reverseButtons: true, showLoaderOnConfirm: true, allowOutsideClick: () => !Swal.isLoading(), html: `<video id="clV" src="${APP.media(name)}" controls style="width:100%;border-radius:8px;background:#000"></video><div class="clipbar"><label>From<span class="input-group input-group-sm"><input class="form-control" id="clA" value="00:00.0"><button class="btn btn-outline-primary" id="clAs">Start here</button></span></label><label>To<span class="input-group input-group-sm"><input class="form-control" id="clB"><button class="btn btn-outline-primary" id="clBs">End here</button></span></label><label style="flex:2">Name<input class="form-control form-control-sm" id="clN" value="${esc(base)} clip"></label></div><p class="hint">Play it to where the clip starts, press <b>Start here</b>, then the same for the end. The clip goes to Videos; the recording stays as it is.</p>`,
      didOpen: () => { const v = $('#clV'); v.onloadedmetadata = () => { if (!$('#clB').value && isFinite(v.duration)) $('#clB').value = ft(v.duration); }; $('#clAs').onclick = () => { $('#clA').value = ft(v.currentTime); }; $('#clBs').onclick = () => { $('#clB').value = ft(v.currentTime); }; },
      preConfirm: async () => { const a = tm($('#clA').value), b = tm($('#clB').value); if (!(b > a)) { Swal.showValidationMessage('The end must be after the start (minutes:seconds)'); return false; } const x = await APP.post('/__clip', { src: name, from: a, to: b, name: $('#clN').value, enc: IH.STRM().enc || 'auto' }); if (!x || !x.ok) { Swal.showValidationMessage((x && x.error) || 'The clip could not be made'); return false; } return x; } });
    if (r.isConfirmed) { await IH.loadBgs(); toast('Saved in Videos: ' + r.value.name.split('/').pop()); }
  }
  $('#recList').addEventListener('click', e => { const b = e.target.closest('[data-clip]'); if (b) clip(b.dataset.clip); });
  new MutationObserver(() => $$('#recList [data-play]').forEach(b => { if (b.disabled || b.nextElementSibling) return; const c = document.createElement('button'); c.className = 'btn btn-sm btn-outline-secondary'; c.dataset.clip = b.dataset.play; c.title = 'Cut a clip out of it (the sermon, a song)'; c.innerHTML = '<i class="bi bi-scissors"></i> Clip'; b.after(c); })).observe($('#recList'), { childList: true });

  /* ---------- Inputs: everything that can be shown or heard, in one list; each can be found, put in Preview and changed */
  const INK = [['', 'All'], ['cam', 'Cameras'], ['aud', 'Sound'], ['own', 'My designs'], ['lt', 'Lower thirds'], ['ann', 'Announcements'], ['gfx', 'Graphics'], ['deck', 'Presentations'], ['media', 'Pictures and videos'], ['plug', 'Plug-ins'], ['music', 'Music'], ['song', 'Songs'], ['dest', 'Stream destinations']];
  let inF = store.get('inF', '');
  const nameOf = i => (S().settings.mediaName || {})[i.name] || i.file || i.name.split('/').pop();
  function inputs() {
    const s = S(), A = [], add = (k, ic, name, sub, o) => A.push(Object.assign({ k, ic, name, sub }, o)), on = m => !!m && JSON.stringify(m), P = s.program, V = s.preview, up = x => on(x) && (on(P.main) === on(x) ? 'hall' : on(V.main) === on(x) ? 'pv' : ''), ovUp = x => P.ov.some(o => on(o) === on(x)) ? 'hall' : V.ov.some(o => on(o) === on(x)) ? 'pv' : '';
    IH.cams().forEach(c => { const has = m => !!m && m.type === 'cam' && (m.cams || []).includes(c.id); add('cam', 'camera-video', c.name, c.net ? (c.net.guest ? 'Remote guest' : c.net.win ? 'A window of this computer' : c.net.screen ? 'Display: ' + c.net.screen : c.net.ndi ? 'NDI: ' + c.net.ndi : 'Network camera') : c.label || 'PTZ only', { st: has(P.main) ? 'hall' : has(V.main) ? 'pv' : '', pv: () => IH.camFull(c.id, false), ed: () => IH.camEdit(c), more: [['sliders', 'Picture: colour, crop, green screen', () => camPicture(c.id)]], ren: v => APP.change(t => { t.settings.cams.find(x => x.id === c.id).name = v; }, { raw: true }) }); });
    IH.AUD().inputs.forEach(i => add('aud', 'mic', i.name, (i.label || (String(i.dev).startsWith('net:') ? 'Network camera' : 'Sound input')) + (i.bus ? ' · on Master' : ''), { ed: () => { tab('audio'); IH.drawAudio(); IH.audEdit(i); }, more: i.bus ? [['sliders', 'Sound: equaliser, gate, compressor', () => strip(i.id)]] : [], ren: v => IH.audSet(a => { a.inputs.find(x => x.id === i.id).name = v; }) }));
    if (IH.plugInputs) IH.plugInputs(add, P, V);
    IH.ownAll().forEach(g => { const it = IH.ownItem(g), h = o => o && (o.own === g.id || o.lt && o.lt.own === g.id); add('own', 'brush', g.name, g.kind === 'fs' ? 'Full screen' : 'Over the picture', { st: [P.main, ...P.ov].some(h) ? 'hall' : [V.main, ...V.ov].some(h) ? 'pv' : '', pv: () => g.kind === 'fs' ? IH.toPreview(it, true) : IH.ovPut(it, IH.ovCh('lt') - 1, false, true), ed: () => IH.designOpen(g.id), more: [['pencil-square', 'Its words', () => ownWords(g.id, IH.ownFields(g, IH.ownVals[g.id]))]], ren: v => APP.change(t => { t.settings.mygfx.find(x => x.id === g.id).name = v; }, { raw: true }) }); });
    (s.ltList || []).forEach(x => { const it = IH.ltObj(x); add('lt', 'person-badge', IH.ltLabel(x), IH.LTKN[x.kind], { st: ovUp(it), pv: () => IH.ovPut(it, IH.ovCh('lt') - 1, false, true), ed: () => { IH.ltLoad(x); IH.ltEditSet(x.id); tab('lt'); } }); });
    (s.annList || []).forEach((f, n) => { const m = IH.anMain(f); add('ann', 'megaphone', IH.anLabel(f), f.date || f.body || '', { st: up(m), pv: () => IH.toPreview(m, true), ed: async () => { const v = await form('Announcement', F('Small line above', 'kicker', f.kicker) + F('Headline', 'headline', f.headline) + F('Details', 'body', f.body, true) + F('Date', 'date', f.date) + F('Place', 'place', f.place)); if (v) { await mainSwap(m, IH.anMain(v)); APP.change(t => { if (t.annList[n]) t.annList[n] = v; }, { raw: true }); } } }); });
    IH.SCREENS.forEach(([n, t, ic]) => add('gfx', ic, t, 'Church graphic', { st: P.main && P.main.name === n ? 'hall' : V.main && V.main.name === n ? 'pv' : '', pv: async () => { await IH.scLoad(n); IH.toPreview(IH.scMain(n)); }, ed: () => { tab('graphics'); const p = $(`#scPick [data-n="${CSS.escape(n)}"]`); if (p) p.click(); } }));
    IH.decks.forEach(d => { const h = m => !!m && m.type === 'slide' && m.deck === d.name; add('deck', 'easel2', d.title || d.name, d.slides.length + ' slides', { st: h(P.main) ? 'hall' : h(V.main) ? 'pv' : '', pv: () => IH.toPreview(IH.slideOf(d, 0)), ed: () => { tab('pres'); const t = $$('#prDecks [data-name], #prDecks > *').find(x => x.dataset.name === d.name || x.textContent.includes(d.title || d.name)); if (t) t.click(); setTimeout(() => { if ($('#prEditBar').style.display === 'none') $('#prEdit').click(); }, 150); } }); });
    IH.media.filter(i => i.kind === 'image' || i.kind === 'video').forEach(i => { const src = APP.media(i.name), h = b => !!b && b.src === src; add('media', i.kind === 'video' ? 'film' : 'image', nameOf(i), i.folder || 'Hall Media', { img: i.kind === 'image' ? src : '', st: h(P.bg) ? 'hall' : h(V.bg) ? 'pv' : '', pv: () => IH.bgPreview({ kind: i.kind, src, name: nameOf(i), loop: i.folder !== 'Videos', sound: i.folder === 'Videos' }), ed: null, ren: v => APP.change(t => { t.settings.mediaName = Object.assign({}, t.settings.mediaName, { [i.name]: v }); }, { raw: true }) }); });
    IH.media.filter(i => i.kind === 'audio').forEach(i => add('music', 'music-note', nameOf(i), 'Music', { st: s.music && s.music.src === APP.media(i.name) ? 'hall' : '', ed: () => tab('music'), ren: v => APP.change(t => { t.settings.mediaName = Object.assign({}, t.settings.mediaName, { [i.name]: v }); }, { raw: true }) }));
    IH.songs.forEach(x => { const n = x.name || x; add('song', 'music-note-beamed', IH.short(n), n.includes('/') ? n.split('/')[0] : 'My songs', { st: s.live && s.live.song === n ? (P.main && P.main.type === 'lyrics' ? 'hall' : 'pv') : '', pv: async () => { await IH.openSong(n); tab('lyrics'); }, ed: async () => { const r = await fetch('/__song?name=' + encodeURIComponent(n), { cache: 'no-store' }); tab('lyrics'); IH.edit(n, r.ok ? await r.text() : ''); } }); });
    IH.STRM().dests.forEach(d => add('dest', 'broadcast', d.name, (d.on ? 'On' : 'Off') + ' · ' + String(d.url || '').replace(/\?.*/, ''), { st: IH.live && !IH.live.test && IH.live.dests.includes(d.name) ? 'live' : '', ed: () => { tab('stream'); IH.stPage(); }, ren: v => IH.stSet(r => { r.dests.find(x => x.id === d.id).name = v; }) }));
    return A;
  }
  let inL = [], inKey = '';
  function drawIn(force) {
    if (!$('#t-inputs').classList.contains('on')) return; const A = inputs(), q = $('#inFind').value.trim().toLowerCase().split(/\s+/).filter(Boolean), n = k => A.filter(x => !k || x.k === k).length;
    const hit = A.filter(x => (!inF || x.k === inF) && (inF || q.length || x.k !== 'song') && q.every(w => (x.name + ' ' + x.sub).toLowerCase().includes(w))); inL = hit.slice(0, 240);
    const key = JSON.stringify([inF, q, inL.map(x => [x.k, x.name, x.sub, x.st]), INK.map(x => n(x[0]))]); if (!force && key === inKey) return; inKey = key;
    $('#inTabs').innerHTML = INK.map(([k, t]) => `<button class="${k === inF ? 'on' : ''}" data-k="${k}">${t}<small>${n(k)}</small></button>`).join('');
    $('#inList').innerHTML = inL.map((x, i) => `<div class="inrow ${x.st || ''}" data-i="${i}"><span class="inic">${x.img ? `<img loading="lazy" src="${esc(x.img)}" alt="">` : `<i class="bi bi-${x.ic}"></i>`}</span><div class="min-w-0"><b>${esc(x.name)}</b><small>${esc((!inF ? INK.find(y => y[0] === x.k)[1] + ' · ' : '') + (x.sub || ''))}</small></div>${x.st ? `<em>${{ hall: x.k === 'music' ? 'PLAYING' : 'ON SCREEN', pv: 'PREVIEW', live: 'LIVE' }[x.st]}</em>` : ''}<span class="inact">${x.pv ? '<button data-a="pv" title="To Preview"><i class="bi bi-eye"></i></button>' : ''}${(x.more || []).map((m, j) => `<button data-a="m${j}" title="${m[1]}"><i class="bi bi-${m[0]}"></i></button>`).join('')}${x.ren ? '<button data-a="ren" title="Rename"><i class="bi bi-input-cursor-text"></i></button>' : ''}${x.ed ? '<button data-a="ed" title="Edit"><i class="bi bi-pencil"></i> Edit</button>' : ''}</span></div>`).join('') + (hit.length > inL.length ? `<p class="hint">${inL.length} of ${hit.length}: type to find more.</p>` : '') + (hit.length ? '' : '<p class="hint">Nothing here yet.</p>') + (!inF && !q.length && n('song') ? `<p class="hint">Your ${n('song')} songs: pick Songs, or type a name.</p>` : '');
  }
  $('#inTabs').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { inF = b.dataset.k; store.set('inF', inF); drawIn(true); } }; $('#inFind').oninput = () => drawIn();
  $('#inList').onclick = async e => { const b = e.target.closest('[data-a]'), r = e.target.closest('.inrow'); if (!b) return; const x = inL[+r.dataset.i], a = b.dataset.a; if (a === 'pv') await x.pv(); else if (a === 'ed') await x.ed(); else if (a === 'ren') { const v = await askText('Its name', x.name); if (v && v.trim()) await x.ren(v.trim().slice(0, 80)); } else await x.more[+a.slice(1)][2](); drawIn(true); };
  $('#inAdd').onchange = e => { const v = e.target.value; e.target.value = ''; ({ cam: () => IH.camEdit(null), aud: () => { tab('audio'); IH.audEdit(null); }, own: () => { IH.designOpen(); $('#dgNew').click(); }, lt: () => tab('lt'), ann: () => tab('announce'), deck: () => { tab('pres'); $('#prImport').click(); }, media: async () => { await APP.post('/__media/add?to=Backgrounds'); IH.loadBgs(); }, music: async () => { await APP.post('/__media/add?to=Music'); IH.loadBgs(); }, song: () => { tab('lyrics'); $('#soNew').click(); }, dest: () => { tab('stream'); IH.stPage(); } }[v] || (() => {}))(); };
  APP.onState(() => drawIn()); document.addEventListener('bgs', () => drawIn()); $('#tabs button[data-tab="inputs"]').addEventListener('click', () => drawIn(true));

  window.IHdesign(IH);
  if ($('#t-inputs').classList.contains('on')) drawIn(true);

  /* ---------- the Dashboard, the Checks, the shortcuts */
  IH.dash.live = s => { const st = APP.mixSt(s, LIVE), c = APP.mixCam(s, LIVE), P = APP.mixProgram(s, LIVE); return { st: IH.live && !IH.live.test ? 'on' : '', big: st.hold ? 'easel' : 'broadcast', cam: P.bg && P.bg.kind === 'cam' ? c : null, text: mixWhat(s, LIVE) || 'Nothing up', sub: { hall: 'Taking to In House only', live: 'Taking to Live only', both: 'Follows the hall' }[APP.dest(s)] }; };
  IH.dash.design = s => { const h = o => o && (o.own || o.lt && o.lt.own), a = [s.program.main, ...s.program.ov].find(h), b = [s.preview.main, ...s.preview.ov].find(h), o = a || b, g = o && IH.ownFind(o.own || o.lt.own); return { st: a ? 'on' : b ? 'pv' : '', big: 'brush', text: g ? g.name : IH.ownAll().length + ' of my designs', sub: g ? '' : 'Make lower thirds and graphics' }; };
  IH.cards = () => [['live', 'Live picture', 'broadcast-pin', 'outputs'], ['design', 'Design', 'brush', 'design']];
  IH.checks = async (add, go) => {
    const s = S(), st = APP.mixSt(s, LIVE), d = APP.dest(s);
    add('Live', d === 'both' ? 'ok' : 'warn', d === 'both' ? 'Take goes to the hall and Live' : 'Take goes to ' + (d === 'hall' ? 'the hall' : 'Live') + ' only', '', d === 'both' ? null : { label: 'Set to Both', run: () => setDest('both') });
    if (st.base || st.black || st.camOnly) add('Live', 'warn', 'Live shows something of its own: ' + mixWhat(s, LIVE), '', { label: 'Follow the hall', run: () => stSet(LIVE, m => { m.base = null; m.black = false; m.camOnly = false; m.hold = null; }) });
    const lk = Object.values((APP.mixOf(s, LIVE).look) || {}); if (lk.some(x => x !== 'same') && !pics().length) add('Live', 'warn', 'Live wants a camera, but there is none', 'Until then it shows the same as the hall.', go('cams'));
    if (enc) add('Live', enc.encoders.length ? 'ok' : 'warn', enc.encoders.length ? 'Video is made by ' + enc.auto.name : 'No graphics chip can make video here: the processor does it', enc.encoders.length ? '' : 'Fine at 720p or 1080p on a strong computer.', go('settings'));
    if (ndiWant(s).length) { const bad = Object.values(ndi).find(x => x.err); add('Live', bad ? 'fail' : 'ok', bad ? 'NDI out is not working' : 'NDI out is on', bad ? bad.err : '', go('outputs')); }
    if (pics().some(c => c.net)) { let j = {}; try { j = await (await fetch('/__netcams', { cache: 'no-store' })).json(); } catch (e) {} pics().filter(c => c.net).forEach(c => { const x = j[c.id]; if (x) add('Cameras', x.ok ? 'ok' : 'fail', c.name + (x.ok ? ': pictures are coming in' : ': no picture'), x.say, go('cams')); }); }
    if (IH.extraChecks) await IH.extraChecks(add, go);
    if (rem.on) add('Live', 'ok', 'The remote control is on', 'Turn it off on Outputs when nobody uses it.', go('outputs'));
  };
  setInterval(async () => { if (!$('#t-cams').classList.contains('on') || !pics().some(c => c.net)) return; let j = {}; try { j = await (await fetch('/__netcams', { cache: 'no-store' })).json(); } catch (e) {} $$('#camList .camrow').forEach(r => { const x = j[r.dataset.id], e = r.querySelector('.netst'); if (e) e.textContent = x ? (x.ok ? ' · picture OK' : ' · ' + x.say) : ''; }); }, 1500);
  return [
    ...DEST.map(([k, t]) => ['In House / Live', 'dest' + k[0].toUpperCase() + k.slice(1), 'Take to: ' + t, [], () => setDest(k)]),
    ['In House / Live', 'liveCamOnly', 'Live: camera only on / off', [], () => stSet(LIVE, m => { m.camOnly = !m.camOnly; })], ['In House / Live', 'liveBlack', 'Live: black on / off', [], () => stSet(LIVE, m => { m.black = !m.black; })],
    ['In House / Live', 'liveFollow', 'Live: follow the hall again', [], () => stSet(LIVE, m => { m.base = null; m.hold = null; m.black = false; m.camOnly = false; })],
    ...[1, 2, 3, 4, 5, 6].map(n => ['In House / Live', 'hold' + n, 'Live: screen ' + n + ' (Starting soon…) on / off', [], () => { const h = holds()[n - 1]; if (h) hold(LIVE, h.id); }]),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => ['In House / Live', 'livecam' + n, 'Live: use camera ' + n, [], () => liveCam(n)]),
    ['In House / Live', 'editProgram', 'Edit the words on the hall screen', ['E'], () => editUp('program')], ['In House / Live', 'editPreview', 'Edit the words in Preview', [], () => editUp('preview')],
    ...(window.IHextra ? window.IHextra(IH, { stSet, hold, swx, sel, setHtml, CMD }) : []),
    ...[10, 15, 30].map(n => ['Record', 'replay' + n, 'Replay: the last ' + n + ' seconds to Preview', [], () => replay(n)]),
  ];
};
