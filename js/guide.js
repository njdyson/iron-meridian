// The guide: the tech tree and every unit and building, with what it does and what it is good against. Opened with Guide on the setup screen.
// The same file also makes the stand-alone guide page (tools/guide.js). It needs only data.js and tree.js, so it works without a battle and without graphics.
// Names, prices and numbers all come from data.js, and a new unit turns up here by itself. Its extra abilities, if any, go in MORE.
(function (G) {
  const { U, B, W, WARHEAD, PLANTS, GATE, MISSILE, DRONE, LAY, CHARGE, BAY, BED, SPY, ORE, PACE, LOAD, SPAN, MASON } = G.data, T = G.tree, def = k => U[k] || B[k];
  const money = n => '$' + n.toLocaleString('en-US'), clock = s => s < 60 ? `${s} seconds` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`, pc = n => Math.round(n * 100) + '%';
  const names = l => l.map(k => def(k).name).join(', ').replace(/, ([^,]*)$/, ' and $1'), hold = W.snipe.dmg, tough = Object.keys(U).filter(k => U[k].armor === 'inf' && U[k].hp > hold);

  // What each can do besides what its tip says
  const MORE = {
    engineer: ['Makes explosives safe by getting into the building before they go off', `Puts a fallen bridge back up in ${clock(SPAN.time)}, or ${clock(SPAN.time / 3)} with two others. It is not used up, and it costs nothing`, `Repairs village houses the same way: ${clock(Math.round(B.house.hp / MASON))} to put a cottage back up from its ruin, less if it is only damaged`, `Sees through a spy from ${SPY.see.engineer} cells away`],
    sapper: [`Mines cost ${money(LAY.mine.cost)} each. They only go off under enemies, and never under an enemy Sapper`, `Needs ${CHARGE.set} seconds beside a building to rig it. ${CHARGE.fuse} seconds later that takes ${CHARGE.dmg.toLocaleString('en-US')} health off it`, 'An engineer who gets inside in time makes the charge safe', 'It is not used up, and the charge costs nothing'],
    gate: ['Soldiers, vehicles and harvesters can use it, and soldiers ride along inside carriers. Aircraft cannot', `One at a time: ${GATE.foot} second for a soldier, ${GATE.car} for a vehicle`, `The second needs someone of yours on the ground within ${GATE.near} cells, and must be ${GATE.clear} cells or more from any enemy building you have seen`, 'Nothing else can be built off it, so it has to be guarded', 'An ally can use yours'],
    medic: [`Heals every soldier within ${U.medic.heal.r} cells, allies too`],
    spy: ['What it steals depends on the building: see Spies below', `Stays exposed for ${SPY.bare} seconds once spotted`],
    marks: [`One shot kills any soldier except the ${tough.map(k => U[k].name.toLowerCase()).join(' and ')}, who take two`, 'Picks off people inside houses and towers', 'You can look through its scope and shoot yourself, in a battle on your own (C)'],
    coil: ['The toughest soldier there is'],
    harvester: [`Carries ${money(LOAD)} of ore a trip, and finds the next patch by itself`, 'Runs over soldiers'],
    miner: ['Runs over soldiers'],
    buggy: ['The fastest thing on the ground', `Sees through a spy from ${SPY.see.buggy} cells away`],
    carrier: ['Soldiers inside cannot fire out', `If it is destroyed, those inside lose ${pc(U.carrier.spill)} of their health`],
    flak: [`Reaches ${W.flak.airRange} cells against aircraft, ${W.flak.range} on the ground`],
    fixer: [`Mends everything within ${U.fixer.heal.r} cells, allies too`],
    hail: [`Cannot hit anything closer than ${W.hail.min} cells`],
    jam: [`Each hit stops the target for ${W.jam.stun.toFixed(1)} seconds`],
    howitzer: [`Cannot hit anything closer than ${W.howitzer.min} cells`, 'Shells damage everything near where they land'],
    heavy: ['Runs over soldiers'],
    lance: ['Best against vehicles and buildings, poor against soldiers'],
    mcv: ['A second headquarters lets you build in a new place, and builds faster'],
    gunship: ['Easy prey for anything that can shoot upwards, so clear missile sites first'],
    heron: ['Soldiers get in and out only when it is on the ground', 'On the ground, any gun can hit it'],
    lifter: ['Free: an airfield sends one up when you order a drop (J)', 'One at a time from each airfield', 'If it is shot down, everyone aboard is lost'],
    jet: [`${U.jet.ammo} missiles, then back to the runway to rearm and be mended`, 'Keeps going back until its target is dead'],
    bomber: ['Bombs damage everything near where they land'],
    hq: ['Without one you cannot build anything', 'More than one builds faster'],
    power: ['Makes less when damaged. Short of power, everything is built more slowly and most defences stop'],
    atom: [`The blast reaches ${B.atom.blast.r} cells`, 'Does not blow up if you sell it'],
    camp: ['A veteran does 20% more damage and takes 15% less', 'Soldiers trained before it went up stay as they were, and those trained while it stood stay veterans if you lose it'],
    dynamo: [`The blast reaches ${B.dynamo.blast.r} cells`, 'Does not blow up if you sell it'],
    barracks: ['More than one trains faster'], factory: ['More than one builds faster', 'Each one lets you hold a missile'],
    airpad: ['Kestrels come here to rearm'],
    wall: ['Not built like the rest: pick it, then click a square or drag over the ones you want', 'Stops every shell and soldier but the ones on your side, whose guns fire over it', 'Sell a piece to open a gap. Repairing one piece mends all that are joined to it', 'Hover tanks and soldiers cannot cross it either. Aircraft can'],
    tower: [`Soldiers on top shoot ${pc(B.tower.high - 1)} further`, `Can stand up to ${B.tower.reach} cells outside your base`, `Sees through a spy from ${SPY.see.tower} cells away`],
    turret: ['Short of power, it still fires, but at half the rate'], sam: ['Goes dead without power'], battery: ['Goes dead without power'],
    bastion: [`Cannot hit anything closer than ${W.bastion.min} cells`, 'Goes dead without power'],
    silo: [`A missile flattens an area ${6 * 2} cells across, anywhere on the map`, 'It hurts your own side too', 'It lands about seven seconds after launch'],
    drones: ['Allies see what your drone sees', 'It flies too high to be shot at, but losing the station brings it down', 'You can build the next one while one is up, and launch it when that is home', 'Spies stay in disguise, and mines stay hidden'],
    depot: [`Can stand up to ${B.depot.reach} cells outside your base`, `Takes one vehicle at a time, and the rest wait outside. A wreck is as good as new in ${BAY.time} seconds, for ${pc(BAY.price)} of its price`, 'Damaged vehicles standing close by with nothing to do go in by themselves'],
    derrick: ['$500 when you capture it', `Then about ${money(20 * PACE.oil * 30)} a minute`, 'Destroyed, it belongs to nobody until an engineer repairs it. No $500 for that one'],
    house: [`Soldiers inside shoot ${pc(B.house.high - 1)} further`, 'Stands in villages from the start. Nobody can build one', `From a cabin that hides ${Math.min(...G.data.HOMES.map(h => h.seats))} to a barn or chapel that hides ${Math.max(...G.data.HOMES.map(h => h.seats))}`, 'To knock one down, use Force fire. Its ruin stays, and stops vehicles', 'Engineers repair one, even from a ruin, and it belongs to nobody afterwards'],
    bridge: ['Nobody shoots at one unless told to: use Force fire, or hold Ctrl and click it', 'Missiles, and plants that blow up, bring one down too', `One engineer mends it in ${clock(SPAN.time)}, three in ${clock(SPAN.time / 3)}`],
  };
  // The groups of the guide, in order. rule: what everyone in it can do
  const inf = k => U[k].armor === 'inf', SETS = [
    ['Soldiers', Object.keys(U).filter(inf), ['Trained at a barracks. As many as you like.', `Anyone with a gun can bed in behind sandbags (B): after ${BED.dig} seconds they take ${pc(1 - BED.take)} less damage.`, 'They can climb watchtowers, hide in houses, ride in Troop carriers and Herons, and parachute from an airfield.', 'Tanks and harvesters can run them over.', 'On a computer you can be any of them yourself in a battle on your own (C), and walk into a house to shoot from its windows (E).']],
    ['Vehicles', Object.keys(U).filter(k => !inf(k) && !U[k].fly), ['Built at a war factory, as many as you can pay for.', 'A repair bay or a repair truck mends them.', 'You can drive any of them yourself in a battle on your own (C, or Take control), ram other vehicles and run over soldiers. Battle tanks and anything heavier knock down trees at speed.']],
    ['Aircraft', Object.keys(U).filter(k => U[k].fly), [`Each airfield has room for ${B.airpad.hangar}, and each runway for ${B.strip.jets} jets.`, 'In the air, only rockets, flak, missiles and other jets can reach them. Parked, anything can.']],
    ['Defences', Object.keys(B).filter(k => B[k].w1 || k === 'tower' || k === 'wall'), ['Built beside your base, a captured oil derrick or a repair bay, but never off another defence.']],
    ['Buildings', Object.keys(B).filter(k => !B[k].w1 && k !== 'tower' && k !== 'wall'), ['Built close to the ones you have.', 'An engineer who gets inside an enemy building captures it.', 'Fixing a damaged one costs money. Selling one gives some back.']],
  ];
  const ARMOR = { inf: 'Soldier', light: 'Light armour', heavy: 'Heavy armour', air: 'Aircraft' };
  // What a weapon does to one common target of each kind: damage a shot, shots until it is destroyed and the seconds that takes, or null if it can't hit it.
  // For a recruit against a target without cover, with every shot on target. Reload times are rounded to ticks, as in Sim.fire
  const FOES = ['rifle', 'buggy', 'tank', 'power', 'gunship'], TPS = G.data.TPS;
  function kill(w, k) {
    const d = def(k), air = d.armor === 'air'; if (air ? !w.air : w.airOnly || (w.stun && (d.armor === 'inf' || (B[k] && !d.w1)))) return null;
    const dmg = w.dmg * WARHEAD[w.head][B[k] ? 'bldg' : d.armor], shots = Math.ceil(d.hp / dmg - 1e-9), cd = Math.max(w.cd < 0.3 ? 4 : 1, Math.round(w.cd * TPS)), gaps = shots - 1, full = w.burst ? Math.floor(gaps / w.burst) : gaps;
    return { dmg, shots, sec: (full * cd + (w.burst ? (gaps - full) * Math.round(w.gap * TPS) : 0)) / TPS };
  }
  const near = n => n < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n)), last = s => !s ? 'at once' : s < 59.5 ? near(s) + ' s' : clock(Math.round(s));
  const hits = (w, ammo) => `<table class="hits"><thead><tr><th>To destroy a</th><th>Damage a shot</th><th>Shots</th><th>Time</th></tr></thead><tbody>${FOES.map(k => { const v = kill(w, k); return `<tr${v ? '' : ' class="nil"'}><th>${def(k).name}</th>${v ? `<td>${near(v.dmg)}</td><td>${v.shots}</td><td>${ammo && v.shots > ammo ? Math.ceil(v.shots / ammo) + ' trips' : last(v.sec)}</td>` : '<td colspan="3">cannot hit it</td>'}</tr>`; }).join('')}</tbody></table>`;

  // Where the buildings of the tree stand, [column, row]: twelve half-columns on a wide screen, four on a phone. One that is missing here is left out of the picture only
  const WIDE = { hq: [6, 1], power: [6, 2], barracks: [3, 3], refinery: [6, 3], factory: [6, 4], depot: [9, 4], radar: [6, 5], armoury: [3, 6], lab: [7, 6], mill: [9, 6], airpad: [11, 6], camp: [1, 7], works: [3, 7], dynamo: [5, 7], silo: [7, 7], gate: [7, 8], drones: [7, 9], atom: [9, 7], strip: [11, 7] };
  const SLIM = { hq: [2, 1], power: [2, 2], barracks: [1, 3], refinery: [3, 3], factory: [3, 4], depot: [4, 4], radar: [3, 5], armoury: [1, 6], lab: [2, 6], airpad: [3, 6], mill: [4, 6], camp: [1, 7], works: [1, 8], dynamo: [1, 9], silo: [2, 7], gate: [2, 8], atom: [2, 9], drones: [2, 10], strip: [3, 7] };
  // What a spy brings home from each building
  const LOOT = [['Power plants', `Go dark for ${SPY.dark} seconds`], ['Radar station', `You see what they see for ${SPY.peek} seconds`], ['Ore refinery', `Up to ${money(SPY.cash)} of their money`], ['Training centre, Heavy works or Arc works', 'Its plans, so you can build one at the plain price, without a weapons lab'], ['Barracks', 'Your new soldiers start as veterans'], ['War factory or research centre', 'Your new vehicles start as veterans'], ['Airfield or runway', 'Your new aircraft start as veterans'], ['Missile silo', 'Destroys a missile, finished or in the works'], ['Drone station', 'Brings down the drone, or ruins the one they have']];

  const pic = (k, c = '') => `<img class="${c}" data-pic="${k}" alt="" loading="lazy">`, needs = k => T.AT[k] ? T.from(k) : T.needs(k), made = k => U[k] && U[k].req.length ? U[k].from || { inf: 'barracks', veh: 'factory', air: 'airpad' }[U[k].q] : '';
  function entry(k) {
    const d = def(k), w = d.w1 ? W[d.w1] : d.w && W[d.w], n = needs(k).filter(r => r !== made(k)), opens = B[k] ? T.opens(k) : [], plant = d.req.find(r => PLANTS[r]);
    const f = [['Health', d.hp.toLocaleString('en-US')]]; if (U[k]) f.push(['Armour', ARMOR[d.armor]], ['Speed', `${d.speed.toFixed(1)} cells a second`]); if (w) f.push(['Fires', w.range === 1 ? 'from right above' : `${w.range} cells`]); if (d.sight) f.push(['Sees', `${d.sight} cells`]);
    if (d.power) f.push(['Power', d.power > 0 ? `makes ${d.power}` : `uses ${-d.power}`]); if (d.seats) f.push(['Holds', `${d.seats} soldiers`]); if (d.room) f.push(['Room', `counts as ${d.room} vehicles`]); if (d.time) f.push([B[k] ? 'Built in' : 'Made in', clock(d.time)]); if (d.max) f.push(['Limit', d.max === 1 ? 'one' : String(d.max)]);
    const free = d.neutral || k === 'lifter', L = MORE[k] || [];
    return `<article id="gd-${k}"><header>${pic(k)}<div><h4>${d.name}</h4><b>${free ? 'Not for sale' : money(d.cost)}</b>${plant ? `<em>${B[plant].name}</em>` : ''}</div></header><p>${d.tip}</p>${L.length ? `<ul>${L.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}`
      + (w ? hits(w, d.ammo) : '')
      + `<dl>${f.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>${n.length ? `<p class="need"><b>Needs</b> ${names(n)}</p>` : ''}${opens.length ? `<p class="need"><b>Opens</b> ${names(opens)}</p>` : ''}</article>`;
  }

  // Build the guide inside el. art(kinds, done): get pictures of these and call done(kind, address) for each
  function mount(el, art) {
    const slim = () => el.clientWidth < 760, q = s => el.querySelector(s), qa = s => [...el.querySelectorAll(s)]; let pin = 'armoury', last = '';
    const tabs = ['Tech tree', ...SETS.map(s => s[0]), 'Spies', 'Missiles and veterans'], id = t => 'gs-' + t.split(' ')[0].toLowerCase();
    el.innerHTML = `<nav class="gd-nav" aria-label="Parts of the guide">${tabs.map(t => `<button data-go="${id(t)}">${t}</button>`).join('')}</nav>
      <section id="${id(tabs[0])}"><p class="gd-lead">Everyone starts with a headquarters and can reach everything. A building needs only the one its line comes from. The big choice is whether to build the Training centre, Heavy works or Arc works first. <span>Pick a building to see what it does.</span></p>
        <div class="gd-tree"><div class="gd-map"><svg aria-hidden="true"></svg>${Object.keys(T.AT).filter(k => WIDE[k]).map(k => `<button class="gd-node" data-k="${k}">${pic(k)}<b>${B[k].name}</b><span>${T.opens(k).filter(o => T.home[o]).map(o => pic(o)).join('')}</span></button>`).join('')}</div><aside class="gd-tell" aria-live="polite"></aside></div></section>
      ${SETS.map(([t, L, rule]) => `<section id="${id(t)}"><h3>${t}</h3><ul class="rule">${rule.map(r => `<li>${r}</li>`).join('')}</ul>${L.some(k => def(k).w || def(k).w1) ? '<p class="gd-key">The tables show one attacker against one undamaged target, with every shot hitting.</p>' : ''}<div class="gd-cards">${L.map(entry).join('')}</div></section>`).join('')}
      <section id="gs-spies"><h3>Spies</h3><ul class="rule"><li>A spy looks like one of your rival's own riflemen. Right-click a building to slip inside. It is used up doing it.</li><li>If there is nothing to steal, it brings money instead, where there is any.</li></ul><div class="loot">${LOOT.map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join('')}</div></section>
      <section id="gs-missiles"><h3>Missiles and veterans</h3><ul class="rule"><li>A missile costs ${money(MISSILE.cost)} and takes about ${Math.round(MISSILE.time / 60)} minutes in a missile silo. You can have one silo, and hold a missile for each war factory. Press F to launch.</li><li>A drone costs ${money(DRONE.cost)} and takes about ${Math.round(DRONE.time / 60)} minutes in a drone station. Press Y to launch it, and you see the whole map for ${DRONE.up / 60} minutes.</li><li>Units and soldiers that destroy enough are promoted twice. Each promotion gives 20% more damage and 15% less damage taken. The second also makes them fire faster and slowly heal.</li></ul></section>`;
    const paint = () => art(qa('[data-pic]').reduce((a, i) => a.includes(i.dataset.pic) ? a : a.concat(i.dataset.pic), []), (k, src) => { for (const i of qa(`[data-pic="${k}"]`)) i.src = src; });
    const show = k => { const n = q('#gd-' + k); if (!n) return; n.scrollIntoView({ block: 'start' }); n.classList.add('lit'); setTimeout(() => n.classList.remove('lit'), 1600); };
    // A line from each building to what it opens: down, across, down. In a stack on a phone it runs past the ones above, on the left
    function lines() {
      const m = q('.gd-map'), s = q('.gd-map svg'), at = slim() ? SLIM : WIDE; m.classList.toggle('slim', slim()); let t = ''; if (!m.clientWidth) return;
      for (const n of qa('.gd-node')) { const [c, r] = at[n.dataset.k]; n.style.gridArea = slim() ? `${r} / ${c}` : `${r} / ${c} / auto / span 2`; if (slim() && r < 3) n.style.gridColumn = '2 / span 2'; }
      const box = k => { const n = q(`.gd-node[data-k="${k}"]`); return { x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight }; }, path = way(pin); s.setAttribute('width', m.clientWidth); s.setAttribute('height', m.clientHeight); const on = [], off = [];
      for (const k in at) { const F = T.from(k); F.forEach((r, i) => {
        const a = box(r), b = box(k), x0 = a.x + a.w / 2, y0 = a.y + a.h, gap = (i - (F.length - 1) / 2) * 10, stack = at[r][0] === at[k][0] && at[k][1] - at[r][1] > 1, x = b.x - 5, y = b.y - 11;
        (path.has(r) && path.has(k) ? on : off).push(stack ? `M${x0} ${y0}V${y0 + 7}H${x}V${b.y + b.h / 2}H${b.x}` : `M${x0} ${y0}V${y}H${b.x + b.w / 2 + gap}V${b.y}`);
      }); } for (const d of off) t += `<path d="${d}"/>`; for (const d of on) t += `<path class="on" d="${d}"/>`; s.innerHTML = t;
    }
    const way = k => { const p = new Set([k]), up = q => T.reqs(q).forEach(r => { if (!p.has(r)) { p.add(r); up(r); } }); up(k); return p; };
    function tell(k, open) {
      pin = k; const d = B[k], P = PLANTS[k], o = q('.gd-tell'), p = way(k); for (const n of qa('.gd-node')) { n.classList.toggle('on', n.dataset.k === k); n.classList.toggle('path', p.has(n.dataset.k)); n.setAttribute('aria-pressed', n.dataset.k === k); }
      const L = T.opens(k); o.innerHTML = `<button class="shut" data-shut aria-label="Close">Close</button><h4>${d.name} <i>${d.cost && k !== 'hq' ? money(d.cost) : ''}</i></h4><p>${d.tip}</p>${P ? `<p><b>The catch</b> ${P.loss}.</p>` : ''}${needs(k).length ? `<p><b>Needs</b> ${names(needs(k))}.</p>` : ''}${L.length ? `<p><b>Opens</b></p><div>${L.map(l => `<button data-show="${l}">${pic(l)}${def(l).name}</button>`).join('')}</div>` : ''}<button class="full" data-show="${k}">Full details</button>`;
      o.classList.toggle('open', !!open); lines(); paint(); if (open && getComputedStyle(o).position !== 'fixed') o.scrollTop = 0;
    }
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const D = b.dataset; if (D.go) q('#' + D.go).scrollIntoView({ block: 'start' }); else if (D.k) tell(D.k, true); else if (D.show) { q('.gd-tell').classList.remove('open'); show(D.show); } else if ('shut' in D) q('.gd-tell').classList.remove('open'); });
    const ro = new ResizeObserver(() => { const w = el.clientWidth + ' ' + q('.gd-map').clientHeight; if (w !== last) { last = w; lines(); } }); ro.observe(el); ro.observe(q('.gd-map')); tell(pin); // the names may wrap differently once their lettering has arrived
  }
  // A picture without the empty space round it, so that small things show as large as big ones. Gives an address
  async function trim(src, type = 'image/png') {
    const i = new Image(); i.src = src; await i.decode(); const w = i.width, h = i.height, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h; x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, w, h).data; let a = w, b = h, e = 0, f = 0; for (let k = 3, n = 0; k < d.length; k += 4, n++) if (d[k] > 20) { const X = n % w, Y = n / w | 0; a = Math.min(a, X); e = Math.max(e, X); b = Math.min(b, Y); f = Math.max(f, Y); }
    if (e < a) return src; c.width = e - a + 1; c.height = f - b + 1; x.drawImage(i, -a, -b); return c.toDataURL(type, 0.86);
  }
  G.guide = { mount, trim, kill, FOES };
})(globalThis.G = globalThis.G || {});
