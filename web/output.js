/* The hall screen: draws the state (see common.js) in layers. Each layer shows one thing at a time; when it changes,
   the old one animates out (the church's graphics have their own in / out animations) and the new one comes in. */
(async function () {
  const $ = s => document.querySelector(s);
  const Q = new URLSearchParams(location.search);
  const VIEW = Q.get('view') || 'program';            // program | preview
  const SCREEN = Q.get('screen') || '1';              // which hall screen this is (1 = the main one; Screens tab)
  // a cue sent to other screens only leaves this one on what it showed (state.held, common.js)
  const MIX = Q.get('mix') || '';                    // a picture of its own: Live, or another mix (mixes.js); '' = the hall
  const mixAt = s => MIX && APP.mixOf(s, MIX);
  function viewOf(s) { if (VIEW === 'program' && mixAt(s)) return Object.assign({}, s, { program: APP.mixProgram(s, MIX) }); const h = VIEW === 'program' && s.held && s.held[SCREEN]; return h ? Object.assign({}, s, { program: h }) : s; }
  APP.songNow = s => VIEW === 'program' ? APP.songOf(s, viewOf(s).program) : s.live;      // the song line this picture shows (hymn-feed.js)
  const SMALL = Q.has('small');                       // inside the Control window: no sound
  const FEED = Q.has('feed');                       // the Program feed (Stream / Record): it records itself, with its sound
  document.body.classList.toggle('small', SMALL);

  const stage = $('#stage');
  const fit = () => {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
  };
  addEventListener('resize', fit); fit();

  await APP.ready;
  // the wipe in the church's colours (from its brand.css)
  // (or the colours set in Settings, The church)
  const wipe0 = {};
  const wipeCols = () => { const c = APP.church(), w = $('#wipe'); [['--w1', c.main || wipe0.w1], ['--w2', c.hi || wipe0.w2], ['--w3', c.dark ? APP.col.mix(c.dark, '#000000', .45) : wipe0.w3]].forEach(([k, v]) => { if (v) w.style.setProperty(k, v); else w.style.removeProperty(k); }); };
  fetch('gfx/overlays/shared/brand.css').then(r => r.text()).then(css => {
    const v = n => (css.match(new RegExp('--' + n + '\\s*:\\s*(#[0-9a-fA-F]{3,8})')) || [])[1];
    const w = $('#wipe');
    wipe0.w1 = v('orange'); wipe0.w2 = v('gold'); wipe0.w3 = v('ink'); void w;
    wipeCols();
  }).catch(() => {});
  APP.onState(wipeCols);

  // ---------- one layer: shows one thing (by key), swaps with a fade / the graphic's own out animation
  function slot(el, prep) {
    let key = null, cur = null;
    return {
      get key() { return key; },
      set(k, make) {
        if (k === key) return;
        key = k;
        if (cur) leave(cur);
        cur = null;
        if (k == null) return;
        const n = make();
        n.classList.add('waiting');
        el.appendChild(n);
        cur = n;
        let done = false;
        const show = () => { if (done) return; done = true; if (prep) prep(n); requestAnimationFrame(() => n.classList.remove('waiting')); };
        if (n.tagName === 'IFRAME') n.addEventListener('load', show, { once: true });
        else if (n.tagName === 'VIDEO') n.addEventListener('loadeddata', show, { once: true });
        else if (n.tagName === 'IMG') { n.addEventListener('load', show, { once: true }); n.addEventListener('error', show, { once: true }); }
        else show();
        setTimeout(show, 2500);   // never wait forever
      },
    };
  }
  // the transition now (settings.trans; a stinger covers the change, a fade under it; Take with a cut: state.tcut)
  let TR = { k: 'fade', ms: 600 };
  function trans(s) {
    const t = s.settings.trans || {}, cut = s.tcut && Date.now() - s.tcut < 1500;
    let k = cut ? 'cut' : t.k || 'fade'; if (k === 'stinger') k = 'fade';
    TR = { k, ms: Math.max(100, Math.min(5000, +t.ms || 600)) };
    stage.dataset.t = k; stage.style.setProperty('--tms', TR.ms + 'ms');
  }
  function leave(n) {
    let anim = false;
    const inStage = n.parentElement && (n.parentElement.id === 'main' || n.parentElement.id === 'bg');
    if (inStage && TR.k === 'cut') { if (n.tagName === 'VIDEO') try { n.pause(); } catch (e) {} n.remove(); return; }
    if (!inStage || TR.k === 'fade' || TR.k === 'dip') {     try { const w = n.contentWindow; if (w && w.BRAND && w.BRAND.out) { const r = w.BRAND.out(); anim = typeof r === 'number' ? r : true; } } catch (e) {}
    }    if (n.tagName === 'VIDEO') setTimeout(() => { try { n.pause(); } catch (e) {} }, 700);
    // a slide stays until the next one has faded in over it (no dip to the background between slides)
    const late = typeof anim === 'number' ? anim : anim ? 450 : inStage && TR.k !== 'fade' ? 0 : n.classList.contains('slide') ? 350 : 0;
    setTimeout(() => n.classList.add('fading'), late);
    setTimeout(() => n.remove(), late + (inStage ? Math.max(800, TR.ms + 200) : 800));
  }
  // a plug-in or a web page: shut in, so it cannot reach the app (plugins.rs; docs/PLUGINS.md)
  const boxed = (m, s) => {
    const f = document.createElement('iframe'); f.setAttribute('scrolling', 'no'); f.allow = 'autoplay';
    if ((m.type || m.kind) === 'web') { f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms'); f.referrerPolicy = 'no-referrer'; f.src = APP.webOk(m.url) ? m.url : 'about:blank'; if (+m.zoom && +m.zoom !== 100) { const z = +m.zoom / 100; Object.assign(f.style, { width: 1920 / z + 'px', height: 1080 / z + 'px', transform: `scale(${z})`, transformOrigin: '0 0' }); } }
    else { f.setAttribute('sandbox', 'allow-scripts'); f.dataset.plug = '1'; f.src = '/__plugin/' + encodeURIComponent(m.plug) + '/' + (m.page || 'index.html') + '?' + new URLSearchParams({ f: JSON.stringify(m.fields || {}), c: JSON.stringify(plugLook()) }); f.onload = () => { f.dataset.ready = '1'; f.contentWindow.postMessage(plugMsg(APP.state), '*'); }; }
    return f;
  };
  const plugLook = () => { const c = APP.church(); return { main: c.main || c.def.main, hi: c.hi || c.def.hi, dark: c.dark || c.def.dark, name: c.name }; };
  const plugMsg = s => ({ ih: 'state', now: APP.plugNow(viewOf(s)) });
  let plugLast = '';
  APP.onState(s => { const L = document.querySelectorAll('iframe[data-ready]'); if (!L.length) return; const g = plugMsg(s), j = JSON.stringify(g); if (j === plugLast) return; plugLast = j; L.forEach(f => { try { f.contentWindow.postMessage(g, '*'); } catch (e) {} }); });
  const frame = src => { const f = document.createElement('iframe'); f.src = src; f.setAttribute('scrolling', 'no'); return f; };
  // the graphics' own backgrounds are hidden so the hall background (picture, video, motion) shows behind the words
  const noOwnBg = f => {
    if (APP.state.settings.ownBg) return;
    try {
      const d = f.contentDocument, st = d.createElement('style');
      st.textContent = '.scene .bg, .scene .staff { display: none !important; } .scene, html, body { background: transparent !important; }';
      d.head.appendChild(st);
    } catch (e) {}
  };

  const L = {
    bg: slot($('#bg')), main: slot($('#main'), noOwnBg), fx: slot($('#fx')),
    ov: [1, 2, 3, 4, 5, 6, 7, 8].map(n => slot($('#ov' + n))),
  };

  // Audio › Mute: the app's sound to the hall (videos here; music is played by the Control window)
  const hallMute = s => { if (FEED) return false; if (Q.has('quiet')) return true; const m = (s.settings && s.settings.mute) || {}; return !!(m.all || m.video); };
  function bgEl(b) {
    if (b.kind === 'image') { const i = document.createElement('img'); i.src = b.src; return i; }
    if (b.kind === 'video') {
      const v = document.createElement('video');
      v.src = b.src; v.autoplay = true; v.playsInline = true; v.loop = b.loop !== false;
      v.muted = SMALL || VIEW !== 'program' || !b.sound || hallMute(APP.state); v.dataset.snd = b.sound ? '1' : '';
      if (!SMALL && VIEW === 'program') APP.level(v, b.src);        // Even out the sound
      v.addEventListener('canplay', () => v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }), { once: true });
      v.addEventListener('loadedmetadata', () => vsync(viewOf(APP.state)));
      return v;
    }
    if (b.kind === 'motion') return frame(APP.overlay(b.name));
    // a camera behind the words (the look "lower third over the camera" of Live)
    if (b.kind === 'cam') { const d = document.createElement('div'); d.style.background = '#000'; d.appendChild(APP.camEl((APP.state.settings.cams || []).find(c => c.id === b.id))); return d; }
    const d = document.createElement('div'); d.style.background = '#000'; return d;
  }
  function mainSrc(m, s) {
    const lt = m.layout === 'lt';
    // lyrics: the app's own song (feed=app) or LyricDisplay
    const feed = s.settings.lyrics === 'ld' ? { ld: s.settings.ld || '127.0.0.1:4000' } : { feed: 'app' };
    const verse = { ref: m.ref || '-', text: m.text || '', version: m.version || '-' };
    // the operator's own design (design.html), when it is turned on for this kind and size
    if ((m.type === 'lyrics' || m.type === 'bible') && DESIGNS.get(s, m.type + '-' + (lt ? 'lt' : 'fs')).on)
      return 'design.html?' + new URLSearchParams(Object.assign({ kind: m.type, layout: lt ? 'lt' : 'fs' }, m.type === 'lyrics' ? feed : verse));
    // the church's graphics; their footer words can be changed in Settings ("-" hides one)
    const F = s.settings.foot || {}, foot = {};
    if (F.left) foot.left = F.left;
    if (F.right) foot.right = F.right;
    if (m.type === 'lyrics') return APP.overlay(lt ? 'LT - Hymn Lyrics' : 'FS - Hymn Lyrics', Object.assign(feed, foot));
    if (m.type === 'bible') return APP.overlay(lt ? 'LT - Bible Verse' : 'FS - Bible Verse', Object.assign(verse, F.left ? { event: F.left } : {}));
    if (m.type === 'own') return 'graphic.html?' + new URLSearchParams(Object.assign({ id: m.own, f: JSON.stringify(m.fields || {}) }, m.end ? { end: m.end } : {}));      // the operator's own graphic (Design)
    if (m.type === 'announce') return APP.overlay('FS - Announcement', m.fields || {});
    if (m.type === 'screen') return APP.overlay(m.name, m.fields || {});            // Screens: Welcome, Countdown, Offering...
    return 'about:blank';
  }
  const LT = { photo: 'LT - Speaker Photo', speaker: 'LT - Speaker', program: 'LT - Program', custom: 'LT - Custom', upnext: 'LT - Up Next' };

  // ---------- BibleShow: while a "follow BibleShow" verse is up, the newest verse is read twice a second
  let verse = null, bibleTimer = null;
  function bibleWatch(on) {
    if (!on) { clearInterval(bibleTimer); bibleTimer = null; return; }
    if (bibleTimer) return;
    const look = async () => {
      const v = await APP.bibleNow(APP.state.settings.bs);
      if (v && (!verse || v.id !== verse.id)) { verse = v; draw(); }
    };
    bibleTimer = setInterval(look, 500); look();
  }

  // ---------- stingers: 1-4 built in (the church's colours and white logo), or the operator's own video (settings.st.own[n]);
  // change() happens while the screen is covered (built in: at 0.52 s; a video: half way through it)
  let stLogo = '';
  fetch('/brand.json').then(r => r.json()).then(b => { if (b.stLogo) stLogo = 'gfx/logo/' + encodeURIComponent(b.stLogo); }).catch(() => {});
  function stinger(n, change) {
    const box = $('#wipe'), S = APP.state.settings.st || {}, own = (S.own || {})[n];
    let done = false; const go = () => { if (!done) { done = true; change(); } };
    box.querySelectorAll(':scope > *').forEach(e => e.remove());
    if (own) {
      const v = document.createElement('video');
      v.src = APP.media(own); v.playsInline = true; v.muted = SMALL || VIEW !== 'program' || hallMute(APP.state);
      if (!SMALL && VIEW === 'program') APP.level(v, own ? APP.media(own) : '');
      const end = () => { go(); v.remove(); };
      v.onloadedmetadata = () => setTimeout(go, (v.duration || 1) * 500);
      v.onended = end; v.onerror = end; setTimeout(end, 15000);
      box.appendChild(v);
      v.play().catch(() => { v.muted = true; v.play().catch(end); });
      return;
    }
    const d = document.createElement('div');
    d.className = 'stg s' + (n >= 1 && n <= 4 ? n : 1);
    const cl = APP.church().logo, lg = cl ? (cl === '-' ? '' : APP.media(cl)) : stLogo;
    d.innerHTML = '<i></i><i></i><i></i>' + (lg ? `<b class="lg" style="background-image:url('${lg}')"></b>` : '');
    box.appendChild(d);
    setTimeout(go, 520); setTimeout(() => d.remove(), 1300);
  }

  // ---------- the program video follows the Videos player (state.vplay: play / pause, where, sound, repeat)
  function vsync(s) {
    const p = s.vplay, b = (VIEW === 'preview' && s.preview.bg) || s.program.bg, v = [...document.querySelectorAll('#bg video')].pop();
    if (!v || !p || !b || b.kind !== 'video' || b.src !== p.src || VIEW === 'preview' && s.preview.bg) return;
    v.loop = !!p.loop;
    if (!SMALL && VIEW === 'program') { v.muted = !!p.muted || hallMute(s); v.volume = Math.max(0, Math.min(1, p.vol == null ? 1 : p.vol)); }
    let t = p.paused ? p.pos : p.pos + (Date.now() - p.at) / 1000;
    if (v.duration) t = p.loop ? t % v.duration : Math.min(t, v.duration);
    if (v.readyState && Math.abs(v.currentTime - t) > 0.6) try { v.currentTime = t; } catch (e) {}
    if (p.paused) v.pause();
    else if (v.paused && !(v.duration && !p.loop && t >= v.duration - 0.1)) v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
  }
  setInterval(() => vsync(viewOf(APP.state)), 2000);

  // ---------- cameras (Cameras page): one opened stream per camera, shared by every layout on this screen.
  // Layouts: full (one camera), pip (the content, the camera in a corner), side (camera | content), two (2 cameras),
  // quad (a 2 x 2 multiview). A network screen (Screens › Add a screen) cannot open this computer's cameras.
  // the source of each camera (not its name, colours or crop: those change without opening it again)
  function camKey(s, ids) { return ids.map(id => { const c = (s.settings.cams || []).find(x => x.id === id) || {}; return [c.id, c.dev, c.label, c.res, JSON.stringify(c.net || 0)].join('/'); }).join(','); }
  const LAYBOX = {
    full: [[0, 0, 1920, 1080]],
    two: [[20, 275, 930, 523], [970, 275, 930, 523]],
    quad: [[0, 0, 960, 540], [960, 0, 960, 540], [0, 540, 960, 540], [960, 540, 960, 540]],
  };
  function box(x, y, w, h) { const b = document.createElement('div'); Object.assign(b.style, { position: 'absolute', left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', overflow: 'hidden' }); return b; }
  function camBox(id, x, y, w, h, s, round) {
    const b = box(x, y, w, h); b.style.background = '#000';
    if (round) Object.assign(b.style, { borderRadius: '14px', boxShadow: '0 10px 40px rgba(0,0,0,.55)' });
    const c = (s.settings.cams || []).find(x => x.id === id);
    b.appendChild(APP.camEl(c));
    if (c && c.look && c.look.key && c.look.key.on) Object.assign(b.style, { background: 'transparent', boxShadow: 'none', borderRadius: 0 });   // green screen: what is behind shows
    return b;
  }
  // the content shown with a camera (pip / side): the slide, or the words / graphic, drawn at 1920 x 1080 and scaled
  function withBox(w, s, x, y, bw, bh) {
    const b = box(x, y, bw, bh);
    if (!w) return b;
    let n;
    if (w.type === 'slide') { n = document.createElement('img'); n.src = '/__slide/' + encodeURIComponent(w.deck) + '/' + encodeURIComponent(w.file); n.className = 'slide'; }
    else n = w.type === 'plug' || w.type === 'web' ? boxed(w, s) : frame(mainSrc(w, s));
    const k = bw / 1920;
    Object.assign(n.style, { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', transform: `scale(${k})`, transformOrigin: '0 0', opacity: 1 });
    b.appendChild(n);
    return b;
  }
  function camEl(m, s) {
    const d = document.createElement('div'), ids = m.cams || [], lay = m.layout || 'full';
    if (lay === 'pip') {
      d.appendChild(withBox(m.with, s, 0, 0, 1920, 1080));
      const W = Math.round(1920 * (m.size || 30) / 100), H = Math.round(W * 9 / 16), g = 48, p = m.pos || 'br';
      d.appendChild(camBox(ids[0], p[1] === 'l' ? g : 1920 - W - g, p[0] === 't' ? g : 1080 - H - g, W, H, s, true));
    } else if (lay === 'side') {
      const [a, b] = LAYBOX.two;
      d.appendChild(camBox(ids[0], ...a, s, true));
      const wb = withBox(m.with, s, ...b); Object.assign(wb.style, { borderRadius: '14px', boxShadow: '0 10px 40px rgba(0,0,0,.55)' }); d.appendChild(wb);
    } else (LAYBOX[lay] || LAYBOX.full).forEach((r, i) => { if (ids[i]) d.appendChild(camBox(ids[i], ...r, s, lay === 'two')); });
    return d;
  }

  // ---------- draw the state
  let lastFx = null;
  function draw() {
    const s = viewOf(APP.state), P = s.program;
    trans(s);
    const b = (VIEW === 'preview' && s.preview.bg) || P.bg || { kind: 'black' };   // Preview: a background waiting to go out
    L.bg.set([b.kind, b.src, b.name, b.loop, b.sound].concat(b.kind === 'cam' ? camKey(s, [b.id]) : []).join('|'), () => bgEl(b));
    vsync(s);
    // mute / unmute what is already playing (a looping background video with sound has no player state)
    const hm = hallMute(s);
    document.querySelectorAll('#bg video').forEach(v => { if (hm) v.muted = true; else if (v.dataset.snd === '1' && !SMALL && VIEW === 'program' && !(s.vplay && s.vplay.src === b.src)) v.muted = false; });

    let m = VIEW === 'preview' ? s.preview.main : P.main;
    const follow = !!(m && m.type === 'bible' && m.follow), inCam = !!(m && m.type === 'cam' && m.with && m.with.type === 'bible' && m.with.follow);
    bibleWatch(follow || inCam);
    if (inCam && verse) m = Object.assign({}, m, { with: Object.assign({}, m.with, { ref: verse.ref, text: verse.text, version: verse.version }) });
    if (follow) m = verse ? Object.assign({}, m, { ref: verse.ref, text: verse.text, version: verse.version }) : null;
    // a slide: just its picture (key: deck + slide, so the next slide fades in over this one)
    const mj = m && JSON.stringify(m, (k, v) => k === 'ly' ? undefined : v);      // (ly = its own place in the song: not another graphic)
    const key = !m ? null : m.type === 'slide' ? 'slide|' + m.deck + '|' + m.file : m.type === 'cam' ? 'cam|' + mj + camKey(s, m.cams || []) : mj + '|' + s.settings.lyrics + '|' + s.settings.ld + '|' + s.settings.ownBg + '|' + JSON.stringify(s.settings.foot || {}) + '|' + (m.type === 'lyrics' || m.type === 'bible' ? DESIGNS.get(s, m.type + '-' + (m.layout === 'lt' ? 'lt' : 'fs')).on : '') + '|' + JSON.stringify(s.settings.church || {});
    L.main.set(key, () => {
      if (m.type === 'cam') return camEl(m, s);
      if (m.type === 'plug' || m.type === 'web') return boxed(m, s);
      if (m.type !== 'slide') return frame(mainSrc(m, s));
      const i = document.createElement('img'); i.className = 'slide'; i.src = '/__slide/' + encodeURIComponent(m.deck) + '/' + encodeURIComponent(m.file); return i;
    });
    $('#main').classList.toggle('hidden', VIEW === 'program' && P.words === false);

    // overlays 1-4 (Preview shows what waits there, else what is out)
    for (let i = 0; i < 8; i++) {
      const o = (VIEW === 'preview' && s.preview.ov[i]) || P.ov[i];
      L.ov[i].set(o ? JSON.stringify(o) + '|' + JSON.stringify(s.settings.church || {}) : null, () => ovEl(o));
    }
  }
  // one overlay: a lower third, the ticker, the logo bug (the church's, or the operator's picture), the spinning logo
  function ovEl(o) {
    if (o.kind === 'lt' && o.lt.kind === 'own') return frame('graphic.html?' + new URLSearchParams({ id: o.lt.own, f: JSON.stringify(o.lt.fields || {}) }));
    if (o.kind === 'lt' && (o.lt.kind === 'plug' || o.lt.kind === 'web')) return boxed(o.lt, APP.state);
    if (o.kind === 'lt') return frame(APP.overlay(LT[o.lt.kind] || 'LT - Custom', o.lt.fields || {}));
    if (o.kind === 'ticker') return frame(APP.overlay('LT - Ticker', { label: o.label || '-', items: o.items || '', speed: o.speed || 'normal' }));
    if (o.kind === 'spin') return frame(APP.overlay('LOGO - Spin Loop'));
    if (o.kind === 'bug' && o.src) {
      const i = document.createElement('img'), m = '48px', pos = o.pos || 'tr';
      i.className = 'bug'; i.src = o.src;
      Object.assign(i.style, { width: 1920 * (o.size || 12) / 100 + 'px', opacity: (o.alpha || 100) / 100, top: pos[0] === 't' ? m : 'auto', bottom: pos[0] === 'b' ? m : 'auto', left: pos[1] === 'l' ? m : 'auto', right: pos[1] === 'r' ? m : 'auto' });
      return i;
    }
    return frame(APP.overlay('LOGO - Bug'));
  }

  // one-off animations: only on the hall screen, only when just asked for (not when the page is reopened)
  function render(s) {
    const fx = s.fx;
    const fresh = fx && fx.id !== lastFx && lastFx !== null && Date.now() - fx.id < 5000;
    lastFx = fx ? fx.id : 0;
    // Try (Logos › Stingers) plays on the Preview monitor only (fx.view)
    const want = (fx && fx.view) || 'program';
    // a stinger / opener for the hall only, or for Live only (In House / Live / Both); another mix only gets those of Both
    const mine = (!(fx && fx.to) || fx.to.includes(SCREEN)) && (!fx || !fx.dest || fx.dest === 'both' || (fx.dest === 'live' ? MIX === APP.LIVE : !MIX));   // a stinger only on the screens the cue went to
    if (!fresh || !mine && VIEW === 'program' || VIEW !== want && !(want === 'program' && Q.has('fx'))) return draw();
    if (fx.kind === 'stinger') return stinger(fx.n || (s.settings.st && s.settings.st.pick) || 1, draw);
    draw();
    const name = fx.kind === 'camp' ? 'LOGO - Camp Reveal' : 'LOGO - Reveal';
    const k = 'fx' + fx.id;
    L.fx.set(k, () => frame(APP.overlay(name, { hold: 6 })));
    setTimeout(() => { if (L.fx.key === k) L.fx.set(null); }, 7600);
  }
  APP.onState(render);

  // ---------- the Program feed (Windows; ?feed=1): this page, in a window of its own off screen at the Program size
  // (Settings › Program output), records itself: the picture and its own sound (the videos, and the music, played
  // here too but not out loud). Each stream / recording the app runs gets the pieces (stream.rs feed_jobs; ffmpeg
  // adds the sound input). Recording itself needs no window capture, so it works on every computer.
  // remote guests that the hall should hear (Guests, "Play in the hall"): on the main hall screen, once
  if (VIEW === 'program' && !SMALL && !FEED && !MIX && SCREEN === '1') {
    const on = {}; let gx = null;
    APP.onState(s => {
      const L = (s.settings.cams || []).filter(c => c.net && c.net.guest && c.hall && !(s.settings.mute || {}).all);
      Object.keys(on).forEach(id => { if (!L.some(c => c.id === id)) { on[id].close(); delete on[id]; } });
      L.forEach(c => { if (!on[c.id]) { gx = gx || new AudioContext({ sampleRate: 48000 }); gx.resume().catch(() => {}); const n = APP.netSound(gx, c.id), g = gx.createGain(); n.node.connect(g); g.connect(gx.destination); on[c.id] = { g, close() { n.close(); g.disconnect(); } }; } on[c.id].g.gain.value = Math.max(0, Math.min(2, c.hallVol == null ? 1 : +c.hallVol / 100)); });
    });
  }
  if (FEED) {
    // the sound for the virtual camera: Master, played on a sound output (a virtual cable that Zoom takes as its microphone)
    const va = new Audio(); let vk = '';
    const vsnd = async s => {
      const v = s.settings.vcam || {}, k = v.on && (v.mix || '') === MIX && v.snd ? v.snd : ''; if (k === vk) return; vk = k; va.pause(); va.srcObject = null; if (!k) return;
      try { const { ctx, out } = APP.audioBus(); const d = ctx.createMediaStreamDestination(); out.connect(d); va.srcObject = d.stream; const o = (await navigator.mediaDevices.enumerateDevices()).find(x => x.kind === 'audiooutput' && x.label === k); if (!o) throw new Error('no ' + k); await va.setSinkId(o.deviceId); await va.play(); } catch (e) { console.error(e); vk = ''; setTimeout(() => vsnd(APP.state), 10000); }
    };
    APP.onState(vsnd);
    // ---------- Master (Audio page): everything that goes live passes through here, like the master fader of vMix / OBS.
    // The videos and music (the Program's own sound, with its own fader) and every Audio input set "to Master" (the
    // mixer's feed, mics, instruments...), each with its fader, mute and delay, into master (fader, mute), then a limiter.
    // This window records itself, so the stream and the recording get exactly the master.
    // settings.audio = { inputs: [{ id, dev, label, ch, bus, vol (dB), mute, delay (ms) }], master: { vol, mute, prog, progMute } }
    const gainOf = db => db <= -60 ? 0 : Math.pow(10, (db || 0) / 20);
    const ins = {};      // id -> { key, stream, src, split, delay, gain, an, err }
    const setG = (node, v) => { try { node.gain.setTargetAtTime(v, node.context.currentTime, 0.03); } catch (e) { node.gain.value = v; } };
    async function inOpen(inp) {
      const key = [inp.dev, inp.label, inp.ch || 0].join('|');
      if (ins[inp.id] && ins[inp.id].key === key && !ins[inp.id].err) return ins[inp.id];
      inClose(inp.id);
      const o = ins[inp.id] = { key };
      try {
        const { ctx, master } = APP.audioBus();
        // the sound of a network camera (NDI, RTSP...): from the app, not a device
        if (String(inp.dev || '').startsWith('net:')) {
          o.net = APP.netSound(ctx, inp.dev.slice(4)); o.src = o.net.node; strip(o, ctx, master); o.src.connect(o.delay); return o;
        }
        // this window has its own device ids: the input is found by its name
        let devs = await navigator.mediaDevices.enumerateDevices();
        // by its name; "Default - X" and "X" are the same input
        const bare = l => String(l || '').replace(/^(Default|Communications) - /i, '');
        const find = () => devs.find(x => x.kind === 'audioinput' && inp.label && x.label === inp.label) || devs.find(x => x.kind === 'audioinput' && inp.label && x.deviceId !== 'default' && x.deviceId !== 'communications' && bare(x.label) === bare(inp.label));
        const isDefault = inp.dev === 'default' || /^Default - /i.test(inp.label || '');
        const a = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
        let d = find();
        if (!d && devs.some(x => x.kind === 'audioinput' && !x.label)) {      // the names show once sound input is allowed
          const t = await Promise.race([navigator.mediaDevices.getUserMedia({ audio: a }), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
          t.getTracks().forEach(x => x.stop()); devs = await navigator.mediaDevices.enumerateDevices(); d = find();
        }
        if (!d && !isDefault) throw new Error(inp.label ? 'not found (plugged in?)' : 'no device');
        if (d) a.deviceId = { exact: d.deviceId };        // else: the computer's default input
        if (inp.ch) a.channelCount = { ideal: Math.max(2, inp.ch, 32) };
        const st = await Promise.race([navigator.mediaDevices.getUserMedia({ audio: a, video: false }), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
        if (ins[inp.id] !== o) { st.getTracks().forEach(t => t.stop()); return; }
        o.stream = st; o.src = ctx.createMediaStreamSource(st);
        strip(o, ctx, master);
        const n = (st.getAudioTracks()[0].getSettings() || {}).channelCount || o.src.channelCount || 2;
        if (inp.ch && inp.ch <= n) {
          // one channel of a multi-channel interface: to both sides
          o.split = ctx.createChannelSplitter(n); o.mono = ctx.createGain(); o.mono.channelCount = 1; o.mono.channelCountMode = 'explicit';
          o.src.connect(o.split); o.split.connect(o.mono, inp.ch - 1); o.mono.connect(o.delay);
        } else o.src.connect(o.delay);
        st.getAudioTracks().forEach(t => t.onended = () => { o.err = 'ended'; });
      } catch (e) { o.err = (e && (e.name === 'Error' ? e.message : e.name)) || 'error'; }
      return o;
    }
    // a channel strip, like a mixer's: delay > low cut > 3-band EQ > noise gate > compressor > fader > Master
    function strip(o, ctx, master) {
      const bq = (type, f, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; return n; };
      o.delay = ctx.createDelay(1); o.lc = bq('highpass', 10, .7); o.lo = bq('lowshelf', 160); o.mid = bq('peaking', 1800, .8); o.hi = bq('highshelf', 6000);
      o.gate = ctx.createGain(); o.pre = ctx.createAnalyser(); o.pre.fftSize = 1024; o.comp = ctx.createDynamicsCompressor(); o.make = ctx.createGain();
      o.gain = ctx.createGain(); o.gain.gain.value = 0; o.an = ctx.createAnalyser(); o.an.fftSize = 2048;
      [o.delay, o.lc, o.lo, o.mid, o.hi, o.gate, o.comp, o.make, o.gain].reduce((a, b) => { a.connect(b); return b; });
      o.hi.connect(o.pre); o.gain.connect(master); o.gain.connect(o.an); o.open = 1; o.hold = 0;
    }
    function stripSet(o, i) {
      const E = i.eq || {}, set = (p, v) => { try { p.setTargetAtTime(v, p.__c || APP.audioBus().ctx.currentTime, .03); } catch (e) { p.value = v; } };
      set(o.lc.frequency, i.lowcut ? Math.max(20, Math.min(400, +i.lowcut)) : 10); set(o.lo.gain, +E.lo || 0); set(o.mid.gain, +E.mid || 0); set(o.hi.gain, +E.hi || 0);
      // the compressor adds its own make-up gain, so with it off it is made to do nothing (ratio 1)
      const c = Math.max(0, Math.min(100, +i.comp || 0)) / 100;
      set(o.comp.threshold, c ? -14 - 22 * c : 0); set(o.comp.ratio, c ? 1.5 + 4.5 * c : 1); set(o.comp.knee, c ? 12 : 0); o.comp.attack.value = .008; o.comp.release.value = .18;
      set(o.make.gain, 1);
    }
    const rmsDb = an => { const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); let e = 0; for (const v of b) e += v * v; return e ? 10 * Math.log10(e / b.length) : -100; };
    // 50 times a second: each noise gate, and the music and videos down while someone speaks (an input set to Voice)
    let duck = 1, duckTill = 0;
    setInterval(() => {
      const A = (APP.state.settings.audio) || {}, M = A.master || {}, t = Date.now(); let talk = false;
      (A.inputs || []).forEach(i => {
        const o = ins[i.id]; if (!o || !o.pre || o.err) return;
        const db = rmsDb(o.pre), g = i.gate == null || i.gate === '' || +i.gate <= -80 ? null : +i.gate;
        if (g == null || db > g) o.hold = t + 250;
        const open = g == null || t < o.hold ? 1 : 0;
        if (open !== o.open) { o.open = open; o.gate.gain.setTargetAtTime(open ? 1 : .02, o.gate.context.currentTime, open ? .004 : .08); }
        if (i.voice && !i.mute && open && db > -42) talk = true;
      });
      if (talk) duckTill = t + 900;
      const want = +M.duck && t < duckTill ? Math.pow(10, -Math.abs(+M.duck) / 20) : 1;
      if (want !== duck) { duck = want; masterSync(APP.state); }
    }, 20);
    // loudness (LUFS, the last 3 seconds; ITU-R BS.1770 weighting): YouTube plays at about -14
    let lufs = null; const ld = [];
    setTimeout(() => {
      const { ctx, out } = APP.audioBus(), a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), sp = ctx.createChannelSplitter(2), an = [0, 1].map(() => { const x = ctx.createAnalyser(); x.fftSize = 8192; return x; });
      a.type = 'highshelf'; a.frequency.value = 1500; a.gain.value = 4; b.type = 'highpass'; b.frequency.value = 38; b.Q.value = .5;
      const st = ctx.createGain(); st.channelCount = 2; st.channelCountMode = 'explicit';
      out.connect(st); st.connect(a); a.connect(b); b.connect(sp); an.forEach((x, i) => sp.connect(x, i));
      setInterval(() => { const e = an.reduce((q, x) => q + Math.pow(10, rmsDb(x) / 10), 0); ld.push(e); if (ld.length > 18) ld.shift(); const m = ld.reduce((p, q) => p + q, 0) / ld.length; lufs = m > 1e-7 ? Math.round((-0.691 + 10 * Math.log10(m)) * 10) / 10 : null; }, 170);
    }, 500);
    function inClose(id) {
      const o = ins[id]; if (!o) return;
      try { if (o.gain) o.gain.disconnect(); if (o.src) o.src.disconnect(); if (o.stream) o.stream.getTracks().forEach(t => t.stop()); if (o.net) o.net.close(); } catch (e) {}
      delete ins[id];
    }
    function masterSync(s) {
      const A = (s.settings && s.settings.audio) || {}, M = A.master || {}, bus = APP.audioBus();
      // "Starting soon" and the like on this picture: the microphones are off (sound = music), or everything (off), unless said otherwise
      const st = MIX ? APP.mixSt(s, MIX) : {}, hs = st.hold ? st.hold.sound || 'music' : 'all';
      setG(bus.master, M.mute || hs === 'off' ? 0 : gainOf(M.vol == null ? 0 : M.vol));
      setG(bus.prog, M.progMute ? 0 : gainOf(M.prog == null ? 0 : M.prog) * duck);
      const on = (A.inputs || []).filter(i => i.bus);
      on.forEach(async i => {
        const o = await inOpen(i); if (!o || !o.gain) return;
        stripSet(o, i); setG(o.gain, i.mute || hs === 'music' ? 0 : gainOf(i.vol == null ? 0 : i.vol));
        try { o.delay.delayTime.value = Math.max(0, Math.min(1000, +i.delay || 0)) / 1000; } catch (e) {}
      });
      Object.keys(ins).forEach(id => { if (!on.find(i => i.id === id)) inClose(id); });
    }
    APP.onState(masterSync); masterSync(APP.state);
    // an input that was unplugged or would not open: try again every 10 s
    setInterval(() => { Object.keys(ins).forEach(id => { if (ins[id].err) inClose(id); }); masterSync(APP.state); }, 10000);
    const anDb = an => { if (!an) return null; const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); let e = 0; for (const v of b) e += v * v; const r = Math.sqrt(e / b.length); return r > 0 ? Math.max(-100, Math.round(20 * Math.log10(r))) : -100; };
    // the levels, for the Audio page's meters and the "no sound" warning (the Control window is another browser: by the app)
    window.__levels = () => ({ lufs, duck: duck < 1, db: APP.levelNow(), prog: APP.levelProg(), ins: Object.fromEntries(Object.entries(ins).map(([id, o]) => [id, o.err ? { err: o.err } : { db: anDb(o.an), gate: o.open === 0 }])) });
    // the music, as the Control window plays it (state.music), into the feed only
    const au = new Audio(); au.preload = 'auto';
    let mFade = 0;
    const mAt = m => !m ? 0 : m.paused ? (m.pos || 0) : (m.pos || 0) + (Date.now() - (m.at || Date.now())) / 1000;
    function music(s) {
      const m = s.music;
      if (!m) {
        if (!au.paused && !mFade) { const v0 = au.volume, t0 = Date.now(); mFade = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / 400); au.volume = v0 * (1 - k); if (k >= 1) { clearInterval(mFade); mFade = 0; au.pause(); } }, 40); }
        return;
      }
      if (mFade) { clearInterval(mFade); mFade = 0; }
      if (au.dataset.src !== m.src) { au.dataset.src = m.src; au.src = m.src; APP.level(au, m.src); }
      au.loop = !!m.loop; au.volume = Math.max(0, Math.min(1, m.vol == null ? 0.8 : m.vol)); au.muted = !!m.muted;
      let t = mAt(m); if (m.loop && au.duration) t %= au.duration;
      if (au.readyState && Math.abs(au.currentTime - t) > 0.8) try { au.currentTime = t; } catch (e) {}
      if (m.paused) au.pause(); else if (au.paused && !au.ended) au.play().catch(() => {});
    }
    au.onloadedmetadata = () => music(APP.state);
    APP.onState(music); music(APP.state);

    // a still Program (a slide, a background) would send almost no frames and the stream would stall: a dot of 2
    // pixels in the corner, changing a little 30 times a second, keeps the picture coming (it cannot be seen)
    const tick = document.createElement('div');
    tick.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;z-index:2147483647;pointer-events:none;background:#000';
    document.body.appendChild(tick);
    let tk = 0; setInterval(() => { tk ^= 1; tick.style.background = tk ? '#010101' : '#000'; }, 16);
    // this page, recorded by itself
    const PQ = { '2160': [3840, 2160], '1080': [1920, 1080], '720': [1280, 720] };
    const want = () => PQ[APP.state.settings.progQ] || PQ['1080'];
    const FPS = () => +APP.state.settings.progFps === 60 ? 60 : 30;
    let cap = null, err = '';
    APP.onState(() => { const v = cap && cap.getVideoTracks()[0]; if (v && v.__f !== FPS()) { v.__f = FPS(); v.applyConstraints({ frameRate: { ideal: FPS(), max: 60 }, width: { ideal: want()[0] }, height: { ideal: want()[1] } }).catch(() => {}); } });
    function report() {
      const v = cap && cap.getVideoTracks()[0], s = v ? v.getSettings() : {};
      const lv = window.__levels ? window.__levels() : {};
      APP.post('/__feed/status?mix=' + MIX, cap ? { ok: true, w: s.width || 0, h: s.height || 0, audio: cap.getAudioTracks().length, vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, lv } : { ok: false, err, lv });
    }
    async function capture() {
      try {
        const st = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: FPS(), max: 60 }, width: { ideal: want()[0] }, height: { ideal: want()[1] } },
          audio: { suppressLocalAudioPlayback: true, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          preferCurrentTab: true, selfBrowserSurface: 'include', systemAudio: 'exclude', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'exclude',
        });
        const v = st.getVideoTracks()[0], s = v.getSettings();
        if (s.displaySurface && s.displaySurface !== 'browser') { st.getTracks().forEach(t => t.stop()); throw new Error('it shared the ' + s.displaySurface + ', not the Program'); }
        cap = st; err = '';
        v.addEventListener('ended', () => { cap = null; err = 'the Program recording stopped'; report(); setTimeout(capture, 1500); });
      } catch (e) { cap = null; err = (e && ((e.name ? e.name + ': ' : '') + e.message)) || 'could not record the Program'; setTimeout(capture, 4000); }
      report();
    }
    setInterval(report, 1000);

    // the jobs: a recorder each, its pieces in order to ffmpeg
    const mime = ['video/webm;codecs=h264,opus', 'video/webm;codecs=avc1,opus', 'video/x-matroska;codecs=avc1,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    const run = {};
    async function flush(j) {
      if (j.busy) return; j.busy = true;
      while (j.q.length && !j.dead) {
        try {
          const r = await (await fetch('/__stream/add?sid=' + j.sid, { method: 'POST', headers: { 'X-App': '1' }, body: j.q[0] })).json();
          if (r.ended) { j.dead = true; j.q = []; halt(j); break; }
          if (!r.ok) throw new Error(r.error || 'not sent');
          j.q.shift();
        } catch (e) { await new Promise(r => setTimeout(r, 500)); }
      }
      j.busy = false;
    }
    function halt(j) { try { if (j.mr.state !== 'inactive') j.mr.stop(); } catch (e) {} }
    async function jobs() {
      let L;
      try { L = (await (await fetch('/__feed/jobs?mix=' + MIX, { cache: 'no-store' })).json()).jobs || []; } catch (e) { return; }
      const ids = new Set(L.map(x => String(x.sid)));
      Object.keys(run).forEach(id => { if (!ids.has(id)) { halt(run[id]); delete run[id]; } });
      for (const x of L) {
        let j = run[x.sid];
        if (!j && cap) {
          try {
            const mr = new MediaRecorder(cap, Object.assign({ videoBitsPerSecond: x.vb || 12e6, audioBitsPerSecond: 256000 }, mime ? { mimeType: mime } : {}));
            j = run[x.sid] = { sid: x.sid, mr, q: [], busy: false, dead: false };
            const me = j;
            mr.ondataavailable = e => { if (e.data && e.data.size && !me.dead) { me.q.push(e.data); flush(me); } };
            mr.start(x.slice || 1000);
          } catch (e) { err = 'recorder: ' + e.message; report(); }
        }
        if (j && j.mr.state !== 'inactive') {
          if (x.paused && j.mr.state === 'recording') j.mr.pause();
          else if (!x.paused && j.mr.state === 'paused') j.mr.resume();
        }
      }
    }
    setInterval(jobs, 300);
    capture();
  }
})();
