// Tells the site's owner how much the game is played: a name if the player gives one, the kind of device, and each battle (map, opponents,
// minutes, result). The owner reads it at /stats, which nothing in the game links to.
// Nothing is sent before a battle has gone on for a little while, or where there is no server/plays.js behind the page.
// It only watches: it must never change the Sim, and a battle must never wait for it.
(function (G) {
  const P = G.page, { opt } = P, $ = id => document.getElementById(id), { DIFF } = G.data, URL_ = /^http/.test(location.protocol) ? new URL('stats/', location.href.split(/[?#]/)[0]).href : '';
  const FIRST = 15, EVERY = 60, IDLE = 180000; // seconds played before the first note, seconds between notes, and how long without a touch still counts as playing
  const get = (s, k) => { try { return JSON.parse(s.getItem('im.' + k)); } catch (e) { return null; } }, set = (s, k, v) => { try { if (v) s.setItem('im.' + k, JSON.stringify(v)); else s.removeItem('im.' + k); } catch (e) { /* private mode */ } };
  const fresh = () => [...crypto.getRandomValues(new Uint8Array(10))].map(b => b.toString(16).padStart(2, '0')).join('');
  let on = false, id = get(localStorage, 'player'), cur = null, sim = null, touched = performance.now(), prev = touched;

  const device = () => !G.phone.touch ? 'computer' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
  function send(o, last) { // last: the page may be about to go
    if (!on) return; const body = JSON.stringify(Object.assign({ id }, o)); if (last && navigator.sendBeacon) { navigator.sendBeacon(URL_ + 'note', new Blob([body], { type: 'application/json' })); return; }
    fetch(URL_ + 'note', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => { /* the next note says it all again */ });
  }
  function note(last) {
    if (!cur || cur.play.secs < FIRST) return; if (!id) set(localStorage, 'player', id = fresh());
    cur.told = cur.play.secs; send({ name: opt.name || '', dev: device(), battle: { id: cur.play.id, secs: Math.round(cur.play.secs), map: cur.map, kind: cur.kind, foes: cur.foes, online: cur.online, end: cur.end } }, last);
  }
  function begun() { // a battle we haven't met. One picked up again after a reload keeps its number and its minutes
    const s = P.setup, net = P.net; sim = P.sim; cur = null; if (!s || s.test) return; let play = s.play;
    if (net) { const tag = net.room + '-' + net.n, was = get(sessionStorage, 'play'); play = was && was.tag === tag ? was : { tag, id: fresh(), secs: 0 }; } else if (!play) play = s.play = { id: fresh(), secs: 0 }; // s goes into the save
    const bots = s.players.filter(p => p.ai).map(p => DIFF[p.ai].name.toLowerCase()), people = s.players.length - bots.length, c = {}; for (const b of bots) c[b] = (c[b] || 0) + 1; // each browser speaks only for itself
    cur = { play, told: 0, online: !!net, end: null, map: G.map.nameOf(s.map), kind: G.roster.KINDS[G.roster.kindOf(s.kind)].name, foes: [people > 1 ? `${people} people` : '', ...Object.keys(c).map(k => `${c[k]} ${k}`)].filter(Boolean).join(', ') };
  }
  function tick() {
    const t = performance.now(), dt = Math.min(2, (t - prev) / 1000); prev = t; if (!P.sim) { if (cur) { note(); cur = null; } sim = null; return; }
    if (P.sim !== sim) { if (P.mode !== 'play') return; if (cur) note(); begun(); } if (!cur || cur.end) return;
    if (P.mode === 'play' && !P.paused && !document.hidden && t - touched < IDLE) { cur.play.secs += dt; if (cur.online) set(sessionStorage, 'play', cur.play); }
    const me = G.debug.me, o = sim.over; if (o) cur.end = o.winner >= 0 && sim.ally(me, o.winner) ? 'won' : 'lost'; else if (!sim.players[me].alive && !sim.players.some(p => p.id !== me && p.alive && sim.ally(me, p.id))) cur.end = 'lost';
    if (cur.end || (cur.told ? cur.play.secs - cur.told >= EVERY : cur.play.secs >= FIRST)) note();
  }

  // The name: the same one on the setup screen and in the lobby
  $('my-name').value = opt.name || ''; $('my-name').oninput = () => { opt.name = $('l-name').value = $('my-name').value; P.keep(); }; $('l-name').addEventListener('input', () => { $('my-name').value = $('l-name').value; });
  if (URL_) fetch(URL_ + 'ping', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).then(r => {
    if (!r.plays) return; on = true; $('who').hidden = false;
    for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(e, () => { touched = performance.now(); }, { passive: true, capture: true });
    setInterval(tick, 1000); document.addEventListener('visibilitychange', () => { if (document.hidden && cur && !cur.end) note(true); });
  }).catch(() => { /* a copy of the game without the counter */ });
  G.plays = { player: () => { if (!id) set(localStorage, 'player', id = fresh()); return id; }, be(v) { if (typeof v !== 'string' || !/^[a-z0-9]{12,32}$/.test(v) || v === id) return false; set(localStorage, 'player', id = v); return true; }, // js/shelf.js: one person on several devices counts once
    get on() { return on; }, get cur() { return cur; }, tick };
})(globalThis.G = globalThis.G || {});
