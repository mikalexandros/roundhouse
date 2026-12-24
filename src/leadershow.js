// How the rest of the Leader looks and sounds: the blows and beats of src/leadermoves.js, and under everything he does
// (old and new) a body with weight: hips that turn with the stride and tip onto the standing leg, a pelvis that goes back
// as the chest comes forward, leaning into starts and turns, wrists that trail the arms, shoulders that come up with them,
// heavier breathing after a blow, and eyelids. src/leaderview.js calls in here at each step; it can do without.
(function (RH) {
  'use strict';
  if (!RH.LeaderView) return;
  const V = RH.LeaderView.prototype, SMALL = RH.leaderSmall;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const bump = (x, w) => Math.max(0, 1 - Math.abs(x) / w);
  SMALL.shell = SMALL.medal = 1;

  // ---------- the body under it all ----------
  const HARD = { stomp: 1, swipe: 1, throw: 1, snatch: 1, quake: 1, fissure: 1, kick: 1, pound: 1, roar: 1, medals: 1, clap: 1, leap: 1, raid: 0.5, pluck: 1, charge: 1.4, sabre: 1.2, yeeted: 1 };
  V.natural = function (L, act, dt, sw, tw, tb) {
    const n = this.nat || (this.nat = { ex: 0, br: 0, acc: 0, vf: 0, blinkAt: 2, blinkT: 9, sway: rnd(0, 9) });
    const h = this.hips || (this.hips = { yaw: 0, roll: 0, back: 0, vy: 0, vr: 0, vb: 0 });
    const o = this.natOut || (this.natOut = {}), p = this.pose, k = Math.min(1, dt * 6);
    const still = act === 'dormant', flat = act === 'yeeted';
    // The hips lead the leg that goes forward, wind up with the waist, and drop on the side whose boot is off the ground.
    const bal = clamp((this.feet[1].y - this.feet[0].y) / 6.5, -1, 1), go = act === 'walk' || act === 'charge' ? 1 : 0.4;
    const spring = (x, v, to, w, z) => { let a = h[x], b = h[v]; const m = Math.max(1, Math.ceil(dt * 120)), s = dt / m; for (let i = 0; i < m; i++) { b += (w * w * (to - a) - 2 * z * w * b) * s; a += b * s; } h[x] = a; h[v] = b; };
    spring('yaw', 'vy', flat || still ? 0 : clamp(0.13 * sw * go + 0.24 * tw, -0.24, 0.24), 7, 0.7);
    spring('roll', 'vr', flat || still ? 0 : -0.05 * bal * (act === 'charge' ? 1.5 : 1), 8, 0.6);
    // Bending forward the seat goes back, or he would fall on his face.
    spring('back', 'vb', flat ? 0 : still ? -0.02 : clamp(-0.14 * Math.sin(clamp(tb, -0.5, 1.2)), -0.13, 0.05), 7, 0.75);
    // How he is speeding up or slowing down along his own facing, smoothed: he leans into it. The same for a turn.
    const vf = this.rv[0] * Math.sin(this.ryaw) + this.rv[2] * Math.cos(this.ryaw);
    if (dt > 0) n.acc += (clamp((vf - n.vf) / dt, -60, 60) - n.acc) * Math.min(1, dt * 7);
    n.vf = vf;
    const air = this.direct ? 0 : 1;
    o.tb = clamp(n.acc * 0.0045, -0.1, 0.12) * air; o.tl = clamp(-0.09 * this.ryv, -0.11, 0.11) * air;
    // Out of breath after a blow, and slowly less so.
    n.ex += ((HARD[act] || 0) - n.ex) * (1 - Math.exp(-dt * (HARD[act] ? 0.7 : 0.22)));
    n.br += dt * (1.5 + 2.2 * n.ex);
    const heave = Math.sin(n.br) * clamp(n.ex, 0, 1);
    o.puff = 0.022 * (0.5 + 0.5 * heave) * clamp(n.ex, 0, 1); o.tb += -0.022 * heave * (still ? 0 : 1);
    n.heave = heave;
    // Hands trail behind arms that move, and hang a little loose when they do not.
    const t = (n.sway += dt);
    o.rw = clamp(-p.rv.x * 0.055, -0.55, 0.5) + 0.04 * Math.sin(t * 0.83); o.lw = clamp(-p.lv.x * 0.055, -0.55, 0.5) + 0.04 * Math.sin(t * 0.71 + 2);
    o.re = still ? 0 : -0.035 * (0.5 + 0.5 * Math.sin(t * 0.62 + 1)) - 0.03 * heave; o.le = still ? 0 : -0.035 * (0.5 + 0.5 * Math.sin(t * 0.77)) - 0.03 * heave;
    // He looks where he is going to turn before the body follows.
    o.hyo = still ? 0 : clamp(Math.atan2(Math.sin(this.yaw - this.ryaw), Math.cos(this.yaw - this.ryaw)) * 0.3, -0.3, 0.3);
    // Blinks: now and then, sometimes twice, not while the eyes burn.
    n.blinkAt -= dt; n.blinkT += dt;
    if (n.blinkAt <= 0) { n.blinkT = 0; n.blinkAt = Math.random() < 0.2 ? 0.32 : rnd(2, 6.5); }
    this.lid = p.eye > 2.6 ? 1 : clamp(Math.abs(n.blinkT - 0.09) / 0.07, 0.05, 1);
    return o;
  };

  // Shoulders ride up as the arms go over the head, forward as they reach, and up to the ears in a shrug.
  V.shoulders = function (dt) {
    const n = this.nat, up = this.tmpV;
    this.shrugK = (this.shrugK || 0) + ((this.shrugTo || 0) - (this.shrugK || 0)) * Math.min(1, dt * 7);
    this.shrugTo = 0;
    this.rig.arms.forEach((a, i) => {
      up.set(0, -1, 0).applyQuaternion(i ? this.pose.lq : this.pose.rq);
      const r = clamp((up.y + 0.35) / 1.2, 0, 1), s = a.side;
      a.shoulder.position.set(s * (0.235 - 0.022 * r), 0.46 + 0.03 * r + 0.042 * this.shrugK + 0.004 * (n ? n.heave : 0), 0.026 * clamp(up.z, -1, 1));
    });
  };

  // ---------- poses ----------
  const DOWN_R = [0.06, 0, -0.14], DOWN_L = [0.06, 0, 0.14], BELT_L = [-0.15, 0, 0.35], SKY_R = [-2.9, 0, -0.45], BROW_L = [-1.5, -0.5, 0.3], EAR_R = [-1.3, 0.2, -1.3];
  const HILT = [-0.42, 0.95, 0.42], BEHIND_R = [0.5, 1.75, -0.08], M = (e) => [e[0], -e[1], -e[2]];
  V.showPose = function (L, act, c) {
    const { t, T, u, v, sm, su, lerp, lerp3, MR, sw } = c;
    switch (act) {
      case 'medals': {
        const D = RH.LEADER_MEDALS.at;
        // The hand goes to his chest, he looks down at them, tears them off, winds up and lets fly from the hip across.
        if (t < 0.5) return { R: [-0.72, 1.0, 0.25], re: -2.05, Lf: BELT_L, le: -0.6, hxo: 0.38, hyo: 0.25, tb: 0.06, w: 8 };
        if (t < 0.76) return { R: [-0.72, 1.0, 0.25], re: -2.1, rf: 1, Lf: BELT_L, le: -0.6, hxo: 0.38, hyo: 0.25, tb: 0.1, jitter: 0.014, w: 10 };
        if (t < D - 0.12) return { R: [-0.85, 0, -1.45], re: -1.15, rf: 1, Lf: [-1.1, 0, 0.35], le: -0.35, tw: -0.72, tb: -0.12, crouch: 0.09, w: 11, z: 0.55, eye: 1.8 };
        if (t < D + 0.42) return { R: [-1.5, 0, 0.42], re: -0.08, Lf: [0.35, 0, 0.65], le: -0.7, tw: 0.72, tb: 0.34, crouch: 0.13, w: 25, z: 0.42, eye: 2 };
        // The open hand stays out after them for a moment.
        if (t < T - 0.55) return { R: [-1.25, 0, 0.12], re: -0.15, rw: -0.35, Lf: [0.1, 0, 0.4], le: -0.6, tw: 0.3, tb: 0.12, w: 4, z: 0.55 };
        return { R: DOWN_R, re: -0.25, Lf: BELT_L, le: -0.6, w: 4 };
      }
      case 'clap': {
        const D = RH.LEADER_CLAP.at, open = [-1.4, 0, -1.35], shut = [-1.45, 0, 0.36];
        if (t < D - 0.16) { const k = sm(0, 0.8); return { R: lerp3(DOWN_R, open, k), Lf: lerp3(DOWN_L, MR(open), k), re: -0.25, le: -0.25, lf: 0, tb: -0.24 * k, puff: 0.055 * k, hxo: -0.12 * k, crouch: 0.05 * k, w: 7, eye: 1 + k, jitter: 0.006 * sm(0.7, 1.1) }; }
        if (t < D + 0.5) return { R: shut, Lf: MR(shut), re: -0.12, le: -0.12, lf: 0, tb: 0.36, crouch: 0.13, w: 30, z: 0.38, eye: 2.2, hxo: 0.05 };
        // Hands ring; he draws them apart again.
        if (t < T - 0.6) return { R: [-1.2, 0, -0.05], Lf: [-1.2, 0, 0.05], re: -0.5, le: -0.5, lf: 0.3, tb: 0.14, crouch: 0.05, w: 4, z: 0.5, jitter: 0.004 };
        return { R: DOWN_R, re: -0.3, Lf: BELT_L, le: -0.7, w: 4 };
      }
      case 'leap': {
        const J = RH.LEADER_LEAPT, land = T - J.rise, q = (t - J.load) / Math.max(0.1, land - J.load);
        if (t < J.load) { const k = smooth(t / (J.load - 0.1)); return { crouch: 0.29 * k, tb: 0.5 * k, R: [1.0 * k, 0, -0.32], Lf: [1.0 * k, 0, 0.32], re: -0.35, le: -0.35, rf: k, w: 9, z: 0.7, hxo: -0.25 * k, eye: 1 + 1.4 * k }; }
        if (t < land) {
          // Arms thrown up after him, then both fists over his head for the way down.
          if (q < 0.36) return { R: [-2.3, 0, -0.75], Lf: [-2.3, 0, 0.75], re: -0.35, le: -0.35, lf: 0, tb: 0.14, crouch: 0, w: 22, z: 0.5, hxo: 0.1, eye: 2.4 };
          const k = smooth((q - 0.36) / 0.4);
          return { R: [-2.75, 0, -0.18], Lf: [-2.75, 0, 0.18], re: -0.75 * k, le: -0.75 * k, rf: 1, lf: 1, tb: 0.14 - 0.32 * k + 0.3 * smooth((q - 0.85) / 0.15), w: 10, z: 0.6, hxo: 0.35 * k, eye: 2.6 };
        }
        if (t < land + 0.45) return { crouch: 0.33, tb: 0.74, R: [-0.72, 0, -0.08], Lf: [-0.72, 0, 0.08], re: -0.05, le: -0.05, rf: 1, lf: 1, w: 27, z: 0.36, hxo: 0.15, eye: 2.8 };
        const k = smooth((t - land - 0.45) / 0.85);
        return { crouch: 0.33 * (1 - k) + 0.02, tb: 0.74 * (1 - k) + 0.05, R: lerp3([-0.72, 0, -0.08], DOWN_R, k), Lf: lerp3([-0.72, 0, 0.08], BELT_L, k), re: -0.3, le: -0.3 - 0.3 * k, rf: 1 - k, lf: 1, w: 5.5, z: 0.7, hxo: -0.15 * (1 - k), eye: 1.8 };
      }
      case 'raid': {
        const D = RH.LEADER_RAID.at;
        if (t < D - 0.05) { const k = sm(0, 0.65); return { R: lerp3(DOWN_R, [-3.0, 0, -0.2], k), re: -0.12, rf: 0.6, rw: 0.35 * Math.sin(t * 9) * sm(0.6, 0.8), Lf: BELT_L, tb: -0.13 * k, hxo: -0.42 * k, puff: 0.04 * k, w: 8, z: 0.6, eye: 1.6 }; }
        if (t < D + 0.95) return { point: 0, pointLow: true, Lf: [0.3, 0, 0.5], le: -0.7, tb: 0.26, crouch: 0.09, tw: 0.12, w: 21, z: 0.42, eye: 2 };
        // And watches it come down, hands behind his back, rocking on his heels.
        return { R: BEHIND_R, re: -1.0, Lf: M(BEHIND_R), le: -1.0, puff: 0.05, tb: -0.06 + 0.025 * Math.sin(t * 5), hxo: -0.22, w: 6, z: 0.75 };
      }
      case 'pluck': {
        const D = RH.LEADER_PLUCK.at, at = [L.tx * RH.M, 0.5, L.ty * RH.M];
        if (t < 0.55) return { R: [-2.2, 0, -0.75], re: -0.7, rf: 0, Lf: [-0.3, 0, 0.6], le: -0.6, tb: -0.1, tw: -0.32, w: 9, z: 0.6, eye: 1.7 };
        if (t < D - 0.04) return { reach: 0, reachAt: at, re: 0, rf: t > D - 0.14 ? 1 : 0, Lf: [0.55, 0, 0.75], le: -0.4, tb: 1.0, crouch: 0.35, tw: 0.2, w: 15, z: 0.55, hxo: -0.25, eye: 2 };
        // Up and away with whatever is in it.
        if (t < D + 0.4) return { R: [-2.95, 0, -0.55], re: -0.1, rf: 0, Lf: [-0.2, 0, 0.7], le: -0.5, tb: -0.3, crouch: 0, tw: -0.35, w: 19, z: 0.42, hxo: -0.45, eye: 2 };
        // Hand over the eyes: how far did they go?
        if (t < T - 0.45) return { Lf: BROW_L, le: -2.4, lf: 0, R: DOWN_R, re: -0.35, tb: -0.1, hxo: -0.38, w: 6, z: 0.7 };
        return { R: DOWN_R, re: -0.3, Lf: BELT_L, le: -0.8, w: 4 };
      }
      case 'charge': {
        const C = RH.LEADER_CHARGE;
        if (t < C.load) { const k = sm(0, 0.5), p = Math.sin(t * 12.6); return { tb: 0.52 * k, crouch: 0.15 * k, R: [0.5 * k, 0, -0.6], re: -1.5 * k, rf: 1, Lf: [0.5 * k, 0, 0.6], le: -1.5 * k, lf: 1, hxo: -0.28 * k, hyo: 0.05 * p, w: 9, z: 0.6, eye: 1 + 2 * k, puff: 0.03 }; }
        if (t < T - C.skid) return { tb: 0.5, tw: 0.27 * sw, crouch: 0.1, R: [1.15 * sw - 0.15, 0, -0.32], re: -1.6, rf: 1, Lf: [-1.15 * sw - 0.15, 0, 0.32], le: -1.6, lf: 1, hxo: -0.32, w: 13, z: 0.6, eye: 3 };
        // Heels in: the body wants on, he leans back against it.
        const k = smooth((t - T + C.skid) / 0.75);
        return { tb: lerp(-0.3, 0.02, k), crouch: lerp(0.2, 0.03, k), R: lerp3([-1.0, 0, -1.15], DOWN_R, k), Lf: lerp3([-1.0, 0, 1.15], BELT_L, k), re: -0.3, le: -0.4, rf: 0, lf: k, hxo: 0.2 * (1 - k), w: lerp(15, 5, k), z: 0.45, eye: 2 };
      }
      case 'sabre': {
        const [a, b, d] = RH.LEADER_SABRE.cuts;
        if (t < 0.36) return { R: HILT, re: -1.35, rf: t > 0.22 ? 1 : 0, Lf: [-0.1, 0, 0.45], le: -0.9, tw: 0.32, tb: 0.1, hxo: 0.15, hyo: 0.2, w: 10 };
        if (t < 0.8) return { R: [-2.35, 0, -0.75], re: -0.15, rf: 1, Lf: BELT_L, le: -1.2, tw: -0.2, tb: -0.08, w: 15, z: 0.5, eye: 1.8 };
        if (t < a - 0.12) return { R: [-1.35, 0, -1.6], re: -0.75, rf: 1, Lf: [-0.9, 0, 0.5], le: -0.7, tw: -0.8, tb: 0.05, crouch: 0.12, w: 9, z: 0.6, eye: 2 };
        if (t < a + 0.3) return { R: [-1.28, 0, 0.72], re: -0.04, rf: 1, Lf: [0.4, 0, 0.7], le: -0.6, tw: 0.8, tb: 0.38, crouch: 0.17, w: 25, z: 0.44, eye: 2.4 };
        if (t < b - 0.12) return { R: [-1.45, 0, 0.98], re: -0.85, rf: 1, Lf: [0.1, 0, 0.8], le: -0.8, tw: 0.95, tb: 0.22, crouch: 0.12, w: 7, z: 0.6, eye: 2.2 };
        if (t < b + 0.3) return { R: [-1.22, 0, -1.45], re: -0.04, rf: 1, Lf: [-0.8, 0, 0.7], le: -0.7, tw: -0.75, tb: 0.36, crouch: 0.17, w: 25, z: 0.44, eye: 2.4 };
        // Both hands over his head for the last one.
        if (t < d - 0.12) return { R: [-2.95, 0, 0.12], re: -1.0, rf: 1, Lf: [-2.95, 0, -0.16], le: -0.95, lf: 1, tw: 0, tb: -0.3, crouch: 0.02, w: 8, z: 0.6, hxo: 0.2, eye: 2.6 };
        if (t < d + 0.5) return { R: [-0.92, 0, 0.2], re: -0.03, rf: 1, Lf: [-0.92, 0, -0.24], le: -0.1, lf: 1, tb: 0.68, crouch: 0.26, w: 28, z: 0.4, hxo: -0.1, eye: 2.8 };
        if (t < T - 0.4) return { R: [-1.5, 0, -0.55], re: -0.5, rf: 1, Lf: BELT_L, le: -1.0, tb: 0.05, w: 6, z: 0.65, eye: 1.6 };
        return { R: HILT, re: -1.35, rf: 1, Lf: [-0.1, 0, 0.45], le: -0.9, tw: 0.3, tb: 0.08, hxo: 0.2, w: 9 };
      }
      case 'salvo': {
        const Z = RH.LEADER_SALVO, n = L.shots || 5;
        const k = t < Z.at - 0.1 ? 0 : Math.exp(-((t - Z.at + 0.1) % Z.gap) * 9) * (t < Z.at + n * Z.gap ? 1 : 0), i = Math.floor((t - Z.at + 0.1) / Z.gap);
        const o = { tb: 0.2 - 0.2 * k, hxo: -0.2 * k, hr: 0.09 * k * (i & 1 ? 1 : -1), tl: 0.03 * k * (i & 1 ? 1 : -1), crouch: 0.07 + 0.03 * k, w: 16, z: 0.5, headW: 9, eye: t < Z.at + n * Z.gap ? 1.5 + 2.6 * sm(0, 0.8) + 2.5 * k : 1.2, jitter: 0.004 };
        if (v === 0) { o.R = [-0.3, 0, -0.5]; o.re = -1.3; o.rf = 1; o.Lf = [-0.3, 0, 0.5]; o.le = -1.3; } else if (v === 1) { o.R = EAR_R; o.re = -2.5; o.rf = 0; o.Lf = BELT_L; } else { o.R = [0.45, 0, -0.55]; o.re = -0.5; o.rf = 1; o.Lf = [0.45, 0, 0.55]; o.le = -0.5; o.tb += 0.1; }
        // Shakes the smoke out of his eyes.
        if (t > Z.at + n * Z.gap) { o.hyo = 0.2 * Math.sin(t * 15) * (1 - sm(T - 0.5, T)); o.R = DOWN_R; o.re = -0.3; o.Lf = BELT_L; o.le = -0.9; o.w = 6; o.tb = 0.06; }
        return o;
      }

      // ---- beats ----
      case 'applaud': {
        // Slow and dry, head tilted: well done.
        const e = su(0.02, 0.16) * (1 - su(0.86, 0.97)); let k = 0;
        for (let i = 0; i < 5; i++) k = Math.max(k, bump(u - 0.2 - i * 0.14, 0.05));
        const z = lerp(-0.16, 0.24, k);
        return { R: lerp3(DOWN_R, [-1.05, 0.12, z], e), Lf: lerp3(DOWN_L, [-0.95, -0.12, -z], e), re: -0.9 * e, le: -0.9 * e, lf: 0, rw: -0.2 * e, tb: -0.03 + 0.03 * k, hxo: -0.12 * e, hr: 0.16 * e, w: 17, z: 0.6 };
      }
      case 'shrug': {
        const e = su(0.05, 0.28) * (1 - su(0.68, 0.9));
        this.shrugTo = e;
        return { R: lerp3(DOWN_R, [-0.5, -0.75, -0.5], e), Lf: lerp3(DOWN_L, [-0.5, 0.75, 0.5], e), re: -1.45 * e - 0.1, le: -1.45 * e - 0.1, lf: 0, rw: -0.35 * e, lw: -0.35 * e, hr: 0.22 * e, hxo: 0.05, hyo: 0.12 * Math.sin(u * TAU * 1.5) * e, tb: -0.05 * e, w: 9, z: 0.6, mirror: true };
      }
      case 'stretch': {
        // Two tonnes of stiff neck: right up, over to one side, over to the other, and everything drops.
        const e = su(0.03, 0.3) * (1 - su(0.8, 0.87)), s = Math.sin(clamp((u - 0.3) / 0.5, 0, 1) * TAU);
        if (u > 0.87) return { R: DOWN_R, re: -0.2, Lf: DOWN_L, le: -0.2, lf: 0, tb: 0.12, crouch: 0.07, w: 11, z: 0.4 };
        return { R: lerp3(DOWN_R, [-2.95, 0, -0.12], e), Lf: lerp3(DOWN_L, [-2.95, 0, 0.12], e), re: -0.45 * e, le: -0.45 * e, rf: 1, lf: 1, tb: -0.26 * e, tl: 0.17 * s * e, hxo: -0.38 * e, hr: 0.18 * s * e, puff: 0.06 * e, crouch: 0, jitter: 0.005 * e, w: 5, z: 0.7 };
      }
      case 'march': {
        const up = c.upFoot, k = clamp(Math.max(this.feet[0].y, this.feet[1].y) - this.h, 0, 8) / 8, s = up * k;
        // Straight as a post; the arms cut across the leg.
        return { R: [0.55 * Math.max(0, s) - 1.15 * Math.max(0, -s), 0.35 * Math.max(0, -s), -0.1], Lf: [0.55 * Math.max(0, -s) - 1.15 * Math.max(0, s), -0.35 * Math.max(0, s), 0.1], re: -0.15 - 0.5 * Math.max(0, -s), le: -0.15 - 0.5 * Math.max(0, s), rf: 1, lf: 1, tb: -0.07 - 0.05 * k, puff: 0.05, hxo: -0.12, tw: 0.08 * s, w: 12, z: 0.6 };
      }
      case 'conduct': {
        // An orchestra only he can hear; the last bar gets a fist.
        const e = su(0, 0.12) * (1 - su(0.9, 1)), b = t * 5.2, y = Math.abs(Math.sin(b)), x = Math.sin(b);
        if (u > 0.76) return { R: [-1.5, 0.3, 0], re: -1.4, rf: 1, Lf: [-1.5, -0.3, 0], le: -1.4, lf: 1, tb: 0.12, crouch: 0.05, hxo: 0.12, w: u > 0.9 ? 5 : 20, z: 0.45, jitter: u < 0.9 ? 0.008 : 0 };
        return { R: [-1.35 - 0.75 * y * e, 0.1, -0.3 - 0.4 * x], re: -0.75 + 0.35 * y, rf: 0.5, rw: 0.35 * Math.cos(b * 2), Lf: [-1.25 - 0.5 * Math.abs(Math.sin(b + 0.5)), -0.1, 0.35 + 0.3 * Math.sin(b * 0.5)], le: -0.8, lf: 0, tl: 0.09 * x, tw: 0.16 * Math.sin(b * 0.5), hr: 0.12 * x, hxo: -0.12, tb: -0.02 + 0.05 * y, w: 11, z: 0.65 };
      }
      case 'beckon': {
        // Come here, then: two fingers, three times.
        const e = su(0.04, 0.22) * (1 - su(0.84, 0.97)), k = Math.max(0, Math.sin((u - 0.25) / 0.55 * TAU * 3 - 1.2)) * (u > 0.24 && u < 0.82 ? 1 : 0);
        return { R: lerp3(DOWN_R, [-1.3, -0.25, -0.2], e), re: (-0.35 - 0.85 * k) * e, rw: (0.2 - 0.9 * k) * e, rf: 0.5 * k, Lf: BELT_L, tb: 0.05 + 0.06 * k, hr: 0.12 * e, hxo: -0.1 * k, tw: -0.12 * e, w: 13, z: 0.6, eye: 1.5, mirror: true };
      }
      case 'flourish': {
        if (u < 0.12) return { R: HILT, re: -1.35, rf: 1, Lf: BELT_L, le: -0.8, tw: 0.28, hyo: 0.15, hxo: 0.15, w: 11 };
        if (u < 0.3) return { R: [-2.4, 0, -0.6], re: -0.1, rf: 1, Lf: BELT_L, tb: -0.1, puff: 0.04, w: 13, z: 0.5 };
        // Hilt to the chin, held; then the blade swept out and down; two lazy circles; home.
        if (u < 0.5) return { R: [-0.95, 0.75, 0.1], re: -2.0, rf: 1, Lf: DOWN_L, le: -0.05, puff: 0.05, tb: -0.08, hxo: -0.1, w: 10, z: 0.65 };
        if (u < 0.64) return { R: [-0.45, 0, -1.15], re: -0.05, rf: 1, Lf: DOWN_L, le: -0.05, puff: 0.04, tw: -0.22, tb: 0.05, hxo: -0.05, w: 19, z: 0.5 };
        if (u < 0.86) { const b = (u - 0.64) / 0.22 * TAU * 2; return { R: [-1.25 + 0.35 * Math.sin(b), 0, -0.35 + 0.35 * Math.cos(b)], re: -0.4, rw: 0.8 * Math.sin(b + 0.8), rf: 1, Lf: BELT_L, w: 16, z: 0.6 }; }
        return { R: HILT, re: -1.35, rf: 1, Lf: BELT_L, le: -0.8, tw: 0.28, hxo: 0.18, hyo: 0.15, w: 10 };
      }
      case 'flex': {
        const e = su(0, 0.18) * (1 - su(0.88, 0.98)), side2 = u > 0.52, k = 0.12 * Math.sin(t * 16) * e;
        if (side2) return { R: lerp3(DOWN_R, [-0.55, 0.95, 0.1], e), re: -1.75 * e, rf: 1, Lf: lerp3(DOWN_L, [-0.35, -0.95, -0.05], e), le: -1.95 * e, lf: 1, tw: 0.5 * e, tb: 0.1, crouch: 0.07, puff: 0.06, hyo: -0.3 * e, jitter: 0.005 * e, w: 10, z: 0.55, mirror: true };
        return { R: lerp3(DOWN_R, [-1.6, 0, -1.4], e), re: (-2.0 + k) * e, rf: 1, Lf: lerp3(DOWN_L, [-1.6, 0, 1.4], e), le: (-2.0 - k) * e, lf: 1, tb: -0.1, puff: 0.065, crouch: 0.03, hyo: 0.45 * Math.sin(u * 14) * e, hxo: -0.08, jitter: 0.005 * e, w: 10, z: 0.55 };
      }
      case 'listen': {
        const e = su(0.05, 0.25) * (1 - su(0.82, 0.95));
        return { R: lerp3(DOWN_R, EAR_R, e), re: -2.35 * e, rf: 0, Lf: BELT_L, le: -1.1, tb: 0.2 * e, tl: -0.12 * e, tw: 0.3 * e, hr: -0.2 * e, hyo: 0.35 * e + 0.1 * Math.sin(u * 17) * e, crouch: 0.07 * e, w: 7, z: 0.7, headW: 3, mirror: true };
      }
      case 'flinch': {
        // An arm before the face, a step's worth of recoil; then he lowers it and looks who that was.
        if (u < 0.42) return { R: [-1.55, 0.85, 0.15], re: -1.75, rf: 1, Lf: [-0.4, 0, 0.8], le: -0.8, tw: 0.42, tb: -0.12, tl: 0.08, crouch: 0.13, hyo: 0.35, hxo: 0.3, w: 19, z: 0.5, mirror: true };
        return { R: lerp3([-1.2, 0.6, 0], DOWN_R, su(0.45, 0.8)), re: -1.2 * (1 - su(0.45, 0.8)), rf: 0.6, Lf: BELT_L, le: -0.8, tb: 0.1, crouch: 0.04, eye: 2.4, w: 7, z: 0.6, mirror: true };
      }
      case 'skyfist': {
        const e = su(0.05, 0.22) * (1 - su(0.84, 0.97)), k = Math.sin(t * 14) * su(0.22, 0.3) * (1 - su(0.72, 0.8));
        return { R: lerp3(DOWN_R, [-2.6, 0, -0.4], e), re: (-0.8 + 0.45 * k) * e, rf: 1, Lf: [-0.2, 0, 0.55], le: -1.0, lf: 1, tb: -0.17 * e, hxo: -0.62 * e, hyo: 0.05 * k, tl: 0.04 * k, crouch: 0.03, jitter: 0.005 * e, w: 14, z: 0.55, eye: 1 + 1.6 * e };
      }
      default: return null;
    }
  };

  // Where he looks: undefined leaves it to the old rules, null is straight ahead.
  V.showLook = function (L, act, u) {
    const at = () => [L.tx * RH.M, (L.tz || 0) * RH.M, L.ty * RH.M];
    if ((act === 'medals' && L.t < 0.85) || (act === 'raid' && L.t < RH.LEADER_RAID.at) || act === 'stretch' || act === 'march' || act === 'conduct' || act === 'flex' || act === 'listen' || act === 'skyfist' || act === 'flourish') return null;
    if (act === 'pluck') return L.t < RH.LEADER_PLUCK.at ? at() : null;
    if (act === 'leap' || act === 'charge' || act === 'salvo' || act === 'flinch') return at();
    return undefined;
  };

  // ---------- more small things on the way ----------
  V.moreFidgets = ['brow', 'behind', 'behind', 'collar', 'belt', 'sky', 'wrist', 'count'];
  V.showFidget = function (f, u, env, apply) {
    const s = Math.sin(f.t * 9);
    if (f.k === 'brow') {
      // The back of a hand along the brow, then flicked dry.
      const k = smooth((u - 0.3) / 0.3), fl = u > 0.7 ? Math.sin((u - 0.7) / 0.3 * Math.PI) : 0;
      apply({ R: [-1.45 * env + 0.3 * fl, 0.75 * env - 0.7 * k * env, 0.1 * env - 0.4 * k * env - 0.5 * fl], re: -0.3 - 2.0 * env, rw: 0.5 * fl, hxo: 0.1 * env, hyo: -0.12 * k * env });
    } else if (f.k === 'behind') {
      // Strolls with his hands behind his back, surveying what is his.
      apply({ R: [0.5 * env, 1.75 * env, -0.12], re: -1.0 * env - 0.1, Lf: [0.5 * env, -1.75 * env, 0.12], le: -1.0 * env - 0.1, lf: 0.4, tb: -0.07 * env, hxo: -0.12 * env, hyo: 0.4 * Math.sin(u * TAU) * env });
    } else if (f.k === 'collar') apply({ R: [-0.95 * env, 0.8 * env, 0.12 * env], re: -0.3 - 2.05 * env, rw: 0.2 * s * env, rf: 0.7, hr: 0.14 * s * env, hxo: -0.2 * env });
    else if (f.k === 'belt') apply({ R: [-0.25 * env, 0.8 * env, -0.1], re: -0.3 - 1.2 * env, Lf: [-0.25 * env, -0.8 * env, 0.1], le: -0.3 - 1.2 * env, lf: 1, tb: -0.05 * Math.max(0, s) * env, hxo: 0.22 * env });
    else if (f.k === 'sky') apply({ hxo: -0.5 * env, hyo: 0.45 * f.s * Math.sin(u * 5) * env, tb: -0.07 * env });
    else if (f.k === 'wrist') apply({ R: [-0.95 * env, 0.3 * env, -0.15], re: -0.3 - 1.0 * env, rw: 0.6 * Math.sin(f.t * 7) * env, rf: 0.5 + 0.5 * Math.cos(f.t * 7), hxo: 0.18 * env, hyo: -0.15 * env });
    else if (f.k === 'count') {
      // Counts who is left on his fingers.
      const k = Math.max(0, Math.sin(f.t * 7.5)) * env;
      apply({ Lf: [-0.95 * env, -0.55 * env, 0.05], le: -0.3 - 1.35 * env, lf: 0, R: [-0.95 * env, 0.6 * env, 0.05 - 0.1 * k], re: -0.3 - (1.35 + 0.15 * k) * env, rf: 0.8, hxo: 0.28 * env, hyo: 0.1 * env });
    }
  };

  // ---------- things in his hands ----------
  const make = {};
  // The sabre: a curved bright blade with a dark spine, a brass guard and a bound grip. In the figure's own units.
  function blade(THREE) {
    if (!make.blade) {
      const n = 22, pos = [], idx = [], at = (s) => [0, -0.62 * s, 0.13 * s * s];
      // A diamond section that thins towards the edge (+z side is the edge).
      for (let i = 0; i <= n; i++) {
        const s = i / n, p = at(s), w = 0.03 * (s < 0.86 ? 1 - 0.25 * s : (1 - (s - 0.86) / 0.14) * 0.785 + 0.02), th = 0.0065 * (1 - 0.6 * s);
        pos.push(p[0], p[1], p[2] - w * 0.55, th, p[1], p[2] - w * 0.1, p[0], p[1], p[2] + w * 0.75, -th, p[1], p[2] - w * 0.1);
        if (i < n) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; idx.push(a, a + 4, b, b, a + 4, b + 4); }
      }
      let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals();
      make.blade = g;
      make.steel = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 0.9, roughness: 0.22, emissive: 0xff9a60, emissiveIntensity: 0, side: THREE.DoubleSide });
      make.brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.85, roughness: 0.35 });
      make.grip = new THREE.MeshStandardMaterial({ color: 0x2a1d18, roughness: 0.8 });
    }
    const g = new THREE.Group(), b = new THREE.Mesh(make.blade, make.steel);
    b.position.y = -0.055; g.add(b);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.014, 0.13, 12), make.grip); grip.position.y = 0.02; g.add(grip);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 20), make.brass); guard.rotation.x = Math.PI / 2; guard.scale.set(0.8, 1.5, 1); guard.position.set(0, -0.048, 0.008); g.add(guard);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.006, 8, 20, Math.PI), make.brass); bow.rotation.set(0, Math.PI / 2, 0); bow.rotation.order = 'YXZ'; bow.rotation.set(0, -Math.PI / 2, -Math.PI / 2); bow.position.set(0, 0.018, 0.006); bow.scale.x = 1; g.add(bow);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), make.brass); pom.position.y = 0.09; g.add(pom);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    // Laid in the fist: along the arm and forward out of it.
    g.rotation.x = -0.72;
    return g;
  }
  // A medal: a gold star on a disc under a striped ribbon, two metres across (they are big men's medals).
  function medal(THREE) {
    if (!make.medal) {
      const star = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = i / 10 * TAU; star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
      make.star = new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 }); make.star.translate(0, 0, 0.04);
      make.disc = new THREE.CylinderGeometry(0.72, 0.72, 0.16, 28); make.disc.rotateX(Math.PI / 2);
      make.gold = new THREE.MeshStandardMaterial({ color: 0xffc24a, metalness: 0.9, roughness: 0.28, emissive: 0xff7a10, emissiveIntensity: 0.35 });
      make.red = new THREE.MeshStandardMaterial({ color: 0xb01c22, roughness: 0.7, side: THREE.DoubleSide });
      make.medal = 1;
    }
    const g = new THREE.Group(), s = new THREE.Mesh(make.star, make.gold), d = new THREE.Mesh(make.disc, make.gold), r = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.08), make.red);
    r.position.y = 1.25; g.add(s, d, r);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.96, 0.1), make.gold); stripe.position.y = 1.25; g.add(stripe);
    return g;
  }
  V.showModel = function (type) {
    const THREE = this.THREE;
    if (type === 'medal') { const g = new THREE.Group(); g.add(medal(THREE)); g.scale.setScalar(1.05); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return g; }
    if (type === 'medals') { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const m = medal(THREE); m.position.set((i - 2) * 0.8, -0.4 - (i % 2) * 0.7, rnd(-0.3, 0.3)); m.rotation.set(rnd(-0.4, 0.4), rnd(-0.6, 0.6), rnd(-0.5, 0.5)); g.add(m); } return g; }
    if (type === 'shell') {
      const g = new THREE.Group();
      if (!make.shell) {
        make.shell = new THREE.LatheGeometry([[0, 1.9], [0.16, 1.7], [0.42, 1.15], [0.55, 0.5], [0.55, -0.7], [0.4, -1.3], [0.3, -1.5], [0, -1.5]].map((p) => new THREE.Vector2(p[0], p[1])), 18); make.shell.rotateZ(-Math.PI / 2);
        make.olive = new THREE.MeshStandardMaterial({ color: 0x4a4e36, metalness: 0.4, roughness: 0.55 }); make.tip = new THREE.MeshStandardMaterial({ color: 0xc8341c, roughness: 0.5, emissive: 0xff3010, emissiveIntensity: 0.4 });
        make.fin = new THREE.BoxGeometry(0.8, 1.5, 0.06); make.band = new THREE.CylinderGeometry(0.57, 0.57, 0.22, 18); make.band.rotateZ(Math.PI / 2);
      }
      g.add(new THREE.Mesh(make.shell, make.olive));
      const band = new THREE.Mesh(make.band, make.tip); band.position.x = 0.55; g.add(band);
      for (const a of [0, Math.PI / 2]) { const f = new THREE.Mesh(make.fin, make.olive); f.position.x = -1.5; f.rotation.x = a; g.add(f); }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      return g;
    }
    return null;
  };
  V.showHand = function (L, want) { return L.act === 'medals' && L.t > 0.72 && L.t < RH.LEADER_MEDALS.at + 0.02 ? 'medals' : want; };
  // In the air: medals spin flat on a trail of gold, shells come down nose first and whistle.
  V.showThrown = function (o, f, dt) {
    const p = f.root.position;
    if (o.type === 'medal') {
      f.root.rotation.set(0.35, o.t * (o.spin || 14), 0.2, 'YXZ');
      this.glows.add(p.x, p.y, p.z, rnd(-0.4, 0.4), rnd(-0.4, 0.4), rnd(-0.4, 0.4), { color: 0xffb030, size: 1.5, end: 0.1, life: 0.35 });
      if (Math.random() < 0.6) this.sparks.add(p.x, p.y, p.z, rnd(-3, 3), rnd(-2, 2), rnd(-3, 3), { color: 0xffe08a, life: 0.4, len: 0.05 });
      return true;
    }
    if (o.type === 'shell') {
      const vz = o.vz - RH.LEADER_G * o.t;
      f.root.rotation.set(0, -Math.atan2(o.vy, o.vx), Math.atan2(vz, Math.hypot(o.vx, o.vy)), 'YZX');
      f.root.visible = o.t > 0.02;
      this.smoke.add(p.x, p.y, p.z, rnd(-0.3, 0.3), 1, rnd(-0.3, 0.3), { color: 0xa8a49a, size: 0.7, end: 2.6, life: 1.1, alpha: 0.45, drag: 1 });
      if (o.T - o.t < 0.5 && !f.cry) { f.cry = 1; this.noise('lfall', 0.8); }
      return true;
    }
    return false;
  };

  // ---------- light on the ground and in the air ----------
  const FADE_V = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  // A blade of light: white-hot along its cutting edge, bleeding red behind it, thinning out at both ends.
  const EDGE_F = `
uniform float alpha, time; uniform vec3 hot, cold; varying vec2 vUv;
void main() {
  float ends = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x), up = 1.0 - vUv.y;
  float s = 0.75 + 0.25 * sin(vUv.x * 60.0 + time * 30.0) * sin(vUv.x * 23.0 - time * 17.0);
  vec3 c = mix(cold, hot, up * up) * (0.35 + 1.5 * pow(up, 3.0)) * s;
  gl_FragColor = vec4(c * alpha * ends * (0.25 + 0.75 * up), 1.0);
  #include <colorspace_fragment>
}`;
  // The ribbon behind the sabre: bright at the point and right behind the blade, gone at its far end.
  const TAIL_F = `
uniform float alpha; uniform vec3 hot, cold; varying vec2 vUv;
void main() {
  float up = 1.0 - vUv.y, old = 1.0 - vUv.x;
  float k = old * old * (0.05 + 0.26 * up * up + 0.5 * smoothstep(0.9, 1.0, up));
  gl_FragColor = vec4(mix(cold, hot, old * up) * k * alpha, 1.0);
  #include <colorspace_fragment>
}`;
  // The chop: a crescent on edge, its front bowed and swept back to a point, burning out behind it in streaks.
  const FIN_F = `
uniform float alpha, time; uniform vec3 hot, cold; varying vec2 vUv;
void main() {
  float y = vUv.y, front = 0.97 - 0.62 * pow(y, 2.2) - 0.05 * (1.0 - y) * (1.0 - y), d = front - vUv.x;
  float aa = fwidth(d) + 0.004, body = smoothstep(0.0, aa * 2.0, d);
  float deep = mix(0.62, 0.10, y);
  float fall = clamp(1.0 - d / deep, 0.0, 1.0);
  float streak = 0.62 + 0.38 * sin(y * 46.0 + d * 9.0 + time * 9.0) * sin(y * 17.0 - time * 13.0);
  float edge = exp(-d * 34.0), glow = fall * fall * mix(streak, 1.0, edge);
  float tip = smoothstep(1.0, 0.86, y);
  vec3 c = cold * glow * 0.95 + hot * (edge * 1.25 + pow(fall, 6.0) * 0.35);
  gl_FragColor = vec4(c * body * tip * alpha, 1.0);
  #include <colorspace_fragment>
}`;
  const edgeMat = (THREE, hot, cold, frag) => new THREE.ShaderMaterial({ uniforms: { alpha: { value: 1 }, time: { value: 0 }, hot: { value: new THREE.Color(hot) }, cold: { value: new THREE.Color(cold) } }, vertexShader: FADE_V, fragmentShader: frag || EDGE_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });

  // An arc running out over the ground: what: 'slash' | 'chop' | 'clap'. Its reach in time is the sim's own.
  V.addArc = function (what, e, speed) {
    const THREE = this.THREE, M = RH.M, g = new THREE.Group(), th0 = Math.PI / 2 - e.a - e.half, arc = e.half * 2;
    const mats = [], put = (geo, m) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = 7; g.add(o); mats.push(m); return o; };
    const hot = what === 'clap' ? 0xfff2d8 : 0xffffff, cold = what === 'clap' ? 0xc8a878 : 0xff2a10;
    const tall = what === 'chop' ? 1.6 : what === 'clap' ? 5 : 0.95;
    const wall = new THREE.CylinderGeometry(1, what === 'slash' ? 1.012 : 1, 1, 48, 1, true, th0, arc); wall.translate(0, 0.5, 0);
    // A flat tail on the ground behind the edge.
    const flat = new THREE.RingGeometry(what === 'chop' ? 0.8 : 0.93, 1, 48, 1, -e.a - e.half, arc); flat.rotateX(-Math.PI / 2);
    const uv = flat.attributes.uv, fp = flat.attributes.position;
    for (let i = 0; i < uv.count; i++) { const r = Math.hypot(fp.getX(i), fp.getZ(i)), a = Math.atan2(fp.getZ(i), fp.getX(i)); uv.setXY(i, clamp(Math.atan2(Math.sin(a - e.a), Math.cos(a - e.a)) / arc + 0.5, 0, 1), r > 0.99 ? 0 : 1); }
    const A = put(wall, edgeMat(THREE, hot, cold)), B = put(flat, edgeMat(THREE, hot, cold));
    B.position.y = 0.07;
    let fin = null;
    if (what === 'chop') {
      // The chop itself: one tall blade standing on edge, running straight ahead.
      const s = new THREE.PlaneGeometry(9, 11, 1, 1); s.translate(-4.3, 5.5, 0);
      fin = put(s, edgeMat(THREE, 0xffffff, 0xff3a14, FIN_F)); fin.rotation.y = -e.a;
    }
    g.position.set(e.x * M, (e.z && what === 'clap' ? 0 : 0) + 0.02, e.y * M);
    this.scene.add(g);
    (this.arcs || (this.arcs = [])).push({ g, A, B, fin, mats, what, tall, a: e.a, half: e.half, x: e.x * M, z: e.y * M, r: (e.from || 300) * M, speed: speed * M, reach: (e.reach || e.r) * M, r0: (e.from || 300) * M, puff: 0 });
  };
  V.stepArcs = function (game, dt) {
    const list = this.arcs || [];
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      c.r += c.speed * dt;
      if (c.r > c.reach) { this.scene.remove(c.g); c.g.children.forEach((o) => o.geometry.dispose()); c.mats.forEach((m) => m.dispose()); list.splice(i, 1); continue; }
      const k = (c.r - c.r0) / (c.reach - c.r0), al = Math.min(1, (1 - k) * 3) * (c.what === 'clap' ? 0.55 * (1 - k) + 0.1 : 1);
      c.A.scale.set(c.r, c.tall * (c.what === 'clap' ? 1 + 0.8 * k : 1), c.r); c.B.scale.set(c.r, 1, c.r);
      if (c.fin) c.fin.position.set(Math.cos(c.a) * c.r, 0, Math.sin(c.a) * c.r);
      c.mats.forEach((m, j) => { m.uniforms.alpha.value = al * (j === 1 ? 0.6 : 1); m.uniforms.time.value += dt; });
      // Dust and sparks torn up all along the edge.
      c.puff += dt * (c.what === 'clap' ? 150 : c.what === 'chop' ? 110 : 90);
      while (c.puff >= 1) {
        c.puff -= 1;
        const a = c.a + rnd(-c.half, c.half), x = c.x + Math.cos(a) * c.r, z = c.z + Math.sin(a) * c.r, v = c.speed * 0.35;
        this.smoke.add(x, rnd(0.1, 0.5), z, Math.cos(a) * v * rnd(0.3, 1), rnd(0.6, 3), Math.sin(a) * v * rnd(0.3, 1), { color: 0xb8a688, size: rnd(0.8, 1.8), end: rnd(3, 5.5), life: rnd(0.6, 1.3), alpha: 0.42, drag: 2 });
        if (c.what !== 'clap' && Math.random() < 0.6) this.sparks.add(x, 0.3, z, Math.cos(a) * v * 0.6 + rnd(-3, 3), rnd(2, 9), Math.sin(a) * v * 0.6 + rnd(-3, 3), { color: Math.random() < 0.5 ? 0xff7030 : 0xffd080, life: rnd(0.3, 0.7), len: 0.07 });
      }
      if (c.what === 'chop') { c.scar = (c.scar || 0) - c.speed * dt; if (c.scar < 0) { c.scar = 3.4; this.fx.decal(c.x + Math.cos(c.a) * c.r, 0.03, c.z + Math.sin(c.a) * c.r, 0, 1, 0, rnd(3, 4.4), true, undefined, 0.7, true); } }
      for (const p of game.players) if (p.alive && Math.abs(Math.hypot(p.x * RH.M - c.x, p.y * RH.M - c.z) - c.r) < 3 && Math.abs(Math.atan2(Math.sin(Math.atan2(p.y * RH.M - c.z, p.x * RH.M - c.x) - c.a), Math.cos(Math.atan2(p.y * RH.M - c.z, p.x * RH.M - c.x) - c.a))) < c.half) this.shakeK = Math.max(this.shakeK, 0.9);
    }
  };

  // The lane of a charge: a red strip with arrows running along it, until he has been down it.
  V.addStrip = function (e) {
    const THREE = this.THREE, M = RH.M, len = e.len * M, w = e.w * 2 * M;
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, a: { value: 1 }, len: { value: len / w }, u: { value: 0 } }, vertexShader: FADE_V, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fragmentShader: `
uniform float t, a, len, u; varying vec2 vUv;
void main() {
  float y = abs(vUv.y - 0.5) * 2.0, x = vUv.x * len;
  float edge = smoothstep(0.93, 0.965, y), fill = 0.12 + 0.12 * step(vUv.x, u);
  float ch = fract(x * 0.9 + y * 0.45 - t * 1.6), arrow = smoothstep(0.0, 0.06, ch) * smoothstep(0.34, 0.28, ch) * step(y, 0.72);
  float ends = smoothstep(0.0, 0.02, vUv.x) * smoothstep(1.0, 0.93, vUv.x);
  gl_FragColor = vec4(vec3(1.0, 0.13, 0.04) * (edge * 0.95 + fill + arrow * 0.5) * a * ends, 1.0);
  #include <colorspace_fragment>
}` });
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2); geo.translate(0.5, 0, 0);
    const g = new THREE.Mesh(geo, m); g.scale.set(len, 1, w); g.position.set(e.x * M, 0.08, e.y * M); g.rotation.y = -Math.atan2(e.uy, e.ux); g.renderOrder = 6;
    this.scene.add(g);
    (this.strips || (this.strips = [])).push({ g, m, geo, t: 0, load: e.t, T: e.T });
  };

  // The ribbon the blade leaves in the air: from its middle to its point, for the last few hundredths of a second.
  const LINKS = 44, SUB = 4;
  V.trail = function (dt, on) {
    const THREE = this.THREE;
    let r = this.ribbon;
    if (!r) {
      if (!on) return;
      const g = new THREE.BufferGeometry(), pos = new Float32Array(LINKS * 6), uv = new Float32Array(LINKS * 4), idx = [];
      for (let i = 0; i < LINKS; i++) { uv[i * 4] = uv[i * 4 + 2] = i / (LINKS - 1); uv[i * 4 + 1] = 1; uv[i * 4 + 3] = 0; if (i < LINKS - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = edgeMat(THREE, 0xffd9a8, 0xff4a18, TAIL_F), mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = 7; this.scene.add(mesh);
      r = this.ribbon = { g, pos, m, mesh, a: new THREE.Vector3(), b: new THREE.Vector3(), la: new THREE.Vector3(), lb: new THREE.Vector3(), va: new THREE.Vector3(), vb: new THREE.Vector3(), fresh: true, k: 0 };
    }
    if (r.home !== this.scene) { r.home = this.scene; this.scene.add(r.mesh); }
    if (on) {
      this.blade.localToWorld(r.a.set(0, -0.3, 0.03)); this.blade.localToWorld(r.b.set(0, -0.67, 0.13));
      if (r.fresh) { for (let i = 0; i < LINKS; i++) { r.a.toArray(r.pos, i * 6); r.b.toArray(r.pos, i * 6 + 3); } r.fresh = false; r.k = 0; r.va.set(0, 0, 0); r.vb.set(0, 0, 0); r.la.copy(r.a); r.lb.copy(r.b); }
      // Several links a frame, along a curve that goes on from the last one, so a fast cut bends instead of breaking.
      const curve = (from, to, vel, o, h) => {
        const h2 = h * h, h3 = h2 * h, A = 2 * h3 - 3 * h2 + 1, B = h3 - 2 * h2 + h, C = 3 * h2 - 2 * h3, D = h3 - h2;
        for (const [i, k] of [[0, 'x'], [1, 'y'], [2, 'z']]) r.pos[o + i] = A * from[k] + B * vel[k] + C * to[k] + D * (to[k] - from[k]);
      };
      for (let j = 1; j <= SUB; j++) { r.pos.copyWithin(6, 0, (LINKS - 1) * 6); curve(r.la, r.a, r.va, 0, j / SUB); curve(r.lb, r.b, r.vb, 3, j / SUB); }
      r.va.subVectors(r.a, r.la); r.vb.subVectors(r.b, r.lb);
      const sp = dt > 0 ? r.b.distanceTo(r.lb) / dt : 0;
      r.k += (clamp((sp - 25) / 90, 0, 1) - r.k) * Math.min(1, dt * 18);
      r.la.copy(r.a); r.lb.copy(r.b);
      r.g.attributes.position.needsUpdate = true;
    } else { r.k = 0; r.fresh = true; }
    r.m.uniforms.alpha.value = r.k * 0.9; r.m.uniforms.time.value += dt;
    r.mesh.visible = r.k > 0.02;
  };

  // A shot out of both eyes: there and gone.
  V.zap = function (x, z) {
    const THREE = this.THREE, add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
    const g = new THREE.Group(), to = new THREE.Vector3(x, 0.1, z), up = new THREE.Vector3(0, 1, 0), geo = (make.ray || (make.ray = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0)));
    const mats = [new THREE.MeshBasicMaterial(Object.assign({ color: new THREE.Color(4, 1.6, 1) }, add)), new THREE.MeshBasicMaterial(Object.assign({ color: 0xff2008, opacity: 0.4 }, add))];
    for (const sx of [-1, 1]) {
      const eye = this.rig.head.localToWorld(new THREE.Vector3(sx * 0.036, 0.113, 0.1)), d = to.clone().sub(eye), len = d.length(), b = new THREE.Group();
      b.position.copy(eye); b.quaternion.setFromUnitVectors(up, d.normalize());
      mats.forEach((m, i) => { const c = new THREE.Mesh(geo, m); c.scale.set(i ? 0.75 : 0.2, len, i ? 0.75 : 0.2); c.userData.w = i ? 0.75 : 0.2; b.add(c); });
      g.add(b);
    }
    this.scene.add(g);
    (this.zaps || (this.zaps = [])).push({ g, mats, t: 0 });
  };

  // ---------- events ----------
  const marks = (RH.leaderMarks = []);
  V.showEvent = function (game, e) {
    const M = RH.M, fx = this.fx, x = e.x * M, z = e.y * M, THREE = this.THREE;
    const hands = () => { const a = this.rig.arms[0].grip.getWorldPosition(new THREE.Vector3()), b = this.rig.arms[1].grip.getWorldPosition(new THREE.Vector3()); return a.add(b).multiplyScalar(0.5); };
    switch (e.type) {
      case 'lrip': {
        const p = this.rig.torso.localToWorld(new THREE.Vector3(0.08, 0.3, 0.16));
        for (let i = 0; i < 40; i++) this.sparks.add(p.x, p.y, p.z, rnd(-7, 7), rnd(-3, 7), rnd(-7, 7), { color: i % 3 ? 0xffd070 : 0x9a8a70, life: rnd(0.5, 1.4), len: 0.08 });
        this.glows.add(p.x, p.y, p.z, 0, 0, 0, { color: 0xffb040, size: 5, end: 0.5, life: 0.3 });
        break;
      }
      case 'lpop':
        fx.explosion(x, 1.1, z, 2.6, true);
        fx.decal(x, 0.03, z, 0, 1, 0, 7, true);
        this.dust(x, 0, z, 16, 7, 4, 2, 0x8a7a60);
        for (let i = 0; i < 34; i++) { const a = Math.random() * TAU, v = rnd(4, 15); this.sparks.add(x, 0.6, z, Math.cos(a) * v, rnd(3, 13), Math.sin(a) * v, { color: i % 3 ? 0xffc850 : 0xffffff, life: rnd(0.4, 1.1), len: 0.08 }); }
        this.shake(game, x, z, 0.8, 50);
        break;
      case 'lclap': {
        const p = hands();
        this.addArc('clap', { x: this.x / M, y: this.z / M, a: e.a, half: e.half, from: 260, reach: e.r }, 5200);
        fx.light(p.x, p.y, p.z, 0xffe0b0, 160, 0.25);
        this.glows.add(p.x, p.y, p.z, 0, 0, 0, { color: 0xffe8c0, size: 9, end: 1, life: 0.25 });
        for (let i = 0; i < 60; i++) { const a = Math.random() * TAU, v = rnd(6, 24); this.sparks.add(p.x, p.y, p.z, Math.cos(a) * v, Math.sin(a) * v, rnd(-4, 4), { color: i % 2 ? 0xffd890 : 0xa89070, life: rnd(0.3, 0.9), len: 0.09 }); }
        for (let i = 0; i < 90; i++) { const a = e.a + rnd(-e.half, e.half), r = rnd(6, 40), v = rnd(12, 30); this.smoke.add(this.x + Math.cos(a) * r, rnd(0, 1.5), this.z + Math.sin(a) * r, Math.cos(a) * v, rnd(0.4, 3), Math.sin(a) * v, { color: 0xb8a688, size: rnd(1.5, 3), end: rnd(5, 9), life: rnd(1, 2.2), alpha: 0.5, drag: 1.4 }); }
        this.shake(game, x, z, 2.2, 90); this.hit(0.6);
        break;
      }
      case 'lraid':
        this.eyeFlare = Math.max(this.eyeFlare || 0, 1.5);
        break;
      case 'lpluck':
        this.dust(x, 0, z, 60, 12, 5, 3.2);
        fx.wave(x, 0.15, z, 13, 0.45);
        fx.decal(x, 0.03, z, 0, 1, 0, 10, true);
        for (let i = 0; i < 40; i++) { const a = Math.random() * TAU; this.sparks.add(x, 0.4, z, Math.cos(a) * rnd(3, 13), rnd(4, 16), Math.sin(a) * rnd(3, 13), { color: 0xb09878, life: rnd(0.5, 1.4), len: 0.08 }); }
        this.shake(game, x, z, 1.8, 90); this.hit(1);
        break;
      case 'lstrip': this.addStrip(e); this.eyeFlare = 2.4; marks.push({ e, t: 0, T: e.T, draw(h, pane, g, P, Q) { h.mapXY(pane, e.x, e.y, P); h.mapXY(pane, e.x + e.ux * e.len, e.y + e.uy * e.len, Q); g.strokeStyle = 'rgba(255,50,20,.55)'; g.lineWidth = Math.max(4, h.mapLen(pane, e.w * 2)); g.beginPath(); g.moveTo(P.x, P.y); g.lineTo(Q.x, Q.y); g.stroke(); } }); break;
      case 'lskid':
        this.dust(x, 0, z, 90, 12, 3, 3.4);
        for (let i = 0; i < 70; i++) { const s = rnd(-7, 7), v = rnd(8, 24); this.sparks.add(x - e.uy * s, 0.3, z + e.ux * s, e.ux * v + rnd(-3, 3), rnd(1, 8), e.uy * v + rnd(-3, 3), { color: i % 2 ? 0xffb050 : 0xff7020, life: rnd(0.3, 0.9), len: 0.09 }); }
        for (let i = 0; i < 40; i++) { const v = rnd(10, 26), s = rnd(-8, 8); this.smoke.add(x - e.uy * s, 0.4, z + e.ux * s, e.ux * v, rnd(0.5, 3), e.uy * v, { color: 0xb8a688, size: rnd(1.5, 3), end: rnd(6, 10), life: rnd(1.2, 2.4), alpha: 0.5, drag: 1.4 }); }
        this.shake(game, x, z, 1.8, 110);
        break;
      case 'ldraw': {
        const p = this.rig.sabre.getWorldPosition(new THREE.Vector3());
        for (let i = 0; i < 26; i++) this.sparks.add(p.x, p.y + 1, p.z, rnd(-4, 4), rnd(2, 10), rnd(-4, 4), { color: i % 2 ? 0xffe0a0 : 0xffffff, life: rnd(0.3, 0.8), len: 0.07 });
        break;
      }
      case 'lslash':
        this.addArc(e.tall ? 'chop' : 'slash', { x: e.x, y: e.y, a: e.a, half: e.half, from: e.from, reach: e.reach }, e.speed);
        fx.light(x + Math.cos(e.a) * 12, 3, z + Math.sin(e.a) * 12, 0xff6030, 120, 0.25);
        if (e.tall) { const px = x + Math.cos(e.a) * 17, pz = z + Math.sin(e.a) * 17; this.dust(px, 0, pz, 60, 9, 6, 3.2); fx.wave(px, 0.15, pz, 12, 0.4); fx.decal(px, 0.03, pz, 0, 1, 0, 11, true); this.hit(1.6); }
        this.shake(game, x, z, e.tall ? 2.4 : 1.1, 110);
        marks.push({ e, t: 0, T: (e.reach - e.from) / e.speed, draw(h, pane, g, P) { const r = h.mapLen(pane, e.from + e.speed * this.t); h.mapXY(pane, e.x, e.y, P); const a = h.mapAngle ? h.mapAngle(pane, e.a) : null; if (a === null) return; g.strokeStyle = 'rgba(255,120,60,.95)'; g.lineWidth = 2.5; g.beginPath(); g.arc(P.x, P.y, r, a - e.half, a + e.half); g.stroke(); } });
        break;
      case 'lzap': {
        this.zap(x, z);
        fx.light(x, 1.2, z, 0xff3010, 60, 0.18);
        fx.decal(x, 0.03, z, 0, 1, 0, rnd(4, 5.5), true, undefined, 0.8, true);
        fx.wave(x, 0.12, z, 5.5, 0.35);
        this.glows.add(x, 0.6, z, 0, 1, 0, { color: 0xff4018, size: 6, end: 0.4, life: 0.35 });
        for (let i = 0; i < 30; i++) { const a = Math.random() * TAU, v = rnd(3, 12); this.sparks.add(x, 0.3, z, Math.cos(a) * v, rnd(3, 13), Math.sin(a) * v, { color: i % 2 ? 0xff6020 : 0xffc060, life: rnd(0.3, 0.8), len: 0.07 }); }
        this.dust(x, 0, z, 9, 4, 4, 1.8, 0x4a4038);
        this.shake(game, x, z, 0.8, 45);
        break;
      }
      case 'lclink': {
        const p = hands();
        for (let i = 0; i < 12; i++) this.sparks.add(p.x, p.y, p.z, rnd(-6, 6), rnd(-2, 6), rnd(-6, 6), { color: i % 2 ? 0xffd890 : 0xa89070, life: rnd(0.3, 0.8), len: 0.07 });
        break;
      }
      case 'lcrackle':
        // Grit that sat in the joints for years comes down.
        for (const a of this.rig.arms) { const p = a.shoulder.getWorldPosition(new THREE.Vector3()); for (let i = 0; i < 16; i++) this.sparks.add(p.x + rnd(-1.5, 1.5), p.y, p.z + rnd(-1.5, 1.5), rnd(-1.5, 1.5), rnd(-1, 2), rnd(-1.5, 1.5), { color: i % 2 ? 0x8a7a60 : 0x6a5a44, life: rnd(1.2, 2.8), len: 0.14 }); this.smoke.add(p.x, p.y, p.z, 0, -0.5, 0, { color: 0x9a8a70, size: 1.6, end: 5, life: 2, alpha: 0.4, drag: 1.4, gravity: 0.3 }); }
        break;
      default: break;
    }
  };

  // ---------- every frame ----------
  V.show = function (game, L, dt) {
    const act = L ? L.act : '', t = L ? L.t : 0, T = L ? L.T || 1 : 1, u = t / T, rig = this.rig;
    this.stepArcs(game, dt);
    for (let i = marks.length - 1; i >= 0; i--) { marks[i].t += dt; if (marks[i].t > marks[i].T || !L) marks.splice(i, 1); }
    for (let i = (this.strips || []).length - 1; i >= 0; i--) {
      const s = this.strips[i], q = s.m.uniforms;
      s.t += dt;
      if (s.t > s.T || (L && act !== 'charge' && s.t > 0.3)) { this.scene.remove(s.g); s.m.dispose(); s.geo.dispose(); this.strips.splice(i, 1); continue; }
      const k = clamp(s.t / s.load, 0, 1);
      q.t.value += dt * (1 + 2.5 * k); q.u.value = k;
      q.a.value = s.t < s.load ? 0.75 + 0.25 * Math.sin(s.t * (10 + 24 * k)) : 0.9 * (1 - smooth((s.t - s.load) / (s.T - s.load)));
    }
    for (let i = (this.zaps || []).length - 1; i >= 0; i--) {
      const s = this.zaps[i], k = 1 - (s.t += dt) / 0.2;
      if (k <= 0) { this.scene.remove(s.g); s.mats.forEach((m) => m.dispose()); this.zaps.splice(i, 1); continue; }
      s.g.traverse((o) => { if (o.isMesh) { o.scale.x = o.scale.z = o.userData.w * k; } });
    }
    // The sabre: out of its scabbard, in the hand.
    const out = (act === 'sabre' && t > 0.36 && t < T - 0.16) || (act === 'flourish' && u > 0.11 && u < 0.94);
    if (out && !this.blade) { this.blade = blade(this.THREE); rig.arms[0].grip.add(this.blade); }
    if (this.blade && this.blade.visible !== out) this.blade.visible = out;
    if (rig.hilt) rig.hilt.scale.setScalar(out ? 0.001 : 1);
    if (out) {
      make.steel.emissiveIntensity = act === 'sabre' ? 0.04 + 0.22 * Math.max(...RH.LEADER_SABRE.cuts.map((c) => bump(t - c, 0.45))) : 0.05;
      this.blade.updateWorldMatrix(true, true);
    }
    this.trail(dt, out);
    if (!L) return;
    // Steam from the nose before he charges; dust and grit off him while he runs.
    if (act === 'charge') {
      const p = rig.head.localToWorld(this.tmpV.set(0, 0.06, 0.14)), a = this.ryaw;
      if (t < RH.LEADER_CHARGE.load && Math.sin(t * 9) > 0.2) for (const s of [-1, 1]) this.smoke.add(p.x, p.y, p.z, Math.sin(a) * 9 + Math.cos(a) * s * 3, -4, Math.cos(a) * 9 - Math.sin(a) * s * 3, { color: 0xe8e4dc, size: 0.8, end: 4, life: 0.7, alpha: 0.5, drag: 2.5 });
      else if (Math.random() < dt * 50) this.smoke.add(this.x + rnd(-6, 6), rnd(0.5, 6), this.z + rnd(-6, 6), rnd(-2, 2), rnd(0.5, 3), rnd(-2, 2), { color: 0xb8a688, size: 2, end: 7, life: 1.6, alpha: 0.4, drag: 1.2 });
    }
    // His eyes load up before each shot.
    if (act === 'salvo' && t < RH.LEADER_SALVO.at + (L.shots || 5) * RH.LEADER_SALVO.gap && Math.random() < dt * 40) for (const s of [-1, 1]) { const p = rig.head.localToWorld(this.tmpV.set(s * 0.036, 0.113, 0.11)); this.glows.add(p.x, p.y, p.z, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), { color: 0xff3010, size: 1.6, end: 0.1, life: 0.2 }); }
    if (act === 'leap' && L.z > 60) for (let i = 0; i < 2; i++) this.smoke.add(this.x + rnd(-5, 5), this.h + rnd(0, 8), this.z + rnd(-5, 5), 0, rnd(-2, 1), 0, { color: 0xa89878, size: 1.4, end: 5, life: 1.2, alpha: 0.35, drag: 1 });
  };
  V.showHome = function () {
    for (const c of this.arcs || []) this.scene.remove(c.g);
    for (const s of this.strips || []) this.scene.remove(s.g);
    for (const s of this.zaps || []) this.scene.remove(s.g);
    this.arcs = []; this.strips = []; this.zaps = []; marks.length = 0;
    if (this.blade) this.blade.visible = false;
    if (this.rig.hilt) this.rig.hilt.scale.setScalar(1);
    if (this.ribbon) { this.ribbon.fresh = true; this.ribbon.mesh.visible = false; }
  };

  // ---------- sounds ----------
  if (RH.leaderSounds) {
    const { LS, HUGE } = RH.leaderSounds;
    Object.assign(HUGE, { lclap: 1, lwhistle: 1, lraid: 1, lslash: 1 });
    Object.assign(LS, {
      lrip(v, pan, dl) { this.wet = 0.4; for (let i = 0; i < 5; i++) this.tone(0.14 * v, 0.35, 1500 + i * 420 + Math.random() * 200, 1300 + i * 400, 'triangle', pan, dl + i * 0.05); this.hiss(0.5 * v, 0.35, 2600, 'bandpass', pan, 1.5, dl); },
      lpop(v, pan, dl) { this.wet = 0.4; this.hiss(0.7 * v, 0.1, 4200, 'lowpass', pan, 0, dl); this.tone(0.6 * v, 0.6, 95, 32, 'sine', pan, dl); this.hiss(0.4 * v, 0.7, 800, 'lowpass', pan, 0, dl); this.tone(0.12 * v, 0.9, 2100, 2000, 'triangle', pan, dl + 0.02); },
      lclap(v, pan, dl) { this.wet = 0.75; this.hiss(1 * v, 0.09, 5200, 'lowpass', pan, 0, dl); this.tone(0.9 * v, 1.6, 90, 24, 'sine', pan, dl); this.tone(0.3 * v, 2.2, 310, 300, 'triangle', pan, dl); this.tone(0.2 * v, 2.0, 463, 455, 'triangle', pan, dl); this.hiss(0.8 * v, 1.5, 700, 'lowpass', pan, 0, dl + 0.05); },
      lclink(v, pan, dl) { this.wet = 0.6; this.hiss(0.35 * v, 0.05, 3800, 'bandpass', pan, 1, dl); this.tone(0.3 * v, 0.7, 330, 320, 'triangle', pan, dl); this.tone(0.16 * v, 0.6, 497, 490, 'triangle', pan, dl); this.tone(0.3 * v, 0.2, 120, 60, 'sine', pan, dl); },
      lwhistle(v, pan, dl) { this.wet = 0.6; for (const [d, f] of [[0, 1250], [0.42, 1250], [0.84, 1660]]) { this.tone(0.2 * v, 0.34, f, f * 1.04, 'square', pan, dl + d, 0.02); this.hiss(0.12 * v, 0.34, 2400, 'bandpass', pan, 4, dl + d); } },
      lraid(v, pan, dl) { this.wet = 0.6; this.tone(0.22 * v, 3.4, 92, 118, 'sawtooth', pan, dl, 1.2); this.tone(0.2 * v, 3.4, 97, 122, 'sawtooth', pan, dl, 1.2); this.hiss(0.25 * v, 3.2, 500, 'bandpass', pan, 1, dl); },
      lfall(v, pan, dl) { this.tone(0.14 * v, 0.55, 1900, 620, 'sine', pan, dl, 0.05); },
      lpluck(v, pan, dl) { this.wet = 0.5; this.tone(0.9 * v, 0.9, 66, 24, 'sine', pan, dl); this.hiss(0.7 * v, 0.5, 700, 'lowpass', pan, 0, dl); this.hiss(0.5 * v, 0.7, 900, 'bandpass', pan, 1.2, dl + 0.25); },
      lstrip(v, pan, dl) { this.wet = 0.6; this.tone(0.45 * v, 1, 58, 128, 'sawtooth', pan, dl, 0.7); for (const d of [0.1, 0.5]) this.hiss(0.6 * v, 0.32, 520, 'bandpass', pan, 0.9, dl + d); this.hiss(0.3 * v, 0.9, 260, 'lowpass', pan, 0, dl); },
      lskid(v, pan, dl) { this.wet = 0.5; this.hiss(0.8 * v, 1.0, 900, 'bandpass', pan, 0.8, dl); this.tone(0.35 * v, 0.9, 240, 70, 'sawtooth', pan, dl, 0.02); this.hiss(0.6 * v, 1.2, 320, 'lowpass', pan, 0, dl); },
      ldraw(v, pan, dl) { this.wet = 0.5; this.hiss(0.45 * v, 0.5, 5200, 'bandpass', pan, 3, dl); this.tone(0.2 * v, 1.3, 1900, 2500, 'triangle', pan, dl + 0.12, 0.04); this.tone(0.12 * v, 1.2, 2870, 3300, 'sine', pan, dl + 0.14, 0.04); },
      lslash(v, pan, dl, ev) { this.wet = 0.5; this.hiss(0.9 * v, 0.42, 1300, 'bandpass', pan, 0.9, dl); this.tone(0.22 * v, 0.5, 2300, 900, 'triangle', pan, dl); this.tone(0.4 * v, 0.7, 120, 40, 'sawtooth', pan, dl); if (ev && ev.tall) { this.tone(1 * v, 1.3, 58, 18, 'sine', pan, dl); this.hiss(0.9 * v, 1.2, 480, 'lowpass', pan, 0, dl); } },
      lzap(v, pan, dl) { this.wet = 0.4; this.tone(0.4 * v, 0.22, 1700, 180, 'sawtooth', pan, dl); this.hiss(0.6 * v, 0.16, 3600, 'bandpass', pan, 0.9, dl); this.tone(0.6 * v, 0.5, 100, 34, 'sine', pan, dl + 0.02); this.hiss(0.35 * v, 0.6, 700, 'lowpass', pan, 0, dl); },
      lcrackle(v, pan, dl) { this.wet = 0.55; for (let i = 0; i < 7; i++) this.hiss(0.4 * v, 0.05, 1200 + Math.random() * 1800, 'bandpass', pan, 3, dl + i * 0.09 + Math.random() * 0.05); this.tone(0.25 * v, 1.2, 70, 46, 'sawtooth', pan, dl, 0.3); },
    });
  }
  RH.leaderSay = { medals: 'Medals incoming · keep moving', clap: 'Get out of the wedge, or lie down', leap: 'He jumps · get off the ring', raid: 'Air raid on you · run across the line', pluck: 'Get out from under his hand', charge: 'He charges · off the lane', sabre: 'Sabre · jump two cuts, step aside for the third', salvo: 'His eyes snap at you · keep changing direction' };
})(globalThis.RH = globalThis.RH || {});
