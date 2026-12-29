// Computer opponent. It plays by the player's rules: same prices, same
// prerequisites, and it only aims at things its own units can see.
// It can also stand in for a person (P.auto, the `auto` command): then it leaves alone whoever they drive or have sent somewhere themselves (`busy`).
(function (G) {
  const { ORE, TPS, PACE, U, B, SPY, PLANTS, DIFF } = G.data;
  const { N } = G.map;
  const hyp = (a, b) => Math.sqrt(a * a + b * b);
  const HOLD = 180, REST = 30; // standing in for a person: seconds before it attacks anyone, and how long units they gave an order stay theirs once that is done

  class AI {
    constructor(sim, P) {
      this.s = sim; this.P = P; this.d = DIFF[P.ai || 'hard']; // for a person: plays like Hard, without the extra money and speed
      this.next = this.d.first * TPS; this.size = this.d.wave; this.wave = new Set(); this.post = new Map(); this.waves = 0; this.al = null; this.fail = 0; this.dug = 0; this.walled = 0; this.sappers = 0; this.meet = null; this.cut = null; this.trip = null; this.tripAt = 0; this.jumpAt = 0; this.squad = null; this.spies = 0; this.rides = 0; this.jets = 0; // how many of each it has bought: they are a treat, not the main thing
    }
    // Standing in for a person from now on, maybe not for the first time. What it has bought and dug before still counts, its plans don't
    take() {
      const at = this.s.tick + HOLD * TPS; this.calm = at; this.next = Math.max(at, this.d.first * TPS); this.tripAt = this.jumpAt = at;
      this.wave.clear(); this.post.clear(); this.al = this.meet = this.trip = this.squad = this.cut = null;
    }
    // Is the person seeing to this unit themselves? Then hands off
    busy(u) { return !!this.P.auto && !!(u.crew || ((u.dug || u.bed > 0) && !this.post.has(u.id)) || u.ord.own || u.ord.loop || u.ord.t === 'explore' || (u.hand && this.s.tick - u.hand < REST * TPS)); }
    mine(u) { return u.p === this.P.id && !this.busy(u); }
    knows(b) { return !this.P.auto || (b.seen & this.P.mates) !== 0; } // a person's stand-in gives nothing away that they haven't seen
    get home() { const s = this.s.map.starts[this.P.start], hq = this.s.blds.find(b => b.p === this.P.id && b.type === 'hq'); return hq || { x: s.x, y: s.y }; }
    foe(e) { return this.s.foe(this.P.id, e.p); }
    // Everyone for themselves: each computer hunts the next enemy round the map, so nobody has the whole field on their back.
    // With allies: the nearest enemy, which gives each ally one of their own. front is where trouble is likely to come from.
    pick(far) {
      const { s, P } = this, S = s.map.starts, n = S.length, h = S[P.start]; let best = -1, bs = 1e9;
      for (const Q of s.players) if (Q.alive && s.foe(P.id, Q.id)) { const q = S[Q.start], v = far(hyp(q.x - h.x, q.y - h.y), (Q.start - P.start + n) % n, n); if (v < bs) { bs = v; best = Q.id; } }
      return best;
    }
    get prey() { const P = this.P; return this.pick(P.mates === 1 << P.id ? (d, turn) => turn : (d, turn) => d + turn); }
    get front() { const q = this.pick((d, turn, n) => d + n - turn); return this.s.map.starts[q < 0 ? this.P.start : this.s.players[q].start]; }
    n(t) { return this.s.count(this.P.id, t); }
    // Early on, unless there is trouble, money goes to the second refinery first: a side that builds a little faster would otherwise spend it on guns
    war() { this.next = Math.max(this.calm || 0, this.s.tick + this.d.gap * TPS * 0.3); this.jumpAt = this.next; } // a truce is over. Weaker computers take longer to get going
    get thrift() { return this.s.tick < 340 * TPS && !this.al && this.n('refinery') < Math.min(2, this.d.ref); }
    cmd(c) {
      const { s, P } = this; if (!P.auto) { s.exec(P.id, c); return; }
      if (c.ids) { const ids = c.ids.filter(i => { const e = s.get(i); return e && !(e.unit && this.busy(e)); }); if (!ids.length) return; c = Object.assign({}, c, { ids }); }
      const n = s.ev.length; s.exec(P.id, c); for (let i = s.ev.length - 1; i >= n; i--) if (s.ev[i].t === 'deny') s.ev.splice(i, 1); // the person needn't hear what it was refused
    }

    think() {
      const s = this.s, k = s.tick + this.P.id * 7;
      if (this.P.auto && k % 10 === 0) for (const u of s.units) if (u.p === this.P.id && (u.crew || u.ord.own)) u.hand = s.tick;
      if (k % 15 === 0) { this.build(); this.train(); }
      if (k % 20 === 0) this.fight();
      if (k % 60 === 0) this.chores();
      if (k % 50 === 0) { this.sorties(); this.raid(); this.jumps(); }
    }

    build() {
      const { s, P, d } = this, q = P.q, sec = s.tick / TPS / PACE.bld;
      if (q.bld && q.bld.ready) this.place('bld');
      if (q.def && q.def.ready) this.place('def');
      if (!q.bld) { const t = this.want(sec); if (t) this.cmd({ t: 'build', type: t }); }
      if (!q.def && this.n('refinery') && this.n('factory') && !this.thrift) {
        const have = ['bunker', 'turret', 'arc', 'sam', 'battery', 'bastion'].reduce((a, t) => a + this.n(t), 0);
        const air = s.units.some(u => u.fly && this.foe(u));
        const spare = P.supply - P.drain;
        if (air && this.n('sam') < Math.min(3, d.def / 1.5) && s.allowed(P.id, 'sam')) this.cmd({ t: 'build', type: 'sam' });
        else if (d.tier > 1 && P.credits > 5000 && s.allowed(P.id, 'silo') && spare > 130) this.cmd({ t: 'build', type: 'silo' });
        else if (this.n('tower') < Math.min(2, d.tier) && sec > 170 && P.credits > 700 && s.allowed(P.id, 'tower')) this.cmd({ t: 'build', type: 'tower' }); // sees trouble coming
        else if (have < Math.min(d.def, sec / (d.def > 3 ? 60 : 130)) && P.credits > 900) {
          const L = ['bastion', 'battery', 'arc'].filter(k => s.allowed(P.id, k)), best = L[Math.floor(s.rnd() * L.length)], t = d.tier > 1 && best && spare > 90 && s.rnd() < 0.5 ? best : s.rnd() < 0.5 ? 'bunker' : 'turret';
          if (t === 'bunker' || spare > 20) this.cmd({ t: 'build', type: t });
        }
      }
    }
    // Which plant to work towards: any of the three to begin with, and much later, with money to spare, the others. A training centre costs little and gives no vehicles, so whoever starts there takes the next one sooner.
    goal() {
      const { s, P, d } = this; if (!this.first) this.first = Object.keys(PLANTS)[Math.floor(s.rnd() * 3)]; const L = Object.keys(PLANTS).filter(k => !this.n(k)); if (L.length === 3) return this.first;
      const soon = this.soon(); if (!L.length || d.tier < 2 || s.tick < (soon ? 420 : L.length > 1 ? 900 : 1500) * PACE.bld * TPS || (!soon && !this.n('lab'))) return ''; return this.second && L.includes(this.second) ? this.second : (this.second = L[Math.floor(s.rnd() * L.length)]);
    }
    soon() { return this.P.plants.length === 1 && this.P.plants[0] === 'camp'; }
    want(sec) {
      const { P, d, s } = this, n = t => this.n(t), spare = P.supply - P.drain;
      if (!n('hq')) return null;
      if (!n('power')) return 'power';
      if (!n('refinery')) return 'refinery';
      if (!n('barracks')) return 'barracks';
      if (spare < 45) return 'power';
      if (!n('factory')) return 'factory';
      if (n('refinery') < Math.min(2, d.ref)) return 'refinery';
      if (!n('depot') && sec > 130) return 'depot'; // somewhere to mend
      if (!n('radar') && sec > 150) return spare < 60 ? 'power' : 'radar';
      if (!n('armoury') && sec > (d.tier > 1 ? 190 : 420) && P.credits > 1000) return spare < 40 ? 'power' : 'armoury';
      const k = P.plans.find(k => !n(k)) || this.goal(); if (k && s.allowed(P.id, k) && P.credits > (this.soon() ? 2800 : P.plants.length ? 4500 : 1500)) return spare < 10 - B[k].power ? 'power' : k;
      if (d.tier > 1) {
        if (!n('mill') && sec > 260 && P.credits > 1800 && n('factory')) return spare < 50 ? 'power' : 'mill';
        if (!n('lab') && sec > 330 && P.credits > 1200) return spare < 90 ? 'power' : 'lab';
        if (!n('airpad') && sec > 400 && P.credits > 1200) return 'airpad';
        if (n('refinery') < d.ref && sec > 300) return 'refinery';
        if (!n('strip') && this.jets < 5 && n('lab') && n('airpad') && sec > 520 && P.credits > 2600 && s.allowed(P.id, 'strip')) return spare < 50 ? 'power' : 'strip';
        if (n('lab') && !n('silo') && spare < 150) return 'power';
        if (n('lab') && !n('gate') && P.credits > 3200 && (n('silo') || sec > 700) && s.allowed(P.id, 'gate')) return spare < 260 ? 'power' : 'gate'; // room for the second one too
        if (n('silo') && !n('drones') && P.credits > 5000 && s.allowed(P.id, 'drones')) return spare < 80 ? 'power' : 'drones';
      }
      if (P.credits > 3500 && n('factory') < 2) return 'factory';
      if (!n('atom') && n('lab') && spare < 150 && P.credits > 3200 && s.allowed(P.id, 'atom')) return 'atom';
      if (P.credits > 5000 && n('barracks') < 2) return 'barracks';
      if (spare < 100 && P.credits > 2500) return 'power';
      return null;
    }
    // The second teleporter goes up where an attack has gathered
    plant(type) {
      const { s, P, meet: m } = this, D = B[type]; let best = null, bs = 1e9; if (!m) return null;
      for (let y = Math.max(1, (m.y | 0) - 7); y < Math.min(N - D.h, m.y + 7); y++) for (let x = Math.max(1, (m.x | 0) - 7); x < Math.min(N - D.w, m.x + 7); x++) { const q = hyp(x + 1 - m.x, y + 1 - m.y); if (q < bs && s.canPlace(P.id, type, x, y)) { bs = q; best = { x, y }; } }
      return best;
    }
    // The teleporter to go to, if there is a pair and the far one saves whoever is at home a long walk to (t)
    portal(t) {
      const { s, P } = this, h = this.home, far = q => hyp(q.x - t.x, q.y - t.y), b = s.blds.find(b => b.p === P.id && b.type === 'gate' && !b.dead && !s.noWarp(b) && hyp(b.x - h.x, b.y - h.y) < 25), e = b && s.exitOf(b);
      return e && far(e) < far(h) - 20 ? { b, e } : null;
    }
    place(k) {
      const { s, P } = this, type = P.q[k].type, D = B[type], h = this.home, foe = this.front;
      const fx = foe.x - h.x, fy = foe.y - h.y, fl = hyp(fx, fy) || 1;
      let best = null, bs = 1e9; const out = type === 'gate' && s.has(P.id, type);
      const ore = type === 'refinery' ? this.oreSpot() : null;
      const own = s.blds.filter(b => b.p === P.id && !b.dead && b.type !== 'derrick'), hot = own.find(b => B[b.type].blast); // hot: something that may blow up, to keep away from
      if (out) best = this.plant(type); else for (let y = Math.max(2, (h.y | 0) - 20); y < Math.min(N - 4, h.y + 20); y++) for (let x = Math.max(2, (h.x | 0) - 20); x < Math.min(N - 4, h.x + 20); x++) {
        const cx = x + D.w / 2, cy = y + D.h / 2; let sc;
        const dh = hyp(cx - h.x, cy - h.y);
        if (type === 'tower') { const f = ((cx - h.x) * fx + (cy - h.y) * fy) / fl; sc = Math.abs(dh - 15) - f * 0.5; for (const b of own) if (b.type === type) sc += Math.max(0, 14 - hyp(b.x - cx, b.y - cy)); }
        else if (D.w1) {
          const f = ((cx - h.x) * fx + (cy - h.y) * fy) / fl; sc = -f + Math.abs(dh - 8) * 0.5;
          for (const b of own) if (b.wp) { const q = hyp(b.x - cx, b.y - cy); if (q < 4.5) sc += (4.5 - q) * 3; }
        } else if (D.blast) { sc = Math.abs(dh - 13); for (const b of own) sc += Math.max(0, D.blast.r - 1 - hyp(b.x - cx, b.y - cy)) * 4; } // well clear of everything else
        else sc = ore ? hyp(cx - ore.x, cy - ore.y) + dh * 0.3 : dh;
        if (hot && !D.w1) sc += Math.max(0, 7 - hyp(hot.x - cx, hot.y - cy)) * 3; sc += ((x * 7 + y * 13) % 5) * 0.12;
        if (sc >= bs) continue;
        if (D.q === 'def' && !s.nearBase(P.id, x, y, D.w, D.h, D.reach || 4)) continue; // defences stay at home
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
      const thrift = this.thrift, saving = !this.n('factory') || !this.n('refinery') || thrift;
      if (q.veh.length < 1 && this.n('factory')) {
        const harv = this.n('harvester') + this.n('miner'), wantH = Math.min(d.harv, this.n('refinery') * 2);
        if (!this.n('hq') && !this.n('mcv') && s.allowed(id, 'mcv')) this.cmd({ t: 'build', type: 'mcv' });
        else if (harv < wantH && s.allowed(id, 'harvester')) this.cmd({ t: 'build', type: P.credits > 1800 && s.allowed(id, 'miner') ? 'miner' : 'harvester' });
        else if (P.credits > (thrift ? 2600 : 500)) {
          const l = [['tank', 5], ['buggy', 1], ['flak', s.units.some(u => u.fly && this.foe(u)) ? 4 : 0.7]];
          const seen = s.units.some(u => this.foe(u) && U[u.type].armor !== 'inf' && s.sees(id, u));
          const guns = s.blds.filter(b => this.foe(b) && b.wp && !b.dead && b.seen & P.mates).length; // artillery is the answer to a base full of guns
          for (const [k, w] of [['howitzer', 1.2 + Math.min(6, guns * 0.8)], ['heavy', 4], ['hail', 1.8], ['skim', 3.5], ['jam', seen ? 0.8 : 0.3], ['lance', 4]]) if (s.allowed(id, k)) l.push([k, w]);
          if (d.tier > 1 && s.tick > 300 * TPS && this.n('carrier') + this.n('heron') < 1 && this.rides < 3 && this.foot() > 6) l.push(['carrier', 1.5]);
          if (s.allowed(id, 'fixer') && this.army().length > 9 && this.n('fixer') < 2) l.push(['fixer', 3]);
          const fit = l.filter(q => s.fits(id, q[0])); if (fit.length && (d.mix === 1 || s.rnd() < d.mix)) this.cmd({ t: 'build', type: pick(fit) });
        }
      }
      if (q.inf.length < 1 && this.n('barracks')) {
        const free = s.blds.some(b => b.type === 'derrick' && !s.ally(id, b.p) && !s.barred(id, b)), dig = d.tier > 1 && this.n('refinery') && this.n('factory') && P.credits > 1200 && s.tick > 90 * TPS;
        if (this.cut && this.n('engineer') < 3 && P.credits > 500) this.cmd({ t: 'build', type: 'engineer' }); // a bridge to mend
        else if (free && !this.n('engineer') && s.tick > 90 * TPS && P.credits > 900 && s.rnd() < 0.2) this.cmd({ t: 'build', type: 'engineer' });
        else if (dig && !this.n('sapper') && (this.dug < 6 || (this.sappers < 3 && P.credits > 2000)) && s.rnd() < 0.1) { if (this.dug > 5) this.sappers++; this.cmd({ t: 'build', type: 'sapper' }); } // one for the mines, and later a few to blow something up
        else if (d.tier > 1 && this.spies < 3 && !this.n('spy') && P.credits > 2000 && s.allowed(id, 'spy') && s.rnd() < 0.05) { this.spies++; this.cmd({ t: 'build', type: 'spy' }); }
        else if ((!saving || P.credits > 2600) && P.credits > 700 && this.foot() < (P.drill ? 32 : 24) && s.rnd() < d.mix) {
          const l = [['rifle', 3], ['rocket', P.drill ? 4 : 2]]; // with a training centre: rockets against tanks, and flames for the base behind them
          for (const [k, w] of [['flame', P.drill ? 3 : 1.3], ['marks', 1.2], ['coil', 2]]) if (s.allowed(id, k)) l.push([k, w]); if (s.allowed(id, 'medic') && this.foot() > 7 && this.n('medic') < 2) l.push(['medic', 1.5]);
          const k = pick(l); if (k === 'carrier') this.rides++; this.cmd({ t: 'build', type: k });
        }
      }
      if (!q.air.length && this.n('airpad') && P.credits > 1800 && s.rnd() < 0.4) {
        const l = [['gunship', 3], ['bomber', this.n('bomber') < 3 ? 3 : 0], ['jet', this.jets < 8 ? 4 : 0], ['heron', d.tier > 1 && this.n('heron') < 1 && this.rides < 3 && this.foot() > 6 ? 2 : 0]].filter(([k, w]) => w && s.allowed(id, k) && s.fits(id, k)); if (l.length) { const k = pick(l); if (k === 'jet') this.jets++; if (k === 'heron') this.rides++; this.cmd({ t: 'build', type: k }); }
      }
    }

    foot() { let n = 0; for (const u of this.s.units) if (u.p === this.P.id && u.armor === 'inf' && u.w && !u.dead) n++; return n; }
    army() { return this.s.units.filter(u => this.mine(u) && (u.w || U[u.type].heal) && !u.dead && !ORE[u.type] && !U[u.type].jet && u.ord.t !== 'load' && !(this.trip && this.trip.id === u.id)); }
    alarm(t, by) { if (!this.wave.has(t.id)) this.al = { x: by.x, y: by.y, at: this.s.tick }; }
    target() {
      const { s, P } = this, h = this.home, prey = this.prey; let best = null, bs = 1e9;
      let L = s.blds.filter(b => this.foe(b) && !b.dead);
      if (P.auto && L.length) { const seen = L.filter(b => this.knows(b)), q = prey >= 0 && s.map.starts[s.players[prey].start]; if (seen.length) L = seen; else if (q && L.some(b => hyp(b.x - q.x, b.y - q.y) < 12)) return q; } // nothing found yet: where they started from, which everyone knows
      const w = { refinery: -14, power: -8, hq: -4, factory: -6, armoury: -8, works: -8, camp: -12, dynamo: -12 };
      for (const b of L) { const v = hyp(b.x - h.x, b.y - h.y) + (w[b.type] || 0) + s.rnd() * 12 + (b.p === prey ? 0 : 45); if (v < bs) { bs = v; best = b; } }
      if (!best) for (const u of s.units) if (this.foe(u)) best = u;
      return best;
    }
    fight() {
      const { s, d, P } = this, army = this.army();
      for (const id of this.wave) { const u = s.get(id); if (!u || this.busy(u)) this.wave.delete(id); }
      this.limp(army); const home = army.filter(u => !this.wave.has(u.id) && u.ord.t !== 'service' && u.ord.t !== 'guard' && !this.post.has(u.id));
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
      if (s.tick > this.next && !s.truce && home.length >= this.size && !this.cut) { // with the bridges down, wait for them
        const go = home.length > this.size + 8 ? home.slice(0, home.length - 4) : home; // nearly everyone goes: half an army only gets beaten
        for (const u of go) this.wave.add(u.id);
        const t = this.target(); if (t) this.gather(go, t);
        this.waves++; this.size = Math.min(d.maxWave, this.size + d.grow); this.next = s.tick + d.gap * TPS;
      }
      const m = this.meet; if (m && !m.gate && P.credits > 2500 && !P.q.bld && this.n('gate') === 1 && s.has(P.id, 'gate') && s.allowed(P.id, 'gate') && s.tick < m.until - 40 * TPS) { m.gate = 1; this.cmd({ t: 'build', type: 'gate' }); }
      if (m) { // everyone has arrived, or enough time has passed: go in together
        const L = m.ids.map(i => s.get(i)).filter(u => u && !this.busy(u)), here = L.filter(u => hyp(u.x - m.x, u.y - m.y) < 7).length; if ((here < L.length * 0.8 || (P.q.bld && P.q.bld.type === 'gate' && here)) && s.tick < m.until) return; // or the way back is still being built
        this.meet = null; const t = this.target(); if (t && L.length) this.cmd({ t: 'amove', ids: L.map(u => u.id), x: t.x, y: t.y });
      }
      const idle = [...this.wave].map(i => s.get(i)).filter(u => u && u.ord.t === 'idle' && !u.tgt);
      if (idle.length) { const t = this.target(); if (t) this.cmd({ t: 'amove', ids: idle.map(u => u.id), x: t.x, y: t.y }); }
    }
    // Two soldiers bed in on the way to the base, but only early on: more, or for longer, and battles end in stalemate. And a harvester or two gets a vehicle to look after it.
    posts() {
      const { s, P, d } = this; if (d.tier < 2) return; for (const id of this.post.keys()) if (!s.get(id)) this.post.delete(id); const late = s.tick > 600 * TPS; if (late && this.post.size) { this.cmd({ t: 'bed', ids: [...this.post.keys()], on: false }); this.post.clear(); }
      const free = s.units.filter(u => this.mine(u) && u.w && !u.dead && !u.fly && !this.wave.has(u.id) && !this.post.has(u.id) && u.ord.t === 'idle'), foot = free.filter(u => u.armor === 'inf' && u.type !== 'flame'), cars = free.filter(u => u.armor !== 'inf' && !(U[u.type].room > 1) && !U[u.type].seats && !ORE[u.type]);
      if (!late && foot.length > 6 && this.post.size < 2) { const r = this.route(this.front, 12), k = [0, 1, -1, 2, -2].find(i => ![...this.post.values()].some(q => q.k === i)) || 0, c = s.nearest(r.x - r.dy * k * 1.7, r.y + r.dx * k * 1.7, s.regionOf(foot[0])); if (c >= 0) { const u = foot[0], q = { k, x: c % N + 0.5, y: (c / N | 0) + 0.5 }; this.post.set(u.id, q); this.cmd({ t: 'move', ids: [u.id], x: q.x, y: q.y }); } }
      for (const [id, q] of this.post) { const u = s.get(id); if (u.dug || u.ord.t !== 'idle') continue; if (hyp(u.x - q.x, u.y - q.y) < 2 || q.tried) this.cmd({ t: 'bed', ids: [id], on: true }); else { q.tried = 1; this.cmd({ t: 'move', ids: [id], x: q.x, y: q.y }); } }
      if (cars.length > 3) { const led = new Set(), L = s.units.filter(u => u.p === P.id && ORE[u.type] && !u.dead); for (const u of s.units) if (u.p === P.id && u.ord.t === 'guard') led.add(u.ord.id); const h = led.size < 2 && L.find(u => !led.has(u.id) && s.tick - u.hit < 60 * TPS); if (h) this.cmd({ t: 'guard', ids: [cars.reduce((a, b) => U[b.type].cost < U[a.type].cost ? b : a).id], id: h.id }); }
    }
    // Badly hurt vehicles that aren't far from a depot go back to be mended, then join the next attack.
    limp(army) {
      const { s, P } = this; if (P.credits < 300) return; const bays = s.blds.filter(b => b.p === P.id && s.bay(P.id, b)); if (!bays.length) return;
      for (const u of army) if (u.hp < u.max * 0.45 && u.ord.t !== 'service' && s.canService(u)) {
        let b = null, bd = 34; for (const q of bays) { const v = hyp(q.x - u.x, q.y - u.y); if (v < bd) { bd = v; b = q; } } if (b) { this.wave.delete(u.id); this.cmd({ t: 'service', ids: [u.id], id: b.id }); }
      }
    }
    // Fast and slow units meet short of the target first, so they don't arrive one at a time.
    gather(go, t) {
      const g = this.portal(t); if (g) { this.meet = { ids: go.map(u => u.id), x: g.e.x, y: g.e.y, until: this.s.tick + 120 * TPS }; this.cmd({ t: 'warp', ids: this.meet.ids, id: g.b.id }); return; }
      const { s } = this, h = this.home, l = hyp(t.x - h.x, t.y - h.y) || 1, k = Math.max(0.3, 1 - 24 / l), c = s.nearest(h.x + (t.x - h.x) * k, h.y + (t.y - h.y) * k, s.regionOf(h)), ids = go.map(u => u.id); if (c < 0) { this.cmd({ t: 'amove', ids, x: t.x, y: t.y }); return; }
      this.meet = { ids, x: c % N + 0.5, y: (c / N | 0) + 0.5, until: s.tick + 100 * TPS }; this.cmd({ t: 'amove', ids, x: this.meet.x, y: this.meet.y });
    }
    muster() { const h = this.home, f = this.front, l = hyp(f.x - h.x, f.y - h.y) || 1; const r = () => (this.s.rnd() - 0.5) * 7; return { x: h.x + (f.x - h.x) / l * 10 + r(), y: h.y + (f.y - h.y) / l * 10 + r() }; }

    // Where someone coming from (f) would pass, about this far from home, and which way they would be heading. A straight line if there is no way by land.
    route(f, out) {
      const { s } = this, h = this.home, l = hyp(f.x - h.x, f.y - h.y) || 1, flat = { x: h.x + (f.x - h.x) / l * out, y: h.y + (f.y - h.y) / l * out, dx: (f.x - h.x) / l, dy: (f.y - h.y) / l };
      let i = s.nearest(f.x, f.y, s.regionOf(h)); if (i < 0 || !h.id) return flat; const c = s.field(-h.id, false, i), L = []; if (!(c[i] < 1e8)) return flat;
      for (let n = 0; n < 4 * N; n++) {
        const x = i % N, y = i / N | 0; L.push(i); if (hyp(x + 0.5 - h.x, y + 0.5 - h.y) <= out) break; let b = -1;
        for (let v = Math.max(0, y - 1); v <= Math.min(N - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(N - 1, x + 1); u++) { const j = v * N + u; if (c[j] < c[b < 0 ? i : b]) b = j; } if (b < 0) return flat; i = b;
      }
      const e = L[L.length - 1], a = L[Math.max(0, L.length - 6)], dx = a % N - e % N, dy = (a / N | 0) - (e / N | 0), k = hyp(dx, dy); return k ? { x: e % N + 0.5, y: (e / N | 0) + 0.5, dx: dx / k, dy: dy / k } : flat;
    }
    // Mines across the way in, each line a little to one side of the last, well out, where most attackers pass.
    dig(u) {
      const { s, P } = this; if (this.dug > 5 || s.laid(P.id, 'mine') > 8) return;
      const side = [0, -1, 1, -2, 2][this.dug % 5] * 6 + (s.rnd() - 0.5) * 3, { x: rx, y: ry, dx, dy } = this.route(this.front, 20 + s.rnd() * 2), x = rx - dy * side, y = ry + dx * side; this.dug++;
      this.cmd({ t: 'lay', ids: [u.id], k: 'mine', x: x - dy * 4, y: y + dx * 4, x2: x + dy * 4, y2: y - dx * 4 });
    }
    // A few short lengths of wall on either side of the way in, never across it, and never so that anybody is shut in
    brace() {
      const { s, P } = this; if (this.walled > 3 || this.d.tier < 2 || P.credits < 2200 || this.thrift || this.al || !s.allowed(P.id, 'wall') || s.blds.filter(b => b.p === P.id && b.wp).length < 3) return;
      const side = [1, -1, 2.4, -2.4][this.walled++], { x: rx, y: ry, dx, dy } = this.route(this.front, 13), at = k => [rx - dy * k, ry + dx * k], k = Math.sign(side) * (Math.abs(side) * 4.5 - 1.5), [x, y] = at(k), [x2, y2] = at(k + Math.sign(side) * 4), L = s.line(P.id, 'wall', x, y, x2, y2);
      if (L.length > 2 && !s.seals(L)) this.cmd({ t: 'wall', x, y, x2, y2 });
    }
    // Explosives for whatever is soft, or an engineer to a building of ours that has some on it
    sapping(u) { const b = this.soft(); if (b) this.cmd({ t: 'rig', ids: [u.id], id: b.id }); }
    rescue() {
      const { s, P } = this; for (const q of s.bombs) { const b = s.get(q.id); if (!b || b.p !== P.id || b.type === 'wall') continue; const e = s.units.find(u => this.mine(u) && u.type === 'engineer' && !u.dead && u.ord.t !== 'enter' && hyp(u.x - b.x, u.y - b.y) < 10); if (e) this.cmd({ t: 'enter', ids: [e.id], id: b.id }); }
    }

    // How well a place is guarded against aircraft (air), or against soldiers dropped beside it
    guard(q, air) { let n = 0; for (const e of this.s.blds) if (e.wp && this.foe(e) && e.up >= 1 && hyp(e.x - q.x, e.y - q.y) < (air ? 12 : 9) && (e.seen >> this.P.id & 1)) n += air ? (e.wp === 'sam' ? 1.5 : 0) : e.wp === 'sam' ? 0 : 1; if (air) for (const u of this.s.units) if (u.type === 'flak' && this.foe(u) && this.s.sees(this.P.id, u) && hyp(u.x - q.x, u.y - q.y) < 9) n += 1; else if (u.type === 'rocket' && this.foe(u) && this.s.sees(this.P.id, u) && hyp(u.x - q.x, u.y - q.y) < 6) n += 0.3; return n; }
    // Jets go out together, at whatever is worth most and guarded least
    sorties() {
      const { s, P } = this, all = s.units.filter(u => this.mine(u) && U[u.type].jet && !u.dead), J = all.filter(u => u.fs === 'park' && !u.rearm && u.ord.t === 'idle' && u.hp > u.max * 0.5); if (!J.length || J.length < Math.min(2, all.length)) return;
      const h = this.home, trouble = this.al && s.tick - this.al.at < 100; if (P.auto && s.tick < this.calm && !trouble) return; let best = null, bs = 0.55; const w = [...this.wave].map(i => s.get(i)).filter(Boolean), hot = e => !e.unit && e.wp && w.some(u => hyp(u.x - e.x, u.y - e.y) < 14); // defences in the way of an attack come first
      const see = e => e.unit ? s.sees(P.id, e) && !s.hid(P.id, e) : e.seen >> P.id & 1; for (const L of [s.units, s.blds]) for (const e of L) if (!e.dead && this.foe(e) && e.armor !== 'inf' && see(e)) {
        const c = (U[e.type] || B[e.type]).cost / 1000, v = c * Math.min(1, J.length * 300 / e.hp) * (ORE[e.type] || e.type === 'howitzer' ? 1.5 : 1) * (trouble && hyp(e.x - h.x, e.y - h.y) < 24 ? 2 : 1) * (hot(e) ? 3 : 1) - this.guard(e, true) * 0.7; if (v > bs) { bs = v; best = e; }
      }
      if (best) this.cmd({ t: 'attack', ids: J.map(u => u.id), id: best.id });
    }
    // Now and then a squad rides behind the lines to something soft. One trip at a time: get in, go, get out and attack
    raid() {
      const { s, P } = this, t = this.trip, v = t && s.get(t.id);
      if (!t) {
        if (this.d.tier < 2 || s.tick < this.tripAt || this.al) return; const w = s.units.filter(u => this.mine(u) && !u.dead && !(P.auto && u.men.length) && U[u.type].seats && !this.wave.has(u.id) && !u.goal && !s.up(u) && u.hp > u.max * 0.6).sort((a, b) => b.fly - a.fly)[0]; if (!w) return;
        const men = this.army().filter(u => u.armor === 'inf' && u.w && !u.dug && !u.bed && !this.post.has(u.id) && u.ord.t === 'idle' && !u.tgt && !this.wave.has(u.id) && hyp(u.x - w.x, u.y - w.y) < 22).slice(0, U[w.type].seats); if (men.length < 5 || !this.soft()) return;
        this.trip = { id: w.id, step: 'load', n: men.length, until: s.tick + 45 * TPS }; this.cmd({ t: 'load', ids: men.map(u => u.id), id: w.id }); return;
      }
      if (!v) { this.trip = null; this.tripAt = s.tick + 120 * TPS; return; }
      if (t.step === 'load') {
        if (v.men.length < t.n && s.tick < t.until) return; const b = v.men.length > 2 && this.soft(); if (!b) { t.step = 'out'; t.until = s.tick + 20 * TPS; this.cmd({ t: 'unload', ids: [v.id] }); return; }
        t.step = 'go'; t.to = b.id; t.until = s.tick + 150 * TPS; const c = s.nearest(b.x + (s.rnd() - 0.5) * 6, b.cy + b.h + 3, v.fly ? 0 : s.regionOf(v)); this.cmd({ t: 'move', ids: [v.id], x: c % N + 0.5, y: (c / N | 0) + 0.5 });
      } else if (t.step === 'go') { if ((v.goal || s.up(v)) && s.tick < t.until && !(!v.fly && v.hp < v.max * 0.5)) return; t.step = 'out'; t.men = v.men.map(u => u.id); t.until = s.tick + 20 * TPS; this.cmd({ t: 'unload', ids: [v.id] }); }
      else if (!v.men.length || s.tick > t.until) {
        const men = (t.men || []).filter(i => s.get(i) && !s.get(i).in), b = s.get(t.to), g = this.muster(); if (men.length) { for (const i of men) this.wave.add(i); const q = b || this.target(); if (q) this.cmd({ t: 'amove', ids: men, x: q.x, y: q.y }); }
        this.trip = null; this.tripAt = s.tick + 200 * TPS; this.cmd({ t: 'move', ids: [v.id], x: g.x, y: g.y });
      }
    }
    // Paratroopers: a squad waits in the airfield, jumps beside something soft, and goes for it. One lot at a time
    jumps() {
      const { s, P } = this; if (this.d.tier < 2) return; const q = this.squad;
      if (q && q.down) { if (s.tick < q.down) return; const men = q.ids.filter(i => s.get(i) && !s.get(i).in), b = s.get(q.to) || this.target(); if (men.length && b) { for (const i of men) this.wave.add(i); this.cmd({ t: 'amove', ids: men, x: b.x, y: b.y }); } this.squad = null; this.jumpAt = s.tick + 260 * TPS; return; }
      if (q) {
        const b = s.get(q.at); if (!b || b.dead || b.p !== P.id) { this.squad = null; return; } if (q.gone) { if (b.men.length) q.gone = 0; else if (q.ids.some(i => s.get(i) && !s.get(i).in)) q.down = s.tick + 5 * TPS; else if (!q.ids.some(i => s.get(i))) { this.squad = null; this.jumpAt = s.tick + 260 * TPS; } return; }
        if (b.men.length < q.ids.length && s.tick < q.until) return; const t = b.men.length > 3 && !this.al && this.soft(true); if (t) { const x = t.x, y = t.cy + t.h + 2.5; if (!s.canJump(P.id, b, x, y)) { q.ids = b.men.map(u => u.id); q.to = t.id; q.gone = 1; this.cmd({ t: 'jump', id: b.id, x, y }); return; } }
        if (s.tick > q.until + 60 * TPS) { this.cmd({ t: 'unload', ids: [b.id] }); this.squad = null; this.jumpAt = s.tick + 120 * TPS; } return;
      }
      if (s.tick < this.jumpAt || this.al || this.trip) return; const b = s.blds.find(b => b.p === P.id && b.type === 'airpad' && !b.dead && b.up >= 1 && !(P.auto && b.men.length) && !s.get(b.plane)); if (!b || !this.soft(true)) return;
      const men = this.army().filter(u => u.armor === 'inf' && u.w && !u.dug && !u.bed && !this.post.has(u.id) && u.ord.t === 'idle' && !u.tgt && !this.wave.has(u.id) && hyp(u.x - b.x, u.y - b.y) < 25).slice(0, B.airpad.seats); if (men.length < 6) return;
      this.squad = { at: b.id, ids: men.map(u => u.id), until: s.tick + 40 * TPS }; this.cmd({ t: 'load', ids: men.map(u => u.id), id: b.id });
    }
    soft(air) { let b = null, bs = 0; for (const q of this.s.blds) if (this.foe(q) && !q.dead && (q.seen >> this.P.id & 1)) { const v = ({ refinery: 5, power: 5, mill: 4, derrick: 4, radar: 4, lab: 4, armoury: 3, strip: 6, drones: 5, airpad: 4, works: 4, camp: 6, dynamo: 6 }[q.type] || 0) - this.guard(q) * 2 - (air ? this.guard(q, true) * 1.5 : 0) + this.s.rnd(); if (v > bs) { bs = v; b = q; } } return b; }
    spying(u) { // into the building it is likeliest to reach that has something worth taking
      const { s, P } = this; let b = null, bs = 1e9; for (const q of s.blds) if (this.foe(q) && (q.seen >> P.id & 1)) { const l = s.loot(P.id, q); if (!l) continue; let v = hyp(q.x - u.x, q.y - u.y) * 0.5 + { plan: 0, dark: 25, vets: 5, cash: 12, peek: 30, silo: 0, drone: 10 }[l.k] + s.rnd() * 10; for (const e of s.blds) if (e.p === q.p && SPY.see[e.type] && hyp(e.x - q.x, e.y - q.y) < SPY.see[e.type]) v += 12; if (v < bs) { bs = v; b = q; } }
      if (b) this.cmd({ t: 'enter', ids: [u.id], id: b.id });
    }

    // With no way left over land to the enemy it is after, the nearest broken bridge it can get to, or null. Computers mend bridges but never shoot them down
    broken() {
      const { s, P } = this, L = s.spans.filter(b => b.dead); if (!L.length || this.prey < 0) return null; const h = this.home, reg = s.regionOf(h), q = s.map.starts[s.players[this.prey].start], c = s.nearest(q.x, q.y, 0); if (c < 0 || s.region[c] === reg) return null;
      let best = null, bs = 1e9; for (const b of L) { const e = s.bank(h, b); if (!e) continue; const v = hyp(e.x - h.x, e.y - h.y); if (v < bs) { bs = v; best = b; } } return best;
    }

    // Two soldiers with nothing to do move into a house on the way to the base. Not up the watchtowers: with computers doing that, battles took 6 minutes longer and more of them never ended (test/plants.js).
    garrison() {
      const { s, P } = this, spare = s.units.filter(u => this.mine(u) && u.armor === 'inf' && u.w && !u.dead && u.ord.t === 'idle' && !this.wave.has(u.id)); if (spare.length < 7 || s.tick - (this.al ? this.al.at : -999) < 200) return;
      const h = this.home, f = this.front, l = hyp(f.x - h.x, f.y - h.y) || 1, going = e => e.men.length + s.units.reduce((n, u) => n + (u.ord.t === 'load' && u.ord.id === e.id ? 1 : 0), 0); let best = null, bs = 1e9, held = 0;
      for (const b of s.blds) {
        const own = s.known(P.id, b), n = going(b); if (b.type === 'house' && n && own !== -1 && own === P.id) held++;
        if (b.type !== 'house' || b.ruin || this.d.tier < 2 || n >= 2 || (own >= 0 && own !== P.id) || !(b.seen >> P.id & 1)) continue;
        const out = ((b.x - h.x) * (f.x - h.x) + (b.y - h.y) * (f.y - h.y)) / l, d = hyp(b.x - h.x, b.y - h.y); if (out < 8 || d > 50) continue; const v = d - n * 30; if (v < bs) { bs = v; best = b; }
      }
      if (!best || (!best.men.length && held > 0)) return; const v = u => hyp(u.x - best.x, u.y - best.y), u = spare.reduce((a, q) => v(q) < v(a) ? q : a);
      this.cmd({ t: 'load', ids: [u.id], id: best.id });
    }

    chores() {
      const { s, P } = this; this.posts(); this.cut = this.broken(); if (s.bombs.length) this.rescue(); this.brace();
      for (const b of s.blds) if (b.p === P.id && !b.fix && b.hp < b.max * 0.75 && P.credits > 400) this.cmd({ t: 'repair', id: b.id });
      for (const u of s.units) if (this.mine(u)) {
        if (ORE[u.type] && u.ord.t === 'idle') this.cmd({ t: 'harvest', ids: [u.id] });
        if (u.type === 'spy' && u.ord.t === 'idle') this.spying(u);
        if (this.cut && u.type === 'engineer' && u.ord.t !== 'mend' && !u.in) { this.cmd({ t: 'mend', ids: [u.id], id: this.cut.id }); continue; }
        if (u.type === 'sapper' && u.ord.t === 'idle' ) { if (this.dug > 5) this.sapping(u); else if (P.credits > 900) this.dig(u); }
        if (u.type === 'engineer' && u.ord.t === 'idle') {
          let b = null, bd = 1e9; for (const q of s.blds) if (q.type === 'derrick' && !s.ally(P.id, q.p) && !s.barred(P.id, q)) { const v = hyp(q.x - u.x, q.y - u.y) + (q.p >= 0 ? 40 : 0); if (v < bd) { bd = v; b = q; } }
          if (b) this.cmd({ t: 'enter', ids: [u.id], id: b.id });
        }
        if (u.type === 'mcv' && u.ord.t === 'idle' && !(P.auto && this.n('hq'))) { if (!s.deploy(u)) this.cmd({ t: 'move', ids: [u.id], x: u.x + (s.rnd() - 0.5) * 12, y: u.y + (s.rnd() - 0.5) * 12 }); }
      }
      this.garrison();
      const silo = s.blds.find(b => b.p === P.id && b.type === 'silo' && !b.dead); if (silo && P.credits > 4000 && silo.want < 1 && !s.noMissile(P.id, silo)) this.cmd({ t: 'missile', id: silo.id });
      const post = s.blds.find(b => s.station(P.id, b)); if (post) { if (P.credits > 5000 && !post.aloft && !s.noDrone(P.id, post)) this.cmd({ t: 'drone', id: post.id }); if (!s.noFlight(P.id, post)) this.cmd({ t: 'sendup', id: post.id }); } // only with money to spare, and never one after the other without a gap
      if (silo && silo.arms && !(P.auto && s.tick < this.calm)) {
        let best = null, bs = 0;
        for (const b of s.blds) if (this.foe(b) && this.knows(b)) { let v = 0; for (const c of s.blds) if (c.p === b.p && this.knows(c) && hyp(c.x - b.x, c.y - b.y) < 5) v += B[c.type].cost + 100; if (v > bs) { bs = v; best = b; } }
        if (best) this.cmd({ t: 'super', x: best.x, y: best.y });
      }
    }
  }
  G.AI = AI;
})(globalThis.G = globalThis.G || {});
