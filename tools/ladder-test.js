// Ladders and the missile launcher: node tools/ladder-test.js
// Climbs every ladder on the Army base up and back down, on the host and as an online guest works it out for itself,
// then sets up a launcher, launches early and follows the missile. Exits non-zero on a failure.
'use strict';
const path = require('path');
const S = (f) => require(path.join(__dirname, '../src', f + '.js'));
for (const f of ['geom', 'skeleton', 'rig', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'leader', 'leadermoves', 'groene', 'networld', 'net']) S(f);
const RH = globalThis.RH, DT = 1 / 60;
let checks = 0, fails = 0;
const check = (ok, what) => { checks++; if (!ok) { fails++; console.log('FAIL ' + what); } };
const layout = require('../layouts/base.json');
const make = (guest) => {
  const g = new RH.Game(RH.buildArena(layout), { seed: 5 });
  if (guest) g.guest = true;
  return g;
};
const wire = (g) => JSON.parse(JSON.stringify(RH.netSnapshot(g, [])));

const host = make(false), guest = make(true);
check(host.ladders.length > 0, 'the base has ladders');
const other = host.players[0], p = host.players[1], q = guest.players[1];
const stay = () => { other.x = -9000; other.y = 0; other.z = 0; other.invuln = 9; p.invuln = 9; };
let apart = 0;
// One step on both sides with the same controls; the guest only hears from the host at the start of a climb.
const step = (inp) => {
  for (const f of [p, q]) Object.assign(f.input, { mx: 0, my: 0, jump: false, stance: false, fire: false, ads: false, dash: false }, inp);
  stay(); host.events.length = 0;
  host.step(DT); guest.predictMove(q, DT);
  apart = Math.max(apart, RH.hypot(p.x - q.x, p.y - q.y), Math.abs(p.z - q.z));
};
host.ladders.forEach((L, i) => {
  const name = `${L.kind} ladder at ${L.x.toFixed(0)},${L.y.toFixed(0)}`, face = Math.atan2(-L.ny, -L.nx);
  const go = { mx: -L.nx, my: -L.ny, aim: face, pitch: 0 }, back = { mx: L.nx, my: L.ny, aim: face, pitch: 0 };
  const put = (z) => {
    Object.assign(p, { x: L.x + L.nx * 45, y: L.y + L.ny * 45, z, vx: 0, vy: 0, vz: 0, alive: true, hp: 100, veh: -1, ladder: -1, mantle: 0, ladderCd: 0, stance: 0, low: 0, goo: 0 });
    RH.netApply(guest, wire(host)); guest.predictFrom(q);
  };
  put(0);
  let on = 0, shot = p.shotAt;
  for (let n = 0; n < 900 && !(p.ladder < 0 && p.z >= L.top - 1); n++) { step(Object.assign({ fire: true }, go)); if (p.ladder === i) { on++; check(p.shotAt === shot, name + ': no shot from the rungs'); } else shot = p.shotAt; }
  check(on > 30, name + ': takes hold');
  check(p.ladder < 0 && Math.abs(p.z - L.top) < 2, `${name}: gets on top (z ${p.z.toFixed(0)} of ${L.top})`);
  for (let n = 0; n < 40; n++) step({ aim: face, pitch: 0 });
  check(p.ground && Math.abs(p.z - L.top) < 2, name + ': stands on top');
  // Off the edge onto the rungs, and down.
  for (let n = 0; n < 120 && p.ladder < 0; n++) step(back);
  check(p.ladder === i, name + ': back onto it from the top');
  for (let n = 0; n < 900 && p.ladder >= 0; n++) step(back);
  check(p.ladder < 0 && Math.abs(p.z) < 2, name + ': down to the floor');
  // Jumping off, and hands that melt let go.
  put(0);
  for (let n = 0; n < 60; n++) step(go);
  step({ aim: face, pitch: 0, jump: true });
  check(p.ladder < 0 && p.vz > 0, name + ': jumps off');
  put(0);
  for (let n = 0; n < 60; n++) step(go);
  check(p.ladder === i, name + ': on it again');
  p.goo = 3; q.goo = 3; step(go); step(go);
  check(p.ladder < 0, name + ': goo lets go');
  p.goo = q.goo = 0;
});
check(apart < 2, `the guest climbs where the host does (${apart.toFixed(2)} apart)`);

// The launcher: one click opens targeting, one more before it is up queues the launch, the lock leads the missile.
{
  const g = make(false), d = g.players[0], t = g.players[1], v = g.vehicles.find((o) => o.kind === 'tel'), seen = {};
  Object.assign(d, { x: v.x + 100, y: v.y, z: 0 });
  g.enterVehicle(d, v);
  check(d.veh === v.id, 'gets in');
  const spot = { x: v.x > 0 ? v.x - 3000 : v.x + 3000, y: v.y };
  const run = (inp, n) => {
    for (let i = 0; i < n; i++) {
      Object.assign(d.input, { mx: 0, my: 0, fire: false, ads: false }, inp);
      if (v.mode) { d.input.aim = Math.atan2(spot.y - v.y, spot.x - v.x); d.input.pitch = g.telPitchFor(RH.hypot(spot.x - v.x, spot.y - v.y)); }
      if (t.alive) Object.assign(t, { x: spot.x + 100, y: spot.y + 100, z: 0, vx: 0, vy: 0 });
      g.events.length = 0; g.step(DT);
      for (const e of g.events) seen[e.type] = (seen[e.type] || 0) + 1;
    }
  };
  run({}, 5); run({ fire: true }, 1); run({}, 5);
  check(v.mode === 1 && !seen.icbm, 'a click opens targeting and launches nothing');
  check(v.lock === t.id, 'locks on to the fighter by the reticle');
  run({ fire: true }, 1); run({}, 2);
  check(v.queued && !seen.icbm, 'an early click waits');
  run({}, 150);
  check(seen.icbm === 1, 'and launches once');
  const m = g.ord.find((o) => o.type === 'icbm');
  check(!!m && m.lock === t.id, 'the missile has the lock');
  run({}, 60 * 12);
  check(seen.icbmhit === 1, 'and comes down');
}
console.log(`ladder-test: ${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
