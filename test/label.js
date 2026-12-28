// The name over somebody else's building when it is selected or under the pointer, on the real page with a mouse and with a finger, with pictures: node test/label.js [dir]
const { chromium } = require(process.env.PW || 'playwright'), path = require('path'), DIR = process.argv[2] || require('os').tmpdir();
let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
async function look(b, name, opt) {
  console.log('-- ' + name); const c = await b.newContext(opt), p = await c.newPage(), D = f => p.evaluate(f), touch = opt.hasTouch; p.on('pageerror', e => { bad++; console.log('PAGEERR', e.stack.slice(0, 400)); });
  const words = () => p.evaluate(() => { const q = CanvasRenderingContext2D.prototype, was = q.fillText, L = []; q.fillText = function (t, x, y) { L.push(String(t)); return was.call(this, t, x, y); }; window.T = (window.T || performance.now()) + 50; G.debug.frame(window.T); q.fillText = was; return L; });
  const at = i => D(`(()=>{const v=G.debug.view,b=window.L[${i}];v.look(b.x,b.y);v.place();const q=v.project(b.x,v.kind(b).top*0.4,b.y);return [q.x,q.y]})()`), shot = n => p.screenshot({ path: path.join(DIR, `label-${name}-${n}.jpg`), type: 'jpeg', quality: 90 });
  await p.goto('file://' + __dirname + '/../index.html?still&draw=0'); await p.waitForTimeout(300); await (touch ? p.tap('#btn-go') : p.click('#btn-go')); await words();
  // three buildings of the rival's and one of ours, in view
  await D(`(()=>{const s=G.debug.sim,h=s.map.starts[0],v=G.debug.view,P=s.players[0],put=(t,p,x,y)=>{const b=s.addBuilding(t,p,x,y,true);b.seen|=1;return b};P.expl.fill(1);P.vis.fill(1);const X=h.x|0,Y=h.y|0;let o=null;for(let r=6;r<40&&!o;r++)for(let a=0;a<40&&!o;a++){const x=Math.round(X+Math.cos(a*0.157)*r),y=Math.round(Y+Math.sin(a*0.157)*r);let k=1;for(let i=-1;i<9&&k;i++)for(let j=-1;j<9&&k;j++)if(!(x+i>1&&y+j>1&&x+i<126&&y+j<126)||s.occ[(y+j)*128+x+i]||s.map.type[(y+j)*128+x+i]!==0)k=0;if(k)o=[x,y]}
    window.L=[put('armoury',1,o[0],o[1]),put('lab',1,o[0]+5,o[1]),put('power',1,o[0],o[1]+5),put('barracks',0,o[0]+5,o[1]+5)];v.look(o[0]+4,o[1]+4);v.dist=v.tdist=26})()`);
  const names = await D(`L.map(b=>G.data.B[b.type].name)`); console.log('    ' + names.join(', '));
  ok('no names to begin with', !(await words()).some(t => names.includes(t)));
  for (let i = 0; i < 3; i++) {
    const q = await at(i); await (touch ? p.touchscreen.tap(...q) : p.mouse.click(...q)); if (!touch) await p.mouse.move(500, 690);
    const w = (await words(), await words()).filter(t => names.includes(t)); ok(`selected, it says ${names[i]} once and nothing else (${w})`, w.join() === names[i]); if (i === 0) await shot('selected');
  }
  { const q = await at(3); await (touch ? p.touchscreen.tap(...q) : p.mouse.click(...q)); const w = (await words(), await words()); ok('our own is not labelled', !w.some(t => names.includes(t)) && await D('G.debug.sel.has(L[3].id)')); }
  if (!touch) { await p.keyboard.press('Escape'); await p.mouse.move(...await at(1)); for (let i = 0; i < 5; i++) await words(); /* what is under the pointer is looked up ten times a second */ ok('the pointer over one is enough', (await words()).includes(names[1])); await D('G.debug.sim.players[0].vis.fill(0),L[1].seen=0'); for (let i = 0; i < 5; i++) await words(); ok('one never seen is not given away', !(await words()).includes(names[1])); }
  await c.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await look(b, 'computer', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }); await look(b, 'phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await b.close(); console.log(bad ? `${bad} wrong` : 'all fine'); process.exit(bad ? 1 : 0);
})();
