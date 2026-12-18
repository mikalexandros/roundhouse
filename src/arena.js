// Turns a layout description (one half, copied to the other side) into obstacles.
// Layout keys: name, title, theme ('roundhouse' | 'beach'), symmetry ('rotate' = 180-degree copy,
// the default; 'mirror' = reflected x -> -x, the half is the west side), turntable (omit for none),
// center (omit or null for none), knol [{x,y}], size {w,h}, deckCover, half {...}, plus free theme data.
// Any item with solo: true is placed once, with no copy. Any wall or low item may set base and height.
(function (RH) {
  'use strict';

  const W = 2400, H = 1500;
  const PLAYER_R = 18;
  const CELL = 20;

  // Heights in units (40 = 1 m). Eye level is 64: anything lower can be seen and shot over.
  // A player can stand on anything 44 or lower (jump onto it); base lifts a solid off the floor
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
    stone:    { move: true, height: 48 },  // low sea wall: cover to shoot over, too high to climb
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
    plinth:   { move: true, height: 520 },  // the statue's stepped pedestal
    statue:   { move: true, height: 2120, base: 520 }, // the Leader himself: only aircraft and shells reach him
  };

  const DEG = Math.PI / 180;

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
    both(half.spawns, (it, x, y, a, side) => spawns.push({ x, y, side }));
    both(half.pickups, (it, x, y, a, side) => pickups.push({ x, y, item: it.item, side }));
    both(half.decor, (it, x, y, a, side) => decor.push(Object.assign({}, it, { x, y, a, side, flip: mirror && side === 1 })));
    // Machines that can be driven or flown (the army base): where each waits and which side it is on.
    const vehicles = [];
    both(half.vehicles, (it, x, y, a, side) => vehicles.push({ kind: it.kind, x, y, a: RH.wrapAngle(a), side, livery: it.livery }));

    // The Knol-powerblast; in the roundhouse it waits on the line north and south of the table.
    const knol = layout.knol || (theme === 'roundhouse' ? [{ x: 20, y: -340 }] : []);
    both(knol, (it, x, y, a, side) => pickups.push({ x, y, item: 'knol', side }));

    if (layout.center) pickups.push({ x: layout.center.x || 0, y: layout.center.y || 0, item: layout.center.item || 'ray', side: 0, center: true });

    // Cover that rides on the turntable deck, given in deck-local coordinates.
    const deckCover = [];
    if (tt) {
      for (const it of layout.deckCover || []) {
        deckCover.push({ lx: it.x, ly: it.y, w: it.w, h: it.h, kind: it.kind || 'cabin' });
        deckCover.push({ lx: -it.x, ly: -it.y, w: it.w, h: it.h, kind: it.kind || 'cabin' });
      }
    }

    const edge = 60;
    const bounds = [
      makeRect('brick', 0, -h / 2 - edge / 2, w + edge * 2, edge, 0, { bound: true }),
      makeRect('brick', 0, h / 2 + edge / 2, w + edge * 2, edge, 0, { bound: true }),
      makeRect('brick', -w / 2 - edge / 2, 0, edge, h, 0, { bound: true }),
      makeRect('brick', w / 2 + edge / 2, 0, edge, h, 0, { bound: true }),
    ];

    return {
      name: layout.name || 'Roundhouse', title: layout.title || layout.name || 'Roundhouse', theme,
      symmetry: mirror ? 'mirror' : 'rotate', w, h, turntable: tt, layout,
      statics: bounds.concat(statics), crates, barrels, lamps, spawns, pickups, decor, deckCover,
      tracks: layout.tracks || [], floors: layout.floors || [], vehicles,
      // Where things in the air may go (jets, drones, missiles); the fence otherwise.
      air: layout.air ? { w: layout.air.w, h: layout.air.h, ceiling: layout.air.ceiling } : null,
    };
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

  Object.assign(RH, { W, H, PLAYER_R, CELL, KINDS, buildArena: build, deckObstacles, onDeck, pitPush, makeRect, makeCircle, eachSide, eachCopy });
})(globalThis.RH = globalThis.RH || {});
