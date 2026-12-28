// The battle must come out the same in every browser: our own sine and friends are accurate, and the simulation files use nothing that browsers may round differently.
const fs = require('fs'), G = require('./load.js'); let bad = 0;
const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n); };
let e = 0; for (let i = -200000; i < 200000; i++) { const x = i * 0.00513; e = Math.max(e, Math.abs(G.num.sin(x) - Math.sin(x)), Math.abs(G.num.cos(x) - Math.cos(x))); } ok('sine and cosine, worst error ' + e, e < 1e-12);
e = 0; for (let i = -400; i <= 400; i++) for (let j = -400; j <= 400; j++) if (i || j) { let d = Math.abs(G.num.atan2(i * 0.13, j * 0.11) - Math.atan2(i * 0.13, j * 0.11)); e = Math.max(e, d); } ok('arctangent, worst error ' + e, e < 1e-14);
const banned = /Math\.(sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|exp|expm1|pow|log|log2|log10|log1p|cbrt|hypot|random)\b|\*\*|Date\b|performance\b|toLocale|localeCompare|Intl\b/;
for (const f of ['data', 'num', 'map', 'custom', 'sim', 'forts', 'air', 'spy', 'gate', 'drone', 'truce', 'ai']) { const hit = fs.readFileSync(__dirname + '/../js/' + f + '.js', 'utf8').split('\n').map((l, i) => [i + 1, l.replace(/\/\/.*$/, '')]).filter(l => banned.test(l[1])); ok(`js/${f}.js uses only exact maths` + hit.map(h => `\n     line ${h[0]}: ${h[1].trim().slice(0, 100)}`).join(''), !hit.length); }
process.exitCode = bad ? 1 : 0;
