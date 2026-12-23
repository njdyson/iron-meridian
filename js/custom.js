// Hand-made maps. A map is stored as a small JSON "doc" and turned into the same kind of object the generator makes.
// The simulation reads this, so the rules of map.js apply: no DOM, no Math.random, no clock. Docs come from links and
// from other players, so everything in them is checked before use.
(function (G) {
  const { N, T, valueNoise, smooth, quarter, homeSize } = G.map, { HOMES } = G.data, BOX = { w: 2, h: 2 }, NN = N * N, R2 = Math.SQRT1_2;
  const K = { GROUND: 0, WATER: 1, CLIFF: 2, TREE: 3, ORE: 4, GEM: 5, ROAD: 6 }, CH = '.wctogr'; // what a cell can be painted with
  const THEMES = ['temperate', 'desert', 'snow'];
  const MAX = { ore: 2600, derricks: 40, houses: 300, bridges: 40, span: 18 }, APRON = 6, EDGE = 9, APART = 40; // APRON: clear cells round a base
  const sq = v => v * v, bad = t => { throw new Error(t); };

  // ---------- the editable form: k = one kind per cell, plus full lists of things standing on the ground ----------
  // A map has two or four bases. With mirror on, every base gets the same ground: the map is turned half round for two, a quarter at a time for four.
  const half = { cell: i => NN - 1 - i, base: o => ({ x: N - o.x, y: N - o.y }), box: o => Object.assign({}, o, { x: N - 2 - o.x, y: N - 2 - o.y }), bridge: o => Object.assign({}, o, { x: N - o.x, y: N - o.y }) };
  half.house = G.map.halfHome;
  const quart = { cell: quarter.cell, base: quarter.base, box: o => Object.assign({}, o, quarter.box(o)), bridge: o => Object.assign({}, o, quarter.point(o), { dir: o.dir ^ 1 }) };
  quart.house = G.map.quartHome;
  const mid = (x, y) => x === N / 2 && y === N / 2, folds = d => d.mirror ? d.starts.length : 1;
  // Where a thing of some kind shows up on the map, itself first. In the very middle it is its own copy.
  const OFF = { base: 0, box: 1, bridge: 0 }, core = (kind, o) => { if (kind === 'house') { const s = homeSize(o); return [o.x + s.w / 2, o.y + s.h / 2]; } return [o.x + OFF[kind], o.y + OFF[kind]]; }; // the middle of a thing
  function copies(d, kind, o) { const n = folds(d), l = [o]; if (n < 2 || (kind !== 'cell' && mid(...core(kind, o)))) return l; const f = (n === 4 ? quart : half)[kind]; while (l.length < n) l.push(f(l[l.length - 1])); return l; }
  // The part of a mirrored map that is stored, and the rest follows from: the top half, or the top left quarter
  const first = (n, x, y) => n === 4 ? x < N / 2 && y <= N / 2 : y < N / 2 || (y === N / 2 && x <= N / 2);
  const mine = (d, f) => f ? { derricks: d.derricks.filter(o => f(o.x + 1, o.y + 1)), houses: d.houses.filter(o => f(...core('house', o))), bridges: d.bridges.filter(o => f(o.x, o.y)) } : d;
  const own = d => { const n = folds(d); return mine(d, n > 1 && ((x, y) => first(n, x, y) || mid(x, y))); };
  // four bases can't share a bridge in the very middle, as it would have to point two ways
  const allowed = (d, b) => !(folds(d) === 4 && mid(b.x, b.y));

  function blank(theme, seed, bases = 2) { return { name: 'New map', theme, seed: seed | 0, mirror: true, k: new Uint8Array(NN), starts: bases === 4 ? G.map.turned({ x: 25, y: 102 }, quarter.base) : [{ x: 25, y: 102 }, { x: N - 25, y: N - 102 }], derricks: [], houses: [], bridges: [] }; }
  function fromGen(id, seed, bases = 2) { // a generated map, opened up for editing
    const m = G.map.gen(id, seed, bases), d = blank(m.theme, seed, bases); d.name = m.name; d.starts = m.starts.map(s => ({ x: s.x, y: s.y }));
    for (let i = 0; i < NN; i++) { const x = i % N + 0.5, y = (i / N | 0) + 0.5, t = m.type[i]; d.k[i] = m.waterD(x, y) < 0.25 ? K.WATER : m.ore[i] ? (m.gem[i] ? K.GEM : K.ORE) : t === T.CLIFF ? K.CLIFF : t === T.TREE ? K.TREE : m.roadD(x, y) < 0.9 ? K.ROAD : K.GROUND; }
    d.derricks = m.derricks.map(o => ({ x: o.x, y: o.y })); d.houses = m.decor.map(o => ({ x: o.x - o.w / 2, y: o.y - o.h / 2, k: o.k, rot: o.rot }));
    d.bridges = m.bridges.map(b => mid(Math.round(b.x), Math.round(b.y)) ? { x: N / 2, y: N / 2, dir: 0 } : { x: Math.floor(b.x) + 0.5, y: Math.floor(b.y) + 0.5, dir: b.dir || 0 });
    symmetric(d); return d;
  }
  // Copy the ground round base 1 over the rest: half of the map, or a quarter.
  function symmetric(d) {
    d.mirror = true; const n = folds(d), s = d.starts[0], turn = (x, y) => n === 4 ? [N - y, x] : [N - x, N - y]; // the part base 1 is in, turned until it is the stored one
    let spin = 0; for (let x = s.x + 0.5, y = s.y + 0.5; !first(n, x, y) && spin < n; spin++) [x, y] = turn(x, y);
    const keep = (x, y) => { for (let q = 0; q < spin; q++) [x, y] = turn(x, y); return first(n, x, y); };
    const k = d.k.slice(); for (let i = 0; i < NN; i++) if (keep(i % N + 0.5, (i / N | 0) + 0.5)) for (const j of copies(d, 'cell', i)) d.k[j] = k[i];
    const all = (l, kind) => l.flatMap(o => mid(...core(kind, o)) ? (kind === 'bridge' && allowed(d, o) ? [o] : []) : keep(...core(kind, o)) ? copies(d, kind, o) : []);
    d.starts = copies(d, 'base', s); d.derricks = all(d.derricks, 'box'); d.houses = all(d.houses, 'house'); d.bridges = all(d.bridges, 'bridge');
  }

  // ---------- doc in, doc out ----------
  // bases is only written when there are four, so maps with two look as they always did
  const stored = n => { const l = []; for (let i = 0; i < (n > 1 ? NN / 2 : NN); i++) if (n < 4 || i % N < N / 2) l.push(i); return l; };
  function pack(d) {
    const at = stored(folds(d)), n = at.length, l = own(d); let c = '';
    for (let i = 0; i < n;) { let j = i; while (j < n && d.k[at[j]] === d.k[at[i]]) j++; c += (j - i > 1 ? j - i : '') + CH[d.k[at[i]]]; i = j; }
    return Object.assign({ v: 1, n: N }, d.starts.length === 4 ? { bases: 4 } : {}, { name: d.name, theme: d.theme, seed: d.seed, mirror: d.mirror ? 1 : 0, cells: c, starts: d.starts.slice(0, d.mirror ? 1 : 4).map(s => [s.x, s.y]), derricks: l.derricks.map(o => [o.x, o.y]), houses: l.houses.map(o => [o.x, o.y, o.k, o.rot]), bridges: l.bridges.map(o => [o.x * 2, o.y * 2, o.dir]) });
  }
  function unpack(o) {
    if (!o || typeof o !== 'object' || o.v !== 1) bad('This is not an Iron Meridian map'); if (o.n !== N) bad('This map was made for another size of battlefield');
    if (!THEMES.includes(o.theme)) bad('Unknown landscape'); if (typeof o.cells !== 'string' || o.cells.length > NN * 2) bad('The ground is damaged');
    if (o.bases !== undefined && o.bases !== 2 && o.bases !== 4) bad('A map needs two or four bases');
    const B = o.bases || 2, d = blank(o.theme, Number.isInteger(o.seed) ? o.seed : 1, B); d.mirror = !!o.mirror; d.name = (typeof o.name === 'string' ? o.name : '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Unnamed map';
    const at = stored(folds(d)), n = at.length, re = /(\d{0,5})([.wctogr])/y; let i = 0;
    while (re.lastIndex < o.cells.length) { const m = re.exec(o.cells); if (!m) bad('The ground is damaged'); const c = m[1] ? +m[1] : 1; if (i + c > n) bad('The ground is damaged'); const v = CH.indexOf(m[2]); for (let e = i + c; i < e; i++) d.k[at[i]] = v; }
    if (i !== n) bad('The ground is incomplete'); if (d.mirror) for (const i of at) for (const j of copies(d, 'cell', i)) d.k[j] = d.k[i];
    const list = (l, w, max, lo, hi) => { if (!Array.isArray(l) || l.length > max) bad('Too many things on this map'); for (const q of l) if (!Array.isArray(q) || q.length !== w || !q.every(Number.isInteger) || q[0] < lo || q[1] < lo || q[0] > hi || q[1] > hi) bad('Something stands off the map'); return l; };
    const s = list(o.starts, 2, B, EDGE, N - (B === 4 ? EDGE + 1 : EDGE)).map(q => ({ x: q[0], y: q[1] })); if (s.length !== (d.mirror ? 1 : B)) bad('A base is missing'); d.starts = d.mirror ? copies(d, 'base', s[0]) : s;
    const pair = (l, kind) => l.flatMap(q => copies(d, kind, q));
    d.derricks = pair(list(o.derricks, 2, MAX.derricks, 1, N - 3).map(q => ({ x: q[0], y: q[1] })), 'box');
    const homes = list(o.houses, 4, MAX.houses, 1, N - 2).map(q => ({ x: q[0], y: q[1], k: Math.abs(q[2] % HOMES.length), rot: q[3] & 3 })); for (const h of homes) { const s = homeSize(h); if (h.x + s.w > N - 1 || h.y + s.h > N - 1) bad('Something stands off the map'); } d.houses = pair(homes, 'house');
    d.bridges = pair(list(o.bridges, 3, MAX.bridges, 4, 2 * N - 4).map(q => ({ x: q[0] / 2, y: q[1] / 2, dir: q[2] & 3 })).filter(b => allowed(d, b)), 'bridge'); return d;
  }

  // ---------- bridges: only where they stand and which way they point is stored. The length follows the water. ----------
  const VEC = [[R2, -R2], [R2, R2], [1, 0], [0, 1]]; // directions, as in G.map.along
  function fit(k, b) {
    const [ux, uy] = VEC[b.dir], wet = (x, y) => x >= 0 && y >= 0 && x < N && y < N && k[(y | 0) * N + (x | 0)] === K.WATER; let p = 0, q = 0;
    for (const c of [-2.4, -1.2, 0, 1.2, 2.4]) {
      const x = b.x - uy * c, y = b.y + ux * c; if (!wet(x, y)) return null;
      let f = 0, r = 0; while (wet(x + ux * f, y + uy * f)) if ((f += 0.5) > MAX.span) return null; while (wet(x - ux * r, y - uy * r)) if ((r += 0.5) > MAX.span) return null; p = Math.max(p, f); q = Math.max(q, r);
    }
    if (mid(b.x, b.y)) p = q = Math.max(p, q); if (p + q > MAX.span) return null; const s = (p - q) / 2, o = { x: b.x + ux * s, y: b.y + uy * s, len: p + q + 2.9, w: 4.8, dir: b.dir };
    for (const e of [-1, 1]) { const x = o.x + ux * e * (o.len / 2 + 0.6), y = o.y + uy * e * (o.len / 2 + 0.6); if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) return null; } return o;
  }
  function spans(d) { // every bridge that still has water to cross
    const o = []; for (const b of own(d).bridges) { const f = fit(d.k, b); if (f) o.push(...(mid(b.x, b.y) ? [f] : copies(d, 'bridge', f))); } return o;
  }

  // ---------- distances, for smooth banks and slopes on a map made of squares ----------
  function far(on) { // squared distance from each cell to the nearest one where on(i) is true
    const g = new Float64Array(NN), f = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1); for (let i = 0; i < NN; i++) g[i] = on(i) ? 0 : 1e6;
    const line = (o, st) => {
      for (let i = 0; i < N; i++) f[i] = g[o + i * st]; let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9;
      for (let q = 1; q < N; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e9; }
      k = 0; for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; g[o + q * st] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
    };
    for (let x = 0; x < N; x++) line(x, N); for (let y = 0; y < N; y++) line(y * N, 1); return g;
  }
  function signed(on, min) { // above 0 inside, below 0 outside, with the corners rounded off
    const a = far(on), b = far(i => !on(i)); let s = new Float32Array(NN), t = new Float32Array(NN); for (let i = 0; i < NN; i++) s[i] = Math.max(-20, Math.min(20, on(i) ? Math.sqrt(b[i]) - 0.5 : 0.5 - Math.sqrt(a[i])));
    for (let r = 0; r < 2; r++) for (const st of [1, N]) { for (let i = 0; i < NN; i++) { const p = st === 1 ? i % N : i / N | 0; t[i] = (s[p ? i - st : i] + 2 * s[i] + s[p < N - 1 ? i + st : i]) / 4; } [s, t] = [t, s]; }
    for (let i = 0; i < NN; i++) s[i] = on(i) ? Math.max(min, s[i]) : Math.min(-min, s[i]); return s; // what you painted always shows, however thin
  }
  const sample = s => (x, y) => { x = Math.min(N - 1.001, Math.max(0, x - 0.5)); y = Math.min(N - 1.001, Math.max(0, y - 0.5)); const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * N + i; return (s[k] * (1 - u) + s[k + 1] * u) * (1 - v) + (s[k + N] * (1 - u) + s[k + N + 1] * u) * v; };

  const close = l => l.some((a, i) => l.some((b, j) => j > i && sq(a.x - b.x) + sq(a.y - b.y) < APART * APART));

  // ---------- the map the game plays on ----------
  const disc = (s, r, f) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= (r + 0.4) * (r + 0.4)) f((s.y + y) * N + s.x + x); };
  const load = doc => build(unpack(doc));
  // Given a list, problems are written to it and the map is built anyway, so the editor can show a map that is not finished.
  function build(d, list) {
    const bad = t => { if (!list) throw new Error(t); if (!list.includes(t)) list.push(t); };
    const k = d.k, type = new Uint8Array(NN), ore = new Uint16Array(NN), gem = new Uint8Array(NN), decor = [], bridges = spans(d); let n = 0;
    for (let i = 0; i < NN; i++) { type[i] = k[i] === K.WATER ? T.WATER : k[i] === K.CLIFF ? T.CLIFF : k[i] === K.TREE ? T.TREE : T.GROUND; if (k[i] === K.ORE || k[i] === K.GEM) n++; }
    if (n > MAX.ore) bad(`Too much ore: ${n} squares, and the most is ${MAX.ore}`); if (close(d.starts)) bad('Two bases are too close together');
    for (const s of d.starts) disc(s, APRON - 1, i => { if (type[i] !== T.GROUND || k[i] === K.ORE || k[i] === K.GEM) bad('Something is in the way of a base'); });
    const full = new Uint8Array(NN), put = (o, t, s = BOX) => { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const i = (o.y + y) * N + o.x + x; if (full[i]) bad('Two things stand on the same square'); full[i] = 1; type[i] = t; } }; for (const s of d.starts) disc(s, APRON - 1, i => { full[i] = 1; });
    for (const o of d.houses) { put(o, T.HOUSE, homeSize(o)); decor.push(G.map.standing(o)); } for (const o of d.derricks) put(o, T.GROUND);
    if (n) { const e = far(i => k[i] !== K.ORE && k[i] !== K.GEM); for (let i = 0; i < NN; i++) if ((k[i] === K.ORE || k[i] === K.GEM) && !full[i]) { ore[i] = Math.round(300 + 100 * Math.min(5, Math.sqrt(e[i]))); gem[i] = k[i] === K.GEM ? 1 : 0; } } // richest in the middle of a field
    for (const b of bridges) G.map.deckCells(b, (i, open) => { type[i] = open ? T.BRIDGE : T.WATER; ore[i] = 0; });
    let F = null; const fields = () => { // only the pictures need these, so they wait until something is drawn
      const w = sample(signed(i => k[i] === K.WATER, 0.45)), c = sample(signed(i => k[i] === K.CLIFF, 0.45)), any = k.includes(K.ROAD), r = any ? far(i => k[i] === K.ROAD).map(Math.sqrt) : null, n2 = valueNoise(d.seed + 7), n3 = valueNoise(d.seed + 13); return (F = { w, c, r: any ? sample(r) : () => 99, n2, n3 }); };
    const waterD = (x, y) => 0.25 - (F || fields()).w(x, y), roadD = (x, y) => (F || fields()).r(x, y);
    const height = (x, y) => { const f = F || fields(), s = smooth(1.5, -1.6, 0.25 - f.w(x, y)); let h = ((f.n2(x * 0.11, y * 0.11) + f.n2((N - x) * 0.11, (N - y) * 0.11)) / 2 - 0.5) * 0.65; h += smooth(-0.4, 0.95, f.c(x, y)) * (1.5 + f.n3(x * 0.3, y * 0.3) * 1.3); return h * (1 - s) - 1.15 * s; };
    return { N, type, ore, gem, decor, bridges, starts: d.starts.map(s => ({ x: s.x, y: s.y })), derricks: d.derricks.map(o => ({ x: o.x, y: o.y })), height, waterD, roadD, seed: d.seed, id: 'custom', theme: d.theme, name: d.name };
  }

  // ---------- can it be played? stop = must be fixed first, warn = playable but probably not meant ----------
  function check(d) {
    const stop = [], warn = [], lost = [], m = build(d, stop); if (stop.length) return { stop, warn, lost, m };
    const open = i => m.type[i] === T.GROUND || m.type[i] === T.BRIDGE, solid = new Uint8Array(NN); for (const o of m.derricks) for (let q = 0; q < 4; q++) solid[(o.y + (q >> 1)) * N + o.x + (q & 1)] = 1;
    const flood = s => { const seen = new Uint8Array(NN), st = [s.y * N + s.x]; seen[st[0]] = 1; while (st.length) { const i = st.pop(), x = i % N; for (const j of [i - N, i + N, x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1]) if (j >= 0 && j < NN && !seen[j] && open(j) && !solid[j]) { seen[j] = 1; st.push(j); } } return seen; };
    const S = m.starts, all = S.map(flood), who = S.map((s, i) => `Base ${i + 1}`), A = { has: i => all.some(f => f[i]) }; if (!S.every(s => all[0][s.y * N + s.x])) stop.push(S.length > 2 ? 'Some bases can\'t reach the others across the ground' : 'There is no way across the ground between the two bases');
    const near = (s, see, r, f) => { let n = 0; for (let y = Math.max(0, s.y - r); y <= Math.min(N - 1, s.y + r); y++) for (let x = Math.max(0, s.x - r); x <= Math.min(N - 1, s.x + r); x++) { const i = y * N + x; if (see[i] && sq(x - s.x) + sq(y - s.y) <= r * r && f(i)) n++; } return n; };
    const O = S.map((s, i) => near(s, all[i], 30, c => m.ore[c])), room = S.map((s, i) => near(s, all[i], 14, c => m.type[c] === T.GROUND && !m.ore[c])), say = (l, t, u) => { if (d.mirror ? l[0] : l.every(Boolean)) warn.push(t); else l.forEach((q, i) => { if (q) warn.push(u(who[i])); }); };
    if (O.some(n => !n)) { if (d.mirror || O.every(n => !n)) stop.push('The bases have no ore they can reach nearby'); else O.forEach((n, i) => { if (!n) stop.push(`${who[i]} has no ore it can reach nearby`); }); }
    else say(O.map(n => n < 45), 'There is not much ore near the bases', w => `${w} has little ore nearby`); say(room.map(n => n < 260), 'The bases have little room to build', w => `${w} has little room to build`);
    if (!d.mirror && O.every(Boolean) && Math.max(...O) > 1.35 * Math.min(...O)) warn.push(`${who[O.indexOf(Math.max(...O))]} has more ore nearby than ${S.length > 2 ? who[O.indexOf(Math.min(...O))].toLowerCase() : 'the other'}`);
    let far = 0; for (const o of m.derricks) { let ok = false; for (let y = -1; y < 3; y++) for (let x = -1; x < 3; x++) { const i = (o.y + y) * N + o.x + x; if (A.has(i)) ok = true; } if (!ok) { far++; lost.push([o.x + 1, o.y + 1]); } } if (far) warn.push(`${far} oil ${far > 1 ? 'derricks' : 'derrick'} out of reach`);
    let cut = 0; for (let i = 0; i < NN; i++) if (m.ore[i] && !A.has(i)) cut++; if (cut > 8) warn.push('Some ore is out of reach'); return { stop, warn, lost, m };
  }

  G.custom = { K, THEMES, APRON, EDGE, MAX, APART, blank, fromGen, symmetric, folds, copies, allowed, close, pack, unpack, load, build, fit, spans, check, disc, mid };
})(globalThis.G = globalThis.G || {});
