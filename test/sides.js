// MAPS=plain,canyon in front keeps to those maps.
// Are the three sides evenly matched? Computer against computer, every pairing, both starting corners. node test/sides.js [battles per pairing and corner] [ai] [first seed]
const G = require('./load.js'), { fork } = require('child_process'), F = Object.keys(G.data.FAC), M = process.env.MAPS ? process.env.MAPS.split(',') : Object.keys(G.map.MAPS);
if (process.argv[2] === 'one') {
  process.on('message', ({ map, a, b, seed, ai }) => {
    const s = new G.Sim({ map, seed, credits: 7500, players: [{ name: 'A', color: 0, ai, fac: a }, { name: 'B', color: 1, ai, fac: b }] }), t = Date.now(), made = [{}, {}], used = [0, 0]; let worst = 0;
    while (!s.over && s.tick < 48000) { const q = Date.now(); s.step(); worst = Math.max(worst, Date.now() - q); for (const e of s.ev) { if (e.t === 'unit') made[e.p][e.type] = (made[e.p][e.type] || 0) + 1; if (e.t === 'power') used[e.p]++; } s.ev.length = 0; }
    process.send({ a, b, map, seed, win: s.over ? s.over.winner : -1, min: s.tick / 1200, made, used, ms: (Date.now() - t) / s.tick, worst });
  });
} else {
  const [n = 2, ai = 'hard', first = 1] = process.argv.slice(2), jobs = [], win = {}, played = {}, made = {}, rec = {}; let mins = 0, slow = 0, count = 0, none = 0; const used = {};
  for (const a of F) for (const b of F) if (a !== b) for (const map of M) for (let i = 0; i < n; i++) jobs.push({ map, a, b, ai, seed: +first + i });
  const total = jobs.length;
  const done = () => { console.log(`${count} battles, ${(mins / count).toFixed(1)} min on average, ${none} unfinished, slowest average ${slow.toFixed(2)} ms/tick`); for (const f of F) console.log(f.padEnd(7), `won ${win[f] || 0} of ${played[f]}`, 'powers used', used[f], JSON.stringify(made[f])); console.log(rec); };
  for (let c = 0; c < Math.min(require('os').cpus().length, total); c++) {
    const w = fork(__filename, ['one']), next = () => { const j = jobs.shift(); if (j) w.send(j); else w.kill(); };
    w.on('message', r => { count++; mins += r.min; slow = Math.max(slow, r.ms); [r.a, r.b].forEach((f, i) => { played[f] = (played[f] || 0) + 1; used[f] = (used[f] || 0) + r.used[i]; made[f] = made[f] || {}; for (const k in r.made[i]) made[f][k] = (made[f][k] || 0) + r.made[i][k]; }); if (r.win < 0) none++; else { const f = [r.a, r.b][r.win], g = [r.b, r.a][r.win]; win[f] = (win[f] || 0) + 1; rec[f + ' beat ' + g] = (rec[f + ' beat ' + g] || 0) + 1; } next(); if (count === total) done(); }); next();
  }
}
