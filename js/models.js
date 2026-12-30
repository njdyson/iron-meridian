// Every unit and building is built here from simple solids. Models face +x.
// Each model is a list of parts; a part is one merged geometry that the
// renderer draws instanced, so hundreds of units cost only a few draw calls.
(function (G) {
  const C = {
    steel: 0x7f8a8c, dark: 0x3c4245, black: 0x1e2122, olive: 0x7d8060, conc: 0xb4ad9c, conc2: 0x8f897b, cream: 0xe4d9bd,
    rust: 0x8d5a3b, brass: 0xc39a4a, wood: 0x7a5a3a, glass: 0x35525c, skin: 0xd9a47c, white: 0xf0ece0, red: 0xc23a26, sand: 0xb39d70, team: 0xdcdcdc,
    drab: 0x7a775c, drab2: 0x605e47, trouser: 0x736950, web: 0x565640, glove: 0x3a3128,
  };

  // The close-up versions of the models come from the same recipes with HI set: rounder shapes, rivets, faces, fingers.
  // The far versions (LO) drop what would be smaller than a few pixels: tiny parts, bevels on small boxes, extra sides on round things.
  let HI = 0, LO = 0;
  const sides = n => HI ? Math.ceil(n * 1.6) : LO ? Math.max(5, Math.round(n * 0.5)) : n;
  const RIVETED = new Set([0x7a775c, 0x605e47, 0x7f8a8c, 0x3c4245, 0x8fa3a6, 0x66777b]); // painted or bare metal
  class Part {
    constructor() { this.p = []; this.n = []; this.c = []; this.m = []; }
    // o: {t: team colour 0..1, g: glow 0..1, rx, ry, rz}
    add(geo, x, y, z, col, o = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo, raw = o.edge ? g.attributes.normal.array.slice() : null, m = new THREE.Matrix4(), q = new THREE.Quaternion();
      q.setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0));
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)); g.applyMatrix4(m);
      const P = g.attributes.position.array, Nn = g.attributes.normal.array, c = new THREE.Color(col);
      for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(Nn[i]); }
      // Panes of glass are dark at the foot and catch the sky towards one upper corner. Everything else differs a little in shade from its neighbours, so that nothing looks stamped from one sheet.
      const pane = col === C.glass, k = o.t < 0 ? 1 : pane ? 0 : 1 + (((Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + this.p.length) * 43758.5) % 1) * 0.07); let lo = 0, up = 1, le = 0, wi = 1;
      if (pane) { let hi = -1e9, ri = -1e9; lo = le = 1e9; for (let i = 0; i < P.length; i += 3) { lo = Math.min(lo, P[i + 1]); hi = Math.max(hi, P[i + 1]); const s = P[i] + P[i + 2]; le = Math.min(le, s); ri = Math.max(ri, s); } up = hi - lo || 1; wi = ri - le || 1; }
      const tone = i => { if (!pane) return k; const v = (P[i * 3 + 1] - lo) / up, w = (P[i * 3] + P[i * 3 + 2] - le) / wi; return 0.42 + 1.1 * v * (0.35 + 0.95 * w); };
      for (let i = 0; i < P.length / 3; i++) { const z = raw ? Math.abs(raw[i * 3 + 2]) : 0, e = (z > 0.15 && z < 0.95 ? 1.5 : 1) * tone(i); this.c.push(c.r * e, c.g * e, c.b * e); // bevels catch the light, which draws a crisp line round every edge
        this.m.push(o.t || 0, (o.g || 0) * (pane ? 0.45 : 1), P[i * 3 + 1]); }
      return this;
    }
    // box with a bevelled edge; y is the bottom
    box(x, y, z, w, h, d, col, o = {}) {
      if (LO) { const [, m, l] = [w, h, d].sort((p, q) => p - q); if (l < 0.075 || (m < 0.05 && l < 0.3)) return this; if (m < 0.4) o = Object.assign({}, o, { b: 0 }); }
      const b = Math.min(o.b === undefined ? 0.025 : o.b, w / 3, h / 3, d / 3);
      let g;
      if (b < 0.008) g = new THREE.BoxGeometry(w, h, d);
      else {
        const s = new THREE.Shape(), a = w / 2 - b, e = h / 2 - b; s.moveTo(-a, -e); s.lineTo(a, -e); s.lineTo(a, e); s.lineTo(-a, e);
        g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: HI ? 2 : 1, steps: 1 }); g.translate(0, 0, -(d / 2 - b));
      }
      if (HI && RIVETED.has(col) && !o.rx && !o.ry && !o.rz && b > 0.008 && w > 0.18 && d > 0.09 && h > 0.03) { // rivets round the top edge
        const nx = Math.max(1, Math.round((w - 0.05) / 0.11)), nz = Math.max(1, Math.round((d - 0.05) / 0.11)), R = Math.min(0.011, d * 0.07), put = (X, Z) => this.add(new THREE.ConeGeometry(R * 1.15, R * 1.1, 5, 1, true), X, y + h + R * 0.5, Z, new THREE.Color(col).multiplyScalar(1.25));
        for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) put(x - w / 2 + b + 0.012 + i * (w - 2 * b - 0.024) / nx, z + s * (d / 2 - b - 0.01));
        for (let i = 1; i < nz; i++) for (const s of [-1, 1]) put(x + s * (w / 2 - b - 0.01), z - d / 2 + b + i * (d - 2 * b) / nz);
      }
      return this.add(g, x, y + h / 2, z, col, Object.assign({ edge: 1 }, o));
    }
    // side silhouette [[x,y],...] pulled out to a width along z
    prof(pts, z, w, col, o = {}) {
      const b = LO && w < 0.4 ? 0 : o.b === undefined ? 0.03 : o.b, s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
      const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: HI ? 2 : 1, steps: 1, curveSegments: 6 });
      g.translate(0, 0, -(w / 2 - b)); return this.add(g, o.x || 0, o.y || 0, z, col, Object.assign({ edge: 1 }, o));
    }
    cyl(x, y, z, r1, r2, h, col, o = {}) { // y axis, bottom at y; ax:'x'|'z' lays it down, centred
      if (LO && (Math.max(r1, r2) < 0.012 || Math.max(r1, r2, h / 2) < 0.03)) return this;
      const g = new THREE.CylinderGeometry(r2, r1, h, o.ry || o.s < 5 ? o.s : sides(o.s || 12), 1, !!o.open || (LO === 1 && Math.max(r1, r2) < 0.045 && h > 0.1));
      if (o.ax === 'x') g.rotateZ(-Math.PI / 2); else if (o.ax === 'z') g.rotateX(Math.PI / 2); else g.translate(0, h / 2, 0);
      return this.add(g, x, y, z, col, o);
    }
    sph(x, y, z, r, col, o = {}) { return this.add(new THREE.SphereGeometry(r, sides(o.s || 12), HI ? Math.ceil((o.v || 8) * 1.5) : LO ? Math.max(3, Math.round((o.v || 8) * 0.5)) : o.v || 8, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI), x, y, z, col, o); }
    ring(x, y, z, r, t, col, o = {}) { const g = new THREE.TorusGeometry(r, t, HI ? 10 : LO ? 4 : 6, HI ? (o.s || 18) * 2 : LO ? 10 : o.s || 18); g.rotateX(Math.PI / 2); return this.add(g, x, y, z, col, o); }
    bar(a, b, r1, r2, col, o = {}) { // a rod from point a to point b
      if (LO && Math.max(r1, r2) < 0.012) return this;
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), g = new THREE.CylinderGeometry(r2, r1, l, HI && !(o.s < 5) ? (o.s || 6) * 2 : LO ? Math.min(5, o.s || 6) : o.s || 6, 1, LO === 1); g.translate(0, l / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.add(g, a[0], a[1], a[2], col, o);
    }
    each(list, f) { list.forEach(v => f(this, v)); return this; }
    // Darken corners and undersides: put the shape in a coarse grid, then see how much open sky each vertex has.
    shade() {
      const P = this.p, n = P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], P[i]); hi[k] = Math.max(hi[k], P[i]); }
      const s = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 36 || 1, D = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / s) + 3), G3 = new Uint8Array(D[0] * D[1] * D[2]), at = (x, y, z) => { const a = (x - lo[0]) / s + 1 | 0, b = (y - lo[1]) / s + 1 | 0, c = (z - lo[2]) / s + 1 | 0; return a < 0 || b < 0 || c < 0 || a >= D[0] || b >= D[1] || c >= D[2] ? -1 : (c * D[1] + b) * D[0] + a; };
      for (let t = 0; t < n; t += 3) { const a = t * 3, e = Math.max(Math.hypot(P[a + 3] - P[a], P[a + 4] - P[a + 1], P[a + 5] - P[a + 2]), Math.hypot(P[a + 6] - P[a], P[a + 7] - P[a + 1], P[a + 8] - P[a + 2])), q = Math.min(60, Math.ceil(e / s * 1.3) + 1); for (let i = 0; i <= q; i++) for (let j = 0; j <= q - i; j++) { const u = i / q, v = j / q, w = 1 - u - v, k = at(P[a] * w + P[a + 3] * u + P[a + 6] * v, P[a + 1] * w + P[a + 4] * u + P[a + 7] * v, P[a + 2] * w + P[a + 5] * u + P[a + 8] * v); if (k >= 0) G3[k] = 1; } }
      const dirs = []; for (let i = 0; i < 18; i++) { const y = 1 - (i + 0.5) / 18 * 1.5, r = Math.sqrt(1 - y * y); dirs.push([Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r]); }
      for (let i = 0; i < n; i++) {
        if (this.m[i * 3 + 1] > 0) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = this.n[i * 3], b = this.n[i * 3 + 1], c = this.n[i * 3 + 2]; let o = 0, W = 0;
        for (const d of dirs) { const w = d[0] * a + d[1] * b + d[2] * c; if (w < 0.12) continue; W += w; for (let k = 2; k < 9; k++) { const Y = y + (b * 1.2 + d[1] * k) * s; if (lo[1] < 0.05 && Y < 0) { o += w * 0.7; break; } const g = at(x + (a * 1.2 + d[0] * k) * s, Y, z + (c * 1.2 + d[2] * k) * s); if (g < 0) break; if (G3[g]) { o += w * (1 - (k - 2) / 10); break; } } }
        let v = W ? 1 - 0.72 * o / W : 0.45; if (this.m[i * 3] < 0) v = 0.45 + 0.55 * v; // faces stay readable under a brim
        this.c[i * 3] *= v; this.c[i * 3 + 1] *= v * 0.985; this.c[i * 3 + 2] *= v * 0.96;
      }
    }
    done(flat) {
      if (!flat) this.shade();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMask', new THREE.Float32BufferAttribute(this.m, 3));
      return g;
    }
  }
  const P = () => new Part();
  const T1 = { t: 1 };
  const def = (parts, top, extra) => {
    for (const q of parts) if (q.y && q.g.attributes.aMask) { const a = q.g.attributes.aMask.array; for (let i = 2; i < a.length; i += 3) a[i] += q.y; } // mud reaches a height above the ground, not above the part
    return Object.assign({ parts, top }, extra);
  };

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
  // Soldiers: two-part legs that bend at the knee, a torso, and arms that carry the weapon low or bring it up to aim.
  // The view poses them (see View.model). Hips are 0.36 up; the arms turn about the shoulders, 0.2 above the hips.
  const HIP = 0.36, SEG = 0.17, CLOTH = -0.002; // a glow of a hair below nothing marks cloth, which the shader gives a weave and folds instead of chipped paint
  function soldier(torso, arms, o = {}) {
    if (torso.firm) for (let i = 0, [a, b] = torso.firm; i < torso.p.length / 3; i++) if (i < a || i >= b) torso.p[i * 3 + 1] = raised(torso.p[i * 3 + 1]);
    const thigh = () => P().bar([0, 0.02, 0], [0, -SEG, 0], 0.058, 0.043, C.trouser, { s: 7, g: CLOTH }).box(0.03, -SEG - 0.03, 0, 0.045, 0.06, 0.07, C.web, { b: 0 }).done();
    const shin = () => P().bar([0, 0.01, 0], [0, -0.1, 0], 0.045, 0.036, C.trouser, { s: 7, g: CLOTH }).box(0, -0.15, 0, 0.082, 0.09, 0.076, C.black, { b: 0.01 }).box(0.025, -SEG - 0.02, 0, 0.15, 0.055, 0.085, C.black, { b: 0.012 }).each(HI ? [0, 1, 2, 3] : [], (p, i) => p.bar([0.043 + (i > 1 ? 0 : 0.012 - i * 0.012), -0.145 + i * 0.022, -0.026], [0.043 + (i > 1 ? 0 : 0.012 - i * 0.012), -0.145 + i * 0.022, 0.026], 0.0035, 0.0035, C.sand, { s: 4 })).each(HI ? [-0.03, 0, 0.03, 0.06, 0.085] : [], (p, x) => p.box(x, -SEG - 0.027, 0, 0.014, 0.012, 0.088, 0x15130f, { b: 0 })).done();
    const T = thigh(), S = shin(), leg = (g, k, seg) => ({ g, y: seg ? HIP - SEG : HIP, z: k * 0.057, leg: k, seg });
    return def([leg(T, -1, 0), leg(S, -1, 1), leg(T.clone(), 1, 0), leg(S.clone(), 1, 1), { g: torso.done(), y: HIP, up: 1 }, { g: arms.done(), y: HIP + 0.2, arms: 1, carry: o.carry || [-0.5, 0.75] }], 0.82, Object.assign({ inf: 1 }, o));
  }
  // Up close a soldier gets a proper head. Hats sit low in the plain model, so soldier() lifts everything above the collar by LIFT to show the eyes; the head itself is
  // built at its final height and marked to stay put (p.firm). look: hair, beard (0 to 1, stubble to full), tash, glasses, paint
  const LIFT = 0.03, raised = y => { const t = Math.min(1, Math.max(0, (y - 0.252) / 0.033)); return y + LIFT * t * t * (3 - 2 * t); }, SKIN = { t: -1 }; // t -1: skin, which the shader keeps clean and gives each soldier's own shade
  function head(p, look) {
    const from = p.p.length / 3, g = new THREE.SphereGeometry(1, 26, 20), a = g.attributes.position, hair = look.hair || 0x3a2a1c, hc = new THREE.Color(hair), S = C.skin, dim = f => new THREE.Color(S).multiplyScalar(f), b = (v, w) => Math.exp(-v * v / (w * w));
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i), y = a.getY(i), z = a.getZ(i); const low = Math.max(0, -y), f = Math.max(0, x); let X = x * 0.06, Z = z * 0.051 * (1 - 0.26 * low * low);
      X += f * (0.006 * low - 0.008 * b(y - 0.1, 0.17) * b(Math.abs(z) - 0.38, 0.24) + 0.0035 * b(y - 0.36, 0.13) * b(z, 0.65) + 0.003 * b(y + 0.22, 0.2) * b(Math.abs(z) - 0.55, 0.2)); a.setXYZ(i, X, y * 0.066, Z); // sockets, brow, cheekbones and jaw
    }
    g.computeVertexNormals(); const at = p.c.length / 3; p.add(g, 0.006, 0.296, 0, S, SKIN);
    for (let i = at; i < p.c.length / 3; i++) { const x = p.p[i * 3], y = p.p[i * 3 + 1], z = Math.abs(p.p[i * 3 + 2]), beard = (look.beard || 0) * Math.min(1, Math.max(0, (0.282 + z * 0.35 - y) / 0.012)) * (x > -0.012 ? 1 : 0) * (y < 0.274 && y > 0.264 && z < 0.013 ? 0.2 : 1), back = x < -0.012 && y > 0.262 ? 1 : 0, w = Math.max(beard, back), red = 0.1 * b(z - 0.03, 0.012) * b(y - 0.284, 0.01) * (x > 0.03 ? 1 : 0), q = [hc.r, hc.g, hc.b]; for (let k = 0; k < 3; k++) p.c[i * 3 + k] = (p.c[i * 3 + k] * (1 - (k ? red * 1.6 : 0))) * (1 - w) + q[k] * w; }
    p.bar([0.0625, 0.304, 0], [0.0735, 0.2855, 0], 0.0048, 0.0072, S, { t: -1, s: 6 }).sph(0.0735, 0.2845, 0, 0.0078, S, { t: -1, s: 7, v: 5 }); // nose
    for (const s of [-1, 1]) {
      p.sph(0.0672, 0.2825, s * 0.0068, 0.005, dim(0.92), { t: -1, s: 5, v: 4 }).sph(0.0695, 0.2795, s * 0.005, 0.0021, 0x3a2018, { s: 4, v: 3 });
      p.sph(0.0508, 0.2995, s * 0.0205, 0.0098, 0xe9e3d8, { s: 8, v: 6 }).sph(0.0572, 0.2992, s * 0.0203, 0.0047, look.eyes || 0x4a3520, { s: 7, v: 5 }).sph(0.0602, 0.2992, s * 0.0203, 0.0023, 0x0c0a08, { s: 5, v: 4 }).sph(0.0608, 0.301, s * 0.0193, 0.0009, C.white, { s: 4, v: 3, g: 0.6 });
      p.bar([0.0615, 0.3052, s * 0.0115], [0.0545, 0.3045, s * 0.0305], 0.0036, 0.003, dim(0.8), { t: -1, s: 5 }).bar([0.0605, 0.2935, s * 0.012], [0.0545, 0.2945, s * 0.03], 0.0026, 0.0022, dim(0.85), { t: -1, s: 5 }); // eyelids
      p.bar([0.0668, 0.3118, s * 0.0085], [0.0595, 0.3128, s * 0.032], 0.0034, 0.0022, hair, { s: 5 }); // eyebrows
      p.add(new THREE.SphereGeometry(1, 9, 7).scale(0.0105, 0.0155, 0.0055), 0.001, 0.293, s * 0.0535, S, SKIN).add(new THREE.SphereGeometry(1, 6, 5).scale(0.0055, 0.0095, 0.002), 0.003, 0.294, s * 0.0585, dim(0.6), SKIN).box(-0.004 + 0.018, 0.293, s * 0.0492, 0.013, 0.03, 0.005, hair, { b: 0 }); // ears and sideburns
      p.bar([0.012, 0.322, s * 0.058], [0.02, 0.262, s * 0.047], 0.0036, 0.0036, C.web, { s: 5 }).bar([0.02, 0.262, s * 0.047], [0.046, 0.2345, 0], 0.0036, 0.0036, C.web, { s: 5 }); // chin strap
      if (look.paint) p.box(0.0605, 0.2845, s * 0.0305, 0.008, 0.0065, 0.02, 0x2c3320, { ry: s * 0.55, rz: 0.1, b: 0 }).box(0.057, 0.2735, s * 0.029, 0.008, 0.005, 0.018, 0x4d5636, { ry: s * 0.6, b: 0 });
      if (look.glasses) p.add(new THREE.TorusGeometry(0.0122, 0.0016, 5, 16).rotateY(Math.PI / 2), 0.0705, 0.2985, s * 0.0185, 0x26221e).bar([0.0705, 0.3, s * 0.031], [0.004, 0.301, s * 0.055], 0.0014, 0.0014, 0x26221e, { s: 4 });
    }
    if (look.glasses) p.bar([0.0745, 0.3005, -0.0065], [0.0745, 0.3005, 0.0065], 0.0015, 0.0015, 0x26221e, { s: 4 }); if (look.tash) p.each([-1, 1], (q, s) => q.bar([0.0685, 0.2755, 0], [0.0615, 0.2705, s * 0.0205], 0.0055, 0.0025, hair, { s: 6 }));
    p.bar([0.0605, 0.2695, -0.0135], [0.0655, 0.2705, 0], 0.0018, 0.0034, 0xa8604e, { t: -1, s: 5 }).bar([0.0655, 0.2705, 0], [0.0605, 0.2695, 0.0135], 0.0034, 0.0018, 0xa8604e, { t: -1, s: 5 }).bar([0.06, 0.2652, -0.0105], [0.0645, 0.2648, 0], 0.002, 0.004, 0xb06a57, { t: -1, s: 5 }).bar([0.0645, 0.2648, 0], [0.06, 0.2652, 0.0105], 0.004, 0.002, 0xb06a57, { t: -1, s: 5 }).bar([0.0652, 0.2677, -0.0135], [0.0652, 0.2677, 0.0135], 0.0012, 0.0012, 0x3d1c16, { s: 4 });
    p.firm = [from, p.p.length / 3]; return p;
  }
  function body(coat, k, helm, hk, look = {}) { // coat and helmet colours, each with how much team colour it takes, and what the face is like
    const near = p => { // what only shows close up: a face, a chin strap, pockets, buttons and pouches
      if (!HI) return p; const dk = c => new THREE.Color(c).multiplyScalar(0.72);
      for (const s of [-1, 1]) p.box(0.082, 0.14, s * 0.052, 0.022, 0.05, 0.055, coat, { t: k, b: 0.006, g: CLOTH }).box(0.0935, 0.178, s * 0.052, 0.006, 0.016, 0.058, dk(coat), { t: k, b: 0 }).box(0, 0.0, s * 0.108, 0.075, 0.055, 0.03, C.web, { b: 0.007 }).box(0, 0.043, s * 0.11, 0.078, 0.014, 0.033, C.drab2, { b: 0 }).bar([0.075, 0.05, s * 0.06], [0.05, 0.232, s * 0.07], 0.009, 0.009, C.web, { s: 5 });
      p.box(0.076, 0.032, 0, 0.012, 0.036, 0.042, C.brass, { b: 0.004 }).ring(0, 0.236, 0, 0.05, 0.012, dk(coat), { t: k, s: 9 });
      return head(p, look).each([0.075, 0.115, 0.155, 0.195], (q, y) => q.sph(0.088 - Math.abs(y - 0.15) * 0.25, y, 0, 0.0055, C.brass, { s: 4, v: 3 }));
    };
    return near(P()).box(0, -0.05, 0, 0.13, 0.09, 0.185, C.trouser, { b: 0.02, g: CLOTH }).box(0, 0.03, 0, 0.145, 0.045, 0.2, C.web, { b: 0 })
      .prof([[-0.07, 0.05], [0.065, 0.05], [0.09, 0.15], [0.06, 0.235], [-0.055, 0.235], [-0.08, 0.15]], 0, 0.21, coat, { t: k, b: 0.03, g: CLOTH })
      .each([-1, 1], (p, z) => p.sph(0, 0.2, z * 0.115, 0.056, coat, { t: k, s: 8, v: 5, g: CLOTH }))
      .cyl(0, 0.22, 0, 0.036, 0.034, 0.05, C.skin, { s: 6, t: -1 }).each(HI ? [] : [1], p => p.sph(0.008, 0.3, 0, 0.062, C.skin, { s: 8, v: 6, t: -1 }))
      .add(new THREE.SphereGeometry(0.084, 10, 5, 0, 6.29, 0, 1.65), -0.004, 0.312, 0, helm, { t: hk }).cyl(0.004, 0.298, 0, HI ? 0.091 : 0.096, 0.086, 0.018, helm, { s: 10, t: hk });
  }
  const sleeve = (p, a, b, c, coat, k) => HI > 1 ? arm1(p, a, b, c, coat, k) : p.bar(a, b, 0.043, 0.036, coat, { t: k, g: CLOTH }).bar(b, c, 0.036, 0.028, coat, { t: k, g: CLOTH }).sph(c[0], c[1], c[2], 0.032, C.glove, { s: 6, v: 4 }).each(HI ? [0, 1, 2, 3] : [], (q, i) => q.bar([c[0] - 0.018 + i * 0.013, c[1] + 0.016, c[2] + 0.018], [c[0] - 0.012 + i * 0.013, c[1] + 0.024, c[2] - 0.022], 0.0085, 0.007, C.glove, { s: 5 })).each(HI ? [0.82] : [], (q, t) => q.cyl(b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t - 0.008, b[2] + (c[2] - b[2]) * t, 0.034, 0.034, 0.014, coat, { t: k, g: CLOTH }));

  // Your own arm, a hand's breadth from your eyes: a sleeve that narrows and bunches up in folds, a buttoned cuff, and a gloved hand with fingers round whatever it holds
  function arm1(p, a, b, c, coat, k) {
    const A = new THREE.Vector3(a[0] - 0.22, a[1] - 0.2, a[2]), B = new THREE.Vector3(...b), E = new THREE.Vector3(...c), path = new THREE.QuadraticBezierCurve3(A, B.clone().multiplyScalar(1.5).addScaledVector(A, -0.25).addScaledVector(E, -0.25), E), r = G.map.valueNoise(5), L = 26, Q = 16, pos = [], ix = [], up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
    for (let i = 0; i <= L; i++) { const t = i / L * 0.86, o = path.getPoint(t), d = path.getTangent(t); X.crossVectors(d, up).normalize(); Y.crossVectors(X, d); const R = 0.047 - 0.019 * t; for (let j = 0; j <= Q; j++) { const g = j / Q * 6.2832, x = Math.cos(g), y = Math.sin(g), f = 1 + 0.16 * (r(i * 0.55 + 7 + x * 0.9, 5 + y * 0.9 + i * 0.12) - 0.5) + 0.05 * Math.sin(i * 1.9 + x * 1.7) * Math.exp(-(((t - 0.45) / 0.2) ** 2)); v.copy(o).addScaledVector(X, x * R * f).addScaledVector(Y, y * R * f); pos.push(v.x, v.y, v.z); } }
    for (let i = 0; i < L; i++) for (let j = 0; j < Q; j++) { const q = i * (Q + 1) + j; ix.push(q, q + 1, q + Q + 1, q + 1, q + Q + 2, q + Q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); const n = g.attributes.normal; if (n.getX(0) * (pos[0] - A.x) + n.getY(0) * (pos[1] - A.y) + n.getZ(0) * (pos[2] - A.z) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); } p.add(g, 0, 0, 0, coat, { t: k, g: CLOTH });
    const at = t => path.getPoint(t).toArray(), dk = new THREE.Color(coat).multiplyScalar(0.72); p.bar(at(0.8), at(0.88), 0.0325, 0.0315, dk, { t: k, s: 12, g: CLOTH }).bar(at(0.87), at(0.94), 0.0265, 0.029, 0x2b241c, { s: 12, g: CLOTH }); // the cuff, and the end of the glove
    p.add(new THREE.SphereGeometry(1, 12, 9).scale(0.036, 0.017, 0.029), c[0], c[1] - 0.004, c[2], 0x3a3026, { g: CLOTH }); for (let i = 0; i < 4; i++) { const x = c[0] - 0.026 + i * 0.0165, l = [1, 1.1, 1.05, 0.85][i], P0 = [x, c[1] + 0.002, c[2] + 0.021], P1 = [x + 0.002, c[1] + 0.022 * l, c[2] + 0.03], P2 = [x + 0.003, c[1] + 0.036 * l, c[2] + 0.017]; p.bar(P0, P1, 0.0088, 0.0082, 0x3a3026, { s: 8, g: CLOTH }).sph(P1[0], P1[1], P1[2], 0.0084, 0x453a2e, { s: 7, v: 5, g: CLOTH }).bar(P1, P2, 0.008, 0.0066, 0x3a3026, { s: 8, g: CLOTH }).sph(P2[0], P2[1], P2[2], 0.0066, 0x3a3026, { s: 7, v: 5, g: CLOTH }); }
    p.bar([c[0] - 0.02, c[1], c[2] - 0.016], [c[0] + 0.012, c[1] + 0.024, c[2] - 0.026], 0.0095, 0.0078, 0x3a3026, { s: 8, g: CLOTH }).sph(c[0] + 0.012, c[1] + 0.024, c[2] - 0.026, 0.0078, 0x3a3026, { s: 7, v: 5, g: CLOTH }); return p;
  }
  // What only you see of the weapon in your own hands. x: where the stock ends and the barrel begins
  const fine = (p, x0, x1, top) => HI < 2 ? p : p.box(x0 + 0.06, top, 0.05, 0.05, 0.01, 0.018, C.dark, { b: 0.002 }).box(x0 + 0.04, top + 0.008, 0.044, 0.006, 0.014, 0.003, C.black, { b: 0 }).box(x0 + 0.04, top + 0.008, 0.056, 0.006, 0.014, 0.003, C.black, { b: 0 }) // the rear sight
    .bar([x0 + 0.03, top - 0.018, 0.066], [x0 + 0.03, top - 0.022, 0.092], 0.0035, 0.0035, C.steel, { s: 6 }).sph(x0 + 0.03, top - 0.022, 0.094, 0.0065, C.steel, { s: 8, v: 6 }) // the bolt
    .each([0, 1], (q, i) => q.cyl(x0 + 0.02 + i * 0.05, top - 0.03, 0.068, 0.003, 0.003, 0.003, C.steel, { ax: 'z', s: 6 })).each([0.3, 0.8], (q, t) => q.box(x0 + 0.12 + (x1 - x0 - 0.12) * t, top - 0.05, 0.05, 0.012, 0.05, 0.041, C.dark, { b: 0.002 })) // screws, and bands round the wood
    .bar([x0 - 0.02, top - 0.082, 0.05], [x0 + 0.05, top - 0.082, 0.05], 0.0028, 0.0028, C.dark, { s: 5 }).bar([x0 + 0.05, top - 0.082, 0.05], [x0 + 0.055, top - 0.055, 0.05], 0.0028, 0.0028, C.dark, { s: 5 });

  const make = {
    // ---- infantry ----
    rifle: () => soldier(
      body(C.team, 1, C.olive, 0, { beard: 0.3 }).cyl(-0.004, 0.318, 0, 0.09, 0.086, 0.022, C.team, { t: 1, s: 10 }) // coloured helmet band
        .box(0.075, 0.09, 0, 0.035, 0.1, 0.15, C.web, { b: 0.01 }).each([-0.05, 0, 0.05], (p, z) => p.box(0.1, 0.075, z, 0.03, 0.06, 0.04, C.drab2, { b: 0 }))
        .box(-0.125, 0.05, 0, 0.09, 0.17, 0.16, C.web, { b: 0.02 }).cyl(-0.125, 0.25, 0, 0.036, 0.036, 0.19, C.sand, { ax: 'z', s: 7 }).box(-0.02, -0.04, 0.115, 0.07, 0.08, 0.04, C.web, { b: 0 }),
      fine(sleeve(sleeve(P(), [0, 0, 0.12], [0.05, -0.1, 0.14], [0.12, -0.035, 0.06], C.team, 1), [0, 0, -0.12], [0.13, -0.08, -0.1], [0.26, -0.015, 0.035], C.team, 1), 0.1, 0.33, 0.025)
        .box(0, -0.045, 0.05, 0.13, 0.06, 0.03, C.wood, { b: 0.008 }).box(0.13, -0.03, 0.05, 0.15, 0.055, 0.035, C.black, { b: 0.008 }).box(0.15, -0.1, 0.05, 0.035, 0.08, 0.024, C.black, { rz: 0.25, b: 0 }).box(0.26, -0.022, 0.05, 0.14, 0.042, 0.036, C.wood, { b: 0.008 }).cyl(0.38, 0, 0.05, 0.014, 0.014, 0.16, C.black, { ax: 'x', s: 6 }).box(0.44, 0.005, 0.05, 0.012, 0.03, 0.01, C.black, { b: 0 }),
      { muz: [[0.48, 0.55, 0.05]] }),
    rocket: () => soldier(
      body(C.team, 1, C.dark, 0, { hair: 0x1d1612, tash: 1, beard: 0.35 }).cyl(-0.004, 0.318, 0, 0.09, 0.086, 0.022, C.team, { t: 1, s: 10 }).box(0.055, 0.285, 0, 0.03, 0.03, 0.09, C.black, { b: 0 })
        .box(0.075, 0.07, 0, 0.035, 0.12, 0.15, C.drab2, { b: 0.01 }).box(-0.12, 0.03, 0, 0.08, 0.13, 0.17, C.drab2, { b: 0.015 })
        .each([-0.05, 0.04], (p, z) => { p.cyl(-0.125, 0.06, z, 0.03, 0.03, 0.13, C.olive, { s: 7 }); p.cyl(-0.125, 0.19, z, 0.03, 0.008, 0.05, C.brass, { s: 7 }); }),
      sleeve(sleeve(P(), [0, 0, 0.12], [0.07, -0.1, 0.17], [0.13, -0.005, 0.13], C.team, 1), [0, 0, -0.12], [0.14, -0.06, -0.06], [0.24, 0.01, 0.1], C.team, 1)
        .cyl(0.03, 0.085, 0.13, 0.05, 0.05, 0.56, C.drab, { ax: 'x', s: 9 }).cyl(-0.27, 0.085, 0.13, 0.082, 0.05, 0.09, C.dark, { ax: 'x', s: 9 }).cyl(0.31, 0.085, 0.13, 0.058, 0.058, 0.04, C.dark, { ax: 'x', s: 9 }).cyl(0.375, 0.085, 0.13, 0.048, 0.006, 0.11, C.red, { ax: 'x', s: 8 })
        .each([-0.1, 0.12], (p, x) => p.cyl(x, 0.085, 0.13, 0.055, 0.055, 0.03, C.team, { ax: 'x', s: 9, t: 1 })).box(0.12, 0.12, 0.075, 0.08, 0.05, 0.035, C.black, { b: 0 }).box(0.13, -0.01, 0.13, 0.03, 0.06, 0.03, C.black, { b: 0 }).box(0.24, 0, 0.13, 0.03, 0.05, 0.03, C.black, { b: 0 }),
      { muz: [[0.42, 0.52, 0.13]], kneel: 1, carry: [0.42, 0.2] }),
    sapper: () => soldier( // a mine detector in the hands, a roll of dynamite on the back
      body(C.olive, 0, C.drab2, 0, { hair: 0x3a2a1c, tash: 1, eyes: 0x5a4a32 })
        .prof([[-0.092, 0.06], [0.09, 0.06], [0.105, 0.15], [0.07, 0.225], [-0.07, 0.225], [-0.1, 0.15]], 0, 0.19, C.team, { t: 1, b: 0.02 }).box(0, 0.05, 0, 0.21, 0.03, 0.21, C.black, { b: 0 })
        .box(-0.15, 0.03, 0, 0.11, 0.2, 0.2, C.wood, { b: 0.015 }).each([[0.05, -0.055], [0.05, 0.055], [0.12, -0.055], [0.12, 0.055]], (p, a) => p.cyl(-0.225, a[0], a[1], 0.034, 0.034, 0.1, C.red, { ax: 'z', s: 7 })).box(-0.15, 0.235, 0, 0.1, 0.045, 0.23, C.red, { b: 0.015 }).box(-0.15, 0.23, 0, 0.115, 0.055, 0.03, C.cream, { b: 0 }),
      sleeve(sleeve(P(), [0, 0, 0.125], [0.04, -0.12, 0.15], [0.14, -0.13, 0.08], C.olive, 0), [0, 0, -0.125], [0.06, -0.12, -0.13], [0.2, -0.17, 0.02], C.olive, 0)
        .bar([0.04, -0.06, 0.06], [0.42, -0.36, 0.05], 0.015, 0.015, C.dark, { s: 5 }).cyl(0.47, -0.4, 0.05, 0.105, 0.105, 0.03, C.steel, { s: 12 }).cyl(0.47, -0.37, 0.05, 0.05, 0.04, 0.03, C.brass, { s: 8 }).box(0.06, -0.09, 0.06, 0.08, 0.05, 0.05, C.black, { b: 0 }),
      { carry: [0, 0] }),
    engineer: () => soldier(
      body(C.brass, 0, 0xf2c230, 0, { hair: 0x6b4526, beard: 0.9, tash: 1, eyes: 0x4d6a78 }).box(0.012, 0.31, 0, 0.17, 0.085, 0.022, 0xf2c230, { b: 0.008 }).box(0.06, 0.32, 0, 0.07, 0.03, 0.05, C.cream, { g: 0.5, b: 0 })
        .prof([[-0.092, 0.06], [0.09, 0.06], [0.105, 0.15], [0.07, 0.225], [-0.07, 0.225], [-0.1, 0.15]], 0, 0.19, C.team, { t: 1, b: 0.02 }).box(0, 0.115, 0, 0.215, 0.028, 0.215, C.cream, { b: 0 })
        .box(-0.14, 0.04, 0, 0.09, 0.17, 0.16, C.drab2, { b: 0.015 }).cyl(-0.15, 0.2, 0.05, 0.007, 0.004, 0.32, C.black, { s: 4 }).box(-0.15, 0.21, -0.03, 0.05, 0.03, 0.07, C.steel, { b: 0 }),
      sleeve(sleeve(P(), [0, 0, 0.125], [0.01, -0.12, 0.16], [0.06, -0.2, 0.165], C.brass, 0), [0, 0, -0.125], [0.05, -0.11, -0.16], [0.14, -0.02, -0.14], C.brass, 0)
        .box(0.07, -0.36, 0.165, 0.2, 0.12, 0.09, C.red, { b: 0.012 }).box(0.07, -0.3, 0.165, 0.204, 0.018, 0.094, C.steel, { b: 0 }).box(0.07, -0.24, 0.165, 0.1, 0.02, 0.02, C.black, { b: 0 })
        .bar([0.08, -0.08, -0.14], [0.22, 0.14, -0.14], 0.016, 0.016, C.steel).box(0.235, 0.13, -0.14, 0.08, 0.05, 0.035, C.steel, { rz: 1, b: 0 }),
      { carry: [0, 0] }),
    // ---- vehicles: drab hulls, with the player's colour on the turret top and side panels where it reads from above ----
    tank: () => {
      const b = tracks(P(), 1.08, 0.2, 0.25, 0.3).prof([[-0.5, 0.14], [0.42, 0.14], [0.56, 0.24], [0.3, 0.36], [-0.5, 0.36]], 0, 0.44, C.drab)
        .each([-1, 1], (p, s) => { p.box(-0.02, 0.255, s * 0.31, 1.02, 0.045, 0.23, C.drab, {}); p.each([-0.34, 0, 0.34], (q, x) => q.box(x, 0.14, s * 0.415, 0.31, 0.13, 0.025, C.team, { t: 1, b: 0.01 })); p.box(-0.3, 0.3, s * 0.32, 0.3, 0.075, 0.15, C.drab2, { b: 0.015 }); p.box(0.18, 0.3, s * 0.33, 0.22, 0.055, 0.12, C.web, { b: 0.012 }); p.box(0.46, 0.27, s * 0.16, 0.05, 0.055, 0.07, C.cream, { g: 0.6 }); p.cyl(-0.53, 0.27, s * 0.14, 0.04, 0.04, 0.12, C.rust, { ax: 'x', s: 8 }); })
        .box(-0.36, 0.34, 0, 0.25, 0.045, 0.38, C.dark).each([-0.44, -0.39, -0.34, -0.29], (p, x) => p.box(x, 0.375, 0, 0.022, 0.02, 0.33, C.steel, { b: 0 })).each([-0.12, -0.04, 0.04, 0.12], (p, z) => p.box(0.445, 0.265, z, 0.085, 0.04, 0.065, C.black, { rz: -0.42, b: 0 })).box(-0.53, 0.17, 0, 0.05, 0.07, 0.34, C.drab2);
      const t = P().prof([[-0.3, 0], [0.24, 0], [0.33, 0.08], [0.15, 0.2], [-0.22, 0.2], [-0.34, 0.11]], 0, 0.44, C.team, { t: 1, b: 0.045 }).box(-0.36, 0.03, 0, 0.13, 0.12, 0.36, C.drab2, { b: 0.02 }).cyl(-0.36, 0.17, 0, 0.04, 0.04, 0.32, C.sand, { ax: 'z', s: 7 })
        .cyl(-0.08, 0.19, 0.1, 0.085, 0.08, 0.045, C.dark, { s: 10 }).cyl(-0.08, 0.235, 0.1, 0.06, 0.055, 0.015, C.steel, { s: 8 }).box(0.02, 0.255, 0.1, 0.13, 0.035, 0.03, C.black, { b: 0 }).cyl(0.13, 0.275, 0.1, 0.01, 0.01, 0.16, C.black, { ax: 'x', s: 5 }).box(0.08, 0.19, -0.1, 0.07, 0.04, 0.08, C.dark, { b: 0.01 })
        .box(0.3, 0.035, 0, 0.11, 0.13, 0.18, C.drab).each([-1, 1], (p, s) => p.each([0, 0.05, 0.1], (q, x) => q.cyl(x + 0.08, 0.1, s * 0.235, 0.02, 0.02, 0.07, C.black, { s: 6, rz: -0.9 }))).cyl(-0.25, 0.19, -0.14, 0.008, 0.004, 0.45, C.black, { s: 4 });
      const g = P().cyl(0.33, 0, 0, 0.042, 0.035, 0.62, C.drab2, { ax: 'x', s: 10 }).cyl(0.3, 0, 0, 0.052, 0.052, 0.12, C.drab, { ax: 'x', s: 10 }).cyl(0.62, 0, 0, 0.058, 0.058, 0.12, C.dark, { ax: 'x', s: 10 });
      return def([{ g: b.done() }, { g: t.done(), y: 0.36, turret: 1 }, { g: g.done(), y: 0.46, turret: 1, recoil: 0.14, x: 0.24 }], 0.85, { muz: [[0.95, 0.47, 0]] });
    },
    heavy: () => {
      const b = tracks(P(), 1.36, 0.26, 0.32, 0.4).prof([[-0.64, 0.16], [0.54, 0.16], [0.72, 0.3], [0.44, 0.46], [-0.64, 0.46]], 0, 0.58, C.drab)
        .each([-1, 1], (p, s) => { p.box(0, 0.33, s * 0.42, 1.32, 0.055, 0.29, C.drab); p.each([-0.48, -0.16, 0.16, 0.48], (q, x) => q.box(x, 0.13, s * 0.56, 0.3, 0.21, 0.035, C.team, { t: 1, b: 0.012 })); p.box(-0.42, 0.385, s * 0.43, 0.36, 0.09, 0.2, C.drab2, { b: 0.015 }); p.box(0.1, 0.385, s * 0.45, 0.3, 0.06, 0.14, C.web, { b: 0.012 }); p.cyl(-0.68, 0.38, s * 0.2, 0.055, 0.055, 0.2, C.rust, { ax: 'x', s: 8 }); p.box(0.61, 0.36, s * 0.22, 0.05, 0.06, 0.08, C.cream, { g: 0.6 }); })
        .box(-0.46, 0.45, 0, 0.32, 0.05, 0.48, C.dark).each([-0.57, -0.51, -0.45, -0.39, -0.33], (p, x) => p.box(x, 0.49, 0, 0.026, 0.022, 0.42, C.steel, { b: 0 })).each([-0.15, -0.05, 0.05, 0.15], (p, z) => p.box(0.585, 0.355, z, 0.11, 0.045, 0.085, C.black, { rz: -0.52, b: 0 })).box(0.69, 0.12, 0, 0.07, 0.12, 0.62, C.steel);
      const t = P().prof([[-0.44, 0], [0.3, 0], [0.43, 0.11], [0.22, 0.27], [-0.34, 0.27], [-0.48, 0.14]], 0, 0.64, C.team, { t: 1, b: 0.055 }).box(-0.5, 0.05, 0, 0.15, 0.16, 0.52, C.drab2, { b: 0.02 }).each([-0.13, 0.13], (p, z) => p.box(-0.5, 0.2, z, 0.14, 0.08, 0.2, C.wood, { b: 0.01 }))
        .cyl(-0.12, 0.26, 0.16, 0.11, 0.1, 0.06, C.dark, { s: 10 }).cyl(-0.12, 0.32, 0.16, 0.08, 0.07, 0.02, C.steel, { s: 8 }).box(0.0, 0.34, 0.16, 0.16, 0.045, 0.04, C.black, { b: 0 }).cyl(0.15, 0.365, 0.16, 0.013, 0.013, 0.2, C.black, { ax: 'x', s: 5 }).box(0.38, 0.045, 0, 0.14, 0.17, 0.43, C.drab).box(-0.1, 0.27, -0.17, 0.18, 0.09, 0.14, C.drab2).box(0, 0.29, -0.17, 0.015, 0.05, 0.1, C.glass, { g: 0.4, b: 0 })
        .each([-1, 1], (p, s) => p.each([-0.18, 0.02], (q, x) => q.box(x, 0.07, s * 0.335, 0.17, 0.13, 0.04, C.drab, { b: 0.012 }))).cyl(-0.38, 0.26, -0.22, 0.01, 0.004, 0.55, C.black, { s: 4 });
      const g = P().each([-0.12, 0.12], (p, z) => { p.cyl(0.4, 0, z, 0.054, 0.044, 0.74, C.drab2, { ax: 'x', s: 10 }); p.cyl(0.3, 0, z, 0.066, 0.066, 0.18, C.drab, { ax: 'x', s: 10 }); p.cyl(0.74, 0, z, 0.072, 0.072, 0.15, C.dark, { ax: 'x', s: 10 }); });
      return def([{ g: b.done() }, { g: t.done(), y: 0.46, turret: 1 }, { g: g.done(), y: 0.6, turret: 1, recoil: 0.16, x: 0.3 }], 1.05, { muz: [[1.15, 0.6, 0.12], [1.15, 0.6, -0.12]] });
    },
    buggy: () => {
      const b = wheels(P(), [-0.32, 0.33], 0.24, 0.14).prof([[-0.5, 0.14], [0.5, 0.14], [0.55, 0.25], [0.2, 0.32], [-0.52, 0.32]], 0, 0.38, C.drab).box(0.36, 0.285, 0, 0.3, 0.025, 0.3, C.team, { t: 1, rz: -0.18, b: 0.01 }).each([-1, 1], (p, s) => { p.each([-0.32, 0.33], (q, x) => q.box(x, 0.285, s * 0.235, 0.3, 0.035, 0.14, C.team, { t: 1, b: 0.012 })); p.box(0, 0.2, s * 0.2, 0.3, 0.1, 0.03, C.drab2, { b: 0.01 }); p.box(0.53, 0.2, s * 0.13, 0.04, 0.06, 0.07, C.cream, { g: 0.7 });
          p.bar([0.15, 0.32, s * 0.17], [0.05, 0.47, s * 0.16], 0.014, 0.014, C.black, { s: 5 }).bar([0.05, 0.47, s * 0.16], [-0.24, 0.47, s * 0.16], 0.014, 0.014, C.black, { s: 5 }).bar([-0.24, 0.47, s * 0.16], [-0.3, 0.3, s * 0.17], 0.014, 0.014, C.black, { s: 5 }).box(0, 0.3, s * 0.09, 0.1, 0.12, 0.1, C.web, { b: 0.015 }).sph(0.01, 0.46, s * 0.09, 0.045, C.olive, { s: 7, v: 5 }); })
        .box(0.12, 0.33, 0, 0.02, 0.12, 0.32, C.glass, { rz: 0.6, b: 0 }).box(-0.41, 0.31, 0, 0.2, 0.09, 0.32, C.drab2).cyl(-0.41, 0.43, 0, 0.04, 0.04, 0.3, C.sand, { ax: 'z', s: 7 }).cyl(-0.57, 0.3, 0, 0.13, 0.13, 0.08, C.black, { ax: 'x' }).cyl(-0.615, 0.3, 0, 0.06, 0.06, 0.02, C.steel, { ax: 'x', s: 8 }).box(0.56, 0.13, 0, 0.05, 0.06, 0.44, C.dark).cyl(-0.45, 0.4, -0.15, 0.007, 0.003, 0.5, C.black, { s: 4 });
      const t = P().cyl(0, 0, 0, 0.12, 0.1, 0.05, C.dark).box(0.02, 0.05, 0, 0.2, 0.08, 0.07, C.steel).cyl(0.25, 0.1, 0.022, 0.018, 0.018, 0.34, C.black, { ax: 'x', s: 6 }).cyl(0.25, 0.1, -0.022, 0.018, 0.018, 0.34, C.black, { ax: 'x', s: 6 }).box(0.08, 0.04, 0, 0.03, 0.16, 0.26, C.team, T1).box(0, 0.05, 0.07, 0.09, 0.07, 0.06, C.web, { b: 0.01 });
      return def([{ g: b.done() }, { g: t.done(), y: 0.47, x: -0.12, turret: 1 }], 0.8, { muz: [[0.38, 0.57, 0]] });
    },
    flak: () => {
      const b = wheels(P(), [-0.4, -0.12, 0.38], 0.25, 0.15).box(-0.02, 0.18, 0, 1.12, 0.08, 0.38, C.dark).prof([[0.18, 0.2], [0.62, 0.2], [0.62, 0.37], [0.42, 0.41], [0.35, 0.58], [0.18, 0.58]], 0, 0.44, C.drab).box(0.25, 0.575, 0, 0.18, 0.03, 0.42, C.team, T1).box(0.52, 0.37, 0, 0.2, 0.03, 0.36, C.team, { t: 1, rz: -0.2, b: 0.01 }).box(0.4, 0.43, 0, 0.03, 0.13, 0.36, C.glass, { rz: 0.4, b: 0 }).each([-1, 1], (p, s) => { p.box(0.27, 0.42, s * 0.222, 0.13, 0.11, 0.01, C.glass, { b: 0 }); p.box(0.38, 0.33, s * 0.25, 0.32, 0.03, 0.1, C.drab2, { b: 0.01 }); p.box(-0.26, 0.31, s * 0.245, 0.78, 0.1, 0.03, C.team, { t: 1, b: 0.01 }); p.each([-0.6, -0.35, -0.1, 0.1], (q, x) => q.box(x, 0.29, s * 0.265, 0.03, 0.13, 0.015, C.dark, { b: 0 })); p.box(0.63, 0.25, s * 0.15, 0.03, 0.06, 0.08, C.cream, { g: 0.7 }); p.box(-0.55, 0.31, s * 0.13, 0.13, 0.09, 0.16, C.wood, { b: 0.01 }); })
        .box(-0.24, 0.24, 0, 0.78, 0.07, 0.5, C.drab2).box(0.64, 0.16, 0, 0.05, 0.07, 0.42, C.steel).cyl(0.14, 0.3, 0.17, 0.022, 0.022, 0.34, C.rust, { s: 6 });
      const t = P().cyl(0, 0, 0, 0.17, 0.15, 0.08, C.dark).box(-0.02, 0.07, 0.115, 0.22, 0.2, 0.05, C.drab).box(-0.02, 0.07, -0.115, 0.22, 0.2, 0.05, C.drab).box(0.1, 0.06, 0.16, 0.03, 0.22, 0.13, C.team, T1).box(0.1, 0.06, -0.16, 0.03, 0.22, 0.13, C.team, T1).box(-0.16, 0.05, 0, 0.12, 0.05, 0.16, C.web, { b: 0.01 }).each([[0.045, 0.17], [-0.045, 0.17], [0.045, 0.25], [-0.045, 0.25]], (p, a) => { p.cyl(0.24, a[1], a[0], 0.024, 0.02, 0.5, C.dark, { ax: 'x', s: 6, rz: 0.3 }); p.cyl(0.47, a[1] + 0.07, a[0], 0.036, 0.036, 0.06, C.black, { ax: 'x', s: 6, rz: 0.3 }); });
      return def([{ g: b.done() }, { g: t.done(), y: 0.32, x: -0.24, turret: 1 }], 0.95, { muz: [[0.5, 0.66, 0.05], [0.5, 0.58, -0.05]] });
    },
    howitzer: () => {
      const b = tracks(P(), 1.05, 0.18, 0.24, 0.28).prof([[-0.5, 0.14], [0.48, 0.14], [0.54, 0.24], [0.36, 0.33], [-0.5, 0.33]], 0, 0.42, C.drab).each([-1, 1], (p, s) => { p.box(0, 0.25, s * 0.29, 1.0, 0.04, 0.21, C.team, { t: 1, b: 0.012 }); p.box(-0.3, 0.29, s * 0.3, 0.26, 0.09, 0.13, C.drab2, { b: 0.012 }); p.box(0.49, 0.24, s * 0.15, 0.05, 0.05, 0.06, C.cream, { g: 0.6 }); p.box(-0.62, 0.03, s * 0.2, 0.2, 0.05, 0.06, C.dark, { rz: 0.3 }); })
        .box(0.28, 0.32, 0.14, 0.27, 0.14, 0.18, C.drab).box(0.28, 0.455, 0.14, 0.27, 0.025, 0.18, C.team, { t: 1, b: 0.008 }).box(0.42, 0.37, 0.14, 0.02, 0.07, 0.14, C.glass, { b: 0 }).box(0.3, 0.33, -0.14, 0.2, 0.03, 0.18, C.dark, { b: 0 }).box(-0.56, 0.05, 0, 0.07, 0.28, 0.52, C.steel, { rz: -0.35 }).each([-0.32, -0.2, -0.08], (p, x) => p.cyl(x, 0.33, -0.18, 0.035, 0.035, 0.12, C.brass, { s: 7 }).cyl(x, 0.45, -0.18, 0.035, 0.005, 0.05, C.red, { s: 7 }));
      const g = P().box(-0.05, -0.08, 0, 0.32, 0.17, 0.2, C.drab2).cyl(0.45, 0.04, 0, 0.057, 0.042, 1.05, C.drab2, { ax: 'x', s: 10 }).cyl(0.14, 0.04, 0, 0.078, 0.072, 0.4, C.team, { ax: 'x', s: 10, t: 1 }).cyl(0.14, 0.13, 0, 0.026, 0.026, 0.46, C.steel, { ax: 'x', s: 6 }).cyl(0.95, 0.04, 0, 0.07, 0.07, 0.07, C.dark, { ax: 'x', s: 10 }).cyl(0.86, 0.04, 0, 0.066, 0.066, 0.04, C.dark, { ax: 'x', s: 10 });
      return def([{ g: b.done() }, { g: g.done(), y: 0.45, x: -0.2, rz: 0.5, recoil: 0.2 }], 0.95, { muz: [[0.7, 0.98, 0]] });
    },
    harvester: () => {
      const b = tracks(P(), 1.2, 0.2, 0.26, 0.34).box(0, 0.14, 0, 1.16, 0.14, 0.54, C.dark).prof([[0.22, 0.26], [0.62, 0.26], [0.62, 0.46], [0.5, 0.68], [0.22, 0.68]], 0, 0.52, C.team, T1).box(0.555, 0.48, 0, 0.03, 0.17, 0.42, C.glass, { rz: 0.5, b: 0 }).box(0.35, 0.48, 0.265, 0.17, 0.14, 0.01, C.glass, { b: 0 }).box(0.35, 0.48, -0.265, 0.17, 0.14, 0.01, C.glass, { b: 0 })
        .prof([[-0.6, 0.38], [-0.46, 0.26], [0.18, 0.26], [0.18, 0.7], [-0.6, 0.7]], 0, 0.64, 0xa8894c).each([-1, 1], (p, s) => { p.box(-0.21, 0.69, s * 0.31, 0.82, 0.07, 0.06, C.team, { t: 1, b: 0.012 }); p.each([-0.52, -0.3, -0.08, 0.14], (q, x) => q.box(x, 0.28, s * 0.335, 0.045, 0.42, 0.035, C.dark, { b: 0 })); p.box(-0.21, 0.42, s * 0.335, 0.8, 0.05, 0.02, C.dark, { b: 0 }); p.box(0.66, 0.16, s * 0.24, 0.24, 0.05, 0.05, C.steel); p.box(0.63, 0.36, s * 0.18, 0.03, 0.06, 0.08, C.cream, { g: 0.7 }); p.box(0, 0.26, s * 0.35, 1.16, 0.035, 0.2, C.drab2, { b: 0.01 }); })
        .box(-0.6, 0.69, 0, 0.06, 0.07, 0.62, C.team, { t: 1, b: 0.012 }).box(0.17, 0.69, 0, 0.06, 0.07, 0.62, C.team, { t: 1, b: 0.012 }).box(-0.21, 0.69, 0, 0.74, 0.015, 0.56, 0x4a3f30, { b: 0 }).cyl(0.3, 0.68, -0.2, 0.035, 0.035, 0.18, C.rust, { s: 6 }).box(0.4, 0.68, 0.12, 0.08, 0.05, 0.08, C.brass, { g: 0.9 });
      const d = P().cyl(0, 0, 0, 0.1, 0.1, 0.6, C.steel, { ax: 'z', s: 8 }); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; d.box(Math.cos(a) * 0.12, Math.sin(a) * 0.12 - 0.02, (i % 3 - 1) * 0.18, 0.06, 0.06, 0.14, C.black, { b: 0 }); }
      const load = P().sph(0, 0, 0, 0.3, C.brass, { s: 7, v: 4, half: 1 }).sph(-0.18, -0.02, 0.12, 0.2, C.brass, { s: 6, v: 4, half: 1 }).sph(0.14, -0.02, -0.12, 0.2, C.brass, { s: 6, v: 4, half: 1 });
      return def([{ g: b.done() }, { g: d.done(), x: 0.78, y: 0.14, roll: 1 }, { g: load.done(), x: -0.22, y: 0.7, load: 1 }], 1.05);
    },
    mcv: () => {
      const b = tracks(P(), 1.4, 0.24, 0.28, 0.4).box(0, 0.16, 0, 1.36, 0.14, 0.62, C.dark).prof([[0.34, 0.3], [0.72, 0.3], [0.72, 0.5], [0.6, 0.74], [0.34, 0.74]], 0, 0.62, C.team, T1).box(0.665, 0.53, 0, 0.03, 0.18, 0.5, C.glass, { rz: 0.45, b: 0 }).box(-0.2, 0.3, 0, 0.98, 0.34, 0.7, C.drab).box(-0.2, 0.62, 0, 0.84, 0.07, 0.56, C.team, T1)
        .each([-1, 1], (p, s) => { p.box(-0.2, 0.36, s * 0.355, 0.94, 0.09, 0.02, C.team, { t: 1, b: 0 }); p.each([-0.55, -0.3, -0.05, 0.2], (q, x) => q.box(x, 0.32, s * 0.365, 0.05, 0.3, 0.02, C.dark, { b: 0 })); p.box(-0.1, 0.72, s * 0.14, 1.0, 0.07, 0.07, C.brass); p.box(0, 0.285, s * 0.42, 1.36, 0.035, 0.24, C.drab2, { b: 0.01 }); p.box(0.73, 0.36, s * 0.22, 0.03, 0.07, 0.09, C.cream, { g: 0.7 }); })
        .each([-0.5, -0.25, 0, 0.25], (p, x) => p.box(x, 0.73, 0, 0.05, 0.05, 0.28, C.brass, { b: 0 })).box(-0.62, 0.68, 0, 0.16, 0.16, 0.4, C.dark).cyl(0.42, 0.74, 0.2, 0.05, 0.04, 0.06, C.brass, { g: 0.9, s: 8 });
      return def([{ g: b.done() }], 1.1);
    },
    gunship: () => {
      const b = P().prof([[-0.3, 0], [0.42, -0.02], [0.62, 0.08], [0.5, 0.24], [0.2, 0.36], [-0.28, 0.34], [-0.95, 0.24], [-0.95, 0.16]], 0, 0.3, C.drab, { b: 0.05 }).prof([[0.2, 0.18], [0.57, 0.11], [0.48, 0.27], [0.24, 0.375]], 0, 0.25, C.glass, { b: 0.03 }).box(0.36, 0.2, 0, 0.02, 0.16, 0.27, C.dark, { rz: 0.5, b: 0 })
        .box(-0.62, 0.235, 0, 0.5, 0.05, 0.2, C.team, { t: 1, rz: -0.13, b: 0.015 }).prof([[-1.02, 0.18], [-0.82, 0.18], [-0.92, 0.52], [-1.06, 0.52]], 0, 0.05, C.team, { t: 1, b: 0.01 }).box(-0.9, 0.24, 0, 0.12, 0.025, 0.4, C.team, { t: 1, b: 0.008 }).box(-0.04, 0.13, 0, 0.27, 0.045, 1.0, C.team, T1)
        .each([-1, 1], (p, s) => { p.cyl(0.02, 0.06, s * 0.36, 0.075, 0.075, 0.34, C.drab2, { ax: 'x', s: 10 }); p.cyl(0.2, 0.06, s * 0.36, 0.06, 0.05, 0.03, C.black, { ax: 'x', s: 10 }); p.each([-1, 1], (q, k) => q.cyl(0.03, 0.09 - 0.045 + k * 0.02, s * 0.5, 0.022, 0.022, 0.3, C.cream, { ax: 'x', s: 6 })); p.cyl(-0.12, 0.29, s * 0.17, 0.065, 0.055, 0.36, C.dark, { ax: 'x', s: 8 }); p.box(-0.05, -0.1, s * 0.17, 0.5, 0.025, 0.03, C.black, { b: 0 }); p.bar([0.1, 0, s * 0.12], [0.1, -0.09, s * 0.17], 0.012, 0.012, C.black, { s: 4 }).bar([-0.18, 0, s * 0.12], [-0.18, -0.09, s * 0.17], 0.012, 0.012, C.black, { s: 4 }); })
        .box(-0.08, 0.34, 0, 0.36, 0.09, 0.2, C.drab2).cyl(-0.05, 0.42, 0, 0.035, 0.03, 0.1, C.steel, { s: 6 }).cyl(0.52, -0.05, 0, 0.05, 0.05, 0.06, C.black, { s: 8 }).cyl(0.66, -0.03, 0, 0.018, 0.018, 0.22, C.black, { ax: 'x', s: 6 });
      const r = P(); for (let i = 0; i < 4; i++) { r.box(Math.cos(i * 1.5708) * 0.42, 0, Math.sin(i * 1.5708) * 0.42, 0.84, 0.015, 0.07, C.black, { ry: -i * 1.5708, b: 0 }); r.box(Math.cos(i * 1.5708) * 0.78, 0.001, Math.sin(i * 1.5708) * 0.78, 0.07, 0.016, 0.072, C.brass, { ry: -i * 1.5708, b: 0 }); }
      const tr = P(); for (let i = 0; i < 2; i++) tr.box(0, -0.15, 0, 0.05, 0.3, 0.012, C.black, { rz: i * 1.57, b: 0 });
      return def([{ g: b.done() }, { g: r.done(), y: 0.53, x: -0.05, spin: 32 }, { g: tr.done(), x: -0.97, y: 0.36, z: 0.05, roll: 40 }], 0.8, { muz: [[0.25, 0.06, 0.36], [0.25, 0.06, -0.36]] });
    },

    // ---- buildings (centre at origin, y = 0 is the ground, front is +z) ----
    hq: () => {
      const b = slab(3, 3).box(-0.25, 0.05, -0.35, 1.9, 0.95, 1.7, C.conc).box(-0.25, 0.95, -0.35, 1.98, 0.12, 1.78, C.team, T1).box(-0.55, 1.05, -0.5, 1.0, 0.55, 1.0, C.conc).box(-0.55, 1.58, -0.5, 1.08, 0.1, 1.08, C.team, T1).box(-0.55, 1.22, 0.01, 0.8, 0.2, 0.03, C.glass, { g: 0.25, b: 0 }).box(-0.04, 1.22, -0.5, 0.03, 0.2, 0.8, C.glass, { g: 0.25, b: 0 })
        .box(-0.45, 0.05, 0.52, 1.0, 0.66, 0.06, C.dark).each([0.12, 0.26, 0.4, 0.54], (p, y) => p.box(-0.45, y, 0.555, 0.94, 0.05, 0.03, C.steel, { b: 0 })).box(-0.45, 0.72, 0.62, 1.12, 0.07, 0.24, C.brass)
        .each([-1.1, 0.3], (p, x) => p.box(x, 0.05, 0.54, 0.1, 0.9, 0.1, C.conc2)).box(1.05, 0.05, -0.5, 0.55, 0.5, 1.1, C.steel).each([-0.85, -0.5, -0.15], (p, z) => p.cyl(1.05, 0.55, z, 0.13, 0.11, 0.18, C.dark, { s: 10 }))
        .box(0.4, 1.07, -0.9, 0.3, 0.2, 0.4, C.dark).box(0.42, 1.07, -0.2, 0.36, 0.14, 0.36, C.steel).each([-1.05, 0.55], (p, x) => p.box(x, 0.35, 0.51, 0.2, 0.3, 0.02, C.glass, { g: 0.35, b: 0 })).box(-0.9, 1.07, 0.2, 0.3, 0.16, 0.36, C.drab2).each([0, 0.1, 0.2], (p, x) => p.box(-1 + x, 1.23, 0.2, 0.05, 0.02, 0.3, C.black, { b: 0 })).box(-0.55, 1.68, -0.5, 0.5, 0.07, 0.5, C.dark).cyl(0.62, 1.07, -0.75, 0.07, 0.07, 0.3, C.steel, { s: 8 }).cyl(0.62, 1.37, -0.75, 0.1, 0.03, 0.06, C.dark, { s: 8 }).each([-1.1, -0.25, 0.6], (p, x) => p.box(x, 0.05, -1.22, 0.12, 0.85, 0.08, C.conc2)).cyl(-0.85, 1.65, -0.75, 0.03, 0.015, 0.8, C.dark, { s: 6 }).sph(-0.85, 2.45, -0.75, 0.04, C.red, { g: 1, s: 6, v: 4 }).box(0.95, 0.05, 0.75, 0.5, 0.25, 0.4, C.wood).box(1.05, 0.3, 0.7, 0.3, 0.18, 0.3, C.olive);
      const cr = P().cyl(0, 0, 0, 0.1, 0.08, 0.95, C.brass, { s: 8 }).box(0.42, 0.9, 0, 1.35, 0.09, 0.11, C.brass).box(-0.3, 0.8, 0, 0.26, 0.24, 0.2, C.dark).cyl(1.0, 0.5, 0, 0.008, 0.008, 0.42, C.black, { s: 4 }).box(1.0, 0.42, 0, 0.09, 0.09, 0.09, C.dark);
      return def([{ g: b.done() }, { g: cr.done(), x: 0.95, y: 0.95, z: 0.1, sway: 1 }], 2.3, { vents: [[1.05, 0.8, -0.5]] });
    },
    power: () => {
      const b = slab(2, 2).box(-0.32, 0.05, 0.25, 1.0, 0.5, 0.95, C.conc).box(-0.32, 0.54, 0.25, 1.06, 0.08, 1.0, C.team, T1).box(-0.32, 0.18, 0.735, 0.8, 0.16, 0.03, C.brass, { g: 0.7, b: 0 }).cyl(-0.32, 0.6, 0.25, 0.27, 0.27, 0.1, C.dark).each([-0.7, -0.45, -0.2, 0.05], (p, x) => p.box(x, 0.05, 0.73, 0.06, 0.5, 0.05, C.conc2, { b: 0 })).box(-0.72, 0.62, 0.62, 0.16, 0.1, 0.16, C.drab2).box(0.05, 0.62, -0.08, 0.16, 0.13, 0.2, C.steel);
      const tower = (x, z, s) => { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2((0.4 - 0.15 * Math.sin(t * 2.2)) * s, t * 1.35 * s)); } pts.push(new THREE.Vector2(0.2 * s, 1.3 * s)); b.add(new THREE.LatheGeometry(pts, 18), x, 0.05, z, C.conc); const V = (r, y) => new THREE.Vector2(r * s, y * s); b.add(new THREE.LatheGeometry([V(0.2, 1.3), V(0.21, 0.8), V(0, 0.8)], 18), x, 0.05, z, C.black).add(new THREE.LatheGeometry([V(0.262, 1.06), V(0.27, 1.07), V(0.27, 1.18), V(0.262, 1.19)], 18), x, 0.05, z, C.team, { t: 1 }); }; // dark inside, so nobody sees through it to the ground
      tower(0.48, -0.42, 1); tower(-0.42, -0.52, 0.8); b.box(0.6, 0.05, 0.5, 0.35, 0.3, 0.6, C.steel).each([0.32, 0.5, 0.68], (p, z) => p.cyl(0.6, 0.35, z, 0.05, 0.035, 0.24, C.cream, { s: 8 })).cyl(0.1, 0.25, -0.2, 0.06, 0.06, 0.7, C.rust, { ax: 'z', s: 8 });
      const f = P(); for (let i = 0; i < 4; i++) f.box(Math.cos(i * 1.5708) * 0.12, 0, Math.sin(i * 1.5708) * 0.12, 0.22, 0.02, 0.09, C.steel, { ry: -i * 1.5708, b: 0 });
      return def([{ g: b.done() }, { g: f.done(), x: -0.32, y: 0.71, z: 0.25, spin: 7 }], 1.7, { smoke: [[0.48, 1.45, -0.42], [-0.42, 1.2, -0.52]] });
    },
    barracks: () => {
      const b = slab(2, 2), arch = (x, z, w, d, r) => { const s = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; s.push([Math.cos(a) * r, Math.sin(a) * r * 0.95]); } b.prof(s, 0, d, C.team, { x, y: 0.12, t: 1, b: 0.02, z }); };
      arch(-0.42, 0, 0, 1.5, 0.46); b.box(-0.42, 0.05, 0.76, 0.72, 0.3, 0.05, C.cream).box(-0.42, 0.05, 0.8, 0.26, 0.34, 0.05, C.dark).each([-0.5, -0.15, 0.2, 0.55], (p, z) => p.box(-0.42, 0.555, z, 0.3, 0.05, 0.07, C.cream, { b: 0 }))
        .box(0.5, 0.05, -0.35, 0.72, 0.62, 0.95, C.cream).prof([[-0.42, 0], [0.42, 0], [0, 0.26]], -0.35, 1.05, C.team, { x: 0.5, y: 0.66, t: 1, b: 0.01 }).box(0.5, 0.3, 0.135, 0.42, 0.16, 0.03, C.glass, { g: 0.4, b: 0 }).each([-0.65, -0.35, -0.05], (p, z) => p.box(0.87, 0.3, z, 0.03, 0.16, 0.18, C.glass, { g: 0.4, b: 0 }));
      for (let i = 0; i < 5; i++) b.box(0.3 + i * 0.13, 0.05, 0.82, 0.12, 0.09, 0.1, C.sand); for (let i = 0; i < 4; i++) b.box(0.36 + i * 0.13, 0.13, 0.82, 0.12, 0.08, 0.1, C.sand);
      b.each([-0.55, 0.05], (p, z) => p.cyl(-0.42, 0.55, z + 0.1, 0.06, 0.06, 0.1, C.dark, { s: 8 }).cyl(-0.42, 0.65, z + 0.1, 0.09, 0.03, 0.04, C.steel, { s: 8 })).box(0.2, 0.05, 0.3, 0.2, 0.16, 0.24, C.olive).box(0.22, 0.21, 0.32, 0.15, 0.12, 0.16, C.wood).cyl(0.8, 0.68, -0.6, 0.045, 0.045, 0.4, C.rust, { s: 7 }).cyl(0.78, 0.05, 0.45, 0.02, 0.015, 1.25, C.steel, { s: 6 });
      const fl = P().box(0.19, 0, 0, 0.38, 0.24, 0.015, C.team, { t: 1, b: 0 });
      return def([{ g: b.done() }, { g: fl.done(), x: 0.79, y: 1.02, z: 0.45, flag: 1 }], 1.35);
    },
    refinery: () => {
      const b = slab(3, 3).box(-0.7, 0.05, -0.55, 1.2, 1.0, 1.3, C.conc).box(-0.7, 1.03, -0.55, 1.28, 0.1, 1.38, C.team, T1).box(-0.7, 0.45, 0.12, 0.9, 0.2, 0.03, C.glass, { g: 0.35, b: 0 });
      for (const [x, z, r, h] of [[0.4, -0.85, 0.36, 1.35], [1.05, -0.45, 0.32, 1.1]]) { b.cyl(x, 0.05, z, r, r, h, C.steel, { s: 16 }).cyl(x, h * 0.55, z, r + 0.015, r + 0.015, 0.16, C.team, { t: 1, s: 16 }).add(new THREE.SphereGeometry(r, 16, 5, 0, 6.3, 0, 1.571).scale(1, 0.5, 1), x, h + 0.05, z, C.cream); b.ring(x, h + 0.03, z, r + 0.02, 0.02, C.dark); }
      b.cyl(-1.05, 1.1, -0.9, 0.12, 0.09, 1.0, C.rust, { s: 10 }).cyl(-1.05, 1.9, -0.9, 0.105, 0.1, 0.12, C.team, { t: 1, s: 10 }).cyl(-0.7, 1.1, -0.95, 0.1, 0.08, 0.75, C.rust, { s: 10 }).cyl(-1.05, 2.095, -0.9, 0.068, 0.068, 0.012, C.black, { s: 10 }).cyl(-0.7, 1.845, -0.95, 0.058, 0.058, 0.012, C.black, { s: 10 })
        .cyl(0.72, 1.0, -0.65, 0.045, 0.045, 0.8, C.brass, { ax: 'x', s: 8 }).box(0, 0.05, 1.02, 1.5, 0.14, 0.75, C.dark).each([-0.55, -0.2, 0.15, 0.5], (p, x) => p.box(x, 0.18, 1.02, 0.12, 0.03, 0.7, C.brass, { b: 0 })).box(-0.86, 0.05, 1.0, 0.18, 0.62, 0.8, C.conc2).box(0.86, 0.05, 1.0, 0.18, 0.62, 0.8, C.conc2).box(0, 0.66, 0.78, 1.95, 0.12, 0.3, C.team, T1)
        .prof([[-0.1, 0], [0.1, 0], [0.1, 0.12], [-0.1, 0.12]], 0, 0.95, C.steel, { x: 0.3, y: 0.72, rx: -0.6, b: 0.01, z: 0 }).box(1.12, 0.05, 0.5, 0.4, 0.3, 0.5, C.olive).each([-1.2, -0.75, -0.3], (p, x) => p.box(x, 0.05, 0.1, 0.07, 1.0, 0.07, C.conc2, { b: 0 })).box(-0.4, 1.13, -0.35, 0.34, 0.14, 0.3, C.steel).box(-0.98, 1.13, -0.2, 0.24, 0.1, 0.24, C.drab2).cyl(-0.6, 1.2, -0.75, 0.035, 0.035, 0.7, C.brass, { ax: 'x', s: 6 }).each([0.75, 1.05], (p, z) => p.box(1.03, 0.06, z, 0.05, 0.3, 0.05, C.brass, { b: 0 })).each([[0.4, -0.85, 0.36, 1.35], [1.05, -0.45, 0.32, 1.1]], (p, q) => { for (const e of [-0.05, 0.05]) p.box(q[0] + e, 0.05, q[1] + q[2] + 0.02, 0.012, q[3], 0.012, C.dark, { b: 0 }); for (let y = 0.15; y < q[3]; y += 0.12) p.box(q[0], y, q[1] + q[2] + 0.02, 0.1, 0.012, 0.012, C.dark, { b: 0 }); });
      return def([{ g: b.done() }], 2.1, { smoke: [[-1.05, 2.1, -0.9], [-0.7, 1.85, -0.95]] });
    },
    factory: () => {
      const b = slab(3, 3).box(0, 0.05, -0.2, 2.6, 0.85, 2.1, C.conc);
      for (let i = 0; i < 4; i++) { const x = -0.98 + i * 0.65; b.prof([[-0.33, 0], [0.33, 0], [0.2, 0.42], [0.1, 0.42]], -0.2, 2.16, C.team, { x, y: 0.88, t: 1, b: 0.015 }).box(x + 0.27, 0.99, -0.2, 0.02, 0.26, 1.85, C.glass, { rz: 0.3, g: 0.45, b: 0 }); }
      b.box(0, 0.05, 0.86, 1.5, 0.74, 0.06, C.black, { b: 0 }).box(-0.86, 0.05, 0.95, 0.18, 0.9, 0.3, C.steel).box(0.86, 0.05, 0.95, 0.18, 0.9, 0.3, C.steel).box(0, 0.8, 0.95, 1.9, 0.16, 0.3, C.team, T1).each([-0.6, -0.3, 0, 0.3, 0.6], (p, x) => p.box(x, 0.84, 1.105, 0.13, 0.07, 0.02, x % 0.6 ? C.black : C.brass, { b: 0 }))
        .box(0, 0.04, 1.2, 1.4, 0.03, 0.44, C.dark, { b: 0 }).each([-0.62, 0.62], (p, x) => p.box(x, 0.05, 1.2, 0.06, 0.03, 0.44, C.brass, { b: 0 })).cyl(-1.08, 0.9, -1.0, 0.12, 0.09, 0.95, C.rust, { s: 10 }).cyl(-1.08, 1.845, -1.0, 0.068, 0.068, 0.012, C.black, { s: 10 }).cyl(1.2, 0.05, 0.9, 0.12, 0.12, 0.3, C.red, { s: 10 }).cyl(1.2, 0.05, 1.18, 0.12, 0.12, 0.3, C.olive, { s: 10 }).box(-1.2, 0.05, 1.0, 0.3, 0.24, 0.4, C.wood).each([-0.9, -0.35, 0.2, 0.7], (p, z) => p.each([-1, 1], (q, s) => q.box(s * 1.31, 0.05, z, 0.06, 0.82, 0.09, C.conc2, { b: 0 }))).each([-0.62, -0.08, 0.45], (p, z) => p.each([-1, 1], (q, s) => q.box(s * 1.305, 0.42, z, 0.02, 0.2, 0.34, C.glass, { g: 0.35, b: 0 }))).each([-0.86, 0.86], (p, x) => p.box(x, 0.96, 0.98, 0.1, 0.07, 0.1, C.brass, { g: 0.9 }).each([0.15, 0.4, 0.65], (q, y) => q.box(x, y, 1.105, 0.185, 0.1, 0.015, C.brass, { b: 0 })));
      return def([{ g: b.done() }], 1.7, { smoke: [[-1.08, 1.9, -1.0]] });
    },
    radar: () => {
      const b = slab(2, 2).box(-0.05, 0.05, 0.1, 1.45, 0.55, 1.25, C.conc).box(-0.05, 0.59, 0.1, 1.52, 0.09, 1.32, C.team, T1).box(-0.05, 0.28, 0.735, 1.1, 0.16, 0.03, C.glass, { g: 0.5, b: 0 }).cyl(-0.05, 0.66, 0, 0.34, 0.24, 0.5, C.steel).box(0.6, 0.05, -0.7, 0.4, 0.4, 0.35, C.dark).cyl(0.72, 0.05, 0.75, 0.03, 0.015, 1.5, C.steel, { s: 6 }).sph(0.72, 1.55, 0.75, 0.035, C.red, { g: 1, s: 6, v: 4 }).box(-0.55, 0.68, 0.5, 0.3, 0.13, 0.26, C.steel).box(0.42, 0.68, 0.45, 0.34, 0.09, 0.3, C.drab2).each([0.34, 0.42, 0.5], (p, x) => p.box(x, 0.77, 0.45, 0.04, 0.02, 0.24, C.black, { b: 0 })).each([-0.72, 0.62], (p, x) => p.each([-0.35, 0.1, 0.55], (q, z) => q.box(x, 0.05, z, 0.05, 0.52, 0.08, C.conc2, { b: 0 }))).bar([-0.5, 0.7, -0.3], [-0.2, 0.95, -0.1], 0.025, 0.025, C.dark).each([0.5, 0.8, 1.1], (p, y) => p.box(0.72, y, 0.75, 0.24, 0.015, 0.02, C.steel, { b: 0 }));
      const dish = P().box(0, 0, 0, 0.3, 0.14, 0.4, C.dark), pts = []; for (let i = 0; i <= 7; i++) { const r = i / 7 * 0.72; pts.push(new THREE.Vector2(Math.max(r, 0.001), r * r * 0.55)); } for (let i = 7; i >= 0; i--) { const r = i / 7 * 0.7; pts.push(new THREE.Vector2(Math.max(r, 0.001), r * r * 0.55 + 0.03)); }
      const lg = new THREE.LatheGeometry(pts, 22); dish.add(lg, 0.1, 0.42, 0, C.cream, { rz: -1.05 }).cyl(0.42, 0.62, 0, 0.018, 0.018, 0.5, C.dark, { ax: 'x', s: 5, rz: 0.5 }).sph(0.62, 0.74, 0, 0.055, C.red, { g: 0.8, s: 8, v: 6 }).box(-0.05, 0.12, 0, 0.1, 0.34, 0.14, C.steel).ring(0.1 + 0.27 * 0.87, 0.42 + 0.27 * 0.5, 0, 0.72, 0.022, C.team, { t: 1, s: 22, rz: -1.05 });
      return def([{ g: b.done() }, { g: dish.done(), x: -0.05, y: 1.16, spin: 0.8 }], 2.1);
    },
    lab: () => {
      const b = slab(3, 2).box(-0.75, 0.05, 0, 1.2, 0.75, 1.5, C.conc).box(-0.75, 0.79, 0, 1.28, 0.1, 1.58, C.team, T1).each([-0.5, 0, 0.5], (p, z) => p.box(-0.75, 0.89, z, 0.8, 0.1, 0.22, C.glass, { g: 0.6 })).box(-0.75, 0.3, 0.76, 0.9, 0.2, 0.03, C.glass, { g: 0.4, b: 0 }).cyl(0.65, 0.05, 0, 0.72, 0.72, 0.4, C.conc, { s: 20 }).ring(0.65, 0.45, 0, 0.71, 0.045, C.team, { t: 1, s: 24 }).sph(0.65, 0.45, 0, 0.64, C.cream, { half: 1, s: 20, v: 7 }).cyl(0.65, 1.05, 0, 0.1, 0.05, 0.5, C.steel, { s: 8 }).sph(0.65, 1.6, 0, 0.09, 0x7fe3d8, { g: 1, s: 10 }).box(-0.05, 0.12, 0, 0.3, 0.3, 0.4, C.dark).each([-1.25, -0.75, -0.25], (p, x) => p.each([-0.77, 0.77], (q, z) => q.box(x, 0.05, z, 0.08, 0.72, 0.05, C.conc2, { b: 0 }))).cyl(-1.2, 0.89, 0.6, 0.07, 0.07, 0.25, C.steel, { s: 8 }).cyl(-1.2, 1.14, 0.6, 0.1, 0.04, 0.05, C.dark, { s: 8 }).box(-0.28, 0.89, -0.62, 0.22, 0.14, 0.2, C.drab2).each([0, 1, 2, 3, 4, 5, 6, 7], (p, i) => p.box(0.65 + Math.cos(i * 0.785) * 0.7, 0.05, Math.sin(i * 0.785) * 0.7, 0.07, 0.42, 0.1, C.steel, { ry: -i * 0.785, b: 0 })).cyl(1.25, 0.05, 0.75, 0.13, 0.13, 0.36, C.cream, { s: 10 }).cyl(1.25, 0.05, -0.75, 0.13, 0.13, 0.36, C.cream, { s: 10 });
      const r = P().ring(0, 0, 0, 0.34, 0.025, C.brass, { s: 20 }).ring(0, 0.16, 0, 0.24, 0.02, C.brass, { s: 18 });
      return def([{ g: b.done() }, { g: r.done(), x: 0.65, y: 1.22, tilt: 1 }], 1.9);
    },
    airpad: () => {
      const b = slab(3, 2).box(-0.4, 0.05, 0.05, 1.9, 0.08, 1.7, C.dark).ring(-0.4, 0.14, 0.05, 0.6, 0.03, C.cream, { s: 28 }).box(-0.6, 0.13, 0.05, 0.1, 0.02, 0.6, C.cream, { b: 0 }).box(-0.2, 0.13, 0.05, 0.1, 0.02, 0.6, C.cream, { b: 0 }).box(-0.4, 0.13, 0.05, 0.4, 0.02, 0.1, C.cream, { b: 0 }).each([[-1.28, -0.75], [-1.28, 0.85], [0.48, -0.75], [0.48, 0.85]], (p, a) => p.cyl(a[0], 0.13, a[1], 0.05, 0.05, 0.05, C.brass, { g: 1, s: 8 }))
        .box(1.0, 0.05, -0.35, 0.62, 1.05, 0.7, C.conc).box(1.0, 0.5, -0.35, 0.65, 0.12, 0.73, C.team, T1).prof([[-0.36, 0], [0.36, 0], [0.44, 0.3], [-0.44, 0.3]], -0.35, 0.88, C.glass, { x: 1.0, y: 1.08, b: 0.02, g: 0.35 }).box(1.0, 1.38, -0.35, 1.0, 0.09, 1.0, C.team, T1).cyl(1.25, 1.45, -0.6, 0.02, 0.01, 0.5, C.dark, { s: 5 }).cyl(1.0, 0.22, 0.6, 0.18, 0.18, 0.62, C.olive, { ax: 'x', s: 12 }).each([0.8, 1.2], (p, x) => p.box(x, 0.05, 0.6, 0.06, 0.1, 0.34, C.dark, { b: 0 })).box(0.95, 1.47, -0.3, 0.36, 0.1, 0.3, C.steel).cyl(0.72, 1.47, -0.65, 0.05, 0.05, 0.14, C.brass, { g: 1, s: 8 }).box(-1.15, 0.13, -0.55, 0.26, 0.16, 0.2, C.wood).box(-1.1, 0.13, 0.72, 0.36, 0.12, 0.16, C.drab2).each([-0.9, -0.4, 0.1], (p, x) => p.box(x, 0.125, 0.86, 0.28, 0.012, 0.05, C.brass, { b: 0 }).box(x, 0.125, -0.76, 0.28, 0.012, 0.05, C.brass, { b: 0 }));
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
  // Trees are loose triangles over a dark core. The triangles borrow the normal of the shape they sit on, so the crown is lit as one soft mass with a ragged edge.
  function loose(tris) { // [[a, b, c, normal, colour], ...]
    const p = P(); for (const [a, b, c, n, col] of tris) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([...n, ...n, ...n], 3)); p.add(g, 0, 0, 0, col); } return p;
  }
  const tint = (c, k) => new THREE.Color(c).multiplyScalar(k);
  function pine(snow, near) { // near: the leafier close-up version
    const r = G.map.rng(snow ? 21 : 20), L = [], base = snow ? 0x54776a : 0x35603a, T = near ? 11 : 5, K = near ? 17 : 9;
    for (let t = 0; t < T; t++) {
      const f = t / (T - 1), R = 0.46 - f * 0.32, y0 = 0.16 + f * 0.72, y1 = y0 + (near ? 0.27 : 0.42) - f * 0.06, off = t * 0.35;
      for (let i = 0; i < K; i++) { // each skirt is a ring of drooping boughs
        const a0 = off + (i - 0.62) / K * 6.283, a1 = off + (i + 0.62) / K * 6.283, a = (a0 + a1) / 2, q = R * (0.85 + r() * 0.35), m = q * 0.52, n = new THREE.Vector3(Math.cos(a), 0.75, Math.sin(a)).normalize().toArray(), k = 0.72 + f * 0.45 + r() * 0.22;
        const tip = [Math.cos(a) * q, y0 - 0.03 - r() * 0.05, Math.sin(a) * q], top = [0, y1, 0], l = [Math.cos(a0) * m, y0 + 0.1, Math.sin(a0) * m], e = [Math.cos(a1) * m, y0 + 0.1, Math.sin(a1) * m];
        L.push([l, top, e, n, tint(base, k * 0.75)], [l, e, tip, n, snow && r() < 0.75 ? tint(0xe6eef0, 0.85 + r() * 0.15) : tint(base, k * 1.25)]);
      }
    }
    return loose(L).cyl(0, 0, 0, 0.055, 0.035, 0.4, 0x4d3826, { s: 5 }).done(true);
  }
  function leafy(a, b, near) {
    const r = G.map.rng(a & 1023), L = [], blobs = [[0, 0.74, 0, 0.32, a], [0.21, 0.6, 0.12, 0.23, b], [-0.2, 0.62, 0.1, 0.24, a], [0.02, 0.6, -0.21, 0.25, b], [0.05, 0.96, 0.02, 0.22, b]];
    for (const [x, y, z, R, c] of blobs) { const n = Math.round(R * (near ? 620 : 125)); for (let i = 0; i < n; i++) {
      const v = 1 - (i + 0.5) / n * 1.7, h = Math.sqrt(Math.max(0, 1 - v * v)), t = i * 2.4 + r(), d = new THREE.Vector3(Math.cos(t) * h, v, Math.sin(t) * h), u = new THREE.Vector3(-d.z, 0.3 * (r() - 0.5), d.x).normalize(), w = new THREE.Vector3().crossVectors(d, u), o = d.clone().multiplyScalar(R * (0.92 + r() * 0.2)).add(new THREE.Vector3(x, y, z)), s = (0.1 + r() * 0.06) * (near ? 0.46 : 1), g = r() * 6.3;
      const at = k => { const e = g + k * 2.094; return o.clone().addScaledVector(u, Math.cos(e) * s).addScaledVector(w, Math.sin(e) * s).addScaledVector(d, -0.035 + r() * 0.05).toArray(); }, A = at(0), B = at(1), C = at(2), cr = new THREE.Vector3().subVectors(new THREE.Vector3(...B), new THREE.Vector3(...A)).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...C), new THREE.Vector3(...A)));
      const nn = d.clone().multiplyScalar(0.75).add(new THREE.Vector3(x, (y - 0.6) * 1.2 + 0.25, z)).normalize().toArray(), col = tint(c, (0.7 + r() * 0.5) * (0.72 + 0.5 * Math.min(1, Math.max(0, (o.y - 0.4) / 0.7)))); L.push(cr.dot(d) > 0 ? [A, B, C, nn, col] : [A, C, B, nn, col]);
    } }
    const p = loose(L).cyl(0, 0, 0, 0.065, 0.045, 0.55, 0x5d4430, { s: 5 }); for (const [x, y, z, R, c] of blobs) p.add(new THREE.IcosahedronGeometry(R * 0.9, 0), x, y, z, tint(c, 0.5)); return p.done(true);
  }
  function stump() { return P().cyl(0, 0, 0, 0.075, 0.06, 0.13, 0x4d3826, { s: 7 }).cyl(0, 0.13, 0, 0.055, 0.03, 0.02, 0xb08a58, { s: 7 }).box(0.02, 0.13, 0.01, 0.03, 0.07, 0.02, 0xa07c4e, { b: 0, rz: 0.3 }).done(true); }
  function cactus() { const g = 0x5f7d48; return P().cyl(0, 0, 0, 0.09, 0.08, 0.8, g, { s: 8 }).sph(0, 0.8, 0, 0.08, g, { s: 8, v: 5 }).cyl(0.13, 0.35, 0, 0.055, 0.055, 0.2, g, { ax: 'x', s: 7 }).cyl(0.23, 0.33, 0, 0.055, 0.05, 0.3, g, { s: 7 }).cyl(-0.12, 0.5, 0, 0.05, 0.05, 0.18, g, { ax: 'x', s: 7 }).cyl(-0.21, 0.48, 0, 0.05, 0.045, 0.22, g, { s: 7 }).done(); }
  function tuft(theme) { // a few blades of grass, or dry scrub
    const g = new THREE.BufferGeometry(), p = [], n = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.05 + i * 0.012, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.13 + (i % 3) * 0.045, c = Math.cos(a + 1.3) * 0.018, s = Math.sin(a + 1.3) * 0.018; p.push(x - c, 0, z - s, x + c, 0, z + s, x * 2.1, h, z * 2.1); for (let k = 0; k < 3; k++) n.push(0, 1, 0); p.push(x + c, 0, z + s, x - c, 0, z - s, x * 2.1, h, z * 2.1); for (let k = 0; k < 3; k++) n.push(0, 1, 0); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return P().add(g, 0, 0, 0, theme === 'desert' ? 0x9a7f4c : theme === 'snow' ? 0x8a8468 : 0x77803c).done(true);
  }
  function bush(theme) { // low scrub: a few mounds of loose leaves, bare twigs in the snow
    const r = G.map.rng(61), L = [], cs = theme === 'desert' ? [0x97914f, 0xb09a5a] : theme === 'snow' ? [0x5d6656, 0xd5dee2] : [0x58793a, 0x7b8f48];
    for (const [x, z, R, c] of [[0, 0, 0.2, 0], [0.19, 0.07, 0.15, 1], [-0.13, 0.15, 0.14, 1]]) for (let i = 0, n = Math.round(R * 120); i < n; i++) {
      const t = i * 2.4 + r(), v = (i + 0.5) / n, h = Math.sqrt(1 - v * v), d = [Math.cos(t) * h, v, Math.sin(t) * h], o = [x + d[0] * R, d[1] * R * 0.95, z + d[2] * R], s = 0.068 + r() * 0.045, g = r() * 6.3, f = k => { const e = g + k * 2.094, u = Math.cos(e) * s, w = Math.sin(e) * s; return [o[0] - d[2] * u + d[0] * w * -d[1], o[1] + w * (0.35 + h * 0.65), o[2] + d[0] * u - d[2] * w * d[1]]; }, A = f(0), B = f(1), C_ = f(2);
      const nx = (B[1] - A[1]) * (C_[2] - A[2]) - (B[2] - A[2]) * (C_[1] - A[1]), ny = (B[2] - A[2]) * (C_[0] - A[0]) - (B[0] - A[0]) * (C_[2] - A[2]), nz = (B[0] - A[0]) * (C_[1] - A[1]) - (B[1] - A[1]) * (C_[0] - A[0]), nn = [d[0] * 0.7, d[1] * 0.7 + 0.45, d[2] * 0.7], col = tint(theme === 'snow' && v > 0.38 ? cs[1] : cs[theme === 'snow' ? 0 : c], (0.6 + r() * 0.5) * (0.65 + 0.5 * v)); L.push(nx * d[0] + ny * d[1] + nz * d[2] > 0 ? [A, B, C_, nn, col] : [A, C_, B, nn, col]); }
    const p = loose(L); for (const [x, z, R, c] of [[0, 0, 0.2, 0], [0.19, 0.07, 0.15, 1], [-0.13, 0.15, 0.14, 1]]) { const g = new THREE.IcosahedronGeometry(R * 1.02, 0); p.add(g, x, 0.02, z, theme === 'snow' ? 0x8f9a9c : tint(cs[c], 0.62)); } return p.done(true);
  }
  const spike = (L, x, z, a, lean, h, w, col) => { const c = Math.cos(a) * w, s = Math.sin(a) * w, X = x + Math.cos(a + 1.3) * lean, Z = z + Math.sin(a + 1.3) * lean, up = [0, 1, 0]; L.push([[x - c, 0, z - s], [x + c, 0, z + s], [X, h, Z], up, col]); return [X, h, Z]; };
  function reed(theme) { // a clump standing in the shallows, some with brown heads
    const r = G.map.rng(62), L = [], g = theme === 'snow' ? 0x9a9272 : theme === 'desert' ? 0x9aa65a : 0x8fa04e; for (let i = 0; i < 11; i++) { const a = r() * 6.3, q = 0.05 + r() * 0.16, h = 0.5 + r() * 0.3, t = spike(L, Math.cos(a) * q, Math.sin(a) * q, r() * 6.3, 0.05 + r() * 0.12, h, 0.018, tint(g, 0.75 + r() * 0.5)); if (i % 3 === 0) { const c = tint(0x7a5230, 1), w = 0.02, up = [0, 1, 0]; for (const [u, v] of [[w, 0], [0, w]]) L.push([[t[0] - u, h - 0.1, t[2] - v], [t[0] + u, h - 0.1, t[2] + v], [t[0], h + 0.04, t[2]], up, c]); } } return loose(L).done(true);
  }
  function bloom(a, b) { // wild flowers: a few small heads over thin leaves
    const r = G.map.rng(63), L = [], up = [0, 1, 0]; for (let i = 0; i < 9; i++) { const g = r() * 6.3, q = Math.sqrt(r()) * 0.26, x = Math.cos(g) * q, z = Math.sin(g) * q, h = 0.07 + r() * 0.07, s = 0.022 + r() * 0.014, c = tint(i % 3 ? a : b, 0.85 + r() * 0.25); spike(L, x, z, r() * 6.3, 0.03, h, 0.012, tint(0x55702f, 1)); L.push([[x - s, h, z - s], [x - s, h, z + s], [x + s, h, z + s], up, c], [[x - s, h, z - s], [x + s, h, z + s], [x + s, h, z - s], up, c]); } return loose(L).done(true);
  }
  const log = theme => P().cyl(0, 0.07, 0, 0.075, 0.06, 0.62, theme === 'snow' ? 0x5d5348 : 0x54402c, { ax: 'x', s: 7 }).cyl(0.315, 0.07, 0, 0.055, 0.05, 0.015, 0xa88656, { ax: 'x', s: 7 }).cyl(-0.12, 0.09, 0.03, 0.022, 0.014, 0.18, 0x54402c, { s: 4, rx: 0.7 }).cyl(0.02, 0, 0.3, 0.075, 0.06, 0.13, 0x4d3826, { s: 7 }).cyl(0.02, 0.13, 0.3, 0.055, 0.03, 0.015, 0xb08a58, { s: 7 }).done(true); // a felled trunk beside its stump
  function pebble(c) { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(1, 0.6, 0.8); return P().add(g, 0, 0.2, 0, c).done(true); }
  function boulder(c, k) { // broken stones: a rough ball with flat faces cut off it, and a smaller one leaning on its side
    const r = G.map.rng(40 + k), p = P(), stone = (x, y, z, R, detail, cuts) => {
      const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position.array, face = []; for (let i = 0; i < cuts; i++) { const t = i * 2.4 + r(), v = -0.35 + 1.35 * (i + 0.5) / cuts, h = Math.sqrt(1 - v * v); face.push([Math.cos(t) * h, v, Math.sin(t) * h, 0.6 + r() * 0.2]); }
      for (let i = 0; i < a.length; i += 3) { for (const f of face) { const q = a[i] * f[0] + a[i + 1] * f[1] + a[i + 2] * f[2] - f[3]; if (q > 0) { a[i] -= f[0] * q; a[i + 1] -= f[1] * q; a[i + 2] -= f[2] * q; } } a[i] *= R * 1.25; a[i + 1] *= R * 0.95; a[i + 2] *= R; }
      const m = g; m.rotateY(r() * 6.3); m.computeVertexNormals(); const at = p.c.length; p.add(m, x, y, z, c); for (let i = at; i < p.c.length; i += 9) { const f = 0.82 + r() * 0.3 + 0.16 * Math.max(0, p.n[i + 1]); for (let q = 0; q < 9; q++) p.c[i + q] *= f; }
    }; stone(-0.04, 0.17, 0, 0.42, 1, 9); stone(0.34, 0.05, 0.22, 0.2, 0, 5);
    const q = P(); for (let i = 0; i < p.p.length; i += 9) { if (Math.max(p.p[i + 1], p.p[i + 4], p.p[i + 7]) < 0.02) continue; for (const k of ['p', 'n', 'c', 'm']) for (let j = 0; j < 9; j++) q[k].push(p[k][i + j]); } return q.done(); // faces wholly under the ground are never seen
  }
  // Ore and gems lie low and dull on purpose, below a soldier's knee, so that a battle on top of them can still be read
  function crystal(gem) {
    const cs = gem ? [0x25908a, 0x48b0a4, 0x1f7088] : [0xb07c1c, 0xcf9c34, 0x8a5c12], g = gem ? 0.1 : 0.04, p = P();
    [[0, 0, 0.13, 0.5, 0, 0], [0.2, 0.1, 0.1, 0.34, 0.35, -0.4], [-0.2, 0.08, 0.1, 0.36, 0.3, 0.45], [0.06, -0.22, 0.09, 0.3, -0.5, 0], [-0.12, 0.26, 0.08, 0.24, 0.5, 0.2], [0.26, -0.16, 0.07, 0.22, -0.4, -0.5]].forEach((q, i) => { q[3] *= 0.56; p.cyl(q[0], -0.03, q[1], q[2] * 0.8, q[2], q[3] * 0.7, cs[i % 3], { s: 5, rx: q[4], rz: q[5], g }); const v = new THREE.Vector3(0, q[3] * 0.7, 0).applyEuler(new THREE.Euler(q[4], 0, q[5])); p.cyl(q[0] + v.x, v.y - 0.03, q[1] + v.z, q[2], 0.004, q[3] * 0.4, cs[(i + 1) % 3], { s: 5, rx: q[4], rz: q[5], g }); }); return p.done();
  }
  const flag = () => P().cyl(0, -0.3, 0, 0.022, 0.016, 0.95, C.dark, { s: 6 }).box(0.17, 0.4, 0, 0.32, 0.2, 0.015, C.team, { t: 1, b: 0 }).done();
  function bridge(len, w) {
    const p = P().box(0, -0.12, 0, len, 0.16, w, C.conc2).box(0, 0.02, 0, len, 0.03, w * 0.82, 0x57534c, { b: 0 }), n = Math.max(2, Math.round(len / 2.2)), W = w * 0.82, top = { b: 0 }, ns = G.map.valueNoise(Math.round(len * 10 + w)), road = p.m.length;
    { // the road itself: a fine sheet with its wear in the corner colours, so it costs nothing to draw. Each slab was poured on a different day, wheels have polished two lanes, dirt has gathered at the kerbs and holes were patched with tar
      const nx = Math.round(len * 3), nz = 10, g = new THREE.PlaneGeometry(len, W, nx, nz); g.rotateX(-Math.PI / 2); const at = p.c.length, from = p.p.length; p.add(g, 0, 0.056, 0, 0x77767a);
      for (let i = 0; i <= n; i++) { const t = [(i + 0.3 + ns(i * 3.1, 5) * 0.5) * len / n - len / 2, (ns(i * 4.7, 11) - 0.5) * W * 0.9, 0.22 + ns(i * 2.3, 17) * 0.3, 0.16 + ns(i * 5.9, 23) * 0.2]; if (Math.abs(t[0]) + t[2] < len / 2) p.box(t[0], 0.05, t[1], t[2] * 2, 0.012, t[3] * 2, 0x56555a, top); }
      for (let i = 0; i < g.index.count * 3; i += 3) {
        const x = p.p[from + i], z = p.p[from + i + 2], q = Math.abs(z) / (W / 2), slab = Math.min(n - 1, Math.max(0, Math.floor((x + len / 2) / len * n))), lane = Math.exp(-(((Math.abs(z) - W * 0.24) / (W * 0.075)) ** 2));
        let f = (0.86 + ns(slab * 7.3, 3) * 0.26) * (0.62 + ns(x * 1.7 + 9, z * 1.7 + 9) * 0.5 + ns(x * 6 + 40, z * 6 + 40) * 0.24) * (1 - lane * 0.3), d = Math.min(1, Math.max(0, (q - 0.72) / 0.28)) * (0.4 + 0.6 * ns(x * 1.6, z + 30));
        p.c[at + i] *= f * (1 - d * 0.25); p.c[at + i + 1] *= f * (1 - d * 0.38); p.c[at + i + 2] *= f * (1 - d * 0.52);
      }
    }
    for (let i = 0; i <= n; i++) p.box(-len / 2 + 0.06 + i * (len - 0.12) / n, 0.052, 0, 0.06, 0.012, W, 0x2b2925, top); // joints between the slabs
    for (let i = 0; i < n * 2; i++) { const k = 0.55 + ns(i * 3.3, 60) * 0.45; p.box(-len / 2 + (i + 0.5) * len / n / 2, 0.052, 0, len / n * 0.24 * k, 0.012, 0.1 * k, 0xa39c86, top); } // a worn line down the middle
    for (const s of [-1, 1]) for (let i = 0; i < n * 3; i++) if (ns(i * 2.7, 80 + s) > 0.22) p.box(-len / 2 + (i + 0.5) * len / n / 3, 0.052, s * w * 0.375, len / n / 3, 0.012, 0.06, 0x8d8673, top); // edge lines, gone in places
    for (let i = road + 2; i < p.m.length; i += 3) p.m[i] = 0.3; // counted as higher than it is, or the shader would cover it in mud
    for (const s of [-1, 1]) { p.box(0, 0.04, s * (w / 2 - 0.1), len, 0.16, 0.14, C.conc); for (let i = 0; i <= 6; i++) p.box(-len / 2 + 0.1 + i * (len - 0.2) / 6, 0.04, s * (w / 2 - 0.1), 0.18, 0.32, 0.2, C.conc); for (const x of [-len / 4, 0, len / 4]) p.box(x, -1.3, s * w * 0.3, 0.4, 1.2, 0.5, C.conc2); }
    return p.done();
  }
  // The same bridge after it has fallen: a stub at each bank, slabs lying in the water and the stumps of the piers. Same size and place as bridge()
  function broken(len, w) {
    const r = G.map.rng(Math.round(len * 10 + w)), p = P(), L = len / 2, e = Math.min(1.5, len * 0.16), J = k => (r() - 0.5) * k, road = 0x57534c, bar = (x, y, z, d) => p.bar([x, y, z], [x + d * (0.25 + r() * 0.35), y - r() * 0.25, z + J(0.3)], 0.018, 0.018, C.rust, { s: 4 });
    for (const s of [-1, 1]) {
      const n = 5; for (let i = 0; i < n; i++) { const q = e * (0.55 + r() * 0.6), z = (i + 0.5) / n * w - w / 2; p.box(s * (L - q / 2), -0.12, z, q, 0.16, w / n, C.conc2, { b: 0 }).box(s * (L - q / 2), 0.03, z * 0.82, q - 0.05, 0.03, w / n * 0.83, road, { b: 0 }); bar(s * (L - q), -0.04, z, -s); } // the edge is torn, not cut
      for (const z of [-1, 1]) p.box(s * (L - e * 0.35), 0.04, z * (w / 2 - 0.1), e * 0.7, 0.16, 0.14, C.conc).box(s * (L - 0.1), 0.04, z * (w / 2 - 0.1), 0.18, 0.32, 0.2, C.conc);
      const m = L - e - 0.5; p.box(s * m, -0.42, J(0.3), 1.25, 0.14, w * 0.8, C.conc2, { rz: s * 0.42, rx: J(0.2), b: 0 }).box(s * (m + 0.02), -0.27, J(0.2), 1.1, 0.03, w * 0.6, road, { rz: s * 0.42, b: 0 }); // the slab next to it, one end in the water
    }
    for (const x of [-len / 4, 0, len / 4]) for (const s of [-1, 1]) { const h = 0.95 + r() * 0.3; p.box(x, -1.3, s * w * 0.3, 0.4, h, 0.5, C.conc2, { b: 0 }); p.bar([x, -1.35 + h, s * w * 0.3], [x + J(0.3), -1.1 + h + r() * 0.15, s * w * 0.3 + J(0.3)], 0.018, 0.018, C.rust, { s: 4 }); }
    for (let i = 0, n = Math.round(len * 0.9); i < n; i++) { const x = J(len * 0.7), z = J(w * 0.9), a = 0.3 + r() * 0.5; p.box(x, -0.45, z, a, 0.14, a * (0.6 + r() * 0.6), [C.conc2, C.conc, road][r() * 3 | 0], { rx: J(0.9), ry: r() * 6, rz: J(0.9), b: 0 }); }
    return p.done();
  }
  // One length of the timber deck that engineers lay while they put a bridge back up
  function planks(w) { const p = P(); for (let i = 0; i < 5; i++) p.box(-0.4 + i * 0.2, 0.08, 0, 0.17, 0.05, w * (0.8 + (i * 7 % 3) * 0.02), i & 1 ? 0x7d6038 : C.wood, { b: 0 }); for (const s of [-1, 1]) p.box(0, 0, s * w * 0.3, 1, 0.08, 0.12, C.rust, { b: 0 }).box(0, -1.2, s * w * 0.3, 0.12, 1.2, 0.12, C.wood, { b: 0 }).bar([0, -0.6, s * w * 0.3], [0, 0, 0], 0.035, 0.035, C.wood, { s: 4 }); return p.done(); }
  make.bridge = () => def([{ g: bridge(5, 2.8) }], 0.5); // for its picture only
  // What stays of a derrick that was destroyed, until someone repairs it
  make.ruin = () => def([{ g: slab(2, 2).box(0.1, 0.05, 0, 1.3, 0.1, 0.5, 0x2b2824).box(-0.42, 0.1, 0.02, 0.42, 0.26, 0.44, 0x3a2c22, { rz: 0.14 }).cyl(-0.7, 0.12, 0.62, 0.24, 0.21, 0.42, 0x3b3a36, { s: 14, rx: 0.5 }).cyl(0.05, 0.16, 0.7, 0.2, 0.2, 0.4, 0x4a443a, { s: 14, rz: 1.45 }).cyl(0.75, 0.05, 0, 0.09, 0.07, 0.3, C.steel, { s: 8 })
    .box(0.1, 0.12, 0.13, 0.09, 0.95, 0.06, 0x33291f, { rx: 0.12 }).box(0.1, 0.12, -0.13, 0.09, 0.4, 0.06, 0x33291f, { rx: -0.3 }).box(0.3, 0.42, 0.05, 1.25, 0.1, 0.12, 0x5a4a2c, { rz: -0.62, ry: 0.35 }).cyl(0.62, 0.05, -0.68, 0.012, 0.012, 0.55, C.steel, { s: 5, rz: 0.5 }).each([[-0.2, -0.6, 0.3, 1], [0.5, 0.45, 0.26, 2], [-0.75, -0.45, 0.22, 3], [0.75, -0.35, 0.2, 4]], (p, a) => p.box(a[0], 0.05, a[1], a[2], 0.08, a[2] * 0.7, a[3] & 1 ? C.rust : 0x2b2824, { ry: a[3], rx: 0.2, b: 0 })).done() }], 1);

  // What a Sapper lays
  function mine() { return P().cyl(0, 0, 0, 0.17, 0.15, 0.06, C.drab2, { s: 10 }).cyl(0, 0.06, 0, 0.07, 0.06, 0.035, C.brass, { s: 8 }).done(); }

  // Walls: a post in every cell and half a length of wall towards each neighbour that has one. arm runs from the middle of its cell to the edge along x
  const WALL = 0.5;
  const stand = (p, x) => p.box(x, -0.15, 0, 0.42, 0.2, 0.42, C.conc2, { b: 0.02 }).box(x, 0, 0, 0.32, WALL + 0.06, 0.32, C.conc, { b: 0.03 }).box(x, WALL + 0.05, 0, 0.36, 0.05, 0.36, C.team, { t: 1, b: 0.015 });
  const run = (p, x) => p.box(x + 0.25, -0.15, 0, 0.5, 0.2, 0.34, C.conc2, { b: 0 }).box(x + 0.25, 0, 0, 0.5, WALL, 0.2, C.conc, { b: 0 }).box(x + 0.32, 0.12, 0, 0.28, 0.24, 0.225, C.conc2, { b: 0 }).box(x + 0.25, WALL, 0, 0.5, 0.03, 0.12, C.team, { t: 1, b: 0 });
  const post = () => stand(P(), 0).done(), arm = () => run(P(), 0).done();
  make.wall = () => def([{ g: [-1, 0, 1].reduce((p, x) => stand(p, x), [-1, -0.5, 0, 0.5].reduce((p, x) => run(p, x), P())).done() }], WALL + 0.1); // three pieces, for its picture

  // Sandbags round a soldier who has bedded in: a horseshoe, open at the back
  function bags() { const p = P(); for (const [n, r, y, k] of [[7, 0.36, 0, 0], [6, 0.35, 0.09, 0.5]]) for (let i = 0; i < n; i++) { const a = (i + k - 3) * 0.62; p.box(Math.cos(a) * r, y, Math.sin(a) * r, 0.12, 0.1, 0.23, C.sand, { ry: -a, b: 0.03 }); } return p.done(); }

  // What is left of a building: broken slabs, bent beams and wall stumps on its footprint.
  function rubble(w, h) {
    const r = G.map.rng(w * 7 + h), p = P(), n = Math.round(w * h * 5), J = k => (r() - 0.5) * k; p.box(0, -0.06, 0, w - 0.2, 0.09, h - 0.2, 0x4a443c, { b: 0.02 });
    for (let i = 0; i < n; i++) { const s = 0.14 + r() * 0.3; p.box(J(w - 0.6), 0.01 + r() * 0.05, J(h - 0.6), s, 0.05 + r() * 0.12, s * (0.5 + r() * 0.7), [C.conc2, 0x6f685c, 0x4c4741, C.rust][r() * 4 | 0], { rx: J(0.9), ry: r() * 6, rz: J(0.9), b: 0 }); }
    for (let i = 0; i < w * h; i++) { const x = J(w - 0.7), z = J(h - 0.7); p.bar([x, 0.03, z], [x + J(0.8), 0.1 + r() * 0.4, z + J(0.8)], 0.018, 0.018, i & 1 ? C.dark : C.rust, { s: 4 }); }
    for (const [x, z, a] of [[-1, -1, 0], [1, -1, 1], [-1, 1, 1], [1, 1, 0]]) if (w * h > 1) p.box(x * (w / 2 - 0.3), 0, z * (h / 2 - 0.3), a ? 0.1 : 0.4, 0.15 + r() * 0.35, a ? 0.4 : 0.1, C.conc2, { b: 0, rz: J(0.2) });
    return p.done();
  }
  // Poles and planks round a building going up. One unit in size: the view stretches it to fit.
  function scaffold() {
    const p = P(); for (const x of [-0.5, 0, 0.5]) for (const z of [-0.5, 0, 0.5]) if (x || z) p.box(x, 0, z, 0.02, 1, 0.02, C.brass, { b: 0 });
    for (const y of [0.33, 0.66, 0.97]) for (const s of [-0.5, 0.5]) p.box(0, y, s, 1, 0.02, 0.035, C.wood, { b: 0 }).box(s, y, 0, 0.035, 0.02, 1, C.wood, { b: 0 });
    return p.done(true);
  }
  const shell = () => P().cyl(0, 0, 0, 0.04, 0.015, 0.24, C.brass, { ax: 'x', s: 6, g: 1 }).done();
  const missile = () => P().cyl(0, 0, 0, 0.045, 0.045, 0.3, C.cream, { ax: 'x', s: 8 }).cyl(0.19, 0, 0, 0.045, 0.005, 0.1, C.red, { ax: 'x', s: 8 }).box(-0.13, -0.09, 0, 0.09, 0.18, 0.012, C.dark, { b: 0 }).box(-0.13, -0.006, 0, 0.09, 0.012, 0.18, C.dark, { b: 0 }).done();
  const nuke = () => P().cyl(0, -0.55, 0, 0.24, 0.24, 1.0, C.cream, { s: 14 }).cyl(0, 0.45, 0, 0.24, 0.02, 0.55, C.red, { s: 14 }).box(0, -0.6, 0, 0.72, 0.3, 0.03, C.dark, { b: 0 }).box(0, -0.6, 0, 0.03, 0.3, 0.72, C.dark, { b: 0 }).done();

  // A scout drone with long thin wings, nose along x: on its rail at the station, and in the air
  const scout = () => P().cyl(0, 0, 0, 0.075, 0.075, 0.5, C.cream, { ax: 'x', s: 10 }).sph(0.27, 0.025, 0, 0.1, C.cream, { s: 10, v: 7 }).cyl(-0.32, 0, 0, 0.03, 0.075, 0.16, C.cream, { ax: 'x', s: 10 }).box(0.02, 0.05, 0, 0.17, 0.025, 1.5, C.team, { t: 1, b: 0.008 }).box(-0.34, 0.04, 0.09, 0.12, 0.2, 0.02, C.team, { t: 1, rx: 0.6, b: 0 }).box(-0.34, 0.04, -0.09, 0.12, 0.2, 0.02, C.team, { t: 1, rx: -0.6, b: 0 }).cyl(-0.14, 0.09, 0, 0.05, 0.05, 0.22, C.dark, { ax: 'x', s: 8 }).sph(0.2, -0.09, 0, 0.05, C.black, { s: 8, v: 6 });

  // A tuft of grass blades, seen only close up. Normals point up, so it is lit like the ground it stands on.
  function blades(n) {
    const r = G.map.rng(77), p = [], h = []; for (let i = 0; i < n; i++) { const a = r() * 6.283, x = (r() - 0.5) * 0.3, z = (r() - 0.5) * 0.3, H = 0.07 + r() * 0.12, W = 0.006 + r() * 0.006, lx = Math.cos(a), lz = Math.sin(a), b = H * (0.3 + r() * 0.5), mx = x + lx * b * 0.35, mz = z + lz * b * 0.35, wx = -lz * W, wz = lx * W;
      p.push(x - wx, -0.01, z - wz, x + wx, -0.01, z + wz, mx + wx * 0.8, H * 0.6, mz + wz * 0.8, x - wx, -0.01, z - wz, mx + wx * 0.8, H * 0.6, mz + wz * 0.8, mx - wx * 0.8, H * 0.6, mz - wz * 0.8, mx - wx * 0.8, H * 0.6, mz - wz * 0.8, mx + wx * 0.8, H * 0.6, mz + wz * 0.8, x + lx * b, H, z + lz * b); const v = r(); for (const q of [0, 0, 0.6, 0, 0.6, 0.6, 0.6, 0.6, 1]) h.push(q, v); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(h, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); return g;
  }
  const hi = type => { HI = 1; try { return make[type](); } finally { HI = 0; } };
  const own = type => { HI = 2; try { return make[type](); } finally { HI = 0; } }; // the arms of whoever you are yourself
  const lo = type => { LO = 1; try { return make[type](); } finally { LO = 0; } };
  G.models = { make, hi, own, lo, blades, pine, leafy, stump, cactus, boulder, tuft, bush, reed, bloom, log, pebble, crystal, flag, bridge, broken, planks, shell, missile, nuke, drone: () => scout().done(), rubble, scaffold, mine, post, arm, bags, C, kit: { P, def, scout, soldier, body, sleeve, fine, tracks, wheels, slab } };
})(globalThis.G = globalThis.G || {});
