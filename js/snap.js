// A battle frozen as JSON and thawed again. The title screen starts from these, so it opens in the middle of a fight.
(function (G) {
  const FRESH = new Set(['o', 'map', 'ents', 'fields', 'block', 'blockH', 'ring', 'gem', 'oreMax', 'oreCells', 'head', 'next', 'ev', 'log', 'pending', 'players']); // rebuilt by the constructor, or empty
  const TYPED = { Uint8Array, Uint16Array, Int32Array };
  const pack = (v, dp) => {
    if (v === undefined) return { $: 'u' }; if (typeof v === 'number') return Number.isFinite(v) ? (dp === undefined || Number.isInteger(v) ? v : +v.toFixed(dp)) : { $: v > 0 ? 'inf' : 'nan' };
    if (v === null || typeof v !== 'object') return v; const n = v.constructor.name;
    if (TYPED[n]) { const r = []; for (let i = 0; i < v.length;) { let j = i; while (j < v.length && v[j] === v[i]) j++; r.push(v[i], j - i); i = j; } return { $: n, n: v.length, r }; } // runs of equal values
    if (v instanceof Set) return { $: 'set', v: [...v].map(x => pack(x, dp)) }; if (v instanceof Map) return { $: 'map', v: [...v].map(([k, x]) => [pack(k, dp), pack(x, dp)]) };
    if (Array.isArray(v)) return v.map(x => pack(x, dp)); const o = {}; for (const k in v) o[k] = pack(v[k], dp); return o;
  };
  const open = v => {
    if (v === null || typeof v !== 'object') return v; if (Array.isArray(v)) return v.map(open);
    if (v.$ === 'u') return undefined; if (v.$ === 'inf') return Infinity; if (v.$ === 'nan') return NaN; if (v.$ === 'set') return new Set(v.v.map(open)); if (v.$ === 'map') return new Map(v.v.map(open));
    if (TYPED[v.$]) { const a = new TYPED[v.$](v.n); let i = 0; for (let k = 0; k < v.r.length; k += 2) { a.fill(v.r[k], i, i + v.r[k + 1]); i += v.r[k + 1]; } return a; }
    const o = {}; for (const k in v) o[k] = open(v[k]); return o;
  };
  // dp: round numbers to this many places to save space. Leave it out for an exact copy.
  function freeze(s, dp) {
    const out = { v: G.data.VERSION, o: s.o, ids: [...s.ents.keys()], s: {}, p: s.players.map(p => { const o = {}, b = {}; for (const k in p) if (k !== 'brain') o[k] = pack(p[k], dp); if (p.brain) for (const k in p.brain) if (p.brain[k] !== s && p.brain[k] !== p) b[k] = pack(p.brain[k], dp); return [o, b]; }) };
    for (const k in s) if (!FRESH.has(k)) out.s[k] = pack(s[k], dp); return out;
  }
  function thaw(f) {
    const s = new G.Sim(f.o); for (const k in f.s) s[k] = open(f.s[k]);
    f.p.forEach(([o, b], i) => { const p = s.players[i]; for (const k in o) p[k] = open(o[k]); if (p.brain) for (const k in b) p.brain[k] = open(b[k]); });
    const by = new Map(s.units.concat(s.blds).map(e => [e.id, e])); s.ents = new Map(f.ids.filter(i => by.has(i)).map(i => [i, by.get(i)])); s.fields.clear(); return s;
  }
  G.snap = { freeze, thaw };
})(globalThis.G = globalThis.G || {});
