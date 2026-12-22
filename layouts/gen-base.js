// node layouts/gen-base.js  ->  layouts/base.json
// The army base: 300 x 190 m inside the fence (five times the roundhouse yard each way), with
// 1.1 km of open desert air round it for the jets. Under a colossal statue of the Leader in the
// middle, the two halves face each other. The west half is described here; the game copies every
// item rotated 180 degrees, so the east half is the other side's mirror image.
// Items marked solo straddle the middle and are placed once.
//
// Each compound is drawn at its real size round an anchor, and only the anchor is spread out by
// SPREAD: buildings stay building-sized while the distances between them grow.
'use strict';
const fs = require('fs');
const path = require('path');

const n = (v) => Math.round(v * 10) / 10;
const D = Math.PI / 180;
const SPREAD = 2.5;

const walls = [], low = [], crates = [], barrels = [], lamps = [], spawns = [], pickups = [], decor = [], floors = [], vehicles = [];

// Coordinates inside sec() are given relative to the compound's old, compact plan.
let anchor = null;
const T = (x, y) => (anchor ? [anchor[0] * SPREAD + (x - anchor[0]), anchor[1] * SPREAD + (y - anchor[1])] : [x, y]);
const sec = (ax, ay, fn) => { anchor = [ax, ay]; fn(); anchor = null; };

const rect = (list, kind, x, y, w, h, a = 0, extra) => { [x, y] = T(x, y); list.push(Object.assign({ kind, x: n(x), y: n(y), w: n(w), h: n(h), a: n(a) }, extra || {})); };
const circ = (list, kind, x, y, r, extra) => { [x, y] = T(x, y); list.push(Object.assign({ kind, x: n(x), y: n(y), r }, extra || {})); };
const wall = (kind, x, y, w, h, a, extra) => rect(walls, kind, x, y, w, h, a, extra);
const cover = (kind, x, y, w, h, a, extra) => rect(low, kind, x, y, w, h, a, extra);
// Axis-aligned solid given by its edges.
const box = (kind, x0, y0, x1, y1, extra) => wall(kind, (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, 0, extra);
const crate = (x, y, s = 46, a = 0) => { [x, y] = T(x, y); crates.push({ x: n(x), y: n(y), s, a }); };
const barrel = (x, y) => { [x, y] = T(x, y); barrels.push({ x: n(x), y: n(y) }); };
const spawn = (x, y) => { [x, y] = T(x, y); spawns.push({ x: n(x), y: n(y) }); };
const pickup = (item, x, y) => { [x, y] = T(x, y); pickups.push({ item, x: n(x), y: n(y) }); };
const art = (kind, x, y, extra) => { [x, y] = T(x, y); decor.push(Object.assign({ kind, x: n(x), y: n(y) }, extra || {})); };
const floor = (kind, x, y, w, h, a = 0, extra) => { [x, y] = T(x, y); floors.push(Object.assign({ kind, x: n(x), y: n(y), w, h, a: n(a) }, extra || {})); };
const vehicle = (kind, x, y, a, extra) => { [x, y] = T(x, y); vehicles.push(Object.assign({ kind, x: n(x), y: n(y), a }, extra || {})); };
// A wall run from (x1,y1) to (x2,y2), thick t.
const run = (kind, x1, y1, x2, y2, t, extra) => {
  [x1, y1] = T(x1, y1); [x2, y2] = T(x2, y2);
  const save = anchor; anchor = null;
  wall(kind, (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1), t, Math.atan2(y2 - y1, x2 - x1) / D, extra);
  anchor = save;
};

// ---------------------------------------------------------------------------------------------
// Ground: two main roads cross under the statue; service roads link the compounds.
// ---------------------------------------------------------------------------------------------
floor('asphalt', 0, 0, 12000, 400, 0, { solo: true, lines: 'road' });
floor('asphalt', 0, 0, 400, 7600, 0, { solo: true, lines: 'road' });
floor('asphalt', -4300, -190, 280, 5380, 0, { lines: 'road' });   // west service road
floor('asphalt', -2650, -2500, 4700, 280, 0, { lines: 'road' });  // along the airfield
floor('asphalt', -2150, 2150, 4300, 280, 0, { lines: 'road' });   // past the barracks
// The runway along the north edge (the other side's along the south): 115 m of it.
floor('runway', -2575, -3075, 4550, 400, 0, { lines: 'runway' });
// The plaza round the statue.
floor('concrete', 0, 0, 2400, 2400, 0, { solo: true, lines: 'plaza' });

// ---------------------------------------------------------------------------------------------
// The Leader: a colossus on a stepped plinth in the middle of everything. solo: there is one.
// ---------------------------------------------------------------------------------------------
wall('plinth', 0, 0, 900, 900, 0, { solo: true });
circ(walls, 'statue', 0, 0, 230, { solo: true });
art('statue', 0, 0, { solo: true });
// A broken HESCO ring round the plaza, gaps on the four roads, and T-walls for cover.
for (const [a0, a1] of [[104, 166], [194, 256]]) {
  const R = 960, steps = 5;
  for (let i = 0; i < steps; i++) {
    const u0 = a0 + ((a1 - a0) * i) / steps, u1 = a0 + ((a1 - a0) * (i + 1)) / steps;
    run('hesco', R * Math.cos(u0 * D), R * Math.sin(u0 * D), R * Math.cos(u1 * D), R * Math.sin(u1 * D), 50);
  }
}
wall('blast', -520, 500, 130, 44, 45);
wall('blast', -520, -500, 130, 44, -45);
cover('sandbag', -580, 0, 34, 160, 0);
art('flag', -760, 300, {});
circ(walls, 'mast', -760, 300, 10);

// ---------------------------------------------------------------------------------------------
// 1. Air: a hardened aircraft shelter at the west end of the runway, the jet inside facing out.
// ---------------------------------------------------------------------------------------------
sec(-2060, -1230, () => {
  floor('concrete', -2070, -1230, 680, 560, 0, { lines: 'apron' });
  box('shelter', -2400, -1500, -2340, -980);      // back wall
  box('shelter', -2400, -1500, -1760, -1450);     // north wall
  box('shelter', -2400, -1010, -1760, -960);      // south wall
  // Its concrete arch: blocks only what rises above the jet's fin.
  wall('roof', -2060, -1230, 600, 440, 0, { base: 262, height: 320 });
  vehicle('jet', -2040, -1230, 0);
  box('blast', -1760, -1500, -1700, -1440);
  box('blast', -1760, -1020, -1700, -960);
  art('tirestack', -1690, -920);
  art('floodlight', -1680, -1560);
  crate(-2260, -1080); barrel(-2300, -1400); barrel(-2270, -1420);
  pickup('smg', -2200, -1080);
  spawn(-1640, -900);
});
// A hardstand on the far side of the runway: a second jet in the gold key livery, ready to roll on.
floor('concrete', -3000, -3540, 900, 460, 0, { lines: 'apron' });
vehicle('jet', -3000, -3550, 0, { livery: 'key' });
art('tirestack', -2480, -3700);
art('floodlight', -3520, -3720);
art('windsock', -3300, -2810);
art('runwaysign', -4700, -2830, { text: '27' });
art('runwaysign', -2600, -2830, { text: 'A2' });
art('runwaysign', -900, -2830, { text: 'A3' });

// ---------------------------------------------------------------------------------------------
// 2. Control tower and its crew hut, south of the runway.
// ---------------------------------------------------------------------------------------------
sec(-860, -900, () => {
  floor('concrete', -900, -880, 520, 360);
  wall('ctower', -860, -880, 200, 200);
  box('hq', -1080, -960, -960, -820);
  cover('jersey', -700, -760, 150, 34, 0);
  crate(-1010, -700); barrel(-700, -980);
  pickup('rifle', -900, -730);
});

// Fuel depot: two round tanks behind an earth berm, drums about.
sec(-400, -780, () => {
  circ(walls, 'fueltank', -500, -850, 80);
  circ(walls, 'fueltank', -300, -780, 60);
  run('berm', -620, -680, -180, -630, 44);
  barrel(-410, -660); barrel(-380, -690); barrel(-640, -900);
});

// ---------------------------------------------------------------------------------------------
// 3. Maintenance hall (west), open on the east with a wide door.
// ---------------------------------------------------------------------------------------------
sec(-2050, -590, () => {
  floor('concrete', -1960, -590, 700, 460);
  box('hall', -2310, -780, -2270, -400);          // back wall
  box('hall', -2310, -780, -1790, -740);          // north wall
  box('hall', -2310, -440, -1790, -400);          // south wall
  box('hall', -1830, -740, -1790, -680);          // door posts
  box('hall', -1830, -460, -1790, -440);
  wall('roof', -2050, -590, 520, 380, 0, { base: 200, height: 236 });
  cover('counter', -2240, -700, 120, 40, 0);
  wall('machine', -2220, -480, 70, 60, 0);
  crate(-1990, -700, 46); crate(-1942, -706, 46, 10); crate(-1970, -660, 40, 35);
  barrel(-2240, -620);
  wall('truck', -1560, -600, 300, 110, 0);
  pickup('shotgun', -2100, -560);
  spawn(-1700, -480);
});

// ---------------------------------------------------------------------------------------------
// 4. Tank park: a revetment of earth berms, the tank facing out east.
// ---------------------------------------------------------------------------------------------
sec(-2000, 430, () => {
  floor('concrete', -1960, 430, 700, 380, 0, { lines: 'bays' });
  run('berm', -2280, 240, -1700, 240, 60);
  run('berm', -2280, 620, -1760, 620, 60);
  run('berm', -2310, 240, -2310, 620, 60);
  vehicle('tank', -1980, 430, 0);
  art('tirestack', -2240, 340);
  art('tirestack', -2230, 520);
  cover('jersey', -1620, 320, 140, 34, 90);
  spawn(-1600, 520);
});

// ---------------------------------------------------------------------------------------------
// 5. Missile launcher compound (south-west corner): T-walls round a pad, open to the north.
// ---------------------------------------------------------------------------------------------
sec(-1850, 1170, () => {
  floor('concrete', -1850, 1180, 720, 640, 0, { lines: 'hazard' });
  run('blast', -2240, 860, -2240, 1480, 50);
  run('blast', -1460, 960, -1460, 1480, 50);
  run('blast', -2240, 1475, -1460, 1475, 50);
  vehicle('tel', -1850, 1150, -90);
  art('generator', -2130, 1340);
  wall('generator', -2130, 1340, 90, 60, 0);
  art('satdish', -1560, 1380);
  art('floodlight', -2200, 900);
  art('floodlight', -1500, 1000);
  cover('sandbag', -1640, 860, 150, 34, 0);
  pickup('launcher', -2050, 1350);
});

// ---------------------------------------------------------------------------------------------
// 6. Drone command post: two containers in an L and a pad beside them.
// ---------------------------------------------------------------------------------------------
sec(-1150, -450, () => {
  floor('concrete', -1100, -420, 480, 400);
  wall('container', -1180, -560, 240, 96, 0);
  wall('container', -1340, -420, 96, 240, 0);
  vehicle('drone', -1000, -360, 0);
  art('helipad', -1000, -360, { r: 110 });
  art('antenna', -1330, -600);
  circ(walls, 'mast', -1330, -600, 12);
  cover('sandbag', -1150, -270, 120, 34, 0);
  art('satdish', -1200, -470);
  spawn(-1250, -260);
});

// ---------------------------------------------------------------------------------------------
// 7. Barracks: two long blocks with an alley between.
// ---------------------------------------------------------------------------------------------
sec(-1200, 670, () => {
  floor('gravel', -1200, 670, 760, 600);
  box('barracks', -1450, 450, -950, 600);
  box('barracks', -1450, 740, -950, 890);
  art('flag', -880, 470);
  circ(walls, 'mast', -880, 470, 10);
  cover('bench', -1200, 670, 110, 24, 0);
  crate(-1400, 660); crate(-1000, 690, 40, 20);
  pickup('medkit', -1300, 680);
  spawn(-1520, 670);
});

// ---------------------------------------------------------------------------------------------
// 8. Radar site and the ammunition bunkers.
// ---------------------------------------------------------------------------------------------
sec(-620, 470, () => {
  circ(walls, 'radome', -620, 470, 95);
  art('radar', -620, 300);
  cover('sandbag', -480, 540, 34, 150, 0);
});
sec(-570, 1180, () => {
  floor('gravel', -620, 1180, 900, 460);
  wall('bunker', -760, 1150, 280, 190, 0);
  wall('bunker', -380, 1260, 220, 170, 0);
  cover('sandbag', -580, 1010, 160, 34, 0);
  barrel(-930, 1080); barrel(-900, 1110);
  pickup('medkit', -430, 1080);
});

// ---------------------------------------------------------------------------------------------
// 9. Checkpoint where the main road leaves the west compounds: HESCO, a chicane and a tower.
// ---------------------------------------------------------------------------------------------
sec(-1000, 0, () => {
  wall('hesco', -1000, -290, 420, 50, 0);
  wall('hesco', -1000, 290, 420, 50, 0);
  cover('jersey', -920, -110, 160, 34, 90);
  cover('jersey', -1080, 110, 160, 34, 90);
  wall('wtower', -1240, -380, 80, 80);
  cover('sandbag', -1240, -300, 120, 34, 0);
  art('floodlight', -760, -330);
  art('runwaysign', -760, 330, { text: 'STOP' });
});

// ---------------------------------------------------------------------------------------------
// 10. Container yard north of the main road: stacks in rows with lanes for people on foot.
// ---------------------------------------------------------------------------------------------
sec(-1440, -280, () => {
  floor('concrete', -1440, -300, 900, 420);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = -1740 + i * 300, y = -420 + j * 220;
    wall((i + j) % 2 ? 'container' : 'container2', x, y, 240, 96, 0);
  }
  wall('container', -1180, -330, 96, 240, 0);
  crate(-1600, -310); crate(-1560, -320, 40, 30); barrel(-1300, -200);
  pickup('smg', -1450, -310);
});

// ---------------------------------------------------------------------------------------------
// 11. Motor pool south of the main road: trucks under nets, a generator, fuel drums.
// ---------------------------------------------------------------------------------------------
sec(-1440, 320, () => {
  floor('gravel', -1440, 340, 860, 380);
  wall('truck', -1680, 300, 300, 110, 90);
  wall('truck', -1480, 300, 300, 110, 90);
  wall('truck', -1280, 300, 300, 110, 90);
  art('camonet', -1480, 300, { w: 700, h: 380, a: 0 });
  wall('generator', -1100, 420, 90, 60, 0);
  art('generator', -1100, 420);
  barrel(-1100, 330); barrel(-1080, 300); barrel(-1120, 290);
  cover('jersey', -1440, 480, 300, 34, 0);
});

// ---------------------------------------------------------------------------------------------
// 12. A forward tank position on the open ground towards the middle: berms open to the east.
// ---------------------------------------------------------------------------------------------
sec(-760, 260, () => {
  run('berm', -1000, 120, -620, 120, 60);
  run('berm', -1000, 400, -620, 400, 60);
  run('berm', -1030, 120, -1030, 400, 60);
  vehicle('tank', -820, 260, 0);
});

// ---------------------------------------------------------------------------------------------
// 13. Open ground between the compounds and the plaza: berms, HESCO and bunkers to fight over.
// ---------------------------------------------------------------------------------------------
run('berm', -2600, -1300, -2100, -1250, 60);
run('berm', -1500, 1400, -1000, 1500, 60);
run('berm', -700, -1600, -300, -1750, 60);
run('berm', -3400, 3000, -2800, 3150, 60);
run('berm', -5600, -500, -5600, 0, 60);
wall('hesco', -1700, -800, 300, 50, 30);
wall('hesco', -1500, 900, 50, 300, 0);
wall('hesco', -600, 3300, 360, 50, 0);
wall('hesco', -2200, 3130, 50, 300, 0);
wall('bunker', -1300, -1500, 280, 190, 20);
wall('bunker', -900, 2600, 280, 190, -10);
wall('truck', -2900, 900, 300, 110, 30);
wall('container2', -300, -1300, 240, 96, 90);
wall('container', -400, 1300, 96, 240, 0);
cover('jersey', -1900, 1000, 150, 34, 0);
cover('jersey', -2400, -900, 150, 34, 90);
cover('sandbag', -260, -700, 140, 34, 90);
cover('sandbag', -1100, -1100, 160, 34, 0);
wall('wtower', -5825, 1800, 80, 80);
wall('wtower', -650, 3735, 80, 80);
wall('wtower', -5825, -2300, 80, 80);
crate(-1650, -760); crate(-640, -1330); barrel(-2880, 980); barrel(-1460, 960);
art('tirestack', -2950, 820);
pickup('launcher', -1380, 1080);
pickup('bottle', -900, -1250);
pickup('rifle', -600, 2400);
pickup('medkit', -2700, -800);
// A few more guns out in the open between the compounds (each mirrored to the other half).
pickup('shotgun', -1900, 1070);
pickup('smg', -2330, -900);
pickup('rifle', -3300, 1250);
spawn(-2900, -1700);
spawn(-3300, 1500);

// Street lights along the main and service roads.
for (const x of [-5400, -4300, -3400, -2400, -1500]) art('streetlight', x, -250);
for (const x of [-4900, -3900, -2900, -1900]) art('streetlight', x, 250, { a: Math.PI });
for (const y of [-2100, -1000, 1000, 2000]) art('streetlight', -4120, y, { a: Math.PI / 2 });

// ---------------------------------------------------------------------------------------------
// 14. The Red Hangar, in the corner behind the launcher compound: a half-buried bay with a blast
// deflector at its back, open to the east onto a short strip of its own. The Red Comet stands in it.
// Nothing taller than a man stands on the line of the strip (y 3500) from here to the far half.
// ---------------------------------------------------------------------------------------------
floor('runway', -3760, 3500, 2720, 380, 0, { lines: 'comet' });
floor('concrete', -5490, 3500, 740, 500, 0, { lines: 'cometbay' });
wall('bastion', -5420, 3225, 600, 50);
wall('bastion', -5420, 3775, 600, 50);
// Everything fits under the slab, as in the aircraft shelter.
wall('bastionroof', -5420, 3500, 560, 600);
wall('deflector', -5790, 3500, 70, 360);
wall('berm', -5420, 3165, 600, 70);
wall('generator', -5650, 3281, 90, 60);
crate(-5560, 3724); barrel(-5510, 3728);
art('cometbay', -5420, 3500);
art('cometlights', -3760, 3500, { len: 2720, w: 380 });
art('runwaysign', -4960, 3735, { text: 'RC' });
art('floodlight', -5060, 3752);
pickup('medkit', -5620, 3680);
spawn(-4900, 3300);
vehicle('jet', -5400, 3500, 0, { livery: 'comet' });

const layout = {
  name: 'Army base', title: 'Army base', theme: 'base', symmetry: 'rotate',
  size: { w: 12000, h: 7600 },
  // Where jets, drones and missiles may go: a box of desert round the base, and how high.
  air: { w: 46000, h: 36000, ceiling: 10000 },
  knol: [],
  vehicles: { respawn: { tank: 30, jet: 40, drone: 20, tel: 45 } },
  half: { walls, low, crates, barrels, lamps, spawns, pickups, decor, vehicles },
  floors,
  base: {
    runway: { x1: -4850, x2: -300, y: -3075, w: 400 },
    fence: true,
  },
};
const out = path.join(__dirname, 'base.json');
fs.writeFileSync(out, JSON.stringify(layout, null, 1));
console.log('wrote', out, walls.length, 'walls', low.length, 'low', vehicles.length, 'vehicles per side');
