// Computer opponent. It plays by the player's rules: same prices, same
// prerequisites, and it only aims at things its own units can see.
(function (G) {
  const { TPS, U, B, DIFF, SUPER_TIME, W } = G.data;
  const { N } = G.map;
  const hyp = (a, b) => Math.sqrt(a * a + b * b);

  class AI {
    constructor(sim, P) {
      this.s = sim; this.P = P; this.d = DIFF[P.ai];
      this.next = this.d.first * TPS; this.size = this.d.wave; this.wave = new Set(); this.waves = 0; this.al = null; this.fail = 0;
    }
    get home() { const s = this.s.map.starts[this.P.id], hq = this.s.blds.find(b => b.p === this.P.id && b.type === 'hq'); return hq || { x: s.x, y: s.y }; }
    n(t) { return this.s.count(this.P.id, t); }
    cmd(c) { this.s.exec(this.P.id, c); }

    think() {
      const s = this.s, k = s.tick + this.P.id * 7;
      if (k % 15 === 0) { this.build(); this.train(); }
      if (k % 20 === 0) this.fight();
      if (k % 60 === 0) this.chores();
    }

    build() {
      const { s, P, d } = this, q = P.q, sec = s.tick / TPS;
      if (q.bld && q.bld.ready) this.place('bld');
      if (q.def && q.def.ready) this.place('def');
      if (!q.bld) { const t = this.want(sec); if (t) this.cmd({ t: 'build', type: t }); }
      if (!q.def && this.n('refinery') && this.n('factory')) {
        const have = this.n('bunker') + this.n('turret') + this.n('arc') + this.n('sam');
        const air = s.units.some(u => u.fly && u.p !== P.id && u.p >= 0);
        const spare = P.supply - P.drain;
        if (air && this.n('sam') < Math.min(3, d.def / 3) && s.allowed(P.id, 'sam')) this.cmd({ t: 'build', type: 'sam' });
        else if (d.tier > 1 && P.credits > 5500 && s.allowed(P.id, 'silo') && spare > 130) this.cmd({ t: 'build', type: 'silo' });
        else if (have < Math.min(d.def, sec / (d.def > 5 ? 60 : 130)) && P.credits > 900) {
          const t = d.tier > 1 && s.allowed(P.id, 'arc') && spare > 90 && s.rnd() < 0.5 ? 'arc' : s.rnd() < 0.5 ? 'bunker' : 'turret';
          if (t === 'bunker' || spare > 20) this.cmd({ t: 'build', type: t });
        }
      }
    }
    want(sec) {
      const { P, d, s } = this, n = t => this.n(t), spare = P.supply - P.drain;
      if (!n('hq')) return null;
      if (!n('power')) return 'power';
      if (!n('refinery')) return 'refinery';
      if (!n('barracks')) return 'barracks';
      if (spare < 45) return 'power';
      if (!n('factory')) return 'factory';
      if (n('refinery') < Math.min(2, d.ref) && sec > 100) return 'refinery';
      if (!n('radar') && sec > 150) return spare < 60 ? 'power' : 'radar';
      if (d.tier > 1) {
        if (!n('lab') && sec > 330 && P.credits > 1200) return spare < 90 ? 'power' : 'lab';
        if (!n('airpad') && sec > 400 && P.credits > 1200) return 'airpad';
        if (n('refinery') < d.ref && sec > 300) return 'refinery';
        if (n('lab') && !n('silo') && spare < 150) return 'power';
      }
      if (P.credits > 3500 && n('factory') < 2) return 'factory';
      if (P.credits > 5000 && n('barracks') < 2) return 'barracks';
      if (spare < 100 && P.credits > 2500) return 'power';
      return null;
    }
    place(k) {
      const { s, P } = this, type = P.q[k].type, D = B[type], h = this.home, foe = s.map.starts[1 - P.id] || s.map.starts[0];
      const fx = foe.x - h.x, fy = foe.y - h.y, fl = hyp(fx, fy) || 1;
      let best = null, bs = 1e9;
      const ore = type === 'refinery' ? this.oreSpot() : null;
      const own = s.blds.filter(b => b.p === P.id && !b.dead && b.type !== 'derrick');
      for (let y = Math.max(2, (h.y | 0) - 20); y < Math.min(N - 4, h.y + 20); y++) for (let x = Math.max(2, (h.x | 0) - 20); x < Math.min(N - 4, h.x + 20); x++) {
        const cx = x + D.w / 2, cy = y + D.h / 2; let sc;
        const dh = hyp(cx - h.x, cy - h.y);
        if (D.w1) {
          const f = ((cx - h.x) * fx + (cy - h.y) * fy) / fl; sc = -f + Math.abs(dh - 8) * 0.5;
          for (const b of own) if (b.wp) { const q = hyp(b.x - cx, b.y - cy); if (q < 4.5) sc += (4.5 - q) * 3; }
        } else sc = ore ? hyp(cx - ore.x, cy - ore.y) + dh * 0.3 : dh;
        sc += ((x * 7 + y * 13) % 5) * 0.12;
        if (sc >= bs) continue;
        if (!s.canPlace(P.id, type, x, y)) continue;
        // leave lanes between buildings so vehicles can get through
        let tight = false;
        for (const b of own) { const gx = Math.max(b.cx - (x + D.w), x - (b.cx + b.w)), gy = Math.max(b.cy - (y + D.h), y - (b.cy + b.h)); if (Math.max(gx, gy) < (B[b.type].front || D.front ? 2 : 1)) { tight = true; break; } }
        if (tight) continue;
        bs = sc; best = { x, y };
      }
      if (best) { this.cmd({ t: 'place', type, x: best.x, y: best.y }); this.fail = 0; } else if (++this.fail > 20) { this.fail = 0; this.cmd({ t: 'cancel', type }); }
    }
    oreSpot() {
      const s = this.s, h = this.home, own = s.blds.filter(b => b.p === this.P.id && b.type === 'refinery');
      let best = h, bs = 1e9;
      for (const i of s.oreCells) { if (s.ore[i] < 200) continue; const x = i % N, y = (i / N) | 0; let d = hyp(x - h.x, y - h.y); for (const r of own) d += Math.max(0, 14 - hyp(r.x - x, r.y - y)) * 0.8; if (d < bs) { bs = d; best = { x, y }; } }
      return best;
    }

    train() {
      const { s, P, d } = this, q = P.q, id = P.id, pick = l => { let t = 0; for (const [, w] of l) t += w; let r = s.rnd() * t; for (const [k, w] of l) if ((r -= w) <= 0) return k; return l[0][0]; };
      const saving = !this.n('factory') || !this.n('refinery');
      if (q.veh.length < 1 && this.n('factory')) {
        const harv = this.n('harvester'), wantH = Math.min(d.harv, this.n('refinery') * 2);
        if (!this.n('hq') && !this.n('mcv') && s.allowed(id, 'mcv')) this.cmd({ t: 'build', type: 'mcv' });
        else if (harv < wantH && s.allowed(id, 'harvester')) this.cmd({ t: 'build', type: 'harvester' });
        else if (P.credits > 500) {
          const l = [['tank', 5], ['buggy', 1], ['flak', s.units.some(u => u.fly && u.p !== id) ? 4 : 0.7]];
          if (s.allowed(id, 'howitzer')) l.push(['howitzer', 1.2]);
          if (s.allowed(id, 'heavy')) l.push(['heavy', 4]);
          if (d.mix === 1 || s.rnd() < d.mix) this.cmd({ t: 'build', type: pick(l) });
        }
      }
      if (q.inf.length < 1 && this.n('barracks')) {
        const free = s.blds.some(b => b.type === 'derrick' && b.p !== id);
        if (free && this.n('engineer') < 1 && s.tick > 90 * TPS && P.credits > 900 && s.rnd() < 0.2) this.cmd({ t: 'build', type: 'engineer' });
        else if ((!saving || P.credits > 2600) && P.credits > 700 && this.n('rifle') + this.n('rocket') < 24 && s.rnd() < d.mix) this.cmd({ t: 'build', type: pick([['rifle', 3], ['rocket', 2]]) });
      }
      if (!q.air.length && this.n('airpad') && P.credits > 1800 && this.n('gunship') < 6 && s.rnd() < 0.4) this.cmd({ t: 'build', type: 'gunship' });
    }

    army() { return this.s.units.filter(u => u.p === this.P.id && u.w && !u.dead); }
    alarm(t, by) { if (!this.wave.has(t.id)) this.al = { x: by.x, y: by.y, at: this.s.tick }; }
    target() {
      const { s, P } = this, h = this.home; let best = null, bs = 1e9;
      const w = { refinery: -14, power: -8, hq: -4, factory: -6 };
      for (const b of s.blds) if (b.p >= 0 && b.p !== P.id && !b.dead) { const v = hyp(b.x - h.x, b.y - h.y) + (w[b.type] || 0) + s.rnd() * 12; if (v < bs) { bs = v; best = b; } }
      if (!best) for (const u of s.units) if (u.p >= 0 && u.p !== P.id) best = u;
      return best;
    }
    fight() {
      const { s, d } = this, army = this.army();
      for (const id of this.wave) if (!s.get(id)) this.wave.delete(id);
      const home = army.filter(u => !this.wave.has(u.id));
      if (this.al && s.tick - this.al.at < 100) {
        const ids = home.filter(u => u.ord.t === 'idle' || u.ord.t === 'move').map(u => u.id);
        if (ids.length) this.cmd({ t: 'amove', ids, x: this.al.x, y: this.al.y });
      } else if (this.al && s.tick - this.al.at > 240) { // stand down
        this.al = null; const g = this.muster(), ids = home.filter(u => hyp(u.x - g.x, u.y - g.y) > 8).map(u => u.id);
        if (ids.length) this.cmd({ t: 'move', ids, x: g.x, y: g.y });
      }
      if (!this.al && s.tick % 100 < 20) {
        const g = this.muster(), ids = home.filter(u => u.ord.t === 'idle' && hyp(u.x - g.x, u.y - g.y) > 8).map(u => u.id);
        if (ids.length) this.cmd({ t: 'move', ids, x: g.x, y: g.y });
      }
      if (s.tick > this.next && home.length >= this.size) {
        const go = home.slice(0, this.size + 2);
        for (const u of go) this.wave.add(u.id);
        const t = this.target(); if (t) this.cmd({ t: 'amove', ids: go.map(u => u.id), x: t.x, y: t.y });
        this.waves++; this.size = Math.min(d.maxWave, this.size + d.grow); this.next = s.tick + d.gap * TPS;
      }
      const idle = [...this.wave].map(i => s.get(i)).filter(u => u && u.ord.t === 'idle' && !u.tgt);
      if (idle.length) { const t = this.target(); if (t) this.cmd({ t: 'amove', ids: idle.map(u => u.id), x: t.x, y: t.y }); }
    }
    muster() { const h = this.home, f = this.s.map.starts[1 - this.P.id] || h, l = hyp(f.x - h.x, f.y - h.y) || 1; const r = () => (this.s.rnd() - 0.5) * 7; return { x: h.x + (f.x - h.x) / l * 10 + r(), y: h.y + (f.y - h.y) / l * 10 + r() }; }

    chores() {
      const { s, P } = this;
      for (const b of s.blds) if (b.p === P.id && !b.fix && b.hp < b.max * 0.75 && P.credits > 400) this.cmd({ t: 'repair', id: b.id });
      for (const u of s.units) if (u.p === P.id) {
        if (u.type === 'harvester' && u.ord.t === 'idle') this.cmd({ t: 'harvest', ids: [u.id] });
        if (u.type === 'engineer' && u.ord.t === 'idle') {
          let b = null, bd = 1e9; for (const q of s.blds) if (q.type === 'derrick' && q.p !== P.id) { const v = hyp(q.x - u.x, q.y - u.y) + (q.p >= 0 ? 40 : 0); if (v < bd) { bd = v; b = q; } }
          if (b) this.cmd({ t: 'enter', ids: [u.id], id: b.id });
        }
        if (u.type === 'mcv' && u.ord.t === 'idle') { if (!s.deploy(u)) this.cmd({ t: 'move', ids: [u.id], x: u.x + (s.rnd() - 0.5) * 12, y: u.y + (s.rnd() - 0.5) * 12 }); }
      }
      if (P.sup >= SUPER_TIME * TPS) {
        let best = null, bs = 0;
        for (const b of s.blds) if (b.p >= 0 && b.p !== P.id) { let v = 0; for (const c of s.blds) if (c.p === b.p && hyp(c.x - b.x, c.y - b.y) < 5) v += B[c.type].cost + 100; if (v > bs) { bs = v; best = b; } }
        if (best) this.cmd({ t: 'super', x: best.x, y: best.y });
      }
    }
  }
  G.AI = AI; void U; void W;
})(globalThis.G = globalThis.G || {});
