// Cloudhouse: walking on cloud. Everything there gives a little: a landing throws you back up, less each time, until you
// stand; crouch as you come down and it swallows the fall. A jump on the rebound takes some of the fall with it, so
// well-timed hops climb. Round wells in the floor are springs. Out past the last wall the floor goes on for ever, and a
// wind that grows with every step turns you round.
// All of it is part of a fighter's own movement (src/sim.js calls it there), so an online guest works out the same.
// On p: soft (how hard it last came down, 0 once it stands) and softT (time left to use that for a jump).
(function (RH) {
  'use strict';
  const P = RH.Game && RH.Game.prototype;
  if (!P) return;

  const SOFT = {
    least: 105,    // slower than this and the cloud just takes it
    give: 0.43,    // how much of the fall comes back
    most: 285,     // ...and never more than this
    window: 0.2,   // how long after touching down a jump still gets something extra
    lend: 0.24,    // how much of the fall that is
    top: 96,       // ...and the most it can be
    wind: 330,     // the edge wind at its hardest: a little faster than anyone runs
  };

  // Down on cloud: true when it throws the fighter up again (called by fall() with the feet on the floor).
  P.skyLand = function (p, floor) {
    const v = -p.vz, limp = p.stun > 0 || p.bone > 0 || p.goo > 0;
    if (v < SOFT.least || p.stance > 0 || p.low > 0.3 || limp) { p.soft = 0; return false; }
    p.z = floor;
    p.vz = Math.min(SOFT.most, v * SOFT.give);
    p.ground = false; p.soft = v; p.softT = SOFT.window;
    this.emit('soft', { x: p.x, y: p.y, z: floor, id: p.id, v });
    return true;
  };
  // What the last landing adds to a jump now.
  P.skyJump = function (p) {
    const k = p.softT > 0 && p.soft > 0 ? Math.min(SOFT.top, p.soft * SOFT.lend) : 0;
    p.soft = 0; p.softT = 0;
    return k;
  };

  P.wellAt = function (x, y) {
    for (const w of this.arena.sky.wells) if (RH.hypot(x - w.x, y - w.y) < w.r) return w;
    return null;
  };

  // Each step, before the walls have their say: the wind at the edge, and whatever the spirit does to the air.
  P.skyMove = function (p, dt) {
    p.softT = Math.max(0, (p.softT || 0) - dt);
    if (p.ground) p.soft = 0;
    const S = this.arena.sky, R = RH.PLAYER_R;
    const push = (v, half) => { const k = (Math.abs(v) - (half - R - S.wind)) / S.wind; return k > 0 ? -Math.sign(v) * SOFT.wind * Math.min(1, k) * Math.min(1, k) * dt : 0; };
    p.x += push(p.x, this.arena.w / 2); p.y += push(p.y, this.arena.h / 2);
    if (this.spiritAir) this.spiritAir(p, dt);
  };
  // ...and after them: standing in a spring.
  P.skySpring = function (p) {
    if (p.z > 7 || p.vz > 200 || !(p.ground || p.soft > 0)) return;
    const w = this.wellAt(p.x, p.y);
    if (!w) return;
    p.vz = w.v; p.ground = false; p.soft = 0; p.softT = 0; p.coyote = 0; p.jumpBuf = 0;
    this.emit('spring', { x: w.x, y: w.y, z: 0, id: p.id });
    this.noise(p.x, p.y, p.id, 420);
  };

  RH.SOFT = SOFT;
})(globalThis.RH = globalThis.RH || {});
