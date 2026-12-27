// Who fights whom: the kinds of battle, who gets the seats, colours and bases. Used by the title screen and the online lobby.
(function (G) {
  const { COLORS, DIFF } = G.data;
  const KINDS = {
    duel: { name: '1 v 1', n: 2, tip: 'You against one opponent.' },
    three: { name: '3 players', n: 3, tip: 'Three bases, everyone for themselves.' },
    four: { name: '4 players', n: 4, tip: 'Four bases, everyone for themselves.' },
    teams: { name: '2 v 2', n: 4, teams: 1, tip: 'Two teams. Allies see what the other sees and win together.' },
  };
  const DRAWS = 48, toss = () => Math.floor(Math.random() * DRAWS); // 48 divides evenly by the number of ways to share out the bases in every kind of battle
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k), kindOf = k => own(KINDS, k) ? k : 'duel';
  // The kind of battle once every person has a seat: more people than it has room for make it a bigger one.
  const fit = (kind, people) => people <= KINDS[kindOf(kind)].n ? kindOf(kind) : people > 3 ? 'four' : 'three';

  // people: [{name, color, team, seat}], in order. The rest of the seats go to computers.
  // bots: [{ai}] how good each computer is. The first is for the second seat, and so on,
  // so a computer keeps its settings when a person takes the seat of another. It may come from another player's page, so it is checked.
  // Everyone gets a colour of their own (the first to ask keeps it) and, in a team battle, a place in a team of two.
  // draw: a number from toss() that settles who gets which base, the same on every page that knows it. Without one, they go in order.
  function cast(kind, people, bots, bases, draw) {
    const K = KINDS[kind], used = new Set(), size = { 1: 0, 2: 0 }, L = people.map(p => Object.assign({}, p, { ai: null }));
    for (const p of L) if (!COLORS[p.color] || used.has(p.color)) p.color = -1; else used.add(p.color);
    while (L.length < K.n) { const b = (Array.isArray(bots) && bots[L.length - 1]) || {}; L.push({ name: '', color: -1, ai: own(DIFF, b.ai) ? b.ai : 'normal', bot: L.length - 1 }); }
    for (const p of L) {
      if (p.color < 0) { p.color = COLORS.findIndex((c, i) => !used.has(i)); used.add(p.color); }
      if (p.ai) p.name = K.n > 2 ? COLORS[p.color].name + ' computer' : DIFF[p.ai].name + ' computer';
      if (K.teams) { const t = p.team === 2 ? 2 : 1; p.team = p.ai || size[t] > 1 ? (size[1] < 2 ? 1 : 2) : t; size[p.team]++; } else delete p.team;
    }
    const d = Number.isInteger(draw) && draw > 0 ? draw % DRAWS : 0, order = L.map((p, i) => i);
    if (K.teams) { // allies start side by side, so the teams move round the map together and allies may change places
      const at = { 1: [0, 1], 2: [2, 3] }, swap = d >> 2; if (swap & 1) at[1].reverse(); if (swap & 2) at[2].reverse(); for (const p of L) p.start = (at[p.team].shift() + d) % 4; return L;
    }
    if (K.n === 2 && bases === 4) { L.forEach((p, i) => { p.start = (i * 2 + d) % 4; }); return L; } // two players on a map with four bases start across from each other
    let k = d; for (let i = K.n; i > 1; i--) { const j = i - 1 - k % i; k = Math.floor(k / i); [order[i - 1], order[j]] = [order[j], order[i - 1]]; } // every order is as likely as any other
    L.forEach((p, i) => { p.start = order[i]; }); return L;
  }
  // one entry for each base on a map picture, or nothing where a base stays empty
  const byBase = (L, bases, f) => Array.from({ length: bases }, (_, i) => { const p = L.find(q => q.start === i); return p ? f(p) : null; });

  G.roster = { KINDS, DRAWS, kindOf, fit, toss, cast, byBase };
})(globalThis.G = globalThis.G || {});
