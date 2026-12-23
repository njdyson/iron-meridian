// Is there one best pair of research fields? Computers with the same first plant and different pairs, both corners. node test/fields.js [rounds] [ai] [first seed]
// Each round is 45 battles, every pair against every other once. MAPS=plain,canyon keeps to those maps.
const G = require('./load.js'), { fork } = require('child_process'), F = Object.keys(G.data.X), S = Object.keys(G.data.PLANTS), M = process.env.MAPS ? process.env.MAPS.split(',') : Object.keys(G.map.MAPS);
if (process.argv[2] === 'one') {
  process.on('message', j => {
    const s = new G.Sim({ map: j.map, seed: j.seed, credits: 7500, players: [0, 1].map(i => ({ name: 'AB'[i], color: i, ai: j.ai })) }); s.players.forEach((p, i) => { p.brain.plan = j.plans[i].slice(); p.brain.first = j.plant; });
    while (!s.over && s.tick < 72000) { s.step(); s.ev.length = 0; }
    process.send({ plans: j.plans, win: s.over ? s.over.winner : -1, min: s.tick / 1200, lv: s.players.map(p => Object.values(p.tech).reduce((a, b) => a + b, 0)) });
  });
} else {
  const [n = 2, ai = 'hard', first = 1] = process.argv.slice(2), pairs = [], jobs = [], won = {}, had = {}, w2 = {}, h2 = {}; let mins = 0, none = 0, count = 0, lv = 0;
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) pairs.push([F[i], F[j]]);
  for (let r = 0, k = 0; r < n; r++) for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++, k++) { const q = (k + r) % 2 ? [pairs[i], pairs[j]] : [pairs[j], pairs[i]]; if (r % 2) q.reverse(); jobs.push({ map: M[(k + r) % M.length], seed: +first + r, plant: S[(k + r) % S.length], ai, plans: q.map((p, z) => (k + z) % 2 ? p : p.slice().reverse()) }); }
  const total = jobs.length, done = () => { console.log(`${count} battles, ${(mins / count).toFixed(1)} min on average, ${none} unfinished, ${(lv / count / 2).toFixed(1)} levels each`); for (const f of F) console.log(f.padEnd(6), `won ${won[f] || 0} of ${had[f]} decided against pairs without it`); console.log(Object.keys(h2).sort((a, b) => (w2[b] || 0) / h2[b] - (w2[a] || 0) / h2[a]).map(k => `${k} ${w2[k] || 0}/${h2[k]}`).join('\n')); };
  for (let c = 0; c < Math.min(require('os').cpus().length, total); c++) {
    const w = fork(__filename, ['one']), next = () => { const j = jobs.shift(); if (j) w.send(j); else w.kill(); };
    w.on('message', r => {
      count++; mins += r.min; lv += r.lv[0] + r.lv[1]; if (r.win < 0) none++; else r.plans.forEach((p, i) => { const o = r.plans[1 - i], k = p.slice().sort().join('+'); h2[k] = (h2[k] || 0) + 1; if (r.win === i) w2[k] = (w2[k] || 0) + 1; for (const f of p) if (!o.includes(f)) { had[f] = (had[f] || 0) + 1; if (r.win === i) won[f] = (won[f] || 0) + 1; } });
      next(); if (count === total) done();
    }); next();
  }
}
