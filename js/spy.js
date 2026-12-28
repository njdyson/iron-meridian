// Spies: who sees through them, and what they bring back. The numbers are in SPY in data.js. Part of the Sim, so the rules of sim.js apply.
(function (G) {
  const { TPS, B, PLANTS, SPY } = G.data;

  Object.assign(G.Sim.prototype, {
    // Does player p take t for one of their own? Nothing p owns will shoot at it then, and the page shows p a rifleman in p's own colour.
    hid(p, t) { return t.type === 'spy' && t.bare <= this.tick && this.foe(p, t.p); },
    expose(u) { if (u.bare <= this.tick) this.emit('spotted', { p: u.p, x: u.x, y: u.y, id: u.id }); u.bare = this.tick + SPY.bare * TPS; },
    watchSpies() {
      for (const P of this.players) if (P.dark === this.tick - this.tick % 5 && P.dark) this.power(); // the lights come back on
      if (!this.truce) for (const u of this.units) if (u.type === 'spy' && !u.dead) {
        const spots = (e, r) => r && this.foe(u.p, e.p) && !e.dead && this.gap(u, e) < r;
        if (this.units.some(e => spots(e, SPY.see[e.type] || (e.w && !e.fly ? SPY.near : 0))) || this.blds.some(b => b.up >= 1 && spots(b, SPY.see[b.type]))) this.expose(u);
      }
    },

    // What a spy of player p would get from building b: { k, what }, or null if there is nothing in it.
    // k: plan (what: the plant whose plans they are), vets (inf, veh or air), cash, dark, peek, silo or drone
    loot(p, b) {
      if (!b || b.unit || b.dead || b.up < 1 || b.p < 0 || !this.foe(p, b.p)) return null; const P = this.players[p], Q = this.players[b.p], cash = n => { const v = Math.min(n, Math.floor(Q.credits / 2)); return v > 0 ? { k: 'cash', what: v } : null; };
      if (B[b.type].power > 0) return { k: 'dark', what: SPY.dark }; if (b.type === 'radar') return { k: 'peek', what: SPY.peek }; if (b.type === 'refinery') return cash(SPY.cash);
      if (b.type === 'silo') return b.arms || b.mis ? { k: 'silo', what: b.arms ? 1 : 0 } : null;
      if (b.type === 'drones') return b.aloft || b.set || b.uav ? { k: 'drone', what: b.aloft ? 2 : b.set } : null; // 2: the one in the air, 1: one that is ready, 0: one being built
      if (PLANTS[b.type]) return P.plans.includes(b.type) || this.count(p, b.type) ? cash(SPY.cash / 2) : { k: 'plan', what: b.type };
      const v = SPY.vets[b.type]; return v === undefined ? null : v && !P.vets[v] ? { k: 'vets', what: v } : cash(SPY.cash / 2);
    },
    canSpy(p, b) { return !!this.loot(p, b); },
    infiltrate(u, b) {
      const l = this.loot(u.p, b), P = this.players[u.p], Q = this.players[b.p];
      switch (l.k) {
        case 'plan': P.plans.push(l.what); break;
        case 'vets': P.vets[l.what] = 1; break;
        case 'cash': Q.credits -= l.what; P.credits += l.what; break;
        case 'dark': Q.dark = this.tick - this.tick % 5 + l.what * TPS; this.power(); break;
        case 'peek': P.peek[b.p] = this.tick + l.what * TPS; break;
        case 'silo': if (b.arms) b.arms--; else { b.mis = null; b.want = 0; } break; // a finished missile, or else the one in the works
        case 'drone': if (b.aloft) this.comeDown(b, true); else { b.set = 0; b.uav = null; } break;
      }
      b.seen |= P.mates; this.emit('spied', { p: u.p, old: b.p, type: b.type, x: b.x, y: b.y, k: l.k, what: l.what });
    },
    // One bit for each player whose units and buildings P sees through: allies, and anyone whose radar an ally has tapped
    eyes(P) { let m = P.mates; for (const q of this.players) if (P.mates >> q.id & 1) q.peek.forEach((t, i) => { if (t > this.tick) m |= 1 << i; }); return m; },
  });
})(globalThis.G = globalThis.G || {});
