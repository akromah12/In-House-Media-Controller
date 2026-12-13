/* Shared by Control and Output: the state (what Preview and the hall screen show) and how it reaches every page.
   The app's server keeps the state (/__state) and pushes each change to every page (/__events); if that stream is not
   there (a plain test server), the pages ask every half second instead.

   state = {
     program:  what the hall sees
       bg      { kind: 'image' | 'video' | 'motion' | 'black', src, name, loop, sound }
       main    null | { type: 'lyrics', layout: 'fs' | 'lt' }
                    | { type: 'bible', layout, follow: true } | { type: 'bible', layout, ref, text, version }
                    | { type: 'announce', fields: { kicker, headline, body, date, place } }
       words   false = main content hidden (Space), the background stays
       ov      [4 overlays] null | { kind: 'lt', lt: { kind: 'speaker' | 'program' | 'custom' | 'upnext', fields } }
                    | { kind: 'ticker', label, items, speed } | { kind: 'bug', src, pos, size, alpha } | { kind: 'spin' }
     preview:  { main }  set up here, then Take
     fx:       { kind: 'stinger' | 'logo' | 'camp', id }  one-off animation; id = when it was asked for (ms)
     live:     null | { song, items, index, credit, on }  the app's own song on the screen (lyrics.js items; index = the slide)
     setlist:  [song names]  this service's songs, in order
     bibleList: [{ref, text, version, at}]  this service's scriptures, in order (the Bible tab's set list)
     rundown:  [{id, label, head?, cue: {main, bg, ov, music, song}}]  the program rundown (Rundown section)
     annList / videoList / musicList: the announcement, video and music set lists
     vplay: the program video (src, paused, pos at time at, vol, muted, loop); music: the song playing (same, played by Control)
     program / preview: { main, bg (preview: a background waiting to go out), ov: [4 overlays: {kind: lt | ticker | bug | spin, ...}],
                          ovLast (program: what each overlay showed last, for its number button) }   preview.music: a song ready to play
     settings: { lyrics: 'app' (own songs) | 'ld' (follow LyricDisplay), bible: 'app' (built-in KJV) | 'bs' (follow BibleShow),
                 two: two short lines per slide, ld: LyricDisplay address, bs: BibleShow Output folder,
                 stinger: wipe on background change, ownBg: graphics keep their own background,
                 st: { pick: stinger 1-4, own: {n: Hall Media video} } }
   } */
(function () {
  const DEF = {
    program: { bg: { kind: 'black' }, main: null, words: true, ov: [null, null, null, null, null, null, null, null], ovLast: [null, null, null, null, null, null, null, null] },
    preview: { main: null, bg: null, ov: [null, null, null, null, null, null, null, null], music: null, to: null },
    fx: null,
    live: null,
    setlist: [],
    bibleList: [],
    rundown: [],
    annList: [], videoList: [], musicList: [],
    vplay: null, music: null, held: {},
    settings: { lyrics: 'app', bible: 'app', two: true, ld: '127.0.0.1:4000', bs: '', stinger: true, ownBg: false, foot: {}, designs: {}, bug: { src: '', pos: 'tr', size: 12, alpha: 100 }, st: { pick: 1, own: {} }, gfx: {} },
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  const fill = (s, d) => { for (const k of Object.keys(d)) { if (s[k] === undefined) s[k] = clone(d[k]); else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && s[k] && typeof s[k] === 'object') fill(s[k], d[k]); } return s; };

  const subs = [];
  const A = window.APP = { state: fill({}, DEF), rev: -1, brand: {}, ready: null };
  function apply(j) {
    if (!j || j.rev === A.rev) return;
    A.rev = j.rev;
    A.state = fill(j.state && typeof j.state === 'object' ? j.state : {}, DEF);
    [A.state.program.ov, A.state.program.ovLast, A.state.preview.ov].forEach(a => { if (Array.isArray(a)) while (a.length < 8) a.push(null); });   // older setups had 4 overlays
    subs.forEach(f => { try { f(A.state); } catch (e) { console.error(e); } });
  }
  A.onState = fn => { subs.push(fn); if (A.rev >= 0) fn(A.state); };
  // change the state: fn edits a copy, which is sent to the server (every page, this one too, gets it back)
  A.change = async fn => {
    const old = A.state.program, before = JSON.stringify(old), s = clone(A.state); fn(s);
    // several hall screens (Screens tab): a cue sent to some of them (s.__to = { to: [ids], all: [ids] }) leaves the
    // others on what they showed (held[id]); anything sent the normal way goes to every screen and frees them
    if (s.__to) {
      const { to, all } = s.__to; delete s.__to;
      s.held = s.held || {};
      (all || []).forEach(id => { if (to.includes(id)) delete s.held[id]; else if (!s.held[id]) s.held[id] = clone(old); });
      if (s.fx && (!A.state.fx || s.fx.id !== A.state.fx.id)) s.fx.to = to;
    } else if (s.held && Object.keys(s.held).length && JSON.stringify(s.program) !== before) s.held = {};
    A.state = s; subs.forEach(f => { try { f(s); } catch (e) { console.error(e); } });
    await fetch('/__state', { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(s) }).catch(() => {});
  };
  A.post = (url, body) => fetch(url, { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(r => r.json()).catch(() => ({}));
  A.esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  async function pull() { try { apply(await (await fetch('/__state', { cache: 'no-store' })).json()); } catch (e) {} }
  let polling = false;
  function poll() { if (polling) return; polling = true; setInterval(pull, 500); }
  function listen() {
    if (!window.EventSource) return poll();
    const es = new EventSource('/__events');
    let got = false;
    es.onmessage = e => { got = true; try { apply(JSON.parse(e.data)); } catch (x) {} };
    es.onerror = () => { if (!got) { es.close(); poll(); } };   // after it worked once, EventSource reconnects by itself
  }
  A.ready = Promise.all([
    fetch('/brand.json').then(r => r.json()).then(b => { A.brand = b; }).catch(() => {}),
    pull(),
  ]).then(() => { if (A.rev < 0) apply({ rev: 0, state: null }); listen(); });

  // the church's graphics: overlay page address with its fields
  A.overlay = (name, params) => 'gfx/overlays/' + encodeURIComponent(name) + '.html' + (params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '')) : '');
  A.media = name => '/__file/' + encodeURIComponent(name);

  // BibleShow's Data output: { id, ref, text, version } or null
  A.bibleNow = async dir => {
    try {
      const r = await fetch('/__bibleshow' + (dir ? '?d=' + encodeURIComponent(dir) : ''), { cache: 'no-store' });
      if (!r.ok) return null;
      const x = new DOMParser().parseFromString(await r.text(), 'text/xml');
      const g = t => (x.getElementsByTagName(t)[0] || {}).textContent || '';
      let ref = g('Reference').trim(), version = g('BibleVersion').trim();
      const m = ref.match(/^(.*?)\s*\(([^)]+)\)\s*$/); if (m) { ref = m[1]; version = version || m[2]; }
      const text = g('Scripture').replace(/\s+/g, ' ').trim();
      if (!ref && !text) return null;
      return { id: g('TimeCode') + '|' + ref + '|' + text.length, ref, text, version };
    } catch (e) { return null; }
  };
})();
