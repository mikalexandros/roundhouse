// Turns a layout description (one half, copied to the other side) into obstacles.
// Layout keys: name, title, theme ('roundhouse' | 'beach' | 'base' | 'cinema' | 'plumb' | 'nimbus'), symmetry ('rotate' = 180-degree copy,
// the default; 'mirror' = reflected x -> -x, the half is the west side), turntable (omit for none),
// center (omit or null for none), knol [{x,y}], size {w,h}, deckCover, half {...}, ceilings [{x0,x1,y0,y1,h}]
// (indoor maps: flat ceilings over the whole floor), plus free theme data. Pickups may carry z (a raised floor).
// Any item with solo: true is placed once, with no copy. Any wall or low item may set base and height.
// open: true leaves out the outer walls: past the edge there is nothing. plumb: the two plates of the map where
// gravity turns over (src/gravity.js); there an item with up: true belongs to the upper one, whose floor is its
// underside. sky: the springs and the wind of the map in the clouds (src/sky.js).
(function (RH) {
  'use strict';

  const W = 2400, H = 1500;
  const PLAYER_R = 18;
  const CELL = 20;

  // Heights in units (40 = 1 m). Eye level is 64: anything lower can be seen and shot over.
  // A player can jump onto anything 80 or lower (sim.js STAND_H); taller things are walls from the side
  // but can be stood on once reached from above. Base lifts a solid off the floor
  // so it can be walked and shot under (a body is 74 tall).
  const KINDS = {
    brick:    { move: true, height: 128 },
    boxcar:   { move: true, height: 136 },
    loco:     { move: true, height: 140 },
    coal:     { move: true, height: 76 },
    tank:     { move: true, height: 128 },
    cabin:    { move: true, height: 120 },
    machine:  { move: true, height: 84 },
    sleepers: { move: true, height: 34 },
    sandbag:  { move: true, height: 34 },
    bench:    { move: true, height: 36 },
    flatbed:  { move: true, height: 40 },
    crate:    { move: true, height: 78 },
    barrel:   { move: true, height: 44 },
    post:     { move: true, height: 128 },
    // Openings: a sill under a window can be shot over and stood on; a lintel spans the top of
    // a window or door and floats, so it blocks only what is above 100.
    sill:     { move: true, height: 38 },
    lintel:   { move: true, height: 132, base: 100 },
    // Beach house.
    plank:    { move: true, height: 132 }, // timber house wall
    stone:    { move: true, height: 48 },  // low sea wall: cover to shoot over, can be jumped onto
    dune:     { move: true, height: 40 },  // sand bank, can be jumped onto
    boat:     { move: true, height: 34 },  // upturned rowboat, can be jumped onto
    hull:     { move: true, height: 70 },  // beached boat hull, chest-high cover
    shack:    { move: true, height: 132 }, // lifeguard tower or boathouse wall
    counter:  { move: true, height: 36 },  // kitchen counter or table
    furniture:{ move: true, height: 30 },  // sofa, bed
    fence:    { move: true, height: 34 },  // picket fence
    pile:     { move: true, height: 128 }, // pier pile (round)
    rock:     { move: true, height: 56 },  // boulder (round)
    palm:     { move: true, height: 128 }, // palm trunk (round)
    car:      { move: true, height: 58 },  // abandoned car
    chimney:  { move: true, height: 128 },
    // Beach house openings: the head of a door or window floats at 104, so a body (74) standing
    // on a 24-high window sill still fits under it and can climb through.
    header:   { move: true, height: 132, base: 104 },
    rail:     { move: true, height: 36 },  // veranda railing: see and shoot over, jump over
    pillar:   { move: true, height: 128 }, // veranda post
    ridge:    { move: true, height: 72 },  // tall dune: hides a standing player
    log:      { move: true, height: 20 },  // driftwood log
    table:    { move: true, height: 30 },
    low:      { move: true, height: 18 },  // coffee table, bath
    cabinet:  { move: true, height: 76 },  // fridge, wardrobe, bookcase
    pierdeck: { move: true, height: 112, base: 100 }, // the pier deck: walk and shoot under it
    tower:    { move: true, height: 170, base: 110 }, // lifeguard hut on its legs
    // Army base.
    shelter:  { move: true, height: 300 },  // hardened aircraft shelter wall
    roof:     { move: true, height: 320, base: 262 }, // concrete arch or hall roof: everything fits under it
    blast:    { move: true, height: 160 },  // concrete T-wall
    ctower:   { move: true, height: 520 },  // air traffic control tower
    hq:       { move: true, height: 150 },  // small block building
    barracks: { move: true, height: 150 },  // long single-storey barracks block
    fueltank: { move: true, height: 200 },  // round fuel tank
    berm:     { move: true, height: 80 },   // earth bank
    hall:     { move: true, height: 236 },  // maintenance hall wall
    container:{ move: true, height: 104 },  // shipping container
    container2:{ move: true, height: 208 }, // two containers stacked
    hesco:    { move: true, height: 88 },   // wire-mesh blast barrier full of sand
    truck:    { move: true, height: 120 },  // parked army truck
    jersey:   { move: true, height: 32 },   // concrete road barrier
    wtower:   { move: true, height: 360 },  // guard tower
    mast:     { move: true, height: 600 },  // antenna or flag mast (round)
    radome:   { move: true, height: 260 },  // radar dome on its drum (round)
    bunker:   { move: true, height: 110 },  // earth-covered ammunition bunker
    generator:{ move: true, height: 60 },
    bastion:  { move: true, height: 300 },   // the Red Hangar's armoured side walls
    bastionroof: { move: true, height: 334, base: 262 }, // and the slab over them
    deflector:{ move: true, height: 150 },   // blast deflector behind the Red Comet
    plinth:   { move: true, height: 520 },  // the statue's stepped pedestal
    statue:   { move: true, height: 2120, base: 520 }, // the Leader himself: only aircraft and shells reach him
    // Cinema. walk: a floor to stand on (raked tiers, stairs, the stage, broken-wall sills). Bots path over
    // them (src/nav.js) as long as each step up is small; a body steps up 6 without jumping (sim.js collide).
    cwall:    { move: true, height: 440 },  // plastered masonry wall, as tall as the room it closes
    tier:     { move: true, height: 6, walk: true },   // one row of a raked auditorium floor
    step:     { move: true, height: 6, walk: true },   // a stair tread (solid down to the floor)
    stage:    { move: true, height: 30, walk: true },  // the stage in front of a screen
    ledge:    { move: true, height: 24, walk: true },  // the sill of a hole broken through a wall
    seats:    { move: true, height: 36 },   // a row of seats: crouch behind it, jump over it
    deck:     { move: true, height: 162, base: 150 }, // the balcony: walk on it and under it
    parapet:  { move: true, height: 198, base: 150 }, // the balcony's front wall
    kiosk:    { move: true, height: 120 },  // the box office
    column:   { move: true, height: 440 },  // round marble column (round)
    speaker:  { move: true, height: 170 },  // stage speaker stack
    shelf:    { move: true, height: 150 },  // steel shelving full of film cans
    stall:    { move: true, height: 84 },   // toilet cubicle partition
    rubble:   { move: true, height: 28 },   // fallen plaster and lath
    standee:  { move: true, height: 84 },   // cardboard film standee, or a claw machine
    // Plumb. Those on the upper plate hang from it: their base and height are given in the layout.
    plate:    { move: true, height: 0 },    // the plateau and the slab themselves
    kerb:     { move: true, height: 34 },   // the rail round every edge
    bar:      { move: true, height: 42 },   // low wall: crouch behind it, shoot over it
    block:    { move: true, height: 78 },   // solid block to climb
    fin:      { move: true, height: 150 },  // tall wall, wide enough to stand on
    beam:     { move: true, height: 168, base: 98 }, // the top of a wall with a slot through it
    pier:     { move: true, height: 520 },  // from one plate to the other
    loose:    { move: true, height: 130 },  // a wall that falls the way everything falls
    bob:      { move: true, height: 170 },  // the plumb bob on its line (round)
    // Cloudhouse: all of it cloud, thick enough to stop a shot.
    puff:     { move: true, height: 150 },  // a bank as tall as a wall, wide enough to stand on
    pillow:   { move: true, height: 44 },   // low bank: crouch behind it, shoot over it
    spire:    { move: true, height: 262 },  // column (round)
    arch:     { move: true, height: 176, base: 112 }, // the head of an arch
    islet:    { move: true, height: 190, base: 150 }, // a cloud that hangs over a lane (round)
    terrace:  { move: true, height: 48, walk: true }, // raised floor
    cloudstep:{ move: true, height: 6, walk: true },  // one step up to it
    pipe:     { move: true, height: 110 },            // a round pipe of cloud: the organ, and the first steps of the stair
    bridge:   { move: true, height: 164, base: 126 }, // a floor from one top to another
  };

  const DEG = Math.PI / 180;

  // Ladders: where a fighter who walks into the rungs climbs (src/sim.js climb). The ladder goes up the
  // first side of the obstacle (in this order, in its own frame: +h, -h, +w, -w for a box; +x, -x, +y,
  // -y for a round one) with room, inside the map, to stand in front of it and walk up to it; it runs from the floor to
  // the obstacle's top. face: how far the rungs stand off the wall. src/basemap.js draws them from this list.
  const LADDER_KINDS = { wtower: 20, fueltank: 10 };
  function laddersOf(statics, w, h) {
    const out = [];
    for (const o of statics) {
      const face = LADDER_KINDS[o.kind];
      if (!face) continue;
      const a = o.circle ? 0 : o.a || 0, c = Math.cos(a), s = Math.sin(a);
      const sides = o.circle ? [[1, 0, o.r], [-1, 0, o.r], [0, 1, o.r], [0, -1, o.r]] : [[0, 1, o.h / 2], [0, -1, o.h / 2], [1, 0, o.w / 2], [-1, 0, o.w / 2]];
      const clear = (x, y) => Math.abs(x) < w / 2 - 24 && Math.abs(y) < h / 2 - 24 && !statics.some((q) => q !== o && !q.bound && q.height > 6 && RH.circleTouches(x, y, 24, q));
      let pick = null;
      for (const [lx, lz, d] of sides) {
        const nx = lx * c - lz * s, ny = lx * s + lz * c, x = o.x + nx * (d + face), y = o.y + ny * (d + face);
        if (clear(x + nx * 15, y + ny * 15) && clear(x + nx * 55, y + ny * 55)) { pick = { x, y, nx, ny }; break; }
      }
      if (!pick) continue;
      out.push(Object.assign(pick, { z0: 0, top: o.height, face, half: 12, kind: o.kind }));
    }
    return out;
  }

  function makeRect(kind, x, y, w, h, a, extra) {
    const o = Object.assign({ kind, x, y, w, h, a, pts: RH.rectPts(x, y, w, h, a) }, KINDS[kind], extra);
    o.bbox = RH.bboxOf(o);
    return o;
  }

  function makeCircle(kind, x, y, r, extra) {
    const o = Object.assign({ kind, x, y, r, circle: true }, KINDS[kind], extra);
    o.bbox = RH.bboxOf(o);
    return o;
  }

  // Calls fn(item, x, y, angleRadians, side) for an item and its copy on the other side.
  function eachSide(layout, list, fn) {
    const mirror = layout.symmetry === 'mirror';
    for (const item of list || []) {
      const a = (item.a || 0) * DEG;
      fn(item, item.x, item.y, a, 0);
      if (item.solo) continue;
      if (mirror) fn(item, -item.x, item.y, Math.PI - a, 1);
      else fn(item, -item.x, -item.y, a + Math.PI, 1);
    }
  }

  // Same, but hands over plain copies with x, y, a (degrees) and x1..y2 already moved. For drawing.
  function eachCopy(layout, list, fn) {
    const mirror = layout.symmetry === 'mirror';
    for (const it of list || []) {
      fn(it, 0);
      if (it.solo) continue;
      const m = Object.assign({}, it);
      if (mirror) {
        if (it.x !== undefined) { m.x = -it.x; m.a = it.kind === 'sign' ? it.a || 0 : 180 - (it.a || 0); m.flip = true; }
        if (it.x1 !== undefined) { m.x1 = -it.x1; m.x2 = -it.x2; }
      } else {
        if (it.x !== undefined) { m.x = -it.x; m.y = -it.y; m.a = it.kind === 'sign' ? it.a || 0 : (it.a || 0) + 180; }
        if (it.x1 !== undefined) { m.x1 = -it.x1; m.y1 = -it.y1; m.x2 = -it.x2; m.y2 = -it.y2; }
      }
      fn(m, 1);
    }
  }

  // Only what was given in the layout; base and height overrides are optional.
  function shape(it, side) {
    const extra = { side, label: it.label };
    if (it.up) extra.up = true;
    if (it.base !== undefined) extra.base = it.base;
    if (it.height !== undefined) extra.height = it.height;
    return extra;
  }

  function build(layout) {
    const half = layout.half || {};
    const theme = layout.theme || 'roundhouse';
    const size = layout.size || {};
    const w = size.w || W, h = size.h || H;
    const tt = layout.turntable ? Object.assign({ radius: 230, deckWidth: 100, period: 18, step: 45 }, layout.turntable) : null;
    const statics = [];
    const crates = [];
    const barrels = [];
    const lamps = [];
    const spawns = [];
    const pickups = [];
    const decor = [];
    const mirror = layout.symmetry === 'mirror';
    const both = (list, fn) => eachSide(layout, list, fn);

    both(half.walls, (it, x, y, a, side) => {
      const kind = KINDS[it.kind] ? it.kind : 'brick';
      if (it.r) statics.push(makeCircle(kind, x, y, it.r, shape(it, side)));
      else statics.push(makeRect(kind, x, y, it.w, it.h, a, shape(it, side)));
    });
    both(half.low, (it, x, y, a, side) => {
      const kind = KINDS[it.kind] ? it.kind : 'sandbag';
      if (it.r) statics.push(makeCircle(kind, x, y, it.r, shape(it, side)));
      else statics.push(makeRect(kind, x, y, it.w, it.h, a, shape(it, side)));
    });
    both(half.crates, (it, x, y, a, side) => {
      const s = it.s || 46;
      crates.push(makeRect('crate', x, y, s, s, a, { side, hp: 60, maxHp: 60, dead: false, respawn: 0 }));
    });
    both(half.barrels, (it, x, y, a, side) => {
      barrels.push(makeCircle('barrel', x, y, 15, { side, hp: 24, maxHp: 24, dead: false, respawn: 0 }));
    });
    both(half.lamps, (it, x, y, a, side) => {
      lamps.push({ x, y, r: it.r || 220, side });
      // Lamp posts are thin but solid, unless the lamp is mounted on something.
      if (!statics.some((o) => RH.circleTouches(x, y, 24, o))) statics.push(makeCircle('post', x, y, 6, { side }));
    });
    both(half.spawns, (it, x, y, a, side) => spawns.push(it.up ? { x, y, side, up: true } : { x, y, side }));
    both(half.pickups, (it, x, y, a, side) => pickups.push(it.up ? { x, y, z: it.z || 0, item: it.item, side, up: true } : { x, y, z: it.z || 0, item: it.item, side }));
    // Shot blockers: things drawn solid that stop bullets and sight lines but do not block walking
    // (chairs, a toilet, a washing machine). Each is a solid with its own height (and base).
    const shots = [];
    both(half.shots, (it, x, y, a, side) => {
      const kind = KINDS[it.kind] ? it.kind : 'low';
      if (it.r) shots.push(makeCircle(kind, x, y, it.r, shape(it, side)));
      else shots.push(makeRect(kind, x, y, it.w, it.h, a, shape(it, side)));
    });
    both(half.decor, (it, x, y, a, side) => decor.push(Object.assign({}, it, { x, y, a, side, flip: mirror && side === 1 })));
    // Machines that can be driven or flown (the army base): where each waits and which side it is on.
    const vehicles = [];
    both(half.vehicles, (it, x, y, a, side) => vehicles.push({ kind: it.kind, x, y, a: RH.wrapAngle(a), side, livery: it.livery }));

    // The Knol-powerblast; in the roundhouse it waits on the line north and south of the table.
    const knol = layout.knol || (theme === 'roundhouse' ? [{ x: 20, y: -340 }] : []);
    both(knol, (it, x, y, a, side) => pickups.push({ x, y, z: it.z || 0, item: 'knol', side }));

    if (layout.center) pickups.push({ x: layout.center.x || 0, y: layout.center.y || 0, z: layout.center.z || 0, item: layout.center.item || 'ray', side: 0, center: true });

    // Cover that rides on the turntable deck, given in deck-local coordinates.
    const deckCover = [];
    if (tt) {
      for (const it of layout.deckCover || []) {
        deckCover.push({ lx: it.x, ly: it.y, w: it.w, h: it.h, kind: it.kind || 'cabin' });
        deckCover.push({ lx: -it.x, ly: -it.y, w: it.w, h: it.h, kind: it.kind || 'cabin' });
      }
    }

    const edge = 60;
    // Indoors (a map with ceilings) the outer walls reach the roof, so no shot leaves over them.
    const bh = layout.ceilings ? { bound: true, height: 2000 } : { bound: true };
    const bounds = layout.open ? [] : [
      makeRect('brick', 0, -h / 2 - edge / 2, w + edge * 2, edge, 0, bh),
      makeRect('brick', 0, h / 2 + edge / 2, w + edge * 2, edge, 0, bh),
      makeRect('brick', -w / 2 - edge / 2, 0, edge, h, 0, bh),
      makeRect('brick', w / 2 + edge / 2, 0, edge, h, 0, bh),
    ];

    // Where loot may lie, from the survey (src/places.js), if that was made of this very layout.
    const own = pickups.find((p) => !p.center && p.item !== 'medkit' && p.item !== 'knol'), list = RH.PLACES && RH.PLACES[theme];
    const places = own && list && list[0].x === own.x && list[0].y === own.y && list[0].away.length === spawns.length ? list : null;

    return {
      places,
      name: layout.name || 'Roundhouse', title: layout.title || layout.name || 'Roundhouse', theme,
      symmetry: mirror ? 'mirror' : 'rotate', w, h, turntable: tt, layout,
      statics: bounds.concat(statics), shots, crates, barrels, lamps, spawns, pickups, decor, deckCover, ladders: laddersOf(statics, w, h),
      tracks: layout.tracks || [], floors: layout.floors || [], vehicles, roofs: roofsOf(layout),
      // Where things in the air may go (jets, drones, missiles); the fence otherwise.
      air: layout.air ? { w: layout.air.w, h: layout.air.h, ceiling: layout.air.ceiling } : null,
      plumb: layout.plumb ? platesOf(layout) : null,
      sky: layout.sky ? skyOf(layout) : null,
    };
  }

  // Cloudhouse: its springs, copies and all, and how far in from the edge the wind turns you back.
  function skyOf(layout) {
    const wells = [];
    eachSide(layout, layout.sky.wells, (it, x, y, a, side) => wells.push({ x, y, r: it.r, v: it.v, side }));
    return { wells, wind: layout.sky.wind || 90, ring: layout.sky.ring || { r: 322, z: 300 } };
  }

  // The two plates of Plumb as solids (each one outline, its round hole cut in along a slit), its loose walls, its
  // two lifts and its high loot, copies and all.
  function platesOf(layout) {
    const P = layout.plumb, C = P.ceil, out = { ceil: C, thick: P.thick, well: P.well, low: P.low, up: P.up, rail: P.rail, plates: [], loose: [], columns: [], sky: [] };
    const plate = (pts, base, height, up) => {
      const o = Object.assign({ kind: 'plate', x: 0, y: 0, a: 0, pts }, KINDS.plate, { base, height, plate: true, up });
      o.bbox = RH.bboxOf(o);
      out.plates.push(o);
    };
    plate(P.plateau, -P.thick, 0, false);
    plate(P.slab, C, C + P.thick, true);
    eachSide(layout, P.loose, (it, x, y, a, side) => out.loose.push({ x, y, w: it.w, h: it.h, a, side, tall: it.tall }));
    eachSide(layout, P.columns, (it, x, y, a, side) => out.columns.push({ x, y, r: it.r, side }));
    eachSide(layout, P.sky, (it, x, y, a, side) => out.sky.push({ x, y, z: it.z, side, up: !!it.up }));
    return out;
  }

  // Pitched roofs that are drawn but are no solids: thin sheets that stop shots (sim.js), and walkable surfaces for
  // feet that get up there (Spring Boots). Each is a box x0..x1, y0..y1 whose top runs straight from h0
  // at y0 to h1 at y1, minus an optional hole. The numbers follow the drawn roofs in src/beach.js. The
  // walkable part stops at the wall line, where the roof is already above the 132-high wall tops, so
  // the walls never push a body off the roof and nobody hugging a wall bumps their head on the eave.
  // gables: the x of the end walls, whose triangles over the 132-high wall stop a body (sim.js collide).
  function roofsOf(layout) {
    const out = [], b = layout.beach;
    // Flat ceilings of an indoor map (the cinema): boxes that do not overlap, each with its height. Shots stop
    // on them and nobody jumps or flies through; ceiling: true keeps them out of the sky spots' way.
    for (const c of layout.ceilings || []) out.push({ x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, h0: c.h, h1: c.h, hole: null, ceiling: true });
    if (b && b.house) {
      // Main gable: eave 134.4 at the walls, pitch 0.5 rad, ridge east-west (249 at the top).
      const hs = b.house, eave = 134.4, t = Math.tan(0.5);
      const ry = (hs.n + hs.s) / 2, ridge = eave + (t * (hs.s - hs.n)) / 2;
      const hole = b.roofHole || null;
      const gables = [-hs.x, hs.x];
      out.push({ x0: -hs.x, x1: hs.x, y0: hs.n, y1: ry, h0: eave, h1: ridge, hole, gables });
      out.push({ x0: -hs.x, x1: hs.x, y0: ry, y1: hs.s, h0: ridge, h1: eave, hole, gables });
      // The veranda's lean-to (no walls under it, only posts), from just under the eave down to its front beam.
      if (hs.veranda) out.push({ x0: -hs.x - 8, x1: hs.x + 8, y0: hs.s, y1: hs.veranda + 6, h0: 129.6, h1: 104.8, hole: null });
    }
    for (const f of layout.floors || []) {
      if (f.kind !== 'boathouse') continue;
      // Boathouse gable: eave 134, pitch 0.42, ridge east-west; 136.7 at the walls, 168 at the ridge.
      const t = Math.tan(0.42), edge = 134 + t * 6, ridge = 134 + t * (f.h / 2 + 6);
      for (const sx of [-1, 1]) {
        const x0 = sx * f.x - f.w / 2, x1 = sx * f.x + f.w / 2;
        out.push({ x0, x1, y0: f.y - f.h / 2, y1: f.y, h0: edge, h1: ridge, hole: null, gables: [x0, x1] });
        out.push({ x0, x1, y0: f.y, y1: f.y + f.h / 2, h0: ridge, h1: edge, hole: null, gables: [x0, x1] });
      }
    }
    return out;
  }

  // Height of a roof's top over (x, y), or null off it (or over its hole).
  function roofTop(r, x, y) {
    if (x < r.x0 || x > r.x1 || y < r.y0 || y > r.y1) return null;
    const h = r.hole;
    if (h && x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1) return null;
    return r.h0 + ((r.h1 - r.h0) * (y - r.y0)) / (r.y1 - r.y0);
  }

  // The lowest ceiling over (x, y), or Infinity outdoors.
  function ceilingAt(arena, x, y) {
    let c = Infinity;
    for (const r of arena.roofs || []) if (r.ceiling && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) c = Math.min(c, r.h0);
    return c;
  }

  function deckObstacles(arena, angle) {
    if (!arena.turntable) return [];
    const c = Math.cos(angle), s = Math.sin(angle);
    return arena.deckCover.map((d) =>
      makeRect(d.kind, d.lx * c - d.ly * s, d.lx * s + d.ly * c, d.w, d.h, angle, { deck: true, height: 90 }));
  }

  // Is (x,y) on the turntable deck for the given angle? margin shrinks the deck.
  function onDeck(tt, x, y, angle, margin) {
    if (!tt) return false;
    const c = Math.cos(angle), s = Math.sin(angle);
    const lx = x * c + y * s, ly = -x * s + y * c;
    return Math.abs(ly) <= tt.deckWidth / 2 - (margin || 0) && Math.abs(lx) <= tt.radius + 30;
  }

  // Keeps a body out of the pit unless it is on the deck. No table, no pit.
  function pitPush(tt, p, angle) {
    if (!tt) return false;
    const rim = tt.radius + 6;
    const d = RH.hypot(p.x, p.y);
    if (d >= rim) return false;
    const c = Math.cos(angle), s = Math.sin(angle);
    const lx = p.x * c + p.y * s, ly = -p.x * s + p.y * c;
    const lim = tt.deckWidth / 2 - 8;
    if (Math.abs(ly) <= lim) return false;
    const radial = rim - d;
    const lateral = Math.abs(ly) - lim;
    if (lateral <= radial) {
      const ny = ly > 0 ? lim : -lim;
      p.x = lx * c - ny * s;
      p.y = lx * s + ny * c;
    } else if (d > 1e-6) {
      p.x *= rim / d;
      p.y *= rim / d;
    } else p.x = rim;
    return true;
  }

  Object.assign(RH, { W, H, PLAYER_R, CELL, KINDS, buildArena: build, roofsOf, roofTop, ceilingAt, deckObstacles, onDeck, pitPush, makeRect, makeCircle, eachSide, eachCopy });
})(globalThis.RH = globalThis.RH || {});
