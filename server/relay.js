// The meeting point for online battles. It knows nothing about the game: it seats two to four players in a room, runs one
// clock for all, and passes on each player's commands stamped with a turn number. Every page runs the same battle from that list.
// No dependencies. node server/relay.js [port]            only the relay, on this machine's own address
//                  node server/relay.js [port] --site     also serves the game, for trying it out at http://localhost:port
const http = require('http'), crypto = require('crypto'), path = require('path');
const PORT = +(process.argv[2] || process.env.PORT || 8090), SITE = process.argv.includes('--site');
const TURN = 100, LAG = 40, MIN = 60000, GIVEUP = +(process.env.GIVEUP || 30000);              // one turn in ms; turns a player may fall behind before the battle waits; how long someone must be gone before the others may go on without them
const MAX = { rooms: 200, perIp: 12, body: 96 * 1024, setup: 64 * 1024, cmds: 60, cmd: 8 * 1024, log: 8 * 1024 * 1024, total: 100 * 1024 * 1024, posts: 40 };
const rooms = new Map(), LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const secret = () => crypto.randomBytes(18).toString('base64url'), now = () => Date.now();
const code = () => { for (;;) { let s = ''; for (const b of crypto.randomBytes(6)) s += LETTERS[b % LETTERS.length]; if (!rooms.has(s)) return s; } };
class No extends Error { constructor(why, status = 400) { super(why); this.status = status; } }

const seat = me => ({ key: secret(), me, out: null, seq: 0, done: 0, off: now(), left: false, here: true, posts: 0, since: 0 });
const line = (s, m) => { if (s && s.out) s.out.write(JSON.stringify(m) + '\n'); };
const all = (r, m) => { for (const s of r.seats) line(s, m); };
const others = (r, p) => r.seats.filter((s, i) => s && i !== p);
const state = r => ({ t: 'room', phase: r.phase, draft: r.draft, seats: r.seats.map(s => s && { me: s.me, on: !!s.out, here: s.here, left: s.left }) });
const tell = r => { r.used = now(); all(r, state(r)); };

function open(body, ip) {
  const n = Number.isInteger(body.seats) ? Math.min(4, Math.max(2, body.seats)) : 2; // pages from before there were four seats don't say
  let sum = 0; for (const r of rooms.values()) sum += r.size;
  if (sum > MAX.total || rooms.size >= MAX.rooms || [...rooms.values()].filter(r => r.ip === ip).length >= MAX.perIp) throw new No('busy', 503);
  const r = { id: code(), ip, rules: text(body.rules, 80), seats: [seat(small(body.me)), ...Array(n - 1).fill(null)], phase: 'lobby', draft: null, setup: null, turn: 0, next: [], log: [], size: 0, hold: null, pause: null, sums: new Map(), used: now(), over: 0 };
  rooms.set(r.id, r); return { room: r.id, key: r.seats[0].key, side: 0, seats: n };
}
function join(body) {
  const r = rooms.get(String(body.room || '').toUpperCase()); if (!r) throw new No('gone', 404);
  const p = r.seats.findIndex((s, i) => i && (!s || s.left)); if (p < 0 || r.phase !== 'lobby') throw new No('full', 409);
  if (r.rules !== text(body.rules, 80)) { line(r.seats[0], { t: 'rules' }); throw new No('rules', 409); }
  r.seats[p] = seat(small(body.me)); tell(r); return { room: r.id, key: r.seats[p].key, side: p, seats: r.seats.length };
}
function text(v, n) { if (typeof v !== 'string' || v.length > n) throw new No('bad'); return v; }
function small(v, n = 2048) { if (!v || typeof v !== 'object' || JSON.stringify(v).length > n) throw new No('bad'); return v; }
function find(body) {
  const r = rooms.get(String(body.room || '')); if (!r) throw new No('gone', 404);
  const p = r.seats.findIndex(s => s && s.key === body.key); if (p < 0) throw new No('gone', 404); return [r, p, r.seats[p]];
}

// The stream to one player: everything they have not had yet, then each turn as it happens.
function listen(body, req, res) {
  const [r, p, s] = find(body), rules = text(body.rules, 80), from = Math.max(0, body.from | 0);
  if (rules !== r.rules) { if (r.phase !== 'lobby') throw new No('updated', 409); if (p === 0) { for (const o of others(r, p)) line(o, { t: 'rules' }); r.rules = rules; } else throw new No('rules', 409); }
  if (s.out) { line(s, { t: 'moved' }); s.out.end(); }
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' });
  req.socket.setNoDelay(true); s.out = res; s.off = 0; s.left = false; s.done = from;
  line(s, { t: 'hello', side: p, seq: s.seq });
  if (r.phase === 'battle') { line(s, { t: 'start', setup: r.setup, n: r.battle }); for (const [n, c] of r.log) if (n > from) line(s, [n, c]); line(s, [r.turn]); if (r.hold) line(s, r.hold); }
  tell(r);
  const gone = () => { if (s.out !== res) return; s.out = null; s.off = now(); tell(r); };
  res.on('close', gone); res.on('error', gone);
}

function hear(body) {
  const [r, p, s] = find(body), t = now(); if (t - s.since > 1000) { s.since = t; s.posts = 0; } if (++s.posts > MAX.posts) throw new No('busy', 429);
  if (!Number.isInteger(body.seq) || body.seq <= s.seq) return { seq: s.seq }; // a retry of something already heard
  const list = Array.isArray(body.m) ? body.m.slice(0, 40) : []; s.seq = body.seq; r.used = t;
  for (const m of list) if (m && typeof m === 'object') switch (m.t) {
    case 'me': s.me = small(m.me); tell(r); break;
    case 'here': s.here = !!m.here; tell(r); break;
    case 'draft': if (p === 0) { r.draft = small(m.draft, MAX.setup); tell(r); } break;
    case 'start': if (p === 0 && r.phase === 'lobby' && others(r, p).length && r.seats.every(q => !q || (q.out && q.here))) begin(r, small(m.setup, MAX.setup)); break;
    case 'cmds': if (r.phase === 'battle' && Array.isArray(m.c)) for (const c of m.c.slice(0, MAX.cmds)) { const n = c && typeof c === 'object' ? JSON.stringify(c).length : 1e9; if (n > MAX.cmd || r.next.length > 400) continue; r.next.push([p, c]); r.size += n; } break;
    case 'done': if (r.phase === 'battle' && m.n === r.battle) { if (Number.isInteger(m.turn) && m.turn <= r.turn) s.done = Math.max(s.done, m.turn); if (m.at) check(r, p, m.at | 0, m.sum | 0); } break;
    case 'pause': if (r.phase === 'battle') { r.pause = m.on ? { t: 'hold', why: 'pause', who: p } : null; pace(r); } break;
    case 'claim': if (r.phase === 'battle') { r.seats.forEach((o, i) => { if (o && i !== p && !o.left && !o.out && t - o.off >= GIVEUP) { r.next.push([i, { t: 'resign' }]); o.left = true; } }); pace(r); tell(r); } break; // everyone who has been gone too long
    case 'over': if (r.phase === 'battle' && m.n === r.battle) { r.over |= 1 << p; if (r.seats.every((q, i) => !q || r.over >> i & 1 || q.left || !q.out)) lobby(r); } break;
    case 'leave': leave(r, p); break;
  }
  return { seq: s.seq };
}
function begin(r, setup) {
  Object.assign(r, { phase: 'battle', setup, turn: 0, next: [], log: [], size: 0, hold: null, pause: null, over: 0, sums: new Map(), battle: (r.battle || 0) + 1, clock: now() });
  for (const s of r.seats) if (s) { s.done = 0; s.here = false; } all(r, { t: 'start', setup, n: r.battle }); tell(r);
}
function close(r) { for (const s of others(r, 0)) { line(s, { t: 'closed' }); if (s.out) s.out.end(); } rooms.delete(r.id); } // the host has gone
function lobby(r) { r.phase = 'lobby'; r.log = []; r.next = []; r.hold = r.pause = null; if (r.seats[0].left) { close(r); return; } r.seats.forEach((s, i) => { if (s && s.left) r.seats[i] = null; }); tell(r); }
function leave(r, p) {
  const s = r.seats[p]; if (s.out) { const o = s.out; s.out = null; o.end(); } s.left = true; s.off = now();
  if (r.phase === 'battle') { if (r.seats.every(q => !q || q.left)) rooms.delete(r.id); else if (r.seats.every((q, i) => !q || r.over >> i & 1 || q.left || !q.out)) lobby(r); else { pace(r); tell(r); } return; }
  if (p === 0) close(r); else { r.seats[p] = null; tell(r); }
}
function check(r, p, at, sum) { // all machines report a fingerprint of the battle at the same moments
  const had = r.sums.get(at); if (!had) { r.sums.set(at, [p, sum]); if (r.sums.size > 50) r.sums.delete(r.sums.keys().next().value); return; }
  if (had[0] !== p && had[1] !== sum) { all(r, { t: 'drift', at }); console.log(new Date().toISOString(), 'drift at turn', at, 'rules', r.rules); lobby(r); }
}

// Does the clock have to wait? For a pause, for someone who dropped out, or for a machine that can't keep up.
function pace(r) {
  let h = null; r.seats.forEach((s, i) => { if (h || !s || s.left) return; if (!s.out) h = { t: 'hold', why: 'gone', who: i, since: s.off }; else if (r.turn - s.done > (r.hold && r.hold.why === 'slow' && r.hold.who === i ? 8 : LAG)) h = { t: 'hold', why: 'slow', who: i }; });
  if (!h) h = r.pause; const was = r.hold; if ((was && was.why + was.who) === (h && h.why + h.who)) return; r.hold = h; if (!h) r.clock = now(); all(r, h || { t: 'go' });
}
function tick() {
  const t = now(); for (const r of rooms.values()) {
    if (r.phase !== 'battle') continue; pace(r); if (r.hold) continue;
    if (t - r.clock > 5 * TURN) r.clock = t - TURN;    // this machine was held up: do not rush to catch up
    while (t - r.clock >= TURN) { r.clock += TURN; r.turn++; if (r.next.length) { const m = [r.turn, r.next]; r.log.push(m); r.next = []; all(r, m); } else all(r, [r.turn]); }
    if (r.size > MAX.log || r.turn > 6 * 36000) { all(r, { t: 'closed' }); lobby(r); }
  }
}
setInterval(tick, 20);
setInterval(() => { for (const r of rooms.values()) if (r.phase !== 'battle' || r.hold) all(r, { t: 'hb' }); }, 2000);
setInterval(() => { const t = now(); for (const r of rooms.values()) { const on = r.seats.some(s => s && s.out); if (on) { r.used = Math.max(r.used, t - 5 * 60 * MIN); } if (!on && t - Math.max(...r.seats.map(s => s ? s.off : 0)) > 10 * MIN || t - r.used > 6 * 60 * MIN) { for (const s of r.seats) if (s && s.out) s.out.end(); rooms.delete(r.id); } } }, 15000);

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2' };
function site(req, res) { // only for trying things out: the same files the live site has
  const root = path.join(__dirname, '..'), p = decodeURIComponent(req.url.split('?')[0]), f = path.join(root, p === '/' ? 'index.html' : p), rel = path.relative(root, f);
  if (!/^(index\.html|(js|css|vendor)[\\/][\w.-]+)$/.test(rel)) { res.writeHead(404).end(); return; }
  require('fs').readFile(f, (e, d) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(d); });
}
const server = http.createServer((req, res) => {
  const say = (status, o) => { if (res.headersSent) return; res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(o)); };
  const m = /\/net\/(ping|new|join|in|out)$/.exec(req.url.split('?')[0]);
  if (!m) { if (SITE && req.method === 'GET') site(req, res); else say(404, { no: 'nothing here' }); return; }
  if (m[1] === 'ping') { say(200, { ok: 1 }); return; }
  if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) { say(405, { no: 'bad' }); return; } // JSON only, so another website can't post here from a visitor's browser
  let n = 0; const parts = [];
  req.on('data', d => { n += d.length; if (n > MAX.body) { say(413, { no: 'bad' }); req.destroy(); } else parts.push(d); });
  req.on('end', () => {
    try {
      const b = JSON.parse(Buffer.concat(parts).toString()); if (!b || typeof b !== 'object') throw new No('bad');
      if (m[1] === 'in') listen(b, req, res); else say(200, m[1] === 'new' ? open(b, req.headers['x-real-ip'] || req.socket.remoteAddress) : m[1] === 'join' ? join(b) : hear(b));
    } catch (e) { if (!(e instanceof No) && !(e instanceof SyntaxError)) console.error(new Date().toISOString(), e.stack); say(e.status || 400, { no: e instanceof No ? e.message : 'bad' }); }
  });
});
server.requestTimeout = 15000; server.headersTimeout = 10000; server.maxConnections = 1000;
server.listen(PORT, '127.0.0.1', () => console.log(`relay on http://localhost:${PORT}` + (SITE ? ', with the game' : '')));
server.on('error', e => { console.error(e.message); process.exit(1); });
