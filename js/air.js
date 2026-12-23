// Aircraft that land. Jets live on a runway: they take off, make passes at a target, and come back for more missiles.
// Part of the Sim, so the same rules apply as in sim.js: no DOM, no clock, no Math.random, and G.num for sine and friends.
(function (G) {
  const { TPS, PACE, U, B, W } = G.data, { N } = G.map, { hyp, wrap, turnTo } = G.simUtil, { sin, cos, atan2 } = G.num, DT = 1 / TPS;
  const LANE = 1.45, PARK = 0.55, FINAL = 8; // where the runway and the parking places are, from the top edge of the building. Cells from the end of the runway at which a jet starts down
  const STAY = 15, near = (v, t, m) => Math.abs(t - v) <= m ? t : v + (t > v ? m : -m);

  Object.assign(G.Sim.prototype, {
    up(t) { return !!t.fly && !t.low; }, // in the air, out of reach of most guns. Aircraft on the ground are ordinary soft targets
    height(u, k) { u.alt = k; const low = k < 0.25 ? 1 : 0; if (low !== u.low) { u.low = low; u.armor = low ? 'light' : 'air'; } },

    // ---------- a transport helicopter ----------
    // It comes down by itself wherever it has nothing more to do, so that soldiers can get in and out.
    hover(u) {
      const o = u.ord, land = 0.8 * DT; if (u.goal) { this.height(u, Math.min(1, u.alt + land)); if (u.alt > 0.5) this.drive(u); else u.sp = 0; u.ta = u.a; return; }
      u.sp = 0; if (o.t !== 'idle' && o.t !== 'drop') this.order(u, { t: 'idle' });
      if (u.alt > 0) {
        if (this.passAt(u.x, u.y)) { this.height(u, Math.max(0, u.alt - land)); return; }
        const c = this.nearest(u.x, u.y, 0), x = c % N + 0.5, y = (c / N | 0) + 0.5; this.height(u, Math.min(1, u.alt + land)); // over water or a roof: on to the nearest open ground, unless that is a long way
        if (c >= 0 && hyp(x - u.x, y - u.y) < 9) u.goal = { x, y }; else if (u.ord.t === 'drop') { this.order(u, { t: 'idle' }); this.emit('deny', { p: u.p, why: 'land' }); } return;
      }
      if (u.ord.t === 'drop') { const q = u.ord; this.order(u, { t: 'idle' }); this.unload(u, q.x, q.y); }
    },

    // ---------- paratroopers ----------
    // Whoever is inside an airfield can be flown out and dropped on ground the player has explored. One plane to an airfield: it has to come home first.
    // canJump: '' if it can go, or why not
    canJump(p, b, x, y) {
      if (!b || b.unit || b.dead || b.type !== 'airpad' || b.p !== p || b.up < 1 || !b.men.length) return 'men'; if (this.get(b.plane)) return 'plane'; if (x === undefined) return '';
      if (!(x >= 1 && y >= 1 && x < N - 1 && y < N - 1) || !this.players[p].expl[(y | 0) * N + (x | 0)]) return 'dark'; const c = this.nearest(x, y, 0); return c < 0 || hyp(c % N + 0.5 - x, (c / N | 0) + 0.5 - y) > 2.5 ? 'land' : '';
    },
    jump(p, b, x, y) {
      const why = this.canJump(p, b, x, y); if (why) { this.emit('deny', { p, why: 'jump', k: why }); return; }
      const u = this.addUnit('lifter', p, b.x, b.y, atan2(y - b.y, x - b.x)); u.men = b.men; b.men = []; for (const m of u.men) m.in = u.id; u.ord = { t: 'jump', x, y }; u.home = b.id; b.plane = u.id; this.height(u, 0); u.fs = 'go'; this.emit('jet', { p, x: b.x, y: b.y });
    },
    lift(u) {
      const o = u.ord, top = U.lifter.speed * this.players[u.p].spd * u.kit.quick, x0 = u.x, y0 = u.y; u.goal = null;
      if (u.fs === 'go') { if (this.steer(u, o.x, o.y, top) < 1.6) { u.fs = 'out'; o.n = 0; this.emit('jump', { p: u.p, x: o.x, y: o.y, n: u.men.length }); } }
      else if (u.fs === 'out') { // one after another, spread round the spot
        this.glideOn(u, near(u.v, top * 0.6, 6 * DT));
        if (!u.men.length) u.fs = 'home'; else if (this.tick % 3 === 0) {
          const m = u.men.shift(), i = o.n++, r = i ? 0.7 * Math.sqrt(i) + 0.3 : 0, at = this.nearest(o.x, o.y, 0), c = this.nearest(o.x + cos(i * 2.4) * r, o.y + sin(i * 2.4) * r, this.region[at]);
          m.in = 0; this.held--; m.x = m.px = c % N + 0.5 + (i % 2 ? 0.2 : -0.2); m.y = m.py = (c / N | 0) + 0.5; m.a = m.pa = m.ta = m.pt = u.a; m.land = this.tick + 45; this.units.push(m); this.order(m, { t: 'idle' }); this.hash(); if (!u.men.length) u.fs = 'home';
        }
      } else { // home, or wherever the base is by now
        const b = this.get(u.home), g = b && !b.dead && b.p === u.p ? b : this.blds.find(q => q.p === u.p) || { x: N / 2, y: N / 2 }; if (this.steer(u, g.x, g.y, top) < 1.4) u.dead = 1;
      }
      u.x = Math.min(N - 0.5, Math.max(0.5, u.x)); u.y = Math.min(N - 0.5, Math.max(0.5, u.y)); u.sp = hyp(u.x - x0, u.y - y0); u.ta = u.a;
    },

    // ---------- runways ----------
    // Jets land towards the edge of the map and take off towards the middle, where there is room to turn. dir: which way that is along x.
    way(b) { const dir = b.x < N / 2 ? 1 : -1; return { dir, y: b.cy + LANE, end: b.x + dir * (b.w / 2 - 0.3), park: b.cy + PARK }; },
    slotX(b, i) { return b.cx + 0.7 + i * (b.w - 1.4) / (B.strip.jets - 1); },
    // The runway a jet belongs to. If that is gone it takes a free place at another one. None: null
    base(u) {
      let b = this.get(u.home); if (b && !b.dead && b.p === u.p) return b; u.home = -1; // -1: a jet without a runway
      for (b of this.blds) if (b.type === 'strip' && b.p === u.p && !b.dead && b.up >= 1) for (let i = 0; i < B.strip.jets; i++) if (!this.units.some(q => q !== u && q.home === b.id && q.slot === i && !q.dead)) { u.home = b.id; u.slot = i; return b; }
      return null;
    },
    berth(u) { const b = this.base(u); if (!b) { u.fs = 'air'; return; } u.x = u.px = this.slotX(b, u.slot); u.y = u.py = this.way(b).park; u.a = u.ta = u.pa = u.pt = Math.PI / 2; u.fs = 'park'; this.height(u, 0); },

    // ---------- flying a jet ----------
    // fs: park, out (onto the runway), roll (gathering speed), air, back (to where the landing starts), final (coming down), in (to its place)
    jet(u) {
      const D = U.jet, P = this.players[u.p], top = D.speed * P.spd * u.kit.quick, w = W[u.w], o = u.ord, b = this.base(u); if (!u.fs) u.fs = 'air';
      if (!b && u.fs !== 'air' && u.fs !== 'roll') u.fs = u.alt > 0 ? 'air' : 'roll'; // the runway was sold or captured
      u.goal = null; const L = b && this.way(b), x0 = u.x, y0 = u.y;
      switch (u.fs) {
        case 'park':
          u.sp = u.v = 0; u.tgt = 0;
          if (this.tick % 20 === 0 && u.hp < u.max) u.hp = Math.min(u.max, u.hp + u.max * 0.03 * PACE.mend);
          if ((this.tick + u.id) % 40 === 0 && u.ammo < D.ammo) u.ammo++; if (u.ammo >= D.ammo) u.rearm = 0;
          if (o.t === 'attack' && !this.aimed(u, o)) { this.order(u, { t: 'idle' }); break; }
          if (o.t !== 'idle' && !u.rearm && !(b.clear > this.tick)) { b.clear = this.tick + 26; u.fs = 'out'; this.emit('jet', { p: u.p, x: u.x, y: u.y }); } break;
        case 'out': // roll forward, then turn to face down the runway
          if (u.y < L.y - 0.02) u.y = near(u.y, L.y, 1.4 * DT); else { u.a = turnTo(u.a, L.dir > 0 ? 0 : Math.PI, 3 * DT); if (Math.abs(sin(u.a)) < 0.01) u.fs = 'roll'; } break;
        case 'roll': // off the ground once it is fast enough
          u.v = near(u.v, top, 5 * DT); this.glideOn(u, u.v); if (u.v > top * 0.55) this.height(u, Math.min(1, u.alt + 1.1 * DT)); if (u.alt >= 1) u.fs = 'air'; break;
        case 'air': this.sortie(u, o, w, top, b); break;
        case 'back': { // to the far side of the approach, on the line of the runway
          const x = Math.min(N - 2, Math.max(2, L.end + L.dir * FINAL)), d = this.steer(u, x, L.y, top * 0.8); if (o.t !== 'idle' && !u.rearm) { u.fs = 'air'; break; } if (d < 1.3 && !(b.clear > this.tick)) { u.fs = 'final'; b.clear = this.tick + 50; } break;
        }
        case 'final': {
          const d = (u.x - L.end) * L.dir, k = Math.max(0, Math.min(1, d / (FINAL - 1.5))); u.a = turnTo(u.a, L.dir > 0 ? Math.PI : 0, 4 * DT); u.v = near(u.v, top * (0.35 + 0.45 * k), 8 * DT);
          u.x -= L.dir * u.v * DT; u.y = near(u.y, L.y, 1.6 * DT); this.height(u, Math.min(u.alt, k)); if (k <= 0) { u.fs = 'in'; } break;
        }
        case 'in': { // brake, then back into its place
          const x = this.slotX(b, u.slot), d = Math.abs(x - u.x); this.height(u, 0);
          if (d > 0.02) { u.v = Math.max(0.9, Math.min(u.v, Math.sqrt(d) * 3.2)); u.x = near(u.x, x, u.v * DT); } else { u.a = turnTo(u.a, Math.PI / 2, 2.6 * DT); if (Math.abs(wrap(u.a - Math.PI / 2)) < 0.01) { u.y = near(u.y, L.park, 0.9 * DT); if (u.y === L.park) { u.fs = 'park'; if (o.t !== 'attack') this.order(u, { t: 'idle' }); } } } break;
        }
      }
      u.x = Math.min(N - 0.5, Math.max(0.5, u.x)); u.y = Math.min(N - 0.5, Math.max(0.5, u.y)); u.sp = hyp(u.x - x0, u.y - y0); u.ta = u.a;
    },
    aimed(u, o) { const t = this.get(o.id); return t && !t.dead && !t.ruin && (this.foe(u.p, t.p) || t.deck) && !this.hid(u.p, t) ? t : null; },
    glideOn(u, v) { u.v = v; u.x += cos(u.a) * v * DT; u.y += sin(u.a) * v * DT; },
    // Fly towards a point and say how far off it is. A jet can't turn on the spot: something close by but off to the side has to be left behind first.
    steer(u, x, y, top) {
      const D = U.jet, dx = x - u.x, dy = y - u.y, d = hyp(dx, dy), r = top / D.turn, m = 5; let want = atan2(dy, dx); if (d < r * 2.3 && Math.abs(wrap(want - u.a)) > 0.5) want = u.a;
      const c = cos(u.a), s = sin(u.a); if ((u.x < m && c < 0) || (u.x > N - m && c > 0) || (u.y < m && s < 0) || (u.y > N - m && s > 0)) { const to = atan2(dy, dx); want = d > r * 2 ? to : atan2(N / 2 - u.y, N / 2 - u.x); } // never off the map
      u.a = turnTo(u.a, want, D.turn * DT); this.glideOn(u, near(u.v, top, 6 * DT)); this.height(u, Math.min(1, u.alt + DT)); return d;
    },
    sortie(u, o, w, top, b) {
      if (u.ammo <= 0) u.rearm = 1;
      if (o.t === 'attack' && !this.aimed(u, o)) { this.order(u, { t: 'idle' }); o = u.ord; }
      if (b && (u.rearm || o.t === 'idle')) { u.tgt = 0; u.fs = 'back'; return; }
      let t = null; if (!u.rearm) { if (o.t === 'attack') t = this.aimed(u, o); else { t = u.tgt ? this.valid(u, w, u.tgt) : null; if (!t && (this.tick + u.id) % 8 === 0) t = this.scan(u, w, 3, o.t === 'amove'); } }
      u.tgt = t ? t.id : 0;
      if (t) { // straight at it, firing as soon as it is in front, then over the top and round again
        this.steer(u, t.x, t.y, top); const g = this.gap(u, t); if (u.cd <= 0 && g <= w.range && this.sees(u.p, t) && this.canHit(w, t) && Math.abs(wrap(atan2(t.y - u.y, t.x - u.x) - u.a)) < 0.3) this.fire(u, w, t); return;
      }
      const home = b || this.blds.find(q => q.p === u.p) || { x: N / 2, y: N / 2 }, g = o.x === undefined ? home : o; // on patrol over a point for a while, then home
      if (this.steer(u, g.x, g.y, o.x === undefined ? top * 0.7 : top) < 4 && o.x !== undefined && !o.until) o.until = this.tick + STAY * TPS; if (o.until && this.tick > o.until) this.order(u, { t: 'idle' });
    },
  });
})(globalThis.G = globalThis.G || {});
