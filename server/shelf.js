// Keeps a player's maps and saved battles, so that they turn up on all their devices. js/shelf.js in the page uses it.
// Whoever has the code has the things: no names or passwords, which is enough for a game among friends. A lost code can't be recovered.
// It knows nothing about the game: every thing has a name (k), a number that only goes up (r: when a map was changed, how far a battle
// has got) and some text. The higher number wins, and something deleted leaves its name behind, so that no other device brings it back.
// It runs beside the relay and the play counter, not inside them. No dependencies.
// node server/shelf.js [port] [folder]      The folder holds one folder for each code. Never put it where the web server shows it.
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const MAX = { body: 3 * 1024 * 1024, note: 400, maps: 60, saves: 8, gone: 400, total: 24 * 1024 * 1024, codes: 1000, fresh: 10, wrong: 20, posts: 240 }, MIN = 60000; // fresh: new codes an hour from one address. wrong: wrong ones a minute. posts: anything a minute
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE = /^[A-HJKMNP-Z2-9]{8}$/, KEY = /^(me|(map|save):[\w-]{1,40})$/;
class No extends Error { constructor(why, status = 400) { super(why); this.status = status; } }

function make(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const at = code => path.join(dir, code), index = code => path.join(at(code), 'index.json'), file = (code, i) => path.join(at(code), i.f);
  const seen = new Map(); function limit(ip, i, max, ms) { const t = Date.now(), a = seen.get(ip) || seen.set(ip, []).get(ip); if (!a[i] || t - a[i].at > ms) a[i] = { at: t, n: 0 }; if (++a[i].n > max) throw new No('busy', 429); }
  const read = (b, ip) => { if (!CODE.test(b.code) || !fs.existsSync(index(b.code))) { limit(ip, 1, MAX.wrong, MIN); throw new No('code', 403); } return JSON.parse(fs.readFileSync(index(b.code), 'utf8')); };
  const swap = (f, text) => { fs.writeFileSync(f + '.new', text, { mode: 0o600 }); fs.renameSync(f + '.new', f); }, rid = (code, i) => { if (i && i.f) fs.rmSync(file(code, i), { force: true }); };

  const does = {
    new(b, ip) {
      limit(ip, 2, MAX.fresh, 60 * MIN); if (fs.readdirSync(dir).length >= MAX.codes) throw new No('full', 507);
      let code; do { code = ''; while (code.length < 8) code += LETTERS[crypto.randomInt(LETTERS.length)]; } while (fs.existsSync(at(code))); fs.mkdirSync(at(code), { mode: 0o700 }); swap(index(code), '{}'); return { code };
    },
    list(b, ip) { const I = read(b, ip); return { items: Object.keys(I).map(k => ({ k, r: I[k].r, at: I[k].at, note: I[k].note, gone: !I[k].f })) }; },
    get(b, ip) { const I = read(b, ip), i = KEY.test(b.k) && Object.hasOwn(I, b.k) && I[b.k]; if (!i || !i.f) throw new No('gone', 404); return { r: i.r, data: fs.readFileSync(file(b.code, i), 'utf8') }; },
    put(b, ip) { // data: null takes it away
      const I = read(b, ip), { code, k, r, data } = b; if (typeof k !== 'string' || !KEY.test(k) || !Number.isSafeInteger(r) || r < 0 || !(data === null || typeof data === 'string') || !(b.note === undefined || typeof b.note === 'string' && b.note.length <= MAX.note)) throw new No('bad');
      const was = Object.hasOwn(I, k) ? I[k] : null, kind = k.split(':')[0], live = q => Object.keys(I).filter(o => o !== k && I[o].f && o.startsWith(q + ':')); if (was && (was.r > r || (was.r === r && !(data === null && was.f)))) return { r: was.r, gone: !was.f };
      const drop = []; if (data === null) I[k] = { r, at: Date.now() };
      else {
        if (kind === 'map' && live('map').length >= MAX.maps) throw new No('full', 507);
        if (kind === 'save') for (const o of live('save').sort((x, y) => I[y].at - I[x].at).slice(MAX.saves - 1)) { drop.push(I[o]); delete I[o]; } // the oldest battle makes room
        const n = Buffer.byteLength(data); if (n + Object.keys(I).reduce((a, o) => a + (o === k ? 0 : I[o].n || 0), 0) > MAX.total) throw new No('full', 507);
        const f = crypto.randomBytes(9).toString('hex'); I[k] = { r, at: Date.now(), n, f, note: b.note }; swap(file(code, I[k]), data);
      }
      const old = Object.keys(I).filter(o => !I[o].f).sort((x, y) => I[y].at - I[x].at); for (const o of old.slice(MAX.gone)) delete I[o];
      swap(index(code), JSON.stringify(I)); rid(code, was); for (const i of drop) rid(code, i); return { r };
    },
  };

  function handle(req, res) {
    const say = (status, o) => { if (!res.headersSent) res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(JSON.stringify(o)); };
    const m = /\/shelf\/(ping|new|list|get|put)$/.exec(req.url.split('?')[0]); if (!m) { say(404, { no: 'nothing here' }); return; } if (m[1] === 'ping') { say(200, { shelf: 1 }); return; }
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) { say(405, { no: 'bad' }); return; } // JSON only, so another website can't post here from a visitor's browser
    let n = 0; const parts = [], ip = req.headers['x-real-ip'] || req.socket.remoteAddress;
    req.on('data', d => { n += d.length; if (n > MAX.body) { say(413, { no: 'full' }); req.destroy(); } else parts.push(d); });
    req.on('end', () => {
      try { limit(ip, 0, MAX.posts, MIN); const b = JSON.parse(Buffer.concat(parts).toString()); if (!b || typeof b !== 'object') throw new No('bad'); say(200, does[m[1]](b, ip)); } catch (e) { if (!(e instanceof No) && !(e instanceof SyntaxError)) console.error(new Date().toISOString(), e.stack); say(e.status || (e instanceof SyntaxError ? 400 : 500), { no: e instanceof No ? e.message : 'bad' }); }
    });
  }
  setInterval(() => { const t = Date.now(); for (const [k, a] of seen) if (a.every(q => !q || t - q.at > 60 * MIN)) seen.delete(k); }, 10 * MIN).unref();
  return { handle };
}
module.exports = { make };

if (require.main === module) {
  const port = +(process.argv[2] || 8092), S = make(process.argv[3] || path.join(__dirname, '..', 'shelf')), server = http.createServer(S.handle);
  server.requestTimeout = 60000; server.headersTimeout = 10000; server.maxConnections = 200; server.listen(port, '127.0.0.1', () => console.log(`shelf on http://localhost:${port}/shelf/`)); server.on('error', e => { console.error(e.message); process.exit(1); });
}
