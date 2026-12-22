// Every unit and building is built here from simple solids. Models face +x.
// Each model is a list of parts; a part is one merged geometry that the
// renderer draws instanced, so hundreds of units cost only a few draw calls.
(function (G) {
  const C = {
    steel: 0x7f8a8c, dark: 0x3c4245, black: 0x1e2122, olive: 0x7d8060, conc: 0xb4ad9c, conc2: 0x8f897b, cream: 0xe4d9bd,
    rust: 0x8d5a3b, brass: 0xc39a4a, wood: 0x7a5a3a, glass: 0x3a6470, skin: 0xd9a47c, white: 0xf0ece0, red: 0xc23a26, sand: 0xb39d70, team: 0xdcdcdc,
  };

  class Part {
    constructor() { this.p = []; this.n = []; this.c = []; this.m = []; }
    // o: {t: team colour 0..1, g: glow 0..1, rx, ry, rz}
    add(geo, x, y, z, col, o = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo, m = new THREE.Matrix4(), q = new THREE.Quaternion();
      q.setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0));
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)); g.applyMatrix4(m);
      const P = g.attributes.position.array, Nn = g.attributes.normal.array, c = new THREE.Color(col);
      for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(Nn[i]); }
      for (let i = 0; i < P.length / 3; i++) { this.c.push(c.r, c.g, c.b); this.m.push(o.t || 0, o.g || 0); }
      return this;
    }
    // box with a bevelled edge; y is the bottom
    box(x, y, z, w, h, d, col, o = {}) {
      const b = Math.min(o.b === undefined ? 0.025 : o.b, w / 3, h / 3, d / 3);
      let g;
      if (b < 0.008) g = new THREE.BoxGeometry(w, h, d);
      else {
        const s = new THREE.Shape(), a = w / 2 - b, e = h / 2 - b; s.moveTo(-a, -e); s.lineTo(a, -e); s.lineTo(a, e); s.lineTo(-a, e);
        g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -(d / 2 - b));
      }
      return this.add(g, x, y + h / 2, z, col, o);
    }
    // side silhouette [[x,y],...] pulled out to a width along z
    prof(pts, z, w, col, o = {}) {
      const b = o.b === undefined ? 0.03 : o.b, s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
      const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: 1, steps: 1, curveSegments: 6 });
      g.translate(0, 0, -(w / 2 - b)); return this.add(g, o.x || 0, o.y || 0, z, col, o);
    }
    cyl(x, y, z, r1, r2, h, col, o = {}) { // y axis, bottom at y; ax:'x'|'z' lays it down, centred
      const g = new THREE.CylinderGeometry(r2, r1, h, o.s || 12, 1, !!o.open);
      if (o.ax === 'x') g.rotateZ(-Math.PI / 2); else if (o.ax === 'z') g.rotateX(Math.PI / 2); else g.translate(0, h / 2, 0);
      return this.add(g, x, y, z, col, o);
    }
    sph(x, y, z, r, col, o = {}) { return this.add(new THREE.SphereGeometry(r, o.s || 12, o.v || 8, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI), x, y, z, col, o); }
    ring(x, y, z, r, t, col, o = {}) { const g = new THREE.TorusGeometry(r, t, 6, o.s || 18); g.rotateX(Math.PI / 2); return this.add(g, x, y, z, col, o); }
    each(list, f) { list.forEach(v => f(this, v)); return this; }
    // Darken corners and undersides: put the shape in a coarse grid, then see how much open sky each vertex has.
    shade() {
      const P = this.p, n = P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], P[i]); hi[k] = Math.max(hi[k], P[i]); }
      const s = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 36 || 1, D = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / s) + 3), G3 = new Uint8Array(D[0] * D[1] * D[2]), at = (x, y, z) => { const a = (x - lo[0]) / s + 1 | 0, b = (y - lo[1]) / s + 1 | 0, c = (z - lo[2]) / s + 1 | 0; return a < 0 || b < 0 || c < 0 || a >= D[0] || b >= D[1] || c >= D[2] ? -1 : (c * D[1] + b) * D[0] + a; };
      for (let t = 0; t < n; t += 3) { const a = t * 3, e = Math.max(Math.hypot(P[a + 3] - P[a], P[a + 4] - P[a + 1], P[a + 5] - P[a + 2]), Math.hypot(P[a + 6] - P[a], P[a + 7] - P[a + 1], P[a + 8] - P[a + 2])), q = Math.min(60, Math.ceil(e / s * 1.3) + 1); for (let i = 0; i <= q; i++) for (let j = 0; j <= q - i; j++) { const u = i / q, v = j / q, w = 1 - u - v, k = at(P[a] * w + P[a + 3] * u + P[a + 6] * v, P[a + 1] * w + P[a + 4] * u + P[a + 7] * v, P[a + 2] * w + P[a + 5] * u + P[a + 8] * v); if (k >= 0) G3[k] = 1; } }
      const dirs = []; for (let i = 0; i < 18; i++) { const y = 1 - (i + 0.5) / 18 * 1.5, r = Math.sqrt(1 - y * y); dirs.push([Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r]); }
      for (let i = 0; i < n; i++) {
        if (this.m[i * 2 + 1] > 0) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = this.n[i * 3], b = this.n[i * 3 + 1], c = this.n[i * 3 + 2]; let o = 0, W = 0;
        for (const d of dirs) { const w = d[0] * a + d[1] * b + d[2] * c; if (w < 0.12) continue; W += w; for (let k = 2; k < 9; k++) { const Y = y + (b * 1.2 + d[1] * k) * s; if (lo[1] < 0.05 && Y < 0) { o += w * 0.7; break; } const g = at(x + (a * 1.2 + d[0] * k) * s, Y, z + (c * 1.2 + d[2] * k) * s); if (g < 0) break; if (G3[g]) { o += w * (1 - (k - 2) / 10); break; } } }
        const v = W ? 1 - 0.72 * o / W : 0.45; this.c[i * 3] *= v; this.c[i * 3 + 1] *= v * 0.985; this.c[i * 3 + 2] *= v * 0.96;
      }
    }
    done(flat) {
      if (!flat) this.shade();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMask', new THREE.Float32BufferAttribute(this.m, 2));
      return g;
    }
  }
  const P = () => new Part();
  const T1 = { t: 1 };
  const def = (parts, top, extra) => Object.assign({ parts, top }, extra);

  // ---- shared pieces ----
  function tracks(p, len, w, h, z) {
    for (const s of [-1, 1]) {
      const l = len / 2, r = h / 2;
      p.prof([[-l + r * 0.6, 0], [l - r * 0.9, 0], [l, r * 0.9], [l - r * 0.3, h], [-l + r * 0.3, h], [-l, r * 0.9]], s * z, w, C.black, { b: 0.02 });
      const n = Math.round(len / 0.21); for (let i = 0; i < n; i++) p.cyl(-l + r + (i + 0.5) * (len - 2 * r) / n, r * 0.8, s * (z + w / 2), 0.075, 0.075, 0.05, C.steel, { ax: 'z', s: 8 });
      for (let i = 0; i < len / 0.09; i++) p.box(-l + 0.08 + i * 0.09, h - 0.012, s * z, 0.045, 0.028, w * 0.96, C.dark, { b: 0 });
    }
    return p;
  }
  function wheels(p, xs, z, r) { for (const x of xs) for (const s of [-1, 1]) { p.cyl(x, r, s * z, r, r, 0.12, C.black, { ax: 'z', s: 12 }); p.cyl(x, r, s * (z + 0.062), r * 0.5, r * 0.5, 0.02, C.steel, { ax: 'z', s: 8 }); } return p; }
  function slab(w, h) { const p = P(); p.box(0, -0.34, 0, w - 0.12, 0.4, h - 0.12, C.conc2, { b: 0.03 }); return p; }
  function soldier(torso) {
    const leg = () => P().box(0, -0.25, 0, 0.09, 0.25, 0.085, C.dark, { b: 0.015 }).box(0.02, -0.26, 0, 0.14, 0.06, 0.09, C.black, { b: 0.01 }).done();
    return def([
      { g: torso.done(), y: 0.26, bob: 1 }, { g: leg(), y: 0.26, z: -0.06, swing: 1 }, { g: leg(), y: 0.26, z: 0.06, swing: -1 },
    ], 0.75, { inf: 1 });
  }
  const man = (coat, helm) => P().box(0, 0, 0, 0.15, 0.25, 0.22, coat, { t: 1, b: 0.03 }).box(0, 0, 0, 0.17, 0.04, 0.23, C.black, { b: 0 })
    .sph(0, 0.33, 0, 0.075, C.skin, { s: 8, v: 6 }).add(new THREE.SphereGeometry(0.1, 10, 5, 0, 6.29, 0, 1.7), 0, 0.345, 0, helm, { t: helm === C.team ? 1 : 0 });

  const make = {
    // ---- infantry ----
    rifle: () => soldier(man(C.team, C.olive).box(-0.1, 0.05, 0, 0.08, 0.16, 0.15, C.olive).box(0.13, 0.13, 0.08, 0.38, 0.045, 0.035, C.black, { b: 0 }).box(0.05, 0.12, 0.08, 0.14, 0.06, 0.04, C.wood, { b: 0 }).box(0.09, 0.13, -0.08, 0.18, 0.06, 0.06, C.team, { ry: -0.7, t: 1, b: 0.01 })),
    rocket: () => soldier(man(C.team, C.dark).cyl(0.06, 0.27, 0.13, 0.05, 0.05, 0.55, C.olive, { ax: 'x', s: 8 }).cyl(0.35, 0.27, 0.13, 0.05, 0.075, 0.08, C.black, { ax: 'x', s: 8 }).box(-0.12, 0.02, 0, 0.1, 0.2, 0.16, C.rust)),
    engineer: () => soldier(P().box(0, 0, 0, 0.15, 0.25, 0.22, C.brass, { b: 0.03 }).box(0.005, 0.06, 0, 0.16, 0.07, 0.23, C.team, { t: 1, b: 0 }).sph(0, 0.33, 0, 0.075, C.skin, { s: 8, v: 6 }).add(new THREE.SphereGeometry(0.1, 10, 5, 0, 6.29, 0, 1.6), 0, 0.345, 0, C.white).box(0.03, -0.1, 0.17, 0.16, 0.11, 0.07, C.red)),
    // ---- vehicles ----
    tank: () => {
      const b = tracks(P(), 1.08, 0.2, 0.25, 0.3).prof([[-0.5, 0.14], [0.42, 0.14], [0.56, 0.24], [0.3, 0.36], [-0.5, 0.36]], 0, 0.44, C.team, T1)
        .box(-0.02, 0.25, 0.31, 0.98, 0.05, 0.22, C.team, T1).box(-0.02, 0.25, -0.31, 0.98, 0.05, 0.22, C.team, T1)
        .box(-0.36, 0.34, 0, 0.24, 0.06, 0.36, C.dark).box(-0.52, 0.2, 0, 0.06, 0.12, 0.3, C.dark).cyl(-0.5, 0.3, 0.16, 0.035, 0.035, 0.14, C.rust, { ax: 'x', s: 8 }).box(0.47, 0.27, 0.15, 0.04, 0.05, 0.06, C.cream, { g: 0.6 }).box(0.47, 0.27, -0.15, 0.04, 0.05, 0.06, C.cream, { g: 0.6 });
      const t = P().prof([[-0.3, 0], [0.24, 0], [0.32, 0.09], [0.14, 0.21], [-0.22, 0.21], [-0.34, 0.12]], 0, 0.42, C.team, { t: 1, b: 0.04 }).box(-0.34, 0.05, 0, 0.12, 0.12, 0.36, C.olive).cyl(-0.06, 0.2, 0.09, 0.085, 0.08, 0.05, C.dark).box(0.3, 0.04, 0, 0.1, 0.13, 0.17, C.steel).cyl(-0.25, 0.2, -0.13, 0.008, 0.004, 0.45, C.black, { s: 4 });
      const g = P().cyl(0.33, 0, 0, 0.04, 0.035, 0.62, C.steel, { ax: 'x', s: 10 }).cyl(0.62, 0, 0, 0.055, 0.055, 0.12, C.dark, { ax: 'x', s: 10 });
      return def([{ g: b.done() }, { g: t.done(), y: 0.36, turret: 1 }, { g: g.done(), y: 0.46, turret: 1, recoil: 0.14, x: 0.24 }], 0.85, { muz: [[0.95, 0.47, 0]] });
    },
    heavy: () => {
      const b = tracks(P(), 1.36, 0.26, 0.32, 0.4).prof([[-0.64, 0.16], [0.54, 0.16], [0.72, 0.3], [0.44, 0.46], [-0.64, 0.46]], 0, 0.58, C.team, T1)
        .box(0, 0.32, 0.42, 1.28, 0.06, 0.29, C.team, T1).box(0, 0.32, -0.42, 1.28, 0.06, 0.29, C.team, T1).each([-0.42, -0.14, 0.14, 0.42], (p, x) => { p.box(x, 0.12, 0.555, 0.25, 0.2, 0.03, C.steel, { b: 0.01 }); p.box(x, 0.12, -0.555, 0.25, 0.2, 0.03, C.steel, { b: 0.01 }); })
        .box(-0.46, 0.45, 0, 0.3, 0.07, 0.46, C.dark).cyl(-0.68, 0.38, 0.2, 0.05, 0.05, 0.2, C.rust, { ax: 'x', s: 8 }).cyl(-0.68, 0.38, -0.2, 0.05, 0.05, 0.2, C.rust, { ax: 'x', s: 8 });
      const t = P().prof([[-0.44, 0], [0.3, 0], [0.42, 0.12], [0.22, 0.28], [-0.34, 0.28], [-0.48, 0.15]], 0, 0.62, C.team, { t: 1, b: 0.05 }).box(-0.48, 0.06, 0, 0.14, 0.16, 0.5, C.olive).cyl(-0.12, 0.27, 0.15, 0.1, 0.09, 0.07, C.dark).box(0.38, 0.05, 0, 0.13, 0.17, 0.42, C.steel).box(-0.12, 0.28, -0.16, 0.16, 0.08, 0.12, C.dark).cyl(-0.38, 0.27, -0.2, 0.01, 0.004, 0.55, C.black, { s: 4 });
      const g = P().each([-0.12, 0.12], (p, z) => { p.cyl(0.4, 0, z, 0.052, 0.044, 0.74, C.steel, { ax: 'x', s: 10 }); p.cyl(0.74, 0, z, 0.07, 0.07, 0.15, C.dark, { ax: 'x', s: 10 }); });
      return def([{ g: b.done() }, { g: t.done(), y: 0.46, turret: 1 }, { g: g.done(), y: 0.6, turret: 1, recoil: 0.16, x: 0.3 }], 1.05, { muz: [[1.15, 0.6, 0.12], [1.15, 0.6, -0.12]] });
    },
    buggy: () => {
      const b = wheels(P(), [-0.3, 0.32], 0.24, 0.14).prof([[-0.5, 0.14], [0.5, 0.14], [0.54, 0.26], [0.2, 0.32], [0.08, 0.46], [-0.24, 0.46], [-0.3, 0.3], [-0.52, 0.3]], 0, 0.4, C.team, T1).box(0.13, 0.33, 0, 0.09, 0.09, 0.32, C.glass, { rz: 0.8, b: 0 }).box(-0.41, 0.28, 0, 0.18, 0.1, 0.32, C.olive).cyl(-0.56, 0.27, 0, 0.13, 0.13, 0.08, C.black, { ax: 'x' }).box(0.52, 0.2, 0.13, 0.04, 0.05, 0.07, C.cream, { g: 0.7 }).box(0.52, 0.2, -0.13, 0.04, 0.05, 0.07, C.cream, { g: 0.7 }).box(0.55, 0.12, 0, 0.05, 0.05, 0.42, C.dark);
      const t = P().cyl(0, 0, 0, 0.12, 0.1, 0.05, C.dark).box(0.02, 0.05, 0, 0.2, 0.08, 0.07, C.steel).cyl(0.25, 0.1, 0.02, 0.018, 0.018, 0.34, C.black, { ax: 'x', s: 6 }).cyl(0.25, 0.1, -0.02, 0.018, 0.018, 0.34, C.black, { ax: 'x', s: 6 }).box(0.08, 0.04, 0, 0.03, 0.16, 0.26, C.team, T1);
      return def([{ g: b.done() }, { g: t.done(), y: 0.47, x: -0.08, turret: 1 }], 0.8, { muz: [[0.42, 0.57, 0]] });
    },
    flak: () => {
      const b = wheels(P(), [-0.38, -0.12, 0.38], 0.25, 0.15).box(-0.02, 0.18, 0, 1.12, 0.08, 0.38, C.dark).prof([[0.18, 0.2], [0.6, 0.2], [0.6, 0.38], [0.42, 0.42], [0.36, 0.58], [0.18, 0.58]], 0, 0.44, C.team, T1).box(0.41, 0.43, 0, 0.03, 0.14, 0.36, C.glass, { rz: 0.35, b: 0 }).box(-0.24, 0.24, 0, 0.76, 0.08, 0.5, C.team, T1).box(-0.24, 0.3, 0.24, 0.76, 0.1, 0.03, C.olive, { b: 0 }).box(-0.24, 0.3, -0.24, 0.76, 0.1, 0.03, C.olive, { b: 0 }).box(0.62, 0.26, 0.14, 0.03, 0.05, 0.07, C.cream, { g: 0.7 }).box(0.62, 0.26, -0.14, 0.03, 0.05, 0.07, C.cream, { g: 0.7 });
      const t = P().cyl(0, 0, 0, 0.17, 0.15, 0.08, C.dark).box(-0.02, 0.07, 0.11, 0.2, 0.2, 0.05, C.team, T1).box(-0.02, 0.07, -0.11, 0.2, 0.2, 0.05, C.team, T1).each([[0.045, 0.17], [-0.045, 0.17], [0.045, 0.25], [-0.045, 0.25]], (p, a) => { p.cyl(0.24, a[1], a[0], 0.024, 0.02, 0.5, C.steel, { ax: 'x', s: 6, rz: 0.3 }); p.cyl(0.47, a[1] + 0.07, a[0], 0.034, 0.034, 0.05, C.black, { ax: 'x', s: 6, rz: 0.3 }); });
      return def([{ g: b.done() }, { g: t.done(), y: 0.32, x: -0.24, turret: 1 }], 0.95, { muz: [[0.5, 0.66, 0.05], [0.5, 0.58, -0.05]] });
    },
    howitzer: () => {
      const b = tracks(P(), 1.05, 0.18, 0.24, 0.28).prof([[-0.5, 0.14], [0.48, 0.14], [0.54, 0.24], [0.36, 0.33], [-0.5, 0.33]], 0, 0.42, C.team, T1).box(0.28, 0.32, 0.14, 0.26, 0.15, 0.18, C.team, T1).box(0.42, 0.38, 0.14, 0.02, 0.07, 0.13, C.glass, { b: 0 }).box(-0.55, 0.05, 0, 0.08, 0.28, 0.5, C.steel, { rz: -0.35 }).box(-0.2, 0.33, -0.17, 0.34, 0.1, 0.1, C.olive);
      const g = P().box(-0.05, -0.08, 0, 0.3, 0.17, 0.2, C.steel).cyl(0.45, 0.04, 0, 0.055, 0.04, 1.05, C.steel, { ax: 'x', s: 10 }).cyl(0.12, 0.04, 0, 0.075, 0.07, 0.4, C.team, { ax: 'x', s: 10, t: 1 }).cyl(0.95, 0.04, 0, 0.065, 0.065, 0.14, C.dark, { ax: 'x', s: 10 });
      return def([{ g: b.done() }, { g: g.done(), y: 0.45, x: -0.2, rz: 0.5, recoil: 0.2 }], 0.95, { muz: [[0.7, 0.98, 0]] });
    },
    harvester: () => {
      const b = tracks(P(), 1.2, 0.2, 0.26, 0.34).box(0, 0.14, 0, 1.16, 0.14, 0.54, C.dark).prof([[0.22, 0.26], [0.62, 0.26], [0.62, 0.46], [0.5, 0.68], [0.22, 0.68]], 0, 0.52, C.team, T1).box(0.555, 0.48, 0, 0.03, 0.17, 0.42, C.glass, { rz: 0.5, b: 0 })
        .prof([[-0.6, 0.38], [-0.46, 0.26], [0.18, 0.26], [0.18, 0.7], [0.08, 0.78], [-0.6, 0.78]], 0, 0.66, C.brass).box(-0.22, 0.3, 0.34, 0.64, 0.1, 0.03, C.team, T1).box(-0.22, 0.3, -0.34, 0.64, 0.1, 0.03, C.team, T1).each([-0.45, -0.22, 0.02], (p, x) => { p.box(x, 0.3, 0.335, 0.04, 0.46, 0.03, C.rust, { b: 0 }); p.box(x, 0.3, -0.335, 0.04, 0.46, 0.03, C.rust, { b: 0 }); })
        .box(0.66, 0.16, 0.24, 0.24, 0.05, 0.05, C.steel).box(0.66, 0.16, -0.24, 0.24, 0.05, 0.05, C.steel).cyl(0.3, 0.68, -0.2, 0.03, 0.03, 0.16, C.black, { s: 6 }).box(0.4, 0.68, 0.12, 0.08, 0.05, 0.08, C.brass, { g: 0.9 });
      const d = P().cyl(0, 0, 0, 0.1, 0.1, 0.6, C.steel, { ax: 'z', s: 8 }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; d.box(Math.cos(a) * 0.12, Math.sin(a) * 0.12 - 0.02, (i % 3 - 1) * 0.18, 0.05, 0.05, 0.14, C.black, { b: 0 }); }
      const load = P().sph(0, 0, 0, 0.3, C.brass, { s: 7, v: 4, half: 1 }).sph(-0.18, -0.02, 0.12, 0.2, C.brass, { s: 6, v: 4, half: 1 }).sph(0.14, -0.02, -0.12, 0.2, C.brass, { s: 6, v: 4, half: 1 });
      return def([{ g: b.done() }, { g: d.done(), x: 0.78, y: 0.14, roll: 1 }, { g: load.done(), x: -0.22, y: 0.74, load: 1 }], 1.05);
    },
    mcv: () => {
      const b = tracks(P(), 1.4, 0.24, 0.28, 0.4).box(0, 0.16, 0, 1.36, 0.14, 0.62, C.dark).prof([[0.34, 0.3], [0.72, 0.3], [0.72, 0.5], [0.6, 0.74], [0.34, 0.74]], 0, 0.62, C.team, T1).box(0.665, 0.53, 0, 0.03, 0.18, 0.5, C.glass, { rz: 0.45, b: 0 }).box(-0.2, 0.3, 0, 0.98, 0.34, 0.7, C.team, T1).box(-0.2, 0.62, 0, 0.8, 0.08, 0.5, C.cream).box(-0.2, 0.42, 0.36, 0.9, 0.05, 0.02, C.black, { b: 0 }).box(-0.2, 0.42, -0.36, 0.9, 0.05, 0.02, C.black, { b: 0 })
        .box(-0.1, 0.72, 0.14, 1.0, 0.07, 0.07, C.brass).box(-0.1, 0.72, -0.14, 1.0, 0.07, 0.07, C.brass).each([-0.5, -0.25, 0, 0.25], (p, x) => p.box(x, 0.73, 0, 0.05, 0.05, 0.28, C.brass, { b: 0 })).box(-0.62, 0.68, 0, 0.16, 0.16, 0.4, C.dark);
      return def([{ g: b.done() }], 1.1);
    },
    gunship: () => {
      const b = P().prof([[-0.3, 0], [0.42, -0.02], [0.62, 0.08], [0.5, 0.24], [0.2, 0.36], [-0.28, 0.34], [-0.95, 0.24], [-0.95, 0.16]], 0, 0.32, C.team, { t: 1, b: 0.05 }).prof([[0.2, 0.18], [0.56, 0.12], [0.48, 0.26], [0.24, 0.36]], 0, 0.27, C.glass, { b: 0.03 })
        .prof([[-1.02, 0.18], [-0.82, 0.18], [-0.92, 0.52], [-1.06, 0.52]], 0, 0.05, C.team, { t: 1, b: 0.01 }).box(-0.04, 0.12, 0, 0.26, 0.05, 1.0, C.steel).each([-0.36, 0.36], (p, z) => { p.cyl(0.02, 0.06, z, 0.075, 0.075, 0.34, C.olive, { ax: 'x', s: 10 }); p.cyl(0.2, 0.06, z, 0.06, 0.05, 0.03, C.black, { ax: 'x', s: 10 }); }).box(-0.08, 0.34, 0, 0.36, 0.1, 0.2, C.dark).cyl(-0.05, 0.42, 0, 0.035, 0.03, 0.1, C.steel, { s: 6 }).cyl(0.52, -0.05, 0, 0.05, 0.05, 0.06, C.black, { s: 8 }).cyl(0.66, -0.03, 0, 0.018, 0.018, 0.22, C.black, { ax: 'x', s: 6 });
      const r = P(); for (let i = 0; i < 4; i++) r.box(Math.cos(i * 1.5708) * 0.42, 0, Math.sin(i * 1.5708) * 0.42, 0.84, 0.015, 0.07, C.black, { ry: -i * 1.5708, b: 0 });
      const tr = P(); for (let i = 0; i < 2; i++) tr.box(0, -0.15, 0, 0.05, 0.3, 0.012, C.black, { rz: i * 1.57, b: 0 });
      return def([{ g: b.done() }, { g: r.done(), y: 0.53, x: -0.05, spin: 32 }, { g: tr.done(), x: -0.97, y: 0.36, z: 0.05, roll: 40 }], 0.8, { muz: [[0.25, 0.06, 0.36], [0.25, 0.06, -0.36]] });
    },

    // ---- buildings (centre at origin, y = 0 is the ground, front is +z) ----
    hq: () => {
      const b = slab(3, 3).box(-0.25, 0.05, -0.35, 1.9, 0.95, 1.7, C.conc).box(-0.25, 0.95, -0.35, 1.98, 0.12, 1.78, C.team, T1).box(-0.55, 1.05, -0.5, 1.0, 0.55, 1.0, C.conc).box(-0.55, 1.58, -0.5, 1.08, 0.1, 1.08, C.team, T1).box(-0.55, 1.22, 0.01, 0.8, 0.2, 0.03, C.glass, { g: 0.25, b: 0 }).box(-0.04, 1.22, -0.5, 0.03, 0.2, 0.8, C.glass, { g: 0.25, b: 0 })
        .box(-0.45, 0.05, 0.52, 1.0, 0.66, 0.06, C.dark).each([0.12, 0.26, 0.4, 0.54], (p, y) => p.box(-0.45, y, 0.555, 0.94, 0.05, 0.03, C.steel, { b: 0 })).box(-0.45, 0.72, 0.62, 1.12, 0.07, 0.24, C.brass)
        .each([-1.1, 0.3], (p, x) => p.box(x, 0.05, 0.54, 0.1, 0.9, 0.1, C.conc2)).box(1.05, 0.05, -0.5, 0.55, 0.5, 1.1, C.steel).each([-0.85, -0.5, -0.15], (p, z) => p.cyl(1.05, 0.55, z, 0.13, 0.11, 0.18, C.dark, { s: 10 }))
        .box(0.4, 1.07, -0.9, 0.3, 0.2, 0.4, C.dark).box(0.42, 1.07, -0.2, 0.36, 0.14, 0.36, C.steel).cyl(-0.85, 1.65, -0.75, 0.03, 0.015, 0.8, C.dark, { s: 6 }).sph(-0.85, 2.45, -0.75, 0.04, C.red, { g: 1, s: 6, v: 4 }).box(0.95, 0.05, 0.75, 0.5, 0.25, 0.4, C.wood).box(1.05, 0.3, 0.7, 0.3, 0.18, 0.3, C.olive);
      const cr = P().cyl(0, 0, 0, 0.1, 0.08, 0.95, C.brass, { s: 8 }).box(0.42, 0.9, 0, 1.35, 0.09, 0.11, C.brass).box(-0.3, 0.8, 0, 0.26, 0.24, 0.2, C.dark).cyl(1.0, 0.5, 0, 0.008, 0.008, 0.42, C.black, { s: 4 }).box(1.0, 0.42, 0, 0.09, 0.09, 0.09, C.dark);
      return def([{ g: b.done() }, { g: cr.done(), x: 0.95, y: 0.95, z: 0.1, sway: 1 }], 2.3, { vents: [[1.05, 0.8, -0.5]] });
    },
    power: () => {
      const b = slab(2, 2).box(-0.32, 0.05, 0.25, 1.0, 0.5, 0.95, C.conc).box(-0.32, 0.54, 0.25, 1.06, 0.08, 1.0, C.team, T1).box(-0.32, 0.18, 0.735, 0.8, 0.16, 0.03, C.brass, { g: 0.7, b: 0 }).cyl(-0.32, 0.6, 0.25, 0.27, 0.27, 0.1, C.dark);
      const tower = (x, z, s) => { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2((0.4 - 0.15 * Math.sin(t * 2.2)) * s, t * 1.35 * s)); } pts.push(new THREE.Vector2(0.2 * s, 1.3 * s)); b.add(new THREE.LatheGeometry(pts, 18), x, 0.05, z, C.conc); b.cyl(x, 1.13 * s, z, 0.28 * s, 0.295 * s, 0.12 * s, C.team, { t: 1, s: 18, open: 1 }); };
      tower(0.48, -0.42, 1); tower(-0.42, -0.52, 0.8); b.box(0.6, 0.05, 0.5, 0.35, 0.3, 0.6, C.steel).each([0.32, 0.5, 0.68], (p, z) => p.cyl(0.6, 0.35, z, 0.05, 0.035, 0.24, C.cream, { s: 8 })).cyl(0.1, 0.25, -0.2, 0.06, 0.06, 0.7, C.rust, { ax: 'z', s: 8 });
      const f = P(); for (let i = 0; i < 4; i++) f.box(Math.cos(i * 1.5708) * 0.12, 0, Math.sin(i * 1.5708) * 0.12, 0.22, 0.02, 0.09, C.steel, { ry: -i * 1.5708, b: 0 });
      return def([{ g: b.done() }, { g: f.done(), x: -0.32, y: 0.71, z: 0.25, spin: 7 }], 1.7, { smoke: [[0.48, 1.45, -0.42], [-0.42, 1.2, -0.52]] });
    },
    barracks: () => {
      const b = slab(2, 2), arch = (x, z, w, d, r) => { const s = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; s.push([Math.cos(a) * r, Math.sin(a) * r * 0.95]); } b.prof(s, 0, d, C.team, { x, y: 0.12, t: 1, b: 0.02, z }); };
      arch(-0.42, 0, 0, 1.5, 0.46); b.box(-0.42, 0.05, 0.76, 0.72, 0.3, 0.05, C.cream).box(-0.42, 0.05, 0.8, 0.26, 0.34, 0.05, C.dark).each([-0.5, -0.15, 0.2, 0.55], (p, z) => p.box(-0.42, 0.555, z, 0.3, 0.05, 0.07, C.cream, { b: 0 }))
        .box(0.5, 0.05, -0.35, 0.72, 0.62, 0.95, C.cream).prof([[-0.42, 0], [0.42, 0], [0, 0.26]], -0.35, 1.05, C.team, { x: 0.5, y: 0.66, t: 1, b: 0.01 }).box(0.5, 0.3, 0.135, 0.42, 0.16, 0.03, C.glass, { g: 0.4, b: 0 }).each([-0.65, -0.35, -0.05], (p, z) => p.box(0.87, 0.3, z, 0.03, 0.16, 0.18, C.glass, { g: 0.4, b: 0 }));
      for (let i = 0; i < 5; i++) b.box(0.3 + i * 0.13, 0.05, 0.82, 0.12, 0.09, 0.1, C.sand); for (let i = 0; i < 4; i++) b.box(0.36 + i * 0.13, 0.13, 0.82, 0.12, 0.08, 0.1, C.sand);
      b.cyl(0.78, 0.05, 0.45, 0.02, 0.015, 1.25, C.steel, { s: 6 });
      const fl = P().box(0.19, 0, 0, 0.38, 0.24, 0.015, C.team, { t: 1, b: 0 });
      return def([{ g: b.done() }, { g: fl.done(), x: 0.79, y: 1.02, z: 0.45, flag: 1 }], 1.35);
    },
    refinery: () => {
      const b = slab(3, 3).box(-0.7, 0.05, -0.55, 1.2, 1.0, 1.3, C.conc).box(-0.7, 1.03, -0.55, 1.28, 0.1, 1.38, C.team, T1).box(-0.7, 0.45, 0.12, 0.9, 0.2, 0.03, C.glass, { g: 0.35, b: 0 });
      for (const [x, z, r, h] of [[0.4, -0.85, 0.36, 1.35], [1.05, -0.45, 0.32, 1.1]]) { b.cyl(x, 0.05, z, r, r, h, C.steel, { s: 16 }).cyl(x, h * 0.55, z, r + 0.015, r + 0.015, 0.16, C.team, { t: 1, s: 16 }).add(new THREE.SphereGeometry(r, 16, 5, 0, 6.3, 0, 1.571).scale(1, 0.5, 1), x, h + 0.05, z, C.cream); b.ring(x, h + 0.03, z, r + 0.02, 0.02, C.dark); }
      b.cyl(-1.05, 1.1, -0.9, 0.12, 0.09, 1.0, C.rust, { s: 10 }).cyl(-1.05, 1.9, -0.9, 0.105, 0.1, 0.12, C.team, { t: 1, s: 10 }).cyl(-0.7, 1.1, -0.95, 0.1, 0.08, 0.75, C.rust, { s: 10 })
        .cyl(0.72, 1.0, -0.65, 0.045, 0.045, 0.8, C.brass, { ax: 'x', s: 8 }).box(0, 0.05, 1.02, 1.5, 0.14, 0.75, C.dark).each([-0.55, -0.2, 0.15, 0.5], (p, x) => p.box(x, 0.18, 1.02, 0.12, 0.03, 0.7, C.brass, { b: 0 })).box(-0.86, 0.05, 1.0, 0.18, 0.62, 0.8, C.conc2).box(0.86, 0.05, 1.0, 0.18, 0.62, 0.8, C.conc2).box(0, 0.66, 0.78, 1.95, 0.12, 0.3, C.team, T1)
        .prof([[-0.1, 0], [0.1, 0], [0.1, 0.12], [-0.1, 0.12]], 0, 0.95, C.steel, { x: 0.3, y: 0.72, rx: -0.6, b: 0.01, z: 0 }).box(1.12, 0.05, 0.5, 0.4, 0.3, 0.5, C.olive);
      return def([{ g: b.done() }], 2.1, { smoke: [[-1.05, 2.1, -0.9], [-0.7, 1.85, -0.95]] });
    },
    factory: () => {
      const b = slab(3, 3).box(0, 0.05, -0.2, 2.6, 0.85, 2.1, C.conc);
      for (let i = 0; i < 4; i++) { const x = -0.98 + i * 0.65; b.prof([[-0.33, 0], [0.33, 0], [0.2, 0.42], [0.1, 0.42]], -0.2, 2.16, C.team, { x, y: 0.88, t: 1, b: 0.015 }).box(x + 0.27, 0.99, -0.2, 0.02, 0.26, 1.85, C.glass, { rz: 0.3, g: 0.45, b: 0 }); }
      b.box(0, 0.05, 0.86, 1.5, 0.74, 0.06, C.black, { b: 0 }).box(-0.86, 0.05, 0.95, 0.18, 0.9, 0.3, C.steel).box(0.86, 0.05, 0.95, 0.18, 0.9, 0.3, C.steel).box(0, 0.8, 0.95, 1.9, 0.16, 0.3, C.team, T1).each([-0.6, -0.3, 0, 0.3, 0.6], (p, x) => p.box(x, 0.84, 1.105, 0.13, 0.07, 0.02, x % 0.6 ? C.black : C.brass, { b: 0 }))
        .box(0, 0.04, 1.2, 1.4, 0.03, 0.44, C.dark, { b: 0 }).each([-0.62, 0.62], (p, x) => p.box(x, 0.05, 1.2, 0.06, 0.03, 0.44, C.brass, { b: 0 })).cyl(-1.08, 0.9, -1.0, 0.12, 0.09, 0.95, C.rust, { s: 10 }).cyl(1.2, 0.05, 0.9, 0.12, 0.12, 0.3, C.red, { s: 10 }).cyl(1.2, 0.05, 1.18, 0.12, 0.12, 0.3, C.olive, { s: 10 }).box(-1.2, 0.05, 1.0, 0.3, 0.24, 0.4, C.wood);
      return def([{ g: b.done() }], 1.7, { smoke: [[-1.08, 1.9, -1.0]] });
    },
    radar: () => {
      const b = slab(2, 2).box(-0.05, 0.05, 0.1, 1.45, 0.55, 1.25, C.conc).box(-0.05, 0.59, 0.1, 1.52, 0.09, 1.32, C.team, T1).box(-0.05, 0.28, 0.735, 1.1, 0.16, 0.03, C.glass, { g: 0.5, b: 0 }).cyl(-0.05, 0.66, 0, 0.34, 0.24, 0.5, C.steel).box(0.6, 0.05, -0.7, 0.4, 0.4, 0.35, C.dark).cyl(0.72, 0.05, 0.75, 0.03, 0.015, 1.5, C.steel, { s: 6 }).sph(0.72, 1.55, 0.75, 0.035, C.red, { g: 1, s: 6, v: 4 }).each([0.5, 0.8, 1.1], (p, y) => p.box(0.72, y, 0.75, 0.24, 0.015, 0.02, C.steel, { b: 0 }));
      const dish = P().box(0, 0, 0, 0.3, 0.14, 0.4, C.dark), pts = []; for (let i = 0; i <= 7; i++) { const r = i / 7 * 0.72; pts.push(new THREE.Vector2(Math.max(r, 0.001), r * r * 0.55)); } for (let i = 7; i >= 0; i--) { const r = i / 7 * 0.7; pts.push(new THREE.Vector2(Math.max(r, 0.001), r * r * 0.55 + 0.03)); }
      const lg = new THREE.LatheGeometry(pts, 22); dish.add(lg, 0.1, 0.42, 0, C.cream, { rz: -1.05 }).cyl(0.42, 0.62, 0, 0.018, 0.018, 0.5, C.dark, { ax: 'x', s: 5, rz: 0.5 }).sph(0.62, 0.74, 0, 0.055, C.red, { g: 0.8, s: 8, v: 6 }).box(-0.05, 0.12, 0, 0.1, 0.34, 0.14, C.steel).ring(0.1 + 0.27 * 0.87, 0.42 + 0.27 * 0.5, 0, 0.72, 0.022, C.team, { t: 1, s: 22, rz: -1.05 });
      return def([{ g: b.done() }, { g: dish.done(), x: -0.05, y: 1.16, spin: 0.8 }], 2.1);
    },
    lab: () => {
      const b = slab(3, 2).box(-0.75, 0.05, 0, 1.2, 0.75, 1.5, C.conc).box(-0.75, 0.79, 0, 1.28, 0.1, 1.58, C.team, T1).each([-0.5, 0, 0.5], (p, z) => p.box(-0.75, 0.89, z, 0.8, 0.1, 0.22, C.glass, { g: 0.6 })).box(-0.75, 0.3, 0.76, 0.9, 0.2, 0.03, C.glass, { g: 0.4, b: 0 }).cyl(0.65, 0.05, 0, 0.72, 0.72, 0.4, C.conc, { s: 20 }).ring(0.65, 0.45, 0, 0.71, 0.045, C.team, { t: 1, s: 24 }).sph(0.65, 0.45, 0, 0.64, C.cream, { half: 1, s: 20, v: 7 }).cyl(0.65, 1.05, 0, 0.1, 0.05, 0.5, C.steel, { s: 8 }).sph(0.65, 1.6, 0, 0.09, 0x7fe3d8, { g: 1, s: 10 }).box(-0.05, 0.12, 0, 0.3, 0.3, 0.4, C.dark);
      const r = P().ring(0, 0, 0, 0.34, 0.025, C.brass, { s: 20 }).ring(0, 0.16, 0, 0.24, 0.02, C.brass, { s: 18 });
      return def([{ g: b.done() }, { g: r.done(), x: 0.65, y: 1.22, tilt: 1 }], 1.9);
    },
    airpad: () => {
      const b = slab(3, 2).box(-0.4, 0.05, 0.05, 1.9, 0.08, 1.7, C.dark).ring(-0.4, 0.14, 0.05, 0.6, 0.03, C.cream, { s: 28 }).box(-0.6, 0.13, 0.05, 0.1, 0.02, 0.6, C.cream, { b: 0 }).box(-0.2, 0.13, 0.05, 0.1, 0.02, 0.6, C.cream, { b: 0 }).box(-0.4, 0.13, 0.05, 0.4, 0.02, 0.1, C.cream, { b: 0 }).each([[-1.28, -0.75], [-1.28, 0.85], [0.48, -0.75], [0.48, 0.85]], (p, a) => p.cyl(a[0], 0.13, a[1], 0.05, 0.05, 0.05, C.brass, { g: 1, s: 8 }))
        .box(1.0, 0.05, -0.35, 0.62, 1.05, 0.7, C.conc).box(1.0, 0.5, -0.35, 0.65, 0.12, 0.73, C.team, T1).prof([[-0.36, 0], [0.36, 0], [0.44, 0.3], [-0.44, 0.3]], -0.35, 0.88, C.glass, { x: 1.0, y: 1.08, b: 0.02, g: 0.35 }).box(1.0, 1.38, -0.35, 1.0, 0.09, 1.0, C.team, T1).cyl(1.25, 1.45, -0.6, 0.02, 0.01, 0.5, C.dark, { s: 5 }).cyl(1.0, 0.22, 0.6, 0.18, 0.18, 0.62, C.olive, { ax: 'x', s: 12 });
      return def([{ g: b.done() }], 1.9);
    },
    bunker: () => {
      const b = P().box(0, -0.1, 0, 0.92, 0.14, 0.92, C.conc2).cyl(0, 0.03, 0, 0.46, 0.38, 0.34, C.conc, { s: 8 }).cyl(0, 0.35, 0, 0.42, 0.34, 0.1, C.team, { t: 1, s: 8 }); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; b.box(Math.cos(a) * 0.44, 0.03, Math.sin(a) * 0.44, 0.13, 0.11, 0.26, C.sand, { ry: -a }); }
      const t = P().box(0.02, 0, 0, 0.36, 0.13, 0.4, C.dark).each([-0.09, 0.09], (p, z) => p.cyl(0.32, 0.07, z, 0.026, 0.022, 0.4, C.black, { ax: 'x', s: 6 })).box(-0.05, 0.12, 0, 0.22, 0.05, 0.3, C.team, T1);
      return def([{ g: b.done() }, { g: t.done(), y: 0.43, turret: 1 }], 0.8, { muz: [[0.55, 0.5, 0.09], [0.55, 0.5, -0.09]] });
    },
    turret: () => {
      const b = P().box(0, -0.1, 0, 0.92, 0.14, 0.92, C.conc2).cyl(0, 0.03, 0, 0.44, 0.36, 0.36, C.conc, { s: 14 }).cyl(0, 0.37, 0, 0.32, 0.32, 0.05, C.dark, { s: 14 });
      const t = P().prof([[-0.32, 0], [0.24, 0], [0.32, 0.1], [0.12, 0.26], [-0.24, 0.26], [-0.36, 0.14]], 0, 0.46, C.team, { t: 1, b: 0.045 }).box(0.29, 0.05, 0, 0.12, 0.16, 0.2, C.steel).cyl(-0.05, 0.25, 0.1, 0.08, 0.07, 0.05, C.dark);
      const g = P().cyl(0.4, 0, 0, 0.055, 0.045, 0.74, C.steel, { ax: 'x', s: 10 }).cyl(0.74, 0, 0, 0.075, 0.075, 0.13, C.dark, { ax: 'x', s: 10 });
      return def([{ g: b.done() }, { g: t.done(), y: 0.41, turret: 1 }, { g: g.done(), y: 0.54, x: 0.22, turret: 1, recoil: 0.16 }], 1.0, { muz: [[1.08, 0.54, 0]] });
    },
    sam: () => {
      const b = P().box(0, -0.1, 0, 0.92, 0.14, 0.92, C.conc2).cyl(0, 0.03, 0, 0.42, 0.34, 0.2, C.conc, { s: 8 });
      const t = P().cyl(0, 0, 0, 0.2, 0.14, 0.2, C.dark).box(0, 0.17, 0, 0.3, 0.1, 0.5, C.steel);
      for (const y of [0.3, 0.46]) for (const z of [-0.15, 0.15]) t.box(0.02, y - 0.06, z, 0.6, 0.14, 0.17, C.team, { t: 1, rz: 0.5 }).cyl(0.31, y + 0.18, z, 0.05, 0.005, 0.12, C.red, { ax: 'x', s: 8, rz: 0.5 });
      return def([{ g: b.done() }, { g: t.done(), y: 0.22, turret: 1 }], 1.1, { muz: [[0.35, 0.8, 0.15], [0.35, 0.8, -0.15]] });
    },
    arc: () => {
      const b = P().box(0, -0.1, 0, 0.92, 0.14, 0.92, C.conc2).cyl(0, 0.03, 0, 0.38, 0.3, 0.26, C.team, { t: 1, s: 8 }).cyl(0, 0.28, 0, 0.17, 0.1, 1.05, C.dark, { s: 10 }).each([0.42, 0.6, 0.78, 0.96, 1.14], (p, y) => p.ring(0, y, 0, 0.25 - y * 0.08, 0.04, C.brass, { s: 14 })).each([0, 1, 2, 3], (p, i) => p.box(Math.cos(i * 1.571 + 0.785) * 0.32, 0.05, Math.sin(i * 1.571 + 0.785) * 0.32, 0.1, 0.42, 0.1, C.steel, { ry: -(i * 1.571 + 0.785) })).ring(0, 1.36, 0, 0.2, 0.035, C.team, { t: 1, s: 16 });
      const o = P().sph(0, 0, 0, 0.15, 0xbfeaff, { g: 1, s: 12, v: 8 });
      return def([{ g: b.done() }, { g: o.done(), y: 1.42, pulse: 1 }], 1.75, { muz: [[0, 1.45, 0]] });
    },
    silo: () => {
      const b = slab(2, 2).cyl(-0.12, 0.05, -0.12, 0.78, 0.7, 0.34, C.conc, { s: 20 }).ring(-0.12, 0.4, -0.12, 0.56, 0.06, C.team, { t: 1, s: 24 }).cyl(-0.12, 0.39, -0.12, 0.5, 0.5, 0.02, C.black, { s: 20 }).box(0.62, 0.05, 0.6, 0.55, 0.42, 0.5, C.conc).box(0.62, 0.46, 0.6, 0.6, 0.07, 0.55, C.team, T1).box(0.62, 0.22, 0.86, 0.36, 0.12, 0.02, C.glass, { g: 0.5, b: 0 }).each([[-0.8, 0.7], [0.75, -0.75]], (p, a) => p.cyl(a[0], 0.05, a[1], 0.05, 0.04, 0.7, C.brass, { s: 8 })).each([[-0.8, 0.7], [0.75, -0.75]], (p, a) => p.sph(a[0], 0.78, a[1], 0.06, C.red, { g: 1, s: 8, v: 6 }));
      const m = P().cyl(0, 0, 0, 0.24, 0.24, 0.6, C.cream, { s: 14 }).cyl(0, 0.6, 0, 0.24, 0.02, 0.5, C.red, { s: 14 }).cyl(0, 0.34, 0, 0.25, 0.25, 0.08, C.team, { t: 1, s: 14 });
      return def([{ g: b.done() }, { g: m.done(), x: -0.12, y: -0.7, z: -0.12, missile: 1 }], 1.3);
    },
    derrick: () => {
      const b = slab(2, 2).box(0.1, 0.05, 0, 1.3, 0.1, 0.5, C.dark).box(-0.42, 0.12, 0, 0.42, 0.34, 0.44, C.rust).cyl(-0.72, 0.05, 0.62, 0.24, 0.24, 0.5, C.team, { t: 1, s: 14 }).cyl(-0.12, 0.05, 0.68, 0.2, 0.2, 0.4, C.cream, { s: 14 }).cyl(0.75, 0.05, 0, 0.09, 0.07, 0.3, C.steel, { s: 8 }).box(0.1, 0.12, 0.13, 0.09, 0.95, 0.06, C.wood, { rx: 0.12 }).box(0.1, 0.12, -0.13, 0.09, 0.95, 0.06, C.wood, { rx: -0.12 }).cyl(0.6, 0.05, -0.68, 0.012, 0.012, 1.1, C.steel, { s: 5 }).box(0.76, 0.95, -0.68, 0.32, 0.2, 0.015, C.team, { t: 1, b: 0 });
      const n = P().box(0, 0, 0, 1.3, 0.1, 0.12, C.brass).prof([[0, -0.26], [0.14, -0.2], [0.2, 0.05], [0.14, 0.3], [0, 0.3]], 0, 0.14, C.brass, { x: 0.58, b: 0.01 }).box(-0.62, -0.14, 0, 0.2, 0.36, 0.24, C.dark).cyl(0.72, -0.75, 0, 0.012, 0.012, 0.7, C.black, { s: 4 });
      return def([{ g: b.done() }, { g: n.done(), x: 0.05, y: 1.06, nod: 1 }], 1.6);
    },
  };

  // ---- scenery ----
  function pine(snow) {
    const p = P().cyl(0, 0, 0, 0.06, 0.04, 0.35, 0x5a412c, { s: 6 }), g = snow ? [0x47685a, 0x6f8f84, 0xdfe9ea] : [0x24402a, 0x2e4d30, 0x3a5a38];
    [[0.2, 0.42, 0.55], [0.5, 0.33, 0.5], [0.8, 0.22, 0.45]].forEach((l, i) => { p.cyl(0, l[0], 0, l[1], 0.02, l[2], g[i], { s: 8, ry: i }); if (snow) p.cyl(0, l[0] + l[2] * 0.35, 0, l[1] * 0.66, 0.02, l[2] * 0.68, 0xeef4f5, { s: 8, ry: i }); }); return p.done();
  }
  function leafy(a, b) {
    const p = P().cyl(0, 0, 0, 0.07, 0.05, 0.5, 0x6a4c30, { s: 6 });
    [[0, 0.72, 0, 0.36, a], [0.2, 0.6, 0.12, 0.25, b], [-0.2, 0.62, 0.08, 0.26, a], [0.02, 0.62, -0.2, 0.27, b], [0.05, 0.95, 0.02, 0.24, b]].forEach(q => p.add(new THREE.IcosahedronGeometry(q[3], 1), q[0], q[1], q[2], q[4])); return p.done();
  }
  function cactus() { const g = 0x5f7d48; return P().cyl(0, 0, 0, 0.09, 0.08, 0.8, g, { s: 8 }).sph(0, 0.8, 0, 0.08, g, { s: 8, v: 5 }).cyl(0.13, 0.35, 0, 0.055, 0.055, 0.2, g, { ax: 'x', s: 7 }).cyl(0.23, 0.33, 0, 0.055, 0.05, 0.3, g, { s: 7 }).cyl(-0.12, 0.5, 0, 0.05, 0.05, 0.18, g, { ax: 'x', s: 7 }).cyl(-0.21, 0.48, 0, 0.05, 0.045, 0.22, g, { s: 7 }).done(); }
  function tuft(theme) { // a few blades of grass, or dry scrub
    const g = new THREE.BufferGeometry(), p = [], n = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.05 + i * 0.012, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.13 + (i % 3) * 0.045, c = Math.cos(a + 1.3) * 0.018, s = Math.sin(a + 1.3) * 0.018; p.push(x - c, 0, z - s, x + c, 0, z + s, x * 2.1, h, z * 2.1); for (let k = 0; k < 3; k++) n.push(0, 1, 0); p.push(x + c, 0, z + s, x - c, 0, z - s, x * 2.1, h, z * 2.1); for (let k = 0; k < 3; k++) n.push(0, 1, 0); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return P().add(g, 0, 0, 0, theme === 'desert' ? 0x9a7f4c : theme === 'snow' ? 0x8a8468 : 0x77803c).done(true);
  }
  function pebble(c) { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(1, 0.6, 0.8); return P().add(g, 0, 0.2, 0, c).done(true); }
  function boulder(c, k) { const g = new THREE.IcosahedronGeometry(0.42, 1), a = g.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const h = Math.sin(a[i] * 9 + k) * Math.cos(a[i + 2] * 11 + k * 2) * 0.12 + 0.95; a[i] *= h; a[i + 1] *= h * 0.8; a[i + 2] *= h; } g.computeVertexNormals(); return P().add(g, 0, 0.16, 0, c).done(); }
  function crystal(gem) {
    const cs = gem ? [0x36c3b4, 0x6fe3d2, 0x2a9bb0] : [0xe0a52c, 0xf2c75a, 0xb87a1c], p = P();
    [[0, 0, 0.13, 0.5, 0, 0], [0.2, 0.1, 0.1, 0.34, 0.35, -0.4], [-0.2, 0.08, 0.1, 0.36, 0.3, 0.45], [0.06, -0.22, 0.09, 0.3, -0.5, 0], [-0.12, 0.26, 0.08, 0.24, 0.5, 0.2], [0.26, -0.16, 0.07, 0.22, -0.4, -0.5]].forEach((q, i) => { p.cyl(q[0], -0.03, q[1], q[2] * 0.8, q[2], q[3] * 0.7, cs[i % 3], { s: 5, rx: q[4], rz: q[5], g: gem ? 0.35 : 0.14 }); const v = new THREE.Vector3(0, q[3] * 0.7, 0).applyEuler(new THREE.Euler(q[4], 0, q[5])); p.cyl(q[0] + v.x, v.y - 0.03, q[1] + v.z, q[2], 0.004, q[3] * 0.4, cs[(i + 1) % 3], { s: 5, rx: q[4], rz: q[5], g: gem ? 0.35 : 0.14 }); }); return p.done();
  }
  function house(k, snow) {
    const wall = [0xd8c9a6, 0xb9a083, 0xcab79c][k], roof = snow ? 0xe9eff0 : [0x9c4a35, 0x5d6b70, 0x7d5a3c][k], p = P();
    if (k === 1) { p.box(0, -0.1, 0, 1.4, 1.0, 1.5, wall).prof([[-0.85, 0], [0.85, 0], [0, 0.6]], 0, 1.7, roof, { y: 0.88, b: 0.02 }).box(0.55, 0.9, -0.4, 0.2, 0.75, 0.2, C.rust).box(0, 0, 0.76, 0.3, 0.5, 0.03, C.wood, { b: 0 }); for (const x of [-0.45, 0.45]) p.box(x, 0.35, 0.76, 0.24, 0.26, 0.03, C.glass, { b: 0, g: 0.2 }); for (const z of [-0.4, 0.3]) for (const s of [-1, 1]) p.box(s * 0.705, 0.35, z, 0.03, 0.26, 0.24, C.glass, { b: 0, g: 0.2 }); }
    else if (k === 0) { p.box(-0.1, -0.1, 0.1, 1.5, 0.75, 1.0, wall).prof([[-0.6, 0], [0.6, 0], [0, 0.48]], 0, 1.66, roof, { x: -0.1, y: 0.63, ry: Math.PI / 2, b: 0.02 }).box(0.45, -0.1, -0.35, 0.6, 0.62, 0.8, wall).box(0.45, 0.5, -0.4, 0.7, 0.08, 0.9, roof).box(-0.5, 0.7, -0.1, 0.18, 0.55, 0.18, C.rust); for (const x of [-0.6, -0.1, 0.4]) p.box(x, 0.22, 0.61, 0.2, 0.22, 0.03, C.glass, { b: 0, g: 0.2 }); }
    else { p.box(0, -0.1, 0, 1.0, 1.35, 1.0, wall).cyl(0, 1.24, 0, 0.78, 0.02, 0.55, roof, { s: 4, ry: 0.785 }).box(0.55, -0.1, 0.4, 0.6, 0.55, 0.7, wall).box(0.58, 0.44, 0.4, 0.7, 0.07, 0.8, roof); for (const y of [0.3, 0.8]) for (const x of [-0.25, 0.2]) p.box(x, y, 0.51, 0.18, 0.24, 0.03, C.glass, { b: 0, g: 0.2 }); }
    return p.done();
  }
  function bridge(len, w) {
    const p = P().box(0, -0.12, 0, len, 0.16, w, C.conc2).box(0, 0.03, 0, len, 0.03, w * 0.82, 0x6d675c, { b: 0 }); for (const s of [-1, 1]) { p.box(0, 0.04, s * (w / 2 - 0.1), len, 0.16, 0.14, C.conc); for (let i = 0; i <= 6; i++) p.box(-len / 2 + 0.1 + i * (len - 0.2) / 6, 0.04, s * (w / 2 - 0.1), 0.18, 0.32, 0.2, C.conc); for (const x of [-len / 4, 0, len / 4]) p.box(x, -1.3, s * w * 0.3, 0.4, 1.2, 0.5, C.conc2); }
    return p.done();
  }
  const shell = () => P().cyl(0, 0, 0, 0.04, 0.015, 0.24, C.brass, { ax: 'x', s: 6, g: 1 }).done();
  const missile = () => P().cyl(0, 0, 0, 0.045, 0.045, 0.3, C.cream, { ax: 'x', s: 8 }).cyl(0.19, 0, 0, 0.045, 0.005, 0.1, C.red, { ax: 'x', s: 8 }).box(-0.13, -0.09, 0, 0.09, 0.18, 0.012, C.dark, { b: 0 }).box(-0.13, -0.006, 0, 0.09, 0.012, 0.18, C.dark, { b: 0 }).done();
  const nuke = () => P().cyl(0, -0.55, 0, 0.24, 0.24, 1.0, C.cream, { s: 14 }).cyl(0, 0.45, 0, 0.24, 0.02, 0.55, C.red, { s: 14 }).box(0, -0.6, 0, 0.72, 0.3, 0.03, C.dark, { b: 0 }).box(0, -0.6, 0, 0.03, 0.3, 0.72, C.dark, { b: 0 }).done();

  G.models = { make, pine, leafy, cactus, boulder, tuft, pebble, crystal, house, bridge, shell, missile, nuke, C };
})(globalThis.G = globalThis.G || {});
