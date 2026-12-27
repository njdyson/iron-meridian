// MAPS=plain,canyon in front keeps to those maps.
// Battles with three and four players, and allies. node test/many.js        quick checks of maps and rules
// node test/many.js three|four|teams [battles per map] [ai] [first seed]    computers against each other: does every base win its share?
const G = require('./load.js'), { U, TPS } = G.data, { N, T } = G.map, { fork } = require('child_process'), M = process.env.MAPS ? process.env.MAPS.split(',') : Object.keys(G.map.MAPS), mode = process.argv[2];
const setup = (map, seed, n, teams, ai, credits = 7500) => ({ map, seed, credits, players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, color: i, ai, team: teams ? (i < 2 ? 1 : 2) : undefined })) });
if (mode === 'one') {
  process.on('message', j => {
    const s = new G.Sim(setup(j.map, j.seed, j.mode === 'three' ? 3 : 4, j.mode === 'teams', j.ai)), out = [], ms = []; let most = 0;
    while (!s.over && s.tick < 72000) { const t = performance.now(); s.step(); ms.push(performance.now() - t); for (const e of s.ev) if (e.t === 'defeat') out.push(`${e.p} at ${(s.tick / 1200).toFixed(0)}`); s.ev.length = 0; most = Math.max(most, s.units.length); }
    const sum = ms.reduce((a, b) => a + b, 0) / ms.length; ms.sort((a, b) => a - b); process.send(Object.assign(j, { win: s.over ? s.over.winner : -1, min: s.tick / 1200, out, most, avg: sum, p99: ms[ms.length * 0.99 | 0], worst: ms[ms.length - 1] }));
  });
} else if (mode) {
  const n = +(process.argv[3] || 4), ai = process.argv[4] || 'hard', first = +(process.argv[5] || 1), jobs = [], won = {}; let mins = 0, count = 0; for (const map of M) for (let i = 0; i < n; i++) jobs.push({ map, seed: first + i, mode, ai }); const total = jobs.length;
  for (let c = 0; c < Math.min(require('os').cpus().length, total); c++) {
    const w = fork(__filename, ['one']), next = () => { const j = jobs.shift(); if (j) w.send(j); else w.kill(); };
    w.on('message', r => { console.log(`${r.map} ${r.seed}: base ${r.win} won in ${r.min.toFixed(1)} min, out: ${r.out.join(', ')}. At most ${r.most} units, ${r.avg.toFixed(2)} ms a step, slowest 1% ${r.p99.toFixed(1)}, worst ${r.worst.toFixed(0)}`); won[r.win] = (won[r.win] || 0) + 1; mins += r.min; if (++count === total) console.log(mode, 'won by base', won, `${(mins / count).toFixed(1)} min on average`); next(); }); next();
  }
} else {
  let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); }, run = (s, n) => { const ev = []; for (let i = 0; i < n; i++) { s.step(); ev.push(...s.ev); s.ev.length = 0; } return ev; };
  for (const id of M) {
    let uneven = 0, lost = 0, off = 0; for (let seed = 1; seed <= 25; seed++) for (const n of [3, 4]) {
      const m = G.map.gen(id, seed, n), ore = Array(n).fill(0); if (m.starts.length !== n) lost++;
      for (let i = 0; i < N * N; i++) { if (n === 4 && (m.type[i] !== m.type[G.map.quarter.cell(i)] || m.ore[i] !== m.ore[G.map.quarter.cell(i)])) uneven++; if (m.ore[i]) { const d = m.starts.map(s => Math.hypot(s.x - i % N, s.y - (i / N | 0))); ore[d.indexOf(Math.min(...d))] += m.ore[i]; } }
      if (Math.max(...ore) > Math.min(...ore) * 1.12) uneven++; for (const b of m.bridges) for (const e of [-1, 1]) { const [x, y] = [[Math.SQRT1_2, -Math.SQRT1_2], [Math.SQRT1_2, Math.SQRT1_2], [1, 0], [0, 1]][b.dir].map((v, k) => (k ? b.y : b.x) + v * e * (b.len / 2 + 0.6)); if (m.type[(y | 0) * N + (x | 0)] !== T.GROUND) off++; }
    } ok(`${id}: 50 maps for three and four, even ground, bridges that reach land`, !uneven && !lost && !off);
  }
  const mk = (n, teams) => { const s = new G.Sim(setup('basin', 3, n, teams, null, 50000)); for (const u of s.units) u.dead = 1; s.sweep(); return s; }, mid = N / 2, put = (s, t, p, dx, dy = 0) => { const c = s.nearest(mid + dx, mid + dy, 0); return s.addUnit(t, p, c % N + 0.5, (c / N | 0) + 0.5, 0); };
  { const s = mk(4, true), a = put(s, 'tank', 0, -2), b = put(s, 'tank', 1, 2); run(s, 100); ok('allies leave each other alone', a.hp === a.max && b.hp === b.max); s.issue(0, { t: 'attack', ids: [a.id], id: b.id }); run(s, 60); ok('even when told not to', b.hp === b.max);
    const c = put(s, 'tank', 2, 0, 5); run(s, 100); ok('and fight the other team together', c.hp < c.max || c.dead); const far = put(s, 'rifle', 1, 0, -25); run(s, 10); ok('each sees what the other sees', s.sees(0, far) && s.sees(1, far)); ok('the other team does not', !s.sees(2, far));
    const h = s.addUnit('medic', 0, a.x + 1, a.y, 0), r = s.addUnit('rifle', 1, a.x, a.y + 1, 0); r.hp = 20; run(s, 200); ok('a medic heals an ally', r.hp > 50 && !!h); const hq = s.blds.find(q => q.p === 1); hq.hp = 100; const e = s.addUnit('engineer', 0, hq.cx - 0.5, hq.cy + 1, 0); s.issue(0, { t: 'enter', ids: [e.id], id: hq.id }); run(s, 100); ok('an engineer repairs an ally\'s building and does not take it', hq.p === 1 && hq.hp === hq.max); }
  { const s = mk(4, true); s.issue(0, { t: 'resign' }); let ev = run(s, 40); ok('the battle goes on while one of a team is left', ev.some(e => e.t === 'defeat') && !s.over); s.issue(2, { t: 'resign' }); run(s, 40); s.issue(3, { t: 'resign' }); ev = run(s, 40); ok('a team wins together, the fallen one included', s.over && s.ally(0, s.over.winner) && s.ally(1, s.over.winner)); }
  { const s = mk(4), d = s.blds.find(b => b.type === 'derrick'); d.p = 1; s.issue(1, { t: 'resign' }); run(s, 40); ok('one player out of four gone: the battle goes on', !s.over && !s.players[1].alive); for (const p of [2, 3]) s.issue(p, { t: 'resign' }); run(s, 40); ok('the last one standing wins', s.over && s.over.winner === 0); }
  { const p = i => ({ name: '', color: i }), s = new G.Sim({ map: 'basin', seed: 1, credits: 0, players: [Object.assign(p(0), { start: 2 }), p(1), Object.assign(p(2), { start: 2 }), Object.assign(p(3), { start: 99 })] }); ok('everyone gets a base of their own, whatever is asked for', new Set(s.players.map(q => q.start)).size === 4 && s.players[0].start === 2); }
  for (const [n, t] of [[3, false], [4, true]]) { const a = new G.Sim(setup('bridges', 6, n, t, 'hard')), b = new G.Sim(setup('bridges', 6, n, t, 'hard')); run(a, 7000); run(b, 7000); ok(`${n} players: the same battle twice ends the same (${a.units.length} units)`, a.sum() === b.sum()); }
  require('../js/roster.js'); const R = G.roster, me = (c, team, seat) => ({ name: 'x', color: c, team, seat });
  { const L = R.cast('teams', [me(1, 1, 0), me(1, 1, 1), me(2, 1, 2)], [{ ai: 'easy' }, { ai: 'easy' }, { ai: 'hard' }], 4); ok('teams: two in each, a colour each, allies side by side', L.filter(p => p.team === 1).length === 2 && new Set(L.map(p => p.color)).size === 4 && new Set(L.map(p => p.start)).size === 4 && L.every(p => (p.start < 2) === (p.team === 1))); ok('a computer takes the empty seat', L[3].ai === 'hard' && L[3].team === 2); ok('more people than seats make a bigger battle', R.fit('duel', 3) === 'three' && R.fit('three', 4) === 'four' && R.fit('teams', 3) === 'teams'); }
  for (const [kind, bases, ways] of [['duel', 2, 2], ['duel', 4, 4], ['three', 3, 6], ['four', 4, 24], ['teams', 4, 16]]) {
    const seen = {}, you = new Set(); let fair = true; for (let d = 0; d < R.DRAWS; d++) { const L = R.cast(kind, [me(1, 1, 0)], [], bases, d), at = L.map(p => p.start), team = L.filter(p => p.team === 1).map(p => p.start); if (new Set(at).size !== L.length || at.some(b => !(b >= 0 && b < bases)) || (team.length === 2 && (team[0] + team[1]) % 2 === 0) || (kind === 'duel' && bases === 4 && Math.abs(at[0] - at[1]) !== 2)) fair = false; seen[at] = (seen[at] || 0) + 1; you.add(at[0]); }
    ok(`${kind} on ${bases} bases: drawn from ${ways} ways to start, all as likely`, fair && you.size === bases && Object.keys(seen).length === ways && new Set(Object.values(seen)).size === 1);
  } ok('a draw from another page that makes no sense is ignored', [undefined, null, 'x', -3, 1.5, NaN].every(d => R.cast('four', [me(1, 1, 0)], [], 4, d).every((p, i) => p.start === i)));
  void U; void TPS; process.exitCode = bad ? 1 : 0; console.log(bad ? bad + ' problems' : 'all good');
}
