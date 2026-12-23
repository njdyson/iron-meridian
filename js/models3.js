// Spies, carriers, the transport helicopter, jets and their runway. Same rules as models.js.
(function (G) {
  const { C, make, kit: { P, def, soldier, body, sleeve, wheels, slab } } = G.models, T1 = { t: 1 }, COAT = 0x6b5d47, FELT = 0x3a342c;
  const blades = (n, r, w) => { const q = P(); for (let i = 0; i < n; i++) { const a = i * 6.283 / n, c = Math.cos(a), s = Math.sin(a); q.box(c * r / 2, 0, s * r / 2, r, 0.015, w, C.black, { ry: -a, b: 0 }).box(c * r * 0.93, 0.001, s * r * 0.93, r * 0.09, 0.016, w + 0.002, C.brass, { ry: -a, b: 0 }); } return q.cyl(0, -0.04, 0, 0.05, 0.04, 0.07, C.steel, { s: 8 }).done(); };

  Object.assign(make, {
    // A long coat with the collar up, a flat cap and a briefcase
    spy: () => soldier(
      body(COAT, 0, FELT, 0).prof([[-0.085, -0.16], [0.085, -0.16], [0.075, 0.06], [-0.075, 0.06]], 0, 0.2, COAT, { b: 0.015 }).box(0, 0.035, 0, 0.165, 0.03, 0.215, FELT, { b: 0 }).box(-0.03, 0.215, 0, 0.12, 0.06, 0.15, COAT, { b: 0.02 }).box(0.05, 0.345, 0, 0.13, 0.018, 0.14, FELT, { b: 0.006 }).box(0.084, 0.13, 0, 0.02, 0.1, 0.03, C.team, { t: 1, b: 0 }).cyl(0, 0.352, 0, 0.09, 0.088, 0.02, C.team, { t: 1, s: 10 }),
      sleeve(sleeve(P(), [0, 0, 0.12], [0.01, -0.12, 0.15], [0.05, -0.2, 0.155], COAT, 0), [0, 0, -0.12], [0.04, -0.12, -0.14], [0.11, -0.12, -0.05], COAT, 0)
        .box(0.05, -0.35, 0.16, 0.19, 0.13, 0.055, C.wood, { b: 0.01 }).box(0.05, -0.225, 0.16, 0.07, 0.02, 0.02, C.black, { b: 0 }).each([-0.05, 0.05], (p, x) => p.box(0.05 + x, -0.27, 0.19, 0.02, 0.025, 0.006, C.brass, { b: 0 })),
      { carry: [0, 0] }),

    // Eight wheels, a tall box for the squad, a ramp at the back and a gunner's ring on the roof
    carrier: () => {
      const b = wheels(P(), [-0.44, -0.16, 0.14, 0.42], 0.27, 0.14).prof([[-0.62, 0.16], [0.52, 0.16], [0.7, 0.3], [0.44, 0.52], [-0.62, 0.56]], 0, 0.46, C.drab, { b: 0.04 }).box(-0.2, 0.545, 0, 0.8, 0.03, 0.42, C.team, T1).box(0.55, 0.42, 0, 0.17, 0.02, 0.3, C.team, { t: 1, rz: -0.7, b: 0 })
        .each([-1, 1], (p, s) => { p.box(-0.04, 0.3, s * 0.275, 1.14, 0.04, 0.13, C.drab2, { b: 0.012 }); p.box(-0.22, 0.38, s * 0.24, 0.66, 0.1, 0.02, C.team, { t: 1, b: 0 }); p.each([-0.45, -0.22, 0.01], (q, x) => q.box(x, 0.49, s * 0.236, 0.09, 0.03, 0.02, C.black, { b: 0 })); p.box(0.36, 0.44, s * 0.232, 0.11, 0.06, 0.02, C.glass, { b: 0 }); p.box(0.66, 0.29, s * 0.16, 0.04, 0.06, 0.08, C.cream, { g: 0.6 }); p.box(-0.64, 0.42, s * 0.18, 0.04, 0.05, 0.04, C.red, { g: 0.5, b: 0 }); })
        .box(-0.65, 0.2, 0, 0.04, 0.32, 0.36, C.drab2, { rz: 0.06 }).box(0.5, 0.44, 0, 0.02, 0.05, 0.24, C.glass, { rz: 0.9, b: 0 }).each([-0.42, -0.12], (p, x) => p.box(x, 0.57, 0, 0.2, 0.025, 0.24, C.drab, { b: 0.008 })).cyl(-0.55, 0.55, -0.16, 0.008, 0.004, 0.5, C.black, { s: 4 });
      const t = P().cyl(0, 0, 0, 0.13, 0.11, 0.05, C.dark, { s: 10 }).box(-0.02, 0.04, 0, 0.13, 0.08, 0.1, C.drab2).cyl(0.18, 0.09, 0, 0.018, 0.015, 0.34, C.black, { ax: 'x', s: 6 }).box(0.07, 0.03, 0, 0.02, 0.13, 0.2, C.team, T1);
      return def([{ g: b.done() }, { g: t.done(), y: 0.57, x: 0.18, turret: 1 }], 0.85, { muz: [[0.42, 0.66, 0]] });
    },

    // A fat body slung between two big rotors, one at each end
    heron: () => {
      const b = P().prof([[-0.8, 0.02], [0.62, 0], [0.86, 0.12], [0.74, 0.32], [0.4, 0.42], [-0.7, 0.42], [-0.95, 0.24]], 0, 0.42, C.drab, { b: 0.06 }).prof([[0.52, 0.2], [0.83, 0.15], [0.72, 0.32], [0.52, 0.39]], 0, 0.36, C.glass, { b: 0.03 }).box(-0.12, 0.405, 0, 0.75, 0.035, 0.32, C.team, T1)
        .prof([[-0.95, 0.3], [-0.5, 0.36], [-0.62, 0.66], [-0.9, 0.66]], 0, 0.18, C.team, { t: 1, b: 0.03 }).prof([[0.3, 0.38], [0.62, 0.34], [0.52, 0.52], [0.34, 0.52]], 0, 0.18, C.drab2, { b: 0.03 })
        .each([-1, 1], (p, s) => { p.each([-0.45, -0.15, 0.15, 0.4], (q, x) => q.cyl(x, 0.24, s * 0.212, 0.045, 0.045, 0.02, C.glass, { ax: 'z', s: 8 })); p.box(-0.1, 0.03, s * 0.25, 0.75, 0.1, 0.08, C.drab2, { b: 0.02 }); p.cyl(-0.76, 0.48, s * 0.15, 0.07, 0.055, 0.32, C.dark, { ax: 'x', s: 9 }); p.each([-0.5, 0.42], (q, x) => q.cyl(x, -0.05, s * 0.23, 0.06, 0.06, 0.05, C.black, { ax: 'z', s: 9 }).bar([x, -0.03, s * 0.23], [x, 0.08, s * 0.2], 0.014, 0.014, C.steel, { s: 4 })); }).box(-0.9, 0.04, 0, 0.05, 0.2, 0.34, C.drab2, { rz: 0.55 });
      return def([{ g: b.done(), y: 0.12 }, { g: blades(3, 0.78, 0.085), x: 0.42, y: 0.72, spin: 24 }, { g: blades(3, 0.78, 0.085), x: -0.76, y: 0.86, spin: -24 }], 1.0);
    },

    // Swept wings, twin tails and four missiles
    jet: () => {
      const wing = (p, s) => { // swept panels, drawn flat and pulled out thin
        const flat = (pts, y, h, c, o) => { const S = new THREE.Shape(pts.map(q => new THREE.Vector2(q[0], q[1] * s))), g = new THREE.ExtrudeGeometry(S, { depth: h, bevelEnabled: false }); g.rotateX(Math.PI / 2); p.add(g, 0, y, 0, c, o); };
        flat([[0.2, 0.08], [-0.22, 0.52], [-0.36, 0.52], [-0.36, 0.08]], 0.2, 0.025, C.drab); flat([[0.02, 0.22], [-0.22, 0.485], [-0.34, 0.485], [-0.34, 0.22]], 0.206, 0.012, C.team, T1); flat([[-0.44, 0.06], [-0.6, 0.27], [-0.68, 0.27], [-0.66, 0.06]], 0.2, 0.02, C.team, T1);
        p.prof([[-0.66, 0], [-0.44, 0], [-0.6, 0.23], [-0.7, 0.23]], s * 0.1, 0.02, C.team, { t: 1, y: 0.22, b: 0 }); p.box(0.0, 0.12, s * 0.105, 0.36, 0.1, 0.08, C.drab2, { b: 0.02 }).box(0.185, 0.13, s * 0.105, 0.02, 0.08, 0.06, C.black, { b: 0 }); for (const [x, z] of [[-0.12, 0.27], [-0.22, 0.42]]) p.cyl(x, 0.145, s * z, 0.022, 0.022, 0.24, C.cream, { ax: 'x', s: 6 }).cyl(x + 0.145, 0.145, s * z, 0.022, 0.004, 0.05, C.red, { ax: 'x', s: 6 });
        p.cyl(-0.68, 0.18, s * 0.055, 0.045, 0.05, 0.1, C.dark, { ax: 'x', s: 9 }).cyl(-0.735, 0.18, s * 0.055, 0.036, 0.036, 0.01, 0xffa050, { ax: 'x', s: 9, g: 0.9 });
      };
      const b = P().prof([[-0.66, 0.12], [0.3, 0.11], [0.7, 0.17], [0.3, 0.27], [-0.1, 0.27], [-0.66, 0.24]], 0, 0.17, C.drab, { b: 0.03 }).prof([[0.14, 0.24], [0.44, 0.22], [0.32, 0.32], [0.18, 0.33]], 0, 0.11, C.glass, { b: 0.03 }).box(-0.2, 0.255, 0, 0.5, 0.025, 0.07, C.team, T1).cyl(0.74, 0.17, 0, 0.008, 0.004, 0.14, C.black, { ax: 'x', s: 4 });
      const legs = P().each([[0.32, 0], [-0.25, 0.11], [-0.25, -0.11]], (p, a) => p.cyl(a[0], 0.035, a[1], 0.035, 0.035, 0.03, C.black, { ax: 'z', s: 8 }).bar([a[0], 0.04, a[1]], [a[0], 0.13, a[1]], 0.01, 0.01, C.steel, { s: 4 }));
      wing(b, 1); wing(b, -1); return def([{ g: b.done() }, { g: legs.done(), gear: 1 }], 0.5, { muz: [[0.1, 0.14, 0.3], [0.1, 0.14, -0.3]] });
    },
    // Parking places along the back, the runway along the front. air.js knows where: LANE and PARK
    strip: () => {
      const b = slab(5, 2).box(0, 0.045, 0.45, 4.86, 0.03, 0.86, 0x35383a, { b: 0 }).box(0, 0.045, -0.5, 4.86, 0.02, 0.9, C.conc2, { b: 0 }), top = 0.075;
      for (let i = 0; i < 9; i++) b.box(-2 + i * 0.5, top, 0.45, 0.26, 0.006, 0.04, C.cream, { b: 0 }); for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) b.box(s * 2.26, top, 0.17 + i * 0.14, 0.2, 0.006, 0.07, C.cream, { b: 0 }); for (let i = 0; i < 7; i++) b.box(-2.1 + i * 0.7, 0.07, 0.45 + s * 0.44, 0.05, 0.035, 0.05, s > 0 ? C.brass : C.cream, { g: 0.9, b: 0 }); b.box(s * 2.38, top, 0.45, 0.05, 0.01, 0.8, C.team, { t: 1, b: 0 }); }
      for (let i = 0; i < 4; i++) b.box(-1.8 + i * 1.2, 0.066, -0.42, 0.03, 0.006, 0.8, C.brass, { b: 0 }); for (let i = 0; i < 3; i++) b.box(-1.2 + i * 1.2, 0.05, -0.82, 0.12, 0.3, 0.18, C.conc).box(-1.2 + i * 1.2, 0.35, -0.82, 0.16, 0.05, 0.22, C.team, T1);
      for (const s of [-1, 1]) b.box(s * 2.36, 0.05, -0.55, 0.1, 0.36, 0.7, C.conc).box(s * 2.36, 0.41, -0.55, 0.14, 0.05, 0.74, C.team, T1);
      const w = P().box(0, 0, 0, 0.3, 0.05, 0.07, C.red, { b: 0 }).box(0.1, 0, 0, 0.09, 0.052, 0.072, C.white, { b: 0 });
      return def([{ g: b.cyl(2.36, 0.46, -0.85, 0.012, 0.01, 0.5, C.steel, { s: 5 }).done() }, { g: w.done(), x: 2.5, y: 0.88, z: -0.85, flag: 1 }], 0.6);
    },
  });
})(globalThis.G = globalThis.G || {});
