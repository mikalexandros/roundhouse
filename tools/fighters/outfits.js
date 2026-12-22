// The three fighters as garments: the scout (0: peaked cap, scarf, belted work coat, satchel), the parka
// (1: hood, goggles, neckerchief, backpack) and the rambler (2: striped roll-neck, bush hat, glasses, daypack).
// Every piece of clothing is its own closed shape lying over the one below it, as in life; what never shows
// is cut away in bake.js. Metres; the figure stands in the bind pose of src/rig.js.
'use strict';
const S = require('./sdf.js');
const { smooth, smin, smax, add, sub, mul, dot, norm, lerp, noise, sph, ell, box, cap, tor, drum, uni, cut, both, grow, under, loft, limb, folds, patch, rect, slab, hit, euler, face } = S;
const PI = Math.PI;

// J: joints of the bind pose; M: materials (names to numbers, src/rig.js).
module.exports = function outfit(kind, J, M) {
  const G = [];
  // o: { mat, reg, h, keep, seam, along, tiny, two (keeps its inside), hide }
  const put = (name, f, lo, hi, o) => { G.push(Object.assign({ name, f, lo, hi, h: 0.005, keep: 1000, reg: 'T' }, o)); return f; };
  const about = (c, r) => [sub(c, r), add(c, r)];
  const rnd = S.rng(4100 + kind * 97);
  const scout = kind === 0, parka = kind === 1, ramb = kind === 2;

  // ---------- trousers ----------
  const lw = ramb ? 0.9 : parka ? 1.06 : 1;
  const hemY = ramb ? 0.232 : 0.215;
  const legF = {}, legRim = {};
  for (const s of [-1, 1]) {
    const F = [];
    // Behind the knee the cloth bunches; in front it is drawn tight over the kneecap.
    F.push({ s: 0.405, th: PI, span: 1.5, amp: 0.0055, w: 0.013, slant: 0.02 * s }, { s: 0.437, th: PI + 0.2, span: 1.3, amp: 0.0075, w: 0.012, slant: -0.012 }, { s: 0.47, th: PI - 0.2, span: 1.4, amp: 0.006, w: 0.013, slant: 0.014 });
    F.push({ s: 0.375, th: 0.4, span: 1.0, amp: 0.0035, w: 0.014, slant: 0.03 }, { s: 0.505, th: -0.3, span: 1.1, amp: 0.004, w: 0.013, slant: -0.026 });
    // Drags from the crotch over the thigh.
    F.push({ s: 0.05, th: -0.7, span: 1.3, amp: 0.006, w: 0.014, slant: -0.05 }, { s: 0.1, th: -0.5, span: 1.2, amp: 0.005, w: 0.016, slant: -0.06 }, { s: 0.17, th: 0.3, span: 1.0, amp: 0.0032, w: 0.018, slant: 0.05 });
    F.push({ s: 0.07, th: PI - 0.4, span: 1.2, amp: 0.005, w: 0.016, slant: 0.045 }, { s: 0.25, th: PI + 0.5, span: 1.0, amp: 0.0035, w: 0.018, slant: 0.05 });
    // Stacked over the boots.
    for (let i = 0; i < 4; i++) F.push({ s: 0.585 + i * 0.03 + rnd() * 0.006, th: (rnd() - 0.5) * 2 + (i & 1 ? PI : 0), span: 2.2 + rnd() * 0.8, amp: ramb ? 0.0045 : 0.0068 + rnd() * 0.002, w: 0.0115 + rnd() * 0.002, slant: (rnd() - 0.5) * 0.02 });
    const fo = folds(F), k = lw;
    const rad = [[0, 0.092 * k, 0.104 * k, 0.088 * k, 0.078], [0.15, 0.09 * k, 0.096 * k, 0.086 * k, 0.076], [0.3, 0.079 * k, 0.078 * k, 0.075 * k, 0.071 * k], [0.43, 0.071 * k, 0.067 * k, 0.067 * k, 0.065 * k], [0.54, 0.065 * k, 0.075 * k, 0.067 * k, 0.065 * k],
      ramb ? [0.65, 0.063, 0.068, 0.064, 0.063] : [0.655, 0.074 * k, 0.08 * k, 0.075 * k, 0.073 * k], ramb ? [0.75, 0.067, 0.07, 0.067, 0.066] : [0.75, 0.061, 0.064, 0.061, 0.06]];
    legF[s] = limb([[0, 0.945, s * 0.1], [0.014, 0.5, s * 0.109], [-0.006, hemY, s * 0.111]], [1, 0, 0], s, rad, (q, th, x, y, z) => fo(q, th) + noise(x * 16, y * 11, z * 16) * 0.0022);
  }
  const seat = ell([-0.012, 0.945, 0], [ramb ? 0.104 : 0.122 * lw, 0.105, ramb ? 0.147 : 0.172 * lw]);
  const seatF = uni([seat, ...[-1, 1].map((s) => ell([ramb ? -0.045 : -0.052, 0.9, s * 0.073], [ramb ? 0.068 : 0.078, 0.085, ramb ? 0.076 : 0.082]))], 0.05);
  const trousers = (x, y, z) => { const a = legF[-1](x, y, z), b = legF[1](x, y, z), c = seatF(x, y, z); return smin(smin(a, b, 0.018), c, 0.055); };
  const legHole = (x, y, z) => { const s = z < 0 ? -1 : 1; return Math.hypot((x + 0.006) / 0.053, (z - s * 0.111) / 0.052) * 0.05 - 0.05 + Math.max(0, y - hemY - 0.03) * 2; };
  put('trousers', cut(trousers, legHole, 0.006), [-0.18, hemY - 0.03, -0.25], [0.15, 1.06, 0.25], {
    mat: M.TROUSER, reg: 'LEG', keep: 5200, h: 0.0052, along: (x, y, z) => { const s = z < 0 ? -1 : 1, R = {}; legF[s].probe(x, y, z, R); return R.s; },
    // Side seam and the hem.
    seam: (x, y, z) => { const s = z < 0 ? -1 : 1, R = {}; legF[s].probe(x, y, z, R); return y < 0.86 ? Math.min(Math.hypot(R.u + 0.004, R.w > 0 ? 0 : 1), Math.abs(y - hemY - 0.022)) : 1; } });
  if (ramb) for (const s of [-1, 1]) {
    // Corduroys turned up once.
    const f = cut((x, y, z) => smax(legF[s](x, y, z) - 0.0085, Math.abs(y - hemY - 0.028) - 0.026, 0.008), legHole, 0.004);
    put('turnup' + s, f, [-0.1, hemY - 0.02, s * 0.111 - 0.1], [0.1, hemY + 0.08, s * 0.111 + 0.1], { mat: M.TROUSER, reg: 'LEG', keep: 520, along: (x, y) => y + 0.4 });
  }
  if (ramb) for (const s of [-1, 1]) {
    // Two patch pockets behind.
    const c = [-0.12, 0.853, s * 0.078], m = face([-1, 0, s * 0.18]), rb = (x, y, z) => rect(c, 0.056, 0.046, 0.012, m)(x, y - Math.abs(z - c[2]) * 0.2, z);
    put('backpocket' + s, patch(trousers, 0.0062, rb, 0.006), [-0.2, 0.77, c[2] - 0.07], [-0.03, 0.93, c[2] + 0.07], { mat: M.TROUSER, reg: 'LEG', keep: 380, h: 0.0045, seam: (x, y, z) => Math.abs(rb(x, y, z) + 0.007) });
  }
  if (!ramb) for (const s of [-1, 1]) {
    // Knee patches sewn on by hand, and cargo pockets on the parka's outer thighs.
    const kc = [0.05, 0.505, s * 0.109];
    const rim = rect(kc, 0.056, 0.048, 0.02, face([1, 0.05, s * 0.1]));
    put('knee' + s, patch(legF[s], 0.0072, rim, 0.006), [0, 0.42, s * 0.109 - 0.09], [0.13, 0.59, s * 0.109 + 0.09], { mat: M.PATCH, reg: 'LEG', keep: 420, seam: (x, y, z) => Math.abs(rim(x, y, z) + 0.007) });
    if (parka) {
      const c = [0.012, 0.7, s * 0.19], m = face([0.12, 0.06, s]), r1 = rect(c, 0.07, 0.062, 0.012, m), r2 = rect(add(c, [0, 0.052, 0]), 0.026, 0.067, 0.008, m);
      put('cargo' + s, patch(legF[s], 0.021, r1, 0.016), ...about(c, [0.1, 0.1, 0.09]), { mat: M.TROUSER, reg: 'LEG', keep: 420, along: (x, y) => y, seam: (x, y, z) => Math.abs(r1(x, y, z) + 0.008) });
      put('cargoflap' + s, patch(legF[s], 0.0275, r2, 0.007), ...about(add(c, [0, 0.05, 0]), [0.1, 0.06, 0.09]), { mat: M.PATCH, reg: 'LEG', keep: 260, seam: (x, y, z) => Math.abs(r2(x, y, z) + 0.006) });
    }
  }

  // ---------- boots ----------
  for (const s of [-1, 1]) {
    const Z = s * 0.111, at = (x, y, z) => [x, y, Z + z * s];
    const toeOut = s * 0.045;
    const zc = (x) => Z + toeOut * Math.max(0, x) * 0.6;
    // The foot along x: height of the upper and half width, slightly swung to the outside at the toe.
    const FR = S.rows([[-0.08, 0.07, 0.025], [-0.064, 0.1, 0.0365], [-0.03, 0.125, 0.041], [0.02, 0.126, 0.0415], [0.06, 0.104, 0.0455], [0.1, 0.082, 0.0495], [0.14, 0.07, 0.0505], [0.172, 0.06, 0.044], [0.196, 0.043, 0.024]]);
    const o = [0, 0, 0];
    const foot = (x, y, z) => {
      FR(S.clamp(x, -0.08, 0.196), o);
      const zz = z - zc(x), b = 0.026, h = (o[1] - b) , yy = (y - b);
      const q = Math.pow(Math.pow(Math.abs(yy) / (yy > 0 ? h : 0.014), yy > 0 ? 2.1 : 3) + Math.pow(Math.abs(zz) / o[2], 2.4), 1 / 2.4), r = Math.hypot(yy, zz);
      const d = q > 1e-6 ? r - r / q : -0.02;
      return smax(smax(d, x - 0.196, 0.03), -0.08 - x, 0.03);
    };
    const bf = folds([{ s: 0.05, th: 0.2, span: 1.9, amp: 0.004, w: 0.009, slant: 0.006 }, { s: 0.078, th: -0.1, span: 1.8, amp: 0.0038, w: 0.009, slant: -0.004 }, { s: 0.105, th: PI, span: 1.4, amp: 0.003, w: 0.01, slant: 0.008 }]);
    const shaft = loft([[0.06, -0.018, 0.058, 0.052, 0.047, 2], [0.12, -0.014, 0.056, 0.047, 0.045, 2], [0.19, -0.009, 0.055, 0.052, 0.05, 2], [0.262, -0.006, 0.06, 0.06, 0.057, 2]], (y, th) => bf(0.2 - y, th), 0.006);
    const shaftZ = (x, y, z) => shaft(x, y, (z - Z) * s);
    const crease = (x, y) => (y > 0.05 ? 0.0028 * (Math.exp(-(((x - 0.118) / 0.0055) ** 2)) + 0.8 * Math.exp(-(((x - 0.136) / 0.0055) ** 2))) * smooth(0.05, 0.075, y) : 0);
    const upper = (x, y, z) => smin(foot(x, y, z), shaftZ(x, y, z), 0.035) + crease(x, y);
    const hole = (x, y, z) => Math.hypot((x + 0.006) / 0.05, (z - Z) / 0.049) * 0.05 - 0.046 + Math.max(0, 0.24 - y) * 2;
    const lo = [-0.11, 0, Z - 0.09], hi = [0.23, 0.29, Z + 0.09];
    put('boot' + s, cut(smaxf(upper, (x, y) => 0.024 - y, 0.004), hole, 0.004), lo, hi, { mat: M.BOOT, reg: 'LEG', keep: 1900, h: 0.0044,
      seam: (x, y, z) => { const q = Math.abs(z - zc(x)); return Math.min(Math.abs(x - 0.155 + q * q * 9) + (y < 0.03 ? 1 : 0), Math.abs(Math.hypot(x + 0.075, y - 0.03) - 0.075), Math.abs(y - 0.252)); } });
    // Welt, sole with lugs and a stacked heel.
    const outline = (x, z, g) => { FR(S.clamp(x, -0.08, 0.196), o); const zz = Math.abs(z - zc(x)); return smax(smax(zz - o[2] - g, x - 0.196 - g, 0.05), -0.08 - g - x, 0.045); };
    const lug = (x, y) => (y < 0.012 ? 0.0032 * smooth(-0.2, 0.5, Math.sin(x * 210)) : 0);
    const sole = (x, y, z) => { const e = outline(x, z, 0.0045 - lug(x, y)); const arch = 0.012 * Math.exp(-(((x + 0.002) / 0.022) ** 2)); return smax(smax(e, y - 0.0265, 0.004), arch - y + 0.0005, 0.004); };
    put('sole' + s, sole, lo, [0.23, 0.05, Z + 0.09], { mat: M.SOLE, reg: 'LEG', keep: 1250, h: 0.0036, seam: (x, y) => Math.abs(y - 0.0205) });
    // Tongue, laces over it and brass eyelets.
    const front = (y) => { let x = 0.16; while (upper(x, y, zc(x)) > 0 && x > -0.02) x -= 0.001; return x; };
    const lace = [];
    const eyes = [];
    for (let i = 0; i < 5; i++) {
      const y0 = 0.112 + i * 0.029, y1 = y0 + 0.02, e = 0.021;
      const on = (y, q) => { let x = 0.16; const z = Z + q; while (upper(x, y, z) > 0 && x > -0.04) x -= 0.001; return [x + 0.0034, y, z]; };
      const mid = on((y0 + y1) / 2, 0); lace.push(cap(on(y0, -e), mid, 0.003, 0.003), cap(mid, on(y1, e), 0.003, 0.003), cap(on(y0, e), mid, 0.003, 0.003), cap(mid, on(y1, -e), 0.003, 0.003));
      for (const q of [-e, e]) eyes.push(sph(on(y0, q), 0.0048));
    }
    lace.push(cap([front(0.255) + 0.003, 0.252, Z], [front(0.255) + 0.014, 0.236, Z + 0.026], 0.003, 0.003), cap([front(0.255) + 0.003, 0.252, Z], [front(0.255) + 0.014, 0.234, Z - 0.026], 0.003, 0.003));
    put('lace' + s, uni(lace, 0.001), [0.0, 0.09, Z - 0.05], [0.13, 0.28, Z + 0.05], { mat: M.LACE, reg: 'LEG', keep: 900, h: 0.0024, tiny: 1 });
    put('eyelet' + s, uni(eyes, 0), [0.0, 0.09, Z - 0.05], [0.13, 0.28, Z + 0.05], { mat: M.BRASS, reg: 'LEG', keep: 200, h: 0.0028, tiny: 1 });
    void at;
  }
  function smaxf(a, b, k) { return (x, y, z) => smax(a(x, y, z), b(x, y, z), k); }

  // ---------- the coat, parka or jumper ----------
  const hem = scout ? 0.785 : parka ? 0.815 : 0.885;
  const body = scout ? [
    [hem, -0.008, 0.17, 0.172, 0.226, 2.2], [0.9, -0.002, 0.155, 0.158, 0.208, 2.3], [1.0, 0, 0.137, 0.136, 0.186, 2.3], [1.08, 0.002, 0.129, 0.122, 0.174, 2.3], [1.2, 0.004, 0.14, 0.126, 0.188, 2.4],
    [1.31, 0, 0.144, 0.137, 0.203, 2.5], [1.4, -0.01, 0.124, 0.132, 0.203, 2.4], [1.462, -0.016, 0.092, 0.106, 0.17, 2.1], [1.51, -0.018, 0.074, 0.084, 0.106, 2], [1.545, -0.018, 0.068, 0.074, 0.08, 2]]
    : parka ? [
      [hem, -0.006, 0.176, 0.176, 0.232, 2.3], [0.9, -0.002, 0.172, 0.17, 0.226, 2.3], [0.99, 0, 0.158, 0.154, 0.208, 2.3], [1.055, 0.002, 0.143, 0.138, 0.19, 2.3], [1.13, 0.004, 0.156, 0.146, 0.204, 2.4], [1.22, 0.004, 0.161, 0.149, 0.213, 2.5],
      [1.32, -0.002, 0.155, 0.15, 0.218, 2.5], [1.4, -0.01, 0.134, 0.142, 0.213, 2.4], [1.462, -0.016, 0.1, 0.114, 0.178, 2.1], [1.51, -0.018, 0.08, 0.09, 0.114, 2], [1.545, -0.018, 0.072, 0.078, 0.086, 2]]
      : [
        [hem, -0.004, 0.139, 0.15, 0.186, 2.2], [0.94, 0, 0.14, 0.149, 0.187, 2.2], [1.02, 0.002, 0.128, 0.126, 0.171, 2.2], [1.1, 0.004, 0.121, 0.115, 0.163, 2.2], [1.21, 0.005, 0.127, 0.118, 0.173, 2.3],
        [1.32, 0, 0.13, 0.126, 0.189, 2.4], [1.4, -0.008, 0.113, 0.122, 0.191, 2.3], [1.462, -0.015, 0.086, 0.1, 0.16, 2.1], [1.51, -0.018, 0.07, 0.08, 0.1, 2], [1.545, -0.018, 0.066, 0.072, 0.077, 2]];
  const TF = [];
  const tf = (y, th, span, amp, w, slant) => { TF.push({ s: y, th, span, amp, w, slant }); };
  for (const s of [-1, 1]) {
    // From the armpit down across the chest and the back, and the gather above the waist.
    tf(1.27, s * 1.15, 0.75, 0.0065, 0.016, -s * 0.09); tf(1.225, s * 1.0, 0.7, 0.005, 0.016, -s * 0.07); tf(1.25, s * 2.2, 0.8, 0.0065, 0.017, s * 0.08); tf(1.19, s * 2.3, 0.7, 0.005, 0.016, s * 0.06);
    tf(1.105, s * 1.55, 0.9, 0.0068, 0.014, s * 0.02); tf(1.065, s * 1.3, 1.0, 0.0062, 0.013, -s * 0.03); tf(1.14, s * 2.0, 0.8, 0.0052, 0.014, -s * 0.03); tf(1.08, s * 2.6, 0.7, 0.0055, 0.014, s * 0.03);
    tf(1.02, s * 0.8, 0.7, 0.0045, 0.014, s * 0.04); tf(1.02, s * 2.2, 0.7, 0.0045, 0.015, -s * 0.04);
  }
  const tfold = folds(TF), wave = scout ? 1 : parka ? 0.8 : 0.25, soft = ramb ? 0.65 : parka ? 1.25 : 1;
  // Below the waist the cloth hangs in soft upright waves.
  const hang = (y, th) => wave * smooth(1.0, 0.84, y) * (0.006 * Math.sin(th * 5 + 0.7) + 0.0045 * Math.sin(th * 8 + 2.1 + y * 6));
  const drawn = (y) => (parka ? -0.011 * Math.exp(-(((y - 1.055) / 0.018) ** 2)) : 0);
  const tors = loft(body, (y, th, x, z) => tfold(y, th) * soft + hang(y, th) + drawn(y) + noise(x * 12, y * 9, z * 12) * 0.0026, 0.012);
  const yokes = uni([-1, 1].map((s) => cap([-0.02, 1.478, s * 0.075], [-0.012, 1.446, s * (ramb ? 0.172 : 0.18)], 0.05, ramb ? 0.05 : parka ? 0.066 : 0.058)), 0);
  const torso = (x, y, z) => smin(tors(x, y, z), yokes(x, y, z), 0.05);
  const slit = (x, y, z) => { if (!scout) return 1; const w = Math.max(0, 0.975 - y); return x > 0 ? Math.abs(z - 0.014) - w * 0.11 + (w > 0 ? 0 : 1) : Math.abs(z) - w * 0.06 + (w > 0.03 ? 0 : 1); };
  // A shell below the waist, so the hem has an edge and an inside.
  const inside = (x, y, z) => Math.max(torso(x, y, z) + 0.011, y - 0.99);
  const neckHole = cap([-0.018, 1.4, 0], [-0.02, 1.7, 0], 0.062, 0.062);
  const coat = cut(cut(cut(torso, inside, 0.006), slit, 0.008), neckHole, 0.008);
  put('coat', coat, [-0.26, hem - 0.02, -0.3], [0.26, 1.58, 0.3], { mat: ramb ? M.KNIT : M.JACKET, reg: 'T', keep: ramb ? 5000 : 6200, h: 0.0056, two: 1, along: (x, y) => y,
    seam: ramb ? null : (x, y, z) => Math.min(Math.abs(y - hem - 0.018), Math.abs(x + 0.006) + (y > 1.3 ? 1 : 0), Math.abs(y - 1.405 - Math.abs(z) * 0.06) + (x > 0 ? (parka ? 1 : 0) : 0)) });

  // Sleeves: set in under the shoulder, folded at the elbow, gathered at the cuff.
  const sleeve = {}, sR = {};
  for (const s of [-1, 1]) {
    const L = s < 0 ? 'L' : 'R', Sh = J['shoulder' + L], E = J['elbow' + L], W = J['wrist' + L], d2 = norm(sub(W, E)), d1 = norm(sub(E, Sh));
    const F = [{ s: 0.265, th: 0, span: 1.5, amp: 0.006, w: 0.012, slant: 0.02 }, { s: 0.297, th: 0.15, span: 1.4, amp: 0.0085, w: 0.0115, slant: -0.012 }, { s: 0.328, th: -0.2, span: 1.5, amp: 0.0068, w: 0.012, slant: 0.016 }];
    F.push({ s: 0.05, th: -1.3, span: 1.4, amp: 0.0058, w: 0.014, slant: 0.05 }, { s: 0.1, th: -1.0, span: 1.5, amp: 0.005, w: 0.015, slant: 0.06 }, { s: 0.16, th: 1.6, span: 1.5, amp: 0.004, w: 0.017, slant: -0.05 }, { s: 0.21, th: 2.7, span: 1.4, amp: 0.0042, w: 0.016, slant: 0.045 });
    F.push({ s: 0.37, th: 1.4, span: 1.5, amp: 0.0045, w: 0.015, slant: 0.03 }, { s: 0.41, th: -1.7, span: 1.6, amp: 0.005, w: 0.014, slant: -0.03 }, { s: 0.445, th: 0.4, span: 2.2, amp: 0.0058, w: 0.012, slant: 0.012 }, { s: 0.473, th: 2.8, span: 2.2, amp: 0.0058, w: 0.011, slant: -0.01 });
    const fo = folds(F), k = ramb ? 0.88 : parka ? 1.12 : 1, am = ramb ? 0.8 : parka ? 1.25 : 1;
    const rad = [[0, 0.069 * k, 0.074 * k, 0.062 * k, 0.07 * k], [0.07, 0.07 * k, 0.073 * k, 0.067 * k, 0.066 * k], [0.18, 0.062 * k, 0.062 * k, 0.06 * k, 0.059 * k], [0.29, 0.057 * k, 0.061 * k, 0.057 * k, 0.056 * k], [0.4, 0.056 * k, 0.057 * k, 0.056 * k, 0.054 * k], [0.49, 0.051 * k, 0.051 * k, 0.05 * k, 0.05 * k], [0.6, 0.047, 0.047, 0.046, 0.046]];
    const end = add(E, mul(d2, 0.225));
    const f = limb([add(Sh, [-0.002, 0.004, -s * 0.012]), E, end], [1, 0, 0], s, rad, (q, th, x, y, z) => fo(q, th) * am + noise(x * 15, y * 15, z * 15) * 0.0022);
    sleeve[s] = f; sR[s] = { d1, d2, E, W, Sh, k };
    const lo = [Math.min(Sh[0], W[0]) - 0.11, W[1] - 0.09, Math.min(Sh[2], W[2]) - 0.11], hi = [Math.max(Sh[0], W[0]) + 0.11, Sh[1] + 0.12, Math.max(Sh[2], W[2]) + 0.11];
    const alo = (x, y, z) => { const R = {}; f.probe(x, y, z, R); return R.s; };
    put('sleeve' + s, f, lo, hi, { mat: ramb ? M.KNIT : M.JACKET, reg: 'ARM', keep: 2500, h: 0.005, along: alo, seam: ramb ? null : (x, y, z) => { const R = {}; f.probe(x, y, z, R); return R.s > 0.05 && R.u < 0 ? Math.abs(R.w + 0.01) : 1; } });
    // Cuffs: turned back over the lining (scout), a knitted storm cuff (parka), ribbing (rambler).
    const cf = end, c0 = add(cf, mul(d2, scout ? -0.058 : -0.012)), c1 = add(cf, mul(d2, scout ? 0.004 : 0.034)), rc = scout ? 0.058 : parka ? 0.05 : 0.0445;
    const cuffT = cap(sub(c0, mul(d2, 0.05)), add(c1, mul(d2, 0.05)), rc + (scout ? 0.003 : 0.002), rc);
    const cuff = cut((x, y, z) => { const t = dot(sub([x, y, z], c0), d2), l = dot(sub(c1, c0), d2); return smax(cuffT(x, y, z) - (scout ? 0.0012 * Math.sin(t * 90) : 0.0014 * Math.sin(Math.atan2(z - cf[2], x - cf[0]) * 22)), Math.abs(t - l / 2) - l / 2, 0.008); }, cap(add(c1, mul(d2, 0.05)), add(c1, mul(d2, -0.012)), 0.041, 0.041), 0.005);
    put('cuff' + s, cuff, ...about(lerp(c0, c1, 0.5), [0.09, 0.09, 0.09]), { mat: scout ? M.LINING : M.JDARK, reg: 'ARM', keep: 520, h: 0.0046, two: 1, along: alo, seam: scout ? (x, y, z) => Math.abs(dot(sub([x, y, z], c0), d2) - 0.007) : null });
    if (!ramb) {
      // Leather on the elbows.
      const ec = add(E, [-0.05, 0.012, s * 0.01]), m = face([-1, 0.1, s * 0.15], mul(d1, -1)), rr = rect(ec, 0.055, 0.038, 0.036, m);
      put('elbow' + s, patch(f, 0.0078, rr, 0.007), ...about(ec, [0.08, 0.09, 0.08]), { mat: M.PATCH, reg: 'ARM', keep: 330, seam: (x, y, z) => Math.abs(rr(x, y, z) + 0.006) });
    }
    if ((scout && s < 0) || (parka && s > 0)) {
      const c = lerp(Sh, E, 0.52), b = slab(d1, dot(c, d1), 0.031);
      put('armband', patch(f, 0.0072, b, 0.005), ...about(c, [0.13, 0.14, 0.14]), { mat: M.BAND, reg: 'ARM', keep: 560, h: 0.0042, seam: (x, y, z) => Math.abs(b(x, y, z) + 0.006) });
    }
    if (parka) {
      // A flap pocket high on the sleeve.
      const c = add(lerp(Sh, E, 0.3), [0, 0, s * 0.06]), m = face([0.05, 0.6, s], mul(d1, -1)), r1 = rect(c, 0.032, 0.028, 0.006, m);
      if (s < 0) put('armpocket', patch(f, 0.012, r1, 0.008), ...about(c, [0.07, 0.07, 0.07]), { mat: M.JDARK, reg: 'ARM', keep: 220, seam: (x, y, z) => Math.abs(r1(x, y, z) + 0.006) });
    }
  }
  const upper = (x, y, z) => { const s = z < 0 ? -1 : 1; return Math.min(coat(x, y, z), sleeve[s](x, y, z)); };

  // Bits sewn on the front.
  const flat = (y, z, side) => hit(torso, [0, y, z], side || [1, 0, 0]);
  const pocket = (name, y, z, hy, hz, dir, thick, mat) => {
    const q = hit(torso, [0, y, z * 0.35], dir), m = face(q.n), r1 = rect(q.p, hy, hz, 0.011, m), fy = hy * 0.34, fc = add(q.p, mul([m[3], m[4], m[5]], hy - fy + 0.004)), r2 = rect(fc, fy, hz + 0.004, 0.008, m);
    put(name, patch(torso, thick, r1, 0.011), ...about(q.p, [0.1, hy + 0.04, hz + 0.06]), { mat: mat || M.JACKET, keep: 420, along: (x, yy) => yy, seam: (x, yy, zz) => Math.abs(r1(x, yy, zz) + 0.007) });
    put(name + 'flap', patch(torso, thick + 0.0075, (x, yy, zz) => { const w = local3(m, fc, x, yy, zz); return r2(x, yy + Math.abs(w) * 0.16, zz); }, 0.006), ...about(fc, [0.1, fy + 0.04, hz + 0.06]), { mat: M.JDARK, keep: 330, seam: (x, yy, zz) => Math.abs(r2(x, yy, zz) + 0.006) });
    const b = hit((x, yy, zz) => torso(x, yy, zz) - thick - 0.0075, add(fc, mul([m[3], m[4], m[5]], -fy * 0.35 - 0.004)), q.n);
    put(name + 'button', button(b.p, b.n, 0.0082), ...about(b.p, [0.02, 0.02, 0.02]), { mat: M.BRASS, keep: 130, h: 0.0026, tiny: 1 });
  };
  function local3(m, c, x, y, z) { return m[6] * (x - c[0]) + m[7] * (y - c[1]) + m[8] * (z - c[2]); }
  function button(p, n, r) { const m = euler(0, 0, 0), y = norm(n), x = norm(S.cross([0, 0, 1], y)), zz = S.cross(x, y); void m; const R = [...x, ...y, ...zz]; return cut(drum(p, r, 0.0036, 0.002, R), tor(add(p, mul(y, 0.004)), r * 0.55, 0.0016, R), 0.001); }
  if (!ramb) {
    // The placket, and what closes it.
    const pw = parka ? 0.032 : 0.024, pz = 0.014, top = parka ? 1.5 : 1.44;
    const pr = (x, y, z) => smax(Math.abs(z - pz) - pw, smax(y - top, (scout ? 0.975 : hem + 0.004) - y, 0.004), 0.006) + (x > 0 ? 0 : 1) + (parka && Math.abs(y - 1.055) < 0.019 ? 1 : 0);
    put('placket', patch(torso, 0.0062, pr, 0.006), [0, hem - 0.01, -0.06], [0.24, 1.55, 0.08], { mat: parka ? M.JDARK : M.JACKET, keep: 700, along: (x, y) => y, seam: (x, y, z) => Math.abs(Math.abs(z - pz) - pw + 0.007) });
    const lines = [];
    for (let y = scout ? 1.005 : 0.87; y < top - 0.03; y += scout ? 0.093 : 0.105) { if (parka && Math.abs(y - 1.055) < 0.045) continue; const q = hit((a, b, c) => torso(a, b, c) - 0.0062, [0, y, pz], [1, 0, 0]); lines.push(button(q.p, q.n, parka ? 0.0085 : 0.0095)); }
    put('buttons', uni(lines, 0), [0.05, hem, -0.02], [0.24, 1.52, 0.05], { mat: M.BRASS, keep: 700, h: 0.0028, tiny: 1 });
  }
  if (scout) {
    const band = both(slab([0, 1, 0], 1.04, 0.026), () => -1, 0);
    put('hiviz', patch(torso, 0.0102, band, 0.005), [-0.22, 1.0, -0.26], [0.22, 1.08, 0.26], { mat: M.BAND, keep: 1250, h: 0.0044, seam: (x, y) => Math.abs(Math.abs(y - 1.04) - 0.02) });
    for (const s of [-1, 1]) { pocket('chest' + s, 1.325, s * 0.092, 0.05, 0.043, [1, 0, s * 0.42], 0.009); pocket('hip' + s, 0.9, s * 0.115, 0.058, 0.056, [1, 0, s * 0.62], 0.011); }
    // Collar, turned down over the shoulders, open at the throat.
    const colOut = (x, y, z) => { const a = Math.abs(Math.atan2(z / 1.08, x + 0.018)), r = Math.hypot(x + 0.018, z / 1.08); return r - 0.128 - 0.034 * Math.exp(-(((a - 0.5) / 0.2) ** 2)); };
    const throat = (x, y, z) => (x > -0.02 ? 0.03 + (x - 0.05) * 0.24 - Math.abs(z) : -1);
    const colR = (x, y, z) => smax(smax(colOut(x, y, z), throat(x, y, z), 0.004), 1.448 - 1.05 * S.clamp(x + 0.03, 0, 0.12) - y, 0.012);
    put('collar', patch(torso, 0.0115, colR, 0.006), [-0.2, 1.34, -0.2], [0.18, 1.58, 0.2], { mat: M.LINING, keep: 1100, h: 0.0046, seam: (x, y, z) => Math.abs(colR(x, y, z) + 0.008) });
    // The scarf: two loose turns, a knot to one side and two tails, the long one free to swing.
    const turn = (c, R, r, tz, tx, n, ph) => { const m = euler(tx, 0, tz), t = tor(c, R, r, m, 1.0, 1.1); return (x, y, z) => { const a = Math.atan2(z - c[2], x - c[0]); return t(x, y, z) - 0.0036 * Math.sin(a * n + ph + (y - c[1]) * 120) - noise(x * 28, y * 28, z * 28) * 0.003; }; };
    const wrap = uni([turn([-0.02, 1.532, 0], 0.09, 0.0255, 0.17, 0.05, 3, 0), turn([-0.018, 1.566, 0], 0.079, 0.0235, 0.1, -0.09, 4, 2)], 0.008);
    const knot = [0.088, 1.512, -0.03];
    put('scarf', cut(uni([wrap, ell(knot, [0.027, 0.032, 0.03], euler(0.5, 0, 0.2))], 0.012), neckHole, 0.004), [-0.17, 1.44, -0.17], [0.15, 1.65, 0.17], { mat: M.SCARF, reg: 'NECK', keep: 1700, h: 0.0044, along: (x, y, z) => Math.atan2(z, x) * 0.09 });
    const tail = (a, b, w, seed) => { const d = sub(b, a), l = len3(d); return (x, y, z) => { const t = dot(sub([x, y, z], a), d) / (l * l), q = S.clamp(t, 0, 1), c = add(a, mul(d, q)); const ux = x - c[0], uz = z - c[2]; const hw = w * (0.62 + 0.5 * smooth(0, 0.35, q)), th = 0.0075; const wv = 0.006 * Math.sin(z * 150 + seed) * smooth(0.1, 0.6, q); return smax(smax(Math.abs(ux - wv) - th, Math.abs(uz) - hw, 0.008), (Math.abs(t - 0.5) - 0.5) * l, 0.006) * 0.8; }; };
    put('tail', uni([tail(add(knot, [0.01, -0.01, 0]), [0.171, 1.235, -0.056], 0.03, 1)], 0), [0.05, 1.2, -0.12], [0.24, 1.54, 0.03], { mat: M.SCARF, reg: 'TAIL', keep: 620, h: 0.0044, along: (x, y) => y, seam: (x, y) => Math.abs(y - 1.25) });
    put('tail2', tail(add(knot, [0.012, -0.008, 0.012]), [0.16, 1.36, 0.012], 0.024, 3), [0.05, 1.32, -0.06], [0.2, 1.54, 0.06], { mat: M.SCARF, reg: 'TAIL', keep: 360, h: 0.0044, along: (x, y) => y });
    // Satchel on a broad strap.
    const n = norm([0, 0.56, -0.83]), w = dot(n, [0, 1.215, 0]);
    const st = slab(n, w, 0.021), sf = (x, y, z) => smax(st(x, y, z), 0.93 - y, 0.004);
    const wide = (x, y, z) => Math.min(torso(x, y, z), sleeve[1](x, y, z) + 0.004);
    put('strap', patch(wide, 0.0135, sf, 0.005), [-0.24, 0.9, -0.27], [0.24, 1.56, 0.24], { mat: M.STRAP, keep: 1300, h: 0.005, seam: (x, y, z) => Math.abs(st(x, y, z) + 0.0055) });
    const bc = [-0.005, 0.895, -0.262], bm = euler(0.06, 0, 0.05);
    put('bag', (x, y, z) => box(bc, [0.112, 0.09, 0.042], 0.024, bm)(x, y, z) - 0.0035 * noise(x * 20, y * 20, z * 20), ...about(bc, [0.15, 0.13, 0.09]), { mat: M.CANVAS, reg: 'BAG', keep: 700, seam: (x, y, z) => Math.abs(Math.abs(z - bc[2]) - 0.026) });
    const fl = box(add(bc, [0, 0.034, -0.006]), [0.117, 0.064, 0.0445], 0.02, bm), fcut = (x, y, z) => fl(x, y, z);
    put('bagflap', smaxf(fcut, (x, y, z) => y < bc[1] + 0.03 && z > bc[2] + 0.02 ? 0.02 : -1, 0), ...about(add(bc, [0, 0.03, -0.01]), [0.15, 0.1, 0.08]), { mat: M.STRAP, reg: 'BAG', keep: 560, seam: (x, y) => Math.min(Math.abs(y - bc[1] + 0.022), Math.abs(Math.abs(x - bc[0]) - 0.108)) });
    const bk = [];
    for (const q of [-0.05, 0.05]) bk.push(box(add(bc, [q, -0.024, -0.049]), [0.011, 0.034, 0.005], 0.003, bm));
    put('bagstraps', uni(bk, 0), ...about(add(bc, [0, -0.02, -0.05]), [0.08, 0.05, 0.02]), { mat: M.BELT, reg: 'BAG', keep: 260, h: 0.004, tiny: 1 });
    const bz = [];
    for (const q of [-0.05, 0.05]) bz.push(cut(box(add(bc, [q, -0.02, -0.054]), [0.0155, 0.0125, 0.003], 0.002, bm), box(add(bc, [q, -0.02, -0.054]), [0.0095, 0.007, 0.01], 0.001, bm), 0));
    put('bagbuckles', uni(bz, 0), ...about(add(bc, [0, -0.02, -0.055]), [0.08, 0.03, 0.02]), { mat: M.BRASS, reg: 'BAG', keep: 260, h: 0.0027, tiny: 1 });
  }
  function len3(a) { return Math.hypot(a[0], a[1], a[2]); }

  if (parka) {
    const by = 1.055;
    const bd = slab([0, 1, 0], by, 0.0225);
    put('belt', patch((x, y, z) => tors(x, y, z), 0.0125, bd, 0.005), [-0.22, by - 0.05, -0.26], [0.22, by + 0.05, 0.26], { mat: M.BELT, keep: 900, h: 0.005, seam: (x, y) => Math.abs(Math.abs(y - by) - 0.017) });
    const q = hit(tors, [0, by, 0.0], [1, 0, 0]), bp = add(q.p, mul(q.n, 0.014)), bm = face(q.n);
    put('buckle', uni([cut(box(bp, [0.005, 0.03, 0.036], 0.004, bm), box(bp, [0.02, 0.018, 0.024], 0.003, bm), 0.001), box(bp, [0.003, 0.004, 0.028], 0.002, bm)], 0.001), ...about(bp, [0.04, 0.05, 0.05]), { mat: M.BRASS, keep: 420, h: 0.0032 });
    let i = 0;
    for (const [z, a] of [[0.13, 1.02], [-0.13, -1.02], [0.19, 1.75], [-0.19, -1.75]]) {
      const p = hit(tors, [0, by - 0.022, z * 0.3], [Math.cos(a), 0, Math.sin(a)]), m = face([p.n[0], 0, p.n[2]]), c = add(p.p, mul(p.n, 0.026)), bx = box(c, [0.027, 0.047, 0.041], 0.013, m), up = [0, 1, 0];
      put('pouch' + i, (x, y, zz) => bx(x, y, zz) - 0.0022 * noise(x * 30, y * 30, zz * 30), ...about(c, [0.07, 0.07, 0.07]), { mat: M.CANVAS, reg: 'R:hips', keep: 380, seam: (x, y) => Math.abs(y - by + 0.055) });
      put('pouchlid' + i, box(add(c, mul(up, 0.03)), [0.0305, 0.02, 0.0445], 0.01, m), ...about(add(c, mul(up, 0.03)), [0.07, 0.04, 0.07]), { mat: M.STRAP, reg: 'R:hips', keep: 260, seam: (x, y) => Math.abs(y - by + 0.008) });
      const sp = add(add(c, mul(up, 0.016)), mul(p.n, 0.031));
      put('pouchstud' + i, sph(sp, 0.0062), ...about(sp, [0.012, 0.012, 0.012]), { mat: M.BRASS, reg: 'R:hips', keep: 60, h: 0.0028, tiny: 1 });
      i++;
    }
    for (const s of [-1, 1]) { pocket('chest' + s, 1.3, s * 0.108, 0.055, 0.046, [1, 0, s * 0.5], 0.013); pocket('skirt' + s, 0.915, s * 0.125, 0.055, 0.06, [1, 0, s * 0.66], 0.013); }
    const hv = slab([0, 1, 0], 1.205, 0.02);
    put('hiviz', patch(tors, 0.0105, hv, 0.005), [-0.24, 1.16, -0.27], [0.24, 1.25, 0.27], { mat: M.BAND, keep: 1200, h: 0.0044, seam: (x, y) => Math.abs(Math.abs(y - 1.205) - 0.015) });
  }

  if (ramb) {
    // Ribbed welt and the thick roll of the neck.
    const rib = (th) => 0.0016 * Math.sin(th * 46);
    const welt = (x, y, z) => smax(torso(x, y, z) - 0.0055 - rib(Math.atan2(z, x)) + 0.004 * smooth(hem + 0.03, hem, y), Math.abs(y - hem - 0.026) - 0.03, 0.01);
    put('welt', cut(welt, (x, y, z) => torso(x, y, z) + 0.008, 0.004), [-0.2, hem - 0.02, -0.24], [0.2, hem + 0.08, 0.24], { mat: M.JDARK, keep: 1300, h: 0.005, two: 1, along: (x, y) => y });
    const roll = (c, R, r, tz) => { const t = tor(c, R, r, euler(0, 0, tz), 0.98, 1.0); return (x, y, z) => t(x, y, z) - 0.0016 * Math.sin(Math.atan2(z, x - c[0]) * 34) - noise(x * 20, y * 20, z * 20) * 0.003; };
    const stand = loft([[1.5, -0.018, 0.076, 0.084, 0.086, 2], [1.54, -0.019, 0.074, 0.08, 0.08, 2], [1.6, -0.021, 0.071, 0.077, 0.076, 2]], (y, th) => rib(th), 0.004);
    put('rollneck', cut(uni([stand, roll([-0.02, 1.534, 0], 0.074, 0.025, 0.1), roll([-0.021, 1.568, 0], 0.069, 0.019, 0.14)], 0.012), neckHole, 0.004), [-0.15, 1.45, -0.14], [0.12, 1.63, 0.14], { mat: M.JDARK, reg: 'NECK', keep: 1700, h: 0.0044, along: (x, y, z) => Math.atan2(z, x) * 0.08 });
  }

  // ---------- on the back ----------
  if (!ramb && !parka) void 0;
  if (parka) {
    const c = [-0.232, 1.275, 0];
    const sack = (x, y, z) => { const t = smooth(1.12, 1.44, y); return box(c, [0.077, 0.178, 0.148 - 0.018 * t], 0.05)(x, y, z) - 0.006 * noise(x * 14, y * 11, z * 14) + 0.004 * Math.exp(-(((Math.abs(z) - 0.066) / 0.009) ** 2)); };
    put('pack', sack, [-0.35, 1.07, -0.19], [-0.12, 1.48, 0.19], { mat: M.CANVAS, reg: 'PACK', keep: 1300, h: 0.006, seam: (x, y, z) => Math.min(Math.abs(Math.abs(z) - 0.118), Math.abs(y - 1.13)) });
    const lid = box([-0.238, 1.425, 0], [0.083, 0.036, 0.146], 0.03, euler(0, 0, 0.12));
    put('packlid', (x, y, z) => lid(x, y, z) - 0.004 * noise(x * 16, y * 16, z * 16), [-0.36, 1.36, -0.19], [-0.12, 1.5, 0.19], { mat: M.STRAP, reg: 'PACK', keep: 620, h: 0.006, seam: (x, y) => Math.abs(y - 1.403) });
    const pk = box([-0.302, 1.2, 0], [0.034, 0.075, 0.09], 0.024);
    put('packpocket', (x, y, z) => pk(x, y, z) - 0.004 * noise(x * 18, y * 18, z * 18), [-0.36, 1.1, -0.12], [-0.24, 1.3, 0.12], { mat: M.CANVAS, reg: 'PACK', keep: 520, seam: (x, y) => Math.abs(y - 1.235) });
    const bs = [];
    for (const q of [-0.066, 0.066]) bs.push(patch((x, y, z) => Math.min(sack(x, y, z), lid(x, y, z), pk(x, y, z)), 0.0055, (x, y, z) => smax(Math.abs(z - q) - 0.0125, Math.abs(y - 1.3) - 0.155, 0.003) + (x < -0.24 ? 0 : 1), 0.003));
    put('packstraps', uni(bs, 0), [-0.37, 1.1, -0.1], [-0.2, 1.48, 0.1], { mat: M.BELT, reg: 'PACK', keep: 620, h: 0.0046 });
    // The blanket: a real roll, its end a spiral.
    const by = 1.512, bx = -0.226;
    const rollB = (x, y, z) => { const r = Math.hypot(x - bx, y - by), a = Math.atan2(y - by, x - bx), sp = ((r / 0.0125 - a / (2 * PI)) % 1 + 1) % 1, e = Math.abs(z) - 0.188; const g = Math.abs(z) > 0.17 ? 0.005 * Math.exp(-(((sp - 0.5) / 0.16) ** 2)) : 0; return smax(r - 0.056 - 0.003 * noise(x * 20, y * 20, z * 16) + 0.006 * Math.exp(-(((Math.abs(z) - 0.095) / 0.011) ** 2)), e + g * 2, 0.012); };
    put('blanket', rollB, [-0.31, 1.43, -0.21], [-0.15, 1.59, 0.21], { mat: M.BLANKET, reg: 'PACK', keep: 2000, h: 0.0048, along: (x, y, z) => z, seam: (x, y, z) => Math.abs(Math.abs(z) - 0.176) });
    put('blanketstraps', uni([-0.095, 0.095].map((q) => patch(rollB, 0.0052, (x, y, z) => Math.abs(z - q) - 0.0105, 0.003)), 0), [-0.31, 1.43, -0.12], [-0.15, 1.59, 0.12], { mat: M.BELT, reg: 'PACK', keep: 420, h: 0.0046 });
  }
  if (ramb) {
    const c = [-0.186, 1.285, 0];
    const sack = (x, y, z) => box(c, [0.06, 0.135, 0.12 - 0.02 * smooth(1.2, 1.42, y)], 0.05)(x, y, z) - 0.006 * noise(x * 15, y * 13, z * 15);
    put('pack', sack, [-0.28, 1.12, -0.16], [-0.09, 1.45, 0.16], { mat: M.CANVAS, reg: 'PACK', keep: 1000, h: 0.0056, seam: (x, y, z) => Math.min(Math.abs(Math.abs(z) - 0.094), Math.abs(y - 1.175)) });
    const lid = box([-0.198, 1.392, 0], [0.056, 0.036, 0.112], 0.03, euler(0, 0, 0.25));
    put('packlid', (x, y, z) => lid(x, y, z) - 0.004 * noise(x * 16, y * 16, z * 16), [-0.29, 1.33, -0.15], [-0.11, 1.47, 0.15], { mat: M.STRAP, reg: 'PACK', keep: 480, seam: (x, y) => Math.abs(y - 1.374) });
    const pk = box([-0.24, 1.225, 0], [0.024, 0.055, 0.072], 0.02);
    put('packpocket', pk, [-0.29, 1.15, -0.1], [-0.2, 1.3, 0.1], { mat: M.CANVAS, reg: 'PACK', keep: 360, seam: (x, y) => Math.abs(y - 1.25) });
    put('packbuckle', cut(box([-0.262, 1.338, 0], [0.004, 0.014, 0.017], 0.002), box([-0.262, 1.338, 0], [0.02, 0.008, 0.01], 0.001), 0), [-0.28, 1.31, -0.03], [-0.24, 1.37, 0.03], { mat: M.BRASS, reg: 'PACK', keep: 160, h: 0.003, tiny: 1 });
    // The tin mug, hung by its handle.
    const mc = [-0.196, 1.165, 0.137], md = drum(mc, 0.03, 0.032, 0.003);
    put('mug', uni([cut(md, drum(add(mc, [0, 0.008, 0]), 0.0265, 0.03, 0.002), 0.001), tor(add(mc, [0, 0.0315, 0]), 0.0288, 0.0024), tor(add(mc, [0.034, 0.002, 0]), 0.0175, 0.0036, euler(PI / 2, 0, 0))], 0.002), ...about(mc, [0.07, 0.05, 0.05]), { mat: M.METAL, reg: 'PACK', keep: 700, h: 0.003, two: 1 });
  }
  if (parka || ramb) {
    const ps = [];
    const sw = parka ? 0.0235 : 0.019, zz = parka ? 0.112 : 0.104, base = (x, y, z) => torso(x, y, z);
    for (const s of [-1, 1]) {
      const st = (x, y, z) => { const c = s * (zz + 0.03 * smooth(1.36, 1.14, y) * (x > 0 ? 1 : 0)); return smax(Math.abs(z - c) - sw, 1.13 - y, 0.004); };
      ps.push(patch(base, parka ? 0.0155 : 0.0125, st, 0.006));
      put('shoulderstrap' + s, ps[ps.length - 1], [-0.22, 1.1, s * 0.11 - 0.09], [0.22, 1.56, s * 0.11 + 0.09], { mat: M.STRAP, keep: 620, h: 0.005, seam: (x, y, z) => { const c = s * (zz + 0.03 * smooth(1.36, 1.14, y) * (x > 0 ? 1 : 0)); return Math.abs(Math.abs(z - c) - sw + 0.006); } });
      const q = hit((x, y, z) => torso(x, y, z) - 0.014, [0, 1.235, s * (zz + 0.018)], [1, 0, 0.0]), m = face(q.n);
      put('strapbuckle' + s, cut(box(add(q.p, mul(q.n, 0.002)), [0.0042, 0.016, sw + 0.006], 0.003, m), box(add(q.p, mul(q.n, 0.002)), [0.02, 0.008, sw - 0.003], 0.002, m), 0.001), ...about(q.p, [0.03, 0.04, 0.05]), { mat: M.BRASS, keep: 170, h: 0.0032, tiny: 1 });
    }
  }

  // ---------- head ----------
  const HS = 1.075, HB = [0, 1.6, 0], HD = -0.02;
  const H = { xf: (p) => [p[0] * HS, (p[1] - 1.6) * HS + 1.6 + HD, p[2] * HS], reg: 'HEAD' };
  const hp = (name, f, lo, hi, o) => put(name, f, lo, hi, Object.assign({}, H, { h: 0.004 }, o));
  void HB;
  const EY = 1.706, EZ = 0.0325, EX = 0.0735, ER = 0.0152;
  const w = scout ? 1 : parka ? 1.05 : 0.95, jaw = scout ? 1 : parka ? 1.08 : 0.92;
  const pair = (f) => (x, y, z) => f(x, y, Math.abs(z));
  // The skull, then the planes of the face laid over it.
  const skullF = uni([ell([-0.014, 1.728, 0], [0.1, 0.103, 0.079 * w]), ell([0.03, 1.735, 0], [0.066, 0.064, 0.066 * w])], 0.03);
  const jawF = uni([pair(cap([-0.008, 1.657, 0.048 * w * jaw], [0.056, 1.609, 0.021 * jaw], 0.021, 0.0175)), cap([0.046, 1.66, 0], [0.062, 1.62, 0], 0.052 * w, 0.034), pair(ell([0.044, 1.652, 0.034 * w], [0.036, 0.034, 0.027])), ell([0.0765, 1.607, 0], [0.0175, 0.0155, 0.0215 * jaw])], 0.022);
  const cheeks = pair(ell([0.0585, 1.681, 0.0425 * w], [0.029, 0.021, 0.0225], euler(0, -0.5, 0.15)));
  const mouthMass = ell([0.0755, 1.635, 0], [0.0245, 0.0225, 0.0335]);
  const brow = pair(cap([0.0895, 1.7285, 0.013], [0.0745, 1.7305, 0.05 * w], 0.0092, 0.0085));
  const noseF = uni([cap([0.0905, 1.7175, 0], [0.1135, 1.676, 0], 0.0074, 0.0102, [[0, 0, 1], 0.86]), sph([0.1175, 1.6725, 0], 0.0108), pair(ell([0.104, 1.6695, 0.0125], [0.0105, 0.0082, 0.0078])), cap([0.1, 1.664, 0], [0.114, 1.6665, 0], 0.006, 0.006)], 0.008);
  const socket = pair(ell([0.0935, EY + 0.0005, EZ + 0.001], [0.016, 0.0135, 0.0205], euler(0, -0.25, 0)));
  const lips = uni([ell([0.0985, 1.6432, 0], [0.0085, 0.0058, 0.0225]), ell([0.0975, 1.6318, 0], [0.0088, 0.0062, 0.019])], 0.002);
  const slit2 = ell([0.106, 1.6378, 0], [0.011, 0.0013, 0.0222]);
  const nostril = pair(sph([0.1085, 1.6645, 0.0072], 0.0032));
  const philtrum = cap([0.1045, 1.659, 0], [0.1055, 1.65, 0], 0.0022, 0.0028);
  let headF = uni([skullF, jawF], 0.034);
  headF = ((a) => (x, y, z) => smin(smin(smin(a(x, y, z), cheeks(x, y, z), 0.022), mouthMass(x, y, z), 0.016), brow(x, y, z), 0.018))(headF);
  headF = cut(headF, socket, 0.012);
  headF = ((a) => (x, y, z) => smin(smin(a(x, y, z), noseF(x, y, z), 0.009), lips(x, y, z), 0.0055))(headF);
  headF = cut(cut(cut(headF, slit2, 0.002), nostril, 0.002), philtrum, 0.004);
  const ear = pair(cut(ell([-0.01, 1.694, 0.079 * w], [0.0235, 0.0315, 0.0105], euler(0.18, 0.32, -0.2)), ell([-0.003, 1.696, 0.0895 * w], [0.0145, 0.021, 0.0085], euler(0.18, 0.32, -0.2)), 0.004));
  const neckF = uni([cap([-0.018, 1.66, 0], [-0.022, 1.44, 0], 0.052, 0.057), pair(cap([-0.036, 1.668, 0.045], [0.028, 1.505, 0.015], 0.0145, 0.013)), ell([0.03, 1.575, 0], [0.012, 0.014, 0.011])], 0.02);
  const skin = (x, y, z) => smin(smin(headF(x, y, z), neckF(x, y, z), 0.02), ear(x, y, z), 0.007);
  hp('skin', skin, [-0.13, 1.43, -0.11], [0.14, 1.85, 0.11], { mat: M.SKIN, keep: 5200, h: 0.0032, dens: (x, y) => (x > 0.05 && y > 1.6 && y < 1.75 ? 7 : 1), paint: 1 });
  for (const s of [-1, 1]) {
    const c = [EX, EY, s * EZ];
    hp('eye' + s, sph(c, ER), ...about(c, [0.022, 0.022, 0.022]), { mat: M.EYE, keep: 340, h: 0.0024, reg: s < 0 ? 'EYE_L' : 'EYE_R', face: 1 });
    // The upper lid is a cap over the eyeball on a bone of its own: it blinks. The lower one stands still.
    const lid = (up) => { const sh = cut(sph(c, ER + 0.0022), sph(c, ER + 0.0002), 0); return (x, y, z) => { const a = up ? (EY + 0.0068 + Math.max(0, (z - c[2]) * s) * -0.16) - y : y - (EY - 0.0074); return smax(sh(x, y, z), smax(a + (x - EX) * (up ? 0.0 : 0), EX - 0.004 - x, 0.002), 0.0012); }; };
    hp('lid' + s, lid(true), ...about(c, [0.022, 0.022, 0.022]), { mat: M.SKIN, keep: 420, h: 0.0019, reg: s < 0 ? 'LID_L' : 'LID_R', face: 1, two: 1 });
    hp('lash' + s, (x, y, z) => smax(Math.abs(Math.hypot(x - c[0], y - c[1], z - c[2]) - ER - 0.0024) - 0.0011, smax(Math.abs(y - EY - 0.0070 + Math.max(0, (z - c[2]) * s) * 0.16) - 0.0011, EX + 0.001 - x, 0.001), 0.0008), ...about(c, [0.022, 0.022, 0.022]), { mat: M.HAIR, keep: 360, h: 0.0015, reg: s < 0 ? 'LID_L' : 'LID_R', tiny: 1 });
    hp('lower' + s, lid(false), ...about(c, [0.022, 0.022, 0.022]), { mat: M.SKIN, keep: 260, h: 0.0019, face: 1, two: 1, tiny: 1 });
    const b0 = [0.1002, 1.7335, s * 0.0135], b1 = [0.0962, 1.7388, s * 0.034], b2 = [0.0795, 1.7325, s * 0.0545 * w], th = ramb ? 0.0042 : 0.005;
    hp('brow' + s, (x, y, z) => smin(cap(b0, b1, th, th * 0.95, [[1, 0, 0], 0.7])(x, y, z), cap(b1, b2, th * 0.95, th * 0.45, [[1, 0, 0], 0.7])(x, y, z), 0.004), [0.05, 1.72, Math.min(s * 0.001, s * 0.066)], [0.12, 1.76, Math.max(s * 0.001, s * 0.066)], { mat: M.HAIR, keep: 300, h: 0.002, face: 1 });
  }
  // Hair: locks laid over the skull one by one.
  const lock = (pts, r0, r1, fl) => { const L = []; for (let i = 0; i < pts.length - 1; i++) { const a = i / (pts.length - 1), b = (i + 1) / (pts.length - 1); L.push(cap(pts[i], pts[i + 1], S.mix(r0, r1, a), S.mix(r0, r1, b), fl ? [fl, 0.6] : null)); } return uni(L, 0.004); };
  const strand = (f, amp) => (x, y, z) => f(x, y, z) - amp * Math.sin(Math.atan2(z, x + 0.01) * 38 + y * 40 + noise(x * 40, y * 25, z * 40) * 3);
  const onHead = (a, y, g) => { const d = [Math.cos(a), 0, Math.sin(a)]; const q = hit(skullF, [-0.014, y, 0], d); return add(q.p, mul(q.n, g || 0.004)); };
  if (!parka) {
    const locks = [], top = scout ? 1.772 : 1.765, low = scout ? 1.634 : 1.612, n = ramb ? 17 : 15;
    for (let i = 0; i < n; i++) {
      const a = S.mix(1.22, 2 * PI - 1.22, i / (n - 1)), back = Math.sin((i / (n - 1)) * PI), g = ramb ? 0.0085 : 0.004, end = S.mix(1.675, low, smooth(0.15, 0.7, back)) + (rnd() - 0.5) * 0.012, da = (rnd() - 0.5) * (ramb ? 0.3 : 0.14);
      const p = [onHead(a, top, g), onHead(a + da * 0.4, S.mix(top, end, 0.5), g + 0.002)];
      const e = onHead(a + da, Math.max(end, 1.66), g + (ramb ? 0.003 : 0)); e[1] = end; if (end < 1.66) e[0] += 0.012 * back; p.push(e);
      locks.push(lock(p, ramb ? 0.0165 : 0.0145, ramb ? 0.0085 : 0.0072));
    }
    const base = both(both(grow(skullF, ramb ? 0.008 : 0.0045), under([0, 1, 0], 1.79), 0.01), (x, y) => 1.652 - y + Math.max(0, x + 0.02) * 0.9, 0.012);
    hp('hair', strand(uni([base, ...locks], 0.005), 0.0011), [-0.15, 1.58, -0.12], [0.09, 1.82, 0.12], { mat: M.HAIR, keep: 2000, h: 0.0036 });
    for (const s of [-1, 1]) hp('sideburn' + s, strand(ell([0.012, 1.688, s * 0.0765 * w], [0.0125, 0.03, 0.0065], euler(0, s * 0.18, -0.1)), 0.0008), ...about([0.012, 1.69, s * 0.0765 * w], [0.03, 0.045, 0.02]), { mat: M.HAIR, keep: 200, h: 0.0032, tiny: 1 });
    if (ramb) {
      const fr = [[0.55, 0.22], [0.2, 0.12], [-0.15, -0.16], [-0.5, -0.25]].map(([a, da]) => { const p0 = onHead(a, 1.775, 0.006), p1 = onHead(a + da * 0.5, 1.757, 0.012), p2 = onHead(a + da, 1.744, 0.012); return lock([p0, p1, p2], 0.012, 0.004); });
      hp('fringe', both(strand(uni(fr, 0.004), 0.0008), (x, y) => y - 1.757, 0.002), [0.03, 1.72, -0.09], [0.13, 1.8, 0.09], { mat: M.HAIR, keep: 520, h: 0.0032 });
    }
  }
  if (scout) {
    // The peaked cap: a soft crown gathered into a stiff band, a curved peak, a button on top.
    const cr = loft([[1.757, -0.008, 0.108, 0.108, 0.091, 2], [1.785, -0.008, 0.111, 0.112, 0.096, 2], [1.815, -0.012, 0.106, 0.111, 0.095, 2], [1.838, -0.016, 0.082, 0.09, 0.077, 2], [1.853, -0.018, 0.03, 0.034, 0.03, 2]], (y, th) => 0.0036 * Math.sin(th * 7 + 1) * smooth(1.79, 1.81, y) * (1 - smooth(1.835, 1.85, y)) - 0.0022 * Math.exp(-(((((th / (PI / 3) % 1) + 1) % 1 - 0.5) / 0.06) ** 2)), 0.02);
    hp('cap', cr, [-0.14, 1.74, -0.11], [0.12, 1.87, 0.11], { mat: M.CAP, keep: 1300, h: 0.0042, along: (x, y) => y, seam: (x, y, z) => { const a = Math.atan2(z, x + 0.01) / (PI / 3); return Math.min(Math.abs(a - Math.round(a)) * 0.1, Math.abs(y - 1.782)); } });
    hp('capband', patch(cr, 0.0042, (x, y) => Math.abs(y - 1.766) - 0.0135, 0.004), [-0.14, 1.74, -0.12], [0.12, 1.8, 0.12], { mat: M.STRAP, keep: 620, h: 0.0036, seam: (x, y) => Math.abs(Math.abs(y - 1.766) - 0.0095) });
    // Peak: a slab bent over a cylinder and tipped down.
    const pk = (x, y, z) => { const drop = (x - 0.085) * 0.36 + z * z * 3.4, yy = y - 1.7625 + drop; const e = Math.hypot((x - 0.066) / 0.098, z / 0.084) - 1; return smax(Math.abs(yy) - 0.0048, smax(e * 0.08, 0.07 - x, 0.004), 0.005) * 0.85; };
    hp('peak', pk, [0.05, 1.68, -0.1], [0.18, 1.79, 0.1], { mat: M.STRAP, keep: 620, h: 0.0036, seam: (x, y, z) => Math.abs(Math.hypot((x - 0.066) / 0.098, z / 0.084) - 0.92) * 0.09 });
    hp('capbutton', ell([-0.018, 1.8545, 0], [0.01, 0.006, 0.01]), [-0.04, 1.84, -0.02], [0.005, 1.87, 0.02], { mat: M.CAP, keep: 90, h: 0.003, tiny: 1 });
    const bq = hit(cr, [0, 1.79, 0], [1, 0, 0]), bm = face(bq.n), bd = rect(bq.p, 0.0165, 0.0245, 0.005, bm);
    hp('capbadge', patch(cr, 0.0066, bd, 0.003), ...about(bq.p, [0.03, 0.03, 0.04]), { mat: M.BAND, keep: 200, h: 0.003, seam: (x, y, z) => Math.abs(bd(x, y, z) + 0.004) });
  }
  if (parka) {
    // The hood: heavy cloth standing off the head, its rim turned back, drawn in by a cord.
    const open = (x, y, z) => ell([0.145, 1.678, 0], [0.105, 0.101, 0.0775])(x, y, z);
    const hf = folds([{ s: 1.62, th: 2.4, span: 0.9, amp: 0.008, w: 0.016, slant: 0.03 }, { s: 1.62, th: -2.4, span: 0.9, amp: 0.008, w: 0.016, slant: -0.03 }, { s: 1.66, th: PI, span: 1.2, amp: 0.006, w: 0.018, slant: 0.01 }, { s: 1.585, th: 1.5, span: 1.0, amp: 0.007, w: 0.014, slant: -0.03 }, { s: 1.585, th: -1.5, span: 1.0, amp: 0.007, w: 0.014, slant: 0.03 }]);
    const hood = loft([[1.53, -0.028, 0.105, 0.1, 0.108, 2], [1.58, -0.028, 0.118, 0.11, 0.112, 2.1], [1.66, -0.022, 0.13, 0.121, 0.113, 2.2], [1.74, -0.02, 0.128, 0.126, 0.114, 2.2], [1.8, -0.024, 0.112, 0.116, 0.1, 2.1], [1.846, -0.036, 0.064, 0.082, 0.062, 2], [1.862, -0.044, 0.02, 0.034, 0.022, 2]], (y, th, x, z) => hf(y, th) + noise(x * 15, y * 15, z * 15) * 0.003 - 0.0022 * Math.exp(-((z / 0.004) ** 2)) * (y > 1.7 || x < 0 ? 1 : 0), 0.02);
    const inner = (x, y, z) => Math.max(hood(x, y, z) + 0.012, 0.02 - x, y - 1.8);
    hp('hood', cut(cut(hood, open, 0.012), inner, 0.004), [-0.17, 1.5, -0.14], [0.14, 1.88, 0.14], { mat: M.JACKET, keep: 2300, h: 0.0046, two: 1, along: (x, y) => y, seam: (x, y, z) => (y > 1.7 || x < 0 ? Math.abs(z) : 1) });
    // Neckerchief over nose and mouth.
    const ch = (x, y, z) => smin(headF(x, y, z), cap([0.03, 1.6, 0], [0.012, 1.53, 0], 0.062, 0.066)(x, y, z), 0.04) - 0.0074 - 0.0023 * Math.sin(y * 105 + Math.abs(z) * 105 + noise(x * 22, y * 22, z * 22) * 2) * smooth(1.67, 1.61, y);
    // Fleece round the opening.
    const ring = (x, y, z) => { const e = open(x, y, z), d = hood(x, y, z); return Math.hypot(e, d + 0.001) - 0.0155 - 0.0042 * noise(x * 62, y * 62, z * 62) - 0.0016 * noise(x * 150, y * 150, z * 150); };
    hp('fleece', cut(ring, (x, y, z) => smax(ch(x, y, z) - 0.006, y - 1.655, 0.006), 0.004), [0.02, 1.54, -0.13], [0.16, 1.83, 0.13], { mat: M.FLEECE, keep: 2100, h: 0.0036 });
    // The hood's cape lying on the shoulders.
    const cape = loft([[1.47, -0.03, 0.115, 0.13, 0.142, 2], [1.505, -0.03, 0.112, 0.124, 0.128, 2], [1.56, -0.03, 0.108, 0.108, 0.112, 2], [1.6, -0.03, 0.1, 0.1, 0.105, 2]], (y, th) => 0.005 * Math.sin(th * 4 + y * 50) + 0.003 * Math.sin(th * 7), 0.014);
    put('cape', cut(cut(cape, neckHole, 0.005), (x, y, z) => Math.abs(z) - 0.012 - (y - 1.47) * 0.1 + (x > 0.05 ? 0 : 1), 0.008), [-0.19, 1.45, -0.18], [0.12, 1.63, 0.18], { mat: M.JACKET, reg: 'NECK', keep: 1300, h: 0.005, seam: (x, y) => Math.abs(y - 1.482) });
    const cords = [];
    for (const s of [-1, 1]) { const a = [0.093, 1.52, s * 0.03], b = [0.128, 1.44, s * 0.04], c = [0.152, 1.385, s * 0.044]; cords.push(cap(a, b, 0.0034, 0.0034), cap(b, c, 0.0034, 0.0034), ell(add(c, [0, -0.008, 0]), [0.006, 0.012, 0.006])); }
    put('cords', uni(cords, 0.001), [0.06, 1.35, -0.07], [0.18, 1.55, 0.07], { mat: M.LACE, reg: 'TAIL', keep: 420, h: 0.003, tiny: 1 });
    // Goggles pushed up on the hood.
    const gc = [0.106, 1.79, 0], gm = euler(0, 0, 0.5), strap = under([-0.12, 1, 0], 1.778), st = (x, y, z) => Math.abs(strap(x, y, z)) - 0.0125;
    hp('gogglestrap', patch(hood, 0.0052, (x, y, z) => st(x, y, z), 0.004), [-0.17, 1.72, -0.14], [0.12, 1.9, 0.14], { mat: M.RUBBER, keep: 620, h: 0.0042 });
    const rim = [], lens = [];
    for (const s of [-1, 1]) {
      const c = add(gc, [-0.004, 0, s * 0.036]), ax = norm([0.88, 0.48, s * 0.22]), x2 = norm(S.cross([0, 0, 1], ax)), m = [...x2, ...ax, ...S.cross(x2, ax)];
      rim.push(cut(drum(c, 0.0325, 0.017, 0.006, m), drum(add(c, mul(ax, 0.014)), 0.0245, 0.012, 0.002, m), 0.002), tor(add(c, mul(ax, 0.0155)), 0.0285, 0.0036, m));
      lens.push(ell(add(c, mul(ax, 0.006)), [0.0262, 0.0095, 0.0262], m));
    }
    rim.push(cap(add(gc, [0.006, 0.004, -0.012]), add(gc, [0.006, 0.004, 0.012]), 0.006, 0.006));
    hp('goggles', uni(rim, 0.004), ...about(gc, [0.06, 0.06, 0.09]), { mat: M.RUBBER, keep: 1100, h: 0.0032 });
    hp('lenses', uni(lens, 0), ...about(gc, [0.06, 0.06, 0.09]), { mat: M.LENS, keep: 420, h: 0.0034 });
    hp('bandana', both(both(ch, (x, y, z) => y - 1.6705 + Math.abs(z) * 0.1, 0.006), (x, y) => Math.max(-0.02 - x, 1.515 - y), 0.004), [-0.03, 1.5, -0.1], [0.15, 1.7, 0.1], { mat: M.BANDANA, keep: 1300, h: 0.004, along: (x, y) => y, seam: (x, y, z) => Math.abs(y - 1.662 + Math.abs(z) * 0.1) });
  }
  if (ramb) {
    // Bush hat: a dented crown, a band in the team colour, a wide brim with a wave in it.
    const cr0 = loft([[1.748, -0.008, 0.11, 0.111, 0.0935, 2], [1.79, -0.01, 0.106, 0.108, 0.0905, 2.1], [1.83, -0.012, 0.099, 0.1, 0.083, 2.2], [1.862, -0.013, 0.087, 0.088, 0.071, 2.2]], (y, th, x, z) => noise(x * 14, y * 14, z * 14) * 0.004, 0.018);
    const dent = ell([-0.012, 1.884, 0], [0.074, 0.03, 0.02]), pinch = pair(ell([0.074, 1.85, 0.064], [0.034, 0.026, 0.02], euler(0, -0.7, 0)));
    const crown = cut(cut(cr0, dent, 0.02), pinch, 0.018);
    hp('crown', crown, [-0.14, 1.73, -0.11], [0.12, 1.88, 0.11], { mat: M.CAP, keep: 1300, h: 0.0044 });
    hp('hatband', patch(crown, 0.0045, (x, y) => Math.abs(y - 1.7785) - 0.0135, 0.004), [-0.14, 1.75, -0.12], [0.12, 1.81, 0.12], { mat: M.BAND, keep: 520, h: 0.004, seam: (x, y) => Math.abs(Math.abs(y - 1.7785) - 0.0095) });
    const brim = (x, y, z) => { const a = Math.atan2(z, x + 0.008), r = Math.hypot((x + 0.008) / 1.06, z), wv = 0.0055 * Math.cos(2 * a + 0.4) * smooth(0.09, 0.16, r) * -1 + 0.003 * Math.sin(3 * a), yy = y - 1.7605 + (r - 0.1) * 0.16 - Math.max(0, r - 0.145) * 0.1 - wv - 0.018 * smooth(0.11, 0.165, r) * Math.pow(Math.abs(Math.sin(a)), 3); return smax(Math.abs(yy) - 0.0042 - 0.0015 * smooth(0.155, 0.163, r), Math.max(r - 0.165, 0.085 - r), 0.004) * 0.85; };
    hp('brim', brim, [-0.2, 1.71, -0.19], [0.18, 1.81, 0.19], { mat: M.CAP, keep: 1900, h: 0.0042, two: 1, seam: (x, y, z) => { const r = Math.hypot((x + 0.008) / 1.06, z); return Math.min(Math.abs(r - 0.155), Math.abs(r - 0.128)); } });
    // Square glasses.
    const fr = [], ln = [];
    for (const s of [-1, 1]) {
      const c = [0.1055, EY - 0.001, s * (EZ + 0.002)], m = face([1, 0, s * 0.16]);
      const at = (a, b) => [c[0] + m[3] * a + m[6] * b, c[1] + m[4] * a + m[7] * b, c[2] + m[5] * a + m[8] * b], hy = 0.0158, hz = 0.0212, q = 0.0055;
      const loop = [at(hy, -hz + q), at(hy, hz - q), at(hy - q, hz), at(-hy + q, hz), at(-hy, hz - q), at(-hy, -hz + q), at(-hy + q, -hz), at(hy - q, -hz)];
      loop.forEach((p0, i) => fr.push(cap(p0, loop[(i + 1) % 8], 0.0025, 0.0025)));
      ln.push(box(add(c, [-0.0002, 0, 0]), [0.0008, 0.0146, 0.0206], 0.0004, m));
      fr.push(cap(add(c, [-0.003, 0.007, s * 0.0225]), [0.005, EY + 0.008, s * 0.0785], 0.0022, 0.0022), cap([0.005, EY + 0.008, s * 0.0785], [-0.022, EY - 0.008, s * 0.0765], 0.0022, 0.0018));
    }
    fr.push(cap([0.1075, EY + 0.004, -0.0115], [0.11, EY + 0.006, 0], 0.0021, 0.0021), cap([0.11, EY + 0.006, 0], [0.1075, EY + 0.004, 0.0115], 0.0021, 0.0021));
    hp('glasses', uni(fr, 0.001), [-0.04, 1.67, -0.1], [0.13, 1.74, 0.1], { mat: M.RUBBER, keep: 1700, h: 0.0019 });
    void ln;
  }

  // ---------- hands ----------
  // In hand space: x out of the palm, y from the wrist to the knuckles, z across (index finger at -z on the right).
  for (const s of [-1, 1]) {
    const z = (v) => v * s, L = s < 0 ? 'L' : 'R';
    const parts = [box([0.0, 0.05, 0], [0.0185, 0.049, 0.043], 0.017), ell([-0.007, 0.058, 0], [0.0165, 0.046, 0.0415]), ell([0.014, 0.032, z(-0.025)], [0.0175, 0.032, 0.02]), ell([0.0125, 0.036, z(0.027)], [0.0135, 0.034, 0.0155])];
    const palm = uni(parts, 0.014);
    const Fs = module.exports.FINGERS.map((f) => { const p = [[0.001, f.y - 0.012, z(f.z)]]; let a = 0; let q = [0.001, f.y, z(f.z)]; p.push(q); for (let j = 0; j < 3; j++) { a += module.exports.CURL[j]; q = add(q, [Math.sin(a) * f.len[j], Math.cos(a) * f.len[j], 0]); p.push(q); } return p; });
    const fing = Fs.map((p, i) => { const r = module.exports.FINGERS[i].r; const L2 = []; for (let j = 0; j < 4; j++) L2.push(cap(p[j], p[j + 1], r * (1.1 - j * 0.05), r * (1.05 - j * 0.05))); L2.push(ell(p[1], [r * 1.18, r * 1.2, r * 1.06])); return uni(L2, 0.003); });
    const T = module.exports.THUMB.map((p) => [p[0], p[1], z(p[2])]);
    const thumb = uni([cap(T[0], T[1], 0.0145, 0.0122), cap(T[1], T[2], 0.012, 0.0108), cap(T[2], T[3], 0.0106, 0.009)], 0.004);
    const all = (x, y, zz) => { let d = smin(palm(x, y, zz), thumb(x, y, zz), 0.012); let f = fing[0](x, y, zz); for (let i = 1; i < 4; i++) f = Math.min(f, fing[i](x, y, zz)); return smin(d, f, 0.007) + 0.0012 * Math.exp(-(((y - 0.088) / 0.003) ** 2)); };
    const wristF = (x, y, zz) => { const t = S.clamp((y + 0.075) / 0.085, 0, 1), r = S.mix(0.043, 0.034, t); return smax(Math.hypot(x / 0.82, zz) - r - 0.0022 * Math.sin(y * 260) * (ramb ? 1 : 0.6), Math.abs(y + 0.033) - 0.045, 0.008); };
    const glove = (x, y, zz) => smin(all(x, y, zz), wristF(x, y, zz), 0.014);
    const B = J['handM' + L];
    put('hand' + L, glove, [-0.05, -0.085, -0.06], [0.1, 0.205, 0.06], { mat: M.GLOVE, reg: 'HAND_' + L, keep: 2900, h: 0.0025, m4: B, dens: (x, y) => (y > 0.08 ? 2 : 1), seam: (x, y, zz) => Math.min(Math.abs(y + 0.004) + (x < 0 ? 0 : 1), y > 0.02 && y < 0.09 && x < 0 ? Math.min(Math.abs(zz - z(-0.021)), Math.abs(zz), Math.abs(zz - z(0.0195))) : 1) });
    // A strap over the back of the wrist and padding on the knuckles.
    const sb = [-0.0325, -0.03, 0];
    put('wriststrap' + L, uni([patch(wristF, 0.004, (x, y) => Math.abs(y + 0.03) - 0.0105, 0.003)], 0), [-0.06, -0.06, -0.06], [0.06, 0.0, 0.06], { mat: M.STRAP, reg: 'HAND_' + L, keep: 300, h: 0.0036, m4: B });
    put('wriststud' + L, ell(sb, [0.0042, 0.007, 0.007]), ...about(sb, [0.012, 0.012, 0.012]), { mat: M.BRASS, reg: 'HAND_' + L, keep: 60, h: 0.0026, m4: B, tiny: 1 });
    put('knuckles' + L, patch(glove, 0.0042, rect([-0.02, 0.079, 0], 0.0125, 0.037, 0.009, face([-1, 0, 0])), 0.004), [-0.05, 0.05, -0.055], [0.0, 0.11, 0.055], { mat: M.PATCH, reg: 'R:hand_' + L, keep: 260, h: 0.0036, m4: B });
  }
  return G;
};
// Fingers: across the hand, where they leave it, their three bones and their thickness; the bend they are
// modelled with; and the thumb's joints. src/rig.js bends the hands about the same points.
module.exports.FINGERS = [
  { z: -0.0312, y: 0.094, len: [0.042, 0.027, 0.022], r: 0.0092 }, { z: -0.0104, y: 0.098, len: [0.046, 0.03, 0.0235], r: 0.0095 },
  { z: 0.0102, y: 0.095, len: [0.043, 0.028, 0.0225], r: 0.0091 }, { z: 0.0295, y: 0.086, len: [0.033, 0.021, 0.019], r: 0.0082 }];
module.exports.CURL = [0.35, 0.4, 0.25];
module.exports.THUMB = [[0.006, 0.018, -0.03], [0.03, 0.046, -0.046], [0.048, 0.067, -0.04], [0.056, 0.086, -0.026]];
