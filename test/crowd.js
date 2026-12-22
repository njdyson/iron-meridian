// How much units pile into each other while fighting. node test/crowd.js [map] [seed] [minutes]
const G = require('./load.js'), [map = 'basin', seed = 1, mins = 14] = process.argv.slice(2);
const s = new G.Sim({ map, seed: +seed, credits: 7500, players: [{ name: 'A', color: 0, ai: 'hard' }, { name: 'B', color: 1, ai: 'hard' }] });
let n = 0, deep = 0, sum = 0, shots = 0; const t0 = Date.now();
for (let i = 0; i < mins * 1200 && !s.over; i++) {
  s.step(); for (const e of s.ev) if (e.t === 'fire') shots++; s.ev.length = 0; if (i % 10) continue;
  const L = s.units.filter(u => !u.dead && !u.fly && !u.ghost && !u.out), hot = L.filter(u => s.tick - (u.shot || -99) < 60);
  for (const a of hot) { let w = 0; for (const b of L) if (b !== a) { const r = a.r + b.r, d = Math.hypot(a.x - b.x, a.y - b.y); if (d < r) w = Math.max(w, (r - d) / (2 * Math.min(a.r, b.r))); } n++; sum += Math.min(1, w); if (w > 0.25) deep++; }
}
console.log(`${map} seed ${seed}: fighting units overlap by ${(100 * sum / n).toFixed(1)}% on average, ${(100 * deep / n).toFixed(1)}% are badly overlapped (${n} samples, ${shots} shots, ${((Date.now() - t0) / s.tick).toFixed(2)} ms/tick, winner ${s.over && s.over.winner} at ${(s.tick / 1200).toFixed(1)} min)`);
