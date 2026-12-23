// The guide on the real page, on a computer and on a phone, with pictures. node test/guide.js
const { chromium } = require(process.env.PW || 'playwright'), TMP = require('path').join(require('os').tmpdir(), 'gd-');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
  for (const [name, o] of [['wide', { viewport: { width: 1440, height: 820 } }], ['phone', { viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true }]]) {
    const c = await b.newContext(o), p = await c.newPage(), shot = n => p.screenshot({ path: `${TMP}${name}-${n}.jpg`, type: 'jpeg', quality: 88 }), D = f => p.evaluate(f); p.on('pageerror', e => { bad++; console.log('PAGEERR', e.stack.slice(0, 500)); });
    await p.goto('file://' + __dirname + '/../index.html?still'); await p.waitForTimeout(500); await shot('menu'); ok(name + ': the menu fits', await D(`document.getElementById('title').scrollWidth<=innerWidth&&[...document.querySelectorAll('#field header button')].every(b=>b.getBoundingClientRect().right<=innerWidth)`));
    const t = Date.now(); await p.click('#btn-guide'); ok('opens', await D(`document.getElementById('guide').open`)); await p.waitForFunction(() => [...document.querySelectorAll('#gd-body [data-pic]')].every(i => i.src), null, { timeout: 60000 }); console.log('all pictures after', Date.now() - t, 'ms'); await p.waitForTimeout(200); await shot('tree');
    ok('everything is in it', !await D(`[...Object.keys(G.data.U),...Object.keys(G.data.B)].filter(k=>!document.getElementById('gd-'+k)).join()`)); ok('every building of the tree has a place', await D(`document.querySelectorAll('.gd-node').length===Object.keys(G.tree.AT).length`));
    ok('no gaps in the words', !await D(`/undefined|NaN|\\[object/.test(document.getElementById('gd-body').textContent)`)); ok('nothing sticks out', await D(`(()=>{const e=document.getElementById('gd-body');return e.scrollWidth<=e.clientWidth})()`));
    // The tables against the real rules: the same shots in a Sim, until the target is gone
    const wrong = await D(`(()=>{const {U,B,W,TPS}=G.data,bad=[],s=new G.Sim({map:'bridges',seed:5,credits:1e5,players:[{name:'a',color:0},{name:'b',color:1}]}),h=s.map.starts[1];
      for(const a of [...Object.keys(U),...Object.keys(B)]){const w=W[(U[a]||B[a]).w||B[a]&&B[a].w1];if(!w||!(U[a]||B[a]).req.length)continue;for(const k of G.guide.FOES){
        const t=U[k]?s.addUnit(k,1,40,40,0):s.addBuilding(k,1,h.x-12|0,h.y-12|0,true),e={id:-9,unit:0,type:a,wp:'x',x:40,y:40,p:0,rank:0,cd:0,mag:0},v=G.guide.kill(w,k),can=s.canHit(w,t);if(!can||!v){if(can!==!!v)bad.push(a+' '+k+' can');s.ents.delete(t.id);s.units=s.units.filter(u=>u!==t);s.blds=s.blds.filter(b=>b!==t);continue}
        let n=0,time=0;while(!t.dead&&n<5000){n++;s.fire(e,w,t);if(w.v){s.shots.length=0;s.hurt(t,w.dmg,w.head,e)}if(!t.dead)time+=e.cd}if(n!==v.shots||Math.abs(time/TPS-v.sec)>0.01)bad.push([a,k,n,v.shots,time/TPS,v.sec].join(' '));s.sweep()}}return bad.join('; ')})()`); ok('the tables match the rules ' + wrong, !wrong);
    await p.click('.gd-node[data-k=dynamo]'); await p.waitForTimeout(100); ok('a building explains itself', /Coil gunner/.test(await p.textContent('.gd-tell')) && await p.locator('.gd-tell').isVisible()); await shot('tell'); await p.click('.gd-tell [data-show=coil]'); await p.waitForTimeout(300); ok('and leads to its units', await D(`(()=>{const r=document.getElementById('gd-coil').getBoundingClientRect();return r.top>=0&&r.top<innerHeight/2})()`)); await shot('unit');
    await p.click('[data-go=gs-spies]'); await p.waitForTimeout(200); await shot('spies'); await p.keyboard.press('Escape'); ok('Esc shuts it', !await D(`document.getElementById('guide').open`)); ok('and no battle was made for it', await D(`!G.debug.sim`));
    await p.click('#btn-go'); await p.waitForTimeout(500); ok('a battle still starts', await D(`!!G.debug.sim`)); await c.close();
  }
  console.log(bad ? bad + ' bad' : 'all fine'); await b.close(); process.exit(bad ? 1 : 0);
})();
