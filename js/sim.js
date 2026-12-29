// The whole battle as a deterministic simulation. It knows nothing about the
// screen: the page feeds it commands, steps it 20 times a second and draws
// whatever state it finds. Same seed + same commands = same battle, which is
// what save/resume uses today and what lockstep multiplayer would use later.
(function (G) {
  const { HOMES, ORE, TPS, PACE, WARHEAD, W, U, B, PLANTS, MISSILE, DRONE, LAY, CHARGE, SPAN, MASON, BED, DIFF, CREW, RAM, LAST, LOAD } = G.data, DIG = Math.round(10 * PACE.dig);
  const { T, N, along, across } = G.map;
  const NN = N * N, DT = 1 / TPS, INF = 1e9, FACE = [[0, 1], [-1, 0], [0, -1], [1, 0]], OUT = [Math.PI / 2, Math.PI, -Math.PI / 2, 0]; // the ways a building can face, and the same as angles
  const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
  const hyp = (a, b) => Math.sqrt(a * a + b * b);
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const turnTo = (a, b, m) => { const d = wrap(b - a); return Math.abs(d) <= m ? b : wrap(a + (d > 0 ? m : -m)); };

  // Which base each player gets. Anything missing, impossible or taken goes to the next free one.
  function places(players, n) {
    if (players.length > n) throw new Error(`This map has ${n} bases, too few for ${players.length} players`);
    const used = new Set(), seat = players.map(p => { const s = p.start; if (!Number.isInteger(s) || s < 0 || s >= n || used.has(s)) return -1; used.add(s); return s; });
    return seat.map((s, i) => { if (s >= 0) return s; s = i; while (used.has(s)) s = (s + 1) % n; used.add(s); return s; });
  }

  const discs = {}; // cell offsets inside a sight radius
  function disc(r) {
    if (discs[r]) return discs[r];
    const o = [];
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= (r + 0.4) * (r + 0.4)) o.push([x, y]);
    return (discs[r] = o);
  }

  class Sim {
    constructor(o) {
      this.o = o; // {map, seed, players:[{name,color,ai,team,start}], credits}. Same team: allies. No team: alone. start: which base, if not the one with the player's own number
      this.map = G.map.gen(o.map, o.seed, o.players.length); const seats = places(o.players, this.map.starts.length);
      this.rs = (o.seed * 7919 + 17) | 0;
      this.tick = 0; this.nid = 1; this.most = o.room || Infinity; // vehicles each player can have. Only battles saved before the limit went have one, until `free`
      this.ents = new Map(); this.units = []; this.blds = []; this.shots = [];
      this.ev = []; this.pending = []; this.log = [];
      this.ore = this.map.ore; this.gem = this.map.gem; this.oreVer = 1;
      this.occ = new Int32Array(NN);      // building id on a cell
      this.rsv = new Uint8Array(NN);      // kept clear: exits and docks
      this.felled = []; this.stump = new Uint8Array(NN); this.block = new Uint8Array(NN); this.blockH = new Uint8Array(NN); // terrain that stops ground units, and hover units
      this.decks = this.map.bridges; this.down = new Uint8Array(NN); this.shores(); // the bridges that stand, and the cells of those that don't
      this.bricks = []; this.bombs = []; // pieces of wall, and explosives about to go off: js/forts.js
      this.obs = new Map(); // mines, by cell: { i, k, p, hp, seen }. seen: one bit for each player who knows of it
      this.oreCells = []; for (let i = 0; i < NN; i++) if (this.ore[i]) this.oreCells.push(i);
      this.oreMax = Uint16Array.from(this.ore);
      this.ver = 1; this.fields = new Map(); this.regVer = 0; this.region = new Int32Array(NN); this.regionH = new Int32Array(NN);
      this.head = new Int32Array(NN); this.next = [];
      this.over = null; this.truce = 0; this.held = 0; // how many soldiers are inside something
      this.players = o.players.map((p, i) => {
        const d = p.ai ? DIFF[p.ai] : null; let mates = 1 << i; if (p.team) o.players.forEach((q, j) => { if (q.team === p.team) mates |= 1 << j; });
        return {
          mates, start: seats[i], // mates: one bit for each player on this side, this one included
          id: i, name: p.name, color: p.color, ai: p.ai || null, alive: true,
          plans: [], plants: [], hull: 1, slow: 1, vets: {}, dark: 0, peek: [], mill: false, drill: 0, most: 0, // most: buildings at their height
          credits: o.credits, supply: 0, drain: 0, low: false, radar: false,
          rate: d ? d.rate : 1, income: d ? d.income : 1,
          q: { bld: null, def: null, inf: [], veh: [], air: [] },
          expl: new Uint8Array(NN), vis: new Uint8Array(NN), last: new Int32Array(NN), // last: the tick each place was last in sight, for explorers. One cell in nine, and only kept for the first of a side
          crew: 0, stat: { built: 0, lost: 0, killed: 0, razed: 0, mined: 0, spent: 0 }, brain: null,
        };
      });
      this.players.forEach((p, i) => {
        // The first units stand in front of the base, on the side facing the middle: a = quarter turns from the bottom left corner
        const s = this.map.starts[p.start], a = s.x < N / 2 ? (s.y < N / 2 ? 1 : 0) : s.y < N / 2 ? 2 : 3, [c, d] = [[1, 0], [0, 1], [-1, 0], [0, -1]][a];
        this.addBuilding('hq', i, s.x - 1, s.y - 1, true);
        [['tank', 3.5, -2], ['buggy', 3.5, 0], ['rifle', 3, 2], ['rifle', 3.6, 2.4], ['rifle', 3, 3]].forEach(([t, x, y]) =>
          this.addUnit(t, i, s.x + 0.5 + x * c - y * d, s.y + 0.5 + x * d + y * c, wrap(Math.PI * (a / 2 - 0.25))));
        for (const [dx, dy] of disc(19)) { const x = s.x + dx, y = s.y + dy; if (x >= 0 && y >= 0 && x < N && y < N) p.expl[y * N + x] = 1; }
        if (p.ai) p.brain = new G.AI(this, p);
      });
      this.map.derricks.forEach(d => this.addBuilding('derrick', -1, d.x, d.y, true));
      for (const d of this.map.decor) { // k says which house it is (HOMES), and rot which way it faces
        const x = d.x - d.w / 2, y = d.y - d.h / 2; let ok = true; for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) { const c = (y + j) * N + x + i; if (this.map.type[c] !== T.HOUSE || this.occ[c]) ok = false; } if (ok) this.addBuilding('house', -1, x, y, true, 0, d);
      }
      this.spans = this.map.bridges.map(d => this.addSpan(d));
      this.swear(o.truce); this.power(); this.sight();
    }

    rnd() {
      let t = (this.rs = (this.rs + 0x6d2b79f5) | 0);
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    get(id) { return this.ents.get(id); }
    // Are two players on the same side? A player is their own ally. Neutral things (-1) are nobody's ally and nobody's enemy.
    ally(a, b) { return b >= 0 && (this.players[a].mates >> b & 1) === 1; }
    foe(a, b) { return b >= 0 && (this.players[a].mates >> b & 1) === 0; }
    // Whose is it? A house belongs to nobody, but whoever is inside holds it. b.spot has a bit for each player who knows that someone is in there.
    who(e) { return e.type === 'house' && e.men.length ? e.men[0].p : e.p; }
    known(p, e) { const w = this.who(e); return e.type !== 'house' || w < 0 ? w : this.ally(p, w) || e.spot >> p & 1 ? w : -1; } // as far as player p can tell
    emit(t, o) { o.t = t; this.ev.push(o); }

    // ---------- commands ----------
    issue(p, c) { this.pending.push([p, c]); }

    step() {
      this.tick++; if (this.truce) this.parley();
      const cmds = this.pending; this.pending = [];
      for (const [p, c] of cmds) { this.log.push([this.tick, p, c]); this.exec(p, c); if (this.players[p] && this.players[p].auto) this.claim(p, c); }
      for (const u of this.units) { u.px = u.x; u.py = u.y; u.pa = u.a; u.pt = u.ta; }
      for (const b of this.blds) b.pt = b.ta;
      for (const s of this.shots) { s.px = s.x; s.py = s.y; }
      for (const p of this.players) if (p.alive) { this.produce(p); if (p.brain && this.tick > 10) p.brain.think(); }
      this.hash();
      for (const u of this.units) if (!u.dead) this.unit(u);
      this.separate(); if (this.truce) this.hem();
      this.ground();
      for (const b of this.blds) if (!b.dead) this.building(b);
      if (this.bricks.length) this.brickwork(); if (this.bombs.length) this.fuses();
      if (this.held) this.riders();
      this.fly();
      this.sweep();
      if (this.tick % 5 === 0) { this.watchSpies(); this.flights(); this.sight(); }
      if (this.tick % 400 === 0) this.growOre();
      if (this.tick % 20 === 0) this.judge();
    }

    // The person's own orders while a computer stands in for them: whoever gets one stays theirs until it is done, and a little longer (AI.busy)
    claim(p, c) { if (Array.isArray(c.ids)) for (const i of c.ids) { const u = this.get(i); if (u && u.unit && u.p === p && !u.dead) { u.hand = this.tick; if (u.ord.t !== 'idle' && u.ord.t !== 'harvest') u.ord.own = 1; } } }
    // Autopilot: a computer plays for player p, or stops. It keeps the same brain, so that switching it on again doesn't start its digging and walls afresh
    autopilot(P, on) { if (P.ai || !!P.auto === on) return; P.auto = on; if (on) { P.brain = P.pilot = P.pilot || new G.AI(this, P); P.brain.take(); } else P.brain = null; this.emit('auto', { p: P.id, on }); }

    exec(p, c) {
      const P = this.players[p];
      if (!P || !P.alive) return;
      const mine = ids => ids.map(i => this.get(i)).filter(e => e && !e.dead && !e.in && e.p === p); // whoever is inside something takes no orders until they are out
      switch (c.t) {
        case 'move': case 'amove': {
          const us = mine(c.ids).filter(e => e.unit);
          this.formation(us, c.x, c.y, c.t);
          break;
        }
        case 'attack': {
          const t = this.target(c.id); if (!t || t.dead || t.ruin || this.ally(p, this.who(t)) || this.hid(p, t)) break; if (this.barred(p, t)) { this.emit('deny', { p, why: 'truce' }); break; }
          for (const u of mine(c.ids)) if (u.unit) {
            if (u.w && this.canHit(W[u.w], t)) this.order(u, { t: 'attack', id: t.id });
            else if (!t.deck && (u.w || !ORE[u.type])) this.order(u, { t: 'move', x: t.x, y: t.y });
          }
          break;
        }
        case 'stop': for (const u of mine(c.ids)) if (u.unit) this.order(u, { t: 'idle' }); break;
        case 'harvest': for (const u of mine(c.ids)) if (ORE[u.type]) { this.order(u, { t: 'harvest' }); u.hs = 'seek'; u.near = c.cell; u.cell = -1; } break;
        case 'dock': for (const u of mine(c.ids)) if (ORE[u.type]) { this.order(u, { t: 'harvest' }); u.hs = 'back'; u.ref = c.id; } break;
        case 'enter': if (this.get(c.id) && this.barred(p, this.get(c.id))) { this.emit('deny', { p, why: 'truce' }); break; } if (this.get(c.id) && this.get(c.id).type === 'wall') break; if (this.get(c.id) && this.get(c.id).deck) { this.exec(p, { t: 'mend', ids: c.ids, id: c.id }); break; } if (this.get(c.id) && this.get(c.id).type === 'house') { this.exec(p, { t: 'load', ids: c.ids, id: c.id }); break; } for (const u of mine(c.ids)) if (u.type === 'engineer' || (u.type === 'spy' && this.canSpy(p, this.get(c.id)))) this.order(u, { t: 'enter', id: c.id }); break;
        case 'mend': { const b = this.get(c.id); if (!this.canMend(b) || this.taken(p, b)) break; if (!b.deck && this.barred(p, b)) { this.emit('deny', { p, why: 'truce' }); break; } for (const u of mine(c.ids)) if (u.type === 'engineer') this.order(u, { t: 'mend', id: b.id }); break; }
        case 'load': { // into a building or vehicle with seats. If not all fit, those who make most of it go first
          const e = this.get(c.id), us = mine(c.ids).filter(u => this.mayLoad(u, e)); if (!us.length) break; if (this.barred(p, e)) { this.emit('deny', { p, why: 'truce' }); break; }
          const far = u => hyp(u.x - e.x, u.y - e.y) - (this.defOf(e).ports && u.w ? 1000 + W[u.w].range * 100 : 0); us.sort((a, b) => far(a) - far(b) || a.id - b.id);
          for (const u of us.slice(0, this.known(p, e) === p || !e.men.length ? this.free(e) : this.defOf(e).seats)) this.order(u, { t: 'load', id: e.id }); break;
        }
        case 'unload': for (const i of c.ids) { const e = this.get(i); if (e && !e.dead && e.men.length && e.men[0].p === p && !this.defOf(e).plane) this.unload(e, c.x, c.y); } break;
        case 'guard': { const L = this.get(c.id); if (this.canLead(p, L)) for (const u of mine(c.ids)) if (this.canGuard(u, L)) this.order(u, { t: 'guard', id: L.id }); break; }
        case 'explore': for (const u of mine(c.ids)) if (this.canRoam(u)) this.order(u, { t: 'explore', i: -1, tries: 0, skip: [] }); break;
        case 'patrol': { // round a path of cells, for good. One loop shared by everyone sent, so they wait for each other at each corner
          const us = mine(c.ids).filter(u => this.canRoam(u) && !u.crew && !u.dug && !(u.bed > 0)), pts = (Array.isArray(c.pts) ? c.pts : []).filter(i => Number.isInteger(i) && i >= 0 && i < NN).slice(0, 12); if (!us.length || pts.length < 2) break;
          this.leg({ pts, k: -1, ids: us.map(u => u.id), got: new Set(), at: 0 }, us); break;
        }
        case 'rig': { const b = this.get(c.id); if (this.canRig(p, b)) for (const u of mine(c.ids)) if (u.type === 'sapper') this.order(u, { t: 'rig', id: b.id }); break; }
        case 'wall': this.build(P, c); break;
        case 'bed': for (const u of mine(c.ids)) if (this.canBed(u)) this.bed(u, c.on !== false); break;
        case 'service': { const b = this.get(c.id); if (this.bay(p, b)) for (const u of mine(c.ids)) if (this.canService(u)) this.order(u, { t: 'service', id: b.id }); break; }
        case 'warp': { const b = this.get(c.id); if (!b || b.unit) break; if (this.barred(p, b)) { this.emit('deny', { p, why: 'truce' }); break; } for (const u of mine(c.ids)) if (this.canWarp(u, b) && !this.noWarp(b)) this.order(u, { t: 'warp', id: b.id }); break; }
        case 'lay': { // a line of mines, shared out among the Sappers. Or clear the enemy's round one place. add: after what they are already doing
          const give = (u, o) => { if (c.add && u.ord.t === 'lay' && !u.crew) { const q = u.ord.next = u.ord.next || [], l = q.length ? q[q.length - 1] : u.ord; if (c.path && l.k === o.k) { if (l.todo.length < 200) l.todo.push(...o.todo); return; } /* mines set one at a time make one job */ if (q.length < 20) q.push(o); } else this.order(u, o); };
          const us = mine(c.ids).filter(u => u.type === 'sapper'); if (!us.length) break;
          if (c.k === 'clear') { for (const u of us) give(u, { t: 'lay', k: 'clear', x: c.x, y: c.y, todo: [] }); break; }
          if (!Object.prototype.hasOwnProperty.call(LAY, c.k)) break; const L = c.path ? this.trail(p, c.k, c.path) : this.line(p, c.k, c.x, c.y, c.x2, c.y2); if (!L.length) { this.emit('deny', { p, why: 'lay' }); break; }
          const n = Math.ceil(L.length / us.length); us.forEach((u, i) => { const part = L.slice(i * n, (i + 1) * n); if (part.length) give(u, { t: 'lay', k: c.k, todo: part }); }); break;
        }
        case 'deploy': for (const u of mine(c.ids)) if (u.type === 'mcv') this.deploy(u); break;
        case 'free': this.most = Infinity; break;
        case 'build': this.enqueue(P, c.type, c.past); break;
        case 'cancel': this.dequeue(P, c.type); break;
        case 'place': {
          const k = B[c.type] && B[c.type].q, q = k && P.q[k];
          if (!q || q.type !== c.type || !q.ready) break;
          const r = B[c.type].spin && [1, 2, 3].includes(c.r) ? c.r : 0; if (!this.canPlace(p, c.type, c.x, c.y, r)) { this.emit('deny', { p }); break; }
          P.q[k] = null;
          const b = this.addBuilding(c.type, p, c.x, c.y, false, r);
          if (c.type === 'refinery') {
            const o = this.before(b, 0.4), h = this.addUnit('harvester', p, o.x, o.y, o.a); this.order(h, { t: 'harvest' });
          }
          break;
        }
        case 'sell': {
          const b = this.get(c.id); if (!b || b.unit || b.p !== p || b.dead) break;
          if (b.type === 'wall') { P.credits += Math.round(B.wall.cost * 0.5 * b.hp / b.max); this.emit('sell', { p, x: b.x, y: b.y, type: 'wall' }); this.crumble(b); break; }
          this.unload(b); P.credits += Math.round(B[b.type].cost * 0.5 * b.hp / b.max);
          this.emit('sell', { p, x: b.x, y: b.y, type: b.type }); this.raze(b); break;
        }
        case 'repair': { const b = this.get(c.id); if (b && b.type === 'wall' && b.p === p) { const on = !b.fix; for (const q of this.joined(b)) q.fix = on && q.hp < q.max; break; } if (b && !b.unit && b.p === p) b.fix = !b.fix && b.hp < b.max; break; }
        case 'rally': for (const b of mine(c.ids)) if (!b.unit) { b.sent = 0; b.rally = c.x >= b.cx && c.x < b.cx + b.w && c.y >= b.cy && c.y < b.cy + b.h ? null : { x: Math.min(N - 1, Math.max(1, c.x)), y: Math.min(N - 1, Math.max(1, c.y)) }; } break; // on the building itself: none
        case 'primary': { const b = this.get(c.id); if (b && b.p === p) for (const o of this.blds) if (o.p === p && o.type === b.type) o.prime = o === b; break; }
        case 'crew': this.board(P, c.id); break;
        case 'helm': { // how the driver holds the controls, until the next one. f: forward, s: steer, a: aim in radians, r: how far off the aim point is, g: 1 main gun, 2 second gun, 4 scope up, 8 sight on an aircraft
          const u = this.get(P.crew), n = v => Number.isFinite(v) ? v : 0, k = v => Math.min(1, Math.max(-1, n(v)));
          if (u && u.crew) Object.assign(u.crew, { f: k(c.f), s: k(c.s), a: wrap(k(c.a / 10) * 10), r: Math.max(1, n(c.r)), g: n(c.g) & 31 }); break;
        }
        case 'missile': { const b = this.get(c.id); if (!this.noMissile(p, b)) b.want++; break; }
        case 'scrap': { const b = this.get(c.id); if (b && b.type === 'silo' && b.p === p && !b.dead) this.scrap(b); break; }
        case 'drone': { const b = this.get(c.id); if (!this.noDrone(p, b)) b.uav = { prog: 0, paid: 0 }; break; }
        case 'undrone': { const b = this.get(c.id); if (this.station(p, b)) this.undrone(b); break; }
        case 'sendup': this.sendUp(p, this.get(c.id)); break;
        case 'jump': this.jump(p, this.get(c.id), c.x, c.y); break;
        case 'super': this.launch(P, c.x, c.y); break;
        case 'auto': this.autopilot(P, c.on !== false); break;
        case 'truce': this.vote(p, c.on !== false); break;
        case 'resign': for (const e of this.blds.concat(this.units, this.inside())) if (e.p === p) { e.hp = 0; this.kill(e, null); } break;
      }
    }

    order(u, o) {
      if (u.crew) return; // whoever is driving decides
      if (u.bed > 0 || u.dug) { if (o.t === 'attack') u.tgt = o.id; return; } // bedded in: nothing moves them, but they can pick a target within reach
      if (ORE[u.type] && o.t === 'attack') { u.tgt = o.id; return; } // the gun is for defence: it never leaves its work to chase anyone
      if (U[u.type].plane && u.ord.t === 'jump') return; // a drop plane has one job
      if (u.ref) { const r = this.get(u.ref); if (r && r.dock === u.id) r.dock = 0; }
      u.ord = o; u.tgt = u.via = 0; u.goal = null; u.stuck = 0; u.hs = o.t === 'harvest' ? 'seek' : null; u.cell = -1; u.ref = 0;
      u.ax = u.x; u.ay = u.y; if (u.ammo > 0) u.rearm = 0;
      if (o.t === 'move' || o.t === 'amove') this.go(u, o.x, o.y, o.fx, o.fy);
    }

    // Spread a group over free cells round the target so they don't fight for one spot.
    formation(us, x, y, t) {
      x = Math.min(N - 0.6, Math.max(0.6, x)); y = Math.min(N - 0.6, Math.max(0.6, y));
      const air = us.filter(u => u.fly);
      air.forEach((u, i) => {
        const r = i ? 0.75 * Math.sqrt(i) * 1.2 : 0, a = i * 2.4;
        this.order(u, { t, x: Math.min(N - 1, Math.max(1, x + G.num.cos(a) * r)), y: Math.min(N - 1, Math.max(1, y + G.num.sin(a) * r)) });
      });
      const used = new Set(); this.ranks(us.filter(u => !u.fly && !u.hov), x, y, t, used); this.ranks(us.filter(u => u.hov), x, y, t, used);
    }
    ranks(gr, x, y, t, used) {
      if (!gr.length) return;
      if (gr.length === 1 && !used.size) { used.add(-1); this.order(gr[0], { t, x, y, fx: x, fy: y }); return; }
      const hv = gr[0].hov, c = this.nearest(x, y, t === 'amove' && this.breach(gr[0], x, y) ? 0 : this.regionOf(gr[0]), hv); // on the far side of an enemy wall, if that is where they are sent to fight
      if (c < 0) return;
      const slots = [], seen = new Set([c]), qu = [c];
      const inf = gr.filter(u => u.armor === 'inf'), veh = gr.filter(u => u.armor !== 'inf');
      const need = veh.length * 2 + Math.ceil(inf.length / 2) + 1, odd = (c % N + (c / N | 0)) & 1; // vehicles take every other square, like a chessboard, and infantry stand two to a square around them
      for (let h = 0; h < qu.length && slots.length < need; h++) {
        const i = qu[h], cx = i % N, cy = (i / N) | 0;
        if (!used.has(i)) slots.push(i);
        for (let d = 0; d < 8; d += 2) {
          const nx = cx + DX[d], ny = cy + DY[d], j = ny * N + nx;
          if (nx >= 0 && ny >= 0 && nx < N && ny < N && !seen.has(j) && this.pass(j, hv)) { seen.add(j); qu.push(j); }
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
            used.add(s); const ox = per > 1 ? [-0.25, 0.25][k] : 0, oy = ox;
            this.order(u, { t, x: sx + ox, y: sy + oy, fx, fy });
          }
        }
      };
      take(veh, 1, vs); take(inf, 2, slots);
    }

    // ---------- terrain and paths ----------
    pass(i, hov) { return !(hov ? this.blockH : this.block)[i] && !this.occ[i]; }
    passAt(x, y, hov) { return x >= 0 && y >= 0 && x < N && y < N && this.pass((y | 0) * N + (x | 0), hov); }
    regions() { if (this.regVer !== this.ver) { this.regVer = this.ver; this.flood(this.region, 0); this.flood(this.regionH, 1); } }
    flood(R, hov) { // number the areas that connect
      R.fill(0); let n = 0; const st = [], blk = hov ? this.blockH : this.block, occ = this.occ, open = i => !R[i] && !blk[i] && !occ[i];
      for (let s = 0; s < NN; s++) {
        if (!open(s)) continue;
        R[s] = ++n; st.push(s);
        while (st.length) {
          const i = st.pop(), x = i % N;
          if (i >= N && open(i - N)) { R[i - N] = n; st.push(i - N); }
          if (i < NN - N && open(i + N)) { R[i + N] = n; st.push(i + N); }
          if (x > 0 && open(i - 1)) { R[i - 1] = n; st.push(i - 1); }
          if (x < N - 1 && open(i + 1)) { R[i + 1] = n; st.push(i + 1); }
        }
      }
    }
    regionOf(u) {
      this.regions(); const R = u.hov ? this.regionH : this.region;
      const r = R[(u.y | 0) * N + (u.x | 0)];
      if (r) return r;
      const c = this.nearest(u.x, u.y, 0, u.hov); return c < 0 ? 0 : R[c];
    }
    // closest passable cell to a point (in one region, if given)
    nearest(x, y, reg, hov) {
      this.regions(); const R = hov ? this.regionH : this.region;
      const cx = x | 0, cy = y | 0, z = this.truce && !reg && cx >= 0 && cy >= 0 && cx < N && cy < N ? this.zone[cy * N + cx] : -1; // during a truce, never on the far side of the border
      let best = -1, bd = INF;
      for (let r = 0; r < N; r++) {
        if (best >= 0 && r > bd + 1) break;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const i = ny * N + nx; if (!this.pass(i, hov) || (reg && R[i] !== reg) || (z >= 0 && this.zone[i] !== z)) continue;
          const d = hyp(nx + 0.5 - x, ny + 0.5 - y); if (d < bd) { bd = d; best = i; }
        }
      }
      return best;
    }
    // Distance-to-goal map shared by everything heading to the same place.
    // Worked out only as far as the cell that asks (`here`), and carried on from there if a farther one asks later. Every cell nearer than `here` is
    // final and the rest read as farther or INF, so only ever walk downhill from `here`: the way it goes is then the same as with the whole map done.
    field(goal, hov, here) {
      const key = hov ? goal + 0.5 : goal; let f = this.fields.get(key);
      if (!f || f.ver !== this.ver) {
        // A ring of buckets, one per distance. No step costs more than 19, so 20 are enough.
        const c = new Int32Array(NN).fill(INF), bk = Array.from({ length: 20 }, () => []), g = goal < 0 ? this.get(-goal) : null, put = i => { c[i] = 0; bk[0].push(i); };
        if (g) { for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) put((g.cy + y) * N + g.cx + x); } else put(goal);
        if (this.fields.size > 90) {
          let old = null, ot = INF; for (const [k, q] of this.fields) if (q.ver !== this.ver || q.used < ot) { old = k; ot = q.ver !== this.ver ? -1 : q.used; }
          this.fields.delete(old);
        }
        f = { c, ver: this.ver, used: 0, bk, v: 0, left: bk[0].length }; this.fields.set(key, f);
      }
      f.used = this.tick; if (f.left && f.c[here] > f.v) this.spread(f, hov, here);
      return f.c;
    }
    spread(f, hov, here) {
      const { c, bk } = f, block = hov ? this.blockH : this.block, occ = this.occ, edges = this.walls(hov); let { v, left } = f;
      const put = (i, t) => { c[i] = t; bk[t % 20].push(i); left++; };
      for (; left > 0 && c[here] > v; v++) {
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
      f.v = v; f.left = left; if (!left) f.bk = null;
    }
    walls(hov) { // cells beside a wall cost a little more, so nobody scrapes along it
      if (this.edgeVer !== this.ver) {
        this.edgeVer = this.ver; this.edges = [0, 1].map(h => {
          const e = new Uint8Array(NN);
          for (let i = 0; i < NN; i++) {
            const a = i % N;
            if ((a > 0 && !this.pass(i - 1, h)) || (a < N - 1 && !this.pass(i + 1, h)) || (i >= N && !this.pass(i - N, h)) || (i < NN - N && !this.pass(i + N, h))) e[i] = 5;
          } return e;
        });
      }
      return this.edges[hov ? 1 : 0];
    }
    clear(x0, y0, x1, y1, hov) { // straight drive with a little shoulder room
      const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy); if (d < 0.01) return true;
      const n = Math.ceil(d / 0.35), ox = -dy / d * 0.3, oy = dx / d * 0.3;
      for (let i = 1; i <= n; i++) {
        const x = x0 + dx * i / n, y = y0 + dy * i / n;
        if (!this.passAt(x + ox, y + oy, hov) || !this.passAt(x - ox, y - oy, hov)) return false;
      }
      return true;
    }
    go(u, x, y, fx, fy) {
      if (u.fly) { u.goal = { x, y }; return; }
      const reg = this.regionOf(u), hov = u.hov, R = hov ? this.regionH : this.region;
      let i = (y | 0) * N + (x | 0);
      if (!this.pass(i, hov) || R[i] !== reg) { i = this.nearest(x, y, reg, hov); if (i < 0) { u.goal = null; return; } x = i % N + 0.5; y = ((i / N) | 0) + 0.5; }
      let k = i;
      if (fx !== undefined) { const j = (fy | 0) * N + (fx | 0); if (this.pass(j, hov) && R[j] === reg) k = j; }
      u.goal = { x, y, k }; u.wp = null;
    }
    goBuilding(u, b) {
      if (u.fly) { u.goal = { x: b.x, y: b.y }; return; }
      u.goal = { x: b.x, y: b.y, k: -b.id }; u.wp = null;
    }

    drive(u) {
      const g = u.goal, d = U[u.type], hov = u.hov, top = d.speed;
      if (!g) { u.sp = 0; return; }
      if (u.fly) {
        const dx = g.x - u.x, dy = g.y - u.y, l = hyp(dx, dy);
        if (l < 0.25) { u.goal = null; u.sp = 0; return; }
        if (!u.tgt) u.a = turnTo(u.a, G.num.atan2(dy, dx), d.turn * DT);
        const s = Math.min(l, top * DT * Math.min(1, 0.25 + l / 2.5));
        u.x += dx / l * s; u.y += dy / l * s; u.sp = s; return;
      }
      if (g.k < 0 && !this.get(-g.k)) { u.goal = null; return; }
      const here = (u.y | 0) * N + (u.x | 0), inside = !this.pass(here, hov);
      if (!inside && !u.out && (!u.wp || (this.tick + u.id) % 4 === 0)) {
        if (g.k >= 0 && this.clear(u.x, u.y, g.x, g.y, hov)) u.wp = { x: g.x, y: g.y, end: 1 };
        else {
          const f = this.field(g.k, hov, here); let i = here, far = null;
          if (f[i] >= INF) { this.go(u, g.x, g.y); if (!u.goal || f[i] >= INF && u.goal.k === g.k) { u.goal = null; return; } }
          for (let s = 0; s < 9; s++) {
            const x = i % N, y = (i / N) | 0; let bi = -1, bc = f[i];
            for (let q = 0; q < 8; q++) {
              const nx = x + DX[q], ny = y + DY[q]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
              const j = ny * N + nx; if (f[j] >= bc || !this.pass(j, hov)) continue;
              if (q & 1 && (!this.pass(y * N + nx, hov) || !this.pass(ny * N + x, hov))) continue;
              bc = f[j]; bi = j;
            }
            if (bi < 0) break;
            i = bi; const wx = i % N + 0.5, wy = ((i / N) | 0) + 0.5;
            if (!far || this.clear(u.x, u.y, wx, wy, hov)) far = { x: wx, y: wy }; else break;
          }
          if (!far) { // at the bottom of the field
            if (g.k >= 0 && !(here === g.k && (g.x | 0) === here % N && (g.y | 0) === ((here / N) | 0))) { u.goal = null; return; }
            far = { x: g.x, y: g.y };
          }
          u.wp = far;
        }
      }
      let wp = u.wp;
      if (inside && !u.out) { const c = this.nearest(u.x, u.y, 0, hov); wp = c < 0 ? null : { x: c % N + 0.5, y: ((c / N) | 0) + 0.5 }; }
      if (u.aside) { if (this.tick > u.aside.t || inside || !this.clear(u.x, u.y, u.aside.x, u.aside.y, hov)) u.aside = null; else wp = u.aside; } // stuck in a crowd: drives a little way off to one side, and tries again
      if (u.out) wp = u.out;
      if (!wp) return;
      if (!u.out && !hov && this.decks.length) { wp = { x: wp.x, y: wp.y, end: wp.end }; this.deck(wp, u.r, 3); }
      const dx = wp.x - u.x, dy = wp.y - u.y, l = hyp(dx, dy);
      if (l < 0.12) {
        if (u.out) { u.out = null; return; }
        if (wp === u.aside) { u.aside = null; return; } if (wp.end) { u.goal = null; u.sp = 0; return; }
        u.wp = null; return;
      }
      const want = G.num.atan2(dy, dx); let sp = top * DT;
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
        if (m < top * 0.5 * 0.2) u.stuck++; else u.stuck = Math.max(0, u.stuck - 1);
        const left = hyp(g.x - u.x, g.y - u.y);
        if (u.stuck > 2 && left < 2.2 && g.k >= 0 && !u.hs) { u.goal = null; u.stuck = 0; }
        else if (u.stuck > 5) { u.wp = null; const jx = (this.rnd() - 0.5) * 0.7, jy = (this.rnd() - 0.5) * 0.7; if (d.turn && !hov) u.aside = { x: u.x + jx * 3, y: u.y + jy * 3, t: this.tick + 14 }; else this.shift(u, jx, jy); if (u.stuck > 24) { u.stuck = 0; if (g.k >= 0 && !u.hs) u.goal = null; } }
      }
    }
    // Keep a point at least r inside the railings. The lane opens out at each end, so units funnel in rather than snap.
    deck(p, r, reach) {
      for (const b of this.decks) {
        const dx = p.x - b.x, dy = p.y - b.y, al = along(b, dx, dy), ac = across(b, dx, dy), e = Math.abs(al) - (b.len / 2 - 1.2); if (e > 1.2) continue;
        const lim = b.w / 2 - 0.18 - r + Math.max(0, e), over = Math.abs(ac) - lim; if (over <= 0 || over > reach) continue;
        const s = ac > 0 ? -over : over, k = s * Math.SQRT1_2; if (b.dir === 1) { p.x -= k; p.y += k; } else if (b.dir === 2) p.y += s; else if (b.dir === 3) p.x -= s; else { p.x += k; p.y += k; } return;
      }
    }
    shift(u, dx, dy) {
      if (u.fly) { u.x = Math.min(N - 0.5, Math.max(0.5, u.x + dx)); u.y = Math.min(N - 0.5, Math.max(0.5, u.y + dy)); return; }
      const free = u.out || !this.passAt(u.x, u.y, u.hov), px = u.x, py = u.y;
      const m = 0.2, ok = (x, y) => x > 0.3 && y > 0.3 && x < N - 0.3 && y < N - 0.3 && (free || this.passAt(x, y, u.hov));
      if (ok(u.x + dx + Math.sign(dx) * m, u.y) && ok(u.x + dx, u.y)) u.x += dx;
      if (ok(u.x, u.y + dy + Math.sign(dy) * m) && ok(u.x, u.y + dy)) u.y += dy;
      if (u.hov) return;
      this.deck(u, u.r, 0.4); if (this.beside(u.x, u.y, u.r) && !this.beside(px, py, u.r)) { u.x = px; u.y = py; } // a crowd can't shove anyone in from the side of a bridge
    }
    byBridge(x, y) { for (const b of this.decks) { const dx = x - b.x, dy = y - b.y; if (Math.abs(along(b, dx, dy)) < b.len / 2 + 0.5 && Math.abs(across(b, dx, dy)) < b.w / 2 + 1.4) return true; } return false; }
    beside(x, y, r) {
      for (const b of this.decks) { const dx = x - b.x, dy = y - b.y; if (Math.abs(along(b, dx, dy)) < b.len / 2 - 1.2) { const c = Math.abs(across(b, dx, dy)); if (c > b.w / 2 - 0.17 - r && c < b.w / 2 + 1.2) return true; } } return false;
    }

    // ---------- bridges that can fall ----------
    // A bridge belongs to nobody and is not in this.blds, so nobody fires at one unless told to. sim.spans has them all, in the order of map.bridges.
    // dead: it is down, and hp is then how far engineers have got with it. deck: its place on the map. cells: the squares that are gone with it.
    addSpan(d) {
      const cells = []; for (let i = 0; i < NN; i++) if (this.map.type[i] === T.BRIDGE) { const x = i % N + 0.5 - d.x, y = (i / N | 0) + 0.5 - d.y; if (Math.abs(along(d, x, y)) < d.len / 2 + 0.5 && Math.abs(across(d, x, y)) < d.w / 2 + 1.4) cells.push(i); }
      const [ux, uy] = this.lane(d), w = Math.abs(ux) * d.len + Math.abs(uy) * d.w, h = Math.abs(uy) * d.len + Math.abs(ux) * d.w, hp = B.bridge.hp;
      const b = { id: this.nid++, type: 'bridge', deck: d, cells, p: -1, x: d.x, y: d.y, cx: d.x - w / 2, cy: d.y - h / 2, w, h, hp, max: hp, armor: 'bldg', up: 1, seen: -1, men: [], spot: 0, rank: 0, stun: 0, hit: -99, ta: 0 }; this.ents.set(b.id, b); return b;
    }
    lane(d) { return d.dir === 1 ? [Math.SQRT1_2, Math.SQRT1_2] : d.dir === 2 ? [1, 0] : d.dir === 3 ? [0, 1] : [Math.SQRT1_2, -Math.SQRT1_2]; } // which way a bridge points
    shores() { // what stops ground units (block) and hover units (blockH). Houses are buildings, and leave open ground when they fall
      const t = this.map.type; for (let i = 0; i < NN; i++) {
        const land = t[i] === T.GROUND || t[i] === T.HOUSE || this.stump[i] === 1, gone = this.down[i] === 1; this.block[i] = land || (t[i] === T.BRIDGE && !gone) ? 0 : 1;
        this.blockH[i] = land || ((t[i] === T.WATER || gone) && !this.byBridge(i % N + 0.5, (i / N | 0) + 0.5)) ? 0 : 1; // hover units also cross water, but keep clear of bridges, which are walled off by their railings
      }
      if (this.truce) this.fence();
    }
    redeck() { this.decks = this.spans.filter(b => !b.dead).map(b => b.deck); this.down.fill(0); for (const b of this.spans) if (b.dead) for (const i of b.cells) this.down[i] = 1; this.shores(); this.ver++; }
    onSpan(b, u) { return !u.fly && !u.hov && b.cells.includes((u.y | 0) * N + (u.x | 0)); }
    collapse(b, by) { // everything on it goes down with it, whoever it belongs to
      b.dead = 1; b.hp = 0; this.redeck(); for (const i of b.cells) { const o = this.obs.get(i); if (o) this.unlay(o, 'shell'); } this.emit('span', { x: b.x, y: b.y, id: b.id, up: 0 });
      for (const u of this.units.slice()) if (!u.dead && !this.up(u) && !u.hov && b.cells.includes((u.y | 0) * N + (u.x | 0))) { u.hp = 0; u.sunk = 1; this.kill(u, by); }
    }
    canMend(b) { return !!b && (!!b.deck || (b.type === 'house' && !b.dead)) && b.hp < b.max; } // bridges and village houses, whether damaged or down
    taken(p, b) { const o = b.deck ? -1 : this.known(p, b); return o >= 0 && this.foe(p, o); } // an enemy sits in it, as far as player p can tell: nobody mends it for them
    bank(u, b) { // the nearer end of a bridge that a unit can get to, or null
      const [ux, uy] = this.lane(b.deck), reg = this.regionOf(u); let best = null, bs = INF;
      for (const s of [-1, 1]) { const x = b.x + ux * s * (b.deck.len / 2 - 0.4), y = b.y + uy * s * (b.deck.len / 2 - 0.4), c = this.nearest(x, y, reg, u.hov); if (c < 0) continue; const p = { x: c % N + 0.5, y: (c / N | 0) + 0.5 }; if (hyp(p.x - x, p.y - y) > 2) continue; const v = hyp(p.x - u.x, p.y - u.y); if (v < bs) { bs = v; best = p; } }
      return best;
    }
    mending(u, o) { // an engineer at work on a bridge, from the bank, or beside a house. Several work faster, and what is done stays done
      const b = this.get(o.id); if (!this.canMend(b) || this.taken(u.p, b) || (o.lost || 0) > 6) { this.order(u, { t: 'idle' }); return; }
      if (this.gap(u, b) > (o.at ? 0.9 : 0.5)) { o.at = 0; if (!u.goal) { o.lost = (o.lost || 0) + 1; const e = b.deck && this.bank(u, b); if (!b.deck) this.goBuilding(u, b); else if (e) this.go(u, e.x, e.y); else o.lost = 9; } return; }
      o.at = 1; o.lost = 0; o.busy = this.tick; u.goal = null; u.sp = 0; u.a = turnTo(u.a, G.num.atan2(b.y - u.y, b.x - u.x), 0.4); this.raise(u, b);
    }
    raise(u, b) { // one engineer's work for one tick
      b.hp = Math.min(b.max, b.hp + (b.deck ? b.max / SPAN.time : MASON) / TPS); if (b.hp < b.max) return;
      if (b.deck) { if (b.dead) { b.dead = 0; this.redeck(); } this.emit('span', { x: b.x, y: b.y, id: b.id, up: 1 }); return; }
      const ruin = b.ruin; b.ruin = 0; this.emit('home', { p: u.p, x: b.x, y: b.y, id: b.id, ruin }); // a house again, and still nobody's
    }

    hash() {
      this.head.fill(-1); const U_ = this.units; this.next.length = U_.length;
      for (let i = 0; i < U_.length; i++) { const u = U_[i], c = (u.y | 0) * N + (u.x | 0); this.next[i] = this.head[c]; this.head[c] = i; }
    }
    separate() {
      this.hash();
      const L = this.units;
      for (let i = 0; i < L.length; i++) {
        const a = L[i]; if (a.dead || a.ghost || a.out || a.home) continue;
        const cx = a.x | 0, cy = a.y | 0, k = a.armor === 'inf' ? 1 : 2; // two vehicles can touch from two cells apart
        for (let y = Math.max(0, cy - k); y <= Math.min(N - 1, cy + k); y++) for (let x = Math.max(0, cx - k); x <= Math.min(N - 1, cx + k); x++) {
          for (let j = this.head[y * N + x]; j >= 0; j = this.next[j]) {
            if (j <= i) continue;
            const b = L[j]; if (b.dead || b.ghost || b.out || b.home || this.up(a) !== this.up(b)) continue;
            let dx = b.x - a.x, dy = b.y - a.y; const touch = a.r + b.r, r = touch + (a.armor === 'inf' && b.armor === 'inf' ? 0.2 : 0.15), d2 = dx * dx + dy * dy; // keep some ground between neighbours, so a crowd still reads as separate units
            if (d2 >= r * r) continue;
            if (a.p !== b.p && d2 < touch * touch && this.foe(a.p, b.p) && !this.hid(a.p, b) && !this.hid(b.p, a)) {
              if (a.crush && b.armor === 'inf' && a.sp > 0.02) { this.squash(b, a); continue; }
              if (b.crush && a.armor === 'inf' && b.sp > 0.02) { this.squash(a, b); break; }
            }
            let d = Math.sqrt(d2); if (d < 0.001) { dx = 0.01 * ((a.id % 3) - 1) + 0.005; dy = 0.01; d = hyp(dx, dy); }
            if ((a.bed > 0 || b.bed > 0) && !this.foe(a.p, b.p)) continue; // friends step over sandbags
            if (a.armor !== 'inf' && b.armor !== 'inf' && !a.crew && !b.crew && !this.up(a)) { this.jostle(a, b, dx / d, dy / d, d, touch); continue; }
            const push = Math.min(0.12, (r - d) * 0.5);
            let wa = 0.5; if (a.goal && !b.goal) wa = 0.25; else if (b.goal && !a.goal) wa = 0.75;
            if (a.armor === 'inf' && b.armor !== 'inf') wa = 0.95; else if (b.armor === 'inf' && a.armor !== 'inf') wa = 0.05;
            if (a.crew && b.armor !== 'inf' && a.armor !== 'inf' || b.crew && a.armor !== 'inf' && b.armor !== 'inf') wa = this.mass(b) / (this.mass(a) + this.mass(b)); // with a person at the wheel, weight decides who gives way
            if (a.bed > 0) wa = 0; else if (b.bed > 0) wa = 1; // bedded in: only the other one gives way
            // slide past each other rather than meeting head-on
            const s = a.goal && b.goal ? 0.35 : 0;
            const ux = dx / d, uy = dy / d;
            if (!(a.bed > 0)) this.shift(a, (-ux - uy * -s) * push * 2 * wa, (-uy + ux * -s) * push * 2 * wa);
            if (!(b.bed > 0)) this.shift(b, (ux + uy * -s) * push * 2 * (1 - wa), (uy - ux * -s) * push * 2 * (1 - wa));
          }
        }
      }
      for (const u of L) if (u.jx || u.jy) this.yield_(u);
    }
    // Two vehicles too close: what each should give way by, added up over everyone near and eased in by yield_, so that a group settles rather than shivers.
    // One that has stopped and is shooting stands its ground, and whoever wants past goes round. Parked ones don't mind being close, only touching
    jostle(a, b, ux, uy, d, touch) {
      const parked = !a.goal && !b.goal, over = touch + (parked ? 0 : 0.15) - d; if (over <= 0) return; const push = Math.min(0.12, over * 0.3 + Math.max(0, touch - d) * 0.4);
      const firm = u => !u.goal && !!u.tgt; let wa = 0.5; if (a.goal && !b.goal) wa = firm(b) ? 0.7 : 0.4; else if (b.goal && !a.goal) wa = firm(a) ? 0.3 : 0.6;
      const s = a.goal && b.goal ? 0.35 : 0, A = push * 2 * wa, B_ = push * 2 * (1 - wa); // slide past each other rather than meeting head-on
      a.jx = (a.jx || 0) + (-ux + uy * s) * A; a.jy = (a.jy || 0) + (-uy - ux * s) * A; b.jx = (b.jx || 0) + (ux - uy * s) * B_; b.jy = (b.jy || 0) + (uy + ux * s) * B_;
    }
    yield_(u) { // mostly along its own hull: tracks and wheels don't go sideways, unless there is no other way
      const ca = G.num.cos(u.a), sa = G.num.sin(u.a), hov = u.hov, f = u.jx * ca + u.jy * sa, l = (u.jy * ca - u.jx * sa) * (hov ? 1 : 0.65), lim = (v, m) => Math.max(-m, Math.min(m, v)), old = u.jl || 0; u.jx = u.jy = 0;
      u.jf = (u.jf || 0) * 0.7 + f * 0.3; u.jl = lim(old * 0.7 + l * 0.3, 0.035); const F = lim(u.jf, 0.08); if (Math.abs(F) + Math.abs(u.jl) > 0.002) this.shift(u, ca * F - sa * u.jl, sa * F + ca * u.jl);
    }
    squash(v, by) { if (by.crew) this.emit('strike', { p: by.p, id: v.id, type: v.type, n: Math.ceil(v.hp), where: 'over', dead: true }); v.hp = 0; v.flat = 1; this.kill(v, by); }

    // ---------- room for vehicles ----------
    // Following: stay near another unit of ours or an ally's, and fight whatever threatens it. Nobody can follow someone who is following them
    canLead(p, e) { return !!e && !!e.unit && !e.dead && this.ally(p, e.p); }
    canGuard(u, L) { if (!u.unit || ORE[u.type] || u.type === 'mcv' || U[u.type].plane || U[u.type].jet || U[u.type].lands) return false; for (let e = L, n = 0; e; n++) { if (e === u || n > 50) return false; e = e.ord.t === 'guard' ? this.get(e.ord.id) : null; } return true; }
    canRoam(u) { return this.canGuard(u, null); }
    // Patrolling is an attack-move (amove) that carries a loop. leg: everyone sets off for the next corner. corner: this one is there
    leg(L, us) { L.k = (L.k + 1) % L.pts.length; L.got.clear(); L.at = 0; const i = L.pts[L.k]; this.formation(us, i % N + 0.5, (i / N | 0) + 0.5, 'amove'); for (const u of us) if (u.ord.t === 'amove') u.ord.loop = L; }
    corner(u) {
      const L = u.ord.loop; if (!L) { this.order(u, { t: 'idle' }); return; } L.got.add(u.id); if (!L.at) L.at = this.tick;
      const us = L.ids.map(i => this.get(i)).filter(e => e && !e.dead && !e.in && e.ord.loop === L); if (us.every(e => L.got.has(e.id)) || this.tick - L.at > 12 * TPS) this.leg(L, us);
    }
    // Exploring: on to the nearest ground this side hasn't seen, away from where its other explorers are heading. When none is left, on to what nobody has looked at for longest, for as long as the order stands. Looks at one cell in nine, and only when it needs somewhere new
    explore(u, o) {
      const P = this.players[u.p]; if (o.i >= 0 && (this.tick + u.id) % 10 === 0 && (o.again ? P.vis : P.expl)[o.i]) o.i = -1;
      if (o.i >= 0 && !u.goal) { if (++o.tries > 3) { if (o.skip.length < 60) o.skip.push(o.i); o.i = -1; } else this.go(u, o.i % N + 0.5, (o.i / N | 0) + 0.5); }
      if (o.i >= 0 || (this.tick + u.id) % 6 || o.rest > this.tick) return; // a crowd takes turns to choose
      const seen = this.players.find(q => P.mates >> q.id & 1).last, reg = u.fly ? 0 : this.regionOf(u), R = u.hov ? this.regionH : this.region, busy = this.units.filter(e => e !== u && !e.dead && e.p === u.p && e.ord.t === 'explore' && e.ord.i >= 0).map(e => e.ord.i); let b = -1, bd = INF, r = -1, rs = 0;
      for (let y = 1; y < N; y += 3) for (let x = 1; x < N; x += 3) {
        const i = y * N + x; if (P.vis[i] || (P.expl[i] && b >= 0) || (!u.fly && (R[i] !== reg || !this.pass(i, u.hov))) || o.skip.includes(i) || !this.within(u.p, x, y)) continue;
        let d = hyp(x - u.x, y - u.y); if (!P.expl[i] && d >= bd) continue; for (const j of busy) { const g = hyp(j % N - x, (j / N | 0) - y); if (g < 24) d += 24 - g; }
        if (!P.expl[i]) { if (d < bd) { bd = d; b = i; } } else { const v = (this.tick - seen[i]) / (d + 10); if (v > rs) { rs = v; r = i; } }
      }
      if (b < 0) { if (!o.again) { o.again = 1; this.emit('explored', { p: u.p, id: u.id, x: u.x, y: u.y }); } b = r; }
      if (b < 0) { o.skip = []; o.rest = this.tick + 2 * TPS; return; } // everything is in sight, or out of reach: look again shortly
      o.i = b; o.tries = 0; this.go(u, b % N + 0.5, (b / N | 0) + 0.5);
    }
    guard(u, o, w) {
      const L = this.get(o.id); if (!this.canLead(u.p, L)) { this.order(u, { t: 'idle' }); return; }
      const d = hyp(L.x - u.x, L.y - u.y), every = (this.tick + u.id) % 8 === 0; let t = null;
      if (w && !(u.ammo <= 0 && U[u.type].ammo)) {
        t = u.tgt ? this.valid(u, w, u.tgt) : null;
        if (every && this.tick - L.hit < 60 && L.foe) { const f = this.valid(u, w, L.foe); if (f && hyp(f.x - L.x, f.y - L.y) < 10) t = f; }
        if (every && !t) t = this.scan(u, w, 2, false);
        if (t && this.gap(u, t) > this.reach(w, t) && hyp(t.x - L.x, t.y - L.y) > 10) t = null; u.tgt = t ? t.id : 0;
        if (t && d < 7) { this.engage(u, w, t, true); return; } if (t && U[u.type].turret && this.gap(u, t) <= this.reach(w, t)) this.engage(u, w, t, false);
      }
      if (d > 3) { if (!u.goal || (this.tick + u.id) % 15 === 0) { if (u.fly) u.goal = { x: L.x, y: L.y }; else this.go(u, L.x, L.y); } } else if (d < 2.2 || !(L.sp > 0.01)) u.goal = null;
    }
    // Soldiers behind sandbags. u.dug: told to be there. u.bed: how far they have got, 0 to 1. They stay put until told to pack up
    canBed(u) { return u.unit && !u.dead && !u.in && u.armor === 'inf' && !!u.w && !(u.land > this.tick) && !this.byBridge(u.x, u.y); }
    bed(u, on) { if (on && !u.dug) { if (!u.bed) this.order(u, { t: 'idle' }); u.dug = 1; u.tgt = 0; u.goal = null; } else if (!on) u.dug = 0; }
    settle(u) { u.bed = u.dug ? Math.min(1, u.bed + DT / BED.dig) : Math.max(0, u.bed - DT / BED.out); }
    bedded(u, w) {
      u.goal = null; u.sp = 0; this.settle(u);
      if (u.bed < 1) { u.tgt = 0; return; }
      let t = u.tgt ? this.valid(u, w, u.tgt) : null; if (t && this.gap(u, t) > this.reach(w, t)) t = null;
      if ((this.tick + u.id) % 8 === 0 && (!t || (!t.unit && !t.wp))) { const s = this.scan(u, w, 0, true); if (s && (!t || s.unit || s.wp)) t = s; }
      u.tgt = t ? t.id : 0; if (t) this.engage(u, w, t, false); u.ta = u.a;
    }
    // Aircraft need room at airfields. Vehicles don't, except in the older saves that `most` is for: there all but harvesters and mobile HQs count.
    needs(type) { const d = U[type]; return !d.q || d.q === 'inf' || ORE[type] || type === 'mcv' ? 0 : d.room || 1; }
    // kind: 0 vehicles, 1 aircraft at airfields, 2 jets, which need a runway
    berths(type) { const d = U[type]; return d.jet ? 2 : d.fly ? 1 : 0; }
    room(p, kind = 0) { // [taken, total]
      let a = 0, b = 0; for (const u of this.units) if (u.p === p && !u.dead && this.berths(u.type) === kind) a += this.needs(u.type);
      if (!kind) return [a, this.most]; for (const q of this.blds) if (q.p === p && !q.dead && q.up >= 1) b += B[q.type][kind > 1 ? 'jets' : 'hangar'] || 0; return [a, b];
    }
    fits(p, type) { const n = this.needs(type); if (!n) return true; const [a, b] = this.room(p, this.berths(type)); return a + n <= b; }

    // ---------- a vehicle driven by a person, or a soldier walked by one ----------
    // One for each player. Anything else as the id gets out.
    board(P, id) {
      const was = this.get(P.crew), u = this.get(id); if (was && was.crew) { const k = was.crew.was; was.crew = null; this.order(was, { t: k }); } P.crew = 0;
      if (!u || !u.unit || u.dead || u.p !== P.id || !CREW[u.type] || u.land > this.tick || (u.in && !this.defOf(this.get(u.in)).ports)) return;
      const k = u.ord.t === 'harvest' ? 'harvest' : 'idle'; this.order(u, { t: 'idle' }); if (u.bay) u.bay = u.ghost = 0; u.crew = { f: 0, s: 0, a: u.ta, r: 5, g: 0, v: 0, l: 0, w: 0, th: 0, daze: 0, pf: 0, go: 0, tow: 0, tw: 0, wall: -99, ram: -99, rid: 0, mg: 0, pg: 0, was: k }; // was: what it goes back to
      P.crew = u.id; this.emit('crew', { p: P.id, id: u.id });
    }
    walk(u, c, K) { // a soldier: goes where the keys say, relative to where they look, and shoots along the line of sight
      const e = u.in && this.get(u.in), room = e && e.type === 'house', still = (u.in && !room) || u.bed > 0 || u.dug, D = U[u.type], press = c.g & 16 && !c.pg; c.pg = c.g & 16; if (!c.pg) c.rig = 0; if (e) { u.px = u.x; u.py = u.y; } if (u.bed > 0 || u.dug) this.settle(u); // up a tower or behind sandbags there is nowhere to walk
      const top = D.speed * K.speed * (c.g & 4 ? K.scope : 1), l = Math.max(1, hyp(c.f, c.s)), near = (v, t) => { const m = (Math.abs(t) < Math.abs(v) ? K.brake : K.pull) * DT; return Math.abs(t - v) <= m ? t : v + Math.sign(t - v) * m; };
      c.v = near(c.v, still ? 0 : c.f / l * top * (c.f < 0 ? K.back : 1)); c.w = near(c.w, still ? 0 : c.s / l * top * 0.8); u.a = u.ta = c.a; u.tgt = 0; const ca = G.num.cos(c.a), sa = G.num.sin(c.a), x = u.x, y = u.y;
      const dx = (ca * c.v - sa * c.w) * DT, dy = (sa * c.v + ca * c.w) * DT;
      if (room) { const p = this.inRoom(e, u.x + dx, u.y + dy); u.x = p.x; u.y = p.y; } else if (dx || dy) this.shift(u, dx, dy); u.sp = hyp(u.x - x, u.y - y); u.goal = !u.in && u.sp > 0.01 ? { x: u.x, y: u.y, k: 0 } : null;
      if (D.heal && !u.in && (this.tick + u.id) % 10 === 0) this.mend(u, D.heal);
      if (u.in) { if (press && this.leave(u)) return; } else if (c.g & 16 && !still && this.use(u, press)) return;
      const w = W[u.w]; if (!w || !(c.g & 1) || u.cd > 0) return; const H = e ? this.defOf(e) : {}, R = K.range * (H.high || 1), off = u.sp > 0.01 ? K.wild[0] : c.g & 4 ? 0 : K.wild[1], a = c.a + (this.rnd() - 0.5) * 2 * off, m = G.num.cos(a), n = G.num.sin(a), end = Math.min(R, c.r + 0.5), from = H.over ? Math.max(0, end - 2) : 0;
      const dmg = w.dmg * (1 + u.rank * 0.2); if (e && e.type === 'house') for (const P of this.players) if (P.vis[e.cy * N + e.cx]) e.spot |= P.mates;
      if (w.v) { // a rocket. With the sight on an aircraft it finds its own way there, as it does for anyone else
        const q = w.air && c.g & 8 ? this.first(u.p, u.x, u.y, u.x + m * R, u.y + n * R, 0.4, 0, true).e : null; if (q) this.fire(u, w, q);
        else { const tx = u.x + m * R, ty = u.y + n * R; this.emit('fire', { id: u.id, k: u.w, x: u.x, y: u.y, a, tx, ty }); this.shots.push({ k: u.w, p: u.p, by: u.id, x: u.x, y: u.y, px: u.x, py: u.y, sx: u.x, sy: u.y, id: 0, tx, ty, dmg, w, l: R, born: this.tick, air: 0, tair: 0, free: K, hand: 1, skip: u.in, over: from }); }
        u.cd = Math.round(K.cd * TPS * (u.rank > 1 ? 0.8 : 1)); u.shot = this.tick; return;
      }
      const q = this.first(u.p, u.x + m * from, u.y + n * from, u.x + m * (K.fat ? R : end), u.y + n * (K.fat ? R : end), K.fat || 0.06, u.in); u.cd = Math.round(K.cd * TPS * (u.rank > 1 ? 0.8 : 1)); u.shot = this.tick;
      this.emit('fire', { id: u.id, k: u.w, x: u.x, y: u.y, a, tx: q.x, ty: q.y, tb: q.e && !q.e.unit }); if (q.e && this.fair(u.p, q.e)) this.strike(u, q.e, dmg, w.head, 0);
    }
    // What a soldier walked by a person can do right where they stand, as { b, how }, or null. how: mend a bridge or a house, enter a building for good (engineers and spies),
    // or load, which is to go into a house or up a tower and stay themselves. The page asks too, to offer it
    near(u) {
      const spy = u.type === 'spy'; let best = null, bd = 0.7; const free = Object.assign({}, u, { crew: null });
      for (const b of this.blds) {
        const d = this.gap(u, b); if (d >= bd || b.dead || b.up < 1 || this.barred(u.p, b)) continue; const own = b.type !== 'house' && (spy ? this.canSpy(u.p, b) : u.type === 'engineer' && (!this.ally(u.p, b.p) || b.hp < b.max || this.bombs.some(q => q.id === b.id)));
        if (u.type === 'sapper' && this.canRig(u.p, b) && !this.bombs.some(q => q.id === b.id && q.by === u.id)) { bd = d; best = { b, how: 'rig' }; continue; }
        if (u.type === 'engineer' && b.type === 'house' && this.canMend(b) && !this.taken(u.p, b)) { bd = d; best = { b, how: 'mend' }; continue; }
        if (own) { bd = d; best = { b, how: 'enter' }; } else if (B[b.type].ports && this.mayLoad(free, b)) { bd = d; best = { b, how: 'load' }; }
      }
      if (!best && u.type === 'engineer') for (const b of this.spans) if (this.canMend(b) && !this.barred(u.p, b) && this.gap(u, b) < 0.9 && !this.onSpan(b, u)) best = { b, how: 'mend' }; return best;
    }
    use(u, press) { // true if they are not out there any more. press: the key has only just gone down, so that nobody goes in and out as long as it is held
      const q = this.near(u); if (!q) return false; const b = q.b, c = u.crew;
      if (q.how === 'mend') { this.raise(u, b); return false; }
      if (q.how === 'rig') { c.rig = (c.rig || 0) + 1; if (c.rig >= CHARGE.set * TPS) { c.rig = 0; this.arm(u, b); } return false; }
      if (q.how === 'enter') { this.enter(u, b); return !!u.dead; }
      if (!press) return false; const x = u.x, y = u.y; u.crew = null; const ok = this.load(u, b); u.crew = c; if (!ok) { if (b.men.length && this.foe(u.p, b.men[0].p)) b.spot |= this.players[u.p].mates; return false; } // somebody else is in there
      c.v = c.w = 0; if (b.type === 'house') { const p = this.inRoom(b, x, y); u.x = u.px = p.x; u.y = u.py = p.y; } return true;
    }
    // Inside a house there is one room, as large as the house. Keeps a point far enough from its walls
    inRoom(b, x, y) { const w = b.w / 2 - 0.3, h = b.h / 2 - 0.3; return { x: Math.min(b.x + w, Math.max(b.x - w, x)), y: Math.min(b.y + h, Math.max(b.y - h, y)) }; }
    // One soldier walks out on the side they look towards, or by the way in. False if there is no ground close by
    leave(u) {
      const e = this.get(u.in), c = u.crew, out = Math.max(e.w, e.h) / 2 + 0.7; let i = -1; for (const p of [{ x: e.x + G.num.cos(c.a) * out, y: e.y + G.num.sin(c.a) * out }, e.door]) { i = this.nearest(p.x, p.y, 0); if (i >= 0 && hyp(i % N + 0.5 - p.x, (i / N | 0) + 0.5 - p.y) < 1.6) break; i = -1; } if (i < 0) return false;
      e.men = e.men.filter(q => q !== u); if (!e.men.length) e.spot = 0; u.in = 0; this.held--; u.x = u.px = i % N + 0.5; u.y = u.py = (i / N | 0) + 0.5; c.v = c.w = 0; this.units.push(u); this.hash(); this.emit('unload', { p: u.p, id: e.id, x: e.x, y: e.y, n: 1 }); return true;
    }
    // A vehicle. From a standstill, or on pressing forward again, it sets off to where the driver looks (go) and then keeps its course, so that the gun can look elsewhere.
    // c.v: speed along the hull, c.l: sideways, c.w: how fast it turns. c.tow adds up the turns that carry the view along, c.tw is this tick's share.
    helm(u) {
      if (CREW[u.type].foot) { this.walk(u, u.crew, CREW[u.type]); return; }
      const c = u.crew, D = U[u.type], K = CREW[u.type], w = W[u.w], clamp = (v, m) => Math.max(-m, Math.min(m, v)), near = (v, t, m) => Math.abs(t - v) <= m ? t : v + Math.sign(t - v) * m, fixed = w && !D.turret;
      const top = D.speed * K.speed; let off = wrap(c.a - u.a);
      if (c.f > 0 && c.pf <= 0) c.go = 1; c.pf = c.f; if (c.f <= 0 || c.s) c.go = 0; else if (fixed) c.go = 1; else if (Math.abs(off) < 0.06) c.go = 0;
      const swing = fixed && !c.f && !c.s; // a gun fixed to the hull: standing still, the whole vehicle turns to where you look
      // steering. Wheels need to roll to turn (unless a wall is in the way, or they would never get off it), and too fast a turn makes them slide. Tracks turn on the spot
      const v0 = Math.abs(c.v); let lim = K.turn; if (K.wheel) lim = Math.min(lim, Math.max(lim * (swing ? 0.6 : this.tick - c.wall < 12 ? 0.8 : 0.25), v0 / K.wheel), 1.35 * K.grip / Math.max(0.1, v0)); else if (!D.hover) lim *= 1 - 0.3 * Math.min(1, v0 / top);
      const auto = c.go || swing, rev = K.wheel || !c.f ? c.v < -0.1 || (c.f < 0 && c.v < 0.1) : c.f < 0; c.w = near(c.w, auto ? clamp(off * 5, lim) : (rev ? -c.s : c.s) * lim, (auto ? 12 : 8) * DT); let turn = c.w * DT; // backing up steers like a car
      // speed: pulls hardest from rest, rolls on for a while when nothing is pressed
      if (this.tick < c.daze) c.th = 0; else c.th = near(c.th, c.f, (c.th * c.f < 0 || !c.f ? 6 : K.pull * 1.6) * DT); // the engine takes a moment to pick up, longer in something heavy, and stalls for a moment in a crash
      let want = c.f > 0 ? c.f * top * (c.go ? Math.max(0.35, G.num.cos(off)) : 1) : c.f * top * K.back; want *= 1 - (K.wheel ? 0.1 : D.hover ? 0 : 0.25) * Math.min(1, Math.abs(c.w) / K.turn);
      const rate = want * c.v < 0 ? K.brake : !c.f ? K.brake * K.roll : Math.abs(want) < v0 ? K.brake * 0.6 : K.pull * Math.max(0.35, Math.min(1.1, 1.4 - v0 / top)) * Math.max(0.15, Math.abs(c.th)); c.v = this.tick < c.daze ? near(c.v, 0, K.brake * 0.5 * DT) : near(c.v, want, rate * DT);
      // the hull turns under its own speed, and grip takes up what is left going sideways
      const ct = G.num.cos(turn), st = G.num.sin(turn), v = c.v, l = c.l; c.v = v * ct + l * st; c.l = near(l * ct - v * st, 0, K.grip * DT); u.a = wrap(u.a + turn);
      const x = u.x, y = u.y, ca = G.num.cos(u.a), sa = G.num.sin(u.a), dx = (ca * c.v - sa * c.l) * DT, dy = (sa * c.v + ca * c.l) * DT, d = hyp(dx, dy);
      if (K.mass >= RAM.fell && d > top * RAM.fast * DT) this.timber(u, c, K, dx, dy, top * DT);
      if (d && d < 0.06 && this.tick - c.wall < 4) { this.nudge(u, dx, dy); const m = hyp(u.x - x, u.y - y); if (m < d * 0.3) { u.x = x; u.y = y; c.v = c.l = 0; c.wall = this.tick; u.sp = 0; u.goal = null; c.tw = auto ? 0 : turn; c.tow += c.tw; u.ta = D.turret ? turnTo(wrap(u.ta + turn), c.a + c.tw, D.turret * DT) : u.a; this.arms(u, c, K, D, w); return; } u.x = x; u.y = y; } // leaning on a wall or a tree: it just stands there
      if (d) { this.nudge(u, dx, dy); for (let k = 0.5; k > 0.1; k /= 2) { const X = dx - (u.x - x), Y = dy - (u.y - y); if (hyp(X, Y) > d * 0.1) this.nudge(u, X * k, Y * k); } } // right up to whatever is in the way, not a step short of it
      const wx = Math.abs(dx - u.x + x) > 0.004 && Math.abs(dx - u.x + x) > d * 0.08, wy = Math.abs(dy - u.y + y) > 0.004 && Math.abs(dy - u.y + y) > d * 0.08, mx = wx ? 0 : u.x - x, my = wy ? 0 : u.y - y, m = hyp(mx, my), lost = hyp(wx ? dx : 0, wy ? dy : 0) / DT; // lost: the speed it meets the wall at
      if (lost > 0.1 && lost > d / DT * 0.08) { // up against something. Head on the speed is gone, at a slant it slides along and is turned that way
        const back = c.v < 0 ? -1 : 1, crash = lost > 1 && this.tick >= c.daze; if (crash) this.emit('bump', { p: u.p, id: u.id, x: u.x, y: u.y, n: lost });
        const q = wrap(G.num.atan2(my * back, mx * back) - u.a); c.wall = this.tick; if (lost > 1 && m <= d * 0.7) { c.v = -back * lost * RAM.bounce; c.l = 0; c.th = 0; c.daze = this.tick + Math.round(TPS * 0.45); } else if (m > d * 0.3 && !c.s) { const t = clamp(q, 2.5 * DT); u.a = wrap(u.a + t); turn += t; c.v = back * m / DT * 0.98; c.l = 0; } else { c.v = (mx * ca + my * sa) / DT; c.l = (my * ca - mx * sa) / DT; }
        if (crash && lost > RAM.dent) { this.hurt(u, u.max * Math.min(0.2, RAM.wall * (lost - RAM.dent) * (lost - RAM.dent)), 'none', u); if (u.dead) return; } // a slow knock does nothing
      }
      u.sp = hyp(u.x - x, u.y - y); u.goal = u.sp > 0.01 ? { x: u.x, y: u.y, k: 0 } : null; // on the move, friends make way
      c.tw = auto ? 0 : turn; c.tow += c.tw; u.ta = D.turret ? turnTo(wrap(u.ta + turn), c.a + c.tw, D.turret * DT) : u.a; this.arms(u, c, K, D, w);
    }
    // Something heavy at speed knocks down the trees in its way, and loses some of that speed on each. Where a tree stood anyone can pass from then on, but nothing can be built among the stumps.
    timber(u, c, K, dx, dy, top) {
      const m = 0.45, hit = (x, y, v) => { if (Math.abs(v) < top * 0.35 || x < 0 || y < 0 || x >= N || y >= N) return; const i = (y | 0) * N + (x | 0); if (this.map.type[i] !== T.TREE || this.stump[i] || (this.truce && this.zone[i] < 0)) return;
        const a = G.num.atan2(dy, dx); this.stump[i] = 1; this.felled.push({ i, a, t: this.tick }); this.shores(); this.ver++; const k = 1 - RAM.trunk / K.mass; c.v *= k; c.l *= k; this.emit('fell', { p: u.p, id: u.id, x: i % N + 0.5, y: (i / N | 0) + 0.5, a }); };
      hit(u.x + dx + Math.sign(dx) * m, u.y, dx); hit(u.x, u.y + dy + Math.sign(dy) * m, dy);
    }
    arms(u, c, K, D, w) { // whom it hits on the way, and its guns
      u.tgt = 0; if (c.mg > 0) c.mg--;
      this.ram(u, c, K, D); if (u.dead) return;
      if (D.heal && (this.tick + u.id) % 10 === 0) this.mend(u, D.heal); if (ORE[u.type]) this.scoop(u);
      if (w && c.g & 1 && u.cd <= 0) this.shoot(u, c, K, w);
      if (K.coax && c.g & 2 && c.mg <= 0) {
        const g = W.coax, a = u.ta + (this.rnd() - 0.5) * 0.05, q = this.first(u.p, u.x, u.y, u.x + G.num.cos(a) * g.range, u.y + G.num.sin(a) * g.range, 0.1); c.mg = Math.round(g.cd * TPS);
        this.emit('fire', { id: u.id, k: 'mg', x: u.x, y: u.y, a, tx: q.x, ty: q.y, tb: q.e && !q.e.unit });
        if (q.e && this.fair(u.p, q.e)) this.strike(u, q.e, g.dmg * (1 + u.rank * 0.2), g.head, 0);
      }
    }
    mass(u) { return CREW[u.type] && CREW[u.type].mass || 3; }
    // What a driven vehicle runs into. Soldiers go under, or are thrown aside. Between vehicles the lighter one comes off worse. Friends are only pushed, never hurt.
    ram(u, c, K, D) {
      const ca = G.num.cos(u.a), sa = G.num.sin(u.a); let vx = ca * c.v - sa * c.l, vy = sa * c.v + ca * c.l; if (hyp(vx, vy) < 0.3) return;
      for (const t of this.units.slice()) {
        if (t === u || t.dead || t.ghost || t.out || t.home || this.up(t) || t.land > this.tick) continue; const man = t.armor === 'inf', dx = t.x - u.x, dy = t.y - u.y, d = hyp(dx, dy); if (d >= u.r + t.r + (man ? 0.17 : 0.12) || d < 0.001) continue;
        const foe = !this.truce && this.foe(u.p, t.p) && !this.hid(u.p, t), nx = dx / d, ny = dy / d, T_ = t.crew, tx = G.num.cos(t.a), ty = G.num.sin(t.a), tv = T_ && !CREW[t.type].foot ? T_.v : t.sp * TPS, hit = (vx - tx * tv) * nx + (vy - ty * tv) * ny; if (hit < 0.1) continue;
        if (man) {
          if (!foe || hit < 0.4) continue; const n = RAM.man * hit * hit * (t.bed >= 1 ? BED.take : 1);
          if (D.crush || n >= t.hp) this.squash(t, u); else if (this.tick - (t.thrown || -99) > 10) { t.thrown = this.tick; this.strike(u, t, n, 'none', 0); if (!t.dead && !(t.bed > 0)) this.shift(t, nx * 0.3, ny * 0.3); } else continue;
          const k = 1 - 0.14 / Math.sqrt(K.mass); vx *= k; vy *= k; continue;
        }
        const a = K.mass, b = this.mass(t), fresh = c.rid !== t.id || this.tick - c.ram > 10, hard = fresh && hit > RAM.min, len = hyp(vx, vy), give = hit * b / (a + b) * (hard ? 1 : 0.25); this.shift(t, nx * hit * a / (a + b) * DT, ny * hit * a / (a + b) * DT);
        c.rid = t.id; c.ram = this.tick; // leaning on it goes on pushing, but only a fresh run at it hurts
        if (hard) {
          this.emit('ram', { p: u.p, id: u.id, x: (u.x + t.x) / 2, y: (u.y + t.y) / 2, n: hit });
          if (foe) { const E = RAM.hit * a * b / (a + b) * hit * hit * 2; this.strike(u, t, E * a / (a + b), 'none', RAM, vx / len, vy / len); this.hurt(u, E * b / (a + b) * 0.5, 'none', t); if (u.dead) return; }
        }
        vx -= nx * give; vy -= ny * give;
      }
      c.v = vx * ca + vy * sa; c.l = vy * ca - vx * sa;
    }
    // Fire the main gun of a driven vehicle along its barrel, in the way that kind of gun works
    shoot(u, c, K, w) {
      u.cd = Math.round(K.cd * TPS * (u.rank > 1 ? 0.8 : 1)); if (w.burst) { u.mag = (u.mag || w.burst) - 1; if (u.mag) u.cd = Math.round(w.gap * TPS); } u.shot = this.tick;
      const dmg = w.dmg * (1 + u.rank * 0.2), a = u.ta + (K.wild ? (this.rnd() - 0.5) * 2 * K.wild : 0), m = G.num.cos(a), n = G.num.sin(a);
      if (!w.v) { // there at once. With the sight on an aircraft (g bit 8), guns that can reach one shoot over everything else
        const air = !!w.air && !!(c.g & 8), q = this.first(u.p, u.x, u.y, u.x + m * K.range, u.y + n * K.range, air ? 0.4 : 0.1, 0, air);
        this.emit('fire', { id: u.id, k: u.w, x: u.x, y: u.y, a, tx: q.x, ty: q.y, tair: air, tb: q.e && !q.e.unit }); if (!q.e || !this.fair(u.p, q.e)) return;
        if (w.stun) this.freeze(q.e, w.stun); this.strike(u, q.e, dmg, w.head, 0); return;
      }
      const j = w.scatter || 0, l = Math.max(w.min || 0, Math.min(K.range, c.r)), tx = u.x + m * l + (j ? (this.rnd() - 0.5) * 2 * j : 0), ty = u.y + n * l + (j ? (this.rnd() - 0.5) * 2 * j : 0);
      this.emit('fire', { id: u.id, k: u.w, x: u.x, y: u.y, a, tx, ty });
      this.shots.push({ k: u.w, p: u.p, by: u.id, x: u.x, y: u.y, px: u.x, py: u.y, sx: u.x, sy: u.y, id: 0, tx, ty, dmg, w, l, born: this.tick, air: 0, tair: 0, free: w.arc ? null : K, hand: 1 });
    }
    // A harvester with a person at the wheel digs wherever it stands on ore. It takes its load home by itself once they get out.
    scoop(u) {
      const i = (u.y | 0) * N + (u.x | 0); if (Math.abs(u.crew.v) > 0.2 || u.cargo >= LOAD || !this.ore[i]) { u.dig = 0; return; }
      u.dig = (u.dig || 0) + 1; if (u.dig % DIG) return; const got = Math.min(50, this.ore[i]); this.ore[i] -= got; this.oreVer++; u.cargo = Math.min(LOAD, u.cargo + got * (this.gem[i] ? 2 : 1));
    }
    // Like shift, but keeps the front of the hull out of walls as well as its middle.
    nudge(u, dx, dy) {
      const m = 0.45, open = (x, y) => this.passAt(x, y, u.hov), stop = (x, y, X, Y) => open(x, y) && !open(X, Y), ex = Math.sign(dx) * m, ey = Math.sign(dy) * m;
      if (stop(u.x + ex, u.y, u.x + dx + ex, u.y)) dx = 0; if (stop(u.x, u.y + ey, u.x, u.y + dy + ey)) dy = 0; this.shift(u, dx, dy);
    }
    // The first thing in the way of a shell: an enemy, a building, or high ground. Trees and friends don't stop it. fat: how near counts as a hit
    // skip: the id of a building that doesn't count, for someone firing out of it
    // sky: only aircraft count, and nothing on the ground is in the way
    first(p, x0, y0, x1, y1, fat, skip, sky) {
      const dx = x1 - x0, dy = y1 - y0, l = hyp(dx, dy) || 1e-6, ux = dx / l, uy = dy / l; let best = l, e = null, wall = false;
      for (const t of this.units) {
        if (t.dead || this.up(t) !== !!sky || !this.foe(p, t.p)) continue; const ax = t.x - x0, ay = t.y - y0, al = ax * ux + ay * uy, r = t.r + fat; if (al < -r || al > best + r) continue;
        const ac = Math.abs(ax * uy - ay * ux); if (ac > r) continue; const at = Math.max(0, al - Math.sqrt(r * r - ac * ac)); if (at < best) { best = at; e = t; }
      }
      if (!sky) for (let s = 0; s < best; s += 0.1) {
        const x = x0 + ux * s, y = y0 + uy * s; if (x < 0 || y < 0 || x >= N || y >= N) { best = s; e = null; wall = true; break; }
        const i = (y | 0) * N + (x | 0), b = this.occ[i], t = this.map.type[i]; if (b && b !== skip && !this.low(p, b)) { best = s; e = this.get(b) || null; wall = true; break; } if (t === T.CLIFF) { best = s; e = null; wall = true; break; }
      }
      return { x: x0 + ux * best, y: y0 + uy * best, e, wall };
    }
    low(p, id) { const e = this.get(id); return !!e && ((e.type === 'wall' && this.ally(p, e.p)) || (e.type === 'house' && !!e.ruin)); } // guns fire over their own side's walls, and over what is left of a house
    fair(p, e) { return this.foe(p, e.p) || (e.type === 'house' && !this.ally(p, this.who(e))); } // what a person's own shots hurt: enemies, and houses without friends in them
    // A hit by a person's own aim, reported back so that the page can show it. from: the way the shell was going, for hits on the side and rear
    strike(u, t, dmg, head, K, dx, dy) {
      let k = 1, where = ''; if (K && t.unit && t.armor !== 'inf') { const f = (dx * G.num.cos(t.a) + dy * G.num.sin(t.a)); if (f > 0.6) { k = K.rear; where = 'rear'; } else if (f > -0.6) { k = K.side; where = 'side'; } }
      const hp = t.hp; this.hurt(t, dmg * k, head, u); this.emit('strike', { p: u.p, id: t.id, type: t.type, n: Math.round(hp - Math.max(0, t.hp)), where: t.dead || t.ruin ? '' : where, dead: !!(t.dead || t.ruin) });
    }
    // One tick of a shell that was aimed by hand: it goes straight on until something is in the way.
    glide(s) {
      const dx = s.tx - s.x, dy = s.ty - s.y, l = hyp(dx, dy), v = Math.min(l, s.w.v * DT), ux = l ? dx / l : 1, uy = l ? dy / l : 0;
      if (s.over && hyp(s.x - s.sx, s.y - s.sy) + v < s.over) { s.x += ux * v; s.y += uy * v; return; } // from up a tower, over what stands in between
      const q = this.first(s.p, s.x, s.y, s.x + ux * v, s.y + uy * v, 0.12, s.skip);
      s.x = q.x; s.y = q.y; if (!q.e && !q.wall && l > v) return; s.dead = 1; s.tx = s.x; s.ty = s.y;
      const by = this.get(s.by) || this.players[s.p]; this.emit('hit', { k: s.k, x: s.x, y: s.y, b: q.wall }); if (q.e && this.fair(s.p, q.e)) this.strike(by.unit ? by : { p: s.p }, q.e, s.dmg, s.w.head, s.free, ux, uy);
      for (const e of this.units) if (e !== q.e && !e.dead && !this.up(e) && this.foe(s.p, e.p)) { const d = this.gap(s, e); if (d < s.free.splash) this.hurt(e, s.dmg * 0.5 * (1 - d / s.free.splash / 2), s.w.head, by); }
    }

    // ---------- soldiers inside things ----------
    // Anything with `seats` in data.js holds soldiers: e.men is who is inside, u.in the id of what they are in. While inside, a soldier is out of
    // this.units (but still in this.ents), so nothing can shoot at, push, heal or draw them. riders() keeps them where the holder is and lets them fire.
    defOf(e) { return e.unit ? U[e.type] : e.type === 'house' ? HOMES[e.k] : B[e.type]; }
    inside() { const l = []; if (this.held) for (const L of [this.units, this.blds]) for (const e of L) if (e.men.length) l.push(...e.men); return l; }
    free(e) { return (this.defOf(e).seats || 0) - e.men.length; }
    // Could this soldier get in there now? Not how far away it is
    canLoad(u, e) { return !!u && !!e && u.unit === 1 && u.armor === 'inf' && !u.dead && !u.in && !u.crew && !u.dug && !u.bed && !(u.land > this.tick) && !e.dead && !e.ruin && this.free(e) > 0 && (e.unit ? !e.crew && !this.up(e) && !U[e.type].plane : e.up >= 1) && (e.p === u.p || (e.type === 'house' && (!e.men.length || e.men[0].p === u.p))); }
    mayLoad(u, e) { return this.canLoad(u, e) || (!!e && !!u && e.type === 'house' && !e.dead && e.men.length > 0 && this.known(u.p, e) < 0 && this.canLoad(u, Object.assign({}, e, { men: [] }))); } // the same, as far as they know: an enemy may be hiding in there
    target(id) { const t = this.get(id); return t && t.in ? this.get(t.in) : t; } // whoever aims at a soldier inside something hits the thing they are in
    load(u, e) { // puts one in at once
      if (!this.canLoad(u, e)) return false; this.order(u, { t: 'idle' }); const used = e.men.map(m => m.slot); let k = 0; while (used.includes(k)) k++;
      u.slot = k; u.in = e.id; u.sp = 0; u.out = null; e.door = { x: u.x, y: u.y }; e.men.push(u); this.held++; this.units = this.units.filter(q => q !== u); this.hash(); this.seat(e, u); u.px = u.x; u.py = u.y;
      this.emit('load', { p: u.p, id: u.id, at: e.id, x: e.x, y: e.y }); return true;
    }
    seat(e, u) { // where in it: at a window or a rail in a building, so that they shoot from the edge
      if (e.unit) { u.x = e.x; u.y = e.y; return; } const a = u.slot * 2 * Math.PI / Math.max(2, this.defOf(e).seats) - 0.785, r = Math.min(e.w, e.h) / 2 * (e.w > 1 ? 0.75 : 0.42); u.x = e.x + G.num.cos(a) * r; u.y = e.y + G.num.sin(a) * r;
    }
    // Everybody out, onto the nearest free ground, and off to x, y if given. False if there is no ground close by, as over water
    unload(e, x, y) {
      if (!e.men.length) return true; if (e.unit && this.up(e)) { this.order(e, { t: 'drop', x, y }); return false; } // it has to land first
      const d = e.unit ? e : e.door, i = this.nearest(d.x, d.y, 0); if (i < 0 || hyp(i % N + 0.5 - d.x, (i / N | 0) + 0.5 - d.y) > 3.5) return false;
      const men = e.men, reg = this.region[i], cx = i % N + 0.5, cy = (i / N | 0) + 0.5; e.men = []; e.spot = 0;
      men.forEach((u, k) => {
        const r = k ? 0.55 * Math.sqrt(k) : 0, j = this.nearest(cx + G.num.cos(k * 2.4) * r, cy + G.num.sin(k * 2.4) * r, reg); u.x = u.px = j % N + 0.5 + (k % 2 ? 0.2 : -0.2); u.y = u.py = (j / N | 0) + 0.5 + (k % 3 - 1) * 0.2;
        u.in = 0; this.held--; this.units.push(u); if (u.crew) u.crew.v = u.crew.w = 0; this.order(u, { t: 'idle' });
      });
      this.hash(); this.emit('unload', { p: men[0].p, id: e.id, x: e.x, y: e.y, n: men.length }); if (Number.isFinite(x) && Number.isFinite(y)) this.formation(men, x, y, 'move'); return true;
    }
    spill(e, by) { // it was destroyed with people in it
      if (!e.men.length) return; const f = this.defOf(e).spill, men = e.men; if (f === undefined || f < 1) this.unload(e);
      for (const u of men) { if (u.in) { u.hp = 0; this.kill(u, by); } else if (f) { u.hp -= u.max * f; if (u.hp <= 0) this.kill(u, by); } }
    }
    boost(e, w) { const k = this.defOf(e).high || 1; if (k === 1) return w; const c = this.far || (this.far = new Map()); let q = c.get(w); if (!q) c.set(w, q = {}); return q[k] || (q[k] = Object.assign({}, w, { range: w.range * k }, w.airRange ? { airRange: w.airRange * k } : {})); }
    gun(u) { const w = W[u.w], e = u.in && this.get(u.in); return w && e ? this.boost(e, w) : w; } // a soldier's weapon, with the reach it has from where they are
    riders() {
      for (const L of [this.units, this.blds]) for (const e of L) {
        if (e.dead || !e.men.length) continue; const D = this.defOf(e); if (e.type === 'house' && !this.truce && (this.tick + e.id) % 10 === 0) for (const q of this.units) if (!q.dead && !q.fly && this.foe(e.men[0].p, q.p) && this.gap(q, e) < 2.5) e.spot |= this.players[q.p].mates;
        for (const u of e.men) {
          if (e.unit) { u.x = e.x; u.y = e.y; u.px = e.px; u.py = e.py; } u.pa = u.a; u.pt = u.ta; if (u.dead) continue; if (u.cd > 0) u.cd--; if (u.crew) { this.helm(u); continue; } if (!D.ports || !u.w || (e.unit && e.stun > this.tick)) continue;
          const w = this.gun(u); let t = u.tgt ? this.valid(u, w, u.tgt) : null; if (t && (this.gap(u, t) > this.reach(w, t) || this.gap(u, t) < (w.min || 0))) t = null;
          if (!t && (this.tick + u.id) % 8 === 0) t = this.scan(u, w, 0, false); u.tgt = t ? t.id : 0; if (!t) continue;
          const aim = G.num.atan2(t.y - u.y, t.x - u.x); u.a = u.ta = turnTo(u.a, aim, 14 * DT); if (u.cd <= 0 && Math.abs(wrap(aim - u.a)) < 0.15) { if (e.type === 'house') for (const P of this.players) if (P.id === this.who(t) || P.vis[e.cy * N + e.cx]) e.spot |= P.mates; this.fire(u, w, t); } // the flash gives them away
        }
      }
    }

    // ---------- making things ----------
    addUnit(type, p, x, y, a) {
      const d = U[type], hp = d.hp;
      const u = {
        id: this.nid++, unit: 1, type, p, x, y, px: x, py: y, a: a || 0, pa: a || 0, ta: a || 0, pt: a || 0, hp, max: hp, armor: d.armor, r: d.r,
        w: d.w || null, fly: d.fly ? 1 : 0, hov: d.hover ? 1 : 0, crush: d.crush ? 1 : 0, cd: 0, tgt: 0, goal: null, wp: null, ord: { t: 'idle' }, sp: 0, stuck: 0,
        rank: 0, xp: 0, cargo: 0, hs: null, cell: -1, ref: 0, ax: x, ay: y, hit: -99, born: this.tick, stun: 0, via: 0, bay: 0, land: 0, mend: 0, hold: 0, mag: 0, bed: 0, dug: 0, ammo: d.ammo || 0, rearm: 0, crew: null, in: 0, slot: 0, men: [], bare: 0, alt: 1, low: 0, home: 0, fs: '', v: 0,
      };
      this.units.push(u); this.ents.set(u.id, u); return u;
    }
    // Buildings can face four ways. r: 0 down the map, 1 left, 2 up, 3 right. Turned a quarter, width and depth change places
    span(type, r) { const d = B[type]; return r % 2 ? { w: d.h, h: d.w } : { w: d.w, h: d.h }; }
    before(b, out, side = 0) { const [fx, fy] = FACE[b.r4], q = (b.r4 % 2 ? b.w : b.h) / 2 + out; return { x: b.x + fx * q + fy * side, y: b.y + fy * q - fx * side, a: OUT[b.r4] }; } // a point so far in front of its door, and the way out
    addBuilding(type, p, cx, cy, instant, r4 = 0, home) { // home: which house, if it is one
      if (type === 'house' && !home) home = { k: 0, rot: 0 }; const d = home ? Object.assign({}, HOMES[home.k], G.map.homeSize(home)) : Object.assign({}, B[type], this.span(type, r4));
      const b = {
        id: this.nid++, type, p, cx, cy, w: d.w, h: d.h, x: cx + d.w / 2, y: cy + d.h / 2, hp: d.hp, max: d.hp, armor: 'bldg', r: Math.max(d.w, d.h) / 2,
        up: instant ? 1 : 0, wp: d.w1 || null, ta: G.num.atan2(N / 2 - cy - d.h / 2, N / 2 - cx - d.w / 2), pt: 0, cd: 0, tgt: 0, seen: 0, rally: null, prime: false, fix: false, dock: 0, r4, sent: 0, hit: -99, born: this.tick, rank: 0, xp: 0, stun: 0, men: [], door: null, spot: 0, arms: 0, want: 0, mis: null, uav: null, set: 0, aloft: 0, warm: 0, turn: 0,
      };
      b.pt = b.ta; if (home) { b.k = home.k; b.rot = home.rot; }
      this.blds.push(b); this.ents.set(b.id, b);
      for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const i = (cy + y) * N + cx + x; this.occ[i] = b.id; this.ore[i] = 0; this.obs.delete(i); }
      this.reserve(); this.ver++;
      if (p >= 0) this.power();
      this.emit('place', { p, type, x: b.x, y: b.y, id: b.id, instant: !!instant });
      return b;
    }
    reserve() {
      this.rsv.fill(0);
      for (const b of this.blds) if (B[b.type].front && !b.dead) for (const i of this.apron(b.cx, b.cy, b.w, b.h, b.r4, 2)) this.rsv[i] = 1;
    }
    apron(cx, cy, w, h, r, deep) { // the cells in front of the door that have to stay clear
      const L = [], [fx, fy] = FACE[r]; for (let k = 0; k < deep; k++) for (let j = 0; j < (fx ? h : w); j++) { const x = fx > 0 ? cx + w + k : fx < 0 ? cx - 1 - k : cx + j, y = fy > 0 ? cy + h + k : fy < 0 ? cy - 1 - k : cy + j; if (x >= 0 && y >= 0 && x < N && y < N) L.push(y * N + x); } return L;
    }
    canPlace(p, type, cx, cy, r = 0) {
      const D = B[type], d = this.span(type, r); if (cx < 1 || cy < 1 || cx + d.w > N - 1 || cy + d.h > N - 1 || !(this.nearBase(p, cx, cy, d.w, d.h, D.reach || 4, D.q === 'def' && type !== 'silo') || (type === 'gate' && this.outpost(p, cx, cy, d.w, d.h)))) return false; // the test that rules out most places comes first: the computer tries hundreds
      const P = this.players[p]; if (D.front) for (const i of this.apron(cx, cy, d.w, d.h, r, 1)) if (!this.pass(i) || this.map.type[i] !== T.GROUND || !P.expl[i]) return false;
      for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
        const i = (cy + y) * N + cx + x;
        if (!this.pass(i) || this.map.type[i] !== T.GROUND || !P.expl[i]) return false;
        if (this.ore[i] || this.rsv[i]) return false;
      }
      for (const u of this.units) if (!u.fly && u.p !== p && !u.dead && u.x > cx && u.x < cx + d.w && u.y > cy && u.y < cy + d.h) return false;
      return true;
    }
    // Is this within reach of the base? guard: for a defence, which may also stand beside a derrick or a repair bay. Nothing is ever built off a defence or a teleporter, so they can't creep forward
    nearBase(p, cx, cy, w, h, far, guard) {
      for (const b of this.blds) {
        if (b.p !== p || b.dead || b.wp || b.type === 'tower' || b.type === 'gate' || (!guard && (b.type === 'derrick' || b.type === 'depot'))) continue;
        const gx = Math.max(b.cx - (cx + w), cx - (b.cx + b.w), 0), gy = Math.max(b.cy - (cy + h), cy - (b.cy + b.h), 0);
        if (Math.max(gx, gy) <= far) return true;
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
    count(p, type) { let n = 0; for (const e of (U[type] ? this.units : this.blds)) if (e.p === p && e.type === type && !e.dead) n++; if (U[type]) for (const e of this.inside()) if (e.p === p && e.type === type && !e.dead) n++; return n; }
    // Whether player p has as many of type as there can be, and what they still have to build before it can be: nothing for a plant whose plans they stole
    full(p, type) { const d = U[type] || B[type]; return !!d.max && this.count(p, type) >= d.max; }
    missing(p, type) { return PLANTS[type] && this.players[p].plans.includes(type) ? [] : (U[type] || B[type]).req.filter(r => !this.has(p, r)); }
    allowed(p, type) { return !this.full(p, type) && !this.missing(p, type).length; }
    // past: go ahead of whatever waits for room, if this one has it. The page asks for that; without it, older saves replay as they were
    enqueue(P, type, past) {
      const d = U[type] || B[type]; if (!d || !d.q || d.line || !this.allowed(P.id, type)) return;
      if (!U[type]) { if (!P.q[d.q]) P.q[d.q] = { type, prog: 0, paid: 0, ready: false }; return; }
      const q = P.q[d.q]; if (q.length >= 30) return; const i = past && this.fits(P.id, type) ? q.findIndex(o => !this.fits(P.id, o.type)) : -1; q.splice(i < 0 ? q.length : i, 0, { type, prog: 0, paid: 0 });
    }
    dequeue(P, type) {
      const d = U[type] || B[type]; if (!d || !d.q) return;
      if (!U[type]) { const q = P.q[d.q]; if (q && q.type === type) { P.credits += q.paid; P.q[d.q] = null; } return; }
      const q = P.q[d.q]; for (let i = q.length - 1; i >= 0; i--) if (q[i].type === type) { P.credits += q[i].paid; q.splice(i, 1); return; }
    }
    produce(P) {
      const slow = P.low ? Math.max(0.4, P.supply / P.drain) : 1;
      const advance = (it, d, n, quick = 1) => { // quick: how much faster or slower this kind is made
        const k = Math.min(1 - it.prog, DT / d.time * slow * quick * P.rate * (1 + 0.4 * Math.min(3, n - 1)));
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
      for (const b of this.blds) if (b.want && b.p === P.id && !b.dead) { b.mis = b.mis || { prog: 0, paid: 0 }; if (advance(b.mis, MISSILE, 1)) { b.mis = null; b.want--; b.arms++; this.emit('superready', { p: P.id, id: b.id }); } }
      for (const b of this.blds) if (b.uav && b.p === P.id && !b.dead && advance(b.uav, DRONE, 1)) { b.uav = null; b.set = 1; this.emit('droneready', { p: P.id, id: b.id }); }
      for (const [k, home] of [['inf', 'barracks'], ['veh', 'factory'], ['air', 'airpad']]) {
        const q = P.q[k]; if (!q.length) continue; const D = U[q[0].type];
        const from = this.blds.filter(b => b.p === P.id && b.type === (D.from || home) && !b.dead && b.up >= 1);
        if (!from.length || !this.allowed(P.id, q[0].type)) { if (!from.length && k !== 'air') { for (const it of q) P.credits += it.paid; q.length = 0; } else { P.credits += q[0].paid; q.shift(); } continue; }
        q[0].full = !this.fits(P.id, q[0].type); if (q[0].full) continue; // waits until there is room
        if (!advance(q[0], D, from.length, k === 'veh' ? 1 / P.slow : k === 'inf' && P.drill ? 1.25 : 1)) continue;
        const it = q.shift(), b = this.outlet(P.id, D.from || home);
        const door = this.before(b, -0.4), u = this.addUnit(it.type, P.id, k === 'air' ? b.x : door.x, k === 'air' ? b.y : door.y, door.a);
        P.stat.built++; if (P.vets[k] || (k === 'inf' && P.drill)) { u.rank = 1; u.xp = D.cost * 2.5; }
        if (k !== 'air') { const o = this.before(b, 0.75, (this.rnd() - 0.5) * 0.3); u.out = { x: o.x, y: o.y }; }
        const r = b.rally;
        if (ORE[u.type]) this.order(u, { t: 'harvest' }); else if (D.jet) this.berth(u);
        else {
          if (D.lands) this.height(u, 0.3);
          let to; if (r) { const n = b.sent++ % 20, far = Math.sqrt(n) * (k === 'inf' ? 0.6 : 1); to = { x: r.x + G.num.cos(n * 2.4) * far, y: r.y + G.num.sin(n * 2.4) * far }; } else { const side = (this.rnd() - 0.5) * 4; to = this.before(b, 2.5 + this.rnd() * 1.5, side); } // each takes its own place round the meeting point
          this.order(u, { t: 'move', x: Math.min(N - 1, Math.max(1, to.x)), y: Math.min(N - 1, Math.max(1, to.y)) });
        }
        this.emit('unit', { p: P.id, type: u.type, id: u.id, x: u.x, y: u.y });
      }
    }
    // Where new units of a kind come out: the building made primary, or the oldest
    outlet(p, type) { let a = null; for (const b of this.blds) if (b.p === p && b.type === type && !b.dead && b.up >= 1) { if (b.prime) return b; a = a || b; } return a; }
    power() {
      for (const P of this.players) {
        let s = 0, d = 0, radar = false; P.mill = false; P.plants = [];
        for (const b of this.blds) if (b.p === P.id && !b.dead) { const w = B[b.type].power; if (b.type === 'mill' && b.up >= 1) P.mill = true; if (PLANTS[b.type] && b.up >= 1 && !P.plants.includes(b.type)) P.plants.push(b.type); if (w > 0) s += Math.round(w * (0.5 + 0.5 * b.hp / b.max)); else d -= w; if (b.type === 'radar' && b.up >= 1) radar = true; }
        P.hull = P.slow = 1; P.drill = 0; for (const k of P.plants) { const q = PLANTS[k]; P.hull *= q.veh || 1; P.slow *= q.slow || 1; P.drill |= q.drill || 0; }
        if (P.dark > this.tick) s = 0; // a spy has been at the power plants
        const was = P.low; P.supply = s; P.drain = d; P.low = d > s; P.radar = radar && !P.low;
        if (P.low && !was) this.emit('low', { p: P.id });
      }
    }

    // ---------- fighting ----------
    canHit(w, t) { if (w.stun && (t.armor === 'inf' || (!t.unit && !t.wp))) return false; return this.up(t) ? !!w.air : !w.airOnly; }
    sees(p, e) { return this.players[p].vis[(e.y | 0) * N + (e.x | 0)] === 1; }
    gap(u, t) {
      if (t.unit) return Math.max(0, hyp(t.x - u.x, t.y - u.y) - t.r * 0.5);
      if (t.deck) { const x = u.x - t.x, y = u.y - t.y; return hyp(Math.max(0, Math.abs(along(t.deck, x, y)) - t.deck.len / 2), Math.max(0, Math.abs(across(t.deck, x, y)) - t.deck.w / 2)); }
      const dx = Math.max(t.cx - u.x, u.x - (t.cx + t.w), 0), dy = Math.max(t.cy - u.y, u.y - (t.cy + t.h), 0);
      return hyp(dx, dy);
    }
    reach(w, t) { return this.up(t) && w.airRange ? w.airRange : w.range; }
    scan(e, w, extra, blds) {
      if (this.truce) return null;
      let best = null, bs = INF; const p = e.p, mates = this.players[p].mates;
      const R = Math.max(w.range, w.airRange || 0) + extra;
      const x0 = Math.max(0, (e.x - R) | 0), x1 = Math.min(N - 1, (e.x + R) | 0), y0 = Math.max(0, (e.y - R) | 0), y1 = Math.min(N - 1, (e.y + R) | 0);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let j = this.head[y * N + x]; j >= 0; j = this.next[j]) {
        const t = this.units[j]; if (!t || mates >> t.p & 1 || t.dead || !this.canHit(w, t) || (w.stun && t.stun && this.tick < t.stun + 30)) continue;
        const d = this.gap(e, t); if (d > this.reach(w, t) + extra || d < (w.min || 0) || !this.sees(p, t) || this.hid(p, t)) continue;
        const s = d + (t.w ? 0 : 3) - WARHEAD[w.head][t.armor] * 3 + t.hp / t.max;
        if (s < bs) { bs = s; best = t; }
      }
      if (w.airOnly) return best;
      for (const t of this.blds) {
        const tp = t.p < 0 ? this.known(p, t) : t.p; if (tp < 0 || mates >> tp & 1 || t.dead) continue; const arms = t.wp || (t.men.length > 0 && B[t.type].ports);
        if (!arms && !blds || !this.canHit(w, t) || (w.stun && t.stun && this.tick < t.stun + 30)) continue;
        if (Math.abs(t.x - e.x) > R + 3 || Math.abs(t.y - e.y) > R + 3) continue;
        const d = this.gap(e, t); if (d > w.range + extra || d < (w.min || 0) || !(t.seen >> p & 1)) continue;
        const s = d + (arms && t.wp !== 'sam' ? 0.5 : 7) - WARHEAD[w.head].bldg * 3;
        if (s < bs) { bs = s; best = t; }
      }
      return best;
    }
    valid(e, w, id) {
      if (this.truce) return null; const t = this.get(id); if (!t || t.dead || t.ruin || t.in || this.ally(e.p, t.p) || !this.canHit(w, t)) return null; if (t.type === 'house') { const o = this.known(e.p, t); return o >= 0 && this.foe(e.p, o) ? t : null; }
      return (t.unit ? this.sees(e.p, t) && !this.hid(e.p, t) : t.seen >> e.p & 1) ? t : null;
    }
    fire(e, w, t) {
      e.cd = Math.round(w.cd * TPS * (e.rank > 1 ? 0.8 : 1)); if (w.cd < 0.3) e.cd = Math.max(4, e.cd);
      if (w.burst) { e.mag = (e.mag || w.burst) - 1; if (e.mag) e.cd = Math.round(w.gap * TPS); }
      if (e.ammo) e.ammo--;
      const dmg = w.dmg * (1 + e.rank * 0.2), kind = e.unit ? e.w : e.wp;
      e.shot = this.tick;
      this.emit('fire', { id: e.id, k: kind, x: e.x, y: e.y, a: e.unit ? (U[e.type].turret ? e.ta : e.a) : e.ta, tx: t.x, ty: t.y, tair: this.up(t), tb: !t.unit });
      if (w.stun) this.freeze(t, w.stun);
      if (!w.v) { this.hurt(t, dmg, w.head, e); return; }
      const l = hyp(t.x - e.x, t.y - e.y), j = w.scatter || 0; let tx = t.x + (j ? (this.rnd() - 0.5) * 2 * j : 0), ty = t.y + (j ? (this.rnd() - 0.5) * 2 * j : 0);
      const dodge = t.crew && w.head === 'shell'; if (dodge) { const s = l / w.v * t.crew.v * (this.rnd() * 1.3 - 0.3); tx += G.num.cos(t.a) * s; ty += G.num.sin(t.a) * s; } // gunners guess where a driver is going, so driving across their aim makes them miss. Rockets still follow
      this.shots.push({ k: kind, p: e.p, by: e.id, x: e.x, y: e.y, px: e.x, py: e.y, sx: e.x, sy: e.y, id: t.id, tx, ty, dmg, w, l, born: this.tick, air: e.fly, tair: this.up(t), dodge });
    }
    // Stop a vehicle or defence for a while. It then has a moment's grace, so nothing can be frozen for good.
    freeze(t, sec) { if (t.stun && this.tick < t.stun + 30 || t.armor === 'inf' || t.fly || (!t.unit && !t.wp)) return false; t.stun = this.tick + Math.round(sec * TPS); return true; }

    // ---------- missiles ----------
    // A silo keeps its own: b.arms stand ready, b.want are on order and b.mis is the one being built
    arsenal(p) { let n = 0; for (const b of this.blds) if (b.p === p && b.type === 'silo' && !b.dead) n += b.arms + b.want; return n; }
    // Why player p can't order a missile in silo b, or '': none (no silo of theirs), full (one for each war factory), truce (not until it is over)
    noMissile(p, b) { return !b || b.dead || b.type !== 'silo' || b.p !== p || b.up < 1 ? 'none' : this.truce ? 'truce' : this.arsenal(p) >= this.count(p, 'factory') ? 'full' : ''; }
    // Take the last one off the order. The money comes back
    scrap(b) { if (!b.want || --b.want || !b.mis) return; this.players[b.p].credits += b.mis.paid; b.mis = null; }

    // Medics and repair trucks mend whoever stands near. Two of them don't mend the same unit faster.
    mend(u, h) {
      const R = h.r | 0;
      for (let y = Math.max(0, (u.y | 0) - R - 1); y <= Math.min(N - 1, (u.y | 0) + R + 1); y++) for (let x = Math.max(0, (u.x | 0) - R - 1); x <= Math.min(N - 1, (u.x | 0) + R + 1); x++) for (let j = this.head[y * N + x]; j >= 0; j = this.next[j]) {
        const t = this.units[j]; if (!t || t === u || t.dead || !this.ally(u.p, t.p) || t.fly) continue;
        const d = hyp(t.x - u.x, t.y - u.y); if (d > h.r) continue;
        if (t.w && t.shot && this.tick - t.shot < 40) u.hold = this.tick + 15; // stay with friends who are fighting
        if ((t.armor === 'inf' ? 1 : 0) !== h.inf || t.hp >= t.max || this.tick - t.mend < 10) continue;
        t.mend = this.tick; u.hold = this.tick + 15; t.hp = Math.min(t.max, t.hp + h.rate * 0.5 * (this.tick - t.hit < 40 ? 0.35 : 1));
      }
    }
    padOf(u) { let b = null, bd = INF; for (const q of this.blds) if (q.p === u.p && q.type === 'airpad' && !q.dead && q.up >= 1) { const d = hyp(q.x - u.x, q.y - u.y); if (d < bd) { bd = d; b = q; } } return b; }

    fly() {
      for (const s of this.shots) {
        if (s.k === 'nuke') {
          if (this.tick < s.at) continue;
          s.dead = 1; this.emit('nuke', { x: s.tx, y: s.ty }); this.churn(s.tx, s.ty, 6);
          for (const b of this.spans) { const d = this.gap({ x: s.tx, y: s.ty }, b); if (d < 6 && !b.dead) this.hurt(b, 3400 * (1 - d / 7), 'none', this.players[s.p]); }
          for (const e of this.units.concat(this.blds, this.bricks)) { const d = this.gap({ x: s.tx, y: s.ty }, e); if (d < 6 && !e.dead) this.hurt(e, 1700 * (1 - d / 7), 'none', this.players[s.p]); }
          continue;
        }
        if (s.free) { this.glide(s); continue; }
        const t = this.get(s.id);
        if (!s.w.splash && t && !t.dead && !s.dodge) { s.tx = t.x; s.ty = t.y; }
        const dx = s.tx - s.x, dy = s.ty - s.y, l = hyp(dx, dy), v = s.w.v * DT;
        if (l > v + 0.1 && this.tick - s.born < 200) { s.x += dx / l * v; s.y += dy / l * v; continue; }
        s.dead = 1; s.x = s.tx; s.y = s.ty;
        const by = this.get(s.by) || this.players[s.p];
        this.emit('hit', { k: s.k, x: s.tx, y: s.ty, air: t && this.up(t), b: t && !t.unit });
        if (s.w.splash) {
          if (!s.w.burst) this.churn(s.tx, s.ty, s.w.splash * 0.7);
          for (const e of this.units.concat(this.blds, this.bricks, t && t.deck ? [t] : [])) { // a bridge only if it was the target
            if (e.dead || this.up(e)) continue; const d = this.gap({ x: s.tx, y: s.ty }, e);
            if (d >= s.w.splash) continue; const n = s.dmg * (1 - 0.6 * d / s.w.splash) * (this.ally(s.p, e.p) ? 0.4 : 1); if (s.hand && this.foe(s.p, e.p)) this.strike(by.unit ? by : { p: s.p }, e, n, s.w.head, 0); else this.hurt(e, n, s.w.head, by);
          }
        } else if (t && !t.dead && !(s.dodge && Math.abs((t.x - s.x) * (s.ty - s.sy) - (t.y - s.y) * (s.tx - s.sx)) > 0.5 * hyp(s.tx - s.sx, s.ty - s.sy))) this.hurt(t, s.dmg, s.w.head, by);
      }
      this.shots = this.shots.filter(s => !s.dead);
    }
    hurt(t, dmg, head, by) {
      if (t.dead || t.ruin) return; if (t.type === 'spy') this.expose(t);
      if (head === 'snipe' && !t.unit && t.men.length && B[t.type].ports) { this.hurt(t.men[Math.floor(this.rnd() * t.men.length)], dmg * 0.5, head, by); return; } // a marksman picks off the people inside, not the walls
      const m = head === 'none' ? 1 : WARHEAD[head][t.armor], bp = by ? (by.p !== undefined ? by.p : by.id) : -1; if (this.truce && bp >= 0 && (this.foe(bp, this.who(t)) || !this.within(bp, t.x, t.y))) return;
      t.hp -= dmg * m * (1 - t.rank * 0.15) * (t.unit && (t.armor === 'light' || t.armor === 'heavy') ? this.players[t.p].hull : 1) * (t.crew ? CREW[t.type].take : 1) * (t.bed >= 1 ? BED.take : 1);
      const tp = this.who(t); if (tp >= 0 && !this.ally(tp, bp)) {
        if (this.tick - t.hit > 40) this.emit('attacked', { p: tp, x: t.x, y: t.y, id: t.id, unit: t.unit, type: t.type });
        t.hit = this.tick; t.foe = by && by.x !== undefined ? by.in || by.id : 0;
        const br = this.players[tp].brain; if (br && by && by.x !== undefined) br.alarm(t, by);
      }
      if (!t.unit && B[t.type].power > 0 && this.tick % 10 === 0) this.power();
      if (t.hp <= 0) this.kill(t, by);
    }
    kill(t, by) {
      if (t.dead || t.ruin) return; if (t.deck) { this.collapse(t, by); return; } if (t.type === 'wall') { this.emit('crumble', { p: t.p, x: t.x, y: t.y }); this.crumble(t); return; } t.dead = 1;
      const d = U[t.type] || B[t.type], bp = by ? (by.p !== undefined ? by.p : by.id) : -1;
      if (t.p >= 0) this.players[t.p].stat.lost++;
      if (bp >= 0 && !this.ally(bp, t.p)) {
        this.players[bp].stat[t.unit ? 'killed' : 'razed']++;
        if (by.unit && !by.dead) {
          by.xp += d.cost; const need = U[by.type].cost * 2.5, r = by.xp >= need * 2.4 ? 2 : by.xp >= need ? 1 : 0;
          if (r > by.rank) { by.rank = r; this.emit('rank', { p: by.p, id: by.id, x: by.x, y: by.y, r }); }
        }
      }
      if (t.unit) { this.emit('die', { type: t.type, p: t.p, x: t.x, y: t.y, a: t.a, fly: t.fly, flat: t.flat, in: t.in, sunk: t.sunk }); if (t.men.length) this.spill(t, by); }
      else { this.emit('bdie', { type: t.type, p: t.p, x: t.x, y: t.y, w: t.w, h: t.h }); if (t.type === 'strip') for (const u of this.units) if (u.home === t.id && u.low && !u.dead) { u.hp = 0; this.kill(u, by); } if (t.type === 'derrick' || t.type === 'house') this.wreck(t, by); else this.raze(t, by); if (B[t.type].blast && t.up >= 1 && by) this.burst(t, by); }
    }
    // A derrick or a house is never quite gone. What is left (ruin) stays where it is, belongs to nobody and can't be hurt, until an engineer repairs the derrick (enter) or engineers build the house up again (mending)
    wreck(b, by) { b.dead = 0; b.ruin = 1; b.p = -1; b.hp = 0; b.fix = false; b.tgt = 0; b.stun = 0; this.power(); if (b.men.length) this.spill(b, by); b.spot = 0; }
    burst(b, by) { // an arc or nuclear plant goes up and takes whatever stands near it along, whoever it belongs to. Not when it is sold or its owner gives in
      const { r, dmg } = B[b.type].blast; this.churn(b.x, b.y, r * 0.55);
      for (const e of this.units.concat(this.blds, this.bricks, this.spans)) { if (e.dead || this.up(e)) continue; const d = this.gap(b, e); if (d < r) this.hurt(e, dmg * (1 - 0.75 * d / r), 'none', by); }
      this.emit('burst', { p: b.p, type: b.type, x: b.x, y: b.y, r }); // after what it destroyed, so that it is the last thing the page says
    }
    raze(b, by) { // take a building off the map
      while (b.want) this.scrap(b); this.undrone(b); this.comeDown(b, true); b.dead = 1;
      for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) this.occ[(b.cy + y) * N + b.cx + x] = 0;
      this.reserve(); this.ver++; this.power(); if (b.men.length) this.spill(b, by);
    }
    launch(P, x, y) {
      if (this.truce) return;
      const b = this.blds.find(q => q.p === P.id && q.arms && !q.dead); if (!b || !(x >= 0 && y >= 0 && x < N && y < N)) return; b.arms--;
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
          if (t.unit || t.deck) this.go(u, t.x, t.y); else this.goBuilding(u, t);
        }
      }
      return false;
    }
    unit(u) {
      const D = U[u.type], o = u.ord;
      if (u.stun > this.tick || u.land > this.tick) { u.sp = 0; if (u.crew) u.crew.v = u.crew.l = u.crew.w = u.crew.tw = 0; return; }
      if (u.cd > 0) u.cd--;
      if (u.rank > 1 && u.hp < u.max && this.tick % 10 === 0) u.hp = Math.min(u.max, u.hp + u.max * 0.006 * PACE.mend);
      if (u.out) { u.goal = u.goal || { x: u.out.x, y: u.out.y, k: 0 }; this.drive(u); return; }
      if (u.crew) { this.helm(u); return; }
      if (u.bay) { this.inBay(u); return; } if (u.ghost && !ORE[u.type]) u.ghost = 0;
      if (o.t === 'service') { this.service(u, o); if (ORE[u.type] && u.ord === o) { this.drive(u); if (D.turret) u.ta = u.a; return; } if (u.ord !== o) return; }
      if (o.t === 'warp') { this.warping(u, o); if (u.ord === o) { this.drive(u); if (D.turret) u.ta = u.a; } return; }
      if (ORE[u.type]) { this.harvest(u); this.drive(u); if (D.turret) this.cover(u); return; }
      if (D.jet) { this.jet(u); return; } if (D.plane) { this.lift(u); return; }
      if (D.fly && u.hp < u.max && this.tick % 20 === 0) { const b = this.padOf(u); if (b && hyp(b.x - u.x, b.y - u.y) < 2.5) u.hp = Math.min(u.max, u.hp + u.max * 0.03 * PACE.mend); }
      if (D.lands) { this.hover(u); return; }
      if (D.ammo && (u.rearm || u.ammo <= 0)) { // out of bombs: back to an airfield for more, then carry on with the order
        const b = this.padOf(u); u.rearm = 1; u.tgt = 0;
        if (b && hyp(b.x - u.x, b.y - u.y) < 0.8) { u.goal = null; u.sp = 0; if ((this.tick + u.id) % 40 === 0 && ++u.ammo >= D.ammo) u.rearm = 0; } else u.goal = b ? { x: b.x, y: b.y } : null;
        this.drive(u); u.ta = u.a; return;
      }
      if (u.bed > 0 || u.dug) { this.bedded(u, W[u.w]); return; }
      if (D.heal) { if ((this.tick + u.id) % 10 === 0) this.mend(u, D.heal); if (o.t === 'amove' && u.hold > this.tick) { u.sp = 0; return; } }
      if (o.t === 'enter') {
        const b = this.get(o.id);
        if (!b || b.dead || b.unit) this.order(u, { t: 'idle' });
        else if (this.gap(u, b) < 0.45) { this.enter(u, b); return; }
        else if (!u.goal) this.goBuilding(u, b);
      }
      if (o.t === 'mend') { this.mending(u, o); this.drive(u); u.ta = u.a; return; }
      if (o.t === 'load') { // on the way into something, which may be on the move itself
        const e = this.get(o.id); if (!this.mayLoad(u, e)) { this.order(u, { t: 'idle' }); this.drive(u); return; }
        if (this.gap(u, e) < (e.unit ? 0.95 : 0.5)) { if (!this.load(u, e)) this.order(u, { t: 'idle' }); return; }
        if (e.unit ? (this.tick + u.id) % 10 === 0 : !u.goal) { if (!u.goal && (o.tries = (o.tries || 0) + 1) > 12) this.order(u, { t: 'idle' }); else if (e.unit) this.go(u, e.x, e.y); else this.goBuilding(u, e); }
        this.drive(u); u.ta = u.a; return;
      }
      if (o.t === 'rig') { this.rig(u, o); this.drive(u); u.ta = u.a; return; }
      if (o.t === 'lay') { this.lay(u); this.drive(u); u.ta = u.a; return; }
      const w = u.w && W[u.w];
      if (o.t === 'explore') this.explore(u, o);
      if (o.t === 'guard') this.guard(u, o, w);
      else if (w) {
        const look = (this.tick + u.id) % 8 === 0;
        if (o.t === 'attack') {
          const t = this.target(o.id);
          if (!t || t.dead || t.ruin || this.ally(u.p, this.who(t))) this.order(u, { t: 'idle' });
          else if (t.deck && this.onSpan(t, u)) { // off the bridge first, or it takes them down with it
            if (!u.goal || !o.off) { o.off = 1; const [ux, uy] = this.lane(t.deck), s = Math.sign(along(t.deck, u.x - t.x, u.y - t.y)) || 1, q = t.deck.len / 2 + 1.5; this.go(u, t.x + ux * s * q, t.y + uy * s * q); }
          }
          else { u.tgt = t.id; this.storm(u, w, t); }
        } else {
          let t = u.tgt ? this.valid(u, w, u.tgt) : null;
          if (!t && u.tgt) { u.tgt = 0; if (o.t === 'idle' && u.goal && !u.back) u.goal = null; }
          if (o.t === 'move' || o.t === 'service' || o.t === 'explore') {
            if (u.goal || o.t !== 'move') { // shoot on the move if there is a turret
              if (D.turret) {
                if (look && !t) t = this.scan(u, w, 0, false);
                if (t && this.gap(u, t) > this.reach(w, t)) t = null;
                u.tgt = t ? t.id : 0; if (t) this.engage(u, w, t, false);
              }
            } else { this.order(u, { t: 'idle' }); }
          } else {
            const am = o.t === 'amove';
            if (look && (!t || (!t.unit && !t.wp))) { const s = this.scan(u, w, am ? 2 : u.fly ? 1 : 1.5, am); if (s && (!t || s.unit || s.wp)) t = s; }
            if (look && !t && am) { const b = this.breach(u, o.x, o.y); if (b && this.canHit(w, b)) { if (b.seen >> u.p & 1 && this.gap(u, b) <= this.reach(w, b)) t = b; else if (u.via !== b.id || !u.goal) { u.via = b.id; this.goBuilding(u, b); } } } // walled off: shoot a way in
            if (!t && !am && u.foe && this.tick - u.hit < 30) { const f = this.valid(u, w, u.foe); if (f && this.gap(u, f) < D.sight + 4) t = f; u.foe = 0; }
            if (t) {
              u.tgt = t.id;
              const leash = hyp(u.x - u.ax, u.y - u.ay);
              if (this.gap(u, t) > this.reach(w, t) + (am ? 4 : 5) || (!am && leash > 7)) { u.tgt = 0; u.goal = null; if (!am) this.go(u, u.ax, u.ay); }
              else if (am) this.storm(u, w, t); else this.engage(u, w, t, true);
              if (am) { u.ax = u.x; u.ay = u.y; }
            } else if (am) {
              if (!u.goal) {
                if (hyp(u.x - o.x, u.y - o.y) < 2.5 || u.gave > 3) { u.gave = 0; this.corner(u); }
                else { u.gave = (u.gave || 0) + 1; this.go(u, o.x, o.y, o.fx, o.fy); }
              } else if (u.sp > 0.03) u.gave = 0;
            }
          }
        }
      } else if (o.t === 'move' && !u.goal) this.order(u, { t: 'idle' });
      else if (o.t === 'amove' && !u.goal) this.corner(u);
      if (!u.goal && !u.fly && !this.passAt(u.x, u.y, u.hov)) { // a building went up on top of us
        const c = this.nearest(u.x, u.y, 0, u.hov); if (c >= 0) this.shift(u, Math.sign(c % N + 0.5 - u.x) * Math.min(D.speed * DT, Math.abs(c % N + 0.5 - u.x)), Math.sign(((c / N) | 0) + 0.5 - u.y) * Math.min(D.speed * DT, Math.abs(((c / N) | 0) + 0.5 - u.y)));
      }
      this.drive(u);
      if (D.turret && !u.tgt) u.ta = turnTo(u.ta, u.a, D.turret * 0.6 * DT);
      if (!D.turret) u.ta = u.a;
    }
    enter(u, b) {
      if (u.type === 'spy') { if (this.canSpy(u.p, b)) { u.dead = 1; u.gone = 1; this.infiltrate(u, b); } else this.order(u, { t: 'idle' }); return; }
      u.dead = 1; u.gone = 1;
      if (this.defuse(b)) this.emit('defused', { p: u.p, x: b.x, y: b.y, type: b.type }); if (this.ally(u.p, b.p)) { b.hp = b.max; b.fix = false; this.power(); this.emit('fixed', { p: u.p, x: b.x, y: b.y }); return; }
      if (b.men.length) this.unload(b); while (b.want) this.scrap(b); this.undrone(b); this.comeDown(b, true); const old = b.p, ruin = b.ruin; if (ruin) { b.ruin = 0; b.hp = b.max; } b.p = u.p; b.rally = null; b.prime = false; b.fix = false; b.tgt = 0; b.seen |= this.players[u.p].mates;
      if (b.type === 'derrick' && !ruin) this.players[u.p].credits += 500; // nothing left in the tanks of a wreck
      this.power(); this.emit('capture', { p: u.p, old, ruin, type: b.type, x: b.x, y: b.y });
    }
    cover(u) { // the gun on an armed harvester: at whatever is in reach, while the work goes on
      const w = W[u.w]; let t = u.tgt ? this.valid(u, w, u.tgt) : null; if (t && this.gap(u, t) > this.reach(w, t)) t = null; if (!t && (this.tick + u.id) % 8 === 0) t = this.scan(u, w, 0, false);
      u.tgt = t ? t.id : 0; if (t) this.engage(u, w, t, false); else u.ta = turnTo(u.ta, u.a, U[u.type].turret * DT);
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
          const taken = new Set(); for (const o of this.units) if (o !== u && ORE[o.type] && o.cell >= 0) taken.add(o.cell);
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
          if (++u.dig % DIG) break;
          { const got = Math.min(50, this.ore[u.cell]); this.ore[u.cell] -= got; this.oreVer++; u.cargo += got * (this.gem[u.cell] ? 2 : 1); }
          if (u.cargo >= LOAD) { u.cargo = LOAD; u.hs = 'back'; u.cell = -1; } else if (this.ore[u.cell] < 50) { u.hs = 'seek'; u.cell = -1; }
          break;
        case 'back': {
          let r = this.get(u.ref); if (!r || r.dead || r.p !== u.p || r.type !== 'refinery') { r = refs(); u.ref = r ? r.id : 0; }
          if (!r) break;
          const { x: dx, y: dy } = this.before(r, 0.55);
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
          { const r = this.get(u.ref); u.ghost = 1; u.a = turnTo(u.a, r && r.type === 'refinery' ? OUT[r.r4] : Math.PI / 2, 4 * DT); }
          const k = Math.min(u.cargo, 20); u.cargo -= k; const P = this.players[u.p], v = Math.round(k * P.income * (P.mill ? 1.2 : 1)); P.credits += v; P.stat.mined += v;
          if (u.cargo <= 0) { const r = this.get(u.ref); if (r && r.dock === u.id) r.dock = 0; u.ref = 0; u.hs = 'seek'; u.cell = -1; }
          break;
        }
        default: u.hs = 'seek';
      }
    }
    building(b) {
      const D = B[b.type];
      if (b.up < 1) { b.up += DT / (1.6 * PACE.bld); if (b.up >= 1) { b.up = 1; this.power(); this.emit('built', { p: b.p, type: b.type, x: b.x, y: b.y, id: b.id }); } return; }
      if (b.fix && this.tick % 4 === 0) {
        const P = this.players[b.p], hp = b.max * 0.008 * PACE.mend, c = Math.max(1, Math.round(D.cost * 0.008 * PACE.mend * 0.35));
        if (P.credits >= c) { P.credits -= c; b.hp = Math.min(b.max, b.hp + hp); if (b.hp >= b.max) { b.fix = false; this.power(); } }
      }
      if (b.type === 'depot' && b.p >= 0 && (this.tick + b.id) % 10 === 0) this.beckon(b);
      if (b.type === 'derrick' && b.p >= 0 && this.tick % 40 === 0) { const n = 20 * PACE.oil; this.players[b.p].credits += n; this.players[b.p].stat.mined += n; }
      if (!b.wp || b.p < 0 || b.stun > this.tick) return;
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
      if (this.held) for (const L of [this.units, this.blds]) for (const e of L) if (e.men.some(u => u.dead)) { for (const u of e.men) if (u.dead) { this.held--; this.ents.delete(u.id); } e.men = e.men.filter(u => !u.dead); if (!e.men.length) e.spot = 0; }
      if (d) { this.units = this.units.filter(u => !u.dead); this.hash(); }
      d = false; for (const b of this.blds) if (b.dead) { d = true; this.ents.delete(b.id); }
      if (d) this.blds = this.blds.filter(b => !b.dead);
    }
    sight() {
      for (const P of this.players) { // allies see what each other sees: worked out once for the first of them, then copied
        const lead = this.players.find(q => P.mates >> q.id & 1); if (lead !== P) { P.vis.set(lead.vis); P.expl.set(lead.expl); continue; }
        P.vis.fill(0);
        const stamp = (e, r) => {
          const cx = e.x | 0, cy = e.y | 0;
          for (const [dx, dy] of disc(r)) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < N && y < N) { const i = y * N + x; P.vis[i] = 1; P.expl[i] = 1; } }
        };
        const eyes = this.eyes(P);
        for (const u of this.units) if (eyes >> u.p & 1) stamp(u, U[u.type].sight + (u.crew ? CREW[u.type].sight : 0));
        for (const u of this.inside()) if (eyes >> u.p & 1) stamp(u, U[u.type].sight + (u.crew ? CREW[u.type].sight : 0));
        for (const b of this.blds) if (b.p >= 0 && eyes >> b.p & 1) stamp(b, B[b.type].sight + (b.w > 1 ? 1 : 0));
        if (this.overhead(P.id)) { P.vis.fill(1); P.expl.fill(1); }
        if (this.truce) this.blind(P);
        for (let y = 1; y < N; y += 3) for (let x = 1; x < N; x += 3) if (P.vis[y * N + x]) P.last[y * N + x] = this.tick;
        for (const b of this.blds) if (!(b.seen >> P.id & 1)) { const V = b.type === 'house' ? P.expl : P.vis; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (V[(b.cy + y) * N + b.cx + x]) b.seen |= P.mates; }
        for (const b of this.bricks) if (P.vis[b.i]) b.seen |= P.mates;
      }
    }
    growOre() { for (const i of this.oreCells) if (!this.occ[i] && this.ore[i] < this.oreMax[i]) this.ore[i] = Math.min(this.oreMax[i], this.ore[i] + 14); this.oreVer++; }
    // A player is out once their last building falls, whatever units they have left, a Mobile HQ included (Nick's rule). Derricks and walls don't count
    // What a player has left that counts, and whether they are down to their last few after having had a proper base: then the page marks those for their rivals
    stands(p) { return this.blds.filter(b => b.p === p && b.type !== 'derrick' && !b.dead); }
    cornered(p) { const n = this.stands(p).length; return n > 0 && n <= LAST && this.players[p].most >= LAST * 2; }
    judge() {
      if (this.over) return;
      for (const P of this.players) if (P.alive) {
        const n = this.stands(P.id).length, ok = n > 0; P.most = Math.max(P.most, n);
        if (!ok) { P.alive = false; for (const o of [...this.obs.values()]) if (o.p === P.id) this.obs.delete(o.i); for (const b of this.bricks.slice()) if (b.p === P.id) this.crumble(b); this.bombs = this.bombs.filter(q => q.p !== P.id); for (const u of this.units.concat(this.inside())) if (u.p === P.id) { u.hp = 0; this.kill(u, null); } for (const b of this.blds) if (b.p === P.id && !b.dead) { b.p = -1; b.tgt = 0; b.fix = false; } this.emit('defeat', { p: P.id }); } // their derricks are up for grabs again
      }
      const left = this.players.filter(p => p.alive); // over once everyone left is on one side. winner: one of them
      if (left.every(p => this.ally(p.id, left[0].id))) { this.over = { winner: left.length ? left[0].id : -1, tick: this.tick }; this.emit('over', this.over); }
    }
    // cheap fingerprint, for checking that two runs stayed identical
    sum() {
      let h = this.tick; const mix = v => { h = (Math.imul(h ^ (v | 0), 16777619) + 12345) | 0; };
      for (const u of this.units.concat(this.inside())) { mix(u.id); mix(u.x * 1000); mix(u.y * 1000); mix(u.hp * 10); mix(u.in); }
      for (const b of this.blds) { mix(b.id); mix(b.hp * 10); mix(b.p); mix(b.arms * 16 + b.want); mix(b.warm); if (b.mis) mix(b.mis.prog * 1e6); if (b.uav) mix(b.uav.prog * 1e6); mix(b.set); mix(b.aloft); } for (const b of this.spans) { mix(b.hp * 10); mix(b.dead); } for (const b of this.bricks) { mix(b.id); mix(b.hp * 10); } for (const q of this.bombs) mix(q.at); mix(this.felled.length); for (const o of this.obs.values()) { mix(o.i); mix(o.hp * 10); } for (const p of this.players) mix(p.credits);
      return h;
    }
  }
  G.Sim = Sim; G.simUtil = { hyp, wrap, turnTo };
})(globalThis.G = globalThis.G || {});
