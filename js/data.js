// Game data: every number that shapes balance lives here. No DOM, no graphics.
(function (G) {
  const TPS = 20; // simulation ticks per second

  // How fast everything goes, all in one place. The tables below hold plain numbers that compare one thing with another,
  // and are multiplied by these once at load. More than 1 is more of it: longer times, more seconds between shots.
  // hit and cd together set how long a fight lasts: about cd / hit times as long as with both at 1.
  const PACE = { move: 0.68, turn: 0.75, hit: 0.62, cd: 1.45, mend: 0.45, bld: 1.7, def: 1.7, inf: 1.5, veh: 2.9, air: 2.9, power: 1.6, dig: 5, oil: 0.5, raze: 1.7, hold: 1.7 };

  // damage multiplier by target armour
  const WARHEAD = {
    bullet: { inf: 1, light: 0.5, heavy: 0.1, bldg: 0.22, air: 0.5 },
    shell: { inf: 0.55, light: 1, heavy: 1, bldg: 0.65, air: 0 },
    rocket: { inf: 0.3, light: 1, heavy: 1, bldg: 0.6, air: 1.1 },
    flak: { inf: 1, light: 0.45, heavy: 0.15, bldg: 0.12, air: 1.3 },
    arc: { inf: 1.5, light: 1, heavy: 1, bldg: 0.5, air: 0 },
    he: { inf: 1.1, light: 0.75, heavy: 0.55, bldg: 1.3, air: 0 },
    fire: { inf: 1.4, light: 0.55, heavy: 0.2, bldg: 1.1, air: 0 },
    snipe: { inf: 1, light: 0.12, heavy: 0.04, bldg: 0.03, air: 0 },
    beam: { inf: 0.5, light: 1.1, heavy: 1.1, bldg: 0.9, air: 0 },
  };

  // cd = seconds between shots, v = projectile speed in cells/s (0 = instant). burst = shots in a salvo, gap seconds apart,
  // each landing within `scatter` cells of the target. stun = seconds a vehicle or defence stops working.
  const W = {
    rifle: { dmg: 14, cd: 0.55, range: 5, head: 'bullet', v: 0 },
    rocket: { dmg: 46, cd: 2.2, range: 6.5, head: 'rocket', v: 11, air: 1 },
    mg: { dmg: 15, cd: 0.24, range: 5.5, head: 'bullet', v: 0 },
    cannon: { dmg: 65, cd: 2, range: 6, head: 'shell', v: 20 },
    twin: { dmg: 98, cd: 1.7, range: 6.5, head: 'shell', v: 20 },
    flak: { dmg: 17, cd: 0.36, range: 5.5, airRange: 8.5, head: 'flak', v: 0, air: 1 },
    howitzer: { dmg: 150, cd: 5, range: 12, min: 3, head: 'he', v: 8, splash: 1.7, arc: 1 },
    pods: { dmg: 42, cd: 1.5, range: 5.5, head: 'rocket', v: 13 },
    bunker: { dmg: 19, cd: 0.2, range: 8, head: 'bullet', v: 0 },
    turret: { dmg: 80, cd: 1.5, range: 9, head: 'shell', v: 22 },
    arc: { dmg: 260, cd: 2.8, range: 9.5, head: 'arc', v: 0 },
    sam: { dmg: 70, cd: 1.3, range: 10.5, head: 'rocket', v: 15, air: 1, airOnly: 1 },
    flame: { dmg: 17, cd: 0.25, range: 2.8, head: 'fire', v: 0 },
    snipe: { dmg: 130, cd: 2.5, range: 8.5, head: 'snipe', v: 0 },
    coil: { dmg: 75, cd: 1.8, range: 4.8, head: 'arc', v: 0 },
    hail: { dmg: 42, cd: 5.5, range: 10, min: 3.5, head: 'he', v: 11, splash: 1.1, arc: 1, burst: 6, gap: 0.2, scatter: 1 },
    skim: { dmg: 58, cd: 1.6, range: 5.8, head: 'shell', v: 20 },
    bomb: { dmg: 260, cd: 0.8, range: 1, head: 'he', v: 5, splash: 1.8 },
    dart: { dmg: 125, cd: 0.45, range: 7, head: 'rocket', v: 16, air: 1 },
    roof: { dmg: 10, cd: 0.3, range: 5, head: 'bullet', v: 0 },
    lance: { dmg: 150, cd: 2.6, range: 8, head: 'beam', v: 0 },
    jam: { dmg: 12, cd: 3.6, range: 7, head: 'beam', v: 0, stun: 2.5 },
    battery: { dmg: 54, cd: 1.1, range: 10, head: 'rocket', v: 14, air: 1 },
    bastion: { dmg: 200, cd: 4, range: 11, min: 2, head: 'shell', v: 22, splash: 1.1 },
    coax: { dmg: 8, cd: 0.15, range: 7, head: 'bullet', v: 0 }, // the machine gun beside the cannon, only for a tank driven by a person
  };

  // The three advanced buildings (plants, for short), by type. Everyone starts alike: a weapons lab lets you build all three, and each plant
  // opens its units and a defence. What is gained and lost besides lasts while the plant stands: veh is the share of damage that gets
  // through to vehicles and slow how much longer they take to build. drill: soldiers train a quarter faster and start as veterans. The plants' prices, walls and power are in B.
  const PLANTS = {
    camp: { drill: 1, gain: 'Soldiers train faster and start as veterans', loss: 'Thin walls: the easiest of the three to knock down' },
    works: { veh: 0.82, slow: 1.08, gain: 'Vehicles take 18% less damage', loss: 'Vehicles take 8% longer to build' },
    dynamo: { gain: 'Beams and lightning that armour hardly stops', loss: 'Uses a lot of power, and blows up when destroyed' },
  };
  // Missiles are built to order in a silo, one at a time, and paid for as they go. A player can hold as many as they have war factories.
  const MISSILE = { cost: 2500, time: 112 };
  // Drones are built to order too, one at a time. up: seconds that one shows the whole map for
  const DRONE = { cost: 1500, time: 75, up: 300 };

  // speed cells/s, r = collision radius, turn = radians/s
  const U = {
    rifle: { name: 'Rifleman', cost: 200, time: 4, hp: 125, armor: 'inf', speed: 1.9, r: 0.23, sight: 6, w: 'rifle', q: 'inf', req: ['barracks'], tip: 'Cheap and good against infantry. Weak against tanks.' },
    rocket: { name: 'Rocket trooper', cost: 300, time: 6, hp: 110, armor: 'inf', speed: 1.7, r: 0.23, sight: 7, w: 'rocket', q: 'inf', req: ['barracks'], tip: 'Hits tanks and aircraft hard. Weak against infantry.' },
    engineer: { name: 'Engineer', cost: 500, time: 8, hp: 80, armor: 'inf', speed: 1.8, r: 0.23, sight: 5, q: 'inf', req: ['barracks'], tip: 'Captures buildings and oil derricks, puts a destroyed derrick back to work, or fully repairs a building of yours, and is used up doing it. Also mends bridges and village houses, even fallen ones, slowly, and faster with others helping.' },
    sapper: { name: 'Sapper', cost: 600, time: 9, hp: 100, armor: 'inf', speed: 1.9, r: 0.23, sight: 6, q: 'inf', req: ['barracks'], tip: 'Lays hidden mines, and finds and clears the enemy\'s. Can rig a rival building with explosives if it gets there alive, and then do it again. Unarmed.' },
    medic: { name: 'Medic', cost: 350, time: 7, hp: 110, armor: 'inf', speed: 1.8, r: 0.23, sight: 5, q: 'inf', req: ['barracks', 'refinery'], heal: { inf: 1, r: 3, rate: 9 }, tip: 'Heals soldiers standing nearby. Unarmed.' },
    spy: { name: 'Spy', cost: 800, time: 10, hp: 90, armor: 'inf', speed: 1.9, r: 0.23, sight: 7, q: 'inf', req: ['barracks', 'camp'], tip: 'Passes for one of the enemy\'s own riflemen. Slip into a rival building to steal plans, money or secrets, and is used up doing it. Watchtowers, scout cars and engineers see through the disguise.' },
    flame: { name: 'Flame trooper', cost: 400, time: 7, hp: 165, armor: 'inf', speed: 1.8, r: 0.23, sight: 6, w: 'flame', q: 'inf', req: ['barracks', 'camp'], tip: 'Burns infantry and buildings up close. Poor against tanks.' },
    marks: { name: 'Marksman', cost: 550, time: 8, hp: 90, armor: 'inf', speed: 1.8, r: 0.23, sight: 9, w: 'snipe', q: 'inf', req: ['barracks', 'camp'], tip: 'Kills a soldier with one shot from far away. Useless against vehicles.' },
    coil: { name: 'Coil gunner', cost: 470, time: 8, hp: 250, armor: 'inf', speed: 1.6, r: 0.23, sight: 6, w: 'coil', q: 'inf', req: ['barracks', 'dynamo'], tip: 'Short-range lightning that hurts everything on the ground.' },
    harvester: { name: 'Harvester', cost: 1400, time: 14, hp: 1000, armor: 'heavy', speed: 2.3, r: 0.6, sight: 4, q: 'veh', req: ['factory', 'refinery'], turn: 3, crush: 1, ore: 1, tip: 'Collects ore and brings it to a refinery.' },
    miner: { name: 'Armed harvester', cost: 2200, time: 19, hp: 1700, armor: 'heavy', speed: 2.1, r: 0.6, sight: 6, w: 'roof', q: 'veh', req: ['factory', 'refinery', 'mill'], turn: 2.8, turret: 5, crush: 1, ore: 1, tip: 'A harvester with thick plates and a machine gun, which fires by itself while it works. Sees off soldiers and scout cars, but not tanks.' },
    buggy: { name: 'Scout car', cost: 600, time: 8, hp: 310, armor: 'light', speed: 4.6, r: 0.5, sight: 9, w: 'mg', q: 'veh', req: ['factory'], turn: 5, turret: 6, tip: 'Fast scout with a machine gun. Shreds infantry.' },
    tank: { name: 'Battle tank', cost: 800, time: 12, hp: 430, armor: 'heavy', speed: 2.9, r: 0.55, sight: 7, w: 'cannon', q: 'veh', req: ['factory'], turn: 3.4, turret: 3.5, crush: 1, tip: 'The backbone of an army. Runs over infantry.' },
    carrier: { name: 'Troop carrier', cost: 650, time: 9, hp: 460, armor: 'light', speed: 3.8, r: 0.55, sight: 7, w: 'roof', q: 'veh', req: ['factory'], turn: 4, turret: 5, seats: 6, spill: 0.4, tip: 'Takes six soldiers across the map faster than they can walk, behind armour. Has a light machine gun. If it is destroyed they get out hurt.' },
    flak: { name: 'Flak truck', cost: 600, time: 9, hp: 300, armor: 'light', speed: 3.6, r: 0.55, sight: 8, w: 'flak', q: 'veh', req: ['factory'], turn: 4, turret: 6, tip: 'Rapid fire against aircraft and infantry.' },
    fixer: { name: 'Repair truck', cost: 800, time: 11, hp: 320, armor: 'light', speed: 3, r: 0.55, sight: 5, q: 'veh', req: ['factory', 'radar'], turn: 3.6, heal: { inf: 0, r: 3.5, rate: 16 }, tip: 'Repairs vehicles standing nearby, slowly while they are under fire. Unarmed.' },
    hail: { name: 'Hail launcher', cost: 1000, time: 14, hp: 240, armor: 'light', speed: 2.8, r: 0.58, sight: 7, w: 'hail', q: 'veh', req: ['factory', 'works'], turn: 3, tip: 'Six rockets at a time over a wide area. Breaks up crowds.' },
    skim: { name: 'Skimmer', cost: 900, time: 13, hp: 450, armor: 'light', speed: 3.9, r: 0.55, sight: 8, w: 'skim', q: 'veh', req: ['factory', 'works'], turn: 3.8, turret: 4, hover: 1, tip: 'Hover tank. Crosses water, so it can attack from any side.' },
    jam: { name: 'Jammer', cost: 850, time: 12, hp: 270, armor: 'light', speed: 3.3, r: 0.5, sight: 8, w: 'jam', q: 'veh', req: ['factory', 'dynamo'], turn: 4, turret: 5, tip: 'Freezes a vehicle or defence for a moment. Cannot touch infantry or aircraft.' },
    howitzer: { name: 'Howitzer', cost: 1200, time: 16, hp: 240, armor: 'light', speed: 2.1, r: 0.55, sight: 7, w: 'howitzer', q: 'veh', req: ['factory', 'radar'], turn: 2.6, tip: 'Outranges every defence. Cannot hit anything close.' },
    heavy: { name: 'Behemoth', cost: 1750, room: 2, time: 21, hp: 1050, armor: 'heavy', speed: 1.9, r: 0.68, sight: 7, w: 'twin', q: 'veh', req: ['factory', 'works', 'lab'], turn: 2.2, turret: 2.6, crush: 1, tip: 'Twin guns and very thick armour.' },
    lance: { name: 'Lancer', cost: 1500, room: 2, time: 20, hp: 780, armor: 'heavy', speed: 2.4, r: 0.62, sight: 8, w: 'lance', q: 'veh', req: ['factory', 'dynamo', 'lab'], turn: 2.8, crush: 1, tip: 'Long-range beam that cuts through armour. The whole tank has to turn to aim.' },
    mcv: { name: 'Mobile HQ', cost: 3000, time: 32, hp: 1000, armor: 'heavy', speed: 1.8, r: 0.65, sight: 6, q: 'veh', req: ['factory', 'radar'], turn: 2.4, crush: 1, tip: 'Unpacks into a new headquarters. Select it and press D. On its own it does not keep you in the battle: only buildings do.' },
    gunship: { name: 'Gunship', cost: 1200, time: 16, hp: 310, armor: 'air', speed: 5, r: 0.65, sight: 8, w: 'pods', q: 'air', req: ['airpad'], turn: 4, fly: 1, tip: 'Flies over everything. Only rockets, flak and missile sites can touch it.' },
    heron: { name: 'Heron', cost: 900, time: 12, hp: 380, armor: 'air', speed: 4.6, r: 0.75, sight: 7, q: 'air', req: ['airpad'], turn: 3.5, fly: 1, lands: 1, seats: 8, spill: 1, tip: 'Transport helicopter. Carries eight soldiers over rivers and cliffs, and lands wherever you send it. Unarmed, and if it is shot down they are lost with it.' },
    lifter: { name: 'Drop plane', cost: 800, time: 0, hp: 420, armor: 'air', speed: 6.5, r: 0.8, sight: 6, req: [], turn: 1.6, fly: 1, plane: 1, seats: 8, spill: 1, tip: 'Takes soldiers from an airfield to where they jump, then goes home.' }, // never built: an airfield sends one up
    jet: { name: 'Peregrine', cost: 1400, time: 17, hp: 300, armor: 'air', speed: 9.5, r: 0.6, sight: 8, w: 'dart', q: 'air', from: 'strip', req: ['strip'], turn: 2.8, fly: 1, jet: 1, ammo: 4, tip: 'Strike jet. Crosses the map in moments, fires four missiles at anything in the air or on the ground, and lands to rearm. Easy prey while it is parked.' },
    bomber: { name: 'Kestrel', cost: 1500, time: 19, hp: 340, armor: 'air', speed: 6, r: 0.75, sight: 7, w: 'bomb', q: 'air', req: ['airpad', 'lab'], turn: 5, fly: 1, ammo: 3, tip: 'Drops three heavy bombs, then flies back to an airfield for more. Best against buildings.' },
  };

  // seats = how many soldiers fit inside, for a building or a vehicle. ports: they can fire out. high: how many times further they shoot from in there.
  // over: a person aiming from up there shoots over whatever stands in between.
  // spill = share of full health each one loses if it is destroyed under them. 1 or more: nobody gets out.
  // reach = how far from the base it can be built, if more than the usual 4 cells. Such a building doesn't count as base for the next one.
  // front = cells kept clear below the building (vehicle exits and docks)
  const B = {
    hq: { name: 'Headquarters', w: 3, h: 3, hp: 3000, cost: 3000, time: 0, power: 50, sight: 8, req: [], tip: 'Lets you construct buildings.' },
    power: { name: 'Power plant', w: 2, h: 2, hp: 900, cost: 600, time: 9, power: 150, sight: 5, q: 'bld', req: ['hq'], tip: 'Supplies 150 power.' },
    atom: { name: 'Nuclear plant', w: 3, h: 3, hp: 1500, cost: 2600, time: 26, power: 800, sight: 6, blast: { r: 8.5, dmg: 1800 }, q: 'bld', req: ['hq', 'lab'], tip: 'Supplies 800 power, more than five power plants. When it is destroyed it blows up far bigger than the arc works and flattens whatever is near, yours too. Build it well away from the rest of your base.' },
    barracks: { name: 'Barracks', w: 2, h: 2, hp: 1000, cost: 500, time: 9, power: -10, sight: 6, front: 1, spin: 1, q: 'bld', req: ['hq', 'power'], tip: 'Trains infantry.' },
    refinery: { name: 'Ore refinery', w: 3, h: 3, hp: 1600, cost: 2000, time: 18, power: -40, sight: 6, front: 1, spin: 1, q: 'bld', req: ['hq', 'power'], tip: 'Turns ore into credits. Comes with one harvester.' },
    factory: { name: 'War factory', w: 3, h: 3, hp: 1700, cost: 2000, time: 20, power: -30, sight: 6, front: 1, spin: 1, q: 'bld', req: ['hq', 'refinery'], tip: 'Builds vehicles.' },
    radar: { name: 'Radar station', w: 2, h: 2, hp: 1000, cost: 1000, time: 14, power: -50, sight: 11, q: 'bld', req: ['hq', 'factory'], tip: 'Switches on the minimap, and opens the way to everything advanced. Needs power.' },
    airpad: { name: 'Airfield', w: 3, h: 2, hp: 1000, cost: 1000, time: 14, power: -30, sight: 6, spin: 1, hangar: 4, seats: 8, spill: 0.4, q: 'bld', req: ['hq', 'radar'], tip: 'Builds aircraft, and has room for four. Send up to eight soldiers in and a plane drops them by parachute anywhere you have explored.' },
    strip: { name: 'Runway', w: 5, h: 2, hp: 1300, cost: 1800, time: 18, power: -40, sight: 7, jets: 4, q: 'bld', req: ['hq', 'airpad'], tip: 'Extends your airfield so that it can fly jets. Has places for four. Jets on the ground are lost with it.' },
    lab: { name: 'Research centre', w: 3, h: 2, hp: 1000, cost: 2000, time: 22, power: -80, sight: 6, q: 'bld', req: ['hq', 'radar'], tip: 'Opens the missile silo, the drone station, the nuclear plant, the teleporter and the best aircraft and vehicles.' },
    mill: { name: 'Ore mill', w: 2, h: 2, hp: 1000, cost: 1500, time: 16, power: -40, sight: 5, q: 'bld', req: ['hq', 'radar'], max: 1, tip: 'All ore you bring in is worth 20% more.' },
    armoury: { name: 'Weapons lab', w: 2, h: 2, hp: 1000, cost: 1000, time: 14, power: -30, sight: 5, q: 'bld', req: ['hq', 'radar'], tip: 'Lets you build one or all of the Training centre for advanced troops, Heavy works for vehicles and defences, and Arc works for beams and lightning. If you lose the lab, the ones you have go on working.' },
    camp: { name: 'Training centre', w: 3, h: 2, hp: 800, cost: 1500, time: 30, power: -40, sight: 6, q: 'bld', req: ['hq', 'armoury'], max: 1, tip: 'Opens advanced troops: marksmen, flame troopers and spies. While it stands, soldiers of every kind train a quarter faster and start as veterans, who hit harder and last longer. Its walls are thin.' },
    works: { name: 'Heavy works', w: 3, h: 3, hp: 2000, cost: 2500, time: 45, power: -60, sight: 6, q: 'bld', req: ['hq', 'armoury'], max: 1, tip: 'Opens advanced vehicles and defences: Skimmers that cross water, Hail launchers, rocket batteries, bastion guns and, with a research centre, the Behemoth. Vehicles take 18% less damage while it stands, but 8% longer to build.' },
    dynamo: { name: 'Arc works', w: 3, h: 3, hp: 1200, cost: 2500, time: 45, power: -200, sight: 6, blast: { r: 5.5, dmg: 1000 }, q: 'bld', req: ['hq', 'armoury'], max: 1, tip: 'Opens coil gunners, Jammers, arc towers and, with a research centre, the Lancer. Uses a great deal of power, and when it is destroyed it blows up and takes everything near it along, yours too. Leave room round it.' },
    tower: { name: 'Watchtower', w: 1, h: 1, hp: 450, cost: 400, time: 7, power: 0, sight: 17, reach: 15, seats: 2, ports: 1, high: 1.4, over: 1, spill: 0.5, q: 'def', req: ['hq', 'barracks'], tip: 'Sees more than twice as far as a soldier, and can stand well outside your base. Two soldiers can climb it and shoot much further from the top.' },
    bunker: { name: 'Bunker', w: 1, h: 1, hp: 700, cost: 500, time: 8, power: 0, sight: 9, w1: 'bunker', turret: 7, q: 'def', req: ['hq', 'barracks'], tip: 'Machine guns that stop infantry. Needs no power.' },
    turret: { name: 'Gun turret', w: 1, h: 1, hp: 850, cost: 700, time: 10, power: -15, sight: 10, w1: 'turret', turret: 3, q: 'def', req: ['hq', 'barracks'], tip: 'Anti-tank gun.' },
    wall: { name: 'Wall', w: 1, h: 1, hp: 500, cost: 50, time: 5, power: 0, sight: 0, line: 1, reach: 8, q: 'def', req: ['hq', 'barracks'], tip: 'Drawn on the ground a square at a time, up to 8 cells from your buildings, for $50 a piece. Nobody walks or drives through it, your own side included, so leave a gap. Guns fire over it, and attackers have to shoot their way through. Nothing can be built off a wall.' }, // not in Sim.blds: see js/forts.js
    sam: { name: 'Missile site', w: 1, h: 1, hp: 700, cost: 800, time: 11, power: -25, sight: 10, w1: 'sam', turret: 5, q: 'def', req: ['hq', 'radar'], tip: 'Shoots down aircraft. Cannot hit ground targets.' },
    arc: { name: 'Arc tower', w: 1, h: 1, hp: 1000, cost: 1500, time: 16, power: -70, sight: 10, w1: 'arc', turret: 0, q: 'def', req: ['hq', 'dynamo'], tip: 'Devastating lightning. Goes dead without power.' },
    battery: { name: 'Rocket battery', w: 1, h: 1, hp: 900, cost: 1000, time: 12, power: -30, sight: 11, w1: 'battery', turret: 4, q: 'def', req: ['hq', 'works'], tip: 'Rockets for both aircraft and vehicles.' },
    bastion: { name: 'Bastion gun', w: 2, h: 2, hp: 1600, cost: 1700, time: 18, power: -50, sight: 11, w1: 'bastion', turret: 1.6, q: 'def', req: ['hq', 'works'], tip: 'A fortress gun with very long range. Slow, and helpless up close.' },
    silo: { name: 'Missile silo', w: 2, h: 2, hp: 1200, cost: 3500, time: 45, power: -120, sight: 5, q: 'def', req: ['hq', 'lab'], max: 1, tip: 'Builds huge missiles, one at a time, when you order them: $2,500 each and about three minutes. You can hold one for each war factory you have. One silo to a player.' },
    drones: { name: 'Drone station', w: 2, h: 2, hp: 900, cost: 2000, time: 24, power: -60, sight: 6, q: 'bld', req: ['hq', 'lab'], max: 1, tip: 'Builds a drone when you order one: $1,500 and about two minutes. Launch it and you see the whole map for five minutes, with every enemy building and unit on it. If the station is destroyed, the drone comes down with it.' },
    gate: { name: 'Teleporter', w: 2, h: 2, hp: 900, cost: 2500, time: 30, power: -120, sight: 6, q: 'bld', req: ['hq', 'lab'], max: 2, tip: 'Build two, and whoever you send into one comes out at the other. The first goes in your base. The second can go anywhere you have troops on the ground, but not close to an enemy building. Both go dead when power is low.' },
    depot: { name: 'Repair bay', w: 3, h: 2, hp: 1100, cost: 800, time: 12, power: -10, sight: 5, q: 'bld', req: ['hq', 'refinery'], front: 1, spin: 1, max: 4, reach: 25, tip: 'Vehicles drive in one at a time and come out as good as new, for a fee. Can be built far outside your base, so tanks can be mended close to the fighting. Defences can go beside it, but no other buildings.' },
    derrick: { name: 'Oil derrick', w: 2, h: 2, hp: 900, cost: 1000, time: 0, power: 0, sight: 5, req: [], neutral: 1, tip: 'Send an engineer to capture it for steady income. Once it is yours you can build defences beside it. A destroyed one can be repaired by an engineer, who takes it over.' },
    house: { name: 'House', w: 2, h: 2, hp: 1000, cost: 300, time: 0, power: 0, sight: 5, seats: 5, ports: 1, high: 1.15, spill: 0.4, req: [], neutral: 1, tip: 'Soldiers can hide in it and fire from the windows: two in a cabin, eight in a barn or chapel. Nobody sees them until they shoot or an enemy comes close. Engineers can repair one, even from a ruin.' },
    bridge: { name: 'Bridge', w: 9, h: 5, hp: 2500, cost: 0, time: 0, power: 0, sight: 0, req: [], neutral: 1, tip: 'Anyone can cross it, and anyone can shoot it down with Force fire. Whoever is on it goes down with it. Engineers can mend it from the bank.' }, // not a building: see Sim.spans
  };

  // The kinds of house in a village, by number: maps store the number, so add new ones at the end. w and h are its size facing down the map, and
  // seats, hp and high replace those of B.house. The pictures are in village.js.
  const HOMES = [
    { name: 'Cottage', w: 2, h: 2, seats: 5, hp: 1000 }, { name: 'House', w: 2, h: 2, seats: 5, hp: 1000 }, { name: 'Tall house', w: 2, h: 2, seats: 5, hp: 1000 },
    { name: 'Cabin', w: 1, h: 1, seats: 2, hp: 500 }, { name: 'Barn', w: 3, h: 2, seats: 8, hp: 1100 }, { name: 'Chapel', w: 2, h: 3, seats: 8, hp: 1700 },
    { name: 'Row of shops', w: 3, h: 2, seats: 8, hp: 1500 }, { name: 'Windmill', w: 2, h: 2, seats: 3, hp: 900, high: 1.25 },
  ].map(d => Object.assign({}, B.house, d));

  // What Sappers lay on open ground, one to a cell. It troubles enemies only: your own side knows the way through.
  // time = seconds of work. Mines are out of sight until an enemy Sapper comes near or one goes off.
  const LAY = {
    mine: { name: 'Mines', cost: 100, time: 2.5, hp: 1, dmg: 200, foot: 130, splash: 1.1, max: 40, tip: 'Hidden. One goes off when an enemy drives or walks over it.' },
  };
  const BED = { dig: 4, out: 1.5, take: 0.65 }; // soldiers bedded in behind sandbags: seconds to dig in and to pack up, and what is left of the damage they take
  // Explosives a Sapper puts on a building: seconds to set, seconds until they go off, damage to the building, and to soldiers and vehicles within r cells
  const CHARGE = { set: 4, fuse: 10, dmg: 1000, r: 1.6, man: 110 };
  const ROOM = 25; // vehicles each player could have in battles saved before 27 December 2026. There is no limit now: this is only for replaying those
  const BAY = { time: 16, price: 0.3, near: 4.5 }; // a repair bay takes one vehicle at a time: seconds for a wreck to be as good as new, and what that costs as a share of its price. near: damaged vehicles with nothing to do this close go in by themselves
  // Spies. see: how far off each enemy unit or building spots one, in cells. Anyone else has to all but bump into them (near). bare: seconds a spy
  // stays exposed after being spotted or hurt. The plans of an advanced building let you build one at the plain price, whatever else you have. vets: which new units start as veterans from then on, for each
  // kind of building; with that already known, or where there is nothing to learn, it is money instead.
  // Teleporters. r: how close the edge of a unit has to get, foot and car: seconds before the next one can go through, near: how close to your own troops one can
  // be built away from the base, clear: how far it has to be from any enemy building you have seen
  const GATE = { r: 0.7, foot: 1, car: 2, near: 5, clear: 14 };
  const SPY = {
    see: { tower: 7, buggy: 5, engineer: 3.5, spy: 3.5, bunker: 2.5 }, near: 0.8, bare: 6, dark: 40, peek: 90, cash: 2000,
    vets: { barracks: 'inf', factory: 'veh', lab: 'veh', airpad: 'air', strip: 'air', hq: '', armoury: '' },
  };
  const SPAN = { time: 90 }; // seconds one engineer takes to put a bridge back up from nothing. Two take half as long, and so on
  const MASON = 22; // health an engineer gives a house back each second, whether it is damaged or a ruin: 45 seconds for a cottage from nothing
  const LINE = 30, TRAIL = 200, SPOT = 4, CLEAR = 1.5; // longest straight line in one order, most cells in one drawn by hand, how far off a Sapper spots mines, seconds to clear one

  const DIFF = {
    easy: { name: 'Easy', rate: 0.6, income: 0.9, first: 660, gap: 260, wave: 5, grow: 2, maxWave: 12, harv: 2, def: 2, ref: 1, tier: 1, mix: 0.6 },
    normal: { name: 'Normal', rate: 0.85, income: 1, first: 480, gap: 200, wave: 10, grow: 4, maxWave: 24, harv: 4, def: 3, ref: 2, tier: 2, mix: 1 },
    hard: { name: 'Hard', rate: 1.1, income: 1.25, first: 380, gap: 160, wave: 14, grow: 5, maxWave: 32, harv: 6, def: 4, ref: 3, tier: 2, mix: 1 },
  };

  // Units a person can get into and drive, and what changes while they do. speed: times the normal top speed, and back: in reverse.
  // turn: radians/s. pull and brake: cells/s gained or lost each second. range: how far a shell flies. cd: seconds to reload. take: share of
  // the damage that gets through. sight: extra cells seen. A shell from the side or from behind does side or rear times the damage.
  // coax: has a second gun, on the right button. wild: how far a fast gun strays, in radians. What a gun does follows from its entry in W:
  // shells fly straight on, arcing ones come down where you point, the rest hit at once. A vehicle without a gun can only be driven.
  // How each one handles. wheel: it has wheels, and this is the tightest circle it can drive, in cells: it can't turn on the spot. Without it, tracks or a cushion of air.
  // grip: how fast sliding sideways is stopped (cells/s, each second). roll: how much of the brake is felt with nothing pressed. mass: what counts when it rams something.
  const CREW = {
    buggy: { speed: 1.25, back: 0.5, turn: 2.6, wheel: 0.5, grip: 9, roll: 0.3, mass: 1, pull: 3.1, brake: 7.15, range: 8, cd: 0.24, take: 0.6, sight: 6, wild: 0.04 },
    tank: { speed: 1.25, back: 0.6, turn: 1.9, grip: 24, roll: 0.5, mass: 4, pull: 2.48, brake: 5.2, range: 11, cd: 1.6, take: 0.6, sight: 5, side: 1.25, rear: 1.7, splash: 0.8, coax: 1 },
    carrier: { speed: 1.2, back: 0.5, turn: 2.2, wheel: 0.65, grip: 11, roll: 0.3, mass: 2, pull: 2.48, brake: 5.85, range: 7.5, cd: 0.28, take: 0.6, sight: 5, wild: 0.04 },
    flak: { speed: 1.2, back: 0.5, turn: 2.2, wheel: 0.6, grip: 10, roll: 0.3, mass: 1.5, pull: 2.48, brake: 5.85, range: 9, cd: 0.34, take: 0.6, sight: 5, wild: 0.03 },
    skim: { speed: 1.25, back: 0.7, turn: 2.2, grip: 3.2, roll: 0.6, mass: 2, pull: 2.11, brake: 2.6, range: 10, cd: 1.4, take: 0.6, sight: 5, side: 1.25, rear: 1.7, splash: 0.7 }, // slides on before it stops
    jam: { speed: 1.2, back: 0.6, turn: 2.2, wheel: 0.6, grip: 10, roll: 0.3, mass: 1.5, pull: 2.48, brake: 5.85, range: 8.5, cd: 3.4, take: 0.6, sight: 5 },
    hail: { speed: 1.2, back: 0.6, turn: 1.8, wheel: 0.7, grip: 10, roll: 0.35, mass: 2, pull: 2.17, brake: 5.2, range: 12, cd: 5.2, take: 0.7, sight: 5 },
    howitzer: { speed: 1.2, back: 0.6, turn: 1.6, grip: 24, roll: 0.5, mass: 3, pull: 1.86, brake: 5.2, range: 14, cd: 4.6, take: 0.7, sight: 6 },
    heavy: { speed: 1.2, back: 0.6, turn: 1.4, grip: 24, roll: 0.45, mass: 7, pull: 1.55, brake: 4.55, range: 11, cd: 1.6, take: 0.7, sight: 5, side: 1.25, rear: 1.7, splash: 0.9, coax: 1 },
    lance: { speed: 1.2, back: 0.6, turn: 1.7, grip: 24, roll: 0.5, mass: 5, pull: 1.86, brake: 4.55, range: 11, cd: 2.4, take: 0.7, sight: 5 },
    harvester: { speed: 1.2, back: 0.6, turn: 1.8, grip: 24, roll: 0.5, mass: 5, pull: 1.86, brake: 5.2, take: 0.7, sight: 5 },
    miner: { speed: 1.2, back: 0.6, turn: 1.7, wheel: 0.6, grip: 14, roll: 0.35, mass: 6, pull: 1.86, brake: 5.2, range: 7.5, cd: 0.28, take: 0.7, sight: 5, wild: 0.04 },
    fixer: { speed: 1.2, back: 0.6, turn: 2, wheel: 0.65, grip: 10, roll: 0.3, mass: 2, pull: 2.17, brake: 5.2, take: 0.6, sight: 5 },
    mcv: { speed: 1.2, back: 0.6, turn: 1.4, grip: 24, roll: 0.45, mass: 8, pull: 1.55, brake: 4.55, take: 0.7, sight: 5 },
    // On foot: forward and sideways go by where you look. wild: how far off a shot can go, in radians, on the move and from the hip. Dead straight when standing still
    // with the weapon at the eye, which slows them to `scope` of their speed and brings things `zoom` times nearer. fat: how near a shot must pass to hit.
    marks: { foot: 1, speed: 1.15, back: 0.7, turn: 0, pull: 9, brake: 14, range: 15, cd: 1.9, take: 0.8, sight: 5, wild: [0.09, 0.035], scope: 0.45, zoom: 10 },
    rifle: { foot: 1, speed: 1.2, back: 0.7, turn: 0, pull: 10, brake: 14, range: 7.5, cd: 0.42, take: 0.7, sight: 4, wild: [0.06, 0.03], scope: 0.6, zoom: 2 },
    rocket: { foot: 1, speed: 1.2, back: 0.7, turn: 0, pull: 9, brake: 14, range: 9.5, cd: 2, take: 0.7, sight: 4, wild: [0.06, 0.025], scope: 0.5, zoom: 2.5, side: 1.2, rear: 1.5, splash: 0.6 },
    flame: { foot: 1, speed: 1.2, back: 0.7, turn: 0, pull: 9, brake: 14, range: 3.4, cd: 0.25, take: 0.7, sight: 4, wild: [0.05, 0.05], scope: 0.7, zoom: 1.6, fat: 0.25 },
    coil: { foot: 1, speed: 1.2, back: 0.7, turn: 0, pull: 8, brake: 14, range: 5.6, cd: 1.7, take: 0.7, sight: 4, wild: [0.05, 0.03], scope: 0.6, zoom: 2, fat: 0.15 },
    engineer: { foot: 1, speed: 1.25, back: 0.7, turn: 0, pull: 10, brake: 14, take: 0.7, sight: 4, scope: 0.6, zoom: 4 },
    sapper: { foot: 1, speed: 1.25, back: 0.7, turn: 0, pull: 10, brake: 14, take: 0.7, sight: 4, scope: 0.6, zoom: 4 },
    medic: { foot: 1, speed: 1.25, back: 0.7, turn: 0, pull: 10, brake: 14, take: 0.7, sight: 4, scope: 0.6, zoom: 4 },
    spy: { foot: 1, speed: 1.2, back: 0.7, turn: 0, pull: 10, brake: 14, take: 0.7, sight: 4, scope: 0.6, zoom: 4 },
  };
  // Ramming, only by a vehicle that a person drives. Damage grows with the square of the speed they close at. hit: to vehicles, for each unit of mass. man: to soldiers. min: slower than this only pushes.
  const RAM = { hit: 8, man: 45, min: 0.8, side: 1.15, rear: 1.3, wall: 0.04, dent: 1.3, bounce: 0.14, fell: 4, fast: 0.55, trunk: 2.2 }; // wall: share of its health a vehicle loses to a tree or a cliff, times the square of the speed above dent. bounce: how much of that speed throws it back. fell: how much mass it takes to knock down a tree, fast: at what share of its top speed. trunk: how much of its speed a tree costs, divided by the mass

  const COLORS = [
    { name: 'Crimson', hex: 0xd12a1c }, { name: 'Cobalt', hex: 0x2a62d9 }, { name: 'Gold', hex: 0xe8a80c },
    { name: 'Teal', hex: 0x129a8c }, { name: 'Violet', hex: 0x8a3fc4 }, { name: 'Orange', hex: 0xee6a12 },
  ];

  // Apply the pace. One-off blows (a load of bombs) keep more of their force, since nothing follows them up,
  // and a marksman still kills with one shot but takes longer over each.
  const r2 = v => Math.round(v * 100) / 100, once = { bomb: 0.85, snipe: 1 };
  for (const k in WARHEAD) WARHEAD[k].bldg = r2(WARHEAD[k].bldg * PACE.raze); // so a fight that is won ends in a base that falls, not a stalemate
  for (const k in W) { const w = W[k]; w.dmg = r2(w.dmg * (once[k] || PACE.hit)); w.cd = r2(w.cd * (k === 'snipe' ? PACE.cd / PACE.hit : PACE.cd)); if (w.stun) w.stun = r2(w.stun * PACE.cd); }
  for (const k in U) { const u = U[k]; u.speed = r2(u.speed * PACE.move); u.time = Math.round(u.time * PACE[u.q]); if (u.turn) u.turn = r2(u.turn * PACE.turn); if (u.turret) u.turret = r2(u.turret * PACE.turn); if (u.heal) u.heal.rate = r2(u.heal.rate * PACE.mend); }
  for (const k in B) { const b = B[k]; if (b.w1 || k === 'tower') b.hp = Math.round(b.hp * PACE.hold / 10) * 10; if (b.q) b.time = Math.round(b.time * PACE[b.q]); if (b.turret) b.turret = r2(b.turret * PACE.turn); }
  for (const k in CREW) { const c = CREW[k]; c.turn = r2(c.turn * PACE.turn); c.pull = r2(c.pull * PACE.move); c.brake = r2(c.brake * PACE.move); if (c.grip) c.grip = r2(c.grip * PACE.move); if (c.cd) c.cd = r2(c.cd * PACE.cd); }
  MISSILE.time = Math.round(MISSILE.time * PACE.power); DRONE.time = Math.round(DRONE.time * PACE.power);

  const ORE = {}; for (const k in U) if (U[k].ore) ORE[k] = 1; // everything that harvests
  G.data = { HOMES, ORE, TPS, PACE, WARHEAD, W, U, B, PLANTS, MISSILE, DRONE, LAY, LINE, TRAIL, SPAN, MASON, SPOT, CLEAR, CHARGE, ROOM, BAY, GATE, SPY, BED, DIFF, CREW, RAM, LAST: 3, COLORS, START_CREDITS: 7500, LOAD: 1000, VERSION: 37 };
})(globalThis.G = globalThis.G || {});
