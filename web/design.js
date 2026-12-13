/* Draws the operator's own design (designs.js) for lyrics or a Bible verse; see design.html for the URL.
   In the editor (&edit=1) the texts can be dragged, and sized by their corner; window.DESIGN_EDIT tells the Control window
   which text was picked (parent.DESIGN_PICK(name)), and the Control window picks one with window.DESIGN_SELECT(name). */
(async function () {
  const Q = new URLSearchParams(location.search);
  const KIND = Q.get('kind') === 'bible' ? 'bible' : 'lyrics', LAYOUT = Q.get('layout') === 'lt' ? 'lt' : 'fs', KEY = KIND + '-' + LAYOUT;
  const EDIT = Q.has('edit');
  const $ = s => document.querySelector(s);
  document.body.classList.toggle('edit', EDIT);
  const stage = $('#stage'), box = $('#box'), pic = $('#pic'), tint = $('#tint');
  let scale = 1;
  const fit = () => { scale = Math.min(innerWidth / 1920, innerHeight / 1080); stage.style.transform = `translate(${(innerWidth - 1920 * scale) / 2}px, ${(innerHeight - 1080 * scale) / 2}px) scale(${scale})`; };
  addEventListener('resize', fit); fit();
  await APP.ready;

  let D = DESIGNS.get(APP.state, KEY), sel = null, dragging = false, made = '';
  const els = {};
  // ---------- what the texts say
  const SAMPLE = {
    lyrics: { title: '214 · We Have This Hope', section: 'Verse 1', text: 'We have this hope that burns within our hearts,\nHope in the coming of the Lord.', tr: 'Yɛwɔ anidaso a ɛhyerɛn wɔ yɛn akoma mu', credit: 'SDA Hymnal' },
    bible: { ref: 'John 3:16', text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.', version: 'KJV' },
  };
  let words = {}, shown = true;
  if (KIND === 'bible') {
    words = { ref: Q.get('ref') || '', text: Q.get('text') || '', version: Q.get('version') || '' };
    if (words.ref === '-') words.ref = ''; if (words.version === '-') words.version = '';
    if (EDIT && !words.text) words = SAMPLE.bible;
  } else {
    await new Promise(ok => { const s = document.createElement('script'); s.src = 'gfx/overlays/shared/hymn-feed.js'; s.onload = ok; s.onerror = ok; document.head.appendChild(s); });
    if (window.HYMN) HYMN.onUpdate(x => {
      words = { title: [x.number, x.title].filter(Boolean).join(' · ') + (x.title2 ? ' · ' + x.title2 : ''), section: x.section || '', text: x.text || '', tr: x.translation || '', credit: x.credit || '' };
      shown = !!x.visible;
      if (EDIT && !words.text && !words.tr) { words = SAMPLE.lyrics; shown = true; }
      draw();
    });
    else if (EDIT) words = SAMPLE.lyrics;
  }

  // ---------- draw
  function bgDraw() {
    const b = D.bg, k = [b.kind, b.src].join('|');
    if (k !== made) {
      made = k; pic.innerHTML = '';
      if (b.src && b.kind === 'video') { const v = document.createElement('video'); v.src = b.src; v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.play().catch(() => {}); pic.appendChild(v); }
      else if (b.src && b.kind === 'image') { const i = document.createElement('img'); i.src = b.src; pic.appendChild(i); }
    }
    const m = pic.firstChild;
    if (m) Object.assign(m.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: b.fit || 'cover', objectPosition: (b.x ?? 50) + '% ' + (b.y ?? 50) + '%', transform: 'scale(' + (b.zoom || 100) / 100 + ')', transformOrigin: (b.x ?? 50) + '% ' + (b.y ?? 50) + '%' });
    const hex = (b.color || '#000000').slice(0, 7), a = Math.round(Math.max(0, Math.min(100, b.dim ?? 0)) * 2.55).toString(16).padStart(2, '0');
    tint.style.background = hex + a;
  }
  function draw() {
    if (dragging) return;
    D = DESIGNS.get(APP.state, KEY);
    const lt = LAYOUT === 'lt', H = lt ? 1080 * (D.h || 30) / 100 : 1080;
    Object.assign(box.style, { height: H + 'px', top: lt ? (1080 - H - 1080 * (D.bottom || 0) / 100) + 'px' : '0px' });
    bgDraw();
    for (const [k, e] of Object.entries(D.els)) {
      let n = els[k];
      if (!n) { n = els[k] = document.createElement('div'); n.className = 'el'; n.dataset.k = k; n.innerHTML = '<span></span><i class="h"></i><em class="tag"></em>'; box.appendChild(n); if (EDIT) grab(n); }
      place(n, e, H);
      const t = k === 'foot' ? (e.text || (EDIT ? 'Your own words here' : '')) : (words[k] || '');
      const span = n.firstChild;
      if (span.textContent !== t) span.textContent = t;
      n.querySelector('em').textContent = DESIGNS.NAMES[k] || k;
      n.classList.toggle('hide', !e.show);
      n.style.display = !e.show && !EDIT ? 'none' : '';
      n.classList.toggle('sel', k === sel);
      n.classList.toggle('shadow', D.shadow !== false);
      shrink(n, e);
    }
    // lyrics: no words (LyricDisplay's output off / no line) = the words go; a lower third goes as a whole
    const off = !EDIT && KIND === 'lyrics' && !shown;
    box.classList.toggle('off', off && lt);
    for (const k of ['text', 'tr', 'section']) if (els[k]) els[k].classList.toggle('gone', off);
  }
  function place(n, e, H) {
    Object.assign(n.style, { left: e.x / 100 * 1920 + 'px', top: e.y / 100 * H + 'px', width: e.w / 100 * 1920 + 'px', height: e.h / 100 * H + 'px',
      color: e.color, textAlign: e.align, fontFamily: `"${e.font}", "Segoe UI", sans-serif`, fontWeight: e.bold ? 700 : 400, fontStyle: e.italic ? 'italic' : 'normal', textTransform: e.upper ? 'uppercase' : 'none',
      alignItems: e.align === 'left' ? 'flex-start' : e.align === 'right' ? 'flex-end' : 'center' });
  }
  // the text gets smaller until it fits its box
  function shrink(n, e) {
    let f = e.size; n.style.fontSize = f + 'px';
    const span = n.firstChild;
    while (f > 14 && (span.scrollHeight > n.clientHeight + 2 || span.scrollWidth > n.clientWidth + 2)) { f -= 2; n.style.fontSize = f + 'px'; }
  }

  // ---------- the editor: drag a text to move it, drag its corner to size it
  function grab(n) {
    n.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      const k = n.dataset.k, e = D.els[k], resize = ev.target.classList.contains('h');
      sel = k; draw(); try { parent.DESIGN_PICK && parent.DESIGN_PICK(k); } catch (x) {}
      const H = box.clientHeight, x0 = ev.clientX, y0 = ev.clientY, s = { x: e.x, y: e.y, w: e.w, h: e.h };
      dragging = true; n.setPointerCapture(ev.pointerId);
      const r1 = v => Math.round(v * 10) / 10;
      const move = m => {
        const dx = (m.clientX - x0) / scale / 1920 * 100, dy = (m.clientY - y0) / scale / H * 100;
        if (resize) { e.w = r1(Math.max(4, s.w + dx)); e.h = r1(Math.max(3, s.h + dy)); }
        else { e.x = r1(Math.min(100 - 2, Math.max(-50, s.x + dx))); e.y = r1(Math.min(100 - 2, Math.max(-50, s.y + dy))); }
        place(n, e, H); shrink(n, e);
      };
      const up = () => {
        n.removeEventListener('pointermove', move); n.removeEventListener('pointerup', up);
        dragging = false;
        const v = { x: e.x, y: e.y, w: e.w, h: e.h };
        APP.change(st => { const ds = st.settings.designs = st.settings.designs || {}, d = ds[KEY] = ds[KEY] || {}; d.els = d.els || {}; d.els[k] = Object.assign(d.els[k] || {}, v); });
      };
      n.addEventListener('pointermove', move); n.addEventListener('pointerup', up);
    });
  }
  window.DESIGN_SELECT = k => { sel = k; draw(); };
  APP.onState(draw);
  if (document.fonts) document.fonts.ready.then(draw);
  draw();
})();
