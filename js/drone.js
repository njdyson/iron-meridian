// Drones: a drone station builds one to order, and once launched it shows its owner and their allies the whole map for a while. The numbers are in
// DRONE in data.js. Part of the Sim, so the rules of sim.js apply. On the station: b.uav is the one being built, b.set is 1 when one stands ready, and
// b.aloft is the tick at which the one in the air comes home, or 0.
(function (G) {
  const { TPS, DRONE } = G.data;

  Object.assign(G.Sim.prototype, {
    station(p, b) { return !!b && !b.unit && !b.dead && b.type === 'drones' && b.p === p && b.up >= 1; },
    // Why player p can't order a drone at b, or '': none (no station of theirs), full (one is ready or being built). One can be built while another is in the air
    noDrone(p, b) { return !this.station(p, b) ? 'none' : b.uav || b.set ? 'full' : ''; },
    // Why the drone at b can't be launched, or '': none (nothing ready), up (one is in the air already, and a second would be wasted), truce
    noFlight(p, b) { return !this.station(p, b) || !b.set ? 'none' : b.aloft ? 'up' : this.truce ? 'truce' : ''; },
    undrone(b) { if (!b.uav) return; this.players[b.p].credits += b.uav.paid; b.uav = null; }, // take the order back, for the money
    sendUp(p, b) { if (this.noFlight(p, b)) return; b.set = 0; b.aloft = this.tick + DRONE.up * TPS; this.emit('drone', { p, id: b.id, x: b.x, y: b.y }); },
    // The one in the air is lost with its station. lost: not simply home again
    comeDown(b, lost) { if (!b.aloft) return; b.aloft = 0; this.emit('dronedown', { p: b.p, lost: !!lost }); },
    flights() { for (const b of this.blds) if (b.aloft && b.aloft <= this.tick) this.comeDown(b); },
    // Does player p, or an ally, have a drone up?
    overhead(p) { const m = this.players[p].mates; return this.blds.some(b => b.aloft > this.tick && !b.dead && b.p >= 0 && m >> b.p & 1); },
  });
})(globalThis.G = globalThis.G || {});
