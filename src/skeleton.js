// The fighter's skeleton as numbers: where every joint is for a given player state.
// Pure maths (no DOM, no THREE), so the sim in node and the drawn body share one pose.
// Units are sim units (40 = 1 m), z up, the body faces +x at aim 0 and +y is its right.
//
//   RH.skeleton.REST            the neutral standing joint table
//   RH.skeleton.create()        a reusable pose record (allocate once, reuse every frame)
//   RH.skeleton.pose(p, out)    fills out from a player; returns out (out.alive false when dead)
//   RH.skeleton.drivers(p, d)   the raw animation drivers for p (the body smooths these)
//   RH.skeleton.solve(p, d, out) joints from drivers; pose(p) = solve(p, drivers(p))
//
// Every joint in out is a [x, y, z] array in world sim units. Frames are unit vectors.
(function (RH) {
  'use strict';

  const REST = {
    foot: 0, ankle: 4, knee: 20, hip: 38, hipSide: 4.5, pelvis: 40, chest: 52,
    shoulder: 58, shoulderSide: 8.5, neck: 61, head: 67, headR: 5.6,
    thigh: 18, shin: 16, upperArm: 12.4, foreArm: 10.8, footLen: 8, heel: 2.2,
  };

  const JOINTS = ['pelvis', 'chest', 'neck', 'head', 'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR',
    'clavL', 'shoulderL', 'elbowL', 'wristL', 'clavR', 'shoulderR', 'elbowR', 'wristR', 'gun'];
  // Frames: three axes each (x forward, y right, z up for the body parts).
  const FRAMES = ['pelvisF', 'torsoF', 'headF', 'gunF', 'handLF', 'handRF', 'footLF', 'footRF'];
  const POLES = ['kneePoleL', 'kneePoleR', 'elbowPoleL', 'elbowPoleR'];

  function create() {
    const o = { alive: false, yaw: 0 };
    for (const n of JOINTS) o[n] = [0, 0, 0];
    for (const n of FRAMES) o[n] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (const n of POLES) o[n] = [0, 0, -1];
    return o;
  }

  const SPEED = 285;
  // Gait timing shared with the sim (which integrates p.stride with the same cycle): cycle is the distance of
  // one full stride (two steps), stance the planted fraction. Both grow with the pace as they do in people:
  // short quick steps when creeping, long ones with a flight in between when running. Crouched the steps are
  // shorter; lying down the crawl has a slow cycle of its own.
  const cycleOf = (amp, low) => { const l = low || 0, k = clamp(l - 1, 0, 1); return (33 + 124 * Math.min(amp, 1.12)) * (1 - 0.24 * clamp(l, 0, 1)) * (1 - k) + 74 * k; };
  // A foot stays down for as long as the leg can follow it, and never for much over half the stride.
  const REACH = 30.5;
  const stanceOf = (amp) => Math.min(0.6, (REACH + 2.5 * smooth(0.5, 1, amp)) / cycleOf(amp, 0));
  // The planted foot lands this fraction of the stance ahead of the hip (more travel behind,
  // where the heel peels up and lengthens the leg).
  const FRONT = 0.4;
  // Stance fraction for a set of drivers: a backpedal takes shorter planted steps (no heel
  // roll to lengthen the leg behind). The body's foot locking uses this same rule.
  const stanceFor = (d) => {
    const mf = Math.cos(d.rel - d.legYaw);
    return Math.min(0.6, stanceOf(d.amp) * cycleOf(d.amp, 0) / d.cycle * (0.8 + 0.2 * smooth(-0.1, 0.6, mf)) * (1 - 0.12 * (d.crouch || 0)));
  };
  // Centre of the closed fist from the wrist, along the palm normal and towards the knuckles.
  const HAND_A = 1.2, HAND_B = 3.2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrap = (a) => { a %= Math.PI * 2; if (a > Math.PI) a -= Math.PI * 2; else if (a < -Math.PI) a += Math.PI * 2; return a; };

  // How each weapon is held. Offsets of the grip from the right shoulder in the aim frame
  // [forward, right, up] at the hip and down the sights (sim units); sup is the support hand
  // on the gun in model metres; scale is the drawn size of the gun in third person (the models
  // are built a little large for the first-person view); twist blades the chest for long guns.
  const HOLD = {
    pistol: { scale: 0.85, twist: 0.08, hip: [19.5, -8, -6.5], ads: [21, -8.4, 4.4], sup: [-0.005, -0.045, -0.03], two: true },
    ray: { scale: 0.8, twist: 0.1, hip: [19, -7.6, -6], ads: [20.5, -8.2, 3.6], sup: [0.01, -0.05, -0.035], two: true },
    smg: { scale: 0.85, twist: 0.35, hip: [10.5, -2, -4.5], ads: [10, -6.6, 3.6], sup: [0.31, 0.05, 0] },
    ar: { scale: 0.8, twist: 0.4, hip: [12, -2, -4.5], ads: [11.5, -6.7, 3.7], sup: [0.29, 0.04, 0] },
    revolver: { scale: 0.85, twist: 0.08, hip: [19.5, -8, -6.5], ads: [21, -8.4, 4.4], sup: [-0.005, -0.045, -0.03], two: true },
    burst: { scale: 0.8, twist: 0.38, hip: [13, -2, -4.5], ads: [12.5, -6.7, 3.7], sup: [0.2, 0.036, 0] },
    crossbow: { scale: 0.78, twist: 0.4, hip: [12.5, -2, -4.5], ads: [12, -6.8, 3.9], sup: [0.23, 0.034, 0] },
    shotgun: { scale: 0.78, twist: 0.42, hip: [12.5, -2, -4.5], ads: [12, -6.8, 4.2], sup: [0.27, 0.032, 0] },
    rifle: { scale: 0.74, twist: 0.42, hip: [13.5, -2, -4.5], ads: [13, -6.8, 3.8], sup: [0.3, 0.032, 0] },
    launcher: { scale: 0.78, twist: 0.35, hip: [12, -1.4, -0.2], ads: [11.5, -5.6, 1.4], sup: [0.24, -0.07, 0], vgrip: true },
    quad: { scale: 0.76, twist: 0.35, hip: [12.5, -1.8, -0.6], ads: [12, -5.6, 1], sup: [0.24, -0.075, 0], vgrip: true },
    mini: { scale: 0.76, twist: 0.3, hip: [16, -2, -9], ads: [15, -5.5, -1], sup: [0.24, -0.075, 0], vgrip: true },
    drek: { scale: 0.78, twist: 0.35, hip: [12, -1.4, -0.2], ads: [11.5, -5.6, 1.4], sup: [0.24, -0.09, 0], vgrip: true },
    stay: { scale: 0.85, twist: 0.08, hip: [19.5, -8, -6.5], ads: [21, -8.4, 4.4], sup: [-0.005, -0.045, -0.03], two: true },
    boogie: { scale: 0.9, twist: 0.05, hip: [18, -9, -6], ads: [19, -9, 0], sup: [-0.005, -0.045, -0.03], two: true },
    bottle: { scale: 0.9, twist: 0.05, hip: [18, -9, -6], ads: [19, -9, 0], sup: [-0.005, -0.045, -0.03], two: true },
    yeet: { scale: 0.8, twist: 0.1, hip: [19, -7.6, -6], ads: [20.5, -8.2, 3.6], sup: [0.01, -0.05, -0.035], two: true },
    groen: { scale: 0.8, twist: 0.35, hip: [11, -2, -4.5], ads: [10.5, -6.6, 3.6], sup: [0.2, -0.03, 0] },
    bone: { scale: 0.8, twist: 0.35, hip: [11, -2, -4.5], ads: [10.5, -6.6, 3.6], sup: [0.14, -0.04, 0] },
    // Karel the seagull, held out in front by the legs so the bird clears the chest.
    meeuw: { scale: 0.72, twist: 0.1, hip: [20, -6.5, -5], ads: [21, -7.6, 2], sup: [-0.005, -0.045, -0.03], two: true },
    knol: { scale: 0.72, twist: 0.3, hip: [9.5, -1.5, -5], ads: [9.5, -5.2, -2], sup: [0.25, -0.12, -0.01] },
  };

  // Somebody standing at a mounted gun (p.mount, src/vehicles.js seatRider), seen as standing still behind it: the machine's
  // speed is not theirs, and what they carry is put away.
  const STILL = { vx: 0, vy: 0, vz: 0, ground: true, dashT: 0, jetOn: false, reload: 0, charge: 0, stance: 0, low: 0, walk: 0, stride: 0, ads: 0, recoil: 0, swim: false, ladder: -1, switchAt: 0 };
  const still = new WeakMap();
  function mounted(p) {
    if (!p.mount || !(p.veh >= 0) || !p.alive) return p;
    let q = still.get(p);
    if (!q) { q = Object.create(p); for (const k in STILL) q[k] = STILL[k]; still.set(p, q); }
    q.aim = p.mountA; q.pitch = p.mountG; q.mount = 0; q.gunner = true;
    return q;
  }
  // Its grips, from where the gunner stands (forward, right, up): the pin 29 ahead and 51 up, the grips 16.2 behind it.
  const SPADE = { pin: [29, 51], back: 16.2, side: 5 };

  // Raw drivers straight from the player. The body keeps its own smoothed copy.
  function drivers(p, d) {
    d = d || {};
    p = mounted(p);
    d.gunner = p.gunner ? 1 : 0;
    const a = p.aim, c = Math.cos(a), s = Math.sin(a);
    const fwd = (p.vx * c + p.vy * s) / SPEED, side = (-p.vx * s + p.vy * c) / SPEED;
    const speed = Math.sqrt(fwd * fwd + side * side);
    d.aim = a; d.pitch = p.pitch || 0;
    d.fwd = fwd; d.side = side; d.amp = clamp(speed, 0, 1.4);
    d.move = smooth(0.03, 0.16, speed);
    let rel = speed > 0.05 ? Math.atan2(side, fwd) : 0;
    d.rel = rel;
    if (Math.abs(rel) > Math.PI * 0.62) rel = wrap(rel + Math.PI);
    d.legYaw = clamp(rel * 0.75, -0.95, 0.95) * d.move;
    d.cycle = cycleOf(d.amp, p.low);
    // The sim integrates the stride phase (p.stride) with this same cycle; older states fall back to walk.
    d.phase = p.stride !== undefined ? p.stride : (((p.walk || 0) / d.cycle) % 1 + 1) % 1;
    d.air = p.ground === false ? 1 : 0;
    d.vz = p.vz || 0;
    const dash = p.dashT > 0 ? 1 : 0;
    d.dash = dash;
    // A dash leans the body the way it goes: forward into it, back from it, sideways over the leading leg.
    const dF = dash && speed > 0.05 ? fwd / speed : 0, dS = dash && speed > 0.05 ? side / speed : 0;
    d.lean = clamp(fwd, -1, 1.4) * 0.22 * (dash ? 0.4 : 1) + dash * 0.24 * dF;
    d.roll = clamp(side, -1.4, 1.4) * 0.07 * (dash ? 0.5 : 1) + dash * 0.1 * dS;
    // Jetpack burning: a hero's lean into the flight (more the faster forward), a bank into a turn, and
    // the legs hanging with a slow scissor kick on the fuel's own clock (the same on every screen).
    d.jet = p.jetOn ? 1 : 0;
    d.jetT = p.jet || 0;
    d.lean += d.jet * (0.1 + 0.26 * clamp(fwd, 0, 1.3));
    d.roll += d.jet * 0.2 * clamp(side, -1, 1);
    // Swimming (the cinema's flood): the body stretches out along the water and the stroke runs on the way
    // covered. swimT counts whole strokes of the free (left) arm, 180 units each: its hand goes in on every
    // second splash of the sim (one every 90, src/tide.js), the gun's shoulder rolls down on the others.
    // swimV: speed up or down, for the dive and the push for the surface. swimW: up to the chest in it, feet
    // still on the floor.
    const wet = p.swim && !(p.veh >= 0);
    d.swim = wet && p.ground === false ? 1 : 0;
    d.swimW = wet && p.ground !== false ? 1 : 0;
    d.swimT = (p.walk || 0) / 180;
    d.swimV = d.swim ? clamp(d.vz, -60, 150) : 0;
    // Drawn body only: the clocks of the free hand (treadT, seconds) and of the legs (kickT, kicks), and the
    // arm that hauls itself over an edge when hopping out (climbK how much, climbU how far, both 0..1).
    d.treadT = 0; d.kickT = 0; d.climbK = 0; d.climbU = 0;
    // Set by solve() for the legs.
    d.swimK = 0; d.swimInc = 0; d.swimLat = 0; d.swimLeg = 0; d.swimRise = 0; d.swimSink = 0;
    d.ads = p.ads || 0;
    d.recoil = p.recoil || 0;
    // The free hand is off the gun to swim (1), or back on it to aim, shoot or reload (0).
    d.swimArm = p.reload > 0 ? 0 : 1 - clamp(Math.max(d.ads * 1.4, d.recoil * 1.6), 0, 1);
    const type = RH.heldType ? RH.heldType(p) : 'pistol';
    d.type = HOLD[type] ? type : 'smg';
    // Sprinting with the gun quiet: carried low.
    d.carry = smooth(0.78, 1, d.amp * smooth(0.2, 0.8, Math.cos(rel))) * (d.air || dash || p.reload > 0 || p.charge > 0 ? 0 : 1) * (1 - d.ads) * (1 - clamp(d.recoil * 5, 0, 1)) * (HOLD[d.type].two ? 0.5 : 1);
    const w = RH.WEAPONS && RH.WEAPONS[type];
    d.reload = p.reload > 0 && w && w.reload ? clamp(1 - p.reload / w.reload, 0, 1) : -1;
    d.squat = 0; d.flinchP = 0; d.flinchR = 0; d.flinchY = 0; d.breathe = 0; d.shuffle = 0; d.stanceYaw = 0;
    d.cant = 0;
    // Drawn body only (the hitboxes keep these at zero): the weapon dipped for a switch or a
    // stagger (lower 0..1), the flailing of a Yaraskyeet throw (flail 0..1 on its own clock
    // flailT) and the sway of a stun (stunK 0..1 on stunT).
    d.lower = 0; d.flail = 0; d.flailT = 0; d.stunK = 0; d.stunT = 0;
    // Also drawn only: blinded by a flash (blindK: the free hand up over the eyes, head turned
    // away), hurt (hurtK: low on health, slowed or bleeding, the body hunches and sinks) and a
    // bleeding bite (clutchK: the free hand pressed to the side).
    d.blindK = 0; d.hurtK = 0; d.clutchK = 0;
    // Also drawn only, the idle and inertia layer: weight shifted onto one leg (shift -1..1, the
    // pelvis slides over that foot and the shoulders counter-roll), the head looking about
    // (lookY, lookP), the gun lagging behind a fast turn of the aim (swayY, swayP), the gun
    // turned up to be looked over (inspect 0..1) and how hard the chest heaves (puff 0..1).
    d.shift = 0; d.lookY = 0; d.lookP = 0; d.swayY = 0; d.swayP = 0; d.inspect = 0; d.puff = 0;
    // Caught by a Booget bomb: the time left is the clock, so the dance (and the hitboxes on it)
    // is the same on every screen. k fades it in and out; beat runs about two steps a second.
    d.danceK = danceK(p);
    d.danceT = d.danceK > 0 ? Math.max(0, (p.danceLen || 0) - p.dance) : 0;
    d.danceM = p.danceMove | 0;
    stanceShape(d, p);
    // On a ladder (src/sim.js climb): climb 0..1 blends in the climbing body, which faces the ladder
    // (climbYaw) whatever the aim; climbPh is the hand-over-hand cycle, one full cycle every 48 climbed
    // (four rungs), taken from the height so a planted hand or foot stays on its rung; mantle 0..1 is
    // how far over the top (1 = up on it), on the way over or on the way down onto the rungs.
    const on = p.ladder >= 0 && !(p.veh >= 0);
    const mt = on && p.mantle > 0 ? (p.mantleDir > 0 ? p.mantle : 1 - p.mantle) : 0;
    d.mantle = mt;
    d.climb = on ? 1 - smooth(0.72, 1, mt) : 0;
    d.climbYaw = p.ladderYaw || 0;
    d.climbTop = p.ladderTop || 0;
    d.climbPh = ((((p.z || 0) + 8) / 48) % 1 + 1) % 1;
    d.climbV = on ? clamp(Math.abs(p.vz || 0) / 120, 0, 1) : 0;
    if (on) d.air = 0;
    return d;
  }

  // ---------- climbing ----------
  const CL = create();
  const FGc = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // The whole body on a ladder, in the record o (world space). Hands and feet go hand over hand:
  // the right hand with the left foot, then the left hand with the right foot. A planted limb slides
  // down in the body's frame exactly as fast as the body climbs, so it holds its rung in the world;
  // the free one lifts off its rung, comes in a little and reaches two rungs higher.
  function solveClimb(p, d, o) {
    const R = REST;
    o.alive = true;
    const yaw = d.climbYaw || 0;
    o.yaw = yaw;
    PX = p.x; PY = p.y; PZ = p.z || 0; CA = Math.cos(yaw); SA = Math.sin(yaw);
    const ph = d.climbPh || 0, mv = d.climbV || 0, mt = d.mantle || 0, TAU = Math.PI * 2;
    const sw = Math.sin(TAU * ph), topRel = (d.climbTop || 0) - PZ;
    // Over the top: the hands go onto it, the chest leans out over the edge, a knee comes up.
    const hm = smooth(0, 0.22, mt) * (1 - smooth(0.85, 1, mt)), lean = Math.sin(Math.PI * Math.min(1, mt * 1.15));
    frame(FP, 0.07 * sw, 0.06 + 0.25 * lean, 0.035 * sw * (0.4 + 0.6 * mv));
    const pelvis = set(o.pelvis, 0.6 + 3 * lean, 0.5 * sw * mv, 37.5 - 0.8 * Math.abs(Math.cos(TAU * ph)) * mv + 2 * lean);
    frame(FS, -0.05 * sw, 0.1 + 0.35 * lean, 0.04 * sw);
    const look = clamp(wrap((d.aim || 0) - yaw), -1.25, 1.25), q = clamp(d.pitch || 0, -1.1, 1.2);
    frame(FC, -0.09 * sw + 0.12 * look, 0.15 - 0.1 * q + 0.4 * lean, 0.06 * sw);
    const chest = place(o.chest, pelvis, FS, 0, 0, R.chest - R.pelvis);
    const neck = place(o.neck, chest, FC, 0.4, 0, R.neck - R.chest);
    frame(FH, look - 0.12 * look, -q * 0.85 - 0.15 * lean, 0.05 * sw);
    place(o.head, neck, FH, 0.9, 0, R.head - R.neck);
    // Legs: the balls of the feet on the rungs, knees out a little.
    for (let si = 0; si < 2; si++) {
      const side = si ? 1 : -1, L = side < 0;
      const hip = place(L ? o.hipL : o.hipR, pelvis, FP, 0, side * R.hipSide, R.hip - R.pelvis);
      const f = (ph + (side > 0 ? 0.5 : 0)) % 1;
      let zf, ff;
      if (f < 0.5) { zf = 20 - 48 * f; ff = 10.5; }
      else { const k = (f - 0.5) * 2, e = k * k * (3 - 2 * k); zf = -4 + 24 * e; ff = 10.5 - 5 * Math.sin(Math.PI * k); }
      // Over the top: the right knee comes up onto the edge, the left leg pushes.
      const kk = side > 0 ? smooth(0.3, 0.75, mt) * (1 - smooth(0.9, 1, mt)) : 0;
      zf += (Math.min(topRel + 2, 40) - zf) * kk; ff += (15 - ff) * kk;
      const ankle = set(L ? o.ankleL : o.ankleR, ff, side * 4.8, R.ankle + zf);
      const F = L ? o.footLF : o.footRF;
      set(F[0], 0.99, 0, -0.12); set(F[2], 0, 0, 1);
      basisFU(F, F[0], set(T[19], 0.12, 0, 0.99));
      const pole = set(L ? o.kneePoleL : o.kneePoleR, 1, side * 0.35, 0.25);
      norm(pole, pole);
      ik(L ? o.kneeL : o.kneeR, ankle, hip, ankle, R.thigh, R.shin, pole);
      place(L ? o.toeL : o.toeR, ankle, F, R.footLen - 1, 0, -R.ankle + 1.2);
    }
    // Arms: the fists round the rungs, the right hand with the left foot.
    place(o.clavL, chest, FC, 0.6, -1.4, 7.6);
    place(o.clavR, chest, FC, 0.6, 1.4, 7.6);
    const shL = place(o.shoulderL, chest, FC, -0.4, -R.shoulderSide, R.shoulder - R.chest);
    const shR = place(o.shoulderR, chest, FC, -0.4, R.shoulderSide, R.shoulder - R.chest);
    for (let si = 0; si < 2; si++) {
      const side = si ? 1 : -1, L = side < 0;
      const f = (ph + (side > 0 ? 0 : 0.5)) % 1;
      let zh, fh;
      if (f < 0.5) { zh = 70 - 48 * f; fh = 14.5; }
      else { const k = (f - 0.5) * 2, e = k * k * (3 - 2 * k); zh = 46 + 24 * e; fh = 14.5 - 5 * Math.sin(Math.PI * k); }
      let hx = fh, hy = side * 7.5;
      // Over the top: both hands flat on it, pushing down as the body comes up past them.
      if (hm > 0) { zh += (topRel + 3 - zh) * hm; hx += (15 + 6 * mt - hx) * hm; hy += (side * 9.5 - hy) * hm; }
      const fist = set(T[2], hx, hy, zh);
      const H = L ? o.handLF : o.handRF;
      // Palm towards the ladder and a little down; the fist's axis runs along the rung.
      set(T[0], 0.9, 0, -0.35 - 0.6 * hm);
      set(T[1], 0, side > 0 ? 1 : -1, 0);
      handFrame(H, T[0], T[1]);
      const wr = place(L ? o.wristL : o.wristR, fist, H, -HAND_A, -HAND_B, 0);
      const pole = set(L ? o.elbowPoleL : o.elbowPoleR, -0.35, side * 0.9, -0.55);
      norm(pole, pole);
      ik(L ? o.elbowL : o.elbowR, wr, L ? shL : shR, wr, R.upperArm, R.foreArm, pole);
    }
    // The gun slung across the back, muzzle up over the left shoulder.
    place(o.gun, chest, FC, -7.5, 3.5, -3);
    set(T[3], -0.05, -0.42, 0.9);
    // basisFU keeps the up axis exact: the gun's top faces out from the back, its barrel up and left.
    basisFU(FGc, T[3], set(T[4], -1, 0, 0));
    copyF(o.gunF, FGc);
    copyF(o.pelvisF, FP); copyF(o.torsoF, FC); copyF(o.headF, FH);
    for (const n of JOINTS) toWorld(o[n]);
    for (const n of FRAMES) { const F = o[n]; dirWorld(F[0]); dirWorld(F[1]); dirWorld(F[2]); }
    for (const n of POLES) dirWorld(o[n]);
    return o;
  }
  // out moves k of the way to the climbing body (joints, frames and poles; frames are kept unit length).
  function blendClimb(p, d, out, k) {
    solveClimb(p, d, CL);
    const lerpV = (a, b) => { a[0] += (b[0] - a[0]) * k; a[1] += (b[1] - a[1]) * k; a[2] += (b[2] - a[2]) * k; };
    for (const n of JOINTS) lerpV(out[n], CL[n]);
    for (const n of FRAMES) {
      const F = out[n], G = CL[n];
      // Keep each frame square and as handed as it was (the hand frames are left-handed).
      const h = dot(cross(T[5], F[0], F[1]), F[2]) < 0 ? -1 : 1;
      for (let i = 0; i < 3; i++) { lerpV(F[i], G[i]); norm(F[i], F[i]); }
      cross(F[2], F[0], F[1]); norm(F[2], F[2]);
      if (h < 0) set(F[2], -F[2][0], -F[2][1], -F[2][2]);
      cross(F[1], F[2], F[0]); norm(F[1], F[1]);
      if (h < 0) set(F[1], -F[1][0], -F[1][1], -F[1][2]);
    }
    for (const n of POLES) { lerpV(out[n], CL[n]); norm(out[n], out[n]); }
    if (k > 0.5) out.yaw = CL.yaw;
  }

  // ---------- stances ----------
  // A small integer hash, the same on every machine (no Math.sin), for picking variants.
  const ihash = (a) => {
    a = (a ^ 61) ^ (a >>> 16); a = (a + (a << 3)) | 0; a ^= a >>> 4;
    a = Math.imul(a, 0x27d4eb2d); a ^= a >>> 15;
    return (a >>> 0) / 4294967296;
  };
  const vary = (n, id, k) => ihash((n * 7919 + id * 104729 + k * 15485) | 0);
  const bump = (u, a, b) => { const t = clamp((u - a) / (b - a), 0, 1); return Math.sin(Math.PI * t); };
  // Getting down to the floor, three ways (progress u 0..1), and back up, two ways (t 0..1).
  // Each is a set of timings for the parts of the body, so the order things happen in differs:
  // flat (the torso tips forward), legs (they slide out behind), hips (the pelvis sinks to the
  // floor), brace (the free hand goes down to the floor), knees (a stop on both knees).
  const DOWN = [
    // Hand down first, the body lowered onto it, then the legs go out behind.
    (u, o) => { o.flat = smooth(0.08, 0.72, u); o.legsBack = smooth(0.35, 1, u); o.hipsDown = smooth(0.3, 0.95, u); o.brace = bump(u, 0.04, 0.82); o.knees = bump(u, 0, 0.6) * 0.45; },
    // Down onto both knees, then forward onto the hand and out flat.
    (u, o) => { o.knees = bump(u, 0, 0.78); o.hipsDown = smooth(0.45, 1, u); o.flat = smooth(0.32, 0.9, u); o.legsBack = smooth(0.5, 1, u); o.brace = bump(u, 0.3, 0.9) * 0.85; },
    // A quick drop: tips straight forward with the legs kicking back at once.
    (u, o) => { o.flat = smooth(0, 0.58, u); o.legsBack = smooth(0.1, 0.8, u); o.hipsDown = smooth(0.18, 0.82, u); o.brace = bump(u, 0.08, 0.7); o.knees = 0; },
  ];
  const UP = [
    // A push-up: the arms lift the chest, then the legs come in under and the hips rise.
    (t, o) => { o.flat = 1 - smooth(0.04, 0.62, t); o.brace = bump(t, 0, 0.6); o.legsBack = 1 - smooth(0.28, 0.85, t); o.hipsDown = 1 - smooth(0.35, 1, t); o.knees = bump(t, 0.3, 0.95) * 0.5; },
    // Knees first: the legs draw up under the body, up onto the knees, then the chest comes up.
    (t, o) => { o.legsBack = 1 - smooth(0, 0.5, t); o.knees = bump(t, 0, 0.8); o.hipsDown = 1 - smooth(0.25, 0.85, t); o.flat = 1 - smooth(0.3, 0.95, t); o.brace = bump(t, 0.1, 0.72) * 0.6; },
  ];
  // Shape drivers from the stance (all 0..1): crouch, kneelK (resting on the right knee in a
  // crouch, the gait takes it off), flat, legsBack, hipsDown, brace, knees, drawUp (lying, the
  // right leg drawn up to the side) and lowSide (+1/-1, which way a variant leans).
  function stanceShape(d, p) {
    const low = clamp(p.low || 0, 0, 2), n = p.stanceN | 0, id = p.id | 0;
    const up = (p.stance | 0) < low;
    d.low = low;
    d.crouch = smooth(0, 1, Math.min(low, 1));
    d.flat = d.legsBack = d.hipsDown = d.brace = d.knees = 0;
    d.kneelK = 0;
    d.lowSide = vary(n, id, 4) < 0.5 ? -1 : 1;
    // Which crouch this is: a low squat on both feet, or down on the right knee.
    const kneel = vary(n, id, 0) < 0.5;
    if (low <= 1) { d.kneelK = kneel ? smooth(0.55, 1, low) : 0; }
    else {
      const u = low - 1;
      if (p.stance === 2 || p.stance === 1 && !up) DOWN[Math.floor(vary(n, id, 1) * 3) % 3](u, d);
      else UP[Math.floor(vary(n, id, 2) * 2) % 2](1 - u, d);
      if (low >= 2) { d.flat = d.legsBack = d.hipsDown = 1; d.brace = d.knees = 0; }
      // Coming up onto a kneeling crouch, the right knee stays down at the end.
      if (up && kneel) d.kneelK = 1 - smooth(0, 0.45, u);
    }
    d.drawUp = vary(n, id, 3) < 0.55 ? 1 : 0;
    return d;
  }

  // ---------- small vector helpers on preallocated arrays ----------
  const T = Array.from({ length: 24 }, () => [0, 0, 0]);
  const set = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };
  const copy = (o, v) => { o[0] = v[0]; o[1] = v[1]; o[2] = v[2]; return o; };
  const add = (o, a, b) => set(o, a[0] + b[0], a[1] + b[1], a[2] + b[2]);
  const sub = (o, a, b) => set(o, a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const madd = (o, a, b, k) => set(o, a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.sqrt(dot(a, a));
  const norm = (o, a) => { const l = len(a) || 1; return set(o, a[0] / l, a[1] / l, a[2] / l); };
  const cross = (o, a, b) => set(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);

  // A rotation frame: yaw (turn right), pitch (lean forward), roll (lean right), in that order.
  function frame(F, yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    // Columns are where the local forward, right and up axes end up after roll, pitch, yaw.
    const f0 = cp, f2 = -sp;
    const r0 = -sr * sp, r1 = cr, r2 = -sr * cp;
    const u0 = cr * sp, u1 = sr, u2 = cr * cp;
    set(F[0], f0 * cy, f0 * sy, f2);
    set(F[1], r0 * cy - r1 * sy, r0 * sy + r1 * cy, r2);
    set(F[2], u0 * cy - u1 * sy, u0 * sy + u1 * cy, u2);
    return F;
  }
  // Turns a frame by a yaw about the vertical and a dip about its own right axis.
  function turnBy(F, yaw, dip) {
    const c = Math.cos(yaw), n = Math.sin(yaw), cp = Math.cos(dip), sp = Math.sin(dip);
    for (let i = 0; i < 3; i++) { const v = F[i], x = v[0]; v[0] = x * c - v[1] * n; v[1] = x * n + v[1] * c; }
    const f = F[0], u = F[2];
    for (let i = 0; i < 3; i++) { const a = f[i], b = u[i]; f[i] = a * cp - b * sp; u[i] = b * cp + a * sp; }
  }
  const sw0 = (d) => d.swim || 0;
  // o = origin + F * (f, r, u)
  const place = (o, origin, F, f, r, u) => set(o,
    origin[0] + F[0][0] * f + F[1][0] * r + F[2][0] * u,
    origin[1] + F[0][1] * f + F[1][1] * r + F[2][1] * u,
    origin[2] + F[0][2] * f + F[1][2] * r + F[2][2] * u);
  const copyF = (D, S) => { copy(D[0], S[0]); copy(D[1], S[1]); copy(D[2], S[2]); return D; };
  // Orthonormal frame from a forward-ish and up-ish pair (up is kept exact).
  function basisFU(F, fwd, up) {
    norm(F[2], up);
    cross(F[1], F[2], fwd); norm(F[1], F[1]);
    // y = z x x would be left-handed for our (forward, right, up) convention: right = up x forward.
    cross(F[0], F[1], F[2]); norm(F[0], F[0]);
    return F;
  }

  // Two-bone IK: a root, a target, lengths and a pole; writes the middle joint and the reached end.
  function ik(mid, end, root, target, l1, l2, pole) {
    const d0 = sub(T[20], target, root);
    let d = len(d0);
    const dir = norm(T[21], d0);
    const dc = clamp(d, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.999);
    madd(end, root, dir, dc);
    const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const pp = madd(T[22], pole, dir, -dot(pole, dir));
    if (len(pp) < 1e-4) set(pp, 0, 0, -1);
    norm(pp, pp);
    set(mid, root[0] + dir[0] * a + pp[0] * h, root[1] + dir[1] * a + pp[1] * h, root[2] + dir[2] * a + pp[2] * h);
    return end;
  }

  // Local (forward, right, up) of the body to world, about the player's feet.
  let PX = 0, PY = 0, PZ = 0, CA = 1, SA = 0;
  const toWorld = (o) => { const f = o[0], r = o[1]; o[0] = PX + f * CA - r * SA; o[1] = PY + f * SA + r * CA; o[2] += PZ; return o; };
  const dirWorld = (o) => { const f = o[0], r = o[1]; o[0] = f * CA - r * SA; o[1] = f * SA + r * CA; return o; };

  const FP = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], FS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], FC = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const FH = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], FG = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], FA = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const FL = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

  // The swing of a foot, set out by hand from footage of people walking and running: height of the ankle
  // and tilt of the sole (toe down is positive) at moments between lifting (0) and landing (1).
  const curve = (K) => (t) => {
    let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
    const m0 = a[2] !== undefined ? a[2] : (b[1] - K[i - 1][1]) / (b[0] - K[i - 1][0]), m1 = b[2] !== undefined ? b[2] : (K[i + 2][1] - a[1]) / (K[i + 2][0] - a[0]);
    return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * h * m1;
  };
  const WALK_Z = curve([[0, 0, 12], [0.2, 2.9], [0.42, 3.3], [0.72, 2.1], [1, 0, -5]]);
  const WALK_T = curve([[0, 0.78, 1.2], [0.14, 0.84], [0.42, 0.36], [0.72, -0.14], [1, -0.3, -0.2]]);
  const RUN_Z = curve([[0, 0, 40], [0.16, 7.8], [0.36, 13.8], [0.58, 12.8], [0.8, 6.6], [1, 0, -26]]);
  const RUN_T = curve([[0, 0.98, 2.2], [0.16, 1.24], [0.36, 1.32], [0.6, 0.62], [0.82, 0.02], [1, -0.12, -0.3]]);
  // A foot leaves and meets the ground at the ground's own speed, so it never jerks: h carries that speed off.
  const ease5 = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const carry = (t, a) => (t < a ? t * (1 - t / a) * (1 - t / a) : 0);

  // One leg: foot target from the gait, then IK. side -1 left, +1 right.
  function leg(o, d, side, hip, knee, ankle, toe, footF, pole) {
    const R = REST, m = d.move;
    const ph = (d.phase + (side > 0 ? 0.5 : 0)) % 1;
    const run = smooth(0.3, 0.85, d.amp);
    const s = stanceFor(d);                      // stance fraction
    const D = d.cycle * s; // planted distance: the foot stays put in the world
    let off, lift = 0, toePitch = 0, roll = 0;
    // Movement direction in the leg frame (the legs are already turned by legYaw).
    const mdir = d.rel - d.legYaw;
    const mf = Math.cos(mdir), mr = Math.sin(mdir);
    // Heel-to-toe roll only reads when the foot travels forwards over it.
    const fw = smooth(-0.1, 0.6, mf), slow = smooth(0.02, 0.2, d.amp);
    if (ph < s) {
      // Down on the heel with the toe up (a run lands nearly flat), flat under the body, then the heel peels
      // off and the foot rolls over the ball: the ankle rises so the toe stays on the ground.
      const u = ph / s, q = clamp((u - 0.46) / 0.54, 0, 1);
      off = D * (FRONT - u);
      const w = 0.78 * q * q * (1.55 - 0.55 * q), n = 0.98 * q * q * (1.35 - 0.35 * q), h = 1 - smooth(0, 0.26, u);
      toePitch = ((w - 0.3 * h) * (1 - run) + (n - 0.12 * h) * run) * fw * slow;
      roll = 1;
    } else {
      const t = (ph - s) / (1 - s), v = d.cycle * (1 - s), A = 0.26 + 0.1 * (1 - run);
      const e = ease5(clamp(t * (1.0 + 0.1 * run) - 0.03 * run, 0, 1));
      off = D * (FRONT - 1 + e) - v * carry(t, A) + v * carry(1 - t, 0.2);
      // Backpedals and side steps keep the feet low: the high heel and the knee drive only read forwards.
      lift = (WALK_Z(t) * (1 - run) + RUN_Z(t) * run) * (0.42 + 0.58 * fw) * (0.4 + 0.6 * slow);
      toePitch = (WALK_T(t) * (1 - run) + RUN_T(t) * run) * fw * slow;
      // Early swing keeps the rolled-up heel, so the ankle never drops at toe-off.
      roll = 1 - smooth(0, 0.42, t);
    }
    // Toe up, the foot stands on its heel.
    if (toePitch < 0) lift += 2.2 * Math.sin(-toePitch);
    // Idle: a relaxed shooting stance, right foot back; crouched the feet spread a little wider
    // and the back heel comes up. A crouched walk keeps the feet low and a touch wider.
    const cr = d.crouch || 0;
    const idleF = (side > 0 ? -4.2 - 1.6 * cr : 2.6 + 2.4 * cr), idleR = side * (5.6 + 1.2 * cr);
    const gaitR = side * (4.1 - 1.3 * run + 1.6 * cr);
    let fF = idleF * (1 - m) + off * mf * m, fR = idleR * (1 - m) + (gaitR + off * mr) * m;
    lift *= 1 - 0.4 * cr;
    if (side > 0) toePitch += 0.32 * cr * (1 - m);
    let fZ = lift * m;
    // Turn-on-the-spot shuffle: a little lift when the feet re-align.
    if (d.shuffle) fZ += Math.max(0, Math.sin(Math.PI * clamp(d.shuffle * 2 - (side > 0 ? 0 : 1), 0, 1))) * 3;
    // Dancing: step-touch, one foot lifts and taps out to the side on each beat.
    if (d.danceK > 0 && d.dancePose) {
      const o = side > 0 ? d.dancePose.fr : d.dancePose.fl, k = d.danceK;
      fF += o[0] * k; fR += o[1] * k; fZ += (o[2] + d.dancePose.lift) * k;
    }
    // Thrown: the legs pedal at the air.
    if (d.flail > 0) {
      const w = Math.PI * 2 * 2.3 * d.flailT + (side > 0 ? Math.PI : 0);
      fF += Math.sin(w) * 6 * d.flail; fZ += (2 + 2.5 * Math.cos(w)) * d.flail;
    }
    // Airborne: tuck while rising, reach down when falling.
    if (d.air > 0) {
      const rising = clamp(d.vz / 240, -1, 1);
      const tuck = side > 0 ? 7 + 4 * rising : 11 + 5 * rising;
      fF = fF * (1 - d.air) + (side > 0 ? -5 : 5.5) * d.air;
      fR = fR * (1 - d.air) + side * 5 * d.air;
      fZ = fZ * (1 - d.air) + Math.max(1.5, tuck) * d.air;
      toePitch = toePitch * (1 - d.air) + 0.35 * d.air;
    }
    // Flying on a jetpack: legs long and together, trailing back with speed, toes pointed, kicking slowly.
    const jk = (d.jet || 0) * d.air;
    if (jk > 0) {
      const w = (d.jetT || 0) * 9 + (side > 0 ? Math.PI : 0), back = clamp(d.fwd || 0, -0.5, 1.3);
      fF += (-2.5 - 6 * back + Math.sin(w) * 3 - fF) * jk;
      fR += (side * 3.6 - fR) * jk;
      fZ += (3 + 2 * back + 1.6 * Math.cos(w) - fZ) * jk;
      toePitch += (0.95 - toePitch) * jk;
    }
    // Rolling over the ball of the foot: lift the ankle (and pull it back) so the toe stays planted.
    // The ankle arcs up and forwards round the toe as the heel peels off.
    if (roll > 0 && toePitch > 0) {
      const sp = Math.sin(toePitch), cp = Math.cos(toePitch), k = m * (1 - d.air) * roll;
      fZ += ((R.footLen - 1) * sp - (R.ankle - 1.2) * (1 - cp)) * k;
      fF += ((R.footLen - 1) * (1 - cp) + (R.ankle - 1.2) * sp) * k;
    }
    // Low stances: each pulls the foot to its own spot, blended over what the gait wants.
    // pole: where the knee points, in the body frame (null keeps the gait's own).
    const lb = d.legsBack || 0, kn = (d.knees || 0) * (1 - lb), kl = (d.kneelK || 0) * (1 - m) * (1 - lb);
    let pF = 0, pR = 0, pZ = 0, pw = 0;
    const blendTo = (k, F, Rr, Z, tp, kf, kr, kz) => {
      if (k <= 0) return;
      fF += (F - fF) * k; fR += (Rr - fR) * k; fZ += (Z - fZ) * k; toePitch += (tp - toePitch) * k;
      pF += kf * k; pR += kr * k; pZ += kz * k; pw += k;
    };
    // On one knee: the right knee on the floor with the toes tucked under, the left foot forward.
    if (side > 0) blendTo(kl, -14, 5.2, 2.6, 1.15, 0.55, 0.12, -0.85);
    else blendTo(kl, 9.5, -6.5, 0, 0, 1, -0.1, 0.25);
    // On both knees, toes tucked.
    blendTo(kn, -12.5, side * 6, 2.4, 1.15, 0.55, side * 0.15, -0.85);
    // Lying flat on the toes, heels out; often the right leg drawn up to the side. Crawling, the
    // legs take turns drawing up and pushing back.
    if (lb > 0) {
      const crawl = m * (d.hipsDown || 0);
      const swing = 0.5 + 0.5 * Math.sin(Math.PI * 2 * d.phase + (side > 0 ? 0 : Math.PI));
      const draw = ((side > 0 ? (d.drawUp || 0) : 0) * (1 - crawl) + swing * crawl * 0.85);
      const F0 = -37 - 2.5 * Math.cos(Math.PI * 2 * d.phase + (side > 0 ? 0 : Math.PI)) * crawl;
      const F = F0 + (-22 - F0) * draw, Rr = side * (7.5 + 9.5 * draw), Z = 3 - 3 * draw, tp = 1.45 - 1.2 * draw;
      blendTo(lb, F, Rr, Z, tp, 0.25 * draw, side * (0.35 + 0.65 * draw), -1 + 0.85 * draw);
    }
    // Swimming: under way (or pushing up for air) the legs trail along the line of the body and flutter from
    // the hip, three kicks to a stroke, straight on the way up and whipped from the knee on the way down. On
    // the spot it is an eggbeater: thighs up and wide, the shins going round in turn, one inwards as the
    // other comes out.
    const sw = d.swimK || 0, sg = d.swimLeg || 0;
    if (sw > 0) {
      const lg = R.thigh + R.shin, half = side > 0 ? Math.PI : 0;
      const w = Math.PI * 2 * (d.swimT * 3 + d.kickT) + half;
      const an = d.swimInc * 1.12 + 0.1 + (0.2 + 0.14 * d.swimRise) * Math.sin(w), al = d.swimLat * 1.3;
      const ln = lg * (0.92 - 0.07 * Math.cos(w - 2.3)), sa = Math.sin(an), ca = Math.cos(an);
      const kF = hip[0] - sa * ln, kR = hip[1] - side - Math.sin(al) * ca * ln, kZ = hip[2] - Math.cos(al) * ca * ln;
      const w2 = Math.PI * 2 * d.kickT + half;
      const tF = hip[0] + 2 + 6 * Math.cos(w2), tR = hip[1] + side * (5 + 6 * Math.sin(w2));
      const tZ = hip[2] - 22 - 2.5 * Math.cos(w2 + 0.6) - 6 * d.swimSink;
      const tp = 0.35 + 0.25 * Math.sin(w2), kp = an + 0.9 + 0.2 * Math.cos(w);
      blendTo(sw, tF + (kF - tF) * sg, tR + (kR - tR) * sg, tZ + (kZ - tZ) * sg - R.ankle, tp + (kp - tp) * sg,
        ca * sg + 0.8 * (1 - sg), side * (0.1 * sg + 0.75 * (1 - sg)), -sa * sg + 0.3 * (1 - sg));
    }
    // Rotate by the leg yaw (the leg frame) about the pelvis. Lying down the legs go with the body.
    const ly = (d.legYaw + d.stanceYaw) * (1 - lb) * (1 - sw), cy = Math.cos(ly), sy = Math.sin(ly);
    const ax = fF * cy - fR * sy, ay = fF * sy + fR * cy;
    set(ankle, ax, ay, R.ankle + fZ);
    // Foot forward axis, toes turned out a little at rest.
    const out = (side > 0 ? 0.32 : 0.12) * (1 - m) * (1 - d.air);
    const fy = ly + side * (out + 0.45 * sw * (1 - sg));
    const cfy = Math.cos(fy), sfy = Math.sin(fy), cp = Math.cos(toePitch), sp = Math.sin(toePitch);
    set(footF[0], cfy * cp, sfy * cp, -sp);
    set(footF[2], 0, 0, 1);
    basisFU(footF, footF[0], set(T[19], sfy * 0 + sp * cfy, sp * sfy, cp));
    // Knee pole: forward in the leg frame, a touch outwards (crouched, the knees open a little more).
    const po = side * (0.12 + 0.18 * cr);
    set(pole, Math.cos(ly + po), Math.sin(ly + po), 0.15);
    if (pw > 0) {
      const k = Math.min(1, pw), w = 1 / pw;
      pole[0] += (pF * w - pole[0]) * k; pole[1] += (pR * w - pole[1]) * k; pole[2] += (pZ * w - pole[2]) * k;
      norm(pole, pole);
    }
    ik(knee, ankle, hip, ankle, R.thigh, R.shin, pole);
    // Toe from the ankle along the foot.
    place(toe, ankle, footF, R.footLen - 1, 0, -R.ankle + 1.2);
    // Low stances bend the legs hard: nothing goes through the floor. A toe dug in lifts the
    // foot; a knee driven under it swings forward and up instead.
    const dig = 0.7 - toe[2];
    if (dig > 0) { ankle[2] += dig; toe[2] += dig; ik(knee, ankle, hip, ankle, R.thigh, R.shin, pole); }
    for (let it = 0; it < 4 && knee[2] < 2.4; it++) {
      pole[0] += (Math.cos(ly) - pole[0]) * 0.45; pole[1] += (Math.sin(ly) - pole[1]) * 0.45; pole[2] += (0.6 - pole[2]) * 0.45;
      norm(pole, pole);
      ik(knee, ankle, hip, ankle, R.thigh, R.shin, pole);
    }
  }

  // ---------- Booget bomb dances ----------
  // How far into a dance the body is (0 none, 1 fully): in over a quarter second, out over the
  // last 0.4 s. Above 0.5 the weapon is put away and the hands are free.
  function danceK(p) {
    if (!(p.dance > 0)) return 0;
    const t = (p.danceLen || 0) - p.dance;
    return Math.min(1, p.dance * 2.5, t * 4);
  }
  const BPS = 2.05; // beats a second (the disco beat in audio.js is 123 a minute)
  const DANCES = 5, ROUTINE = 2.4; // routines change every 2.4 s, so a dance runs through two or three
  // A pose: wrists (forward, right, up from the chest, in the chest frame), body angles, pelvis
  // drop, a jump for the whole body, and foot offsets (forward, right, up) for each foot.
  const newPose = () => ({ wr: [0, 0, 0], wl: [0, 0, 0], pz: 0, lift: 0, pr: 0, py: 0, sy: 0, cy: 0, cp: 0, cr: 0, hy: 0, hp: 0, hr: 0, fl: [0, 0, 0], fr: [0, 0, 0] });
  const PA = newPose(), PB = newPose(), PD = newPose();
  const zeroPose = (o) => {
    o.pz = o.lift = o.pr = o.py = o.sy = o.cy = o.cp = o.cr = o.hy = o.hp = o.hr = 0;
    for (const v of [o.wr, o.wl, o.fl, o.fr]) v[0] = v[1] = v[2] = 0;
    return o;
  };
  const sm = (k) => k * k * (3 - 2 * k);
  const snap = (k) => { k = clamp(k, 0, 1); const c = 2.2; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const lerp3 = (o, a, b, k) => set(o, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
  // The robot's four stops: right wrist, left wrist, chest yaw, head yaw, head pitch.
  const ROBOT = [
    [[11, 10, -3], [11, -10, -3], 0, 0, 0],
    [[3, 12, 11], [11, -10, -3], 0.45, 0.7, -0.1],
    [[11, 10, -3], [3, -12, 11], -0.45, -0.7, -0.1],
    [[13, 4, 5], [13, -4, 5], 0, 0, 0.3],
  ];
  function routine(m, t, o) {
    zeroPose(o);
    const B = t * BPS, n = Math.floor(B), ph = B - n, TAU2 = Math.PI * 2;
    // Knees give on every beat.
    const dip = 0.5 + 0.5 * Math.cos(TAU2 * B);
    if (m === 0) {
      // Disco point: the right hand stabs up and out, then sweeps down across the hips, two
      // beats each way; the left hand rests on the hip; hips swing to the pointing side.
      const up = n % 2 === 0;
      const k = sm(clamp(ph / 0.3, 0, 1)), u = up ? k : 1 - k;
      lerp3(o.wr, [9, -7, -15], [7, 15, 23], u);
      set(o.wl, 1, -9.5, -9);
      const sw = u * 2 - 1;
      o.pr = 0.14 * sw; o.cr = -0.12 * sw; o.cy = 0.22 * sw; o.py = 0.1 * sw;
      o.hp = -0.45 * u + 0.25 * (1 - u); o.hy = 0.3 * sw; o.hr = 0.1 * sw;
      o.pz = 1.6 * dip;
      // The foot on the low side taps out.
      const tap = Math.sin(Math.PI * ph);
      if (up) { o.fl[1] = -3 * tap; o.fl[2] = 2 * tap; } else { o.fr[1] = 3 * tap; o.fr[2] = 2 * tap; }
    } else if (m === 1) {
      // Running man: one knee drives up while the other foot slides back, swapping each beat;
      // fists pump at the chest against the legs.
      const a = Math.sin(Math.PI * B), up = Math.max(0, a), dn = Math.max(0, -a);
      o.fr[2] = 9 * up; o.fr[0] = 3 * up - 7 * dn;
      o.fl[2] = 9 * dn; o.fl[0] = 3 * dn - 7 * up;
      set(o.wr, 7 - 7 * a, 7, -5 + 4 * dn);
      set(o.wl, 7 + 7 * a, -7, -5 + 4 * up);
      o.cp = 0.14; o.cy = 0.16 * a; o.py = -0.08 * a; o.hp = 0.12 + 0.1 * dip;
      o.pz = 2.4 * (1 - Math.abs(a)) + 0.6;
    } else if (m === 2) {
      // Robot: stiff stops, one per beat, each snapped into with a little overshoot.
      const P0 = ROBOT[(n + 3) % 4], P1 = ROBOT[n % 4], k = snap(ph / 0.16);
      lerp3(o.wr, P0[0], P1[0], k); lerp3(o.wl, P0[1], P1[1], k);
      o.cy = P0[2] + (P1[2] - P0[2]) * k;
      o.hy = P0[3] + (P1[3] - P0[3]) * k;
      o.hp = P0[4] + (P1[4] - P0[4]) * k;
      o.pz = 0.8 * Math.max(0, 1 - ph / 0.2);
    } else if (m === 3) {
      // Arm wave: arms out to the sides, a ripple runs from one hand through the chest to the
      // other and back; the body rolls with it.
      const w = TAU2 * B * 0.5;
      set(o.wl, 2, -21, 4 + 6 * Math.sin(w));
      set(o.wr, 2, 21, 4 + 6 * Math.sin(w - 2.2));
      o.cr = 0.14 * Math.sin(w - 1.1); o.pr = -0.06 * Math.sin(w - 1.1);
      o.cp = 0.07 * Math.sin(TAU2 * B); o.hr = 0.18 * Math.sin(w - 1.4); o.hy = 0.15 * Math.sin(w - 1.1);
      o.pz = 1.4 * dip;
      o.fl[1] = -1.5; o.fr[1] = 1.5;
    } else {
      // Hype: jumping on the beat, both fists pumping over the head, head banging.
      const hop = Math.sin(Math.PI * ph);
      o.lift = 5.5 * hop;
      o.pz = 2.6 * Math.max(0, 1 - hop * 1.6);
      const pump = Math.sin(TAU2 * B);
      set(o.wr, 4, 6, 20 + 4 * pump); set(o.wl, 4, -6, 20 + 4 * pump);
      o.hp = 0.4 * dip - 0.15; o.cp = -0.06 + 0.08 * dip;
      o.fl[2] = o.fr[2] = 1.5 * hop; o.fl[1] = -1.2 * hop; o.fr[1] = 1.2 * hop;
    }
    return o;
  }
  // The pose at time t into dance m: routines change every ROUTINE seconds, cross-fading.
  function dancePose(m, t) {
    const idx = Math.floor(t / ROUTINE), tl = t - idx * ROUTINE;
    const cur = (m + idx) % DANCES;
    routine(cur, t, PA);
    if (idx === 0 || tl >= 0.35) return PA;
    routine((m + idx - 1) % DANCES, t, PB);
    const k = sm(tl / 0.35), o = zeroPose(PD);
    for (const key of ['pz', 'lift', 'pr', 'py', 'sy', 'cy', 'cp', 'cr', 'hy', 'hp', 'hr']) o[key] = PB[key] + (PA[key] - PB[key]) * k;
    for (const key of ['wr', 'wl', 'fl', 'fr']) lerp3(o[key], PB[key], PA[key], k);
    return o;
  }

  // One crawl stroke of the left arm: where the hand is from the shoulder [forward, right, up], level with the
  // water, at each eighth of it. In ahead of the head, out long, down and back under the chest, past the hip,
  // then out of the water and wide round the side to the front again. strokeAt runs a smooth curve through them.
  const STROKE = [[19, 1, -4], [20, 0.5, -8], [12, 1.5, -17], [0, 0, -19.5], [-10, -4.5, -16], [-14, -7, -5], [-4, -16, 3], [11, -9, 3]];
  function strokeAt(o, ph) {
    const s = ph * 8, i = Math.floor(s), u = s - i, u2 = u * u, u3 = u2 * u;
    const a = STROKE[(i + 7) % 8], b = STROKE[i % 8], c = STROKE[(i + 1) % 8], e = STROKE[(i + 2) % 8];
    for (let k = 0; k < 3; k++) o[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * u2 + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * u3);
    return o;
  }
  // How much of the arm is over the water at that point of the stroke (0..1).
  const overAt = (ph) => smooth(0.52, 0.68, ph) * (1 - smooth(0.86, 1, ph));

  const tmpD = {};
  function pose(p, out) {
    out = out || create();
    if (!p.alive) { out.alive = false; return out; }
    return solve(p, drivers(p, tmpD), out);
  }

  function solve(p, d, out) {
    const R = REST;
    out.alive = true;
    out.yaw = d.aim;
    PX = p.x; PY = p.y; PZ = p.z || 0; CA = Math.cos(d.aim); SA = Math.sin(d.aim);
    const q = d.pitch, m = d.move, run = smooth(0.3, 0.85, d.amp);
    const puff = d.puff || 0, breathe = Math.sin(d.breathe || 0) * (1 + 2.6 * puff);
    const shift = d.shift || 0, ins = d.inspect || 0, swY = d.swayY || 0, swP = d.swayP || 0;
    // Stance shape (see stanceShape): crouch, kneeling, both knees, lying flat and crawling.
    const cr = d.crouch || 0, pf = d.flat || 0, lb = d.legsBack || 0, hd = d.hipsDown || 0, kn = d.knees || 0;
    const kl = (d.kneelK || 0) * (1 - m) * (1 - lb), side0 = d.lowSide || 1;
    const crawl = lb * hd * m, cph = Math.PI * 2 * d.phase, cs = Math.sin(cph), cc = Math.cos(cph);
    // Lying down, the run and the sights stop bending the body.
    const up1 = 1 - Math.max(pf, hd);

    // The body over the feet. Running it is lowest over the planted foot and floats up in the flight; walking
    // it vaults over the straight leg and is lowest with both feet down.
    const s = stanceFor(d), two = Math.PI * 2, mid = two * (2 * d.phase - 2 * s * FRONT), gc = Math.cos(two * (d.phase - s * FRONT)), gs1 = Math.sin(two * (d.phase - s * FRONT));
    const gm = m * (1 - d.air) * (1 - sw0(d)) * (1 - hd) * (1 - 0.7 * d.dash), fly = smooth(0.22, 0.6, d.amp), slowK = smooth(0.03, 0.22, d.amp), fwdK = 0.45 + 0.55 * smooth(-0.1, 0.6, Math.cos(d.rel - d.legYaw)), calm = 1 - 0.6 * d.ads;
    const bob = gm * slowK * (0.75 + 0.25 * calm) * (fly * (0.95 + 0.6 * run) * -Math.cos(mid) + (1 - fly) * 0.85 * Math.cos(mid));
    // Knees always a touch soft (an athletic stance, never locked straight), lower in a run.
    const dk = d.danceK || 0;
    const DP = dk > 0 ? dancePose(d.danceM | 0, d.danceT || 0) : zeroPose(PD);
    d.dancePose = dk > 0 ? DP : null;
    const sk = d.stunK || 0, fl = d.flail || 0, low = d.lower || 0;
    const stw = Math.sin((d.stunT || 0) * 5.3), stw2 = Math.sin((d.stunT || 0) * 8.1 + 1);
    const bk = (d.blindK || 0) * (1 - dk) * (1 - fl), hk = (d.hurtK || 0) * (1 - dk) * (1 - fl);
    const bsw = Math.sin((d.stunT || 0) * 1.7);
    // Swimming. go: under way (1) or treading water (0), split over the way it goes: ahead, astern, sideways.
    const sw = (d.swim || 0) * (1 - dk) * (1 - fl), sV = Math.sqrt(d.fwd * d.fwd + d.side * d.side), go = smooth(0.06, 0.42, sV);
    const cF = d.fwd / Math.max(sV, 0.05), cS = d.side / Math.max(sV, 0.05);
    const goF = go * smooth(0, 0.6, cF), goB = go * smooth(0, 0.6, -cF), goS = go - goF - goB;
    // Sinking under way is a dive, nose down and legs up; the push for the surface stands the body up.
    const rise = smooth(20, 110, d.swimV || 0), sink = smooth(14, 38, -(d.swimV || 0));
    // How far the body lies over, forwards and sideways, and the roll of the shoulders with the stroke: the
    // left one goes down with the pull of its arm and comes up as the arm swings over.
    const sInc = sw * (0.08 + 0.78 * clamp(d.fwd / 0.5, 0, 1) + 0.3 * clamp(d.fwd / 0.5, -1, 0) + sink * (0.06 + 0.24 * goF) - rise * 0.3 * goF);
    const sLat = sw * 0.4 * clamp(d.side / 0.5, -1, 1);
    const sPh = (((d.swimT || 0) % 1) + 1) % 1, sW = Math.PI * 2 * sPh;
    const sRoll = -sw * Math.sin(sW) * (0.24 * goF - 0.14 * goB), sYaw = sw * 0.15 * goF * Math.cos(sW);
    d.swimK = sw; d.swimInc = sInc; d.swimLat = sLat; d.swimRise = rise; d.swimSink = sink;
    { const g = goF + 0.4 * goB + 0.65 * goS; d.swimLeg = g + (1 - g) * 0.85 * rise; }
    // The free arm: swimming with it, or hauling the body out over an edge.
    const swh = sw * (1 - bk) * clamp(d.swimArm === undefined ? 1 : d.swimArm, 0, 1) * (1 - ins);
    const clb = (d.climbK || 0) * (1 - dk) * (1 - fl) * (1 - bk), free = Math.max(swh, clb);
    let pelvisZ = -2.2 * sk - 0.8 * bk - 1.1 * hk + (DP.lift - DP.pz) * dk + R.pelvis - 0.9 * (1 - d.air) - ((1.15 + 0.7 * run) * m * slowK + 0.6 * d.ads) * up1 - d.squat + bob * (1 - 0.55 * cr) - 0.6 * d.air;
    // Crouched the hips sink over the heels (a little lower still on one knee); on both knees
    // they sit up over them; lying down the pelvis rests on the floor and sways with the crawl.
    pelvisZ -= 14.5 * cr + 2.6 * kl;
    pelvisZ += (2.5 - 0.5 * cr) * kn * (1 - hd);
    pelvisZ += (7.2 + Math.abs(cs) * 0.8 * crawl - pelvisZ) * hd;
    // The hip of the leg that swings goes forward with it and drops a little; the weight goes over the other foot,
    // and the shoulders turn the opposite way.
    const hipYaw = gm * slowK * fwdK * (0.1 + 0.09 * run) * Math.cos(two * (d.phase + 0.04)), hipDrop = gm * slowK * (0.05 + 0.02 * run) * Math.sin(two * (d.phase + 0.25 - s * FRONT)), over = -gm * slowK * (1.15 - 0.5 * run) * gc;
    const H = HOLD[d.type] || HOLD.smg;
    // Long guns blade the chest: the left shoulder comes forward to reach the fore-end.
    const tw = d.flinchY + H.twist * (1 - 0.35 * m) * (1 - 0.5 * d.air);
    frame(FP, (d.legYaw * 0.55 * (1 - 0.5 * sw) + d.stanceYaw * 0.6 + hipYaw) * (1 - lb) + tw * 0.25 + DP.py * dk + 0.16 * cs * crawl + 0.12 * kl,
      d.lean * 0.45 * up1 + d.squat * 0.012 + 0.2 * cr * (1 - kn) - 0.1 * kn + 1.42 * (0.45 * pf + 0.55 * lb) + sInc,
      (d.roll * 0.3 + hipDrop) * up1 + DP.pr * dk + shift * 0.06 + 0.1 * cc * crawl + 0.05 * kl + sLat + sRoll * 0.35);
    // Weight on one leg: the hips slide over that foot and drop a touch on the free side.
    // Lying, the pelvis sits back of the feet's spot so the body lies across it.
    const pelvis = set(out.pelvis, -1.5 * kl - 4 * hd, shift * 1.3 + over + 1.4 * cs * crawl, pelvisZ - Math.abs(shift) * 0.35);
    // Spine and chest: lean into motion, face the aim, look up and down partly with the back.
    // Dancing, the gun's aim no longer bends the back: the dance does.
    const qb = q * (1 - dk);
    // Crouched the back rounds forward over the knees (each crouch a little differently); on both
    // knees it straightens; lying it tips forward until the chest is propped on the elbows, and
    // the sights lift the chest. A crawl rolls the shoulders from side to side.
    const lowLean = cr * (0.2 + 0.06 * side0) * (1 - kn) - 0.12 * kn;
    frame(FS, (d.legYaw * 0.2) * (1 - lb) + tw * 0.55 + sYaw * 0.5 + (DP.py + DP.cy * 0.4) * dk - 0.1 * cs * crawl, d.lean * 0.8 * up1 + 0.03 - qb * 0.12 * (1 + pf) + d.flinchP * 0.6 + DP.cp * 0.4 * dk + 0.1 * sk - 0.25 * fl + 0.06 * bk + 0.07 * hk + lowLean + 1.34 * pf + sInc * 0.85, d.roll * 0.7 * up1 + d.flinchR * 0.6 + (DP.pr + DP.cr * 0.4) * dk + 0.06 * stw * sk - shift * 0.07 - 0.08 * cc * crawl + sLat * 0.9 + sRoll * 0.7);
    // The chest answers the hips (less with the sights up), nods with each step and stays level over them.
    const turnC = -hipYaw * (0.62 + 0.2 * run) * calm, nod = gm * slowK * fly * 0.022 * Math.sin(mid) * calm, cant = -hipDrop * 0.55;
    frame(FC, turnC + tw * (1 - dk) + sYaw + (DP.py + DP.cy) * dk + swY * 0.3 - 0.06 * cs * crawl, d.lean * up1 + nod + 0.06 - qb * 0.28 * (1 + 0.6 * pf) + d.flinchP + breathe * 0.01 * (1 - 0.5 * pf) + d.ads * 0.04 * up1 + ins * 0.05 + DP.cp * dk + 0.14 * sk - 0.2 * fl + 0.13 * bk + 0.1 * hk + lowLean * 0.5 + 1.16 * pf + sInc * 0.5, d.roll * up1 + cant + d.flinchR - d.ads * 0.03 + (DP.pr + DP.cr) * dk + 0.1 * stw * sk + 0.08 * bsw * bk + 0.04 * hk - shift * 0.05 - 0.1 * cc * crawl + 0.05 * side0 * (d.brace || 0) + sLat * 0.7 + sRoll);
    // Swimming, the head keeps its place over the water (the eyes, and the shots, are there), so the body hangs
    // from the neck: the hips swing back and up behind it as it lies over. It all rides a slow swell.
    if (sw > 0) {
      const a = 0.4, b = R.chest - R.pelvis, c = R.neck - R.chest;
      pelvis[0] += (1.2 - FS[2][0] * b - FC[0][0] * a - FC[2][0] * c - pelvis[0]) * sw;
      pelvis[1] += (-FS[2][1] * b - FC[0][1] * a - FC[2][1] * c - pelvis[1]) * sw;
      pelvis[2] += (R.neck - 0.6 + 0.7 * Math.sin((d.treadT || 0) * 2.1) - FS[2][2] * b - FC[0][2] * a - FC[2][2] * c - pelvis[2]) * sw;
    }
    const chest = place(out.chest, pelvis, FS, 0, 0, R.chest - R.pelvis);
    const neck = place(out.neck, chest, FC, 0.4, 0, R.neck - R.chest + breathe * 0.12);
    // Head follows the aim, cants onto the stock when aiming.
    // Head pitch is absolute (body pitch already applied to the neck); head centre sits above and ahead.
    // Head follows the aim pitch most of the way; the rest is in the back.
    const hp = -q * 0.9 + (d.lookP || 0) + ins * 0.3 + d.ads * 0.08 + d.flinchP * 0.6 + (0.3 + 0.15 * stw2) * sk - 0.35 * fl + 0.35 * bk + 0.08 * hk;
    // Blinded, the head turns aside from the glare and sways, looking for a way out of it.
    frame(FH, d.flinchY * 0.4 + (d.lookY || 0) * (1 - dk) - ins * 0.12 + (DP.py + DP.cy + DP.hy) * dk + 0.2 * stw2 * sk + (0.45 + 0.25 * bsw) * bk - sRoll * 0.5, hp * (1 - dk) + DP.hp * dk, d.ads * 0.12 + d.flinchR * 0.8 + d.cant + DP.hr * dk + 0.25 * stw * sk + sRoll * 0.4);
    place(out.head, neck, FH, 0.9, 0.35 * d.ads, R.head - R.neck);
    // Lying, the chin comes forward off the chest instead of the head sitting straight over the
    // neck (which would stack it like a periscope).
    if (pf > 0) {
      const hh = out.head, fwd = place(T[9], neck, FC, 0, 0.35 * d.ads, 5.4), k = pf * 0.65;
      hh[0] += (fwd[0] - hh[0]) * k; hh[1] += (fwd[1] - hh[1]) * k; hh[2] += (fwd[2] + 2.6 - hh[2]) * k;
    }

    // Hips and legs.
    for (let si = 0; si < 2; si++) {
      const side = si ? 1 : -1, L = side < 0;
      const hip = place(L ? out.hipL : out.hipR, pelvis, FP, 0, side * R.hipSide, R.hip - R.pelvis);
      leg(out, d, side, hip, L ? out.kneeL : out.kneeR, L ? out.ankleL : out.ankleR, L ? out.toeL : out.toeR, L ? out.footLF : out.footRF, L ? out.kneePoleL : out.kneePoleR);
    }

    // Shoulders, gun and arms.
    place(out.clavL, chest, FC, 0.6, -1.4, 7.6);
    place(out.clavR, chest, FC, 0.6, 1.4, 7.6);
    const shL = place(out.shoulderL, chest, FC, -0.4, -R.shoulderSide, R.shoulder - R.chest);
    const shR = place(out.shoulderR, chest, FC, -0.4, R.shoulderSide, R.shoulder - R.chest);
    // Aim frame: yaw 0 in body space, full pitch, plus recoil kick and a reload cant.
    const rl = d.reload >= 0 ? Math.sin(Math.PI * smooth(0, 0.18, d.reload) * 0.5) * (1 - smooth(0.82, 1, d.reload)) : 0;
    const kick = d.recoil;
    // Lowered (a weapon switch or a stagger) the muzzle dips and the gun comes in to the body;
    // thrown, the arms wave the gun about.
    const fw = Math.PI * 2 * 1.7 * (d.flailT || 0);
    // Inspected, the gun comes in and up and rolls over onto its side to be looked at.
    frame(FA, d.flinchY * 0.4 + 0.25 * Math.sin(fw * 0.6) * fl + swY - ins * 0.35, (-q - kick * 0.09 + rl * 0.35 + swP) * (1 - 0.5 * low) * (1 - fl) + 0.85 * low - (0.9 + 0.5 * Math.sin(fw)) * fl + ins * 0.12 - 0.2 * swh, rl * 0.55 + d.flinchR * 0.3 + 0.2 * low + 0.5 * Math.sin(fw * 0.7) * fl - ins * 1.0 + 0.12 * swh);
    // Lying down the gun is always in the shoulder; the crawl pushes it forward and draws it back.
    const a = d.ads + (1 - d.ads) * 0.7 * pf, hp0 = H.hip, ap = H.ads;
    const of = hp0[0] + (ap[0] - hp0[0]) * a - kick * 1.4 - rl * 3 - 4 * low - 4 * fl - ins * 4 + 1.8 * cs * crawl;
    const orr = hp0[1] + (ap[1] - hp0[1]) * a + rl * 1.5 + 1.5 * low - ins * 3;
    // Swimming, or up to the chest in it, it is held high, clear of the water.
    const ou = hp0[2] + (ap[2] - hp0[2]) * a - rl * 5 - 4 * low + 6 * fl + ins * 6.5 + 2.8 * pf + ((1 - hp0[2]) * Math.max(sw, 0.8 * (d.swimW || 0)) + 6 * Math.max(0, sLat)) * (1 - a);
    // On the move the gun rides on the arms: it swings in a flat eight, a moment behind the body. At a full run
    // with nobody in the sights it is carried low across the chest.
    const ga = gm * slowK * (1 - d.ads * 0.85) * (1 - free), cw = (d.carry || 0) * (1 - free);
    const gx = ga * (0.35 + 0.35 * run) * Math.sin(mid - 0.6), gy = -ga * (0.55 + 0.5 * run) * Math.cos(two * (d.phase - s * FRONT) - 0.7), gz = ga * (0.35 + 0.5 * run) * Math.cos(mid + Math.PI * fly - 0.9) * -1;
    if (cw > 0 || ga > 0) {
      const y = -cw * 0.3 + ga * 0.03 * gs1, pd = cw * 0.2 + ga * 0.014 * Math.sin(mid - 0.9);
      turnBy(FA, y, pd);
    }
    // The stock rides the shoulder: the grip swings about the right shoulder with the aim.
    const gun = place(out.gun, shR, FA, of + gx - 1.6 * cw, orr + gy, ou + gz - 1.6 * cw);
    copyF(out.gunF, FA);
    // Right hand around the grip: palm faces left, fist axis down the raked grip.
    const G = out.gunF, hr = out.handRF;
    set(T[0], -G[1][0] * 0.95 + G[0][0] * 0.3, -G[1][1] * 0.95 + G[0][1] * 0.3, -G[1][2] * 0.95 + G[0][2] * 0.3); // palm normal (x)
    set(T[1], -G[2][0] - G[0][0] * 0.28, -G[2][1] - G[0][1] * 0.28, -G[2][2] - G[0][2] * 0.28);                // fist axis (z)
    handFrame(hr, T[0], T[1]);
    const gs = 40 * H.scale;
    // The fist closes round the grip a little below and behind the gun's origin.
    const gp = place(T[5], gun, G, -0.028 * gs, 0, -0.062 * gs);
    const wR = place(out.wristR, gp, hr, -HAND_A, -HAND_B, 0);
    // Support hand: on the fore-end, cupping the trigger hand for one-handers, at the belt mid-reload.
    const sx = H.sup[0] * gs, sy = H.sup[1] * gs, sz = H.sup[2] * gs;
    const sup = place(T[2], gun, G, sx, sz, sy);
    const hl = out.handLF;
    if (H.two) {
      set(T[0], G[1][0] * 0.95 + G[0][0] * 0.2 + G[2][0] * 0.2, G[1][1] * 0.95 + G[0][1] * 0.2 + G[2][1] * 0.2, G[1][2] * 0.95 + G[0][2] * 0.2 + G[2][2] * 0.2);
      set(T[1], G[2][0] + G[0][0] * 0.28, G[2][1] + G[0][1] * 0.28, G[2][2] + G[0][2] * 0.28);
    } else if (H.vgrip) {
      // A vertical fore-grip: held like the trigger hand, palm facing in, knuckles forward.
      set(T[0], G[1][0], G[1][1], G[1][2]);
      set(T[1], G[2][0] + G[0][0] * 0.28, G[2][1] + G[0][1] * 0.28, G[2][2] + G[0][2] * 0.28);
    } else {
      // Fore-end cupped from below: palm up, the fingers slantwise under it and up the right side, the thumb on the left.
      set(T[0], G[2][0] * 0.9 + G[1][0] * 0.42, G[2][1] * 0.9 + G[1][1] * 0.42, G[2][2] * 0.9 + G[1][2] * 0.42);
      set(T[1], G[0][0] * 0.8 - G[1][0] * 0.6, G[0][1] * 0.8 - G[1][1] * 0.6, G[0][2] * 0.8 - G[1][2] * 0.6);
    }
    handFrame(hl, T[0], T[1]);
    const wL = place(out.wristL, sup, hl, -HAND_A, -HAND_B, 0);
    // Both hands must really reach the gun: when a hold would stretch an arm past its length
    // (long guns at the hip, steep aim), the whole gun comes back towards the chest instead
    // of a hand floating off the fore-end. A free hand that is off swimming has no say in it.
    {
      const reach = (R.upperArm + R.foreArm) * 0.97;
      for (let it = 0; it < 3; it++) {
        const eL = (len(sub(T[6], wL, shL)) - reach) * (1 - free), eR = len(sub(T[7], wR, shR)) - reach;
        const e = Math.max(eL, eR);
        if (e <= 0.05) break;
        // Pull back along the line from the stretched shoulder to its hand.
        const dir = eL >= eR ? norm(T[8], T[6]) : norm(T[8], T[7]);
        const k = -(e + 0.1);
        madd(gun, gun, dir, k); madd(wR, wR, dir, k); madd(wL, wL, dir, k);
      }
    }
    // Reload: the free hand drops to the belt pouch and back to the magazine well.
    if (d.reload >= 0 && d.type !== 'knol') {
      const t = d.reload;
      const away = smooth(0.05, 0.3, t) * (1 - smooth(0.45, 0.7, t));
      const well = smooth(0.45, 0.7, t) * (1 - smooth(0.8, 0.97, t));
      const pouch = place(T[3], pelvis, FP, 4.5, -6.5, 1.5);
      const mag = place(T[4], gun, G, 1.8, 0, -3.2);
      wL[0] += (pouch[0] - wL[0]) * away + (mag[0] - wL[0]) * well;
      wL[1] += (pouch[1] - wL[1]) * away + (mag[1] - wL[1]) * well;
      wL[2] += (pouch[2] - wL[2]) * away + (mag[2] - wL[2]) * well;
    }
    // Getting down or up: the free hand goes to the floor to take the weight.
    const bra = (d.brace || 0) * (1 - dk) * (1 - fl);
    if (bra > 0) {
      const tl = set(T[3], 11 + 4 * pf, -8.5 - 1.5 * side0, 1.6 + 3 * (1 - pf));
      for (let i = 0; i < 3; i++) wL[i] += (tl[i] - wL[i]) * bra;
    }
    // Thrown: the free hand grabs at the air.
    if (fl > 0 && !(dk > 0)) {
      const tl = place(T[3], chest, FC, 3 + 5 * Math.sin(fw * 1.1), -13 - 2 * Math.cos(fw), 13 + 6 * Math.cos(fw * 1.1));
      for (let i = 0; i < 3; i++) wL[i] += (tl[i] - wL[i]) * fl;
    }
    // Dancing: the hands leave the gun (it is put away) for the routine's own moves.
    if (dk > 0) {
      const tr = place(T[3], chest, FC, DP.wr[0], DP.wr[1], DP.wr[2]);
      const tl = place(T[4], chest, FC, DP.wl[0], DP.wl[1], DP.wl[2]);
      for (let i = 0; i < 3; i++) { wR[i] += (tr[i] - wR[i]) * dk; wL[i] += (tl[i] - wL[i]) * dk; }
    }
    // Swimming with the gun held clear of the water, the free arm does the work: ahead it is a crawl stroke
    // (strokeAt), astern the same turned round to push the water forwards, sideways the hand sweeps under from
    // the leading side. On the spot it sculls to and fro just under the surface, drifts up while sinking, and
    // pulls wide from over the head down to the hip in the push for the surface. Shooting, aiming or
    // reloading brings it back to the gun. All about the shoulder, level with the water, not the leaning chest.
    let up = 0; // how far the elbow is up, the arm swinging over the water
    if (swh > 0) {
      const back = (1 - sPh) % 1, under = Math.max(sink, rise);
      const tf = strokeAt(T[3], sPh), tb = strokeAt(T[4], back), oF = overAt(sPh), oB = overAt(back);
      // Under water the arm comes forward close under the body instead.
      up = (goF * oF + goB * oB) * (1 - under);
      const t0 = 1 - go, tr = t0 * rise, tt = t0 - tr, sc = (d.treadT || 0) * 4.2;
      const pu = Math.PI * (d.kickT || 0), pc = Math.cos(pu), ps = Math.sin(pu), dn = smooth(0, 1, ps), rc = smooth(0, 1, -ps);
      const th = Math.sin(sW);
      const x = goF * tf[0] + goB * tb[0] + goS * (12 - th) + tt * (12 + 2 * Math.cos(sc) - sink) + tr * (6 + 2 * pc + 6 * rc);
      const y = goF * tf[1] + goB * tb[1] + goS * (-8 + 8 * cS * Math.cos(sW)) + tt * (-9 + 5.5 * Math.sin(sc) - 4 * sink) + tr * (-7 - 12 * dn);
      const z = goF * tf[2] + goB * tb[2] + goS * (-9 - 5 * th) + tt * (-8 + 1.2 * Math.sin(sc * 2) + 9 * sink) + tr * 17 * pc
        - 9 * under * (goF * oF + goB * oB);
      wL[0] += (shL[0] + x - wL[0]) * swh; wL[1] += (shL[1] + y - wL[1]) * swh; wL[2] += (shL[2] + z - wL[2]) * swh;
    }
    // Hopping out of the water: the arm goes over the edge ahead and pushes the body up past it.
    if (clb > 0) {
      const u = smooth(0, 1, d.climbU || 0);
      wL[0] += (shL[0] + 15 - 9 * u - wL[0]) * clb; wL[1] += (shL[1] - 3 - 3 * u - wL[1]) * clb; wL[2] += (shL[2] + 9 - 27 * u - wL[2]) * clb;
    }
    // Blinded: the free hand flies up to shield the eyes, trembling a little.
    if (bk > 0) {
      const tr = Math.sin((d.stunT || 0) * 9) * 0.6;
      const tl = place(T[3], chest, FC, 8.5 + tr, -2.5, 12.5 + tr * 0.5);
      for (let i = 0; i < 3; i++) wL[i] += (tl[i] - wL[i]) * bk;
    }
    // Bleeding: the free hand pressed to the side of the belly.
    const ck = (d.clutchK || 0) * (1 - dk) * (1 - fl) * (1 - bk);
    if (ck > 0 && d.reload < 0) {
      const tl = place(T[3], pelvis, FP, 5.5, -5, 7 + Math.sin((d.stunT || 0) * 2.3) * 0.4);
      for (let i = 0; i < 3; i++) wL[i] += (tl[i] - wL[i]) * ck;
    }
    // At a mounted gun: both fists round its upright grips, tipping with it.
    if (d.gunner) {
      const gc = Math.cos(q), gs2 = Math.sin(q), f = SPADE.pin[0] - SPADE.back * gc, u = SPADE.pin[1] - SPADE.back * gs2;
      for (let si = 0; si < 2; si++) {
        const side = si ? 1 : -1, F = si ? hr : hl;
        set(T[0], 0.25 * gc, -side * 0.97, 0.25 * gs2); set(T[1], si ? gs2 : gs2, 0, -gc); if (!si) { T[1][0] = -gs2; T[1][2] = gc; }
        handFrame(F, T[0], T[1]);
        place(si ? wR : wL, set(T[5], f, side * SPADE.side, u), F, -HAND_A, -HAND_B, 0);
      }
    }
    // Shoulders shrug towards the hands a little.
    for (let si = 0; si < 2; si++) {
      const sh = si ? shR : shL, w = si ? wR : wL;
      const dx = w[0] - sh[0], dy = w[1] - sh[1], dz = w[2] - sh[2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const k = clamp((l - 14) * 0.12, 0, 1.4);
      sh[0] += dx / l * k; sh[1] += dy / l * k * 0.6; sh[2] += dz / l * k * 0.5;
    }
    // Elbows: down, out and back.
    const pl = out.elbowPoleL, pr = out.elbowPoleR;
    set(pr, -0.35 * FC[0][0] + 0.55 * FC[1][0] - FC[2][0], -0.35 * FC[0][1] + 0.55 * FC[1][1] - FC[2][1], -0.35 * FC[0][2] + 0.55 * FC[1][2] - FC[2][2]);
    // Lying, the elbows go down to the floor and a little out instead.
    if (pf > 0) { pr[0] += (-0.15 - pr[0]) * pf; pr[1] += (0.55 - pr[1]) * pf; pr[2] += (-1 - pr[2]) * pf; }
    norm(pr, pr);
    const lo = H.two ? -0.75 : -0.6;
    set(pl, -0.2 * FC[0][0] + lo * FC[1][0] - FC[2][0], -0.2 * FC[0][1] + lo * FC[1][1] - FC[2][1], -0.2 * FC[0][2] + lo * FC[1][2] - FC[2][2]);
    if (pf > 0) { pl[0] += (-0.15 - pl[0]) * pf; pl[1] += (-0.6 - pl[1]) * pf; pl[2] += (-1 - pl[2]) * pf; }
    // A hand on the floor takes the weight with the elbow up and out behind it.
    if (bra > 0) { pl[0] += (-0.55 - pl[0]) * bra; pl[1] += (-0.7 - pl[1]) * bra; pl[2] += (0.45 - pl[2]) * bra; }
    // A swimming arm keeps its elbow out to the side, high over the water as the arm swings forward.
    if (free > 0) {
      const dn = 0.5 * (1 - go) * swh + 0.4 * clb;
      pl[0] += (-0.15 - pl[0]) * free; pl[1] += (-1 + 0.4 * up - pl[1]) * free; pl[2] += (0.1 + 0.95 * up - dn - pl[2]) * free;
    }
    norm(pl, pl);
    ik(out.elbowR, wR, shR, wR, R.upperArm, R.foreArm, pr);
    ik(out.elbowL, wL, shL, wL, R.upperArm, R.foreArm, pl);
    // Free hands: knuckles run on down the forearm, palms in and a little down.
    if (dk > 0.5) {
      for (let si = 0; si < 2; si++) {
        const side = si ? 1 : -1, el = si ? out.elbowR : out.elbowL, w = si ? wR : wL;
        const v = norm(T[5], sub(T[5], w, el));
        const pa = set(T[6], -side * FC[1][0] - 0.6 * FC[2][0], -side * FC[1][1] - 0.6 * FC[2][1], -side * FC[1][2] - 0.6 * FC[2][2]);
        madd(pa, pa, v, -dot(pa, v));
        if (len(pa) < 0.05) set(pa, FC[0][0], FC[0][1], FC[0][2]);
        norm(pa, pa);
        handFrame(si ? out.handRF : out.handLF, pa, cross(T[7], v, pa));
      }
    }

    // The swimming hand: flat, the fingers on down the forearm and the palm turned against the water, which
    // is down as the arm reaches out, back in the pull and up behind the hip.
    if (free > 0) {
      const F = out.handLF, v = norm(T[5], sub(T[5], wL, out.elbowL));
      const pa = set(T[6], v[2], 0.25, -0.35 - v[0]);
      madd(pa, pa, v, -dot(pa, v));
      if (len(pa) < 0.05) set(pa, 0, 1, 0);
      norm(pa, pa);
      const ax = cross(T[7], v, pa), k = sm(clamp(free * 1.3, 0, 1));
      for (let i = 0; i < 3; i++) { pa[i] = F[0][i] + (pa[i] - F[0][i]) * k; ax[i] = F[2][i] + (ax[i] - F[2][i]) * k; }
      if (len(cross(T[8], pa, ax)) > 0.05) handFrame(F, pa, ax);
    }

    // Frames out.
    copyF(out.pelvisF, FP); copyF(out.torsoF, FC); copyF(out.headF, FH);

    // Everything to world space.
    for (const n of JOINTS) toWorld(out[n]);
    for (const n of FRAMES) { const F = out[n]; dirWorld(F[0]); dirWorld(F[1]); dirWorld(F[2]); }
    for (const n of POLES) dirWorld(out[n]);
    if (d.climb > 0.001) blendClimb(p, d, out, Math.min(1, d.climb));
    return out;
  }

  // Hand frame from a palm normal and a fist axis: x is the palm normal, y runs wrist to
  // knuckles, z is the fist axis (index end at -z for the right hand), so z = y cross x.
  function handFrame(F, palm, axis) {
    norm(T[23], axis);
    cross(F[1], palm, T[23]); norm(F[1], F[1]);
    cross(F[0], T[23], F[1]); norm(F[0], F[0]);
    copy(F[2], T[23]);
    return F;
  }

  RH.skeleton = { stanceShape, cycleOf, stanceOf, stanceFor, mounted, HAND_A, HAND_B, REST, JOINTS, FRAMES, HOLD, create, drivers, solve, pose, ik, frame, danceK };
  if (typeof module !== 'undefined' && module.exports) module.exports = RH.skeleton;
})(globalThis.RH = globalThis.RH || {});
