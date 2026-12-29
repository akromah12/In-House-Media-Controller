(function () {
  const $ = s => document.querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let tok = ''; try { tok = localStorage.getItem('tok') || ''; } catch (e) {} let st = null, off = 0;
  const api = async (p, b) => { const r = await fetch('/api/' + p, { method: b ? 'POST' : 'GET', headers: { 'X-Token': tok, 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined, cache: 'no-store' }); const j = await r.json(); if (r.status === 401) login(); return Object.assign(j, { code: r.status }); };
  const login = m => { $('#app').hidden = true; $('#login').hidden = false; if (m) $('#lmsg').textContent = m; };
  const send = (a, v) => { if (navigator.vibrate) navigator.vibrate(12); api('do', { a, v: v == null ? '' : String(v) }).then(() => setTimeout(look, 90)).catch(() => {}); };
  $('#pin').oninput = async e => { const p = e.target.value.replace(/\D/g, ''); if (p.length < 6) return; e.target.value = ''; try { const r = await (await fetch('/api/login', { method: 'POST', body: JSON.stringify({ pin: p }) })).json(); if (!r.token) return login(r.error === 'PIN' ? 'That is not the PIN. Try again.' : r.error); tok = r.token; try { localStorage.setItem('tok', tok); } catch (x) {} look(); } catch (x) { login('The app does not answer.'); } };
  const html = (e, h) => { if (e.__h !== h) { e.__h = h; e.innerHTML = h; } }, on = (e, v, c) => e.classList.toggle(c || 'on', !!v), clock = t => { const s = Math.max(0, Math.floor((Date.now() - off - t) / 1000)); return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const btn = (a, v, t, o, c) => `<button data-a="${a}" data-v="${esc(v)}" class="${o ? c || 'on' : ''}">${esc(t)}</button>`;
  function draw() {
    const s = st; $('#login').hidden = true; $('#app').hidden = false; $('#name').textContent = s.name || 'In House';
    html($('#tags'), (s.stream ? `<span class="tag${s.stream.re || s.stream.slow ? ' w' : ''}">${s.stream.re ? 'RECONNECTING' : 'LIVE'} ${clock(s.stream.since)}</span> ` : '') + (s.rec ? `<span class="tag">REC ${clock(s.rec.since)}</span>` : ''));
    document.querySelectorAll('#dest button').forEach(b => on(b, b.dataset.a.slice(4).toLowerCase() === s.dest));
    $('#nHall').textContent = s.hall || 'Nothing'; $('#nLive').textContent = s.live || 'Nothing'; $('#nPv').textContent = s.preview || 'Empty';
    $('#bWords').textContent = s.words ? 'Words on' : 'Words off'; on($('#bWords'), !s.words, 'gold'); $('#bMute').textContent = s.muted ? 'Muted' : 'Mute'; on($('#bMute'), s.muted, 'red');
    html($('#ovs'), s.ov.map((o, i) => o[1] || o[0] ? btn('ov' + (i + 1), '', (i + 1) + '  ' + (o[1] || 'Overlay'), o[0], 'red') : '').join('') || '<p style="color:var(--m)">Nothing on the overlays yet.</p>');
    html($('#lcams'), s.cams.map(c => btn('livecam', c[0], c[1], c[0] === s.livecam)).join('') || '<p style="color:var(--m)">No cameras yet.</p>'); html($('#cams'), s.cams.map(c => btn('cam', c[0], c[1])).join(''));
    on($('#bCo'), s.camOnly); on($('#bBl'), s.black, 'red'); on($('#bFo'), !s.follow, 'gold'); html($('#holds'), s.holds.map(h => btn('hold', h[0], h[1], h[0] === s.hold, 'red')).join(''));
    $('#go span').textContent = s.stream ? 'End the stream' : 'Go live'; on($('#go'), s.stream, 'red'); $('#bRec').textContent = s.rec ? 'Stop recording' : 'Record'; on($('#bRec'), s.rec, 'red');
    $('#song').textContent = s.song || 'No song is open'; html($('#lines'), s.lines.map((l, i) => /^\[.*\]$/.test(l) ? `<div class="hd">${esc(l.slice(1, -1))}</div>` : btn('line', i, l, i === s.line, 'red')).join(''));
    html($('#sq'), (s.quick || []).map(t => btn('stageMsg', t, t, t === s.stageMsg, 'gold')).join(''));
    html($('#rd'), s.rundown.map((r, i) => r[1] ? `<div class="hd">${esc(r[0])}</div>` : btn('rd', i, r[0])).join('') || '<p style="color:var(--m)">The rundown is empty.</p>');
  }
  let busy = false;
  async function look() { if (!tok) return login(); if (busy) return; busy = true; try { const j = await api('status'); if (j.code === 200 && j.ov) { st = j; draw(); } else if (j.code === 200) { $('#login').hidden = false; $('#lmsg').textContent = 'Waiting for the app…'; } } catch (e) { $('#name').textContent = 'No connection…'; } busy = false; }
  document.addEventListener('click', e => { const n = e.target.closest('nav button'); if (n) { document.querySelectorAll('nav button').forEach(b => on(b, b === n)); document.querySelectorAll('section[id]').forEach(x => on(x, x.id === 's-' + n.dataset.s)); scrollTo(0, 0); return; } const b = e.target.closest('[data-a]'); if (b) send(b.dataset.a, b.dataset.v); });
  $('#ssend').onclick = () => { const t = $('#smsg').value.trim(); if (t) { send('stageMsg', t); $('#smsg').blur(); } };
  let h = 0; const g = $('#go'), up = () => { clearTimeout(h); g.classList.remove('dn'); };
  g.onpointerdown = () => { g.classList.add('dn'); h = setTimeout(() => { up(); send(st && st.stream ? 'streamEnd' : 'streamGo'); }, 1200); }; ['pointerup', 'pointerleave', 'pointercancel'].forEach(x => g.addEventListener(x, up)); g.oncontextmenu = e => e.preventDefault();
  setInterval(look, 500); look();
})();
