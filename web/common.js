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
     ltList:   [{id, label, kind, fields, photo?}]  saved lower thirds and speakers / guests (Lower third section)
     rundown:  [{id, label, head?, cue: {main, bg, ov, music, song}}]  the program rundown (Rundown section)
     annList / videoList / musicList: the announcement, video and music set lists
     vplay: the program video (src, paused, pos at time at, vol, muted, loop); music: the song playing (same, played by Control)
     program / preview: { main, bg (preview: a background waiting to go out), ov: [4 overlays: {kind: lt | ticker | bug | spin, ...}],
                          ovLast (program: what each overlay showed last, for its number button) }   preview.music: a song ready to play
     settings: { lyrics: 'app' (own songs) | 'ld' (follow LyricDisplay), bible: 'app' (built-in KJV) | 'bs' (follow BibleShow),
                 two: two short lines per slide, ld: LyricDisplay address, bs: BibleShow Output folder,
                 stinger: wipe on background change, ownBg: graphics keep their own background,
                 st: { pick: stinger 1-4, own: {n: Hall Media video} } }
     mix / settings.mixes / settings.dest: Live and the other pictures, and In House / Live / Both (mixes.js)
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
    slideEdit: {},
    ltList: [],
    annList: [], videoList: [], musicList: [],
    vplay: null, music: null, held: {}, mix: {},
    settings: { lyrics: 'app', bible: 'app', two: true, ld: '127.0.0.1:4000', bs: '', stinger: true, ownBg: false, foot: {}, designs: {}, bug: { src: '', pos: 'tr', size: 12, alpha: 100 }, st: { pick: 1, own: {} }, gfx: {}, church: {} },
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
  // a page part that fails to draw is logged, and the rest of the page still loads
  A.onState = fn => { subs.push(fn); if (A.rev >= 0) try { fn(A.state); } catch (e) { console.error(e); } };
  // ---------- Even out the sound (Settings › Program output; on unless turned off): every video and song plays at about
  // the same loudness. The app measures each Hall Media file once (/__media/level: its mean dB, kept in
  // settings.levels[src]); here it is turned up or down to LV_TARGET (at most 12 dB either way) and through a limiter,
  // so nothing distorts. Its own volume slider still works on top.
  const LV_TARGET = -18;
  // the sound of this page: videos and music -> prog -> master -> limiter -> out. On the Program feed (Stream / Record)
  // the Audio page's inputs go into master too, and master has its own fader (Audio › Master); elsewhere master stays at 1.
  let lvCtx = null, lvOut = null, lvMeter = null, lvProg = null, lvMaster = null, lvProgMeter = null;
  const dbOf = an => {
    if (!an || !lvCtx || lvCtx.state !== 'running') return null;
    const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b);
    let e = 0; for (let i = 0; i < b.length; i++) e += b[i] * b[i];
    const r = Math.sqrt(e / b.length); return r > 0 ? Math.max(-100, 20 * Math.log10(r)) : -100;
  };
  // how loud this page's sound is now, after master (dB, -100 = silent; null = its sound has not started)
  A.levelNow = () => dbOf(lvMeter);
  A.levelProg = () => dbOf(lvProgMeter);
  A.audioBus = () => {
    if (!lvCtx) {
      lvCtx = new (window.AudioContext || window.webkitAudioContext)();
      const l = lvCtx.createDynamicsCompressor();
      l.threshold.value = -2; l.knee.value = 0; l.ratio.value = 20; l.attack.value = 0.002; l.release.value = 0.2;
      lvProg = lvCtx.createGain(); lvMaster = lvCtx.createGain();
      lvProg.connect(lvMaster); lvMaster.connect(l); l.connect(lvCtx.destination); lvOut = l;
      lvMeter = lvCtx.createAnalyser(); lvMeter.fftSize = 2048; l.connect(lvMeter);
      lvProgMeter = lvCtx.createAnalyser(); lvProgMeter.fftSize = 2048; lvProg.connect(lvProgMeter);
    }
    if (lvCtx.state === 'suspended') lvCtx.resume().catch(() => {});
    return { ctx: lvCtx, prog: lvProg, master: lvMaster, out: lvOut };
  };
  const lvEls = new Set();
  A.levelGain = src => {
    const st = (A.state && A.state.settings) || {};
    if (st.evenSound === false) return 1;
    const db = (st.levels || {})[src];
    return typeof db === 'number' ? Math.pow(10, Math.max(-12, Math.min(12, LV_TARGET - db)) / 20) : 1;
  };
  function lvTry(el) {
    try {
      A.audioBus();
      // the sound goes through here only once it can play (never cut off while waiting)
      if (lvCtx.state !== 'running') { lvCtx.resume().then(() => lvEls.forEach(lvTry)).catch(() => {}); if (!el.__lg) return; }
      if (!el.__lg) { const n = lvCtx.createMediaElementSource(el); el.__lg = lvCtx.createGain(); n.connect(el.__lg); el.__lg.connect(lvProg); }
      el.__lg.gain.value = A.levelGain(el.dataset.lsrc || '');
    } catch (e) {}
  }
  A.level = (el, src) => { if (!el || !window.AudioContext) return; el.dataset.lsrc = src || ''; lvEls.add(el); lvTry(el); };
  subs.push(() => lvEls.forEach(el => { if (el.tagName === 'VIDEO' && !el.isConnected) lvEls.delete(el); else lvTry(el); }));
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
  // a camera of the Cameras page (settings.cams: { id, name, dev, label }): opened once per page and shared; found by its
  // device id, or by its name when the id changed (another USB port)
  const camS = {};
  A.camStream = c => {
    if (!navigator.mediaDevices || !c || !c.dev && !c.label) return Promise.reject(new Error('no camera'));
    const k = c.id + '|' + (c.dev || '') + '|' + (c.res || '');
    if (!camS[k]) camS[k] = (async () => {
      const devs = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const d = devs.find(x => x.kind === 'videoinput' && x.deviceId === c.dev) || devs.find(x => x.kind === 'videoinput' && x.label && x.label === c.label);
      // the picture size picked for it (Settings of the camera): 1080p unless 720p or 4K
      const [w, h] = c.res === '2160' ? [3840, 2160] : c.res === '720' ? [1280, 720] : [1920, 1080];
      const v = { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } };
      if (d) v.deviceId = { exact: d.deviceId }; else if (c.dev) v.deviceId = c.dev;
      const st = await navigator.mediaDevices.getUserMedia({ video: v, audio: false });
      // unplugged: forgotten, so it is opened again when it comes back (the pages try again every few seconds)
      st.getVideoTracks().forEach(t => t.addEventListener('ended', () => {
        delete camS[k];
        // when it is back, every picture of it (hall screens, Multiview, the Control window) carries on by itself
        const again = () => {
          if (!(A.state.settings.cams || []).some(x => x.id === c.id)) return;
          A.camStream(c).then(n => document.querySelectorAll('video').forEach(el => { if (el.srcObject === st) { el.srcObject = n; el.play().catch(() => {}); } }))
            .catch(() => setTimeout(again, 3000));
        };
        setTimeout(again, 1500);
      }));
      return st;
    })().catch(e => { delete camS[k]; throw e; });
    return camS[k];
  };
  // Multiview (Cameras › Multiview and its window): the grid picked, or Automatic (by how many cameras there are).
  // "1 big + 5": the camera on the hall screen is the big one. Fixed grids keep their empty boxes.
  A.MVGRIDS = [['auto', 'Automatic'], ['1x2', '2 side by side'], ['2x2', '2 × 2'], ['3x3', '3 × 3'], ['4x4', '4 × 4'], ['big', '1 big + 5']];
  A.mvPlan = (C, s) => {
    const g = (s.settings.mv && s.settings.mv.grid) || 'auto', pad = (L, m) => L.slice(0, m).concat(Array(Math.max(0, m - L.length)).fill(null));
    let L = C.slice();
    if (g === 'big') { const P = s.program.main, live = P && P.type === 'cam' && (P.cams || [])[0], i = L.findIndex(c => c.id === live); if (i > 0) L.unshift(L.splice(i, 1)[0]); return { g, cols: 3, rows: 3, big: true, list: pad(L, 6) }; }
    if (g === '1x2') return { g, cols: 2, rows: 1, list: pad(L, 2) };
    const k = { '2x2': 2, '3x3': 3, '4x4': 4 }[g];
    if (k) return { g, cols: k, rows: k, list: pad(L, k * k) };
    const c = L.length <= 1 ? 1 : L.length <= 4 ? 2 : L.length <= 9 ? 3 : 4;
    return { g: 'auto', cols: c, rows: Math.max(1, Math.ceil(L.length / c)), list: L };
  };
  // a web page that may be shown: never a page of this computer's own servers (this app's too)
  A.webOk = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && !/^(localhost|0\.0\.0\.0|127\.|\[)/i.test(x.hostname) && x.hostname !== location.hostname; } catch (e) { return false; } };
  // what is up, for plug-ins (words and names only; never addresses, keys or settings)
  A.plugNow = s => {
    const P = s.program || {}, m = P.words === false ? null : P.main, L = m && m.type === 'lyrics' ? m.ly || s.live : null, it = L && L.index != null ? L.items[L.index] : null;
    return { kind: m ? m.type : '', song: L ? String(L.song).split('/').pop() : '', line: it ? (typeof it === 'object' ? it.mainLine : it) : '', ref: (m && m.ref) || '', text: m && m.type === 'bible' ? m.text || '' : '', deck: (m && m.deck) || '', slide: m && m.type === 'slide' ? m.index + 1 : 0, slides: (m && m.count) || 0, live: !!(s.stage && s.stage.onair) };
  };
  A.post = (url, body) => fetch(url, { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(r => r.json()).catch(() => ({}));
  A.esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Every page of the app (the control window, its Preview and Hall screen monitors, the hall screens, the stream /
  // recording feed, Multiview) shares ONE update stream: the browser allows only 6 connections to the app's server at
  // once, and a stream per page used them all up, so a click (Take, Preview...) waited in a queue to be sent. One page
  // holds the stream (a lock decides which; when it closes, the next page takes over) and passes each change to the
  // others on a channel.
  let bc = null, lead = false;
  const share = t => { if (lead && bc) try { bc.postMessage(t); } catch (e) {} };
  async function pull() { try { const t = await (await fetch('/__state', { cache: 'no-store' })).text(); apply(JSON.parse(t)); share(t); } catch (e) {} }
  let polling = false;
  function poll() { if (polling) return; polling = true; setInterval(pull, 500); }
  // commands from the remote control (remote.rs), for the control page
  const cmds = []; let cmdLast = 0;
  const cmd = t => { try { const c = JSON.parse(t); if (c.id <= cmdLast) return; cmdLast = c.id; cmds.forEach(f => f(c)); } catch (e) { console.error(e); } };
  A.onCmd = fn => cmds.push(fn);
  function own() {
    if (!window.EventSource) return poll();
    const es = new EventSource('/__events');
    let got = false;
    es.onmessage = e => { got = true; try { apply(JSON.parse(e.data)); } catch (x) {} share(e.data); };
    es.addEventListener('cmd', e => { cmd(e.data); share('cmd ' + e.data); });
    es.onerror = () => { if (!got) { es.close(); poll(); } };   // after it worked once, EventSource reconnects by itself
  }
  function listen() {
    if (!(window.BroadcastChannel && navigator.locks && navigator.locks.request)) return own();
    bc = new BroadcastChannel('app-state');
    bc.onmessage = e => { if (!lead && typeof e.data === 'string' && e.data.startsWith('cmd ')) return cmd(e.data.slice(4)); if (!lead) try { apply(JSON.parse(e.data)); } catch (x) {} };
    // held until this page closes
    navigator.locks.request('app-events', () => new Promise(() => { lead = true; pull(); own(); })).catch(() => { lead = true; own(); });
  }
  A.ready = Promise.all([
    fetch('/brand.json').then(r => r.json()).then(b => { A.brand = b; }).catch(() => {}),
    pull(),
  ]).then(() => { if (A.rev < 0) apply({ rev: 0, state: null }); listen(); });

  A.media = name => '/__file/' + encodeURIComponent(name);

  // ---------- the church's name, logo and colours (Settings › The church). Only what was set there; empty = the church's
  // own look (brand.json "colors", its graphics, its logo). Every graphic gets them in its address (cc / ch / cd = colours,
  // org / event = name, logo), and gfx/overlays/shared/brand.js turns them into the graphic's colours.
  const HEXC = /^#[0-9a-f]{6}$/i;
  A.church = () => {
    const c = (A.state.settings && A.state.settings.church) || {}, b = A.brand.colors || {};
    const pick = k => HEXC.test(c[k] || '') ? c[k].toLowerCase() : null;
    return { main: pick('main'), hi: pick('hi'), dark: pick('dark'), name: (c.name || '').trim(), line: (c.line || '').trim(), logo: c.logo || '',
             def: { main: b.main || '#3d8bfd', hi: b.hi || '#f5b83d', dark: b.dark || '#161c24' } };
  };
  A.churchParams = () => {
    const c = A.church(), p = {};
    if (c.main) p.cc = c.main.slice(1);
    if (c.hi) p.ch = c.hi.slice(1);
    if (c.dark) p.cd = c.dark.slice(1);
    if (c.name) p.org = c.name;
    if (c.line) p.event = c.line;
    if (c.logo) p.logo = c.logo === '-' ? '-' : A.media(c.logo);
    return p;
  };
  // colour sums for the Control window
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = a => '#' + a.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
  const lum = h => { const c = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  A.col = {
    rgb, mix, contrast,
    fit: (c, bg, need, to) => { let v = c; for (let i = 0; i < 20 && contrast(v, bg) < need; i++) v = mix(v, to, .08); return v; },
    onText: c => contrast(c, '#ffffff') >= 3 ? '#ffffff' : '#16130f',
  };

  // the church's graphics: overlay page address with its fields (and the church's name / logo / colours, unless given)
  A.overlay = (name, params) => {
    const p = Object.entries(params || {}).filter(([, v]) => v != null && v !== '');
    const has = new Set(p.map(([k]) => k));
    Object.entries(A.churchParams()).forEach(([k, v]) => { if (!has.has(k)) p.push([k, v]); });
    const q = new URLSearchParams(p).toString();
    return 'gfx/overlays/' + encodeURIComponent(name) + '.html' + (q ? '?' + q : '');
  };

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
