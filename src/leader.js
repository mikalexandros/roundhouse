// The Leader wakes up. On the army base the colossal statue in the middle stirs after a while,
// steps down off his plinth and goes to war on every player: he stomps across the base (every
// footfall crushes and throws), slams a boot down on whoever he is after, backhands the ground,
// tears jets out of the sky, throws jets and tanks, lobs bombs from his greatcoat, sweeps a red
// beam from his eyes and roars a shockwave. Every blow is wound up first (a red ring, a raised
// boot, glowing eyes) so a quick player can get clear. Deaths count as own goals, like the
// roundhouse's hazards: the other player scores.
// Host-side only (the guest draws what it is sent and runs the clocks between snapshots).
// No DOM: runs headless. Sim units: 40 = 1 m, z up.
(function (RH) {
  'use strict';

  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype;

  const START = 40;   // seconds before he stirs
  const FULL = 260;   // seconds until he is at his worst
  const heatAt = (t) => RH.clamp((t - START) / (FULL - START), 0, 1);
  const STAGES = [0.0001, 0.35, 0.7];
  const G = 392;

  // His size: 40 m tall, 21.5 x a 1.85 m man. Hips 0.95 (x 21.5), feet 0.15 out to the side.
  const S = 21.5 * 40;          // one figure unit in sim units (860)
  const HIP = 0.95 * S, FOOT_SIDE = 0.15 * S, PLINTH = 520;
  const STRIDE = 600, STEP_T = 1.25, FOOT_LIFT = 260;
  const NEED = { stomp: 0, swipe: 0.1, throw: 0.25, roar: 0.35, bombs: 0.5, beam: 0.62, snatch: 0.2 };
  const COOL = { stomp: 3, swipe: 6, throw: 10, roar: 18, bombs: 14, beam: 16, snatch: 4 };
  const DUR = { stomp: 2.5, swipe: 2.6, throw: 3.4, roar: 2.8, bombs: 3.0, beam: 4.6, snatch: 2.8 };
  const NAMES = {
    lstep: "The Leader's boot", lstomp: "The Leader's stomp", lswipe: "The Leader's backhand", lthrow: 'Thrown machine',
    lbomb: "The Leader's bombs", lbeam: "The Leader's gaze", lroar: "The Leader's roar", lsnatch: 'Caught by the Leader',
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

  P.leaderOn = function () { return !!(this.arena.layout && this.arena.layout.theme === 'base' && this.arena.statics.some((o) => o.kind === 'statue')); };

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
      thrown: [], tid: 1, beam: null, carry: '', did: 0,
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
      if (this.hazardHit(p, Math.round(dmgEdge + (dmg - dmgEdge) * k), kind, dx || 1, dy, push * (0.4 + 0.6 * k), lift * (0.3 + 0.7 * k))) hits.push(p.id);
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
    L.cool[act] = this.time + (COOL[act] || 4) * (1.2 - 0.5 * L.heat);
    this.emit('lact', { x: L.x, y: L.y, z: 0, act, tx, ty, T: L.T, n: L.n });
  };

  // ---- the step ----
  P.stepLeader = function (dt) {
    if (!this.leaderOn()) return;
    const L = this.leader || this.leaderInit();
    const heat = (L.heat = heatAt(this.time));
    while (L.stage < STAGES.length && heat >= STAGES[L.stage]) {
      L.stage++;
      this.emit('lstage', { x: L.x, y: L.y, z: 0, stage: L.stage });
    }
    if (L.act === 'dormant') {
      if (heat > 0) { L.act = 'wake'; L.t = 0; L.T = 6; this.emit('lwake', { x: L.x, y: L.y, z: PLINTH }); }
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
      default:
        if (IDUR[L.act]) this.leaderBeat(dt, tgt);
        else { L.act = 'walk'; L.t = 0; }
    }
    if (L.act !== 'wake' && L.act !== 'snatch' && L.stage >= 1) this.leaderCatchJets();
    if (L.t >= L.T && L.act !== 'walk' && L.act !== 'wake') this.leaderDecide(tgt);
    this.leaderBody();
  };

  // His solid body moves with him: it blocks jets, shells and rockets above the coat's hem.
  P.leaderBody = function () {
    const L = this.leader, o = L.body;
    if (!o) return;
    o.x = L.x; o.y = L.y; o.base = L.z + 0.33 * S; o.height = L.z + 1.86 * S;
    o.bbox = RH.bboxOf(o);
  };

  // Shudder, crack free, step down off the plinth to the front.
  P.leaderWake = function (dt) {
    const L = this.leader;
    if (L.t > 2.2 && !L.did) {
      L.did = 1;
      L.fx0 = L.x; L.fy0 = L.y;
      const a = L.yaw;
      L.fx1 = L.x + Math.cos(a) * 760; L.fy1 = L.y + Math.sin(a) * 760;
      this.emit('lcrack', { x: L.x, y: L.y, z: PLINTH });
    }
    if (L.did) {
      const u = RH.clamp((L.t - 2.2) / 2.6, 0, 1), e = u * u * (3 - 2 * u);
      L.x = L.fx0 + (L.fx1 - L.fx0) * e; L.y = L.fy0 + (L.fy1 - L.fy0) * e;
      L.z = PLINTH * (1 - e);
      this.leaderFeet();
      // The leading foot reaches down first.
      L.feet[0].z = Math.max(0, L.z - 120 * Math.sin(Math.PI * u)); L.feet[1].z = L.z;
      if (u >= 1 && L.did === 1) {
        L.did = 2;
        L.z = 0; this.leaderFeet();
        this.leaderHurtAt(L.x, L.y, R.shove * 1.4, 30, 4, 'lstep', 700, 380, 120, 300, 'lland');
      }
    }
    if (L.t >= L.T) { L.act = 'walk'; L.t = 0; L.walkT = 0; L.swing = -1; L.next = 1.2; }
  };

  // Walking: one foot at a time swings forward and lands; each landing crushes and throws.
  P.leaderWalk = function (dt, tgt) {
    const L = this.leader;
    L.walkT += dt;
    L.next -= dt;
    const fast = 1 + 0.35 * L.heat;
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
      const stride = Math.min(STRIDE, Math.max(200, d - 200));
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
    foot.z = Math.sin(Math.PI * u) * FOOT_LIFT;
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
  P.leaderDecide = function (tgt, fromWalk) {
    const L = this.leader;
    if (!tgt) tgt = this.leaderPick();
    const finish = () => {
      if (this.rand() < 0.3 + 0.15 * L.heat && this.leaderBeatPick(tgt)) return;
      L.act = 'walk'; L.t = 0; L.T = 0; L.swing = -1; L.next = 2.8 - 1.8 * L.heat + this.rand() * 1.5;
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
    if (!opts.length || (fromWalk === undefined && d > 1700 && this.rand() < 0.5)) { finish(); return; }
    let sum = 0;
    for (const o of opts) sum += o[1];
    let r = this.rand() * sum, act = opts[0][0];
    for (const o of opts) { r -= o[1]; if (r <= 0) { act = o[0]; break; } }
    L.yaw = Math.atan2(tgt.y - L.y, tgt.x - L.x);
    this.leaderStart(act, tgt.x, tgt.y, tgt.z);
    if (act === 'stomp') {
      // Aim where they will be, then plant the boot there after the wind-up.
      const lead = 0.7;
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
        else this.hazardHit(p, 45 + Math.round(15 * L.heat), 'lswipe', tx * 1.4 + dx / d * 0.4, ty * 1.4 + dy / d * 0.4, 1250, 560);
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
        if (o.type === 'bomb') this.leaderHurtAt(o.gx, o.gy, R.bomb, 75, 15, 'lbomb', 700, 380, 520, 400, 'lboom');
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
        gx = p.x + (p.vx || 0) * T * 0.6; gy = p.y + (p.vy || 0) * T * 0.6;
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
      const n = 3 + Math.round(L.heat * 2);
      for (const p of this.players) {
        if (!p.alive) continue;
        for (let i = 0; i < (p.id === L.target ? n : 1); i++) {
          const a = this.rand() * Math.PI * 2, r = i === 0 ? 0 : 200 + this.rand() * 520;
          const gx = p.x + Math.cos(a) * r + (p.vx || 0) * 1.2, gy = p.y + Math.sin(a) * r + (p.vy || 0) * 1.2;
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
      const dx = tgt.x - b.x, dy = tgt.y - b.y, d = RH.hypot(dx, dy), sp = 250 + 60 * L.heat;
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
        else this.hazardHit(p, 6, 'lbeam', p.x - b.x || 1, p.y - b.y, 60, 0);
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
      this.emit('lroar', { x: L.x, y: L.y, z: 1700, r: 2600 });
      for (const p of this.players) {
        if (!p.alive) continue;
        const dx = p.x - L.x, dy = p.y - L.y, d = RH.hypot(dx, dy);
        if (d > 2600) continue;
        const k = 1 - d / 2600;
        if (this.shielded && this.shielded(p)) {
          const v = this.vehicles[p.veh];
          if (v) { this.damageVehicle(v, Math.round(140 * k), -1, 'lroar'); v.vx = (v.vx || 0) + dx / (d || 1) * 900 * k; v.vy = (v.vy || 0) + dy / (d || 1) * 900 * k; if (v.kind === 'jet') v.vz = (v.vz || 0) + 300 * k; }
        } else this.hazardHit(p, Math.round(4 + 22 * k), 'lroar', dx || 1, dy, 1300 * k, 420 * k);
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
      if (v.kind !== 'jet' && v.kind !== 'drone') continue;
      const d = Math.hypot(v.x - head[0], v.y - head[1], v.z - head[2]);
      if (d > (v.kind === 'jet' ? 1250 : 700)) continue;
      // Caught.
      const pilot = v.driver >= 0 ? this.players[v.driver] : null;
      if (v.kind === 'jet' && pilot) this.exitVehicle(pilot);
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
        if (!v.alive || v.ground || (v.kind !== 'jet' && v.kind !== 'drone')) continue;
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
      default: break;
    }
    if (L.t >= L.T) {
      // Make sure both boots are down before anything else.
      for (const f of L.feet) f.z = 0;
      L.z = 0; L.swing = -1; L.feetGoal = null;
    }
  };

  // ---- the guest runs the clocks between snapshots ----
  P.leaderAdvance = function (dt) {
    const L = this.leader;
    if (!L || L.act === 'dormant') return;
    L.t += dt;
    for (const o of L.thrown) {
      o.t = Math.min(o.T, o.t + dt);
      const t = o.t;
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
      L.beam ? [r1(L.beam.x), r1(L.beam.y)] : null, L.did, L.v, L.side, r1(L.tz || 0)];
  };
  P.leaderUnpack = function (s) {
    if (!s || !this.leaderOn()) return;
    const L = this.leader || this.leaderInit();
    [L.stage, L.act, L.t, L.T, L.x, L.y, L.z, L.yaw, L.aim, L.tx, L.ty, L.target, L.carry, L.swing, L.n] = s;
    s[15].forEach((a, i) => { const f = L.feet[i]; f.x = a[0]; f.y = a[1]; f.z = a[2]; });
    const had = new Map(L.thrown.map((o) => [o.id, o]));
    L.thrown = s[16].map((a) => {
      const o = had.get(a[0]) || {};
      Object.assign(o, { id: a[0], type: a[1], sx: a[2], sy: a[3], sz: a[4], gx: a[5], gy: a[6], t: a[7], T: a[8], spin: a[9] });
      o.vx = (o.gx - o.sx) / o.T; o.vy = (o.gy - o.sy) / o.T; o.vz = (0 - o.sz + 0.5 * G * o.T * o.T) / o.T;
      const t = o.t; o.x = o.sx + o.vx * t; o.y = o.sy + o.vy * t; o.z = o.sz + o.vz * t - 0.5 * G * t * t;
      return o;
    });
    L.beam = s[17] ? { x: s[17][0], y: s[17][1], on: 1 } : null;
    L.did = s[18];
    if (s.length > 19) { L.v = s[19]; L.side = s[20]; L.tz = s[21]; }
    L.heat = heatAt(this.time);
    this.leaderBody();
  };

  if (RH.HAZARD_NAMES) Object.assign(RH.HAZARD_NAMES, NAMES);
  Object.assign(RH, { LEADER_NAMES: NAMES, LEADER_R: R, LEADER_S: S, LEADER_HIP: HIP, LEADER_PLINTH: PLINTH, leaderHeat: heatAt, LEADER_STAGES: STAGES, LEADER_START: START, LEADER_G: G });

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
      for (const o of L.thrown) away(o.gx, o.gy, (o.type === 'bomb' ? R.bomb : R.throw) + 140, 2);
      if (L.beam) away(L.beam.x, L.beam.y, R.beam + 260, 2);
      if (px || py) {
        const l = RH.hypot(px, py), k = Math.min(1, l * 0.8);
        move[0] = move[0] * (1 - k) + (px / l) * k;
        move[1] = move[1] * (1 - k) + (py / l) * k;
      }
    };
  }
})(globalThis.RH = globalThis.RH || {});
