// node layouts/gen-nimbus.js  ->  layouts/nimbus.json
// Cloudhouse: a cloister built out of cloud, on top of the clouds. The floor is z = 0 everywhere and gives a little
// (src/sky.js); past the last wall it simply goes on, so there is no edge to see, only a wind that turns you back.
// In the middle a round dais under a ring of light. Past it, one way round:
//   the terrace (west): 48 up, a gate at the head of its stairs, and the wave, a curved wall that breaks before it;
//   the nave (north-west): five bays of arches, and a round chapel off its side with a spring in it;
//   the organ (north): pipes of cloud that climb from knee-high to seven metres, a hop from one to the next;
//   the tower (south-west): four blocks that wind upwards, a bridge from the top, and the ramparts of the crescent;
//   the garden (south): a cloister round a spring.
// Two ways to move: over the floor, and over the tops. Two stairs of loose steps wind up from the dais to the islets,
// and the islets, bridges and ramparts hang together. Springs (round wells in the floor) throw you up there at once.
// symmetry 'rotate': only one half is described, the game turns it 180 degrees for the other. 40 units = 1 m.
'use strict';
const fs = require('fs');
const path = require('path');

const n = (v) => Math.round(v * 10) / 10;
const walls = [], low = [], spawns = [], pickups = [], wells = [];
const put = (list, kind, x, y, w, h, a, tall, more) => { const it = Object.assign({ kind, x: n(x), y: n(y), w: n(w), h: n(h), a: n(a || 0), height: tall }, more); list.push(it); return it; };
const round = (list, kind, x, y, r, tall, more) => { const it = Object.assign({ kind, x: n(x), y: n(y), r: n(r), height: tall }, more); list.push(it); return it; };

// ---------------------------------------------------------------------------------------------
// The middle: a dais of three round steps, and six tall columns that carry the ring (src/nimbus.js draws it).
// ---------------------------------------------------------------------------------------------
const RING = { r: 400, z: 340 };
for (const [r, h] of [[292, 6], [264, 12], [236, 18]]) round(low, 'cloudstep', 0, 0, r, h, { solo: true });
for (const a of [100, 160, 220]) { const q = a * Math.PI / 180; round(walls, 'spire', Math.cos(q) * RING.r, Math.sin(q) * RING.r, 29, RING.z); }
// A pair of low banks on it, off the lines between the columns.
put(low, 'pillow', -122, -78, 136, 36, 52, 58);

// The stair: loose steps that wind up round the outside of the columns, a hop apart, to the islet at the top.
const STAIR = [];
for (let i = 0; i < 5; i++) {
  const q = (196 + i * 13.5) * Math.PI / 180, r = 508 + i * 14, h = 34 + i * 32;
  STAIR.push([Math.cos(q) * r, Math.sin(q) * r, h]);
  // The first ones rest on the floor; the others hang.
  if (h < 100) round(low, 'pipe', Math.cos(q) * r, Math.sin(q) * r, 46, h, { label: 'stair' });
  else round(walls, 'islet', Math.cos(q) * r, Math.sin(q) * r, 48, h, { base: h - 34, label: 'stair' });
}

// ---------------------------------------------------------------------------------------------
// The west terrace: 48 up, seven steps from the east and a second, narrower flight round the south side.
// ---------------------------------------------------------------------------------------------
const TX = -1430, TW = 380, TH = 540, T = 48;
put(low, 'terrace', TX, 0, TW, TH, 0, T);
for (let i = 0; i < 7; i++) put(low, 'cloudstep', TX + TW / 2 + 10 + i * 20, -30, 20, 270, 0, T - 6 * (i + 1), { label: 'stair' });
for (let i = 0; i < 7; i++) put(low, 'cloudstep', TX - 50, TH / 2 + 10 + i * 20, 170, 20, 0, T - 6 * (i + 1), { label: 'stair' });
// Its back wall, a gate at the head of the stairs, and rails to lie behind.
put(walls, 'puff', TX - TW / 2 - 26, -10, 52, 470, 0, 226);
round(walls, 'spire', TX + TW / 2 - 36, -196, 26, 236);
round(walls, 'spire', TX + TW / 2 - 36, 136, 26, 236);
put(walls, 'arch', TX + TW / 2 - 36, -30, 44, 330, 0, 300, { base: 236, label: 'gate' });
put(low, 'pillow', TX + 88, 246, 170, 34, 0, T + 44);
put(low, 'pillow', TX - 10, -236, 190, 34, 0, T + 44);

// The wave: a wall that swells and breaks between the terrace and the middle. Its hollow side looks at the middle.
const WX = -700, WY = -10, WR = 300;
[[128, 96], [150, 150], [172, 196], [212, 212], [234, 160], [256, 104]].forEach(([a, h]) => { const q = a * Math.PI / 180; put(h > 120 ? walls : low, 'puff', WX + Math.cos(q) * WR, WY + Math.sin(q) * WR, 126, 52, a + 90, h, { label: 'wave' }); });
put(low, 'pillow', WX - 30, WY + 30, 46, 150, 12, 46);

// ---------------------------------------------------------------------------------------------
// The nave, north-west: two rows of arches with a lane down the middle, its west end closed by an apse.
// ---------------------------------------------------------------------------------------------
const NY = -800, ND = 140, bays = [-1290, -1075, -860, -645, -430];
for (const s of [-1, 1]) {
  const y = NY + s * ND;
  bays.forEach((x, i) => {
    // The south row is one pier short: a way out towards the middle.
    if (s > 0 && i === 4) return;
    put(walls, 'puff', x, y, 86, 48, 0, 184, { label: 'nave' });
    if (i < bays.length - 1 && !(s > 0 && i === 3)) put(walls, 'arch', x + 107.5, y, 136, 44, 0, 184, { base: 116, label: 'nave' });
  });
}
put(walls, 'puff', -1420, NY, 48, 232, 0, 184, { label: 'nave' });
put(low, 'pillow', -1180, NY - 20, 36, 118, 8, 44);
put(low, 'pillow', -750, NY + 8, 136, 36, 0, 42);
round(low, 'pillow', -520, NY - 20, 36, 46);
// The chapel: round, off the north row, a spring in the middle of it.
const HX = -967, HY = -1130;
[196, 232, 270, 308, 344].forEach((a, i) => { const q = a * Math.PI / 180; put(walls, 'puff', HX + Math.cos(q) * 158, HY + 40 + Math.sin(q) * 158, 104, 44, a + 90, i === 2 ? 214 : 160, { label: 'chapel' }); });
wells.push({ x: HX, y: HY + 44, r: 46, v: 620 });

// ---------------------------------------------------------------------------------------------
// The organ, north: pipes in a bent row, each a hop above the last.
// ---------------------------------------------------------------------------------------------
[[-300, -1010, 44, 36], [-226, -1066, 46, 72], [-136, -1090, 48, 110], [-46, -1074, 50, 150], [22, -1012, 50, 190], [36, -922, 52, 232]].forEach(([x, y, r, h]) => round(h > 120 ? walls : low, 'pipe', x - 62, y, r, h, { label: 'organ' }));
[[-90, -1180, 40, 262], [16, -1150, 44, 306], [108, -1070, 46, 340], [130, -966, 40, 286]].forEach(([x, y, r, h]) => round(walls, 'pipe', x - 62, y, r, h, { label: 'organ' }));

// ---------------------------------------------------------------------------------------------
// South-west: the crescent, a bay bent round a spring, open to the north-east. Its wall is a rampart.
// ---------------------------------------------------------------------------------------------
const CX = -810, CY = 700, CR = 246;
for (let i = 0; i < 7; i++) {
  const a = 50 + i * 28, q = a * Math.PI / 180;
  put(walls, 'puff', CX + Math.cos(q) * CR, CY + Math.sin(q) * CR, 134, 60, a + 90, 164, { label: 'crescent' });
}
wells.push({ x: CX - 40, y: CY + 26, r: 48, v: 610 });
put(low, 'pillow', CX + 176, CY - 226, 170, 36, -28, 44);
round(low, 'pillow', CX + 96, CY + 52, 38, 46);

// The tower: four heights that wind upwards, and a bridge from the last one to the ramparts.
[[-1500, 760, 42], [-1500, 892, 82], [-1368, 892, 122], [-1368, 760, 164]].forEach(([x, y, h]) => put(h > 120 ? walls : low, 'puff', x, y, 132, 132, 0, h, { label: 'tower' }));
put(walls, 'bridge', -1175, 745, 266, 84, -4, 164, { base: 126, label: 'tower' });

// ---------------------------------------------------------------------------------------------
// The garden, south: four corner columns, low walls between them, a gap in every side, a spring in the middle.
// ---------------------------------------------------------------------------------------------
const GX = -338, GY = 960, GH = 170;
for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) round(walls, 'spire', GX + i * GH, GY + j * GH, 20, 176);
for (const e of [-1, 1]) for (const g of [-1, 1]) { put(low, 'pillow', GX + g * 104, GY + e * GH, 96, 32, 0, 44, { label: 'garden' }); put(low, 'pillow', GX + e * GH, GY + g * 104, 32, 96, 0, 44, { label: 'garden' }); }
wells.push({ x: GX, y: GY, r: 46, v: 600 });

// ---------------------------------------------------------------------------------------------
// The lanes between: leaning banks that break the long lines, each at its own angle.
// ---------------------------------------------------------------------------------------------
put(walls, 'puff', -760, -480, 230, 54, 14, 160);
put(walls, 'puff', -1130, -420, 210, 52, 74, 150);
put(low, 'pillow', -400, -640, 170, 38, -12, 44);
put(walls, 'puff', -560, 372, 240, 52, -24, 146);
put(low, 'puff', -1010, 372, 100, 100, 32, 62);
put(low, 'pillow', -1240, 480, 130, 36, 40, 42);
put(walls, 'puff', -250, 660, 250, 52, 10, 152);
put(low, 'pillow', -1060, 160, 40, 130, -10, 44);
put(walls, 'puff', -640, 1130, 210, 52, -8, 150);
put(low, 'pillow', -1180, 1090, 150, 38, 18, 44);
put(low, 'puff', -1590, -560, 104, 104, 20, 66);
put(low, 'pillow', -100, -560, 150, 38, 24, 46);
put(low, 'pillow', 40, 560, 40, 130, 12, 44);

// Islets: they hang, you walk under them. The stair ends at the first; from there it goes from top to top.
round(walls, 'islet', -300, -640, 100, 212, { base: 172 });
put(walls, 'bridge', -478, -652, 224, 78, 4, 208, { base: 170 });
round(walls, 'islet', -640, -640, 78, 204, { base: 164 });
round(walls, 'islet', -967, -590, 92, 200, { base: 160 });
round(walls, 'islet', -560, 560, 92, 196, { base: 158 });
round(walls, 'islet', -1080, 290, 84, 190, { base: 150 });
wells.push({ x: -560, y: -360, r: 44, v: 620 });
wells.push({ x: -1170, y: -590, r: 44, v: 600 });
wells.push({ x: -1256, y: 372, r: 44, v: 600 });

// ---------------------------------------------------------------------------------------------
// Where fighters come in, and what lies about.
// ---------------------------------------------------------------------------------------------
for (const [x, y] of [[-1530, -120], [-1480, 150], [-1330, -800], [-1610, -420], [-1600, 430], [-1250, 1010], [-740, 720], [-700, -1100], [-1200, -1060], [-470, 1200]]) spawns.push({ x, y });
const item = (x, y, it, more) => pickups.push(Object.assign({ x, y, item: it }, more));
item(-1370, -20, 'ar', { z: T });
item(-1075, NY, 'smg');
item(-800, 610, 'shotgun');
item(-820, -20, 'rifle');
item(-1290, 620, 'rifle');
item(-570, -1050, 'launcher');
item(-470, 110, 'smg');
item(-338, 860, 'ar');
item(-1490, 200, 'medkit', { z: T });
item(-645, NY + 22, 'medkit');
item(-560, 850, 'medkit');
item(-210, -960, 'medkit');

const layout = {
  name: 'Cloudhouse', title: 'Cloudhouse', theme: 'nimbus', symmetry: 'rotate', size: { w: 3500, h: 2600 }, open: true,
  center: { x: 0, y: 0, z: 18, item: 'ray' },
  knol: [{ x: 120, y: -720 }],
  half: { walls, low, spawns, pickups },
  sky: { wells, wind: 90, ring: RING },
};
const out = path.join(__dirname, 'nimbus.json');
fs.writeFileSync(out, JSON.stringify(layout, null, 1) + '\n');
console.log(`${out}: ${walls.length} walls, ${low.length} low, ${wells.length} springs, ${spawns.length} spawns, ${pickups.length} pickups`);
