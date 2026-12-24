// node tools/loot-test.js [map ...]: what lies about, where and when (src/rotation.js, src/places.js), on the rules alone.
'use strict';
globalThis.RH = {};
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme', 'net']) require(`../src/${f}.js`);
const RH = globalThis.RH, DT = 1 / 60, U = RH.LOOT_USE;
let n = 0, bad = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; if (bad < 40) console.log('  FAIL ' + what); } };
const MAPS = process.argv.length > 2 ? process.argv.slice(2) : ['roundhouse', 'beach', 'cinema', 'plumb', 'nimbus', 'base'];
const rank = (it) => RH.rarityOf(it).rank, tier = (it) => RH.ITEM_RARITY[it], plain = (it) => rank(it) <= 2, avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const { survey } = require('./survey.js');

for (const m of MAPS) {
  const layout = require(`../layouts/${m}.json`), A = RH.buildArena(layout), start = (seed, o) => new RH.Game(A, Object.assign({ seed, count: 2 }, o)), g0 = start(1), big = A.w > 5000;

  // ---------- the places ----------
  ok(!!A.places, `${m}: the survey does not belong to this layout; run node tools/survey.js`);
  if (!A.places) continue;
  const now = survey(m).places; ok(now.length === A.places.length && now.every((p, i) => p.x === A.places[i].x && p.y === A.places[i].y && p.view === A.places[i].view && p.risk === A.places[i].risk), `${m}: the survey is out of date; run node tools/survey.js`);
  const R = g0.rotation;
  for (const p of R.places) {
    ok(R.clear(p), `${m}: place ${p.x},${p.y} stands in something`);
    ok(p.away.length === A.spawns.length && p.away.every((d) => d > 0 && Number.isFinite(d)), `${m}: place ${p.x},${p.y} is cut off`);
    for (const q of R.places) if (q !== p) ok(R.apart(p, q) > (big ? 380 : 130), `${m}: places ${p.x},${p.y} and ${q.x},${q.y} are on top of each other`);
    for (const k of A.pickups) if (k.item === 'medkit' || k.item === 'knol') ok(R.near(p, k.x, k.y, k.up ? 1 : 0) > 60, `${m}: place ${p.x},${p.y} lies on the ${k.item}`);
  }
  // A side is worth as much as the other: what is near for one is near for the other from the copy.
  A.spawns.forEach((s, i) => { const t = A.spawns[i ^ 1]; ok(t.side !== s.side && Math.abs(Math.abs(t.x) - Math.abs(s.x)) < 1, `${m}: spawns ${i} and ${i ^ 1} are no pair`); });

  // ---------- openings and arsenals ----------
  const S = { size: [], kinds: {}, first: [], prize: [], same: [], n: R.plain.length };
  for (let s = 1; s <= 150; s++) {
    const g = start(s * 7919), h = start(s * 7919), r = g.rotation, a = r.arsenal;
    ok(JSON.stringify(g.pickups.map((k) => [k.x, k.y, k.item, k.v, k.timer])) === JSON.stringify(h.pickups.map((k) => [k.x, k.y, k.item, k.v, k.timer])), `${m}: same seed, other loot`);
    ok(new Set(a).size === a.length && a.length >= 9 && a.length <= 14, `${m}: an arsenal of ${a.length}`);
    for (const u of ['close', 'mid', 'far']) ok(a.some((it) => plain(it) && U[it][0] === u), `${m}: no plain gun for ${u}`);
    ok(!r.sky.length || a.includes('boots') || a.includes('jetpack'), `${m}: loot up high and no way up`);
    ok(!(A.vehicles || []).length || a.includes('launcher'), `${m}: tanks and no launcher`);
    ok(m !== 'plumb' || !a.includes('smile'), 'a Smile Dog on Plumb');
    S.size.push(a.length); for (const it of a) S.kinds[it] = (S.kinds[it] || 0) + 1;
    // The opening: every group its own place and all from the arsenal; a gun in reach of every spawn; a prize on its way.
    ok(new Set(r.plain.map((q) => q.place)).size === r.plain.length, `${m}: two things in one place`);
    ok(r.plain.every((q) => a.includes(q.item)), `${m}: the opening holds a stray`);
    // Nothing twice, as long as the arsenal has enough plain things to go round.
    const open = r.plain.map((q) => q.item); if (!big) ok(new Set(open).size >= open.length - 1, `${m}: opens with ${open}`); S.twice = (S.twice || 0) + (new Set(open).size < open.length);
    const there = r.plain.filter((q) => q.spots[0].active); ok(there.length >= 2 && there.every((q) => plain(q.item)), `${m}: opens with ${there.map((q) => q.item)}`);
    for (let i = 0; i < A.spawns.length; i++) S.first.push(Math.min(...there.map((q) => r.walk(q.place, i))) / RH.SPEED);
    const prize = r.plain.filter((q) => rank(q.item) >= 4); ok(prize.length === 1 && prize[0].spots[0].timer >= 10 && prize[0].spots[0].timer <= 16 && prize[0].place.risk >= 0.5, `${m}: ${prize.length} prizes`);
    // The next match takes other things where it can.
    const b = start(s * 7919 + 13, { before: a }).rotation.arsenal, c = start(s * 7919 + 13).rotation.arsenal; S.same.push([b, c].map((q) => q.filter((it) => rank(it) >= 3 && a.includes(it)).length));
    for (const k of g.pickups) ok(!k.loot || k.gone || (Number.isFinite(k.x + k.y + k.z) && !!RH.ITEM_RARITY[k.item]), `${m}: a broken spot`);
  }
  S.first.sort((a, b) => a - b); const p95 = S.first[Math.floor(S.first.length * 0.95)];
  ok(p95 < (big ? 14 : 5), `${m}: ${p95.toFixed(1)} s to the first gun for the unlucky`);
  for (const it in U) if (it !== 'smile' || m !== 'plumb') ok(S.kinds[it] > 15, `${m}: ${it} is hardly ever in it (${S.kinds[it] || 0} of 150)`);
  ok(avg(S.same.map((q) => q[0])) < avg(S.same.map((q) => q[1])) * 0.85, `${m}: the last match does not count`);

  // ---------- a match, with two bodies who walk about and take what they are near ----------
  const T = { tier: {}, early: {}, late: {}, draws: 0, strays: [], places: [], lying: [], fit: [], strongHome: [], plainHome: [], gap: [], moved: 0, pair: 0, side: [0, 0], kinds: [], near: 0 };
  for (let s = 1; s <= (big ? 12 : 24); s++) {
    const g = start(s * 104729), r = g.rotation, seen = new Set(), used = new Set(), rand = RH.rng(s * 17), next = r.next; let strongT = 0, since = 0, draws = 0;
    r.next = function (q) {
      const was = q.place, taken = q.left.every((x) => x <= 0); next.call(this, q); draws++;
      if (q.center) return;
      const it = q.item, t = T.tier; t[tier(it)] = (t[tier(it)] || 0) + 1; const e = r.heat() < 0.35 ? T.early : r.heat() > 0.65 ? T.late : null; if (e) e[tier(it)] = (e[tier(it)] || 0) + 1;
      ok(q.place !== was, `${m}: it stays where it was`); ok(q.stray || r.arsenal.includes(it), `${m}: ${it} is no part of this and no stray`); ok(!q.stray || !r.arsenal.includes(it), 'a stray from the arsenal'); if (q.stray) since++;
      ok(new Set(r.plain.map((o) => o.place)).size === r.plain.length, `${m}: two things in one place`); ok(r.strong() <= Math.max(1, r.most()) + 1, `${m}: ${r.strong()} strong things at once`);
      used.add(q.place.i); if (U[it][1] !== null) T.fit.push(Math.abs(U[it][1] - q.place.view)); (rank(it) >= 4 ? T.strongHome : plain(it) ? T.plainHome : []).push(q.place.risk);
      if (g.players.some((p) => p.alive && q.spots.some((k) => !k.gone && RH.hypot(p.x - k.x, p.y - k.y) < 200))) T.near++;
    };
    const at = [0, 1].map(() => null);
    for (let i = 0; i < 60 * 240; i++) {
      g.time += DT;
      g.players.forEach((p, id) => {
        // Off to something that lies there, at walking pace.
        if (!at[id] || !at[id].active || at[id].gone) { const l = g.pickups.filter((k) => k.active && !k.gone && k.loot); l.sort((a, b) => RH.hypot(a.x - p.x, a.y - p.y) - RH.hypot(b.x - p.x, b.y - p.y)); at[id] = l[Math.floor(rand() * Math.min(3, l.length))] || null; }
        const k = at[id]; if (!k) return; const d = RH.hypot(k.x - p.x, k.y - p.y), v = RH.SPEED * DT * 0.7;
        if (d > 30) { p.x += (k.x - p.x) / d * v; p.y += (k.y - p.y) / d * v; } else { seen.add(k.item); if (rank(k.item) >= 4) strongT = g.time; g.take(k, p); at[id] = null; }
      });
      g.stepWorld(DT);
      if (i % 30 === 0) {
        T.lying.push(g.pickups.filter((k) => k.loot && k.active && !k.gone).length);
        for (const q of r.groups) { const l = q.spots.filter((k) => k.active && !k.gone); if (l.length === 2) { T.pair++; if (l[0].item !== l[1].item || l[0].v !== l[1].v || Math.abs(Math.abs(l[0].x) - Math.abs(l[1].x)) > 0.1) ok(false, `${m}: a pair that does not match`); } for (const k of l) T.side[k.side]++; }
        if (r.strong()) strongT = g.time; T.gap.push(g.time - strongT);
      }
      g.events.length = g.noises.length = 0;
    }
    T.draws += draws; T.strays.push(since); T.places.push(used.size); T.kinds.push(seen.size);
  }
  const sum = Object.values(T.tier).reduce((a, b) => a + b, 0), share = (o, t) => (o[t] || 0) / Object.values(o).reduce((a, b) => a + b, 0), L = ['common', 'uncommon', 'rare', 'epic', 'legendary'], pc = (o) => L.map((t) => Math.round(100 * share(o, t))).join('/');
  // The ladder holds, give or take the dice; it leans over as a match goes on.
  for (let i = 1; i < 5; i++) ok(share(T.tier, L[i]) < share(T.tier, L[i - 1]) + 0.05, `${m}: more ${L[i]} than ${L[i - 1]}: ${pc(T.tier)}`);
  ok(share(T.late, 'epic') + share(T.late, 'legendary') > share(T.early, 'epic') + share(T.early, 'legendary'), `${m}: no stronger late (${pc(T.late)}) than early (${pc(T.early)})`);
  ok(avg(T.strays) > 0.6 && avg(T.strays) < 5 && T.strays.filter((x) => !x).length <= T.strays.length * 0.25, `${m}: ${avg(T.strays).toFixed(1)} strays a match`);
  ok(avg(T.places) > R.places.length * 0.7, `${m}: only ${avg(T.places).toFixed(1)} of ${R.places.length} places used`);
  ok(avg(T.fit) < 0.3, `${m}: guns lie ${avg(T.fit).toFixed(2)} off the distance they are for`); ok(avg(T.strongHome) > avg(T.plainHome) + 0.2, `${m}: strong things at ${avg(T.strongHome).toFixed(2)}, plain ones at ${avg(T.plainHome).toFixed(2)}`);
  ok(T.near < T.draws * 0.06, `${m}: ${T.near} of ${T.draws} turned up beside somebody`);
  T.gap.sort((a, b) => a - b); ok(T.gap[Math.floor(T.gap.length * 0.95)] < 60, `${m}: ${T.gap[Math.floor(T.gap.length * 0.95)].toFixed(0)} s with nothing strong`);
  console.log(`${m}: ${R.places.length} places, ${S.n} groups, arsenal ${avg(S.size).toFixed(1)}; first gun ${S.first[S.first.length >> 1].toFixed(1)} s (95% within ${p95.toFixed(1)}); ${(T.draws / T.strays.length).toFixed(0)} draws a match, ${pc(T.tier)}% (early ${pc(T.early)}, late ${pc(T.late)}), ${avg(T.strays).toFixed(1)} strays, ${avg(T.kinds).toFixed(1)} kinds, ${avg(T.places).toFixed(1)} places used; ${avg(T.lying).toFixed(1)} lying; off by ${avg(T.fit).toFixed(2)}; risk ${avg(T.plainHome).toFixed(2)} / ${avg(T.strongHome).toFixed(2)}; ${S.twice} of 150 open with a double; repeats ${avg(S.same.map((q) => q[0])).toFixed(1)} against ${avg(S.same.map((q) => q[1])).toFixed(1)}`);
}
// ---------- online, and in the flood ----------
{
  const A = RH.buildArena(require('../layouts/cinema.json')), g = new RH.Game(A, { seed: 21, count: 2 }), h = new RH.Game(A, { seed: 99, count: 2 }); h.guest = true;
  const q = g.rotation.plain[0], was = q.place;
  for (let i = 0; q.place === was && i < 9; i++) for (const k of q.spots) { if (!k.gone) { k.active = true; g.take(k, g.players[0]); } }
  ok(q.place !== was && q.spots.every((k) => !k.gone && !k.active && k.timer > 0), 'a thing used up on both sides comes back elsewhere');
  for (const k of q.spots) k.timer = 0.001; g.stepWorld(DT);
  const sent = () => RH.netApply(h, JSON.parse(JSON.stringify(RH.netPlain(RH.netSnapshot(g, []))))); sent();
  for (const k of q.spots) { const o = h.pickups.find((e) => e.id === k.id); ok(o && o.active && !o.gone && Math.abs(o.x - k.x) < 0.01 && Math.abs(o.y - k.y) < 0.01 && o.item === k.item && o.v === k.v, 'the guest sees it where it is now'); }
  g.time = 200; g.tideSync(); g.tideLoot(); const k = q.spots[0], z = k.z; g.rotation.next(q); ok(k.dry === undefined && k.z === q.place.z, 'it takes the height of its new place'); g.tideLoot(); ok(k.z >= q.place.z && Number.isFinite(z), 'and floats there');
  // Half a pair used up: that side's mark goes, the other copy stays for a while, then the thing moves on.
  const f = new RH.Game(A, { seed: 5, count: 2 }), e = f.rotation.plain[0]; f.players.forEach((p) => { p.x = p.y = 9000; }); e.left = [1, 1]; for (const s of e.spots) s.active = true; const at = e.place; f.take(e.spots[0], f.players[0]);
  ok(e.spots[0].gone && e.spots[1].active && e.place === at, 'the other copy is still there'); for (let i = 0; i < 60 * 17; i++) { f.time += DT; f.stepWorld(DT); } ok(e.place !== at, 'but not for ever');
}
console.log(`loot-test: ${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
