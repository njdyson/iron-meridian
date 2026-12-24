// Teleporters: two of a player's own make a pair, and whoever walks up to one comes out at the other. The numbers are in GATE in data.js.
// Part of the Sim, so the rules of sim.js apply.
(function (G) {
  const { TPS, U, ORE, GATE } = G.data, { N } = G.map, hyp = (a, b) => Math.sqrt(a * a + b * b);

  Object.assign(G.Sim.prototype, {
    // Why teleporter b doesn't work now: build (still going up), stun, power, or pair (no second one that is finished). '' if it does
    noWarp(b) {
      if (b.up < 1) return 'build'; if (b.stun > this.tick) return 'stun'; if (this.players[b.p].low) return 'power';
      return this.exitOf(b) ? '' : 'pair';
    },
    exitOf(b) { return this.blds.find(o => o !== b && o.type === 'gate' && o.p === b.p && !o.dead && o.up >= 1 && o.stun <= this.tick) || null; },
    canWarp(u, b) { return !!u && !!b && u.unit === 1 && !u.dead && !u.in && !u.fly && !b.unit && !b.dead && b.type === 'gate' && this.ally(u.p, b.p); },

    // Can player p put a teleporter here, away from the base? Only once another stands, where someone of theirs on the ground is close by,
    // and never near an enemy building they know of: it brings an army to the front, not into the middle of a base
    outpost(p, cx, cy, w, h) {
      if (!this.has(p, 'gate')) return false; const at = { x: cx + w / 2, y: cy + h / 2 }, P = this.players[p];
      if (!this.within(p, at.x, at.y) || !this.units.some(u => u.p === p && !u.dead && !u.fly && hyp(u.x - at.x, u.y - at.y) < GATE.near)) return false;
      return !this.blds.some(b => !b.dead && this.foe(p, b.p) && b.seen & P.mates && this.gap(at, b) < GATE.clear);
    },

    // On the way to teleporter o.id, or waiting for a turn at it
    warping(u, o) {
      const b = this.get(o.id), done = () => this.order(u, { t: ORE[u.type] ? 'harvest' : 'idle' }); if (!this.canWarp(u, b) || this.noWarp(b)) { done(); return; }
      if (this.gap(u, b) > GATE.r + u.r) { if (!u.goal) { if ((o.tries = (o.tries || 0) + 1) > 12) done(); else this.goBuilding(u, b); } return; }
      const e = this.exitOf(b); u.goal = null; if (b.warm > this.tick || e.warm > this.tick) return;
      const i = this.nearest(e.x, e.y, 0, u.hov); if (i < 0 || hyp(i % N + 0.5 - e.x, (i / N | 0) + 0.5 - e.y) > 4) { done(); return; } // walled in on the other side
      const reg = (u.hov ? this.regionH : this.region)[i], a = e.turn++ * 2.4, c = G.num.cos(a), s = G.num.sin(a), at = r => { const j = this.nearest(e.x + c * r, e.y + s * r, reg, u.hov); return { x: j % N + 0.5, y: (j / N | 0) + 0.5 }; };
      const from = { x: u.x, y: u.y }, to = at(1.8), on = at(2.6 + e.turn % 4 * 0.9); done();
      u.x = u.px = to.x; u.y = u.py = to.y; u.a = u.pa = u.ta = u.pt = a % (2 * Math.PI) > Math.PI ? a % (2 * Math.PI) - 2 * Math.PI : a % (2 * Math.PI); u.sp = 0; u.wp = null; u.out = null; u.ax = u.x; u.ay = u.y;
      if (!ORE[u.type]) this.go(u, on.x, on.y); // out of the way of the next one
      b.warm = e.warm = this.tick + Math.round((u.armor === 'inf' ? GATE.foot : GATE.car) * TPS); this.hash();
      this.emit('warp', { p: u.p, id: u.id, x: from.x, y: from.y, tx: u.x, ty: u.y, a: b.id, b: e.id });
    },
  });
})(globalThis.G = globalThis.G || {});
