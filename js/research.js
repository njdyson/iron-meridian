// The research tab in the sidebar: a card for each field, with its three levels and what comes next. The rules are in study.js.
(function (G) {
  const { X, B, FIELDS } = G.data;
  const PIC = {
    guns: 'M8 40V18q0-10 6-14q6 4 6 14v22zM26 40V18q0-10 6-14q6 4 6 14v22zM44 40V18q0-10 6-14q6 4 6 14v22z', plate: 'M32 3l22 7v14c0 9-9 15-22 20C19 39 10 33 10 24V10z',
    drive: 'M28 3h8l1.500 6 5 2 5.500-3 5.500 5.500-3 5.500 2 5 6 1.500v8l-6 1.500-2 5 3 5.500-5.500 5.500-5.500-3-5 2-1.500 6h-8l-1.500-6-5-2-5.500 3-5.500-5.500 3-5.500-2-5-6-1.500v-8l6-1.500 2-5-3-5.500 5.500-5.500 5.500 3 5-2zM32 20a9 9 0 100 18 9 9 0 000-18z',
    ore: 'M22 6h20l5 15H17zM8 27h20l5 16H3zM36 27h20l5 16H31z', tech: 'M38 2L12 29h16l-6 20 30-29H35z',
  };
  let P = null, key = '', grid = null; // P: what the page gives us
  const el = (tag, cls, text, to) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; to.append(n); return n; }, small = k => B[k].name.toLowerCase();
  const time = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

  // Why a level can't be started, in a few words for its button
  function reason(why, k) {
    const s = P.sim(), me = P.me(), l = X[k].lv[s.players[me].tech[k] || 0];
    return { none: `Needs a ${small('armoury')}`, taken: s.count(me, 'armoury') >= B.armoury.max ? 'Your centres are on other fields' : 'Needs a second centre', needs: l && l.req ? `Needs a ${small(l.req)}` : '' }[why] || '';
  }
  function state() { const s = P.sim(), me = P.me(), Q = s.players[me]; return [s.centres(me).length, s.count(me, 'armoury'), Q.fields.join(), Object.keys(X).map(k => s.cannot(me, k) + (Q.tech[k] || 0)).join()].join('|'); }
  function draw(g) {
    grid = g; key = state(); g.textContent = ''; const s = P.sim(), me = P.me(), Q = s.players[me], n = s.centres(me).length;
    el('p', 'lead', Q.fields.length >= FIELDS ? `Your two fields are chosen. ${n < FIELDS ? `Each ${small('armoury')} works on one of them.` : 'Both centres can work at once.'}` : Q.fields.length ? 'One more field to choose. It needs a centre of its own.' : `Choose two fields of the five. Each ${small('armoury')} takes one and keeps it.`, g);
    const order = Object.keys(X).sort((a, b) => Q.fields.includes(b) - Q.fields.includes(a)); // what you chose comes first
    for (const k of order) {
      const d = X[k], lv = Q.tech[k] || 0, why = s.cannot(me, k), c = el('section', 'field' + (Q.fields.includes(k) ? ' mine' : why === 'full' ? ' shut' : ''), '', g); c.id = 'fd-' + k; c.title = d.lv.map((l, i) => `${i ? '\n' : ''}Level ${i + 1}. ${l.name}${i < lv ? ' (done)' : ''}: ${l.tip}`).join('');
      const h = el('header', '', '', c); h.innerHTML = `<svg viewBox="-2 -2 68 54" aria-hidden="true"><path fill-rule="evenodd" d="${PIC[k]}"/></svg>`; el('b', '', d.name, h); const pips = el('span', 'pips', '', h); pips.setAttribute('aria-label', `Level ${lv} of ${d.lv.length}`); d.lv.forEach((_, i) => el('i', i < lv ? 'on' : '', '', pips));
      if (why === 'full') { if (lv) el('p', '', d.lv[lv - 1].tip, c); continue; } if (why === 'done') { el('p', '', d.lv[lv - 1].tip, c); continue; }
      const l = d.lv[lv]; if (!Q.fields.includes(k)) el('p', '', d.tip, c); else el('p', '', `Level ${lv + 1}: ${l.tip}`, c);
      if (why === 'busy') { const w = el('div', 'work', '', c); el('i', '', '', w); el('span', '', '', w); const x = el('button', '', '×', w); x.title = 'Stop and get the money back'; x.setAttribute('aria-label', `Stop researching ${d.name}`); x.onclick = () => { P.cmd({ t: 'drop', k }); P.click(0.6); }; continue; }
      const b = el('button', 'start', '', c); b.id = 'rs-' + k; if (why) { b.disabled = true; b.textContent = reason(why, k); continue; }
      el('span', '', Q.fields.includes(k) ? `Research level ${lv + 1}` : 'Choose', b); el('small', '', `$${l.cost.toLocaleString()}, ${time(l.time)}`, b); b.onclick = () => { b.blur(); P.start(k); };
    }
    tick();
  }
  function tick() { // called every frame while the tab is open: rebuilt only when something changed
    if (!grid) return; if (state() !== key) { draw(grid); return; } const s = P.sim(), me = P.me(), Q = s.players[me];
    for (const b of s.centres(me)) if (b.job) { const w = grid.querySelector(`#fd-${b.job.k} .work`); if (!w) continue; const j = b.job, l = X[j.k].lv[j.lv - 1]; w.children[0].style.width = j.prog * 100 + '%'; const t = j.wait ? 'No funds' : `${l.name}, ${Math.floor(j.prog * 100)}%`; if (w.children[1].textContent !== t) w.children[1].textContent = t; w.classList.toggle('stuck', !!j.wait); }
    for (const k in X) { const b = grid.querySelector('#rs-' + k); if (b && !b.disabled) b.classList.toggle('poor', Q.credits < X[k].lv[Q.tech[k] || 0].cost); }
  }
  // Is a centre standing idle with something it could be doing?
  function idle() { const s = P.sim(), me = P.me(); return s.centres(me).some(b => !b.job) && Object.keys(X).some(k => !s.cannot(me, k)); }
  G.research = { init(p) { P = p; }, draw, tick, idle };
})(globalThis.G = globalThis.G || {});
