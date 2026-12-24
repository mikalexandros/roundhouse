// node tools/makes-test.js: the Beerput and the two makes of every regular gun (src/drek.js), checked on the rules alone.
'use strict';
globalThis.RH = {};
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme', 'net']) require(`../src/${f}.js`);
const RH = globalThis.RH, DT = 1 / 60, D = RH.DREK;
let n = 0, bad = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('  FAIL ' + what); } };
const near = (v, want, by, what) => ok(Math.abs(v - want) <= by, `${what}: ${Number(v).toFixed(3)}, wanted ${want} +- ${by}`);
const maps = {};
for (const m of ['roundhouse', 'beach', 'base', 'cinema', 'plumb', 'nimbus']) maps[m] = RH.buildArena(require(`../layouts/${m}.json`));
const start = (m, seed, o) => { const g = new RH.Game(maps[m], Object.assign({ seed, count: 2 }, o)); for (const p of g.players) p.input = Object.assign({}, p.input); return g; };

// ---------- what lies about ----------
{
  const c = {}, side = [0, 0]; let pairs = 0;
  for (const m in maps) for (let s = 1; s <= 120; s++) {
    const g = start(m, s * 7919), h = start(m, s * 7919);
    g.pickups.forEach((k, i) => { if (k.item !== h.pickups[i].item || k.v !== h.pickups[i].v) ok(false, 'same seed, other guns'); });
    side[g.players[0].pv]++;
    // Refills, and the two copies of a spot always alike while both lie there.
    for (let r = 0; r < 12; r++) {
      for (const k of g.pickups) if (k.loot && k.active && (r + k.id) % 2) g.take(k, g.players[0]);
      for (const k of g.pickups) k.timer = Math.min(k.timer, 0.001);
      g.stepWorld(DT);
      for (const q of g.rotation.groups) { const a = q.spots.filter((k) => k.active); if (a.length === 2) { pairs++; if (a[0].item !== a[1].item || a[0].v !== a[1].v) ok(false, 'a pair that does not match'); } }
      for (const k of g.pickups) if (k.loot) c[k.item + k.v] = (c[k.item + k.v] || 0) + 1;
    }
    g.events.length = 0;
  }
  const L = c.launcher0 + c.launcher1 + c.drek0;
  near(c.drek0 / L, D.odds, 0.03, 'share of launchers that are dirty'); near(c.launcher1 / L, 0.335, 0.03, 'share of the other launcher');
  for (const t of ['smg', 'ar', 'shotgun', 'rifle', 'revolver', 'burst', 'crossbow', 'mini']) near(c[t + 1] / (c[t + 0] + c[t + 1]), 0.5, 0.04, 'second make of the ' + t);
  near(side[1] / (side[0] + side[1]), 0.5, 0.06, 'second make of the sidearm'); ok(pairs > 5000, 'too few pairs seen');
}

// ---------- a range: one shoots, the other stands ----------
const range = (seed, d, m) => {
  const g = start(m || 'beach', seed || 3), [a, b] = g.players;
  // A clear lane.
  let at = null;
  for (let x = -900; x <= 900 && !at; x += 60) for (let y = -900; y <= 900 && !at; y += 60) for (let k = 0; k < 16 && !at; k++) {
    const an = k / 16 * 6.283, x2 = x + Math.cos(an) * d, y2 = y + Math.sin(an) * d;
    const free = (u, v) => { const q = { x: u, y: v, z: 0, veh: -1 }; g.collide(q); return RH.hypot(q.x - u, q.y - v) < 0.5; };
    if (free(x, y) && free(x2, y2) && [8, 60, 110].every((z) => g.clear3(x, y, z, x2, y2, z)) && g.floorUnder(x, y, 200) === 0 && g.floorUnder(x2, y2, 200) === 0) at = [x, y, x2, y2, an];
  }
  const hold = () => { for (const [p, i] of [[a, 0], [b, 2]]) { p.x = at[i]; p.y = at[i + 1]; p.z = 0; p.vx = p.vy = p.vz = 0; p.ground = true; p.invuln = 0; } a.input.aim = a.aim = at[4]; };
  g.pickups.length = 0; a.weapon = null; a.slots = [null, null]; hold();
  return { g, a, b, at, hold };
};
const give = (g, p, item, extra) => { g.pickups.push(Object.assign({ id: g.nextPickupId++, x: p.x, y: p.y, z: p.z, item, v: 0, active: true, timer: 0, dropped: true, ttl: 9, ammo: null }, extra)); g.stepPickups(p); };
// Pitch that lands it on the chest.
const pitchFor = (d) => { const w = RH.WEAPONS.drek, t = d / w.speed; return Math.atan2(0.5 * w.gravity * t * t - 12, d); };
const play = (r, secs, o) => {
  const { g, a, b, hold } = r, log = { shots: [], muck: [], prize: 0, dmg: 0 };
  for (let i = 0; i < secs * 60; i++) {
    hold(); if (!o.mortal) b.hp = 100; a.hp = 100;
    a.input.pitch = a.pitch = o.pitch(log.shots.length); a.input.fire = !!a.weapon && (o.fire ? o.fire(log) : true);
    g.step(DT);
    for (const e of g.events) { if (e.type === 'shot' && e.id === 0) log.shots.push(g.time); if (e.type === 'muck') log.muck.push([g.time, e.id, e.n]); if (e.type === 'drekprize') log.prize++; if (e.type === 'hit' && e.id === 1) log.dmg += e.dmg; }
    g.events.length = 0;
    if (o.each) o.each(log, g);
  }
  return log;
};
{
  const r = range(3, 300); give(r.g, r.a, 'drek');
  ok(r.a.weapon && r.a.weapon.type === 'drek' && r.a.weapon.ammo === 3, 'three globs to begin with');
  let top = 0, after = null;
  const log = play(r, 16, { pitch: () => pitchFor(300), each: (l, g) => { top = Math.max(top, r.b.muck); if (l.muck.length === 4 && after === null && r.b.muckT <= 0) after = g.time - l.muck[3][0]; } });
  ok(log.shots.length === 4, 'four shots when all three hit, got ' + log.shots.length); ok(log.prize === 1, 'one prize');
  for (let i = 1; i < log.shots.length; i++) near(log.shots[i] - log.shots[i - 1], 2.5, 0.05, 'seconds between shots');
  ok(log.muck.length === 4 && log.muck.every((m) => m[1] === 1), 'four hits, all on the other one');
  log.muck.forEach((m, i) => near(m[2], 0.26 * (i + 1), 0.001, 'covered after hit ' + (i + 1)));
  near(after, 4, 0.05, 'seconds until it has run off'); ok(r.b.muck === 0, 'and then it is all gone'); ok(!r.a.weapon && !r.a.slots[0], 'the empty one is dropped'); ok(r.a.muck === 0, 'the shooter stays clean');
}
for (const miss of [0, 1, 2]) {
  // One wide of the mark: three it is.
  const r = range(5, 300); give(r.g, r.a, 'drek');
  const log = play(r, 14, { pitch: (k) => (k === miss ? 0.9 : pitchFor(300)) });
  ok(log.shots.length === 3 && log.prize === 0, `missed number ${miss + 1}: ${log.shots.length} shots`); ok(log.muck.length === 2, 'two hits'); ok(!r.a.weapon, 'then it is empty and gone');
}
{
  // Alone: one hit is a quarter for four seconds.
  const r = range(7, 300); give(r.g, r.a, 'drek');
  let gone = null;
  const log = play(r, 7, { pitch: () => pitchFor(300), fire: (l) => l.shots.length < 1, each: (l, g) => { if (l.muck.length && gone === null && r.b.muckT <= 0) gone = g.time - l.muck[0][0]; } });
  near(gone, 4, 0.05, 'one hit lasts'); ok(log.dmg > 15 && log.dmg < 40, 'damage of one hit ' + log.dmg);
}
{
  // At the feet: spatter counts. Behind a wall it does not reach.
  const r = range(9, 300); give(r.g, r.a, 'drek');
  const log = play(r, 4, { pitch: () => pitchFor(300) - 0.2, fire: (l) => l.shots.length < 1 });
  ok(log.muck.length === 1 && log.dmg < 16, 'spatter dirties and hurts less: ' + log.dmg);
}
{
  // Somebody who cannot be hurt just now is no hit.
  const r = range(11, 300); give(r.g, r.a, 'drek'); const hold = r.hold; r.hold = () => { hold(); r.b.invuln = 1; };
  const log = play(r, 9, { pitch: () => pitchFor(300) }); ok(!log.muck.length && log.shots.length === 3, 'a protected one stays clean');
}
{
  // Topping up starts the count anew; dying washes it off.
  const r = range(13, 300); give(r.g, r.a, 'drek');
  play(r, 6, { pitch: () => pitchFor(300), fire: (l) => l.shots.length < 2 }); ok(r.a.weapon.hits === 2 && r.a.weapon.ammo === 1, 'two hits counted');
  give(r.g, r.a, 'drek'); ok(r.a.weapon.ammo === 3 && r.a.weapon.hits === 0, 'topped up: three, from the start');
  r.b.invuln = 0; r.g.muck(r.b, 0); r.g.hurt(r.b, 999, 0, 1, 0, 'pistol', false, null); r.g.spawn(r.b); ok(r.b.muck === 0 && r.b.muckT === 0, 'a new life starts clean');
}
// ---------- a make is only a look ----------
{
  const r = range(15, 300);
  give(r.g, r.a, 'smg', { v: 1 }); ok(r.a.weapon.v === 1 && RH.heldMake(r.a) === 'smg1' && RH.heldType(r.a) === 'smg', 'the make comes along when picked up');
  give(r.g, r.a, 'rifle'); r.a.active = 0; r.a.weapon = r.a.slots[0]; const old = r.a.weapon;
  r.g.pickups.length = 0; r.g.drop(r.a.x, r.a.y, old, 0); ok(r.g.pickups[0].v === 1, 'and when dropped');
  ok(!RH.WEAPONS.smg1, 'there are no rules of its own for a make');
}
// ---------- the wire ----------
{
  const r = range(17, 300); give(r.g, r.a, 'ar', { v: 1 }); r.g.muck(r.b, 0); r.g.players[0].pv = 1;
  give(r.g, r.b, 'drek'); r.g.pickups.push({ id: 999, x: 5000, y: 0, z: 0, item: 'shotgun', v: 1, active: true, timer: 0 });
  const h = start('beach', 17); h.guest = true; RH.netApply(h, JSON.parse(JSON.stringify(RH.netPlain(RH.netSnapshot(r.g, [])))));
  ok(h.players[0].weapon.v === 1 && h.players[0].pv === 1 && h.players[1].weapon.type === 'drek', 'guns arrive as they are'); near(h.players[1].muck, 0.26, 0.001, 'dirt arrives'); near(h.players[1].muckT, 4, 0.001, 'and its clock');
  ok(h.pickups.find((k) => k.id === 999).v === 1, 'so does what lies there');
  const t = h.players[1]; h.settle(t, 1, false); near(t.muckT, 3, 0.01, 'the clock runs on');
}
// ---------- bots with one ----------
{
  let shots = 0, hits = 0, prizes = 0, broke = 0;
  for (let s = 1; s <= 8; s++) for (const m of ['beach', 'plumb', 'roundhouse']) {
    const g = start(m, s * 131), nav = new RH.Nav(maps[m]), bots = [0, 1].map((i) => new RH.Bot(g, nav, i, 'hard', s * 7 + i));
    for (let i = 0; i < 60 * 60 && !g.over; i++) {
      for (const p of g.players) if (p.alive && !p.weapon && i % 60 === 0) give(g, p, 'drek');
      for (const b of bots) b.update(DT); g.step(DT);
      for (const e of g.events) { if (e.type === 'shot' && e.weapon === 'drek') shots++; if (e.type === 'muck' && e.from !== e.id) hits++; if (e.type === 'drekprize') prizes++; }
      g.events.length = 0;
      for (const p of g.players) { if (!Number.isFinite(p.x + p.muck) || p.muck > D.most || p.slots.some((w) => w && w.type === 'drek' && (w.ammo < 0 || w.ammo > 4))) broke++; }
    }
  }
  console.log(`bots: ${shots} globs, ${hits} hits, ${prizes} fourth shots`); ok(shots > 60 && hits > shots * 0.2, 'bots know how to use it'); ok(broke === 0, 'nothing breaks');
}
console.log(`makes-test: ${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
