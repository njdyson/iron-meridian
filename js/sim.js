// The whole battle as a deterministic simulation. It knows nothing about the
// screen: the page feeds it commands, steps it 20 times a second and draws
// whatever state it finds. Same seed + same commands = same battle, which is
// what save/resume uses today and what lockstep multiplayer would use later.
(function (G) {
  const { TPS, WARHEAD, W, U, B, DIFF, SUPER_TIME, LOAD } = G.data;
  const { T, N, along, across } = G.map;
  const NN = N * N, DT = 1 / TPS, INF = 1e9;
  const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
  const hyp = (a, b) => Math.sqrt(a * a + b * b);
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const turnTo = (a, b, m) => { const d = wrap(b - a); return Math.abs(d) <= m ? b : wrap(a + (d > 0 ? m : -m)); };

  const discs = {}; // cell offsets inside a sight radius
  function disc(r) {
    if (discs[r]) return discs[r];
    const o = [];
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= (r + 0.4) * (r + 0.4)) o.push([x, y]);
    return (discs[r] = o);
  }

  class Sim {
    constructor(o) {
      this.o = o; // {map, seed, players:[{name,color,ai}], credits}
      this.map = G.map.gen(o.map, o.seed);
      this.rs = (o.seed * 7919 + 17) | 0;
      this.tick = 0; this.nid = 1;
      this.ents = new Map(); this.units = []; this.blds = []; this.shots = [];
      this.ev = []; this.pending = []; this.log = [];
      this.ore = this.map.ore; this.gem = this.map.gem; this.oreVer = 1;
      this.occ = new Int32Array(NN);      // building id on a cell
      this.rsv = new Uint8Array(NN);      // kept clear: exits and docks
      this.block = new Uint8Array(NN);    // terrain that stops ground units
      for (let i = 0; i < NN; i++) this.block[i] = this.map.type[i] === T.GROUND || this.map.type[i] === T.BRIDGE ? 0 : 1;
      this.oreCells = []; for (let i = 0; i < NN; i++) if (this.ore[i]) this.oreCells.push(i);
      this.oreMax = Uint16Array.from(this.ore);
      this.ver = 1; this.fields = new Map(); this.regVer = 0; this.region = new Int32Array(NN);
      this.head = new Int32Array(NN); this.next = [];
      this.over = null;
      this.players = o.players.map((p, i) => {
        const d = p.ai ? DIFF[p.ai] : null;
        return {
          id: i, name: p.name, color: p.color, ai: p.ai || null, alive: true,
          credits: o.credits, supply: 0, drain: 0, low: false, radar: false,
          rate: d ? d.rate : 1, income: d ? d.income : 1,
          q: { bld: null, def: null, inf: [], veh: [], air: [] },
          expl: new Uint8Array(NN), vis: new Uint8Array(NN),
          sup: 0, stat: { built: 0, lost: 0, killed: 0, razed: 0, mined: 0, spent: 0 }, brain: null,
        };
      });
      this.players.forEach((p, i) => {
        const s = this.map.starts[i], f = i ? -1 : 1;
        this.addBuilding('hq', i, s.x - 1, s.y - 1, true);
        [['tank', 3.5, -2], ['buggy', 3.5, 0], ['rifle', 3, 2], ['rifle', 3.6, 2.4], ['rifle', 3, 3]].forEach(([t, x, y]) =>
          this.addUnit(t, i, s.x + 0.5 + x * f, s.y + 0.5 + y * f, i ? Math.PI * 0.75 : -Math.PI * 0.25));
        for (const [dx, dy] of disc(19)) { const x = s.x + dx, y = s.y + dy; if (x >= 0 && y >= 0 && x < N && y < N) p.expl[y * N + x] = 1; }
        if (p.ai) p.brain = new G.AI(this, p);
      });
      this.map.derricks.forEach(d => this.addBuilding('derrick', -1, d.x, d.y, true));
      this.power(); this.sight();
    }

    rnd() {
      let t = (this.rs = (this.rs + 0x6d2b79f5) | 0);
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    get(id) { return this.ents.get(id); }
    emit(t, o) { o.t = t; this.ev.push(o); }

    // ---------- commands ----------
    issue(p, c) { this.pending.push([p, c]); }

    step() {
      this.tick++;
      const cmds = this.pending; this.pending = [];
      for (const [p, c] of cmds) { this.log.push([this.tick, p, c]); this.exec(p, c); }
      for (const u of this.units) { u.px = u.x; u.py = u.y; u.pa = u.a; u.pt = u.ta; }
      for (const b of this.blds) b.pt = b.ta;
      for (const s of this.shots) { s.px = s.x; s.py = s.y; }
      for (const p of this.players) if (p.alive) { this.produce(p); if (p.brain && this.tick > 10) p.brain.think(); }
      this.hash();
      for (const u of this.units) if (!u.dead) this.unit(u);
      this.separate();
      for (const b of this.blds) if (!b.dead) this.building(b);
      this.fly();
      this.sweep();
      if (this.tick % 5 === 0) this.sight();
      if (this.tick % 400 === 0) this.growOre();
      if (this.tick % 20 === 0) this.judge();
    }

    exec(p, c) {
      const P = this.players[p];
      if (!P || !P.alive) return;
      const mine = ids => ids.map(i => this.get(i)).filter(e => e && !e.dead && e.p === p);
      switch (c.t) {
        case 'move': case 'amove': {
          const us = mine(c.ids).filter(e => e.unit);
          this.formation(us, c.x, c.y, c.t);
          break;
        }
        case 'attack': {
          const t = this.get(c.id); if (!t || t.dead || t.p === p) break;
          for (const u of mine(c.ids)) if (u.unit) {
            if (u.w && this.canHit(W[u.w], t)) this.order(u, { t: 'attack', id: t.id });
            else if (u.w || u.type !== 'harvester') this.order(u, { t: 'move', x: t.x, y: t.y });
          }
          break;
        }
        case 'stop': for (const u of mine(c.ids)) if (u.unit) this.order(u, { t: 'idle' }); break;
        case 'harvest': for (const u of mine(c.ids)) if (u.type === 'harvester') { this.order(u, { t: 'harvest' }); u.hs = 'seek'; u.near = c.cell; u.cell = -1; } break;
        case 'dock': for (const u of mine(c.ids)) if (u.type === 'harvester') { this.order(u, { t: 'harvest' }); u.hs = 'back'; u.ref = c.id; } break;
        case 'enter': for (const u of mine(c.ids)) if (u.type === 'engineer') this.order(u, { t: 'enter', id: c.id }); break;
        case 'deploy': for (const u of mine(c.ids)) if (u.type === 'mcv') this.deploy(u); break;
        case 'build': this.enqueue(P, c.type); break;
        case 'cancel': this.dequeue(P, c.type); break;
        case 'place': {
          const k = B[c.type] && B[c.type].q, q = k && P.q[k];
          if (!q || q.type !== c.type || !q.ready) break;
          if (!this.canPlace(p, c.type, c.x, c.y)) { this.emit('deny', { p }); break; }
          P.q[k] = null;
          const b = this.addBuilding(c.type, p, c.x, c.y);
          if (c.type === 'refinery') {
            const h = this.addUnit('harvester', p, b.x, b.y + 1.9, Math.PI / 2); this.order(h, { t: 'harvest' });
          }
          break;
        }
        case 'sell': {
          const b = this.get(c.id); if (!b || b.unit || b.p !== p || b.dead) break;
          P.credits += Math.round(B[b.type].cost * 0.5 * b.hp / b.max);
          this.emit('sell', { p, x: b.x, y: b.y, type: b.type }); this.raze(b); break;
        }
        case 'repair': { const b = this.get(c.id); if (b && !b.unit && b.p === p) b.fix = !b.fix && b.hp < b.max; break; }
        case 'rally': for (const b of mine(c.ids)) if (!b.unit) b.rally = { x: c.x, y: c.y }; break;
        case 'primary': { const b = this.get(c.id); if (b && b.p === p) for (const o of this.blds) if (o.p === p && o.type === b.type) o.prime = o === b; break; }
        case 'super': this.launch(P, c.x, c.y); break;
        case 'resign': for (const e of this.blds.concat(this.units)) if (e.p === p) { e.hp = 0; this.kill(e, null); } break;
      }
    }

    order(u, o) {
      if (u.ref) { const r = this.get(u.ref); if (r && r.dock === u.id) r.dock = 0; }
      u.ord = o; u.tgt = 0; u.goal = null; u.stuck = 0; u.hs = o.t === 'harvest' ? 'seek' : null; u.cell = -1; u.ref = 0;
      u.ax = u.x; u.ay = u.y;
      if (o.t === 'move' || o.t === 'amove') this.go(u, o.x, o.y, o.fx, o.fy);
    }

    // Spread a group over free cells round the target so they don't fight for one spot.
    formation(us, x, y, t) {
      x = Math.min(N - 0.6, Math.max(0.6, x)); y = Math.min(N - 0.6, Math.max(0.6, y));
      const air = us.filter(u => u.fly), gr = us.filter(u => !u.fly);
      air.forEach((u, i) => {
        const r = i ? 0.75 * Math.sqrt(i) * 1.2 : 0, a = i * 2.4;
        this.order(u, { t, x: Math.min(N - 1, Math.max(1, x + G.num.cos(a) * r)), y: Math.min(N - 1, Math.max(1, y + G.num.sin(a) * r)) });
      });
      if (!gr.length) return;
      if (gr.length === 1) { this.order(gr[0], { t, x, y, fx: x, fy: y }); return; }
      const c = this.nearest(x, y, this.regionOf(gr[0]));
      if (c < 0) return;
      const slots = [], seen = new Set([c]), qu = [c];
      const inf = gr.filter(u => u.armor === 'inf'), veh = gr.filter(u => u.armor !== 'inf');
      const need = veh.length * 2 + Math.ceil(inf.length / 2) + 1, odd = (c % N + (c / N | 0)) & 1; // vehicles take every other square, like a chessboard, and infantry stand two to a square around them
      for (let h = 0; h < qu.length && slots.length < need; h++) {
        const i = qu[h], cx = i % N, cy = (i / N) | 0;
        slots.push(i);
        for (let d = 0; d < 8; d += 2) {
          const nx = cx + DX[d], ny = cy + DY[d], j = ny * N + nx;
          if (nx >= 0 && ny >= 0 && nx < N && ny < N && !seen.has(j) && this.pass(j)) { seen.add(j); qu.push(j); }
        }
      }
      const fx = (c % N) + 0.5, fy = ((c / N) | 0) + 0.5;
      const vs = slots.filter(i => ((i % N + (i / N | 0)) & 1) === odd).slice(0, veh.length); if (vs.length) { const last = slots.indexOf(vs[vs.length - 1]); slots.splice(0, last + 1); }
      const take = (list, per, slots) => {
        const left = list.slice();
        while (left.length) {
          const s = slots.length ? slots.shift() : c, sx = (s % N) + 0.5, sy = ((s / N) | 0) + 0.5;
          for (let k = 0; k < per && left.length; k++) {
            let bi = 0, bd = INF;
            for (let i = 0; i < left.length; i++) { const d = hyp(left[i].x - sx, left[i].y - sy); if (d < bd) { bd = d; bi = i; } }
            const u = left.splice(bi, 1)[0];
            const ox = per > 1 ? [-0.25, 0.25][k] : 0, oy = ox;
            this.order(u, { t, x: sx + ox, y: sy + oy, fx, fy });
          }
        }
      };
      take(veh, 1, vs); take(inf, 2, slots);
    }

    // ---------- terrain and paths ----------
    pass(i) { return !this.block[i] && !this.occ[i]; }
    passAt(x, y) { return x >= 0 && y >= 0 && x < N && y < N && this.pass((y | 0) * N + (x | 0)); }
    regions() {
      if (this.regVer === this.ver) return; this.regVer = this.ver;
      const R = this.region; R.fill(0); let n = 0; const st = [];
      for (let s = 0; s < NN; s++) {
        if (R[s] || !this.pass(s)) continue;
        R[s] = ++n; st.push(s);
        while (st.length) {
          const i = st.pop(), x = i % N;
          if (i >= N && !R[i - N] && this.pass(i - N)) { R[i - N] = n; st.push(i - N); }
          if (i < NN - N && !R[i + N] && this.pass(i + N)) { R[i + N] = n; st.push(i + N); }
          if (x > 0 && !R[i - 1] && this.pass(i - 1)) { R[i - 1] = n; st.push(i - 1); }
          if (x < N - 1 && !R[i + 1] && this.pass(i + 1)) { R[i + 1] = n; st.push(i + 1); }
        }
      }
    }
    regionOf(u) {
      this.regions();
      const r = this.region[(u.y | 0) * N + (u.x | 0)];
      if (r) return r;
      const c = this.nearest(u.x, u.y, 0); return c < 0 ? 0 : this.region[c];
    }
    // closest passable cell to a point (in one region, if given)
    nearest(x, y, reg) {
      this.regions();
      const cx = x | 0, cy = y | 0;
      let best = -1, bd = INF;
      for (let r = 0; r < N; r++) {
        if (best >= 0 && r > bd + 1) break;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const i = ny * N + nx; if (!this.pass(i) || (reg && this.region[i] !== reg)) continue;
          const d = hyp(nx + 0.5 - x, ny + 0.5 - y); if (d < bd) { bd = d; best = i; }
        }
      }
      return best;
    }
    // Distance-to-goal map shared by everything heading to the same place.
    field(goal) {
      let f = this.fields.get(goal);
      if (f && f.ver === this.ver) { f.used = this.tick; return f.c; }
      const c = new Int32Array(NN).fill(INF); this.edge(0, 0);
      // A ring of buckets, one per distance. No step costs more than 19, so 20 are enough.
      const { block, occ, edges } = this, bk = this.ring || (this.ring = Array.from({ length: 20 }, () => [])); let left = 0;
      const put = (i, v) => { c[i] = v; bk[v % 20].push(i); left++; };
      const g = goal < 0 ? this.get(-goal) : null;
      if (g) { for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) put((g.cy + y) * N + g.cx + x, 0); } else put(goal, 0);
      for (let v = 0; left > 0; v++) {
        const l = bk[v % 20];
        for (let k = 0; k < l.length; k++) {
          const i = l[k]; if (c[i] !== v) continue;
          const x = i % N, a = i >= N, b = i < NN - N, e = x < N - 1, w = x > 0; // is there a cell above, below, right, left?
          const A = a && !block[i - N] && !occ[i - N], Z = b && !block[i + N] && !occ[i + N], E = e && !block[i + 1] && !occ[i + 1], Q = w && !block[i - 1] && !occ[i - 1];
          let j, t;
          if (E && (t = v + 10 + edges[j = i + 1]) < c[j]) put(j, t);
          if (Q && (t = v + 10 + edges[j = i - 1]) < c[j]) put(j, t);
          if (Z && (t = v + 10 + edges[j = i + N]) < c[j]) put(j, t);
          if (A && (t = v + 10 + edges[j = i - N]) < c[j]) put(j, t);
          // corners only where both sides are open
          if (E && Z && (t = v + 14 + edges[j = i + N + 1]) < c[j] && !block[j] && !occ[j]) put(j, t);
          if (Q && Z && (t = v + 14 + edges[j = i + N - 1]) < c[j] && !block[j] && !occ[j]) put(j, t);
          if (Q && A && (t = v + 14 + edges[j = i - N - 1]) < c[j] && !block[j] && !occ[j]) put(j, t);
          if (E && A && (t = v + 14 + edges[j = i - N + 1]) < c[j] && !block[j] && !occ[j]) put(j, t);
        }
        left -= l.length; l.length = 0;
      }
      if (this.fields.size > 90) {
        let old = null, ot = INF; for (const [k, q] of this.fields) if (q.ver !== this.ver || q.used < ot) { old = k; ot = q.ver !== this.ver ? -1 : q.used; }
        this.fields.delete(old);
      }
      this.fields.set(goal, { c, ver: this.ver, used: this.tick });
      return c;
    }
    edge(x, y) { // prefer not to scrape along walls
      if (this.edgeVer !== this.ver) {
        this.edgeVer = this.ver; const e = this.edges = new Uint8Array(NN);
        for (let i = 0; i < NN; i++) {
          const a = i % N;
          if ((a > 0 && !this.pass(i - 1)) || (a < N - 1 && !this.pass(i + 1)) || (i >= N && !this.pass(i - N)) || (i < NN - N && !this.pass(i + N))) e[i] = 5;
        }
      }
      return this.edges[y * N + x];
    }
    clear(x0, y0, x1, y1) { // straight drive with a little shoulder room
      const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy); if (d < 0.01) return true;
      const n = Math.ceil(d / 0.35), ox = -dy / d * 0.3, oy = dx / d * 0.3;
      for (let i = 1; i <= n; i++) {
        const x = x0 + dx * i / n, y = y0 + dy * i / n;
        if (!this.passAt(x + ox, y + oy) || !this.passAt(x - ox, y - oy)) return false;
      }
      return true;
    }
    go(u, x, y, fx, fy) {
      if (u.fly) { u.goal = { x, y }; return; }
      const reg = this.regionOf(u);
      let i = (y | 0) * N + (x | 0);
      if (!this.pass(i) || this.region[i] !== reg) { i = this.nearest(x, y, reg); if (i < 0) { u.goal = null; return; } x = i % N + 0.5; y = ((i / N) | 0) + 0.5; }
      let k = i;
      if (fx !== undefined) { const j = (fy | 0) * N + (fx | 0); if (this.pass(j) && this.region[j] === reg) k = j; }
      u.goal = { x, y, k }; u.wp = null;
    }
    goBuilding(u, b) {
      if (u.fly) { u.goal = { x: b.x, y: b.y }; return; }
      u.goal = { x: b.x, y: b.y, k: -b.id }; u.wp = null;
    }

    drive(u) {
      const g = u.goal, d = U[u.type];
      if (!g) { u.sp = 0; return; }
      if (u.fly) {
        const dx = g.x - u.x, dy = g.y - u.y, l = hyp(dx, dy);
        if (l < 0.25) { u.goal = null; u.sp = 0; return; }
        if (!u.tgt) u.a = turnTo(u.a, G.num.atan2(dy, dx), d.turn * DT);
        const s = Math.min(l, d.speed * DT * Math.min(1, 0.25 + l / 2.5));
        u.x += dx / l * s; u.y += dy / l * s; u.sp = s; return;
      }
      if (g.k < 0 && !this.get(-g.k)) { u.goal = null; return; }
      const here = (u.y | 0) * N + (u.x | 0), inside = !this.pass(here);
      if (!inside && (!u.wp || (this.tick + u.id) % 4 === 0)) {
        if (g.k >= 0 && this.clear(u.x, u.y, g.x, g.y)) u.wp = { x: g.x, y: g.y, end: 1 };
        else {
          const f = this.field(g.k); let i = here, far = null;
          if (f[i] >= INF) { this.go(u, g.x, g.y); if (!u.goal || f[i] >= INF && u.goal.k === g.k) { u.goal = null; return; } }
          for (let s = 0; s < 9; s++) {
            const x = i % N, y = (i / N) | 0; let bi = -1, bc = f[i];
            for (let q = 0; q < 8; q++) {
              const nx = x + DX[q], ny = y + DY[q]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
              const j = ny * N + nx; if (f[j] >= bc || !this.pass(j)) continue;
              if (q & 1 && (!this.pass(y * N + nx) || !this.pass(ny * N + x))) continue;
              bc = f[j]; bi = j;
            }
            if (bi < 0) break;
            i = bi; const wx = i % N + 0.5, wy = ((i / N) | 0) + 0.5;
            if (!far || this.clear(u.x, u.y, wx, wy)) far = { x: wx, y: wy }; else break;
          }
          if (!far) { // at the bottom of the field
            if (g.k >= 0 && !(here === g.k && (g.x | 0) === here % N && (g.y | 0) === ((here / N) | 0))) { u.goal = null; return; }
            far = { x: g.x, y: g.y };
          }
          u.wp = far;
        }
      }
      let wp = u.wp;
      if (inside && !u.out) { const c = this.nearest(u.x, u.y, 0); wp = c < 0 ? null : { x: c % N + 0.5, y: ((c / N) | 0) + 0.5 }; }
      if (u.out) wp = u.out;
      if (!wp) return;
      if (!u.out && this.map.bridges.length) { wp = { x: wp.x, y: wp.y, end: wp.end }; this.deck(wp, u.r, 3); }
      const dx = wp.x - u.x, dy = wp.y - u.y, l = hyp(dx, dy);
      if (l < 0.12) {
        if (u.out) { u.out = null; return; }
        if (wp.end) { u.goal = null; u.sp = 0; return; }
        u.wp = null; return;
      }
      const want = G.num.atan2(dy, dx); let sp = d.speed * DT;
      if (d.turn) {
        u.a = turnTo(u.a, want, d.turn * DT);
        const off = Math.abs(wrap(want - u.a)); sp *= off > 1.2 ? 0.08 : G.num.cos(off);
        if (l < 0.6) sp *= 0.55;
      } else u.a = turnTo(u.a, want, 14 * DT);
      sp = Math.min(sp, l);
      const ox = u.x, oy = u.y;
      const dirx = d.turn ? G.num.cos(u.a) : dx / l, diry = d.turn ? G.num.sin(u.a) : dy / l;
      this.shift(u, dirx * sp, diry * sp);
      u.sp = hyp(u.x - ox, u.y - oy);
      // progress check: give up politely in a crowd
      if (this.tick % 10 === u.id % 10) {
        const m = hyp(u.x - (u.lx || 0), u.y - (u.ly || 0)); u.lx = u.x; u.ly = u.y;
        if (m < d.speed * 0.5 * 0.2) u.stuck++; else u.stuck = Math.max(0, u.stuck - 1);
        const left = hyp(g.x - u.x, g.y - u.y);
        if (u.stuck > 2 && left < 2.2 && g.k >= 0 && !u.hs) { u.goal = null; u.stuck = 0; }
        else if (u.stuck > 5) { u.wp = null; this.shift(u, (this.rnd() - 0.5) * 0.7, (this.rnd() - 0.5) * 0.7); if (u.stuck > 24) { u.stuck = 0; if (g.k >= 0 && !u.hs) u.goal = null; } }
      }
    }
    // Keep a point at least r inside the railings. The lane opens out at each end, so units funnel in rather than snap.
    deck(p, r, reach) {
      for (const b of this.map.bridges) {
        const dx = p.x - b.x, dy = p.y - b.y, al = along(b, dx, dy), ac = across(b, dx, dy), e = Math.abs(al) - (b.len / 2 - 1.2); if (e > 1.2) continue;
        const lim = b.w / 2 - 0.18 - r + Math.max(0, e), over = Math.abs(ac) - lim; if (over <= 0 || over > reach) continue;
        const s = ac > 0 ? -over : over, k = s * Math.SQRT1_2; if (b.dir === 1) { p.x -= k; p.y += k; } else if (b.dir === 2) p.y += s; else if (b.dir === 3) p.x -= s; else { p.x += k; p.y += k; } return;
      }
    }
    shift(u, dx, dy) {
      if (u.fly) { u.x = Math.min(N - 0.5, Math.max(0.5, u.x + dx)); u.y = Math.min(N - 0.5, Math.max(0.5, u.y + dy)); return; }
      const free = u.out || !this.passAt(u.x, u.y), px = u.x, py = u.y;
      const m = 0.2, ok = (x, y) => x > 0.3 && y > 0.3 && x < N - 0.3 && y < N - 0.3 && (free || this.passAt(x, y));
      if (ok(u.x + dx + Math.sign(dx) * m, u.y) && ok(u.x + dx, u.y)) u.x += dx;
      if (ok(u.x, u.y + dy + Math.sign(dy) * m) && ok(u.x, u.y + dy)) u.y += dy;
      this.deck(u, u.r, 0.4); if (this.beside(u.x, u.y, u.r) && !this.beside(px, py, u.r)) { u.x = px; u.y = py; } // a crowd can't shove anyone in from the side of a bridge
    }
    beside(x, y, r) {
      for (const b of this.map.bridges) { const dx = x - b.x, dy = y - b.y; if (Math.abs(along(b, dx, dy)) < b.len / 2 - 1.2) { const c = Math.abs(across(b, dx, dy)); if (c > b.w / 2 - 0.17 - r && c < b.w / 2 + 1.2) return true; } } return false;
    }

    hash() {
      this.head.fill(-1); const U_ = this.units; this.next.length = U_.length;
      for (let i = 0; i < U_.length; i++) { const u = U_[i], c = (u.y | 0) * N + (u.x | 0); this.next[i] = this.head[c]; this.head[c] = i; }
    }
    separate() {
      this.hash();
      const L = this.units;
      for (let i = 0; i < L.length; i++) {
        const a = L[i]; if (a.dead || a.ghost || a.out) continue;
        const cx = a.x | 0, cy = a.y | 0, k = a.armor === 'inf' ? 1 : 2; // two vehicles can touch from two cells apart
        for (let y = Math.max(0, cy - k); y <= Math.min(N - 1, cy + k); y++) for (let x = Math.max(0, cx - k); x <= Math.min(N - 1, cx + k); x++) {
          for (let j = this.head[y * N + x]; j >= 0; j = this.next[j]) {
            if (j <= i) continue;
            const b = L[j]; if (b.dead || b.ghost || b.out || !a.fly !== !b.fly) continue;
            let dx = b.x - a.x, dy = b.y - a.y; const touch = a.r + b.r, r = touch + (a.armor === 'inf' && b.armor === 'inf' ? 0.2 : 0.15), d2 = dx * dx + dy * dy; // keep some ground between neighbours, so a crowd still reads as separate units
            if (d2 >= r * r) continue;
            if (a.p !== b.p && d2 < touch * touch) {
              if (a.crush && b.armor === 'inf' && a.sp > 0.02) { this.squash(b, a); continue; }
              if (b.crush && a.armor === 'inf' && b.sp > 0.02) { this.squash(a, b); break; }
            }
            let d = Math.sqrt(d2); if (d < 0.001) { dx = 0.01 * ((a.id % 3) - 1) + 0.005; dy = 0.01; d = hyp(dx, dy); }
            const push = Math.min(0.12, (r - d) * 0.5);
            let wa = 0.5; if (a.goal && !b.goal) wa = 0.25; else if (b.goal && !a.goal) wa = 0.75;
            if (a.armor === 'inf' && b.armor !== 'inf') wa = 0.95; else if (b.armor === 'inf' && a.armor !== 'inf') wa = 0.05;
            // slide past each other rather than meeting head-on
            const s = a.goal && b.goal ? 0.35 : 0;
            const ux = dx / d, uy = dy / d;
            this.shift(a, (-ux - uy * -s) * push * 2 * wa, (-uy + ux * -s) * push * 2 * wa);
            this.shift(b, (ux + uy * -s) * push * 2 * (1 - wa), (uy - ux * -s) * push * 2 * (1 - wa));
          }
        }
      }
    }
    squash(v, by) { v.hp = 0; v.flat = 1; this.kill(v, by); }

    // ---------- making things ----------
    addUnit(type, p, x, y, a) {
      const d = U[type];
      const u = {
        id: this.nid++, unit: 1, type, p, x, y, px: x, py: y, a: a || 0, pa: a || 0, ta: a || 0, pt: a || 0, hp: d.hp, max: d.hp, armor: d.armor, r: d.r,
        w: d.w || null, fly: d.fly ? 1 : 0, crush: d.crush ? 1 : 0, cd: 0, tgt: 0, goal: null, wp: null, ord: { t: 'idle' }, sp: 0, stuck: 0,
        rank: 0, xp: 0, cargo: 0, hs: null, cell: -1, ref: 0, ax: x, ay: y, hit: -99, born: this.tick,
      };
      this.units.push(u); this.ents.set(u.id, u); return u;
    }
    addBuilding(type, p, cx, cy, instant) {
      const d = B[type];
      const b = {
        id: this.nid++, type, p, cx, cy, w: d.w, h: d.h, x: cx + d.w / 2, y: cy + d.h / 2, hp: d.hp, max: d.hp, armor: 'bldg', r: Math.max(d.w, d.h) / 2,
        up: instant ? 1 : 0, wp: d.w1 || null, ta: p === 1 ? Math.PI * 0.75 : -Math.PI / 4, pt: 0, cd: 0, tgt: 0, seen: 0, rally: null, prime: false, fix: false, dock: 0, hit: -99, born: this.tick, rank: 0, xp: 0,
      };
      b.pt = b.ta;
      this.blds.push(b); this.ents.set(b.id, b);
      for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const i = (cy + y) * N + cx + x; this.occ[i] = b.id; this.ore[i] = 0; }
      this.reserve(); this.ver++;
      if (p >= 0) this.power();
      this.emit('place', { p, type, x: b.x, y: b.y, id: b.id, instant: !!instant });
      return b;
    }
    reserve() {
      this.rsv.fill(0);
      for (const b of this.blds) if (B[b.type].front && !b.dead) for (let x = 0; x < b.w; x++) for (let y = 0; y < 2; y++) if (b.cy + b.h + y < N) this.rsv[(b.cy + b.h + y) * N + b.cx + x] = 1;
    }
    canPlace(p, type, cx, cy) {
      const d = B[type]; if (cx < 1 || cy < 1 || cx + d.w > N - 1 || cy + d.h > N - 1) return false;
      const rows = d.h + (d.front ? 1 : 0), P = this.players[p];
      for (let y = 0; y < rows; y++) for (let x = 0; x < d.w; x++) {
        const i = (cy + y) * N + cx + x;
        if (!this.pass(i) || this.map.type[i] !== T.GROUND || !P.expl[i]) return false;
        if (y < d.h && (this.ore[i] || this.rsv[i])) return false;
      }
      for (const u of this.units) if (!u.fly && u.p !== p && !u.dead && u.x > cx && u.x < cx + d.w && u.y > cy && u.y < cy + d.h) return false;
      return this.nearBase(p, cx, cy, d.w, d.h);
    }
    nearBase(p, cx, cy, w, h) {
      for (const b of this.blds) {
        if (b.p !== p || b.dead || b.type === 'derrick' || b.wp) continue;
        const gx = Math.max(b.cx - (cx + w), cx - (b.cx + b.w), 0), gy = Math.max(b.cy - (cy + h), cy - (b.cy + b.h), 0);
        if (Math.max(gx, gy) <= 4) return true;
      }
      return false;
    }
    deploy(u) {
      const cx = Math.round(u.x - 1.5), cy = Math.round(u.y - 1.5);
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
        const a = cx + x, b = cy + y, i = b * N + a;
        if (a < 1 || b < 1 || a >= N - 1 || b >= N - 1 || !this.pass(i) || this.ore[i] || this.rsv[i] || this.map.type[i] !== T.GROUND) { this.emit('deny', { p: u.p, why: 'deploy' }); return false; }
      }
      u.dead = 1; u.gone = 1; this.ents.delete(u.id);
      this.addBuilding('hq', u.p, cx, cy); return true;
    }
    has(p, type) { for (const b of this.blds) if (b.p === p && b.type === type && !b.dead && b.up >= 1) return true; return false; }
    count(p, type) { let n = 0; for (const e of (U[type] ? this.units : this.blds)) if (e.p === p && e.type === type && !e.dead) n++; return n; }
    allowed(p, type) { const d = U[type] || B[type]; return d.req.every(r => this.has(p, r)) && !(d.max && this.count(p, type) >= d.max); }
    enqueue(P, type) {
      const d = U[type] || B[type]; if (!d || !d.q || !this.allowed(P.id, type)) return;
      if (B[type]) { if (!P.q[d.q]) P.q[d.q] = { type, prog: 0, paid: 0, ready: false }; return; }
      const q = P.q[d.q]; if (q.length < 30) q.push({ type, prog: 0, paid: 0 });
    }
    dequeue(P, type) {
      const d = U[type] || B[type]; if (!d || !d.q) return;
      if (B[type]) { const q = P.q[d.q]; if (q && q.type === type) { P.credits += q.paid; P.q[d.q] = null; } return; }
      const q = P.q[d.q]; for (let i = q.length - 1; i >= 0; i--) if (q[i].type === type) { P.credits += q[i].paid; q.splice(i, 1); return; }
    }
    produce(P) {
      const slow = P.low ? Math.max(0.4, P.supply / P.drain) : 1;
      const advance = (it, d, n) => {
        const k = Math.min(1 - it.prog, DT / d.time * slow * P.rate * (1 + 0.4 * Math.min(3, n - 1)));
        const due = Math.min(d.cost - it.paid, Math.ceil(d.cost * (it.prog + k)) - it.paid);
        it.wait = due > P.credits;
        if (it.wait) return false;
        P.credits -= due; it.paid += due; P.stat.spent += due; it.prog += k;
        return it.prog >= 0.99999;
      };
      for (const k of ['bld', 'def']) {
        const it = P.q[k]; if (!it || it.ready) continue;
        if (!this.has(P.id, 'hq')) { P.credits += it.paid; P.q[k] = null; continue; }
        if (advance(it, B[it.type], this.count(P.id, 'hq'))) { it.ready = true; this.emit('ready', { p: P.id, type: it.type }); }
      }
      for (const [k, home] of [['inf', 'barracks'], ['veh', 'factory'], ['air', 'airpad']]) {
        const q = P.q[k]; if (!q.length) continue;
        const from = this.blds.filter(b => b.p === P.id && b.type === home && !b.dead && b.up >= 1);
        if (!from.length || !this.allowed(P.id, q[0].type)) { if (!from.length) { for (const it of q) P.credits += it.paid; q.length = 0; } else { P.credits += q[0].paid; q.shift(); } continue; }
        if (!advance(q[0], U[q[0].type], from.length)) continue;
        const it = q.shift(), b = from.find(f => f.prime) || from[0];
        const u = this.addUnit(it.type, P.id, b.x, k === 'air' ? b.y : b.cy + b.h - 0.4, Math.PI / 2);
        P.stat.built++;
        if (k !== 'air') u.out = { x: b.x + (this.rnd() - 0.5) * 0.3, y: b.cy + b.h + 0.75 };
        const r = b.rally;
        if (u.type === 'harvester') this.order(u, { t: 'harvest' });
        else {
          const tx = r ? r.x : b.x + (this.rnd() - 0.5) * 4, ty = r ? r.y : b.cy + b.h + 2.5 + this.rnd() * 1.5;
          this.order(u, { t: 'move', x: Math.min(N - 1, Math.max(1, tx)), y: Math.min(N - 1, Math.max(1, ty)) });
        }
        this.emit('unit', { p: P.id, type: u.type, id: u.id, x: u.x, y: u.y });
      }
    }
    power() {
      for (const P of this.players) {
        let s = 0, d = 0, radar = false;
        for (const b of this.blds) if (b.p === P.id && !b.dead) { const w = B[b.type].power; if (w > 0) s += Math.round(w * (0.5 + 0.5 * b.hp / b.max)); else d -= w; if (b.type === 'radar' && b.up >= 1) radar = true; }
        const was = P.low; P.supply = s; P.drain = d; P.low = d > s; P.radar = radar && !P.low;
        if (P.low && !was) this.emit('low', { p: P.id });
      }
    }

    // ---------- fighting ----------
    canHit(w, t) { return t.fly ? !!w.air : !w.airOnly; }
    sees(p, e) { return this.players[p].vis[(e.y | 0) * N + (e.x | 0)] === 1; }
    gap(u, t) {
      if (t.unit) return Math.max(0, hyp(t.x - u.x, t.y - u.y) - t.r * 0.5);
      const dx = Math.max(t.cx - u.x, u.x - (t.cx + t.w), 0), dy = Math.max(t.cy - u.y, u.y - (t.cy + t.h), 0);
      return hyp(dx, dy);
    }
    reach(w, t) { return t.fly && w.airRange ? w.airRange : w.range; }
    scan(e, w, extra, blds) {
      let best = null, bs = INF; const p = e.p;
      const R = Math.max(w.range, w.airRange || 0) + extra;
      const x0 = Math.max(0, (e.x - R) | 0), x1 = Math.min(N - 1, (e.x + R) | 0), y0 = Math.max(0, (e.y - R) | 0), y1 = Math.min(N - 1, (e.y + R) | 0);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let j = this.head[y * N + x]; j >= 0; j = this.next[j]) {
        const t = this.units[j]; if (!t || t.p === p || t.dead || !this.canHit(w, t)) continue;
        const d = this.gap(e, t); if (d > this.reach(w, t) + extra || d < (w.min || 0) || !this.sees(p, t)) continue;
        const s = d + (t.w ? 0 : 3) - WARHEAD[w.head][t.armor] * 3 + t.hp / t.max;
        if (s < bs) { bs = s; best = t; }
      }
      if (w.airOnly) return best;
      for (const t of this.blds) {
        if (t.p === p || t.p < 0 || t.dead) continue;
        if (!t.wp && !blds) continue;
        if (Math.abs(t.x - e.x) > R + 3 || Math.abs(t.y - e.y) > R + 3) continue;
        const d = this.gap(e, t); if (d > w.range + extra || d < (w.min || 0) || !(t.seen >> p & 1)) continue;
        const s = d + (t.wp && t.wp !== 'sam' ? 0.5 : 7) - WARHEAD[w.head].bldg * 3;
        if (s < bs) { bs = s; best = t; }
      }
      return best;
    }
    valid(e, w, id) {
      const t = this.get(id); if (!t || t.dead || t.p === e.p || !this.canHit(w, t)) return null;
      return (t.unit ? this.sees(e.p, t) : t.seen >> e.p & 1) ? t : null;
    }
    fire(e, w, t) {
      e.cd = Math.round(w.cd * TPS * (e.rank > 1 ? 0.8 : 1)); if (w.cd < 0.3) e.cd = Math.max(4, e.cd);
      const dmg = w.dmg * (1 + e.rank * 0.2), kind = e.unit ? e.w : e.wp;
      e.shot = this.tick;
      this.emit('fire', { id: e.id, k: kind, x: e.x, y: e.y, a: e.unit ? (U[e.type].turret ? e.ta : e.a) : e.ta, tx: t.x, ty: t.y, tair: t.fly, tb: !t.unit });
      if (!w.v) { this.hurt(t, dmg, w.head, e); return; }
      const l = hyp(t.x - e.x, t.y - e.y);
      this.shots.push({ k: kind, p: e.p, by: e.id, x: e.x, y: e.y, px: e.x, py: e.y, sx: e.x, sy: e.y, id: t.id, tx: t.x, ty: t.y, dmg, w, l, born: this.tick, air: e.fly, tair: t.fly });
    }
    fly() {
      for (const s of this.shots) {
        if (s.k === 'nuke') {
          if (this.tick < s.at) continue;
          s.dead = 1; this.emit('nuke', { x: s.tx, y: s.ty });
          for (const e of this.units.concat(this.blds)) { const d = this.gap({ x: s.tx, y: s.ty }, e); if (d < 6 && !e.dead) this.hurt(e, 1700 * (1 - d / 7), 'none', this.players[s.p]); }
          continue;
        }
        const t = this.get(s.id);
        if (!s.w.splash && t && !t.dead) { s.tx = t.x; s.ty = t.y; }
        const dx = s.tx - s.x, dy = s.ty - s.y, l = hyp(dx, dy), v = s.w.v * DT;
        if (l > v + 0.1 && this.tick - s.born < 200) { s.x += dx / l * v; s.y += dy / l * v; continue; }
        s.dead = 1; s.x = s.tx; s.y = s.ty;
        const by = this.get(s.by) || this.players[s.p];
        this.emit('hit', { k: s.k, x: s.tx, y: s.ty, air: t && t.fly, b: t && !t.unit });
        if (s.w.splash) {
          for (const e of this.units.concat(this.blds)) {
            if (e.dead || e.fly) continue; const d = this.gap({ x: s.tx, y: s.ty }, e);
            if (d < s.w.splash) this.hurt(e, s.dmg * (1 - 0.6 * d / s.w.splash) * (e.p === s.p ? 0.4 : 1), s.w.head, by);
          }
        } else if (t && !t.dead) this.hurt(t, s.dmg, s.w.head, by);
      }
      this.shots = this.shots.filter(s => !s.dead);
    }
    hurt(t, dmg, head, by) {
      if (t.dead) return;
      const m = head === 'none' ? 1 : WARHEAD[head][t.armor];
      t.hp -= dmg * m * (1 - t.rank * 0.15);
      const bp = by ? (by.p !== undefined ? by.p : by.id) : -1;
      if (t.p >= 0 && bp !== t.p) {
        if (this.tick - t.hit > 40) this.emit('attacked', { p: t.p, x: t.x, y: t.y, id: t.id, unit: t.unit, type: t.type });
        t.hit = this.tick; t.foe = by && by.x !== undefined ? by.id : 0;
        const br = this.players[t.p].brain; if (br && by && by.x !== undefined) br.alarm(t, by);
      }
      if (!t.unit && t.type === 'power' && this.tick % 10 === 0) this.power();
      if (t.hp <= 0) this.kill(t, by);
    }
    kill(t, by) {
      if (t.dead) return; t.dead = 1;
      const d = U[t.type] || B[t.type], bp = by ? (by.p !== undefined ? by.p : by.id) : -1;
      if (t.p >= 0) this.players[t.p].stat.lost++;
      if (bp >= 0 && bp !== t.p) {
        this.players[bp].stat[t.unit ? 'killed' : 'razed']++;
        if (by.unit && !by.dead) {
          by.xp += d.cost; const need = U[by.type].cost * 2.5, r = by.xp >= need * 2.4 ? 2 : by.xp >= need ? 1 : 0;
          if (r > by.rank) { by.rank = r; this.emit('rank', { p: by.p, id: by.id, x: by.x, y: by.y, r }); }
        }
      }
      if (t.unit) this.emit('die', { type: t.type, p: t.p, x: t.x, y: t.y, a: t.a, fly: t.fly, flat: t.flat });
      else { this.emit('bdie', { type: t.type, p: t.p, x: t.x, y: t.y, w: t.w, h: t.h }); this.raze(t); }
    }
    raze(b) { // take a building off the map
      b.dead = 1;
      for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) this.occ[(b.cy + y) * N + b.cx + x] = 0;
      this.reserve(); this.ver++; this.power();
    }
    launch(P, x, y) {
      if (P.sup < SUPER_TIME * TPS || !this.has(P.id, 'silo')) return;
      P.sup = 0;
      const b = this.blds.find(q => q.p === P.id && q.type === 'silo' && !q.dead);
      this.shots.push({ k: 'nuke', p: P.id, x: b.x, y: b.y, px: b.x, py: b.y, sx: b.x, sy: b.y, tx: x, ty: y, born: this.tick, at: this.tick + 7 * TPS });
      this.emit('launch', { p: P.id, x: b.x, y: b.y, tx: x, ty: y });
    }

    // ---------- per-entity thinking ----------
    engage(u, w, t, chase) {
      const d = this.gap(u, t), D = U[u.type], R = this.reach(w, t);
      const turret = D.turret, aim = G.num.atan2(t.y - u.y, t.x - u.x);
      if (d <= R && d >= (w.min || 0)) {
        if (chase) u.goal = null;
        let ok;
        if (turret) { u.ta = turnTo(u.ta, aim, turret * DT); ok = Math.abs(wrap(aim - u.ta)) < 0.15; }
        else if (!u.goal || u.fly) { u.a = turnTo(u.a, aim, (D.turn || 14) * DT); ok = Math.abs(wrap(aim - u.a)) < 0.15; }
        if (ok && u.cd <= 0) this.fire(u, w, t);
        return true;
      }
      if (chase) {
        if (d < (w.min || 0)) { // too close: back off
          if (!u.goal) { const l = hyp(u.x - t.x, u.y - t.y) || 1; this.go(u, Math.min(N - 1, Math.max(1, u.x + (u.x - t.x) / l * 4)), Math.min(N - 1, Math.max(1, u.y + (u.y - t.y) / l * 4))); }
        } else if (!u.goal || (this.tick + u.id) % 15 === 0) {
          if (t.unit) this.go(u, t.x, t.y); else this.goBuilding(u, t);
        }
      }
      return false;
    }
    unit(u) {
      const D = U[u.type], o = u.ord;
      if (u.cd > 0) u.cd--;
      if (u.rank > 1 && u.hp < u.max && this.tick % 10 === 0) u.hp = Math.min(u.max, u.hp + u.max * 0.006);
      if (u.out) { u.goal = u.goal || { x: u.out.x, y: u.out.y, k: 0 }; this.drive(u); return; }
      if (u.type === 'harvester') { this.harvest(u); if (D.turret) u.ta = u.a; this.drive(u); return; }
      if (o.t === 'enter') {
        const b = this.get(o.id);
        if (!b || b.dead || b.unit) this.order(u, { t: 'idle' });
        else if (this.gap(u, b) < 0.45) { this.enter(u, b); return; }
        else if (!u.goal) this.goBuilding(u, b);
      }
      const w = u.w && W[u.w];
      if (w) {
        const look = (this.tick + u.id) % 8 === 0;
        if (o.t === 'attack') {
          const t = this.get(o.id);
          if (!t || t.dead || t.p === u.p) this.order(u, { t: 'idle' });
          else { u.tgt = t.id; this.engage(u, w, t, true); }
        } else {
          let t = u.tgt ? this.valid(u, w, u.tgt) : null;
          if (!t && u.tgt) { u.tgt = 0; if (o.t === 'idle' && u.goal && !u.back) u.goal = null; }
          if (o.t === 'move') {
            if (u.goal) { // shoot on the move if there is a turret
              if (D.turret) {
                if (look && !t) t = this.scan(u, w, 0, false);
                if (t && this.gap(u, t) > this.reach(w, t)) t = null;
                u.tgt = t ? t.id : 0; if (t) this.engage(u, w, t, false);
              }
            } else { this.order(u, { t: 'idle' }); }
          } else {
            const am = o.t === 'amove';
            if (look && (!t || (!t.unit && !t.wp))) { const s = this.scan(u, w, am ? 2 : u.fly ? 1 : 1.5, am); if (s && (!t || s.unit || s.wp)) t = s; }
            if (!t && !am && u.foe && this.tick - u.hit < 30) { const f = this.valid(u, w, u.foe); if (f && this.gap(u, f) < D.sight + 4) t = f; u.foe = 0; }
            if (t) {
              u.tgt = t.id;
              const leash = hyp(u.x - u.ax, u.y - u.ay);
              if (this.gap(u, t) > this.reach(w, t) + (am ? 4 : 5) || (!am && leash > 7)) { u.tgt = 0; u.goal = null; if (!am) this.go(u, u.ax, u.ay); }
              else this.engage(u, w, t, true);
              if (am) { u.ax = u.x; u.ay = u.y; }
            } else if (am) {
              if (!u.goal) {
                if (hyp(u.x - o.x, u.y - o.y) < 2.5 || u.gave > 3) { u.gave = 0; this.order(u, { t: 'idle' }); }
                else { u.gave = (u.gave || 0) + 1; this.go(u, o.x, o.y, o.fx, o.fy); }
              } else if (u.sp > 0.03) u.gave = 0;
            }
          }
        }
      } else if (o.t === 'move' && !u.goal) this.order(u, { t: 'idle' });
      else if (o.t === 'amove' && !u.goal) this.order(u, { t: 'idle' });
      if (!u.goal && !u.fly && !this.passAt(u.x, u.y)) { // a building went up on top of us
        const c = this.nearest(u.x, u.y, 0); if (c >= 0) this.shift(u, Math.sign(c % N + 0.5 - u.x) * Math.min(D.speed * DT, Math.abs(c % N + 0.5 - u.x)), Math.sign(((c / N) | 0) + 0.5 - u.y) * Math.min(D.speed * DT, Math.abs(((c / N) | 0) + 0.5 - u.y)));
      }
      this.drive(u);
      if (D.turret && !u.tgt) u.ta = turnTo(u.ta, u.a, D.turret * 0.6 * DT);
      if (!D.turret) u.ta = u.a;
    }
    enter(u, b) {
      u.dead = 1; u.gone = 1;
      if (b.p === u.p) { b.hp = b.max; this.power(); this.emit('fixed', { p: u.p, x: b.x, y: b.y }); return; }
      const old = b.p; b.p = u.p; b.rally = null; b.prime = false; b.fix = false; b.tgt = 0; b.seen |= 1 << u.p;
      if (b.type === 'derrick') this.players[u.p].credits += 500;
      this.power(); this.emit('capture', { p: u.p, old, type: b.type, x: b.x, y: b.y });
    }
    harvest(u) {
      if (u.ord.t !== 'harvest') { if (!u.goal && u.ord.t !== 'idle') u.ord = { t: 'idle' }; u.ghost = 0; return; }
      const refs = () => { let b = null, bd = INF; for (const r of this.blds) if (r.p === u.p && r.type === 'refinery' && !r.dead && r.up >= 1) { const d = hyp(r.x - u.x, r.y - u.y) + (r.dock && r.dock !== u.id ? 6 : 0); if (d < bd) { bd = d; b = r; } } return b; };
      switch (u.hs) {
        case 'seek': {
          u.ghost = 0;
          if (u.cargo >= LOAD) { u.hs = 'back'; break; }
          if ((this.tick + u.id) % 5) break;
          const reg = this.regionOf(u); let fx = u.x, fy = u.y;
          if (u.near !== undefined && u.near >= 0) { fx = u.near % N + 0.5; fy = ((u.near / N) | 0) + 0.5; }
          else { const r = refs(); if (r && u.cargo < 100) { fx = (u.x + r.x) / 2; fy = (u.y + r.y) / 2; } }
          const taken = new Set(); for (const o of this.units) if (o !== u && o.type === 'harvester' && o.cell >= 0) taken.add(o.cell);
          let bi = -1, bd = INF;
          for (const i of this.oreCells) {
            if (this.ore[i] < 50 || taken.has(i) || this.region[i] !== reg || this.occ[i]) continue;
            if (u.near === undefined && !this.players[u.p].expl[i] && !this.players[u.p].ai) continue;
            const d = hyp(i % N + 0.5 - fx, ((i / N) | 0) + 0.5 - fy) + hyp(i % N + 0.5 - u.x, ((i / N) | 0) + 0.5 - u.y) * 0.3 - (this.gem[i] ? 3 : 0);
            if (d < bd) { bd = d; bi = i; }
          }
          u.near = undefined;
          if (bi < 0) { if (u.cargo > 0) u.hs = 'back'; break; }
          u.cell = bi; this.go(u, bi % N + 0.5, ((bi / N) | 0) + 0.5); u.hs = 'go'; break;
        }
        case 'go':
          if (u.cell < 0 || this.ore[u.cell] < 50) { u.hs = 'seek'; u.cell = -1; break; }
          if (!u.goal) { const d = hyp(u.cell % N + 0.5 - u.x, ((u.cell / N) | 0) + 0.5 - u.y); if (d < 0.9) { u.hs = 'dig'; u.dig = 0; } else { u.hs = 'seek'; u.cell = -1; } }
          break;
        case 'dig':
          if (++u.dig % 10) break;
          { const got = Math.min(50, this.ore[u.cell]); this.ore[u.cell] -= got; this.oreVer++; u.cargo += got * (this.gem[u.cell] ? 2 : 1); }
          if (u.cargo >= LOAD) { u.cargo = LOAD; u.hs = 'back'; u.cell = -1; } else if (this.ore[u.cell] < 50) { u.hs = 'seek'; u.cell = -1; }
          break;
        case 'back': {
          let r = this.get(u.ref); if (!r || r.dead || r.p !== u.p || r.type !== 'refinery') { r = refs(); u.ref = r ? r.id : 0; }
          if (!r) break;
          const dx = r.x, dy = r.cy + r.h + 0.55;
          if (r.dock && r.dock !== u.id) { const o = this.get(r.dock); if (!o || o.dead || o.ref !== r.id) r.dock = 0; }
          const d = hyp(dx - u.x, dy - u.y);
          if (d < 3.5) {
            u.ghost = 1;
            if (!r.dock || r.dock === u.id) {
              r.dock = u.id;
              if (d < 0.25) { u.hs = 'unload'; u.goal = null; break; }
              if (!u.goal || u.goal.x !== dx) this.go(u, dx, dy);
            } else { if (d < 2.2) u.goal = null; if ((this.tick + u.id) % 60 === 0) u.ref = 0; }
          } else { u.ghost = 0; if (!u.goal) this.go(u, dx, dy); }
          break;
        }
        case 'unload': {
          u.ghost = 1; u.a = turnTo(u.a, Math.PI / 2, 4 * DT);
          const k = Math.min(u.cargo, 20); u.cargo -= k; const P = this.players[u.p], v = Math.round(k * P.income); P.credits += v; P.stat.mined += v;
          if (u.cargo <= 0) { const r = this.get(u.ref); if (r && r.dock === u.id) r.dock = 0; u.ref = 0; u.hs = 'seek'; u.cell = -1; }
          break;
        }
        default: u.hs = 'seek';
      }
    }
    building(b) {
      const D = B[b.type];
      if (b.up < 1) { b.up += DT / 1.6; if (b.up >= 1) { b.up = 1; this.power(); this.emit('built', { p: b.p, type: b.type, x: b.x, y: b.y, id: b.id }); } return; }
      if (b.fix && this.tick % 4 === 0) {
        const P = this.players[b.p], hp = b.max * 0.008, c = Math.max(1, Math.round(D.cost * 0.008 * 0.35));
        if (P.credits >= c) { P.credits -= c; b.hp = Math.min(b.max, b.hp + hp); if (b.hp >= b.max) { b.fix = false; this.power(); } }
      }
      if (b.type === 'derrick' && b.p >= 0 && this.tick % 40 === 0) { this.players[b.p].credits += 20; this.players[b.p].stat.mined += 20; }
      if (b.type === 'silo') { const P = this.players[b.p]; if (!P.low && P.sup < SUPER_TIME * TPS) { P.sup++; if (P.sup === SUPER_TIME * TPS) this.emit('superready', { p: b.p }); } }
      if (!b.wp || b.p < 0) return;
      const w = W[b.wp]; if (b.cd > 0) b.cd--;
      b.off = b.wp !== 'bunker' && this.players[b.p].low; if (b.off && b.wp !== 'turret') return;
      let t = b.tgt ? this.valid(b, w, b.tgt) : null;
      if (t && this.gap(b, t) > this.reach(w, t)) t = null;
      if (!t && (this.tick + b.id) % 6 === 0) t = this.scan(b, w, 0, false);
      b.tgt = t ? t.id : 0; if (!t) return;
      const aim = G.num.atan2(t.y - b.y, t.x - b.x);
      if (D.turret) b.ta = turnTo(b.ta, aim, D.turret * DT * (b.off ? 0.4 : 1)); else b.ta = aim;
      if (b.cd <= 0 && Math.abs(wrap(aim - b.ta)) < 0.15) { this.fire(b, w, t); if (b.off) b.cd *= 2; }
    }

    // ---------- upkeep ----------
    sweep() {
      let d = false;
      for (const u of this.units) if (u.dead) { d = true; this.ents.delete(u.id); if (u.ref) { const r = this.get(u.ref); if (r && r.dock === u.id) r.dock = 0; } }
      if (d) { this.units = this.units.filter(u => !u.dead); this.hash(); }
      d = false; for (const b of this.blds) if (b.dead) { d = true; this.ents.delete(b.id); }
      if (d) this.blds = this.blds.filter(b => !b.dead);
    }
    sight() {
      for (const P of this.players) {
        P.vis.fill(0);
        const stamp = (e, r) => {
          const cx = e.x | 0, cy = e.y | 0;
          for (const [dx, dy] of disc(r)) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < N && y < N) { const i = y * N + x; P.vis[i] = 1; P.expl[i] = 1; } }
        };
        for (const u of this.units) if (u.p === P.id) stamp(u, U[u.type].sight);
        for (const b of this.blds) if (b.p === P.id) stamp(b, B[b.type].sight + (b.w > 1 ? 1 : 0));
        for (const b of this.blds) if (!(b.seen >> P.id & 1)) { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (P.vis[(b.cy + y) * N + b.cx + x]) b.seen |= 1 << P.id; }
      }
    }
    growOre() { for (const i of this.oreCells) if (!this.occ[i] && this.ore[i] < this.oreMax[i]) this.ore[i] = Math.min(this.oreMax[i], this.ore[i] + 14); this.oreVer++; }
    judge() {
      if (this.over) return;
      for (const P of this.players) if (P.alive) {
        const ok = this.blds.some(b => b.p === P.id && b.type !== 'derrick') || this.units.some(u => u.p === P.id && u.type === 'mcv');
        if (!ok) { P.alive = false; for (const u of this.units) if (u.p === P.id) { u.hp = 0; this.kill(u, null); } this.emit('defeat', { p: P.id }); }
      }
      const left = this.players.filter(p => p.alive);
      if (left.length <= 1) { this.over = { winner: left.length ? left[0].id : -1, tick: this.tick }; this.emit('over', this.over); }
    }
    // cheap fingerprint, for checking that two runs stayed identical
    sum() {
      let h = this.tick; const mix = v => { h = (Math.imul(h ^ (v | 0), 16777619) + 12345) | 0; };
      for (const u of this.units) { mix(u.id); mix(u.x * 1000); mix(u.y * 1000); mix(u.hp * 10); }
      for (const b of this.blds) { mix(b.id); mix(b.hp * 10); mix(b.p); } for (const p of this.players) mix(p.credits);
      return h;
    }
  }
  G.Sim = Sim; G.simUtil = { hyp, wrap, turnTo };
})(globalThis.G = globalThis.G || {});
