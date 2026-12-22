// The online screens: invite link, lobby, waiting messages, rejoining. The battle itself is kept in step by js/net.js.
(function (G) {
  const { COLORS, FAC, DIFF } = G.data, P = G.page, { opt } = P, R = G.roster, { KINDS } = R, $ = id => document.getElementById(id), hex = c => '#' + COLORS[c].hex.toString(16).padStart(6, '0');
  const keep = (k, v) => { try { if (v) sessionStorage.setItem('im.' + k, JSON.stringify(v)); else sessionStorage.removeItem('im.' + k); } catch (e) { /* private mode */ } }, kept = k => { try { return JSON.parse(sessionStorage.getItem('im.' + k)); } catch (e) { return null; } };
  const last = { get() { try { const s = JSON.parse(localStorage.getItem('im.seat')); return s && Date.now() - s.at < 3 * 3600e3 ? s : null; } catch (e) { return null; } }, set(s) { try { if (s) localStorage.setItem('im.seat', JSON.stringify(Object.assign({ at: Date.now() }, s))); else localStorage.removeItem('im.seat'); } catch (e) { /* private mode */ } } };
  let net = null, room = null, setup = null, draft = null, hold = null, lost = 0, timer = 0, making = false; const away = new Set();
  const who = i => { const p = setup && setup.players.find(q => q.seat === i); return (p ? p.name : room && room.seats[i] && name(room.seats[i].me, i)) || 'your friend'; };
  const name = (me, i) => typeof me.name === 'string' && me.name.trim() ? me.name.trim().slice(0, 16) : ['Commander', 'Challenger', 'Contender', 'Rival'][i] || 'Player', col = me => Number.isInteger(me.color) && COLORS[me.color] ? me.color : 0;
  const me = () => ({ name: opt.name || '', color: opt.color, fac: opt.fac, team: opt.team }), say = t => { $('l-say').textContent = t; };
  const fac = me => typeof me.fac === 'string' && Object.prototype.hasOwnProperty.call(FAC, me.fac) ? me.fac : Object.keys(FAC)[0];
  const crowd = () => room ? room.seats.map((s, i) => s && { name: name(s.me, i), color: col(s.me), fac: fac(s.me), team: s.me.team, seat: i, s }).filter(Boolean) : [];
  // What the host has chosen, as every page reads it: the kind of battle, and everyone in it, computers included.
  function plan() { const d = (net && net.side === 0 ? draft : room && room.draft) || {}, people = crowd(), kind = R.fit(d.kind, people.length), m = d.map; return { d, people, kind, L: R.cast(kind, people, d.diff, 'any', m && typeof m === 'object' ? m.bases || 2 : KINDS[kind].n) }; }

  const TROUBLE = { gone: 'That battle has ended, or the link is wrong. Ask your friend for a new one.', full: 'That battle is full, or it has already started.', down: 'The online server is not answering. Try again in a minute.', busy: 'The online server is full. Try again in a minute.', updated: 'The game was updated while you were away, so this battle can\'t be picked up again.', bad: 'The online server did not understand this page. Reload and try again.', rules: 'You and your friends have different versions of the game. Everyone reload the page, then open the link again.' };
  function fail(why) { stop(); say(TROUBLE[why] || TROUBLE.down); draw(); if (!$('lobby').open) { if (P.mode !== 'menu') P.menu(); $('lobby').showModal(); } }
  function stop() { if (net) net.dead = true; net = room = hold = null; making = false; keep('seat'); last.set(null); banner(); if (/join=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); }

  async function open(what, code) {
    if (making || net) return; making = true; if (!$('lobby').open) $('lobby').showModal(); say(what === 'new' ? 'Making your invite link.' : 'Joining your friend.'); draw();
    try { const seat = await G.net.Net.make(what, me(), code); making = false; keep('fresh'); link(seat); }
    catch (e) { making = false; if (e.no === 'rules') { stale(code); return; } fail(e.no || 'down'); }
  }
  // One of the two pages is from before an update. Reload this one once; the relay tells the other to do the same.
  function stale(code) {
    const n = kept('fresh') || 0; if (n >= 4) { keep('fresh'); fail('rules'); return; }
    keep('fresh', n + 1); say('The game has just been updated. Getting the latest version.'); if (code) location.hash = 'join=' + code; setTimeout(() => location.reload(), n ? 4000 : 300);
  }
  function link(seat) {
    keep('seat', seat); last.set(seat); net = new G.net.Net(seat, m => { if (net && net.key === seat.key) hear(m); });
    if (seat.side === 0) { draft = kept('draft') || Object.assign(P.mapOf(P.maps().includes(opt.map) ? opt.map : 'bridges'), { kind: opt.kind, diff: opt.diff }); net.say({ t: 'draft', draft }); } net.say({ t: 'me', me: me() });
  }

  function hear(m) {
    if (m.t === 'turn') { P.hidden(); return; }
    if (m.t === 'link') { lost = m.on ? 0 : lost || Date.now(); banner(); draw(); }
    else if (m.t === 'room') { room = m; if (m.phase === 'lobby' && $('lobby').open && !m.seats[net.side].here) net.say({ t: 'here', here: true }); if (m.phase === 'battle') { m.seats.forEach((o, i) => { if (o && o.left && i !== net.side && !away.has(i) && P.mode === 'play' && !P.sim.over) { away.add(i); P.note(`${who(i)} has left the battle`); } }); } draw(); banner(); }
    else if (m.t === 'start') { const s = check(m.setup); if (!s) { net.say({ t: 'leave' }); fail('bad'); return; } setup = s; hold = null; away.clear(); net.who = new Map(s.players.map((p, i) => [p.seat, i]).filter(q => q[0] >= 0)); P.begin(s, net); banner(); }
    else if (m.t === 'hold' || m.t === 'go') { hold = m.t === 'hold' ? Object.assign({ at: Date.now() }, m) : null; banner(); }
    else if (m.t === 'rules') stale();
    else if (m.t === 'drift') { net.over = true; P.menu(); hold = null; banner(); G.debug.drift = m.at; $('lobby').showModal(); net.say({ t: 'here', here: true }); say('Your computers disagreed about the battle, so it had to stop. That is a fault in the game, not something you did.'); }
    else if (m.t === 'closed') { const live = P.mode === 'play'; stop(); if (live || $('lobby').open) { if (live) P.menu(); say('The host has closed the battle.'); draw(); if (!$('lobby').open) $('lobby').showModal(); } }
    else if (m.t === 'moved') { stop(); P.menu(); say('You have this battle open in another tab, so it carries on there.'); draw(); if (!$('lobby').open) $('lobby').showModal(); }
    else if (m.t === 'no') fail(m.why === 'rules' ? (stale(net.room), 'rules') : m.why);
  }
  // Another machine wrote this, so take only what makes sense. Every page must read it alike.
  function check(s) {
    try {
      if (!s || !Array.isArray(s.players) || s.players.length < 2 || s.players.length > 4 || !Number.isInteger(s.seed) || !s.map) return null; const seats = new Set(), cs = new Set();
      const players = s.players.map((p, i) => {
        const ai = typeof p.ai === 'string' && Object.prototype.hasOwnProperty.call(DIFF, p.ai) ? p.ai : null, o = { name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 24) : 'Player ' + (i + 1), color: col(p), ai, fac: fac(p), seat: ai ? -1 : p.seat };
        if (!ai && (!Number.isInteger(p.seat) || p.seat < 0 || p.seat > 3 || seats.has(p.seat))) throw new Error('a player without a seat'); if (!ai) seats.add(p.seat); if (cs.has(o.color)) throw new Error('two players of one colour'); cs.add(o.color);
        if (p.team === 1 || p.team === 2) o.team = p.team; if (Number.isInteger(p.start)) o.start = p.start; return o;
      });
      if (!seats.has(net.side) || players.every(p => p.team && p.team === players[0].team)) return null; if (G.map.gen(s.map, s.seed, players.length).starts.length < players.length) return null;
      return { map: s.map, seed: s.seed, kind: R.kindOf(s.kind), players };
    } catch (e) { console.error(e); return null; }
  }

  const seg = (id, list, on, off, f) => { const el = $(id); el.innerHTML = list.map(q => `<button class="${q[0] === on ? 'on' : ''}" aria-pressed="${q[0] === on}" ${off ? 'disabled' : ''}></button>`).join(''); [...el.children].forEach((b, i) => { b.textContent = list[i][1]; b.title = list[i][2] || ''; b.onclick = () => f(list[i][0]); }); };
  function change(o) { Object.assign(draft, o); keep('draft', draft); net.say({ t: 'draft', draft }); draw(); } // the host's choices
  function draw() {
    if (!$('lobby').open) return; const host = net && net.side === 0, live = !!(net && room), { d, people, kind, L } = plan(), K = KINDS[kind], full = people.length >= (net && net.seats || 2), bots = L.filter(p => p.ai).length, mine = L.find(p => p.seat === (net && net.side));
    if (live && host && opt.kind !== kind) { P.kind(kind); if (!P.maps().includes(d.id) && d.id) { change(P.mapOf(P.maps()[0])); return; } } // other people, other ground
    $('l-link').hidden = !host || full; for (const q of ['l-seats', 'l-kinds', 'l-maps', 'l-named', 'l-cols', 'l-facs']) $(q).hidden = !live; $('l-go').hidden = !host; $('l-team').hidden = !live || !K.teams; $('l-bots').hidden = !live || !bots || !host;
    if (net) $('l-url').value = location.href.split('#')[0] + '#join=' + net.room; if (!live) return;
    const rows = K.teams ? L.slice().sort((a, b) => a.team - b.team) : L; $('l-seats').innerHTML = rows.map(() => '<div><i></i><b></b><span></span></div>').join('');
    rows.forEach((p, q) => { const [a, b, c] = $('l-seats').children[q].children, s = p.s; a.style.background = hex(p.color); if (K.teams) a.textContent = p.team; b.textContent = s ? p.name + (p === mine ? ' (you)' : '') : p.name; c.textContent = !s ? (kind === 'duel' ? 'Waiting for a friend' : DIFF[p.ai].name + ', until a friend joins') : FAC[p.fac].name + ', ' + (!s.on ? 'not connected' : s.here ? 'ready' : 'looking at the results'); if (!s && full) c.textContent = DIFF[p.ai].name; if (!s && kind === 'duel') b.textContent = 'Empty seat'; });
    seg('l-kinds', Object.keys(KINDS).filter(k => host || k === kind).map(k => [k, KINDS[k].name, KINDS[k].tip]), kind, !host, k => { if (KINDS[k].n < people.length) { say(`${people.length} of you are here, too many for that.`); return; } P.kind(k); change(Object.assign({}, P.mapOf(P.maps().includes(d.id) ? d.id : P.maps()[0]), { kind: k })); });
    if (host && bots) seg('l-diffs', Object.keys(DIFF).map(k => [k, DIFF[k].name]), d.diff || 'normal', false, k => { opt.diff = k; P.keep(); change({ diff: k }); });
    const tell = () => { P.keep(); net.say({ t: 'me', me: me() }); draw(); };
    if (K.teams) seg('l-teams', [[1, 'Team 1'], [2, 'Team 2']], mine && mine.team, false, k => { opt.team = k; tell(); });
    seg('l-facs', Object.keys(FAC).map(k => [k, FAC[k].name, FAC[k].tip]), opt.fac, false, k => { opt.fac = k; tell(); });
    $('l-cols').innerHTML = COLORS.map((c, i) => `<button class="${mine && i === mine.color ? 'on' : ''}" aria-pressed="${!!mine && i === mine.color}" title="${c.name}" aria-label="${c.name}" style="background:${hex(i)}"></button>`).join(''); [...$('l-cols').children].forEach((b, i) => b.onclick = () => { opt.color = i; tell(); });
    const key = JSON.stringify([d, host, kind, L.map(p => [p.color, p.start])]); if (d.map && $('l-maps').dataset.key !== key) { // the host picks from their maps, the friends see the one picked
      $('l-maps').dataset.key = key; const list = host ? P.maps().map(id => id === d.id ? d : P.mapOf(id)) : [d]; $('l-maps').innerHTML = list.map(m => `<button class="${m === d ? 'on' : ''}" ${host ? '' : 'disabled'}><canvas></canvas><span></span></button>`).join('');
      [...$('l-maps').children].forEach((b, i) => { const m = list[i]; try { b.lastChild.textContent = String(G.map.nameOf(m.map)).slice(0, 40); P.preview(b.firstChild, m.map, m.seed, m === d ? L : R.cast(kind, people, d.diff, 'any', typeof m.map === 'object' ? m.map.bases || 2 : K.n)); } catch (e) { b.lastChild.textContent = 'Unknown map'; } b.onclick = () => { opt.map = m.id; P.keep(); change({ id: m.id, map: m.map, seed: m.seed }); }; });
    }
    const slow = people.filter(p => !p.s.on || !p.s.here), go = people.length > 1 && !slow.length, names = l => l.map(p => p.name).join(', ').replace(/, ([^,]*)$/, ' and $1'), rest = people.filter(p => p !== mine && p.seat !== net.side); $('l-go').disabled = !go; const more = full ? 0 : net.seats - people.length;
    if (lost) say('Connection lost. Reconnecting.');
    else if (host) say(!rest.length ? `Send this link to ${more > 1 ? 'up to three friends' : 'a friend'}. The battle can start when ${more > 1 ? 'one of them opens' : 'they open'} it. Keep this page open.` : go ? `${names(rest)} ${rest.length > 1 ? 'are' : 'is'} here. Start when you are all ready.${bots ? ' Computers take the empty seats.' : ''}` : `Waiting for ${names(slow)}.`);
    else say(go ? `Waiting for ${who0()} to start the battle.` : `Waiting for ${names(slow) || who0()}.`);
  }
  const who0 = () => room.seats[0] ? name(room.seats[0].me, 0) : 'the host';
  function start() {
    const { d, kind, L } = plan(); net.say({ t: 'start', setup: { map: d.map, seed: d.seed, kind, players: R.settle(L).map(p => ({ name: p.name, color: p.color, ai: p.ai, fac: p.fac, team: p.team, start: p.start, seat: p.ai ? undefined : p.seat })) } });
    change({ seed: 1 + Math.floor(Math.random() * 1e6) }); // the next battle gets fresh ground
  }

  function banner() { // what the battle is waiting for
    clearInterval(timer); const b = $('hold'), btn = $('h-go'), on = net && P.mode === 'play' && !P.sim.over; let text = '', act = null, label = '';
    if (on && lost && Date.now() - lost > 1500) text = 'Connection lost. Reconnecting.';
    else if (on && hold) { const mine = hold.who === net.side, n = who(hold.who); if (hold.why === 'pause') { text = mine ? 'You paused the battle.' : `${n} paused the battle.`; label = 'Resume'; act = () => net.say({ t: 'pause', on: false }); } else if (hold.why === 'gone' && !mine) { const s = Math.ceil(32 - (Date.now() - hold.at) / 1000); text = `${n} has dropped out. Waiting for them to come back.`; if (s <= 0) { label = setup.players.length > 2 ? 'Go on without them' : 'Take the win'; act = () => net.say({ t: 'claim' }); } } else if (hold.why === 'slow') text = mine ? 'Catching up.' : `Waiting for ${n} to catch up.`; }
    b.hidden = !text; b.firstChild.textContent = text; btn.hidden = !act; btn.textContent = label; btn.onclick = act; if (on && (lost || hold)) timer = setInterval(banner, 1000);
  }

  $('btn-net').onclick = () => { G.audio.init(); G.audio.play('click'); open('new'); };
  $('btn-back').onclick = () => { const s = last.get(); G.audio.init(); $('btn-back').hidden = true; if (s) { $('lobby').showModal(); say('Getting back to your battle.'); link(s); draw(); } };
  $('l-go').onclick = () => { G.audio.init(); G.audio.play('click'); start(); }; $('l-out').onclick = () => { leave(); $('lobby').close(); };
  $('lobby').addEventListener('cancel', e => { e.preventDefault(); leave(); $('lobby').close(); });
  $('l-name').value = opt.name || ''; $('l-name').oninput = () => { opt.name = $('l-name').value; P.keep(); if (net) { net.say({ t: 'me', me: me() }); } };
  $('l-url').onfocus = () => $('l-url').select();
  $('l-copy').onclick = async () => { const u = $('l-url'); let ok = true; try { await navigator.clipboard.writeText(u.value); } catch (e) { u.select(); ok = document.execCommand('copy'); } $('l-copy').textContent = ok ? 'Copied' : 'Press Ctrl+C'; setTimeout(() => { $('l-copy').textContent = 'Copy link'; }, 2000); };
  function leave() { if (net) net.leave(); stop(); }
  function again() { P.menu(); if (!net) { say('The host has closed the battle.'); $('lobby').showModal(); draw(); return; } net.say({ t: 'here', here: true }); $('lobby').showModal(); draw(); }
  G.online = { leave, again, get net() { return net; }, get room() { return room; } };

  // Arriving: back into a battle after a reload, or through an invite link.
  function arrive() {
    const code = (/join=([A-Z0-9]{6})\b/i.exec(location.hash) || [])[1], seat = kept('seat');
    if (seat && (!code || seat.room === code.toUpperCase())) G.net.rules.then(r => { $('lobby').showModal(); say('Getting back to your battle.'); link(Object.assign(seat, { rules: r })); draw(); });
    else if (code) open('join', code.toUpperCase());
  }
  addEventListener('hashchange', () => { if (!net) arrive(); });
  G.net.ping().then(p => {
    $('btn-net').hidden = p === 'none'; if (p === 'none') { if (/join=/.test(location.hash)) { $('lobby').showModal(); fail('down'); } return; }
    if (p === 'down' && /join=/.test(location.hash)) { fail('down'); return; } arrive(); const s = last.get(); $('btn-back').hidden = !s || !!net || making;
  });
})(globalThis.G = globalThis.G || {});
