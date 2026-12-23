// Makes the guide as a page of its own, with pictures drawn from the game's models. node tools/guide.js out-folder
const { chromium } = require(process.env.PW || 'playwright'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), out = path.resolve(process.argv[2] || 'guide-out');
const HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>Iron Meridian guide</title>
<meta name="claude:search" content="Guide to Iron Meridian, a base-building real-time strategy game. A tappable tech tree shows what each building needs and opens, and cards describe every soldier, vehicle, aircraft, defence and building with abilities, prices, numbers and what they are good against. Dark steel and red with 3D pictures. Also a unit list, encyclopedia, field manual or wiki.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@400;500;600;700&family=Saira+Stencil+One&display=swap">
<link rel="stylesheet" href="css/guide.css">
<style>:root{color-scheme:dark}body{margin:0;background:#26312f}.top{background:#b7301f;color:#f4ead2;padding:20px max(16px,3vw) 18px}.top h1{font:400 clamp(32px,5vw,50px)/1.05 "Saira Stencil One",Impact,sans-serif;margin:0 auto;max-width:1320px}</style></head>
<body><header class="top"><h1>Iron Meridian guide</h1></header><main id="page" class="gd"></main>
<script src="js/data.js"></script><script src="js/tree.js"></script><script src="js/guide.js"></script>
<script>G.guide.mount(document.getElementById('page'), (kinds, done) => kinds.forEach(k => done(k, 'img/' + k + '.webp')));</script>
</body></html>
`;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage();
  await p.goto('file://' + path.join(root, 'test/view.html')); await p.addScriptTag({ path: path.join(root, 'js/tree.js') }); await p.addScriptTag({ path: path.join(root, 'js/guide.js') });
  const pics = await p.evaluate(async () => { boot('bridges', 1, -1, 480, 336); const { U, B } = G.data, all = v.cameos(0, 720, 520, [...Object.keys(U), ...Object.keys(B)]), o = {}; for (const k in all) o[k] = await G.guide.trim(all[k], 'image/webp'); return o; });
  for (const d of ['img', 'js', 'css']) fs.mkdirSync(path.join(out, d), { recursive: true });
  for (const k in pics) fs.writeFileSync(path.join(out, 'img', k + '.webp'), Buffer.from(pics[k].split(',')[1], 'base64'));
  for (const f of ['js/data.js', 'js/tree.js', 'js/guide.js', 'css/guide.css']) fs.copyFileSync(path.join(root, f), path.join(out, f));
  fs.writeFileSync(path.join(out, 'index.html'), HTML); await b.close(); console.log(Object.keys(pics).length, 'pictures in', out);
})();
