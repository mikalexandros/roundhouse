// The Beerput: one launcher in three turns out to have been fed from the cesspit. It lobs a brown glob that hurts far
// less than a rocket, but whoever it lands on (or close to) gets it in the face: a good quarter of their view goes with
// every hit, on top of what was already there, and four seconds after the last one it has run off.
// One glob every two and a half seconds and only three of them, with a fourth as a prize when all three were hits.
// Also here: which make of a gun turns up. Every regular gun has two makes that do exactly the same.
// Host side only, no DOM. Both use dice of their own, so nothing else in a match rolls differently for them.
(function (RH) {
  'use strict';
  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype;

  // odds: how many launchers are dirty. other: how many of the plain guns are of the second make (for launchers: of
  // the clean ones). cover: of the view, per hit. last: seconds since the newest hit. reach: how far it spatters.
  const DREK = { odds: 0.33, other: 0.5, cover: 0.26, most: 1.04, last: 4, reach: 84, prize: 1 };
  const MAKES = new Set(RH.MADE);

  P.makesInit = function (seed) { this.makeDice = RH.rng((seed ^ 0x3b9ac9e7) >>> 0); };
  // What lies there when `item` is stocked: [item, make].
  P.makeOf = function (item) {
    if (!MAKES.has(item)) return [item, 0];
    if (item === 'launcher' && this.makeDice() < DREK.odds) return ['drek', 0];
    const n = RH.makesOf(item);
    return [item, n > 2 ? Math.floor(this.makeDice() * n) : this.makeDice() < DREK.other ? 1 : 0];
  };

  // ---------- the glob ----------
  // A glob counts for the gun it came from, as long as that gun was not filled up since.
  P.drekShot = function (b, gun) { gun.air = (gun.air || 0) + 1; b.gun = gun; b.run = gun.run || 0; };

  // It lands: at (x, y, z), on somebody, on a machine or on none of these. struck: whether that body took it.
  P.drekLand = function (b, x, y, z, body, struck, veh) {
    const w = RH.WEAPONS.drek, owner = b.owner;
    let hit = !!struck;
    if (body && struck) this.muck(body, owner);
    if (veh && veh.alive && veh.driver >= 0 && veh.driver !== owner) { const d = this.players[veh.driver]; if (d && d.alive) { this.muck(d, owner); hit = true; } }
    for (const p of this.players) {
      if (!p.alive || p === body || (p.veh >= 0 && this.shielded && this.shielded(p)) || (this.shielded && this.shielded(p))) continue;
      const near = RH.hitboxDist(this.hitboxes(p), x, y, z), d = near.d;
      if (d > DREK.reach) continue;
      const lip = p.inv ? -2 : 2;
      if (d > 4 && !this.clear3(x, y, z + lip, p.x, p.y, RH.eyeZ(p)) && !this.clear3(x, y, z + lip, near.x, near.y, near.z)) continue;
      // Your own is only dirty.
      if (p.id === owner) { this.muck(p, owner); continue; }
      const dx = p.x - x, dy = p.y - y, l = RH.hypot(dx, dy) || 1;
      if (!this.hurt(p, w.splash * (1 - 0.6 * (d / DREK.reach)), owner, dx / l, dy / l, 'drek', false, near)) continue;
      hit = true;
      if (p.alive) this.muck(p, owner);
    }
    const g = b.gun;
    if (!g || (g.run || 0) !== b.run) return;
    g.air = Math.max(0, g.air - 1);
    if (hit) g.hits = (g.hits || 0) + 1;
    if (g.hits >= w.ammo && !g.prize) {
      g.prize = true; g.ammo += DREK.prize; g.mag = g.ammo;
      const p = this.players[owner];
      if (p) this.emit('drekprize', { x: p.x, y: p.y, z: p.z, id: owner });
    } else if (g.ammo <= 0 && !this.drekHopes(g)) {
      // Empty, and no fourth to wait for any more.
      for (const p of this.players) {
        const i = p.slots.indexOf(g);
        if (i < 0) continue;
        if (i === p.active) this.emptied(p); else p.slots[i] = null;
      }
    }
  };
  // An empty one is held on to while its fourth shot can still be won.
  P.drekHopes = function (g) { return !g.prize && (g.hits || 0) + (g.air || 0) >= RH.WEAPONS.drek.ammo; };

  P.muck = function (p, from) {
    p.muck = Math.min(DREK.most, (p.muckT > 0 ? p.muck : 0) + DREK.cover);
    p.muckT = DREK.last;
    this.emit('muck', { x: p.x, y: p.y, z: RH.eyeZ(p), id: p.id, from, n: p.muck });
  };
  // Too dirty to see anything through?
  RH.mucky = (p) => p.muckT > 0.3 && p.muck > 0.75;
  // The model of the gun in hand: its type, and a 1 behind it for the second make.
  RH.gunMake = (type, v) => (v && MAKES.has(type) ? type + Math.min(v, RH.makesOf(type) - 1) : type);
  RH.heldMake = (p) => (p.weapon ? RH.gunMake(p.weapon.type, p.weapon.v) : p.pv ? 'pistol1' : 'pistol');
  RH.DREK = DREK;
})(globalThis.RH = globalThis.RH || {});
