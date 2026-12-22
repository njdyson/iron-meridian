// Map generator. Every map is point-symmetric so both sides get the same ground.
(function (G) {
  const N = 128; // cells along each side
  const T = { GROUND: 0, WATER: 1, CLIFF: 2, TREE: 3, BRIDGE: 4, HOUSE: 5 };

  const MAPS = {
    bridges: { name: 'Three Bridges', theme: 'temperate', blurb: 'A river splits the valley. Hold the crossings.', river: 1, mesa: 0.70, tree: 0.56 },
    basin: { name: 'Dust Basin', theme: 'desert', blurb: 'Open desert and high mesas. Good tank country.', river: 0, mesa: 0.615, tree: 0.66 },
    frost: { name: 'Frostline', theme: 'snow', blurb: 'Frozen lakes and pine forest. Watch your flanks.', river: 0, lakes: 0.635, mesa: 0.70, tree: 0.55 },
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

  // id is one of MAPS, or a hand-made map (see custom.js), which brings its own ground and ignores the seed.
  function gen(id, seed) {
    if (typeof id === 'object') return G.custom.load(id);
    const M = MAPS[id] || MAPS.bridges;
    for (let tries = 0; tries < 12; tries++) {
      const m = build(M, seed + tries * 101, tries * 0.02);
      if (connected(m)) return Object.assign(m, { id, seed, theme: M.theme, name: M.name }); // the seed asked for, not the one a retry used, so that asking again gives this same map
    }
    throw new Error('map generation failed');
  }

  function build(M, seed, ease) {
    const r = rng(seed), n1 = valueNoise(seed), n2 = valueNoise(seed + 7), n3 = valueNoise(seed + 13);
    // average a point with its mirror image, then stretch the contrast back
    const sym = (f, x, y, s) => ((f(x * s, y * s) + f((N - x) * s, (N - y) * s)) / 2 - 0.5) * 1.35 + 0.5;

    const starts = [{ x: 25, y: 102 }, { x: 103, y: 26 }];
    const half = [
      { x: 39, y: 109, r: 4.6 }, { x: 19, y: 84, r: 4.2 }, { x: 47, y: 87, r: 3.8 },
      { x: 71, y: 113, r: 4.4 }, { x: 13, y: 54, r: 4, gem: 1 }, { x: 96, y: 114, r: 4.2 },
    ];
    const mir = o => Object.assign({}, o, { x: N - o.x, y: N - o.y });
    const ores = half.concat(half.map(mir));
    const der = [{ x: 36, y: 77 }, { x: 60, y: 102 }];
    const derricks = der.concat(der.map(d => ({ x: N - d.x - 2, y: N - d.y - 2 })));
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
    const roadD = (x, y) => { const [u, v] = uv(x, y); return Math.abs(u - (M.river ? 5 * smooth(5, 13, Math.abs(v)) : 5) * G.num.sin(v * 0.13)); };
    const crossings = M.river ? [-44, 0, 44] : [];
    const riverMid = u => 4.5 * G.num.sin(u * 0.11);
    // < 0 is under water
    const waterD = (x, y) => {
      let d = 9;
      if (M.river) {
        const [u, v] = uv(x, y);
        d = Math.abs(v - riverMid(u)) - (2.9 + 0.8 * G.num.cos(u * 0.17));
      }
      if (M.lakes) {
        const k = sym(n3, x, y, 0.075) * (0.35 + 0.65 * open(x, y)) - (roadD(x, y) < 6 ? (6 - roadD(x, y)) * 0.05 : 0);
        d = Math.min(d, (M.lakes + ease - k) * 26);
      }
      return d;
    };
    const mesaK = (x, y) => {
      const rd = roadD(x, y), w = waterD(x, y);
      let k = sym(n1, x, y, 0.085) * (0.3 + 0.7 * open(x, y));
      if (rd < 5) k -= (5 - rd) * 0.06;
      if (w < 4) k -= (4 - w) * 0.05;
      const [u] = uv(x, y);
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
        const [u] = uv(cx, cy);
        for (const c of crossings) if (Math.abs(u - c) < 2.7) type[i] = T.BRIDGE;
      } else if (mesaK(cx, cy) > 0) type[i] = T.CLIFF;
    }
    for (const c of crossings) {
      const v = riverMid(c), hw = 2.9 + 0.8 * G.num.cos(c * 0.17);
      bridges.push({ x: (c + v) * R2 + N / 2, y: (c - v) * R2 + N / 2, len: hw * 2 + 3.4, w: 4.8 });
    }
    for (const b of bridges) deckCells(b, (i, open) => { type[i] = open ? T.BRIDGE : T.WATER; });
    // ore fields
    for (const o of half) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x + 0.5 - o.x, dy = y + 0.5 - o.y, d = Math.sqrt(dx * dx + dy * dy) + (r() - 0.5) * 1.4;
      if (d > o.r) continue;
      const amt = Math.round(300 + 500 * (1 - d / o.r)), j = (N - 1 - y) * N + (N - 1 - x);
      for (const i of [y * N + x, j]) if (type[i] === T.GROUND) { ore[i] = amt; gem[i] = o.gem ? 1 : 0; }
    }
    // villages beside the road
    for (const h of [[52, 70], [55, 67], [49, 73.5], [57, 73], [60, 70.5], [76, 94], [80, 96], [75, 98]]) {
      const x = Math.round(h[0]), y = Math.round(h[1]);
      const spots = [[x, y], [N - x - 2, N - y - 2]];
      const ok = spots.every(([a, b]) => [0, 1].every(dy => [0, 1].every(dx => {
        const i = (b + dy) * N + a + dx; return type[i] === T.GROUND && !ore[i] && roadD(a + dx + 0.5, b + dy + 0.5) > 1.9;
      })));
      if (!ok) continue;
      const k = Math.floor(r() * 3);
      spots.forEach(([a, b], s) => {
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) type[(b + dy) * N + a + dx] = T.HOUSE;
        decor.push({ x: a + 1, y: b + 1, k, rot: s * 2 });
      });
    }
    // trees
    const nearHouse = (x, y) => decor.some(d => Math.abs(d.x - x) < 2.5 && Math.abs(d.y - y) < 2.5);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, cx = x + 0.5, cy = y + 0.5;
      if (type[i] !== T.GROUND || ore[i] || i > N * N / 2) continue;
      if (open(cx, cy) < 0.7 || roadD(cx, cy) < 2.6 || waterD(cx, cy) < 1.2 || nearHouse(cx, cy)) continue;
      const [u] = uv(cx, cy);
      if (crossings.some(c => Math.abs(u - c) < 5) && waterD(cx, cy) < 8) continue;
      if (sym(n2, cx, cy, 0.14) > M.tree && r() < 0.62) {
        type[i] = T.TREE;
        const j = N * N - 1 - i; if (type[j] === T.GROUND) type[j] = T.TREE;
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
    if (!seen[m.starts[1].y * N + m.starts[1].x]) return false;
    for (const d of m.derricks) if (!seen[(d.y + 2) * N + d.x]) return false;
    let tot = 0, got = 0;
    for (let i = 0; i < N * N; i++) if (m.ore[i]) { tot++; got += seen[i]; }
    return got / tot > 0.97;
  }

  G.map = { gen, nameOf, along, across, angle, deckCells, rng, valueNoise, smooth, MAPS, T, N };
})(globalThis.G = globalThis.G || {});
