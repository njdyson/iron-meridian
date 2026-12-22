// node test/shoot.js out-prefix 'js expr returning after draw' ...   Renders single frames of test/view.html
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[' + m.type() + ']', m.text().slice(0, 700)); }); p.on('pageerror', e => console.log('PAGEERR', e.stack.slice(0, 600)));
  await p.goto('file://' + __dirname + '/view.html');
  const [out, ...ex] = process.argv.slice(2);
  for (let i = 0; i < ex.length; i++) { const t = Date.now(); const u = await p.evaluate(`(()=>{${ex[i]}; return document.getElementById('c').toDataURL('image/jpeg',0.9)})()`); require('fs').writeFileSync(`${out}${i}.jpg`, Buffer.from(u.split(',')[1], 'base64')); console.log(i, Date.now() - t, 'ms'); }
  await b.close();
})();
