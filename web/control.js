/* The Control window: set things up in Preview, Take them to the hall screen; backgrounds, lower thirds, the ticker and
   animations go straight to the hall screen. Every button has a key (see the footer). */
(async function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const store = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('ih.' + k)); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => localStorage.setItem('ih.' + k, JSON.stringify(v)) };
  const esc = APP.esc;
  const bgKey = b => b ? [b.kind, b.src || b.name || ''].join('|') : '';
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

  // ---------- describe what is up
  const what = m => !m ? '' : m.type === 'lyrics' ? 'Lyrics' + (m.layout === 'lt' ? ' (lower third)' : '')
    : m.type === 'bible' ? (m.follow ? 'Bible: follows BibleShow' : 'Bible: ' + (m.ref || '')) + (m.layout === 'lt' ? ' (lower third)' : '')
    : m.type === 'announce' ? 'Announcement: ' + ((m.fields || {}).headline || '')
    : m.type === 'slide' ? m.deck + ': slide ' + (m.index + 1) + ' of ' + m.count : m.type;

  // ---------- state to buttons
  let last = store.get('lastWords', 'lyrics');   // A: the last of Lyrics / Bible
  APP.onState(s => {
    $('#pvWhat').textContent = what(s.preview.main);
    $('#pgWhat').textContent = [what(s.program.main), s.program.words === false ? '(words hidden)' : '', s.program.lt ? '+ lower third' : '', s.program.ticker ? '+ ticker' : '', s.program.loop ? '+ spin logo' : ''].filter(Boolean).join(' ');
    $('#words').classList.toggle('off', s.program.words === false);
    $('#words').firstChild.textContent = s.program.words === false ? 'Words off' : 'Words on';
    $('#stinger').checked = !!s.settings.stinger;
    $('#ownBg').checked = !!s.settings.ownBg;
    if (document.activeElement !== $('#setLd')) $('#setLd').value = s.settings.ld || '';
    if (document.activeElement !== $('#setBs')) $('#setBs').value = s.settings.bs || '';
    $$('.tile').forEach(t => t.classList.toggle('live', t.dataset.key === bgKey(s.program.bg)));
  });

  // ---------- Preview / Take
  const toPreview = main => APP.change(s => { s.preview.main = main; });
  const take = () => APP.change(s => { s.program.main = s.preview.main ? JSON.parse(JSON.stringify(s.preview.main)) : null; s.program.words = true; });
  const clearMain = () => APP.change(s => { s.program.main = null; });
  const words = () => APP.change(s => { s.program.words = s.program.words === false; });
  $('#take').onclick = take;
  $('#clearMain').onclick = clearMain;
  $('#words').onclick = words;

  // ---------- lyrics
  $('#lyLayout').value = store.get('lyLayout', 'fs');
  $('#lyLayout').onchange = () => store.set('lyLayout', $('#lyLayout').value);
  const lyrics = () => { last = 'lyrics'; store.set('lastWords', last); return toPreview({ type: 'lyrics', layout: $('#lyLayout').value }); };
  $('#lyGo').onclick = lyrics;
  if (window.HYMN) HYMN.onUpdate(x => {
    $('#ldPill').classList.toggle('ok', !!x.connected);
    $('#lyNow').innerHTML = !x.connected ? 'Not connected to LyricDisplay (is it running on this computer?).'
      : !x.songKey ? 'Connected. No song loaded in LyricDisplay.'
      : '<b>' + esc([x.number, x.title].filter(Boolean).join(' · ')) + '</b>' + (x.credit ? ' · ' + esc(x.credit) : '') + '\n'
        + (x.section ? esc(x.section) + ': ' : '') + esc(x.text || x.translation || '(no line selected)') + (x.visible ? '' : '\n(LyricDisplay output is off: the words are hidden)');
  });

  // ---------- Bible
  $('#biLayout').value = store.get('biLayout', 'fs');
  $('#biLayout').onchange = () => store.set('biLayout', $('#biLayout').value);
  const bible = () => { last = 'bible'; store.set('lastWords', last); return toPreview({ type: 'bible', layout: $('#biLayout').value, follow: true }); };
  $('#biFollow').onclick = bible;
  $('#biTyped').onclick = () => toPreview({ type: 'bible', layout: $('#biLayout').value, ref: $('#biRef').value.trim(), text: $('#biText').value.trim(), version: $('#biVer').value.trim() });
  const bsLook = async () => {
    const v = await APP.bibleNow(APP.state.settings.bs);
    $('#bsPill').classList.toggle('ok', !!v);
    $('#biNow').innerHTML = v ? '<b>' + esc(v.ref) + '</b> ' + esc(v.version) + '\n' + esc(v.text) : 'No verse from BibleShow (is its Data output on?).';
  };
  setInterval(bsLook, 2000); bsLook();

  // ---------- announcement
  const anIds = { kicker: '#anKicker', headline: '#anHead', body: '#anBody', date: '#anDate', place: '#anPlace' };
  const anSaved = store.get('announce', {});
  for (const [k, id] of Object.entries(anIds)) { $(id).value = anSaved[k] || ''; $(id).oninput = () => { anSaved[k] = $(id).value; store.set('announce', anSaved); }; }
  $('#anGo').onclick = () => toPreview({ type: 'announce', fields: Object.fromEntries(Object.entries(anIds).map(([k, id]) => [k, $(id).value.trim() || '-'])) });

  // ---------- lower thirds (straight to the hall screen)
  const LTF = {
    speaker: [['name', 'Name'], ['title', 'Role / title']],
    program: [['label', 'Label (e.g. Now)'], ['program', 'Program item'], ['sub', 'Second line']],
    upnext: [['label', 'Label (e.g. Up Next)'], ['title', 'What is next'], ['detail', 'Who / details'], ['time', 'Time (- = none)']],
    custom: [['label', 'Label (- = none)'], ['line1', 'First line'], ['line2', 'Second line']],
  };
  const ltVals = store.get('lt', {});
  const ltForm = () => {
    const k = $('#ltKind').value, v = ltVals[k] = ltVals[k] || {};
    $('#ltFields').innerHTML = LTF[k].map(([f, l]) => `<label>${esc(l)}<input data-f="${f}" value="${esc(v[f] || '')}"></label>`).join('');
    $$('#ltFields input').forEach(i => i.oninput = () => { v[i.dataset.f] = i.value; store.set('lt', ltVals); });
    store.set('ltKind', k);
  };
  $('#ltKind').value = store.get('ltKind', 'speaker'); $('#ltKind').onchange = ltForm; ltForm();
  // an empty field is hidden ('-'), never the graphic's sample text
  const ltShow = kind => APP.change(s => { s.program.lt = { kind, fields: Object.fromEntries(LTF[kind].map(([f]) => [f, ((ltVals[kind] || {})[f] || '').trim() || '-'])) }; });
  $('#ltShow').onclick = () => ltShow($('#ltKind').value);
  $('#ltHide').onclick = () => APP.change(s => { s.program.lt = null; });
  const upNext = () => APP.state.program.lt && APP.state.program.lt.kind === 'upnext' ? APP.change(s => { s.program.lt = null; }) : ltShow('upnext');

  // ---------- ticker
  const tk = store.get('ticker', { label: '', items: '', speed: 'normal' });
  $('#tkLabel').value = tk.label; $('#tkItems').value = tk.items; $('#tkSpeed').value = tk.speed;
  ['#tkLabel', '#tkItems', '#tkSpeed'].forEach(id => $(id).oninput = $(id).onchange = () => { tk.label = $('#tkLabel').value; tk.items = $('#tkItems').value; tk.speed = $('#tkSpeed').value; store.set('ticker', tk); });
  const tickerOn = () => !tk.items.trim() ? (tab('ticker'), $('#tkItems').focus()) : APP.change(s => { s.program.ticker = { label: tk.label.trim() || '-', items: tk.items.trim(), speed: tk.speed }; });
  $('#tkOn').onclick = tickerOn;
  $('#tkOff').onclick = () => APP.change(s => { s.program.ticker = null; });
  const ticker = () => APP.state.program.ticker ? APP.change(s => { s.program.ticker = null; }) : tickerOn();

  // ---------- backgrounds: Hall Media, moving backgrounds, stills (the first nine get the keys 1-9)
  $('#vidSound').checked = store.get('vidSound', false); $('#vidSound').onchange = () => store.set('vidSound', $('#vidSound').checked);
  $('#vidOnce').checked = store.get('vidOnce', false); $('#vidOnce').onchange = () => store.set('vidOnce', $('#vidOnce').checked);
  $('#stinger').onchange = () => APP.change(s => { s.settings.stinger = $('#stinger').checked; });
  let bgs = [];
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
        t.title = it.label; t.onclick = () => setBg(it.b);
        el.appendChild(t);
      }
    };
    draw($('#mediaTiles'), M, 'Put pictures and videos in the Hall Media folder, then Refresh.');
    draw($('#motionTiles'), O, 'None.');
    draw($('#stillTiles'), S, 'None.');
    $$('.tile').forEach(t => t.classList.toggle('live', t.dataset.key === bgKey(APP.state.program.bg)));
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
  const spin = () => APP.change(s => { s.program.loop = s.program.loop === 'spin' ? null : 'spin'; });
  $('#spinGo').onclick = spin;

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
      t.ondblclick = () => APP.change(s => { s.preview.main = slideOf(d, i); s.program.main = slideOf(d, i); s.program.words = true; });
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
  $('#prDel').onclick = async () => { if (!deck || !confirm('Delete the slide pictures of "' + deck + '"? (Your original file is not touched.)')) return; await APP.post('/__pres/delete?name=' + encodeURIComponent(deck)); deck = ''; loadDecks(); };
  // P: the chosen presentation to Preview (the slide in Preview, or the first)
  const pres = () => {
    const d = decks.find(x => x.name === deck); if (!d) { tab('pres'); return; }
    const m = APP.state.preview.main, i = m && m.type === 'slide' && m.deck === d.name ? m.index : 0;
    return toPreview(slideOf(d, i));
  };
  $('#prGo').onclick = pres;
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

  // ---------- keys
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) { if (e.key === 'Escape') t.blur(); return; }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const act = {
      Enter: take, ' ': words, Escape: clearMain, l: lyrics, b: bible, p: pres,
      ArrowRight: () => step(1), ArrowDown: () => step(1), PageDown: () => step(1), ArrowLeft: () => step(-1), ArrowUp: () => step(-1), PageUp: () => step(-1),
      a: async () => { await (last === 'bible' ? bible() : lyrics()); take(); },
      0: () => setBg({ kind: 'black' }), t: ticker, n: upNext, o: () => fx('logo'), c: () => B.campReveal && fx('camp'), r: spin,
      s: () => APP.change(s => { s.settings.stinger = !s.settings.stinger; }),
      f: () => setOut({ full: !$('#full').checked, show: true }),
    }[k] || (/^[1-9]$/.test(k) && bgs[+k - 1] ? () => setBg(bgs[+k - 1].b) : null);
    if (act) { e.preventDefault(); act(); }
  });
})();
