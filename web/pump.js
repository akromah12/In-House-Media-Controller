/* A picture and its sound sent into the app from this window: remote guests (extras.js) and a window of this computer
   (capture.html). netcam.rs takes it (/pushcam/ID, /pushaud/ID) and gives it to every page as a network camera. */
(function () {
  const wsUrl = p => 'ws://127.0.0.1:' + (+location.port + 30) + p, sock = (path, say) => { const o = { up: false, want: false, gone: false }; const go = () => { if (o.gone) return; const w = o.w = new WebSocket(wsUrl(path)); w.binaryType = 'arraybuffer'; w.onopen = () => { o.up = true; }; w.onmessage = e => { o.want = e.data === '1'; if (say) say(o.want); }; w.onclose = () => { o.up = false; o.want = false; if (!o.gone) setTimeout(go, 1500); }; }; go(); o.send = b => { if (o.up && o.w.bufferedAmount < 3e6) o.w.send(b); }; o.close = () => { o.gone = true; try { o.w.close(); } catch (e) {} }; return o; };
  const WORK = URL.createObjectURL(new Blob([`registerProcessor('ih-pcm',class extends AudioWorkletProcessor{constructor(){super();this.b=new Int16Array(1920);this.n=0}process(i){const c=i[0];if(!c||!c[0])return true;const l=c[0],r=c[1]||l;for(let k=0;k<l.length;k++){this.b[this.n++]=Math.max(-1,Math.min(1,l[k]))*32767;this.b[this.n++]=Math.max(-1,Math.min(1,r[k]))*32767;if(this.n===1920){this.port.postMessage(this.b.buffer.slice(0));this.n=0}}return true}})`], { type: 'application/javascript' }));
  let actx = null;
  function pump(id, st) {
    const o = { gone: false, stop: [] }, v = st.getVideoTracks()[0], a = st.getAudioTracks()[0];
    if (v) {
      const w = sock('/pushcam/' + encodeURIComponent(id)); o.stop.push(() => w.close()); let last = 0, busy = false;
      const cv = document.createElement('canvas'), g = cv.getContext('2d', { alpha: false });
      const pic = async (img, W, H) => {        // at most 30 a second and 1080p; one a second while nobody shows it (so it is told when that changes)
        const t = performance.now(); if (busy || t - last < (w.want ? 30 : 1000) || !W || !w.up) return; busy = true; last = t;
        const k = Math.min(1, 1920 / W); cv.width = Math.round(W * k / 2) * 2; cv.height = Math.round(H * k / 2) * 2; g.drawImage(img, 0, 0, cv.width, cv.height);
        const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', .86)); if (b && !o.gone) w.send(await b.arrayBuffer()); busy = false; o.n = (o.n || 0) + 1;
      };
      if (window.MediaStreamTrackProcessor) {     // goes on at full speed while this window is behind another one
        const rd = new MediaStreamTrackProcessor({ track: v.clone() }).readable.getReader(); o.stop.push(() => rd.cancel().catch(() => {}));
        (async () => { for (;;) { const { value: f, done } = await rd.read(); if (done) break; try { await pic(f, f.displayWidth, f.displayHeight); } catch (e) { busy = false; } f.close(); } })().catch(() => {});
      } else { const e = document.createElement('video'); e.muted = true; e.playsInline = true; e.srcObject = new MediaStream([v]); e.play().catch(() => {}); const t = setInterval(() => pic(e, e.videoWidth, e.videoHeight).catch(() => { busy = false; }), 33); o.stop.push(() => { clearInterval(t); e.srcObject = null; }); }
    }
    if (a) (async () => {
      actx = actx || new AudioContext({ sampleRate: 48000 }); actx.resume().catch(() => {}); if (!actx.__w) actx.__w = actx.audioWorklet.addModule(WORK); await actx.__w; if (o.gone) return;
      const w = sock('/pushaud/' + encodeURIComponent(id)), ms = new MediaStream([a]), el = new Audio(); el.muted = true; el.srcObject = ms; el.play().catch(() => {});      // (Chromium gives a guest's sound only while an element plays it)
      const src = actx.createMediaStreamSource(ms), n = new AudioWorkletNode(actx, 'ih-pcm', { numberOfOutputs: 1 }); let q = 0; n.port.onmessage = e => { if (w.want || q++ % 50 === 0) w.send(e.data); }; src.connect(n); n.connect(actx.destination);
      o.stop.push(() => { w.close(); src.disconnect(); n.disconnect(); el.srcObject = null; });
    })().catch(e => console.error(e));
    o.close = () => { o.gone = true; o.stop.forEach(f => { try { f(); } catch (e) {} }); }; return o;
  }

  window.PUMP = pump; window.PUMP.ctx = () => { actx = actx || new AudioContext({ sampleRate: 48000 }); return actx; };
})();
