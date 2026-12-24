// node tools/drums-test.js: burning oil drums (src/drums.js) and the unicorn tank (src/vehicles.js), checked on the rules alone.
'use strict';
globalThis.RH = {};
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme', 'net']) require(`../src/${f}.js`);
const RH = globalThis.RH, DT = 1 / 60;
let n = 0, bad = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('  FAIL ' + what); } };
const near = (v, want, by, what) => ok(Math.abs(v - want) <= by, `${what}: ${v.toFixed(3)}, wanted ${want} +- ${by}`);
const arena = (m) => RH.buildArena(require(`../layouts/${m}.json`));
const maps = { roundhouse: arena('roundhouse'), beach: arena('beach'), base: arena('base'), cinema: arena('cinema') };
const start = (m, seed) => { const g = new RH.Game(maps[m], { seed, count: 2 }); g.start && g.start(); for (const p of g.players) { p.input = Object.assign({}, p.input); } return g; };

// How many burn, and that the same seed always gives the same ones.
let lit = 0, all = 0;
for (const m in maps) for (let s = 1; s <= 150; s++) {
  const a = start(m, s * 7919), b = start(m, s * 7919);
  a.barrels.forEach((o, i) => { all++; lit += o.lit ? 1 : 0; if (o.lit !== b.barrels[i].lit) ok(false, m + ': same seed, other drums'); });
}
near(lit / all, RH.DRUM.lit, 0.04, 'share of drums that burn');

// Someone stands beside one: 25% for each full second. Nobody near, or in a machine, or behind a wall: never.
const stand = (seed, dist, secs, each) => {
  const g = start('beach', seed), o = g.barrels[0], p = g.players[0], q = g.players[1];
  for (const b of g.barrels) b.lit = b === o;
  let a = 0;
  for (let i = 0; i < 64; i++) { a = i / 64 * Math.PI * 2; if (g.clear3(o.x, o.y, 52, o.x + Math.cos(a) * dist, o.y + Math.sin(a) * dist, 40)) break; }
  let went = -1;
  for (let i = 0; i < secs * 60; i++) {
    for (const k of [p, q]) { k.alive = true; k.hp = 100; k.z = 0; k.veh = -1; }
    p.x = o.x + Math.cos(a) * dist; p.y = o.y + Math.sin(a) * dist; q.x = o.x + 3000; q.y = o.y;
    if (each) each(p, i);
    g.events.length = 0; g.time += DT;
    g.stepDrums(DT);
    if (g.events.some((e) => e.type === 'drumgo')) { went = i * DT; break; }
  }
  return { g, o, p, went };
};
const T = 4000, gone = [0, 0, 0, 0];
for (let s = 1; s <= T; s++) { const w = stand(s * 104729, 70, 3.05).went; if (w >= 0) gone[Math.round(w)]++; }
near(gone[1] / T, 0.25, 0.025, 'goes in the first second');
near(gone[2] / T, 0.1875, 0.025, 'goes in the second second');
near(gone[3] / T, 0.1406, 0.025, 'goes in the third second');
let far = 0, brief = 0;
for (let s = 1; s <= 120; s++) {
  if (stand(s * 31, RH.DRUM.reach + 15, 20).went >= 0) far++;
  // In and out again within the second: no roll.
  if (stand(s * 37, 70, 20, (p, i) => { if (i % 60 > 50) p.x += 2000; }).went >= 0) brief++;
}
ok(far === 0, 'a drum went off with nobody close'); ok(brief === 0, 'a drum counted broken seconds');

// It really goes: the blast comes, it hurts, and the kill counts as their own doing.
{
  let r = null; for (let s = 1; !r || r.went < 0; s++) r = stand(s * 17, 60, 4);
  const { g, o, p } = r; p.hp = 30; p.invuln = 0; const s0 = g.players[1].score;
  let boom = false, dead = null;
  for (let i = 0; i < 60; i++) { g.step(DT); for (const e of g.events) { if (e.type === 'explosion') boom = true; if (e.type === 'death' && e.id === 0) dead = e; } g.events.length = 0; }
  ok(boom && o.dead, 'no explosion after the roll'); ok(dead && dead.self, 'the one beside it lived, or somebody got the credit'); ok(g.players[1].score === s0 + 1, 'the point does not go across');
}
// On the wire: a guest sees the same drums burning, and the same tank standing there.
{
  const g = start('base', 4242), h = start('base', 99);
  RH.netApply(h, JSON.parse(JSON.stringify(RH.netSnapshot(g, []))));
  ok(g.barrels.every((o, i) => !!o.lit === !!h.barrels[i].lit), 'other drums burn at the guest');
  ok(g.vehicles.every((v, i) => !!v.uni === !!h.vehicles[i].uni), 'another tank at the guest');
}

// The unicorn: 32% of the tanks that arrive, first ones and new ones, a little weaker, with its own names.
let uni = 0, tanks = 0;
for (let s = 1; s <= 700; s++) { const g = start('base', s * 6007); for (const v of g.vehicles) { if (v.kind !== 'tank') { ok(!v.uni, 'a unicorn ' + v.kind); continue; } for (let k = 0; k < 3; k++) { tanks++; uni += v.uni ? 1 : 0; g.resetVehicle(v); } } }
near(uni / tanks, 0.32, 0.025, 'share of unicorns');
for (const [a, b] of [['konfetti', 'shell'], ['sprinkle', 'mg']]) for (const k of ['dmg', 'vdmg', 'splash', 'vsplash', 'r']) if (RH.ORD[b][k]) { const q = RH.ORD[a][k] / RH.ORD[b][k]; ok(q < 1 && q > 0.8, `${a}.${k} is ${q.toFixed(2)} of the ${b}'s`); }
for (const want of [true, false]) {
  let g; for (let s = 1; ; s++) { g = start('base', s); if (g.vehicles.find((v) => v.kind === 'tank').uni === want) break; }
  const v = g.vehicles.find((q) => q.kind === 'tank'), p = g.players[0];
  p.alive = true; p.x = v.x; p.y = v.y; g.enterVehicle(p, v); p.input.fire = true; g.events.length = 0;
  let f = null; for (let i = 0; i < 60 && !f; i++) { g.stepVehicles(DT); f = g.events.find((e) => e.type === 'vfire'); }
  ok(f && f.weapon === (want ? 'konfetti' : 'shell') && g.ord.concat({ type: f.weapon }).some((o) => o.type === f.weapon), 'wrong shell out of the ' + (want ? 'unicorn' : 'tank'));
  ok(RH.vehLabelOf(v) === (want ? 'Unicorn tank' : 'Tank') && RH.VEH_NAMES[f.weapon], 'wrong name');
}
console.log(`${n} checks, ${bad} failed (${(lit / all * 100).toFixed(1)}% of drums burn, ${(uni / tanks * 100).toFixed(1)}% unicorns)`);
process.exit(bad ? 1 : 0);
