// The map editor, driven with a real mouse and keyboard: make a map, paint, build, undo, share, play it. node test/editor.js
const { chromium } = require(process.env.PW || 'playwright');
const TMP = require('path').join(require('os').tmpdir(), 'p-');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage(); let bad = 0;
  p.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) { bad++; console.log('[err]', m.text().slice(0, 500)); } }); p.on('pageerror', e => { bad++; console.log('PAGEERR', e.stack.slice(0, 700)); });
  const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); }, D = f => p.evaluate(f), shot = n => p.waitForTimeout(330).then(() => p.screenshot({ path: `${TMP}${n}.jpg`, type: 'jpeg', quality: 88 }));
  const go = (n = 1) => p.evaluate(n => { const s = G.debug.sim; for (let i = 0; i < n; i++) s.step(); window.T = (window.T || performance.now()) + 200; G.debug.frame(window.T); }, n);
  const at = (x, y) => p.evaluate(([x, y]) => G.editor.screen(x, y), [x, y]), cell = (x, y) => p.evaluate(([x, y]) => G.editor.d.k[y * 128 + x], [x, y]);
  const drag = async (...pts) => { await p.mouse.move(...await at(...pts[0])); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(...await at(...q), { steps: 6 }); await p.mouse.up(); }, click = async (x, y) => { await p.mouse.move(...await at(x, y)); await p.mouse.click(...await at(x, y)); };
  const page = 'file://' + __dirname + '/../index.html?still&draw=' + (process.env.DRAW || 0); await p.goto(page); await p.waitForTimeout(300);

  await p.click('#btn-maps'); await shot('maps-empty'); await p.click('#mm-blank'); await shot('ed-blank'); ok('an empty map can already be played', await p.locator('#ed-test').isEnabled());
  // a river from corner to corner across the way between the bases
  await p.click('#t-water'); await p.click('#s-3'); await drag([-1, -1], [30, 24], [64, 64]); ok('painted on both sides', await cell(30, 24) === 1 && await cell(97, 103) === 1);
  ok('told that the bases are cut off', /no way across/.test(await p.textContent('#ed-state')) && !await p.locator('#ed-test').isEnabled());
  await p.click('#t-bridge'); await click(64, 64); await shot('ed-bridge'); ok('bridge fixes it', await p.locator('#ed-test').isEnabled() && await D('G.custom.spans(G.editor.d).length') === 1);
  await click(30, 24); ok('second bridge, and its twin', await D('G.custom.spans(G.editor.d).length') === 3);
  await p.click('#t-oil'); await click(45, 85); ok('derrick on both sides', await D('G.editor.d.derricks.length') === 2); await click(45, 85); ok('click again removes it', await D('G.editor.d.derricks.length') === 0); await click(45, 85); await click(25, 102); ok('not on a base', await D('G.editor.d.derricks.length') === 2);
  await p.click('#t-house'); await click(50, 90); await click(53, 91);
  await p.click('#t-tree'); await p.click('#s-4'); await drag([10, 70], [30, 66]); await p.click('#t-cliff'); await p.click('#s-3'); await drag([55, 100], [62, 112]); await p.click('#t-gem'); await click(60, 88); await p.click('#t-road'); await p.click('#s-1'); await drag([30, 98], [50, 80], [59, 69]);
  await p.click('#t-water'); await drag([25, 102], [26, 103]); ok('a base stays dry', await cell(25, 102) === 0);
  await shot('ed-full'); const n = await D(`JSON.stringify(G.custom.pack(G.editor.d))`);
  await p.keyboard.press('Control+z'); ok('undo', await D(`JSON.stringify(G.custom.pack(G.editor.d))`) !== n); await p.keyboard.press('Control+y'); ok('redo', await D(`JSON.stringify(G.custom.pack(G.editor.d))`) === n);
  await p.click('#t-base'); await click(24, 88); ok('base moved, and its twin', await D(`JSON.stringify(G.editor.d.starts)`) === '[{"x":24,"y":88},{"x":104,"y":40}]'); await p.click('#ed-undo');
  await p.click('#ed-mirror'); await p.click('#t-cliff'); await click(80, 20); ok('one side only', await cell(80, 20) === 2 && await cell(47, 107) !== 2); await p.click('#ed-mirror'); ok('evened out again', await cell(80, 20) !== 2);
  await p.click('#l-snow'); await shot('ed-snow'); await p.click('#l-temperate');
  const w = await at(40, 40); await p.mouse.move(...w); await p.mouse.wheel(0, -600); await p.mouse.wheel(0, -600); await p.waitForTimeout(50); const w2 = await at(40, 40); ok('zoom keeps the point under the mouse', Math.hypot(w[0] - w2[0], w[1] - w2[1]) < 3); await shot('ed-zoom'); await p.mouse.down({ button: 'right' }); await p.mouse.move(w[0] + 80, w[1] + 40); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(50); const w3 = await at(40, 40); ok('right-drag moves the map', Math.abs(w3[0] - w2[0] - 80) < 3); await p.click('#ed-fit');
  await p.fill('#ed-name', 'Nick\'s <b>ford</b>'); await p.waitForTimeout(400);
  // share it, and open the code on another computer
  await p.click('#ed-share'); await p.waitForTimeout(200); const code = await p.inputValue('#sh-text'); ok(`share code, ${code.length} letters`, /^IM1[\w-]+$/.test(code)); await shot('ed-share'); await p.click('#sh-close');
  const c2 = await b.newContext({ viewport: { width: 1280, height: 720 } }), q = await c2.newPage(); q.on('pageerror', e => { bad++; console.log('PAGEERR', e.stack.slice(0, 700)); }); await q.goto(page + '#map=' + code); await q.waitForTimeout(1200); ok('a friend opens the link', await q.evaluate(`G.library.all().length===1&&document.getElementById('mapview').open&&location.hash===''`)); await q.screenshot({ path: TMP + 'friend.jpg', type: 'jpeg' });
  ok('same map', await q.evaluate('JSON.stringify(G.library.all()[0].doc)') === await D(`JSON.stringify(G.library.get(G.editor.id))`)); await q.click('#mv-close'); await q.click('#btn-maps'); await q.fill('#mm-code', code.slice(0, -40)); await q.click('#mm-open button'); await q.waitForTimeout(200); ok('a damaged code is refused: ' + await q.textContent('#mm-err'), await q.evaluate('G.library.all().length') === 1); await c2.close();
  // look, test, return
  await p.click('#ed-look'); await go(0); await go(0); await shot('ed-look'); ok('3D view', await D(`G.debug.mode==='look'`)); const x0 = await D('G.debug.view.x'); await p.mouse.move(600, 400); await p.mouse.down(); await p.mouse.move(500, 380, { steps: 3 }); await p.mouse.up(); ok('drag moves the 3D view', await D('G.debug.view.x') !== x0); await p.click('#ed-return'); ok('back in the editor', await p.locator('#editor').isVisible());
  await D(`localStorage.setItem('im.save','{"keep":1}')`); await p.click('#ed-test'); await go(60); await shot('ed-play'); ok('test battle runs on this map', await D(`G.debug.mode==='play'&&G.debug.sim.map.id==='custom'&&G.debug.sim.map.name==="Nick's <b>ford</b>"`));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100); await p.click('#p-quit'); ok('quit returns to the editor', await p.locator('#editor').isVisible()); ok('saved battle untouched', await D(`localStorage.getItem('im.save')`) === '{"keep":1}'); await D(`localStorage.removeItem('im.save')`);
  await p.click('#ed-done'); await shot('title-custom'); ok('listed on the title screen, name shown as typed', await p.locator('#maps .on').textContent() === 'Nick\'s <b>ford</b>');
  await p.click('#btn-map'); await p.waitForTimeout(200); await shot('mapview-custom'); await p.click('#mv-close'); await p.click('#btn-go'); await go(300); const sum = await D('G.debug.sim.sum()'); await p.keyboard.press('Escape'); await p.waitForTimeout(100); await p.click('#p-quit');
  await p.click('#btn-maps'); await shot('maps-list'); await p.click('#mm-list button:has-text("Delete")'); await p.click('#mm-list button:has-text("Delete?")'); ok('deleted', await D('G.library.all().length') === 0); await p.click('#mm-close'); ok('title falls back to a built-in map', await p.locator('#maps .on').count() === 1);
  await p.reload(); await p.waitForTimeout(300); await p.click('#btn-resume'); await p.waitForFunction(() => G.debug.mode === 'play', null, { timeout: 60000 }); ok('a saved battle survives deleting its map', sum === await D('G.debug.sim.sum()'));
  console.log(bad ? bad + ' problems' : 'all good'); await b.close(); process.exitCode = bad ? 1 : 0;
})();
