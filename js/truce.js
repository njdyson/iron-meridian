// The opening truce: for the first minutes each side has its own share of the map, and nothing crosses, sees or shoots over the border.
// Then the ground of the whole map is shown and it is war. Part of the Sim, so the rules of sim.js apply. The page uses G.truce too.
(function (G) {
  const { TPS } = G.data, { N } = G.map, NN = N * N;
  const TIMES = [0, 20, 30, 60], WARN = [300, 60], HALF = 1; // minutes to choose from. Seconds before the end at which players are told. HALF: half the width of the strip along the border that nobody may enter

  // On a map with two bases these are points, and with more they are cells, so their middle counts: that way the shares come out the same
  const bases = (starts, L) => { const h = starts.length > 2 ? 0.5 : 0; return L.map(p => ({ x: starts[p.start].x + h, y: starts[p.start].y + h, side: p.side })); };
  // bases: [{ x, y, side }], only those somebody starts from. All ground belongs to the side with the nearest base.
  // How far a point is from the border between the nearest base (a) and another one (b), which is a straight line
  const off = (a, b, x, y) => { const f = p => (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y), dx = a.x - b.x, dy = a.y - b.y; return (f(b) - f(a)) / (2 * Math.sqrt(dx * dx + dy * dy)); };
  const nearest = (bases, x, y) => { let a = null, bd = 1e9; for (const b of bases) { const d = (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y); if (d < bd) { bd = d; a = b; } } return a; };
  function shares(bases) { // the side each cell belongs to, or -1 on the strip
    const z = new Int8Array(NN); for (let i = 0; i < NN; i++) { const x = i % N + 0.5, y = (i / N | 0) + 0.5, a = nearest(bases, x, y); z[i] = bases.some(b => b.side !== a.side && off(a, b, x, y) < HALF) ? -1 : a.side; } return z;
  }
  function border(bases) { // the same border as straight lines [x, y, x2, y2], for pictures
    const L = []; bases.forEach((a, i) => bases.forEach((b, j) => {
      if (j <= i || a.side === b.side) return; const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, l = Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)), ux = (b.y - a.y) / l, uy = (a.x - b.x) / l; let from = null, to = null;
      for (let t = -2 * N; t <= 2 * N; t += 0.25) {
        const x = mx + ux * t, y = my + uy * t, d = (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y); if (x < 0 || y < 0 || x > N || y > N || bases.some(c => (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) < d - 0.01)) continue;
        if (!from) from = [x, y]; to = [x, y];
      } if (from && Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]) > 1) L.push([...from, ...to]);
    })); return L;
  }
  const minutes = v => TIMES.includes(v) ? v : 0; // whatever a saved setting or another player's page says

  Object.assign(G.Sim.prototype, {
    // this.truce: the tick at which it ends, or 0. this.zone: whose ground each cell is, by the lowest number of the players on that side
    swear(min) {
      if (!min) return; this.truce = Math.round(min * 60 * TPS); this.bases = bases(this.map.starts, this.players.map(P => ({ start: P.start, side: this.players.findIndex(q => P.mates >> q.id & 1) })));
      this.zone = shares(this.bases); this.lines = border(this.bases); this.shores(); this.ver++; // lines: for the page
    },
    fence() { for (let i = 0; i < NN; i++) if (this.zone[i] < 0) this.block[i] = this.blockH[i] = 1; }, // nobody drives, sails or walks onto the strip, which is too wide to slip through
    within(p, x, y) { if (!this.truce) return true; const z = x >= 0 && y >= 0 && x < N && y < N ? this.zone[(y | 0) * N + (x | 0)] : -1; return z >= 0 && this.ally(p, z); },
    // Can't player p touch this now? Anything of an enemy's, and whatever stands on the border or beyond it
    barred(p, e) {
      if (!this.truce) return false; if (this.foe(p, this.who(e))) return true; if (e.unit) return !this.within(p, e.x, e.y);
      for (let y = Math.floor(e.cy); y < e.cy + e.h; y++) for (let x = Math.floor(e.cx); x < e.cx + e.w; x++) if (!this.within(p, x, y)) return true; return false;
    },
    hem() { for (const u of this.units) if (!u.dead && !u.home && !this.within(u.p, u.x, u.y)) { u.x = u.px; u.y = u.py; if (u.fly) { u.goal = null; u.sp = 0; } } }, // a crowd can't shove anyone onto the strip, and aircraft stop at the border. Jets need room to turn, so they may swing over it: they see nothing there and can't be hit
    blind(P) { for (let i = 0; i < NN; i++) if (this.zone[i] < 0 || !this.ally(P.id, this.zone[i])) P.vis[i] = P.expl[i] = 0; },
    voters() { return this.players.filter(P => P.alive && !P.ai); }, // the people still in the battle. Computers have no say
    // Player p wants to end the truce now, or takes that back. It ends once every person wants it, so at once against computers
    vote(p, on) { const P = this.players[p]; if (!this.truce || P.ai || !!P.enough === on) return; P.enough = on; this.emit('vote', { p, on }); },
    parley() { // once a tick: warnings, and then the end
      const V = this.voters(); if (V.length && V.every(P => P.enough)) this.truce = this.tick;
      const left = this.truce - this.tick; if (left > 0) { if (WARN.some(s => s * TPS === left)) this.emit('truce', { left: left / TPS }); return; }
      this.truce = 0; this.shores(); this.ver++; for (const P of this.players) { P.expl.fill(1); if (P.brain) P.brain.war(); } this.emit('truce', { left: 0 });
    },
  });
  // For the page: the border on a map picture, for players as G.roster.cast gives them. And the choice of length, as [value, label, tip]
  const lines = (starts, L) => border(bases(starts, L.map((p, i) => ({ start: p.start, side: p.team ? L.findIndex(q => q.team === p.team) : i }))));
  const CHOICES = TIMES.map(m => [m, m ? m + ' min' : 'Off', m ? `Everyone keeps to their own share of the map for ${m} minutes, and then it opens up` : 'The whole map is open from the start']);
  G.truce = { TIMES, CHOICES, minutes, bases, border, lines };
})(globalThis.G = globalThis.G || {});
