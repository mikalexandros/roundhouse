// More of the Leader (src/leader.js wakes, walks and fights him; this adds to it and takes nothing away).
// Eight blows of his own, each wound up in plain sight:
//   medals  (I)   tears five medals off his chest and throws them in a fan; each bursts where it lands
//   clap    (I)   claps his hands: a blast runs out in front of him in a wedge; lying low halves it
//   leap    (II)  jumps after you, off both feet, and lands on the ring; in the last wave a shockwave goes out from it
//   raid    (II)  an arm goes up, comes down, and a line of shells marches across where you stand
//   pluck   (II)  a hand comes down on whoever is at his feet and tosses them clear across the base
//   charge  (III) head down, along a lane of light, right over everything in it
//   sabre   (III) draws the sabre: two sweeps and a chop, each sending a blade of light over the ground
//   salvo   (IV)  quick shots from the eyes, one after another, where you are about to be
// A stomp or a backhand may be followed at once by a second from the other side, the angrier he is the more often.
// Eleven new beats between the blows, some of them answers to what goes on round him: he applauds a kill, shields himself
// from a blast, shakes his fist at the sky when lightning strikes. Host-side only; no DOM.
(function (RH) {
  'use strict';
  const T = RH.leaderTables, P = RH.Game && RH.Game.prototype;
  if (!T || !P) return;
  const { NEED, COOL, DUR, IDUR, ICOOL, IW, NAMES, R, FOOT_SIDE } = T;
  const TAU = Math.PI * 2;

  Object.assign(NEED, { medals: 0.04, clap: 0.14, leap: 0.3, raid: 0.36, pluck: 0.38, charge: 0.52, sabre: 0.56, salvo: 0.76 });
  Object.assign(COOL, { medals: 10, clap: 11, leap: 14, raid: 18, pluck: 9, charge: 16, sabre: 15, salvo: 13 });
  Object.assign(DUR, { medals: 2.7, clap: 2.8, leap: 3.4, raid: 3.3, pluck: 2.8, charge: 4, sabre: 4.4, salvo: 3.8 });
  Object.assign(NAMES, {
    lmedal: "The Leader's medals", lclap: "The Leader's applause", lleapt: 'Under the Leader', lraid: "The Leader's air raid", lpluck: 'Picked up by the Leader',
    lcharge: "The Leader's charge", lsabre: "The Leader's sabre", lsalvo: "The Leader's eyes",
  });
  if (RH.HAZARD_NAMES) Object.assign(RH.HAZARD_NAMES, NAMES);
  Object.assign(R, { medal: 215, shell: 255, leapt: 520, pluck: 300, salvo: 180 });

  // Beats: [length, wait, weights calm and furious].
  const BEATS = {
    applaud: [2.6, 14, [1.2, 1.6]], shrug: [1.7, 13, [1.8, 0.6]], stretch: [2.9, 24, [2, 0.3]], march: [3.0, 20, [1.4, 1.2]], conduct: [3.4, 26, [1.3, 0.8]],
    beckon: [1.9, 12, [1.4, 2]], flourish: [2.7, 18, [1, 1.8]], flex: [2.5, 20, [1.1, 1]], listen: [2.2, 13, [2, 0.7]], flinch: [1.3, 9, [0, 0]], skyfist: [2.3, 11, [0, 0]],
  };
  for (const k in BEATS) { [IDUR[k], ICOOL[k], IW[k]] = BEATS[k]; }

  const LEAP = { load: 0.85, g: 2200, rise: 1.35 };
  const CLAP = { at: 1.3, reach: 2300, half: 0.52 };
  const RAID = { at: 1.35, n: 8, gap: 270, beat: 0.17, high: 3600 };
  const MEDALS = { at: 1.4, n: 5, fan: 0.17 };
  const PLUCK = { at: 1.05, reach: 1150 };
  const CHARGE = { load: 1.0, half: 500, wide: 250, skid: 1.0, min: 1500, max: 3400 };
  // When each cut falls, how wide it opens (either side), and whether a jump clears it.
  const SABRE = { cuts: [1.35, 2.2, 3.15], from: 500, reach: 3000, band: 80, slash: { half: 0.36, speed: 1250 }, chop: { half: 0.055, speed: 1900 }, near: 900, arc: 0.95 };
  const SALVO = { at: 1.0, gap: 0.4, warn: 0.62 };

  const ease = (u) => { u = RH.clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const inside = (game, x, y, pad) => [RH.clamp(x, -(game.arena.w / 2 - pad), game.arena.w / 2 - pad), RH.clamp(y, -(game.arena.h / 2 - pad), game.arena.h / 2 - pad)];

  // ---- choosing ----
  P.leaderMoveOpts = function (opts, tgt, d, ready) {
    const onFoot = !(tgt.veh >= 0), low = tgt.z < 260;
    if (d > 500 && d < 4200 && ready('medals')) opts.push(['medals', 2.5]);
    if (d > 300 && d < 2100 && low && ready('clap')) opts.push(['clap', 2.5]);
    if (d > 1000 && d < 2900 && low && ready('leap')) opts.push(['leap', 3]);
    if (d > 700 && d < 7000 && low && ready('raid')) opts.push(['raid', 2.2]);
    if (d < PLUCK.reach && onFoot && low && ready('pluck')) opts.push(['pluck', 4]);
    if (d > 900 && d < 3200 && low && ready('charge')) opts.push(['charge', 3]);
    if (d > 300 && d < 2800 && low && ready('sabre')) opts.push(['sabre', 3.2]);
    if (d > 500 && d < 5000 && ready('salvo')) opts.push(['salvo', 3]);
  };

  // A stomp or a backhand that is hardly over before the next one comes, from the other side.
  P.leaderAgain = function (tgt) {
    const L = this.leader;
    if ((L.act !== 'stomp' && L.act !== 'swipe') || !tgt || this.guest) { L.again = 0; return false; }
    const d = RH.hypot(tgt.x - L.x, tgt.y - L.y), near = L.act === 'stomp' ? 1300 : 1150;
    if ((L.again || 0) >= 1 + (L.heat > 0.76 ? 1 : 0) || d > near || L.heat < NEED.leap || this.rand() > (0.25 + 0.4 * L.heat) * this.bossLv('leader').again) { L.again = 0; return false; }
    L.again = (L.again || 0) + 1;
    L.swing = -1;
    this.leaderDecide(tgt, true, L.act);
    return true;
  };

  P.leaderMoveStart = function (act, tgt) {
    const L = this.leader, fx = Math.cos(L.yaw), fy = Math.sin(L.yaw);
    if (act === 'clap') this.emit('lwarn', { x: L.x, y: L.y, z: 0, r: CLAP.reach * this.bossLv('leader').clap, t: CLAP.at, kind: 'cone', a: L.yaw, half: CLAP.half });
    if (act === 'leap') {
      const d = RH.hypot(tgt.x - L.x, tgt.y - L.y), fly = RH.clamp(0.85 + d / 3600, 1.05, 1.65);
      [L.tx, L.ty] = inside(this, tgt.x + (tgt.vx || 0) * 0.7, tgt.y + (tgt.vy || 0) * 0.7, 320);
      L.fx0 = L.x; L.fy0 = L.y; L.swing = -1;
      L.yaw = Math.atan2(L.ty - L.y, L.tx - L.x);
      L.T = LEAP.load + fly + LEAP.rise;
      this.emit('lwarn', { x: L.tx, y: L.ty, z: 0, r: R.leapt, t: LEAP.load + fly, kind: 'stomp' });
    }
    if (act === 'pluck') {
      const px = tgt.x + (tgt.vx || 0) * 0.45, py = tgt.y + (tgt.vy || 0) * 0.45, d = RH.hypot(px - L.x, py - L.y) || 1, r = RH.clamp(d, 380, PLUCK.reach);
      L.tx = L.x + (px - L.x) / d * r; L.ty = L.y + (py - L.y) / d * r;
      this.emit('lwarn', { x: L.tx, y: L.ty, z: 0, r: R.pluck, t: PLUCK.at, kind: 'pluck' });
    }
    if (act === 'charge') {
      const d = RH.hypot(tgt.x - L.x, tgt.y - L.y), hw = this.arena.w / 2 - 320, hh = this.arena.h / 2 - 320;
      let len = RH.clamp(d + 750, CHARGE.min, CHARGE.max * this.bossLv('leader').charge);
      for (let s = 0; s < len; s += 50) if (Math.abs(L.x + fx * s) > hw || Math.abs(L.y + fy * s) > hh) { len = s; break; }
      const n = Math.max(2, Math.round(len / CHARGE.half));
      // Strides that get quicker as he gets going.
      const beats = []; let t = CHARGE.load;
      for (let i = 0; i < n; i++) { const b = Math.max(0.33, 0.56 - i * 0.075); beats.push([t, b]); t += b; }
      L.run = { x: L.x, y: L.y, fx, fy, n, beats, hit: 0, at: 0, from: L.feet.map((f) => [f.x, f.y]), was: 0 };
      L.T = t + CHARGE.skid;
      L.tx = L.x + fx * n * CHARGE.half; L.ty = L.y + fy * n * CHARGE.half;
      this.emit('lstrip', { x: L.x, y: L.y, z: 0, ux: fx, uy: fy, len: n * CHARGE.half + 200, w: CHARGE.wide, t: CHARGE.load, T: t });
    }
    if (act === 'sabre') {
      L.cut = 0;
      this.emit('ldraw', { x: L.x, y: L.y, z: 900 });
      this.emit('lwarn', { x: L.x, y: L.y, z: 0, r: SABRE.near, t: SABRE.cuts[0], kind: 'cone', a: L.yaw, half: SABRE.arc });
    }
    if (act === 'salvo') this.emit('lbeamwarn', { x: L.x, y: L.y, z: 1700, id: tgt.id });
    if (act === 'raid') this.emit('lwhistle', { x: L.x, y: L.y, z: 1700 });
  };

  // ---- the blows ----
  // Hurts whoever stands in a wedge in front of him (or their machine); ok(p) can let somebody off.
  P.leaderWedge = function (x, y, a, half, r0, r1, dmgAt, kind, push, lift, vdmg, ok) {
    for (const p of this.players) {
      if (!p.alive || p.z > 260) continue;
      const dx = p.x - x, dy = p.y - y, d = RH.hypot(dx, dy);
      if (d < r0 || d > r1 || Math.abs(RH.wrapAngle(Math.atan2(dy, dx) - a)) > half || (ok && !ok(p, d))) continue;
      const k = 1 - 0.6 * (d - r0) / Math.max(1, r1 - r0);
      if (this.shielded && this.shielded(p)) { const v = this.vehicles[p.veh]; if (v) { this.damageVehicle(v, Math.round(vdmg * k), -1, kind); v.vx = (v.vx || 0) + dx / (d || 1) * push * 0.4 * k; v.vy = (v.vy || 0) + dy / (d || 1) * push * 0.4 * k; } } else this.hazardHit(p, this.leaderDmg(dmgAt(p, d, k)), kind, dx || 1, dy, push * k, lift * k);
    }
    for (const o of this.crates.concat(this.barrels)) if (!o.dead) { const dx = o.x - x, dy = o.y - y, d = RH.hypot(dx, dy); if (d >= r0 && d <= r1 * 0.7 && Math.abs(RH.wrapAngle(Math.atan2(dy, dx) - a)) < half) this.damageProp(o, 100, 0); }
    if (this.vehicles) for (const v of this.vehicles) {
      if (!v.alive || v.driver >= 0 || v.z > 260) continue;
      const dx = v.x - x, dy = v.y - y, d = RH.hypot(dx, dy);
      if (d >= r0 && d <= r1 && Math.abs(RH.wrapAngle(Math.atan2(dy, dx) - a)) < half) this.damageVehicle(v, Math.round(vdmg * 0.4), -1, kind, true);
    }
  };

  // Where the leap has him at time t: a pure function, so a guest sees the very same jump.
  P.leaderLeapPose = function (t) {
    const L = this.leader, fly = L.T - LEAP.load - LEAP.rise, tau = RH.clamp(t - LEAP.load, 0, fly), q = fly > 0 ? tau / fly : 1;
    L.x = L.fx0 + (L.tx - L.fx0) * q; L.y = L.fy0 + (L.ty - L.fy0) * q;
    L.z = Math.max(0, 0.5 * LEAP.g * tau * (fly - tau));
    this.leaderFeet();
    if (tau <= 0 || tau >= fly) return;
    // The legs trail, tuck up under him, then reach for the ground, one before the other.
    const fx = Math.cos(L.yaw), fy = Math.sin(L.yaw), tuck = Math.sin(Math.PI * Math.min(1, q * 1.2)) * 190, reach = ease((q - 0.5) / 0.5), trail = (1 - ease(q / 0.45)) * 150;
    L.feet.forEach((f, i) => { const s = (i ? -70 : 110) * reach - trail * (i ? 1.2 : 0.7); f.x += fx * s; f.y += fy * s; f.z = L.z + Math.max(0, tuck * (1 - reach)); });
  };

  // One frame of a new blow; true when it was one of these.
  P.leaderMove = function (dt, tgt) {
    const L = this.leader, t = L.t;
    const once = (b) => { if (L.did & b) return false; L.did |= b; return true; };
    const aimAt = (rate) => { if (tgt) L.yaw += RH.clamp(RH.wrapAngle(Math.atan2(tgt.y - L.y, tgt.x - L.x) - L.yaw), -rate * dt, rate * dt); };
    switch (L.act) {
      case 'medals':
        if (t < 1.2) aimAt(1.2);
        if (t > 0.75 && once(1)) this.emit('lrip', { x: L.x, y: L.y, z: 1450 });
        if (t > MEDALS.at && once(2)) {
          const h = this.leaderHand(false), px = tgt ? tgt.x + (tgt.vx || 0) * 0.6 : L.tx, py = tgt ? tgt.y + (tgt.vy || 0) * 0.6 : L.ty;
          const d = Math.max(500, RH.hypot(px - L.x, py - L.y)), a = Math.atan2(py - L.y, px - L.x);
          const n = this.bossLv('leader').medals;
          for (let i = 0; i < n; i++) {
            const k = i - (n - 1) / 2, q = a + k * MEDALS.fan, r = d * (1 - 0.05 * Math.abs(k)) + (this.rand() - 0.5) * 160;
            const [gx, gy] = inside(this, L.x + Math.cos(q) * r, L.y + Math.sin(q) * r, 80), fly = 0.95 + d / 3400 + Math.abs(k) * 0.09;
            this.leaderLob('medal', h[0], h[1], h[2], gx, gy, fly, 14 * (k < 0 ? -1 : 1));
            this.emit('lwarn', { x: gx, y: gy, z: 0, r: R.medal, t: fly, kind: 'bomb' });
          }
        }
        return true;
      case 'clap':
        if (t > CLAP.at && once(1)) {
          const reach = CLAP.reach * this.bossLv('leader').clap;
          this.emit('lclap', { x: L.x + Math.cos(L.yaw) * 330, y: L.y + Math.sin(L.yaw) * 330, z: 1250, a: L.yaw, r: reach, half: CLAP.half });
          // Lying down it goes over you, mostly.
          this.leaderWedge(L.x, L.y, L.yaw, CLAP.half, 0, reach, (p, d, k) => 34 * k * (1 - 0.6 * (p.low > 1 ? 1 : 0.6 * (p.low || 0))), 'lclap', 1250, 430, 260);
        }
        return true;
      case 'leap': {
        this.leaderLeapPose(t);
        const land = L.T - LEAP.rise;
        if (t >= LEAP.load && once(1)) this.emit('lleap', { x: L.fx0, y: L.fy0, z: 0, small: 1 });
        if (t >= land && once(2)) {
          L.z = 0; this.leaderFeet();
          this.leaderHurtAt(L.x, L.y, R.leapt, Math.round(80 + 20 * L.heat), 18, 'lleapt', 900, 500, 620, 300, 'lland');
          this.leaderHurtAt(L.x, L.y, 1100, 4, 0, 'lleapt', 380, 200, 0, 80, null);
          if (L.heat >= this.bossLv('leader').leapq) {
            const Q = RH.LEADER_QUAKE;
            L.quakes.push({ x: L.x, y: L.y, t: 0, hit: 0 });
            this.emit('lquake', { x: L.x, y: L.y, z: 0, n: 1, gap: Q.gap, speed: Q.speed, reach: Q.reach * this.bossLv('leader').reach });
          }
        }
        return true;
      }
      case 'raid':
        if (t > RAID.at && once(1)) {
          const cx = tgt ? tgt.x + (tgt.vx || 0) * 0.8 : L.tx, cy = tgt ? tgt.y + (tgt.vy || 0) * 0.8 : L.ty;
          const B = this.bossLv('leader'), lines = L.heat > B.cross ? B.lines : 1, a0 = this.rand() * TAU;
          for (let k = 0; k < lines; k++) {
            const a = a0 + k * (Math.PI / Math.max(2, lines) + (this.rand() - 0.5) * 0.5), ux = Math.cos(a), uy = Math.sin(a);
            for (let i = 0; i < B.shells; i++) {
              const s = (i - (B.shells - 1) / 2) * RAID.gap, gx = cx + ux * s + (this.rand() - 0.5) * 70, gy = cy + uy * s + (this.rand() - 0.5) * 70;
              if (Math.abs(gx) > this.arena.w / 2 || Math.abs(gy) > this.arena.h / 2) continue;
              const fly = 1.6 + i * RAID.beat + k * 1.1;
              this.leaderLob('shell', gx - ux * 1100, gy - uy * 1100, RAID.high, gx, gy, fly, 0);
              this.emit('lwarn', { x: gx, y: gy, z: 0, r: R.shell, t: fly, kind: 'bomb' });
            }
          }
          this.emit('lraid', { x: cx, y: cy, z: 0, a: a0 });
        }
        return true;
      case 'pluck':
        if (t > PLUCK.at && once(1)) {
          const got = [];
          for (const p of this.players) {
            if (!p.alive || p.z > 260 || p.flyT > 0 || RH.hypot(p.x - L.tx, p.y - L.ty) > R.pluck) continue;
            if (this.shielded && this.shielded(p)) { const v = this.vehicles[p.veh]; if (v) this.damageVehicle(v, 260, -1, 'lpluck'); continue; }
            if (this.hazardHit(p, this.leaderDmg(18), 'lpluck', p.x - L.x || 1, p.y - L.y, 0, 0) && p.alive) { this.launch(p, -1); got.push(p.id); }
          }
          this.emit('lpluck', { x: L.tx, y: L.ty, z: 0, ids: got });
        }
        return true;
      case 'charge': this.leaderCharge(dt); return true;
      case 'sabre': {
        const k = SABRE.cuts.findIndex((c, i) => !(L.did & (1 << i)));
        // Between the cuts he turns after you, not while the blade is on its way.
        if (k >= 0 && t < SABRE.cuts[k] - 0.22) aimAt(1.5);
        if (k >= 0 && t >= SABRE.cuts[k] && once(1 << k)) {
          const chop = k === 2, C = chop ? SABRE.chop : SABRE.slash, side = k === 1 ? -1 : 1;
          this.leaderWedge(L.x, L.y, L.yaw, chop ? 0.16 : SABRE.arc, 120, SABRE.near, () => (chop ? 52 : 36), 'lsabre', 900, 420, 420);
          // At the lower levels only the last cuts send a blade out; the others are only as long as his arm.
          const B = this.bossLv('leader'), blade = k >= 3 - B.blades, reach = blade ? SABRE.reach * B.reach : SABRE.near;
          if (blade) (L.arcs || (L.arcs = [])).push({ x: L.x, y: L.y, a: L.yaw, half: C.half, speed: C.speed, r: SABRE.from, reach, hit: 0, tall: chop });
          this.emit('lslash', { x: L.x, y: L.y, z: 0, a: L.yaw, k, side: side * L.side, half: C.half, speed: C.speed, from: SABRE.from, reach, tall: chop });
          if (chop) { this.leaderHurtAt(L.x + Math.cos(L.yaw) * 700, L.y + Math.sin(L.yaw) * 700, 260, 20, 4, 'lsabre', 500, 260, 200, 200, null); }
        }
        return true;
      }
      case 'salvo': {
        const n = L.shots;
        aimAt(1.6);
        for (let i = 0; i < n; i++) if (t > SALVO.at + i * SALVO.gap - SALVO.warn && once(1 << i)) {
          // Where they will be when it comes, with a guess at a change of mind.
          const a = this.rand() * TAU, r = this.rand() * 90, lead = SALVO.warn * (0.5 + 0.7 * this.rand());
          const x = (tgt ? tgt.x + (tgt.vx || 0) * lead : L.tx) + Math.cos(a) * r, y = (tgt ? tgt.y + (tgt.vy || 0) * lead : L.ty) + Math.sin(a) * r;
          (L.marks || (L.marks = [])).push({ x, y, t: SALVO.warn });
          L.tx = x; L.ty = y;
          this.emit('lwarn', { x, y, z: 0, r: R.salvo, t: SALVO.warn, kind: 'shot' });
        }
        return true;
      }
      default: return false;
    }
  };

  // The charge: loads up, then runs the lane, one crushing stride after another, and slides to a halt.
  P.leaderCharge = function () {
    const L = this.leader, C = L.run, t = L.t;
    if (!C) { L.t = L.T; return; }
    const at = (d, i) => { const s = i ? -1 : 1; return [C.x + C.fx * d - C.fy * FOOT_SIDE * s, C.y + C.fy * d + C.fx * FOOT_SIDE * s]; };
    if (t < CHARGE.load) {
      // Paws the ground with one boot, twice.
      const q = t / CHARGE.load, f = L.feet[0], back = q < 0.8 ? Math.sin(q / 0.8 * TAU * 2 - 1.57) * 0.5 + 0.5 : 0;
      f.x = C.from[0][0] - C.fx * 190 * back; f.y = C.from[0][1] - C.fy * 190 * back; f.z = back * 60; L.swing = back > 0.02 ? 0 : -1;
      return;
    }
    for (let i = C.at; i < C.n; i++) {
      const [t0, b] = C.beats[i], k = i & 1, f = L.feet[k], u = RH.clamp((t - t0) / b, 0, 1);
      const from = i < 2 ? C.from[k] : at((i - 1) * CHARGE.half, k), to = at((i + 1) * CHARGE.half - (i === C.n - 1 ? CHARGE.half * 0.5 : 0), k), e = ease(u);
      f.x = from[0] + (to[0] - from[0]) * e; f.y = from[1] + (to[1] - from[1]) * e; f.z = Math.sin(Math.PI * u) * 330;
      L.swing = k;
      if (u < 1) break;
      f.z = 0; L.swing = -1; C.at = i + 1;
      this.leaderPlant(f, 0.9);
    }
    L.x = (L.feet[0].x + L.feet[1].x) / 2; L.y = (L.feet[0].y + L.feet[1].y) / 2;
    // Whoever the body itself runs into goes flying to the side they were on.
    const s = (L.x - C.x) * C.fx + (L.y - C.y) * C.fy;
    if (C.at < C.n) for (const p of this.players) {
      if (!p.alive || p.z > 300 || (C.hit & (1 << p.id))) continue;
      const rx = p.x - C.x, ry = p.y - C.y, along = rx * C.fx + ry * C.fy, side = -rx * C.fy + ry * C.fx;
      if (along < C.was - 120 || along > s + 220 || Math.abs(side) > CHARGE.wide) continue;
      C.hit |= 1 << p.id;
      const sg = side < 0 ? -1 : 1, dx = -C.fy * sg + C.fx * 0.5, dy = C.fx * sg + C.fy * 0.5;
      if (this.shielded && this.shielded(p)) { const v = this.vehicles[p.veh]; if (v) { this.damageVehicle(v, 480, -1, 'lcharge'); v.vx = (v.vx || 0) + dx * 700; v.vy = (v.vy || 0) + dy * 700; } } else this.hazardHit(p, this.leaderDmg(52), 'lcharge', dx, dy, 1150, 520);
    }
    C.was = s;
    if (C.at >= C.n && !(L.did & 1)) { L.did |= 1; this.emit('lskid', { x: L.x, y: L.y, z: 0, ux: C.fx, uy: C.fy }); }
  };

  // What comes down out of the air besides bombs and machines.
  P.leaderLands = function (o) {
    if (o.type === 'medal') this.leaderHurtAt(o.gx, o.gy, R.medal, 34, 8, 'lmedal', 480, 260, 150, 260, 'lpop');
    else if (o.type === 'shell') this.leaderHurtAt(o.gx, o.gy, R.shell, 58, 12, 'lraid', 620, 340, 380, 340, 'lboom');
    else return false;
    return true;
  };

  // ---- every step, whatever he is doing: blades of light on their way, shots about to land, things to react to ----
  P.stepMoves = function (dt, tgt) {
    const L = this.leader;
    if (this.guest) return;
    for (let i = (L.arcs || []).length - 1; i >= 0; i--) {
      const c = L.arcs[i], r0 = c.r;
      c.r += c.speed * dt;
      if (c.r > c.reach) { L.arcs.splice(i, 1); continue; }
      for (const p of this.players) {
        if (!p.alive || (c.hit & (1 << p.id))) continue;
        // The sweeps pass under a jump; the chop stands too tall for that, but it is thin: step aside.
        if (p.z > (c.tall ? 300 : 38) || (!c.tall && !p.ground)) continue;
        const dx = p.x - c.x, dy = p.y - c.y, d = RH.hypot(dx, dy), off = Math.abs(RH.wrapAngle(Math.atan2(dy, dx) - c.a));
        if (d < r0 - SABRE.band || d > c.r + SABRE.band || off * d > c.half * d + 24) continue;
        c.hit |= 1 << p.id;
        if (this.shielded && this.shielded(p)) { const v = this.vehicles[p.veh]; if (v) this.damageVehicle(v, c.tall ? 260 : 150, -1, 'lsabre'); continue; }
        this.hazardHit(p, this.leaderDmg(c.tall ? 40 : 26), 'lsabre', dx, dy, 620, 380);
      }
      for (const o of this.crates.concat(this.barrels)) if (!o.dead) { const dx = o.x - c.x, dy = o.y - c.y, d = RH.hypot(dx, dy); if (d >= r0 && d <= c.r && Math.abs(RH.wrapAngle(Math.atan2(dy, dx) - c.a)) < c.half) this.damageProp(o, 100, 0); }
    }
    for (let i = (L.marks || []).length - 1; i >= 0; i--) {
      const m = L.marks[i];
      m.t -= dt;
      if (m.t > 0) continue;
      L.marks.splice(i, 1);
      this.leaderHurtAt(m.x, m.y, R.salvo, 30, 8, 'lsalvo', 380, 220, 170, 300, 'lzap');
    }
    // Answers: only between blows, with both boots down.
    if (L.act !== 'walk' && !IDUR[L.act]) return;
    let what = '', at = null;
    for (const e of this.events) {
      if (e.type === 'death' && this.rand() < 0.5) { what = 'applaud'; at = e; }
      else if (e.type === 'bolt') { what = 'skyfist'; at = e; }
      else if ((e.type === 'explosion' || e.type === 'vboom' || e.type === 'vdestroy') && e.x !== undefined && RH.hypot(e.x - L.x, e.y - L.y) < 650 && !what) { what = 'flinch'; at = e; }
    }
    if (what && !(L.icool[what] > this.time)) L.react = { what, x: at.x, y: at.y, z: at.z || 0, t: this.time };
    const r = L.react;
    if (!r) return;
    if (this.time - r.t > 1.6) { L.react = null; return; }
    if (L.act === 'walk' && L.swing < 0 && L.z < 1) { L.react = null; this.leaderBeatStart(r.what, r); }
  };

  // ---- the beats ----
  P.leaderBeatOpts = function (add, tgt) {
    if (tgt) { add('beckon', tgt); add('applaud', tgt); add('flourish', tgt); add('shrug', tgt); }
    add('stretch'); add('march'); add('conduct'); add('flex'); add('listen');
  };
  P.leaderBeatInit = function (act) {
    const L = this.leader;
    if (act === 'march') L.base = L.feet.map((f) => [f.x, f.y]);
  };
  P.leaderBeatMore = function (u, ease2, bit, tgt) {
    const L = this.leader;
    switch (L.act) {
      case 'applaud':
        // Slow, and not meant kindly: five claps.
        for (let i = 0; i < 5; i++) if (u >= 0.2 + i * 0.14 && bit(1 << i)) this.emit('lclink', { x: L.x, y: L.y, z: 1300, i });
        break;
      case 'beckon':
        if (tgt) { L.tx = tgt.x; L.ty = tgt.y; L.tz = tgt.z || 0; }
        break;
      case 'march': {
        // Goose-steps on the spot: four high, straight kicks, each boot slammed back down.
        const n = 4, q = u * n, i = Math.min(n - 1, Math.floor(q)), k = (i + (L.side > 0 ? 0 : 1)) & 1, w = RH.clamp((q - i) / 0.82, 0, 1);
        const f = L.feet[k], b = (L.base || (L.base = L.feet.map((o) => [o.x, o.y])))[k], up = Math.sin(Math.PI * Math.pow(w, 0.8));
        f.x = b[0] + Math.cos(L.yaw) * 330 * up; f.y = b[1] + Math.sin(L.yaw) * 330 * up; f.z = 330 * up;
        L.swing = w < 1 ? k : -1;
        if (w >= 1 && bit(1 << i)) { f.x = b[0]; f.y = b[1]; this.leaderPlant(f, 0.55); }
        break;
      }
      case 'flourish':
        if (u > 0.04 && bit(1)) this.emit('ldraw', { x: L.x, y: L.y, z: 900 });
        if (u > 0.5 && bit(2)) this.emit('lswish', { x: L.x, y: L.y, z: 1200 });
        break;
      case 'stretch':
        if (u > 0.45 && bit(1)) this.emit('lcrackle', { x: L.x, y: L.y, z: 1500 });
        break;
      case 'skyfist':
        if (u > 0.3 && bit(1)) this.emit('llaugh', { x: L.x, y: L.y, z: 1700, k: 0.5 });
        break;
      default: break;
    }
    if (L.t >= L.T) {
      if (L.act === 'march' && L.base) L.feet.forEach((f, i) => { f.x = L.base[i][0]; f.y = L.base[i][1]; f.z = 0; });
      L.base = null;
    }
  };

  // ---- bots ----
  if (RH.Bot) RH.Bot.prototype.dodgeMoves = function (me, L, away, inp, push) {
    const wedge = (x, y, a, half, reach) => {
      const dx = me.x - x, dy = me.y - y, d = RH.hypot(dx, dy), off = RH.wrapAngle(Math.atan2(dy, dx) - a);
      if (d > reach || Math.abs(off) > half + 0.12) return;
      // Out by the nearer edge.
      const s = off < 0 ? -1 : 1, k = 1.6;
      push(-dy / (d || 1) * s * k, dx / (d || 1) * s * k);
    };
    if (L.act === 'clap' && !(L.did & 1)) wedge(L.x, L.y, L.yaw, CLAP.half, CLAP.reach);
    if (L.act === 'leap' && !(L.did & 2)) away(L.tx, L.ty, R.leapt + 160, 2.4);
    if (L.act === 'pluck' && !(L.did & 1)) away(L.tx, L.ty, R.pluck + 140, 2.4);
    if (L.act === 'charge' && L.run && L.run.at < L.run.n) {
      const C = L.run, rx = me.x - C.x, ry = me.y - C.y, along = rx * C.fx + ry * C.fy, side = -rx * C.fy + ry * C.fx;
      if (along > C.was - 100 && along < C.n * CHARGE.half + 300 && Math.abs(side) < CHARGE.wide + 160) { const s = side < 0 ? -1 : 1; push(-C.fy * s * 2.4, C.fx * s * 2.4); }
    }
    if (L.act === 'sabre' && L.t < SABRE.cuts[1]) away(L.x, L.y, SABRE.near + 100, 1.4);
    for (const m of L.marks || []) away(m.x, m.y, R.salvo + 150, 2);
    for (const c of L.arcs || []) {
      const d = RH.hypot(me.x - c.x, me.y - c.y);
      if (c.tall) { if (d > c.r - 60) wedge(c.x, c.y, c.a, c.half, c.reach); } else if (d > c.r && d - c.r < 190 && me.ground && Math.abs(RH.wrapAngle(Math.atan2(me.y - c.y, me.x - c.x) - c.a)) < c.half + 0.05) inp.jump = this.rand() < 0.85 || inp.jump;
    }
  };

  Object.assign(RH, { LEADER_LEAPT: LEAP, LEADER_CLAP: CLAP, LEADER_SABRE: SABRE, LEADER_CHARGE: CHARGE, LEADER_PLUCK: PLUCK, LEADER_MEDALS: MEDALS, LEADER_RAID: RAID, LEADER_SALVO: SALVO });
})(globalThis.RH = globalThis.RH || {});
