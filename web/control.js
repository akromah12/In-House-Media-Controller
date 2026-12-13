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

  // ---------- tabs
  const tab = name => { $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name)); $$('.tab').forEach(t => t.classList.toggle('on', t.id === 't-' + name)); store.set('tab', name); };
  $$('#tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
  tab(store.get('tab', 'lyrics'));
  if (!$('.tab.on')) tab('lyrics');

  // ---------- describe what is up
  const what = m => !m ? '' : m.type === 'lyrics' ? 'Lyrics' + (APP.state.settings.lyrics !== 'ld' && APP.state.live ? ': ' + String(APP.state.live.song).split('/').pop() : '') + (m.layout === 'lt' ? ' (lower third)' : '')
    : m.type === 'bible' ? (m.follow ? 'Bible: follows BibleShow' : 'Bible: ' + (m.ref || '')) + (m.layout === 'lt' ? ' (lower third)' : '')
    : m.type === 'announce' ? 'Announcement: ' + ((m.fields || {}).headline || '')
    : m.type === 'slide' ? m.deck + ': slide ' + (m.index + 1) + ' of ' + m.count : m.type;

  // ---------- state to buttons
  let last = store.get('lastWords', 'lyrics');   // A: the last of Lyrics / Bible
  APP.onState(s => {
    $('#pvWhat').textContent = what(s.preview.main);
    $('#pgWhat').textContent = [what(s.program.main), s.program.words === false ? '(words hidden)' : ''].filter(Boolean).join(' ');
    $('#words').classList.toggle('off', s.program.words === false);
    $('#words').firstChild.textContent = s.program.words === false ? 'Words off' : 'Words on';
    $('#stinger').checked = !!s.settings.stinger;
    $('#ownBg').checked = !!s.settings.ownBg;
    if (document.activeElement !== $('#setLd')) $('#setLd').value = s.settings.ld || '';
    if (document.activeElement !== $('#setBs')) $('#setBs').value = s.settings.bs || '';
    $$('.tile').forEach(t => { t.classList.toggle('live', t.dataset.key === bgKey(s.program.bg)); t.classList.toggle('pvbg', !!s.preview.bg && t.dataset.key === bgKey(s.preview.bg)); });
  });

  // ---------- Preview / Take
  const toPreview = main => APP.change(s => { s.preview.main = main; });
  // Take: everything waiting in Preview goes out: the words / verse / slide, a new background, overlays
  const take = () => APP.change(s => {
    s.program.main = clone(s.preview.main); s.program.words = true;
    if (s.preview.bg) { s.program.bg = s.preview.bg; s.preview.bg = null; if (s.settings.stinger) s.fx = { kind: 'stinger', id: Date.now() }; }
    s.preview.ov.forEach((o, i) => { if (o) { s.program.ov[i] = o; s.program.ovLast[i] = o; s.preview.ov[i] = null; } });
  });
  const clearMain = () => APP.change(s => { s.program.main = null; });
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
  const reparse = (L, two) => { const p = LYR.parse(liveText, { two }); return { items: p.items, credit: p.credit, index: L.index != null ? Math.min(L.index, p.items.length - 1) : null }; };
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
    await APP.change(s => { s.live = { song: name, items: p.items, credit: p.credit, index: null, on: true }; });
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
    const cur = $('#lyLines .ln.live'); if (cur) cur.scrollIntoView({ block: 'nearest' });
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
      const d = songRow(it.title + ' - ' + it.artist, '<small>' + esc(it.src) + '</small>');
      d.onclick = async () => {
        let words = it.lyrics;
        if (!words) { const g = await (await fetch('/__lyrics/get?artist=' + encodeURIComponent(it.artist) + '&title=' + encodeURIComponent(it.title))).json(); if (g.error) { d.querySelector('small').textContent = g.error; return; } words = g.lyrics; }
        edit('', '[ar:' + it.artist + ']\n\n' + words.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim() + '\n');
        $('#edName').value = it.title; $('#edMsg').textContent = 'From ' + it.src + '. Check the words, add [Verse] / [Chorus] if you like, then Save.';
      };
      box.appendChild(d);
    }
  }
  $('#olGo').onclick = online;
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
  async function kjFind() {
    const box = $('#kjList'); box.innerHTML = '<div class="empty">Looking...</div>';
    let r; try { r = await BIBLE.find($('#kjQ').value); } catch (e) { box.innerHTML = '<div class="empty">The Bible could not be read.</div>'; return; }
    box.innerHTML = r.verses.length ? '' : '<div class="empty">Nothing found. Try "John 3:16", "Ps 23" or a word.</div>';
    r.verses.forEach((v, i) => {
      const d = document.createElement('div'); d.className = 'it'; d.dataset.ref = v.ref;
      d.innerHTML = `<span><b>${esc(v.ref)}</b>${esc(v.text)}</span><button data-a="rd" title="Add to the rundown"><i class="bi bi-list-ol"></i></button><button title="Add to the set list">+</button>`;
      d.onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.a === 'rd') return rdBible(blOf(v)); if (b) return blAdd(blOf(v)); last = 'bible'; store.set('lastWords', last); toPreview(verseMain(v)); };
      box.appendChild(d);
    });
    // a reference: its first verse straight into Preview (Enter then shows it)
    if (r.picked && r.verses[0]) { await toPreview(verseMain(r.verses[0])); $('#kjQ').blur(); }
    markVerses(APP.state);
  }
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
          if (!a) { last = 'bible'; store.set('lastWords', last); return toPreview(blMain(it)); }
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
  $('#kjQ').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); kjFind(); } if (e.key === 'Escape') $('#kjQ').blur(); e.stopPropagation(); };
  // ↓ ↑ on a built-in verse: the next / previous verse (on the hall screen if one is up there, else in Preview)
  const verseStep = n => {
    const s = APP.state, where = s.program.main && s.program.main.type === 'bible' && s.program.main.at ? 'program' : s.preview.main && s.preview.main.type === 'bible' && s.preview.main.at ? 'preview' : null;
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

  // ---------- lower thirds
  const LTF = {
    speaker: [['name', 'Name'], ['title', 'Role / title']],
    program: [['label', 'Label (e.g. Now)'], ['program', 'Program item'], ['sub', 'Second line']],
    upnext: [['label', 'Label (e.g. Up Next)'], ['title', 'What is next'], ['detail', 'Who / details'], ['time', 'Time (- = none)']],
    custom: [['label', 'Label (- = none)'], ['line1', 'First line'], ['line2', 'Second line']],
  };
  const ltVals = store.get('lt', {});
  const ltForm = () => {
    const k = $('#ltKind').value, v = ltVals[k] = ltVals[k] || {};
    $('#ltFields').innerHTML = LTF[k].map(([f, l]) => `<label>${esc(l)}<input class="form-control form-control-sm" data-f="${f}" value="${esc(v[f] || '')}"></label>`).join('');
    $$('#ltFields input').forEach(i => i.oninput = () => { v[i.dataset.f] = i.value; store.set('lt', ltVals); });
    store.set('ltKind', k);
  };
  $('#ltKind').value = store.get('ltKind', 'speaker'); $('#ltKind').onchange = ltForm; ltForm();
  // an empty field is hidden ('-'), never the graphic's sample text
  const ltItem = kind => ({ kind: 'lt', lt: { kind, fields: Object.fromEntries(LTF[kind].map(([f]) => [f, ((ltVals[kind] || {})[f] || '').trim() || '-'])) } });

  // ---------- ticker
  const tk = store.get('ticker', { label: '', items: '', speed: 'normal' });
  $('#tkLabel').value = tk.label; $('#tkItems').value = tk.items; $('#tkSpeed').value = tk.speed;
  ['#tkLabel', '#tkItems', '#tkSpeed'].forEach(id => $(id).oninput = $(id).onchange = () => { tk.label = $('#tkLabel').value; tk.items = $('#tkItems').value; tk.speed = $('#tkSpeed').value; store.set('ticker', tk); });
  const tkItem = () => tk.items.trim() ? { kind: 'ticker', label: tk.label.trim() || '-', items: tk.items.trim(), speed: tk.speed } : null;

  // ---------- overlays 1-4 (like vMix): each section puts its graphic on an overlay; the number button puts it in / out
  const OVNAME = { lt: 'Lower third', ticker: 'Ticker', bug: 'Logo bug', spin: 'Spinning logo' };
  const OVDEF = { lt: 1, ticker: 2, bug: 3, spin: 4 };
  const ovCh = sec => store.get('ov.' + sec, OVDEF[sec]);            // which overlay a section uses (1-4)
  const ovDesc = o => !o ? '' : o.kind === 'lt' ? (({ speaker: 'Speaker', program: 'Program', upnext: 'Up Next', custom: 'Custom' })[o.lt.kind] || '') + ': ' + Object.values(o.lt.fields).filter(v => v && v !== '-').slice(0, 2).join(' · ')
    : o.kind === 'ticker' ? o.items.split('\n')[0] : o.kind === 'bug' ? (o.src ? decodeURIComponent(o.src.split('/').pop()) : 'church logo') : '';
  const ovItem = sec => sec === 'lt' ? ltItem($('#ltKind').value) : sec === 'ticker' ? tkItem() : sec === 'bug' ? Object.assign({ kind: 'bug' }, clone(APP.state.settings.bug)) : { kind: 'spin' };
  const ovNeed = sec => { tab(sec); toast('Type the ticker lines first', 'info'); };
  const ovPreview = sec => { const it = ovItem(sec); if (!it) return ovNeed(sec); return APP.change(s => { s.preview.ov[ovCh(sec) - 1] = it; }); };
  const ovOut = sec => { const it = ovItem(sec); if (!it) return ovNeed(sec); return APP.change(s => { const i = ovCh(sec) - 1; s.program.ov[i] = it; s.program.ovLast[i] = it; s.preview.ov[i] = null; }); };
  const ovHide = sec => APP.change(s => { s.program.ov.forEach((o, i) => { if (o && o.kind === sec) s.program.ov[i] = null; }); s.preview.ov.forEach((o, i) => { if (o && o.kind === sec) s.preview.ov[i] = null; }); });
  // the number button: out if it is on; else what waits in Preview on it, else what it showed last
  const ovToggle = i => APP.change(s => {
    if (s.program.ov[i]) { s.program.ov[i] = null; return; }
    const it = s.preview.ov[i] || s.program.ovLast[i]; if (!it) return;
    s.program.ov[i] = it; s.program.ovLast[i] = it; s.preview.ov[i] = null;
  });
  for (let i = 0; i < 4; i++) {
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

  // ---------- backgrounds: Hall Media, moving backgrounds, stills (the first nine get the keys 1-9)
  $('#vidSound').checked = store.get('vidSound', false); $('#vidSound').onchange = () => store.set('vidSound', $('#vidSound').checked);
  $('#vidOnce').checked = store.get('vidOnce', false); $('#vidOnce').onchange = () => store.set('vidOnce', $('#vidOnce').checked);
  $('#stinger').onchange = () => APP.change(s => { s.settings.stinger = $('#stinger').checked; });
  let bgs = [];
  // a background waits in Preview (it shows behind Preview's words) until Out / Take; Black (0) goes out at once
  const bgPreview = b => APP.change(s => { if (b.kind === 'video') { b.sound = $('#vidSound').checked; b.loop = !$('#vidOnce').checked; } s.preview.bg = b; });
  const setBg = (b, wipe) => APP.change(s => {
    if (b.kind === 'video') { b.sound = $('#vidSound').checked; b.loop = !$('#vidOnce').checked; }
    s.program.bg = b;
    if (wipe !== false && s.settings.stinger) s.fx = { kind: 'stinger', id: Date.now() };
  });
  async function loadBgs() {
    const list = async dir => { try { const r = await fetch('/__list?dir=' + dir); return r.ok ? (await r.json()).items || [] : []; } catch (e) { return []; } };
    let media = [];
    try { media = ((await (await fetch('/__media')).json()).items || []).filter(i => i.kind !== 'audio'); } catch (e) {}
    const overlays = await list('overlays'), stills = (await list('backgrounds')).filter(n => /^BG - .*\.(png|jpg|jpeg|webp)$/i.test(n));
    const motions = overlays.filter(n => /^MOTION - .*\.html$/i.test(n)).map(n => n.replace(/\.html$/i, ''));
    const thumbOf = name => { const s = stills.find(f => f.replace(/^BG - |\.\w+$/g, '') === name.replace(/^MOTION - /, '')); return s ? 'gfx/backgrounds/' + encodeURIComponent(s) : ''; };
    const M = media.map(i => ({ b: { kind: i.kind, src: APP.media(i.name), name: i.name }, label: i.name, thumb: i.kind === 'image' ? APP.media(i.name) : '', video: i.kind === 'video' ? APP.media(i.name) : '' }));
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
        t.title = it.label; t.onclick = () => bgPreview(it.b);
        el.appendChild(t);
      }
    };
    draw($('#mediaTiles'), M, 'Put pictures and videos in the Hall Media folder, then Refresh.');
    draw($('#motionTiles'), O, 'None.');
    draw($('#stillTiles'), S, 'None.');
    $$('.tile').forEach(t => t.classList.toggle('live', t.dataset.key === bgKey(APP.state.program.bg)));
    document.dispatchEvent(new Event('bgs'));
  }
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
    $('#shareState').textContent = !r ? 'The app did not answer.' : on ? 'On: the livestream app can read the lyrics and Bible from this computer.' : 'Off.';
    const box = $('#shareBox'); box.style.display = on ? '' : 'none';
    if (!on) return;
    const ip = (r.addresses || [])[0];
    if (!ip) { box.innerHTML = 'This computer is not on a network. Connect it to the same network (Wi-Fi or cable) as the vMix computer.'; return; }
    const words = ip + ':' + r.port, ld = ip + ':' + (r.ld || 4000);
    const copy = t => `<button class="small" data-copy="${APP.esc(t)}">Copy</button>`;
    box.innerHTML =
      `<b>vMix</b>: in the livestream app, Setup &gt; Graphics type (GT), type in <b>Words laptop</b>: <code>${words}</code>${copy(words)}<br>` +
      `then press <b>Test both</b>. Lyrics and Bible then follow this computer.<br>` +
      `<b>OBS</b> (lyrics): in the hymn graphics' address add <code>?ld=${ld}</code>${copy('?ld=' + ld)}<br>` +
      `<span class="hint">Older livestream app (1.0.15): put <code>${ip}</code> in "LyricDisplay computer" (lyrics only). This computer: ${APP.esc(r.name || '')} ${APP.esc(ip)}</span>`;
    box.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1500); }); });
  }
  const shareGet = async () => { try { drawShare(await (await fetch('/__share', { cache: 'no-store' })).json()); } catch (e) { drawShare(null); } };
  $('#shareOn').onclick = async () => { const on = $('#shareBtn').classList.contains('on'); drawShare(await APP.post('/__share?on=' + (on ? 0 : 1))); };
  $('#shareBtn').onclick = () => { tab('settings'); $('#share').scrollIntoView({ behavior: 'smooth' }); if (!$('#shareBtn').classList.contains('on')) $('#shareOn').click(); };
  shareGet();
  $('#ownBg').onchange = () => APP.change(s => { s.settings.ownBg = $('#ownBg').checked; });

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
    } catch (e) {
      $('#display').innerHTML = '<option>(in the app only)</option>'; $('#display').disabled = true;
    }
  }
  const setOut = async o => { await APP.post('/__output', o); setTimeout(displays, 400); };
  $('#display').onchange = () => setOut({ display: $('#display').value, show: true });
  $('#full').onchange = () => setOut({ full: $('#full').checked, show: true });
  $('#showOut').onclick = () => setOut({ show: !out.visible });
  displays(); setInterval(displays, 5000);

  // ---------- presentations: slide pictures (made by the app from PowerPoint / Keynote / PDF / a folder of pictures)
  let decks = [], deck = store.get('deck', '');
  const slideOf = (d, i) => ({ type: 'slide', deck: d.name, index: i, file: d.slides[i], count: d.slides.length });
  const slideUrl = (d, f) => '/__slide/' + encodeURIComponent(d) + '/' + encodeURIComponent(f);
  async function loadDecks() {
    try { decks = ((await (await fetch('/__pres', { cache: 'no-store' })).json()).decks) || []; } catch (e) { decks = []; }
    if (!decks.some(d => d.name === deck)) deck = decks[0] ? decks[0].name : '';
    drawDecks();
  }
  function drawDecks() {
    $('#prDecks').innerHTML = decks.length ? '' : '<div class="empty">No presentations yet: import one.</div>';
    for (const d of decks) {
      const b = document.createElement('button');
      b.textContent = d.name + ' (' + d.slides.length + ')'; b.classList.toggle('on', d.name === deck);
      b.onclick = () => { deck = d.name; store.set('deck', deck); drawDecks(); };
      $('#prDecks').appendChild(b);
    }
    const d = decks.find(x => x.name === deck);
    $('#prBar').style.display = d ? '' : 'none';
    $('#prSlides').innerHTML = '';
    if (!d) return;
    $('#prName').textContent = d.name;
    d.slides.forEach((f, i) => {
      const t = document.createElement('div');
      t.className = 'tile'; t.dataset.slide = d.name + '|' + i;
      t.style.backgroundImage = `url("${slideUrl(d.name, f)}")`;
      t.innerHTML = `<em>${i + 1}</em>`;
      t.onclick = () => toPreview(slideOf(d, i));
      $('#prSlides').appendChild(t);
    });
    markSlides(APP.state);
  }
  function markSlides(s) {
    const at = m => m && m.type === 'slide' ? m.deck + '|' + m.index : '';
    const pg = at(s.program.main), pv = at(s.preview.main);
    $$('#prSlides .tile').forEach(t => { t.classList.toggle('prog', t.dataset.slide === pg); t.classList.toggle('prev', t.dataset.slide === pv && pv !== pg); });
  }
  APP.onState(markSlides);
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
  $('#prDel').onclick = async () => { if (!deck || !(await ask('Delete these slides?', 'The slide pictures of "' + deck + '" are deleted. Your original file is not touched.', 'Delete'))) return; await APP.post('/__pres/delete?name=' + encodeURIComponent(deck)); deck = ''; loadDecks(); };
  // P: the chosen presentation to Preview (the slide in Preview, or the first)
  const pres = () => {
    const d = decks.find(x => x.name === deck); if (!d) { tab('pres'); return; }
    const m = APP.state.preview.main, i = m && m.type === 'slide' && m.deck === d.name ? m.index : 0;
    return toPreview(slideOf(d, i));
  };
  // arrows / clicker: the slide on the hall screen if one is up, otherwise the one in Preview
  const step = n => APP.change(s => {
    const where = s.program.main && s.program.main.type === 'slide' ? 'program' : s.preview.main && s.preview.main.type === 'slide' ? 'preview' : null;
    if (!where) return;
    const m = s[where].main, d = decks.find(x => x.name === m.deck);
    if (!d) return;
    const i = Math.max(0, Math.min(d.slides.length - 1, m.index + n));
    s[where].main = slideOf(d, i);
    if (where === 'program' && s.preview.main && s.preview.main.type === 'slide' && s.preview.main.deck === d.name) s.preview.main = slideOf(d, Math.min(d.slides.length - 1, i + 1));   // Preview: the next slide
  });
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
  const MAIN = { lyrics: { pv: () => lyrics(), t: 'lyrics' }, bible: { pv: biblePreview, t: 'bible' }, pres: { pv: () => pres(), t: 'slide' }, announce: { pv: anPreview, t: 'announce' } };
  const isT = (m, t) => !!(m && m.type === t);
  const secOut = async sec => {
    const S = MAIN[sec];
    if (!isT(APP.state.preview.main, S.t)) { const r = S.pv(); if (!r) return; await r; }
    if (!isT(APP.state.preview.main, S.t)) return;
    return APP.change(s => { s.program.main = clone(s.preview.main); s.program.words = true; });
  };
  const secHide = sec => APP.change(s => { if (isT(s.program.main, MAIN[sec].t)) s.program.main = null; });
  const bgOut = () => APP.change(s => { if (!s.preview.bg) return; s.program.bg = s.preview.bg; s.preview.bg = null; if (s.settings.stinger) s.fx = { kind: 'stinger', id: Date.now() }; });
  $$('.pob').forEach(p => {
    const sec = p.dataset.sec, ov = OVDEF[sec] != null;
    p.innerHTML = (sec === 'bg' ? '<span class="hint m-0 me-2">Click a background for Preview</span>' : '<button class="btn btn-sm btn-outline-primary" data-a="pv"><i class="bi bi-eye"></i> Preview</button>')
      + '<button class="btn btn-sm btn-danger" data-a="out"><i class="bi bi-play-fill"></i> Out</button>'
      + '<button class="btn btn-sm btn-outline-secondary" data-a="hide"><i class="bi bi-eye-slash"></i> ' + (sec === 'bg' ? 'Black' : 'Hide') + '</button>'
      + (ov ? `<div class="input-group input-group-sm w-auto ms-2"><span class="input-group-text">on overlay</span><select class="form-select form-select-sm ovsel">${[1, 2, 3, 4].map(n => `<option ${n === ovCh(sec) ? 'selected' : ''}>${n}</option>`).join('')}</select></div>` : '')
      + '<span class="st"></span>';
    const a = n => p.querySelector(`[data-a="${n}"]`);
    if (ov) {
      a('pv').onclick = () => ovPreview(sec); a('out').onclick = () => ovOut(sec); a('hide').onclick = () => ovHide(sec);
      p.querySelector('.ovsel').onchange = e => store.set('ov.' + sec, +e.target.value);
    } else if (sec === 'bg') { a('out').onclick = bgOut; a('hide').onclick = () => setBg({ kind: 'black' }); }
    else { a('pv').onclick = () => MAIN[sec].pv(); a('out').onclick = () => secOut(sec); a('hide').onclick = () => secHide(sec); }
  });
  APP.onState(s => $$('.pob').forEach(p => {
    const sec = p.dataset.sec, st = p.querySelector('.st');
    let on, pv;
    if (OVDEF[sec] != null) { on = s.program.ov.some(o => o && o.kind === sec); pv = s.preview.ov.some(o => o && o.kind === sec); }
    else if (sec === 'bg') { on = false; pv = !!s.preview.bg; }
    else { on = isT(s.program.main, MAIN[sec].t); pv = isT(s.preview.main, MAIN[sec].t); }
    st.className = 'st' + (on ? ' on' : pv ? ' pv' : '');
    st.textContent = on ? 'On the hall screen' : pv ? 'In Preview' : '';
  }));

  // ---------- logo bug: the church's, or the operator's own picture; corner, size, see-through
  const bugSet = fn => APP.change(s => { fn(s.settings.bug); s.program.ov.forEach((o, i) => { if (o && o.kind === 'bug') s.program.ov[i] = Object.assign({ kind: 'bug' }, clone(s.settings.bug)); }); });
  $('#bugSrc').onchange = () => bugSet(b => { b.src = $('#bugSrc').value; });
  $('#bugPos').onchange = () => bugSet(b => { b.pos = $('#bugPos').value; });
  $('#bugSize').oninput = () => bugSet(b => { b.size = +$('#bugSize').value; });
  $('#bugAlpha').oninput = () => bugSet(b => { b.alpha = +$('#bugAlpha').value; });
  const pics = () => bgs.filter(x => x.b.kind === 'image');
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
  const rdIcon = c => { const m = c.main; return m ? ({ lyrics: 'music-note-beamed', bible: 'book', slide: 'easel2', announce: 'megaphone' })[m.type] || 'collection-play'
    : (c.ov || []).some(Boolean) ? ({ lt: 'person-badge', ticker: 'newspaper', bug: 'stars', spin: 'stars' })[(c.ov || []).find(Boolean).kind] : c.bg ? 'image' : 'dot'; };
  const rdDesc = c => [c.main ? what(c.main) : '', ...(c.ov || []).map((o, i) => o ? 'Overlay ' + (i + 1) + ': ' + OVNAME[o.kind] : '').filter(Boolean), c.bg ? 'Background: ' + (c.bg.name || c.bg.kind) : ''].filter(Boolean).join(' · ');
  let rdAt = store.get('rdAt', -1), rdLive = store.get('rdLive', -1);
  async function rdCue(i) {
    const R = APP.state.rundown, it = R[i]; if (!it || it.head) return;
    rdAt = i; store.set('rdAt', i);
    const c = it.cue;
    if (c.song && APP.state.settings.lyrics !== 'ld' && (!APP.state.live || APP.state.live.song !== c.song)) await openSong(c.song);
    await APP.change(s => { if (c.main) s.preview.main = clone(c.main); if (c.bg) s.preview.bg = clone(c.bg); (c.ov || []).forEach((o, j) => { if (o) s.preview.ov[j] = clone(o); }); });
    drawRundown(APP.state);
  }
  const rdNext = () => { const R = APP.state.rundown; let i = rdAt; do { i++; } while (i < R.length && R[i].head); if (i < R.length) rdCue(i); else toast('That was the last cue', 'info'); };
  const rdGo = async () => { await take(); if (rdAt >= 0) { rdLive = rdAt; store.set('rdLive', rdLive); } drawRundown(APP.state); };
  $('#rdNext').onclick = rdNext;
  $('#rdGo').onclick = rdGo;
  $('#rdAdd').onclick = async () => {
    const s = APP.state, c = { main: clone(s.preview.main), bg: clone(s.preview.bg), ov: clone(s.preview.ov) };
    if (!c.main && !c.bg && !c.ov.some(Boolean)) { Swal.fire({ icon: 'info', title: 'Preview is empty', text: 'Set something up in Preview first (a song, a verse, a slide, a lower third...), then add it.' }); return; }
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
    if (!a.length && !b.length) { Swal.fire({ icon: 'info', title: 'The set lists are empty', text: 'Add songs (Lyrics) and scriptures (Bible) to their set lists first.' }); return; }
    rdPush([...(a.length ? [{ label: 'Songs', head: true, cue: {} }] : []), ...a, ...(b.length ? [{ label: 'Scriptures', head: true, cue: {} }] : []), ...b]);
    toast('Added ' + a.length + ' songs and ' + b.length + ' scriptures');
  };
  $('#rdNote').onclick = async () => { const label = await askText('Heading', 'Opening'); if (label) APP.change(t => { t.rundown.push({ id: Date.now(), label, head: true, cue: {} }); }); };
  $('#rdClear').onclick = async () => { if (await ask('Clear the rundown?', 'Every cue is taken out.', 'Clear')) { rdAt = rdLive = -1; store.set('rdAt', -1); store.set('rdLive', -1); APP.change(t => { t.rundown = []; }); } };
  let rdDrawn = '', rdDrag = null;
  function drawRundown(s) {
    const R = s.rundown || [], key = JSON.stringify(R.map(x => [x.id, x.label])) + rdAt + '|' + rdLive;
    if (key === rdDrawn) return; rdDrawn = key;
    const box = $('#rdList'); box.innerHTML = R.length ? '' : '<div class="empty">No cues yet. Set something up in Preview, then <b>Add Preview as a cue</b>.</div>';
    let n = 0;
    R.forEach((it, i) => {
      const d = document.createElement('div'); d.className = 'rd' + (it.head ? ' head' : '') + (i === rdAt ? ' pv' : '') + (i === rdLive ? ' pg' : ''); d.draggable = true;
      d.innerHTML = `<span class="n">${it.head ? '' : ++n}</span><i class="ic bi bi-${it.head ? 'bookmark' : rdIcon(it.cue)}"></i><div class="nm"><b>${esc(it.label)}</b>${it.head ? '' : `<small>${esc(rdDesc(it.cue))}</small>`}</div>`
        + `<div class="act">${it.head ? '' : '<button data-a="go" title="Out now"><i class="bi bi-play-fill"></i></button>'}<button data-a="up" title="Up"><i class="bi bi-arrow-up"></i></button><button data-a="down" title="Down"><i class="bi bi-arrow-down"></i></button><button data-a="x" title="Take out"><i class="bi bi-x-lg"></i></button></div>`;
      d.onclick = async e => {
        const b = e.target.closest('button'), a = b && b.dataset.a;
        if (!a) return rdCue(i);
        if (a === 'go') { await rdCue(i); return rdGo(); }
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

  // arrows / PgUp / PgDn / a clicker move what is on the hall screen: slides, the built-in Bible verse, or the song's line
  // (when the hall screen shows none of those: what is in Preview)
  const move = n => {
    const s = APP.state, pg = s.program.main, pv = s.preview.main;
    if (pg && pg.type === 'slide') return step(n);
    if (pg && pg.type === 'bible' && pg.at) return verseStep(n);
    if (s.settings.lyrics !== 'ld' && s.live && (!pg || pg.type === 'lyrics')) return lineStep(n);
    if (pv && pv.type === 'slide') return step(n);
    if (pv && pv.type === 'bible' && pv.at) return verseStep(n);
    if (s.settings.lyrics !== 'ld' && s.live) return lineStep(n);
  };

  // ---------- keys
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) { if (e.key === 'Escape') t.blur(); return; }
    if (document.querySelector('.swal2-container')) return;   // a question is open
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const act = {
      Enter: take, ' ': words, Escape: clearMain, l: lyrics, b: bible, p: pres,
      ArrowRight: () => move(1), ArrowDown: () => move(1), PageDown: () => move(1), ArrowLeft: () => move(-1), ArrowUp: () => move(-1), PageUp: () => move(-1),
      a: async () => { if (last === 'bible') { if (APP.state.settings.bible === 'bs') await bibleFollow(); } else await lyrics(); take(); },
      0: () => setBg({ kind: 'black' }), t: ticker, n: upNext, o: () => fx('logo'), c: () => B.campReveal && fx('camp'), r: () => ovPreview('spin'), F1: () => ovToggle(0), F2: () => ovToggle(1), F3: () => ovToggle(2), F4: () => ovToggle(3),
      s: () => APP.change(s => { s.settings.stinger = !s.settings.stinger; }),
      f: () => setOut({ full: !$('#full').checked, show: true }),
    }[k] || (/^[1-9]$/.test(k) && bgs[+k - 1] ? () => bgPreview(bgs[+k - 1].b) : null);
    if (act) { e.preventDefault(); act(); }
  });
})();
