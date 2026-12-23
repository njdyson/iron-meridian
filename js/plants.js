// The advanced plants: what each takes and costs, and how many a player can have. The numbers are in PLANTS and NEXT in data.js.
// Part of the Sim, so the rules of sim.js apply.
(function (G) {
  const { U, B, PLANTS, NEXT } = G.data;

  Object.assign(G.Sim.prototype, {
    others(p, k) { let n = 0; for (const q in PLANTS) if (q !== k) n += this.count(p, q); return n; }, // plants player p has besides k, finished or going up
    // Whether player p has as many of type as there can be. Plants share one limit
    full(p, type) { const d = U[type] || B[type]; return (!!d.max && this.count(p, type) >= d.max) || (!!PLANTS[type] && this.others(p, type) >= NEXT.most); },
    // What player p still has to build before type can be: a plant needs a weapons lab too if there is another, and nothing at all with stolen plans
    missing(p, type) {
      const P = this.players[p], d = U[type] || B[type]; if (PLANTS[type] && P.plans.includes(type)) return [];
      const L = d.req.filter(r => !this.has(p, r)); if (PLANTS[type] && this.others(p, type) && !this.has(p, NEXT.req)) L.push(NEXT.req); return L;
    },
    // What player p pays for a unit or building
    price(p, type) { return (U[type] || B[type]).cost + (PLANTS[type] && !this.players[p].plans.includes(type) ? NEXT.cost * this.others(p, type) : 0); },
  });
})(globalThis.G = globalThis.G || {});
