// The page: title screen, sidebar, mouse/keyboard/touch, and the main loop.
(function (G) {
  const { ORE, U, B, W, PLANTS, MISSILE, DRONE, LAY, CHARGE, DIFF, COLORS, TPS, VERSION, ROOM } = G.data, { N, MAPS, nameOf } = G.map, LIB = G.library, { hyp } = G.simUtil, { KINDS } = G.roster;
  const $ = id => document.getElementById(id), body = document.body; let ME = 0, net = null; // which player this page is, and the link to the other machines in an online battle
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('im.' + k)) || d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('im.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }, del(k) { try { localStorage.removeItem('im.' + k); } catch (e) { /* ignore */ } } };
  let slow = 0, frames = 0, gfxWas = '', rose = false, wait = 900;
  const opt = Object.assign({ sound: 0.7, music: 0, voice: true, edge: true, classic: false, speed: 1, gfx: 'auto', fps: false, map: 'bridges', color: 1, kind: 'duel' }, store.get('opt', {})); opt.kind = G.roster.kindOf(opt.kind); opt.truce = G.truce.minutes(opt.truce);
  opt.bots = [0, 1, 2].map(i => { const b = (opt.bots || [])[i] || { ai: opt.diff }; return { ai: DIFF[b.ai] ? b.ai : 'easy' }; }); delete opt.diff; delete opt.foe; delete opt.fac; // one entry for each computer. There used to be one setting for all of them
  const view = G.rescue.view($('view')), over = $('over'), oc = over.getContext('2d'), mini = $('mini'), mc = mini.getContext('2d');
  let sim = null, mode = 'menu', acc = 0, prev = performance.now(), paused = false, tab = 'bld', art = {}, act = null, setup = null, lastSave = 0, groups = {}, hover = null, alertAt = null;
  const sel = view.sel, mouse = { x: -1, y: -1, in: false, drag: null }, keys = {};
  const TABS = [
    ['bld', 'Buildings (Q)', 'M3 21V9l6-4v4l6-4v4l6-4v16H3zm4-3h3v-4H7v4zm6 0h3v-4h-3v4z'], ['def', 'Defences (W)', 'M12 2l8 3v6c0 5-3.4 9.300-8 11-4.600-1.700-8-6-8-11V5l8-3z'],
    ['inf', 'Infantry (E)', 'M12 2a4 4 0 014 4H8a4 4 0 014-4zM9 7h6a3 3 0 01-6 0zM6 12h12l1 5h-3v5H8v-5H5l1-5z'], ['veh', 'Vehicles and aircraft (T)', 'M9 7h7l1 3h2a3 3 0 013 3v1H2v-1a3 3 0 013-3h2l2-3zM16 8h7v1.500h-6.500zM4 15h16a2.500 2.500 0 010 5H4a2.500 2.500 0 010-5z'],
  ];
  const def = k => U[k] || B[k], queued = k => { const q = me().q[def(k).q]; return !!q && (U[k] ? q.some(i => i.type === k) : q.type === k); }, offered = k => sim.allowed(ME, k) || queued(k); // the lists hold what can be ordered now, and what is on order. The tech tree shows the rest
  const kinds = t => t === 'inf' || t === 'veh' ? Object.keys(U).filter(k => U[k].q === t || (t === 'veh' && U[k].q === 'air')) : Object.keys(B).filter(k => B[k].q === t), itemsOf = t => kinds(t).filter(offered);
  const me = () => sim.players[ME], cmd = c => net ? net.cmd(c) : sim.issue(ME, c), chosen = () => [...sel].map(i => sim.get(i)).filter(e => e && !e.dead && !e.in);
  const known = e => sim.known(ME, e); // whose something is, as far as we can tell: an enemy may be hiding in a house
  const army = () => chosen().filter(e => e.unit && e.p === ME);

  // ---------- starting and saving ----------
  function newSim(s) { return new G.Sim({ map: s.map, seed: s.seed, credits: G.data.START_CREDITS, players: s.players, truce: s.truce, room: s.room === undefined ? ROOM : s.room }); } // a setup without room is from when there was a limit
  const many = () => sim.players.length > 2, foes = () => sim.players.filter(p => sim.foe(ME, p.id)), mates = () => sim.players.filter(p => p.id !== ME && sim.ally(ME, p.id));
  const list = l => l.join(', ').replace(/, ([^,]*)$/, ' and $1'), whose = p => many() ? sim.players[p].name + "'s" : 'Enemy'; // how to speak of another player's things
  let out = false, watching = false; // our base is gone while others fight on, and whether we stayed to watch
  function begin(s, log, link) { // link: an online battle, and which seat we have
    G.ride.stop(); net = link || null; ME = net ? s.players.findIndex(p => p.seat === net.side) : 0; out = watching = false; setup = s; const old = sim; sim = newSim(s); void old;
    const go = () => { mode = 'play'; shownCash = me().credits; body.className = ''; paused = false; acc = 0; groups = {}; act = null; met = null; listed = ''; shelf(false); G.phone.awake(true); view.load(sim, ME); const hq = sim.blds.find(b => b.p === ME); if (hq) view.look(hq.x, hq.y); view.dist = view.tdist = slim() && innerWidth < innerHeight ? 34 : 27; tab = 'bld'; $('msgs').textContent = ''; $('load').hidden = true; layout(); art = view.cameos(s.players[ME].color, 144, 104); drawTabs(); drawGrid(); info(); sidebar(); };
    if (!log) { if (!s.test && !net) store.del('save'); go(); say('Establishing battlefield control. Stand by.'); note(`${nameOf(s.map)}. You against ${list(foes().map(p => many() || net ? p.name : (/^[aeiou]/i.test(p.name) ? 'an ' : 'a ') + p.name.toLowerCase()))}.`); if (mates().length) note(`Your ally is ${mates()[0].name}.`); note('Build a power plant first, then a refinery.'); if (sim.truce) note(`There is a truce for ${s.truce} minutes. Nobody can cross the white line until it is over.`); return; }
    $('load').querySelector('p').textContent = 'Restoring your battle'; $('load').hidden = false; mode = 'load'; let k = 0;
    const chunk = () => {
      const t0 = performance.now();
      while (sim.tick < log.tick && performance.now() - t0 < 30) { while (k < log.log.length && log.log[k][0] === sim.tick + 1) { sim.issue(log.log[k][1], log.log[k][2]); k++; } sim.step(); sim.ev.length = 0; }
      $('load').querySelector('i').style.width = sim.tick / log.tick * 100 + '%'; if (sim.tick < log.tick) setTimeout(chunk, 0); else { go(); if (sim.most < Infinity) cmd({ t: 'free' }); note('Battle restored.'); }
    }; chunk();
  }
  function save() { if (mode !== 'play' || sim.over || out || net || setup.test) return; store.set('save', { v: VERSION, setup, tick: sim.tick, log: sim.log, at: Date.now() }); }
  function home() { // the setup screen. Nothing is running behind it
    G.ride.stop(); G.warmap.close(); G.phone.awake(false); G.phone.show(); mode = 'menu'; net = null; ME = 0; sim = null; body.className = 'menu'; sel.clear(); act = null; layout(); resumeCard(); picture(); if (G.shelf) G.shelf.home();
  }
  const tellOf = s => `${nameOf(s.setup.map)}, ${s.setup.players.length > 2 ? KINDS[G.roster.kindOf(s.setup.kind)].name + ', ' : ''}${DIFF[s.setup.players[1].ai].name.toLowerCase()}, ${clock(s.tick)} in`;
  function battles() { const s = store.get('save'), ok = s && s.v === VERSION && s.tick > 200; return G.shelf ? G.shelf.battles(ok ? s : null) : ok ? [{ say: tellOf(s) }] : []; } // the latest first. Only js/shelf.js knows of more than one
  function resumeCard() { const L = battles(); $('resume').hidden = !L.length; $('btn-more').hidden = L.length < 2; if (L.length) { $('resume').querySelector('small').textContent = L[0].say; $('btn-more').textContent = `${L.length - 1} more`; } }
  const clock = t => `${Math.floor(t / TPS / 60)}:${String(Math.floor(t / TPS) % 60).padStart(2, '0')}`;

  // ---------- setup screen ----------
  // The layout shown is the one you will play. Each battle uses up its layout and the next one gets a fresh one.
  // Layouts are worked out when first needed: the chosen map at once, the others one by one while the page is idle.
  const maps = {}, hex = i => '#' + COLORS[i].hex.toString(16).padStart(6, '0'), size = () => KINDS[opt.kind].n;
  const fixed = /[?&]draw=(\d+)/.exec(location.search), toss = () => fixed ? +fixed[1] : G.roster.toss(); let draw = toss(); // who starts at which base, drawn again with every new layout and every battle. ?draw=0 in the address keeps it the same, for tests
  const cast = bases => G.roster.cast(opt.kind, [{ name: 'You', color: opt.color }], opt.bots, bases, draw);
  const marks = (m, L = cast(m.starts.length)) => ({ cols: G.roster.byBase(L, m.starts.length, p => hex(p.color)), names: G.roster.byBase(L, m.starts.length, p => !p.ai ? 'You' : p.team && p.team === L[0].team ? 'Ally' : 'Enemy'), lines: opt.truce ? G.truce.lines(m.starts, L) : null }); // who starts where, for a map picture
  // Hand-made maps sit beside the built-in ones under ids that start with "my:". What a battle gets is the map itself, so editing or deleting it later does no harm.
  const mapIds = () => Object.keys(MAPS).concat(LIB.all().map(e => 'my:' + e.id)), docOf = id => id.startsWith('my:') ? LIB.get(id.slice(3)) : null, esc = t => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const mapName = id => docOf(id) ? docOf(id).name : MAPS[id].name, blurb = id => MAPS[id] ? MAPS[id].blurb : need(id).stop.length ? (need(id).few ? '' : 'Not ready to play. ') + need(id).stop[0] + '.' : 'Your own map.';
  function roll(id) {
    const doc = docOf(id); if (doc) { const c = G.custom.check(G.custom.unpack(doc)); const b = c.m.starts.length, few = size() > b; maps[id] = { m: c.m, few, stop: few && !c.stop.length ? [`It has two bases, so only two can play`] : c.stop }; return; }
    const m = G.map.gen(id, 1 + Math.floor(Math.random() * 1e6), size()); maps[id] = { stop: [], m };
  }
  const need = id => { if (!maps[id]) roll(id); return maps[id]; }, playable = () => mapIds().filter(k => MAPS[k] || !need(k).stop.length);
  // Cards to choose a map from, for this screen (prefix 'map-') and the online one ('lm-'). Pictures are filled in one at a time.
  const jobs = new Map(); let busy = 0;
  function cards(el, prefix, ids, on, marksOf, click) {
    const key = ids.map(k => k + mapName(k)).join('|'); if (el.dataset.key !== key) { el.dataset.key = key; el.innerHTML = ids.map(k => `<button id="${prefix}${k}" data-k="${k}"><canvas></canvas><span>${esc(mapName(k))}</span></button>`).join(''); }
    for (const b of el.children) { const k = b.dataset.k; b.classList.toggle('on', k === on); b.setAttribute('aria-pressed', k === on); b.onclick = () => click(k); jobs.set(b.firstChild, [k, marksOf]); }
    if (!busy) busy = setTimeout(fill, 0);
  }
  function fill() { // quick redraws together, slow new pictures one per turn, so the page never stalls
    busy = 0; const t0 = performance.now(); for (const [c, [k, marksOf]] of jobs) { if (performance.now() - t0 > 12) break; jobs.delete(c); if (!c.isConnected || !(MAPS[k] || docOf(k))) continue; const e = need(k); if (!e.small) e.small = G.preview.paint(e.m, 2, 1); const w = Math.round(126 * Math.min(3, (devicePixelRatio || 1) * 1.5)); c.width = w; c.height = Math.round(w * G.preview.SQUASH); G.preview.draw(c, e.small, e.m, whole(), Object.assign(marksOf(e.m), { unit: w / 126 })); }
    if (jobs.size) busy = setTimeout(fill, 0);
  }
  // The large picture of the chosen map, with what is on it counted underneath. e: { m, mid }, where mid is the painted ground
  function show(c, key, e, mk) {
    const r = c.parentNode.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * k), h = Math.round(r.height * k); if (!w || !h) return; if (!e.mid) e.mid = G.preview.paint(e.m, 5, 1); c.width = w; c.height = h; G.preview.draw(c, e.mid, e.m, whole(), Object.assign(mk, { unit: k * Math.min(1.2, Math.max(0.7, r.width / 640)), labels: true }));
    if (!e.facts) { const f = patches(e.m), m = e.m; e.facts = [['ore', f[0], 'ore field'], ['gem', f[1], 'rich ore field'], ['oil', m.derricks.length, 'oil derrick'], ['bridge', m.bridges.length, 'bridge']].filter(q => q[1]); }
    key.innerHTML = e.facts.map(([k, n, t]) => `<li class="${k}">${n} ${t}${n > 1 ? 's' : ''}</li>`).join('');
  }
  function patches(m) { // how many fields of ore and of rich ore
    const seen = new Uint8Array(N * N), n = [0, 0]; for (let i = 0; i < N * N; i++) { if (!m.ore[i] || seen[i]) continue; const g = m.gem[i], st = [i]; let size = 0; seen[i] = 1; while (st.length) { const c = st.pop(), x = c % N; size++; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const j = c + b * N + a; if (x + a >= 0 && x + a < N && j >= 0 && j < N * N && m.ore[j] && m.gem[j] === g && !seen[j]) { seen[j] = 1; st.push(j); } } } if (size > 5) n[g]++; } return n;
  }
  function picture() { if (mode === 'menu') { const e = need(opt.map); show($('pic'), $('facts'), e, marks(e.m)); } }
  let guest = {}; // the ground of an online battle, which may be somebody else's own map
  function lobbyMap(map, seed, L, truce) {
    const own_ = Object.keys(maps).find(k => { const e = maps[k]; return (typeof map === 'object' ? docOf(k) === map : k === map) && e.m.seed === seed && e.m.starts.length >= L.length; }), key = JSON.stringify([map, seed, L.length]); const e = own_ ? maps[own_] : guest.key === key ? guest : (guest = { key, m: G.map.gen(map, seed, L.length) });
    show($('l-pic'), $('l-facts'), e, { cols: G.roster.byBase(L, e.m.starts.length, p => hex(p.color)), names: G.roster.byBase(L, e.m.starts.length, p => p.name.replace(/ computer$/, '')), lines: truce ? G.truce.lines(e.m.starts, L) : null });
  }
  // Who is in the battle, one row each. The computers' rows can be changed when edit is given. rows: [{ color, tag, name, note, bot }]
  function seats(el, prefix, rows, edit, mine) {
    const key = JSON.stringify([rows, !!edit]); if (el.dataset.key === key) return; el.dataset.key = key; const had = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : ''; el.innerHTML = '';
    for (const r of rows) {
      const d = document.createElement('div'), i = document.createElement('i'), b = document.createElement('b'); i.style.background = hex(r.color); i.textContent = r.tag || ''; b.textContent = r.name; d.append(i, b);
      if (r.bot && edit) {
        const n = r.bot.n, s = document.createElement('div'); s.className = 'seg'; for (const k in DIFF) { const q = document.createElement('button'); q.id = `${prefix}diff-${n}-${k}`; q.textContent = DIFF[k].name; q.className = k === r.bot.ai ? 'on' : ''; q.setAttribute('aria-pressed', k === r.bot.ai); q.onclick = () => edit(n, { ai: k }); s.append(q); }
        d.append(s);
      } else if (r.mine && mine) d.append(mine); else { const s = document.createElement('span'); s.textContent = r.note || ''; d.append(s); }
      el.append(d);
    } if (had && $(had)) $(had).focus();
  }
  const swatches = (prefix, click) => { const d = document.createElement('div'); d.className = 'cols'; COLORS.forEach((c, i) => { const b = document.createElement('button'); b.id = prefix + i; b.dataset.k = i; b.title = c.name; b.setAttribute('aria-label', c.name); b.style.background = hex(i); b.onclick = () => click(i); d.append(b); }); return d; };
  const press = (el, on) => el.querySelectorAll('[data-k]').forEach(b => { b.classList.toggle('on', b.dataset.k === '' + on); b.setAttribute('aria-pressed', b.dataset.k === '' + on); });
  // Pictures for the tech tree, made when first wanted. In a battle there are some in the player's colour already
  const shots = {}; function pictures() { if (sim && Object.keys(art).length) return art; const c = opt.color; if (!shots[c]) { shots[c] = view.cameos(c, 144, 104); if (!sim) layout(); } return shots[c]; }
  const whole = () => ({ z: 1, x: N / 2, y: N / 2 });
  function paintMap(d, m, ore, th) { const pal = [th.gA, th.wD, th.rock, th.sway ? 0x2c5030 : th.dirt, 0xa59f92, 0x9a6a50].map(h => [h >> 16, h >> 8 & 255, h & 255]); if (m.theme === 'snow') pal[3] = [86, 116, 108]; for (let i = 0; i < N * N; i++) { let c = pal[m.type[i]]; if (ore[i] >= 50 && !m.type[i]) c = m.gem[i] ? [70, 215, 200] : [240, 190, 60]; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } }
  function listMaps() { if (!mapIds().includes(opt.map)) opt.map = 'bridges'; for (const k in maps) if (!MAPS[k]) delete maps[k]; }
  let mine = null;
  function menu() {
    listMaps(); mine = swatches('col-', i => { opt.color = i; pick(); });
    $('keys').innerHTML = [['Drag / click', 'Select units'], ['Right-click', 'Move, attack, harvest, capture'], ['Double-click', 'Select all of that type on screen'], ['A then click', 'Attack-move'], ['S / D', 'Stop / unpack mobile HQ'], ['C', 'Drive a vehicle or be a soldier yourself'], ['Right-click a tower, house or carrier', 'Send soldiers in'], ['U', 'Everyone out'], ['Z then click', 'Build a wall. Drag for a line of your own'], ['M / N, then click', 'Sappers lay mines / clear enemy ones'], ['G', 'Send damaged vehicles to a repair bay'], ['L then click', 'Follow and defend a unit'], ['B', 'Soldiers bed in, or pack up'], ['J then click', 'Drop the soldiers in an airfield by parachute'], ['O', 'Explore the map'], ['K, then click a path', 'Patrol it. Right-click to set off'], ['1 to 9', 'Save whoever is selected as unit 1 to 9. After that, the same key selects them'], ['Shift+1 to 9', 'Save over that unit'], ['R while placing', 'Turn a building'], ['Right-click with a barracks, factory or airfield selected', 'Where its new units gather'], ['Arrow keys, screen edge', 'Scroll the map'], ['Middle-drag', 'Pan'], ['Wheel, pinch, + and -', 'Zoom'], ['V / Shift+V', 'Turn the map a quarter, to see behind things'], ['Tab', 'Large map. The battle goes on'], ['Right-click the radar', 'Send whoever is selected there'], ['Q W E T', 'Sidebar tabs'], ['H / Space', 'Go to base / last alert'], ['0', 'Autopilot: a computer plays your side until you press it again'], ['I', 'Tech tree: what everything needs and opens'], ['F', 'Launch a missile that is ready'], ['Y', 'Launch a drone that is ready'], ['R / X', 'Repair / sell'], ['Esc', 'Cancel or pause']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
    $('kinds').innerHTML = Object.keys(KINDS).map(k => `<button id="kind-${k}" data-k="${k}" title="${KINDS[k].tip}">${KINDS[k].name}</button>`).join(''); $('kinds').querySelectorAll('button').forEach(b => b.onclick = () => setKind(b.dataset.k)); $('how').addEventListener('click', e => { if (e.target === $('how')) $('how').close(); });
    $('truces').innerHTML = G.truce.CHOICES.map(([m, t, tip]) => `<button id="truce-${m}" data-k="${m}" title="${tip}">${t}</button>`).join(''); $('truces').querySelectorAll('button').forEach(b => b.onclick = () => { opt.truce = +b.dataset.k; pick(); });
    pick(); addEventListener('resize', () => { if (mode === 'menu') picture(); }); if (document.fonts) document.fonts.ready.then(picture); // names on the map wait for the font
  }
  function setKind(k) { if (k === opt.kind) return; const n = size(); opt.kind = k; if (size() !== n) for (const id in maps) delete maps[id]; pick(); } // another number of players needs other ground
  function pick() { // after any change: show what is chosen
    press($('kinds'), opt.kind); press(mine, opt.color); press($('truces'), opt.truce); $('truce-say').hidden = !opt.truce; $('truce-say').textContent = `Everyone keeps to their own share of the map for ${opt.truce} minutes. Then it opens up.`;
    const e = need(opt.map), L = cast(e.m.starts.length), pal = p => p.team && p.team === L[0].team; seats($('seats'), '', L.map((p, i) => ({ color: p.color, tag: p.team, mine: !i, name: !i ? 'You' : pal(p) ? 'Ally' : 'Enemy', bot: p.ai && { n: p.bot, ai: p.ai } })), (i, o) => { Object.assign(opt.bots[i], o); pick(); }, mine);
    $('map-name').textContent = mapName(opt.map); $('blurb').textContent = blurb(opt.map); $('btn-new').hidden = !MAPS[opt.map]; $('btn-go').disabled = $('mv-go').disabled = e.stop.length > 0; cards($('maps'), 'map-', mapIds(), opt.map, m => marks(m), k => { if (opt.map === k) openMap(); else { opt.map = k; pick(); } }); reveal(); picture(); store.set('opt', opt);
  }
  function reveal() { const m = $('maps'), r = m.getBoundingClientRect(), b = m.querySelector('.on').getBoundingClientRect(); if (b.left < r.left || b.right > r.right) m.scrollLeft += b.left - r.left - (r.width - b.width) / 2; } // on a phone the maps are one row that slides
  function plan(test) { // the battle as chosen. test: the id of a map being tried out from the editor
    const id = test ? 'my:' + test : opt.map, doc = docOf(id), kind = !test ? opt.kind : doc.bases === 4 ? (KINDS[opt.kind].n === 4 ? opt.kind : 'four') : 'duel';
    const L = G.roster.cast(kind, [{ name: 'You', color: opt.color }], opt.bots, doc ? doc.bases || 2 : KINDS[kind].n, test ? 0 : draw);
    return { map: doc || id, seed: test || !MAPS[id] ? 1 + Math.floor(Math.random() * 1e6) : need(id).m.seed, kind, players: L, truce: test ? 0 : opt.truce, room: 0 };
  }
  function start(test) { // a test leaves the saved battle alone and returns to the editor
    const s = plan(test); if (test) s.test = test; else { s.id = LIB.fresh(); draw = toss(); if (MAPS[opt.map]) delete maps[opt.map]; } begin(s); $('p-quit').textContent = $('e-menu').textContent = test ? 'Back to editor' : 'Main menu';
  }
  function leave() { const t = setup && setup.test; if (t) G.editor.resume(t); else { home(); pick(); } }

  // ---------- large map ----------
  const big = $('big'), bv = { z: 1, x: N / 2, y: N / 2, at: new Map(), pinch: 0 };
  function openMap() { Object.assign(bv, whole()); if (!$('mapview').open) $('mapview').showModal(); showMap(); }
  function showMap() {
    const e = need(opt.map); if (!e.large) e.large = G.preview.paint(e.m, 8, 2); // painted when first looked at
    $('mv-name').textContent = mapName(opt.map); $('mv-blurb').textContent = blurb(opt.map); $('mv-new').hidden = !MAPS[opt.map]; $('mv-bridge').hidden = !e.m.bridges.length; drawMap();
  }
  function drawMap() {
    const r = big.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * k), h = Math.round(r.height * k); if (!w) return; if (big.width !== w || big.height !== h) { big.width = w; big.height = h; }
    bv.z = Math.min(5, Math.max(1, bv.z)); const room = N / 2 * (1 - 1 / bv.z); for (const a of ['x', 'y']) bv[a] = Math.min(N / 2 + room, Math.max(N / 2 - room, bv[a]));
    G.preview.draw(big, need(opt.map).large, need(opt.map).m, bv, Object.assign(marks(need(opt.map).m), { unit: k * Math.min(1.25, Math.max(0.75, r.width / 760)), labels: true })); big.classList.toggle('near', bv.z > 1); $('mv-fit').disabled = bv.z <= 1; $('mv-in').disabled = bv.z >= 5;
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
  const fresh = () => { delete maps[opt.map]; draw = toss(); pick(); }; $('btn-new').onclick = fresh; $('mv-new').onclick = () => { fresh(); Object.assign(bv, whole()); showMap(); }; $('btn-map').onclick = $('btn-zoom').onclick = openMap;
  $('mv-close').onclick = () => $('mapview').close(); $('mapview').addEventListener('click', e => { if (e.target !== $('mapview')) return; const r = $('mapview').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('mapview').close(); });
  $('mv-go').onclick = () => { $('mapview').close(); $('btn-go').click(); };
  { const c = $('mv-oil'), k = 2; c.width = c.height = 22 * k; G.preview.derrick(c.getContext('2d'), 11 * k, 12 * k, k); }
  $('btn-go').onclick = () => { G.audio.init(); G.audio.play('click'); start(); };
  $('btn-how').onclick = () => $('how').showModal(); $('how-close').onclick = () => $('how').close();
  async function pickUp(q) { G.audio.init(); const s = q.far ? await G.shelf.fetch(q.id) : store.get('save'); if (!s || mode !== 'menu') return false; begin(s.setup, s); $('p-quit').textContent = $('e-menu').textContent = 'Main menu'; return true; }
  $('btn-resume').onclick = async () => { const q = battles()[0], b = $('btn-resume'); if (!q || b.disabled) return; b.disabled = true; if (!await pickUp(q) && mode === 'menu') $('resume').querySelector('small').textContent = 'Can\'t reach the server. Try again in a minute.'; b.disabled = false; };

  // ---------- messages ----------
  const said = {};
  function note(t, bad) { const d = document.createElement('div'); if (touchy) { t = t.replace(/^Click/, 'Tap').replace('(Space to look)', '(tap to look)'); if (/tap to look/.test(t)) { const a = alertAt; d.className = 'look'; d.onclick = () => { if (a && mode === 'play') view.look(a.x, a.y); }; } } d.textContent = t; if (bad) d.classList.add('bad'); const m = $('msgs'); m.append(d); while (m.children.length > 5) m.firstChild.remove(); setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 700); }, 6000); }
  function say(t, o) { G.audio.say(t, o); }
  function every(k, ms) { const n = performance.now(); if (n - (said[k] || -1e9) < ms) return false; said[k] = n; return true; }
  const LINES = { inf: [['Yes sir.', 'Ready.', 'Infantry here.', 'Awaiting orders.'], ['Moving out.', 'On the double.', 'Yes sir.'], ['Open fire!', 'Engaging.', 'Take them down!']], veh: [['Vehicle reporting.', 'Engines hot.', 'Go ahead.'], ['Rolling.', 'On our way.', 'Moving.'], ['Target acquired.', 'Firing solution ready.', 'Guns up!']], air: [['On station.', 'Listening.'], ['Changing course.', 'Copy that.'], ['Going in hot.', 'Weapons armed.']], spy: [['They suspect nothing.', 'Papers in order.'], ['Just passing through.', 'Quietly.'], ['Leave it to me.', 'I was never here.']] };
  function chat(kind) { const us = army(); if (!us.length) return; const u = us[0], c = u.type === 'engineer' && kind === 0 ? ['Engineer here.', 'Tools ready.'] : u.type === 'sapper' && kind === 0 ? ['Sapper here.', 'Mind your step.'] : LINES[u.type === 'spy' ? 'spy' : u.fly ? 'air' : u.armor === 'inf' ? 'inf' : 'veh'][kind]; if (Math.random() < 0.75) say(c[Math.random() * c.length | 0], { low: 1, unit: 1 + Object.keys(U).indexOf(u.type), pitch: u.armor === 'inf' ? 1.05 : 0.7, rate: 1.2 }); }

  const SND = { rifle: ['rifle', 0.4], mg: ['mg', 0.45], bunker: ['mg', 0.5], cannon: ['cannon', 0.55], twin: ['big', 0.6], turret: ['cannon', 0.65], howitzer: ['big', 0.9], rocket: ['rocket', 0.5], pods: ['rocket', 0.5], dart: ['rocket', 0.6], roof: ['mg', 0.35], sam: ['rocket', 0.6], flak: ['flak', 0.45], arc: ['arc', 0.8], coil: ['arc', 0.55], lance: ['beam', 0.7], jam: ['jam', 0.5], snipe: ['snipe', 0.6], flame: ['flame', 0.4], hail: ['rocket', 0.5], skim: ['cannon', 0.5], battery: ['rocket', 0.6], bastion: ['big', 0.9] };
  function hear(e) { // loudness falls off away from the middle of the screen
    if (e.x === undefined) return [1, 0]; if (view.ride) { const c = view.ride, dx = e.x - c.x, dy = e.y - c.z, d = hyp(dx, dy); if (d > 12 && !me().vis[(e.y | 0) * N + (e.x | 0)]) return [Math.max(0, 0.35 - d / 80), 0]; return [Math.max(0, 1 - d / 30), (dy * Math.cos(c.yaw) - dx * Math.sin(c.yaw)) / Math.max(4, d) * 0.8]; } if (mode === 'play' && view.viewer >= 0 && !me().vis[(e.y | 0) * N + (e.x | 0)]) return [0, 0]; const dx = e.x - view.x, dy = e.y - view.z, d = hyp(dx, dy), v = Math.max(0, 1 - d / (view.dist * 1.1)) * Math.min(1, 27 / view.dist + 0.2); return [v, (dx * view.ax[0] - dy * view.ax[1]) / view.dist * 0.9];
  }
  function events() {
    for (const e of sim.ev) {
      view.event(e); G.ride.event(e); if (mode !== 'play') continue;
      const [v, pan] = hear(e), mine = e.p === ME, A = G.audio;
      switch (e.t) {
        case 'fell': A.play('timber', 0.7 * v, pan); break;
        case 'fire': { const s = SND[e.k]; if (s) A.play(s[0], s[1] * v, pan); break; }
        case 'hit': { const b = ['howitzer', 'bomb', 'bastion'].includes(e.k); A.play(b ? 'boom' : 'hit', (b ? 0.7 : 0.4) * v, pan); } break;
        case 'die': A.play(U[e.type].armor === 'inf' ? 'die' : 'boom', 0.8 * v, pan); if (mine && ORE[e.type]) { note('Harvester lost', 1); say('Harvester lost.'); } break;
        case 'bdie': A.play('bigboom', Math.max(0.3, v), pan); if (mine) { note(`${B[e.type].name} destroyed`, 1); if (every('bdie', 4000)) say('Structure lost.'); } else if (e.p >= 0) note(`${whose(e.p)} ${B[e.type].name.toLowerCase()} destroyed`, sim.ally(ME, e.p)); break;
        case 'auto': if (mine) { A.play('click', 0.7); note(e.on ? 'Autopilot on. Whoever you drive or give orders to is left to you' : 'Autopilot off. You are in command again'); say(e.on ? 'Autopilot engaged.' : 'You have command.'); pilots(); } else if (sim.ally(ME, e.p)) note(e.on ? `${sim.players[e.p].name} has switched to autopilot` : `${sim.players[e.p].name} is back in command`); break;
        case 'ready': if (mine && !me().auto) { A.play('ready', 0.7); say('Construction complete.'); note(`${B[e.type].name} ready to place`); } break;
        case 'unit': if (mine && !me().auto) { A.play('ready', 0.4); if (every('unit', 5000)) say('Unit ready.', { low: 1 }); } break;
        case 'place': if (mine && !e.instant) A.play('place', 0.9); break;
        case 'truce': if (e.left) { const m = e.left / 60, t = `The truce ends in ${m} minute${m > 1 ? 's' : ''}.`; note(t); say(t); } else { A.play('alert', 0.7); note('The truce is over. The whole map is open.', 1); { const n = rivals().length; if (n) note(`Your rival${n > 1 ? 's are' : ' is'} still out there, hidden until you can see them. ${n > 1 ? 'Their bases are' : 'Their base is'} marked.`, 1); } say('The truce is over. Your rivals are still hidden.'); info(); } break;
        case 'vote': { if (sim.voters().every(P => P.enough)) break; const n = sim.players[e.p].name; if (mine) note(e.on ? 'You asked to end the truce. It ends when everyone agrees.' : 'You no longer ask to end the truce'); else { A.play('click'); note(e.on ? `${n} wants to end the truce now. Press End beside the clock if you agree.` : `${n} no longer asks to end the truce`); } break; }
        case 'deny': if (mine) { A.play('deny', 0.7); note(e.why === 'truce' ? 'Not while the truce holds' : e.why === 'deploy' ? 'Not enough room to unpack here' : e.why === 'jump' ? JUMP[e.k] : e.why === 'land' ? 'There is nowhere to land there' : e.why === 'lay' ? NOLAY : e.why === 'poor' ? 'Insufficient funds' : e.why === 'full' ? `You already have ${LAY[e.k].max} mines, the most allowed` : 'Cannot build there', 1); } break;
        case 'load': if (mine) { A.play('click', 0.35); if (sel.delete(e.id)) { if (!sel.size) sel.add(e.at); info(); } } break; // with nobody left outside, what they went into is selected instead
        case 'unload': if (mine) A.play('click', 0.35); break;
        case 'laid': A.play('laid', 0.35 * v, pan); break;
        case 'unlaid': if (e.why === 'blow') { A.play('boom', 0.8 * v, pan); if (mine && every('mineup', 12000)) note('One of our mines went off'); else if (v > 0 && sim.foe(ME, e.p) && every('mined', 12000)) note('Mines! Sappers can find and clear them', 1); } break;
        case 'walled': if (mine) A.play('place', 0.6); break;
        case 'crumble': A.play('hit', 0.6 * v, pan); break;
        case 'rigged': if (mine) { A.play('laid', 0.7); say('Charge set.'); if (every('rigtip', 120000)) note(`It goes off in ${CHARGE.fuse} seconds, unless an engineer gets in`); } else if (e.old === ME) { alertAt = { x: e.x, y: e.y, t: performance.now() }; A.play('alert', 0.8); note(e.type === 'wall' ? 'Explosives on our wall (Space to look)' : `Explosives on our ${B[e.type].name.toLowerCase()}. Send an engineer in, quickly (Space to look)`, 1); say('Explosives planted in our base.', { top: 1 }); } break;
        case 'charge': A.play('bigboom', Math.max(mine ? 0.4 : 0, v), pan); break;
        case 'defused': if (mine) { A.play('ready', 0.6); note('The explosives are safe'); say('Explosives defused.'); } else if (e.old === ME) note('An engineer made our charge safe', 1); break;
        case 'low': if (mine) { note('Low power. Build a power plant.', 1); if (every('low', 15000)) say('Low power.'); } break;
        case 'attacked': if (mine) { const base = (!e.unit && e.type !== 'house') || ORE[e.type]; if (base) { alertAt = { x: e.x, y: e.y, t: performance.now() }; if (every('att', 22000)) { A.play('alert', 0.6); const h = ORE[e.type]; note(h ? 'Harvester under attack (Space to look)' : 'Our base is under attack (Space to look)', 1); say(h ? 'Harvester under attack.' : 'Our base is under attack.'); } } } break;
        case 'span': A.play(e.up ? 'ready' : 'bigboom', Math.max(0.35, v), pan); alertAt = { x: e.x, y: e.y, t: performance.now() }; note(e.up ? 'A bridge is open again (Space to look)' : 'A bridge has been destroyed (Space to look)', !e.up); break; // everyone hears of it, since it changes everyone's way
        case 'capture': if (mine && e.ruin) { note(`${B[e.type].name} repaired. It is ours now`); say('Repairs complete.'); } else if (mine) { note(`${B[e.type].name} captured`); say('Building captured.'); } else if (e.old === ME) { note(`Enemy captured our ${B[e.type].name.toLowerCase()}`, 1); say('Building lost to the enemy.'); } break;
        case 'warp': { const [v2, pan2] = hear({ x: e.tx, y: e.ty }); A.play('warp', 0.5 * Math.max(v, v2), v2 > v ? pan2 : pan); break; }
        case 'jet': A.play('jet', 0.6 * v, pan); break;
        case 'spotted': if (mine) { note('Our spy has been spotted', 1); A.play('alert', 0.4); } else if (sim.foe(ME, e.p) && v > 0) { note('Enemy spy! That was no rifleman of ours', 1); A.play('alert', 0.5); } break;
        case 'spied': if (mine) { note(booty(e)); say({ plan: 'Enemy plans acquired.', cash: 'Funds transferred.', dark: 'Enemy power is down.', peek: 'We are in their radar.' }[e.k] || 'Our spy got through.'); A.play('ready', 0.7); } else if (e.old === ME) { alertAt = { x: e.x, y: e.y, t: performance.now() }; note(`A spy got into our ${B[e.type].name.toLowerCase()}: ${{ plan: 'they have its plans', vets: 'they know how we train', cash: `$${e.what} is gone`, dark: 'our power is out', peek: 'they see what we see', silo: e.what ? 'a missile is ruined' : 'the missile in the works is ruined', drone: e.what > 1 ? 'our drone is down' : 'our drone is ruined' }[e.k]}`, 1); say('A spy has infiltrated our base.'); A.play('alert', 0.6); } break;
        case 'home': if (mine) { const b = sim.get(e.id); A.play('ready', 0.6); note(`${sim.defOf(b).name} ${e.ruin ? 'standing again' : 'repaired'}`); } break;
        case 'fixed': if (mine) { A.play('ready', 0.6); note('Repairs complete'); } break;
        case 'rank': if (mine) { A.play('ready', 0.6); if (every('rank', 8000)) say('Unit promoted.'); } break;
        case 'sell': if (mine) A.play('sell', 0.8); break;
        case 'explored': if (mine && every('explored', 5000)) note('No new ground left. Still scouting'); break;
        case 'burst': A.play('nuke', Math.max(0.4, v * 0.9), pan); if (mine) { alertAt = { x: e.x, y: e.y, t: performance.now() }; note(`Our ${B[e.type].name.toLowerCase()} has blown up (Space to look)`, 1); } break;
        case 'jump': if (mine) say('Paratroops dropping.'); else if (sim.ally(ME, e.p)) break; else if (v > 0) { alertAt = { x: e.x, y: e.y, t: performance.now() }; note('Enemy paratroops (Space to look)', 1); A.play('alert', 0.6); } break;
        case 'launch': A.play('launch', 1); if (mine) say('Missile launched.', { top: 1 }); else if (sim.ally(ME, e.p)) note('Your ally has launched a missile'); else { alertAt = { x: e.tx, y: e.ty, t: performance.now() }; A.play('alert', 0.8); note(`${whose(e.p)} missile launched`, 1); say('Warning. Enemy missile launched.', { top: 1 }); } break;
        case 'nuke': A.play('nuke', Math.max(0.55, v), pan); break;
        case 'superready': if (mine) { note('Missile ready'); say('Missile ready.'); } else if (sim.foe(ME, e.p)) { note(`${whose(e.p)} missile is ready`, 1); say('Warning. Enemy missile ready.'); } break;
        case 'droneready': if (mine) { A.play('ready', 0.6); note('Drone ready. Launch it from the button at the side'); say('Drone ready.'); } break;
        case 'drone': A.play('jet', mine ? 0.5 : 0.4 * v, pan); if (mine) { note(`Drone up. You see the whole map for ${DRONE.up / 60} minutes`); say('Drone launched.'); } else if (sim.ally(ME, e.p)) note(`Your ally has a drone up. You see the whole map for ${DRONE.up / 60} minutes`); else { A.play('alert', 0.5); note(`${whose(e.p)} drone is up. They see the whole map until it lands or you destroy their drone station`, 1); say('Warning. Enemy drone overhead.'); } break;
        case 'dronedown': if (mine) { note(e.lost ? 'We have lost our drone' : 'The drone has landed', e.lost); if (e.lost) say('Drone lost.'); } else if (sim.ally(ME, e.p)) note(e.lost ? 'Your ally has lost their drone' : "Your ally's drone has landed", e.lost); else note(e.lost ? `${whose(e.p)} drone is down` : `${whose(e.p)} drone has landed`); break;
        case 'defeat': if (sim.over || !many()) break; if (mine) fallen(); else { note(`${sim.players[e.p].name} is out of the battle`, sim.ally(ME, e.p)); } break;
        case 'over': finish(e); break;
      }
    }
    sim.ev.length = 0;
  }
  function fallen() { // we are out, but the battle goes on
    G.ride.stop(); out = true; act = null; sel.clear(); info(); if (mates().some(p => p.alive)) { note('Your forces are gone. Your ally fights on.', 1); say('Our forces have been defeated. Our ally fights on.', { top: 1 }); return; }
    view.viewer = -1; finish({ winner: -1, tick: sim.tick }); // nothing left to spy for, so the whole map opens up
  }
  function finish(o) {
    if (out && !sim.over && watching) return; if (!setup.test && !net) { store.del('save'); if (G.shelf) G.shelf.done(setup.id); } const win = o.winner >= 0 && sim.ally(ME, o.winner), on = () => !sim.over; setTimeout(() => {
      const d = $('end'); if (mode !== 'play' && !(mode === 'done' && d.open)) return; G.warmap.close(); mode = 'done'; G.ride.stop(); const a = sim.players, L = [a[ME], ...a.filter(p => p.id !== ME)]; d.className = win ? '' : 'lost'; d.querySelector('h2').textContent = win ? 'Victory' : 'Defeat';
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
  // On a phone the build lists are in a drawer: a tab opens it, and it shuts when the ground is needed
  const slim = () => G.phone.slim; let open = false; function shelf(on) { open = on; document.documentElement.classList.toggle('shelf', on); if (on && slim()) act = null; else $('tip').hidden = true; }
  function pickTab(t) { if (slim()) shelf(!(open && tab === t)); tab = t; drawGrid(); }
  function drawTabs() { $('tabs').innerHTML = TABS.map(t => `<button id="tab-${t[0]}" role="tab" title="${t[1]}" aria-label="${t[1]}"><svg viewBox="0 0 24 24"><path d="${t[2]}"/></svg></button>`).join(''); TABS.forEach(t => $('tab-' + t[0]).onclick = () => { G.audio.play('click', 0.5); pickTab(t[0]); }); }
  function rooms() { const el = $('cap'); el.hidden = tab !== 'veh'; if (el.hidden) return; const L = [['Aircraft', 1], ['Jets', 2]].map(([n, k]) => [n, ...sim.room(ME, k)]).filter(q => q[2]), t = L.map(([n, a, b]) => `${n} ${a} of ${b}`).join(', '); el.hidden = !t; if (el.textContent !== t) el.textContent = t; el.classList.toggle('full', L.some(q => q[1] >= q[2])); } // how much room is taken
  // Under the defences: what Sappers do, without having to find one first
  $('digs').innerHTML = '<span>Sappers</span>'; for (const [k, key, t] of [['mine', 'M', 'Lay mines'], ['clear', 'N', 'Clear mines']]) { const b = document.createElement('button'), s = document.createElement('small'); b.id = 'g-' + k; b.textContent = t; s.textContent = LAY[k] ? '$' + LAY[k].cost : key; b.append(s); b.title = LAY[k] ? `${LAY[k].name} (${key}). ${LAY[k].tip} Click a square, or drag over the ones you want. $${LAY[k].cost} apiece` : 'Find and remove enemy mines round the place you click (N)'; b.onclick = () => { G.audio.init(); aimLay(k); b.blur(); }; $('digs').append(b); }
  // The lists follow the battle. A new thing is announced once, since it may be behind another tab
  let listed = '', met = null;
  function lists() {
    const all = TABS.flatMap(t => itemsOf(t[0])), key = all.join(); if (key === listed) return; listed = key;
    const fresh = met ? all.filter(k => !met.has(k)) : []; met = met || new Set(); all.forEach(k => met.add(k)); if (fresh.length && !me().auto) note(`Now available: ${fresh.map(k => def(k).name).join(', ')}`); drawGrid();
  }
  function nothing(t) { const need = kinds(t).map(lacks).filter(l => l.length).sort((a, b) => a.length - b.length)[0]; return need ? `Nothing to order yet. Build ${need.join(' and ')} first.` : 'Nothing to order.'; }
  function drawGrid() {
    $('digs').hidden = tab !== 'def'; $('tip').hidden = true;
    const g = $('grid'); g.innerHTML = itemsOf(tab).map(k => `<button class="item" id="it-${k}" data-k="${k}"><img src="${art[k] || ''}" alt=""><span class="clk"></span><span class="n"></span><em></em><b>${def(k).name}</b><span class="x" hidden title="Cancel">×</span><span class="c">$${def(k).cost.toLocaleString()}</span></button>`).join(''); if (!g.children.length && !watching) { const p = document.createElement('p'); p.textContent = nothing(tab); g.append(p); }
    TABS.forEach(t => $('tab-' + t[0]).classList.toggle('on', t[0] === tab));
    g.querySelectorAll('.item').forEach(b => {
      const k = b.dataset.k; let hold = 0, told = false; b.onpointerdown = e => { told = false; clearTimeout(hold); $('tip').hidden = true; if (e.pointerType === 'touch') hold = setTimeout(() => { told = true; tip(k, b); }, 380); }; b.onpointerup = b.onpointercancel = () => clearTimeout(hold); b.onclick = e => { if (told) { told = false; return; } if (e.target.className === 'x') cancelItem(k); else clickItem(k, e.shiftKey ? 5 : 1); b.blur(); }; b.oncontextmenu = e => { e.preventDefault(); if (!touchy) cancelItem(k); };
      b.onpointerenter = e => { if (e.pointerType === 'mouse') tip(k, b); }; b.onpointerleave = e => { clearTimeout(hold); if (e.pointerType === 'mouse') $('tip').hidden = true; };
    }); items();
  }
  const lacks = k => sim.missing(ME, k).map(r => 'a ' + B[r].name.toLowerCase()); // what is missing before it can be built
  function tip(k, el) {
    const d = def(k), t = $('tip'), need = lacks(k), opens = B[k] ? G.tree.opens(k) : []; t.textContent = ''; const add = (tag, tx, c) => { const n = document.createElement(tag); n.textContent = tx; if (c) n.className = c; t.append(n); };
    add('b', d.name); if (d.line) add('span', `$${d.cost} a piece`); else add('span', `$${d.cost}` + (d.power ? `, ${d.power > 0 ? '+' : ''}${d.power} power` : '') + `, ${d.time}s`); if (U[k] && sim.berths(k)) add('span', `Takes ${sim.needs(k)} of ${sim.room(ME, sim.berths(k))[1]} places`); add('p', d.tip); if (opens.length) add('p', `Opens: ${opens.map(q => def(q).name).join(', ')}`, 'opens'); if (need.length) add('p', 'Needs ' + need.join(' and '), 'need'); t.hidden = false; const r = el.getBoundingClientRect(); t.style.right = innerWidth - r.left + 10 + 'px'; t.style.left = 'auto'; t.style.top = Math.min(r.top, innerHeight - t.offsetHeight - 10) + 'px';
  }
  function clickItem(k, n) {
    const d = def(k), P = me(); G.audio.init(); if (d.line) { aimLay(k); return; }
    if (B[k]) { const q = P.q[d.q]; if (q && q.type === k) { if (q.ready) { shelf(false); act = { t: 'place', type: k }; if (touchy) act.g = berth(k); G.audio.play('click'); if (d.spin && !touchy && every('turning', 120000)) note('Press R to turn it'); if (k === 'gate' && sim.has(ME, k)) note('Place it near your base, or beside troops of yours out in the field'); } return; } if (q) { G.audio.play('deny', 0.6); note(`Still busy with ${B[q.type].name.toLowerCase()}`, 1); return; } }
    if (!sim.allowed(ME, k)) { G.audio.play('deny', 0.6); const need = lacks(k); if (need.length) note(`${d.name} needs ${need.join(' and ')}`, 1); return; }
    if (d.fly && !sim.fits(ME, k) && every('room', 3000)) note(d.jet ? 'No room for more jets. Build another runway, or it will wait for a place.' : 'No room for more aircraft. It will wait for a place at an airfield.', 1);
    G.audio.play('click'); for (let i = 0; i < (U[k] ? n : 1); i++) cmd(U[k] ? { t: 'build', type: k, past: true } : { t: 'build', type: k }); if (every('bld', 1500)) say(B[k] ? 'Building.' : 'Training.', { low: 1 });
  }
  function cancelItem(k) { if (act && act.k === k) { act = null; return; } if (act && act.type === k) act = null; cmd({ t: 'cancel', type: k }); G.audio.play('click', 0.6); }
  function items() {
    if (mode !== 'play') return; const P = me();
    for (const el of $('grid').querySelectorAll('.item')) {
      const k = el.dataset.k, d = def(k), q = P.q[d.q]; let it = null, n = 0; if (!U[k]) { if (q && q.type === k) it = q; } else { n = q.filter(i => i.type === k).length; if (q[0] && q[0].type === k) it = q[0]; }
      const other = !U[k] && q && q.type !== k && !d.line; if (d.line) el.classList.toggle('on', !!act && act.t === 'lay' && act.k === k); el.classList.toggle('no', !it && !n && !!other); el.classList.toggle('busy', !!it); el.classList.toggle('ready', !!(it && it.ready));
      const [, clk, nn, em, , x, c] = el.children, p = it ? it.prog * 360 : 0; clk.style.background = it && !it.ready ? `conic-gradient(transparent ${p}deg, #0c1211b8 ${p}deg)` : ''; nn.textContent = n > 1 ? n : ''; em.textContent = it ? (it.ready ? 'Ready' : it.full ? 'No room' : it.wait ? 'No funds' : Math.floor(it.prog * 100) + '%') : n && !sim.fits(ME, k) ? 'No room' : ''; x.hidden = !it && !n; c.hidden = !!it || n > 0; c.classList.toggle('poor', P.credits < def(k).cost);
      if (it && it.wait && !P.auto && every('funds', 25000)) { say('Insufficient funds.'); note('Insufficient funds', 1); }
    }
    for (const t of TABS) { const has = t[0] === 'veh' ? P.q.veh.length + P.q.air.length : t[0] === 'inf' ? P.q.inf.length : P.q[t[0]] && P.q[t[0]].ready; $('tab-' + t[0]).classList.toggle('hot', !!has && (t[0] !== tab || (slim() && !open))); }
  }
  let shownCash = 0;
  function sidebar() {
    const P = me(); shownCash = Math.abs(P.credits - shownCash) < 12 ? P.credits : Math.round(shownCash + (P.credits - shownCash) * 0.35); $('cash').textContent = shownCash.toLocaleString();
    const w = $('pow'), r = P.supply ? P.drain / P.supply : P.drain ? 2 : 0; w.className = r > 1 ? 'low' : r > 0.85 ? 'mid' : ''; w.firstChild.style.width = Math.min(1, r) * 100 + '%'; w.lastChild.textContent = `Power ${P.drain} of ${P.supply}` + (r > 1 ? ', low' : '');
    lists(); items(); rooms(); { const b = $('c-patrol'), t = act && act.t === 'patrol' ? 'Set off' : 'Patrol'; if (b && b.firstChild.data !== t) b.firstChild.data = t; } { const b = $('c-bed'); if (b) { const t = army().some(u => sim.canBed(u) && !u.dug) ? 'Bed in' : 'Pack up'; if (b.firstChild.data !== t) b.firstChild.data = t; } } if (tab === 'def') for (const k of ['mine', 'clear']) $('g-' + k).classList.toggle('on', !!act && act.t === 'lay' && act.k === k); $('btn-fix').classList.toggle('on', !!act && act.t === 'repair'); $('btn-sell').classList.toggle('on', !!act && act.t === 'sell');
    const s = $('super'), n = sim.blds.reduce((a, b) => b.p === ME && !b.dead ? a + b.arms : a, 0), m = sim.blds.find(b => b.p === ME && b.mis && !b.dead); s.hidden = !n && !m; if (!s.hidden) { s.className = n ? 'go' : ''; s.textContent = n ? (act && act.t === 'super' ? 'Pick a target' : 'Launch missile' + (n > 1 ? ` (${n} ready)` : '')) : missileIn(m); } if (act && act.t === 'super' && !n) act = null;
    { const s = $('eye'), b = droneAt(), t = !b ? '' : b.aloft ? `Drone up ${clock(b.aloft - sim.tick)}` : b.set ? 'Launch drone' : b.uav ? droneIn(b) : ''; s.hidden = !t; s.className = b && !sim.noFlight(ME, b) ? 'go' : ''; if (s.textContent !== t) s.textContent = t; }
    nearly(); minimap(); sets(); if (sel.size) infoStats();
  }
  const missileIn = b => b.mis && b.mis.wait ? 'Missile waits for money' : `Missile in ${clock((1 - (b.mis ? b.mis.prog : 0)) * MISSILE.time * TPS)}${me().low ? ', slowed by low power' : ''}`;
  const droneAt = () => sim.blds.find(b => sim.station(ME, b)), droneIn = b => b.uav.wait ? 'Drone waits for money' : `Drone in ${clock((1 - b.uav.prog) * DRONE.time * TPS)}${me().low ? ', slowed by low power' : ''}`;
  function sendDrone() { const b = droneAt(), why = b ? sim.noFlight(ME, b) : 'none'; if (!why) { cmd({ t: 'sendup', id: b.id }); G.audio.play('click'); } else if (b) { G.audio.play('deny', 0.6); note({ none: 'No drone is ready. Order one at the drone station', up: 'One is up already', truce: 'No drones until the truce is over' }[why], 1); } }
  $('eye').onclick = () => { const b = droneAt(); if (b) { if (!sim.noFlight(ME, b)) sendDrone(); else { choose([b]); view.look(b.x, b.y); } } $('eye').blur(); };
  // The last few buildings of a rival who is nearly beaten, so that nobody has to search the map for them (Nick once hunted for a stray teleporter). And where rivals started, once a truce is over and until we have seen something of the base. The ground is shown then but not who is on it, so without
  // this it looks as if nobody is there. It gives nothing away: the map picture before the battle shows the same
  const been = h => sim.players.find(q => me().mates >> q.id & 1).last[((h.y / 3 | 0) * 3 + 1) * N + (h.x / 3 | 0) * 3 + 1] > 0; // someone of ours has looked at the place since, so the mark doesn't come back over an empty field
  let told = { sim: null, ids: new Set() }; function nearly() { // says so once for each rival
    if (told.sim !== sim) told = { sim, ids: new Set() }; if (sim.over || sim.truce || view.viewer < 0) return;
    for (const q of foes()) if (q.alive && !told.ids.has(q.id) && sim.cornered(q.id)) { told.ids.add(q.id); const n = sim.stands(q.id).length; note(`${many() || net ? q.name : 'The enemy'} is down to the last ${n > 1 ? n + ' buildings. They are' : 'building. It is'} marked on the map.`); }
  }
  function rivals() {
    if (!sim || sim.truce || view.viewer < 0) return []; const at = (x, y) => me().vis[(y | 0) * N + (x | 0)], out = [];
    for (const q of foes()) if (q.alive) {
      const name = many() || net ? q.name : 'Enemy', h = sim.map.starts[q.start], color = hex(q.color);
      if (sim.cornered(q.id)) { for (const b of sim.stands(q.id)) if (!at(b.x, b.y)) out.push({ name: `${name}: ${B[b.type].name}`, color, p: q.id, x: b.x, y: b.y, last: 1 }); }
      else if (setup.truce && !been(h) && !sim.blds.some(b => b.p === q.id && b.seen >> ME & 1 && hyp(b.x - h.x, b.y - h.y) < 16)) out.push({ name: many() || net ? `${name}'s base` : 'Enemy base', color, p: q.id, x: h.x, y: h.y });
    }
    return out;
  }
  // The button beside the truce clock. It can't be undone, so it asks once more. With other people it says how many want it, and a second press takes it back
  // Autopilot: a computer plays our side. The strip says that it is on, and by touch it is also the way in while driving
  const canAuto = () => mode === 'play' && !!sim && !out && !watching && me().alive;
  function autopilot() { if (canAuto()) { G.audio.init(); cmd({ t: 'auto', on: !me().auto }); } }
  function pilots() {
    const on = canAuto() && !!me().auto, el = $('auto'), show = on || (canAuto() && G.ride.on && touchy); if (el.hidden === show) el.hidden = !show; $('btn-auto').classList.toggle('on', on); $('btn-auto').setAttribute('aria-pressed', on);
    const t = on ? touchy || !G.ride.on ? 'Autopilot is on' : 'Autopilot is on (0 to stop)' : '', b = on ? 'Take over' : 'Autopilot'; if (el.firstChild.textContent !== t) el.firstChild.textContent = t; if ($('a-go').textContent !== b) $('a-go').textContent = b; el.classList.toggle('on', on);
  }
  for (const id of ['a-go', 'btn-auto']) $(id).onclick = e => { autopilot(); e.currentTarget.blur(); };
  let sure = 0; function peace() {
    const b = $('t-end'), V = sim.voters(), P = me(), n = V.filter(q => q.enough).length, ask = performance.now() < sure; b.hidden = !V.includes(P); if (b.hidden) return;
    const t = P.enough ? `${n} of ${V.length} agree` : ask ? 'End it now?' : n ? `End (${n} of ${V.length})` : 'End', tip = P.enough ? 'Press to take it back' : V.length > 1 ? 'End the truce early, once all of you have pressed this' : 'End the truce now and open the whole map'; if (b.textContent !== t) b.textContent = t; b.title = tip; b.classList.toggle('on', ask && !P.enough);
  }
  $('t-end').onclick = () => { $('t-end').blur(); if (!sim || !sim.truce || mode !== 'play') return; G.audio.play('click'); const P = me(); if (P.enough) cmd({ t: 'truce', on: false }); else if (performance.now() < sure) { sure = 0; cmd({ t: 'truce', on: true }); } else sure = performance.now() + 4000; peace(); };
  const aimMissile = () => { if (sim.truce || !sim.blds.some(b => b.p === ME && b.arms && !b.dead)) return; act = act && act.t === 'super' ? null : { t: 'super' }; G.audio.play('click'); };
  $('super').onclick = () => { const b = sim.blds.find(b => b.p === ME && b.mis && !b.dead); if ($('super').className === 'go') aimMissile(); else if (b) { choose([b]); view.look(b.x, b.y); } $('super').blur(); };
  G.tree.init({ sim: () => sim, me: () => ME, art: pictures, busy: () => mode === 'play' && (G.ride.on || !!document.querySelector('dialog[open]:not(#pause)')), click: v => G.audio.play('click', v) }); $('btn-tree').onclick = e => { G.tree.open(); e.currentTarget.blur(); };
  // The guide is built the first time it is opened. Its pictures are drawn one by one, so it shows at once and never stalls
  const faced = {}; let drawing = 0; async function portraits(kinds, done) {
    const mine = ++drawing, c = opt.color, had = faced[c] = faced[c] || {}, left = kinds.filter(k => had[k] ? done(k, had[k]) : view.models[k]);
    for (const k of left) { await new Promise(r => setTimeout(r)); if (mine !== drawing || mode !== 'menu') return; const src = view.cameos(c, 432, 312, [k])[k]; had[k] = await G.guide.trim(src); done(k, had[k]); }
  }
  $('btn-guide').onclick = e => { e.currentTarget.blur(); G.audio.play('click', 0.5); $('guide').showModal(); if (!$('gd-body').children.length) G.guide.mount($('gd-body'), portraits); }; $('gd-close').onclick = () => $('guide').close();
  $('btn-fix').onclick = () => toggle('repair'); $('btn-sell').onclick = () => toggle('sell'); function toggle(t) { shelf(false); act = act && act.t === t ? null : { t }; G.audio.play('click', 0.6); }

  const mm = document.createElement('canvas'); mm.width = mm.height = N; const mx = mm.getContext('2d'); let mimg = null, mbase = null, mkey = '';
  function minimap() { // turned the same way as the battlefield view
    const P = me(), all = view.viewer < 0; $('static').hidden = P.radar || all; $('btn-wide').hidden = !P.radar && !all; if (!P.radar && !all && G.warmap.on) { G.warmap.close(); note('The radar is down', 1); } if (!P.radar && !all) { $('static').textContent = sim.count(ME, 'radar') ? 'Radar offline, not enough power' : 'Build a radar station to see the map'; return; }
    const w = mini.width, h = mini.height; if (!mimg) { mimg = mx.createImageData(N, N); mbase = new Uint8ClampedArray(N * N * 4); }
    const key = setup.seed + ':' + sim.oreVer + ':' + sim.felled.length + ':' + sim.spans.map(b => b.dead ? 1 : 0).join(''); if (key !== mkey) { mkey = key; const th = G.THEMES[sim.map.theme]; paintMap(mbase, sim.map, sim.ore, th); for (const { i } of sim.felled) { mbase[i * 4] = th.gA >> 16; mbase[i * 4 + 1] = th.gA >> 8 & 255; mbase[i * 4 + 2] = th.gA & 255; } for (const b of sim.spans) if (b.dead) for (const i of b.cells) { mbase[i * 4] = th.wD >> 16; mbase[i * 4 + 1] = th.wD >> 8 & 255; mbase[i * 4 + 2] = th.wD & 255; } }
    const d = mimg.data; for (let i = 0; i < N * N; i++) { const k = all || P.vis[i] ? 1 : P.expl[i] ? 0.55 : 0, j = i * 4; d[j] = k ? mbase[j] * k : 24; d[j + 1] = k ? mbase[j + 1] * k : 31; d[j + 2] = k ? mbase[j + 2] * k : 30; d[j + 3] = 255; } mx.putImageData(mimg, 0, 0);
    const col = p => p < 0 ? '#d8d2bd' : '#' + COLORS[sim.players[p].color].hex.toString(16).padStart(6, '0'), bright = p => p === ME ? '#fff' : col(p);
    for (const b of sim.blds) if (view.seen(b)) { mx.fillStyle = col(view.holder(b)); mx.fillRect(b.cx, b.cy, b.w, b.h); } for (const b of sim.bricks) if (view.seen(b)) { mx.fillStyle = col(b.p); mx.fillRect(b.cx, b.cy, 1, 1); } for (const u of sim.units) if (view.seen(u)) { mx.fillStyle = bright(view.hid(u) ? ME : u.p); mx.fillRect(u.x - 1.1, u.y - 1.1, 2.2, 2.2); }
    const kx = w / (2 * N), ky = h / (2 * N); mc.setTransform(1, 0, 0, 1, 0, 0); mc.fillStyle = '#070a0a'; mc.fillRect(0, 0, w, h); { const [C, S] = G.View.axes(view.turn), a = N / 2; mc.setTransform(kx * C, ky * S, -kx * S, ky * C, w / 2 - kx * a * (C - S), h / 2 - ky * a * (C + S)); } mc.imageSmoothingEnabled = true; mc.drawImage(mm, 0, 0);
    const cs = [[0, 0], [view.w - (body.className ? 0 : side()), 0], [view.w - side(), view.h], [0, view.h]].map(c => view.ground(c[0], c[1])); if (cs.every(Boolean)) { mc.strokeStyle = '#fff'; mc.lineWidth = 1.6; mc.beginPath(); cs.forEach((c, i) => i ? mc.lineTo(c.x, c.y) : mc.moveTo(c.x, c.y)); mc.closePath(); mc.stroke(); }
    if (sim.truce) { mc.strokeStyle = '#fff'; mc.lineWidth = 1.3; mc.setLineDash([5, 4]); for (const [a, b, c, d] of sim.lines) { mc.beginPath(); mc.moveTo(a, b); mc.lineTo(c, d); mc.stroke(); } mc.setLineDash([]); }
    for (const h of rivals()) { mc.beginPath(); mc.arc(h.x, h.y, 5, 0, 7); mc.fillStyle = h.color; mc.fill(); mc.strokeStyle = '#fff'; mc.lineWidth = 1.8; mc.stroke(); }
    if (alertAt) { const t = (performance.now() - alertAt.t) / 1000; if (t < 5) { mc.strokeStyle = '#ff5a40'; mc.lineWidth = 2; mc.beginPath(); mc.arc(alertAt.x, alertAt.y, 3 + (t * 14) % 14, 0, 7); mc.stroke(); } }
  }
  const miniAt = e => { const r = mini.getBoundingClientRect(), a = (e.clientX - r.left - r.width / 2) / (r.width / (2 * N)), b = (e.clientY - r.top) / (r.height / (2 * N)); const g = G.View.back((a + b - N) / 2, (b - a - N) / 2, view.turn), on = v => Math.min(N - 1, Math.max(1, N / 2 + v)); return { x: on(g[0]), y: on(g[1]) }; };
  // A quarter turn of the battlefield, 1 clockwise. The radar and the large map turn with it. It is only a way of looking, so nothing is sent or saved
  function swivel(q) { if (mouse.drag && mouse.drag.b === 0 && draws()) return; /* not under a wall that is being drawn */ view.turn += q; G.audio.play('click', 0.35); if (mode === 'play') minimap(); G.warmap.touch(); }
  for (const id of ['btn-spin', 'btn-spin2']) $(id).onclick = e => { if (live()) swivel(1); e.currentTarget.blur(); };
  mini.addEventListener('click', () => { if (slim()) wide(); }); // too small there to do anything but open the large one
  mini.addEventListener('pointerdown', e => { if (slim()) return; if (!me().radar && view.viewer >= 0) return; const p = miniAt(e); if (e.button === 2) { if (act) act = null; else if (army().length) order(p, null); return; } if (e.button) return; if (act && act.t === 'super') { fireSuper(p); return; } if (act && act.t === 'jump') { fireJump(p); return; } if (e.button === 2) { const u = army(); if (u.length) order(p, null); return; } mini.setPointerCapture(e.pointerId); view.look(p.x, p.y); mouse.mini = true; });
  mini.addEventListener('pointermove', e => { if (mouse.mini) { const p = miniAt(e); view.look(p.x, p.y); } }); mini.addEventListener('pointerup', () => { mouse.mini = false; });

  // ---------- large map ----------
  function wide() { if (G.warmap.on) { G.warmap.close(); return; } if (mode !== 'play' || G.ride.on || document.querySelector('dialog[open]')) return; if (!me().radar && view.viewer >= 0) { G.audio.play('deny', 0.6); if (every('noradar', 1500)) note($('static').textContent, 1); return; } mouse.drag = null; mouse.mini = false; $('tip').hidden = true; G.audio.play('click', 0.5); G.warmap.open(); }
  $('btn-wide').onclick = e => { wide(); e.currentTarget.blur(); };
  G.warmap.init({ rivals,
    view, spanAt: g => spanAt(g), sim: () => sim, me: () => ME, map: () => setup.map, army, side: () => side(), touch: () => touchy, alert: () => alertAt,
    aiming: () => !act ? '' : act.t === 'super' ? 'Pick a target for the missile.' : act.t === 'amove' ? 'Attack-move: click where to go.' : act.t === 'jump' ? 'Pick where the paratroopers should land.' : act.t === 'patrol' ? 'Click each corner of the patrol. Right-click to set off.' : act.t === 'rally' ? 'Click where new units should gather.' : act.t === 'force' ? 'Click a bridge or building to destroy.' : '',
    click(p, e, right) { // says what to do or draw next: 'go' there, mark a 'move' or an 'attack', or nothing
      const t = act && act.t; if (t === 'patrol') { if (right) setOff(); else corner(p); return right ? '' : 'move'; } if (right) { if (t) { act = null; return ''; } if (!army().length) { if (!outlets().length) return ''; gather(p); return 'move'; } const m = meaning(e); order(p, e); return m === 'attack' ? 'attack' : 'move'; }
      if (t === 'super') { fireSuper(p); return 'attack'; } if (t === 'jump') { fireJump(p); return act ? '' : 'move'; } if (t === 'amove') { act = null; order(p, null, 'amove'); return 'attack'; } if (t === 'rally') { gather(p); return 'move'; } if (t === 'force') return fireAt(p, e) ? 'attack' : ''; return 'go';
    },
  });

  // ---------- control groups ----------
  const squad = n => (groups[n] || []).map(i => sim.get(i)).filter(u => u && !u.dead && !u.in);
  const inUse = n => (groups[n] || []).some(i => { const u = sim.get(i); return u && !u.dead; }); // riding in something counts
  function group(n) { if (!army().length) return; groups[n] = army().map(u => u.id); G.audio.play('click', 0.5); note(touchy ? `Unit ${n} saved. Tap its button to select it` : `Unit ${n} saved. Press ${n} to select it`); sets(); }
  // One key for both: a group that isn't in use is saved from whoever is selected, and after that the same key selects it
  function combo(n) { if (inUse(n)) recall(n); else if (army().length) group(n); }
  function recall(n) { const L = squad(n); if (!L.length) return; const same = L.every(u => sel.has(u.id)) && sel.size === L.length; choose(L); if (same) view.look(L.reduce((a, u) => a + u.x, 0) / L.length, L.reduce((a, u) => a + u.y, 0) / L.length); }
  const most = L => { const c = {}; let k = ''; for (const e of L) { c[e.type] = (c[e.type] || 0) + 1; if (!k || c[e.type] > c[k]) k = e.type; } return k; };
  let setKey = '';
  function sets() { // a button for each saved group, for those without a hand on the number keys
    const L = Object.keys(groups).map(n => [n, squad(n)]).filter(g => g[1].length), us = army(), free = us.length > (touchy ? 0 : 1) && !Object.keys(groups).some(n => { const g = squad(n); return g.length === us.length && g.every(u => sel.has(u.id)); }) ? [1, 2, 3, 4, 5, 6, 7, 8, 9].find(n => !inUse(n)) : 0, key = L.map(g => [g[0], most(g[1]), g[1].length].join()).join(';') + '|' + (free || ''); if (key === setKey) return; setKey = key; const el = $('sets'); el.hidden = !L.length && !free; el.textContent = '';
    const add = (t, f, tip) => { const b = document.createElement('button'); b.textContent = t; b.title = tip; b.onclick = () => { f(); b.blur(); }; el.append(b); return b; };
    for (const [n, g] of L) { const b = add(`Unit ${n}`, () => recall(n), `Press ${n} to select, and again to go there. Right-click to save whoever is selected here instead`), i = document.createElement('img'), s = document.createElement('span'); i.src = art[most(g)] || ''; i.alt = ''; s.textContent = g.length; b.append(i, s); b.oncontextmenu = e => { e.preventDefault(); group(n); }; } if (free) add(`Save as unit ${free}`, () => group(free), `Press ${free} to save these, and later to select them`);
  }

  // ---------- selection panel ----------
  function info() {
    const el = $('info'), L = chosen(); if (!L.length) { el.hidden = true; return; } el.hidden = false; const mine = known(L[0]) === ME, us = L.filter(e => e.unit), c = {}; for (const e of L) c[e.type] = (c[e.type] || 0) + 1; const nm = k => (U[k] || B[k]).name;
    const title = L.length === 1 ? sim.defOf(L[0]).name : `${L.length} units`; const kinds = L.length > 1 ? Object.keys(c).map(k => `${c[k]} ${c[k] > 1 ? plural(nm(k).toLowerCase()) : nm(k).toLowerCase()}`).join(', ') : '';
    el.innerHTML = '<h3></h3><p></p><div class="row"></div>'; el.children[0].textContent = title; el.children[1].textContent = kinds; const row = el.children[2]; faces(el, L, c); const btn = (t, k, f, id) => { const b = document.createElement('button'); b.textContent = t; b.id = id; if (k) { const q = document.createElement('kbd'); q.textContent = k; b.append(q); } b.onclick = () => { f(); b.blur(); }; row.append(b); };
    const getOut = () => { if (L.length === 1 && L[0].type === 'airpad' && L[0].men.length) { btn('Paradrop', 'J', aimJump, 'c-jump'); $('c-jump').title = 'A plane drops everyone inside by parachute, anywhere you have explored'; } const u = pilot(); if (u) btn(u.type === 'marks' ? 'Look through scope' : 'Take control', 'C', drive, 'c-drive'); if (full().length) btn('Everyone out', 'U', empty, 'c-out'); };
    if (!mine) return; if (us.length) { getOut(); if (us.some(u => u.w)) btn('Attack-move', 'A', () => { act = { t: 'amove' }; }, 'c-am'); if (us.some(u => u.w && !W[u.w].airOnly)) { btn('Force fire', touchy ? '' : 'Ctrl', aimForce, 'c-force'); $('c-force').title = 'Destroy something your units would leave alone: a bridge, a house or an oil derrick. Or hold Ctrl and click it'; } btn('Stop', 'S', stop, 'c-stop'); if (us.some(u => sim.canGuard(u, null))) { btn('Follow', 'L', aimFollow, 'c-follow'); $('c-follow').title = 'Stay with another unit and defend it, such as a harvester'; } if (us.some(u => sim.canRoam(u))) { btn('Explore', 'O', explore, 'c-explore'); $('c-explore').title = 'Wander the map uncovering what you have not seen, until nothing is left'; btn('Patrol', 'K', aimPatrol, 'c-patrol'); $('c-patrol').title = 'Go round a path of your own for good, fighting whatever they meet'; } if (us.some(u => sim.canBed(u))) { btn(us.some(u => sim.canBed(u) && !u.dug) ? 'Bed in' : 'Pack up', 'B', bedIn, 'c-bed'); $('c-bed').title = 'Sit behind sandbags and take a third less damage. They stay put until you tell them to pack up'; } if (us.some(u => sim.canService(u)) && depot()) btn('Send for repair', 'G', mendAtDepot, 'c-mend'); if (us.some(u => u.type === 'mcv')) btn('Unpack', 'D', deploy, 'c-dep'); if (us.some(u => u.type === 'sapper')) { btn(`Lay mines $${LAY.mine.cost}`, 'M', () => aimLay('mine'), 'c-mine'); btn('Clear mines', 'N', () => aimLay('clear'), 'c-clear'); $('c-mine').title = `${LAY.mine.tip} Click for a ready-made line, or drag your own. $${LAY.mine.cost} apiece`; $('c-clear').title = 'Finds and removes enemy mines round the place you click'; } if (touchy) btn('Deselect', '', () => { sel.clear(); info(); }, 'c-none'); }
    else { const b = L[0]; getOut(); if (b.type === 'house') { infoStats(); return; } btn('Repair', '', () => cmd({ t: 'repair', id: b.id }), 'c-fix'); btn('Sell', '', () => cmd({ t: 'sell', id: b.id }), 'c-sell');
      if (b.type === 'silo' && b.up >= 1) { btn(`Build missile $${MISSILE.cost.toLocaleString()}`, '', () => { const why = sim.noMissile(ME, b); if (why) { G.audio.play('deny', 0.6); note(why === 'truce' ? 'No missiles until the truce is over' : sim.count(ME, 'factory') ? 'You can hold one missile for each war factory you have' : 'Missiles need a war factory', 1); return; } cmd({ t: 'missile', id: b.id }); G.audio.play('click'); }, 'c-missile'); $('c-missile').title = `Takes about ${Math.round(MISSILE.time / 60)} minutes. You can hold one for each war factory you have`; btn('Cancel one', '', () => { cmd({ t: 'scrap', id: b.id }); G.audio.play('click'); }, 'c-scrap'); $('c-scrap').title = 'Takes the last one off the order and gives the money back'; btn('Launch', 'F', aimMissile, 'c-launch'); }
      if (b.type === 'drones' && b.up >= 1) { btn(`Build drone $${DRONE.cost.toLocaleString()}`, '', () => { if (sim.noDrone(ME, b)) return; cmd({ t: 'drone', id: b.id }); G.audio.play('click'); }, 'c-drone'); $('c-drone').title = `Takes about ${Math.round(DRONE.time / 60)} minutes. Launched, it shows you the whole map for ${DRONE.up / 60} minutes`; btn('Cancel drone', '', () => { cmd({ t: 'undrone', id: b.id }); G.audio.play('click'); }, 'c-undrone'); $('c-undrone').title = 'Gives the money back'; btn('Launch drone', 'Y', sendDrone, 'c-sendup'); }
      if (OUTLETS.includes(b.type)) btn('Set meeting point', '', () => { act = { t: 'rally' }; note('Click where new units should gather'); }, 'c-rally'); if (OUTLETS.includes(b.type) && several(b) && sim.outlet(ME, b.type) !== b && b.up >= 1) { btn('Make primary', '', () => { cmd({ t: 'primary', id: b.id }); note(`New ${CREWS[b.type]} will come out here`); }, 'c-pri'); $('c-pri').title = `New ${CREWS[b.type]} come out of the primary ${B[b.type].name.toLowerCase()}`; } }
    infoStats();
  }
  function faces(el, L, c) { // pictures: one with a health bar, or one for each kind, to pick that kind alone
    const add = (tag, cls, to) => { const n = document.createElement(tag); n.className = cls; to.append(n); return n; }, face = (k, to) => { const i = add('img', '', to); i.src = art[k]; i.alt = ''; }, own_ = L[0].p === ME;
    if (L.length === 1) { if (own_ && art[L[0].type]) face(L[0].type, add('div', 'face', el)); add('i', '', add('div', 'hp', el)); return; }
    el.children[1].textContent = ''; const box = add('div', 'kinds', el); for (const k in c) { const b = add('button', '', box), n = (U[k] || B[k]).name; b.title = `Select only: ${n}`; b.setAttribute('aria-label', `${c[k]} ${n}`); if (art[k]) face(k, b); else b.append(n); add('span', '', b).textContent = c[k]; b.onclick = () => choose(chosen().filter(e => e.type === k)); }
  }
  function infoStats() {
    const L = chosen(); if (L.length !== sel.size) { for (const i of [...sel]) { const e = sim.get(i); if (!e || e.dead || e.in) sel.delete(i); } info(); return; } if (L.length !== 1) return; const e = L[0], p = $('info').children[1]; if (!p) return; { const i = $('info').querySelector('.hp i'), f = Math.max(0, e.hp / e.max); if (i) { i.style.width = f * 100 + '%'; i.style.background = f > 0.6 ? '#8fdc4f' : f > 0.3 ? '#f2bd45' : '#ee4b32'; } } let t = `${Math.ceil(Math.max(0, e.hp))} / ${e.max} health`; if (e.type === 'silo' && e.p === ME && e.up >= 1) { const room = sim.count(ME, 'factory'); t += sim.truce ? '. No missiles until the truce is over' : `. Missiles: ${e.arms} ready${e.want ? `, ${e.want} on order. ${missileIn(e)}` : ''}. Room for ${room}`; if ($('c-missile')) { $('c-missile').disabled = !!sim.noMissile(ME, e); $('c-scrap').hidden = !e.want; $('c-launch').hidden = !e.arms; } } if (e.type === 'drones' && e.p === ME && e.up >= 1) { t += (e.aloft ? `. Drone up for ${clock(e.aloft - sim.tick)}` : '') + (e.set ? sim.truce ? '. Drone ready, for when the truce is over' : e.aloft ? '. The next one is ready' : '. Drone ready' : e.uav ? `. ${droneIn(e)}` : ''); if ($('c-drone')) { $('c-drone').hidden = !!sim.noDrone(ME, e); $('c-undrone').hidden = !e.uav; $('c-sendup').hidden = !!sim.noFlight(ME, e); } } if (e.rank) t += e.rank > 1 ? ', elite' : ', veteran'; if (ORE[e.type] && e.p === ME) t += `, carrying $${e.cargo}`; if (e.ammo !== undefined && U[e.type] && U[e.type].ammo && e.p === ME) t += e.rearm ? ', rearming' : `, ${e.ammo} ${U[e.type].jet ? 'missiles' : 'bombs'} left`; if (e.type === 'spy' && e.p === ME) { const q = hover && sim.get(hover), l = q && sim.loot(ME, q); t += e.bare > sim.tick ? ', spotted' : ', in disguise'; if (l) t += `. ${B[q.type].name}: ${booty(l)[0].toLowerCase() + booty(l).slice(1)}`; else if (q && !q.unit && q.p >= 0 && sim.foe(ME, q.p)) t += `. ${B[q.type].name}: nothing worth stealing`; } { const w = e.unit ? W[e.w] : W[e.wp]; if (e.men.length && e.p === ME && sim.defOf(e).ports) { const r = Math.max(0, ...e.men.filter(u => u.w).map(u => sim.gun(u).range)); if (r) t += `, fires ${Math.round(r * 10) / 10} cells`; } if (w && e.p >= 0) t += `, fires ${w.range} cells` + (w.airRange ? ` (${w.airRange} at aircraft)` : '') + (w.min ? `, not under ${w.min}` : ''); if (e.p >= 0 && e.type !== 'wall') t += `, sees ${def(e.type).sight + (!e.unit && e.w > 1 ? 1 : 0)}`; } { const n = sim.defOf(e).seats; const o = n ? known(e) : -1; if (e.type === 'house' && e.ruin) t += '. In ruins. Engineers can build it up again'; else if (e.type === 'house' && o >= 0 && o !== ME) t += sim.ally(ME, o) ? '. Your ally is inside' : '. Enemy soldiers are inside'; else if (n && (o === ME || e.type === 'house')) t += o === ME && e.men.length ? `. Inside: ${tally(e.men)}` + (e.men.length < n ? `, room for ${n - e.men.length} more` : '') : `. Room for ${n} soldiers`; if (n && full().length !== +!!$('c-out')) { info(); return; } } if (e.stun > sim.tick) t += ', frozen'; if (e.unit && e.mend && sim.tick - e.mend < 15) t += ', being mended'; else if (e.unit && e.ord.t === 'guard' && sim.get(e.ord.id)) t += `, following ${U[sim.get(e.ord.id).type].name.toLowerCase()}`; else if (e.unit && e.ord.t === 'explore') t += ', exploring'; else if (e.unit && e.ord.loop) t += ', patrolling'; else if (e.dug) t += e.bed >= 1 ? ', bedded in' : ', bedding in'; else if (e.bed > 0) t += ', packing up'; else if (e.unit && e.ord.t === 'service') t += e.goal ? ', going for repairs' : ', waiting for repairs'; if (e.deck) t += e.hp < e.max ? '. Engineers can mend it. Force fire destroys it' : '. Force fire destroys it, and whoever is on it'; if (e.type === 'engineer' && e.p === ME && e.ord.t === 'mend') { const b = sim.get(e.ord.id); t += e.ord.at && b ? `, ${b.deck ? 'mending the bridge' : 'repairing the house'}: ${Math.floor(b.hp / b.max * 100)}%` : `, on the way to a ${b && !b.deck ? 'house' : 'bridge'}`; } if (e.type === 'engineer' && e.p === ME && e.ord.t === 'lay') t += e.ord.k === 'clear' ? ', clearing' : e.ord.next && e.ord.next.length ? `, ${e.ord.next.length + 1} lines to lay` + (e.ord.wait ? ', out of funds' : '') : `, laying ${LAY[e.ord.k].name.toLowerCase()}, ${e.ord.todo.length} to go` + (e.ord.wait ? ', out of funds' : ''); if (e.type === 'derrick') t += e.ruin ? '. Destroyed. Send an engineer to repair it and take it over' : e.p < 0 ? '. Capture it with an engineer' : `, $${10 * G.data.PACE.oil} a second`; if (!e.unit && e.p === ME && OUTLETS.includes(e.type)) { const on = sim.outlet(ME, e.type) === e, many = several(e); if (many && e.up >= 1) t += on ? `. Primary: new ${CREWS[e.type]} come out here` : `. New ${CREWS[e.type]} come out of the primary one`; if (e.rally && on) t += many ? ' and go to the flag' : '. New units go to the flag'; if (!!$('c-pri') !== (many && !on && e.up >= 1)) { info(); return; } }; if (e.fix) t += ', repairing'; if (e.type === 'gate' && e.p === ME && e.up >= 1) { const why = sim.noWarp(e); t += '. ' + (why ? WARP[why] : 'Right-click it with units selected to send them to the other one'); } if (many() && e.p >= 0 && e.p !== ME) t = `${sim.ally(ME, e.p) ? 'Your ally' : 'Enemy'}, ${sim.players[e.p].name}. ` + t; p.textContent = t;
  }
  const pilot = () => net ? undefined : (L => L.find(u => u.w && !G.data.CREW[u.type].foot) || L.find(u => u.type === 'marks') || L.find(u => u.w) || L[0])(army().concat(full().flatMap(e => e.men)).filter(u => G.ride.can(u))); // whose eyes we could look through: someone selected, or inside what is selected
  const drive = () => { const u = pilot(); if (u) { act = null; mouse.drag = null; for (const k in keys) keys[k] = false; G.audio.init(); G.ride.enter(u.id); } };
  const tally = L => { const c = {}; for (const u of L) c[u.type] = (c[u.type] || 0) + 1; return list(Object.keys(c).map(k => `${c[k]} ${c[k] > 1 ? plural(U[k].name.toLowerCase()) : U[k].name.toLowerCase()}`)); };
  // What a spy brings back, or would
  const booty = l => ({ plan: () => `The plans of the ${B[l.what].name.toLowerCase()}. You can build one yourself for $${B[l.what].cost.toLocaleString()}, without a weapons lab`, vets: () => `Training secrets. New ${{ inf: 'infantry', veh: 'vehicles', air: 'aircraft' }[l.what]} start as veterans`, cash: () => `$${l.what} from their account`, dark: () => `Their power is out for ${l.what} seconds`, peek: () => `You see everything they see for ${l.what} seconds`, silo: () => l.what ? 'One of their missiles is ruined' : 'The missile they are building is ruined', drone: () => l.what > 1 ? 'Their drone is down' : 'Their drone is ruined' }[l.k]());
  const plural = s => s === 'spy' ? 'spies' : /man$/.test(s) ? s.slice(0, -2) + 'en' : s + 's';
  const stop = () => { const u = army(); if (u.length) { cmd({ t: 'stop', ids: u.map(e => e.id) }); G.audio.play('order', 0.6); } }, deploy = () => { const u = army().filter(e => e.type === 'mcv'); if (u.length) cmd({ t: 'deploy', ids: u.map(e => e.id) }); };

  // Bed in if any of the soldiers selected isn't yet, or else pack up. And follow: pick who
  const bedIn = () => { const u = army().filter(e => sim.canBed(e)); if (!u.length) return; cmd({ t: 'bed', ids: u.map(e => e.id), on: u.some(e => !e.dug) }); G.audio.play('order', 0.6); };
  const aimFollow = () => { if (!army().some(u => !ORE[u.type] && u.type !== 'mcv')) return; act = act && act.t === 'guard' ? null : { t: 'guard' }; G.audio.play('click', 0.6); if (act && every('follow', 60000)) note('Click the unit to follow'); };
  // Explore, and patrol: click out a path, then right-click, Enter or the button to set off. A single click goes there and back
  const roamers = () => army().filter(u => sim.canRoam(u));
  const explore = () => { const L = roamers(); if (!L.length) return; cmd({ t: 'explore', ids: L.map(u => u.id) }); G.audio.play('order', 0.7); chat(1); };
  function aimPatrol() { if (act && act.t === 'patrol') { setOff(); return; } if (!roamers().length) return; act = { t: 'patrol', pts: [] }; G.audio.play('click', 0.6); note(touchy ? 'Tap each corner of the path, then Set off' : 'Click each corner of the path, then right-click to set off'); }
  function corner(g) { if (!me().expl[(g.y | 0) * N + (g.x | 0)]) { G.audio.play('deny', 0.6); if (every('cant', 1200)) note('Unexplored ground', 1); return; } if (act.pts.length < 12) { act.pts.push((g.y | 0) * N + (g.x | 0)); view.order(g.x, g.y, 'attack'); tell(`Corner ${act.pts.length}`, 'attack', g); G.audio.play('click', 0.5); } if (act.pts.length >= 12) setOff(); }
  function setOff() { const L = roamers(), q = act.pts; act = null; if (!L.length || !q.length) return; if (q.length === 1) { const x = L.reduce((a, u) => a + u.x, 0) / L.length, y = L.reduce((a, u) => a + u.y, 0) / L.length; q.push((y | 0) * N + (x | 0)); } cmd({ t: 'patrol', ids: L.map(u => u.id), pts: q }); G.audio.play('order', 0.7); chat(1); }
  // Walls and mines: pick one, then click or drag a line on the ground. Walls need nobody, mines need a Sapper
  const NOLAY = 'Not there. It takes clear ground, and walls have to be near your base', own = () => sim.units.filter(u => u.p === ME && u.type === 'sapper' && !u.dead);
  // Who does the digging: the Sappers selected, or else the nearest one who isn't busy with explosives
  const diggers = g => { const L = army().filter(u => u.type === 'sapper'); if (L.length) return L; const F = own().filter(u => u.ord.t !== 'rig'); if (!g || F.length < 2) return F; const far = u => hyp(u.x - g.x, u.y - g.y) + (u.ord.t === 'lay' ? 12 : 0); return [F.reduce((a, b) => far(b) < far(a) ? b : a)]; };
  function aimLay(k) {
    const why = k === 'wall' ? (sim.allowed(ME, k) ? '' : `${B.wall.name} needs ${lacks(k).join(' and ')}`) : diggers().length ? '' : sim.has(ME, 'barracks') ? 'Train a Sapper first' : 'That takes a Sapper, from a barracks'; if (why) { G.audio.play('deny', 0.6); if (every('nodig', 1200)) note(why, 1); return; }
    shelf(false); act = act && act.t === 'lay' && act.k === k ? null : { t: 'lay', k }; G.audio.play('click', 0.6); if (act && k !== 'clear' && every('drag', 60000)) note(touchy ? 'Tap a square, or drag over the ones you want' : 'Click a square, or drag over the ones you want. Right-click when you have finished.'); }
  // Walls and mines go on the squares the pointer passes over, and a click is one square. mouse.drag.path: those squares in order, with how close to its middle the pointer came (d).
  const cellAt = g => (g.y | 0) * N + (g.x | 0);
  function trace(d, x, y) {
    const to = view.ground(x, y); if (!to) return; if (!d.path) { d.at = view.ground(d.x, d.y) || to; d.path = [{ i: cellAt(d.at), d: 0 }]; d.yaw = view.yaw; }
    if (d.yaw !== view.yaw) { d.yaw = view.yaw; d.at = to; return; } // the last of a turn: the ground moved, not the pointer
    if (!d.far && hyp(x - d.x, y - d.y) <= 6) return; d.far = 1; const L = d.path, from = d.at, n = Math.ceil(hyp(to.x - from.x, to.y - from.y) * 8); d.at = to;
    for (let s = 1; s <= n; s++) {
      const p = { x: from.x + (to.x - from.x) * s / n, y: from.y + (to.y - from.y) * s / n }, end = L[L.length - 1], ex = end.i % N + 0.5, ey = (end.i / N | 0) + 0.5;
      if (Math.max(Math.abs(p.x - ex), Math.abs(p.y - ey)) < 0.6) { end.d = Math.min(end.d, hyp(p.x - ex, p.y - ey)); continue; } // a little over the edge doesn't count, or a shaky hand gives a ragged wall
      const i = cellAt(p), k = L.findIndex((q, j) => q.i === i && j >= L.length - 6); if (k >= 0) { L.length = k + 1; continue; } // going back rubs out
      L.push({ i, d: hyp(p.x - (i % N + 0.5), p.y - ((i / N | 0) + 0.5)) });
    }
  }
  // The squares of a drag. One that was only clipped at a corner, between two that touch there, is left out: a slanting line is then clean and still lets nobody through
  const drawn = d => { const L = d.path.slice(), touch = (a, b) => Math.abs(a.i % N - b.i % N) === 1 && Math.abs((a.i / N | 0) - (b.i / N | 0)) === 1; for (let j = 1; j < L.length - 1; j++) if (L[j].d > 0.32 && touch(L[j - 1], L[j + 1])) L.splice(j--, 1); return [...new Set(L.map(q => q.i))]; };
  const draws = () => !!act && act.t === 'lay' && act.k !== 'clear';
  function lay(d, x, y) { // d: the drag that ends here
    const k = act.k, g = view.ground(x, y); if (!g) return; if (k !== 'clear') trace(d, x, y); const path = k === 'clear' ? null : drawn(d), c = path && path[path.length >> 1], mid = path ? { x: c % N + 0.5, y: (c / N | 0) + 0.5 } : g, ids = k === 'wall' ? [] : diggers(mid).map(u => u.id); if (k !== 'wall' && !ids.length) { act = null; return; }
    if (path && !sim.trail(ME, k, path).length) { G.audio.play('deny', 0.6); if (every('cant', 1200)) note(NOLAY, 1); return; }
    if (k === 'wall' && me().credits < B.wall.cost) { G.audio.play('deny', 0.6); if (every('cant', 1200)) note('Insufficient funds', 1); return; }
    cmd(k === 'wall' ? { t: 'wall', x: mid.x, y: mid.y, path } : path ? { t: 'lay', ids, k, x: mid.x, y: mid.y, path, add: true } : { t: 'lay', ids, k, x: g.x, y: g.y, add: true }); view.order(mid.x, mid.y, 'use'); tell(k === 'wall' ? 'Build wall' : k === 'clear' ? 'Clear mines' : 'Lay mines', 'use', mid); G.audio.play('order', 0.7); if (k === 'clear') act = null;
  }

  // ---------- orders ----------
  function meaning(e) { // what a click on e would do with the current selection
    const us = army(); if (!us.length) return null;
    if (e && e.deck) return sim.canMend(e) && (e.dead ? us.some(u => u.type === 'engineer') : us.every(u => u.type === 'engineer')) ? 'mend' : 'move'; // a click on one that stands is a way across, unless only engineers are going
    if (e && e.type === 'house' && sim.canMend(e) && !sim.taken(ME, e) && (e.ruin ? us.some(u => u.type === 'engineer') : us.every(u => u.type === 'engineer'))) return 'mend';
    if (e && us.some(u => u.type === 'sapper') && sim.canRig(ME, e)) return 'rig';
    if (e && e.type === 'house') { const o = known(e); return o >= 0 && sim.foe(ME, o) ? (us.some(u => u.w) ? 'attack' : 'move') : us.some(u => sim.mayLoad(u, e)) ? 'load' : 'move'; }
    if (e && !sim.ally(ME, e.p)) { if (!e.unit && e.type !== 'wall' && us.some(u => u.type === 'engineer' || (u.type === 'spy' && sim.canSpy(ME, e)))) return 'enter'; if (e.p >= 0 && us.some(u => u.w && sim.canHit(W[u.w], e))) return 'attack'; }
    if (e && us.some(u => sim.canLoad(u, e))) return 'load';
    if (e && us.some(u => sim.canWarp(u, e)) && !(e.hp < e.max && us.every(u => u.type === 'engineer'))) return 'warp';
    if (e && sim.bay(ME, e) && us.some(u => sim.canService(u))) return 'service';
    if (e && sim.ally(ME, e.p) && !e.unit) { if (e.p === ME && e.type === 'refinery' && us.some(u => ORE[u.type])) return 'dock'; if (e.type !== 'wall' && (e.hp < e.max || sim.bombs.some(q => q.id === e.id)) && us.some(u => u.type === 'engineer')) return 'enter'; }
    if (e && e.unit && ORE[e.type] && sim.ally(ME, e.p) && us.some(u => sim.canGuard(u, e))) return 'guard';
    return 'move';
  }
  // By touch there is no pointer to change over a target, and the finger covers it. So every order shows what it was: brackets round the target or a ring on the ground, wider than a fingertip, and a word above.
  // Every tap leaves a faint ring as well, whether it does anything or not.
  let echo = null; const taps = [], TINTS = { attack: '#ff7a5e', use: '#ffd257', move: '#b4f78c' };
  function tell(word, kind, g, e) { if (!touchy) return; echo = { word, c: TINTS[kind], x: g.x, y: g.y, id: e && !e.deck ? e.id : 0, t: 0 }; if (navigator.vibrate) navigator.vibrate(10); }
  function saying(m, e, us) { // [word, colour] for an order
    if (m === 'enter') return [!us.some(u => u.type === 'engineer') ? 'Infiltrate' : sim.bombs.some(q => q.id === e.id) && sim.ally(ME, e.p) ? 'Defuse' : e.ruin || sim.ally(ME, e.p) ? 'Repair' : 'Capture', 'use'];
    return { attack: ['Attack', 'attack'], amove: ['Attack-move', 'attack'], rig: ['Set explosives', 'attack'], mend: [e && e.deck ? 'Mend bridge' : 'Repair', 'use'], guard: ['Follow', 'use'], load: ['Get in', 'use'], service: ['Repair', 'use'], warp: ['Teleport', 'use'], dock: ['Unload ore', 'use'], harvest: ['Harvest', 'use'] }[m] || ['Move', 'move'];
  }
  function echoes(dt) { // drawn on the overlay, in screen units
    for (let i = taps.length - 1; i >= 0; i--) { const q = taps[i]; if ((q.t += dt) > 0.35) { taps.splice(i, 1); continue; } const f = q.t / 0.35; oc.globalAlpha = 0.7 * (1 - f); oc.strokeStyle = '#fff'; oc.lineWidth = 2.5; oc.beginPath(); oc.arc(q.x, q.y, 16 + 20 * f, 0, 7); oc.stroke(); }
    oc.globalAlpha = 1; const q = echo; if (!q) return; if ((q.t += dt) > 1.5) { echo = null; return; }
    const e = q.id && sim.get(q.id), on = e && !e.dead && view.seen(e), w = view.world, s = view.h / (2 * Math.tan(view.cam.fov * Math.PI / 360)) / view.dist; if (on) { q.x = e.x; q.y = e.y; }
    const tall = on && !e.unit ? view.kind(e).top : on ? 0.5 : 0, p = view.project(q.x, (on && e.unit ? view.floor(e, e.x, e.y) + view.alt(e) : w.at(q.x, q.y)) + tall / 2, q.y); if (!p.ok || p.x < 0 || p.y < 0 || p.x > view.w - side() || p.y > view.h) return;
    const snap = 1 + 0.6 * Math.max(0, 1 - q.t / 0.16), path = () => { oc.beginPath();
      if (on) { const a = Math.max(30, (e.unit ? e.r * 1.5 : (e.w + e.h) * 0.36) * s) * snap, b = Math.max(30, (e.unit ? e.r * 1.5 : (e.w + e.h) * 0.27 + tall * 0.35) * s) * snap, l = 13; for (const i of [-1, 1]) for (const j of [-1, 1]) { oc.moveTo(p.x + i * (a - l), p.y + j * b); oc.lineTo(p.x + i * a, p.y + j * b); oc.lineTo(p.x + i * a, p.y + j * (b - l)); } q.up = b; }
      else { q.up = 30; oc.ellipse(p.x, p.y, 34 * snap, 25 * snap, 0, 0, 7); } };
    oc.globalAlpha = Math.min(1, (1.5 - q.t) / 0.4); oc.lineCap = 'round'; oc.strokeStyle = '#000a'; oc.lineWidth = 6; path(); oc.stroke(); oc.strokeStyle = q.c; oc.lineWidth = 3; path(); oc.stroke(); oc.lineCap = 'butt';
    oc.font = '600 18px "Barlow Semi Condensed", sans-serif'; oc.textAlign = 'center'; const half = oc.measureText(q.word).width / 2 + 8, X = Math.min(view.w - side() - half, Math.max(half, p.x)), Y = p.y - q.up - 14 > 70 ? p.y - q.up - 14 : p.y + q.up + 26; // below when there is no room above
    oc.lineWidth = 4; oc.strokeStyle = '#000c'; oc.strokeText(q.word, X, Y); oc.fillStyle = q.c; oc.fillText(q.word, X, Y); oc.globalAlpha = 1;
  }
  const WARP = { build: 'The teleporter isn\'t finished yet', stun: 'The teleporter is out of action for a moment', power: 'Teleporters are dead while power is low', pair: 'It needs a second teleporter to go to' };
  function order(g, e, force) {
    const us = army(), ids = us.map(u => u.id), m = force || meaning(e); if (!us.length) return; let kind = 1, did = m; if (!sim.within(ME, g.x, g.y) && every('truce', 8000)) note(`Nobody can cross the line until the truce is over, in ${clock(sim.truce - sim.tick)}`, 1); if (m !== 'attack' && us.every(u => u.dug)) { G.audio.play('deny', 0.6); if (every('dug', 2500)) note(touchy ? 'They are bedded in. Pack up first' : 'They are bedded in. Press B to pack up first', 1); return; }
    if (m === 'amove') { cmd({ t: 'amove', ids, x: g.x, y: g.y }); view.order(g.x, g.y, 'attack'); kind = 2; }
    else if (m === 'attack') { cmd({ t: 'attack', ids, id: e.id }); view.order(e.x, e.y, 'attack'); kind = 2; }
    else if (m === 'enter') { cmd({ t: 'enter', ids, id: e.id }); const o = us.filter(u => u.w); if (o.length && sim.foe(ME, e.p)) cmd({ t: 'attack', ids: o.map(u => u.id), id: e.id }); view.order(e.x, e.y, 'use'); }
    else if (m === 'rig') { cmd({ t: 'rig', ids: us.filter(u => u.type === 'sapper').map(u => u.id), id: e.id }); const o = us.filter(u => u.w && sim.canHit(W[u.w], e)); if (o.length) cmd({ t: 'attack', ids: o.map(u => u.id), id: e.id }); view.order(e.x, e.y, 'attack'); kind = 2; if (every('rigwhat', 120000)) note('They need a few seconds beside it to set the charge'); }
    else if (m === 'mend') { const o = us.filter(u => u.type !== 'engineer').map(u => u.id); cmd({ t: 'mend', ids: us.filter(u => u.type === 'engineer').map(u => u.id), id: e.id }); if (o.length) cmd({ t: 'move', ids: o, x: g.x, y: g.y }); view.order(e.x, e.y, 'use'); if (every('mendtip', 120000)) note('More engineers repair it faster'); }
    else if (m === 'guard') { cmd({ t: 'guard', ids: ids.filter(i => i !== e.id), id: e.id }); view.order(e.x, e.y, 'use'); }
    else if (m === 'load') { const o = us.filter(u => !sim.mayLoad(u, e)); cmd({ t: 'load', ids: us.filter(u => sim.mayLoad(u, e)).map(u => u.id), id: e.id }); if (o.length && !o.some(u => u === e)) cmd({ t: 'move', ids: o.map(u => u.id), x: g.x, y: g.y }); view.order(e.x, e.y, 'use'); }
    else if (m === 'service') { cmd({ t: 'service', ids: us.filter(u => sim.canService(u)).map(u => u.id), id: e.id }); view.order(e.x, e.y, 'use'); }
    else if (m === 'warp') { // aircraft fly there instead
      const why = sim.noWarp(e), o = us.filter(u => !sim.canWarp(u, e)); if (why) { G.audio.play('deny', 0.6); if (every('nowarp', 1200)) note(WARP[why], 1); return; }
      cmd({ t: 'warp', ids: us.filter(u => sim.canWarp(u, e)).map(u => u.id), id: e.id }); if (o.length) cmd({ t: 'move', ids: o.map(u => u.id), x: g.x, y: g.y }); view.order(e.x, e.y, 'use');
    }
    else if (m === 'dock') { cmd({ t: 'dock', ids, id: e.id }); view.order(e.x, e.y, 'use'); }
    else { const c = (g.y | 0) * N + (g.x | 0), h = us.filter(u => ORE[u.type]), o = us.filter(u => !ORE[u.type]); if (h.length && sim.ore[c] >= 50 && me().expl[c]) { did = 'harvest'; cmd({ t: 'harvest', ids: h.map(u => u.id), cell: c }); if (o.length) cmd({ t: 'move', ids: o.map(u => u.id), x: g.x, y: g.y }); view.order(g.x, g.y, 'use'); } else { cmd({ t: 'move', ids, x: g.x, y: g.y }); view.order(g.x, g.y); } }
    tell(...saying(did, e, us), g, did === 'move' || did === 'amove' || did === 'harvest' ? null : e); G.audio.play('order', 0.7); chat(kind);
  }
  // Holders selected that have our soldiers in them
  const full = () => chosen().filter(e => !(e.unit && U[e.type].plane) && e.men.length && e.men[0].p === ME), empty = () => { const L = full(); if (L.length) { cmd({ t: 'unload', ids: L.map(e => e.id) }); G.audio.play('order', 0.6); } };
  // The nearest finished depot to the vehicles selected
  const depot = () => { const us = army().filter(u => sim.canService(u)), L = sim.blds.filter(b => sim.bay(ME, b)); if (!us.length || !L.length) return null; const far = b => us.reduce((a, u) => a + hyp(b.x - u.x, b.y - u.y), 0); return L.reduce((a, b) => far(b) < far(a) ? b : a); };
  function mendAtDepot() { const b = depot(); if (b) order(b, b, 'service'); else if (army().some(u => sim.canService(u)) && every('nodepot', 1200)) note('Build a repair bay to repair vehicles', 1); }
  const beyond = g => !sim.within(ME, g.x, g.y); // on the far side of the border, while a truce holds
  function fireSuper(g) { cmd({ t: 'super', x: g.x, y: g.y }); tell('Launch missile', 'attack', g); act = null; view.aim = null; }
  const JUMP = { men: 'Send soldiers into the airfield first', plane: 'The drop plane is still out. It has to come home first', dark: 'Unexplored ground', land: 'There is nowhere to land there' };
  function aimJump() { // from the airfield selected, or the first one with soldiers waiting
    if (act && act.t === 'jump') { act = null; return; } const own = sim.blds.filter(b => b.p === ME && b.type === 'airpad' && !b.dead), b = own.find(q => sel.has(q.id) && q.men.length) || own.find(q => !sim.canJump(ME, q)) || own[0], why = b ? sim.canJump(ME, b) : 'men';
    if (why) { G.audio.play('deny', 0.6); if (every('nojump', 1200)) note(b ? JUMP[why] : 'Paratroopers need an airfield', 1); return; } act = { t: 'jump', id: b.id }; G.audio.play('click', 0.6);
  }
  function fireJump(g) { const why = sim.canJump(ME, sim.get(act.id), g.x, g.y); if (why) { G.audio.play('deny', 0.6); if (every('cant', 1200)) note(beyond(g) ? 'That is over the line. Not while the truce holds' : JUMP[why], 1); if (why === 'men' || why === 'plane') act = null; return; } cmd({ t: 'jump', id: act.id, x: g.x, y: g.y }); view.order(g.x, g.y); tell('Drop here', 'move', g); act = null; view.aim = null; }
  // Which way the next building faces. It is remembered, so a row of them needs turning once
  let face = 0; const facing = type => B[type].spin ? face : 0, turn = () => { if (!act || act.t !== 'place' || !B[act.type].spin) return false; face = (face + 1) % 4; G.audio.play('click', 0.5); return true; }; $('turn').onclick = e => { turn(); e.currentTarget.blur(); };
  const CREWS = { barracks: 'soldiers', factory: 'vehicles', airpad: 'aircraft' }, several = b => sim.blds.filter(o => o.p === ME && o.type === b.type && !o.dead && o.up >= 1).length > 1;
  const OUTLETS = ['barracks', 'factory', 'airpad'], outlets = () => chosen().filter(b => !b.unit && b.p === ME && OUTLETS.includes(b.type)); // buildings that send units out
  function gather(g) { act = null; const b = outlets()[0]; if (!b) return; cmd({ t: 'rally', ids: [b.id], x: g.x, y: g.y }); view.order(g.x, g.y); tell('Gather here', 'move', g); G.audio.play('order', 0.6); }
  function spot(type, g) { const d = sim.span(type, facing(type)); return { x: Math.round(g.x - d.w / 2), y: Math.round(g.y - d.h / 2) }; }
  function choose(list, add) { if (list.length) shelf(false); if (!add) sel.clear(); for (const e of list) sel.add(e.id); info(); if (list.length && list[0].p === ME && list[0].unit) { G.audio.play('click', 0.35); chat(0); } }

  // The bridge under a point of the ground, broken or not, if we have been there
  const spanAt = g => g && (view.viewer < 0 || me().expl[(g.y | 0) * N + (g.x | 0)]) && sim.spans.find(b => { const d = b.deck, x = g.x - d.x, y = g.y - d.y; return Math.abs(G.map.along(d, x, y)) < d.len / 2 && Math.abs(G.map.across(d, x, y)) < d.w / 2; }) || null;
  const under = (px, py) => view.pick(px, py) || spanAt(view.ground(px, py)) || (touchy && blunt(px, py)) || null;
  const blunt = (px, py) => { const u = view.pick(px, py, 24); return u && u.unit && (army().length ? !sim.ally(ME, u.p) : u.p === ME) ? u : null; }; // a finger is less exact than a mouse: near an enemy, or near one of ours with nobody selected, is close enough
  // Force fire: the way to destroy what nobody shoots at by themselves
  const armed = () => army().some(u => u.w), aimForce = () => { if (!armed()) return; act = act && act.t === 'force' ? null : { t: 'force' }; G.audio.play('click', 0.6); if (act && every('force', 20000)) note('Click a bridge, house or oil derrick to destroy it'); };
  const past = (g, e) => e && e.unit && (view.hid(e) || sim.ally(ME, e.p)) ? spanAt(g) || e : e; // our own on a bridge don't hide it from the pointer
  const canForce = e => !!e && !e.dead && !e.ruin && (e.deck || !sim.ally(ME, known(e)));
  function fireAt(g, e) {
    e = past(g, e);
    const why = !canForce(e) ? e && (e.dead || e.ruin) ? 'That is destroyed already' : e && e.p === ME ? 'That is ours. Sell it instead' : 'Click a bridge, house or oil derrick to destroy it' : !army().some(u => u.w && sim.canHit(W[u.w], e)) ? 'None of them can hit that' : '';
    if (why) { G.audio.play('deny', 0.6); if (every('cant', 1200)) note(why, 1); return false; } act = null; order(g, e, 'attack'); return true;
  }

  function putDown(g) { const s = spot(act.type, g); if (sim.canPlace(ME, act.type, s.x, s.y, facing(act.type))) { cmd({ t: 'place', type: act.type, x: s.x, y: s.y, r: facing(act.type) }); act = null; } else { G.audio.play('deny', 0.6); if (every('cant', 1200)) note(beyond(g) ? 'That is over the line. Not while the truce holds' : me().expl[(g.y | 0) * N + (g.x | 0)] ? act.type === 'gate' ? sim.has(ME, 'gate') ? 'Put it on clear ground beside troops of yours, well away from enemy buildings.' : 'The first one goes on clear ground near your base.' : B[act.type].q === 'def' && act.type !== 'silo' ? 'Defences go on clear ground beside a building of yours, but not beside another defence.' : 'Cannot build there. Stay on clear ground near your base.' : 'Unexplored ground', 1); } }
  // By touch the building waits on the map (act.g) to be dragged about, starting at the nearest place it fits
  function berth(type) {
    const look = (c, far) => { let best = null, bd = 1e9; for (let y = -far; y <= far; y++) for (let x = -far; x <= far; x++) { const d = x * x + y * y; if (d >= bd) continue; const g = { x: c.x + x, y: c.y + y }, s = spot(type, g); if (sim.canPlace(ME, type, s.x, s.y, facing(type))) { best = g; bd = d; } } return best; };
    const here = { x: view.x, y: view.z }, g = look(here, 8); if (g) return g; const h = sim.blds.find(b => b.p === ME && b.type === 'hq') || sim.blds.find(b => b.p === ME), n = h && look(h, 14); if (n) { view.look(n.x, n.y); return n; } return here;
  }
  const onGhost = p => { if (!act || !act.g) return false; const g = view.ground(p.x, p.y), d = sim.span(act.type, facing(act.type)); return !!g && Math.abs(g.x - act.g.x) < d.w / 2 + 0.9 && Math.abs(g.y - act.g.y) < d.h / 2 + 0.9; };

  function leftClick(px, py, add, dbl, ctrl) {
    const g = view.ground(px, py), e = under(px, py); if (!g) return; if (ctrl && !act && armed() && canForce(past(g, e))) { fireAt(g, e); return; }
    if (act) {
      if (act.t === 'force') { fireAt(g, e); return; }
      if (act.t === 'place') { putDown(g); return; }
      if (act.t === 'patrol') { corner(g); return; } if (act.t === 'rally') { gather(g); return; }
      if (act.t === 'super') { fireSuper(g); return; } if (act.t === 'jump') { fireJump(g); return; } if (act.t === 'guard') { if (e && e.unit && sim.ally(ME, e.p) && army().some(u => sim.canGuard(u, e))) { act = null; order(g, e, 'guard'); } else { G.audio.play('deny', 0.6); if (every('cant', 1200)) note('Pick another unit of yours to follow', 1); } return; } if (act.t === 'amove') { act = null; if (e && e.type === 'house' && !sim.ally(ME, known(e))) order(g, e, 'attack'); else order(g, null, 'amove'); return; } // the way to knock down a house, whoever may be in it
      if (e && !e.unit && e.p === ME) { cmd({ t: act.t, id: e.id }); tell(act.t === 'sell' ? 'Sell' : e.fix ? 'Stop repairs' : e.hp < e.max ? 'Repair' : 'Not damaged', 'use', e, e); if (act.t === 'repair') G.audio.play('click'); } return;
    }
    if (opt.classic && !add && army().length && !(e && e.p === ME && ['move', 'guard'].includes(meaning(e)))) { order(g, e); return; }
    if (e && e.deck && e.dead) { if (every('fallen', 1500)) note('This bridge is down. Send engineers to put it back up'); return; }
    if (dbl && e && e.unit && e.p === ME) { choose(sim.units.filter(u => u.p === ME && u.type === e.type && onScreen(u)), add); return; }
    if (!e) { if (!add) { sel.clear(); info(); } return; } if (add && sel.has(e.id)) { sel.delete(e.id); info(); return; } if (add && (!e.unit || e.p !== ME)) return; if (add) for (const o of chosen()) if (!o.unit || o.p !== ME) sel.delete(o.id); choose([e], add);
  }
  function rightClick(px, py, ctrl) {
    if (act && act.t === 'patrol') { setOff(); return; } if (act) { act = null; return; } const g = view.ground(px, py), e = under(px, py); if (!g) return; if (ctrl && armed() && canForce(past(g, e))) { fireAt(g, e); return; } if (opt.classic) { sel.clear(); info(); return; }
    if (army().length) { order(g, e); return; } gather(g);
  }
  const onScreen = u => { const p = view.project(u.x, 0.3, u.y); return p.x > 0 && p.y > 0 && p.x < view.w - side() && p.y < view.h; };
  function boxSelect(a, b, add) { const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y); let L = sim.units.filter(u => { if (u.p !== ME || u.dead) return false; const p = view.project(u.x, view.floor(u, u.x, u.y) + view.alt(u) + 0.25, u.y); return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; }); L = L.filter(u => !U[u.type].plane); const fights = u => u.w && !ORE[u.type]; if (L.some(fights)) L = L.filter(fights); if (add) for (const o of chosen()) if (!o.unit || o.p !== ME) sel.delete(o.id); choose(L, add); }

  // ---------- mouse and touch ----------
  const cv = $('view'); let lastTap = 0, touchy = G.phone.touch; const touches = new Map(); let pinch = 0, held = 0, twist = null; const TWIST = 0.75; // how far two fingers turn, about 43 degrees, before the map does
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('pointerdown', e => { const t = e.pointerType === 'touch'; if (t === touchy) return; touchy = t; document.documentElement.classList.toggle('touch', t); if (mode === 'play' && !$('info').contains(e.target)) info(); }, true); // some laptops have both
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true; if (act && act.g) act.g = null; } });
  document.addEventListener('pointerleave', () => { mouse.in = false; }); addEventListener('blur', () => { mouse.in = false; for (const k in keys) keys[k] = false; });
  const live = () => mode === 'play' && !paused && !G.ride.on;
  cv.addEventListener('pointerdown', e => {
    if (!live()) return; G.audio.init(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ }
    if (e.pointerType === 'touch') {
      const t = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; touches.set(e.pointerId, t); mouse.x = e.clientX; mouse.y = e.clientY; pinch = 0; twist = null; clearTimeout(held);
      if (touches.size > 1) { for (const o of touches.values()) o.multi = o.moved = true; mouse.drag = null; if (act && act.hold) act = null; return; } // two fingers only ever move the camera
      t.grab = onGhost(t); if (!act) held = setTimeout(() => { if (touches.size === 1 && !t.moved && !act && live()) { act = { t: 'box', hold: 1 }; if (navigator.vibrate) navigator.vibrate(12); } }, 380); return;
    }
    if (e.button === 0) mouse.drag = { x: e.clientX, y: e.clientY, b: 0 }; else if (e.button === 1) { mouse.drag = { x: e.clientX, y: e.clientY, b: 1 }; e.preventDefault(); } else if (e.button === 2) mouse.drag = { x: e.clientX, y: e.clientY, b: 2 };
  });
  cv.addEventListener('pointermove', e => {
    if (!live()) return; const unit = () => view.dist * 2 * Math.tan(view.cam.fov * Math.PI / 360) / view.h;
    if (e.pointerType === 'touch') {
      const t = touches.get(e.pointerId); if (!t) return; const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY; mouse.x = t.x; mouse.y = t.y; if (hyp(t.x - t.sx, t.y - t.sy) > 9) t.moved = true;
      const slide = f => { const k = unit() * f; view.pan(-dx * k, -dy * k / Math.sin(view.pitch)); };
      if (touches.size === 2) { const [a, b] = [...touches.values()], d = hyp(a.x - b.x, a.y - b.y); const w = Math.atan2(b.y - a.y, b.x - a.x); if (twist === null) twist = w; const t2 = Math.atan2(Math.sin(w - twist), Math.cos(w - twist)); if (Math.abs(t2) > TWIST) { swivel(Math.sign(t2)); twist = w; } if (pinch) view.tdist = Math.min(G.View.MAX, Math.max(G.View.MIN, view.tdist * pinch / Math.max(1, d))); pinch = d; slide(0.5); return; }
      if (!t.moved) return; clearTimeout(held); if (t.multi) { slide(1); return; } if (draws()) { if (!mouse.drag) mouse.drag = { x: t.sx, y: t.sy, b: 0 }; trace(mouse.drag, t.x, t.y); return; } if (act && act.t === 'box') { mouse.drag = { x: t.sx, y: t.sy, b: 0 }; return; }
      if (t.grab && act && act.g) { const p = view.ground(t.x - dx, t.y - dy), q = view.ground(t.x, t.y); if (p && q) { act.g.x += q.x - p.x; act.g.y += q.y - p.y; } return; } slide(1); return;
    }
    if (mouse.drag && mouse.drag.b === 0 && draws()) { const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of L.length ? L : [e]) trace(mouse.drag, q.clientX, q.clientY); }
    if (mouse.drag && mouse.drag.b === 1) { const k = unit(); view.pan((mouse.drag.x - e.clientX) * k, (mouse.drag.y - e.clientY) * k / Math.sin(view.pitch)); mouse.drag.x = e.clientX; mouse.drag.y = e.clientY; }
  });
  cv.addEventListener('pointerup', e => {
    if (e.pointerType === 'touch') {
      const t = touches.get(e.pointerId); touches.delete(e.pointerId); clearTimeout(held); pinch = 0; twist = null; if (!t || !live() || t.multi) return; if (!t.moved) taps.push({ x: t.x, y: t.y, t: 0 }); if (act && act.t === 'lay') { const d = mouse.drag || { x: t.sx, y: t.sy, b: 0 }; mouse.drag = null; if (!t.moved || act.k !== 'clear') lay(d, t.moved ? t.x : t.sx, t.moved ? t.y : t.sy); return; }
      if (act && act.t === 'box' && !(act.hold && !t.moved)) { const d = mouse.drag; mouse.drag = null; if (d) { const more = act.add; act = null; boxSelect(d, t, more); } else if (!t.moved) gatherUp(under(t.x, t.y)); return; } if (act && act.hold) act = null;
      if (act && act.t === 'place') { if (t.moved) return; if (act.g && onGhost(t)) putDown(act.g); else act.g = view.ground(t.x, t.y) || act.g; return; } if (!t.moved) tap(t.x, t.y); return;
    }
    const d = mouse.drag; mouse.drag = null; if (!d || !live()) return; const moved = hyp(e.clientX - d.x, e.clientY - d.y) > 6;
    if (d.b === 0 && act && act.t === 'lay') { lay(d, e.clientX, e.clientY); return; }
    if (d.b === 0) { if (moved && !act) boxSelect(d, { x: e.clientX, y: e.clientY }, e.shiftKey); else { const n = performance.now(); leftClick(e.clientX, e.clientY, e.shiftKey, n - lastTap < 320, e.ctrlKey || e.metaKey); lastTap = n; } } else if (d.b === 2) rightClick(e.clientX, e.clientY, e.ctrlKey || e.metaKey);
  });
  cv.addEventListener('pointercancel', e => { touches.delete(e.pointerId); clearTimeout(held); mouse.drag = null; if (act && act.hold) act = null; });
  // While Select is on, a tap adds one unit or takes it out again. A tap on empty ground is the end of it
  function gatherUp(e) { if (!e || !e.unit || e.p !== ME) { act = null; return; } for (const o of chosen()) if (!o.unit || o.p !== ME) sel.delete(o.id); if (!sel.delete(e.id)) sel.add(e.id); act.add = true; G.audio.play('click', 0.35); info(); }
  $('btn-box').onclick = e => { act = { t: 'box' }; G.audio.play('click', 0.5); e.currentTarget.blur(); };
  // By touch, a line over the panel says what the next tap does. There is no Escape or right-click to get out of it
  const DOES = { place: 'Drag it into place', box: 'Drag a box, or tap units to add', amove: 'Tap where to attack', force: 'Tap what to destroy', guard: 'Tap who to follow', rally: 'Tap where new units gather', patrol: 'Tap each corner', super: 'Tap a target', jump: 'Tap where to land', repair: 'Tap a building to repair', sell: 'Tap a building to sell' };
  let doing = null, putKey = '';
  function does() {
    const on = touchy && mode === 'play' && !!act, key = on ? act.t + (act.k || '') : ''; $('btn-box').hidden = !touchy || mode !== 'play' || on; $('do-yes').classList.toggle('no', on && act.t === 'place' && !(view.ghost && view.ghost.ok));
    const L = touchy && slim() && mode === 'play' && !act ? ['bld', 'def'].map(q => me().q[q]).filter(q => q && q.ready).map(q => q.type) : []; if (L.join() !== putKey) { putKey = L.join(); const p = $('puts'); p.hidden = !L.length; p.replaceChildren(...L.map(k => { const b = document.createElement('button'); b.textContent = 'Place ' + B[k].name.toLowerCase(); b.onclick = () => clickItem(k, 1); return b; })); } // saves opening the drawer again
    if (key === doing) return; doing = key; const yes = on && { place: 'Build here', box: 'All on screen', patrol: 'Set off' }[act.t]; $('dock').classList.toggle('acting', on); $('do-say').hidden = $('do-no').hidden = !on; $('do-yes').hidden = !yes; if (!on) return; $('do-say').textContent = act.t === 'lay' ? act.k === 'clear' ? 'Tap where to clear mines' : 'Tap a square, or drag' : DOES[act.t] || ''; $('do-yes').textContent = yes || ''; $('do-no').textContent = act.t === 'lay' && act.k !== 'clear' ? 'Done' : 'Cancel';
  }
  $('do-no').onclick = () => { act = null; mouse.drag = null; }; $('do-yes').onclick = () => { if (!act) return; if (act.t === 'place') putDown(act.g || { x: view.x, y: view.z }); else if (act.t === 'patrol') setOff(); else if (act.t === 'box') { act = null; boxSelect({ x: 0, y: 0 }, { x: view.w - side(), y: view.h }); } };
  function tap(x, y) { const e = under(x, y), n = performance.now(), dbl = n - lastTap < 350; lastTap = n; if (act || !army().length || (e && e.p === ME && ['move', 'guard'].includes(meaning(e)))) { leftClick(x, y, false, dbl); if (!e && !act && !army().length) { sel.clear(); info(); } } else order(view.ground(x, y), e); }
  // How much one turn of the wheel zooms. A trackpad sends a stream of small steps instead of a few big ones, and a pinch arrives as a wheel with Ctrl held.
  const notch = e => { const d = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 33 : 1); return Math.sign(e.deltaY) * Math.min(0.14, e.ctrlKey ? d * 0.01 : d < 50 ? d * 0.0022 : d * 0.0016 + 0.03); };
  const zoom = k => { view.tdist = Math.min(G.View.MAX, Math.max(G.View.MIN, view.tdist * Math.exp(k))); };
  addEventListener('wheel', e => {
    if (e.ctrlKey && ['play', 'done', 'look'].includes(mode) && !(e.deltaY > 0 && window.visualViewport && visualViewport.scale > 1.01)) e.preventDefault(); // in a battle a pinch must not magnify the page, but one that is magnified already can be put back
    if (live() && (e.target === cv || e.ctrlKey)) zoom(notch(e));
  }, { passive: false });

  addEventListener('keydown', e => {
    if (!['play', 'look'].includes(mode) || (e.target.tagName === 'INPUT' && e.target.type !== 'range')) return; const k = e.key.toLowerCase(), code = e.code; if (/^arrow/.test(k)) { keys[k] = true; e.preventDefault(); return; } if (mode === 'look' && k === 'escape') G.editor.back(); if (mode === 'look' && k === 'v' && !e.repeat && !e.ctrlKey && !e.metaKey) swivel(e.shiftKey ? -1 : 1); if (mode !== 'play') return;
    if (G.ride.on && !$('pause').open) { G.ride.key(e); return; }
    if (k === 'tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !$('pause').open) { e.preventDefault(); if (!e.repeat) wide(); return; }
    if (G.warmap.on) { if (k === 'escape') { e.preventDefault(); act = null; G.warmap.close(); return; } if (k === 'enter' && act && act.t === 'patrol') { setOff(); return; } if (!/^[ahfvy ]$/.test(k) && !/^Digit/.test(code)) return; G.warmap.touch(); } // the map takes few keys: groups, attack-move, base, last alert, turning, support
    if (k === 'escape') { e.preventDefault(); if ($('pause').open) unpause(); else if (act) act = null; else if (sel.size) { sel.clear(); info(); } else pause(); return; } if ($('pause').open) return; if (/^[-=+_]$/.test(k) && !e.ctrlKey && !e.metaKey) { zoom(/[-_]/.test(k) ? 0.12 : -0.12); e.preventDefault(); return; } if (e.repeat) return;
    const d = /^Digit([1-9])$/.exec(code); if (d) { const n = d[1]; if (e.ctrlKey || e.metaKey || e.shiftKey) { group(n); e.preventDefault(); } else if (!e.altKey) combo(n); G.warmap.touch(); return; }
    if (k === 'enter' && act && act.t === 'patrol') { setOff(); e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (code === 'Digit0') { autopilot(); return; }
    const f = { a: () => { if (army().some(u => u.w)) act = { t: 'amove' }; }, s: stop, d: deploy, c: drive, u: empty, z: () => aimLay('wall'), m: () => aimLay('mine'), n: () => aimLay('clear'), g: mendAtDepot, l: aimFollow, j: aimJump, b: bedIn, o: explore, k: aimPatrol, f: aimMissile, y: sendDrone, r: () => { if (!turn()) toggle('repair'); }, x: () => toggle('sell'), q: () => pickTab('bld'), w: () => pickTab('def'), e: () => pickTab('inf'), t: () => pickTab('veh'), h: () => { const b = sim.blds.find(q => q.p === ME && q.type === 'hq') || sim.blds.find(q => q.p === ME); if (b) view.look(b.x, b.y); }, ' ': () => { if (alertAt) view.look(alertAt.x, alertAt.y); }, p: pause, v: () => swivel(e.shiftKey ? -1 : 1), i: () => G.tree.open() }[k]; if (f) { f(); e.preventDefault(); }
  });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

  // ---------- pause and options ----------
  function pause() { // online, the menu opens but the battle goes on
    if (mode !== 'play' || $('pause').open) return; paused = !net; save(); options(); $('p-full').hidden = G.phone.whole; $('p-tree').hidden = !slim(); $('p-auto').hidden = !slim() || !canAuto(); $('p-auto').textContent = me().auto ? 'Autopilot off' : 'Autopilot'; $('pause').querySelector('h2').textContent = net ? 'Menu' : 'Paused'; $('pause').querySelector('.note').textContent = net ? 'The battle carries on while this is open. ' + (out ? 'You can leave without changing it.' : many() ? 'Leaving destroys your forces.' : 'Leaving gives your friend the win.') : 'Your battle saves itself in this browser every few seconds.'; $('p-hold').hidden = !net; $('p-hold').textContent = many() ? 'Pause for everyone' : 'Pause for both'; $('p-quit').textContent = net ? (out ? 'Leave battle' : 'Surrender') : setup.test ? 'Back to editor' : 'Main menu'; $('pause').showModal(); }
  function unpause() { paused = false; $('pause').close(); prev = performance.now(); if (G.ride.on) G.ride.lock(); }
  $('btn-menu').onclick = pause; $('p-go').onclick = unpause; $('pause').addEventListener('cancel', e => { e.preventDefault(); unpause(); }); $('p-quit').onclick = () => { if (net) { if (!out) cmd({ t: 'resign' }); G.online.leave(); } save(); unpause(); leave(); }; $('p-hold').onclick = () => { unpause(); if (net) net.say({ t: 'pause', on: true }); }; $('p-full').onclick = () => G.phone.full(); $('p-tree').onclick = () => G.tree.open(); $('p-auto').onclick = () => { unpause(); autopilot(); };
  const LEVELS = [[0, 'Off'], [0.35, 'Low'], [0.7, 'Mid'], [1, 'High']], level = v => v <= 0 ? 0 : v < 0.5 ? 0.35 : v < 0.85 ? 0.7 : 1;
  function options() {
    const rows = [net ? null : ['Game speed', 'speed', [[0.7, 'Slow'], [1, 'Normal'], [1.5, 'Fast']]], touchy ? null : ['Orders', 'classic', [[false, 'Right-click'], [true, 'Classic left-click']]], ['Graphics', 'gfx', [['auto', 'Auto'], ['high', 'High'], ['low', 'Low']]], ['Frame rate', 'fps', [[false, 'Hide'], [true, 'Show']]], touchy ? null : ['Edge scrolling', 'edge', [[true, 'On'], [false, 'Off']]], ['Voices', 'voice', [[true, 'On'], [false, 'Off']]], ...(touchy ? [['Sound', 'sound', LEVELS], ['Music', 'music', LEVELS]] : [])].filter(Boolean); // a slider at nothing is hard to catch hold of with a finger
    $('opts').innerHTML = rows.map((r, i) => `<div><span>${r[0]}</span><div class="seg">${r[2].map((o, j) => `<button id="o-${i}-${j}" class="${(r[2] === LEVELS ? level(opt[r[1]]) : opt[r[1]]) === o[0] ? 'on' : ''}">${o[1]}</button>`).join('')}</div></div>`).join('') + (touchy ? [] : ['sound', 'music']).map(k => `<div><label for="o-${k}">${k === 'sound' ? 'Sound' : 'Music'}</label><input id="o-${k}" type="range" min="0" max="1" step="0.05" value="${opt[k]}"></div>`).join('') + (G.phone.ios ? '<p class="note">An iPhone or iPad stops the music whenever the voice speaks, so only one of them can be on.</p>' : '');
    rows.forEach((r, i) => r[2].forEach((o, j) => $(`o-${i}-${j}`).onclick = () => { opt[r[1]] = o[0]; if (r[1] === 'voice' && o[0] && G.phone.ios) opt.music = 0; G.audio.init(); keep(); options(); })); if (!touchy) for (const k of ['sound', 'music']) $('o-' + k).oninput = e => { opt[k] = +e.target.value; G.audio.init(); keep(); };
  } function gfx() { view.level(opt.gfx === 'low' ? 4 : 0); frames = 0; slow = 0; rose = false; wait = 900; layout(); $('fps').hidden = !opt.fps; }
  function keep() { if (G.phone.ios && opt.music > 0) opt.voice = false; store.set('opt', opt); if (gfxWas !== opt.gfx + opt.fps) { gfxWas = opt.gfx + opt.fps; gfx(); } G.audio.apply({ sound: opt.sound, music: opt.music, voice: opt.voice }); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else prev = performance.now(); });

  // ---------- overlay: health bars, drag box ----------
  function overlay(dt) {
    const k = over.width / view.w; oc.setTransform(k, 0, 0, k, 0, 0); oc.clearRect(0, 0, view.w, view.h); if (G.ride.on) { G.ride.hud(oc, dt); return; } const s = view.h / (2 * Math.tan(view.cam.fov * Math.PI / 360)) / view.dist, w = view.world, P = me();
    const bar = (x, y, wd, f, c, h = 5) => { oc.fillStyle = '#0b100fd0'; oc.fillRect(x - wd / 2 - 1, y - 1, wd + 2, h + 2); oc.fillStyle = c; oc.fillRect(x - wd / 2, y, Math.max(0, wd * f), h); }, hc = f => f > 0.6 ? '#8fdc4f' : f > 0.3 ? '#f2bd45' : '#ee4b32';
    for (const e of sim.units) { if (e.dead) continue; const on = sel.has(e.id), rank = e.rank && e.p === ME; if (!on && hover !== e.id && !rank) continue; if (!view.seen(e)) continue; const p = view.project(e.x, view.floor(e, e.x, e.y) + view.alt(e) + view.models[e.type].top, e.y); if (p.x < -40 || p.x > view.w + 40) continue; const wd = Math.max(18, e.r * 2 * s); if (on || hover === e.id) { bar(p.x, p.y - 6, wd, e.hp / e.max, hc(e.hp / e.max)); if (ORE[e.type] && e.p === ME) bar(p.x, p.y + 1, wd, e.cargo / G.data.LOAD, '#f2bd45', 3); } if (rank) { oc.strokeStyle = '#ffd95a'; oc.lineWidth = 2; for (let i = 0; i < e.rank; i++) { oc.beginPath(); oc.moveTo(p.x + wd / 2 - 1, p.y + 9 - i * 5); oc.lineTo(p.x + wd / 2 + 4, p.y + 5 - i * 5); oc.lineTo(p.x + wd / 2 + 9, p.y + 9 - i * 5); oc.stroke(); } } }
    { const b = chosen()[0], q = b && !b.unit && b.p === ME && OUTLETS.includes(b.type) && several(b) && sim.outlet(ME, b.type); if (q && view.seen(q)) { const p = view.project(q.x, view.models[q.type].top + 0.25, q.y); oc.font = '600 14px "Barlow Semi Condensed", sans-serif'; oc.textAlign = 'center'; oc.lineWidth = 3; oc.strokeStyle = '#000b'; oc.fillStyle = '#ffd257'; oc.strokeText('Primary', p.x, p.y - 16); oc.fillText('Primary', p.x, p.y - 16); } }
    for (const b of sim.bricks.length ? sim.blds.concat(sim.bricks) : sim.blds) { const on = sel.has(b.id) || hover === b.id || (act && (act.t === 'repair' || act.t === 'sell') && b.p === ME && (b.type !== 'wall' || b.hp < b.max)); const up = b.ruin && b.hp > 0 && (view.viewer < 0 || P.vis[(b.y | 0) * N + (b.x | 0)]); if (!on && !b.fix && !up || (b.ruin && !b.hp) || !view.seen(b)) continue; const p = view.project(b.x, view.kind(b).top + 0.25, b.y), wd = b.w * s * 0.9; bar(p.x, p.y - 8, wd, b.hp / b.max, up ? '#8fc4ff' : hc(b.hp / b.max), 6); if (up || (b.fix && b.p === ME && b.type !== 'wall')) { oc.fillStyle = '#bfe0ff'; oc.font = '600 14px "Barlow Semi Condensed",sans-serif'; oc.textAlign = 'center'; oc.fillText('Repairing', p.x, p.y - 13); } }
    for (const b of sim.spans) { const on = sel.has(b.id) || hover === b.id; if (!b.hp || !(on || b.dead) || !(view.viewer < 0 || P.vis[(b.y | 0) * N + (b.x | 0)] || on)) continue; const p = view.project(b.x, 0.7, b.y); if (!p.ok || p.x < -80 || p.x > view.w + 80) continue; bar(p.x, p.y - 8, 3 * s, b.hp / b.max, b.dead ? '#8fc4ff' : hc(b.hp / b.max), 6); if (b.dead && b.hp > 0) { oc.fillStyle = '#bfe0ff'; oc.font = '600 14px "Barlow Semi Condensed",sans-serif'; oc.textAlign = 'center'; oc.fillText('Mending', p.x, p.y - 13); } }
    const word = (t, x, y, c) => { oc.font = '600 16px "Barlow Semi Condensed", sans-serif'; oc.textAlign = 'center'; oc.lineWidth = 3; oc.strokeStyle = '#000b'; oc.fillStyle = c; oc.strokeText(t, x, y); oc.fillText(t, x, y); };
    // What a building of somebody else's is, over the building itself: selected, or under the pointer, since with units selected a click may be an attack
    for (const i of new Set([...sel, hover])) { const b = i && sim.get(i); if (!b || b.unit || b.deck || b.dead || b.p < 0 || b.p === ME || (b.type === 'wall' && !sel.has(i)) || !view.seen(b)) continue; const p = view.project(b.x, view.kind(b).top + 0.25, b.y); if (p.ok) word(sim.defOf(b).name, p.x, p.y - (sim.bombs.some(q => q.id === i) ? 40 : 16), '#fff'); }
    for (const h of rivals()) { const p = view.project(h.x, w.raw(h.x, h.y) + 0.5, h.y); if (!p.ok || p.x < -80 || p.x > view.w + 80 || p.y < -40 || p.y > view.h + 40) continue; oc.beginPath(); oc.arc(p.x, p.y, 11, 0, 7); oc.fillStyle = h.color; oc.fill(); oc.lineWidth = 3; oc.strokeStyle = '#fff'; oc.stroke(); word(h.name, p.x, p.y - 20, '#fff'); if (!h.last) word('Hidden until one of yours sees it', p.x, p.y + 32, '#fff'); }
    for (const q of sim.bombs) { const b = sim.get(q.id); if (!b || !view.seen(b) || !(view.viewer < 0 || sim.ally(ME, q.p) || sim.ally(ME, sim.who(b)))) continue; const p = view.project(b.x, view.kind(b).top + 0.25, b.y); if (p.ok) word(`Explosives: ${Math.max(0, Math.ceil((q.at - sim.tick) / TPS))}`, p.x, p.y - 20, '#ff7a5e'); } // how long there is left to do something about it
    if (view.plot && view.plot.ok && act && act.t === 'lay') { const c = act.k === 'wall' ? B.wall.cost : LAY[act.k].cost, n = view.plot.cells.length; word(`$${n * c}`, mouse.x, mouse.y - 18, n * c > P.credits ? '#ff7a5e' : '#fff'); }
    // Who is inside: a pip for each place, over what you hold or have the pointer on
    if (sim.held || sel.size) for (const L of [sim.units, sim.blds]) for (const e of L) {
      const n = sim.defOf(e).seats, on = sel.has(e.id) || hover === e.id; if (!n || e.dead || e.ruin) continue; const own = e.men.length > 0 && known(e) === ME, empty = e.type === 'house' ? known(e) < 0 : e.p === ME && !e.men.length; if (!own && !(on && empty && sel.size)) continue; const M = own ? e.men : []; const p = view.project(e.x, (e.unit ? view.floor(e, e.x, e.y) + view.alt(e) : w.raw(e.x, e.y)) + view.kind(e).top + 0.25, e.y); if (!p.ok || p.x < -40 || p.x > view.w + 40) continue;
      for (let i = 0; i < n; i++) { const u = M[i], x = p.x + (i - (n - 1) / 2) * 9, y = p.y - 20; oc.fillStyle = '#0b100fd0'; oc.fillRect(x - 4, y - 4, 8, 9); oc.fillStyle = u ? hc(u.hp / u.max) : '#5a625c'; oc.fillRect(x - 2.5, y - 2.5, 5, 6); }
    }
    const d = mouse.drag; if (d && d.b === 0 && (!act || act.t === 'box') && hyp(mouse.x - d.x, mouse.y - d.y) > 6) { oc.fillStyle = '#ffffff1c'; oc.strokeStyle = '#fff'; oc.lineWidth = 1.5; oc.fillRect(d.x, d.y, mouse.x - d.x, mouse.y - d.y); oc.strokeRect(d.x, d.y, mouse.x - d.x, mouse.y - d.y); } echoes(dt); void P;
  }
  const cur = (svg, x, y, fb) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" fill="none" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`)}") ${x} ${y}, ${fb}`;
  const two = (p, c) => `<path d="${p}" stroke="#101514" stroke-width="5"/><path d="${p}" stroke="${c}" stroke-width="2.500"/>`;
  const CUR = { attack: cur(two('M16 3v8M16 21v8M3 16h8M21 16h8M16 7a9 9 0 100 18 9 9 0 000-18', '#ff5a40'), 16, 16, 'crosshair'), move: cur(two('M9 6l7 6 7-6M9 26l7-6 7 6', '#a8ee6a'), 16, 16, 'pointer'), enter: cur(two('M16 4v15M10 13l6 6 6-6M5 20v7h22v-7', '#f8cd5a'), 16, 19, 'pointer'), pick: 'pointer', no: 'not-allowed', sell: cur(two('M20 9c-2-3-9-3-9 1s10 3 10 8-8 5-11 1M16 4v24', '#f8cd5a'), 16, 16, 'pointer'), repair: cur(two('M6 26l11-11M15 9a6 6 0 018-4l-4 4 1 4 4 1 4-4a6 6 0 01-8 8', '#9fd0ff'), 6, 26, 'pointer') };
  function cursor() {
    if (!live() || touchy) return; let c = 'default'; const e = under(mouse.x, mouse.y); hover = e ? e.id : null;
    if (act) { c = act.t === 'place' ? 'default' : act.t === 'lay' || act.t === 'patrol' || act.t === 'jump' || act.t === 'rally' ? 'crosshair' : act.t === 'guard' ? (e && e.unit && sim.ally(ME, e.p) ? CUR.enter : 'crosshair') : act.t === 'super' || act.t === 'amove' || (act.t === 'force' && canForce(past(view.ground(mouse.x, mouse.y), e))) ? CUR.attack : e && !e.unit && e.p === ME ? CUR[act.t] : CUR.no; } else { const m = meaning(e); if (e && e.p === ME && (!m || m === 'move' || m === 'guard')) c = CUR.pick; else if (m) c = m === 'attack' ? CUR.attack : m === 'move' ? CUR.move : CUR.enter; else if (e) c = CUR.pick; } if (cv.style.cursor !== c) cv.style.cursor = c;
  }

  // ---------- frame ----------
  const side = () => mode === 'menu' || mode === 'look' || G.ride.on || slim() ? 0 : $('side').offsetWidth;
  function layout() { const w = innerWidth, h = innerHeight; view.resize(w, h, true); cv.style.width = w + 'px'; cv.style.height = h + 'px'; const r = Math.min(2, devicePixelRatio || 1); over.width = w * r; over.height = h * r; over.style.width = w + 'px'; over.style.height = h + 'px'; const mw = slim() ? 112 : Math.max(100, side() - 22); mini.width = mw * r; mini.height = Math.round(mw * 0.74) * r; mini.style.height = Math.round(mw * 0.74) + 'px'; // keep the point of interest in the part of the canvas you can see
    const off = side() / 2; view.cam.setViewOffset(w, h, off, 0, w, h); }
  addEventListener('resize', layout);
  function scroll(dt) {
    let x = 0, y = 0; if (keys.arrowleft) x--; if (keys.arrowright) x++; if (keys.arrowup) y--; if (keys.arrowdown) y++;
    if (opt.edge && mouse.in && !touchy && !G.warmap.on && !mouse.mini && !(mouse.drag && mouse.drag.b === 1)) { const m = 8; if (mouse.x <= m) x--; if (mouse.x >= innerWidth - m) x++; if (mouse.y <= m) y--; if (mouse.y >= innerHeight - m) y++; } if (x || y) { const s = view.dist * 0.85 * dt; view.pan(x * s, y * s * 1.25); }
  }
  function catchUp(ms) { // after a reload or a dropped line, or in a hidden tab: run the turns we are behind without showing them
    const t0 = performance.now(); let end = null, fell = false; while (net.lead(sim) > 2 && performance.now() - t0 < ms) { net.step(sim); for (const e of sim.ev) if (e.t === 'over') end = e; else if (e.t === 'defeat' && e.p === ME) fell = true; sim.ev.length = 0; } if (fell && !end && !out) fallen(); if (end) finish(end);
  }
  const STILL = /[?&]still/.test(location.search); // tests step the clock themselves
  let uiT = 0;
  function frame(now) {
    if (!STILL) requestAnimationFrame(frame); const raw = Math.max(0, Math.min(0.25, (now - prev) / 1000)); prev = now; if (mode === 'load' || mode === 'edit' || mode === 'menu' || !sim) return; if (mode === 'look') { scroll(raw); view.draw(1, raw); return; } let al = 1;
    if (net) {
      if (net.lead(sim) > 60) catchUp(30); $('load').hidden = net.lead(sim) <= 60; if (!$('load').hidden) { acc = 0; $('load').querySelector('i').style.width = sim.tick / (net.have * G.net.TURN) * 100 + '%'; return; }
      acc += raw * net.pace(sim); let n = 0; while (acc >= 1 / TPS && n++ < 8) { if (!net.step(sim)) { acc = 1 / TPS; break; } acc -= 1 / TPS; events(); } if (n >= 8) acc = 0; al = Math.min(1, acc * TPS); if (mode === 'play') scroll(raw);
    } else if (!paused && !G.rescue.on) { acc += raw * (G.ride.on ? 1 : opt.speed); let n = 0; while (acc >= 1 / TPS && n++ < 8) { G.ride.tick(); sim.step(); acc -= 1 / TPS; events(); if (mode !== 'play' && mode !== 'done') break; } if (n >= 8) acc = 0; al = Math.min(1, acc * TPS); if (mode === 'play' && !G.ride.on) scroll(raw); G.ride.frame(raw); }
    view.ghost = view.aim = view.plot = null; if (act && act.t === 'patrol' && !roamers().length) act = null; if (act && act.t === 'rally' && !outlets().length) act = null; $('turn').hidden = !(mode === 'play' && act && act.t === 'place' && B[act.type].spin); view.path = act && act.t === 'patrol' ? act.pts : null; view.todo = mode === 'play' ? own().filter(u => u.ord.t === 'lay').flatMap(u => [u.ord, ...(u.ord.next || [])].flatMap(o => o.todo)) : []; if (act && act.t === 'lay' && mode === 'play') { if (act.k === 'wall' ? !sim.allowed(ME, 'wall') : !diggers().length) act = null; else { const d = mouse.drag && mouse.drag.b === 0 ? mouse.drag : null, g = (d || (touchy ? act.k === 'clear' : mouse.x < innerWidth - side())) && view.ground(mouse.x, mouse.y); if (g && act.k === 'clear') view.aim = { x: g.x, y: g.y, r: 4 }; else if (g) { if (d) trace(d, mouse.x, mouse.y); const all = d ? drawn(d) : [cellAt(g)], L = sim.trail(ME, act.k, all), got = new Set(L); view.plot = { cells: L, ok: L.length > 0, bad: all.filter(i => act.k === 'wall' ? !got.has(i) : !sim.canLay(ME, i)) }; } } } if (act && mode === 'play') { const g = act.g || (mouse.x < innerWidth - side() || touchy) ? act.g || view.ground(mouse.x, mouse.y) : null; if (g && act.t === 'place') { if (!me().q[B[act.type].q] || me().q[B[act.type].q].type !== act.type) act = null; else { const s = spot(act.type, g); view.ghost = { type: act.type, x: s.x, y: s.y, r: facing(act.type), ok: sim.canPlace(ME, act.type, s.x, s.y, facing(act.type)) }; } } if (g && act && act.t === 'super') view.aim = g; }
    does(); if (G.warmap.on) G.warmap.tick(now);
    if (!G.rescue.on) view.draw(al, paused ? 0 : raw); G.ride.look();
    overlay(paused ? 0 : raw); if ((uiT += raw) > 0.1) { uiT = 0; { const t = $('truce'), left = sim.truce ? sim.truce - sim.tick : 0; t.hidden = !left; if (left) { t.querySelector('b').textContent = clock(left + TPS - 1); t.classList.toggle('soon', left <= 60 * TPS); peace(); } } pilots(); if (!G.ride.on) { sidebar(); cursor(); } } if (now - lastSave > 10000) { lastSave = now; save(); }
    // Give the machine less to draw if it is struggling, and try more again once it has been smooth for a while.
    if (raw < 0.2) {
      slow = slow * 0.95 + raw * 0.05; frames++; const lv = view.lv || 0, set = n => { view.level(n); frames = 0; slow = 0.016; layout(); };
      if (opt.gfx === 'auto') {
        if (frames > 90 && slow > 0.024 && lv < 5) { if (rose && frames < 600) wait = Math.min(wait * 3, 40000); rose = false; set(lv + 1); } // the step up was too much: wait longer before the next try
        else if (lv && frames > wait && slow < 0.0185) { rose = true; set(lv - 1); }
      }
      if (opt.fps && frames % 20 === 0) $('fps').textContent = Math.round(1 / Math.max(0.001, slow)) + ' fps, drawn at ' + Math.round(100 * view.ratio / Math.min(2, devicePixelRatio || 1)) + '%' + (view.lv ? ', detail ' + ['', 'slightly lower', 'lower', 'low', 'very low', 'lowest'][view.lv] : '') + (navigator.standalone ? `, page ${innerHeight} of ${screen.height}` : '') + (touchy ? ', sound ' + G.audio.state() : ''); // an iPhone doesn't always give the page the whole screen
    }
  }

  // what js/online.js needs from the page
  G.page = { opt, keep, note, kind: setKind, preview: lobbyMap, seats, swatches, press, cards, maps: playable, fresh: id => { delete maps[id]; draw = toss(); }, mapOf: id => ({ id, map: docOf(id) || id, seed: need(id).m.seed, draw }), get mode() { return mode; }, get sim() { return sim; }, get setup() { return setup; }, get net() { return net; }, get paused() { return paused; }, tell: tellOf, battles, pickUp, resume: resumeCard, remap() { for (const k in maps) if (!MAPS[k]) delete maps[k]; pick(); G.editor.refresh(); }, begin: (s, link) => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); begin(s, null, link); }, menu() { home(); pick(); }, hidden() { if ((document.hidden || performance.now() - prev > 700) && net && (mode === 'play' || (mode === 'done' && !sim.over))) catchUp(80); /* covered windows may stop drawing without saying they are hidden */ } };
  G.debug = { get net() { return net; }, get me() { return ME; }, get sim() { return sim; }, view, cmd, sel, get echo() { return echo; }, get act() { return act; }, set act(v) { act = v; }, frame, begin, get mode() { return mode; } };
  G.ride.init({ touch: () => touchy, view, cmd, notch, canvas: cv, note, pause, sim: () => sim, me: () => ME, auto: autopilot, live: () => (mode === 'play' || mode === 'done') && !paused,
    changed(id) { cv.style.cursor = G.ride.on ? 'none' : 'default'; hover = null; layout(); if (!sim || mode !== 'play') return; if (id && sim.get(id)) choose([sim.target(id)]); else info(); } });
  G.editor.init({
    view, start, colors: () => G.roster.cast('four', [{ color: opt.color }]).map(p => hex(p.color)),
    changed(id) { if (id) opt.map = 'my:' + id; for (const k in maps) if (!MAPS[k]) delete maps[k]; listMaps(); if (id || mode === 'menu') pick(); },
    edit() { mode = 'edit'; body.className = 'menu'; }, leave: () => { home(); pick(); }, picked: () => { home(); openMap(); },
    look(doc) { mode = 'look'; body.className = 'menu look'; sim = new G.Sim({ map: doc, seed: 1, credits: 0, players: G.roster.cast(doc.bases === 4 ? 'four' : 'duel', [{ color: opt.color }]).map(p => ({ name: '', color: p.color, ai: null })) }); view.load(sim, -1); view.look(N / 2, N / 2); view.dist = view.tdist = 40; layout(); },
  });
  G.rescue.init({
    view, save, get mode() { return mode; }, get net() { return net; }, kept: () => (mode === 'play' || mode === 'load') && !net && !setup.test, again: () => { if (battles().length) $('btn-resume').click(); },
    back() { // the picture is there again. The sidebar's pictures come from the same place, so they may have come out empty
      for (const L of [shots, faced]) for (const k in L) delete L[k]; if (opt.gfx === 'auto') { view.level(Math.max(view.lv || 0, 2)); frames = slow = 0; rose = false; wait = 12000; } // with less to draw for some minutes, in case that was the trouble
      layout(); prev = performance.now(); if (sim && setup && (mode === 'play' || mode === 'done')) { art = view.cameos(setup.players[ME].color, 144, 104); listed = ''; drawGrid(); info(); }
    },
  });
  keep(); menu(); G.audio.apply({ sound: opt.sound, music: opt.music, voice: opt.voice }); home(); G.editor.arrive(); G.rescue.arrive();
  if (!STILL) requestAnimationFrame(frame);
})(globalThis.G = globalThis.G || {});
