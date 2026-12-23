// Computer against computer, no graphics. node test/battle.js [map] [ai0] [ai1] [seed] [minutes]. An ai can name the plant it goes for: hard:dynamo
const G = require('./load.js');
const [map = 'bridges', a = 'normal', b = 'normal', seed = 1, mins = 30] = process.argv.slice(2);
const mk = () => new G.Sim({ map, seed: +seed, credits: 7500, players: [{ name: 'A', color: 0, ai: a.split(':')[0] }, { name: 'B', color: 1, ai: b.split(':')[0] }] });
const aim = s => { [a, b].forEach((q, i) => { if (q.split(':')[1]) s.players[i].brain.first = q.split(':')[1]; }); return s; };
const s = aim(mk()), t0 = Date.now(); let worst = 0;
for (let i = 0; i < mins * 1200 && !s.over; i++) {
  const t = Date.now(); s.step(); worst = Math.max(worst, Date.now() - t); s.ev.length = 0;
  for (const u of s.units) if (!(u.x >= 0 && u.x < G.map.N && u.y >= 0 && u.y < G.map.N)) throw new Error('bad pos ' + JSON.stringify(u));
  if (process.env.V && i % 1200 === 1199) {
    console.log('min', (i + 1) / 1200, s.players.map(p => { const c = {}; for (const e of s.units.concat(s.blds)) if (e.p === p.id) c[e.type] = (c[e.type] || 0) + 1; return `\n  $${p.credits} pw ${p.supply}/${p.drain} mined ${p.stat.mined} waves ${p.brain.waves} ` + JSON.stringify(c); }).join(''));
  }
}
console.log(map, a, 'v', b, 'seed', seed, 'winner', s.over && s.over.winner, 'min', (s.tick / 1200).toFixed(1), 'ms/tick', ((Date.now() - t0) / s.tick).toFixed(3), 'worst', worst, 'units', s.units.length);
if (process.env.R) { const r = aim(mk()); while (r.tick < s.tick) r.step(); console.log('replay identical:', r.sum() === s.sum()); }
