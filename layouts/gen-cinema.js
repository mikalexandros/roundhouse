// node layouts/gen-cinema.js  ->  layouts/cinema.json
// The Paramount-style picture palace on a closed-down high street, long abandoned: the Majestic.
// symmetry 'mirror': only the WEST half (x <= 0) is described, the game reflects it x -> -x.
// Items with solo: true are placed once (on the centre line, or a one-off on either side).
// Sim y grows to the south. 40 units = 1 m. The whole map is indoors: layout.ceilings closes it.
//
// Plan (north up):
//
//   +-----------+----+-----------------------------------+----+-----------+
//   | film vault|    |            SCREEN 1               |    |           |
//   |-----------| S  |   balcony + projection booth      | S  |  (mirror) |
//   |  loading  | t  |   9 raked rows, rising north      | t  |           |
//   |   bay     | a  |   stage, screen on the south wall | a  |           |
//   |-----------| i  |                                   | i  |           |
//   | office |boiler r |                                 | r  |           |
//   |-----------+----+-----------------------------------+----+-----------+
//   | service corridor                                                    |
//   +-----------+---------------------------------------------+-----------+
//   |   FOYER   |               GRAND LOBBY                   |   FOYER   |
//   | box office|   concession, chandelier, columns           |           |
//   +-----------+--------+----+------------------+----+-------+-----------+
//   | corridor           | S  |     SCREEN 2     | S  |                   |
//   +--------+-----------+ i  |  screen north    | i  +-----------+-------+
//   | party  | restrooms | d  |  rows rise south | d  | restrooms | party |
//   +--------+-----------+----+------------------+----+-----------+-------+
'use strict';
const fs = require('fs');
const path = require('path');

const n = (v) => Math.round(v * 10) / 10;
const walls = [], low = [], crates = [], barrels = [], spawns = [], pickups = [], decor = [], floors = [];
const shots = [];

const rect = (list, kind, x, y, w, h, a = 0, more) => list.push(Object.assign({ kind, x: n(x), y: n(y), w: n(w), h: n(h), a: n(a) }, more));
const box = (list, kind, x0, y0, x1, y1, more) => {
  // Axis-aligned box by its corners; one that crosses x = 0 is placed once, full width.
  if (x1 > 0 && !(x0 > 0)) { const m = Math.max(-x0, x1); x0 = -m; x1 = m; more = Object.assign({ solo: true }, more); }
  rect(list, kind, (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, 0, more);
};
const circ = (list, kind, x, y, r, more) => list.push(Object.assign({ kind, x: n(x), y: n(y), r }, more));
const art = (kind, x, y, more) => decor.push(Object.assign({ kind, x: n(x), y: n(y) }, more));

// A straight axis-aligned wall with openings.
// along 'x': on y = at from x = s to e; along 'y': on x = at from y = s to e. A piece reaching x = 0 is made solo.
// Opening types: door (lintel over), arch (high lintel), hole (broken through: a sill to climb and a ragged head),
// raised (a door up at a floor level: a ledge to it and a lintel over), port (a window: wall below and above).
const BINS = [[-984, 376], [-334, -250]], PLANTS = [[-980, -246], [-396, 376]], ROPES = [[-1240, -60], [-540, -150]];
const TROLLEYS = [[-1460, 120, 30], [560, -60, -40, true]];
const T = 16;
function run(along, at, s, e, H, openings, opt = {}) {
  const t = opt.t || T;
  const piece = (list, kind, a, b, more) => {
    if (b - a < 2) return;
    const m = Object.assign({ height: H }, more);
    if (opt.base && m.base === undefined) m.base = opt.base;
    if (along === 'x') box(list, kind, a, at - t / 2, b, at + t / 2, m);
    else box(list, kind, at - t / 2, a, at + t / 2, b, m);
  };
  let cur = s;
  for (const o of openings.slice().sort((p, q) => p.a - q.a)) {
    piece(walls, 'cwall', cur, o.a);
    const label = o.type;
    if (o.type === 'door') piece(walls, 'lintel', o.a, o.b, { base: (opt.base || 0) + (o.head || 100), label });
    else if (o.type === 'arch') piece(walls, 'lintel', o.a, o.b, { base: o.head || 132, label });
    else if (o.type === 'hole') { piece(walls, 'ledge', o.a, o.b, { height: o.sill, label }); piece(walls, 'lintel', o.a, o.b, { base: o.sill + (o.head || 92), label }); }
    else if (o.type === 'raised') { piece(walls, 'ledge', o.a, o.b, { height: o.sill, label }); piece(walls, 'lintel', o.a, o.b, { base: o.sill + 100, label }); }
    cur = o.b;
  }
  piece(walls, 'cwall', cur, e);
}
const op = (type, a, b, more) => Object.assign({ type, a, b }, more);

// ---------------------------------------------------------------------------------------------
// Heights (sim units). Ceilings close every room; walls reach the taller ceiling either side.
// ---------------------------------------------------------------------------------------------
const C1 = 440, CL = 320, CF = 300, C2 = 300, CC = 280, CS = 240;
const DECK_BASE = 150, DECK = 162;            // the balcony floor
const RISE = 6;                               // a stair tread or a raked row: a body steps it without jumping

// ---------------------------------------------------------------------------------------------
// SCREEN 1, the big house. Interior x -620..620, y -1000..-280. The screen hangs on the south wall
// (the lobby is behind it); nine rows rise to the north, the balcony overhangs the back of the stalls.
// ---------------------------------------------------------------------------------------------
const S1 = { x: 620, n: -1000, s: -280, stage: -380, front: -440, row: 44, rows: 9 };
// Stage across the room in front of the screen (75 cm), two flights of five steps up to it.
box(walls, 'stage', -620, S1.stage, 620, -280, { height: 30 });
for (let k = 1; k <= 5; k++) box(walls, 'step', -560, S1.front + 12 * (k - 1), -500, S1.front + 12 * k, { height: RISE * k });
// Speaker stacks at the stage corners (tall enough to stand on: a sky spot).
box(walls, 'speaker', -612, -322, -556, -284, { label: 'speaker' });
// Raked rows: row i from y = front - 44(i+1) to front - 44i, 6(i+1) high; the back aisle behind the last.
const rowY = (i) => [S1.front - S1.row * (i + 1), S1.front - S1.row * i];
for (let i = 0; i < S1.rows; i++) { const [a, b] = rowY(i); box(walls, 'tier', -620, a, 620, b, { height: RISE * (i + 1), label: 'row' + i }); }
const BACK1 = RISE * (S1.rows + 1);
box(walls, 'tier', -620, S1.n, 620, rowY(S1.rows - 1)[0], { height: BACK1, label: 'back' });
// Seats face south: the seat and its back on the north half of a row, the legroom on the south half.
// Sections: west x -560..-360, middle -290..290 (solo), with gaps where seats were torn out.
// gaps: per row, west-half x ranges with no seats (middle gaps are mirrored, so given on the west only).
const GAPS1 = {
  0: [[-470, -420]],
  1: [[-140, -88]],
  2: [],
  3: [[-560, -500], [-36, 0]],
  4: [[-250, -190]],
  5: [[-420, -360]],
  6: [[-140, -76]],
  7: [[-560, -490], [-40, 0]],
  8: [[-330, -290]],
};
function seatRow(y0, y1, h, sections, gaps, base) {
  for (const [s, e] of sections) {
    let cur = s;
    const cuts = gaps.filter(([a, b]) => b > s && a < e).sort((p, q) => p[0] - q[0]);
    for (const [a, b] of cuts) { if (a - cur > 20) box(walls, 'seats', cur, y0, Math.min(a, e), y1, Object.assign({ height: h }, base ? { base } : {})); cur = Math.max(cur, b); }
    if (e - cur > 20) {
      // A middle block that reaches x = 0 with a gap at the centre stays split, otherwise it is solo full width.
      box(walls, 'seats', cur, y0, e, y1, Object.assign({ height: h }, base ? { base } : {}));
    }
  }
}
for (let i = 0; i < S1.rows; i++) {
  const [a] = rowY(i);
  const gaps = GAPS1[i] || [];
  const midCut = gaps.some(([g0, g1]) => g1 >= 0);
  seatRow(a, a + 22, RISE * (i + 1) + 34, [[-560, -360], [-290, midCut ? 0 : 0.0001]], gaps);
}
// The balcony: a deck over the back of the stalls, three rows of seats on it, a parapet along its front
// with a stretch fallen into the stalls, and the projection booth at its back.
const BAL = { s: -760, n: S1.n };
box(walls, 'deck', -620, BAL.n, 620, BAL.s, { label: 'balcony' });
box(walls, 'parapet', -620, BAL.s - 10, -300, BAL.s, { label: 'parapet' });
box(walls, 'parapet', -190, BAL.s - 10, 190, BAL.s, { label: 'parapet' });
for (let r = 0; r < 3; r++) {
  const y0 = BAL.s - 54 - 44 * r;
  seatRow(y0, y0 + 22, DECK + 34, [[-560, -360], [-290, 0.0001]], r === 0 ? [[-300, -180]] : r === 2 ? [[-420, -380]] : [], DECK_BASE);
}
// Projection booth: x -160..160, y -1000..-910, walls stand on the deck.
const BOOTH = { x: 160, s: -910 };
run('x', BOOTH.s, -BOOTH.x - T / 2, 0, DECK + 110, [], { base: DECK_BASE });
run('y', -BOOTH.x, S1.n, BOOTH.s - T / 2, DECK + 110, [op('door', -990, -922)], { base: DECK_BASE });
// Wall between Screen 1 and its stair corridor: balcony door up at the deck, a hole broken through
// over rows 3 and 4, and the door in at the front by the stage.
run('y', -628, S1.n, -272, C1, [op('raised', -996, -924, { sill: DECK }), op('hole', -660, -600, { sill: 24 }), op('door', -460, -390)]);

// The organ console in the orchestra (the east side has an upright piano in the same place).
box(walls, 'counter', -470, -428, -380, -382, { height: 46, label: 'organ' });

// ---------------------------------------------------------------------------------------------
// Stair corridor beside Screen 1: x -760..-636. A flight of 27 treads climbs north to the balcony landing.
// ---------------------------------------------------------------------------------------------
const SC1 = { x0: -760, x1: -636, landing: -920, foot: -609.5, tread: 11.5 };
box(walls, 'step', SC1.x0, S1.n, SC1.x1, SC1.landing, { height: DECK, label: 'landing' });
for (let k = 1; k <= 27; k++) {
  const y1 = SC1.foot - SC1.tread * (k - 1), y0 = Math.max(SC1.landing, SC1.foot - SC1.tread * k);
  box(walls, 'step', SC1.x0, y0, SC1.x1, y1, { height: RISE * k });
}
run('y', -768, S1.n, -272, CC, [op('door', -580, -500), op('door', -384, -288)]);

// ---------------------------------------------------------------------------------------------
// The north wall of the lobby (Screen 1's screen wall) and the foyer.
// ---------------------------------------------------------------------------------------------
run('x', -272, -1600, -1008, CF, [op('door', -1480, -1380)]);
run('x', -272, -1008, -636, CL, [op('door', -752, -644)]);
run('x', -272, -636, 0, C1, []);

// ---------------------------------------------------------------------------------------------
// Service block, north-west: corridor (y -392..-280), office, boiler room, film vault, loading bay.
// ---------------------------------------------------------------------------------------------
run('x', -400, -1600, -776, CS, [op('door', -1320, -1220), op('door', -1000, -910)]);
run('x', -688, -1600, -776, CS, [op('door', -1500, -1410), op('door', -1010, -920)]);
run('y', -1192, S1.n, -408, CS, [op('door', -910, -820), op('door', -600, -516)]);
// Office: desk, filing cabinets, a safe.
box(walls, 'counter', -1480, -590, -1360, -540, { height: 36, label: 'desk' });
box(walls, 'cabinet', -1590, -672, -1546, -600, { label: 'filing' });
box(walls, 'cabinet', -1260, -672, -1210, -628, { label: 'safe', height: 56 });
box(low, 'furniture', -1590, -540, -1550, -430, { label: 'sofa' });
circ(low, 'furniture', -1424, -606, 10, { height: 24, label: 'deskchair' });
// Boiler room: the boiler, a switchboard, drums of heating oil.
circ(walls, 'tank', -1060, -600, 58, { label: 'boiler', height: 150 });
box(walls, 'cabinet', -800, -670, -786, -604, { label: 'switchboard', height: 120 });
barrels.push({ x: -850, y: -440 }, { x: -880, y: -452 });
// Film vault: steel shelving full of film cans (the wall run is tall enough to stand on).
box(walls, 'shelf', -1560, -992, -1240, -956, { label: 'shelf' });
box(walls, 'shelf', -1500, -850, -1300, -816, { label: 'shelf', height: 128 });
box(walls, 'shelf', -1590, -790, -1560, -710, { label: 'shelf', height: 128 });
crates.push({ x: -1260, y: -760, s: 44 }, { x: -1250, y: -720, s: 40, a: 12 });
// Loading bay: pallets, a stack of marquee-letter crates, a forklift.
box(walls, 'shelf', -900, -992, -800, -930, { label: 'cratestack', height: 132 });
box(walls, 'car', -1150, -960, -1070, -880, { label: 'forklift', height: 64 });
crates.push({ x: -860, y: -760, s: 46 }, { x: -812, y: -772, s: 44, a: 6 }, { x: -1140, y: -730, s: 44, a: -8 });
art('shutter', -980, -1000);

// ---------------------------------------------------------------------------------------------
// GRAND LOBBY: x -1000..1000, y -264..392.
// ---------------------------------------------------------------------------------------------
// Arches from the foyer.
run('y', -1008, -272, 400, CL, [op('arch', -220, -60, { head: 132 }), op('arch', 110, 330, { head: 132 })]);
// The south wall (Screen 2's screen wall): doors to the corridor and to Screen 2's side passage.
run('x', 400, -1600, -1008, CF, [op('door', -1480, -1380)]);
run('x', 400, -1008, 0, CL, [op('door', -940, -840), op('door', -536, -428)]);
// Concession stand against the north wall: the back bar, the glass-fronted counter.
box(walls, 'counter', -320, -264, 320, -228, { height: 44, label: 'backbar' });
box(walls, 'counter', -230, -150, 230, -116, { height: 40, label: 'counter' });
// The popcorn kettle and the drinks fountain stand on the back bar: they stop shots above it.
box(shots, 'cabinet', -170, -262, -110, -232, { base: 44, height: 120 });
// Marble columns.
circ(walls, 'column', -640, 0, 22);
circ(walls, 'column', -640, 260, 22);
circ(walls, 'column', -300, 280, 22);
// Arcade cabinets and a claw machine along the south wall, a sofa, a bench, a popcorn cart.
for (const x of [-800, -748, -696]) box(walls, 'cabinet', x - 22, 360, x + 22, 392, { label: 'arcade' });
box(walls, 'standee', -650, 336, -594, 392, { label: 'claw' });
box(low, 'furniture', -360, 352, -230, 390, { label: 'sofa' });
circ(low, 'furniture', -480, 230, 36, { label: 'ottoman' });
box(walls, 'counter', -470, 96, -410, 136, { height: 44, label: 'cart' });
// Film standees (cardboard on easels).
rect(walls, 'standee', -470, -40, 56, 10, 25, { label: 'standee' });
rect(walls, 'standee', -840, 180, 56, 10, -60, { label: 'standee' });
// Fallen ceiling: a heap of plaster and lath under a hole in the lobby ceiling.
circ(walls, 'rubble', -250, 20, 46, { label: 'rubble' });
// The smaller things are solid too: stools at the counter, bins, urns, the posts of the rope queues, a trolley.
for (const x of [-190, -120, -50]) circ(low, 'furniture', x, -106, 8, { height: 31, label: 'stool' });
for (const [x, y] of BINS) circ(low, 'furniture', x, y, 9, { height: 40, label: 'bin' });
for (const [x, y] of PLANTS) circ(low, 'furniture', x, y, 13, { height: 40, label: 'plant' });
for (const [x, y] of ROPES) for (const k of [0, 1, 3]) circ(low, 'furniture', x + (k - 1.5) * 60, y, 6, { height: 40, label: 'stanchion' });
for (const [x, y, a, solo] of TROLLEYS) rect(low, 'furniture', x, y, 46, 24, a, Object.assign({ height: 58, label: 'trolley' }, solo ? { solo: true } : {}));

// ---------------------------------------------------------------------------------------------
// FOYER: x -1600..-1016, y -264..392. Boarded street doors on the west wall, the box office.
// ---------------------------------------------------------------------------------------------
box(walls, 'kiosk', -1365, 5, -1215, 115, { label: 'boxoffice' });
rect(walls, 'standee', -1150, -150, 56, 10, 70, { label: 'standee' });
box(walls, 'counter', -1600, -264, -1540, -150, { height: 44, label: 'coatcheck' });
box(low, 'bench', -1600, 180, -1570, 290, { label: 'bench' });
box(walls, 'standee', -1600, 6, -1546, 74, { label: 'photobooth', height: 130 });
// East foyer: the builders' model of the Majestic, in its glass case (the west side has the fallen chandelier).
box(walls, 'counter', 1372, -204, 1444, -152, { height: 60, label: 'model', solo: true });

// ---------------------------------------------------------------------------------------------
// SCREEN 2, the small house. Interior x -400..400, y 408..1000. Screen on the north wall (the lobby's),
// eight rows rising south. Half wrecked: torn screen, a hole in the roof, a sapling in the aisle.
// ---------------------------------------------------------------------------------------------
const S2 = { x: 400, n: 408, stage: 480, front: 540, row: 40, rows: 8 };
box(walls, 'stage', -400, 408, 400, S2.stage, { height: 24 });
for (let k = 1; k <= 4; k++) box(walls, 'step', -340, S2.front - 15 * k, -290, S2.front - 15 * (k - 1), { height: RISE * k });
const rowY2 = (i) => [S2.front + S2.row * i, S2.front + S2.row * (i + 1)];
for (let i = 0; i < S2.rows; i++) { const [a, b] = rowY2(i); box(walls, 'tier', -400, a, 400, b, { height: RISE * (i + 1), label: 'row' + i }); }
const BACK2 = RISE * (S2.rows + 1);
box(walls, 'tier', -400, rowY2(S2.rows - 1)[1], 400, 1000, { height: BACK2, label: 'back' });
const GAPS2 = { 0: [], 1: [[-200, -150]], 2: [[-340, -250]], 3: [[-130, -40]], 4: [], 5: [[-340, -290]], 6: [[-230, -160]], 7: [] };
for (let i = 0; i < S2.rows; i++) {
  const [, b] = rowY2(i);
  seatRow(b - 22, b, RISE * (i + 1) + 34, [[-340, -40]], GAPS2[i] || []);
}
// The digital projector that replaced the booth, on a flight case at the back.
box(walls, 'standee', -24, 930, 24, 978, { label: 'projector', height: 96, solo: true });
// The camp on the stage: a mattress and a chair; and the young tree that came up through the back row.
rect(low, 'furniture', 50, 445, 82, 38, 8.6, { solo: true, height: 36, label: 'campbed' });
circ(low, 'furniture', 120, 462, 9, { solo: true, height: 44, label: 'campchair' });
circ(walls, 'post', 120, 930, 6, { solo: true, height: 120, label: 'sapling' });
// Wall between Screen 2 and its side passage: the door by the stage, a hole over rows 3 and 4.
run('y', -408, 400, 1000, C2, [op('door', 480, 556), op('hole', 664, 736, { sill: 24 })]);
// Side passage x -540..-416: doors from the corridor and into the restrooms.
run('y', -548, 400, 1000, CC, [op('door', 420, 516), op('door', 820, 900)]);

// ---------------------------------------------------------------------------------------------
// South-west: corridor (y 408..520), the restrooms, the party room.
// ---------------------------------------------------------------------------------------------
run('x', 528, -1600, -556, CS, [op('door', -1300, -1200), op('door', -900, -800)]);
run('y', -1008, 528, 1000, CS, [op('door', 760, 840)]);
// Restroom cubicles along the south wall: partitions with open fronts.
for (let k = 0; k <= 4; k++) box(walls, 'stall', -984 + 72 * k - 3, 912, -984 + 72 * k + 3, 1000, { label: 'stall' });
box(walls, 'counter', -1000, 600, -968, 800, { height: 36, label: 'sinks' });
// Party room: round tables, a buffet table, a stack of chairs.
for (const [x, y] of [[-1440, 690], [-1200, 880], [-1420, 880], [-1130, 700]]) circ(walls, 'table', x, y, 42, { label: 'table' }); // the chairs are pushed in under them
box(walls, 'counter', -1590, 840, -1550, 990, { height: 36, label: 'buffet' });
box(walls, 'cabinet', -1100, 552, -1060, 592, { label: 'chairs', height: 80 });
box(low, 'furniture', -1594, 768, -1546, 816, { solo: true, height: 24, label: 'gifts' });
box(walls, 'cabinet', 1564, 768, 1600, 816, { solo: true, height: 84, label: 'coffin' });
// Ladies: the dressing counter and a chaise.
box(walls, 'counter', 556, 588, 582, 712, { solo: true, height: 32, label: 'vanity' });
rect(low, 'furniture', 830, 600, 92, 32, 17, { solo: true, height: 28, label: 'chaise' });

// ---------------------------------------------------------------------------------------------
// Pickups, spawns, the Knol.
// ---------------------------------------------------------------------------------------------
pickups.push(
  { x: -1290, y: -170, item: 'smg' },                  // foyer, north of the box office
  { x: -300, y: -410, item: 'shotgun' },               // Screen 1, the front by the stage
  { x: -470, y: -930, z: BACK1, item: 'rifle' },       // Screen 1, back aisle under the balcony
  { x: -190, y: 450, z: 24, item: 'ar' },              // Screen 2, on the stage
  { x: -930, y: -520, item: 'launcher' },              // boiler room
  { x: -1300, y: 690, item: 'ar' },                    // party room
  { x: -760, y: 720, item: 'smg' },                    // restrooms
  { x: -990, y: -820, item: 'rifle' },                 // loading bay
  { x: -700, y: 130, item: 'shotgun' },                // lobby, west
  { x: -1080, y: -336, item: 'medkit' },               // service corridor
  { x: -478, y: 950, item: 'medkit' },                 // Screen 2 side passage
  { x: -1420, y: -470, item: 'medkit' },               // office
);
const knol = [{ x: -330, y: -350, z: 30 }];             // centre stage in Screen 1, in the light of the film
const center = { x: 0, y: 90, item: 'ray' };          // under the chandelier
spawns.push({ x: -1490, y: -236 }, { x: -1530, y: 360 }, { x: -1520, y: -470 }, { x: -1520, y: 950 });

// ---------------------------------------------------------------------------------------------
// Floors (for the plan, footstep dust and the world's materials). One copy per side unless solo.
// ---------------------------------------------------------------------------------------------
const floor = (kind, x0, y0, x1, y1, more) => box(floors, kind, x0, y0, x1, y1, more);
floor('carpet', -620, S1.n, 620, -280, { room: 'screen1' });
floor('stagewood', -620, S1.stage, 620, -280);
floor('carpet', -1000, -264, 1000, 392, { room: 'lobby' });
floor('terrazzo', -1600, -264, -1016, 392, { room: 'foyer' });
floor('carpet', -400, 408, 400, 1000, { room: 'screen2' });
floor('stagewood', -400, 408, 400, S2.stage);
floor('lino', -760, S1.n, -636, -280, { room: 'stairs1' });
floor('lino', -540, 408, -416, 1000, { room: 'passage2' });
floor('lino', -1600, -392, -776, -280, { room: 'corridor' });
floor('lino', -1600, 408, -556, 520, { room: 'corridor' });
floor('boards', -1600, -680, -1200, -408, { room: 'office' });
floor('concrete', -1184, -680, -776, -408, { room: 'boiler' });
floor('concrete', -1600, -1000, -1200, -696, { room: 'vault' });
floor('concrete', -1184, -1000, -776, -696, { room: 'bay' });
floor('tile', -1000, 536, -556, 1000, { room: 'restroom' });
floor('boards', -1600, 536, -1016, 1000, { room: 'party' });

// Ceilings: boxes that cover the whole map without overlapping (west half; mirrored below).
const ceilWest = [
  [-636, S1.n, 0, -272, C1],
  [-776, S1.n, -636, -272, CC],
  [-1600, S1.n, -776, -272, CS],
  [-1008, -272, 0, 400, CL],
  [-1600, -272, -1008, 400, CF],
  [-548, 400, -408, 1000, CC],
  [-408, 400, 0, 1000, C2],
  [-1600, 400, -548, 1000, CS],
];
const ceilings = [];
for (const [x0, y0, x1, y1, h] of ceilWest) {
  if (x1 >= 0) ceilings.push({ x0, x1: -x0, y0, y1, h });
  else ceilings.push({ x0, x1, y0, y1, h }, { x0: -x1, x1: -x0, y0, y1, h });
}

// ---------------------------------------------------------------------------------------------
// Decor the world draws (no effect on play). Solo items differ between the two sides.
// ---------------------------------------------------------------------------------------------
art('chandelier', 0, 90, { solo: true, z: 300 });
art('organ', -425, -414, { solo: true });
art('piano', 425, -414, { solo: true });
art('camp', 50, 445, { solo: true });                // squatters on Screen 2's stage
art('sapling', 120, 930, { solo: true });             // through the rotten back row of Screen 2
art('party', -1300, 770, { solo: true, theme: 'birthday' });
art('party', 1300, 770, { solo: true, theme: 'horror' });
art('restroom', -780, 770, { solo: true, theme: 'gents' });
art('restroom', 780, 770, { solo: true, theme: 'ladies' });
for (const [x, y, a, solo] of TROLLEYS) art('cart', x, y, Object.assign({ a }, solo ? { solo: true } : {}));   // shopping trolleys
for (const [x, y] of ROPES) art('ropes', x, y);
for (const [x, y] of BINS) art('bin', x, y);
for (const [x, y] of PLANTS) art('plant', x, y);
art('photobooth', -1580, 40);
// Light shafts where the roof has gone: each holes the ceiling over it (x, y, size in sim units).
art('roofhole', -250, 20, { w: 130, h: 100, solo: true });
art('roofhole', 640, 150, { w: 90, h: 120, solo: true });
art('roofhole', 120, 820, { w: 150, h: 110, solo: true });
art('roofhole', -1380, -170, { w: 80, h: 70, solo: true });
art('roofhole', 1200, 760, { w: 90, h: 80, solo: true });
art('roofhole', -980, -860, { w: 120, h: 60, solo: true });
// Leaks: a puddle and the drip feeding it.
art('puddle', -250, 120, { r: 70 });
art('puddle', 130, 510, { r: 28, solo: true });
art('puddle', -310, -410, { r: 28 });
art('puddle', -760, 640, { r: 60, solo: true });
art('puddle', 980, -560, { r: 55, solo: true });

const layout = {
  name: 'Cinema',
  title: 'Cinema',
  theme: 'cinema',
  symmetry: 'mirror',
  size: { w: 3200, h: 2000 },
  ceilings,
  knol,
  center,
  half: { walls, low, shots, crates, barrels, spawns, pickups, decor },
  floors,
  cinema: {
    name: 'The Majestic',
    screen1: { x0: -430, x1: 430, z0: 66, z1: 426, y: -280, stage: S1.stage, front: S1.front, rows: S1.rows, row: S1.row, back: BACK1, gaps: GAPS1 },
    balcony: { s: BAL.s, n: BAL.n, base: DECK_BASE, top: DECK, booth: BOOTH },
    screen2: { x0: -300, x1: 300, z0: 52, z1: 292, y: 408, stage: S2.stage, front: S2.front, rows: S2.rows, row: S2.row, back: BACK2, gaps: GAPS2 },
    stairs: { x0: SC1.x0, x1: SC1.x1, landing: SC1.landing, foot: SC1.foot, tread: SC1.tread, n: 27 },
    heights: { C1, CL, CF, C2, CC, CS, deck: DECK },
  },
};

const out = path.join(__dirname, 'cinema.json');
fs.writeFileSync(out, JSON.stringify(layout, null, 1) + '\n');
console.log(`${out}: ${walls.length} walls, ${low.length} low, ${pickups.length} pickups, ${decor.length} decor, ${ceilings.length} ceilings`);
