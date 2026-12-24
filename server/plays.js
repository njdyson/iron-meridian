// Counts battles: who played, when, for how long and how it went. js/plays.js in the page sends the notes.
// It runs beside the relay, not inside it, so that updating or breaking one never touches the other. No dependencies.
// node server/plays.js [port] [folder]      The folder holds the records (plays.json) and the password (key, made on the first start).
// The page that shows them is at .../stats/#<key>, and the browser remembers the key, so after the first time .../stats is enough. The part after # is never sent as part of an address, so it is in no log.
// Never put the records or the key in the repository: it is public. No addresses of players are kept.
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const MAX = { body: 2048, people: 3000, battles: 30000, posts: 40, fresh: 20 }, MIN = 60000; // posts: notes a minute from one address. fresh: new players an hour from one address
const ID = /^[a-z0-9]{12,32}$/, DEV = ['computer', 'phone', 'tablet'], ENDS = ['won', 'lost'];
class No extends Error { constructor(status) { super('no'); this.status = status; } }

function make(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const file = path.join(dir, 'plays.json'), lock = path.join(dir, 'key');
  if (!fs.existsSync(lock)) fs.writeFileSync(lock, crypto.randomBytes(24).toString('base64url'), { mode: 0o600 });
  const key = fs.readFileSync(lock, 'utf8').trim(); if (key.length < 20) throw new Error('the key is too short');
  let people = new Map(), battles = new Map(), dirty = false; // if the file can't be read this stops here, rather than writing over it later
  if (fs.existsSync(file)) { const d = JSON.parse(fs.readFileSync(file, 'utf8')); people = new Map(d.people); battles = new Map(d.battles); }
  function save() { if (!dirty) return; dirty = false; try { fs.writeFileSync(file + '.new', JSON.stringify({ people: [...people], battles: [...battles] }), { mode: 0o600 }); fs.renameSync(file + '.new', file); } catch (e) { dirty = true; console.error(new Date().toISOString(), e.message); } }

  const seen = new Map(); // address: [notes this minute, new players this hour], in memory only
  function limit(ip, i, max, ms) { const t = Date.now(), a = seen.get(ip) || seen.set(ip, []).get(ip); if (!a[i] || t - a[i].at > ms) a[i] = { at: t, n: 0 }; if (++a[i].n > max) throw new No(429); }
  const word = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, n) : '', whole = (v, max) => Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0;

  function note(b, ip) {
    limit(ip, 0, MAX.posts, MIN); if (!ID.test(b.id)) throw new No(400); const t = Date.now();
    const g = b.battle; if (!g || typeof g !== 'object' || !ID.test(g.id)) throw new No(400);
    let q = battles.get(g.id), p = people.get(b.id); if (q && q.who !== b.id) throw new No(400);
    if (!p) { limit(ip, 1, MAX.fresh, 60 * MIN); if (people.size >= MAX.people) throw new No(503); people.set(b.id, p = { first: t }); }
    if (!q) { if (battles.size >= MAX.battles) battles.delete(battles.keys().next().value); battles.set(g.id, q = { who: b.id, at: t, secs: 0 }); }
    p.name = word(b.name, 16); p.dev = DEV.includes(b.dev) ? b.dev : ''; p.last = q.last = t;
    q.secs = Math.max(q.secs, Math.min(whole(g.secs, 1e6), Math.round((t - q.at) / 1000) + 90)); // nobody can have played for longer than since the first note
    q.map = word(g.map, 40); q.kind = word(g.kind, 20); q.foes = word(g.foes, 60); q.online = g.online === true; if (ENDS.includes(g.end)) q.end = g.end; dirty = true;
  }
  const same = k => { const h = s => crypto.createHash('sha256').update(String(s)).digest(); return crypto.timingSafeEqual(h(k), h(key)); };
  function list(b, ip) { if (!same(b.key)) { limit(ip, 2, 10, MIN); throw new No(403); } const no = new Map([...people.keys()].map((k, i) => [k, i])); return { now: Date.now(), people: [...people.values()], battles: [...battles.values()].map(q => Object.assign({}, q, { who: no.get(q.who) })) }; }

  function handle(req, res) {
    const say = (status, body, type = 'application/json') => { if (!res.headersSent) res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'" }).end(body); };
    const u = req.url.split('?')[0], m = /\/stats\/(ping|note|list|)$/.exec(u); if (/\/stats$/.test(u)) { res.writeHead(302, { location: 'stats/' }).end(); return; } if (!m) { say(404, '{}'); return; }
    if (m[1] === 'ping') { say(200, '{"plays":1}'); return; }
    if (!m[1]) { if (req.method !== 'GET') { say(405, '{}'); return; } fs.readFile(path.join(__dirname, 'plays.html'), (e, d) => e ? say(500, '{}') : say(200, d, 'text/html; charset=utf-8')); return; }
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) { say(405, '{}'); return; } // JSON only, so another website can't post here from a visitor's browser
    let n = 0; const parts = [], ip = req.headers['x-real-ip'] || req.socket.remoteAddress;
    req.on('data', d => { n += d.length; if (n > MAX.body) { say(413, '{}'); req.destroy(); } else parts.push(d); });
    req.on('end', () => {
      try { const b = JSON.parse(Buffer.concat(parts).toString()); if (!b || typeof b !== 'object') throw new No(400); if (m[1] === 'list') say(200, JSON.stringify(list(b, ip))); else { note(b, ip); say(200, '{}'); } } catch (e) { if (!(e instanceof No) && !(e instanceof SyntaxError)) console.error(new Date().toISOString(), e.stack); say(e.status || 400, '{}'); }
    });
  }
  const timers = [setInterval(save, 5000), setInterval(() => { const t = Date.now(); for (const [k, a] of seen) if (a.every(q => !q || t - q.at > 60 * MIN)) seen.delete(k); }, 10 * MIN)]; for (const i of timers) i.unref();
  return { handle, save, key };
}
module.exports = { make };

if (require.main === module) {
  const port = +(process.argv[2] || 8091), P = make(process.argv[3] || path.join(__dirname, '..', 'plays')), server = http.createServer(P.handle);
  server.requestTimeout = 15000; server.headersTimeout = 10000; server.maxConnections = 300; server.listen(port, '127.0.0.1', () => console.log(`plays on http://localhost:${port}/stats/`)); server.on('error', e => { console.error(e.message); process.exit(1); });
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { P.save(); process.exit(0); });
}
