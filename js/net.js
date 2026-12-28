// Online play, without the page: talks to the relay (server/relay.js) and keeps this machine's battle in step with the others.
// Every command goes to the relay first. It comes back in a numbered turn, the same for every player, and only then reaches the
// Sim. Nothing else about the battle is ever sent, so all machines must work it out alike: see js/num.js.
(function (G) {
  const TURN = G.data.TPS / 10; // ticks in one turn: the relay sends ten turns a second
  const URL_ = new URL('net/', location.href.split(/[?#]/)[0]).href, wait = ms => new Promise(r => setTimeout(r, ms));
  async function post(what, body, signal) {
    const r = await fetch(URL_ + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal }); if (r.ok) return r;
    let no = 'down'; try { no = (await r.json()).no || 'down'; } catch (e) { /* not from the relay */ } throw Object.assign(new Error(no), { no: r.status >= 500 && no !== 'busy' ? 'down' : no });
  }
  // All players must have exactly the same rules. This is a fingerprint of the files that make up the battle.
  const rules = (async () => {
    if (!/^http/.test(location.protocol)) return ''; // opened as a file: no online play
    let h1 = 5381, h2 = 52711; for (const f of ['data', 'num', 'map', 'custom', 'sim', 'forts', 'air', 'spy', 'gate', 'drone', 'truce', 'ai']) { const el = document.querySelector(`script[src*="js/${f}.js"]`), t = await (await fetch(el.src)).text(); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); if (c === 13) continue; h1 = Math.imul(h1, 33) ^ c; h2 = Math.imul(h2, 65599) + c | 0; } }
    return G.data.VERSION + '-' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
  })(); rules.catch(() => { /* said again when someone tries to play */ });

  // A command from another machine is checked before the Sim sees it. All machines drop the same ones.
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), { U, B } = G.data;
  function clean(c) {
    if (!c || typeof c !== 'object' || typeof c.t !== 'string' || c.t.length > 20) return null; const o = {};
    for (const k of Object.keys(c)) {
      const v = c[k]; if (k === '__proto__') return null;
      if (typeof v === 'number') { if (!Number.isFinite(v) || Math.abs(v) > 1e9) return null; o[k] = v; } else if (typeof v === 'string') { if (v.length > 40 || (k !== 't' && own(Object.prototype, v))) return null; o[k] = v; } else if (typeof v === 'boolean') o[k] = v;
      else if (Array.isArray(v)) { if (v.length > 1000 || !v.every(Number.isInteger)) return null; o[k] = v.slice(); } else if (v !== null && v !== undefined) return null;
    }
    const need = { move: 'ixy', amove: 'ixy', attack: 'in', stop: 'i', harvest: 'ic', dock: 'in', enter: 'in', mend: 'in', service: 'in', warp: 'in', load: 'in', unload: 'i', jump: 'nxy', guard: 'in', bed: 'i', explore: 'i', patrol: 'ip', deploy: 'i', lay: 'ixyk', wall: 'xyl', rig: 'in', rally: 'ixy', place: 'xyb', sell: 'n', repair: 'n', primary: 'n', super: 'xy', crew: 'n', helm: 'h', missile: 'n', scrap: 'n', drone: 'n', undrone: 'n', sendup: 'n', build: 't', cancel: 't' }[c.t] || '';
    for (const q of need) if (!{ i: () => Array.isArray(o.ids), p: () => Array.isArray(o.pts), x: () => typeof o.x === 'number', y: () => typeof o.y === 'number', n: () => Number.isInteger(o.id), h: () => ['f', 's', 'a', 'r', 'g'].every(k => typeof o[k] === 'number'), c: () => o.cell === undefined || Number.isInteger(o.cell), t: () => typeof o.type === 'string', l: () => Array.isArray(o.path) || (o.path === undefined && [o.x2, o.y2].every(v => typeof v === 'number')), k: () => typeof o.k === 'string' && (o.path === undefined || Array.isArray(o.path)) && (o.x2 === undefined) === (o.y2 === undefined) && [o.x2, o.y2].every(v => v === undefined || typeof v === 'number'), b: () => own(B, o.type) && Number.isInteger(o.x) && Number.isInteger(o.y) && (o.r === undefined || [0, 1, 2, 3].includes(o.r)) }[q]()) return null;
    return o;
  }

  class Net { // one seat in one room. who: which player in the battle each seat is, as computers have no seat. on(message) hears about everything except turns
    constructor(seat, on) { Object.assign(this, seat); this.on = on; this.who = new Map(); this.seq = 0; this.box = []; this.busy = false; this.dead = false; this.linked = false; this.ready = false; this.heard = 0; this.reset(); this.run(); }
    reset() { this.have = 0; this.turns = new Map(); this.told = 0; this.hold = null; this.n = 0; this.over = false; this.lagging = false; }
    static async make(what, me, room) { const r = await rules, s = await (await post(what, { rules: r, me, room, seats: 4 })).json(); return Object.assign(s, { rules: r }); }
    async run() {
      let tries = 0; const watch = setInterval(() => { if (this.linked && performance.now() - this.heard > 7000 && this.cut) this.cut.abort(); }, 1000); // a dead line often gives no error, only silence
      while (!this.dead) {
        try {
          this.cut = new AbortController(); const r = await post('in', { room: this.room, key: this.key, rules: this.rules, from: this.have }, this.cut.signal), rd = r.body.getReader(), td = new TextDecoder(); let buf = '';
          this.heard = performance.now(); this.linked = true; tries = 0;
          for (;;) { const { value, done } = await rd.read(); if (done) break; this.heard = performance.now(); buf += td.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l) this.take(JSON.parse(l)); } }
        } catch (e) { if (e.no && e.no !== 'down' && e.no !== 'busy') { this.dead = true; this.on({ t: 'no', why: e.no }); break; } if (!e.no && !(e instanceof TypeError) && e.name !== 'AbortError') console.error(e); }
        this.linked = false; if (this.dead) break; this.on({ t: 'link', on: false }); await wait(Math.min(5000, 300 * 2 ** tries++));
      } clearInterval(watch);
    }
    take(m) {
      if (Array.isArray(m)) { if (m[0] > this.have) { this.have = m[0]; if (m[1]) this.turns.set(m[0], m[1]); } this.on({ t: 'turn' }); return; }
      if (m.t === 'hello') { this.seq = Math.max(this.seq, m.seq); this.side = m.side; this.ready = true; this.on({ t: 'link', on: true }); this.flush(); }
      else if (m.t === 'start') { if (m.n === this.n) return; this.reset(); this.n = m.n; this.on(m); }
      else if (m.t === 'hold') { this.hold = m; this.on(m); } else if (m.t === 'go') { this.hold = null; this.on(m); }
      else { if (m.t === 'closed' || m.t === 'moved') this.dead = true; this.on(m); }
    }
    say(m) { this.box.push(m); this.flush(); }
    cmd(c) { const l = this.box[this.box.length - 1]; if (l && l.t === 'cmds' && l.c.length < 50) l.c.push(c); else this.box.push({ t: 'cmds', c: [c] }); this.flush(); }
    async flush() { // one parcel at a time, so commands can't overtake each other
      if (this.busy || !this.ready || !this.box.length) return; // before the relay's hello we don't know which number comes next
      this.busy = true; let tries = 0;
      await null; // let commands given in the same moment travel together
      while (this.box.length && tries < 12) {
        const m = this.box.splice(0, 40), seq = ++this.seq;
        for (; tries < 12; tries++) { try { await post('out', { room: this.room, key: this.key, seq, m }); tries = 0; break; } catch (e) { if (e.no && e.no !== 'down' && e.no !== 'busy') { this.box = []; break; } await wait(Math.min(4000, 250 * 2 ** tries)); } }
      } this.busy = false;
    }
    // ---------- keeping step ----------
    lead(sim) { return this.have * TURN - sim.tick; } // ticks we may run now
    // How fast to play: a little quicker with turns piling up, a little slower when they run short, so there is always one in hand.
    pace(sim) { const l = this.lead(sim); return l > 40 ? 8 : Math.min(2, Math.max(0.8, 1 + (l - 3) * 0.06)); }
    step(sim) { // runs one tick if it may, and says whether it did
      if (this.lead(sim) <= 0) { if (this.hold && this.told < this.have) { this.told = this.have; this.say({ t: 'done', n: this.n, turn: this.have }); } return false; } // the battle may be waiting to hear that we caught up
      const at = sim.tick / TURN;
      if (Number.isInteger(at)) { const c = this.turns.get(at + 1); if (c) { for (const [p, x] of c) { const k = clean(x), q = this.who.get(p); if (k && q !== undefined) sim.issue(q, k); } this.turns.delete(at + 1); } }
      sim.step(); sim.log.length = 0; const n = sim.tick / TURN;
      if (Number.isInteger(n)) {
        const late = this.have - n, was = this.lagging; this.lagging = late > 20 || (was && late > 4);
        if (n % 100 === 0) { this.say({ t: 'done', n: this.n, turn: n, at: n, sum: sim.sum() }); this.told = n; } else if (n - this.told >= 20 || (was && !this.lagging)) { this.say({ t: 'done', n: this.n, turn: n }); this.told = n; }
      }
      if (sim.over && !this.over) { this.over = true; this.say({ t: 'over', n: this.n }); } return true;
    }
    leave() { this.dead = true; this.box.push({ t: 'leave' }); this.busy ? 0 : this.flush(); setTimeout(() => this.cut && this.cut.abort(), 1500); }
  }
  // Is there a relay behind this page? 'yes', 'down' (there should be) or 'none' (opened as a file, or hosted without one).
  async function ping() { if (!/^http/.test(location.protocol)) return 'none'; try { const r = await fetch(URL_ + 'ping', { cache: 'no-store' }); if (r.ok) return (await r.json()).ok ? 'yes' : 'none'; return r.status >= 500 ? 'down' : 'none'; } catch (e) { return 'none'; } }
  G.net = { Net, ping, rules, clean, TURN };
})(globalThis.G = globalThis.G || {});
