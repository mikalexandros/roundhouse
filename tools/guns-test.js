// node tools/guns-test.js: the revolver, the burst rifle, the crossbow and the minigun (src/sim.js), checked on the rules alone.
'use strict';
globalThis.RH = {};
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme', 'net']) require(`../src/${f}.js`);
const RH = globalThis.RH, DT = 1 / 60, W = RH.WEAPONS;
let n = 0, bad = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('  FAIL ' + what); } };
const maps = {};
for (const m of ['roundhouse', 'beach', 'plumb']) maps[m] = RH.buildArena(require(`../layouts/${m}.json`));
const start = (m, seed) => { const g = new RH.Game(maps[m], { seed, count: 2 }); g.pickups.length = 0; for (const p of g.players) { p.input = Object.assign({}, p.input); p.invuln = 0; } return g; };
const give = (p, type) => { p.weapon = { type, ammo: W[type].ammo, mag: W[type].mag, v: 0 }; p.slots = [p.weapon, null]; p.active = 0; p.cool = 0; p.reload = 0; p.semiArmed = true; p.fireHeld = false; p.input.fire = false; };
// A clear lane of length d: [x, y, angle].
const lane = (g, d) => {
  for (let x = -900; x <= 900; x += 60) for (let y = -700; y <= 700; y += 60) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * 6.2832, free = (u, v) => { const q = { x: u, y: v, z: 0, veh: -1, inv: 0 }; g.collide(q); return RH.hypot(q.x - u, q.y - v) < 0.5 && g.floorUnder(u, v, 200) === 0; };
    let good = true;
    for (let t = -160; good && t <= d + 40; t += 25) good = free(x + Math.cos(a) * t, y + Math.sin(a) * t);
    if (good && [8, 60, 130].every((z) => g.clear3(x, y, z, x + Math.cos(a) * d, y + Math.sin(a) * d, z))) return [x, y, a];
  }
  throw new Error('no lane');
};
const place = (p, x, y, a) => { Object.assign(p, { x, y, z: 0, vx: 0, vy: 0, vz: 0, ground: true, stance: 0, low: 0, aim: a, pitch: 0, bloom: 0, punchP: 0, punchY: 0, ads: 0, hp: 100, dashT: 0 }); Object.assign(p.input, { aim: a, pitch: 0, mx: 0, my: 0, jump: false, dash: false, ads: false, stance: false }); };
const shots = (g, id, w) => { let k = 0; for (const e of g.events) if (e.type === 'shot' && e.id === id && e.weapon === w) k++; return k; };

// ---------- the table ----------
for (const t of ['revolver', 'burst', 'crossbow', 'mini']) {
  ok(RH.MADE.includes(t) && RH.baseMake(t + '1') === t, `${t} has two makes`);
  ok(!W[t + '1'], `${t}: a make has no rules of its own`);
}
ok(Math.ceil(100 / W.revolver.dmg) === 3 && W.revolver.dmg * (W.revolver.head + 1) >= 100 && W.revolver.dmg * W.revolver.head < 100, 'revolver: three to the body, or a head and one more, never one');
ok(Math.ceil(100 / W.burst.dmg) === 6 && W.burst.dmg * 3 * W.burst.head < 100, 'burst: two whole bursts, never one');
ok(W.crossbow.dmg < 100 && W.crossbow.dmg * W.crossbow.head >= 100, 'crossbow: only the head in one');

// ---------- one pull, one shot; one pull, three ----------
for (const [type, want] of [['revolver', 1], ['burst', 3], ['crossbow', 1]]) {
  const g = start('beach', 3), p = g.players[0], [x, y, a] = lane(g, 300); place(p, x, y, a); give(p, type);
  const mag = p.weapon.mag; let k = 0; const at = [];
  p.input.fire = true;
  for (let i = 0; i < 70; i++) { g.events.length = 0; g.step(DT); const s = shots(g, 0, type); if (s) at.push(g.time); k += s; }
  ok(k === want, `${type}: holding the trigger fires ${k}, wanted ${want}`);
  ok(p.weapon.mag === mag - want || type === 'crossbow', `${type}: ${mag - p.weapon.mag} rounds gone`);
  if (type === 'burst') ok(at[2] - at[0] < 0.14, `a burst takes ${(at[2] - at[0]).toFixed(3)} s`);
}
{
  // Clicking away: never faster than the rate, however fast the finger.
  for (const type of ['revolver', 'burst']) {
    const g = start('beach', 5), p = g.players[0], [x, y, a] = lane(g, 300); place(p, x, y, a); give(p, type); let k = 0;
    for (let i = 0; i < 180; i++) { g.events.length = 0; p.input.fire = i % 4 < 2; g.step(DT); p.x = x; p.y = y; k += shots(g, 0, type); }
    const most = type === 'burst' ? 3 * Math.ceil(3 / W.burst.rate) : W.revolver.mag;
    ok(k <= most && k >= most * 0.75, `${type}: ${k} shots in three seconds of clicking, at most ${most}`);
  }
  // A burst stops when the gun is put away, runs dry or its owner dies.
  const g = start('beach', 7), p = g.players[0], [x, y, a] = lane(g, 300);
  place(p, x, y, a); give(p, 'burst'); p.weapon.mag = 2; p.input.fire = true; let k = 0;
  for (let i = 0; i < 20; i++) { g.events.length = 0; g.step(DT); k += shots(g, 0, 'burst'); }
  ok(k === 2 && p.reload > 0, `two rounds left is a burst of two (${k}), then a reload`);
  place(p, x, y, a); give(p, 'burst'); p.input.fire = true; g.step(DT); p.input.fire = false; p.input.slot2 = true; k = 0;
  for (let i = 0; i < 20; i++) { g.events.length = 0; g.step(DT); k += g.events.filter((e) => e.type === 'shot').length; }
  ok(k === 0 && p.burstN === 0, `putting it away ends the burst (${k} more)`);
}

// ---------- the revolver's push ----------
{
  const g = start('beach', 9), p = g.players[0], q = g.players[1], [x, y, a] = lane(g, 300), back = (o) => -((o.x - x) * Math.cos(a) + (o.y - y) * Math.sin(a));
  const push = (o) => {
    place(p, x, y, a); place(q, x + 5000, y, 0); q.x = x + 200 * Math.sin(a) * 0; q.alive = false; q.respawn = 99; give(p, 'revolver'); p.kicks = 0; Object.assign(p, o);
    if (o.stance) { p.input.stance = false; } p.input.fire = true; g.step(DT); p.input.fire = false;
    let top = 0; const v = -(p.vx * Math.cos(a) + p.vy * Math.sin(a));
    for (let i = 0; i < 40; i++) { g.step(DT); top = Math.max(top, p.z); }
    return { d: back(p), v, top };
  };
  const stand = push({}), duck = push({ stance: 1, low: 1 }), lie = push({ stance: 2, low: 2 }), air = push({ z: 60, vz: 100, ground: false });
  ok(stand.d > 8 && stand.d < 60, `standing it moves you ${stand.d.toFixed(1)}`); ok(duck.d < stand.d * 0.75 && lie.d < duck.d * 0.5, `less crouched (${duck.d.toFixed(1)}), hardly at all lying down (${lie.d.toFixed(1)})`);
  ok(air.v > 230 && air.v < 300 && air.d > stand.d * 2.5, `in the air it throws you back at ${air.v.toFixed(0)}, ${air.d.toFixed(0)} far`);
  // Aimed behind you it helps you along, but never past a good sprint.
  place(p, x, y, a); give(p, 'revolver'); let most = 0;
  p.z = 60; p.ground = false; p.vz = 330; p.pitch = p.input.pitch = 0;
  for (let i = 0; i < 80; i++) { p.input.fire = i % 4 < 2; p.cool = 0; g.step(DT); most = Math.max(most, RH.hypot(p.vx, p.vy)); }
  ok(most < 405, `shot after shot tops out at ${most.toFixed(0)}`);
  // Straight down out of a jump: a hop, a smaller second one, and no climbing.
  const hop = (every) => {
    place(p, x, y, a); give(p, 'revolver'); p.weapon.mag = 6; p.kicks = 0; let top = 0;
    for (let i = 0; i < 160; i++) {
      p.input.jump = i < 3; p.input.pitch = -1.3; p.input.fire = every ? i > 18 && i % 4 < 2 : i === 24; p.weapon.mag = 6; if (every) p.cool = Math.min(p.cool, 0.45); g.step(DT); top = Math.max(top, p.z); if (i > 30 && p.ground) break;
    }
    p.input.jump = false; p.input.pitch = 0; return top;
  };
  const one = hop(false), all = hop(true);
  ok(one > 100 && one < 135, `a shot at the floor in a jump reaches ${one.toFixed(0)}`); ok(all < 165, `emptying it at the floor reaches ${all.toFixed(0)}`);
}
{
  // Upside down on Plumb it is the same push and the same hop, the other way up.
  const C = maps.plumb.plumb.ceil, run = (up) => {
    const g = start('plumb', 3), p = g.players[0]; g.players[1].alive = false; g.players[1].respawn = 99; place(p, 0, 200, 0); give(p, 'revolver');
    p.inv = up; p.grip = up; p.z = up ? C : 0; const out = [];
    for (let i = 0; i < 80; i++) { p.input.jump = i < 3; p.input.pitch = up ? 1.0 : -1.0; p.input.fire = i === 20 || i === 21; g.step(DT); out.push([p.x, up ? C - p.z : p.z]); }
    return out;
  };
  const A = run(0), B = run(1); let worst = 0; A.forEach((q, i) => { worst = Math.max(worst, Math.abs(q[0] - B[i][0]), Math.abs(q[1] - B[i][1])); });
  ok(worst < 1e-6 && Math.max(...A.map((q) => q[1])) > 85, `the two plates push differently, by ${worst.toFixed(3)}`);
}

// ---------- the bolt ----------
{
  const g = start('beach', 11), p = g.players[0], q = g.players[1], [x, y, a] = lane(g, 420); let far = 0;
  for (const d of [150, 400]) {
    place(p, x, y, a); q.alive = true; q.respawn = 0; q.invuln = 0; place(q, x + Math.cos(a) * d, y + Math.sin(a) * d, 0); give(p, 'crossbow');
    const w = W.crossbow, t = d / w.speed; p.pitch = p.input.pitch = Math.atan2(0.5 * w.gravity * t * t - 16, d); p.ads = 1; p.input.ads = true; p.input.fire = true;
    let heard = null; const noise = g.noise; g.noise = function (u, v, id, r) { if (id === 0 && heard === null) heard = r; return noise.apply(this, arguments); };
    for (let i = 0; i < 40; i++) g.step(DT); g.noise = noise; p.input.fire = false;
    ok(q.hp < 60 && q.alive, `the bolt at ${d} leaves ${q.hp}`); ok(heard !== null && heard < 300, `it is heard ${heard} away`); far++;
  }
  // Into a wall or the floor: it stays there.
  place(p, x, y, a); q.alive = false; q.respawn = 99; give(p, 'crossbow'); p.pitch = p.input.pitch = -0.5; p.input.ads = false; p.input.fire = true; g.events.length = 0; let stuck = null;
  for (let i = 0; i < 40; i++) { g.step(DT); for (const e of g.events) if (e.type === 'boltstick') stuck = e; }
  ok(stuck && stuck.keep && Math.abs(stuck.z) < 1 && stuck.dz < 0, 'a bolt in the floor stays in it'); ok(p.weapon.mag === 0 && p.reload > 0, 'and the string is drawn again');
}

// ---------- the minigun winds up ----------
{
  const w = W.mini, up = Math.round(w.spin * 60), fresh = (seed) => { const g = start('beach', seed), p = g.players[0]; place(p, ...lane(g, 400)); give(p, 'mini'); return [g, p]; };
  const run = (g, k) => { let s = 0; for (let i = 0; i < k; i++) { g.events.length = 0; g.step(DT); s += shots(g, 0, 'mini'); } return s; };
  let [g, p] = fresh(21); p.input.fire = true;
  ok(run(g, up - 2) === 0 && p.spin > 0.9, 'not a round before the barrels are up to speed');
  const s = run(g, 62); ok(Math.abs(s - 20) <= 1, `then twenty a second, not ${s}`); ok(p.weapon.mag === w.mag - s, 'one round a shot');
  p.input.fire = false; run(g, 20); ok(p.spin > 0.6 && p.spin < 0.8, 'they coast down slowly'); p.input.fire = true; ok(run(g, 20) > 0, 'and are back quickly');
  p.input.fire = false; ok(run(g, 90) === 0 && p.spin === 0, 'and stop in the end');
  // Held sights keep them turning without a shot.
  [g, p] = fresh(22); p.input.ads = true; ok(run(g, 60) === 0 && p.spin === 1, 'the sights wind it up'); p.input.fire = true; ok(run(g, 2) >= 1, 'then it fires at once');
  p.stun = 0.5; ok(run(g, 10) === 0 && p.spin < 1, 'stunned, it runs down');
  // Not while reloading, and not in the other hand.
  [g, p] = fresh(23); p.input.fire = true; run(g, 60); p.weapon.mag = 1; run(g, 8); ok(p.reload > 0, 'empty: a new box'); run(g, 90); ok(p.spin === 0, 'nothing turns during the reload');
  let dry = 0; while (p.reload > 0 && dry++ < 200) run(g, 1); ok(p.weapon.mag === w.mag && run(g, 60) > 0, 'and it goes on after');
  p.input.fire = false; p.slots[1] = { type: 'smg', ammo: 60, mag: 30, v: 0 }; p.input.slot2 = true; run(g, 2); p.input.slot2 = false; ok(p.weapon.type === 'smg' && p.spin === 0, 'put away, it stands still');
  // It weighs something, more with the barrels going round.
  const pace = (type, ads) => { const [h, q] = fresh(24); give(q, type); let v = 0; for (let i = 0; i < 45; i++) { Object.assign(q.input, { mx: -Math.cos(q.aim), my: -Math.sin(q.aim), fire: ads }); if (type === 'mini') q.spin = ads ? 1 : 0; h.step(DT); v = Math.max(v, RH.hypot(q.vx, q.vy)); } return v; };
  const free = pace('pistol'), held = pace('mini'), going = pace('mini', true);
  ok(held < free * 0.97 && held > free * 0.88, `carried: ${(held / free).toFixed(2)} of the pace`); ok(going < free * 0.7 && going > free * 0.5, `firing: ${(going / free).toFixed(2)} of it`);
  // Over the wire, and the guest's own guess at it.
  [g, p] = fresh(25); p.input.fire = true; run(g, 20);
  const h = start('beach', 25); h.guest = true; RH.netApply(h, JSON.parse(JSON.stringify(RH.netPlain(RH.netSnapshot(g, [])))));
  ok(Math.abs(h.players[0].spin - p.spin) < 0.01 && p.spin > 0.3, 'the others see how far it has wound up');
}

// ---------- the wire ----------
{
  const g = start('beach', 13), p = g.players[0]; give(p, 'crossbow'); p.weapon.v = 1; place(p, ...lane(g, 300)); p.input.fire = true; g.step(DT); g.step(DT);
  const h = start('beach', 13); h.guest = true; RH.netApply(h, JSON.parse(JSON.stringify(RH.netPlain(RH.netSnapshot(g, [])))));
  ok(h.players[0].weapon.type === 'crossbow' && h.players[0].weapon.v === 1 && h.projectiles.length === g.projectiles.length && h.projectiles[0].type === 'crossbow', 'the gun and its bolt arrive');
}

// ---------- in the rotation, and in a bot's hands ----------
{
  const seen = {}; for (const m in maps) for (let s = 1; s <= 40; s++) for (const k of new RH.Game(maps[m], { seed: s * 7919, count: 2 }).pickups) if (k.item) seen[k.item + (k.v || 0)] = 1;
  for (const t of ['revolver', 'burst', 'crossbow', 'mini']) ok(seen[t + '0'] && seen[t + '1'], `${t} lies about in both makes`);
  for (const type of ['revolver', 'burst', 'crossbow', 'mini']) {
    let fired = 0, hits = 0, broke = 0;
    for (let s = 1; s <= 3; s++) for (const m of ['beach', 'plumb', 'roundhouse']) {
      const g = start(m, s * 131), nav = new RH.Nav(maps[m]), bots = [0, 1].map((i) => new RH.Bot(g, nav, i, 'hard', s * 7 + i));
      for (let i = 0; i < 60 * 40 && !g.over; i++) {
        for (const p of g.players) if (p.alive && !p.weapon) { p.weapon = { type, ammo: W[type].ammo, mag: W[type].mag, v: 0 }; p.slots = [p.weapon, null]; p.active = 0; }
        for (const b of bots) b.update(DT); g.step(DT);
        for (const e of g.events) { if (e.type === 'shot' && e.weapon === type) fired++; if (e.type === 'hit' && e.weapon === type) hits++; }
        g.events.length = 0; for (const p of g.players) if (!Number.isFinite(p.x + p.y + p.z + p.vx)) broke++;
      }
    }
    console.log(`bots with a ${type}: ${fired} shots, ${hits} hits`); ok(fired > 50 && hits > fired * 0.15, `bots know how to use the ${type}`); ok(!broke, 'nothing breaks');
  }
}
console.log(`guns-test: ${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
