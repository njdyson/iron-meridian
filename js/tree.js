// The tech tree: every building, what it does, what it needs and what it opens, as a diagram over the page. It only looks at the tables and the Sim.
// Where things stand is set by hand in AT. The lines and the lists come from req in data.js, so a new unit turns up here by itself.
(function (G) {
  const { U, B, W, PLANTS, POWERS, DESIGN } = G.data, $ = id => document.getElementById(id), def = k => U[k] || B[k];
  // building: [column, row, what it does in a few words]
  const AT = {
    hq: [1, 2, 'Puts up buildings'], power: [1, 3, 'Makes power'], barracks: [2, 2, 'Trains soldiers'], refinery: [2, 4, 'Turns ore into money'],
    factory: [3, 2, 'Builds vehicles'], radar: [3, 4, 'Shows the map'], depot: [3, 5, 'Mends vehicles, even far from home'],
    armoury: [4, 2, 'Designs plants, studies one field'], mill: [4, 3, 'Ore is worth 20% more'], lab: [4, 4, 'Opens the strongest weapons'], airpad: [4, 5, 'Aircraft and paratroopers'],
    works: [5, 1, ''], yard: [5, 2, ''], dynamo: [5, 3, ''], silo: [5, 4, 'One huge missile, again and again'], strip: [5, 5, 'Jets that strike and come home'],
  };
  const MADE = { inf: 'barracks', veh: 'factory', air: 'airpad' }, needsOf = k => B[k].design ? ['armoury'] : B[k].req; // a plant's design comes from a research centre
  const above = {}; for (const k in AT) (function up(q) { if (!above[q]) { above[q] = new Set(); for (const r of needsOf(q)) { above[q].add(r); up(r); for (const s of above[r]) above[q].add(s); } } })(k); // everything that has to come first
  const from = k => needsOf(k).filter(r => !needsOf(k).some(s => s !== r && above[s].has(r))); // without what goes without saying
  // The building that opens k: the plant if there is one, or else the one that comes last
  const home = {}; for (const k of [...Object.keys(U), ...Object.keys(B)]) { const d = def(k); if (AT[k] || !d.q || !d.req.length) continue; home[k] = d.req.find(r => PLANTS[r]) || d.req.reduce((a, r) => above[r].size > above[a].size ? r : a); }
  const opens = k => [...Object.keys(home).filter(q => home[q] === k), ...Object.keys(AT).filter(q => AT[q] && from(q).includes(k))];
  const all = l => l.map(k => def(k).name).join(', ').replace(/, ([^,]*)$/, ' and $1'), money = n => '$' + n.toLocaleString();

  let P = null, pin = '', timer = 0;
  const el = (tag, cls, text, to) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; if (to) to.append(n); return n; };
  const have = k => { const s = P.sim(); return !!s && s.has(P.me(), k); }, can = k => { const s = P.sim(); return !!s && s.allowed(P.me(), k); };

  function draw() {
    const m = $('tr-map'), art = P.art(); m.querySelectorAll('.node').forEach(n => n.remove());
    const see = (n, k) => { n.dataset.k = k; n.onmouseenter = () => tell(k); n.onfocus = () => tell(k); n.onclick = () => { pin = pin === k ? '' : k; tell(k); P.click(0.4); }; };
    for (const k in AT) {
      const [x, y, does] = AT[k], d = B[k], n = el('div', 'node' + (PLANTS[k] ? ' plant' : ''), '', m), h = el('button', 'top', '', n), t = el('span', '', '', h); n.id = 'tn-' + k; n.style.gridArea = `${y} / ${x}`; const i = el('img', '', '', null); i.src = art[k] || ''; i.alt = ''; h.prepend(i);
      el('b', '', d.name, t); el('small', '', does || PLANTS[k].gain, t); see(h, k);
      const L = opens(k).filter(q => home[q]), pw = PLANTS[k] && PLANTS[k].support; if (L.length) { const r = el('div', 'opens', '', n); for (const q of L) { const b = el('button', '', '', r), g = el('img', '', '', b); g.src = art[q] || ''; g.alt = ''; b.setAttribute('aria-label', def(q).name); see(b, q); } if (pw) { const b = el('button', 'pw', POWERS[pw].name, r); see(b, k); } }
    }
    paint(); tell(pin); lines();
  }
  function lines() { // from the right of what comes first to the left of what follows, or straight down within a column
    const m = $('tr-map'), s = $('tr-lines'), box = k => { const n = $('tn-' + k); return { x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.firstChild.offsetHeight, all: n.offsetHeight }; }; s.setAttribute('width', m.scrollWidth); s.setAttribute('height', m.scrollHeight); let t = '';
    for (const k in AT) for (const r of from(k)) { const a = box(r), b = box(k), y0 = a.y + a.h / 2, y1 = b.y + b.h / 2 + (from(k).indexOf(r) - (from(k).length - 1) / 2) * 12, x = b.x - 16 - (AT[r][1] % 2) * 6; t += `<path data-a="${r}" data-b="${k}" d="${AT[r][0] === AT[k][0] ? `M${a.x + a.w / 2} ${a.y + a.all}V${b.y}` : `M${a.x + a.w} ${y0}H${x}V${y1}H${b.x}`}"/>`; } s.innerHTML = t;
  }
  function paint() { // green: you have it. White edge: you can build it now
    const s = P.sim(); for (const k in AT) { const n = $('tn-' + k); n.classList.toggle('have', have(k)); n.classList.toggle('can', !have(k) && can(k)); for (const b of n.querySelectorAll('.opens [data-k]')) b.classList.toggle('no', !!s && !can(b.dataset.k)); }
    $('tr-key').textContent = s ? 'Green: you have it. Gold edge: you can build it now.' : 'Everyone starts with a headquarters and the same choices.';
  }
  function tell(k) { // the words underneath, and the way there lit up
    k = k || pin; const o = $('tr-info'), at = AT[k] ? k : home[k], path = new Set(at ? [at, ...above[at]] : []); if (k && !AT[k]) for (const r of def(k).req) { path.add(r); for (const q of above[r]) path.add(q); }
    for (const q in AT) $('tn-' + q).classList.toggle('path', path.has(q)); for (const p of [...document.querySelectorAll('#tr-lines path')]) { const on = path.has(p.dataset.a) && path.has(p.dataset.b); p.classList.toggle('on', on); if (on) p.parentNode.append(p); } document.querySelectorAll('#tr-map button').forEach(b => b.classList.toggle('on', !!k && b.dataset.k === k)); o.textContent = '';
    if (!k) { el('p', '', 'Point at anything to see what it does and what it needs. Click to keep it there.', o); return; }
    const d = def(k), h = el('h3', '', d.name, o), w = d.w1 ? W[d.w1] : d.w && W[d.w]; el('span', '', [d.cost ? money(d.cost) : '', d.power ? `${d.power > 0 ? '+' : ''}${d.power} power` : '', w ? `fires ${w.range} cells` : ''].filter(Boolean).join(', '), h); el('p', '', d.tip, o);
    if (PLANTS[k]) { const pw = POWERS[PLANTS[k].support]; el('p', '', `${pw.name}: ${pw.tip}`, o); }
    const f = AT[k] ? B[k].design ? ['factory', 'radar'] : from(k) : d.req.filter(r => r !== 'hq' && !d.req.some(s => s !== r && above[s].has(r) && !(r === MADE[d.q]))), made = !AT[k] && MADE[d.q];
    const facts = el('p', 'facts', '', o); if (f.length) facts.append(el('span', '', `Needs: ${all(f)}`)); if (B[k] && B[k].design) facts.append(el('span', '', `Design: from a research centre, ${money(DESIGN[0].cost)}, then ${money(DESIGN[1].cost)} for a second and ${money(DESIGN[2].cost)} for a third`));
    if (made) facts.append(el('span', '', `Made at: ${B[d.from || made].name}`)); const L = AT[k] ? opens(k) : []; if (L.length) facts.append(el('span', '', `Opens: ${all(L)}`));
  }

  const box = () => $('tree');
  function open(k) {
    if (box().open) { box().close(); return; } if (P.busy()) return; pin = k && def(k) ? k : ''; P.click(0.5); box().showModal(); draw(); clearInterval(timer); if (P.sim()) timer = setInterval(paint, 500);
    if (pin) $('tn-' + (AT[pin] ? pin : home[pin])).scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function init(p) {
    P = p; box().addEventListener('close', () => { clearInterval(timer); pin = ''; }); $('tr-close').onclick = () => box().close(); $('tr-map').onmouseleave = () => tell(pin); addEventListener('resize', () => { if (box().open) lines(); });
    box().addEventListener('keydown', e => { if (e.key.toLowerCase() === 'i' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); box().close(); } }); box().addEventListener('click', e => { if (e.target === box()) box().close(); });
  }
  G.tree = { init, open, opens, AT, home };
})(globalThis.G = globalThis.G || {});
