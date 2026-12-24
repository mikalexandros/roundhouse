// node tools/tp-test.js  ->  checks /tp (src/tp.js): set, go back, gravity, the turntable, the wire, the bots.
'use strict';
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme', 'net']) require(`../src/${f}.js`);
const RH = globalThis.RH, DT = 1 / 60, maps = {};
for (const m of ['roundhouse', 'beach', 'base', 'cinema', 'plumb', 'nimbus']) maps[m] = RH.buildArena(require(`../layouts/${m}.json`));
let n = 0, bad = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAILED', what); } };
const near = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 1 : e);
const game = (m, o) => { const g = new RH.Game(maps[m], Object.assign({ seed: 9 }, o)); g.events.length = 0; for (const p of g.players) p.invuln = 1e9; return g; };
const run = (g, t) => { for (let i = 0; i < Math.round(t / DT); i++) g.step(DT); };
const press = (g, p) => { p.input.tp = true; g.step(DT); p.input.tp = false; g.step(DT); };
const said = (g, type) => { const e = g.events.filter((q) => q.type === type); g.events.length = 0; return e; };
const put = (g, p, x, y, up, t) => {
  if (t !== undefined) { g.time = t; g.gravSync(); }
  Object.assign(p, { x, y, z: up ? g.plumb.ceil : 0, inv: up ? 1 : 0, vx: 0, vy: 0, vz: 0, ground: true, lift: 0, grip: 1 });
};

// ---- every map: from every spawn to every other one ----
for (const m in maps) {
  const g = game(m, { leader: false, hazards: false, tide: false, gravity: false }), p = g.players[0], S = maps[m].spawns;
  g.players[1].x = 1e6; g.players[1].alive = false; g.players[1].respawn = 1e9;
  S.forEach((a, i) => {
    const b = S[(i + 1) % S.length];
    p.tp = 3; p.tpCd = 0;
    put(g, p, a.x, a.y, !!a.up); if (g.arena.sky) p.z = g.floorUnder(a.x, a.y, 100); // some spawns lie on the terraces
    p.aim = p.input.aim = 1.1; p.pitch = p.input.pitch = 0.2;
    press(g, p);
    const at = { x: p.x, y: p.y, z: p.z };
    ok(!!g.tpOf(0) && p.tp === 3, `${m} ${i}: not put down`);
    put(g, p, b.x, b.y, !!b.up); if (g.arena.sky) p.z = g.floorUnder(b.x, b.y, 100);
    p.input.aim = -2;
    run(g, 0.6);
    const ep = p.ep | 0;
    press(g, p);
    ok(near(p.x, at.x) && near(p.y, at.y) && near(p.z, at.z) && p.inv === (a.up ? 1 : 0), `${m} ${i}: came back at ${p.x},${p.y},${p.z}, not ${at.x},${at.y},${at.z}`);
    ok(near(p.aim, 1.1, 0.01) && near(p.pitch, 0.2, 0.01), `${m} ${i}: faces another way`);
    ok(p.tp === 2 && !g.tpOf(0) && p.ep === ep + 1, `${m} ${i}: trips ${p.tp}`);
  });
}

// ---- the rules ----
{
  const g = game('roundhouse', { hazards: false }), p = g.players[0];
  press(g, p); ok(!g.tpOf(0) && !g.events.some((e) => /^tp/.test(e.type)), 'the button does nothing without one');
  g.pickups.push({ id: 900, x: p.x, y: p.y, z: 0, item: 'tp', active: true, timer: 0, dropped: true, ttl: 5 });
  const gun = p.slots.slice(); g.step(DT);
  ok(p.tp === 3 && p.slots[0] === gun[0] && p.slots[1] === gun[1], 'picked up without a gun slot');
  // Held down is one press.
  p.input.tp = true; run(g, 2); ok(!!g.tpOf(0) && p.tp === 3, 'held down it only sets'); p.input.tp = false; g.step(DT);
  g.events.length = 0; p.stun = 1; press(g, p); ok(said(g, 'tpno')[0].why === 'busy' && g.tpOf(0), 'not while stunned'); p.stun = 0;
  press(g, p); ok(p.tp === 2, 'one trip gone'); g.events.length = 0;
  press(g, p); ok(said(g, 'tpno')[0].why === 'wait' && !g.tpOf(0), 'a wait after a trip');
  run(g, 4.1); press(g, p); ok(!!g.tpOf(0), 'then again');
  p.invuln = 0; g.hurt(p, 999, 1, 1, 0, 'smg'); g.step(DT);
  ok(!p.alive && p.tp === 0 && !g.tpOf(0), 'lost when you die');
  // Used up after three.
  p.respawn = 0; run(g, 0.1); p.tp = 3; let trips = 0;
  for (let i = 0; i < 5; i++) { p.tpCd = 0; press(g, p); run(g, 0.6); if (g.tpOf(0)) { press(g, p); trips++; } }
  ok(trips === 3 && p.tp === 0, `${trips} trips`);
  // Put down in the air it falls to the floor.
  p.tp = 3; p.tpCd = 0; p.z = 200; p.ground = false; press(g, p); ok(g.tpOf(0).z > 150, 'starts where you are'); run(g, 2); ok(g.tpOf(0).z === g.floorUnder(p.x, p.y, 10), 'lies on the floor');
}

// ---- the turntable takes it along ----
{
  const g = game('roundhouse', { hazards: false }), p = g.players[0], q = g.players[1];
  put(g, p, 150, 0); put(g, q, 900, 600); p.tp = 3; p.input.aim = 0.3; press(g, p);
  const a0 = g.turntable.angle; put(g, p, -900, 500);
  g.turntable.t = 0.01; for (let i = 0; i < 900 && !(g.turntable.turns > 0 && g.turntable.state === 'idle'); i++) g.step(DT);
  const b = g.tpOf(0), d = g.turntable.to - a0;
  ok(Math.abs(d) > 0.1 && near(b.x, 150 * Math.cos(d), 3) && near(b.y, 150 * Math.sin(d), 3), `rides the table: ${b.x},${b.y} after ${d}`);
  press(g, p);
  press(g, p); ok(near(p.x, b.x, 6) && near(p.y, b.y, 6) && near(RH.wrapAngle(p.aim - 0.3 - d), 0, 0.01), 'and you come back on it, facing along with it');
}

// ---- Plumb: it remembers the gravity ----
{
  const C = maps.plumb.plumb.ceil;
  // Both ways: set on one plate, back to it from the other while down is the wrong way for it, and you stay there.
  for (const up of [0, 1]) {
    const g = game('plumb'), p = g.players[0]; put(g, g.players[1], 900, 20, 0); g.players[1].alive = false; g.players[1].respawn = 1e9;
    const T = up ? 104 : 90; // up: the map is turned over; else it is as usual
    put(g, p, 150, 168, up, T); p.tp = 3; press(g, p); ok(g.tpOf(0) && g.tpOf(0).up === up, `set on plate ${up}`);
    const at = [p.x, p.y];
    put(g, p, 300, 190, 1 - up, up ? 119 : 104); run(g, 0.7); ok(p.inv === 1 - up, 'on the other plate');
    ok(near(g.tpOf(0).z, up ? C : 0, 0.01), `it stays on its plate (${g.tpOf(0).z})`);
    press(g, p); ok(p.inv === up && p.grip === 1 && near(p.z, up ? C : 0) && near(p.x, at[0], 3) && near(p.y, at[1], 3), `back on plate ${up}: inv ${p.inv} grip ${p.grip} z ${p.z}`);
    run(g, 2); ok(p.alive && p.inv === up && p.ground && near(p.z, up ? C : 0), `and stays on it: inv ${p.inv} z ${p.z}`);
    p.input.jump = true; run(g, 0.1); p.input.jump = false; run(g, 3); ok(p.inv === up && p.ground, 'a jump lands on the same plate');
  }
  // Falling for good: the button saves you.
  const g = game('plumb', { gravity: false }), p = g.players[0]; put(g, p, 150, 168, 0); p.tp = 3; press(g, p);
  put(g, p, maps.plumb.plumb.low.x + 80, 0, 0); p.z = -60; p.ground = false; run(g, 0.55); ok(p.z < -100 && p.alive, `falls (${p.z})`);
  press(g, p); ok(p.alive && near(p.z, 0) && p.ground, 'saved from the drop'); run(g, 1); ok(p.alive && near(p.z, 0), 'and safe');
  put(g, p, maps.plumb.plumb.low.x + 80, 0, 0); p.z = -20; p.tpCd = 0; g.events.length = 0; press(g, p); ok(said(g, 'tpno')[0].why === 'floor' && !g.tpOf(0), 'not over nothing');
  // On a loose wall that falls away it stays with its own plate.
  const h = game('plumb'), w = maps.plumb.plumb.loose[0], q = h.players[0]; h.players[1].alive = false; h.players[1].respawn = 1e9;
  put(h, q, w.x, w.y, 0, 99); q.z = w.tall; q.tp = 3; press(h, q); ok(near(h.tpOf(0).z, w.tall, 0.1), 'lies on the wall');
  q.x = 150; q.y = 168; q.z = 0; run(h, 6); ok(near(h.tpOf(0).z, 0, 0.1), `comes down when the wall leaves (${h.tpOf(0) && h.tpOf(0).z})`);
}

// ---- something in the way ----
{
  const g = game('base', { leader: false }), p = g.players[0], v = g.vehicles.find((k) => k.kind === 'tank');
  const s = maps.base.spawns[0]; put(g, p, s.x, s.y); p.tp = 3; press(g, p); put(g, p, s.x + 600, s.y);
  v.x = s.x; v.y = s.y; run(g, 0.6); press(g, p);
  const c = Object.assign({}, p); g.collide(c); ok(near(c.x, p.x, 2) && near(c.y, p.y, 2), 'never inside a machine');
}

// ---- the wire ----
{
  const g = game('plumb', { gravity: false }), h = game('plumb', { gravity: false }), p = g.players[0]; put(g, p, 150, 168, 1); p.grip = 1; p.tp = 3; press(g, p);
  RH.netApply(h, JSON.parse(JSON.stringify(RH.netPlain(RH.netSnapshot(g, [0, 0])))));
  const b = h.tpOf(0); ok(b && b.up === 1 && near(b.x, 150, 0.1) && h.players[0].tp === 3 && !h.tpOf(1), 'a guest sees it');
  const i = {}; RH.unpackButtons(RH.packButtons({ tp: true }), i); ok(i.tp && !i.thumb && !i.storm, 'the button travels');
}

// ---- the bots ----
for (const m of ['roundhouse', 'plumb', 'cinema']) {
  let set = 0, back = 0, broke = 0;
  for (let s = 0; s < 3; s++) {
    const g = new RH.Game(maps[m], { seed: 40 + s, toWin: 99 }), nav = new RH.Nav(maps[m]), bots = [0, 1].map((i) => new RH.Bot(g, nav, i, 'hard', s * 7 + i));
    for (let i = 0; i < 60 * 60 && !g.over; i++) {
      for (const p of g.players) if (p.alive && !p.tp) p.tp = 3;
      for (const b of bots) b.update(DT); g.step(DT);
      for (const e of g.events) { if (e.type === 'tpset') set++; if (e.type === 'tpin') back++; }
      g.events.length = 0; for (const p of g.players) if (!Number.isFinite(p.x + p.y + p.z + p.aim)) broke++;
    }
  }
  console.log(`${m}: bots set ${set}, went back ${back}`); ok(set > 5 && back > 0 && !broke, `bots use it on ${m}`);
}
console.log(`tp-test: ${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
