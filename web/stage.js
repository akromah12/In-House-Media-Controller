/* The stage screen (stage.html). settings.stage = { size, h24, next, notes, light, of: 'hall' | 'live' }
   state.stage = { msg, flash (when it was sent), off, timer: { end | left, min } } (end = running until then, left = stopped) */
(function () {
  const $ = s => document.querySelector(s), html = (e, h) => { if (e.__h !== h) { e.__h = h; e.innerHTML = h; return true; } }, esc = APP.esc;
  let off = 0;
  // the biggest letters that fit the box
  function fit(b, max) {
    const d = b.querySelector(':scope > div'), H = b.clientHeight, W = b.clientWidth; if (!H || !d.textContent) return;
    const z = (APP.state.settings.stage || {}).size || 100; let lo = 10, hi = Math.min(max, H);
    for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; d.style.fontSize = m + 'px'; if (d.scrollHeight <= H && d.scrollWidth <= W) lo = m; else hi = m; }
    d.style.fontSize = Math.floor(lo * Math.min(100, z) / 100) + 'px';
  }
  const line = it => !it ? '' : typeof it === 'object' ? esc(it.mainLine) + (it.translation ? `<span class="tr">${esc(it.translation)}</span>` : '') : esc(it);
  const pic = (m, f) => `<img src="/__slide/${encodeURIComponent(m.deck)}/${encodeURIComponent(f || m.file)}" alt="">`;
  const words = m => { const f = m.fields || {}; return Object.values(f).filter(v => typeof v === 'string' && v && v !== '-' && !/^(https?:|\/|#|gfx\/)/.test(v)).slice(0, 5).join('\n'); };
  // one item: { what, h: its picture or words, pic }
  function item(m, s) {
    if (!m) return { what: '', h: '' };
    if (m.type === 'cam' && m.with) return item(m.with, s);
    if (m.type === 'slide') return { what: m.deck + '  ·  ' + (m.index + 1) + ' / ' + m.count, h: pic(m), pic: true };
    if (m.type === 'bible') return { what: (m.follow ? 'BibleShow' : m.ref || 'Bible') + (m.version && m.version !== '-' ? '  ·  ' + m.version : ''), h: esc(m.follow ? 'The verse in BibleShow' : m.text) };
    if (m.type === 'cam') return { what: 'Camera', h: '' };
    if (m.type === 'announce') return { what: 'Announcement', h: esc(words(m)) };
    return { what: m.label || m.name || '', h: esc(words(m) || m.label || '') };
  }
  function draw(s) {
    const C = s.settings.stage || {}, X = s.stage || {}, P = C.of === 'live' ? APP.mixProgram(s, APP.LIVE) : s.program, m = P.words === false ? null : P.main, own = s.settings.lyrics !== 'ld';
    document.body.classList.toggle('light', !!C.light); $('#off').style.display = X.off ? 'block' : 'none';
    let now = { what: '', h: '' }, next = '', note = '', nx = '';
    const ly = m && (m.type === 'lyrics' ? m : m.type === 'cam' && m.with && m.with.type === 'lyrics' ? m.with : null);
    if (ly && own) {
      const L = APP.songOf(s, P), I = L ? L.items : [], i = L ? L.index : null;
      let sec = ''; for (let k = i == null ? -1 : i; k >= 0; k--) if (LYR.isTag(I[k])) { sec = I[k].slice(1, -1); break; }
      let n = i == null ? 0 : i + 1, nt = ''; while (n < I.length && LYR.isTag(I[n])) { nt = I[n].slice(1, -1); n++; }
      now = { what: (L ? String(L.song).split('/').pop() : '') + (sec ? '  ·  ' + sec : ''), h: i == null ? '' : line(I[i]) };
      next = n < I.length ? line(I[n]) : L ? '<i>End of the song</i>' : ''; if (nt) nx = nt;
      if (C.notes !== false && L && L.notes) note = [L.notes[i], i > 0 && LYR.isTag(I[i - 1]) ? L.notes[i - 1] : ''].filter(Boolean).join('\n');
    } else if (ly) now = { what: 'LyricDisplay', h: 'The words are in LyricDisplay' };
    else if (m) { now = item(m, s); if (m.type === 'slide' && m.nx) next = pic(m, m.nx); }
    const V = s.preview || {};
    if (!next && V.main) { const v = V.main.type === 'lyrics' ? { what: s.live ? String(s.live.song).split('/').pop() : 'Lyrics', h: s.live && s.live.items ? line(s.live.items.find((x, i) => i >= (s.live.index || 0) && !LYR.isTag(x))) : '' } : item(V.main, s); next = v.h; nx = v.what; }
    const M = $('#main'), show = C.next !== false && !!next; M.className = (show ? '' : 'one') + (show && now.pic ? ' side' : '');
    $('#next').hidden = !show; $('#next small').textContent = 'Next' + (nx ? '  ·  ' + nx : '');
    $('#what').textContent = now.what; $('#now small').textContent = '';
    html($('#now > div'), now.h); html($('#next > div'), show ? next : ''); html($('#note'), esc(note));
    // after this: the rundown's next cue (the control page keeps which one: stage.after)
    $('#after').textContent = X.after ? 'After this: ' + X.after : '';
    const g = $('#msg'); g.classList.toggle('on', !!X.msg); g.textContent = X.msg || ''; g.classList.toggle('flash', !!(X.msg && X.flash && Date.now() - X.flash < 5000));
    fits();
  }
  const fits = () => { fit($('#now'), innerHeight * .24); fit($('#next'), innerHeight * .14); };
  const two = n => String(n).padStart(2, '0');
  function tick() {
    const s = APP.state, C = s.settings.stage || {}, d = new Date(), T = (s.stage || {}).timer;
    $('#clock').textContent = C.h24 ? two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()) : (d.getHours() % 12 || 12) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds());
    const e = $('#timer'); e.hidden = !T; if (!T) return;
    const ms = T.end ? T.end - Date.now() : T.left || 0, a = Math.abs(ms), x = Math.floor((ms < 0 ? a : Math.max(0, ms + 999)) / 1000);
    e.textContent = (ms < 0 ? '+' : '') + (x >= 3600 ? Math.floor(x / 3600) + ':' + two(Math.floor(x / 60) % 60) : Math.floor(x / 60)) + ':' + two(x % 60);
    e.className = ms < 0 ? 'over' : ms < 120000 ? 'warn' : '';
  }
  APP.onState(draw); setInterval(tick, 250); addEventListener('resize', fits); addEventListener('load', e => { if (e.target.tagName === 'IMG') fits(); }, true);
  if (document.fonts) document.fonts.ready.then(fits);
  // a tablet or TV on the network keeps its screen on
  const wake = () => { try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {} }; wake(); document.addEventListener('visibilitychange', wake);
})();
