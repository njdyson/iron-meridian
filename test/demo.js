// The title screen's saved battles. node test/demo.js checks them; node test/demo.js make writes js/demo.js again (do that after any rule change).
const G = require('./load.js'), fs = require('fs'), path = require('path'), file = path.join(__dirname, '../js/demo.js');
const fight = s => { let best = { n: 0 }; for (const a of s.shots) { const x = (a.x + a.tx) / 2, y = (a.y + a.ty) / 2, n = s.units.filter(u => !u.fly && Math.hypot(u.x - x, u.y - y) < 8).length + s.shots.length * 0.5, sides = new Set(s.units.filter(u => Math.hypot(u.x - x, u.y - y) < 8).map(u => u.p)).size; if (sides > 1 && n > best.n) best = { n, x: +x.toFixed(1), y: +y.toFixed(1) }; } return best; };
if (process.argv[2] === 'make') {
  const out = {};
  for (const map of Object.keys(G.map.MAPS)) {
    const s = new G.Sim({ map, seed: 5, credits: 7500, players: [{ name: 'A', color: 0, ai: 'hard', fac: { bridges: 'coast', basin: 'league', frost: 'volta' }[map] }, { name: 'B', color: 1, ai: 'hard', fac: { bridges: 'volta', basin: 'coast', frost: 'league' }[map] }] }); let best = { n: 0 }, keep = null;
    for (let i = 0; i < 9000 && !s.over; i++) { s.step(); s.ev.length = 0; if (i > 3600 && i % 20 === 0) { const f = fight(s); if (f.n > best.n * 1.1) { best = f; best.tick = s.tick; keep = JSON.stringify(Object.assign(G.snap.freeze(s, 3), { at: { x: f.x, y: f.y } })); } } }
    out[map] = keep; console.log(map, best, (keep.length / 1024 | 0) + ' KB');
  }
  fs.writeFileSync(file, '// Made by test/demo.js: one battle in full swing for each map, for the title screen.\n(globalThis.G = globalThis.G || {}).demos = {\n' + Object.keys(out).map(k => `${k}: ${JSON.stringify(out[k])},`).join('\n') + '\n};\n');
} else {
  let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
  const a = new G.Sim({ map: 'bridges', seed: 9, credits: 7500, players: [{ name: 'A', color: 0, ai: 'hard' }, { name: 'B', color: 1, ai: 'normal' }] }); for (let i = 0; i < 4000; i++) { a.step(); a.ev.length = 0; }
  const b = G.snap.thaw(JSON.parse(JSON.stringify(G.snap.freeze(a)))); for (let i = 0; i < 2500; i++) { a.step(); b.step(); a.ev.length = b.ev.length = 0; } ok('a thawed battle plays on exactly like the original', a.sum() === b.sum());
  require('../js/demo.js');
  for (const k of Object.keys(G.map.MAPS)) { const f = JSON.parse(G.demos[k]), t = Date.now(), s = G.snap.thaw(f), ms = Date.now() - t, n = s.units.length; ok(`${k}: current rules (if not, run: node test/demo.js make)`, f.v === G.data.VERSION); let sh = 0; for (let i = 0; i < 400; i++) { s.step(); s.ev.length = 0; sh += s.shots.length; } ok(`${k}: ${n} units, opens in ${ms} ms, fighting ${sh > 50}`, n > 15 && sh > 50); }
  process.exitCode = bad ? 1 : 0;
}
