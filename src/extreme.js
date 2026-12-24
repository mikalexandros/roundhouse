// The boss at Extreme. On top of a quicker, wider version of itself (src/boss.js) every boss gets attacks it has at no
// other level, in every wave, of two sorts: answers to its own blows (a stomp sends an aftershock, a crashed handcar
// burns, a landing loose wall rings the plate) and moves of a director that picks one every few seconds, more often the
// longer the match runs, and opens every wave with the one that belongs to it.
//
// All of it is made of five things, each told well before it can hurt:
//   blast  a circle that fills, then a hit in it          ring   a front running out (or in) over the floor: jump it
//   lane   a strip, then something running down it        patch  a stretch of floor that burns, scalds or bites
//   well   a place that pulls everybody in
// None of them changes once it is there: where it is and what it does follow from the match clock, so a guest needs to
// hear of each one once and draws and feels it on time. Only the host lets them hurt.
// No DOM: runs headless. Units as everywhere in the sim: 40 = 1 m, z up; an angle a points to (cos a, sin a).
(function (RH) {
  'use strict';
  const Game = RH.Game;
  if (!Game || !RH.BOSS) return;
  const P = Game.prototype, TAU = Math.PI * 2, R = RH.PLAYER_R;

  const TYPES = ['blast', 'ring', 'patch', 'well', 'lane'];
  // What there is. n: its name when it kills. dmg: a full hit (a patch: every tick). push, lift: how it throws.
  // high: how far over its floor it still reaches. wet: only in water; float: on the water, dive under it.
  const KINDS = {
    // the yard
    splinter: { n: 'Slate splinters', dmg: 9, push: 160, lift: 60, high: 90 },
    slates: { n: 'Falling slates', dmg: 20, push: 240, lift: 110, high: 110 },
    shudder: { n: 'The shaking yard', dmg: 11, push: 240, lift: 260 },
    scald: { n: 'Scalding water', dmg: 5, push: 0, lift: 0, high: 30 },
    steam: { n: 'Wall of steam', dmg: 6, push: 60, lift: 0, high: 130 },
    wreckage: { n: 'Exploding handcar', dmg: 26, push: 620, lift: 280, high: 120 },
    fire: { n: 'Burning yard', dmg: 6, push: 0, lift: 0, high: 40 },
    ghost: { n: 'Ghost train', dmg: 34, push: 950, lift: 340, high: 150 },
    crateload: { n: 'Hungry crate', dmg: 9, push: 220, lift: 230 },
    slag: { n: 'Hot slag', dmg: 6, push: 0, lift: 0, high: 34 },
    load: { n: 'Dropped load', dmg: 32, push: 560, lift: 260, high: 130 },
    magnet: { n: 'Crane magnet', dmg: 0 },
    keg: { n: 'Bursting barrel', dmg: 20, push: 480, lift: 240, high: 120 },
    furnace: { n: 'The furnace', dmg: 14, push: 260, lift: 270 },
    boiler: { n: 'Boiler burst', dmg: 24, push: 520, lift: 240, high: 140 },
    // the Leader
    after: { n: "The Leader's aftershock", dmg: 13, push: 360, lift: 330 },
    shard: { n: "The Leader's medals", dmg: 9, push: 180, lift: 80, high: 120 },
    echo: { n: "The Leader's applause", dmg: 11, push: 420, lift: 330 },
    trace: { n: "The Leader's guns", dmg: 14, push: 220, lift: 120, high: 130 },
    barrage: { n: "The Leader's guns", dmg: 26, push: 460, lift: 260, high: 160 },
    blaze: { n: "The Leader's fires", dmg: 7, push: 0, lift: 0, high: 60 },
    burn: { n: "The Leader's gaze", dmg: 6, push: 0, lift: 0, high: 50 },
    scrap: { n: 'Thrown machine', dmg: 18, push: 380, lift: 200, high: 140 },
    crack: { n: "The Leader's fissure", dmg: 22, push: 300, lift: 520, high: 90 },
    verdict: { n: "The Leader's judgement", dmg: 26, push: 340, lift: 240, high: 260 },
    grip: { n: "The Leader's iron grip", dmg: 0 },
    crush: { n: "The Leader's iron grip", dmg: 34, push: 900, lift: 420, high: 200 },
    stone: { n: 'Falling masonry', dmg: 18, push: 260, lift: 140, high: 140 },
    meteor: { n: 'The falling sky', dmg: 28, push: 560, lift: 300, high: 160 },
    plinth: { n: 'The broken plinth', dmg: 14, push: 380, lift: 380 },
    // the night ferry
    cargo: { n: 'Her cargo', dmg: 20, push: 360, lift: 180, high: 110 },
    plaster: { n: 'Falling plaster', dmg: 17, push: 220, lift: 90, high: 110 },
    horn: { n: "The ferry's horn", dmg: 9, push: 520, lift: 230 },
    lamp: { n: 'Falling lamp', dmg: 16, push: 180, lift: 80, high: 110 },
    live: { n: 'Live wire', dmg: 6, push: 0, lift: 0, high: 60, wet: true },
    whirl: { n: 'The whirlpool', dmg: 0 },
    spout: { n: 'The whirlpool', dmg: 24, push: 480, lift: 420, high: 150 },
    oil: { n: 'Burning oil', dmg: 6, push: 0, lift: 0, high: 60, float: true },
    depth: { n: 'Depth charge', dmg: 26, push: 480, lift: 330, high: 120, deep: 220 },
    hull: { n: 'The breaking hull', dmg: 13, push: 420, lift: 260, float: true },
    // gravity
    slamring: { n: 'The plumb bob', dmg: 13, push: 110, lift: 190 },
    star: { n: 'Falling star', dmg: 18, push: 110, lift: 120, high: 110 },
    stones: { n: 'The marching stones', dmg: 17, push: 110, lift: 90, high: 110 },
    hole: { n: 'The black star', dmg: 0 },
    nova: { n: 'The black star', dmg: 28, push: 150, lift: 260, high: 130 },
    bolt: { n: 'Lightning', dmg: 20, push: 70, lift: 60, high: 160 },
    thread: { n: 'The crossed threads', dmg: 22, push: 90, lift: 160, high: 110 },
    wallring: { n: 'The falling walls', dmg: 11, push: 90, lift: 190 },
    eclipse: { n: 'The eclipse', dmg: 14, push: 60, lift: 200 },
    storm: { n: 'The storm wall', dmg: 6, push: 0, lift: 0, high: 90 },
    // the spirit
    quill: { n: 'Feather of light', dmg: 17, push: 130, lift: 90, high: 110 },
    toll: { n: 'Ring of light', dmg: 14, push: 220, lift: 200 },
    glare: { n: 'Burning light', dmg: 6, push: 0, lift: 0, high: 60 },
    curtain: { n: 'Wall of light', dmg: 7, push: 60, lift: 0, high: 130 },
    spoke: { n: 'The turning wheel', dmg: 22, push: 240, lift: 170, high: 100 },
    call: { n: 'The call', dmg: 0 },
    burst: { n: 'The call', dmg: 32, push: 420, lift: 300, high: 150 },
    sunfall: { n: 'Falling sun', dmg: 27, push: 380, lift: 240, high: 140 },
  };
  const KEYS = Object.keys(KINDS);
  // The deaths, by whose they are (the death screen and the kill feed: src/hud.js). The game knows them as x + kind.
  const FERRY = ['cargo', 'plaster', 'horn', 'lamp', 'live', 'spout', 'oil', 'depth', 'hull'];
  for (const k of KEYS) {
    const id = 'x' + k, n = KINDS[k].n, i = KEYS.indexOf(k);
    if (RH.HAZARD_NAMES) RH.HAZARD_NAMES[id] = n;
    if (FERRY.includes(k)) { if (RH.TIDE_NAMES) RH.TIDE_NAMES[id] = 'The sea'; }
    else if (i >= KEYS.indexOf('quill')) { if (RH.SPIRIT_NAMES) RH.SPIRIT_NAMES[id] = 'The spirit'; }
    else if (i >= KEYS.indexOf('slamring')) { if (RH.GRAVITY_NAMES) RH.GRAVITY_NAMES[id] = 'Gravity'; }
    else if (i >= KEYS.indexOf('after') && i < KEYS.indexOf('cargo')) { if (RH.LEADER_NAMES) RH.LEADER_NAMES[id] = n; }
  }

  // What a move is called and what to do about it, for the line on the screen.
  const SAY = {
    march: ['Slate march', 'step out of the line'], cage: ['Boxed in', 'break out before it closes'], front: ['Steam wall', 'through the gaps'], ghost: ['Ghost train', 'off the line'],
    load: ['Dropped load', 'out of its shadow, then jump'], magnet: ['Crane magnet', 'run, it lets go with a bang'], rush: ['Rush hour', 'three trains'], furnace: ['Furnace', 'jump the rings'], boiler: ['Boiler burst', 'away from the machines'],
    tracer: ['Tracer fire', 'keep moving'], carpet: ['Carpet bombing', 'between the rows'], storm: ['Firestorm', 'it drifts after you'], verdict: ['Judgement', 'stand between the lines'], grip: ['Iron grip', 'run from the middle'],
    meteor: ['The sky falls', 'watch the ground'], plinth: ['The plinth breaks', 'jump the rings'],
    cargo: ['Loose cargo', 'watch the floor'], horn: ['Her horn', 'jump it'], lamps: ['Falling lamps', 'keep moving, out of the water'], live: ['Live wire', 'out of the water'], whirl: ['Whirlpool', 'swim for it'], oil: ['Burning oil', 'dive under it'],
    depth: ['Depth charges', 'away from the marks'], twins: ['Two whirlpools', 'keep to the edges'], sink: ['She breaks up', 'jump or dive'],
    stars: ['Starfall', 'watch the floor'], blackstar: ['Black star', 'run from the middle'], walk: ['Lightning', 'keep moving'], threads: ['Crossed threads', 'stand between the lines'], eclipse: ['Eclipse', 'jump the closing rings'],
    wall: ['Storm wall', 'through the gaps'], twinstars: ['Twin stars', 'keep off the middle'],
    quills: ['Feather rain', 'watch the floor'], beams: ['Hunting light', 'keep moving'], curtain: ['Wall of light', 'through the gaps'], bells: ['Three bells', 'jump the rings'], spokes: ['Crossed light', 'stand between the lines'],
    call: ['The call', 'run, it ends with a blast'], columns: ['Marching light', 'step out of the line'], suns: ['The suns fall', 'watch the floor'], dawns: ['Closing dawn', 'jump the closing rings'],
  };

  const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
  const SLOTS = 72;

  // Whose match this is, or '' (another level, no boss, or no map with one).
  P.xBoss = function () {
    if (this.boss !== 'extreme') return '';
    if (this.spiritOn && this.spiritOn()) return 'spirit';
    if (this.gravOn && this.gravOn()) return 'gravity';
    if (this.tideOn && this.tideOn()) return 'tide';
    if (this.leaderOn && this.leaderOn()) return 'leader';
    return this.hazardsOn && this.hazardsOn() ? 'hazards' : '';
  };
  const wave = (g, b) => (b === 'spirit' ? (g.spirit ? g.spirit.stage : 0) : b === 'gravity' ? RH.gravity.stage(g.time) : b === 'tide' ? RH.tide.stage(g.time) : b === 'leader' ? (g.leader ? g.leader.stage : 0) : g.hz ? g.hz.stage : 0);
  const heatOf = (g, b) => (b === 'spirit' ? RH.spirit.heat(g.time) : b === 'gravity' ? RH.gravity.heat(g.time) : b === 'tide' ? RH.tide.heat(g.time) : b === 'leader' ? RH.leaderHeat(g.time, g.boss) : RH.hazardHeat(g.time, g.boss));

  // The slots everything lies in: 0 or an entity. A guest gets the same list from the host.
  const fresh = () => ({ slots: new Array(SLOTS).fill(0), id: 1, jobs: [], wave: 0, next: 0, last: null, mem: [], camp: [], rng: null, count: 0 });
  P.xList = function () { return this.xt ? this.xt.slots : []; };

  // Puts one down. t: the moment it hits (blast), starts to run (ring, lane) or to work (patch, well). T: how long it is
  // told before (blast, lane), or how long it lasts (patch, well). a, b, c, d: see the four functions under this.
  P.xAdd = function (type, kind, x, y, z, up, t, T, a, b, c, d) {
    const X = this.xt, i = X.slots.indexOf(0);
    if (i < 0) return null;
    const o = { id: X.id++, type, kind, x: r1(x), y: r1(y), z: r1(z), up: up ? 1 : 0, t: r3(t), T: r3(T), a: r3(a), b: r3(b || 0), c: r3(c || 0), d: r3(d || 0), hit: 0 };
    X.slots[i] = o; X.count++;
    return o;
  };

  // ---- where things are at time t (host, guest and picture alike) ----
  const front = (o, t) => (o.a > 0 ? o.c + o.a * (t - o.t) : o.b + o.a * (t - o.t));      // a ring: a speed, b reach, c from
  const patchAt = (o, t, out) => { const e = Math.max(0, t - o.t); out[0] = o.x + o.b * e; out[1] = o.y + o.c * e; return out; }; // a radius, b c drift
  const over = (o, t) => t > (o.type === 'blast' ? o.t + 0.6 : o.type === 'ring' ? o.t + (o.b - o.c) / Math.abs(o.a) : o.type === 'lane' ? o.t + o.b / o.d + 0.3 : o.t + o.T); // a lane: a angle, b length, c half width, d speed
  // How hard a well pulls at distance d from its middle: a radius, b strength.
  const pull = (o, d, t) => (d >= o.a || t < o.t || t > o.t + o.T ? 0 : o.b * (0.4 + 0.6 * (1 - d / o.a)) * Math.min(1, (t - o.t) / 0.5));

  // A well moves people itself, so a guest's own screen has to do the same: it is part of their movement.
  const move = P.move;
  P.move = function (p, dt) {
    if (this.xt && !(p.lift === 1) && !(p.flyT > 0) && !(p.veh >= 0)) for (const o of this.xt.slots) {
      if (!o || o.type !== 'well' || (o.up ? 1 : 0) !== (p.inv ? 1 : 0)) continue;
      const dx = o.x - p.x, dy = o.y - p.y, d = RH.hypot(dx, dy), k = pull(o, d, this.time);
      if (k > 0 && d > 6) { const s = Math.min(d, k * dt); p.x += (dx / d) * s; p.y += (dy / d) * s; }
    }
    return move.call(this, p, dt);
  };

  // ---- the hits (host) ----
  const feet = (g, p) => (g.plumb && p.inv ? g.plumb.ceil - p.z : p.z);
  P.xHit = function (p, o, K, dx, dy, k) {
    const id = 'x' + o.kind, dmg = Math.max(1, Math.round(K.dmg * k));
    // Whoever wears the spirit's halo is left alone by all of it.
    if (this.spirit && p.id === this.spirit.grace[0] && this.time < this.spirit.grace[1]) return false;
    if (this.shielded && this.shielded(p)) { const v = this.vehicles[p.veh]; if (v) this.damageVehicle(v, dmg * 8, -1, id, o.type === 'patch'); return true; }
    const ok = this.hazardHit(p, dmg, id, dx || 0.01, dy, K.push * k, p.inv ? 0 : K.lift * k);
    if (ok && p.alive && p.inv && K.lift) { p.vz = Math.min(p.vz, -K.lift * k); p.ground = false; }
    return ok;
  };
  // Is this body at the height it reaches?
  const within = (g, o, K, p, low, high) => {
    if ((o.up ? 1 : 0) !== (p.inv ? 1 : 0)) return false;
    const h = feet(g, p) - (o.up ? 0 : o.z);
    return h > -low && h < high;
  };

  const at = [0, 0];
  function strike(g, o, was, t) {
    const K = KINDS[o.kind];
    if (o.type === 'blast') {
      if (was >= o.t || t < o.t) return;
      let hit = 0;
      for (const p of g.players) {
        if (!p.alive || p.flyT > 0 || !within(g, o, K, p, K.deep || 90, K.high)) continue;
        const dx = p.x - o.x, dy = p.y - o.y, d = RH.hypot(dx, dy);
        if (d < o.a + R * 0.4 && g.xHit(p, o, K, dx, dy, 1 - 0.4 * Math.min(1, d / o.a))) hit++;
      }
      for (const q of g.crates.concat(g.barrels)) if (!q.dead && RH.hypot(q.x - o.x, q.y - o.y) < o.a * 0.8) g.damageProp(q, 60, 0);
      if (g.vehicles) for (const v of g.vehicles) if (v.alive && v.driver < 0 && v.z < 120 && RH.hypot(v.x - o.x, v.y - o.y) < o.a + 50) g.damageVehicle(v, K.dmg * 4, -1, 'x' + o.kind, true);
      g.emit('xblast', { x: o.x, y: o.y, z: o.z, up: o.up, kind: o.kind, r: o.a, hit });
    } else if (o.type === 'ring') {
      if (was < o.t && t >= o.t) g.emit('xring', { x: o.x, y: o.y, z: o.z, up: o.up, kind: o.kind });
      if (t < o.t) return;
      const r0 = front(o, Math.max(was, o.t)), r1 = front(o, t), a = Math.min(r0, r1) - 16, b = Math.max(r0, r1) + 16;
      for (const p of g.players) {
        if (!p.alive || p.flyT > 0 || (o.hit & (1 << p.id)) || (o.up ? 1 : 0) !== (p.inv ? 1 : 0)) continue;
        const dx = p.x - o.x, dy = p.y - o.y, d = RH.hypot(dx, dy);
        if (d < a || d > b) continue;
        // On its feet on the floor, or at the surface: in the air it passes under, and deep down over.
        const lv = g.waterLevel ? g.waterLevel() : 0, wet = p.swim;
        if (wet ? p.z < lv - 92 || p.z > lv - 24 : !p.ground || feet(g, p) > 130) continue;
        o.hit |= 1 << p.id;
        const s = o.a < 0 ? -1 : 1;
        g.xHit(p, o, K, dx * s, dy * s, 1 - 0.35 * Math.min(1, d / o.b));
      }
    } else if (o.type === 'lane') {
      if (was < o.t && t >= o.t) g.emit('xlane', { x: o.x, y: o.y, z: o.z, up: o.up, kind: o.kind, a: o.a, len: o.b, v: o.d });
      if (t < o.t) return;
      const ux = Math.cos(o.a), uy = Math.sin(o.a), s0 = (Math.max(was, o.t) - o.t) * o.d, s1 = (t - o.t) * o.d;
      for (const p of g.players) {
        if (!p.alive || p.flyT > 0 || (o.hit & (1 << p.id)) || !within(g, o, K, p, 90, K.high)) continue;
        const rx = p.x - o.x, ry = p.y - o.y, s = rx * ux + ry * uy, side = -rx * uy + ry * ux;
        if (s < s0 - 30 || s > s1 + 30 || s < 0 || s > o.b || Math.abs(side) > o.c + R * 0.5) continue;
        o.hit |= 1 << p.id;
        const sg = side < 0 ? -1 : 1;
        g.xHit(p, o, K, -uy * sg + ux * 0.7, ux * sg + uy * 0.7, 1);
      }
      for (const q of g.crates.concat(g.barrels)) { if (q.dead) continue; const rx = q.x - o.x, ry = q.y - o.y, s = rx * ux + ry * uy; if (s >= s0 && s < s1 && Math.abs(-rx * uy + ry * ux) < o.c) g.damageProp(q, 100, 0); }
    } else if (o.type === 'patch') {
      // A moment to be seen before it bites.
      if (t < o.t + 0.35 || t > o.t + o.T - 0.2 || !K.dmg) return;
      patchAt(o, t, at);
      const lv = g.waterLevel ? g.waterLevel() : 0, bite = o.bite || (o.bite = {});
      for (const p of g.players) {
        if (!p.alive || p.flyT > 0 || bite[p.id] > t) continue;
        const dx = p.x - at[0], dy = p.y - at[1];
        if (dx * dx + dy * dy > o.a * o.a) continue;
        // In the water, with some part of them; on it, unless they are well under; or on the floor.
        if (K.wet ? !(lv - p.z > 3) || p.z > lv : K.float ? p.z < lv - 86 || p.z > lv + 14 : !within(g, o, K, p, 30, K.high)) continue;
        bite[p.id] = t + 0.4;
        g.xHit(p, o, K, dx, dy, 1);
      }
    }
  }

  // ---- putting them down: what the moves are written with ----
  // g the match, rand its dice, w who it is after (a fighter), now the clock.
  class Hand {
    constructor(g) { this.g = g; this.rand = g.xt.rng; }
    get now() { return this.g.time; }
    rnd(a, b) { return a + (b - a) * this.rand(); }
    // The floor somebody at w's height would stand on there; null: no floor (past the edge of a plate).
    floor(x, y, w) {
      const g = this.g;
      if (g.plumb) return (w.inv ? g.underSlab(x, y, 8) : g.onPlateau(x, y, 8)) ? (w.inv ? g.plumb.ceil : 0) : null;
      if (Math.abs(x) > g.arena.w / 2 - 20 || Math.abs(y) > g.arena.h / 2 - 20) return null;
      return Math.min(g.floorUnder(x, y, Math.max(0, w.z) + 30), Math.max(0, w.z) + 38);
    }
    // ...or the water over it, if there is any.
    top(x, y, w) { const f = this.floor(x, y, w); return f === null ? null : Math.max(f, this.g.waterLevel ? this.g.waterLevel() : 0); }
    // Where w will be in s seconds, if they keep going, k of the way.
    ahead(w, s, k) { return [w.x + (w.vx || 0) * s * (k === undefined ? 1 : k), w.y + (w.vy || 0) * s * (k === undefined ? 1 : k)]; }
    blast(kind, x, y, w, wait, r, told) {
      const z = this.top(x, y, w);
      return z === null ? null : this.g.xAdd('blast', kind, x, y, z, w.inv, this.now + wait, Math.min(wait, told || wait), r);
    }
    ring(kind, x, y, z, up, wait, speed, reach, from) { return this.g.xAdd('ring', kind, x, y, z, up, this.now + wait, 0, speed, reach, from || 20); }
    patch(kind, x, y, w, wait, life, r, vx, vy) {
      const z = KINDS[kind].wet || KINDS[kind].float ? this.top(x, y, w) : this.floor(x, y, w);
      return z === null ? null : this.g.xAdd('patch', kind, x, y, z, w.inv, this.now + wait, life, r, vx, vy);
    }
    well(kind, x, y, w, wait, life, r, strength) { const z = this.top(x, y, w); return z === null ? null : this.g.xAdd('well', kind, x, y, z, w.inv, this.now + wait, life, r, strength); }
    lane(kind, x, y, z, up, angle, len, half, wait, speed) { return this.g.xAdd('lane', kind, x, y, z, up, this.now + wait, wait, angle, len, half, speed); }
    later(wait, fn) { this.g.xt.jobs.push({ t: this.now + wait, fn }); }
    // Shapes several bosses use, each in their own stuff.
    cage(kind, w, n, R1, r, last) {
      const a0 = this.rand() * TAU, [x, y] = this.ahead(w, 0.35), open = Math.floor(this.rand() * n);
      // One gap in the fence, and then the middle.
      for (let i = 0; i < n; i++) if (i !== open) { const a = a0 + (i / n) * TAU; this.blast(kind, x + Math.cos(a) * R1, y + Math.sin(a) * R1, w, 1.25 + (i / n) * 0.35, r); }
      this.blast(kind, x, y, w, 2.35, last, 1.5);
    }
    // One after another, each where they are about to be: whoever keeps changing direction walks out of it.
    trail(kind, w, n, beat, told, r, then) {
      for (let i = 0; i < n; i++) this.later(i * beat, () => {
        if (!w.alive) return;
        const [x, y] = this.ahead(w, told, 0.35 + 0.5 * this.rand()), a = this.rand() * TAU, d = this.rand() * r * 0.6;
        const o = this.blast(kind, x + Math.cos(a) * d, y + Math.sin(a) * d, w, told, r);
        if (o && then) then(o);
      });
    }
    // Scattered over everybody.
    rain(kind, each, from, to, near, far, r, told, then) {
      for (const p of this.g.players) if (p.alive) for (let i = 0; i < each; i++) {
        this.later(this.rnd(from, to), () => {
          if (!p.alive) return;
          const a = this.rand() * TAU, d = this.rnd(near, far), [x, y] = this.ahead(p, told, 0.6), o = this.blast(kind, x + Math.cos(a) * d, y + Math.sin(a) * d, p, told, r);
          if (o && then) then(o, p);
        });
      }
    }
    // Lines both ways round somebody, with room to stand between them.
    grid(kind, w, n, gap, half, len, told, speed) {
      const a = this.rand() * TAU, off = this.rnd(-0.3, 0.3) * gap, z = this.floor(w.x, w.y, w);
      if (z === null) return;
      for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) {
        const q = a + (k * Math.PI) / 2, s = (i - (n - 1) / 2) * gap + off, ux = Math.cos(q), uy = Math.sin(q);
        this.lane(kind, w.x - uy * s - ux * len / 2, w.y + ux * s - uy * len / 2, z, w.inv, q, len, half, told + k * 0.55, speed);
      }
    }
    // A row of patches with gaps, drifting across: walk through a gap.
    front(kind, w, n, r, gap, dist, speed, life) {
      const a = this.rand() * TAU, ux = Math.cos(a), uy = Math.sin(a);
      for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) * gap; this.patch(kind, w.x - ux * dist - uy * s, w.y - uy * dist + ux * s, w, 0.7, life, r, ux * speed, uy * speed); }
    }
  }

  // ---- the moves: w the wave from which it has it; the one marked first opens that wave ----
  const inYard = (g, m) => [g.arena.w / 2 - m, g.arena.h / 2 - m];
  // A line down one of the yard's tracks, right across the yard.
  function track(h, near) {
    const g = h.g, T = g.hz.runs;
    if (!T.length) return null;
    let best = null, bd = Infinity;
    for (const r of T) { const d = near ? Math.abs((near.x - r.x) * r.uy - (near.y - r.y) * r.ux) + h.rand() * 260 : h.rand(); if (d < bd) { bd = d; best = r; } }
    const [hw, hh] = inYard(g, 12);
    let s0 = 0, s1 = 0;
    const inside = (s) => Math.abs(best.x + best.ux * s) < hw && Math.abs(best.y + best.uy * s) < hh;
    while (inside(s0 - 20)) s0 -= 20;
    while (inside(s1 + 20)) s1 += 20;
    return { x: best.x + best.ux * s0, y: best.y + best.uy * s0, a: Math.atan2(best.uy, best.ux), len: s1 - s0, id: T.indexOf(best) >> 1 };
  }
  const train = (h, l, wait) => l && h.lane('ghost', l.x, l.y, 0, 0, l.a, l.len, 44, wait, 1250);

  const MOVES = {
    hazards: [
      { k: 'march', w: 1, first: true, go(h, w) {
        // They come down one after another, along the way you are going.
        const v = RH.hypot(w.vx, w.vy), a = v > 60 ? Math.atan2(w.vy, w.vx) : h.rand() * TAU;
        for (let i = 0; i < 8; i++) { const s = (i - 2) * 88; h.blast('slates', w.x + Math.cos(a) * s, w.y + Math.sin(a) * s, w, 1 + i * 0.13, 46); }
      } },
      { k: 'cage', w: 1, go(h, w) { h.cage('slates', w, 9, 150, 44, 74); } },
      { k: 'ghost', w: 2, first: true, go(h, w) { train(h, track(h, w), 1.5); } },
      { k: 'front', w: 2, go(h, w) { h.front('steam', w, 4, 74, 205, 330, 105, 6.5); } },
      { k: 'load', w: 3, first: true, go(h, w) {
        const [x, y] = h.ahead(w, 1, 0.6), z = h.floor(x, y, w);
        if (z === null) return;
        h.blast('load', x, y, w, 1.3, 125);
        h.ring('crateload', x, y, z, 0, 1.3, 430, 430, 90);
      } },
      { k: 'magnet', w: 3, go(h, w) {
        const a = h.rand() * TAU, x = w.x + Math.cos(a) * 150, y = w.y + Math.sin(a) * 150;
        if (h.well('magnet', x, y, w, 0.6, 3.1, 400, 205)) h.blast('load', x, y, w, 3.8, 140, 2.2);
      } },
      { k: 'rush', w: 4, first: true, go(h, w) { const seen = []; for (let i = 0; i < 9 && seen.length < 3; i++) { const l = track(h, i ? null : w); if (l && !seen.includes(l.id)) { seen.push(l.id); train(h, l, 1.5 + (seen.length - 1) * 0.8); } } } },
      { k: 'furnace', w: 4, go(h, w) {
        const r = h.g.arena.turntable.radius;
        for (let i = 0; i < 3; i++) h.ring('furnace', 0, 0, 0, 0, 1 + i * 0.95, 430, 1350, r);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; h.patch('fire', Math.cos(a) * (r + 66), Math.sin(a) * (r + 66), { z: 0, inv: 0 }, 0.8, 5, 46); }
      } },
      { k: 'boiler', w: 4, go(h) { for (const v of h.g.hz.vents) { h.blast('boiler', v.x, v.y, { z: 0, inv: 0 }, 1.7, v.r + 26); } } },
    ],
    leader: [
      { k: 'tracer', w: 1, first: true, go(h, w) { h.trail('trace', w, 10, 0.36, 0.95, 105); } },
      { k: 'cage', w: 1, go(h, w) { h.cage('barrage', w, 10, 400, 115, 230); } },
      { k: 'carpet', w: 2, first: true, go(h, w) {
        const a = h.rand() * TAU, ux = Math.cos(a), uy = Math.sin(a), off = h.rnd(-120, 120);
        for (let k = -1; k <= 1; k++) for (let i = 0; i < 7; i++) { const s = (i - 3) * 235, q = k * 440 + off; h.blast('barrage', w.x + ux * s - uy * q, w.y + uy * s + ux * q, w, 1.35 + i * 0.16 + (k + 1) * 0.28, 145, 1.5); }
      } },
      { k: 'storm', w: 2, go(h, w) { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + h.rand(), d = 720, v = 105; h.patch('blaze', w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, w, 0.7, 10, 165, -Math.cos(a + 0.12) * v, -Math.sin(a + 0.12) * v); } } },
      { k: 'verdict', w: 3, first: true, go(h, w) { h.grid('verdict', w, 3, 430, 62, 2600, 1.6, 2600); } },
      { k: 'grip', w: 3, go(h, w) {
        const a = h.rand() * TAU, x = w.x + Math.cos(a) * 330, y = w.y + Math.sin(a) * 330;
        if (h.well('grip', x, y, w, 0.7, 3.3, 950, 225)) h.blast('crush', x, y, w, 4, 300, 2.4);
      } },
      { k: 'meteor', w: 4, first: true, go(h) { h.rain('meteor', 9, 0, 4.2, 30, 560, 170, 1.35, (o, p) => { if (h.rand() < 0.35) h.patch('blaze', o.x, o.y, p, 1.4, 5, 110); }); } },
      { k: 'plinth', w: 4, go(h) { for (let i = 0; i < 4; i++) h.ring('plinth', 0, 0, 0, 0, 1 + i * 1.5, 900, 6200, 420); } },
    ],
    tide: [
      { k: 'cargo', w: 1, first: true, go(h) { h.rain('cargo', 4, 0, 2.2, 0, 210, 74, 1.15); } },
      { k: 'horn', w: 1, go(h) { h.ring('horn', 0, -300, 40, 0, 1.2, 620, 1900, 60); h.g.emit('ferryhorn', { x: 0, y: -281, z: 230, k: 0.9 }); } },
      { k: 'cage', w: 1, go(h, w) { h.cage('plaster', w, 8, 145, 46, 72); } },
      { k: 'lamps', w: 2, first: true, go(h, w) { h.trail('lamp', w, 7, 0.45, 0.95, 58, (o) => { h.patch('live', o.x, o.y, w, 1, 4, 88); }); } },
      { k: 'live', w: 2, go(h, w) { for (let i = 0; i < 3; i++) { const a = h.rand() * TAU, d = h.rnd(150, 330); h.patch('live', w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, w, 0.8, 8, 105, -Math.cos(a) * 34, -Math.sin(a) * 34); } } },
      { k: 'whirl', w: 3, first: true, go(h, w) { whirl(h, w, 180, 420); } },
      { k: 'oil', w: 3, go(h, w) { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + h.rand() * 0.8, d = h.rnd(150, 300); h.patch('oil', w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, w, 0.8, 10, 100, -Math.cos(a) * 27, -Math.sin(a) * 27); } } },
      { k: 'depth', w: 4, first: true, go(h) { h.rain('depth', 6, 0, 3.6, 0, 260, 108, 1.25); } },
      { k: 'twins', w: 4, go(h, w) { whirl(h, w, 260, 360); whirl(h, w, 260, 360); } },
      { k: 'sink', w: 4, go(h) { for (let i = 0; i < 3; i++) h.ring('hull', 0, -628, 40, 0, 1 + i * 1.5, 400, 1700, 110); h.rain('cargo', 3, 0.5, 4, 0, 240, 74, 1.15); } },
    ],
    gravity: [
      { k: 'stars', w: 1, first: true, go(h) { h.rain('star', 5, 0, 2.6, 0, 230, 62, 1.2); } },
      { k: 'cage', w: 1, go(h, w) { h.cage('star', w, 9, 150, 44, 74); } },
      { k: 'blackstar', w: 2, first: true, go(h, w) { hole(h, w, 360, 185); } },
      { k: 'walk', w: 3, first: true, go(h, w) { h.trail('bolt', w, 9, 0.42, 0.9, 58); } },
      { k: 'threads', w: 3, go(h, w) { h.grid('thread', w, 3, 215, 30, 1500, 1.5, 1500); } },
      { k: 'eclipse', w: 4, first: true, go(h) { const C = h.g.plumb; for (let i = 0; i < 3; i++) { h.ring('eclipse', 0, 0, 0, 0, 1 + i * 1.35, -330, 1050, C.well); h.ring('eclipse', 0, 0, C.ceil, 1, 1 + i * 1.35, -330, 680, C.well); } } },
      { k: 'wall', w: 4, go(h, w) { h.front('storm', w, 5, 66, 185, 330, 100, 6.5); } },
      { k: 'twinstars', w: 4, go(h, w) { hole(h, w, 300, 170); hole(h, { x: -w.x, y: -w.y, z: w.z, inv: w.inv }, 300, 170); } },
    ],
    spirit: [
      { k: 'quills', w: 1, first: true, go(h) { h.rain('quill', 5, 0, 2.6, 0, 230, 58, 1.15); } },
      { k: 'cage', w: 1, go(h, w) { h.cage('quill', w, 9, 165, 48, 84); } },
      { k: 'beams', w: 2, first: true, go(h, w) { h.trail('quill', w, 9, 0.42, 0.95, 66, (o) => { if (h.rand() < 0.4) h.patch('glare', o.x, o.y, w, 1.1, 3.5, 60); }); } },
      { k: 'curtain', w: 2, go(h, w) { h.front('curtain', w, 5, 78, 215, 360, 105, 7); } },
      { k: 'bells', w: 3, first: true, go(h, w) {
        const a = h.rand() * TAU;
        for (let i = 0; i < 3; i++) { const q = a + (i / 3) * TAU, x = w.x + Math.cos(q) * 420, y = w.y + Math.sin(q) * 420; h.ring('toll', x, y, 0, 0, 1 + i * 0.85, 430, 900, 40); }
      } },
      { k: 'spokes', w: 3, go(h, w) { h.grid('spoke', w, 3, 250, 34, 1700, 1.5, 1700); } },
      { k: 'call', w: 4, first: true, go(h, w) {
        const a = h.rand() * TAU, x = w.x + Math.cos(a) * 180, y = w.y + Math.sin(a) * 180;
        if (h.well('call', x, y, w, 0.7, 3.2, 480, 205)) h.blast('burst', x, y, w, 3.9, 160, 2.2);
      } },
      { k: 'columns', w: 4, go(h, w) {
        const v = RH.hypot(w.vx, w.vy), a = v > 60 ? Math.atan2(w.vy, w.vx) : h.rand() * TAU, ux = Math.cos(a), uy = Math.sin(a);
        for (let k = -1; k <= 1; k++) for (let i = 0; i < 7; i++) { const s = (i - 2) * 125, q = k * 210; h.blast('quill', w.x + ux * s - uy * q, w.y + uy * s + ux * q, w, 1.1 + i * 0.2 + Math.abs(k) * 0.35, 58); }
      } },
      { k: 'suns', w: 5, first: true, go(h) { h.rain('sunfall', 5, 0, 4, 20, 330, 98, 1.35, (o, p) => { if (h.rand() < 0.4) h.patch('glare', o.x, o.y, p, 1.4, 5, 82); }); } },
      { k: 'dawns', w: 5, go(h) { for (let i = 0; i < 3; i++) h.ring('toll', 0, 0, 0, 0, 1 + i * 1.4, -400, 1650, 90); } },
    ],
  };
  // A whirlpool where there is water enough; a waterspout when it closes.
  function whirl(h, w, off, r) {
    for (let i = 0; i < 12; i++) {
      const a = h.rand() * TAU, x = w.x + Math.cos(a) * off, y = w.y + Math.sin(a) * off, f = h.floor(x, y, w);
      if (f === null || h.g.waterLevel() - f < 14) continue;
      if (h.well('whirl', x, y, w, 0.7, 4.2, r, 195)) h.blast('spout', x, y, w, 4.9, 120, 2);
      return;
    }
  }
  // Well inside the plate, so it holds people on rather than dragging them off.
  function hole(h, w, r, strength) {
    const S = w.inv ? h.g.plumb.up : h.g.plumb.low, a = h.rand() * TAU, x = RH.clamp(w.x + Math.cos(a) * 170, -S.x * 0.62, S.x * 0.62), y = RH.clamp(w.y + Math.sin(a) * 170, -S.y * 0.6, S.y * 0.6);
    if (h.well('hole', x, y, w, 0.7, 3.2, r, strength)) h.blast('nova', x, y, w, 3.9, 125, 2.2);
  }

  // ---- the answers: what its own blows bring on top ----
  const flat = { z: 0, inv: 0, vx: 0, vy: 0 };
  const near = (g, x, y) => { let best = null, bd = Infinity; for (const p of g.players) if (p.alive) { const d = RH.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } } return best; };
  const ANSWERS = {
    hazards: {
      slate(h, e) { const a = h.rand() * TAU; for (let i = 0; i < 3; i++) { const q = a + (i / 3) * TAU; h.blast('splinter', e.x + Math.cos(q) * 104, e.y + Math.sin(q) * 104, flat, 0.6, 32); } },
      tremor(h) { if (h.rand() < 0.7) h.ring('shudder', 0, 0, 0, 0, 0.8, 480, 1250, h.g.arena.turntable.radius); },
      vent(h, e) { const p = near(h.g, e.x, e.y); if (p) { const a = Math.atan2(p.y - e.y, p.x - e.x); h.patch('scald', e.x + Math.cos(a) * (e.r + 40), e.y + Math.sin(a) * (e.r + 40), flat, 0.5, 5, 62); } },
      cartcrash(h, e) { h.blast('wreckage', e.x, e.y, flat, 0.6, 115); h.patch('fire', e.x, e.y, flat, 0.7, 5.5, 66); },
      thud(h, e) { h.ring('crateload', e.x, e.y, 0, 0, 0.12, 330, 210, 30); },
      // The hooks are hot by the third wave: what drips off them at the end of a swing goes on glowing.
      creak(h, e) { if (h.g.hz.stage >= 3 && h.rand() < 0.45) h.patch('slag', e.x, e.y, flat, 0.45, 4, 40); },
      bonk(h, e) { h.blast('keg', e.x, e.y, flat, 0.7, 112); h.patch('fire', e.x, e.y, flat, 0.8, 4, 50); },
    },
    leader: {
      lstomp(h, e) { h.ring('after', e.x, e.y, 0, 0, 0.1, 640, 1050, 330); },
      lpop(h, e) { const a = h.rand() * TAU; for (let i = 0; i < 2; i++) h.blast('shard', e.x + Math.cos(a + i * Math.PI) * 190, e.y + Math.sin(a + i * Math.PI) * 190, flat, 0.65, 90); },
      lclap(h) { const L = h.g.leader; h.ring('echo', L.x, L.y, 0, 0, 0.55, 900, 2000, 300); },
      lboom(h, e) { if (h.g.leader.stage >= 2 && h.rand() < 0.55) h.patch('blaze', e.x, e.y, flat, 0.3, 6, 125); },
      limpact(h, e) { h.patch('blaze', e.x, e.y, flat, 0.4, 8, 190); const a = h.rand() * TAU; for (let i = 0; i < 4; i++) h.blast('scrap', e.x + Math.cos(a + i * 1.571) * 470, e.y + Math.sin(a + i * 1.571) * 470, flat, 0.95, 105); },
      lland(h, e) { const a = h.g.leader.yaw + 0.4; for (let i = 0; i < 4; i++) h.lane('crack', e.x, e.y, 0, 0, a + i * 1.571, 1500, 55, 0.6, 1700); },
      // He has stopped running: the lane he took goes on burning, and the skid sends a wave on.
      lskid(h, e) { h.ring('after', e.x, e.y, 0, 0, 0.2, 640, 1000, 300); },
      lstep(h, e) { if (h.g.leader.act === 'charge') h.patch('blaze', e.x, e.y, flat, 0.3, 5, 120); },
      lslash(h, e) { if (e.tall) for (const s of [-0.4, 0.4]) h.lane('crack', e.x + Math.cos(e.a + s) * 500, e.y + Math.sin(e.a + s) * 500, 0, 0, e.a + s, 1700, 50, 0.7, 1600); },
      lfissure(h, e) {
        // It forks part of the way along.
        const s = e.len * 0.42, a = Math.atan2(e.uy, e.ux), x = e.x + e.ux * s, y = e.y + e.uy * s;
        for (const q of [-0.55, 0.55]) h.lane('crack', x, y, 0, 0, a + q, Math.max(700, e.len * 0.6), 58, e.delay + s / e.speed + 0.15, e.speed);
      },
      lquake(h, e) { if (e.n > 1) h.rain('stone', 5, 0.3, 3, 60, 480, 120, 1.15); },
    },
    tide: {
      // What the wave has torn loose comes down after it.
      surge(h) { for (let i = 0; i < 4; i++) h.blast('cargo', h.rnd(-430, 430), -440 - i * 120 + h.rnd(-40, 40), flat, 1 + i * 0.22, 74); },
      tidestage(h, e) { if (e.stage > 1) h.ring('hull', 0, -628, 40, 0, 0.8, 440, 1700, 110); },
    },
    gravity: {
      // Both plates ring with it.
      gravslam(h) { const C = h.g.plumb; for (const up of [0, 1]) for (let i = 0; i < 2; i++) h.ring('slamring', 0, 0, up ? C.ceil : 0, up, 0.5 + i * 0.8, 400, up ? 700 : 1150, C.well + 10); },
      // Stones roll the way down has tipped, across everybody.
      gravlean(h) {
        for (const p of h.g.players) if (p.alive) {
          const s = h.g.gravState().lean || { x: 1, y: 0 }, l = RH.hypot(s.x, s.y) || 1, ux = s.x / l, uy = s.y / l;
          for (let k = -1; k <= 1; k++) for (let i = 0; i < 4; i++) { const f = (i - 1.2) * 105, q = k * 165; h.blast('stones', p.x + ux * f - uy * q, p.y + uy * f + ux * q, p, 1.05 + i * 0.24 + Math.abs(k) * 0.3, 50); }
        }
      },
      gravturn(h) { h.later(1.6, () => h.rain('bolt', 3, 0, 1.2, 0, 170, 56, 0.95)); },
      looseland(h, e) { h.ring('wallring', e.x, e.y, e.z, e.up, 0.05, 330, 260, 30); },
    },
    spirit: {
      // The hand rings the floor, a lance and a judgement leave it burning, and it does not fly apart quietly.
      spstrike(h, e) {
        if (e.k === 'hand') h.ring('toll', e.x, e.y, e.z, 0, 0.25, 430, 900, 160);
        else if (e.k === 'judge' || (e.k === 'swords' && h.rand() < 0.35)) h.patch('glare', e.x, e.y, flat, 0.4, 5, e.k === 'judge' ? 95 : 60);
        else if (e.k === 'bond') h.ring('toll', e.x, e.y, e.z, 0, 0.2, 430, 620, 190);
      },
      splance(h, e) { if (e.z2 < 130 && (!e.n || h.rand() < 0.3)) h.patch('glare', e.x2, e.y2, { z: Math.max(0, e.z2 - 20), inv: 0 }, 0.4, 4.5, 72); },
      spscatter(h, e) { h.ring('toll', e.x, e.y, 0, 0, 0.8, 430, 1000, 60); },
      spstage(h, e) { if (e.stage > 1) for (let i = 0; i < 2; i++) h.ring('toll', 0, 0, 0, 0, 1.2 + i, 460, 1700, 60); },
    },
  };

  // How long between two moves at first, with one opponent.
  const PACE = { hazards: 7, leader: 7.5, tide: 7.5, gravity: 7.5, spirit: 8.5 };

  P.stepExtreme = function (dt) {
    const b = this.xBoss();
    if (!b) return;
    const X = this.xt || (this.xt = fresh()), t = this.time, was = t - dt;
    if (!X.rng) { X.rng = RH.rng((this.seed ^ 0x5eed17) >>> 0); X.next = 1e9; }
    const h = X.hand || (X.hand = new Hand(this));

    // What has just happened, each thing once (the list is emptied by whoever runs the match).
    const evs = this.events, from = X.last ? evs.lastIndexOf(X.last) + 1 : 0, n = evs.length, A = ANSWERS[b];
    for (let i = from; i < n; i++) { const e = evs[i], fn = A[e.type]; if (fn && Object.prototype.hasOwnProperty.call(A, e.type)) fn(h, e); }

    // His gaze leaves the ground burning behind it.
    const L = this.leader;
    if (b === 'leader' && L && L.beam && t >= (X.burn || 0)) { X.burn = t + 0.26; h.patch('burn', L.beam.x, L.beam.y, flat, 0.35, 3.6, 78); }

    // A new wave opens with a move of its own; in between one comes every few seconds.
    const w = wave(this, b), heat = heatOf(this, b);
    if (w > X.wave) { X.wave = w; X.next = t + (b === 'leader' && w === 1 ? 6 : 2.6); X.open = w; }
    if (w && t >= X.next) {
      const alive = this.players.filter((p) => p.alive && !(p.flyT > 0) && p.lift !== 1);
      let load = 0;
      for (const o of X.slots) if (o && o.type !== 'patch') load++;
      // (The spirit has flown apart: nobody is there to do it.)
      if (!alive.length || load > 34 || (b === 'spirit' && t < this.spirit.gone)) X.next = t + 0.6;
      else {
        this.xMove(h, b, w, this.xPick(alive));
        X.next = t + PACE[b] * (1 - 0.42 * heat) * h.rnd(0.85, 1.2) / (0.7 + 0.15 * alive.length);
      }
    }
    for (let i = X.jobs.length - 1; i >= 0; i--) if (X.jobs[i].t <= t) X.jobs.splice(i, 1)[0].fn();
    for (let i = 0; i < SLOTS; i++) {
      const o = X.slots[i];
      if (!o) continue;
      strike(this, o, was, t);
      if (over(o, t)) X.slots[i] = 0;
    }
    X.last = evs.length ? evs[evs.length - 1] : null;
    this.xCampers(X, t);
  };

  // Mostly whoever is ahead, and whoever sits still.
  P.xPick = function (alive) {
    const X = this.xt, top = Math.max(...alive.map((p) => p.score));
    const ws = alive.map((p) => 1 + (alive.length > 1 && p.score === top ? 0.8 : 0) + (X.camp[p.id] && this.time - X.camp[p.id].t > 4 ? 2.5 : 0));
    let r = X.rng() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < alive.length; i++) { r -= ws[i]; if (r <= 0) return alive[i]; }
    return alive[alive.length - 1];
  };
  P.xCampers = function (X, t) {
    for (const p of this.players) {
      const c = X.camp[p.id];
      if (!p.alive || !c || RH.hypot(p.x - c.x, p.y - c.y) > 90) X.camp[p.id] = { x: p.x, y: p.y, t };
    }
  };
  // One of the moves it has by now: the newest wave's most, and never one of the last two again.
  P.xMove = function (h, b, w, who, force) {
    const X = this.xt, all = MOVES[b].filter((m) => m.w <= w);
    let m = force ? MOVES[b].find((q) => q.k === force) : X.open === w ? all.find((q) => q.w === w && q.first) : null;
    X.open = 0;
    if (!m) {
      const ok = all.filter((q) => !X.mem.includes(q.k)), list = ok.length ? ok : all, ws = list.map((q) => (q.w === w ? 2.4 : 1));
      let r = X.rng() * ws.reduce((x, y) => x + y, 0);
      m = list[list.length - 1];
      for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) { m = list[i]; break; } }
    }
    X.mem.push(m.k);
    if (X.mem.length > 2) X.mem.shift();
    this.emit('xcall', { x: who.x, y: who.y, z: who.z, move: m.k, id: who.id });
    m.go(h, who);
    return m;
  };

  // ---- on the wire: the slots, each a flat list that never changes while its thing is there ----
  P.xPack = function () {
    return this.xt ? this.xt.slots.map((o) => (o ? [o.id, TYPES.indexOf(o.type), KEYS.indexOf(o.kind), o.x, o.y, o.z, o.up, o.t, o.T, o.a, o.b, o.c, o.d] : 0)) : null;
  };
  P.xUnpack = function (s) {
    if (!s || !Array.isArray(s)) return;
    const X = this.xt || (this.xt = fresh());
    for (let i = 0; i < SLOTS; i++) {
      const a = s[i], o = X.slots[i];
      if (!a) { X.slots[i] = 0; continue; }
      if (o && o.id === a[0]) continue;
      X.slots[i] = { id: a[0], type: TYPES[a[1]], kind: KEYS[a[2]], x: a[3], y: a[4], z: a[5], up: a[6], t: a[7], T: a[8], a: a[9], b: a[10], c: a[11], d: a[12], hit: 0 };
      if (!X.slots[i].type || !X.slots[i].kind) X.slots[i] = 0;
    }
  };

  // ---- bots: most of the time they see it coming ----
  if (RH.Bot) {
    const B = RH.Bot.prototype, orig = B.dodgeHazards;
    B.dodgeHazards = function (me, move, inp) {
      if (orig) orig.call(this, me, move, inp);
      const g = this.game, X = g.xt;
      if (!X) return;
      const t = g.time, h = feet(g, me);
      let px = 0, py = 0;
      const away = (x, y, r, k) => {
        const dx = me.x - x, dy = me.y - y, d = RH.hypot(dx, dy);
        if (d > r) return;
        const w = k * (1 - d / r) + 0.4;
        px += (d > 1 ? dx / d : 1) * w; py += (d > 1 ? dy / d : 0) * w;
      };
      for (const o of X.slots) {
        if (!o || (o.up ? 1 : 0) !== (me.inv ? 1 : 0)) continue;
        // Some they do not see at all, the worse the bot the more.
        if (((o.id * 7919 + this.id * 104729) % 100) / 100 > 0.35 + 0.6 * this.skill.aware) continue;
        const K = KINDS[o.kind];
        if (o.type === 'blast') { if (t < o.t && o.t - t < 1.6) away(o.x, o.y, o.a + 34, 2); }
        else if (o.type === 'patch') { patchAt(o, t, at); if ((!K.wet || me.wet) && t > o.t - 0.6) away(at[0], at[1], o.a + 26, 1.3); }
        else if (o.type === 'well') { if (t > o.t - 0.6) away(o.x, o.y, o.a, 1.6); }
        else if (o.type === 'ring') {
          if (t < o.t) continue;
          const d = RH.hypot(me.x - o.x, me.y - o.y), gap = (d - front(o, t)) * (o.a < 0 ? -1 : 1);
          if (gap > 0 && gap < Math.abs(o.a) * 0.22 && me.ground && h < 130 && !(o.hit & (1 << me.id))) inp.jump = this.rand() < 0.85 || inp.jump;
        } else if (o.type === 'lane') {
          const ux = Math.cos(o.a), uy = Math.sin(o.a), rx = me.x - o.x, ry = me.y - o.y, s = rx * ux + ry * uy, side = -rx * uy + ry * ux;
          if (s < Math.max(-40, (t - o.t) * o.d - 40) || s > o.b + 40 || Math.abs(side) > o.c + 46) continue;
          const sg = side < 0 ? -1 : 1; px += -uy * sg * 1.8; py += ux * sg * 1.8;
        }
      }
      if (!px && !py) return;
      const l = RH.hypot(px, py), k = Math.min(1, l), nx = move[0] * (1 - k) + (px / l) * k, ny = move[1] * (1 - k) + (py / l) * k;
      // Rather hit than over the edge.
      if (g.plumb) { const qx = me.x + nx * 95, qy = me.y + ny * 95; if (!(me.inv ? g.underSlab(qx, qy, 12) : g.onPlateau(qx, qy, 12))) return; }
      move[0] = nx; move[1] = ny;
    };
  }

  RH.extreme = { TYPES, KINDS, KEYS, SAY, MOVES, ANSWERS, SLOTS, front, patchAt, over, pull };
})(globalThis.RH = globalThis.RH || {});
