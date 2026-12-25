// The spirit over Cloudhouse: a creature of gold light that gathers out of the sky, and what it does to the fighters under
// it. It has five shapes, one for each stage: a dove, a seraph, a wheel of eyes, a throne of six wings, and at the end
// all of that at once, the glory. It can be shot at: enough of it and the light flies apart, whatever it was doing stops,
// feathers that heal come down, and whoever did it wears its halo for a while, which the spirit will not touch.
//
// The host decides (where it goes, what it does next and to whom); everything after that is worked out from the match
// clock on both sides. So a move is one line of numbers (S.mo), an attack is another (S.acts), and an online guest sees
// them run as smoothly as the host does. Only the wisps fly by themselves. No DOM: runs headless.
// Units: 40 = 1 m, z up. Times in S are match time.
(function (RH) {
  'use strict';
  const { clamp, hypot, TAU } = RH;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (v) => { const t = clamp01(v); return t * t * t * (t * (t * 6 - 15) + 10); };

  // ---- the clock --------------------------------------------------------------------------------
  // The five stages, as shares of the time from the first to full strength. When those are goes by the boss level
  // (src/boss.js), and so do the numbers further down that use() sets.
  const STAGES = [0.0001, 42 / 228, 86 / 228, 132 / 228, 180 / 228];
  let B = RH.BOSS.of('spirit', 'hard'), now = '';
  const STARTS = [0, 0, 0, 0, 0];
  const stageAt = (t) => { let n = 0; while (n < 5 && t >= STARTS[n]) n++; return n; };
  const heatAt = (t) => clamp01((t - B.start) / (B.full - B.start));
  const NAMES = ['', 'Dove', 'Seraph', 'Wheel', 'Throne', 'Glory'];
  const RISE = 4.2;                        // it holds still while it changes shape
  // How big a target it is, how much it takes before it flies apart, and how high it likes to be, by stage.
  const SIZE = [0, 56, 64, 96, 88, 112], TOUGH = [1, 0, 0, 0, 0, 0], HIGH = [0, 370, 440, 440, 490, 530];
  const HEART = 30;                        // its heart, in the middle of that: open while it takes aim, and a hit there counts double

  // ---- the attacks ------------------------------------------------------------------------------
  // from: the stage it joins in. w: how likely. dmg, r: a hit and its reach. name: for the kill feed.
  const ACTS = {
    feathers: { from: 1, w: 3, dmg: 20, r: 58, name: 'Feather of light' },
    swoop: { from: 1, w: 2.6, dmg: 30, r: 78, name: 'Struck by its wings' },
    gust: { from: 1, w: 1.5, dmg: 6, half: 0.5, reach: 2050, push: 430, name: 'Blown away' },
    mercy: { from: 1, w: 0.7 },
    lance: { from: 2, w: 2.8, dmg: 36, r: 36, near: 84, splash: 15, name: 'Lance of light' },
    river: { from: 2, w: 2.5, dmg: 22, r: 66, v: 640, len: 1050, name: 'River of light' },
    pillars: { from: 2, w: 2.6, dmg: 26, r: 56, name: 'Pillar of light' },
    motes: { from: 2, w: 1.7, dmg: 14, r: 26, name: 'Wisp' },
    halo: { from: 3, w: 2.2, dmg: 18, v: 470, max: 2190, high: 30, name: 'Ring of light' },
    sweep: { from: 3, w: 2.6, dmg: 20, len: 1220, z: 30, high: 36, name: 'The turning wheel' },
    hand: { from: 3, w: 2.1, dmg: 54, r: 150, wave: 440, name: 'The hand' },
    judge: { from: 3, w: 1.9, dmg: 44, r: 84, name: 'Judged' },
    rapture: { from: 4, w: 1.8, dmg: 14, r: 108, name: 'Rapture' },
    choir: { from: 4, w: 2.2, dmg: 20, r: 30, name: 'The choir' },
    veil: { from: 4, w: 1.6, dmg: 26, v: 360, gap: 140, name: 'The veil' },
    nova: { from: 5, w: 2.4, dmg: 55, name: 'The dawn' },
    bond: { from: 2, w: 1.9, dmg: 36, r: 190, name: 'The bond' },
    mirror: { from: 3, w: 2.1, dmg: 24, r: 32, near: 70, splash: 10, name: 'Its reflection' },
    swords: { from: 4, w: 2.3, dmg: 28, r: 60, half: 40, name: 'The swords' },
    vapor: { from: 3, w: 0 }, // everything they carry turns to cloud. Never picked: it has a clock of its own (VAPOR)
  };
  const SPOT_HIGH = 64; // a blast from above reaches this far up from what it strikes
  // Light in the hand while something else is going on: these go together without shutting every way out.
  const PAIRS = { halo: ['feathers', 'motes', 'judge'], rapture: ['choir', 'feathers', 'lance'], gust: ['feathers', 'pillars', 'halo'], motes: ['sweep', 'lance', 'pillars'], judge: ['feathers', 'motes', 'halo'], sweep: ['judge', 'motes'], choir: ['motes', 'feathers'], swoop: ['pillars', 'feathers'], lance: ['halo', 'feathers'], veil: ['motes'], river: ['feathers', 'pillars', 'judge'], hand: ['motes', 'pillars', 'feathers'], bond: ['motes', 'feathers'], mirror: ['feathers', 'halo'], swords: ['motes', 'judge'] };
  const GUST_AT = [1.15, 1.95, 2.75], GUST_ON = 0.5;
  const LANCE = { track: 1.45, lock: 0.5, on: 0.3, every: 1.0, drag: 1.7 };
  const RIVER = { warn: 1.25 };                         // it turns to light before it runs
  const HAND = { come: 0.9, follow: 1.95, at: 2.6, stay: 0.75, T: 4.3, over: 330 };
  const JUDGE = { follow: 2.7, lock: 0.75 };
  const RAPT = { warn: 1.2, on: 3.2, up: 250, top: 330 };
  const NOVA = { at: 3.7, T: 5.4 };
  const SWEEP = { warn: 1.7, T: 9.4 };
  const HALO = { warn: 1.05, every: 1.25 };
  const VEIL = { warn: 1.5, half: 1880 };
  const CHOIR = { n: 5, r: 1060, z: 340, first: 1.5, every: 0.5, lock: 0.6 };

  const BOND = { tie: 0.9, at: 3.7, T: 4.4, slack: 50, pull: 150 };   // tied to where they stood, and that place goes up
  const MIRROR = { n: 3, come: 1.1, first: 2.7, every: 0.45, lock: 0.55 };
  const SWORDS = { first: 1.35, every: 0.22, stand: 1.25, run: 0.55 }; // they come down, stand, and fly back to the middle
  // It breathes in, and out: a ring runs over the map from the middle, v units a second, and what it passes turns to cloud.
  // turn: how long that takes. back: how long before the sidearm is whole again it starts to gather. numb: how long the hands stay full of mist after.
  // It is for the late part of a match: from stage `first` on, or a stage sooner once somebody has `score` of the kills it takes.
  const VAPOR = { first: 3, score: 0.5, at: 3.5, T: 6, v: 1500, turn: 2.1, numb: 2.2, back: 1.5, again: 11 };
  // When its heart is open, in each of what it does.
  const OPEN = { lance: [0.4, 1.95], judge: [0.6, 3.45], nova: [0.8, 3.7], choir: [1, 3.2], rapture: [1.2, 4.2], mirror: [1.1, 3.7], swords: [0.3, 1.6], gust: [0.3, 1.15], bond: [1, 3.6], vapor: [0.5, 3.4] };

  // The level of the match that is being stepped or drawn. What a blow does and how wide it is, is changed in place: the
  // picture goes by the same numbers.
  const PLAIN = JSON.parse(JSON.stringify(ACTS)), TOUGH0 = [1, 330, 420, 500, 590, 700];
  function use(lv) {
    if (lv === now) return;
    now = lv; B = RH.BOSS.of('spirit', lv);
    STAGES.forEach((s, i) => { STARTS[i] = Math.round((B.start + (i ? s : 0) * (B.full - B.start)) * 100) / 100; });
    TOUGH0.forEach((v, i) => { TOUGH[i] = i ? Math.round(v * B.tough) : 1; });
    for (const k in ACTS) for (const q of ['dmg', 'splash', 'r', 'near', 'wave']) if (PLAIN[k][q]) ACTS[k][q] = Math.max(1, Math.round(PLAIN[k][q] * (q === 'dmg' || q === 'splash' ? B.dmg : B.size)));
    Object.assign(RH.spirit, { DAWN: B.start - 10, FULL: B.full, SCATTER: B.gone, GRACE: B.grace, HEAL: B.heal, level: lv });
  }

  // ---- moving -----------------------------------------------------------------------------------
  // mo: [kind, t0, blend, x0, y0, z0, ...]. It leaves from (x0, y0, z0) and is on the new line when blend is over.
  // e: how long it has been on it, by its own clock (S.pace: how fast that runs).
  function curve(m, e) {
    const a = m;
    switch (m[0]) {
      case 1: { const w = a[10] + a[9] * e; return [a[6] + Math.cos(w) * a[8], a[7] + Math.sin(w) * a[8], a[11] + Math.sin(e * 0.9) * 46]; }           // round and round
      case 2: return [a[6] + Math.sin(e * 0.6) * 5, a[7] + Math.sin(e * 0.47) * 5, a[8] + Math.sin(e * 1.5) * 3];                                     // sitting still
      case 3: { const w = a[7] + a[6] * e, d = 1 + Math.sin(w) * Math.sin(w); return [(a[8] * Math.cos(w)) / d, (a[9] * Math.sin(w) * Math.cos(w)) / d * 1.9, a[10] + Math.sin(w * 2) * 70]; } // a figure of eight
      case 4: {                                                                                                                                          // down along a line and up again
        const u = clamp01(e / a[10]), q = Math.abs(2 * u - 1);
        return [a[6] + (a[8] - a[6]) * u, a[7] + (a[9] - a[7]) * u, 60 + (a[11] - 60) * Math.pow(q, 2.6)];
      }
      case 5: { const w = a[9] + e * (0.7 + 0.12 * e), r = a[8] * Math.exp(-e * 0.16); return [a[6] + Math.cos(w) * r, a[7] + Math.sin(w) * r, a[10] + e * 16]; } // a spiral, up and in
      case 6: { // along a bent line through m[7..], at the same pace all the way
        const n = (a.length - 7) / 3, at = (i, k) => a[7 + clamp(i, 0, n - 1) * 3 + k]; let l = Math.max(0, e - RIVER.warn) * a[6], i = 0;
        for (; i < n - 1; i++) { const d = Math.sqrt((at(i + 1, 0) - at(i, 0)) ** 2 + (at(i + 1, 1) - at(i, 1)) ** 2 + (at(i + 1, 2) - at(i, 2)) ** 2); if (l <= d || i === n - 2) { l = d > 0 ? Math.min(1, l / d) : 1; break; } l -= d; }
        const u = l, out = [0, 0, 0];
        for (let k = 0; k < 3; k++) { const p0 = at(i - 1, k), p1 = at(i, k), p2 = at(i + 1, k), p3 = at(i + 2, k); out[k] = 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u); }
        out[2] = Math.max(34, out[2]); return out;
      }
      default: return [a[6] + Math.sin(e * 0.7) * 34, a[7] + Math.sin(e * 0.53 + 1) * 26, a[8] + Math.sin(e * 1.1) * 20];                             // hanging in the air
    }
  }
  function place(S, t, out) {
    const m = S.mo, e = (t - m[1]) * S.pace, c = curve(m, e), k = 1 - smooth(e / Math.max(0.01, m[2]));
    out = out || {};
    out.x = c[0]; out.y = c[1]; out.z = c[2];
    if (k > 0) { const c0 = curve(m, 0); out.x += (m[3] - c0[0]) * k; out.y += (m[4] - c0[1]) * k; out.z += (m[5] - c0[2]) * k; }
    return out;
  }
  // The river: where the stream is that passed its head `back` units ago, or null before it runs.
  function riverAt(S, t, back) { const m = S.mo; if (!m || m[0] !== 6) return null; const e = (t - m[1]) * S.pace - back / m[6]; return e < RIVER.warn ? null : curve(m, e); }
  // How far into one of its attacks it is, by that same clock.
  const since = (a, t) => (t - a.t0) * (a.pace || 1);
  // The hand is where it points, not where the body was: it comes over them, stops, and comes down.
  function handOver(S, t) {
    for (const a of S.acts) if (a.k === 'hand' && a.aim) {
      const e = since(a, t); if (e > HAND.at + HAND.stay || S.mo[1] > a.t0 + 1) continue;
      const k = smooth(e / HAND.come), down = clamp01((e - HAND.at + 0.24) / 0.24), z = HAND.over + 26 * Math.sin(e * 2.2) * (1 - down) + 60 * smooth((e - HAND.follow) / 0.4), A = S.at;
      A.x += (a.aim[0] - A.x) * k; A.y += (a.aim[1] - A.y) * k; A.z += (z + (a.aim[2] + 66 - z) * down * down - A.z) * k;
    }
  }
  // Where a lane's diver is at time t (the second and third birds of the flock have no other body).
  function diver(l, t) {
    const u = (t - l[4]) / l[5];
    if (u < 0 || u > 1) return null;
    return { x: l[0] + (l[2] - l[0]) * u, y: l[1] + (l[3] - l[1]) * u, z: 60 + (l[6] - 60) * Math.pow(Math.abs(2 * u - 1), 2.6), u };
  }
  // The arms of the wheel: how far round at e seconds in, and how far along they have grown.
  const armTurn = (a, e) => { const q = Math.max(0, e - SWEEP.warn), w = a.p[1], v = a.p[2]; return a.p[0] + w * q + (v ? (w > 0 ? -1 : 1) * 1.1 * Math.max(0, q - v) ** 1.5 * 0.9 : 0); };
  const armOut = (e) => clamp01((e - SWEEP.warn + 0.9) / 0.9) * clamp01((SWEEP.T - e) / 0.6);
  const choirAt = (a, i, t) => { const e = since(a, t), w = a.p[0] + (i / CHOIR.n) * TAU + e * 0.16; return { x: Math.cos(w) * CHOIR.r, y: Math.sin(w) * CHOIR.r, z: CHOIR.z + Math.sin(e * 1.3 + i * 2) * 24 }; };
  // The veil: a sheet of light across the whole map, how far along it is, and whether (x, y) is in one of its doors.
  const veilAt = (a, t) => -VEIL.half + ACTS.veil.v * Math.max(0, since(a, t) - VEIL.warn);
  const inDoor = (a, s) => { for (let i = 2; i < a.p.length; i++) if (Math.abs(s - a.p[i]) < ACTS.veil.gap) return true; return false; };

  // A sword on its way back: 0 where it stood, 1 in the middle.
  const swordRun = (a, e) => { const u = clamp01((e - a.p[2]) / SWORDS.run); return u * u; };
  // Is its heart open?
  function heartOpen(S, t) {
    if (!(S.stage > 0 && t >= S.gone)) return false;
    for (const a of S.acts) { const o = OPEN[a.k], e = since(a, t); if (o && e > o[0] && e < o[1]) return true; }
    return false;
  }

  RH.spirit = { use, STARTS, STAGES, NAMES, RISE, SIZE, TOUGH, HEART, OPEN, heartOpen, since, BOND, MIRROR, SWORDS, VAPOR, swordRun, ACTS, GUST_AT, GUST_ON, LANCE, JUDGE, RAPT, NOVA, RIVER, HAND, riverAt, SWEEP, HALO, VEIL, CHOIR, SPOT_HIGH, stage: stageAt, heat: heatAt, place, diver, armTurn, armOut, choirAt, veilAt, inDoor, smooth };
  use('hard');

  const P = RH.Game && RH.Game.prototype;
  if (!P) return;
  const hz = {}, who = {};
  for (const k in ACTS) if (ACTS[k].name) { hz['sp_' + k] = ACTS[k].name; who['sp_' + k] = 'The spirit'; }
  if (RH.HAZARD_NAMES) Object.assign(RH.HAZARD_NAMES, hz);
  RH.SPIRIT_NAMES = who;

  P.spiritOn = function () { return !this.noSpirit && this.arena.theme === 'nimbus'; };
  const init = (game) => (game.spirit = { pace: B.pace, stage: 0, hp: TOUGH[1], gone: 0, since: 0, look: -1, mo: [0, 0, 0.01, 0, 0, 900, 0, 0, 900], acts: [], motes: [], gifts: [], grace: [-1, 0], n: 0, at: { x: 0, y: 0, z: 900 }, next: 0, idle: 0, last: [], heat: 0, cloudAt: 0 });
  // Is it there to be seen (and shot at)?
  const here = (S, t) => S.stage > 0 && t >= S.gone;

  // ---- hits on it -------------------------------------------------------------------------------
  // The first time the line meets a ball round (x, y, z), or -1.
  function ball(x1, y1, z1, x2, y2, z2, x, y, z, r) {
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1, fx = x1 - x, fy = y1 - y, fz = z1 - z;
    const a = dx * dx + dy * dy + dz * dz, b = fx * dx + fy * dy + fz * dz, c = fx * fx + fy * fy + fz * fz - r * r;
    if (c < 0) return 0;
    const q = b * b - a * c;
    if (q < 0 || a < 1e-9) return -1;
    const t = (-b - Math.sqrt(q)) / a;
    return t >= 0 && t <= 1 ? t : -1;
  }
  P.spiritRay = function (x1, y1, z1, x2, y2, z2, fat) {
    const S = this.spirit;
    if (!S || this.guest) return null;
    let best = null;
    if (here(S, this.time)) {
      const t = ball(x1, y1, z1, x2, y2, z2, S.at.x, S.at.y, S.at.z, SIZE[S.stage] + (fat || 0));
      if (t >= 0) best = { t, heart: heartOpen(S, this.time) && ball(x1, y1, z1, x2, y2, z2, S.at.x, S.at.y, S.at.z, HEART + (fat || 0)) >= 0 };
      // The false ones.
      for (const a of S.acts) if (a.k === 'mirror' && since(a, this.time) > MIRROR.come) for (const q of a.s) {
        if (!q[3]) continue;
        const u = ball(x1, y1, z1, x2, y2, z2, q[0], q[1], q[2], SIZE[S.stage] * 0.8 + (fat || 0));
        if (u >= 0 && (!best || u < best.t)) best = { t: u, glass: q };
      }
    }
    for (const m of S.motes) {
      const t = ball(x1, y1, z1, x2, y2, z2, m.x, m.y, m.z, 15 + (fat || 0));
      if (t >= 0 && (!best || t < best.t)) best = { t, mote: m };
    }
    return best;
  };
  P.spiritHurt = function (h, dmg, from, x, y, z) {
    const S = this.spirit;
    if (h.mote) {
      if (S.motes.includes(h.mote)) { S.motes.splice(S.motes.indexOf(h.mote), 1); this.emit('spmote', { x: h.mote.x, y: h.mote.y, z: h.mote.z, shot: 1 }); }
      return;
    }
    const p = this.players[from];
    if (h.glass) {
      if (h.glass[3]) { h.glass[3] = 0; this.emit('spshatter', { x: h.glass[0], y: h.glass[1], z: h.glass[2], id: from }); if (p) p.dealt = { t: this.time, head: false, dmg, kill: true, weapon: 'spirit' }; }
      return;
    }
    if (h.heart) dmg *= 2;
    S.hp -= dmg;
    S.sore = (S.sore || 0) + dmg;
    if (p) p.dealt = { t: this.time, head: !!h.heart, dmg, kill: S.hp <= 0, weapon: 'spirit' };
    this.emit('sphurt', { x, y, z, id: from, heart: h.heart ? 1 : 0, k: clamp01(1 - S.hp / TOUGH[S.stage]) });
    if (S.hp <= 0 && here(S, this.time)) scatter(this, S, from);
  };

  // The light flies apart: what it was doing is over, and it owes them something.
  function scatter(game, S, by) {
    const t = game.time, a = S.at, last = game.players[by];
    cut(game, S, B.gone + VAPOR.again);
    S.gone = t + B.gone; S.since = t;
    S.acts = []; S.motes = []; S.then = null;
    S.hp = TOUGH[S.stage];
    S.next = S.gone + 2.4; S.idle = S.gone;
    if (last && last.alive) S.grace = [by, t + B.grace];
    gifts(game, S, 3, a.x, a.y, a.z);
    // It comes back somewhere else.
    const w = game.rand() * TAU, r = 300 + game.rand() * 420;
    S.mo = [0, S.gone, 0.01, Math.cos(w) * r, Math.sin(w) * r, HIGH[S.stage] + 120, Math.cos(w) * r, Math.sin(w) * r, HIGH[S.stage]];
    game.emit('spscatter', { x: a.x, y: a.y, z: a.z, id: by, stage: S.stage });
  }
  // Broken off before the ring ran: it tries again soon.
  function cut(game, S, wait) { if (S.acts.some((a) => a.k === 'vapor' && since(a, game.time) < VAPOR.at)) S.cloudAt = game.time + wait; }
  // Feathers that heal, sinking to the floor round (x, y).
  function gifts(game, S, n, x, y, z) {
    const w0 = game.rand() * TAU;
    for (let i = 0; i < n; i++) {
      const w = w0 + (i / n) * TAU, r = n > 1 ? 110 + game.rand() * 90 : 60, q = { x: clamp(x + Math.cos(w) * r, -1500, 1500), y: clamp(y + Math.sin(w) * r, -1130, 1130) };
      for (const o of game.arena.statics) if (o.height > 60 && !(o.base > 0)) RH.pushOut(q, 24, o);
      S.gifts.push({ id: ++S.n, x: q.x, y: q.y, z: game.floorUnder(q.x, q.y, 60), t0: game.time, z0: z, T: 2.2 + game.rand() * 0.8 });
    }
  }

  // ---- what it does -----------------------------------------------------------------------------
  const mark = (game, x, y) => { x = clamp(x, -1700, 1700); y = clamp(y, -1260, 1260); return [x, y, game.floorUnder(x, y, 500)]; };
  // How much it sends at once goes by its stage: a stage or two behind that on easy and normal, one ahead at extreme.
  const force = (S) => clamp(S.stage - B.less, 1, 6);
  const start = {
    feathers(game, S, a, p) {
      const pw = force(S), all = game.players.filter((q) => q.alive), n = 5 + 3 * pw;
      for (let i = 0; i < n; i++) {
        const q = i % 3 ? p : all[Math.floor(i / 3) % all.length], w = game.rand() * TAU, r = i < 2 ? 14 : 70 + game.rand() * 210;
        const [x, y, z] = mark(game, q.x + q.vx * 0.55 + Math.cos(w) * r, q.y + q.vy * 0.55 + Math.sin(w) * r);
        a.s.push([x, y, z, 1.2 + i * (0.13 - 0.012 * pw)]);
      }
      a.T = a.s[n - 1][3] + 1.2;
      hover(game, S, p, 520, 0.9);
    },
    swoop(game, S, a, p) {
      const pw = force(S), at = S.at, n = pw >= 5 ? 3 : pw >= 4 ? 2 : 1, w0 = Math.atan2(p.y - at.y, p.x - at.x), hz0 = 330 + 20 * S.stage, T = 1.5 - 0.05 * S.stage;
      for (let i = 0; i < n; i++) {
        const w = w0 + (n === 3 ? (i - 1) * 1.05 : i * 1.3), tx = p.x + p.vx * 0.4, ty = p.y + p.vy * 0.4, d = 820;
        a.s.push([tx - Math.cos(w) * d, ty - Math.sin(w) * d, tx + Math.cos(w) * d, ty + Math.sin(w) * d, 1.35 + (n === 3 ? Math.abs(i - 1) * 0.22 : i * 1.75), T, hz0]);
      }
      // Its own body flies the first line, or the middle one of three.
      a.p = [n === 3 ? 1 : 0];
      const l = a.s[a.p[0]];
      go(game, S, [0, 1.0, l[0], l[1], l[6]]);
      a.T = Math.max(...a.s.map((q) => q[4] + q[5])) + 0.5;
    },
    gust(game, S, a, p) {
      const w = Math.atan2(p.y - S.at.y, p.x - S.at.x);
      // From behind them, as seen from the middle: it blows them out into the open.
      a.p = [w, S.at.x, S.at.y];
      hold(game, S, 0.5, 260);
      a.T = 3.6;
    },
    mercy(game, S, a) {
      // For whoever is furthest behind.
      const all = game.players.filter((q) => q.alive), p = all.sort((x, y) => x.score - y.score || x.hp - y.hp)[0];
      hover(game, S, p, 60, 1.4, 250);
      a.p = [p.id]; a.T = 3.4;
    },
    lance(game, S, a, p) {
      a.id2 = p.id; a.aim = [p.x + (game.rand() - 0.5) * 260, p.y + (game.rand() - 0.5) * 260, p.z + 34];
      const pw = force(S); a.p = [p.id, pw >= 4 ? 1 : 0, 1 + (pw >= 3 ? 1 : 0) + (pw >= 5 ? 1 : 0)];
      hover(game, S, p, 560, 1.1);
      a.T = LANCE.track + LANCE.lock + LANCE.on + (a.p[2] - 1) * LANCE.every + (a.p[1] ? LANCE.drag : 0) + 0.6;
    },
    river(game, S, a, p) {
      // Down before them, round them, on through whoever else is there, and up again. All of it is known when it sets off.
      const q = [], A = S.at, all = game.players.filter((o) => o.alive && o.id !== p.id), w = Math.atan2(p.y - A.y, p.x - A.x), side = game.rand() < 0.5 ? -1 : 1;
      const add = (x, y, z) => { x = clamp(x, -1660, 1660); y = clamp(y, -1220, 1220); q.push(x, y, z === undefined ? Math.min(230, game.floorUnder(x, y, 400)) + 40 : z); };
      add(A.x, A.y, A.z);
      const X = p.x + p.vx * 1.1, Y = p.y + p.vy * 1.1, far = Math.min(520, hypot(X - A.x, Y - A.y) * 0.6 + 120);
      add(X - Math.cos(w) * far + Math.sin(w) * side * 160, Y - Math.sin(w) * far - Math.cos(w) * side * 160, 130);
      add(X, Y);
      for (let i = 1; i <= 2 + (force(S) > 3 ? 2 : 0); i++) { const v = w + side * i * 1.55, r = 230 + 40 * i; add(X + Math.cos(v) * r, Y + Math.sin(v) * r); }
      const o = all.length ? all[Math.floor(game.rand() * all.length)] : p; add(o.x + o.vx * 0.8, o.y + o.vy * 0.8);
      const v = game.rand() * TAU; add(o.x + Math.cos(v) * 380, o.y + Math.sin(v) * 380, 90); add(o.x * 0.6 + Math.cos(v) * 640, o.y * 0.6 + Math.sin(v) * 640, HIGH[S.stage]);
      let l = 0; for (let i = 3; i < q.length; i += 3) l += Math.sqrt((q[i] - q[i - 3]) ** 2 + (q[i + 1] - q[i - 2]) ** 2 + (q[i + 2] - q[i - 1]) ** 2);
      const V = ACTS.river.v + 25 * force(S);
      S.mo = [6, game.time, 0.5, A.x, A.y, A.z, V].concat(q);
      a.p = [p.id]; a.T = RIVER.warn + l / V + 0.5; a.cool = {};
    },
    hand(game, S, a, p) { a.aim = [p.x, p.y, 0]; a.p = [p.id]; a.T = HAND.T; hold(game, S, 0.6, HIGH[S.stage]); },
    pillars(game, S, a, p) {
      const pw = force(S), arms = 4 + (pw > 3 ? 1 : 0), kind = Math.floor(game.rand() * 4), add = (x, y, t) => { if (Math.abs(x) < 1720 && Math.abs(y) < 1280) a.s.push([...mark(game, x, y), t]); };
      a.p = [kind];
      if (kind === 0) { // rank after rank, marching over them
        const w = Math.atan2(p.y - S.at.y, p.x - S.at.x), c = Math.cos(w), s = Math.sin(w);
        for (let r = 0; r < 5 - B.less; r++) for (let i = -2; i <= 2; i++) { const f = (r - 1) * 165, g = (i + ((r + 1) % 2) * 0.5) * 185; add(p.x + c * f - s * g, p.y + s * f + c * g, 1.25 + r * 0.42); }
      } else if (kind === 1) { // rings that close
        const o = game.rand();
        [[360, 11, 1.2], [235, 8, 1.75], [112, 5, 2.3], [0, 1, 2.8]].forEach(([r, m, t], k) => { const n = Math.ceil(m * (1 - 0.18 * Math.max(0, B.less))); for (let i = 0; i < n; i++) { const w = ((i + o + k * 0.5) / n) * TAU; add(p.x + Math.cos(w) * r, p.y + Math.sin(w) * r, t); } });
      } else if (kind === 2) { // a spiral out of the middle
        const o = game.rand() * TAU, sgn = game.rand() < 0.5 ? 1 : -1;
        for (let j = 1; j <= 7; j++) for (let i = 0; i < arms; i++) { const w = o + (i / arms) * TAU + sgn * j * 0.3; add(Math.cos(w) * j * 190, Math.sin(w) * j * 190, 1.1 + j * 0.2); }
      } else a.hunt = { id: p.id, n: 8 + pw, next: 0.25 }; // one after the other, at their heels
      a.T = kind === 3 ? 0.25 + (8 + pw) * 0.4 + 1.6 : Math.max(1, ...a.s.map((q) => q[3])) + 1;
      hold(game, S, 0.6, HIGH[S.stage]);
    },
    motes(game, S, a) {
      hold(game, S, 0.6, 330);
      a.p = [2 + force(S)]; a.T = 1.6 + 0.12 * a.p[0];
    },
    halo(game, S, a, p) {
      const pw = force(S), at = S.stage >= 5 && game.rand() < 0.6 ? [clamp(p.x + (game.rand() - 0.5) * 500, -1130, 1130), clamp(p.y + (game.rand() - 0.5) * 500, -880, 880)] : [0, 0];
      a.p = [at[0], at[1], Math.max(1, pw - 1 - (pw >= 5 ? 1 : 0))];
      go(game, S, [0, 0.95, at[0], at[1], 230]);
      a.T = HALO.warn + (a.p[2] - 1) * HALO.every + ACTS.halo.max / ACTS.halo.v * 0.75;
    },
    sweep(game, S, a) {
      const pw = force(S), n = pw >= 5 ? 4 : pw >= 4 ? 3 : 2, d = game.rand() < 0.5 ? 1 : -1;
      // p: where the first arm points, how fast it turns, when it turns back (0: never), how many.
      a.p = [game.rand() * TAU, d * (0.62 + 0.07 * pw - n * 0.04), pw >= 4 ? 3.2 + game.rand() * 1.4 : 0, n];
      go(game, S, [2, 1.2, 0, 0, 92]);
      a.T = SWEEP.T;
    },
    judge(game, S, a, p) {
      const all = game.players.filter((q) => q.alive && q.id !== p.id && game.time > (q.id === S.grace[0] ? S.grace[1] : 0));
      a.p = [p.id]; if (force(S) >= 5 && all.length) a.p.push(all[Math.floor(game.rand() * all.length)].id);
      hold(game, S, 0.8, HIGH[S.stage]);
      a.T = JUDGE.follow + JUDGE.lock + 0.9;
    },
    rapture(game, S, a, p) {
      const n = 3 + (force(S) >= 5 ? 1 : 0), w0 = game.rand() * TAU;
      for (let i = 0; i < n; i++) { const w = w0 + (i / (n - 1)) * TAU, r = i ? 300 + game.rand() * 160 : 0; const [x, y] = mark(game, p.x + p.vx * 0.5 + Math.cos(w) * r, p.y + p.vy * 0.5 + Math.sin(w) * r); a.s.push([x, y, 0, RAPT.warn]); }
      go(game, S, [5, 1, p.x * 0.4, p.y * 0.4, 260, game.rand() * TAU, HIGH[S.stage]]);
      a.T = RAPT.warn + RAPT.on + 0.7;
    },
    choir(game, S, a) {
      a.p = [game.rand() * TAU, force(S) >= 5 ? 2 : 1]; a.did = 0;
      go(game, S, [0, 1.2, 0, 0, HIGH[S.stage] + 60]);
      a.T = CHOIR.first + (CHOIR.n * a.p[1] - 1) * CHOIR.every + 1;
    },
    veil(game, S, a, p) {
      const w = (Math.floor(game.rand() * 4) / 4) * TAU + 0.18 * (game.rand() - 0.5), s = -p.x * Math.sin(w) + p.y * Math.cos(w);
      // p: which way it goes, nothing, and where its doors are. One of them within reach of whom it is after.
      a.p = [w, 0]; const first = clamp(s + (game.rand() < 0.5 ? -1 : 1) * (190 + game.rand() * 90), -1450, 1450);
      for (let k = -3; k <= 3; k++) { const q = first + k * 620; if (Math.abs(q) < 1760) a.p.push(q); }
      go(game, S, [0, 1.3, -Math.cos(w) * 1250, -Math.sin(w) * 950, 300]);
      a.T = VEIL.warn + (VEIL.half * 2) / ACTS.veil.v + 0.2;
    },
    nova(game, S, a) {
      go(game, S, [2, 1.6, 0, 0, 440]);
      a.T = NOVA.T;
    },
    bond(game, S, a, p) { a.p = [p.id]; a.T = BOND.T; hover(game, S, p, 480, 0.9); },
    mirror(game, S, a, p) {
      // Three of it round them, one of them real. s: where the false ones are, and whether they are still whole; aims in aim.
      const w0 = game.rand() * TAU, real = Math.floor(game.rand() * MIRROR.n), at = (i) => { const w = w0 + (i / MIRROR.n) * TAU, r = 560; return [clamp(p.x + Math.cos(w) * r, -1310, 1310), clamp(p.y + Math.sin(w) * r, -1030, 1030), HIGH[S.stage] - 60]; };
      a.p = [p.id, real];
      for (let i = 0; i < MIRROR.n; i++) if (i !== real) a.s.push([...at(i), 1, i]);
      a.aim = new Array(MIRROR.n * 3).fill(0);
      go(game, S, [0, MIRROR.come, ...at(real)]);
      a.T = MIRROR.first + (MIRROR.n - 1) * MIRROR.every + 0.9;
    },
    swords(game, S, a, p) {
      const n = 3 + Math.min(4, force(S)), w0 = game.rand() * TAU, cx = p.x + p.vx * 0.5, cy = p.y + p.vy * 0.5;
      for (let i = 0; i < n; i++) { const w = w0 + (i / n) * TAU, r = i % 2 ? 330 : 215; a.s.push([...mark(game, cx + Math.cos(w) * r, cy + Math.sin(w) * r), SWORDS.first + ((i * 2) % n) * SWORDS.every]); }
      a.p = [...mark(game, cx, cy).slice(0, 2), SWORDS.first + (n - 1) * SWORDS.every + SWORDS.stand];
      hold(game, S, 0.8, HIGH[S.stage]);
      a.T = a.p[2] + SWORDS.run + 0.8;
    },
    vapor(game, S, a) { S.look = -1; go(game, S, [2, 1.9, 0, 0, HIGH[S.stage] - 60]); a.T = VAPOR.T; },
  };

  // Sets it moving from where it is: [kind, blend, ...what that kind of line needs].
  function go(game, S, m) { const a = S.at; S.mo = [m[0], game.time, m[1], a.x, a.y, a.z].concat(m.slice(2)); }
  function hold(game, S, blend, z) { go(game, S, [0, blend, S.at.x, S.at.y, z]); }
  // Somewhere d from p, on the side it is on already, at its own height.
  function hover(game, S, p, d, blend, z) {
    const dx = S.at.x - p.x, dy = S.at.y - p.y, l = hypot(dx, dy) || 1, w = Math.atan2(dy, dx) + (game.rand() - 0.5) * 0.9;
    const r = Math.min(d, Math.max(l, 260));
    go(game, S, [0, blend, clamp(p.x + Math.cos(w) * r, -1310, 1310), clamp(p.y + Math.sin(w) * r, -1030, 1030), z || HIGH[S.stage]]);
  }
  // What it does when it does nothing. It is a different animal at every stage.
  function wander(game, S, p) {
    const q = game.rand(), k = S.stage;
    let T = 3 + game.rand() * 2.5;
    if (k === 1 && q < 0.4) { // the dove sits down on one of the columns
      const w = ((100 + 60 * Math.floor(game.rand() * 6)) * Math.PI) / 180;
      go(game, S, [2, 1.7, Math.cos(w) * game.arena.sky.ring.r, Math.sin(w) * game.arena.sky.ring.r, game.arena.sky.ring.z + 34]); T += 1.5;
    } else if (q < (k === 3 ? 0.65 : 0.35)) {
      const w = Math.atan2(S.at.y, S.at.x), r = clamp(hypot(S.at.x, S.at.y), 400, 950);
      go(game, S, [1, 1.4, 0, 0, r, (game.rand() < 0.5 ? -1 : 1) * (0.3 + 0.07 * k), w, HIGH[k] - 40]); T += 2;
    } else if (q < 0.7) { go(game, S, [3, 1.8, (0.4 + 0.06 * k) * (game.rand() < 0.5 ? -1 : 1), game.rand() * TAU, 1020, 520, HIGH[k]]); T += 2; }
    else if (p) hover(game, S, p, 330 + game.rand() * 260, 1.6, HIGH[k] - 60);
    S.idle = game.time + T;
  }

  // It goes by who leads, a little by who is close, and leaves alone whoever wears its halo.
  function target(game, S) {
    let best = null, bv = -1;
    for (const p of game.players) {
      if (!p.alive || p.invuln > 0 || (p.id === S.grace[0] && game.time < S.grace[1])) continue;
      const v = game.rand() + 0.12 * p.score / Math.max(1, game.toWin / 7) + 0.35 * clamp01(1 - hypot(p.x - S.at.x, p.y - S.at.y) / 1500);
      if (v > bv) { bv = v; best = p; }
    }
    return best;
  }
  function begin(game, S, k, p) {
    const a = { id: ++S.n, k, t0: game.time, pace: S.pace, T: 3, p: [], s: [] };
    a.hit = new Set();
    S.look = p.id;
    start[k](game, S, a, p);
    S.acts.push(a);
    game.emit('spact', { x: S.at.x, y: S.at.y, z: S.at.z, k, n: a.id });
    return a;
  }
  P.spiritDo = function (k, id) { const S = this.spirit || init(this); return begin(this, S, k, this.players[id || 0]); };

  // Everything they carry turns to cloud: a few times a match, late on, and never on easy. Not so close to the next
  // stage that its change of shape would cut it short.
  function clouds(game, S) {
    const C = B.cloud, t = game.time;
    if (!C || S.stage < VAPOR.first - 1 || (S.stage < VAPOR.first && !game.players.some((p) => p.score >= game.toWin * VAPOR.score))) return false;
    if (!S.cloudAt) S.cloudAt = t + C[0];
    if (t < S.cloudAt || STARTS.some((s) => s > t && s < t + VAPOR.T / S.pace)) return false;
    const p = game.players.find((q) => q.alive);
    if (!p) return false;
    const a = begin(game, S, 'vapor', p), end = a.T / S.pace;
    S.cloudAt = t + C[1] + game.rand() * (C[2] - C[1]);
    S.next = t + end + 1.5; S.idle = t + end;
    return true;
  }
  function choose(game, S) {
    if (clouds(game, S)) return;
    const p = target(game, S);
    if (!p) { S.next = game.time + 0.6; return; }
    let sum = 0;
    const list = [];
    for (const k in ACTS) {
      const d = ACTS[k];
      if (!d.w || d.from > S.stage || S.last.includes(k)) continue;
      // What is new at this stage comes a little more often.
      const w = d.w * (d.from === S.stage ? 1.7 : 1) * (S.stage >= 4 && d.from === 1 && k !== 'mercy' ? 0.7 : 1);
      list.push([k, w]); sum += w;
    }
    let r = game.rand() * sum, k = list[0][0];
    for (const [q, w] of list) { r -= w; if (r <= 0) { k = q; break; } }
    S.last.push(k); if (S.last.length > (S.stage > 1 ? 3 : 1)) S.last.shift();
    const a = begin(game, S, k, p);
    const end = a.T / S.pace;
    // Later on it does two things at once.
    if (S.stage >= 3 && PAIRS[k] && game.rand() < [0, 0, 0, 0.25, 0.5, 0.8][S.stage] * B.pairs) {
      const can = PAIRS[k].filter((q) => ACTS[q].from <= S.stage), q = can[Math.floor(game.rand() * can.length)];
      if (q) S.then = { k: q, at: game.time + 0.9 + game.rand() * 0.8 };
    }
    // Down to its last light it hardly stops to breathe.
    const calm = [0, 2.9, 2.4, 2, 1.5, 0.9][S.stage] * B.wait * (S.hp < TOUGH[S.stage] * 0.35 ? 0.6 : 1);
    S.next = game.time + end + calm * (0.7 + game.rand() * 0.8);
    S.idle = game.time + end;
  }

  // ---- hits on them -----------------------------------------------------------------------------
  const spared = (game, p) => { const S = game.spirit; return !p.alive || p.flyT > 0 || (p.id === S.grace[0] && game.time < S.grace[1]); };
  function smite(game, p, k, dmg, dx, dy, push, lift) {
    if (spared(game, p)) return false;
    const ok = game.hazardHit(p, dmg, 'sp_' + k, dx, dy, push || 0, lift || 0);
    if (ok) { p.soft = 0; game.emit('spsmite', { x: p.x, y: p.y, z: p.z + 40, id: p.id, k }); }
    return ok;
  }
  // Everybody within r of a spot struck from above.
  function strike(game, a, k, x, y, z, r, dmg, lift) {
    for (const p of game.players) {
      const dx = p.x - x, dy = p.y - y, d = hypot(dx, dy);
      if (d > r + 8 || p.z > z + SPOT_HIGH || p.z < z - 30) continue;
      smite(game, p, k, dmg * (d < r * 0.6 ? 1 : 0.7), dx || 1, dy, 150, lift === undefined ? 130 : lift);
    }
    game.emit('spstrike', { x, y, z, k, r });
    game.noise(x, y, -1, 700);
  }
  // Everybody a line of light passes within r of. Returns where it ends.
  function burn(game, a, k, x1, y1, z1, x2, y2, z2, r, dmg, again) {
    const l = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2 + (z2 - z1) ** 2) || 1, f = (l + 900) / l;
    const ex = x1 + (x2 - x1) * f, ey = y1 + (y2 - y1) * f, ez = z1 + (z2 - z1) * f, h = game.raycast3(x1, y1, z1, ex, ey, ez), u = h ? h.t : 1;
    const X = x1 + (ex - x1) * u, Y = y1 + (ey - y1) * u, Z = z1 + (ez - z1) * u, vx = X - x1, vy = Y - y1, vz = Z - z1, vv = vx * vx + vy * vy + vz * vz || 1;
    for (const p of game.players) {
      if (!p.alive) continue;
      const cz = p.z + 38 * (1 - 0.3 * (p.low || 0)), s = clamp01(((p.x - x1) * vx + (p.y - y1) * vy + (cz - z1) * vz) / vv);
      const dx = p.x - (x1 + vx * s), dy = p.y - (y1 + vy * s), dz = cz - (z1 + vz * s), d = Math.sqrt(dx * dx + dy * dy + dz * dz * 0.5);
      if (d < r) { if (again || !a.hit.has(p.id + ':' + again)) smite(game, p, k, dmg, vx, vy, again ? 40 : 170, again ? 0 : 110); }
      else if (!again && ACTS[k].splash && hypot(p.x - X, p.y - Y) < ACTS[k].near && Math.abs(p.z - Z) < 60) smite(game, p, k, ACTS[k].splash, p.x - X, p.y - Y, 120, 60);
    }
    return [X, Y, Z];
  }

  const run = {
    vapor(game, S, a, e, was) {
      const V = VAPOR, A = S.at, r = (e - V.at) * V.v;
      if (was < V.at && e >= V.at) { game.emit('spvapor', { x: A.x, y: A.y, z: A.z }); game.noise(A.x, A.y, -1, 2000); }
      if (r <= 0) return;
      // Whoever wears its halo keeps what they have, and so does their dog.
      const safe = (p) => p.id === S.grace[0] && game.time < S.grace[1];
      for (const p of game.players) if (p.alive && !safe(p) && !a.hit.has(p.id) && hypot(p.x - A.x, p.y - A.y) < r) { a.hit.add(p.id); game.vaporise(p); }
      for (const d of game.pets || []) { const p = game.players[d.owner]; if (!(d.vapT > 0) && !(p && safe(p)) && hypot(d.x - A.x, d.y - A.y) < r) { d.vapT = V.turn; d.state = 0; } }
    },
    feathers(game, S, a, e, was) { for (const q of a.s) if (was < q[3] && e >= q[3]) strike(game, a, 'feathers', q[0], q[1], q[2], ACTS.feathers.r, ACTS.feathers.dmg, 90); },
    pillars(game, S, a, e, was) {
      const H = a.hunt;
      if (H && H.n > 0 && e >= H.next) {
        const p = game.players[H.id];
        H.n--; H.next += 0.4;
        if (p.alive) a.s.push([...mark(game, p.x + p.vx * 0.42, p.y + p.vy * 0.42), e + 0.85]);
      }
      for (const q of a.s) if (was < q[3] && e >= q[3]) strike(game, a, 'pillars', q[0], q[1], q[2], ACTS.pillars.r, ACTS.pillars.dmg);
    },
    swoop(game, S, a, e, was) {
      a.s.forEach((l, i) => {
        if (i === a.p[0] && was < l[4] - 0.12 && e >= l[4] - 0.12) { const at = S.at; S.mo = [4, a.t0 + l[4] / S.pace, 0.14, at.x, at.y, at.z, l[0], l[1], l[2], l[3], l[5], l[6]]; }
        if (was < l[4] && e >= l[4]) game.emit('spdive', { x: l[0], y: l[1], z: l[6], n: i });
        // The second pass of its own body goes from where it came up.
        const d = diver(l, e), b = diver(l, Math.max(l[4], was));
        if (!d || !b) return;
        for (const p of game.players) {
          if (a.hit.has(p.id * 8 + i)) continue;
          const vx = d.x - b.x, vy = d.y - b.y, vv = vx * vx + vy * vy || 1, s = clamp01(((p.x - b.x) * vx + (p.y - b.y) * vy) / vv);
          if (hypot(p.x - b.x - vx * s, p.y - b.y - vy * s) > ACTS.swoop.r || p.z > d.z + 60 || p.z + 74 < d.z - 40) continue;
          a.hit.add(p.id * 8 + i);
          smite(game, p, 'swoop', ACTS.swoop.dmg, vx, vy, 520, 270);
        }
      });
      if (a.s.length === 2 && was < a.s[1][4] - 0.12 && e >= a.s[1][4] - 0.12) { const l = a.s[1], at = S.at; S.mo = [4, a.t0 + l[4] / S.pace, 0.14, at.x, at.y, at.z, l[0], l[1], l[2], l[3], l[5], l[6]]; }
      else if (a.s.length === 2 && was < a.s[0][4] + a.s[0][5] && e >= a.s[0][4] + a.s[0][5]) go(game, S, [0, 0.26, a.s[1][0], a.s[1][1], a.s[1][6]]);
    },
    gust(game, S, a, e, was) {
      for (const T of GUST_AT) if (was < T && e >= T) {
        game.emit('spgust', { x: a.p[1], y: a.p[2], z: 200, a: a.p[0] });
        for (const p of game.players) if (p.alive && gustOn(game, a, p) > 0) smite(game, p, 'gust', ACTS.gust.dmg, Math.cos(a.p[0]), Math.sin(a.p[0]), 0, 0);
      }
    },
    mercy(game, S, a, e, was) {
      if (was < 1.5 && e >= 1.5) { const p = game.players[a.p[0]]; gifts(game, S, 2, p.x, p.y, S.at.z); game.emit('spgift', { x: S.at.x, y: S.at.y, z: S.at.z }); }
    },
    lance(game, S, a, e, was, dt) {
      const p = game.players[a.p[0]], n = a.p[2];
      for (let i = 0; i < n; i++) {
        const t0 = i * LANCE.every, lock = t0 + LANCE.track, fire = lock + LANCE.lock;
        // The thin light follows them, then stands still for a moment, then it is not thin any more.
        if (e < lock && (i === 0 || e > t0 + LANCE.track - LANCE.every + LANCE.lock + 0.15) && p.alive) { const k = 1 - Math.exp(-dt * (4.2 + S.stage)); a.aim[0] += (p.x + p.vx * 0.12 - a.aim[0]) * k; a.aim[1] += (p.y + p.vy * 0.12 - a.aim[1]) * k; a.aim[2] += (p.z + 34 - a.aim[2]) * k; }
        if (was < lock && e >= lock) game.emit('splock', { x: a.aim[0], y: a.aim[1], z: a.aim[2] });
        if (was < fire && e >= fire) {
          const to = burn(game, a, 'lance', S.at.x, S.at.y, S.at.z, a.aim[0], a.aim[1], a.aim[2], ACTS.lance.r, ACTS.lance.dmg);
          a.s.push([to[0], to[1], to[2], e]);
          game.emit('splance', { x: S.at.x, y: S.at.y, z: S.at.z, x2: to[0], y2: to[1], z2: to[2] });
        }
      }
      // Drawn over the floor after them, for as long as it lasts.
      const last = (n - 1) * LANCE.every + LANCE.track + LANCE.lock + LANCE.on;
      if (a.p[1] && e > last && e < last + LANCE.drag) {
        const dx = p.x - a.aim[0], dy = p.y - a.aim[1], d = hypot(dx, dy) || 1, st = Math.min(d, 235 * dt);
        if (p.alive) { a.aim[0] += (dx / d) * st; a.aim[1] += (dy / d) * st; a.aim[2] += (p.z + 10 - a.aim[2]) * Math.min(1, dt * 4); }
        a.tick = (a.tick || 0) - dt;
        if (a.tick <= 0) { a.tick = 0.22; burn(game, a, 'lance', S.at.x, S.at.y, S.at.z, a.aim[0], a.aim[1], a.aim[2], ACTS.lance.r * 0.8, 9 * B.dmg, 1); }
      }
    },
    river(game, S, a, e, was, dt) {
      if (was < RIVER.warn && e >= RIVER.warn) game.emit('spriver', { x: S.at.x, y: S.at.y, z: S.at.z });
      if (S.mo[0] !== 6) return;
      const d = ACTS.river, n = 14, step = d.len / n;
      for (const p of game.players) {
        a.cool[p.id] = (a.cool[p.id] || 0) - dt;
        if (a.cool[p.id] > 0 || !p.alive) continue;
        for (let i = 0; i < n; i++) {
          const q = riverAt(S, game.time, i * step); if (!q) break;
          if (hypot(p.x - q[0], p.y - q[1]) > d.r * (1 - 0.45 * i / n) + 10 || q[2] > p.z + 74 + 40 || q[2] < p.z - 40) continue;
          const f = riverAt(S, game.time, Math.max(0, i * step - 30)) || q; a.cool[p.id] = 0.85;
          smite(game, p, 'river', d.dmg, f[0] - q[0] || p.x - q[0], f[1] - q[1] || 1, 330, 190); break;
        }
      }
    },
    hand(game, S, a, e, was, dt) {
      const p = game.players[a.p[0]], H = ACTS.hand;
      if (e < HAND.follow && p.alive) { // it is slower than they are
        const dx = p.x + p.vx * 0.05 - a.aim[0], dy = p.y + p.vy * 0.05 - a.aim[1], d = hypot(dx, dy), v = Math.min(d, (195 + 12 * S.stage) * dt); if (d > 1) { a.aim[0] += dx / d * v; a.aim[1] += dy / d * v; }
      }
      if (was < HAND.follow && e >= HAND.follow) { a.aim[2] = Math.min(110, game.floorUnder(a.aim[0], a.aim[1], 110)); game.emit('splock', { x: a.aim[0], y: a.aim[1], z: 40 }); }
      if (was < HAND.at && e >= HAND.at) {
        const [x, y, z] = a.aim; strike(game, a, 'hand', x, y, z, H.r, H.dmg, 240);
        // The whole cloud jumps, and everybody on it.
        for (const q of game.players) { const d = hypot(q.x - x, q.y - y); if (!q.alive || a.hit.has(q.id) || d < H.r || d > H.wave || q.z > z + 30 || spared(game, q)) continue; q.vz = 380 * (1.15 - d / H.wave * 0.5); q.ground = false; q.soft = 0; q.vx += (q.x - x) / d * 120; q.vy += (q.y - y) / d * 120; }
      }
      const off = HAND.at + HAND.stay;
      if (was < off && e >= off) go(game, S, [0, 1.3, clamp(S.at.x, -1300, 1300), clamp(S.at.y, -1000, 1000), HIGH[S.stage]]);
    },
    motes(game, S, a, e, was) {
      for (let i = 0; i < a.p[0]; i++) {
        const T = 1 + i * 0.12;
        if (!(was < T && e >= T)) continue;
        const w = (i / a.p[0]) * TAU + a.id, all = game.players.filter((q) => !spared(game, q));
        if (!all.length) continue;
        S.motes.push({ id: ++S.n, x: S.at.x, y: S.at.y, z: S.at.z, vx: Math.cos(w) * 230, vy: Math.sin(w) * 230, vz: 40, to: all[i % all.length].id, die: game.time + 7.5 });
        game.emit('spmoteout', { x: S.at.x, y: S.at.y, z: S.at.z });
      }
    },
    halo(game, S, a, e, was) {
      const H = ACTS.halo;
      for (let i = 0; i < a.p[2]; i++) {
        const T = HALO.warn + i * HALO.every, r1 = (e - T) * H.v, r0 = Math.max(0, (was - T) * H.v);
        if (was < T && e >= T) game.emit('sphalo', { x: a.p[0], y: a.p[1], z: 6, n: i });
        if (r1 < 0 || r0 > H.max) continue;
        for (const p of game.players) {
          if (a.hit.has(p.id * 8 + i)) continue;
          const dx = p.x - a.p[0], dy = p.y - a.p[1], d = hypot(dx, dy);
          if (d < r0 - 14 || d > r1 + 14 || p.z > H.high) continue;
          a.hit.add(p.id * 8 + i);
          smite(game, p, 'halo', H.dmg, dx, dy, 260, 210);
        }
      }
    },
    sweep(game, S, a, e, was, dt) {
      if (was < SWEEP.warn && e >= SWEEP.warn) game.emit('spsweep', { x: 0, y: 0, z: 60 });
      if (e < SWEEP.warn || armOut(e) < 1) return;
      const n = a.p[3], w0 = armTurn(a, was), w1 = armTurn(a, e);
      if (!a.cool) a.cool = {};
      for (const p of game.players) {
        a.cool[p.id] = (a.cool[p.id] || 0) - dt;
        const d = hypot(p.x, p.y);
        if (a.cool[p.id] > 0 || !p.alive || d < 40 || d > ACTS.sweep.len || p.z > ACTS.sweep.high) continue;
        const w = Math.atan2(p.y, p.x), pad = 20 / d;
        for (let i = 0; i < n; i++) {
          const o0 = RH.wrapAngle(w - w0 - (i / n) * TAU), o1 = RH.wrapAngle(w - w1 - (i / n) * TAU);
          if (!(Math.abs(o1) < pad || (Math.abs(o0) < 1 && o0 * o1 < 0))) continue;
          // Something solid between them and the middle stops it.
          if (!game.clear3(0, 0, ACTS.sweep.z, p.x, p.y, ACTS.sweep.z)) continue;
          a.cool[p.id] = 0.8;
          const s = Math.sign(a.p[1]);
          smite(game, p, 'sweep', ACTS.sweep.dmg, -Math.sin(w) * s, Math.cos(w) * s, 330, 230);
          break;
        }
      }
    },
    judge(game, S, a, e, was) {
      const F = JUDGE.follow, L = F + JUDGE.lock;
      if (was < F && e >= F) for (const id of a.p) { const p = game.players[id]; if (p.alive) a.s.push([...mark(game, p.x, p.y), L]); }
      for (const q of a.s) if (was < q[3] && e >= q[3]) strike(game, a, 'judge', q[0], q[1], q[2], ACTS.judge.r, ACTS.judge.dmg, 260);
    },
    rapture(game, S, a, e, was) {
      const T = RAPT.warn + RAPT.on;
      if (was < RAPT.warn && e >= RAPT.warn) for (const q of a.s) game.emit('sprapt', { x: q[0], y: q[1], z: 0 });
      if (was < T && e >= T) for (const q of a.s) for (const p of game.players) if (hypot(p.x - q[0], p.y - q[1]) < ACTS.rapture.r) smite(game, p, 'rapture', ACTS.rapture.dmg, p.x - q[0], p.y - q[1], 120, 0);
    },
    choir(game, S, a, e, was) {
      const n = CHOIR.n * a.p[1];
      for (let i = 0; i < n; i++) {
        const T = CHOIR.first + i * CHOIR.every, L = T - CHOIR.lock;
        if (was < L && e >= L) { const p = target(game, S); if (p) { a.s.push([p.x + p.vx * 0.3, p.y + p.vy * 0.3, p.z + 30, T, i % CHOIR.n]); game.emit('spchoir', { x: 0, y: 0, z: CHOIR.z, n: i % CHOIR.n }); } }
      }
      for (const q of a.s) if (was < q[3] && e >= q[3]) {
        const c = choirAt(a, q[4], game.time), to = burn(game, a, 'choir', c.x, c.y, c.z, q[0], q[1], q[2], ACTS.choir.r, ACTS.choir.dmg);
        game.emit('splance', { x: c.x, y: c.y, z: c.z, x2: to[0], y2: to[1], z2: to[2], n: q[4] + 1 });
      }
    },
    veil(game, S, a) {
      const f = veilAt(a, game.time), g = veilAt(a, game.time - (game.dt || 1 / 60)), c = Math.cos(a.p[0]), s = Math.sin(a.p[0]);
      if (!(f > g)) return;
      for (const p of game.players) {
        if (a.hit.has(p.id) || !p.alive) continue;
        const d = p.x * c + p.y * s, q = -p.x * s + p.y * c;
        if (d > f + 10 || d < g - 10) continue;
        a.hit.add(p.id);
        if (!inDoor(a, q)) smite(game, p, 'veil', ACTS.veil.dmg, c, s, 380, 200);
      }
    },
    nova(game, S, a, e, was) {
      if (!(was < NOVA.at && e >= NOVA.at)) return;
      const q = S.at;
      for (const p of game.players) {
        if (!p.alive) continue;
        const chest = game.clear3(q.x, q.y, q.z, p.x, p.y, p.z + 38), head = game.clear3(q.x, q.y, q.z, p.x, p.y, RH.eyeZ(p));
        if (chest || head) smite(game, p, 'nova', ACTS.nova.dmg * (chest ? 1 : 0.5), p.x - q.x, p.y - q.y, 460, 220);
      }
      game.emit('spnova', { x: q.x, y: q.y, z: q.z });
    },
    bond(game, S, a, e, was) {
      const p = game.players[a.p[0]];
      if (was < BOND.tie && e >= BOND.tie && !spared(game, p)) { a.s.push([p.x, p.y, p.z, BOND.at, 0]); game.emit('spbond', { x: p.x, y: p.y, z: p.z, id: p.id }); }
      const q = a.s[0];
      if (!q || q[4]) return;
      // Something solid between them and that place cuts it.
      if (e < BOND.at && (!p.alive || !game.clear3(q[0], q[1], q[2] + 40, p.x, p.y, p.z + 40))) { q[4] = 1; game.emit('spsnap', { x: p.x, y: p.y, z: p.z + 40, id: p.id }); a.T = Math.min(a.T, e + 0.4); }
      else if (was < BOND.at && e >= BOND.at) strike(game, a, 'bond', q[0], q[1], q[2], ACTS.bond.r, ACTS.bond.dmg, 260);
    },
    mirror(game, S, a, e, was) {
      const p = game.players[a.p[0]];
      for (let i = 0; i < MIRROR.n; i++) {
        const fire = MIRROR.first + i * MIRROR.every, lock = fire - MIRROR.lock, false_ = i === a.p[1] ? null : a.s.find((q) => q[4] === i);
        if (false_ && !false_[3]) continue;
        if (was < lock && e >= lock) { a.aim[i * 3] = p.x + p.vx * 0.2; a.aim[i * 3 + 1] = p.y + p.vy * 0.2; a.aim[i * 3 + 2] = p.z + 34; game.emit('splock', { x: p.x, y: p.y, z: p.z }); }
        if (was < fire && e >= fire) {
          const c = false_ ? { x: false_[0], y: false_[1], z: false_[2] } : S.at, to = burn(game, { hit: new Set() }, 'mirror', c.x, c.y, c.z, a.aim[i * 3], a.aim[i * 3 + 1], a.aim[i * 3 + 2], ACTS.mirror.r, ACTS.mirror.dmg);
          game.emit('splance', { x: c.x, y: c.y, z: c.z, x2: to[0], y2: to[1], z2: to[2], n: i + 1 });
        }
      }
    },
    swords(game, S, a, e, was) {
      const [cx, cy, back] = a.p, D = ACTS.swords;
      for (const q of a.s) if (was < q[3] && e >= q[3]) strike(game, a, 'swords', q[0], q[1], q[2], D.r, D.dmg);
      if (was < back && e >= back) game.emit('spswords', { x: cx, y: cy, z: 40 });
      if (e < back || was > back + SWORDS.run) return;
      const u0 = swordRun(a, was), u1 = swordRun(a, e);
      for (const q of a.s) {
        const dx = cx - q[0], dy = cy - q[1], l = hypot(dx, dy) || 1;
        for (const p of game.players) {
          if (!p.alive || a.hit.has(p.id)) continue;
          const s = ((p.x - q[0]) * dx + (p.y - q[1]) * dy) / l, off = (-(p.x - q[0]) * dy + (p.y - q[1]) * dx) / l;
          if (s < u0 * l - 20 || s > u1 * l + 20 || Math.abs(off) > D.half || p.z > q[2] + 80 || p.z < q[2] - 60) continue;
          a.hit.add(p.id);
          smite(game, p, 'swords', D.dmg * 0.8, dx, dy, 260, 170);
        }
      }
    },
  };

  // What someone carries starts to turn. The guns stop working at once; p.vapT is what is left of the turning.
  P.vaporise = function (p) {
    if (!p.alive || p.vapT > 0) return false;
    p.vapT = VAPOR.turn;
    p.reload = 0; p.charge = 0; p.burstN = 0; p.fireBuf = 0; p.ads = 0; p.semiArmed = false;
    this.emit('vapor', { x: p.x, y: p.y, z: p.z + 40, id: p.id });
    return true;
  };
  // Nothing is picked up while it turns, nor for a moment after: not even by someone who stands right on a gun.
  P.vaporNumb = function (p) { return p.vapT > 0 || (p.bare > 0 && !!B.cloud && p.bare > B.cloud[3] - VAPOR.numb); };
  // Both clocks run on the host: the turning, and then how long there is no sidearm either.
  P.stepVapor = function (p, dt) {
    if (p.vapT > 0) {
      if ((p.vapT -= dt) > 0) return;
      p.vapT = 0;
      p.weapon = null; p.slots = [null, null]; p.blaster = false;
      p.boost = 0; p.storm = 0; p.tp = 0; p.jet = 0; p.jetOn = false;
      p.bare = B.cloud ? B.cloud[3] : 15;
      p.shots = 0; p.spin = 0;
      this.emit('vapgone', { x: p.x, y: p.y, z: p.z + 40, id: p.id });
    } else if ((p.bare -= dt) <= 0) {
      p.bare = 0; p.pistolMag = RH.WEAPONS.pistol.mag;
      if (!p.weapon) p.cool = Math.max(p.cool, 0.15);
      this.emit('vapback', { x: p.x, y: p.y, z: p.z + 40, id: p.id });
    }
  };

  // For the drawing, from the player alone, so that a guest sees the same. gone: is the gun out of sight (inside the cloud it
  // has become, or not there at all)? empty: how far the hands have let go, 0 to 1.
  RH.vapor = {
    HIDE: 0.57, SHOW: 0.75,
    turn: (p) => (p.vapT > 0 ? clamp01(1 - p.vapT / VAPOR.turn) : 0),
    back: (p) => (!(p.vapT > 0) && !p.weapon && p.bare > 0 ? clamp01(1 - p.bare / VAPOR.back) : 0),
    gone: (p) => (p.vapT > 0 ? 1 - p.vapT / VAPOR.turn > RH.vapor.HIDE : !p.weapon && p.bare > 0 && RH.vapor.back(p) < RH.vapor.SHOW),
    empty: (p) => (p.vapT > 0 ? smooth((RH.vapor.turn(p) - 0.74) / 0.26) : !p.weapon && p.bare > 0 ? 1 - smooth(RH.vapor.back(p) / 0.5) : 0),
  };

  // How hard the gust blows on p now (0: not at all): less far away, and not behind something as tall as they are.
  function gustOn(game, a, p) {
    const G = ACTS.gust, dx = p.x - a.p[1], dy = p.y - a.p[2], d = hypot(dx, dy), c = Math.cos(a.p[0]), s = Math.sin(a.p[0]);
    if (d > G.reach || (d > 120 && Math.abs(RH.wrapAngle(Math.atan2(dy, dx) - a.p[0])) > G.half)) return 0;
    const z = p.z + 40;
    if (!game.clear3(p.x - c * 230, p.y - s * 230, z + 30, p.x, p.y, z)) return 0;
    return 1 - 0.55 * (d / G.reach);
  }
  // Part of everybody's movement, on the host and for a guest's own steps (src/sky.js).
  P.spiritAir = function (p, dt) {
    const S = this.spirit;
    if (!S || !S.acts.length || !p.alive || (p.id === S.grace[0] && this.time < S.grace[1])) return;
    for (const a of S.acts) {
      const e = since(a, this.time);
      if (a.k === 'bond' && a.p[0] === p.id && a.s[0] && !a.s[0][4] && e < BOND.at) {
        const dx = a.s[0][0] - p.x, dy = a.s[0][1] - p.y, d = hypot(dx, dy), k = clamp((d - BOND.slack) * 0.9, 0, BOND.pull) * dt;
        if (k > 0) { p.x += (dx / d) * k; p.y += (dy / d) * k; }
      } else if (a.k === 'gust') {
        for (const T of GUST_AT) if (e > T && e < T + GUST_ON) {
          const k = gustOn(this, a, p) * Math.sin(((e - T) / GUST_ON) * Math.PI) * (p.low > 0.5 ? 0.45 : 1) * ACTS.gust.push * dt * 1.5 * (a.pace || 1);
          p.x += Math.cos(a.p[0]) * k; p.y += Math.sin(a.p[0]) * k;
        }
      } else if (a.k === 'rapture' && e > RAPT.warn && e < RAPT.warn + RAPT.on) {
        for (const q of a.s) if (hypot(p.x - q[0], p.y - q[1]) < ACTS.rapture.r) {
          const want = clamp((RAPT.top - p.z) * 2.4, -40, RAPT.up);
          p.vz += (want - p.vz) * (1 - Math.exp(-dt * 5)) + RH.GRAVITY * dt;
          p.ground = false; p.soft = 0; p.coyote = 0;
        }
      }
    }
  };

  // ---- wisps ------------------------------------------------------------------------------------
  const flyMote = (m, dt) => { m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; };
  function motes(game, S, dt) {
    for (let i = S.motes.length - 1; i >= 0; i--) {
      const m = S.motes[i], p = game.players[m.to];
      const x = m.x, y = m.y, z = m.z;
      if (p && !spared(game, p)) {
        const dx = p.x - x, dy = p.y - y, dz = p.z + 44 - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, v = 215 + 9 * S.stage, k = 1 - Math.exp(-dt * 1.9);
        m.vx += ((dx / d) * v - m.vx) * k; m.vy += ((dy / d) * v - m.vy) * k; m.vz += ((dz / d) * v - m.vz) * k;
      }
      flyMote(m, dt);
      let out = game.time > m.die || !!game.raycast3(x, y, z, m.x, m.y, m.z);
      for (const q of game.players) {
        if (out || spared(game, q) || hypot(q.x - m.x, q.y - m.y) > ACTS.motes.r + 10 || m.z < q.z - 12 || m.z > q.z + 84) continue;
        smite(game, q, 'motes', ACTS.motes.dmg, m.vx, m.vy, 130, 60); out = true;
      }
      if (out) { S.motes.splice(i, 1); game.emit('spmote', { x: m.x, y: m.y, z: m.z }); }
    }
  }

  // ---- each step, on the host ---------------------------------------------------------------------
  P.stepSpirit = function (dt) {
    if (!this.spiritOn()) return;
    const S = this.spirit || init(this), t = this.time, was = t - dt;
    S.heat = heatAt(t);
    if (was < B.start - 10 && t >= B.start - 10) this.emit('spdawn', { x: 0, y: 0, z: 500 });
    const st = stageAt(t);
    if (st > S.stage) {
      const first = S.stage === 0;
      cut(this, S, RISE + VAPOR.again);
      S.stage = st; S.since = t; S.hp = TOUGH[st]; S.acts = []; S.motes = []; S.last = []; S.then = null;
      if (first || S.gone > t) { S.gone = first ? 0 : Math.min(S.gone, t + 0.1); if (first) { S.at = { x: 0, y: 0, z: 900 }; } }
      go(this, S, first ? [0, 3.4, 0, 0, HIGH[1] + 60] : [5, 1.6, 0, 0, 200, Math.atan2(S.at.y, S.at.x), HIGH[st]]);
      S.next = t + RISE + 0.6; S.idle = t + RISE;
      this.emit('spstage', { x: S.at.x, y: S.at.y, z: S.at.z, stage: st });
    }
    if (!S.stage) return;
    const back = S.gone > was && S.gone <= t;
    if (back) this.emit('spback', { x: S.mo[6], y: S.mo[7], z: S.mo[8], stage: S.stage });
    place(S, t, S.at); handOver(S, t);
    // Feathers to pick up.
    for (let i = S.gifts.length - 1; i >= 0; i--) {
      const g = S.gifts[i], e = t - g.t0;
      if (e > 24) { S.gifts.splice(i, 1); continue; }
      if (e < g.T) continue;
      for (const p of this.players) {
        if (!p.alive || p.hp >= 100 || hypot(p.x - g.x, p.y - g.y) > 40 || Math.abs(p.z - g.z) > 70) continue;
        p.hp = Math.min(100, p.hp + B.heal);
        this.emit('spheal', { x: g.x, y: g.y, z: g.z, id: p.id });
        S.gifts.splice(i, 1);
        break;
      }
    }
    motes(this, S, dt);
    if (t < S.gone) return;
    for (let i = S.acts.length - 1; i >= 0; i--) {
      const a = S.acts[i];
      if (!a) continue;
      run[a.k](this, S, a, since(a, t), since(a, was), dt * S.pace);
      if (since(a, t) > a.T && S.acts.includes(a)) S.acts.splice(S.acts.indexOf(a), 1);
    }
    place(S, t, S.at); handOver(S, t); // where it is now that they have moved it: a guest is told the same
    if (S.quiet) return; // (tests: nothing of its own accord)
    if (S.then && t >= S.then.at) { const p = target(this, S), k = S.then.k, mo = S.mo; S.then = null; if (p) { begin(this, S, k, p); S.mo = mo; } } // the hand is free, the body is busy
    if (t >= S.next && t > S.since + RISE) choose(this, S);
    else if (!S.acts.length && t >= S.idle) { const p = target(this, S); if (p) S.look = p.id; wander(this, S, p); }
  };

  // An online guest, between two reports.
  P.spiritAdvance = function (dt) {
    const S = this.spirit;
    if (!S || !S.stage) return;
    S.heat = heatAt(this.time);
    place(S, this.time, S.at); handOver(S, this.time);
    for (const m of S.motes) flyMote(m, dt);
  };

  // ---- on the wire ------------------------------------------------------------------------------
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000, r5 = (v) => Math.round(v * 1e5) / 1e5;
  P.spiritPack = function () {
    const S = this.spirit;
    if (!S) return null;
    return [S.stage, r1(S.hp), r2(S.gone), r2(S.since), S.look, S.mo.map((v, i) => (i === 1 ? r5(v) : r3(v))),
      S.acts.map((a) => [a.id, a.k, r5(a.t0), r2(a.T), a.p.map(r3), a.s.map((q) => q.map(r2)), a.aim ? a.aim.map(r1) : 0]),
      S.motes.map((m) => [m.id, r1(m.x), r1(m.y), r1(m.z), r1(m.vx), r1(m.vy), r1(m.vz)]),
      S.gifts.map((g) => [g.id, r1(g.x), r1(g.y), r1(g.z), r2(g.t0), r1(g.z0), r2(g.T)]), [S.grace[0], r2(S.grace[1])]];
  };
  P.spiritUnpack = function (s) {
    if (!s || !this.spiritOn()) return;
    const S = this.spirit || init(this), had = new Map(S.acts.map((a) => [a.id, a]));
    [S.stage, S.hp, S.gone, S.since, S.look, S.mo] = s;
    S.acts = s[6].map((q) => { const a = had.get(q[0]) || { id: q[0], hit: new Set() }; a.k = q[1]; a.pace = S.pace; a.t0 = q[2]; a.T = q[3]; a.p = q[4]; a.s = q[5]; a.aim = q[6] || null; return a; });
    const flying = new Map(S.motes.map((m) => [m.id, m]));
    S.motes = s[7].map((q) => Object.assign(flying.get(q[0]) || { id: q[0] }, { x: q[1], y: q[2], z: q[3], vx: q[4], vy: q[5], vz: q[6] }));
    S.gifts = s[8].map((q) => ({ id: q[0], x: q[1], y: q[2], z: q[3], t0: q[4], z0: q[5], T: q[6] }));
    S.grace = s[9];
    S.heat = heatAt(this.time);
    place(S, this.time, S.at); handOver(S, this.time);
  };

  // ---- bots -------------------------------------------------------------------------------------
  if (RH.Bot) {
    const B = RH.Bot.prototype, orig = B.dodgeHazards;
    B.dodgeHazards = function (me, move, inp) {
      if (orig) orig.call(this, me, move, inp);
      const game = this.game, S = game.spirit;
      if (!S || !S.stage) return;
      let px = 0, py = 0;
      const away = (x, y, r, k) => {
        const dx = me.x - x, dy = me.y - y, d = hypot(dx, dy);
        if (d > r) return;
        const w = k * (1 - d / r) + 0.5;
        px += (d > 1 ? dx / d : 1) * w; py += (d > 1 ? dy / d : 0) * w;
      };
      // A line: off to the side of it they are on already.
      const off = (x, y, a, half, k) => { const s = -(me.x - x) * Math.sin(a) + (me.y - y) * Math.cos(a); if (Math.abs(s) > half) return; const g = s < 0 ? -1 : 1; px += -Math.sin(a) * g * k; py += Math.cos(a) * g * k; };
      const hop = () => { if (me.ground || me.soft > 0) inp.jump = true; };
      if (game.time < S.gone || (me.id === S.grace[0] && game.time < S.grace[1])) return;
      const known = this.spKnown || (this.spKnown = new Map());
      for (const a of S.acts) {
        // Seen it coming, or not: rolled once for each thing it does.
        if (!known.has(a.id)) { if (known.size > 20) known.clear(); known.set(a.id, this.rand() < 0.35 + 0.6 * this.skill.aware); }
        if (!known.get(a.id)) continue;
        const e = since(a, game.time), left = (T) => T - e;
        if (a.k === 'feathers' || a.k === 'pillars' || a.k === 'judge') { for (const q of a.s) if (left(q[3]) > -0.05 && left(q[3]) < 1) away(q[0], q[1], ACTS[a.k].r + 60, 1.8); }
        if (a.k === 'judge' && e < JUDGE.follow && a.p.includes(me.id)) { px += Math.cos(me.id + a.id); py += Math.sin(me.id + a.id); }
        if (a.k === 'swoop') for (const l of a.s) if (left(l[4]) < 1 && left(l[4] + l[5]) > 0) off(l[0], l[1], Math.atan2(l[3] - l[1], l[2] - l[0]), 150, 1.8);
        if (a.k === 'lance' && a.aim && a.p[0] === me.id) { const w = Math.atan2(me.y - S.at.y, me.x - S.at.x); if (e > LANCE.track) { off(a.aim[0], a.aim[1], w, 110, 2); if (a.p[1]) away(a.aim[0], a.aim[1], 160, 1.6); } }
        if (a.k === 'hand' && a.aim && e > 0.5 && e < HAND.at) away(a.aim[0], a.aim[1], ACTS.hand.r + 90, 2.2);
        if (a.k === 'river') for (let i = -5; i < 9; i++) { const q = riverAt(S, game.time, i * 100); if (q && q[2] < me.z + 130) away(q[0], q[1], 150, 2); }
        if (a.k === 'choir') for (const q of a.s) if (left(q[3]) > 0) away(q[0], q[1], 100, 1.8);
        if (a.k === 'rapture' && e < RAPT.warn + 0.4) for (const q of a.s) away(q[0], q[1], 150, 1.5);
        if (a.k === 'halo') for (let i = 0; i < a.p[2]; i++) {
          const r = (e - HALO.warn - i * HALO.every) * ACTS.halo.v, d = hypot(me.x - a.p[0], me.y - a.p[1]);
          if (r > 0 && d > r && d - r < 95 && me.z < 30) hop();
        }
        if (a.k === 'sweep' && e > SWEEP.warn - 0.2) {
          const d = hypot(me.x, me.y), w = Math.atan2(me.y, me.x), v = armTurn(a, e + 0.02) - armTurn(a, e);
          if (d < ACTS.sweep.len && me.z < 34) for (let i = 0; i < a.p[3]; i++) { const o = RH.wrapAngle(w - armTurn(a, e) - (i / a.p[3]) * TAU) * Math.sign(v || 1); if (o > 0 && o < 0.06 + Math.abs(v) * 50 * 0.26) hop(); }
        }
        if (a.k === 'bond' && a.p[0] === me.id && a.s[0] && !a.s[0][4] && e < BOND.at) away(a.s[0][0], a.s[0][1], ACTS.bond.r + 90, 2.4);
        if (a.k === 'mirror') for (let i = 0; i < MIRROR.n; i++) { const T = left(MIRROR.first + i * MIRROR.every); if (T > 0 && T < MIRROR.lock) away(a.aim[i * 3], a.aim[i * 3 + 1], 110, 2); }
        if (a.k === 'swords') {
          for (const q of a.s) if (left(q[3]) > 0 && left(q[3]) < 1) away(q[0], q[1], ACTS.swords.r + 50, 1.8);
          if (left(a.p[2]) < 0.9 && left(a.p[2] + SWORDS.run) > 0) for (const q of a.s) { const w = Math.atan2(a.p[1] - q[1], a.p[0] - q[0]), s = (me.x - q[0]) * Math.cos(w) + (me.y - q[1]) * Math.sin(w); if (s > 0 && s < 340) off(q[0], q[1], w, 70, 1.6); }
        }
        if (a.k === 'veil') {
          const c = Math.cos(a.p[0]), s = Math.sin(a.p[0]), d = me.x * c + me.y * s - veilAt(a, game.time), q = -me.x * s + me.y * c;
          if (d > -20 && d < 760) { let g = null; for (let i = 2; i < a.p.length; i++) if (g === null || Math.abs(a.p[i] - q) < Math.abs(g - q)) g = a.p[i]; if (g !== null && Math.abs(g - q) > 60) { const k = 2.2 * Math.sign(g - q); px += -s * k; py += c * k; } }
        }
        if (a.k === 'nova' && e < NOVA.at) {
          // Behind something, seen from the light: the nearest such spot.
          if (!this.spHide || this.spHide.id !== a.id) {
            this.spHide = { id: a.id };
            let best = Infinity;
            for (let r = 0; r <= 420; r += 60) for (let i = 0; i < (r ? 12 : 1); i++) {
              const w = (i / 12) * TAU, x = me.x + Math.cos(w) * r, y = me.y + Math.sin(w) * r;
              if (r < best && Math.abs(x) < 1620 && Math.abs(y) < 1200 && !game.clear3(0, 0, 440, x, y, 64) && !game.arena.statics.some((o) => !o.walk && !(o.base > 70) && RH.circleTouches(x, y, 20, o))) { best = r; this.spHide.x = x; this.spHide.y = y; }
            }
          }
          const h = this.spHide;
          if (h.x !== undefined) { const dx = h.x - me.x, dy = h.y - me.y, d = hypot(dx, dy); if (d > 14) { px += (dx / d) * 2.5; py += (dy / d) * 2.5; } else { move[0] *= 0.1; move[1] *= 0.1; } }
        }
      }
      for (const m of S.motes) away(m.x, m.y, 130, 1);
      if (px || py) {
        const l = hypot(px, py), k = Math.min(1, l * 0.8);
        move[0] = move[0] * (1 - k) + (px / l) * k;
        move[1] = move[1] * (1 - k) + (py / l) * k;
      }
      // Hurt, and a feather lies near: that way.
      if (me.hp < 70 && !px && !py) for (const g of S.gifts) { const dx = g.x - me.x, dy = g.y - me.y, d = hypot(dx, dy); if (d < 320 && d > 5) { move[0] = dx / d; move[1] = dy / d; break; } }
    };
  }
})(globalThis.RH = globalThis.RH || {});
