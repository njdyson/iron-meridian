// Research: the designs of the advanced plants, which field each centre works on, what the levels do, and the upgraded defences that Technology brings.
// The numbers are in X and MK in data.js. Part of the Sim, so the rules of sim.js apply.
(function (G) {
  const { TPS, W, U, B, X, FIELDS, MK, REFIT, PLANTS, DESIGN } = G.data;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  Object.assign(G.Sim.prototype, {
    centres(p) { return this.blds.filter(b => b.p === p && b.type === 'armoury' && !b.dead && b.up >= 1); },
    // The centre that would take on field k: the one already given to it, or one still free
    centreFor(p, k) { const L = this.centres(p); return L.find(b => b.field === k) || L.find(b => !b.field); },
    // Why player p can't start the next level of field k now, or '' if nothing stands in the way:
    // done (all levels known), none (no centre), busy (being worked on), full (other fields were chosen), taken (every centre has another field), needs (a building is missing)
    cannot(p, k) {
      const P = this.players[p], l = X[k].lv[P.tech[k] || 0], L = this.centres(p); if (!l) return 'done';
      if (!P.fields.includes(k) && P.fields.length >= FIELDS) return 'full';
      if (!L.length) return 'none'; if (L.some(b => b.job && b.job.k === k)) return 'busy';
      if (!this.centreFor(p, k)) return 'taken'; return l.req && !this.has(p, l.req) ? 'needs' : '';
    },
    // ---------- designs ----------
    task(j) { return j.lv ? X[j.k].lv[j.lv - 1] : DESIGN[j.nth]; }, // what a centre's job costs and how long it takes. lv is 0 for a design
    nth(p) { return Math.min(DESIGN.length - 1, this.players[p].drawn + this.centres(p).filter(b => b.job && !b.job.lv).length); }, // stolen designs don't make the next one dearer
    // Why player p can't start on the design of plant k now, or '': done, none, busy, taken (every centre is at work), needs (a weapons lab)
    undrawn(p, k) {
      const L = this.centres(p); if (this.players[p].designs.includes(k)) return 'done'; if (!L.length) return 'none'; if (L.some(b => b.job && b.job.k === k)) return 'busy';
      if (L.every(b => b.job)) return 'taken'; const r = DESIGN[this.nth(p)].req; return r && !this.has(p, r) ? 'needs' : '';
    },
    // A centre can work on any design between its other work, and isn't bound to a field by it
    draw(p, k) { if (this.undrawn(p, k)) return; const L = this.centres(p).filter(b => !b.job), nth = this.nth(p); (L.find(b => b.field) || L[0]).job = { k, lv: 0, nth, prog: 0, paid: 0 }; },

    study(p, k) {
      if (typeof k === 'string' && own(PLANTS, k)) { this.draw(p, k); return; }
      if (typeof k !== 'string' || !own(X, k) || this.cannot(p, k)) return; const P = this.players[p], b = this.centreFor(p, k);
      b.job = { k, lv: (P.tech[k] || 0) + 1, prog: 0, paid: 0, fresh: !P.fields.includes(k) }; b.field = k; if (b.job.fresh) P.fields.push(k);
    },
    // Stop the work in a centre and give the money back. A field that was only just opened is free to choose again, unless it is to be kept.
    quit(b, keep) {
      const j = b.job; if (!j) return; const P = this.players[b.p]; b.job = null; P.credits += j.paid; if (j.fresh && !keep) { b.field = ''; P.fields = P.fields.filter(k => k !== j.k); }
    },
    learn(P, k, lv) {
      P.tech[k] = Math.max(P.tech[k] || 0, lv); const sum = q => { let v = 0; for (const f in X) v += (X[f][q] || 0) * (P.tech[f] || 0); return v; }, best = q => { for (const f in X) if (X[f].best && X[f].best[q] && P.tech[f] >= X[f].lv.length) return X[f].best[q]; return 0; };
      P.dmg = 1 + sum('dmg'); P.arm = 1 - sum('arm'); P.quick = 1 + sum('spd'); P.make = 1 + sum('make'); P.cheap = sum('cheap'); P.ore = 1 + sum('ore'); P.raise = 1 + sum('raise');
      P.raze = best('raze') || 1; P.heal = best('heal'); P.oil = best('oil') || 1; P.over = best('charge'); P.grid = best('grid') || 1; this.power();
    },
    price(p, type) { return U[type] ? Math.round(U[type].cost * (1 - this.players[p].cheap)) : B[type].cost; }, // what player p pays for a unit or building
    extra(P) { return P.over && this.tick % 2 === 0 ? 1 : 0; }, // more charge for the support power and the missile this tick

    // ---------- upgraded defences ----------
    arm(b) { return b.mk ? MK[b.type].w : W[b.wp]; }, // what a building fires
    canMark(p, type) { return p >= 0 && own(MK, type) && (this.players[p].tech.tech || 0) >= MK[type].lv; },
    canRefit(p, b) { return !!b && !b.unit && !b.dead && b.p === p && b.up >= 1 && !b.mk && !b.refit && this.canMark(p, b.type); },
    refit(b) { const P = this.players[b.p]; if (!this.canRefit(b.p, b) || P.credits < MK[b.type].price) return; P.credits -= MK[b.type].price; P.stat.spent += MK[b.type].price; b.refit = REFIT.time * TPS; },
    mark(b) { b.mk = 1; b.refit = 0; const f = b.hp / b.max; b.max = Math.round(b.max * REFIT.hp); b.hp = b.max * f; },
  });
})(globalThis.G = globalThis.G || {});
