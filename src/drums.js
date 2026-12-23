// Burning oil drums: now and then a drum's bung has blown out and it stands there alight. It is a fuse with no clock on
// it: every full second that somebody stands close, there is a one in four chance that it goes up.
// Host side only, no DOM. Which ones burn comes from the match's seed on dice of its own, so nothing else in a match
// rolls differently for it; guests are told in the snapshot (src/net.js).
(function (RH) {
  'use strict';

  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype;

  // lit: how many drums burn. reach: how close is close (40 = 1 m), well inside the blast. odds: per full second.
  // fuse: from the roll that sets it off to the bang, just time to see it coming.
  const DRUM = { lit: 0.32, reach: 120, odds: 0.25, fuse: 0.32, top: 46 };

  P.drumsInit = function (seed) {
    this.drumDice = RH.rng((seed ^ 0x2f6e2b1d) >>> 0);
    for (const o of this.barrels) this.drumRoll(o);
  };
  // A new drum: does this one burn?
  P.drumRoll = function (o) { const r = this.drumDice(); o.lit = this.drums === 'all' || (this.drums !== 'none' && r < DRUM.lit); o.near = 0; o.fuse = 0; };

  // Is this fighter close enough to set it off? On foot, on its level, with nothing solid in between.
  P.drumNear = function (o, p) {
    if (!p.alive || (this.shielded && this.shielded(p))) return false;
    if (RH.hypot(p.x - o.x, p.y - o.y) > DRUM.reach || Math.abs(p.z) > 100) return false;
    return this.clear3(o.x, o.y, DRUM.top + 6, p.x, p.y, p.z + 40);
  };

  P.stepDrums = function (dt) {
    // Under water nothing burns (the cinema's flood).
    const wet = this.waterLevel ? this.waterLevel() > DRUM.top - 8 : false;
    for (const o of this.barrels) {
      if (!o.lit || o.dead) continue;
      if (wet) { o.lit = false; this.emit('drumout', { x: o.x, y: o.y, z: DRUM.top }); continue; }
      if (o.fuse > 0) {
        o.fuse -= dt;
        // Nobody shot it: whoever it catches has themselves to blame.
        if (o.fuse <= 0) this.damageProp(o, 999, -1);
        continue;
      }
      if (this.over || !this.players.some((p) => this.drumNear(o, p))) { o.near = 0; continue; }
      o.near += dt;
      if (o.near < 1) continue;
      o.near -= 1;
      if (this.drumDice() < DRUM.odds) { o.fuse = DRUM.fuse; this.emit('drumgo', { x: o.x, y: o.y, z: DRUM.top }); }
      else this.emit('drumlick', { x: o.x, y: o.y, z: DRUM.top });
    }
  };

  RH.DRUM = DRUM;
})(globalThis.RH = globalThis.RH || {});
