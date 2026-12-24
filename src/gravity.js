// Plumb's boss: gravity. Two plates share one map, a plateau (its floor at z = 0) and a smaller slab hanging face
// down over the middle of it (its floor is its underside, z = CEIL). Where down is up, bodies drop on to the slab
// and carry on there, head down. A great plumb bob on a line through the middle of both shows which way things
// fall, and gives every move away a moment before it comes. Four stages:
//   I   the drop   everything goes light, then for a moment many times too heavy: be on the ground for that
//   II  the lean   down tips over to one side for a few seconds, towards the rail and what is past it
//   III the turn   the whole map turns over and back: under the slab you land on it, anywhere else you fall for good
//   IV  the split  half the map falls down and half falls up, and the line between them sweeps round like a hand
// Two lifts run the other way whatever the rest does, and pale loose walls fall along with everybody. Stepping into a
// lift takes a body all the way across, once, and it can then walk about on the plate it was brought to (see orient).
//
// Which way things fall, how hard, and where the bob and the loose walls are, is a pure function of the match clock
// and the place, so every screen online works out the same. No DOM: runs headless.
// Units as everywhere in the sim: 40 = 1 m, z up. A body that falls up (p.inv = 1) has its feet at p.z and its head
// below them. To move it the world is held up to a mirror (z becomes CEIL - z), where it runs, jumps and lands by
// the very same rules as everybody else.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;

  // ---- The clock (seconds of match time) ---------------------------------------------------------
  const STARTS = [22, 60, 96, 152];
  const FULL = 225;
  // How hard it pulls once each stage has settled in (1: as on the other maps). Calm, then the four.
  const PULL = [0.88, 0.45, 0.62, 0.72, 0.8];
  // The drop: light as a feather, then the slam.
  const DROP = { at: [29, 39.5, 50], warn: 1.8, slam: 0.42, light: 0.13, heavy: 5 };
  // The lean: which way is not told until it starts to tip.
  const LEAN = { at: [64.5, 75.5, 86.5], warn: 2, hold: 4.4, ground: 78, air: 215, sweep: 0 };
  // The turn: down is up between these.
  const TURN = { at: [[102, 116], [129, 143]], warn: 4, back: 3 };
  // The split: one turn of the hand takes this long at first and in the end.
  const SPLIT = { warn: 4, slow: 42, fast: 27, ramp: 65, sway: 0 };
  // A lift takes on whoever comes within ON of its middle ring with their feet no higher than STEP, carries them over at
  // PACE and sets them down at SOFT; they have to be OFF past the ring before it will take them again.
  const LIFT = { ON: -4, OFF: 16, STEP: 60, PACE: 460, GAIN: 1500, SOFT: 150, WALL: 14, LET_GO: 70 };
  const LIFT_EDGE = 7, HAND_EDGE = 9; // how far past a line before a body turns over: nobody flickers on it

  const NAMES = ['The drop', 'The lean', 'The turn', 'The split'];
  const STAGES = STARTS.map((s) => Math.max(0.0001, (s - STARTS[0]) / (FULL - STARTS[0])));
  const heat = (t) => clamp01((t - STARTS[0]) / (FULL - STARTS[0]));
  const stage = (t) => { let n = 0; while (n < 4 && t >= STARTS[n]) n++; return n; };

  // At another boss level (src/boss.js) the same four stages come with other numbers. The tables are changed in place.
  let now = '', crush = 1;
  function use(lv) {
    if (lv === now) return;
    const B = RH.BOSS.of('gravity', lv);
    now = lv; crush = B.slam;
    PULL.splice(0, 5, ...B.pull);
    Object.assign(DROP, B.drop); Object.assign(LEAN, B.lean); Object.assign(TURN, B.turn); Object.assign(SPLIT, B.split);
    memo.fill(null);
  }

  // Where the hand points at time t (radians): the half on that side falls up.
  function hand(t) {
    const e = Math.max(0, t - STARTS[3]), w0 = TAU / SPLIT.slow, w1 = TAU / SPLIT.fast, r = Math.min(e, SPLIT.ramp);
    const a = w0 * r + ((w1 - w0) * r * r) / (2 * SPLIT.ramp) + w1 * Math.max(0, e - SPLIT.ramp);
    // At its worst it does not go round evenly: it rushes on, hesitates and comes back a little.
    return SPLIT.sway ? a + SPLIT.sway * (1 - Math.cos(e * 0.26)) : a;
  }

  // Which way lean i tips at time t: at its worst it swings round while it lasts.
  const leanDir = (i, t) => { const a = i * 2.39996 + 0.7; return LEAN.sweep && t > LEAN.at[i] ? a + LEAN.sweep * (i % 2 ? -1 : 1) * clamp01((t - LEAN.at[i]) / LEAN.hold) : a; };

  // Everything the picture, the sounds and the sums need to know about time t.
  //   stage, g: how hard it pulls; up: all of it falls up; split: null or { a, nx, ny } (up on the side of nx, ny);
  //   lean: null or { x, y, k }; warn: null or { kind, k: 0..1, x, y, up } for the move about to come; slam: true.
  function read(t, off) {
    const s = { t, stage: off ? 0 : stage(t), g: PULL[0], up: false, split: null, lean: null, warn: null, slam: false };
    if (off || !s.stage) return s;
    s.g = lerp(PULL[s.stage - 1], PULL[s.stage], smooth((t - STARTS[s.stage - 1]) / 1.4));
    for (const T of DROP.at) {
      if (t >= T - DROP.warn && t < T) { const k = 1 - (T - t) / DROP.warn; s.warn = { kind: 'drop', k }; s.g = lerp(s.g, DROP.light, smooth(k * 3.2)); }
      else if (t >= T && t < T + DROP.slam) { s.g = DROP.heavy; s.slam = true; }
    }
    LEAN.at.forEach((T, i) => {
      if (t < T - LEAN.warn || t >= T + LEAN.hold) return;
      const a = leanDir(i, t), x = Math.cos(a), y = Math.sin(a);
      if (t >= T - LEAN.warn && t < T) s.warn = { kind: 'lean', k: 1 - (T - t) / LEAN.warn, x, y };
      else if (t >= T && t < T + LEAN.hold) s.lean = { x, y, k: smooth((t - T) / 0.55) * smooth((T + LEAN.hold - t) / 0.7) };
    });
    for (const [a, b] of TURN.at) {
      if (t >= a - TURN.warn && t < a) { const k = 1 - (a - t) / TURN.warn; s.warn = { kind: 'turn', k, up: true }; s.g = lerp(s.g, 0.3, smooth(k)); }
      if (t >= a && t < b) s.up = true;
      if (t >= b - TURN.back && t < b) { const k = 1 - (b - t) / TURN.back; s.warn = { kind: 'turn', k, up: false }; s.g = lerp(s.g, 0.3, smooth(k)); }
    }
    if (t >= STARTS[3] - SPLIT.warn && t < STARTS[3]) s.warn = { kind: 'split', k: 1 - (STARTS[3] - t) / SPLIT.warn, x: 1, y: 0 };
    if (t >= STARTS[3]) { const a = hand(t); s.split = { a, nx: Math.cos(a), ny: Math.sin(a) }; }
    return s;
  }
  // The last few are asked for over and over within a step.
  const memo = [null, null, null, null];
  let next = 0;
  function state(t, off) {
    for (const m of memo) if (m && m.t === t && m.off === !!off) return m;
    const s = read(t, off);
    s.off = !!off;
    memo[next] = s;
    next = (next + 1) % memo.length;
    return s;
  }

  // Does it fall up at (x, y)? inv: what a body there is doing already (it keeps that a little way past a line),
  // or undefined for the plain answer. plates: the arena's plumb.
  function upAt(plates, s, x, y, inv) {
    let up = s.up ? 1 : 0;
    if (s.split) {
      const d = x * s.split.nx + y * s.split.ny;
      up = d > (inv === undefined ? 0 : inv ? -HAND_EDGE : HAND_EDGE) ? 1 : 0;
    }
    for (const c of plates.columns) {
      const d = RH.hypot(x - c.x, y - c.y);
      if (d > c.r + LIFT_EDGE) continue;
      // Inside it is the other way about.
      if (d < c.r - LIFT_EDGE || inv === undefined) { if (d < c.r) return 1 - up; } else return inv;
    }
    return up;
  }

  // ---- The bob ------------------------------------------------------------------------------------
  // Its middle: it hangs through the hole in the plateau while things fall down and through the slab's while they
  // fall up, and starts on its way when the change is announced. In the split it hangs between the two and spins.
  const BOB = { r: 34, half: 78, low: 96, high: 424, mid: 260 };
  function bob(t, off) {
    const s = state(t, off), w = s.warn;
    let z = s.up ? BOB.high : BOB.low, x = 0, y = 0;
    if (!off) {
      const to = (T, a, b, d) => { if (t >= T && t < T + d) z = lerp(a, b, smooth((t - T) / d)); };
      for (const [a, b] of TURN.at) {
        if (t >= a - TURN.warn && t < a) z = lerp(BOB.low, BOB.low + 90, smooth((t - a + TURN.warn) / TURN.warn));
        to(a, BOB.low + 90, BOB.high, 0.7);
        if (t >= b - TURN.back && t < b) z = lerp(BOB.high, BOB.high - 90, smooth((t - b + TURN.back) / TURN.back));
        to(b, BOB.high - 90, BOB.low, 0.7);
      }
      if (w && w.kind === 'split') z = lerp(BOB.low, BOB.mid, smooth(w.k));
      if (s.split) z = BOB.mid;
      // (Between the two plates, in the split, it only jerks.)
      const rest = s.split ? BOB.mid : BOB.low;
      if (w && w.kind === 'drop') z = rest + 70 * smooth(w.k);
      for (const T of DROP.at) if (t >= T && t < T + 0.9) { const e = t - T; z = e < 0.16 ? lerp(rest + 70, rest - 30, e / 0.16) : lerp(rest - 30, rest, smooth((e - 0.16) / 0.74)); }
      if (w && w.kind === 'lean') { const k = smooth(w.k) * 34; x = w.x * k; y = w.y * k; }
      if (s.lean) { const k = 34 + 28 * s.lean.k; x = s.lean.x * k; y = s.lean.y * k; }
      LEAN.at.forEach((T, i) => { const e = t - T - LEAN.hold; if (e >= 0 && e < 3) { const k = 34 * Math.cos(e * 3.4) * Math.pow(1 - e / 3, 1.5); x = Math.cos(leanDir(i, t)) * k; y = Math.sin(leanDir(i, t)) * k; } });
    }
    return { x, y, z };
  }

  // ---- The loose walls ------------------------------------------------------------------------------
  // Each falls from one plate to the other when down changes over at its middle. When that has happened so far is
  // worked out once, in fixed little steps of the clock, so it comes out the same whoever asks and whenever.
  const SCAN = 0.1, FALL = 700 * 0.55;
  function turns(plates, i, t) {
    // (Kept with the map, which outlives a match: only good for the level it was worked out at.)
    if (!plates._turns || plates._turns.lv !== now) plates._turns = Object.assign([], { lv: now });
    const all = plates._turns;
    const h = all[i] || (all[i] = { n: 0, up: 0, list: [] }), o = plates.loose[i];
    const at = (T) => upAt(plates, state(T, false), o.x, o.y);
    while (h.n * SCAN < t + SCAN) {
      const T = ++h.n * SCAN, up = at(T);
      if (up === h.up) continue;
      let a = T - SCAN, b = T;
      for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (at(m) === up) b = m; else a = m; }
      h.list.push({ t: b, up });
      h.up = up;
    }
    let last = null;
    for (const c of h.list) { if (c.t > t) break; last = c; }
    return last;
  }
  // Where the foot of loose wall i is at time t (0 on the plateau, up to CEIL less its height), which plate it is
  // on or bound for, and whether it is still falling.
  function looseAt(plates, i, t, off) {
    const o = plates.loose[i], D = plates.ceil - o.tall, c = off ? null : turns(plates, i, t);
    if (!c) return { z: 0, up: 0, moving: false, t: 0 };
    const e = t - c.t, k = Math.min(1, (0.5 * FALL * e * e) / D);
    return { z: c.up ? D * k : D * (1 - k), up: c.up, moving: k < 1, t: c.t };
  }

  // How much of its length the bob's point shows when its middle is at z: the upper one (side 1) or the lower (-1). The one
  // that says which way is down is long, both are in the split (src/plumb.js draws it so, src/sim.js stops shots with it).
  function bobPoint(z, split, side) {
    const e = smooth((z - BOB.low) / (BOB.high - BOB.low));
    return 0.42 + 0.58 * (split ? 1 : side > 0 ? e : 1 - e);
  }
  RH.gravity = { use, LIFT, STARTS, STAGES, FULL, NAMES, DROP, LEAN, TURN, SPLIT, BOB, heat, stage, state, upAt, hand, bob, looseAt, turns, bobPoint };
  // Not for a place where the floor comes and goes: a dog at heel cannot follow you on to a ceiling.
  RH.PLUMB_BAN = ['smile'];

  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype, R = RH.PLAYER_R;
  if (RH.HAZARD_NAMES) Object.assign(RH.HAZARD_NAMES, { void: 'Lost to the drop', slam: 'Flattened' });
  RH.GRAVITY_NAMES = { void: 'Gravity', slam: 'Gravity' };

  // The boss is in this match (a match can be played without; the lifts work all the same).
  P.gravOn = function () { return !!this.plumb && !this.noGravity; };
  P.gravState = function () { return state(this.time, this.noGravity); };

  // ---- The world as solids, and in the mirror -------------------------------------------------------
  // Everything twice: as it is, and turned over (z becomes CEIL - z) for whoever walks on the slab.
  const flipped = (C, o) => Object.assign({}, o, { base: C - o.height, height: C - (o.base || 0), twin: o });
  P.gravInit = function () {
    const G = this.plumb, C = G.ceil;
    if (!G._down) {
      G._down = G.plates.concat(this.arena.statics);
      G._up = G._down.map((o) => flipped(C, o));
    }
    this.loose = G.loose.map((o, i) => RH.makeRect('loose', o.x, o.y, o.w, o.h, o.a, { base: 0, height: o.tall, side: o.side, loose: i, up: 0 }));
    this.bob = RH.makeCircle('bob', 0, 0, BOB.r, { base: BOB.low - BOB.half, height: BOB.low + BOB.half });
    const own = this.loose.concat([this.bob]);
    this._ownUp = own.map((o) => flipped(C, o));
    this._own = own;
    this._solidsDown = G._down.concat(own);
    this._solidsUp = G._up.concat(this._ownUp);
    this.gravSync();
  };
  P.plumbSolids = function () {
    if (!this._solidsDown) this.gravInit();
    return this._mirror ? this._solidsUp : this._solidsDown;
  };
  // Puts the bob and the loose walls where they are now.
  P.gravSync = function () {
    if (!this._solidsDown) { this.gravInit(); return; }
    if (this._gravT === this.time) return;
    this._gravT = this.time;
    const G = this.plumb, C = G.ceil, b = bob(this.time, this.noGravity), o = this.bob;
    o.x = b.x; o.y = b.y; o.base = b.z - BOB.half; o.height = b.z + BOB.half;
    o.bbox = RH.bboxOf(o);
    let sig = 0;
    this.loose.forEach((w, i) => {
      const l = looseAt(G, i, this.time, this.noGravity);
      w.base = l.z; w.height = l.z + G.loose[i].tall; w.up = l.up; w.falling = l.moving;
      sig = sig * 4 + l.up * 2 + (l.moving ? 1 : 0);
    });
    this._own.forEach((q, i) => {
      const m = this._ownUp[i];
      m.x = q.x; m.y = q.y; m.bbox = q.bbox; m.up = q.up; m.falling = q.falling;
      m.base = C - q.height; m.height = C - q.base;
    });
    // Paths are worked out afresh when a wall sets off and when it lands.
    if (sig !== this._looseSig) { this._looseSig = sig; this.worldVersion++; }
  };

  // The high loot: laid out by hand, both copies.
  P.plumbSky = function () {
    const S = this.plumb.sky, out = [];
    for (let i = 0; i < S.length; i += 2) out.push([S[i], S[i + 1]]);
    return out;
  };

  // ---- Which way, and how hard ------------------------------------------------------------------------
  P.upHere = function (x, y, inv, t) { return upAt(this.plumb, state(t === undefined ? this.time : t, this.noGravity), x, y, inv); };
  // The same leaving the lifts out: for people, whom a lift carries instead.
  const OPEN = { columns: [] };
  P.upAbout = function (x, y, inv, t) { return upAt(OPEN, state(t === undefined ? this.time : t, this.noGravity), x, y, inv); };
  P.liftAt = function (x, y, pad) { for (const c of this.plumb.columns) if (RH.hypot(x - c.x, y - c.y) < c.r + pad) return c; return null; };
  // The pull on something in the air at (x, y): minus when it goes up.
  P.pullAt = function (x, y) { const s = this.gravState(); return upAt(this.plumb, s, x, y) ? -s.g : s.g; };
  // Is there a slab over this place (with room to land on it)?
  P.underSlab = function (x, y, pad) {
    const S = this.plumb.up, m = pad || 0, ax = Math.abs(x), ay = Math.abs(y);
    return ax < S.x - m && ay < S.y - m && ax + ay < S.x + S.y - S.cut - m * 1.4 && RH.hypot(x, y) > this.plumb.well + m;
  };
  P.onPlateau = function (x, y, pad) {
    const S = this.plumb.low, m = pad || 0, ax = Math.abs(x), ay = Math.abs(y);
    return ax < S.x - m && ay < S.y - m && ax + ay < S.x + S.y - S.cut - m * 1.4 && RH.hypot(x, y) > this.plumb.well + m;
  };

  // The same body the right way up: the world given half a turn about the line y = 0, z = C / 2, which is also how
  // the hitboxes are built and the figures and the camera are drawn (src/view.js). out: reused.
  RH.turned = function (p, C, out) {
    const q = Object.assign(out || {}, p);
    q.y = -p.y; q.z = C - p.z; q.vy = -p.vy; q.vz = -p.vz; q.aim = -p.aim; q.pitch = -p.pitch; q.punchY = -p.punchY; q.inv = 0; q.turned = true;
    if (p.dashY) q.dashY = -p.dashY;
    if (p.input) { q.input = Object.assign(q.ownInput || (q.ownInput = {}), p.input); q.input.aim = -p.input.aim; q.input.pitch = -p.input.pitch; }
    return q;
  };
  // Turns a body over when down has changed where it is, or when it steps into a lift.
  // p.lift: 1 while one carries it, 2 once it is across and until it has walked clear, 0 otherwise. Nothing turns it
  // over on the way. p.grip: it stands on the plate it was brought to although things fall the other way there; that
  // holds until down agrees with it again (from then on the plain rules), or it goes over the edge of that plate.
  P.orient = function (p) {
    const C = this.plumb.ceil, about = this.upAbout(p.x, p.y, p.inv);
    if (p.lift === 1) {
      if (this.liftAt(p.x, p.y, 40)) return;
      // Thrown out of it on the way: on to the plate it was bound for.
      p.lift = 0; p.grip = about !== p.inv ? 1 : 0;
    }
    if (p.lift === 2 && !this.liftAt(p.x, p.y, LIFT.OFF)) p.lift = 0;
    if (p.grip && (about === p.inv || (p.inv ? p.z - C : -p.z) > LIFT.LET_GO)) p.grip = 0;
    if (!p.grip && about !== p.inv) {
      // Set down inside a lift by the turning of the map: that is no reason to be sent straight back.
      p.lift = this.liftAt(p.x, p.y, LIFT.OFF) ? 2 : 0;
      this.turnOver(p, about);
    } else if (!p.lift && (p.inv ? C - p.z : p.z) < LIFT.STEP && this.liftAt(p.x, p.y, LIFT.ON)) {
      p.lift = 1; p.grip = 0; p.vz = 0; p.dashT = 0;
      this.turnOver(p, 1 - p.inv);
    }
  };
  // About its middle, so nothing jumps.
  P.turnOver = function (p, up) {
    const tall = RH.bodyOf(p);
    p.z += up ? tall : -tall;
    p.inv = up;
    p.ground = false; p.coyote = 0; p.stance = 0; p.stanceDir = 1;
    this.emit('flip', { x: p.x, y: p.y, z: RH.midZ(p), id: p.id, up });
  };

  // Runs fn with p, and everything solid, in the mirror; what it announces is put back the right way round.
  P.inMirror = function (p, fn) {
    const C = this.plumb.ceil, n = this.events.length;
    p.z = C - p.z; p.vz = -p.vz;
    this._mirror = true;
    fn();
    this._mirror = false;
    p.z = C - p.z; p.vz = -p.vz;
    for (let i = n; i < this.events.length; i++) { const e = this.events[i]; if (e.z !== undefined) e.z = C - e.z; e.up = 1; }
  };

  const move = P.move, collide = P.collide;
  P.move = function (p, dt) {
    if (!this.plumb) return move.call(this, p, dt);
    this.orient(p);
    const s = this.gravState(), n = this.events.length;
    this.pull = s.g;
    if (p.lift === 1) { this.ride(p, dt); return; }
    // Leaning: feet on the floor slide a little, less the lower the body is; in the air there is nothing to hold on to.
    if (s.lean && !(p.dashT > 0)) {
      const k = s.lean.k * (p.ground ? LEAN.ground * (1 - 0.42 * Math.min(2, p.low || 0)) : LEAN.air) * dt;
      p.x += s.lean.x * k; p.y += s.lean.y * k;
    }
    if (p.inv) this.inMirror(p, () => move.call(this, p, dt)); else move.call(this, p, dt);
    for (let i = n; i < this.events.length; i++) { const e = this.events[i]; if (e.type === 'land' && e.id === p.id) p.landV = e.v; }
  };
  // Carried by a lift: at its own even pace, whatever the pull, slower at both ends, and kept inside it.
  P.ride = function (p, dt) {
    const c = this.liftAt(p.x, p.y, 40), far = p.inv ? this.plumb.ceil - p.z : p.z, way = p.inv ? 1 : -1;
    const v = Math.min(LIFT.PACE, Math.abs(p.vz) + LIFT.GAIN * dt, Math.sqrt(LIFT.SOFT * LIFT.SOFT + 2 * LIFT.GAIN * Math.max(0, far)));
    p.vz = v * way; this.pull = 0; p.jumpBuf = 0; p.jumpHeld = true;
    if (p.inv) this.inMirror(p, () => move.call(this, p, dt)); else move.call(this, p, dt);
    const dx = p.x - c.x, dy = p.y - c.y, d = RH.hypot(dx, dy), most = c.r - LIFT.WALL;
    if (d > most) { p.x = c.x + (dx / d) * most; p.y = c.y + (dy / d) * most; }
    if (p.ground) { p.lift = 2; p.grip = this.upAbout(p.x, p.y, p.inv) !== p.inv ? 1 : 0; }
  };
  P.collide = function (p) {
    if (!this.plumb || !p.inv || this._mirror) return collide.call(this, p);
    const C = this.plumb.ceil;
    p.z = C - p.z;
    this._mirror = true;
    collide.call(this, p);
    this._mirror = false;
    p.z = C - p.z;
  };

  // ---- Coming in, and what falls out of a hand -----------------------------------------------------------
  // Will somebody who starts here still have a floor in a few seconds?
  const holds = (game, s, from, to) => {
    for (let e = from; e <= to; e += 0.6) if (game.upHere(s.x, s.y, undefined, game.time + e) !== (s.up ? 1 : 0)) return false;
    return true;
  };
  // Where a fighter can start now; inv given: where one thrown from that plate can come down.
  P.plumbSpawns = function (inv) {
    const all = this.arena.spawns;
    if (inv !== undefined) {
      const own = all.filter((s) => (s.up ? 1 : 0) === inv), ok = own.filter((s) => holds(this, s, 1.4, 2.6));
      return ok.length ? ok : own;
    }
    const ok = all.filter((s) => holds(this, s, 0, 4.8));
    // Nowhere for certain: on the slab, from where the worst that can happen is a fall to the floor under it.
    return ok.length > 1 ? ok : all.filter((s) => s.up);
  };
  P.plumbDrop = function (x, y, weapon, z) {
    const up = this.upHere(x, y), C = this.plumb.ceil;
    this._mirror = !!up;
    const floor = this.floorUnder(x, y, up ? C - z : z);
    this._mirror = false;
    // Over the edge the gun is gone too.
    if (floor < -1000) return;
    this.pickups.push({ id: this.nextPickupId++, x, y, z: up ? C - floor : floor, up, item: weapon.type, v: weapon.v || 0, ammo: weapon.ammo, mag: weapon.mag, hits: weapon.hits, prize: weapon.prize, active: true, timer: 0, dropped: true, ttl: 12 });
  };

  // ---- The host's part: what gravity does to people, and the moments worth hearing -------------------------
  const LOST = 470; // this far past a floor is far enough
  P.stepGravity = function (dt) {
    const t = this.time, C = this.plumb.ceil, was = this._gravWas === undefined || this._gravWas > t ? Math.max(0, t - dt) : this._gravWas;
    this._gravWas = t;
    const past = (T) => was < T && t >= T;
    if (this.gravOn() && t - was < 1) {
      STARTS.forEach((T, i) => { if (past(T)) this.emit('gravstage', { x: 0, y: 0, z: 200, stage: i + 1 }); });
      for (const T of DROP.at) { if (past(T - DROP.warn)) this.emit('gravwarn', { x: 0, y: 0, z: 200, kind: 'drop' }); if (past(T)) this.emit('gravslam', { x: 0, y: 0, z: 0 }); }
      for (const T of LEAN.at) { if (past(T - LEAN.warn)) this.emit('gravwarn', { x: 0, y: 0, z: 200, kind: 'lean' }); if (past(T)) this.emit('gravlean', { x: 0, y: 0, z: 200 }); }
      for (const [a, b] of TURN.at) {
        if (past(a - TURN.warn)) this.emit('gravwarn', { x: 0, y: 0, z: 200, kind: 'turn', up: 1 });
        if (past(b - TURN.back)) this.emit('gravwarn', { x: 0, y: 0, z: 200, kind: 'turn', up: 0 });
        if (past(a) || past(b)) this.emit('gravturn', { x: 0, y: 0, z: 200, up: past(a) ? 1 : 0 });
      }
      if (past(STARTS[3] - SPLIT.warn)) this.emit('gravwarn', { x: 0, y: 0, z: 200, kind: 'split' });
      this.loose.forEach((w, i) => {
        const l = looseAt(this.plumb, i, t, false), z = l.up ? C : 0;
        if (l.t > was && l.t <= t) this.emit('looseoff', { x: w.x, y: w.y, z: l.up ? 0 : C, wall: i });
        const land = l.t + Math.sqrt((2 * (C - this.plumb.loose[i].tall)) / FALL);
        if (l.t > 0 && was < land && t >= land) { this.emit('looseland', { x: w.x, y: w.y, z, up: l.up, wall: i }); this.noise(w.x, w.y, -1, 500); }
      });
    }
    const slammed = this.gravOn() && DROP.at.some((T) => t >= T && t < T + DROP.slam + 0.35);
    for (const p of this.players) {
      const v = p.landV || 0;
      p.landV = 0;
      if (!p.alive || p.flyT > 0) continue;
      // Caught in the air by the slam: the higher, the harder.
      if (slammed && v > 520) this.hazardHit(p, Math.round(RH.clamp((v - 380) / 21, 10, 45) * crush), 'slam', 0, 1, 0, 0);
      if (!p.alive) continue;
      const deep = p.inv ? p.z - C : -p.z;
      if (deep < LOST) continue;
      p.invuln = 0; p.bone = 0;
      this.hazardHit(p, 999, 'void', 0, 1, 0, 0);
      if (p.alive) this.spawn(p);
    }
  };

  // ---- For the bots -----------------------------------------------------------------------------------
  // Seconds until this place drops whoever stands on it into the sky, looking up to `ahead` seconds on (Infinity: safe).
  P.gravDoom = function (x, y, ahead) {
    if (!this.gravOn() || this.underSlab(x, y, 6)) return Infinity;
    for (let e = 0; e <= ahead; e += 0.4) if (this.upHere(x, y, undefined, this.time + e)) return e;
    return Infinity;
  };
  // The nearest place with a slab over it.
  P.gravRefuge = function (x, y) {
    const S = this.plumb.up, m = 74, hx = S.x - m, hy = S.y - m;
    let rx = RH.clamp(x, -hx, hx), ry = RH.clamp(y, -hy, hy);
    const over = Math.abs(rx) + Math.abs(ry) - (hx + hy - S.cut);
    if (over > 0) { rx -= Math.sign(rx) * over / 2; ry -= Math.sign(ry) * over / 2; }
    const d = RH.hypot(rx, ry), w = this.plumb.well + 80;
    if (d < w) { rx = d < 1 ? w : (rx / d) * w; ry = d < 1 ? 0 : (ry / d) * w; }
    return [rx, ry];
  };
  // Can this bit of loot be walked to from where p is, and is it a sane idea?
  P.gravReach = function (p, k, travel) {
    if ((k.up ? 1 : 0) !== (p.grip ? p.inv : this.upAbout(k.x, k.y))) return false;
    const h = k.up ? this.plumb.ceil - k.z : k.z || 0;
    if (h > 40 && !(p.jet > 3)) return false;
    return this.gravDoom(k.x, k.y, travel + 3) === Infinity;
  };
  // Keeps a jump or a dash from carrying a bot over a rail.
  P.gravGuard = function (p, inp) {
    const S = p.inv ? this.plumb.up : this.plumb.low, ax = Math.abs(p.x), ay = Math.abs(p.y);
    const near = Math.min(S.x - ax, S.y - ay, (S.x + S.y - S.cut - ax - ay) * 0.71, RH.hypot(p.x, p.y) - this.plumb.well);
    const s = this.gravState(), light = s.g < 0.55 ? 1.7 : 1, warn = s.warn && s.warn.kind === 'drop';
    if (near < 150 * light || warn || s.lean) { inp.jump = false; if (!p.ground) inp.dash = false; }
    if (p.ground || near > 130 * light) return;
    // In the air and close to it: steer back in.
    const l = RH.hypot(p.x, p.y) || 1, out = RH.hypot(p.x, p.y) < this.plumb.well + 160 ? 1 : -1;
    inp.mx = (p.x / l) * out; inp.my = (p.y / l) * out;
  };
})(globalThis.RH = globalThis.RH || {});
