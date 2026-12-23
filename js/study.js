// Research and the advanced plants: what a plant takes, which field each centre works on, what the levels do, and the upgraded defences that Technology brings.
// The numbers are in X and MK in data.js. Part of the Sim, so the rules of sim.js apply.
(function (G) {
  const { TPS, W, U, B, X, MK, REFIT, PLANTS, NEXT } = G.data;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // What units and defences carry with them (kit): their own once they have it, even if the research is lost afterwards. arm is the only one where less is better
  const KIT = ['dmg', 'arm', 'quick', 'raze', 'heal'], better = (a, b) => ({ dmg: Math.max(a.dmg, b.dmg), arm: Math.min(a.arm, b.arm), quick: Math.max(a.quick, b.quick), raze: Math.max(a.raze, b.raze), heal: Math.max(a.heal, b.heal) });

  Object.assign(G.Sim.prototype, {
    centres(p) { return this.blds.filter(b => b.p === p && b.type === 'armoury' && !b.dead && b.up >= 1); },
    // The centre that would take on field k: the one already given to it, or one still free
    centreFor(p, k) { const L = this.centres(p); return L.find(b => b.field === k) || L.find(b => !b.field); },
    // Why player p can't start the next level of field k now, or '' if nothing stands in the way:
    // none (needs a new centre), full (and there can't be another), raising (its centre is on order or going up), done (all levels known), busy (being worked on), needs (a building is missing)
    cannot(p, k) {
      if (!own(X, k)) return 'full'; const P = this.players[p], b = this.centreFor(p, k); if (!b) return (P.stole[k] || 0) >= X[k].lv.length ? 'done' : this.pledged(p, k) ? 'raising' : this.count(p, 'armoury') + (this.ordered(p) ? 1 : 0) >= B.armoury.max ? 'full' : 'none';
      const l = X[k].lv[b.field ? b.lv : P.stole[k] || 0]; if (!l) return 'done'; if (b.job) return 'busy'; return l.req && !this.has(p, l.req) ? 'needs' : '';
    },
    ordered(p) { const q = this.players[p].q.bld; return q && q.type === 'armoury' ? q.k : ''; }, // the field of a centre that is on order
    pledged(p, k) { return this.players[p].fields.includes(k) || this.ordered(p) === k; }, // a field has one centre at most, even while that is going up
    task(j) { return X[j.k].lv[j.lv - 1]; }, // what a centre's job costs and how long it takes

    // ---------- advanced plants ----------
    others(p, k) { let n = 0; for (const q in PLANTS) if (q !== k && this.count(p, q)) n++; return n; }, // plants player p has besides k, finished or going up
    // What player p still has to build before type can be: a plant needs a weapons lab too if there is another, and nothing at all with stolen plans
    missing(p, type) {
      const P = this.players[p], d = U[type] || B[type]; if (PLANTS[type] && P.plans.includes(type)) return [];
      const L = d.req.filter(r => !this.has(p, r)); if (PLANTS[type] && this.others(p, type) && !this.has(p, NEXT.req)) L.push(NEXT.req); return L;
    },
    // What player p pays for a unit or building
    price(p, type) {
      const P = this.players[p]; if (U[type]) return Math.round(U[type].cost * (1 - P.cheap));
      return B[type].cost + (PLANTS[type] && !P.plans.includes(type) ? NEXT.cost * this.others(p, type) : 0);
    },

    // ---------- research ----------
    study(p, k) {
      if (typeof k !== 'string' || !own(X, k) || this.cannot(p, k)) return; const b = this.centreFor(p, k);
      if (!b.field) this.assign(b, k); b.job = { k, lv: b.lv + 1, prog: 0, paid: 0 };
    },
    // Give a centre its field. It is chosen when the centre is ordered. Only a captured one still has to be told
    assign(b, k) { b.field = k; b.lv = this.players[b.p].stole[k] || 0; this.power(); },
    // Stop the work in a centre or silo and give the money back
    quit(b) { while (b.want) this.scrap(b); const j = b.job; if (!j) return; b.job = null; this.players[b.p].credits += j.paid; },
    finish(b) { const { k, lv } = b.job, p = b.p; b.job = null; b.lv = lv; this.power(); this.emit('tech', { p, k, lv }); },
    // A level that comes from elsewhere, such as a spy: into the centre for that field if there is one, or else kept for good
    learn(P, k, lv) { const b = this.centres(P.id).find(b => b.field === k); if (b) b.lv = Math.max(b.lv, lv); else P.stole[k] = Math.max(P.stole[k] || 0, lv); this.power(); },
    // The centre is gone, and all that was worked out there with it. by: whoever did it
    forget(b, by) { if (b.lv) this.emit('lost', { p: b.p, k: b.field, lv: b.lv, by: by ? (by.p !== undefined ? by.p : by.id) : -1 }); b.field = ''; b.lv = 0; },
    // What player P knows, worked out from the centres that stand. Called by power(), so whenever a building comes or goes
    recall(P) {
      const C = this.blds.filter(b => b.p === P.id && !b.dead && b.type === 'armoury'), tech = {}; P.fields = C.filter(b => b.field).map(b => b.field);
      for (const k in X) { const v = C.reduce((a, b) => b.field === k && b.up >= 1 ? Math.max(a, b.lv) : a, P.stole[k] || 0); if (v) tech[k] = v; }
      const sum = q => { let v = 0; for (const f in X) v += (X[f][q] || 0) * (tech[f] || 0); return v; }, best = q => { for (const f in X) if (X[f].best && X[f].best[q] && tech[f] >= X[f].lv.length) return X[f].best[q]; return 0; };
      P.tech = tech; P.make = 1 + sum('make'); P.cheap = sum('cheap'); P.ore = 1 + sum('ore'); P.raise = 1 + sum('raise'); P.oil = best('oil') || 1; P.over = best('charge') || 1; P.grid = best('grid') || 1;
      const k = { dmg: 1 + sum('dmg'), arm: 1 - sum('arm'), quick: 1 + sum('spd'), raze: best('raze') || 1, heal: best('heal') }, was = P.kit; if (KIT.every(q => k[q] === was[q])) return; P.kit = k;
      for (const L of [this.units, this.blds, this.inside()]) for (const e of L) if (e.p === P.id && !e.dead) e.kit = better(e.kit, k);
    },

    // ---------- upgraded defences ----------
    arm(b) { return b.mk ? MK[b.type].w : W[b.wp]; }, // what a building fires
    canMark(p, type) { return p >= 0 && own(MK, type) && (this.players[p].tech.tech || 0) >= MK[type].lv; },
    canRefit(p, b) { return !!b && !b.unit && !b.dead && b.p === p && b.up >= 1 && !b.mk && !b.refit && this.canMark(p, b.type); },
    refit(b) { const P = this.players[b.p]; if (!this.canRefit(b.p, b) || P.credits < MK[b.type].price) return; P.credits -= MK[b.type].price; P.stat.spent += MK[b.type].price; b.refit = REFIT.time * TPS; },
    mark(b) { b.mk = 1; b.refit = 0; const f = b.hp / b.max; b.max = Math.round(b.max * REFIT.hp); b.hp = b.max * f; },
  });
})(globalThis.G = globalThis.G || {});
