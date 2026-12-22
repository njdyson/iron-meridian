// Models for the units and buildings that belong to one side, plus the later shared ones.
(function (G) {
  const M = G.models.make;
  M.medic = M.engineer; M.flame = M.rifle; M.marks = M.rifle; M.coil = M.rocket;
  M.fixer = M.mcv; M.hail = M.howitzer; M.skim = M.tank; M.jam = M.buggy; M.lance = M.heavy; M.bomber = M.gunship;
  M.battery = M.sam; M.bastion = M.turret; M.mill = M.power; M.armoury = M.barracks;
})(globalThis.G = globalThis.G || {});
