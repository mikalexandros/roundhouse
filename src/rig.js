// The fighters' bones: which there are, where they sit in the bind pose, and how they follow from the joints
// of RH.skeleton (the same joints the hit boxes use). Plain numbers, no THREE: the page poses the drawn bodies
// with it and tools/fighters binds the meshes to it.
//
// Nineteen bones carry the body. Round every joint sits a helper that turns half as far as the limb below it,
// which keeps knees, elbows and shoulders full when they bend. The rest are the small things: toes, fingers,
// eyelids, eyes, the skirts of a coat, a scarf's tails, a bag and a pack that swing.
(function (RH) {
  'use strict';

  const M = 1 / 40;
  const SIDE = ['L', 'R'];
  const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavicle_L', 'upperarm_L', 'forearm_L', 'hand_L',
    'clavicle_R', 'upperarm_R', 'forearm_R', 'hand_R', 'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R'];
  // Half-way helpers: name, the bone above, the bone below, the joint they sit on.
  const HALF = [];
  for (const L of SIDE) HALF.push(['h_shoulder_' + L, 'clavicle_' + L, 'upperarm_' + L, 'shoulder' + L], ['h_elbow_' + L, 'upperarm_' + L, 'forearm_' + L, 'elbow' + L], ['h_wrist_' + L, 'forearm_' + L, 'hand_' + L, 'wrist' + L],
    ['h_hip_' + L, 'hips', 'thigh_' + L, 'hip' + L], ['h_knee_' + L, 'thigh_' + L, 'shin_' + L, 'knee' + L], ['h_ankle_' + L, 'shin_' + L, 'foot_' + L, 'ankle' + L]);
  // Fingers: the index on its own (it pulls the trigger), the other three together, the thumb.
  const FING = [];
  for (const L of SIDE) for (const f of ['i1', 'i2', 'i3', 'f1', 'f2', 'f3', 't1', 't2']) FING.push(f + '_' + L);
  // Everything else hangs off one bone at a fixed point (bind pose, metres).
  const FREE = [
    ['toe_L', 'foot_L', [0.122, 0.028, -0.115]], ['toe_R', 'foot_R', [0.122, 0.028, 0.115]],
    ['lid_L', 'head', [0.079, 1.694, -0.0349]], ['lid_R', 'head', [0.079, 1.694, 0.0349]],
    ['eye_L', 'head', [0.079, 1.694, -0.0349]], ['eye_R', 'head', [0.079, 1.694, 0.0349]],
    ['pack', 'chest', [-0.12, 1.42, 0]], ['bag', 'hips', [0, 1.02, 0]],
    ['tail1', 'chest', [0.095, 1.5, -0.03]], ['tail2', 'tail1', [0.13, 1.37, -0.04]],
  ];
  // The skirts of the coat, by the way they face (radians from the front, towards the right).
  const SKIRT = [['skirt_FL', -0.55], ['skirt_FR', 0.55], ['skirt_SL', -1.65], ['skirt_SR', 1.65], ['skirt_BL', -2.6], ['skirt_BR', 2.6]];
  const SKIRT_Y = 0.99;
  for (const s of SKIRT) FREE.push([s[0], 'hips', [Math.cos(s[1]) * 0.12, SKIRT_Y, Math.sin(s[1]) * 0.17]]);
  const ALL = BONES.concat(HALF.map((h) => h[0]), FING, FREE.map((f) => f[0]));
  const B = {}; ALL.forEach((n, i) => { B[n] = i; });

  // What a vertex is made of (src/body.js holds the colours and the finish of each).
  const MAT = {};
  ['SKIN', 'JACKET', 'JDARK', 'BAND', 'TROUSER', 'PATCH', 'BOOT', 'SOLE', 'BELT', 'METAL', 'GLOVE', 'LINING', 'HAIR', 'CAP', 'CANVAS', 'STRAP', 'SCARF', 'EYE', 'LENS', 'RUBBER', 'BANDANA', 'BLANKET', 'KNIT', 'LACE', 'BRASS', 'FLEECE'].forEach((n, i) => { MAT[n] = i; });

  // Finger joints in hand space (x palm normal, y to the knuckles, z across; mirrored for the left hand), the
  // same as tools/fighters/outfits.js models them, bent CURL already.
  const CURL = [0.35, 0.4, 0.25];
  const chain = (y, z, len) => { const P = [[0.001, y, z]]; let a = 0; for (let j = 0; j < 2; j++) { a += CURL[j]; const p = P[j]; P.push([p[0] + Math.sin(a) * len[j], p[1] + Math.cos(a) * len[j], z]); } return P; };
  const INDEX = chain(0.094, -0.0312, [0.042, 0.027]), REST3 = chain(0.0955, 0.006, [0.043, 0.0275]);
  const THUMB = [[0.006, 0.018, -0.03], [0.03, 0.046, -0.046]];

  const vnorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // The bind pose as a skeleton record: standing, arms in a relaxed A.
  function bindRecord() {
    const o = RH.skeleton.create();
    o.alive = true;
    const set = (a, x, y, z) => { a[0] = x; a[1] = y; a[2] = z; };
    set(o.pelvis, 0, 0, 40); set(o.chest, -0.4, 0, 52); set(o.neck, -0.2, 0, 61); set(o.head, 0.8, 0, 67);
    for (const s of [-1, 1]) {
      const L = s < 0 ? 'L' : 'R';
      set(o['hip' + L], 0, s * 4.5, 38); set(o['knee' + L], 0.4, s * 4.4, 20); set(o['ankle' + L], -0.2, s * 4.4, 4); set(o['toe' + L], 7, s * 4.8, 1.2);
      set(o['clav' + L], 0.6, s * 1.4, 59.6); set(o['shoulder' + L], -0.4, s * 8.5, 58);
      const dir = vnorm([0.12, s * 0.616, -0.788]), el = vadd(o['shoulder' + L], vmul(dir, 12.4));
      const dir2 = vnorm(vadd(dir, [0.28, 0, 0])), wr = vadd(el, vmul(dir2, 10.8));
      set(o['elbow' + L], el[0], el[1], el[2]); set(o['wrist' + L], wr[0], wr[1], wr[2]);
      const Y = dir2; let X = [0, -s, 0]; X = vnorm(vadd(X, vmul(Y, -vdot(X, Y))));
      const Z = vcross(Y, X), F = o['hand' + L + 'F'];
      set(F[0], X[0], X[1], X[2]); set(F[1], Y[0], Y[1], Y[2]); set(F[2], Z[0], Z[1], Z[2]);
      const pole = vnorm(vadd([-1, 0, 0], vmul(dir, vdot([1, 0, 0], dir))));
      set(o['elbowPole' + L], pole[0], pole[1], pole[2]); set(o['kneePole' + L], 1, 0, 0.15);
    }
    return o;
  }

  // ---------- the nineteen, from a skeleton record ----------
  // Matrices are column-major arrays of 16 (THREE's elements), relative to the sim point (px, py, pz), in
  // metres, y up. No closures or arrays made here: it runs for every fighter every frame.
  const KEYS = {};
  for (const L of SIDE) KEYS[L] = { clav: 'clav' + L, shoulder: 'shoulder' + L, elbow: 'elbow' + L, wrist: 'wrist' + L, hip: 'hip' + L, knee: 'knee' + L, ankle: 'ankle' + L, toe: 'toe' + L, elbowPole: 'elbowPole' + L, kneePole: 'kneePole' + L, handF: 'hand' + L + 'F', footF: 'foot' + L + 'F',
    b: ['clavicle_', 'upperarm_', 'forearm_', 'hand_', 'thigh_', 'shin_', 'foot_'].map((n) => B[n + L]) };
  const FO = [0, 0, 0], FB = [0, 0, 0], FA = [0, 0, 0], F1 = [0, 0, 0], F2 = [0, 0, 0], F3 = [0, 0, 0];
  let FPX = 0, FPY = 0, FPZ = 0;
  const fP = (o, a) => { o[0] = (a[0] - FPX) * M; o[1] = (a[2] - FPZ) * M; o[2] = (a[1] - FPY) * M; return o; };
  const fD = (o, a) => { o[0] = a[0]; o[1] = a[2]; o[2] = a[1]; return o; };
  // y along the bone (FB), x the reference (FA) made square to it, z = x cross y; the joint at FO.
  function fPut(e) {
    let l = Math.hypot(FB[0], FB[1], FB[2]) || 1;
    const b0 = FB[0] / l, b1 = FB[1] / l, b2 = FB[2] / l, k = FA[0] * b0 + FA[1] * b1 + FA[2] * b2;
    let a0 = FA[0] - b0 * k, a1 = FA[1] - b1 * k, a2 = FA[2] - b2 * k;
    l = Math.hypot(a0, a1, a2);
    if (l < 1e-5) { a0 = b1; a1 = -b0; a2 = 0; l = Math.hypot(a0, a1); if (l < 1e-5) { a0 = 1; a1 = 0; a2 = 0; l = 1; } }
    a0 /= l; a1 /= l; a2 /= l;
    e[0] = a0; e[1] = a1; e[2] = a2; e[3] = 0; e[4] = b0; e[5] = b1; e[6] = b2; e[7] = 0;
    e[8] = a1 * b2 - a2 * b1; e[9] = a2 * b0 - a0 * b2; e[10] = a0 * b1 - a1 * b0; e[11] = 0;
    e[12] = FO[0]; e[13] = FO[1]; e[14] = FO[2]; e[15] = 1;
  }
  function fSeg(e, from, to, ref) { fP(FO, from); fP(F1, to); FB[0] = F1[0] - FO[0]; FB[1] = F1[1] - FO[1]; FB[2] = F1[2] - FO[2]; fD(FA, ref); fPut(e); }
  function fPerpAdd(a, b) {
    const l = Math.hypot(FB[0], FB[1], FB[2]) || 1, x0 = FB[0] / l, x1 = FB[1] / l, x2 = FB[2] / l;
    const ka = a[0] * x0 + a[1] * x1 + a[2] * x2, kb = b[0] * x0 + b[1] * x1 + b[2] * x2;
    const p0 = a[0] - x0 * ka, p1 = a[1] - x1 * ka, p2 = a[2] - x2 * ka, la = Math.hypot(p0, p1, p2) || 1;
    const q0 = b[0] - x0 * kb, q1 = b[1] - x1 * kb, q2 = b[2] - x2 * kb, lb = Math.hypot(q0, q1, q2) || 1;
    FA[0] = p0 / la + q0 / lb; FA[1] = p1 / la + q1 / lb; FA[2] = p2 / la + q2 / lb;
  }
  function frames(rec, px, py, pz, E) {
    FPX = px; FPY = py; FPZ = pz;
    fP(FO, rec.pelvis); fD(FB, rec.pelvisF[2]); fD(FA, rec.pelvisF[0]); fPut(E[B.hips]);
    fD(F2, rec.pelvisF[0]); fD(F3, rec.torsoF[0]);
    fP(FO, rec.pelvis); fP(F1, rec.chest); FB[0] = F1[0] - FO[0]; FB[1] = F1[1] - FO[1]; FB[2] = F1[2] - FO[2];
    FA[0] = F2[0] + F3[0]; FA[1] = F2[1] + F3[1]; FA[2] = F2[2] + F3[2]; fPut(E[B.spine]);
    fSeg(E[B.chest], rec.chest, rec.neck, rec.torsoF[0]);
    fD(F2, rec.headF[0]); fD(F3, rec.torsoF[0]);
    fP(FO, rec.neck); fP(F1, rec.head); FB[0] = F1[0] - FO[0]; FB[1] = F1[1] - FO[1]; FB[2] = F1[2] - FO[2];
    FA[0] = F2[0] + F3[0]; FA[1] = F2[1] + F3[1]; FA[2] = F2[2] + F3[2]; fPut(E[B.neck]);
    FO[0] = (FO[0] + F1[0]) * 0.5; FO[1] = (FO[1] + F1[1]) * 0.5; FO[2] = (FO[2] + F1[2]) * 0.5;
    fD(FB, rec.headF[2]); fD(FA, rec.headF[0]); fPut(E[B.head]);
    for (let si = 0; si < 2; si++) {
      const K = KEYS[SIDE[si]], b = K.b;
      fSeg(E[b[0]], rec[K.clav], rec[K.shoulder], rec.torsoF[0]);
      fSeg(E[b[1]], rec[K.shoulder], rec[K.elbow], rec[K.elbowPole]);
      fP(FO, rec[K.elbow]); fP(F1, rec[K.wrist]); FB[0] = F1[0] - FO[0]; FB[1] = F1[1] - FO[1]; FB[2] = F1[2] - FO[2];
      fD(F2, rec[K.elbowPole]); fD(F3, rec[K.handF][0]); fPerpAdd(F2, F3); fPut(E[b[2]]);
      fP(FO, rec[K.wrist]); fD(FB, rec[K.handF][1]); fD(FA, rec[K.handF][0]); fPut(E[b[3]]);
      fSeg(E[b[4]], rec[K.hip], rec[K.knee], rec[K.kneePole]);
      fSeg(E[b[5]], rec[K.knee], rec[K.ankle], rec[K.kneePole]);
      fSeg(E[b[6]], rec[K.ankle], rec[K.toe], rec[K.footF][2]);
    }
  }

  // ---------- small matrix work on arrays of 16 ----------
  // o = a * b (rigid: the bottom row is 0 0 0 1).
  function mulM(o, a, b) {
    for (let c = 0; c < 4; c++) {
      const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = c === 3 ? 1 : 0;
      o[c * 4] = a[0] * x + a[4] * y + a[8] * z + a[12] * w;
      o[c * 4 + 1] = a[1] * x + a[5] * y + a[9] * z + a[13] * w;
      o[c * 4 + 2] = a[2] * x + a[6] * y + a[10] * z + a[14] * w;
      o[c * 4 + 3] = w;
    }
    return o;
  }
  function invM(o, a) {
    const x = a[12], y = a[13], z = a[14];
    const m0 = a[0], m1 = a[1], m2 = a[2], m4 = a[4], m5 = a[5], m6 = a[6], m8 = a[8], m9 = a[9], m10 = a[10];
    o[0] = m0; o[1] = m4; o[2] = m8; o[3] = 0; o[4] = m1; o[5] = m5; o[6] = m9; o[7] = 0; o[8] = m2; o[9] = m6; o[10] = m10; o[11] = 0;
    o[12] = -(m0 * x + m1 * y + m2 * z); o[13] = -(m4 * x + m5 * y + m6 * z); o[14] = -(m8 * x + m9 * y + m10 * z); o[15] = 1;
    return o;
  }
  const newM = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  function quat(q, e) {
    const a = e[0], b = e[5], c = e[10], t = a + b + c;
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q[3] = s / 4; q[0] = (e[6] - e[9]) / s; q[1] = (e[8] - e[2]) / s; q[2] = (e[1] - e[4]) / s; }
    else if (a > b && a > c) { const s = Math.sqrt(1 + a - b - c) * 2; q[3] = (e[6] - e[9]) / s; q[0] = s / 4; q[1] = (e[4] + e[1]) / s; q[2] = (e[8] + e[2]) / s; }
    else if (b > c) { const s = Math.sqrt(1 + b - a - c) * 2; q[3] = (e[8] - e[2]) / s; q[0] = (e[4] + e[1]) / s; q[1] = s / 4; q[2] = (e[9] + e[6]) / s; }
    else { const s = Math.sqrt(1 + c - a - b) * 2; q[3] = (e[1] - e[4]) / s; q[0] = (e[8] + e[2]) / s; q[1] = (e[9] + e[6]) / s; q[2] = s / 4; }
    return q;
  }
  function rotQ(e, x, y, z, w) {
    const l = Math.hypot(x, y, z, w) || 1; x /= l; y /= l; z /= l; w /= l;
    e[0] = 1 - 2 * (y * y + z * z); e[1] = 2 * (x * y + z * w); e[2] = 2 * (x * z - y * w); e[3] = 0;
    e[4] = 2 * (x * y - z * w); e[5] = 1 - 2 * (x * x + z * z); e[6] = 2 * (y * z + x * w); e[7] = 0;
    e[8] = 2 * (x * z + y * w); e[9] = 2 * (y * z - x * w); e[10] = 1 - 2 * (x * x + y * y); e[11] = 0; e[15] = 1;
    return e;
  }
  // A turn of a about the axis (x, y, z), the origin kept.
  function rotA(e, x, y, z, a) { const s = Math.sin(a / 2); e[12] = e[13] = e[14] = 0; return rotQ(e, x * s, y * s, z * s, Math.cos(a / 2)); }

  // ---------- bind ----------
  let BIND = null;
  // { E: bind matrix of every bone, inv: their inverses, J: the joints in metres }
  function bind() {
    if (BIND) return BIND;
    const rec = bindRecord(), E = ALL.map(newM), J = {};
    frames(rec, 0, 0, 0, E);
    for (const n of RH.skeleton.JOINTS) J[n] = [rec[n][0] * M, rec[n][2] * M, rec[n][1] * M];
    const at = (e, p) => { e[12] = p[0]; e[13] = p[1]; e[14] = p[2]; };
    for (const h of HALF) at(E[B[h[0]]], J[h[3]]);
    for (const f of FREE) at(E[B[f[0]]], f[2]);
    for (const L of SIDE) {
      const s = L === 'L' ? -1 : 1, H = E[B['hand_' + L]], t = newM();
      const hang = (n, p) => { at(t, [p[0], p[1], p[2] * s]); mulM(E[B[n + '_' + L]], H, t); };
      INDEX.forEach((p, i) => hang('i' + (i + 1), p)); REST3.forEach((p, i) => hang('f' + (i + 1), p)); THUMB.forEach((p, i) => hang('t' + (i + 1), p));
    }
    BIND = { E, inv: E.map((e) => invM(newM(), e)), J };
    return BIND;
  }

  // ---------- the rest, from the nineteen ----------
  // x: what the small bones do, all optional numbers (radians):
  //   grip [left, right] 0 open .. 1 closed, trig (the right index finger), flat [left, right] fingers straight out
  //   toe [left, right], blink 0..1, eyeY, eyeP, skirt [6], bagP, bagR, packP, packR, tailP, tailR, tail2P, tail2R
  const SK = ALL.map(newM), T1 = newM(), T2 = newM(), QA = [0, 0, 0, 1], QB = [0, 0, 0, 1];
  const HB = HALF.map((h) => [B[h[0]], B[h[1]], B[h[2]]]);
  const FG = {}; for (const L of SIDE) FG[L] = { hand: B['hand_' + L], i: ['i1_', 'i2_', 'i3_'].map((n) => B[n + L]), f: ['f1_', 'f2_', 'f3_'].map((n) => B[n + L]), t: ['t1_', 't2_'].map((n) => B[n + L]) };
  // How far the fingers go beyond the bend they are modelled with: closed on a grip, straight, and resting on a trigger.
  const CLOSED = [0.92, 1.02, 0.5], OPEN = [-0.24, -0.22, -0.12], TRIG = [0.12, 0.42, 0.3];
  const hangers = FREE.map((f) => [B[f[0]], B[f[1]]]);
  // o: bone b's own turn R (T1's rotation) about its place on a parent whose skinning matrix is S.
  function hang(E, b, S, inv, e0) {
    // E = S * bind(b) * R; bind(b) of these bones is a move only.
    const x = e0[12], y = e0[13], z = e0[14], o = E[b];
    void inv;
    T2[0] = T1[0]; T2[1] = T1[1]; T2[2] = T1[2]; T2[4] = T1[4]; T2[5] = T1[5]; T2[6] = T1[6]; T2[8] = T1[8]; T2[9] = T1[9]; T2[10] = T1[10]; T2[12] = x; T2[13] = y; T2[14] = z;
    mulM(o, S, T2);
  }
  function fingers(E, L, grip, flat, trig, BD) {
    const g = FG[L], H = E[g.hand], s = L === 'L' ? -1 : 1;
    for (let w = 0; w < 2; w++) {
      const list = w ? g.f : g.i, P = w ? REST3 : INDEX;
      let up = H, x = 0, y = 0;
      for (let j = 0; j < 3; j++) {
        const rest = -0.02 + 0.08 * j * (w ? 1 : 0.7); // hanging loose
        let a = rest + (CLOSED[j] - rest) * grip;
        if (!w && trig >= 0) a = TRIG[j] + (j ? 0.32 : 0.1) * trig;
        a += (OPEN[j] - a) * flat;
        const c = Math.cos(a), n = Math.sin(a);
        T1[0] = c; T1[1] = -n; T1[2] = 0; T1[4] = n; T1[5] = c; T1[6] = 0; T1[8] = 0; T1[9] = 0; T1[10] = 1;
        T1[12] = P[j][0] - x; T1[13] = P[j][1] - y; T1[14] = j ? 0 : P[j][2] * s;
        mulM(E[list[j]], up, T1);
        up = E[list[j]]; x = P[j][0]; y = P[j][1];
      }
    }
    // The thumb is modelled round a grip; open, it swings out beside the hand.
    let up = H, x = 0, y = 0, z = 0;
    for (let j = 0; j < 2; j++) {
      const a = (1 - grip) * (j ? 0.25 : 0.32) + flat * (j ? 0.2 : 0.3), c = Math.cos(a), n = Math.sin(a);
      T1[0] = c; T1[1] = n; T1[2] = 0; T1[4] = -n; T1[5] = c; T1[6] = 0; T1[8] = 0; T1[9] = 0; T1[10] = 1;
      T1[12] = THUMB[j][0] - x; T1[13] = THUMB[j][1] - y; T1[14] = (THUMB[j][2] - z) * s;
      mulM(E[g.t[j]], up, T1);
      up = E[g.t[j]]; x = THUMB[j][0]; y = THUMB[j][1]; z = THUMB[j][2];
    }
    void BD;
  }
  function small(E, x) {
    const BD = bind(), I = BD.inv;
    const skin = (b) => mulM(SK[b], E[b], I[b]);
    for (let i = 0; i < 19; i++) skin(i);
    for (let i = 0; i < HB.length; i++) {
      const [b, p, c] = HB[i], e = E[b];
      quat(QA, SK[p]); quat(QB, SK[c]);
      const k = QA[0] * QB[0] + QA[1] * QB[1] + QA[2] * QB[2] + QA[3] * QB[3] < 0 ? -1 : 1;
      rotQ(e, QA[0] + k * QB[0], QA[1] + k * QB[1], QA[2] + k * QB[2], QA[3] + k * QB[3]);
      e[12] = E[c][12]; e[13] = E[c][13]; e[14] = E[c][14];
    }
    fingers(E, 'L', x.gripL, x.flatL, -1, BD); fingers(E, 'R', x.gripR, x.flatR, x.trig, BD);
    for (let i = 0; i < hangers.length; i++) {
      const [b, p] = hangers[i];
      if (i < 2) rotA(T1, 0, 0, 1, i ? x.toeR : x.toeL);
      else if (i < 4) rotA(T1, 0, 0, 1, -0.98 * x.blink - 0.22 * Math.max(-0.4, x.eyeP));
      else if (i < 6) { rotA(T1, 0, 1, 0, -x.eyeY); rotA(T2, 0, 0, 1, -x.eyeP); const q = T1.slice(); mulM(T1, q, T2); }
      else if (i === 6) rotA(T1, x.packR, 0, x.packP, 1);
      else if (i === 7) rotA(T1, x.bagR, 0, x.bagP, 1);
      else if (i === 8) rotA(T1, x.tailR, 0, x.tailP, 1);
      else if (i === 9) rotA(T1, x.tail2R, 0, x.tail2P, 1);
      else { const a = SKIRT[i - 10][1]; rotA(T1, -Math.sin(a), 0, Math.cos(a), x.skirt[i - 10]); }
      // A small vector as a turn: its length is the angle.
      if (i >= 6 && i <= 9) { const vx = i === 6 ? x.packR : i === 7 ? x.bagR : i === 8 ? x.tailR : x.tail2R, vz = i === 6 ? x.packP : i === 7 ? x.bagP : i === 8 ? x.tailP : x.tail2P, l = Math.hypot(vx, vz); if (l > 1e-6) rotA(T1, vx / l, 0, vz / l, l); else rotA(T1, 0, 0, 1, 0); }
      hang(E, b, p >= 19 ? skin(p) : SK[p], I, BD.E[b]);
    }
  }
  const loose = () => ({ gripL: 1, gripR: 1, flatL: 0, flatR: 0, trig: 0, toeL: 0, toeR: 0, blink: 0, eyeY: 0, eyeP: 0, skirt: [0, 0, 0, 0, 0, 0], bagP: 0, bagR: 0, packP: 0, packR: 0, tailP: 0, tailR: 0, tail2P: 0, tail2R: 0 });

  RH.rig = { MAT, BONES, ALL, B, HALF, SKIRT, SKIRT_Y, SIDE, KEYS, INDEX, REST3, THUMB, bindRecord, bind, frames, small, loose, mulM, invM, newM };
  if (typeof module !== 'undefined' && module.exports) module.exports = RH.rig;
})(globalThis.RH = globalThis.RH || {});
