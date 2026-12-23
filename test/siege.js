// Defences against the same money's worth of attackers. node test/siege.js [credits] [battles each]
// Each cell is how much of its value the defence has left, minus what the attackers have left, in percent. Then how long one of each stands against four battle tanks, and how many it takes with it.
const G = require('./load.js'), { U, B, W, TPS } = G.data, [money = 4000, times = 4] = process.argv.slice(2).map(Number);
const D = Object.keys(B).filter(k => B[k].w1 && !W[B[k].w1].airOnly), A = ['rifle', 'rocket', 'flame', 'coil', 'buggy', 'tank', 'skim', 'heavy', 'lance', 'howitzer', 'hail'], c = G.map.N / 2;
function siege(d, a, n, m, seed) {
  const s = new G.Sim({ map: 'basin', seed: 3, credits: 0, players: [{ name: 'A', color: 0, fac: B[d].fac || 'league' }, { name: 'B', color: 1, fac: U[a].fac || 'league' }] }); s.rs = seed * 999;
  for (const u of s.units) u.dead = 1; for (const b of s.blds) if (b.p < 0) b.dead = 1; s.sweep(); s.block.fill(0); s.blockH.fill(0); s.ver++; s.addBuilding('power', 0, c - 12, c - 6, true); s.addBuilding('power', 0, c - 12, c, true); s.addBuilding('power', 0, c - 12, c + 6, true); const L = [], M = [], gap = B[d].w + 1; // enough power for all of them
  for (let i = 0; i < n; i++) L.push(s.addBuilding(d, 0, c, Math.round(c + (i - (n - 1) / 2) * gap), true)); for (let i = 0; i < m; i++) M.push(s.addUnit(a, 1, c + 14 + (i / 8 | 0) * 1.2, c + (i % 8 - Math.min(m - 1, 7) / 2) * 1.2, Math.PI)); s.sight(); for (const b of L) b.seen = 3;
  s.issue(1, { t: 'amove', ids: M.map(u => u.id), x: c, y: c }); let t = 0; for (; t < 3600 && L.some(b => !b.dead) && M.some(u => !u.dead); t++) { s.step(); s.ev.length = 0; }
  const left = l => l.reduce((v, e) => v + (e.dead ? 0 : e.hp / e.max), 0) / l.length; return { t: t / TPS, d: left(L), a: left(M), lost: M.filter(u => u.dead).length };
}
const mean = (n, f) => { let v = 0; for (let i = 0; i < n; i++) v += f(i + 1); return v / n; };
console.log(''.padEnd(9) + A.map(k => k.slice(0, 7).padStart(8)).join(''));
for (const d of D) { let sum = 0; const r = A.map(a => { const v = 100 * mean(times, i => { const q = siege(d, a, Math.max(1, Math.round(money / B[d].cost)), Math.max(1, Math.round(money / U[a].cost)), i); return q.d - q.a; }); sum += v; return String(Math.round(v)).padStart(8); }); console.log(d.padEnd(9) + r.join('') + `   average ${Math.round(sum / A.length)}`); }
for (const d of D) { const q = [1, 2, 3, 4].map(i => siege(d, 'tank', 1, 4, i)), m = k => q.reduce((v, e) => v + e[k], 0) / 4; console.log(d.padEnd(9), `against four battle tanks: ${q.some(e => e.d > 0) ? 'holds' : `gone in ${m('t').toFixed(0)} s`}, takes ${m('lost').toFixed(1)} of them`); }
