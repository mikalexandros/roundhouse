// The body of the spirit over Cloudhouse: up to 65 536 grains of gold light, each with a weight of its own. Every grain
// knows its place in eleven shapes (five for the stages, six it only takes on to do something) and is pulled towards it
// by a spring: stiff at the heart, slack at the tips and hems. So the wings drag and overshoot, a shot tears a hole that
// closes again, and one shape pours over into the next. The wings have a shoulder, an elbow and a wrist.
// The moving is done on the graphics card, in two pictures (where, and how fast) that are redrawn every frame.
// src/spiritview.js says where it is and what it is doing. Also here: its ribbons, and rivers of light.
(function (RH) {
  'use strict';
  const TAU = Math.PI * 2, W = 512, ROWS = 128, N = W * ROWS, FORMS = 11;
  const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const mix = (a, b, t) => a + (b - a) * t, clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const h = (n) => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };

  // ---- The shapes ---------------------------------------------------------------------------------------------
  // In metres, facing +z. Every grain: x, y, z, part, and: u, brightness, hue (0 white hot .. 1 deep amber), v. Parts:
  //   0 body, v: how loosely it hangs (0..1)      1-6 wings (three pairs, left and right), u: how far along the arm, v: loose
  //   7 turns about the line it looks along, u: how fast, v: the height of the middle
  //   8-10 rings, drawn flat, u: how far it licks out       11 rays, u: how far out       12 goes round it: x radius, y tilt, z lift
  //   13 lies along the river, u: how far back              14 fingers, u: how far along, v: where the knuckle is
  class Shape {
    constructor(seed) { this.r = rng(seed); this.p = []; this.q = []; this.J = [null, null, null]; }
    add(x, y, z, part, u, b, hue, v) { this.p.push(x, y, z, part); this.q.push(u, b, hue < 0 ? 0 : hue > 1 ? 1 : hue, v || 0); }
    // A feather, or anything else with a spine: n grains from a to b, bowed by c, w wide (along v).
    stroke(a, b, c, v, w, n, o) {
      const r = this.r, { part = 0, u0 = 0, u1 = u0, l0 = 0, l1 = l0, bright = 1, hue = 0.2 } = o;
      for (let i = 0; i < n; i++) {
        const t = Math.pow(r(), 0.85), k = Math.sin(Math.PI * t), kind = i % 7, wide = w * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.97 + 0.015), 0.65)), 0.75);
        const e = kind < 2 ? (r() - 0.5) * 0.03 : kind < 4 ? (kind === 2 ? 1 : -1) * wide * (0.94 + 0.08 * r()) : (r() * 2 - 1) * wide;
        // Barbs: they lean towards the tip, and stand in rows.
        const lean = kind < 2 ? 0 : Math.abs(e) * 0.14, tt = Math.min(1, (kind > 3 ? Math.round(t * 84) / 84 + (r() - 0.5) * 0.02 : t) + lean);
        this.add(mix(a[0], b[0], tt) + c[0] * k + v[0] * e, mix(a[1], b[1], tt) + c[1] * k + v[1] * e, mix(a[2], b[2], tt) + c[2] * k + v[2] * e + (r() - 0.5) * 0.03,
          part, mix(u0, u1, tt), bright * (kind < 2 ? 1.5 : kind < 4 ? 0.95 : 0.6) * (0.65 + 0.35 * (1 - t)), hue + 0.5 * t + (kind < 2 ? -0.25 : kind < 4 ? 0 : 0.12), mix(l0, l1, tt));
      }
    }
    // One wing. o: { side, pair, root: [x, y, z], span, rise: how the arm goes up, sweep: back, drop: length of the long
    // feathers, from, to: which way they point from the inside (radians, 0 out, -PI/2 down) to the tip, n: grains }
    wing(o) {
      const r = this.r, part = 1 + o.pair * 2 + (o.side > 0 ? 1 : 0), sd = o.side, S = o.span;
      const arm = (u) => [sd * (o.root[0] + S * 0.6 * (u - 0.08 * u * u)), o.root[1] + o.rise * Math.sin(u * 2.1), o.root[2] - o.sweep * u * u];
      if (sd > 0) { const a = arm(1), g = o.to; this.J[o.pair] = [o.root.slice(), arm(0.42), arm(0.78), [a[0] + Math.cos(g) * o.drop * 0.9, a[1] + Math.sin(g) * o.drop * 0.9, a[2] - 0.15]]; }
      // Four rows, one over the other: the long ones, the ones that cover them, and two short ones on the arm.
      const rows = [[23, 1, 0.3, 0.1, 0.37, 0], [20, 0.66, 0.14, 0.09, 0.24, 0.05], [18, 0.4, 0.05, 0.075, 0.15, 0.1], [16, 0.22, 0, 0.06, 0.09, 0.15]];
      for (const [cnt, len, h0, wd, share, fore] of rows) for (let i = 0; i < cnt; i++) {
        const u = (i + 0.5) / cnt, a = arm(u), g = mix(o.from, o.to, Math.pow(u, 1.25)), long = len === 1 && u > 0.7 ? 1 + 0.5 * (u - 0.7) : 1;
        const l = o.drop * len * long * (0.62 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.22 + u * 0.72))) * (0.94 + 0.12 * r()), d = [sd * Math.cos(g), Math.sin(g), -0.16 * u], bow = 0.12 * l;
        a[2] += fore;
        this.stroke(a, [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l], [sd * -d[1] * bow * -0.5, bow * 0.4 * Math.abs(d[0]), 0], [-d[1], d[0] * sd, 0], wd * o.drop * 0.62 * (len < 0.5 ? 1.2 : 1), Math.round((o.n * share) / cnt),
          { part, u0: u, u1: Math.min(1, u + 0.1), l0: 0.05 + 0.15 * u, l1: Math.min(1, 0.25 + 0.75 * len * (0.4 + 0.6 * u)), bright: len < 0.5 ? 1.15 : 0.95, hue: h0 });
      }
      // The arm: hot, and thick at the shoulder.
      for (let i = 0; i < o.n * 0.13; i++) { const u = Math.pow(r(), 1.1), a = arm(u), w = 0.17 * (1 - 0.6 * u) * S / 6, q = r() * TAU, k = Math.sqrt(r()); this.add(a[0], a[1] + Math.sin(q) * w * k, a[2] + 0.12 + Math.cos(q) * w * k, part, u, 1.8 - 0.8 * k, 0.05 * k, 0.1 * u); }
    }
    ball(x, y, z, rx, ry, rz, n, b, hue, loose) { const r = this.r; for (let i = 0; i < n; i++) { const a = r() * TAU, c = r() * 2 - 1, q = Math.sqrt(1 - c * c), k = Math.pow(r(), 0.28); this.add(x + Math.cos(a) * q * rx * k, y + c * ry * k, z + Math.sin(a) * q * rz * k, 0, 0, b, hue + 0.35 * (k > 0.93 ? 1 : 0), loose || 0); } }
    // Circles round (0, y, z), facing forward, with teeth: rays out of it every so often. They turn, both ways.
    halo(y, z, r0, n, rays, len) {
      const r = this.r;
      for (let i = 0; i < n; i++) { const a = r() * TAU, k = r(), R = r0 + (k < 0.6 ? (r() - 0.5) * 0.06 : k < 0.8 ? 0.17 + (r() - 0.5) * 0.02 : -0.15 + (r() - 0.5) * 0.02); this.add(Math.cos(a) * R, y + Math.sin(a) * R, z, 7, 1, k < 0.6 ? 1.8 : 0.9, k < 0.6 ? 0 : 0.4, y); }
      for (let j = 0; j < (rays || 0); j++) { const a = (j / rays) * TAU, L = len * (j % 2 ? 0.55 : 1), m = Math.round((n * 0.9 / rays) * (j % 2 ? 0.7 : 1.3)); for (let i = 0; i < m; i++) { const t = r(), R = r0 + 0.24 + t * L, w = ((1 - t) * 0.05 * (r() - 0.5) * 2) / R; this.add(Math.cos(a + w) * R, y + Math.sin(a + w) * R, z, 7, j % 2 ? 1 : -1, 1.5 * (1 - t * 0.6), 0.05 + 0.75 * t, y); } }
    }
    // A great ring, flat in its own plane: two rims, rungs between them, and eyes all along.
    ring(k, R, wide, n, eyes) {
      const r = this.r, part = 8 + k;
      for (let i = 0; i < n * 0.42; i++) { const a = r() * TAU, e = i % 2 ? 1 : -1, w = i % 5 === 0 ? 0.72 : 1; this.add(Math.cos(a) * (R + (r() - 0.5) * 0.06), Math.sin(a) * (R + (r() - 0.5) * 0.06), e * wide * w + (r() - 0.5) * 0.04, part, 0, 1.35, 0.08 + 0.3 * r()); }
      const rungs = Math.round(R * 22); for (let i = 0; i < n * 0.14; i++) { const a = (Math.floor(r() * rungs) / rungs) * TAU, t = r() * 2 - 1; this.add(Math.cos(a) * R, Math.sin(a) * R, t * wide, part, 0, 0.7, 0.6); }
      // An eye: two lids and a burning middle, on the outside of the ring, looking out.
      for (let e = 0; e < eyes; e++) { const a = (e / eyes) * TAU, m = Math.round((n * 0.32) / eyes); for (let i = 0; i < m; i++) { const q = i / m; let u, v, b = 1.2, hue = 0.3; if (q < 0.5) { u = r() * 2 - 1; v = (i % 2 ? 1 : -1) * 0.62 * (1 - u * u); } else { const w = r() * TAU, z = Math.sqrt(r()) * 0.34; u = Math.cos(w) * z; v = Math.sin(w) * z; b = 2.2; hue = z > 0.26 ? 0.9 : 0; }
        const s = wide * 0.92, w = a + (u * s * 1.5) / R; this.add(Math.cos(w) * (R + 0.1), Math.sin(w) * (R + 0.1), v * s, part, 0, b, hue); } }
      // Flames along the rim.
      const flames = Math.round(R * 9); for (let i = 0; i < n * 0.12; i++) { const f = Math.floor(r() * flames), t = r(), a = (f / flames) * TAU + 0.35 * t * t / R + (r() - 0.5) * 0.12 * (1 - t) / R, H = 0.5 + 0.7 * h(f); this.add(Math.cos(a) * (R + t * H), Math.sin(a) * (R + t * H), (h(f + 5) - 0.5) * 1.6 * wide, part, t, 1.1 * (1 - 0.7 * t), 0.15 + 0.8 * t); }
    }
    // A robe: folds that fall from the shoulders and fray. y0 to y1, r0 wide at the top and r1 below.
    robe(y0, y1, r0, r1, folds, n, twist) {
      const r = this.r;
      for (let i = 0; i < n; i++) {
        const f = Math.floor(r() * folds), t = Math.pow(r(), 0.8), ridge = i % 3 === 0, a = ((f + (ridge ? 0 : (r() - 0.5) * 0.9)) / folds) * TAU + Math.sin(f * 2.4) * 0.12 + twist * t * t, fold = 0.84 + 0.16 * Math.sin(f * 1.9 + t * 3) + (ridge ? 0.06 : 0), fray = t > 0.72 ? (t - 0.72) * (0.6 + 1.6 * (h(f) - 0.3)) : 0;
        const R = mix(r0, r1, Math.pow(t, 1.35)) * fold + (r() - 0.5) * 0.04 * (1 + 3 * t), y = mix(y0, y1, t * (0.86 + 0.24 * h(f + 9))) - fray;
        this.add(Math.cos(a) * R, y, Math.sin(a) * R * 0.72 - 0.35 * t * t, 0, 0, (ridge ? 1.45 : 0.62) * (1 - 0.5 * t), (ridge ? 0.02 : 0.25) + 0.65 * t + 0.1 * r(), t * t * 0.95);
      }
    }
    // A hooded head with no face, only light in it.
    hood(y, s, n) {
      const r = this.r;
      for (let i = 0; i < n; i++) { const a = r() * TAU, c = r() * 2 - 1, q = Math.sqrt(1 - c * c), x = Math.cos(a) * q, z = Math.sin(a) * q; if (z > 0.35 && Math.abs(x) < 0.62 && c < 0.55) { i -= 0.6; continue; } this.add(x * 0.3 * s, y + c * 0.4 * s + (z < 0 ? 0.05 : 0), z * 0.34 * s, 0, 0, 0.95, 0.3 + 0.2 * r()); }
      for (let i = 0; i < n * 0.35; i++) { const a = r() * TAU, k = Math.sqrt(r()); this.add(Math.cos(a) * k * 0.15 * s, y - 0.03 + Math.sin(a) * k * 0.2 * s, 0.12 * s + (1 - k) * 0.08, 0, 0, 2.6, 0); }
    }
    // An eye that looks forward, s metres from corner to corner: lids, the fibres of the iris, a ring, and lashes of flame.
    eye(y, z, s, n, lashes) {
      const r = this.r, lid = (u) => 0.29 * (1 - u * u) * (1 + 0.15 * u * u);
      for (let i = 0; i < n; i++) {
        const q = i / n;
        if (q < 0.3) { const u = r() * 2 - 1, e = i % 2 ? 1 : -1, off = r() < 0.6 ? 0 : r() < 0.6 ? 0.035 : 0.08; this.add(u * s * 0.5, y + e * (lid(u) + off * (1 - u * u)) * s, z + 0.1 * (1 - u * u), 0, 0, off ? 0.8 : 1.7, off ? 0.45 : 0.05, 0.04); }
        else if (q < 0.42) { const a = r() * TAU, R = s * (0.215 + 0.008 * (r() - 0.5)); this.add(Math.cos(a) * R, y + Math.sin(a) * R, z + 0.12, 7, 0.6, 1.7, 0.1, y); }
        else if (q < 0.72) { const f = Math.floor(r() * 90), t = r(), a = (f / 90) * TAU + 0.12 * Math.sin(f * 3 + t * 5), R = s * mix(0.105, 0.205, t); this.add(Math.cos(a) * R, y + Math.sin(a) * R, z + 0.14, 7, f % 2 ? 1.6 : -1.2, 1.2 * (0.5 + 0.7 * h(f)), 0.25 + 0.6 * h(f + 4), y); }
        else if (q < 0.8) { const a = r() * TAU, R = s * (0.098 + 0.006 * r()); this.add(Math.cos(a) * R, y + Math.sin(a) * R, z + 0.18, 7, 2, 2.4, 0, y); }
        else if (q < 0.86) { const a = r() * TAU, R = s * 0.05 * Math.sqrt(r()); this.add(Math.cos(a) * R * 0.45, y + Math.sin(a) * R * 1.5, z + 0.2, 0, 0, 3, 0); }
        else { const f = Math.floor(r() * lashes), u = ((f >> 1) + 0.5) / (lashes / 2) * 1.8 - 0.9, e = f % 2 ? 1 : -1, t = r(), L = s * (0.1 + 0.16 * (1 - u * u)) * (0.8 + 0.4 * h(f)); this.add(u * s * 0.5 + u * L * 0.9 * t + 0.03 * s * Math.sin(t * 4 + f) * t, y + e * (lid(u) * s + L * t), z - 0.2 * t, 0, 0, 1.4 * (1 - 0.7 * t), 0.05 + 0.85 * t, 0.1 + 0.6 * t); }
      }
    }
    rays(n, count, r0, r1, z) { const r = this.r; for (let i = 0; i < n; i++) { const j = Math.floor(r() * count), a = (j / count) * TAU, L = r1 * (j % 2 ? 0.7 : 1) * (0.9 + 0.2 * h(j)), t = r(), w = 0.05 * (1 - t); this.add(Math.cos(a) * mix(r0, L, t) + (r() - 0.5) * w * 2, Math.sin(a) * mix(r0, L, t) + (r() - 0.5) * w * 2, z === undefined ? -0.5 : z, 11, t, 1.1 * (1 - t * 0.8), 0.15 + 0.75 * t); } }
    // Light that goes round it: bands of grains, each band at its own tilt.
    orbit(n, r0, r1, bands) { const r = this.r; for (let i = 0; i < n; i++) { const b = Math.floor(r() * bands), R = mix(r0, r1, (b + 0.5) / bands) + (r() + r() - 1) * 0.3; this.add(R, (h(b * 3 + 1) - 0.5) * 2.2, (r() + r() - 1) * 0.22, 12, b / bands, 0.9 * (0.5 + 0.7 * r()), 0.15 + 0.6 * r(), h(b + 7) * TAU); } }
  }

  const MAKE = [
    // 0: no shape yet: a cloud of it.
    (s) => { for (let i = 0; i < 20000; i++) { const a = s.r() * TAU, c = s.r() * 2 - 1, q = Math.sqrt(1 - c * c), R = 2 + 7 * Math.pow(s.r(), 0.6); s.add(Math.cos(a) * q * R, c * R * 0.5, Math.sin(a) * q * R, 0, 0, 0.9, 0.2 + 0.6 * s.r(), 1); } },
    // I, the dove.
    (s) => {
      s.ball(0, 0, 0.1, 0.44, 0.42, 1.08, 5200, 0.95, 0.1); s.ball(0, 0.32, 1.05, 0.26, 0.26, 0.31, 1700, 1.2, 0.05); s.stroke([0, 0.3, 1.3], [0, 0.22, 1.66], [0, 0.02, 0], [1, 0, 0], 0.05, 200, { bright: 1.6, hue: 0.7 });
      for (const e of [-1, 1]) s.ball(e * 0.17, 0.39, 1.19, 0.05, 0.05, 0.05, 160, 3, 0);
      // Small feathers over the breast and the back.
      for (let i = 0; i < 90; i++) { const a = h(i) * TAU, z = mix(0.9, -0.8, h(i + 40)), R = 0.46 * Math.sqrt(Math.max(0.05, 1 - ((z - 0.1) / 1.15) ** 2)); s.stroke([Math.cos(a) * R, Math.sin(a) * R, z], [Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.12, z - 0.34], [0, 0, 0], [-Math.sin(a), Math.cos(a), 0], 0.07, 34, { bright: 1.1, hue: 0.08, l0: 0.05, l1: 0.2 }); }
      for (let i = 0; i < 15; i++) { const a = (i - 7) * 0.12, L = 1 - 0.022 * Math.abs(i - 7); s.stroke([Math.sin(a) * 0.25, -0.05, -0.8], [Math.sin(a) * 2.5, -0.12 - Math.abs(a) * 0.3, -0.7 - Math.cos(a) * 2.5 * L], [0, 0.12, 0], [Math.cos(a), 0, Math.sin(a)], 0.15, 460, { l0: 0.15, l1: 0.75, bright: 1, hue: 0.12 }); }
      for (const side of [-1, 1]) s.wing({ side, pair: 0, root: [0.3, 0.16, 0.3], span: 5.6, rise: 0.8, sweep: 1.15, drop: 2.75, from: -1.75, to: -0.1, n: 21000 });
      s.orbit(2600, 2.6, 5, 3);
    },
    // II, the seraph.
    (s) => {
      s.hood(2.15, 1.15, 3200); s.ball(0, 1.15, 0, 0.4, 0.62, 0.27, 3000, 0.85, 0.15); s.robe(1.75, -4.4, 0.42, 1.7, 42, 19000, 0.9);
      for (const e of [-1, 1]) { s.stroke([e * 0.45, 1.55, 0], [e * 1.15, 1.15, 0.75], [0, -0.32, 0.1], [0, 1, 0], 0.15, 1000, { l1: 0.1, bright: 1.1, hue: 0.05 }); for (let i = 0; i < 7; i++) s.stroke([e * (0.72 + i * 0.06), 1.1, 0.36 + i * 0.05], [e * (0.95 + i * 0.13), -0.8 - i * 0.3, 0.2], [0, 0, -0.2], [1, 0, 0], 0.07, 230, { l0: 0.3, l1: 0.95, bright: 0.95, hue: 0.15 }); s.ball(e * 1.18, 1.18, 0.82, 0.13, 0.13, 0.13, 420, 2.8, 0); }
      s.halo(2.3, -0.38, 0.95, 3000, 32, 0.7);
      for (const side of [-1, 1]) s.wing({ side, pair: 0, root: [0.32, 1.35, -0.25], span: 6.8, rise: 1.9, sweep: 0.9, drop: 3.6, from: -1.6, to: 0.42, n: 14500 });
      s.orbit(2600, 2.6, 5.4, 4);
    },
    // III, the wheel.
    (s) => {
      s.ring(0, 4.6, 0.4, 17000, 22); s.ring(1, 3.55, 0.34, 13000, 16); s.ring(2, 2.6, 0.28, 9500, 11);
      s.eye(0, 0.25, 2.3, 9000, 26); s.ball(0, 0, -0.1, 0.5, 0.5, 0.3, 2000, 0.7, 0.2); s.rays(5200, 40, 1.05, 2.2);
      s.orbit(6200, 5.4, 7.4, 6);
    },
    // IV, the throne of six wings.
    (s) => {
      s.eye(0.1, 0.55, 1.7, 7000, 18); // a tall almond of light round it
      for (let i = 0; i < 6500; i++) { const t = s.r() * TAU, z = s.r(), k = z < 0.5 ? 1 : z < 0.75 ? 1.14 : 1.27, w = Math.pow(Math.abs(Math.sin(t)), 1.5) * Math.sign(Math.sin(t)); s.add(w * 1.05 * k + (s.r() - 0.5) * 0.05, 0.1 + Math.cos(t) * 1.95 * k, 0.32 - 0.2 * Math.abs(w), 0, 0, k === 1 ? 1.7 : 0.8, k === 1 ? 0.05 : 0.45, 0.08); }
      s.halo(2.6, -0.1, 0.66, 3000, 16, 1.2); s.robe(-0.6, -4, 0.3, 0.85, 20, 5200, 1.6);
      for (const side of [-1, 1]) { s.wing({ side, pair: 0, root: [0.25, 1.1, -0.3], span: 5.6, rise: 2.9, sweep: 0.5, drop: 3.3, from: 0.4, to: 1.35, n: 6400 }); s.wing({ side, pair: 1, root: [0.4, 0.2, -0.15], span: 7.8, rise: 0.9, sweep: 0.9, drop: 3.6, from: -1.45, to: 0.02, n: 8600 }); s.wing({ side, pair: 2, root: [0.3, -0.5, 0.05], span: 4.6, rise: -0.5, sweep: 0.2, drop: 3.6, from: -1.95, to: -0.85, n: 5400 }); }
      s.orbit(3000, 3, 6.5, 4);
    },
    // V, the glory: all of it.
    (s) => {
      s.hood(2.7, 1.5, 3000); s.ball(0, 1.4, 0, 0.55, 0.85, 0.35, 2200, 0.95, 0.1); s.robe(2.1, -6.8, 0.55, 2.4, 46, 11500, 1.2);
      for (const e of [-1, 1]) { s.stroke([e * 0.6, 1.9, 0], [e * 2.1, 2.7, 0.7], [0, -0.35, 0.2], [0, 1, 0], 0.2, 900, { l1: 0.1, bright: 1.3, hue: 0.04 }); s.ball(e * 2.2, 2.85, 0.75, 0.22, 0.22, 0.22, 600, 3, 0); }
      s.halo(2.9, -0.5, 1.25, 3000, 36, 1.8); s.ring(0, 6.6, 0.42, 8200, 24); s.ring(1, 5.4, 0.36, 6200, 16); s.rays(3600, 56, 1.9, 9.4);
      for (const side of [-1, 1]) { s.wing({ side, pair: 0, root: [0.35, 1.9, -0.4], span: 7.2, rise: 3.7, sweep: 0.6, drop: 4.2, from: 0.3, to: 1.3, n: 4000 }); s.wing({ side, pair: 1, root: [0.5, 1.1, -0.3], span: 10.2, rise: 1.3, sweep: 1.2, drop: 4.7, from: -1.4, to: 0.12, n: 6200 }); s.wing({ side, pair: 2, root: [0.35, 0.1, -0.2], span: 6.4, rise: -0.7, sweep: 0.4, drop: 4.6, from: -1.9, to: -0.75, n: 3400 }); }
      s.orbit(2600, 7, 9.5, 5);
    },
    // 6, the hand: palm down, fingers along +z, an eye in the palm.
    (s) => {
      const r = s.r, tube = (a, b, w0, w1, n, u0, u1, kn) => { for (let i = 0; i < n; i++) { const t = r(), q = r() * TAU, w = mix(w0, w1, t) * (1 + 0.12 * Math.sin(t * Math.PI * 1)), line = i % 5 === 0, Q = line ? Math.round(q / TAU * 6) / 6 * TAU : q; s.add(mix(a[0], b[0], t) + Math.cos(Q) * w, mix(a[1], b[1], t) + Math.sin(Q) * w * 0.8, mix(a[2], b[2], t), kn === undefined ? 0 : 14, mix(u0, u1, t), line ? 1.5 : 0.42, (line ? 0.02 : 0.42) + 0.3 * mix(u0, u1, t), kn || 0); } };
      const F = [[-1.45, 2.7, 0.36], [-0.5, 3.3, 0.4], [0.5, 3.1, 0.4], [1.42, 2.35, 0.34]];
      for (const [x, L, w] of F) { const x1 = x * 1.28, k0 = 1.55; let z = k0, u = 0; [0.46, 0.31, 0.23].forEach((f, j) => { const X = (v) => mix(x, x1, v), z1 = z + L * f; tube([X(u), 0, z], [X(u + f), 0, z1], w * (1 - 0.12 * j), w * (0.92 - 0.14 * j), 3000 * f * 1.6, u, u + f, k0); s.ball(X(u + f), 0, z1, w * 0.95 * (1 - 0.13 * j), w * 0.7, w * 0.9, 0, 1, 0); for (let i = 0; i < 260; i++) { const q = r() * TAU, R = w * (1.02 - 0.13 * j); s.add(X(u + f) + Math.cos(q) * R, Math.sin(q) * R * 0.8, z1 + (r() - 0.5) * 0.08, 14, u + f, 2, 0, k0); } z = z1; u += f; });
        for (let i = 0; i < 420; i++) { const t = r(), a = r() * TAU; s.add(x1 + Math.cos(a) * (1 - t) * w * 0.5, (r() - 0.5) * 0.1, k0 + L + t * 1.3, 14, 1, 1.4 * (1 - t), 0.1 + 0.8 * t, k0); } }
      tube([-1.5, 0, -0.9], [-2.7, -0.1, 0.35], 0.5, 0.42, 1700, 0, 0.1); tube([-2.7, -0.1, 0.35], [-3.15, -0.25, 1.5], 0.42, 0.3, 1500, 0.1, 0.2);
      for (let i = 0; i < 15000; i++) { const a = r() * TAU, k = Math.pow(r(), 0.4), e = i % 2 ? 1 : -1, P = Math.pow(Math.pow(Math.abs(Math.cos(a)), 3) + Math.pow(Math.abs(Math.sin(a)), 3), -1 / 3), x = Math.cos(a) * P * 1.95 * k, z = Math.sin(a) * P * 1.7 * k; s.add(x * (1 + 0.06 * z), e * 0.42 * Math.sqrt(1 - k ** 4), z, 0, 0, k > 0.95 ? 1.5 : 0.38, k > 0.95 ? 0.02 : 0.5); }
      // The lines of the palm, round the eye.
      for (const [a, b, c] of [[[-1.5, 0.95], [1.5, 1.05], 0.3], [[-1.35, -0.9], [1.4, -0.95], -0.3]]) for (let i = 0; i < 900; i++) { const t = r(), k = Math.sin(Math.PI * t) * c; s.add(mix(a[0], b[0], t) + k * 0.3, -0.46, mix(a[1], b[1], t) + k, 0, 0, 1.7, 0); }
      // In the palm, looking down.
      for (let i = 0; i < 7000; i++) { const q = i / 7000; let x, z, b = 1.8, c = 0.05; if (q < 0.4) { const u = r() * 2 - 1; x = u * 1.15; z = (i % 2 ? 1 : -1) * 0.62 * (1 - u * u); } else if (q < 0.8) { const f = Math.floor(r() * 60), t = r(); x = Math.cos(f / 60 * TAU) * mix(0.22, 0.52, t); z = Math.sin(f / 60 * TAU) * mix(0.22, 0.52, t); b = 1.4; c = 0.3 + 0.5 * h(f); } else { const a = r() * TAU, R = 0.2 * Math.sqrt(r()); x = Math.cos(a) * R; z = Math.sin(a) * R; b = 3; c = 0; } s.add(x, -0.52, z, 0, 0, b, c); }
      // A cuff of flame, and a sleeve that trails up into nothing.
      for (let i = 0; i < 9000; i++) { const f = Math.floor(r() * 34), t = r(), a = (f / 34) * TAU + t * 0.8, R = mix(1.05, 2.4, t) * (0.9 + 0.16 * Math.sin(f * 2.3)); s.add(Math.cos(a) * R, Math.sin(a) * R * 0.7 + t * t * 4.2, -1.7 - t * 4.6 * (0.7 + 0.5 * h(f)), 0, 0, 1.3 * (1 - 0.7 * t), 0.05 + 0.85 * t, t); }
      s.orbit(3500, 3.4, 5, 3);
    },
    // 7, the eye.
    (s) => { s.eye(0, 0.4, 8.6, 47000, 54); s.rays(6500, 72, 4.6, 8.4, -0.6); for (let i = 0; i < 4000; i++) { const u = s.r() * 2 - 1, e = i % 2 ? 1 : -1; s.add(u * 4.9, e * (2.9 * (1 - u * u) + 0.35) + (s.r() - 0.5) * 0.06, -0.1, 0, 0, 1.2, 0.3 + 0.4 * Math.abs(u), 0.15); } s.orbit(4500, 5.2, 6.8, 4); },
    // 8, the sun.
    (s) => {
      const r = s.r; for (let i = 0; i < 26000; i++) { const a = r() * TAU, c = r() * 2 - 1, q = Math.sqrt(1 - c * c), n = 0.5 + 0.5 * Math.sin(a * 7 + c * 11) * Math.sin(c * 17 - a * 3), R = 2.3 * (i % 4 ? 1 : 0.6 + 0.4 * r()) + 0.12 * n; s.add(Math.cos(a) * q * R, c * R, Math.sin(a) * q * R, 0, 0, 0.7 + 1.6 * n * n, 0.5 - 0.5 * n, 0.12 + 0.1 * r()); }
      for (let j = 0; j < 26; j++) { const a = h(j) * TAU, c = h(j + 50) * 2 - 1, q = Math.sqrt(1 - c * c), d = [Math.cos(a) * q, c, Math.sin(a) * q], b = h(j + 90) * TAU, t0 = [-Math.sin(a), 0, Math.cos(a)], t1 = [d[1] * t0[2], d[2] * t0[0] - d[0] * t0[2], -d[1] * t0[0]], S = 0.5 + 0.9 * h(j + 20), H = 0.8 + 2 * h(j + 33); for (let i = 0; i < 520; i++) { const w = r() * Math.PI, x = Math.cos(w) * S, y = Math.sin(w) * H + 2.2, o = (r() + r() - 1) * 0.1; s.add(...[0, 1, 2].map((k) => d[k] * (y + o) + (t0[k] * Math.cos(b) + t1[k] * Math.sin(b)) * (x + o)), 0, 0, 1.3, 0.1 + 0.5 * Math.sin(w), 0.25 + 0.4 * Math.sin(w)); } }
      s.ring(0, 5.2, 0.16, 6000, 0); s.ring(1, 4.2, 0.12, 4500, 0); s.rays(7000, 64, 2.6, 9, 0); s.orbit(6000, 3.4, 6.6, 7);
    },
    // 9, the river: u runs back from its head; x and y are where in the stream.
    (s) => {
      const r = s.r; for (let i = 0; i < N; i++) { const u = Math.pow(r(), 1.15), strand = i % 9, a = strand < 6 ? (strand / 6) * TAU + u * 26 + (r() - 0.5) * 0.35 : r() * TAU, w = (0.35 + 1.15 * Math.pow(Math.min(1, u * 14), 0.6)) * (1 - 0.72 * u), k = strand < 6 ? 0.92 + 0.12 * r() : Math.sqrt(r()) * 0.8; s.add(Math.cos(a) * w * k, Math.sin(a) * w * k, 0, 13, u, (strand < 6 ? 1.5 : 0.8) * (1 - 0.5 * u), (strand < 6 ? 0.03 : 0.3) + 0.6 * u, 0.25 + 0.6 * u); }
    },
    // 10, the rose: a window with nothing round it.
    (s) => {
      const r = s.r, circle = (R, n, b, hue, v, w) => { for (let i = 0; i < n; i++) { const a = r() * TAU, q = R + (r() - 0.5) * (w || 0.06); s.add(Math.cos(a) * q, Math.sin(a) * q, 0, 7, v, b, hue, 0); } };
      circle(0.5, 1500, 2.4, 0, 1, 0.3); circle(1.5, 2200, 1.6, 0.1, 1); circle(3.4, 3600, 1.6, 0.1, -0.8); circle(5.4, 5200, 1.7, 0.05, 0.6); circle(5.75, 3600, 0.9, 0.5, 0.6); circle(7.4, 4200, 1.2, 0.35, -0.4);
      const petals = (cnt, r0, r1, wd, n, v, hue) => { for (let i = 0; i < n; i++) { const p = Math.floor(r() * cnt), t = r(), e = i % 2 ? 1 : -1, k = i % 3 ? 1 : r(), a = (p / cnt) * TAU + (e * k * wd * Math.sin(Math.PI * Math.pow(t, 0.8))) / cnt; const R = mix(r0, r1, t); s.add(Math.cos(a) * R, Math.sin(a) * R, 0.12 * Math.sin(Math.PI * t), 7, v, k === 1 ? 1.3 : 0.55, hue + 0.3 * t, 0); } };
      petals(8, 0.55, 1.45, 2.8, 5000, 1, 0.05); petals(12, 1.55, 3.35, 2.9, 11000, -0.8, 0.12); petals(24, 3.45, 5.35, 2.8, 14000, 0.6, 0.2); petals(36, 5.8, 7.35, 2.6, 9000, -0.4, 0.4);
      s.rays(4500, 72, 7.5, 9.6, 0); s.orbit(3000, 7.6, 9, 3);
    },
  ];

  // The shapes as one picture of numbers: two rows of blocks for each.
  function shapes(THREE) {
    const d = new Float32Array(W * ROWS * FORMS * 2 * 4), r = rng(5), J = [], order = new Uint32Array(200000);
    MAKE.forEach((make, f) => {
      const s = new Shape(17 + f * 7); make(s); J.push(s.J);
      const n = Math.min(order.length, s.p.length / 4), step = n / N, off = Math.floor(r() * n);
      // Shuffled, so that the first grains are as much of the shape as all of them (a slow machine draws fewer).
      for (let i = 0; i < n; i++) order[i] = i; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
      for (let i = 0; i < N; i++) {
        const j = order[step >= 1 ? Math.floor(i * step) : (i + off) % n] * 4, a = (f * 2 * N + i) * 4, b = ((f * 2 + 1) * N + i) * 4, z = i >= n && s.p[j + 3] !== 12 ? 0.05 : 0;
        for (let k = 0; k < 4; k++) { d[a + k] = s.p[j + k] + (k < 3 ? (r() - 0.5) * z : 0); d[b + k] = s.q[j + k]; }
      }
    });
    const t = new THREE.DataTexture(d, W, ROWS * FORMS * 2, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
    return { tex: t, J };
  }

  // What a grain of light looks like: white hot in the middle of things, gold, then amber. Over a bright sky it covers
  // what is behind it, at night it only adds (uDay).
  // At extreme (uRage) it burns down to embers at the edges.
  const GOLD = `
  uniform float uRage;
  vec3 gold(float h){ h = min(1., h * (1. + .3 * uRage) + .06 * uRage); vec3 c = h < .4 ? mix(vec3(1., .86, .5), vec3(1., .6, .09), h / .4) : mix(vec3(1., .6, .09), vec3(.86, .24, .015), min(1., (h - .4) / .6)); return mix(c, c * vec3(.95, .42, .5) + vec3(.03, 0., .02), uRage * smoothstep(.2, .8, h)); }`;
  const OUT = '\n#include <colorspace_fragment>\n gl_FragColor = vec4(gl_FragColor.rgb * A, A * uDay); }';
  const blend = (THREE) => ({ transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });

  // ---- Where every grain wants to be --------------------------------------------------------------------------
  const PATH = 24;
  const POSE = `
  uniform highp sampler2D tF; uniform float uA, uB, uMorph, uMid, uT, uSpin, uCurl, uWild; uniform vec2 uSize; uniform mat3 uRot;
  uniform vec3 uJ[18], uFl[3], uSw[3], uTw, uPath[${PATH}];
  vec4 rnd4(int i){ uvec4 v = uvec4(uint(i), uint(i) * 7u + 13u, uint(i) ^ 911u, 77u) * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; return vec4(v & 0xffffffu) / 16777216.; }
  vec2 rot(vec2 p, float a){ float s = sin(a), c = cos(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  vec3 turn(vec3 v, float flap, float sweep){ v.xy = rot(v.xy, flap); v.xz = rot(v.xz, -sweep); return v; }
  // Where the grain is in shape f. L: how slack its spring is. free: it is not turned with the body.
  vec3 pose(float f, int set, ivec2 at, vec4 sd, out vec4 q, out float L, out float free){
    int F = int(f + .5) * ${ROWS * 2}; vec4 a = texelFetch(tF, ivec2(at.x, F + at.y), 0); q = texelFetch(tF, ivec2(at.x, F + ${ROWS} + at.y), 0); vec3 p = a.xyz; int part = int(a.w + .5); L = .1; free = 0.;
    if (part == 0) { L = q.w; float s = q.w; p.x += sin(uT * 1.4 + p.y * 1.3) * .2 * s; p.z += cos(uT * 1.1 + p.y * 1.7) * .24 * s; p *= 1. + .018 * sin(uT * 2.2); }
    else if (part < 7) {
      int pr = (part - 1) / 2, j = set * 9 + pr * 3; float side = part - 1 - pr * 2 == 1 ? 1. : -1., u = q.x; L = .05 + .75 * q.w;
      vec3 S = uJ[j], E = uJ[j + 1], K = uJ[j + 2], fl = uFl[pr], sw = uSw[pr]; float e = smoothstep(.18, .52, u), k = smoothstep(.55, .92, u);
      p.x *= side; p = K + turn(p - K, fl.z * k, sw.z * k); p = E + turn(p - E, fl.y * e, sw.y * e); p -= S; p.yz = rot(p.yz, uTw[pr] * (.4 + u)); p = S + turn(p, fl.x, sw.x);
      p.y += sin(uT * 5. + u * 14.) * .045 * q.w; p.x *= side; } // and the wind runs through the feathers
    else if (part == 7) { p.y -= q.w; p.xy = rot(p.xy, uT * .24 * q.x); p.y += q.w; }
    else if (part < 11) { // rings, one inside the other, each about an axis of its own
      float k = float(part - 8), w = uSpin * (1. - .28 * k) * (part == 9 ? -1. : 1.); L = .06 + .6 * q.x; p.xy = rot(p.xy, w * .8 + k); p.xy *= 1. + q.x * .06 * sin(uT * 9. + sd.x * 40.);
      p.yz = rot(p.yz, 1.2 + k * 1.05 + w * (part == 9 ? .55 : .38)); p.xz = rot(p.xz, w * (part == 10 ? -.7 : .5) + k * 1.3); }
    else if (part == 11) { p.xy = rot(p.xy, -uT * .12); p.xy *= .92 + .12 * sin(uT * 2.2 + floor(atan(a.y, a.x) * 6.) * 1.7); L = .1 + .3 * q.x; }
    else if (part == 12) { float R = a.x, w = sd.x * 6.2832 + uT * 5.5 / (1. + R * .45) * (q.x < .5 ? 1. : -1.); p = vec3(cos(w) * R, a.z + .3 * sin(w * 3. + uT), sin(w) * R); p.xy = rot(p.xy, a.y); p.xz = rot(p.xz, q.w); L = .7; free = 1.; }
    else if (part == 13) { float b = q.x * ${(PATH - 2).toFixed(1)}; int i = int(b); float t = b - float(i); vec3 p0 = uPath[max(0, i - 1)], p1 = uPath[i], p2 = uPath[i + 1], p3 = uPath[min(${PATH - 1}, i + 2)];
      vec3 c = .5 * (2. * p1 + (p2 - p0) * t + (2. * p0 - 5. * p1 + 4. * p2 - p3) * t * t + (3. * p1 - p0 - 3. * p2 + p3) * t * t * t), d = normalize(p1 - p2 + vec3(1e-4, 0., 0.)), s = normalize(cross(d, vec3(.02, 1., .01))), v = cross(s, d);
      vec2 o = rot(a.xy, -uT * 7.) * (1. + .22 * sin(b * 1.3 - uT * 8.)); p = c + s * o.x + v * o.y; L = q.w * .5; free = 2.; }
    else { float c = uCurl * q.x; p.z -= q.w; p.yz = rot(p.yz, c * .8); p.z += q.w; p.y -= uCurl * q.x * q.x * .8; }
    return p; }
  // What it is on the way from one stage to the next. k: which.
  vec3 between(int k, vec4 h){
    float a = h.y * 6.2832, c = h.z * 2. - 1.; vec3 d = vec3(cos(a) * sqrt(1. - c * c), c, sin(a) * sqrt(1. - c * c));
    if (k == 1) return d * (.5 + 7. * pow(h.w, 7.));                                                                                                                    // a star
    if (k == 2) { float r = .3 + 6.8 * sqrt(h.x), w = r * .95 + floor(h.y * 3.) * 2.0944 + (h.z - .5) * .8 - uT * 7. / (1. + r * .5); vec3 p = vec3(cos(w) * r, (h.w - .5) * 1.4 * exp(-r * .35), sin(w) * r); p.yz = rot(p.yz, .5); return p; } // a galaxy
    if (k == 3) { float y = (h.x - .5) * 17., w = y * 1.05 + uT * 6. + floor(h.y * 3.) * 2.0944 + (h.z - .5) * .4; return vec3(cos(w), 0., sin(w)) * (1.3 + .5 * sin(y * .8 - uT * 3.)) + vec3(0., y, 0.); }                    // three strands, wound
    if (k == 4) { float y = (h.x - .5) * 21., j = sin(y * 1.7) * .5 + sin(y * 4.1) * .22; return vec3(j + (h.y - .5) * .5 * (1. - abs(h.x - .5) * 2.), y, 0.) + d * .06; }                                                      // a crack in the sky
    return d * .55 * h.x; }                                                                                                                                              // nothing but heat
  // Everything put together, in metres round where it is.
  vec3 target(ivec2 at, vec4 sd, out vec4 q, out float L, out float way){
    float k = clamp(uMorph * 1.5 - sd.x * .5, 0., 1.), fr; vec3 p; way = k > 0. && k < 1. ? 4. * k * (1. - k) : 0.;
    if (uMid > .5 && k > .12 && k < .62) { pose(uB, 1, at, sd, q, L, fr); q.yz = vec2(.9, .15 + .55 * sd.y); L = .35; return between(int(uMid + .5), sd); }
    bool b = uMid > .5 ? k >= .62 : k > .0 || uMorph >= 1.;
    if (b) p = pose(uB, 1, at, sd, q, L, fr) * (1.); else p = pose(uA, 0, at, sd, q, L, fr);
    if (fr > 1.5) return p; p *= b ? uSize.y : uSize.x; return fr > .5 ? p : uRot * p; }`;

  // ---- How it gets there ---------------------------------------------------------------------------------------
  const FLOW = 'vec3 flow(vec3 p, float t){ return vec3(sin(p.y * 1.1 + t) + cos(p.z * .9 - t * .7) + .6 * sin(p.z * 2.7 + t * 1.9), sin(p.z * 1.2 + t * .8) + cos(p.x * .8 + t * .9) + .6 * sin(p.x * 2.4 - t * 1.6), sin(p.x * 1. - t * .9) + cos(p.y * 1.3 + t * .6) + .6 * sin(p.y * 2.9 + t * 1.7)); }';
  // Some get away for a while: how far through that they are, or below 0.
  const AWAY = 'float away(vec4 h, float t){ if (h.w < .9) return -1.; float c = fract(t / (2.2 + 3.5 * h.y) + h.z); return c < .55 ? -1. : (c - .55) / .45; }';
  const STEP = `
  precision highp float; precision highp int;
  layout(location = 0) out vec4 oP; layout(location = 1) out vec4 oV; layout(location = 2) out vec4 oQ;
  uniform highp sampler2D tP, tV; uniform float uDt, uReset, uLoose, uPull, uWeak; uniform vec3 uMove, uKick; uniform vec4 uHit[4], uBang; ${POSE} ${FLOW} ${AWAY}
  void main(){ ivec2 at = ivec2(gl_FragCoord.xy); int id = at.y * ${W} + at.x; vec4 sd = rnd4(id), q; float L, way; vec3 T = target(at, sd, q, L, way);
    vec3 p = texelFetch(tP, at, 0).xyz, v = texelFetch(tV, at, 0).xyz; float heat = texelFetch(tP, at, 0).w; oQ = vec4(q.y, q.z, way, length(T));
    if (uReset > .5) { oP = vec4(T * uReset + (uReset > 1.5 ? (sd.xyz - .5) * 50. : vec3(0.)), 0.); oV = vec4(0.); return; }
    // The body went on; what hangs loose is left behind.
    p -= uMove * mix(.03, .5, L * L);
    float aw = away(sd, uT), was = away(sd, uT - uDt);
    if (aw >= 0. && uLoose < .5) { if (was < 0.) v += normalize(p + (sd.xyz - .5) * 2.) * (1.2 + 4. * sd.x) + uKick * .4; v += (flow(p * .5, uT) * 3.2 + vec3(0., .8, 0.) - v * .9) * uDt; p += v * uDt; oP = vec4(p, max(heat - uDt, 0.)); oV = vec4(v, aw); return; }
    if (was >= 0. && uLoose < .5) { p = T; v = vec3(0.); }
    float k = mix(190., 26., sqrt(L)) * (1. - .72 * way) * (1. - .45 * uWild) * (1. - .35 * uWeak) * (1. - uLoose), c = 2. * sqrt(k) * mix(.85, .42, L);
    if (uPull > .01) { k = mix(k, 3. + 40. * (1. - uPull) * sd.y, uPull); c = mix(c, 1.1, uPull); v += vec3(-p.z, 0., p.x) * uPull * 2.2 * uDt; }
    if (uLoose > .5) c = 1.15;
    vec3 f = flow(p * .55, uT * 1.3) * (.8 + 5. * L * L + 34. * way + 26. * uWild + 12. * uWeak + 5. * uLoose);
    f += vec3(-p.z, .0, p.x) * way * 5.; if (uLoose > .5) f.y -= 2.4;
    for (int i = 0; i < 4; i++) { vec4 h = uHit[i]; if (h.w <= 0.) continue; vec3 d = p - h.xyz; float l = length(d); float g = exp(-l * l * 1.1) * h.w; v += (d / (l + .15) + (sd.xyz - .5) * 1.2) * g; heat += g * .12; }
    if (uBang.w != 0.) { vec3 d = p - uBang.xyz; float l = length(d) + .2; v += normalize(d / l + (sd.xyz - .5) * .9) * uBang.w * (.35 + .9 * sd.w); heat += .8; }
    v = (v + (f + k * (T - p)) * uDt) / (1. + c * uDt + k * uDt * uDt); p += v * uDt;
    oP = vec4(p, clamp(heat - uDt * 1.6, 0., 2.)); oV = vec4(v, -1.); }`;

  // ---- What it looks like: streaks along the way they go, and a mist of big soft ones inside ----------------------
  const LOOK = (direct, mist) => `
  precision highp int; ${direct ? '' : 'uniform highp sampler2D tP, tV, tQ;'} uniform vec3 uAt, uGo; uniform float uScale, uShow, uHot, uWeak, uGone, uFat, uDay; varying vec4 vC; varying vec2 vU; ${POSE} ${AWAY} ${GOLD}
  void main(){ int id = gl_InstanceID; ivec2 at = ivec2(id % ${W}, id / ${W}); vec4 sd = rnd4(id), q; float L, way, aw = -1., far;
    ${direct ? 'vec3 p = target(at, sd, q, L, way), v = uGo * .6; far = length(p); float heat = 0.;' : 'vec4 K = texelFetch(tQ, at, 0); q.yz = K.xy; way = K.z; far = K.w; vec4 P = texelFetch(tP, at, 0), Q = texelFetch(tV, at, 0); vec3 p = P.xyz, v = Q.xyz + uGo * .25; float heat = P.w; aw = Q.w;'}
    float sp = length(v), pulse = pow(.5 + .5 * sin(far * 1.5 - uT * 5. + sd.y), 8.), tw = .72 + .28 * sin(uT * (3. + 6. * sd.y) + sd.x * 60.);
    float deep = clamp(dot(normalize(cameraPosition - uAt), p) * .22, -1., 1.);
    float B = q.y * tw * (1. + .7 * pulse) * (1. + .4 * uHot + heat) * (1. + .3 * deep) + .15 * uHot + .3 * way, H = clamp(q.z + .12 - .28 * uHot - .3 * heat - .22 * pulse - min(.16, sp * .008) + .2 * uWeak - .24 * deep + .03 * far, 0., 1.), A = min(1., .22 + .5 * B);
    if (aw >= 0.) A *= 1. - aw;
    A *= smoothstep(.9, 6.5, -(viewMatrix * vec4(p + uAt, 1.)).z); A *= uShow * exp(-uGone * (.35 + 1.1 * sd.x));
    vec4 c = viewMatrix * vec4(p + uAt, 1.); float z = max(.3, -c.z);
    ${mist ? 'float r = (.34 + .5 * sd.z) * uFat; A *= .06 * min(1.6, B); H = .3 + .6 * q.z; vec2 d = vec2(1., 0.); float l = 0.; r = min(r, 90. * z / uScale);' : `float r = (.024 + .03 * sd.z * sd.z + .012 * min(2., B)) * uFat, px = r * uScale / z; if (px < 1.05) { r *= 1.05 / px; A *= pow(px / 1.05, .55); }
    vec3 w = mat3(viewMatrix) * v; vec2 d = w.xy + c.xy / z * w.z; float l = length(d); d = l > 1e-3 ? d / l : vec2(1., 0.); l = min(l * .05, 1.1); A *= mix(1., inversesqrt(1. + l * .5 / r), .8);`}
    c.xy += d * position.x * (r + l * .5) + vec2(-d.y, d.x) * position.y * r; vU = position.xy; vC = vec4(gold(H) * min(1.5, .5 + .4 * B), A);
    gl_Position = A < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * c; }`;

  class Body {
    // renderer: does the moving; without one (or on a card that cannot) every grain sits where it wants to be.
    constructor(THREE, shared, renderer, count, bird) {
      const S = RH.tune.keep('spirit-shapes', () => shapes(THREE)), V = () => new THREE.Vector3(), arr = (n) => ({ value: Array.from({ length: n }, V) }), v = (x) => ({ value: x });
      this.J = S.J; this.n = count; this.fresh = 1;
      const P = (this.P = { tF: v(S.tex), uA: v(0), uB: v(1), uMorph: v(1), uMid: v(0), uT: v(0), uSpin: v(0), uCurl: v(0), uWild: v(0), uSize: v(new THREE.Vector2(1, 1)), uRot: v(new THREE.Matrix3()), uJ: arr(18), uFl: arr(3), uSw: arr(3), uTw: v(V()), uPath: arr(PATH) });
      const D = (this.D = Object.assign({ uAt: v(V()), uGo: v(V()), uShow: v(0), uHot: v(0), uWeak: v(0), uGone: v(0), uFat: v(count < 30000 ? 1.45 : 1) }, P, shared));
      const ext = renderer && renderer.extensions, can = renderer && renderer.capabilities.isWebGL2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float')) && !bird;
      if (can) {
        const type = ext.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
        this.rt = [0, 1].map(() => { const t = new THREE.WebGLMultipleRenderTargets(W, ROWS, 3, { type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }); return t; });
        this.S = Object.assign({ tP: v(null), tV: v(null), uDt: v(0), uReset: v(0), uLoose: v(0), uPull: v(0), uWeak: v(0), uMove: v(V()), uKick: v(V()), uHit: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uBang: v(new THREE.Vector4()) }, P);
        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.S, vertexShader: 'in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: STEP, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
        this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad); this.scene.matrixWorldAutoUpdate = false; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        D.tP = v(this.rt[0].texture[0]); D.tV = v(this.rt[0].texture[1]); D.tQ = v(this.rt[0].texture[2]);
      }
      this.hits = 0; this.g = new THREE.Group();
      const quad = (n) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; return g; };
      const mesh = (n, mist) => { const m = new THREE.Mesh(quad(n), new THREE.ShaderMaterial(Object.assign({ uniforms: D, vertexShader: LOOK(!can, mist), fragmentShader: mist
        ? `varying vec4 vC; varying vec2 vU; uniform float uDay; void main(){ float d = dot(vU, vU); if (d > 1.) discard; float A = vC.a * (1. - d) * (1. - d); gl_FragColor = vec4(vC.rgb, 1.);${OUT}`
        : `varying vec4 vC; varying vec2 vU; uniform float uDay; void main(){ float d = dot(vU, vU); if (d > 1.) discard; float A = vC.a * smoothstep(1., .15, d); gl_FragColor = vec4(vC.rgb * (1. + .35 * smoothstep(.4, 0., d)), 1.);${OUT}` }, blend(THREE)))); m.frustumCulled = false; m.renderOrder = mist ? 6 : 7; this.g.add(m); return m; };
      this.mist = mesh(Math.round(count * 0.045), true); this.grains = mesh(count, false);
    }
    // The two shapes it is between. The shoulders, elbows and wrists go with them.
    forms(a, b, morph, mid, sa, sb) {
      const P = this.P; P.uA.value = a; P.uB.value = b; P.uMorph.value = morph; P.uMid.value = mid; P.uSize.value.set(sa, sb);
      [a, b].forEach((f, s) => this.J[f].forEach((w, p) => { if (w) for (let j = 0; j < 3; j++) P.uJ.value[s * 9 + p * 3 + j].fromArray(w[j]); }));
    }
    // A wing: how high its three joints are (radians, up), how far they are swept back, and how it is turned into the wind.
    wing(pair, flap, sweep, twist) { this.P.uFl.value[pair].fromArray(flap); this.P.uSw.value[pair].fromArray(sweep); this.P.uTw.value.setComponent(pair, twist); }
    // Where the tip of a wing is (metres round the middle of it).
    tip(form, pair, side, size, out) {
      const J = this.J[form][pair]; if (!J) return null;
      const f = this.P.uFl.value[pair], w = this.P.uSw.value[pair], turn = (o, c, a, b) => { let x = o[0] - c[0], y = o[1] - c[1], z = o[2] - c[2]; const s = Math.sin(a), k = Math.cos(a), X = k * x - s * y; y = s * x + k * y; const S = Math.sin(-b), K = Math.cos(b); x = K * X - S * z; z = S * X + K * z; return [c[0] + x, c[1] + y, c[2] + z]; };
      let p = turn(J[3], J[2], f.z, w.z); p = turn(p, J[1], f.y, w.y); p = turn(p, J[0], f.x, w.x);
      return out.set(p[0] * side * size, p[1] * size, p[2] * size).applyMatrix3(this.P.uRot.value);
    }
    // A blow at (x, y, z), metres round the middle.
    hit(x, y, z, k) { if (this.S) this.S.uHit.value[this.hits++ % 4].set(x, y, z, k); }
    bang(x, y, z, k) { if (this.S) this.S.uBang.value.set(x, y, z, k); }
    // One step of the clock. move: how far the body has gone since the last.
    step(renderer, dt, move) {
      if (!this.rt || dt <= 0) return;
      const S = this.S, n = dt > 0.024 ? 2 : 1, was = renderer.getRenderTarget(), clear = renderer.autoClear;
      renderer.autoClear = false;
      S.uReset.value = this.fresh; this.fresh = 0;
      for (let i = 0; i < n; i++) {
        const [a, b] = this.rt; S.uDt.value = Math.min(0.034, dt) / n; S.uMove.value.copy(move).divideScalar(n); S.tP.value = a.texture[0]; S.tV.value = a.texture[1];
        renderer.setRenderTarget(b); renderer.render(this.scene, this.cam); this.rt = [b, a]; S.uReset.value = 0; for (const h of S.uHit.value) h.w = 0; S.uBang.value.w = 0;
      }
      this.D.tP.value = this.rt[0].texture[0]; this.D.tV.value = this.rt[0].texture[1]; this.D.tQ.value = this.rt[0].texture[2];
      renderer.setRenderTarget(was); renderer.autoClear = clear;
    }
    dispose() { if (this.rt) for (const t of this.rt) t.dispose(); if (this.quad) { this.quad.geometry.dispose(); this.quad.material.dispose(); } }
  }

  // ---- Ribbons: ropes that hang from it and trail, drawn as bands of threads ---------------------------------------
  class Ribbons {
    constructor(THREE, shared, n, nodes) {
      this.n = n; this.k = nodes; this.p = new Float32Array(n * nodes * 3); this.v = new Float32Array(n * nodes * 3); this.a = new Float32Array(n); this.set = new Uint8Array(n);
      const V = n * nodes * 2, g = new THREE.BufferGeometry(), idx = [], at = (k, s) => { const t = new THREE.BufferAttribute(new Float32Array(V * s), s); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; };
      this.P = at('position', 3); this.T = at('dir', 3); this.Q = at('q', 4); this.I = at('w', 2);
      for (let r = 0; r < n; r++) for (let i = 0; i < nodes - 1; i++) { const o = (r * nodes + i) * 2; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
      g.setIndex(idx); this.U = Object.assign({ uT: { value: 0 } }, shared);
      this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ uniforms: this.U, side: THREE.DoubleSide,
        vertexShader: `attribute vec3 dir; attribute vec4 q; attribute vec2 w; varying vec4 vQ; varying float vW; uniform float uScale; void main(){ vec4 c = viewMatrix * vec4(position, 1.); vec3 d = mat3(viewMatrix) * dir; vec2 n = vec2(-d.y, d.x) - vec2(-c.y, c.x) / max(.3, -c.z) * d.z * -1.; n = normalize(n + 1e-5); c.xy += n * q.y * max(w.x, 1.2 * -c.z / uScale); vQ = q; vW = w.y * smoothstep(.8, 5., -c.z); gl_Position = projectionMatrix * c; }`,
        fragmentShader: `varying vec4 vQ; varying float vW; uniform float uT, uDay; ${GOLD} void main(){ float t = vQ.x, x = vQ.y, A = 0.; for (int i = 0; i < 4; i++) { float f = float(i), y = .72 * sin(t * (5. + f * 2.3) - uT * (2.4 + f * .5) + f * 2.1 + vQ.w * 6.); float th = .045 + .05 * t; A += smoothstep(th * 2.6, th * .3, abs(x - y)) * (.65 + .5 * sin(t * 40. - uT * 13. + f * 2.)); }
          A = (A * .8 + .14 * (1. - x * x)) * smoothstep(1., .55, t) * smoothstep(0., .03, t) * vW; if (A < .004) discard; A = min(A, 1.2); gl_FragColor = vec4(gold(clamp(vQ.z + .75 * t - .25 * A, 0., 1.)) * (1. + .4 * A), 1.);${OUT}` }, blend(THREE))));
      this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
    }
    // Every frame. ends: what they hang from, [{ x, y, z, len, w, hue, a, dx, dy, dz: which way it leaves }] in metres.
    update(ends, t, dt, vx, vy, vz) {
      const K = this.k, P = this.p, V = this.v; this.U.uT.value = t; dt = Math.min(dt, 0.034);
      for (let r = 0; r < this.n; r++) {
        const e = ends[r], o = r * K * 3; this.a[r] += ((e ? e.a : 0) - this.a[r]) * (1 - Math.exp(-dt * 3)); if (this.a[r] < 0.01 && !e) { this.set[r] = 0; continue; }
        if (e) {
          const seg = e.len / (K - 1), far = Math.hypot(P[o] - e.x, P[o + 1] - e.y, P[o + 2] - e.z);
          if (!this.set[r] || far > 14) { this.set[r] = 1; for (let i = 0; i < K; i++) { P[o + i * 3] = e.x + e.dx * seg * i; P[o + i * 3 + 1] = e.y + e.dy * seg * i; P[o + i * 3 + 2] = e.z + e.dz * seg * i; V[o + i * 3] = V[o + i * 3 + 1] = V[o + i * 3 + 2] = 0; } }
          const q = 1 - Math.exp(-dt * 16); P[o] += (e.x - P[o]) * q; P[o + 1] += (e.y - P[o + 1]) * q; P[o + 2] += (e.z - P[o + 2]) * q;
          const drag = Math.exp(-dt * 2.4);
          for (let i = 1; i < K; i++) {
            const j = o + i * 3, x = P[j], y = P[j + 1], z = P[j + 2], u = i / K, w = 2.5 + 6.5 * u, a = t * 1.1 + r * 1.7;
            // The wind, what the body drags along, and a pull the way it leaves.
            const fx = (Math.sin(y * 0.6 + a) + 0.7 * Math.sin(z * 1.1 - a * 1.3)) * w + e.dx * (11 - 6 * u) + vx * 0.5 * (1 - u), fy = (Math.sin(z * 0.6 + a * 0.8) + 0.7 * Math.sin(x * 1 + a * 1.2)) * w * 0.7 + e.dy * (11 - 6 * u) - 0.8 + vy * 0.5 * (1 - u), fz = (Math.sin(x * 0.6 + a * 1.1) + 0.7 * Math.sin(y * 1.1 - a)) * w + e.dz * (11 - 6 * u) + vz * 0.5 * (1 - u);
            V[j] = (V[j] + fx * dt) * drag; V[j + 1] = (V[j + 1] + fy * dt) * drag; V[j + 2] = (V[j + 2] + fz * dt) * drag;
            let X = x + V[j] * dt, Y = y + V[j + 1] * dt, Z = z + V[j + 2] * dt; let dx = X - P[j - 3], dy = Y - P[j - 2], dz = Z - P[j - 1], l = Math.hypot(dx, dy, dz) || 1;
            // It bends, it does not fold: a piece that turns too sharply from the one before is pushed straight.
            const ax = i > 1 ? (P[j - 3] - P[j - 6]) / seg : e.dx, ay = i > 1 ? (P[j - 2] - P[j - 5]) / seg : e.dy, az = i > 1 ? (P[j - 1] - P[j - 4]) / seg : e.dz, on = (dx * ax + dy * ay + dz * az) / l;
            if (on < 0.9) { const k = l * Math.min(1.6, (0.9 - on) * 1.5 + 0.1); dx += ax * k; dy += ay * k; dz += az * k; l = Math.hypot(dx, dy, dz) || 1; }
            const s = seg / l; X = P[j - 3] + dx * s; Y = P[j - 2] + dy * s; Z = P[j - 1] + dz * s;
            if (dt > 0) { V[j] = (X - x) / dt * 0.6 + V[j] * 0.4; V[j + 1] = (Y - y) / dt * 0.6 + V[j + 1] * 0.4; V[j + 2] = (Z - z) / dt * 0.6 + V[j + 2] * 0.4; const m = Math.hypot(V[j], V[j + 1], V[j + 2]); if (m > 40) { V[j] *= 40 / m; V[j + 1] *= 40 / m; V[j + 2] *= 40 / m; } }
            P[j] = X; P[j + 1] = Y; P[j + 2] = Z;
          }
          this.w = this.w || []; this.w[r] = [e.w, e.hue];
        }
      }
      let live = false; const A = this.P.array, D = this.T.array, Q = this.Q.array, I = this.I.array;
      for (let r = 0; r < this.n; r++) for (let i = 0; i < K; i++) {
        const o = (r * K + i) * 3, a = i ? o - 3 : o, b = i < K - 1 ? o + 3 : o, l = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]) || 1, w = (this.w && this.w[r]) || [0.2, 0.1], u = i / (K - 1); if (this.a[r] > 0.01) live = true;
        for (let s = 0; s < 2; s++) { const j = (r * K + i) * 2 + s; A[j * 3] = P[o]; A[j * 3 + 1] = P[o + 1]; A[j * 3 + 2] = P[o + 2]; D[j * 3] = (P[b] - P[a]) / l; D[j * 3 + 1] = (P[b + 1] - P[a + 1]) / l; D[j * 3 + 2] = (P[b + 2] - P[a + 2]) / l; Q[j * 4] = u; Q[j * 4 + 1] = s ? 1 : -1; Q[j * 4 + 2] = w[1]; Q[j * 4 + 3] = r * 0.37; I[j * 2] = w[0] * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.12 + u))); I[j * 2 + 1] = this.a[r]; }
      }
      this.mesh.visible = live; if (live) for (const k of [this.P, this.T, this.Q, this.I]) k.needsUpdate = true;
    }
  }

  // ---- Rivers: grains that run along a bent line from one place to another, wound round it like a rope --------------
  class Rivers {
    constructor(THREE, shared, lines, each) {
      this.n = lines; this.each = each; const g = new THREE.InstancedBufferGeometry(), at = [], idx = []; for (let i = 0; i < 6; i++) { at.push(1 - i * 0.4, -1, 0, 1 - i * 0.4, 1, 0); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); g.instanceCount = 0; this.geo = g;
      const v4 = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
      this.U = Object.assign({ uT: { value: 0 }, uC: v4(lines * 4) }, shared);
      this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ uniforms: this.U,
        // uC: four corners of the line; their w: how much, how wide, how fast, how hot.
        vertexShader: `precision highp int; uniform vec4 uC[${lines * 4}]; uniform float uT, uScale; varying vec4 vC; varying vec2 vU; ${GOLD}
          float h(float n){ return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
          vec3 line(vec3 a, vec3 b, vec3 c, vec3 d, float t){ float u = 1. - t; return a * u * u * u + b * 3. * u * u * t + c * 3. * u * t * t + d * t * t * t; }
          vec3 at(int j, float t, float s, float w){ vec3 a = uC[j].xyz, b = uC[j + 1].xyz, c = uC[j + 2].xyz, d = uC[j + 3].xyz, p = line(a, b, c, d, t), k = normalize(line(a, b, c, d, t + .01) - p + 1e-5), x = normalize(cross(k, vec3(.13, 1., .07))), y = cross(x, k); float strand = floor(s * 5.), g = strand * 1.2566 + t * 13. - uT * 1.6, r = w * (.2 + .9 * sin(3.1416 * clamp(t * 1.02, 0., 1.))) * (s * 5. - strand < .7 ? 1. : h(s * 91.)); return p + (x * cos(g) + y * sin(g)) * r + vec3(h(s * 13.) - .5, h(s * 17.) - .5, h(s * 19.) - .5) * .18; }
          void main(){ int id = gl_InstanceID, j = (id / ${each}) * 4; float n = float(id % ${each}) + float(j) * 77., s = h(n), amount = uC[j].w; if (amount < .01 || h(n + 5.) > amount) { gl_Position = vec4(2., 2., 2., 1.); return; }
            float L = distance(uC[j].xyz, uC[j + 3].xyz) + 1., v = uC[j + 2].w * (.7 + .6 * h(n + 9.)) / L, t = fract(h(n + 3.) + uT * v), w = uC[j + 1].w; float len = min(.16, (1.8 + 3.4 * h(n + 15.)) / L), k = t - len * (.5 - .5 * position.x); vec3 p = at(j, k, s, w), q = at(j, k - .004, s, w);
            vec4 c = viewMatrix * vec4(p, 1.), e = viewMatrix * vec4(q, 1.); float z = max(.3, -c.z); vec2 d = c.xy / z - e.xy / max(.3, -e.z); d = normalize(d + 1e-7); float r = .018 + .03 * h(n + 7.) * h(n + 7.), px = r * uScale / z, A = smoothstep(0., .08, t) * smoothstep(1., mix(.93, .62, step(30., L)), t) * step(0., k) * smoothstep(2., 8., z); if (px < 1.) { r /= px; A *= pow(px, .6); }
            c.xy += vec2(-d.y, d.x) * position.y * r; vU = position.xy; float B = .8 + .8 * h(n + 11.); vC = vec4(gold(clamp(uC[j + 3].w + .5 * h(n + 13.) - .1, 0., 1.)) * B, A * .62); gl_Position = projectionMatrix * c; }`,
        fragmentShader: `varying vec4 vC; varying vec2 vU; uniform float uDay; void main(){ float d = vU.y * vU.y + pow(abs(vU.x), 6.); if (d > 1.) discard; float A = vC.a * smoothstep(1., .1, d) * (.25 + .75 * smoothstep(-1., .9, vU.x)); gl_FragColor = vec4(vC.rgb * (1. + .5 * smoothstep(.4, 0., d)), 1.);${OUT}` }, blend(THREE))));
      this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.i = 0;
    }
    begin(t) { this.i = 0; this.U.uT.value = t; }
    // From a to b by way of two corners. o: { flow 0..1, wide, fast (m/s), hue }
    add(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, o) { if (this.i >= this.n) return; const C = this.U.uC.value, j = this.i++ * 4; C[j].set(ax, ay, az, o.flow === undefined ? 1 : o.flow); C[j + 1].set(bx, by, bz, o.wide || 0.4); C[j + 2].set(cx, cy, cz, o.fast || 14); C[j + 3].set(dx, dy, dz, o.hue === undefined ? 0.2 : o.hue); }
    end() { this.geo.instanceCount = this.i * this.each; this.mesh.visible = this.i > 0; }
  }

  RH.spiritForm = { Body, Ribbons, Rivers, GOLD, OUT, blend, rng, PATH, N, shapes, HAND: 6, EYE: 7, SUN: 8, RIVER: 9, ROSE: 10 };
})(globalThis.RH = globalThis.RH || {});
