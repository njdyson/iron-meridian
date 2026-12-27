// Walls, mines, explosives and the repair bay. The numbers are in B.wall, LAY, CHARGE and BAY in data.js. Part of the Sim, so the rules of sim.js apply.
(function (G) {
  const { ORE, TPS, W, U, B, LAY, LINE, TRAIL, SPOT, CLEAR, BAY, CHARGE } = G.data, { T, N } = G.map, { hyp, turnTo } = G.simUtil;
  const NN = N * N, DT = 1 / TPS, INF = 1e9, DEEP = -1.05, SIDE = -0.5; // DEEP, SIDE: where in a repair bay a vehicle stands, as for Sim.before

  Object.assign(G.Sim.prototype, {
    // ---------- walls ----------
    // One entity for each cell, in sim.bricks and not in sim.blds, so that nobody fires at one by themselves, it never counts as base and scans stay short.
    // It fills its cell in sim.occ like a building, so it blocks everyone's way, its owner's too.
    canWall(p, i) {
      const x = i % N, y = i / N | 0; if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1 || !this.pass(i) || this.map.type[i] !== T.GROUND || this.ore[i] || this.rsv[i] || !this.players[p].expl[i] || !this.within(p, x + 0.5, y + 0.5)) return false;
      return !this.units.some(u => !u.fly && !u.dead && u.p !== p && (u.x | 0) === x && (u.y | 0) === y) && this.nearBase(p, x, y, 1, 1, B.wall.reach, true);
    },
    build(P, c) { // a line of wall, as far as the money goes. The pieces go up one after the other
      if (!this.allowed(P.id, 'wall') || !this.has(P.id, 'hq')) return; const L = c.path ? this.trail(P.id, 'wall', c.path) : this.line(P.id, 'wall', c.x, c.y, c.x2, c.y2), D = B.wall; if (!L.length) { this.emit('deny', { p: P.id, why: 'lay' }); return; }
      let n = 0; for (const i of L) { if (P.credits < D.cost) { this.emit('deny', { p: P.id, why: 'poor' }); break; } P.credits -= D.cost; P.stat.spent += D.cost; this.addWall(P.id, i, -0.03 * n++); }
      if (n) { this.ver++; this.emit('walled', { p: P.id, x: L[0] % N + 0.5, y: (L[0] / N | 0) + 0.5 }); }
    },
    addWall(p, i, up) { // the caller moves this.ver on. up: how far built, below 0 while it waits its turn
      const x = i % N, y = i / N | 0, hp = B.wall.hp, b = { id: this.nid++, type: 'wall', i, p, cx: x, cy: y, x: x + 0.5, y: y + 0.5, w: 1, h: 1, r: 0.5, r4: 0, hp: up >= 1 ? hp : hp * 0.2, max: hp, armor: 'bldg', up, seen: this.players[p].mates, men: [], spot: 0, rank: 0, stun: 0, fix: false, hit: -99, ta: 0 };
      this.ents.set(b.id, b); this.bricks.push(b); this.occ[i] = b.id; this.obs.delete(i); return b;
    },
    brickwork() { // once a tick: pieces going up and being mended
      for (const b of this.bricks) {
        if (b.dead) continue; if (b.up < 1) { b.up = Math.min(1, b.up + DT / B.wall.time); if (b.up > 0) b.hp = Math.min(b.max, b.hp + b.max * 0.8 * DT / B.wall.time); }
        else if (b.fix && this.tick % 20 === 0) { const P = this.players[b.p]; if (P.credits > 0) { P.credits--; b.hp = Math.min(b.max, b.hp + b.max * 0.05); } if (b.hp >= b.max) b.fix = false; }
      }
    },
    joined(b) { // all the pieces of a wall
      const L = [b], got = new Set([b.id]); for (const a of L) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const q = this.get(this.occ[(a.cy + y) * N + a.cx + x]); if (q && q.type === 'wall' && q.p === b.p && !got.has(q.id)) { got.add(q.id); L.push(q); } } return L;
    },
    crumble(b) { if (b.dead) return; b.dead = 1; this.occ[b.i] = 0; this.ver++; this.ents.delete(b.id); this.bricks = this.bricks.filter(q => q !== b); },
    // Would walls on these cells cut anybody off? For computers, which must never shut themselves in
    seals(L) {
      const count = () => { const R = new Int32Array(NN); this.flood(R, 0); return R; }, a = count(); for (const i of L) this.occ[i] = -1; const b = count(); for (const i of L) this.occ[i] = 0;
      const to = new Map(); for (let i = 0; i < NN; i++) if (b[i]) { const k = to.get(a[i]); if (k === undefined) to.set(a[i], b[i]); else if (k !== b[i]) return true; } return false;
    },
    // The first piece of wall in the way of a unit, if the only way to a place leads through walls that aren't its own side's. Otherwise null
    breach(u, x, y) {
      if (u.fly || this.truce || !this.bricks.length) return null; const hov = u.hov, blk = hov ? this.blockH : this.block, R = hov ? this.regionH : this.region, mates = this.players[u.p].mates, reg = this.regionOf(u), to = this.nearest(x, y, 0, hov); if (to < 0 || R[to] === reg) return null;
      if (!this.ways || this.ways.ver !== this.ver) this.ways = { ver: this.ver, all: new Map() }; const key = (to * 2 + (hov ? 1 : 0)) * 16 + mates; let c = this.ways.all.get(key);
      if (!c) { // steps to that place, as if walls were slow ground
        const soft = new Uint8Array(NN); for (const b of this.bricks) if (!(mates >> b.p & 1)) soft[b.i] = 1; c = new Int32Array(NN).fill(INF); this.ways.all.set(key, c); const bk = Array.from({ length: 12 }, () => []); c[to] = 0; bk[0].push(to);
        for (let v = 0, left = 1; left > 0; v++) { const l = bk[v % 12]; for (let k = 0; k < l.length; k++) { const i = l[k], a = i % N; if (c[i] !== v) continue; for (const j of [a < N - 1 ? i + 1 : -1, a ? i - 1 : -1, i + N, i - N]) { if (j < 0 || j >= NN || blk[j] || (this.occ[j] && !soft[j])) continue; const t = v + (soft[j] ? 10 : 1); if (t < c[j]) { c[j] = t; bk[t % 12].push(j); left++; } } } left -= l.length; l.length = 0; }
      }
      let i = (u.y | 0) * N + (u.x | 0); if (!this.pass(i, hov)) i = this.nearest(u.x, u.y, reg, hov); if (i < 0 || c[i] >= INF) return null;
      while (c[i] > 0) { const a = i % N; let b = i; for (const j of [a < N - 1 ? i + 1 : i, a ? i - 1 : i, i + N, i - N]) if (j >= 0 && j < NN && c[j] < c[b]) b = j; if (b === i) return null; i = b; if (this.occ[i]) return this.get(this.occ[i]) || null; } return null;
    },
    // Go for t, and through a wall if that is the only way to get it within reach
    storm(u, w, t) {
      if ((this.tick + u.id) % 8 === 0) { const q = t.type !== 'wall' && this.gap(u, t) > this.reach(w, t) ? this.breach(u, t.x, t.y) : null; u.via = q && this.canHit(w, q) && this.gap(q, t) > this.reach(w, t) - 0.7 ? q.id : 0; }
      return this.engage(u, w, u.via && this.get(u.via) || t, true);
    },

    // ---------- mines ----------
    canLay(p, i) { const o = this.obs.get(i); return this.map.type[i] !== T.WATER && this.pass(i) && !this.ore[i] && !this.rsv[i] && this.players[p].expl[i] === 1 && !(o && o.seen >> p & 1); }, // a hidden enemy mine doesn't show, not even by being refused
    // The cells of a straight line that can take a wall or mines, in order. Mines go on every other cell, so one blast doesn't waste the next.
    line(p, k, x, y, x2, y2) {
      if (x2 === undefined || y2 === undefined) { x2 = x; y2 = y; } const out = [], n = Math.max(1, Math.ceil(hyp(x2 - x, y2 - y) * 2)); let last = -1;
      for (let s = 0; s <= n && s < 4 * N; s++) {
        const a = Math.floor(x + (x2 - x) * s / n), b = Math.floor(y + (y2 - y) * s / n), i = b * N + a; if (a < 1 || b < 1 || a >= N - 1 || b >= N - 1 || i === last) continue;
        if (k === 'mine' && last >= 0 && Math.max(Math.abs(a - last % N), Math.abs(b - (last / N | 0))) < 2) continue;
        last = i; if (k === 'wall' ? this.canWall(p, i) : this.canLay(p, i)) out.push(i); if (out.length >= LINE) break;
      } return out;
    },
    // The same for cells picked one by one, as people draw them: these cells and no others
    trail(p, k, path) {
      const out = []; let last = -1; if (!Array.isArray(path)) return out;
      for (const i of new Set(path.slice(0, TRAIL))) {
        if (!Number.isInteger(i) || i < 0 || i >= NN) continue; const a = i % N, b = i / N | 0; if (a < 1 || b < 1 || a >= N - 1 || b >= N - 1) continue;
        if (k === 'mine' && last >= 0 && Math.max(Math.abs(a - last % N), Math.abs(b - (last / N | 0))) < 2) continue;
        last = i; if (k === 'wall' ? this.canWall(p, i) : this.canLay(p, i)) out.push(i);
      } return out;
    },
    laid(p, k) { let n = 0; for (const o of this.obs.values()) if (o.p === p && o.k === k) n++; return n; },
    unlay(o, why) { this.obs.delete(o.i); this.emit('unlaid', { p: o.p, k: o.k, why, x: o.i % N + 0.5, y: (o.i / N | 0) + 0.5 }); },
    lay(u) { // a Sapper at work: walk to the next cell, work, pay, go on
      const o = u.ord, P = this.players[u.p], idle = () => { const q = o.next; this.order(u, q && q.length ? Object.assign(q[0], { next: q.slice(1) }) : { t: 'idle' }); };
      if (o.k === 'clear') {
        let b = o.at !== undefined ? this.obs.get(o.at) : null;
        if (!b) { // the nearest mine known of round that place, and once there is none, over to the place itself to look for hidden ones
          let bd = INF; o.at = undefined;
          for (const q of this.obs.values()) if (this.foe(u.p, q.p) && q.seen >> u.p & 1) { const x = q.i % N + 0.5, y = (q.i / N | 0) + 0.5, d = hyp(x - u.x, y - u.y); if (d < bd && hyp(x - o.x, y - o.y) < 4) { bd = d; b = q; } }
          if (!b) { if (!o.went) { o.went = 1; this.go(u, o.x, o.y); } else if (!u.goal) idle(); return; }
          o.at = b.i; o.work = 0; o.went = 0; o.lost = 0; u.goal = null;
        }
        if (!this.beat(u, b.i)) { if (o.lost > 3) idle(); return; }
        if (++o.work >= CLEAR * TPS) { this.unlay(b, 'clear'); o.at = undefined; }
        return;
      }
      const d = LAY[o.k]; while (o.todo.length && !this.canLay(u.p, o.todo[0])) { o.todo.shift(); o.work = 0; } // someone else got there first, or the ground was built on
      if (!o.todo.length || o.lost > 3) { idle(); return; } const i = o.todo[0]; if (!this.beat(u, i)) return;
      if ((o.work = (o.work || 0) + 1) < d.time * TPS) return; if (P.credits < d.cost) { o.work--; o.wait = 1; return; } o.wait = 0;
      const old = this.obs.get(i); o.work = 0; o.todo.shift(); if (old) { old.seen |= P.mates; return; } // digging turns up a hidden mine
      if (this.laid(u.p, o.k) >= d.max) { this.emit('deny', { p: u.p, why: 'full', k: o.k }); idle(); return; }
      P.credits -= d.cost; P.stat.spent += d.cost; this.obs.set(i, { i, k: o.k, p: u.p, hp: d.hp, seen: P.mates }); this.emit('laid', { p: u.p, k: o.k, x: i % N + 0.5, y: (i / N | 0) + 0.5 });
    },
    beat(u, i) { // close enough to work on a cell? If not, walk there
      const x = i % N + 0.5, y = (i / N | 0) + 0.5, o = u.ord; if (hyp(x - u.x, y - u.y) < 0.95) { u.goal = null; u.sp = 0; u.a = turnTo(u.a, G.num.atan2(y - u.y, x - u.x), 0.4); o.lost = 0; o.busy = this.tick; return true; }
      if (!u.goal) { o.lost = (o.lost || 0) + 1; this.go(u, x, y); } return false;
    },
    ground() { // whoever drives or walks over a mine sets it off. Sappers tread carefully, and spot the enemy's
      if (!this.obs.size) return;
      for (const u of this.units) {
        if (u.dead || u.fly || u.land > this.tick) continue; if (u.type === 'sapper') { if ((this.tick + u.id) % 10 === 0) this.spotMines(u); continue; }
        const o = this.obs.get((u.y | 0) * N + (u.x | 0)); if (o && this.foe(u.p, o.p) && hyp(o.i % N + 0.5 - u.x, (o.i / N | 0) + 0.5 - u.y) < 0.5 + u.r) this.blow(o);
      }
    },
    spotMines(u) { if (this.truce) return; const m = this.players[u.p].mates; for (const o of this.obs.values()) if ((o.seen & m) !== m && hyp(o.i % N + 0.5 - u.x, (o.i / N | 0) + 0.5 - u.y) < SPOT) o.seen |= m; },
    blow(o) {
      const d = LAY.mine, x = o.i % N + 0.5, y = (o.i / N | 0) + 0.5; this.unlay(o, 'blow');
      for (const e of this.units) if (!e.dead && !e.fly && this.foe(o.p, e.p)) { const g = this.gap({ x, y }, e); if (g < d.splash) this.hurt(e, (e.armor === 'inf' ? d.foot : d.dmg) * (1 - 0.6 * g / d.splash), 'none', this.players[o.p]); }
    },
    churn(x, y, r) { if (this.obs.size && !this.truce) for (const o of [...this.obs.values()]) if (hyp(o.i % N + 0.5 - x, (o.i / N | 0) + 0.5 - y) < r) this.unlay(o, 'shell'); }, // shells set off mines, whoever laid them

    // ---------- explosives ----------
    // sim.bombs: every charge that is set, as { id, p, by, at }. id: what it is on. at: the tick it goes off
    canRig(p, b) { return !!b && !b.unit && !b.dead && !b.ruin && !b.deck && b.up > 0 && this.foe(p, b.type === 'house' ? this.known(p, b) : b.p) && !this.barred(p, b); },
    rig(u, o) {
      const b = this.get(o.id); if (!this.canRig(u.p, b)) { this.order(u, { t: 'idle' }); return; }
      if (this.gap(u, b) > 0.55) { o.work = 0; if (!u.goal) { if ((o.tries = (o.tries || 0) + 1) > 6) this.order(u, { t: 'idle' }); else this.goBuilding(u, b); } return; }
      u.goal = null; u.sp = 0; u.a = turnTo(u.a, G.num.atan2(b.y - u.y, b.x - u.x), 0.4); o.work = (o.work || 0) + 1; if (o.work < CHARGE.set * TPS) return;
      this.arm(u, b); const l = hyp(u.x - b.x, u.y - b.y) || 1; this.order(u, { t: 'move', x: Math.min(N - 1, Math.max(1, u.x + (u.x - b.x) / l * 5)), y: Math.min(N - 1, Math.max(1, u.y + (u.y - b.y) / l * 5)) }); // and away from it
    },
    arm(u, b) {
      this.bombs.push({ id: b.id, p: u.p, by: u.id, at: this.tick + CHARGE.fuse * TPS }); const q = this.who(b); this.emit('rigged', { p: u.p, old: q, x: b.x, y: b.y, id: b.id, type: b.type });
      if (q >= 0 && this.players[q].brain) this.players[q].brain.alarm(b, u);
    },
    defuse(b) { const n = this.bombs.length; this.bombs = this.bombs.filter(q => q.id !== b.id); return n > this.bombs.length; }, // by an engineer who gets in
    fuses() {
      const L = this.bombs.filter(q => q.at <= this.tick); if (!L.length) return; this.bombs = this.bombs.filter(q => q.at > this.tick);
      for (const q of L) {
        const b = this.get(q.id), by = this.get(q.by) || this.players[q.p]; if (!b || b.dead || b.ruin || this.ally(q.p, this.who(b))) continue; this.emit('charge', { p: q.p, x: b.x, y: b.y, w: b.w, h: b.h }); this.hurt(b, CHARGE.dmg, 'none', by);
        for (const e of this.units) if (!e.dead && !this.up(e) && this.foe(q.p, e.p) && this.gap(e, b) < CHARGE.r) this.hurt(e, CHARGE.man, 'none', by);
        for (const e of this.bricks) if (e !== b && this.foe(q.p, e.p) && this.gap(e, b) < CHARGE.r) this.hurt(e, CHARGE.dmg * 0.6, 'none', by);
      }
    },

    // ---------- the repair bay ----------
    // One vehicle at a time: b.dock is whose turn it is and u.bay the bay it is in, or on its way into. The rest wait outside.
    bay(p, b) { return !!b && !b.unit && !b.dead && b.type === 'depot' && b.up >= 1 && this.ally(p, b.p); },
    canService(u) { return u.unit && !u.dead && !u.fly && u.armor !== 'inf' && u.hp < u.max; }, // this one has something to mend
    turnIn(u, b) { if (b.dock && b.dock !== u.id) { const o = this.get(b.dock); if (!o || o.dead || (o.bay !== b.id && !(o.ord.t === 'service' && o.ord.id === b.id))) b.dock = 0; } return !b.dock || b.dock === u.id; },
    service(u, o) { // on the way there, waiting, or through the door
      const b = this.get(o.id), done = () => { if (b && b.dock === u.id) b.dock = 0; this.order(u, { t: ORE[u.type] ? 'harvest' : 'idle' }); }; if (!this.bay(u.p, b) || u.hp >= u.max) { done(); return; }
      const d = this.before(b, 0.7, SIDE), far = hyp(d.x - u.x, d.y - u.y); let to = d;
      if (far < 5) { if (this.turnIn(u, b)) { b.dock = u.id; if (far < 0.4) { u.goal = null; u.bay = b.id; u.ghost = 1; u.out = this.before(b, DEEP, SIDE); return; } } else to = this.before(b, 1.6, SIDE + (u.id % 2 ? 2 : -2)); } // a place beside the door, out of the way of whoever comes out
      if (to !== d && hyp(to.x - u.x, to.y - u.y) < 1.6) { u.goal = null; return; }
      if (!u.goal || o.to !== (to === d)) { o.to = to === d; if ((o.tries = (o.tries || 0) + 1) > 40) done(); else this.go(u, to.x, to.y); }
    },
    inBay(u) { // standing in it
      const b = this.get(u.bay); u.sp = 0; if (!this.bay(u.p, b)) { u.bay = u.ghost = 0; return; }
      if (u.ord.t === 'service' && u.ord.id === b.id && u.hp < u.max && (u.broke || 0) < 8) { if ((this.tick + u.id) % 10 === 0) u.broke = this.patch(u) ? 0 : (u.broke || 0) + 1; return; }
      const stay = u.ord.t === 'service' || u.ord.t === 'idle'; if (b.dock === u.id) b.dock = 0; u.bay = u.broke = 0; u.out = this.before(b, 0.8, SIDE);
      if (ORE[u.type]) { if (stay) this.order(u, { t: 'harvest' }); } else if (stay) { const p = this.before(b, 3 + u.id % 3, SIDE + (u.id % 5 - 2)); this.order(u, { t: 'move', x: Math.min(N - 1, Math.max(1, p.x)), y: Math.min(N - 1, Math.max(1, p.y)) }); } // clear of the door
    },
    patch(u) { // half a second of mending, paid for as it goes. False if there is no money
      const f = 0.5 / BAY.time * (this.tick - u.hit < 40 ? 0.35 : 1), P = this.players[u.p], c = Math.max(1, Math.round(U[u.type].cost * BAY.price * f)); if (P.credits < c) return false;
      P.credits -= c; P.stat.spent += c; u.mend = this.tick; u.hp = Math.min(u.max, u.hp + u.max * f); return true;
    },
    beckon(b) { // every half second: a driver who stops at the door is mended there, and a damaged vehicle close by with nothing to do goes in by itself
      const d = this.before(b, 0.7, SIDE); for (const u of this.units) if (u.crew && this.canService(u) && this.ally(u.p, b.p) && !(u.sp > 0.02) && hyp(d.x - u.x, d.y - u.y) < 1.6) this.patch(u);
      if (b.dock && this.get(b.dock)) return; let best = null, bd = BAY.near;
      for (const u of this.units) if (this.canService(u) && this.ally(u.p, b.p) && !u.crew && !u.goal && !u.tgt && u.ord.t === 'idle' && u.hp < u.max * 0.98 && this.tick - u.hit > 100 && this.players[u.p].credits > 50) { const g = this.gap(u, b); if (g < bd) { bd = g; best = u; } }
      if (best) this.order(best, { t: 'service', id: b.id });
    },
  });
})(globalThis.G = globalThis.G || {});
