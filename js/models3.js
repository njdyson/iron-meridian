// Spies, carriers, the transport helicopter, jets and their runway. Same rules as models.js.
(function (G) {
  const { C, make, kit: { P, scout, def, soldier, body, sleeve, wheels, slab } } = G.models, T1 = { t: 1 }, COAT = 0x6b5d47, FELT = 0x3a342c;
  const blades = (n, r, w) => { const q = P(); for (let i = 0; i < n; i++) { const a = i * 6.283 / n, c = Math.cos(a), s = Math.sin(a); q.box(c * r / 2, 0, s * r / 2, r, 0.015, w, C.black, { ry: -a, b: 0 }).box(c * r * 0.93, 0.001, s * r * 0.93, r * 0.09, 0.016, w + 0.002, C.brass, { ry: -a, b: 0 }); } return q.cyl(0, -0.04, 0, 0.05, 0.04, 0.07, C.steel, { s: 8 }).done(); };

  Object.assign(make, {
    // A long coat with the collar up, a flat cap and a briefcase
    spy: () => soldier(
      body(COAT, 0, FELT, 0, { hair: 0x1a1512, tash: 1 }).prof([[-0.085, -0.16], [0.085, -0.16], [0.075, 0.06], [-0.075, 0.06]], 0, 0.2, COAT, { b: 0.015 }).box(0, 0.035, 0, 0.165, 0.03, 0.215, FELT, { b: 0 }).box(-0.03, 0.215, 0, 0.12, 0.06, 0.15, COAT, { b: 0.02 }).box(0.05, 0.345, 0, 0.13, 0.018, 0.14, FELT, { b: 0.006 }).box(0.084, 0.13, 0, 0.02, 0.1, 0.03, C.team, { t: 1, b: 0 }).cyl(0, 0.352, 0, 0.09, 0.088, 0.02, C.team, { t: 1, s: 10 }),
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

    // The harvester's big brother: a sloped nose, plates down the sides and a gun on the cab
    miner: () => {
      const b = wheels(P(), [-0.52, -0.18, 0.18, 0.52], 0.32, 0.17).box(0, 0.16, 0, 1.3, 0.14, 0.5, C.dark).prof([[0.18, 0.26], [0.72, 0.26], [0.78, 0.36], [0.52, 0.72], [0.18, 0.72]], 0, 0.56, C.drab, { b: 0.03 }).box(0.36, 0.72, 0, 0.3, 0.03, 0.5, C.team, T1).box(0.665, 0.55, 0, 0.03, 0.07, 0.4, C.glass, { rz: 0.6, b: 0 })
        .prof([[-0.72, 0.4], [-0.56, 0.26], [0.14, 0.26], [0.14, 0.74], [-0.72, 0.74]], 0, 0.66, C.drab2).each([-1, 1], (p, s) => { p.box(-0.29, 0.73, s * 0.32, 0.88, 0.08, 0.08, C.team, { t: 1, b: 0.012 }); p.each([-0.52, -0.22, 0.08, 0.38], (q, x) => q.box(x, 0.2, s * 0.415, 0.27, 0.36, 0.03, C.drab, { b: 0.01 }).box(x, 0.47, s * 0.415, 0.2, 0.05, 0.035, C.team, { t: 1, b: 0 })); p.box(0.76, 0.16, s * 0.24, 0.24, 0.05, 0.05, C.steel); p.box(0.76, 0.38, s * 0.2, 0.03, 0.06, 0.08, C.cream, { g: 0.7 }); })
        .box(-0.71, 0.73, 0, 0.07, 0.08, 0.64, C.team, T1).box(0.13, 0.73, 0, 0.07, 0.08, 0.64, C.team, T1).box(-0.29, 0.73, 0, 0.8, 0.015, 0.56, 0x4a3f30, { b: 0 }).cyl(0.2, 0.72, -0.24, 0.035, 0.035, 0.2, C.rust, { s: 6 });
      const t = P().cyl(0, 0, 0, 0.13, 0.11, 0.05, C.dark, { s: 10 }).box(-0.03, 0.04, 0, 0.14, 0.1, 0.12, C.drab2).each([-1, 1], (p, s) => p.cyl(0.18, 0.1, s * 0.03, 0.018, 0.015, 0.34, C.black, { ax: 'x', s: 6 })).box(0.06, 0.03, 0, 0.025, 0.15, 0.24, C.team, T1);
      const d = P().cyl(0, 0, 0, 0.1, 0.1, 0.64, C.steel, { ax: 'z', s: 8 }); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; d.box(Math.cos(a) * 0.12, Math.sin(a) * 0.12 - 0.02, (i % 3 - 1) * 0.19, 0.06, 0.06, 0.15, C.black, { b: 0 }); }
      const load = P().sph(0, 0, 0, 0.3, C.brass, { s: 7, v: 4, half: 1 }).sph(-0.2, -0.02, 0.12, 0.2, C.brass, { s: 6, v: 4, half: 1 }).sph(0.16, -0.02, -0.12, 0.2, C.brass, { s: 6, v: 4, half: 1 });
      return def([{ g: b.done() }, { g: t.done(), y: 0.75, x: 0.36, turret: 1 }, { g: d.done(), x: 0.9, y: 0.14, roll: 1 }, { g: load.done(), x: -0.29, y: 0.74, load: 1 }], 1.12, { muz: [[0.62, 0.85, 0]] });
    },

    // The plane an airfield sends up with paratroopers: a round body, a straight wing with four engines, and a ramp
    lifter: () => {
      const b = P().cyl(0.05, 0.2, 0, 0.19, 0.19, 1.3, C.drab, { ax: 'x', s: 12 }).prof([[0.68, 0.02], [0.92, 0.1], [0.94, 0.2], [0.8, 0.33], [0.68, 0.38]], 0, 0.28, C.drab, { b: 0.06 }).prof([[0.76, 0.25], [0.9, 0.2], [0.82, 0.32], [0.76, 0.34]], 0, 0.24, C.glass, { b: 0.02 }).prof([[-1.15, 0.28], [-0.58, 0.02], [-0.58, 0.38], [-1.15, 0.38]], 0, 0.22, C.drab2, { b: 0.04 })
        .box(0.12, 0.38, 0, 0.36, 0.045, 2.3, C.drab).box(0.12, 0.42, 0, 0.2, 0.012, 2.1, C.team, T1).prof([[-1.2, 0.34], [-0.82, 0.36], [-1.08, 0.82], [-1.24, 0.82]], 0, 0.05, C.team, T1).box(-1.06, 0.36, 0, 0.24, 0.03, 0.84, C.drab).box(-1.06, 0.385, 0, 0.12, 0.012, 0.76, C.team, T1)
        .each([-0.72, -0.38, 0.38, 0.72], (p, z) => p.cyl(0.26, 0.35, z, 0.07, 0.055, 0.34, C.drab2, { ax: 'x', s: 8 }).cyl(0.45, 0.35, z, 0.15, 0.15, 0.012, C.dark, { ax: 'x', s: 12 }).cyl(0.46, 0.35, z, 0.03, 0.01, 0.06, C.steel, { ax: 'x', s: 6 })).each([-1, 1], (p, s) => p.box(0, 0.05, s * 0.17, 0.5, 0.1, 0.08, C.drab2, { b: 0.02 }));
      return def([{ g: b.done() }], 1.3);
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

    // ---- what a weapons lab opens ----
    works: () => { // a foundry: a heavy hall with a glowing furnace mouth, two stacks, and a gantry over plates waiting to be fitted
      const b = slab(3, 3).box(-0.45, 0.05, -0.45, 1.8, 0.95, 1.7, C.conc).prof([[-0.85, 0], [0.85, 0], [0.85, 0.12], [0.45, 0.42], [-0.45, 0.42], [-0.85, 0.12]], -0.45, 1.86, C.team, { t: 1, y: 1.0, x: -0.45, ry: Math.PI / 2, b: 0.03 }).each([-0.95, -0.45, 0.05], (p, z) => p.box(-0.45, 1.4, z, 0.9, 0.1, 0.2, C.dark))
        .box(-0.45, 0.05, 0.41, 0.95, 0.62, 0.05, C.dark).box(-0.45, 0.1, 0.43, 0.72, 0.42, 0.04, 0xff8a3a, { g: 1, b: 0 }).each([-0.3, 0, 0.3], (p, x) => p.box(-0.45 + x, 0.08, 0.46, 0.05, 0.5, 0.03, C.black, { b: 0 })).each([-1.28, 0.38], (p, x) => p.each([-1.1, -0.45, 0.2], (q, z) => q.box(x, 0.05, z, 0.14, 0.86, 0.2, C.conc2)))
        .each([-1.0, -0.45], (p, z) => p.cyl(0.78, 0.05, z, 0.2, 0.15, 1.9, C.rust, { s: 12 }).cyl(0.78, 1.95, z, 0.17, 0.17, 0.09, C.dark, { s: 12 }).ring(0.78, 1.5, z, 0.165, 0.03, C.team, { t: 1, s: 12 })).box(0.78, 0.05, -0.72, 0.56, 0.4, 0.95, C.drab2)
        .each([0.62, 1.28], (p, z) => p.each([0.15, 1.3], (q, x) => q.box(x, 0.05, z, 0.08, 0.95, 0.08, C.steel)).box(0.72, 1.0, z, 1.3, 0.09, 0.09, C.brass)).box(0.7, 1.06, 0.95, 0.24, 0.12, 0.76, C.dark).each([0, 1, 2], (p, i) => p.box(0.72, 0.06 + i * 0.09, 0.95, 0.66 - i * 0.08, 0.08, 0.44, i & 1 ? C.drab2 : C.steel, { ry: i * 0.12 })).cyl(0.7, 0.36, 0.95, 0.012, 0.012, 0.7, C.black, { s: 4 })
        .box(-1.05, 0.05, 0.95, 0.5, 0.3, 0.5, C.rust).sph(-1.05, 0.33, 0.95, 0.2, C.black, { s: 7, v: 4, half: 1 }).box(-0.42, 0.05, 1.05, 0.4, 0.18, 0.3, C.wood);
      return def([{ g: b.done() }], 2.1);
    },
    camp: () => { // a drill hall beside an exercise yard: a climbing wall with ropes, a beam to balance on, tyres to step through and targets to shoot at
      const b = slab(3, 2).box(-0.85, 0.05, -0.12, 0.96, 0.6, 1.5, C.cream).prof([[-0.56, 0], [0.56, 0], [0, 0.34]], -0.12, 1.62, C.team, { x: -0.85, y: 0.65, t: 1, b: 0.01 }).box(-0.85, 0.05, 0.64, 0.34, 0.4, 0.04, C.dark).each([-0.65, -0.3, 0.05, 0.4], (p, z) => p.box(-0.36, 0.32, z, 0.03, 0.18, 0.2, C.glass, { g: 0.4, b: 0 })).box(-0.85, 0.52, 0.65, 0.5, 0.08, 0.05, C.team, T1)
        .box(0.55, 0.05, 0.05, 1.6, 0.012, 1.66, C.sand, { b: 0 });
      b.box(0.1, 0.05, -0.62, 0.62, 0.85, 0.09, C.wood).each([-0.22, 0, 0.22], (p, x) => p.box(0.1 + x, 0.08, -0.565, 0.02, 0.8, 0.02, C.dark, { b: 0 })).box(0.1, 0.9, -0.62, 0.68, 0.05, 0.14, C.team, T1).each([-0.12, 0.12], (p, x) => p.bar([0.1 + x, 0.92, -0.55], [0.1 + x, 0.07, -0.34], 0.014, 0.014, C.cream, { s: 5 }));
      b.each([0.62, 0.92, 1.22], (p, x) => p.cyl(x, 0.05, -0.68, 0.018, 0.018, 0.4, C.wood, { s: 5 }).cyl(x, 0.52, -0.66, 0.12, 0.12, 0.03, C.white, { ax: 'z', s: 14 }).cyl(x, 0.52, -0.642, 0.075, 0.075, 0.02, C.red, { ax: 'z', s: 12 }).cyl(x, 0.52, -0.63, 0.03, 0.03, 0.02, C.white, { ax: 'z', s: 8 }));
      for (let i = 0; i < 4; i++) for (const z of [0, 1]) b.ring(0.05 + i * 0.25 + z * 0.12, 0.085, 0.42 + z * 0.22, 0.09, 0.032, C.black, { s: 12 });
      b.each([0.15, 1.05], (p, x) => p.box(x, 0.05, 0.02, 0.06, 0.2, 0.12, C.wood)).box(0.6, 0.25, 0.02, 1.1, 0.06, 0.07, C.wood);
      for (let i = 0; i < 4; i++) b.box(1.28, 0.05, -0.15 + i * 0.17, 0.12, 0.1, 0.16, C.sand); for (let i = 0; i < 3; i++) b.box(1.28, 0.14, -0.07 + i * 0.17, 0.12, 0.09, 0.16, C.sand);
      const fl = P().box(0.19, 0, 0, 0.38, 0.24, 0.015, C.team, { t: 1, b: 0 });
      return def([{ g: b.cyl(-0.2, 0.05, 0.86, 0.02, 0.015, 1.35, C.steel, { s: 6 }).done() }, { g: fl.done(), x: -0.19, y: 1.12, z: 0.86, flag: 1 }], 1.35);
    },
    dynamo: () => { // one great coil with four small ones round it, on white insulators
      const GLOW = 0x9fdcff, COP = 0xb8693a, b = slab(3, 3).cyl(0, 0.05, 0, 0.92, 0.8, 0.42, C.conc, { s: 12 }).ring(0, 0.47, 0, 0.72, 0.06, C.team, { t: 1, s: 24 }).cyl(0, 0.46, 0, 0.42, 0.36, 0.16, C.white, { s: 14 }).cyl(0, 0.6, 0, 0.27, 0.22, 1.15, C.dark, { s: 12 });
      for (let i = 0; i < 6; i++) b.cyl(0, 0.66 + i * 0.17, 0, 0.37 - i * 0.022, 0.37 - i * 0.022, 0.1, COP, { s: 16 });
      b.cyl(0, 1.7, 0, 0.13, 0.13, 0.12, C.white, { s: 10 }).ring(0, 1.92, 0, 0.36, 0.07, C.steel, { s: 20 }).sph(0, 1.95, 0, 0.21, GLOW, { g: 1, s: 12, v: 8 });
      for (const x of [-1, 1]) for (const z of [-1, 1]) { b.box(x * 1.05, 0.05, z * 1.05, 0.56, 0.2, 0.56, C.conc2).cyl(x * 1.05, 0.25, z * 1.05, 0.11, 0.09, 0.12, C.white, { s: 8 }); for (let i = 0; i < 4; i++) b.cyl(x * 1.05, 0.36 + i * 0.1, z * 1.05, 0.13, 0.13, 0.06, COP, { s: 10 }); b.sph(x * 1.05, 0.83, z * 1.05, 0.085, GLOW, { g: 1, s: 8, v: 6 }).bar([x * 1.0, 0.32, z * 1.0], [x * 0.6, 0.42, z * 0.6], 0.03, 0.03, C.black, { s: 5 }); }
      b.box(0, 0.05, 1.1, 0.8, 0.45, 0.5, C.conc).box(0, 0.5, 1.1, 0.86, 0.07, 0.56, C.team, T1).box(0, 0.22, 1.36, 0.55, 0.14, 0.02, C.glass, { g: 0.6, b: 0 }).each([-1.15, 1.15], (p, x) => p.box(x, 0.05, 0, 0.3, 0.42, 0.7, C.drab2).each([-0.2, 0, 0.2], (q, z) => q.box(x * 1.14, 0.15, z, 0.02, 0.22, 0.1, C.black, { b: 0 }))).each([-0.35, 0.35], (p, x) => p.box(x, 0.12, 1.37, 0.12, 0.12, 0.015, C.brass, { b: 0 }));
      return def([{ g: b.done() }], 2.2);
    },
    gate: () => { // a ring standing on edge between two pylons, filled with light, over a round plate to step onto
      const GLOW = 0x35c4f0, b = slab(2, 2).cyl(0, 0.05, 0, 0.72, 0.66, 0.1, C.conc, { s: 20 }).ring(0, 0.15, 0, 0.56, 0.03, GLOW, { g: 1, s: 24 }).cyl(0, 0.14, 0, 0.5, 0.5, 0.02, C.dark, { s: 20 });
      for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, c = Math.cos(a), s = Math.sin(a); b.box(c * 0.6, 0.86 + s * 0.6 - 0.06, 0, 0.13, 0.25, 0.2, i % 4 ? C.steel : C.team, { rz: a, t: i % 4 ? 0 : 1, b: 0.012 }).box(c * 0.51, 0.86 + s * 0.51 - 0.02, 0, 0.03, 0.2, 0.1, GLOW, { rz: a, g: 1, b: 0 }); }
      b.cyl(0, 0.86, 0, 0.5, 0.5, 0.03, 0x1c7fb8, { ax: 'z', s: 24, g: 0.7 }).cyl(0, 0.86, 0, 0.27, 0.27, 0.045, 0x8fe6ff, { ax: 'z', s: 20, g: 0.8 });
      for (const x of [-1, 1]) b.box(x * 0.78, 0.05, 0, 0.24, 0.95, 0.4, C.conc2).box(x * 0.78, 1, 0, 0.3, 0.07, 0.46, C.team, T1).cyl(x * 0.78, 1.07, 0, 0.04, 0.02, 0.4, C.dark, { s: 6 }).sph(x * 0.78, 1.5, 0, 0.05, GLOW, { g: 1, s: 8, v: 6 }).box(x * 0.72, 0.05, -0.66, 0.34, 0.36, 0.42, C.drab2).box(x * 0.72, 0.41, -0.66, 0.38, 0.05, 0.46, C.team, T1).bar([x * 0.72, 0.3, -0.48], [x * 0.72, 0.5, -0.18], 0.035, 0.035, C.black, { s: 5 });
      return def([{ g: b.done() }], 1.6);
    },
    drones: () => { // a launching rail with the drone on it, a hut with a wide window, and a dish that follows it
      const b = slab(2, 2).box(-0.5, 0.05, -0.52, 0.8, 0.5, 0.72, C.conc).box(-0.5, 0.55, -0.52, 0.86, 0.07, 0.78, C.team, T1).box(-0.5, 0.29, -0.15, 0.62, 0.15, 0.02, C.glass, { g: 0.6, b: 0 }).box(-0.09, 0.29, -0.52, 0.02, 0.15, 0.5, C.glass, { g: 0.6, b: 0 })
        .cyl(0.62, 0.05, -0.62, 0.2, 0.16, 0.3, C.conc2, { s: 10 }).cyl(0.62, 0.35, -0.62, 0.05, 0.05, 0.22, C.dark, { s: 8 })
        .bar([-0.7, 0.2, 0.42], [0.72, 0.62, 0.42], 0.05, 0.05, C.steel, { s: 4 }).bar([-0.45, 0.05, 0.42], [-0.45, 0.28, 0.42], 0.05, 0.05, C.dark, { s: 6 }).each([0.28, 0.56], (p, z) => p.bar([0.5, 0.05, z], [0.5, 0.55, 0.42], 0.04, 0.04, C.dark, { s: 6 })).box(0, 0.05, 0.42, 1.6, 0.05, 0.34, C.dark).each([-0.7, 0.7], (p, x) => p.box(x, 0.1, 0.75, 0.12, 0.012, 0.12, C.brass, { b: 0 }))
        .cyl(-0.8, 0.62, -0.8, 0.02, 0.012, 0.7, C.steel, { s: 5 }).sph(-0.8, 1.33, -0.8, 0.04, C.red, { g: 1, s: 8, v: 6 });
      const dish = P().add(new THREE.LatheGeometry([[0, 0], [0.14, 0.03], [0.24, 0.1], [0.3, 0.2], [0.28, 0.2], [0.22, 0.12], [0, 0.03]].map(a => new THREE.Vector2(...a)), 18), 0, 0, 0, C.white).cyl(0, 0.02, 0, 0.015, 0.015, 0.22, C.steel, { s: 5 }).sph(0, 0.25, 0, 0.035, C.red, { s: 7, v: 5 });
      return def([{ g: b.done() }, { g: dish.done(), x: 0.62, y: 0.58, z: -0.62, sway: 1 }, { g: scout().done(), x: -0.05, y: 0.54, z: 0.42, rz: 0.287, craft: 1 }], 1.25);
    },
    atom: () => { // a round reactor hall, a big cooling tower and a turbine house between them
      const b = slab(3, 3), V = (r, y) => new THREE.Vector2(r, y), GLOW = 0xb6ff8a;
      b.cyl(-0.62, 0.05, -0.5, 0.74, 0.74, 0.62, C.conc, { s: 24 }).add(new THREE.LatheGeometry([V(0.74, 0), V(0.71, 0.22), V(0.6, 0.44), V(0.4, 0.61), V(0.18, 0.7), V(0, 0.72)], 24), -0.62, 0.67, -0.5, C.white).ring(-0.62, 0.68, -0.5, 0.75, 0.05, C.team, { t: 1, s: 28 }).cyl(-0.62, 1.37, -0.5, 0.12, 0.1, 0.12, C.steel, { s: 10 });
      for (let i = 0; i < 8; i++) { const a = i * 0.785; b.box(-0.62 + Math.cos(a) * 0.75, 0.05, -0.5 + Math.sin(a) * 0.75, 0.1, 0.6, 0.1, C.conc2, { ry: -a, b: 0 }); }
      const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(V(0.58 - 0.24 * Math.sin(t * 2.2), t * 1.95)); } pts.push(V(0.33, 1.9));
      b.add(new THREE.LatheGeometry(pts, 22), 0.8, 0.05, -0.62, C.conc).add(new THREE.LatheGeometry([V(0.33, 1.9), V(0.32, 1.2), V(0, 1.2)], 22), 0.8, 0.05, -0.62, C.black).add(new THREE.LatheGeometry([V(0.36, 1.5), V(0.37, 1.51), V(0.37, 1.66), V(0.365, 1.67)], 22), 0.8, 0.05, -0.62, C.team, { t: 1 }); // dark inside, like the small ones
      b.box(0.2, 0.05, 0.82, 1.9, 0.5, 0.72, C.conc).box(0.2, 0.55, 0.82, 1.98, 0.08, 0.8, C.team, T1).box(0.2, 0.24, 1.185, 1.5, 0.12, 0.02, GLOW, { g: 0.8, b: 0 }).each([-0.45, 0, 0.45, 0.9], (p, x) => p.cyl(x, 0.63, 0.82, 0.11, 0.11, 0.14, C.steel, { s: 10 }));
      b.cyl(-0.62, 0.3, 0.2, 0.09, 0.09, 0.4, C.rust, { ax: 'z', s: 8 }).cyl(0.8, 0.2, 0.12, 0.09, 0.09, 0.7, C.steel, { ax: 'z', s: 8 }).box(-1.12, 0.05, 0.85, 0.5, 0.34, 0.6, C.drab2).box(-1.12, 0.39, 0.85, 0.56, 0.05, 0.66, C.dark).cyl(-1.2, 0.05, 0.35, 0.035, 0.025, 1.5, C.red, { s: 6 });
      return def([{ g: b.done() }], 2.1, { smoke: [[0.8, 2.1, -0.62], [0.7, 2.0, -0.55]] });
    },
  });
})(globalThis.G = globalThis.G || {});
