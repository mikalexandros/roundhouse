// /tp: a charge with a button on it (no gun slot). The first press puts it down where you stand; the next one, whenever
// and wherever, brings you back to it: the same place, facing the same way, on the same plate if gravity has turned
// over since (Plumb). Three trips in one. The guns stay in your hands all the while.
// What is down there is part of the world: it falls to the floor, rides the turntable, and comes down when what it lay
// on goes. It keeps the gravity it was put down with.
// Runs on the host; guests get the charges in the snapshot and the rest from the events (src/tpview.js). No DOM.
(function (RH) {
  'use strict';
  const P = RH.Game && RH.Game.prototype;
  if (!P) return;

  // arm: seconds before it can bring you back. wait: from a trip until the next one can be put down. shove: how far
  // aside something in the way may push you as you arrive.
  const TP = { trips: 3, arm: 0.5, wait: 4, shove: 110, fall: 900, lost: 400 };

  P.tpTake = function (p) {
    if (p.tp >= TP.trips) return false;
    p.tp = TP.trips;
    return true;
  };
  P.tpOf = function (id) { return (this.beacons && this.beacons[id]) || null; };

  // Why it cannot be used right now ('' when it can).
  const stops = (p) => (p.veh >= 0 ? 'veh' : p.goo > 0 || p.bone > 0 || p.dance > 0 || p.stun > 0 || p.flyT > 0 ? 'busy' : p.tpCd > 0 ? 'wait' : '');

  P.tpUse = function (p, dt) {
    if (p.tpCd > 0) p.tpCd = Math.max(0, p.tpCd - dt);
    if (this.sandbox && p.id === 0 && p.tp > 0) p.tp = TP.trips;
    const press = !!p.input.tp && !p.tpHeld;
    p.tpHeld = !!p.input.tp;
    if (!press || !(p.tp > 0)) return;
    const why = stops(p) || (this.tpOf(p.id) ? this.tpGo(p) : this.tpSet(p));
    if (why) this.emit('tpno', { x: p.x, y: p.y, z: p.z, id: p.id, why, left: p.tpCd });
  };

  // The floor under a charge, and how high it is itself, both as seen from the plate it belongs to (up: the slab).
  P.tpFloor = function (b) {
    if (!b.up) return this.floorUnder(b.x, b.y, b.z);
    this._mirror = true;
    const f = this.floorUnder(b.x, b.y, this.plumb.ceil - b.z);
    this._mirror = false;
    return f;
  };
  P.tpHigh = function (b) { return b.up ? this.plumb.ceil - b.z : b.z; };

  P.tpSet = function (p) {
    const b = { x: p.x, y: p.y, z: p.z, up: p.inv ? 1 : 0, aim: p.input.aim, pitch: p.input.pitch || 0, stance: p.stance || 0, low: p.low || 0, v: 0 };
    RH.pitPush(this.arena.turntable, b, this.turntable.angle);
    // Nothing under it but sky.
    if (this.tpFloor(b) < -1000) return 'floor';
    (this.beacons || (this.beacons = []))[p.id] = b;
    p.tpCd = TP.arm;
    this.emit('tpset', { x: b.x, y: b.y, z: b.z, id: p.id, up: b.up });
    this.noise(p.x, p.y, p.id, 300);
    return '';
  };

  P.tpGo = function (p) {
    const b = this.tpOf(p.id);
    // Try the place with a stand-in first: something may have been built, parked or dropped there since.
    const q = Object.assign({}, p, { x: b.x, y: b.y, z: b.z, inv: b.up, stance: b.stance, low: b.low, vx: 0, vy: 0, vz: 0, ladder: -1, mantle: 0 });
    this.collide(q);
    const x = q.x, y = q.y;
    this.collide(q);
    if (RH.hypot(q.x - x, q.y - y) > 2 || RH.hypot(x - b.x, y - b.y) > TP.shove || this.tpFloor({ x, y, z: b.z, up: b.up }) < -1000) return 'blocked';
    this.emit('tpout', { x: p.x, y: p.y, z: p.z, id: p.id, up: p.inv ? 1 : 0 });
    this.noise(p.x, p.y, p.id, 700);
    if (p.jetOn) { p.jetOn = false; this.emit('jetoff', { x: p.x, y: p.y, z: p.z, id: p.id }); }
    p.x = x; p.y = y; p.z = b.z; p.vx = p.vy = p.vz = 0;
    p.dashT = 0; p.jumpBuf = 0; p.coyote = 0; p.chute = 0; p.landV = 0;
    p.ladder = -1; p.mantle = 0; p.mantleDir = 0;
    p.stance = b.stance; p.low = b.low; p.stanceDir = 1;
    p.aim = p.input.aim = b.aim; p.pitch = p.input.pitch = b.pitch;
    // The gravity it was put down with: on that plate you stay, whichever way things fall there by now (as after a
    // lift, see orient in src/gravity.js).
    p.inv = b.up; p.lift = 0; p.grip = 0;
    if (this.plumb) {
      if (this.liftAt(x, y, RH.gravity.LIFT.OFF)) p.lift = 2;
      if (this.upAbout(x, y, p.inv) !== p.inv) p.grip = 1;
    }
    p.ground = this.tpHigh(b) - this.tpFloor(b) < 2;
    p.swim = false;
    // Flooded since: up at the surface.
    if (this.afloat && this.waterLevel() > p.z) this.afloat(p);
    // Put somewhere else by the match: online, what was pressed before does not count here (src/game.js).
    p.ep = (p.ep | 0) + 1;
    this.beacons[p.id] = null;
    p.tp--;
    p.tpCd = TP.wait;
    this.emit('tpin', { x: p.x, y: p.y, z: p.z, id: p.id, up: p.inv, left: p.tp });
    this.noise(p.x, p.y, p.id, 700);
    return '';
  };

  P.stepTp = function (dt) {
    const list = this.beacons;
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const b = list[i], p = this.players[i];
      if (!b) continue;
      if (!p.alive || !(p.tp > 0)) { list[i] = null; this.emit('tpoff', { x: b.x, y: b.y, z: b.z, id: i, up: b.up }); continue; }
      const h = this.tpHigh(b), floor = this.tpFloor(b);
      if (h <= floor) { b.v = 0; continue; }
      b.v += TP.fall * dt;
      const to = Math.max(floor, h - b.v * dt);
      if (to === floor) b.v = 0;
      b.z = b.up ? this.plumb.ceil - to : to;
      // Over the edge: it is gone, the trip is not.
      if (to < -TP.lost) { list[i] = null; this.emit('tpoff', { x: b.x, y: b.y, z: b.z, id: i, up: b.up, lost: 1 }); }
    }
  };

  // ---- on the wire ----
  const r2 = (v) => Math.round(v * 100) / 100;
  P.tpPack = function () { return this.players.map((p) => { const b = this.tpOf(p.id); return b ? [r2(b.x), r2(b.y), r2(b.z), b.up] : 0; }); };
  P.tpUnpack = function (a) {
    const list = this.beacons || (this.beacons = []);
    a.forEach((e, i) => {
      if (!e) { list[i] = null; return; }
      const b = list[i] || (list[i] = {});
      b.x = e[0]; b.y = e[1]; b.z = e[2]; b.up = e[3];
    });
  };

  // ---- bots ----
  // They put it down in a quiet moment and use it to get out of a fight they are losing, or out of a fall for good.
  if (RH.Bot) {
    const B = RH.Bot.prototype, orig = B.update;
    B.update = function (dt) {
      const r = orig.call(this, dt), g = this.game, me = g.players[this.id], inp = me.input;
      inp.tp = false;
      if (!me.alive || !(me.tp > 0) || me.tpHeld || stops(me)) return r;
      const b = g.tpOf(me.id);
      if (!b) { if (me.ground && !this.visible && me.hp > 55 && this.rand() < dt * 0.4) inp.tp = true; return r; }
      const falling = g.plumb && (me.inv ? me.z - g.plumb.ceil : -me.z) > 60;
      const losing = me.hp < 45 && g.time - me.lastHit < 1.2 && RH.hypot(b.x - me.x, b.y - me.y) > 350;
      if (falling || (losing && this.rand() < dt * 5)) inp.tp = true;
      return r;
    };
  }

  RH.TP = TP;
})(globalThis.RH = globalThis.RH || {});
