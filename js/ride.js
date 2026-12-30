// Driving a vehicle or walking a soldier yourself: the camera, the controls, and what is drawn over the picture.
// Someone on foot has `foot` in CREW: always seen from the eyes, with the weapon brought up to the eye to see further (cam.zoom), and maybe up a tower or in a house (cam.at).
// Only a marksman looks through a scope (cam.glass). In a vehicle the view turns along with the hull when the driver steers (crew.tow), and the body rocks on its springs (sprung).
// With a finger, thumbs do it: a stick, dragging to look, and round buttons (#ride-pad, `fingers`). They end up in the same numbers as the keys.
// The rules are in sim.js (board, helm, ram, walk, use, leave, glide). This file only turns keys and mouse into commands, once a tick, and shows the result.
(function (G) {
  const { U, B, W, CREW, TPS } = G.data, { N, T } = G.map, { hyp, wrap } = G.simUtil, V3 = THREE.Vector3, $ = id => document.getElementById(id);
  // Where the driver's eyes are in the inside view: forward from the middle of what turns, up, and to the right. Everything else sits just over the top of its model
  const EYE = { tank: [-0.06, 0.76], buggy: [-0.42, 0.84], miner: [0.02, 1.12], carrier: [-0.1, 0.98], jam: [-0.3, 1.02], howitzer: [-0.1, 0.92, 0.3] };
  const TONE = { buggy: 1.55, carrier: 1.2, flak: 1.2, jam: 1.3, skim: 2, heavy: 0.8, mcv: 0.75, harvester: 0.85, miner: 0.8 }; // how high the engine sounds
  const SHOT = { mg: 'machine gun', roof: 'machine gun', flak: 'flak gun', cannon: 'cannon', twin: 'twin guns', skim: 'cannon', jam: 'jamming beam', hail: 'rockets', howitzer: 'howitzer', lance: 'beam', rifle: 'rifle', rocket: 'rocket', flame: 'flamethrower', coil: 'coil gun', snipe: 'shoot' };
  const HOLD = { sapper: [0.12, -0.22, -0.3], engineer: [0.3, -0.25, -0.3], medic: [0.14, -0.15, -0.36], rocket: [0.13, -0.2, -0.24] }; // where a soldier's arms are in front of the eyes, if not as a rifleman's: right, up, back
  const FAR = 44, NEAR = 12, /* how far off trees have real leaves */ RIGHT = Math.PI / 2, FONT = '"Barlow Semi Condensed",sans-serif';

  // ---------- the camera ----------
  Object.assign(G.View.prototype, {
    // c: { yaw, pitch, fp, dist, kick, x, y, z }. yaw is an angle on the map, like a unit's own
    mount(c) { this.ride = c; this.lift = 0; G.shared.uRide.value = 1; const k = this.cam; k.near = 0.04; k.far = 150; k.fov = 52; k.updateProjectionMatrix(); this.world.px = 1e9; this.world.outdoors(true); },
    dismount() { const c = this.ride; if (!c) return; this.ride = null; G.shared.uRide.value = 0; const k = this.cam; k.near = 1; k.far = 220; k.fov = 30; k.updateProjectionMatrix(); if (this.world) { this.world.px = 1e9; this.world.outdoors(false); for (const p of this.world.props) if (p.near) G.leaves.show(p.near, 0); } this.look(c.x, c.z); },
    saddle(al, dt) {
      const c = this.ride, w = this.world, u = this.sim.get(c.id), k = this.cam;
      if (u) { c.x = u.px + (u.x - u.px) * al; c.z = u.py + (u.y - u.py) * al; const b = u.in && this.sim.get(u.in), f = b && b.type === 'house' ? this.world.raw(b.x, b.y) : this.floor(u, c.x, c.z) + ((this.anim.get(u.id) || {}).lie || [0])[0]; c.y = c.y === undefined ? f : c.y + (f - c.y) * Math.min(1, dt * 14); c.ta = u.pt + wrap(u.ta - u.pt) * al; if (!c.foot && u.crew) { const w = u.crew.tow - u.crew.tw * (1 - al); if (c.tow !== undefined) c.yaw = wrap(c.yaw + w - c.tow); c.tow = w; } }
      if (u) { c.at = u.in; this.sprung(c, u, al, dt); const tall = Math.max(Math.tan(26 * Math.PI / 180), Math.min(0.75, 0.364 * innerHeight / innerWidth)); /* an upright phone sees further up and down, or it would be like looking through a slit */ const fov = c.foot ? 2 * Math.atan(tall / (c.z1 = (c.z1 || 1) * Math.pow(c.zoom / (c.z1 || 1), Math.min(1, dt * 14)))) * 180 / Math.PI : Math.atan(tall) * 360 / Math.PI + 5 * c.go * c.go; if (Math.abs(k.fov - fov) > 0.01) { k.fov = fov; k.updateProjectionMatrix(); } }
      if (c.foot) { this.stand(c, u, dt); return; }
      c.kick = (c.kick || 0) * Math.exp(-dt * 9); const j = () => (Math.random() - 0.5) * Math.min(0.12, this.fx.shake * 0.5), lean = Math.cos(c.yaw - c.hull), p = c.pitch + c.kick * 0.012 + (c.fp ? c.nose * lean * 0.7 : 0), cp = Math.cos(p), dx = Math.cos(c.yaw) * cp, dy = Math.sin(p), dz = Math.sin(c.yaw) * cp, o = k.position;
      const top = this.models[c.type].top; if (c.fp) { const E = EYE[c.type] || [-0.06, top - 0.09], b = E[0] - c.kick * 0.05, r = E[2] || 0, m = Math.cos(c.ta), n = Math.sin(c.ta); o.set(c.x + m * b - n * r, c.y + E[1] + Math.sin(c.hum = (c.hum || 0) + dt * 23) * 0.005 * c.go, c.z + n * b + m * r); }
      else { // pulled in when a wall or a hillside is in the way
        const h = c.y + top + (c.lob ? 0.75 : 0.17); const far = c.dist + 0.45 * c.go; let free = far; for (let t = 0.7; t < far; t += 0.15) if (this.solid(c.x - dx * t, h - dy * t, c.z - dz * t)) { free = Math.max(0.6, t - 0.25); break; }
        c.free = Math.min(free, (c.free || far) + dt * 5); const d = c.free + c.kick * 0.1, X = c.x - dx * d, Z = c.z - dz * d; o.set(X, Math.max(h - dy * d, Math.max(-0.3, w.at(X, Z)) + 0.22), Z);
      }
      o.x += j(); o.y += j(); o.z += j(); k.lookAt(o.x + dx, o.y + dy, o.z + dz); if (c.fp) k.rotateZ(-c.tip * lean * 0.8); k.updateMatrixWorld(); this.around(c, o, 7);
    },
    // How the body moves on its springs: nose (up as it pulls away, down as it brakes) and tip (leaning out of a bend; a hover tank leans into it). Only a picture: the rules know nothing of it
    sprung(c, u, al, dt) {
      c.hull = u.pa + wrap(u.a - u.pa) * al; const K = CREW[u.type], q = u.crew; if (c.foot || !q) { c.go = c.nose = c.tip = 0; return; } c.go = Math.min(1, Math.abs(q.v) / (U[u.type].speed * K.speed));
      const soft = K.wheel ? 1 : U[u.type].hover ? -1 : 0.5, lim = (v, m) => Math.max(-m, Math.min(m, v)), want = [lim((c.acc || 0) * 0.011 * Math.abs(soft), 0.08), lim(-q.w * q.v * 0.011 * soft, 0.08)], S = c.sp || (c.sp = [0, 0]); c.nose = c.nose || 0; c.tip = c.tip || 0;
      for (let t = Math.min(dt, 0.1); t > 0; t -= 0.016) { const h = Math.min(t, 0.016); S[0] += ((want[0] - c.nose) * 90 - S[0] * 10) * h; S[1] += ((want[1] - c.tip) * 90 - S[1] * 10) * h; c.nose += S[0] * h; c.tip += S[1] * h; }
      const x = c.x - Math.cos(c.hull) * 0.35, z = c.z - Math.sin(c.hull) * 0.35; if (Math.abs(q.l) > 0.55 && dt > 0 && K.wheel) { c.skid = (c.skid || 0) + dt; if (c.skid > 0.05) { c.skid = 0; this.fx.smoke(x, c.y + 0.1, z, 1, 0.3, 0.7, 0.6, 0.1); this.fx.mark(x, this.world.raw(x, z) + 0.02, z, (u.r + 0.12) * 1.3, 5, 0.5, 14, c.hull + Math.PI / 2); G.audio.play('skid', Math.min(0.5, Math.abs(q.l) * 0.25)); } }
    },
    rock(M) { const c = this.ride; if (c.nose || c.tip) M.multiply(this.M2.makeRotationZ(c.nose)).multiply(this.M2.makeRotationX(c.tip)); },
    // On foot: the camera is the soldier's eye. It sways a little, more on the move, which only matters through the scope
    stand(c, u, dt) {
      const k = this.cam, o = k.position, T = this.t, go = u ? Math.min(1, u.sp / 0.05) : 0, scoped = c.zoom > 1.4, sw = u ? (scoped ? 0.0016 + go * 0.012 : go * 0.006) : 0; c.kick = (c.kick || 0) * Math.exp(-dt * 6); c.step = (c.step || 0) + dt * go * 9;
      const e = c.at ? this.sim.get(c.at) : null, want = u ? (e ? e.type === 'house' ? G.models.ROOM.floor + 0.68 : this.perch(u) + (e.w > 1 ? 0.55 : 0.68) : scoped && !go ? 0.56 : 0.72) : 0.15; c.eye = c.eye === undefined ? want : c.eye + (want - c.eye) * Math.min(1, dt * (u ? 7 : 3));
      const yaw = c.yaw + Math.sin(T * 0.9) * sw + Math.sin(T * 2.1) * sw * 0.4, p = c.pitch + Math.sin(T * 1.3 + 1) * sw + c.kick * 0.03 / Math.sqrt(c.zoom), cp = Math.cos(p), dx = Math.cos(yaw) * cp, dy = Math.sin(p), dz = Math.sin(yaw) * cp;
      o.set(c.x, c.y + c.eye + Math.abs(Math.sin(c.step)) * 0.018 * go, c.z); k.lookAt(o.x + dx, o.y + dy, o.z + dz); k.updateMatrixWorld(); this.around(c, o, scoped ? 11 : 6);
    },
    arms(c) { // what is in your hands
      const up = c.zoom > 1.4; if (!c.foot || (up && (c.glass || !U[c.type].w)) || !this.sim.get(c.id)) return; const own = this.own || (this.own = {}), L = (own[c.type] || (own[c.type] = G.models.own(c.type))).parts, M = this.M4 || (this.M4 = new THREE.Matrix4()), g = L.find(p => p.arms).g, k = c.kick || 0;
      c.up = (c.up || 0) + ((up ? 1 : 0) - (c.up || 0)) * 0.3; const h = HOLD[c.type] || [0.105, -0.175, -0.24], q = c.up; M.makeRotationY(Math.PI / 2 + 0.03 * (1 - q)).setPosition(h[0] * (1 - q * 0.8), h[1] + q * 0.02 - k * 0.01 + Math.sin((c.step || 0) * 2) * 0.003, (h[2] + k * 0.05) * Math.max(1, (c.z1 || 1) * 0.8)); M.premultiply(this.cam.matrixWorld); this.push(g, M, this.color(this.sim.get(c.id).p), 0, 0);
    },
    // What is drawn round someone at ground level. ahead: how far in front of them the shadows are centred
    around(c, o, ahead) {
      const w = this.world; this.x = c.x; this.z = c.z;
      const fx = Math.cos(c.yaw), fz = Math.sin(c.yaw), lv = this.lv || 0; this.focus = { x: c.x, z: c.z, r: 26 }; G.shared.uNear.value = 1; G.shared.uGrit.value = lv > 0 ? 0 : 1; G.shared.uSoft.value = lv > 0 ? 0 : 1.1 / this.quality; this.near = this.far = false;
      w.aimSun(c.x + fx * ahead, c.z + fz * ahead, ahead > 7 ? 17 : 13); w.finer(false); w.cone(o.x, o.z, c.yaw, FAR, [NEAR, 7][lv] || 0); w.grass(c.x + fx * 5, c.z + fz * 5, [-10, 10, -10, 10], lv < 2);
      this.crowd = this.busy > 60; this.busy = 0;
    },
    solid(x, y, z) { if (x < 0 || z < 0 || x >= N || z >= N) return y < this.world.beyond(x, z) + 0.1; if (y < this.world.raw(x, z) + 0.1) return true; const b = this.sim.get(this.sim.occ[(z | 0) * N + (x | 0)]); return !!b && y < this.kind(b).top * 0.9; },
    // Is something worth drawing from the saddle, and how finely?
    front(x, z, k) { const c = this.ride, dx = x - c.x, dz = z - c.z, d = hyp(dx, dz); return d < FAR + k && (d < 9 + k || dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw) > d * 0.35); },
    crowds(u, x, z) { const c = this.ride, o = this.cam.position; if (c.foot) return u.id === c.id; return u.id !== c.id && !c.fp && hyp(x - o.x, z - o.z) < c.free * 0.8 && hyp(x - c.x, z - c.z) < c.free + 0.6; }, // a friend standing between the camera and the tank is left out of the picture
    fine(x, z) { const d = hyp(x - this.ride.x, z - this.ride.z) / (this.ride.foot ? this.ride.zoom : 1), s = this.crowd || this.lv > 0 ? 0.6 : 1; this.near = d < 9 * s; this.far = d > 20 * s; },
    // From inside a house: how far along the line of sight one of its own walls is, or 0 if it goes out through a window
    indoor(o, v) {
      const b = this.ride.at && this.sim.get(this.ride.at); if (!b || b.type !== 'house') return 0; const R = G.models.ROOM, X = b.w / 2 - R.out, Z = b.h / 2 - R.out, tx = v.x ? (b.x + Math.sign(v.x) * X - o.x) / v.x : 1e9, tz = v.z ? (b.y + Math.sign(v.z) * Z - o.z) / v.z : 1e9, t = Math.min(tx, tz);
      const out = d => { const q = t + d / Math.max(1e-6, Math.abs(tx < tz ? v.x : v.z)), y = o.y + v.y * q - this.world.raw(b.x, b.y), a = tx < tz ? o.z + v.z * q - b.cy : o.x + v.x * q - b.cx; return y > R.sill + 0.01 && y < R.head - 0.02 && Math.abs(a - Math.floor(a) - 0.5) < R.win / 2 - 0.02; };
      return out(-0.06) && out(0) && out(0.1) ? 0 : Math.max(0.05, t); // walls are thick, so an opening is narrower at a slant
    },
    // Where the middle of the screen points: the nearest unit, building or ground under it
    sight(me) {
      const o = this.cam.position, v = new V3(0, 0, -1).transformDirection(this.cam.matrixWorld), h = hyp(v.x, v.z) || 1e-6; let end = FAR, e = null;
      for (const u of this.sim.units) {
        if (u.id === me || u.dead || !this.seen(u) || this.hid(u)) continue; const dx = u.x - o.x, dz = u.y - o.z, t = (dx * v.x + dz * v.z) / (h * h); if (t < 0.5 || t > end) continue; if (Math.abs(dx * v.z - dz * v.x) / h > (this.ride.foot ? u.r + 0.06 : u.r * 1.05 + (this.sim.up(u) ? 0.3 : 0.08))) continue;
        const f = this.floor(u, u.x, u.y) + this.alt(u), y = o.y + v.y * t; if (y > f - 0.12 && y < f + this.models[u.type].top + 0.12) { end = t; e = u; }
      }
      let t = 0.3; for (; t < end; t += 0.12) { const x = o.x + v.x * t, y = o.y + v.y * t, z = o.z + v.z * t; if (x < 0 || z < 0 || x >= N || z >= N) break; if (hyp(x - this.ride.x, z - this.ride.z) < 0.9) continue; if (y < Math.max(-0.34, this.world.at(x, z))) { e = null; break; } const b = this.sim.get(this.sim.occ[(z | 0) * N + (x | 0)]); if (b && b.id !== this.ride.at && this.seen(b) && y < this.kind(b).top) { e = b; break; } }
      const wall = this.indoor(o, v); if (wall) return { x: o.x + v.x * wall, y: o.y + v.y * wall, z: o.z + v.z * wall, e: null, wall: 1 };
      t = Math.min(t, end); return { x: o.x + v.x * t, y: o.y + v.y * t, z: o.z + v.z * t, e };
    },
  });

  // ---------- sky, haze and what to draw from ground level ----------
  Object.assign(G.World.prototype, {
    outdoors(on) {
      if (on && !this.sky) {
        // The sky is painted once into a picture that wraps round (finest near the horizon), since it fills half the screen. Only the sun itself is worked out as it is drawn.
        const S = G.shared, rt = new THREE.WebGLRenderTarget(4096, 512, { depthBuffer: false }), paint = new THREE.ShaderMaterial({ depthTest: false, uniforms: Object.assign({}, S), vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
          fragmentShader: `varying vec2 vU; uniform vec3 uHaze,uTop,uSun; uniform sampler2D uDet;
            void main(){ float y=vU.y*vU.y, r=sqrt(max(0.0,1.0-y*y)), w=vU.x*6.283185; vec3 d=vec3(-cos(w)*r,y,sin(w)*r); vec3 c=mix(uHaze,uTop,smoothstep(0.0,0.55,y));
            vec2 q=d.xz/(y+0.13)*0.045+0.0, tl=normalize(uSun.xz+0.001)*0.012; // clouds: thick where the noise is, bright on the side of the sun, grey underneath
            #define PUFF(p) (textureLod(uDet,p,ll).a*0.62+textureLod(uDet,(p)*2.7+0.3,ll+1.0).a*0.3+textureLod(uDet,(p)*6.1+0.6,ll+1.5).a*0.08)
            float ll=0.12/(y+0.05), n=PUFF(q), up=PUFF(q+tl), k=smoothstep(0.47,0.68,n), s=max(dot(d,uSun),0.0); vec3 lit=mix(vec3(0.5,0.54,0.6),vec3(1.0,0.96,0.9),clamp(0.62+(n-up)*5.0-0.25*smoothstep(0.6,0.8,n),0.0,1.0)); c=mix(c,lit*(0.86+0.25*pow(s,6.0)),k*0.85*smoothstep(0.02,0.2,y));
            c+=vec3(1.0,0.8,0.5)*pow(s,14.0)*0.22;
            // the land past the edge of the map: two ranges of hills and a line of woods, each paler than the one before it
            float a=atan(d.z,d.x)/6.28318; vec2 h1=vec2(a*2.0,0.37), h2=vec2(a*3.0,0.81);
            float far=0.03+0.085*textureLod(uDet,h1,2.0).a+0.016*textureLod(uDet,vec2(a*9.0,0.7),1.0).r+0.006*textureLod(uDet,vec2(a*31.0,0.2),0.0).r, near=0.012+0.055*textureLod(uDet,h2,2.0).a+0.008*textureLod(uDet,vec2(a*17.0,0.5),1.0).r, wood=0.004+0.022*textureLod(uDet,vec2(a*5.0,0.13),1.0).a+0.010*textureLod(uDet,vec2(a*60.0,0.9),0.0).r;
            c=mix(c,mix(uHaze,uTop,0.35)*(0.86+0.2*textureLod(uDet,vec2(a*14.0,d.y*5.0),0.0).b),smoothstep(0.0015,-0.0015,d.y-far)*0.85); c=mix(c,uHaze*vec3(0.62,0.68,0.72)*(0.85+0.3*textureLod(uDet,vec2(a*20.0,d.y*7.0),0.0).r),smoothstep(0.0015,-0.0015,d.y-near)*0.9); c=mix(c,uHaze*vec3(0.44,0.50,0.48),smoothstep(0.0015,-0.0015,d.y-wood)*0.85);
            c=mix(c,uHaze,smoothstep(0.05,-0.012,d.y)*0.75); if(d.y<0.0) c=uHaze;
            c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)*0.006; gl_FragColor=vec4(sqrt(clamp(c*0.6,0.0,1.0)),1.0); }` });
        rt.texture.wrapS = THREE.RepeatWrapping; const room = new THREE.Scene(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint); sheet.frustumCulled = false; room.add(sheet); S.uHaze.value.set(this.th.haze); S.uTop.value.set(this.th.zenith); this.gl.setRenderTarget(rt); this.gl.render(room, new THREE.Camera()); this.gl.setRenderTarget(null); this.trash.push(rt, paint, sheet.geometry);
        const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSky: { value: rt.texture }, uSun: S.uSun, uHaze: S.uHaze },
          vertexShader: 'varying vec3 vD; varying float vU; void main(){ vD=position; vU=uv.x; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); gl_Position=vec4(p.xy,p.w*0.99999,p.w); }',
          fragmentShader: `varying vec3 vD; varying float vU; uniform vec3 uSun, uHaze; uniform sampler2D uSky;
            void main(){ vec3 d=normalize(vD), c=uHaze; if(d.y>0.0){ c=texture2D(uSky,vec2(vU,sqrt(d.y))).rgb; c*=c/0.6; c+=vec3(1.0,0.8,0.5)*pow(max(dot(d,uSun),0.0),700.0)*2.0; }
            gl_FragColor=vec4(c,1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            }` });
        this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); this.sky.frustumCulled = false; this.sky.renderOrder = 2.5; this.root.add(this.sky);
      }
      if (this.sky) this.sky.visible = on; G.shared.uHaze.value.set(this.th.haze); G.shared.uTop.value.set(this.th.zenith);
    },
    // Scenery in front of the camera, a little wider than the screen so that turning needs no update every frame
    cone(x, z, yaw, R, near) {
      if (this.px < 1e8 && near === this.pn && hyp(x - this.px, z - this.pz) < 2.5 && Math.abs(wrap(yaw - this.pa)) < 0.35) return; this.px = x; this.pz = z; this.pa = yaw; this.pr = 0; this.pn = near;
      const c = Math.cos(yaw), s = Math.sin(yaw), W_ = Math.cos(Math.min(1.5, Math.atan(Math.tan(0.4538) * (innerWidth / innerHeight)) + 0.42));
      for (const p of this.props) {
        if (p.extra && this.plain) { p.m.visible = false; continue; } const a = p.m.instanceMatrix, A = a.array, L = p.list, r = p.extra ? 15 : R; let n = 0, B = null; const by = []; if (p.real && near) { if (!p.near) p.near = G.leaves.stand(this, p.real(), { sway: this.th.sway || 0.01, snow: this.map.theme === 'snow' }); B = p.near.instanceMatrix.array; }
        for (let i = 0; i < L.length; i++) { if (L[i][6] && !(L[i][6] >> this.turn & 1) || p.low && L[i][5] && this.sim.occ[L[i][5]]) continue; const dx = L[i][0] - x, dz = L[i][2] - z; if (dx > r || dx < -r || dz > r || dz < -r) continue; const d = Math.sqrt(dx * dx + dz * dz); if (d > r || (d > 7 && dx * c + dz * s < d * W_)) continue; if (B && d < near) { by.push([d, i]); continue; } const f = i * 16, t = n++ * 16; for (let k = 0; k < 16; k++) A[t + k] = p.M[f + k]; }
        if (p.near) { by.sort((q, o) => q[0] - o[0]); by.length = Math.min(by.length, G.leaves.CAP); by.forEach((q, i) => { for (let k = 0; k < 16; k++) B[i * 16 + k] = p.M[q[1] * 16 + k]; }); G.leaves.show(p.near, p.stood = by.length); } // the closest first, so that they hide the rest
        p.m.count = n; p.m.visible = n > 0; a.clearUpdateRanges(); a.addUpdateRange(0, n * 16); a.needsUpdate = true;
      }
    },
  });

  // ---------- controls ----------
  let P = null; // what ui.js gives us: view, cmd, sim, me, note, canvas, pause, gone, live
  const keys = {}, R = { on: false }, KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  const foot = () => !!cam && !!cam.foot;
  let cam = null, guns = 0, tap = 0, // tap: a key pressed since the last tick, even if it is up again already
    last = '', hits = [], hurts = [], hp = 0, dead = 0, aim = null, held = false, since = 0, wasReady = true, keepDist = 27, edge = 0;
  const unit = () => { const u = cam && P.sim().get(cam.id); return u && !u.dead ? u : null; };
  // ---------- thumbs ----------
  const fingers = new Map(), REACH = 50; let stick = null, box = null, shown = ''; // fingers: what each one is doing, { x, y, g: the gun bit it holds, look, stick }
  const thumbs = () => P.touch(), held_ = () => { let g = 0; for (const f of fingers.values()) g |= f.g; return g; };
  const lift = () => { fingers.clear(); stick = null; if (P) knob(); };
  function knob() { const s = $('ride-stick'); s.style.transform = stick ? `translate(${stick.ox}px,${stick.oy}px)` : ''; s.firstChild.style.transform = stick ? `translate(${stick.x * REACH}px,${stick.y * REACH}px)` : ''; for (const b of document.querySelectorAll('#ride-pad [data-g]')) b.classList.toggle('on', !!(held_() & +b.dataset.g)); }
  // Forward and steer from the stick. In a vehicle a thumb that is a little off straight must not steer, or it would never hold its course
  function push() {
    if (!stick) return [0, 0]; const d = hyp(stick.x, stick.y); if (d < 0.18) return [0, 0]; const cut = (v, z) => Math.abs(v) < z ? 0 : Math.round(Math.sign(v) * Math.min(1, (Math.abs(v) - z) / (0.85 - z)) * 10) / 10; return cam.foot ? [cut(-stick.y, 0.1), cut(stick.x, 0.1)] : [cut(-stick.y, 0.2), cut(stick.x, 0.35)];
  }
  function pads() {
    const pad = $('ride-pad'), say = (id, t) => { $(id).hidden = !t; if (t) $(id).textContent = t; }, home = () => { const r = $('ride-stick').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    pad.addEventListener('touchstart', e => { if (!e.target.closest('button:not([data-g])')) e.preventDefault(); }, { passive: false }); // or the browser would send a mouse click after it
    pad.addEventListener('pointerdown', e => {
      if (!R.on || !P.live()) return; const b = e.target.closest('button'); if (b && !b.dataset.g) return; G.audio.init(); try { pad.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ }
      const f = { x: e.clientX, y: e.clientY, g: b ? +b.dataset.g : 0, look: true }; if (b) tap |= f.g; else if (!stick && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.4) { const [x, y] = home(); stick = { x: 0, y: 0, ox: f.x - x, oy: f.y - y }; f.look = false; f.stick = stick; } fingers.set(e.pointerId, f); knob();
    });
    pad.addEventListener('pointermove', e => {
      const f = fingers.get(e.pointerId); if (!f || !R.on || !P.live()) return; if (f.stick) { const x = (e.clientX - f.x) / REACH, y = (e.clientY - f.y) / REACH, d = Math.max(1, hyp(x, y)); f.stick.x = x / d; f.stick.y = y / d; knob(); return; }
      const slow = aim && aim.e && P.sim().foe(P.me(), aim.e.p) ? 0.55 : 1; turn((e.clientX - f.x) * 2.4 * slow, (e.clientY - f.y) * 2 * slow); f.x = e.clientX; f.y = e.clientY; // a thumb is less exact than a mouse, so the view moves less over an enemy
    });
    for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, e => { const f = fingers.get(e.pointerId); fingers.delete(e.pointerId); if (f && f.stick === stick) stick = null; knob(); });
    addEventListener('resize', () => { box = null; }); $('ride-out').onclick = () => R.leave(); $('ride-eye').onclick = () => { if (cam) swap(); }; $('ride-in').onclick = () => { if (cam) zoom(cam.zoom * 1.4); }; $('ride-less').onclick = () => { if (cam) zoom(cam.zoom / 1.4); }; $('ride-men').onclick = () => empty();
    R.pads = u => { // which buttons there are, now and then
      const K = CREW[u.type], d = cam.door, near = cam.zoom > 1, L = [u.w && 'Fire', K.coax && 'Machine gun', cam.foot ? near ? 'Lower' : cam.glass ? 'Scope' : u.w ? 'Aim' : 'Closer' : cam.fp ? 'Outside' : 'Inside', cam.glass && near && '+', cam.glass && near && '\u2212', u.men.length && 'Everyone out', !cam.foot ? '' : u.in ? P.sim().get(u.in).type === 'house' ? 'Go out' : 'Climb down' : d ? (d.key === 'E' ? '' : 'Hold to ') + `${d.t} the ${d.n}` + (d.f ? ` (${Math.floor(d.f * 100)}%)` : '') : ''], s = L.join('|'); if (s === shown) return; shown = s;
      ['ride-fire', 'ride-mg', 'ride-eye', 'ride-in', 'ride-less', 'ride-men', 'ride-use'].forEach((id, i) => say(id, L[i] && L[i][0].toUpperCase() + L[i].slice(1)));
    };
  }
  const empty = () => { if (unit() && unit().men.length) { P.cmd({ t: 'unload', ids: [cam.id] }); G.audio.play('order', 0.6); } };
  R.can = u => !!u && !!u.unit && !u.dead && u.p === P.me() && !!CREW[u.type] && !(u.in && !P.sim().defOf(P.sim().get(u.in)).ports);
  R.init = o => {
    P = o; const cv = P.canvas; pads();
    document.addEventListener('pointerlockchange', () => { const was = held; held = document.pointerLockElement === cv; if (was && !held && R.on && P.live()) { if (document.hasFocus() && !document.hidden) R.leave(); else P.pause(); } });
    addEventListener('mousemove', e => { if (!R.on || !P.live() || thumbs()) return; if (held || document.pointerLockElement === null) turn(e.movementX, e.movementY); if (!held) { const f = e.clientX / innerWidth; edge = f < 0.06 ? -1 : f > 0.94 ? 1 : 0; } else edge = 0; });
    addEventListener('mousedown', e => { if (!R.on || !P.live() || thumbs() || e.target.closest('button,dialog')) return; G.audio.init(); if (!held) R.lock(); if (foot() && e.button) swap(); else guns |= e.button === 0 ? 1 : e.button === 2 ? 2 : 0; if (e.button === 1 && !foot()) { swap(); } e.preventDefault(); });
    addEventListener('mouseup', e => { guns &= ~(e.button === 0 ? 1 : e.button === 2 ? 2 : 0); });
    addEventListener('blur', () => { guns = 0; lift(); for (const k in keys) keys[k] = 0; });
    addEventListener('keyup', e => { if (KEY[e.code]) keys[KEY[e.code]] = 0; if (e.code === 'Space') guns &= ~1; if (e.code === 'KeyE') guns &= ~16; });
    addEventListener('wheel', e => { if (!R.on || !P.live()) return; const n = P.notch(e), d = cam.dist * Math.exp(n); if (cam.foot) { zoom(cam.zoom * Math.exp(-n * 1.6)); return; } if (cam.fp) { if (n > 0.02) { cam.fp = false; cam.dist = 2.4; } } else if (d < 2.2) cam.fp = true; else cam.dist = Math.min(6.5, d); }, { passive: true });
  };
  function turn(x, y) { if (Math.abs(x) > 400 || Math.abs(y) > 400) return; const k = 0.0022 * (cam.foot ? 0.8 / Math.pow(cam.zoom, 0.9) : cam.fp ? 0.8 : 1); cam.yaw = wrap(cam.yaw + x * k); cam.pitch = Math.max(cam.foot ? -1.2 : -0.75, Math.min(cam.sky ? 1 : 0.4, cam.pitch - y * k)); } // some browsers report one huge jump when the mouse is caught
  const zoom = z => { const m = CREW[cam.type].zoom; cam.zoom = z < 1.35 ? 1 : Math.min(m, Math.max(Math.min(m, 1.8), z)); if (cam.zoom > 1) cam.last = cam.zoom; }; // under about twice, the scope comes down
  const swap = () => { if (cam.foot) { const z = cam.zoom > 1 ? 1 : cam.last || 4, l = cam.last; zoom(z); if (z === 1) cam.last = l; G.audio.play('click', 0.3); return; } cam.fp = !cam.fp; if (!cam.fp) cam.dist = 3.6; };
  const hints = u => { const room = u.in && P.sim().get(u.in).type === 'house'; $('ride-keys').innerHTML = (cam.foot ? [!(u.in && !room) && ['W A S D', 'walk'], ['Mouse', u.w ? 'aim' : 'look'], u.w && ['Left', SHOT[u.w] || 'shoot'], ['Right', cam.glass ? 'scope' : u.w ? 'aim closely' : 'look closer'], cam.glass && ['Wheel', 'zoom'], u.in ? ['E', room ? 'go out' : 'climb down'] : ['E', u.type === 'engineer' ? 'go inside, mend a bridge' : u.type === 'sapper' ? 'rig a building, go inside' : 'go inside'], u.type === 'medic' && ['Stand near', 'heals'], ['0', 'autopilot'], ['Esc', 'leave']].filter(Boolean) : [['W A S D', 'drive'], ['Mouse', u.w ? 'aim' : 'look'], u.w && ['Left', SHOT[u.w] || 'fire'], CREW[u.type].coax && ['Right', 'machine gun'], U[u.type].ore && ['Stop on ore', 'digs'], U[u.type].seats && ['U', 'everyone out'], ['V', 'inside or behind'], ['0', 'autopilot'], ['Esc', 'get out']].filter(Boolean)).map(q => (q[0] === 'W A S D' ? 'WASD'.split('') : [q[0]]).map(t => `<kbd>${t}</kbd>`).join('') + ' ' + q[1]).join(' '); };
  R.lock = () => { if (thumbs()) return; try { const q = P.canvas.requestPointerLock(); if (q && q.catch) q.catch(() => { /* not allowed here, or too soon after Esc: the plain mouse still steers, and the next click tries again */ }); } catch (e) { /* same */ } };
  R.enter = id => {
    const u = P.sim().get(id); if (!R.can(u)) return false; const v = P.view, fresh = !R.on; if (fresh) keepDist = v.tdist;
    P.cmd({ t: 'crew', id }); if (cam && !cam.foot !== !CREW[u.type].foot) cam = null; if (!fresh) v.ride = null;
    cam = Object.assign(cam || { fp: !!CREW[u.type].foot || u.type === 'buggy', dist: 3.6, last: 4 }, { id, type: u.type, lob: !!(u.w && W[u.w].arc), sky: !!(u.w && W[u.w].air), foot: !!CREW[u.type].foot, glass: u.type === 'marks', was: u.in, dark: 0, tow: undefined, acc: 0, v0: 0, hull: u.a, go: 0, nose: 0, tip: 0, sp: [0, 0], zoom: 1, up: 0, door: null, at: u.in, eye: undefined, yaw: u.a, pitch: -0.12, kick: 0, x: u.x, y: undefined, z: u.y, ta: u.ta, free: 0 }); R.on = true; R.id = id; dead = 0; since = 0; last = ''; hits = []; hurts = []; hp = u.hp; wasReady = true;
    document.body.classList.add('ride'); R.lock(); v.sel.clear(); if (fresh) v.mount(cam); else v.ride = cam; hints(u); P.changed(); $('ride').hidden = false; $('ride-dead').hidden = true; lift(); tap = 0; edge = 0; box = null; shown = ''; R.pads(u); G.audio.engine(!cam.foot); return true;
  };
  R.stop = () => { // back to the view from above, without touching the battle
    if (!R.on) return; R.on = false; guns = 0; lift(); for (const k in keys) keys[k] = 0; const v = P.view, id = cam.id; v.dismount(); v.dist = v.tdist = Math.max(12, keepDist); document.body.classList.remove('ride'); $('ride').hidden = true; G.audio.engine(false); if (document.pointerLockElement) document.exitPointerLock(); cam = null; R.id = 0; P.changed(id);
  };
  R.leave = () => { if (!R.on) return; if (!dead) P.cmd({ t: 'crew', id: 0 }); R.stop(); };
  R.key = e => { // true if the key was ours
    if (!R.on) return false; const k = KEY[e.code]; if (e.code !== 'F5' && !e.ctrlKey && !e.metaKey) e.preventDefault(); if (k) { keys[k] = 1; return true; } if (e.repeat) return true;
    if (e.code === 'Escape') { R.leave(); } else if (e.code === 'KeyV' || (cam.foot && e.code.startsWith('Shift'))) swap(); else if (e.code === 'Space') guns |= 1; else if (e.code === 'KeyE' && cam.foot) { guns |= 16; tap = 16; } else if (e.code === 'KeyU' && !cam.foot) empty(); else if (e.code === 'Digit0') P.auto(); else if (e.code === 'KeyP') { P.pause(); } return true;
  };
  // Once before every tick: how the controls stand, if anything has changed
  R.tick = () => {
    if (!R.on) return; const u = unit(); if (!u) return; if (++since < 3) return; if (!u.crew) { if (since > 6) R.stop(); return; }
    if (u.crew && !cam.foot) { cam.acc = (u.crew.v - cam.v0) * TPS; cam.v0 = u.crew.v; } if (cam.foot) { // what E would do here, and a moment of dark on the way in or out
      const q = u.in ? null : P.sim().near(u), b = q && q.b; cam.door = q ? { n: q.how === 'mend' && b.deck ? 'bridge' : P.sim().defOf(b).name.toLowerCase(), t: q.how === 'mend' ? b.deck ? 'mend' : 'repair' : q.how === 'rig' ? 'rig' : q.how === 'load' ? b.type === 'house' ? 'go into' : 'climb' : u.type === 'spy' ? 'slip into' : P.sim().ally(u.p, b.p) || b.ruin ? 'repair' : 'capture', key: q.how === 'load' ? 'E' : 'Hold E', f: q.how === 'mend' ? b.hp / b.max : q.how === 'rig' ? (u.crew.rig || 0) / (G.data.CHARGE.set * G.data.TPS) : 0, gone: q.how === 'enter' } : null;
      if ((cam.was || 0) !== u.in) { cam.was = u.in; cam.dark = 1; cam.eye = cam.y = undefined; G.audio.play('thud', 0.35); hints(u); }
    }
    if (aim) { const a = wrap(Math.atan2(aim.z - u.y, aim.x - u.x) + (cam.foot || cam.tow === undefined ? 0 : u.crew.tow - cam.tow)), // the view is still catching up with the hull's last turn
      r = hyp(aim.x - u.x, aim.z - u.y), [pf, ps] = push(), all = guns | held_() | tap; const c = { t: 'helm', f: (keys.f || 0) - (keys.b || 0) || pf, s: (keys.r || 0) - (keys.l || 0) || ps, a: Math.round(a * 500) / 500, r: Math.round(Math.min(r + 0.3, 30) * 5) / 5, g: (aim.wall ? all & ~1 : all) | (cam.foot && cam.zoom > 1 ? 4 : 0) | (cam.sky && aim.e && aim.e.unit && P.sim().up(aim.e) ? 8 : 0) }; const s = JSON.stringify(c); tap = 0; if (s !== last) { last = s; P.cmd(c); } }
    R.pads(u);
    if (u.hp < hp - 0.5) { const f = cam.knock ? null : P.sim().get(u.foe); hurts.push({ a: f ? Math.atan2(f.y - u.y, f.x - u.x) : null, t: 0, n: hp - u.hp }); P.view.fx.shake = Math.max(P.view.fx.shake, Math.min(0.5, (hp - u.hp) * 0.006)); if (hurts.length > 6) hurts.shift(); } hp = u.hp; cam.knock = false;
    if (cam.foot && CREW[u.type].cd > 1.6 && u.cd === Math.round(TPS * 1.1)) G.audio.play('load', 0.35); const ready = u.cd <= 0; if (ready && !wasReady && !cam.foot && CREW[u.type].cd > 1) G.audio.play('load', 0.5); wasReady = ready;
  };
  R.event = e => { // after a tick
    if (!R.on) return;
    if (e.t === 'strike' && e.p === P.me()) { const s = hits[hits.length - 1]; if (s && s.id === e.id && s.t < 0.35 && !e.dead && e.n < 20) { s.n += e.n; s.t = 0; } else hits.push({ id: e.id, n: e.n, dead: e.dead, where: e.where, name: (U[e.type] || B[e.type]).name, inf: !!U[e.type] && U[e.type].armor === 'inf', t: 0 }); if (hits.length > 5) hits.shift(); if (e.n >= 20 || e.dead) G.audio.play(e.dead ? 'ready' : 'click', 0.35); }
    if (e.t === 'fell' && e.id === cam.id) { P.view.fx.shake = Math.max(P.view.fx.shake, 0.2); cam.sp[0] -= 0.35; }
    if ((e.t === 'bump' || e.t === 'ram') && e.id === cam.id) { // into a wall, or into someone
      if (e.t === 'bump') cam.knock = true; const f = Math.min(1, e.n / 3), v = P.view; G.audio.play('crash', 0.25 + f * 0.6); v.fx.shake = Math.max(v.fx.shake, 0.12 + f * 0.3); cam.sp[0] -= f * 0.9; if (e.t === 'ram') { const y = v.world.at(e.x, e.y) + 0.35; v.fx.sparks(e.x, y, e.y, 4 + f * 12 | 0, 2 + f * 2); v.fx.smoke(e.x, y - 0.2, e.y, 2, 0.35, 0.8, 0.5, 0.2); }
    }
    if (e.t === 'strike' && e.p === P.me() && e.where === 'over') { G.audio.play('thud', 0.6); cam.sp[0] += 0.5; }
    if (e.t === 'fire' && e.id === cam.id && e.k !== 'mg') cam.kick = CREW[cam.type].cd > 1 ? 1 : 0.15;
  };
  R.frame = dt => { // once a frame, before drawing
    if (!R.on) return; if (edge && !held) turn(edge * 700 * dt, 0); const u = unit(); G.audio.engine(!!u && P.live() && !cam.foot, u && u.crew ? Math.min(1, Math.abs(u.crew.v) / (U[u.type].speed * CREW[u.type].speed)) * 0.7 : 0, u && u.crew ? Math.abs(u.crew.f) : 0, u && TONE[u.type] || 1);
    if (!u) { const was = dead; dead += dt; if (!was) { cam.in = cam.door && cam.door.gone && (guns | held_()) & 16; if (cam.foot) cam.zoom = 1; else G.audio.play('boom', 1); guns = 0; lift(); } $('ride-dead').hidden = false; $('ride-dead').textContent = cam.in ? `Your ${U[cam.type].name.toLowerCase()} is inside the ${cam.door.n}` : cam.foot ? `Your ${U[cam.type].name.toLowerCase()} was killed` : `Your ${U[cam.type].name.toLowerCase()} was destroyed`; if (dead > 2.5) R.stop(); }
  };
  R.look = () => { if (!R.on) return; aim = P.view.sight(cam.id); }; // after the camera has moved

  // ---------- drawn over the picture ----------
  function glass(x, w, h, k) { // looking through the scope
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.46, g = x.createRadialGradient(cx, cy, r * 0.8, cx, cy, r); g.addColorStop(0, '#0000'); g.addColorStop(1, '#000000c0'); x.fillStyle = '#050706'; x.beginPath(); x.rect(0, 0, w, h); x.moveTo(cx + r, cy); x.arc(cx, cy, r, 0, 7); x.fill('evenodd'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    x.strokeStyle = '#0a0d0ce0'; x.lineCap = 'butt'; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.lineWidth = 1.4 * k; x.beginPath(); x.moveTo(cx + a * 5 * k, cy + b * 5 * k); x.lineTo(cx + a * r * 0.5, cy + b * r * 0.5); x.stroke(); x.lineWidth = 5 * k; x.beginPath(); x.moveTo(cx + a * r * 0.5, cy + b * r * 0.5); x.lineTo(cx + a * r, cy + b * r); x.stroke(); for (let i = 1; i < 5; i++) { x.lineWidth = 1.4 * k; const q = r * 0.1 * i, s = 5 * k; x.beginPath(); x.moveTo(cx + a * q - b * s, cy + b * q - a * s); x.lineTo(cx + a * q + b * s, cy + b * q + a * s); x.stroke(); } }
    x.fillStyle = '#e0321c'; x.beginPath(); x.arc(cx, cy, 1.8 * k, 0, 7); x.fill(); x.font = `600 ${Math.round(16 * k)}px ${FONT}`; x.textAlign = 'center'; x.fillStyle = '#0a0d0c'; x.fillText(`${cam.zoom.toFixed(1)}x`, cx + r * 0.3, cy + r * 0.66);
  }
  R.hud = (x, dt) => {
    const v = P.view, w = v.w, h = v.h, k = Math.min(1.5, Math.max(0.8, h / 900)), u = unit(), sim = P.sim(), me = P.me(); if (!cam) return; const cx = w / 2, cy = h / 2, small = thumbs(); if (small && !box) { const a = $('ride-pad').getBoundingClientRect(), s = getComputedStyle($('ride-pad')), b = $('ride-out').getBoundingClientRect(); box = { top: b.top, left: b.right + 12, right: a.right - parseFloat(s.paddingRight) }; } // with thumbs at the bottom, the readings go to the top
    const text = (t, X, Y, s, c, al = 'center') => { x.font = `600 ${Math.round(s * k)}px ${FONT}`; x.textAlign = al; x.lineWidth = 3 * k; x.strokeStyle = '#0b100fcc'; x.strokeText(t, X, Y); x.fillStyle = c; x.fillText(t, X, Y); }, line = (c, lw, f) => { x.lineCap = 'round'; for (const [q, s] of [[lw + 2.5, '#0b100fb0'], [lw, c]]) { x.lineWidth = q * k; x.strokeStyle = s; x.beginPath(); f(); x.stroke(); } };
    if (!u) return; if (cam.dark > 0) { x.fillStyle = `rgba(8,10,9,${Math.min(1, cam.dark * 1.3)})`; x.fillRect(0, 0, w, h); cam.dark -= dt * 3; } const lens = cam.glass && cam.zoom > 1.4; if (lens) glass(x, w, h, k);
    const K = CREW[u.type], gun = u.w ? W[u.w] : null, full = Math.round(K.cd * TPS * (u.rank > 1 ? 0.8 : 1)), load = gun ? 1 - Math.min(1, Math.max(0, u.cd) / full) : 1, foe = aim && aim.e && sim.foe(me, aim.e.p) ? aim.e : null, rng = aim ? hyp(aim.x - u.x, aim.z - u.y) : 99, reach = (K.range || 0) * (u.in && sim.get(u.in) ? sim.defOf(sim.get(u.in)).high || 1 : 1), close = !!gun && rng < (gun.min || 0), inR = rng <= reach + 0.6 && !close;
    // where the gun really points: it follows the mouse as fast as the turret turns
    if (cam.foot) { if (load < 1) { x.globalAlpha = 0.9; line('#f2bd45', 3, () => x.arc(cx, cy, 24 * k, -RIGHT, -RIGHT + 6.283 * load)); x.globalAlpha = 1; } } else if (aim && gun) { const r = gun.arc ? Math.max(gun.min || 0, Math.min(rng, reach)) : Math.max(2, Math.min(rng, 30)), g = v.project(cam.x + Math.cos(cam.ta) * r, aim.y, cam.z + Math.sin(cam.ta) * r), off = g.ok ? hyp(g.x - cx, g.y - cy) : 1e9; if (g.ok && off < w) { const X = off < 5 ? cx : g.x, Y = off < 5 ? cy : g.y, c = load >= 1 ? '#a8ee6a' : '#f2bd45'; x.globalAlpha = 0.45; line('#fff', 1.5, () => x.arc(X, Y, 17 * k, 0, 7)); x.globalAlpha = 1; line(c, 3, () => x.arc(X, Y, 17 * k, -RIGHT, -RIGHT + 6.283 * load)); } }
    if (cam.door && !small) { text(`${cam.door.key} to ${cam.door.t} the ${cam.door.n}` + (cam.door.f ? ` (${Math.floor(cam.door.f * 100)}%)` : ''), cx, cy + 100 * k, 20, '#f8cd5a'); }
    if (aim && aim.wall && (guns | held_()) & 1) text('Aim through a window', cx, cy + 40 * k, 18, '#ffd9cf');
    const cc = aim && aim.wall ? '#ffffff60' : foe ? inR ? '#ff6a50' : '#f2bd45' : '#fff'; if (!lens) line(cc, 2, () => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(cx + a * 5 * k, cy + b * 5 * k); x.lineTo(cx + a * 11 * k, cy + b * 11 * k); } });
    if (foe) { const f = Math.max(0, foe.hp / foe.max), W_ = 110 * k, Y = cy - 62 * k; text((U[foe.type] || B[foe.type]).name + (inR || !gun ? '' : close ? ', too close' : ', too far'), cx, Y, 17, '#ffd9cf'); x.fillStyle = '#0b100fd0'; x.fillRect(cx - W_ / 2 - 1, Y + 7 * k, W_ + 2, 7 * k); x.fillStyle = '#ee4b32'; x.fillRect(cx - W_ / 2, Y + 8 * k, W_ * f, 5 * k); }
    let row = 0; for (const s of hits) { s.t += dt; if (s.t > 1.6) continue; const a = Math.min(1, (1.6 - s.t) * 2.5); x.globalAlpha = a; if (s.t < 0.3) { const d = (13 + s.t * 20) * k, l = 9 * k; line(s.dead ? '#ff5a40' : '#fff', 2.5, () => { for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { x.moveTo(cx + i * d, cy + j * d); x.lineTo(cx + i * (d + l), cy + j * (d + l)); } }); } text(s.where === 'over' ? s.name + ' run over' : s.dead ? s.name + (s.inf ? ' down' : ' destroyed') : `${s.where ? s.where[0].toUpperCase() + s.where.slice(1) + ' hit' : 'Hit'} ${s.n}`, cx, cy + (64 + row++ * 22) * k, 18, s.dead ? '#ff9d86' : s.where === 'rear' ? '#f8cd5a' : '#fff'); } x.globalAlpha = 1; hits = hits.filter(s => s.t < 1.6);
    for (const s of hurts) { s.t += dt; if (s.a === null || s.t > 1.2) continue; const b = wrap(s.a - cam.yaw) - RIGHT; x.globalAlpha = Math.max(0, 1 - s.t / 1.2); line('#ff4a30', 7, () => x.arc(cx, cy, 120 * k, b - 0.22, b + 0.22)); } x.globalAlpha = 1; hurts = hurts.filter(s => s.t < 1.2);
    // health and speed, bottom left, or beside the button to get out
    const Q = small ? 46 : 92 * k, m = small ? box.left : 20 * k, bw = small ? Math.min(230, box.right - Q * 2 - 14 - m) : 230 * k, by = small ? box.top + 24 : h - m - 16 * k, f = u.hp / u.max; x.fillStyle = '#0b100fd0'; x.fillRect(m - 3, by - 3, bw + 6, 16 * k + 6); x.fillStyle = f > 0.6 ? '#8fdc4f' : f > 0.3 ? '#f2bd45' : '#ee4b32'; x.fillRect(m, by, bw * f, 16 * k); text(small && bw < 200 ? `${U[u.type].name}, ${Math.ceil(u.hp)}` : `${U[u.type].name}, ${Math.ceil(u.hp)} of ${u.max}` + (u.rank ? u.rank > 1 ? ', elite' : ', veteran' : '') + (U[u.type].ore ? `, carrying $${u.cargo}` : '') + (u.men.length ? `, ${u.men.length} inside` : ''), m, by - (small ? 9 : 10 * k), small ? 15 / k : 18, '#f4ead2', 'left'); if (!cam.foot && u.crew) { // which way the hull points, seen from where you look, and how fast it goes
      const X = small ? box.right - Q * 2 + 14 : m + 26 * k, Y = small ? box.top + Q * 2 + 30 : by - 66 * k; x.save(); x.translate(X, Y); x.fillStyle = '#ffffff30'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 30 * k, -RIGHT - 0.45, -RIGHT + 0.45); x.fill(); x.rotate(cam.hull - cam.yaw - RIGHT); x.lineWidth = 2 * k; x.strokeStyle = '#0b100fcc'; x.fillStyle = '#f4ead2'; x.beginPath(); x.moveTo(21 * k, 0); x.lineTo(12 * k, 10 * k); x.lineTo(-17 * k, 10 * k); x.lineTo(-17 * k, -10 * k); x.lineTo(12 * k, -10 * k); x.closePath(); x.fill(); x.stroke(); x.restore(); text(`${Math.round(hyp(u.crew.v, u.crew.l) * 14)} km/h`, small ? box.right : X + 40 * k, Y + 6 * k, 18, '#f4ead2', small ? 'right' : 'left');
    }
    if (u.stun > sim.tick) text('Frozen', cx, h * 0.32, 26, '#9fd0ff');
    // what is around, bottom right, with the way you look at the top
    const X = small ? box.right - Q : w - m - Q, Y = small ? box.top + Q : h - m - Q, z = Q / 26, a = -cam.yaw - RIGHT, ca = Math.cos(a), sa = Math.sin(a); x.save(); x.beginPath(); x.arc(X, Y, Q, 0, 7); x.fillStyle = '#0c1211c8'; x.fill(); x.clip(); x.fillStyle = '#ffffff14'; x.beginPath(); x.moveTo(X, Y); x.arc(X, Y, Q, -RIGHT - 0.65, -RIGHT + 0.65); x.fill(); x.strokeStyle = '#ffffff2e'; x.lineWidth = 1; x.beginPath(); x.arc(X, Y, reach * z, 0, 7); x.stroke();
    const dot = (e, s) => { const own = e.p === me || v.hid(e); const dx = (e.x - cam.x) * z, dy = (e.y - cam.z) * z; if (dx * dx + dy * dy > (Q + 8) * (Q + 8)) return; x.fillStyle = e.p < 0 ? '#b9b2a0' : own ? '#a8ee6a' : sim.ally(me, e.p) ? '#7fb8ff' : '#ff5a40'; x.fillRect(X + dx * ca - dy * sa - s / 2, Y + dx * sa + dy * ca - s / 2, s, s); };
    for (const b of sim.blds) if (v.seen(b)) dot(b, b.w * z * 0.9); for (const q of sim.units) if (q !== u && !q.dead && v.seen(q)) dot(q, (q.armor === 'inf' ? 3.5 : 6) * k); x.restore();
    x.save(); x.translate(X, Y); x.rotate(u.a + a); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(8 * k, 0); x.lineTo(-6 * k, 5 * k); x.lineTo(-6 * k, -5 * k); x.fill(); x.restore(); void W; void T;
  };
  G.ride = R;
})(globalThis.G = globalThis.G || {});
