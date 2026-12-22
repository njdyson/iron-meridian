// Game data: every number that shapes balance lives here. No DOM, no graphics.
(function (G) {
  const TPS = 20; // simulation ticks per second

  // damage multiplier by target armour
  const WARHEAD = {
    bullet: { inf: 1, light: 0.55, heavy: 0.2, bldg: 0.22, air: 0.5 },
    shell: { inf: 0.4, light: 1, heavy: 1, bldg: 0.65, air: 0 },
    rocket: { inf: 0.3, light: 1, heavy: 1, bldg: 0.6, air: 1.1 },
    flak: { inf: 1, light: 0.45, heavy: 0.15, bldg: 0.12, air: 1.3 },
    arc: { inf: 1.5, light: 1, heavy: 1, bldg: 0.5, air: 0 },
    he: { inf: 1.1, light: 0.75, heavy: 0.55, bldg: 1.3, air: 0 },
  };

  // cd = seconds between shots, v = projectile speed in cells/s (0 = instant)
  const W = {
    rifle: { dmg: 14, cd: 0.55, range: 5, head: 'bullet', v: 0 },
    rocket: { dmg: 46, cd: 2.2, range: 6.5, head: 'rocket', v: 11, air: 1 },
    mg: { dmg: 13, cd: 0.24, range: 5.5, head: 'bullet', v: 0 },
    cannon: { dmg: 65, cd: 2, range: 6, head: 'shell', v: 20 },
    twin: { dmg: 92, cd: 1.7, range: 6.5, head: 'shell', v: 20 },
    flak: { dmg: 17, cd: 0.36, range: 5.5, airRange: 8.5, head: 'flak', v: 0, air: 1 },
    howitzer: { dmg: 150, cd: 5, range: 12, min: 3, head: 'he', v: 8, splash: 1.7, arc: 1 },
    pods: { dmg: 42, cd: 1.5, range: 5.5, head: 'rocket', v: 13 },
    bunker: { dmg: 15, cd: 0.2, range: 6.5, head: 'bullet', v: 0 },
    turret: { dmg: 64, cd: 1.5, range: 7.5, head: 'shell', v: 22 },
    arc: { dmg: 210, cd: 2.8, range: 8, head: 'arc', v: 0 },
    sam: { dmg: 70, cd: 1.3, range: 10.5, head: 'rocket', v: 15, air: 1, airOnly: 1 },
  };

  // speed cells/s, r = collision radius, turn = radians/s
  const U = {
    rifle: { name: 'Rifleman', cost: 200, time: 4, hp: 125, armor: 'inf', speed: 1.9, r: 0.23, sight: 6, w: 'rifle', q: 'inf', req: ['barracks'], tip: 'Cheap and good against infantry. Weak against tanks.' },
    rocket: { name: 'Rocket trooper', cost: 300, time: 6, hp: 110, armor: 'inf', speed: 1.7, r: 0.23, sight: 7, w: 'rocket', q: 'inf', req: ['barracks'], tip: 'Hits tanks and aircraft hard. Weak against infantry.' },
    engineer: { name: 'Engineer', cost: 500, time: 8, hp: 80, armor: 'inf', speed: 1.8, r: 0.23, sight: 5, q: 'inf', req: ['barracks'], tip: 'Captures enemy buildings and oil derricks, or fully repairs one of yours. Used up when it enters.' },
    harvester: { name: 'Harvester', cost: 1400, time: 14, hp: 1000, armor: 'heavy', speed: 2.3, r: 0.6, sight: 4, q: 'veh', req: ['factory', 'refinery'], turn: 3, crush: 1, tip: 'Collects ore and brings it to a refinery.' },
    buggy: { name: 'Scout car', cost: 600, time: 8, hp: 250, armor: 'light', speed: 4.6, r: 0.5, sight: 9, w: 'mg', q: 'veh', req: ['factory'], turn: 5, turret: 6, tip: 'Fast scout with a machine gun. Shreds infantry.' },
    tank: { name: 'Battle tank', cost: 800, time: 12, hp: 430, armor: 'heavy', speed: 2.9, r: 0.55, sight: 7, w: 'cannon', q: 'veh', req: ['factory'], turn: 3.4, turret: 3.5, crush: 1, tip: 'The backbone of an army. Runs over infantry.' },
    flak: { name: 'Flak truck', cost: 600, time: 9, hp: 300, armor: 'light', speed: 3.6, r: 0.55, sight: 8, w: 'flak', q: 'veh', req: ['factory'], turn: 4, turret: 6, tip: 'Rapid fire against aircraft and infantry.' },
    howitzer: { name: 'Howitzer', cost: 1200, time: 16, hp: 240, armor: 'light', speed: 2.1, r: 0.55, sight: 7, w: 'howitzer', q: 'veh', req: ['factory', 'radar'], turn: 2.6, tip: 'Outranges every defence. Cannot hit anything close.' },
    heavy: { name: 'Behemoth', cost: 1750, time: 21, hp: 950, armor: 'heavy', speed: 1.9, r: 0.68, sight: 7, w: 'twin', q: 'veh', req: ['factory', 'lab'], turn: 2.2, turret: 2.6, crush: 1, tip: 'Twin guns and very thick armour.' },
    mcv: { name: 'Mobile HQ', cost: 3000, time: 32, hp: 1000, armor: 'heavy', speed: 1.8, r: 0.65, sight: 6, q: 'veh', req: ['factory', 'radar'], turn: 2.4, crush: 1, tip: 'Unpacks into a new headquarters. Select it and press D.' },
    gunship: { name: 'Gunship', cost: 1200, time: 16, hp: 310, armor: 'air', speed: 5, r: 0.65, sight: 8, w: 'pods', q: 'air', req: ['airpad'], turn: 4, fly: 1, tip: 'Flies over everything. Only rockets, flak and missile sites can touch it.' },
  };

  // front = cells kept clear below the building (vehicle exits and docks)
  const B = {
    hq: { name: 'Headquarters', w: 3, h: 3, hp: 3000, cost: 3000, time: 0, power: 50, sight: 8, req: [], tip: 'Lets you construct buildings.' },
    power: { name: 'Power plant', w: 2, h: 2, hp: 900, cost: 600, time: 9, power: 150, sight: 5, q: 'bld', req: ['hq'], tip: 'Supplies 150 power.' },
    barracks: { name: 'Barracks', w: 2, h: 2, hp: 1000, cost: 500, time: 9, power: -10, sight: 6, front: 1, q: 'bld', req: ['hq', 'power'], tip: 'Trains infantry.' },
    refinery: { name: 'Ore refinery', w: 3, h: 3, hp: 1600, cost: 2000, time: 18, power: -40, sight: 6, front: 1, q: 'bld', req: ['hq', 'power'], tip: 'Turns ore into credits. Comes with one harvester.' },
    factory: { name: 'War factory', w: 3, h: 3, hp: 1700, cost: 2000, time: 20, power: -30, sight: 6, front: 1, q: 'bld', req: ['hq', 'refinery', 'barracks'], tip: 'Builds vehicles.' },
    radar: { name: 'Radar station', w: 2, h: 2, hp: 1000, cost: 1000, time: 14, power: -50, sight: 11, q: 'bld', req: ['hq', 'refinery'], tip: 'Switches on the minimap and unlocks advanced items. Needs power.' },
    airpad: { name: 'Airfield', w: 3, h: 2, hp: 1000, cost: 1000, time: 14, power: -30, sight: 6, q: 'bld', req: ['hq', 'radar', 'factory'], tip: 'Builds gunships.' },
    lab: { name: 'Research lab', w: 3, h: 2, hp: 1000, cost: 2000, time: 22, power: -80, sight: 6, q: 'bld', req: ['hq', 'radar', 'factory'], tip: 'Unlocks the Behemoth and the missile silo.' },
    bunker: { name: 'Bunker', w: 1, h: 1, hp: 700, cost: 500, time: 8, power: 0, sight: 7, w1: 'bunker', turret: 7, q: 'def', req: ['hq', 'barracks'], tip: 'Machine guns that stop infantry. Needs no power.' },
    turret: { name: 'Gun turret', w: 1, h: 1, hp: 850, cost: 700, time: 10, power: -15, sight: 8, w1: 'turret', turret: 3, q: 'def', req: ['hq', 'barracks'], tip: 'Anti-tank gun.' },
    sam: { name: 'Missile site', w: 1, h: 1, hp: 700, cost: 800, time: 11, power: -25, sight: 10, w1: 'sam', turret: 5, q: 'def', req: ['hq', 'radar'], tip: 'Shoots down aircraft. Cannot hit ground targets.' },
    arc: { name: 'Arc tower', w: 1, h: 1, hp: 900, cost: 1500, time: 16, power: -70, sight: 8, w1: 'arc', turret: 0, q: 'def', req: ['hq', 'radar'], tip: 'Devastating lightning. Goes dead without power.' },
    silo: { name: 'Missile silo', w: 2, h: 2, hp: 1200, cost: 5000, time: 45, power: -120, sight: 5, q: 'def', req: ['hq', 'lab'], max: 1, tip: 'Launches one huge missile every four minutes.' },
    derrick: { name: 'Oil derrick', w: 2, h: 2, hp: 900, cost: 1000, time: 0, power: 0, sight: 5, req: [], neutral: 1, tip: 'Send an engineer to capture it for steady income.' },
  };

  const DIFF = {
    easy: { name: 'Easy', rate: 0.6, income: 0.9, first: 400, gap: 150, wave: 4, grow: 2, maxWave: 14, harv: 2, def: 3, ref: 1, tier: 1, mix: 0.6 },
    normal: { name: 'Normal', rate: 0.85, income: 1, first: 270, gap: 95, wave: 6, grow: 4, maxWave: 30, harv: 4, def: 7, ref: 2, tier: 2, mix: 1 },
    hard: { name: 'Hard', rate: 1.1, income: 1.25, first: 180, gap: 65, wave: 9, grow: 6, maxWave: 45, harv: 6, def: 11, ref: 3, tier: 2, mix: 1 },
  };

  const COLORS = [
    { name: 'Crimson', hex: 0xd12a1c }, { name: 'Cobalt', hex: 0x2a62d9 }, { name: 'Gold', hex: 0xe8a80c },
    { name: 'Teal', hex: 0x129a8c }, { name: 'Violet', hex: 0x8a3fc4 }, { name: 'Orange', hex: 0xee6a12 },
  ];

  G.data = { TPS, WARHEAD, W, U, B, DIFF, COLORS, SUPER_TIME: 240, START_CREDITS: 7500, LOAD: 1000, VERSION: 4 };
})(globalThis.G = globalThis.G || {});
