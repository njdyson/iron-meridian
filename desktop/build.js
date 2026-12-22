// Makes the Windows program: npm run desktop. The result lands in desktop/out/.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const here = __dirname, root = path.join(here, '..'), app = path.join(here, 'app');
fs.rmSync(app, { recursive: true, force: true }); fs.mkdirSync(app);
for (const f of ['css', 'js', 'vendor']) fs.cpSync(path.join(root, f), path.join(app, f), { recursive: true });
for (const f of ['main.js', 'package.json', 'fonts']) fs.cpSync(path.join(here, f), path.join(app, f), { recursive: true });
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), local = html.replace(/https:\/\/fonts\.googleapis\.com[^"]+/, 'fonts/fonts.css');
if (local === html) throw new Error('The font link in index.html has changed: update desktop/build.js');
fs.writeFileSync(path.join(app, 'index.html'), local);
execSync(`npx --yes @electron/packager@20.3.1 "${app}" "Iron Meridian" --electron-version=45.8.2 --platform=win32 --arch=x64 --asar --overwrite --icon="${path.join(here, 'icon.ico')}" --out="${path.join(here, 'out')}"`, { stdio: 'inherit', cwd: here });
