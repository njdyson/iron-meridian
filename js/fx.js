// Particles, beams and ground marks.
(function (G) {
  const { N } = G.map;
  function atlas() { // 4x3 tiles: glow smoke fire ring / scorch track cell spark / worn earth, teardrop
    const s = 128, c = document.createElement('canvas'); c.width = s * 4; c.height = s * 3; const x = c.getContext('2d'), r = G.map.rng(4);
    const blob = (cx, cy, R, a, col) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(cx - R, cy - R, R * 2, R * 2); };
    const tile = (i, f) => { x.save(); x.translate(i % 4 * s, (i >> 2) * s); x.beginPath(); x.rect(0, 0, s, s); x.clip(); f(); x.restore(); };
    tile(0, () => { blob(64, 64, 62, 0.75, '255,255,255'); blob(64, 64, 26, 1, '255,255,255'); });
    // Smoke and fire are heaps of round billows, each lit from above, so they have a shape instead of being a blur. Puffs are drawn nearly upright, or the light would come from all sides (FX.add).
    const heap = (n, spread, lit) => { const L = []; for (let i = 0; i < n; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * spread; L.push([64 + Math.cos(a) * d, 66 + Math.sin(a) * d * 0.92, 11 + r() * 12 + (spread - d) * 0.22]); } L.sort((p, q) => p[1] - q[1] + (q[2] - p[2]) * 0.5); for (const q of L) lit(...q); };
    tile(1, () => { blob(64, 66, 56, 0.55, '150,150,150'); heap(30, 34, (X, Y, R) => { const v = 236 - (Y - 30) * 1.55 + r() * 22 | 0, g = x.createRadialGradient(X - R * 0.25, Y - R * 0.45, R * 0.05, X, Y, R); g.addColorStop(0, `rgba(${v + 18},${v + 18},${v + 18},.62)`); g.addColorStop(0.55, `rgba(${v - 28},${v - 28},${v - 28},.5)`); g.addColorStop(1, `rgba(${v - 70},${v - 70},${v - 70},0)`); x.fillStyle = g; x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill(); }); });
    tile(2, () => { blob(64, 66, 54, 0.6, '190,50,10'); heap(26, 32, (X, Y, R) => { const g = x.createRadialGradient(X, Y + R * 0.2, R * 0.05, X, Y, R); g.addColorStop(0, 'rgba(255,238,170,.9)'); g.addColorStop(0.4, `rgba(255,${150 + r() * 50 | 0},50,.8)`); g.addColorStop(0.8, `rgba(${190 + r() * 40 | 0},${50 + r() * 30 | 0},14,.5)`); g.addColorStop(1, 'rgba(110,22,6,0)'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill(); }); blob(64, 72, 26, 0.7, '255,246,205'); });
    tile(3, () => { const g = x.createRadialGradient(64, 64, 34, 64, 64, 63); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); });
    tile(4, () => { // scorched earth: thrown out in streaks, blackest in the middle
      for (let i = 0; i < 34; i++) { const a = r() * 6.3, l = 26 + r() * 34, w = 2 + r() * 5; for (let k = 0; k < 7; k++) { const d = l * (0.25 + k / 8); blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, w * (1.5 - k / 7), 0.34 * (1 - k / 9), '20,15,10'); } }
      for (let i = 0; i < 30; i++) { const a = r() * 6.3, d = r() * r() * 30; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 6 + r() * 12, 0.42, '14,11,8'); } });
    tile(5, () => { x.fillStyle = 'rgba(30,24,16,.75)'; for (let i = 0; i < 8; i++) { x.fillRect(12, i * 16 + 2, 26, 9); x.fillRect(90, i * 16 + 2, 26, 9); } });
    tile(6, () => { x.fillStyle = 'rgba(255,255,255,.42)'; x.fillRect(5, 5, 118, 118); x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 6; x.strokeRect(7, 7, 114, 114); });
    tile(7, () => { x.strokeStyle = '#fff'; x.lineWidth = 7; x.beginPath(); x.arc(64, 64, 55, 0, 7); x.stroke(); });
    tile(8, () => { for (let i = 0; i < 90; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 46, v = 200 + r() * 55 | 0; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 6 + r() * 11, 0.34, `${v},${v},${v}`); } });
    tile(9, () => { // firing range: a drop with its point to the right, dark at the edge so it shows on snow and sand
      const drop = (R, tip) => { const a = Math.acos(R / (tip - 46)); x.beginPath(); x.moveTo(tip, 64); x.lineTo(46 + Math.cos(a) * R, 64 + Math.sin(a) * R); x.arc(46, 64, R, a, 6.2832 - a); x.closePath(); x.fill(); };
      x.fillStyle = 'rgba(70,70,70,.9)'; drop(36, 122); x.fillStyle = '#fff'; drop(27, 106);
    });
    tile(10, () => { // a shell hole: earth thrown up in a rough ring and out in clods, dark in the middle
      for (let i = 0; i < 60; i++) { const a = r() * 6.3, d = 24 + r() * 14; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 6 + r() * 9, 0.3, r() < 0.55 ? '122,98,70' : '58,44,30'); }
      for (let i = 0; i < 46; i++) { const a = r() * 6.3, d = 34 + r() * 26; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1.5 + r() * 4, 0.75, r() < 0.5 ? '96,76,54' : '46,35,25'); }
      blob(64, 66, 30, 0.95, '18,14,10'); blob(60, 60, 20, 0.7, '10,8,6'); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; /* read as it is, see Quads */ t.premultiplyAlpha = false; t.flipY = false; return t;
  }

  class Quads {
    constructor(scene, cap, flat, tex, order) {
      this.cap = cap; this.n = 0; this.pos = new Float32Array(cap * 4); this.col = new Float32Array(cap * 4); this.mis = new Float32Array(cap * 4);
      const g = new THREE.InstancedBufferGeometry(); const e = flat ? [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] : [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos((i + 0.5) * Math.PI / 4) * 0.5412, Math.sin((i + 0.5) * Math.PI / 4) * 0.5412]); // smoke is round, so it is drawn on eight sides: the empty corners of a square cost as much as the middle
      g.setAttribute('position', new THREE.Float32BufferAttribute(e.flatMap(p => [p[0], p[1], 0]), 3)); g.setIndex(e.slice(2).flatMap((p, i) => [0, i + 1, i + 2]));
      this.at = [['iPos', this.pos], ['iCol', this.col], ['iMis', this.mis]].map(([k, a]) => { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; });
      const m = new THREE.ShaderMaterial({
        uniforms: Object.assign({ uTex: { value: tex } }, G.shared), depthWrite: false, transparent: !flat, stencilWrite: flat, stencilRef: 1, stencilFunc: flat ? THREE.EqualStencilFunc : THREE.AlwaysStencilFunc, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        // Smoke piles up many layers deep, so nearly all the work is done once for each puff, at its corners: fog, haze, and turning its colour into screen colour
        vertexShader: `attribute vec4 iPos,iCol,iMis; varying vec2 vUv; varying vec4 vC; varying float vAdd; ${G.FOG}
          void main(){ float c=cos(iMis.x), s=sin(iMis.x); vec2 q=vec2(position.x*c-position.y*s, position.x*s+position.y*c)*iPos.w;
          float k=iMis.y; vUv=(vec2(mod(k,4.0),floor(k/4.0))+position.xy*0.98+0.5)/vec2(4.0,3.0); vC=iCol; vAdd=1.0-iMis.z; float f=shroud(iPos.xz);
          #ifdef RIDE
          vC.a*=clearness(iPos.xz); f=1.0;
          #endif
          vec3 li=max(iCol.rgb*f,0.0); vC.rgb=mix(1.055*pow(li,vec3(0.41667))-0.055,li*12.92,vec3(lessThanEqual(li,vec3(0.0031308))));
          ${flat ? 'vec4 mv=viewMatrix*vec4(iPos.x+q.x*(1.0+iMis.w), iPos.y, iPos.z+q.y*(1.0+iMis.w), 1.0); gl_Position=projectionMatrix*mv; gl_Position.z-=(0.0025+0.02*iMis.z)*gl_Position.w; /* light on the ground is never cut off by a rise */' : 'vec4 mv=viewMatrix*vec4(iPos.xyz,1.0); mv.xy+=q; gl_Position=projectionMatrix*mv;'} }`,
        fragmentShader: `varying vec2 vUv; varying vec4 vC; varying float vAdd; uniform sampler2D uTex;
          void main(){ vec4 t=texture2D(uTex,vUv); float a=t.a*vC.a; if(a<0.004) discard; gl_FragColor=vec4(t.rgb*vC.rgb*a, a*vAdd); }`,
      });
      this.m = new THREE.Mesh(g, G.hazy(m)); this.m.frustumCulled = false; this.m.renderOrder = order; scene.add(this.m); this.g = g;
    }
    put(x, y, z, size, rot, kind, r, g, b, a, add, grow) { if (this.n >= this.cap) return; const i = this.n++ * 4; this.pos[i] = x; this.pos[i + 1] = y; this.pos[i + 2] = z; this.pos[i + 3] = size; this.col[i] = r; this.col[i + 1] = g; this.col[i + 2] = b; this.col[i + 3] = a; this.mis[i] = rot; this.mis[i + 1] = kind; this.mis[i + 2] = add || 0; this.mis[i + 3] = grow || 0; }
    flush() { this.g.instanceCount = this.n; this.m.visible = this.n > 0; for (const a of this.at) { a.clearUpdateRanges && a.clearUpdateRanges(); a.addUpdateRange && a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } this.n = 0; }
  }

  const LONG = 14, WIDE = 8, FAT = 0.33; // a drop is a grid laid over the ground, this many squares long and wide. FAT: radius of its round end, as a share of the range
  class Drops { // where a gun can fire: one large teardrop each, with its point at the gun. Where several overlap they are painted once, so a group makes one area
    constructor(scene, cap) {
      const row = WIDE + 1, each = (LONG + 1) * row, idx = []; this.cap = cap; this.n = 0; this.each = each;
      for (let k = 0; k < cap; k++) for (let i = 0; i < LONG; i++) for (let j = 0; j < WIDE; j++) { const a = k * each + i * row + j; idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row); }
      const g = this.g = new THREE.BufferGeometry(), at = (k, n) => { const b = new THREE.BufferAttribute(new Float32Array(cap * each * n), n); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }; g.setIndex(idx); this.pos = at('position', 3); this.q = at('q', 4);
      const m = this.mat = new THREE.ShaderMaterial({
        uniforms: Object.assign({ uOne: { value: 1 } }, G.shared), side: THREE.DoubleSide, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp, // only on open ground, and once
        vertexShader: `attribute vec4 q; varying vec4 vQ; varying float vF; ${G.FOG} void main(){ vQ=q; vF=shroud(position.xz); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }`,
        // q: along and across the drop as shares of the range, how near is too near, and the range itself
        fragmentShader: `varying vec4 vQ; varying float vF; uniform float uOne;
          void main(){ const float r=${FAT}, h=1.0-r, b=-r/h; float a=sqrt(1.0-b*b); vec2 p=vec2(abs(vQ.y),vQ.x); float k=dot(p,vec2(-b,a)), d=k<0.0?length(p):k>a*h?length(p-vec2(0.0,h))-r:dot(p,vec2(a,b));
          if(d>0.0) discard; d*=vQ.w; float w=max(0.09,fwidth(d)*1.6), edge=smoothstep(-2.0*w,-w,d)*uOne, near=length(p)<vQ.z?0.35:1.0;
          float o=mix((0.13+0.15*vQ.x)*near,0.9,edge); gl_FragColor=vec4(mix(vec3(1.0,0.42,0.06),vec3(1.0,0.62,0.2),edge)*o*vF,o); }`,
      });
      this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 3.2; scene.add(this.m);
    }
    put(x, z, a, r, min, world) {
      if (this.n >= this.cap) return; let i = this.n++ * this.each; const c = Math.cos(a), s = Math.sin(a), P = this.pos.array, Q = this.q.array;
      for (let u = 0; u <= LONG; u++) for (let v = 0; v <= WIDE; v++, i++) { const l = u / LONG * 1.02, t = (v / WIDE * 2 - 1) * (FAT + 0.02), X = x + (c * l - s * t) * r, Z = z + (s * l + c * t) * r; P[i * 3] = X; P[i * 3 + 1] = Math.max(-0.3, world.at(X, Z)) + 0.05; P[i * 3 + 2] = Z; Q[i * 4] = l; Q[i * 4 + 1] = t; Q[i * 4 + 2] = min / r; Q[i * 4 + 3] = r; }
    }
    flush() { this.m.visible = this.n > 0; if (!this.n) return; this.g.setDrawRange(0, this.n * LONG * WIDE * 6); this.mat.uniforms.uOne.value = this.n === 1 ? 1 : 0; for (const [a, k] of [[this.pos, 3], [this.q, 4]]) { a.clearUpdateRanges && a.clearUpdateRanges(); a.addUpdateRange && a.addUpdateRange(0, this.n * this.each * k); a.needsUpdate = true; } this.n = 0; }
  }

  class Beams { // glowing line segments, a fixed width in world units
    constructor(scene, cap) {
      this.cap = cap; this.n = 0; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      this.a = ['iA', 'iB', 'iC'].map(k => { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; });
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `attribute vec4 iA,iB,iC; varying vec4 vC; varying vec2 vQ; void main(){ vec4 a=viewMatrix*vec4(iA.xyz,1.0), b=viewMatrix*vec4(iB.xyz,1.0); vec2 d=normalize(b.xy-a.xy+1e-5); vec4 p=mix(a,b,position.x); p.xy+=vec2(-d.y,d.x)*position.y*iA.w; vC=iC; vQ=position.xy; gl_Position=projectionMatrix*p; }`,
        fragmentShader: 'varying vec4 vC; varying vec2 vQ; void main(){ float e=1.0-abs(vQ.y); gl_FragColor=vec4(mix(vC.rgb,vec3(1.0),e*e*0.7)*e*vC.a, 1.0); }',
      });
      this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m);
    }
    put(x, y, z, X, Y, Z, w, r, g, b, a) { if (this.n >= this.cap) return; const i = this.n++ * 4; this.a[0].array.set([x, y, z, w], i); this.a[1].array.set([X, Y, Z, 0], i); this.a[2].array.set([r, g, b, a], i); }
    flush() { this.g.instanceCount = this.n; this.m.visible = this.n > 0; for (const a of this.a) a.needsUpdate = true; this.n = 0; }
  }

  class FX {
    constructor(scene) {
      const t = atlas(); this.air = new Quads(scene, 3000, false, t, 5); this.gnd = new Quads(scene, 2600, true, t, 3); this.beams = new Beams(scene, 500); this.drops = new Drops(scene, 40);
      this.p = []; this.marks = []; this.lines = []; this.chunks = []; this.shake = 0; this.world = null;
    }
    clear() { this.p = []; this.marks = []; this.lines = []; this.chunks = []; this.shake = 0; }
    // spawn a particle; c = [r,g,b], s0->s1 size, al = peak alpha
    add(o) { if (this.p.length < 2800) { o.t = 0; if (o.k === 1) o.vr = (o.vr || 0) * 0.35; o.rot = o.rot === undefined ? o.k === 1 ? (Math.random() - 0.5) * 0.9 : Math.random() * 6.3 : o.rot; this.p.push(o); } }
    smoke(x, y, z, n, size, life, dark, up = 0.5) { for (let i = 0; i < n; i++) { const v = dark + Math.random() * 0.12; this.add({ x: x + (Math.random() - 0.5) * size * 0.6, y: y + Math.random() * size * 0.3, z: z + (Math.random() - 0.5) * size * 0.6, vx: (Math.random() - 0.5) * size * 0.7 + 0.12, vy: up * (0.6 + Math.random() * 0.8), vz: (Math.random() - 0.5) * size * 0.7, k: 1, c: [v, v * 0.97, v * 0.93], s0: size * 0.5, s1: size * 1.7, life: life * (0.7 + Math.random() * 0.6), al: 0.72, vr: (Math.random() - 0.5) * 0.8, drag: 1.2 }); } }
    fire(x, y, z, n, size, life) { for (let i = 0; i < n; i++) this.add({ x: x + (Math.random() - 0.5) * size * 0.7, y: y + Math.random() * size * 0.4, z: z + (Math.random() - 0.5) * size * 0.7, vx: (Math.random() - 0.5) * size * 1.6, vy: Math.random() * size * 1.6, vz: (Math.random() - 0.5) * size * 1.6, k: 2, c: [1, 0.66, 0.5], s0: size * 0.55, s1: size * 1.35, life: life * (0.6 + Math.random() * 0.7), al: 0.95, add: 0.3, vr: (Math.random() - 0.5) * 3, drag: 3 }); }
    sparks(x, y, z, n, sp, c) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = sp * (0.4 + Math.random()); this.add({ x, y, z, vx: Math.cos(a) * v, vy: sp * (0.3 + Math.random() * 0.9), vz: Math.sin(a) * v, k: 0, c: c || [1, 0.7, 0.3], s0: 0.12, s1: 0.03, life: 0.3 + Math.random() * 0.4, al: 1, add: 1, g: 9 }); } }
    flash(x, y, z, s, c, life = 0.1) { this.add({ x, y, z, vx: 0, vy: 0, vz: 0, k: 0, c: c || [1, 0.8, 0.45], s0: s, s1: s * 0.6, life, al: 1, add: 1 }); }
    glow(x, y, z, s, c, life) { this.add({ x, y: y + 0.06, z, vx: 0, vy: 0, vz: 0, k: 0, c, s0: s, s1: s * 0.8, life, al: 0.55, add: 1, flat: 1, rot: 0, lamp: 1 }); } // light thrown on the ground, and on whatever stands near (lamps)
    wave(x, y, z, s, life, c) { this.add({ x, y, z, vx: 0, vy: 0, vz: 0, k: 3, c: c || [1, 0.85, 0.65], s0: s * 0.2, s1: s, life, al: 0.8, add: 1, flat: 1, rot: 0 }); }
    mark(x, y, z, s, kind, al, life, rot, c) { if (this.marks.length > 1500) this.marks.shift(); this.marks.push({ x, y, z, s, kind, al, life, t: 0, rot: rot === undefined ? Math.random() * 6.3 : rot, c: c || [1, 1, 1] }); }
    debris(x, y, z, n, sp, team) { for (let i = 0; i < n && this.chunks.length < 260; i++) { const a = Math.random() * 6.3, v = sp * (0.3 + Math.random()); this.chunks.push({ x, y, z, vx: Math.cos(a) * v, vy: sp * (0.8 + Math.random()), vz: Math.sin(a) * v, r: Math.random() * 6, w: (Math.random() - 0.5) * 16, s: 0.07 + Math.random() * 0.13, t: 0, life: 1.6 + Math.random() * 1.6, team: Math.random() < 0.5 ? team : null }); } }
    blast(x, y, z, k, team) { // k = size: 1 is a tank
      const s = 0.55 * k; this.glow(x, y, z, 6.5 * k, [1, 0.5, 0.2], 0.4); this.flash(x, y + 0.2 * k, z, 3 * k, [1, 0.75, 0.4], 0.13); this.smoke(x, y + 0.35 * k, z, Math.round(2 + 1.6 * k), s * 1.45, 1.7 + 0.5 * k, 0.09, 1.1); this.fire(x, y + 0.2 * k, z, Math.round(3 + 2 * k), s * 1.4, 0.5 + 0.12 * k); this.sparks(x, y + 0.2, z, Math.round(12 * k), 3 + k); this.wave(x, y + 0.08, z, 3 * k, 0.22, [0.2, 0.16, 0.11]);
      for (let i = 0, n = Math.round(5 + 2 * k); i < n; i++) { const a = i / n * 6.283 + Math.random() * 0.3, v = (2.6 + Math.random()) * k; this.add({ x, y: y + 0.12, z, vx: Math.cos(a) * v, vy: 0.15, vz: Math.sin(a) * v, k: 1, c: [0.4, 0.34, 0.27], s0: 0.3 * k, s1: 0.95 * k, life: 0.7 + Math.random() * 0.4, al: 0.4, drag: 3.6 }); } // a skirt of dust
      for (let i = 0; i < 4 + k; i++) { const a = Math.random() * 6.283, v = 1.6 + Math.random() * 2; this.add({ x, y: y + 0.2, z, vx: Math.cos(a) * v, vy: 3 + Math.random() * 2, vz: Math.sin(a) * v, k: 2, c: [1, 0.6, 0.35], s0: 0.22 * k, s1: 0.06, life: 0.6 + Math.random() * 0.4, al: 0.95, add: 0.5, g: 8 }); } // burning lumps
      this.mark(x, y + 0.02, z, 2.1 * k, 4, 0.5, 60); this.mark(x, y + 0.025, z, 1.5 * k, 10, 0.9, 80); if (team) this.debris(x, y + 0.2, z, Math.round(7 * k), 2 + 0.7 * k, team); this.shake = Math.max(this.shake, 0.05 * k * k);
    }
    line(o) { o.t = 0; this.lines.push(o); }
    bolt(a, b) { // forked lightning
      const pts = [a]; const n = 9; for (let i = 1; i < n; i++) { const t = i / n, j = 0.34 * Math.sin(t * Math.PI) + 0.08; pts.push([a[0] + (b[0] - a[0]) * t + (Math.random() - 0.5) * j * 2, a[1] + (b[1] - a[1]) * t + (Math.random() - 0.5) * j * 2, a[2] + (b[2] - a[2]) * t + (Math.random() - 0.5) * j * 2]); } pts.push(b);
      for (let i = 0; i < n; i++) { this.line({ a: pts[i], b: pts[i + 1], w: 0.085, c: [0.45, 0.7, 1], life: 0.26, al: 1 }); if (Math.random() < 0.35) { const p = pts[i + 1]; this.line({ a: p, b: [p[0] + (Math.random() - 0.5), p[1] + (Math.random() - 0.5), p[2] + (Math.random() - 0.5)], w: 0.035, c: [0.4, 0.65, 1], life: 0.18, al: 0.9 }); } }
    }
    update(dt, view) {
      const lit = []; const A = this.air, Gd = this.gnd, far = p => Math.abs(p.x - view.x) + Math.abs(p.z - view.z) > view.r * 2.2;
      let w = 0;
      for (const p of this.p) {
        p.t += dt; if (p.t >= p.life) continue; this.p[w++] = p;
        const q = p.t / p.life, d = p.drag ? Math.exp(-p.drag * dt) : 1; p.vx *= d; p.vy = p.vy * d - (p.g || 0) * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += (p.vr || 0) * dt;
        if (far(p)) continue; if (p.lamp) lit.push(p);
        const s = p.s0 + (p.s1 - p.s0) * (1 - (1 - q) * (1 - q)), al = p.al * (p.k === 1 ? Math.min(1, q * 6) * (1 - q) : 1 - q * q);
        (p.flat ? Gd : A).put(p.x, p.y, p.z, s, p.rot, p.k, p.c[0], p.c[1], p.c[2], al, p.add || 0);
      }
      this.p.length = w; w = 0; this.lamps(lit);
      for (const m of this.marks) { m.t += dt; if (m.t >= m.life) continue; this.marks[w++] = m; if (!far(m)) Gd.put(m.x, m.y, m.z, m.s, m.rot, m.kind, m.c[0], m.c[1], m.c[2], m.al * Math.min(1, (1 - m.t / m.life) * 2.5), 0); }
      this.marks.length = w; w = 0;
      for (const l of this.lines) { l.t += dt; if (l.t >= l.life) continue; this.lines[w++] = l; const f = 1 - l.t / l.life; this.beams.put(l.a[0], l.a[1], l.a[2], l.b[0], l.b[1], l.b[2], l.w, l.c[0], l.c[1], l.c[2], l.al * f); }
      this.lines.length = w; w = 0;
      for (const c of this.chunks) { c.t += dt; if (c.t >= c.life) continue; this.chunks[w++] = c; c.vy -= 9 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += c.w * dt; const g = this.world ? this.world.raw(c.x, c.z) + 0.04 : 0; if (c.y < g) { c.y = g; c.vy *= -0.35; c.vx *= 0.5; c.vz *= 0.5; c.w *= 0.4; } }
      this.chunks.length = w;
      this.shake *= Math.exp(-dt * 5);
    }
    lamps(lit) { // the four strongest lights go to the shader of units and buildings
      const S = G.shared, L = S.uLamp.value; lit.sort((a, b) => b.s0 * (1 - b.t / b.life) - a.s0 * (1 - a.t / a.life)); S.uLamps.value = Math.min(4, lit.length);
      for (let i = 0; i < 4 && i < lit.length; i++) { const p = lit[i], q = 1 - p.t / p.life, k = 2.4 * q * Math.min(1.6, 0.5 + p.s0 / 7); L[i].set(p.x, p.y + 0.5 + p.s0 * 0.08, p.z, p.s0 * 0.8); S.uLit.value[i].set(p.c[0] * k, p.c[1] * k, p.c[2] * k); }
    }
    flush() { this.air.flush(); this.gnd.flush(); this.drops.flush(); this.beams.flush(); }
  }
  G.FX = FX; void N;
})(globalThis.G = globalThis.G || {});
