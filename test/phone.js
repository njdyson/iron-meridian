// Touch layout: tap to select and order, pinch-free smoke test, real-time loop.
const { chromium } = require(process.env.PW || 'playwright');
const TMP = require('path').join(require('os').tmpdir(), 'p-');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), p = await c.newPage(); p.on('pageerror', e => console.log('PAGEERR', e.stack.slice(0, 400)));
  await p.goto('file://' + __dirname + '/../index.html?still'); const fr = () => p.evaluate(() => { G.debug.sim.step(); window.T = (window.T || performance.now()) + 200; G.debug.frame(window.T); });
  await p.waitForFunction(() => [...document.querySelectorAll('#maps canvas')].every(c => c.width > 130), null, { timeout: 30000 }); await p.screenshot({ path: TMP + 'ph0.jpg', type: 'jpeg' });
  console.log('nothing wider than the screen', await p.evaluate(() => document.getElementById('title').scrollWidth <= innerWidth), 'start button in view', await p.evaluate(() => document.getElementById('btn-go').getBoundingClientRect().bottom <= innerHeight));
  await p.tap('#btn-go'); await fr(); const q = await p.evaluate(() => { const s = G.debug.sim, u = s.units.find(u => u.p === 0 && u.type === 'buggy'), v = G.debug.view; v.look(u.x, u.y); v.place(); const r = v.project(u.x, 0.3, u.y); return [r.x, r.y]; }); await fr(); await p.touchscreen.tap(...q); await fr(); console.log('tap selects', await p.evaluate('G.debug.sel.size')); await p.touchscreen.tap(q[0] - 60, q[1] + 90); await fr(); console.log('tap orders', await p.evaluate(`G.debug.sim.units.find(u=>u.p===0&&u.type==='buggy').ord.t`)); await p.screenshot({ path: TMP + 'ph1.jpg', type: 'jpeg' });
  const d = await b.newPage({ viewport: { width: 700, height: 420 } }); d.on('pageerror', e => console.log('PAGEERR', e.stack.slice(0, 400))); await d.goto('file://' + __dirname + '/../index.html'); await d.evaluate(() => document.getElementById('btn-go').click()); await d.waitForTimeout(6000); console.log('live loop ticks', await d.evaluate('G.debug.sim.tick'), 'ratio', await d.evaluate('G.debug.view.ratio')); await b.close();
})();
