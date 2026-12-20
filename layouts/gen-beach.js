// node layouts/gen-beach.js  ->  layouts/beach.json
// The deserted beach house, in daylight.
// symmetry 'mirror': only the WEST half (x <= 0) is described, the game reflects it x -> -x.
// Items with solo: true are placed once (on the centre line, or a one-off on either side).
// Sim y grows to the south. The sea is along the south edge (water from y = SHORE, walkable to 750);
// the road runs along the north edge. 40 units = 1 m.
'use strict';
const fs = require('fs');
const path = require('path');

const n = (v) => Math.round(v * 10) / 10;
const walls = [], low = [], crates = [], barrels = [], spawns = [], pickups = [], decor = [], floors = [];
// shots: drawn things that stop bullets and sight but not feet (see arena.js).
const shots = [];

const rect = (list, kind, x, y, w, h, a = 0, more) => list.push(Object.assign({ kind, x: n(x), y: n(y), w: n(w), h: n(h), a: n(a) }, more));
const circ = (list, kind, x, y, r, more) => list.push(Object.assign({ kind, x: n(x), y: n(y), r }, more));
const art = (kind, x, y, more) => decor.push(Object.assign({ kind, x: n(x), y: n(y) }, more));

// A straight axis-aligned wall with openings, given along its length.
// along 'x': the wall lies on y = at and runs from x = s to x = e; along 'y': on x = at, from y = s to e.
// Opening types: door, french (double doors), window (sill + head), small (high window), hole (broken
// through), open (nothing). An opening that reaches x = 0 on an 'x' wall is placed once, full width.
const WALL_T = 12;
function run(kind, along, at, s, e, openings, t = WALL_T) {
  const piece = (list, k, a, b, more) => {
    if (b - a < 3) return;
    const solo = along === 'x' && b >= 0;
    if (solo) { b = -a; }
    const c = (a + b) / 2, len = b - a;
    if (along === 'x') rect(list, k, c, at, len, t, 0, Object.assign(solo ? { solo: true } : {}, more));
    else rect(list, k, at, c, t, len, 0, more);
  };
  let cur = s;
  for (const o of openings.slice().sort((p, q) => p.a - q.a)) {
    piece(walls, kind, cur, o.a);
    const label = o.type;
    if (o.type === 'window') { piece(low, 'sill', o.a, o.b, { height: 24, label }); piece(walls, 'header', o.a, o.b, { label }); }
    else if (o.type === 'small') { piece(walls, 'sill', o.a, o.b, { height: 62, label }); piece(walls, 'header', o.a, o.b, { label }); }
    else if (o.type !== 'open') piece(walls, 'header', o.a, o.b, { label });
    cur = o.b;
  }
  piece(walls, kind, cur, e);
}
const op = (type, a, b) => ({ type, a, b });

// ---------------------------------------------------------------------------
// THE HOUSE. A single-storey timber house across the centre line, 20 m by 10.5 m,
// veranda to the sea. Rooms (west half; the east wing mirrors the walls but not the life in it):
//   front: kitchen x -400..-140 | living room x -140..140 (fireplace on its north wall)
//   hall:  y -200..-110 right across, side doors at both ends
//   back:  bedroom x -400..-170 | bathroom -170..-50 | back porch -50..50 with the back door
// Doors are wide (1.8 m) so two people can pass; windows have 0.6 m sills you can climb through.
// ---------------------------------------------------------------------------
const HX = 400, HN = -320, HS = 100, YF = -110, YB = -200, XK = -140, XB = -170, XM = -50;
const h = WALL_T / 2;

run('plank', 'x', HS, -HX - h, 0, [op('door', -350, -278), op('window', -240, -170), op('window', -122, -62), op('french', -44, 0)]);
run('plank', 'x', HN, -HX - h, 0, [op('window', -350, -292), op('hole', -256, -184), op('small', -130, -90), op('door', -40, 0)]);
run('plank', 'y', -HX, HN + h, HS - h, [op('window', -306, -252), op('door', -196, -114), op('window', -60, 10)]);
run('plank', 'x', YF, -HX + h, -50, [op('door', -330, -258), op('door', -124, -50)]);
run('plank', 'x', YB, -HX + h, XM + h, [op('door', -248, -180), op('door', -146, -74)]);
run('plank', 'y', XK, YF + h, HS - h, [op('hole', -40, 44)]);  // knocked through between kitchen and living room
run('plank', 'y', XB, HN + h, YB - h, []);
run('plank', 'y', XM, HN + h, YB - h, []);
rect(walls, 'chimney', 0, -106, 100, 44, 0, { solo: true });   // chimney breast, fireplace facing the living room

// Veranda: posts, a rail with two ways down (west steps and the wide middle steps).
for (const x of [-404, -302, -218, -140, -62]) rect(walls, 'pillar', x, 226, 10, 10, 0, { label: 'veranda' });
rect(low, 'rail', -357, 226, 104, 6, 0);
rect(low, 'rail', -180, 226, 76, 6, 0);
rect(low, 'rail', -101, 226, 76, 6, 0);
rect(low, 'rail', -405, 166, 6, 116, 0);

// Furniture. The label says what is drawn; the east copy (side 1) gets its own thing of the same size.
rect(low, 'counter', -382, -30, 24, 130, 0, { label: 'kitchen' });     // sink and stove | sunroom bookshelf
rect(walls, 'cabinet', -382, 72, 24, 28, 0, { label: 'fridge' });       // fridge | tall bookcase
rect(low, 'table', -244, 2, 104, 64, 3, { label: 'dining' });          // laid for four | card table with a jigsaw
rect(low, 'low', 0, 0, 76, 40, 0, { solo: true, label: 'coffee' });        // 64 clear of the hearth so nobody wedges between
rect(low, 'furniture', -109, -66, 40, 40, 16, { label: 'armchair', height: 34 }); // as tall as its back; tight to the wall: no pocket a body can wedge into
rect(low, 'furniture', -364, -248, 60, 84, 0, { label: 'bed' });         // foot to the hall wall; the gap behind is too tight to enter         // double bed, unmade | child's bed
rect(walls, 'cabinet', -188, -290, 24, 36, 180, { label: 'wardrobe' });
rect(low, 'low', -110, -297, 100, 34, 0, { label: 'tub', height: 24 }); // bath (to its rim) | twin-tub

// What beach.js draws beside the furniture solids, as shot blockers. lx, lz: metres in the
// furniture's own frame (x along its w, z along its h), as beach.js places them; east: the
// mirrored copy only, where that side draws something else.
function beside(fx, fy, fa, lx, lz, east, more) {
  const a = fa * Math.PI / 180;
  const x = fx + (lx * Math.cos(a) - lz * Math.sin(a)) * 40, y = fy + (lx * Math.sin(a) + lz * Math.cos(a)) * 40;
  const it = Object.assign({ kind: 'low', x: n(east ? -x : x), y: n(y), solo: true }, more);
  if (it.w) it.a = n(east ? 180 - fa : fa);
  shots.push(it);
}
// Dining chairs (the fallen one lies flat) | two wicker chairs at the card table.
for (const [lx, lz] of [[-0.728, -0.92], [0.728, -0.92], [-0.728, 0.92]]) beside(-244, 2, 3, lx, lz, false, { w: 17, h: 17, height: 39 });
for (const [lx, lz] of [[-0.52, -1.1], [0.39, 1.15]]) beside(-244, 2, 3, lx, lz, true, { r: 12, height: 33 });
// Toilet and basin beside the bath | the twin-tub, taller and deeper than the freezer's solid.
beside(-110, -297, 0, 1.04, 1.2, false, { w: 17, h: 16, height: 32 });
beside(-110, -297, 0, -1.2, 1.43, false, { w: 16, h: 20, height: 36 });
beside(-110, -297, 0, -0.5, 0, true, { w: 55, h: 54, height: 34 });

// ---------------------------------------------------------------------------
// THE BEACH (south). Sea wall, the pier on the centre line, lifeguard tower, boats, rocks.
// ---------------------------------------------------------------------------
const SHORE = 560;
rect(low, 'stone', -525, 300, 190, 26, 2, { label: 'seawall' });
rect(low, 'stone', -255, 301, 210, 26, -1, { label: 'seawall' });
rect(low, 'stone', -655, 312, 60, 30, 14, { label: 'seawall-end' });   // where it has fallen apart
// Pier: raised deck you walk under; its root steps have collapsed.
rect(walls, 'pierdeck', 0, 565, 104, 370, 0, { solo: true });
for (const y of [404, 522, 640, 741]) circ(walls, 'pile', -44, y, 9);
crates.push({ x: -120, y: 414, a: 11 }, { x: -168, y: 470, a: -17 });
// Lifeguard tower: four legs, the hut above head height.
for (const [x, y] of [[-752, 350], [-688, 350], [-752, 412], [-688, 412]]) circ(walls, 'pile', x, y, 6, { label: 'tower' });
rect(walls, 'tower', -720, 381, 96, 96, 0);
rect(low, 'boat', -468, 404, 120, 48, 23);                              // upturned rowboat
rect(walls, 'hull', -1000, 500, 300, 92, -16);                          // fishing boat on its side
circ(walls, 'rock', -818, 640, 30);
circ(walls, 'rock', -756, 694, 24);
circ(walls, 'rock', -884, 604, 19);
rect(low, 'log', -566, 590, 180, 18, -9);                               // driftwood
spawns.push({ x: -1140, y: 650 }, { x: -1140, y: 160 });

// ---------------------------------------------------------------------------
// WEST SIDE YARD: the boathouse, palms, the washing line.
// ---------------------------------------------------------------------------
const BW = -1110, BE = -890, BN = -190, BS = -50, bt = 10;
run('shack', 'x', BN, BW - bt / 2, BE + bt / 2, [op('window', -1040, -982)], bt);
run('shack', 'x', BS, BW - bt / 2, BE + bt / 2, [op('barn', -1082, -940)], bt);
run('shack', 'y', BW, BN + bt / 2, BS - bt / 2, [], bt);
run('shack', 'y', BE, BN + bt / 2, BS - bt / 2, [op('door', -152, -80)], bt);
rect(low, 'counter', -1040, -170, 110, 26, 0, { label: 'bench' });
barrels.push({ x: -868, y: -176 }, { x: -862, y: -142 }, { x: -1090, y: -72 });
crates.push({ x: -1062, y: -24, a: 6 });
circ(walls, 'palm', -548, -72, 11);
circ(walls, 'palm', -846, 150, 11);
circ(walls, 'palm', -884, -296, 11);
spawns.push({ x: -1160, y: -250 });

// ---------------------------------------------------------------------------
// NORTH: back garden, picket fence half under the dunes, the dune ridge, the road and the car.
// ---------------------------------------------------------------------------
rect(low, 'fence', -450, -420, 220, 6, 2);
rect(low, 'fence', -170, -421, 200, 6, -1.5);
rect(low, 'dune', -590, -452, 170, 74, -10);                             // swallowing the end of the fence
rect(low, 'dune', -330, -548, 190, 72, 4);
rect(low, 'dune', -1076, -352, 150, 70, -15);
rect(walls, 'ridge', -880, -508, 300, 100, 9);                           // tall dune: hides the north flank
rect(walls, 'ridge', -500, -592, 150, 70, -6);
circ(walls, 'palm', -1010, -598, 12, { label: 'pine' });
rect(walls, 'car', -700, -664, 176, 76, -8);
spawns.push({ x: -1150, y: -690 });

// ---------------------------------------------------------------------------
// Pickups. The ray gun lies in the shade under the pier, the one place on the beach with a
// roof; the single rifle is in the living room, covering the long view out through the french
// doors; the lifeguard towers hand out SMGs, shotguns sit where the fights are close (kitchen,
// boathouse), launcher at the back gate, knol by the car, medkits in the bedrooms and behind
// the hull.
// ---------------------------------------------------------------------------
pickups.push(
  { item: 'shotgun', x: -300, y: -64 },
  { item: 'shotgun', x: -990, y: -110 },
  { item: 'smg', x: -720, y: 381 },
  { item: 'medkit', x: -232, y: -236 },
  { item: 'medkit', x: -860, y: 378 },
  { item: 'ray', x: 0, y: 450, solo: true },
  { item: 'launcher', x: 0, y: -480, solo: true },
  { item: 'rifle', x: 0, y: 44, solo: true },
);

// ---------------------------------------------------------------------------
// Floors (minimap and the drawing of the house).
// ---------------------------------------------------------------------------
floors.push(
  { kind: 'house', x: 0, y: (HN + HS) / 2, w: HX * 2, h: HS - HN, solo: true },
  { kind: 'veranda', x: 0, y: 166, w: 820, h: 132, solo: true },
  { kind: 'road', x: 0, y: -705, w: 2400, h: 90, solo: true },
  { kind: 'boathouse', x: (BW + BE) / 2, y: (BN + BS) / 2, w: BE - BW, h: BS - BN },
);

// ---------------------------------------------------------------------------
// The life that stopped. Decor only: nothing here blocks.
// ---------------------------------------------------------------------------
// Sand blown in through the sea-side doors and the broken back wall (a: direction it spreads, degrees).
art('sandfan', 0, 94, { a: -90, r: 130, solo: true });
art('sandfan', -314, 94, { a: -84, r: 90 });
art('sandfan', -220, -318, { a: 90, r: 80 });
art('sandfan', -400, -155, { a: 6, r: 60 });
art('sandfan', 0, -318, { a: 92, r: 60, solo: true });
// One set of bare footprints from the middle steps to the water. They stop at the waterline.
art('footprints', 0, 0, { solo: true, pts: [[-34, 240], [-70, 300], [-118, 352], [-176, 410], [-222, 466], [-254, 520], [-268, 574], [-272, 600]] });
art('bucket', -246, 244, { a: 20 });                                      // the child's bucket and spade
art('radio', -150, 222, { solo: true, a: 4 });
art('deckchair', -206, 372, { a: 96, solo: true });
art('umbrella', -598, 470, { a: 32 });
art('umbrella', -338, 526, { a: 148, open: true });
art('shoes', -24, -296, { a: 90, solo: true });
art('shoes', 62, 114, { a: 70, solo: true, kind2: 'sandals' });
art('bicycle', -214, -432, { a: 2, solo: true });
art('clothesline', 0, 0, { solo: true, x1: -560, y1: -236, x2: -742, y2: -150 });
art('shutter', -406, -25, { a: 90, solo: true });                         // kitchen window, west side
art('curtain', 206, 106, { solo: true });                                 // blowing out of the sunroom window
art('creak', 314, 100, { solo: true });                                   // the sunroom door moving a little
art('telescope', 210, 60, { solo: true, a: 100 });
art('teddy', 262, -216, { solo: true, a: 40 });
art('barbecue', 560, -120, { solo: true, a: 12 });
art('lobsterpots', -1000, 10, { a: 4 });
art('net', -940, 260, { a: 30 });
art('driftwood', -420, 560, { a: 24 });
art('driftwood', -1100, 560, { a: -40 });
art('driftwood', -700, 520, { a: 70 });
art('tidepool', -812, 668, { a: 12 });
art('buoy', -310, 612, { a: 0 });
art('sign', -770, 330, { text: 'NO LIFEGUARD ON DUTY', a: 0 });
art('boardwalk', 0, 0, { x1: -258, y1: 238, x2: -396, y2: 306 });
art('gate', -70, -421, { a: 64 });

const layout = {
  name: 'Beach House',
  title: 'Beach house',
  theme: 'beach',
  symmetry: 'mirror',
  size: { w: 2400, h: 1500 },
  knol: [{ x: -608, y: -584 }],
  half: { walls, low, shots, crates, barrels, lamps: [], spawns, pickups, decor },
  floors,
  // Free-form data only the beach world reads.
  // shore: sim y where the water starts. rooms: which room each part of the house is (west half;
  // name for the west wing and for the mirrored east wing).
  beach: {
    shore: SHORE,
    rooms: [
      { x0: -400, y0: YF, x1: XK, y1: HS, w: 'kitchen', e: 'sunroom' },
      { x0: XK, y0: YF, x1: 0, y1: HS, w: 'living', e: 'living' },
      { x0: -400, y0: YB, x1: 0, y1: YF, w: 'hall', e: 'hall' },
      { x0: -400, y0: HN, x1: XB, y1: YB, w: 'bedroom', e: 'kidsroom' },
      { x0: XB, y0: HN, x1: XM, y1: YB, w: 'bathroom', e: 'laundry' },
      { x0: XM, y0: HN, x1: 0, y1: YB, w: 'porch', e: 'porch' },
      { x0: BW, y0: BN, x1: BE, y1: BS, w: 'boathouse', e: 'boathouse' },
    ],
    house: { x: HX, n: HN, s: HS, veranda: 232 },
    roofHole: { x0: -90, x1: 150, y0: -40, y1: 100 },
  },
};

fs.writeFileSync(path.join(__dirname, 'beach.json'), JSON.stringify(layout, null, 1));
console.log(`beach.json: ${walls.length} walls, ${low.length} low, ${crates.length} crates, ${barrels.length} barrels, ${pickups.length} pickups, ${decor.length} decor`);
