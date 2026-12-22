// Units must stay between the railings. node test/bridge.js [seed] [minutes]
const G = require('./load.js'), [seed = 4, mins = 14] = process.argv.slice(2);
const s = new G.Sim({ map: 'bridges', seed: +seed, credits: 7500, players: [{ name: 'A', color: 0, ai: 'hard' }, { name: 'B', color: 1, ai: 'hard' }] });
let on = 0, off = 0, worst = 0, jump = 0, sides = new Set(), crossed = new Set(); const first = new Map();
for (let i = 0; i < mins * 1200 && !s.over; i++) {
  s.step(); s.ev.length = 0;
  for (const u of s.units) if (!u.fly && !u.dead) for (const b of s.map.bridges) {
    const dx = u.x - b.x, dy = u.y - b.y, al = (dx - dy) * Math.SQRT1_2, ac = Math.abs(dx + dy) * Math.SQRT1_2;
    if (Math.abs(al) > b.len / 2 - 1.3 || ac > b.w / 2 + 1.2) continue;
    on++; const over = ac + u.r - (b.w / 2 - 0.17); if (over > 0.02) { off++; worst = Math.max(worst, over); } jump = Math.max(jump, Math.hypot(u.x - u.px, u.y - u.py));
    const k = u.id + ':' + b.x; if (!first.has(k)) first.set(k, Math.sign(al)); else if (Math.sign(al) !== first.get(k)) crossed.add(k);
  }
}
console.log(`seed ${seed}: ${on} unit-ticks on bridges, ${off} past the railing (worst ${worst.toFixed(2)}), ${crossed.size} crossings, biggest step ${jump.toFixed(2)}`); if (off) process.exitCode = 1;
