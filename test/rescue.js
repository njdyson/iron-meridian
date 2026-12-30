// The browser takes the graphics chip away in the middle of a battle: the picture must come back by itself, or after one press of a button.
// node test/rescue.js [dir] [back|fresh|refused|menu|walk|horde]
const { chromium } = require(process.env.PW || 'playwright'), path = require('path');
const dir = process.argv[2] || require('os').tmpdir(), only = process.argv[3], URL_ = 'file://' + path.join(__dirname, '../index.html') + '?still&draw=0';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
  const open = async () => {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => { bad++; console.log('PAGEERR', e.stack.slice(0, 500)); }); p.on('console', m => { if (/INVALID/.test(m.text()) && !/INVALID_OPERATION: delete/.test(m.text())) /* throwing away what went with the old chip is refused, and does no harm */ { bad++; console.log('[gl]', m.text().slice(0, 300)); } });
    await p.goto(URL_); await p.waitForTimeout(500); return p;
  };
  const D = (p, f, a) => p.evaluate(f, a), frame = (p, n = 3) => D(p, n => { for (let i = 0; i < n; i++) { window.T = Math.max(window.T || 0, performance.now()) + 60; G.debug.frame(window.T); } }, n);
  const battle = async p => { await p.click('#btn-go'); await D(p, () => { const s = G.debug.sim; for (let i = 0; i < 900; i++) { s.step(); s.ev.length = 0; } }); await frame(p, 8); };
  const lose = p => D(p, () => { window.ext = G.debug.view.r.getContext().getExtension('WEBGL_lose_context'); ext.loseContext(); });
  // how varied the battlefield is, seen the way a person sees it: a blank sheet has one colour
  const colours = async p => { await frame(p); const u = 'data:image/png;base64,' + (await p.screenshot({ clip: { x: 200, y: 150, width: 600, height: 400 } })).toString('base64'); return D(p, async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, 600, 400).data, s = new Set(); for (let k = 0; k < d.length; k += 4) s.add(d[k] >> 3 << 10 | d[k + 1] >> 3 << 5 | d[k + 2] >> 3); return s.size; }, u); };
  const icons = p => D(p, async () => { let n = 0; const L = [...document.querySelectorAll('#grid img')]; for (const i of L) { await i.decode(); const c = document.createElement('canvas'); c.width = 144; c.height = 104; const x = c.getContext('2d'); x.drawImage(i, 0, 0); if (x.getImageData(0, 0, 144, 104).data.some(v => v)) n++; } return n > 0 && n === L.length; });
  const back = (p, ms = 20000) => p.waitForFunction(() => !G.rescue.on, null, { timeout: ms }).then(() => true, () => false);
  const part = async (n, f) => { if (only && only !== n) return; const p = await open(); await f(p); await p.close(); };

  await part('back', async p => { // the browser gives it back by itself
    await battle(p); const was = await colours(p); await p.screenshot({ path: path.join(dir, 'rescue-before.jpg'), type: 'jpeg' }); const t = await D(p, 'G.debug.sim.tick'); await lose(p); await p.waitForTimeout(100); await frame(p, 5);
    ok('the battle waits', await D(p, 'G.rescue.on') && await D(p, 'G.debug.sim.tick') === t && await p.locator('#lost').isVisible()); await p.screenshot({ path: path.join(dir, 'rescue-lost.jpg'), type: 'jpeg' });
    await D(p, 'ext.restoreContext()'); ok('it comes back', await back(p)); const now = await colours(p); ok(`the picture is whole (${was} colours, then ${now})`, now > was * 0.7); ok('the battle goes on', await D(p, 'G.debug.sim.tick') > t); ok('pictures in the sidebar', await icons(p)); await p.screenshot({ path: path.join(dir, 'rescue-back.jpg'), type: 'jpeg' });
  });
  await part('fresh', async p => { // it doesn't, but a new canvas works
    await battle(p); const was = await colours(p); await lose(p); ok('a new canvas takes over', await back(p)); const now = await colours(p); ok(`the picture is whole (${was} colours, then ${now})`, now > was * 0.7); ok('pictures in the sidebar', await icons(p)); await p.screenshot({ path: path.join(dir, 'rescue-fresh.jpg'), type: 'jpeg' });
    const at = await D(p, () => { const v = G.debug.view, u = G.debug.sim.units.find(u => u.p === 0 && u.type !== 'harvester'); v.look(u.x, u.y); G.debug.frame(window.T += 60); const q = v.project(u.x, v.world.at(u.x, u.y) + 0.2, u.y); return [q.x, q.y]; }); await p.mouse.click(...at); await frame(p); ok('the mouse still works', await D(p, 'G.debug.sel.size') > 0);
    await p.setViewportSize({ width: 1000, height: 600 }); await p.waitForTimeout(100); await frame(p); ok('and it follows the window', await D(p, () => { const r = G.debug.view.r.domElement.getBoundingClientRect(); return r.width === 1000 && r.height === 600 && document.querySelectorAll('.pane').length === 1; }));
    await lose(p); ok('a second time too', await back(p) && await D(p, `document.querySelectorAll('.pane').length`) === 1); ok('picture', await colours(p) > was * 0.5);
  });
  await part('refused', async p => { // the browser refuses until the page is reloaded, as Chrome does
    await battle(p); await D(p, () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; }); const t = await D(p, 'G.debug.sim.tick'); await lose(p); await p.locator('#lost button').waitFor({ timeout: 30000 }); ok('a button to reload', true); await p.screenshot({ path: path.join(dir, 'rescue-button.jpg'), type: 'jpeg' });
    await p.click('#lost button'); await p.waitForFunction(() => G.debug && G.debug.mode === 'play', null, { timeout: 30000 }); ok('and the same battle carries on', await D(p, 'G.debug.sim.tick') === t); ok('with a picture', await colours(p) > 100 && await icons(p));
    await p.reload(); await p.waitForTimeout(500); ok('an ordinary reload stops at the menu', await D(p, 'G.debug.mode') === 'menu');
  });
  await part('menu', async p => { // lost while no battle is on: the next one must not start blank
    await lose(p); ok('it comes back', await back(p)); await battle(p); ok('and a battle has its picture', await colours(p) > 100 && await icons(p));
  });
  await part('walk', async p => { // while walking about yourself: the sky is a picture that lives only on the chip
    await battle(p); await D(p, () => { const u = G.debug.sim.units.find(u => u.p === 0 && u.type === 'rifle'); G.debug.sel.clear(); G.debug.sel.add(u.id); }); await p.keyboard.press('c'); await frame(p, 12);
    const sky = async () => { await D(p, 'G.debug.view.ride.pitch = 0.5'); const n = await colours(p); await D(p, 'G.debug.view.ride.pitch = -0.1'); return n; }, was = await sky(), all = await colours(p); await p.screenshot({ path: path.join(dir, 'rescue-walk0.jpg'), type: 'jpeg' });
    for (const how of ['back', 'fresh']) { await lose(p); if (how === 'back') { await p.waitForTimeout(100); await D(p, 'ext.restoreContext()'); } ok(`on foot: it comes back (${how})`, await back(p)); ok('still on foot', await D(p, '!!G.debug.view.ride')); await frame(p, 6); const a = await sky(), b = await colours(p); await p.screenshot({ path: path.join(dir, `rescue-walk-${how}.jpg`), type: 'jpeg' }); ok(`with its sky (${was}, then ${a}) and ground (${all}, then ${b})`, a > was * 0.6 && b > all * 0.6); }
  });
  await part('horde', async p => { // a very large army, close up
    await battle(p); const r = await D(p, () => { const s = G.debug.sim, h = s.map.starts[s.players[0].start], v = G.debug.view, K = ['rifle', 'rocket', 'tank', 'miner', 'medic', 'heavy'].filter(k => G.data.U[k]); for (let i = 0; i < 1000; i++) s.addUnit(K[i % K.length], 0, Math.min(126, Math.max(2, h.x - 12 + i % 25)) + 0.5, Math.min(126, Math.max(2, h.y - 20 + (i / 25 | 0))) + 0.5, 0); v.dist = v.tdist = 6; v.look(h.x, h.y); v.draw(1, 0.05); v.draw(1, 0.05); v.draw(1, 0.05); return [s.units.length, v.r.info.render.triangles, v.horde]; });
    ok(`${r[0]} units close up take ${(r[1] / 1e6).toFixed(1)} million triangles`, r[2] && r[1] < 4e6); await lose(p); ok('and the picture comes back with all of them', await back(p) && await colours(p) > 100); await p.screenshot({ path: path.join(dir, 'rescue-horde.jpg'), type: 'jpeg' });
  });
  console.log(bad ? bad + ' problems' : 'all good'); await b.close(); process.exit(bad ? 1 : 0);
})();
