// How vehicles lie on the ground, at every place they can stand: never too steep, flat on bridges, and hardly any rock where they stand. node test/lie.js [map,map]
const { chromium } = require(process.env.PW || 'playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
  p.on('pageerror', e => { bad++; console.log('PAGEERR', e.stack.slice(0, 500)); }); await p.goto('file://' + __dirname + '/view.html');
  for (const map of (process.argv[2] || 'bridges,basin,frost,canyon').split(',')) {
    const r = await p.evaluate(map => {
      boot(map, 0, -1, 640, 360); const s = window.sim, w = v.world, N = G.map.N, o = { n: 0, steep: 0, deck: 0, tipped: 0, rock: 0, wet: 0 };
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (s.map.type[y * N + x] === G.map.T.GROUND) for (const a of [0.1, 0.5, 0.9]) for (const c of [0.1, 0.5, 0.9]) if (w.raw(x + a, y + c) < -0.34) o.wet++; // dry ground drawn under the water
      for (let y = 3; y < N - 3; y += 0.25) for (let x = 3; x < N - 3; x += 0.25) {
        if (![[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([a, c]) => s.passAt(x + a, y + c))) continue; const g = v.rest(x, y, x * 7 + y * 3, 0.5), t = Math.hypot(g[1], g[2]); o.n++; o.steep = Math.max(o.steep, Math.atan(t) * 57.3);
        if (s.decks.some(d => { const [a, c] = w.onBridge(d, x, y); return Math.abs(a) < d.len / 2 && Math.abs(c) < d.w / 2; })) { o.deck++; if (t || g[0]) o.tipped++; } else if (w.raw(x, y) > 0.6) o.rock++;
      }
      return o;
    }, map);
    ok(`${map}: at most ${r.steep.toFixed(0)} degrees over ${r.n} places`, r.n > 1e5 && r.steep < 25); ok(`${map}: flat on bridges (${r.deck} places)`, !r.tipped); ok(`${map}: ${r.rock} places up on rock`, r.rock < r.n * 0.0005); ok(`${map}: no dry ground under the water (${r.wet} places)`, !r.wet);
  }
  // driving off a slope must ease the body over, not snap it
  const jump = await p.evaluate(() => { boot('basin', 0, -1, 640, 360); const s = window.sim, N = G.map.N; let q = null; for (let y = 6; y < N - 6 && !q; y += 0.5) for (let x = 6; x < N - 6; x += 0.5) { if (![[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([a, c]) => s.passAt(x + a, y + c))) continue; const g = v.rest(x, y, 0, 0.5); if (Math.hypot(g[1], g[2]) > 0.35) { q = [x, y]; break; } } const u = s.addUnit('tank', 0, q[0], q[1], 0); v.look(...q); for (let i = 0; i < 3; i++) v.draw(1, 0.016); const a = v.anim.get(u.id).lie.slice(); u.x = u.px = q[0] - 0.6; v.draw(1, 0.016); const c = v.anim.get(u.id).lie; return [Math.hypot(a[1], a[2]), Math.hypot(a[1] - c[1], a[2] - c[2])]; });
  ok(`eased from one slope to the next (${jump.map(q => q.toFixed(2))})`, jump[0] > 0.3 && jump[1] < 0.15);
  console.log(bad ? bad + ' problems' : 'all good'); await b.close(); process.exit(bad ? 1 : 0);
})();
