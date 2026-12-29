/* The Control window: everything is set up in Preview first, then goes Out to the hall screen (Take, or a section's Out).
   Overlays 1-4 work like vMix's: a lower third, the ticker, the logo bug or the spinning logo sits on a numbered overlay
   over everything; its number button puts it in / takes it out. Every button has a key (Settings › Keys). */
(async function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const store = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('ih.' + k)); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => localStorage.setItem('ih.' + k, JSON.stringify(v)) };
  const esc = APP.esc;
  const bgKey = b => b ? [b.kind, b.src || b.name || ''].join('|') : '';
  const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
  // questions and messages (SweetAlert2)
  const ask = (title, text, yes) => window.Swal ? Swal.fire({ title, text, icon: 'question', showCancelButton: true, confirmButtonText: yes || 'Yes', cancelButtonText: 'Cancel', reverseButtons: true, focusCancel: true }).then(r => r.isConfirmed) : Promise.resolve(confirm(title + '\n' + (text || '')));
  const askText = (title, value) => window.Swal ? Swal.fire({ title, input: 'text', inputValue: value || '', showCancelButton: true, confirmButtonText: 'OK', reverseButtons: true }).then(r => r.isConfirmed ? r.value : null) : Promise.resolve(prompt(title, value || ''));
  const toast = (title, icon) => window.Swal && Swal.fire({ toast: true, position: 'bottom-end', timer: 2200, showConfirmButton: false, icon: icon || 'success', title });
  // light / dark
  const theme = t => { document.documentElement.dataset.bsTheme = t; store.set('theme', t); $('#themeBtn').innerHTML = t === 'dark' ? '<i class="bi bi-sun"></i>' : '<i class="bi bi-moon-stars"></i>'; };
  theme(store.get('theme', 'dark'));
  $('#themeBtn').onclick = () => theme(document.documentElement.dataset.bsTheme === 'dark' ? 'light' : 'dark');
  await APP.ready;
  const B = APP.brand;
  document.title = B.app || document.title;
  $('#appName').textContent = B.app || 'In House Media Controller';
  $('#eventName').textContent = [B.event, B.theme].filter(Boolean).join(' · ');
  $('#logo').src = 'gfx/logo/' + (B.key === 'mgs' ? 'logo-mark-white.png' : 'anzgac-logo-white.png');
  $('#logo').onerror = () => $('#logo').remove();
  if (!B.campReveal) { $('#campGo').remove(); $$('.camp').forEach(e => e.remove()); }

  // ---------- the church's look (Settings › The church): this window's colours, the name and logo at the top
  const LOGO0 = $('#logo') ? $('#logo').getAttribute('src') : '';
  const EVENT0 = $('#eventName').textContent;
  function churchLook() {
    const c = APP.church(), K = APP.col, r = document.documentElement;
    const main = c.main || c.def.main, hi = c.hi || c.def.hi, dark = c.dark || c.def.dark;
    let V;
    if (r.dataset.bsTheme === 'light') {
      const acc = K.fit(main, '#ffffff', 3.2, '#000000');
      V = { '--ih-accent': acc, '--ih-on': K.onText(acc), '--ih-gold': K.fit(hi, '#ffffff', 3, '#000000'),
            '--ih-bg': K.mix('#f8f9fb', main, .03), '--ih-side': K.mix('#f1f3f6', main, .05), '--ih-line': K.mix('#e1e5ea', main, .07) };
    } else {
      const bg = K.mix('#11161d', dark, .22), acc = K.fit(main, bg, 3.2, '#ffffff');
      V = { '--ih-accent': acc, '--ih-on': K.onText(acc), '--ih-gold': K.fit(hi, bg, 3, '#ffffff'),
            '--ih-bg': bg, '--ih-side': K.mix('#0d1117', dark, .18), '--ih-panel': K.mix('#161c24', dark, .2), '--ih-line': K.mix('#232b36', dark, .22) };
    }
    // Bootstrap's own blue (primary buttons, switches, links, focus) follows too
    const rgbS = K.rgb(V['--ih-accent']).join(', ');
    Object.assign(V, { '--bs-primary': V['--ih-accent'], '--bs-primary-rgb': rgbS, '--bs-link-color': V['--ih-accent'], '--bs-link-color-rgb': rgbS,
                       '--bs-link-hover-color': V['--ih-accent'], '--bs-link-hover-color-rgb': rgbS });
    ['--ih-panel'].forEach(k => { if (!(k in V)) r.style.removeProperty(k); });
    Object.entries(V).forEach(([k, v]) => r.style.setProperty(k, v));
    $('#eventName').textContent = c.name || c.line ? [c.name, c.line].filter(Boolean).join(' · ') : EVENT0;
    const img = $('#logo');
    if (img) {
      const own = c.logo && c.logo !== '-';
      img.classList.toggle('own', !!own);
      img.style.visibility = c.logo === '-' ? 'hidden' : '';
      const want = own ? APP.media(c.logo) : LOGO0;
      if (img.getAttribute('src') !== want) { img.onerror = own ? () => { img.onerror = null; img.src = LOGO0; } : null; img.src = want; }
    }
  }
  churchLook();
  APP.onState(churchLook);
  new MutationObserver(churchLook).observe(document.documentElement, { attributes: true, attributeFilter: ['data-bs-theme'] });


  // ---------- tabs
  const tab = name => { $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name)); $$('.tab').forEach(t => t.classList.toggle('on', t.id === 't-' + name)); store.set('tab', name); };
  $$('#tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
  // Settings: the links at the top scroll to their section
  // ---------- Settings › Side menu: show all the pages, or only the ones ticked (settings.menus = { mode, show: [tab names] })
  const MENU_KEEP = ['dash', 'settings'];
  // a page hidden in Settings › Side menu: its menu button, its Dashboard card, its Checks and its Settings parts go too
  const menuHidden = p => { const m = APP.state.settings.menus || {}; return m.mode === 'pick' && !MENU_KEEP.includes(p) && !(m.show || []).includes(p); };
  const MENU_SET = { 'set-sources': ['lyrics', 'bible'], 'set-songs': ['lyrics'], 'set-screen': ['lyrics', 'bible'], 'set-output': ['stream', 'rec'] };
  function menuApply(s) {
    const m = s.settings.menus || {}, pick = m.mode === 'pick', show = new Set(m.show || []);
    const hid = $$('#tabs button[data-tab]').map(b => b.dataset.tab).filter(t => pick && !MENU_KEEP.includes(t) && !show.has(t));
    let css = hid.map(t => `.dcard[data-page="${t}"]`).join(',');
    for (const [id, pages] of Object.entries(MENU_SET)) if (pages.every(p => hid.includes(p))) css += (css ? ',' : '') + `#${id},#setNav a[href="#${id}"]`;
    let st = $('#menuHideCss'); if (!st) { st = document.createElement('style'); st.id = 'menuHideCss'; document.head.appendChild(st); }
    const rule = css ? css + '{display:none!important}' : ''; if (st.textContent !== rule) st.textContent = rule;
    $$('#tabs button[data-tab]').forEach(b => { b.hidden = pick && !MENU_KEEP.includes(b.dataset.tab) && !show.has(b.dataset.tab); });
    const cg = $('#camGrp'); if (cg) cg.hidden = [...cg.querySelectorAll('button')].every(b => b.hidden);
    if ($('#menuAll')) { $('#menuAll').checked = !pick; $('#menuPick').checked = pick; }
    const box = $('#menuList'); if (!box) return;
    box.classList.toggle('off', !pick);
    const items = $$('#tabs button[data-tab]').filter(b => !MENU_KEEP.includes(b.dataset.tab));
    const key = items.map(b => b.dataset.tab + (show.has(b.dataset.tab) ? 1 : 0)).join() + pick;
    if (box.dataset.key === key) return; box.dataset.key = key;
    box.innerHTML = items.map(b => `<label class="form-check m-0"><input class="form-check-input" type="checkbox" value="${b.dataset.tab}"${show.has(b.dataset.tab) || !pick && !m.show ? ' checked' : ''}${pick ? '' : ' disabled'}><span class="form-check-label"><i class="${b.querySelector('i').className}"></i> ${b.querySelector('span').textContent}</span></label>`).join('');
  }
  APP.onState(menuApply);
  $$('input[name="menuMode"]').forEach(r => r.onchange = () => APP.change(s => {
    const m = s.settings.menus = s.settings.menus || {}; m.mode = $('#menuPick').checked ? 'pick' : 'all';
    if (m.mode === 'pick' && !m.show) m.show = $$('#tabs button[data-tab]').map(b => b.dataset.tab).filter(t => !MENU_KEEP.includes(t));
  }));
  $('#menuList').onchange = e => { const c = e.target.closest('input'); if (!c) return; APP.change(s => {
    const m = s.settings.menus = s.settings.menus || { mode: 'pick' }; const L = new Set(m.show || []); if (c.checked) L.add(c.value); else L.delete(c.value); m.show = [...L];
  }); };
  $('#setNav').onclick = e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); const t = $(a.getAttribute('href')); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); $$('#setNav a').forEach(x => x.classList.toggle('on', x === a)); };
  // Designs is in Settings now (it was a page of its own)
  if (store.get('tab') === 'design') { store.set('tab', 'settings'); setTimeout(() => { const d = $('#designs'); if (d) d.scrollIntoView(); }, 300); }
  tab(store.get('tab', 'dash'));
  if (!$('.tab.on')) tab('lyrics');

  // ---------- describe what is up
  // a camera item (Cameras page); a function declaration, so the status line can use it before the Cameras code has run
  function camDesc(m) {
    const C = APP.state.settings.cams || [], L = { pip: 'Picture in picture', side: 'Camera + slides / words', two: 'Two cameras', quad: 'Multiview' };
    return (L[m.layout] ? L[m.layout] + ': ' : '') + (m.cams || []).map(id => (C.find(c => c.id === id) || {}).name || 'Camera').join(' + ') + (m.with ? ' with ' + what(m.with) : '');
  }
  const what = m => !m ? '' : m.type === 'lyrics' ? 'Lyrics' + (APP.state.settings.lyrics !== 'ld' && APP.state.live ? ': ' + String(APP.state.live.song).split('/').pop() : '') + (m.layout === 'lt' ? ' (lower third)' : '')
    : m.type === 'bible' ? (m.follow ? 'Bible: follows BibleShow' : 'Bible: ' + (m.ref || '')) + (m.layout === 'lt' ? ' (lower third)' : '')
    : m.type === 'announce' ? 'Announcement: ' + ((m.fields || {}).headline || '')
    : m.type === 'screen' ? 'Graphic: ' + (m.label || m.name)
    : m.type === 'own' ? 'Design: ' + m.label
    : m.type === 'plug' ? 'Plug-in: ' + m.label : m.type === 'web' ? 'Web page: ' + m.label
    : m.type === 'slide' ? m.deck + ': slide ' + (m.index + 1) + ' of ' + m.count
    : m.type === 'cam' ? 'Camera: ' + camDesc(m) : m.type;

  // ---------- state to buttons
  let last = store.get('lastWords', 'lyrics');   // A: the last of Lyrics / Bible
  APP.onState(s => {
    $('#pvWhat').textContent = what(s.preview.main);
    const held1 = s.held && s.held['1'];   // Screen 1 kept on what it showed (a cue went to other screens only)
    $('#pgWhat').textContent = [what((held1 || s.program).main), held1 ? '· other screens: ' + (what(s.program.main) || 'nothing') : '', s.program.words === false ? '(words hidden)' : ''].filter(Boolean).join(' ');
    $('#words').classList.toggle('off', s.program.words === false);
    $('#words').firstChild.textContent = s.program.words === false ? 'Words off' : 'Words on';
    $('#stinger').checked = !!s.settings.stinger;
    $('#ownBg').checked = !!s.settings.ownBg;
    if ($('#setProgQ')) $('#setProgQ').value = ['2160', '1080', '720'].includes(s.settings.progQ) ? s.settings.progQ : '1080';
    if (document.activeElement !== $('#setLd')) $('#setLd').value = s.settings.ld || '';
    if (document.activeElement !== $('#setBs')) $('#setBs').value = s.settings.bs || '';
    $$('.tile').forEach(t => { t.classList.toggle('live', t.dataset.key === bgKey(s.program.bg)); t.classList.toggle('pvbg', !!s.preview.bg && t.dataset.key === bgKey(s.preview.bg)); });
  });

  // ---------- Preview / Take
  // tog: a click on what is already in Preview takes it out again
  const toPreview = (main, tog) => APP.change(s => { s.preview.main = tog && main && s.preview.main && JSON.stringify(s.preview.main) === JSON.stringify(main) ? null : main; });
  // Take: everything waiting in Preview goes out: the words / verse / slide, a new background, overlays
  // the transition (beside Take): settings.trans = { k: cut | fade | dip | slide | zoom | wipe | stinger, ms }
  const trK = s => ((s.settings.trans || {}).k) || 'fade';
  const take = (cut, keepMain) => APP.change(s => {
    if (!keepMain) { s.program.main = liveMain(s.preview.main); s.program.words = true; if (s.settings.pvEmpty !== false) s.preview.main = null; }   // Preview then holds only what is next
    if (s.preview.bg) { s.program.bg = s.preview.bg; s.preview.bg = null; vstart(s, s.program.bg); if (s.settings.stinger) s.fx = { kind: 'stinger', id: Date.now() }; }
    if (s.preview.music) { mstart(s, s.preview.music); s.preview.music = null; }
    s.preview.ov.forEach((o, i) => { if (o) { s.program.ov[i] = o; s.program.ovLast[i] = o; s.preview.ov[i] = null; } });
    if (s.preview.to && s.preview.to.length) s.__to = { to: s.preview.to, all: scrIds() };   // a rundown cue for some screens only
    s.preview.to = null; s.preview.dest = null;
    if (cut === true) s.tcut = Date.now();                          // Take with a cut, this once
    else if (trK(s) === 'stinger') s.fx = { kind: 'stinger', id: Date.now() };
  }, { take: true });
  const clearMain = () => APP.change(s => { s.program.main = null; if (trK(s) === 'stinger') s.fx = { kind: 'stinger', id: Date.now() }; });
  const TRANS = [['cut', 'Cut'], ['fade', 'Fade'], ['dip', 'Dip to black'], ['slide', 'Slide'], ['zoom', 'Zoom'], ['wipe', 'Wipe'], ['stinger', 'Stinger']];
  const trSet = (k, ms) => APP.change(s => { const t = Object.assign({ k: 'fade', ms: 600 }, s.settings.trans || {}); if (k) t.k = k; if (ms) t.ms = ms; s.settings.trans = t; });
  $('#transK').innerHTML = TRANS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  $('#transK').onchange = () => trSet($('#transK').value);
  $('#transMs').onchange = () => trSet(null, +$('#transMs').value);
  APP.onState(s => { const t = s.settings.trans || {}; $('#transK').value = t.k || 'fade'; $('#transMs').value = String(t.ms || 600); $('#transMs').disabled = ['cut', 'stinger'].includes(t.k); $('#transK').title = 'Transition for Take, Clear and Words' + (t.k === 'stinger' ? ': stinger ' + ((s.settings.st || {}).pick || 1) + ' (Logos › Stingers)' : ''); });
  const words = () => APP.change(s => { s.program.words = s.program.words === false; });
  $('#take').onclick = take;
  $('#clearMain').onclick = clearMain;
  $('#words').onclick = words;

  // ---------- lyrics: the app's own songs (lyrics.js, songs.rs) or LyricDisplay
  $('#lyLayout').value = store.get('lyLayout', 'fs');
  $('#lyLayout').onchange = () => store.set('lyLayout', $('#lyLayout').value);
  const lyMain = () => ({ type: 'lyrics', layout: $('#lyLayout').value });
  const lyrics = () => { last = 'lyrics'; store.set('lastWords', last); return toPreview(lyMain()); };
  $('#lySrc').onchange = () => APP.change(s => { s.settings.lyrics = $('#lySrc').value; });
  $('#lyTwo').onchange = () => APP.change(s => { s.settings.two = $('#lyTwo').checked; if (s.live) s.live = Object.assign(s.live, reparse(s.live, s.settings.two)); });
  let ldInfo = null;
  if (window.HYMN) HYMN.onUpdate(x => { ldInfo = x; $('#ldPill').classList.toggle('ok', !!x.connected); lyNow(APP.state); });
  function lyNow(s) {
    const own = s.settings.lyrics !== 'ld', x = ldInfo;
    if (own) {
      const L = s.live, it = L && L.index != null ? L.items[L.index] : null;
      $('#lyNow').innerHTML = !L ? 'No song open. Click one in Songs or the set list.'
        : '<b>' + esc(short(L.song)) + '</b>' + (L.credit ? ' · ' + esc(L.credit) : '') + '\n' + (it == null ? '(no line on the screen: click one)' : esc(LYR.show(it)));
      return;
    }
    $('#lyNow').innerHTML = !x || !x.connected ? 'Not connected to LyricDisplay (is it running on this computer?).'
      : !x.songKey ? 'Connected. No song loaded in LyricDisplay.'
      : '<b>' + esc([x.number, x.title].filter(Boolean).join(' · ')) + '</b>' + (x.credit ? ' · ' + esc(x.credit) : '') + '\n'
        + (x.section ? esc(x.section) + ': ' : '') + esc(x.text || x.translation || '(no line selected)') + (x.visible ? '' : '\n(LyricDisplay output is off: the words are hidden)');
  }

  // songs: the app's own folder (Documents/<app>/Songs) and the library folders used where they are (for example the
  // church's hymn folders and LyricDisplay's songs; songs.rs). A library song's id is "<folder>/<name>".
  let songs = [], libs = [], liveText = '';
  function short(id) { id = String(id || ''); return id.includes('/') ? id.slice(id.lastIndexOf('/') + 1) : id; }
  function libOf(id) { id = String(id || ''); return id.includes('/') ? id.slice(0, id.indexOf('/')) : ''; }
  const reparse = (L, two) => { const p = LYR.parse(liveText, { two }); return { items: p.items, credit: p.credit, notes: p.notes, index: L.index != null ? Math.min(L.index, p.items.length - 1) : null }; };
  async function loadSongs() {
    let r = {};
    try { r = await (await fetch('/__songs', { cache: 'no-store' })).json(); } catch (e) {}
    songs = r.songs || []; libs = r.libs || [];
    const cur = store.get('soLib', '');
    $('#soLib').innerHTML = '<option value="">All songs</option><option value=".">My songs</option>' + libs.map(l => `<option value="${esc(l.label)}">${esc(l.label)}${l.found ? '' : ' (not found)'}</option>`).join('');
    $('#soLib').value = [...$('#soLib').options].some(o => o.value === cur) ? cur : '';
    drawSongs(); drawLibs();
  }
  function songRow(name, extra, pre) {
    const d = document.createElement('div'); d.className = 'it'; d.title = name;
    d.innerHTML = `<span>${esc(pre || '')}${esc(short(name))}</span>` + (libOf(name) ? `<small class="lib">${esc(libOf(name))}</small>` : '') + extra;
    d.classList.toggle('on', !!(APP.state.live && APP.state.live.song === name));
    return d;
  }
  function drawSongs() {
    const f = $('#soFind').value.trim().toLowerCase(), box = $('#soList'), lib = $('#soLib').value;
    const inLib = songs.filter(n => !lib || (lib === '.' ? !libOf(n) : libOf(n) === lib));
    const hits = inLib.filter(n => { const s = short(n).toLowerCase(); return !f || s.includes(f) || s.replace(/^0+/, '').startsWith(f.replace(/^0+/, '')); });
    $('#soCount').textContent = songs.length ? '(' + inLib.length + ')' : '';
    box.innerHTML = songs.length ? (hits.length ? '' : '<div class="empty">No song matches.</div>') : '<div class="empty">No songs yet. Add your hymn folders in <b>Settings › Song library</b>, <b>Import a folder</b>, <b>New song</b>, or <b>Find online</b>.</div>';
    for (const n of hits.slice(0, 300)) {
      const d = songRow(n, '<button data-a="rd" title="Add to the rundown"><i class="bi bi-list-ol"></i></button><button title="Add to the set list">+</button>');
      d.onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.a === 'rd') return rdSong(n); if (b) { APP.change(s => { if (!s.setlist.includes(n)) s.setlist.push(n); }); return; } openSong(n); };
      box.appendChild(d);
    }
  }
  $('#soFind').oninput = drawSongs;
  $('#soLib').onchange = () => { store.set('soLib', $('#soLib').value); drawSongs(); };
  // Settings › Song library: the folders, add / take out (the files themselves are never touched)
  function drawLibs() {
    const box = $('#libList');
    box.innerHTML = libs.length ? '' : '<div class="empty">No library folders yet.</div>';
    for (const l of libs) {
      const n = songs.filter(s => libOf(s) === l.label).length;
      const d = document.createElement('div'); d.className = 'it';
      d.innerHTML = `<i class="bi bi-folder2${l.found ? '' : '-x'}"></i><span title="${esc(l.path)}"><b>${esc(l.label)}</b> <small>${esc(l.path)}</small></span><small>${l.found ? n + ' songs' : 'not found on this computer'}</small><button title="Take this folder out of the library (its files stay)"><i class="bi bi-x-lg"></i></button>`;
      d.querySelector('button').onclick = async () => { if (await ask('Take this folder out of the library?', l.path + '\nIts song files stay where they are.', 'Take out')) { await APP.post('/__libs/remove?path=' + encodeURIComponent(l.path)); loadSongs(); } };
      box.appendChild(d);
    }
  }
  $('#libAdd').onclick = async () => { const r = await APP.post('/__libs/add'); if (!r.cancel) { await loadSongs(); toast('Library folder added'); } };
  $('#soFind').onkeydown = e => { if (e.key === 'Enter') { const first = $('#soList .it'); if (first) first.click(); } };
  async function openSong(name) {
    let t = '';
    try { const r = await fetch('/__song?name=' + encodeURIComponent(name), { cache: 'no-store' }); if (!r.ok) throw 0; t = await r.text(); } catch (e) { $('#lyNow').textContent = 'Could not open ' + name + '.'; return; }
    liveText = t;
    const p = LYR.parse(t, { two: APP.state.settings.two !== false });
    await APP.change(s => { s.live = { song: name, items: p.items, credit: p.credit, notes: p.notes, index: null, on: true }; });
  }
  // the open song's lines: click = on the screen now
  function drawLines(s) {
    const L = s.live, box = $('#lyLines');
    $('#liveName').textContent = L ? short(L.song) : 'No song';
    $('#liveEdit').style.display = L ? '' : 'none';
    if (!L) return;
    if (box.dataset.song !== L.song + '|' + L.items.length + '|' + JSON.stringify(L.items).length) {
      box.dataset.song = L.song + '|' + L.items.length + '|' + JSON.stringify(L.items).length;
      box.innerHTML = '';
      L.items.forEach((it, i) => {
        const d = document.createElement('div');
        d.className = 'ln' + (LYR.isTag(it) ? ' tag' : ''); d.dataset.i = i;
        if (it && typeof it === 'object') d.innerHTML = esc(it.mainLine) + '<div class="tr">' + esc(it.translation) + '</div>';
        else d.textContent = LYR.isTag(it) ? it.slice(1, -1) : it;
        d.onclick = () => goLine(i);
        box.appendChild(d);
      });
    }
    $$('#lyLines .ln').forEach(d => d.classList.toggle('live', +d.dataset.i === L.index));
    const cur = $('#lyLines .ln.live'); if (cur) { const box = $('#lyLines'), r = cur.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) box.scrollTo({ top: box.scrollTop + (r.top - b.top) - (b.height - r.height) / 2, behavior: 'smooth' }); }
  }
  // a line on the screen: lyrics go up on the hall screen if something else is there
  const goLine = i => APP.change(s => {
    if (!s.live) return;
    s.live.index = i;
    // lyrics not out yet: they wait in Preview (Out / Enter sends them); once out, a line changes on the hall screen
    if (!s.program.main || s.program.main.type !== 'lyrics') s.preview.main = lyMain();
    else s.program.words = true;
    last = 'lyrics'; store.set('lastWords', last);
  });
  // ↓ ↑: the next / previous line with words (section names are skipped)
  const lineStep = n => {
    const L = APP.state.live; if (!L || !L.items.length) return false;
    let i = L.index == null ? (n > 0 ? -1 : L.items.length) : L.index;
    do { i += n; } while (i >= 0 && i < L.items.length && LYR.isTag(L.items[i]));
    if (i < 0 || i >= L.items.length) return true;
    goLine(i); return true;
  };
  // the set list
  function drawSetlist(s) {
    const box = $('#slList'); box.innerHTML = s.setlist.length ? '' : '<div class="empty">Add songs with + in Songs.</div>';
    s.setlist.forEach((n, i) => {
      const d = songRow(n, '<button data-a="rd" title="Add to the rundown"><i class="bi bi-list-ol"></i></button><button data-a="up" title="Up">↑</button><button data-a="down" title="Down">↓</button><button data-a="x" title="Take out">×</button>', (i + 1) + '. ');
      d.classList.toggle('on', !!(s.live && s.live.song === n));
      d.onclick = e => {
        const a = (e.target.closest('button') || {}).dataset?.a;
        if (a === 'rd') return rdSong(n);
        if (!a) return openSong(n);
        APP.change(t => { const L = t.setlist, j = a === 'up' ? i - 1 : i + 1; if (a === 'x') L.splice(i, 1); else if (j >= 0 && j < L.length) [L[i], L[j]] = [L[j], L[i]]; });
      };
      box.appendChild(d);
    });
  }
  $('#slClear').onclick = async () => { if (await ask('Clear the set list?', 'The songs stay in your library.', 'Clear')) APP.change(s => { s.setlist = []; }); };
  // new / edit / delete a song
  let editing = '';
  // a library song keeps its folder ("SDAH English/"): only its own name is shown and changed
  let editPre = '';
  const edit = (name, text) => { editing = name; editPre = name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : ''; $('#edName').value = short(name); $('#edText').value = text; $('#edMsg').textContent = editPre ? 'In the library folder ' + libOf(name) + ': saved back to its own file.' : ''; $('#edDel').style.display = name ? '' : 'none'; $('#lyEdit').style.display = ''; $('#lyApp').style.display = 'none'; $('#edText').focus(); };
  const closeEdit = () => { $('#lyEdit').style.display = 'none'; $('#lyApp').style.display = ''; };
  $('#soNew').onclick = () => edit('', '[Verse 1]\n\n\n[Chorus]\n');
  $('#liveEdit').onclick = async () => { const n = APP.state.live && APP.state.live.song; if (!n) return; const r = await fetch('/__song?name=' + encodeURIComponent(n), { cache: 'no-store' }); edit(n, r.ok ? await r.text() : ''); };
  $('#edCancel').onclick = closeEdit;
  $('#edSave').onclick = async () => {
    const name = editPre + $('#edName').value.trim(), text = $('#edText').value;
    if (!name) { $('#edMsg').textContent = 'Give the song a name (for example 214 - We Have This Hope).'; return; }
    const r = await APP.post('/__song', { name, old: editing, text });
    if (r.error) { $('#edMsg').textContent = r.error; return; }
    closeEdit(); await loadSongs();
    // the song on the screen was edited: show the new words (same line)
    if (APP.state.live && (APP.state.live.song === editing || APP.state.live.song === r.name)) { liveText = text; APP.change(s => { s.live.song = r.name; Object.assign(s.live, reparse(s.live, s.settings.two !== false)); s.setlist = s.setlist.map(n => n === editing ? r.name : n); }); }
  };
  $('#edDel').onclick = async () => { if (!editing || !(await ask('Delete this song?', '"' + editing + '" is taken out of your library.', 'Delete'))) return; await APP.post('/__song/delete?name=' + encodeURIComponent(editing)); closeEdit(); APP.change(s => { s.setlist = s.setlist.filter(n => n !== editing); }); loadSongs(); };
  $('#soImport').onclick = async () => { $('#lyNow').textContent = 'Choose the folder with your songs...'; const r = await APP.post('/__songs/import'); $('#lyNow').textContent = r.cancel ? '' : r.error ? r.error : 'Imported ' + r.added + ' songs' + (r.kept ? ' (' + r.kept + ' you already had were kept)' : '') + '.'; loadSongs(); };
  $('#soOpen').onclick = () => APP.post('/__songs/open');
  // online search: LRCLIB and lyrics.ovh; a found song opens in the editor, and is saved only with Save
  async function online() {
    const q = $('#olQ').value.trim(); if (!q) return;
    const box = $('#olList'); box.innerHTML = '<div class="empty">Searching...</div>';
    let r; try { r = await (await fetch('/__lyrics/search?q=' + encodeURIComponent(q), { cache: 'no-store' })).json(); } catch (e) { r = { results: [], errors: ['the app did not answer'] }; }
    box.innerHTML = r.results.length ? '' : '<div class="empty">Nothing found' + (r.errors && r.errors.length ? ' (' + esc(r.errors.join(', ')) + ': is this computer on the internet?)' : '') + '.</div>';
    for (const it of r.results) {
      const d = songRow(it.title + ' - ' + it.artist, '<small>' + esc(it.src) + '</small>'
        + '<button data-a="save" title="Save to My songs (edit it later)"><i class="bi bi-download"></i></button>'
        + '<button data-a="set" title="Save to My songs and add to the set list"><i class="bi bi-plus-lg"></i></button>');
      // the words of a result (lyrics.ovh gives them only when asked), cleaned, with the artist as the credit
      const wordsOf = async () => {
        let words = it.lyrics;
        if (!words) { const g = await (await fetch('/__lyrics/get?artist=' + encodeURIComponent(it.artist) + '&title=' + encodeURIComponent(it.title))).json(); if (g.error) { d.querySelector('small').textContent = g.error; return null; } words = g.lyrics; }
        return '[ar:' + it.artist + ']\n\n' + words.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim() + '\n';
      };
      d.onclick = async e => {
        const a = (e.target.closest('button') || {}).dataset?.a;
        const text = await wordsOf(); if (text == null) return;
        if (!a) { edit('', text); $('#edName').value = it.title; $('#edMsg').textContent = 'From ' + it.src + '. Check the words, add [Verse] / [Chorus] if you like, then Save.'; return; }
        // straight into My songs (a name already there gets " (2)"), and to the set list with +
        const base = String(it.title || 'Song').replace(/[\/\\:*?"<>|]/g, '').trim() || 'Song';
        let name = base, n = 2; while (songs.includes(name)) name = base + ' (' + n++ + ')';
        const s = await APP.post('/__song', { name, old: '', text });
        if (s.error) { toast(s.error, 'error'); return; }
        await loadSongs();
        if (a === 'set') APP.change(t => { if (!t.setlist.includes(s.name)) t.setlist.push(s.name); });
        toast((a === 'set' ? 'Saved and added to the set list: ' : 'Saved to My songs: ') + s.name);
      };
      box.appendChild(d);
    }
  }
  $('#olGo').onclick = online;
  $('#olClear').onclick = () => { $('#olQ').value = ''; $('#olList').innerHTML = ''; $('#olQ').focus(); };
  // Google: the browser opens on a Google search for "<title> lyrics"; Paste lyrics then saves what was copied
  $('#olGoogle').onclick = async () => {
    const q = $('#olQ').value.trim(); if (!q) { $('#olQ').focus(); toast('Type the song title first', 'info'); return; }
    const r = await APP.post('/__lyrics/google?q=' + encodeURIComponent(q));
    if (r.error) toast(r.error, 'error'); else toast('Google is open in your web browser: copy the words, then Paste lyrics', 'info');
  };
  $('#olPaste').onclick = async () => {
    const r = await Swal.fire({
      title: 'Paste lyrics',
      html: `<input id="pzName" class="form-control mb-2" placeholder="Song title (for example 214 - We Have This Hope)" value="${esc($('#olQ').value.trim())}">
        <input id="pzArt" class="form-control mb-2" placeholder="Artist / author (optional)">
        <textarea id="pzText" class="form-control" rows="10" placeholder="Paste the words here. A blank line starts a new slide."></textarea>`,
      showDenyButton: true, showCancelButton: true, confirmButtonText: 'Save', denyButtonText: 'Save + set list', width: 640,
      didOpen: () => { (navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText() : Promise.reject()).then(t => { if (t && !$('#pzText').value) $('#pzText').value = t; }).catch(() => {}); $('#pzText').focus(); },
      preConfirm: () => pzRead(), preDeny: () => pzRead(),
    });
    if (!r.value) return;
    const v = r.value, base = v.name.replace(/[\/\\:*?"<>|]/g, '').trim();
    let name = base, n = 2; while (songs.includes(name)) name = base + ' (' + n++ + ')';
    const s = await APP.post('/__song', { name, old: '', text: (v.artist ? '[ar:' + v.artist + ']\n\n' : '') + v.text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim() + '\n' });
    if (s.error) { toast(s.error, 'error'); return; }
    await loadSongs();
    if (r.isDenied) APP.change(t => { if (!t.setlist.includes(s.name)) t.setlist.push(s.name); });
    toast((r.isDenied ? 'Saved and added to the set list: ' : 'Saved to My songs: ') + s.name);
  };
  function pzRead() {
    const name = $('#pzName').value.trim(), text = $('#pzText').value.trim();
    if (!name) { Swal.showValidationMessage('Give the song a title'); return false; }
    if (!text) { Swal.showValidationMessage('Paste the words'); return false; }
    return { name, artist: $('#pzArt').value.trim(), text };
  }
  $('#olQ').onkeydown = e => { if (e.key === 'Enter') online(); };
  APP.onState(s => {
    $('#lySrc').value = s.settings.lyrics === 'ld' ? 'ld' : 'app';
    $('#lyTwo').checked = s.settings.two !== false;
    const own = s.settings.lyrics !== 'ld';
    $('#lyApp').style.display = own && $('#lyEdit').style.display === 'none' ? '' : 'none';
    $('#lyTwoL').style.display = own ? '' : 'none';
    drawLines(s); drawSetlist(s); lyNow(s);
    $$('#soList .it').forEach(d => d.classList.toggle('on', !!(s.live && s.live.song === d.title)));
  });
  // the song on the screen when the app starts: its text again (for Two lines and Edit)
  if (APP.state.live && APP.state.live.song) fetch('/__song?name=' + encodeURIComponent(APP.state.live.song)).then(r => r.ok ? r.text() : '').then(t => { liveText = t; });
  loadSongs();

  // ---------- Bible: the built-in KJV (bible.js) or BibleShow
  $('#biLayout').value = store.get('biLayout', 'fs');
  $('#biLayout').onchange = () => store.set('biLayout', $('#biLayout').value);
  $('#biSrc').onchange = () => APP.change(s => { s.settings.bible = $('#biSrc').value; });
  const bibleFollow = () => { last = 'bible'; store.set('lastWords', last); return toPreview({ type: 'bible', layout: $('#biLayout').value, follow: true }); };
  // B: BibleShow mode puts "follow" in Preview; built-in mode goes to the search box
  const bible = () => { if (APP.state.settings.bible === 'bs') return bibleFollow(); tab('bible'); $('#kjQ').focus(); $('#kjQ').select(); };
  $('#biTyped').onclick = () => toPreview({ type: 'bible', layout: $('#biLayout').value, ref: $('#biRef').value.trim(), text: $('#biText').value.trim(), version: $('#biVer').value.trim() });
  const verseMain = v => ({ type: 'bible', layout: $('#biLayout').value, ref: v.ref, text: v.text, version: 'KJV', at: { book: v.book, c: v.c, v: v.v } });
  // the search: results while you type (a reference at once, words after a short pause); the newest typing wins
  let kjSeq = 0, kjT = null;
  const hl = (text, words) => {
    let h = esc(text);
    (words || []).forEach(w => { const c = w.replace(/[^a-z0-9']/gi, ''); if (c) h = h.replace(new RegExp('\\b(' + c + ')\\b', 'gi'), '<mark>$1</mark>'); });
    return h;
  };
  async function kjFind(opts) {
    const q = $('#kjQ').value, seq = ++kjSeq, box = $('#kjList');
    if (!q.trim()) { box.innerHTML = '<div class="empty">Type a reference or some words, or press <b>Browse</b>. Click a verse for Preview, then Out (or <kbd>Enter</kbd>). <kbd>↓</kbd> <kbd>↑</kbd> next / previous verse.</div>'; $('#kjInfo') && ($('#kjInfo').textContent = ''); return; }
    let r; try { r = await BIBLE.find(q); } catch (e) { box.innerHTML = '<div class="empty">The Bible could not be read.</div>'; return; }
    if (seq !== kjSeq) return;                                   // newer typing came in meanwhile
    box.innerHTML = r.verses.length ? `<div class="kjtitle">${esc(r.title)}</div>` : '<div class="empty">Nothing found. Try "John 3:16", "jn 3 16", "Ps 23" or a few words.</div>';
    const frag = document.createDocumentFragment();
    r.verses.forEach((v, i) => {
      const d = document.createElement('div'); d.className = 'it' + (r.picked && i < r.picked ? ' picked' : ''); d.dataset.ref = v.ref;
      d.innerHTML = `<span><b>${esc(v.ref)}</b>${hl(v.text, r.words)}</span><button data-a="rd" title="Add to the rundown"><i class="bi bi-list-ol"></i></button><button title="Add to the set list">+</button>`;
      d.onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.a === 'rd') return rdBible(blOf(v)); if (b) return blAdd(blOf(v)); last = 'bible'; store.set('lastWords', last); kjRecent(r.picked ? r.title : v.ref); toPreview(verseMain(v)); };
      frag.appendChild(d);
    });
    box.appendChild(frag); box.scrollTop = 0;
    // a reference: its first verse straight into Preview (Enter / Take then shows it)
    if (r.picked && r.verses[0] && (opts || {}).preview !== false) { await toPreview(verseMain(r.verses[0])); kjRecent(r.title); }
    markVerses(APP.state);
  }
  // the row under the box: the books a name could be, then the chapters, then the verses; recent searches when empty
  const kjRecent = ref => { if (!ref) return; const L = store.get('bibleRecent', []).filter(x => x !== ref); L.unshift(ref); store.set('bibleRecent', L.slice(0, 10)); };
  const chip = (q, t, cls) => `<button class="btn btn-sm ${cls || 'btn-outline-secondary'}" data-q="${esc(q)}">${esc(t)}</button>`;
  async function kjSuggest() {
    const q = $('#kjQ').value, box = $('#kjSug');
    if (!q.trim()) { const R = store.get('bibleRecent', []); box.innerHTML = R.length ? '<span class="kjlab">Recent</span>' + R.map(x => chip(x, x)).join('') : ''; return; }
    const m = q.match(/^\s*((?:[123]\s*)?[a-z][a-z .]*?)\s*(?:(\d+)\s*(?:[:. ]\s*(\d*))?)?\s*$/i);
    if (!m) { box.innerHTML = ''; return; }
    const s = await BIBLE.suggest(m[1]); if ($('#kjQ').value !== q) return;
    const b = s.exact || (s.list.length === 1 ? s.list[0] : null);
    if (!m[2]) {                                                   // only a name: the books, or the chapters of the one it names
      if (b && (s.exact || s.list.length === 1)) box.innerHTML = `<span class="kjlab">${esc(b.n)}</span>` + b.ch.map((_, i) => chip(b.n + ' ' + (i + 1), String(i + 1), 'btn-outline-secondary kjn')).join('');
      else box.innerHTML = s.list.length ? '<span class="kjlab">Books</span>' + s.list.map(x => chip(x.n + ' ', x.n)).join('') : '';
    } else if (b && !m[3]) {                                       // a book and a chapter: its verses
      const c = Math.min(+m[2], b.ch.length), n = b.ch[c - 1] || 0;
      box.innerHTML = `<span class="kjlab">${esc(b.n)} ${c}</span>` + Array.from({ length: n }, (_, i) => chip(b.n + ' ' + c + ':' + (i + 1), String(i + 1), 'btn-outline-secondary kjn')).join('');
    } else box.innerHTML = '';
  }
  $('#kjSug').onclick = e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    $('#kjQ').value = b.dataset.q; $('#kjQ').focus();
    kjSuggest(); if (/\d/.test(b.dataset.q)) kjFind();
  };
  $('#kjQ').oninput = () => {
    kjSuggest();
    clearTimeout(kjT);
    const q = $('#kjQ').value.trim();
    if (/\d/.test(q)) kjT = setTimeout(() => kjFind(), 120);                         // a reference: almost at once
    else if (q.length >= 3) kjT = setTimeout(() => kjFind({ preview: false }), 350); // words: when typing pauses
    else if (!q) kjFind();
  };
  $('#kjQ').onfocus = () => { if (!$('#kjQ').value.trim()) kjSuggest(); };
  $('#kjX').onclick = () => { $('#kjQ').value = ''; kjFind(); kjSuggest(); $('#kjQ').focus(); };

  // Browse: the 66 books (Old / New Testament), then the chapters, then the verses
  let kjB = null;
  async function kjPick(step, b, c) {
    const box = $('#kjPick'), B = await BIBLE.books();
    if (step === 'books') {
      const grid = L => L.map(x => `<button class="btn btn-sm btn-outline-secondary" data-b="${x.id}" title="${esc(x.n)}">${esc(x.short)}</button>`).join('');
      box.innerHTML = `<div class="kjhead"><b>Old Testament</b></div><div class="kjgrid books">${grid(B.slice(0, 39))}</div><div class="kjhead mt-2"><b>New Testament</b></div><div class="kjgrid books">${grid(B.slice(39))}</div>`;
    } else if (step === 'ch') {
      kjB = B.find(x => x.id === b);
      box.innerHTML = `<div class="kjhead"><button class="btn btn-sm btn-link p-0" data-back="books"><i class="bi bi-chevron-left"></i> Books</button> <b>${esc(kjB.n)}</b> <span class="text-body-secondary">chapter</span></div>`
        + `<div class="kjgrid nums">${kjB.ch.map((_, i) => `<button class="btn btn-sm btn-outline-secondary" data-c="${i + 1}">${i + 1}</button>`).join('')}</div>`;
    } else {
      box.innerHTML = `<div class="kjhead"><button class="btn btn-sm btn-link p-0" data-back="books"><i class="bi bi-chevron-left"></i> Books</button> <button class="btn btn-sm btn-link p-0" data-back="ch">${esc(kjB.n)}</button> <b>${c}</b> <span class="text-body-secondary">verse</span>`
        + ` <button class="btn btn-sm btn-outline-primary ms-2" data-whole="${c}">The whole chapter</button></div>`
        + `<div class="kjgrid nums">${Array.from({ length: kjB.ch[c - 1] }, (_, i) => `<button class="btn btn-sm btn-outline-secondary" data-v="${i + 1}">${i + 1}</button>`).join('')}</div>`;
      box.dataset.c = c;
    }
  }
  $('#kjPick').onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.back) return kjPick(t.dataset.back, kjB && kjB.id);
    if (t.dataset.b) return kjPick('ch', t.dataset.b);
    if (t.dataset.c) return kjPick('v', kjB.id, +t.dataset.c);
    const c = +$('#kjPick').dataset.c;
    if (t.dataset.whole) { $('#kjQ').value = kjB.n + ' ' + c; kjFind(); }
    else if (t.dataset.v) { $('#kjQ').value = kjB.n + ' ' + c + ':' + t.dataset.v; kjFind(); }
    $('#kjPick').style.display = 'none'; $('#kjBrowse').classList.remove('active'); kjSuggest();
  };
  $('#kjBrowse').onclick = () => {
    const p = $('#kjPick'), open = p.style.display === 'none';
    p.style.display = open ? '' : 'none'; $('#kjBrowse').classList.toggle('active', open);
    if (open) kjPick('books');
  };
  // ready before the first search: the Bible, then its word index, while nothing else is going on
  BIBLE.load().then(() => setTimeout(() => BIBLE.find('zzqx'), 1500)).catch(() => {});
  // the Bible set list: this service's scriptures, prepared beforehand (click = Preview, double-click = on the hall screen now)
  const blMain = it => ({ type: 'bible', layout: $('#biLayout').value, ref: it.ref, text: it.text, version: it.version || 'KJV', at: it.at });
  const blAdd = it => APP.change(s => { s.bibleList = s.bibleList || []; if (!s.bibleList.some(x => x.ref === it.ref)) s.bibleList.push(it); });
  const blOf = v => ({ ref: v.ref, text: v.text, version: 'KJV', at: { book: v.book, c: v.c, v: v.v } });
  // Add to the set list: what is typed, a verse or a passage (Rom 8:28-30 = one item, with the verse numbers)
  $('#kjAdd').onclick = async () => {
    const r = await BIBLE.find($('#kjQ').value);
    if (!r.picked) { $('#biNow').textContent = 'Type a verse or a passage to add, for example John 3:16 or Rom 8:28-30 (or press + on a verse below).'; return; }
    const vs = r.verses.slice(0, r.picked), last = vs[vs.length - 1];
    blAdd(vs.length === 1 ? blOf(vs[0]) : { ref: r.title, text: vs.map(v => v.v + ' ' + v.text).join(' '), version: 'KJV', at: { book: last.book, c: last.c, v: last.v } });
  };
  $('#blClear').onclick = async () => { if (await ask('Clear the Bible set list?', '', 'Clear')) APP.change(s => { s.bibleList = []; }); };
  let blDrawn = '';
  function drawBibleList(s) {
    const L = s.bibleList || [], key = JSON.stringify(L.map(x => x.ref));
    if (key !== blDrawn) {
      blDrawn = key;
      const box = $('#blList'); box.innerHTML = L.length ? '' : '<div class="empty">Add the service\'s scriptures before it starts: type them above and press <b>Add to the set list</b>, or <b>+</b> on a verse.</div>';
      L.forEach((it, i) => {
        const d = document.createElement('div'); d.className = 'it'; d.dataset.ref = it.ref; d.title = it.text;
        d.innerHTML = `<span><b>${esc(it.ref)}</b>${esc(it.text.length > 70 ? it.text.slice(0, 70) + '...' : it.text)}</span><button data-a="rd" title="Add to the rundown"><i class="bi bi-list-ol"></i></button><button data-a="up" title="Up">↑</button><button data-a="down" title="Down">↓</button><button data-a="x" title="Take out">×</button>`;
        d.onclick = e => {
          const a = (e.target.closest('button') || {}).dataset?.a;
          if (a === 'rd') return rdBible(it);
          if (!a) { last = 'bible'; store.set('lastWords', last); return toPreview(blMain(it), true); }
          APP.change(t => { const B = t.bibleList, j = a === 'up' ? i - 1 : i + 1; if (a === 'x') B.splice(i, 1); else if (j >= 0 && j < B.length) [B[i], B[j]] = [B[j], B[i]]; });
        };
        box.appendChild(d);
      });
    }
  }
  function markVerses(s) {
    const pg = s.program.main && s.program.main.type === 'bible' && s.program.main.ref, pv = s.preview.main && s.preview.main.type === 'bible' && s.preview.main.ref;
    $$('#kjList .it, #blList .it').forEach(d => { d.classList.toggle('on', d.dataset.ref === pg); d.style.outline = d.dataset.ref === pv && pv !== pg ? '1px solid var(--accent)' : ''; });
  }
  $('#kjGo').onclick = kjFind;
  $('#kjQ').onkeydown = async e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(kjT); const ref = /\d/.test($('#kjQ').value); await kjFind(); if (!ref) { const f = $('#kjList .it'); if (f) f.click(); } } if (e.key === 'Escape') $('#kjQ').blur(); e.stopPropagation(); };
  // ↓ ↑ on a built-in verse: the next / previous verse (on the hall screen if one is up there, else in Preview)
  const verseStep = n => {
    const s = Object.assign({}, APP.state, { program: APP.now() }), where = s.program.main && s.program.main.type === 'bible' && s.program.main.at ? 'program' : s.preview.main && s.preview.main.type === 'bible' && s.preview.main.at ? 'preview' : null;
    if (!where) return false;
    const at = s[where].main.at;
    BIBLE.step({ book: at.book, c: at.c, v: at.v }, n).then(v => { if (v) APP.change(t => { t[where].main = verseMain(v); if (where === 'program') t.preview.main = verseMain(v); }); });
    return true;
  };
  const bsLook = async () => {
    if (APP.state.settings.bible !== 'bs') { $('#bsPill').classList.remove('ok'); return; }
    const v = await APP.bibleNow(APP.state.settings.bs);
    $('#bsPill').classList.toggle('ok', !!v);
    $('#biNow').innerHTML = v ? '<b>' + esc(v.ref) + '</b> ' + esc(v.version) + '\n' + esc(v.text) : 'No verse from BibleShow (is its Data output on?).';
  };
  setInterval(bsLook, 2000); bsLook();
  APP.onState(s => {
    const own = s.settings.bible !== 'bs';
    $('#biSrc').value = own ? 'app' : 'bs';
    $('#biApp').style.display = own ? '' : 'none';
    if (own) { const m = s.program.main && s.program.main.type === 'bible' ? s.program.main : null; $('#biNow').innerHTML = m ? 'On the hall screen: <b>' + esc(m.ref) + '</b> ' + esc(m.version || '') : 'No verse on the hall screen.'; }
    drawBibleList(s); markVerses(s);
  });

  // ---------- announcement
  const anIds = { kicker: '#anKicker', headline: '#anHead', body: '#anBody', date: '#anDate', place: '#anPlace' };
  const anSaved = store.get('announce', {});
  for (const [k, id] of Object.entries(anIds)) { $(id).value = anSaved[k] || ''; $(id).oninput = () => { anSaved[k] = $(id).value; store.set('announce', anSaved); }; }

  // ---------- lower thirds: the form (kind + words; a photo for a speaker / guest), the saved list (state.ltList), the rundown
  const LTF = {
    speaker: [['name', 'Name'], ['title', 'Role / title']],
    photo: [['name', 'Name'], ['title', 'Role / title'], ['topic', 'Topic (- = none)'], ['label', 'Small label above (- = none)']],
    program: [['label', 'Label (e.g. Now)'], ['program', 'Program item'], ['sub', 'Second line']],
    upnext: [['label', 'Label (e.g. Up Next)'], ['title', 'What is next'], ['detail', 'Who / details'], ['time', 'Time (- = none)']],
    custom: [['label', 'Label (- = none)'], ['line1', 'First line'], ['line2', 'Second line']],
  };
  const LTKN = { speaker: 'Speaker', photo: 'Speaker / guest', program: 'Program', upnext: 'Up Next', custom: 'Custom' };
  const ltVals = store.get('lt', {});
  let ltEdit = null;                                   // the saved one being edited (its id)
  // photos: Hall Media › Photos (and Logos); allMedia is filled further down, so this waits for it
  const photos = () => { try { return allMedia.filter(i => (i.folder === 'Photos' || i.folder === 'Logos') && i.kind === 'image'); } catch (e) { return []; } };
  const photoOpts = cur => '<option value="">No photo (the outline)</option>' + photos().map(i => `<option value="${esc(i.name)}">${esc(i.file || i.name)}</option>`).join('')
    + (cur && !photos().some(i => i.name === cur) ? `<option value="${esc(cur)}">${esc(cur.split('/').pop())}</option>` : '');
  const addPhoto = async () => { const r = await APP.post('/__media/add?to=Photos'); if (r && r.added && r.added.length) { await loadBgs(); toast('Photo added'); return r.added[0]; } return null; };
  const fieldRow = (f, l, v, attr) => f === 'time'
    ? `<label>${esc(l)}<span class="input-group input-group-sm"><input class="form-control form-control-sm" ${attr}="${f}" value="${esc(v || '')}"><button class="btn btn-outline-secondary" data-when="" data-mode="time" title="Pick a time"><i class="bi bi-clock"></i></button></span></label>`
    : `<label>${esc(l)}<input class="form-control form-control-sm" ${attr}="${f}" value="${esc(v || '')}"></label>`;
  const ltForm = () => {
    const k = $('#ltKind').value, v = ltVals[k] = ltVals[k] || {};
    $('#ltFields').innerHTML = LTF[k].map(([f, l]) => fieldRow(f, l, v[f], 'data-f')).join('');
    $$('#ltFields input').forEach(i => i.oninput = () => { v[i.dataset.f] = i.value; store.set('lt', ltVals); });
    ltPhotoDraw();
    store.set('ltKind', k);
  };
  function ltPhotoDraw() {
    const box = $('#ltPhoto'), k = $('#ltKind').value;
    box.style.display = k === 'photo' ? '' : 'none'; if (k !== 'photo') return;
    const v = ltVals.photo = ltVals.photo || {};
    box.innerHTML = `<img class="ltph" alt=""><label class="flex-grow-1">Photo <select class="form-select form-select-sm" id="ltPh">${photoOpts(v.photo)}</select></label>
      <button class="btn btn-sm btn-primary" id="ltPhAdd"><i class="bi bi-folder2-open"></i> Choose a photo&hellip;</button>`;
    $('#ltPh').value = v.photo || '';
    const img = box.querySelector('.ltph'), show = () => { img.style.visibility = v.photo ? '' : 'hidden'; if (v.photo) img.src = APP.media(v.photo); };
    img.onerror = () => { img.style.visibility = 'hidden'; }; show();
    $('#ltPh').onchange = e => { v.photo = e.target.value; store.set('lt', ltVals); show(); };
    $('#ltPhAdd').onclick = async e => { e.preventDefault(); const n = await addPhoto(); if (n) { v.photo = n; store.set('lt', ltVals); ltPhotoDraw(); } };
  }
  document.addEventListener('bgs', () => { if ($('#ltKind').value === 'photo') ltPhotoDraw(); });
  $('#ltKind').value = store.get('ltKind', 'speaker'); $('#ltKind').onchange = ltForm; ltForm();
  // the overlay item; an empty field is hidden ('-'), never the graphic's sample text
  const ltMake = (kind, v) => {
    v = v || {}; const f = Object.fromEntries(LTF[kind].map(([k]) => [k, (v[k] || '').trim() || '-']));
    if (kind === 'photo' && v.photo) f.photo = APP.media(v.photo);
    return { kind: 'lt', lt: { kind, fields: f } };
  };
  const ltItem = kind => ltMake(kind, ltVals[kind]);
  // a saved one: { id, kind, fields, photo }
  const ltObj = x => ltMake(x.kind, Object.assign({}, x.fields, { photo: x.photo }));
  const ltLabel = x => (LTF[x.kind] || []).map(([k]) => (x.fields || {})[k]).filter(v => v && v.trim() && v.trim() !== '-').slice(0, 2).join(' · ') || LTKN[x.kind];
  function ltFromForm() {
    const k = $('#ltKind').value, v = ltVals[k] || {};
    const x = { kind: k, fields: Object.fromEntries(LTF[k].map(([f]) => [f, (v[f] || '').trim()])) };
    if (k === 'photo' && v.photo) x.photo = v.photo;
    return x;
  }
  const ltEmpty = x => !Object.values(x.fields).some(Boolean);
  function ltLoad(x) { $('#ltKind').value = x.kind; ltVals[x.kind] = Object.assign({}, x.fields, x.photo ? { photo: x.photo } : {}); store.set('lt', ltVals); ltForm(); }
  function ltEditSet(id) {
    ltEdit = id;
    $('#ltUpd').style.display = id ? '' : 'none'; $('#ltNew').style.display = id ? '' : 'none'; $('#ltSave').style.display = id ? 'none' : '';
    const x = id && (APP.state.ltList || []).find(y => y.id === id);
    $('#ltUpd span').textContent = x ? '"' + ltLabel(x) + '"' : '';
    ltDrawn = ''; drawLtList(APP.state);
  }
  $('#ltSave').onclick = () => {
    const x = ltFromForm(); if (ltEmpty(x)) return toast('Type the words first', 'info');
    x.id = Date.now(); APP.change(s => { s.ltList.push(x); }); toast('Saved: ' + ltLabel(x));
  };
  // Update: the saved one changes, and so does the graphic if it is up (Preview or the hall screen), like Update in the livestream app
  $('#ltUpd').onclick = () => {
    if (!ltEdit) return;
    const x = Object.assign(ltFromForm(), { id: ltEdit });
    APP.change(s => { const i = s.ltList.findIndex(y => y.id === ltEdit); if (i < 0) return; const old = ltObj(s.ltList[i]); s.ltList[i] = x; ovSwap(s, old, ltObj(x)); }, { raw: true });
    toast('Updated: ' + ltLabel(x)); ltEditSet(null);
  };
  $('#ltNew').onclick = () => ltEditSet(null);
  $('#ltRd').onclick = () => {
    const x = ltFromForm(); if (ltEmpty(x)) return toast('Type the words first', 'info');
    rdPush([ltCue(x, 0)]); toast('Added to the rundown: ' + ltLabel(x));
  };
  let ltDrawn = '';
  function drawLtList(s) {
    const L = s.ltList || [], key = JSON.stringify(L) + '|' + ltEdit + '|' + JSON.stringify(s.program.ov) + JSON.stringify(s.preview.ov);
    if (key === ltDrawn) return; ltDrawn = key;
    const box = $('#ltList');
    box.innerHTML = L.length ? '' : '<div class="empty">Nothing saved yet. Type a lower third above, then <b>Save to the list</b>: speakers and guests (with their photo), program items, Up Next...</div>';
    L.forEach(x => {
      const it = ltObj(x), j = JSON.stringify(it);
      const on = s.program.ov.some(o => o && JSON.stringify(o) === j), pv = s.preview.ov.some(o => o && JSON.stringify(o) === j);
      const d = document.createElement('div'); d.className = 'it ltit' + (x.id === ltEdit ? ' on' : '');
      d.innerHTML = (x.photo ? `<img class="ltth" src="${esc(APP.media(x.photo))}" alt="">` : `<i class="bi bi-${x.kind === 'photo' ? 'person-square' : x.kind === 'upnext' ? 'skip-forward' : x.kind === 'program' ? 'list-ul' : 'person-badge'} ltic"></i>`)
        + `<span><b>${esc(ltLabel(x))}</b> <small class="text-body-secondary">${esc(LTKN[x.kind] || '')}${on ? ' · <b class="text-danger">on the hall screen</b>' : pv ? ' · in Preview' : ''}</small></span>`
        + `<button class="btn btn-sm btn-outline-primary" data-a="pv" title="To Preview">P</button><button class="btn btn-sm btn-danger" data-a="out" title="Out now"><i class="bi bi-play-fill"></i></button>`
        + `<button class="btn btn-sm btn-outline-secondary" data-a="hide" title="Take it off"${on ? '' : ' disabled'}>H</button>`
        + `<button class="btn btn-sm btn-outline-secondary" data-a="ed" title="Edit"><i class="bi bi-pencil"></i></button>`
        + `<button class="btn btn-sm btn-outline-secondary" data-a="rd" title="Add to the rundown"><i class="bi bi-list-ol"></i></button>`
        + `<button class="btn btn-sm btn-outline-secondary" data-a="x" title="Delete"><i class="bi bi-trash"></i></button>`;
      const img = d.querySelector('.ltth'); if (img) img.onerror = () => { img.style.visibility = 'hidden'; };
      d.onclick = async e => {
        const b = e.target.closest('button'), a = b ? b.dataset.a : 'pv';
        if (a === 'pv') { ltLoad(x); return ovPut(ltObj(x), ovCh('lt') - 1, false, true); }
        if (a === 'out') return ovPut(ltObj(x), ovCh('lt') - 1, true);
        if (a === 'hide') return APP.change(t => { t.program.ov.forEach((o, i) => { if (o && JSON.stringify(o) === j) t.program.ov[i] = null; }); });
        if (a === 'ed') { ltLoad(x); return ltEditSet(x.id); }
        if (a === 'rd') { rdPush([ltCue(x, 0)]); return toast('Added to the rundown: ' + ltLabel(x)); }
        if (a === 'x' && await ask('Delete "' + ltLabel(x) + '"?', 'It is taken out of the list (the rundown keeps its own copy).', 'Delete')) {
          if (ltEdit === x.id) ltEditSet(null);
          APP.change(t => { t.ltList = t.ltList.filter(y => y.id !== x.id); });
        }
      };
      box.appendChild(d);
    });
  }
  APP.onState(drawLtList);

  // ---------- ticker
  const tk = store.get('ticker', { label: '', items: '', speed: 'normal' });
  $('#tkLabel').value = tk.label; $('#tkItems').value = tk.items; $('#tkSpeed').value = tk.speed;
  ['#tkLabel', '#tkItems', '#tkSpeed'].forEach(id => $(id).oninput = $(id).onchange = () => { tk.label = $('#tkLabel').value; tk.items = $('#tkItems').value; tk.speed = $('#tkSpeed').value; store.set('ticker', tk); });
  const tkItem = () => tk.items.trim() ? { kind: 'ticker', label: tk.label.trim() || '-', items: tk.items.trim(), speed: tk.speed } : null;

  // ---------- overlays 1-4 (like vMix): each section puts its graphic on an overlay; the number button puts it in / out
  const OVNAME = { lt: 'Lower third', ticker: 'Ticker', bug: 'Logo bug', spin: 'Spinning logo' };
  const OVDEF = { lt: 1, ticker: 2, bug: 3, spin: 4 };
  const ovCh = sec => store.get('ov.' + sec, OVDEF[sec]);            // which overlay a section uses (1-4)
  const ovDesc = o => !o ? '' : o.kind === 'lt' && ['plug', 'web'].includes(o.lt.kind) ? o.lt.name : o.kind === 'lt' ? (({ speaker: 'Speaker', photo: 'Speaker', program: 'Program', upnext: 'Up Next', custom: 'Custom' })[o.lt.kind] || '') + ': ' + Object.values(o.lt.fields).filter(v => v && v !== '-').slice(0, 2).join(' · ')
    : o.kind === 'ticker' ? o.items.split('\n')[0] : o.kind === 'bug' ? (o.src ? decodeURIComponent(o.src.split('/').pop()) : 'church logo') : '';
  const ovItem = sec => sec === 'lt' ? ltItem($('#ltKind').value) : sec === 'ticker' ? tkItem() : sec === 'bug' ? Object.assign({ kind: 'bug' }, clone(APP.state.settings.bug)) : { kind: 'spin' };
  const ovNeed = sec => { tab(sec); toast('Type the ticker lines first', 'info'); };
  const ovPreview = (sec, tog) => { const it = ovItem(sec); if (!it) return ovNeed(sec); return APP.change(s => { const i = ovCh(sec) - 1; s.preview.ov[i] = tog && s.preview.ov[i] && JSON.stringify(s.preview.ov[i]) === JSON.stringify(it) ? null : it; }); };
  const ovOut = sec => { const it = ovItem(sec); if (!it) return ovNeed(sec); return APP.change(s => { const i = ovCh(sec) - 1; s.program.ov[i] = it; s.program.ovLast[i] = it; s.preview.ov[i] = null; }); };
  const ovHide = sec => APP.change(s => { s.program.ov.forEach((o, i) => { if (o && o.kind === sec) s.program.ov[i] = null; }); s.preview.ov.forEach((o, i) => { if (o && o.kind === sec) s.preview.ov[i] = null; }); });
  // the number button: out if it is on; else what waits in Preview on it, else what it showed last
  const ovToggle = i => APP.change(s => {
    if (s.program.ov[i]) { s.program.ov[i] = null; return; }
    const it = s.preview.ov[i] || s.program.ovLast[i]; if (!it) return;
    s.program.ov[i] = it; s.program.ovLast[i] = it; s.preview.ov[i] = null;
  });
  for (let i = 0; i < 8; i++) {
    const d = document.createElement('div'); d.className = 'ov'; d.dataset.i = i;
    d.innerHTML = `<button class="num" title="Overlay ${i + 1} in / out (F${i + 1})">${i + 1}</button><div class="txt"><b>Overlay ${i + 1}</b><small></small></div><span class="pv"></span><button class="x" title="Take it out of Preview" style="display:none"><i class="bi bi-x-lg"></i></button>`;
    d.querySelector('.num').onclick = () => ovToggle(i);
    d.querySelector('.x').onclick = () => APP.change(s => { s.preview.ov[i] = null; });
    $('#ovs').appendChild(d);
  }
  APP.onState(s => $$('#ovs .ov').forEach(d => {
    const i = +d.dataset.i, on = s.program.ov[i], pv = s.preview.ov[i], o = on || pv || s.program.ovLast[i];
    d.classList.toggle('on', !!on);
    d.querySelector('b').textContent = o ? OVNAME[o.kind] : 'Overlay ' + (i + 1);
    d.querySelector('small').textContent = !o ? 'empty' : (ovDesc(o) || '') + (on ? '' : pv ? '' : ' (off)');
    d.querySelector('.pv').textContent = pv ? 'Preview' : '';
    d.querySelector('.x').style.display = pv ? '' : 'none';
  }));
  const upNext = () => { $('#ltKind').value = 'upnext'; ltForm(); return ovPreview('lt'); };
  const ticker = () => ovPreview('ticker');

  // ---------- backgrounds: Hall Media, moving backgrounds, stills (the first nine get the keys F1-F9: Settings › Shortcuts)
  $('#vidSound').checked = store.get('vidSound', false); $('#vidSound').onchange = () => store.set('vidSound', $('#vidSound').checked);
  $('#vidOnce').checked = store.get('vidOnce', false); $('#vidOnce').onchange = () => store.set('vidOnce', $('#vidOnce').checked);
  $('#stinger').onchange = () => APP.change(s => { s.settings.stinger = $('#stinger').checked; });
  let bgs = [], allMedia = [], churchBgs = [];

  // Settings › The church (name, logo, colours; the look itself: churchLook near the top)
  (function churchBox() {
    const box = $('#churchBox'); if (!box) return;
    const C = () => APP.church();
    const put = fn => APP.change(s => { s.settings.church = s.settings.church || {}; fn(s.settings.church); });
    const colRow = (k, lbl, help) => `<label>${lbl}<div class="clr"><input type="color" class="form-control form-control-color" data-c="${k}">
      <input class="form-control form-control-sm mono" data-t="${k}" maxlength="7"><button class="btn btn-sm btn-outline-secondary" data-r="${k}" title="Back to the church's own colour">Reset</button></div>
      <span class="hint d-block mt-1 mb-0">${help}</span></label>`;
    box.innerHTML = `<div class="grid2">
        <label>Church name <input class="form-control form-control-sm" data-k="name" placeholder="e.g. Grace SDA Church"></label>
        <label>Second line <input class="form-control form-control-sm" data-k="line" placeholder="e.g. Seventh-day Adventist Church, Sydney"></label>
      </div>
      <label class="d-block mt-2">Logo</label>
      <div class="chlogo"><img class="chlg" alt=""><select class="form-select form-select-sm" id="chLogo"></select>
        <button class="btn btn-sm btn-primary" id="chLogoAdd"><i class="bi bi-folder2-open"></i> Choose a file&hellip;</button></div>
      <p class="hint mt-1">Choose the picture file: it is copied into Hall Media › Logos. A PNG with a see-through background looks best; white or light logos suit the dark graphics.</p>
      <div class="chcols mt-2">
        ${colRow('main', 'Main colour', 'Buttons and highlights here; the main colour of the graphics and the stingers.')}
        ${colRow('hi', 'Highlight colour', 'Small accents: labels, lines, numbers (often gold).')}
        ${colRow('dark', 'Dark colour', 'The dark panels behind the words in the graphics, and a hint of it here.')}
      </div>
      <div class="toolbar mt-2"><button class="btn btn-sm btn-outline-secondary" id="chReset">Back to the church's own look</button></div>`;
    const logos = () => allMedia.filter(i => i.folder === 'Logos' && i.kind === 'image');
    function draw() {
      const c = C(), raw = APP.state.settings.church || {};
      box.querySelectorAll('[data-k]').forEach(i => { if (document.activeElement !== i) i.value = raw[i.dataset.k] || ''; });
      ['main', 'hi', 'dark'].forEach(k => {
        box.querySelector(`[data-c="${k}"]`).value = c[k] || c.def[k];
        const t = box.querySelector(`[data-t="${k}"]`); if (document.activeElement !== t) { t.value = c[k] || ''; t.placeholder = c.def[k] + ' (own)'; }
      });
      const sel = $('#chLogo'), L = logos();
      sel.innerHTML = '<option value="">The church\'s own logo</option><option value="-">No logo</option>' +
        L.map(i => `<option value="${esc(i.name)}">${esc(i.file || i.name)}</option>`).join('') +
        (c.logo && c.logo !== '-' && !L.some(i => i.name === c.logo) ? `<option value="${esc(c.logo)}">${esc(c.logo.split('/').pop())}</option>` : '');
      sel.value = c.logo || '';
      const pv = box.querySelector('.chlg'), u = c.logo === '-' ? '' : c.logo ? APP.media(c.logo) : LOGO0;
      pv.style.display = u ? '' : 'none'; pv.onerror = () => { pv.style.display = 'none'; }; if (u && pv.getAttribute('src') !== u) pv.src = u;
    }
    box.querySelectorAll('[data-k]').forEach(i => i.onchange = () => put(c => { const v = i.value.trim(); if (v) c[i.dataset.k] = v; else delete c[i.dataset.k]; }));
    box.querySelectorAll('[data-c]').forEach(i => i.onchange = () => put(c => { c[i.dataset.c] = i.value.toLowerCase(); }));
    box.querySelectorAll('[data-t]').forEach(i => i.onchange = () => {
      const v = i.value.trim(), k = i.dataset.t;
      if (!v) put(c => { delete c[k]; });
      else if (/^#?[0-9a-f]{6}$/i.test(v)) put(c => { c[k] = '#' + v.replace('#', '').toLowerCase(); });
      else { toast('A colour is 6 hex digits, like #12924a'); draw(); }
    });
    box.querySelectorAll('[data-r]').forEach(b => b.onclick = e => { e.preventDefault(); put(c => { delete c[b.dataset.r]; }); });
    $('#chLogo').onchange = e => put(c => { if (e.target.value) c.logo = e.target.value; else delete c.logo; });
    $('#chLogoAdd').onclick = async e => {
      e.preventDefault();
      const r = await APP.post('/__media/add?to=Logos');
      if (r && r.added && r.added.length) { await loadBgs(); put(c => { c.logo = r.added[0]; }); toast('Logo: ' + r.added[0].split('/').pop()); }
    };
    $('#chReset').onclick = e => { e.preventDefault(); APP.change(s => { s.settings.church = {}; }); };
    draw();
    APP.onState(draw);
    document.addEventListener('bgs', draw);
  })();
  // a background waits in Preview (it shows behind Preview's words) until Out / Take; Black (0) goes out at once
  const bgPreview = b => APP.change(s => { if (b.kind === 'video') { b.sound = !IA(b.src).mute; b.loop = !$('#vidOnce').checked; } s.preview.bg = s.preview.bg && bgKey(s.preview.bg) === bgKey(b) ? null : b; });
  const setBg = (b, wipe) => APP.change(s => {
    if (b.kind === 'video') { b.sound = !IA(b.src).mute; b.loop = !$('#vidOnce').checked; }
    s.program.bg = b;
    vstart(s, b);
    if (wipe !== false && s.settings.stinger) s.fx = { kind: 'stinger', id: Date.now() };
  });
  async function loadBgs() {
    const list = async dir => { try { const r = await fetch('/__list?dir=' + dir); return r.ok ? (await r.json()).items || [] : []; } catch (e) { return []; } };
    let media = [];
    try { allMedia = (await (await fetch('/__media', { cache: 'no-store' })).json()).items || []; } catch (e) { allMedia = []; }
    media = allMedia.filter(i => i.kind !== 'audio' && !['Logos', 'Stingers', 'Recordings'].includes(i.folder));
    const overlays = await list('overlays'), stills = (await list('backgrounds')).filter(n => /^BG - .*\.(png|jpg|jpeg|webp)$/i.test(n));
    churchBgs = stills.map(f => f.replace(/^BG - |\.\w+$/g, ''));
    const motions = overlays.filter(n => /^MOTION - .*\.html$/i.test(n)).map(n => n.replace(/\.html$/i, ''));
    const thumbOf = name => { const s = stills.find(f => f.replace(/^BG - |\.\w+$/g, '') === name.replace(/^MOTION - /, '')); return s ? 'gfx/backgrounds/' + encodeURIComponent(s) : ''; };
    const M = media.map(i => ({ b: { kind: i.kind, src: APP.media(i.name), name: i.name }, label: i.file || i.name, thumb: i.kind === 'image' ? APP.media(i.name) : '', video: i.kind === 'video' ? APP.media(i.name) : '' }));
    const O = motions.map(n => ({ b: { kind: 'motion', name: n }, label: n.replace(/^MOTION - /, ''), thumb: thumbOf(n) }));
    const S = stills.map(f => ({ b: { kind: 'image', src: 'gfx/backgrounds/' + encodeURIComponent(f), name: f }, label: f.replace(/^BG - |\.\w+$/g, ''), thumb: 'gfx/backgrounds/' + encodeURIComponent(f) }));
    bgs = [...M, ...O, ...S];
    let n = 0;
    const draw = (el, items, empty) => {
      el.innerHTML = items.length ? '' : `<div class="empty">${empty}</div>`;
      for (const it of items) {
        const t = document.createElement('div'); n++;
        t.className = 'tile'; t.dataset.key = bgKey(it.b);
        if (it.thumb) t.style.backgroundImage = `url("${it.thumb}")`;
        t.innerHTML = (it.video ? `<video src="${it.video}#t=1" muted preload="metadata"></video>` : '') + (n <= 9 ? `<em>${n}</em>` : '') + `<span>${esc(it.label)}</span>`;
        const own = it.b.src && it.b.src.startsWith('/__file/');
        if (own) { const x = document.createElement('button'); x.className = 'tdel'; x.title = 'Delete this file (it goes to Hall Media › Deleted)'; x.innerHTML = '<i class="bi bi-trash"></i>'; t.appendChild(x); }
        if (own && it.b.kind === 'video') { const m = document.createElement('button'); const a = IA(it.b.src); m.className = 'tmute' + (a.mute ? ' muted' : ''); m.title = 'Sound on / off for this video'; m.innerHTML = `<i class="bi bi-volume-${a.mute ? 'mute' : 'up'}-fill"></i>`; t.appendChild(m); }
        t.title = it.label; t.onclick = e => { if (e.target.closest('.tdel')) return mediaDel(it.b.src, it.label); if (e.target.closest('.tmute')) return iaSet(it.b.src, a => { a.mute = !a.mute; }).then(() => { const a = IA(it.b.src), m = t.querySelector('.tmute'); m.classList.toggle('muted', a.mute); m.innerHTML = `<i class="bi bi-volume-${a.mute ? 'mute' : 'up'}-fill"></i>`; }); bgPreview(it.b); };
        el.appendChild(t);
      }
    };
    // Media: one section per kind (the Hall Media folder: Photos, Backgrounds, Videos; anything else: Other)
    const own = f => M.filter(x => f(allMedia.find(i => APP.media(i.name) === x.b.src) || {}));
    const SECS = [
      ['photos', 'Photos', 'camera', own(i => i.folder === 'Photos' && i.kind === 'image'), 'Photos', 'Put pictures in Hall Media › Photos, or Add photos.'],
      ['bgs', 'Backgrounds', 'image', own(i => i.folder === 'Backgrounds' && i.kind === 'image').concat(S), 'Backgrounds', 'None.'],
      ['moving', 'Moving backgrounds', 'stars', O.concat(own(i => i.folder === 'Backgrounds' && i.kind === 'video')), 'Backgrounds', 'None.'],
      ['videos', 'Videos', 'film', own(i => i.folder === 'Videos' && i.kind === 'video'), 'Videos', 'Put videos in Hall Media › Videos, or Add videos.'],
    ];
    const used = new Set(SECS.flatMap(x => x[3]));
    const other = M.filter(x => !used.has(x));
    if (other.length) SECS.push(['other', 'Other', 'folder', other, '', '']);
    bgs = SECS.flatMap(x => x[3]);
    const pick = SECS.some(x => x[0] === store.get('mdSec', 'all')) ? store.get('mdSec', 'all') : 'all';
    $('#mdBar').innerHTML = [['all', 'All', 'grid', bgs]].concat(SECS).map(([k, l, ic, L]) => `<button class="btn btn-sm ${pick === k ? 'btn-primary' : 'btn-outline-secondary'}" data-md="${k}"><i class="bi bi-${ic}"></i> ${l} <span class="badge">${L.length}</span></button>`).join('');
    $('#mdSecs').innerHTML = SECS.map(([k, l, ic, L, dir]) => `<section class="mdsec" data-md="${k}" ${pick !== 'all' && pick !== k ? 'hidden' : ''}><h6><i class="bi bi-${ic}"></i> ${l} <span class="text-body-secondary small">${L.length}</span>${dir ? `<button class="btn btn-sm btn-link ms-auto" data-mdadd="${dir}"><i class="bi bi-plus-lg"></i> Add ${l.toLowerCase()}</button>` : ''}</h6><div class="tiles"></div></section>`).join('');
    SECS.forEach(([k, l, ic, L, dir, empty]) => draw($(`#mdSecs .mdsec[data-md="${k}"] .tiles`), L, empty));
    $$('.tile').forEach(t => t.classList.toggle('live', t.dataset.key === bgKey(APP.state.program.bg)));
    document.dispatchEvent(new Event('bgs'));
  }
  $('#mdBar').onclick = e => { const b = e.target.closest('[data-md]'); if (b) { store.set('mdSec', b.dataset.md); loadBgs(); } };
  $('#mdSecs').onclick = async e => {
    const b = e.target.closest('[data-mdadd]'); if (!b) return;
    const r = await APP.post('/__media/add?to=' + b.dataset.mdadd);
    if (r && r.added && r.added.length) { toast(r.added.length === 1 ? 'Added ' + r.added[0].split('/').pop() : 'Added ' + r.added.length + ' files'); await loadBgs(); }
  };
  $('#refreshMedia').onclick = loadBgs;
  $('#openMedia').onclick = () => APP.post('/__media/open');
  $('#black').onclick = () => setBg({ kind: 'black' });
  loadBgs();
  // first start: the church's first background instead of black
  if (APP.rev === 0 && !store.get('started', false)) { store.set('started', true); setTimeout(() => { const s = bgs.find(x => x.b.kind === 'image' && !x.b.src.startsWith('/__file')); if (s) setBg(s.b, false); }, 800); }

  // ---------- animations
  const fx = kind => APP.change(s => { s.fx = { kind, id: Date.now() }; });
  $('#logoGo').onclick = () => fx('logo');
  if ($('#campGo')) $('#campGo').onclick = () => fx('camp');
  $('#wipeGo').onclick = () => fx('stinger');

  // ---------- settings
  $('#setLd').onchange = () => { APP.change(s => { s.settings.ld = $('#setLd').value.trim() || '127.0.0.1:4000'; }); window.HYMN_LD = $('#setLd').value.trim(); };
  $('#setBs').onchange = () => APP.change(s => { s.settings.bs = $('#setBs').value.trim(); });

  // ---------- Share: the read-only words feed for the livestream app (vMix / OBS) on another computer (share.rs)
  function drawShare(r) {
    const on = !!(r && r.on);
    $('#shareBtn').classList.toggle('on', on); $('#shareBtn').textContent = on ? 'Sharing' : 'Share';
    $('#shareOn').textContent = on ? 'Stop sharing' : 'Share'; $('#shareOn').classList.toggle('go', !on);
    $('#shareState').textContent = !r ? 'The app did not answer.' : on ? 'On: the livestream app can read the lyrics, Bible and slides from this computer.' : 'Off.';
    const box = $('#shareBox'); box.style.display = on ? '' : 'none';
    if (!on) return;
    const ip = (r.addresses || [])[0];
    if (!ip) { box.innerHTML = 'This computer is not on a network. Connect it to the same network (Wi-Fi or cable) as the vMix computer.'; return; }
    const words = ip + ':' + r.port, ld = ip + ':' + (r.ld || 4000);
    const copy = t => `<button class="small" data-copy="${APP.esc(t)}">Copy</button>`;
    box.innerHTML =
      `<b>vMix</b>: in the livestream app, Setup &gt; Graphics type (GT), type in <b>Words laptop</b>: <code>${words}</code>${copy(words)}<br>` +
      `then press <b>Test both</b>. Lyrics and Bible then follow this computer.<br>` +
      `<b>Presentations</b> (vMix and OBS): in the livestream app, open <b>Presentations</b> and type <code>${words}</code> in <b>From the hall</b>. The slide on the hall screen shows there, and Next / a clicker here changes both.<br>` +
      `<b>OBS</b> (lyrics): in the hymn graphics' address add <code>?ld=${ld}</code>${copy('?ld=' + ld)}<br>` +
      `<span class="hint">Older livestream app (1.0.15): put <code>${ip}</code> in "LyricDisplay computer" (lyrics only). This computer: ${APP.esc(r.name || '')} ${APP.esc(ip)}</span>`;
    box.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1500); }); });
  }
  const shareGet = async () => { try { drawShare(await (await fetch('/__share', { cache: 'no-store' })).json()); } catch (e) { drawShare(null); } };
  $('#shareOn').onclick = async () => { const on = $('#shareBtn').classList.contains('on'); drawShare(await APP.post('/__share?on=' + (on ? 0 : 1))); };
  $('#shareBtn').onclick = () => { tab('settings'); $('#share').scrollIntoView({ behavior: 'smooth' }); if (!$('#shareBtn').classList.contains('on')) $('#shareOn').click(); };
  shareGet();
  $('#ownBg').onchange = () => APP.change(s => { s.settings.ownBg = $('#ownBg').checked; });
  $('#setProgQ').onchange = () => { const v = $('#setProgQ').value; APP.change(s => { s.settings.progQ = v; }); if (typeof feedBusy === 'function' && feedBusy()) toast('The new Program size is used from the next time you go live or record', 'info'); };

  // ---------- the hall screen (which display, full screen, shown)
  let out = { visible: true, output: {} };
  async function displays() {
    try {
      const r = await fetch('/__displays', { cache: 'no-store' });
      if (!r.ok) throw 0;
      out = await r.json();
      const sel = $('#display'), cur = out.output.display || '';
      sel.innerHTML = '<option value="">Automatic (the second display)</option>' + out.displays.map((d, i) =>
        `<option value="${esc(d.name)}">${esc(d.name || 'Display ' + (i + 1))} · ${d.w}×${d.h}${d.main ? ' (main)' : ''}</option>`).join('');
      sel.value = out.displays.some(d => d.name === cur) ? cur : '';
      $('#full').checked = out.output.full !== undefined ? !!out.output.full : out.displays.length > 1;
      $('#showOut').textContent = out.visible ? 'Hide output' : 'Show output';
      document.dispatchEvent(new Event('displays'));
    } catch (e) {
      $('#display').innerHTML = '<option>(in the app only)</option>'; $('#display').disabled = true;
    }
  }
  const setOut = async o => { await APP.post('/__output', o); setTimeout(displays, 400); };
  $('#display').onchange = () => setOut({ display: $('#display').value, show: true });
  $('#full').onchange = () => setOut({ full: $('#full').checked, show: true });
  $('#showOut').onclick = () => setOut({ show: !out.visible });
  displays(); setInterval(displays, 5000);

  // ---------- Screens: the displays on this computer. Screen 1 = the main Output (its display: top right); any other
  // display can be switched on as another hall screen (output.json screens, server.rs place_extras: one window each)
  function scrOut() { return (out && out.output) || {}; }
  function scrMainDisplay() {
    const D = out.displays || [], want = scrOut().display;
    const d = D.find(x => want && x.name === want) || D.find(x => !x.main) || D[0];
    return d ? d.name : '';
  }
  // every hall screen: [{ id, label }] (1 = the main one); the extra ones only while switched on
  function scrAll() {
    const o = scrOut();
    return [{ id: '1', label: o.label || 'Main screen' }, ...(o.screens || []).filter(x => x.on).map(x => ({ id: String(x.id), label: x.label || 'Screen ' + x.id }))];
  }
  function scrIds() { return scrAll().map(x => x.id); }
  function scrName(id) { const x = scrAll().find(y => y.id === String(id)); return x ? x.label : 'Screen ' + id; }
  let scrKey = '';
  function drawScreenList() {
    const D = out.displays || [], o = scrOut(), list = o.screens || [], main = scrMainDisplay();
    const key = JSON.stringify([D, o.screens, o.label, main]);
    if (key === scrKey) return; scrKey = key;
    const box = $('#scrList');
    if (!D.length) { box.innerHTML = '<div class="empty">No displays found (this works in the app, not in a web browser).</div>'; return; }
    box.innerHTML = '';
    D.forEach((d, i) => {
      const isMain = d.name === main, sc = list.find(x => x.display === d.name), on = isMain || !!(sc && sc.on);
      const card = document.createElement('div'); card.className = 'scr-card' + (on ? ' on' : '');
      card.innerHTML = `<i class="bi bi-display"></i><div class="scr-info"><b>${esc(d.name || 'Display ' + (i + 1))}</b><small>${d.w} × ${d.h}${d.main ? ' · this computer\'s main display' : ''}</small></div>`
        + (isMain ? `<span class="badge text-bg-primary">Screen 1 · main hall screen</span>`
          : `<div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" ${on ? 'checked' : ''} data-on title="Use this display as a hall screen"></div>`)
        + `<input class="form-control form-control-sm" data-name placeholder="${isMain ? 'Main screen' : 'Name, e.g. Side TV'}" value="${esc(isMain ? (o.label || '') : (sc && sc.label) || '')}" ${on ? '' : 'disabled'}>`;
      const save = async (fn) => {
        const L = clone(scrOut().screens || []);
        let x = L.find(y => y.display === d.name);
        if (!x) { x = { id: String(Math.max(1, ...L.map(y => +y.id || 1)) + 1), display: d.name, label: '', on: false }; L.push(x); }
        fn(x);
        await setOut({ screens: L });
      };
      const sw = card.querySelector('[data-on]');
      if (sw) sw.onchange = () => save(x => { x.on = sw.checked; if (sw.checked && !x.label) x.label = 'Screen ' + x.id; });
      card.querySelector('[data-name]').onchange = e => isMain ? setOut({ label: e.target.value.trim() }) : save(x => { x.label = e.target.value.trim(); });
      box.appendChild(card);
    });
  }
  document.addEventListener('displays', () => { drawScreenList(); try { rdDrawn = ''; drawRundown(APP.state); } catch (e) {} });   // the rundown may not be ready yet
  // ---------- Add a screen: a cable, wireless HDMI (Miracast), Apple TV (AirPlay), or a network screen (any device with a
  // web browser on the same network: smart TV, tablet, phone, computer; from there also Chromecast / AirPlay).
  // Network screens are output.json screens with net: true; netscreen.rs serves the hall screen page to them, read only.
  let netInfo = null;
  const netGet = async () => { try { netInfo = await (await fetch('/__netscreen', { cache: 'no-store' })).json(); } catch (e) { netInfo = null; } };
  const netUrl = x => netInfo && netInfo.addresses && netInfo.addresses[0] ? `http://${netInfo.addresses[0]}:${netInfo.port}/output.html?screen=${encodeURIComponent(x.id)}` : '';
  const netSave = async fn => { const L = clone(scrOut().screens || []); fn(L); await setOut({ screens: L }); };
  let netKey = '';
  async function drawNetScreens() {
    const L = (scrOut().screens || []).filter(x => x.net), box = $('#netList');
    if (L.length && !netInfo) await netGet();
    const key = JSON.stringify([L, netInfo]); if (key === netKey) return; netKey = key;
    $('#netWrap').style.display = L.length ? '' : 'none';
    box.innerHTML = '';
    for (const x of L) {
      const url = netUrl(x), card = document.createElement('div'); card.className = 'scr-card' + (x.on ? ' on' : '');
      card.innerHTML = `<i class="bi bi-${esc(x.icon || 'wifi')}"></i><div class="scr-info"><b>${esc(x.label || 'Screen ' + x.id)}</b><small>${url ? `<a href="${esc(url)}" target="_blank" class="netlink">${esc(url)}</a>` : 'No network found: connect this computer to the same network (Wi-Fi or cable) as the screen.'}</small></div>`
        + `<button class="btn btn-sm btn-outline-secondary" data-copy title="Copy the address" ${url ? '' : 'disabled'}><i class="bi bi-clipboard"></i></button>`
        + `<div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" ${x.on ? 'checked' : ''} data-on title="On: the screen can show the service"></div>`
        + `<input class="form-control form-control-sm" data-name value="${esc(x.label || '')}" placeholder="Name, e.g. Lobby TV">`
        + `<button class="btn btn-sm btn-link text-danger p-0" data-x title="Remove this screen"><i class="bi bi-trash"></i></button>`;
      card.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Address copied'); } catch (e) { toast(url, 'info'); } };
      card.querySelector('[data-on]').onchange = e => netSave(S => { const y = S.find(z => z.id === x.id); if (y) y.on = e.target.checked; });
      card.querySelector('[data-name]').onchange = e => netSave(S => { const y = S.find(z => z.id === x.id); if (y) y.label = e.target.value.trim(); });
      card.querySelector('[data-x]').onclick = async () => { if (await ask('Remove "' + (x.label || 'Screen ' + x.id) + '"?', 'Its address stops working. You can add it again any time.', 'Remove')) netSave(S => { const i = S.findIndex(z => z.id === x.id); if (i >= 0) S.splice(i, 1); }); };
      box.appendChild(card);
    }
  }
  document.addEventListener('displays', () => { drawNetScreens(); });

  const ADDSCR = [
    ['cable', 'plug', 'HDMI cable', 'A TV or projector on a cable from this computer'],
    ['wireless', 'broadcast', 'Wireless HDMI / Miracast', 'A wireless HDMI kit, a smart TV that "casts", a Miracast dongle'],
    ['apple', 'apple', 'Apple TV (AirPlay)', 'An Apple TV or a TV with AirPlay'],
    ['net', 'wifi', 'Smart TV, tablet, phone, Chromecast', 'Anything with a web browser on the same network'],
  ];
  const isMac = /Mac/i.test(navigator.platform || navigator.userAgent);
  async function addScreen() {
    let pick = '';
    const r = await Swal.fire({
      title: 'Add a screen', showConfirmButton: false, preConfirm: () => pick, showCancelButton: true, cancelButtonText: 'Close', width: 640,
      html: '<div class="addscr">' + ADDSCR.map(([k, ic, t, d]) => `<button class="btn btn-outline-secondary" data-k="${k}"><i class="bi bi-${ic}"></i><b>${esc(t)}</b><small>${esc(d)}</small></button>`).join('') + '</div>',
      didOpen: p => p.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { pick = b.dataset.k; Swal.clickConfirm(); }),
    });
    if (!r.isConfirmed) return;
    const k = r.value, steps = (title, html, btn) => Swal.fire({ title, html: `<div class="addsteps">${html}</div>`, showCancelButton: !!btn, confirmButtonText: btn || 'OK', cancelButtonText: 'Close', width: 600 });
    const after = '<p>It then shows up in <b>Displays connected to this computer</b>: switch it on and give it a name.</p>';
    if (k === 'cable') return steps('HDMI cable', '<ol><li>Plug the cable into this computer and the TV / projector, and switch the TV to that input.</li>'
      + (isMac ? '<li>On the Mac: System Settings › Displays: make it a separate display (not mirrored).</li>' : '<li>Press <kbd>Win</kbd> + <kbd>P</kbd> and choose <b>Extend</b>.</li>') + '</ol>' + after);
    if (k === 'wireless') {
      const x = await steps('Wireless HDMI / Miracast', (isMac
        ? '<ol><li>Macs do not do Miracast. Use AirPlay (Apple TV), or a wireless HDMI kit whose sender plugs into the Mac (it works like a cable).</li></ol>'
        : '<ol><li>Switch the receiver / TV on (its screen shows it is ready to connect).</li><li>Press <b>Open the wireless display panel</b> below (or <kbd>Win</kbd> + <kbd>K</kbd>) and pick the receiver.</li><li>Press <kbd>Win</kbd> + <kbd>P</kbd> and choose <b>Extend</b>, so it is a screen of its own and not a copy of this one.</li></ol>'
          + '<p class="small text-body-secondary">A wireless HDMI kit with a sender that plugs into this computer needs none of this: it works like a cable.</p>') + after, isMac ? '' : 'Open the wireless display panel');
      if (x.isConfirmed && !isMac) APP.post('/__cast');
      return;
    }
    if (k === 'apple') {
      if (isMac) {
        const x = await steps('Apple TV (AirPlay)', '<ol><li>Click <b>Control Centre</b> (top right) › <b>Screen Mirroring</b> and pick the Apple TV.</li><li>Choose <b>Use As Separate Display</b> (not Mirror).</li></ol>' + after, 'Open Displays settings');
        if (x.isConfirmed) APP.post('/__cast');
        return;
      }
      const x = await steps('Apple TV (AirPlay)', '<p>Windows cannot send to an Apple TV by itself. Two ways:</p><ol><li><b>A network screen</b> on an iPad, iPhone or Mac: open its address in Safari, then AirPlay that screen to the Apple TV (Screen Mirroring).</li><li>An AirPlay sender app for Windows (it makes the Apple TV a display of this computer).</li></ol>', 'Add a network screen');
      if (x.isConfirmed) return addNet('Apple TV', 'apple');
      return;
    }
    return addNet('', 'wifi');
  }
  async function addNet(name, icon) {
    const label = await askText('Name of this screen', name || 'Lobby TV'); if (!label) return;
    let id = '';
    await netSave(L => { id = String(Math.max(1, ...L.map(y => +y.id || 1)) + 1); L.push({ id, net: true, label, on: true, icon }); });
    await netGet(); netKey = ''; await drawNetScreens();
    const url = netUrl({ id });
    await Swal.fire({ title: label + ': open this on the screen', width: 640, confirmButtonText: 'Done',
      html: `<div class="addsteps">${url ? `<div class="netbig"><code>${esc(url)}</code></div>` : '<p>No network found: connect this computer to the network first.</p>'}
        <ol><li>On the TV / tablet / phone, open its <b>web browser</b> and type this address (same Wi-Fi or network as this computer).</li>
        <li>Make the browser full screen. Tap the screen once if it should play sound.</li>
        <li><b>Chromecast</b>: open the address in Chrome on any computer, then ⋮ › Cast › Cast tab. <b>Apple TV</b>: open it in Safari on an iPad / iPhone / Mac, then Screen Mirroring.</li>
        <li>The first time, Windows may ask whether the app may use the network: choose <b>Private networks</b> and Allow.</li></ol>
        <p class="small text-body-secondary mb-0">The screen only shows the service: nothing can be changed from it. Lyrics followed from LyricDisplay show only on this computer's screens; the app's own songs, Bible, slides and graphics show everywhere.</p></div>` });
  }
  $('#scrAdd').onclick = addScreen;

  // ---------- presentations: slide pictures (made by the app from PowerPoint / Keynote / PDF / a folder of pictures)
  // the slides are pictures, so their words cannot change here; what can: the order, which slides are left out, the name
  // shown (state.slideEdit[deck] = { order: [files], hide: [files], title }). Every slide of the import stays in its folder.
  let rawDecks = [], decks = [], deck = store.get('deck', ''), prEditing = false, edDrawn = '', loopT = null;
  const edOf = (s, name) => ((s || APP.state).slideEdit || {})[name] || {};
  const allOf = d => { const e = edOf(null, d.name), o = (e.order || []).filter(f => d.slides.includes(f)); return o.concat(d.slides.filter(f => !o.includes(f))); };
  function applyEdits() {
    decks = rawDecks.map(d => { const e = edOf(null, d.name), hide = e.hide || [], all = allOf(d); return { name: d.name, title: e.title || d.name, all, hide, slides: all.filter(f => !hide.includes(f)) }; });
  }
  const slideOf = (d, i) => ({ type: 'slide', deck: d.name, index: i, file: d.slides[i], count: d.slides.length, nx: d.slides[i + 1] });
  const slideUrl = (d, f) => '/__slide/' + encodeURIComponent(d) + '/' + encodeURIComponent(f);
  async function loadDecks() {
    try { rawDecks = ((await (await fetch('/__pres', { cache: 'no-store' })).json()).decks) || []; } catch (e) { rawDecks = []; }
    applyEdits();
    if (!decks.some(d => d.name === deck)) deck = decks[0] ? decks[0].name : '';
    drawDecks();
  }
  const curDeck = () => decks.find(x => x.name === deck);
  function drawDecks() {
    $('#prDecks').innerHTML = decks.length ? '' : '<div class="empty">No presentations yet: import one.</div>';
    for (const d of decks) {
      const b = document.createElement('button');
      b.textContent = d.title + ' (' + d.slides.length + ')'; b.classList.toggle('on', d.name === deck);
      b.onclick = () => { deck = d.name; store.set('deck', deck); prEditing = false; drawDecks(); };
      $('#prDecks').appendChild(b);
    }
    const d = curDeck();
    $('#prBar').style.display = $('#prCtl').style.display = d ? '' : 'none';
    $('#prEditBar').style.display = d && prEditing ? '' : 'none';
    $('#prEdit').classList.toggle('active', prEditing);
    $('#prSlides').classList.toggle('editing', prEditing);
    $('#prSlides').innerHTML = '';
    if (!d) return;
    $('#prName').textContent = d.title;
    if (prEditing) { $('#prTitle').value = edOf(null, d.name).title || ''; $('#prTitle').placeholder = d.name; }
    const list = prEditing ? d.all : d.slides;
    list.forEach((f, k) => {
      const t = document.createElement('div'), hid = d.hide.includes(f), i = d.slides.indexOf(f);
      t.className = 'tile' + (hid ? ' hid' : ''); t.dataset.slide = d.name + '|' + i; t.dataset.f = f;
      t.style.backgroundImage = `url("${slideUrl(d.name, f)}")`;
      t.innerHTML = `<em>${hid ? '<i class="bi bi-eye-slash"></i>' : i + 1}</em>` + (prEditing
        ? `<div class="sted"><button data-e="l" title="Earlier"><i class="bi bi-arrow-left"></i></button><button data-e="h" title="${hid ? 'Show it again' : 'Leave it out of the show'}"><i class="bi bi-eye${hid ? '' : '-slash'}"></i></button><button data-e="r" title="Later"><i class="bi bi-arrow-right"></i></button></div>` : '');
      if (prEditing) {
        t.draggable = true;
        t.ondragstart = e => { e.dataTransfer.setData('text/plain', f); t.classList.add('drag'); };
        t.ondragend = () => t.classList.remove('drag');
        t.ondragover = e => { e.preventDefault(); t.classList.add('over'); };
        t.ondragleave = () => t.classList.remove('over');
        t.ondrop = e => { e.preventDefault(); t.classList.remove('over'); const from = e.dataTransfer.getData('text/plain'); if (from && from !== f) slideMove(d, from, d.all.indexOf(f)); };
        t.onclick = e => {
          const b = e.target.closest('[data-e]'); if (!b) return;
          if (b.dataset.e === 'h') return slideHide(d, f, !hid);
          slideMove(d, f, k + (b.dataset.e === 'l' ? -1 : 1));
        };
      } else t.onclick = () => toPreview(slideOf(d, i), true);
      $('#prSlides').appendChild(t);
    });
    markSlides(APP.state);
  }
  // after a change of order / left-out slides: a slide of this deck on the hall screen or in Preview keeps its picture
  const reslide = (s, name) => {
    const e = edOf(s, name), raw = rawDecks.find(x => x.name === name); if (!raw) return;
    const o = (e.order || []).filter(f => raw.slides.includes(f)), all = o.concat(raw.slides.filter(f => !o.includes(f))), sl = all.filter(f => !(e.hide || []).includes(f));
    for (const w of ['program', 'preview']) { const m = s[w].main; if (m && m.type === 'slide' && m.deck === name) { const i = sl.indexOf(m.file); if (i >= 0) { m.index = i; m.count = sl.length; } } }
  };
  const slideEd = (d, fn) => APP.change(s => { s.slideEdit = s.slideEdit || {}; const e = s.slideEdit[d.name] = s.slideEdit[d.name] || {}; fn(e); reslide(s, d.name); });
  const slideMove = (d, f, to) => {
    const all = d.all.slice(), from = all.indexOf(f); if (from < 0 || to < 0 || to >= all.length) return;
    all.splice(from, 1); all.splice(to, 0, f); return slideEd(d, e => { e.order = all; });
  };
  const slideHide = (d, f, on) => slideEd(d, e => { const h = new Set(e.hide || []); on ? h.add(f) : h.delete(f); e.hide = [...h]; if (on && h.size >= d.all.length) { h.delete(f); e.hide = [...h]; toast('At least one slide stays in the show', 'info'); } });
  $('#prEdit').onclick = () => { prEditing = !prEditing; drawDecks(); };
  $('#prEditDone').onclick = () => { prEditing = false; drawDecks(); };
  $('#prTitle').onchange = () => { const d = curDeck(); if (d) slideEd(d, e => { e.title = $('#prTitle').value.trim(); }); };
  $('#prShowAll').onclick = () => { const d = curDeck(); if (d) slideEd(d, e => { e.hide = []; }); };
  $('#prReset').onclick = async () => { const d = curDeck(); if (d && await ask('Back to the imported order?', 'Every slide is shown again in the order of the file, with its own name.', 'Reset')) APP.change(s => { if (s.slideEdit) delete s.slideEdit[d.name]; reslide(s, d.name); }); };

  function markSlides(s) {
    const at = m => m && m.type === 'slide' ? m.deck + '|' + m.index : '';
    const pg = at(s.program.main), pv = at(s.preview.main);
    $$('#prSlides .tile').forEach(t => { t.classList.toggle('prog', t.dataset.slide === pg); t.classList.toggle('prev', t.dataset.slide === pv && pv !== pg); });
    drawCtl(s);
  }
  const importPres = async folder => {
    $('#prMsg').textContent = folder ? 'Choose the folder...' : 'Choose the file... (PowerPoint can take a moment)';
    const r = await APP.post('/__pres/import?kind=' + (folder ? 'folder' : 'file'));
    $('#prMsg').textContent = r.error ? r.error : r.cancel ? '' : 'Imported: ' + r.name + ' (' + (r.slides || []).length + ' slides)';
    if (r.ok) { deck = r.name; store.set('deck', deck); }
    loadDecks();
  };
  $('#prImport').onclick = () => importPres(false);
  $('#prImportDir').onclick = () => importPres(true);
  $('#prOpen').onclick = () => APP.post('/__pres/open');
  $('#prDel').onclick = async () => { if (!deck || !(await ask('Delete these slides?', 'The slide pictures of "' + deck + '" are deleted. Your original file is not touched.', 'Delete'))) return; await APP.post('/__pres/delete?name=' + encodeURIComponent(deck)); APP.change(s => { if (s.slideEdit) delete s.slideEdit[deck]; }); deck = ''; loadDecks(); };
  // P: the chosen presentation to Preview (the slide in Preview, or the first)
  const pres = () => {
    const d = curDeck(); if (!d) { tab('pres'); return; }
    const m = APP.state.preview.main, i = m && m.type === 'slide' && m.deck === d.name ? m.index : 0;
    return toPreview(slideOf(d, i));
  };
  // arrows / clicker: the slide on the hall screen if one is up, otherwise the one in Preview
  const step = (n, wrap) => APP.change(s => {
    const where = s.program.main && s.program.main.type === 'slide' ? 'program' : s.preview.main && s.preview.main.type === 'slide' ? 'preview' : null;
    if (!where) return;
    const m = s[where].main, d = decks.find(x => x.name === m.deck);
    if (!d) return;
    const N = d.slides.length, at = Math.max(0, d.slides.indexOf(m.file));
    const i = wrap ? (at + n + N) % N : Math.max(0, Math.min(N - 1, at + n));
    s[where].main = slideOf(d, i);
    if (where === 'program' && s.preview.main && s.preview.main.type === 'slide' && s.preview.main.deck === d.name) s.preview.main = slideOf(d, Math.min(N - 1, i + 1));   // Preview: the next slide
    s.preview.dest = null;
  });

  // ---------- the slide controls: what is on the hall screen and what comes next, first / previous / next / last,
  // go to a number, start the show, play on its own (every few seconds, round and round)
  const liveDeck = s => { const m = s.program.main; return m && m.type === 'slide' ? m : null; };
  // where the buttons act: the hall screen when it shows this deck; otherwise Preview (this deck's slide there, or the first)
  const goSlide = i => {
    const d = curDeck(); if (!d) return;
    i = Math.max(0, Math.min(d.slides.length - 1, i));
    return APP.change(s => {
      const lv = liveDeck(s);
      if (lv && lv.deck === d.name) { s.program.main = slideOf(d, i); if (s.preview.main && s.preview.main.type === 'slide' && s.preview.main.deck === d.name) s.preview.main = slideOf(d, Math.min(d.slides.length - 1, i + 1)); }
      else s.preview.main = slideOf(d, i);
    });
  };
  const ctlAt = () => {
    const d = curDeck(), s = APP.state; if (!d) return -1;
    const m = [s.program.main, s.preview.main].find(x => x && x.type === 'slide' && x.deck === d.name);
    return m ? Math.max(0, d.slides.indexOf(m.file)) : -1;
  };
  $('#prFirst').onclick = () => goSlide(0);
  $('#prLast').onclick = () => { const d = curDeck(); if (d) goSlide(d.slides.length - 1); };
  $('#prPrev').onclick = () => { const a = ctlAt(); goSlide(a < 0 ? 0 : a - 1); };
  $('#prNext').onclick = () => { const a = ctlAt(); goSlide(a < 0 ? 0 : a + 1); };
  $('#prNum').onchange = () => { const n = parseInt($('#prNum').value, 10); if (n > 0) goSlide(n - 1); };
  $('#prNum').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); $('#prNum').onchange(); $('#prNum').blur(); } };
  // Start: this deck's first slide (or the one chosen in Preview) straight onto the hall screen, the next one in Preview
  $('#prStart').onclick = async () => {
    const d = curDeck(); if (!d) return;
    const pv = APP.state.preview.main, i = pv && pv.type === 'slide' && pv.deck === d.name ? Math.max(0, d.slides.indexOf(pv.file)) : 0;
    await toPreview(slideOf(d, i)); await take();
    if (d.slides.length > i + 1) toPreview(slideOf(d, i + 1));
  };
  // play on its own
  const loopStop = () => { clearInterval(loopT); loopT = null; $('#prLoop').classList.remove('active'); $('#prLoop').innerHTML = '<i class="bi bi-play-circle"></i> Play on its own'; };
  $('#prLoop').onclick = async () => {
    if (loopT) return loopStop();
    const d = curDeck(); if (!d) return;
    const lv = liveDeck(APP.state); if (!lv || lv.deck !== d.name) await $('#prStart').onclick();
    const sec = Math.max(2, +$('#prSec').value || 8);
    loopT = setInterval(() => { const l = liveDeck(APP.state); if (!l) return loopStop(); step(1, true); }, sec * 1000);
    $('#prLoop').classList.add('active'); $('#prLoop').innerHTML = '<i class="bi bi-pause-circle"></i> Stop';
  };
  $('#prSec').onchange = () => { store.set('prSec', $('#prSec').value); if (loopT) { loopStop(); $('#prLoop').onclick(); } };
  $('#prSec').value = store.get('prSec', '8');
  function drawCtl(s) {
    const d = curDeck(); if (!d) return;
    const lv = liveDeck(s), on = lv && lv.deck === d.name, a = ctlAt(), N = d.slides.length;
    const big = (el, f, lab) => { el.style.backgroundImage = f ? `url("${slideUrl(d.name, f)}")` : ''; el.querySelector('span').textContent = lab; el.classList.toggle('none', !f); };
    big($('#prCur'), a >= 0 ? d.slides[a] : '', on ? 'On the hall screen: ' + (a + 1) + ' of ' + N : a >= 0 ? 'In Preview: ' + (a + 1) + ' of ' + N : 'Nothing yet: press Start');
    big($('#prNx'), d.slides[a + 1] || '', a + 1 < N ? 'Next: ' + (a + 2) : 'The end');
    $('#prCur').classList.toggle('live', !!on);
    if (document.activeElement !== $('#prNum')) $('#prNum').value = a >= 0 ? a + 1 : '';
    $('#prOf').textContent = 'of ' + N;
    $('#prPrev').disabled = $('#prFirst').disabled = a <= 0;
    $('#prNext').disabled = $('#prLast').disabled = a >= N - 1;
    if (loopT && !lv) loopStop();
  }
  $('#prNx').onclick = () => $('#prNext').onclick();
  APP.onState(s => { const k = JSON.stringify(s.slideEdit || {}); if (k !== edDrawn) { edDrawn = k; applyEdits(); drawDecks(); } });
  APP.onState(markSlides);
  loadDecks();

  // ---------- Preview / Out / Hide on top of every section
  const anPreview = () => toPreview({ type: 'announce', fields: Object.fromEntries(Object.entries(anIds).map(([k, id]) => [k, $(id).value.trim() || '-'])) });
  // Bible: BibleShow mode = follow it; built-in = the verse already in Preview, else the first one found
  const biblePreview = () => {
    const s = APP.state;
    if (s.settings.bible === 'bs') return bibleFollow();
    if (s.preview.main && s.preview.main.type === 'bible') return Promise.resolve();
    const first = $('#kjList .it'); if (first) { first.click(); return Promise.resolve(); }
    $('#kjQ').focus(); toast('Find a verse first', 'info'); return null;
  };
  const MAIN = { lyrics: { pv: () => lyrics(), t: 'lyrics' }, bible: { pv: biblePreview, t: 'bible' }, pres: { pv: () => pres(), t: 'slide' }, announce: { pv: anPreview, t: 'announce' }, graphics: { pv: () => scPreview(), t: 'screen' }, cams: { pv: () => camPick(), t: 'cam', is: m => isT(m, 'cam') && m.layout === 'full' }, layouts: { pv: () => camPv(), t: 'cam', is: m => isT(m, 'cam') && m.layout !== 'full' } };
  const isT = (m, t) => !!(m && m.type === t);
  const secOut = async sec => {
    const S = MAIN[sec];
    const ok = m => S.is ? S.is(m) : isT(m, S.t);
    if (!ok(APP.state.preview.main)) { const r = S.pv(); if (!r) return; await r; }
    if (!ok(APP.state.preview.main)) return;
    return APP.change(s => { s.program.main = liveMain(s.preview.main); s.program.words = true; });
  };
  const secHide = sec => APP.change(s => { const S = MAIN[sec]; if (S.is ? S.is(s.program.main) : isT(s.program.main, S.t)) s.program.main = null; });
  const bgOut = () => APP.change(s => { if (!s.preview.bg) return; s.program.bg = s.preview.bg; s.preview.bg = null; vstart(s, s.program.bg); if (s.settings.stinger) s.fx = { kind: 'stinger', id: Date.now() }; });
  $$('.pob').forEach(p => {
    const sec = p.dataset.sec, ov = OVDEF[sec] != null;
    p.innerHTML = (sec === 'bg' ? '<span class="hint m-0 me-2">Click a background for Preview</span>' : '<button class="btn btn-sm btn-outline-primary" data-a="pv"><i class="bi bi-eye"></i> Preview</button>')
      + '<button class="btn btn-sm btn-danger" data-a="out"><i class="bi bi-play-fill"></i> Out</button>'
      + '<button class="btn btn-sm btn-outline-secondary" data-a="hide"><i class="bi bi-eye-slash"></i> ' + (sec === 'bg' ? 'Black' : 'Hide') + '</button>'
      + (ov ? `<div class="input-group input-group-sm w-auto ms-2"><span class="input-group-text">on overlay</span><select class="form-select form-select-sm ovsel">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option ${n === ovCh(sec) ? 'selected' : ''}>${n}</option>`).join('')}</select></div>` : '')
      + '<span class="st"></span>';
    const a = n => p.querySelector(`[data-a="${n}"]`);
    if (ov) {
      a('pv').onclick = () => ovPreview(sec, true); a('out').onclick = () => ovOut(sec); a('hide').onclick = () => ovHide(sec);
      p.querySelector('.ovsel').onchange = e => store.set('ov.' + sec, +e.target.value);
    } else if (sec === 'bg') { a('out').onclick = bgOut; a('hide').onclick = () => setBg({ kind: 'black' }); }
    else if (sec === 'video') { a('pv').onclick = () => { if (vSel) vPick(vSel); else toast('Click a video first', 'info'); }; a('out').onclick = () => { if (APP.state.preview.bg && APP.state.preview.bg.kind === 'video') bgOut(); else if (vSel) vGo(vSel); }; a('hide').onclick = () => setBg({ kind: 'black' }); }
    else if (sec === 'music') { a('pv').onclick = () => toast('Click a song: it is then ready in Preview', 'info'); a('out').onclick = () => { const s = APP.state; if (s.preview.music) mPlayNow(s.preview.music); else if (s.music && s.music.paused) $('#mpPlay').click(); }; a('hide').onclick = () => mFade(); }
    else { a('pv').onclick = () => MAIN[sec].pv(); a('out').onclick = () => secOut(sec); a('hide').onclick = () => secHide(sec); }
  });
  APP.onState(s => $$('.pob').forEach(p => {
    const sec = p.dataset.sec, st = p.querySelector('.st');
    let on, pv;
    if (OVDEF[sec] != null) { on = s.program.ov.some(o => o && o.kind === sec); pv = s.preview.ov.some(o => o && o.kind === sec); }
    else if (sec === 'bg') { on = false; pv = !!s.preview.bg; }
    else if (sec === 'video') { on = !!vLive(s); pv = !!(s.preview.bg && s.preview.bg.kind === 'video'); }
    else if (sec === 'music') { on = !!(s.music && !s.music.paused); pv = !!s.preview.music; }
    else if (sec === 'cams' || sec === 'layouts') { const f = m => isT(m, 'cam') && (m.layout === 'full') === (sec === 'cams'); on = f(s.program.main); pv = f(s.preview.main); }
    else { on = isT(s.program.main, MAIN[sec].t); pv = isT(s.preview.main, MAIN[sec].t); }
    st.className = 'st' + (on ? ' on' : pv ? ' pv' : '');
    st.textContent = on ? (sec === 'music' ? 'Playing' : 'On the hall screen') : pv ? (sec === 'music' ? 'Ready' : 'In Preview') : '';
  }));

  // ---------- logo bug: the church's, or the operator's own picture; corner, size, see-through
  const bugSet = fn => APP.change(s => { fn(s.settings.bug); s.program.ov.forEach((o, i) => { if (o && o.kind === 'bug') s.program.ov[i] = Object.assign({ kind: 'bug' }, clone(s.settings.bug)); }); });
  $('#bugSrc').onchange = () => bugSet(b => { b.src = $('#bugSrc').value; });
  $('#bugPos').onchange = () => bugSet(b => { b.pos = $('#bugPos').value; });
  $('#bugSize').oninput = () => bugSet(b => { b.size = +$('#bugSize').value; });
  $('#bugAlpha').oninput = () => bugSet(b => { b.alpha = +$('#bugAlpha').value; });
  const pics = () => [...allMedia.filter(i => i.folder === 'Logos' && i.kind === 'image').map(i => ({ b: { src: APP.media(i.name) }, label: 'Logo: ' + i.file })), ...bgs.filter(x => x.b.kind === 'image')];
  document.addEventListener('bgs', () => {
    const cur = APP.state.settings.bug.src || '';
    $('#bugSrc').innerHTML = '<option value="">The church\'s logo bug</option>' + pics().map(x => `<option value="${esc(x.b.src)}">${esc(x.label)}</option>`).join('');
    $('#bugSrc').value = cur;
    dsBgOptions();
  });
  APP.onState(s => {
    const b = s.settings.bug;
    if (document.activeElement !== $('#bugSrc') && [...$('#bugSrc').options].some(o => o.value === (b.src || ''))) $('#bugSrc').value = b.src || '';
    $('#bugPos').value = b.pos || 'tr';
    if (document.activeElement !== $('#bugSize')) $('#bugSize').value = b.size || 12;
    if (document.activeElement !== $('#bugAlpha')) $('#bugAlpha').value = b.alpha || 100;
  });

  // ---------- footer words of the church's lyrics screen
  $('#footL').onchange = () => APP.change(s => { s.settings.foot.left = $('#footL').value.trim(); });
  $('#footR').onchange = () => APP.change(s => { s.settings.foot.right = $('#footR').value.trim(); });
  APP.onState(s => { if (document.activeElement !== $('#footL')) $('#footL').value = s.settings.foot.left || ''; if (document.activeElement !== $('#footR')) $('#footR').value = s.settings.foot.right || ''; });

  // ---------- auto play: the next line every few seconds, to the end of the song
  let auto = null;
  $('#lyAutoSec').value = store.get('autoSec', 5);
  $('#lyAutoSec').onchange = () => { store.set('autoSec', Math.max(1, +$('#lyAutoSec').value || 5)); if (auto) { autoStop(); autoStart(); } };
  const autoStop = () => { clearInterval(auto && auto.t); auto = null; $('#lyAuto').classList.remove('on'); $('#lyAuto').innerHTML = '<i class="bi bi-play-fill"></i> Auto play'; };
  const autoStart = () => {
    const L = APP.state.live; if (!L) { toast('Open a song first', 'info'); return; }
    auto = { song: L.song, t: setInterval(() => {
      const M = APP.state.live; if (!M || M.song !== auto.song) return autoStop();
      let i = M.index == null ? -1 : M.index;
      do { i++; } while (i < M.items.length && LYR.isTag(M.items[i]));
      if (i >= M.items.length) return autoStop();
      goLine(i);
    }, Math.max(1, +$('#lyAutoSec').value || 5) * 1000) };
    $('#lyAuto').classList.add('on'); $('#lyAuto').innerHTML = '<i class="bi bi-stop-fill"></i> Stop';
  };
  $('#lyAuto').onclick = () => auto ? autoStop() : autoStart();
  APP.onState(s => { $('#lyAutoBox').style.display = s.settings.lyrics === 'ld' ? 'none' : ''; });

  // ---------- program rundown: cues made from Preview; Next = the next cue to Preview, Go = Take
  const rdIcon = c => { const m = c.main; if (!m && c.music) return 'music-note-list'; if (!m && c.bg && c.bg.kind === 'video') return 'film'; return m ? ({ lyrics: 'music-note-beamed', bible: 'book', slide: 'easel2', announce: 'megaphone', screen: 'window-fullscreen', own: 'brush', cam: 'camera-video' })[m.type] || 'collection-play'
    : (c.ov || []).some(Boolean) ? ({ lt: 'person-badge', ticker: 'newspaper', bug: 'stars', spin: 'stars' })[(c.ov || []).find(Boolean).kind] : c.bg ? 'image' : 'dot'; };
  const rdDesc = c => [c.main ? what(c.main) : '', ...(c.ov || []).map((o, i) => o ? (c.lt && !c.at ? (LTKN[c.lt.kind] || 'Lower third') + ' (its overlay)' : 'Overlay ' + (i + 1) + ': ' + OVNAME[o.kind]) : '').filter(Boolean), c.music ? 'Music: ' + c.music.name : '', c.bg ? 'Background: ' + (c.bg.name || c.bg.kind) : ''].filter(Boolean).join(' · ');
  let rdAt = store.get('rdAt', -1), rdLive = store.get('rdLive', -1);
  async function rdCue(i) {
    const R = APP.state.rundown, it = R[i]; if (!it || it.head) return;
    rdAt = i; store.set('rdAt', i);
    const c = it.cue;
    const moved = [];
    if (c.song && APP.state.settings.lyrics !== 'ld' && (!APP.state.live || APP.state.live.song !== c.song)) await openSong(c.song);
    await APP.change(s => { s.preview.to = it.to && it.to.length ? clone(it.to) : null; s.preview.dest = it.dest || null; if (c.main || c.bg) s.preview.main = c.main ? clone(c.main) : null; if (c.bg) s.preview.bg = clone(c.bg); if (c.music) s.preview.music = clone(c.music); (c.ov || []).forEach((o, j) => { if (!o) return; const w = c.lt && !c.at ? ovCh('lt') - 1 : j, k = ovSlot(s, w, o); if (k !== w) moved.push([w, k]); s.preview.ov[k] = clone(o); }); });
    moved.forEach(([w, k]) => toast('Overlay ' + (w + 1) + ' is in use: this goes on overlay ' + (k + 1), 'info'));
    drawRundown(APP.state);
  }
  // is this cue in Preview now (its words / graphic, background, music or overlay)
  const same = (a, b) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
  const rdInPv = (s, it) => { const c = it && it.cue || {}; return same(c.main, s.preview.main) || same(c.bg, s.preview.bg) || same(c.music, s.preview.music) || (c.ov || []).some(o => o && s.preview.ov.some(p => same(o, p))); };
  const rdOutPv = it => { const c = it.cue || {}; rdAt = -1; store.set('rdAt', -1); return APP.change(s => { if (same(c.main, s.preview.main)) s.preview.main = null; if (same(c.bg, s.preview.bg)) s.preview.bg = null; if (same(c.music, s.preview.music)) s.preview.music = null; s.preview.ov = s.preview.ov.map(p => (c.ov || []).some(o => same(o, p)) ? null : p); s.preview.to = null; }).then(() => drawRundown(APP.state)); };
  const rdNext = () => { const R = APP.state.rundown; let i = rdAt; do { i++; } while (i < R.length && R[i].head); if (i < R.length) rdCue(i); else toast('That was the last cue', 'info'); };
  // a cue with only a lower third, ticker or music goes on top of what is on the hall screen; any other cue takes it over
  const rdOnTop = i => { const it = APP.state.rundown[i], c = it && it.cue; return !!c && !c.main && !c.bg; };
  const rdGo = async () => { await take(false, rdAt >= 0 && rdOnTop(rdAt)); if (rdAt >= 0) { rdLive = rdAt; store.set('rdLive', rdLive); } drawRundown(APP.state); };
  $('#rdNext').onclick = rdNext;
  $('#rdGo').onclick = rdGo;
  $('#rdAdd').onclick = async () => {
    const s = APP.state, c = { main: clone(s.preview.main), bg: clone(s.preview.bg), ov: clone(s.preview.ov), music: clone(s.preview.music) };
    if (!c.main && !c.bg && !c.music && !c.ov.some(Boolean)) { Swal.fire({ icon: 'info', title: 'Preview is empty', text: 'Set something up in Preview first (a song, a verse, a slide, a lower third...), then add it.' }); return; }
    if (c.main && c.main.type === 'lyrics' && s.settings.lyrics !== 'ld' && s.live) c.song = s.live.song;
    const label = await askText('Name of this cue', (c.song ? c.song : rdDesc(c)).slice(0, 80)); if (label == null) return;
    APP.change(t => { t.rundown.push({ id: Date.now(), label: label || rdDesc(c), cue: c }); });
  };
  // straight from a list (no Preview needed): a song, a verse, or both set lists at once
  function rdPush(items) { APP.change(t => { t.rundown = t.rundown || []; items.forEach((x, k) => t.rundown.push(Object.assign({ id: Date.now() + k }, x))); }); }
  const songCue = n => ({ label: short(n), cue: { main: { type: 'lyrics', layout: $('#lyLayout').value }, song: n } });
  const bibleCue = it => ({ label: it.ref, cue: { main: blMain(it) } });
  function rdSong(n) { rdPush([songCue(n)]); toast('Added to the rundown: ' + short(n)); }
  function rdBible(it) { rdPush([bibleCue(it)]); toast('Added to the rundown: ' + it.ref); }
  $('#rdSets').onclick = () => {
    const s = APP.state, a = (s.setlist || []).map(songCue), b = (s.bibleList || []).map(bibleCue);
    const c = (s.annList || []).map(f => ({ label: anLabel(f), cue: { main: anMain(f) } })), v = (s.videoList || []).map(x => ({ label: x.name, cue: { bg: vBg(x) } })), m = (s.musicList || []).map(x => ({ label: x.name, cue: { music: x } }));
    const head = (L, t) => L.length ? [{ label: t, head: true, cue: {} }, ...L] : [];
    if (!a.length && !b.length && !c.length && !v.length && !m.length) { Swal.fire({ icon: 'info', title: 'The set lists are empty', text: 'Add songs, scriptures, announcements, videos or music to their set lists first.' }); return; }
    rdPush([...head(a, 'Songs'), ...head(b, 'Scriptures'), ...head(c, 'Announcements'), ...head(v, 'Videos'), ...head(m, 'Music')]);
    toast('Added the set lists to the rundown');
  };
  // Pick from a list: everything already prepared in the other sections, in one dropdown; choosing one adds it
  const rdPickSrc = () => {
    const s = APP.state, set = s.setlist || [];
    const g = [
      ['Lower thirds, speakers and guests', (s.ltList || []).map(x => [ltLabel(x), () => ltCue(x, 0)])],
      ['Songs: the set list', set.map(n => [short(n), () => songCue(n)])],
      ['Songs: all', songs.filter(x => !set.includes(x.name || x)).map(x => { const n = x.name || x; return [short(n), () => songCue(n)]; })],
      ['Scriptures (Bible set list)', (s.bibleList || []).map(it => [it.ref, () => bibleCue(it)])],
      ['Presentations (from slide 1)', decks.filter(d => d.slides.length).map(d => [d.name + ' (' + d.slides.length + ' slides)', () => ({ label: d.name, cue: { main: slideOf(d, 0) } })])],
      ['Announcements', (s.annList || []).map(f => [anLabel(f), () => ({ label: anLabel(f), cue: { main: anMain(f) } })])],
      ['Graphics', SCREENS.map(([n, t]) => [t, async () => { await scLoad(n); return { label: scName(n), cue: { main: scMain(n) } }; }])],
      ['My designs', ((window.IH && window.IH.ownAll && window.IH.ownAll()) || []).map(x => [x.name, () => IH.ownCue(x)])],
      ['Videos', vItems().map(v => [v.name, () => ({ label: v.name, cue: { bg: vBg(v) } })])],
      ['Cameras', [...picCams().map(c => [c.name + ' (full screen)', () => ({ label: c.name, cue: { main: camMainOf('full', [c.id]) } })]), ...(picCams().length ? LAYS.filter(l => l[0] !== 'full').map(l => ['Layout: ' + l[1], () => { const m = camMainOf(l[0], camSlots()); return { label: camDesc(m), cue: { main: m } }; }]) : [])]],
      ['Music', mItems().map(m => [m.name, () => ({ label: m.name, cue: { music: m } })])],
    ];
    return g.filter(x => x[1].length);
  };
  let rdPickL = [], rdPickI = -1;
  // the list under the box: every group; with words typed, only what matches (all songs too); otherwise the first few
  const rdPickDraw = () => {
    const q = $('#rdPick').value.trim().toLowerCase(), box = $('#rdPickList'), G = rdPickSrc(); rdPickL = []; rdPickI = -1;
    const words = q.split(/\s+/).filter(Boolean);
    let h = '';
    for (const [t, L] of G) {
      if (!q && t === 'Songs: all') { h += `<div class="rpg">${esc(t)}</div><div class="rpn">Type part of a song name to find it</div>`; continue; }
      const hit = words.length ? L.filter(([lab]) => words.every(w => (t + ' ' + lab).toLowerCase().includes(w))) : L;
      if (!hit.length) continue;
      const show = hit.slice(0, q ? 40 : 8);
      h += `<div class="rpg">${esc(t)}${hit.length > show.length ? ' <span>' + show.length + ' of ' + hit.length + (q ? '' : ': type to find more') + '</span>' : ''}</div>`;
      h += show.map(([lab, mk]) => { rdPickL.push(mk); return `<div class="rpi" data-i="${rdPickL.length - 1}">${esc(lab)}</div>`; }).join('');
    }
    box.innerHTML = h || '<div class="rpn">Nothing found. Save lower thirds, songs, scriptures, announcements first, or import slides, videos and music.</div>';
    box.style.display = '';
  };
  const rdPickHide = () => { $('#rdPickList').style.display = 'none'; };
  const rdPickGo = async i => {
    const mk = rdPickL[i]; if (!mk) return;
    const it = await mk(); $('#rdPick').value = ''; rdPickHide(); $('#rdPick').blur();
    if (it) { rdPush([it]); toast('Added to the rundown: ' + it.label); }
  };
  const rdPickMark = n => { const L = $$('#rdPickList .rpi'); if (!L.length) return; rdPickI = (rdPickI + n + L.length) % L.length; L.forEach((d, k) => d.classList.toggle('on', k === rdPickI)); L[rdPickI].scrollIntoView({ block: 'nearest' }); };
  $('#rdPick').onfocus = rdPickDraw;
  $('#rdPick').oninput = rdPickDraw;
  $('#rdPick').onblur = () => setTimeout(rdPickHide, 200);
  $('#rdPick').onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'ArrowDown') { e.preventDefault(); rdPickMark(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); rdPickMark(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); const L = $$('#rdPickList .rpi'); if (L.length) rdPickGo(+L[Math.max(0, rdPickI)].dataset.i); }
    else if (e.key === 'Escape') { $('#rdPick').value = ''; rdPickHide(); $('#rdPick').blur(); }
  };
  $('#rdPickList').onmousedown = e => { e.preventDefault(); const d = e.target.closest('.rpi'); if (d) rdPickGo(+d.dataset.i); };
  $('#rdNote').onclick = async () => { const label = await askText('Heading', 'Opening'); if (label) APP.change(t => { t.rundown.push({ id: Date.now(), label, head: true, cue: {} }); }); };
  $('#rdClear').onclick = async () => { if (await ask('Clear the rundown?', 'Every cue is taken out.', 'Clear')) { rdAt = rdLive = -1; store.set('rdAt', -1); store.set('rdLive', -1); APP.change(t => { t.rundown = []; }); } };
  // ---------- several rundowns (as in the livestream app): one per service or session, pick one, New, Rename,
  // Duplicate, Delete, Export / Import a file. The one in use is state.rundown (everything else works on it as before);
  // the others are kept in state.rdLists { cur, lists: [{ id, name, items }] } (the one in use has items: null there).
  const rdL = s => { const r = s.rdLists && Array.isArray(s.rdLists.lists) && s.rdLists.lists.length ? s.rdLists : { cur: 'r1', lists: [{ id: 'r1', name: 'Rundown', items: null }] }; if (!r.lists.some(x => x.id === r.cur)) r.cur = r.lists[0].id; return r; };
  const rdUid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const rdFresh = it => (it || []).map((x, k) => Object.assign(clone(x), { id: Date.now() + k }));
  // keeps the one in use in its place in the list, and makes id the one in use
  function rdSwitch(t, id) {
    const r = t.rdLists = rdL(t);
    const now = r.lists.find(x => x.id === r.cur); if (now) now.items = null;
    const nx = r.lists.find(x => x.id === id); if (!nx || id === r.cur) return;
    if (now) now.items = t.rundown || [];
    t.rundown = nx.items || []; nx.items = null; r.cur = id;
  }
  const rdReset = () => { rdAt = rdLive = -1; store.set('rdAt', -1); store.set('rdLive', -1); };
  function rdListsDraw(s) {
    const r = rdL(s), sel = $('#rdLists'); if (!sel) return;
    const k = JSON.stringify([r.cur, r.lists.map(x => [x.id, x.name, x.id === r.cur ? (s.rundown || []).length : (x.items || []).length])]);
    if (sel.dataset.k === k) return; sel.dataset.k = k;
    sel.innerHTML = r.lists.map(x => { const n = (x.id === r.cur ? s.rundown || [] : x.items || []).filter(y => !y.head).length; return `<option value="${esc(x.id)}"${x.id === r.cur ? ' selected' : ''}>${esc(x.name)} (${n})</option>`; }).join('');
    $('#rdListDel').disabled = r.lists.length < 2;
  }
  APP.onState(rdListsDraw); rdListsDraw(APP.state);
  $('#rdLists').onchange = e => { const id = e.target.value; rdReset(); APP.change(t => rdSwitch(t, id)); };
  $('#rdListNew').onclick = async () => {
    const n = await askText('Name for the new rundown', 'Service ' + (rdL(APP.state).lists.length + 1)); if (!n || !n.trim()) return;
    const id = rdUid(); rdReset();
    APP.change(t => { const r = t.rdLists = rdL(t); r.lists.push({ id, name: n.trim().slice(0, 80), items: [] }); rdSwitch(t, id); });
  };
  $('#rdListRen').onclick = async () => {
    const r = rdL(APP.state), L = r.lists.find(x => x.id === r.cur);
    const n = await askText('Rename the rundown', L.name); if (!n || !n.trim()) return;
    APP.change(t => { const q = t.rdLists = rdL(t); q.lists.find(x => x.id === q.cur).name = n.trim().slice(0, 80); });
  };
  $('#rdListDup').onclick = () => {
    const id = rdUid(); rdReset();
    APP.change(t => { const r = t.rdLists = rdL(t), L = r.lists.find(x => x.id === r.cur); r.lists.splice(r.lists.indexOf(L) + 1, 0, { id, name: L.name + ' (copy)', items: rdFresh(t.rundown) }); rdSwitch(t, id); });
  };
  $('#rdListDel').onclick = async () => {
    const r = rdL(APP.state), L = r.lists.find(x => x.id === r.cur);
    if (r.lists.length < 2) { toast('Keep at least one rundown (use Clear to empty it)', 'info'); return; }
    if (!(await ask('Delete the rundown "' + L.name + '"?', 'It and all its cues are deleted. This cannot be undone (Export it first to keep a copy).', 'Delete'))) return;
    rdReset();
    APP.change(t => { const q = t.rdLists = rdL(t), i = q.lists.findIndex(x => x.id === q.cur), nx = q.lists[i + 1] || q.lists[i - 1]; t.rundown = nx.items || []; nx.items = null; q.lists.splice(i, 1); q.cur = nx.id; });
  };
  $('#rdListExp').onclick = () => {
    const r = rdL(APP.state), L = r.lists.find(x => x.id === r.cur);
    const blob = new Blob([JSON.stringify({ app: 'In House Media Controller', lists: [{ name: L.name, items: APP.state.rundown || [] }] }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (L.name.replace(/[^\w\- ]/g, '').trim() || 'Rundown') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  $('#rdListImp').onclick = () => $('#rdListFile').click();
  $('#rdListFile').onchange = e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    f.text().then(txt => {
      let lists; try { const d = JSON.parse(txt); lists = d.lists || (Array.isArray(d.items) ? [d] : null); } catch (x) {}
      lists = (lists || []).filter(l => l && Array.isArray(l.items) && l.items.every(y => y && typeof y === 'object' && (y.head || y.cue)));
      if (!lists.length) { Swal.fire({ icon: 'error', title: 'Not a rundown', text: 'That file is not an In House rundown export.' }); return; }
      const add = lists.map(l => ({ id: rdUid(), name: String(l.name || 'Imported rundown').slice(0, 80), items: rdFresh(l.items) }));
      rdReset();
      APP.change(t => { const r = t.rdLists = rdL(t); add.forEach(x => r.lists.push(x)); rdSwitch(t, add[add.length - 1].id); });
      toast('Imported: ' + add.map(x => x.name).join(', '));
    });
  };
  let rdDrawn = '', rdDrag = null;
  function rdBtns(it) {
    const multi = scrAll().length > 1, to = (it.to || []).filter(id => scrIds().includes(id));
    return '<button data-a="pv" class="rd-p" title="To Preview">P</button><button data-a="go" class="rd-go" title="Out now"><i class="bi bi-play-fill"></i></button><button data-a="hide" class="rd-h" title="Take it off the screen">H</button>'
      + `<button data-a="dest" class="rd-dest${it.dest ? ' some' : ''}" title="Where this cue goes: as picked beside Take, In House, Live or Both (click to change)">${({ hall: 'In House', live: 'Live', both: 'Both' })[it.dest] || 'As picked'}</button>`
      + (multi ? `<button data-a="to" class="rd-to${to.length ? ' some' : ''}" title="Which screens: ${esc(to.length ? to.map(scrName).join(', ') : 'all screens')}"><i class="bi bi-display"></i> ${esc(to.length ? to.map(scrName).join(', ') : 'All')}</button>` : '');
  }
  // H: what this cue put out comes off (only on its own screens; the others stay as they are)
  function rdHide(i) {
    const it = APP.state.rundown[i]; if (!it || !it.cue) return;
    const c = it.cue, to = (it.to || []).filter(id => scrIds().includes(id));
    if (c.music && APP.state.music && APP.state.music.name === c.music.name) mFade();
    return APP.change(s => {
      if (c.main && s.program.main && s.program.main.type === c.main.type) s.program.main = null;
      (c.ov || []).forEach((o, j) => { if (!o) return; const J = JSON.stringify(o), k = s.program.ov.findIndex(p => p && JSON.stringify(p) === J); if (k >= 0) s.program.ov[k] = null; else if (s.program.ov[j] && s.program.ov[j].kind === o.kind) s.program.ov[j] = null; });
      if (c.bg && s.program.bg && (s.program.bg.src || s.program.bg.name) === (c.bg.src || c.bg.name)) { s.program.bg = { kind: 'black' }; s.vplay = null; }
      if (to.length) s.__to = { to, all: scrIds() };
    }, it.dest ? { dest: it.dest } : {});
  }
  async function rdTo(i) {
    const it = APP.state.rundown[i]; if (!it) return;
    const cur = (it.to || []).filter(id => scrIds().includes(id));
    const r = await Swal.fire({
      title: 'Show this cue on', showCancelButton: true, confirmButtonText: 'OK',
      html: `<div class="text-start"><label class="d-block mb-2"><input type="checkbox" id="toAll" ${cur.length ? '' : 'checked'}> <b>All screens</b></label>`
        + scrAll().map(x => `<label class="d-block ms-3"><input type="checkbox" class="toOne" value="${esc(x.id)}" ${cur.includes(x.id) ? 'checked' : ''}> ${esc(x.label)}</label>`).join('') + '</div>',
      didOpen: () => {
        const all = document.getElementById('toAll'), ones = [...document.querySelectorAll('.toOne')];
        all.onchange = () => { if (all.checked) ones.forEach(o => { o.checked = false; }); };
        ones.forEach(o => o.onchange = () => { all.checked = !ones.some(x => x.checked); });
      },
      preConfirm: () => [...document.querySelectorAll('.toOne')].filter(o => o.checked).map(o => o.value),
    });
    if (!r.isConfirmed) return;
    const to = r.value.length === scrAll().length ? [] : r.value;
    APP.change(t => { if (t.rundown[i]) { if (to.length) t.rundown[i].to = to; else delete t.rundown[i].to; } if (rdAt === i) t.preview.to = to.length ? to : null; });
  }
  function drawRundown(s) {
    const R = s.rundown || [], key = JSON.stringify(R.map(x => [x.id, x.label, x.to || 0, x.dest || 0, x.cue])) + rdAt + '|' + rdLive + '|' + JSON.stringify(scrAll());
    if (key === rdDrawn) return; rdDrawn = key;
    const box = $('#rdList'); box.innerHTML = R.length ? '' : '<div class="empty">No cues yet. Set something up in Preview, then <b>Add Preview as a cue</b>.</div>';
    let n = 0;
    R.forEach((it, i) => {
      const d = document.createElement('div'); d.className = 'rd' + (it.head ? ' head' : '') + (i === rdAt ? ' pv' : '') + (i === rdLive ? ' pg' : ''); d.draggable = true;
      d.innerHTML = `<span class="n">${it.head ? '' : ++n}</span><i class="ic bi bi-${it.head ? 'bookmark' : rdIcon(it.cue)}"></i><div class="nm"><b>${esc(it.label)}</b>${it.head ? '' : `<small>${esc(rdDesc(it.cue))}</small>`}</div>`
        + `<div class="act">${it.head ? '' : rdBtns(it)}<button data-a="ed" title="Edit"><i class="bi bi-pencil"></i></button><button data-a="up" title="Up"><i class="bi bi-arrow-up"></i></button><button data-a="down" title="Down"><i class="bi bi-arrow-down"></i></button><button data-a="x" title="Take out"><i class="bi bi-x-lg"></i></button></div>`;
      d.onclick = async e => {
        const b = e.target.closest('button'), a = b && b.dataset.a;
        if (!a) return rdCue(i);
        if (a === 'pv') { if (rdAt === i && rdInPv(APP.state, R[i])) return rdOutPv(R[i]); return rdCue(i); }
        if (a === 'go') { await rdCue(i); return rdGo(); }
        if (a === 'hide') return rdHide(i);
        if (a === 'to') return rdTo(i);
        if (a === 'dest') return APP.change(t => { const x = t.rundown[i], n = { '': 'hall', hall: 'live', live: 'both', both: '' }[x.dest || '']; if (n) x.dest = n; else delete x.dest; if (rdAt === i) t.preview.dest = n || null; });
        if (a === 'ed') return rdEdit(i);
        APP.change(t => { const L = t.rundown, j = a === 'up' ? i - 1 : i + 1; if (a === 'x') L.splice(i, 1); else if (j >= 0 && j < L.length) [L[i], L[j]] = [L[j], L[i]]; });
      };
      d.querySelector('.nm b').ondblclick = async e => { e.stopPropagation(); const v = await askText('Rename', it.label); if (v) APP.change(t => { t.rundown[i].label = v; }); };
      d.ondragstart = () => { rdDrag = i; d.classList.add('drag'); };
      d.ondragend = () => d.classList.remove('drag');
      d.ondragover = e => { e.preventDefault(); d.classList.add('over'); };
      d.ondragleave = () => d.classList.remove('over');
      d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); const from = rdDrag; if (from == null || from === i) return; APP.change(t => { const [x] = t.rundown.splice(from, 1); t.rundown.splice(i, 0, x); }); };
      box.appendChild(d);
    });
    const cur = s.rundown[rdAt];
    $('#rdNow').textContent = cur ? 'In Preview: ' + cur.label : '';
  }
  APP.onState(drawRundown);

  // ---------- overlays: where an item goes. Its own overlay; but when something else (another kind, e.g. the logo bug or
  // the ticker) is on that overlay, the next free one, so Take never hides what is already up. The same kind (a lower
  // third after a lower third) takes its place, so two never sit on top of each other.
  function ovSlot(s, j, it) {
    const o = s.program.ov[j];
    if (!o || o.kind === it.kind) return j;
    const same = s.program.ov.findIndex(p => p && p.kind === it.kind);     // one of its kind is up elsewhere: it takes that place
    if (same >= 0) return same;
    for (let k = 0; k < 8; k++) if (!s.program.ov[k] && !s.preview.ov[k]) return k;
    return j;
  }
  // put an overlay item in Preview (out = false) or straight out
  function ovPut(it, j, out, tog) {
    let moved = -1;
    const p = APP.change(s => {
      if (tog && !out) { const w = s.preview.ov.findIndex(o => o && JSON.stringify(o) === JSON.stringify(it)); if (w >= 0) { s.preview.ov[w] = null; return; } }
      const k = ovSlot(s, j, it); if (k !== j) moved = k;
      if (out) { s.program.ov[k] = clone(it); s.program.ovLast[k] = clone(it); s.preview.ov[k] = null; } else s.preview.ov[k] = clone(it);
    });
    if (moved >= 0) toast('Overlay ' + (j + 1) + ' is in use: this goes on overlay ' + (moved + 1), 'info');
    return p;
  }
  // an item changed (Update): where the old one is up (Preview or the hall screen), the new one takes its place
  function ovSwap(s, old, nu) {
    const j = JSON.stringify(old);
    APP.everywhere(s, p => (p.ov || []).forEach((o, i) => { if (o && JSON.stringify(o) === j) { p.ov[i] = clone(nu); if (p.ovLast) p.ovLast[i] = clone(nu); } }));
  }
  // a rundown cue for a lower third; at = its overlay (1-8), 0 = the Lower third section's overlay
  const ltCue = (x, at) => {
    const ov = Array(8).fill(null); ov[(at || ovCh('lt')) - 1] = ltObj(x);
    return { label: ltLabel(x), cue: { ov, lt: clone(x), at: at || 0 } };
  };

  // ---------- date and time picker: any button with data-when (its input: the selector, or the input next to it);
  // data-mode: date | time | time24 (13:30, for the countdown) | datetime (the default)
  const p2 = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const dayOf = (dow, weeks) => { const d = new Date(); d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7) + 7 * (weeks || 0)); return d; };
  const fmtDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };
  const fmtTime = (s, h24) => { const [h, m] = s.split(':').map(Number); return h24 ? p2(h) + ':' + p2(m) : ((h % 12) || 12) + ':' + p2(m) + (h < 12 ? ' AM' : ' PM'); };
  async function pickWhen(mode) {
    const dt = mode !== 'time' && mode !== 'time24', tm = mode !== 'date';
    const chip = (v, t, c) => `<button type="button" class="btn btn-sm btn-outline-secondary ${c}" data-v="${v}">${t}</button>`;
    const html = `<div class="when">
      ${dt ? `<div class="when-row">${[[ymd(new Date()), 'Today'], [ymd(dayOf(new Date().getDay() + 1)), 'Tomorrow'], [ymd(dayOf(6)), 'This Sabbath'], [ymd(dayOf(6, 1)), 'Next Sabbath'], [ymd(dayOf(0)), 'Sunday']].map(([v, t]) => chip(v, t, 'wd')).join('')}</div>
        <input type="date" class="form-control" id="wDate" value="${ymd(new Date())}">` : ''}
      ${tm ? `<div class="when-row mt-2">${['09:00', '09:30', '10:00', '11:00', '12:00', '14:00', '16:00', '18:00', '19:00'].map(v => chip(v, fmtTime(v, mode === 'time24'), 'wt')).join('')}</div>
        <input type="time" class="form-control" id="wTime" value="${dt ? '' : '10:00'}">` : ''}
      ${dt && tm ? '<p class="hint mb-0">Leave the time empty for the date only.</p>' : ''}</div>`;
    const r = await Swal.fire({
      title: dt && tm ? 'Date and time' : dt ? 'Date' : 'Time', html, showCancelButton: true, confirmButtonText: 'OK', reverseButtons: true,
      didOpen: () => {
        document.querySelectorAll('.when .wd').forEach(b => b.onclick = () => { document.getElementById('wDate').value = b.dataset.v; });
        document.querySelectorAll('.when .wt').forEach(b => b.onclick = () => { document.getElementById('wTime').value = b.dataset.v; });
      },
      preConfirm: () => {
        const d = dt ? document.getElementById('wDate').value : '', t = tm ? document.getElementById('wTime').value : '';
        if (dt && !d) { Swal.showValidationMessage('Pick a date'); return false; }
        if (!dt && !t) { Swal.showValidationMessage('Pick a time'); return false; }
        return [d ? fmtDate(d) : '', t ? (dt ? 'at ' : '') + fmtTime(t, mode === 'time24') : ''].filter(Boolean).join(' ');
      },
    });
    return r.isConfirmed ? r.value : null;
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-when]'); if (!b) return;
    e.preventDefault();
    const inp = b.dataset.when ? document.querySelector(b.dataset.when) : b.parentElement.querySelector('input');
    if (!inp) return;
    const v = await pickWhen(b.dataset.mode || 'datetime'); if (v == null) return;
    inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
  // a text box gets the picker button
  function whenWrap(inp, mode) {
    if (!inp || inp.parentElement.classList.contains('input-group')) return;
    const g = document.createElement('span'); g.className = 'input-group input-group-sm';
    inp.replaceWith(g); g.appendChild(inp);
    g.insertAdjacentHTML('beforeend', `<button class="btn btn-outline-secondary" data-when="" data-mode="${mode}" title="Pick ${mode === 'date' ? 'a date' : mode === 'datetime' ? 'a date and time' : 'a time'}"><i class="bi bi-${mode === 'date' || mode === 'datetime' ? 'calendar-event' : 'clock'}"></i></button>`);
  }

  // ---------- rundown: Add (a lower third, a speaker / guest with photo, an announcement, a graphic, a heading) and Edit,
  // without going through Preview; like the livestream app's rundown
  const RDK = [['lt', 'Lower third', 'person-badge'], ['photo', 'Speaker / guest with photo', 'person-square'], ['announce', 'Announcement', 'megaphone'],
    ['graphic', 'Graphic (Welcome, Offering...)', 'window-fullscreen'], ['head', 'Heading', 'type'], ['preview', 'What is in Preview now', 'eye']];
  $('#rdNew').onclick = async () => {
    let pick = null;
    await Swal.fire({
      title: 'Add to the rundown', showConfirmButton: false, showCancelButton: true,
      html: '<div class="rdkinds">' + RDK.map(([k, t, ic]) => `<button type="button" class="btn btn-outline-secondary" data-k="${k}"><i class="bi bi-${ic}"></i> ${t}</button>`).join('') + '</div>',
      didOpen: () => document.querySelectorAll('.rdkinds [data-k]').forEach(b => b.onclick = () => { pick = b.dataset.k; Swal.close(); }),
    });
    if (!pick) return;
    if (pick === 'preview') return $('#rdAdd').click();
    if (pick === 'head') return $('#rdNote').click();
    const it = await rdForm(pick === 'photo' ? 'lt' : pick, null, pick === 'photo' ? 'photo' : null);
    if (it) { rdPush([it]); toast('Added to the rundown: ' + it.label); }
  };
  // what kind of form a cue has
  function rdKind(it) {
    if (it.head) return 'head';
    const c = it.cue || {}, o1 = (c.ov || []).find(Boolean);
    if ((c.main && c.main.type === 'own' || !c.main && o1 && o1.kind === 'lt' && o1.lt.kind === 'own') && window.IH) return 'own';
    if (c.lt || (!c.main && !c.bg && !c.music && (c.ov || []).filter(Boolean).length === 1 && (c.ov || []).find(Boolean).kind === 'lt')) return 'lt';
    if (c.main && c.main.type === 'announce' && !c.bg && !c.music) return 'announce';
    if (c.main && c.main.type === 'screen' && !c.bg && !c.music) return 'graphic';
    return 'other';
  }
  // a lower third from an old cue (made from Preview): the words back from the graphic's fields
  function ltOfCue(c) {
    if (c.lt) return clone(c.lt);
    const o = (c.ov || []).find(Boolean), f = {};
    Object.entries(o.lt.fields || {}).forEach(([k, v]) => { if (k !== 'photo') f[k] = v === '-' ? '' : v; });
    const x = { kind: o.lt.kind, fields: f };
    if (o.lt.fields.photo && o.lt.fields.photo.startsWith('/__file/')) x.photo = decodeURIComponent(o.lt.fields.photo.slice(8));
    return x;
  }
  // the form for a new cue (it = null) or to change one; resolves to the rundown item, or null
  async function rdForm(kind, it, ltKind) {
    const c = it ? it.cue : {}, label0 = it ? it.label : '';
    if (kind === 'lt') {
      const x0 = it ? ltOfCue(c) : { kind: ltKind || 'speaker', fields: {} };
      let x = clone(x0);
      const at0 = it ? (c.at != null ? c.at : (c.ov || []).findIndex(Boolean) + 1) : 0;
      const saved = (APP.state.ltList || []);
      const draw = () => {
        document.getElementById('rfFields').innerHTML = LTF[x.kind].map(([f, l]) => fieldRow(f, l, x.fields[f], 'data-rf')).join('');
        document.querySelectorAll('#rfFields [data-rf]').forEach(i => i.oninput = () => { x.fields[i.dataset.rf] = i.value; });
        const ph = document.getElementById('rfPhoto'); ph.style.display = x.kind === 'photo' ? '' : 'none';
        document.getElementById('rfPh').innerHTML = photoOpts(x.photo); document.getElementById('rfPh').value = x.photo || '';
        const img = ph.querySelector('img'); img.style.visibility = x.photo ? '' : 'hidden'; if (x.photo) img.src = APP.media(x.photo);
      };
      const r = await Swal.fire({
        title: it ? 'Change the lower third' : 'Lower third for the rundown', width: 640, showCancelButton: true, confirmButtonText: it ? 'Save' : 'Add', reverseButtons: true,
        html: `<div class="rform text-start">
          ${saved.length ? `<label>From the saved list <select class="form-select form-select-sm" id="rfSaved"><option value="">-</option>${saved.map(y => `<option value="${y.id}">${esc(ltLabel(y))} (${esc(LTKN[y.kind] || '')})</option>`).join('')}</select></label>` : ''}
          <div class="grid2"><label>Kind <select class="form-select form-select-sm" id="rfKind">${Object.entries(LTKN).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
          <label>On overlay <select class="form-select form-select-sm" id="rfAt"><option value="0">Automatic (the lower third's, or the next free one)</option>${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}">${n}</option>`).join('')}</select></label></div>
          <div class="grid2 mt-1" id="rfFields"></div>
          <div class="ltphoto mt-2" id="rfPhoto"><img class="ltph" alt=""><label class="flex-grow-1">Photo <select class="form-select form-select-sm" id="rfPh"></select></label><button type="button" class="btn btn-sm btn-primary" id="rfPhAdd"><i class="bi bi-folder2-open"></i> Choose a photo&hellip;</button></div>
          <label class="mt-2 d-block">Name in the rundown <input class="form-control form-control-sm" id="rfLabel" value="${esc(label0)}" placeholder="(the name on it)"></label></div>`,
        didOpen: () => {
          document.getElementById('rfKind').value = x.kind; document.getElementById('rfAt').value = String(at0); draw();
          document.getElementById('rfKind').onchange = e => { x.kind = e.target.value; draw(); };
          document.getElementById('rfPh').onchange = e => { x.photo = e.target.value || undefined; draw(); };
          document.getElementById('rfPhAdd').onclick = async () => { const n = await addPhoto(); if (n) { x.photo = n; draw(); } };
          const sv = document.getElementById('rfSaved');
          if (sv) sv.onchange = () => { const y = saved.find(z => String(z.id) === sv.value); if (y) { x = { kind: y.kind, fields: clone(y.fields), photo: y.photo }; document.getElementById('rfKind').value = x.kind; draw(); } };
        },
        preConfirm: () => {
          x.fields = Object.fromEntries(LTF[x.kind].map(([f]) => [f, (x.fields[f] || '').trim()]));
          if (x.kind !== 'photo') delete x.photo;
          if (ltEmpty(x)) { Swal.showValidationMessage('Type the words first'); return false; }
          return { at: +document.getElementById('rfAt').value, label: document.getElementById('rfLabel').value.trim() };
        },
      });
      if (!r.isConfirmed) return null;
      const n = ltCue(x, r.value.at); if (r.value.label && !(it && r.value.label === ltLabel(x0))) n.label = r.value.label;   // a name that was the old words follows the new ones
      return n;
    }
    if (kind === 'announce') {
      const f0 = {}; if (it) Object.entries(c.main.fields || {}).forEach(([k, v]) => { f0[k] = v === '-' ? '' : v; });
      const L = { kicker: 'Small line above', headline: 'Headline', body: 'Words', date: 'Date', place: 'Place' };
      const r = await Swal.fire({
        title: it && !it.isNew ? 'Change the announcement' : 'Announcement for the rundown', width: 640, showCancelButton: true, confirmButtonText: it && !it.isNew ? 'Save' : 'Add', reverseButtons: true,
        html: `<div class="rform text-start"><div class="grid2">
          <label>${L.kicker}<input class="form-control form-control-sm" data-af="kicker" value="${esc(f0.kicker || '')}"></label>
          <label>${L.headline}<input class="form-control form-control-sm" data-af="headline" value="${esc(f0.headline || '')}"></label></div>
          <label class="d-block mt-1">${L.body}<textarea class="form-control form-control-sm" rows="3" data-af="body">${esc(f0.body || '')}</textarea></label>
          <div class="grid2 mt-1"><label>${L.date}<span class="input-group input-group-sm"><input class="form-control form-control-sm" data-af="date" value="${esc(f0.date || '')}"><button type="button" class="btn btn-outline-secondary" data-pickin="datetime" title="Pick a date and time"><i class="bi bi-calendar-event"></i></button></span></label>
          <label>${L.place}<input class="form-control form-control-sm" data-af="place" value="${esc(f0.place || '')}"></label></div>
          <label class="mt-2 d-block">Name in the rundown <input class="form-control form-control-sm" id="rfLabel" value="${esc(label0)}" placeholder="(the headline)"></label></div>`,
        didOpen: () => {
          // the date picker is its own dialog: keep what was typed here, then come back
          const b = document.querySelector('[data-pickin]');
          b.onclick = async () => {
            const keep = {}; document.querySelectorAll('[data-af]').forEach(i => { keep[i.dataset.af] = i.value; }); keep.label = document.getElementById('rfLabel').value;
            Swal.close({ isConfirmed: false, value: { again: keep } });
          };
        },
        preConfirm: () => {
          const f = {}; document.querySelectorAll('[data-af]').forEach(i => { f[i.dataset.af] = i.value.trim(); });
          if (!f.headline && !f.kicker && !f.body) { Swal.showValidationMessage('Type the headline first'); return false; }
          return { f, label: document.getElementById('rfLabel').value.trim() };
        },
      });
      if (r.value && r.value.again) {
        const k = r.value.again, d = await pickWhen('datetime'); if (d != null) k.date = d;
        const fake = { isNew: !it || it.isNew, label: k.label, cue: { main: { type: 'announce', fields: Object.fromEntries(Object.entries(k).filter(([x]) => x !== 'label')) } } };
        const res = await rdForm('announce', fake);
        return res;
      }
      if (!r.isConfirmed) return null;
      const keep = r.value.label && !(it && r.value.label === anLabel(f0));
      return { label: keep ? r.value.label : anLabel(r.value.f), cue: { main: anMain(r.value.f) } };
    }
    if (kind === 'graphic') {
      const cur = it ? c.main.name : scSel;
      const r = await Swal.fire({
        title: it ? 'Change the graphic' : 'Graphic for the rundown', showCancelButton: true, confirmButtonText: it ? 'Save' : 'Add', reverseButtons: true,
        html: `<div class="rform text-start"><label class="d-block">Graphic <select class="form-select form-select-sm" id="rfG">${SCREENS.map(([n, t]) => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
          <p class="hint">With the words it has now in the Graphics section (change them there first).</p>
          <label class="d-block">Name in the rundown <input class="form-control form-control-sm" id="rfLabel" value="${esc(label0)}" placeholder="(the graphic's name)"></label></div>`,
        preConfirm: () => ({ name: document.getElementById('rfG').value, label: document.getElementById('rfLabel').value.trim() }),
      });
      if (!r.isConfirmed) return null;
      await scLoad(r.value.name);
      const keep = r.value.label && !(it && r.value.label === scName(cur));
      return { label: keep ? r.value.label : scName(r.value.name), cue: { main: scMain(r.value.name) } };
    }
    return null;
  }
  // Edit (the pencil): its form; for other cues: rename, or take what is in Preview now
  async function rdEdit(i) {
    const it = APP.state.rundown[i]; if (!it) return;
    const k = rdKind(it);
    if (k === 'head') { const v = await askText('Heading', it.label); if (v) APP.change(t => { t.rundown[i].label = v; }); return; }
    if (k === 'own') return IH.ownCueEdit(it);
    if (k === 'other') {
      const c0 = it.cue || {}, o0 = (c0.ov || []).find(Boolean); if ((c0.main && ['plug', 'web'].includes(c0.main.type) || o0 && o0.kind === 'lt' && ['plug', 'web'].includes(o0.lt.kind)) && IH.plugCueEdit) return IH.plugCueEdit(it);
      const r = await Swal.fire({ title: it.label, text: 'Change the name, or make this cue what is in Preview now.', showCancelButton: true, showDenyButton: true,
        confirmButtonText: 'Rename', denyButtonText: 'Use what is in Preview', reverseButtons: true });
      if (r.isConfirmed) { const v = await askText('Rename', it.label); if (v) APP.change(t => { t.rundown[i].label = v; }); }
      else if (r.isDenied) {
        const s = APP.state, c = { main: clone(s.preview.main), bg: clone(s.preview.bg), ov: clone(s.preview.ov), music: clone(s.preview.music) };
        if (!c.main && !c.bg && !c.music && !c.ov.some(Boolean)) return toast('Preview is empty', 'info');
        if (c.main && c.main.type === 'lyrics' && s.settings.lyrics !== 'ld' && s.live) c.song = s.live.song;
        APP.change(t => { t.rundown[i].cue = c; }); toast('Updated: ' + it.label);
      }
      return;
    }
    const n = await rdForm(k, it); if (!n) return;
    const old = it.cue;
    // Update: if this cue is up now, the new words go up too
    APP.change(t => {
      const R = t.rundown, j = R.findIndex(y => y.id === it.id); if (j < 0) return;
      R[j] = Object.assign({}, R[j], { label: n.label, cue: n.cue });
      (old.ov || []).forEach(o => { if (o) { const nu = (n.cue.ov || []).find(Boolean); if (nu) ovSwap(t, o, nu); } });
      if (old.main && n.cue.main) APP.everywhere(t, p => { if (p.main && JSON.stringify(p.main) === JSON.stringify(old.main)) p.main = p === t.preview ? clone(n.cue.main) : liveMain(n.cue.main); });
    }, { raw: true });
    toast('Saved: ' + n.label);
  }

  // ---------- Designs: the operator's own lyrics / Bible screens (designs.js, design.html)
  let dsKey = store.get('dsKey', 'lyrics-fs'), dsSel = 'text';
  $('#dsKey').value = dsKey;
  $('#dsFont').innerHTML = DESIGNS.FONTS.map(f => `<option>${esc(f)}</option>`).join('');
  const dsFrame = () => {
    const [kind, layout] = dsKey.split('-'), s = APP.state;
    $('#dsFrame').src = 'design.html?' + new URLSearchParams(Object.assign({ edit: 1, kind, layout }, kind === 'lyrics' ? (s.settings.lyrics === 'ld' ? { ld: s.settings.ld } : { feed: 'app' }) : {}));
    $('#dsEl').innerHTML = Object.keys(DESIGNS.BASE[dsKey].els).map(k => `<option value="${k}">${esc(DESIGNS.NAMES[k] || k)}</option>`).join('');
    if (!DESIGNS.BASE[dsKey].els[dsSel]) dsSel = 'text';
    $('#dsEl').value = dsSel;
    $('#dsLt').style.display = layout === 'lt' ? '' : 'none';
    dsFields(APP.state);
  };
  function dsBgOptions() {
    const cur = DESIGNS.get(APP.state, dsKey).bg.src || '';
    $('#dsBg').innerHTML = '<option value="">None (the hall background shows through)</option>' + bgs.filter(x => x.b.kind === 'image' || x.b.kind === 'video').map(x => `<option value="${esc(x.b.src)}" data-kind="${x.b.kind}">${esc(x.label)}${x.b.kind === 'video' ? ' (video)' : ''}</option>`).join('');
    $('#dsBg').value = cur;
  }
  const dsSet = fn => APP.change(s => { const ds = s.settings.designs, d = ds[dsKey] = ds[dsKey] || {}; fn(d); });
  const dsBgSet = o => dsSet(d => { d.bg = Object.assign(d.bg || {}, o); });
  const dsElSet = o => dsSet(d => { d.els = d.els || {}; d.els[dsSel] = Object.assign(d.els[dsSel] || {}, o); });
  function dsFields(s) {
    const D = DESIGNS.get(s, dsKey), e = D.els[dsSel] || {}, act = document.activeElement;
    const put = (id, v, prop) => { const n = $(id); if (n !== act) n[prop || 'value'] = v; };
    put('#dsOn', !!D.on, 'checked'); put('#dsShadow', D.shadow !== false, 'checked');
    if ([...$('#dsBg').options].some(o => o.value === (D.bg.src || ''))) put('#dsBg', D.bg.src || '');
    put('#dsFit', D.bg.fit || 'cover'); put('#dsX', D.bg.x ?? 50); put('#dsY', D.bg.y ?? 50); put('#dsZoom', D.bg.zoom || 100);
    put('#dsColor', (D.bg.color || '#000000').slice(0, 7)); put('#dsDim', D.bg.dim ?? 0); put('#dsH', D.h || 30); put('#dsBottom', D.bottom || 0);
    put('#dsShow', !!e.show, 'checked'); put('#dsFont', e.font || 'Montserrat'); put('#dsSize', e.size || 40); put('#dsFg', (e.color || '#ffffff').slice(0, 7)); put('#dsAlign', e.align || 'center');
    put('#dsBold', !!e.bold, 'checked'); put('#dsItalic', !!e.italic, 'checked'); put('#dsUpper', !!e.upper, 'checked');
    $('#dsTextL').style.display = dsSel === 'foot' ? '' : 'none'; put('#dsText', e.text || '');
  }
  window.DESIGN_PICK = k => { dsSel = k; $('#dsEl').value = k; dsFields(APP.state); };
  $('#dsKey').onchange = () => { dsKey = $('#dsKey').value; store.set('dsKey', dsKey); dsBgOptions(); dsFrame(); };
  $('#dsEl').onchange = () => { dsSel = $('#dsEl').value; dsFields(APP.state); try { $('#dsFrame').contentWindow.DESIGN_SELECT(dsSel); } catch (e) {} };
  $('#dsOn').onchange = () => dsSet(d => { d.on = $('#dsOn').checked; });
  $('#dsShadow').onchange = () => dsSet(d => { d.shadow = $('#dsShadow').checked; });
  $('#dsBg').onchange = () => { const o = $('#dsBg').selectedOptions[0]; dsBgSet({ src: $('#dsBg').value, kind: $('#dsBg').value ? o.dataset.kind : '' }); };
  $('#dsFit').onchange = () => dsBgSet({ fit: $('#dsFit').value });
  $('#dsX').oninput = () => dsBgSet({ x: +$('#dsX').value });
  $('#dsY').oninput = () => dsBgSet({ y: +$('#dsY').value });
  $('#dsZoom').oninput = () => dsBgSet({ zoom: +$('#dsZoom').value });
  $('#dsColor').oninput = () => dsBgSet({ color: $('#dsColor').value });
  $('#dsDim').oninput = () => dsBgSet({ dim: +$('#dsDim').value });
  $('#dsH').oninput = () => dsSet(d => { d.h = +$('#dsH').value; });
  $('#dsBottom').oninput = () => dsSet(d => { d.bottom = +$('#dsBottom').value; });
  $('#dsShow').onchange = () => dsElSet({ show: $('#dsShow').checked });
  $('#dsText').oninput = () => dsElSet({ text: $('#dsText').value });
  $('#dsFont').onchange = () => dsElSet({ font: $('#dsFont').value });
  $('#dsSize').oninput = () => dsElSet({ size: Math.max(10, +$('#dsSize').value || 40) });
  $('#dsFg').oninput = () => dsElSet({ color: $('#dsFg').value });
  $('#dsAlign').onchange = () => dsElSet({ align: $('#dsAlign').value });
  $('#dsBold').onchange = () => dsElSet({ bold: $('#dsBold').checked });
  $('#dsItalic').onchange = () => dsElSet({ italic: $('#dsItalic').checked });
  $('#dsUpper').onchange = () => dsElSet({ upper: $('#dsUpper').checked });
  $('#dsReset').onclick = async () => { if (await ask('Start this design again?', 'Its background and every text go back to how they were at first.', 'Start again')) APP.change(s => { delete s.settings.designs[dsKey]; }); };
  APP.onState(dsFields);
  dsBgOptions(); dsFrame();

  // ---------- Hall Media buttons anywhere: Add files (copied into Backgrounds / Logos / Music / Videos / Stingers), Open, Refresh
  $$('[data-add]').forEach(b => b.onclick = async () => {
    const r = await APP.post('/__media/add?to=' + b.dataset.add);
    if (r && r.added && r.added.length) { toast(r.added.length === 1 ? 'Added ' + r.added[0].split('/').pop() : 'Added ' + r.added.length + ' files'); await loadBgs(); }
  });
  $$('[data-open]').forEach(b => b.onclick = () => APP.post('/__media/open?sub=' + b.dataset.open));
  $$('[data-refresh]').forEach(b => b.onclick = () => loadBgs());
  const fmt = t => { t = Math.max(0, Math.floor(t || 0)); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + s : m + ':' + s; };
  function at(p) { return !p ? 0 : p.paused ? p.pos : p.pos + (Date.now() - p.at) / 1000; }   // where a player is now (seconds)
  // a list with ↑ ↓ ×, the rundown button and a click
  function setRows(box, items, label, onClick, onRd, key, empty) {
    box.innerHTML = items.length ? '' : `<div class="empty">${empty}</div>`;
    items.forEach((it, i) => {
      const d = document.createElement('div'); d.className = 'it'; d.title = label(it);
      d.innerHTML = `<span>${i + 1}. ${esc(label(it))}</span><button data-a="rd" title="Add to the rundown"><i class="bi bi-list-ol"></i></button><button data-a="up" title="Up">↑</button><button data-a="down" title="Down">↓</button><button data-a="x" title="Take out">×</button>`;
      d.onclick = e => {
        const a = (e.target.closest('button') || {}).dataset?.a;
        if (a === 'rd') return onRd(it);
        if (!a) return onClick(it, d);
        APP.change(t => { const L = t[key], j = a === 'up' ? i - 1 : i + 1; if (a === 'x') L.splice(i, 1); else if (j >= 0 && j < L.length) [L[i], L[j]] = [L[j], L[i]]; });
      };
      box.appendChild(d);
    });
  }
  const mediaRow = (it, add) => { const d = document.createElement('div'); d.className = 'it'; d.title = it.name; d.dataset.src = it.src; d.innerHTML = `<span>${esc(it.name)}</span>${iaHtml(it.src)}<button data-a="rd" title="Add to the rundown"><i class="bi bi-list-ol"></i></button><button data-a="set" title="Add to the set list">+</button><button data-a="del" class="ia-del" title="Delete this file (it goes to Hall Media › Deleted)"><i class="bi bi-trash"></i></button>`; return d; };

  // ---------- sound per item: settings.itemAudio[src] = { vol 0-1, mute }. Videos (Hall Media › Videos) and music play
  // with sound unless muted here; moving backgrounds are silent unless "Moving backgrounds with sound" is on.
  function IA(src) {
    const a = (APP.state.settings.itemAudio || {})[src] || {}, f = allMedia.find(i => APP.media(i.name) === src) || {};
    const music = f.kind === 'audio', bgv = f.folder === 'Backgrounds';
    return { vol: a.vol != null ? a.vol : music ? 0.8 : 1, mute: a.mute != null ? !!a.mute : bgv && !$('#vidSound').checked };
  }
  // change one item's sound; what is playing now follows at once
  const iaSet = (src, fn) => APP.change(t => {
    const L = t.settings.itemAudio = t.settings.itemAudio || {};
    const a = Object.assign(IA(src), L[src] || {}); fn(a); a.vol = Math.max(0, Math.min(1, a.vol)); L[src] = { vol: a.vol, mute: !!a.mute };
    if (t.vplay && t.vplay.src === src) { t.vplay.vol = a.vol; t.vplay.muted = !!a.mute; }
    if (t.program.bg && t.program.bg.src === src) t.program.bg.sound = !a.mute;
    if (t.music && t.music.src === src) { t.music.vol = a.vol; t.music.muted = !!a.mute; }
  });
  // Even out the sound: each Hall Media video and song is measured once, in the background, one at a time
  // (settings.levels[src] = its mean dB, null = no sound in it); the hall screens, the feed and the music use it
  const lvTried = new Set(); let lvBusy = false;
  async function lvMeasure() {
    const s = APP.state; if (lvBusy || s.settings.evenSound === false || typeof allMedia === 'undefined' || !allMedia.length) return;
    const L = s.settings.levels || {}, cues = (s.rundown || []).map(it => it.cue || {});
    const src = [...(s.videoList || []).map(v => v.src), ...(s.musicList || []).map(m => m.src), s.music && s.music.src, s.preview.music && s.preview.music.src,
      ...[s.program.bg, s.preview.bg, ...cues.map(c => c.bg)].map(b => b && b.kind === 'video' && b.src), ...cues.map(c => c.music && c.music.src)]
      .find(x => x && x.startsWith('/__file/') && !(x in L) && !lvTried.has(x));
    if (!src) return;
    lvTried.add(src);
    const f = allMedia.find(i => APP.media(i.name) === src); if (!f) return lvMeasure();
    lvBusy = true;
    try {
      const r = await APP.post('/__media/level?name=' + encodeURIComponent(f.name));
      if (r && r.ok) await APP.change(t => { t.settings.levels = t.settings.levels || {}; t.settings.levels[src] = typeof r.lv === 'number' ? Math.round(r.lv * 10) / 10 : null; });
    } finally { lvBusy = false; setTimeout(lvMeasure, 300); }
  }
  APP.onState(() => { lvMeasure(); });
  $('#setEven').onchange = () => APP.change(t => { t.settings.evenSound = $('#setEven').checked; });
  APP.onState(s => { $('#setEven').checked = s.settings.evenSound !== false; $('#setPvEmpty').checked = s.settings.pvEmpty !== false; });
  $('#setPvEmpty').onchange = () => APP.change(t => { t.settings.pvEmpty = $('#setPvEmpty').checked; });
  // the sound of each row (mute button, volume), kept up to date without drawing the list again
  const iaHtml = src => { const a = IA(src); return `<button data-a="mute" class="ia-m${a.mute ? ' muted' : ''}" title="Sound on / off for this item"><i class="bi bi-volume-${a.mute ? 'mute' : 'up'}-fill"></i></button><input type="range" class="ia-v" data-a="vol" min="0" max="100" value="${Math.round(a.vol * 100)}" title="Volume of this item">`; };
  function iaRows() {
    $$('.it[data-src]').forEach(d => {
      const a = IA(d.dataset.src), m = d.querySelector('.ia-m'), v = d.querySelector('.ia-v'); if (!m) return;
      m.classList.toggle('muted', a.mute); m.innerHTML = `<i class="bi bi-volume-${a.mute ? 'mute' : 'up'}-fill"></i>`;
      if (document.activeElement !== v) v.value = Math.round(a.vol * 100);
    });
  }
  APP.onState(iaRows);
  // a row's own buttons: sound, volume, delete; true when the click was one of them
  function iaClick(e, it) {
    const el = e.target.closest('[data-a]'), a = el && el.dataset.a;
    if (a === 'mute') { iaSet(it.src, x => { x.mute = !x.mute; }); return true; }
    if (a === 'vol') return true;
    if (a === 'del') { mediaDel(it.src, it.name); return true; }
    return false;
  }
  document.addEventListener('input', e => { const v = e.target.closest('.ia-v'), d = v && v.closest('[data-src]'); if (d) iaSet(d.dataset.src, x => { x.vol = +v.value / 100; }); });

  // ---------- delete (Media, Videos, Music): the file goes to Hall Media › Deleted (it can be got back from there)
  async function mediaDel(src, label) {
    const f = allMedia.find(i => APP.media(i.name) === src); if (!f) return;
    const s = APP.state, onAir = (s.program.bg && s.program.bg.src === src) || (s.music && s.music.src === src);
    if (onAir) { Swal.fire({ icon: 'info', title: 'It is on now', text: '"' + label + '" is on the hall screen or playing. Take it off first, then delete it.' }); return; }
    const inRd = (s.rundown || []).some(it => JSON.stringify(it.cue || {}).includes(JSON.stringify(src)));
    if (!(await ask('Delete "' + label + '"?', 'It is moved to Hall Media › Deleted (you can get it back from there).' + (inRd ? ' A rundown cue uses it: that cue will not play.' : ''), 'Delete'))) return;
    // the Preview monitor holds the file open: take it off Preview first
    if (s.preview.bg && s.preview.bg.src === src || s.preview.music && s.preview.music.src === src) { await APP.change(t => { if (t.preview.bg && t.preview.bg.src === src) t.preview.bg = null; if (t.preview.music && t.preview.music.src === src) t.preview.music = null; }); await new Promise(r => setTimeout(r, 800)); }
    const r = await APP.post('/__media/delete?name=' + encodeURIComponent(f.name));
    if (!r || !r.ok) { Swal.fire({ icon: 'error', title: 'Not deleted', text: (r && r.error) || 'The app did not answer.' }); return; }
    await APP.change(t => {
      t.videoList = (t.videoList || []).filter(v => v.src !== src); t.musicList = (t.musicList || []).filter(m => m.src !== src);
      if (t.preview.bg && t.preview.bg.src === src) t.preview.bg = null;
      if (t.preview.music && t.preview.music.src === src) t.preview.music = null;
      if (t.settings.itemAudio) delete t.settings.itemAudio[src];
    });
    toast('Deleted: ' + label);
    loadBgs();
  }

  // ---------- videos: played as the hall background (state.vplay: the program video's play / pause / time / sound)
  const vItems = () => allMedia.filter(i => i.kind === 'video' && i.folder !== 'Stingers').map(i => ({ name: i.file || i.name, src: APP.media(i.name) }));
  const vBg = v => ({ kind: 'video', src: v.src, name: v.name, sound: !IA(v.src).mute, loop: !$('#vidOnce').checked });
  function vstart(s, b) { if (b && b.kind === 'video') s.vplay = { src: b.src, name: b.name, paused: false, pos: 0, at: Date.now(), vol: IA(b.src).vol, muted: IA(b.src).mute, loop: b.loop !== false }; }
  function vLive(s) { const p = s.vplay, b = s.program.bg; return p && b && b.kind === 'video' && b.src === p.src ? p : null; }
  const vSet = fn => APP.change(s => { const p = vLive(s); if (!p) return; const t = at(p); fn(p, t); });
  let vSel = null, vDur = 0;
  const vMeta = document.createElement('video'); vMeta.preload = 'metadata'; vMeta.muted = true;
  vMeta.onloadedmetadata = () => { vDur = vMeta.duration || 0; };
  const vPick = v => { vSel = v; bgPreview(vBg(v)); };
  const vRd = v => { rdPush([{ label: v.name, cue: { bg: vBg(v) } }]); toast('Added to the rundown: ' + v.name); };
  function drawVideos() {
    const L = vItems(), box = $('#vdList');
    $('#vdCount').textContent = L.length ? '(' + L.length + ')' : '';
    box.innerHTML = L.length ? '' : '<div class="empty"><b>Add videos</b> (they are copied into Hall Media › Videos).</div>';
    for (const v of L) { const d = mediaRow(v); d.onclick = e => { if (iaClick(e, v)) return; const a = (e.target.closest('button') || {}).dataset?.a; if (a === 'rd') return vRd(v); if (a === 'set') return APP.change(t => { t.videoList.push(v); }); vPick(v); }; box.appendChild(d); }
  }
  $('#vdAuto').checked = store.get('vdAuto', true); $('#vdAuto').onchange = () => store.set('vdAuto', $('#vdAuto').checked);
  $('#vdClear').onclick = async () => { if (await ask('Clear the video set list?', 'The videos stay in Hall Media.', 'Clear')) APP.change(s => { s.videoList = []; }); };
  const vNext = src => { const L = APP.state.videoList || [], i = L.findIndex(v => v.src === src); return L[i + 1] || null; };
  const vGo = v => APP.change(s => { s.program.bg = vBg(v); vstart(s, s.program.bg); if (s.settings.stinger) s.fx = { kind: 'stinger', id: Date.now() }; });
  $('#vpPlay').onclick = () => vSet((p, t) => { if (p.paused) { p.paused = false; p.at = Date.now(); if (vDur && t >= vDur - 0.3) p.pos = 0; } else { p.paused = true; p.pos = t; p.at = Date.now(); } });
  $('#vpRestart').onclick = () => vSet(p => { p.pos = 0; p.at = Date.now(); });
  $('#vpNext').onclick = () => { const p = vLive(APP.state), n = p && vNext(p.src); if (n) vGo(n); else toast('That was the last video of the set list', 'info'); };
  $('#vpLoop').onclick = () => vSet((p, t) => { p.loop = !p.loop; p.pos = t; p.at = Date.now(); });
  $('#vpMute').onclick = () => { const p = vLive(APP.state); if (p) iaSet(p.src, a => { a.mute = !p.muted; }); };
  $('#vpVol').oninput = () => { const p = vLive(APP.state); if (p) iaSet(p.src, a => { a.vol = +$('#vpVol').value / 100; }); };
  $('#vpSeek').onchange = () => vSet(p => { p.pos = +$('#vpSeek').value / 1000 * vDur; p.at = Date.now(); });
  let vEnded = 0;
  setInterval(() => {
    const s = APP.state, p = vLive(s);
    if (p && vMeta.dataset.src !== p.src) { vMeta.dataset.src = p.src; vDur = 0; vMeta.src = p.src; }
    let t = at(p); if (p && p.loop && vDur) t %= vDur;
    $('#vpName').textContent = p ? p.name : 'No video on the hall screen';
    $('#vpTime').textContent = fmt(Math.min(t, vDur || t)) + ' / ' + fmt(vDur);
    if (document.activeElement !== $('#vpSeek')) $('#vpSeek').value = vDur ? Math.min(1000, t / vDur * 1000) : 0;
    $('#vpPlay').innerHTML = `<i class="bi bi-${p && !p.paused ? 'pause' : 'play'}-fill"></i>`;
    $('#vpLoop').classList.toggle('active', !!(p && p.loop)); $('#vpMute').innerHTML = `<i class="bi bi-volume-${p && p.muted ? 'mute' : 'up'}-fill"></i>`;
    if (document.activeElement !== $('#vpVol')) $('#vpVol').value = Math.round((p && p.vol != null ? p.vol : 1) * 100);
    $$('#t-video .pl-btns button, #vpSeek, #vpVol').forEach(b => { b.disabled = !p; });
    // the end of a video that does not repeat: the next of the set list, or it stays on its last picture
    if (p && !p.paused && !p.loop && vDur && t >= vDur - 0.25 && vEnded !== p.at) {
      vEnded = p.at;
      const n = $('#vdAuto').checked && vNext(p.src);
      if (n) vGo(n); else APP.change(x => { const q = vLive(x); if (q) { q.paused = true; q.pos = vDur; q.at = Date.now(); } });
    }
  }, 250);

  // ---------- music: plays through this computer's sound; state.music = what plays (and from when), preview.music = ready
  const au = new Audio(); au.preload = 'auto';
  const mItems = () => allMedia.filter(i => i.kind === 'audio').map(i => ({ name: (i.file || i.name).replace(/\.\w+$/, ''), src: APP.media(i.name) }));
  function mstart(s, m) { if (m) s.music = { src: m.src, name: m.name, paused: false, pos: 0, at: Date.now(), vol: IA(m.src).vol, muted: IA(m.src).mute, loop: false }; }
  const mSet = fn => APP.change(s => { const m = s.music; if (!m) return; fn(m, at(m)); });
  let mFading = false;
  const mFade = () => new Promise(done => {
    if (!APP.state.music || au.paused) { APP.change(s => { s.music = null; }); return done(); }
    mFading = true; const v0 = au.volume, t0 = Date.now();
    const step = () => { const k = Math.min(1, (Date.now() - t0) / 2500); au.volume = v0 * (1 - k); if (k < 1) return requestAnimationFrame(step); mFading = false; APP.change(s => { s.music = null; }); done(); };
    step();
  });
  const mCue = m => APP.change(s => { s.preview.music = s.preview.music && s.preview.music.src === m.src ? null : m; });
  const mRd = m => { rdPush([{ label: m.name, cue: { music: m } }]); toast('Added to the rundown: ' + m.name); };
  const mPlayNow = m => APP.change(s => { mstart(s, m); s.preview.music = null; });
  function drawMusic() {
    const f = $('#muFind').value.trim().toLowerCase(), L = mItems(), box = $('#muList');
    $('#muCount').textContent = L.length ? '(' + L.length + ')' : '';
    box.innerHTML = L.length ? '' : '<div class="empty"><b>Add music</b> (it is copied into Hall Media › Music).</div>';
    for (const m of L.filter(m => !f || m.name.toLowerCase().includes(f))) {
      const d = mediaRow(m); d.classList.toggle('on', !!(APP.state.music && APP.state.music.src === m.src));
      d.onclick = e => { if (iaClick(e, m)) return; const a = (e.target.closest('button') || {}).dataset?.a; if (a === 'rd') return mRd(m); if (a === 'set') return APP.change(t => { t.musicList.push(m); }); mCue(m); };
      d.ondblclick = e => { if (!e.target.closest('[data-a]')) mPlayNow(m); };
      box.appendChild(d);
    }
  }
  $('#muFind').oninput = drawMusic;
  $('#muAuto').checked = store.get('muAuto', true); $('#muAuto').onchange = () => store.set('muAuto', $('#muAuto').checked);
  $('#muClear').onclick = async () => { if (await ask('Clear the music set list?', 'The songs stay in Hall Media.', 'Clear')) APP.change(s => { s.musicList = []; }); };
  const mStep = (src, n) => { const L = APP.state.musicList || [], i = L.findIndex(m => m.src === src); return i < 0 ? null : L[i + n] || null; };
  $('#mpPlay').onclick = () => { if (!APP.state.music && APP.state.preview.music) return mPlayNow(APP.state.preview.music); mSet((m, t) => { if (m.paused) { m.paused = false; m.at = Date.now(); } else { m.paused = true; m.pos = t; m.at = Date.now(); } }); };
  $('#mpNext').onclick = () => { const m = APP.state.music, n = m && mStep(m.src, 1); if (n) mPlayNow(n); };
  $('#mpPrev').onclick = () => { const m = APP.state.music, n = m && mStep(m.src, -1); if (n) mPlayNow(n); else mSet(x => { x.pos = 0; x.at = Date.now(); }); };
  $('#mpFade').onclick = mFade;
  $('#mpLoop').onclick = () => mSet((m, t) => { m.loop = !m.loop; m.pos = t; m.at = Date.now(); });
  $('#mpVol').oninput = () => { const m = APP.state.music; if (m) iaSet(m.src, a => { a.vol = +$('#mpVol').value / 100; }); };
  $('#mpSeek').onchange = () => mSet(m => { m.pos = +$('#mpSeek').value / 1000 * (au.duration || 0); m.at = Date.now(); });
  // the sound follows the state (so the rundown, Take and the buttons all work the same way)
  function msync(s) {
    const m = s.music;
    if (!m) { if (!au.paused && !mFading) au.pause(); return; }
    if (au.dataset.src !== m.src) { au.dataset.src = m.src; au.src = m.src; APP.level(au, m.src); }
    au.loop = !!m.loop;
    if (!mFading) au.volume = Math.max(0, Math.min(1, m.vol == null ? 0.8 : m.vol));
    au.muted = !!(m.muted || (s.settings.mute || {}).all || (s.settings.mute || {}).music);
    let t = at(m); if (m.loop && au.duration) t %= au.duration;
    if (au.readyState && Math.abs(au.currentTime - t) > 0.8) try { au.currentTime = t; } catch (e) {}
    if (m.paused) au.pause(); else if (au.paused && !au.ended) au.play().catch(() => {});
  }
  au.onloadedmetadata = () => msync(APP.state);
  au.onended = () => {
    const m = APP.state.music; if (!m || m.loop) return;
    const n = $('#muAuto').checked && mStep(m.src, 1);
    if (n) mPlayNow(n); else APP.change(s => { s.music = null; });
  };
  setInterval(() => {
    const m = APP.state.music, d = au.duration || 0, t = m ? au.currentTime : 0;
    $('#mpName').textContent = m ? m.name : APP.state.preview.music ? 'Ready: ' + APP.state.preview.music.name : 'Nothing playing';
    $('#mpTime').textContent = fmt(t) + ' / ' + fmt(m ? d : 0);
    if (document.activeElement !== $('#mpSeek')) $('#mpSeek').value = m && d ? t / d * 1000 : 0;
    $('#mpPlay').innerHTML = `<i class="bi bi-${m && !m.paused ? 'pause' : 'play'}-fill"></i>`;
    $('#mpLoop').classList.toggle('active', !!(m && m.loop));
    if (document.activeElement !== $('#mpVol')) $('#mpVol').value = Math.round((m && m.vol != null ? m.vol : 0.8) * 100);
  }, 250);

  // ---------- announcement list: prepared announcements (click = form + Preview)
  const anRead = () => Object.fromEntries(Object.entries(anIds).map(([k, id]) => [k, $(id).value.trim()]));
  const anFill = f => Object.entries(anIds).forEach(([k, id]) => { $(id).value = f[k] && f[k] !== '-' ? f[k] : ''; anSaved[k] = $(id).value; store.set('announce', anSaved); });
  const anMain = f => ({ type: 'announce', fields: Object.fromEntries(Object.keys(anIds).map(k => [k, (f[k] || '').trim() || '-'])) });
  const anLabel = f => f.headline || f.kicker || 'Announcement';
  const anRd = f => { rdPush([{ label: anLabel(f), cue: { main: anMain(f) } }]); toast('Added to the rundown: ' + anLabel(f)); };
  $('#anSave').onclick = () => { const f = anRead(); if (!f.headline && !f.body) { toast('Write a headline first', 'info'); return; } APP.change(s => { s.annList.push(f); }); toast('Added to the announcement list'); };
  $('#anNew').onclick = () => { anFill({}); $('#anHead').focus(); };
  $('#anClear').onclick = async () => { if (await ask('Clear the announcement list?', '', 'Clear')) APP.change(s => { s.annList = []; }); };

  // ---------- stingers: 4 built in (the church's colours and logo), each can be the operator's own video; Try = Preview monitor
  const ST = ['Panels', 'Circle', 'Curtain', 'Flash'];
  const stVideos = () => allMedia.filter(i => i.folder === 'Stingers' && i.kind === 'video');
  function drawStingers(s) {
    const S = s.settings.st || { pick: 1, own: {} }, box = $('#stList'), vids = stVideos();
    const logo = APP.brand.stLogo ? 'gfx/logo/' + encodeURIComponent(APP.brand.stLogo) : '';
    const key = JSON.stringify([S, vids.map(v => v.name), logo]); if (box.dataset.key === key) return; box.dataset.key = key;
    box.innerHTML = '';
    ST.forEach((nm, i) => {
      const n = i + 1, own = (S.own || {})[n] || '';
      const d = document.createElement('div'); d.className = 'stg-card' + (S.pick === n ? ' on' : '');
      d.innerHTML = `<div class="stg-thumb s${n}"><i></i><i></i><i></i><b style="background-image:url('${logo}')"></b></div>
        <div class="form-check m-0"><input class="form-check-input" type="radio" name="stPick" id="stp${n}" ${S.pick === n ? 'checked' : ''}><label class="form-check-label" for="stp${n}"><b>${n}. ${own ? esc(own.split('/').pop()) : nm}</b></label></div>
        <select class="form-select form-select-sm"><option value="">Built in: ${nm}</option>${vids.map(v => `<option value="${esc(v.name)}" ${v.name === own ? 'selected' : ''}>${esc(v.file)}</option>`).join('')}</select>
        <div class="d-flex gap-1"><button class="btn btn-sm btn-outline-primary" data-a="try"><i class="bi bi-eye"></i> Try</button><button class="btn btn-sm btn-outline-secondary" data-a="def" ${own ? '' : 'disabled'}><i class="bi bi-arrow-counterclockwise"></i> Default</button></div>`;
      d.querySelector('input').onchange = () => APP.change(t => { t.settings.st.pick = n; });
      d.querySelector('select').onchange = e => APP.change(t => { t.settings.st.own = t.settings.st.own || {}; if (e.target.value) t.settings.st.own[n] = e.target.value; else delete t.settings.st.own[n]; });
      d.querySelector('[data-a=try]').onclick = () => APP.change(t => { t.fx = { kind: 'stinger', n, id: Date.now(), view: 'preview' }; });
      d.querySelector('[data-a=def]').onclick = () => APP.change(t => { if (t.settings.st.own) delete t.settings.st.own[n]; });
      box.appendChild(d);
    });
  }

  document.addEventListener('bgs', () => { drawVideos(); drawMusic(); drawStingers(APP.state); });
  if (allMedia.length) { drawVideos(); drawMusic(); }
  APP.onState(s => {
    msync(s); drawStingers(s);
    setRows($('#vdSet'), s.videoList || [], v => v.name, v => vPick(v), vRd, 'videoList', 'Add videos with + .');
    setRows($('#muSet'), s.musicList || [], m => m.name, m => mCue(m), mRd, 'musicList', 'Add songs with + .');
    setRows($('#anList'), s.annList || [], anLabel, f => { anFill(f); toPreview(anMain(f), true); }, anRd, 'annList', 'Write an announcement above, then <b>Add to the announcement list</b>.');
    $('#anCount').textContent = (s.annList || []).length ? '(' + s.annList.length + ')' : '';
    $$('#vdSet .it').forEach((d, i) => d.classList.toggle('on', !!(vLive(s) && s.videoList[i] && s.videoList[i].src === s.vplay.src)));
    $$('#muSet .it').forEach((d, i) => d.classList.toggle('on', !!(s.music && s.musicList[i] && s.musicList[i].src === s.music.src)));
    $$('#muList .it').forEach(d => d.classList.toggle('pv', !!(s.preview.music && d.title === s.preview.music.name)));
  });

  // ---------- Graphics: the church's full-screen graphics (Welcome, Countdown, Offering...). Their own words are the
  // defaults (read from the graphic); what the operator changes is kept in settings.gfx[graphic]. "" hides a line.
  const SCREENS = [['FS - Welcome', 'Welcome', 'door-open'], ['FS - Countdown', 'Countdown', 'stopwatch'], ['FS - Offering', 'Offering', 'gift'],
    ['FS - Prayer', 'Prayer', 'heart'], ['FS - Sermon', 'Sermon', 'mic'], ['FS - Be Right Back', 'Be right back', 'pause-circle'],
    ['FS - Thank You', 'Thank you', 'emoji-smile'], ['FS - After Stream', 'After service', 'box-arrow-right']];
  const SCLABEL = { kicker: 'Small line above', headline: 'Headline', title: 'Title', sub: 'Line under', subtitle: 'Line under', quote: 'Quote', qref: 'Quote reference',
    lacct: 'Label: account name', acct: 'Account name', lbsb: 'Label: BSB', bsb: 'BSB', laccno: 'Label: account no.', accno: 'Account no.', lref: 'Label: reference', ref: 'Reference',
    qrtext: 'Words under the QR code', qrsub: 'Second line under the QR code', qr: 'QR code picture', service: 'Service', detail: 'Details', left: 'Bottom left', right: 'Bottom right',
    min: 'Minutes', at: 'Or ends at (time, e.g. 10:55)', done: 'When it reaches 0', donekicker: 'Small line at 0', speaker: 'Speaker', verse: 'Verse', text: 'Words', name: 'Name',
    msg: 'Message', next: 'Up next', time: 'Time', url: 'Web address', social: 'Social media', icon: 'Picture', photo: 'Photo' };
  const scLabel = k => SCLABEL[k] || k.charAt(0).toUpperCase() + k.slice(1).replace(/([a-z])([A-Z])/g, '$1 $2');
  const scName = n => (SCREENS.find(x => x[0] === n) || [n, n.replace(/^FS - /, '')])[1];
  const scDef = {};
  let scSel = store.get('scSel', 'FS - Welcome');
  async function scLoad(name) {
    if (scDef[name]) return scDef[name];
    let html = '';
    try { html = await (await fetch(APP.overlay(name), { cache: 'no-store' })).text(); } catch (e) {}
    let fields = {};
    const m = html.match(/BRAND\.bind\((\{[\s\S]*?\})\);/);
    if (m) try { fields = JSON.parse(m[1]); } catch (e) {}
    if (name === 'FS - Countdown') fields = Object.assign({ min: '10', at: '', done: 'We are live!', donekicker: 'Welcome' }, fields);
    const imgs = [...new Set([...html.matchAll(/data-img="([^"]+)"/g)].map(x => x[1]))];
    return (scDef[name] = { fields, imgs });
  }
  function scSaved(s, name) { return ((s.settings.gfx || {})[name]) || {}; }
  // what goes to the graphic: the church's words with the operator's changes; pictures from Hall Media
  function scMain(name, st) {
    const d = scDef[name] || { fields: {}, imgs: [] }, sv = scSaved(st || APP.state, name), f = {};
    for (const k of Object.keys(d.fields)) { const v = sv[k] != null ? String(sv[k]).trim() : String(d.fields[k]); f[k] = v === '' ? '-' : v; }
    for (const k of d.imgs) { const v = sv[k] || ''; if (v === '-') f[k] = '-'; else if (v) f[k] = APP.media(v); }
    // the background: the graphic's own, one of the church's ("c:Golden Dawn"), or a Hall Media picture / video
    if (sv.bg) f.bg = sv.bg.startsWith('c:') ? sv.bg.slice(2) : APP.media(sv.bg);
    const m = { type: 'screen', name, label: scName(name), fields: f };
    if (name === 'FS - Countdown') {
      if (f.at === '-') delete f.at;
      if (!f.at) { m.min = Math.max(0.1, parseFloat(f.min) || 10); f.end = Date.now() + m.min * 60000; f.total = m.min * 60; }
    }
    return m;
  }
  // a countdown starts when it goes out (not when it was put in Preview)
  function liveMain(m) {
    m = clone(m);
    if (m && m.type === 'screen' && m.min && m.fields && !(m.fields.at && m.fields.at !== '-')) { m.fields.end = Date.now() + m.min * 60000; m.fields.total = m.min * 60; }
    if (m && m.type === 'own' && m.min) m.end = Date.now() + m.min * 60000;
    return m;
  }
  async function scPreview() { await scLoad(scSel); return toPreview(scMain(scSel)); }
  function scPics() { return allMedia.filter(i => i.kind === 'image'); }
  async function drawScreens() {
    $('#scPick').innerHTML = SCREENS.map(([n, label, ic]) => `<button class="btn btn-sm ${n === scSel ? 'btn-primary' : 'btn-outline-secondary'}" data-n="${esc(n)}"><i class="bi bi-${ic}"></i> ${esc(label)}</button>`).join('');
    $$('#scPick [data-n]').forEach(b => b.onclick = () => { scSel = b.dataset.n; store.set('scSel', scSel); drawScreens(); scPreview(); });
    const name = scSel, d = await scLoad(name);
    if (name !== scSel) return;
    const sv = scSaved(APP.state, name);
    $('#scTitle').textContent = scName(name);
    const box = $('#scFields');
    box.innerHTML = Object.keys(d.fields).map(k => `<label>${esc(scLabel(k))} <input class="form-control form-control-sm" data-k="${esc(k)}" placeholder="${esc(d.fields[k] ? 'Empty = hidden' : '')}" value="${esc(sv[k] != null ? sv[k] : d.fields[k])}"></label>`).join('')
      + d.imgs.map(k => `<label>${esc(scLabel(k))} <span class="d-flex gap-1"><select class="form-select form-select-sm" data-img="${esc(k)}">
          <option value="">The church's own${k === 'qr' ? ' (if it has one)' : ''}</option><option value="-">None</option>
          ${scPics().map(i => `<option value="${esc(i.name)}">${esc(i.name)}</option>`).join('')}</select>
          <button class="btn btn-sm btn-outline-secondary text-nowrap" data-addpic title="Bring in a picture (copied into Hall Media › Logos)"><i class="bi bi-plus-lg"></i> Add</button></span></label>`).join('');
    box.insertAdjacentHTML('afterbegin', `<label>Background <span class="d-flex gap-1"><select class="form-select form-select-sm" data-bg>
          <option value="">The graphic's own</option>
          <optgroup label="The church's">${churchBgs.map(n => `<option value="c:${esc(n)}">${esc(n)}</option>`).join('')}</optgroup>
          <optgroup label="Hall Media">${allMedia.filter(i => i.kind === 'image' || i.kind === 'video').map(i => `<option value="${esc(i.name)}">${i.kind === 'video' ? 'Video: ' : ''}${esc(i.name)}</option>`).join('')}</optgroup></select>
          <button class="btn btn-sm btn-outline-secondary text-nowrap" data-addbg title="Bring in a picture or video (copied into Hall Media › Backgrounds)"><i class="bi bi-plus-lg"></i> Add</button></span></label>`);
    { const sel = box.querySelector('[data-bg]'); sel.value = [...sel.options].some(o => o.value === (sv.bg || '')) ? (sv.bg || '') : ''; }
    d.imgs.forEach(k => { const sel = box.querySelector(`[data-img="${k}"]`); sel.value = [...sel.options].some(o => o.value === (sv[k] || '')) ? (sv[k] || '') : ''; });
    const put = (k, v) => APP.change(s => {
      s.settings.gfx = s.settings.gfx || {};
      const o = s.settings.gfx[name] = s.settings.gfx[name] || {};
      o[k] = v;
      // what is up now follows the change (a running countdown keeps its end time)
      const m = scMain(name, s);
      APP.everywhere(s, p => {
        if (!p.main || p.main.type !== 'screen' || p.main.name !== name) return;
        const old = p.main.fields || {}, n = clone(m);
        if (old.end && k !== 'min' && k !== 'at') { n.fields.end = old.end; n.fields.total = old.total; }
        p.main = n;
      });
    }, { raw: true });
    box.querySelectorAll('[data-k]').forEach(i => i.onchange = () => put(i.dataset.k, i.value.trim()));
    whenWrap(box.querySelector('[data-k="at"]'), 'time24');
    box.querySelectorAll('[data-k]').forEach(i => { if (/date|day/i.test(i.dataset.k)) whenWrap(i, 'datetime'); });
    box.querySelectorAll('[data-img]').forEach(i => i.onchange = () => put(i.dataset.img, i.value));
    box.querySelector('[data-bg]').onchange = e => put('bg', e.target.value);
    box.querySelector('[data-addbg]').onclick = async e => {
      e.preventDefault();
      const r = await APP.post('/__media/add?to=Backgrounds');
      if (r && r.added && r.added.length) { await loadBgs(); put('bg', r.added[0]); toast('Added ' + r.added[0].split('/').pop()); drawScreens(); }
    };
    box.querySelectorAll('[data-addpic]').forEach(b => b.onclick = async e => {
      e.preventDefault();
      const r = await APP.post('/__media/add?to=Logos');
      if (r && r.added && r.added.length) {
        await loadBgs();
        const sel = b.parentElement.querySelector('select'); put(sel.dataset.img, r.added[0]);
        toast('Added ' + r.added[0].split('/').pop()); drawScreens();
      }
    });
  }
  $('#scReset').onclick = async () => {
    const r = await Swal.fire({ icon: 'question', title: 'Back to the church\'s words?', text: scName(scSel) + ': your changes to this screen are removed.', showCancelButton: true, confirmButtonText: 'Yes, put them back' });
    if (!r.isConfirmed) return;
    await APP.change(s => { if (s.settings.gfx) delete s.settings.gfx[scSel]; });
    drawScreens();
  };
  $('#scRd').onclick = async () => { await scLoad(scSel); rdPush([{ label: scName(scSel), cue: { main: scMain(scSel) } }]); toast('Added to the rundown: ' + scName(scSel)); };
  document.addEventListener('bgs', () => drawScreens());
  drawScreens();

  // arrows / PgUp / PgDn / a clicker move what is on the hall screen: slides, the built-in Bible verse, or the song's line
  // (when the hall screen shows none of those: what is in Preview)
  const move = n => {
    const s = APP.state, pg = APP.now().main, pv = s.preview.main;
    if (pg && pg.type === 'slide') return step(n);
    if (pg && pg.type === 'bible' && pg.at) return verseStep(n);
    if (s.settings.lyrics !== 'ld' && s.live && (!pg || pg.type === 'lyrics')) return lineStep(n);
    if (pv && pv.type === 'slide') return step(n);
    if (pv && pv.type === 'bible' && pv.at) return verseStep(n);
    if (s.settings.lyrics !== 'ld' && s.live) return lineStep(n);
  };

  // ---------- Cameras: every camera live (multiview), layouts for the hall screen, and PTZ.
  // settings.cams (shared, so every screen finds the same camera): { id, name, dev, label, ptz: { brand, via, ip, port, addr, base } }.
  // A camera on the hall screen is a main item: { type: 'cam', layout, cams: [ids], pos, size, with: the content shown beside it }
  const LAYS = [['full', 'Full screen', 'fullscreen', 1], ['pip', 'Picture in picture', 'pip', 1], ['side', 'Camera + slides / words', 'layout-split', 1],
    ['two', 'Two cameras', 'columns', 2], ['quad', 'Multiview (4 cameras)', 'grid', 4]];
  const cams = () => APP.state.settings.cams || [];
  const hasPic = c => !!(c.dev || c.label || c.net);   // a PTZ camera can be control only (its picture goes to the mixer)
  const picCams = () => cams().filter(hasPic);
  let CL = Object.assign({ lay: 'full', slots: [], with: 'program', pos: 'br', size: 30 }, store.get('camLay', {}));
  let camSel = store.get('camSel', '');
  const camSave = () => store.set('camLay', CL);
  const camName = id => (cams().find(c => c.id === id) || {}).name || 'Camera';
  const camById = id => cams().find(c => c.id === id);
  // the cameras the layout uses: slot 1 is the camera picked in the multiview
  function camSlots() {
    const C = picCams(), n = (LAYS.find(l => l[0] === CL.lay) || LAYS[0])[3];
    if (camById(camSel)) CL.slots[0] = camSel;
    const out = [];
    for (let i = 0; i < n; i++) { let id = CL.slots[i]; if (!camById(id) || out.includes(id) && !CL.slots.includes(id)) id = (C.find(c => !out.includes(c.id)) || {}).id; if (id) out.push(id); }
    return out;
  }
  // what goes with the camera in Picture in picture / Camera + slides: what is on the hall screen now, or in Preview
  function camWith() {
    const s = APP.state; let m = CL.with === 'preview' ? s.preview.main : CL.with === 'program' ? s.program.main : null;
    if (m && m.type === 'cam') m = m.with || null;
    return clone(m);
  }
  const camMainOf = (lay, ids) => ({ type: 'cam', layout: lay, cams: ids, pos: CL.pos, size: CL.size, with: lay === 'pip' || lay === 'side' ? camWith() : null });
  function camPv() {
    if (!cams().length) { tab('cams'); toast('Add a camera first', 'info'); return null; }
    return toPreview(camMainOf(CL.lay, camSlots()));
  }
  // the picked camera full screen in Preview (Cameras page, V)
  function camPick() {
    const C = picCams(); if (!C.length) { tab('cams'); toast('Add a camera first', 'info'); return null; }
    return toPreview(camMainOf('full', [(camById(camSel) || C[0]).id]));
  }
  const camFull = (id, out) => APP.change(s => { const m = camMainOf('full', [id]); if (out) { s.program.main = m; s.program.words = true; } else s.preview.main = m; });

  // --- the multiview: every camera live; click = pick it (layouts, PTZ), double-click = out full screen
  let camKey = '';
  function drawCamMulti(s) {
    const box = $('#camMulti'), C = (s.settings.cams || []).filter(hasPic), plan = APP.mvPlan(C, s);
    const k = plan.g + '|' + plan.list.map(c => c ? c.id + c.dev + c.name + JSON.stringify(c.net || 0) : '-').join('|');
    if ($('#mvGridSel') && document.activeElement !== $('#mvGridSel')) $('#mvGridSel').value = plan.g;
    if (k !== camKey) {
      camKey = k;
      box.classList.toggle('fixed', plan.g !== 'auto');
      box.style.gridTemplateColumns = plan.g === 'auto' ? '' : `repeat(${plan.cols}, 1fr)`;
      box.innerHTML = C.length ? plan.list.map((c, i) => !c ? '<div class="camtile empty"></div>' : `<div class="camtile${plan.big && i === 0 ? ' big' : ''}" data-id="${c.id}" title="Click: pick this camera. Double-click: out full screen.">
          <video muted autoplay playsinline></video><span class="camtal"></span>
          <div class="camcap"><b>${C.indexOf(c) + 1}</b> ${esc(c.name)}${c.ptz && c.ptz.ip ? ' <i class="bi bi-joystick" title="PTZ"></i>' : ''}</div>
          <div class="cambtn"><button class="btn btn-sm btn-outline-light" data-a="pv" title="Full screen in Preview"><i class="bi bi-eye"></i></button><button class="btn btn-sm btn-danger" data-a="out" title="Full screen out now"><i class="bi bi-play-fill"></i></button></div>
        </div>`).join('')
        : '<div class="camnone"><i class="bi bi-camera-video-off"></i><b>No cameras yet</b><span>Press <b>Add a camera</b>: a USB camera, an HDMI / SDI capture card, NDI, or a network camera (RTSP, SRT).</span></div>';
      $$('#camMulti .camtile[data-id]').forEach(t => {
        const c = camById(t.dataset.id), v = t.querySelector('video');
        APP.camStream(c).then(st => { v.srcObject = st; v.play().catch(() => {}); }).catch(() => t.classList.add('off'));
      });
    }
    $$('#camMulti .camtile[data-id]').forEach(t => { const c = camById(t.dataset.id); if (c) APP.camLook(t, c); });
    const P = s.program.main, V = s.preview.main;
    $$('#camMulti .camtile[data-id]').forEach(t => {
      const id = t.dataset.id, on = !!(P && P.type === 'cam' && P.cams.includes(id)), pv = !!(V && V.type === 'cam' && V.cams.includes(id));
      t.classList.toggle('on', on); t.classList.toggle('pv', !on && pv); t.classList.toggle('sel', id === camSel);
      t.querySelector('.camtal').textContent = on ? 'LIVE' : pv ? 'PREVIEW' : '';
    });
  }
  // a camera that was not there (unplugged, still starting) is tried again every few seconds
  setInterval(() => $$('#camMulti .camtile.off').forEach(t => { const c = camById(t.dataset.id), v = t.querySelector('video'); APP.camStream(c).then(st => { t.classList.remove('off'); v.srcObject = st; v.play().catch(() => {}); }).catch(() => {}); }), 4000);
  $('#camMulti').onclick = e => {
    const t = e.target.closest('.camtile'); if (!t) return;
    const a = e.target.closest('[data-a]');
    if (a) return camFull(t.dataset.id, a.dataset.a === 'out');
    camSel = t.dataset.id; store.set('camSel', camSel); camSlots(); camSave(); drawCams(APP.state);
  };
  $('#camMulti').ondblclick = e => { const t = e.target.closest('.camtile'); if (t && !e.target.closest('[data-a]')) camFull(t.dataset.id, true); };

  // --- layouts
  $('#camLays').innerHTML = LAYS.map(([k, t, ic]) => `<button class="btn btn-sm btn-outline-secondary" data-l="${k}"><i class="bi bi-${ic}"></i> ${t}</button>`).join('');
  $('#camLays').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; CL.lay = b.dataset.l; camSave(); drawCams(APP.state); camPv(); };
  $('#camWith').onchange = () => { CL.with = $('#camWith').value; camSave(); camPv(); };
  $('#camPos').onchange = () => { CL.pos = $('#camPos').value; camSave(); camPv(); };
  $('#camSize').onchange = () => { CL.size = +$('#camSize').value; camSave(); camPv(); };
  $('#camSlots').onchange = e => { const sel = e.target.closest('select'); if (!sel) return; const i = +sel.dataset.i; CL.slots[i] = sel.value; if (i === 0) { camSel = sel.value; store.set('camSel', camSel); } camSave(); drawCams(APP.state); camPv(); };
  function drawCams(s) {
    drawCamMulti(s);
    $$('#camLays [data-l]').forEach(b => { b.classList.toggle('btn-primary', b.dataset.l === CL.lay); b.classList.toggle('btn-outline-secondary', b.dataset.l !== CL.lay); });
    const C = (s.settings.cams || []).filter(hasPic), ids = camSlots();
    $('#camSlots').innerHTML = ids.map((id, i) => `<label class="input-group input-group-sm w-auto"><span class="input-group-text">${ids.length > 1 ? 'Camera ' + (i + 1) : 'Camera'}</span><select class="form-select form-select-sm" data-i="${i}">${C.map(c => `<option value="${c.id}" ${c.id === id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`).join('');
    $('#camWithBox').style.display = CL.lay === 'pip' || CL.lay === 'side' ? 'flex' : 'none';
    $('#camPipBox').style.display = CL.lay === 'pip' ? 'flex' : 'none';
    $('#camWith').value = CL.with; $('#camPos').value = CL.pos; $('#camSize').value = CL.size;
    drawCamList(s); drawPtz();
  }

  // --- the cameras: add, change, remove
  async function camDevices() {
    if (!navigator.mediaDevices) return [];
    try { const st = await navigator.mediaDevices.getUserMedia({ video: true }); st.getTracks().forEach(t => t.stop()); } catch (e) {}
    return (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'videoinput');
  }
  // what kind of camera a video input is, from its name: USB cameras, capture cards (HDMI / SDI), NDI (NDI Tools turn an
  // NDI source into a webcam: Windows "NDI Webcam Input", Mac "NDI Virtual Input"), virtual cameras (OBS, vMix...)
  const CAMK = {
    usb: ['USB camera / webcam', 'webcam', 'A camera plugged into USB (PTZ cameras with USB too).'],
    capture: ['Capture card (HDMI / SDI)', 'display', 'A camera or video switcher through a capture card: Elgato Cam Link, Magewell, Blackmagic (DeckLink, UltraStudio, Web Presenter), AVerMedia and others.'],
    ndi: ['NDI (over the network)', 'broadcast', 'An NDI camera, computer or program on the network, with its sound. The free NDI Tools must be installed on this computer (ndi.video/tools).'],
    url: ['Network camera (RTSP, SRT, RTMP)', 'ethernet', 'An IP camera, an encoder or a phone app that streams on the network, with its sound. The address is in the camera\'s manual, for example <code>rtsp://192.168.1.50:554/stream1</code>. An SRT sender: <code>srt://0.0.0.0:9000?mode=listener</code> waits for it here.'],
    screen: ['A display of this computer', 'display-fill', 'Everything on one display, as a camera: a browser, a game, another program. It comes back by itself when the app starts.'],
    win: ['A window or browser tab', 'window', 'One program\'s window (Zoom, a browser, PowerPoint). Pick it after you press Add. It has to be picked again when the app is opened again.'],
    virtual: ['Virtual camera', 'window-stack', 'A program\'s output as a camera: OBS Virtual Camera, vMix Video, ManyCam, Camo…'],
  };
  const CAMKRE = [['ndi', /\bndi\b|newtek/i], ['capture', /hdmi|capture|cam ?link|elgato|magewell|blackmagic|decklink|ultrastudio|web presenter|avermedia|live gamer|sdi|usb3\.?0? video|uvc video|ezcap|aja|epiphan|j5create|video grabber/i],
    ['virtual', /virtual|obs|vmix|manycam|xsplit|snap camera|mmhmm|camo|epoccam|droidcam|iriun|nvidia broadcast|vcam/i], ['usb', /./]];
  const camKind = l => (CAMKRE.find(([, re]) => re.test(l || '')) || ['usb'])[0];
  const CAMRES = { '720': '720p', '1080': '1080p (Full HD)', '2160': '4K' };
  // Cameras page: every video input on this computer, its kind, a Test picture, Add
  let camDevList = [], camTest = null;
  async function drawCamDevs() {
    const box = $('#camDevs'); if (!box) return;
    camDevList = await camDevices();
    const C = cams(), used = d => C.filter(c => c.dev === d.deviceId || (d.label && c.label === d.label));
    box.innerHTML = camDevList.length ? camDevList.map((d, i) => { const k = camKind(d.label), u = used(d); return `<div class="adev" data-dev="${esc(d.deviceId)}"><i class="bi bi-${CAMK[k][1]}"></i><div class="flex-grow-1"><b>${esc(d.label || 'Camera ' + (i + 1))}</b><small>${esc(CAMK[k][0])}${u.length ? ' · in use: ' + esc(u.map(x => x.name).join(', ')) : ''}</small>
        <video class="camtest" muted playsinline ${camTest && camTest.dev === d.deviceId ? '' : 'hidden'}></video></div>
        <button class="btn btn-sm ${camTest && camTest.dev === d.deviceId ? 'btn-primary' : 'btn-outline-secondary'}" data-t="test" title="See its picture"><i class="bi bi-eye"></i> Test</button>
        <button class="btn btn-sm btn-outline-primary" data-t="add"><i class="bi bi-plus-lg"></i> Add</button></div>`; }).join('')
      : '<div class="hint">No cameras found. Plug in a USB camera or a capture card, or start NDI Webcam Input / a virtual camera; the list updates by itself.</div>';
    if (camTest) { const v = box.querySelector(`.adev[data-dev="${CSS.escape(camTest.dev)}"] video`); if (v) { v.srcObject = camTest.st; v.play().catch(() => {}); } }
  }
  const camTestOff = () => { if (camTest) { camTest.st.getTracks().forEach(t => t.stop()); camTest = null; } };
  $('#camDevs').onclick = async e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const d = camDevList.find(x => x.deviceId === b.closest('.adev').dataset.dev); if (!d) return;
    if (b.dataset.t === 'add') return camEdit(null, d);
    const was = camTest && camTest.dev; camTestOff();
    if (was !== d.deviceId) try { camTest = { dev: d.deviceId, st: await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: d.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } } }) }; } catch (e) { toast('That camera could not be opened (in use by another program, or unplugged?)', 'warning'); }
    drawCamDevs();
  };
  $('#camDevRef').onclick = drawCamDevs;
  $('#tabs button[data-tab="cams"]').addEventListener('click', drawCamDevs);
  $$('#tabs button[data-tab]').forEach(b => { if (b.dataset.tab !== 'cams') b.addEventListener('click', camTestOff); });
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', async () => {
    const before = new Set(camDevList.map(d => d.deviceId));
    const now = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'videoinput');
    const added = now.filter(d => !before.has(d.deviceId));
    if (before.size && added.length) toast('Camera plugged in: ' + added.map(d => d.label || 'a new camera').join(', '), 'info');
    camDevList = now;
    if ($('#t-cams').classList.contains('on')) drawCamDevs();
  });
  const PTZB = { '': 'Not a PTZ camera', fomako: 'FoMaKo', ptzoptics: 'PTZOptics', sony: 'Sony', other: 'Other brand' };
  const PTZV = { 'visca-raw': ['VISCA UDP (most cameras)', 1259], 'visca-tcp': ['VISCA TCP', 5678], 'visca-udp': ['VISCA over IP (Sony)', 52381], http: ['HTTP-CGI (PTZOptics-style)', 80] };
  const PTZBV = { fomako: 'visca-raw', ptzoptics: 'visca-raw', sony: 'visca-udp', other: 'visca-raw' };
  async function camEdit(c, pre) {
    if (c && c.net && c.net.guest) return IH.guestEdit(c.id);
    const devs = await camDevices(), p = (c && c.ptz) || {};
    const cur = pre || (c && devs.find(d => d.deviceId === c.dev || (d.label && d.label === c.label)));
    const kind0 = (c && c.kind) || (cur ? camKind(cur.label) : 'usb');
    const opt = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${Array.isArray(t) ? t[0] : t}</option>`).join('');
    const r = await Swal.fire({
      title: c ? 'Camera: ' + esc(c.name) : 'Add a camera', showCancelButton: true, confirmButtonText: c ? 'Save' : 'Add', reverseButtons: true, width: 560,
      html: `<div class="text-start camform">
        <label>Name <input id="ceName" class="form-control form-control-sm" value="${esc(c ? c.name : 'Cam ' + (cams().length + 1))}"></label>
        <label>Type <select id="ceKind" class="form-select form-select-sm">${Object.entries(CAMK).map(([k, v]) => `<option value="${k}" ${k === kind0 ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
        <p class="hint" id="ceKHelp"></p>
        <div id="ceNet" style="display:none"><div id="ceNdiBox"><label>NDI source</label><div class="input-group input-group-sm"><select id="ceNdi" class="form-select form-select-sm"></select><button type="button" class="btn btn-outline-secondary" id="ceNdiRe" title="Look again"><i class="bi bi-arrow-clockwise"></i></button></div></div>
          <label id="ceUrlBox">Address <input id="ceUrl" class="form-control form-control-sm" spellcheck="false" autocomplete="off" placeholder="rtsp://192.168.1.50:554/stream1" value="${esc((c && c.net && c.net.url) || '')}"></label><label id="ceScrBox">Display <select id="ceScr" class="form-select form-select-sm">${((out && out.displays) || []).map((d, i) => `<option value="${esc(d.name)}" ${c && c.net && c.net.screen === d.name ? 'selected' : ''}>${esc(d.name || 'Display ' + (i + 1))} · ${d.w}×${d.h}${d.main ? ' (this one)' : ''}</option>`).join('')}</select></label><p class="hint" id="ceNetMsg"></p></div>
        <div class="row g-2" id="ceLocal"><label class="col-8">Camera on this computer <select id="ceDev" class="form-select form-select-sm"></select></label>
          <label class="col-4">Picture size <select id="ceRes" class="form-select form-select-sm">${Object.entries(CAMRES).map(([k, t]) => `<option value="${k}" ${k === ((c && c.res) || '1080') ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
        <label>PTZ <select id="ceBrand" class="form-select form-select-sm">${opt(PTZB, p.brand || '')}</select></label>
        <div id="cePtz" class="row g-2">
          <label class="col-7">Controlled by <select id="ceVia" class="form-select form-select-sm">${opt(PTZV, p.via || 'visca-raw')}</select></label>
          <label class="col-5">VISCA address <input id="ceAddr" type="number" min="1" max="7" class="form-control form-control-sm" value="${p.addr || 1}"></label>
          <label class="col-7">IP address <input id="ceIp" class="form-control form-control-sm" placeholder="192.168.1.50" value="${esc(p.ip || '')}"></label>
          <label class="col-5">Port <input id="cePort" type="number" class="form-control form-control-sm" placeholder="${PTZV[p.via || 'visca-raw'][1]}" value="${p.port || ''}"></label>
          <label class="col-7">Preset 1 is the camera's <select id="ceBase" class="form-select form-select-sm"><option value="1" ${p.base !== 0 ? 'selected' : ''}>memory 1 (FoMaKo, PTZOptics, most joysticks)</option><option value="0" ${p.base === 0 ? 'selected' : ''}>memory 0 (Sony)</option></select></label>
          <label class="col-5">Cam number on your controller <input id="ceCtl" type="number" min="1" max="99" class="form-control form-control-sm" value="${p.ctl || (cams().filter(x => x.ptz && x.id !== (c && c.id)).length + 1)}"></label>
          <p class="hint col-12 m-0">Use the same way in as your camera controller (a FoMaKo joystick: VISCA UDP, 1259). The app and the controller can both drive the camera: a preset saved on one is called by the same number on the other, and Cam 1, Cam 2… here are the controller's camera keys.</p>
        </div></div>`,
      didOpen: () => {
        // the cameras of the type picked first, then the others; a camera added before but not plugged in now stays
        const fill = () => {
          const k = $('#ceKind').value, mine = devs.filter(d => camKind(d.label) === k), rest = devs.filter(d => camKind(d.label) !== k);
          const o = (d, i) => `<option value="${esc(d.deviceId)}" data-l="${esc(d.label)}" ${cur && d.deviceId === cur.deviceId ? 'selected' : ''}>${esc(d.label || 'Camera ' + (i + 1))}</option>`;
          $('#ceDev').innerHTML = (mine.length ? mine.map(o).join('') : `<option disabled>No ${CAMK[k][0].toLowerCase()} found</option>`)
            + (rest.length ? '<optgroup label="Other cameras on this computer">' + rest.map(o).join('') + '</optgroup>' : '')
            + '<option value="" data-l="">No picture here (PTZ control only)</option>'
            + (c && c.label && !cur ? `<option value="${esc(c.dev)}" data-l="${esc(c.label)}" selected>${esc(c.label)} (not plugged in now)</option>` : '');
          if ($('#ceDev').selectedOptions[0] && $('#ceDev').selectedOptions[0].disabled) $('#ceDev').selectedIndex = [...$('#ceDev').options].findIndex(x => !x.disabled);
          $('#ceKHelp').innerHTML = CAMK[k][2];
          const net = ['ndi', 'url', 'screen', 'win'].includes(k); $('#ceScrBox').style.display = k === 'screen' ? '' : 'none'; $('#ceNet').style.display = net ? '' : 'none'; $('#ceLocal').style.display = net ? 'none' : '';
          $('#ceNdiBox').style.display = k === 'ndi' ? '' : 'none'; $('#ceUrlBox').style.display = k === 'url' ? '' : 'none'; $('#ceNetMsg').textContent = '';
          if (k === 'ndi') ndiFill();
        };
        const ndiFill = async () => {
          const was = (c && c.net && c.net.ndi) || $('#ceNdi').value; $('#ceNdi').innerHTML = '<option value="">Looking on the network…</option>';
          let j = {}; try { j = await (await fetch('/__ndi', { cache: 'no-store' })).json(); } catch (e) {}
          if (!$('#ceNdi')) return;
          const L = j.sources || []; if (was && !L.includes(was)) L.unshift(was);
          $('#ceNdi').innerHTML = L.length ? L.map(n => `<option ${n === was ? 'selected' : ''}>${esc(n)}</option>`).join('') : '<option value="">No NDI source found</option>';
          $('#ceNetMsg').textContent = j.found === false ? j.error || 'NDI is not on this computer.' : L.length ? '' : 'Is the source on, and on the same network? Look again in a few seconds.';
        };
        $('#ceNdiRe').onclick = ndiFill;
        $('#ceKind').onchange = fill; fill();
        const sync = () => { $('#cePtz').style.display = $('#ceBrand').value ? '' : 'none'; $('#cePort').placeholder = PTZV[$('#ceVia').value][1]; };
        $('#ceBrand').onchange = () => { const b = $('#ceBrand').value; if (PTZBV[b]) $('#ceVia').value = PTZBV[b]; if (b) $('#ceBase').value = b === 'sony' ? '0' : '1'; sync(); };
        $('#ceVia').onchange = sync; sync();
      },
      preConfirm: () => {
        const o = $('#ceDev').selectedOptions[0], brand = $('#ceBrand').value, ip = $('#ceIp').value.trim();
        const k = $('#ceKind').value, net = k === 'ndi' ? { ndi: $('#ceNdi').value } : k === 'url' ? { url: $('#ceUrl').value.trim() } : k === 'screen' ? { screen: $('#ceScr').value } : k === 'win' ? { win: (c && c.net && c.net.win) || 'w' + Date.now().toString(36) } : null;
        if (k === 'screen' && !net.screen) { Swal.showValidationMessage('No display was found'); return false; }
        if (net && k === 'ndi' && !net.ndi) { Swal.showValidationMessage('Pick the NDI source'); return false; }
        if (net && k === 'url' && !/^(rtsps?|srt|rtmps?|https?|udp|rtp):\/\/\S+$/i.test(net.url)) { Swal.showValidationMessage('The address starts with rtsp://, srt://, rtmp:// or http://'); return false; }
        if (brand && ip && !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) { Swal.showValidationMessage('Type the camera\'s IP address, like 192.168.1.50'); return false; }
        return { name: $('#ceName').value.trim() || 'Camera', net: net || undefined, dev: net ? '' : o ? o.value : '', label: net ? '' : o ? o.dataset.l || '' : '', kind: $('#ceKind').value, res: $('#ceRes').value,
          ptz: brand ? { brand, via: $('#ceVia').value, ip, port: +$('#cePort').value || 0, addr: +$('#ceAddr').value || 1, base: +$('#ceBase').value, ctl: +$('#ceCtl').value || 1, names: (p && p.names) || {} } : null };
      },
    });
    if (!r.isConfirmed) return;
    const id = c ? c.id : 'c' + Date.now().toString(36);
    await APP.change(s => { s.settings.cams = s.settings.cams || []; const i = s.settings.cams.findIndex(x => x.id === id); const v = Object.assign({ id }, i >= 0 && s.settings.cams[i].look ? { look: s.settings.cams[i].look } : {}, r.value); if (i >= 0) s.settings.cams[i] = v; else s.settings.cams.push(v); });
    if (r.value.net && r.value.net.win && IH.winPick) IH.winPick(id);
    if (!c) { camSel = id; store.set('camSel', id); }
    drawCams(APP.state);
  }
  function drawCamList(s) {
    const C = s.settings.cams || [];
    $('#camList').innerHTML = C.map((c, i) => `<div class="camrow${c.id === camSel ? ' sel' : ''}" data-id="${c.id}"><b>${i + 1}</b><i class="bi bi-${(CAMK[c.kind || camKind(c.label)] || CAMK.usb)[1]}"></i><div class="flex-grow-1"><div>${esc(c.name)}</div><small class="text-body-secondary">${esc(c.net ? (c.net.guest ? 'Remote guest' : c.net.win ? 'A window of this computer' : c.net.screen ? 'Display: ' + c.net.screen : c.net.ndi ? 'NDI: ' + c.net.ndi : String(c.net.url).replace(/\/\/[^@/]*@/, '//')) : c.label || 'the computer\'s camera')}<span class="netst"></span>${c.ptz ? ' · PTZ ' + esc(PTZB[c.ptz.brand] || '') + (c.ptz.ip ? ' ' + esc(c.ptz.ip) : ' (no IP yet)') : ''}</small></div>
      <button class="btn btn-sm btn-outline-secondary" data-a="up" title="Move up" ${i ? '' : 'disabled'}><i class="bi bi-arrow-up"></i></button>
      <button class="btn btn-sm btn-outline-secondary" data-a="look" title="Picture: colour, crop, mirror, green screen"><i class="bi bi-sliders"></i> Picture</button>
      <button class="btn btn-sm btn-outline-secondary" data-a="edit" title="Settings"><i class="bi bi-gear"></i></button>
      <button class="btn btn-sm btn-outline-danger" data-a="del" title="Remove"><i class="bi bi-trash"></i></button></div>`).join('');
  }
  $('#camAdd').onclick = () => camEdit(null);
  $('#camList').onclick = async e => {
    const row = e.target.closest('.camrow'), b = e.target.closest('[data-a]');
    if (row && !b) { camSel = row.dataset.id; store.set('camSel', camSel); return drawCams(APP.state); }
    if (!b) return;
    const id = b.closest('.camrow').dataset.id, c = camById(id);
    if (b.dataset.a === 'edit') return camEdit(c);
    if (b.dataset.a === 'look') return window.IH.camPicture(id);
    if (b.dataset.a === 'up') return APP.change(s => { const L = s.settings.cams, i = L.findIndex(x => x.id === id); if (i > 0) L.splice(i - 1, 0, L.splice(i, 1)[0]); });
    if (b.dataset.a === 'del' && await ask('Remove ' + c.name + '?', 'It comes off the hall screen if it is up.', 'Remove'))
      APP.change(s => { s.settings.cams = s.settings.cams.filter(x => x.id !== id); APP.everywhere(s, p => { const m = p.main; if (m && m.type === 'cam' && m.cams.includes(id)) p.main = null; }); }, { raw: true });
  };

  // --- PTZ: the picked camera; hold an arrow / zoom, recall or save presets 1-8 (sent by the app to the camera, ptz.rs)
  const hx = n => ('0' + Math.max(0, Math.min(255, n)).toString(16)).slice(-2);
  const DIRS = { ul: ['01', '01', 'leftup'], u: ['03', '01', 'up'], ur: ['02', '01', 'rightup'], l: ['01', '03', 'left'], r: ['02', '03', 'right'], dl: ['01', '02', 'leftdown'], d: ['03', '02', 'down'], dr: ['02', '02', 'rightdown'] };
  let ptzSpeed = store.get('ptzSpeed', 5), ptzSaving = false, ptzErr = 0;
  async function ptzSend(c, body) {
    const p = c.ptz, r = await APP.post('/__ptz', Object.assign({ proto: p.via, ip: p.ip, port: p.port || PTZV[p.via][1] }, body));
    if (r && r.error && Date.now() - ptzErr > 4000) { ptzErr = Date.now(); toast(c.name + ': ' + r.error, 'warning'); }
  }
  const visca = (c, h) => ptzSend(c, { hex: hx(0x80 + Math.min(7, Math.max(1, c.ptz.addr || 1))) + h });
  const cgi = (c, q) => ptzSend(c, { path: '/cgi-bin/ptzctrl.cgi?ptzcmd&' + q });
  const panSp = s => Math.round(1 + (s - 1) * 23 / 9), tiltSp = s => Math.round(1 + (s - 1) * 19 / 9), zoomSp = s => Math.round((s - 1) * 7 / 9);
  const PTZ = {
    move: (c, d) => c.ptz.via === 'http' ? cgi(c, DIRS[d][2] + '&' + panSp(ptzSpeed) + '&' + tiltSp(ptzSpeed)) : visca(c, '010601' + hx(panSp(ptzSpeed)) + hx(tiltSp(ptzSpeed)) + DIRS[d][0] + DIRS[d][1] + 'ff'),
    stop: c => c.ptz.via === 'http' ? cgi(c, 'ptzstop&0&0') : visca(c, '01060101010303ff'),
    home: c => c.ptz.via === 'http' ? cgi(c, 'home') : visca(c, '010604ff'),
    zoom: (c, z) => c.ptz.via === 'http' ? cgi(c, z === 'stop' ? 'zoomstop&0' : (z === 'in' ? 'zoomin&' : 'zoomout&') + zoomSp(ptzSpeed)) : visca(c, '010407' + (z === 'stop' ? '00' : hx((z === 'in' ? 0x20 : 0x30) + zoomSp(ptzSpeed))) + 'ff'),
    focus: c => c.ptz.via === 'http' ? cgi(c, 'focusstop&0') : visca(c, '01043802ff'),
    preset: (c, n, set) => { const m = n - 1 + (c.ptz.base === 0 ? 0 : 1); return c.ptz.via === 'http' ? cgi(c, (set ? 'posset&' : 'poscall&') + m) : visca(c, '01043f' + (set ? '01' : '02') + hx(m) + 'ff'); },
  };
  const isPtz = c => !!(c && c.ptz && c.ptz.ip);
  // the PTZ cameras in the controller's order: Cam 1, Cam 2... (the number set in the camera's settings)
  const ptzList = () => cams().filter(isPtz).sort((a, b) => (a.ptz.ctl || 99) - (b.ptz.ctl || 99));
  const ptzCam = () => { const c = camById(camSel); return isPtz(c) ? c : ptzList()[0] || null; };
  const ptzPick = id => { camSel = id; store.set('camSel', camSel); drawCams(APP.state); };
  $('#ptzCams').onclick = e => { const b = e.target.closest('[data-id]'); if (b) ptzPick(b.dataset.id); };
  // a preset, like pressing it on the controller; Save first keeps the position there (and a name for it, here only)
  async function ptzPreset(n) {
    const c = ptzCam(); if (!c || !(n >= 0 && n <= 254)) return;
    if (!ptzSaving) { PTZ.preset(c, n, false); ptzLast = n; return drawPtzPre(); }
    ptzSaving = false; $('#ptzSave').classList.remove('active');
    await PTZ.preset(c, n, true);
    const old = (c.ptz.names || {})[n] || '';
    const name = await askText('Saved on preset ' + n + '. Its name (if you like)', old);
    if (name != null) await APP.change(s => { const x = s.settings.cams.find(y => y.id === c.id); x.ptz.names = x.ptz.names || {}; if (name.trim()) x.ptz.names[n] = name.trim(); else delete x.ptz.names[n]; });
    toast('Saved on ' + n, 'success'); drawPtzPre();
  }
  let ptzLiveId = '', ptzLast = 0;
  function drawPtzPre() {
    const c = ptzCam(), el = $('#ptzPre'); if (!c || !el) return;
    const N = c.ptz.names || {};
    el.innerHTML = Array.from({ length: 16 }, (_, i) => i + 1).map(n => `<button class="btn btn-sm ${n === ptzLast ? 'btn-primary' : 'btn-outline-secondary'}" data-p="${n}" title="${N[n] ? esc(N[n]) + ' · ' : ''}Preset ${n}"><b>${n}</b>${N[n] ? '<small>' + esc(N[n]) + '</small>' : ''}</button>`).join('');
  }
  function drawPtz() {
    const c = ptzCam(), box = $('#ptzBox'), P = ptzList();
    $('#ptzCams').innerHTML = P.map(x => `<button class="btn ${c && x.id === c.id ? 'btn-primary' : 'btn-outline-secondary'}" data-id="${x.id}"><b>Cam ${x.ptz.ctl || ''}</b> <small>${esc(x.name)}</small></button>`).join('');
    const lv = $('.ptzlive video');
    if ((c ? c.id : '') !== ptzLiveId) { ptzLiveId = c ? c.id : ''; lv.srcObject = null; if (c && c.dev) APP.camStream(c).then(st => { if (ptzLiveId === c.id) { lv.srcObject = st; lv.play().catch(() => {}); } }).catch(() => {}); }
    $('.ptzlive').style.display = c && c.dev ? '' : 'none';
    $('#ptzName').textContent = c ? c.name : '';
    if (!c) { box.innerHTML = '<p class="hint">No PTZ camera yet. On the Cameras page, open a camera\'s <i class="bi bi-gear"></i> and give its PTZ brand and IP address.</p>'; box.dataset.id = ''; return; }
    if (box.dataset.id === c.id) return drawPtzPre();
    box.dataset.id = c.id; ptzLast = 0;
    const pad = [['ul', 'arrow-up-left'], ['u', 'arrow-up'], ['ur', 'arrow-up-right'], ['l', 'arrow-left'], ['h', 'house'], ['r', 'arrow-right'], ['dl', 'arrow-down-left'], ['d', 'arrow-down'], ['dr', 'arrow-down-right']];
    box.innerHTML = `<div class="ptzwrap"><div class="ptzpad">${pad.map(([d, ic]) => `<button class="btn btn-outline-secondary" data-d="${d}" title="${d === 'h' ? 'Home (H)' : 'Hold to move (arrow keys)'}"><i class="bi bi-${ic}"></i></button>`).join('')}</div>
      <div class="ptzside"><div class="btn-group-vertical"><button class="btn btn-outline-secondary" data-z="in" title="Hold to zoom in (+)"><i class="bi bi-zoom-in"></i></button><button class="btn btn-outline-secondary" data-z="out" title="Hold to zoom out (-)"><i class="bi bi-zoom-out"></i></button></div>
      <button class="btn btn-sm btn-outline-secondary mt-2" id="ptzFocus" title="Auto focus"><i class="bi bi-bullseye"></i> AF</button></div></div>
      <label class="d-flex align-items-center gap-2 mt-2 small">Speed <input id="ptzSpeed" type="range" min="1" max="10" class="form-range" value="${ptzSpeed}"></label>
      <div class="d-flex align-items-center gap-2 mt-2"><b class="small">Presets</b>
        <button class="btn btn-sm btn-outline-warning" id="ptzSave" title="Save the camera's position: press this, then a preset">Save</button>
        <span class="input-group input-group-sm w-auto ms-auto"><input id="ptzNum" type="number" min="0" max="254" class="form-control" placeholder="any number" style="width:110px"><button class="btn btn-outline-secondary" id="ptzGo">Go</button></span></div>
      <div class="ptzpre mt-2" id="ptzPre"></div>`;
    drawPtzPre();
    const hold = (el, go, stop) => { el.onpointerdown = e => { el.setPointerCapture(e.pointerId); go(); }; el.onpointerup = el.onpointercancel = () => stop(); };
    box.querySelectorAll('[data-d]').forEach(b => b.dataset.d === 'h' ? b.onclick = () => PTZ.home(ptzCam()) : hold(b, () => PTZ.move(ptzCam(), b.dataset.d), () => PTZ.stop(ptzCam())));
    box.querySelectorAll('[data-z]').forEach(b => hold(b, () => PTZ.zoom(ptzCam(), b.dataset.z), () => PTZ.zoom(ptzCam(), 'stop')));
    $('#ptzFocus').onclick = () => PTZ.focus(ptzCam());
    $('#ptzSpeed').oninput = () => { ptzSpeed = +$('#ptzSpeed').value; store.set('ptzSpeed', ptzSpeed); };
    $('#ptzSave').onclick = () => { ptzSaving = !ptzSaving; $('#ptzSave').classList.toggle('active', ptzSaving); if (ptzSaving) toast('Now press the preset to save this position on', 'info'); };
    $('#ptzPre').onclick = e => { const b = e.target.closest('[data-p]'); if (b) ptzPreset(+b.dataset.p); };
    $('#ptzGo').onclick = () => { const n = +$('#ptzNum').value; if ($('#ptzNum').value !== '' && n >= 0 && n <= 254) ptzPreset(n); };
    $('#ptzNum').onkeydown = e => { if (e.key === 'Enter') { e.stopPropagation(); $('#ptzGo').click(); } };
  }
  // keys while the PTZ page is open, like the controller: arrows move (hold), + / - zoom (hold), H home, 1-9 preset,
  // S save, [ and ] the previous / next camera, Shift + 1-9 Cam 1-9
  const ptzHeld = {};
  const ptzKeyOn = e => $('#t-ptz').classList.contains('on') && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) && !document.querySelector('.swal2-container');
  const PTZK = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r' };
  addEventListener('keydown', e => {
    if (!ptzKeyOn(e)) return;
    const c = ptzCam(); if (!c) return;
    const k = e.key, dg = /^Digit([0-9])$/.exec(e.code) || /^Numpad([0-9])$/.exec(e.code);
    let done = true;
    if (PTZK[k]) { if (!e.repeat) { ptzHeld[k] = 1; PTZ.move(c, PTZK[k]); } }
    else if (k === '+' || k === '=' || k === '-' || k === '_') { if (!e.repeat) { ptzHeld[k] = 1; PTZ.zoom(c, k === '-' || k === '_' ? 'out' : 'in'); } }
    else if (k === 'h' || k === 'H') PTZ.home(c);
    else if (k === 's' || k === 'S') $('#ptzSave').click();
    else if (k === '[' || k === ']') { const L = ptzList(), i = L.findIndex(x => x.id === c.id); if (L.length) ptzPick(L[(i + (k === ']' ? 1 : -1) + L.length) % L.length].id); }
    else if (dg && e.shiftKey) { const x = ptzList().find(y => y.ptz.ctl === +dg[1]); if (x) ptzPick(x.id); }
    else if (dg && +dg[1] > 0) ptzPreset(+dg[1]);
    else done = false;
    if (done) { e.preventDefault(); e.stopImmediatePropagation(); }
  });
  addEventListener('keyup', e => {
    if (!ptzHeld[e.key]) return; delete ptzHeld[e.key];
    const c = ptzCam(); if (!c) return;
    if (PTZK[e.key]) PTZ.stop(c); else PTZ.zoom(c, 'stop');
  });
  const camTabOn = () => ['cams', 'mview', 'ptz', 'layouts'].some(t => $('#t-' + t).classList.contains('on'));
  APP.onState(s => { if (camTabOn()) drawCams(s); });
  ['cams', 'mview', 'ptz'].forEach(t => $(`#tabs button[data-tab="${t}"]`).addEventListener('click', () => { camFold(false); drawCams(APP.state); }));
  $('#tabs button[data-tab="layouts"]').addEventListener('click', () => drawCams(APP.state));
  // the Cameras menu folds away its Multiview and PTZ
  const camFold = f => { if (f == null) f = !$('#camGrp').classList.contains('folded'); $('#camGrp').classList.toggle('folded', f); store.set('camFold', f); };
  $('#camGrp .fold').onclick = e => { e.stopPropagation(); camFold(); };
  camFold(store.get('camFold', false) && !['mview', 'ptz'].some(t => $('#t-' + t).classList.contains('on')));
  if (camTabOn()) drawCams(APP.state);
  // Multiview in its own window, to drag onto another monitor (the app makes it; in a browser, a pop-up)
  $('#mvGridSel').innerHTML = APP.MVGRIDS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  $('#mvGridSel').onchange = () => APP.change(s => { s.settings.mv = Object.assign({}, s.settings.mv, { grid: $('#mvGridSel').value }); });
  $('#mvPop').onclick = async () => { const r = await APP.post('/__multiview'); if (!r || !r.ok) window.open('multiview.html', 'ihmultiview', 'width=1280,height=720'); };

  // ---------- Audio: the sound coming into this computer (the mixer's feed, a USB audio interface, a microphone, a
  // capture card's sound): a live meter for each, and a warning everywhere when one that is watched goes quiet.
  // settings.audio = { inputs: [{ id, name, dev, label, watch }], quietDb, quietSec, out }. Measured here only (the
  // Control window); nothing is played out unless Listen is on.
  const AUD = () => Object.assign({ inputs: [], quietDb: -50, quietSec: 10, out: '' }, APP.state.settings.audio || {});
  const audSet = fn => APP.change(s => { s.settings.audio = Object.assign({ inputs: [], quietDb: -50, quietSec: 10, out: '' }, s.settings.audio || {}); fn(s.settings.audio); });
  const audS = {};          // id -> { key, stream, an, buf, db, peak, quiet (since), alert, err, el (listen) }
  let audCtx = null;
  const audCtxOn = () => { audCtx = audCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audCtx.state === 'suspended') audCtx.resume().catch(() => {}); return audCtx; };
  // the meters need sound to be allowed: the app allows it from the start; in a browser, after the first click
  addEventListener('pointerdown', () => { if (audCtx && audCtx.state === 'suspended') audCtx.resume().catch(() => {}); }, true);
  async function audOpen(inp) {
    const key = inp.dev + '|' + inp.label + '|' + (inp.ch || 0);
    if (audS[inp.id] && audS[inp.id].key === key) return;
    audClose(inp.id);
    const o = audS[inp.id] = { key, db: -100, peak: -100, quiet: Date.now(), alert: false };
    try {
      if (String(inp.dev || '').startsWith('net:')) {        // the sound of a network camera
        const ctx = audCtxOn(), n = o.net = APP.netSound(ctx, inp.dev.slice(4)), ds = ctx.createMediaStreamDestination(); o.src = n.node; o.src.connect(ds); o.stream = ds.stream;
        o.an = ctx.createAnalyser(); o.an.fftSize = 2048; o.buf = new Float32Array(o.an.fftSize); o.src.connect(o.an); return;
      }
      const devs = await navigator.mediaDevices.enumerateDevices();
      const d = devs.find(x => x.kind === 'audioinput' && x.deviceId === inp.dev) || devs.find(x => x.kind === 'audioinput' && x.label && x.label === inp.label);
      const a = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };   // the real level, not "cleaned up"
      if (d) a.deviceId = { exact: d.deviceId }; else if (inp.dev) a.deviceId = inp.dev;
      if (inp.ch) a.channelCount = { ideal: Math.max(2, inp.ch, 32) };     // a multi-channel interface: all its channels
      const st = await navigator.mediaDevices.getUserMedia({ audio: a, video: false });
      if (audS[inp.id] !== o) { st.getTracks().forEach(t => t.stop()); return; }
      const ctx = audCtxOn();
      o.stream = st; o.src = ctx.createMediaStreamSource(st); o.an = ctx.createAnalyser(); o.an.fftSize = 2048; o.buf = new Float32Array(o.an.fftSize);
      // one channel of it, or all of them mixed
      const n = (st.getAudioTracks()[0].getSettings() || {}).channelCount || o.src.channelCount || 2;
      if (inp.ch && inp.ch <= n) { o.split = ctx.createChannelSplitter(n); o.src.connect(o.split); o.split.connect(o.an, inp.ch - 1); }
      else { o.src.connect(o.an); if (inp.ch) o.noCh = n; }
      st.getAudioTracks().forEach(t => t.onended = () => { o.err = true; });
    } catch (e) { o.err = true; o.why = e && e.name; }
  }
  function audClose(id) {
    const o = audS[id]; if (!o) return;
    try { if (o.el) { o.el.pause(); o.el.srcObject = null; } if (o.src) o.src.disconnect(); if (o.split) o.split.disconnect(); if (o.stream) o.stream.getTracks().forEach(t => t.stop()); if (o.net) o.net.close(); } catch (e) {}
    delete audS[id];
  }
  function audSync(s) {
    const L = ((s.settings.audio || {}).inputs) || [];
    L.forEach(audOpen);
    Object.keys(audS).forEach(id => { if (!L.find(x => x.id === id)) audClose(id); });
  }
  APP.onState(audSync);
  // a device that was unplugged and came back: open it again
  setInterval(() => AUD().inputs.forEach(i => { const o = audS[i.id]; if (o && o.err) { audClose(i.id); audOpen(i); } }), 5000);

  // measure ten times a second: the level (dB), a peak that falls back slowly, how long it has been quiet
  const audDb = o => { o.an.getFloatTimeDomainData(o.buf); let sum = 0, pk = 0; for (const v of o.buf) { sum += v * v; const a = Math.abs(v); if (a > pk) pk = a; } return [Math.max(-100, 10 * Math.log10(sum / o.buf.length || 1e-10)), Math.max(-100, 20 * Math.log10(pk || 1e-10))]; };
  const audFmt = ms => { const t = Math.round(ms / 1000); return t < 60 ? t + ' s' : Math.floor(t / 60) + ' min ' + (t % 60) + ' s'; };
  function audState(inp) {
    const o = audS[inp.id], A = AUD();
    if (!o || o.err || !o.an) return { k: 'err', text: !o || !o.err ? 'Starting…' : o.why === 'NotAllowedError' ? 'Not allowed (microphone access)' : o.why === 'NotReadableError' ? 'In use by another program' : 'Not found: plugged in?' };
    if (audCtx && audCtx.state !== 'running') return { k: 'err', text: 'Click anywhere to start the meter' };
    const q = o.quiet ? Date.now() - o.quiet : 0;
    if (!inp.watch) return { k: o.db > A.quietDb ? 'ok' : 'idle', text: o.db > A.quietDb ? 'Sound' : 'Quiet (not watched)' };
    if (o.alert) return { k: 'alert', text: 'NO SOUND for ' + audFmt(q) };
    if (o.quiet && q > 1500) return { k: 'quiet', text: 'Quiet ' + audFmt(q) };
    return { k: 'ok', text: 'Sound' };
  }
  setInterval(() => {
    const A = AUD();
    for (const inp of A.inputs) {
      const o = audS[inp.id]; if (!o || !o.an || !audCtx || audCtx.state !== 'running') continue;
      const [rms, pk] = audDb(o);
      o.db = rms; o.peak = Math.max(pk, o.peak - 1.5);
      if (rms > A.quietDb) { if (o.alert) { o.alert = false; toast('Sound is back: ' + inp.name, 'success'); } o.quiet = 0; }
      else if (!o.quiet) o.quiet = Date.now();
      if (inp.watch && o.quiet && !o.alert && Date.now() - o.quiet >= A.quietSec * 1000) { o.alert = true; toast('No sound from ' + inp.name + ' for ' + A.quietSec + ' s', 'error'); }
      if (!inp.watch) o.alert = false;
    }
    audDraw();
  }, 100);

  // the meter: -60 dB .. 0 dB; green, then yellow from -18, red from -6; the peak as a line
  const audPct = db => Math.max(0, Math.min(100, (db + 60) / 60 * 100));
  const audMeter = () => '<div class="ameter"><i class="lv"></i><b class="pk"></b><span class="qz"></span></div>';
  function audMeterSet(el, o, A) {
    if (!el) return;
    el.querySelector('.lv').style.width = (o && o.an ? audPct(o.db) : 0) + '%';
    el.querySelector('.pk').style.left = (o && o.an ? audPct(o.peak) : 0) + '%';
    el.querySelector('.qz').style.left = audPct(A.quietDb) + '%';
  }
  function audDraw() {
    const A = AUD(), watched = A.inputs.filter(i => i.watch), bad = watched.filter(i => audS[i.id] && audS[i.id].alert);
    // the top bar: every watched input, and red when one has no sound
    const chip = $('#audChip');
    if (chip) {
      chip.style.display = A.inputs.length ? '' : 'none';
      chip.className = 'audchip' + (bad.length ? ' alert' : watched.some(i => audState(i).k === 'quiet') ? ' quiet' : '');
      const want = A.inputs.map(i => i.id).join('|');
      if (chip.dataset.k !== want) { chip.dataset.k = want; chip.innerHTML = '<i class="bi bi-soundwave"></i>' + A.inputs.map(i => `<span class="amini" data-id="${i.id}" title="${esc(i.name)}"><i></i></span>`).join('') + '<b></b>'; }
      A.inputs.forEach(i => { const m = chip.querySelector(`.amini[data-id="${i.id}"] i`), o = audS[i.id]; if (m) m.style.height = (o && o.an ? audPct(o.db) : 0) + '%'; });
      chip.querySelector('b').textContent = bad.length ? 'NO SOUND: ' + bad.map(i => i.name).join(', ') : '';
    }
    const sb = $('#tabs button[data-tab="audio"]'); if (sb) sb.classList.toggle('alarm', !!bad.length);
    if (!$('#t-audio').classList.contains('on')) return;
    $$('#audList .acard').forEach(c => {
      const inp = A.inputs.find(i => i.id === c.dataset.id); if (!inp) return;
      const o = audS[inp.id], st = audState(inp);
      audMeterSet(c.querySelector('.ameter'), o, A);
      c.className = 'acard ' + st.k;
      c.querySelector('.ast').textContent = st.text;
      c.querySelector('.adb').textContent = o && o.an ? Math.round(o.db) + ' dB' : '';
    });
  }

  // the Program feed (Stream / Record / Master) is a Windows window of its own; set here, before the Audio page can draw
  const FEEDOK = /Windows/.test(navigator.userAgent) && !/[?&]nofeed\b/.test(location.search);
  // ---------- Master (the feed window mixes it: output.js): settings.audio.master = { vol, mute, prog, progMute } (dB)
  const mDb = v => { v = v == null ? 0 : +v; return v <= -60 ? 'off' : (v > 0 ? '+' : '') + v.toFixed(1).replace(/\.0$/, '') + ' dB'; };
  const MST = () => Object.assign({ vol: 0, mute: false, prog: 0, progMute: false }, AUD().master || {});
  const mstSet = fn => audSet(a => { a.master = Object.assign({ vol: 0, mute: false, prog: 0, progMute: false }, a.master || {}); fn(a.master); });
  let feedLv = null, mstOn = false;
  const mPk = { master: -100, prog: -100 };
  function mstDraw() {
    const M = MST(), A = AUD();
    [['#mstVol', '#mstVolT', 'vol'], ['#prgVol', '#prgVolT', 'prog']].forEach(([r, t, k]) => { const el = $(r); if (!el) return; if (document.activeElement !== el) el.value = M[k]; $(t).textContent = mDb(M[k]); });
    const mb = (sel, on) => { const b = $(sel); if (!b) return; b.className = 'btn btn-sm ' + (on ? 'btn-danger' : 'btn-outline-secondary'); b.innerHTML = `<i class="bi bi-volume-${on ? 'mute' : 'up'}-fill"></i> ${on ? 'Muted' : 'Mute'}`; };
    mb('#mstMute', M.mute); mb('#prgMute', M.progMute);
    const lv = feedLv || {};
    [['master', '#mstMeter', lv.db], ['prog', '#prgMeter', lv.prog]].forEach(([k, sel, db]) => {
      mPk[k] = db == null ? -100 : Math.max(db, mPk[k] - 3);
      audMeterSet($(sel), db == null ? null : { an: 1, db, peak: mPk[k] }, A);
    });
    const n = A.inputs.filter(i => i.bus).length, st = $('#mstSt');
    if (st) st.textContent = !FEEDOK ? 'Master works on Windows (the Program feed).' : feedLv ? 'Live levels: what the stream and the recording get.' + (n ? '' : ' No input is set to M yet.') : 'The meters run while streaming or recording, or press Check the levels.';
    const cb = $('#mstCheck'); if (cb) { cb.className = 'btn btn-sm ms-auto ' + (mstOn ? 'btn-primary' : 'btn-outline-primary'); cb.innerHTML = mstOn ? '<i class="bi bi-stop-fill"></i> Stop checking' : '<i class="bi bi-activity"></i> Check the levels'; }
    // each input set to M: its level after its fader, as Master gets it
    A.inputs.forEach(i => { const c = document.querySelector(`#audList .acard[data-id="${CSS.escape(i.id)}"] .afl`); if (!c) return; const x = lv.ins && lv.ins[i.id]; c.textContent = !i.bus || !feedLv ? '' : !x ? 'opening…' : x.err ? 'not open on Master: ' + x.err : (x.db <= -100 ? 'silent' : x.db + ' dB'); c.classList.toggle('text-danger', !!(x && x.err)); });
  }
  // the levels come from the feed window (another browser inside the app) through the app, once a second
  let quietFrom = 0, quietWarned = false;
  setInterval(async () => {
    if (!FEEDOK) return;
    const live = (stL && !stL.test) || recs.prog;
    if (!live && !mstOn) { if (feedLv) { feedLv = null; mstDraw(); } quietFrom = 0; quietWarned = false; return; }
    try { const j = await (await fetch('/__feed/status?mix=' + (stL ? stL.mix || '' : mstOn ? stMix() : recs.prog ? recs.prog.mix || '' : ''), { cache: 'no-store' })).json(); feedLv = j.open && j.age < 4000 && j.feed && j.feed.lv || null; } catch (e) { feedLv = null; }
    if ($('#t-audio').classList.contains('on')) mstDraw();
    // the warning: 10 s of silence on Master while live (an extra sound input added by Stream / Record is not in Master)
    const watch = live && ((stL && !stL.test && !STRM().snd) || (recs.prog && !REC().prog.snd));
    const db = feedLv && feedLv.db;
    if (!watch || db == null || db > -50) { quietFrom = 0; quietWarned = false; return; }
    if (!quietFrom) quietFrom = Date.now();
    if (!quietWarned && Date.now() - quietFrom >= 10000) {
      quietWarned = true;
      Swal.fire({ toast: true, position: 'bottom-end', timer: 8000, showConfirmButton: false, icon: 'warning', title: 'No sound on the stream / recording for 10 s', text: 'Master is silent: check the mixer feed (Audio, M), the Master fader, or start music or a video.' });
    }
  }, 1000);
  // the Master controls
  const mstFader = (r, k) => { let t = 0; $(r).addEventListener('input', () => { const v = +$(r).value; $(r + 'T').textContent = mDb(v); clearTimeout(t); t = setTimeout(() => mstSet(m => { m[k] = v; }), 80); }); };
  mstFader('#mstVol', 'vol'); mstFader('#prgVol', 'prog');
  $('#mstMute').onclick = () => mstSet(m => { m.mute = !m.mute; });
  $('#prgMute').onclick = () => mstSet(m => { m.progMute = !m.progMute; });
  // Check the levels: the feed window opens (nothing is sent anywhere) so the meters run before going live
  $('#mstCheck').onclick = async () => {
    if (!FEEDOK) return toast('Master works on Windows', 'info');
    if (mstOn) { mstOn = false; feedIdle(stMix()); feedLv = null; return mstDraw(); }
    mstOn = true; mstDraw();
    const f = await feedUp(stMix()); if (f.err) { mstOn = false; toast(f.err, 'error'); feedIdle(stMix()); }
    mstDraw();
  };

  // the Audio page
  function drawAudio() {
    const A = AUD();
    $('#audQuiet').value = String(A.quietDb); $('#audSec').value = A.quietSec;
    $('#audList').innerHTML = A.inputs.length ? A.inputs.map(i => `<div class="acard" data-id="${i.id}">
        <div class="ahead"><i class="bi bi-mic"></i><div class="flex-grow-1"><b>${esc(i.name)}</b><small>${esc(i.label || 'the computer\'s sound input')}${i.ch ? ' · channel ' + i.ch : ''}${audS[i.id] && audS[i.id].noCh ? ' (only ' + audS[i.id].noCh + ' now: all mixed)' : ''}</small></div>
          <span class="ast"></span><span class="adb"></span>
          <div class="form-check form-switch m-0" title="Warn when this has no sound"><input class="form-check-input" type="checkbox" data-a="watch" ${i.watch ? 'checked' : ''}><label class="form-check-label small">Watch</label></div>
          <button class="btn btn-sm amb ${i.bus ? 'btn-success' : 'btn-outline-secondary'}" data-a="bus" title="M (Master): this input goes live, into the stream and the recording, through Master">M</button>
          <button class="btn btn-sm ${i.mute ? 'btn-danger' : 'btn-outline-secondary'}" data-a="imute" title="Mute this input on Master"${i.bus ? '' : ' hidden'}><i class="bi bi-volume-${i.mute ? 'mute' : 'up'}-fill"></i></button>
          <button class="btn btn-sm ${audS[i.id] && audS[i.id].el && !audS[i.id].el.paused ? 'btn-primary' : 'btn-outline-secondary'}" data-a="listen" title="Listen on this computer (headphones)"><i class="bi bi-headphones"></i></button>
          <button class="btn btn-sm ${window.IH && window.IH.stripOn(i) ? 'btn-primary' : 'btn-outline-secondary'}" data-a="strip" title="Low cut, equaliser, noise gate, compressor, voice (on Master)"${i.bus ? '' : ' hidden'}><i class="bi bi-sliders"></i> Sound</button>
          <button class="btn btn-sm btn-outline-secondary" data-a="edit" title="Settings"><i class="bi bi-gear"></i></button>
          <button class="btn btn-sm btn-outline-danger" data-a="del" title="Remove"><i class="bi bi-trash"></i></button></div>
        ${audMeter()}
        <div class="afad"${i.bus ? '' : ' hidden'}><span class="small text-secondary">To Master</span><input type="range" class="form-range" min="-60" max="10" step="0.5" data-a="vol" value="${i.vol == null ? 0 : i.vol}"><span class="afv">${mDb(i.vol)}</span>${i.delay ? `<span class="small text-secondary">delay ${+i.delay} ms</span>` : ''}<span class="afl small"></span></div>
      </div>`).join('')
      : '<div class="camnone"><i class="bi bi-mic-mute"></i><b>No audio inputs yet</b><span>Press <b>Add an audio input</b>: the mixer\'s feed into this computer (a USB audio interface or line in), a microphone, or a capture card\'s sound.</span></div>';
    audOuts(); drawAudDevs();
    audDraw(); mstDraw();
  }
  async function audDevices(kind) {
    if (!navigator.mediaDevices) return [];
    try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); } catch (e) {}
    return (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === kind);
  }
  async function audOuts() {
    const outs = await audDevices('audiooutput'), A = AUD(), sel = $('#audOut');
    sel.innerHTML = '<option value="">This computer\'s sound (the default)</option>' + outs.filter(d => d.deviceId && d.deviceId !== 'default').map(d => `<option value="${esc(d.deviceId)}" ${d.deviceId === A.out ? 'selected' : ''}>${esc(d.label || 'Output')}</option>`).join('');
  }
  // how many channels an input has (a multi-channel interface: 4, 8, 18...; most others 1 or 2)
  async function audChans(dev) {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: dev ? { exact: dev } : undefined, channelCount: { ideal: 32 }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const n = (st.getAudioTracks()[0].getSettings() || {}).channelCount || 2; st.getTracks().forEach(t => t.stop()); return n;
    } catch (e) { return 0; }
  }
  const audChOpts = (n, cur) => `<option value="">All channels (mixed)</option>` + Array.from({ length: Math.max(n, cur || 0, 2) }, (_, k) => k + 1).map(c => `<option value="${c}" ${+cur === c ? 'selected' : ''}>Channel ${c}${n === 2 ? (c === 1 ? ' (left)' : ' (right)') : ''}${c > n ? ' (not there now)' : ''}</option>`).join('');
  async function audEdit(inp, pre) {
    await audScan();
    const devs = audDevList, pick = pre || (inp && devs.find(d => d.deviceId === inp.dev || (d.label && d.label === inp.label)));
    const r = await Swal.fire({
      title: inp ? 'Audio: ' + esc(inp.name) : 'Add an audio input', showCancelButton: true, confirmButtonText: inp ? 'Save' : 'Add', reverseButtons: true,
      html: `<div class="text-start camform">
        <label>Name <input id="aeName" class="form-control form-control-sm" value="${esc(inp ? inp.name : A_NAMES[AUD().inputs.length] || 'Audio ' + (AUD().inputs.length + 1))}"></label>
        <label>Sound input on this computer <select id="aeDev" class="form-select form-select-sm">${devs.length ? devs.map((d, i) => `<option value="${esc(d.deviceId)}" data-l="${esc(d.label)}" ${pick && d.deviceId === pick.deviceId ? 'selected' : ''}>${esc(audDevName(d, i))}${d.deviceId === 'default' ? '' : ' · ' + esc(audKind(d.label)[0])}</option>`).join('') : '<option value="">No sound input found</option>'}${inp && !pick && inp.label ? `<option value="${esc(inp.dev)}" data-l="${esc(inp.label)}" selected>${esc(inp.label)} (not plugged in now)</option>` : ''}</select></label>
        <label>Channel <select id="aeCh" class="form-select form-select-sm">${audChOpts(2, inp && inp.ch)}</select><span class="hint d-block mt-1 mb-0" id="aeChN">Multi-channel interface: pick the channel the mixer feed comes in on.</span></label>
        <div class="form-check form-switch"><input class="form-check-input" type="checkbox" id="aeWatch" ${!inp || inp.watch ? 'checked' : ''}><label class="form-check-label" for="aeWatch">Watch it: warn when there is no sound</label></div>
        <div class="form-check form-switch"><input class="form-check-input" type="checkbox" id="aeBus" ${!inp || inp.bus ? 'checked' : ''}><label class="form-check-label" for="aeBus">M (Master): it goes live, into the stream and the recording</label></div>
        <label>Delay (ms) <input id="aeDelay" type="number" min="0" max="1000" step="10" class="form-control form-control-sm" value="${inp && inp.delay ? +inp.delay : 0}"><span class="hint d-block mt-1 mb-0">Only if the sound is ahead of the picture (lips move after the words): try 40 to 120.</span></label>
        ${audDevErr ? `<div class="alert alert-warning py-2 small">${esc(audDevErr)}</div>` : ''}
        <p class="hint">The mixer's feed usually comes in through a USB audio interface, the line in, or a capture card (HDMI / SDI) that carries the sound. Not sure which? Use <b>Test</b> in the device list.</p></div>`,
      didOpen: () => {
        const probe = async () => { const n = await audChans($('#aeDev').value); const cur = $('#aeCh').value; $('#aeCh').innerHTML = audChOpts(n || 2, cur); $('#aeChN').textContent = n ? 'This input has ' + n + ' channel' + (n > 1 ? 's' : '') + '.' + (n > 2 ? ' Pick the one the mixer feed comes in on, or all.' : '') : 'Could not open it to count its channels (in use, or unplugged?).'; };
        $('#aeDev').onchange = () => { $('#aeCh').value = ''; probe(); };
        probe();
      },
      preConfirm: () => { const o = $('#aeDev').selectedOptions[0]; return { name: $('#aeName').value.trim() || 'Audio', dev: o ? o.value : '', label: o ? o.dataset.l || '' : '', ch: +$('#aeCh').value || 0, watch: $('#aeWatch').checked, bus: $('#aeBus').checked, delay: Math.max(0, Math.min(1000, +$('#aeDelay').value || 0)) }; },
    });
    if (!r.isConfirmed) return;
    const id = inp ? inp.id : 'a' + Date.now().toString(36);
    await audSet(a => { const i = a.inputs.findIndex(x => x.id === id), v = Object.assign({ id }, i >= 0 ? a.inputs[i] : {}, r.value); if (i >= 0) a.inputs[i] = v; else a.inputs.push(v); });
    drawAudio();
  }
  const A_NAMES = ['Mixer (hall sound)', 'Livestream mix', 'Pulpit mic'];
  // Listen: the input on this computer's sound output (or the one picked: headphones), so it is not sent to the hall
  async function audListen(inp) {
    const o = audS[inp.id]; if (!o || !o.stream) return toast('That input is not working yet', 'warning');
    if (o.el && !o.el.paused) { o.el.pause(); return drawAudio(); }
    o.el = o.el || new Audio(); o.el.srcObject = o.stream;
    const out = AUD().out;
    try { if (o.el.setSinkId) await o.el.setSinkId(out || ''); } catch (e) {}
    o.el.play().catch(() => {});
    if (!out) toast('Listening on this computer\'s sound output: pick your headphones under "Listen on" if that is the hall', 'info');
    drawAudio();
  }
  // a change from anywhere (the dialog, another window): the cards follow
  let audKey = '';
  APP.onState(s => {
    const L = ((s.settings.audio || {}).inputs) || [], k = JSON.stringify(L.map(i => Object.assign({}, i, { vol: 0 })));
    if (k !== audKey) { audKey = k; if ($('#t-audio').classList.contains('on')) setTimeout(drawAudio, 300); }
    L.forEach(i => { const c = document.querySelector(`#audList .acard[data-id="${CSS.escape(i.id)}"]`), r = c && c.querySelector('[data-a=vol]'); if (r && document.activeElement !== r) { r.value = i.vol == null ? 0 : i.vol; c.querySelector('.afv').textContent = mDb(i.vol); } });
    if ($("#t-audio").classList.contains("on")) setTimeout(mstDraw, 0);
  });
  $('#audAdd').onclick = () => audEdit(null);
  $('#audQuiet').onchange = () => audSet(a => { a.quietDb = +$('#audQuiet').value; });
  $('#audSec').onchange = () => audSet(a => { a.quietSec = Math.max(2, Math.min(600, +$('#audSec').value || 10)); });
  $('#audOut').onchange = () => { const v = $('#audOut').value; audSet(a => { a.out = v; }); Object.values(audS).forEach(o => { if (o.el && o.el.setSinkId) o.el.setSinkId(v).catch(() => {}); }); };
  // Sound devices on this computer: every input Windows / macOS offers (USB audio interfaces and mixers, line in,
  // microphones, capture cards' HDMI / SDI sound, virtual and network audio such as VB-Cable, Voicemeeter, Dante, NDI),
  // what kind each looks like, which ones are in use, a Test meter to find the one with the sound, and + Add.
  const AUD_KINDS = [
    [/hdmi|capture|cam ?link|elgato|magewell|blackmagic|decklink|ultrastudio|avermedia|sdi|video/i, 'Capture card sound', 'display'],
    [/voicemeeter|vb-audio|cable output|virtual|ndi|dante|obs|vmix|loopback|stereo mix|what u hear/i, 'Virtual / network audio', 'diagram-3'],
    [/usb|focusrite|scarlett|behringer|umc|presonus|motu|steinberg|audient|tascam|yamaha|soundcraft|allen|x32|x-?usb|xr\d|qu-|mackie|rode|zoom|roland|m-audio|interface|mixer/i, 'USB audio interface / mixer', 'sliders'],
    [/line/i, 'Line in', 'plug'],
    [/mic|microphone|array|headset|webcam|camera/i, 'Microphone', 'mic'],
  ];
  const audKind = l => (AUD_KINDS.find(([re]) => re.test(l || '')) || [0, 'Sound input', 'soundwave']).slice(1);
  let audDevList = [], audDevErr = '', audTest = null;   // audTest: { dev, stream, src, an, buf, t }
  async function audScan() {
    audDevErr = '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) { audDevErr = 'Sound inputs cannot be listed here.'; audDevList = []; return; }
    // the names only show once sound input is allowed: ask once (the app allows it without a question)
    let L = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    if (L.some(d => d.kind === 'audioinput' && !d.label)) {
      try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); }
      catch (e) { audDevErr = e && e.name === 'NotAllowedError' ? 'Sound input is not allowed: allow the microphone for this app (Windows Settings › Privacy › Microphone; Mac: System Settings › Privacy › Microphone).' : e && e.name === 'NotFoundError' ? 'No sound input found: plug in the audio interface or capture card.' : 'The sound inputs could not be opened.'; }
      L = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    }
    audDevList = L.filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications');
  }
  function audDevName(d, i) {
    if (d.deviceId === 'default') return 'The computer\'s default input' + (d.label ? ' (' + d.label.replace(/^Default - /i, '') + ')' : '');
    return d.label || 'Sound input ' + (i + 1);
  }
  async function drawAudDevs() {
    const box = $('#audDevs'); if (!box) return;
    await audScan();
    const A = AUD();
    const used = d => A.inputs.filter(i => i.dev === d.deviceId || (d.label && i.label === d.label));
    box.innerHTML = (audDevErr ? `<div class="alert alert-warning py-2 small mb-2">${esc(audDevErr)}</div>` : '') + (audDevList.length ? audDevList.map((d, i) => {
      const [kind, ic] = d.deviceId === 'default' ? ['Whatever is set as default', 'gear'] : audKind(d.label), u = used(d);
      return `<div class="adev" data-dev="${esc(d.deviceId)}"><i class="bi bi-${ic}"></i><div class="flex-grow-1"><b>${esc(audDevName(d, i))}</b><small>${esc(kind)}${u.length ? ' · in use: ' + esc(u.map(x => x.name).join(', ')) : ''}</small>
        <div class="ameter adtest" ${audTest && audTest.dev === d.deviceId ? '' : 'hidden'}><i class="lv"></i><b class="pk"></b><span class="qz"></span></div></div>
        <button class="btn btn-sm ${audTest && audTest.dev === d.deviceId ? 'btn-primary' : 'btn-outline-secondary'}" data-t="test" title="A meter for this one, to see if the sound comes in here"><i class="bi bi-activity"></i> Test</button>
        <button class="btn btn-sm btn-outline-primary" data-t="add" title="Add it to the inputs above"><i class="bi bi-plus-lg"></i> Add</button></div>`;
    }).join('') : (audDevErr ? '' : '<div class="hint">No sound inputs found. Plug in the audio interface or capture card; the list updates by itself.</div>'));
  }
  async function audTestOff() { if (!audTest) return; try { audTest.src.disconnect(); audTest.stream.getTracks().forEach(t => t.stop()); } catch (e) {} audTest = null; }
  async function audTestOn(dev) {
    const was = audTest && audTest.dev; await audTestOff(); if (was === dev) return drawAudDevs();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: dev }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ctx = audCtxOn(), src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser(); an.fftSize = 2048; src.connect(an);
      audTest = { dev, stream, src, an, buf: new Float32Array(2048), db: -100, peak: -100 };
    } catch (e) { toast('That input could not be opened (in use by another program, or unplugged?)', 'warning'); }
    drawAudDevs();
  }
  setInterval(() => {
    if (!audTest || !audCtx) return;
    if (!$('#t-audio').classList.contains('on')) return audTestOff();
    const [rms, pk] = audDb(audTest); audTest.db = rms; audTest.peak = Math.max(pk, audTest.peak - 1.5);
    const el = document.querySelector(`#audDevs .adev[data-dev="${CSS.escape(audTest.dev)}"] .adtest`); audMeterSet(el, audTest, AUD());
  }, 100);
  $('#audDevs').onclick = e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const d = audDevList.find(x => x.deviceId === b.closest('.adev').dataset.dev); if (!d) return;
    if (b.dataset.t === 'test') audTestOn(d.deviceId);
    else audEdit(null, d);
  };
  $('#audDevRef').onclick = drawAudDevs;
  // plugged in or out: the list updates, a lost input is opened again at once, and a new device is named
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', async () => {
    const before = new Set(audDevList.map(d => d.deviceId));
    await audScan();
    const added = audDevList.filter(d => d.deviceId !== 'default' && !before.has(d.deviceId));
    if (before.size && added.length) toast('Sound input plugged in: ' + added.map(d => d.label || 'a new input').join(', '), 'info');
    AUD().inputs.forEach(i => { const o = audS[i.id]; if (!o || o.err) { audClose(i.id); audOpen(i); } });
    if ($('#t-audio').classList.contains('on')) drawAudDevs();
  });
  $('#audList').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b || b.dataset.a === 'watch') return;
    const id = b.closest('.acard').dataset.id, inp = AUD().inputs.find(x => x.id === id);
    if (b.dataset.a === 'edit') return audEdit(inp);
    if (b.dataset.a === 'listen') return audListen(inp);
    if (b.dataset.a === 'bus') { await audSet(a => { const x = a.inputs.find(y => y.id === id); if (x) x.bus = !x.bus; }); toast(inp.name + (inp.bus ? ' is off Master' : ' goes live through Master'), 'info'); return; }
    if (b.dataset.a === 'imute') return audSet(a => { const x = a.inputs.find(y => y.id === id); if (x) x.mute = !x.mute; });
    if (b.dataset.a === 'del' && await ask('Remove ' + inp.name + '?', 'Its meter and warning go away.', 'Remove')) { await audSet(a => { a.inputs = a.inputs.filter(x => x.id !== id); }); drawAudio(); }
  };
  // a fader: saved while it moves (at most every 80 ms) and when let go
  let volT = 0;
  $('#audList').addEventListener('input', e => {
    const r = e.target.closest('[data-a="vol"]'); if (!r) return;
    const id = r.closest('.acard').dataset.id, v = +r.value; r.parentNode.querySelector('.afv').textContent = mDb(v);
    clearTimeout(volT); volT = setTimeout(() => audSet(a => { const x = a.inputs.find(y => y.id === id); if (x) x.vol = v; }), 80);
  });
  $('#audList').onchange = e => { const c = e.target.closest('[data-a="watch"]'); if (!c) return; const id = c.closest('.acard').dataset.id; audSet(a => { const x = a.inputs.find(y => y.id === id); if (x) x.watch = c.checked; }); };
  $('#audChip').onclick = () => { tab('audio'); drawAudio(); };
  $('#tabs button[data-tab="audio"]').addEventListener('click', drawAudio);
  if ($('#t-audio').classList.contains('on')) drawAudio();

  // Mute: the app's own sound to the hall (music, videos), all at once or one by one; settings.mute = { all, music, video }
  const MUTE = () => APP.state.settings.mute || {};
  const muteSet = (k, v) => APP.change(s => { const m = s.settings.mute = Object.assign({}, s.settings.mute); m[k] = v == null ? !m[k] : v; });
  const muted = k => !!(MUTE().all || MUTE()[k]);
  function drawMute() {
    const M = MUTE();
    [['all', '#muteAll'], ['music', '#muteMusic'], ['video', '#muteVideo']].forEach(([k, sel]) => {
      const b = $(sel); if (!b) return;
      const on = !!M[k];
      b.classList.toggle('btn-danger', on); b.classList.toggle('btn-outline-secondary', !on);
      b.querySelector('i').className = 'bi bi-' + (on ? 'volume-mute-fill' : 'volume-up');
    });
    const chip = $('#muteChip'); if (chip) chip.style.display = M.all || M.music || M.video ? '' : 'none';
    if (chip) chip.textContent = M.all ? 'MUTED' : 'Muted: ' + [M.music && 'music', M.video && 'videos'].filter(Boolean).join(', ');
  }
  $('#muteAll').onclick = () => muteSet('all');
  $('#muteMusic').onclick = () => muteSet('music');
  $('#muteVideo').onclick = () => muteSet('video');
  $('#muteChip').onclick = () => { tab('audio'); drawAudio(); };
  APP.onState(drawMute);

  // ---------- Checks: before the program or service, everything checked in one go. Each check is a problem (red),
  // a warning (yellow) or fine (green), with a button that fixes it or opens where to fix it. Things the app cannot
  // see (the projector is on, the mics...) are a list the operator ticks; settings.checklist keeps that list.
  const CHK_DEF = ['Projector / TVs switched on and on the right input', 'Mics and the mixer checked', 'Livestream computer ready', 'Clicker / remote has batteries'];
  let chkLast = store.get('chkLast', null);         // { at, fail, warn, ok }
  const chkTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
  const fileOk = async src => { try { const r = await fetch(src, { method: 'HEAD', cache: 'no-store' }); return r.ok; } catch (e) { return false; } };
  async function chkRun() {
    const s = APP.state, R = [];
    // a check for a page hidden in Settings › Side menu is left out
    const GP = { 'Lyrics and Bible': ['lyrics', 'bible'], Cameras: ['cams'], Stream: ['stream'], Record: ['rec'], Rundown: ['rundown'], Sound: ['audio'] };
    const add = (group, k, title, detail, fix) => { if (!(fix && fix.page && menuHidden(fix.page)) && !(GP[group] && GP[group].every(menuHidden))) R.push({ group, k, title, detail: detail || '', fix }); };
    const go = t => ({ label: 'Open', page: t, run: () => tab(t) });
    // the hall screen
    await displays();
    const D = out.displays || [], O = out.output || {};
    if (!out.displays) add('Hall screen', 'warn', 'The hall screen could not be checked', 'Only in the app.');
    else {
      add('Hall screen', out.visible ? 'ok' : 'fail', out.visible ? 'The hall screen is showing' : 'The hall screen is hidden', '', out.visible ? null : { label: 'Show it', run: () => setOut({ show: true }) });
      add('Hall screen', D.length > 1 ? 'ok' : 'warn', D.length > 1 ? D.length + ' displays connected' : 'Only one display is connected', D.length > 1 ? 'The hall screen is on ' + (scrMainDisplay() || 'the second display') : 'Plug in the projector / TV, or the hall screen covers this monitor.', D.length > 1 ? null : go('screens'));
      add('Hall screen', O.full !== false ? 'ok' : 'warn', O.full !== false ? 'Full screen is on' : 'Full screen is off', '', O.full !== false ? null : { label: 'Turn on', run: () => setOut({ full: true, show: true }) });
      const ex = (O.screens || []).filter(x => x.on);
      if (ex.length) add('Hall screen', 'ok', ex.length + ' more screen' + (ex.length > 1 ? 's' : '') + ' on', ex.map(x => x.label || 'Screen ' + x.id).join(', '));
    }
    // lyrics and Bible
    if (s.settings.lyrics === 'ld') add('Lyrics and Bible', ldInfo && ldInfo.connected ? 'ok' : 'fail', ldInfo && ldInfo.connected ? 'LyricDisplay is connected' : 'LyricDisplay is not connected', ldInfo && ldInfo.connected ? '' : 'Start LyricDisplay on this computer, or check its address in Settings.', go('settings'));
    else add('Lyrics and Bible', songs.length ? 'ok' : 'fail', songs.length ? songs.length + ' songs in the library' : 'No songs found', songs.length ? '' : 'Add your song folders in Settings › Song library.', songs.length ? null : go('settings'));
    const set = s.setlist || [], names = new Set(songs.map(x => x.name || x)), lost = set.filter(n => s.settings.lyrics !== 'ld' && songs.length && !names.has(n));
    add('Lyrics and Bible', !set.length ? 'warn' : lost.length ? 'fail' : 'ok', !set.length ? 'The song set list is empty' : lost.length ? lost.length + ' song' + (lost.length > 1 ? 's' : '') + ' in the set list not found' : set.length + ' songs in the set list', lost.map(short).join(', '), go('lyrics'));
    if (s.settings.bible === 'bs') { const ok = $('#bsPill').classList.contains('ok'); add('Lyrics and Bible', ok ? 'ok' : 'fail', ok ? 'BibleShow is connected' : 'BibleShow is not sending verses', ok ? '' : 'Turn on its Data output, and check the folder in Settings.', go('settings')); }
    add('Lyrics and Bible', (s.bibleList || []).length ? 'ok' : 'warn', (s.bibleList || []).length ? (s.bibleList.length + ' scriptures ready') : 'No scriptures in the Bible set list', '', go('bible'));
    // the rundown: every cue's slides, pictures, videos and music are there
    const cues = (s.rundown || []).filter(x => !x.head);
    if (!cues.length) add('Rundown', 'warn', 'The rundown is empty', 'Fine if you run the service without one.', go('rundown'));
    else {
      const miss = [];
      for (const it of cues) {
        const c = it.cue || {}, lab = it.label || 'a cue';
        if (c.main && c.main.type === 'slide' && !decks.find(d => d.name === c.main.deck)) miss.push(lab + ' (slides: ' + c.main.deck + ')');
        if (c.main && c.main.type === 'cam' && !(c.main.cams || []).every(id => camById(id))) miss.push(lab + ' (a camera that was removed)');
        for (const src of [c.bg && c.bg.src, c.music && c.music.src].filter(x => x && x.startsWith('/'))) if (!(await fileOk(src))) miss.push(lab + ' (' + decodeURIComponent(src.split('/').pop()) + ')');
        if (c.song && s.settings.lyrics !== 'ld' && songs.length && !names.has(c.song)) miss.push(lab + ' (song: ' + short(c.song) + ')');
      }
      add('Rundown', miss.length ? 'fail' : 'ok', miss.length ? miss.length + ' cue' + (miss.length > 1 ? 's are' : ' is') + ' missing something' : cues.length + ' cues, everything they use is there', miss.join(' · '), go('rundown'));
    }
    if (decks.length) add('Rundown', 'ok', decks.length + ' presentation' + (decks.length > 1 ? 's' : '') + ' ready');
    // cameras: each one opens (PTZ cameras are not moved: only their address is checked)
    for (const c of picCams()) {
      let ok = false; try { await chkTimeout(APP.camStream(c), 5000); ok = true; } catch (e) {}
      add('Cameras', ok ? 'ok' : 'fail', c.name + (ok ? ' is working' : ' is not found'), ok ? '' : 'Is it plugged in? ' + (c.label || ''), go('cams'));
    }
    for (const c of cams().filter(x => x.ptz && x.ptz.brand)) add('Cameras', c.ptz.ip ? 'ok' : 'warn', c.name + (c.ptz.ip ? ': PTZ at ' + c.ptz.ip : ': PTZ has no IP address'), c.ptz.ip ? 'Not moved by the check: try it on the PTZ page.' : '', go(c.ptz.ip ? 'ptz' : 'cams'));
    // sound
    const A = AUD();
    for (const i of A.inputs.filter(x => x.watch)) {
      const o = audS[i.id];
      const st = !o || o.err || !o.an ? 'fail' : o.db > A.quietDb ? 'ok' : 'warn';
      add('Sound', st, i.name + (st === 'ok' ? ': sound is coming in (' + Math.round(o.db) + ' dB)' : st === 'warn' ? ': no sound right now' : ': not found'), st === 'warn' ? 'Fine if nothing is playing yet; make a sound to test it.' : '', go('audio'));
    }
    if (!A.inputs.length) add('Sound', 'warn', 'No audio input is watched', 'Add the mixer\'s feed on the Audio page to be warned when there is no sound.', go('audio'));
    const M = s.settings.mute || {};
    if (M.all || M.music || M.video) add('Sound', 'warn', M.all ? 'All the app\'s sound is muted' : 'Muted: ' + [M.music && 'music', M.video && 'videos'].filter(Boolean).join(', '), '', { label: 'Unmute', run: () => APP.change(x => { x.settings.mute = {}; }) });
    else add('Sound', 'ok', 'The app\'s sound is not muted');
    // the stream: ffmpeg is there, each destination that is on has its address and key
    const SD = STRM().dests;
    if (SD.length) {
      const ff = await stCheck(), on = SD.filter(d => d.on);
      add('Stream', ff && ff.found ? 'ok' : 'fail', ff && ff.found ? 'Ready to stream' : 'ffmpeg is missing', ff && ff.found ? '' : 'Reinstall the latest version of the app.', go('stream'));
      if (!on.length) add('Stream', 'warn', 'No destination is on', 'Fine if you are not streaming today.', go('stream'));
      await stKeysLoad();
      for (const d of on) { const ok = /^rtmps?:\/\//.test(d.url || '') && (d.svc === 'custom' || stHasKey(d)); add('Stream', ok ? 'ok' : 'fail', d.name + (ok ? ' is ready' : ': ' + (stHasKey(d) || d.svc === 'custom' ? 'the server address is wrong' : 'no stream key saved')), ok ? 'Go live, or a Test run first' : '', go('stream')); }
      if (stL && !stL.test) add('Stream', 'ok', 'Live now', stL.dests.join(', '));
    }
    if (window.IH) await window.IH.checks(add, go);
    // what is up now
    const P = s.program;
    if (P.main || P.ov.some(Boolean)) add('Now', 'warn', 'Something is on the hall screen now', what(P.main) || 'An overlay', { label: 'Clear all', run: () => APP.change(x => { x.program.main = null; x.program.ov = x.program.ov.map(() => null); }) });
    else add('Now', 'ok', 'The hall screen is clear, ready to start');
    return R;
  }
  const CHK = { fail: ['x-circle-fill', 'Problem'], warn: ['exclamation-triangle-fill', 'Check'], ok: ['check-circle-fill', 'Fine'] };
  let chkR = null;
  function drawChecks() {
    const list = (APP.state.settings.checklist || CHK_DEF), ticks = store.get('chkTicks', {});
    $('#chkManual').innerHTML = list.map((t, i) => `<label class="chkman"><input type="checkbox" class="form-check-input" data-i="${i}" ${ticks[t] ? 'checked' : ''}> <span>${esc(t)}</span><button class="btn btn-sm btn-link text-danger p-0 ms-auto" data-del="${i}" title="Remove"><i class="bi bi-x"></i></button></label>`).join('');
    if (!chkR) { $('#chkSum').innerHTML = chkLast ? `Last checked ${new Date(chkLast.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Not checked yet: press <b>Run the checks</b>.'; $('#chkList').innerHTML = ''; return; }
    const n = k => chkR.filter(x => x.k === k).length, done = list.filter(t => ticks[t]).length;
    $('#chkSum').className = 'chksum ' + (n('fail') ? 'fail' : n('warn') ? 'warn' : 'ok');
    $('#chkSum').innerHTML = (n('fail') ? `<b>${n('fail')} problem${n('fail') > 1 ? 's' : ''}</b>` : n('warn') ? '<b>Almost ready</b>' : '<b>Ready</b>') + ` · ${n('ok')} fine · ${n('warn')} to check · ${n('fail')} problems · your list ${done} of ${list.length}`;
    let g = '';
    $('#chkList').innerHTML = chkR.map((x, i) => (x.group !== g ? `<h6 class="chkg">${esc(g = x.group)}</h6>` : '') + `<div class="chkrow ${x.k}"><i class="bi bi-${CHK[x.k][0]}"></i><div class="flex-grow-1"><b>${esc(x.title)}</b>${x.detail ? `<small>${esc(x.detail)}</small>` : ''}</div>${x.fix ? `<button class="btn btn-sm btn-outline-secondary" data-fix="${i}">${esc(x.fix.label)}</button>` : ''}</div>`).join('');
  }
  async function chkGo() {
    const b = $('#chkRun'); b.disabled = true; b.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Checking…';
    try { chkR = await chkRun(); } catch (e) { console.error(e); toast('A check could not run', 'warning'); }
    b.disabled = false; b.innerHTML = '<i class="bi bi-play-circle"></i> Run the checks again';
    if (chkR) { chkLast = { at: Date.now(), fail: chkR.filter(x => x.k === 'fail').length, warn: chkR.filter(x => x.k === 'warn').length, ok: chkR.filter(x => x.k === 'ok').length }; store.set('chkLast', chkLast); }
    drawChecks();
    if (typeof drawDash === 'function') drawDash(APP.state);
  }
  $('#chkRun').onclick = chkGo;
  $('#chkList').onclick = async e => { const b = e.target.closest('[data-fix]'); if (!b) return; const x = chkR[+b.dataset.fix]; await x.fix.run(); if (!['Open'].includes(x.fix.label)) setTimeout(chkGo, 600); };
  $('#chkManual').onchange = e => { const c = e.target.closest('[data-i]'); if (!c) return; const t = (APP.state.settings.checklist || CHK_DEF)[+c.dataset.i], k = store.get('chkTicks', {}); if (c.checked) k[t] = 1; else delete k[t]; store.set('chkTicks', k); drawChecks(); };
  $('#chkManual').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; e.preventDefault(); APP.change(s => { const L = (s.settings.checklist || CHK_DEF).slice(); L.splice(+b.dataset.del, 1); s.settings.checklist = L; }).then(drawChecks); };
  $('#chkAdd').onclick = async () => { const t = await askText('Add to your list', ''); if (t && t.trim()) { await APP.change(s => { s.settings.checklist = (s.settings.checklist || CHK_DEF).concat(t.trim()); }); drawChecks(); } };
  $('#chkUntick').onclick = () => { store.set('chkTicks', {}); drawChecks(); };
  $('#tabs button[data-tab="checks"]').addEventListener('click', () => { drawChecks(); if (!chkR) chkGo(); });
  if ($('#t-checks').classList.contains('on')) { drawChecks(); chkGo(); }

  // ---------- the Program feed (Windows): Stream and Record get the Program from a window of its own, off screen, at
  // the size set in Settings › Program output (720p, 1080p or 4K), whatever size the hall screens are. It records
  // itself (output.js ?feed=1), so no window has to be shared. The sound input is taken by ffmpeg from the computer.
  const PROGQ = { '2160': [3840, 2160, '4K'], '1080': [1920, 1080, '1080p'], '720': [1280, 720, '720p'] };
  const progFps = () => +APP.state.settings.progFps === 60 ? 60 : 30;
  const progQ = () => PROGQ[APP.state.settings.progQ] ? APP.state.settings.progQ : '1080';
  // each picture (the hall's '', Live 's', another mix) has its own feed window; feedUse: what else needs it (NDI out, Replay)
  const feedUse = {}, stMix = () => { const m = STRM().mix; return m == null || (m && !APP.mixOf(APP.state, m)) ? APP.LIVE : m; }, recMix = () => { const m = REC().prog.mix || ''; return m && !APP.mixOf(APP.state, m) ? '' : m; };
  const feedBusy = mix => { const u = m => mix == null || (m || '') === mix; return !!(stL && u(stL.mix) || recs.prog && u(recs.prog.mix) || Object.values(feedUse).some(u)); };
  async function feedUp(mix) {
    mix = mix || '';
    const [w, h] = PROGQ[progQ()];
    if (!feedBusy(mix)) {
      const r = await APP.post('/__feed/open?mix=' + mix + '&w=' + w + '&h=' + h);
      if (!r || !r.ok) return { err: (r && r.error) || 'The Program feed could not open.' };
    }
    for (let i = 0; i < 48; i++) {
      let j = null; try { j = await (await fetch('/__feed/status?mix=' + mix, { cache: 'no-store' })).json(); } catch (e) {}
      const f = j && j.feed;
      if (f && j.age < 3000) {
        if (f.ok && f.w) return { ok: true, f };
        if (!f.ok && i > 16) return { err: 'The Program feed could not record itself: ' + (f.err || 'no answer') };
      }
      await new Promise(r => setTimeout(r, 250));
    }
    return { err: 'The Program feed did not start in 12 seconds.' };
  }
  function feedIdle(mix) { mix = mix || ''; if (FEEDOK && !feedBusy(mix) && !(mstOn && mix === stMix())) APP.post('/__feed/close?mix=' + mix); }
  // the sound input, by the name the computer gives it (ffmpeg finds it by that name); ch: one channel of it
  function sndDev(snd) {
    if (!snd) return { dev: '', ch: 0 };
    if (snd.startsWith('dev:')) { const d = audDevList.find(x => x.deviceId === snd.slice(4)); return { dev: d ? d.label : '', ch: 0, miss: !d || !d.label }; }
    if (snd.startsWith('in:') && FEEDOK && (AUD().inputs.find(x => x.id === snd.slice(3)) || {}).bus) return { dev: '', ch: 0 };   // already in Master
    if (snd.startsWith('in:')) { const i = AUD().inputs.find(x => x.id === snd.slice(3)), d = i && audDevList.find(x => x.deviceId === i.dev); return { dev: d ? d.label : '', ch: i && i.ch ? +i.ch : 0, miss: !d || !d.label }; }
    return { dev: '', ch: 0 };
  }
  // Record › Program through the feed: ffmpeg makes the file (an MP4 that plays even if the computer stops halfway)
  async function recFeedBegin(label, snd, stamp) {
    await audScan();
    const sd = sndDev(snd); if (sd.miss) { toast(label + ': the sound input is not there (unplugged?). Pick it again.', 'error'); return false; }
    const mix = recMix(), f = await feedUp(mix); if (f.err) { toast(label + ': ' + f.err, 'error'); return false; }
    const q = progQ(), [w, h, bps] = RECQ[q] || RECQ['1080'];
    const r = await APP.post('/__stream/start', { kind: 'rec', feed: true, mix, enc: STRM().enc || 'auto', w, h, fps: progFps(), vk: Math.round(bps / 1000 * (progFps() === 60 ? 1.5 : 1)), ak: 192, preset: 'veryfast', snd: f.f.audio > 0, dev: sd.dev, ch: sd.ch, name: (REC().name || 'Recording').trim() + ' ' + (stamp || recStamp()) + ' - ' + label });
    if (!r || !r.ok) { toast(label + ': ' + ((r && r.error) || 'could not start'), 'error'); feedIdle(mix); return false; }
    const sid = r.sid;
    const mr = { state: 'recording', pause() { this.state = 'paused'; APP.post('/__feed/pause?sid=' + sid + '&on=1'); }, resume() { this.state = 'recording'; APP.post('/__feed/pause?sid=' + sid + '&on=0'); }, stop() {} };
    const me = recs.prog = { mr, feed: true, mix, sid, file: r.file, t0: Date.now(), pausedAt: 0, pausedMs: 0, size: 0, queue: [], busy: false, stop: [], warned: false, stream: null, label, res: w + '×' + h };
    const poll = async () => {
      if (recs.prog !== me) return;
      let j = null; try { j = await (await fetch('/__stream/status?kind=rec', { cache: 'no-store' })).json(); } catch (e) {}
      if (recs.prog !== me) return;
      if (j && j.sid === me.sid) {
        me.size = j.size || me.size; me.last = j;
        if (j.speed && j.speed < 0.9 && Date.now() - me.t0 > 15000 && !me.slowWarned) { me.slowWarned = true; toast(label + ': the computer is not keeping up (' + j.speed + 'x). Try a smaller Program size (Settings › Program output).', 'warning'); }
        if (j.ended) { delete recs.prog; recDraw(); recList(); feedIdle(mix); Swal.fire({ icon: 'error', title: 'The Program recording stopped', text: stWhy(j.log) || 'ffmpeg ended by itself. What was recorded is in Recordings.' }); return; }
      }
      setTimeout(poll, 1000);
    };
    poll(); recDraw(); recList();
    return true;
  }
  async function recFeedEnd(me) {
    await APP.post('/__stream/stop?kind=rec&soft=1');
    await new Promise(r => setTimeout(r, 2200));      // the feed sends its last piece
    await APP.post('/__stream/stop?kind=rec');
    await new Promise(r => setTimeout(r, 1500));
    let j = null; try { j = await (await fetch('/__stream/status?kind=rec', { cache: 'no-store' })).json(); } catch (e) {}
    toast('Saved: ' + me.file + (j && j.size ? ' (' + recSize(j.size) + ')' : ''), 'success');
    recList(); feedIdle(me.mix);
  }

  // ---------- Record: the Program (the hall screen as the hall sees it: the Output window) and single recordings (any
  // camera, a screen or window, or a sound input on its own), each into its own video file in Hall Media › Recordings,
  // all at once (Record all) or one by one. Sent to the app every 2 s while recording (server.rs rec_add): a long
  // service is never held in memory, and what was recorded is kept even if the app closes.
  // settings.rec = { name, prog: { snd, q }, isos: [{ id, name, pic: 'cam:<id>' | 'screen' | '', snd, q }] }
  //   snd: 'in:<Audio input id>' | 'dev:<deviceId>' | ''
  const RECQ = { '2160': [3840, 2160, 25e6], '1080': [1920, 1080, 8e6], '720': [1280, 720, 5e6], '480': [854, 480, 2.5e6] };
  const REC = () => { const r = Object.assign({ name: 'Service', isos: [] }, APP.state.settings.rec || {}); r.prog = Object.assign({ snd: '', q: '1080' }, r.prog || {}); return r; };
  const recSet = fn => APP.change(s => { const r = Object.assign({ name: 'Service', isos: [] }, s.settings.rec || {}); r.prog = Object.assign({ snd: '', q: '1080' }, r.prog || {}); r.isos = (r.isos || []).map(x => Object.assign({}, x)); s.settings.rec = r; fn(r); });
  const recs = {};    // running: 'prog' or a single recording's id -> { mr, file, t0, pausedAt, pausedMs, size, queue, busy, stop, warned, stream, label }
  const recOn = () => Object.keys(recs).length > 0;
  // avc3 first: the picture may change size while recording (the Output window, a camera) without breaking the file.
  // 4K needs the H.264 level for it (5.1); a computer that cannot record 4K in MP4 records WebM (VP9)
  function recMime(video, q) {
    const L = video ? (q === '2160' ? ['video/mp4;codecs=avc3.640033,mp4a.40.2', 'video/mp4;codecs=avc1.640033,mp4a.40.2'] : []).concat(q === '2160' ? ['video/webm;codecs=vp9,opus'] : []).concat(['video/mp4;codecs=avc3.640028,mp4a.40.2', 'video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'])
      : ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
    return window.MediaRecorder ? L.find(m => MediaRecorder.isTypeSupported(m)) || '' : '';
  }
  const recTime = me => !me ? 0 : ((me.pausedAt || Date.now()) - me.t0 - me.pausedMs);
  const recClock = ms => { const t = Math.floor(ms / 1000); return (t >= 3600 ? Math.floor(t / 3600) + ':' : '') + String(Math.floor(t / 60) % 60).padStart(t >= 3600 ? 2 : 1, '0') + ':' + String(t % 60).padStart(2, '0'); };
  const recSize = b => b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(b > 1e8 ? 0 : 1) + ' MB';
  const recStamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '-' + p(d.getMinutes()); };
  // the picture and the sound, as one stream (camera and sound tracks are copies: the Cameras and Audio pages keep theirs)
  async function recStream(pic, snd, q, stop) {
    const tracks = [], [w, h] = RECQ[q] || RECQ['1080'];
    if (pic === 'program' || pic === 'screen') {
      // the Program: the Output window (the app picks it by itself where it can, otherwise pick it when asked)
      const st = await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 }, displaySurface: pic === 'program' ? 'window' : 'monitor' }, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include' });
      const t = st.getVideoTracks()[0]; tracks.push(t); stop.push(() => t.stop());
    } else if (pic.startsWith('cam:')) {
      const c = camById(pic.slice(4)); if (!c) throw new Error('That camera was removed: pick the picture again.');
      const st = await APP.camStream(c), t = st.getVideoTracks()[0].clone(); tracks.push(t); stop.push(() => t.stop());
    }
    if (snd.startsWith('in:')) {
      const inp = AUD().inputs.find(i => i.id === snd.slice(3)), o = inp && audS[inp.id];
      if (!o || !o.stream) throw new Error('The sound input "' + (inp ? inp.name : '?') + '" is not working: see Audio.');
      if (inp.ch && o.split) {        // one channel of an interface: on both sides of the recording
        const ctx = audCtxOn(), m = ctx.createChannelMerger(2), d = ctx.createMediaStreamDestination();
        o.split.connect(m, inp.ch - 1, 0); o.split.connect(m, inp.ch - 1, 1); m.connect(d);
        tracks.push(d.stream.getAudioTracks()[0]); stop.push(() => { try { o.split.disconnect(m); m.disconnect(); } catch (e) {} });
      } else { const t = o.stream.getAudioTracks()[0].clone(); tracks.push(t); stop.push(() => t.stop()); }
    } else if (snd.startsWith('dev:')) {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: snd.slice(4) }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const t = st.getAudioTracks()[0]; tracks.push(t); stop.push(() => t.stop());
    }
    return new MediaStream(tracks);
  }
  // one recording: id 'prog' or a single recording's id
  async function recBegin(id, label, pic, snd, q, stamp) {
    if (recs[id]) return true;
    if (id === 'prog' && FEEDOK) return recFeedBegin(label, snd, stamp);
    if (!pic && !snd) { toast(label + ': pick the picture or the sound to record', 'warning'); return false; }
    if (!window.MediaRecorder) { toast('Recording is not possible here', 'error'); return false; }
    const stop = []; let st;
    try { st = await recStream(pic, snd, q, stop); }
    catch (e) { stop.forEach(f => f()); toast(label + ': ' + (e && e.name === 'NotAllowedError' ? 'the window or screen was not shared' : (e && e.message) || 'could not start'), 'error'); return false; }
    const video = st.getVideoTracks().length > 0, mime = recMime(video, q), ext = /mp4/.test(mime) ? 'mp4' : 'webm';
    const r = await APP.post('/__rec/start?name=' + encodeURIComponent((REC().name || 'Recording').trim() + ' ' + (stamp || recStamp()) + ' - ' + label) + '&ext=' + ext);
    if (!r || !r.ok) { stop.forEach(f => f()); toast((r && r.error) || 'The recording could not be started', 'error'); return false; }
    let mr;
    try { mr = new MediaRecorder(st, Object.assign({ audioBitsPerSecond: 192000 }, mime ? { mimeType: mime } : {}, video ? { videoBitsPerSecond: (RECQ[q] || RECQ['1080'])[2] } : {})); }
    catch (e) { stop.forEach(f => f()); toast(label + ': could not start: ' + e.message, 'error'); return false; }
    const me = recs[id] = { mr, file: r.file, t0: Date.now(), pausedAt: 0, pausedMs: 0, size: 0, queue: [], busy: false, stop, warned: false, stream: st, label };
    // the size it really gets (a 4K recording is only 4K when what it records is: the camera's Picture size, the display)
    const vs = video ? st.getVideoTracks()[0].getSettings() : null;
    me.res = vs && vs.width ? vs.width + '×' + vs.height : '';
    if (q === '2160' && vs && vs.width && vs.width < 3000) toast(label + ': recording ' + me.res + ', not 4K: ' + (pic.startsWith('cam:') ? 'set the camera’s Picture size to 4K (Cameras › gear), if it can' : 'the window or screen is smaller'), 'info');
    mr.ondataavailable = e => { if (e.data && e.data.size) { me.queue.push(e.data); recFlush(me); } };
    mr.onstop = () => { me.done = true; recFlush(me); };
    mr.onerror = e => toast(label + ': recording problem: ' + ((e.error && e.error.message) || 'stopped'), 'error');
    st.getTracks().forEach(t => t.addEventListener('ended', () => { if (recs[id] === me) toast(label + ': ' + (t.kind === 'video' ? 'the picture' : 'the sound') + ' stopped (unplugged, or the sharing was ended); the recording goes on', 'warning'); }));
    mr.start(2000);
    recDraw(); recList();
    return true;
  }
  // each piece in order; a failed one is tried again (nothing is lost while the app is open)
  async function recFlush(me) {
    if (me.busy) return; me.busy = true;
    while (me.queue.length) {
      try {
        const res = await fetch('/__rec/add?f=' + encodeURIComponent(me.file), { method: 'POST', headers: { 'X-App': '1' }, body: me.queue[0] });
        const j = await res.json();
        if (!j.ok) throw new Error(j.error || 'not saved');
        me.queue.shift(); me.size = j.size || me.size; me.warned = false;
      } catch (e) {
        if (!me.warned) { me.warned = true; toast(me.label + ': could not be saved just now (' + e.message + '). Trying again…', 'error'); }
        await new Promise(r => setTimeout(r, 2000));
      }
    }
    me.busy = false;
    if (me.done && !me.queue.length && !me.saved) { me.saved = true; toast('Saved: ' + me.file + ' (' + recSize(me.size) + ')', 'success'); recList(); }
  }
  function recEnd(id) {
    const me = recs[id]; if (!me) return;
    delete recs[id];
    if (me.feed) { recDraw(); recFeedEnd(me); return; }
    try { if (me.mr.state !== 'inactive') me.mr.stop(); } catch (e) {}
    me.stop.forEach(f => { try { f(); } catch (e) {} });
    recDraw();
  }
  function recPauseOne(id) {
    const me = recs[id]; if (!me) return;
    if (me.mr.state === 'recording') { me.mr.pause(); me.pausedAt = Date.now(); }
    else if (me.mr.state === 'paused') { me.mr.resume(); me.pausedMs += Date.now() - me.pausedAt; me.pausedAt = 0; }
    recDraw();
  }
  const recProg = (stamp) => recs.prog ? (recEnd('prog'), true) : recBegin('prog', 'Program', 'program', REC().prog.snd, REC().prog.q, stamp);
  const recIso = (x, stamp) => recs[x.id] ? (recEnd(x.id), true) : recBegin(x.id, x.name || 'Recording', x.pic || '', x.snd || '', x.q || '1080', stamp);
  // Record all: the Program first (a window or screen to share must be asked for straight after the click), then each single one
  async function recAll() {
    if (recOn()) { Object.keys(recs).forEach(recEnd); return; }
    const stamp = recStamp(), R = REC();
    await recBegin('prog', 'Program', 'program', R.prog.snd, R.prog.q, stamp);
    for (const x of R.isos.filter(x => x.all !== false)) await recBegin(x.id, x.name || 'Recording', x.pic || '', x.snd || '', x.q || '1080', stamp);
  }
  const recPauseAll = () => { const ids = Object.keys(recs), anyRec = ids.some(id => recs[id].mr.state === 'recording'); ids.forEach(id => { if ((recs[id].mr.state === 'recording') === anyRec) recPauseOne(id); }); };
  // the page
  const recPicOpts = () => '<option value="">No picture (sound only)</option>' + picCams().map(c => `<option value="cam:${esc(c.id)}">Camera: ${esc(c.name)}</option>`).join('') + '<option value="screen">A screen or window</option>';
  function recSndOpts(prog) {
    const used = new Set(AUD().inputs.map(i => i.dev));
    return '<option value="">' + (prog && FEEDOK ? 'Master (Audio page: videos, music and every input set to M)' : 'No sound') + '</option>' + AUD().inputs.map(i => `<option value="in:${esc(i.id)}">${esc(i.name)} (Audio)</option>`).join('') + audDevList.filter(d => !used.has(d.deviceId)).map((d, i) => `<option value="dev:${esc(d.deviceId)}">${esc(audDevName(d, i))}</option>`).join('');
  }
  const recQOpts = '<option value="2160">4K</option><option value="1080">1080p</option><option value="720">720p</option><option value="480">480p</option>';
  const pick = (sel, v) => { sel.value = [...sel.options].some(o => o.value === v) ? v : ''; };
  let recKey = '';
  function recOpts(force) {
    const R = REC(), k = JSON.stringify([R, progQ(), picCams().map(c => c.id + c.name), AUD().inputs, audDevList.map(d => d.deviceId + d.label)]);
    if (!force && k === recKey) return; recKey = k;
    $('#recProgSnd').innerHTML = recSndOpts(true); pick($('#recProgSnd'), R.prog.snd);
    $('#recProgQ').value = FEEDOK ? progQ() : R.prog.q; $('#recProgQ').title = FEEDOK ? 'The Program size: Settings › Program output' : 'Picture size';
    if (document.activeElement !== $('#recName')) $('#recName').value = R.name;
    if ($('#recIsos').contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    $('#recIsos').innerHTML = R.isos.length ? R.isos.map(x => `<div class="isocard" data-id="${esc(x.id)}">
        <div class="isopv"><video muted playsinline></video><i class="bi bi-${(x.pic || '').startsWith('cam:') ? 'camera-video' : x.pic === 'screen' ? 'display' : 'mic'}"></i></div>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex gap-2 align-items-center"><input class="form-control form-control-sm iname" value="${esc(x.name || '')}" placeholder="Name">
            <label class="form-check form-switch m-0 small text-nowrap" title="Starts with Record all"><input class="form-check-input" type="checkbox" data-k="all" ${x.all !== false ? 'checked' : ''}> with all</label></div>
          <div class="d-flex gap-1 mt-1"><select class="form-select form-select-sm" data-k="pic">${recPicOpts()}</select><select class="form-select form-select-sm" data-k="snd">${recSndOpts()}</select><select class="form-select form-select-sm w-auto" data-k="q">${recQOpts}</select></div>
          <div class="isost"></div>
        </div>
        <div class="d-flex flex-column gap-1"><button class="btn btn-sm btn-danger" data-a="go"></button>
          <div class="d-flex gap-1"><button class="btn btn-sm btn-outline-secondary" data-a="pause" title="Pause / resume"><i class="bi bi-pause-fill"></i></button><button class="btn btn-sm btn-outline-danger" data-a="del" title="Remove"><i class="bi bi-trash"></i></button></div></div>
      </div>`).join('') : '<div class="hint">None yet. <b>Add a single recording</b> to record a camera, a screen or a sound input on its own file (e.g. the pulpit camera for the sermon video).</div>';
    R.isos.forEach(x => { const c = $(`#recIsos .isocard[data-id="${CSS.escape(x.id)}"]`); pick(c.querySelector('[data-k=pic]'), x.pic || ''); pick(c.querySelector('[data-k=snd]'), x.snd || ''); c.querySelector('[data-k=q]').value = x.q || '1080'; });
    recDraw();
  }
  const recState = me => me ? `<b>${me.mr.state === 'paused' ? 'PAUSED' : '● REC'} ${recClock(recTime(me))}</b><span>${esc(me.file)}${me.res ? ' · ' + me.res : ''} · ${recSize(me.size)}${me.queue.length > 2 ? ' · saving…' : ''}</span>` : '';
  const setPv = (v, st) => { if (v && v.srcObject !== st) { v.srcObject = st; if (st) v.play().catch(() => {}); } };
  function recDraw() {
    const ids = Object.keys(recs), n = ids.length, paused = n && ids.every(id => recs[id].mr.state === 'paused');
    const longest = ids.map(id => recs[id]).sort((a, b) => a.t0 - b.t0)[0];
    const chip = $('#recChip');
    if (chip) { chip.style.display = n ? '' : 'none'; chip.classList.toggle('paused', !!paused); chip.innerHTML = `<i class="bi bi-record-fill"></i> ${paused ? 'PAUSED' : 'REC'} ${recClock(recTime(longest))}${n > 1 ? ' · ' + n : ''}`; }
    const sb = $('#tabs button[data-tab="rec"]'); if (sb) sb.classList.toggle('recon', !!n);
    if (!$('#t-rec').classList.contains('on')) return;
    $('#recAll').className = 'btn ' + (n ? 'btn-outline-light' : 'btn-danger') + ' recgo';
    $('#recAll').innerHTML = n ? '<i class="bi bi-stop-fill"></i> Stop all' : '<i class="bi bi-record-fill"></i> Record all';
    $('#recPauseAll').disabled = !n; $('#recPauseAll').innerHTML = paused ? '<i class="bi bi-play-fill"></i> Resume all' : '<i class="bi bi-pause-fill"></i> Pause all';
    $('#recName').disabled = !!n;
    const P = recs.prog;
    $('#recProgGo').className = 'btn btn-sm ' + (P ? 'btn-outline-light' : 'btn-danger');
    $('#recProgGo').innerHTML = P ? '<i class="bi bi-stop-fill"></i> Stop' : '<i class="bi bi-record-fill"></i> Record';
    $('#recProgPause').disabled = !P;
    $('#recProgState').className = 'recstate' + (P ? P.mr.state === 'paused' ? ' paused' : ' on' : '');
    $('#recProgState').innerHTML = P ? recState(P) : '<b>Not recording</b><span>The hall screen as the hall sees it</span>';
    ['#recProgSnd', '#recProgQ'].forEach(s => { $(s).disabled = !!P || (s === '#recProgQ' && FEEDOK); });
    setPv($('#recPv'), P ? P.stream : null); $('#recPvNone').style.display = P && P.stream && P.stream.getVideoTracks().length ? 'none' : ''; $('#recPvNone span').textContent = P && P.feed ? 'Recording the Program feed · ' + P.res : 'The Program shows here while it records';
    $$('#recIsos .isocard').forEach(c => {
      const me = recs[c.dataset.id];
      c.classList.toggle('on', !!me);
      const go = c.querySelector('[data-a=go]'); go.className = 'btn btn-sm ' + (me ? 'btn-outline-light' : 'btn-danger'); go.innerHTML = me ? '<i class="bi bi-stop-fill"></i> Stop' : '<i class="bi bi-record-fill"></i> Rec';
      c.querySelector('[data-a=pause]').disabled = !me; c.querySelector('[data-a=del]').disabled = !!me;
      c.querySelectorAll('select, .iname').forEach(x => { x.disabled = !!me; });
      c.querySelector('.isost').innerHTML = recState(me);
      c.querySelector('.isost').className = 'isost recstate' + (me ? me.mr.state === 'paused' ? ' paused' : ' on' : '');
      setPv(c.querySelector('video'), me && me.stream.getVideoTracks().length ? me.stream : null);
    });
  }
  setInterval(() => { if (recOn()) recDraw(); }, 500);
  async function recList() {
    let L = []; try { L = (await (await fetch('/__rec/list', { cache: 'no-store' })).json()).items || []; } catch (e) {}
    const now = new Set(Object.values(recs).map(x => x.file));
    $('#recList').innerHTML = L.length ? L.slice(0, 40).map(x => `<div class="recrow"><i class="bi bi-film"></i><div class="flex-grow-1"><b>${esc(x.file)}</b><small>${new Date(x.at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${recSize(x.size)}${now.has(x.file) ? ' · recording now' : ''}</small></div>
      <button class="btn btn-sm btn-outline-secondary" data-play="${esc(x.name)}" title="Play it here" ${now.has(x.file) ? 'disabled' : ''}><i class="bi bi-play-fill"></i></button></div>`).join('')
      : '<div class="hint">No recordings yet.</div>';
  }
  $('#recAll').onclick = recAll;
  $('#recPauseAll').onclick = recPauseAll;
  $('#recProgGo').onclick = () => recProg();
  $('#recProgPause').onclick = () => recPauseOne('prog');
  $('#recProgSnd').onchange = () => recSet(r => { r.prog.snd = $('#recProgSnd').value; });
  $('#recProgQ').onchange = () => recSet(r => { r.prog.q = $('#recProgQ').value; });
  $('#recName').onchange = () => recSet(r => { r.name = $('#recName').value.trim() || 'Service'; });
  $('#recAddIso').onclick = () => recSet(r => { const c = picCams()[r.isos.length] || picCams()[0]; r.isos.push({ id: 'r' + Date.now().toString(36), name: c ? c.name : 'Recording ' + (r.isos.length + 1), pic: c ? 'cam:' + c.id : '', snd: r.prog.snd || '', q: '1080' }); });
  $('#recIsos').onchange = e => {
    const c = e.target.closest('.isocard'); if (!c) return; const id = c.dataset.id, t = e.target;
    recSet(r => { const x = r.isos.find(y => y.id === id); if (!x) return; if (t.classList.contains('iname')) x.name = t.value.trim() || 'Recording'; else if (t.dataset.k === 'all') x.all = t.checked; else x[t.dataset.k] = t.value; });
  };
  $('#recIsos').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('.isocard').dataset.id, x = REC().isos.find(y => y.id === id); if (!x) return;
    if (b.dataset.a === 'go') recIso(x);
    else if (b.dataset.a === 'pause') recPauseOne(id);
    else if (b.dataset.a === 'del' && await ask('Remove "' + x.name + '"?', 'Its recordings stay in Hall Media › Recordings.', 'Remove')) recSet(r => { r.isos = r.isos.filter(y => y.id !== id); });
  };
  $('#recOpen').onclick = () => APP.post('/__media/open?sub=Recordings');
  $('#recList').onclick = e => {
    const b = e.target.closest('[data-play]'); if (!b) return;
    Swal.fire({ title: esc(b.dataset.play.split('/').pop()), width: 860, showConfirmButton: false, showCloseButton: true, html: `<video src="${APP.media(b.dataset.play)}" controls autoplay style="width:100%;border-radius:8px;background:#000"></video>` });
  };
  $('#recChip').onclick = () => { tab('rec'); recPage(); };
  async function recPage() { await audScan(); recOpts(true); recList(); }
  $('#tabs button[data-tab="rec"]').addEventListener('click', recPage);
  APP.onState(() => { if ($('#t-rec').classList.contains('on')) recOpts(); });
  if ($('#t-rec').classList.contains('on')) recPage();
  // closing the window while recording: the last seconds are saved first
  addEventListener('beforeunload', e => { if (recOn()) { Object.keys(recs).forEach(recEnd); e.preventDefault(); e.returnValue = 'Recording is running.'; } });

  // ---------- Stream: the Program live to YouTube, Facebook, Twitch or any RTMP address, to several at once. The page
  // sends the Program to the app a second at a time (like Record); ffmpeg in the app (stream.rs) makes it what the
  // sites want and sends it on. If the internet drops, it reconnects by itself until End is pressed. Stream keys are
  // kept by the app on this computer only (never in the settings that other pages and computers see).
  // settings.stream = { dests: [{ id, svc, name, url, on }], snd, q, cpu }
  const STSVC = {
    youtube: ['YouTube', 'youtube', '#ff0000', 'rtmps://a.rtmps.youtube.com:443/live2', 'YouTube Studio › Create › Go live › Stream: copy the <b>Stream key</b>. YouTube shows it live once the stream starts (or set Auto-start).'],
    facebook: ['Facebook', 'facebook', '#1877f2', 'rtmps://live-api-s.facebook.com:443/rtmp/', 'Facebook › Live video › Streaming software: copy the <b>Stream key</b> (a persistent key works every week).'],
    ytbackup: ['YouTube backup', 'youtube', '#7f1d1d', 'rtmps://b.rtmps.youtube.com:443/live2?backup=1', 'YouTube\'s second server, with the same key as YouTube above: if the main one drops, the viewers go on. It doubles the upload.'],
    twitch: ['Twitch', 'twitch', '#9146ff', 'rtmp://live.twitch.tv/app', 'Twitch › Creator dashboard › Settings › Stream: copy the <b>Primary stream key</b>.'],
    custom: ['Other', 'broadcast', '#64748b', '', 'The <b>RTMP server address</b> and <b>stream key</b> from the site (Vimeo, Restream, Boxcast, your website…). Some put the key in the address: then leave the key empty.'],
  };
  const STQ = { '2160': [3840, 2160, 20000, '4K · about 25 Mbps upload. YouTube only (Facebook and Twitch take up to 1080p); “Lightest” or a strong computer'], '1080': [1920, 1080, 6000, '1080p · about 7 Mbps upload'], '720': [1280, 720, 3500, '720p · about 4.5 Mbps upload'], '480': [854, 480, 1500, '480p · about 2 Mbps upload'] };
  const STRM = () => Object.assign({ dests: [], snd: '', q: '1080', cpu: 'veryfast' }, APP.state.settings.stream || {});
  const stSet = fn => APP.change(s => { const r = Object.assign({ dests: [], snd: '', q: '1080', cpu: 'veryfast' }, s.settings.stream || {}); r.dests = (r.dests || []).map(x => Object.assign({}, x)); s.settings.stream = r; fn(r); });
  let stL = null;          // live (or the test run): { sid, mr, stream, stop, t0, queue, busy, test, retry, file, last, ending, dests }
  let stKeys = {}, stFF = null, stEditKey = {};
  const stOnDests = () => STRM().dests.filter(d => d.on);
  // the backup server uses the key of the first YouTube destination
  const stSame = d => d.svc === 'ytbackup' ? (STRM().dests.find(x => x.svc === 'youtube') || {}).id || '' : '';
  const stHasKey = d => !!stKeys[stSame(d) || d.id];
  // lower quality by itself when the upload cannot keep up: full, 60 %, then 720p at 35 %
  const STSTEP = [[1, 0], [.6, 0], [.35, 1]];
  // what the page sends to ffmpeg (it is made into H.264 + AAC there): H.264 in WebM where the computer can (light,
  // a piece every second), MP4 otherwise (the Mac)
  function stMime() {
    const L = ['video/webm;codecs=h264,opus', 'video/webm;codecs=avc1,opus', 'video/x-matroska;codecs=avc1,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'];
    return window.MediaRecorder ? L.find(m => MediaRecorder.isTypeSupported(m)) || '' : '';
  }
  async function stKeysLoad() { try { stKeys = (await (await fetch('/__stream/keys', { cache: 'no-store' })).json()).keys || {}; } catch (e) {} }
  async function stCheck() { try { stFF = await (await fetch('/__stream/check', { cache: 'no-store' })).json(); } catch (e) { stFF = null; } return stFF; }
  // ffmpeg's messages, in words
  function stWhy(log) {
    const t = (log || []).join('\n'), l = t.toLowerCase();
    if (!t) return '';
    if (/401|403|unauthori[sz]ed|forbidden|invalid.*key|stream key|publish.*(fail|denied|rejected)|nonexistent/.test(l)) return 'The site refused the stream: check the stream key, and that a live stream is set up on the site.';
    if (/input\/output error|i\/o error/.test(l)) return 'The site closed the connection: check the stream key and that the live stream is set up there, then the internet.';
    if (/resolve|unreachable|timed out|timeout|no route|network/.test(l)) return 'Could not reach the site: is the internet working?';
    if (/broken pipe|connection reset|end of file|10053|10054/.test(l)) return 'The connection dropped.';
    if (/connection refused|10061/.test(l)) return 'The site would not take the connection: check the server address.';
    return (log[log.length - 1] || '').slice(0, 200);
  }
  // to ffmpeg: start (again) with the picture and sound already captured
  async function stOpen() {
    const me = stL, S = STRM(), Q0 = STQ[me.feed ? progQ() : S.q] || STQ['1080'], fps = me.feed ? progFps() : 30, [km, small] = STSTEP[me.step || 0];
    const vk = Math.round((+S.vk || Q0[2] * (fps === 60 ? 1.5 : 1)) * km), [w, h] = small && Q0[1] > 720 ? STQ['720'] : Q0;
    const dests = me.test ? [] : stOnDests().map(d => ({ id: d.id, name: d.name || STSVC[d.svc][0], url: d.url || '', same: stSame(d) }));
    const snd = me.feed ? me.feed.audio > 0 : me.stream.getAudioTracks().length > 0;
    const sd = me.feed ? sndDev(S.snd) : { dev: '', ch: 0 };
    if (sd.miss) return 'The sound input is not there (unplugged?): pick it again.';
    const r = await APP.post('/__stream/start', { kind: 'stream', feed: !!me.feed, mix: me.mix, enc: S.enc || 'auto', dests, w, h, fps, vk, ak: +S.ak || 160, preset: S.cpu, snd, dev: sd.dev, ch: sd.ch, test: me.test, name: (REC().name || 'Service') + ' ' + recStamp() + ' - Stream test' });
    if (!r || !r.ok) return (r && r.error) || 'The app did not answer';
    if (stL !== me) { APP.post('/__stream/stop'); return 'ended'; }
    me.sid = r.sid; me.enc = r.enc; me.at = []; me.vk = vk; me.size = h + 'p' + (fps === 60 ? '60' : ''); me.file = r.test || ''; me.queue = []; me.dests = dests.map(d => d.name);
    if (me.feed) return '';            // the Program feed sends the pieces (output.js)
    const mime = stMime();
    let mr;
    try { mr = new MediaRecorder(me.stream, Object.assign({ audioBitsPerSecond: 192000, videoBitsPerSecond: Math.max(vk * 2000, 6e6) }, mime ? { mimeType: mime } : {})); }
    catch (e) { APP.post('/__stream/stop'); return 'Could not start: ' + e.message; }
    me.mr = mr;
    const sid = me.sid;
    mr.ondataavailable = e => { if (e.data && e.data.size && me.sid === sid) { me.queue.push(e.data); stFlush(me); } };
    mr.start(1000);
    return '';
  }
  // each piece in order; if ffmpeg has ended, the drop is handled (reconnect)
  async function stFlush(me) {
    if (me.busy) return; me.busy = true;
    while (me.queue.length && stL === me) {
      const sid = me.sid;
      try {
        const j = await (await fetch('/__stream/add?sid=' + sid, { method: 'POST', headers: { 'X-App': '1' }, body: me.queue[0] })).json();
        if (j.ended) { me.queue = []; if (me.sid === sid) stDropped(me); break; }
        if (!j.ok) throw new Error(j.error || 'not sent');
        me.queue.shift();
      } catch (e) { await new Promise(r => setTimeout(r, 1000)); }
    }
    me.busy = false;
  }
  function stStopMr(me) { try { if (me.mr && me.mr.state !== 'inactive') me.mr.stop(); } catch (e) {} me.mr = null; }
  // ffmpeg ended by itself: the test is done, or the stream dropped and is started again (every 5 s until End)
  async function stDropped(me) {
    if (stL !== me || me.ending || me.reconnecting) return;
    if (me.test) { stFinish(me); return; }
    me.reconnecting = true; me.retry = (me.retry || 0) + 1; me.sid = 0;
    stStopMr(me);
    if (me.retry === 1) toast('Stream dropped: ' + (stWhy(me.last && me.last.log) || 'reconnecting') + ' Reconnecting…', 'error');
    stDraw();
    while (stL === me && !me.ending) {
      await new Promise(r => setTimeout(r, me.retry === 1 ? 2000 : 5000));
      if (stL !== me || me.ending) return;
      const err = await stOpen();
      if (!err) { me.reconnecting = false; me.upAt = Date.now(); stDraw(); return; }
      if (err === 'ended') return;
      me.retry++; me.err = err; stDraw();
    }
  }
  // Go live (asks first) / End (asks first); the test run: 20 seconds into Recordings, not live
  async function stGo(test, sure) {
    if (stL) return stEnd(!stL.test && !sure);
    if (!window.MediaRecorder) { toast('Streaming is not possible here', 'error'); return; }
    const ff = await stCheck();
    if (!ff || !ff.found) { Swal.fire({ icon: 'error', title: 'ffmpeg is missing', html: 'The app needs ffmpeg to stream; it comes with the app. Reinstall the latest version.' }); return; }
    if (!test) {
      const D = stOnDests();
      if (!D.length) { toast('Turn on a destination first', 'warning'); tab('stream'); stPage(); return; }
      const nokey = D.filter(d => d.svc !== 'custom' && !stHasKey(d)), noaddr = D.filter(d => !/^rtmps?:\/\//.test(d.url || ''));
      if (nokey.length || noaddr.length) { Swal.fire({ icon: 'warning', title: 'Not ready', html: [...nokey.map(d => esc(d.name) + ': save ' + (d.svc === 'ytbackup' ? 'YouTube\'s' : 'its') + ' stream key'), ...noaddr.map(d => esc(d.name) + ': the server address must start with rtmp:// or rtmps://')].join('<br>') }); tab('stream'); stPage(); return; }
      if ((FEEDOK ? progQ() : STRM().q) === '2160' && D.some(d => d.svc === 'facebook' || d.svc === 'twitch') && !await ask('Stream in 4K?', 'Facebook and Twitch take up to 1080p and may refuse 4K. Pick 1080p for them, or stream 4K to YouTube only.', 'Go on in 4K')) return;
      if (!sure && !await ask('Go live now?', 'To ' + D.map(d => d.name).join(', ') + '. Everyone watching there sees ' + (stMix() ? '“' + APP.mixOf(APP.state, stMix()).name + '”' : 'the hall screen') + ' from now.', 'Go live')) return;
    }
    const stop = [], S = STRM();
    let st = null, feed = null;
    if (FEEDOK) {
      await audScan();
      const f = await feedUp(stMix());
      if (f.err) { Swal.fire({ icon: 'error', title: test ? 'The test could not start' : 'Could not go live', text: f.err }); return; }
      feed = f.f;
    } else {
      try { st = await recStream('program', S.snd, S.q, stop); }
      catch (e) { stop.forEach(f => f()); toast('Stream: ' + (e && e.name === 'NotAllowedError' ? 'the Output window was not shared' : (e && e.message) || 'could not start'), 'error'); return; }
      if (!st.getVideoTracks().length) { stop.forEach(f => f()); toast('Stream: no picture', 'error'); return; }
    }
    const me = stL = { step: 0, mix: FEEDOK ? stMix() : '', sid: 0, mr: null, stream: st, feed, stop, t0: Date.now(), upAt: Date.now(), queue: [], busy: false, test: !!test, retry: 0, dests: [] };
    const err = await stOpen();
    if (err) { if (stL === me) { stL = null; stop.forEach(f => { try { f(); } catch (e) {} }); } if (err !== 'ended') Swal.fire({ icon: 'error', title: test ? 'The test could not start' : 'Could not go live', text: err }); stDraw(); return; }
    if (st) st.getVideoTracks()[0].addEventListener('ended', () => { if (stL === me) toast('Stream: the picture stopped (the Output window sharing was ended). End the stream and go live again.', 'warning'); });
    toast(test ? 'Test run: 20 seconds…' : 'You are LIVE', test ? 'info' : 'success');
    if (test) setTimeout(() => { if (stL === me) stEnd(false); }, 20000);
    if (!test && S.rec && !recs.prog) recProg().then(ok => { me.recd = ok; });
    stDraw(); stPoll();
  }
  async function stEnd(confirmFirst) {
    const me = stL; if (!me || me.ending) return;
    if (confirmFirst && !await ask('End the stream?', 'The viewers see the stream end.', 'End stream')) return;
    if (stL !== me) return;
    me.ending = true; stDraw();
    stStopMr(me);
    // the last pieces first (up to 5 s), then ffmpeg finishes the stream / the test file
    if (me.feed) { await APP.post('/__stream/stop?soft=1'); await new Promise(r => setTimeout(r, 2200)); }
    for (let i = 0; i < 25 && (me.queue.length || me.busy); i++) await new Promise(r => setTimeout(r, 200));
    await APP.post('/__stream/stop');
    if (me.test) { setTimeout(() => stFinish(me), 1500); return; }
    stFinish(me);
  }
  function stFinish(me) {
    if (stL !== me) return;
    stL = null;
    if (me.feed) feedIdle(me.mix);
    if (me.recd && recs.prog) recEnd('prog');
    me.stop.forEach(f => { try { f(); } catch (e) {} });
    stDraw();
    if (me.test) {
      recList();
      const ok = me.last && me.last.kbps > 0;
      if (!ok) { Swal.fire({ icon: 'error', title: 'The test did not work', text: stWhy(me.last && me.last.log) || 'Nothing was made. Is the hall screen showing?' }); return; }
      Swal.fire({ title: 'Test run', width: 860, showCloseButton: true, confirmButtonText: 'Looks good', html: `<p class="small">This is what the viewers would get (saved in Hall Media › Recordings).</p><video src="${APP.media('Recordings/' + me.file)}" controls autoplay style="width:100%;border-radius:8px;background:#000"></video>` });
    } else toast('The stream has ended', 'info');
  }
  // the status from the app every second: bitrate, speed, a destination that failed, a drop
  async function stPoll() {
    const me = stL; if (!me) return;
    let j = null; try { j = await (await fetch('/__stream/status', { cache: 'no-store' })).json(); } catch (e) {}
    if (stL !== me) return;
    if (j && j.sid === me.sid && me.sid) {
      me.last = j;
      if (j.ended && !me.ending) stDropped(me);
      // how fast it goes now: seconds sent in the last 12 (ffmpeg's own speed is the average since the start)
      if (j.at) { me.at.push([Date.now(), j.at]); while (me.at.length > 13) me.at.shift(); }
      const A0 = me.at[0], A1 = me.at[me.at.length - 1]; me.rate = me.at.length > 11 ? (A1[1] - A0[1]) / ((A1[0] - A0[0]) / 1000) : null;
      const slow = me.rate != null && me.rate < 0.92 && Date.now() - me.upAt > 20000;
      if (slow && !me.test && !me.reconnecting && STRM().auto !== false && (me.step || 0) < STSTEP.length - 1) { me.step = (me.step || 0) + 1; me.slowWarned = true; toast('The upload or the computer cannot keep up: the stream goes on at a lower quality (' + Math.round(STSTEP[me.step][0] * 100) + ' %). Reconnect goes back to full quality.', 'warning'); stReconnect(true); stDraw(); setTimeout(stPoll, 1000); return; }
      if (slow && !me.slowWarned) { me.slowWarned = true; toast('Stream: the computer or the internet is not keeping up (' + me.rate.toFixed(2) + 'x). Try a lower quality or “Lightest”.', 'warning'); }
      (j.failed || []).forEach(n => { const nm = me.dests[n]; if (nm && !(me.failWarned || (me.failWarned = {}))[n]) { me.failWarned[n] = 1; toast('Stream: ' + nm + ' dropped; the others are still live. Reconnect to try it again.', 'error'); } });
    }
    stDraw();
    setTimeout(stPoll, 1000);
  }
  const stReconnect = async keep => { const me = stL; if (!me || me.test || me.ending) return; if (keep !== true) me.step = 0; me.failWarned = {}; stStopMr(me); me.sid = 0; await APP.post('/__stream/stop'); me.retry = 0; stDropped(me); };
  // the page
  const stLiveMs = () => stL ? Date.now() - stL.t0 : 0;
  function stDraw() {
    const me = stL, live = !!(me && !me.test), chip = $('#liveChip');
    if (chip) { chip.style.display = live ? '' : 'none'; chip.classList.toggle('warn', !!(me && me.reconnecting)); chip.innerHTML = `<i class="bi bi-broadcast"></i> ${me && me.reconnecting ? 'RECONNECTING' : 'LIVE'} ${recClock(stLiveMs())}`; }
    const sb = $('#tabs button[data-tab="stream"]'); if (sb) sb.classList.toggle('liveon', live);
    if (!$('#t-stream').classList.contains('on')) return;
    const go = $('#stGo');
    go.className = 'btn recgo ' + (live ? 'btn-outline-light' : 'btn-danger');
    go.innerHTML = live ? '<i class="bi bi-stop-fill"></i> End stream' : '<i class="bi bi-broadcast"></i> Go live';
    go.disabled = !!(me && (me.test || me.ending));
    $('#stTest').disabled = !!me; $('#stTest').innerHTML = me && me.test ? '<span class="spinner-border spinner-border-sm"></span> Testing…' : '<i class="bi bi-play-circle"></i> Test run (20 s)';
    $('#stRe').style.display = live ? '' : 'none'; $('#stRe').disabled = !!(me && (me.reconnecting || me.ending));
    const L = me && me.last && me.last.sid === me.sid ? me.last : null;
    const s = $('#stState');
    s.className = 'recstate' + (me ? me.reconnecting ? ' paused' : ' on' : '');
    s.innerHTML = !me ? '<b>Not live</b><span>' + (stOnDests().length ? 'To ' + esc(stOnDests().map(d => d.name).join(', ')) : 'Add a destination') + '</span>'
      : me.ending ? '<b>Ending…</b><span>&nbsp;</span>'
      : me.reconnecting ? `<b>RECONNECTING ${recClock(stLiveMs())}</b><span>Try ${me.retry}${me.err ? ': ' + esc(me.err) : ''} · ${esc(stWhy(me.last && me.last.log) || 'the connection dropped')}</span>`
      : `<b>${me.test ? 'TEST' : '● LIVE'} ${recClock(stLiveMs())}</b><span>${me.test ? 'Not live: 20 seconds into Recordings' : 'To ' + me.dests.map((d, i) => L && (L.failed || []).includes(i) ? '<b class="text-danger">' + esc(d) + ' (lost: press Reconnect)</b>' : esc(d)).join(', ')}${L && (L.kbps || L.at > 1) ? (L.kbps ? ' · ' + (L.kbps / 1000).toFixed(1) + ' Mbps' : '') + ' · ' + me.size + ' · ' + Math.round(L.fps) + ' fps · ' + (me.rate == null ? L.speed : me.rate.toFixed(2)) + 'x · ' + (window.IH ? window.IH.encName(me.enc) : '') + (me.step ? ' · <b class="text-warning">lower quality</b>' : '') : ' · starting…'}</span>`;
    ['#stSnd', '#stQ', '#stCpu', '#stEnc', '#stMix', '#stVk'].forEach(x => { $(x).disabled = !!me || (x === '#stQ' && FEEDOK); });
    setPv($('#stPv'), me ? me.stream : null); $('#stPvNone').style.display = me && me.stream ? 'none' : '';
    $('#stPvNone span').textContent = me && me.feed ? 'Sending the Program feed · ' + (STQ[progQ()] || STQ['1080']).slice(0, 2).join('×') : 'The Program shows here while it is live';
    $$('#stDests .stdest').forEach(c => {
      const d = STRM().dests.find(x => x.id === c.dataset.id); if (!d) return;
      const i = me && !me.test ? me.dests.indexOf(d.name) : -1, bad = i >= 0 && L && (L.failed || []).includes(i);
      c.classList.toggle('live', i >= 0 && !bad && !me.reconnecting); c.classList.toggle('bad', !!bad);
      c.querySelectorAll('input, button').forEach(x => { x.disabled = !!me && !x.matches('[data-a="savekey"], [data-key]'); });
    });
    const f = $('#stFF');
    f.innerHTML = !stFF ? '' : stFF.found ? '<i class="bi bi-check-circle text-success"></i> Ready to stream · ' + esc(stFF.version || 'ffmpeg') : '<i class="bi bi-x-circle text-danger"></i> ffmpeg is missing: reinstall the latest version of the app.';
  }
  setInterval(() => { if (stL) stDraw(); }, 1000);
  let stKey = '';
  function stOpts(force) {
    const S = STRM(), k = JSON.stringify([S, progQ(), stKeys, stEditKey, AUD().inputs, audDevList.map(d => d.deviceId + d.label)]);
    if (!force && k === stKey) return; stKey = k;
    $('#stSnd').innerHTML = recSndOpts(true); pick($('#stSnd'), S.snd);
    $('#stQ').value = FEEDOK ? progQ() : S.q; $('#stCpu').value = S.cpu;
    { const q = STQ[FEEDOK ? progQ() : S.q] || STQ['1080'], k = +S.vk || q[2] * (FEEDOK && progFps() === 60 ? 1.5 : 1); $('#stQHint').textContent = q[3].split(' · ')[0] + (FEEDOK && progFps() === 60 ? ' at 60 fps' : '') + ' · ' + (k / 1000).toFixed(1).replace(/\.0$/, '') + ' Mbps, needs about ' + Math.ceil(k * 1.25 / 1000) + ' Mbps upload' + (FEEDOK ? ' · size: Settings › Program output' : ''); }
    if ($('#stDests').contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    $('#stDests').innerHTML = S.dests.length ? S.dests.map(d => {
      const v = STSVC[d.svc] || STSVC.custom, saved = stKeys[d.id] && !stEditKey[d.id];
      return `<div class="stdest${d.on ? ' on' : ''}" data-id="${esc(d.id)}">
        <div class="stico" style="background:${v[2]}"><i class="bi bi-${v[1]}"></i></div>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex gap-2 align-items-center"><input class="form-control form-control-sm" data-k="name" value="${esc(d.name || v[0])}">
            <label class="form-check form-switch m-0 small text-nowrap" title="Goes live with Go live"><input class="form-check-input" type="checkbox" data-k="on" ${d.on ? 'checked' : ''}> On</label>
            <button class="btn btn-sm btn-outline-danger" data-a="del" title="Remove"><i class="bi bi-trash"></i></button></div>
          <div class="input-group input-group-sm mt-1"><span class="input-group-text">Server</span><input class="form-control" data-k="url" value="${esc(d.url || '')}" placeholder="rtmp://…" spellcheck="false"></div>
          <div class="mt-1">${d.svc === 'ytbackup' ? '<span class="stsaved"><i class="bi bi-key-fill"></i> Uses the key of YouTube</span>' : saved ? `<span class="stsaved"><i class="bi bi-key-fill"></i> Stream key saved ${esc(stKeys[d.id])}</span> <button class="btn btn-sm btn-link p-0 ms-2" data-a="key">Change</button><button class="btn btn-sm btn-link text-danger p-0 ms-2" data-a="unkey">Remove</button>`
            : `<div class="input-group input-group-sm"><span class="input-group-text">Stream key</span><input type="password" class="form-control" data-key autocomplete="off" spellcheck="false" placeholder="${d.svc === 'custom' ? 'If the site gives one' : 'Paste it here'}"><button class="btn btn-outline-primary" data-a="savekey">Save</button>${stKeys[d.id] ? '<button class="btn btn-outline-secondary" data-a="nokey">Cancel</button>' : ''}</div>`}</div>
          <div class="hint mt-1 mb-0">${v[4]}</div>
        </div></div>`;
    }).join('') : '<div class="hint">No destination yet: add YouTube, Facebook or another site. You can stream to several at once.</div>';
    stDraw();
  }
  async function stPage() { await Promise.all([audScan(), stKeysLoad(), stCheck()]); stOpts(true); }
  $('#stGo').onclick = () => stGo(false);
  $('#stTest').onclick = () => stGo(true);
  $('#stRe').onclick = stReconnect;
  $('#stSnd').onchange = () => stSet(r => { r.snd = $('#stSnd').value; });
  $('#stQ').onchange = () => stSet(r => { r.q = $('#stQ').value; });
  $('#stCpu').onchange = () => stSet(r => { r.cpu = $('#stCpu').value; });
  $('#stAdd').onchange = () => {
    const svc = $('#stAdd').value; $('#stAdd').value = ''; if (!STSVC[svc]) return;
    const v = STSVC[svc];
    stSet(r => { const n = r.dests.filter(d => d.svc === svc).length; r.dests.push({ id: 's' + Date.now().toString(36), svc, name: v[0] + (n ? ' ' + (n + 1) : ''), url: v[3], on: true }); });
  };
  $('#stDests').onchange = e => {
    const c = e.target.closest('.stdest'), t = e.target; if (!c || !t.dataset.k) return;
    stSet(r => { const d = r.dests.find(x => x.id === c.dataset.id); if (!d) return; if (t.dataset.k === 'on') d.on = t.checked; else if (t.dataset.k === 'name') d.name = t.value.trim() || (STSVC[d.svc] || STSVC.custom)[0]; else d.url = t.value.trim(); });
  };
  $('#stDests').onkeydown = e => { if (e.key === 'Enter' && e.target.matches('[data-key]')) { e.preventDefault(); e.target.closest('.stdest').querySelector('[data-a="savekey"]').click(); } };
  $('#stDests').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('.stdest').dataset.id, d = STRM().dests.find(x => x.id === id); if (!d) return;
    if (b.dataset.a === 'savekey') {
      const inp = b.closest('.stdest').querySelector('[data-key]'), key = inp.value.trim();
      if (!key) { toast('Paste the stream key first', 'warning'); inp.focus(); return; }
      const r = await APP.post('/__stream/key', { id, key }); inp.value = '';
      if (r && r.keys) { stKeys = r.keys; delete stEditKey[id]; toast('Stream key saved on this computer'); stOpts(true); } else toast((r && r.error) || 'Not saved', 'error');
    } else if (b.dataset.a === 'key') { stEditKey[id] = true; stOpts(true); const k = $(`#stDests .stdest[data-id="${CSS.escape(id)}"] [data-key]`); if (k) k.focus(); }
    else if (b.dataset.a === 'nokey') { delete stEditKey[id]; stOpts(true); }
    else if (b.dataset.a === 'unkey') { if (await ask('Remove the stream key of ' + d.name + '?', '', 'Remove')) { const r = await APP.post('/__stream/key', { id, key: '' }); if (r && r.keys) stKeys = r.keys; stOpts(true); } }
    else if (b.dataset.a === 'del' && await ask('Remove ' + d.name + '?', 'Its stream key is removed from this computer too.', 'Remove')) { await APP.post('/__stream/key', { id, key: '' }); delete stKeys[id]; stSet(r => { r.dests = r.dests.filter(x => x.id !== id); }); }
  };
  $('#liveChip').onclick = () => { tab('stream'); stPage(); };
  $('#tabs button[data-tab="stream"]').addEventListener('click', stPage);
  APP.onState(() => { if ($('#t-stream').classList.contains('on')) stOpts(); });
  if ($('#t-stream').classList.contains('on')) stPage(); else { stKeysLoad(); stCheck(); }
  addEventListener('beforeunload', e => { if (stL) { stEnd(false); e.preventDefault(); e.returnValue = 'The stream is live.'; } });

  // ---------- Dashboard: every input as a card: what it shows (on the hall screen, in Preview, or ready), its overlay,
  // Preview / Out / Hide (the same as the bar on top of its own page), and a gear that opens its page
  let DASH = [
    ['lyrics', 'Lyrics', 'music-note-beamed', 'lyrics'], ['bible', 'Bible', 'book', 'bible'], ['pres', 'Slides', 'easel2', 'pres'],
    ['announce', 'Announcement', 'megaphone', 'announce'], ['graphics', 'Graphics', 'window-fullscreen', 'graphics'],
    ['lt', 'Lower third', 'person-badge', 'lt'], ['ticker', 'Ticker', 'newspaper', 'ticker'], ['bug', 'Logo bug', 'patch-check', 'anim'],
    ['spin', 'Spinning logo', 'arrow-repeat', 'anim'], ['cams', 'Camera', 'camera-video', 'cams'], ['layouts', 'Layout', 'columns-gap', 'layouts'], ['checks', 'Checks', 'clipboard-check', 'checks'], ['rec', 'Record', 'record-circle', 'rec'], ['stream', 'Stream', 'broadcast', 'stream'], ['audio', 'Audio', 'soundwave', 'audio'], ['bg', 'Media', 'image', 'bg'], ['video', 'Video', 'film', 'video'], ['music', 'Music', 'music-note-list', 'music'],
  ];
  // what a card shows: { st: 'on' | 'pv' | '', text, sub, img, dark }
  function dashOf(sec, s) {
    const pg = s.program.main, pv = s.preview.main;
    const main = t => isT(pg, t) ? ['on', pg] : isT(pv, t) ? ['pv', pv] : ['', null];
    const ovAt = (L, k) => L.findIndex(o => o && o.kind === k);
    if (sec === 'rec') {
      const ids = Object.keys(recs), R = REC(), first = ids.map(id => recs[id]).sort((a, b) => a.t0 - b.t0)[0];
      return ids.length ? { st: 'on', big: 'record-fill', text: 'REC ' + recClock(recTime(first)) + (ids.length > 1 ? ' · ' + ids.length + ' files' : ''), sub: ids.map(id => recs[id].label).join(', ') } : { st: '', big: 'record-circle', text: 'Not recording', sub: 'Program' + (R.isos.length ? ' + ' + R.isos.length + ' single' : '') };
    }
    if (sec === 'stream') {
      const D = STRM().dests.filter(d => d.on);
      if (stL && !stL.test) return { st: 'on', big: 'broadcast', text: (stL.reconnecting ? 'RECONNECTING ' : 'LIVE ') + recClock(stLiveMs()), sub: stL.dests.join(', ') };
      return { st: '', big: 'broadcast', text: 'Not live', sub: D.length ? 'To ' + D.map(d => d.name).join(', ') : 'Add YouTube, Facebook…' };
    }
    if (window.IH && window.IH.dash[sec]) return window.IH.dash[sec](s);
    if (sec === 'checks') {
      if (!chkLast) return { st: '', big: 'clipboard-check', text: 'Not checked yet', sub: 'Run the checks before the service' };
      return { st: chkLast.fail ? 'on' : '', big: chkLast.fail ? 'x-circle' : chkLast.warn ? 'exclamation-triangle' : 'check-circle', text: chkLast.fail ? chkLast.fail + ' problem' + (chkLast.fail > 1 ? 's' : '') : chkLast.warn ? 'Almost ready' : 'Ready', sub: 'Checked ' + new Date(chkLast.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · ' + chkLast.warn + ' to check' };
    }
    if (sec === 'audio') {
      const A = AUD(), bad = A.inputs.filter(i => i.watch && audS[i.id] && audS[i.id].alert), M = s.settings.mute || {};
      if (!A.inputs.length) return { st: '', big: 'soundwave', text: 'Add an audio input', sub: M.all ? 'MUTED' : '' };
      return { st: bad.length ? 'on' : '', big: bad.length ? 'volume-mute' : 'soundwave', text: bad.length ? 'NO SOUND: ' + bad.map(i => i.name).join(', ') : 'Sound OK', sub: A.inputs.map(i => i.name + ' ' + (audS[i.id] && audS[i.id].an ? Math.round(audS[i.id].db) + ' dB' : '-')).join(' · ') + (M.all ? ' · MUTED' : '') };
    }
    if (sec === 'cams' || sec === 'layouts') {
      const want = m => isT(m, 'cam') && (m.layout === 'full') === (sec === 'cams'), m = want(pg) ? pg : want(pv) ? pv : null, st = m ? (m === pg ? 'on' : 'pv') : '';
      if (sec === 'cams') { const c = camById(m ? m.cams[0] : camSel) || picCams()[0]; return c && hasPic(c) ? { st, cam: c, text: c.name, sub: m ? '' : 'Picked' } : { st, text: 'Add a camera', big: 'camera-video' }; }
      return { st, big: 'columns-gap', text: m ? camDesc(m) : (LAYS.find(l => l[0] === CL.lay) || LAYS[0])[1], sub: m ? '' : 'Ready' };
    }
    if (OVDEF[sec] != null) {
      const a = ovAt(s.program.ov, sec), b = ovAt(s.preview.ov, sec), o = a >= 0 ? s.program.ov[a] : b >= 0 ? s.preview.ov[b] : null;
      const at = a >= 0 ? a + 1 : b >= 0 ? b + 1 : 0, st = a >= 0 ? 'on' : b >= 0 ? 'pv' : '';
      if (sec === 'lt') {
        const x = o ? o.lt : (() => { try { return ltFromForm(); } catch (e) { return null; } })();
        const f0 = (x && x.fields) || {}, f = Object.fromEntries(Object.entries(f0).filter(([k, v]) => v && v !== '-'));
        return { st, at, text: f.name || f.title || f.line1 || f.text || (x ? LTKN[x.kind] || 'Lower third' : 'Lower third'), sub: [f.title, f.topic].filter(v => v && v !== '-' && v !== f.name).join(' · '), img: x && x.photo ? APP.media(x.photo) : '' };
      }
      if (sec === 'ticker') { const it = o || tkItem(); return { st, at, text: it ? it.items.split('\n')[0] : 'Write the ticker lines', sub: it && it.label !== '-' ? it.label : '' }; }
      if (sec === 'bug') { const src = (o && o.src) || s.settings.bug.src; return { st, at, img: src || ($('#logo') && $('#logo').src) || '', contain: true, sub: src ? decodeURIComponent(src.split('/').pop()) : 'The church logo' }; }
      return { st, at, img: ($('#logo') && $('#logo').src) || '', contain: true, sub: 'Spinning logo' };
    }
    if (sec === 'lyrics') {
      const [st, m] = main('lyrics'), L = s.live, own = s.settings.lyrics !== 'ld';
      if (!own) return { st, text: 'Follows LyricDisplay', sub: '' };
      const line = L && L.items && L.items[L.index != null ? L.index : 0];
      return { st, text: line ? String(line.mainLine ? line.mainLine + (line.translation ? "\n" + line.translation : "") : line).split('\n').slice(0, 2).join(' / ') : (L && L.song ? short(L.song) : 'Pick a song'), sub: L && L.song ? short(L.song) : (s.setlist[0] ? 'Next: ' + short(s.setlist[0]) : '') };
    }
    if (sec === 'bible') { const [st, m] = main('bible'); return m ? { st, text: m.text || 'Follows BibleShow', sub: m.ref || '' } : { st, text: 'Find a verse', sub: (s.bibleList || [])[0] ? 'Set list: ' + s.bibleList[0].ref : '' }; }
    if (sec === 'pres') {
      const [st, m] = main('slide'), d = m ? decks.find(x => x.name === m.deck) : decks.find(x => x.name === deck);
      const f = m ? m.file : d && d.slides[0];
      return { st, img: d && f ? slideUrl(d.name, f) : '', contain: true, text: d ? '' : 'Import a presentation', sub: d ? (d.title || d.name) + (m ? ' · ' + (m.index + 1) + ' of ' + m.count : '') : '' };
    }
    if (sec === 'announce') { const [st, m] = main('announce'), f = m ? (m.fields || {}) : { headline: $('#anHead').value, kicker: $('#anKicker').value }; return { st, text: (f.headline && f.headline !== '-' ? f.headline : 'Write an announcement'), sub: f.kicker && f.kicker !== '-' ? f.kicker : '' }; }
    if (sec === 'graphics') { const [st, m] = main('screen'); return { st, text: m ? (m.label || m.name) : scName(scSel), sub: m ? '' : 'Ready', big: 'window-fullscreen' }; }
    if (sec === 'bg') {
      const b = s.preview.bg || s.program.bg, st = s.preview.bg ? 'pv' : '';
      const hit = b && bgs.find(x => (x.b.src || x.b.name) === (b.src || b.name));
      return { st, img: b && b.kind === 'image' ? b.src : hit ? hit.thumb : '', dark: !b || b.kind === 'black', text: !b || b.kind === 'black' ? 'Black' : '', sub: b && b.kind !== 'black' ? (hit ? hit.label : b.name || '') : '' };
    }
    if (sec === 'video') { const p = vLive(s), b = s.preview.bg && s.preview.bg.kind === 'video' ? s.preview.bg : null; return { st: p ? 'on' : b ? 'pv' : '', text: p ? p.name : b ? b.name : 'Pick a video', sub: p ? (p.paused ? 'Paused' : 'Playing') : '' }; }
    if (sec === 'music') { const m = s.music, p = s.preview.music; return { st: m && !m.paused ? 'on' : p ? 'pv' : '', text: m ? m.name : p ? p.name : 'Pick a song', sub: m ? (m.paused ? 'Paused' : 'Playing') : '' }; }
    return { st: '' };
  }
  function drawDash(s) {
    const box = $('#dashGrid'); if (!box || !$('#t-dash').classList.contains('on')) return;
    if (!box.children.length) {
      box.innerHTML = DASH.map(([sec, name, ic, page]) => `<div class="dcard" data-sec="${sec}" data-page="${page}">
        <div class="dhead"><i class="bi bi-${ic}"></i><b>${name}</b><span class="dov"></span><button class="dgear" data-go="${page}" title="Open ${name}"><i class="bi bi-gear"></i></button></div>
        <div class="dthumb"><span class="dst"></span><div class="dimg"></div><div class="dtxt"><b></b><small></small></div></div>
        <div class="dbtns">${sec === 'rec' ? '<button class="btn btn-sm btn-danger" data-a="rec"><i class="bi bi-record-fill"></i> Record all / Stop</button>' : sec === 'stream' ? '<button class="btn btn-sm btn-danger" data-a="stream"><i class="bi bi-broadcast"></i> Go live / End</button>' : sec === 'checks' ? '<button class="btn btn-sm btn-primary" data-a="chk"><i class="bi bi-play-circle"></i> Run the checks</button>' : sec === 'audio' ? '<button class="btn btn-sm btn-outline-secondary" data-a="mute" title="Mute / unmute all the app sound (M)"><i class="bi bi-volume-mute"></i> Mute all</button>' : `<button class="btn btn-sm btn-outline-primary" data-a="pv" title="Preview"><i class="bi bi-eye"></i></button><button class="btn btn-sm btn-danger" data-a="out" title="Out"><i class="bi bi-play-fill"></i> Out</button><button class="btn btn-sm btn-outline-secondary" data-a="hide" title="${sec === 'bg' ? 'Black' : 'Hide'}"><i class="bi bi-eye-slash"></i></button>`}${OVDEF[sec] != null ? `<select class="form-select form-select-sm dovsel" title="Which overlay it uses">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}">Overlay ${n}</option>`).join('')}</select>` : ''}</div>
      </div>`).join('');
    }
    for (const c of box.children) {
      const sec = c.dataset.sec, d = dashOf(sec, s);
      c.classList.toggle('on', d.st === 'on'); c.classList.toggle('pv', d.st === 'pv');
      c.querySelector('.dst').textContent = d.st === 'on' ? (sec === 'music' || sec === 'video' ? 'PLAYING' : 'ON THE HALL SCREEN') : d.st === 'pv' ? 'IN PREVIEW' : '';
      const im = c.querySelector('.dimg');
      im.style.backgroundImage = d.img ? `url("${d.img}")` : ''; im.classList.toggle('contain', !!d.contain); c.querySelector('.dthumb').classList.toggle('dark', !!d.dark);
if (d.cam) {
        if (im.dataset.cam !== d.cam.id) { im.dataset.cam = d.cam.id; im.innerHTML = '<video muted autoplay playsinline style="width:100%;height:100%;object-fit:cover"></video>'; const v = im.firstChild; APP.camStream(d.cam).then(st => { v.srcObject = st; v.play().catch(() => {}); }).catch(() => {}); }
      } else { im.dataset.cam = '';       im.innerHTML = !d.img && d.big ? `<i class="bi bi-${d.big}"></i>` : ''; }
      c.querySelector('.dtxt b').textContent = d.text || ''; c.querySelector('.dtxt small').textContent = d.sub || '';
      if (OVDEF[sec] != null) {
        const n = d.at || ovCh(sec), sel = c.querySelector('.dovsel');
        c.querySelector('.dov').innerHTML = `<span class="dnum${d.at ? ' live' : ''}" title="${d.at ? 'On overlay ' + d.at : 'Uses overlay ' + n}">${n}</span>`;
        if (document.activeElement !== sel) sel.value = String(ovCh(sec));
      }
    }
  }
  $('#dashGrid').onclick = e => {
    const g = e.target.closest('[data-go]'); if (g) { tab(g.dataset.go); const sec = g.closest('.dcard').dataset.sec; const p = $(`.pob[data-sec="${sec}"]`); if (p) setTimeout(() => p.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'rec') return recAll();
    if (b.dataset.a === 'stream') return stGo(false);
    if (b.dataset.a === 'chk') { tab('checks'); drawChecks(); return chkGo(); }
    if (b.dataset.a === 'mute') return muteSet('all');
    const sec = b.closest('.dcard').dataset.sec, t = $(`.pob[data-sec="${sec}"] [data-a="${b.dataset.a}"]`);
    if (t) t.click(); else if (b.dataset.a === 'pv') toast('Click a background on its page', 'info');
  };
  $('#dashGrid').onchange = e => {
    const sel = e.target.closest('.dovsel'); if (!sel) return;
    const sec = sel.closest('.dcard').dataset.sec; store.set('ov.' + sec, +sel.value);
    const p = $(`.pob[data-sec="${sec}"] .ovsel`); if (p) p.value = sel.value;
    drawDash(APP.state);
  };
  APP.onState(drawDash);
  $('#tabs button[data-tab="dash"]').addEventListener('click', () => drawDash(APP.state));
  document.addEventListener('bgs', () => drawDash(APP.state));

  // ---------- keys (shortcuts): each action has one or more keys; Settings › Shortcuts changes them
  // (settings.keys = { action id: [keys] }, only the ones changed from the defaults). A key is "1", "A", "F2", "Space",
  // "ArrowRight", with Ctrl+ / Shift+ / Alt+ in front when held.
  /* what the other parts of this window use (studio.js: Outputs, Inputs, remote control...; designer.js: Design) */
  const IH = window.IH = {
    dash: {}, checks: async () => {}, camPicture: () => {}, stripOn: () => false, encName: () => '', keys: () => [], cards: () => [],
    $, $$, esc, clone, ask, askText, toast, tab, store, what, toPreview, take, clearMain, liveMain, ovPut, ovSwap, ovCh, ovDesc, OVNAME, SCREENS, scLoad, scMain, scName, scLabel, camEdit, camById, cams, picCams, camName,
    audEdit, AUD, audSet, audS, drawAudio, audScan, STRM, stSet, stGo, stPage, stMix, recMix, REC, recSet, recProg, recAll, recStamp, recList, recs, feedUp, feedIdle, feedUse, FEEDOK, progQ, progFps, PROGQ, rdPush, rdForm, rdOfNow: () => rdAt,
    move, words, pick, fieldRow, whenWrap, photoOpts, addPhoto, LTF, LTKN, ltLabel, ltObj, ltLoad, ltEditSet, anLabel, anMain, anFill, bgPreview, setBg, loadBgs, step, slideOf, scrOut, setOut, drawCams, camFull, openSong, goLine, edit, short, setFit: () => {},
    get live() { return stL; }, get media() { return allMedia; }, get decks() { return decks; }, get songs() { return songs; }, get out() { return out; }, get feedLv() { return feedLv; }, get churchBgs() { return churchBgs; },
  };
  const slideEnd = n => { const m = [APP.now().main, APP.state.preview.main].find(x => x && x.type === 'slide'); if (m) return step(n); };
  const KEYACT = [
    ['Show', 'take', 'Take (Preview out)', ['Enter'], () => take()],
    ['Show', 'words', 'Words on / off', ['Space'], () => words()],
    ['Show', 'takeCut', 'Take with a cut (no transition)', [], () => take(true)],
    ...[['cut', 'Cut'], ['fade', 'Fade'], ['dip', 'Dip to black'], ['slide', 'Slide'], ['zoom', 'Zoom'], ['wipe', 'Wipe'], ['stinger', 'Stinger']].map(([k, n]) => ['Transitions', 'tr' + k, 'Transition: ' + n, [], () => trSet(k)]),
    ['Show', 'clear', 'Clear the words / slide', ['Escape'], () => clearMain()],
    ['Show', 'black', 'Black background', ['0'], () => setBg({ kind: 'black' })],
    ['Show', 'full', 'Full screen on / off', ['F'], () => setOut({ full: !$('#full').checked, show: true })],
    ['Show', 'stinger', 'Wipe on / off', ['S'], () => APP.change(s => { s.settings.stinger = !s.settings.stinger; })],
    ['Words', 'lyrics', 'Lyrics to Preview', ['L'], () => lyrics()],
    ['Words', 'bible', 'Bible', ['B'], () => bible()],
    ['Words', 'pres', 'Slides to Preview', ['P'], () => pres()],
    ['Words', 'again', 'The last of Lyrics / Bible, out', ['A'], async () => { if (last === 'bible') { if (APP.state.settings.bible === 'bs') await bibleFollow(); } else await lyrics(); take(); }],
    ['Words', 'next', 'Next (slide, verse, line)', ['ArrowRight', 'ArrowDown', 'PageDown'], () => move(1)],
    ['Words', 'back', 'Back', ['ArrowLeft', 'ArrowUp', 'PageUp'], () => move(-1)],
    ['Words', 'first', 'First slide', ['Home'], () => slideEnd(-9999)],
    ['Words', 'lastSlide', 'Last slide', ['End'], () => slideEnd(9999)],
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => ['Overlays', 'ov' + n, 'Overlay ' + n + ' in / out', [String(n)], () => ovToggle(n - 1)]),
    ['Overlays', 'ticker', 'Ticker', ['T'], () => ticker()],
    ['Overlays', 'upnext', 'Up Next', ['N'], () => upNext()],
    ['Overlays', 'spin', 'Spin', ['R'], () => ovPreview('spin')],
    ['Overlays', 'opener', 'Opener', ['O'], () => fx('logo')],
    ...(B.campReveal ? [['Overlays', 'camp', 'Camp reveal', ['C'], () => fx('camp')]] : []),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ['Media', 'bg' + n, 'Media ' + n + ' to Preview', ['F' + n], () => bgs[n - 1] && bgPreview(bgs[n - 1].b)]),
    ['Rundown', 'rdNext', 'Rundown: next to Preview', [], () => $('#rdNext').click()],
    ['Rundown', 'rdGo', 'Rundown: Go', [], () => $('#rdGo').click()],
    ['Stream', 'streamGo', 'Go live / End the stream (asks first)', [], () => stGo(false)],
    ['Record', 'recAll', 'Record all / Stop all', [], () => recAll()],
    ['Record', 'recProg', 'Record the Program / stop', [], () => recProg()],
    ['Record', 'recPause', 'Pause / resume all recordings', [], () => recPauseAll()],
    ...[1, 2, 3, 4].map(n => ['Record', 'recIso' + n, 'Single recording ' + n + ' / stop', [], () => { const x = REC().isos[n - 1]; if (x) recIso(x); }]),
    ['Show', 'checks', 'Run the checks (before the service)', [], () => { tab('checks'); drawChecks(); chkGo(); }],
    ['Audio', 'muteAll', 'Mute / unmute all the app’s sound', ['M'], () => muteSet('all')],
    ['Audio', 'muteMusic', 'Mute / unmute music', [], () => muteSet('music')],
    ['Audio', 'muteVideo', 'Mute / unmute videos', [], () => muteSet('video')],
    ['Audio', 'audPage', 'Open Audio', [], () => { tab('audio'); drawAudio(); }],
    ['Cameras', 'camPick', 'The picked camera, full screen, to Preview', ['V'], () => camPick()],
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => ['Cameras', 'cam' + n, 'Camera ' + n + ' full screen to Preview', [], () => { const c = picCams()[n - 1]; if (c) camFull(c.id, false); }]),
    ...LAYS.filter(l => l[0] !== 'full').map(([k, t]) => ['Layouts', 'lay-' + k, t + ' to Preview', [], () => { CL.lay = k; camSave(); camPv(); }]),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => ['PTZ', 'ptzcam' + n, 'Pick PTZ Cam ' + n, [], () => { const c = ptzList().find(x => x.ptz.ctl === n); if (c) ptzPick(c.id); }]),
    ...Array.from({ length: 16 }, (_, i) => i + 1).map(n => ['PTZ', 'ptzp' + n, 'Preset ' + n + ' (the picked PTZ camera)', [], () => ptzPreset(n)]),
    ...(await window.IHready || (() => []))(IH),
  ].map(([group, id, label, def, run]) => ({ group, id, label, def, run }));
  IH.act = id => { const a = KEYACT.find(x => x.id === id); return a && a.run; };
  DASH = DASH.concat(IH.cards()); $('#dashGrid').innerHTML = ''; drawDash(APP.state);
  const keysOf = (a, s) => { const k = ((s || APP.state).settings.keys || {})[a.id]; return Array.isArray(k) ? k : a.def; };
  // the key pressed, as a name ("Ctrl+Shift+K"); the number row and the number pad are the same; letters by position
  function keyName(e) {
    let k = e.key;
    if (/^Digit\d$/.test(e.code) || /^Numpad\d$/.test(e.code)) k = e.code.slice(-1);
    else if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3);
    else if (k === ' ') k = 'Space';
    else if (k.length === 1) k = k.toUpperCase();
    if (['Control', 'Shift', 'Alt', 'Meta', 'OS'].includes(k)) return '';
    return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + k;
  }
  const KEYSHOW = { ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', PageUp: 'PgUp', PageDown: 'PgDn' };
  const keyShow = k => k.split('+').map(p => KEYSHOW[p] || p).join(' + ');
  addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) { if (e.key === 'Escape') t.blur(); return; }
    if (document.querySelector('.swal2-container')) return;   // a question is open
    const k = keyName(e); if (!k) return;
    const a = KEYACT.find(x => keysOf(x).includes(k));
    if (a) { e.preventDefault(); a.run(); }
  });

  // Settings › Shortcuts
  const keySave = (id, list) => APP.change(s => {
    s.settings.keys = s.settings.keys || {};
    const a = KEYACT.find(x => x.id === id);
    if (JSON.stringify(list) === JSON.stringify(a.def)) delete s.settings.keys[id]; else s.settings.keys[id] = list;
  });
  // press the new key; a key that another action uses moves here (after a yes)
  async function keyRecord(a, old) {
    let got = '';
    const r = await Swal.fire({
      title: (old ? 'Replace ' + keyShow(old) : 'A new key') + ' for “' + a.label + '”',
      html: '<div class="keyrec"><span id="keyGot">Press a key…</span></div><p class="small text-body-secondary mt-2 mb-0">Letters, numbers, F1-F12, arrows, Space, Enter, Esc..., with Ctrl, Shift or Alt if you like.</p>',
      showCancelButton: true, confirmButtonText: 'Use this key', allowEscapeKey: false, allowEnterKey: false,
      didOpen: p => {
        const ok = p.querySelector('.swal2-confirm'); ok.disabled = true;
        p._kh = e => { const k = keyName(e); if (!k) return; e.preventDefault(); e.stopPropagation(); got = k; p.querySelector('#keyGot').innerHTML = '<kbd>' + esc(keyShow(k)) + '</kbd>'; ok.disabled = false; };
        document.addEventListener('keydown', p._kh, true);
      },
      willClose: p => document.removeEventListener('keydown', p._kh, true),
    });
    if (!r.isConfirmed || !got || got === old) return;
    const other = KEYACT.find(x => x !== a && keysOf(x).includes(got));
    if (other && !(await ask(keyShow(got) + ' is used for “' + other.label + '”', 'Use it for “' + a.label + '” instead? “' + other.label + '” loses this key.', 'Use it here'))) return;
    await APP.change(s => {
      s.settings.keys = s.settings.keys || {};
      const put = (x, list) => { if (JSON.stringify(list) === JSON.stringify(x.def)) delete s.settings.keys[x.id]; else s.settings.keys[x.id] = list; };
      if (other) put(other, keysOf(other, s).filter(k => k !== got));
      const cur = keysOf(a, s).filter(k => k !== got), i = old ? cur.indexOf(old) : -1;
      if (i >= 0) cur[i] = got; else cur.push(got);
      put(a, cur);
    });
  }
  let keysDrawn = '';
  function drawKeys(s) {
    const key = JSON.stringify(s.settings.keys || {}); if (key === keysDrawn) return; keysDrawn = key;
    keyHints(s);
    const box = $('#keyList'); let h = '', g = '';
    for (const a of KEYACT) {
      if (a.group !== g) { g = a.group; h += `<div class="kg">${esc(g)}</div>`; }
      const L = keysOf(a, s), changed = JSON.stringify(L) !== JSON.stringify(a.def);
      h += `<div class="kr" data-id="${a.id}"><span class="kl">${esc(a.label)}${changed ? ' <i class="bi bi-dot text-warning" title="Changed"></i>' : ''}</span><span class="kk">`
        + L.map(k => `<button class="kb" data-k="${esc(k)}" title="Click to replace"><kbd>${esc(keyShow(k))}</kbd><i class="bi bi-x" data-x="${esc(k)}" title="Remove this key"></i></button>`).join('')
        + `<button class="btn btn-sm btn-link p-0 ms-1" data-add title="Add a key"><i class="bi bi-plus-circle"></i></button>`
        + (changed ? `<button class="btn btn-sm btn-link p-0 ms-1 text-body-secondary" data-def title="Back to ${esc(a.def.map(keyShow).join(', ') || 'no key')}"><i class="bi bi-arrow-counterclockwise"></i></button>` : '')
        + '</span></div>';
    }
    box.innerHTML = h;
  }
  $('#keyList').onclick = e => {
    const row = e.target.closest('.kr'); if (!row) return;
    const a = KEYACT.find(x => x.id === row.dataset.id);
    const x = e.target.closest('[data-x]'); if (x) { e.stopPropagation(); return keySave(a.id, keysOf(a).filter(k => k !== x.dataset.x)); }
    if (e.target.closest('[data-def]')) return keySave(a.id, a.def.slice());
    if (e.target.closest('[data-add]')) return keyRecord(a, '');
    const b = e.target.closest('.kb'); if (b) return keyRecord(a, b.dataset.k);
  };
  $('#keyReset').onclick = async () => { if (await ask('Back to the built-in keys?', 'Every shortcut goes back to how the app came.', 'Reset')) APP.change(s => { s.settings.keys = {}; }); };
  // the tips and small labels on the buttons show the keys as they are set now
  const KEYHINT = [['[data-tab=lyrics]', 'lyrics'], ['[data-tab=bible]', 'bible'], ['[data-tab=pres]', 'pres'], ['[data-tab=lt]', 'upnext'],
    ['[data-tab=ticker]', 'ticker'], ['[data-tab=bg]', 'bg1', 'bg9'], ['#full', 'full', null, true], ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => [`.ov[data-i="${n - 1}"] .num`, 'ov' + n])];
  const keyFirst = (id, s) => { const a = KEYACT.find(x => x.id === id); const k = a && keysOf(a, s)[0]; return k ? keyShow(k) : ''; };
  function keyHints(s) {
    for (const [sel, id, id2, parent] of KEYHINT) {
      let el = document.querySelector(sel); if (!el) continue; if (parent) el = el.closest('[title]');
      const k = keyFirst(id, s), k2 = id2 ? keyFirst(id2, s) : '', hint = k && k2 ? k + '-' + k2 : k;
      el.title = el.title.replace(/ \([^()]*\)$/, '') + (hint ? ' (' + hint + ')' : '');
    }
    [['#take', 'take'], ['#words', 'words'], ['#clearMain', 'clear']].forEach(([sel, id]) => { const sm = document.querySelector(sel + ' small'); if (sm) sm.textContent = keyFirst(id, s); });
  }
  APP.onState(drawKeys);
})();
