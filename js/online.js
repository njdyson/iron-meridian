// The online screens: invite link, lobby, waiting messages, rejoining. The battle itself is kept in step by js/net.js.
(function (G) {
  const { COLORS, FAC } = G.data, P = G.page, { opt } = P, $ = id => document.getElementById(id), hex = c => '#' + COLORS[c].hex.toString(16).padStart(6, '0');
  const keep = (k, v) => { try { if (v) sessionStorage.setItem('im.' + k, JSON.stringify(v)); else sessionStorage.removeItem('im.' + k); } catch (e) { /* private mode */ } }, kept = k => { try { return JSON.parse(sessionStorage.getItem('im.' + k)); } catch (e) { return null; } };
  const last = { get() { try { const s = JSON.parse(localStorage.getItem('im.seat')); return s && Date.now() - s.at < 3 * 3600e3 ? s : null; } catch (e) { return null; } }, set(s) { try { if (s) localStorage.setItem('im.seat', JSON.stringify(Object.assign({ at: Date.now() }, s))); else localStorage.removeItem('im.seat'); } catch (e) { /* private mode */ } } };
  let net = null, room = null, setup = null, draft = null, hold = null, lost = 0, timer = 0, making = false;
  const who = i => (setup && setup.players[i] ? setup.players[i].name : room && room.seats[i] && name(room.seats[i].me, i)) || 'your friend';
  const name = (me, i) => typeof me.name === 'string' && me.name.trim() ? me.name.trim().slice(0, 16) : i ? 'Challenger' : 'Commander', col = me => Number.isInteger(me.color) && COLORS[me.color] ? me.color : 0;
  const me = () => ({ name: opt.name || '', color: opt.color, fac: opt.fac }), say = t => { $('l-say').textContent = t; };
  const fac = me => typeof me.fac === 'string' && Object.prototype.hasOwnProperty.call(FAC, me.fac) ? me.fac : Object.keys(FAC)[0];
  const colours = seats => { const a = seats.map(s => s ? col(s.me) : 0); if (seats[1] && a[1] === a[0]) a[1] = COLORS.findIndex((c, i) => i !== a[0]); return a; };

  const TROUBLE = { gone: 'That battle has ended, or the link is wrong. Ask your friend for a new one.', full: 'Two players are already in that battle.', down: 'The online server is not answering. Try again in a minute.', busy: 'The online server is full. Try again in a minute.', updated: 'The game was updated while you were away, so this battle can\'t be picked up again.', bad: 'The online server did not understand this page. Reload and try again.', rules: 'You and your friend have different versions of the game. Both reload the page, then open the link again.' };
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
    if (seat.side === 0) { draft = kept('draft') || P.mapOf(P.maps().includes(opt.map) ? opt.map : 'bridges'); net.say({ t: 'draft', draft }); } net.say({ t: 'me', me: me() });
  }

  function hear(m) {
    if (m.t === 'turn') { P.hidden(); return; }
    if (m.t === 'link') { lost = m.on ? 0 : lost || Date.now(); banner(); draw(); }
    else if (m.t === 'room') { room = m; if (m.phase === 'lobby' && $('lobby').open && !m.seats[net.side].here) net.say({ t: 'here', here: true }); if (m.phase === 'battle') { const o = m.seats[1 - net.side]; if (o && o.left && P.mode === 'play' && !P.sim.over) P.note(`${who(1 - net.side)} has left the battle`); } draw(); banner(); }
    else if (m.t === 'start') { const s = check(m.setup); if (!s) { net.say({ t: 'leave' }); fail('bad'); return; } setup = s; hold = null; P.begin(s, net); banner(); }
    else if (m.t === 'hold' || m.t === 'go') { hold = m.t === 'hold' ? Object.assign({ at: Date.now() }, m) : null; banner(); }
    else if (m.t === 'rules') stale();
    else if (m.t === 'drift') { net.over = true; P.menu(); hold = null; banner(); G.debug.drift = m.at; $('lobby').showModal(); net.say({ t: 'here', here: true }); say('The two computers disagreed about the battle, so it had to stop. That is a fault in the game, not something you did.'); }
    else if (m.t === 'closed') { const live = P.mode === 'play'; stop(); if (live || $('lobby').open) { if (live) P.menu(); say('Your friend has closed the battle.'); draw(); if (!$('lobby').open) $('lobby').showModal(); } }
    else if (m.t === 'moved') { stop(); P.menu(); say('You have this battle open in another tab, so it carries on there.'); draw(); if (!$('lobby').open) $('lobby').showModal(); }
    else if (m.t === 'no') fail(m.why === 'rules' ? (stale(net.room), 'rules') : m.why);
  }
  // The other machine wrote this, so take only what makes sense.
  function check(s) { try { if (!s || s.players.length !== 2 || !Number.isInteger(s.seed) || !s.map) return null; G.map.gen(s.map, s.seed); return { map: s.map, seed: s.seed, players: s.players.map((p, i) => ({ name: name(p, i), color: col(p), ai: null, fac: fac(p) })) }; } catch (e) { console.error(e); return null; } }

  function draw() {
    if (!$('lobby').open) return; const seats = room ? room.seats : [null, null], host = net && net.side === 0, both = seats[0] && seats[1], cs = colours(seats), live = !!(net && room);
    $('l-link').hidden = !host || !!both; $('l-seats').hidden = $('l-maps').hidden = !live; $('l-named').hidden = $('l-cols').hidden = $('l-facs').hidden = !live; $('l-go').hidden = !host;
    if (net) $('l-url').value = location.href.split('#')[0] + '#join=' + net.room; if (!live) return;
    $('l-seats').innerHTML = seats.map(() => '<div><i></i><b></b><span></span></div>').join(''); seats.forEach((s, i) => { const [a, b, c] = $('l-seats').children[i].children; a.style.background = s ? hex(cs[i]) : '#0004'; b.textContent = s ? name(s.me, i) + (i === net.side ? ' (you)' : '') : 'Empty seat'; c.textContent = !s ? 'Waiting' : FAC[fac(s.me)].name + ', ' + (!s.on ? 'not connected' : s.here ? 'ready' : 'looking at the results'); });
    $('l-facs').innerHTML = Object.keys(FAC).map(k => `<button class="${k === opt.fac ? 'on' : ''}" aria-pressed="${k === opt.fac}" data-k="${k}"></button>`).join(''); for (const b of $('l-facs').children) { b.textContent = FAC[b.dataset.k].name; b.title = FAC[b.dataset.k].tip; b.onclick = () => { opt.fac = b.dataset.k; P.keep(); net.say({ t: 'me', me: me() }); draw(); }; }
    $('l-cols').innerHTML = COLORS.map((c, i) => `<button class="${i === cs[net.side] ? 'on' : ''}" aria-pressed="${i === cs[net.side]}" title="${c.name}" aria-label="${c.name}" style="background:${hex(i)}"></button>`).join(''); [...$('l-cols').children].forEach((b, i) => b.onclick = () => { opt.color = i; P.keep(); net.say({ t: 'me', me: me() }); draw(); });
    const d = host ? draft : room.draft, key = JSON.stringify([d, host, cs]); if (d && d.map && $('l-maps').dataset.key !== key) { // the host picks from their maps, the friend sees the one picked
      $('l-maps').dataset.key = key; const list = host ? P.maps().map(id => id === d.id ? d : P.mapOf(id)) : [d]; $('l-maps').innerHTML = list.map(m => `<button class="${m === d ? 'on' : ''}" ${host ? '' : 'disabled'}><canvas></canvas><span></span></button>`).join('');
      [...$('l-maps').children].forEach((b, i) => { const m = list[i]; try { b.lastChild.textContent = String(G.map.nameOf(m.map)).slice(0, 40); P.preview(b.firstChild, m.map, m.seed, cs); } catch (e) { b.lastChild.textContent = 'Unknown map'; } b.onclick = () => { draft = m; keep('draft', draft); opt.map = m.id; P.keep(); net.say({ t: 'draft', draft }); draw(); }; });
    }
    const go = both && seats.every(s => s.on && s.here); $('l-go').disabled = !go;
    if (lost) say('Connection lost. Reconnecting.'); else if (host) say(!both ? 'Send this link to a friend. The battle can start when they open it. Keep this page open.' : go ? `${name(seats[1].me, 1)} is here. Start when you are both ready.` : `Waiting for ${name(seats[1].me, 1)}.`); else say(go ? `Waiting for ${name(seats[0].me, 0)} to start the battle.` : `Waiting for ${name(seats[0].me, 0)}.`);
  }
  function start() {
    const cs = colours(room.seats); net.say({ t: 'start', setup: { map: draft.map, seed: draft.seed, players: room.seats.map((s, i) => ({ name: name(s.me, i), color: cs[i], ai: null, fac: fac(s.me) })) } });
    draft = Object.assign({}, draft, { seed: 1 + Math.floor(Math.random() * 1e6) }); keep('draft', draft); // the next battle gets fresh ground
    net.say({ t: 'draft', draft });
  }

  function banner() { // what the battle is waiting for
    clearInterval(timer); const b = $('hold'), btn = $('h-go'), on = net && P.mode === 'play' && !P.sim.over; let text = '', act = null, label = '';
    if (on && lost && Date.now() - lost > 1500) text = 'Connection lost. Reconnecting.';
    else if (on && hold) { const mine = hold.who === net.side, n = who(hold.who); if (hold.why === 'pause') { text = mine ? 'You paused the battle.' : `${n} paused the battle.`; label = 'Resume'; act = () => net.say({ t: 'pause', on: false }); } else if (hold.why === 'gone' && !mine) { const s = Math.ceil(32 - (Date.now() - hold.at) / 1000); text = `${n} has dropped out. Waiting for them to come back.`; if (s <= 0) { label = 'Take the win'; act = () => net.say({ t: 'claim' }); } } else if (hold.why === 'slow') text = mine ? 'Catching up.' : `Waiting for ${n} to catch up.`; }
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
  function again() { P.menu(); if (!net) { say('Your friend has closed the battle.'); $('lobby').showModal(); draw(); return; } net.say({ t: 'here', here: true }); $('lobby').showModal(); draw(); }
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
