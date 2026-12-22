// Drives the real page through real mouse and keyboard events, stepping the clock by hand (?still).
const { chromium } = require(process.env.PW || 'playwright');
const TMP = require('path').join(require('os').tmpdir(), 'p-');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0;
  p.on('console', m => { if (/error/.test(m.type()) && !/ERR_|Failed to load/.test(m.text())) { bad++; console.log('[err]', m.text().slice(0, 500)); } }); p.on('pageerror', e => { bad++; console.log('PAGEERR', e.stack.slice(0, 500)); });
  const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
  const D = f => p.evaluate(f); const shot = n => p.screenshot({ path: `${TMP}${n}.jpg`, type: 'jpeg', quality: 88 });
  // advance n ticks without drawing, then draw one frame
  const go = (n = 1) => p.evaluate(n => { const s = G.debug.sim; for (let i = 0; i < n; i++) { s.step(); if (n > 60 && i < n - 40) s.ev.length = 0; } window.T = (window.T || performance.now()) + 200; G.debug.frame(window.T); }, n);
  const at = (x, y) => p.evaluate(([x, y]) => { const v = G.debug.view, q = v.project(x, v.world.at(x, y) + 0.2, y); return [q.x, q.y]; }, [x, y]);
  await p.goto('file://' + __dirname + '/../index.html?still'); await p.waitForTimeout(300);
  await go(5200); await go(30); await shot('title');
  await p.click('#diff-normal'); await p.click('#btn-go'); await go(3); await shot('start');
  // build order through the sidebar
  const place = async t => { await p.click('#tab-' + (await D(`G.data.B['${t}'].q`))); await p.click('#it-' + t); await go(420); const st = await D(`JSON.stringify(G.debug.sim.players[0].q)`); await p.click('#it-' + t); const c = await p.evaluate(t => { const s = G.debug.sim, d = G.data.B[t], h = s.map.starts[0]; let best, bd = 99; for (let y = 60; y < 92; y++) for (let x = 3; x < 40; x++) { const q = Math.hypot(x + d.w / 2 - h.x - 3, y + d.h / 2 - h.y + 1); if (q < bd && s.canPlace(0, t, x, y)) { const o = s.blds.some(b => b.p === 0 && Math.max(b.cx - x - d.w, x - b.cx - b.w) < 1 && Math.max(b.cy - y - d.h, y - b.cy - b.h) < 2); if (!o) { bd = q; best = [x + d.w / 2, y + d.h / 2]; } } } return best; }, t); const m = await at(...c); await p.mouse.move(...m); await go(1); if (t === 'refinery') await shot('ghost'); await p.mouse.click(...m); await go(45); ok('built ' + t, await D(`G.debug.sim.has(0,'${t}')`)); return st; };
  for (const t of ['power', 'refinery', 'barracks', 'power', 'factory', 'radar']) await place(t);
  await p.click('#tab-veh'); await p.click('#it-tank', { modifiers: ['Shift'] }); await p.click('#it-harvester'); await p.click('#tab-inf'); await p.click('#it-rifle', { modifiers: ['Shift'] }); await go(1); await shot('base');
  await go(900); const n = await D(`G.debug.sim.units.filter(u=>u.p===0).length`); console.log('my units', n);
  await p.keyboard.press('h'); await go(1); await p.mouse.move(200, 90); await p.mouse.down(); await p.mouse.move(960, 690, { steps: 4 }); await go(1); await p.mouse.up(); await go(1); const k = await D('G.debug.sel.size'); ok('box select ' + k, k > 4); await shot('select');
  const before = await D(`[...G.debug.sel].map(i=>G.debug.sim.get(i)).reduce((a,u)=>a+u.x,0)/G.debug.sel.size`); await p.keyboard.press('Shift+Digit1'); await p.mouse.click(900, 200, { button: 'right' }); await go(160); const after = await D(`[...G.debug.sel].map(i=>G.debug.sim.get(i)).filter(Boolean).reduce((a,u)=>a+u.x,0)/G.debug.sel.size`); ok(`right-click moves (${before.toFixed(1)} to ${after.toFixed(1)})`, Math.abs(after - before) > 1);
  await p.keyboard.press('Escape'); await go(1); ok('esc deselects', await D('G.debug.sel.size===0')); await p.keyboard.press('Digit1'); await go(1); ok('group recall', await D('G.debug.sel.size>4')); await p.keyboard.press('a'); await go(1); await p.mouse.click(700, 300); await go(2); ok('attack-move', await D(`[...G.debug.sel].some(i=>G.debug.sim.get(i).ord.t==='amove')`));
  const mb = await p.locator('#mini').boundingBox(); await p.mouse.click(mb.x + mb.width * 0.5, mb.y + mb.height * 0.5); await go(1); ok('minimap click', await D('Math.abs(G.debug.view.x-48)<2&&Math.abs(G.debug.view.z-48)<2')); await shot('mini');
  await go(3500); await p.keyboard.press('h'); await go(1); await shot('late'); await p.keyboard.press('Escape'); await p.waitForTimeout(100); if (!await p.locator('#pause').evaluate(d => d.open)) await p.keyboard.press('Escape'); /* the first press only deselects, if anything is still selected */ await p.waitForTimeout(100); await shot('pause'); ok('paused', await p.locator('#pause').evaluate(d => d.open));
  const sum = await D('G.debug.sim.sum()'); await p.click('#p-quit'); await go(1); ok('resume offered', await p.locator('#btn-resume').isVisible()); await p.click('#btn-resume'); await p.waitForFunction(() => G.debug.mode === 'play', null, { timeout: 60000 }); ok('resume restores the same battle', sum === await D('G.debug.sim.sum()')); await go(1); await shot('resumed');
  await D(`G.debug.sim.exec(1,{t:'resign'})`); await go(25); await p.waitForTimeout(2800); ok('victory screen', await p.locator('#end').evaluate(d => d.open)); await shot('end');
  console.log(bad ? bad + ' problems' : 'all good'); await b.close();
})();
