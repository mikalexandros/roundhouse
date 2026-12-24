// The cinema's boss: the night ferry. The film on Screen 1 follows her across a moonlit sound, side on at first;
// then the weather turns, she swings her bow round to the house and comes straight at the seats, through the
// screen and all. She falls off the stage onto her nose, and the sea comes in after her: four stages of water,
// rising slowly, deep enough at the end to drown in.
// Everything that can be is a pure function of the match clock, so every screen online sees the same picture
// and only what depends on the players goes over the wire. No DOM: runs headless.
// Units as everywhere in the sim: 40 = 1 m, z up, sim y "south" (three.js z). The screen hangs at y = -281.5,
// facing north into the stalls; the film's picture is x -430..430, z 70..392.
(function (RH) {
  'use strict';

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

  // ---- The clock (seconds of match time) ---------------------------------------------------------
  const TURN = 50;     // she has been sailing side on; now the bow starts to come round
  const OMEN = 64;     // bow on, growing: the horn, the cloth bulges and weeps, the masking cracks
  const BREACH = 74;   // the stem comes through
  const LAND = 76.4;   // her nose hits the stalls
  const REST = 79;     // she has stopped rocking: from LAND on she is solid
  const STARTS = [74, 120, 162, 204]; // the four stages of water
  const RISE = 36;     // how long the water takes to climb to a stage's level; then it holds
  const FULL = 240;
  // The surface at the end of each stage: over the shoes, to the knees, to the chest, over the head.
  // (Stage floor 30, back of the stalls 60, balcony 162: those stay dry longest.)
  // (How much water, how strong the surges and how long a breath: src/boss.js, by level; see use.)
  const LEVELS = [0, 16, 40, 76, 114];
  const STAGES = STARTS.map((s) => Math.max(0.0001, (s - BREACH) / (FULL - BREACH)));
  const SCREEN = { x0: -430, x1: 430, z0: 70, z1: 392, y: -281.5 };

  // ---- The ship ------------------------------------------------------------------------------------
  // Her own frame: the origin is the foot of the stem (the lowest point of the bow), the bow points to -y
  // (north), the hull runs back to +y, z up. L long, B wide, D from keel to deck amidships.
  const FERRY = { L: 460, B: 176, D: 100, bowD: 118, houseTop: 220, funnelTop: 250, rest: { y: -628, z: 18, pitch: 42 * Math.PI / 180, roll: 0.05 } };

  // Where the foot of her stem is at match time t, or null while she is still only in the film.
  // pitch: how far the nose is down (radians; the stern goes up). roll: leaning to starboard.
  // k: 0 at the breach, 1 when her nose hits the floor. Nothing behind the plane of the screen may be drawn.
  function ship(t) {
    if (t < BREACH) return null;
    const R = FERRY.rest, k = clamp01((t - BREACH) / (LAND - BREACH));
    // She drives through level, the bow runs out of water, and she tips and drops.
    const run = 1 - Math.pow(1 - k, 1.7), fall = Math.pow(clamp01((k - 0.36) / 0.64), 2.2);
    const after = Math.max(0, t - LAND), ring = Math.exp(-after * 1.9);
    const jolt = t >= LAND ? Math.sin(after * 9) * 0.05 * ring : 0;
    // Afterwards she never lies quite still: a slow groan, and a lurch as the water gets under her.
    const alive = t > REST ? Math.sin(t * 0.37) * 0.006 : 0;
    return {
      x: 0,
      y: SCREEN.y + (R.y - SCREEN.y) * run,
      z: 64 + (R.z - 64) * fall + (t >= LAND ? Math.abs(Math.sin(after * 7)) * 10 * ring : 0),
      pitch: R.pitch * fall + jolt + alive,
      roll: R.roll * fall + (t >= LAND ? Math.sin(after * 6 + 1) * 0.04 * ring : Math.sin(k * 9) * 0.03) + alive * 1.6,
      k,
    };
  }

  // How far the film is pushing at the cloth, 0..1: the bulge, the cracks and the first water.
  const omen = (t) => (t < OMEN ? 0 : t >= BREACH ? 1 : Math.pow((t - OMEN) / (BREACH - OMEN), 1.6));

  // ---- The water -----------------------------------------------------------------------------------
  // The surface (z) everywhere in the building at match time t. The slow swell is part of it.
  function level(t) {
    if (t < BREACH) return 0;
    let z = 0;
    for (let i = 0; i < 4; i++) z += (LEVELS[i + 1] - LEVELS[i]) * smooth((t - STARTS[i]) / RISE);
    return z + Math.sin(t * 0.55) * 1.4 * clamp01(z / 20);
  }
  // Stages under way: 0 before the breach, then 1 to 4.
  const stage = (t) => { let n = 0; while (n < 4 && t >= STARTS[n]) n++; return n; };
  // How far the first sheet of water has run from the screen, measured along the way it has to go (through
  // the doors): it takes some 20 s to reach the far rooms. For the picture; the sim's level is the same everywhere.
  const spread = (t) => Math.max(0, t - BREACH - 0.5) * 165;

  // ---- Surges: every so often the sea slams through the hole and a wave runs up the stalls -----------
  const SURGE = { first: 92, every: 19, warn: 2.2, run: 1.75, y0: -285, y1: -1000, high: 44, halfW: 620 };
  // The surge at time t, or null: { n, warn: 0..1 } while it gathers, then { n, u: 0..1, y, k } while it runs
  // (y: where its crest is now, k: its strength, which fades up the rake). Strength grows with the stage.
  function surge(t) {
    if (t < SURGE.first) return null;
    const n = Math.floor((t - SURGE.first) / SURGE.every), e = t - SURGE.first - n * SURGE.every;
    if (e < SURGE.warn) return { n, warn: e / SURGE.warn };
    const u = (e - SURGE.warn) / SURGE.run;
    if (u >= 1) return null;
    return { n, warn: 0, u, y: SURGE.y0 + (SURGE.y1 - SURGE.y0) * (1 - Math.pow(1 - u, 1.3)), k: (1 - 0.75 * u) * (0.6 + 0.1 * stage(t)) };
  }

  const heat = (t) => clamp01((t - BREACH) / (FULL - BREACH));

  // At another boss level the same story is told with other water. The tables above are changed in place.
  let B = RH.BOSS.of('tide', 'hard'), now = '';
  function use(lv) {
    if (lv === now) return;
    now = lv; B = RH.BOSS.of('tide', lv);
    LEVELS.splice(0, 5, ...B.levels);
    Object.assign(SURGE, { first: B.first, every: B.every, warn: B.warn, run: B.run, high: B.high });
    RH.tide.AIR = B.air; // seconds of breath
  }

  RH.tide = { AIR: B.air, use, TURN, OMEN, BREACH, LAND, REST, STARTS, RISE, FULL, LEVELS, STAGES, SCREEN, FERRY, SURGE, ship, omen, level, stage, spread, surge, heat };

  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype;
  // Only the cinema has the ferry, and a match can be played without her.
  P.tideOn = function () { return !this.noTide && this.arena.theme === 'cinema'; };
  // The water over the whole floor now (0: dry).
  P.waterLevel = function () { return this.tideOn() ? level(this.time) : 0; };

  // What the sea does to a fighter, by name (kill feed and death screen).
  if (RH.HAZARD_NAMES) Object.assign(RH.HAZARD_NAMES, { ferry: 'Hit by the ferry', surge: 'Swept away', drown: 'Drowned' });
  RH.TIDE_NAMES = { ferry: 'The ferry', surge: 'The sea', drown: 'The sea' };

  const clamp = RH.clamp, R = RH.PLAYER_R;

  // ---- The wreck as solids -------------------------------------------------------------------------
  // Her resting pose cut into slices across the hall, plus sloping sheets for the decks (the same thing as a
  // pitched roof: feet, shots and sight already know them). Built once: nothing in it ever changes.
  const cp = Math.cos(FERRY.rest.pitch), sp = Math.sin(FERRY.rest.pitch);
  const at = (s, h) => [FERRY.rest.y + s * cp - h * sp, FERRY.rest.z + h * cp + s * sp];
  // Half her width, s back from the stem: a full bow, straight sides, a round stern.
  const halfAt = (s) => (s > 377 ? 88 * Math.sqrt(Math.max(0.05, 1 - ((s - 377) / 83) * ((s - 377) / 83))) : s >= 170 ? 88 : s <= 0 ? 8 : 8 + 80 * (1 - Math.pow(1 - s / 170, 1.9)));
  // The deck in side view: high at the bow, level from amidships on.
  const DECK = [[0, 118], [75, 104], [150, 100], [FERRY.L, 100]].map(([s, h]) => at(s, h));
  const along = (line, y) => {
    let i = 0;
    while (i < line.length - 2 && y > line[i + 1][0]) i++;
    const a = line[i], b = line[i + 1];
    return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]);
  };
  const deckAt = (y) => along(DECK, y);
  // Her underside: the stem leaning out over the seats, then the keel climbing to the stage.
  const KEEL = [at(0, FERRY.bowD), at(0, 0), at(FERRY.L, 0)];
  const HEAD = 355; // over this there is no room for a body under the hall's ceiling
  const SHIP_Y0 = DECK[0][0], SHIP_Y1 = DECK[3][0];
  let wreck = null;
  function parts() {
    if (wreck) return wreck;
    const solids = [], roofs = [];
    const slab = (half, y0, y1, base, height, x) => {
      if (height - base < 4) return;
      solids.push(RH.makeRect('loco', x || 0, (y0 + y1) / 2, half * 2, y1 - y0, 0, { move: true, base: base < 40 ? 0 : base, height, ship: true }));
    };
    // Hull: slices 20 deep, the lower half drawn in towards the keel. Tops stay a little under the deck, so
    // the slice ahead never stops feet that are on the slope.
    for (let y = SHIP_Y0; y < SHIP_Y1 - 1; y += 20) {
      const y1 = Math.min(SHIP_Y1, y + 20), top = deckAt(y), base = Math.min(along(KEEL, y), along(KEEL, y1));
      const s = (y - FERRY.rest.y + 100 * sp) / cp, mid = (top + base) / 2;
      slab(halfAt(s - 45), y, y1, base, mid);
      slab(halfAt(s + 13), y, y1, mid, top > HEAD ? 440 : top - 12);
    }
    // Decks: sheets that widen with the bow.
    const BANDS = [0, 22, 45, 75, 110, 150, 377, 425, FERRY.L];
    for (let i = 0; i < BANDS.length - 1; i++) {
      const s0 = BANDS[i], s1 = BANDS[i + 1];
      const hAt = (s) => (s < 75 ? 118 - (14 * s) / 75 : s < 150 ? 104 - (4 * (s - 75)) / 75 : 100);
      const a = at(s0, hAt(s0)), b = at(s1, hAt(s1)), half = halfAt(s0 >= 377 ? (s0 + s1) / 2 : (s0 + Math.min(s1, 170)) / 2);
      roofs.push({ x0: -half, x1: half, y0: a[0], y1: b[0], h0: a[1], h1: b[1], ship: true });
    }
    // What stands on her deck, tier by tier as it is drawn (src/ferry.js): a block in her frame, sliced like the
    // hull. A sheet on top (wide: its half width) makes it a floor for feet that get up there.
    const prism = (A, B, C, D, half, x, wide) => {
      for (let y = B[0]; y < D[0] - 1; y += 20) {
        const y1 = Math.min(D[0], y + 20), low = Math.min(along([B, A, D], y), along([B, A, D], y1));
        const top = y1 <= C[0] + 20 ? Math.min(along([B, C, D], y), along([B, C, D], y1)) : along([B, C, D], (y + y1) / 2);
        slab(half, y, y1, low, top > HEAD ? 440 : wide ? top - 12 : top, x);
      }
      if (wide) roofs.push({ x0: x - wide, x1: x + wide, y0: B[0], y1: C[0], h0: B[1], h1: C[1], ship: true });
    };
    const block = (s0, s1, h0, h1, half, x, wide) => prism(at(s0, h0), at(s0, h1), at(s1, h1), at(s1, h0), half, x, wide);
    block(147, 333, 100, 144, 52, 0, 55);                    // the saloon, and the boat deck over it
    block(159, 222, 144, 176, 55, 0, 55);                    // the master's cabin under the bridge and its wings
    block(166, 212, 176, FERRY.houseTop - 4, 31, 0, 34);     // the wheelhouse
    block(229, 271, 144, 159, 20, 0, 20);                    // the funnel's casing
    prism(at(235, 144), at(249, FERRY.funnelTop), at(277, FERRY.funnelTop), at(265, 144), 15, 0, 0); // the funnel, raked
    block(287, 321, 144, 160, 16, 0, 16);                    // the skylight
    for (const x of [-42, 42]) block(243, 315, 146, 170, 11, x, 11); // the lifeboats
    return (wreck = { solids, roofs });
  }

  // The seats she came down on lie flat (src/tideview.js folds the same ones): that stretch of their rows is
  // rubble to walk over, not a seat back's height of nothing.
  const CRUSH = { x: 100, y0: -692, y1: -564 };
  function crushed(statics) {
    const out = [];
    for (const o of statics) {
      const b = o.bbox;
      if (o.kind !== 'seats' || o.base > 0 || o.y < CRUSH.y0 || o.y > CRUSH.y1 || b[0] >= CRUSH.x || b[2] <= -CRUSH.x) { out.push(o); continue; }
      const part = (x0, x1, height) => { if (x1 - x0 > 4) out.push(RH.makeRect('seats', (x0 + x1) / 2, o.y, x1 - x0, b[3] - b[1], 0, { height })); };
      part(b[0], Math.min(b[2], -CRUSH.x), o.height);
      part(Math.max(b[0], -CRUSH.x), Math.min(b[2], CRUSH.x), o.height - 28);
      part(Math.max(b[0], CRUSH.x), b[2], o.height);
    }
    return out;
  }

  // Lays the wreck in the hall, or takes it out again: a pure function of the clock, so host and guests agree.
  P.tideSync = function () {
    const on = this.tideOn() && this.time >= LAND;
    if (on === !!this.shipSolids) return false;
    this.shipSolids = on ? parts().solids : null;
    this.shipStatics = on ? (this._crushed || (this._crushed = crushed(this.arena.statics))) : null;
    this.roofs = on ? (this.arena.roofs || []).concat(parts().roofs) : this.arena.roofs || [];
    this._solids = null;
    this.worldVersion++;
    return on;
  };

  // Is a body with its feet at z inside the hull as she lies? (y inside her length, below the deck, above the keel.)
  const inHull = (x, y, z, pad) => Math.abs(x) < 88 + pad && y > SHIP_Y0 - pad && y < SHIP_Y1 + pad &&
    z < deckAt(clamp(y, SHIP_Y0, SHIP_Y1)) - 6 && z + RH.BODY > along(KEEL, clamp(y, SHIP_Y0, SHIP_Y1));

  // ---- Water and bodies ----------------------------------------------------------------------------
  const FLOAT = 54;   // deeper than this over the feet and they leave the floor; the eyes then ride 10 above it
  const WADE = 48;    // up to here the slowing grows

  // How deep a fighter stands in it, and whether it swims. Called at the start of each step of its movement.
  P.soak = function (p) {
    const lv = this.waterLevel(), d = lv > 0 ? lv - p.z : 0;
    if (!(d > 0)) { p.swim = false; return 0; }
    if (p.swim) { if (d < WADE || (p.ground && d <= FLOAT)) p.swim = false; }
    // Shooting up out of it (a hop, a push off the bottom) or on a jetpack is not swimming.
    else if (d > FLOAT && !(p.vz > 150) && !p.jetOn) p.swim = true;
    return d;
  };
  // Set down on a flooded floor (a spawn, the end of a throw): at the surface instead, if it is that deep.
  P.afloat = function (p) {
    const z = this.waterLevel() - FLOAT;
    if (z > 0 && z > p.z) { p.z = z; p.ground = false; p.swim = p.wet = true; }
  };
  // A shot going into the water, or out of it, throws up a little spout.
  P.splish = function (x1, y1, z1, x2, y2, z2) {
    const lv = this.waterLevel();
    if (lv < 3 || z1 > lv === z2 > lv) return;
    const k = (lv - z1) / (z2 - z1);
    this.emit('splish', { x: x1 + (x2 - x1) * k, y: y1 + (y2 - y1) * k, z: lv });
  };
  // Share of running pace left at that depth.
  P.wadePace = function (p, d) { return d > 0 ? (p.swim ? 0.62 : 1 - 0.4 * Math.pow(Math.min(1, d / WADE), 1.2)) : 1; };
  // Swimming, up and down: jump held rises and then treads at the surface, let go sinks slowly. The water
  // swallows a fall within a body's length. Someone who cannot steer sinks slower.
  P.buoy = function (p, dt) {
    const limp = p.stun > 0 || p.dance > 0 || p.bone > 0, up = !!p.input.jump && !limp;
    const want = up ? clamp((this.waterLevel() - FLOAT - p.z) * 5, -60, 150) : limp ? -16 : -42;
    p.vz += (want - p.vz) * (1 - Math.exp(-dt * (up ? 7 : 5)));
  };
  // Water pouring off the stage pushes everything away from the screen, hardest right under it.
  P.current = function (p, d, dt) {
    if (d < 4 || Math.abs(p.x) > 480 || p.y > SCREEN.y || p.y < SCREEN.y - 340) return;
    p.y -= 46 * (1 - (SCREEN.y - p.y) / 340) * Math.min(1, d / 30) * dt;
  };
  // Splashes and strokes. vz: the speed up or down it had before the floor stopped it.
  P.splashes = function (p, moved, vz) {
    const lv = this.waterLevel(), wet = lv > 2 && lv - p.z > 3;
    if (wet !== !!p.wet) {
      if (wet ? vz < -110 : vz > 140) this.emit('splash', { x: p.x, y: p.y, z: lv, id: p.id, k: clamp(Math.abs(vz) / 520, 0.15, 1) });
      p.wet = wet;
    }
    if (p.swim && !p.ground && Math.floor(p.walk / 90) !== Math.floor((p.walk - moved) / 90)) this.emit('stroke', { x: p.x, y: p.y, z: lv, id: p.id });
  };

  // Loot floats: what lies on a flooded floor rides just under the surface, so the gun itself is on top of it.
  // The dry height is kept (k.dry), and that is what goes over the wire: each side works out the rest.
  P.tideLoot = function () {
    const lv = this.waterLevel();
    if (lv <= 0 && !this._afloat) return;
    this._afloat = lv > 0;
    for (const k of this.pickups) {
      if (k.sky) continue;
      if (k.dry === undefined) k.dry = k.z || 0;
      k.z = Math.max(k.dry, lv - 26 + Math.sin(this.time * 1.3 + k.id * 1.7) * 2);
    }
  };

  // ---- The show, on the host -----------------------------------------------------------------------
  // [time, type, strength, x]: heard and seen once each.
  const CUES = [
    [TURN - 1, 'ferryhorn', 0.35], [OMEN, 'ferryhorn', 0.65], [BREACH - 2.6, 'ferryhorn', 1],
    [OMEN + 2.2, 'screencrack', 0.25, -230], [OMEN + 4.4, 'screencrack', 0.4, 150], [OMEN + 6.2, 'screencrack', 0.55, -60],
    [OMEN + 7.6, 'screencrack', 0.7, 270], [OMEN + 8.6, 'screencrack', 0.85, -150], [OMEN + 9.4, 'screencrack', 1, 30],
  ];

  // An own goal like the other hazards, but a body in the way is moved even when nothing can hurt it.
  function strike(game, p, dmg, kind, dx, dy, push, lift) {
    if (game.hazardHit(p, dmg, kind, dx, dy, push, lift) || !p.alive) return;
    const l = RH.hypot(dx, dy) || 1;
    p.vx += (dx / l) * push; p.vy += (dy / l) * push;
    p.vz = Math.max(p.vz, lift); p.ground = false;
  }

  P.stepTide = function (dt) {
    if (!this.tideOn()) return;
    const t = this.time, was = this._tideT === undefined || this._tideT > t ? Math.max(0, t - dt) : this._tideT;
    this._tideT = t;
    const past = (T) => was < T && t >= T;
    const landed = this.tideSync();
    this.tideLoot();
    // One-shots. A clock that leaps (a test, a stall) skips them instead of firing the lot at once.
    if (t - was < 1) {
      for (const [T, type, k, x] of CUES) if (past(T)) this.emit(type, { x: x || 0, y: SCREEN.y, z: 230, k });
      if (past(BREACH)) this.emit('breach', { x: 0, y: SCREEN.y, z: 150 });
      if (past(LAND)) this.emit('ferryland', { x: 0, y: FERRY.rest.y, z: FERRY.rest.z });
      for (let i = 0; i < 4; i++) if (past(STARTS[i])) this.emit('tidestage', { x: 0, y: SCREEN.y, z: 60, stage: i + 1 });
    }
    if (t < BREACH) return;
    if (t < LAND) this.shipRam(t, dt);
    if (landed) {
      // She is solid from now on: nobody and nothing stays under her. Up and out to the nearer side.
      for (const p of this.players) {
        if (!p.alive || !inHull(p.x, p.y, p.z, R)) continue;
        p.x = (p.x < 0 || (p.x === 0 && p.id % 2) ? -1 : 1) * (88 + R + 2);
        p.z = Math.max(p.z, 92); p.vz = Math.max(p.vz, 120); p.ground = false;
        this.collide(p);
      }
      for (const k of this.pickups) if (k.dropped && inHull(k.x, k.y, k.z || 0, 10)) k.x = (k.x < 0 ? -1 : 1) * 112;
    }
    this.stepSurge(t, was);
    this.stepBreath(dt);
  };

  // The breach: whoever is in her way is hit once, and shoved aside for as long as she is passing.
  P.shipRam = function (t, dt) {
    const s = ship(t), c = Math.cos(s.pitch), n = Math.sin(s.pitch);
    if (!this._rammed) this._rammed = new Set();
    for (const p of this.players) {
      if (!p.alive || p.flyT > 0 || p.y > SCREEN.y) continue;
      const dy = p.y - s.y, dz = p.z + 37 - s.z, a = dy * c + dz * n, h = dz * c - dy * n;
      if (a < -26 || a > FERRY.L || h < -48 || h > FERRY.D + 30) continue;
      const edge = halfAt(a) + R + 2, off = Math.abs(p.x);
      if (off >= edge) continue;
      const side = p.x < 0 || (p.x === 0 && p.id % 2) ? -1 : 1;
      if (!this._rammed.has(p.id)) {
        this._rammed.add(p.id);
        strike(this, p, B.ram, 'ferry', side, -0.45, 620, 300);
        if (!p.alive) continue;
      }
      p.x += side * Math.min(edge - off, 1400 * dt);
      this.collide(p);
    }
  };

  // A wave runs up the stalls and takes along who stands lower than its crest.
  P.stepSurge = function (t, was) {
    const T = t - SURGE.first, n = Math.floor(T / SURGE.every);
    if (n < 0) return;
    const start = SURGE.first + n * SURGE.every;
    if (t - was < 1) {
      if (was < start && t >= start) this.emit('surgewarn', { x: 0, y: SCREEN.y, z: 120, n });
      if (was < start + SURGE.warn && t >= start + SURGE.warn) this.emit('surge', { x: 0, y: SCREEN.y, z: 90, n });
    }
    const now = surge(t);
    if (!now || now.warn || now.u === undefined) return;
    const before = surge(Math.max(was, start + SURGE.warn + 0.0001)), y0 = before && before.u !== undefined ? before.y : SURGE.y0;
    const top = this.waterLevel() + SURGE.high * now.k;
    for (const p of this.players) {
      if (!p.alive || p.surgeN === n || p.flyT > 0 || Math.abs(p.x) > SURGE.halfW) continue;
      if (p.y > y0 + 12 || p.y < now.y - 6 || p.z > top) continue;
      p.surgeN = n;
      strike(this, p, Math.max(1, Math.round(14 * now.k * B.dmg)), 'surge', clamp(p.x / 900, -0.4, 0.4), -1, (380 + 300 * now.k) * B.push, 90 + 130 * now.k);
      if (p.alive) this.emit('splash', { x: p.x, y: p.y, z: Math.max(p.z, top - 10), k: 0.9 });
    }
  };

  // Breath: counts down while the eyes are under, comes back fast above. Out of it, the sea starts to win.
  P.stepBreath = function (dt) {
    const lv = this.waterLevel(), AIR = B.air;
    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.air === undefined) p.air = AIR;
      const under = lv > 2 && !(p.flyT > 0) && p.z + RH.eyeOf(p) < lv - 1 && !(this.sandbox && p.id === 0);
      if (!under) { p.air = Math.min(AIR, p.air + 4 * dt); p.drownT = 0; continue; }
      const a = p.air;
      p.air = Math.max(0, a - dt);
      for (const T of [4, 2.6, 1.2]) if (a > T && p.air <= T) this.emit('gulp', { x: p.x, y: p.y, z: p.z + 60, id: p.id });
      if (p.air > 0) continue;
      p.drownT = (p.drownT || 0) - dt;
      if (p.drownT > 0) continue;
      p.drownT = 0.8;
      this.emit('drowning', { x: p.x, y: p.y, z: p.z + 60, id: p.id });
      this.hazardHit(p, Math.round(12 * B.dmg), 'drown', 0, -1, 0, 0);
    }
  };

  // For the bots: how badly somebody at (x, y) wants to be elsewhere now, and which way to go. Null: fine here.
  P.tideThreat = function (x, y, z) {
    if (!this.tideOn()) return null;
    const t = this.time;
    if (t > OMEN + 1.5 && t < LAND + 0.4 && Math.abs(x) < 150 && y < SCREEN.y && y > -790) return { kind: 'ferry', dx: x < 0 ? -1 : 1, dy: 0 };
    const s = surge(t);
    if (s && y < SCREEN.y && y > -760 && Math.abs(x) < 600 && z < level(t) + SURGE.high) return { kind: 'surge', dx: x < 0 ? -1 : 1, dy: -0.8 };
    return null;
  };
})(globalThis.RH = globalThis.RH || {});
