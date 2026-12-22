// Quick checks of the rules that make the sides differ. node test/rules.js
const G = require('./load.js'), { U, B, X, FAC, POWERS, TPS } = G.data, { N, T } = G.map; let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
const mk = (fac = 'league', foe = 'league', map = 'bridges') => new G.Sim({ map, seed: 5, credits: 50000, players: [{ name: 'A', color: 0, fac }, { name: 'B', color: 1, fac: foe }] });
const run = (s, n) => { const ev = []; for (let i = 0; i < n; i++) { s.step(); ev.push(...s.ev); s.ev.length = 0; } return ev; };
const near = (s, p, d = 6) => { const h = s.map.starts[p]; return s.nearest(h.x + (p ? -d : d), h.y + (p ? 0.5 : -0.5), 0); }, xy = c => [c % N + 0.5, (c / N | 0) + 0.5];
const site = (s, p, t) => { for (let r = 3; r < 14; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const h = s.map.starts[p]; if (s.canPlace(p, t, h.x + x, h.y + y)) return s.addBuilding(t, p, h.x + x, h.y + y, true); } };
{ // every unit, building and power belongs to someone and has what the page needs
  const all = Object.assign({}, U, B, X); ok('every requirement exists', Object.values(all).every(d => d.req.every(r => B[r]))); ok('every weapon exists', Object.values(U).every(u => !u.w || G.data.W[u.w]) && Object.values(B).every(b => !b.w1 || G.data.W[b.w1])); ok('sides have a support power', Object.values(FAC).every(f => POWERS[f.support]));
}
for (const f in FAC) { const s = mk(f), L = ['power', 'barracks', 'refinery', 'factory', 'radar', 'lab', 'airpad', 'armoury']; const got = L.map(t => site(s, 0, t)); run(s, 5); ok(`${f}: base fits`, got.every(Boolean)); const can = k => s.allowed(0, k); ok(`${f}: only its own units`, Object.keys(U).concat(Object.keys(B)).every(k => { const d = U[k] || B[k]; return !d.fac || can(k) === (d.fac === f); })); }
{ // hover
  const s = mk('coast'), a = s.map.starts[0], c = xy(near(s, 0)), k = s.addUnit('skim', 0, ...c, 0), t = s.addUnit('tank', 0, c[0], c[1] + 1.5, 0); let wet = 0, tankWet = 0; s.issue(0, { t: 'move', ids: [k.id], x: N - a.x + 6, y: N - a.y + 3 }); s.issue(0, { t: 'move', ids: [t.id], x: N - a.x + 6, y: N - a.y + 3 });
  k.hp = k.max = t.hp = t.max = 1e6; for (let i = 0; i < 1400; i++) { s.step(); if (s.map.type[(k.y | 0) * N + (k.x | 0)] === T.WATER) wet++; if (s.map.type[(t.y | 0) * N + (t.x | 0)] === T.WATER) tankWet++; } ok(`a Skimmer crosses the river (${wet} ticks on water) and gets there`, wet > 10 && Math.hypot(k.x - (N - a.x + 6), k.y - (N - a.y + 3)) < 4); ok('a tank never does', tankWet === 0);
}
{ // paratroops
  const s = mk('coast'), p = s.players[0]; site(s, 0, 'power'); site(s, 0, 'radar'); run(s, 3); const n = s.units.length, [x, y] = xy(near(s, 0, 8)); s.issue(0, { t: 'power', x, y }); run(s, 2); ok('no support power before it is charged', s.units.length === n); p.pw = POWERS.paras.time * TPS; s.issue(0, { t: 'power', x, y }); run(s, 90); ok('seven paratroops land', s.units.length === n + 7 && s.units.slice(n).every(u => s.passAt(u.x, u.y))); ok('the power has to charge again', p.pw < 200);
}
{ // barrage and pulse
  const s = mk('league', 'league'), p = s.players[0]; site(s, 0, 'power'); site(s, 0, 'radar'); run(s, 3); const [x, y] = xy(near(s, 0, 8)), foe = s.addUnit('heavy', 1, x, y, 0); s.units.filter(u => u.p === 0).forEach(u => { u.w = null; }); run(s, 6); p.pw = 1e6; const h = foe.hp; s.issue(0, { t: 'power', x, y }); run(s, 160); ok(`a barrage hurts (${Math.round(h - foe.hp)} damage to a Behemoth)`, h - foe.hp > 100);
  const v = mk('volta'), q = v.players[0]; site(v, 0, 'power'); site(v, 0, 'radar'); v.units.filter(u => u.p === 0).forEach(u => { u.w = null; }); run(v, 3); const e = v.addUnit('tank', 1, ...xy(near(v, 0, 8)), 0); run(v, 6); q.pw = 1e6; v.issue(0, { t: 'power', x: e.x, y: e.y }); run(v, 2); const x0 = e.x; v.issue(1, { t: 'move', ids: [e.id], x: 60, y: 60 }); run(v, 60); ok('a pulse freezes a tank', Math.abs(e.x - x0) < 0.3 && e.stun > v.tick); run(v, 160); ok('and it wears off', Math.abs(e.x - x0) > 1);
}
{ // bombers, medics, research
  const s = mk('coast'); site(s, 0, 'power'); const pad = site(s, 0, 'airpad'); const b = s.addUnit('bomber', 0, pad.x, pad.y, 0), foe = site(s, 1, 'refinery'); foe.seen = 3; s.issue(0, { t: 'attack', ids: [b.id], id: foe.id }); let out = 0, back = 0; for (let i = 0; i < 2400; i++) { s.step(); if (b.rearm) out = 1; if (out && b.ammo === U.bomber.ammo) back = 1; } ok(`a Kestrel bombs (${Math.round(foe.max - foe.hp)} damage), runs out and rearms`, foe.hp < foe.max && out && back);
  const m = mk(), [x, y] = xy(near(m, 0, 7)), r = m.addUnit('rifle', 0, x, y, 0), a = m.addUnit('medic', 0, x + 1, y, 0); r.hp = 20; run(m, 200); ok(`a medic heals (20 to ${Math.round(r.hp)})`, r.hp > 60 && a.hp === a.max);
  const t = mk(); site(t, 0, 'power'); site(t, 0, 'refinery'); site(t, 0, 'factory'); site(t, 0, 'radar'); site(t, 0, 'armoury'); run(t, 3); t.issue(0, { t: 'build', type: 'guns' }); const ev = run(t, 1300); ok('research finishes and counts', t.players[0].dmg === 1.15 && ev.some(e => e.t === 'tech') && !t.allowed(0, 'guns'));
}
process.exitCode = bad ? 1 : 0; { // a tank driven by a person
  const s = mk('coast'), a = s.map.starts[0], [x, y] = xy(near(s, 0)), u = s.addUnit('tank', 0, x, y, 0), e = s.addUnit('tank', 1, x + 5, y, 0); e.stun = 1e9; run(s, 1); void a;
  s.issue(1, { t: 'crew', id: u.id }); run(s, 1); ok('nobody else can get in', !u.crew); s.issue(0, { t: 'crew', id: u.id }); run(s, 1); ok('taking control', !!u.crew);
  s.issue(0, { t: 'move', ids: [u.id], x: 5, y: 5 }); const x0 = u.x; run(s, 10); ok('orders are ignored while someone drives', Math.abs(u.x - x0) < 0.1); s.issue(0, { t: 'helm', f: 0, s: 0, a: 0, r: 8, g: 1 }); const ev = run(s, 20), h = ev.find(q => q.t === 'strike'); ok('a shell aimed by hand hits, harder from behind', h && h.id === e.id && h.where === 'rear' && h.n > 100);
  s.issue(0, { t: 'helm', f: NaN, s: 1e9, a: Infinity, r: 'x', g: 99 }); run(s, 40); ok('nonsense on the controls does no harm', Number.isFinite(u.x + u.y + u.a + u.ta)); s.issue(0, { t: 'helm', f: 1, s: 0, a: 0, r: 5, g: 0 }); run(s, 1200); ok('and it stays on open ground', s.passAt(u.x, u.y)); s.issue(0, { t: 'crew', id: 0 }); run(s, 1); ok('getting out', !u.crew && !s.players[0].crew);
}
console.log(bad ? bad + ' problems' : 'all good');
