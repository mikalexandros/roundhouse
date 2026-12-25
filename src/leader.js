// The Leader wakes up. On the army base the colossal statue in the middle stirs after a while,
// steps down off his plinth and goes to war on every player: he stomps across the base (every
// footfall crushes and throws), slams a boot down on whoever he is after, backhands the ground,
// tears jets out of the sky, throws jets and tanks, lobs bombs from his greatcoat, sweeps a red
// beam from his eyes and roars a shockwave. Every blow is wound up first (a red ring, a raised
// boot, glowing eyes) so a quick player can get clear. Deaths count as own goals, like the
// roundhouse's hazards: the other player scores.
// Host-side only (the guest draws what it is sent, placed in time by src/networld.js).
// No DOM: runs headless. Sim units: 40 = 1 m, z up.
(function (RH) {
  'use strict';

  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype;

  // How he fights at each boss level (src/boss.js): when he stirs, when he is at his worst, and how fast, how hard and
  // how much. B.pace runs his whole clock faster or slower: what he tells the world about it (below) is put right.
  const heatAt = (t, lv) => { const B = RH.BOSS.of('leader', lv); return RH.clamp((t - B.start) / (B.full - B.start), 0, 1); };
  // Four waves. Each brings more of his blows, and every blow hits harder as the fury builds: early on
  // they hurt a good deal less, and only at his worst (the end of the fourth wave) do they land as hard as ever.
  const STAGES = [0.0001, 0.27, 0.52, 0.76];
  const dmgK = (heat) => 0.55 + 0.45 * heat;
  const G = 392;
  // The leap off the plinth: a real jump with weight. A crouch to load the legs, a launch, a fast
  // arc under heavy gravity (a slow, floating fall reads as a balloon, not 900 tonnes of bronze),
  // and a landing that drives him deep into his knees before he rises.
  const LEAP = { at: 2.2, load: 0.85, g: 2200, apex: 150, dist: 820, rise: 1.9 };
  LEAP.vz = Math.sqrt(2 * LEAP.g * LEAP.apex);
  LEAP.fly = (LEAP.vz + Math.sqrt(LEAP.vz * LEAP.vz + 2 * LEAP.g * 520)) / LEAP.g;
  LEAP.off = LEAP.at + LEAP.load;
  LEAP.land = LEAP.off + LEAP.fly;
  // The fourth wave's quake: a hop in place and three shockwaves that race out along the ground.
  // Anyone on the ground when a wave front passes is knocked off their feet; a jump clears it.
  const QUAKE = { load: 0.9, g: 2200, apex: 260, n: 3, gap: 0.55, speed: 1000, reach: 2800, band: 70 };
  QUAKE.vz = Math.sqrt(2 * QUAKE.g * QUAKE.apex);
  QUAKE.fly = 2 * QUAKE.vz / QUAKE.g;
  // Thrown by a Yaraskyeet (every howl that catches him, no wait): a huge tumbling arc, a crash on his back,
  // and he gets up again. Once he has come down he can be thrown again straight off his back.
  const YEET = { fly: 2.6, T: 5.2, h: 1500, dist: 3400, reach: 2600, wide: 430 };
  // And the fissure: a fist into the ground, and a line of eruptions tearing toward his prey.
  const FISSURE = { at: 1.0, delay: 0.6, speed: 1500, width: 115, min: 1300, max: 3600 };

  // His size: 40 m tall, 21.5 x a 1.85 m man. Hips 0.95 (x 21.5), feet 0.15 out to the side.
  const S = 21.5 * 40;          // one figure unit in sim units (860)
  const HIP = 0.95 * S, FOOT_SIDE = 0.15 * S, PLINTH = 520;
  const STRIDE = 600, STEP_T = 1.25, FOOT_LIFT = 260;
  // Wave I: stomp, backhand, snatch, throw. II: roar, bombs. III: the gaze. IV: quake and fissure.
  const NEED = { stomp: 0, swipe: 0.08, throw: 0.2, roar: 0.3, bombs: 0.42, beam: 0.55, snatch: 0.15, quake: 0.76, fissure: 0.76 };
  const COOL = { stomp: 3, swipe: 6, throw: 10, roar: 18, bombs: 14, beam: 16, snatch: 4, quake: 15, fissure: 9 };
  const DUR = { stomp: 2.5, swipe: 2.6, throw: 3.4, roar: 2.8, bombs: 3.0, beam: 4.6, snatch: 2.8, quake: 3.6, fissure: 3.0 };
  const NAMES = {
    lstep: "The Leader's boot", lstomp: "The Leader's stomp", lswipe: "The Leader's backhand", lthrow: 'Thrown machine',
    lbomb: "The Leader's bombs", lbeam: "The Leader's gaze", lroar: "The Leader's roar", lsnatch: 'Caught by the Leader',
    lquake: "The Leader's quake", lfissure: "The Leader's fissure", lyeet: 'The flying Leader',
  };
  const R = { step: 200, shove: 560, stomp: 340, swipe: 1180, swipeIn: 260, throw: 460, bomb: 330, beam: 120 };
  // Beats between the blows: little scenes that make him look alive, never the same twice running.
  // Times are as fractions of the beat's length (which jitters), so a guest replays them from t/T.
  // Weights go from calm (heat 0) to fury (heat 1). Only kick, stumble, spin and pound move his
  // feet (and the feet crush like any footfall); kick also boots an empty crate or machine aside.
  const IDUR = { scan: 2.6, point: 1.7, salute: 1.9, laugh: 2.1, taunt: 2.3, pound: 2.0, peer: 2.4, feint: 2.6, spin: 1.4, swat: 1.6, pose: 2.3, kick: 1.9, stumble: 1.5 };
  const ICOOL = { scan: 9, point: 8, salute: 16, laugh: 11, taunt: 12, pound: 14, peer: 12, feint: 15, spin: 6, swat: 5, pose: 18, kick: 7, stumble: 30 };
  const IW = { scan: [3, 1], point: [2.5, 1.5], salute: [2, 0.4], laugh: [0.6, 2], taunt: [0.8, 2.5], pound: [0.5, 2.2], peer: [2, 1], feint: [0.4, 2], pose: [1.8, 0.6], spin: [5, 5], swat: [6, 6], kick: [3, 3.5] };
  const NOISY = { explosion: 1, vboom: 1, vdestroy: 1, vcrash: 1, flashbang: 1, death: 1, shot: 0.3 };

  // Times and speeds he announces are by his own clock; everybody else goes by the real one.
  const CLOCKED = { lwarn: { t: -1 }, lstrip: { t: -1, T: -1 }, lact: { T: -1 }, lleap: { T: -1 }, lyeet: { T: -1 }, llob: { T: -1 }, lquake: { gap: -1, speed: 1 }, lfissure: { delay: -1, speed: 1 }, lslash: { speed: 1 } };
  const emit = P.emit, wreckIt = P.damageVehicle;
  P.emit = function (type, data) {
    const c = this._pace && CLOCKED[type];
    if (c) for (const k in c) if (typeof data[k] === 'number') data[k] = c[k] < 0 ? data[k] / this._pace : data[k] * this._pace;
    return emit.call(this, type, data);
  };
  // Machines have their own share of the level. (Whatever he does to one happens inside his own step.)
  if (wreckIt) P.damageVehicle = function (v, dmg, by, weapon, quiet) { return wreckIt.call(this, v, this._mach && by === -1 && dmg < 9999 ? dmg * this._mach : dmg, by, weapon, quiet); };
  // Runs fn on his clock.
  P.leaderClock = function (fn) {
    const B = this.bossLv('leader');
    if (B.pace !== 1) this._pace = B.pace;
    if (B.mach !== 1) this._mach = B.mach;
    fn(B);
    this._pace = this._mach = 0;
  };
  // How hot he runs, and what goes with it: shots is how many his eyes fire in a row (the view needs it too).
  P.leaderWarm = function () {
    const L = this.leader, B = this.bossLv('leader');
    L.heat = heatAt(this.time, this.boss); L.shots = B.shots[L.heat > 0.88 ? 1 : 0]; L.pace = B.pace;
    return L.heat;
  };

  P.leaderOn = function () { return !this.noLeader && !!(this.arena.layout && this.arena.layout.theme === 'base' && this.arena.statics.some((o) => o.kind === 'statue')); };

  P.leaderInit = function () {
    const body = this.arena.statics.find((o) => o.kind === 'statue');
    // The arena is shared between matches and leaderBody moves this static with him: put him
    // back on his plinth (where the map built him) or he starts wherever he last stood, floating.
    if (body) {
      if (!body.home) body.home = { x: body.x, y: body.y, base: body.base, height: body.height };
      Object.assign(body, body.home);
      body.bbox = RH.bboxOf(body);
    }
    const L = (this.leader = {
      heat: 0, stage: 0, act: 'dormant', t: 0, T: 0, x: body ? body.x : 0, y: body ? body.y : 0, z: PLINTH, yaw: Math.PI / 2,
      tx: 0, ty: 0, tz: 0, target: -1, aim: Math.PI / 2, next: 1.5, cool: {}, n: 0,
      feet: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }], swing: -1, fx0: 0, fy0: 0, fx1: 0, fy1: 0, st: 0, walkT: 0,
      thrown: [], tid: 1, beam: null, carry: '', did: 0, quakes: [], fis: null,
      v: 0, side: 1, icool: {}, mem: [], iAt: 0, wander: 3, noise: null, sf: 0, vid: -1,
    });
    L.body = body || null;
    this.leaderFeet();
    return L;
  };

  // Feet planted either side of where he stands.
  P.leaderFeet = function () {
    const L = this.leader, sx = -Math.sin(L.yaw) * FOOT_SIDE, sy = Math.cos(L.yaw) * FOOT_SIDE;
    L.feet[0].x = L.x + sx; L.feet[0].y = L.y + sy; L.feet[0].z = L.z;
    L.feet[1].x = L.x - sx; L.feet[1].y = L.y - sy; L.feet[1].z = L.z;
  };

  // Hurt a person (as an own goal) or, if they are inside a machine, the machine.
  P.leaderHurtAt = function (x, y, r, dmg, dmgEdge, kind, push, lift, vdmg, zTop, why) {
    const hits = [];
    for (const p of this.players) {
      if (!p.alive || p.z > zTop) continue;
      const dx = p.x - x, dy = p.y - y, d = RH.hypot(dx, dy);
      if (d > r) continue;
      if (this.shielded && this.shielded(p)) continue; // the machine takes it below
      const k = 1 - d / r;
      if (this.hazardHit(p, this.leaderDmg(dmgEdge + (dmg - dmgEdge) * k), kind, dx || 1, dy, push * (0.4 + 0.6 * k), lift * (0.3 + 0.7 * k))) hits.push(p.id);
    }
    if (this.vehicles) {
      for (const v of this.vehicles) {
        if (!v.alive || v.z > zTop) continue;
        const d = RH.hypot(v.x - x, v.y - y);
        if (d > r + 80) continue;
        const k = RH.clamp(1 - d / (r + 80), 0, 1);
        this.damageVehicle(v, Math.round(vdmg * (0.3 + 0.7 * k)), -1, kind);
        if (v.alive && v.kind !== 'jet') {
          const ux = (v.x - x) / (d || 1), uy = (v.y - y) / (d || 1);
          v.vx = (v.vx || 0) + ux * push * 0.25 * k; v.vy = (v.vy || 0) + uy * push * 0.25 * k;
        }
      }
    }
    for (const o of this.crates.concat(this.barrels)) if (!o.dead && RH.hypot(o.x - x, o.y - y) < r * 0.8) this.damageProp(o, 100, 0);
    if (why) this.emit(why, { x, y, z: 0, r, hits: hits.length });
    return hits;
  };

  // What a blow does to a person at this point of the fight (machines take their full share).
  P.leaderDmg = function (v) { return Math.max(1, Math.round(v * dmgK(this.leader ? this.leader.heat : 1) * this.bossLv('leader').dmg)); };

  // The person he is after: whoever is ahead, else the nearest; now and then someone else.
  P.leaderPick = function () {
    const L = this.leader;
    const live = this.players.filter((p) => p.alive);
    if (!live.length) { L.target = -1; return null; }
    let best = live[0];
    if (live.length > 1) {
      const dist = (p) => RH.hypot(p.x - L.x, p.y - L.y);
      best = live.reduce((a, b) => (a.score !== b.score ? (a.score > b.score ? a : b) : dist(a) <= dist(b) ? a : b));
      if (this.rand() < 0.3) {
        const rest = live.filter((p) => p !== best);
        best = rest[Math.floor(this.rand() * rest.length)] || best;
      }
    }
    L.target = best.id;
    return best;
  };
  P.leaderTarget = function () {
    const L = this.leader, p = L.target >= 0 ? this.players[L.target] : null;
    return p && p.alive ? p : this.leaderPick();
  };

  P.leaderStart = function (act, tx, ty, tz) {
    const L = this.leader;
    L.act = act; L.t = 0; L.T = DUR[act] || 2; L.tx = tx; L.ty = ty; L.tz = tz || 0; L.did = 0; L.n++;
    // Which of his ways of doing it, and with which side (the view poses it; the swipe and stomp change side for real).
    L.v = Math.floor(this.rand() * 3); L.side = this.rand() < 0.5 ? 1 : -1;
    if (L.beam) { L.beam = null; this.emit('lbeamoff', { x: L.x, y: L.y, z: 0 }); }
    L.cool[act] = this.time + (COOL[act] || 4) * (1.2 - 0.5 * L.heat) * this.bossLv('leader').cool;
    this.emit('lact', { x: L.x, y: L.y, z: 0, act, tx, ty, T: L.T, n: L.n });
  };

  // ---- the step ----
  P.stepLeader = function (dt) {
    if (!this.leaderOn()) {
      // Played without him: the statue's solid body (shared between matches) goes back on its plinth.
      if (this.noLeader && !this.statueHome) {
        this.statueHome = true;
        const body = this.arena.statics.find((o) => o.kind === 'statue');
        if (body && body.home) { Object.assign(body, body.home); body.bbox = RH.bboxOf(body); }
      }
      return;
    }
    if (!this.leader) this.leaderInit();
    this.leaderClock((B) => this.leaderStep(dt * B.pace));
  };
  // dt from here on is his own time.
  P.leaderStep = function (dt) {
    const L = this.leader, heat = this.leaderWarm();
    while (L.stage < STAGES.length && heat >= STAGES[L.stage]) {
      L.stage++;
      this.emit('lstage', { x: L.x, y: L.y, z: 0, stage: L.stage });
    }
    if (L.act === 'dormant') {
      if (heat > 0) {
        L.act = 'wake'; L.t = 0; L.T = LEAP.land + LEAP.rise;
        // Where he will come down: straight out in front of the plinth.
        L.tx = L.x + Math.cos(L.yaw) * LEAP.dist; L.ty = L.y + Math.sin(L.yaw) * LEAP.dist;
        this.emit('lwake', { x: L.x, y: L.y, z: PLINTH });
      }
      this.leaderBody();
      return;
    }
    L.t += dt;
    // Remember the last loud thing (to spin round at it).
    for (const e of this.events) {
      const w = NOISY[e.type];
      if (w && e.x !== undefined && (w >= 1 || this.rand() < w * dt * 10)) L.noise = { x: e.x, y: e.y, t: this.time };
    }
    const tgt = this.leaderTarget();
    if (tgt) {
      const want = Math.atan2(tgt.y - L.y, tgt.x - L.x);
      L.aim = want;
    }
    this.stepThrown(dt);
    if (L.beam) this.stepBeam(dt, tgt);
    this.stepQuakes(dt);
    if (L.fis) this.stepFissure(dt);
    // What his newer blows leave behind, and what he reacts to (src/leadermoves.js).
    if (this.stepMoves) this.stepMoves(dt, tgt);

    switch (L.act) {
      case 'wake': this.leaderWake(dt); break;
      case 'walk': this.leaderWalk(dt, tgt); break;
      case 'stomp': this.leaderStomp(dt, tgt); break;
      case 'swipe': this.leaderSwipe(dt); break;
      case 'throw': this.leaderThrow(dt, tgt); break;
      case 'bombs': this.leaderBombs(dt); break;
      case 'beam': this.leaderBeamAct(dt, tgt); break;
      case 'roar': this.leaderRoar(dt); break;
      case 'snatch': this.leaderSnatch(dt, tgt); break;
      case 'quake': this.leaderQuake(dt); break;
      case 'fissure': this.leaderFissure(dt, tgt); break;
      case 'yeeted': this.leaderYeeted(dt); break;
      default:
        if (IDUR[L.act]) this.leaderBeat(dt, tgt);
        else if (this.leaderMove && this.leaderMove(dt, tgt)) break;
        else { L.act = 'walk'; L.t = 0; }
    }
    if (L.act !== 'wake' && L.act !== 'snatch' && L.act !== 'yeeted' && L.act !== 'leap' && L.act !== 'charge' && L.stage >= 1) this.leaderCatchJets();
    if (L.t >= L.T && L.act !== 'walk' && L.act !== 'wake' && !(this.leaderAgain && this.leaderAgain(tgt))) this.leaderDecide(tgt);
    this.leaderBody();
  };

  // His solid body moves with him: it blocks jets, shells and rockets above the coat's hem.
  P.leaderBody = function () {
    const L = this.leader, o = L.body;
    if (!o) return;
    o.x = L.x; o.y = L.y; o.base = L.z + 0.33 * S; o.height = L.z + 1.86 * S;
    o.bbox = RH.bboxOf(o);
  };

  // Shudder, crack free, load the legs and leap off the plinth to the front.
  // Where he is at time t of the wake: a pure function of t, so a guest replays the same jump.
  P.leaderWakePose = function (t) {
    const L = this.leader, h = L.body && L.body.home ? L.body.home : { x: L.x, y: L.y };
    const sx = -Math.sin(L.yaw) * FOOT_SIDE, sy = Math.cos(L.yaw) * FOOT_SIDE, fx = Math.cos(L.yaw), fy = Math.sin(L.yaw);
    if (t < LEAP.off) {
      L.x = h.x; L.y = h.y; L.z = PLINTH;
      this.leaderFeet();
      // Loading: the heels lift off the bronze as the knees drive down.
      return;
    }
    const tau = Math.min(t - LEAP.off, LEAP.fly), q = tau / LEAP.fly;
    // Straight-line ground track at constant speed (no easing: a body in the air keeps its way on).
    L.x = h.x + (L.tx - h.x) * q; L.y = h.y + (L.ty - h.y) * q;
    L.z = Math.max(0, PLINTH + LEAP.vz * tau - 0.5 * LEAP.g * tau * tau);
    this.leaderFeet();
    if (t >= LEAP.land) { L.z = 0; this.leaderFeet(); return; }
    // In the air the legs tuck up under him, then reach down for the ground, the leading foot first.
    const tuck = Math.sin(Math.PI * Math.min(1, q * 1.15)) * 170;
    const reach = Math.max(0, (q - 0.55) / 0.45);
    for (let i = 0; i < 2; i++) {
      const f = L.feet[i], lead = i === 0 ? 1 : -0.6;
      f.x = L.x + (i ? -sx : sx) + fx * 60 * lead * reach; f.y = L.y + (i ? -sy : sy) + fy * 60 * lead * reach;
      f.z = L.z + Math.max(0, tuck * (1 - reach) - (i === 0 ? 40 : 0) * reach);
    }
  };

  P.leaderWake = function (dt) {
    const L = this.leader;
    if (L.t > LEAP.at && !L.did) {
      L.did = 1;
      this.emit('lcrack', { x: L.x, y: L.y, z: PLINTH });
    }
    if (L.t >= LEAP.off && L.did === 1) {
      L.did = 2;
      this.emit('lleap', { x: L.x, y: L.y, z: PLINTH, tx: L.tx, ty: L.ty, T: LEAP.fly });
    }
    this.leaderWakePose(L.t);
    if (L.t >= LEAP.land && L.did === 2) {
      L.did = 3;
      this.leaderHurtAt(L.x, L.y, R.shove * 1.4, 30, 4, 'lstep', 700, 380, 120, 300, 'lland');
    }
    if (L.t >= L.T) { L.act = 'walk'; L.t = 0; L.walkT = 0; L.swing = -1; L.next = 1.2; }
  };

  // ---- thrown by a Yaraskyeet ----
  // The howl (src/sim.js fireHowl) asks: is he in the cone? There is no cooldown: every howl that catches
  // him throws him (in the air he is out of reach until he lands).
  P.leaderYeet = function (p, x1, y1, ux, uy) {
    if (!this.leaderOn() || this.guest) return false;
    const L = this.leader;
    if (!L || L.act === 'dormant' || L.act === 'wake' || (L.act === 'yeeted' && L.t < YEET.fly)) return false;
    const h = RH.hypot(ux, uy);
    if (h < 0.2) return false;
    const hx = ux / h, hy = uy / h, rx = L.x - x1, ry = L.y - y1, along = rx * hx + ry * hy;
    if (along < 0 || along > YEET.reach || Math.abs(-rx * hy + ry * hx) > YEET.wide) return false;
    // Away along the howl, kept inside the base; too short a throw goes to the far side instead.
    const hw = this.arena.w / 2 - 700, hh = this.arena.h / 2 - 700;
    let tx = RH.clamp(L.x + hx * YEET.dist, -hw, hw), ty = RH.clamp(L.y + hy * YEET.dist, -hh, hh);
    if (RH.hypot(tx - L.x, ty - L.y) < 1500) { tx = RH.clamp(-L.x, -hw, hw); ty = RH.clamp(-L.y, -hh, hh); }
    if (L.beam) { L.beam = null; this.emit('lbeamoff', { x: L.x, y: L.y, z: 0 }); }
    L.act = 'yeeted'; L.t = 0; L.T = YEET.T; L.did = 0; L.n++; L.carry = ''; L.swing = -1; L.z = 0;
    L.fx0 = L.x; L.fy0 = L.y; L.tx = tx; L.ty = ty; L.tz = 0;
    this.leaderClock(() => {
      this.emit('lyeet', { x: L.x, y: L.y, z: 1500, tx, ty, from: p.id, T: YEET.fly });
      this.emit('lact', { x: L.x, y: L.y, z: 0, act: 'yeeted', tx, ty, T: L.T, n: L.n });
    });
    return true;
  };
  // Where he is at time t of the throw (a pure function: a guest replays it).
  P.leaderYeetPose = function (t) {
    const L = this.leader, k = Math.min(1, t / YEET.fly);
    L.x = L.fx0 + (L.tx - L.fx0) * k; L.y = L.fy0 + (L.ty - L.fy0) * k;
    L.z = YEET.h * 4 * k * (1 - k);
    this.leaderFeet();
  };
  P.leaderYeeted = function () {
    const L = this.leader;
    this.leaderYeetPose(L.t);
    if (L.t >= YEET.fly && !L.did) {
      L.did = 1;
      this.leaderHurtAt(L.x, L.y, R.shove * 1.3, 45, 5, 'lyeet', 800, 420, 300, 300, 'lland');
    }
  };

  // Walking: one foot at a time swings forward and lands; each landing crushes and throws.
  P.leaderWalk = function (dt, tgt) {
    const L = this.leader;
    L.walkT += dt;
    L.next -= dt;
    // Far behind his prey he puts his back into it: longer, quicker strides.
    const fast = (1 + 0.35 * L.heat) * (1 + 0.3 * (L.rush || 0));
    // Turn toward the target (or a roam point) as he goes.
    let gx = L.tx, gy = L.ty;
    if (tgt) { gx = tgt.x; gy = tgt.y; }
    const want = Math.atan2(gy - L.y, gx - L.x);
    const d = RH.hypot(gx - L.x, gy - L.y);
    L.wander -= dt;
    if (L.swing < 0) {
      if (L.next <= 0 && tgt && d < 1700) { this.leaderDecide(tgt, true); return; }
      // On the long walks over, now and then stop for a beat.
      if (L.wander <= 0) { L.wander = 2.5 + this.rand() * 3.5; if (this.rand() < 0.45 && this.leaderBeatPick(tgt)) return; }
      if (d < 300) { L.next = Math.min(L.next, 0); this.leaderDecide(tgt, true); return; }
      // Start a step: the trailing foot (the one further back) moves.
      L.yaw += RH.clamp(RH.wrapAngle(want - L.yaw), -0.5, 0.5);
      const f0 = L.feet[0], f1 = L.feet[1];
      const fx = Math.cos(L.yaw), fy = Math.sin(L.yaw);
      const back0 = (f0.x - L.x) * fx + (f0.y - L.y) * fy, back1 = (f1.x - L.x) * fx + (f1.y - L.y) * fy;
      L.swing = back0 <= back1 ? 0 : 1;
      const side = L.swing === 0 ? 1 : -1;
      L.rush = tgt ? RH.clamp((d - 1800) / 2600, 0, 1) : 0;
      const stride = Math.min(STRIDE * (1 + 0.22 * L.rush), Math.max(200, d - 200));
      const nx = L.x + fx * stride * 0.5 - Math.sin(L.yaw) * FOOT_SIDE * side;
      const ny = L.y + fy * stride * 0.5 + Math.cos(L.yaw) * FOOT_SIDE * side;
      const hw = this.arena.w / 2 - 150, hh = this.arena.h / 2 - 150;
      const foot = L.feet[L.swing];
      L.fx0 = foot.x; L.fy0 = foot.y;
      L.fx1 = RH.clamp(nx, -hw, hw); L.fy1 = RH.clamp(ny, -hh, hh);
      L.st = 0;
      this.emit('llift', { x: foot.x, y: foot.y, z: 0, foot: L.swing });
    }
    L.st += dt * fast / STEP_T;
    const u = Math.min(1, L.st), foot = L.feet[L.swing], other = L.feet[1 - L.swing];
    const e = u * u * (3 - 2 * u);
    foot.x = L.fx0 + (L.fx1 - L.fx0) * e; foot.y = L.fy0 + (L.fy1 - L.fy0) * e;
    // The boot is picked up quickly and set down with care.
    foot.z = Math.sin(Math.PI * Math.pow(u, 0.86)) * FOOT_LIFT;
    // The body rides over the feet.
    L.x = (foot.x + other.x) / 2; L.y = (foot.y + other.y) / 2;
    if (u >= 1) {
      foot.z = 0;
      const k = 0.85 + 0.3 * L.heat;
      this.leaderHurtAt(foot.x, foot.y, R.step, Math.round(80 * k), 40, 'lstep', 520, 240, 420, 260, null);
      this.leaderHurtAt(foot.x, foot.y, R.shove, 6, 2, 'lstep', 420, 200, 30, 120, null);
      this.emit('lstep', { x: foot.x, y: foot.y, z: 0, foot: L.swing, k });
      L.swing = -1;
      // Once in a long while he catches a toe and has to stagger to keep his feet.
      if (this.rand() < 0.02 && !(L.icool.stumble > this.time) && this.time >= L.iAt) this.leaderBeatStart('stumble', null);
    }
  };

  // What next: walk closer, or one of his blows (each with its own cooldown and wind-up).
  // force: this blow, whatever the dice say (a second one straight after the first).
  P.leaderDecide = function (tgt, fromWalk, force) {
    const L = this.leader;
    if (!tgt) tgt = this.leaderPick();
    const finish = () => {
      if (this.rand() < 0.3 + 0.15 * L.heat && this.leaderBeatPick(tgt)) return;
      L.act = 'walk'; L.t = 0; L.T = 0; L.swing = -1; L.next = (2.8 - 1.8 * L.heat + this.rand() * 1.5) * this.bossLv('leader').rest;
    };
    if (!tgt) { L.tx = this.rand() * 4000 - 2000; L.ty = this.rand() * 2400 - 1200; finish(); return; }
    // Only finish a stride before acting.
    if (L.swing >= 0) return;
    const d = RH.hypot(tgt.x - L.x, tgt.y - L.y), heat = L.heat;
    const ready = (a) => heat >= NEED[a] && !(L.cool[a] > this.time);
    const opts = [];
    if (d < 1500 && ready('stomp')) opts.push(['stomp', 4]);
    if (d < 1250 && d > 200 && ready('swipe')) opts.push(['swipe', 3]);
    if (d > 900 && d < 7000 && ready('throw')) opts.push(['throw', 3]);
    if (d < 2600 && ready('roar')) opts.push(['roar', 1.5]);
    if (d > 700 && d < 6000 && ready('bombs')) opts.push(['bombs', 2.5]);
    if (d > 500 && d < 4500 && ready('beam')) opts.push(['beam', 2.5]);
    if (d < 2600 && ready('quake')) opts.push(['quake', 3]);
    if (d > 600 && d < 3800 && ready('fissure')) opts.push(['fissure', 3]);
    if (this.leaderMoveOpts) this.leaderMoveOpts(opts, tgt, d, ready);
    if (force) { opts.length = 0; opts.push([force, 1]); }
    if (!opts.length || (!force && fromWalk === undefined && d > 1700 && this.rand() < 0.5)) { finish(); return; }
    let sum = 0;
    for (const o of opts) sum += o[1];
    let r = this.rand() * sum, act = opts[0][0];
    for (const o of opts) { r -= o[1]; if (r <= 0) { act = o[0]; break; } }
    L.yaw = Math.atan2(tgt.y - L.y, tgt.x - L.x);
    const other = -L.side;
    this.leaderStart(act, tgt.x, tgt.y, tgt.z);
    // The second of two comes from the other side.
    if (force) L.side = other;
    if (this.leaderMoveStart) this.leaderMoveStart(act, tgt);
    if (act === 'stomp') {
      // Aim where they will be, then plant the boot there after the wind-up.
      const lead = 0.7 * this.bossLv('leader').lead;
      let sx = tgt.x + (tgt.vx || 0) * lead, sy = tgt.y + (tgt.vy || 0) * lead;
      const dd = RH.hypot(sx - L.x, sy - L.y), reach = 900;
      if (dd > reach) { sx = L.x + (sx - L.x) / dd * reach; sy = L.y + (sy - L.y) / dd * reach; }
      L.tx = sx; L.ty = sy;
      L.sf = L.side > 0 ? 0 : 1;
      L.swing = L.sf; L.fx0 = L.feet[L.sf].x; L.fy0 = L.feet[L.sf].y;
      this.emit('lwarn', { x: sx, y: sy, z: 0, r: R.stomp, t: 1.45, kind: 'stomp' });
    }
    if (act === 'swipe') this.emit('lwarn', { x: L.x, y: L.y, z: 0, r: R.swipe, t: 1.1, kind: 'swipe', a: L.yaw });
    if (act === 'beam') this.emit('lbeamwarn', { x: L.x, y: L.y, z: 1700, id: tgt.id });
    if (act === 'roar') this.emit('lroarwarn', { x: L.x, y: L.y, z: 1700 });
    if (act === 'throw') L.carry = this.rand() < 0.6 ? 'jet' : 'tank';
    if (act === 'quake') this.emit('lquakewarn', { x: L.x, y: L.y, z: 0, r: QUAKE.reach * this.bossLv('leader').reach });
  };

  // Quake: crouch, a hop that should not be possible for a 40 m statue, and three shockwaves.
  P.leaderQuake = function () {
    const L = this.leader;
    if (L.t < QUAKE.load) { L.z = 0; L.swing = -1; return; }
    const tau = L.t - QUAKE.load;
    if (tau < QUAKE.fly) {
      if (!(L.did & 1)) { L.did |= 1; this.emit('lleap', { x: L.x, y: L.y, z: 0, small: 1 }); }
      L.z = Math.max(0, QUAKE.vz * tau - 0.5 * QUAKE.g * tau * tau);
      const tuck = Math.sin(Math.PI * tau / QUAKE.fly) * 90;
      L.feet[0].z = L.feet[1].z = L.z + tuck;
      L.swing = 0;
      return;
    }
    L.z = 0; L.feet[0].z = L.feet[1].z = 0; L.swing = -1;
    if (!(L.did & 2)) {
      L.did |= 2;
      this.leaderHurtAt(L.x, L.y, 420, 70, 20, 'lquake', 900, 480, 500, 300, null);
      const B = this.bossLv('leader');
      for (let i = 0; i < B.quakes; i++) L.quakes.push({ x: L.x, y: L.y, t: -i * QUAKE.gap, hit: 0 });
      this.emit('lquake', { x: L.x, y: L.y, z: 0, n: B.quakes, gap: QUAKE.gap, speed: QUAKE.speed, reach: QUAKE.reach * B.reach });
    }
  };

  // The shockwave fronts: a ring racing out over the ground. Only feet on the ground are caught.
  P.stepQuakes = function (dt) {
    const L = this.leader;
    if (!L.quakes.length) return;
    const reach = QUAKE.reach * this.bossLv('leader').reach;
    for (let i = L.quakes.length - 1; i >= 0; i--) {
      const q = L.quakes[i], r0 = Math.max(0, q.t * QUAKE.speed);
      q.t += dt;
      const r1 = q.t * QUAKE.speed;
      if (r1 > reach + QUAKE.band) { L.quakes.splice(i, 1); continue; }
      if (r1 <= 0 || this.guest) continue;
      for (const p of this.players) {
        if (!p.alive || (q.hit & (1 << p.id))) continue;
        // In the air (a jump, a jet), or up on a roof or a container: it passes underneath.
        if (!p.ground || p.z > 40) continue;
        const dx = p.x - q.x, dy = p.y - q.y, d = RH.hypot(dx, dy);
        if (d < r0 - QUAKE.band || d > r1 + QUAKE.band) continue;
        q.hit |= 1 << p.id;
        const k = 1 - 0.5 * d / reach;
        if (this.shielded && this.shielded(p)) { const v = this.vehicles[p.veh]; if (v) this.damageVehicle(v, Math.round(90 * k), -1, 'lquake'); continue; }
        this.hazardHit(p, this.leaderDmg(18 * k), 'lquake', dx || 1, dy, 520 * k, 420);
      }
      if (this.vehicles) for (const v of this.vehicles) {
        if (!v.alive || v.driver >= 0 || !v.ground) continue;
        const d = RH.hypot(v.x - q.x, v.y - q.y);
        if (d >= r0 - QUAKE.band && d <= r1 + QUAKE.band && this.rand() < 0.5) this.damageVehicle(v, 40, -1, 'lquake', true);
      }
    }
  };

  // Fissure: the right fist goes up, comes down into the ground, and the ground splits toward them.
  P.leaderFissure = function (dt, tgt) {
    const L = this.leader;
    if (L.t >= FISSURE.at && !L.did) {
      L.did = 1;
      const p = tgt || this.players[L.target];
      const fx = Math.cos(L.yaw), fy = Math.sin(L.yaw);
      const x0 = L.x + fx * 520, y0 = L.y + fy * 520;
      let gx = p ? p.x + (p.vx || 0) * 0.5 : L.x + fx * 2400, gy = p ? p.y + (p.vy || 0) * 0.5 : L.y + fy * 2400;
      let dx = gx - x0, dy = gy - y0, d = RH.hypot(dx, dy);
      if (d < 1) { dx = fx; dy = fy; d = 1; }
      const len = RH.clamp(d + 500, FISSURE.min, FISSURE.max * this.bossLv('leader').crack);
      const hw = this.arena.w / 2 - 60, hh = this.arena.h / 2 - 60;
      const ux = dx / d, uy = dy / d;
      // Stop it at the edge of the base.
      let L2 = len;
      for (let s = 0; s < len; s += 50) { const x = x0 + ux * s, y = y0 + uy * s; if (Math.abs(x) > hw || Math.abs(y) > hh) { L2 = s; break; } }
      L.fis = { x0, y0, ux, uy, len: Math.max(300, L2), t: 0, hit: 0, crate: 0 };
      this.emit('lfissure', { x: x0, y: y0, z: 0, ux, uy, len: L.fis.len, delay: FISSURE.delay, speed: FISSURE.speed, w: FISSURE.width });
    }
  };
  P.stepFissure = function (dt) {
    const L = this.leader, f = L.fis;
    const a = (f.t - FISSURE.delay) * FISSURE.speed;
    f.t += dt;
    const b = (f.t - FISSURE.delay) * FISSURE.speed;
    if (a > f.len + 200) { L.fis = null; return; }
    if (b <= 0 || this.guest) return;
    for (const p of this.players) {
      if (!p.alive || (f.hit & (1 << p.id)) || p.z > 120) continue;
      const rx = p.x - f.x0, ry = p.y - f.y0, along = rx * f.ux + ry * f.uy, side = -rx * f.uy + ry * f.ux;
      if (along < a - 40 || along > b + 40 || along > f.len + 40 || along < -40 || Math.abs(side) > FISSURE.width) continue;
      f.hit |= 1 << p.id;
      const sx = -f.uy * Math.sign(side || 1), sy = f.ux * Math.sign(side || 1);
      if (this.shielded && this.shielded(p)) { const v = this.vehicles[p.veh]; if (v) this.damageVehicle(v, 180, -1, 'lfissure'); continue; }
      // Thrown up and to the side, out of the crack.
      this.hazardHit(p, this.leaderDmg(34), 'lfissure', sx, sy, 380, 640);
    }
    for (const o of this.crates.concat(this.barrels)) {
      if (o.dead) continue;
      const rx = o.x - f.x0, ry = o.y - f.y0, along = rx * f.ux + ry * f.uy, side = -rx * f.uy + ry * f.ux;
      if (along >= a && along <= b && Math.abs(side) < FISSURE.width + 20) this.damageProp(o, 100, 0);
    }
    if (this.vehicles) for (const v of this.vehicles) {
      if (!v.alive || v.driver >= 0 || !v.ground) continue;
      const rx = v.x - f.x0, ry = v.y - f.y0, along = rx * f.ux + ry * f.uy, side = -rx * f.uy + ry * f.ux;
      if (along >= a && along < b && Math.abs(side) < FISSURE.width + 60) this.damageVehicle(v, 220, -1, 'lfissure', true);
    }
  };

  // Stomp: the boot goes up over the red ring, then slams down.
  P.leaderStomp = function (dt) {
    const L = this.leader, f = L.feet[L.sf || 0];
    const up = 1.45;
    if (L.t < up) {
      const u = L.t / up, e = u * u * (3 - 2 * u);
      f.x = L.fx0 + (L.tx - L.fx0) * e; f.y = L.fy0 + (L.ty - L.fy0) * e;
      f.z = Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.5) * 900;
    } else if (L.t < up + 0.18) {
      f.x = L.tx; f.y = L.ty; f.z = 900 * (1 - (L.t - up) / 0.18);
    } else if (!L.did) {
      L.did = 1;
      f.x = L.tx; f.y = L.ty; f.z = 0;
      this.leaderHurtAt(f.x, f.y, R.stomp, Math.round(95 + 30 * L.heat), 30, 'lstomp', 900, 520, 650, 300, 'lstomp');
      this.leaderHurtAt(f.x, f.y, 1100, 4, 0, 'lstomp', 380, 180, 0, 80, null);
      // Lean onto the boot: the body comes halfway over.
      L.x = (L.feet[0].x + L.feet[1].x) / 2; L.y = (L.feet[0].y + L.feet[1].y) / 2;
    }
    if (L.t >= L.T) L.swing = -1;
  };

  // Backhand: a sweep of the arm across the ground in front of him.
  P.leaderSwipe = function () {
    const L = this.leader;
    if (L.t > 1.1 && L.t < 1.55) {
      const u = (L.t - 1.1) / 0.45, arc = 1.15;
      const sd = L.side < 0 ? -1 : 1;
      const a = L.yaw - sd * arc + 2 * sd * arc * u; // right hand sweeps from his right to his left, the left hand back
      const hx = L.x + Math.cos(a) * 760, hy = L.y + Math.sin(a) * 760;
      L.hx = hx; L.hy = hy;
      for (const p of this.players) {
        if (!p.alive || p.z > 500 || (L.swiped & (1 << p.id))) continue;
        const dx = p.x - L.x, dy = p.y - L.y, d = RH.hypot(dx, dy);
        if (d < R.swipeIn || d > R.swipe) continue;
        const pa = Math.atan2(dy, dx), off = RH.wrapAngle(pa - a);
        if (Math.abs(off) > 0.22) continue;
        L.swiped |= 1 << p.id;
        const tx = -Math.sin(a) * sd, ty = Math.cos(a) * sd; // along the sweep
        if (this.shielded && this.shielded(p)) { const v = this.vehicles[p.veh]; if (v) { this.damageVehicle(v, 520, -1, 'lswipe'); v.vx = (v.vx || 0) + tx * 600; v.vy = (v.vy || 0) + ty * 600; } }
        else this.hazardHit(p, this.leaderDmg(45 + 15 * L.heat), 'lswipe', tx * 1.4 + dx / d * 0.4, ty * 1.4 + dy / d * 0.4, 1250, 560);
        this.emit('lswat', { x: p.x, y: p.y, z: 40, id: p.id });
      }
      if (this.vehicles) for (const v of this.vehicles) {
        if (!v.alive || v.z > 500 || v.driver >= 0) continue;
        const d = RH.hypot(v.x - L.x, v.y - L.y), off = RH.wrapAngle(Math.atan2(v.y - L.y, v.x - L.x) - a);
        if (d > R.swipeIn && d < R.swipe && Math.abs(off) < 0.12) this.damageVehicle(v, 200, -1, 'lswipe', true);
      }
      for (const o of this.crates.concat(this.barrels)) {
        if (o.dead) continue;
        const d = RH.hypot(o.x - L.x, o.y - L.y), off = RH.wrapAngle(Math.atan2(o.y - L.y, o.x - L.x) - a);
        if (d < R.swipe && Math.abs(off) < 0.15) this.damageProp(o, 100, 0);
      }
    } else if (L.t <= 1.1) L.swiped = 0;
    if (L.t > 1.1 && !L.did) { L.did = 1; this.emit('lswipe', { x: L.x, y: L.y, z: 300, a: L.yaw }); }
  };

  // Where his right hand is, roughly, high over his shoulder.
  P.leaderHand = function (up) {
    const L = this.leader, rx = Math.sin(L.yaw) * 0.3 * S, ry = -Math.cos(L.yaw) * 0.3 * S;
    return [L.x + rx + Math.cos(L.yaw) * 80, L.y + ry + Math.sin(L.yaw) * 80, L.z + (up ? 2.05 : 1.5) * S];
  };

  // Launch a thrown thing on a ballistic arc to land at (gx, gy) after T seconds.
  P.leaderLob = function (type, sx, sy, sz, gx, gy, T, spin) {
    const L = this.leader;
    const o = { id: L.tid++, type, x: sx, y: sy, z: sz, sx, sy, sz, gx, gy, t: 0, T, vx: (gx - sx) / T, vy: (gy - sy) / T, vz: (0 - sz + 0.5 * G * T * T) / T, spin: spin || 0 };
    L.thrown.push(o);
    this.emit('llob', { x: sx, y: sy, z: sz, type, gx, gy, T, oid: o.id });
    return o;
  };

  P.stepThrown = function (dt) {
    const L = this.leader;
    for (let i = L.thrown.length - 1; i >= 0; i--) {
      const o = L.thrown[i];
      o.t += dt;
      const t = Math.min(o.t, o.T);
      o.x = o.sx + o.vx * t; o.y = o.sy + o.vy * t; o.z = o.sz + o.vz * t - 0.5 * G * t * t;
      if (o.t >= o.T) {
        L.thrown.splice(i, 1);
        if (this.guest) continue;
        if (this.leaderLands && this.leaderLands(o)) { /* a kind of its own */ }
        else if (o.type === 'bomb') this.leaderHurtAt(o.gx, o.gy, R.bomb, 75, 15, 'lbomb', 700, 380, 520, 400, 'lboom');
        else this.leaderHurtAt(o.gx, o.gy, R.throw, 110, 25, 'lthrow', 900, 460, 800, 450, 'limpact');
        this.emit('lland2', { x: o.gx, y: o.gy, z: 0, type: o.type, oid: o.id });
      }
    }
  };

  // Throw: bend down, come up with a jet or a tank over his head, hurl it at them.
  P.leaderThrow = function (dt, tgt) {
    const L = this.leader;
    if (L.t > 0.9 && L.did === 0) { L.did = 1; this.emit('lgrab', { x: L.x, y: L.y, z: 0, type: L.carry }); }
    if (L.t > 2.3 && L.did === 1) {
      L.did = 2;
      const h = this.leaderHand(true);
      const p = tgt || this.players[L.target];
      let gx = L.tx, gy = L.ty;
      if (p) {
        const d = RH.hypot(p.x - h[0], p.y - h[1]), T = RH.clamp(1.6 + d / 3500, 1.6, 3.4);
        // Lead them a little, not perfectly.
        const lead = 0.6 * this.bossLv('leader').lead;
        gx = p.x + (p.vx || 0) * T * lead; gy = p.y + (p.vy || 0) * T * lead;
        this.leaderLob(L.carry || 'jet', h[0], h[1], h[2], gx, gy, T, (this.rand() - 0.5) * 6);
        this.emit('lwarn', { x: gx, y: gy, z: 0, r: R.throw, t: T, kind: 'throw' });
      }
      L.carry = '';
    }
  };

  // Bombs: a hand into the greatcoat, then an underarm lob of a stick of bombs.
  P.leaderBombs = function () {
    const L = this.leader;
    if (L.t > 1.4 && !L.did) {
      L.did = 1;
      const h = this.leaderHand(false);
      const B = this.bossLv('leader'), n = B.bombs + Math.round(L.heat * B.more), lead = 1.2 * B.lead;
      for (const p of this.players) {
        if (!p.alive) continue;
        for (let i = 0; i < (p.id === L.target ? n : B.others); i++) {
          const a = this.rand() * Math.PI * 2, r = i === 0 ? 0 : 200 + this.rand() * 520;
          const gx = p.x + Math.cos(a) * r + (p.vx || 0) * lead, gy = p.y + Math.sin(a) * r + (p.vy || 0) * lead;
          const T = 1.9 + this.rand() * 0.9 + RH.hypot(gx - h[0], gy - h[1]) / 9000;
          this.leaderLob('bomb', h[0], h[1], h[2], gx, gy, T, (this.rand() - 0.5) * 8);
          this.emit('lwarn', { x: gx, y: gy, z: 0, r: R.bomb, t: T, kind: 'bomb' });
        }
      }
    }
  };

  // The gaze: the eyes charge, then a red beam scorches a line that chases its target.
  P.leaderBeamAct = function (dt, tgt) {
    const L = this.leader;
    if (L.t > 1.2 && !L.beam && L.t < L.T - 0.2) {
      const p = tgt || this.players[L.target];
      const bx = p ? L.x + (p.x - L.x) * 0.45 : L.x + Math.cos(L.yaw) * 1200, by = p ? L.y + (p.y - L.y) * 0.45 : L.y + Math.sin(L.yaw) * 1200;
      L.beam = { x: bx, y: by, on: 1 };
      this.emit('lbeam', { x: bx, y: by, z: 0 });
    }
    if (L.beam && L.t >= L.T - 0.2) { L.beam = null; this.emit('lbeamoff', { x: L.x, y: L.y, z: 0 }); }
  };
  P.stepBeam = function (dt, tgt) {
    const L = this.leader, b = L.beam;
    if (!b) return;
    if (this.guest) return;
    // Slower than a running person, so it can be outrun, but it never gives up.
    if (tgt) {
      const dx = tgt.x - b.x, dy = tgt.y - b.y, d = RH.hypot(dx, dy), sp = (250 + 60 * L.heat) * this.bossLv('leader').beam;
      if (d > 1) { const s = Math.min(d, sp * dt); b.x += dx / d * s; b.y += dy / d * s; }
    }
    b.tick = (b.tick || 0) + dt;
    if (b.tick >= 0.1) {
      b.tick -= 0.1;
      for (const p of this.players) {
        if (!p.alive || p.z > 260) continue;
        const d = RH.hypot(p.x - b.x, p.y - b.y);
        if (d > R.beam) continue;
        if (this.shielded && this.shielded(p)) { const v = this.vehicles[p.veh]; if (v) this.damageVehicle(v, 32, -1, 'lbeam', true); }
        else this.hazardHit(p, this.leaderDmg(6), 'lbeam', p.x - b.x || 1, p.y - b.y, 60, 0);
      }
      if (this.vehicles) for (const v of this.vehicles) if (v.alive && v.driver < 0 && v.z < 260 && RH.hypot(v.x - b.x, v.y - b.y) < R.beam + 60) this.damageVehicle(v, 30, -1, 'lbeam', true);
      for (const o of this.crates.concat(this.barrels)) if (!o.dead && RH.hypot(o.x - b.x, o.y - b.y) < R.beam) this.damageProp(o, 30, 0);
    }
  };

  // Roar: head back, arms wide, then a shockwave that throws everyone back and rattles jets.
  P.leaderRoar = function () {
    const L = this.leader;
    if (L.t > 1.0 && !L.did) {
      L.did = 1;
      const reach = 2600 * this.bossLv('leader').roar;
      this.emit('lroar', { x: L.x, y: L.y, z: 1700, r: reach });
      for (const p of this.players) {
        if (!p.alive) continue;
        const dx = p.x - L.x, dy = p.y - L.y, d = RH.hypot(dx, dy);
        if (d > reach) continue;
        const k = 1 - d / reach;
        if (this.shielded && this.shielded(p)) {
          const v = this.vehicles[p.veh];
          if (v) { this.damageVehicle(v, Math.round(140 * k), -1, 'lroar'); v.vx = (v.vx || 0) + dx / (d || 1) * 900 * k; v.vy = (v.vy || 0) + dy / (d || 1) * 900 * k; if (v.kind === 'jet') v.vz = (v.vz || 0) + 300 * k; }
        } else this.hazardHit(p, this.leaderDmg(4 + 22 * k), 'lroar', dx || 1, dy, 1300 * k, 420 * k);
      }
      if (this.vehicles) for (const v of this.vehicles) {
        if (!v.alive || v.driver >= 0 || v.kind === 'jet') continue;
        const d = RH.hypot(v.x - L.x, v.y - L.y);
        if (d < 1400) this.damageVehicle(v, Math.round(160 * (1 - d / 1400)), -1, 'lroar', true);
      }
    }
  };

  // A jet that comes close is plucked out of the air: the pilot ejects, the jet gets thrown.
  P.leaderCatchJets = function () {
    const L = this.leader;
    if (!this.vehicles || L.cool.snatch > this.time || L.swing >= 0 || this.guest) return;
    const head = [L.x, L.y, L.z + 1.7 * S];
    for (const v of this.vehicles) {
      if (!v.alive || v.ground) continue;
      if (v.kind !== 'jet' && v.kind !== 'drone' && !(v.kind === 'mgx' && v.z > 500)) continue;
      const d = Math.hypot(v.x - head[0], v.y - head[1], v.z - head[2]);
      if (d > (v.kind === 'jet' ? 1250 : 700)) continue;
      // Caught.
      const pilot = v.driver >= 0 ? this.players[v.driver] : null;
      if ((v.kind === 'jet' || v.kind === 'mgx') && pilot) this.exitVehicle(pilot);
      this.emit('lcatch', { x: v.x, y: v.y, z: v.z, kind: v.kind, vid: v.id, id: pilot ? pilot.id : -1 });
      this.damageVehicle(v, 99999, -1, 'lsnatch', true);
      L.yaw = Math.atan2(v.y - L.y, v.x - L.x);
      this.leaderStart('snatch', v.x, v.y, v.z);
      L.carry = v.kind === 'jet' ? 'jet' : '';
      L.swing = -1;
      return;
    }
  };
  P.leaderSnatch = function (dt, tgt) {
    const L = this.leader;
    if (L.t > 1.6 && !L.did) {
      L.did = 1;
      if (L.carry && tgt) {
        const h = this.leaderHand(true);
        const d = RH.hypot(tgt.x - h[0], tgt.y - h[1]), T = RH.clamp(1.5 + d / 3500, 1.5, 3.2);
        const gx = tgt.x + (tgt.vx || 0) * T * 0.5, gy = tgt.y + (tgt.vy || 0) * T * 0.5;
        this.leaderLob('jet', h[0], h[1], h[2], gx, gy, T, 4);
        this.emit('lwarn', { x: gx, y: gy, z: 0, r: R.throw, t: T, kind: 'throw' });
      }
      L.carry = '';
    }
  };

  // ---- beats between the blows ----
  // Pick one: weighted by his mood, skipping any on cooldown and the last three he did; some only
  // make sense with something to react to (a jet going past, a crate at his feet, a bang behind him).
  P.leaderBeatPick = function (tgt) {
    const L = this.leader;
    if (L.swing >= 0 || L.z > 1 || this.time < L.iAt || L.thrown.length > 2) return false;
    const heat = L.heat, opts = [];
    const add = (a, ctx, k) => {
      if (L.icool[a] > this.time || L.mem.indexOf(a) >= 0) return;
      opts.push([a, (IW[a][0] + (IW[a][1] - IW[a][0]) * heat) * (k || 1), ctx]);
    };
    const n = L.noise;
    if (n && this.time - n.t < 2.5) {
      const off = Math.abs(RH.wrapAngle(Math.atan2(n.y - L.y, n.x - L.x) - L.yaw));
      if (off > 1.1 && RH.hypot(n.x - L.x, n.y - L.y) > 400) add('spin', n);
    }
    if (this.vehicles) {
      let fly = null, fd = 3400;
      const hz = L.z + 1.7 * S;
      for (const v of this.vehicles) {
        if (!v.alive || v.ground || (v.kind !== 'jet' && v.kind !== 'drone' && !(v.kind === 'mgx' && v.z > 500))) continue;
        const d = Math.hypot(v.x - L.x, v.y - L.y, v.z - hz);
        if (d < fd && d > (v.kind === 'jet' ? 1250 : 700)) { fd = d; fly = v; }
      }
      if (fly) add('swat', fly);
    }
    {
      let best = null, bd = 950;
      const near = (o, isVeh) => {
        const d = RH.hypot(o.x - L.x, o.y - L.y);
        if (d > 330 && d < bd) { bd = d; best = { x: o.x, y: o.y, veh: isVeh ? o.id : -1 }; }
      };
      for (const o of this.crates.concat(this.barrels)) if (!o.dead) near(o, false);
      if (this.vehicles) for (const v of this.vehicles) if (v.alive && v.driver < 0 && (v.ground || v.z < 40) && v.kind !== 'jet') near(v, true);
      if (best) add('kick', best);
    }
    if (tgt) { add('point', tgt); add('peer', tgt); add('taunt', tgt); add('laugh', tgt); }
    if (this.leaderBeatOpts) this.leaderBeatOpts(add, tgt);
    add('scan'); add('salute'); add('pound'); add('feint'); add('pose');
    if (!opts.length) return false;
    let sum = 0;
    for (const o of opts) sum += o[1];
    let r = this.rand() * sum, pick = opts[0];
    for (const o of opts) { r -= o[1]; if (r <= 0) { pick = o; break; } }
    this.leaderBeatStart(pick[0], pick[2]);
    return true;
  };

  P.leaderBeatStart = function (act, ctx) {
    const L = this.leader;
    if (L.beam) { L.beam = null; this.emit('lbeamoff', { x: L.x, y: L.y, z: 0 }); }
    L.act = act; L.t = 0; L.did = 0; L.n++;
    L.T = IDUR[act] * (act === 'spin' || act === 'stumble' ? 1 : 0.85 + 0.3 * this.rand());
    L.v = Math.floor(this.rand() * 3); L.side = this.rand() < 0.5 ? 1 : -1;
    L.icool[act] = this.time + ICOOL[act] * (1.1 - 0.4 * L.heat);
    L.mem.push(act); if (L.mem.length > 3) L.mem.shift();
    L.iAt = this.time + L.T + 4.5 - 2.5 * L.heat;
    L.tx = ctx ? ctx.x : L.x + Math.cos(L.yaw) * 1500; L.ty = ctx ? ctx.y : L.y + Math.sin(L.yaw) * 1500; L.tz = ctx && ctx.z ? ctx.z : 0;
    L.vid = ctx && ctx.veh !== undefined ? ctx.veh : act === 'swat' && ctx ? ctx.id : -1;
    L.y0 = L.yaw;
    const fx = Math.cos(L.yaw), fy = Math.sin(L.yaw);
    if (act === 'spin') L.y1 = Math.atan2(L.ty - L.y, L.tx - L.x);
    if (act === 'kick') {
      // Face it, and kick with the foot nearer to it.
      L.yaw = L.y0 = L.y1 = Math.atan2(L.ty - L.y, L.tx - L.x);
      const d0 = RH.hypot(L.feet[0].x - L.tx, L.feet[0].y - L.ty), d1 = RH.hypot(L.feet[1].x - L.tx, L.feet[1].y - L.ty);
      L.sf = d0 <= d1 ? 0 : 1;
      const f = L.feet[L.sf];
      L.fx0 = f.x; L.fy0 = f.y;
      const dd = RH.hypot(L.tx - f.x, L.ty - f.y), reach = Math.min(dd, 620);
      L.fx1 = f.x + (L.tx - f.x) / (dd || 1) * reach; L.fy1 = f.y + (L.ty - f.y) / (dd || 1) * reach;
    }
    if (act === 'stumble') {
      // The trailing foot shoots out to catch him.
      const b0 = (L.feet[0].x - L.x) * fx + (L.feet[0].y - L.y) * fy, b1 = (L.feet[1].x - L.x) * fx + (L.feet[1].y - L.y) * fy;
      L.sf = b0 <= b1 ? 0 : 1;
      const f = L.feet[L.sf], side = L.sf === 0 ? 1 : -1, j = (this.rand() - 0.5) * 160;
      L.fx0 = f.x; L.fy0 = f.y;
      const hw = this.arena.w / 2 - 150, hh = this.arena.h / 2 - 150;
      L.fx1 = RH.clamp(L.x + fx * 360 - fy * (FOOT_SIDE * side + j), -hw, hw);
      L.fy1 = RH.clamp(L.y + fy * 360 + fx * (FOOT_SIDE * side + j), -hh, hh);
    }
    if (act === 'feint' && L.v === 0) { L.sf = L.side > 0 ? 0 : 1; }
    if (this.leaderBeatInit) this.leaderBeatInit(act, ctx);
    this.emit('lact', { x: L.x, y: L.y, z: 0, act, tx: L.tx, ty: L.ty, T: L.T, n: L.n, v: L.v });
  };

  // A footfall outside the walk: the same crush and shove.
  P.leaderPlant = function (foot, k) {
    const L = this.leader;
    foot.z = 0;
    this.leaderHurtAt(foot.x, foot.y, R.step, Math.round(80 * k), 40, 'lstep', 520, 240, 420, 260, null);
    this.leaderHurtAt(foot.x, foot.y, R.shove, 6, 2, 'lstep', 420, 200, 30, 120, null);
    this.emit('lstep', { x: foot.x, y: foot.y, z: 0, foot: L.feet.indexOf(foot), k });
  };

  P.leaderBeat = function (dt, tgt) {
    const L = this.leader, u = RH.clamp(L.t / L.T, 0, 1);
    const ease = (a, b) => { const q = RH.clamp((u - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); };
    const bit = (b) => { if (L.did & b) return false; L.did |= b; return true; };
    switch (L.act) {
      case 'spin': {
        // Swing round at the noise, re-planting one foot then the other.
        const e = ease(0.08, 0.85);
        L.yaw = L.y0 + RH.wrapAngle(L.y1 - L.y0) * e;
        if (!L.feetGoal) {
          const sx = -Math.sin(L.y1) * FOOT_SIDE, sy = Math.cos(L.y1) * FOOT_SIDE;
          L.feetGoal = [[L.x + sx, L.y + sy], [L.x - sx, L.y - sy]];
          L.feetFrom = L.feet.map((f) => [f.x, f.y]);
        }
        for (let i = 0; i < 2; i++) {
          const a = i === 0 ? 0.08 : 0.45, b = a + 0.4, q = RH.clamp((u - a) / (b - a), 0, 1), f = L.feet[i];
          if (q <= 0) continue;
          const s = q * q * (3 - 2 * q);
          f.x = L.feetFrom[i][0] + (L.feetGoal[i][0] - L.feetFrom[i][0]) * s; f.y = L.feetFrom[i][1] + (L.feetGoal[i][1] - L.feetFrom[i][1]) * s;
          f.z = Math.sin(Math.PI * q) * 170;
          L.swing = q < 1 ? i : -1;
          if (q >= 1 && bit(1 << i)) this.leaderPlant(f, 0.7);
        }
        break;
      }
      case 'kick': {
        // Draw the boot back, punt it, bring it home.
        const f = L.feet[L.sf];
        L.swing = u < 0.92 ? L.sf : -1;
        if (u < 0.4) { const e = ease(0, 0.4); f.x = L.fx0 - Math.cos(L.yaw) * 160 * e; f.y = L.fy0 - Math.sin(L.yaw) * 160 * e; f.z = 260 * e; }
        else if (u < 0.52) {
          const e = ease(0.4, 0.52), bx = L.fx0 - Math.cos(L.yaw) * 160, by = L.fy0 - Math.sin(L.yaw) * 160;
          f.x = bx + (L.fx1 - bx) * e; f.y = by + (L.fy1 - by) * e; f.z = 260 - 120 * e;
        } else {
          if (bit(1)) {
            this.emit('lkick', { x: L.fx1, y: L.fy1, z: 100, veh: L.vid });
            for (const o of this.crates.concat(this.barrels)) if (!o.dead && RH.hypot(o.x - L.fx1, o.y - L.fy1) < 300) this.damageProp(o, 100, 0);
            if (this.vehicles) for (const v of this.vehicles) {
              if (!v.alive || v.driver >= 0 || v.kind === 'jet' || RH.hypot(v.x - L.fx1, v.y - L.fy1) > 420) continue;
              this.damageVehicle(v, 160, -1, 'lstep', true);
              v.vx = (v.vx || 0) + Math.cos(L.yaw) * 1100; v.vy = (v.vy || 0) + Math.sin(L.yaw) * 1100;
            }
          }
          const e = ease(0.55, 0.92);
          f.x = L.fx1 + (L.fx0 - L.fx1) * e; f.y = L.fy1 + (L.fy0 - L.fy1) * e; f.z = 140 * (1 - e) + Math.sin(Math.PI * e) * 90;
          if (u >= 0.92 && bit(2)) this.leaderPlant(f, 0.6);
        }
        break;
      }
      case 'stumble': {
        const f = L.feet[L.sf], o = L.feet[1 - L.sf];
        if (u > 0.15) {
          const q = RH.clamp((u - 0.15) / 0.3, 0, 1), e = q * q * (3 - 2 * q);
          f.x = L.fx0 + (L.fx1 - L.fx0) * e; f.y = L.fy0 + (L.fy1 - L.fy0) * e; f.z = Math.sin(Math.PI * q) * 120;
          L.x = (f.x + o.x) / 2; L.y = (f.y + o.y) / 2;
          L.swing = q < 1 ? L.sf : -1;
          if (q >= 1 && bit(1)) this.leaderPlant(f, 1.1);
        }
        break;
      }
      case 'pound': {
        // A crouch, a hop that a 40 m statue should not be able to do, and the whole base jumps.
        let h = 0;
        if (u > 0.3 && u < 0.52) h = Math.sin(Math.PI * (u - 0.3) / 0.22) * 150;
        L.z = h; L.feet[0].z = L.feet[1].z = h;
        L.swing = h > 0 ? 0 : -1;
        if (u >= 0.52 && bit(1)) {
          L.z = 0;
          this.emit('lpound', { x: L.x, y: L.y, z: 0, r: 2400 });
          for (const f of L.feet) this.leaderPlant(f, 0.9);
        }
        break;
      }
      case 'feint':
        // v0: the boot comes up over nothing and goes down gently; v1/v2 are all arms and eyes.
        if (L.v === 0) {
          const f = L.feet[L.sf];
          f.z = u < 0.3 ? 480 * ease(0, 0.3) : u < 0.5 ? 480 : 480 * (1 - ease(0.5, 0.8));
          L.swing = f.z > 0 ? L.sf : -1;
          if (u >= 0.8 && bit(1)) f.z = 0;
        }
        if (u > 0.62 && bit(2)) this.emit('llaugh', { x: L.x, y: L.y, z: 1700, k: 0.6 });
        break;
      case 'taunt':
        // Beats his chest: five blows, alternate fists.
        for (let i = 0; i < 5; i++) if (u >= 0.2 + i * 0.13 && bit(1 << i)) this.emit('lbeat', { x: L.x, y: L.y, z: 1500, i });
        break;
      case 'laugh':
        if (u > 0.08 && bit(1)) this.emit('llaugh', { x: L.x, y: L.y, z: 1700, k: 1 });
        break;
      case 'swat': {
        // Keep the hand on it while it goes past.
        const v = this.vehicles && this.vehicles.find((q) => q.id === L.vid);
        if (v && v.alive && u < 0.55) { L.tx = v.x; L.ty = v.y; L.tz = v.z; }
        if (u > 0.5 && bit(1)) this.emit('lswish', { x: L.tx, y: L.ty, z: L.tz });
        break;
      }
      case 'point':
      case 'peer':
        if (tgt) { L.tx = tgt.x; L.ty = tgt.y; L.tz = tgt.z || 0; }
        break;
      default: if (this.leaderBeatMore) this.leaderBeatMore(u, ease, bit, tgt); break;
    }
    if (L.t >= L.T) {
      // Make sure both boots are down before anything else.
      for (const f of L.feet) f.z = 0;
      L.z = 0; L.swing = -1; L.feetGoal = null;
    }
  };

  // ---- a guest places him from his clock ----
  // The jumps are pure functions of it, so in the air he goes exactly where he went on the host.
  P.leaderReplay = function () {
    const L = this.leader;
    if (L.act === 'wake') this.leaderWakePose(L.t);
    if (L.act === 'yeeted' && L.fx0 !== undefined) this.leaderYeetPose(L.t);
    if (L.act === 'quake') {
      const tau = L.t - QUAKE.load;
      L.z = tau > 0 && tau < QUAKE.fly ? Math.max(0, QUAKE.vz * tau - 0.5 * QUAKE.g * tau * tau) : 0;
      const tuck = tau > 0 && tau < QUAKE.fly ? Math.sin(Math.PI * tau / QUAKE.fly) * 90 : 0;
      L.feet[0].z = L.feet[1].z = L.z + tuck;
    }
    if (L.act === 'leap' && this.leaderLeapPose) this.leaderLeapPose(L.t);
  };
  // What he threw, late seconds after the newest report: it flies by its own clock and waits where it lands.
  P.leaderThrown = function (late) {
    late *= this.leader.pace || 1;
    for (const o of this.leader.thrown) {
      const t = o.t = Math.min(o.T, o.t0 + late);
      o.x = o.sx + o.vx * t; o.y = o.sy + o.vy * t; o.z = o.sz + o.vz * t - 0.5 * G * t * t;
    }
  };

  // ---- on the wire ----
  const r1 = (v) => Math.round(v * 10) / 10;
  const r2 = (v) => Math.round(v * 100) / 100;
  P.leaderPack = function () {
    const L = this.leader;
    if (!L) return null;
    return [L.stage, L.act, r2(L.t), r2(L.T), r1(L.x), r1(L.y), r1(L.z), r2(L.yaw), r2(L.aim), r1(L.tx), r1(L.ty), L.target, L.carry, L.swing, L.n,
      L.feet.map((f) => [r1(f.x), r1(f.y), r1(f.z)]),
      L.thrown.map((o) => [o.id, o.type, r1(o.sx), r1(o.sy), r1(o.sz), r1(o.gx), r1(o.gy), r2(o.t), r2(o.T), r2(o.spin)]),
      L.beam ? [r1(L.beam.x), r1(L.beam.y)] : null, L.did, L.v, L.side, r1(L.tz || 0), r1(L.fx0 || 0), r1(L.fy0 || 0)];
  };
  P.leaderUnpack = function (s) {
    if (!s || !this.leaderOn()) return;
    const L = this.leader || this.leaderInit();
    [L.stage, L.act, L.t, L.T, L.x, L.y, L.z, L.yaw, L.aim, L.tx, L.ty, L.target, L.carry, L.swing, L.n] = s;
    s[15].forEach((a, i) => { const f = L.feet[i]; f.x = a[0]; f.y = a[1]; f.z = a[2]; });
    const had = new Map(L.thrown.map((o) => [o.id, o]));
    L.thrown = s[16].map((a) => {
      const o = had.get(a[0]) || {};
      Object.assign(o, { id: a[0], type: a[1], sx: a[2], sy: a[3], sz: a[4], gx: a[5], gy: a[6], t: a[7], t0: a[7], T: a[8], spin: a[9] });
      o.vx = (o.gx - o.sx) / o.T; o.vy = (o.gy - o.sy) / o.T; o.vz = (0 - o.sz + 0.5 * G * o.T * o.T) / o.T;
      const t = o.t; o.x = o.sx + o.vx * t; o.y = o.sy + o.vy * t; o.z = o.sz + o.vz * t - 0.5 * G * t * t;
      return o;
    });
    L.beam = s[17] ? { x: s[17][0], y: s[17][1], on: 1 } : null;
    L.did = s[18];
    if (s.length > 19) { L.v = s[19]; L.side = s[20]; L.tz = s[21]; }
    if (s.length > 23) { L.fx0 = s[22]; L.fy0 = s[23]; }
    this.leaderWarm();
    this.leaderBody();
  };

  if (RH.HAZARD_NAMES) Object.assign(RH.HAZARD_NAMES, NAMES);
  Object.assign(RH, { LEADER_NAMES: NAMES, LEADER_R: R, LEADER_S: S, LEADER_HIP: HIP, LEADER_PLINTH: PLINTH, leaderHeat: heatAt, LEADER_STAGES: STAGES, LEADER_G: G, LEADER_LEAP: LEAP, LEADER_QUAKE: QUAKE, LEADER_FISSURE: FISSURE, LEADER_YEET: YEET, leaderDmgK: dmgK });
  // For src/leadermoves.js, which adds to them.
  RH.leaderTables = { NEED, COOL, DUR, IDUR, ICOOL, IW, NAMES, R, FOOT_SIDE, STRIDE };
  // How wide a thrown thing hits.
  const landR = (RH.leaderLandR = (type) => (type === 'bomb' ? R.bomb : R[type] || R.throw));

  // ---- bots: get out from under his boots, rings and beam ----
  if (RH.Bot) {
    const B = RH.Bot.prototype, orig = B.dodgeHazards;
    B.dodgeHazards = function (me, move, inp) {
      if (orig) orig.call(this, me, move, inp);
      const game = this.game, L = game.leader;
      if (!L || L.act === 'dormant') return;
      let px = 0, py = 0;
      const away = (x, y, r, k) => {
        const dx = me.x - x, dy = me.y - y, d = RH.hypot(dx, dy);
        if (d > r) return;
        const w = k * (1 - d / r) + 0.5;
        px += (d > 1 ? dx / d : 1) * w; py += (d > 1 ? dy / d : 0) * w;
      };
      away(L.x, L.y, 700, 1.2);
      for (const f of L.feet) if (f.z > 30) away(f.x, f.y, R.step + 140, 1.6);
      if (L.act === 'stomp' && !L.did) away(L.tx, L.ty, R.stomp + 120, 2.2);
      if (L.act === 'swipe' && L.t < 1.6) away(L.x, L.y, R.swipe + 120, 1.6);
      if (L.act === 'roar' && !L.did) away(L.x, L.y, 1500, 1);
      for (const o of L.thrown) away(o.gx, o.gy, landR(o.type) + 140, 2);
      if (L.beam) away(L.beam.x, L.beam.y, R.beam + 260, 2);
      if (L.act === 'quake' && !(L.did & 2)) away(L.x, L.y, 700, 1.4);
      // Shockwave fronts: hop over them as they arrive.
      for (const q of L.quakes || []) {
        const r = q.t * QUAKE.speed, d = RH.hypot(me.x - q.x, me.y - q.y);
        if (r > 0 && d > r && d - r < 150 && me.ground && !(q.hit & (1 << me.id))) inp.jump = this.rand() < 0.85 || inp.jump;
      }
      if (this.dodgeMoves) this.dodgeMoves(me, L, away, inp, (x, y) => { px += x; py += y; });
      const f = L.fis || (L.act === 'fissure' && L.t > FISSURE.at - 0.4 ? { x0: L.x, y0: L.y, ux: Math.cos(L.yaw), uy: Math.sin(L.yaw), len: FISSURE.max } : null);
      if (f) {
        const rx = me.x - f.x0, ry = me.y - f.y0, along = rx * f.ux + ry * f.uy, side = -rx * f.uy + ry * f.ux;
        if (along > -100 && along < f.len + 100 && Math.abs(side) < FISSURE.width + 260) {
          const k = 2.2 * (1 - Math.abs(side) / (FISSURE.width + 260)) + 0.5, sg = Math.sign(side || 1);
          px += -f.uy * sg * k; py += f.ux * sg * k;
        }
      }
      if (px || py) {
        const l = RH.hypot(px, py), k = Math.min(1, l * 0.8);
        move[0] = move[0] * (1 - k) + (px / l) * k;
        move[1] = move[1] * (1 - k) + (py / l) * k;
      }
    };
  }
})(globalThis.RH = globalThis.RH || {});
