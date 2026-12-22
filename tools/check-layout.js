// Usage: node tools/check-layout.js <layout.json> [out.png]
// Reports problems with an arena layout and draws it.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
require('../src/geom.js');
require('../src/arena.js');
const RH = globalThis.RH;

const file = process.argv[2];
const out = process.argv[3] || file.replace(/\.json$/i, '') + '.png';
const layout = JSON.parse(fs.readFileSync(file, 'utf8'));
// Plumb has two floors and no walls round them; it has a check of its own.
if (layout.plumb) { console.log('Two floors: run node tools/plumb-test.js instead.'); process.exit(0); }
const arena = RH.buildArena(layout);
const tt = arena.turntable;
const R = RH.PLAYER_R;
const C = 10;
const nx = Math.floor(arena.w / C), ny = Math.floor(arena.h / C);
const solid = arena.statics.concat(arena.crates, arena.barrels);

function walkGrid(angle) {
  const deck = RH.deckObstacles(arena, angle);
  const obs = solid.concat(deck).filter((o) => o.move && !o.walk && !(o.base >= 74));
  const grid = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = -arena.w / 2 + (i + 0.5) * C, y = -arena.h / 2 + (j + 0.5) * C;
      let ok = Math.abs(x) <= arena.w / 2 - R && Math.abs(y) <= arena.h / 2 - R;
      if (ok && tt && RH.hypot(x, y) < tt.radius + 6 && !RH.onDeck(tt, x, y, angle, 10)) ok = false;
      if (ok) for (const o of obs) if (RH.circleTouches(x, y, R, o)) { ok = false; break; }
      grid[j * nx + i] = ok ? 1 : 0;
    }
  }
  return grid;
}

const cellOf = (x, y) => {
  const i = RH.clamp(Math.floor((x + arena.w / 2) / C), 0, nx - 1);
  const j = RH.clamp(Math.floor((y + arena.h / 2) / C), 0, ny - 1);
  return j * nx + i;
};

function flood(grid, start) {
  const seen = new Uint8Array(nx * ny);
  if (!grid[start]) return seen;
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const k = stack.pop();
    const i = k % nx;
    const next = [k - nx, k + nx];
    if (i > 0) next.push(k - 1);
    if (i < nx - 1) next.push(k + 1);
    for (const n of next) if (n >= 0 && n < nx * ny && grid[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
  }
  return seen;
}

const problems = [];
if (!arena.spawns.length) problems.push('no spawns');
for (const deg of [0, 45, 90, 135]) {
  const grid = walkGrid(deg * Math.PI / 180);
  const seen = flood(grid, cellOf(arena.spawns[0].x, arena.spawns[0].y));
  for (const s of arena.spawns) if (!seen[cellOf(s.x, s.y)]) problems.push(`bridge ${deg}: spawn (${s.x},${s.y}) unreachable or inside an obstacle`);
  for (const p of arena.pickups) {
    if (p.center) continue;
    if (!seen[cellOf(p.x, p.y)]) problems.push(`bridge ${deg}: pickup ${p.item} (${p.x},${p.y}) unreachable or inside an obstacle`);
  }
  if (!seen[cellOf(0, 0)]) problems.push(`bridge ${deg}: centre pickup unreachable`);
  let free = 0, lost = 0, lx = 0, ly = 0;
  for (let k = 0; k < grid.length; k++) if (grid[k]) {
    free++;
    if (!seen[k]) { lost++; lx += -arena.w / 2 + ((k % nx) + 0.5) * C; ly += -arena.h / 2 + (Math.floor(k / nx) + 0.5) * C; }
  }
  if (lost > 30) problems.push(`bridge ${deg}: ${(100 * lost / free).toFixed(1)}% of floor is sealed off (average position ${Math.round(lx / lost)},${Math.round(ly / lost)})`);
}

// Gaps that look like passages but are too narrow to walk through.
const gapList = [];
const fixed = arena.statics.filter((o) => !o.bound && !o.walk && !(o.base >= 74)).concat(arena.crates);
function outline(o) {
  const pts = [];
  if (o.circle) { for (let a = 0; a < 24; a++) pts.push([o.x + Math.cos(a / 24 * RH.TAU) * o.r, o.y + Math.sin(a / 24 * RH.TAU) * o.r]); return pts; }
  for (let i = 0; i < o.pts.length; i++) {
    const a = o.pts[i], b = o.pts[(i + 1) % o.pts.length];
    const n = Math.max(2, Math.ceil(RH.hypot(b[0] - a[0], b[1] - a[1]) / 8));
    for (let k = 0; k < n; k++) pts.push([RH.lerp(a[0], b[0], k / n), RH.lerp(a[1], b[1], k / n)]);
  }
  return pts;
}
const outlines = fixed.map(outline);
for (let i = 0; i < fixed.length; i++) {
  for (let j = i + 1; j < fixed.length; j++) {
    const a = fixed[i].bbox, b = fixed[j].bbox;
    if (a[0] > b[2] + 40 || b[0] > a[2] + 40 || a[1] > b[3] + 40 || b[1] > a[3] + 40) continue;
    let d = Infinity, at = null;
    for (const p of outlines[i]) for (const q of outlines[j]) {
      const dd = RH.hypot(p[0] - q[0], p[1] - q[1]);
      if (dd < d) { d = dd; at = p; }
    }
    if (d > 6 && d < 2 * R + 8) gapList.push(`gap ${d.toFixed(0)} between ${fixed[i].kind} and ${fixed[j].kind} near (${Math.round(at[0])},${Math.round(at[1])})`);
  }
}
for (const g of gapList.slice(0, 16)) problems.push(g);
if (gapList.length > 16) problems.push(`...and ${gapList.length - 16} more narrow gaps`);
for (const o of fixed) {
  const near = o.circle ? RH.hypot(o.x, o.y) - o.r : RH.pointInPts(0, 0, o.pts) ? 0 : RH.closestOnPts(0, 0, o.pts)[2];
  if (tt && near < tt.radius + 6) problems.push(`${o.kind} at (${Math.round(o.x)},${Math.round(o.y)}) overlaps the pit`);
  if (o.bbox[0] < -arena.w / 2 - 1 || o.bbox[2] > arena.w / 2 + 1 || o.bbox[1] < -arena.h / 2 - 1 || o.bbox[3] > arena.h / 2 + 1) problems.push(`${o.kind} at (${Math.round(o.x)},${Math.round(o.y)}) leaves the arena`);
}

// Sightlines.
const sightObs = arena.statics.concat(arena.crates, RH.deckObstacles(arena, 0)).filter((o) => o.sight);
const visible = (x1, y1, x2, y2) => { for (const o of sightObs) if (RH.segHit(x1, y1, x2, y2, o)) return false; return true; };
const rand = RH.rng(7);
const base = walkGrid(0);
const freeCells = [];
for (let k = 0; k < base.length; k++) if (base[k]) freeCells.push([-arena.w / 2 + ((k % nx) + 0.5) * C, -arena.h / 2 + (Math.floor(k / nx) + 0.5) * C]);
const bands = [[150, 350], [350, 600], [600, 900], [900, 1400], [1400, 2600]];
const stats = bands.map(() => [0, 0]);
let longest = 0, longestPair = null;
for (let n = 0; n < 40000; n++) {
  const a = freeCells[Math.floor(rand() * freeCells.length)], b = freeCells[Math.floor(rand() * freeCells.length)];
  const d = RH.hypot(a[0] - b[0], a[1] - b[1]);
  const bi = bands.findIndex((x) => d >= x[0] && d < x[1]);
  if (bi < 0) continue;
  const v = visible(a[0], a[1], b[0], b[1]);
  stats[bi][0]++;
  if (v) { stats[bi][1]++; if (d > longest) { longest = d; longestPair = [a, b].map((p) => p.map(Math.round)); } }
}
for (const s of arena.spawns) for (const t of arena.spawns) if (s !== t && s.side === 0 && t.side === 1 && visible(s.x, s.y, t.x, t.y)) problems.push(`spawn (${s.x},${s.y}) can see enemy spawn (${t.x},${t.y})`);

console.log('obstacles:', fixed.length, ' free floor:', Math.round(100 * freeCells.length / (nx * ny)) + '%');
console.log('chance two points see each other, by distance:', bands.map((b, i) => `${b[0]}-${b[1]}: ${stats[i][0] ? Math.round(100 * stats[i][1] / stats[i][0]) : 0}%`).join('  '));
console.log('longest sightline:', Math.round(longest), JSON.stringify(longestPair));
console.log(problems.length ? 'PROBLEMS:\n - ' + problems.join('\n - ') : 'no problems found');

const draw = {
  w: arena.w, h: arena.h, turntable: tt,
  obstacles: arena.statics.filter((o) => !o.bound).concat(arena.crates, arena.barrels, RH.deckObstacles(arena, 0)).map((o) => ({ kind: o.kind, pts: o.pts, x: o.x, y: o.y, r: o.r })),
  pickups: arena.pickups, spawns: arena.spawns, lamps: arena.lamps, vehicles: arena.vehicles,
  tracks: arena.tracks, floors: arena.floors,
  heat: null,
};
const tmp = out + '.draw.json';
fs.writeFileSync(tmp, JSON.stringify(draw));
execFileSync('python3', [path.join(__dirname, 'draw.py'), tmp, out], { stdio: 'inherit' });
fs.unlinkSync(tmp);
console.log('drawing:', out);
