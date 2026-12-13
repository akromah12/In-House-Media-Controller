/* The hall screen: draws the state (see common.js) in layers. Each layer shows one thing at a time; when it changes,
   the old one animates out (the church's graphics have their own in / out animations) and the new one comes in. */
(async function () {
  const $ = s => document.querySelector(s);
  const Q = new URLSearchParams(location.search);
  const VIEW = Q.get('view') || 'program';            // program | preview
  const SMALL = Q.has('small');                       // inside the Control window: no sound
  document.body.classList.toggle('small', SMALL);

  const stage = $('#stage');
  const fit = () => {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
  };
  addEventListener('resize', fit); fit();

  await APP.ready;
  // the wipe in the church's colours (from its brand.css)
  fetch('gfx/overlays/shared/brand.css').then(r => r.text()).then(css => {
    const v = n => (css.match(new RegExp('--' + n + '\\s*:\\s*(#[0-9a-fA-F]{3,8})')) || [])[1];
    const w = $('#wipe');
    if (v('orange')) w.style.setProperty('--w1', v('orange'));
    if (v('gold')) w.style.setProperty('--w2', v('gold'));
    if (v('ink')) w.style.setProperty('--w3', v('ink'));
  }).catch(() => {});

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
  function leave(n) {
    let anim = false;
    try { const w = n.contentWindow; if (w && w.BRAND && w.BRAND.out) { w.BRAND.out(); anim = true; } } catch (e) {}
    if (n.tagName === 'VIDEO') setTimeout(() => { try { n.pause(); } catch (e) {} }, 700);
    // a slide stays until the next one has faded in over it (no dip to the background between slides)
    const late = anim ? 450 : n.classList.contains('slide') ? 350 : 0;
    setTimeout(() => n.classList.add('fading'), late);
    setTimeout(() => n.remove(), late + 800);
  }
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
    ov: [1, 2, 3, 4].map(n => slot($('#ov' + n))),
  };

  function bgEl(b) {
    if (b.kind === 'image') { const i = document.createElement('img'); i.src = b.src; return i; }
    if (b.kind === 'video') {
      const v = document.createElement('video');
      v.src = b.src; v.autoplay = true; v.playsInline = true; v.loop = b.loop !== false;
      v.muted = SMALL || VIEW !== 'program' || !b.sound;
      v.addEventListener('canplay', () => v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }), { once: true });
      return v;
    }
    if (b.kind === 'motion') return frame(APP.overlay(b.name));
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
    if (m.type === 'announce') return APP.overlay('FS - Announcement', m.fields || {});
    return 'about:blank';
  }
  const LT = { speaker: 'LT - Speaker', program: 'LT - Program', custom: 'LT - Custom', upnext: 'LT - Up Next' };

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

  // ---------- draw the state
  let lastFx = null;
  function draw() {
    const s = APP.state, P = s.program;
    const b = (VIEW === 'preview' && s.preview.bg) || P.bg || { kind: 'black' };   // Preview: a background waiting to go out
    L.bg.set([b.kind, b.src, b.name, b.loop, b.sound].join('|'), () => bgEl(b));

    let m = VIEW === 'preview' ? s.preview.main : P.main;
    const follow = !!(m && m.type === 'bible' && m.follow);
    bibleWatch(follow);
    if (follow) m = verse ? Object.assign({}, m, { ref: verse.ref, text: verse.text, version: verse.version }) : null;
    // a slide: just its picture (key: deck + slide, so the next slide fades in over this one)
    const key = !m ? null : m.type === 'slide' ? 'slide|' + m.deck + '|' + m.file : JSON.stringify(m) + '|' + s.settings.lyrics + '|' + s.settings.ld + '|' + s.settings.ownBg + '|' + JSON.stringify(s.settings.foot || {}) + '|' + (m.type === 'lyrics' || m.type === 'bible' ? DESIGNS.get(s, m.type + '-' + (m.layout === 'lt' ? 'lt' : 'fs')).on : '');
    L.main.set(key, () => {
      if (m.type !== 'slide') return frame(mainSrc(m, s));
      const i = document.createElement('img'); i.className = 'slide'; i.src = '/__slide/' + encodeURIComponent(m.deck) + '/' + encodeURIComponent(m.file); return i;
    });
    $('#main').classList.toggle('hidden', VIEW === 'program' && P.words === false);

    // overlays 1-4 (Preview shows what waits there, else what is out)
    for (let i = 0; i < 4; i++) {
      const o = (VIEW === 'preview' && s.preview.ov[i]) || P.ov[i];
      L.ov[i].set(o ? JSON.stringify(o) : null, () => ovEl(o));
    }
  }
  // one overlay: a lower third, the ticker, the logo bug (the church's, or the operator's picture), the spinning logo
  function ovEl(o) {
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
    if (!fresh || VIEW !== 'program' && !Q.has('fx')) return draw();
    if (fx.kind === 'stinger') {
      const w = $('#wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go');
      setTimeout(draw, 520);                      // the change happens while the panels cover the screen
      setTimeout(() => w.classList.remove('go'), 1300);
      return;
    }
    draw();
    const name = fx.kind === 'camp' ? 'LOGO - Camp Reveal' : 'LOGO - Reveal';
    const k = 'fx' + fx.id;
    L.fx.set(k, () => frame(APP.overlay(name, { hold: 6 })));
    setTimeout(() => { if (L.fx.key === k) L.fx.set(null); }, 7600);
  }
  APP.onState(render);
})();
