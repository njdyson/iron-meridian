// Who fights whom: the kinds of battle, who gets the seats, sides, colours and bases. Used by the title screen and the online lobby.
(function (G) {
  const { COLORS, FAC, DIFF } = G.data;
  const KINDS = {
    duel: { name: '1 v 1', n: 2, tip: 'You against one opponent.' },
    three: { name: '3 players', n: 3, tip: 'Three bases, everyone for themselves.' },
    four: { name: '4 players', n: 4, tip: 'Four bases, everyone for themselves.' },
    teams: { name: '2 v 2', n: 4, teams: 1, tip: 'Two teams. Allies see what the other sees and win together.' },
  };
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k), kindOf = k => own(KINDS, k) ? k : 'duel';
  // The kind of battle once every person has a seat: more people than it has room for make it a bigger one.
  const fit = (kind, people) => people <= KINDS[kindOf(kind)].n ? kindOf(kind) : people > 3 ? 'four' : 'three';

  // people: [{name, color, fac, team, seat}], in order. The rest of the seats go to computers.
  // bots: [{ai, fac}] how good each computer is and which side it plays ('any' for a surprise). The first is for the second seat, and so on,
  // so a computer keeps its settings when a person takes the seat of another. It may come from another player's page, so it is checked.
  // Everyone gets a colour of their own (the first to ask keeps it) and, in a team battle, a place in a team of two.
  function cast(kind, people, bots, bases) {
    const K = KINDS[kind], used = new Set(), size = { 1: 0, 2: 0 }, L = people.map(p => Object.assign({}, p, { ai: null }));
    for (const p of L) if (!COLORS[p.color] || used.has(p.color)) p.color = -1; else used.add(p.color);
    while (L.length < K.n) { const b = (Array.isArray(bots) && bots[L.length - 1]) || {}; L.push({ name: '', color: -1, ai: own(DIFF, b.ai) ? b.ai : 'normal', fac: own(FAC, b.fac) ? b.fac : 'any', bot: L.length - 1 }); }
    for (const p of L) {
      if (p.color < 0) { p.color = COLORS.findIndex((c, i) => !used.has(i)); used.add(p.color); }
      if (p.ai) p.name = K.n > 2 ? COLORS[p.color].name + ' computer' : DIFF[p.ai].name + ' computer';
      if (K.teams) { const t = p.team === 2 ? 2 : 1; p.team = p.ai || size[t] > 1 ? (size[1] < 2 ? 1 : 2) : t; size[p.team]++; } else delete p.team;
    }
    // Allies start side by side. Two players on a map with four bases start across from each other.
    const at = { 1: 0, 2: 2 }; L.forEach((p, i) => { p.start = K.teams ? at[p.team]++ : K.n === 2 && bases === 4 ? i * 2 : i; }); return L;
  }
  // just before a battle: computers told to play any side pick one
  const settle = L => L.map(p => Object.assign({}, p, { fac: own(FAC, p.fac) ? p.fac : Object.keys(FAC)[Math.random() * 3 | 0] }));
  // one entry for each base on a map picture, or nothing where a base stays empty
  const byBase = (L, bases, f) => Array.from({ length: bases }, (_, i) => { const p = L.find(q => q.start === i); return p ? f(p) : null; });

  G.roster = { KINDS, kindOf, fit, cast, settle, byBase };
})(globalThis.G = globalThis.G || {});
