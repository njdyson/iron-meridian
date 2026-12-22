// The page: title screen, sidebar, mouse/keyboard/touch, and the main loop.
(function (G) {
  const { U, B, W, X, FAC, POWERS, DIFF, COLORS, TPS, SUPER_TIME, VERSION } = G.data, { N, MAPS, nameOf } = G.map, LIB = G.library, { hyp } = G.simUtil, { KINDS } = G.roster;
  const $ = id => document.getElementById(id), body = document.body; let ME = 0, net = null; // which player this page is, and the link to the other machines in an online battle
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('im.' + k)) || d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('im.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }, del(k) { try { localStorage.removeItem('im.' + k); } catch (e) { /* ignore */ } } };
  let slow = 0, frames = 0, gfxWas = '', rose = false, wait = 900, dspot = null;
  const opt = Object.assign({ sound: 0.7, music: 0, voice: true, edge: true, classic: false, speed: 1, gfx: 'auto', fps: false, map: 'bridges', diff: 'easy', color: 1, fac: 'league', foe: 'any', kind: 'duel' }, store.get('opt', {})); opt.kind = G.roster.kindOf(opt.kind);
  const view = new G.View($('view')), over = $('over'), oc = over.getContext('2d'), mini = $('mini'), mc = mini.getContext('2d');
  let sim = null, mode = 'menu', acc = 0, prev = performance.now(), paused = false, tab = 'bld', art = {}, act = null, setup = null, lastSave = 0, groups = {}, hover = null, alertAt = null;
  const sel = view.sel, mouse = { x: -1, y: -1, in: false, drag: null }, keys = {};
  const TABS = [
    ['bld', 'Buildings (Q)', 'M3 21V9l6-4v4l6-4v4l6-4v16H3zm4-3h3v-4H7v4zm6 0h3v-4h-3v4z'], ['def', 'Defences (W)', 'M12 2l8 3v6c0 5-3.4 9.300-8 11-4.600-1.700-8-6-8-11V5l8-3z'],
    ['inf', 'Infantry (E)', 'M12 2a4 4 0 014 4H8a4 4 0 014-4zM9 7h6a3 3 0 01-6 0zM6 12h12l1 5h-3v5H8v-5H5l1-5z'], ['veh', 'Vehicles and aircraft (T)', 'M9 7h7l1 3h2a3 3 0 013 3v1H2v-1a3 3 0 013-3h2l2-3zM16 8h7v1.500h-6.500zM4 15h16a2.500 2.500 0 010 5H4a2.500 2.500 0 010-5z'],
  ];
  const def = k => U[k] || B[k] || X[k], ours = k => !def(k).fac || def(k).fac === me().fac;
  const itemsOf = t => (t === 'inf' || t === 'veh' ? Object.keys(U).filter(k => U[k].q === t || (t === 'veh' && U[k].q === 'air')) : Object.keys(B).filter(k => B[k].q === t).concat(t === 'bld' && sim.has(ME, 'armoury') ? Object.keys(X).filter(k => !me().tech[k]) : [])).filter(ours);
  const PIC = { guns: 'M8 40V18q0-10 6-14q6 4 6 14v22zM26 40V18q0-10 6-14q6 4 6 14v22zM44 40V18q0-10 6-14q6 4 6 14v22z', plate: 'M32 3l22 7v14c0 9-9 15-22 20C19 39 10 33 10 24V10z', drive: 'M28 3h8l1.500 6 5 2 5.500-3 5.500 5.500-3 5.500 2 5 6 1.500v8l-6 1.500-2 5 3 5.500-5.500 5.500-5.500-3-5 2-1.500 6h-8l-1.500-6-5-2-5.500 3-5.500-5.500 3-5.500-2-5-6-1.500v-8l6-1.500 2-5-3-5.500 5.500-5.500 5.500 3 5-2zM32 20a9 9 0 100 18 9 9 0 000-18z' };
  const icons = () => { for (const k in PIC) art[k] = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -6 92 62"><path d="${PIC[k]}" fill="#f2bd45" fill-rule="evenodd" stroke="#241f17" stroke-width="2"/></svg>`); };
  const me = () => sim.players[ME], cmd = c => net ? net.cmd(c) : sim.issue(ME, c), chosen = () => [...sel].map(i => sim.get(i)).filter(e => e && !e.dead);
  const army = () => chosen().filter(e => e.unit && e.p === ME);

  // ---------- starting and saving ----------
  function newSim(s) { return new G.Sim({ map: s.map, seed: s.seed, credits: G.data.START_CREDITS, players: s.players }); }
  const many = () => sim.players.length > 2, foes = () => sim.players.filter(p => sim.foe(ME, p.id)), mates = () => sim.players.filter(p => p.id !== ME && sim.ally(ME, p.id));
  const list = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1'), whose = p => many() ? sim.players[p].name + "'s" : 'Enemy'; // how to speak of another player's things
  let out = false, watching = false; // our base is gone while others fight on, and whether we stayed to watch
  function begin(s, log, link) { // link: an online battle, and which seat we have
    net = link || null; ME = net ? s.players.findIndex(p => p.seat === net.side) : 0; out = watching = false; setup = s; const old = sim; sim = newSim(s); void old;
    const go = () => { mode = 'play'; shownCash = me().credits; body.className = ''; paused = false; acc = 0; groups = {}; act = null; view.load(sim, ME); const hq = sim.blds.find(b => b.p === ME); if (hq) view.look(hq.x, hq.y); view.dist = view.tdist = 27; tab = 'bld'; $('msgs').textContent = ''; $('load').hidden = true; layout(); art = view.cameos(s.players[ME].color, 144, 104); icons(); drawTabs(); drawGrid(); info(); sidebar(); };
    if (!log) { if (!s.test && !net) store.del('save'); go(); say('Establishing battlefield control. Stand by.'); note(`${nameOf(s.map)}. You lead the ${FAC[me().fac].name} against ${list(foes().map(p => many() ? p.name : `the ${FAC[p.fac].name}` + (net ? ', led by ' + p.name : '')))}.`); if (mates().length) note(`Your ally is ${mates()[0].name}.`); note('Build a power plant first, then a refinery.'); return; }
    $('load').hidden = false; mode = 'load'; let k = 0;
    const chunk = () => {
      const t0 = performance.now();
      while (sim.tick < log.tick && performance.now() - t0 < 30) { while (k < log.log.length && log.log[k][0] === sim.tick + 1) { sim.issue(log.log[k][1], log.log[k][2]); k++; } sim.step(); sim.ev.length = 0; }
      $('load').querySelector('i').style.width = sim.tick / log.tick * 100 + '%'; if (sim.tick < log.tick) setTimeout(chunk, 0); else { go(); note('Battle restored.'); }
    }; chunk();
  }
  function save() { if (mode !== 'play' || sim.over || out || net || setup.test) return; store.set('save', { v: VERSION, setup, tick: sim.tick, log: sim.log }); }
  function demo() { // two computers fight behind the title screen, starting from a saved moment in full swing
    mode = 'menu'; net = null; ME = 0; body.className = 'menu'; sel.clear(); act = null; const map = MAPS[opt.map] ? opt.map : Object.keys(MAPS).find(k => maps[opt.map] && MAPS[k].theme === maps[opt.map].m.theme) || 'bridges'; // behind a hand-made map, a battle in the same landscape
    const f = G.demos && G.demos[map] ? JSON.parse(G.demos[map]) : null, ok = f && f.v === VERSION; // a moment saved under older rules is not used
    sim = ok ? G.snap.thaw(f) : newSim({ map, seed: 5, players: [{ name: 'A', color: 0, ai: 'hard' }, { name: 'B', color: 1, ai: 'hard' }] }); acc = 0; view.load(sim, -1); dspot = ok ? f.at : { x: N / 2, y: N / 2 }; view.look(dspot.x, dspot.y); view.dist = view.tdist = 25; layout(); resumeCard();
  }
  function resumeCard() { const s = store.get('save'); const ok = s && s.v === VERSION && s.tick > 200; $('resume').hidden = !ok; if (ok) $('resume').querySelector('small').textContent = `${nameOf(s.setup.map)}, ${s.setup.players.length > 2 ? KINDS[G.roster.kindOf(s.setup.kind)].name + ', ' : ''}${DIFF[s.setup.players[1].ai].name.toLowerCase()}, ${clock(s.tick)} in`; }
  const clock = t => `${Math.floor(t / TPS / 60)}:${String(Math.floor(t / TPS) % 60).padStart(2, '0')}`;

  // ---------- title screen ----------
  // The layout shown is the one you will play. Each battle uses up its layout and the next one gets a fresh one.
  const maps = {}, hex = i => '#' + COLORS[i].hex.toString(16).padStart(6, '0'), size = () => KINDS[opt.kind].n;
  const cast = bases => G.roster.cast(opt.kind, [{ name: 'You', color: opt.color, fac: opt.fac }], opt.diff, opt.foe, bases);
  const marks = m => { const L = cast(m.starts.length); return { cols: G.roster.byBase(L, m.starts.length, p => hex(p.color)), names: G.roster.byBase(L, m.starts.length, p => !p.ai ? 'You' : p.team && p.team === L[0].team ? 'Ally' : 'Enemy') }; }; // who starts where, for a map picture
  // Hand-made maps sit beside the built-in ones under ids that start with "my:". What a battle gets is the map itself, so editing or deleting it later does no harm.
  const mapIds = () => Object.keys(MAPS).concat(LIB.all().map(e => 'my:' + e.id)), docOf = id => id.startsWith('my:') ? LIB.get(id.slice(3)) : null, esc = t => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const mapName = id => docOf(id) ? docOf(id).name : MAPS[id].name, blurb = id => MAPS[id] ? MAPS[id].blurb : maps[id].stop.length ? (maps[id].few ? '' : 'Not ready to play. ') + maps[id].stop[0] + '.' : 'Your own map.';
  function roll(id) {
    const doc = docOf(id); if (doc) { const c = G.custom.check(G.custom.unpack(doc)); const b = c.m.starts.length, few = size() > b; maps[id] = { m: c.m, few, stop: few && !c.stop.length ? [`It has two bases, so only two can play`] : c.stop, small: G.preview.paint(c.m, 3, 1) }; return; }
    const m = G.map.gen(id, 1 + Math.floor(Math.random() * 1e6), size()); maps[id] = { stop: [], m, small: G.preview.paint(m, 3, 1) };
  }
  function thumb(id) { const c = $('map-' + id).firstChild, k = Math.min(3, (devicePixelRatio || 1) * 1.5); c.width = 126 * k; c.height = Math.round(126 * G.preview.SQUASH) * k; G.preview.draw(c, maps[id].small, maps[id].m, whole(), Object.assign(marks(maps[id].m), { unit: k })); }
  function lobbyMap(c, map, seed, L) { // L: who plays. The ground an online battle will be fought on. It may be the other player's own map
    const e = maps[map] && maps[map].m.seed === seed && maps[map].m.starts.length === L.length ? maps[map] : { m: G.map.gen(map, seed, L.length) }; if (!e.small) e.small = G.preview.paint(e.m, 3, 1); const k = Math.min(3, (devicePixelRatio || 1) * 1.5); c.width = 126 * k; c.height = Math.round(126 * G.preview.SQUASH) * k; G.preview.draw(c, e.small, e.m, whole(), { cols: G.roster.byBase(L, e.m.starts.length, p => hex(p.color)), unit: k });
  }
  const whole = () => ({ z: 1, x: N / 2, y: N / 2 });
  function paintMap(d, m, ore, th) { const pal = [th.gA, th.wD, th.rock, th.sway ? 0x2c5030 : th.dirt, 0xa59f92, 0x9a6a50].map(h => [h >> 16, h >> 8 & 255, h & 255]); if (m.theme === 'snow') pal[3] = [86, 116, 108]; for (let i = 0; i < N * N; i++) { let c = pal[m.type[i]]; if (ore[i] >= 50 && !m.type[i]) c = m.gem[i] ? [70, 215, 200] : [240, 190, 60]; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } }
  function listMaps() {
    const ids = mapIds(), mp = $('maps'); if (!ids.includes(opt.map)) opt.map = 'bridges'; for (const k in maps) if (!MAPS[k]) delete maps[k];
    mp.innerHTML = ids.map(k => `<button id="map-${k}" data-k="${k}"><canvas></canvas><span>${esc(mapName(k))}</span></button>`).join('') + '<p id="blurb"></p><button id="btn-map">View map</button>'; mp.querySelectorAll('[data-k]').forEach(b => { if (!maps[b.dataset.k]) roll(b.dataset.k); b.onclick = () => { if (opt.map === b.dataset.k) openMap(); else { opt.map = b.dataset.k; pick(); demo(); } }; }); $('btn-map').onclick = openMap;
  }
  function menu() {
    listMaps();
    $('diffs').innerHTML = Object.keys(DIFF).map(k => `<button id="diff-${k}" data-k="${k}">${DIFF[k].name}</button>`).join(''); $('diffs').querySelectorAll('button').forEach(b => b.onclick = () => { opt.diff = b.dataset.k; pick(); });
    $('facs').innerHTML = Object.keys(FAC).map(k => `<button id="fac-${k}" data-k="${k}">${FAC[k].name}</button>`).join(''); $('facs').querySelectorAll('button').forEach(b => b.onclick = () => { opt.fac = b.dataset.k; pick(); });
    $('foes').innerHTML = `<option value="any">any side</option>` + Object.keys(FAC).map(k => `<option value="${k}">${FAC[k].name}</option>`).join(''); $('foes').value = opt.foe; $('foes').onchange = e => { opt.foe = e.target.value; pick(); };
    $('cols').innerHTML = COLORS.map((c, i) => `<button id="col-${i}" data-k="${i}" aria-label="${c.name}" title="${c.name}" style="background:#${c.hex.toString(16).padStart(6, '0')}"></button>`).join(''); $('cols').querySelectorAll('button').forEach(b => b.onclick = () => { opt.color = +b.dataset.k; pick(); });
    $('keys').innerHTML = [['Drag / click', 'Select units'], ['Right-click', 'Move, attack, harvest, capture'], ['Double-click', 'Select all of that type on screen'], ['A then click', 'Attack-move'], ['S / D', 'Stop / unpack mobile HQ'], ['Shift+1 to 9', 'Save a group. 1 to 9 recalls it'], ['Arrow keys, screen edge', 'Scroll the map'], ['Middle-drag, wheel', 'Pan, zoom'], ['Q W E T', 'Sidebar tabs'], ['H / Space', 'Go to base / last alert'], ['F', 'Support power'], ['R / X', 'Repair / sell'], ['Esc', 'Cancel or pause']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
    $('kinds').innerHTML = Object.keys(KINDS).map(k => `<button id="kind-${k}" data-k="${k}">${KINDS[k].name}</button>`).join(''); $('kinds').querySelectorAll('button').forEach(b => b.onclick = () => setKind(b.dataset.k));
    pick();
  }
  function setKind(k) { if (k === opt.kind) return; const n = size(); opt.kind = k; if (size() !== n) for (const id of mapIds()) roll(id); pick(); } // another number of players needs other ground
  function pick() { for (const [id, v] of [['maps', opt.map], ['kinds', opt.kind], ['diffs', opt.diff], ['facs', opt.fac], ['cols', '' + opt.color]]) $(id).querySelectorAll('[data-k]').forEach(b => { b.classList.toggle('on', b.dataset.k === v); b.setAttribute('aria-pressed', b.dataset.k === v); }); $('side-tip').textContent = sideTip(opt.fac); $('blurb').textContent = blurb(opt.map); $('kind-tip').textContent = KINDS[opt.kind].tip; $('foe-t').textContent = size() > 2 ? 'Computers' : 'Opponent'; mapIds().forEach(thumb); $('btn-go').disabled = $('mv-go').disabled = maps[opt.map].stop.length > 0; store.set('opt', opt); }
  const sideTip = f => `${FAC[f].tip} Only they have the ${[...Object.keys(U), ...Object.keys(B)].filter(k => def(k).fac === f).map(k => def(k).name).join(', ').replace(/, ([^,]*)$/, ' and $1')}. Support power: ${POWERS[FAC[f].support].name.toLowerCase()}.`;
  function start(test) { // test: the id of a map being tried out from the editor. It leaves the saved battle alone and returns to the editor.
    const id = test ? 'my:' + test : opt.map, doc = docOf(id), kind = !test ? opt.kind : doc.bases === 4 ? (KINDS[opt.kind].n === 4 ? opt.kind : 'four') : 'duel';
    const seed = test || !MAPS[id] ? 1 + Math.floor(Math.random() * 1e6) : maps[id].m.seed; if (MAPS[id]) { roll(id); thumb(id); }
    const L = G.roster.cast(kind, [{ name: 'You', color: opt.color, fac: opt.fac }], opt.diff, opt.foe, doc ? doc.bases || 2 : KINDS[kind].n);
    const s = { map: doc || id, seed, kind, players: G.roster.settle(L) }; if (test) s.test = test; begin(s); $('p-quit').textContent = $('e-menu').textContent = test ? 'Back to editor' : 'Main menu';
  }
  function leave() { const t = setup && setup.test; if (t) G.editor.resume(t); else demo(); }

  // ---------- large map ----------
  const big = $('big'), bv = { z: 1, x: N / 2, y: N / 2, at: new Map(), pinch: 0 };
  function openMap() { Object.assign(bv, whole()); if (!$('mapview').open) $('mapview').showModal(); showMap(); }
  function showMap() {
    const e = maps[opt.map]; if (!e.large) e.large = G.preview.paint(e.m, 8, 2); // painted when first looked at
    $('mv-tabs').innerHTML = mapIds().map(k => `<button id="mv-${k}" class="${k === opt.map ? 'on' : ''}" aria-pressed="${k === opt.map}">${esc(mapName(k))}</button>`).join(''); for (const k of mapIds()) $('mv-' + k).onclick = () => { if (k === opt.map) return; opt.map = k; pick(); demo(); openMap(); $('mv-' + k).focus(); };
    $('mv-blurb').textContent = blurb(opt.map); $('mv-new').hidden = !MAPS[opt.map]; $('mv-bridge').hidden = !e.m.bridges.length; drawMap();
  }
  function drawMap() {
    const r = big.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * k), h = Math.round(r.height * k); if (!w) return; if (big.width !== w || big.height !== h) { big.width = w; big.height = h; }
    bv.z = Math.min(5, Math.max(1, bv.z)); const room = N / 2 * (1 - 1 / bv.z); for (const a of ['x', 'y']) bv[a] = Math.min(N / 2 + room, Math.max(N / 2 - room, bv[a]));
    G.preview.draw(big, maps[opt.map].large, maps[opt.map].m, bv, Object.assign(marks(maps[opt.map].m), { unit: k * Math.min(1.25, Math.max(0.75, r.width / 760)), labels: true })); big.classList.toggle('near', bv.z > 1); $('mv-fit').disabled = bv.z <= 1; $('mv-in').disabled = bv.z >= 5;
  }
  function zoomMap(f, px, py) { // keeps the point under the pointer where it is
    const r = big.getBoundingClientRect(), x = px === undefined ? 0 : px - r.left - r.width / 2, y = py === undefined ? 0 : py - r.top - r.height / 2, z = Math.min(5, Math.max(1, bv.z * f)), s = q => G.preview.scale(r.width, r.height, q);
    const a = G.preview.move(x, y, s(bv.z)), b = G.preview.move(x, y, s(z)); bv.x += a[0] - b[0]; bv.y += a[1] - b[1]; bv.z = z; drawMap();
  }
  big.addEventListener('wheel', e => { e.preventDefault(); zoomMap(Math.exp(-Math.sign(e.deltaY) * Math.min(0.25, Math.abs(e.deltaY) * 0.002 + 0.03)), e.clientX, e.clientY); }, { passive: false });
  big.addEventListener('dblclick', e => { if (bv.z > 1) { Object.assign(bv, whole()); drawMap(); } else zoomMap(2.5, e.clientX, e.clientY); });
  big.addEventListener('pointerdown', e => { try { big.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } bv.at.set(e.pointerId, { x: e.clientX, y: e.clientY }); bv.pinch = 0; });
  big.addEventListener('pointermove', e => {
    const t = bv.at.get(e.pointerId); if (!t) return; const r = big.getBoundingClientRect(), d = G.preview.move(e.clientX - t.x, e.clientY - t.y, G.preview.scale(r.width, r.height, bv.z) * bv.at.size); bv.x -= d[0]; bv.y -= d[1]; t.x = e.clientX; t.y = e.clientY;
    if (bv.at.size === 2) { const [a, b] = [...bv.at.values()], l = hyp(a.x - b.x, a.y - b.y); if (bv.pinch) zoomMap(l / bv.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); bv.pinch = l; } drawMap();
  });
  for (const t of ['pointerup', 'pointercancel']) big.addEventListener(t, e => { bv.at.delete(e.pointerId); bv.pinch = 0; });
  addEventListener('resize', () => { if ($('mapview').open) drawMap(); });
  $('mv-in').onclick = () => zoomMap(1.6); $('mv-fit').onclick = () => { Object.assign(bv, whole()); drawMap(); };
  $('mv-new').onclick = () => { roll(opt.map); thumb(opt.map); Object.assign(bv, whole()); showMap(); };
  $('mv-close').onclick = () => $('mapview').close(); $('mapview').addEventListener('click', e => { if (e.target !== $('mapview')) return; const r = $('mapview').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('mapview').close(); });
  $('mv-go').onclick = () => { $('mapview').close(); $('btn-go').click(); };
  { const c = $('mv-oil'), k = 2; c.width = c.height = 22 * k; G.preview.derrick(c.getContext('2d'), 11 * k, 12 * k, k); }
  $('btn-go').onclick = () => { G.audio.init(); G.audio.play('click'); start(); };
  $('btn-resume').onclick = () => { G.audio.init(); const s = store.get('save'); if (s) { begin(s.setup, s); $('p-quit').textContent = $('e-menu').textContent = 'Main menu'; } };

  // ---------- messages ----------
  const said = {};
  function note(t, bad) { const d = document.createElement('div'); d.textContent = t; if (bad) d.className = 'bad'; const m = $('msgs'); m.append(d); while (m.children.length > 5) m.firstChild.remove(); setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 700); }, 6000); }
  function say(t, o) { G.audio.say(t, o); }
  function every(k, ms) { const n = performance.now(); if (n - (said[k] || -1e9) < ms) return false; said[k] = n; return true; }
  const LINES = { inf: [['Yes sir.', 'Ready.', 'Infantry here.', 'Awaiting orders.'], ['Moving out.', 'On the double.', 'Yes sir.'], ['Open fire!', 'Engaging.', 'Take them down!']], veh: [['Vehicle reporting.', 'Engines hot.', 'Go ahead.'], ['Rolling.', 'On our way.', 'Moving.'], ['Target acquired.', 'Firing solution ready.', 'Guns up!']], air: [['Gunship on station.', 'Listening.'], ['Changing course.', 'Copy that.'], ['Going in hot.', 'Rockets armed.']] };
  function chat(kind) { const us = army(); if (!us.length) return; const u = us[0], c = u.type === 'engineer' && kind === 0 ? ['Engineer here.', 'Tools ready.'] : LINES[u.fly ? 'air' : u.armor === 'inf' ? 'inf' : 'veh'][kind]; if (Math.random() < 0.75) say(c[Math.random() * c.length | 0], { low: 1, unit: 1 + Object.keys(U).indexOf(u.type), pitch: u.armor === 'inf' ? 1.05 : 0.7, rate: 1.2 }); }

  const SND = { rifle: ['rifle', 0.4], mg: ['mg', 0.45], bunker: ['mg', 0.5], cannon: ['cannon', 0.55], twin: ['big', 0.6], turret: ['cannon', 0.65], howitzer: ['big', 0.9], rocket: ['rocket', 0.5], pods: ['rocket', 0.5], sam: ['rocket', 0.6], flak: ['flak', 0.45], arc: ['arc', 0.8], coil: ['arc', 0.55], lance: ['beam', 0.7], jam: ['jam', 0.5], snipe: ['snipe', 0.6], flame: ['flame', 0.4], hail: ['rocket', 0.5], skim: ['cannon', 0.5], battery: ['rocket', 0.6], bastion: ['big', 0.9] };
  function hear(e) { // loudness falls off away from the middle of the screen
    if (e.x === undefined) return [1, 0]; if (mode === 'play' && view.viewer >= 0 && !me().vis[(e.y | 0) * N + (e.x | 0)]) return [0, 0]; const dx = e.x - view.x, dy = e.y - view.z, d = hyp(dx, dy), v = Math.max(0, 1 - d / (view.dist * 1.1)) * Math.min(1, 27 / view.dist + 0.2); return [v, (dx - dy) / view.dist * 0.9];
  }
  function events() {
    for (const e of sim.ev) {
      view.event(e); if (mode !== 'play') { if (e.t === 'fire') demoSpot(e); continue; }
      const [v, pan] = hear(e), mine = e.p === ME, A = G.audio;
      switch (e.t) {
        case 'fire': { const s = SND[e.k]; if (s) A.play(s[0], s[1] * v, pan); break; }
        case 'hit': { const b = ['howitzer', 'barrage', 'bomb', 'bastion'].includes(e.k); A.play(b ? 'boom' : 'hit', (b ? 0.7 : 0.4) * v, pan); } break;
        case 'die': A.play(U[e.type].armor === 'inf' ? 'die' : 'boom', 0.8 * v, pan); if (mine && e.type === 'harvester') { note('Harvester lost', 1); say('Harvester lost.'); } break;
        case 'bdie': A.play('bigboom', Math.max(0.3, v), pan); if (mine) { note(`${B[e.type].name} destroyed`, 1); if (every('bdie', 4000)) say('Structure lost.'); } else if (e.p >= 0) note(`${whose(e.p)} ${B[e.type].name.toLowerCase()} destroyed`, sim.ally(ME, e.p)); break;
        case 'ready': if (mine) { A.play('ready', 0.7); say('Construction complete.'); note(`${B[e.type].name} ready to place`); } break;
        case 'built': if (mine) drawGrid(); break;
        case 'unit': if (mine) { A.play('ready', 0.4); if (every('unit', 5000)) say('Unit ready.', { low: 1 }); } break;
        case 'place': if (mine && !e.instant) A.play('place', 0.9); break;
        case 'deny': if (mine) { A.play('deny', 0.7); note(e.why === 'deploy' ? 'Not enough room to unpack here' : e.why === 'power' ? 'Pick a place you can see' : 'Cannot build there', 1); } break;
        case 'low': if (mine) { note('Low power. Build a power plant.', 1); if (every('low', 15000)) say('Low power.'); } break;
        case 'attacked': if (mine) { const base = !e.unit || e.type === 'harvester'; if (base) { alertAt = { x: e.x, y: e.y, t: performance.now() }; if (every('att', 22000)) { A.play('alert', 0.6); const h = e.type === 'harvester'; note(h ? 'Harvester under attack (Space to look)' : 'Our base is under attack (Space to look)', 1); say(h ? 'Harvester under attack.' : 'Our base is under attack.'); } } } break;
        case 'capture': if (mine) { note(`${B[e.type].name} captured`); say('Building captured.'); drawGrid(); } else if (e.old === ME) { note(`Enemy captured our ${B[e.type].name.toLowerCase()}`, 1); say('Building lost to the enemy.'); } break;
        case 'fixed': if (mine) { A.play('ready', 0.6); note('Repairs complete'); } break;
        case 'rank': if (mine) { A.play('ready', 0.6); if (every('rank', 8000)) say('Unit promoted.'); } break;
        case 'sell': if (mine) A.play('sell', 0.8); break;
        case 'tech': if (mine) { A.play('ready', 0.7); note(`${X[e.type].name} researched. ${X[e.type].tip}`); say('Research complete.'); drawGrid(); } break;
        case 'powerready': if (mine) { const n = POWERS[FAC[me().fac].support].name; note(`${n} ready (F)`); say(`${n} ready.`); } break;
        case 'power': A.play(e.k === 'pulse' ? 'jam' : e.k === 'barrage' ? 'launch' : 'place', mine ? 0.9 : Math.max(0.3, v), pan); if (mine) say({ barrage: 'Barrage on the way.', paras: 'Paratroops dropping.', pulse: 'Pulse released.' }[e.k]); else if (sim.ally(ME, e.p)) break; else if (v > 0 || (e.k === 'barrage' && sim.blds.some(b => b.p === ME && hyp(b.x - e.x, b.y - e.y) < 6))) { alertAt = { x: e.x, y: e.y, t: performance.now() }; note({ barrage: 'Enemy barrage incoming (Space to look)', paras: 'Enemy paratroops (Space to look)', pulse: 'Enemy pulse. Machines frozen.' }[e.k], 1); A.play('alert', 0.6); } break;
        case 'launch': A.play('launch', 1); if (mine) say('Missile launched.', { top: 1 }); else if (sim.ally(ME, e.p)) note('Your ally has launched a missile'); else { alertAt = { x: e.tx, y: e.ty, t: performance.now() }; A.play('alert', 0.8); note(`${whose(e.p)} missile launched`, 1); say('Warning. Enemy missile launched.', { top: 1 }); } break;
        case 'nuke': A.play('nuke', Math.max(0.55, v), pan); break;
        case 'superready': if (mine) { note('Missile ready'); say('Missile ready.'); } else if (sim.foe(ME, e.p)) { note(`${whose(e.p)} missile is ready`, 1); say('Warning. Enemy missile ready.'); } break;
        case 'defeat': if (sim.over || !many()) break; if (mine) fallen(); else { note(`${sim.players[e.p].name} is out of the battle`, sim.ally(ME, e.p)); } break;
        case 'over': finish(e); break;
      }
    }
    sim.ev.length = 0;
  }
  function fallen() { // we are out, but the battle goes on
    out = true; act = null; sel.clear(); info(); if (mates().some(p => p.alive)) { note('Your forces are gone. Your ally fights on.', 1); say('Our forces have been defeated. Our ally fights on.', { top: 1 }); return; }
    view.viewer = -1; finish({ winner: -1, tick: sim.tick }); // nothing left to spy for, so the whole map opens up
  }
  function finish(o) {
    if (out && !sim.over && watching) return; if (!setup.test && !net) store.del('save'); const win = o.winner >= 0 && sim.ally(ME, o.winner), on = () => !sim.over; setTimeout(() => {
      const d = $('end'); if (mode !== 'play' && !(mode === 'done' && d.open)) return; mode = 'done'; const a = sim.players, L = [a[ME], ...a.filter(p => p.id !== ME)]; d.className = win ? '' : 'lost'; d.querySelector('h2').textContent = win ? 'Victory' : 'Defeat';
      const with_ = many() ? KINDS[G.roster.kindOf(setup.kind)].name + (sim.over && !win && o.winner >= 0 ? `, won by ${list(a.filter(p => sim.ally(o.winner, p.id)).map(p => p.name))}` : '') : net ? 'against ' + a[1 - ME].name : DIFF[setup.players[1].ai].name.toLowerCase() + ' opponent';
      d.querySelector('p').textContent = `${nameOf(setup.map)}, ${with_}, ${clock(o.tick)}`; $('e-watch').hidden = !on(); $('e-again').hidden = !!net && on(); $('e-menu').textContent = net && on() ? 'Leave battle' : setup.test ? 'Back to editor' : 'Main menu';
      const T = d.querySelector('table'); T.innerHTML = '<tr><th></th>' + L.map(() => '<th></th>').join('') + '</tr>' + [['Units built', 'built'], ['Units destroyed', 'killed'], ['Buildings destroyed', 'razed'], ['Losses', 'lost'], ['Credits earned', 'mined']].map(r => `<tr><td>${r[0]}</td>${L.map(p => `<td>${p.stat[r[1]].toLocaleString()}</td>`).join('')}</tr>`).join('');
      L.forEach((p, i) => { const h = T.querySelectorAll('th')[i + 1]; h.textContent = !i ? 'You' : many() || net ? p.name.replace(/ computer$/, '') : 'Computer'; if (many()) h.style.borderBottom = `4px solid ${hex(p.color)}`; });
      if (!d.open) { d.showModal(); say(win ? 'Victory. Outstanding work, commander.' : 'Our forces have been defeated.', { top: 1 }); }
    }, 2600);
  }
  $('e-watch').onclick = () => { $('end').close(); mode = 'play'; watching = true; note('Watching. The menu takes you out.'); };
  $('e-again').onclick = () => { $('end').close(); if (net) G.online.again(); else start(setup.test); }; $('e-menu').onclick = () => { $('end').close(); if (net) G.online.leave(); leave(); };

  // ---------- sidebar ----------
  function drawTabs() { $('tabs').innerHTML = TABS.map(t => `<button id="tab-${t[0]}" role="tab" title="${t[1]}" aria-label="${t[1]}"><svg viewBox="0 0 24 24"><path d="${t[2]}"/></svg></button>`).join(''); TABS.forEach(t => $('tab-' + t[0]).onclick = () => { tab = t[0]; G.audio.play('click', 0.5); drawGrid(); }); }
  function drawGrid() {
    const g = $('grid'); g.innerHTML = itemsOf(tab).map(k => `<button class="item" id="it-${k}" data-k="${k}"><img src="${art[k] || ''}" alt=""><span class="clk"></span><span class="n"></span><em></em><b>${def(k).name}</b><span class="x" hidden title="Cancel">×</span></button>`).join('');
    TABS.forEach(t => $('tab-' + t[0]).classList.toggle('on', t[0] === tab));
    g.querySelectorAll('.item').forEach(b => {
      const k = b.dataset.k; b.onclick = e => { if (e.target.className === 'x') cancelItem(k); else clickItem(k, e.shiftKey ? 5 : 1); b.blur(); }; b.oncontextmenu = e => { e.preventDefault(); cancelItem(k); };
      b.onpointerenter = e => { if (e.pointerType === 'mouse') tip(k, b); }; b.onpointerleave = () => { $('tip').hidden = true; };
    }); items();
  }
  function tip(k, el) {
    const d = def(k), t = $('tip'), need = d.req.filter(r => !sim.has(ME, r)).map(r => B[r].name.toLowerCase()); t.textContent = ''; const add = (tag, tx, c) => { const n = document.createElement(tag); n.textContent = tx; if (c) n.className = c; t.append(n); };
    add('b', d.name); add('span', `$${d.cost}` + (d.power ? `, ${d.power > 0 ? '+' : ''}${d.power} power` : '') + `, ${d.time}s`); add('p', d.tip); if (need.length) add('p', 'Needs ' + need.join(' and '), 'need'); t.hidden = false; const r = el.getBoundingClientRect(); t.style.right = innerWidth - r.left + 10 + 'px'; t.style.left = 'auto'; t.style.top = Math.min(r.top, innerHeight - t.offsetHeight - 10) + 'px';
  }
  function clickItem(k, n) {
    const d = def(k), P = me(); G.audio.init(); if (X[k]) { if (P.q.up) { G.audio.play('deny', 0.6); note(`Still researching ${X[P.q.up.type].name.toLowerCase()}`, 1); return; } cmd({ t: 'build', type: k }); G.audio.play('click'); say('Researching.', { low: 1 }); return; }
    if (B[k]) { const q = P.q[d.q]; if (q && q.type === k) { if (q.ready) { act = { t: 'place', type: k }; G.audio.play('click'); } return; } if (q) { G.audio.play('deny', 0.6); note(`Still busy with ${B[q.type].name.toLowerCase()}`, 1); return; } }
    if (!sim.allowed(ME, k)) { G.audio.play('deny', 0.6); const need = d.req.filter(r => !sim.has(ME, r)).map(r => B[r].name.toLowerCase()); if (need.length) note(`${d.name} needs ${need.join(' and ')}`, 1); return; }
    G.audio.play('click'); for (let i = 0; i < (U[k] ? n : 1); i++) cmd({ t: 'build', type: k }); if (every('bld', 1500)) say(B[k] ? 'Building.' : 'Training.', { low: 1 });
  }
  function cancelItem(k) { if (act && act.type === k) act = null; cmd({ t: 'cancel', type: k }); G.audio.play('click', 0.6); }
  function items() {
    if (mode !== 'play') return; const P = me();
    for (const el of $('grid').children) {
      const k = el.dataset.k, d = def(k), q = P.q[d.q]; let it = null, n = 0; if (!U[k]) { if (q && q.type === k) it = q; } else { n = q.filter(i => i.type === k).length; if (q[0] && q[0].type === k) it = q[0]; }
      const ok = sim.allowed(ME, k), other = !U[k] && q && q.type !== k; el.classList.toggle('no', !it && !n && (!ok || !!other)); el.classList.toggle('busy', !!it); el.classList.toggle('ready', !!(it && it.ready));
      const [, clk, nn, em, , x] = el.children, p = it ? it.prog * 360 : 0; clk.style.background = it && !it.ready ? `conic-gradient(transparent ${p}deg, #0c1211b8 ${p}deg)` : ''; nn.textContent = n > 1 ? n : ''; em.textContent = it ? (it.ready ? 'Ready' : it.wait ? 'No funds' : Math.floor(it.prog * 100) + '%') : ''; x.hidden = !it && !n;
      if (it && it.wait && every('funds', 25000)) { say('Insufficient funds.'); note('Insufficient funds', 1); }
    }
    for (const t of TABS) { const has = t[0] === 'veh' ? P.q.veh.length + P.q.air.length : t[0] === 'inf' ? P.q.inf.length : P.q[t[0]] && P.q[t[0]].ready; $('tab-' + t[0]).classList.toggle('hot', !!has && t[0] !== tab); }
  }
  let shownCash = 0;
  function sidebar() {
    const P = me(); shownCash = Math.abs(P.credits - shownCash) < 12 ? P.credits : Math.round(shownCash + (P.credits - shownCash) * 0.35); $('cash').textContent = shownCash.toLocaleString();
    const w = $('pow'), r = P.supply ? P.drain / P.supply : P.drain ? 2 : 0; w.className = r > 1 ? 'low' : r > 0.85 ? 'mid' : ''; w.firstChild.style.width = Math.min(1, r) * 100 + '%'; w.lastChild.textContent = `Power ${P.drain} of ${P.supply}` + (r > 1 ? ', low' : '');
    items(); $('btn-fix').classList.toggle('on', !!act && act.t === 'repair'); $('btn-sell').classList.toggle('on', !!act && act.t === 'sell');
    const s = $('super'), has = sim.has(ME, 'silo'); s.hidden = !has; if (has) { const full = SUPER_TIME * TPS, go = P.sup >= full; s.className = go ? 'go' : ''; s.textContent = go ? (act && act.t === 'super' ? 'Pick a target' : 'Launch missile') : P.low ? 'Missile paused, low power' : `Missile in ${clock(full - P.sup)}`; }
    const sp = $('support'), pd = POWERS[FAC[P.fac].support], full = pd.time * TPS, rad = sim.has(ME, 'radar'); sp.hidden = !rad; if (rad) { const go = P.radar && P.pw >= full, on = act && act.t === 'power', tx = go ? (on ? 'Pick a target' : pd.name + ' ready') : P.radar ? `${pd.name} in ${clock(full - P.pw)}` : `${pd.name} paused, low power`; sp.className = go ? 'go' : ''; sp.title = pd.tip; if (sp.textContent !== tx) sp.textContent = tx; }
    minimap(); if (sel.size) infoStats();
  }
  $('super').onclick = () => { if (me().sup >= SUPER_TIME * TPS) { act = act && act.t === 'super' ? null : { t: 'super' }; G.audio.play('click'); } };
  function aimSupport() { const P = me(); if (P.radar && P.pw >= POWERS[FAC[P.fac].support].time * TPS) { act = act && act.t === 'power' ? null : { t: 'power' }; G.audio.play('click'); } }
  $('support').onclick = aimSupport;
  $('btn-fix').onclick = () => toggle('repair'); $('btn-sell').onclick = () => toggle('sell'); function toggle(t) { act = act && act.t === t ? null : { t }; G.audio.play('click', 0.6); }

  const mm = document.createElement('canvas'); mm.width = mm.height = N; const mx = mm.getContext('2d'); let mimg = null, mbase = null, mkey = '';
  function minimap() { // same diamond orientation as the battlefield view
    const P = me(), all = view.viewer < 0; $('static').hidden = P.radar || all; if (!P.radar && !all) { $('static').textContent = sim.count(ME, 'radar') ? 'Radar offline, not enough power' : 'Build a radar station to see the map'; return; }
    const w = mini.width, h = mini.height; if (!mimg) { mimg = mx.createImageData(N, N); mbase = new Uint8ClampedArray(N * N * 4); }
    const key = setup.seed + ':' + sim.oreVer; if (key !== mkey) { mkey = key; paintMap(mbase, sim.map, sim.ore, G.THEMES[sim.map.theme]); }
    const d = mimg.data; for (let i = 0; i < N * N; i++) { const k = all || P.vis[i] ? 1 : P.expl[i] ? 0.55 : 0, j = i * 4; d[j] = k ? mbase[j] * k : 24; d[j + 1] = k ? mbase[j + 1] * k : 31; d[j + 2] = k ? mbase[j + 2] * k : 30; d[j + 3] = 255; } mx.putImageData(mimg, 0, 0);
    const col = p => p < 0 ? '#d8d2bd' : '#' + COLORS[sim.players[p].color].hex.toString(16).padStart(6, '0'), bright = p => p === ME ? '#fff' : col(p);
    for (const b of sim.blds) if (view.seen(b)) { mx.fillStyle = col(b.p); mx.fillRect(b.cx, b.cy, b.w, b.h); } for (const u of sim.units) if (view.seen(u)) { mx.fillStyle = bright(u.p); mx.fillRect(u.x - 1.1, u.y - 1.1, 2.2, 2.2); }
    const kx = w / (2 * N), ky = h / (2 * N); mc.setTransform(1, 0, 0, 1, 0, 0); mc.fillStyle = '#070a0a'; mc.fillRect(0, 0, w, h); mc.setTransform(kx, ky, -kx, ky, w / 2, 0); mc.imageSmoothingEnabled = true; mc.drawImage(mm, 0, 0);
    const cs = [[0, 0], [view.w - (body.className ? 0 : side()), 0], [view.w - side(), view.h], [0, view.h]].map(c => view.ground(c[0], c[1])); if (cs.every(Boolean)) { mc.strokeStyle = '#fff'; mc.lineWidth = 1.6; mc.beginPath(); cs.forEach((c, i) => i ? mc.lineTo(c.x, c.y) : mc.moveTo(c.x, c.y)); mc.closePath(); mc.stroke(); }
    if (alertAt) { const t = (performance.now() - alertAt.t) / 1000; if (t < 5) { mc.strokeStyle = '#ff5a40'; mc.lineWidth = 2; mc.beginPath(); mc.arc(alertAt.x, alertAt.y, 3 + (t * 14) % 14, 0, 7); mc.stroke(); } }
  }
  const miniAt = e => { const r = mini.getBoundingClientRect(), a = (e.clientX - r.left - r.width / 2) / (r.width / (2 * N)), b = (e.clientY - r.top) / (r.height / (2 * N)); return { x: Math.min(N - 1, Math.max(1, (a + b) / 2)), y: Math.min(N - 1, Math.max(1, (b - a) / 2)) }; };
  mini.addEventListener('pointerdown', e => { if (!me().radar && view.viewer >= 0) return; const p = miniAt(e); if (act && act.t === 'super') { fireSuper(p); return; } if (act && act.t === 'power') { fireSupport(p); return; } if (e.button === 2) { const u = army(); if (u.length) order(p, null); return; } mini.setPointerCapture(e.pointerId); view.look(p.x, p.y); mouse.mini = true; });
  mini.addEventListener('pointermove', e => { if (mouse.mini) { const p = miniAt(e); view.look(p.x, p.y); } }); mini.addEventListener('pointerup', () => { mouse.mini = false; });

  // ---------- selection panel ----------
  function info() {
    const el = $('info'), L = chosen(); if (!L.length) { el.hidden = true; return; } el.hidden = false; const mine = L[0].p === ME, us = L.filter(e => e.unit), c = {}; for (const e of L) c[e.type] = (c[e.type] || 0) + 1; const nm = k => (U[k] || B[k]).name;
    const title = L.length === 1 ? nm(L[0].type) : `${L.length} units`; const kinds = L.length > 1 ? Object.keys(c).map(k => `${c[k]} ${c[k] > 1 ? plural(nm(k).toLowerCase()) : nm(k).toLowerCase()}`).join(', ') : '';
    el.innerHTML = '<h3></h3><p></p><div class="row"></div>'; el.children[0].textContent = title; el.children[1].textContent = kinds; const row = el.children[2]; const btn = (t, k, f, id) => { const b = document.createElement('button'); b.textContent = t; b.id = id; if (k) { const q = document.createElement('kbd'); q.textContent = k; b.append(q); } b.onclick = () => { f(); b.blur(); }; row.append(b); };
    if (!mine) return; if (us.length) { if (us.some(u => u.w)) btn('Attack-move', 'A', () => { act = { t: 'amove' }; }, 'c-am'); btn('Stop', 'S', stop, 'c-stop'); if (us.some(u => u.type === 'mcv')) btn('Unpack', 'D', deploy, 'c-dep'); if (touchy) btn('Deselect', '', () => { sel.clear(); info(); }, 'c-none'); }
    else { const b = L[0]; btn('Repair', '', () => cmd({ t: 'repair', id: b.id }), 'c-fix'); btn('Sell', '', () => cmd({ t: 'sell', id: b.id }), 'c-sell'); if (['barracks', 'factory', 'airpad'].includes(b.type)) btn('Make primary', '', () => { cmd({ t: 'primary', id: b.id }); note(`Primary ${B[b.type].name.toLowerCase()} set`); }, 'c-pri'); }
    infoStats();
  }
  function infoStats() {
    const L = chosen(); if (L.length !== sel.size) { for (const i of [...sel]) if (!sim.get(i)) sel.delete(i); info(); return; } if (L.length !== 1) return; const e = L[0], p = $('info').children[1]; if (!p) return; let t = `${Math.ceil(Math.max(0, e.hp))} / ${e.max} health`; if (e.rank) t += e.rank > 1 ? ', elite' : ', veteran'; if (e.type === 'harvester' && e.p === ME) t += `, carrying $${e.cargo}`; if (e.ammo !== undefined && U[e.type] && U[e.type].ammo && e.p === ME) t += e.rearm ? ', rearming' : `, ${e.ammo} bombs left`; if (e.stun > sim.tick) t += ', frozen'; if (e.type === 'derrick') t += e.p < 0 ? '. Capture it with an engineer' : ', $10 a second'; if (!e.unit && e.p === ME && ['barracks', 'factory', 'airpad'].includes(e.type)) t += '. Right-click to set a rally point'; if (e.fix) t += ', repairing'; if (many() && e.p >= 0 && e.p !== ME) t = `${sim.ally(ME, e.p) ? 'Your ally' : 'Enemy'}, ${sim.players[e.p].name}. ` + t; p.textContent = t;
  }
  const plural = s => /man$/.test(s) ? s.slice(0, -2) + 'en' : s + 's';
  const stop = () => { const u = army(); if (u.length) { cmd({ t: 'stop', ids: u.map(e => e.id) }); G.audio.play('order', 0.6); } }, deploy = () => { const u = army().filter(e => e.type === 'mcv'); if (u.length) cmd({ t: 'deploy', ids: u.map(e => e.id) }); };

  // ---------- orders ----------
  function meaning(e) { // what a click on e would do with the current selection
    const us = army(); if (!us.length) return null;
    if (e && !sim.ally(ME, e.p)) { if (!e.unit && us.some(u => u.type === 'engineer')) return 'enter'; if (e.p >= 0 && us.some(u => u.w && sim.canHit(W[u.w], e))) return 'attack'; }
    if (e && sim.ally(ME, e.p) && !e.unit) { if (e.p === ME && e.type === 'refinery' && us.some(u => u.type === 'harvester')) return 'dock'; if (e.hp < e.max && us.some(u => u.type === 'engineer')) return 'enter'; }
    return 'move';
  }
  function order(g, e, force) {
    const us = army(), ids = us.map(u => u.id), m = force || meaning(e); if (!us.length) return; let kind = 1;
    if (m === 'amove') { cmd({ t: 'amove', ids, x: g.x, y: g.y }); view.order(g.x, g.y, 'attack'); kind = 2; }
    else if (m === 'attack') { cmd({ t: 'attack', ids, id: e.id }); view.order(e.x, e.y, 'attack'); kind = 2; }
    else if (m === 'enter') { cmd({ t: 'enter', ids, id: e.id }); const o = us.filter(u => u.w); if (o.length && sim.foe(ME, e.p)) cmd({ t: 'attack', ids: o.map(u => u.id), id: e.id }); view.order(e.x, e.y, 'use'); }
    else if (m === 'dock') { cmd({ t: 'dock', ids, id: e.id }); view.order(e.x, e.y, 'use'); }
    else { const c = (g.y | 0) * N + (g.x | 0), h = us.filter(u => u.type === 'harvester'), o = us.filter(u => u.type !== 'harvester'); if (h.length && sim.ore[c] >= 50 && me().expl[c]) { cmd({ t: 'harvest', ids: h.map(u => u.id), cell: c }); if (o.length) cmd({ t: 'move', ids: o.map(u => u.id), x: g.x, y: g.y }); view.order(g.x, g.y, 'use'); } else { cmd({ t: 'move', ids, x: g.x, y: g.y }); view.order(g.x, g.y); } }
    G.audio.play('order', 0.7); chat(kind);
  }
  function fireSuper(g) { cmd({ t: 'super', x: g.x, y: g.y }); act = null; view.aim = null; }
  function fireSupport(g) { if (!sim.canSupport(me(), g.x, g.y)) { G.audio.play('deny', 0.6); if (every('cant', 1200)) note(me().fac === 'coast' ? 'Unexplored ground' : 'Pick a place you can see now', 1); return; } cmd({ t: 'power', x: g.x, y: g.y }); act = null; view.aim = null; }
  function spot(type, g) { const d = B[type]; return { x: Math.round(g.x - d.w / 2), y: Math.round(g.y - d.h / 2) }; }
  function choose(list, add) { if (!add) sel.clear(); for (const e of list) sel.add(e.id); info(); if (list.length && list[0].p === ME && list[0].unit) { G.audio.play('click', 0.35); chat(0); } }

  function leftClick(px, py, add, dbl) {
    const g = view.ground(px, py), e = view.pick(px, py); if (!g) return;
    if (act) {
      if (act.t === 'place') { const s = spot(act.type, g); if (sim.canPlace(ME, act.type, s.x, s.y)) { cmd({ t: 'place', type: act.type, x: s.x, y: s.y }); act = null; } else { G.audio.play('deny', 0.6); if (every('cant', 1200)) note(me().expl[(g.y | 0) * N + (g.x | 0)] ? 'Cannot build there. Stay on clear ground near your base.' : 'Unexplored ground', 1); } return; }
      if (act.t === 'super') { fireSuper(g); return; } if (act.t === 'power') { fireSupport(g); return; } if (act.t === 'amove') { act = null; order(g, null, 'amove'); return; }
      if (e && !e.unit && e.p === ME) { cmd({ t: act.t, id: e.id }); if (act.t === 'repair') G.audio.play('click'); } return;
    }
    if (opt.classic && !add && army().length && !(e && e.p === ME && meaning(e) === 'move')) { order(g, e); return; }
    if (dbl && e && e.unit && e.p === ME) { choose(sim.units.filter(u => u.p === ME && u.type === e.type && onScreen(u)), add); return; }
    if (!e) { if (!add) { sel.clear(); info(); } return; } if (add && sel.has(e.id)) { sel.delete(e.id); info(); return; } if (add && (!e.unit || e.p !== ME)) return; if (add) for (const o of chosen()) if (!o.unit || o.p !== ME) sel.delete(o.id); choose([e], add);
  }
  function rightClick(px, py) {
    if (act) { act = null; return; } const g = view.ground(px, py), e = view.pick(px, py); if (!g) return; if (opt.classic) { sel.clear(); info(); return; }
    if (army().length) { order(g, e); return; } const b = chosen()[0]; if (b && !b.unit && b.p === ME && ['barracks', 'factory', 'airpad'].includes(b.type)) { cmd({ t: 'rally', ids: [b.id], x: g.x, y: g.y }); view.order(g.x, g.y); G.audio.play('order', 0.6); }
  }
  const onScreen = u => { const p = view.project(u.x, 0.3, u.y); return p.x > 0 && p.y > 0 && p.x < view.w - side() && p.y < view.h; };
  function boxSelect(a, b, add) { const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y); let L = sim.units.filter(u => { if (u.p !== ME || u.dead) return false; const p = view.project(u.x, view.floor(u, u.x, u.y) + view.alt(u) + 0.25, u.y); return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; }); if (L.some(u => u.w)) L = L.filter(u => u.w); if (add) for (const o of chosen()) if (!o.unit || o.p !== ME) sel.delete(o.id); choose(L, add); }

  // ---------- mouse and touch ----------
  const cv = $('view'); let lastTap = 0, touchy = false; const touches = new Map(); let pinch = 0;
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true; } });
  document.addEventListener('pointerleave', () => { mouse.in = false; }); addEventListener('blur', () => { mouse.in = false; for (const k in keys) keys[k] = false; });
  const live = () => mode === 'play' && !paused;
  cv.addEventListener('pointerdown', e => {
    if (!live()) return; G.audio.init(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ }
    if (e.pointerType === 'touch') { touchy = true; touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }); mouse.x = e.clientX; mouse.y = e.clientY; pinch = 0; return; }
    if (e.button === 0) mouse.drag = { x: e.clientX, y: e.clientY, b: 0 }; else if (e.button === 1) { mouse.drag = { x: e.clientX, y: e.clientY, b: 1 }; e.preventDefault(); } else if (e.button === 2) mouse.drag = { x: e.clientX, y: e.clientY, b: 2 };
  });
  cv.addEventListener('pointermove', e => {
    if (!live()) return; const unit = () => view.dist * 2 * Math.tan(view.cam.fov * Math.PI / 360) / view.h;
    if (e.pointerType === 'touch') {
      const t = touches.get(e.pointerId); if (!t) return; const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY; mouse.x = t.x; mouse.y = t.y; if (hyp(t.x - t.sx, t.y - t.sy) > 9) t.moved = true;
      if (touches.size === 2) { const [a, b] = [...touches.values()], d = hyp(a.x - b.x, a.y - b.y); if (pinch) view.tdist = Math.min(G.View.MAX, Math.max(G.View.MIN, view.tdist * pinch / d)); pinch = d; a.moved = b.moved = true; return; }
      if (!t.moved) return; if (act && act.t === 'box') { mouse.drag = { x: t.sx, y: t.sy, b: 0 }; return; } if (act && act.t === 'place') return; const k = unit(); view.pan(-dx * k, -dy * k / Math.sin(view.pitch)); return;
    }
    if (mouse.drag && mouse.drag.b === 1) { const k = unit(); view.pan((mouse.drag.x - e.clientX) * k, (mouse.drag.y - e.clientY) * k / Math.sin(view.pitch)); mouse.drag.x = e.clientX; mouse.drag.y = e.clientY; }
  });
  cv.addEventListener('pointerup', e => {
    if (e.pointerType === 'touch') { const t = touches.get(e.pointerId); touches.delete(e.pointerId); if (!t || !live()) return; if (act && act.t === 'box') { if (mouse.drag) boxSelect(mouse.drag, t); mouse.drag = null; act = null; return; } if (act && act.t === 'place') { leftClick(t.x, t.y); return; } if (!t.moved) tap(t.x, t.y); return; }
    const d = mouse.drag; mouse.drag = null; if (!d || !live()) return; const moved = hyp(e.clientX - d.x, e.clientY - d.y) > 6;
    if (d.b === 0) { if (moved && !act) boxSelect(d, { x: e.clientX, y: e.clientY }, e.shiftKey); else { const n = performance.now(); leftClick(e.clientX, e.clientY, e.shiftKey, n - lastTap < 320); lastTap = n; } } else if (d.b === 2) rightClick(e.clientX, e.clientY);
  });
  cv.addEventListener('pointercancel', e => { touches.delete(e.pointerId); mouse.drag = null; });
  function tap(x, y) { const e = view.pick(x, y), n = performance.now(), dbl = n - lastTap < 350; lastTap = n; if (act || !army().length || (e && e.p === ME && meaning(e) === 'move')) { leftClick(x, y, false, dbl); if (!e && !act && !army().length) { sel.clear(); info(); } } else order(view.ground(x, y), e); }
  addEventListener('wheel', e => { if (!live() || e.target !== cv) return; view.tdist = Math.min(G.View.MAX, Math.max(G.View.MIN, view.tdist * Math.exp(Math.sign(e.deltaY) * Math.min(0.14, Math.abs(e.deltaY) * 0.0016 + 0.03)))); }, { passive: true });

  addEventListener('keydown', e => {
    if (mode !== 'play' && mode !== 'look' || (e.target.tagName === 'INPUT' && e.target.type !== 'range')) return; const k = e.key.toLowerCase(), code = e.code; if (/^arrow/.test(k)) { keys[k] = true; e.preventDefault(); return; } if (mode === 'look') { if (k === 'escape') G.editor.back(); return; }
    if (k === 'escape') { e.preventDefault(); if ($('pause').open) unpause(); else if (act) act = null; else if (sel.size) { sel.clear(); info(); } else pause(); return; } if ($('pause').open || e.repeat) return;
    const d = /^Digit([1-9])$/.exec(code); if (d) { const n = d[1]; if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) { groups[n] = army().map(u => u.id); note(`Group ${n} set`); e.preventDefault(); } else if (groups[n]) { const L = groups[n].map(i => sim.get(i)).filter(Boolean); if (!L.length) return; const same = L.every(u => sel.has(u.id)) && sel.size === L.length; choose(L); if (same) view.look(L.reduce((a, u) => a + u.x, 0) / L.length, L.reduce((a, u) => a + u.y, 0) / L.length); } return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const f = { a: () => { if (army().some(u => u.w)) act = { t: 'amove' }; }, s: stop, d: deploy, f: aimSupport, r: () => toggle('repair'), x: () => toggle('sell'), q: () => { tab = 'bld'; drawGrid(); }, w: () => { tab = 'def'; drawGrid(); }, e: () => { tab = 'inf'; drawGrid(); }, t: () => { tab = 'veh'; drawGrid(); }, h: () => { const b = sim.blds.find(q => q.p === ME && q.type === 'hq') || sim.blds.find(q => q.p === ME); if (b) view.look(b.x, b.y); }, ' ': () => { if (alertAt) view.look(alertAt.x, alertAt.y); }, p: pause }[k]; if (f) { f(); e.preventDefault(); }
  });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

  // ---------- pause and options ----------
  function pause() { // online, the menu opens but the battle goes on
    if (mode !== 'play' || $('pause').open) return; paused = !net; save(); options(); $('pause').querySelector('h2').textContent = net ? 'Menu' : 'Paused'; $('pause').querySelector('.note').textContent = net ? 'The battle carries on while this is open. ' + (out ? 'You can leave without changing it.' : many() ? 'Leaving destroys your forces.' : 'Leaving gives your friend the win.') : 'Your battle saves itself in this browser every few seconds.'; $('p-hold').hidden = !net; $('p-hold').textContent = many() ? 'Pause for everyone' : 'Pause for both'; $('p-quit').textContent = net ? (out ? 'Leave battle' : 'Surrender') : setup.test ? 'Back to editor' : 'Main menu'; $('pause').showModal(); }
  function unpause() { paused = false; $('pause').close(); prev = performance.now(); }
  $('btn-menu').onclick = pause; $('p-go').onclick = unpause; $('pause').addEventListener('cancel', e => { e.preventDefault(); unpause(); }); $('p-quit').onclick = () => { if (net) { if (!out) cmd({ t: 'resign' }); G.online.leave(); } save(); unpause(); leave(); }; $('p-hold').onclick = () => { unpause(); if (net) net.say({ t: 'pause', on: true }); }; $('p-full').onclick = () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => note('Full screen is not available here', 1)); };
  function options() {
    const rows = [net ? null : ['Game speed', 'speed', [[0.7, 'Slow'], [1, 'Normal'], [1.5, 'Fast']]], ['Orders', 'classic', [[false, 'Right-click'], [true, 'Classic left-click']]], ['Graphics', 'gfx', [['auto', 'Auto'], ['high', 'High'], ['low', 'Low']]], ['Frame rate', 'fps', [[false, 'Hide'], [true, 'Show']]], ['Edge scrolling', 'edge', [[true, 'On'], [false, 'Off']]], ['Voices', 'voice', [[true, 'On'], [false, 'Off']]]].filter(Boolean);
    $('opts').innerHTML = rows.map((r, i) => `<div><span>${r[0]}</span><div class="seg">${r[2].map((o, j) => `<button id="o-${i}-${j}" class="${opt[r[1]] === o[0] ? 'on' : ''}">${o[1]}</button>`).join('')}</div></div>`).join('') + ['sound', 'music'].map(k => `<div><label for="o-${k}">${k === 'sound' ? 'Sound' : 'Music'}</label><input id="o-${k}" type="range" min="0" max="1" step="0.05" value="${opt[k]}"></div>`).join('');
    rows.forEach((r, i) => r[2].forEach((o, j) => $(`o-${i}-${j}`).onclick = () => { opt[r[1]] = o[0]; keep(); options(); })); for (const k of ['sound', 'music']) $('o-' + k).oninput = e => { opt[k] = +e.target.value; G.audio.init(); keep(); };
  } function gfx() { view.level(opt.gfx === 'low' ? 4 : 0); frames = 0; slow = 0; rose = false; wait = 900; layout(); $('fps').hidden = !opt.fps; }
  function keep() { store.set('opt', opt); if (gfxWas !== opt.gfx + opt.fps) { gfxWas = opt.gfx + opt.fps; gfx(); } G.audio.apply({ sound: opt.sound, music: opt.music, voice: opt.voice }); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else prev = performance.now(); });

  // ---------- overlay: health bars, drag box ----------
  function overlay() {
    const k = over.width / view.w; oc.setTransform(k, 0, 0, k, 0, 0); oc.clearRect(0, 0, view.w, view.h); const s = view.h / (2 * Math.tan(view.cam.fov * Math.PI / 360)) / view.dist, w = view.world, P = me();
    const bar = (x, y, wd, f, c, h = 5) => { oc.fillStyle = '#0b100fd0'; oc.fillRect(x - wd / 2 - 1, y - 1, wd + 2, h + 2); oc.fillStyle = c; oc.fillRect(x - wd / 2, y, Math.max(0, wd * f), h); }, hc = f => f > 0.6 ? '#8fdc4f' : f > 0.3 ? '#f2bd45' : '#ee4b32';
    for (const e of sim.units) { if (e.dead) continue; const on = sel.has(e.id), rank = e.rank && e.p === ME; if (!on && hover !== e.id && !rank) continue; if (!view.seen(e)) continue; const p = view.project(e.x, view.floor(e, e.x, e.y) + view.alt(e) + view.models[e.type].top, e.y); if (p.x < -40 || p.x > view.w + 40) continue; const wd = Math.max(18, e.r * 2 * s); if (on || hover === e.id) { bar(p.x, p.y - 6, wd, e.hp / e.max, hc(e.hp / e.max)); if (e.type === 'harvester' && e.p === ME) bar(p.x, p.y + 1, wd, e.cargo / G.data.LOAD, '#f2bd45', 3); } if (rank) { oc.strokeStyle = '#ffd95a'; oc.lineWidth = 2; for (let i = 0; i < e.rank; i++) { oc.beginPath(); oc.moveTo(p.x + wd / 2 - 1, p.y + 9 - i * 5); oc.lineTo(p.x + wd / 2 + 4, p.y + 5 - i * 5); oc.lineTo(p.x + wd / 2 + 9, p.y + 9 - i * 5); oc.stroke(); } } }
    for (const b of sim.blds) { const on = sel.has(b.id) || hover === b.id || (act && (act.t === 'repair' || act.t === 'sell') && b.p === ME); if (!on && !b.fix || !view.seen(b)) continue; const p = view.project(b.x, view.models[b.type].top + 0.25, b.y), wd = b.w * s * 0.9; bar(p.x, p.y - 8, wd, b.hp / b.max, hc(b.hp / b.max), 6); if (b.fix && b.p === ME) { oc.fillStyle = '#bfe0ff'; oc.font = '600 14px "Barlow Semi Condensed",sans-serif'; oc.textAlign = 'center'; oc.fillText('Repairing', p.x, p.y - 13); } if (b.prime && sel.has(b.id)) { oc.fillStyle = '#fff'; oc.font = '600 14px "Barlow Semi Condensed",sans-serif'; oc.textAlign = 'center'; oc.fillText('Primary', p.x, p.y - 13); } }
    const d = mouse.drag; if (d && d.b === 0 && (!act || act.t === 'box') && hyp(mouse.x - d.x, mouse.y - d.y) > 6) { oc.fillStyle = '#ffffff1c'; oc.strokeStyle = '#fff'; oc.lineWidth = 1.5; oc.fillRect(d.x, d.y, mouse.x - d.x, mouse.y - d.y); oc.strokeRect(d.x, d.y, mouse.x - d.x, mouse.y - d.y); } void P;
  }
  const cur = (svg, x, y, fb) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" fill="none" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`)}") ${x} ${y}, ${fb}`;
  const two = (p, c) => `<path d="${p}" stroke="#101514" stroke-width="5"/><path d="${p}" stroke="${c}" stroke-width="2.500"/>`;
  const CUR = { attack: cur(two('M16 3v8M16 21v8M3 16h8M21 16h8M16 7a9 9 0 100 18 9 9 0 000-18', '#ff5a40'), 16, 16, 'crosshair'), move: cur(two('M9 6l7 6 7-6M9 26l7-6 7 6', '#a8ee6a'), 16, 16, 'pointer'), enter: cur(two('M16 4v15M10 13l6 6 6-6M5 20v7h22v-7', '#f8cd5a'), 16, 19, 'pointer'), pick: 'pointer', no: 'not-allowed', sell: cur(two('M20 9c-2-3-9-3-9 1s10 3 10 8-8 5-11 1M16 4v24', '#f8cd5a'), 16, 16, 'pointer'), repair: cur(two('M6 26l11-11M15 9a6 6 0 018-4l-4 4 1 4 4 1 4-4a6 6 0 01-8 8', '#9fd0ff'), 6, 26, 'pointer') };
  function cursor() {
    if (!live() || touchy) return; let c = 'default'; const e = view.pick(mouse.x, mouse.y); hover = e ? e.id : null;
    if (act) { c = act.t === 'place' ? 'default' : act.t === 'super' || act.t === 'amove' || act.t === 'power' ? CUR.attack : e && !e.unit && e.p === ME ? CUR[act.t] : CUR.no; } else { const m = meaning(e); if (e && e.p === ME && (!m || m === 'move')) c = CUR.pick; else if (m) c = m === 'attack' ? CUR.attack : m === 'move' ? CUR.move : CUR.enter; else if (e) c = CUR.pick; } if (cv.style.cursor !== c) cv.style.cursor = c;
  }

  // ---------- frame ----------
  const side = () => mode === 'menu' || mode === 'look' ? 0 : $('side').offsetWidth;
  function layout() { const w = innerWidth, h = innerHeight; view.resize(w, h, true); cv.style.width = w + 'px'; cv.style.height = h + 'px'; const r = Math.min(2, devicePixelRatio || 1); over.width = w * r; over.height = h * r; over.style.width = w + 'px'; over.style.height = h + 'px'; const mw = Math.max(100, side() - 22); mini.width = mw * r; mini.height = Math.round(mw * 0.74) * r; mini.style.height = Math.round(mw * 0.74) + 'px'; // keep the point of interest in the part of the canvas you can see
    const off = mode === 'menu' ? (w > 900 ? -230 : 0) : side() / 2; view.cam.setViewOffset(w, h, off, 0, w, h); }
  addEventListener('resize', layout);
  function demoSpot(e) { if (!dspot || Math.random() < 0.02) dspot = { x: (e.x + e.tx) / 2, y: (e.y + e.ty) / 2 }; }
  function scroll(dt) {
    let x = 0, y = 0; if (keys.arrowleft) x--; if (keys.arrowright) x++; if (keys.arrowup) y--; if (keys.arrowdown) y++;
    if (opt.edge && mouse.in && !touchy && !mouse.mini && !(mouse.drag && mouse.drag.b === 1)) { const m = 8; if (mouse.x <= m) x--; if (mouse.x >= innerWidth - m) x++; if (mouse.y <= m) y--; if (mouse.y >= innerHeight - m) y++; } if (x || y) { const s = view.dist * 0.85 * dt; view.pan(x * s, y * s * 1.25); }
  }
  function catchUp(ms) { // after a reload or a dropped line, or in a hidden tab: run the turns we are behind without showing them
    const t0 = performance.now(); let end = null, fell = false; while (net.lead(sim) > 2 && performance.now() - t0 < ms) { net.step(sim); for (const e of sim.ev) if (e.t === 'over') end = e; else if (e.t === 'defeat' && e.p === ME) fell = true; sim.ev.length = 0; } if (fell && !end && !out) fallen(); if (end) finish(end);
  }
  const STILL = /[?&]still/.test(location.search); // tests step the clock themselves
  let uiT = 0;
  function frame(now) {
    if (!STILL) requestAnimationFrame(frame); const raw = Math.min(0.25, (now - prev) / 1000); prev = now; if (mode === 'load' || mode === 'edit' || !sim) return; if (mode === 'look') { scroll(raw); view.draw(1, raw); return; } let al = 1;
    if (mode === 'menu') {
      acc += raw; let n = 0; while (acc >= 1 / TPS && n++ < 4) { sim.step(); acc -= 1 / TPS; events(); } if (n >= 4) acc = 0; al = Math.min(1, acc * TPS); if (sim.over) demo();
      const t = dspot || { x: N / 2, y: N / 2 }; view.x += (t.x - view.x) * Math.min(1, raw * 0.35); view.z += (t.y - view.z) * Math.min(1, raw * 0.35);
    } else {
      if (net) {
        if (net.lead(sim) > 60) catchUp(30); $('load').hidden = net.lead(sim) <= 60; if (!$('load').hidden) { acc = 0; $('load').querySelector('i').style.width = sim.tick / (net.have * G.net.TURN) * 100 + '%'; return; }
        acc += raw * net.pace(sim); let n = 0; while (acc >= 1 / TPS && n++ < 8) { if (!net.step(sim)) { acc = 1 / TPS; break; } acc -= 1 / TPS; events(); } if (n >= 8) acc = 0; al = Math.min(1, acc * TPS); if (mode === 'play') scroll(raw);
      } else if (!paused) { acc += raw * opt.speed; let n = 0; while (acc >= 1 / TPS && n++ < 8) { sim.step(); acc -= 1 / TPS; events(); if (mode !== 'play' && mode !== 'done') break; } if (n >= 8) acc = 0; al = Math.min(1, acc * TPS); if (mode === 'play') scroll(raw); }
      view.ghost = null; view.aim = null; if (act && mode === 'play') { const g = mouse.x < innerWidth - side() || touchy ? view.ground(mouse.x, mouse.y) : null; if (g && act.t === 'place') { if (!me().q[B[act.type].q] || me().q[B[act.type].q].type !== act.type) act = null; else { const s = spot(act.type, g); view.ghost = { type: act.type, x: s.x, y: s.y, ok: sim.canPlace(ME, act.type, s.x, s.y) }; } } if (g && act && act.t === 'super') view.aim = g; if (g && act && act.t === 'power') view.aim = { x: g.x, y: g.y, r: POWERS[FAC[me().fac].support].r || 2 }; }
    }
    view.draw(al, paused ? 0 : raw);
    if (mode !== 'menu') { overlay(); if ((uiT += raw) > 0.1) { uiT = 0; sidebar(); cursor(); } if (now - lastSave > 10000) { lastSave = now; save(); } }
    // Give the machine less to draw if it is struggling, and try more again once it has been smooth for a while.
    if (raw < 0.2) {
      slow = slow * 0.95 + raw * 0.05; frames++; const lv = view.lv || 0, set = n => { view.level(n); frames = 0; slow = 0.016; layout(); };
      if (opt.gfx === 'auto') {
        if (frames > 90 && slow > 0.024 && lv < 5) { if (rose && frames < 600) wait = Math.min(wait * 3, 40000); rose = false; set(lv + 1); } // the step up was too much: wait longer before the next try
        else if (lv && frames > wait && slow < 0.0185) { rose = true; set(lv - 1); }
      }
      if (opt.fps && frames % 20 === 0) $('fps').textContent = Math.round(1 / Math.max(0.001, slow)) + ' fps, drawn at ' + Math.round(100 * view.ratio / Math.min(2, devicePixelRatio || 1)) + '%' + (view.lv ? ', detail ' + ['', 'slightly lower', 'lower', 'low', 'very low', 'lowest'][view.lv] : '');
    }
  }

  // what js/online.js needs from the page
  G.page = { opt, keep, note, kind: setKind, preview: lobbyMap, maps: () => mapIds().filter(k => !maps[k].stop.length), mapOf: id => ({ id, map: docOf(id) || id, seed: maps[id].m.seed }), get mode() { return mode; }, get sim() { return sim; }, begin: (s, link) => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); begin(s, null, link); }, menu() { demo(); pick(); }, hidden() { if ((document.hidden || performance.now() - prev > 700) && net && (mode === 'play' || (mode === 'done' && !sim.over))) catchUp(80); /* covered windows may stop drawing without saying they are hidden */ } };
  G.debug = { get net() { return net; }, get me() { return ME; }, get sim() { return sim; }, view, cmd, sel, get act() { return act; }, set act(v) { act = v; }, frame, begin, get mode() { return mode; } };
  G.editor.init({
    view, start, colors: () => G.roster.cast('four', [{ color: opt.color }]).map(p => hex(p.color)),
    changed(id) { if (id) opt.map = 'my:' + id; for (const k in maps) if (!MAPS[k]) delete maps[k]; listMaps(); pick(); },
    edit() { mode = 'edit'; body.className = 'menu'; }, leave: () => demo(), picked: () => { demo(); openMap(); },
    look(doc) { mode = 'look'; body.className = 'menu look'; sim = new G.Sim({ map: doc, seed: 1, credits: 0, players: G.roster.cast(doc.bases === 4 ? 'four' : 'duel', [{ color: opt.color }]).map(p => ({ name: '', color: p.color, ai: null })) }); view.load(sim, -1); view.look(N / 2, N / 2); view.dist = view.tdist = 40; layout(); },
  });
  keep(); menu(); G.audio.apply({ sound: opt.sound, music: opt.music, voice: opt.voice }); demo(); G.editor.arrive();
  if (!STILL) requestAnimationFrame(frame);
})(globalThis.G = globalThis.G || {});
