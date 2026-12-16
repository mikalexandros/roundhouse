// node layouts/gen-roundhouse.js  ->  layouts/roundhouse.json
// One half is described here; the game copies every item rotated 180 degrees.
'use strict';
const fs = require('fs');
const path = require('path');

const D = Math.PI / 180;
const n = (v) => Math.round(v * 10) / 10;
const polar = (r, a) => [r * Math.cos(a * D), r * Math.sin(a * D)];
// Point in a stall's own frame: r along the axis, off across it (+ = clockwise).
const local = (a, r, off) => {
  const [x, y] = polar(r, a);
  return [x - off * Math.sin(a * D), y + off * Math.cos(a * D)];
};

const walls = [], low = [], crates = [], barrels = [], lamps = [], spawns = [], pickups = [], decor = [], tracks = [], floors = [];

const rect = (list, kind, x, y, w, h, a = 0) => list.push({ kind, x: n(x), y: n(y), w: n(w), h: n(h), a: n(a) });
const circ = (list, kind, x, y, r) => list.push({ kind, x: n(x), y: n(y), r });
const wall = (kind, x, y, w, h, a) => rect(walls, kind, x, y, w, h, a);
const cover = (kind, x, y, w, h, a) => rect(low, kind, x, y, w, h, a);
// Axis-aligned wall given by its edges.
const box = (kind, x0, y0, x1, y1) => wall(kind, (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, 0);
const crate = (x, y, s = 46, a = 0) => crates.push({ x: n(x), y: n(y), s, a });
const barrel = (x, y) => barrels.push({ x: n(x), y: n(y) });
const lamp = (x, y, r) => lamps.push({ x: n(x), y: n(y), r });
const spawn = (x, y) => spawns.push({ x: n(x), y: n(y) });
const pickup = (item, x, y) => pickups.push({ item, x: n(x), y: n(y) });
const art = (kind, x, y, w, h, a = 0, text) => decor.push(Object.assign({ kind, x: n(x), y: n(y), a: n(a), w, h }, text ? { text } : {}));
const track = (x1, y1, x2, y2) => tracks.push({ x1: n(x1), y1: n(y1), x2: n(x2), y2: n(y2) });
const floor = (kind, x, y, w, h, a = 0) => floors.push({ kind, x: n(x), y: n(y), w, h, a: n(a) });
const radialTrack = (a, r0, r1) => track(...polar(r0, a), ...polar(r1, a));

// ---------------------------------------------------------------------------
// 1. THE ENGINE SHED: a four-stall crescent, west to north (mirrored: east to south).
// ---------------------------------------------------------------------------
const R0 = 346, R1 = 592, T = 22;
const radial = (a, r0, r1) => wall('brick', ...polar((r0 + r1) / 2, a), r1 - r0, T, a);
// [angle, doorway from, doorway to]
// A wall that stops short of the back wall leaves the fitters' passage round its end.
for (const [a, g0, g1] of [[168.75, 488], [191.25, 488], [213.75, 408, 494], [236.25, 488], [258.75]]) {
  if (g1) { radial(a, R0, g0); radial(a, g1, R1); } else radial(a, R0, g0 || R1);
  wall('brick', ...polar(R0 + 8, a), 32, 32, a); // brick door pier
}
// Back walls. Stall 1 (west) is breached in the middle, stall 3 has lost its back wall.
const back = (a, off, len) => wall('brick', ...local(a, 583, off), len, 24, a + 90);
back(180, -92, 52);
back(180, 92, 52);
back(202.5, 0, 236);
back(247.5, 48, 138);

// Stall 1: the through road. A fitter's bench against the north wall.
cover('bench', ...local(180, 412, 62), 90, 24, 191.25);
// Stall 2: fitters' bay, lathe in the back corner.
wall('machine', ...local(202.5, 544, 62), 56, 50, 202.5);
// Stall 3: roofless, with the shotgun among the fallen stores.
crate(...local(225, 454, 58), 46, 236.25);
// Stall 4: a dead engine stands against the gable wall.
{
  const [x, y] = local(258.75, 504, -37);
  wall('loco', x, y, 142, 56, 258.75);
}

pickup('shotgun', ...local(225, 535, 22));
pickup('medkit', ...local(247.5, 540, -34));

for (const a of [180, 202.5, 225, 247.5]) {
  radialTrack(a, 232, a === 225 ? 660 : 566);
  floor('brickfloor', ...polar(470, a), 244, 178, a);
}
art('pit', ...polar(468, 180), 130, 34);
art('pit', ...polar(468, 202.5), 130, 34, 22.5);
art('stain', ...polar(430, 225), 90, 60, 45);
art('stain', ...polar(470, 180), 60, 40);
art('rubble', ...local(225, 610, 70), 80, 46, 45);
art('rubble', ...local(225, 600, -60), 60, 40);
art('rubble', ...local(180, 610, 0), 60, 70);
art('wheelset', ...local(202.5, 405, -30), 70, 30, 112.5);
art('pipes', ...local(202.5, 535, -10), 60, 18, 112.5);
art('cart', ...local(225, 405, 36), 60, 40, 45);
art('puddle', ...polar(660, 228), 100, 56, 30);
[180, 202.5, 225, 247.5].forEach((a, i) => art('sign', ...polar(378, a), 80, 26, 0, `ROAD ${i + 1}`));
lamp(...local(180, 556, -74), 250);
lamp(...local(236.25, 388, -15), 220);

// ---------------------------------------------------------------------------
// 2. THE BACK ROAD AND COALING STAGE, behind the shed (far west / far east).
// ---------------------------------------------------------------------------
wall('loco', -748, -18, 272, 62, 90);                 // yard engine screening the back doors
box('coal', -1100, -184, -1072, -56);               // retaining wall, gap in the middle
box('coal', -1100, 56, -1072, 184);
box('brick', -1086, -184, -992, -158);              // bay ends
box('brick', -1086, 158, -992, 184);
circ(walls, 'coal', -1040, -118, 42);
circ(walls, 'coal', -1044, 120, 36);
wall('boxcar', -893, -140, 150, 58, 94);            // loaded coal wagon
circ(walls, 'machine', -902, 96, 32);               // coaling crane
cover('flatbed', -1008, 280, 112, 46, -18);
barrel(-904, 148);
pickup('launcher', -852, 18);
track(-1200, -18, -760, -18);
track(-748, -300, -748, 300);
track(-902, -360, -902, 330);
floor('concrete', -1010, 0, 250, 390);
art('rubble', -990, -120, 60, 50);
art('stain', -970, 0, 150, 120);
art('stain', -1050, 60, 80, 100);
art('cart', -958, -40, 60, 40, 15);
art('puddle', -830, 30, 60, 130);
art('grass', -1175, 110, 40, 130);
art('sign', -984, -212, 120, 30, 0, 'COAL STAGE');
lamp(-905, -52, 260);
lamp(-704, -80, 190);

// ---------------------------------------------------------------------------
// 3. THE BOILER HOUSE (far north-west / south-east corner): smg.
// ---------------------------------------------------------------------------
box('brick', -1106, -624, -842, -602);              // north
box('brick', -1106, -624, -1084, -558);             // west, door
box('brick', -1106, -474, -1084, -422);
box('brick', -864, -624, -842, -562);               // east, door
box('brick', -864, -470, -842, -422);
box('brick', -1106, -444, -1014, -422);             // south, door
box('brick', -922, -444, -842, -422);
circ(walls, 'tank', -972, -568, 38);                // the old boiler
pickup('smg', -968, -492);
floor('concrete', -974, -523, 264, 202);
art('pipes', -1062, -528, 70, 18, 90);
art('stain', -965, -500, 110, 80);
art('rubble', -1140, -440, 60, 60);
art('sign', -974, -398, 140, 30, 0, 'BOILER HOUSE');
lamp(-1058, -466, 240);

// Ground between the boiler house, the coal stage and the shed.
box('boxcar', -1200, -318, -1096, -262);            // grounded van body against the wall
cover('sleepers', -978, -314, 116, 42, 12);
wall('boxcar', -620, -552, 176, 60, -56);           // wagon left on the back siding
circ(walls, 'tank', -730, -412, 32);                // water column
box('cabin', -716, -214, -648, -156);                // platelayers' hut beside the engine
barrel(-826, -634);
barrel(-1180, -244);
crate(-668, -727);
crate(-472, -549, 46, 35);
box('brick', -527, -750, -493, -668);               // buffer stop closes the wall-side lane
track(-690, -440, -560, -650);
art('rubble', -760, -660, 80, 50);
art('grass', -1150, -712, 90, 50);
art('grass', -620, -720, 90, 40);
art('wheelset', -900, -290, 70, 30, 20);
art('stain', -760, -360, 90, 70);
art('puddle', -730, -440, 70, 40);
art('signal', -720, -700, 20, 60);
lamp(-690, -470, 210);

// ---------------------------------------------------------------------------
// 4. THE SIDINGS (north edge / south edge): the long rifle roads.
// ---------------------------------------------------------------------------
wall('boxcar', -340, -653, 180, 58, -2);
wall('boxcar', 262, -655, 196, 58, 2);
wall('boxcar', 76, -494, 188, 60, 3);
wall('boxcar', 478, -512, 164, 60, -9);
crate(160, -648);
cover('flatbed', -60, -520, 0.01 + 0, 0.01, 0); low.pop();
pickup('medkit', -40, -690);                   // the loading bank: healing in the open
barrel(382, -492);
track(-1200, -716, -720, -716);
track(-520, -654, 1200, -654);
track(-110, -498, 640, -498);
track(640, -498, 800, -654);
floor('planks', -50, -704, 280, 86);
art('wheelset', 180, -580, 70, 30, 4);
art('stain', -160, -580, 130, 50);
art('grass', 440, -720, 130, 40);
art('grass', -200, -726, 80, 30);
art('puddle', 420, -585, 120, 44);
art('signal', 650, -712, 20, 60);
art('sign', 60, -722, 130, 28, 0, 'DOWN SIDINGS');
lamp(-170, -681, 260);
lamp(410, -553, 210);

// ---------------------------------------------------------------------------
// 5. WATER TOWER AND SIGNAL BOX (north-east / south-west).
// ---------------------------------------------------------------------------
circ(walls, 'tank', ...polar(400, 316), 70);        // water tower
wall('machine', 362, -282, 46, 40, 20);             // pump
box('cabin', 850, -636, 1052, -614);                // signal box: open to the west and south-east
box('cabin', 1030, -636, 1052, -468);
box('cabin', 850, -508, 952, -486);
wall('machine', 988, -600, 84, 30, 0);              // lever frame
pickup('rifle', 920, -556);                     // overlooks the whole length of the sidings
box('cabin', 548, -750, 616, -670);                  // sand house
cover('sandbag', 700, -560, 100, 26, -20);
wall('boxcar', 636, -344, 172, 60, -33);            // derailed wagon across the lead road
cover('sleepers', 495, -206, 112, 42, 16);
cover('sleepers', 718, -214, 108, 42, -10);
cover('sandbag', 862, -250, 26, 104, 14);
circ(walls, 'machine', 1152, -398, 44);             // sand drier
crate(478, -392, 44);
barrel(1130, -486);
floor('planks', 951, -561, 204, 152);
floor('concrete', ...polar(400, 316), 190, 190, 12);
radialTrack(315, 232, 640);
track(...polar(640, 315), 800, -498);
track(800, -498, 1200, -498);
radialTrack(270, 232, 470);
art('puddle', 250, -380, 80, 50);
art('stain', 640, -250, 100, 70);
art('rubble', 700, -390, 70, 50);
art('pipes', 1110, -415, 80, 18, 90);
art('grass', 1160, -640, 40, 90);
art('cart', 620, -180, 60, 40, -25);
art('wheelset', 560, -300, 70, 30, 55);
art('sign', 950, -662, 120, 28, 0, 'SIGNAL BOX');
art('sign', 305, -186, 80, 26, 0, 'WATER');
lamp(1014, -530, 230);
lamp(394, -262, 260);
lamp(700, -250, 220);

// ---------------------------------------------------------------------------
// 6. THE TURNTABLE APRON.
// ---------------------------------------------------------------------------
wall('cabin', ...polar(340, 292), 62, 52, 22);      // table driver's hut
art('sign', ...polar(286, 296), 140, 26, 0, 'MIND THE TABLE');
art('pipes', ...polar(300, 262), 70, 18, -8);
lamp(...polar(262, 250), 210);
lamp(...polar(262, 340), 190);

// ---------------------------------------------------------------------------
// Spawns: corners and back lanes, never in sight of the other team's.
// ---------------------------------------------------------------------------
spawn(-1150, -690);
spawn(-1150, 20);
spawn(1150, -690);
spawn(-430, -716);

// A lamp is either mounted (touching something) or a solid post with room to pass on every side.
// The renderer gives real lights to the listed copy first, so list every other one as its twin:
// that spreads the real lights over both halves of the yard.
lamps.forEach((l, i) => { if (i % 2) { l.x = -l.x; l.y = -l.y; } });

const layout = {
  name: 'Blackwater Roundhouse',
  turntable: { radius: 230, deckWidth: 104, period: 18, step: 45 },
  deckCover: [{ x: 116, y: -26, w: 44, h: 36 }],
  half: { walls, low, crates, barrels, lamps, spawns, pickups, decor },
  center: { item: 'ray' },
  tracks,
  floors,
};
fs.writeFileSync(path.join(__dirname, 'roundhouse.json'), JSON.stringify(layout, null, 1));
console.log('wrote roundhouse.json');
