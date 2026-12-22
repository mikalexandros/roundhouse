// The night ferry and the film she stars in.
//
// RH.ferry.model(THREE, kit): an old coastal steam packet, modelled once and shown twice: scaled up on the sea
//   of the film, and lying on her nose in the stalls after she has come through the screen (src/tideview.js).
//   Metres, in the ship frame of src/tide.js: the origin is the foot of the stem, the bow points to -z, the hull
//   runs back to +z, y is up, +x is starboard. 11.5 long, 4.4 wide, 2.5 from keel to deck (2.95 at the bow).
// RH.ferry.Film: the picture on the cinema's big screen. A small second scene (sea, sky, ship) shot by a camera
//   that cuts and moves, printed onto old silver stock by a second pass. The edit is a pure function of the
//   film's clock, so everyone online sees the same frame.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  // Value noise that tiles over p cells.
  function makeNoise(seed) {
    const r = RH.rng(seed), v = new Float32Array(65536);
    for (let i = 0; i < v.length; i++) v[i] = r();
    const noise = (x, y, p) => {
      let xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      xi = ((xi % p) + p) % p; yi = ((yi % p) + p) % p;
      const x1 = ((xi + 1) % p) & 255, y1 = (((yi + 1) % p) & 255) << 8;
      xi &= 255; yi = (yi & 255) << 8;
      const a = v[yi + xi], b = v[yi + x1], c = v[y1 + xi], d = v[y1 + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    const fbm = (x, y, p, oct) => {
      let s = 0, amp = 0.5, tot = 0;
      for (let i = 0; i < oct; i++) { s += noise(x, y, p) * amp; tot += amp; x *= 2; y *= 2; p *= 2; amp *= 0.5; }
      return s / tot;
    };
    return { noise, fbm };
  }

  // ---------------------------------------------------------------------------------------------
  // Her lines. s runs 0 (stem) to 1 (stern); t runs 0 (keel) to 1 (deck edge) round one side.
  // ---------------------------------------------------------------------------------------------
  const LEN = 11.5, HALF = 2.14, WL = 1.0;   // WL: the waterline, above the keel
  const deckY = (s) => 2.5 + 0.45 * Math.pow(Math.max(0, 1 - s / 0.42), 2) + 0.2 * Math.pow(Math.max(0, (s - 0.7) / 0.3), 2);
  const entry = (s, len, e, q) => Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, 1 - s / len), e)), q);
  const round = (s) => { const q = clamp01((s - 0.82) / 0.18); return Math.sqrt(Math.max(0, 1 - q * q)); };
  // Half breadth at the deck, and at the turn of the bilge (finer at both ends: that is the flare and the run).
  const deckB = (s) => HALF * entry(s, 0.34, 2.2, 0.8) * round(s);
  const bilgeB = (s) => HALF * entry(s, 0.46, 1.7, 1.15) * round(s) * (1 - 0.78 * Math.pow(ease(0.6, 0.95, s), 1.3));
  const tailK = (s) => ease(0.8, 0.97, s);
  const keelY = (s) => 1.55 * tailK(s);
  const BILGE = 0.34, TB = 0.4;
  // A point on the starboard side.
  function hullPt(s, t) {
    const b = deckB(s), w = bilgeB(s), D = deckY(s), y0 = keelY(s), H = D - y0;
    let x, f;
    if (t < TB) {
      const a = (t / TB) * Math.PI / 2;
      x = w * Math.pow(Math.sin(a), 0.75);
      f = BILGE * (1 - Math.pow(Math.max(0, Math.cos(a)), 0.75));
    } else {
      const u = (t - TB) / (1 - TB);
      x = w + (b - w) * Math.pow(u, 1.8);
      f = BILGE + (1 - BILGE) * u;
    }
    const y = y0 + H * f, nose = Math.max(0, 1 - s / 0.12);
    let z = s * LEN;
    z -= 0.2 * Math.pow(y / 2.95, 1.5) * nose;                                 // the stem leans out a little
    z += 0.2 * Math.pow(Math.max(0, 1 - y / 0.6), 2) * nose;                   // and its foot is rounded
    z -= tailK(s) * 0.55 * (1 - f);                                            // the counter tucks in under the stern
    return [x, y, z];
  }
  const tAtY = (s, y) => {
    const f = (y - keelY(s)) / (deckY(s) - keelY(s));
    return TB + (1 - TB) * clamp01((f - BILGE) / (1 - BILGE));
  };
  // Outward normal at a point of the starboard side.
  function hullN(s, t) {
    const e = 0.004, a = hullPt(Math.max(0, s - e), t), b = hullPt(Math.min(1, s + e), t), c = hullPt(s, Math.max(0, t - e)), d = hullPt(s, Math.min(1, t + e));
    const A = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], U = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    const n = [U[1] * A[2] - U[2] * A[1], U[2] * A[0] - U[0] * A[2], U[0] * A[1] - U[1] * A[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  }

  // ---------------------------------------------------------------------------------------------
  // Paint: canvases, made once and kept (both ships use them).
  // ---------------------------------------------------------------------------------------------
  function pixels(c, fn) {
    const w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, w, h), d = im.data;
    const bc = canvas(w, h), bg = bc.getContext('2d'), bi = bg.createImageData(w, h), q = bi.data;
    const col = [0, 0, 0, 0.5];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      col[0] = d[i]; col[1] = d[i + 1]; col[2] = d[i + 2]; col[3] = 0.5;
      fn(x, y, col);
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
      q[i] = q[i + 1] = q[i + 2] = clamp01(col[3]) * 255; q[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    bg.putImageData(bi, 0, 0);
    return { map: c, bump: bc };
  }
  const mix3 = (c, r, g, b, t) => { c[0] += (r - c[0]) * t; c[1] += (g - c[1]) * t; c[2] += (b - c[2]) * t; };

  const HU = 12.1, HV = 3.2;                       // what the hull's texture spans, metres
  // The side of the hull: lapped strakes with staggered butts, black above the water, red oxide below, and
  // everything the sea has done to both since the yard last saw her.
  function paintHull() {
    const W = 2048, H = 512, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), nz = makeNoise(411), r = RH.rng(412);
    const X = (z) => ((z + 0.3) / HU) * W, Y = (y) => (1 - y / HV) * H;
    g.fillStyle = '#30353b'; g.fillRect(0, 0, W, H);
    // Plate by plate: no two took the paint alike.
    const rowH = 0.36;
    for (let j = 0, y = 0; y < HV; j++, y += rowH) {
      let z = -0.6 - (j % 2) * 0.7 - r() * 0.3;
      while (z < HU) {
        const len = 1.35 + r() * 0.5, v = r();
        g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.05 + v * 0.3})` : `rgba(120,130,140,${(v - 0.5) * 0.16})`;
        g.fillRect(X(z), Y(y + rowH), X(z + len) - X(z), Y(y) - Y(y + rowH));
        // The butt between two plates.
        g.fillStyle = 'rgba(6,7,9,.55)'; g.fillRect(X(z), Y(y + rowH), 1.6, Y(y) - Y(y + rowH));
        z += len;
      }
    }
    // Below the water: red lead, and a white line to load her by.
    g.fillStyle = 'rgba(104,44,32,.94)'; g.fillRect(0, Y(WL), W, H);
    g.fillStyle = 'rgba(206,200,184,.85)'; g.fillRect(0, Y(WL + 0.045), W, Y(WL) - Y(WL + 0.045));
    // Rust weeping from every fitting: scuppers, ports, laps, the hawse.
    const weep = (z, y, len, w, a) => {
      const lg = g.createLinearGradient(0, Y(y), 0, Y(y - len));
      lg.addColorStop(0, `rgba(134,66,30,${a})`); lg.addColorStop(0.35, `rgba(112,56,30,${a * 0.55})`); lg.addColorStop(1, 'rgba(96,52,32,0)');
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(X(z) - w, Y(y)); g.lineTo(X(z) + w, Y(y)); g.lineTo(X(z) + w * 0.35, Y(y - len)); g.lineTo(X(z) - w * 0.35, Y(y - len)); g.fill();
    };
    for (let i = 0; i < 90; i++) { const z = r() * LEN; weep(z, deckY(z / LEN) - 0.05 - r() * 0.3, 0.3 + r() * 1.1, 1 + r() * 3.5, 0.2 + r() * 0.45); }
    for (let i = 0; i < 13; i++) weep(1.75 + i * 0.62, 1.78, 0.35 + r() * 0.5, 2 + r() * 2, 0.5);
    weep(0.62, 2.35, 1.3, 9, 0.8); weep(0.66, 2.3, 1.2, 4, 0.7);
    // Salt: where the bow wave dries, thrown up in fans.
    for (let i = 0; i < 260; i++) {
      const z = Math.pow(r(), 1.7) * LEN, y = WL + Math.pow(r(), 2) * (z < 3 ? 1.2 : 0.5);
      g.fillStyle = `rgba(190,196,196,${0.02 + r() * 0.05})`;
      g.beginPath(); g.ellipse(X(z), Y(y), 8 + r() * 46, 3 + r() * 12, (r() - 0.5) * 0.5, 0, TAU); g.fill();
    }
    // Draught marks: ticks only (the one texture serves both sides), up the stem and the sternpost.
    g.fillStyle = 'rgba(214,208,190,.75)';
    for (const z of [0.32, 10.0]) for (let k = 0; k < 11; k++) g.fillRect(X(z), Y(0.5 + k * 0.12), k % 5 ? 7 : 13, 2);
    return pixels(c, (x, y, o) => {
      const my = (1 - y / H) * HV, mz = (x / W) * HU - 0.3;
      const n = nz.fbm(x / 26, y / 26, 256, 3), big = nz.fbm(x / 210 + 9, y / 120, 256, 3), fine = nz.noise(x * 0.9, y * 0.9, 65536);
      const k = 0.78 + n * 0.3 + (fine - 0.5) * 0.14;
      o[0] *= k; o[1] *= k; o[2] *= k;
      // Paint blown off in scabs, bright rust at the edge and brown inside.
      const scab = big * 0.55 + n * 0.45, th = my < WL ? 0.585 : 0.655;
      let b = 0.52 + (n - 0.5) * 0.1;
      if (scab > th) { const t = clamp01((scab - th) * 26); mix3(o, 92 + fine * 40, 48 + fine * 16, 28, t * 0.8); b -= 0.12 * t; }
      // Weed and barnacle just under the line.
      if (my < WL - 0.02) { const w = clamp01(1 - (WL - my) / 0.42) * clamp01((n - 0.42) * 5); mix3(o, 62, 68, 46, w * 0.75); if (fine > 0.86 && w > 0.2) { mix3(o, 170, 166, 150, 0.6); b = 0.85; } }
      // The laps: each strake stands proud of the one below, a dark line under its lip, rivets along it.
      const row = my / rowH, fy = row - Math.floor(row);
      b += fy * 0.12;
      if (fy < 0.05) { o[0] *= 0.62; o[1] *= 0.62; o[2] *= 0.62; b -= 0.2; }
      // Distance to the nearest rivet, in centimetres (one every 7 cm).
      const ry = (fy - 0.13) * rowH * 100, rq = mz * 14, rz = (rq - Math.floor(rq) - 0.5) * 100 / 14, rv = Math.hypot(ry, rz);
      if (rv < 1.5) { b += 0.34 * (1 - rv / 1.5); if (rv < 0.9) { o[0] *= 1.18; o[1] *= 1.18; o[2] *= 1.16; } }
      o[3] = b;
    });
  }
  // White paint gone to old ivory, streaked, chipped to the rust at the edges. Tiles over 2 m.
  function paintWhite() {
    const N = 512, c = canvas(N, N), g = c.getContext('2d', { willReadFrequently: true }), nz = makeNoise(421), r = RH.rng(422);
    g.fillStyle = '#cfc9b8'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 46; i++) {
      const x = r() * N, y = r() * N, len = 50 + r() * 190, w = 1 + r() * 5, a = 0.1 + r() * 0.24, c0 = i % 3 ? '118,92,62' : '132,70,36';
      for (const oy of [0, -N]) {
        const lg = g.createLinearGradient(0, y + oy, 0, y + oy + len);
        lg.addColorStop(0, `rgba(${c0},${a})`); lg.addColorStop(1, `rgba(${c0},0)`);
        g.fillStyle = lg; g.fillRect(x, y + oy, w, len);
      }
    }
    return pixels(c, (x, y, o) => {
      const n = nz.fbm(x / N * 6, y / N * 6, 6, 4), f = nz.noise(x * 0.75, y * 0.75, 384), k = 0.84 + n * 0.22 + (f - 0.5) * 0.06;
      o[0] *= k; o[1] *= k; o[2] *= k * 0.99;
      const chip = nz.fbm(x / N * 14 + 3, y / N * 14, 14, 3);
      o[3] = 0.6;
      if (chip > 0.7) { mix3(o, 108, 60, 36, clamp01((chip - 0.7) * 30) * 0.85); o[3] = 0.4; }
      const sx = (x % 256) / 256, sy = (y % 256) / 256;
      if (sx < 0.012 || sy < 0.012) { o[0] *= 0.8; o[1] *= 0.79; o[2] *= 0.77; o[3] = 0.35; }
    });
  }
  // Teak, scrubbed grey, pitch in the seams. Planks run fore and aft. Tiles over 1.2 m.
  function paintTeak() {
    const N = 512, c = canvas(N, N), nz = makeNoise(431), r = RH.rng(432), n = 10, tone = [];
    for (let i = 0; i < n; i++) tone.push(0.82 + r() * 0.34, r() * N);
    return pixels(c, (x, y, o) => {
      const q = (x / N) * n, i = Math.min(n - 1, Math.floor(q)), f = q - i;
      const gr = nz.fbm(x / N * 40, y / N * 3 + i, 40, 3), st = nz.fbm(x / N * 4, y / N * 4, 4, 3);
      const k = tone[i * 2] * (0.72 + gr * 0.5);
      o[0] = 146 * k; o[1] = 122 * k; o[2] = 94 * k; o[3] = 0.55 + gr * 0.15;
      if (st > 0.55) mix3(o, 58, 54, 48, clamp01((st - 0.55) * 4) * 0.6);
      const joint = Math.abs(((y - tone[i * 2 + 1] + N * 1.5) % N) - N / 2);
      if (f < 0.06 || f > 0.96 || joint < 1.6) { o[0] = 26; o[1] = 24; o[2] = 22; o[3] = 0.2; }
    });
  }
  // Varnished mahogany, sun-cracked. Tiles over 1 m.
  function paintWood() {
    const N = 256, c = canvas(N, N), nz = makeNoise(441);
    return pixels(c, (x, y, o) => {
      const gr = nz.fbm(x / N * 24, y / N * 2, 24, 3), n = nz.fbm(x / N * 4, y / N * 4, 4, 3), k = 0.6 + gr * 0.6 + n * 0.2;
      o[0] = 108 * k; o[1] = 58 * k; o[2] = 32 * k; o[3] = 0.5 + gr * 0.2;
      if (n > 0.64) mix3(o, 142, 128, 108, clamp01((n - 0.64) * 6) * 0.6);
    });
  }
  // Boat canvas: painted sailcloth, creased, mildewed. Tiles over 1 m.
  function paintCanvas() {
    const N = 256, c = canvas(N, N), nz = makeNoise(451);
    return pixels(c, (x, y, o) => {
      const n = nz.fbm(x / N * 5, y / N * 5, 5, 4), cr = Math.abs(nz.fbm(x / N * 3 + 7, y / N * 3, 3, 4) - 0.5), wv = ((x ^ y) & 1) ? 0.95 : 1.03;
      const k = (0.76 + n * 0.4) * wv;
      o[0] = 150 * k; o[1] = 144 * k; o[2] = 122 * k; o[3] = 0.4 + Math.min(0.4, cr * 5);
      if (n > 0.6) mix3(o, 70, 74, 58, clamp01((n - 0.6) * 5) * 0.55);
    });
  }
  // The funnel, wrapped once round: buff, a broad black top, a band of dull red between white lines, soot.
  function paintFunnel() {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), nz = makeNoise(461), r = RH.rng(462);
    g.fillStyle = '#b08a4e'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#17181a'; g.fillRect(0, 0, W, 128);
    g.fillStyle = '#c9c2ae'; g.fillRect(0, 158, W, 70);
    g.fillStyle = '#7c2620'; g.fillRect(0, 170, W, 46);
    for (let i = 0; i < 60; i++) {
      const x = r() * W, y = 90 + r() * 260, len = 60 + r() * 200, lg = g.createLinearGradient(0, y, 0, y + len), a = 0.12 + r() * 0.3;
      lg.addColorStop(0, `rgba(30,22,16,${a})`); lg.addColorStop(1, 'rgba(60,36,20,0)');
      g.fillStyle = lg; g.fillRect(x, y, 2 + r() * 9, len);
    }
    return pixels(c, (x, y, o) => {
      const n = nz.fbm(x / W * 8, y / H * 8, 8, 4), k = 0.76 + n * 0.42;
      o[0] *= k; o[1] *= k; o[2] *= k; o[3] = 0.5 + n * 0.1;
      if (n > 0.66) mix3(o, 104, 54, 30, clamp01((n - 0.66) * 12) * 0.7);
      const fx = (x % 128) / 128, fy = (y % 102) / 102;
      if (fx < 0.016 || fy < 0.02) { o[0] *= 0.7; o[1] *= 0.7; o[2] *= 0.7; o[3] = 0.3; }
      if (Math.abs(fy - 0.07) < 0.012 && x % 10 < 4) o[3] = 0.85;
    });
  }
  // Behind the saloon's glass: five panes side by side, all lit from inside. A lamp on a table by an empty chair;
  // a man in a hat with his back to us; curtains half drawn; an empty room; and the plain dim glow of the bridge.
  function paintPanes() {
    const P = 204, H = 256, c = canvas(1024, H), g = c.getContext('2d'), r = RH.rng(471);
    g.fillStyle = '#2a1c0e'; g.fillRect(0, 0, 1024, H);
    for (let i = 0; i < 5; i++) {
      g.save(); g.beginPath(); g.rect(i * P, 0, P, H); g.clip(); g.translate(i * P, 0);
      const dim = i === 4, lg = g.createLinearGradient(0, 0, 0, H);
      if (dim) { lg.addColorStop(0, '#2a1c0e'); lg.addColorStop(1, '#6a4418'); } else { lg.addColorStop(0, '#7a4a1c'); lg.addColorStop(0.45, '#d8913c'); lg.addColorStop(1, '#8a4c1a'); }
      g.fillStyle = lg; g.fillRect(0, 0, P, H);
      if (!dim) {
        // Panelled back wall, a picture rail.
        g.strokeStyle = 'rgba(70,32,10,.4)'; g.lineWidth = 3;
        for (let k = 0; k < 4; k++) g.strokeRect(10 + k * 50, 120, 38, 160);
        g.fillStyle = 'rgba(70,32,10,.45)'; g.fillRect(0, 100, P, 6);
        const lx = [66, 150, 104, 40][i], ly = [150, 84, 70, 60][i], glow = g.createRadialGradient(lx, ly, 2, lx, ly, 120);
        glow.addColorStop(0, 'rgba(255,240,196,1)'); glow.addColorStop(0.14, 'rgba(255,214,140,.85)'); glow.addColorStop(1, 'rgba(255,180,90,0)');
        g.fillStyle = glow; g.fillRect(0, 0, P, H);
        g.fillStyle = '#2a1408';
        if (i === 0) {
          g.beginPath(); g.moveTo(48, 152); g.lineTo(84, 152); g.lineTo(76, 126); g.lineTo(56, 126); g.fill(); g.fillRect(64, 152, 4, 40);
          g.fillRect(22, 192, 92, 7); g.fillRect(64, 196, 7, 60);
          g.beginPath(); g.moveTo(140, 256); g.lineTo(140, 150); g.quadraticCurveTo(162, 134, 184, 150); g.lineTo(184, 256); g.fill();
        } else if (i === 1) {
          // Head, hat, shoulders.
          g.beginPath(); g.ellipse(82, 118, 19, 25, 0, 0, TAU); g.fill();
          g.beginPath(); g.ellipse(82, 101, 36, 6, -0.05, 0, TAU); g.fill();
          g.beginPath(); g.moveTo(63, 100); g.quadraticCurveTo(62, 74, 82, 75); g.quadraticCurveTo(103, 74, 101, 99); g.fill();
          g.beginPath(); g.moveTo(26, 256); g.quadraticCurveTo(26, 168, 66, 152); g.lineTo(74, 136); g.lineTo(92, 136); g.lineTo(100, 152); g.quadraticCurveTo(140, 168, 140, 256); g.fill();
        } else if (i === 2) {
          for (const e of [0, 1]) {
            g.save(); if (e) { g.translate(P, 0); g.scale(-1, 1); }
            g.fillStyle = '#5a1e14'; g.beginPath(); g.moveTo(0, 0); g.lineTo(84, 0); g.quadraticCurveTo(76, 130, 30, 170); g.quadraticCurveTo(40, 210, 48, 256); g.lineTo(0, 256); g.fill();
            g.strokeStyle = 'rgba(24,6,4,.6)'; g.lineWidth = 4; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(8 + k * 15, 0); g.quadraticCurveTo(8 + k * 13, 110, 6 + k * 6, 168); g.stroke(); }
            g.restore();
          }
        } else {
          g.fillRect(104, 196, 80, 6); g.fillRect(112, 200, 6, 56); g.fillRect(172, 200, 6, 56);
          g.beginPath(); g.ellipse(144, 186, 9, 11, 0, 0, TAU); g.fill(); g.fillRect(141, 160, 5, 22);
        }
      }
      // Breath and salt on the glass.
      for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(20,14,10,${0.03 + r() * 0.08})`; g.beginPath(); g.ellipse(r() * P, H - Math.pow(r(), 2) * H, 6 + r() * 30, 3 + r() * 14, 0, 0, TAU); g.fill(); }
      const ed = g.createLinearGradient(0, H * 0.72, 0, H); ed.addColorStop(0, 'rgba(20,12,6,0)'); ed.addColorStop(1, 'rgba(20,12,6,.5)');
      g.fillStyle = ed; g.fillRect(0, 0, P, H);
      g.restore();
    }
    return { map: c };
  }
  // Lamp colours, three patches: white, port red, starboard green.
  function paintLamps() {
    const c = canvas(96, 32), g = c.getContext('2d');
    ['#fff2d4', '#ff3a22', '#4cf0a0'].forEach((k, i) => { g.fillStyle = k; g.fillRect(i * 32, 0, 32, 32); });
    return { map: c };
  }
  // Her name in cut-out letters, painted ivory, some of it gone. Upper half: the bow. Lower half: the stern.
  function paintName() {
    const c = canvas(1024, 256), g = c.getContext('2d'), r = RH.rng(481);
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#d6cdb2';
    const spaced = (s, x, y, size, gap) => {
      g.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
      const w = [...s].map((k) => g.measureText(k).width + gap), tot = w.reduce((a, b) => a + b, 0) - gap;
      let q = x - tot / 2;
      [...s].forEach((k, i) => { g.fillText(k, q, y); q += w[i]; });
    };
    spaced('NIGHT FERRY', 512, 66, 92, 13);
    spaced('NIGHT FERRY', 512, 172, 66, 12);
    spaced('MAJESTIC LINE', 512, 228, 34, 14);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`; g.beginPath(); g.ellipse(r() * 1024, r() * 256, 0.6 + Math.pow(r(), 4) * 9, 0.6 + r() * 3, r() * 3, 0, TAU); g.fill(); }
    return { map: c };
  }

  // ---------------------------------------------------------------------------------------------
  // The build: every part goes on one of a dozen piles by material, and each pile is welded into one mesh.
  // ---------------------------------------------------------------------------------------------
  // Piles whose texture is laid on by position (metres per repeat); the others bring their own uv.
  const TILE = { white: 2, teak: 1.2, wood: 1, canvas: 1 };
  let print = null;   // { art, geos, lamps }: made for the first ship, reused by the next

  function blueprint(THREE) {
    if (print) return print;
    const art = {
      hull: paintHull(), white: paintWhite(), teak: paintTeak(), wood: paintWood(), canvas: paintCanvas(),
      funnel: paintFunnel(), glass: paintPanes(), lamp: paintLamps(), name: paintName(),
    };
    const piles = new Map();
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const mat4 = new THREE.Matrix4(), local = new THREE.Matrix4(), obj = new THREE.Object3D(), UP = V(0, 1, 0);
    const add = (key, g, m) => {
      if (m) g.applyMatrix4(m);
      let l = piles.get(key);
      if (!l) piles.set(key, (l = []));
      l.push(g);
    };
    const put = (key, g, x, y, z, rx, ry, rz, sx, sy, sz) => {
      obj.position.set(x, y, z); obj.rotation.set(rx || 0, ry || 0, rz || 0); obj.scale.set(sx || 1, sy || 1, sz || 1);
      obj.updateMatrix();
      add(key, g, obj.matrix);
    };
    const box = (key, w, h, d, x, y, z, rx, ry, rz) => put(key, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
    const cyl = (key, r1, r2, h, n, x, y, z, rx, ry, rz) => put(key, new THREE.CylinderGeometry(r1, r2, h, n), x, y, z, rx, ry, rz);
    // A bar from a to b, r thick at a and r2 at b.
    const rod = (key, a, b, r, n, r2) => {
      const A = V(a[0], a[1], a[2]), B = V(b[0], b[1], b[2]), d = B.clone().sub(A), len = d.length();
      if (len < 1e-4) return;
      const g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, n, 1, n < 6);
      mat4.compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1));
      add(key, g, mat4);
    };
    const tube = (key, pts, r, seg, n, closed) => add(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])), !!closed), seg, r, n, !!closed));
    const mesh = (key, pos, uv, idx, nor) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
      add(key, g);
    };
    // A frame on a surface: z out along n, y up as near as may be, so x runs to the right for someone facing it.
    const frame = (p, n) => {
      const Z = V(n[0], n[1], n[2]).normalize(), X = new THREE.Vector3().crossVectors(UP, Z).normalize(), Y = new THREE.Vector3().crossVectors(Z, X);
      return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(p[0], p[1], p[2]);
    };
    const inFrame = (key, g, F, x, y, z, rx, ry, rz) => {
      obj.position.set(x, y, z); obj.rotation.set(rx || 0, ry || 0, rz || 0); obj.scale.set(1, 1, 1); obj.updateMatrix();
      add(key, g, local.multiplyMatrices(F, obj.matrix));
    };
    const side = (p, e) => [p[0] * e, p[1], p[2]];
    // The same skin seen from its other face.
    const inside = (g) => {
      const id = g.index.array, N = g.attributes.normal;
      for (let i = 0; i < id.length; i += 3) { const t = id[i + 1]; id[i + 1] = id[i + 2]; id[i + 2] = t; }
      for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
      return g;
    };
    const lampUv = (g, k) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (k + 0.5) / 3, 0.5); return g; };
    const lampAt = [];

    // ---- The shell -------------------------------------------------------------------------------
    const NS = 76, NT = 20, ss = [];
    for (let i = 0; i <= NS; i++) { const u = i / NS; ss.push(0.45 * u + 0.55 * (0.5 - 0.5 * Math.cos(Math.PI * u))); }
    for (const e of [1, -1]) {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= NS; i++) for (let j = 0; j <= NT; j++) {
        const p = hullPt(ss[i], j / NT);
        pos.push(p[0] * e, p[1], p[2]); uv.push((p[2] + 0.3) / HU, p[1] / HV);
      }
      for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) {
        const a = i * (NT + 1) + j, b = a + NT + 1, c = a + 1, d = b + 1;
        if (e > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
      mesh('hull', pos, uv, idx);
    }
    // Deck, cambered.
    {
      const pos = [], uv = [], idx = [], NX = 8;
      for (let i = 0; i <= NS; i++) for (let j = 0; j <= NX; j++) {
        const b = Math.max(0.001, deckB(ss[i]) - 0.01), q = (j / NX) * 2 - 1, z = hullPt(ss[i], 1)[2];
        pos.push(q * b, deckY(ss[i]) - 0.03 + 0.05 * (1 - q * q), z); uv.push(0, 0);
      }
      for (let i = 0; i < NS; i++) for (let j = 0; j < NX; j++) {
        const a = i * (NX + 1) + j, r = a + 1, b = a + NX + 1, d = b + 1;
        idx.push(a, b, r, r, b, d);
      }
      mesh('teak', pos, uv, idx);
    }
    const deckAt = (z) => deckY(clamp01(z / LEN)) + 0.02;
    // Stem bar and keel, the rubbing strake and the moulding at the sheer.
    {
      const st = [];
      for (let j = 0; j <= 14; j++) { const p = hullPt(0, Math.max(0.02, j / 14)); st.push([0, p[1], p[2] + 0.015]); }
      st.push([0, deckY(0) + 0.26, st[14][2] - 0.03]);
      tube('iron', st, 0.05, 30, 7);
      box('iron', 0.11, 0.09, 9.0, 0, 0.02, 4.8);
      for (const e of [1, -1]) {
        const a = [], b = [];
        for (let i = 0; i <= 44; i++) {
          const s = 0.012 + 0.918 * (i / 44), s2 = 0.012 + 0.988 * (i / 44), p = hullPt(s, tAtY(s, deckY(s) - 0.42)), q = hullPt(s2, 1);
          a.push(side(p, e)); b.push(side([q[0], q[1] - 0.02, q[2]], e));
        }
        tube('wood', a, 0.034, 88, 5);
        tube('iron', b, 0.022, 88, 5);
      }
    }
    // Bulwarks at the bow and round the stern, plated both sides, with a varnished cap, stanchions and freeing ports.
    const bulwark = (s0, s1, n, h, taper0, taper1) => {
      for (const e of [1, -1]) {
        const A = [], T = [], I = [], J = [];
        for (let i = 0; i <= n; i++) {
          const u = i / n, s = lerp(s0, s1, u), p = hullPt(s, 1), b = Math.max(0, p[0]);
          const k = h * (0.25 + 0.75 * (taper0 ? ease(0, 0.12, u) : 1) * (taper1 ? 1 - ease(0.88, 1, u) : 1)), out = Math.min(b, 0.035), inn = Math.max(0, b - 0.05);
          A.push([b, p[1] - 0.01, p[2]]); T.push([b + out, p[1] + k, p[2]]);
          I.push([inn, p[1] - 0.02, p[2]]); J.push([Math.max(0, b + out - 0.05), p[1] + k, p[2]]);
        }
        const strip = (lo, hi, out) => {
          const pos = [], uv = [], idx = [];
          for (let i = 0; i <= n; i++) { pos.push(lo[i][0] * e, lo[i][1], lo[i][2], hi[i][0] * e, hi[i][1], hi[i][2]); uv.push(0, 0, 0, 0); }
          for (let i = 0; i < n; i++) { const a = i * 2, c = a + 1, b = a + 2, d = a + 3; if ((e > 0) === out) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
          mesh('white', pos, uv, idx);
        };
        strip(A, T, true); strip(I, J, false);
        tube('wood', T.map((p) => side([Math.max(0, p[0] - 0.02), p[1] + 0.012, p[2]], e)), 0.034, n * 2, 6);
        for (let i = 3; i < n - 2; i += 4) {
          rod('white', side(J[i], e), side([Math.max(0, I[i][0] - 0.16), I[i][1] + 0.02, I[i][2]], e), 0.014, 4);
          const F = frame(side([(A[i + 1][0] + T[i + 1][0]) / 2 + 0.004, A[i + 1][1] + 0.075, A[i + 1][2]], e), [(T[i + 2][2] - T[i][2]) * e, 0, -(T[i + 2][0] - T[i][0])]);
          inFrame('iron', new THREE.BoxGeometry(0.2, 0.075, 0.012), F, 0, 0, 0);
          inFrame('white', new THREE.BoxGeometry(0.2, 0.012, 0.03), F, 0, 0.045, 0);
        }
      }
    };
    bulwark(0.0, 0.34, 34, 0.26, false, true);
    bulwark(0.8, 1.0, 26, 0.22, true, false);

    // Rails: posts and three bars along a path of deck-level points, the top one varnished.
    const rail = (pts, h, bars) => {
      pts.forEach((p, i) => {
        rod('white', p, [p[0], p[1] + h, p[2]], 0.013, 4);
        if (!i) return;
        const q = pts[i - 1];
        for (let k = 1; k <= bars; k++) { const y = (h * k) / bars; rod(k === bars ? 'wood' : 'white', [q[0], q[1] + y, q[2]], [p[0], p[1] + y, p[2]], k === bars ? 0.017 : 0.007, 4); }
      });
    };
    for (const e of [1, -1]) {
      const pts = [];
      for (let i = 0; i <= 15; i++) { const s = lerp(0.335, 0.815, i / 15), p = hullPt(s, 1); pts.push(side([p[0] - 0.05, p[1], p[2]], e)); }
      rail(pts, 0.32, 3);
    }

    // Portholes: a brass rim, a lit glass set back in it, an eyebrow over the top to shed the wet.
    const pane = (k, w, h) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (k + 0.02 + uv.getX(i) * 0.96) * 204 / 1024, uv.getY(i)); return g; };
    const port = (F, r) => {
      const g = new THREE.CircleGeometry(r, 14), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (3.3 + uv.getX(i) * 0.4) * 204 / 1024, 0.35 + uv.getY(i) * 0.3);
      inFrame('glass', g, F, 0, 0, 0.006);
      inFrame('brass', new THREE.TorusGeometry(r, r * 0.2, 6, 16), F, 0, 0, 0.01);
      inFrame('iron', new THREE.TorusGeometry(r * 1.45, r * 0.13, 4, 8, Math.PI * 0.8), F, 0, 0, 0.012, 0, 0, Math.PI * 0.1);
    };
    const onHull = (z, y, e) => { const s = z / LEN, t = tAtY(s, y); return frame(side(hullPt(s, t), e), side(hullN(s, t), e)); };
    for (const e of [1, -1]) {
      for (let i = 0; i < 13; i++) port(onHull(1.75 + i * 0.62, 1.88, e), 0.088);
      for (const z of [1.15, 1.45]) port(onHull(z, 2.1, e), 0.06);   // two small ones in the forecastle
    }

    // Hawse pipes, and the anchors hove up into them.
    for (const e of [1, -1]) {
      const F = onHull(0.71, 2.4, e);
      inFrame('iron', new THREE.TorusGeometry(0.1, 0.035, 7, 16), F, 0, 0, 0.01);
      inFrame('iron', new THREE.CylinderGeometry(0.095, 0.095, 0.05, 14), F, 0, 0, -0.012, Math.PI / 2);
      inFrame('iron', new THREE.CylinderGeometry(0.03, 0.036, 0.42, 8), F, 0, -0.16, 0.075, 0.05);
      inFrame('iron', new THREE.BoxGeometry(0.34, 0.1, 0.09), F, 0, -0.37, 0.08);
      for (const k of [1, -1]) {
        const fl = new THREE.ConeGeometry(0.075, 0.34, 4); fl.scale(1, 1, 0.45);
        inFrame('iron', fl, F, k * 0.15, -0.22, 0.12, 0.16, 0, -k * 0.16);
      }
      inFrame('iron', new THREE.TorusGeometry(0.04, 0.012, 5, 10), F, 0, 0.06, 0.08);
    }

    // Her name, bent to the plating. (To someone facing the starboard side the bow is on the right.)
    for (const e of [1, -1]) {
      const pos = [], uv = [], idx = [], N = 16;
      for (let i = 0; i <= N; i++) for (let j = 0; j <= 2; j++) {
        const s = lerp(1.0, 2.55, i / N) / LEN, D = deckY(s), t = tAtY(s, D - 0.24 + 0.1 * (j - 1)), p = hullPt(s, t), n = hullN(s, t);
        pos.push((p[0] + n[0] * 0.014) * e, p[1] + n[1] * 0.014, p[2] + n[2] * 0.014);
        uv.push(e > 0 ? 1 - i / N : i / N, 0.5 + 0.5 * (j / 2));
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3, c = a + 1, d = b + 1; if (e > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
      mesh('name', pos, uv, idx);
    }
    // And round the counter: from astern, starboard is on the right.
    {
      const pos = [], uv = [], idx = [], N = 24;
      for (let i = 0; i <= N; i++) {
        const u = (i / N) * 2 - 1, e = u < 0 ? -1 : 1, s = 1 - 0.062 * u * u, D = deckY(s);
        for (let j = 0; j <= 1; j++) {
          const t = tAtY(s, D - 0.64 + 0.45 * j), p = hullPt(s, t), n = hullN(s, t);
          pos.push((p[0] + Math.max(0, n[0]) * 0.02) * e, p[1], p[2] + 0.02); uv.push(i / N, 0.5 * j);
        }
      }
      for (let i = 0; i < N; i++) { const a = i * 2, b = a + 2, c = a + 1, d = a + 3; idx.push(a, b, c, b, d, c); }
      mesh('name', pos, uv, idx);
    }

    // ---- Under the counter: deadwood, sternpost, rudder. (The screw turns, so it is a mesh of its own.) ------------
    box('iron', 0.12, 1.2, 1.1, 0, 0.62, 9.72);
    box('iron', 0.1, 1.5, 0.12, 0, 0.75, 10.28);
    box('iron', 0.08, 0.09, 0.95, 0, 0.02, 10.72);
    rod('iron', [0, 0.05, 11.02], [0, 1.95, 11.02], 0.045, 8);
    box('red', 0.055, 1.25, 0.42, 0, 0.72, 11.2);
    for (const y of [0.35, 0.75, 1.15]) box('iron', 0.09, 0.05, 0.4, 0, y, 11.16);
    cyl('iron', 0.09, 0.12, 0.3, 10, 0, 0.72, 10.42, Math.PI / 2);

    // ---- Foredeck: windlass and cables, capstan, bollards, the hatch under its tarpaulin ---------------------------
    {
      const z = 1.28, y = deckAt(z);
      for (const e of [1, -1]) {
        box('iron', 0.07, 0.3, 0.32, e * 0.36, y + 0.15, z);
        cyl('iron', 0.1, 0.1, 0.12, 14, e * 0.2, y + 0.22, z, 0, 0, Math.PI / 2);
        for (const k of [0.13, 0.27]) cyl('iron', 0.135, 0.135, 0.02, 14, e * k, y + 0.22, z, 0, 0, Math.PI / 2);
        cyl('iron', 0.08, 0.12, 0.16, 12, e * 0.5, y + 0.22, z, 0, 0, e * Math.PI / 2);
        // The cable, link by link, from the gypsy down to its pipe in the deck.
        const a = V(e * 0.2, y + 0.31, z - 0.06), b = V(e * 0.42, deckAt(0.72) + 0.03, 0.74);
        for (let i = 0; i < 9; i++) { const p = a.clone().lerp(b, i / 8); p.y -= Math.sin((i / 8) * Math.PI) * 0.06; put('iron', new THREE.TorusGeometry(0.032, 0.011, 4, 7), p.x, p.y, p.z, 1.2, 0.4 * e, i % 2 ? Math.PI / 2 : 0, 1, 1.5, 1); }
        cyl('iron', 0.07, 0.07, 0.03, 12, e * 0.42, deckAt(0.72) + 0.015, 0.72);
        // Bollards.
        for (const [bx, bz] of [[0.98, 1.75], [1.5, 9.35]]) for (const q of [-0.1, 0.1]) { const by = deckAt(bz + q); cyl('iron', 0.045, 0.05, 0.2, 9, e * bx, by + 0.1, bz + q); cyl('iron', 0.062, 0.062, 0.025, 9, e * bx, by + 0.2, bz + q); }
      }
      cyl('iron', 0.035, 0.035, 0.76, 8, 0, y + 0.22, z, 0, 0, Math.PI / 2);
      // Capstan: a waisted drum on a flange, its head pierced for the bars.
      const cz = 0.88, cy = deckAt(cz), cp = [[0.17, 0], [0.17, 0.03], [0.11, 0.06], [0.085, 0.16], [0.095, 0.25], [0.15, 0.28], [0.155, 0.35], [0.12, 0.385], [0, 0.39]].map(([r, q]) => new THREE.Vector2(r, q));
      put('iron', new THREE.LatheGeometry(cp, 16), 0, cy, cz);
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; box('wood', 0.03, 0.04, 0.045, Math.sin(a) * 0.15, cy + 0.315, cz + Math.cos(a) * 0.15, 0, a, 0); }
      // Hatch: coaming, a tarpaulin drawn over it and sagging, battens.
      const hz = 2.18, hy = deckAt(hz) - 0.01;
      box('white', 1.3, 0.2, 0.86, 0, hy + 0.08, hz);
      const tp = new THREE.PlaneGeometry(1.36, 0.92, 14, 10), P = tp.attributes.position, tn = makeNoise(77);
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), q = P.getY(i), ex = Math.abs(x) / 0.68, ey = Math.abs(q) / 0.46;
        P.setZ(i, 0.035 - 0.03 * (1 - ex * ex) * (1 - ey * ey) + tn.noise(x * 6 + 20, q * 6 + 20, 64) * 0.02 - (ex > 0.98 || ey > 0.98 ? 0.09 : 0));
      }
      tp.computeVertexNormals();
      put('canvas', tp, 0, hy + 0.18, hz, -Math.PI / 2);
      for (const e of [1, -1]) { box('wood', 1.38, 0.035, 0.03, 0, hy + 0.1, hz + e * 0.475); box('wood', 0.03, 0.035, 0.92, e * 0.695, hy + 0.1, hz); }
    }

    // ---- House plans: a rounded front, sides straight aft, rounded back corners -------------------------------------
    // Runs from the after end up the port side, round the front, down the starboard side; closed across the back.
    const plan = (hw, z0, z1, rf, ra, n) => {
      const p = [];
      for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; p.push([-hw + ra - Math.sin(a) * ra, z1 - ra + Math.cos(a) * ra]); }
      for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI; p.push([Math.sin(a) * hw, z0 + rf * (1 - Math.cos(a))]); }
      for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; p.push([hw - ra + Math.cos(a) * ra, z1 - ra + Math.sin(a) * ra]); }
      return p;
    };
    // The outward normal at corner i of a plan.
    const outward = (p, i) => {
      const n = p.length, a = p[(i + n - 1) % n], b = p[(i + 1) % n], x = b[1] - a[1], z = -(b[0] - a[0]), l = Math.hypot(x, z) || 1;
      return [x / l, z / l];
    };
    const wall = (key, p, y0, y1, lean, uvf) => {
      const n = p.length, pos = [], nor = [], uv = [], idx = [], q = lean || 0;
      for (let i = 0; i <= n; i++) {
        const c = p[i % n], [nx, nz] = outward(p, i % n);
        pos.push(c[0], y0, c[1], c[0] + nx * q, y1, c[1] + nz * q);
        nor.push(nx, 0, nz, nx, 0, nz);
        if (uvf) uv.push(...uvf(i / n, 0), ...uvf(i / n, 1)); else uv.push(0, 0, 0, 0);
      }
      for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
      mesh(key, pos, uv, idx, nor);
    };
    // A plan filled in, crowned by camber; down: seen from below.
    const lid = (key, p, y, camber, down) => {
      const n = p.length, pos = [], uv = [], idx = [];
      let cx = 0, cz = 0, z0 = 1e9, z1 = -1e9;
      for (const q of p) { cx += q[0] / n; z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
      cz = (z0 + z1) / 2;
      pos.push(cx, y + camber, cz); uv.push(0, 0);
      // A ring half way out carries the crown.
      for (const k of [0.55, 1]) for (const q of p) { pos.push(cx + (q[0] - cx) * k, y + camber * (1 - k * k), cz + (q[1] - cz) * k); uv.push(0, 0); }
      const tri = (a, b, c) => (down ? idx.push(a, b, c) : idx.push(a, c, b));
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(0, 1 + i, 1 + j); tri(1 + i, 1 + n + i, 1 + n + j); tri(1 + i, 1 + n + j, 1 + j); }
      mesh(key, pos, uv, idx);
    };
    const slab = (key, top, p, y0, y1, camber) => { wall(key, p, y0, y1); lid(top, p, y1, camber); lid(key, p, y0, 0, true); };
    // A window in a wall: pane, frame, glazing bar, a sill that throws water off.
    const win = (F, w, h, k) => {
      inFrame('glass', pane(k, w, h), F, 0, 0, 0.008);
      const f = 0.034, d = 0.045;
      for (const e of [1, -1]) {
        inFrame('wood', new THREE.BoxGeometry(f, h + f, d), F, e * w / 2, 0, 0.012);
        inFrame('wood', new THREE.BoxGeometry(w + f * 2, f, d), F, 0, e * h / 2, 0.013);
      }
      inFrame('wood', new THREE.BoxGeometry(w, 0.016, 0.026), F, 0, h * 0.2, 0.014);
      inFrame('white', new THREE.BoxGeometry(w + 0.12, 0.024, 0.075), F, 0, -h / 2 - 0.028, 0.03, 0.2);
    };

    // ---- The saloon deckhouse -------------------------------------------------------------------------------------
    const y1 = 3.55, y2 = 3.61;
    {
      const hw = 1.2, z0 = 3.78, z1 = 8.22, rf = 0.62, ys = 3.12;
      wall('white', plan(hw, z0, z1, rf, 0.18, 16), 2.46, y1);
      wall('wood', plan(hw + 0.02, z0 - 0.02, z1 + 0.02, rf, 0.18, 16), 2.46, 2.66);
      let k = 0;
      for (let i = 0; i < 7; i++) if (i !== 3) for (const e of [1, -1]) win(frame([e * hw, ys, 4.72 + i * 0.5], [e, 0, 0]), 0.36, 0.5, [0, 2, 1, 3, 2, 0, 3][k++ % 7]);
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.46, x = Math.sin(a) * hw, z = z0 + rf * (1 - Math.cos(a));
        win(frame([x, ys, z], [Math.sin(a) / hw, 0, -Math.cos(a) / rf]), 0.34, 0.5, Math.abs(i) === 2 ? 2 : i === 0 ? 0 : 3);
      }
      // Doors amidships and aft, each with a small port, a step and a brass knob.
      const door = (F) => {
        inFrame('wood', new THREE.BoxGeometry(0.4, 0.88, 0.04), F, 0, 0, 0.012);
        inFrame('wood', new THREE.BoxGeometry(0.26, 0.3, 0.06), F, 0, -0.22, 0.012);
        port(F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.22, 0.034)), 0.075);
        inFrame('brass', new THREE.SphereGeometry(0.022, 7, 5), F, 0.14, -0.02, 0.05);
        inFrame('teak', new THREE.BoxGeometry(0.44, 0.04, 0.14), F, 0, -0.46, 0.07);
      };
      for (const e of [1, -1]) door(frame([e * hw, 3.0, 6.22], [e, 0, 0]));
      door(frame([0, 3.0, z1], [0, 0, 1]));
      for (const e of [1, -1]) win(frame([e * 0.66, ys, z1], [0, 0, 1]), 0.34, 0.5, 2);
      for (const e of [1, -1]) {
        // Handrails along the house, benches on the after deck.
        rod('brass', [e * (hw + 0.05), 2.8, 4.55], [e * (hw + 0.05), 2.8, 5.92], 0.012, 5); rod('brass', [e * (hw + 0.05), 2.8, 6.5], [e * (hw + 0.05), 2.8, 7.95], 0.012, 5);
        const y = deckAt(8.95);
        for (let i = 0; i < 4; i++) box('teak', 0.07, 0.022, 1.0, e * 0.95 + (i - 1.5) * 0.085, y + 0.22, 8.95);
        for (let i = 0; i < 3; i++) box('teak', 0.022, 0.06, 1.0, e * 0.76, y + 0.3 + i * 0.075, 8.95);
        for (const q of [-0.42, 0.42]) box('iron', 0.36, 0.2, 0.03, e * 0.93, y + 0.11, 8.95 + q);
      }
    }
    // Boat deck: its edge moulding, planking on top, pillars down to the main deck, a rail round it.
    {
      const p = plan(1.375, 3.62, 8.38, 0.7, 0.22, 16);
      slab('white', 'teak', p, y1, y2, 0.03);
      const pts = [], n = p.length;
      for (let i = 0; i < n; i++) {
        const q = p[(i + 1) % n], x = p[i][0] * 0.965;
        pts.push([x, y2, p[i][1] + (p[i][1] > 7 ? -0.04 : 0.04)]);
        // The long sides need posts between the corners.
        if (Math.abs(q[1] - p[i][1]) > 1) for (let k = 1; k < 8; k++) pts.push([x, y2, lerp(p[i][1], q[1], k / 8)]);
      }
      pts.push(pts[0].slice());
      rail(pts, 0.3, 3);
      for (const e of [1, -1]) for (const z of [4.6, 5.5, 6.7, 7.7]) rod('white', [e * 1.33, deckAt(z) - 0.02, z], [e * 1.33, y1, z], 0.022, 6);
      // Companion ladder up the after end, port side.
      const la = [-0.42, deckAt(8.8), 8.8], lb = [-0.42, y2, 8.36];
      for (const e of [-0.13, 0.13]) rod('wood', [la[0] + e, la[1], la[2]], [lb[0] + e, lb[1], lb[2]], 0.02, 4);
      for (let i = 1; i < 6; i++) box('teak', 0.26, 0.018, 0.09, la[0], lerp(la[1], lb[1], i / 6), lerp(la[2], lb[2], i / 6));
    }
    // The master's cabin under the bridge, and the bridge deck with its wings.
    const y3 = 4.34, y4 = 4.4;
    {
      wall('white', plan(0.94, 4.02, 5.72, 0.36, 0.12, 12), y2 - 0.01, y3);
      lid('white', plan(0.94, 4.02, 5.72, 0.36, 0.12, 12), y3, 0.02);
      for (const e of [1, -1]) for (const z of [4.72, 5.3]) port(frame([e * 0.94, 4.0, z], [e, 0, 0]), 0.085);
      for (const a of [-0.55, 0, 0.55]) port(frame([Math.sin(a) * 0.94, 4.0, 4.02 + 0.36 * (1 - Math.cos(a))], [Math.sin(a) / 0.94, 0, -Math.cos(a) / 0.36]), 0.085);
      slab('white', 'teak', plan(1.375, 3.98, 5.5, 0.3, 0.1, 12), y3 + 0.005, y4, 0.02);
      // Canvas dodgers laced round the bridge front and wings, a varnished rail on top.
      const open = plan(1.34, 4.01, 5.46, 0.3, 0.1, 12).slice(3, -3), n = open.length, pos = [], idx = [], ii = [];
      for (const q of open) pos.push(q[0], y4 + 0.03, q[1], q[0], y4 + 0.3, q[1]);
      for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); ii.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
      const ip = pos.slice(), zero = new Array(n * 4).fill(0);
      for (let i = 0; i < ip.length; i += 3) { ip[i] *= 0.99; ip[i + 2] += 0.012; }
      mesh('canvas', pos, zero, idx); mesh('canvas', ip, zero, ii);
      tube('wood', open.map((q) => [q[0], y4 + 0.32, q[1]]), 0.02, 44, 5);
      for (let i = 0; i < n; i += 2) rod('white', [open[i][0], y4, open[i][1]], [open[i][0], y4 + 0.32, open[i][1]], 0.013, 4);
      for (const e of [1, -1]) rod('white', [e * 1.3, y2, 5.3], [e * 1.3, y3, 5.3], 0.024, 6);
      // Ladder to the bridge.
      for (const q of [0.4, 0.66]) rod('iron', [q, y2, 5.95], [q, y4 + 0.3, 5.56], 0.013, 4);
      for (let i = 1; i < 7; i++) { const y = lerp(y2, y4 + 0.3, i / 7), z = lerp(5.95, 5.56, i / 7); rod('iron', [0.4, y, z], [0.66, y, z], 0.01, 4); }
    }
    // The wheelhouse: mahogany to the waist, windows leaning out all round, a cambered roof.
    {
      const p = plan(0.72, 4.2, 5.28, 0.34, 0.08, 8), a = 4.8, b = 5.2, lean = 0.07, top = [];
      wall('wood', p, y4, a);
      wall('glass', p, a, b, lean, (u, v) => [4.5 * 204 / 1024, 0.1 + v * 0.8]);
      for (let i = 0; i < p.length; i++) {
        const [nx, nz] = outward(p, i), q = [p[i][0] + nx * lean, p[i][1] + nz * lean];
        top.push(q);
        // A post at every facet of the front (corners 5 to 13 of the plan) and at the after corners.
        if ((i >= 5 && i <= 13) || i === 2 || i === 16) rod('wood', [p[i][0] + nx * 0.01, a, p[i][1] + nz * 0.01], [q[0] + nx * 0.01, b, q[1] + nz * 0.01], 0.02, 4);
      }
      for (const e of [1, -1]) for (const z of [4.72, 4.98]) rod('wood', [e * 0.73, a, z], [e * 0.8, b, z], 0.02, 4);
      tube('wood', p.map((q) => [q[0] * 1.02, a, q[1]]), 0.026, 60, 5, true);
      tube('wood', top.map((q) => [q[0], b, q[1]]), 0.026, 60, 5, true);
      const roof = plan(0.87, 3.96, 5.42, 0.4, 0.1, 10);
      wall('white', roof, b + 0.01, b + 0.09); lid('white', roof, b + 0.09, 0.17); lid('wood', roof, b + 0.01, 0, true);
      // Searchlight on the roof, a compass on the wing, the bell under the eaves.
      cyl('iron', 0.03, 0.04, 0.14, 8, 0, 5.43, 4.5);
      cyl('iron', 0.1, 0.085, 0.16, 14, 0, 5.56, 4.44, -Math.PI / 2);
      put('brass', new THREE.TorusGeometry(0.1, 0.014, 5, 16), 0, 5.56, 4.36);
      put('lamp', lampUv(new THREE.CircleGeometry(0.09, 14), 0), 0, 5.56, 4.35, 0, Math.PI, 0);
      cyl('wood', 0.07, 0.09, 0.34, 8, 1.05, y4 + 0.18, 4.62); put('brass', new THREE.SphereGeometry(0.085, 10, 6, 0, TAU, 0, Math.PI / 2), 1.05, y4 + 0.35, 4.62);
      const bell = [[0.07, 0], [0.06, 0.01], [0.045, 0.05], [0.03, 0.095], [0, 0.1]].map(([r, q]) => new THREE.Vector2(r, q));
      put('brass', new THREE.LatheGeometry(bell, 12), 0, 5.07, 4.04);
      rod('brass', [0, 5.16, 4.04], [0, 5.24, 4.04], 0.01, 4);
    }

    // ---- The funnel, raked, on its casing -------------------------------------------------------------------------
    {
      const z = 6.25, h = 2.62, rake = 0.13, at = (q) => z + q * h * rake;
      box('white', 0.98, 0.34, 1.05, 0, y2 + 0.17, z);
      box('iron', 0.8, 0.05, 0.86, 0, y2 + 0.36, z);
      for (const e of [1, -1]) for (let i = 0; i < 5; i++) box('iron', 0.012, 0.03, 0.7, e * 0.492, y2 + 0.08 + i * 0.05, z);
      const lean = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + (p.getY(i) + h / 2) * rake); return g; };
      put('funnel', lean(new THREE.CylinderGeometry(0.335, 0.37, h, 30, 6, true)), 0, y2 + h / 2, z);
      put('iron', inside(lean(new THREE.CylinderGeometry(0.305, 0.34, h, 20, 1, true))), 0, y2 + h / 2, z);
      for (const [q, r, t] of [[0.992, 0.33, 0.022], [0.74, 0.346, 0.014], [0.3, 0.362, 0.014], [0.02, 0.372, 0.03]]) put('iron', new THREE.TorusGeometry(r, t, 6, 30), 0, y2 + h * q, at(q), Math.PI / 2);
      // Stays, the waste steam pipe up the after side, the whistle on the fore side.
      for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU, q = 0.76; rod('iron', [Math.sin(a) * 0.35, y2 + h * q, at(q) + Math.cos(a) * 0.35], [Math.sin(a) * 1.22, y2, z + Math.cos(a) * 1.35], 0.0065, 3); }
      rod('iron', [0.12, y2 + 0.3, z + 0.42], [0.12, y2 + h, at(1) + 0.4], 0.028, 7);
      const wy = y2 + h * 0.72, wz = at(0.72) - 0.41;
      rod('brass', [0, y2 + 0.36, z - 0.41], [0, wy, wz], 0.016, 6);
      cyl('brass', 0.045, 0.045, 0.13, 10, 0, wy + 0.1, wz);
      put('brass', new THREE.SphereGeometry(0.045, 10, 5, 0, TAU, 0, Math.PI / 2), 0, wy + 0.19, wz);
      box('iron', 0.05, 0.02, 0.2, 0, wy, wz + 0.05);
    }
    // Cowl ventilators: a pipe, a swan neck, a flared mouth painted red inside.
    const cowl = (x, y, z, h, k, turn) => {
      const R = 0.1 * k, F = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y + h, z);
      cyl('white', 0.085 * k, 0.1 * k, h, 12, x, y + h / 2, z);
      put('iron', new THREE.TorusGeometry(0.105 * k, 0.016 * k, 5, 12), x, y + 0.02, z, Math.PI / 2);
      // A quarter bend, from up to forward.
      const el = new THREE.TorusGeometry(R, 0.085 * k, 8, 6, Math.PI / 2);
      el.rotateY(-Math.PI / 2); el.translate(0, 0, -R);
      add('white', el, F);
      const L = [[0.085, 0], [0.095, 0.05], [0.135, 0.11], [0.19, 0.16], [0.2, 0.175]].map(([r, q]) => new THREE.Vector2(r * k, q * k));
      const out = new THREE.LatheGeometry(L, 16); out.rotateX(-Math.PI / 2); out.translate(0, R, -R);
      const inn = inside(out.clone());
      add('white', out, F); add('red', inn, F);
    };
    for (const e of [1, -1]) {
      cowl(e * 0.62, y2, 5.98, 0.55, 1, -e * 0.35);
      cowl(e * 0.55, y2, 7.02, 0.4, 0.85, e * 0.2);
      cowl(e * 0.62, deckAt(2.95), 2.95, 0.42, 0.95, -e * 0.25);
    }
    // Saloon skylight on the boat deck: two glazed slopes meeting at a ridge.
    {
      const z = 7.6;
      box('wood', 0.74, 0.16, 0.86, 0, y2 + 0.09, z);
      for (const e of [1, -1]) {
        const F = frame([e * 0.18, y2 + 0.28, z], [e * 0.62, 0.78, 0]);
        for (const q of [-0.2, 0.2]) { inFrame('glass', pane(3, 0.36, 0.42), F, q, 0, 0.006); inFrame('wood', new THREE.BoxGeometry(0.03, 0.46, 0.035), F, q * 2, 0, 0); }
        inFrame('wood', new THREE.BoxGeometry(0.03, 0.46, 0.035), F, 0, 0, 0);
        for (const q of [-0.22, 0.22]) inFrame('wood', new THREE.BoxGeometry(0.84, 0.03, 0.035), F, 0, q, 0);
        // The gable.
        const g = z + e * 0.4, T = [[-0.36, 0.16], [0.36, 0.16], [0, 0.42]].map(([x, y]) => [x, y2 + y, g]);
        mesh('wood', [...T[0], ...T[1], ...T[2]], [0, 0, 0, 0, 0, 0], e > 0 ? [0, 1, 2] : [0, 2, 1]);
      }
    }

    // ---- Lifeboats under their covers, in radial davits --------------------------------------------------------------
    for (const e of [1, -1]) {
      const bx = e * 1.05, by = 4.12, bz = 6.98, bl = 0.95;
      const shape = (g, up) => {
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const q = Math.min(1, Math.abs(p.getZ(i))), c = q * q * q;
          p.setXYZ(i, p.getX(i) * 0.25 * (1 - 0.35 * c), p.getY(i) * (up ? 0.13 : 0.28) + 0.09 * c, p.getZ(i) * bl);
        }
        g.computeVertexNormals();
        return g;
      };
      put('white', shape(new THREE.SphereGeometry(1, 20, 7, 0, TAU, Math.PI / 2, Math.PI / 2), false), bx, by, bz);
      put('canvas', shape(new THREE.SphereGeometry(1, 20, 5, 0, TAU, 0, Math.PI / 2), true), bx, by + 0.012, bz, 0, 0, 0, 1.05, 1, 1.02);
      // Gunwale and grab lines, lacing over the cover, chocks under.
      const gw = [], gl = [];
      for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, z = Math.cos(a), x = Math.sin(a), q = Math.abs(z), c = q * q * q, w = 0.26 * (1 - 0.35 * c); gw.push([bx + x * w, by + 0.09 * c, bz + z * bl * 1.01]); gl.push([bx + x * w * 1.06, by - 0.05 - (i % 4 === 2 ? 0.035 : 0) + 0.09 * c, bz + z * bl * 1.02]); }
      tube('wood', gw, 0.016, 56, 5, true); tube('canvas', gl, 0.007, 84, 3, true);
      for (const q of [-0.55, 0, 0.55]) tube('iron', [-1, -0.5, 0, 0.5, 1].map((u) => [bx + u * 0.262, by + 0.02 + 0.137 * Math.sqrt(1 - u * u), bz + q]), 0.006, 10, 3);
      for (const q of [-0.45, 0.45]) { box('wood', 0.3, 0.1, 0.05, bx, y2 + 0.05, bz + q); box('wood', 0.05, 0.2, 0.05, bx - 0.14 * e, y2 + 0.12, bz + q); }
      for (const q of [-0.78, 0.78]) {
        const d = bz + q;
        tube('iron', [[e * 1.34, y2, d], [e * 1.345, y2 + 0.55, d], [e * 1.33, y2 + 0.86, d], [e * 1.22, y2 + 1.04, d], [e * 1.06, y2 + 1.06, d]], 0.024, 18, 7);
        put('iron', new THREE.SphereGeometry(0.034, 7, 5), e * 1.06, y2 + 1.06, d);
        for (const o of [-0.014, 0.014]) rod('canvas', [e * 1.06 + o, y2 + 1.03, d], [bx + o, by + 0.12, d], 0.005, 3);
        box('wood', 0.045, 0.07, 0.035, e * 1.06, y2 + 0.98, d); box('wood', 0.045, 0.07, 0.035, bx, by + 0.17, d);
      }
    }

    // ---- Masts and rigging -------------------------------------------------------------------------------------------
    {
      const fz = 3.12, fy = deckAt(fz), top = 6.72, tz = fz + 0.16, up = (a, b, u) => a.map((v, k) => lerp(v, b[k], u));
      rod('wood', [0, fy - 0.05, fz], [0, top, tz], 0.062, 10, 0.03);
      put('white', new THREE.SphereGeometry(0.036, 8, 5), 0, top + 0.02, tz);
      const cy = 5.75, cz = lerp(fz, tz, (cy - fy) / (top - fy));
      box('wood', 0.5, 0.035, 0.05, 0, cy, cz); box('iron', 0.09, 0.05, 0.16, 0, cy + 0.02, cz - 0.05);
      // Masthead light in its iron cage.
      const ly = 5.95, lz = cz - 0.13;
      cyl('iron', 0.05, 0.062, 0.035, 10, 0, ly + 0.085, lz); cyl('iron', 0.055, 0.055, 0.02, 10, 0, ly - 0.075, lz);
      put('lamp', lampUv(new THREE.CylinderGeometry(0.04, 0.045, 0.13, 10), 0), 0, ly, lz);
      lampAt.push([0, ly, lz, 0]);
      // Shrouds with ratlines, both sides; the stays to the stemhead.
      for (const e of [1, -1]) {
        const feet = [2.98, 3.24, 3.5].map((z) => { const p = hullPt(z / LEN, 1); return [e * (p[0] - 0.03), p[1] + 0.05, p[2]]; }), hd = [e * 0.05, cy - 0.04, cz];
        for (const f of feet) { rod('iron', f, hd, 0.0075, 3); rod('wood', [f[0], f[1] - 0.02, f[2]], [f[0], f[1] + 0.09, f[2]], 0.017, 5); }
        for (let i = 1; i < 13; i++) rod('canvas', up(feet[0], hd, i / 15), up(feet[2], hd, i / 15), 0.0045, 3);
        rod('iron', [e * 0.24, cy, cz], [0, top - 0.12, tz], 0.005, 3);
      }
      const stem = hullPt(0, 1);
      rod('iron', [0, top - 0.1, tz], [0, stem[1] + 0.28, stem[2] - 0.02], 0.0085, 3);
      rod('iron', [0, cy, cz], [0, stem[1] + 0.05, stem[2] + 0.35], 0.0065, 3);
      // Derrick, stowed low over the hatch, with its tackle.
      rod('wood', [0, fy + 0.35, fz - 0.08], [0.32, fy + 0.62, 1.62], 0.036, 8, 0.026);
      rod('canvas', [0.32, fy + 0.64, 1.62], [0, cy - 0.1, cz - 0.05], 0.006, 3);
      rod('canvas', [0.32, fy + 0.58, 1.64], [0.32, deckAt(1.75) + 0.05, 1.75], 0.006, 3);
      box('wood', 0.05, 0.08, 0.04, 0.32, fy + 0.56, 1.64);
      // The mainmast, shorter, with its boom; the wireless aerial strung between the two.
      const mz = 8.72, my = deckAt(mz), mt = 6.05, mtz = mz + 0.14;
      rod('wood', [0, my - 0.05, mz], [0, mt, mtz], 0.052, 9, 0.026);
      rod('wood', [0, my + 0.75, mz + 0.02], [0, my + 1.0, 10.3], 0.026, 7, 0.018);
      rod('canvas', [0, my + 1.0, 10.28], [0, mt - 0.15, mtz], 0.005, 3);
      for (const e of [1, -1]) {
        for (const z of [8.55, 8.95]) { const p = hullPt(z / LEN, 1); rod('iron', [e * (p[0] - 0.03), p[1] + 0.05, p[2]], [0, mt - 0.4, mtz], 0.0065, 3); }
        rod('wood', [0, top - 0.22, tz], [e * 0.24, top - 0.22, tz], 0.012, 4); rod('wood', [0, mt - 0.1, mtz], [e * 0.24, mt - 0.1, mtz], 0.012, 4);
        rod('iron', [e * 0.24, top - 0.22, tz], [e * 0.24, mt - 0.1, mtz], 0.0045, 3);
      }
      const sy = deckAt(11.2);
      rod('wood', [0, sy, 11.22], [0, sy + 0.95, 11.42], 0.016, 6, 0.01);
    }
    // Sidelights in their boards on the bridge wings, the searchlight, the stern light.
    for (const e of [1, -1]) {
      const x = e * 1.34, y = y4 + 0.42;
      box('wood', 0.03, 0.2, 0.34, e * 1.29, y, 4.56); box('wood', 0.1, 0.2, 0.03, e * 1.335, y, 4.72);
      put('lamp', lampUv(new THREE.CylinderGeometry(0.035, 0.035, 0.11, 9), e > 0 ? 2 : 1), x, y, 4.6);
      cyl('iron', 0.042, 0.048, 0.03, 9, x, y + 0.07, 4.6); cyl('iron', 0.042, 0.042, 0.02, 9, x, y - 0.065, 4.6);
      lampAt.push([x, y, 4.58, e > 0 ? 2 : 1]);
    }
    lampAt.push([0, 5.56, 4.34, 0]);
    {
      const y = deckAt(11.2) + 0.34;
      put('lamp', lampUv(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 9), 0), 0, y, 11.4); cyl('iron', 0.045, 0.045, 0.02, 9, 0, y + 0.06, 11.4);
      lampAt.push([0, y, 11.42, 0]);
    }
    // Lifebuoys: canvas white, red quarters.
    const buoy = (F) => {
      inFrame('white', new THREE.TorusGeometry(0.115, 0.032, 7, 20), F, 0, 0, 0.03);
      for (let i = 0; i < 4; i++) inFrame('red', new THREE.TorusGeometry(0.115, 0.0335, 7, 5, 0.42), F, 0, 0, 0.03, 0, 0, i * TAU / 4 + 0.58);
    };
    for (const e of [1, -1]) {
      for (const z of [4.86, 7.9]) buoy(frame([e * 1.35, y2 + 0.18, z], [e, 0, 0]));
      const p = hullPt(5.7 / LEN, 1); buoy(frame([e * (p[0] - 0.03), p[1] + 0.18, 5.7], [e, 0, 0]));
    }
    // The after deck: a locker, the emergency wheel, a coil of rope; fenders over the side.
    {
      const z = 9.6, y = deckAt(z), wz = 10.45, wy = deckAt(wz) + 0.42;
      box('wood', 0.5, 0.34, 0.6, 0, y + 0.16, z); box('teak', 0.58, 0.04, 0.68, 0, y + 0.35, z);
      put('wood', new THREE.TorusGeometry(0.2, 0.018, 6, 22), 0, wy, wz);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4, c = Math.cos(a) * 0.29, s = Math.sin(a) * 0.29; rod('wood', [c, wy + s, wz], [-c, wy - s, wz], 0.011, 5); }
      cyl('brass', 0.04, 0.04, 0.08, 10, 0, wy, wz, Math.PI / 2); box('iron', 0.1, 0.44, 0.1, 0, wy - 0.2, wz + 0.09);
      for (let i = 0; i < 4; i++) put('canvas', new THREE.TorusGeometry(0.17 - (i % 2) * 0.012, 0.022, 5, 18), 0.72, deckAt(9.9) + 0.02 + i * 0.036, 9.9, Math.PI / 2);
      for (const e of [1, -1]) for (const q of [4.3, 7.2]) {
        const s = q / LEN, x = e * 2.13;
        cyl('canvas', 0.05, 0.05, 0.3, 8, x, 2.24, q); rod('canvas', [x, 2.38, q], [e * (hullPt(s, 1)[0] - 0.03), deckY(s) + 0.05, q], 0.008, 3);
      }
    }

    // ---- Weld ------------------------------------------------------------------------------------------------------------
    const weld = (key, list) => {
      let n = 0, ni = 0;
      for (const g of list) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let o = 0, k = 0;
      for (const g of list) {
        const c = g.attributes.position.count;
        pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
        if (g.index) for (let i = 0; i < g.index.count; i++) idx[k++] = g.index.array[i] + o; else for (let i = 0; i < c; i++) idx[k++] = o + i;
        o += c;
      }
      const T = TILE[key];
      if (T) for (let i = 0; i < n; i++) {
        const nx = Math.abs(nor[i * 3]), ny = Math.abs(nor[i * 3 + 1]), nz = Math.abs(nor[i * 3 + 2]), x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        let u = x, v = y;
        if (ny > nx && ny > nz) v = z; else if (nx > nz) u = z;
        uv[i * 2] = u / T; uv[i * 2 + 1] = v / T;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      return g;
    };
    const geos = new Map();
    for (const [key, list] of piles) geos.set(key, weld(key, list));
    // The screw: four broad blades on a boss, about its own shaft (z).
    piles.clear();
    cyl('screw', 0.075, 0.1, 0.24, 12, 0, 0, 0, Math.PI / 2);
    put('screw', new THREE.SphereGeometry(0.075, 10, 6), 0, 0, 0.12);
    for (let b = 0; b < 4; b++) {
      const pos = [], uv = [], idx = [], back = [], NR = 7, NC = 4;
      for (let i = 0; i <= NR; i++) for (let j = 0; j <= NC; j++) {
        const u = i / NR, r = 0.07 + u * 0.42, w = 0.34 * Math.sin(Math.PI * Math.pow(0.12 + 0.86 * u, 0.8)) + 0.03, q = (j / NC - 0.5) * w;
        const tw = 1.15 - 0.62 * u, a = b * TAU / 4 + (q * Math.cos(tw)) / Math.max(r, 0.12) + u * u * 0.22;
        pos.push(Math.cos(a) * r, Math.sin(a) * r, q * Math.sin(tw)); uv.push(u, j / NC);
      }
      for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) { const a = i * (NC + 1) + j, c = a + 1, d = a + NC + 1, e = d + 1; idx.push(a, d, c, c, d, e); back.push(a, c, d, c, e, d); }
      const bp = pos.slice(); for (let i = 2; i < bp.length; i += 3) bp[i] -= 0.012;
      mesh('screw', pos, uv, idx); mesh('screw', bp, uv, back);
    }
    geos.set('screw', weld('screw', piles.get('screw')));
    print = { art, geos, lamps: lampAt };
    return print;
  }

  // The ship. Every call has materials and textures of its own (the shapes and the paintings are shared).
  function model(THREE) {
    const P = blueprint(THREE), root = new THREE.Group(), materials = [], mats = {};
    const tex = (c, color, tile) => {
      const t = new THREE.CanvasTexture(c);
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      return t;
    };
    const mk = (key, o, art, bump) => {
      const a = art && P.art[art], tile = !!TILE[key];
      if (a) o.map = tex(a.map, true, tile);
      if (a && a.bump && bump) { o.bumpMap = tex(a.bump, false, tile); o.bumpScale = bump; }
      const m = (mats[key] = new THREE.MeshStandardMaterial(o));
      m.name = 'ferry-' + key;
      m.userData.dry = m.roughness;
      materials.push(m);
      return m;
    };
    mk('hull', { roughness: 0.58, metalness: 0.12 }, 'hull', 2.4);
    mk('white', { roughness: 0.6 }, 'white', 1);
    mk('teak', { roughness: 0.82 }, 'teak', 1.2);
    mk('wood', { roughness: 0.42 }, 'wood', 0.8);
    mk('canvas', { roughness: 0.95 }, 'canvas', 1.4);
    mk('funnel', { roughness: 0.62 }, 'funnel', 1.4);
    mk('iron', { color: 0x24262a, roughness: 0.62, metalness: 0.35 });
    mk('brass', { color: 0xa87c38, roughness: 0.36, metalness: 0.75 });
    mk('red', { color: 0x7a241c, roughness: 0.6 });
    mk('screw', { color: 0x9a6c34, roughness: 0.4, metalness: 0.7 });
    // The two that burn: the picture on the glass is also what it gives off.
    for (const m of [mk('glass', { color: 0x4a4038, roughness: 0.16 }, 'glass', 0), mk('lamp', { color: 0x888078, roughness: 0.3 }, 'lamp', 0)]) { m.emissiveMap = m.map; m.emissive.set(0xffffff); m.emissiveIntensity = 0; }
    mk('name', { roughness: 0.7, alphaTest: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 'name', 0);
    let screw = null;
    for (const [key, geo] of P.geos) {
      const m = new THREE.Mesh(geo, mats[key]);
      m.name = 'ferry-' + key;
      m.castShadow = key !== 'glass' && key !== 'lamp' && key !== 'name';
      m.receiveShadow = true;
      if (key === 'screw') { screw = m; m.position.set(0, 0.72, 10.66); }
      root.add(m);
    }
    let last = null, turn = 0;
    const WET = ['hull', 'white', 'teak', 'wood', 'canvas', 'funnel'];
    return {
      root, materials,
      // Where her lamps are, ship frame, metres: [x, y, z, 0 white | 1 red | 2 green].
      // In order: masthead, starboard, port, searchlight, stern.
      lamps: P.lamps,
      // time: seconds. opts: lamp 0..1 her lights, screw 0..1 how fast it turns, wet 0..1.
      update(time, opts) {
        const o = opts || {}, l = o.lamp === undefined ? 1 : o.lamp, w = o.wet || 0;
        const dt = last === null ? 0 : Math.min(0.1, Math.max(0, time - last));
        last = time;
        turn = (turn + dt * (o.screw || 0) * 11) % TAU;
        screw.rotation.z = turn;
        mats.glass.emissiveIntensity = 1.25 * l;
        mats.lamp.emissiveIntensity = 2.6 * l;
        for (const k of WET) { const m = mats[k]; m.roughness = lerp(m.userData.dry, 0.18, w * 0.8); m.color.setScalar(1 - 0.32 * w); }
      },
      dispose() {
        for (const m of materials) { for (const k of ['map', 'bumpMap']) if (m[k]) m[k].dispose(); m.dispose(); }
        for (const g of P.geos.values()) g.dispose();
      },
    };
  }

  RH.ferry = { model, LEN, WL };

  // =============================================================================================
  // THE FILM
  // =============================================================================================
  const FPS = 24;
  const W0 = 1024, H0 = 384;
  const SX = 5, SZ = 6.5;                       // the model blown up to a real ship (and drawn out a little longer)
  const SHIP = LEN * SZ, DRAFT = WL * SX;       // 74.75 m over all

  // The sea: six trains of waves [length m, height calm, height storm, angle off the wind]. The wind blows to -z,
  // towards the house.
  const TRAIN = [[96, 0.34, 3.1, 0.05], [61, 0.26, 2.0, 0.5], [38, 0.19, 1.25, -0.55], [23, 0.12, 0.7, 0.9], [14, 0.075, 0.38, -1.1], [8.7, 0.045, 0.2, 0.25]];
  const STEEP = 0.72, SLAM = 3.7;                // SLAM: in a storm she puts her bow down every so many seconds

  // ---- Shaders ------------------------------------------------------------------------------------
  const WAVE = `
    uniform vec4 uWave[6];
    uniform vec2 uPh[6];
    vec3 gerst( vec2 p, float r ) {
      vec3 d = vec3( 0.0 );
      for ( int i = 0; i < 6; i ++ ) {
        vec4 w = uWave[ i ];
        float f = w.z * dot( w.xy, p ) - uPh[ i ].x;
        float k = 1.0 - smoothstep( 5.0, 11.0, r * w.z * 0.159 );
        d.xz += uPh[ i ].y * k * cos( f ) * w.xy;
        d.y += w.w * k * sin( f );
      }
      return d;
    }`;
  // One sky for the dome and for what the water gives back of it.
  const SKY = `
    uniform sampler2D uNoise;
    uniform vec3 uMoon;
    uniform vec3 uHor;
    uniform vec3 uZen;
    uniform vec3 uBolt;
    uniform float uMoonI;
    uniform float uCover;
    uniform float uFlash;
    uniform vec2 uDrift;
    vec3 skyCol( vec3 d, float disc ) {
      float y = max( d.y, 0.0 );
      float m = max( dot( d, uMoon ), 0.0 );
      vec3 c = mix( uHor, uZen, sqrt( min( y * 1.7, 1.0 ) ) );
      vec3 pale = vec3( 0.86, 0.95, 1.0 );
      c += pale * uMoonI * ( 0.05 * pow( m, 9.0 ) + 0.16 * pow( m, 90.0 ) + 0.4 * pow( m, 900.0 ) );
      // Torn cloud on a flat ceiling: three scales of the same noise, and one more look towards the moon for its shading.
      vec2 q = d.xz / ( y + 0.13 ) * 0.052 + uDrift;
      float n1 = texture2D( uNoise, q ).b;
      float n2 = texture2D( uNoise, q * 3.1 + 0.31 ).b;
      float n3 = texture2D( uNoise, q * 8.7 + uDrift.yx ).a;
      float dens = n1 * 0.6 + n2 * 0.28 + n3 * 0.12;
      float n4 = texture2D( uNoise, q + normalize( uMoon.xz + vec2( 0.001 ) ) * 0.012 ).b;
      float cv = smoothstep( uCover, uCover + 0.2, dens );
      float thin = cv * ( 1.0 - cv ) * 4.0;
      float lee = clamp( 0.5 + ( n1 - n4 ) * 3.0 + ( n2 - 0.5 ) * 0.5, 0.0, 1.0 );
      vec3 cc = mix( uZen * 0.7, uHor * 1.15, lee * 0.7 + 0.15 );
      cc += pale * uMoonI * ( thin * 0.55 + lee * 0.1 ) * pow( m, 12.0 );
      cc += pale * uMoonI * thin * 0.05;
      cc += vec3( 0.9, 0.96, 1.0 ) * uFlash * ( 0.12 + lee * 0.5 ) * pow( max( dot( d, uBolt ), 0.0 ), 5.0 );
      c = mix( c, cc, cv * 0.95 * smoothstep( 0.0, 0.1, y ) );
      c += disc * smoothstep( 0.99962, 0.99978, m ) * uMoonI * 1.5 * ( 1.0 - cv * 0.96 ) * vec3( 1.0, 0.99, 0.95 );
      c += vec3( 0.05, 0.055, 0.06 ) * uFlash;
      return c;
    }`;
  const SKY_VS = `
    varying vec3 vDir;
    void main() {
      vDir = position;
      vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );
      gl_Position = vec4( p.xy, p.w * 0.9999, p.w );
    }`;
  const SKY_FS = `
    varying vec3 vDir;
    uniform float uShore;
    uniform float uSeedB;
    ${SKY}
    void main() {
      vec3 d = normalize( vDir );
      vec3 c = skyCol( d, 1.0 );
      // The far shore: two ridges, the nearer one darker, both sunk in haze.
      float az = atan( d.x, d.z );
      float r1 = 0.010 + 0.034 * texture2D( uNoise, vec2( az * 0.42, 0.21 ) ).b;
      float r2 = 0.002 + 0.024 * texture2D( uNoise, vec2( az * 0.9 + 0.5, 0.63 ) ).b;
      c = mix( c, uHor * 0.62, uShore * 0.75 * ( 1.0 - smoothstep( r1 - 0.0015, r1 + 0.0015, d.y ) ) );
      c = mix( c, uHor * 0.3, uShore * 0.85 * ( 1.0 - smoothstep( r2 - 0.0015, r2 + 0.0015, d.y ) ) );
      // A stroke of lightning, forked once, only while the flash is fresh.
      if ( uFlash > 0.06 ) {
        float da = az - atan( uBolt.x, uBolt.z );
        float w1 = ( textureLod( uNoise, vec2( d.y * 1.7 + uSeedB, uSeedB ), 0.0 ).b - 0.5 ) * 0.22;
        float w2 = ( textureLod( uNoise, vec2( d.y * 7.0 + uSeedB, uSeedB + 0.4 ), 0.0 ).a - 0.5 ) * 0.05;
        float reach = smoothstep( -0.005, 0.01, d.y ) * ( 1.0 - smoothstep( 0.3, 0.42, d.y ) );
        float g = abs( da - w1 - w2 );
        float fork = abs( da - w1 + ( 0.16 - d.y ) * 0.5 - w2 * 1.4 );
        float bolt = 1.0 - smoothstep( 0.0004, 0.0022, g ) + 0.05 * exp( - g * 60.0 );
        bolt += step( d.y, 0.16 ) * 0.5 * ( 1.0 - smoothstep( 0.0003, 0.0016, fork ) );
        c += vec3( 0.95, 0.97, 1.0 ) * bolt * reach * min( uFlash * 1.6, 1.2 );
      }
      gl_FragColor = vec4( c, 1.0 );
    }`;

  const SEA_VS = `
    uniform vec2 uDir;
    varying vec2 vP;
    varying vec3 vW;
    varying float vR;
    ${WAVE}
    void main() {
      // position: x the distance out, y the angle off the axis of the lens.
      vec2 d = uDir * cos( position.y ) + vec2( - uDir.y, uDir.x ) * sin( position.y );
      vP = cameraPosition.xz + d * position.x;
      vR = position.x;
      vec3 g = gerst( vP, vR );
      vW = vec3( vP.x + g.x, g.y, vP.y + g.z );
      gl_Position = projectionMatrix * viewMatrix * vec4( vW, 1.0 );
    }`;
  const SEA_FS = `
    varying vec2 vP;
    varying vec3 vW;
    varying float vR;
    uniform vec4 uWave[6];
    uniform vec2 uPh[6];
    uniform vec4 uShip;     // the stem at the water (x, z), and which way she heads (x, z)
    uniform float uShipOn;
    uniform float uLamp;
    uniform float uT;
    uniform float uStorm;
    uniform float uChurn;
    uniform float uFog;
    ${SKY}
    // How far along d from o the box starts, or -1.
    float slab( vec3 o, vec3 d, vec3 lo, vec3 hi ) {
      vec3 inv = 1.0 / ( d + vec3( 0.00001 ) );
      vec3 a = ( lo - o ) * inv;
      vec3 b = ( hi - o ) * inv;
      vec3 mn = min( a, b );
      vec3 mx = max( a, b );
      float n = max( max( mn.x, mn.y ), max( mn.z, 0.0 ) );
      float f = min( min( mx.x, mx.y ), mx.z );
      return f > n ? n : -1.0;
    }
    void main() {
      vec3 V = normalize( cameraPosition - vW );
      vec2 s = vec2( 0.0 );
      float fold = 1.0;
      float h = 0.0;
      for ( int i = 0; i < 6; i ++ ) {
        vec4 w = uWave[ i ];
        float f = w.z * dot( w.xy, vP ) - uPh[ i ].x;
        float k = 1.0 - smoothstep( 30.0, 110.0, vR * w.z * 0.159 );
        float sn = sin( f );
        s -= w.xy * ( w.z * w.w * k * cos( f ) );
        fold -= uPh[ i ].y * w.z * k * sn;
        h += w.w * sn;
      }
      // Wind ripples, three sizes, sliding over one another.
      vec4 t1 = texture2D( uNoise, vP * 0.031 + vec2( 0.0, 0.045 ) * uT );
      vec4 t2 = texture2D( uNoise, vP * 0.087 + vec2( 0.03, 0.05 ) * uT );
      vec4 t3 = texture2D( uNoise, vP * 0.29 + vec2( -0.09, 0.13 ) * uT );
      vec2 rip = ( t1.rg - 0.5 ) * 0.42 + ( t2.rg - 0.5 ) * 0.5 + ( t3.rg - 0.5 ) * 0.42;
      s += rip * ( 0.55 + 0.65 * uStorm );
      vec3 N = normalize( vec3( s.x, max( fold, 0.3 ), s.y ) );
      float nv = clamp( dot( N, V ), 0.0, 1.0 );
      float F = 0.02 + 0.9 * pow( 1.0 - nv, 5.0 );
      vec3 R = reflect( - V, N );
      R.y = abs( R.y ) + 0.015;
      R = normalize( R );
      vec3 back = skyCol( R, 0.0 );

      // Her own reflection: a ray against two boxes, the hull and the house, with the lamps burning in them.
      vec2 fw = uShip.zw;
      vec2 st = vec2( - fw.y, fw.x );
      vec2 rel = vW.xz - uShip.xy;
      vec3 so = vec3( dot( rel, st ), vW.y, - dot( rel, fw ) );
      if ( uShipOn > 0.5 ) {
        vec3 sd = vec3( dot( R.xz, st ), R.y, - dot( R.xz, fw ) );
        float a = slab( so, sd, vec3( -8.6, -4.0, 5.0 ), vec3( 8.6, 8.0, 71.0 ) );
        float b = slab( so, sd, vec3( -6.2, 7.5, 24.5 ), vec3( 6.2, 16.0, 53.5 ) );
        if ( a >= 0.0 ) {
          vec3 q = so + sd * a;
          float lit = step( abs( fract( ( q.z - 1.3 ) / 4.03 ) - 0.5 ), 0.09 ) * step( abs( q.y - 4.4 ), 0.5 );
          back = vec3( 0.006, 0.008, 0.010 ) + vec3( 1.0, 0.74, 0.42 ) * lit * uLamp * 1.4;
        } else if ( b >= 0.0 ) {
          vec3 q = so + sd * b;
          float lit = step( abs( fract( q.z / 3.25 ) - 0.5 ), 0.32 ) * step( abs( q.y - 10.6 ), 1.35 );
          back = vec3( 0.06, 0.064, 0.066 ) + vec3( 1.0, 0.74, 0.42 ) * lit * uLamp * 1.5;
        }
      }
      vec3 deep = vec3( 0.0035, 0.0058, 0.0072 ) + vec3( 0.010, 0.017, 0.019 ) * clamp( h * 0.22 + 0.25, 0.0, 1.0 ) * ( 0.6 + uFlash );
      vec3 col = mix( deep, back, F );
      // The moon's road: broken sparks near by, running together towards the horizon.
      float md = max( dot( R, uMoon ), 0.0 );
      float away = smoothstep( 40.0, 700.0, vR );
      float glit = pow( md, mix( 900.0, 160.0, away ) ) * mix( 1.9, 0.75, away ) + pow( md, 40.0 ) * 0.035;
      col += vec3( 0.88, 0.95, 1.0 ) * uMoonI * glit * ( 0.35 + F );

      // Foam. n: a slow blotch; streak: long lines blown down the wind.
      float n = t2.b * 0.55 + t3.a * 0.45;
      float streak = texture2D( uNoise, vec2( vP.x * 0.055, vP.y * 0.009 + uT * 0.004 ) ).b;
      float br = clamp( ( 0.62 - fold ) * 2.4, 0.0, 1.0 );
      float foam = smoothstep( 0.42, 0.95, br + ( n - 0.5 ) * 1.1 ) * smoothstep( 0.12, 0.5, uStorm );
      foam = max( foam, 0.42 * uStorm * smoothstep( 0.55, 0.8, streak ) * smoothstep( 0.4, 0.62, n ) );
      if ( uShipOn > 0.5 ) {
        // Along her side, off her shoulders and in her wake.
        float ax = abs( so.x );
        float al = so.z;
        float fore = 1.0 - pow( 1.0 - clamp( al / 34.0, 0.0, 1.0 ), 1.8 );
        float rear = clamp( ( al - 56.0 ) / 18.0, 0.0, 1.0 );
        float hb = 10.0 * fore * sqrt( max( 1.0 - rear * rear, 0.0 ) );
        float along = smoothstep( -1.5, 1.0, al ) * ( 1.0 - smoothstep( 72.0, 82.0, al ) );
        float skirt = along * exp( - max( ax - hb, 0.0 ) / ( 0.9 + 1.6 * uStorm ) );
        float vk = ( ax - 1.0 - al * 0.36 ) / ( 0.6 + max( al, 0.0 ) * 0.05 );
        float vee = step( 0.0, al ) * exp( - vk * vk ) * exp( - max( al, 0.0 ) / 46.0 );
        float wd = 6.5 + max( al - 70.0, 0.0 ) * 0.07;
        float wk = ( ax - wd ) / 1.6;
        float wake = smoothstep( 66.0, 76.0, al ) * exp( - max( al - 70.0, 0.0 ) / 150.0 ) * ( 0.55 * ( 1.0 - smoothstep( wd * 0.5, wd, ax ) ) + 0.6 * exp( - wk * wk ) );
        foam = max( foam, clamp( skirt * 1.1 + vee + wake, 0.0, 1.0 ) * smoothstep( 0.3, 0.62, n + 0.12 ) );
      }
      // Where she went through: the sea is still boiling.
      vec2 hd = vW.xz - vec2( 0.0, 20.0 );
      foam = max( foam, uChurn * exp( - dot( hd, hd ) / 900.0 ) * smoothstep( 0.34, 0.6, n ) );
      vec3 white = ( vec3( 0.16, 0.18, 0.195 ) + 0.24 * uMoonI * max( dot( N, uMoon ), 0.0 ) + 0.5 * uFlash ) * ( 0.6 + 0.7 * t3.b );
      col = mix( col, white, clamp( foam, 0.0, 0.92 ) );

      // Haze, taken from the sky at the horizon behind it, so there is no hard edge to the world.
      col = mix( col, skyCol( normalize( vec3( - V.x, 0.012, - V.z ) ), 0.0 ) * 0.9, 1.0 - exp( - vR * uFog ) );
      gl_FragColor = vec4( col, 1.0 );
    }`;

  // Smoke and steam: puffs that leave the pipe, grow and are left behind.
  const PUFF_VS = `
    attribute float aI;
    uniform float uT;
    uniform float uH;
    uniform float uLife;
    uniform float uRise;
    uniform float uGrow;
    uniform vec3 uSrc;
    uniform vec3 uWindV;
    varying float vK;
    varying vec2 vS;
    void main() {
      float k = fract( uT / uLife + aI );
      float a = k * uLife;
      vK = k;
      vS = position.xy;
      vec3 p = uSrc + uWindV * a + vec3( 0.0, uRise * pow( a + 0.001, 0.72 ), 0.0 );
      p += ( position - 0.5 ) * vec3( 1.0, 0.7, 1.0 ) * a * uGrow * 0.75;
      gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      gl_PointSize = min( ( 1.7 + a * uGrow ) * projectionMatrix[ 1 ][ 1 ] * uH * 0.5 / max( gl_Position.w, 0.5 ), 400.0 );
    }`;
  const PUFF_FS = `
    uniform sampler2D uNoise;
    uniform vec3 uCol;
    uniform float uA;
    uniform float uFlash;
    varying float vK;
    varying vec2 vS;
    void main() {
      vec2 d = gl_PointCoord - 0.5;
      float n = texture2D( uNoise, gl_PointCoord * 0.4 + vS ).b * 0.65 + texture2D( uNoise, gl_PointCoord * 1.1 + vS.yx ).a * 0.35;
      float b = 1.0 - smoothstep( 0.12, 0.5, length( d ) + ( n - 0.5 ) * 0.42 );
      float a = b * uA * smoothstep( 0.0, 0.05, vK ) * pow( 1.0 - vK, 1.4 );
      if ( a < 0.004 ) discard;
      vec3 c = uCol * ( 0.55 + 0.9 * clamp( 0.5 - d.y * 1.1 + ( n - 0.5 ) * 1.4, 0.0, 1.0 ) ) + 0.18 * uFlash;
      gl_FragColor = vec4( c, a );
    }`;
  // Water thrown by the bow, in the ship's own frame on the water. Half of it comes in bursts when she puts her
  // nose down, the rest fizzes along the stem all the time.
  const SPRAY_VS = `
    attribute float aI;
    uniform float uT;
    uniform float uH;
    uniform float uSpray;
    varying float vA;
    void main() {
      float burst = step( 0.42, aI );
      float per = burst > 0.5 ? ${SLAM.toFixed(1)} : 0.9 + position.x * 0.5;
      float off = burst > 0.5 ? position.x * 0.55 : aI * 17.0;
      float age = fract( ( uT - off ) / per ) * per;
      float life = burst > 0.5 ? 1.5 + position.z : 0.55 + position.y * 0.35;
      float e = fract( aI * 53.0 ) < 0.5 ? -1.0 : 1.0;
      float pw = burst > 0.5 ? uSpray : 0.35 + 0.3 * uSpray;
      float aft = position.y * ( burst > 0.5 ? 9.0 : 14.0 );
      vec3 p = vec3( e * ( 0.4 + aft * 0.42 ), 0.3 + position.z * 0.8, aft );
      vec3 v = vec3( e * ( 2.0 + 6.5 * position.z ) * pw, ( 3.0 + 12.0 * position.x * ( 1.0 - position.y * 0.6 ) ) * pw, 2.0 + 5.0 * position.y );
      p += v * age;
      p.y -= 4.6 * age * age;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
      float k = age / life;
      vA = k < 1.0 ? ( 1.0 - k ) * smoothstep( 0.0, 0.08, k ) * ( burst > 0.5 ? min( uSpray, 1.0 ) : 0.55 ) : 0.0;
      gl_PointSize = vA > 0.0 ? min( ( 0.5 + 2.2 * k * ( 0.4 + position.z ) ) * projectionMatrix[ 1 ][ 1 ] * uH * 0.5 / max( gl_Position.w, 0.5 ), 160.0 ) : 0.0;
    }`;
  const SPRAY_FS = `
    uniform sampler2D uNoise;
    uniform float uFlash;
    varying float vA;
    void main() {
      float n = texture2D( uNoise, gl_PointCoord * 0.7 + vA ).a;
      float a = ( 1.0 - smoothstep( 0.1, 0.5, length( gl_PointCoord - 0.5 ) + ( n - 0.5 ) * 0.5 ) ) * vA * 0.6;
      if ( a < 0.004 ) discard;
      gl_FragColor = vec4( vec3( 0.34, 0.37, 0.39 ) * ( 0.7 + 0.6 * n ) + 0.4 * uFlash, a );
    }`;
  // The bone in her teeth: two sheets of water that climb the stem and roll away along her sides.
  const BONE_VS = `
    uniform float uT;
    uniform float uBow;
    varying vec2 vQ;
    ${WAVE}
    void main() {
      // position: x along (0..1), y out from the plating (0..1), z which side.
      float a = position.x * 30.0;
      float hb = 10.0 * ( 1.0 - pow( 1.0 - clamp( a / 34.0, 0.0, 1.0 ), 1.8 ) );
      float up = uBow * smoothstep( -0.6, 1.8, a ) * exp( - a / 11.0 );
      float o = position.y;
      vec3 p = vec3( position.z * ( hb + 0.1 + o * ( 0.8 + a * 0.15 + up * 0.5 ) ), 0.0, a - 0.5 );
      vec4 w = modelMatrix * vec4( p, 1.0 );
      float lip = pow( 1.0 - o, 1.5 ) + 0.28 * sin( o * 3.1416 ) * exp( - a / 9.0 );
      w.y = gerst( w.xz, distance( cameraPosition.xz, w.xz ) ).y + up * lip * ( 0.86 + 0.14 * sin( a * 1.7 - uT * 7.0 + position.z ) ) - 0.02 - 0.1 * o;
      vQ = vec2( a, o );
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const BONE_FS = `
    uniform sampler2D uNoise;
    uniform float uT;
    uniform float uFlash;
    uniform float uBow;
    varying vec2 vQ;
    void main() {
      float n = texture2D( uNoise, vec2( vQ.x * 0.07 - uT * 0.55, vQ.y * 0.35 + vQ.x * 0.02 ) ).b * 0.6 + texture2D( uNoise, vec2( vQ.x * 0.21 - uT * 1.1, vQ.y * 0.9 ) ).a * 0.4;
      float edge = ( 1.0 - smoothstep( 0.45, 1.0, vQ.y + ( n - 0.5 ) * 0.8 ) ) * ( 1.0 - smoothstep( 14.0, 30.0, vQ.x + n * 8.0 ) );
      float a = edge * smoothstep( 0.3, 0.6, n + 0.22 * exp( - vQ.x / 6.0 ) ) * min( uBow, 1.0 );
      if ( a < 0.01 ) discard;
      gl_FragColor = vec4( vec3( 0.3, 0.33, 0.35 ) * ( 0.45 + 0.9 * n ) + 0.4 * uFlash, a * 0.92 );
    }`;
  // Lamps: a hard core and a wide soft bloom, as a bare filament does to old stock. Also the lights along the shore.
  const GLOW_VS = `
    attribute vec2 aS;
    attribute vec3 aC;
    uniform float uH;
    uniform float uT;
    uniform float uGlow;
    varying vec3 vC;
    void main() {
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      float px = aS.x * projectionMatrix[ 1 ][ 1 ] * uH * 0.5 / max( gl_Position.w, 0.5 );
      gl_PointSize = clamp( px * ( 0.5 + 0.5 * min( uGlow, 2.0 ) ), aS.y * uH / 384.0, 420.0 );
      vC = aC * uGlow * ( 0.85 + 0.15 * sin( uT * 9.0 + position.x * 7.0 + position.z ) );
    }`;
  const GLOW_FS = `
    varying vec3 vC;
    void main() {
      float r = length( gl_PointCoord - 0.5 ) * 2.0;
      float a = 1.0 - smoothstep( 0.05, 0.16, r ) + 0.24 * pow( max( 1.0 - r, 0.0 ), 3.0 );
      gl_FragColor = vec4( vC * a, 1.0 );
    }`;
  const RAIN_VS = `
    attribute float aI;
    uniform float uT;
    uniform vec2 uDir;
    varying float vE;
    void main() {
      vec3 bx = vec3( 34.0, 20.0, 34.0 );
      vec3 v = vec3( 3.0, -21.0, -7.0 );
      vec3 p = ( fract( position + v * uT / bx ) - 0.5 ) * bx;
      p += cameraPosition + vec3( uDir.x, 0.0, uDir.y ) * 19.0 + v * 0.045 * aI;
      vE = aI;
      gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
    }`;
  const RAIN_FS = `
    uniform float uRain;
    uniform float uFlash;
    varying float vE;
    void main() { gl_FragColor = vec4( vec3( 0.42, 0.46, 0.5 ) + uFlash, uRain * ( 0.05 + 0.3 * vE ) ); }`;

  const PASS_VS = `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
  // The print. Everything here is worked in light (linear); the target it is drawn to stores it as sRGB.
  const PRINT_FS = `
    varying vec2 vUv;
    uniform sampler2D tScene;
    uniform sampler2D tCard;
    uniform sampler2D tCloth;
    uniform sampler2D tHoles;
    uniform sampler2D uNoise;
    uniform vec2 uWeave;
    uniform float uSeed;
    uniform float uLit;
    uniform float uPic;
    uniform float uExpo;
    uniform float uFlick;
    uniform float uCard;
    uniform float uWarm;
    uniform float uLeader;
    uniform float uSweep;
    uniform float uRoll;
    uniform float uBurn;
    uniform float uCue;
    uniform float uWhite;
    uniform float uWear;
    uniform float uOpen;
    const vec2 ASP = vec2( 2.667, 1.0 );
    float h12( vec2 p ) {
      vec3 q = fract( vec3( p.xyx ) * 0.1031 );
      q += dot( q, q.yzx + 33.33 );
      return fract( ( q.x + q.y ) * q.z );
    }
    float h1( float n ) { return fract( sin( n * 91.17 + uSeed * 7.13 ) * 4375.85 ); }
    float silver( vec3 c ) { return dot( c, vec3( 0.34, 0.48, 0.18 ) ); }
    // 1 within a of zero, 0 beyond b.
    float within( float v, float a, float b ) { return 1.0 - smoothstep( a, b, abs( v ) ); }
    void main() {
      vec3 cloth = texture2D( tCloth, vUv ).rgb;
      // Once she is through there is no cloth in the way of the sea.
      float hole = mix( texture2D( tHoles, vUv ).r, 1.0, uOpen );
      if ( uLit < 0.5 ) { gl_FragColor = vec4( cloth * hole, 1.0 ); return; }
      vec2 px = gl_FragCoord.xy;
      vec2 uv = vUv + uWeave;
      float rolling = step( 0.0005, abs( uRoll ) );
      uv = vec2( clamp( uv.x, 0.0, 1.0 ), mix( clamp( uv.y, 0.0, 1.0 ), fract( uv.y + uRoll ), rolling ) );
      float bar = rolling * within( min( uv.y, 1.0 - uv.y ), 0.018, 0.03 );
      vec2 q = ( uv - 0.5 ) * ASP;
      float rr = dot( q, q );

      // The picture through an old lens: sharp in the middle, soft at the sides, and light creeping out of anything bright.
      float x = silver( textureLod( tScene, uv, 0.25 + 1.3 * smoothstep( 0.2, 1.9, rr ) ).rgb );
      vec2 j = vec2( h12( px + uSeed ), h12( px.yx + uSeed + 7.7 ) ) - 0.5;
      float hal = 0.0;
      for ( int i = 0; i < 4; i ++ ) {
        vec2 o = vec2( i < 2 ? -1.0 : 1.0, ( i == 0 || i == 2 ) ? -1.0 : 1.0 );
        hal += max( silver( textureLod( tScene, uv + ( o * 0.5 + j ) * vec2( 0.007, 0.018 ), 3.0 ).rgb ) - 0.16, 0.0 ) * 0.16;
        hal += max( silver( textureLod( tScene, uv + ( o * 0.6 + j ) * vec2( 0.028, 0.075 ), 5.0 ).rgb ) - 0.09, 0.0 ) * 0.14;
      }
      x = ( x + hal ) * uExpo * uPic;
      // Silver: a soft shoulder, a toe that holds its blacks.
      x = 1.0 - exp( - x * 1.25 );
      x = mix( x, x * x * ( 3.0 - 2.0 * x ), 0.55 );

      float card = texture2D( tCard, uv ).r;
      if ( uLeader > 0.5 ) {
        // Leader: the clock hand sweeps the grey.
        float a = atan( q.x, q.y );
        a = a < 0.0 ? a + 6.28318 : a;
        float r = length( q );
        x = 0.33 - 0.17 * step( a, uSweep * 6.28318 );
        x = mix( x, 0.72, max( within( r - 0.36, 0.0024, 0.006 ), within( r - 0.42, 0.0024, 0.006 ) ) );
        x = mix( x, 0.07, max( within( q.x, 0.002, 0.0045 ), within( q.y, 0.002, 0.0045 ) ) );
        x = mix( x, 0.012, card );
      } else {
        x = mix( x, 0.8, clamp( card * uCard, 0.0, 1.0 ) );
      }

      // Wear. Grain sits in the middle greys; dust and hairs last one frame; scratches run on and wander.
      float g = ( h12( floor( px / 1.35 ) + uSeed * 1.7 ) - 0.5 ) * 0.62 + ( h12( px * 0.93 + uSeed * 3.1 ) - 0.5 ) * 0.38;
      x += g * ( 0.012 + 0.26 * x * ( 1.0 - 0.7 * x ) );
      for ( int i = 0; i < 6; i ++ ) {
        float k = float( i );
        vec2 d = q - ( vec2( h1( k + 1.0 ), h1( k + 11.0 ) ) - 0.5 ) * ASP;
        float an = h1( k + 41.0 ) * 6.28;
        d = vec2( d.x * cos( an ) + d.y * sin( an ), ( d.y * cos( an ) - d.x * sin( an ) ) * 1.8 );
        float sz = 0.0016 + 0.0075 * pow( h1( k + 21.0 ), 5.0 );
        float spot = within( length( d ), sz * 0.5, sz ) * step( 0.45, h1( k + 31.0 ) ) * min( uWear, 1.0 );
        x = mix( x, i < 4 ? x * 0.25 : 0.7, spot * 0.75 );
      }
      if ( h1( 61.0 ) < 0.09 * uWear ) {
        vec2 d = q - ( vec2( h1( 62.0 ), h1( 63.0 ) ) - 0.5 ) * ASP;
        float hair = d.y - d.x * d.x * ( 4.0 * h1( 64.0 ) + 2.0 ) - d.x * ( h1( 65.0 ) - 0.5 );
        x *= 1.0 - 0.7 * within( hair, 0.001, 0.0035 ) * step( abs( d.x ), 0.13 );
      }
      for ( int i = 0; i < 2; i ++ ) {
        float k = float( i );
        float slow = floor( uSeed * 0.02 + k * 0.5 );
        float on = step( 0.45, fract( sin( slow * 12.9 + k * 4.7 ) * 437.5 ) );
        float at = fract( sin( slow * 78.2 + k * 9.1 ) * 437.5 );
        float gap = smoothstep( 0.35, 0.6, textureLod( uNoise, vec2( at, uv.y * 0.7 + uSeed * 0.13 ), 0.0 ).b );
        x += on * gap * uWear * 0.11 * within( uv.x - at - 0.002 * sin( uv.y * 5.0 + uSeed * 0.31 ), 0.0003, 0.0011 ) * ( i == 0 ? 1.0 : -0.7 );
      }
      // Change-over mark, top right.
      float cue = length( ( uv - vec2( 0.945, 0.885 ) ) * ASP );
      x = mix( x, 0.92, uCue * ( 1.0 - smoothstep( 0.024, 0.03, cue ) ) );
      x = mix( x, 0.02, uCue * within( cue - 0.031, 0.0024, 0.006 ) );

      // Shutter and lamp, the fall-off towards the corners, the soft edge of the gate.
      x *= uFlick * ( 1.0 - 0.5 * smoothstep( 0.15, 2.0, rr ) );
      float gate = length( min( 0.5 * ASP - abs( q ) - 0.05, 0.0 ) ) - 0.05;
      x *= mix( 1.0 - smoothstep( -0.008, 0.004, gate ), 1.0, rolling );
      x = mix( x, 0.004, bar );
      x = max( x, 0.0 ) + 0.0035;

      // The stock's own colour: cold in the shadows, near neutral in the lights; amber where the reel is tinted.
      vec3 cold = mix( vec3( 0.70, 0.90, 1.16 ), vec3( 0.95, 1.0, 1.02 ), smoothstep( 0.0, 0.5, x ) );
      vec3 warm = mix( vec3( 1.1, 0.84, 0.56 ), vec3( 1.06, 0.97, 0.78 ), smoothstep( 0.1, 0.8, x ) );
      vec3 col = x * mix( cold, warm, uWarm ) + uWhite;

      // Stuck in the gate, the film cooks: it blisters, browns, chars along an edge that crawls, and lets the bare lamp through.
      if ( uBurn > 0.0 ) {
        float n = textureLod( uNoise, vUv * vec2( 0.9, 0.34 ) + 0.17, 0.0 ).b;
        float f = textureLod( uNoise, vUv * vec2( 3.4, 1.3 ) + uBurn * 0.05, 0.0 ).b;
        float d = uBurn * uBurn * 2.3 + uBurn * 0.8 - 1.0 - length( ( vUv - vec2( 0.56, 0.46 ) ) * ASP * vec2( 0.86, 1.1 ) ) + ( n - 0.5 ) * 0.62 + ( f - 0.5 ) * 0.17;
        // Blisters: cells of trapped gas swelling ahead of the edge.
        vec2 cp = vUv * ASP * 17.0 + ( f - 0.5 ) * 1.4;
        vec2 ci = floor( cp );
        vec2 cf = fract( cp );
        float cell = 9.0;
        for ( int yy = -1; yy <= 1; yy ++ ) {
          for ( int xx = -1; xx <= 1; xx ++ ) {
            vec2 o = vec2( float( xx ), float( yy ) );
            vec2 w = vec2( h12( ci + o + 3.1 ), h12( ci.yx + o.yx + 19.7 ) );
            cell = min( cell, length( o + w - cf ) );
          }
        }
        float heat = smoothstep( -0.62, -0.03, d );
        col = mix( col, col * vec3( 1.25, 0.72, 0.36 ) + vec3( 0.09, 0.035, 0.006 ), heat );
        col *= 1.0 + heat * ( ( 1.0 - smoothstep( 0.1, 0.62, cell ) ) * 0.9 - 0.45 );
        col += vec3( 0.8, 0.5, 0.22 ) * heat * ( 1.0 - smoothstep( 0.05, 0.2, cell ) ) * 0.35;
        col = mix( col, vec3( 0.035, 0.012, 0.004 ), smoothstep( -0.11, -0.035, d ) * 0.96 );
        col = mix( col, vec3( 1.05, 0.52, 0.16 ), smoothstep( -0.008, 0.008, d ) );
        col = mix( col, vec3( 1.0, 0.98, 0.93 ), smoothstep( 0.006, 0.05, d ) );
      }

      // Thrown on an old cloth: its stains and seams stay put while the picture moves.
      col *= mix( vec3( 1.0 ), min( cloth / vec3( 0.42, 0.40, 0.35 ), vec3( 1.15 ) ), 0.5 - 0.5 * uOpen );
      gl_FragColor = vec4( clamp( col, 0.0, 1.0 ) * hole, 1.0 );
    }`;

  // ---- The cutting copy ---------------------------------------------------------------------------
  // [starts at, shot, the shot's own clock at that moment]. Shots are written against the match clock of the full
  // reel, so the loop can use any piece of any of them.
  const REEL = [
    [0, 'leader', 0], [3.3, 'title', 3.3], [8.2, 'side', 8.2], [17.4, 'low', 17.4], [22.4, 'card1', 22.4], [25.0, 'saloon', 25.0],
    [30.4, 'stern', 30.4], [35.6, 'wide', 35.6], [41.0, 'card2', 41.0], [43.4, 'turn', 43.4], [74, 'sea', 74],
  ];
  const LOOP = [
    [0, 'leader', 0], [3.3, 'title', 3.3], [8.2, 'side', 9.6], [13.4, 'low', 18.0], [17.0, 'saloon', 25.8],
    [20.2, 'stern', 30.9], [23.0, 'card2', 41.0], [25.4, 'turn', 64.6], [31.2, 'jam', 70.4],
  ];
  const JAM = 31.2, BURN = 32.2, OUT = 35.5;
  const CUES = { r: [39.7, 40.55], l: [21.6, 22.5] };

  // The turn and the run at the camera, one take from 43.4 to 74: her course is integrated once, back from the
  // end (her stem 3.2 m from the lens at 74), so position and heading always agree.
  const T0 = 43.4, T1 = 74, STEP = 0.1;
  let course = null;
  const swing = (t) => (Math.PI / 2) * (1 - ease(50, 62.8, t));        // 90 degrees: side on. 0: bow on.
  const speed = (t) => lerp(10.5, 13, ease(50, 64, t)) + 3 * ease(64, 74, t);
  function plot() {
    if (course) return course;
    const n = Math.round((T1 - T0) / STEP), c = new Float32Array((n + 1) * 2);
    let x = 0, z = 3.2 + SHIP / 2;
    c[n * 2] = x; c[n * 2 + 1] = z;
    for (let i = n - 1; i >= 0; i--) {
      const t = T0 + (i + 0.5) * STEP, a = swing(t), v = speed(t) * STEP;
      x += Math.sin(a) * v; z += Math.cos(a) * v;                      // she moves by (-sin, -cos); this runs backwards
      c[i * 2] = x; c[i * 2 + 1] = z;
    }
    return (course = c);
  }

  // When the sky lights up, on the shots' clock: a few set strokes, then one in most slots of 8.5 s for good.
  // Leaves how bright in FLASH.k and which stroke in FLASH.seed.
  const STROKES = [57.4, 61.9, 66.3, 69.5, 71.7, 73.1], FLASH = { k: 0, seed: 0 };
  function strike(t, t0, seed) {
    const e = t - t0;
    if (e < 0 || e > 1.4) return;
    const k = Math.exp(-e * 7) + (e > 0.21 ? 0.75 * Math.exp(-(e - 0.21) * 8) : 0);
    if (k > FLASH.k) { FLASH.k = k; FLASH.seed = seed; }
  }
  function flash(t) {
    FLASH.k = 0; FLASH.seed = 0;
    for (let i = 0; i < STROKES.length; i++) strike(t, STROKES[i], i + 1);
    if (t >= T1) { const n = Math.floor((t - T1) / 8.5); if (hash(n * 3.7 + 1) < 0.8) strike(t, T1 + n * 8.5 + 1.5 + hash(n + 50) * 5.5, 10 + n); }
    return FLASH;
  }

  class Film {
    // opts.cloth: a painted canvas of the bare screen. opts.holes: a canvas, white, with what is shot out of it dark.
    constructor(THREE, opts) {
      this.THREE = THREE;
      this.bright = 0;
      this.tint = new THREE.Color(1, 1, 1);
      this.lit = false; this.dirty = true;
      this.frame = -1; this.key = '';
      this.shotName = ''; this.shotT = 0; this.reshoot = false;   // what the camera has to shoot, and when
      this.cardKey = '';
      this.level = 0; this.warm = false;
      const sRGB = THREE.SRGBColorSpace;
      // Both targets are sRGB textures: the GPU encodes on writing and decodes on reading, so shaders only ever see
      // light, and 8 bits are enough even in the shadows.
      this.shot = new THREE.WebGLRenderTarget(W0, H0, { samples: 4, colorSpace: sRGB, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      this.out = new THREE.WebGLRenderTarget(W0, H0, { depthBuffer: false, colorSpace: sRGB, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      this.tex = this.out.texture;
      const plain = (c, color) => { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = sRGB; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
      this.cloth = plain(opts.cloth, true);
      this.holes = plain(opts.holes, false);
      this.cardC = canvas(W0, H0);
      this.cardTex = plain(this.cardC, false);
      this.noise = this.makeNoiseTex();
      this.build();
      const u = (v) => ({ value: v });
      this.pass = new THREE.ShaderMaterial({
        vertexShader: PASS_VS, fragmentShader: PRINT_FS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
        uniforms: {
          tScene: u(this.shot.texture), tCard: u(this.cardTex), tCloth: u(this.cloth), tHoles: u(this.holes), uNoise: u(this.noise),
          uWeave: u(new THREE.Vector2()), uSeed: u(0), uLit: u(0), uPic: u(1), uExpo: u(2.6), uFlick: u(1), uCard: u(0), uWarm: u(0), uLeader: u(0),
          uSweep: u(0), uRoll: u(0), uBurn: u(0), uCue: u(0), uWhite: u(0), uWear: u(1), uOpen: u(0),
        },
      });
      this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.pass);
      this.quad.frustumCulled = false;
      this.quadScene = new THREE.Scene();
      this.quadScene.add(this.quad);
      this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.drawCard('blank');
    }

    // r, g: the slope of one noise field; b, a: two more, coarse and fine. All tile.
    makeNoiseTex() {
      const THREE = this.THREE, N = 256, d = new Uint8Array(N * N * 4), a = makeNoise(501), b = makeNoise(502), c = makeNoise(503), h = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = a.fbm(x / N * 9, y / N * 9, 9, 4);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = (y * N + x) * 4, x1 = (x + 1) % N, y1 = ((y + 1) % N) * N;
        d[k] = clamp01(0.5 + (h[y * N + x] - h[y * N + x1]) * 9) * 255;
        d[k + 1] = clamp01(0.5 + (h[y * N + x] - h[y1 + x]) * 9) * 255;
        d[k + 2] = clamp01((b.fbm(x / N * 6, y / N * 6, 6, 5) - 0.5) * 1.9 + 0.5) * 255;
        d[k + 3] = clamp01((c.fbm(x / N * 17, y / N * 17, 17, 4) - 0.5) * 1.9 + 0.5) * 255;
      }
      const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true; t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    }

    // ---- The set ----
    build() {
      const THREE = this.THREE, scene = (this.scene = new THREE.Scene()), u = (v) => ({ value: v });
      this.cam = new THREE.PerspectiveCamera(24, W0 / H0, 0.4, 6000);
      this.cam.rotation.order = 'YXZ';
      const wave = [], ph = [];
      this.trains = TRAIN.map((w) => {
        const k = TAU / w[0], dx = Math.sin(w[3]), dz = -Math.cos(w[3]);
        wave.push(new THREE.Vector4(dx, dz, k, 0)); ph.push(new THREE.Vector2());
        return { k, dx, dz, w: Math.sqrt(9.8 * k), a: 0, q: 0, p: 0 };
      });
      const U = (this.U = {
        uWave: u(wave), uPh: u(ph), uNoise: u(this.noise), uT: u(0), uH: u(H0), uDir: u(new THREE.Vector2(0, 1)),
        uMoon: u(new THREE.Vector3(0, 0.2, 1).normalize()), uMoonI: u(1), uHor: u(new THREE.Vector3()), uZen: u(new THREE.Vector3()), uCover: u(0.5), uDrift: u(new THREE.Vector2()),
        uFlash: u(0), uBolt: u(new THREE.Vector3(0, 0.1, 1).normalize()), uSeedB: u(0), uShore: u(1),
        uShip: u(new THREE.Vector4(0, 0, 0, -1)), uShipOn: u(1), uLamp: u(1), uStorm: u(0), uChurn: u(0), uFog: u(0.0012),
        uSpray: u(0), uBow: u(0), uRain: u(0),
      });
      // Everything reads the same clock and the same weather: the uniform objects themselves are shared.
      const mat = (vs, fs, o, own) => new THREE.ShaderMaterial(Object.assign({ vertexShader: vs, fragmentShader: fs, uniforms: Object.assign({}, U, own || {}) }, o || {}));
      const add = (m, order, parent) => { m.frustumCulled = false; m.renderOrder = order; (parent || scene).add(m); return m; };
      const soft = { transparent: true, depthWrite: false }, glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

      add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat(SKY_VS, SKY_FS, { side: THREE.BackSide, depthTest: false, depthWrite: false })), -10);
      // The sea: a fan of rings that travels with the lens, fine at its feet and coarse at the horizon.
      {
        const NR = 236, NA = 128, pos = new Float32Array((NR + 1) * (NA + 1) * 3), idx = new Uint32Array(NR * NA * 6);
        let k = 0;
        for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) { pos[k++] = 0.5 * Math.pow(1.0385, i); pos[k++] = (j / NA - 0.5) * 2.1; pos[k++] = 0; }
        k = 0;
        for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx[k++] = a; idx[k++] = b; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = b; idx[k++] = b + 1; }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
        add(new THREE.Mesh(g, mat(SEA_VS, SEA_FS, { side: THREE.DoubleSide })), 1);
      }
      // The ship: the same model as in the hall, floated at her marks.
      this.ferry = model(THREE);
      this.hull = new THREE.Group();
      this.hull.rotation.order = 'YXZ';
      this.ferry.root.scale.set(SX, SX, SZ);
      this.ferry.root.position.set(0, -DRAFT, -SHIP / 2);
      this.hull.add(this.ferry.root);
      scene.add(this.hull);
      // What the bow throws up moves with her but stays level with the sea.
      this.water = new THREE.Group();
      scene.add(this.water);
      const r = RH.rng(77);
      const cloud = (n) => {
        const p = new Float32Array(n * 3), i1 = new Float32Array(n);
        for (let i = 0; i < n; i++) { p[i * 3] = r(); p[i * 3 + 1] = r(); p[i * 3 + 2] = r(); i1[i] = (i + r() * 0.6) / n; }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aI', new THREE.BufferAttribute(i1, 1));
        return g;
      };
      {
        const pos = [], idx = [], A = 40, B = 7;
        for (const e of [1, -1]) {
          const o = pos.length / 3;
          for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) pos.push(Math.pow(i / A, 1.5), j / B, e);
          for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = o + i * (B + 1) + j, b = a + B + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
        add(new THREE.Mesh(g, mat(BONE_VS, BONE_FS, Object.assign({ side: THREE.DoubleSide }, soft))), 4, this.water);
        add(new THREE.Points(cloud(760), mat(SPRAY_VS, SPRAY_FS, soft)), 6, this.water);
      }
      const puffs = (n, order, life, rise, grow, col) => add(new THREE.Points(cloud(n), mat(PUFF_VS, PUFF_FS, soft, { uLife: u(life), uRise: u(rise), uGrow: u(grow), uSrc: u(new THREE.Vector3()), uWindV: u(new THREE.Vector3()), uCol: u(new THREE.Vector3(col[0], col[1], col[2])), uA: u(0.5) })), order);
      this.smoke = puffs(120, 3, 9, 2.2, 1.5, [0.03, 0.033, 0.037]);
      this.steam = puffs(60, 5, 1.5, 6, 3.4, [0.36, 0.385, 0.4]);
      // Points of light: [x, y, z, size m, least size px, r, g, b].
      const glow = (list, parent) => {
        const g = new THREE.BufferGeometry(), p = [], s = [], c = [];
        for (const q of list) { p.push(q[0], q[1], q[2]); s.push(q[3], q[4]); c.push(q[5], q[6], q[7]); }
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 2)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3));
        return add(new THREE.Points(g, mat(GLOW_VS, GLOW_FS, glowing, { uGlow: u(1) })), 7, parent);
      };
      // Masthead and searchlight glare; the coloured ones only glow. Each stands a hand clear of its lantern.
      const hue = [[1, 0.9, 0.7], [1, 0.2, 0.12], [0.25, 1, 0.6]], wide = [9, 4, 4, 15, 4];
      this.lamps = glow(this.ferry.lamps.map(([x, y, z, k], i) => [x, y, z + (i === 4 ? 0.12 : -0.12), wide[i], 3, ...hue[k].map((v) => v * (k ? 0.45 : 0.8))]), this.ferry.root);
      const shore = [];
      for (let i = 0; i < 150; i++) {
        const a = r() * TAU, d = 700 + Math.pow(r(), 0.7) * 2400, k = 0.25 + r() * 0.75, y = 3 + r() * r() * d * 0.014;
        if (r() > 0.62 + 0.38 * Math.sin(a * 3 + 1)) continue;         // they gather in three towns
        shore.push([Math.sin(a) * d, y, Math.cos(a) * d, 5, 1.6 + k * 1.8, k * 0.8, k * 0.62, k * 0.4]);
      }
      this.shore = glow(shore, scene);
      {
        const n = 900, p = new Float32Array(n * 6), e = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) { const a = [r(), r(), r()]; for (let k = 0; k < 2; k++) { p.set(a, i * 6 + k * 3); e[i * 2 + k] = k; } }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aI', new THREE.BufferAttribute(e, 1));
        this.rain = add(new THREE.LineSegments(g, mat(RAIN_VS, RAIN_FS, soft)), 8);
      }
      // Three lights, always the same three: the lamp the cameraman would have used, the moon, and the sky. No shadows.
      this.fill = new THREE.DirectionalLight(0xdfe9ff, 1);
      this.rim = new THREE.DirectionalLight(0xe8f0ff, 1);
      this.hemi = new THREE.HemisphereLight(0x8a9cb8, 0x10141a, 0.3);
      scene.add(this.fill, this.fill.target, this.rim, this.rim.target, this.hemi);
      this.S = { eye: new THREE.Vector3(), look: new THREE.Vector3(), moon: new THREE.Vector3(), key: new THREE.Vector3() };
    }

    // ---- The sea, in numbers ----
    setSea(t, storm) {
      const W = this.U.uWave.value, P = this.U.uPh.value;
      for (let i = 0; i < 6; i++) {
        const w = this.trains[i];
        w.a = lerp(TRAIN[i][1], TRAIN[i][2], storm); w.q = w.a * STEEP; w.p = (w.w * t) % TAU;
        W[i].w = w.a; P[i].set(w.p, w.q);
      }
    }
    // How high the sea stands at a place (the crests lean, so the place is closed in on).
    seaAt(x, z) {
      let px = x, pz = z, y = 0;
      for (let k = 0; k < 3; k++) {
        let dx = 0, dz = 0; y = 0;
        for (const w of this.trains) { const f = w.k * (w.dx * px + w.dz * pz) - w.p, c = w.q * Math.cos(f); dx += c * w.dx; dz += c * w.dz; y += w.a * Math.sin(f); }
        px = x - dx; pz = z - dz;
      }
      return y;
    }

    // ---- The shots: each sets the stage at its own time t (the match clock of the full reel) ----
    // on: she is in it; x, z amidships; hx, hz her heading; v her speed; float: the lens rides this far above the water.
    stage(name, t) {
      const S = this.S, eye = S.eye, look = S.look;
      S.on = 1; S.x = 0; S.z = 0; S.hx = -1; S.hz = 0; S.v = 9; S.storm = 0; S.fov = 24; S.roll = 0; S.float = -1; S.moonI = 1; S.cover = 0.52;
      S.keyI = 1.5; S.rimI = 2.6; S.hemi = 0.42; S.expo = 2.6; S.shore = 1; S.glare = 0.9; S.steam = 0; S.rain = 0; S.churn = 0; S.bright = 0.3; S.pic = 1; S.shake = 0; S.bow = 1.1;
      S.moon.set(0.27, 0.15, 0.95); S.key.set(-0.5, 0.55, -0.7);
      if (name === 'title') {
        // Nothing but water and the moon.
        const u = (t - 3.3) / 4.9;
        S.on = 0; S.storm = 0.05; eye.set(0, 2.6 + u * 1.2, -400); look.set(12, 3.5 + u * 2, -300); S.fov = 27;
        S.moon.set(-0.2, 0.175, 0.95); S.cover = 0.5; S.pic = 0.85 * ease(3.3, 4.5, t) * (1 - ease(7.75, 8.15, t)); S.bright = 0.06 + 0.2 * S.pic;
      } else if (name === 'side') {
        // The long one: she comes into her own light, the lens falls back along her side.
        const u = (t - 8.2) / 9.2;
        S.x = 200 - 9 * (t - 8.2); S.z = 118; S.storm = 0.08;
        eye.set(S.x - lerp(20, -15, ease(0, 1, u)), lerp(4.4, 6.2, u), 0); look.set(eye.x + lerp(4, -2, u), 9.6, 118); S.fov = lerp(21, 18.5, u);
        S.bright = 0.31;
      } else if (name === 'low') {
        // Down on the water; the stem comes in from the left and the plating goes by like a wall.
        const d = t - 17.4, u = d / 5;
        S.x = 62 + SHIP / 2 - 15 * d; S.z = 27; S.v = 15; S.storm = 0.14; S.bow = 1.9;
        eye.set(0, 1.5, 0); S.float = 1.35; look.set(lerp(26, 12, u), lerp(4.5, 7, u), 24); S.fov = lerp(33, 37, u);
        S.moon.set(0.72, 0.2, 0.66); S.key.set(-0.2, 0.35, -0.9); S.keyI = 2.7; S.rimI = 3.2; S.roll = 0.012 * Math.sin(t * 1.3); S.bright = 0.25;
      } else if (name === 'saloon') {
        // Along the lit windows, close enough to see in. Nobody looks round.
        const d = t - 25, a = 27.5 + 3.5 * d;                   // how far aft of the stem the lens is
        S.x = -9 * d; S.z = 18.5; S.storm = 0.1;
        eye.set(S.x - SHIP / 2 + a, 10.9, 0); look.set(eye.x - 1.6, 10.5, 12); S.fov = 27; S.rimI = 1.2; S.keyI = 0.7; S.hemi = 0.3; S.expo = 2.2;
        S.moon.set(0.6, 0.3, 0.74); S.bright = 0.4;
      } else if (name === 'stern') {
        // Left behind in her wake.
        const d = t - 30.4, u = d / 5.2;
        S.hx = 0; S.hz = 1; S.x = 1.5; S.z = 24 + SHIP / 2 + 3.2 * d; S.storm = 0.2;
        eye.set(-3, 3, 0); S.float = 2.7; look.set(1, lerp(6.5, 8.5, u), 40); S.fov = 33; S.roll = 0.015 * Math.sin(t * 1.1);
        S.moon.set(-0.3, 0.24, 0.92); S.key.set(0.5, 0.4, -0.75); S.keyI = 1.7; S.bright = 0.31;
      } else if (name === 'wide') {
        // High up and a long way off: how small she is, and what is coming up behind.
        const u = (t - 35.6) / 5.4;
        S.hx = -0.94; S.hz = 0.34; S.x = 46 - 8 * (t - 35.6); S.z = 330; S.storm = lerp(0.2, 0.34, u);
        eye.set(0, lerp(46, 64, u), 0); look.set(lerp(6, -6, u), 14, 330); S.fov = 23; S.moon.set(0.1, 0.17, 0.98); S.cover = lerp(0.5, 0.43, u); S.moonI = 1.15; S.bright = 0.33;
      } else if (name === 'turn') {
        // One take. Side on in a rising sea; then the bow comes round, and keeps coming.
        const c = plot(), last = c.length / 2 - 1, i = clamp01((t - T0) / (T1 - T0)) * last, i0 = Math.min(last - 1, Math.floor(i)), f = i - i0, a = swing(t);
        S.x = lerp(c[i0 * 2], c[i0 * 2 + 2], f); S.z = lerp(c[i0 * 2 + 1], c[i0 * 2 + 3], f);
        S.hx = -Math.sin(a); S.hz = -Math.cos(a); S.v = speed(t);
        S.storm = lerp(0.34, 0.66, ease(T0, 50, t)) + 0.2 * ease(50, 64, t) + 0.14 * ease(64, 74, t);
        const near = ease(55, 64, t), run = ease(64, 74, t);
        eye.set(0, 0, 0); S.float = lerp(6.5, 2.1, ease(52, 68, t));
        look.set(lerp(S.x, S.x + S.hx * SHIP / 2, near), lerp(8, 6.2, run), Math.max(24, lerp(S.z, S.z + S.hz * SHIP / 2, near)));
        S.fov = lerp(11.5, 25, ease(46, 64, t)) + 9 * ease(66, 74, t);
        S.moon.set(0.15, 0.16, 0.97); S.cover = lerp(0.42, 0.31, ease(T0, 60, t)); S.moonI = lerp(0.95, 0.6, ease(48, 66, t));
        S.key.set(-0.45, 0.5, -0.75); S.keyI = lerp(1.5, 3.4, run); S.rimI = 2.2; S.shore = 1 - ease(46, 58, t);
        S.rain = ease(49, 60, t); S.bow = lerp(1.6, 4.6, ease(52, 72, t)); S.glare = lerp(0.9, 2.4, ease(58, 73, t));
        // Two blasts on the whistle: a short one, and one that does not stop.
        S.steam = ease(63.6, 63.9, t) * (1 - ease(66.1, 66.6, t)) + ease(70.2, 70.5, t);
        S.shake = 0.25 * ease(60, 68, t) + 0.9 * Math.pow(clamp01((t - 67) / 7), 2); S.roll = 0.03 * Math.sin(t * 0.9) * ease(48, 60, t);
        S.expo = lerp(2.7, 3, near); S.bright = 0.27 + 0.05 * near + 0.24 * run * run;
      } else {
        // After her: the sea itself, just over the lip of the screen, for as long as the match lasts.
        const e = t - T1;
        S.on = 0; S.storm = 1; eye.set(0, 0, 0); S.float = 2.0 + 0.6 * Math.sin(t * 0.23);
        look.set(5 * Math.sin(t * 0.11), 2.6 + 1.6 * Math.sin(t * 0.47), 40); S.fov = 38; S.roll = 0.045 * Math.sin(t * 0.61) + 0.02 * Math.sin(t * 1.27);
        S.moon.set(0.2, 0.2, 0.95); S.moonI = 0.6; S.cover = 0.31; S.shore = 0; S.rain = 1; S.churn = Math.exp(-e / 5); S.expo = 3; S.shake = 0.25 + 1.2 * Math.exp(-e * 1.2); S.bright = 0.29;
      }
    }

    // Puts what the stage says in front of the lens.
    pose(t) {
      const S = this.S, U = this.U, st = S.storm, fl = flash(t);
      this.setSea(t, st);
      U.uT.value = t % 740;                       // a whole number of slams, so the bursts never skip
      U.uStorm.value = st; U.uFlash.value = fl.k; U.uSeedB.value = hash(fl.seed * 1.3); U.uChurn.value = S.churn;
      const ba = (hash(fl.seed * 2.9 + 4) - 0.5) * 0.7;
      U.uBolt.value.set(Math.sin(ba), 0.14, Math.cos(ba)).normalize();
      U.uMoon.value.copy(S.moon).normalize();
      U.uMoonI.value = S.moonI; U.uCover.value = S.cover; U.uShore.value = S.shore; U.uRain.value = S.rain; U.uFog.value = lerp(0.0008, 0.0024, st);
      { const d = t * 0.0024; U.uDrift.value.set(d * 0.6, d); }
      U.uHor.value.set(lerp(0.05, 0.036, st), lerp(0.058, 0.041, st), lerp(0.068, 0.046, st)); U.uZen.value.set(0.008, 0.011, 0.016);
      // The lens.
      const c = this.cam, h = this.seaAt(S.eye.x, S.eye.z);
      if (S.float >= 0) S.eye.y = h * 0.86 + S.float; else S.eye.y = Math.max(S.eye.y, h + 1);
      const kx = S.shake * (Math.sin(t * 13.1) * 0.5 + Math.sin(t * 23.7) * 0.3), ky = S.shake * (Math.sin(t * 15.7 + 1) * 0.5 + Math.sin(t * 29.3) * 0.3);
      c.position.copy(S.eye);
      const dx = S.look.x - S.eye.x, dy = S.look.y - S.eye.y, dz = S.look.z - S.eye.z, l = Math.hypot(dx, dz) || 1;
      c.rotation.set(Math.atan2(dy, l) + ky * 0.011, Math.atan2(-dx, -dz) + kx * 0.009, S.roll + kx * 0.004);
      c.fov = S.fov; c.updateProjectionMatrix();
      U.uDir.value.set(dx / l, dz / l);
      // The ship, on the same waves.
      const on = S.on > 0;
      this.hull.visible = this.water.visible = this.smoke.visible = on; U.uShipOn.value = S.on;
      this.steam.visible = on && S.steam > 0.01; this.rain.visible = S.rain > 0.01; this.shore.visible = S.shore > 0.01;
      this.shore.position.set(S.eye.x * 0.96, 0, S.eye.z * 0.96); this.shore.material.uniforms.uGlow.value = S.shore;
      if (on) {
        const hx = S.hx, hz = S.hz, sx = -hz, sz = hx, a = SHIP * 0.36, b = 9;
        const hb = this.seaAt(S.x + hx * a, S.z + hz * a), hs = this.seaAt(S.x - hx * a, S.z - hz * a), hr = this.seaAt(S.x + sx * b, S.z + sz * b), hl = this.seaAt(S.x - sx * b, S.z - sz * b);
        const beat = Math.cos(TAU * t / SLAM) * st * st;       // on the stroke of SLAM her bow is at its lowest
        this.hull.position.set(S.x, (hb + hs + hr + hl) * 0.25 * 0.85 - beat * 0.5, S.z);
        this.hull.rotation.set(Math.atan2(hb - hs, 2 * a) * 0.8 - beat * 0.036, Math.atan2(-hx, -hz), Math.atan2(hr - hl, 2 * b) * 0.55 + Math.sin(t * 0.8) * (0.012 + 0.05 * st));
        const bx = S.x + hx * SHIP / 2, bz = S.z + hz * SHIP / 2;
        U.uShip.value.set(bx, bz, hx, hz);
        this.water.position.set(bx, this.seaAt(bx, bz), bz); this.water.rotation.y = this.hull.rotation.y;
        U.uBow.value = S.bow * (0.85 + 0.35 * Math.max(0, beat)); U.uSpray.value = 0.25 + 1.05 * st;
        this.ferry.update(t, { lamp: 1, screw: 1, wet: 0.35 + 0.5 * st });
        this.lamps.material.uniforms.uGlow.value = S.glare;
        this.hull.updateMatrixWorld(true);
        const M4 = this.ferry.root.matrixWorld, q = this.smoke.material.uniforms, w = this.steam.material.uniforms;
        // What leaves the pipe stays with the air: seen from her it falls astern.
        q.uSrc.value.set(0, 6.3, 6.6).applyMatrix4(M4); q.uWindV.value.set(1.2, 0, -1.5 - 5 * st);
        w.uSrc.value.set(0, 5.75, 6.05).applyMatrix4(M4); w.uWindV.value.set(2, 0.5, -1.5 - 5 * st);
        for (const v of [q.uWindV.value, w.uWindV.value]) { v.x -= hx * S.v * 0.75; v.z -= hz * S.v * 0.75; }
        w.uA.value = 0.6 * S.steam;
      }
      this.fill.position.copy(S.key).multiplyScalar(100); this.fill.intensity = S.keyI * (1 + 1.6 * fl.k);
      this.rim.position.copy(S.moon).multiplyScalar(100); this.rim.intensity = S.rimI * (0.55 + 0.45 * S.moonI) + 2 * fl.k;
      this.hemi.intensity = S.hemi + 0.7 * fl.k;
    }

    // ---- Lettering ----
    drawCard(kind) {
      if (kind === this.cardKey) return;
      this.cardKey = kind;
      const c = this.cardC, g = c.getContext('2d'), W = c.width, H = c.height;
      g.shadowBlur = 0;
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center';
      if (/^\d$/.test(kind)) {
        g.font = "700 236px 'Bodoni 72', Didot, Georgia, 'Times New Roman', serif"; g.fillText(kind, W / 2, H / 2 + 12);
      } else if (kind === 'title') {
        this.lettering(g, W, H);
      } else if (kind === 'card1' || kind === 'card2') {
        const lines = kind === 'card1' ? ['The last crossing', 'of the year.'] : ['There is no one', 'at the wheel.'];
        // Set by hand: the line wanders a hair, the ink spreads.
        const r = RH.rng(kind === 'card1' ? 31 : 32);
        g.shadowColor = 'rgba(255,255,255,.5)'; g.shadowBlur = 3;
        g.font = "italic 400 47px 'Hoefler Text', Baskerville, Georgia, 'Times New Roman', serif"; g.textAlign = 'left';
        lines.forEach((s, k) => {
          let x = W / 2 - g.measureText(s).width / 2;
          for (const ch of s) { g.save(); g.translate(x, H * 0.4 + k * 62 + (r() - 0.5) * 1.5); g.rotate((r() - 0.5) * 0.01); g.fillText(ch, 0, 0); g.restore(); x += g.measureText(ch).width; }
        });
        // One line of sea under it, thick in the middle, gone at the ends.
        g.beginPath();
        for (const e of [1, -1]) for (let i = 0; i <= 60; i++) { const u = e > 0 ? i / 60 : 1 - i / 60; g.lineTo(W / 2 + (u - 0.5) * 190, H * 0.73 + Math.sin(u * TAU * 3.5) * 3.4 + e * 1.5 * Math.sin(u * Math.PI)); }
        g.closePath(); g.fill();
      }
      this.cardTex.needsUpdate = true;
    }
    // THE NIGHT FERRY, drawn: fat stems, hairlines, a high waist, as a sign painter of 1928 would.
    lettering(g, W, H) {
      const T = 0.17, F = 0.03, wst = 0.4, HP = Math.PI / 2;     // thick, thin, and the waist, of the letter's height
      const bar = (x, y, w, h) => g.fillRect(x, y, w, h);
      const quad = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
      // A serif hanging from (or standing on) the end of a hairline.
      const nib = (x, e, y, d) => quad(x, y, x - e * F, y, x - e * F * 0.8, y + d, x, y + d);
      const G = {
        N: [0.72, () => { bar(0, 0, F, 1); quad(0, 0, T * 1.12, 0, 0.72, 1, 0.72 - T * 1.12, 1); bar(0.72 - F, 0, F, 1); }],
        I: [T, () => bar(0, 0, T, 1)],
        G: [0.92, () => {
          // A ring, thick on the left and thin on the right, open at the upper right.
          g.beginPath(); g.ellipse(0.46, 0.5, 0.46, 0.515, 0, -0.62, 0, true); g.lineTo(0.88, 0.5); g.ellipse(0.52, 0.5, 0.36, 0.485, 0, 0, TAU - 0.66, false); g.closePath(); g.fill();
          bar(0.58, 0.5, 0.34, F);
        }],
        H: [0.68, () => { bar(0, 0, T, 1); bar(T, wst, 0.68 - T, F); bar(0.68 - F * 1.6, 0, F * 1.6, 1); }],
        T: [0.66, () => { bar(0, 0, 0.66, F * 1.2); bar(0.33 - T / 2, 0, T, 1); nib(0, -1, 0, 0.11); nib(0.66, 1, 0, 0.11); }],
        F: [0.5, () => { bar(0, 0, 0.5, F * 1.2); bar(0, 0, T, 1); bar(T, wst, 0.36 - T, F); nib(0.5, 1, 0, 0.12); }],
        E: [0.52, () => { bar(0, 0, 0.5, F * 1.2); bar(0, 0, T, 1); bar(T, wst, 0.38 - T, F); bar(0, 1 - F * 1.2, 0.52, F * 1.2); nib(0.5, 1, 0, 0.1); nib(0.52, 1, 1, -0.12); }],
        R: [0.66, () => {
          bar(0, 0, T, 1);
          g.beginPath(); g.moveTo(T, 0); g.lineTo(0.34, 0); g.ellipse(0.34, 0.24, 0.27, 0.24, 0, -HP, HP, false); g.lineTo(T, 0.48); g.lineTo(T, 0.45); g.lineTo(0.3, 0.45);
          g.ellipse(0.3, 0.24, 0.15, 0.21, 0, HP, -HP, true); g.lineTo(T, 0.03); g.closePath(); g.fill();
          quad(0.27, 0.47, 0.27 + T, 0.47, 0.66, 1, 0.66 - T * 1.05, 1);
        }],
        Y: [0.74, () => { quad(0, 0, T * 1.1, 0, 0.37 + T * 0.5, 0.56, 0.37 - T * 0.5, 0.56); quad(0.74 - F * 1.4, 0, 0.74, 0, 0.37 + T * 0.5, 0.58, 0.37 + T * 0.32, 0.52); bar(0.37 - T / 2, 0.55, T, 0.45); }],
      };
      const word = (s, h, gap, cx, y) => {
        let w = -gap;
        for (const ch of s) w += (ch === ' ' ? 0.3 : G[ch][0]) + gap;
        let x = cx - (w * h) / 2;
        for (const ch of s) {
          if (ch !== ' ') { g.save(); g.translate(x, y); g.scale(h, h); G[ch][1](); g.restore(); }
          x += ((ch === ' ' ? 0.3 : G[ch][0]) + gap) * h;
        }
        return w * h;
      };
      const top = H * 0.37;
      g.shadowColor = 'rgba(255,255,255,.55)'; g.shadowBlur = 7;
      const w = word('NIGHT FERRY', 100, 0.125, W / 2, top);
      // THE hangs over the N; the house's name sits under the last letters.
      word('THE', 26, 0.34, W / 2 - w / 2 + 35, top - 46);
      g.shadowBlur = 3;
      g.font = "italic 400 25px 'Hoefler Text', Baskerville, Georgia, 'Times New Roman', serif"; g.textAlign = 'right';
      g.fillText('a Majestic picture', W / 2 + w / 2 - 2, top + 134);
      // The paint has crazed.
      g.shadowBlur = 0;
      const r = RH.rng(9);
      g.fillStyle = 'rgba(0,0,0,.5)';
      for (let i = 0; i < 260; i++) { g.beginPath(); g.ellipse(r() * W, top - 60 + r() * 230, 0.4 + Math.pow(r(), 5) * 3.4, 0.4 + r() * 0.9, r() * 3, 0, TAU); g.fill(); }
    }

    // ---- The projector ----
    // Threads the frame at `clock` seconds of the film. tide: the full reel (the clock is the match's), else the loop.
    // step: 1 for every frame, 2 for every other one on a slow machine.
    seek(clock, tide, step) {
      const n = Math.floor(clock * FPS / step) * step, key = tide ? 'r' : 'l';
      if (this.lit && n === this.frame && key === this.key) return;
      this.lit = true; this.frame = n; this.key = key; this.dirty = true;
      const t = n / FPS + 0.001, list = tide ? REEL : LOOP, P = this.pass.uniforms;
      let i = list.length - 1;
      while (i > 0 && t < list[i][0]) i--;
      const at = list[i][0], name = list[i][1], from = list[i][2], since = t - at, own = from + since;
      const a = hash(n * 0.731), b = hash(n * 1.37 + 9), c = hash(n * 0.317 + 5);
      P.uLit.value = 1; P.uSeed.value = n % 997;
      P.uWear.value = 1; P.uWhite.value = 0; P.uBurn.value = 0; P.uLeader.value = 0; P.uCard.value = 0; P.uPic.value = 1; P.uSweep.value = 0;
      P.uOpen.value = name === 'sea' ? 1 : 0;
      // Weave: a slow wander and a tick on every frame.
      let wx = Math.sin(t * 1.9) * 0.0007 + (a - 0.5) * 0.0009, wy = Math.sin(t * 2.7 + 1) * 0.0014 + (b - 0.5) * 0.0026, roll = 0;
      // A splice kicks the picture for two frames: at some of the cuts, and here and there in between.
      const slot = Math.floor(t / 6.5), ds = t - (slot * 6.5 + 1 + hash(slot + 70) * 4.5), two = 2 / FPS;
      const kick = since < two && i > 1 && hash(i * 5.3) < 0.6 ? since : ds >= 0 && ds < two && hash(slot + 20) < 0.55 ? ds : -1;
      if (kick >= 0) { roll = (kick < 1 / FPS ? 0.07 : -0.025) * (hash(slot + 3) < 0.5 ? 1 : -1); wx += (c - 0.5) * 0.008; }
      let flick = 1 - 0.05 * a - 0.035 * (0.5 + 0.5 * Math.sin(t * 9.1)) - (b > 0.965 ? 0.1 : 0);
      P.uCue.value = CUES[key].some((q) => t >= q && t < q + 4 / FPS) ? 1 : 0;
      let bright = 0.3, warm = 0, shot = '', shotT = 0;
      if (name === 'leader') {
        // 3, 2, 1, a breath of black.
        const run = t < 3;
        P.uLeader.value = run ? 1 : 0; P.uPic.value = 0; P.uWear.value = 1.6; warm = 0.35;
        this.drawCard(run ? String(3 - Math.floor(t)) : 'blank'); P.uSweep.value = t % 1;
        bright = run ? 0.5 - 0.1 * (t % 1) : 0.03;
      } else if (name === 'card1' || name === 'card2') {
        this.drawCard(name); P.uPic.value = 0; warm = 0.8;
        const len = list[i + 1][0] - at;
        P.uCard.value = ease(0, 0.25, since) * (1 - ease(len - 0.22, len - 0.02, since));
        bright = 0.05 + 0.1 * P.uCard.value;
      } else {
        shot = name === 'jam' ? 'turn' : name; shotT = name === 'jam' ? from : own;
        if (name === 'title') { this.drawCard('title'); P.uCard.value = ease(4.4, 5.6, own) * (1 - ease(7.3, 7.9, own)); warm = 0.55; }
        if (shot !== this.shotName || Math.abs(shotT - this.shotT) > 1e-6) { this.shotName = shot; this.shotT = shotT; this.reshoot = true; }
        this.stage(shot, shotT);
        P.uExpo.value = this.S.expo; P.uPic.value = this.S.pic;
        bright = this.S.bright + 0.4 * Math.min(1.2, flash(shotT).k);
      }
      if (name === 'sea') P.uWhite.value = 0.75 * Math.exp(-Math.max(0, own - T1) * 9);
      let amber = warm;
      if (name === 'jam') {
        // The claw loses the perforations; the frame stands, shudders, slides; then the heat has it.
        const e = t - JAM, w = clamp01((t - BURN) / (OUT - BURN) * 1.08);
        roll = e < 0.75 ? (Math.floor(e * 12) % 3 - 1) * 0.05 + e * e * 1.9 : 0.07 + (a - 0.5) * 0.004;
        wx += (b - 0.5) * 0.006 * (e < 0.8 ? 1 : 0.2);
        P.uBurn.value = w; P.uWear.value = 0.4; flick *= 1.1;
        bright = 0.34 + 0.75 * ease(0.3, 0.95, w); warm = 0.75 * ease(0.05, 0.4, w) * (1 - 0.7 * ease(0.65, 1, w)); amber = 0;
      }
      P.uWarm.value = amber;
      P.uWeave.value.set(wx, wy); P.uRoll.value = roll; P.uFlick.value = flick;
      this.bright = Math.min(1.2, Math.max(0, bright * flick + P.uWhite.value * 0.5));
      this.tint.setRGB(lerp(0.80, 1.0, warm), lerp(0.91, 0.87, warm), lerp(1.0, 0.64, warm));
    }
    // The lamp is out: only the cloth.
    dark() {
      if (this.lit) { this.lit = false; this.dirty = true; }
      this.pass.uniforms.uLit.value = 0; this.pass.uniforms.uOpen.value = 0;
      this.bright = 0;
    }
    // Another hole in the cloth: its canvas has been drawn on.
    pierced() { this.holes.needsUpdate = true; this.dirty = true; }

    // Draws what seek() or dark() asked for; nothing when that is what the texture already shows.
    // level: the view's quality step, 0 best to 4.
    render(renderer, level) {
      const lv = level >= 3 ? 2 : level >= 2 ? 1 : 0;
      if (lv !== this.level) {
        this.level = lv;
        const k = [1, 0.8125, 0.625][lv], w = W0 * k, h = H0 * k;
        this.shot.samples = [4, 2, 0][lv];
        this.shot.setSize(w, h); this.out.setSize(w, h);
        this.U.uH.value = h;
        this.dirty = true; this.reshoot = !!this.shotName;
      }
      if (this.warm && !this.dirty) return;
      const before = renderer.getRenderTarget(), auto = renderer.autoClear;
      renderer.autoClear = false;
      if (!this.warm) {
        // Once, while the map's loading card is still up: one frame with everything in it, so that every shader,
        // texture and buffer the film will need is there before the first cut asks for it.
        this.warm = true;
        this.stage('turn', 65); this.S.shore = 1; this.S.steam = 1;
        this.expose(renderer, 65);
        this.reshoot = !!this.shotName;
      }
      if (this.lit && this.reshoot) { this.reshoot = false; this.stage(this.shotName, this.shotT); this.expose(renderer, this.shotT); }
      renderer.setRenderTarget(this.out);
      renderer.render(this.quadScene, this.quadCam);
      this.dirty = false;
      renderer.setRenderTarget(before);
      renderer.autoClear = auto;
    }
    // One frame of the set, as staged, onto the negative.
    expose(renderer, t) {
      this.pose(t);
      renderer.setRenderTarget(this.shot);
      renderer.clear();
      renderer.render(this.scene, this.cam);
    }

    dispose() {
      this.shot.dispose(); this.out.dispose();
      for (const t of [this.cloth, this.holes, this.cardTex, this.noise]) t.dispose();
      this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      this.ferry.dispose();
      this.quad.geometry.dispose(); this.pass.dispose();
    }
  }

  RH.ferry.Film = Film;
})(globalThis.RH = globalThis.RH || {});
