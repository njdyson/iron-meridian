// Pictures of a map for the title screen: small ones to choose from and a large one to study.
// Drawn on a plain canvas, turned the same way as the battlefield and the radar.
(function (G) {
  const { N, T } = G.map, SQUASH = 0.76; // how flat the diamond looks from the camera's angle
  const rgb = h => [h >> 16, h >> 8 & 255, h & 255], mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // The ground seen from straight above, K pixels to a cell. Heights are sampled S times a cell and blended in between.
  function paint(m, K, S) {
    const th = G.THEMES[m.theme], n = N * K, g = N * S + 1, H = new Float32Array(g * g), R = new Float32Array(g * g);
    for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) { H[y * g + x] = m.height(x / S, y / S); R[y * g + x] = m.roadD(x / S, y / S); }
    const c = document.createElement('canvas'); c.width = c.height = n; const q = c.getContext('2d'), im = q.createImageData(n, n), d = im.data, nz = G.map.valueNoise(m.seed + 31);
    const gA = rgb(th.gA), gB = rgb(th.gB), dirt = rgb(th.dirt), rock = rgb(th.rock), top = rgb(th.top), wS = rgb(th.wS), wD = rgb(th.wD), sand = rgb(th.sand);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = (x + 0.5) / K * S, Y = (y + 0.5) / K * S, i = X | 0, j = Y | 0, u = X - i, v = Y - j, k = j * g + i;
      const at = A => (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + g] * (1 - u) + A[k + g + 1] * u) * v;
      const h = at(H), sx = (H[k + 1] - H[k]) * (1 - v) + (H[k + g + 1] - H[k + g]) * v, sy = (H[k + g] - H[k]) * (1 - u) + (H[k + g + 1] - H[k + 1]) * u;
      const slope = Math.sqrt(sx * sx + sy * sy) * S; let p;
      if (h < -0.34) p = mix(wS, wD, clamp((-0.34 - h) / 0.5, 0, 1));
      else {
        p = mix(gA, gB, clamp(nz(x / K * 0.16, y / K * 0.16) * 1.6 - 0.3, 0, 1));
        p = mix(p, dirt, clamp(1.9 - at(R), 0, 1) * 0.85); if (h < -0.05) p = mix(p, sand, 0.6);
        p = mix(p, top, clamp((h - 0.6) / 0.6, 0, 1)); p = mix(p, rock, clamp((slope - 0.55) / 0.5, 0, 1));
        const l = clamp((m.theme === 'snow' ? 1.02 : 1.22) + (sx - sy * 0.8) * S * 0.45, 0.45, 1.75); p = [p[0] * l, p[1] * l, p[2] * l];
      }
      const o = (y * n + x) * 4; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = 255;
    }
    q.putImageData(im, 0, 0); q.scale(K, K); const r = G.map.rng(m.seed + 5), dot = (x, y, s) => { q.beginPath(); q.arc(x, y, s, 0, 7); q.fill(); };
    const leaf = m.theme === 'snow' ? ['#3f5a50', '#6d8a80'] : m.theme === 'desert' ? ['#6b6a34', '#8a8443'] : ['#1f3a1e', '#3a5a2b'];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, cx = x + 0.5 + (r() - 0.5) * 0.5, cy = y + 0.5 + (r() - 0.5) * 0.5;
      if (m.type[i] === T.TREE) { q.fillStyle = '#0005'; dot(cx + 0.25, cy + 0.1, 0.62); q.fillStyle = leaf[0]; dot(cx, cy, 0.62); q.fillStyle = leaf[1]; dot(cx - 0.12, cy - 0.16, 0.34); }
      else if (m.ore[i]) { q.fillStyle = m.gem[i] ? '#1d8f86' : '#a8741a'; dot(cx, cy, 0.62); q.fillStyle = m.gem[i] ? '#62ead8' : '#ffd257'; dot(cx, cy, 0.4); }
    }
    for (const b of m.bridges) { q.save(); q.translate(b.x, b.y); q.rotate(G.map.angle(b)); q.fillStyle = '#4a443b'; q.fillRect(-b.len / 2, -b.w / 2, b.len, b.w); q.fillStyle = '#c9bfa6'; q.fillRect(-b.len / 2, -b.w / 2 + 0.5, b.len, b.w - 1); q.restore(); }
    for (const h of m.decor) { const x = h.x - h.w / 2, y = h.y - h.h / 2; q.fillStyle = '#0006'; q.fillRect(x + 0.3, y + 0.3, h.w, h.h); q.fillStyle = '#a5563f'; q.fillRect(x, y, h.w - 0.1, h.h - 0.1); q.fillStyle = '#c97a5c'; q.fillRect(x, y, h.w - 0.1, h.h / 2 - 0.1); }
    return c;
  }

  // v: zoom (1 fits the whole map) and the map point in the middle. o: a colour and a name for each base (null: nobody starts there), whether to add labels, and lines to draw over it.
  function draw(c, pic, m, v, o) {
    const q = c.getContext('2d'), w = c.width, h = c.height, s = scale(w, h, v.z);
    q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, w, h); q.setTransform(s, s * SQUASH, -s, s * SQUASH, w / 2 - (v.x - v.y) * s, h / 2 - (v.x + v.y) * s * SQUASH);
    q.imageSmoothingQuality = 'high'; q.drawImage(pic, 0, 0, N, N); q.setTransform(1, 0, 0, 1, 0, 0);
    const at = (x, y) => [w / 2 + (x - v.x - (y - v.y)) * s, h / 2 + (x - v.x + (y - v.y)) * s * SQUASH], u = o.unit;
    if (o.lines && o.labels) for (const [a, b, c2, d] of o.lines) { q.beginPath(); q.moveTo(...at(a, b)); q.lineTo(...at(c2, d)); q.lineCap = 'round'; for (const [l, k] of [[6, '#000a'], [3, '#fff']]) { q.lineWidth = l * u; q.strokeStyle = k; q.setLineDash([12 * u, 9 * u]); q.stroke(); } q.setLineDash([]); } // the border during a truce
    if (o.labels) for (const d of m.derricks) { const [x, y] = at(d.x + 1, d.y + 1); derrick(q, x, y, u); }
    m.starts.forEach((p, i) => {
      const [x, y] = at(p.x, p.y), r = u * (o.labels ? 11 : 6); if (!o.cols[i]) { q.beginPath(); q.arc(x, y, r * 0.7, 0, 7); q.lineWidth = u * 2; q.strokeStyle = '#fff9'; q.stroke(); return; } q.beginPath(); q.arc(x, y, r, 0, 7); q.fillStyle = o.cols[i]; q.fill(); q.lineWidth = u * (o.labels ? 3 : 2); q.strokeStyle = '#fff'; q.stroke();
      if (o.labels) text(q, o.names[i], x, y + r + u * 17, u);
    });
  }
  function derrick(q, x, y, u) { q.save(); q.translate(x, y); q.scale(u, u); q.lineJoin = 'round'; q.beginPath(); q.moveTo(-6, 7); q.lineTo(0, -9); q.lineTo(6, 7); q.closePath(); q.lineWidth = 5; q.strokeStyle = '#14100c'; q.stroke(); q.fillStyle = '#14100c'; q.fill(); q.lineWidth = 2; q.strokeStyle = '#fff'; q.stroke(); q.restore(); }
  function text(q, t, x, y, u) { q.font = `700 ${16 * u}px "Barlow Semi Condensed",sans-serif`; q.textAlign = 'center'; q.lineJoin = 'round'; q.lineWidth = 4 * u; q.strokeStyle = '#000c'; q.strokeText(t, x, y); q.fillStyle = '#fff'; q.fillText(t, x, y); }
  const scale = (w, h, z) => Math.min(w / (2 * N), h / (2 * N * SQUASH)) * z;
  // screen movement to map movement
  const move = (dx, dy, s) => { const a = dx / s, b = dy / (s * SQUASH); return [(a + b) / 2, (b - a) / 2]; };

  G.preview = { paint, draw, derrick, scale, move, SQUASH };
})(globalThis.G = globalThis.G || {});
