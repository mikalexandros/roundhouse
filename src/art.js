// Everything painted by code: the ground of the yard and the surface textures.
// Painters work like a sign writer would: lay the material down, then weather it with noise,
// soot, rust runs and salt, never with clean gradients.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const STENCIL = '"Big Shoulders Stencil Display", "Bahnschrift Condensed", Bahnschrift, "Arial Narrow", sans-serif';

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.getContext('2d', { willReadFrequently: true }); // painted pixel by pixel and read back: kept in plain memory
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  const disc = (g, x, y, r, f) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = f; g.fill(); };
  const ring = (g, x, y, r, s, w) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.strokeStyle = s; g.lineWidth = w; g.stroke(); };
  const box = (g, x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const line = (g, x1, y1, x2, y2, s, w) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.strokeStyle = s; g.lineWidth = w; g.stroke(); };
  const poly = (g, pts, f) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = f; g.fill(); };
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
  const vary = (c, r, k) => { const s = 1 + (r() - 0.5) * k; return [c[0] * s + (r() - 0.5) * 8, c[1] * s + (r() - 0.5) * 6, c[2] * s + (r() - 0.5) * 6]; };
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  // Tileable value noise in 0..1. cx, cy lattice cells across; unequal cells stretch it into streaks.
  function noise(n, cx, cy, r, oct) {
    const out = new Float32Array(n * n), X0 = new Int32Array(n), X1 = new Int32Array(n), SX = new Float64Array(n);
    let amp = 1, total = 0;
    for (let o = 0; o < (oct || 4); o++, cx *= 2, cy *= 2, amp *= 0.5) {
      const lat = new Float32Array(cx * cy);
      for (let i = 0; i < lat.length; i++) lat[i] = r();
      // The same for every row.
      for (let x = 0; x < n; x++) { const fx = (x / n) * cx, x0 = Math.floor(fx), tx = fx - x0; X0[x] = x0; X1[x] = (x0 + 1) % cx; SX[x] = tx * tx * (3 - 2 * tx); }
      for (let y = 0, k = 0; y < n; y++) {
        const fy = (y / n) * cy, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = y0 * cx, r1 = ((y0 + 1) % cy) * cx;
        for (let x = 0; x < n; x++, k++) {
          const x0 = X0[x], x1 = X1[x], sx = SX[x], a = lat[r0 + x0], b = lat[r0 + x1], c = lat[r1 + x0], d = lat[r1 + x1];
          out[k] += amp * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy);
        }
      }
      total += amp;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  }

  // Value noise at any point, tiling every p cells (256 when not said), and its sum over octaves. It runs hundreds
  // of millions of times while a map is painted; the lattice of a seed is made once.
  const LATTICE = new Map();
  function valueNoise(seed) {
    let v = LATTICE.get(seed);
    if (!v) { const r = RH.rng(seed); v = new Float32Array(65536); for (let i = 0; i < 65536; i++) v[i] = r(); LATTICE.set(seed, v); }
    const at = (x, y, p) => {
      const X = Math.floor(x) | 0, Y = Math.floor(y) | 0;
      let fx = x - X, fy = y - Y, xi = X, yi = Y;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      if (xi >= p || xi < 0) { xi %= p; if (xi < 0) xi += p; }
      if (yi >= p || yi < 0) { yi %= p; if (yi < 0) yi += p; }
      let x1 = xi + 1; if (x1 >= p) x1 = 0;
      let y1 = yi + 1; if (y1 >= p) y1 = 0;
      const r0 = (yi & 255) << 8, r1 = (y1 & 255) << 8;
      xi &= 255; x1 &= 255;
      const a = v[r0 + xi], b = v[r0 + x1], c = v[r1 + xi], d = v[r1 + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    const noise = (x, y, p) => at(x, y, p ? Math.round(p) | 0 : 256);
    const fbm = (x, y, p, oct) => {
      let s = 0, amp = 0.5, tot = 0;
      const n = oct || 4;
      for (let i = 0; i < n; i++) { s += at(x, y, p ? Math.round(p) | 0 : 256) * amp; tot += amp; x *= 2; y *= 2; p *= 2; amp *= 0.5; }
      return s / tot;
    };
    return { noise, fbm };
  }

  // Runs fn(d, i, x, y) over every pixel; d is the RGBA array, i the pixel index.
  function pixels(g, n, fn) {
    const img = g.getImageData(0, 0, n, n), d = img.data;
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) fn(d, i, x, y);
    g.putImageData(img, 0, 0);
  }
  const mixTo = (d, i, c, k) => { const o = i * 4; d[o] += (c[0] - d[o]) * k; d[o + 1] += (c[1] - d[o + 1]) * k; d[o + 2] += (c[2] - d[o + 2]) * k; };
  const scale = (d, i, k) => { const o = i * 4; d[o] *= k; d[o + 1] *= k; d[o + 2] *= k; };

  // A short wandering line: cracks, scratches, rust runs.
  function wander(g, r, x, y, a, steps, len, turn, style, width) {
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < steps; k++) { a += (r() - 0.5) * turn; x += Math.cos(a) * len; y += Math.sin(a) * len; g.lineTo(x, y); }
    g.strokeStyle = style; g.lineWidth = width; g.stroke();
  }

  // Rust run from a point downwards, wider at the source.
  function run(g, r, x, y, len, w, color) {
    for (let k = 0; k < 4; k++) {
      const grd = g.createLinearGradient(0, y, 0, y + len * (0.5 + r() * 0.6));
      grd.addColorStop(0, color.replace('A', (0.32 + r() * 0.2).toFixed(2)));
      grd.addColorStop(1, color.replace('A', '0'));
      g.fillStyle = grd;
      const ox = x + (r() - 0.5) * w;
      g.beginPath(); g.moveTo(ox - w * 0.4, y); g.lineTo(ox + w * 0.4, y);
      g.lineTo(ox + w * 0.12 + (r() - 0.5) * 3, y + len); g.lineTo(ox - w * 0.12 + (r() - 0.5) * 3, y + len); g.closePath(); g.fill();
    }
  }

  // ---------- ground ----------

  // A noise tile, used as a pattern so huge canvases get mottling without a per-pixel pass.
  function mottle(seed, n, cells, lo, hi, tint) {
    const c = canvas(n, n), g = c.getContext('2d'), r = RH.rng(seed), f = noise(n, cells, cells, r, 5);
    const img = g.createImageData(n, n), d = img.data;
    for (let i = 0; i < n * n; i++) {
      const v = lo + (hi - lo) * f[i];
      d[i * 4] = tint[0] * v; d[i * 4 + 1] = tint[1] * v; d[i * 4 + 2] = tint[2] * v; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  function cinder(g, r, w, h) {
    box(g, -w / 2, -h / 2, w, h, '#57504a');
    // Two scales of mottling multiplied in: big damp patches, then the grain of the ash.
    g.save();
    g.globalCompositeOperation = 'multiply';
    for (const [seed, n, cells, lo, hi, sc] of [[3, 256, 4, 0.55, 1.15, 9], [4, 256, 16, 0.7, 1.1, 1.6]]) {
      const p = g.createPattern(mottle(seed, n, cells, lo, hi, [255, 250, 244]), 'repeat');
      g.save(); g.scale(sc, sc); g.fillStyle = p; g.fillRect(-w / 2 / sc, -h / 2 / sc, w / sc, h / sc); g.restore();
    }
    g.restore();
    // Damp and ash-dark drifts.
    for (let i = 0; i < 160; i++) {
      const x = (r() - 0.5) * w, y = (r() - 0.5) * h, rad = 30 + r() * 140;
      g.save(); g.translate(x, y); g.rotate(r() * TAU); g.scale(1, 0.3 + r() * 0.7);
      const grd = g.createRadialGradient(0, 0, 0, 0, 0, rad);
      const tone = pick(r, ['24,20,17', '30,26,22', '96,84,70', '84,58,40', '58,62,58']);
      const al = 0.1 + r() * 0.16;
      grd.addColorStop(0, `rgba(${tone},${al})`); grd.addColorStop(0.6, `rgba(${tone},${al * 0.5})`); grd.addColorStop(1, `rgba(${tone},0)`);
      box(g, -rad, -rad, rad * 2, rad * 2, grd);
      g.restore();
    }
    // Clinker and stones, clustered rather than even.
    const grit = ['#2e2925', '#575048', '#5e564c', '#3c342e', '#5a4a3c', '#4f4a45', '#655e54', '#26221f'];
    for (let c = 0; c < 900; c++) {
      const cx = (r() - 0.5) * w, cy = (r() - 0.5) * h, spread = 10 + r() * 50, n = 20 + r() * 80;
      for (let i = 0; i < n; i++) {
        const s = 0.6 + r() * r() * 3;
        box(g, cx + (r() - 0.5) * spread * 2, cy + (r() - 0.5) * spread * 2, s, s * (0.5 + r() * 0.7), pick(r, grit));
      }
    }
    for (let i = 0; i < 30000; i++) { const s = 0.6 + r() * 1.4; box(g, (r() - 0.5) * w, (r() - 0.5) * h, s, s, pick(r, grit)); }
    // Old tyre and barrow ruts.
    for (let i = 0; i < 26; i++) {
      wander(g, r, (r() - 0.5) * w, (r() - 0.5) * h, r() * TAU, 10 + r() * 14, 18, 0.25, 'rgba(18,15,12,.16)', 5 + r() * 5);
    }
  }

  function floorPatch(g, r, f) {
    g.save();
    g.translate(f.x, f.y);
    g.rotate((f.a || 0) * DEG);
    const w = f.w, h = f.h, x0 = -w / 2, y0 = -h / 2;
    // Ragged outline: the cinders have crept over the edges.
    g.beginPath();
    const edge = [];
    for (let i = 0; i < 40; i++) {
      const t = i / 40, side = Math.floor(t * 4), u = (t * 4) % 1, j = (r() - 0.5) * 6;
      edge.push(side === 0 ? [x0 + u * w, y0 + j] : side === 1 ? [x0 + w + j, y0 + u * h] : side === 2 ? [x0 + w - u * w, y0 + h + j] : [x0 + j, y0 + h - u * h]);
    }
    edge.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath(); g.clip();
    if (f.kind === 'brickfloor') {
      // Blue engineering bricks, laid in herringbone near the pits, worn and sunk in places.
      box(g, x0, y0, w, h, '#2b2420');
      for (let y = y0, row = 0; y < y0 + h; y += 9.5, row++) {
        for (let x = x0 - (row % 2) * 10 - r() * 3; x < x0 + w; x += 20) {
          if (r() < 0.025) continue;
          const c = vary(pick(r, [[78, 64, 62], [92, 72, 66], [66, 56, 56], [100, 66, 52], [72, 60, 64]]), r, 0.25);
          box(g, x + 1, y + 0.8, 18.4 - r() * 1.5, 8, rgb(c));
          if (r() < 0.3) box(g, x + 2, y + 1.4, 14, 1.4, 'rgba(160,150,140,.12)');
        }
      }
      for (let i = 0; i < (w * h) / 1600; i++) { const x = x0 + r() * w, y = y0 + r() * h, s = 8 + r() * 30; g.save(); g.translate(x, y); g.scale(1, 0.5 + r()); disc(g, 0, 0, s, 'rgba(14,11,9,.18)'); g.restore(); }
    } else if (f.kind === 'planks') {
      box(g, x0, y0, w, h, '#211a14');
      for (let y = y0; y < y0 + h; y += 16) {
        let x = x0 - r() * 80;
        const sag = (r() - 0.5) * 1.5;
        while (x < x0 + w) {
          const len = 60 + r() * 130;
          if (r() > 0.04) {
            const c = vary(pick(r, [[104, 88, 70], [94, 80, 64], [116, 98, 76], [84, 72, 60]]), r, 0.2);
            box(g, x + 1.2, y + 1 + sag, len - 2.4, 13.5, rgb(c));
            for (let k = 0; k < 5; k++) line(g, x + 3, y + 3 + r() * 10, x + len - 3, y + 3 + r() * 10, 'rgba(30,22,16,.18)', 0.7);
            disc(g, x + 5, y + 4 + sag, 1.1, '#3d2414'); disc(g, x + 5, y + 12 + sag, 1.1, '#3d2414');
          }
          x += len;
        }
      }
    } else {
      // Concrete slab: bays, crazing, a patch repair and grease.
      box(g, x0, y0, w, h, '#77716a');
      for (let i = 0; i < (w * h) / 200; i++) { const s = 0.8 + r() * 2; box(g, x0 + r() * w, y0 + r() * h, s, s, pick(r, ['#5c574f', '#86807a', '#67615a', '#4d4943'])); }
      for (let x = x0 + 96 + r() * 8; x < x0 + w; x += 96) line(g, x, y0, x + (r() - 0.5) * 3, y0 + h, 'rgba(40,36,32,.8)', 2);
      for (let y = y0 + 96 + r() * 8; y < y0 + h; y += 96) line(g, x0, y, x0 + w, y + (r() - 0.5) * 3, 'rgba(40,36,32,.8)', 2);
      for (let i = 0; i < (w * h) / 9000; i++) wander(g, r, x0 + r() * w, y0 + r() * h, r() * TAU, 4 + r() * 8, 10 + r() * 8, 1.2, 'rgba(26,23,20,.7)', 0.9 + r() * 0.6);
      for (let i = 0; i < (w * h) / 30000; i++) { g.save(); g.translate(x0 + r() * w, y0 + r() * h); g.rotate(r() * TAU); box(g, -20, -12, 30 + r() * 30, 20 + r() * 16, 'rgba(110,104,96,.55)'); g.restore(); }
    }
    g.restore();
    g.save();
    g.translate(f.x, f.y);
    g.rotate((f.a || 0) * DEG);
    // Cinders blown back over the edge.
    for (let i = 0; i < (w + h) * 2; i++) {
      const t = r(), side = Math.floor(r() * 4), j = (r() - 0.5) * 10;
      const px = side < 2 ? x0 + t * w : side === 2 ? x0 + j : x0 + w + j, py = side < 2 ? (side ? y0 + h : y0) + j : y0 + t * h;
      box(g, px, py, 1 + r() * 2.5, 1 + r() * 2, pick(r, ['#2e2925', '#625a51', '#3c342e']));
    }
    g.restore();
  }

  function track(g, r, t) {
    const dx = t.x2 - t.x1, dy = t.y2 - t.y1, len = RH.hypot(dx, dy);
    if (len < 10) return;
    g.save();
    g.translate(t.x1, t.y1);
    g.rotate(Math.atan2(dy, dx));
    // Ballast shoulder: grey granite stones, thinning out at the edges.
    for (let i = 0; i < len * 7; i++) {
      const v = (r() + r() + r() - 1.5) * 32, s = 1.2 + r() * 3;
      box(g, r() * len, v, s, s * (0.6 + r() * 0.5), pick(r, ['#6d6a66', '#57534f', '#827d76', '#3f3c39', '#6a5e52', '#4a4038']));
    }
    for (let x = 4 + r() * 4; x < len - 8; x += 21 + r() * 5) {
      if (r() < 0.07) continue; // pulled for firewood years ago
      const skew = (r() - 0.5) * 0.12, l = 50 + r() * 8;
      g.save(); g.translate(x + 5, (r() - 0.5) * 3); g.rotate(skew);
      const c = vary(pick(r, [[58, 44, 34], [66, 50, 38], [50, 40, 32], [72, 58, 44]]), r, 0.3);
      box(g, -5, -l / 2, 10 + r() * 2, l, rgb(c));
      for (let k = 0; k < 3; k++) line(g, -4, -l / 2 + r() * l, 4, -l / 2 + r() * l, 'rgba(18,13,10,.35)', 0.8);
      if (r() < 0.3) box(g, -5, -l / 2 + r() * l * 0.7, 10, 6 + r() * 10, 'rgba(20,15,12,.5)'); // rot
      g.restore();
    }
    // Rust stain shed by the rails onto the sleepers and stones.
    for (const y of [-17, 17]) { box(g, 0, y - 7, len, 14, 'rgba(84,46,26,.32)'); box(g, 0, y - 3.5, len, 7, 'rgba(10,8,6,.55)'); }
    // Weeds through the ballast.
    for (let i = 0; i < len / 30; i++) {
      const x = r() * len, y = (r() - 0.5) * 60;
      for (let k = 0; k < 10; k++) disc(g, x + (r() - 0.5) * 9, y + (r() - 0.5) * 9, 0.8 + r() * 1.6, pick(r, ['#3d4329', '#4a4e2e', '#2f3420', '#55553a']));
    }
    g.restore();
  }

  function apron(g, r, tt) {
    const R = tt.radius;
    for (let i = 0; i < 48; i++) {
      const a0 = (i / 48) * TAU, a1 = ((i + 1) / 48) * TAU;
      g.beginPath();
      g.arc(0, 0, R + 80, a0, a1);
      g.arc(0, 0, R - 4, a1, a0, true);
      g.closePath();
      g.fillStyle = rgb(vary([94, 90, 84], r, 0.2));
      g.fill();
      g.strokeStyle = 'rgba(40,36,32,.85)'; g.lineWidth = 1.6 + r(); g.stroke();
      if (r() < 0.4) wander(g, r, Math.cos(a0 + 0.03) * (R + 10 + r() * 60), Math.sin(a0 + 0.03) * (R + 10 + r() * 60), r() * TAU, 5, 8, 1.4, 'rgba(30,26,22,.7)', 0.9);
    }
    ring(g, 0, 0, R + 46, 'rgba(40,36,32,.6)', 2);
    ring(g, 0, 0, R + 82, '#2f2a25', 5);
    for (let i = 0; i < 2600; i++) {
      const a = r() * TAU, d = R + r() * 80;
      box(g, Math.cos(a) * d, Math.sin(a) * d, 1.5, 1.5, pick(r, ['#4c463f', '#8d8478', '#3c352f']));
    }
    // Danger line painted by hand round the lip, years ago: uneven, worn through where wheels ran.
    for (let i = 0; i < 96; i++) {
      if (i % 2) continue;
      const wear = r();
      g.beginPath(); g.arc(0, 0, R + 17 + (r() - 0.5) * 1.5, ((i + r() * 0.1) / 96) * TAU, ((i + 0.9 + r() * 0.15) / 96) * TAU);
      g.strokeStyle = `rgba(196,150,40,${0.25 + wear * 0.5})`; g.lineWidth = 6 + r() * 2; g.stroke();
    }
  }

  const flat = {
    stain(g, r, d) {
      const w = d.w || 70, h = d.h || 40;
      // Oil: a dark core with a brownish rim where it has soaked into the ash.
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.ellipse((r() - 0.5) * w * 0.5, (r() - 0.5) * h * 0.5, w * (0.08 + r() * 0.28), h * (0.08 + r() * 0.28), r() * 3, 0, TAU);
        g.fillStyle = i < 3 ? 'rgba(52,36,22,.22)' : 'rgba(8,7,6,.3)'; g.fill();
      }
      for (let i = 0; i < 6; i++) disc(g, (r() - 0.5) * w, (r() - 0.5) * h, 1 + r() * 3, 'rgba(8,7,6,.45)');
    },
    // Puddles are meshes now; leave a damp darker ring in the ash around them.
    puddle(g, r, d) {
      const w = d.w || 80, h = d.h || 40;
      g.beginPath(); g.ellipse(0, 0, w * 0.66, h * 0.66, 0, 0, TAU);
      g.fillStyle = 'rgba(16,13,11,.35)'; g.fill();
    },
    pit(g, r, d) {
      const w = d.w || 120, h = d.h || 36;
      box(g, -w / 2 - 6, -h / 2 - 6, w + 12, h + 12, '#7a736a');
      for (let i = 0; i < 40; i++) box(g, -w / 2 - 6 + r() * (w + 12), -h / 2 - 6 + r() * (h + 12), 2 + r() * 4, 1 + r() * 2, 'rgba(30,26,22,.5)');
      box(g, -w / 2, -h / 2, w, h, '#0f0d0b');
      for (let x = -w / 2 + 8; x < w / 2; x += 16) box(g, x + (r() - 0.5) * 2, -h / 2 + 6, 6, h - 12, '#241d18');
      box(g, -w / 2, -h / 2, w, h, 'rgba(40,52,58,.35)'); // standing water at the bottom
    },
    rubble(g, r, d) {
      const w = d.w || 60, h = d.h || 40;
      for (let i = 0; i < 70; i++) {
        const x = (r() - 0.5) * w * (0.3 + r()), y = (r() - 0.5) * h * (0.3 + r()), s = 1.5 + r() * r() * 9;
        poly(g, [[x, y], [x + s, y - r() * 3], [x + s * (0.3 + r() * 0.6), y + s]], pick(r, ['#7a4c3c', '#8d857a', '#5c554d', '#6b4234', '#2c2622']));
      }
      for (let i = 0; i < 40; i++) box(g, (r() - 0.5) * w * 1.4, (r() - 0.5) * h * 1.4, 1.2, 1.2, '#b4aa9a'); // mortar dust
    },
  };

  // Layout items are written for one half of the yard.
  function mirrored(list, fn) {
    for (const it of list || []) {
      fn(it);
      const m = Object.assign({}, it);
      if (it.x !== undefined) { m.x = -it.x; m.y = -it.y; m.a = it.kind === 'sign' ? it.a || 0 : (it.a || 0) + 180; }
      if (it.x1 !== undefined) { m.x1 = -it.x1; m.y1 = -it.y1; m.x2 = -it.x2; m.y2 = -it.y2; }
      fn(m);
    }
  }

  // Ground texture for the whole arena, with contact shadows baked in. lit: the lamps that
  // really burn, which get a faint warm pool painted under them (the real light does the rest).
  // The returned canvas carries .rough, a small roughness map (oil and wet ash shine).
  function ground(arena, scale, lit) {
    const w = arena.w, h = arena.h;
    const c = canvas(w * scale, h * scale);
    const g = c.getContext('2d');
    g.scale(scale, scale);
    g.translate(w / 2, h / 2);
    const r = RH.rng(20261215);
    const layout = arena.layout;
    cinder(g, r, w, h);
    mirrored(layout.floors, (f) => floorPatch(g, r, f));
    mirrored(layout.tracks, (t) => track(g, r, t));
    if (arena.turntable) apron(g, r, arena.turntable);
    const rc = canvas(w / 8, h / 8), rg = rc.getContext('2d');
    box(rg, 0, 0, rc.width, rc.height, '#e8e8e8');
    rg.scale(1 / 8, 1 / 8); rg.translate(w / 2, h / 2);
    mirrored((layout.half || {}).decor, (d) => {
      const paint = flat[d.kind];
      if (!paint) return;
      g.save(); g.translate(d.x, d.y); g.rotate((d.a || 0) * DEG);
      paint(g, r, d);
      g.restore();
      if (d.kind === 'stain' || d.kind === 'puddle') {
        rg.save(); rg.translate(d.x, d.y); rg.rotate((d.a || 0) * DEG);
        rg.beginPath(); rg.ellipse(0, 0, (d.w || 70) * 0.55, (d.h || 40) * 0.55, 0, 0, TAU);
        rg.fillStyle = d.kind === 'stain' ? '#5a5a5a' : '#808080'; rg.fill();
        rg.restore();
      }
    });
    // Soft darkening where things meet the floor.
    g.save();
    g.shadowColor = 'rgba(5,3,2,.85)';
    g.shadowBlur = 22 * scale;
    g.fillStyle = 'rgba(8,5,3,.5)';
    for (const o of arena.statics.concat(arena.crates, arena.barrels)) {
      if (o.bound || (o.base || 0) > 0) continue;
      if (o.circle) { g.beginPath(); g.arc(o.x, o.y, o.r, 0, TAU); g.fill(); }
      else poly(g, o.pts, 'rgba(8,5,3,.5)');
    }
    g.shadowBlur = 60 * scale;
    g.strokeStyle = 'rgba(8,5,3,.8)'; g.lineWidth = 16;
    g.strokeRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16);
    g.restore();
    g.globalCompositeOperation = 'lighter';
    for (const l of lit || arena.lamps) {
      const grd = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r * 0.7);
      grd.addColorStop(0, 'rgba(70,40,14,.32)');
      grd.addColorStop(0.45, 'rgba(50,30,10,.12)');
      grd.addColorStop(1, 'rgba(50,30,10,0)');
      box(g, l.x - l.r, l.y - l.r, l.r * 2, l.r * 2, grd);
    }
    c.rough = rc;
    return c;
  }

  // ---------- tileable surfaces ----------
  // painter(g, r, S, h): g colour, S size, h a height context (mid grey = flat, lighter = proud).

  function grain(g, r, S, n, colors, sw, sh) {
    for (let i = 0; i < n; i++) box(g, r() * S, r() * S, 1 + r() * sw, 1 + r() * sh, pick(r, colors));
  }

  // Board widths that still add up to the tile so it repeats.
  function boards(r, S, n) {
    const ws = Array.from({ length: n }, () => 0.8 + r() * 0.4), sum = ws.reduce((a, b) => a + b, 0);
    let x = 0;
    return ws.map((v) => { const b = { x, w: (v / sum) * S }; x += b.w; return b; });
  }

  // Weathered vertical boarding. paint: colour it was painted, or null for bare timber.
  function planks(paint, wood) {
    return (g, r, S, h) => {
      const fib = noise(S, 48, 3, r, 3), wx = noise(S, 5, 5, r, 4), peel = noise(S, 4, 3, r, 6);
      box(g, 0, 0, S, S, '#120d0a');
      box(h, 0, 0, S, S, '#303030');
      const bl = boards(r, S, 8);
      const at = (x) => { for (const b of bl) if (x < b.x + b.w) return b; return bl[bl.length - 1]; };
      for (const b of bl) {
        const c = vary(wood, r, 0.22);
        box(g, b.x + 1.5, 0, b.w - 3, S, rgb(c));
        box(h, b.x + 2, 0, b.w - 4, S, '#9a9a9a');
        b.paint = paint ? vary(paint, r, 0.18) : null;
        // Nails at the rails, each bleeding rust.
        for (const y of [S * 0.06, S * 0.56]) for (const dx of [0.3, 0.7]) {
          const nx = b.x + b.w * dx + (r() - 0.5) * 3, ny = y + (r() - 0.5) * 4;
          run(g, r, nx, ny, 14 + r() * 40, 4, 'rgba(92,40,16,A)');
          disc(g, nx, ny, 2, '#2a1a10');
          disc(h, nx, ny, 2.4, '#d0d0d0');
        }
        if (r() < 0.5) { const ky = r() * S; g.save(); g.translate(b.x + b.w / 2, ky); g.scale(1, 2.2); disc(g, 0, 0, 3 + r() * 4, 'rgba(40,24,14,.6)'); ring(g, 0, 0, 6 + r() * 3, 'rgba(40,24,14,.25)', 1.5); g.restore(); }
        if (r() < 0.35) wander(g, r, b.x + b.w * (0.3 + r() * 0.4), r() * S, Math.PI / 2, 8, 6 + r() * 8, 0.2, 'rgba(10,7,5,.75)', 1 + r()); // split
      }
      pixels(g, S, (d, i, x, y) => {
        const o = i * 4;
        if (d[o] + d[o + 1] + d[o + 2] < 60) return; // gaps stay black
        const f = fib[i], k = 0.72 + f * 0.5;
        scale(d, i, k);
        // Silvered by sun and rain, patchy.
        mixTo(d, i, [104, 98, 88], smooth(0.4, 0.8, wx[i]) * (paint ? 0.45 : 0.3));
        if (paint) {
          const p = at(x).paint || paint, keep = smooth(0.33, 0.37, peel[i] + (f - 0.5) * 0.1 - (y / S) * 0.1);
          if (keep > 0) { mixTo(d, i, [p[0] * (0.85 + f * 0.25), p[1] * (0.85 + f * 0.25), p[2] * (0.85 + f * 0.25)], keep * 0.92); }
        }
      });
      // Grime gathers low down on every board.
      grain(g, r, S, 1400, ['rgba(0,0,0,.18)', 'rgba(70,58,44,.2)', 'rgba(150,140,120,.08)'], 2, 9);
      for (let i = 0; i < 26; i++) wander(g, r, r() * S, r() * S, r() * TAU, 3, 6, 1, 'rgba(200,190,170,.15)', 0.7); // scratches
    };
  }

  // Sawn timber with no joints in it. age: how silvered, split and dirty it has got (0..1).
  function timber(base, age) {
    return (g, r, S, h) => {
      const fib = noise(S, 2, 56, r, 4), band = noise(S, 2, 9, r, 3), wx = noise(S, 4, 5, r, 4);
      box(g, 0, 0, S, S, rgb(base));
      box(h, 0, 0, S, S, '#909090');
      pixels(g, S, (d, i) => {
        scale(d, i, 0.62 + fib[i] * 0.5 + band[i] * 0.28);
        mixTo(d, i, [112, 106, 95], smooth(0.42, 0.8, wx[i]) * age * 0.75);
        if (fib[i] < 0.34) mixTo(d, i, [30, 21, 14], (0.34 - fib[i]) * 2.6);
      });
      pixels(h, S, (d, i) => { const v = 90 + fib[i] * 130, o = i * 4; d[o] = d[o + 1] = d[o + 2] = v; });
      for (let k = 0; k < 5; k++) {
        // Knots, the grain parting round them.
        const x = r() * S, y = r() * S, q = 3 + r() * 5;
        g.save(); g.translate(x, y); g.scale(1.9, 1);
        for (let j = 4; j > 0; j--) ring(g, 0, 0, q + j * 2.2, 'rgba(44,28,16,.22)', 1.2);
        disc(g, 0, 0, q, 'rgba(50,30,17,.8)'); disc(g, 0, 0, q * 0.45, 'rgba(24,14,8,.7)');
        g.restore();
      }
      for (let k = 0; k < 4 + age * 10; k++) { const x = r() * S, y = r() * S, n = 6 + r() * 12, st = k + 7; wander(g, RH.rng(st), x, y, 0, n, 8, 0.12, 'rgba(14,9,6,.7)', 0.8 + r()); wander(h, RH.rng(st), x, y, 0, n, 8, 0.12, '#303030', 1.4); }
      grain(g, r, S, 500, ['rgba(0,0,0,.2)', 'rgba(210,190,150,.12)'], 9, 1);
    };
  }

  // Riveted plate. base: paint, rust: how far it has gone (0..1).
  function metal(base, rust, plates) {
    return (g, r, S, h) => {
      const n1 = noise(S, 6, 6, r, 5), n2 = noise(S, 18, 18, r, 3), streak = noise(S, 40, 4, r, 3);
      box(g, 0, 0, S, S, rgb(base));
      box(h, 0, 0, S, S, '#808080');
      const seams = [];
      for (let y = S * (0.08 + r() * 0.05); y < S; y += S / (plates || 2)) seams.push(y);
      pixels(g, S, (d, i, x, y) => {
        const v = n1[i] * 0.7 + n2[i] * 0.3;
        scale(d, i, 0.8 + v * 0.35);
        // Rust eats in from blotches and runs down under the seams.
        let below = 1;
        for (const sy of seams) { const dy = y - sy; if (dy > 0 && dy < S * 0.35) below = Math.min(below, dy / (S * 0.35)); }
        const runK = (1 - below) * smooth(0.45, 0.8, streak[i]) * 0.9;
        const blot = smooth(1 - rust * 0.62, 1.02 - rust * 0.4, v + (n2[i] - 0.5) * 0.3);
        const k = Math.min(1, blot + runK * rust * 1.3);
        if (k > 0) mixTo(d, i, n2[i] > 0.55 ? [120, 58, 26] : n2[i] > 0.4 ? [92, 46, 24] : [62, 34, 22], k);
        if (blot > 0.6 && n2[i] > 0.62) mixTo(d, i, [150, 84, 40], 0.35);
      });
      for (const y of seams) {
        line(g, 0, y, S, y, 'rgba(10,8,6,.7)', 2.5);
        line(g, 0, y + 2, S, y + 2, 'rgba(255,240,220,.07)', 1);
        line(h, 0, y, S, y, '#303030', 3);
        for (let x = 6 + r() * 4; x < S; x += S / 14) {
          const rx = x + (r() - 0.5) * 1.5, ry = y + 9 + (r() - 0.5) * 1.2;
          disc(g, rx, ry, 3.4, 'rgba(0,0,0,.45)'); disc(g, rx - 0.7, ry - 0.8, 2.3, 'rgba(160,150,140,.25)');
          disc(h, rx, ry, 3.6, '#e0e0e0');
          if (r() < 0.6) run(g, r, rx, ry + 2, 20 + r() * 60, 5, 'rgba(96,42,16,A)');
        }
      }
      for (let i = 0; i < 40; i++) wander(g, r, r() * S, r() * S, r() * TAU, 2 + r() * 3, 8, 0.8, 'rgba(200,196,190,.12)', 0.8);
      grain(g, r, S, 900, ['rgba(0,0,0,.25)', 'rgba(110,50,20,.25)'], 2, 2);
      // Pitting.
      for (let i = 0; i < 300; i++) { const x = r() * S, y = r() * S; disc(h, x, y, 1 + r() * 1.5, '#5a5a5a'); }
    };
  }

  const painters = {
    brick(g, r, S, h) {
      const n1 = noise(S, 7, 7, r, 5), soot = noise(S, 30, 3, r, 4), salt = noise(S, 5, 9, r, 4);
      box(g, 0, 0, S, S, '#6a625a');
      box(h, 0, 0, S, S, '#3a3a3a');
      // Mortar is uneven: grit in it.
      grain(g, r, S, 3000, ['#5a5248', '#7a7266', '#4c463f'], 1.5, 1.5);
      const rows = 26, rh = S / rows, per = 9, bw = S / per;
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * bw * 0.5 + (r() - 0.5) * 4;
        for (let i = 0; i < per; i++) {
          const x = i * bw + off + (r() - 0.5) * 2.5, y = row * rh + 1.4 + (r() - 0.5) * 0.9;
          const bwid = bw - 3.2 - r() * 1.6, bh = rh - 3 - r() * 0.8;
          const kind = r();
          const base = kind < 0.05 ? [98, 54, 42] : kind < 0.09 ? [150, 102, 78] : kind < 0.11 ? [108, 98, 88] : pick(r, [[124, 74, 58], [112, 64, 50], [132, 86, 66], [104, 60, 48], [118, 78, 62], [126, 92, 76]]);
          const c = vary(base, r, 0.2);
          for (const xx of [x, x - S]) {
            box(g, xx, y, bwid, bh, rgb(c));
            // Fire-skin darker at one end, the way clamp bricks come out.
            if (r() < 0.3) box(g, xx + (r() < 0.5 ? 0 : bwid * 0.6), y, bwid * 0.4, bh, 'rgba(40,18,12,.25)');
            box(g, xx, y, bwid, 1.2, 'rgba(255,220,190,.07)');
            box(h, xx, y, bwid, bh, `rgb(${170 + r() * 50 | 0},${170 + r() * 50 | 0},${170 + r() * 50 | 0})`);
            // Spalled faces and chipped arrises.
            if (r() < 0.22) {
              const cx = xx + (r() < 0.5 ? 0 : bwid - 6), cy = y + (r() < 0.5 ? 0 : bh - 5), cs = 3 + r() * 5;
              poly(g, [[cx, cy], [cx + cs, cy + r() * 2], [cx + r() * 2, cy + cs * 0.8]], '#5e564d');
              poly(h, [[cx, cy], [cx + cs, cy + r() * 2], [cx + r() * 2, cy + cs * 0.8]], '#505050');
            }
            if (r() < 0.06) { box(g, xx + 3, y + 2, bwid - 8, bh - 4, 'rgba(60,30,22,.5)'); box(h, xx + 3, y + 2, bwid - 8, bh - 4, '#888'); }
          }
        }
      }
      pixels(g, S, (d, i) => {
        scale(d, i, 0.78 + n1[i] * 0.4);
        // Soot runs down from the old smoke; salt blooms where the damp comes through.
        const s = smooth(0.48, 0.85, soot[i]);
        if (s > 0) mixTo(d, i, [22, 18, 16], s * 0.5);
        const e = smooth(0.62, 0.8, salt[i]) * (0.5 + n1[i] * 0.5);
        if (e > 0) mixTo(d, i, [196, 190, 176], e * 0.35);
      });
    },
    // Solid timber, the grain along u: for boards, posts and sleepers cut one at a time (src/stock.js).
    pine: timber([152, 122, 84], 0.5),
    pineDark: timber([104, 78, 52], 0.4),
    sleeper: timber([64, 50, 40], 0.75),
    plankRed: planks([128, 44, 30], [96, 78, 60]),
    plankBrown: planks(null, [86, 66, 48]),
    plankGreen: planks([66, 84, 62], [96, 82, 64]),
    metalBlack: metal([44, 46, 46], 0.45, 2),
    metalRust: metal([96, 62, 44], 0.95, 2),
    metalGrey: metal([98, 108, 110], 0.5, 3),
    metalRed: metal([132, 44, 30], 0.55, 3),
    concrete(g, r, S, h) {
      const n1 = noise(S, 6, 6, r, 5), n2 = noise(S, 24, 24, r, 2), drip = noise(S, 30, 2, r, 3);
      box(g, 0, 0, S, S, '#827b71');
      box(h, 0, 0, S, S, '#808080');
      pixels(g, S, (d, i) => {
        scale(d, i, 0.76 + n1[i] * 0.34 + (n2[i] - 0.5) * 0.1);
        const s = smooth(0.55, 0.85, drip[i]);
        if (s > 0) mixTo(d, i, [52, 48, 42], s * 0.5);
        if (n1[i] > 0.66) mixTo(d, i, [90, 96, 70], (n1[i] - 0.66) * 1.4); // lichen
      });
      grain(g, r, S, 2400, ['#6b655c', '#948d82', '#57524b'], 2, 2);
      for (let i = 0; i < 160; i++) { const x = r() * S, y = r() * S, s = 0.8 + r() * 2; disc(g, x, y, s, 'rgba(30,28,24,.6)'); disc(h, x, y, s, '#404040'); }
      // Formwork joint and a crack or two.
      const fy = S * (0.45 + r() * 0.1);
      line(g, 0, fy, S, fy, 'rgba(30,26,22,.35)', 2); line(h, 0, fy, S, fy, '#505050', 2);
      for (let i = 0; i < 3; i++) { const x = r() * S, y = r() * S, a = r() * TAU; wander(g, RH.rng(i + 40), x, y, a, 10, 9, 1, 'rgba(20,18,16,.8)', 1.2); wander(h, RH.rng(i + 40), x, y, a, 10, 9, 1, '#303030', 1.5); }
    },
    roof(g, r, S, h) {
      // Welsh slate: uneven widths, some slipped, some gone, lichen in the laps.
      const n1 = noise(S, 8, 8, r, 4);
      box(g, 0, 0, S, S, '#15191a');
      box(h, 0, 0, S, S, '#202020');
      const rows = 8, rh = S / rows;
      for (let row = 0; row < rows; row++) {
        let x = -(row % 2) * 20 - r() * 10;
        while (x < S) {
          const sw = 28 + r() * 24;
          if (r() > 0.04) {
            const c = vary([66, 74, 78], r, 0.3), dy = r() < 0.06 ? 6 + r() * 8 : (r() - 0.5) * 2;
            for (const xx of [x, x - S, x + S]) {
              poly(g, [[xx + 1, row * rh + dy], [xx + sw - 1, row * rh + dy + (r() - 0.5) * 2], [xx + sw - 1.5, row * rh + rh + 2 + dy], [xx + 1.5, row * rh + rh + 2 + dy]], rgb(c));
              box(h, xx + 1, row * rh + dy, sw - 2, rh, `rgb(${120 + row % 2 * 20},${120 + row % 2 * 20},${120 + row % 2 * 20})`);
              box(g, xx + 1, row * rh + rh - 3 + dy, sw - 2, 3, 'rgba(0,0,0,.35)');
            }
          }
          x += sw;
        }
      }
      pixels(g, S, (d, i) => {
        scale(d, i, 0.8 + n1[i] * 0.35);
        if (n1[i] > 0.62) mixTo(d, i, [118, 120, 84], (n1[i] - 0.62) * 1.6);
      });
      grain(g, r, S, 700, ['rgba(255,255,255,.05)', 'rgba(0,0,0,.25)', 'rgba(170,166,120,.2)'], 2, 2);
    },
    corrugated(g, r, S, h) {
      const n1 = noise(S, 6, 6, r, 4), streak = noise(S, 40, 3, r, 3);
      const pitch = S / 16;
      pixels(g, S, (d, i, x, y) => {
        // Ridge shading from the profile itself, so it holds when the sheet is turned.
        const ph = Math.cos(((x % pitch) / pitch) * TAU), lum = 92 + ph * 26;
        const o = i * 4;
        d[o] = lum * 0.96; d[o + 1] = lum; d[o + 2] = lum * 1.02; d[o + 3] = 255;
        scale(d, i, 0.78 + n1[i] * 0.4);
        // Galvanising gone, rust coming through from the laps and running down.
        const k = smooth(0.42, 0.72, n1[i] * 0.6 + streak[i] * 0.5 + (y / S) * 0.25);
        if (k > 0) mixTo(d, i, streak[i] > 0.5 ? [112, 56, 26] : [78, 44, 26], k * 0.9);
      });
      pixels(h, S, (d, i, x) => { const v = 128 + Math.cos(((x % pitch) / pitch) * TAU) * 90; const o = i * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; });
      for (let i = 0; i < 6; i++) { const x = r() * S; run(g, r, x, r() * S * 0.2, S * 0.5, 10, 'rgba(70,30,12,A)'); }
      for (let x = pitch * 0.5; x < S; x += pitch * 3) for (const y of [S * 0.05, S * 0.55]) { disc(g, x, y, 2.5, '#2a241e'); disc(h, x, y, 3, '#e0e0e0'); }
      grain(g, r, S, 600, ['rgba(0,0,0,.25)', 'rgba(140,70,30,.3)'], 3, 8);
    },
    sandbag(g, r, S, h) {
      const n1 = noise(S, 6, 6, r, 4);
      box(g, 0, 0, S, S, '#8e7f5e');
      box(h, 0, 0, S, S, '#808080');
      for (let i = 0; i < S; i += 4) { line(g, i, 0, i, S, 'rgba(50,40,24,.22)', 1.2); line(g, 0, i + 2, S, i + 2, 'rgba(50,40,24,.18)', 1.2); line(h, i, 0, i, S, '#606060', 1.4); }
      pixels(g, S, (d, i) => { scale(d, i, 0.7 + n1[i] * 0.45); if (n1[i] < 0.38) mixTo(d, i, [52, 46, 34], (0.38 - n1[i]) * 2); });
      for (let i = 0; i < 4; i++) { const x = r() * S, y = r() * S; poly(g, [[x, y], [x + 8 + r() * 10, y + r() * 4], [x + r() * 4, y + 10]], 'rgba(30,24,16,.7)'); } // splits
      grain(g, r, S, 900, ['rgba(0,0,0,.2)', 'rgba(255,240,200,.1)'], 3, 3);
    },
    coal(g, r, S, h) {
      box(g, 0, 0, S, S, '#0e0e10');
      box(h, 0, 0, S, S, '#202020');
      for (let i = 0; i < 700; i++) {
        const x = r() * S, y = r() * S, s = 3 + r() * r() * 14;
        const pts = [[x - s, y], [x - s * 0.2, y - s * 0.8], [x + s, y - s * 0.1], [x + s * 0.3, y + s * 0.8]];
        poly(g, pts, pick(r, ['#1d1d22', '#26262c', '#0b0b0d', '#2f2f36', '#1a1916']));
        poly(h, pts, `rgb(${90 + r() * 120 | 0},${90 + r() * 120 | 0},${90 + r() * 120 | 0})`);
        if (r() < 0.6) line(g, x - s, y, x - s * 0.2, y - s * 0.8, 'rgba(150,160,180,.28)', 1);
      }
      grain(g, r, S, 600, ['rgba(90,80,70,.2)'], 2, 2); // dust
    },
    crate(g, r, S, h) {
      const fib = noise(S, 3, 40, r, 3), wx = noise(S, 4, 4, r, 4);
      box(g, 0, 0, S, S, '#1a120c');
      box(h, 0, 0, S, S, '#303030');
      const sl = boards(r, S, 5);
      for (const b of sl) { box(g, 0, b.x + 1.5, S, b.w - 3, rgb(vary([150, 116, 78], r, 0.2))); box(h, 0, b.x + 1.5, S, b.w - 3, '#909090'); }
      // Frame and brace stand proud.
      g.save(); g.strokeStyle = '#6e5234'; g.lineWidth = S * 0.12; g.strokeRect(S * 0.06, S * 0.06, S * 0.88, S * 0.88); g.restore();
      h.save(); h.strokeStyle = '#d0d0d0'; h.lineWidth = S * 0.12; h.strokeRect(S * 0.06, S * 0.06, S * 0.88, S * 0.88); h.restore();
      line(g, S * 0.12, S * 0.12, S * 0.88, S * 0.88, '#6e5234', S * 0.11); line(h, S * 0.12, S * 0.12, S * 0.88, S * 0.88, '#d0d0d0', S * 0.11);
      pixels(g, S, (d, i, x, y) => {
        scale(d, i, 0.7 + fib[i] * 0.5);
        mixTo(d, i, [112, 106, 96], smooth(0.4, 0.8, wx[i]) * 0.5);
        mixTo(d, i, [40, 32, 24], Math.max(0, y / S - 0.7) * 1.2); // splash dirt
      });
      g.strokeStyle = 'rgba(20,14,8,.8)'; g.lineWidth = 2; g.strokeRect(S * 0.12, S * 0.12, S * 0.76, S * 0.76); g.strokeRect(1, 1, S - 2, S - 2);
      for (const x of [0.06, 0.94]) for (const y of [0.06, 0.94]) { disc(g, x * S, y * S, 3, '#1e140a'); run(g, r, x * S, y * S, 30, 4, 'rgba(90,40,14,A)'); }
      // Faded consignment stencil.
      g.save(); g.translate(S * 0.5, S * 0.36); g.rotate((r() - 0.5) * 0.05);
      g.font = `800 ${S * 0.1 | 0}px ${STENCIL}`; g.textAlign = 'center'; g.fillStyle = 'rgba(24,18,12,.5)';
      g.fillText(pick(r, ['L.M.S. STORES', 'GREASE  2 CWT', 'SPARES  No 4']), 0, 0);
      g.restore();
    },
    window(g, r, S) {
      // Glazing seen from outside at night: grime, a dim bulb somewhere inside, some panes gone.
      box(g, 0, 0, S, S, '#1b1510');
      const n1 = noise(S, 5, 5, r, 4);
      for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) {
        const px = S * (0.05 + x * 0.315), py = S * (0.05 + y * 0.315), ps = S * 0.27;
        const state = r();
        if (state < 0.18) { // broken: dark hole with shards left in the putty
          box(g, px, py, ps, ps, '#050404');
          for (let k = 0; k < 3; k++) { const ex = px + (r() < 0.5 ? 0 : ps), ey = py + r() * ps; poly(g, [[ex, ey], [ex + (ex > px ? -1 : 1) * ps * (0.2 + r() * 0.4), ey + (r() - 0.5) * ps * 0.4], [ex, ey + ps * 0.3 * r()]], 'rgba(120,96,60,.55)'); }
        } else if (state < 0.28) { // boarded
          box(g, px, py, ps, ps, '#3b2c1e');
          for (let k = 0; k < 3; k++) line(g, px, py + ps * (0.2 + k * 0.3), px + ps, py + ps * (0.15 + k * 0.32), '#2a1e14', 2);
        } else {
          const lit = state > 0.55;
          const c = lit ? pick(r, [[200, 138, 60], [176, 120, 54], [150, 100, 48]]) : [44, 40, 34];
          box(g, px, py, ps, ps, rgb(c));
        }
      }
      // Grime: heavier low in each pane where rain splashes and dust settles.
      const n2 = noise(S, 16, 4, r, 3);
      pixels(g, S, (d, i, x, y) => {
        const py = ((y / S - 0.05) % 0.315) / 0.27;
        scale(d, i, (0.5 + n1[i] * 0.6) * (1 - Math.max(0, py - 0.55) * 0.7) * (0.85 + n2[i] * 0.3));
      });
    },
    arch(g, r, S, h) {
      painters.brick(g, r, S, h);
      // Arched window with an iron frame, a sandstone sill and a ring of headers.
      const cx = S / 2, top = S * 0.38, rad = S * 0.24, x0 = cx - rad, x1 = cx + rad, bot = S * 0.86;
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI + (i / 14) * Math.PI;
        g.save(); g.translate(cx + Math.cos(a) * (rad + S * 0.03), top + Math.sin(a) * (rad + S * 0.03)); g.rotate(a + Math.PI / 2);
        box(g, -S * 0.014, -S * 0.032, S * 0.026, S * 0.064, rgb(vary([110, 56, 42], r, 0.25)));
        g.restore();
      }
      g.fillStyle = '#060708';
      g.beginPath(); g.moveTo(x0, bot); g.lineTo(x0, top); g.arc(cx, top, rad, Math.PI, 0); g.lineTo(x1, bot); g.closePath(); g.fill();
      h.fillStyle = '#101010'; h.fill(new Path2D(`M${x0} ${bot} L${x0} ${top} A${rad} ${rad} 0 0 1 ${x1} ${top} L${x1} ${bot} Z`));
      // Grimy panes, some lit from inside, many smashed through.
      const cols = 4, rows = 6, pw = (x1 - x0) / cols, ph = (bot - top + rad) / rows;
      g.save();
      g.beginPath(); g.moveTo(x0, bot); g.lineTo(x0, top); g.arc(cx, top, rad, Math.PI, 0); g.lineTo(x1, bot); g.closePath(); g.clip();
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const px = x0 + i * pw, py = top - rad + j * ph, st = r();
        if (st < 0.28) continue; // smashed through to the dark
        const tone = st > 0.9 ? [92, 66, 38] : [30 + r() * 14, 34 + r() * 12, 40 + r() * 10];
        box(g, px, py, pw, ph, rgb(tone));
        // Dirt film thicker towards the bottom of each pane, and a sheen line where it catches the sky.
        box(g, px, py + ph * 0.6, pw, ph * 0.4, 'rgba(26,22,18,.5)');
        line(g, px + pw * 0.15, py + ph * 0.85, px + pw * 0.7, py + ph * 0.15, 'rgba(120,130,140,.12)', 3);
        if (st < 0.4) poly(g, [[px, py], [px + pw * (0.3 + r() * 0.6), py], [px, py + ph * (0.3 + r() * 0.6)]], '#040405');
      }
      for (let i = 1; i < cols; i++) line(g, x0 + i * pw + (r() - 0.5), top - rad, x0 + i * pw, bot, '#4a3c32', 4);
      for (let j = 1; j < rows; j++) line(g, x0, top - rad + j * ph, x1, top - rad + j * ph + (r() - 0.5), '#4a3c32', 4);
      g.lineWidth = 6; g.strokeStyle = '#3e322a';
      g.beginPath(); g.moveTo(x0 + 2, bot); g.lineTo(x0 + 2, top); g.arc(cx, top, rad - 2, Math.PI, 0); g.lineTo(x1 - 2, bot); g.stroke();
      g.restore();
      // A bent bar.
      line(g, x0 + pw * 2, top + ph * 1.2, x0 + pw * 2.6, top + ph * 2.4, '#4a3c32', 4);
      // Sill with soot and moss under it.
      box(g, x0 - S * 0.04, bot, x1 - x0 + S * 0.08, S * 0.045, '#8c8070');
      box(g, x0 - S * 0.04, bot + S * 0.035, x1 - x0 + S * 0.08, S * 0.01, 'rgba(0,0,0,.4)');
      box(h, x0 - S * 0.04, bot, x1 - x0 + S * 0.08, S * 0.045, '#e0e0e0');
      run(g, r, cx - rad * 0.5, bot + S * 0.05, S * 0.1, 18, 'rgba(30,34,24,A)');
      run(g, r, cx + rad * 0.4, bot + S * 0.05, S * 0.08, 14, 'rgba(30,34,24,A)');
    },
  };

  // Texture size and finish for each surface; rough and metal feed MeshStandardMaterial.
  const FINISH = {
    brick: { size: 512, rough: 0.92, bump: 1.4 },
    arch: { size: 512, rough: 0.88, bump: 1.2 },
    pine: { size: 256, rough: 0.86, bump: 1.1 },
    pineDark: { size: 256, rough: 0.84, bump: 1.1 },
    sleeper: { size: 256, rough: 0.92, bump: 1.6 },
    plankRed: { size: 512, rough: 0.86, bump: 1.6 },
    plankBrown: { size: 512, rough: 0.9, bump: 1.6 },
    plankGreen: { size: 512, rough: 0.86, bump: 1.6 },
    metalBlack: { size: 256, rough: 0.62, metal: 0.35, bump: 0.8 },
    metalRust: { size: 256, rough: 0.82, metal: 0.25, bump: 1 },
    metalGrey: { size: 256, rough: 0.6, metal: 0.35, bump: 0.8 },
    metalRed: { size: 256, rough: 0.66, metal: 0.2, bump: 0.8 },
    concrete: { size: 256, rough: 0.95, bump: 0.8 },
    roof: { size: 256, rough: 0.7, bump: 1.2 },
    corrugated: { size: 256, rough: 0.68, metal: 0.3, bump: 2 },
    sandbag: { size: 256, rough: 1, bump: 1 },
    coal: { size: 256, rough: 0.55, bump: 1.5 },
    crate: { size: 256, rough: 0.88, bump: 1.4 },
    window: { size: 256, rough: 0.3 },
  };

  const cache = new Map(), bumps = new Map();
  function paint(name) {
    const f = FINISH[name] || {}, S = f.size || 256;
    const c = canvas(S, S), hc = canvas(S, S);
    const h = hc.getContext('2d', { willReadFrequently: true });
    box(h, 0, 0, S, S, '#808080');
    (painters[name] || painters.concrete)(c.getContext('2d', { willReadFrequently: true }), RH.rng(name.length * 977 + name.charCodeAt(0)), S, h);
    cache.set(name, c);
    bumps.set(name, f.bump ? hc : null);
  }
  function surface(name) {
    if (!cache.has(name)) paint(name);
    return cache.get(name);
  }
  // Height canvas for a surface, or null when it has none.
  function surfaceBump(name) {
    if (!cache.has(name)) paint(name);
    return bumps.get(name);
  }
  const finish = (name) => FINISH[name] || { rough: 0.9 };

  // Enamel plate, stencilled by hand: letters not quite in line, enamel chipped to the iron,
  // rust weeping from the bolts, dirt thrown up from below.
  function sign(text, bg, fg) {
    const W = 512, H = 128, c = canvas(W, H), g = c.getContext('2d');
    const r = RH.rng(text.length * 131 + text.charCodeAt(0) * 7);
    box(g, 0, 0, W, H, bg || '#ddd1b0');
    const n1 = noise(128, 6, 2, r, 4);
    g.strokeStyle = fg || '#231d16'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(11 + r() * 2, 11); g.lineTo(W - 11, 10 + r() * 2); g.lineTo(W - 10 - r() * 2, H - 11); g.lineTo(11, H - 10 - r() * 2); g.closePath(); g.stroke();
    let size = 74;
    g.font = `800 ${size}px ${STENCIL}`;
    while (g.measureText(text).width > 440 && size > 24) { size -= 4; g.font = `800 ${size}px ${STENCIL}`; }
    g.textBaseline = 'middle';
    const total = g.measureText(text).width;
    let x = W / 2 - total / 2;
    for (const ch of text) {
      const cw = g.measureText(ch).width;
      g.save();
      g.translate(x + cw / 2 + (r() - 0.5) * 1.5, 68 + (r() - 0.5) * 3);
      g.rotate((r() - 0.5) * 0.045);
      g.globalAlpha = 0.78 + r() * 0.22;
      g.fillStyle = fg || '#231d16'; g.textAlign = 'center';
      g.fillText(ch, 0, 0);
      g.restore();
      x += cw;
    }
    // Ink and enamel worn by the weather, from a stretched noise so it reads as rain wear.
    const img = g.getImageData(0, 0, W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x2 = 0; x2 < W; x2++) {
      const v = n1[(y % 128) * 128 + (x2 >> 2)], o = (y * W + x2) * 4, k = 0.82 + v * 0.3 - (y / H) * 0.12;
      d[o] *= k; d[o + 1] *= k; d[o + 2] *= k * 0.96;
    }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < 14; i++) {
      const cx = r() < 0.5 ? r() * W : (r() < 0.5 ? r() * 30 : W - r() * 30), cy = r() < 0.6 ? (r() < 0.5 ? r() * 20 : H - r() * 20) : r() * H, s = 2 + r() * 7;
      g.beginPath(); g.ellipse(cx, cy, s, s * (0.6 + r() * 0.5), r() * 3, 0, TAU); g.fillStyle = '#2a211c'; g.fill();
      ring(g, cx, cy, s + 1.5, 'rgba(120,60,28,.55)', 2);
    }
    for (const bx of [26, W - 26]) { disc(g, bx, H / 2, 5, '#2c241e'); run(g, r, bx, H / 2 + 4, 40 + r() * 30, 6, 'rgba(110,50,20,A)'); }
    const grd = g.createLinearGradient(0, H * 0.6, 0, H);
    grd.addColorStop(0, 'rgba(40,32,24,0)'); grd.addColorStop(1, 'rgba(40,32,24,.35)');
    box(g, 0, 0, W, H, grd);
    return c;
  }

  // Round soft-edged sprite.
  function puff(hard) {
    const c = canvas(64, 64), g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(hard ? 0.6 : 0.25, `rgba(255,255,255,${hard ? 0.9 : 0.55})`);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return c;
  }

  // Billowy smoke: lumpy, never a clean disc.
  function smoke() {
    const S = 128, c = canvas(S, S), g = c.getContext('2d'), r = RH.rng(88);
    const n1 = noise(S, 4, 4, r, 5);
    const img = g.createImageData(S, S), d = img.data;
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      const dx = x / S - 0.5, dy = y / S - 0.5, rr = Math.sqrt(dx * dx + dy * dy) * 2;
      const a = Math.max(0, 1 - rr * (0.8 + (1 - n1[i]) * 0.7)) * (0.35 + n1[i] * 0.9);
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = Math.min(255, a * 300);
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // Muzzle flash seen side-on and head-on: uneven petals round a hot core.
  function flash() {
    const S = 128, c = canvas(S, S), g = c.getContext('2d'), r = RH.rng(41);
    g.translate(S / 2, S / 2);
    g.globalCompositeOperation = 'lighter';
    const petals = 7;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * TAU + (r() - 0.5) * 0.5, len = S * (0.18 + r() * 0.3), wid = S * (0.04 + r() * 0.05);
      g.save(); g.rotate(a);
      const grd = g.createLinearGradient(0, 0, len, 0);
      grd.addColorStop(0, 'rgba(255,255,255,.9)'); grd.addColorStop(0.5, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.beginPath(); g.moveTo(0, -wid); g.quadraticCurveTo(len * 0.5, -wid * 0.8, len, 0); g.quadraticCurveTo(len * 0.5, wid * 0.8, 0, wid); g.closePath(); g.fill();
      g.restore();
    }
    const core = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.16);
    core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = core; g.fillRect(-S / 2, -S / 2, S, S);
    return c;
  }

  // Clump of weeds for cross-quads: rosebay, dock and grass, alpha cut.
  function weeds() {
    const S = 128, c = canvas(S, S), g = c.getContext('2d'), r = RH.rng(19);
    for (let i = 0; i < 46; i++) {
      const x = S * (0.15 + r() * 0.7), lean = (r() - 0.5) * 30, hgt = S * (0.3 + r() * r() * 0.65);
      g.beginPath(); g.moveTo(x - 1.6, S); g.quadraticCurveTo(x + lean * 0.3, S - hgt * 0.6, x + lean, S - hgt); g.lineTo(x + 1.6, S);
      g.fillStyle = pick(r, ['#5e6a3a', '#707244', '#4c5630', '#837c4e', '#968658', '#6a6238']); g.fill();
    }
    for (let i = 0; i < 6; i++) { // broad dock leaves
      const x = S * (0.25 + r() * 0.5), y = S * (0.7 + r() * 0.25);
      g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 1.6); g.scale(1, 2.4);
      disc(g, 0, -5, 5 + r() * 3, pick(r, ['#3e4a2a', '#4d5530', '#5e5434'])); g.restore();
    }
    return c;
  }

  // Soft-edged irregular blob used as a puddle mask.
  function blob(seed) {
    const S = 128, c = canvas(S, S), g = c.getContext('2d'), r = RH.rng(seed);
    const n1 = noise(S, 4, 4, r, 4);
    const img = g.createImageData(S, S), d = img.data;
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      const dx = x / S - 0.5, dy = y / S - 0.5, rr = Math.sqrt(dx * dx + dy * dy) * 2;
      const a = smooth(0.95, 0.7, rr + (n1[i] - 0.5) * 0.7);
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // hue: optional colour for a special item's pad.
  // The mark under a pickup (src/rarity.js): the colour says how rare, the outline what kind of thing it is (a circle for
  // guns, a hexagon for power-ups, a rounded cross for health), and every step up the ladder adds to it: ticks, chevrons,
  // a second band, a star, and for the one mythic gun a crown of flames.
  const pads = {};
  function pad(tier, kind) {
    const key = tier.id + kind;
    if (pads[key]) return pads[key];
    const S = 512, m = S / 2, c = (pads[key] = canvas(S, S)), g = c.getContext('2d'), r = RH.rng(90 + tier.rank), n = tier.rank;
    const { main, light, deep } = tier;
    // The outline at distance d from the middle.
    const shape = (d) => {
      g.beginPath();
      if (kind === 'power') for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + TAU / 12; g[i ? 'lineTo' : 'moveTo'](m + Math.cos(a) * d * 1.06, m + Math.sin(a) * d * 1.06); }
      else if (kind === 'health') {
        const w = d * 0.44, q = d * 0.13;
        const P = [[-w, -d], [w, -d], [w, -w], [d, -w], [d, w], [w, w], [w, d], [-w, d], [-w, w], [-d, w], [-d, -w], [-w, -w]];
        P.forEach(([x, y], i) => { const [x1, y1] = P[(i + 1) % 12]; if (!i) g.moveTo(m + (x + P[11][0]) / 2, m + (y + P[11][1]) / 2); g.arcTo(m + x, m + y, m + (x + x1) / 2, m + (y + y1) / 2, q); });
      } else g.arc(m, m, d, 0, TAU);
      g.closePath();
    };
    const band = (d, w, col, alpha) => { g.globalAlpha = alpha; shape(d); g.lineWidth = w; g.strokeStyle = col; g.lineJoin = 'round'; g.stroke(); g.globalAlpha = 1; };
    // The floor inside glows up towards the band, more so the rarer it is.
    const gr = g.createRadialGradient(m, m, 60, m, m, 230);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.55, deep + '55'); gr.addColorStop(1, main);
    g.globalAlpha = 0.26 + n * 0.05; g.fillStyle = gr; shape(216); g.fill();
    // The heavy band: shadow, paint, and a lit inner edge.
    band(222, 24, deep, 0.75);
    band(222, 15, main, 1);
    band(217, 4, light, 0.9);
    if (n >= 4) { band(194, 9, main, 0.9); band(194, 3, light, 0.7); }
    else band(196, 3, main, 0.55);
    if (kind !== 'health') {
      // Ticks from uncommon up, a chevron for every quarter from rare up.
      if (n >= 2) for (let i = 0; i < 48; i++) {
        const a = (i / 48) * TAU, big = i % 6 === 0, d = n >= 4 ? 184 : 192;
        g.globalAlpha = 0.85; line(g, m + Math.cos(a) * (d - (big ? 22 : 10)), m + Math.sin(a) * (d - (big ? 22 : 10)), m + Math.cos(a) * d, m + Math.sin(a) * d, big ? light : main, big ? 9 : 3);
      }
      if (n >= 3) for (let i = 0; i < 4; i++) {
        g.save(); g.translate(m, m); g.rotate((i / 4) * TAU + TAU / 8);
        for (let k = 0; k < Math.min(3, n - 2); k++) { g.globalAlpha = 0.95 - k * 0.25; g.lineWidth = 10; g.lineJoin = 'miter'; g.strokeStyle = k ? main : light; g.beginPath(); g.moveTo(-22, -150 + k * 21); g.lineTo(0, -132 + k * 21); g.lineTo(22, -150 + k * 21); g.stroke(); }
        g.restore();
      }
      // Legendary: a long-rayed star. Mythic: flames all round, inside the band.
      if (n === 5) for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU, len = i % 2 ? 74 : 118, w = i % 2 ? 0.045 : 0.075;
        g.globalAlpha = i % 2 ? 0.5 : 0.75; g.fillStyle = i % 2 ? main : light;
        g.beginPath(); g.moveTo(m + Math.cos(a - w) * 40, m + Math.sin(a - w) * 40); g.lineTo(m + Math.cos(a) * len, m + Math.sin(a) * len); g.lineTo(m + Math.cos(a + w) * 40, m + Math.sin(a + w) * 40); g.fill();
      }
      if (n === 6) for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU, h = 34 + r() * 34, b = 0.13;
        const at = (q, d) => [m + Math.cos(a + q) * d, m + Math.sin(a + q) * d];
        for (const [k, col, al] of [[1, main, 0.85], [0.55, light, 0.8]]) {
          g.globalAlpha = al; g.fillStyle = col; g.beginPath(); g.moveTo(...at(-b * k, 182)); g.quadraticCurveTo(...at(-b * 0.2, 182 - h * 0.4 * k), ...at(0.07, 182 - h * k)); g.quadraticCurveTo(...at(b * 0.7, 182 - h * 0.3 * k), ...at(b * k, 182)); g.fill();
        }
      }
    }
    g.globalAlpha = 1;
    // Scuffed where people have run across it, less so on the ones nobody has worn out yet.
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 520 - n * 60; i++) { const a = r() * TAU, d = 140 + r() * 96; g.fillStyle = `rgba(0,0,0,${0.12 + r() * 0.45})`; g.save(); g.translate(m + Math.cos(a) * d, m + Math.sin(a) * d); g.rotate(a + Math.PI / 2 + (r() - 0.5)); g.fillRect(-r() * 11, -1, 2 + r() * 16, 1 + r() * 2.4); g.restore(); }
    g.globalCompositeOperation = 'source-over';
    return c;
  }

  // Weathering laid over a material in the shader, in world space, so big surfaces stop reading as one
  // tile repeated: slow patches of lighter and darker, grime and damp gathering towards the foot,
  // and roughness that wanders with them. o: amp (value swing), scale (patches per metre), grime
  // (how dark the foot goes), gh (metres it climbs), y0 (where the foot is), tint (grime colour
  // multiplier), rough (roughness swing), local (patches ride with the object, for moving parts).
  const WEATHER_GLSL = [
    'varying vec3 vWthr;',
    'float wthrH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }',
    'float wthrV(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(wthrH(i), wthrH(i + vec2(1.0, 0.0)), f.x), mix(wthrH(i + vec2(0.0, 1.0)), wthrH(i + vec2(1.0, 1.0)), f.x), f.y); }',
  ].join('\n');
  function weather(material, o) {
    if (!material || material.userData.weathered) return material;
    o = Object.assign({ amp: 0.14, scale: 0.35, grime: 0.35, gh: 1.1, y0: 0, tint: [0.62, 0.56, 0.5], rough: 0.18, local: false }, o || {});
    // The numbers go in as uniforms, so every weathered surface of a map shares one shader (a shader each took
    // seconds to build at the start of a map).
    const f = (v) => +(+v).toFixed(4), V = globalThis.THREE.Vector4;
    const U = { uWthrA: { value: new V(f(o.scale), f(o.amp * 2), f(o.y0), f(o.gh)) }, uWthrB: { value: new V(f(o.grime), f(o.rough * 2), f(34 / o.scale), o.local ? 1 : 0) }, uWthrT: { value: new V(f(o.tint[0]), f(o.tint[1]), f(o.tint[2]), f(o.grime * 0.12)) } };
    const prev = material.onBeforeCompile;
    material.userData.weathered = true;
    material.userData.weather = o;
    material.onBeforeCompile = (sh, renderer) => {
      if (prev) prev(sh, renderer);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWthr;\nuniform vec4 uWthrB;')
        .replace('#include <project_vertex>', [
          '#include <project_vertex>',
          '{ vec4 wq = vec4(transformed, 1.0);',
          '#ifdef USE_INSTANCING',
          '  wq = instanceMatrix * wq;',
          '#endif',
          '  vWthr = (modelMatrix * wq).xyz; if (uWthrB.w > 0.5) vWthr.xz = wq.xz; }',
        ].join('\n'));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uWthrA, uWthrB, uWthrT;\n' + WEATHER_GLSL)
        .replace('#include <map_fragment>', [
          '#include <map_fragment>',
          'float wthrK, wthrG;',
          '{ vec3 wp = vWthr * uWthrA.x;',
          // Two skewed planes so floors and walls facing any way all get the full pattern.
          '  vec2 q = vec2(wp.x + wp.z * 0.71, wp.y + wp.z * 0.53 - wp.x * 0.29);',
          '  float n1 = wthrV(q) * 0.6 + wthrV(q * 2.3 + 7.1) * 0.4, n2 = wthrV(q * 6.1 + 3.7);',
          '  wthrK = n1 * 0.75 + n2 * 0.25;',
          '  diffuseColor.rgb *= 1.0 + (wthrK - 0.5) * uWthrA.y;',
          '  float lift = (vWthr.y - uWthrA.z) / uWthrA.w;',
          '  wthrG = clamp((1.0 - smoothstep(0.0, 1.0, lift + (n2 - 0.5) * 0.5)) * (0.55 + n1 * 0.9), 0.0, 1.0);',
          // Close up the painted tile runs out of pixels: a fine grain takes over, gone again before it could shimmer.
          '  vec2 gq = q * uWthrB.z; float gf = clamp(1.0 - max(fwidth(gq.x), fwidth(gq.y)) * 1.1, 0.0, 1.0);',
          '  if (gf > 0.0) diffuseColor.rgb *= 1.0 + ((wthrV(gq) * 0.55 + wthrV(gq * 2.7 + 5.3) * 0.45) - 0.5) * 0.34 * gf;',
          '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uWthrT.rgb, wthrG * uWthrB.x); }',
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (1.0 + (wthrK - 0.5) * uWthrB.y) - wthrG * uWthrT.w, 0.04, 1.0);');
    };
    const key = 'wthr', prevKey = material.customProgramCacheKey;
    material.customProgramCacheKey = () => (prevKey ? prevKey.call(material) : '') + key;
    material.needsUpdate = true;
    return material;
  }

  // Plain one-colour materials (iron, painted trim, rubber) get a surface of their own in the shader: broad
  // uneven tone, rain streaks down upright faces, dust on top ones, fine grain and small knocks that show the
  // stuff underneath, and a roughness that follows them. It lives in the object's own space, so moving parts
  // carry it along, and every such material shares one of two programs (metal or not).
  function detail(material) {
    if (!material || !material.isMeshStandardMaterial || material.map || material.transparent || material.userData.weathered || material.userData.detailed) return material;
    if (material.roughness < 0.15 || material.vertexColors || material.normalMap) return material;
    const metal = material.metalness >= 0.3;
    const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey;
    material.userData.detailed = true;
    material.onBeforeCompile = (sh, renderer) => {
      if (prev) prev.call(material, sh, renderer);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWthr; varying vec3 vWthrN;')
        .replace('#include <project_vertex>', [
          '#include <project_vertex>',
          '{ vec4 wq = vec4(transformed, 1.0); vec3 wn = objectNormal;',
          '#ifdef USE_INSTANCING',
          '  wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn;',
          '#endif',
          '  vWthr = wq.xyz; vWthrN = wn; }',
        ].join('\n'));
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWthrN;\n' + WEATHER_GLSL)
        .replace('#include <map_fragment>', [
          '#include <map_fragment>',
          'float dtlK, dtlC = 0.0;',
          '{ vec3 dn = abs(normalize(vWthrN));',
          // The plane the face lies closest to.
          '  vec2 q = dn.y > 0.7 ? vWthr.xz : dn.x > dn.z ? vWthr.zy : vWthr.xy;',
          '  float up = smoothstep(0.6, 0.95, normalize(vWthrN).y);',
          '  float n1 = wthrV(q * 2.6 + 11.0) * 0.6 + wthrV(q * 7.3 + 3.0) * 0.4;',
          '  float st = dn.y > 0.7 ? 0.5 : wthrV(vec2(q.x * 21.0, q.y * 1.7) + 5.0);',
          '  dtlK = n1 * 0.62 + st * 0.38;',
          '  diffuseColor.rgb *= 0.86 + dtlK * 0.3;',
          '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.8 + vec3(0.03, 0.026, 0.02), up * n1 * 0.6);',
          '  vec2 gq = q * 60.0; float gf = clamp(1.0 - max(fwidth(gq.x), fwidth(gq.y)) * 1.1, 0.0, 1.0);',
          '  if (gf > 0.0) {',
          '    float g1 = wthrV(gq), g2 = wthrV(gq * 0.43 + 9.0);',
          '    diffuseColor.rgb *= 1.0 + (g1 - 0.5) * 0.2 * gf;',
          '    dtlC = smoothstep(0.8, 0.86, g2 * 0.8 + n1 * 0.32) * gf;',
          metal ? '    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.095, 0.045) + diffuseColor.rgb * 0.25, dtlC * 0.55);'
            : '    diffuseColor.rgb *= 1.0 - dtlC * 0.35;',
          '  } }',
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.8 + dtlK * 0.4) + dtlC * 0.2, 0.05, 1.0);');
    };
    const key = 'dtl' + (metal ? 'm' : 'd');
    material.customProgramCacheKey = () => (prevKey ? prevKey.call(material) : '') + key;
    material.needsUpdate = true;
    return material;
  }

  // Leaves and grass on crossed cards, whose normals point up like the ground's: three.js turns a normal round on
  // the back of a card, which lit half of every clump from below and left it black. Both sides now light alike.
  function leafLight(material) {
    const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey;
    material.onBeforeCompile = (sh, renderer) => {
      if (prev) prev.call(material, sh, renderer);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;\n#endif');
    };
    material.customProgramCacheKey = () => (prevKey ? prevKey.call(material) : '') + 'leaf';
    material.userData.detailed = true;
    return material;
  }

  // Consignment marks for the crates: stencilled by hand and half rubbed off.
  function consign() {
    const c = canvas(256, 128), g = c.getContext('2d'), r = RH.rng(512);
    g.fillStyle = 'rgba(22,16,11,.86)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `800 40px ${STENCIL}`; g.fillText('L.M.S. STORES', 128, 40, 236);
    g.font = `800 26px ${STENCIL}`; g.fillText('SPARES  No 4   2 CWT', 128, 82, 230);
    g.fillStyle = 'rgba(120,30,20,.8)'; for (const x of [24, 232]) poly(g, [[x, 100], [x - 10, 116], [x + 10, 116]], 'rgba(120,30,20,.8)');
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.8})`; g.fillRect(r() * 256, r() * 128, 1 + r() * 7, 0.6 + r() * 1.6); }
    return c;
  }

  // How each yard surface weathers (see weather); missing means left alone.
  const WEATHERING = {
    brick: { amp: 0.17, scale: 0.28, grime: 0.5, gh: 1.4, tint: [0.55, 0.5, 0.46], rough: 0.12 },
    arch: { amp: 0.12, scale: 0.28, grime: 0.3, gh: 1.4 },
    concrete: { amp: 0.16, scale: 0.4, grime: 0.42, gh: 0.9, tint: [0.6, 0.58, 0.52] },
    pine: { amp: 0.14, scale: 0.6, grime: 0.35, gh: 0.6, tint: [0.6, 0.52, 0.44] },
    pineDark: { amp: 0.14, scale: 0.6, grime: 0.3, gh: 0.6, tint: [0.6, 0.52, 0.44] },
    sleeper: { amp: 0.16, scale: 0.6, grime: 0.3, gh: 0.5, tint: [0.6, 0.52, 0.44] },
    plankRed: { amp: 0.15, scale: 0.45, grime: 0.42, gh: 1.0, tint: [0.55, 0.48, 0.42] },
    plankBrown: { amp: 0.15, scale: 0.45, grime: 0.36, gh: 0.9, tint: [0.6, 0.52, 0.44] },
    plankGreen: { amp: 0.15, scale: 0.45, grime: 0.42, gh: 1.0, tint: [0.55, 0.5, 0.42] },
    metalBlack: { amp: 0.12, scale: 0.5, grime: 0.25, gh: 0.7, tint: [0.7, 0.55, 0.42], rough: 0.25 },
    metalRust: { amp: 0.16, scale: 0.5, grime: 0.3, gh: 0.8, tint: [0.7, 0.55, 0.42], rough: 0.2 },
    metalGrey: { amp: 0.12, scale: 0.5, grime: 0.35, gh: 0.8, tint: [0.62, 0.52, 0.42], rough: 0.25 },
    metalRed: { amp: 0.12, scale: 0.5, grime: 0.35, gh: 0.7, tint: [0.62, 0.5, 0.42], rough: 0.25 },
    roof: { amp: 0.14, scale: 0.4, grime: 0, rough: 0.25 },
    corrugated: { amp: 0.16, scale: 0.4, grime: 0, rough: 0.3 },
    sandbag: { amp: 0.12, scale: 0.6, grime: 0.3, gh: 0.5 },
    coal: { amp: 0.1, scale: 0.7, grime: 0, rough: 0.3 },
    crate: { amp: 0.12, scale: 0.6, grime: 0.35, gh: 0.6, tint: [0.6, 0.52, 0.44] },
  };
  const weathering = (name) => WEATHERING[name] || null;

  Object.assign(RH, { STENCIL, art: { weather, weathering, detail, leafLight, consign, canvas, ground, surface, surfaceBump, finish, sign, puff, smoke, flash, weeds, blob, pad, mirrored, noise, valueNoise, disc, ring, box, line, poly } });
})(globalThis.RH = globalThis.RH || {});
