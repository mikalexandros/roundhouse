// node tools/nimbus-test.js: the map in the clouds (src/sky.js) and the spirit over it (src/spirit.js), on the rules alone.
'use strict';
globalThis.RH = {};
for (const f of require('fs').readFileSync(__dirname + '/loot-test.js', 'utf8').match(/for \(const f of \[([^\]]+)\]/)[1].match(/\w+/g)) require(`../src/${f}.js`);
const RH = globalThis.RH, DT = 1 / 60, A = RH.buildArena(require('../layouts/nimbus.json')), nav = new RH.Nav(A), X = RH.spirit;
let n = 0, bad = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('  FAIL ' + what); } };
const game = (o) => { const g = new RH.Game(A, Object.assign({ seed: 77, count: 2, toWin: 99 }, o)); for (const p of g.players) p.invuln = 0; return g; };
const put = (g, p, x, y, z) => { p.x = x; p.y = y; p.z = z || 0; p.vx = p.vy = p.vz = 0; p.ground = true; p.soft = 0; };
const run = (g, secs, each) => { for (let i = 0; i < secs / DT; i++) { if (each) each(i * DT); g.step(DT); } };

// ---- the floor gives ----
{
  const g = game({ spirit: false }), p = g.players[0]; put(g, p, -40, 400); put(g, g.players[1], 1000, 0, 48);
  const tops = []; let up = false, top = 0;
  p.input.jump = true;
  run(g, 3, (t) => { if (t > 0.1) p.input.jump = false; if (p.vz > 0) { up = true; top = Math.max(top, p.z); } else if (up) { up = false; } if (p.ground || p.soft > 0) { if (top > 0.5 && p.vz >= 0 && p.z < 1) { tops.push(top); top = 0; } } });
  if (top > 0.5) tops.push(top);
  ok(Math.abs(tops[0] - 80) < 5, `a jump goes ${tops[0]} high`);
  ok(tops.length >= 2 && tops[1] > 8 && tops[1] < 25 && tops[1] < tops[0] / 3, `and bounces ${tops.slice(1).map((v) => v.toFixed(1))}`);
  ok(p.ground && p.z === 0 && p.vz === 0, 'and then stands');
  // Crouched, it does not.
  put(g, p, -40, 400, 90); p.ground = false; p.stance = 1; p.low = 1;
  let b = 0; g.events.length = 0; run(g, 1.2, () => { for (const e of g.events) if (e.type === 'soft') b++; g.events.length = 0; });
  ok(!b && p.ground, 'a crouch swallows the fall');
  p.stance = 0; p.low = 0;
  // Hops in time climb.
  put(g, p, -40, 400); let best = 0; p.input.jump = false;
  run(g, 6, () => { p.input.jump = p.ground || (p.vz < 0 && p.z < 12) || (p.soft > 0 && p.softT > 0.1); best = Math.max(best, p.z); });
  ok(best > 105 && best < 150, `in time they climb to ${best.toFixed(0)}`);
  p.input.jump = false;
  // The springs, and every islet can be reached from one.
  for (const w of A.sky.wells) { put(g, p, w.x, w.y, 0); let z = 0; run(g, 1.2, () => { z = Math.max(z, p.z); }); ok(z > 230, `spring at ${w.x},${w.y}: ${z.toFixed(0)}`); run(g, 1.5); }
  for (const o of A.statics.filter((q) => q.kind === 'islet')) {
    let can = false;
    for (const w of A.sky.wells) {
      if (RH.hypot(w.x - o.x, w.y - o.y) > 420) continue;
      put(g, p, w.x, w.y, 0);
      run(g, 2.2, () => { const d = RH.hypot(o.x - p.x, o.y - p.y); const go = p.z > o.height - 20 || d > o.r + 30 ? 1 : 0; p.input.mx = d > 20 ? (o.x - p.x) / d * go : 0; p.input.my = d > 20 ? (o.y - p.y) / d * go : 0; if (Math.abs(p.z - o.height) < 2 && d < o.r) can = true; });
      p.input.mx = p.input.my = 0;
    }
    ok(can, `islet ${o.x},${o.y} cannot be reached`);
  }
  // No edge, only wind.
  put(g, p, 1550, 420); p.input.mx = 1; run(g, 4); ok(p.x < A.w / 2 - RH.PLAYER_R - 2 && p.x > 1630, `held at ${p.x.toFixed(0)}`); p.input.mx = 0; run(g, 2); ok(p.x < 1675, 'and blown back');
}

// ---- a guest's steps land where the host's do ----
{
  const g = game({}), h = game({}), p = g.players[0]; g.time = h.time = 70;
  put(g, p, 60, 420); let off = 0;
  const S = g.spirit || (g.stepSpirit(DT), g.spirit); S.quiet = 1;
  for (let i = 0; i < 60 * 14; i++) {
    if (i === 60) g.spiritDo('gust', 0); if (i === 420) { S.stage = 4; g.spiritDo('rapture', 0); }
    p.input.mx = Math.sin(i / 40); p.input.my = Math.cos(i / 55); p.input.jump = i % 47 < 5;
    const at = g.time, s = JSON.parse(JSON.stringify(RH.netSnapshot ? RH.netSnapshot(g, []) : null) || 'null');
    if (!s) break;
    g.step(DT);
    RH.netApply(h, s); h.guest = true; Object.assign(h.players[0].input, p.input); h.predictMove(h.players[0], DT, at + DT);
    off = Math.max(off, RH.hypot(h.players[0].x - p.x, h.players[0].y - p.y), Math.abs(h.players[0].z - p.z));
  }
  ok(off < 1.5, `a guest steps ${off.toFixed(2)} aside`);
}

// ---- everything it does ends, hits, and can be got out of the way of ----
const KINDS = Object.keys(X.ACTS);
for (const k of KINDS) {
  const st = X.ACTS[k].from;
  for (const stage of st < 5 ? [st, 5] : [5]) {
    const g = game({ count: 3 }), p = g.players[0];
    g.time = X.STARTS[0] + 0.01; g.stepSpirit(DT); const S = g.spirit; S.quiet = 1; run(g, 4);
    S.stage = stage; S.hp = 1e9; g.time = 30;
    let hurt = 0; const seen = new Set();
    for (let r = 0; r < 4; r++) {
      put(g, p, -40 + 60 * r, 420 - 20 * r); put(g, g.players[1], -420, 30); put(g, g.players[2], 560, -430);
      for (const q of g.players) { q.alive = true; q.hp = 100; q.invuln = 0; q.respawn = 0; }
      const a = g.spiritDo(k, 0);
      ok(a.T > 0.5 && a.T < 14, `${k} ${stage}: lasts ${a.T}`);
      for (let t = 0; t < a.T + 1 + (k === 'motes' ? 8 : 0); t += DT) {
        g.step(DT);
        for (const e of g.events) { seen.add(e.type); if (e.type === 'hit' && String(e.weapon).startsWith('sp_')) hurt += e.dmg; }
        g.events.length = 0;
        if (![S.at.x, S.at.y, S.at.z].every(Number.isFinite) || S.at.z < 30 || S.at.z > 1000) { ok(false, `${k}: at ${S.at.x},${S.at.y},${S.at.z}`); break; }
      }
      ok(!S.acts.length && !S.motes.length, `${k} ${stage}: never ends`);
    }
    ok(k === 'mercy' ? !hurt && seen.has('spgift') : k === 'vapor' ? !hurt && seen.has('vapgone') : hurt > 0, `${k} ${stage}: ${hurt} damage to people who stand still`);
  }
}
// Cloud breath: everything they carry is gone, then the sidearm comes back; a halo keeps it; Easy never has it.
{
  const g = game({ count: 3 }), [p, h] = g.players;
  g.time = X.STARTS[2] + 0.01; g.stepSpirit(DT); const S = g.spirit; S.quiet = 1; run(g, 4); S.hp = 1e9; g.pickups.length = 0;
  for (const q of g.players) { q.alive = true; q.hp = 100; q.invuln = 9; q.slots = [{ type: 'ar', v: 0, ammo: 60, mag: 30 }, { type: 'knol', v: 0, ammo: 3, mag: 3 }]; q.weapon = q.slots[0]; q.active = 0; q.jet = 20; q.boost = 1; q.tp = 2; q.storm = 1; }
  S.grace = [h.id, g.time + 60]; g.spiritDo('vapor', 0);
  let gone = 0; for (let t = 0; t < 9 && !gone; t += DT) { g.pickups.length = 0; g.step(DT); if (g.events.some((e) => e.type === 'vapgone' && e.id === p.id)) gone = g.time; g.events.length = 0; }
  ok(gone && !p.slots[0] && !p.slots[1] && !p.weapon && !p.jet && !p.boost && !p.tp && !p.storm && RH.unarmed(p), 'vapor: something is left'); ok(h.weapon && h.slots[1], 'vapor: a halo keeps things');
  const was = p.bare; ok(was > 10, `vapor: sidearm back after ${was}`);
  for (let t = 0; t < was + 0.2; t += DT) { g.pickups.length = 0; p.alive = true; p.hp = 100; g.step(DT); g.events.length = 0; }
  ok(!RH.unarmed(p), 'vapor: the sidearm never comes back');
  ok(!RH.BOSS.of('spirit', 'easy').cloud[0], 'vapor: at Easy');
}
// The levels: the same twenty attacks at each, all of which end; a guest is where the host is; the numbers go up.
{
  const say = [];
  for (const lv of RH.BOSS.LIST) {
    const B = RH.BOSS.of('spirit', lv), g = game({ count: 3, boss: lv }), h = game({ count: 3, boss: lv }), p = g.players[0]; h.guest = true;
    g.time = 0; g.step(DT); ok(X.STARTS[0] === B.start && Math.abs(X.stage(B.full) - 5) < 1, `${lv}: clock`);
    g.time = B.start + 0.01; g.stepSpirit(DT); const S = g.spirit; S.quiet = 1; run(g, 4); S.stage = 5; let far = 0, hurt = 0;
    for (const k of KINDS) {
      S.hp = 1e9; put(g, p, -40, 420); put(g, g.players[1], -420, 30); put(g, g.players[2], 560, -430);
      for (const q of g.players) { q.alive = true; q.hp = 100; q.invuln = 0; q.respawn = 0; }
      if (g.xt) g.xt.next = 1e9;
      const a = g.spiritDo(k, 0), until = a.T / S.pace + 1 + (k === 'motes' ? 8 : 0);
      for (let t = 0, i = 0; t < until; t += DT, i++) {
        g.step(DT);
        for (const e of g.events) if (e.type === 'hit' && String(e.weapon).startsWith('sp_')) hurt += e.dmg;
        g.events.length = 0;
        if (i % 9 === 0) { RH.netApply(h, JSON.parse(JSON.stringify(RH.netSnapshot(g, [])))); h.time = g.time; h.spiritAdvance(0); far = Math.max(far, RH.hypot(S.at.x - h.spirit.at.x, S.at.y - h.spirit.at.y), Math.abs(S.at.z - h.spirit.at.z)); }
      }
      ok(!S.acts.length && !S.motes.length, `${lv}: ${k} never ends`);
    }
    ok(far < 1, `${lv}: a guest sees it ${far.toFixed(1)} away`); say.push(`${lv} ${Math.round(hurt)}`);
  }
  console.log('  all of it once, on three who stand still: ' + say.join(', '));
}
// The heart, the false ones and the bond.
{
  const g = game({}), p = g.players[0]; g.time = X.STARTS[0] + 0.01; g.stepSpirit(DT); const S = g.spirit; S.quiet = 1; run(g, 4); S.stage = 4; S.hp = X.TOUGH[4]; put(g, p, -40, 420); put(g, g.players[1], 1380, 60, 48);
  const at = (x, y, z) => g.spiritRay(p.x, p.y, 40, p.x + (x - p.x) * 1.2, p.y + (y - p.y) * 1.2, 40 + (z - 40) * 1.2);
  ok(!at(S.at.x, S.at.y, S.at.z).heart, 'its heart is shut while it does nothing');
  const a = g.spiritDo('mirror', 0); run(g, 1.6); ok(a.s.length === 2 && a.s.every((q) => q[3] === 1), 'two false ones');
  const m = at(S.at.x, S.at.y, S.at.z), hp = S.hp; ok(m && m.heart, 'its heart is open'); g.spiritHurt(m, 20, 0, 0, 0, 0); ok(S.hp === hp - 40 && p.dealt.head, 'and counts double');
  const f = a.s[0], q = at(f[0], f[1], f[2]); ok(q && q.glass === f, 'a false one can be hit'); g.spiritHurt(q, 5, 0, 0, 0, 0); ok(f[3] === 0 && S.hp === hp - 40, 'and is gone at once');
  let shots = 0; run(g, 4, () => { for (const e of g.events) if (e.type === 'splance') shots++; g.events.length = 0; }); ok(shots === 2, `${shots} of them fire`);
  const tied = (drive) => { put(g, p, -40, 520); p.hp = 100; p.alive = true; p.invuln = 0; let h = 0; const b = g.spiritDo('bond', 0); g.events.length = 0; run(g, b.T + 0.5, (t) => { p.input.my = drive && t > 0.95 ? 1 : 0; for (const e of g.events) if (e.type === 'hit' && e.id === 0) h += e.dmg; g.events.length = 0; }); p.input.my = 0; return h; };
  ok(tied(false) > 0, 'whoever stays in the bond is hit'); ok(!tied(true), 'whoever runs from it is not');
}
// Whoever moves as one should takes (next to) nothing.
{
  const g = game({}), p = g.players[0], q = g.players[1]; g.time = X.STARTS[0] + 0.01; g.stepSpirit(DT); const S = g.spirit; S.quiet = 1; run(g, 4); S.stage = 5; S.hp = 1e9; put(g, q, 1380, 60, 48);
  const free = (k, x, y, z, drive) => { put(g, p, x, y, z); p.hp = 100; p.alive = true; put(g, q, 1380, 60, 48); q.hp = 100; q.alive = true; const a = g.spiritDo(k, 0); if (k === 'halo') { a.p[0] = 0; a.p[1] = 0; } let h = 0; g.events.length = 0; for (let t = 0; t < a.T + 0.6; t += DT) { if (drive) drive(a, t); g.step(DT); for (const e of g.events) if (e.type === 'hit' && e.id === 0) h += e.dmg; g.events.length = 0; } Object.assign(p.input, { mx: 0, my: 0, jump: false }); return h; };
  ok(!free('halo', 0, 470, 0, (a, t) => { let j = false; for (let i = 0; i < a.p[2]; i++) { const r = (t - X.HALO.warn - i * X.HALO.every) * X.ACTS.halo.v, d = RH.hypot(p.x, p.y); if (r > 0 && d - r > 0 && d - r < 70) j = true; } p.input.jump = j; }), 'rings can be jumped');
  ok(!free('hand', -40, 470, 0, (a, t) => { p.input.mx = 0; p.input.my = t < 0.4 ? 0 : t < X.HAND.follow ? (p.y < 760 ? 1 : 0) : -1; }), 'the hand can be outrun'); p.input.my = 0;
  ok(free('hand', -40, 470, 0), 'whoever waits for the hand gets it');
  ok(!free('river', -40, 470, 0, (a, t) => { let d = 0, w = 0; for (let i = -6; i < 10; i++) { const r = X.riverAt(S, g.time, i * 90); if (!r || r[2] > p.z + 160) continue; const l = RH.hypot(p.x - r[0], p.y - r[1]); if (l < 210) { d += (p.x - r[0]) / l * (210 - l); w += (p.y - r[1]) / l * (210 - l); } } const l = Math.hypot(d, w); p.input.mx = l > 5 ? d / l : 0; p.input.my = l > 5 ? w / l : 0; }), 'the river can be dodged'); p.input.mx = p.input.my = 0;
  ok(!free('halo', -1430, 0, 48), 'the terrace is above the rings');
  ok(!free('nova', -640, -205, 0, (a, t) => { if (t < 0.05) { let b = null; for (let r = 0; r < 420 && !b; r += 20) for (let i = 0; i < 24; i++) { const w = i / 24 * RH.TAU, x = -640 + Math.cos(w) * r, y = -205 + Math.sin(w) * r; if (!g.clear3(0, 0, 440, x, y, 64) && !g.clear3(0, 0, 440, x, y, 38) && !A.statics.some((o) => RH.circleTouches(x, y, 20, o) && !(o.base > 70))) { b = [x, y]; break; } } if (b) put(g, p, b[0], b[1]); } }), 'cover hides from the dawn');
}
// Shot at: it scatters, gives, spares whoever did it, and comes back. Its wisps can be shot too.
{
  const g = game({}), p = g.players[0]; g.time = 30; g.stepSpirit(DT); const S = g.spirit; S.quiet = 1; run(g, 5); put(g, p, S.at.x - 200, S.at.y);
  let gone = 0, heal = 0, back = 0; p.hp = 40;
  run(g, 14, () => {
    const dz = S.at.z - RH.eyeZ(p), dx = S.at.x - p.x, dy = S.at.y - p.y;
    p.input.aim = Math.atan2(dy, dx); p.input.pitch = Math.atan2(dz, RH.hypot(dx, dy)); p.input.fire = g.time > S.gone; p.pistolMag = 9;
    for (const e of g.events) { if (e.type === 'spscatter') gone++; if (e.type === 'spheal') heal++; if (e.type === 'spback') back++; } g.events.length = 0;
    if (S.gifts.length && g.time - S.gifts[0].t0 > S.gifts[0].T) { p.x = S.gifts[0].x; p.y = S.gifts[0].y; p.z = S.gifts[0].z; }
  });
  ok(gone >= 1, 'shots scatter it'); ok(heal >= 1 && p.hp > 40, 'its feathers heal'); ok(back >= 1, 'it comes back'); ok(S.grace[0] === 0, 'whoever did it wears the halo');
  S.grace = [-1, 0]; S.motes.push({ id: 999, x: 0, y: 500, z: 100, vx: 0, vy: 0, vz: 0, to: 0, die: 1e9 });
  const h = g.spiritRay(-200, 500, 100, 200, 500, 100, 3); ok(h && h.mote, 'a wisp is hit'); g.spiritHurt(h, 5, 0, 0, 0, 0); ok(!S.motes.length, 'and goes out');
}
// Off is off, and it is nowhere else.
{ const g = game({ spirit: false }); g.time = 60; run(g, 1); ok(!g.spirit, 'off'); }

// ---- whole matches: bots under it, the wire, the stages ----
const did = {}, kills = {}; let dmg = 0, shots = 0, falls = 0;
for (let m = 0; m < 6; m++) {
  const g = new RH.Game(A, { seed: 300 + m * 7, count: 2 + (m % 3), toWin: 99 }), bots = g.players.map((p) => new RH.Bot(g, nav, p.id, ['easy', 'normal', 'hard'][m % 3], m * 5 + p.id)), h = new RH.Game(A, { seed: 1, count: g.players.length, toWin: 99 });
  h.guest = true; let top = 0, wire = 0, wide = 0; const stuck = g.players.map((p) => [0, p.x, p.y]); let still = 0;
  for (let i = 0; i < 270 * 60; i++) {
    for (const b of bots) b.update(DT);
    g.step(DT);
    for (const e of g.events) { if (e.type === 'spact') did[e.k] = (did[e.k] || 0) + 1; if (e.type === 'death') { kills[e.weapon] = (kills[e.weapon] || 0) + 1; } if (e.type === 'hit' && String(e.weapon).startsWith('sp_')) dmg += e.dmg; if (e.type === 'spscatter') falls++; if (e.type === 'sphurt') shots++; }
    g.events.length = 0;
    if (i % 300 === 0) g.players.forEach((p, k) => { if (p.alive && RH.hypot(p.x - stuck[k][1], p.y - stuck[k][2]) < 30) still++; stuck[k][1] = p.x; stuck[k][2] = p.y; });
    if (i % 90 === 0 && g.spirit && g.spirit.stage) {
      const s = JSON.stringify(RH.netSnapshot(g, [])); RH.netApply(h, JSON.parse(s)); wire = Math.max(wire, JSON.stringify(JSON.parse(s).sp).length); wide = Math.max(wide, s.length);
      h.time = g.time; const a = g.spirit, b = h.spirit; h.spiritAdvance(0);
      ok(a.stage === b.stage && a.acts.length === b.acts.length && RH.hypot(a.at.x - b.at.x, a.at.y - b.at.y) < 1 && Math.abs(a.at.z - b.at.z) < 1, `guest sees it elsewhere at ${g.time.toFixed(1)}: ${a.stage},${b.stage} ${a.acts.map((q) => q.k)} ${b.acts.length} ${a.mo.slice(0, 3)} ${JSON.stringify(a.at)} ${JSON.stringify(b.at)}`);
      top = Math.max(top, a.stage);
    }
  }
  ok(top === 5, `match ${m}: stage ${top}`); ok(wire < 6000, `spirit on the wire: ${wire}`); ok(still < 12, `match ${m}: ${still} bots stood still`);
}
for (const k of KINDS) ok(did[k] > 0, `never does ${k}`);
const by = Object.keys(kills).filter((k) => k.startsWith('sp_')).reduce((a, k) => a + kills[k], 0), all = Object.values(kills).reduce((a, b) => a + b, 0);
console.log(`  6 matches: ${all} deaths, ${by} by the spirit, ${Math.round(dmg)} damage; hit ${shots} times, scattered ${falls}`);
console.log('  did ' + Object.entries(did).map(([k, v]) => `${k} ${v}`).join(', '));
console.log(`${n - bad} of ${n} right`);
process.exit(bad ? 1 : 0);
