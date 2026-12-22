// node layouts/gen-plumb.js  ->  layouts/plumb.json
// Plumb: a dark plateau adrift in empty space, a second slab hanging face down over the middle of it, and gravity
// itself for a boss (src/gravity.js). Two playing fields that share one set of coordinates: the floor of the lower
// one is z = 0, the floor of the upper one is the underside of the slab, z = CEIL, and whoever stands there stands
// on his head. Nothing on either but walls.
// symmetry 'rotate': only one half is described, the game turns it 180 degrees for the other.
// Items with up: true stand on the slab: their height is measured down from it. 40 units = 1 m.
'use strict';
const fs = require('fs');
const path = require('path');

const n = (v) => Math.round(v * 10) / 10;
const CEIL = 520, THICK = 40;
// Half sizes and corner cuts of the two plates; the round hole through both.
const LOW = { x: 1080, y: 740, cut: 190 }, UP = { x: 690, y: 460, cut: 110 }, WELL = 104;

const walls = [], low = [], spawns = [], pickups = [], loose = [], sky = [];
const put = (list, kind, x, y, w, h, a, tall, more) => {
  const it = Object.assign({ kind, x: n(x), y: n(y), w: n(w), h: n(h), a: n(a || 0) }, more);
  if (it.up) { it.base = CEIL - tall; it.height = CEIL; } else it.height = tall;
  list.push(it);
  return it;
};
const UPSIDE = { up: true };

// ---------------------------------------------------------------------------------------------
// The edges: a low rail right round both plates and round the hole through each. Feet on the floor cannot slip
// over it, a jump can. Eight straights and a ring of twelve per plate; half of each is described.
// ---------------------------------------------------------------------------------------------
const RAIL = 22, RAIL_H = 34;
function octagon(P, inset) {
  const X = P.x - inset, Y = P.y - inset, c = P.cut - inset * 0.586;
  return [[-X, -Y + c], [-X + c, -Y], [X - c, -Y], [X, -Y + c], [X, Y - c], [X - c, Y], [-X + c, Y], [-X, Y - c]];
}
function rails(P, more) {
  const p = octagon(P, RAIL / 2);
  // West side, north-west cut, north side, north-east cut: the turn makes the other four.
  for (const i of [7, 0, 1, 2]) {
    const a = p[i], b = p[(i + 1) % 8], dx = b[0] - a[0], dy = b[1] - a[1];
    put(low, 'kerb', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(dx, dy) + RAIL * 0.41, RAIL, Math.atan2(dy, dx) * 180 / Math.PI, RAIL_H, more);
  }
  const SEG = 16, r = WELL + RAIL / 2;
  for (let i = 0; i < SEG / 2; i++) {
    const a = (i + 0.5) / SEG * Math.PI * 2;
    put(low, 'kerb', Math.cos(a) * r, Math.sin(a) * r, 2 * (r + RAIL / 2) * Math.tan(Math.PI / SEG) + 0.5, RAIL, a * 180 / Math.PI + 90, RAIL_H, Object.assign({ label: 'well' }, more));
  }
}
rails(LOW);
rails(UP, UPSIDE);

// ---------------------------------------------------------------------------------------------
// Between the two: four piers, floor to floor, in from the slab's rail. The two on a side do not answer each other.
// Everything on either plate lies square with them or at one other angle, T, and nothing at any third.
// ---------------------------------------------------------------------------------------------
const T = -26;
put(walls, 'pier', -646, -250, 44, 176, 0, CEIL);
put(walls, 'pier', -420, 416, 176, 44, 0, CEIL);

// ---------------------------------------------------------------------------------------------
// The plateau. Under the slab: the ring round the hole, two tall fins and two bars turning about it like the
// blades of a propeller. Outside: a court at each end, a gallery along each long side.
// ---------------------------------------------------------------------------------------------
put(walls, 'fin', -262, -96, 236, 36, T + 90, 150);
put(low, 'bar', -150, 262, 210, 30, T, 42);
// The court: a wall with one long slot cut through it, eye high, between the gate and the open end.
const SX = -846, SY = 30, SL = 320;
put(low, 'bar', SX, SY, 36, SL, 0, 44, { label: 'slot' });
put(walls, 'fin', SX, SY - SL / 2 + 22, 36, 44, 0, 168, { label: 'slot', base: 44 });
put(walls, 'fin', SX, SY + SL / 2 - 22, 36, 44, 0, 168, { label: 'slot', base: 44 });
put(walls, 'beam', SX, SY, 36, SL, 0, 168, { label: 'slot', base: 98 });
// North-west: three heights in a row. Up the first two, and a jump on to the wall.
put(low, 'block', -950, -470, 104, 118, 0, 40);
put(low, 'block', -846, -470, 104, 118, 0, 78);
put(walls, 'fin', -770, -450, 48, 268, 0, 150);
// South-west: a leaning blade and a bar.
put(walls, 'fin', -872, 440, 250, 36, T, 150);
put(low, 'bar', -640, 578, 34, 190, 0, 42);
// The north gallery: one long wall down the middle, a plinth past its end.
put(walls, 'fin', -190, -592, 330, 36, 0, 150);
put(low, 'block', 232, -660, 116, 116, 0, 78);

// ---------------------------------------------------------------------------------------------
// The slab, upside down. Shorter lines, closer walls.
// ---------------------------------------------------------------------------------------------
put(walls, 'fin', -360, -250, 230, 36, T, 140, UPSIDE);
put(walls, 'fin', -260, 383, 36, 110, 0, 140, UPSIDE);
put(low, 'bar', -250, 20, 190, 30, T + 90, 42, UPSIDE);
put(low, 'block', -622, -20, 92, 92, 0, 66, UPSIDE);
put(low, 'bar', 110, -280, 170, 30, T, 42, UPSIDE);

// ---------------------------------------------------------------------------------------------
// Loose walls: pale, and not fixed to anything. They go wherever down is, and stand on the other plate then.
// ---------------------------------------------------------------------------------------------
const lay = (x, y, w, h, a, tall) => loose.push({ x: n(x), y: n(y), w: n(w), h: n(h), a: n(a), tall });
lay(-500, -40, 34, 170, 0, 130);
lay(-60, -340, 180, 34, T, 130);
lay(-370, 170, 150, 34, T, 130);

// The two lifts: columns in which everything falls the other way.
const columns = [{ x: -560, y: 250, r: 74 }];

// ---------------------------------------------------------------------------------------------
// Where fighters come in, and what lies about.
// ---------------------------------------------------------------------------------------------
const spawn = (x, y, more) => spawns.push(Object.assign({ x, y }, more));
spawn(-990, -40); spawn(-1000, 210); spawn(-930, -330); spawn(-700, 640); spawn(-420, -660); spawn(-660, -560);
spawn(-560, -390, UPSIDE); spawn(-420, -120, UPSIDE); spawn(-60, 390, UPSIDE); spawn(-440, 320, UPSIDE);

const item = (x, y, it, more) => pickups.push(Object.assign({ x, y, item: it }, more));
const top = (more) => Object.assign({ z: CEIL }, UPSIDE, more);
item(-930, 60, 'ar');                 // behind the slot
item(-690, 20, 'smg');                // the gate
item(-690, -650, 'rifle');            // north-west, the end of the gallery
item(-960, 380, 'shotgun');           // south-west court
item(-40, -668, 'launcher');          // behind the long wall
item(-300, -390, 'ar');               // the slab's edge, seen from both
item(-160, -190, 'shotgun');          // by the hole
item(-330, 610, 'smg');               // the south gallery
item(-846, -470, 'rifle', { z: 78 }); // on the second step
item(-920, -210, 'medkit');
item(-330, 330, 'medkit');
item(-560, 250, 'ray', top());        // over the lift
item(-540, -290, 'shotgun', top());
item(-150, -160, 'smg', top());
item(-290, 270, 'rifle', top());
item(-210, -400, 'medkit', top());
const knol = [{ x: 330, y: -500 }];
// High tops, one pair on each side of the world: strong loot for whoever finds a way up.
sky.push({ x: -770, y: -372, z: 150 }, { x: -360, y: -250, z: CEIL - 140, up: true });

const keyhole = (P) => {
  // One outline for a plate with a hole in it: round the outside, in along a slit, round the hole the other way.
  const X = P.x, Y = P.y, c = P.cut, out = [[X, 0], [X, Y - c], [X - c, Y], [-X + c, Y], [-X, Y - c], [-X, -Y + c], [-X + c, -Y], [X - c, -Y], [X, -Y + c], [X, 0]];
  for (let i = 0; i <= 32; i++) { const a = -i / 32 * Math.PI * 2; out.push([n(Math.cos(a) * WELL), n(Math.sin(a) * WELL)]); }
  return out;
};

const layout = {
  name: 'Plumb', title: 'Plumb', theme: 'plumb', symmetry: 'rotate', size: { w: 2680, h: 2000 }, open: true,
  knol,
  half: { walls, low, spawns, pickups },
  plumb: { ceil: CEIL, thick: THICK, well: WELL, low: LOW, up: UP, rail: { w: RAIL, h: RAIL_H }, plateau: keyhole(LOW), slab: keyhole(UP), loose, columns, sky },
};
const out = path.join(__dirname, 'plumb.json');
fs.writeFileSync(out, JSON.stringify(layout, null, 1) + '\n');
console.log(`${out}: ${walls.length} walls, ${low.length} low, ${loose.length} loose, ${spawns.length} spawns, ${pickups.length} pickups`);
