// The map editor: paint on the map seen from above, with checks, undo, a look in 3D and a test battle.
// It works on the form custom.js calls "d" and saves after every change.
(function (G) {
  const { N, T } = G.map, C = G.custom, { K } = C, LIB = G.library, NN = N * N, PX = 6; // PX: picture pixels per cell
  const $ = id => document.getElementById(id), LANDS = [['temperate', 'Green'], ['desert', 'Desert'], ['snow', 'Snow']], RANDOM = { temperate: 'bridges', desert: 'basin', snow: 'frost' };
  const PAINT = [['ground', 'Clear ground', K.GROUND, 'Clears trees, water, cliffs and buildings'], ['road', 'Road', K.ROAD, 'Only for looks'], ['tree', 'Trees', K.TREE, 'Blocks everyone on the ground'], ['cliff', 'Cliffs', K.CLIFF, 'Blocks everyone on the ground'], ['water', 'Water', K.WATER, 'Blocks the way. Add a bridge to cross it'], ['ore', 'Ore', K.ORE, 'Richest in the middle of a big patch'], ['gem', 'Rich ore', K.GEM, 'Worth fighting over']];
  const PLACE = [['base', 'Base', 'M4 21V4l13 4-13 5', 'Click where a base should start. The nearest one moves there'], ['bridge', 'Bridge', 'M2 9h20M2 15h20M5 9v6M12 9v6M19 9v6', `Click on water up to ${C.MAX.span} squares wide. Click a bridge to remove it`], ['oil', 'Oil derrick', 'M6 21L12 4l6 17M8 15h8', 'Click to place. Click one to remove it'], ['house', 'House', 'M4 20V11l8-7 8 7v9z', 'Click to place a house, a different one each time. Click one to remove it. Press House again to choose the kind']];
  const SIZES = [1, 2.2, 4.2, 7, 12];
  let hk = null, d = null, id = null, tool = 'ground', size = 2, undo = [], redo = [], pic = null, pc = null, m = null, lost = [], stops = 0, keep = null, hover = null, stroke = null, late = 0, untouched = false, kind = -1, next = null, land = 'temperate', bases = 2, spaced = false;
  const v = { z: 1, x: N / 2, y: N / 2 }, hands = new Map(); let pan = null, pinch = 0, apron = new Uint8Array(NN);
  const cv = $('ed-cv'), paint = () => PAINT.find(t => t[0] === tool), say = (t, bad) => { $('ed-say').textContent = t || ''; $('ed-say').className = bad ? 'bad' : ''; };
  const hash = i => { let n = Math.imul(i + 11, 374761393); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

  // ---------- changing the map ----------
  const snap = () => ({ k: d.k.slice(), r: JSON.stringify(Object.assign({}, d, { k: 0 })) }), restore = s => { const name = d.name; d = Object.assign(JSON.parse(s.r), { k: s.k.slice(), name }); };
  function commit(before, later) { undo.push(before); if (undo.length > 80) undo.shift(); redo = []; untouched = false; settle(later); }
  function step(from, to) { if (!from.length || stroke) return; to.push(snap()); restore(from.pop()); say(''); settle(); }
  function settle(later) { // after every change. later: more brush strokes may follow, so the full picture waits for a pause
    const live = b => C.fit(d.k, b), gone = d.bridges.filter(b => !live(b)); if (gone.length) { d.bridges = d.bridges.filter(b => !gone.includes(b) && !gone.some(g => C.copies(d, 'bridge', g).some(q => same(q, b)))); say('Removed a bridge that had no water to cross', 1); }
    apron.fill(0); for (const s of d.starts) C.disc(s, C.APRON, i => { apron[i] = 1; }); for (const o of d.derricks) cells(o, i => { apron[i] = 1; });
    const c = C.check(d); m = c.m; lost = c.lost; stops = c.stop.length; const ul = $('ed-state'); ul.textContent = ''; const row = (t, k) => { const li = document.createElement('li'); li.textContent = t; li.className = k; ul.append(li); };
    for (const t of c.stop) row(t + '.', 'stop'); for (const t of c.warn) row(t + '.', 'warn'); if (!stops) row(c.warn.length ? 'You can still play it.' : 'Ready to play.', 'ok');
    $('ed-test').disabled = !!stops; $('ed-undo').disabled = !undo.length; $('ed-redo').disabled = !redo.length; $('ed-mirror').setAttribute('aria-pressed', d.mirror);
    $('ed-land').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === d.theme)); store(); clearTimeout(late); if (later) late = setTimeout(() => { if (!stroke && d) { picture(); draw(); } }, 250); else picture(); draw();
  }
  function store() { if (!untouched && !LIB.put(id, C.pack(d))) say('This browser would not save the map. Use Share to keep a copy.', 1); }
  function picture() { clearTimeout(late); pic = G.preview.paint(m, PX, 1); pc = pic.getContext('2d'); swatches(); }
  const same = (a, b) => a.x === b.x && a.y === b.y, homes = G.data.HOMES, dim = o => o.k === undefined ? { w: 2, h: 2 } : G.map.homeSize(o), cells = (o, f) => { const s = dim(o); for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) f((o.y + y) * N + o.x + x); }; // a derrick has no kind (k)
  const roll = rot => { next = { k: kind < 0 ? Math.random() * homes.length | 0 : kind, rot: rot === undefined ? Math.random() * 4 | 0 : rot }; }; // the house the next click will place. kind: the one chosen, or -1 for a different one each time
  const SET = { derricks: ['box', 1], houses: ['house', 1], bridges: ['bridge', 0] }, all = (l, o) => C.copies(d, SET[l][0], o); // the thing and its copies at the other bases
  function remove(l, o) { const c = all(l, o); d[l] = d[l].filter(q => !c.some(t => same(q, t))); }
  function add(l, o) { d[l].push(...all(l, o)); }
  const spots = i => C.copies(d, 'cell', i), set = (i, k) => { for (const j of spots(i)) d.k[j] = k; };
  const boxAt = (g, o) => { const s = dim(o); return Object.assign({}, o, { x: Math.min(N - 1 - s.w, Math.max(1, Math.round(g.x - s.w / 2))), y: Math.min(N - 1 - s.h, Math.max(1, Math.round(g.y - s.h / 2))) }); }, hit = (a, b) => { const p = dim(a), q = dim(b); return a.x < b.x + q.w && b.x < a.x + p.w && a.y < b.y + q.h && b.y < a.y + p.h; };
  const under = (l, g) => d[l].find(o => { const s = dim(o); return g.x >= o.x && g.x < o.x + s.w && g.y >= o.y && g.y < o.y + s.h; });

  // brush: every cell whose middle is inside the circle, and always the one under the pointer
  function dabs(g) { const r = SIZES[size] / 2, o = []; for (let y = Math.floor(g.y - r); y <= g.y + r; y++) for (let x = Math.floor(g.x - r); x <= g.x + r; x++) if (x >= 0 && y >= 0 && x < N && y < N && (Math.hypot(x + 0.5 - g.x, y + 0.5 - g.y) <= r || (x === Math.floor(g.x) && y === Math.floor(g.y)))) o.push(y * N + x); return o; }
  function dab(g) {
    const k = paint()[2], L = dabs(g), fill = i => {
      if (k === K.TREE && size > 0 && hash(i) > 0.62) return; if (apron[i] && k !== K.GROUND && k !== K.ROAD) { stroke.kept = true; return; }
      if (d.houses.length) { const x = i % N, y = i / N | 0, h = under('houses', { x, y }); if (h) remove('houses', h); } if (d.k[i] === k) return; set(i, k); spots(i).forEach(flat);
    };
    if (k === K.GROUND) { const R = Math.max(1, SIZES[size] / 2); for (const l of ['derricks', 'bridges']) for (const o of d[l].slice()) { const c = SET[l][1]; if (Math.hypot(o.x + c - g.x, o.y + c - g.y) < R + (c ? 0.4 : 1)) { const L = all(l, o); remove(l, o); if (c) for (const q of L) cells(q, i => { apron[i] = 0; flat(i); }); } } }
    L.forEach(fill);
  }
  function flat(i) { const th = G.THEMES[d.theme], c = [th.gA, th.wD, th.rock, d.theme === 'snow' ? 0x56746c : 0x2c5030, 0xf0be3c, 0x46d7c8, th.dirt][d.k[i]]; pc.fillStyle = '#' + c.toString(16).padStart(6, '0'); pc.fillRect(i % N * PX, (i / N | 0) * PX, PX, PX); }
  function sweep(g) { const p = stroke.at, l = Math.hypot(g.x - p.x, g.y - p.y), n = Math.max(1, Math.ceil(l / Math.max(0.5, SIZES[size] / 4))); for (let i = 1; i <= n; i++) dab({ x: p.x + (g.x - p.x) * i / n, y: p.y + (g.y - p.y) * i / n }); stroke.at = g; }

  // ---------- things you place. plan() says what a click here would do, so the outline and the click always agree. ----------
  function plan(g) {
    if (tool === 'base') {
      const at = { x: Math.min(N - C.EDGE, Math.max(C.EDGE, Math.round(g.x))), y: Math.min(N - C.EDGE, Math.max(C.EDGE, Math.round(g.y))) }, far = d.starts.map(s => Math.hypot(s.x - g.x, s.y - g.y)), i = far.indexOf(Math.min(...far)), n = d.starts.length, to = d.starts.slice();
      if (n === 4) { at.x = Math.min(N - 1 - C.EDGE, at.x); at.y = Math.min(N - 1 - C.EDGE, at.y); } C.copies(d, 'base', at).forEach((s, q) => { to[(i + q) % n] = s; });
      return { base: i, at, to, why: C.close(to) ? 'The bases would be too close together' : '' };
    }
    if (tool === 'bridge') {
      const f = d.bridges.map(b => [b, C.fit(d.k, b)]).find(([, q]) => q && Math.abs(G.map.along(q, g.x - q.x, g.y - q.y)) < q.len / 2 && Math.abs(G.map.across(q, g.x - q.x, g.y - q.y)) < q.w / 2); if (f) return { drop: f[0], span: f[1] };
      let best = null; const cx = Math.floor(g.x) + 0.5, cy = Math.floor(g.y) + 0.5, spots = [];
      if (C.folds(d) === 2 && Math.hypot(g.x - N / 2, g.y - N / 2) < 4) spots.push([N / 2, N / 2, 0]); else for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) spots.push([cx + x, cy + y, Math.hypot(x, y)]);
      for (const [x, y, far] of spots) { if (best && far >= best.cost) continue; for (let dir = 0; dir < 4; dir++) { const b = { x, y, dir }, s = C.fit(d.k, b); if (!s) continue; const cost = far * 3 + s.len; if ((!best || cost < best.cost) && dry(s)) best = { b, span: s, cost }; } }
      if (!best) return { why: `A bridge needs water up to ${C.MAX.span} squares wide, with land on both sides` };
      const mine = new Set(); G.map.deckCells(best.span, i => mine.add(i)); let clash = false; const seen = i => { if (mine.has(i)) clash = true; }; for (const s of C.spans(d)) G.map.deckCells(s, seen); if (!C.mid(best.b.x, best.b.y)) for (const s of C.copies(d, 'bridge', best.span).slice(1)) G.map.deckCells(s, seen); best.why = clash ? 'That would run into another bridge' : ''; return best;
    }
    const l = tool === 'oil' ? 'derricks' : 'houses', old = under(l, g); if (old) return { drop: old, l, box: old }; if (l === 'houses' && !next) roll(); const o = boxAt(g, l === 'houses' ? next : {}), rest = all(l, o).slice(1); let why = '';
    if (d.houses.concat(d.derricks).some(q => hit(q, o)) || rest.some(t => hit(o, t))) why = 'Something already stands there'; cells(o, i => { if (apron[i]) why = 'That is too close to a base or a derrick'; if (d.k[i] === K.WATER) why = 'That is under water'; }); if (d[l].length >= C.MAX[l]) why = 'This map has as many of those as it can hold'; return { l, box: o, why };
  }
  const beyond = (s, f) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = x + 0.5 - s.x, dy = y + 0.5 - s.y, a = Math.abs(G.map.along(s, dx, dy)) - s.len / 2; if (a > -1.2 && a < 2.2 && Math.abs(G.map.across(s, dx, dy)) < 2.7) f(y * N + x); } }; // the ground at each end
  function dry(s) { let ok = true; beyond(s, i => { if (d.k[i] === K.WATER) ok = false; }); return ok; }
  function click(g) {
    const p = plan(g); if (p.why) { say(p.why, 1); G.audio.play('deny', 0.5); return; } const before = snap(); say('');
    if (p.drop) remove(p.l || 'bridges', p.drop);
    else if (tool === 'base') {
      d.starts = p.to;
      for (const s of d.starts) { const r = C.APRON + 1.5, near = (x, y, w = 2) => Math.hypot(x - s.x - 0.5, y - s.y - 0.5) < r + w / 2; C.disc(s, C.APRON, i => { if (d.k[i] !== K.ROAD) d.k[i] = K.GROUND; }); d.derricks = d.derricks.filter(o => !near(o.x + 1, o.y + 1)); d.houses = d.houses.filter(o => { const z = dim(o); return !near(o.x + z.w / 2, o.y + z.h / 2, Math.max(z.w, z.h)); }); }
    } else if (tool === 'bridge') { add('bridges', p.b); for (const s of C.mid(p.b.x, p.b.y) ? [p.span] : C.copies(d, 'bridge', p.span)) beyond(s, i => { if (d.k[i] === K.TREE || d.k[i] === K.CLIFF) d.k[i] = K.GROUND; }); }
    else {
      const o = p.box; if (p.l === 'houses') roll(kind < 0 ? undefined : o.rot); cells(o, i => set(i, K.GROUND));
      if (p.l === 'derricks') for (let y = -1; y < 3; y++) for (let x = -1; x < 3; x++) { const X = o.x + x, Y = o.y + y, i = Y * N + X; if (X >= 0 && Y >= 0 && X < N && Y < N && (d.k[i] === K.TREE || d.k[i] === K.CLIFF)) set(i, K.GROUND); } add(p.l, o); // leave room for an engineer
    }
    G.audio.play('place', 0.4); commit(before);
  }

  // ---------- drawing ----------
  const box = () => { const s = $('ed-side'), low = s.offsetTop > 0; return low ? [innerWidth, s.offsetTop] : [innerWidth - s.offsetWidth, innerHeight]; };
  const scale = () => G.preview.scale(cv.clientWidth, cv.clientHeight, v.z * 0.96), at = (px, py) => { const q = G.preview.move(px - cv.clientWidth / 2, py - cv.clientHeight / 2, scale()); return { x: v.x + q[0], y: v.y + q[1] }; }, on = g => g.x >= 0 && g.y >= 0 && g.x < N && g.y < N;
  function resize() { if ($('editor').hidden) return; const [w, h] = box(), k = Math.min(2, devicePixelRatio || 1); cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * k); cv.height = Math.round(h * k); draw(); }
  let asked = false; function draw() { if (asked) return; asked = true; requestAnimationFrame(() => { asked = false; if (d && pic && !$('editor').hidden) scene(); }); }
  function scene() {
    v.z = Math.min(9, Math.max(1, v.z)); const room = N / 2 * Math.min(1, (v.z - 1) / 1.2); for (const a of ['x', 'y']) v[a] = Math.min(N / 2 + room, Math.max(N / 2 - room, v[a]));
    const q = cv.getContext('2d'), k = cv.width / cv.clientWidth, s = scale() * k, S = s * G.preview.SQUASH, cols = hk.colors();
    G.preview.draw(cv, pic, Object.assign({}, m, { starts: d.starts, derricks: d.derricks }), { z: v.z * 0.96, x: v.x, y: v.y }, { cols, unit: k * 1.1, labels: true, names: d.starts.map((s, i) => 'Base ' + (i + 1)) });
    q.setTransform(s, S, -s, S, cv.width / 2 - (v.x - v.y) * s, cv.height / 2 - (v.x + v.y) * S); const line = w => { q.lineWidth = w * k / s; };
    if (v.z > 3.2) { q.strokeStyle = '#0000001f'; line(1); q.beginPath(); for (let i = 0; i <= N; i++) { q.moveTo(i, 0); q.lineTo(i, N); q.moveTo(0, i); q.lineTo(N, i); } q.stroke(); }
    q.strokeStyle = '#ffffff70'; line(1.5); for (const o of d.starts) { q.setLineDash([0.8, 0.6]); q.beginPath(); q.arc(o.x + 0.5, o.y + 0.5, C.APRON + 0.6, 0, 7); q.stroke(); } q.setLineDash([]);
    q.strokeStyle = '#ff5a40'; line(3); for (const [x, y] of lost) { q.beginPath(); q.arc(x, y, 2.4, 0, 7); q.stroke(); }
    if (!hover || !on(hover) || pan || pinch) return; const n = C.folds(d), both = f => { let t = o => o; for (let i = 0; i < n; i++) { f(t, i * 2 * Math.PI / n); q.globalAlpha = 0.45; const u = t; t = n === 4 ? o => G.map.quarter.point(u(o)) : o => ({ x: N - o.x, y: N - o.y }); } q.globalAlpha = 1; };
    if (paint()) { const L = dabs(hover); both(t => { q.fillStyle = '#ffffff40'; q.strokeStyle = '#fff'; line(1.5); q.beginPath(); for (const i of L) { const c = t({ x: i % N + 0.5, y: (i / N | 0) + 0.5 }); q.rect(c.x - 0.5, c.y - 0.5, 1, 1); } q.fill(); const has = new Set(L); q.beginPath(); for (const i of L) for (const [e, a, b, c, f] of [[1, 1, 0, 1, 1], [-1, 0, 0, 0, 1], [N, 0, 1, 1, 1], [-N, 0, 0, 1, 0]]) if (!has.has(i + e)) { const x = i % N, y = i / N | 0, A = t({ x: x + a, y: y + b }), B = t({ x: x + c, y: y + f }); q.moveTo(A.x, A.y); q.lineTo(B.x, B.y); } q.stroke(); }); return; }
    const p = plan(hover), c = p.why ? '#ff5a40' : p.drop ? '#f2bd45' : '#a8ee6a'; q.strokeStyle = c; q.fillStyle = c + '55'; line(2.5);
    if (tool === 'base') { p.to.forEach((s, i) => { if (i !== p.base && !d.mirror) return; q.globalAlpha = i === p.base ? 1 : 0.45; q.beginPath(); q.arc(s.x + 0.5, s.y + 0.5, C.APRON + 0.6, 0, 7); q.fill(); q.stroke(); }); q.globalAlpha = 1; }
    else if (p.span) both((t, a) => { const o = t(p.span); q.save(); q.translate(o.x, o.y); q.rotate(G.map.angle(p.span) + a); q.fillRect(-p.span.len / 2, -2.4, p.span.len, 4.8); q.strokeRect(-p.span.len / 2, -2.4, p.span.len, 4.8); q.restore(); });
    else if (p.box) both((t, a) => {
      const z = dim(p.box), o = t({ x: p.box.x + z.w / 2, y: p.box.y + z.h / 2 }), [w, h] = Math.abs(Math.sin(a)) > 0.5 ? [z.h, z.w] : [z.w, z.h]; q.fillRect(o.x - w / 2, o.y - h / 2, w, h); q.strokeRect(o.x - w / 2, o.y - h / 2, w, h);
      if (p.box.k !== undefined) { const f = p.box.rot * Math.PI / 2 + a, X = -Math.sin(f), Y = Math.cos(f), R = (Math.abs(X) > 0.5 ? w : h) / 2; q.beginPath(); q.moveTo(o.x + X * R * 0.35, o.y + Y * R * 0.35); q.lineTo(o.x + X * (R + 0.6), o.y + Y * (R + 0.6)); q.stroke(); } // which way the door is
    });
  }

  // ---------- pointer and keys ----------
  function zoom(f, px, py) { const a = at(px, py); v.z = Math.min(9, Math.max(1, v.z * f)); const b = at(px, py); v.x += a.x - b.x; v.y += a.y - b.y; draw(); }
  function drag(dx, dy) { const q = G.preview.move(dx, dy, scale()); v.x -= q[0]; v.y -= q[1]; draw(); }
  function start(g) { if (!paint()) return; stroke = { before: snap(), at: g, kept: false }; say(''); dab(g); }
  function finish() { if (!stroke) return; const s = stroke; stroke = null; if (s.before.k.some((c, i) => c !== d.k[i]) || s.before.r !== JSON.stringify(Object.assign({}, d, { k: 0 }))) commit(s.before, true); if (s.kept) say('The ground round a base or a derrick stays clear'); draw(); }
  function abandon() { if (!stroke) return; restore(stroke.before); stroke = null; settle(); }
  cv.addEventListener('pointerdown', e => {
    G.audio.init(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } const g = at(e.clientX, e.clientY); hover = g;
    if (e.pointerType === 'touch') { hands.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (hands.size > 1) { abandon(); pan = null; pinch = 1; const [a, b] = [...hands.values()]; hands.gap = Math.hypot(a.x - b.x, a.y - b.y); return; } }
    if (e.button || spaced) { pan = { x: e.clientX, y: e.clientY }; e.preventDefault(); draw(); return; } if (paint()) start(g); draw(); // a stroke may begin off the map and run onto it
  });
  cv.addEventListener('pointermove', e => {
    const h = hands.get(e.pointerId);
    if (h && hands.size === 2) { const dx = (e.clientX - h.x) / 2, dy = (e.clientY - h.y) / 2; h.x = e.clientX; h.y = e.clientY; const [a, b] = [...hands.values()], gap = Math.hypot(a.x - b.x, a.y - b.y); drag(dx, dy); if (hands.gap) zoom(gap / hands.gap, (a.x + b.x) / 2, (a.y + b.y) / 2); hands.gap = gap; return; }
    if (h) { h.x = e.clientX; h.y = e.clientY; } if (pan) { drag(e.clientX - pan.x, e.clientY - pan.y); pan = { x: e.clientX, y: e.clientY }; return; } if (pinch) return;
    for (const q of (e.getCoalescedEvents && stroke ? e.getCoalescedEvents() : []).concat(e)) { hover = at(q.clientX, q.clientY); if (stroke) sweep(hover); } draw();
  });
  cv.addEventListener('pointerup', e => { const was = pinch; hands.delete(e.pointerId); if (!hands.size) pinch = 0; if (pan) { pan = null; draw(); return; } if (was) return; if (stroke) finish(); else if (!paint() && !e.button) { const g = at(e.clientX, e.clientY); if (on(g)) click(g); } if (e.pointerType === 'touch') hover = null; draw(); });
  cv.addEventListener('pointercancel', e => { hands.delete(e.pointerId); if (!hands.size) pinch = 0; pan = null; abandon(); }); cv.addEventListener('pointerleave', () => { if (!stroke) { hover = null; draw(); } });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-Math.sign(e.deltaY) * Math.min(0.25, Math.abs(e.deltaY) * 0.002 + 0.03)), e.clientX, e.clientY); }, { passive: false });
  const active = () => !$('editor').hidden && !document.body.classList.contains('look') && !document.querySelector('dialog[open]');
  addEventListener('keydown', e => {
    if (!active() || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) step(redo, undo); else step(undo, redo); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'r' && tool === 'house') { if (!next) roll(); next.rot = (next.rot + 1) % 4; draw(); return; }
    if (k === '[' || k === ']') { size = Math.min(4, Math.max(0, size + (k === ']' ? 1 : -1))); panel(); draw(); } else if (k === ' ' && e.target.tagName !== 'BUTTON') { spaced = true; e.preventDefault(); } else if (/^arrow/.test(k)) { e.preventDefault(); drag(k === 'arrowleft' ? 60 : k === 'arrowright' ? -60 : 0, k === 'arrowup' ? 60 : k === 'arrowdown' ? -60 : 0); }
  });
  addEventListener('keyup', e => { if (e.key === ' ') spaced = false; }); addEventListener('blur', () => { spaced = false; }); addEventListener('resize', resize);

  // ---------- panel ----------
  function panel() {
    document.querySelectorAll('#ed-tools button').forEach(b => { b.classList.toggle('on', b.dataset.k === tool); b.setAttribute('aria-pressed', b.dataset.k === tool); }); $('ed-size').classList.toggle('off', !paint());
    $('ed-size').querySelectorAll('button').forEach((b, i) => { b.classList.toggle('on', i === size); b.setAttribute('aria-pressed', i === size); });
  }
  function swatches() { const th = G.THEMES[d.theme], hex = c => '#' + c.toString(16).padStart(6, '0'), c = { ground: hex(th.gB), road: hex(th.dirt), tree: d.theme === 'snow' ? '#56746c' : '#2c5030', cliff: hex(th.rock), water: hex(th.wS), ore: '#f0be3c', gem: '#46d7c8' }; document.querySelectorAll('#ed-tools i').forEach(i => { i.style.background = c[i.parentNode.dataset.k]; }); }
  $('ed-tools').innerHTML = PAINT.map(t => `<button id="t-${t[0]}" data-k="${t[0]}" title="${t[3]}"><i></i>${t[1]}</button>`).join('') + PLACE.map(t => `<button id="t-${t[0]}" data-k="${t[0]}" title="${t[3]}"><svg viewBox="0 0 24 24"><path d="${t[2]}"/></svg>${t[1]}</button>`).join('');
  $('ed-tools').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.k === 'house') { if (tool === 'house') { kind = kind === homes.length - 1 ? -1 : kind + 1; roll(kind < 0 ? undefined : next ? next.rot : 0); if (kind >= 0) { say(`${homes[kind].name}. The line shows the door: R turns it. Press House again for the next kind`); draw(); return; } } else { kind = -1; next = null; } } tool = b.dataset.k; say(PAINT.concat(PLACE).find(t => t[0] === tool)[3]); panel(); draw(); };
  $('ed-size').lastElementChild.innerHTML = SIZES.map((s, i) => `<button id="s-${i}" aria-label="Brush ${Math.round(s)} wide"><i style="width:${[4, 7, 11, 16, 22][i]}px;height:${[4, 7, 11, 16, 22][i]}px"></i></button>`).join(''); $('ed-size').querySelectorAll('button').forEach((b, i) => { b.onclick = () => { size = i; panel(); }; });
  $('ed-land').innerHTML = LANDS.map(l => `<button id="l-${l[0]}" data-k="${l[0]}">${l[1]}</button>`).join(''); $('ed-land').onclick = e => { const k = e.target.dataset.k; if (!k || k === d.theme) return; const b = snap(); d.theme = k; commit(b); };
  $('ed-mirror').onclick = () => { const b = snap(); if (d.mirror) { d.mirror = false; commit(b); say('Each base can now have different ground'); } else { C.symmetric(d); commit(b); say(`Copied the ground round base 1 to the other ${d.starts.length > 2 ? 'bases' : 'side'}. Undo brings it back`); } };
  $('ed-undo').onclick = () => step(undo, redo); $('ed-redo').onclick = () => step(redo, undo); $('ed-fit').onclick = () => { v.z = 1; draw(); };
  $('ed-name').oninput = e => { d.name = e.target.value.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Unnamed map'; untouched = false; clearTimeout(keep); keep = setTimeout(store, 300); }; $('ed-name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  $('ed-done').onclick = () => { flush(); clearTimeout(late); const k = untouched ? null : id; if (untouched) LIB.drop(id); hide(); d = pic = pc = m = null; id = null; hk.changed(k); hk.leave(); };
  $('ed-test').onclick = () => { untouched = false; flush(); hide(); hk.start(id); };
  $('ed-look').onclick = () => { flush(); if (stops && !m) return; try { C.load(C.pack(d)); } catch (e) { say(e.message, 1); return; } hide(); $('ed-back').hidden = false; hk.look(C.pack(d)); };
  $('ed-return').onclick = () => back(); function back() { $('ed-back').hidden = true; hk.edit(); show(); }
  function flush() { clearTimeout(keep); if (stroke) finish(); store(); }
  function hide() { $('editor').hidden = true; hover = null; } function show() { $('editor').hidden = false; resize(); }
  function open(k, doc) { id = k; d = C.unpack(doc || LIB.get(k)); undo = []; redo = []; v.z = 1; untouched = false; tool = 'ground'; $('ed-name').value = d.name; $('mymaps').close(); hk.edit(); show(); panel(); settle(); say('Drag to paint. Right-drag to move the map, scroll to zoom'); }
  function resume(k) { if (d && id === k) { hk.edit(); show(); } else if (LIB.get(k)) open(k); else hk.leave(); }

  // ---------- your maps ----------
  function home() { $('mm-err').textContent = ''; list(); if (!$('mymaps').open) $('mymaps').showModal(); }
  function list() {
    const el = $('mm-list'), L = LIB.all(); el.textContent = ''; if (!L.length) { const p = document.createElement('p'); p.textContent = 'Nothing here yet. Maps you make ' + (G.shelf && G.shelf.on ? 'show up on all your devices.' : 'are kept in this browser.'); el.append(p); }
    for (const e of L) {
      const a = document.createElement('article'), c = document.createElement('canvas'), b = document.createElement('b'), r = document.createElement('div'), btn = (t, f) => { const q = document.createElement('button'); q.textContent = t; q.onclick = () => f(q); r.append(q); };
      const mm = C.build(C.unpack(e.doc), []); c.width = 372; c.height = Math.round(372 * G.preview.SQUASH); G.preview.draw(c, G.preview.paint(mm, 3, 1), mm, { z: 1, x: N / 2, y: N / 2 }, { cols: hk.colors(), unit: 2 }); b.textContent = b.title = e.doc.name; a.append(c, b, r); el.append(a);
      btn('Edit', () => open(e.id)); btn('Copy', () => { LIB.add(Object.assign({}, e.doc, { name: (e.doc.name.slice(0, 35) + ' copy') })); hk.changed(); list(); }); btn('Delete', q => { if (!q.className) { q.className = 'sure'; q.textContent = 'Delete?'; setTimeout(() => { q.className = ''; q.textContent = 'Delete'; }, 3000); return; } LIB.drop(e.id); hk.changed(); list(); });
    }
  }
  function fresh(d, empty) { d.name = 'My map ' + (LIB.all().length + 1); const doc = C.pack(d), k = LIB.add(doc); if (!k) { $('mm-err').textContent = 'This browser would not save a new map. Its storage may be full or switched off.'; return; } open(k, doc); untouched = !!empty; }
  $('btn-maps').onclick = home; $('mm-close').onclick = () => $('mymaps').close();
  $('mm-land').innerHTML = LANDS.map(l => `<button id="n-${l[0]}" data-k="${l[0]}">${l[1]}</button>`).join(''); const lands = () => $('mm-land').querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.k === land); b.setAttribute('aria-pressed', b.dataset.k === land); }); $('mm-land').onclick = e => { if (e.target.dataset.k) { land = e.target.dataset.k; lands(); } }; lands();
  const many = () => $('mm-bases').querySelectorAll('button').forEach(b => { b.classList.toggle('on', +b.dataset.k === bases); b.setAttribute('aria-pressed', +b.dataset.k === bases); }); $('mm-bases').onclick = e => { if (e.target.dataset.k) { bases = +e.target.dataset.k; many(); } }; many();
  $('mm-random').onclick = () => fresh(C.fromGen(RANDOM[land], 1 + Math.floor(Math.random() * 1e6), bases));
  $('mm-blank').onclick = () => { const e = C.blank(land, 1 + Math.floor(Math.random() * 1e6), bases); for (const [x, y] of [[39, 109], [19, 84]]) C.disc({ x, y }, 4, c => { for (const j of C.copies(e, 'cell', c)) e.k[j] = K.ORE; }); fresh(e, true); }; // just enough ore to be playable
  $('mm-open').onsubmit = e => { e.preventDefault(); take($('mm-code').value); };
  async function take(text) {
    try { const doc = await LIB.decode(text); G.custom.load(doc); const k = LIB.add(doc); if (!k) throw new Error('This browser would not save the map. Its storage may be full or switched off.'); $('mm-code').value = ''; $('mymaps').close(); hk.changed(k); hk.picked(); }
    catch (e) { home(); $('mm-err').textContent = e.message; }
  }

  // ---------- sharing ----------
  // A link works only where the page has a public address of its own. Inside another page or the Windows program, a code does the job.
  const linked = () => /^https?:$/.test(location.protocol) && window.top === window;
  $('ed-share').onclick = async () => { flush(); if (stops) { say('Fix what is marked in red first', 1); return; } const code = await LIB.encode(C.pack(d)), l = linked(); $('sh-text').value = l ? location.href.replace(/#.*$/, '') + '#map=' + code : code; $('sh-how').textContent = l ? 'Anyone who opens this link gets their own copy of the map. Changes you make later need a new link.' : 'Send this code. To open it, choose Map editor on the title screen and paste it.'; $('sh-copy').textContent = 'Copy'; $('share').showModal(); };
  $('sh-copy').onclick = async () => { const t = $('sh-text'); try { await navigator.clipboard.writeText(t.value); } catch (e) { t.select(); if (!document.execCommand('copy')) { $('sh-copy').textContent = 'Select the text and copy it'; return; } } $('sh-copy').textContent = 'Copied'; }; $('sh-close').onclick = () => $('share').close();
  function arrive() { const h = /^#map=(.+)/.exec(location.hash); if (!h) return; history.replaceState(null, '', location.pathname + location.search); take(h[1]); }
  addEventListener('hashchange', () => { if (document.body.className === 'menu' && $('editor').hidden) arrive(); });

  // ---------- looking round in 3D ----------
  const glass = $('view'), looking = () => document.body.classList.contains('look'), eyes = new Map(); let gap = 0;
  glass.addEventListener('pointerdown', e => { if (looking()) { eyes.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap = 0; try { glass.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } } });
  glass.addEventListener('pointermove', e => { const p = eyes.get(e.pointerId), w = hk && hk.view; if (!p || !looking()) return; const k = w.dist * 2 * Math.tan(w.cam.fov * Math.PI / 360) / w.h / eyes.size; w.pan((p.x - e.clientX) * k, (p.y - e.clientY) * k / Math.sin(w.pitch)); p.x = e.clientX; p.y = e.clientY; if (eyes.size === 2) { const [a, b] = [...eyes.values()], g = Math.hypot(a.x - b.x, a.y - b.y); if (gap) w.tdist = Math.min(70, Math.max(13, w.tdist * gap / g)); gap = g; } });
  for (const t of ['pointerup', 'pointercancel']) glass.addEventListener(t, e => { eyes.delete(e.pointerId); gap = 0; });
  glass.addEventListener('wheel', e => { if (looking()) hk.view.tdist = Math.min(70, Math.max(13, hk.view.tdist * Math.exp(Math.sign(e.deltaY) * Math.min(0.14, Math.abs(e.deltaY) * 0.0016 + 0.03)))); }, { passive: true });

  G.editor = { init(h) { hk = h; }, refresh() { if ($('mymaps').open) list(); }, home, open, resume, back, arrive, get d() { return d; }, get id() { return id; }, at, screen(x, y) { const s = scale(); return [cv.clientWidth / 2 + (x - v.x - (y - v.y)) * s, cv.clientHeight / 2 + (x - v.x + y - v.y) * s * G.preview.SQUASH]; } };
})(globalThis.G = globalThis.G || {});
