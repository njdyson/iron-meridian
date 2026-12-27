// The large battle map: the radar opened up over the whole page. A click goes there and shuts it, a right-click sends whoever is selected.
// It only looks at the Sim. Orders go through what ui.js hands over. The battle goes on behind it.
(function (G) {
  const { N } = G.map, { U, B, COLORS, TPS } = G.data, $ = id => document.getElementById(id), hyp = (a, b) => Math.sqrt(a * a + b * b), SQ = G.preview.SQUASH, H = N / 2;
  const fog = document.createElement('canvas'); fog.width = fog.height = N; const fc = fog.getContext('2d'), fi = fc.createImageData(N, N);
  let P = null, cv = null, q = null, ground = null, of = null, frame = null, over = null, dirty = false, last = 0, marks = [], names = '';
  const W = G.warmap = {
    init(page) { // page: view, sim, me, live, army, act, click, aiming, alert, side, rivals
      P = page; cv = $('wm-cv'); q = cv.getContext('2d'); const d = $('warmap');
      cv.addEventListener('pointermove', e => { over = e.pointerType === 'touch' ? null : at(e); dirty = true; }); cv.addEventListener('pointerleave', () => { over = null; dirty = true; });
      cv.addEventListener('pointerdown', e => { const p = at(e); if (!p || (e.button !== 0 && e.button !== 2)) return; const r = P.click(p, thing(p), e.button === 2); if (r === 'go') { P.view.look(p.x, p.y); W.close(); } else if (r) { marks.push({ x: p.x, y: p.y, attack: r === 'attack' }); dirty = true; } });
      d.addEventListener('cancel', e => { e.preventDefault(); W.close(); }); $('wm-close').onclick = () => W.close(); addEventListener('resize', () => { dirty = true; });
      d.addEventListener('click', e => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) W.close(); });
    },
    get on() { return !!cv && $('warmap').open; },
    open() {
      if (W.on) return; const s = P.sim(); if (of !== s.map) { of = s.map; ground = G.preview.paint(Object.assign(Object.create(s.map), { ore: new Uint8Array(N * N) }), 6, 2); } // ore is drawn live, since it runs out
      frame = outline(); marks = []; over = null; names = ''; $('warmap').showModal(); W.draw();
    },
    close() { if (!W.on) return; $('warmap').close(); },
    touch() { dirty = true; },
    tick(now) { frame = outline() || frame; if (dirty || now - last > 150) { last = now; W.draw(); } },
    draw,
  };
  // The part of the ground on screen, measured from the point the camera looks at
  function outline() { const v = P.view, c = [[0, 0], [v.w - P.side(), 0], [v.w - P.side(), v.h], [0, v.h]].map(a => v.ground(a[0], a[1])); return c.every(Boolean) ? c.map(g => [g.x - v.x, g.y - v.z]) : null; }
  function at(e) { const r = cv.getBoundingClientRect(), d = G.preview.move(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, G.preview.scale(r.width, r.height, 1)), g = G.View.back(d[0], d[1], P.view.turn), x = H + g[0], y = H + g[1]; return x < 0 || y < 0 || x >= N || y >= N ? null : { x, y }; }
  function thing(p) { // what is under the pointer
    const s = P.sim(), v = P.view, near = 10 / G.preview.scale(cv.clientWidth, cv.clientHeight, 1); let best = null, bd = near; for (const u of s.units) if (!u.dead && v.seen(u) && !v.hid(u)) { const d = hyp(u.x - p.x, u.y - p.y); if (d < bd) { bd = d; best = u; } }
    const b = s.blds.find(b => !b.dead && v.seen(b) && p.x >= b.cx - 0.5 && p.y >= b.cy - 0.5 && p.x < b.cx + b.w + 0.5 && p.y < b.cy + b.h + 0.5) || (!best && P.spanAt(p)); return b && (!best || bd > near * 0.5) ? b : best;
  }
  const hex = p => '#' + COLORS[p.color].hex.toString(16).padStart(6, '0');
  function draw() {
    dirty = false; const s = P.sim(), v = P.view, me = P.me(), my = s.players[me], all = v.viewer < 0, r = cv.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * k), h = Math.round(r.height * k); if (!w) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const z = G.preview.scale(w, h, 1), u = k * Math.min(1.5, Math.max(0.6, r.width / 900)), [C, S] = G.View.axes(v.turn), to = (x, y) => [w / 2 + ((x - H) * C - (y - H) * S) * z, h / 2 + ((x - H) * S + (y - H) * C) * z * SQ];
    const flat = () => q.setTransform(C * z, S * z * SQ, -S * z, C * z * SQ, ...to(0, 0)), plain = () => q.setTransform(1, 0, 0, 1, 0, 0);
    plain(); q.clearRect(0, 0, w, h); flat(); q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(ground, 0, 0, N, N);
    for (const gem of [0, 1]) { q.fillStyle = gem ? '#62ead8' : '#ffd257'; for (let i = 0; i < N * N; i++) if (s.ore[i] >= 50 && !!s.gem[i] === !!gem) q.fillRect(i % N + 0.14, (i / N | 0) + 0.14, 0.72, 0.72); }
    if (!all) { const d = fi.data; for (let i = 0; i < N * N; i++) { d[i * 4] = 9; d[i * 4 + 1] = 13; d[i * 4 + 2] = 12; d[i * 4 + 3] = my.vis[i] ? 0 : my.expl[i] ? 120 : 255; } fc.putImageData(fi, 0, 0); q.drawImage(fog, -0.4, -0.4, N + 0.8, N + 0.8); }
    q.fillStyle = '#' + G.THEMES[s.map.theme].wD.toString(16).padStart(6, '0'); for (const b of s.spans) if (b.dead) for (const i of b.cells) if (all || my.expl[i]) q.fillRect(i % N - 0.03, (i / N | 0) - 0.03, 1.06, 1.06); // a gap where a bridge was
    q.lineWidth = 0.14; q.strokeStyle = '#ffffff40'; q.strokeRect(0, 0, N, N);
    for (const o of s.obs.values()) if (all || o.seen >> me & 1) { const x = o.i % N, y = o.i / N | 0; q.fillStyle = s.foe(me, o.p) ? '#ff7a5e' : '#f4ead2'; q.fillRect(x + 0.3, y + 0.3, 0.4, 0.4); }
    for (const b of s.bricks) if (v.seen(b)) { q.fillStyle = hex(s.players[b.p]); q.fillRect(b.cx, b.cy, 1, 1); q.fillStyle = '#0a0f0e'; q.fillRect(b.cx + 0.35, b.cy + 0.35, 0.3, 0.3); }
    if (s.truce) for (const [a, b, c, d] of s.lines) { q.beginPath(); q.moveTo(a, b); q.lineTo(c, d); q.lineWidth = 2.5 * u / z; q.strokeStyle = '#fff'; q.setLineDash([9 * u / z, 7 * u / z]); q.stroke(); q.setLineDash([]); }
    const mine = p => p === me, edge = p => p >= 0 && mine(p) ? '#fff' : '#0a0f0e';
    for (const b of s.blds) if (!b.dead && v.seen(b)) { q.fillStyle = v.holder(b) < 0 ? '#d8d2bd' : hex(s.players[v.holder(b)]); q.fillRect(b.cx, b.cy, b.w, b.h); q.lineWidth = 1.5 * u / z; q.strokeStyle = v.sel.has(b.id) ? '#ffd95a' : edge(b.p); q.strokeRect(b.cx, b.cy, b.w, b.h); }
    plain();
    for (const e of s.units) if (!e.dead && v.seen(e)) {
      const [x, y] = to(e.x, e.y), f = e.armor === 'inf' ? 3 : 4.6; q.beginPath(); if (e.fly) { q.moveTo(x, y - f * 1.3 * u); q.lineTo(x + f * 1.2 * u, y + f * u); q.lineTo(x - f * 1.2 * u, y + f * u); q.closePath(); } else if (e.armor === 'inf') q.arc(x, y, f * u, 0, 7); else q.rect(x - f * u * 0.85, y - f * u * 0.85, f * u * 1.7, f * u * 1.7);
      q.fillStyle = hex(s.players[v.hid(e) ? me : e.p]); q.fill(); q.lineWidth = (v.sel.has(e.id) ? 2.4 : 1.4) * u; q.strokeStyle = v.sel.has(e.id) ? '#ffd95a' : edge(v.hid(e) ? me : e.p); q.stroke();
    }
    const box = (x, y, c, dash) => { if (!frame) return; q.beginPath(); frame.forEach((f, i) => { const [a, b] = to(x + f[0], y + f[1]); i ? q.lineTo(a, b) : q.moveTo(a, b); }); q.closePath(); q.setLineDash(dash ? [6 * u, 5 * u] : []); q.lineWidth = 2 * u; q.strokeStyle = c; q.stroke(); q.setLineDash([]); };
    const aim = P.aiming(); box(v.x, v.z, '#fff'); if (over && !aim) box(over.x, over.y, '#ffffffa0', true);
    for (const m of marks) { const [x, y] = to(m.x, m.y); q.beginPath(); q.moveTo(x - 6 * u, y - 6 * u); q.lineTo(x + 6 * u, y + 6 * u); q.moveTo(x + 6 * u, y - 6 * u); q.lineTo(x - 6 * u, y + 6 * u); for (const [l, c] of [[5, '#101514'], [2.5, m.attack ? '#ff5a40' : '#a8ee6a']]) { q.lineWidth = l * u; q.strokeStyle = c; q.stroke(); } }
    const al = P.alert(); if (al && performance.now() - al.t < 30000) { const [x, y] = to(al.x, al.y); q.beginPath(); q.arc(x, y, 15 * u, 0, 7); q.lineWidth = 3 * u; q.strokeStyle = '#ff5a40'; q.stroke(); word('Last alert', x, y - 21 * u, u, w); }
    for (const h of P.rivals()) { const [x, y] = to(h.x, h.y); q.beginPath(); q.arc(x, y, 9 * u, 0, 7); q.fillStyle = h.color; q.fill(); q.lineWidth = 3 * u; q.strokeStyle = '#fff'; q.stroke(); word(h.name, x, y - 16 * u, u, w); }
    const t = over && thing(over); if (t) { const [x, y] = to(t.x, t.y), who = t.p < 0 || mine(t.p) ? '' : (s.players.length > 2 ? s.players[t.p].name + "'s " : 'Enemy '), n = (t.unit ? U : B)[t.type].name; word(who ? who + n.toLowerCase() : n, x, y - 14 * u, u, w); }
    cv.style.cursor = aim || (over && P.army().length) ? 'crosshair' : 'pointer';
    const say = `${G.map.nameOf(P.map())}, ${Math.floor(s.tick / TPS / 60)}:${String(Math.floor(s.tick / TPS) % 60).padStart(2, '0')}`; if ($('wm-name').textContent !== say) $('wm-name').textContent = say;
    const n = P.army().length, tip = aim || ((P.touch() ? 'Tap' : 'Click') + ' to go there.' + (n && !P.touch() ? ` Right-click to send your ${n > 1 ? n + ' selected units' : 'selected unit'}.` : '')); if (tip !== names) { names = tip; $('wm-tip').textContent = tip; }
  }
  function word(t, x, y, u, w) { q.font = `700 ${15 * u}px "Barlow Semi Condensed",sans-serif`; q.textAlign = 'center'; q.lineJoin = 'round'; const m = q.measureText(t).width / 2 + 6 * u; x = Math.min(w - m, Math.max(m, x)); q.lineWidth = 4 * u; q.strokeStyle = '#000d'; q.strokeText(t, x, y); q.fillStyle = '#fff'; q.fillText(t, x, y); }
})(globalThis.G = globalThis.G || {});
