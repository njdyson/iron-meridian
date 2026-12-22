// Hand-made maps without the page: storing and reading them, refusing damaged ones, and battles across bridges in all four directions. node test/custom.js
const G = require('./load.js'), C = G.custom, { K } = C, N = G.map.N; let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
for (const id of Object.keys(G.map.MAPS)) {
  const d = C.fromGen(id, 5), p = C.pack(d), c = C.check(d); ok(`${id}: opened for editing, stored and read back, ${JSON.stringify(p).length} bytes`, JSON.stringify(C.pack(C.unpack(JSON.parse(JSON.stringify(p))))) === JSON.stringify(p) && !c.stop.length && !c.warn.length);
  let even = true; for (let i = 0; i < N * N; i++) if (c.m.type[i] !== c.m.type[N * N - 1 - i] || c.m.ore[i] !== c.m.ore[N * N - 1 - i]) even = false; ok(`${id}: both sides get the same ground`, even);
  d.mirror = false; ok(`${id}: also as a map with two different sides`, C.pack(C.unpack(C.pack(d))).cells === C.pack(d).cells && !C.check(d).stop.length);
}
for (const id of Object.keys(G.map.MAPS)) { // the same with four bases
  const d = C.fromGen(id, 5, 4), p = C.pack(d), c = C.check(d), q = G.map.quarter.cell; ok(`${id}, four bases: stored and read back, ${JSON.stringify(p).length} bytes`, JSON.stringify(C.pack(C.unpack(JSON.parse(JSON.stringify(p))))) === JSON.stringify(p) && !c.stop.length && !c.warn.length && c.m.starts.length === 4);
  let even = true; for (let i = 0; i < N * N; i++) if (c.m.type[i] !== c.m.type[q(i)] || c.m.ore[i] !== c.m.ore[q(i)]) even = false; ok(`${id}, four bases: every base gets the same ground`, even);
  d.mirror = false; d.starts.push(d.starts.shift()); d.k[3000] = K.CLIFF; const f = C.pack(C.unpack(C.pack(d))); ok(`${id}, four bases: also with different ground at each`, f.starts.length === 4 && f.cells === C.pack(d).cells); C.symmetric(d); const s = C.check(d); ok(`${id}, four bases: and evened out from another base`, !s.stop.length && !s.warn.length && JSON.stringify(C.pack(C.unpack(C.pack(d)))) === JSON.stringify(C.pack(d)));
}
ok('two players on a map with four bases', new G.Sim({ map: C.pack(C.fromGen('basin', 5, 4)), seed: 1, credits: 0, players: [{ name: 'A', color: 0, start: 0 }, { name: 'B', color: 1, start: 2 }] }).players[1].start === 2);
{ let e = ''; try { new G.Sim({ map: C.pack(C.fromGen('basin', 5)), seed: 1, credits: 0, players: [0, 1, 2].map(i => ({ name: '', color: i })) }); } catch (x) { e = x.message; } ok('three players on a map with two bases are refused: ' + e, /two bases|2 bases/.test(e)); }
// Damage of every kind must end in an error or a map the game can run, never anything else.
{
  const r = G.map.rng(7), junk = [null, -1, 1e9, NaN, 0.5, '', 'x', [], {}, true, [[1]], [[1e9, 1e9]], [['a', 'b', 'c', 'd']], [[60, 60]], [[0, 0, 0, 0]], '99999.', '__proto__']; let ran = 0, refused = 0, wrong = 0;
  for (let q = 0; q < 400; q++) {
    const p = JSON.parse(JSON.stringify(C.pack(C.fromGen('bridges', 5, q % 2 ? 4 : 2)))), ks = Object.keys(p), k = ks[r() * ks.length | 0]; if (q % 3 === 2 && Array.isArray(p[k]) && p[k].length) p[k][r() * p[k].length | 0] = junk[r() * junk.length | 0]; else if (q % 3 === 1) { const a = r() * p.cells.length | 0; p.cells = p.cells.slice(0, a) + 'w3c9g'[r() * 5 | 0] + p.cells.slice(a + 1); } else p[k] = junk[r() * junk.length | 0];
    let s; try { s = new G.Sim({ map: p, seed: 1, credits: 7500, players: [{ name: 'A', color: 0, ai: 'hard' }, { name: 'B', color: 1, ai: 'hard' }] }); } catch (e) { refused++; if (!/^[A-Z]/.test(e.message) || /undefined|not a function|Cannot|Invalid|iterable/.test(e.message)) { wrong++; console.log('   ', k, JSON.stringify(p[k]).slice(0, 60), e.message); } continue; }
    ran++; if (q % 8 === 0) for (let i = 0; i < 60; i++) s.step(); if (typeof s.map.name !== 'string' || s.map.name.length > 40) wrong++;
  } ok(`400 damaged maps: ${refused} refused with a reason, ${ran} harmless`, !wrong);
  for (const v of [undefined, null, 5, {}, []]) { let e = 0; try { C.unpack(v); } catch (x) { e = 1; } if (!e) { ok('nonsense refused', false); } }
}
// a straight river, one bridge in the middle and one each side of it
function river(dir) {
  const d = C.blank('temperate', 3), [u, w] = [(x, y) => G.map.along({ dir }, x - N / 2, y - N / 2), (x, y) => G.map.across({ dir }, x - N / 2, y - N / 2)];
  for (let i = 0; i < N * N; i++) { const x = i % N + 0.5, y = (i / N | 0) + 0.5; if (Math.abs(u(x, y)) < 4) d.k[i] = K.WATER; }
  const v = [[Math.SQRT1_2, -Math.SQRT1_2], [Math.SQRT1_2, Math.SQRT1_2], [1, 0], [0, 1]][dir], at = q => ({ x: Math.round(N / 2 + v[0] * q), y: Math.round(N / 2 + v[1] * q) }); d.starts = [at(-40), at(40)];
  const side = q => ({ x: Math.floor(N / 2 - v[1] * q) + 0.5, y: Math.floor(N / 2 + v[0] * q) + 0.5, dir }); d.bridges = [{ x: N / 2, y: N / 2, dir }, side(26), C.copies(d, 'bridge', side(26))[1]];
  for (const [a, b] of [[-46, 14], [-40, -15], [-22, 12]]) for (const s of [1, -1]) C.disc({ x: Math.floor(N / 2 + s * (v[0] * a - v[1] * b)), y: Math.floor(N / 2 + s * (v[1] * a + v[0] * b)) }, 4, i => { d.k[i] = K.ORE; }); C.symmetric(d); void w; return d;
}
const only = process.argv[2]; for (let dir = 0; dir < 4; dir++) {
  if (only !== undefined && +only !== dir) continue; const d = river(dir), c = C.check(d); ok(`river ${dir}: ${c.m.bridges.length} bridges, ready to play ${c.stop.concat(c.warn).join('. ')}`, c.m.bridges.length === 3 && !c.stop.length);
  const mk = () => new G.Sim({ map: C.pack(d), seed: 4, credits: 7500, players: [{ name: 'A', color: 0, ai: 'hard' }, { name: 'B', color: 1, ai: 'hard' }] }), s = mk(), first = new Map(), crossed = new Set(); let off = 0, on = 0;
  for (let i = 0; i < 12000 && !s.over; i++) { s.step(); s.ev.length = 0; for (const u of s.units) if (!u.fly && !u.dead) for (const b of s.map.bridges) { const al = G.map.along(b, u.x - b.x, u.y - b.y), ac = Math.abs(G.map.across(b, u.x - b.x, u.y - b.y)); if (Math.abs(al) > b.len / 2 - 1.3 || ac > b.w / 2 + 1.2) continue; on++; if (ac + u.r - (b.w / 2 - 0.17) > 0.02) off++; const k = u.id + ':' + b.x + ':' + b.y; if (!first.has(k)) first.set(k, Math.sign(al)); else if (Math.sign(al) !== first.get(k)) crossed.add(k); } }
  ok(`river ${dir}: ${crossed.size} crossings, ${off} of ${on} unit-ticks past the railing`, crossed.size > 5 && !off); if (dir === 1) { const t = mk(); while (t.tick < s.tick) { t.step(); t.ev.length = 0; } ok('the same battle again ends the same', t.sum() === s.sum()); }
}
process.exitCode = bad ? 1 : 0;
