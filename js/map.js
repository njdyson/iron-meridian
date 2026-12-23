// Map generator. Every map looks the same from each base: turned half round for two players, a third for three, a quarter for four.
(function (G) {
  const N = 128; // cells along each side
  const T = { GROUND: 0, WATER: 1, CLIFF: 2, TREE: 3, BRIDGE: 4, HOUSE: 5 };

  // mesa, tree and lakes: how high the noise must be before there is one, so a lower number means more of it. thick: how full a wood is.
  // crossings: where bridges stand, along the river from the middle, for two players and for more. pond: a lake in the middle, this many cells
  // from the middle to the shore. rim: a ring of cliffs this far out, open where a road goes through. prize: rich ore in the very middle.
  // Changing a number here changes that map for everyone and spoils saved battles on it, so bump VERSION. A new entry is safe.
  const MAPS = {
    bridges: { name: 'Three Bridges', theme: 'temperate', blurb: 'A river splits the valley. Hold the crossings.', river: 1, mesa: 0.70, tree: 0.56 },
    basin: { name: 'Dust Basin', theme: 'desert', blurb: 'Open desert and high mesas. Good tank country.', river: 0, mesa: 0.615, tree: 0.66 },
    frost: { name: 'Frostline', theme: 'snow', blurb: 'Frozen lakes and pine forest. Watch your flanks.', river: 0, lakes: 0.635, mesa: 0.70, tree: 0.55 },
    caldera: { name: 'Caldera', theme: 'desert', blurb: 'An old crater full of rich ore, with one gate facing each base.', river: 0, rim: 20, prize: 1, mesa: 0.67, tree: 0.68 },
    mirror: { name: 'Mirror Lake', theme: 'temperate', blurb: 'One great lake in the middle. Go round it, or hover across.', river: 0, pond: 21, mesa: 0.68, tree: 0.56 },
    crossing: { name: 'Cold Crossing', theme: 'snow', blurb: 'A frozen river with few bridges. Lose one and you are cut off.', river: 1, crossings: [[-27, 27], [36]], mesa: 0.68, tree: 0.58 },
    blackwood: { name: 'Blackwood', theme: 'temperate', blurb: 'Thick forest and narrow tracks. Made for ambushes and infantry.', river: 0, mesa: 0.74, tree: 0.47, thick: 0.8 },
    canyon: { name: 'Red Canyon', theme: 'desert', blurb: 'Cliffs everywhere and tight passes. A few guns can hold a gap.', river: 0, mesa: 0.555, tree: 0.7 },
    plain: { name: 'White Plain', theme: 'snow', blurb: 'Flat, open snow with nowhere to hide. Fast and brutal.', river: 0, prize: 1, mesa: 0.79, tree: 0.7 },
  };

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function valueNoise(seed) {
    const h = (x, y) => {
      let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const one = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      let u = x - xi, v = y - yi;
      u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    return (x, y) => one(x, y) * 0.55 + one(x * 2.1 + 9, y * 2.1 + 5) * 0.3 + one(x * 4.3 + 3, y * 4.3 + 8) * 0.15;
  }
  const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const R2 = Math.SQRT1_2;

  // Bridges point one of four ways: dir 0 (the default) and 1 cross the grid at 45 degrees, 2 and 3 follow it.
  // These give how far a point is from the middle of a bridge, along it and across it.
  const along = (b, dx, dy) => b.dir === 1 ? (dx + dy) * R2 : b.dir === 2 ? dx : b.dir === 3 ? dy : (dx - dy) * R2;
  const across = (b, dx, dy) => b.dir === 1 ? (dy - dx) * R2 : b.dir === 2 ? dy : b.dir === 3 ? -dx : (dx + dy) * R2;
  const angle = b => [-Math.PI / 4, Math.PI / 4, 0, Math.PI / 2][b.dir || 0];
  // A bridge is entered from its ends only: deck cells are clear, and a strip along each railing is closed.
  function deckCells(b, f) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = x + 0.5 - b.x, dy = y + 0.5 - b.y, ac = Math.abs(across(b, dx, dy)); if (Math.abs(along(b, dx, dy)) < b.len / 2 - 1.2 && ac < 3.7) f(y * N + x, ac < 2.7); }
  }
  const nameOf = map => typeof map === 'object' ? map.name : (MAPS[map] || MAPS.bridges).name;

  // Quarter turns round the middle: a cell, a point, and the corner of something two cells wide.
  const quarter = { cell: i => (i % N) * N + N - 1 - (i / N | 0), point: o => ({ x: N - o.y, y: o.x }), base: o => ({ x: N - 1 - o.y, y: o.x }), box: o => ({ x: N - 2 - o.y, y: o.x }) };
  const turned = (o, f) => { const l = [o]; for (let k = 0; k < 3; k++) l.push(Object.assign({}, o, f(l[k]))); return l; }; // all four, in order round the map
  // The map cut into equal arms like a pie: which one a point is in does not matter, only how far out along it and how far to its side.
  const Q3 = Math.sqrt(3) / 2, UP = { 3: [[0, -1], [Q3, 0.5], [-Q3, 0.5]], 4: [[0, -1], [1, 0], [0, 1], [-1, 0]] };
  function arm(n, x, y) { let a = -1e9, s = 0; for (const [c, d] of UP[n]) { const k = x * c + y * d; if (k > a) { a = k; s = y * c - x * d; } } return [a, s]; }
  // The same spot as seen from each of three bases. The grid has no thirds of a turn, so these are to the nearest cell. w: width of the thing standing there
  const thirds = (o, w) => UP[3].map(([c, d]) => { const x = o.x + w / 2 - N / 2, y = o.y + w / 2 - N / 2; return Object.assign({}, o, { x: Math.round(-d * x - c * y + N / 2 - w / 2), y: Math.round(c * x - d * y + N / 2 - w / 2) }); });

  // Houses come in several sizes (HOMES in data.js) and face four ways: rot 0 is down the map, then clockwise from above. A quarter turn swaps the sides.
  // A house is { x, y, k, rot }, with x and y the top left corner. half and quart give the same house turned round the middle of the map.
  const homeSize = o => { const d = G.data.HOMES[o.k]; return o.rot & 1 ? { w: d.h, h: d.w } : { w: d.w, h: d.h }; };
  const halfHome = o => { const { w, h } = homeSize(o); return Object.assign({}, o, { x: N - w - o.x, y: N - h - o.y, rot: (o.rot + 2) & 3 }); };
  const quartHome = o => { const { h } = homeSize(o); return Object.assign({}, o, { x: N - h - o.y, y: o.x, rot: (o.rot + 1) & 3 }); };
  const thirdHomes = o => { // to the nearest cell, facing the nearest of the four ways
    const s = homeSize(o), x = o.x + s.w / 2 - N / 2, y = o.y + s.h / 2 - N / 2; return UP[3].map(([c, d], i) => { const q = Object.assign({}, o, { rot: (o.rot + [0, 1, 3][i]) & 3 }), z = homeSize(q); q.x = Math.round(-d * x - c * y + N / 2 - z.w / 2); q.y = Math.round(c * x - d * y + N / 2 - z.h / 2); return q; });
  };
  const standing = o => { const s = homeSize(o); return { x: o.x + s.w / 2, y: o.y + s.h / 2, w: s.w, h: s.h, k: o.k, rot: o.rot }; }; // as it goes in a map's decor: x and y are the middle

  // id is one of MAPS, or a hand-made map (see custom.js), which brings its own ground and ignores the seed.
  // A generated map has a base for each player: two, three or four.
  function gen(id, seed, players = 2) {
    if (typeof id === 'object') return G.custom.load(id);
    const M = MAPS[id] || MAPS.bridges;
    for (let tries = 0; tries < 12; tries++) {
      const m = build(M, seed + tries * 101, tries * 0.02, Math.min(4, Math.max(2, players)));
      if (connected(m)) return Object.assign(m, { id, seed, theme: M.theme, name: M.name }); // the seed asked for, not the one a retry used, so that asking again gives this same map
    }
    throw new Error('map generation failed');
  }

  function build(M, seed, ease, n) {
    const four = n === 4, three = n === 3, pie = n > 2;
    const r = rng(seed), n1 = valueNoise(seed), n2 = valueNoise(seed + 7), n3 = valueNoise(seed + 13);
    // average a point with its mirror image, then stretch the contrast back
    const sym = three ? (f, x, y, s) => { let q = 0; for (const [c, d] of UP[3]) { const X = x - N / 2, Y = y - N / 2; q += f((N / 2 - d * X - c * Y) * s, (N / 2 + c * X - d * Y) * s); } return (q / 3 - 0.5) * 1.65 + 0.5; }
      : four ? (f, x, y, s) => ((f(x * s, y * s) + f((N - y) * s, x * s) + f((N - x) * s, (N - y) * s) + f(y * s, (N - x) * s)) / 4 - 0.5) * 2 + 0.5
      : (f, x, y, s) => ((f(x * s, y * s) + f((N - x) * s, (N - y) * s)) / 2 - 0.5) * 1.35 + 0.5;

    // Everything placed by hand is listed for the first base only
    const lay = (o, w, f) => three ? thirds(o, w) : turned(o, f);
    const starts = pie ? lay(three ? { x: 63, y: 113 } : { x: 25, y: 102 }, 1, quarter.base) : [{ x: 25, y: 102 }, { x: 103, y: 26 }];
    const half = three ? [
      { x: 78, y: 111, r: 4.6 }, { x: 46, y: 106, r: 4.2 }, { x: 67, y: 95, r: 3.8 },
      { x: 36, y: 111, r: 3.6 }, { x: 95, y: 108, r: 3.6 }, { x: 64, y: 80, r: 3.2, gem: 1 },
    ] : four ? [
      { x: 39, y: 110, r: 4.6 }, { x: 18, y: 86, r: 4.2 }, { x: 47, y: 88, r: 3.8 },
      { x: 8, y: 77, r: 3.4 }, { x: 53, y: 75, r: 3.2, gem: 1 },
    ] : [
      { x: 39, y: 109, r: 4.6 }, { x: 19, y: 84, r: 4.2 }, { x: 47, y: 87, r: 3.8 },
      { x: 71, y: 113, r: 4.4 }, { x: 13, y: 54, r: 4, gem: 1 }, { x: 96, y: 114, r: 4.2 },
    ];
    if (M.prize) half.push({ x: N / 2, y: N / 2, r: 4.4, gem: 1 });
    if (M.pond) half.push(three ? { x: 89, y: 78, r: 3.4, gem: 1 } : four ? { x: 64, y: 94, r: 3.4, gem: 1 } : { x: 86, y: 86, r: 3.6, gem: 1 }); // on the shore, between neighbours
    const mir = o => Object.assign({}, o, { x: N - o.x, y: N - o.y });
    const ores = pie ? half.flatMap(o => lay(o, 0, quarter.point)) : half.concat(half.map(mir));
    const der = three ? [{ x: 47, y: 93 }, { x: 80, y: 96 }] : four ? [{ x: 27, y: 77 }, { x: 51, y: 100 }] : [{ x: 36, y: 77 }, { x: 60, y: 102 }];
    const derricks = pie ? der.flatMap(d => lay(d, 2, quarter.box)) : der.concat(der.map(d => ({ x: N - d.x - 2, y: N - d.y - 2 })));
    const clear = [
      ...starts.map(s => ({ x: s.x, y: s.y, r: 13 })),
      ...ores.map(o => ({ x: o.x, y: o.y, r: o.r + 1.5 })),
      ...derricks.map(d => ({ x: d.x + 1, y: d.y + 1, r: 3.5 })),
    ];
    const open = (x, y) => { // 0 in cleared zones, 1 in the wild
      let k = 1;
      for (const c of clear) {
        const dx = x - c.x, dy = y - c.y, d = Math.sqrt(dx * dx + dy * dy);
        k = Math.min(k, smooth(c.r, c.r + 4, d));
      }
      return k;
    };
    const uv = (x, y) => [(x + y - N) * R2, (x - y) * R2];
    // With more than two bases, roads lead from each to the middle and a ring road joins neighbours
    const RING = 36, mid = (x, y) => Math.sqrt((x - N / 2) * (x - N / 2) + (y - N / 2) * (y - N / 2)), roadD = M.pond ? (x, y) => { // round the lake, and out to each base
      const [u, v] = uv(x, y), a = pie ? arm(n, four ? u : N / 2 - x, four ? v : N / 2 - y) : [Math.abs(v), u], q = mid(x, y), ring = Math.abs(q - RING); return q < RING ? ring : Math.min(ring, Math.abs(a[1]));
    } : pie ? (x, y) => {
      const [u, v] = uv(x, y), [a, s] = four ? arm(4, u, v) : arm(3, N / 2 - x, N / 2 - y);
      return Math.min(Math.abs(s - 5 * smooth(5, 13, a) * G.num.sin(a * 0.13)), Math.abs(Math.sqrt(u * u + v * v) - RING));
    } : (x, y) => { const [u, v] = uv(x, y); return Math.abs(u - (M.river ? 5 * smooth(5, 13, Math.abs(v)) : 5) * G.num.sin(v * 0.13)); };
    // One river from corner to corner with three bridges. With more bases, a river runs out between each two from dry land in the middle, with two bridges over it.
    const crossings = !M.river ? [] : M.crossings ? M.crossings[pie ? 1 : 0] : pie ? [RING, 52] : [-44, 0, 44], DRY = 10;
    const riverMid = u => 4.5 * G.num.sin(u * 0.11) * (pie ? smooth(DRY - 3, DRY + 8, u) : 1), downstream = (x, y) => pie ? arm(n, x - N / 2, y - N / 2) : uv(x, y);
    // < 0 is under water
    const waterD = (x, y) => {
      let d = 9;
      if (M.river) {
        const [u, v] = downstream(x, y);
        d = Math.abs(v - riverMid(u)) - (2.9 + 0.8 * G.num.cos(u * 0.17)); if (pie) d = Math.max(d, DRY - u);
      }
      if (M.lakes) {
        const k = sym(n3, x, y, 0.075) * (0.35 + 0.65 * open(x, y)) - (roadD(x, y) < 6 ? (6 - roadD(x, y)) * 0.05 : 0);
        d = Math.min(d, (M.lakes + ease - k) * 26);
      }
      if (M.pond) d = Math.min(d, mid(x, y) - M.pond - (sym(n3, x, y, 0.07) - 0.5) * 7);
      return d;
    };
    const mesaK = (x, y) => {
      const rd = roadD(x, y), w = waterD(x, y);
      let k = sym(n1, x, y, 0.085) * (0.3 + 0.7 * open(x, y));
      if (M.rim) k = Math.max(k, M.mesa + ease + (2.3 - Math.abs(mid(x, y) - M.rim - (sym(n3, x, y, 0.09) - 0.5) * 4)) * 0.05);
      if (rd < 5) k -= (5 - rd) * 0.06;
      if (w < 4) k -= (4 - w) * 0.05;
      const [u] = downstream(x, y);
      for (const c of crossings) { const q = Math.abs(u - c); if (q < 5 && w < 12) k -= (5 - q) * 0.05; }
      return k - (M.mesa + ease);
    };

    const type = new Uint8Array(N * N), ore = new Uint16Array(N * N), gem = new Uint8Array(N * N);
    const decor = [], bridges = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, cx = x + 0.5, cy = y + 0.5;
      const w = waterD(cx, cy);
      if (w < 0.25) {
        type[i] = T.WATER;
        const [u] = downstream(cx, cy);
        for (const c of crossings) if (Math.abs(u - c) < 2.7) type[i] = T.BRIDGE;
      } else if (mesaK(cx, cy) > 0) type[i] = T.CLIFF;
    }
    // Bridges only point four ways, so with three bases some cross at a slant. This finds how long such a one must be.
    const span = b => {
      const [ux, uy] = [[R2, -R2], [R2, R2], [1, 0], [0, 1]][b.dir], wet = (c, d) => waterD(b.x + ux * d - uy * c, b.y + uy * d + ux * c) < 0.25; let p = 0, q = 0;
      for (const c of [-2.4, -1.2, 0, 1.2, 2.4]) { let e = 0; while (e < 12 && wet(c, e)) e += 0.5; p = Math.max(p, e); e = 0; while (e < 12 && wet(c, -e)) e += 0.5; q = Math.max(q, e); }
      return Object.assign(b, { x: b.x + ux * (p - q) / 2, y: b.y + uy * (p - q) / 2, len: p + q + 2.9 });
    };
    for (const c of crossings) {
      const v = riverMid(c), hw = 2.9 + 0.8 * G.num.cos(c * 0.17);
      if (three) UP[3].forEach(([p, q], k) => bridges.push(span({ x: N / 2 + p * c - q * v, y: N / 2 + q * c + p * v, w: 4.8, dir: [2, 0, 1][k] })));
      else if (four) bridges.push(...turned({ x: N / 2 + v, y: N / 2 - c, dir: 2 }, b => Object.assign(quarter.point(b), { dir: b.dir ^ 1 })).map(b => Object.assign(b, { len: hw * 2 + 3.4, w: 4.8 })));
      else bridges.push({ x: (c + v) * R2 + N / 2, y: (c - v) * R2 + N / 2, len: hw * 2 + 3.4, w: 4.8 });
    }
    // the cells that a change to cell i is copied to, so that every base has exactly the same ground
    const copies = i => { if (three) return [i]; if (!four) return [i, N * N - 1 - i]; const l = [i]; for (let k = 0; k < 3; k++) l.push(quarter.cell(l[k])); return l; }, first = i => i % N < N / 2 && i >= N * N / 2;
    if (four) for (let i = 0; i < N * N; i++) if (first(i)) for (const j of copies(i)) type[j] = type[i];
    for (const b of bridges) deckCells(b, (i, open) => { type[i] = open ? T.BRIDGE : T.WATER; });
    // ore fields
    for (const o of three ? ores : half) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x + 0.5 - o.x, dy = y + 0.5 - o.y, d = Math.sqrt(dx * dx + dy * dy) + (r() - 0.5) * 1.4;
      if (d > o.r) continue;
      const amt = Math.round(300 + 500 * (1 - d / o.r));
      for (const i of copies(y * N + x)) if (type[i] === T.GROUND) { ore[i] = amt; gem[i] = o.gem ? 1 : 0; }
    }
    // Villages beside the road: a place, and what stands there in the order it finds room. Big things first, close to the road and facing it.
    // Two clear cells are kept round everything, so a village never closes the way for a column of tanks.
    const twins = o => three ? thirdHomes(o) : four ? [o, quartHome(o), quartHome(quartHome(o)), quartHome(quartHome(quartHome(o)))] : [o, halfHome(o)], taken = new Uint8Array(N * N);
    for (const [vx, vy, far, L] of three ? [[57, 93, 9, [5, 6, 1, 0, 2, 3]], [73, 91, 8, [4, 7, 0, 3]]] : four ? [[33, 84, 9, [5, 6, 1, 0, 3]], [41, 97, 8, [4, 7, 2, 3]]] : [[55, 71, 10, [5, 6, 1, 0, 2, 0, 3, 3]], [77, 95, 9, [4, 7, 1, 0, 3]]]) for (const kind of L) {
      let best = null, bs = 1e9; const k = kind < 3 && r() < 0.4 ? Math.floor(r() * 3) : kind;
      for (let t = 0; t < 60; t++) {
        const a = r() * 6.283, l = Math.sqrt(r()) * far, X = vx + G.num.cos(a) * l, Y = vy + G.num.sin(a) * l, e = 1.5, gx = roadD(X - e, Y) - roadD(X + e, Y), gy = roadD(X, Y - e) - roadD(X, Y + e); // the way to the road
        const o = { k, rot: Math.abs(gx) > Math.abs(gy) ? (gx > 0 ? 3 : 1) : gy > 0 ? 0 : 2 }, s = homeSize(o); o.x = Math.round(X - s.w / 2); o.y = Math.round(Y - s.h / 2);
        const all = twins(o), q = roadD(o.x + s.w / 2, o.y + s.h / 2), v = l * 0.35 + (k === 4 || k === 7 ? Math.abs(q - 6) * 0.6 : q) + r() * 1.5; if (v >= bs) continue;
        const fits = all.every(h => { const z = homeSize(h); for (let y = h.y - 2; y < h.y + z.h + 2; y++) for (let x = h.x - 2; x < h.x + z.w + 2; x++) {
          if (x < 2 || y < 2 || x >= N - 2 || y >= N - 2) return false; const i = y * N + x, on = x >= h.x && y >= h.y && x < h.x + z.w && y < h.y + z.h; if (type[i] !== T.GROUND || taken[i] || (on && (ore[i] || roadD(x + 0.5, y + 0.5) < 1.7))) return false;
        } return clear.every(c => { const dx = Math.max(h.x - c.x, 0, c.x - h.x - z.w), dy = Math.max(h.y - c.y, 0, c.y - h.y - z.h); return dx * dx + dy * dy > c.r * c.r; }); });
        const apart = fits && all.every((h, i) => all.every((g, j) => { const a = homeSize(h), b = homeSize(g); return j <= i || h.x + a.w + 1 < g.x || g.x + b.w + 1 < h.x || h.y + a.h + 1 < g.y || g.y + b.h + 1 < h.y; })); if (apart) { best = all; bs = v; }
      }
      if (best) for (const h of best) { const z = homeSize(h); for (let y = 0; y < z.h; y++) for (let x = 0; x < z.w; x++) { const i = (h.y + y) * N + h.x + x; type[i] = T.HOUSE; taken[i] = 1; } decor.push(standing(h)); }
    }
    // trees
    const nearHouse = (x, y) => decor.some(d => Math.abs(d.x - x) < d.w / 2 + 1.5 && Math.abs(d.y - y) < d.h / 2 + 1.5);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, cx = x + 0.5, cy = y + 0.5;
      if (type[i] !== T.GROUND || ore[i] || (four ? !first(i) : !three && i > N * N / 2)) continue;
      if (open(cx, cy) < 0.7 || roadD(cx, cy) < 2.6 || waterD(cx, cy) < 1.2 || nearHouse(cx, cy)) continue;
      const [u] = downstream(cx, cy);
      if (crossings.some(c => Math.abs(u - c) < 5) && waterD(cx, cy) < 8) continue;
      if (sym(n2, cx, cy, 0.14) > M.tree && r() < (M.thick || 0.62)) {
        for (const j of copies(i)) if (type[j] === T.GROUND) type[j] = T.TREE;
      }
    }
    for (const d of derricks) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) type[(d.y + dy) * N + d.x + dx] = T.GROUND;

    const height = (x, y) => {
      const w = waterD(x, y), k = mesaK(x, y);
      let h = (sym(n2, x, y, 0.11) - 0.5) * 0.5;
      h += smooth(-0.012, 0.04, k) * (1.5 + n3(x * 0.3, y * 0.3) * 1.3);
      const s = smooth(1.5, -1.6, w);
      return h * (1 - s) - 1.15 * s;
    };
    return { N, type, ore, gem, decor, bridges, starts, derricks, height, waterD, roadD, seed };
  }

  function connected(m) {
    const pass = i => m.type[i] === T.GROUND || m.type[i] === T.BRIDGE;
    const seen = new Uint8Array(N * N), st = [m.starts[0].y * N + m.starts[0].x];
    seen[st[0]] = 1;
    while (st.length) {
      const i = st.pop(), x = i % N;
      for (const j of [i - N, i + N, x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1])
        if (j >= 0 && j < N * N && !seen[j] && pass(j)) { seen[j] = 1; st.push(j); }
    }
    if (!m.starts.every(s => seen[s.y * N + s.x])) return false;
    for (const d of m.derricks) if (!seen[(d.y + 2) * N + d.x]) return false;
    let tot = 0, got = 0;
    for (let i = 0; i < N * N; i++) if (m.ore[i]) { tot++; got += seen[i]; }
    return got / tot > 0.97;
  }

  G.map = { homeSize, halfHome, quartHome, standing, quarter, turned, gen, nameOf, along, across, angle, deckCells, rng, valueNoise, smooth, MAPS, T, N };
})(globalThis.G = globalThis.G || {});
