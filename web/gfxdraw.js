/* Draws the operator's own graphics (Design page): used by the editor (designer.js) and on the screens (graphic.html), so
   both look the same. A graphic, 1920 x 1080:
     settings.mygfx = [{ id, name, kind: 'lt' (over the picture) | 'fs' (full screen), bg: { color, color2, img }, layers: [...] }]
   A layer: { id, t: text | box | img | video | clock | count | ticker, name, x, y, w, h, rot, op, hide,
     in: { k, ms, at }, out: { k, ms }, loop: { k, s }, ...its look }
     text: text, field (its name in the form; '' = always the same), font, size, color, bold, italic, align, valign, upper, ls, lh, shadow, line (outline)
     box: shape (rect | pill | ellipse | slant), fill, fill2, angle, radius, bw, bcolor, shadow, blur
     img / video: src (Hall Media), fit, radius, field      clock: fmt       count: min, at, done       ticker: text, speed
   Colours: #rrggbb, #rrggbbaa, or main / hi / dark (the church's colours, Settings › The church) */
(function () {
  const G = window.GFXD = {};
  G.IN = [['none', 'None'], ['fade', 'Fade'], ['left', 'From the left'], ['right', 'From the right'], ['up', 'From below'], ['down', 'From above'], ['zoom', 'Zoom in'], ['pop', 'Pop'], ['wiper', 'Wipe to the right'], ['wipel', 'Wipe to the left'], ['wipeu', 'Wipe up'], ['blur', 'Out of a blur'], ['flip', 'Flip'], ['letters', 'Letter by letter']];
  G.LOOP = [['none', 'None'], ['pulse', 'Pulse'], ['float', 'Float'], ['spin', 'Turn'], ['sway', 'Sway'], ['glow', 'Glow'], ['blink', 'Blink']];
  G.FONTS = ['Church font', 'Segoe UI', 'Arial', 'Helvetica', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Garamond', 'Impact', 'Courier New'];
  const EASE = 'cubic-bezier(.2,.8,.2,1)', num = (v, d) => (v == null || v === '' || isNaN(+v) ? d : +v);
  G.color = c => { const k = APP.church(); return c === 'main' ? k.main || k.def.main : c === 'hi' ? k.hi || k.def.hi : c === 'dark' ? k.dark || k.def.dark : /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : 'transparent'; };
  const frames = (k, L) => ({
    fade: [{ opacity: 0 }, { opacity: 1 }], left: [{ transform: `translateX(${-(L.x + L.w + 40)}px)` }, { transform: 'none' }], right: [{ transform: `translateX(${1960 - L.x}px)` }, { transform: 'none' }],
    up: [{ transform: 'translateY(70px)', opacity: 0 }, { transform: 'none', opacity: 1 }], down: [{ transform: 'translateY(-70px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
    zoom: [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], pop: [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }],
    wiper: [{ clipPath: 'inset(-20% 100% -20% -5%)' }, { clipPath: 'inset(-20% -5% -20% -5%)' }], wipel: [{ clipPath: 'inset(-20% -5% -20% 100%)' }, { clipPath: 'inset(-20% -5% -20% -5%)' }], wipeu: [{ clipPath: 'inset(100% -5% -5% -5%)' }, { clipPath: 'inset(-5% -5% -5% -5%)' }],
    blur: [{ filter: 'blur(30px)', opacity: 0 }, { filter: 'blur(0)', opacity: 1 }], flip: [{ transform: 'perspective(1200px) rotateX(-90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }],
  }[k]);
  const loops = { pulse: [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], float: [{ transform: 'translateY(0)' }, { transform: 'translateY(-14px)' }, { transform: 'translateY(0)' }], spin: [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }],
    sway: [{ transform: 'rotate(-3deg)' }, { transform: 'rotate(3deg)' }, { transform: 'rotate(-3deg)' }], glow: [{ filter: 'brightness(1)' }, { filter: 'brightness(1.5)' }, { filter: 'brightness(1)' }], blink: [{ opacity: 1 }, { opacity: .15 }, { opacity: 1 }] };
  const clockT = f => { const d = new Date(); return f === 'date' ? d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) : d.toLocaleTimeString([], f === '12s' ? { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true } : f === '24' ? { hour: '2-digit', minute: '2-digit', hour12: false } : f === '24s' ? { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false } : { hour: 'numeric', minute: '2-digit', hour12: true }); };
  const countT = (L, end) => { let t = end; if (L.at && /^\d{1,2}:\d{2}$/.test(L.at)) { const d = new Date(), [h, m] = L.at.split(':'); d.setHours(+h, +m, 0, 0); t = +d; } const s = Math.max(0, Math.ceil((t - Date.now()) / 1000)); if (!s) return L.done || '0:00'; const h = Math.floor(s / 3600); return (h ? h + ':' : '') + String(Math.floor(s / 60) % 60).padStart(h ? 2 : 1, '0') + ':' + String(s % 60).padStart(2, '0'); };
  // vector shapes, in a 100 x 100 box; drawn in any colour or fade
  G.VEC = { triangle: ['Triangle', 'M50 0 100 100H0Z'], diamond: ['Diamond', 'M50 0 100 50 50 100 0 50Z'], star: ['Star', 'M50 0 61.8 35.3 100 35.3 69.1 57.1 80.9 92.7 50 70.9 19.1 92.7 30.9 57.1 0 35.3 38.2 35.3Z'], heart: ['Heart', 'M50 95C18 70 0 52 0 29 0 12 12 3 26 3c10 0 19 6 24 15C55 9 64 3 74 3c14 0 26 9 26 26 0 23-18 41-50 66Z'],
    cross: ['Cross', 'M38 0H62V28H92V50H62V100H38V50H8V28H38Z'], arrow: ['Arrow', 'M0 32H60V8L100 50 60 92V68H0Z'], chevron: ['Chevron', 'M0 0H70L100 50 70 100H0L30 50Z'], hexagon: ['Hexagon', 'M25 0H75L100 50 75 100H25L0 50Z'], bubble: ['Speech bubble', 'M10 0H90Q100 0 100 12V62Q100 74 90 74H46L22 100V74H10Q0 74 0 62V12Q0 0 10 0Z'],
    ribbon: ['Ribbon', 'M0 0H100L90 50 100 100H0L10 50Z'], wave: ['Wave', 'M0 40C20 5 35 5 50 30S80 60 100 22V100H0Z'], ring: ['Ring', 'M50 0A50 50 0 1 1 49.9 0ZM50 12A38 38 0 1 0 50.1 12Z'], frame: ['Frame', 'M0 0H100V100H0ZM4 6V94H96V6Z'] };
  const mask = (u, fit) => { const s = `url("${u}") center / ${fit} no-repeat`; return { mask: s, webkitMask: s }; };
  G.fields = g => (g.layers || []).filter(L => L.field && !L.hide && ['text', 'ticker', 'img'].includes(L.t));
  G.src = s => !s ? '' : /^(\/|gfx\/)/.test(s) ? s : APP.media(s);

  function look(L, val, end) {
    const e = document.createElement('div'), st = (o) => Object.assign(e.style, o); e.className = 'gx gx-' + L.t;
    st({ position: 'absolute', inset: '0', boxSizing: 'border-box' });
    if (['text', 'clock', 'count', 'ticker'].includes(L.t)) {
      st({ display: 'flex', alignItems: { top: 'flex-start', bottom: 'flex-end' }[L.valign] || 'center', overflow: L.t === 'ticker' ? 'hidden' : 'visible', color: G.color(L.color || '#ffffff'),
        fontFamily: L.font && L.font !== 'Church font' ? `"${L.font}", sans-serif` : 'var(--gx-font, "Segoe UI", sans-serif)', fontSize: num(L.size, 60) + 'px', fontWeight: L.bold ? 800 : 500, fontStyle: L.italic ? 'italic' : 'normal', lineHeight: num(L.lh, 1.15), letterSpacing: num(L.ls, 0) + 'px',
        textTransform: L.upper ? 'uppercase' : 'none', textShadow: L.shadow ? '0 4px 14px rgba(0,0,0,.6)' : 'none', webkitTextStroke: L.line ? num(L.line, 0) + 'px rgba(0,0,0,.85)' : '', paintOrder: 'stroke fill' });
      const s = document.createElement('div'); s.className = 'gx-in'; Object.assign(s.style, { width: '100%', textAlign: L.align || 'left', whiteSpace: L.t === 'ticker' ? 'nowrap' : 'pre-wrap', overflowWrap: 'anywhere' });
      if (L.t === 'clock' || L.t === 'count') { const f = () => { s.textContent = L.t === 'clock' ? clockT(L.fmt) : countT(L, end); }; f(); s.style.fontVariantNumeric = 'tabular-nums'; const h = setInterval(() => s.isConnected ? f() : clearInterval(h), 500); }
      else if (L.t === 'ticker') {
        const items = String(val).split('\n').map(x => x.trim()).filter(Boolean).join('      •      ') + '      •      '; s.textContent = items + items; s.style.width = 'max-content';
        requestAnimationFrame(() => { const w = s.scrollWidth / 2; if (w) s.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-w}px)` }], { duration: w / num(L.speed, 140) * 1000, iterations: Infinity }); });
      } else s.textContent = val;
      e.appendChild(s);
    } else if (L.t === 'box') {
      const a = G.color(L.fill || 'main'), b = L.fill2 ? G.color(L.fill2) : '';
      const vec = G.VEC[L.shape];
      if (vec) { const i = document.createElement('div'); Object.assign(i.style, { width: '100%', height: '100%', background: b ? `linear-gradient(${num(L.angle, 90)}deg, ${a}, ${b})` : a }, mask('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><path fill-rule="evenodd" d="${vec[1]}"/></svg>`), '100% 100%')); e.appendChild(i); st({ filter: L.shadow ? 'drop-shadow(0 10px 30px rgba(0,0,0,.5))' : '' }); return e; }
      st({ background: b ? `linear-gradient(${num(L.angle, 90)}deg, ${a}, ${b})` : a, borderRadius: L.shape === 'ellipse' ? '50%' : L.shape === 'pill' ? '9999px' : num(L.radius, 0) + 'px', transform: L.shape === 'slant' ? 'skewX(-14deg)' : '', border: num(L.bw, 0) ? `${num(L.bw, 0)}px solid ${G.color(L.bcolor || '#ffffff')}` : '0', boxShadow: L.shadow ? '0 14px 44px rgba(0,0,0,.45)' : 'none', backdropFilter: num(L.blur, 0) ? `blur(${num(L.blur, 0)}px)` : '' });
    } else {
      const src = L.field && val ? val : L.src, m = document.createElement(L.t === 'video' ? 'video' : 'img');
      if (L.t === 'video') { m.muted = true; m.autoplay = true; m.loop = true; m.playsInline = true; }
      Object.assign(m.style, { width: '100%', height: '100%', objectFit: L.fit || 'contain', borderRadius: num(L.radius, 0) + 'px', display: 'block' }); m.onerror = () => { m.style.visibility = 'hidden'; };
      if (src && src !== '-') m.src = src === 'logo' ? G.logo() : G.src(src); else m.style.visibility = 'hidden';
      // one colour for all of it: a logo or an icon (its shape is what is not see-through)
      if (L.t === 'img' && L.tint && m.src) { const i = document.createElement('div'); Object.assign(i.style, { width: '100%', height: '100%', background: G.color(L.tint) }, mask(m.src, L.fit === 'cover' ? 'cover' : L.fit === 'fill' ? '100% 100%' : 'contain')); st({ filter: L.shadow ? 'drop-shadow(0 10px 30px rgba(0,0,0,.5))' : '' }); e.appendChild(i); return e; }
      st({ filter: L.shadow ? 'drop-shadow(0 10px 30px rgba(0,0,0,.5))' : '' }); e.appendChild(m);
    }
    return e;
  }
  G.logo = () => { const l = APP.church().logo; return l && l !== '-' ? APP.media(l) : 'gfx/logo/' + (APP.brand.stLogo ? encodeURIComponent(APP.brand.stLogo) : APP.brand.key === 'mgs' ? 'logo-mark-white.png' : 'anzgac-logo-white.png'); };
  // a long text gets smaller to stay in its box
  function fit(e, L) { const s = e.querySelector('.gx-in'); if (!s || L.t !== 'text') return; let z = num(L.size, 60); for (let i = 0; i < 40 && z > 12 && (s.scrollHeight > L.h + 4 || s.scrollWidth > L.w + 4); i++) { z *= .95; e.style.fontSize = z + 'px'; } }

  /* put graphic g in el (1920 x 1080). o: { fields: { layer id: value }, play: animate in, still: no loops (the editor) }
     returns { out() -> how long it takes (ms), layers: { id: element }, length } */
  G.draw = (el, g, o) => {
    o = o || {}; el.innerHTML = ''; const map = {}, end0 = o.end || 0, V = o.fields || {};
    const bg = g.bg || {};
    if (g.kind === 'fs' && (bg.color || bg.img)) {
      const b = document.createElement('div'); b.className = 'gx-bg'; Object.assign(b.style, { position: 'absolute', inset: '0', background: bg.color2 ? `linear-gradient(135deg, ${G.color(bg.color)}, ${G.color(bg.color2)})` : G.color(bg.color) });
      if (bg.img) { const v = /\.(mp4|m4v|mov|webm)$/i.test(bg.img), m = document.createElement(v ? 'video' : 'img'); if (v) { m.muted = m.autoplay = m.loop = m.playsInline = true; } m.src = G.src(bg.img); Object.assign(m.style, { width: '100%', height: '100%', objectFit: 'cover', opacity: num(bg.op, 100) / 100 }); b.appendChild(m); }
      el.appendChild(b);
    }
    let length = 0;
    (g.layers || []).forEach(L => {
      if (L.hide) return;
      const w = document.createElement('div'); w.className = 'gxl'; w.dataset.id = L.id;
      Object.assign(w.style, { position: 'absolute', left: L.x + 'px', top: L.y + 'px', width: L.w + 'px', height: L.h + 'px', transform: num(L.rot, 0) ? `rotate(${num(L.rot, 0)}deg)` : '', opacity: num(L.op, 100) / 100 });
      const an = document.createElement('div'), lp = document.createElement('div'); [an, lp].forEach(x => Object.assign(x.style, { position: 'absolute', inset: '0' }));
      const val = V[L.id] != null ? V[L.id] : L.t === 'img' ? L.src || '' : L.text || '', e = look(L, val === '-' ? '' : val, end0 || Date.now() + num(L.min, 10) * 60000);
      lp.appendChild(e); an.appendChild(lp); w.appendChild(an); el.appendChild(w); map[L.id] = w; fit(e, L);
      const I = L.in || {}, ms = num(I.ms, 600), at = num(I.at, 0); length = Math.max(length, I.k && I.k !== 'none' ? at + ms : 0);
      if (o.play && I.k && I.k !== 'none') {
        if (I.k === 'letters' && L.t === 'text') {
          const s = e.querySelector('.gx-in'), t = [...s.textContent]; s.textContent = '';
          t.forEach((c, i) => { const q = document.createElement('span'); q.textContent = c; q.style.opacity = 0; s.appendChild(q); q.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 60, delay: at + ms * i / t.length, fill: 'both' }); });
        } else { const f = frames(I.k, L); if (f) an.animate(f, { duration: ms, delay: at, easing: EASE, fill: 'both' }); }
      }
      if (!o.still && L.loop && loops[L.loop.k]) lp.animate(loops[L.loop.k], { duration: num(L.loop.s, 3) * 1000, delay: at + ms, iterations: Infinity, easing: L.loop.k === 'spin' ? 'linear' : 'ease-in-out' });
    });
    return { layers: map, length, out() {
      let most = 0;
      (g.layers || []).forEach(L => { const w = map[L.id]; if (!w) return; const O = L.out || {}, ms = num(O.ms, 400), f = frames(O.k || 'fade', L); if (O.k === 'none' || !f) return; most = Math.max(most, ms); w.firstChild.animate(f.slice().reverse().map(x => { const y = Object.assign({}, x); delete y.offset; return y; }), { duration: ms, easing: 'cubic-bezier(.6,0,.8,.3)', fill: 'both' }); });
      const b = el.querySelector('.gx-bg'); if (b) { b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.max(most, 300), fill: 'both' }); most = Math.max(most, 300); }
      return most;
    } };
  };
})();
