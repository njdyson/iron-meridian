// The same money spent on each kind of unit, meeting in the open. Shows what beats what. node test/duel.js [credits] [battles each]
// Each cell is how much of its value the row's side has left, minus what the column's side has left, in percent.
const G = require('./load.js'), { U, W } = G.data, [money = 6000, times = 3] = process.argv.slice(2).map(Number);
const K = Object.keys(U).filter(k => U[k].w && k !== 'bomber' && !U[k].jet), side = k => U[k].fac || 'league', hits = (a, b) => G.Sim.prototype.canHit(W[U[a].w], { fly: U[b].fly, armor: U[b].armor, unit: 1 });
function duel(a, b, seed) {
  const s = new G.Sim({ map: 'basin', seed: 3, credits: 0, players: [{ name: 'A', color: 0, fac: side(a) }, { name: 'B', color: 1, fac: side(b) }] }); s.rs = seed * 999;
  for (const u of s.units) u.dead = 1; s.sweep(); s.block.fill(0); s.blockH.fill(0); s.ver++; const c = G.map.N / 2, ids = [[], []];
  [a, b].forEach((k, p) => { const n = Math.max(1, Math.round(money / U[k].cost)); for (let i = 0; i < n; i++) { const row = i / 7 | 0, d = 7 + row * 1.2; ids[p].push(s.addUnit(k, p, c + (p ? d : -d), c + (i % 7 - 3) * 1.2, p ? Math.PI : 0).id); } }); s.sight();
  const full = ids.map((l, p) => l.length); [0, 1].forEach(p => s.issue(p, { t: 'amove', ids: ids[p], x: c + (p ? -6 : 6), y: c }));
  for (let i = 0; i < 1500 && ids.every(l => l.some(j => s.get(j))); i++) { s.step(); s.ev.length = 0; }
  const left = ids.map((l, p) => l.reduce((v, j) => v + (s.get(j) ? s.get(j).hp / s.get(j).max : 0), 0) / full[p]); return left[0] - left[1];
}
console.log(''.padEnd(10) + K.map(k => k.slice(0, 6).padStart(7)).join(''));
for (const a of K) { let t = 0, n = 0; console.log(a.padEnd(10) + K.map(b => { if (a === b || (!hits(a, b) && !hits(b, a))) return '.'.padStart(7); let v = 0; for (let i = 0; i < times; i++) v += i % 2 ? -duel(b, a, i + 1) : duel(a, b, i + 1); v = Math.round(100 * v / times); t += v; n++; return String(v).padStart(7); }).join('') + '   average ' + Math.round(t / n)); }
