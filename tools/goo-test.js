// Die Groene's lumps: node tools/goo-test.js
// Knocks lumps off goos all over every map and follows them: a lump lies on something, hangs on a wall that is there,
// crawls home along what is in between and not through it, and every one gets back. Exits non-zero on a failure.
'use strict';
const path = require('path');
const S = (f) => require(path.join(__dirname, '../src', f + '.js'));
for (const f of ['geom', 'skeleton', 'rig', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'boss', 'gravity', 'groene']) S(f);
const RH = globalThis.RH;
let checks = 0, fails = 0;
const said = [];
const check = (ok, what) => { checks++; if (!ok) { fails++; if (said.length < 20) said.push(what); } };

// (Plumb twice: also head down.)
for (const [map, inv] of [['roundhouse', 0], ['beach', 0], ['base', 0], ['cinema', 0], ['plumb', 0], ['plumb', 1]]) {
  const game = new RH.Game(RH.buildArena(require(`../layouts/${map}.json`)), { seed: 5 });
  game.noGravity = true;
  if (game.turntable) game.turntable.t = 1e9;
  const rand = RH.rng(11), p = game.players[1], W = game.arena.w / 2 - 60, H = game.arena.h / 2 - 60, DT = 1 / 60, C = inv ? game.plumb.ceil : 0, high = (z) => (inv ? C - z : z);
  const count = { made: 0, lay: 0, hung: 0, crawled: 0, climbed: 0, inside: 0, lost: 0 };
  // Whether a spot is well within something solid.
  const within = (x, y, h) => game.gooNear(x, y, x, y).some((o) => h > (o.base > 0 ? o.base : -Infinity) + 6 && h < o.height - 6 && (o.circle ? RH.hypot(x - o.x, y - o.y) < o.r - 3 : RH.pointInPts(x, y, o.pts) && [[4, 0], [-4, 0], [0, 4], [0, -4]].every(([a, b]) => RH.pointInPts(x + a, y + b, o.pts))));
  // (Either way up: a lift on Plumb can carry a lump to the other plate.)
  const on = (g) => { const h = g.inv ? game.plumb.ceil - g.z : g.z; return Math.abs(game.gooTop(g.x, g.y, h, g.inv) - h) < 1; };
  for (let n = 0; n < 40; n++) {
    const at = { x: (rand() * 2 - 1) * W, y: (rand() * 2 - 1) * H, z: C };
    if (game.solids().some((o) => o.kind !== 'plate' && RH.circleTouches(at.x, at.y, RH.PLAYER_R + 2, o)) || game.floorBelow(at.x, at.y) < 0 && !game.plumb || game.gooTop(at.x, at.y, 2, inv) !== 0) continue;
    game.players.forEach((q) => { q.alive = false; });
    Object.assign(p, at, { alive: true, hp: 100, goo: 0, gooWas: 0, vx: 0, vy: 0, inv, grip: inv });
    game.goos = [];
    game.gooify(p, 0, { goo: 5.5 }, 1, 0);
    for (let i = 0; i < 3; i++) game.gooSplash(p, 0, Math.cos(i * 2), Math.sin(i * 2), 40, 'ar', { x: p.x, y: p.y, z: p.z });
    count.made += game.goos.length;
    while (p.goo > 0) {
      p.goo = Math.max(0, p.goo - DT);
      game.events.length = 0;
      game.stepGoo(DT);
      for (const g of game.goos) {
        const what = `${map}${inv ? ' (head down)' : ''} lump at ${g.x.toFixed(0)},${g.y.toFixed(0)},${g.z.toFixed(0)}`;
        check([g.x, g.y, g.z, g.nx, g.ny].every(Number.isFinite), what + ' is nowhere');
        if (g.state === 1) { count.lay++; check(on(g), what + ' lies on nothing'); }
        else if (g.state === 3) { count.hung++; check(Math.abs(RH.hypot(g.nx, g.ny) - 1) < 0.01, what + ' hangs on no wall'); }
        else if (g.state === 2 && g.way[g.way.length - 1][5] > 0 && g.way.length > 2) {
          count.crawled++;
          if (g.nx || g.ny) count.climbed++;
          const bad = within(g.x, g.y, g.z);
          if (bad) count.inside++;
        }
      }
    }
    count.lost += game.goos.filter((g) => g.owner === p.id).length;
  }
  check(count.lost === 0, `${map}: ${count.lost} lumps never got home`);
  check(count.inside <= count.crawled * 0.01, `${map}: ${count.inside} of ${count.crawled} crawling steps were inside something`);
  check(count.hung > 0 && count.lay > 0, `${map}: nothing stuck`);
  // What a lump lies on is shot away: it comes down.
  const crate = !inv && game.crates.find((o) => !o.dead);
  if (crate) {
    const g = { id: 1e6, owner: -1, x: crate.x, y: crate.y, z: crate.height + 20, vx: 0, vy: 0, vz: 0, r: 12, state: 0, t: 0, tick: 9, inv: 0, nx: 0, ny: 0 };
    p.alive = false; game.goos = [g];
    for (let i = 0; i < 60; i++) game.stepGoo(DT);
    check(g.state === 1 && g.z > 20, `${map}: a lump fell through a crate`);
    crate.dead = true;
    for (let i = 0; i < 60; i++) game.stepGoo(DT);
    check(g.state === 1 && g.z < crate.height - 5, `${map}: a lump hung in the air where a crate was`);
  }
  console.log(map + (inv ? ' (head down)' : ''), JSON.stringify(count));
}
for (const s of said) console.log('  ' + s);
console.log(`goo-test: ${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
