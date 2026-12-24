// node tools/survey.js [map ...]  ->  src/places.js
// Walks every map and writes down where loot may lie: the places themselves, and what each of them is like. The loot
// rotation (src/rotation.js) reads that to put a gun where it makes sense. Run it again after changing a layout;
// tools/loot-test.js fails when the list no longer fits the map.
//
// A place is somewhere you can walk to, stand on level ground and see something from, with cover close by, clear of
// spawns, medkits, the Knol, rails, vents, parked machines, and wherever a map drops something heavy. The spots drawn by
// hand in the layout are always among them. Every place has its copy on the other side; one on the seam of a mirrored map
// is its own copy, and equally far for everybody.
//   view: 0 a cupboard, 1 the longest sight on the map
//   risk: 0 beside a spawn and out of the way, 1 far from every spawn, as near for one side as for the other, in full view
//   away: how far a walk from each spawn, in the order of arena.spawns, in tens
'use strict';
const fs = require('fs'), path = require('path');
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'leader', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme']) require(`../src/${f}.js`);
const RH = globalThis.RH;

// How many places a side gets (on each plate, for Plumb), how far apart, how far sight counts, and what to stay clear of.
const MAPS = {
  roundhouse: { want: [12], gap: 225, far: 1300 },
  beach: { want: [11], gap: 225, far: 1300 },
  cinema: { want: [17], gap: 270, far: 1600, no: (x, y) => Math.abs(x) < 150 && y < 560 }, // the ferry comes through there
  plumb: { want: [11, 6], gap: 235, far: 1500 },
  nimbus: { want: [18], gap: 290, far: 2050, no: (x, y) => RH.hypot(x, y) < 410 },          // under the spirit's own place
  base: { want: [22], gap: 780, far: 3600, no: (x, y) => RH.hypot(x, y) < 700 },          // the Leader's square
};
const OUT = path.join(__dirname, '..', 'src', 'places.js');

function survey(name) {
  const S = MAPS[name], arena = RH.buildArena(require(`../layouts/${name}.json`)), nav = new RH.Nav(arena), game = new RH.Game(arena, { seed: 1 });
  const mirror = arena.symmetry === 'mirror', C = arena.plumb ? arena.plumb.ceil : 0, big = arena.w > 5000;
  const twin = (q) => (mirror ? [-q.x, q.y] : [-q.x, -q.y]), solids = arena.statics.concat(arena.crates, arena.barrels, arena.shots || []);
  const tracks = []; for (const t of arena.tracks) { tracks.push([t.x1, t.y1, t.x2, t.y2]); tracks.push(mirror ? [-t.x1, t.y1, -t.x2, t.y2] : [-t.x1, -t.y1, -t.x2, -t.y2]); }
  const lineD = (x, y, [a, b, c, d]) => { const u = RH.clamp(((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1); return RH.hypot(x - a - (c - a) * u, y - b - (d - b) * u); };
  const hz = game.hz || {}, traps = (hz.vents || []).concat((hz.hooks || []).map((h) => ({ x: h.ax, y: h.ay }))), loose = arena.plumb ? game.loose || [] : [];
  // Paving that lies higher than the mark on the ground (the army base), and the sea with its wash (the beach).
  const paved = []; if (big) RH.eachCopy(arena.layout, arena.floors, (f) => paved.push(f));
  const onPaving = (x, y) => paved.some((f) => { const a = f.a || 0, c = Math.cos(a), s = Math.sin(a), dx = x - f.x, dy = y - f.y; return Math.abs(dx * c + dy * s) < f.w / 2 + 50 && Math.abs(dy * c - dx * s) < f.h / 2 + 50; });
  const shore = arena.layout.beach ? (arena.layout.beach.shore || arena.h / 2 - 150) - 90 : Infinity;
  const layers = arena.plumb ? [0, 1] : [0], out = [];
  // Walking distance from (x, y) to every cell of a plate, for a crowd of starts at once.
  const walk = (grid, starts) => {
    const D = new Float32Array(nav.size).fill(Infinity), from = new Int32Array(nav.size).fill(-1), F = nav.floor, order = [];
    nav.heapN = 0;
    for (const [x, y] of starts) { const k = nav.nearest(grid, x, y); if (k >= 0) { D[k] = 0; nav.push(k, 0); } }
    while (nav.heapN) {
      const f = nav.heapF[0], k = nav.pop(); if (f > D[k] + 0.01) continue;
      order.push(k); const i = k % nav.cols, j = (k - i) / nav.cols;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nav.cols || b >= nav.rows) continue;
        const n = b * nav.cols + a; if (!grid[n] || (di && dj && !(grid[j * nav.cols + a] && grid[b * nav.cols + i]))) continue;
        if (F && F[n] - F[k] > 13) continue;
        const d = D[k] + (di && dj ? 1.4142 : 1) * nav.cell; if (d < D[n] - 0.01) { D[n] = d; from[n] = k; nav.push(n, d); }
      }
    }
    return { D, from };
  };
  for (const up of layers) {
    nav.layer = up; const grid = nav.grid(game), eye = up ? C - RH.EYE : RH.EYE;
    const spawns = arena.spawns, onIt = (s) => (s.up ? 1 : 0) === up;
    // From the other plate you come by the nearest lift.
    const lift = arena.plumb ? walk(nav.plates[1 - up], arena.plumb.columns.map((c) => [c.x, c.y])).D : null;
    const byLift = arena.plumb ? walk(grid, arena.plumb.columns.map((c) => [c.x, c.y])).D : null;
    const away = spawns.map((s) => (onIt(s) ? walk(grid, [[s.x, s.y]]) : null));
    const dist = (k, i) => (away[i] ? away[i].D[k] : byLift[k] + lift[nav.nearest(nav.plates[1 - up], spawns[i].x, spawns[i].y)] + 340);
    // Where people pass: the shortest ways from every spawn to everything worth going to.
    const pass = new Float32Array(nav.size), goals = arena.pickups.filter((k) => (k.up ? 1 : 0) === up).concat(spawns.filter(onIt));
    for (const w of away) if (w) for (const q of goals) for (let k = nav.nearest(grid, q.x, q.y); k >= 0; k = w.from[k]) pass[k]++;
    const busy = (x, y) => { let s = 0; const r = Math.ceil(90 / nav.cell), k = nav.index(x, y), i = k % nav.cols, j = (k - i) / nav.cols; for (let b = Math.max(0, j - r); b <= Math.min(nav.rows - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(nav.cols - 1, i + r); a++) s = Math.max(s, pass[b * nav.cols + a]); return s; };
    const own = solids.filter((o) => !o.bound && !o.walk && (up ? C - o.height : o.base || 0) < 74), hard = own.concat(loose);
    const gapTo = (x, y, list) => { let d = Infinity; for (const o of list) { const b = o.bbox; if (b && (b[0] > x + 200 || b[2] < x - 200 || b[1] > y + 200 || b[3] < y - 200)) continue; const e = o.circle ? RH.hypot(x - o.x, y - o.y) - o.r : RH.pointInPts(x, y, o.pts) ? -1 : RH.closestOnPts(x, y, o.pts)[2]; if (e < d) d = e; } return d; };
    const look = (x, y, z) => { const rays = []; for (let i = 0; i < 48; i++) { const a = (i / 48) * RH.TAU, h = game.raycast3(x, y, z, x + Math.cos(a) * S.far, y + Math.sin(a) * S.far, z); rays.push(h ? h.t * S.far : S.far); } return rays; };
    const facts = (x, y, z, k) => {
      const rays = look(x, y, up ? C - (C - z) - RH.EYE : z + RH.EYE).sort((a, b) => a - b), d = spawns.map((s, i) => dist(k, i));
      const near = [0, 1].map((side) => Math.min(...d.filter((v, i) => spawns[i].side === side)));
      return { rays, d, view: rays.reduce((a, b) => a + b, 0) / 48 * 0.6 + rays[42] * 0.4, even: 1 - Math.abs(near[0] - near[1]) / (near[0] + near[1]), home: Math.min(...near), open: rays[24], pass: busy(x, y) };
    };
    const cands = [];
    const add = (x, y, z, hand) => {
      const solo = !hand && mirror && Math.abs(x) < 45; if (solo) x = 0;
      const k = nav.nearest(grid, x, y); if (k < 0) return;
      const f = facts(x, y, z, k); if (!Number.isFinite(f.home)) { if (hand) throw new Error(`${name}: ${x},${y} is cut off`); return; }
      cands.push(Object.assign(f, { x, y, z, up, hand, solo: solo || (mirror && x === 0) }));
    };
    for (const p of arena.pickups) if (p.side === 0 && !p.center && p.item !== 'medkit' && p.item !== 'knol' && (p.up ? 1 : 0) === up) add(p.x, p.y, p.z, true);
    const step = big ? 80 : 30, body = { z: 0 };
    for (let y = -arena.h / 2 + 60; y <= arena.h / 2 - 60; y += step) for (let x = -arena.w / 2 + 60; x <= 45; x += step) {
      if (!mirror && (x > 0 || (x > -60 && y > 0))) continue;
      const k = nav.index(x, y); if (!grid[k] || (S.no && S.no(x, y))) continue;
      const z = up ? C : nav.floor ? nav.floor[k] : 0;
      // Level ground all round, and room for the pad.
      if (nav.floor && [[34, 0], [-34, 0], [0, 34], [0, -34], [24, 24], [-24, -24], [24, -24], [-24, 24]].some(([a, b]) => Math.abs(nav.floor[nav.index(x + a, y + b)] - z) > 0.5)) continue;
      const g = gapTo(x, y, hard); if (g < 46 || y > shore || onPaving(x, y)) continue;
      // Not in a doorway or any other gap everybody has to squeeze through.
      const eye = up ? C - 40 : z + 40, side = (a) => { const h = game.raycast3(x, y, eye, x + Math.cos(a) * 200, y + Math.sin(a) * 200, eye); return h ? h.t * 200 : 200; };
      if ([0, 1, 2, 3].some((i) => side(i * Math.PI / 4) + side(i * Math.PI / 4 + Math.PI) < 170)) continue;
      const rim = big ? 320 : 70; if (Math.abs(x) > arena.w / 2 - rim || Math.abs(y) > arena.h / 2 - rim) continue;
      if (arena.plumb) { if (up ? !game.underSlab(x, y, 70) : !game.onPlateau(x, y, 90)) continue; if (arena.plumb.columns.some((c) => RH.hypot(x - c.x, y - c.y) < c.r + 70)) continue; }
      if (arena.turntable && RH.hypot(x, y) < arena.turntable.radius + 70) continue;
      if (spawns.some((s) => onIt(s) && RH.hypot(x - s.x, y - s.y) < (big ? 260 : 130))) continue;
      if (arena.pickups.some((p) => (p.up ? 1 : 0) === up && (p.item === 'medkit' || p.item === 'knol') && RH.hypot(x - p.x, y - p.y) < 120)) continue;
      if (tracks.some((t) => lineD(x, y, t) < 52) || traps.some((t) => RH.hypot(x - t.x, y - t.y) < 80)) continue;
      if ((arena.vehicles || []).some((v) => RH.hypot(x - v.x, y - v.y) < 380)) continue;
      if (arena.decor.some((d) => RH.hypot(x - d.x, y - d.y) < 58)) continue;
      body.x = x; body.y = y; body.z = z; body.veh = -1; body.inv = up; game.collide(body); if (RH.hypot(body.x - x, body.y - y) > 0.5) continue;
      cands.push({ x, y, z, up, raw: true, g });
    }
    // Facts are dear: a first sieve by cover, then the rest.
    const raw = cands.filter((c) => c.raw); cands.length = cands.length - raw.length;
    for (const c of raw) if (big ? c.g < 170 || (Math.round(c.x / 80) + Math.round(c.y / 80)) % 3 === 0 : true) { const n = cands.length; add(c.x, c.y, c.z, false); if (cands.length > n) cands[n].g = c.g; }
    // Cover at its back, something to see, people about.
    const most = Math.max(...cands.map((c) => c.pass)) || 1;
    for (const c of cands) c.worth = c.hand ? 9 : (c.g < 110 ? 1 : c.g < 190 ? 0.65 : 0.35) + 0.5 * Math.sqrt(c.pass / most) + (c.rays[36] > 260 ? 0.35 : 0) + (c.solo ? 0.25 : 0) + 0.3 * c.even;
    const picked = [], pos = (c) => (c.solo ? [[c.x, c.y]] : [[c.x, c.y], twin(c)]);
    while (picked.length < S.want[up]) {
      let best = null, bs = 0;
      for (const c of cands) {
        if (c.taken) continue;
        let d = Infinity; for (const p of picked) for (const [x, y] of pos(p)) d = Math.min(d, RH.hypot(c.x - x, c.y - y));
        const self = c.solo ? Infinity : RH.hypot(c.x - twin(c)[0], c.y - twin(c)[1]);
        if (!c.hand && (d < S.gap || self < S.gap)) continue;
        const s = c.worth * (c.hand ? 1 : Math.min(1, d / (S.gap * 2.2)) * (c.solo && picked.filter((p) => p.solo).length >= 3 ? 0.3 : 1)); if (s > bs) { bs = s; best = c; }
      }
      if (!best) break; best.taken = true; picked.push(best);
    }
    out.push(...picked);
  }
  // What each is like next to the others of the map.
  const rank = (key) => { const v = out.map((c) => c[key]).sort((a, b) => a - b); return (c) => (v.length < 2 ? 0.5 : (v.indexOf(c[key]) + v.lastIndexOf(c[key])) / 2 / (v.length - 1)); };
  const view = rank('view'), even = rank('even'), home = rank('home'), open = rank('open'), pass = rank('pass');
  for (const c of out) c.danger = 0.32 * even(c) + 0.36 * home(c) + 0.18 * open(c) + 0.14 * pass(c);
  const risk = rank('danger');
  return { name, spawns: arena.spawns.length, places: out.map((c) => ({ x: Math.round(c.x * 10) / 10, y: Math.round(c.y * 10) / 10, z: c.z, up: c.up, solo: c.solo ? 1 : 0, view: +view(c).toFixed(2), risk: +risk(c).toFixed(2), away: c.d.map((v) => Math.round(v / 10)), hand: c.hand })) };
}

if (require.main === module) {
  const all = {};
  for (const m of Object.keys(MAPS)) { const t = Date.now(), s = survey(m); all[m] = s.places; console.log(`${m}: ${s.places.length} places (${s.places.filter((p) => p.hand).length} by hand, ${s.places.filter((p) => p.solo).length} on the seam), ${Date.now() - t} ms`); }
  const row = (p) => `      [${[p.x, p.y, p.z, p.up, p.solo, p.view, p.risk].join(', ')}, [${p.away.join(', ')}]],`;
  fs.writeFileSync(OUT, `// Written by tools/survey.js: where loot may lie on each map, and what every place is like. Do not edit by hand.
(function (RH) {
  'use strict';
  // [x, y, z, on the upper plate, on the seam (its own copy), view, risk, [tens of units on foot from each spawn]]
  const LIST = {
${Object.keys(all).map((m) => `    ${m}: [\n${all[m].map(row).join('\n')}\n    ],`).join('\n')}
  };
  RH.PLACES = {};
  for (const m in LIST) RH.PLACES[m] = LIST[m].map(([x, y, z, up, solo, view, risk, away]) => ({ x, y, z, up, solo, view, risk, away: away.map((v) => v * 10) }));
})(globalThis.RH = globalThis.RH || {});
`);
}
module.exports = { survey, MAPS };
