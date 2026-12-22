// Sine, cosine and arctangent that give exactly the same answer in every browser.
// Browsers may round Math.sin and friends differently in the last digit, and in a battle that grows until two machines
// disagree. + - * / and Math.sqrt are exact by the standard, so these use nothing else (method: FreeBSD's fdlibm).
// js/map.js, js/sim.js and js/ai.js must use these, never the Math versions. test/num.js checks that.
(function (G) {
  const HP1 = 1.57079632673412561417, HP2 = 6.07710050650619224932e-11, HALF = Math.PI / 2;
  const ks = x => { const z = x * x; return x + x * z * (-1.66666666666666324348e-01 + z * (8.33333333332248946124e-03 + z * (-1.98412698298579493134e-04 + z * (2.75573137070700676789e-06 + z * (-2.50507602534068634195e-08 + z * 1.58969099521155010221e-10))))); };
  const kc = x => { const z = x * x; return 1 - z * 0.5 + z * z * (4.16666666666666019037e-02 + z * (-1.38888888888741095749e-03 + z * (2.48015872894767294178e-05 + z * (-2.75573143513906633035e-07 + z * (2.08757232129817482790e-09 + z * -1.13596475577881948265e-11))))); };
  function turn(x, k) { // k quarter turns further on
    const n = Math.round(x / HALF), r = x - n * HP1 - n * HP2;
    switch ((((n + k) % 4) + 4) % 4) { case 0: return ks(r); case 1: return kc(r); case 2: return -ks(r); default: return -kc(r); }
  }
  const sin = x => turn(x, 0), cos = x => turn(x, 1);
  const AT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01, 9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02, 4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];
  function atan(x) { // x >= 0
    let hi = 0;
    if (x >= 2.4375) { hi = HALF; x = -1 / x; } else if (x >= 1.1875) { hi = 9.82793723247329054082e-01; x = (x - 1.5) / (1 + 1.5 * x); }
    else if (x >= 0.6875) { hi = Math.PI / 4; x = (x - 1) / (x + 1); } else if (x >= 0.4375) { hi = 4.63647609000806093515e-01; x = (2 * x - 1) / (2 + x); }
    const z = x * x; let s = 0; for (let i = 10; i >= 0; i--) s = s * z + AT[i];
    return hi + (x - x * z * s);
  }
  function atan2(y, x) {
    if (x === 0 && y === 0) return 0;
    const ay = Math.abs(y), ax = Math.abs(x), a = ax === 0 ? HALF : atan(ay / ax), b = x < 0 ? Math.PI - a : a;
    return y < 0 ? -b : b;
  }
  G.num = { sin, cos, atan2 };
})(globalThis.G = globalThis.G || {});
