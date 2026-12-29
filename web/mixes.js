/* Pictures (mixes): the hall's Program is one picture; Live (the stream) is another, and there can be more (a lobby screen,
   an overflow room, an NDI feed). Loaded after common.js by every page that draws or controls them.

   Who gets what: settings.dest = 'both' | 'hall' | 'live' (In House / Live / Both, beside Take)
     both   the hall changes and Live follows it (in its own look)
     hall   only the hall changes: Live stays on what it showed (state.mix.s.base = the Program as it was)
     live   only Live changes (its base is changed), the hall stays

   settings.mixes = [{ id, name, cam, look: { lyrics, bible, slide, announce, screen, cam, video, none }, pos, size, hideOv: [n] }]
     look, for each kind of content:  same = as it is · lt = lower third over the camera · over = full words over the camera
       side = the camera beside it · pip = it, with the camera in a corner · cam = the camera only
   state.mix[id] = { base: null (follows the hall) | a Program of its own, cam, camOnly, black, hold: { main, bg, sound, name } } */
(function () {
  const A = window.APP, clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
  const SAME = { lyrics: 'same', bible: 'same', slide: 'same', announce: 'same', screen: 'same', cam: 'same', video: 'same', none: 'same' };
  A.LOOKS = {
    same: ['Same as the hall', SAME],
    live: ['Broadcast', { lyrics: 'lt', bible: 'lt', slide: 'side', announce: 'same', screen: 'same', cam: 'same', video: 'same', none: 'cam' }],
    cam: ['Camera only', { lyrics: 'cam', bible: 'cam', slide: 'cam', announce: 'cam', screen: 'cam', cam: 'same', video: 'cam', none: 'cam' }],
  };
  A.LIVE = 's';
  A.mixes = s => { const L = s.settings.mixes; return Array.isArray(L) && L.length ? L : [{ id: 's', name: 'Live', look: SAME }]; };
  A.mixOf = (s, id) => A.mixes(s).find(m => m.id === id) || null;
  A.mixSt = (s, id) => (s.mix || {})[id] || {};
  A.lookName = m => { const j = JSON.stringify(Object.assign({}, SAME, m.look)); return (Object.entries(A.LOOKS).find(([, v]) => JSON.stringify(Object.assign({}, SAME, v[1])) === j) || ['own'])[0]; };
  const blank = () => ({ bg: { kind: 'black' }, main: null, words: true, ov: Array(8).fill(null), ovLast: Array(8).fill(null) });
  A.camOk = (s, id) => (s.settings.cams || []).find(c => c.id === id && (c.dev || c.label || c.net));
  // the camera a mix uses: picked now, else its own, else the first one
  A.mixCam = (s, id) => { const m = A.mixOf(s, id) || {}, st = A.mixSt(s, id); return A.camOk(s, st.cam) || A.camOk(s, m.cam) || (s.settings.cams || []).find(c => c.dev || c.label || c.net) || null; };

  /* what a mix shows, as a Program (bg, main, words, ov): the same shape as state.program, so output.js draws it as it is */
  A.mixProgram = (s, id) => {
    const m = A.mixOf(s, id); if (!m) return blank();
    const st = A.mixSt(s, id), src = st.base || (s.held && s.held['1']) || s.program;
    if (st.black) return blank();
    if (st.hold) return Object.assign(blank(), { main: clone(st.hold.main), bg: st.hold.bg || { kind: 'black' } });
    const out = Object.assign({}, src, { ov: (src.ov || []).map((o, i) => (m.hideOv || []).includes(i + 1) ? null : o) });
    const main = src.words === false ? null : src.main, L = Object.assign({}, SAME, m.look), cam = A.mixCam(s, id);
    const kind = main ? (L[main.type] ? main.type : 'screen') : src.bg && src.bg.kind === 'video' ? 'video' : 'none';
    let k = st.camOnly ? 'cam' : L[kind];
    if (!cam || k === 'same') return out;
    const camBg = { kind: 'cam', id: cam.id };
    out.words = true;
    if (k === 'cam' || !main) return Object.assign(out, { main: null, bg: k === 'cam' ? camBg : src.bg });
    if (k === 'lt') return Object.assign(out, { bg: camBg, main: main.type === 'lyrics' || main.type === 'bible' ? Object.assign({}, main, { layout: 'lt' }) : main });
    if (k === 'over') return Object.assign(out, { bg: camBg, main });
    if (main.type === 'cam') return out;
    return Object.assign(out, { main: { type: 'cam', layout: k, cams: [cam.id], pos: m.pos || 'br', size: m.size || 30, with: main } });
  };

  /* In House / Live / Both: every change of the Program made on the Control page goes through here (opt.dest: this once) */
  const change0 = A.change;
  A.dest = s => ['hall', 'live'].includes((s || A.state).settings.dest) ? (s || A.state).settings.dest : 'both';
  // what the keys and buttons act on now: Live's own Program when only Live is picked
  A.now = (s, d) => { s = s || A.state; return (d || A.dest(s)) === 'live' ? A.mixSt(s, A.LIVE).base || s.program : s.program; };
  /* The app's own song has one place (state.live: the lines and which one is up) that the hall and Live share while they
     show the same. When they part, the side that stays keeps its own copy in its words (main.ly), so its line does not move. */
  const lyOf = p => { const m = p && p.main; return !m ? null : m.type === 'lyrics' ? m : m.type === 'cam' && m.with && m.with.type === 'lyrics' ? m.with : null; };
  A.songOf = (s, p) => { const m = lyOf(p); return (m && m.ly) || s.live; };
  const keep = (p, L) => { const m = lyOf(p); if (m && !m.ly && L) m.ly = clone(L); };
  // the song list and Next now belong to this side: its own place comes back
  A.songTo = (s, d) => {
    const L = (s.mix || {})[A.LIVE] || {}, mine = d === 'live' ? L.base || s.program : s.program, m = lyOf(mine);
    if (!m || !m.ly) return;
    const other = d === 'live' ? s.program : L.base; if (other && other !== mine) keep(other, s.live);
    s.live = m.ly; delete m.ly;
  };
  const songAt = s => s.live ? s.live.song + '|' + s.live.index : '';
  A.change = (fn, opt) => change0(s => {
    const o = opt || {};
    if (o.raw) return fn(s);
    const d = o.dest || (s.preview.dest && o.take ? s.preview.dest : A.dest(s)), fx0 = s.fx && s.fx.id;
    s.mix = s.mix || {};
    const L = s.mix[A.LIVE] = s.mix[A.LIVE] || {};
    A.songTo(s, d);
    const song = clone(s.live), at = songAt(s);
    if (d === 'live') {
      const hall = s.program, was = JSON.stringify(L.base || hall);
      s.program = clone(L.base || hall); fn(s);
      const moved = songAt(s) !== at;
      if (JSON.stringify(s.program) !== was || moved && lyOf(s.program)) L.base = s.program;
      s.program = hall; if (moved) keep(hall, song); delete s.__to;
    } else {
      const old = clone(s.program), was = JSON.stringify(old); fn(s);
      const moved = songAt(s) !== at;
      if (JSON.stringify(s.program) !== was || moved && lyOf(old)) { if (d === 'hall') { if (!L.base) L.base = old; } else L.base = null; }
      if (moved && L.base) keep(L.base, song);
      if (L.base && lyOf(L.base) && !lyOf(s.program) && !lyOf(L.base).ly) keep(L.base, song);
    }
    if (s.fx && s.fx.id !== fx0) s.fx.dest = d;
  });
  // a change of words that are up: wherever the same thing shows (the hall, Preview, Live, the other mixes)
  A.everywhere = (s, fn) => {
    [s.program, s.preview, ...Object.values(s.mix || {}).map(m => m && m.base), ...Object.values(s.held || {})].filter(Boolean).forEach(fn);
  };

  /* ---------- network cameras (cam.net = { ndi } | { url }): pictures and sound from the app (netcam.rs) as a MediaStream */
  const WS = () => 'ws://127.0.0.1:' + (+location.port + 30), nets = {};
  function netOpen(c) {
    const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1080;
    const g = cv.getContext('2d', { alpha: false, desynchronized: true }); g.fillRect(0, 0, 1920, 1080);
    const o = { cv, st: cv.captureStream(30), n: 0, gone: false };
    let busy = false, next = null;
    const draw = async b => {
      if (busy) { next = b; return; } busy = true;       // always the newest picture
      try { const i = await createImageBitmap(new Blob([b], { type: 'image/jpeg' })); if (cv.width !== i.width || cv.height !== i.height) { cv.width = i.width; cv.height = i.height; } g.drawImage(i, 0, 0); i.close(); o.n++; } catch (e) {}
      busy = false; if (next) { const x = next; next = null; draw(x); }
    };
    const go = () => {
      if (o.gone) return;
      const w = new WebSocket(WS() + '/cam/' + encodeURIComponent(c.id)); o.ws = w; w.binaryType = 'arraybuffer';
      w.onmessage = e => draw(e.data); w.onclose = () => { if (!o.gone) setTimeout(go, 2000); };
    };
    go(); return o;
  }
  const cam0 = A.camStream;
  A.camStream = c => {
    if (!c || !c.net) return cam0(c);
    const k = c.id + JSON.stringify(c.net); if (!nets[k]) nets[k] = netOpen(c);
    return Promise.resolve(nets[k].st);
  };
  // cameras that were removed or got another address are let go
  A.onState(s => { const ok = new Set((s.settings.cams || []).filter(c => c.net).map(c => c.id + JSON.stringify(c.net))); Object.keys(nets).forEach(k => { if (!ok.has(k)) { nets[k].gone = true; try { nets[k].ws.close(); } catch (e) {} delete nets[k]; } }); });
  // the sound of a network camera, in an AudioContext: { node, close() }
  A.netSound = (ctx, id) => {
    const out = ctx.createGain(); let at = 0, gone = false, w;
    const go = () => {
      if (gone) return;
      w = new WebSocket(WS() + '/aud/' + encodeURIComponent(id)); w.binaryType = 'arraybuffer';
      w.onmessage = e => {
        const x = new Int16Array(e.data), n = x.length >> 1; if (!n || ctx.state !== 'running') return;
        const b = ctx.createBuffer(2, n, 48000), l = b.getChannelData(0), r = b.getChannelData(1);
        for (let i = 0; i < n; i++) { l[i] = x[2 * i] / 32768; r[i] = x[2 * i + 1] / 32768; }
        const t = ctx.currentTime; if (at < t + 0.01 || at > t + 0.6) at = t + 0.08;      // late, or piling up: start again close to now
        const s = ctx.createBufferSource(); s.buffer = b; s.connect(out); s.start(at); at += n / 48000;
      };
      w.onclose = () => { if (!gone) setTimeout(go, 2000); };
    };
    go(); return { node: out, close() { gone = true; try { w.close(); } catch (e) {} out.disconnect(); } };
  };

  /* ---------- a camera's picture as an element, with its colour, crop, mirror and green screen
     cam.look = { bri, con, sat, hue (100 / 0 = as it comes), zoom (100-400), x, y (0-100: which part), flip, key: { on, color, sim, soft, spill } } */
  A.camEl = (c, onErr) => {
    const d = document.createElement('div'); d.className = 'camel'; Object.assign(d.style, { position: 'absolute', inset: '0', overflow: 'hidden' });
    const v = document.createElement('video'); v.muted = true; v.autoplay = true; v.playsInline = true; d.appendChild(v); d.dataset.cam = c ? c.id : '';
    A.camStream(c).then(st => { v.srcObject = st; v.play().catch(() => {}); }).catch(e => { if (onErr) onErr(e); });
    A.camLook(d, c); return d;
  };
  A.camLook = (d, c) => {
    const L = (c && c.look) || {}, v = d.querySelector('video'), z = Math.max(100, Math.min(400, +L.zoom || 100)) / 100, p = k => L[k] == null ? 50 : +L[k];
    const style = { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', transition: 'none', transformOrigin: p('x') + '% ' + p('y') + '%',
      transform: (z > 1 ? `scale(${z})` : '') + (L.flip ? ' scaleX(-1)' : '') || 'none', filter: [['brightness', 'bri', 100], ['contrast', 'con', 100], ['saturate', 'sat', 100]].map(([f, k, n]) => L[k] != null && +L[k] !== n ? `${f}(${+L[k] / 100})` : '').join(' ') + (+L.hue ? ` hue-rotate(${+L.hue}deg)` : '') };
    let cv = d.querySelector('canvas'); const on = !!(L.key && L.key.on);
    if (on && !cv) { cv = document.createElement('canvas'); d.appendChild(cv); keyer(d, v, cv); }
    if (!on && cv) { cv.remove(); cv = null; }
    d.__key = L.key; Object.assign(v.style, style, { opacity: on ? 0 : 1 }); if (cv) Object.assign(cv.style, style);
    d.classList.toggle('keyed', on);
  };
  A.onState(s => document.querySelectorAll('.camel').forEach(d => { const c = (s.settings.cams || []).find(x => x.id === d.dataset.cam); if (c) A.camLook(d, c); }));
  function keyer(d, v, cv) {
    const g = cv.getContext('webgl', { premultipliedAlpha: false, alpha: true }); if (!g) return;
    const sh = (t, src) => { const x = g.createShader(t); g.shaderSource(x, src); g.compileShader(x); return x; }, P = g.createProgram();
    g.attachShader(P, sh(g.VERTEX_SHADER, 'attribute vec2 a;varying vec2 u;void main(){u=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0,1);}'));
    // how far the colour is from the key (chroma only, so shadows on the green count too); spill = take the green out of the edges
    g.attachShader(P, sh(g.FRAGMENT_SHADER, 'precision mediump float;varying vec2 u;uniform sampler2D t;uniform vec3 k;uniform float s,f,p;vec2 c(vec3 r){return vec2(-.169*r.r-.331*r.g+.5*r.b,.5*r.r-.419*r.g-.081*r.b);}void main(){vec3 r=texture2D(t,u).rgb;float d=distance(c(r),c(k))-s;float a=smoothstep(0.,f+.001,d);float q=clamp(1.-d/(p+.001),0.,1.);float y=dot(r,vec3(.299,.587,.114));gl_FragColor=vec4(mix(r,vec3(y),q),a);}'));
    g.linkProgram(P); g.useProgram(P); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.bindAttribLocation(P, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(P, 'a'), 2, g.FLOAT, false, 0, 0);
    g.bindTexture(g.TEXTURE_2D, g.createTexture()); [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T].forEach(w => g.texParameteri(g.TEXTURE_2D, w, g.CLAMP_TO_EDGE)); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    const U = n => g.getUniformLocation(P, n), u = { k: U('k'), s: U('s'), f: U('f'), p: U('p') };
    const draw = () => {
      if (!cv.isConnected && cv.dataset.was) { const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return; }
      if (cv.isConnected) cv.dataset.was = 1;
      if (v.readyState >= 2 && v.videoWidth) {
        if (cv.width !== v.videoWidth) { cv.width = v.videoWidth; cv.height = v.videoHeight; g.viewport(0, 0, cv.width, cv.height); }
        const K = d.__key || {}, h = /^#[0-9a-f]{6}$/i.test(K.color || '') ? K.color : '#00b140', n = (x, q) => (x == null ? q : +x) / 100;
        g.uniform3f(u.k, ...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)); g.uniform1f(u.s, n(K.sim, 18)); g.uniform1f(u.f, n(K.soft, 8)); g.uniform1f(u.p, n(K.spill, 12));
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, v); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      }
      (v.requestVideoFrameCallback && v.readyState >= 2 ? f => { let did = 0; const one = () => { if (!did) { did = 1; f(); } }; v.requestVideoFrameCallback(one); setTimeout(one, 250); } : requestAnimationFrame)(draw);
    };
    draw();
  }
})();
