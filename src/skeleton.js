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
  // Gait timing shared with the sim (which integrates p.stride with the same cycle):
  // cycle is the distance of one full stride (two steps), stance the planted fraction.
  // A run has a real flight phase (stance under half), so the legs never split wide.
  const cycleOf = (amp) => 36 + 94 * smooth(0.25, 0.95, amp);
  const stanceOf = (run) => 0.6 - 0.36 * run;
  // The planted foot lands this fraction of the stance ahead of the hip (more travel behind,
  // where the heel peels up and lengthens the leg).
  const FRONT = 0.42;
  // Stance fraction for a set of drivers: a backpedal takes shorter planted steps (no heel
  // roll to lengthen the leg behind). The body's foot locking uses this same rule.
  const stanceFor = (d) => {
    const mf = Math.cos(d.rel - d.legYaw);
    return stanceOf(smooth(0.35, 0.95, d.amp)) * (0.8 + 0.2 * smooth(-0.1, 0.6, mf));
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
    pistol: { scale: 0.85, twist: 0.08, hip: [19.5, -8, -6.5], ads: [21, -8.4, 3], sup: [-0.005, -0.045, -0.03], two: true },
    ray: { scale: 0.8, twist: 0.1, hip: [19, -7.6, -6], ads: [20.5, -8.2, 2.2], sup: [0.01, -0.05, -0.035], two: true },
    smg: { scale: 0.85, twist: 0.35, hip: [10.5, -2, -4.5], ads: [10, -6.6, 1.4], sup: [0.31, 0.05, 0] },
    shotgun: { scale: 0.78, twist: 0.42, hip: [12.5, -2, -4.5], ads: [12, -6.8, 2.4], sup: [0.27, 0.032, 0] },
    rifle: { scale: 0.74, twist: 0.42, hip: [13.5, -2, -4.5], ads: [13, -6.8, 1.6], sup: [0.3, 0.032, 0] },
    launcher: { scale: 0.78, twist: 0.35, hip: [12, -1, -2.5], ads: [11.5, -5.6, -1.4], sup: [0.24, -0.07, 0], vgrip: true },
    stay: { scale: 0.85, twist: 0.08, hip: [19.5, -8, -6.5], ads: [21, -8.4, 3], sup: [-0.005, -0.045, -0.03], two: true },
    boogie: { scale: 0.9, twist: 0.05, hip: [18, -9, -6], ads: [19, -9, 0], sup: [-0.005, -0.045, -0.03], two: true },
    bottle: { scale: 0.9, twist: 0.05, hip: [18, -9, -6], ads: [19, -9, 0], sup: [-0.005, -0.045, -0.03], two: true },
    yeet: { scale: 0.8, twist: 0.1, hip: [19, -7.6, -6], ads: [20.5, -8.2, 2.2], sup: [0.01, -0.05, -0.035], two: true },
    knol: { scale: 0.72, twist: 0.3, hip: [9.5, -1.5, -5], ads: [9.5, -5.2, -2], sup: [0.25, -0.12, -0.01] },
  };

  // Raw drivers straight from the player. The body keeps its own smoothed copy.
  function drivers(p, d) {
    d = d || {};
    const a = p.aim, c = Math.cos(a), s = Math.sin(a);
    const fwd = (p.vx * c + p.vy * s) / SPEED, side = (-p.vx * s + p.vy * c) / SPEED;
    const speed = Math.sqrt(fwd * fwd + side * side);
    d.aim = a; d.pitch = p.pitch || 0;
    d.fwd = fwd; d.side = side; d.amp = clamp(speed, 0, 1.4);
    d.move = smooth(0.06, 0.3, speed);
    let rel = speed > 0.05 ? Math.atan2(side, fwd) : 0;
    d.rel = rel;
    if (Math.abs(rel) > Math.PI * 0.62) rel = wrap(rel + Math.PI);
    d.legYaw = clamp(rel * 0.75, -0.95, 0.95) * d.move;
    d.cycle = cycleOf(d.amp);
    // The sim integrates the stride phase (p.stride) with this same cycle; older states fall back to walk.
    d.phase = p.stride !== undefined ? p.stride : (((p.walk || 0) / d.cycle) % 1 + 1) % 1;
    d.air = p.ground === false ? 1 : 0;
    d.vz = p.vz || 0;
    const dash = p.dashT > 0 ? 1 : 0;
    d.dash = dash;
    d.lean = clamp(fwd, -1, 1.4) * 0.22 + dash * 0.22 * Math.sign(fwd || 1);
    d.roll = clamp(side, -1.4, 1.4) * 0.07;
    d.ads = p.ads || 0;
    d.recoil = p.recoil || 0;
    const type = RH.heldType ? RH.heldType(p) : 'pistol';
    d.type = HOLD[type] ? type : 'smg';
    const w = RH.WEAPONS && RH.WEAPONS[type];
    d.reload = p.reload > 0 && w && w.reload ? clamp(1 - p.reload / w.reload, 0, 1) : -1;
    d.squat = 0; d.flinchP = 0; d.flinchR = 0; d.flinchY = 0; d.breathe = 0; d.shuffle = 0; d.stanceYaw = 0;
    d.cant = 0;
    // Caught by a Booget bomb: the time left is the clock, so the dance (and the hitboxes on it)
    // is the same on every screen. k fades it in and out; beat runs about two steps a second.
    const dw = RH.WEAPONS && RH.WEAPONS.boogie;
    if (p.dance > 0 && dw) {
      d.danceK = Math.min(1, p.dance * 3, (dw.dance - p.dance) * 5 + 0.15);
      d.danceT = (dw.dance - p.dance) * Math.PI * 2.05;
    } else { d.danceK = 0; d.danceT = 0; }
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

  // One leg: foot target from the gait, then IK. side -1 left, +1 right.
  function leg(o, d, side, hip, knee, ankle, toe, footF, pole) {
    const R = REST, m = d.move;
    const ph = (d.phase + (side > 0 ? 0.5 : 0)) % 1;
    const run = smooth(0.35, 0.95, d.amp);
    const s = stanceFor(d);                      // stance fraction
    const D = d.cycle * s; // planted distance: the foot stays put in the world
    let off, lift = 0, toePitch = 0, roll = 0;
    // Movement direction in the leg frame (the legs are already turned by legYaw).
    const mdir = d.rel - d.legYaw;
    const mf = Math.cos(mdir), mr = Math.sin(mdir);
    // Heel-to-toe roll only reads when the foot travels forwards over it.
    const fw = smooth(-0.1, 0.6, mf);
    if (ph < s) {
      // Heel strike with the toe up, flat through mid-stance, then the heel peels off and the
      // foot rolls over the ball (toe down): the ankle rises so the toe stays on the ground.
      const u = ph / s;
      off = D * (FRONT - u);
      toePitch = (-0.22 * (1 - smooth(0, 0.22, u)) * (0.6 + 0.4 * run) + 0.62 * smooth(0.5, 1, u) * (0.7 + 0.5 * run)) * fw;
      roll = 1;
    } else {
      const t = (ph - s) / (1 - s);
      // Swing: a run kicks the heel up and back first, then the knee drives the foot through.
      let e = t * t * (3 - 2 * t);
      e = e * (1 - run * 0.45) + Math.pow(e, 1.7) * run * 0.45;
      off = D * (FRONT - 1 + e);
      lift = Math.sin(Math.PI * Math.pow(t, 0.72 + 0.13 * (1 - run))) * (2.6 + 12 * run);
      // Leaves the ground toe down (matching the end of the stance), flattens, toe up to land.
      const A = 0.62 * (0.7 + 0.5 * run) * fw;
      toePitch = A * (1 + 1.5 * t) * (1 - t) * (1 - t) - 0.22 * fw * smooth(0.55, 1, t);
      // Early swing keeps the rolled-up heel, so the ankle never drops at toe-off.
      roll = 1 - smooth(0, 0.3, t);
    }
    // Idle: a relaxed shooting stance, right foot back.
    const idleF = side > 0 ? -4.2 : 2.6, idleR = side * 5.6;
    const gaitR = side * (4.6 - 1.4 * run);
    let fF = idleF * (1 - m) + off * mf * m, fR = idleR * (1 - m) + (gaitR + off * mr) * m;
    let fZ = lift * m;
    // Turn-on-the-spot shuffle: a little lift when the feet re-align.
    if (d.shuffle) fZ += Math.max(0, Math.sin(Math.PI * clamp(d.shuffle * 2 - (side > 0 ? 0 : 1), 0, 1))) * 3;
    // Dancing: step-touch, one foot lifts and taps out to the side on each beat.
    if (d.danceK > 0) {
      const st = Math.max(0, Math.sin(d.danceT + (side > 0 ? 0 : Math.PI)));
      fZ += st * 2.6 * d.danceK;
      fR += side * st * 2.2 * d.danceK;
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
    // Rolling over the ball of the foot: lift the ankle (and pull it back) so the toe stays planted.
    // The ankle arcs up and forwards round the toe as the heel peels off.
    if (roll > 0 && toePitch > 0) {
      const sp = Math.sin(toePitch), cp = Math.cos(toePitch), k = m * (1 - d.air) * roll;
      fZ += ((R.footLen - 1) * sp - (R.ankle - 1.2) * (1 - cp)) * k;
      fF += ((R.footLen - 1) * (1 - cp) + (R.ankle - 1.2) * sp) * k;
    }
    // Rotate by the leg yaw (the leg frame) about the pelvis.
    const ly = d.legYaw + d.stanceYaw, cy = Math.cos(ly), sy = Math.sin(ly);
    const ax = fF * cy - fR * sy, ay = fF * sy + fR * cy;
    set(ankle, ax, ay, R.ankle + fZ);
    // Foot forward axis, toes turned out a little at rest.
    const out = (side > 0 ? 0.32 : 0.12) * (1 - m) * (1 - d.air);
    const fy = ly + side * out;
    const cfy = Math.cos(fy), sfy = Math.sin(fy), cp = Math.cos(toePitch), sp = Math.sin(toePitch);
    set(footF[0], cfy * cp, sfy * cp, -sp);
    set(footF[2], 0, 0, 1);
    basisFU(footF, footF[0], set(T[19], sfy * 0 + sp * cfy, sp * sfy, cp));
    // Knee pole: forward in the leg frame, a touch outwards.
    set(pole, Math.cos(ly + side * 0.12), Math.sin(ly + side * 0.12), 0.15);
    ik(knee, ankle, hip, ankle, R.thigh, R.shin, pole);
    // Toe from the ankle along the foot.
    place(toe, ankle, footF, R.footLen - 1, 0, -R.ankle + 1.2);
  }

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
    const q = d.pitch, m = d.move, run = smooth(0.35, 0.95, d.amp);
    const breathe = Math.sin(d.breathe || 0);

    // Pelvis: dips at each foot strike when running, lowers in a shooting crouch.
    const ph2 = d.phase * 2 % 1;
    const s = stanceOf(run);
    // Run: lowest at mid-stance, highest in the flight. Walk: highest over the planted leg.
    const bob = m * (run * 1.2 * -Math.cos(Math.PI * 2 * (ph2 - s * FRONT)) + (1 - run) * 1.1 * -Math.cos(Math.PI * 2 * (ph2 - Math.max(0, s - 0.5) / 2)));
    // Knees always a touch soft (an athletic stance, never locked straight), lower in a run.
    const dk = d.danceK || 0, dT = d.danceT || 0;
    const dSway = Math.sin(dT) * dk, dBob = Math.abs(Math.sin(dT)) * dk;
    const pelvisZ = -1.4 * dBob + R.pelvis - 0.9 * (1 - d.air) - 1.0 * run * m - 0.6 * d.ads - d.squat + bob - 0.6 * d.air;
    const swingSide = Math.sin(Math.PI * 2 * d.phase);
    const H = HOLD[d.type] || HOLD.smg;
    // Long guns blade the chest: the left shoulder comes forward to reach the fore-end.
    const tw = d.flinchY + H.twist * (1 - 0.35 * m) * (1 - 0.5 * d.air);
    frame(FP, d.legYaw * 0.55 + d.stanceYaw * 0.6 + tw * 0.25 + swingSide * 0.12 * m * (1 - d.air), d.lean * 0.45 + d.squat * 0.012, d.roll * 0.3 + swingSide * 0.035 * m + 0.13 * dSway);
    const pelvis = set(out.pelvis, 0, 0, pelvisZ);
    // Spine and chest: lean into motion, face the aim, look up and down partly with the back.
    frame(FS, d.legYaw * 0.2 + tw * 0.55 + 0.15 * dSway, d.lean * 0.8 + 0.03 - q * 0.12 + d.flinchP * 0.6 - 0.05 * dk, d.roll * 0.7 + d.flinchR * 0.6 - 0.1 * dSway);
    frame(FC, tw + 0.3 * dSway, d.lean + 0.06 - q * 0.28 + d.flinchP + breathe * 0.01 + d.ads * 0.04 - 0.08 * dk, d.roll + d.flinchR - d.ads * 0.03 - 0.16 * dSway);
    const chest = place(out.chest, pelvis, FS, 0, 0, R.chest - R.pelvis);
    const neck = place(out.neck, chest, FC, 0.4, 0, R.neck - R.chest + breathe * 0.12);
    // Head follows the aim, cants onto the stock when aiming.
    // Head pitch is absolute (body pitch already applied to the neck); head centre sits above and ahead.
    const hp = -q * 0.9 + d.ads * 0.08 + d.flinchP * 0.6;
    frame(FH, d.flinchY * 0.4 - 0.2 * dSway, hp - 0.12 * dBob, d.ads * 0.12 + d.flinchR * 0.8 + d.cant + 0.22 * dSway);
    place(out.head, neck, FH, 0.9, 0.35 * d.ads, R.head - R.neck);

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
    frame(FA, d.flinchY * 0.4, -q - kick * 0.09 + rl * 0.35, rl * 0.55 + d.flinchR * 0.3);
    const a = d.ads, hp0 = H.hip, ap = H.ads;
    const of = hp0[0] + (ap[0] - hp0[0]) * a - kick * 1.4 - rl * 3;
    const orr = hp0[1] + (ap[1] - hp0[1]) * a + rl * 1.5;
    const ou = hp0[2] + (ap[2] - hp0[2]) * a - rl * 5;
    // The stock rides the shoulder: the grip swings about the right shoulder with the aim.
    const gun = place(out.gun, shR, FA, of, orr, ou);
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
      // Fore-end cupped from below: palm up and in, the fingers wrap round the left side.
      set(T[0], G[2][0] * 0.55 + G[1][0] * 0.84, G[2][1] * 0.55 + G[1][1] * 0.84, G[2][2] * 0.55 + G[1][2] * 0.84);
      set(T[1], -G[0][0], -G[0][1], -G[0][2]);
    }
    handFrame(hl, T[0], T[1]);
    const wL = place(out.wristL, sup, hl, -HAND_A, -HAND_B, 0);
    // Dancing: whatever is in hand goes up over the head and is waved side to side on the beat.
    if (dk > 0) {
      const ux = -5 * dk, uy = 6 * dSway, uz = (13 + 3 * dBob) * dk;
      gun[0] += ux; gun[1] += uy; gun[2] += uz; wR[0] += ux; wR[1] += uy; wR[2] += uz; wL[0] += ux; wL[1] += uy; wL[2] += uz;
    }
    // Both hands must really reach the gun: when a hold would stretch an arm past its length
    // (long guns at the hip, steep aim), the whole gun comes back towards the chest instead
    // of a hand floating off the fore-end.
    {
      const reach = (R.upperArm + R.foreArm) * 0.97;
      for (let it = 0; it < 3; it++) {
        const eL = len(sub(T[6], wL, shL)) - reach, eR = len(sub(T[7], wR, shR)) - reach;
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
    norm(pr, pr);
    const lo = H.two ? -0.75 : -0.6;
    set(pl, -0.2 * FC[0][0] + lo * FC[1][0] - FC[2][0], -0.2 * FC[0][1] + lo * FC[1][1] - FC[2][1], -0.2 * FC[0][2] + lo * FC[1][2] - FC[2][2]);
    norm(pl, pl);
    ik(out.elbowR, wR, shR, wR, R.upperArm, R.foreArm, pr);
    ik(out.elbowL, wL, shL, wL, R.upperArm, R.foreArm, pl);

    // Frames out.
    copyF(out.pelvisF, FP); copyF(out.torsoF, FC); copyF(out.headF, FH);

    // Everything to world space.
    for (const n of JOINTS) toWorld(out[n]);
    for (const n of FRAMES) { const F = out[n]; dirWorld(F[0]); dirWorld(F[1]); dirWorld(F[2]); }
    for (const n of POLES) dirWorld(out[n]);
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

  RH.skeleton = { cycleOf, stanceOf, stanceFor, HAND_A, HAND_B, REST, JOINTS, FRAMES, HOLD, create, drivers, solve, pose, ik, frame };
  if (typeof module !== 'undefined' && module.exports) module.exports = RH.skeleton;
})(globalThis.RH = globalThis.RH || {});
