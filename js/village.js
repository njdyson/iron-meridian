// The houses of a village, one recipe for each entry of HOMES in data.js, built the way models.js does it. They face +z, down the map.
// style: 0 is brick and tile, 1 is mud brick with flat roofs for the desert, 2 is timber under snow. Set G.models.style, then make them again.
// Anything marked as team colour takes the shade given in TINT instead, so that no two neighbours look alike. Whoever holds a house shows as a flag.
(function (G) {
  const M = G.models, { P, def } = M.kit, C = M.C, WOOD = 0x6b4d33, PALE = 0xe9e4d6, DOOR = [0x5a4030, 0x3f6a78, 0x5b3a26], SNOW = 0xe9eff0;
  const TINT = [[0xb5563a, 0x8a4a38, 0x6b7780, 0x8c6a48, 0xa8743c, 0x5f6f58], [0xf2dcb0, 0xe0b98a, 0xf4ead2, 0xd59f78, 0xe8cf9a, 0xcfae8c], [0xa8483a, 0xc79a4e, 0x6f8794, 0x8a6246, 0x5e7a66, 0x9a8468]].map(l => l.map(c => new THREE.Color(c)));
  const st = () => M.style || 0, T = k => ({ t: k });
  const STONE = [0xa79f90, 0xcbb189, 0x8d8a84];

  // walls: in brick country the walls are plaster and the roof carries the tint, elsewhere the walls do
  function walls(p, x, z, w, d, h, y = -0.12) {
    const s = st(), top = h - y; if (s === 0) p.box(x, y, z, w, top, d, PALE).box(x, y, z, w + 0.06, 0.2 - y, d + 0.06, STONE[0], { b: 0.01 });
    else if (s === 1) { p.box(x, y, z, w, top, d, PALE, { t: 1, b: 0.05 }); for (let i = -1; i <= 1; i += 0.5) p.cyl(x + i * w * 0.36, h - 0.16, z, 0.025, 0.025, d + 0.16, WOOD, { ax: 'z', s: 5 }); }
    else { p.box(x, y, z, w - 0.04, top, d - 0.04, PALE, T(0.95)); for (let v = 0.06; v < h - 0.05; v += 0.13) p.box(x, v, z, w + 0.02, 0.03, d + 0.02, PALE, { t: 0.95, b: 0 }); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(x + a * (w / 2 - 0.02), y, z + b * (d / 2 - 0.02), 0.09, top, 0.09, PALE, { b: 0.01 }); }
    return p;
  }
  // A roof over a box w by d whose walls end at h. along: the ridge runs along x, or else along z. Flat with a parapet in the desert
  function roof(p, x, z, w, d, h, up, along) {
    const s = st(); if (s === 1) { for (const e of [-1, 1]) p.box(x + e * (w / 2 - 0.04), h - 0.02, z, 0.09, 0.14, d + 0.02, PALE, { t: 0.95, b: 0.02 }).box(x, h - 0.02, z + e * (d / 2 - 0.04), w + 0.02, 0.14, 0.09, PALE, { t: 0.95, b: 0.02 }); return p; }
    if (s === 2) up *= 1.25; const a = (along ? d : w) / 2 + 0.13, l = (along ? w : d) + 0.24, o = along ? { ry: Math.PI / 2 } : {}, t = 0.09, k = up / a, q = { x, y: h, b: 0.012 };
    p.prof([[-a + 0.14, 0.02 + k * 0.02], [a - 0.14, 0.02 + k * 0.02], [0, up - k * 0.04]], z, l - 0.26, s ? PALE : PALE, Object.assign({ t: s ? 0.95 : 0 }, q, { b: 0 }, o)); // the gable ends
    for (const e of [-1, 1]) p.prof(e < 0 ? [[-a, -0.06], [-a, t - 0.06], [0, up + t], [0, up]] : [[a, -0.06], [0, up], [0, up + t], [a, t - 0.06]], z, l, s ? SNOW : 0xffffff, Object.assign({ t: s ? 0 : 1 }, q, o));
    if (!s) p.box(x, h + up + t - 0.02, z, along ? l : 0.07, 0.04, along ? 0.07 : l, 0xd8d0c4, { t: 1, b: 0.01 }); return p;
  }
  // Openings on a wall. side: 0 the front, 1 the right, 2 the back, 3 the left; at: how far along, seen from the middle; off: how far that wall is from the middle
  function hole(p, side, x, z, off, at, y, w, h, kind) {
    const s = st(), c = [0, 1, 0, -1][side], d = [1, 0, -1, 0][side], put = (a, out, v, W, H, D, col, o) => p.box(x + c * (off + out) + d * a, v, z + d * (off + out) - c * a, c ? D : W, H, c ? W : D, col, Object.assign({ b: 0 }, o));
    if (kind === 'door') { put(at, 0.012, y, w + 0.09, h + 0.05, 0.03, s === 1 ? WOOD : C.white); put(at, 0.03, y, w, h, 0.025, DOOR[s]); put(at, 0.09, y - 0.1, w + 0.14, 0.13, 0.18, STONE[s]); put(at + w * 0.33, 0.05, y + h * 0.48, 0.025, 0.025, 0.02, C.brass); return p; }
    put(at, 0.012, y - 0.03, w + 0.08, h + 0.06, 0.026, s === 1 ? WOOD : C.white); put(at, 0.026, y, w, h, 0.014, C.glass, { g: 0.22 }); put(at, 0.034, y, 0.016, h, 0.014, C.white); put(at, 0.04, y - 0.05, w + 0.12, 0.03, 0.07, s === 1 ? WOOD : STONE[s]);
    if (s !== 1 && w < 0.26) for (const e of [-1, 1]) put(at + e * (w / 2 + 0.075), 0.02, y - 0.02, 0.09, h + 0.04, 0.03, s ? WOOD : 0x4f6b5c); return p;
  }
  const chimney = (p, x, z, y, h) => st() === 1 ? p.cyl(x, y - 0.1, z, 0.07, 0.05, 0.3, PALE, { t: 0.95, s: 7 }) : p.box(x, y, z, 0.17, h, 0.17, st() ? STONE[2] : 0x96543f, { b: 0.01 }).box(x, y + h, z, 0.21, 0.05, 0.21, STONE[0], { b: 0.01 }).cyl(x, y + h + 0.05, z, 0.045, 0.04, 0.09, 0x9a5b42, { s: 7 });
  const logs = (p, x, z) => { for (const [i, j] of [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1]]) p.cyl(x + i * 0.1, 0.05 + j * 0.085, z, 0.05, 0.05, 0.34, i % 1 ? 0x8a6a48 : 0x79593c, { ax: 'z', s: 7 }); return p; };
  const barrel = (p, x, z) => p.cyl(x, -0.05, z, 0.085, 0.085, 0.27, 0x6f5238, { s: 9 }).cyl(x, 0.03, z, 0.092, 0.092, 0.025, C.dark, { s: 9 }).cyl(x, 0.14, z, 0.092, 0.092, 0.025, C.dark, { s: 9 });
  const fence = (p, x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(l / 0.19)); for (let i = 0; i <= n; i++) p.box(x0 + (x1 - x0) * i / n, -0.1, z0 + (z1 - z0) * i / n, 0.045, 0.33, 0.045, st() ? WOOD : 0xd8d2c4, { b: 0 }); for (const y of [0.05, 0.15]) p.box((x0 + x1) / 2, y, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.03, 0.03, Math.abs(z1 - z0) + 0.03, st() ? WOOD : 0xd8d2c4, { b: 0 }); return p; };
  const beds = (p, x, z) => { p.box(x, -0.08, z, 0.42, 0.12, 0.22, 0x4d3a28, { b: 0.01 }); for (let i = 0; i < 4; i++) p.sph(x - 0.15 + i * 0.1, 0.07, z + (i % 2 ? 0.04 : -0.04), 0.055, st() === 2 ? 0xcfd8d6 : [0x5f7f3a, 0x86953f][i % 2], { s: 6, v: 4 }); return p; };

  const HOME = [
    () => { // cottage: low, with a wing, a porch and a patch of garden
      const p = walls(walls(P(), -0.12, -0.12, 1.45, 0.95, 0.66), 0.42, 0.42, 0.62, 0.55, 0.52); roof(roof(p, -0.12, -0.12, 1.45, 0.95, 0.66, 0.46, 1), 0.42, 0.42, 0.62, 0.55, 0.52, 0.3, 0);
      hole(p, 0, 0, 0, 0.355, -0.2, 0.06, 0.24, 0.44, 'door'); hole(p, 0, 0, 0, 0.355, -0.6, 0.24, 0.22, 0.24); hole(p, 0, 0.42, 0, 0.695, 0, 0.2, 0.22, 0.22); for (const a of [-0.35, 0.3]) hole(p, 2, -0.12, 0, 0.595, a, 0.24, 0.22, 0.24); hole(p, 3, 0, -0.12, 0.845, 0, 0.24, 0.24, 0.24);
      chimney(p, -0.55, -0.25, 0.7, 0.5); return beds(fence(p, -0.9, 0.86, -0.32, 0.86), -0.62, 0.62);
    },
    () => { // house: two floors under a steep roof
      const p = walls(P(), 0, -0.08, 1.3, 1.3, 1.02); roof(p, 0, -0.08, 1.3, 1.3, 1.02, 0.62, 0); hole(p, 0, 0, 0, 0.57, 0, 0.06, 0.27, 0.48, 'door');
      for (const x of [-0.42, 0.42]) { hole(p, 0, 0, 0, 0.57, x, 0.24, 0.2, 0.27); hole(p, 0, 0, 0, 0.57, x * 0.8, 0.7, 0.18, 0.23); hole(p, 2, 0, 0, 0.73, x, 0.24, 0.2, 0.27); for (const s of [1, 3]) { hole(p, s, 0, -0.08, 0.65, x, 0.24, 0.2, 0.27); hole(p, s, 0, -0.08, 0.65, x, 0.7, 0.18, 0.22); } }
      if (st() !== 1) hole(p, 0, 0, 0, 0.57, 0, 1.12, 0.17, 0.2); p.box(0, 0.62, 0.72, 0.5, 0.05, 0.3, st() ? WOOD : 0xffffff, T(st() ? 0 : 1)); for (const x of [-0.2, 0.2]) p.box(x, -0.1, 0.82, 0.05, 0.73, 0.05, WOOD, { b: 0 }); chimney(p, 0.42, -0.35, 1.1, 0.62); return barrel(p, 0.8, 0.45);
    },
    () => { // tall house: narrow, three floors, with a lean-to
      const p = walls(walls(P(), -0.2, -0.1, 1.02, 1.1, 1.42), 0.56, -0.05, 0.52, 0.85, 0.5); const s = st();
      if (s === 1) roof(p, -0.2, -0.1, 1.02, 1.1, 1.42, 0, 0).cyl(-0.2, 1.4, -0.1, 0.36, 0.36, 0.06, PALE, { t: 0.95, s: 14 }).sph(-0.2, 1.45, -0.1, 0.34, PALE, { t: 0.95, s: 14, v: 8, half: 1 }); else roof(p, -0.2, -0.1, 1.02, 1.1, 1.42, 0.5, 1);
      p.prof([[-0.3, 0.02], [0.3, -0.16], [0.3, -0.09], [-0.3, 0.1]], -0.05, 1.0, s === 2 ? SNOW : 0xffffff, { t: s === 2 ? 0 : 1, x: 0.58, y: 0.58, b: 0.01 });
      hole(p, 0, -0.2, 0, 0.45, 0.2, 0.06, 0.25, 0.46, 'door'); hole(p, 0, -0.2, 0, 0.45, -0.24, 0.24, 0.2, 0.25); for (const y of [0.66, 1.06]) { for (const x of [-0.24, 0.22]) { hole(p, 0, -0.2, 0, 0.45, x, y, 0.17, 0.23); hole(p, 2, -0.2, 0, 0.65, x, y, 0.17, 0.23); } hole(p, 3, -0.2, -0.1, 0.51, 0, y, 0.18, 0.23); }
      hole(p, 1, 0, -0.05, 0.82, 0, 0.17, 0.22, 0.2); p.box(-0.2, 0.6, 0.53, 0.9, 0.04, 0.2, WOOD, { b: 0 }); if (s !== 1) chimney(p, -0.52, -0.3, 1.5, 0.5); return logs(p, 0.45, 0.62);
    },
    () => { const p = walls(P(), 0, -0.02, 0.76, 0.72, 0.48); roof(p, 0, -0.02, 0.76, 0.72, 0.48, 0.32, 1); hole(p, 0, 0, 0, 0.34, -0.12, 0.04, 0.2, 0.36, 'door'); hole(p, 0, 0, 0, 0.34, 0.19, 0.2, 0.15, 0.17); hole(p, 1, 0, 0, 0.38, 0, 0.2, 0.16, 0.17); return p.cyl(0.22, 0.6, -0.18, 0.035, 0.035, 0.32, C.dark, { s: 6 }).cyl(0.22, 0.92, -0.18, 0.06, 0.02, 0.05, C.dark, { s: 6 }); }, // cabin
    () => { // barn: big doors, a hay loft, bales outside
      const s = st(), p = walls(P(), 0, -0.1, 2.35, 1.35, 0.86); roof(p, 0, -0.1, 2.35, 1.35, 0.86, 0.66, 1);
      p.box(0, -0.08, 0.585, 0.92, 0.84, 0.03, s === 1 ? WOOD : C.white, { b: 0 }).box(0, -0.08, 0.6, 0.82, 0.77, 0.03, s ? WOOD : 0x7c3b2c, { b: 0 }).box(0, -0.08, 0.622, 0.025, 0.77, 0.012, 0x2a1c12, { b: 0 }); for (const e of [-1, 1]) for (const r of [-1, 1]) p.box(e * 0.205, 0.28, 0.622, 0.75, 0.05, 0.012, s ? 0x8a6a48 : C.white, { b: 0, rz: r * 1.08 });
      for (const x of [-0.85, 0.85]) hole(p, 0, 0, 0, 0.575, x, 0.3, 0.24, 0.2); for (const x of [-0.8, 0, 0.8]) hole(p, 2, 0, 0, 0.775, x, 0.35, 0.24, 0.2); for (const q of [1, 3]) { hole(p, q, 0, -0.1, 1.175, 0, 0.3, 0.26, 0.22); if (s !== 1) p.box((q === 1 ? 1 : -1) * 1.18, 0.9, -0.1, 0.05, 0.3, 0.32, WOOD, { b: 0 }); }
      for (const [x, z, y] of [[-1.05, 0.78, 0], [-0.72, 0.8, 0], [-0.9, 0.79, 0.27]]) p.cyl(x, 0.12 + y, z, 0.15, 0.15, 0.26, 0xc9a552, { ax: 'z', s: 11 }).cyl(x, 0.12 + y, z, 0.05, 0.05, 0.27, 0xa8863e, { ax: 'z', s: 8 }); return fence(p, 0.68, 0.84, 1.36, 0.84);
    },
    () => { // chapel: a nave with a tower and spire over the door, or a dome in the desert
      const s = st(), p = walls(P(), 0, -0.35, 1.25, 1.95, 0.98); roof(p, 0, -0.35, 1.25, 1.95, 0.98, 0.72, 0); walls(p, 0, 0.85, 0.72, 0.72, 1.72);
      if (s === 1) p.cyl(0, 1.7, 0.85, 0.3, 0.3, 0.08, PALE, { t: 0.95, s: 14 }).sph(0, 1.76, 0.85, 0.3, PALE, { t: 0.95, s: 14, v: 8, half: 1 }).cyl(0, 0.97, -0.45, 0.46, 0.46, 0.1, PALE, { t: 0.95, s: 16 }).sph(0, 1.05, -0.45, 0.45, PALE, { t: 0.95, s: 16, v: 8, half: 1 }).cyl(0, 2.04, 0.85, 0.02, 0.01, 0.22, C.brass, { s: 5 });
      else p.box(0, 1.7, 0.85, 0.84, 0.07, 0.84, STONE[s], { b: 0.01 }).cyl(0, 1.77, 0.85, 0.56, 0.01, 0.95, s ? 0xdfe7e9 : 0xffffff, { t: s ? 0 : 1, s: 4, ry: Math.PI / 4 }).cyl(0, 2.66, 0.85, 0.016, 0.012, 0.24, C.brass, { s: 5 }).sph(0, 2.72, 0.85, 0.035, C.brass, { s: 6, v: 4 });
      hole(p, 0, 0, 0, 1.21, 0, 0.06, 0.32, 0.56, 'door'); for (const q of [0, 1, 3]) p.box([0, 0.365, 0, -0.365][q], 1.28, 0.85 + (q ? 0 : 0.365), q ? 0.02 : 0.26, 0.32, q ? 0.26 : 0.02, 0x1d1916, { b: 0 }).box([0, 0.37, 0, -0.37][q], 1.38, 0.85 + (q ? 0 : 0.37), q ? 0.03 : 0.28, 0.025, q ? 0.28 : 0.03, STONE[0], { b: 0 }).cyl([0, 0.36, 0, -0.36][q], 1.02, 0.85 + (q ? 0 : 0.36), 0.1, 0.1, 0.05, C.white, { ax: q ? 'x' : 'z', s: 12 });
      for (const q of [1, 3]) for (const z of [-0.65, -0.05, 0.55]) { hole(p, q, 0, -0.35, 0.625, z, 0.34, 0.15, 0.42); if (z < 0.5) p.box((q === 1 ? 1 : -1) * 0.66, -0.12, -0.35 + (z + 0.3) * (q === 1 ? -1 : 1), 0.12, 0.78, 0.13, STONE[s], { b: 0.02 }); }
      return p.cyl(0, 0.66, -1.325, 0.17, 0.17, 0.02, C.white, { ax: 'z', s: 12 }).cyl(0, 0.66, -1.335, 0.13, 0.13, 0.02, 0x27343a, { ax: 'z', s: 12, g: 0.1 });
    },
    () => { // a row of shops: three fronts under awnings, each its own height
      const p = P(), s = st(), H = [1.0, 1.24, 0.92]; [-0.9, 0, 0.9].forEach((x, i) => {
        walls(p, x, -0.08, 0.88, 1.3, H[i]); roof(p, x, -0.08, 0.88 - (s === 1 ? 0 : 0.24), 1.3, H[i], 0.42, i !== 1);
        const f = [0x8a3f34, 0x3f5f6b, 0x5d6b3c][i]; p.box(x, 0.05, 0.585, 0.74, 0.5, 0.02, f, { b: 0 }).box(x - 0.13, 0.14, 0.6, 0.38, 0.33, 0.014, C.glass, { b: 0, g: 0.35 }).box(x + 0.23, 0.0, 0.6, 0.18, 0.47, 0.016, DOOR[s], { b: 0 }).box(x, 0.58, 0.6, 0.74, 0.1, 0.03, C.cream, { b: 0 });
        for (let k = 0; k < 6; k++) p.box(x - 0.31 + k * 0.124, 0.5, 0.74, 0.12, 0.02, 0.3, k % 2 ? C.cream : f, { rx: 0.42, b: 0 }); if (H[i] > 0.95) for (const a of [-0.2, 0.2]) hole(p, 0, x, 0, 0.57, a, 0.74, 0.16, 0.2); for (const a of [-0.2, 0.2]) hole(p, 2, x, 0, 0.73, a, 0.3, 0.17, 0.24);
      }); for (const q of [1, 3]) hole(p, q, 0, -0.08, 1.34, 0, 0.4, 0.2, 0.26); chimney(p, -0.45, -0.4, 1.1, 0.5); p.box(0.62, -0.08, 0.86, 0.2, 0.14, 0.16, WOOD, { b: 0 }).box(0.86, -0.08, 0.87, 0.18, 0.12, 0.15, 0x8a6a48, { b: 0 }); return barrel(p, -1.2, 0.84);
    },
    () => { // windmill: a round tower. The sails are a part of their own
      const s = st(), p = P().cyl(0, -0.12, 0, 0.66, 0.42, 1.62, PALE, { s: 14, t: s ? 0.95 : 0 }).cyl(0, -0.12, 0, 0.7, 0.68, 0.24, STONE[s], { s: 14 }).cyl(0, 0.66, 0, 0.56, 0.55, 0.05, s ? WOOD : STONE[0], { s: 14 });
      p.cyl(0, 1.49, 0, 0.49, 0.47, 0.07, WOOD, { s: 14 }).cyl(0, 1.56, 0, 0.47, 0.06, 0.46, s === 2 ? SNOW : s ? 0x8a6a48 : 0xffffff, { t: s ? 0 : 1, s: 14 }).cyl(0, 1.62, 0.34, 0.06, 0.06, 0.5, WOOD, { ax: 'z', s: 7 });
      hole(p, 0, 0, 0, 0.6, 0, 0.04, 0.27, 0.46, 'door'); hole(p, 0, 0, 0, 0.5, 0, 0.92, 0.17, 0.22); for (const q of [1, 3]) hole(p, q, 0, 0, 0.55, 0, 0.42, 0.18, 0.22); for (const x of [0.62, 0.78]) p.sph(x, 0.04, 0.55, 0.1, 0xb59a6a, { s: 7, v: 5 }); return p;
    },
  ];
  function sails() {
    const p = P().cyl(0, 0, 0, 0.09, 0.09, 0.1, WOOD, { ax: 'z', s: 8 }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4, c = Math.cos(a), s = Math.sin(a); p.box(c * 0.5, s * 0.5 - 0.02, 0, 0.98, 0.04, 0.035, WOOD, { rz: a, b: 0 }); p.box(c * 0.6 - s * 0.1, s * 0.6 + c * 0.1 - 0.09, 0.005, 0.72, 0.18, 0.014, st() === 1 ? 0xe2cfa4 : 0xe6dfcd, { rz: a, b: 0 }); for (let k = 0; k < 4; k++) p.box(c * (0.3 + k * 0.2) - s * 0.1, s * (0.3 + k * 0.2) + c * 0.1 - 0.1, 0.016, 0.02, 0.2, 0.014, WOOD, { rz: a, b: 0 }); } return p.done();
  }
  // The one room a soldier walked by a person sees from inside, for a house of w by d cells. Every cell of a wall has an opening, and ride.js asks the same numbers what is in the way.
  // out: how far the inside of a wall is from the edge of the house. sill and head: bottom and top of an opening, win: how wide. The floor is at floor and the ceiling at top.
  const ROOM = M.ROOM = { out: 0.12, floor: 0.04, sill: 0.42, head: 1.0, win: 0.7, top: 1.22 };
  M.room = (w, d) => {
    const p = P(), s = st(), R = ROOM, W2 = w / 2 - R.out, D2 = d / 2 - R.out, wall = [0xcfc6b2, 0xd2b48a, 0x8a6a48][s], trim = s === 1 ? WOOD : s ? 0x5a4230 : 0x8b7a62, t = 0.1;
    p.box(0, R.floor - 0.12, 0, w, 0.1, d, 0x4a3826, { b: 0 }); const n = Math.round(w * 5); for (let i = 0; i < n; i++) p.box(-w / 2 + (i + 0.5) * w / n, R.floor - 0.03, 0, w / n - 0.012, 0.03, d - 0.05, i % 3 ? 0x6d543a : 0x7a5f42, { b: 0 });
    p.box(0, R.top, 0, w, 0.06, d, s ? 0x6a5138 : 0xb9b09c, { b: 0 }); for (let x = -W2 + 0.35; x < W2; x += 0.62) p.box(x, R.top - 0.08, 0, 0.09, 0.09, d - 0.1, WOOD, { b: 0 });
    for (const [L, off, k] of [[w, D2, 0], [d, W2, 1]]) for (const e of [-1, 1]) {
      const put = (a, y, len, h, out, thick, col, o) => k ? p.box(e * (off + out), y, a, thick, h, len, col, Object.assign({ b: 0 }, o)) : p.box(a, y, e * (off + out), len, h, thick, col, Object.assign({ b: 0 }, o));
      put(0, 0, L, R.sill, t / 2, t, wall); put(0, R.head, L, R.top - R.head, t / 2, t, wall); put(0, R.floor, L - 0.1, 0.07, -0.012, 0.024, trim);
      for (let i = 0; i <= L; i++) { const g = 1 - R.win, a = i === 0 ? -L / 2 + g / 4 : i === L ? L / 2 - g / 4 : i - L / 2; put(a, R.sill, i % L ? g : g / 2, R.head - R.sill, t / 2, t, wall); }
      for (let i = 0; i < L; i++) { const a = i + 0.5 - L / 2, h = R.head - R.sill; put(a, R.sill - 0.03, R.win + 0.06, 0.035, 0, 0.17, trim); put(a, R.head - 0.02, R.win + 0.04, 0.04, 0, 0.13, trim); for (const q of [-1, 1]) put(a + q * (R.win / 2 - 0.005), R.sill, 0.03, h, 0, 0.13, trim); }
    }
    p.box(-W2 + 0.13, R.floor, -D2 + 0.13, 0.22, 0.2, 0.22, 0x7a6040, { b: 0.01 }); if (w > 1) p.cyl(W2 - 0.14, R.floor, -D2 + 0.14, 0.1, 0.1, 0.27, 0x6f5238, { s: 10 }).box(-W2 + 0.14, R.floor, D2 - 0.16, 0.24, 0.13, 0.28, 0x8a7a58, { b: 0.03 });
    return p.done();
  };
  // What is left of a house of w by d cells once it has been shot down: the corners of its walls, a heap of what fell in, and beams
  M.fallen = (w, d) => {
    const s = st(), r = G.map.rng(w * 11 + d * 5 + s), p = P(), W2 = w / 2 - 0.3, D2 = d / 2 - 0.32, J = k => (r() - 0.5) * k, inner = [0x96543f, 0xb8986c, WOOD][s], bit = [PALE, 0x96543f, STONE[0], 0x5a4a3c], sand = [PALE, 0xcbb189, 0xb8986c, WOOD], wood = [WOOD, 0x4a3626, 0x8a6a48, STONE[2]], C4 = [bit, sand, wood][s];
    p.box(0, -0.1, 0, W2 * 2 + 0.1, 0.14, D2 * 2 + 0.1, 0x4d443a, { b: 0.02 });
    for (const [L, off, k] of [[W2, D2, 0], [D2, W2, 1]]) for (const e of [-1, 1]) { const n = Math.max(3, Math.round(L * 2 / 0.17)); for (let i = 0; i < n; i++) { // each wall in upright strips: high at the corners, down to nothing in the middle
      const a = -L + (i + 0.5) * L * 2 / n, far = Math.abs(a) / L, h = (0.05 + 0.62 * far * far * far) * (0.55 + r() * 0.6) * (e < 0 ? 1.15 : 0.75); if (h < 0.07) continue; const put = (h, t, col, o) => k ? p.box(e * off, -0.04, a, t, h, L * 2 / n + 0.005, col, Object.assign({ b: 0 }, o)) : p.box(a, -0.04, e * off, L * 2 / n + 0.005, h, t, col, Object.assign({ b: 0 }, o));
      put(h + 0.04, 0.1, PALE, s ? { t: 0.95 } : {}); put(h + 0.07, 0.055, inner); } }
    for (let i = 0; i < w * d * 9; i++) { const z = 0.1 + r() * 0.2; p.box(J(W2 * 1.8), 0.02 + r() * 0.08, J(D2 * 1.8), z, 0.04 + r() * 0.1, z * (0.5 + r() * 0.6), C4[r() * 4 | 0], { rx: J(0.9), ry: r() * 6, rz: J(0.9), b: 0 }); }
    if (s !== 1) for (let i = 0; i < w * d * 3; i++) p.box(J(W2 * 1.7), 0.09 + r() * 0.08, J(D2 * 1.7), 0.24, 0.03, 0.17, s ? SNOW : 0xffffff, { t: s ? 0 : 1, rx: J(0.8), ry: r() * 6, rz: J(0.8), b: 0 }); // roof
    for (let i = 0; i < w * d + 1; i++) { const x = J(W2 * 1.2), z = J(D2 * 1.2), a = r() * 6; p.bar([x, 0.05, z], [x + Math.cos(a) * 0.5, 0.2 + r() * 0.32, z + Math.sin(a) * 0.5], 0.032, 0.028, i % 2 ? 0x2e241b : WOOD, { s: 4 }); }
    return p.done();
  };
  const TOP = [1.15, 1.6, 1.9, 0.8, 1.5, 2.2, 1.5, 2.1];
  G.data.HOMES.forEach((d, k) => { M.make['house' + k] = () => def([{ g: HOME[k]().done() }].concat(k === 7 ? [{ g: sails(), y: 1.62, z: 0.6, turn: 0.45 }] : []), TOP[k]); });
  M.make.house = M.make.house0; // stands for any of them where only a rough size is needed
  M.tint = (id, theme) => { const l = TINT[STYLE[theme]]; return l[(id * 7 + (id >> 3)) % l.length]; };
  const STYLE = M.STYLE = { temperate: 0, desert: 1, snow: 2 }; M.style = 0;
})(globalThis.G = globalThis.G || {});
