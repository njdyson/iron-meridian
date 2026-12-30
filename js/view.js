// Draws a Sim: camera, instanced models, animation, and effects for events.
(function (G) {
  const { U, B, COLORS, TPS } = G.data, { N } = G.map, { wrap, hyp } = G.simUtil;
  const CROWD = 60; // with more units than this on screen, the simpler models come in sooner
  const HORDE = 160; // and with more than this, nobody gets the finer model up close: an army of 1,400 took 5 million triangles a frame
  const STEEP = 0.45, FLAT = [0, 0, 0], LOW = { top: 0.55, parts: [] }; // the steepest a vehicle ever lies, as rise over run: about 24 degrees
  const NEUTRAL = new THREE.Color(0xb9b2a0);
  const V3 = THREE.Vector3;

  const CLOSE = 12.5; // nearer than this, the finer models, ground and grass are drawn

  class View {
    constructor(canvas) {
      this.glass = canvas; this.r = this.drawer(canvas);
      this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, 1, 220);
      this.x = 17; this.z = 78; this.dist = 27; this.tdist = 27; this.pitch = 0.86; this.face(0);
      this.mat = G.solid(); this.models = {}; this.hi = {}; this.lo = {}; this.want = null; this.far = false; this.busy = 0; this.near = false; this.lift = 0; this.geos = new Map(); this.sway = 0; this.t = 0; this.quality = 1536; this.ratio = Math.min(2, window.devicePixelRatio || 1);
      this.fx = new G.FX(this.scene);
      for (const k in G.models.make) if (!/^house\d/.test(k)) this.models[k] = G.models.make[k](); this.models.house0 = this.models.house; // the other houses wait for load()
      this.shellG = G.models.shell(); this.missileG = G.models.missile(); this.nukeG = G.models.nuke(); this.droneG = G.models.drone(); this.scafG = G.models.scaffold(); this.chuteG = G.models.chute(); this.mineG = G.models.mine(); this.postG = G.models.post(); this.armG = G.models.arm(); this.bagG = G.models.bags(); this.stumpG = G.models.stump(); this.rub = {}; this.chunkG = this.chunk(); this.flagG = G.models.flag();
      this.cols = COLORS.map(c => new THREE.Color(c.hex)); this.o = new THREE.Object3D(); this.M = new THREE.Matrix4(); this.M2 = new THREE.Matrix4(); this.anim = new Map(); this.w = this.h = 0;
      this.ghost = null; this.sel = new Set(); this.focus = { x: 0, z: 0, r: 20 };
    }
    drawer(canvas) {
      const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.32; r.setClearColor(0x000000);
      for (const k of ['lost', 'restored']) canvas.addEventListener('webglcontext' + k, () => { if (this.r === r && this.onchip) this.onchip(k === 'lost'); }); return r;
    }
    // The browser can take the graphics chip away from a page at any time (js/rescue.js). Everything that lived only there has to be made again
    get lost() { return this.r.getContext().isContextLost(); }
    renew() { // a new canvas, for when the browser doesn't give the old one back. The old one stays on top, unseen, because the mouse and fingers are listened to there. False if there is still no chip to be had
      const c = document.createElement('canvas'); c.className = 'pane'; let r; try { r = this.drawer(c); } catch (e) { return false; } if (r.getContext().isContextLost()) { r.dispose(); return false; }
      const old = this.r; this.r = r; old.dispose(); if (old.domElement !== this.glass) old.domElement.remove(); this.glass.style.opacity = 0; this.glass.before(c); const w = this.w, h = this.h; this.w = 0; this.resize(w, h); return true;
    }
    rebuild() { // the ground, scenery and shadows. The models see to themselves
      if (!this.world) return; this.world.dispose(); this.world = new G.World(this.scene, this.sim, this.quality, this.r); this.fx.world = this.world; if (this.ride) this.world.outdoors(true); const lv = this.lv || 0; this.lv = -1; this.level(lv); this.world.syncFog(this.viewer >= 0 ? this.sim.players[this.viewer] : null, 99);
    }
    chunk() { const g = new THREE.BoxGeometry(1, 0.6, 1.4).toNonIndexed(), n = g.attributes.position.count, c = new Float32Array(n * 3).fill(0.4), m = new Float32Array(n * 3); for (let i = 0; i < n; i++) { m[i * 3] = 0.8; m[i * 3 + 2] = 1; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aMask', new THREE.BufferAttribute(m, 3)); return g; }
    // 0 is the full picture. Each step up gives slower machines less to draw. Sharpness goes last, because small units blur first.
    // 1: smaller shadow map, no grass. 2: shadows redrawn every other frame. 3 to 5: fewer pixels. 4 and 5: no shadows.
    // Light snow in the cold, a little blown dust in the desert. Each flake has its place on the map and its own fall, so nothing is kept between frames. Few and small, so that they never hide a unit, and left out as soon as frames are slow.
    weather() {
      const k = this.world.map.theme; if (this.lv > 0 || k === 'temperate') return; const A = this.fx.air, F = this.focus, t = this.t, snow = k === 'snow', n = snow ? 260 : 9, B = snow ? this.ride ? 16 : Math.max(14, F.r * 2.4) : F.r * 3, H = snow ? 7 : 1, wrap = (v, c) => v - Math.floor((v - c) / B + 0.5) * B; // B: the patterns repeat after so many cells
      for (let i = 0; i < n; i++) {
        const a = i * 0.618034 % 1, b = i * 0.754878 % 1, c = i * 0.569840 % 1;
        if (snow) { const s = 0.7 + c * 0.6, y = H - (t * s + b * H * 7) % H, x = wrap(a * B + t * 0.5 + Math.sin(t * 0.9 + i) * 0.25, F.x), z = wrap(b * B * 13 + t * 0.2 + Math.cos(t * 0.7 + i * 2) * 0.25, F.z); A.put(x, y, z, 0.05 + c * 0.05, 0, 0, 0.95, 0.97, 1, 0.8 * Math.min(1, y * 2, (H - y) * 2), 0); }
        else { const x = wrap(a * B + t * (1.1 + c), F.x), z = wrap(b * B * 3 + t * 0.35, F.z), e = Math.min(1, 3 - 6 * Math.abs((x - F.x) / B), 3 - 6 * Math.abs((z - F.z) / B)) * (0.5 + 0.5 * Math.sin(t * 0.3 + i * 2)); if (e > 0) A.put(x, 0.5 + c * 0.5, z, 4 + b * 4, (a - 0.5) * 0.8, 1, 0.72, 0.55, 0.36, 0.09 * e, 0); }
      }
    }
    level(n) {
      if (n === this.lv) return; this.lv = n; this.quality = n < 1 ? 1536 : n < 2 ? 1280 : 1024; const w = this.world; this.fit(); if (!w) return;
      const s = w.sun; s.castShadow = n < 4; if (s.shadow.mapSize.x !== this.quality) w.shadows(this.quality); w.plain = n > 0; w.px = 1e9;
    }
    fit() { const k = [1, 1, 0.94, 0.82, 0.7, 0.55][this.lv || 0]; this.ratio = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4.6e6 / Math.max(1, (this.W || 1) * (this.H || 1)))) * k; } // never more than about 4.6 million pixels
    resize(w, h, auto) { if (auto) { this.W = w; this.H = h; this.fit(); } if (w === this.w && h === this.h && this.pr === this.ratio) return; this.w = w; this.h = h; this.pr = this.ratio; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); if (this.r.domElement !== this.glass) { const s = this.r.domElement.style; s.width = w + 'px'; s.height = h + 'px'; } this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
    load(sim, viewer) {
      const M = G.models, style = M.STYLE[sim.map.theme], old = style !== M.style; M.style = style; // houses are built in the style of the land, and only the kinds this map has
      for (const k in M.make) if (/^house/.test(k)) { if (old) for (const L of [this.models, this.hi, this.lo]) if (L[k]) { for (const { g } of L[k].parts) { const q = this.geos.get(g); if (q) { this.scene.remove(q.m); q.m.dispose(); this.geos.delete(g); } g.dispose(); } delete L[k]; } if (!this.models[k] && (k === 'house0' || sim.map.decor.some(d => 'house' + d.k === k))) this.models[k] = M.make[k](); } this.models.house = this.models.house0;
      if (this.world) this.world.dispose(); this.sim = sim; this.viewer = viewer; this.fx.clear(); this.anim.clear(); this.fallen = []; this.sel.clear(); this.ghost = null; this.face(0);
      this.world = new G.World(this.scene, sim, this.quality, this.r); this.fx.world = this.world; const lv = this.lv || 0; this.lv = -1; this.level(lv);
      const s = sim.map.starts[viewer >= 0 ? viewer : 0]; this.look(s.x, s.y); this.world.syncFog(viewer >= 0 ? sim.players[viewer] : null, 99);
    }
    kind(e) { return e.type === 'house' && e.ruin ? LOW : this.models[e.type === 'house' ? 'house' + e.k : e.type]; } // its model
    holder(b) { return this.viewer < 0 ? this.sim.who(b) : this.sim.known(this.viewer, b); } // whose it is, as far as the viewer can tell
    color(p) { return p < 0 ? NEUTRAL : this.cols[this.sim.players[p].color]; }
    look(x, z) { this.x = Math.min(N - 3, Math.max(3, x)); this.z = Math.min(N - 3, Math.max(3, z)); }
    // The battlefield can be turned a quarter at a time. `turn` counts quarters clockwise, `yaw` follows it smoothly, and `ax` says which way right and down on
    // the screen lie on the map: right is x * ax[0] - z * ax[1], down is x * ax[1] + z * ax[0]. At rest both are 1 or -1.
    face(turn) { this.turn = turn; this.yaw = Math.PI / 4 + turn * Math.PI / 2; this.ax = View.axes(turn); }
    static axes(turn) { return [[1, 1], [-1, 1], [-1, -1], [1, -1]][(turn % 4 + 4) % 4]; }
    static back(x, y, turn) { const [C, S] = View.axes(turn), a = x - y, b = x + y; return [(a * C + b * S) / 2, (b * C - a * S) / 2]; } // a movement on the map worked out for a view that isn't turned, put right for one that is
    swing(dt) {
      const to = Math.PI / 4 + this.turn * Math.PI / 2; if (this.yaw === to) return; this.yaw += (to - this.yaw) * (1 - Math.exp(-dt * 11));
      if (Math.abs(to - this.yaw) < 0.004) this.face(this.turn); else this.ax = [Math.SQRT2 * Math.cos(this.yaw), Math.SQRT2 * Math.sin(this.yaw)];
    }
    pan(dx, dy) { // screen directions, in world units
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.look(this.x + dx * c + dy * s, this.z - dx * s + dy * c);
    }
    place() {
      const c = this.cam, d = this.dist, k = this.fx.shake, j = () => (Math.random() - 0.5) * Math.min(0.5, k);
      // Closer than the old limit the camera tips down towards the horizon, follows the height of the ground, and the close-up detail comes in.
      const nr = Math.min(1, Math.max(0, (CLOSE - d) / 3)), pt = this.over(this.pitch - 0.24 * nr, nr, d), gy = Math.max(0, this.world.raw(this.x, this.z)) * nr; this.near = nr > 0 && !(this.lv > 2); G.shared.uNear.value = nr; G.shared.uGrit.value = this.lv > 1 ? 0 : nr; this.lift += (gy - this.lift) * 0.12; if (!nr) this.lift = 0;
      const y = Math.cos(pt) * d, h = Math.sin(pt) * d + this.lift;
      c.position.set(this.x + Math.sin(this.yaw) * y + j(), h + j(), this.z + Math.cos(this.yaw) * y + j()); c.lookAt(this.x, this.lift, this.z); c.updateMatrixWorld();
      const r = d * 0.42 * Math.max(1, Math.min(1.9, c.aspect)); this.focus = { x: this.x, z: this.z, r }; G.shared.uSoft.value = this.lv > 0 || d > 34 ? 0 : 1.2 / this.quality; this.world.fitSun(c, this.yaw); const b = this.sees(); this.world.face(Math.round(this.yaw / Math.PI * 2 - 0.5)); this.world.finer(this.near); this.world.cull(this.x, this.z, b, this.ax); this.world.grass(this.x, this.z, b, this.near, this.ax);
    }
    // Up close a building can stand between the camera and what it looks at. Then the camera rises until it sees over the roof.
    over(pt, nr, d) {
      let want = pt; if (nr) { const sx = Math.sin(this.yaw), sz = Math.cos(this.yaw); for (const b of this.sim.blds) { const dx = b.x - this.x, dz = b.y - this.z; if (Math.abs(dx) + Math.abs(dz) > d + 4 || !this.seen(b)) continue;
        for (let t = 0.5; t < d * 0.9; t += 0.25) if (Math.abs(sx * t - dx) < b.w / 2 + 0.3 && Math.abs(sz * t - dz) < b.h / 2 + 0.3) { want = Math.max(want, Math.min(1.3, Math.atan2(this.kind(b).top * Math.min(1, b.up === undefined ? 1 : b.up) + 0.1, t))); break; } } }
      this.rise = nr ? (this.rise || 0) + (want - pt - (this.rise || 0)) * 0.12 : 0; return pt + this.rise;
    }
    // Use the simpler models when units are small on screen: sooner in a crowd or on a slow machine.
    scale() {
      const px = this.h * this.r.getPixelRatio() / (2 * Math.tan(this.cam.fov * Math.PI / 360)) / this.dist, lim = this.crowd || this.lv > 0 ? 130 : 75; // px: how many pixels one cell covers
      this.crowd = this.busy > (this.crowd ? CROWD * 0.8 : CROWD); this.horde = this.busy > (this.horde ? HORDE * 0.8 : HORDE); this.busy = 0; this.far = !this.near && px < (this.far ? lim * 1.08 : lim); G.shared.uPlain.value = this.far && px < 80 ? 1 : 0;
    }
    // The ground on screen as [left, right, top, bottom] in screen directions (see ax), from the middle of the view.
    sees() {
      const b = [0, 0, 0, 0], [C, S] = this.ax, o = this.cam.position, v = this.sv || (this.sv = new V3());
      for (const X of [-1, 1]) for (const Y of [-1, 1]) { v.set(X, Y, 0.5).unproject(this.cam).sub(o); const t = o.y / Math.max(0.01, -v.y), x = o.x + v.x * t - this.x, z = o.z + v.z * t - this.z, p = x * C - z * S, q = x * S + z * C; b[0] = Math.min(b[0], p); b[1] = Math.max(b[1], p); b[2] = Math.min(b[2], q); b[3] = Math.max(b[3], q); }
      return b;
    }
    // ---------- picking ----------
    ground(px, py) {
      const v = new V3(px / this.w * 2 - 1, 1 - py / this.h * 2, 0.5).unproject(this.cam).sub(this.cam.position).normalize(), o = this.cam.position; if (v.y > -0.01) return null;
      let y = 0, x = 0, z = 0; for (let i = 0; i < 4; i++) { const t = (y - o.y) / v.y; x = o.x + v.x * t; z = o.z + v.z * t; y = Math.max(-0.3, this.world.at(Math.min(N - 0.01, Math.max(0, x)), Math.min(N - 0.01, Math.max(0, z)))); } return { x, y: z };
    }
    project(x, y, z) { const v = this.pv || (this.pv = new V3()); v.set(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, ok: v.z < 1 }; }
    seen(e) { if (this.viewer < 0) return true; const P = this.sim.players[this.viewer]; if (e.p === this.viewer) return true; return e.unit ? P.vis[(e.y | 0) * N + (e.x | 0)] === 1 : (e.seen >> this.viewer & 1) === 1; }
    // The side and kind a unit appears as. An enemy spy passes for one of the viewer's own riflemen.
    hid(u) { return this.viewer >= 0 && u.type === 'spy' && this.sim.hid(this.viewer, u); }
    alt(u) { const D = U[u.type]; return D.jet || D.lands || D.plane ? (D.lands ? 2.2 : 2.9) * u.alt : u.fly ? 2.3 * Math.min(1, (this.sim.tick - u.born) / 40) : u.land > this.sim.tick ? (u.land - this.sim.tick) * 0.13 : 0; } // paratroops float down
    floor(u, x, z) { const h = this.world.at(x, z); return u.hov ? Math.max(-0.34, h) + 0.1 : h; } // hover units ride on the water
    pick(px, py, slack = 12) {
      const s = this.sim; let best = null, bd = 1e9; const f = this.h / (2 * Math.tan(this.cam.fov * Math.PI / 360)) / this.dist;
      for (const u of s.units) { if (u.dead || !this.seen(u) || this.hid(u)) continue; const p = this.project(u.x, this.floor(u, u.x, u.y) + this.alt(u) + (u.armor === 'inf' ? 0.3 : 0.25), u.y), d = hyp(p.x - px, p.y - py), R = Math.max(slack, (u.r + 0.22) * f); if (d < R && d < bd) { bd = d; best = u; } }
      if (best) return best;
      const g = this.ground(px, py); if (!g) return null;
      { const b = s.bricks.length && s.get(s.occ[(g.y | 0) * N + (g.x | 0)]); if (b && b.type === 'wall' && this.seen(b)) return b; }
      for (const b of s.blds) { // the footprint, or the body standing above it
        if (b.dead || !this.seen(b)) continue; if (g.x >= b.cx && g.x < b.cx + b.w && g.y >= b.cy && g.y < b.cy + b.h) return b;
      }
      for (const b of s.blds) { if (b.dead || !this.seen(b)) continue; const k = this.kind(b).top * 0.55; const p = this.project(b.x, k, b.y); if (Math.abs(p.x - px) < b.w * 0.42 * f && Math.abs(p.y - py) < k * 0.8 * f) { const d = Math.abs(p.x - px); if (d < bd) { bd = d; best = b; } } }
      return best;
    }

    // ---------- instancing ----------
    push(geo, M, team, hit, dmg) {
      let g = this.geos.get(geo);
      if (!g || g.n >= g.cap) {
        const cap = g ? g.cap * 2 : 24, m = new THREE.InstancedMesh(geo, this.mat, cap), old = g;
        const t = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3), f = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
        // a fresh geometry object, so the GPU buffers match the new capacity
        const G2 = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color', 'aMask']) G2.setAttribute(k, geo.attributes[k]); G2.setAttribute('iTeam', t); G2.setAttribute('iFx', f); m.geometry = G2;
        for (const a of [t, f, m.instanceMatrix]) a.setUsage(THREE.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m);
        g = { m, t, f, cap, n: 0 }; if (old) { g.n = old.n; m.instanceMatrix.array.set(old.m.instanceMatrix.array); t.array.set(old.t.array); f.array.set(old.f.array); this.scene.remove(old.m); old.m.dispose(); } this.geos.set(geo, g);
      }
      const i = g.n++; M.toArray(g.m.instanceMatrix.array, i * 16); g.t.array[i * 3] = team.r; g.t.array[i * 3 + 1] = team.g; g.t.array[i * 3 + 2] = team.b; g.f.array[i * 2] = hit || 0; g.f.array[i * 2 + 1] = dmg || 0;
    }
    commit() { for (const g of this.geos.values()) { g.m.count = g.n; g.m.visible = g.n > 0; if (g.n) { g.m.instanceMatrix.needsUpdate = g.t.needsUpdate = g.f.needsUpdate = true; } g.n = 0; } }

    // s: {ta, recoil, walk, load, team, hit, dmg, seed, missile}
    model(type, base, s) {
      const o = this.o, t = this.t, own = this.models[type].inf ? -1 - Math.abs(s.seed || 0) % 97 : 0; // soldiers: below zero, it is whose skin this is (world.js)
      const alt = this.near ? (this.horde ? null : this.hi) : this.far ? this.lo : null; if (alt && !alt[type]) this.want = [alt, type]; // made one a frame, the first time each is needed
      for (const p of (alt && alt[type] || this.models[type]).parts) {
        if (p.craft && !s.craft) continue; if (p.gear && !s.off) continue; // wheels, folded away in the air
        let x = p.x || 0, y = p.y || 0, z = p.z || 0; o.rotation.set(0, 0, p.rz || 0); o.scale.setScalar(1);
        if (p.turret) { const a = -(s.ta || 0), rc = p.recoil ? (s.recoil || 0) * p.recoil : 0, ox = x - rc; if (p.recoil !== undefined) { x = Math.cos(a) * ox; z = -Math.sin(a) * ox; } o.rotation.y = a; }
        else if (p.recoil) { x -= Math.cos(p.rz) * s.recoil * p.recoil; y -= Math.sin(p.rz) * s.recoil * p.recoil; }
        if (p.leg) { // swing from the hip, bend at the knee, or go down on one knee to fire
          const w = s.walk || 0, mv = s.move || 0, kn = s.kneel || 0, k = p.leg, th = (Math.sin(w) * k * 0.8 * mv + (0.05 + 0.13 * k) * (1 - mv)) * (1 - kn) + (k > 0 ? 1.4 : -0.1) * kn, be = (Math.max(0, Math.cos(w) * k) * 1.25 * mv + 0.12) * (1 - kn) + (k > 0 ? 1.4 : 1.4) * kn;
          y = 0.36 - kn * 0.17 + Math.abs(Math.cos(w)) * 0.03 * mv; if (p.seg) { x += Math.sin(th) * 0.17; y -= Math.cos(th) * 0.17; } o.rotation.z = p.seg ? th - be : th;
        } else if (p.up || p.arms) {
          const mv = s.move || 0, aim = s.aim || 0, lean = 0.2 * mv + 0.07 * aim - (s.recoil || 0) * 0.12; y += Math.abs(Math.cos(s.walk || 0)) * 0.03 * mv - (s.kneel || 0) * 0.17; o.rotation.z = -lean;
          if (p.arms) { x += Math.sin(lean) * 0.2 - (s.recoil || 0) * 0.03; o.rotation.set(0, p.carry[1] * (1 - aim), p.carry[0] * (1 - aim) + Math.sin((s.walk || 0) * 2) * 0.05 * mv); } else o.rotation.y = Math.sin(s.walk || 0) * 0.12 * mv;
        }
        if (p.turn) o.rotation.z = t * p.turn + (s.seed || 0); if (p.spin) o.rotation.y = s.off ? 0.6 : t * p.spin + (s.seed || 0); if (p.roll) o.rotation.z = -(p.roll > 1 ? t * p.roll : s.walk || 0);
        if (p.sway) o.rotation.y = Math.sin(t * 0.35 + (s.seed || 0)) * 0.9 - 0.5; if (p.nod) o.rotation.z = Math.sin(t * 1.7 + (s.seed || 0)) * 0.2;
        if (p.flag) o.rotation.y = Math.sin(t * 2.3) * 0.25 + 0.5 + this.yaw - Math.PI / 4; if (p.tilt) { o.rotation.x = Math.sin(t * 0.9) * 0.4; o.rotation.z = Math.cos(t * 0.7) * 0.4; }
        if (p.pulse) o.scale.setScalar(s.off ? 0.5 : 1 + Math.sin(t * 6 + (s.seed || 0)) * 0.12); if (p.load) { if (!s.load) continue; o.scale.setScalar(0.35 + 0.65 * s.load); }
        if (p.missile) y += (s.missile || 0) * 0.75;
        o.position.set(x, y, z); o.updateMatrix(); this.M2.multiplyMatrices(p.turret && s.blown || base, o.matrix); this.push(p.g, this.M2, s.team, s.hit, own || s.dmg);
      }
    }
    // How a vehicle lies on the ground, from where its four corners touch: [lift, slope along x, slope along z]. A bump under one corner tips it only so far (STEEP).
    // On a bridge it lies flat: past the edge there is only the river bed
    rest(x, z, a, r) {
      const w = this.world, h = w.at(x, z), g = this.lie || (this.lie = [0, 0, 0]), c = Math.cos(a), s = Math.sin(a), L = r * 1.15, W = r * 0.75, m = STEEP * Math.sqrt(L * L + W * W); g[0] = g[1] = g[2] = 0; if (h !== w.raw(x, z)) return g;
      const p = (i, j) => Math.max(-m, Math.min(m, w.at(x + c * L * i - s * W * j, z + s * L * i + c * W * j) - h)), A = p(1, 1), B = p(1, -1), C = p(-1, 1), D = p(-1, -1), f = (A + B - C - D) / 4 / L, q = (A + C - B - D) / 4 / W;
      const e = Math.sqrt(f * f + q * q), k = e > STEEP ? STEEP / e : 1; g[0] = Math.max(0, (A + B + C + D) / 4); g[1] = (f * c - q * s) * k; g[2] = (f * s + q * c) * k; return g;
    }
    base(x, y, z, a, tilt, k = 1) { // tilt: how it lies, from rest
      const o = this.o; o.scale.setScalar(k); o.position.set(x, y, z); o.rotation.set(0, -a, 0); o.updateMatrix(); this.M.copy(o.matrix);
      if (tilt) { o.position.y += tilt[0]; const nx = -tilt[1], nz = -tilt[2]; { const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), new V3(nx, 1, nz).normalize()), y2 = new THREE.Quaternion().setFromEuler(o.rotation); o.quaternion.copy(q.multiply(y2)); o.updateMatrix(); this.M.copy(o.matrix); o.rotation.set(0, 0, 0); } }
      return this.M;
    }

    draw(al, dt) {
      const s = this.sim, w = this.world, fx = this.fx; this.t += dt; G.shared.uTime.value = this.t;
      // Soldiers are drawn a little larger from far away, so they stay readable.
      this.dist += (this.tdist - this.dist) * (1 - Math.exp(-dt * 10)); if (this.ride) { G.shared.uPlain.value = 0; this.saddle(al, dt); } else { this.swing(dt); this.place(); this.scale(); } this.big = 1.04 + 0.2 * Math.min(1, Math.max(0, (this.dist - 22) / 24)); const F = this.focus;
      w.syncFog(this.viewer >= 0 ? s.players[this.viewer] : null, dt); w.syncOre(); w.syncSpans(); w.syncTrees();
      const near = this.ride ? (x, z, k) => this.front(x, z, k) && (this.fine(x, z), true) : (x, z, k) => Math.abs(x - F.x) + Math.abs(z - F.z) < F.r * 2 + k, lerp = (a, b) => a + (b - a) * al;
      const live = new Set();
      for (const b of s.blds) {
        if (!this.seen(b) || !near(b.x, b.y, 4)) continue;
        const h = w.raw(b.x, b.y), up = Math.min(1, b.up + (b.up < 1 ? al * 0.03 : 0)), top = this.kind(b).top, e = 1 - (1 - up) * (1 - up);
        const an = this.state(b.id, live), hp = b.ruin ? 1 : b.hp / b.max;
        const home = b.type === 'house'; if (home && this.ride && this.ride.fp && this.ride.at === b.id) { this.indoors(b, h, al, live, dt); continue; } // seen from inside
        if (home) { const hard = b.hp > an.hp; an.hp = b.hp; if (hard || an.work > 0) { an.work = hard ? 0.3 : an.work - dt; if (Math.random() < dt * 9) { const q = Math.random() * 6.3, X = b.x + Math.cos(q) * b.w * 0.42, Z = b.y + Math.sin(q) * b.h * 0.42; fx.sparks(X, h + 0.2 + Math.random() * 0.5, Z, 2, 1, [1, 0.85, 0.6]); fx.smoke(X, h + 0.1, Z, 1, 0.3, 0.7, 0.55, 0.22); } } if (b.ruin) { this.fallenHouse(b, h, s); continue; } } // somebody is at work on it
        if (this.ride && this.ride.at === b.id && this.ride.glass && this.ride.zoom > 1.4) continue; // the lamp and the flagpole would fill the scope
        if (b.p >= 0 && !home) { const c = w.worn, k = b.id * 2.4; fx.gnd.put(b.x, h + 0.015, b.y, Math.max(b.w, b.h) * 1.45 + 1.8, k, 8, c.r, c.g, c.b, 0.42 * e, 0); } // trodden earth round it: nearly black and half clear, so shadows still show through
        this.model(home ? 'house' + b.k : b.ruin ? 'ruin' : b.type, home ? this.base(b.x, h, b.y, -(b.rot * Math.PI / 2 + 0.05), false, 1.05) : this.base(b.x, h + 0.03 - (1 - e) * (top + 0.1), b.y, b.r4 * Math.PI / 2, false), { ta: b.pt + wrap(b.ta - b.pt) * al, team: home ? G.models.tint(b.id, s.map.theme) : this.color(b.p), recoil: Math.max(0, 1 - (s.tick + al - (b.shot || -99)) / 8), seed: b.id * 1.7, hit: Math.max(0, 0.22 - (s.tick + al - b.hit) * 0.05), dmg: hp < 0.75 ? G.scar(1, (0.78 - hp) * 1.25, b.id) : 0, off: b.p >= 0 && s.players[b.p].low && (b.type === 'radar' || b.type === 'arc'), missile: b.arms ? 1 : b.mis ? b.mis.prog : 0, craft: b.set });
        if (home) { const p = b.men.length ? this.holder(b) : -1; if (p >= 0) this.push(this.flagG, this.base(b.x + 0.25, h + this.kind(b).top - 0.1, b.y, Math.sin(this.t * 2.3 + b.id) * 0.25 - 0.6 + this.yaw - Math.PI / 4), this.color(p), 0, 0); }
        an.a += dt; if (b.ruin) { if (an.a > 0.3) { an.a = 0; fx.smoke(b.x + 0.7, h + 0.35, b.y, 1, 0.24, 2.2, 0.12, 0.7); } continue; } // a thin trail from the well
        if (up < 1) { const o = this.o; o.position.set(b.x, h, b.y); o.rotation.set(0, 0, 0); o.scale.set(b.w - 0.1, Math.min(1, 1.6 * (1 - up) + 0.25) * (top * 0.8 + 0.1), b.h - 0.1); o.updateMatrix(); this.push(this.scafG, o.matrix, NEUTRAL, 0, 0); if (Math.random() < dt * 5) fx.sparks(b.x + (Math.random() - 0.5) * b.w, h + e * top, b.y + b.h * 0.45, 3, 1, [0.7, 0.85, 1]); if (an.a > 0.05) { an.a = 0; const q = Math.random() * 6.3; fx.smoke(b.x + Math.cos(q) * b.w * 0.55, h + 0.1, b.y + Math.sin(q) * b.h * 0.55, 1, 0.5, 0.8, 0.5, 0.25); } continue; }
        const md = this.kind(b); if (b.men.length && md.floor && !(this.ride && this.ride.at === b.id) && (this.viewer < 0 || s.players[this.viewer].vis[b.cy * N + b.cx])) this.crew(b, h + 0.03 + md.floor, al, live, dt); if (md.smoke && !(b.p >= 0 && s.players[b.p].low) && an.a > 0.16) { an.a = 0; const q = md.smoke[Math.random() * md.smoke.length | 0]; const c = Math.cos(b.r4 * Math.PI / 2), n = Math.sin(b.r4 * Math.PI / 2); fx.smoke(b.x + q[0] * c - q[2] * n, h + q[1], b.y + q[0] * n + q[2] * c, 1, 0.26, 2.2, 0.72, 0.55); }
        if (b.stun > s.tick && Math.random() < dt * 7) fx.sparks(b.x + (Math.random() - 0.5) * b.w, h + top * 0.6, b.y + (Math.random() - 0.5) * b.h, 3, 1.4, [0.6, 0.8, 1]);
        an.b += dt; if (hp < 0.6 && an.b > (hp < 0.4 ? 0.1 : 0.2)) { an.b = 0; const sx = b.x + Math.sin(b.id * 5) * b.w * 0.28, sz = b.y + Math.cos(b.id * 3) * b.h * 0.28; fx.smoke(sx, h + top * 0.55, sz, 1, hp < 0.4 ? 0.45 : 0.32, 1.8, hp < 0.4 ? 0.1 : 0.42, 1); if (hp < 0.4) { fx.fire(sx, h + top * 0.45, sz, 1, 0.36, 0.5); fx.fire(b.x - Math.sin(b.id * 5) * b.w * 0.25, h + top * 0.35, b.y + 0.3, 1, 0.3, 0.5); } }
        if (b.fix && Math.random() < dt * 8) fx.sparks(b.x + (Math.random() - 0.5) * b.w * 0.7, h + top * 0.5, b.y + (Math.random() - 0.5) * b.h * 0.7, 3, 1.2, [0.7, 0.85, 1]);
      }
      for (const u of s.units) {
        if (u.dead || !this.seen(u)) continue; const mask = this.hid(u), type = mask ? 'rifle' : u.type, D = U[type], x = lerp(u.px, u.x), z = lerp(u.py, u.y); if (!near(x, z, 2) || (this.ride && this.crowds(u, x, z))) continue; this.busy++;
        const an = this.state(u.id, live), a = u.pa + wrap(u.a - u.pa) * al, ta = u.pt + wrap(u.ta - u.pt) * al, alt = this.alt(u) + (u.bay && !(u.out && u.ord.t !== 'service') ? 0.09 : 0), rise = an.alt === undefined || Math.abs(an.alt - alt) > 1 ? alt : an.alt + (alt - an.alt) * Math.min(1, dt * 14), y = (u.home && u.low ? w.raw(x, z) + 0.1 : this.floor(u, x, z)) + rise + (u.fly && !u.low && !D.jet && !D.plane ? Math.sin(this.t * 1.8 + u.id) * 0.07 : 0); an.alt = rise;
        const mv = Math.min(1, u.sp / 0.05), d = hyp(x - (an.x === undefined ? x : an.x), z - (an.z === undefined ? z : an.z)); an.x = x; an.z = z; if (d < 1) an.walk += d * (u.armor === 'inf' ? 9 : 5); an.mv += (mv - an.mv) * Math.min(1, dt * 12);
        if (u.hs === 'dig') { an.walk += dt * 9; if (Math.random() < dt * 14) fx.add({ x: x + Math.cos(a) * 0.8, y: y + 0.15, z: z + Math.sin(a) * 0.8, vx: (Math.random() - 0.5) * 1.2, vy: 1.6, vz: (Math.random() - 0.5) * 1.2, k: 0, c: [1, 0.75, 0.25], s0: 0.13, s1: 0.05, life: 0.45, al: 0.9, g: 6 }); }
        const inf = u.armor === 'inf', since = s.tick + al - (u.shot || -99), md = this.models[type]; if (inf) { const k = Math.min(1, dt * 9); an.aim = (an.aim || 0) + ((since < 50 ? 1 : 0) - (an.aim || 0)) * k; an.kn = (an.kn || 0) + ((md.kneel && (since < 50 || u.dug) && u.sp < 0.01 ? 1 : 0) - (an.kn || 0)) * k; }
        let lie = null; if (!u.fly && !inf) { // eased, as if on springs, so that it never snaps from one slope to another
          const g = u.hov && w.map.type[(z | 0) * N + (x | 0)] ? FLAT : this.rest(x, z, a, u.r), k = an.lie && d < 1 ? Math.min(1, dt * 10) : 1; lie = an.lie || (an.lie = [0, 0, 0]); for (let i = 0; i < 3; i++) lie[i] += (g[i] - lie[i]) * k;
        }
        const bs = this.base(x, y, z, a, lie, inf ? this.big : 1); if (this.ride && u.id === this.ride.id && !inf) this.rock(bs); if (D.jet) this.bank(u, an, a, bs, dt, x, y, z); else if (u.fly && !D.plane) { const lean = Math.min(1, u.sp / 0.2) * 0.2; an.lean = (an.lean || 0) + (lean - (an.lean || 0)) * Math.min(1, dt * 4); bs.multiply(this.M2.makeRotationZ(-an.lean)); }
        if (u.bed > 0) { if (an.bag === undefined) an.bag = a; const o = this.o; o.position.set(x, y - 0.02 - (1 - u.bed) * 0.2, z); o.rotation.set(0, -an.bag, 0); o.scale.setScalar(this.big); o.updateMatrix(); this.push(this.bagG, o.matrix, NEUTRAL, 0, 0); } else an.bag = undefined;
        if (u.land > s.tick) { const o = this.o; o.position.set(x, y + 0.35, z); o.rotation.set(Math.sin(this.t * 1.6 + u.id) * 0.12, u.id, Math.cos(this.t * 1.3 + u.id) * 0.12); o.scale.setScalar(1.25); o.updateMatrix(); this.push(this.chuteG, o.matrix, this.color(u.p), 0, 0); }
        if (u.mend && s.tick - u.mend < 12 && !inf && Math.random() < dt * 9) { const k = Math.random() * 6.3; fx.sparks(x + Math.cos(k) * u.r * 0.8, y + 0.15 + Math.random() * 0.35, z + Math.sin(k) * u.r * 0.8, 4, 1.3, [1, 0.85, 0.55]); }
        if (u.stun > s.tick && Math.random() < dt * 9) { const r = () => (Math.random() - 0.5) * u.r * 2, p = [x + r(), y + 0.15, z + r()], q = [x + r(), y + 0.45 + Math.random() * 0.2, z + r()]; fx.line({ a: p, b: q, w: 0.04, c: [0.45, 0.75, 1], life: 0.15, al: 1 }); fx.sparks(q[0], q[1], q[2], 2, 1, [0.6, 0.85, 1]); }
        this.model(type, bs, { ta: ta - a, off: u.low, team: this.color(mask ? this.viewer : u.p), recoil: Math.max(0, 1 - (s.tick + al - (u.shot || -99)) / 7), walk: an.walk, move: an.mv, aim: an.aim, kneel: an.kn, load: u.cargo / G.data.LOAD, seed: u.id, hit: Math.max(0, 0.3 - (s.tick + al - u.hit) * 0.07) * (inf ? 0.25 : 0.22), dmg: !inf && u.hp < u.max * 0.75 ? G.scar(0, (0.78 - u.hp / u.max) * 1.25, u.id) : 0 });
        an.a += dt; an.b += d;
        if (!u.fly && u.armor !== 'inf') {
          if (an.b > 0.42) { an.b = 0; if (w.map.type[(z | 0) * N + (x | 0)] === 0) { fx.mark(x - Math.cos(a) * 0.3, w.raw(x, z) + 0.02, z - Math.sin(a) * 0.3, (u.r + 0.12) * 1.3, 5, 0.42, 14, a + Math.PI / 2); if (Math.random() < 0.6) fx.add({ x: x - Math.cos(a) * 0.5, y: y + 0.08, z: z - Math.sin(a) * 0.5, vx: 0, vy: 0.25, vz: 0, k: 1, c: this.dust || (this.dust = [0.6, 0.52, 0.4]), s0: 0.25, s1: 0.75, life: 0.8, al: 0.28, vr: 0.4 }); } }
          const f = u.hp / u.max; if (f < 0.5 && an.a > (f < 0.25 ? 0.12 : 0.22)) { an.a = 0; const X = x - Math.cos(a) * 0.3, Z = z - Math.sin(a) * 0.3; fx.smoke(X, y + 0.45, Z, 1, f < 0.25 ? 0.26 : 0.18, 1.2, f < 0.25 ? 0.12 : 0.45, 0.9); if (f < 0.15) fx.fire(X, y + 0.36, Z, 1, 0.16, 0.35); } // thin and grey at first, black near the end
        }
      }
      if (this.t - (this.lastGc || 0) > 5) { this.lastGc = this.t; for (const k of this.anim.keys()) if (!s.ents.has(k)) this.anim.delete(k); }
      for (const q of s.shots) this.shot(q, al, dt); this.scouts(al, near);
      this.obstacles(near); this.logs(near, al); this.walls(near); this.fuses(); this.spans(near, live, dt);
      this.remains(dt, near); const o = this.o; for (const c of fx.chunks) { o.position.set(c.x, c.y, c.z); o.rotation.set(c.r, c.r * 0.7, c.r * 0.4); o.scale.setScalar(c.s); o.updateMatrix(); this.push(this.chunkG, o.matrix, c.team || this.grey || (this.grey = new THREE.Color(0.12, 0.11, 0.1)), 0, c.team ? 0 : G.scar(2, 0.7, 1)); if (c.vy > 0.3 && Math.random() < 0.25) fx.smoke(c.x, c.y, c.z, 1, 0.14, 0.6, 0.15, 0.1); }
      this.marks(al); fx.update(dt, this.focus); if (this.ghost) this.ghosts(); if (this.plot) { this.laying(this.plot.cells, [0.45, 1, 0.4], 0.85); this.laying(this.plot.bad, [1, 0.2, 0.12], 0.85); } if (this.todo && this.todo.length) this.laying(this.todo, [0.95, 0.85, 0.45], 0.4);
      if (this.want) { const [set, k] = this.want; set[k] = G.models[set === this.hi ? 'hi' : 'lo'](k); this.want = null; }
      if (this.ride) this.arms(this.ride); this.weather();
      this.commit(); fx.flush(); const sm = this.r.shadowMap; this.odd = !this.odd; sm.autoUpdate = !(this.lv > 1 && this.odd) || this.world.fresh; this.world.fresh = false;
      this.r.info.render.frame++; // three sends new positions once per frame number, and would skip them in every frame without a shadow pass
      this.r.render(this.scene, this.cam);
    }
    // Jets roll into their turns, lift their nose as they climb, and leave a hot glow behind them.
    bank(u, an, a, M, dt, x, y, z) {
      const k = Math.min(1, dt * 5), turn = dt > 0 ? wrap(a - (an.wasA === undefined ? a : an.wasA)) / dt : 0; if (dt > 0) an.wasA = a; an.roll = (an.roll || 0) + ((u.low ? 0 : Math.max(-1, Math.min(1, turn * 0.6))) - (an.roll || 0)) * k; const up = u.fs === 'roll' && u.alt > 0 && u.alt < 1 ? 0.28 : 0; an.lean = (an.lean || 0) + (up - (an.lean || 0)) * k;
      M.multiply(this.M2.makeRotationZ(an.lean)).multiply(this.M2.makeRotationX(an.roll)); if (dt > 0 && u.v > 1 && u.fs !== 'final' && u.fs !== 'in') { this.fx.flash(x - Math.cos(a) * 0.8, y + 0.18, z - Math.sin(a) * 0.8, u.fs === 'roll' ? 0.7 : 0.45, [1, 0.6, 0.3], 0.07); if (!u.low && Math.random() < dt * 22) this.fx.smoke(x - Math.cos(a) * 0.9, y + 0.18, z - Math.sin(a) * 0.9, 1, 0.13, 0.6, 0.6, 0); }
    }
    // Fallen soldiers and burnt-out vehicles stay for a while, then sink. They are only pictures: the battle knows nothing of them.
    remains(dt, near) {
      const y0 = f => this.world.raw(f.x, f.z); let w = 0; const L = this.fallen, M2 = this.M3 || (this.M3 = new THREE.Matrix4());
      for (const f of L) {
        if (f.rub) { f.t += dt; if (f.t >= f.life || this.sim.blds.some(b => !b.dead && Math.abs(b.x - f.x) < (b.w + f.w) / 2 && Math.abs(b.y - f.z) < (b.h + f.h) / 2)) continue; L[w++] = f; if (!near(f.x, f.z, 4)) continue; const q = Math.max(0, f.t - f.life + 4) / 4; this.push(f.rub, this.base(f.x, this.world.raw(f.x, f.z) + 0.02 - q * q * 0.5, f.z, 0), f.team, 0, G.scar(1, 0.35, f.x)); f.s += dt; if (f.t < 14 && f.s > 0.2) { f.s = 0; const a = Math.sin(f.t * 7) * f.w * 0.3, c = Math.cos(f.t * 5) * f.h * 0.3; this.fx.smoke(f.x + a, y0(f) + 0.15, f.z + c, 1, 0.5, 2.4, 0.1, 0.9); if (f.t < 8) this.fx.fire(f.x + c, y0(f) + 0.1, f.z + a, 1, 0.32, 0.6); } continue; }
        f.t += dt; if (!f.inf && f.t > 0.7 && f.t < f.life - 1.5 && this.sim.units.some(u => !u.dead && !u.fly && Math.abs(u.x - f.x) + Math.abs(u.y - f.z) < 0.9)) f.t = f.life - 1.5; // driven over: it goes under at once, so wrecks never hide the living
        const life = f.life; if (f.t >= life) continue; L[w++] = f; if (!near(f.x, f.z, 2)) continue;
        const sink = Math.max(0, f.t - life + (f.inf ? 2.5 : 1.5)) / (f.inf ? 2.5 : 1.5), y = this.world.at(f.x, f.z) - sink * sink * (f.inf ? 0.25 : 0.8);
        if (f.inf) { const q = f.flat ? 1 : Math.min(1, f.t / 0.45), k = q * q; const m = this.base(f.x, y + 0.07 * k, f.z, f.a, false, this.big); m.multiply(M2.makeRotationZ(f.side * 1.5 * k)); this.model(f.type, m, { team: f.team, walk: f.seed, move: 0.55 * k, aim: 1 - k * 0.6, seed: f.seed }); continue; }
        const M = this.base(f.x, y - 0.06, f.z, f.a, this.rest(f.x, f.z, f.a, 0.45), 0.95); M.multiply(M2.makeRotationX(f.tip)); let off = null;
        if (f.toss) { const q = Math.min(1, f.t / 0.55), o = this.o; o.position.set(-0.5 * q, -0.24 * q + 2.2 * q * (1 - q), f.toss * 0.62 * q); o.rotation.set(f.toss * 0.5 * q, 0, q * (1 - q) * 3); o.scale.setScalar(1); o.updateMatrix(); off = (this.M4 || (this.M4 = new THREE.Matrix4())).multiplyMatrices(M, o.matrix); } // the turret is thrown off, and lies beside or half across the hull
        this.model(f.type, M, { ta: f.ta, team: f.team, seed: 0, recoil: 0.4, dmg: G.scar(2, f.burn, f.seed * 2.6), off: 1, blown: off });
        f.s += dt; if (f.t < 4 + 7 * f.burn && f.s > (f.t < 5 ? 0.13 : 0.25)) { f.s = 0; this.fx.smoke(f.x, y + 0.4, f.z, 1, 0.2 + 0.14 * f.burn, 1.7, f.burn > 0.6 && f.t < 6 ? 0.08 : 0.4, 1); if (f.t < 6 && f.burn > 0.6) this.fx.fire(f.x + Math.sin(f.t * 9) * 0.2, y + 0.3, f.z, 1, 0.26, 0.45); }
      }
      L.length = w;
    }
    state(id, live) { live.add(id); let a = this.anim.get(id); if (!a) this.anim.set(id, a = { walk: 0, mv: 0, a: 0, b: 0, m: 0 }); return a; }

    // Hidden mines are only drawn for those who know of them
    obstacles(near) {
      const w = this.world, g = this.fx.gnd; for (const q of this.sim.obs.values()) {
        if (this.viewer >= 0 && !(q.seen >> this.viewer & 1)) continue; const x = q.i % N + 0.5, z = (q.i / N | 0) + 0.5; if (!near(x, z, 1)) continue;
        this.push(this.mineG, this.base(x, w.at(x, z) - 0.01, z, (q.i * 7 % 13) * 0.5), NEUTRAL, 0, 0); const c = this.color(q.p); g.put(x, w.at(x, z) + 0.04, z, 0.75, 0, 7, c.r + 0.15, c.g + 0.15, c.b + 0.15, 0.8, 0.3);
      }
    }
    // Trees that have been knocked down: over in half a second, then flat on the ground beside their stump. Boulders on desert maps go to pieces
    logs(near, al) {
      const L = this.world.logs, o = this.o, S = this.M2, put = (p, M) => { // with real leaves close to someone at ground level, as they had while they stood
        const e = p.near; if (!this.ride || !e || p.lay >= G.leaves.CAP || hyp(M.elements[12] - this.ride.x, M.elements[14] - this.ride.z) > 12) return this.push(p.lo, M, NEUTRAL, 0, 0); M.toArray(e.instanceMatrix.array, p.lay++ * 16); G.leaves.show(e, p.lay); };
      if (this.ride) for (const p of this.world.props) if (p.near) { if (p.lay > p.stood) G.leaves.show(p.near, p.stood); p.lay = p.stood; }
      for (const q of L) {
        if (!near(q.x, q.z, 2)) continue; const f = Math.min(1, (this.sim.tick + al - q.t) / 13), k = Math.max(0, f * f); if (q.p.stone) { for (let i = 0; i < 4; i++) { const a = q.r + i * 1.6, d = i ? 0.34 * k * q.s : 0; o.position.set(q.x + Math.cos(a) * d, q.y, q.z + Math.sin(a) * d); o.rotation.set(0, a * 3, 0); o.scale.set(q.s * (1 - 0.5 * k), q.s * (1 - 0.72 * k), q.s * (1 - 0.5 * k)); o.updateMatrix(); this.push(q.p.lo, o.matrix, NEUTRAL, 0, 0); } continue; }
        o.position.set(0, 0, 0); o.rotation.set(0, q.r, 0); o.scale.setScalar(q.s); o.updateMatrix(); const M = this.M.makeRotationAxis(this.ax || (this.ax = new V3()), 0); this.ax.set(Math.sin(q.a), 0, -Math.cos(q.a)); M.makeRotationAxis(this.ax, 1.5 * k).multiply(o.matrix).premultiply(S.makeScale(1, 1 - 0.5 * k, 1)); M.setPosition(q.x, q.y + 0.13 * k, q.z); put(q.p, M);
        o.position.set(q.x, q.y, q.z); o.scale.setScalar(q.s); o.updateMatrix(); this.push(this.stumpG, o.matrix, NEUTRAL, 0, 0);
      }
    }
    // A post in each cell, and half a length towards every neighbour of the same side. Slanting pieces only where no straight ones lead round the corner
    walls(near) {
      const s = this.sim, w = this.world, o = this.o; if (!s.bricks.length) return; const at = (b, x, y) => { const q = s.get(s.occ[(b.cy + y) * N + b.cx + x]); return !!q && q.type === 'wall' && q.p === b.p && this.seen(q); };
      for (const b of s.bricks) {
        if (b.dead || !this.seen(b) || !near(b.x, b.y, 1)) continue; const up = Math.max(0, b.up); if (!up) { this.fx.gnd.put(b.x, w.at(b.x, b.y) + 0.1, b.y, 0.9, 0, 6, 0.95, 0.85, 0.45, 0.4, 0.2); continue; }
        const hp = b.hp / b.max, team = this.color(b.p), hit = Math.max(0, 0.22 - (s.tick - b.hit) * 0.05), dmg = up === 1 && hp < 0.66 ? (0.66 - hp) * 1.5 : 0, y = w.at(b.x, b.y) - (1 - up) * 0.6 - dmg * 0.12, scar = G.scar(1, dmg, b.id);
        const part = (geo, a, l) => { o.position.set(b.x, y, b.y); o.rotation.set(0, -a, 0); o.scale.set(l, 1, 1); o.updateMatrix(); this.push(geo, o.matrix, team, hit, scar); };
        part(this.postG, 0, 1); for (const [x, z, a] of [[1, 0, 0], [0, 1, 1], [-1, 0, 2], [0, -1, 3]]) if (at(b, x, z)) part(this.armG, a * Math.PI / 2, 1);
        for (const [x, z, a] of [[1, 1, 1], [-1, 1, 3], [-1, -1, 5], [1, -1, 7]]) if (at(b, x, z) && !at(b, x, 0) && !at(b, 0, z)) part(this.armG, a * Math.PI / 4, Math.SQRT2);
      }
    }
    fuses() { // explosives blink faster and faster
      const s = this.sim; for (const q of s.bombs) { const b = s.get(q.id); if (!b || !this.seen(b)) continue; const left = (q.at - s.tick) / G.data.TPS, k = left > 5 ? 1.2 : left > 2 ? 3 : 7; if (this.t * k % 1 < 0.4) for (const [x, z] of b.w > 1 ? [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]] : [[0, 0.5]]) this.fx.flash(b.x + x * b.w, this.world.raw(b.x, b.y) + 0.35, b.y + z * b.h, 0.9, [1, 0.2, 0.1], 0.06); }
    }
    laying(cells, c, a) { // walls and mines about to be laid, and mines a Sapper still has to lay
      const g = this.fx.gnd, w = this.world; for (const i of cells) { const x = i % N + 0.5, z = (i / N | 0) + 0.5; g.put(x, w.at(x, z) + 0.1, z, 1, 0, 6, ...c, a, 0.2); }
    }

    // How far things reach. With several selected, one line goes round all of them together. fire: weapons, else sight
    ring(list, fire) { // blue dashes for sight. fire: a ring of small orange drops, for what reaches every way at once
      const g = this.fx.gnd, w = this.world, c = fire ? [1, 0.5, 0.1] : [0.5, 0.8, 1], step = Math.max(0.45, this.dist * 0.022) * (fire ? 2.6 : 1), size = Math.max(0.16, this.dist * 0.009) * (fire ? 3.4 : 1);
      for (const a of list) { const n = Math.max(12, Math.round(a.r * 6.283 / step)); for (let i = 0; i < n; i++) {
        if (!fire && i % 4 > 1) continue; const t = i / n * 6.283, x = a.x + Math.cos(t) * a.r, z = a.z + Math.sin(t) * a.r; if (x < 0.1 || z < 0.1 || x > N - 0.1 || z > N - 0.1 || Math.abs(x - this.x) + Math.abs(z - this.z) > this.focus.r * 2.6 || list.some(b => b !== a && (x - b.x) * (x - b.x) + (z - b.z) * (z - b.z) < b.r * b.r - 0.01)) continue;
        g.put(x, Math.max(-0.3, w.at(x, z)) + 0.1, z, size, fire ? t : 0, fire ? 9 : 0, ...c, 0.95, fire ? 0 : 0.5);
      } }
    }
    ranges(al) {
      if (this.ride || !this.sel.size || this.sel.size > 40) return; const { W } = G.data, s = this.sim, L = [...this.sel].map(i => s.get(i)).filter(e => e && !e.dead && this.holder(e) >= 0 && this.seen(e)), at = (e, r) => ({ x: e.unit ? e.px + (e.x - e.px) * al : e.x, z: e.unit ? e.py + (e.y - e.py) * al : e.y, r });
      const gun = e => e.men.length && s.defOf(e).ports && this.holder(e) >= 0 ? e.men.reduce((a, u) => { const w = s.gun(u); return w && (!a || w.range > a.range) ? w : a; }, null) : e.unit ? W[e.w] : W[e.wp]; const G1 = L.filter(gun);
      // A gun that has to turn gets one large drop, pointing where it points. Only what fires every way at once has a ring: arc towers, and soldiers at windows
      const aims = e => !e.men.length && (e.unit || B[e.type].turret); for (const e of G1) if (aims(e)) { const p = at(e, 0), w = gun(e); this.fx.drops.put(p.x, p.z, e.pt + wrap(e.ta - e.pt) * al, w.range, w.min || 0, this.world); }
      this.ring(G1.filter(e => !aims(e)).map(e => at(e, gun(e).range)), true); if (L.length === 1) { const e = L[0]; if (!e.unit && B[e.type].blast) this.ring([at(e, B[e.type].blast.r)], true); this.ring([at(e, e.type === 'house' ? Math.max(...e.men.map(u => U[u.type].sight)) : e.unit ? U[e.type].sight : B[e.type].sight + (e.w > 1 ? 1 : 0))], false); }
    }

    // A house that has been shot down. Built up again, it rises out of its own rubble inside a scaffold
    fallenHouse(b, h, s) {
      const k = `home${b.w}x${b.h}/${G.models.style}`, f = b.hp / b.max, md = this.models['house' + b.k], tint = G.models.tint(b.id, s.map.theme); if (f < 0.7) this.push(this.rub[k] || (this.rub[k] = G.models.fallen(b.w, b.h)), this.base(b.x, h + 0.02, b.y, 0), tint, 0, G.scar(1, 0.3, b.id));
      if (!f) return; this.model('house' + b.k, this.base(b.x, h - (1 - f) * (md.top + 0.1), b.y, -(b.rot * Math.PI / 2 + 0.05), false, 1.05), { ta: 0, team: tint, recoil: 0, seed: b.id * 1.7, hit: 0, dmg: 0, off: false, missile: 0 });
      const o = this.o; o.position.set(b.x, h, b.y); o.rotation.set(0, 0, 0); o.scale.set(b.w - 0.1, Math.min(md.top * 0.8, 0.35 + f * md.top), b.h - 0.1); o.updateMatrix(); this.push(this.scafG, o.matrix, NEUTRAL, 0, 0);
    }

    // Damage and repairs on bridges. The bridge itself, standing or broken, is part of the scenery: World.syncSpans
    spans(near, live, dt) {
      const fx = this.fx, s = this.sim; for (const b of s.spans) {
        const d = b.deck, f = b.hp / b.max; if (f >= 1 || !near(b.x, b.y, d.len / 2 + 2)) continue; const an = this.state(b.id, live), [ux, uy] = s.lane(d), at = (a, c) => [b.x + ux * a - uy * c, b.y + uy * a + ux * c]; an.a += dt;
        if (!b.dead) { if (f < 0.66 && an.a > 0.12) { an.a = 0; for (let i = 0; i < (f < 0.35 ? 2 : 1); i++) { const [x, z] = at(Math.sin(b.id * 5 + i * 2) * d.len * 0.3, Math.cos(b.id * 3 + i) * d.w * 0.35); fx.smoke(x, 0.15, z, 1, 0.4, 1.9, 0.14, 0.9); if (f < 0.35) fx.fire(x, 0.12, z, 1, 0.32, 0.5); } } continue; }
        if (!f) continue; const n = Math.max(4, Math.round(d.len)), k = Math.floor(n * f), G2 = this.planks || (this.planks = {}), g = G2[d.w] || (G2[d.w] = G.models.planks(d.w)), a = G.map.angle(d); // a timber deck grows from both banks
        for (let i = 0; i < k; i++) { const j = i & 1 ? n - 1 - (i >> 1) : i >> 1, [x, z] = at((j + 0.5) / n * d.len - d.len / 2, 0); this.push(g, this.base(x, 0, z, a), NEUTRAL, 0, 0); }
      }
    }
    border() { // where nobody may cross during a truce. The border itself is in the dark, so there is a line just inside it on each side, and players see their own
      const g = this.fx.gnd, w = this.world, step = Math.max(0.3, this.dist * 0.012), size = Math.max(0.28, this.dist * 0.014);
      for (const [a, b, c, d] of this.sim.lines) for (const side of [-1.7, 1.7]) { const l = hyp(c - a, d - b), n = Math.floor(l / step), ox = (b - d) / l * side, oy = (c - a) / l * side; for (let i = 0; i <= n; i++) { if (i % 6 > 3) continue; const x = a + (c - a) * i / n + ox, z = b + (d - b) * i / n + oy; if (Math.abs(x - this.x) + Math.abs(z - this.z) < this.focus.r * 2.6) g.put(x, Math.max(-0.3, w.at(x, z)) + 0.1, z, size, 0, 0, 1, 0.97, 0.88, 0.95, 0.5); } }
    }
    marks(al) { // selection rings, rally points
      if (this.sim.truce) this.border();
      this.ranges(al);
      const g = this.fx.gnd, s = this.sim, w = this.world;
      { // patrols: the path being clicked out, and those of whoever is selected
        const seen = new Set(), way = (q, c) => { for (let k = 0; k < q.length; k++) { const a = q[k], b = q[(k + 1) % q.length], ax = a % N + 0.5, ay = (a / N | 0) + 0.5, dx = b % N + 0.5 - ax, dy = (b / N | 0) + 0.5 - ay, n = Math.max(1, Math.ceil(hyp(dx, dy) / 0.7)); if (near(ax, ay)) g.put(ax, w.at(ax, ay) + 0.1, ay, 0.55, 0, 1, ...c, 0.9, 0.5); if (q.length === 2 && k) break; for (let i = 1; i < n; i++) { const x = ax + dx * i / n, z = ay + dy * i / n; if (near(x, z)) g.put(x, Math.max(-0.3, w.at(x, z)) + 0.1, z, 0.2, 0, 0, ...c, 0.8, 0.4); } } }, near = (x, z) => Math.abs(x - this.x) + Math.abs(z - this.z) < this.focus.r * 2.6;
        if (this.path && this.path.length) way(this.path, [1, 0.85, 0.35]);
        for (const id of this.sel) { const u = s.get(id), L = u && u.unit && u.p === this.viewer && u.ord.loop; if (L && !seen.has(L)) { seen.add(L); way(L.pts, [0.45, 1, 0.5]); } }
      }
      for (const id of this.sel) { // a dotted line to whoever a selected unit is following
        const u = s.get(id), L = u && u.unit && u.p === this.viewer && u.ord.t === 'guard' && s.get(u.ord.id); if (!L) continue; const d = hyp(L.x - u.x, L.y - u.y), n = Math.min(40, Math.floor(d / 0.5)); for (let i = 1; i < n; i++) { const x = u.x + (L.x - u.x) * i / n, z = u.y + (L.y - u.y) * i / n; g.put(x, w.at(x, z) + 0.1, z, 0.16, 0, 0, 0.45, 1, 0.5, 0.8, 0.4); }
      }
      for (const id of this.sel) {
        const e = s.get(id); if (!e || !this.seen(e)) continue; const mine = e.p === this.viewer, pal = !mine && this.viewer >= 0 && s.ally && s.ally(this.viewer, e.p), c = mine ? [0.75, 1, 0.55] : pal ? [0.45, 0.75, 1] : e.p < 0 ? [1, 0.95, 0.7] : [1, 0.35, 0.25];
        if (e.unit) { const x = e.px + (e.x - e.px) * al, z = e.py + (e.y - e.py) * al; g.put(x, this.floor(e, x, z) + 0.05, z, (e.r + 0.16) * 2.3, 0, 7, c[0], c[1], c[2], 0.95, 0.2); }
        else if (e.deck) { const d = e.deck, [ux, uy] = s.lane(d), n = Math.round(d.len / 0.55); for (let i = 0; i <= n; i++) for (const k of [-1, 1]) { const a = (i / n - 0.5) * d.len, q = k * (d.w / 2 - 0.35); g.put(e.x + ux * a - uy * q, 0.16, e.y + uy * a + ux * q, 0.24, 0, 0, c[0], c[1], c[2], 0.9, 0.4); } }
        else { for (let y = 0; y < e.h; y++) for (let x = 0; x < e.w; x++) g.put(e.cx + x + 0.5, w.raw(e.x, e.y) + 0.12, e.cy + y + 0.5, 1.12, 0, 6, c[0], c[1], c[2], 0.35, 0.3); if (e.type === 'gate' && mine) { const o = s.exitOf(e); if (o) { const d = hyp(o.x - e.x, o.y - e.y), n = Math.floor(d / 0.7); for (let i = 1; i < n; i++) { const f = (i + this.t * 2 % 1) / n, x = e.x + (o.x - e.x) * f, z = e.y + (o.y - e.y) * f; g.put(x, Math.max(-0.3, w.at(x, z)) + 0.1, z, 0.2, 0, 0, 0.45, 0.95, 1, 0.8, 0.5); } } } if (mine && e.rally) { const y0 = w.at(e.x, e.y) + 0.15, y1 = w.at(e.rally.x, e.rally.y) + 0.1; const o = s.before(e, 0), d = hyp(e.rally.x - o.x, e.rally.y - o.y), n = Math.min(80, Math.floor(d / 0.5)); void y0; for (let i = 1; i < n; i++) { const x = o.x + (e.rally.x - o.x) * i / n, z = o.y + (e.rally.y - o.y) * i / n; g.put(x, Math.max(-0.3, w.at(x, z)) + 0.1, z, 0.2, 0, 0, c[0], c[1], c[2], 0.85, 0.4); } this.push(this.flagG, this.base(e.rally.x, y1 - 0.1, e.rally.y, Math.sin(this.t * 2.3) * 0.25 - 0.6 + this.yaw - Math.PI / 4, false, 1.3), this.color(e.p), 0, 0); g.put(e.rally.x, y1, e.rally.y, 0.7, 0, 7, c[0], c[1], c[2], 0.9, 0.2); } }
      }
      if (this.aim) g.put(this.aim.x, w.raw(this.aim.x, this.aim.y) + 0.1, this.aim.y, (this.aim.r || 5.5) * 2, this.t * 0.5, 3, 1, 0.25, 0.15, 0.9, 0.5);
      for (const q of s.shots) if (q.k === 'nuke' && q.p === this.viewer) g.put(q.tx, w.raw(q.tx, q.ty) + 0.1, q.ty, 10 + Math.sin(this.t * 8), 0, 3, 1, 0.25, 0.15, 0.9, 0.5);
    }
    zap(x, z) { // someone goes into a teleporter or comes out of one
      if (this.viewer >= 0 && !this.sim.players[this.viewer].vis[(z | 0) * N + (x | 0)]) return; const fx = this.fx, y = this.world.at(x, z), c = [0.45, 0.95, 1];
      fx.flash(x, y + 0.35, z, 1.7, c, 0.22); fx.glow(x, y, z, 3.2, [0.2, 0.7, 0.9], 0.35); fx.wave(x, y + 0.08, z, 2.4, 0.4, c); fx.sparks(x, y + 0.3, z, 10, 2, [0.6, 0.95, 1]); for (let i = 0; i < 3; i++) fx.line({ a: [x + (i - 1) * 0.16, y, z], b: [x + (i - 1) * 0.16, y + 1.5 - Math.abs(i - 1) * 0.5, z], w: 0.07, c, life: 0.3, al: 0.8 });
    }
    ghosts() { // building about to be placed
      const { type, x, y, ok, r = 0 } = this.ghost, D = B[type], d = this.sim.span(type, r), g = this.fx.gnd, w = this.world, h = w.raw(x + d.w / 2, y + d.h / 2);
      for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) g.put(x + i + 0.5, h + 0.14, y + j + 0.5, 1, 0, 6, ok ? 0.45 : 1, ok ? 1 : 0.2, ok ? 0.4 : 0.12, 0.85, 0.2);
      if (ok) this.model(type, this.base(x + d.w / 2, h + 0.06, y + d.h / 2, r * Math.PI / 2), { ta: -0.7, team: this.color(this.viewer), hit: 0.05, seed: 0 });
      if (D.spin) { // arrows out of the door
        const e = { x: x + d.w / 2, y: y + d.h / 2, w: d.w, h: d.h, r4: r }, c = ok ? [0.6, 1, 0.5] : [1, 0.35, 0.2], dot = (out, side, s) => { const p = this.sim.before(e, out, side); g.put(p.x, w.at(p.x, p.y) + 0.12, p.y, s, 0, 0, ...c, 0.95, 0.5); };
        for (let k = 0; k < 3; k++) { const o = 0.6 + k * 0.7 + this.t * 0.8 % 0.7; for (let j = -3; j <= 3; j++) dot(o - Math.abs(j) * 0.13, j * 0.15, 0.24); }
      }
      if (D.blast) this.ring([{ x: x + d.w / 2, z: y + d.h / 2, r: D.blast.r }], true); // what it would take along if it blew up
      if (D.w1 || type === 'tower') this.ring([{ x: x + d.w / 2, z: y + d.h / 2, r: D.sight + (d.w > 1 ? 1 : 0) }], false);
      if (D.w1) { const R = G.data.W[D.w1].range; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283 + this.t * 0.1, X = x + 0.5 + Math.cos(a) * R, Z = y + 0.5 + Math.sin(a) * R; g.put(X, w.at(X, Z) + 0.1, Z, 0.3, 0, 0, 1, 1, 0.6, 0.9, 0.6); } }
    }
    perch(u) { const e = u && u.in && this.sim.get(u.in); return e ? this.kind(e).floor || 0 : 0; } // how far up a soldier inside something stands
    // Soldiers up a tower, or on anything else whose model has a floor to stand on
    indoors(b, h, al, live, dt) { // the room round someone playing a soldier in a house, with whoever else is in there
      const R = this.rooms || (this.rooms = {}), k = b.w + 'x' + b.h + G.models.style; this.push(R[k] || (R[k] = G.models.room(b.w, b.h)), this.base(b.x, h, b.y, 0), NEUTRAL, 0, 0); this.crew(b, h + G.models.ROOM.floor, al, live, dt);
    }
    crew(b, h, al, live, dt) {
      const s = this.sim; for (const u of b.men) {
        if (this.ride && (u.id === this.ride.id || (this.ride.at === b.id && hyp(u.x - this.ride.x, u.y - this.ride.z) < 0.5))) continue; // nor whoever stands right beside them
        const an = this.state(u.id, live), since = s.tick + al - (u.shot || -99), k = Math.min(1, dt * 9); an.aim = (an.aim || 0) + ((since < 50 ? 1 : 0) - (an.aim || 0)) * k; an.kn = 0;
        this.model(u.type, this.base(u.x, h, u.y, u.pa + wrap(u.a - u.pa) * al, false, 0.95), { ta: 0, team: this.color(u.p), recoil: Math.max(0, 1 - since / 7), walk: 0, move: 0, aim: an.aim, kneel: 0, seed: u.id, hit: 0, dmg: 0 });
      }
    }
    muzzle(ev) {
      const e = this.sim.get(ev.id), m = this.models[e ? e.type : 'tank'], z = m.muz ? m.muz[(this.mz = (this.mz || 0) + 1) % m.muz.length] : [0.35, 0.42, 0.08], c = Math.cos(ev.a), s = Math.sin(ev.a);
      if (e && this.ride && this.ride.foot && e.id === this.ride.id && this.ride.zoom <= 1.4) return new V3(0.1, -0.12, -0.75).applyMatrix4(this.cam.matrixWorld).toArray(); // out of the weapon in your hands
      if (e && e.armor === 'inf') { const k = this.big || 1, kn = this.anim.get(e.id); return [ev.x + (c * z[0] - s * z[2]) * k, this.world.at(ev.x, ev.y) + this.perch(e) + (z[1] - (kn && kn.kn || 0) * 0.17) * k, ev.y + (s * z[0] + c * z[2]) * k]; }
      const h = (e && e.unit ? this.floor(e, ev.x, ev.y) : this.world.at(ev.x, ev.y)) + (e && e.fly ? this.alt(e) : 0), ox = e && e.type === 'flak' ? -0.24 : e && e.type === 'jam' ? -0.32 : 0; return [ev.x + c * (z[0] + ox) - s * z[2], h + z[1], ev.y + s * (z[0] + ox) + c * z[2]];
    }
    shot(q, al, dt) {
      const fx = this.fx, w = this.world, x = q.px + (q.x - q.px) * al, z = q.py + (q.y - q.py) * al, o = this.o;
      if (q.k === 'nuke') {
        const T = (this.sim.tick + al - q.born) / TPS, total = (q.at - q.born) / TPS; let px, py, pz, down;
        if (T < 3.2) { px = q.sx - 0.12; pz = q.sy - 0.12; py = T * T * 5; } else { px = q.tx; pz = q.ty; const r = total - T; if (r > 1.6) return; py = r * 30; down = 1; }
        o.position.set(px, py + 0.5, pz); o.rotation.set(down ? Math.PI : 0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); this.push(this.nukeG, o.matrix, NEUTRAL, 0, 0);
        const k = down ? 1 : -1; for (let i = 0; i < 2; i++) { fx.fire(px, py + 0.4 + k * 0.7, pz, 1, 0.5, 0.3); fx.smoke(px, py + k * 1.1, pz, 1, 0.7, 2.4, 0.6, 0.1); } return;
      }
      const e = q.at0 || (q.at0 = { h0: Math.max(-0.3, w.at(q.sx, q.sy)) + (q.air ? 2.3 : 0.5 + this.perch(this.sim.get(q.by))) }), l = hyp(q.tx - q.sx, q.ty - q.sy) || 1, t = Math.min(1, hyp(x - q.sx, z - q.sy) / l), h1 = Math.max(-0.3, w.at(q.tx, q.ty)) + (q.tair ? 2.3 : 0.25);
      const arc = q.w.arc ? l * 0.42 : q.w.head === 'rocket' ? Math.min(0.9, l * 0.12) : 0, y = e.h0 + (h1 - e.h0) * t + 4 * arc * t * (1 - t); const sl = (h1 - e.h0) / l + 4 * arc * (1 - 2 * t) / l;
      o.position.set(x, y, z); o.rotation.set(0, -Math.atan2(q.ty - q.sy, q.tx - q.sx), Math.atan(sl), 'YXZ'); o.scale.setScalar(q.w.arc ? 1.7 : 1); o.updateMatrix(); o.rotation.order = 'XYZ';
      const rk = q.w.head === 'rocket'; this.push(rk ? this.missileG : this.shellG, o.matrix, NEUTRAL, rk ? 0 : 0.6, 0);
      if (rk) { fx.smoke(x, y, z, 1, 0.17, 0.7, 0.72, 0.05); fx.flash(x, y, z, 0.4, [1, 0.6, 0.25], 0.06); } else fx.flash(x, y, z, 0.42, [1, 0.8, 0.5], 0.05); void dt;
    }

    // Drones in the air: up from the rail, round over the middle of the map, and home again at the end. Only a picture, since nothing can reach one.
    // Rivals see one only where they see the ground below it
    scouts(al, near) {
      const s = this.sim, up = G.data.DRONE.up, o = this.o, R = N * 0.27, ease = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
      for (const b of s.blds) {
        if (!b.aloft || b.dead) continue; const T = up - (b.aloft - s.tick - al) / TPS, h = this.world.raw(b.x, b.y) + 0.57;
        const at = t => { const k = ease(Math.min(t / 14, (up - t) / 14)), a = t * 0.05 + Math.atan2(b.y - N / 2, b.x - N / 2), run = Math.min(t, 3) * 1.2 + b.x; return [run + (N / 2 + Math.cos(a) * R - run) * k, h + Math.min(t, 3) * 0.36 * (1 - k) + (5.5 - h) * k, b.y + 0.42 + (N / 2 + Math.sin(a) * R - b.y - 0.42) * k]; };
        const p = at(T), q = at(Math.min(up, T + 0.1)), dx = q[0] - p[0], dz = q[2] - p[2], l = hyp(dx, dz); if (!near(p[0], p[2], 8)) continue;
        if (this.viewer >= 0 && !s.ally(this.viewer, b.p) && !(p[0] >= 0 && p[2] >= 0 && p[0] < N && p[2] < N && s.players[this.viewer].vis[(p[2] | 0) * N + (p[0] | 0)])) continue;
        o.position.set(...p); o.rotation.set(0.12, l > 1e-4 ? -Math.atan2(dz, dx) : 0, Math.atan2(q[1] - p[1], l || 1), 'YXZ'); o.scale.setScalar(1.25); o.updateMatrix(); o.rotation.order = 'XYZ'; this.push(this.droneG, o.matrix, this.color(b.p), 0, 0);
      }
    }

    // ---------- turning events into pictures ----------
    event(e) {
      if (e.t === 'warp') { this.zap(e.x, e.y); this.zap(e.tx, e.ty); return; }
      const fx = this.fx, w = this.world, near = Math.abs(e.x - this.x) + Math.abs(e.y - this.z) < this.focus.r * 2.6;
      if (e.x !== undefined && this.viewer >= 0) { const v = this.sim.players[this.viewer].vis; if (!v[(e.y | 0) * N + (e.x | 0)] && !(e.t === 'span' && this.sim.get(e.id).cells.some(i => v[i])) && !(e.t === 'fire' && v[(e.ty | 0) * N + (e.tx | 0)])) return; }
      if (e.x !== undefined && !near && e.t !== 'nuke') return;
      const y = e.x !== undefined ? w.at(e.x, e.y) : 0;
      switch (e.t) {
        case 'fire': {
          const m = this.muzzle(e), own = !!(this.ride && this.ride.foot && e.id === this.ride.id), ty = Math.max(-0.3, w.at(e.tx, e.ty)) + (e.tair ? 2.3 : e.tb ? 0.45 : 0.25), j = () => (Math.random() - 0.5) * 0.35;
          if (e.k === 'arc') { fx.bolt(m, [e.tx, ty, e.ty]); fx.bolt(m, [e.tx, ty, e.ty]); fx.flash(m[0], m[1], m[2], 2.2, [0.5, 0.75, 1], 0.22); fx.glow(e.tx, w.at(e.tx, e.ty), e.ty, 4, [0.3, 0.5, 1], 0.25); fx.flash(e.tx, ty, e.ty, 1.8, [0.5, 0.75, 1], 0.2); fx.sparks(e.tx, ty, e.ty, 10, 2.4, [0.6, 0.8, 1]); fx.mark(e.tx, w.raw(e.tx, e.ty) + 0.02, e.ty, 0.8, 4, 0.7, 25); break; }
          if (e.k === 'flame') { // a jet that swells and cools as it goes
            const dx = e.tx - m[0], dy = ty - m[1], dz = e.ty - m[2], T = 0.32; fx.glow(m[0] + dx * 0.6, y, m[2] + dz * 0.6, 2.6, [1, 0.45, 0.12], 0.2);
            for (let i = 0; i < 6; i++) { const v = (0.75 + Math.random() * 0.35) / T; fx.add({ x: m[0] + dx * 0.05 * i, y: m[1] + dy * 0.05 * i, z: m[2] + dz * 0.05 * i, vx: dx * v + j(), vy: dy * v + 0.25, vz: dz * v + j(), k: 2, c: [1, 0.72, 0.5], s0: 0.1, s1: 0.75, life: T * (0.8 + Math.random() * 0.5), al: 0.9, add: 0.4, vr: 4 }); }
            if (Math.random() < 0.35) { fx.smoke(e.tx, ty + 0.2, e.ty, 1, 0.4, 1.1, 0.12, 0.8); fx.mark(e.tx + j(), w.raw(e.tx, e.ty) + 0.02, e.ty + j(), 0.7, 4, 0.5, 20); } break;
          }
          if (e.k === 'snipe') { fx.line({ a: m, b: [e.tx, ty, e.ty], w: 0.02, c: [0.9, 0.95, 1], life: 0.3, al: 0.7 }); if (!(this.ride && this.ride.foot && this.ride.zoom > 1.4 && e.id === this.ride.id)) { fx.flash(...m, 0.6, [1, 0.85, 0.5], 0.06); fx.smoke(...m, 1, 0.14, 0.6, 0.6, 0.2); } fx.sparks(e.tx, ty, e.ty, 3, 1.4); break; }
          if (e.k === 'coil') { fx.bolt(m, [e.tx, ty, e.ty]); if (!own) fx.flash(...m, 1.1, [0.5, 0.75, 1], 0.14); fx.flash(e.tx, ty, e.ty, own ? 0.5 : 1.1, [0.5, 0.75, 1], 0.14); fx.glow(e.tx, w.at(e.tx, e.ty), e.ty, 2.4, [0.3, 0.5, 1], 0.18); fx.sparks(e.tx, ty, e.ty, 5, 1.8, [0.6, 0.8, 1]); break; }
          if (e.k === 'lance') { // a white core in a wide blue sheath
            const b = [e.tx, ty, e.ty]; fx.line({ a: m, b, w: 0.24, c: [0.25, 0.5, 1], life: 0.3, al: 0.8 }); fx.line({ a: m, b, w: 0.07, c: [0.8, 0.95, 1], life: 0.42, al: 1 }); fx.flash(...m, 2, [0.5, 0.75, 1], 0.2); fx.flash(...b, 1.5, [0.6, 0.8, 1], 0.24); fx.glow(e.tx, w.at(e.tx, e.ty), e.ty, 4.2, [0.15, 0.3, 0.6], 0.32); fx.sparks(...b, 14, 3, [0.6, 0.85, 1]); fx.smoke(...b, 3, 0.35, 1, 0.3, 0.5); if (!e.tair) fx.mark(e.tx, w.raw(e.tx, e.ty) + 0.02, e.ty, 0.9, 4, 0.8, 25); break;
          }
          if (e.k === 'jam') { for (let i = 1; i <= 4; i++) { const q = i / 4; fx.add({ x: m[0], y: m[1], z: m[2], vx: (e.tx - m[0]) * 2.4, vy: (ty - m[1]) * 2.4, vz: (e.ty - m[2]) * 2.4, k: 3, c: [0.45, 0.8, 1], s0: 0.12, s1: 0.4 + q * 0.7, life: 0.42 * q, al: 0.5, add: 1 }); } fx.flash(e.tx, ty, e.ty, 0.9, [0.4, 0.75, 1], 0.12); fx.sparks(e.tx, ty, e.ty, 2, 1.5, [0.6, 0.85, 1]); break; }
          if (e.k === 'bomb') break;
          if (e.k === 'flak') { fx.line({ a: m, b: [e.tx + j(), ty + j(), e.ty + j()], w: 0.035, c: [1, 0.75, 0.35], life: 0.09, al: 0.9 }); fx.flash(...m, 0.55, [1, 0.8, 0.45], 0.06); if (e.tair) { fx.smoke(e.tx + j() * 2, ty + j() * 2, e.ty + j() * 2, 2, 0.3, 0.7, 0.12, 0.05); fx.flash(e.tx + j(), ty + j(), e.ty + j(), 0.7, null, 0.07); } else fx.sparks(e.tx + j(), ty, e.ty + j(), 2, 1.3); break; }
          if (e.k === 'rifle' || e.k === 'roof' || e.k === 'mg' || e.k === 'bunker') { fx.line({ a: m, b: [e.tx + j(), ty + j() * 0.5, e.ty + j()], w: 0.022, c: [1, 0.85, 0.5], life: 0.07, al: 0.85 }); fx.flash(...m, 0.42, [1, 0.8, 0.4], 0.05); if (Math.random() < 0.5) fx.sparks(e.tx + j(), ty, e.ty + j(), 1, 1.1); break; }
          const big = e.k === 'bastion' || e.k === 'howitzer' || e.k === 'twin' || e.k === 'turret'; fx.flash(...m, big ? 1.7 : own ? 0.4 : 1.2, [1, 0.75, 0.4], 0.09); fx.glow(m[0], y, m[2], big ? 3.4 : 2.6, [1, 0.6, 0.25], 0.13); fx.fire(...m, 2, 0.2, 0.14); fx.smoke(...m, big ? 5 : 3, big ? 0.32 : 0.22, 0.8, 0.55, 0.25); if (e.k === 'howitzer' || e.k === 'bastion') fx.smoke(e.x, y + 0.1, e.y, 5, 0.5, 0.9, 0.5, 0.2); // dust kicked up by the recoil
          break;
        }
        case 'hit': {
          const h = y + (e.air ? 2.3 : e.b ? 0.5 : 0.25);
          { const k = { howitzer: 0.95, bomb: 1.15, hail: 0.6, bastion: 0.8 }[e.k]; if (k) { fx.blast(e.x, y, e.y, k); break; } }
          fx.flash(e.x, h, e.y, 1.15, null, 0.1); fx.fire(e.x, h, e.y, 4, 0.26, 0.3); fx.smoke(e.x, h, e.y, 2, 0.3, 0.8, 0.22, 0.5); fx.sparks(e.x, h, e.y, 6, 2); if (!e.air && !e.b) fx.mark(e.x, y + 0.02, e.y, 0.75, 10, 0.85, 40); break;
        }
        case 'die': {
          const d = U[e.type], team = this.color(e.p);
          if (d.armor === 'inf') { fx.smoke(e.x, y + 0.1, e.y, 2, 0.24, 0.6, 0.4, 0.15); fx.mark(e.x, y + 0.02, e.y, 0.6, 4, 0.5, 18, undefined, [1, 0.3, 0.2]); }
          else fx.blast(e.x, y + (e.fly ? 2 : 0.1), e.y, d.r > 0.5 ? 1.3 : 1, team);
          if (e.sunk) { this.splash(e.x, e.y, 6); break; } if (!e.fly && w.map.type[(e.y | 0) * N + (e.x | 0)] !== G.map.T.WATER) { if (this.fallen.length > 50) this.fallen.shift(); this.fallen.push({ type: e.type, x: e.x, z: e.y, a: e.a, inf: d.armor === 'inf', flat: e.flat, team, life: d.armor === 'inf' ? 6 : w.at(e.x, e.y) !== w.raw(e.x, e.y) ? 3.5 : 12, burn: 0.5 + Math.random() * 0.48, tip: (Math.random() - 0.5) * 0.24, toss: d.turret && Math.random() < 0.4 ? Math.random() < 0.5 ? 1 : -1 : 0, side: Math.random() < 0.7 ? 1 : -1, seed: Math.random() * 6, ta: (Math.random() - 0.5) * 2.4, t: 0, s: 0 }); }
          break;
        }
        case 'bdie': { const team = this.color(e.p), n = e.w * e.h, rk = e.w + 'x' + e.h; this.fallen.push({ rub: this.rub[rk] || (this.rub[rk] = G.models.rubble(e.w, e.h)), x: e.x, z: e.y, w: e.w, h: e.h, team, t: 0, s: 0, life: 40 }); fx.blast(e.x, y + 0.3, e.y, 1 + n * 0.13, team); for (let i = 0; i < n; i++) { const X = e.x + (Math.random() - 0.5) * e.w, Z = e.y + (Math.random() - 0.5) * e.h; setTimeout(() => { if (this.world === w) { fx.blast(X, w.raw(X, Z) + 0.15, Z, 0.7 + Math.random() * 0.5, team); } }, 60 + i * 80 + Math.random() * 90); } for (let i = 0; i < n * 2; i++) fx.smoke(e.x + (Math.random() - 0.5) * e.w, y + 0.2, e.y + (Math.random() - 0.5) * e.h, 1, 1.1, 3.2, 0.28, 0.5); fx.mark(e.x, y + 0.03, e.y, Math.max(e.w, e.h) * 1.7, 4, 1, 120); break; }
        case 'fell': { const c = Math.cos(e.a), n = Math.sin(e.a), green = this.leaf || (this.leaf = new THREE.Color()); green.setHex({ desert: 0x8c8a48, snow: 0x7d968c }[w.map.theme] || 0x3d5a2a); fx.smoke(e.x, y + 0.3, e.y, 2, 0.4, 0.8, 0.42, 0.3); fx.debris(e.x + c * 0.3, y + 0.6, e.y + n * 0.3, 9, 1.3, green); setTimeout(() => { if (this.world === w) for (let i = 0; i < 3; i++) fx.smoke(e.x + c * (0.4 + i * 0.35), y + 0.05, e.y + n * (0.4 + i * 0.35), 1, 0.42, 0.9, 0.45, 0.15); }, 500); break; }
        case 'laid': fx.smoke(e.x, y + 0.1, e.y, 3, 0.3, 0.7, 0.5, 0.3); break;
        case 'unlaid': if (e.why === 'blow') fx.blast(e.x, y, e.y, 0.95); break;
        case 'crumble': fx.smoke(e.x, y + 0.25, e.y, 6, 0.5, 1.2, 0.5, 0.4); fx.sparks(e.x, y + 0.3, e.y, 5, 1.6); fx.mark(e.x, y + 0.02, e.y, 1, 4, 0.6, 40); break;
        case 'charge': fx.blast(e.x, y + 0.3, e.y, 1.7); for (let i = 0; i < 4; i++) { const k = i * 1.57 + 0.6; fx.blast(e.x + Math.cos(k) * e.w * 0.45, y + 0.2, e.y + Math.sin(k) * e.h * 0.45, 0.9); } break;
        case 'sell': fx.smoke(e.x, y + 0.2, e.y, 14, 0.9, 1.3, 0.55, 0.4); break;
        case 'place': if (!e.instant) fx.wave(e.x, y + 0.1, e.y, 5, 0.5, [0.8, 0.75, 0.6]); break;
        case 'spied': fx.wave(e.x, y + 0.2, e.y, 6, 0.8, [1, 0.85, 0.4]); fx.sparks(e.x, y + 0.8, e.y, 20, 2.2, [1, 0.9, 0.5]); break;
        case 'spotted': fx.wave(e.x, y + 0.1, e.y, 1.8, 0.5, [1, 0.4, 0.25]); break;
        case 'capture': case 'fixed': case 'home': fx.wave(e.x, y + 0.2, e.y, 5, 0.7, [0.7, 1, 0.6]); fx.sparks(e.x, y + 0.8, e.y, 24, 2.6, [0.8, 1, 0.6]); break;
        case 'span': { // a bridge falls, or is whole again
          const b = this.sim.get(e.id), d = b.deck, [ux, uy] = this.sim.lane(d), at = () => { const a = (Math.random() - 0.5) * d.len, c = (Math.random() - 0.5) * d.w; return [e.x + ux * a - uy * c, e.y + uy * a + ux * c]; };
          if (e.up) { for (let i = 0; i < 5; i++) { const [x, z] = at(); fx.sparks(x, 0.3, z, 8, 2, [0.8, 1, 0.6]); } fx.wave(e.x, 0.2, e.y, d.len * 0.7, 0.8, [0.7, 1, 0.6]); break; }
          fx.shake = Math.max(fx.shake, 0.5); for (let i = 0, n = Math.round(d.len * 0.8); i < n; i++) { const [x, z] = at(); setTimeout(() => { if (this.world === w) { fx.blast(x, 0.1, z, 0.7 + Math.random() * 0.5); this.splash(x, z, 5); } }, i * 70); } for (let i = 0; i < 14; i++) { const [x, z] = at(); fx.smoke(x, 0.1, z, 1, 1, 3, 0.4, 0.5); } break;
        }
        case 'rank': fx.wave(e.x, y + 0.1, e.y, 2, 0.6, [1, 0.9, 0.4]); fx.sparks(e.x, y + 0.6, e.y, 14, 1.8, [1, 0.85, 0.35]); break;
        case 'drone': fx.smoke(e.x - 0.6, y + 0.3, e.y + 0.42, 8, 0.4, 1.2, 0.7, 0.3); break;
        case 'launch': fx.smoke(e.x, y + 0.3, e.y, 24, 1.1, 2.6, 0.65, 0.3); fx.shake = Math.max(fx.shake, 0.25); break;
        case 'burst': if (e.type === 'atom') { // no lightning: a white flash, a ring of dust and a tall column of smoke
          fx.flash(e.x, y + 1, e.y, e.r * 3.2, [1, 0.95, 0.8], 0.7); fx.flash(e.x, y + 2, e.y, e.r * 1.5, [1, 0.6, 0.25], 1.6); fx.wave(e.x, y + 0.15, e.y, e.r * 2.3, 1.1, [1, 0.75, 0.4]); fx.wave(e.x, y + 0.2, e.y, e.r * 1.6, 1.6, [0.8, 0.5, 0.3]);
          for (let i = 0; i < 22; i++) { const a = i * 0.2856 * 3 + Math.random() * 0.3, R = e.r * (0.25 + Math.random() * 0.75), X = e.x + Math.cos(a) * R, Z = e.y + Math.sin(a) * R; fx.fire(X, w.at(X, Z) + 0.2, Z, 1, 1.4, 1.5); fx.smoke(X, w.at(X, Z) + 0.3, Z, 1, 1.2, 3.5, 0.4, 0.5); }
          for (let i = 0; i < 9; i++) fx.smoke(e.x, y + 0.5 + i * 0.7, e.y, 3, i > 5 ? 2.6 : 1.3, 5, 0.28, 0.6); fx.mark(e.x, y + 0.03, e.y, e.r * 2, 4, 1, 300); fx.shake = Math.max(fx.shake, near ? 1.4 : 0.4); break;
        }
          fx.flash(e.x, y + 0.8, e.y, e.r * 3, [0.5, 0.75, 1], 0.4); fx.flash(e.x, y + 1, e.y, e.r * 1.6, [1, 0.8, 0.5], 0.9); fx.wave(e.x, y + 0.15, e.y, e.r * 2.2, 0.7, [0.3, 0.55, 0.9]); fx.wave(e.x, y + 0.2, e.y, e.r * 1.5, 1, [1, 0.6, 0.3]); for (let i = 0; i < 14; i++) { const a = i * 0.45 + Math.random() * 0.4, R = e.r * (0.5 + Math.random() * 0.5), X = e.x + Math.cos(a) * R, Z = e.y + Math.sin(a) * R; fx.bolt([e.x, y + 1.6, e.y], [X, w.at(X, Z) + 0.1, Z]); fx.fire(X, w.at(X, Z) + 0.2, Z, 1, 1.1, 1.1); } fx.smoke(e.x, y + 0.5, e.y, 16, 1.6, 3.4, 0.3, 0.55); fx.mark(e.x, y + 0.03, e.y, e.r * 1.9, 4, 1, 240); if (near) fx.shake = Math.max(fx.shake, 0.9); break;
        case 'nuke': {
          fx.flash(e.x, y + 1, e.y, 30, [1, 0.92, 0.75], 0.55); fx.flash(e.x, y + 2, e.y, 14, [1, 0.6, 0.25], 1.4); fx.wave(e.x, y + 0.2, e.y, 20, 0.9); fx.wave(e.x, y + 0.3, e.y, 13, 1.5, [1, 0.5, 0.2]);
          for (let i = 0; i < 60; i++) { const a = Math.random() * 6.3, r = Math.random() * 5; fx.fire(e.x + Math.cos(a) * r, y + 0.3, e.y + Math.sin(a) * r, 1, 1.5, 1.4); } for (let i = 0; i < 26; i++) { fx.add({ x: e.x + (Math.random() - 0.5), y: y + i * 0.2, z: e.y + (Math.random() - 0.5), vx: 0, vy: 1.9, vz: 0, k: 1, c: [0.32, 0.25, 0.2], s0: 1.5, s1: 3.4, life: 4 + Math.random() * 2, al: 0.85, vr: 0.4 }); }
          for (let i = 0; i < 30; i++) { const a = i / 30 * 6.3; fx.add({ x: e.x + Math.cos(a) * 1.2, y: y + 5.4, z: e.y + Math.sin(a) * 1.2, vx: Math.cos(a) * 1.8, vy: 1.4, vz: Math.sin(a) * 1.8, k: 1, c: [0.45, 0.32, 0.24], s0: 1.8, s1: 4.2, life: 5 + Math.random(), al: 0.85, vr: 0.5, drag: 0.7 }); fx.add({ x: e.x, y: y + 0.4, z: e.y, vx: Math.cos(a) * 9, vy: 0.2, vz: Math.sin(a) * 9, k: 1, c: [0.5, 0.42, 0.33], s0: 1, s1: 3, life: 2.4, al: 0.6, vr: 0.5, drag: 1.4 }); }
          fx.mark(e.x, y + 0.03, e.y, 13, 4, 1, 300); if (near) fx.shake = 1.6; break;
        }
      }
    }
    splash(x, z, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 0.4 + Math.random() * 0.9; this.fx.add({ x, y: -0.2, z, vx: Math.cos(a) * v, vy: 2 + Math.random() * 1.8, vz: Math.sin(a) * v, k: 1, c: [0.78, 0.86, 0.9], s0: 0.2, s1: 0.55, life: 0.8, al: 0.75, g: 6 }); } }
    order(x, y, k) { const c = k === 'attack' ? [1, 0.3, 0.2] : k === 'use' ? [1, 0.85, 0.3] : [0.6, 1, 0.45]; this.fx.add({ x, y: this.world.at(x, y) + 0.08, z: y, vx: 0, vy: 0, vz: 0, k: 7, c, s0: 1.3, s1: 0.25, life: 0.45, al: 1, add: 0.4, flat: 1, rot: 0 }); this.fx.wave(x, this.world.at(x, y) + 0.08, y, 1.4, 0.4, c); }

    // ---------- sidebar pictures, drawn from the real models ----------
    cameos(color, w, h, only) { // only: a list of types, or all of them
      const out = {}, S = new THREE.Scene(), old = { fog: G.shared.uFogOn.value }; G.shared.uFogOn.value = 0; G.grain();
      const sun = new THREE.DirectionalLight(0xfff0d2, 3.4); sun.position.set(-2, 5, 5); S.add(sun, new THREE.HemisphereLight(0xcfe2f0, 0x6b5f48, 2));
      const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 50), ratio = this.r.getPixelRatio(), size = new THREE.Vector2(); this.r.getSize(size); this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.r.setClearColor(0, 0);
      const team = this.cols[color], c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
      const keep = this.push, hidden = this.world; this.t = 0.4; this.near = this.far = false; G.shared.uPlain.value = 0; // icons always use the full models
      for (const k of only || Object.keys(this.models)) {
        const list = []; this.push = (g, M, tm) => { const G2 = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'color', 'aMask']) G2.setAttribute(a, g.attributes[a]); G2.setAttribute('iTeam', new THREE.InstancedBufferAttribute(new Float32Array([tm.r, tm.g, tm.b]), 3)); G2.setAttribute('iFx', new THREE.InstancedBufferAttribute(new Float32Array(2), 2)); const m = new THREE.InstancedMesh(G2, this.mat, 1); m.setMatrixAt(0, M); m.frustumCulled = false; S.add(m); list.push(m); };
        const u = U[k], a = u ? 0.35 : 0; this.model(k, new THREE.Matrix4().makeRotationY(u ? -0.15 : 0), { ta: a ? -0.5 : 0.4, team, walk: 0.8, move: 0, aim: 1, load: 1, seed: 1, missile: 1, craft: 1, recoil: 0 });
        const box = new THREE.Box3(); for (const m of list) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox.clone(), M = new THREE.Matrix4(); m.getMatrixAt(0, M); box.union(b.applyMatrix4(M)); }
        box.min.y = Math.max(box.min.y, 0); const ce = box.getCenter(new V3()), r = box.getSize(new V3()).length() / 2, d = r / Math.tan(12 * Math.PI / 180) * (u ? 0.92 : 0.86);
        cam.position.set(ce.x + d * 0.6, ce.y + d * 0.5, ce.z + d * 0.62); cam.lookAt(ce); this.r.clear(); this.r.render(S, cam); x.clearRect(0, 0, w, h); x.drawImage(this.r.domElement, 0, 0, w, h); out[k] = c.toDataURL('image/png'); for (const m of list) { S.remove(m); m.geometry.dispose(); }
      }
      this.push = keep; void hidden; G.shared.uFogOn.value = old.fog; this.r.setClearColor(0x000000, 1); this.r.setPixelRatio(ratio); this.r.setSize(size.x, size.y, false); return out;
    }
  }
  View.MIN = 5; View.MAX = 46; // how close and how far the camera goes
  G.View = View;
})(globalThis.G = globalThis.G || {});
