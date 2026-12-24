// All sound is synthesised in the browser: no audio files.
(function (G) {
  let ac = null, out, sfx, mus = null, noise, timer = null; const last = {}; const set = { sound: 0.7, music: 0, voice: true };
  // An iPhone mutes a page's sounds along with its ringer unless the page says it plays media, as a video does. That also stops
  // music from other apps, so with the sound turned off here it is given back.
  function session() { try { if (navigator.audioSession) navigator.audioSession.type = set.sound > 0 || set.music > 0 ? 'playback' : 'ambient'; } catch (e) { /* not on this browser */ } }
  // Phones stop the sound after a call or a look at another app ('interrupted' on an iPhone), and only let a finished tap start it
  function wake() { if (ac && ac.state !== 'running') ac.resume().catch(() => {}); }
  // On an iPhone a spoken line stops all the other sound, and nothing starts it again by itself. So `tick` does, once the voice has finished,
  // and the page never has the music and the voice on together there (`keep` in ui.js).
  let cut = 0, asked = 0; const talking = () => { try { return speechSynthesis.speaking; } catch (e) { return false; } };
  function changed() { if (ac.state === 'running') { if (cut && loop) { cut = 0; halt(); } } else cut = 1; }
  let spoke = false;
  function tap(e) { wake(); if (e.type !== 'touchend' || spoke || !set.voice || set.music > 0 && G.phone.ios || set.sound <= 0) return; spoke = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* no speech here */ } } // the first words must come from a tap as well
  for (const t of ['touchend', 'click']) addEventListener(t, tap, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden || !ac || !pocket) return; ac.suspend().then(() => ac.resume()).catch(() => {}); }); // it can say it is running and be silent: off and on again cures that
  const pocket = matchMedia('(pointer: coarse)').matches, LOUD = pocket ? 0.8 : 0.6; // a phone's speaker has no bass, so there the music is louder and its bass line is doubled higher up
  function init() {
    if (ac) { wake(); return; }
    session();
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    ac.onstatechange = changed; out = ac.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 6; out.connect(ac.destination);
    sfx = ac.createGain(); sfx.gain.value = set.sound; sfx.connect(out);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function chain(v, pan, to) { const g = ac.createGain(); g.gain.value = v; if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); p.connect(to || sfx); } else g.connect(to || sfx); return g; }
  function hiss(dst, t, dur, f0, f1, v, type = 'lowpass', q = 0.7) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(dst); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  function tone(dst, t, dur, f0, f1, v, type = 'sine') { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(dst); o.start(t); o.stop(t + dur + 0.02); }
  const S = {
    rifle: (d, t) => { hiss(d, t, 0.09, 3800, 700, 0.5); tone(d, t, 0.05, 240, 90, 0.25, 'square'); },
    mg: (d, t) => { hiss(d, t, 0.07, 3000, 600, 0.45); tone(d, t, 0.05, 190, 70, 0.3, 'square'); },
    cannon: (d, t) => { hiss(d, t, 0.32, 2200, 130, 0.9); tone(d, t, 0.28, 150, 38, 0.9); },
    big: (d, t) => { hiss(d, t, 0.55, 1700, 80, 1); tone(d, t, 0.5, 110, 28, 1.1); },
    rocket: (d, t) => { hiss(d, t, 0.5, 900, 3200, 0.35, 'bandpass', 1.2); hiss(d, t, 0.12, 2500, 400, 0.4); },
    flak: (d, t) => { hiss(d, t, 0.08, 2600, 500, 0.4); tone(d, t, 0.07, 300, 100, 0.25, 'square'); },
    arc: (d, t) => { for (let i = 0; i < 6; i++) hiss(d, t + i * 0.035 + Math.random() * 0.02, 0.05, 6500, 2200, 0.5, 'highpass'); tone(d, t, 0.32, 90, 60, 0.35, 'sawtooth'); tone(d, t, 0.2, 1900, 300, 0.12, 'sawtooth'); },
    beam: (d, t) => { tone(d, t, 0.45, 1500, 240, 0.3, 'sawtooth'); tone(d, t, 0.4, 760, 120, 0.4); hiss(d, t, 0.25, 6000, 1200, 0.3, 'highpass'); },
    warp: (d, t) => { tone(d, t, 0.3, 180, 1500, 0.22, 'sawtooth'); hiss(d, t, 0.34, 900, 6500, 0.3, 'bandpass', 2); tone(d, t + 0.26, 0.4, 1300, 90, 0.3); hiss(d, t + 0.27, 0.12, 6000, 1500, 0.35); },
    jam: (d, t) => { tone(d, t, 0.5, 240, 1900, 0.16, 'square'); tone(d, t + 0.05, 0.5, 1700, 110, 0.2, 'sawtooth'); },
    snipe: (d, t) => { hiss(d, t, 0.05, 7000, 2500, 0.8); hiss(d, t + 0.02, 0.5, 2600, 160, 0.5); tone(d, t, 0.12, 320, 60, 0.6); },
    flame: (d, t) => { hiss(d, t, 0.3, 700, 420, 0.6, 'bandpass', 0.6); hiss(d, t, 0.3, 2400, 900, 0.2); },
    hit: (d, t) => { hiss(d, t, 0.22, 1500, 150, 0.5); tone(d, t, 0.16, 120, 45, 0.4); },
    boom: (d, t) => { hiss(d, t, 0.9, 1300, 60, 1); tone(d, t, 0.6, 95, 26, 1.1); },
    bigboom: (d, t) => { hiss(d, t, 1.9, 1100, 40, 1.2); tone(d, t, 1.2, 75, 20, 1.3); hiss(d, t + 0.25, 1.1, 800, 50, 0.7); },
    nuke: (d, t) => { hiss(d, t, 5, 900, 28, 1.6); tone(d, t, 3.6, 62, 17, 1.6); hiss(d, t + 0.5, 4, 300, 30, 1); },
    die: (d, t) => { tone(d, t, 0.18, 330, 130, 0.12, 'sawtooth'); hiss(d, t, 0.1, 900, 200, 0.2); },
    click: (d, t) => { tone(d, t, 0.05, 900, 500, 0.22, 'square'); hiss(d, t, 0.02, 5000, 2000, 0.2); },
    ready: (d, t) => { tone(d, t, 0.12, 660, 655, 0.2, 'triangle'); tone(d, t + 0.1, 0.2, 990, 985, 0.2, 'triangle'); },
    deny: (d, t) => { tone(d, t, 0.09, 180, 170, 0.22, 'square'); tone(d, t + 0.11, 0.14, 140, 130, 0.22, 'square'); },
    place: (d, t) => { hiss(d, t, 0.4, 500, 90, 0.8); tone(d, t, 0.22, 90, 40, 0.8); hiss(d, t + 0.16, 0.5, 2400, 900, 0.16, 'bandpass', 3); },
    laid: (d, t) => { hiss(d, t, 0.12, 900, 300, 0.4); tone(d, t + 0.05, 0.06, 420, 300, 0.2, 'square'); },
    jet: (d, t) => { hiss(d, t, 2.2, 500, 2600, 0.7, 'bandpass', 0.8); hiss(d, t + 0.9, 2, 1800, 160, 0.6); tone(d, t, 2.2, 70, 150, 0.35, 'sawtooth'); },
    alert: (d, t) => { for (let i = 0; i < 3; i++) tone(d, t + i * 0.22, 0.17, 520, 760, 0.17, 'square'); },
    order: (d, t) => { tone(d, t, 0.045, 1250, 1240, 0.1, 'square'); tone(d, t + 0.055, 0.05, 1560, 1550, 0.1, 'square'); },
    sell: (d, t) => { for (let i = 0; i < 4; i++) tone(d, t + i * 0.05, 0.08, 1500 + i * 260, 1500 + i * 260, 0.1, 'triangle'); hiss(d, t, 0.4, 700, 200, 0.35); },
    load: (d, t) => { hiss(d, t, 0.05, 1800, 500, 0.5); tone(d, t, 0.06, 210, 120, 0.4, 'square'); hiss(d, t + 0.09, 0.07, 1100, 300, 0.6); tone(d, t + 0.09, 0.09, 130, 70, 0.6, 'square'); },
    timber: (d, t) => { for (let i = 0; i < 4; i++) hiss(d, t + i * 0.05 + Math.random() * 0.03, 0.05, 2600 - i * 300, 700, 0.6, 'bandpass', 3); hiss(d, t + 0.5, 0.35, 900, 150, 0.6); tone(d, t + 0.5, 0.18, 90, 38, 0.6); },
    crash: (d, t) => { hiss(d, t, 0.18, 2600, 200, 0.8); tone(d, t, 0.2, 130, 40, 0.9); tone(d, t, 0.25, 410, 190, 0.18, 'square'); hiss(d, t + 0.08, 0.25, 4200, 1500, 0.25, 'bandpass', 2); },
    thud: (d, t) => { tone(d, t, 0.14, 95, 40, 0.9); hiss(d, t, 0.08, 600, 120, 0.5); },
    skid: (d, t) => { hiss(d, t, 0.24, 1500, 900, 0.4, 'bandpass', 2.5); },
    launch: (d, t) => { hiss(d, t, 3, 200, 1300, 1); tone(d, t, 3, 45, 90, 0.8, 'sawtooth'); },
  };
  const GAP = { rifle: 45, mg: 50, flak: 55, bunker: 50, hit: 50, die: 80, flame: 140, skid: 150, crash: 200 };
  function play(k, v = 1, pan = 0) {
    if (!ac || ac.state !== 'running' || !S[k] || v < 0.03 || set.sound <= 0) return; const n = performance.now(); if (n - (last[k] || 0) < (GAP[k] || 30)) return; last[k] = n; S[k](chain(v, pan), ac.currentTime + 0.005);
  }
  // spoken lines through the browser's own speech engine, when it has one
  let voices = null, busy = 0;
  function say(text, o = {}) {
    if (!set.voice || set.sound <= 0) return; try {
      const s = window.speechSynthesis; if (!s) return; const n = performance.now(); if (o.low && (s.speaking || n < busy)) return; if (o.top) s.cancel(); else if (s.pending) return;
      const u = new SpeechSynthesisUtterance(text); if (!voices || !voices.length) voices = s.getVoices().filter(v => /^en/i.test(v.lang)); if (voices.length) u.voice = o.unit ? voices[(o.unit * 3 + 1) % voices.length] : voices.find(v => /female|samantha|zira|google uk english female/i.test(v.name)) || voices[0];
      u.rate = o.rate || 1.08; u.pitch = o.pitch || 0.95; u.volume = Math.min(1, set.sound * 1.1); s.speak(u); busy = n + 900;
    } catch (e) { /* no speech here */ }
  }
  // A marching loop: drums, bass riff and brass stabs. Played once into a recording when someone first turns it up, which then goes round by itself.
  // It used to be played note by note between the effects, through the same compressor, and on Nick's iPhone the first effect silenced it for good.
  let song = null, loop = null, quiet = 0, ear = null, began = 0, at = 0; /* where in the tune it was */ const RIFF = [0, 0, 3, 0, 5, 0, 3, -2, 0, 0, 3, 0, 7, 5, 3, -2], ROOT = [0, 0, -4, -2], STEP = 60 / 112 / 4, LONG = STEP * 128;
  async function record() {
    const rate = ac.sampleRate, n = Math.round(LONG * rate), tail = rate, real = ac, off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, n + tail, rate), out = off.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 6; out.connect(off.destination);
    ac = off; try { // hiss and tone make their sounds for whichever `ac` is
      for (let step = 0; step < 128; step++) {
        const b = step % 16, bar = step >> 4, r = ROOT[bar >> 1], t = step * STEP, f = n => 41.2 * Math.pow(2, (n + r) / 12);
        if (b % 4 === 0) { tone(out, t, 0.2, 130, 38, 1); hiss(out, t, 0.03, 2500, 500, 0.3); } if (b % 8 === 4) { hiss(out, t, 0.17, 3200, 900, 0.7, 'bandpass', 0.8); tone(out, t, 0.09, 210, 130, 0.4, 'triangle'); } if (b % 2 === 0) hiss(out, t, 0.035, 9000, 7000, 0.2, 'highpass'); if (bar === 7 && b > 11) hiss(out, t, 0.1, 3200, 1200, 0.5, 'bandpass', 0.8);
        tone(out, t, STEP * 0.95, f(RIFF[b]) * 2, f(RIFF[b]) * 2, 0.26, 'sawtooth'); tone(out, t, STEP * 0.95, f(RIFF[b]), f(RIFF[b]), 0.5, 'square'); if (pocket) tone(out, t, STEP * 0.95, f(RIFF[b]) * 8, f(RIFF[b]) * 8, 0.12, 'square');
        if (bar > 3 && (b === 0 || b === 6 || b === 12)) for (const n of [24, 31, 36]) tone(out, t, STEP * (b === 12 ? 3.5 : 2), f(n), f(n) * 0.995, 0.1, 'sawtooth');
      }
    } finally { ac = real; }
    const d = (await new Promise((ok, no) => { off.oncomplete = e => ok(e.renderedBuffer); const p = off.startRendering(); if (p && p.catch) p.catch(no); })).getChannelData(0), S = ac.createBuffer(1, n, rate), q = S.getChannelData(0); let top = 0.01;
    for (let i = 0; i < n; i++) { q[i] = d[i] + (i < tail ? d[n + i] : 0); top = Math.max(top, Math.abs(q[i])); } for (let i = 0; i < n; i++) q[i] *= 0.9 / top; song = S; // what still rings at the end is heard at the start
  }
  function halt() { if (loop) { at = (ac.currentTime - began) % LONG; loop.onended = null; try { loop.stop(); } catch (e) { /* ended already */ } loop.disconnect(); loop = null; } if (mus) { mus.disconnect(); mus = null; } quiet = 0; }
  function tick() { // now and then: is the music on when it should be, and really there?
    if (!ac) return; if (ac.state !== 'running' && !document.hidden && !talking() && performance.now() - asked > 1000) { asked = performance.now(); wake(); } if (set.music <= 0) { if (loop) halt(); return; } if (!song) { song = 'soon'; record().catch(() => { song = 'none'; }); return; } if (typeof song === 'string' || ac.state !== 'running') return;
    if (loop) { ear.getFloatTimeDomainData(ear.box); quiet = ear.box.some(v => v) ? 0 : quiet + 1; if (quiet < 6) return; halt(); } // no sound at all for over a second: start again
    mus = ac.createGain(); mus.gain.value = set.music * LOUD; mus.connect(ac.destination); ear = ac.createAnalyser(); ear.fftSize = 2048; ear.box = new Float32Array(2048); mus.connect(ear); loop = ac.createBufferSource(); loop.buffer = song; loop.loop = true; loop.onended = halt; loop.connect(mus); loop.start(0, at); began = ac.currentTime - at;
  }
  function apply(o) { Object.assign(set, o); if (ac) session(); if (sfx) sfx.gain.value = set.sound; if (mus) mus.gain.value = set.music * LOUD; if (!timer) timer = setInterval(tick, 250); if (!set.voice) try { speechSynthesis.cancel(); } catch (e) { /* none */ } }
  // The engine of the vehicle you sit in, tone times as high as a tank's. v: 0 to 1, how fast; push: 0 to 1, how hard it is working
  let eng = null;
  function engine(on, v = 0, push = 0, tone = 1) {
    if (!ac || ac.state !== 'running') return; const t = ac.currentTime;
    if (!eng) { if (!on) return; const g = ac.createGain(), f = ac.createBiquadFilter(), n = ac.createBufferSource(), ng = ac.createGain(), a = ac.createOscillator(), b = ac.createOscillator(); g.gain.value = 0; f.type = 'lowpass'; n.buffer = noise; n.loop = true; ng.gain.value = 0.25; a.type = 'sawtooth'; b.type = 'square'; a.connect(f); b.connect(f); n.connect(ng); ng.connect(f); f.connect(g); g.connect(sfx); a.start(); b.start(); n.start(); eng = { g, f, a, b }; }
    const p = (34 + v * 38 + push * 7) * tone; eng.a.frequency.setTargetAtTime(p, t, 0.12); eng.b.frequency.setTargetAtTime(p * 0.502, t, 0.12); eng.f.frequency.setTargetAtTime((170 + v * 260 + push * 120) * tone, t, 0.1); eng.g.gain.setTargetAtTime(on ? 0.13 + 0.07 * push + 0.05 * v : 0, t, 0.12);
  }
  const state = () => !ac ? 'off' : ac.state + (set.music <= 0 ? '' : loop ? ', music on' : ', music waiting');
  G.audio = { init, play, say, apply, engine, state };
})(globalThis.G = globalThis.G || {});
