// Trees, bushes and grass as seen by someone standing among them (js/ride.js): real leaves, cut out of one small picture.
// Everything here is made the first time somebody takes the controls, and only drawn then, so the view from above pays nothing for it.
(function (G) {
  const U = G.shared, { N } = G.map;

  // ---------- the picture ----------
  // Six tiles: a broadleaf spray, a fir bough (from the trunk on the left to its tip on the right), the same under snow; a clump of grass, a dry twig, a spray of smaller leaves. Red is how light, green what is leaf at all, blue where snow lies.
  let atlas = null;
  function picture() {
    if (atlas) return atlas; const n = 256, c = document.createElement('canvas'); c.width = n * 3; c.height = n * 2; const g = c.getContext('2d'), r = G.map.rng(90), ink = (l, b = 0) => `rgb(${Math.max(0, Math.min(255, l)) | 0},255,${Math.max(0, Math.min(255, b)) | 0})`;
    g.fillStyle = 'rgb(120,0,40)'; g.fillRect(0, 0, n * 3, n * 2); g.lineCap = 'round';
    const tile = (i, j, f) => { g.save(); g.beginPath(); g.rect(i * n, j * n, n, n); g.clip(); g.translate(i * n, j * n); f(); g.restore(); };
    const leaf = (x, y, a, l, w, light, snow) => { g.save(); g.translate(x, y); g.rotate(a); for (const s of [1, -1]) { g.fillStyle = ink(light * (s > 0 ? 1 : 0.8), snow); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, s * w, l, 0); g.lineTo(0, 0); g.fill(); } g.restore(); };
    const line = (x, y, X, Y, w, light, snow) => { g.strokeStyle = ink(light, snow); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); };
    const spray = (L, w, count, twigs) => { // leaves lie over each other, the dark ones first
      const m = n / 2; for (let i = 0; i < twigs; i++) { const a = i * 0.7 + r() * 0.4, q = m * (0.5 + r() * 0.3); line(m, m, m + Math.cos(a) * q, m + Math.sin(a) * q, 3, 60); }
      for (let i = 0; i < count; i++) { const k = i / count, a = r() * 6.283, q = m * Math.sqrt(r()) * 0.86, l = L * (0.75 + r() * 0.5); leaf(m + Math.cos(a) * q, m + Math.sin(a) * q, a + (r() - 0.5) * 2.6, Math.min(l, (m - q) + 5), w * (0.8 + r() * 0.4), 70 + k * 110 + r() * 60, 0); }
    };
    tile(0, 0, () => spray(23, 13, 190, 9)); tile(2, 1, () => spray(30, 12, 90, 7));
    const bough = snow => { // needles along a stem and its side twigs, and snow lying along them in lumps
      const m = n / 2, lie = [], needles = (x, y, a, L, dense) => { for (let t = 0; t < L; t += dense) { const X = x + Math.cos(a) * t, Y = y + Math.sin(a) * t; for (const s of [-1, 1]) { const b = a + s * (0.6 + r() * 0.45), l = 12 + r() * 9; line(X, Y, X + Math.cos(b) * l, Y + Math.sin(b) * l, 2.2, 70 + r() * 150); } if (r() < 0.3) lie.push([X, Y, a, 7 + r() * 9]); } };
      for (let i = 0; i < 15; i++) { const x = 4 + i * 15, l = (1 - i / 17) * 116 * (0.75 + r() * 0.35); for (const s of [-1, 1]) { const a = s * (0.85 + r() * 0.25); line(x, m, x + Math.cos(a) * l * 0.85, m + Math.sin(a) * l * 0.85, 3, 55); needles(x, m, a, l * 0.88, 4); } }
      line(0, m, n * 0.9, m, 6, 50); needles(10, m, 0, n * 0.84, 4); if (snow) for (const [x, y, a, q] of lie) for (let k = 0; k < 5; k++) { g.fillStyle = ink(150 + r() * 105, 255); g.beginPath(); g.ellipse(x + Math.cos(a) * (k - 2) * q * 0.42 + (r() - 0.5) * 5, y + Math.sin(a) * (k - 2) * q * 0.42 + (r() - 0.5) * 5, q * (0.22 + r() * 0.25), q * (0.18 + r() * 0.2), a, 0, 6.3); g.fill(); }
    };
    tile(1, 0, () => bough(0)); tile(2, 0, () => bough(1));
    tile(0, 1, () => { // blades of grass, rooted along the lower edge
      for (let i = 0; i < 74; i++) { const x = n * (0.1 + r() * 0.8), h = n * (0.35 + r() * 0.6) * (1 - Math.abs(x / n - 0.5) * 0.7), b = (r() - 0.5) * 90 + (x - n / 2) * 0.35, w = 3 + r() * 3.5, l = 90 + r() * 130; g.fillStyle = ink(l); g.beginPath(); g.moveTo(x - w, n + 2); g.quadraticCurveTo(x - w * 0.7 + b * 0.25, n - h * 0.6, Math.min(n - 3, Math.max(3, x + b)), n - h); g.quadraticCurveTo(x + w * 0.7 + b * 0.3, n - h * 0.55, x + w, n + 2); g.fill(); if (i % 9 === 0) for (let k = 0; k < 6; k++) leaf(Math.min(n - 12, Math.max(12, x + b * (0.94 - k * 0.04))), n - h + k * 7, -1.6 + (k & 1 ? 0.6 : -0.6), 11, 3, 200); }
    });
    tile(1, 1, () => { // bare twigs with a few small leaves
      const grow = (x, y, a, l, w) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; if (X < 8 || X > n - 8 || Y < 8) return; line(x, y, X, Y, w, 70 + r() * 60, r() < 0.5 ? 200 : 0); if (l < 13) { if (r() < 0.5) leaf(X, Y, a + (r() - 0.5) * 3, 13, 5, 110 + r() * 110, 120); return; } for (const k of [-0.42, 0.12, 0.5]) if (r() < 0.86) grow(X, Y, a + k + (r() - 0.5) * 0.4, l * (0.62 + r() * 0.18), w * 0.72); };
      for (let i = 0; i < 4; i++) grow(n * (0.38 + i * 0.08), n, -1.571 + (i - 1.5) * 0.34, 66, 5);
    });
    atlas = new THREE.CanvasTexture(c); atlas.anisotropy = 4; return atlas;
  }

  // ---------- shapes ----------
  // aLeaf: what kind of surface (0 bark, 1 leaf), and how deep inside the crown it is (0 deep, 1 outside)
  const make = () => ({ p: [], n: [], c: [], u: [], l: [], ix: [] }), V = (x, y, z) => new THREE.Vector3(x, y, z), tint = (c, k) => new THREE.Color(c).multiplyScalar(k);
  function done(m) {
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', m.p, 3], ['normal', m.n, 3], ['color', m.c, 3], ['uv', m.u, 2], ['aLeaf', m.l, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(m.ix); return g;
  }
  // A strip of the picture: rows of points from its left edge to its right one. tile: 0 to 5
  function sheet(m, tile, rows, nrm, col, deep) {
    const at = m.p.length / 3, e = 0.004, X = tile % 3 / 3, Y = tile > 2 ? 0 : 0.5, R = rows.length - 1;
    rows.forEach((row, i) => row.forEach((q, j) => { const w = nrm(q); m.p.push(q.x, q.y, q.z); m.n.push(w.x, w.y, w.z); m.c.push(col.r, col.g, col.b); m.u.push(X + e + (1 / 3 - 2 * e) * i / R, Y + e + (0.5 - 2 * e) * j / (row.length - 1)); m.l.push(1, typeof deep === 'function' ? deep(q) : deep); }));
    const W = rows[0].length; for (let i = 0; i < R; i++) for (let j = 0; j < W - 1; j++) { const a = at + i * W + j; m.ix.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  }
  // Something solid: a trunk, a branch, or the dark heart of a crown
  function solid(m, geo, col, leaf = 0, deep = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo, at = m.p.length / 3, k = g.attributes.position.count, c = new THREE.Color(col); m.p.push(...g.attributes.position.array); m.n.push(...g.attributes.normal.array); for (let i = 0; i < k; i++) { m.c.push(c.r, c.g, c.b); m.u.push(0, 0); m.l.push(leaf, deep); m.ix.push(at + i); }
  }
  function limb(m, a, b, r0, r1, col, s = 7) { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), s, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); const c = a.clone().add(b).multiplyScalar(0.5); g.translate(c.x, c.y, c.z); solid(m, g, col); }
  // A ball of leaves: sprays turned every way, lit as if they were one round thing
  function ball(m, tile, o, R, col, size, n, r, mid) {
    for (let i = 0; i < n; i++) {
      const v = 1 - (i + 0.5) / n * 1.75, h = Math.sqrt(Math.max(0, 1 - v * v)), t = i * 2.4 + r() * 0.8, d = V(Math.cos(t) * h, v, Math.sin(t) * h), k = 0.62 + r() * 0.42, c = o.clone().addScaledVector(d, R * k), f = d.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.5)).normalize(), a = V(f.z, 0.2, -f.x).normalize().applyAxisAngle(f, r() * 6.3), b = V().crossVectors(f, a), s = size * (0.8 + r() * 0.45);
      const up = d.clone().multiplyScalar(0.8).add(c.clone().sub(mid).multiplyScalar(1.1)).add(V(0, 0.25, 0)).normalize(), at = (x, y) => c.clone().addScaledVector(a, x * s).addScaledVector(b, y * s).addScaledVector(f, -(x * x + y * y) * s * 0.35);
      sheet(m, tile, [[at(-0.5, -0.5), at(-0.5, 0.5)], [at(0.5, -0.5), at(0.5, 0.5)]], () => up, tint(col, 0.8 + r() * 0.4), Math.min(1, (k - 0.5) * 1.6 + 0.12) * (0.72 + 0.28 * Math.min(1, Math.max(0, (d.y + 1) * 0.6))));
    }
  }
  // The same outlines as the plain trees in models.js, which stand in for these further off
  const BLOBS = [[0, 0.74, 0, 0.32, 0], [0.21, 0.6, 0.12, 0.23, 1], [-0.2, 0.62, 0.1, 0.24, 0], [0.02, 0.6, -0.21, 0.25, 1], [0.05, 0.96, 0.02, 0.22, 1]];
  function broad(a, b, bark = 0x5d4a38) {
    const m = make(), r = G.map.rng(a & 1023), mid = V(0, 0.62, 0); limb(m, V(0, -0.05, 0), V(0.015, 0.3, 0.01), 0.062, 0.043, bark, 8); limb(m, V(0.015, 0.3, 0.01), V(0, 0.75, 0), 0.043, 0.015, bark, 6);
    for (const [x, y, z, R, k] of BLOBS) { const o = V(x, y, z); limb(m, V(0.01, 0.3 + r() * 0.12, 0), o, 0.022, 0.007, bark, 5); const g = new THREE.IcosahedronGeometry(R * 0.5, 1); g.translate(x, y, z); solid(m, g, tint(k ? b : a, 0.8), 0.5, 0.05); ball(m, 0, o, R, k ? b : a, 0.25, Math.round(R * 150), r, mid); }
    return done(m);
  }
  function fir(snow) {
    const m = make(), r = G.map.rng(snow ? 21 : 20), base = snow ? 0x4f6f5c : 0x3b5f36, T = 12; limb(m, V(0, -0.05, 0), V(0, 1.12, 0), 0.05, 0.006, 0x54402f, 7); { const g = new THREE.ConeGeometry(0.2, 0.8, 9, 1, true); g.translate(0, 0.62, 0); solid(m, g, tint(base, 0.7), 0.5, 0.08); }
    for (let t = 0; t < T; t++) {
      const f = t / (T - 1), R = 0.5 - f * 0.4, y = 0.24 + f * 0.8, K = Math.round(9 - f * 4);
      for (let i = 0; i < K; i++) { // a bough leaves the trunk, sinks under its own weight and lifts a little at the tip. Its sides hang down
        const a = (i + (t % 2) * 0.5 + r() * 0.35) / K * 6.283, L = R * (0.85 + r() * 0.3), dx = Math.cos(a), dz = Math.sin(a), w = 0.14 + 0.09 * (1 - f), sag = 0.42 + r() * 0.18, k = 0.8 + f * 0.25 + r() * 0.2, rows = [];
        for (const q of [0, 0.5, 1]) { const x = L * q, h = y + 0.05 - L * sag * q + L * 0.1 * q * q; rows.push([-1, 0, 1].map(s => V(dx * x - dz * w * s, h - Math.abs(s) * w * 0.55, dz * x + dx * w * s))); }
        sheet(m, snow ? 2 : 1, rows, q => V(q.x * 1.6, 0.42, q.z * 1.6).normalize(), tint(base, k), q => 0.15 + 0.85 * Math.min(1, Math.hypot(q.x, q.z) / (R * 0.8)));
      }
    }
    for (let i = 0; i < 3; i++) { const a = i * 1.05, w = 0.075, c = Math.cos(a) * w, s = Math.sin(a) * w; sheet(m, snow ? 2 : 1, [[V(-c, 0.96, -s), V(0, 0.95, 0), V(c, 0.96, s)], [V(-c * 0.4, 1.2, -s * 0.4), V(0, 1.23, 0), V(c * 0.4, 1.2, s * 0.4)]], () => V(0, 1, 0), tint(base, 1.1), 0.9); }
    return done(m);
  }
  const SCRUB = [[0, 0.08, 0, 0.19], [0.19, 0.05, 0.07, 0.14], [-0.13, 0.05, 0.15, 0.13]];
  function scrub(theme) {
    const m = make(), r = G.map.rng(61), cs = theme === 'desert' ? [0x77703c, 0x8a7644] : theme === 'snow' ? [0x6d6a58, 0x7d7763] : [0x4c6a33, 0x6b7d40]; SCRUB.forEach(([x, y, z, R], i) => {
      if (theme !== 'temperate') for (let k = 0; k < 5; k++) { const a = r() * 6.3, c = Math.cos(a) * R * 1.1, s = Math.sin(a) * R * 1.1, X = x + (r() - 0.5) * R, Z = z + (r() - 0.5) * R, lean = (r() - 0.5) * 0.12; sheet(m, 4, [[V(X - c, -0.02, Z - s), V(X - c + s * lean * 8, R * 1.9, Z - s - c * lean * 8)], [V(X + c, -0.02, Z + s), V(X + c + s * lean * 8, R * 1.9, Z + s - c * lean * 8)]], () => V(0, 1, 0), tint(cs[i & 1], 0.85 + r() * 0.4), q => 0.3 + Math.min(0.7, q.y * 3)); }
      else ball(m, 5, V(x, y, z), R, cs[i & 1], 0.17, Math.round(R * 160), r, V(0, -0.1, 0));
    }); return done(m);
  }
  function clump() { // grass: three crossed pictures leaning outwards. Its colour comes from the ground
    const m = make(), r = G.map.rng(77), up = V(0, 1, 0); for (let i = 0; i < 3; i++) { const a = i * 1.047 + r() * 0.5, c = Math.cos(a) * 0.17, s = Math.sin(a) * 0.17, X = (r() - 0.5) * 0.12, Z = (r() - 0.5) * 0.12, h = 0.1 + r() * 0.07, o = (r() - 0.5) * 0.16; sheet(m, 3, [[V(X - c, -0.012, Z - s), V(X - c - s * o * 5, h, Z - s + c * o * 5)], [V(X + c, -0.012, Z + s), V(X + c - s * o * 5, h, Z + s + c * o * 5)]], () => up, tint(0xffffff, 0.85 + r() * 0.3), q => q.y > 0 ? 1 : 0); } return done(m);
  }

  // ---------- how they are drawn ----------
  const CUT = 'if(vLeaf.x>0.75&&texture2D(uLeaf,vPic).g<0.42) discard;';
  const wind = sway => `float sw=sin(uTime*1.3+gp.x*0.7+gp.z*0.5)*${sway.toFixed(3)}*position.y, fl=sin(uTime*4.3+position.x*21.0+position.z*17.0)*${(sway * 0.22).toFixed(4)}*aLeaf.x; transformed+=vec3(sw+fl,fl*0.6,sw*0.6-fl);`;
  // Leaves lie many layers deep. So their shape is laid down first, at next to no cost (o.shape), and then only the nearest one at each point is worked out in full, where the depth is exactly the same.
  // For that both must come out of the same vertex shader, word for word, with gl_Position marked invariant.
  function skin(o) { // o.sway: how much the wind moves it; o.snow; o.grass: takes the colour of the painted ground
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true }), pic = { value: picture() }, more = { uLeaf: pic }; if (o.grass) more.uGnd = { value: o.grass }; else if (o.shape) m.colorWrite = false; else { m.depthFunc = THREE.EqualDepth; m.depthWrite = false; }
    G.hazy(m).onBeforeCompile = s => {
      Object.assign(s.uniforms, U, more);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\ninvariant gl_Position; attribute vec2 aLeaf; varying vec2 vLeaf, vPic; varying vec3 vWp, vRaw; uniform float uTime; ${o.grass ? 'uniform sampler2D uGnd;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf=aLeaf; vPic=uv; vRaw=position; vec3 gp=(instanceMatrix*vec4(position.x,0.0,position.z,1.0)).xyz;
        ${o.grass ? `vec3 gc=texture2D(uGnd,gp.xz/${N}.0).rgb; vColor.rgb*=gc*gc*2.0; float near=1.0-smoothstep(8.5,12.0,distance(cameraPosition.xz,gp.xz)); transformed.y*=near;
        float gust=sin(uTime*1.7+gp.x*1.3+gp.z*0.9)*0.02+sin(uTime*3.9+gp.x*3.1)*0.007; transformed.x+=gust*aLeaf.y; transformed.z+=gust*0.6*aLeaf.y;`
        : `vec2 kin=fract(instanceMatrix[3].xz*vec2(7.13,5.31)+instanceMatrix[3].zx*vec2(3.7,9.17)); vColor.rgb*=(0.8+0.4*kin.x)*vec3(0.88+0.28*kin.y,1.0,1.06-0.2*kin.y);
        ${wind(o.sway || 0)}`}
        vWp=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;`);
      if (o.shape) { s.fragmentShader = `varying vec2 vLeaf, vPic; uniform sampler2D uLeaf; void main(){ ${CUT} gl_FragColor=vec4(1.0); }`; return; }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vLeaf, vPic; varying vec3 vWp, vRaw; uniform sampler2D uLeaf, uDet; uniform vec3 uSun; ${G.FOG}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 lf=texture2D(uLeaf,vPic).rgb; ${o.grass ? CUT : ''}
          if(vLeaf.x>0.75) diffuseColor.rgb*=${o.grass ? '(0.62+0.85*lf.r)*(0.62+0.55*vLeaf.y)' : '(0.3+1.35*lf.r)*(0.3+0.8*vLeaf.y)'};
          else if(vLeaf.x>0.25) diffuseColor.rgb*=0.3;
          else { float bk=texture2D(uDet,vec2(atan(vRaw.z,vRaw.x)*0.45,vRaw.y*0.5)).b, bg=texture2D(uDet,vec2(atan(vRaw.z,vRaw.x)*0.9,vRaw.y*2.3)).r; diffuseColor.rgb*=(0.35+0.9*smoothstep(0.3,0.62,bk))*(0.6+0.8*bg)*(0.55+0.45*smoothstep(0.0,0.25,vRaw.y)); }
          ${o.snow ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.72,0.78,0.82),smoothstep(0.45,0.7,lf.b)*step(0.75,vLeaf.x)*(0.4+0.6*vLeaf.y)*(0.75+0.3*lf.r));' : ''}`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal), nonPerturbedNormal=normal;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if(vLeaf.x>0.75){ vec3 eye=normalize(vWp-cameraPosition); float thr=max(dot(eye,uSun),0.0); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.25,1.1,0.55)*(0.05+0.5*thr*thr*thr)*vLeaf.y; } // the sun shines through leaves in front of it`)
        .replace('#include <opaque_fragment>', 'outgoingLight=veil(grade(outgoingLight),vWp.xz);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'leaf' + (o.sway || 0) + (o.snow ? 's' : '') + (o.grass ? 'g' : '') + (o.shape ? 'o' : ''); return m;
  }
  const shade = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.uLeaf = { value: picture() }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLeaf; varying vec2 vLeaf, vPic;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf=aLeaf; vPic=uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeaf, vPic; uniform sampler2D uLeaf;').replace('void main() {', `void main() { ${CUT}`); }; m.customProgramCacheKey = () => 'leafshade'; return m; };

  const CAP = 260;
  G.leaves = {
    broad, fir, scrub, clump, skin, CAP,
    // A second set of a kind of plant for those close by. World.cone fills it
    stand(w, geo, o) { const m = new THREE.InstancedMesh(geo, skin(o), CAP); m.customDepthMaterial = shade(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; const f = m.shape = new THREE.InstancedMesh(geo, skin(Object.assign({ shape: 1 }, o)), CAP); f.receiveShadow = true; f.instanceMatrix = m.instanceMatrix; f.frustumCulled = false; f.renderOrder = -2; f.count = 0; w.root.add(m, f); return m; },
    show(m, n) { m.count = m.shape.count = n; m.visible = m.shape.visible = n > 0; m.instanceMatrix.needsUpdate = true; },
  };
})(globalThis.G = globalThis.G || {});
