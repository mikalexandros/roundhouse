// node tools/plumb-test.js  ->  checks the map where gravity turns over: the layout, the mirror, the clock.
'use strict';
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'extreme', 'smile']) require(`../src/${f}.js`);
const RH = globalThis.RH, layout = require('../layouts/plumb.json');
const arena = RH.buildArena(layout), G = arena.plumb, C = G.ceil, V = RH.gravity;
let checks = 0;
const failed = [];
const ok = (yes, what) => { checks++; if (!yes) failed.push(what); };
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-6);
const newGame = (o) => { const g = new RH.Game(arena, Object.assign({ seed: 5 }, o)); g.events.length = 0; return g; };
// A body put down at (x, y) on a plate, the match clock at t.
const put = (g, p, x, y, up, t) => {
  if (t !== undefined) { g.time = t; g.gravSync(); }
  Object.assign(p, { x, y, z: up ? C : 0, inv: up ? 1 : 0, vx: 0, vy: 0, vz: 0, ground: true, alive: true, hp: 100, invuln: 0, stance: 0, low: 0, aim: 0, pitch: 0, dashT: 0, dashCd: 0, bone: 0, flyT: 0 });
  Object.assign(p.input, { mx: 0, my: 0, aim: 0, pitch: 0, jump: false, dash: false, fire: false, ads: false });
};

// ---- the layout ----
{
  const g = newGame(), p = g.players[0], nav = new RH.Nav(arena);
  const seen = [0, 1].map((layer) => {
    nav.layer = layer;
    const grid = nav.grid(g), s = arena.spawns.find((q) => !!q.up === !!layer), out = new Uint8Array(grid.length), stack = [nav.nearest(grid, s.x, s.y)];
    out[stack[0]] = 1;
    while (stack.length) { const k = stack.pop(); for (const n of [k - 1, k + 1, k - nav.cols, k + nav.cols]) if (grid[n] && !out[n]) { out[n] = 1; stack.push(n); } }
    let free = 0, lost = 0;
    for (let k = 0; k < grid.length; k++) if (grid[k]) { free++; if (!out[k]) lost++; }
    ok(lost / free < 0.01, `${(100 * lost / free).toFixed(1)}% of plate ${layer} is sealed off`);
    return out;
  });
  for (const s of arena.spawns) {
    put(g, p, s.x, s.y, s.up);
    g.collide(p);
    ok(near(p.x, s.x) && near(p.y, s.y), `spawn ${s.x},${s.y} stands in something`);
    ok(seen[s.up ? 1 : 0][nav.index(s.x, s.y)], `spawn ${s.x},${s.y} is cut off`);
  }
  for (const k of g.pickups) {
    const h = k.up ? C - k.z : k.z;
    if (h < 10) { put(g, p, k.x, k.y, k.up); g.collide(p); ok(near(p.x, k.x) && near(p.y, k.y), `loot ${k.item} ${k.x},${k.y} lies in something`); ok(seen[k.up][nav.index(k.x, k.y)], `loot ${k.x},${k.y} is cut off`); }
    else ok(arena.statics.some((o) => near(k.up ? C - o.base : o.height, h) && RH.pointInPts(k.x, k.y, o.pts)), `high loot ${k.x},${k.y} has nothing under it`);
  }
  // Nothing that falls may come down on something, on either plate; no gap a body looks like fitting through but does not.
  const outline = (o) => { const pts = []; o.pts.forEach((a, i) => { const b = o.pts[(i + 1) % o.pts.length], n = Math.ceil(RH.hypot(b[0] - a[0], b[1] - a[1]) / 6); for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }); return pts; };
  const apart = (a, b) => { let d = Infinity; for (const q of outline(a)) d = Math.min(d, RH.pointInPts(q[0], q[1], b.pts) ? 0 : RH.closestOnPts(q[0], q[1], b.pts)[2]); return d; };
  for (const up of [0, 1]) {
    const own = arena.statics.filter((o) => (up ? C - o.height : o.base || 0) < 74), loose = g.loose, all = own.concat(loose);
    for (const w of loose) for (const c of G.columns) ok(RH.closestOnPts(c.x, c.y, w.pts)[2] > c.r + 4, 'a loose wall stands in a lift');
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (a.kind === 'kerb' && b.kind === 'kerb') continue;
      const d = apart(a, b);
      if (loose.includes(a) || loose.includes(b)) ok(d > 40, `loose wall ${Math.round(d)} from ${a.kind} at ${a.x},${a.y} (plate ${up})`);
      else ok(d < 5 || d > 40, `gap of ${Math.round(d)} between ${a.kind} ${a.x},${a.y} and ${b.kind} ${b.x},${b.y} (plate ${up})`);
    }
  }
}

// ---- the mirror: the same steps on both plates come to the same thing, turned over ----
{
  // On the slab with the map turned over, against the plateau before it: open floor by the hole, the same keys.
  const run = (up) => {
    const g = newGame({ gravity: true }), p = g.players[0], q = g.players[1], out = [];
    put(g, p, 150, 168, up, up ? 104 : 119); put(g, q, 900, up ? 0 : 20, up);
    if (up) q.x = 560, q.y = 60;
    const base = g.time, G0 = g.gravState().g;
    g.gravState = () => ({ g: G0, up: !!up, slam: false, warn: null, lean: null, split: null });
    g.upHere = g.upAbout = () => (up ? 1 : 0);
    for (let i = 0; i < 90; i++) {
      p.input.mx = i > 10 && i < 60 ? -0.6 : 0; p.input.my = 0; p.input.jump = i > 20 && i < 24; p.input.dash = i === 40; p.input.stance = i === 70;
      g.time = base; g.stepPlayer(p, 1 / 60);
      out.push([p.x, p.y, up ? C - p.z : p.z, p.ground, p.low]);
    }
    return out;
  };
  const a = run(0), b = run(1);
  let worst = 0;
  a.forEach((r, i) => { worst = Math.max(worst, Math.abs(r[0] - b[i][0]), Math.abs(r[1] - b[i][1]), Math.abs(r[2] - b[i][2])); });
  ok(worst < 1e-6, `the two plates move a body differently, by ${worst.toFixed(3)}`);
  // Hitboxes hang from the feet, and a shot at the head from across the slab hits it.
  const g = newGame(), p = g.players[0], q = g.players[1];
  put(g, p, 0, 180, 1, 106); put(g, q, 130, 180, 1);
  const box = g.hitboxes(q);
  ok(box.every((o) => o.az < C + 3 && o.az > C - 82), 'an upside-down body does not hang from its feet');
  const head = g.aimOffset(q, 'head');
  ok(head[2] < -55, 'its head is not down');
  const h = g.bodyHit(q, p.x, p.y, RH.eyeZ(p), q.x + head[0], q.y + head[1], q.z + head[2], 2);
  ok(h && h.head, 'a level shot at its head misses');
}

// ---- turning over ----
{
  const g = newGame(), p = g.players[0], q = g.players[1], T = V.TURN.at[0][0];
  put(g, p, 0, 200, 0, T - 0.1); put(g, q, 900, 300, 0);
  const mid = [];
  let hitBy = null;
  for (let i = 0; i < 60 * 4; i++) { g.step(1 / 60); mid.push(RH.midZ(p)); for (const e of g.events) if (e.type === 'death') hitBy = [e.id, e.weapon, e.by]; g.events.length = 0; }
  ok(p.alive && p.inv === 1 && near(p.z, C, 0.01) && p.ground, 'under the slab it does not land on the slab');
  let jump = 0;
  for (let i = 1; i < mid.length; i++) jump = Math.max(jump, Math.abs(mid[i] - mid[i - 1]));
  ok(jump < 16, `the body jumps ${jump.toFixed(1)} while turning over`);
  ok(hitBy && hitBy[0] === 1 && hitBy[1] === 'void' && hitBy[2] === 0, `out in the open it is not lost to the sky with the point to the other: ${hitBy}`);
  // The loose walls went along, clear of the floor, and come back.
  ok(g.loose.every((w) => near(w.height, C, 0.01)), 'the loose walls are not up on the slab');
  put(g, p, 0, 200, 1);
  while (g.time < V.TURN.at[0][1] + 3) g.step(1 / 60);
  ok(g.loose.every((w) => near(w.base, 0, 0.01)) && p.inv === 0 && near(p.z, 0, 0.01), 'nothing came back down');
}

// ---- a lift, the slam, the rail ----
{
  const g = newGame(), p = g.players[0], c = G.columns[0];
  put(g, p, c.x, c.y, 0, 5); put(g, g.players[1], 900, 300, 0);
  for (let i = 0; i < 180; i++) g.step(1 / 60);
  ok(p.inv === 1 && near(p.z, C, 0.01) && p.alive, 'the lift does not carry a body up');
  for (let i = 0; i < 200; i++) { p.input.mx = i < 60 ? 1 : 0; g.step(1 / 60); }
  ok(p.inv === 1 && near(p.z, C, 0.01) && RH.hypot(p.x - c.x, p.y - c.y) > c.r + 60, 'once up it cannot walk about on the slab');
  // Back in: it brings the body down, once.
  for (let i = 0; i < 260; i++) { p.input.mx = p.x > c.x + 5 && p.inv ? -1 : 0; g.step(1 / 60); }
  ok(p.inv === 0 && near(p.z, 0, 0.01), 'walking back into the lift does not bring the body down');
  p.input.mx = 0;
  const D = V.DROP.at[0];
  put(g, p, 0, 220, 0, D - 0.6); put(g, g.players[1], 300, 220, 0);
  for (let i = 0; i < 70; i++) { p.input.jump = i > 0 && i < 4; g.step(1 / 60); }
  ok(p.hp < 92 && p.alive, `jumping into the slam costs ${100 - p.hp}`);
  ok(g.players[1].hp === 100, 'the slam hurts someone who stood still');
  put(g, p, 1000, 0, 0, 5);
  for (let i = 0; i < 120; i++) { p.input.mx = 1; p.input.dash = i === 30; g.step(1 / 60); }
  ok(p.alive && p.z === 0, 'a dash slips through the rail');
}

// ---- walking into a lift, any way at all: over once, smoothly, and on across the other plate ----
{
  const c = G.columns[0], g = newGame(), p = g.players[0];
  put(g, g.players[1], 900, 300, 0);
  let runs = 0, flips = [], odd = 0, jerk = 0, out = 0, slow = 0, hurt = 0;
  for (const from of [0, 1]) for (let a = 0; a < 12; a++) for (const how of ['walk', 'dash', 'jump', 'skim', 'creep', 'dither']) {
    const an = (a / 12) * 6.2832, cx = Math.cos(an), cy = Math.sin(an);
    // Skimming: aimed past the middle, so it only cuts the edge.
    const off = how === 'skim' ? c.r - 10 : 0;
    put(g, p, c.x - cx * 150 - cy * off, c.y - cy * 150 + cx * off, from, 5);
    p.lift = 0; p.grip = from; p.hp = 100; p.dashCd = 0; g.events.length = 0;
    // Only from where there is room to start.
    const x0 = p.x, y0 = p.y; g.collide(p); if (RH.hypot(p.x - x0, p.y - y0) > 1 || !g.underSlab(x0, y0, 30)) continue;
    runs++;
    let n = 0, last = RH.midZ(p), t = 0, seen = 0, crossed = null;
    for (let i = 0; i < 200; i++) {
      const k = how === 'creep' ? 0.4 : how === 'dither' && i > 28 && p.lift === 1 ? Math.sign(Math.sin(i * 1.3)) : 1;
      const go = !crossed || i < crossed + 25;
      p.input.mx = go ? cx * k : 0; p.input.my = go ? cy * k : 0; p.input.dash = how === 'dash' && i === 8; p.input.jump = how === 'jump' && i > 8 && i < 14;
      g.step(1 / 60);
      for (const e of g.events) if (e.type === 'flip' && e.id === 0) n++;
      g.events.length = 0;
      const m = RH.midZ(p); if (!(p.lift === 0 && how === 'jump')) jerk = Math.max(jerk, Math.abs(m - last)); last = m;
      if (p.lift === 1) { t++; seen = 1; if (RH.hypot(p.x - c.x, p.y - c.y) > c.r) out++; } else if (seen && !crossed) crossed = i;
    }
    if (n > 1 || (how !== 'skim' && how !== 'creep' && how !== 'jump' && n !== 1)) flips.push(`${from}/${a}/${how}:${n}`);
    if (n === 1 && (p.inv === from || Math.abs(p.z - (from ? 0 : C)) > 0.01)) odd++;
    if (t > 60 * 1.8) slow++;
    if (p.hp < 100) hurt++;
  }
  ok(runs > 60, `only ${runs} ways into a lift could be tried`);
  ok(!flips.length, `turned over more than once or not at all: ${flips.slice(0, 6)}`);
  ok(!odd, `${odd} do not end up standing on the other plate`);
  ok(jerk < 12, `the ride jumps ${jerk.toFixed(1)} in one step`);
  ok(!out && !slow && !hurt, `out of the lift on the way ${out}, too slow ${slow}, hurt ${hurt}`);
  // Brought up against the pull: stays up when the map turns, comes down with everybody after; and over the edge it falls back.
  const T = V.TURN.at[0];
  put(g, p, 0, 200, 1, T[0] - 1); p.grip = 1; p.lift = 0; p.input.mx = p.input.my = 0; p.input.jump = p.input.dash = false;
  while (g.time < T[1] - 0.5) { g.step(1 / 60); if (p.inv !== 1) break; }
  ok(p.inv === 1 && !p.grip && p.alive, 'holding on to the slab goes wrong when the map turns');
  while (g.time < T[1] + 3) g.step(1 / 60);
  ok(p.inv === 0 && near(p.z, 0, 0.01), 'it does not come down after the turn');
  put(g, p, 0, 200, 1, 5); p.grip = 1; p.lift = 0; p.z = C + 90; g.step(1 / 60);
  ok(p.inv === 0 && !p.grip, 'over the edge of the slab it keeps falling up');
}
// ---- a guest rides just as the host has it ----
{
  const c = G.columns[0], host = newGame(), guest = newGame(), a = host.players[0], b = guest.players[0];
  for (const g of [host, guest]) { put(g, g.players[0], c.x + 140, c.y, 0, 60); put(g, g.players[1], 600, 0, 0); }
  let worst = 0, rode = 0;
  for (let i = 0; i < 60 * 8; i++) {
    const inp = { mx: Math.floor(i / 130) % 2 ? 1 : -1, my: Math.cos(i / 9) * 0.2, jump: i % 70 < 5, dash: i % 200 === 100 };
    Object.assign(a.input, inp); Object.assign(b.input, inp);
    host.step(1 / 60); guest.predictMove(b, 1 / 60, host.time);
    if (a.lift === 1) rode++;
    worst = Math.max(worst, Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
  }
  ok(rode > 60 && worst < 1e-6 && a.lift === b.lift && a.grip === b.grip, `on a lift the guest parts from the host by ${worst.toFixed(3)} (${rode} steps on it)`);
}

// ---- the same for everyone: the clock asked in any order, and a guest running ahead of the host ----
{
  const other = RH.buildArena(layout).plumb;
  for (const t of [230, 101.99, 103, 40, 180, 116.4, 153.7, 300]) for (let i = 0; i < G.loose.length; i++) ok(near(V.looseAt(G, i, t).z, V.looseAt(other, i, t).z, 1e-9), `loose wall ${i} depends on who asks at ${t}`);
  const host = newGame(), guest = newGame(), a = host.players[0], b = guest.players[0];
  for (const g of [host, guest]) { put(g, g.players[0], -60, 200, 0, 100.5); put(g, g.players[1], 600, 0, 0); }
  let worst = 0;
  for (let i = 0; i < 60 * 5; i++) {
    const inp = { mx: Math.sin(i / 11) * 0.7, my: Math.cos(i / 9) * 0.4, jump: i % 50 < 5, dash: i % 130 === 60 };
    Object.assign(a.input, inp); Object.assign(b.input, inp);
    host.step(1 / 60);
    guest.predictMove(b, 1 / 60, host.time);
    worst = Math.max(worst, Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
  }
  ok(worst < 1e-6 && a.inv === b.inv && a.alive, `the guest's own steps part from the host's by ${worst.toFixed(3)}`);
}

// ---- nobody is put where they are about to be lost ----
for (let t = 0; t < 320; t += 2.3) {
  const g = newGame();
  g.time = t; g.gravSync();
  for (const s of g.plumbSpawns()) for (let e = 0; e < 3; e += 0.5) ok(g.underSlab(s.x, s.y) || !g.upHere(s.x, s.y, undefined, t + e), `at ${t.toFixed(1)} a spawn at ${s.x},${s.y} goes up into the sky`);
}

console.log(`${checks} checks, ${failed.length} failed`);
for (const f of Array.from(new Set(failed)).slice(0, 40)) console.log('  FAIL', f);
process.exit(failed.length ? 1 : 0);
