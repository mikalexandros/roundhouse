// node tools/smooth-test.js
// Things that once showed as a jolt or a hitch: spawns inside something solid, throws that jump in height, ways that
// are looked for in parts, and effects that read a field nobody ever set.
'use strict';
const fs = require('fs');
const path = require('path');
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme', 'net']) require(`../src/${f}.js`);
const RH = globalThis.RH, DT = 1 / 60;
let checks = 0, failed = 0;
const ok = (good, what) => { checks++; if (!good) { failed++; if (failed < 20) console.log('FAILED', what); } };
const quiet = { leader: false, hazards: false, tide: false, gravity: false, spirit: false };

for (const map of ['roundhouse', 'beach', 'base', 'cinema', 'plumb', 'nimbus']) {
  const arena = RH.buildArena(JSON.parse(fs.readFileSync(path.join(__dirname, `../layouts/${map}.json`), 'utf8')));
  const nav = new RH.Nav(arena);
  const make = (seed) => new RH.Game(arena, Object.assign({ seed, toWin: 9, count: 2 }, quiet));

  // Every spot to come in at: standing on it, a step of the match moves nobody.
  const all = make(1), spots = all.plumb ? all.plumbSpawns() : arena.spawns;
  for (const s of spots) {
    const g = make(2), p = g.players[0], q = g.players[1];
    const keep = arena.spawns;
    q.alive = false; q.respawn = Infinity;
    if (g.plumb) g.plumbSpawns = () => [s]; else arena.spawns = [s];
    g.spawn(p);
    arena.spawns = keep;
    const x = p.x, y = p.y, z = p.z;
    g.step(DT);
    ok(RH.hypot(p.x - x, p.y - y) < 1 && Math.abs(p.z - z) < 3, `${map}: spawn at ${s.x},${s.y} moves by ${(p.x - x).toFixed(0)},${(p.y - y).toFixed(0)},${(p.z - z).toFixed(0)}`);
  }

  // A throw from the ground and from high up: one unbroken arc.
  for (const up of [0, 90, 240]) {
    if (all.plumb && up) continue;
    const g = make(3), p = g.players[0];
    p.z += up;
    g.launch(p, 1);
    let was = p.z, most = 0;
    for (let i = 0; i < 400 && p.flyT > 0; i++) { g.stepPlayer(p, DT); most = Math.max(most, Math.abs(p.z - was)); was = p.z; }
    ok(p.flyT === 0 && most < 45, `${map}: throw from ${up} jumps ${most.toFixed(0)} in a step`);
    ok(Math.abs(p.x - p.fx1) + Math.abs(p.y - p.fy1) < 1, `${map}: throw comes down beside its mark`);
  }

  // A way looked for a part at a time is the way found at once.
  const g = make(4), a = spots[0], b = spots[spots.length - 1];
  const whole = nav.path(g, a.x, a.y, b.x, b.y), S = nav.seek(g, a.x, a.y, b.x, b.y, null, nav.desk());
  let parts = 1;
  while (!nav.search(S, 500)) parts++;
  ok(JSON.stringify(nav.route(S, a.x, a.y)) === JSON.stringify(whole), `${map}: the way in ${parts} parts differs`);
}

// The start of a throw reaches the guests.
{
  const arena = RH.buildArena(JSON.parse(fs.readFileSync(path.join(__dirname, '../layouts/roundhouse.json'), 'utf8')));
  const mk = () => new RH.Game(arena, Object.assign({ seed: 5, toWin: 9, count: 2 }, quiet)), g = mk(), h = mk();
  h.guest = true;
  g.players[0].z = 120;
  g.launch(g.players[0], 1);
  RH.netApply(h, RH.netPlain(RH.netSnapshot(g, [0, 0])));
  ok(h.players[0].fz0 === 120, 'the height of a throw is lost on the wire');
}

// src/fx.js needs a browser to run, so its text is read: Effects may only use fields it sets, methods it has, and
// what it can do without (this.x || ...).
{
  const src = fs.readFileSync(path.join(__dirname, '../src/fx.js'), 'utf8').replace(/\/\/.*$/gm, '');
  const from = src.search(/class Effects\b/), body = src.slice(from, src.indexOf('\n  }\n', from));
  ok(from > 0 && body.length > 10000, 'class Effects not found');
  const has = new Set([...body.matchAll(/this\.(\w+)\s*[-+|]*=(?!=)/g), ...body.matchAll(/this\.(\w+) \|\| /g), ...body.matchAll(/^    (?:get |set )?(\w+)\(/gm)].map((m) => m[1]));
  for (const k of new Set([...body.matchAll(/this\.(\w+)/g)].map((m) => m[1]))) ok(has.has(k), `Effects reads this.${k}, which nothing sets`);
}
console.log(`smooth-test: ${checks} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
