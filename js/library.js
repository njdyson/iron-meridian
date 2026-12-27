// Your own maps, kept in this browser (js/shelf.js carries them to your other devices), and the codes and links used to pass one to somebody else.
(function (G) {
  const KEY = 'im.mymaps', LIMIT = 200000; let list = null;
  const read = () => {
    if (list) return list; let l = []; try { l = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { /* private mode, or damaged */ }
    return (list = (Array.isArray(l) ? l : []).filter(whole));
  };
  const whole = e => { try { G.custom.unpack(e.doc); return typeof e.id === 'string' && /^\w+$/.test(e.id); } catch (x) { return false; } }; // readable is enough: a map still being worked on may break a rule or two
  const write = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; } };
  const GONE = 'im.mapsgone', gone = () => { try { return JSON.parse(localStorage.getItem(GONE)) || {}; } catch (e) { return {}; } }; // what was deleted here and when, so that another device doesn't bring it back
  const bury = (id, at) => { const g = gone(); if (at) g[id] = at; else delete g[id]; try { localStorage.setItem(GONE, JSON.stringify(Object.fromEntries(Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 200)))); } catch (e) { /* private mode */ } };
  const told = ok => { G.library.changed(); return ok; };
  const find = id => read().find(e => e.id === id);
  // The saved list can also change in another tab. Read it again before touching it, so neither tab undoes the other.
  const fresh = () => { list = null; return read(); };
  addEventListener('storage', e => { if (e.key === KEY) list = null; });

  const b64 = u => { let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const un64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function pump(bytes, through) {
    const w = through.writable.getWriter(), r = through.readable.getReader(), out = []; let n = 0; w.write(bytes).catch(() => {}); w.close().catch(() => {});
    for (;;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > LIMIT) { r.cancel(); throw new Error('too big'); } out.push(value); }
    const u = new Uint8Array(n); n = 0; for (const p of out) { u.set(p, n); n += p.length; } return u;
  }

  G.library = {
    all: read, get: id => (find(id) || {}).doc || null,
    put(id, doc) { fresh(); const e = find(id); if (e) { e.doc = doc; e.at = Date.now(); } else list.unshift({ id, doc, at: Date.now() }); return told(write()); },
    add(doc) { const t = JSON.stringify(doc), e = fresh().find(q => JSON.stringify(q.doc) === t); if (e) return e.id; const id = this.fresh(); return this.put(id, doc) ? id : null; },
    drop(id) { fresh(); list = list.filter(e => e.id !== id); bury(id, Date.now()); return told(write()); },
    fresh: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6), changed() {}, gone, at: id => (find(id) || {}).at || 0,
    take(id, doc, at) { fresh(); list = list.filter(e => e.id !== id); if (doc) { list.push({ id, doc, at }); list.sort((a, b) => b.at - a.at); bury(id, 0); } else bury(id, at); return write(); }, // what another device did: null deletes
    async encode(doc) { const u = new TextEncoder().encode(JSON.stringify(doc)); return typeof CompressionStream === 'function' ? 'IM1' + b64(await pump(u, new CompressionStream('deflate-raw'))) : 'IM0' + b64(u); },
    async decode(text) { // a bare code, or a link with one in it
      const m = /\b(IM[01])([\w-]+)\s*$/.exec(text.trim()); if (!m || m[2].length > LIMIT) throw new Error('That is not a map link or code. Check that all of it was copied.'); let o;
      try { const u = un64(m[2]); o = JSON.parse(new TextDecoder().decode(m[1] === 'IM1' ? await pump(u, new DecompressionStream('deflate-raw')) : u)); } catch (e) { throw new Error('That map code is incomplete or damaged. Try copying it again.'); }
      return G.custom.pack(G.custom.unpack(o)); // only what was understood is kept
    },
  };
})(globalThis.G = globalThis.G || {});
