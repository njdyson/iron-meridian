// Your maps and saved battles on all your devices. One device makes a short code, the others type it in: Nick wanted it simple, with no accounts.
// The browser stays the first place everything is kept (js/library.js for maps, 'im.save' for the battle), so the game works the same
// without a server/shelf.js behind it. This only compares the two and carries things across. A map changed later wins, and of one battle
// the save that got furthest. Battles end with an update of the rules (VERSION), here as in the browser.
(function (G) {
  const P = G.page, { opt } = P, LIB = G.library, { VERSION } = G.data, $ = id => document.getElementById(id), URL_ = /^http/.test(location.protocol) ? new URL('shelf/', location.href.split(/[?#]/)[0]).href : '';
  const load = k => { try { return JSON.parse(localStorage.getItem('im.' + k)); } catch (e) { return null; } }, keep = (k, v) => { try { if (v === null) localStorage.removeItem('im.' + k); else localStorage.setItem('im.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  let on = false, me = load('shelf'), far = [], sent = {}, state = '', late = 0, line = Promise.resolve(); // me: the code and what is still to be told. far: the battles kept on the server. sent: how far each battle was when it last went

  async function post(what, body, last) {
    const text = JSON.stringify(Object.assign({ code: me && me.code }, body)); let r; try { r = await fetch(URL_ + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, keepalive: !!last && text.length < 60000 }); } catch (e) { throw Object.assign(new Error('down'), { no: 'down' }); }
    if (r.ok) return r.json(); let no = 'down'; try { no = (await r.json()).no || no; } catch (e) { /* not from the shelf */ } throw Object.assign(new Error(no), { no });
  }
  const queue = f => (line = line.then(f).catch(e => { if (!e.no) console.error(e); state = e.no || 'down'; show(); })); // one thing at a time
  const small = typeof CompressionStream === 'function';
  async function pack(o) { const t = JSON.stringify(o); if (!small) return '0' + t; const u = new Uint8Array(await new Response(new Blob([t]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return '1' + btoa(s); }
  async function open(t) { if (t[0] === '0') return JSON.parse(t.slice(1)); const u = Uint8Array.from(atob(t.slice(1)), c => c.charCodeAt(0)); return JSON.parse(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()); }

  // ---------- battles ----------
  function here() { const s = load('save'); if (!s || !s.setup) return null; if (!s.setup.id) { s.setup.id = LIB.fresh(); keep('save', s); } return s; } // battles from before this had no number
  async function push(last) { // the battle in this browser, if it has got further than what was sent
    const s = here(); if (!s || s.v !== VERSION || s.tick <= 200 || sent[s.setup.id] >= s.tick || me.done.includes(s.setup.id)) return; const id = s.setup.id;
    const r = await post('put', { k: 'save:' + id, r: s.tick, data: await pack(s), note: JSON.stringify({ v: s.v, tick: s.tick, at: s.at || Date.now(), say: P.tell(s) }) }, last); sent[id] = r.r; if (r.gone && P.mode === 'menu') { keep('save', null); }
  }
  function battles(s) { // everything that can be picked up again, the latest first. s: the one in this browser
    const L = s ? [{ id: s.setup.id, v: s.v, tick: s.tick, at: s.at || 0, say: P.tell(s) }] : []; for (const q of on && me ? far : []) { const i = L.findIndex(o => o.id === q.id); if (i < 0) L.push(q); else if (q.tick > L[i].tick) L[i] = q; }
    return L.filter(q => q.v === VERSION && q.tick > 200 && !(me && me.done.includes(q.id))).sort((a, b) => b.at - a.at);
  }
  async function fetch_(id) { // brings one over from the server and makes it the one in this browser
    let s = null; state = ''; await queue(async () => { await push(); const o = await open((await post('get', { k: 'save:' + id })).data); if (!o || o.v !== VERSION || !o.setup || !Array.isArray(o.setup.players) || !Array.isArray(o.log)) throw Object.assign(new Error('bad'), { no: 'bad' }); s = o; sent[id] = o.tick; }); if (s) keep('save', s); return s;
  }
  function done(id) { if (!me || !id || me.done.includes(id)) return; me.done.push(id); keep('shelf', me); far = far.filter(q => q.id !== id); if (on) queue(tell); } // over, or thrown away
  async function tell() { while (me && me.done.length) { await post('put', { k: 'save:' + me.done[0], r: 1e12, data: null }); me.done.shift(); keep('shelf', me); } }

  // ---------- comparing ----------
  async function sync() {
    if (!on || !me) return; state = 'busy'; show(); await tell(); const I = new Map((await post('list')).items.map(i => [i.k, i])), idle = () => P.mode === 'menu', gone = LIB.gone(); let moved = false, full = false;
    for (const [k, i] of I) if (k.startsWith('map:')) {
      const id = k.slice(4), at = LIB.at(id);
      if (i.gone) { if (at && at <= i.r && idle()) { LIB.take(id, null, i.r); moved = true; } } else if (gone[id] >= i.r && !at) await post('put', { k, r: gone[id], data: null });
      else if (!(at >= i.r) && idle()) { let doc = null; try { doc = G.custom.pack(G.custom.unpack(await open((await post('get', { k })).data))); } catch (e) { if (e.no) throw e; console.error(e); } if (doc && idle()) { if (!LIB.take(id, doc, i.r)) throw Object.assign(new Error('room'), { no: 'room' }); moved = true; } }
    }
    for (const e of LIB.all().slice()) { const i = I.get('map:' + e.id); if (!i || i.r < e.at) try { await post('put', { k: 'map:' + e.id, r: e.at, data: await pack(e.doc) }); } catch (x) { if (x.no !== 'full') throw x; full = true; } }
    const s = here(), i = s && I.get('save:' + s.setup.id); if (i && i.gone && idle()) keep('save', null); else { if (i) sent[s.setup.id] = i.r; await push(); }
    far = []; for (const [k, i] of I) if (k.startsWith('save:') && !i.gone) try { const n = JSON.parse(i.note); far.push({ id: k.slice(5), v: n.v, tick: i.r, at: +n.at || 0, say: String(n.say).slice(0, 120), far: 1 }); } catch (e) { /* not one of ours */ }
    if ((opt.name || '') !== me.name) { me.name = opt.name || ''; await post('put', { k: 'me', r: Date.now(), data: await pack({ name: me.name, player: G.plays.player() }) }); keep('shelf', me); }
    state = full ? 'full' : 'ok'; if (moved) P.remap(); if (idle()) P.resume(); show();
  }
  const soon = ms => { clearTimeout(late); late = setTimeout(() => queue(sync), ms); };

  // ---------- the code ----------
  const pretty = c => c.slice(0, 4) + '-' + c.slice(4), clean = t => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const SAY = { busy: 'Checking.', ok: 'Up to date.', down: 'Can\'t reach the server. Everything is still kept in this browser, and this tries again later.', full: 'There is no room for more maps. Delete some you don\'t need.', room: 'This browser has no room for your maps.', code: 'The server doesn\'t know this code any more.', bad: 'The server didn\'t understand this page. Reload and try again.', gone: 'That battle isn\'t there any more.' };
  function show() {
    $('btn-shelf').hidden = !on; if (on) $('who').hidden = false; $('sf-off').hidden = !!me; $('sf-on').hidden = !me; if (!me) return;
    $('sf-code').textContent = pretty(me.code); $('sf-say').textContent = SAY[state] || SAY.down;
  }
  const err = t => { $('sf-err').textContent = t; };
  async function link(code, made) {
    const was = me; me = { code, done: [], name: null }; err('');
    try {
      if (!made) { await post('list'); let o = null; try { o = await open((await post('get', { k: 'me' })).data); } catch (e) { if (e.no !== 'gone') throw e; }
        if (o && typeof o.name === 'string' && o.name && !opt.name) { opt.name = o.name.slice(0, 16); $('my-name').value = $('l-name').value = opt.name; P.keep(); }
        if (o && G.plays.be(o.player)) { const s = here(); if (s) { delete s.setup.play; keep('save', s); } if (o.name === (opt.name || '')) me.name = o.name; } } // the play counter now sees one player
      far = []; sent = {}; keep('shelf', me); await queue(sync);
    } catch (e) { me = was; err(e.no === 'code' ? 'No such code. Check it on your other device.' : e.no === 'busy' ? 'Too many tries. Wait a minute.' : SAY[e.no] || SAY.down); } show();
  }
  $('btn-shelf').onclick = () => { err(''); show(); $('shelf').showModal(); if (me) queue(sync); }; $('sf-close').onclick = () => $('shelf').close();
  $('sf-new').onclick = async () => { if ($('sf-new').disabled) return; $('sf-new').disabled = true; try { await link((await post('new', {})).code, true); } catch (e) { err(e.no === 'busy' ? 'Too many new codes from here. Try again in an hour.' : SAY.down); } $('sf-new').disabled = false; };
  $('sf-form').onsubmit = e => { e.preventDefault(); const c = clean($('sf-in').value); if (c.length !== 8) { err('A code has eight letters and numbers.'); return; } link(c); };
  $('sf-copy').onclick = async () => { const t = location.href.split('#')[0] + '#me=' + me.code; let ok = true; try { await navigator.clipboard.writeText(t); } catch (e) { ok = false; } $('sf-copy').textContent = ok ? 'Copied' : 'Type the code instead'; setTimeout(() => { $('sf-copy').textContent = 'Copy link'; }, 2000); };
  $('sf-stop').onclick = () => { me = null; far = []; sent = {}; keep('shelf', null); $('sf-in').value = ''; err('This device keeps its own copies from now on. The code still works on the others.'); show(); P.resume(); };

  // ---------- other battles ----------
  function rows() {
    const L = P.battles(), el = $('bt-list'); el.replaceChildren(...L.map(q => {
      const d = document.createElement('div'), t = document.createElement('span'), a = document.createElement('button'), b = document.createElement('button'); t.textContent = q.say; a.textContent = 'Resume'; a.className = 'go'; b.textContent = 'Delete'; d.append(t, a, b);
      a.onclick = async () => { a.disabled = true; if (await P.pickUp(q)) $('battles').close(); else { a.disabled = false; $('bt-err').textContent = SAY[state] || SAY.down; } };
      b.onclick = () => { if (!b.className) { b.className = 'sure'; b.textContent = 'Delete?'; setTimeout(() => { b.className = ''; b.textContent = 'Delete'; }, 3000); return; } const s = here(); if (s && s.setup.id === q.id) keep('save', null); done(q.id); P.resume(); rows(); }; return d;
    })); if (!L.length) $('battles').close();
  }
  $('btn-more').onclick = () => { $('bt-err').textContent = ''; $('battles').showModal(); rows(); }; $('bt-close').onclick = () => $('battles').close();

  G.shelf = { battles, fetch: fetch_, done, home: () => { if (on && me) soon(0); }, get on() { return on && !!me; }, get state() { return state; }, get code() { return me && me.code; }, sync: () => queue(sync) };
  if (me && !(typeof me.code === 'string' && Array.isArray(me.done))) me = null;
  if (URL_) fetch(URL_ + 'ping', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).then(r => {
    if (!r.shelf) return; on = true; show(); LIB.changed = () => { if (me) soon(4000); };
    const arrive = () => { const m = /^#me=([A-Za-z0-9-]{8,9})$/.exec(location.hash); if (!m || P.mode !== 'menu') return false; history.replaceState(null, '', location.pathname + location.search); const c = clean(m[1]); $('shelf').showModal(); show(); if (me && me.code === c) { queue(sync); return true; } if (me) { err('This device already has a code. Press Stop using it here first, then open the link again.'); return true; } link(c); return true; };
    addEventListener('hashchange', arrive); if (!arrive()) queue(sync);
    setInterval(() => { if (me && P.mode === 'play' && !document.hidden) queue(() => push()); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!me) return; if (document.hidden) { if (P.mode === 'play') queue(() => push(true)); } else if (P.mode === 'menu') soon(300); });
  }).catch(() => { /* a copy of the game without the shelf */ });
})(globalThis.G = globalThis.G || {});
