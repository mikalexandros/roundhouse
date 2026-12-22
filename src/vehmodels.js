// Military machines for the base mode: tank, fighter jet, drone, missile truck and their munitions, with animation rigs.
(function (RH) {
  'use strict';

  // Frames: metres, forward +X, up +Y, left -Z / right +Z. Static parts of every model are baked into a few merged
  // meshes per moving part; each type is built once per kit and team and cloned, so instances share geometry.

  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const FALLBACK_TEAM = [
    { main: '#ff6a3d', coat: '#b8432a', dark: '#6e2617' },
    { main: '#3fd6c8', coat: '#23807c', dark: '#12494a' },
  ];
  const teamOf = (t) => (RH.TEAM && RH.TEAM[t]) || FALLBACK_TEAM[t] || FALLBACK_TEAM[0];
  const STENCIL = () => RH.STENCIL || '"Bahnschrift Condensed", "Arial Narrow", sans-serif';

  // ---------- small utilities ----------

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hashKey = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const rgbOf = (hex) => { const v = typeof hex === 'string' ? parseInt(hex.slice(1), 16) : hex; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a === undefined ? 1 : a})`;
  const tint = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const hexNum = (s) => parseInt(s.slice(1), 16);

  function makeCanvas(w, h) {
    if (RH.art && RH.art.canvas) return RH.art.canvas(w, h);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  // Painted canvases are shared by every kit; painters get (g, r, w, h).
  const CANVAS = new Map();
  function painted(key, w, h, fn) {
    let c = CANVAS.get(key);
    if (!c) {
      c = makeCanvas(w, h);
      fn(c.getContext('2d'), rng(hashKey(key)), w, h);
      CANVAS.set(key, c);
    }
    return c;
  }

  // Tileable value noise in 0..1 over an n x n tile.
  function noise(n, cells, r, oct) {
    const out = new Float32Array(n * n);
    let amp = 1, total = 0, cx = cells;
    for (let o = 0; o < (oct || 4); o++, cx *= 2, amp *= 0.5) {
      const lat = new Float32Array(cx * cx);
      for (let i = 0; i < lat.length; i++) lat[i] = r();
      for (let y = 0; y < n; y++) {
        const fy = (y / n) * cx, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % cx;
        for (let x = 0; x < n; x++) {
          const fx = (x / n) * cx, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cx;
          const a = lat[y0 * cx + x0], b = lat[y0 * cx + x1], c = lat[y1 * cx + x0], d = lat[y1 * cx + x1];
          out[y * n + x] += amp * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy);
        }
      }
      total += amp;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  }
  // Re-centres noise so thresholds cover predictable areas whatever the octave mix.
  function normalise(f) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < f.length; i++) { if (f[i] < lo) lo = f[i]; if (f[i] > hi) hi = f[i]; }
    const k = 1 / Math.max(1e-6, hi - lo);
    for (let i = 0; i < f.length; i++) f[i] = (f[i] - lo) * k;
    return f;
  }

  // Draws near an edge again on the far side so the tile has no seam.
  function wrap(n, x, y, reach, fn) {
    for (let dx = -n; dx <= n; dx += n) for (let dy = -n; dy <= n; dy += n) {
      const px = x + dx, py = y + dy;
      if (px < -reach || px > n + reach || py < -reach || py > n + reach) continue;
      fn(px, py);
    }
  }
  function blot(g, n, x, y, rad, col, a) {
    wrap(n, x, y, rad, (px, py) => {
      const grd = g.createRadialGradient(px, py, 0, px, py, rad);
      grd.addColorStop(0, css(col, a)); grd.addColorStop(1, css(col, 0));
      g.fillStyle = grd; g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    });
  }
  function scratches(g, r, n, col, count, len, a) {
    g.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = r() * n, y = r() * n, ang = r() * TAU, l = len * (0.3 + r());
      const ex = Math.cos(ang) * l, ey = Math.sin(ang) * l;
      wrap(n, x, y, l, (px, py) => {
        g.beginPath(); g.moveTo(px, py);
        g.quadraticCurveTo(px + ex * 0.5 + (r() - 0.5) * 4, py + ey * 0.5 + (r() - 0.5) * 4, px + ex, py + ey);
        g.strokeStyle = css(col, a * (0.4 + r() * 0.6)); g.lineWidth = 0.6 + r() * 0.9; g.stroke();
      });
    }
  }
  function chip(g, r, n, x, y, size, col, edge) {
    const pts = [], k = 5 + Math.floor(r() * 4);
    for (let i = 0; i < k; i++) {
      const a = (i / k) * TAU + r() * 0.5, d = size * (0.45 + r() * 0.7);
      pts.push([Math.cos(a) * d, Math.sin(a) * d * (0.6 + r() * 0.5)]);
    }
    wrap(n, x, y, size * 1.5, (px, py) => {
      const path = () => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(px + p[0], py + p[1]) : g.moveTo(px + p[0], py + p[1]))); g.closePath(); };
      if (edge) { path(); g.strokeStyle = css(edge, 0.5); g.lineWidth = 1.5; g.stroke(); }
      path(); g.fillStyle = css(col); g.fill();
    });
  }
  // Grime running down from a point: canvas y grows downwards, and planar UVs put world-down there too.
  function streak(g, r, n, x, y, len, w, col, a) {
    wrap(n, x, y, len + w, (px, py) => {
      const grd = g.createLinearGradient(0, py, 0, py + len);
      grd.addColorStop(0, css(col, a)); grd.addColorStop(1, css(col, 0));
      g.fillStyle = grd;
      g.beginPath(); g.moveTo(px - w / 2, py); g.lineTo(px + w / 2, py); g.lineTo(px + w * 0.15, py + len); g.lineTo(px - w * 0.15, py + len); g.closePath(); g.fill();
    });
  }

  // ---------- painters ----------

  // Camouflage. 'ground' schemes have big soft-edged blotches; 'air' schemes add panel lines and rivets.
  const CAMO = {
    ground0: { base: [190, 166, 120], spots: [[146, 114, 74], [104, 80, 54], [214, 198, 158]], dust: [206, 186, 146], grime: [70, 56, 40] },
    ground1: { base: [88, 96, 66], spots: [[58, 66, 44], [118, 120, 96], [40, 42, 34]], dust: [140, 130, 104], grime: [44, 40, 30] },
    air0: { base: [184, 166, 130], spots: [[150, 126, 92], [204, 190, 158], [168, 146, 110]], dust: [214, 200, 170], grime: [60, 52, 44] },
    air1: { base: [112, 122, 110], spots: [[82, 92, 84], [136, 144, 132], [96, 106, 96]], dust: [160, 164, 150], grime: [40, 42, 40] },
  };
  function paintCamo(pal, air) {
    return (g, r, n) => {
      const f1 = normalise(noise(n, air ? 3 : 4, r, 5)), f2 = normalise(noise(n, air ? 3 : 4, r, 5)), f3 = normalise(noise(n, 5, r, 4));
      const grain = noise(n, 64, r, 2), fine = noise(n, 128, r, 1);
      const img = g.createImageData(n, n), d = img.data, s = pal.spots;
      const edge = air ? 0.006 : 0.012;
      for (let i = 0; i < n * n; i++) {
        let c0 = pal.base[0], c1 = pal.base[1], c2 = pal.base[2];
        const w1 = sstep(0.6 - edge, 0.6 + edge, f1[i]);
        const w2 = sstep(0.62 - edge, 0.62 + edge, f2[i]) * (1 - w1);
        const w3 = sstep(0.3 + edge, 0.3 - edge, f3[i]) * (1 - w1) * (1 - w2);
        c0 += (s[0][0] - c0) * w1; c1 += (s[0][1] - c1) * w1; c2 += (s[0][2] - c2) * w1;
        c0 += (s[1][0] - c0) * w2; c1 += (s[1][1] - c1) * w2; c2 += (s[1][2] - c2) * w2;
        c0 += (s[2][0] - c0) * w3; c1 += (s[2][1] - c1) * w3; c2 += (s[2][2] - c2) * w3;
        const k = 0.9 + grain[i] * 0.14 + (fine[i] - 0.5) * 0.08;
        d[i * 4] = c0 * k; d[i * 4 + 1] = c1 * k; d[i * 4 + 2] = c2 * k; d[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      if (air) {
        // Panel layout: full-width seams, panels staggered between them, rivet rows along the seams.
        const rows = [];
        for (let y = 0; y < n;) { rows.push(y); y += 40 + Math.floor(r() * 50); }
        for (let ri = 0; ri < rows.length; ri++) {
          const y0 = rows[ri], y1 = ri + 1 < rows.length ? rows[ri + 1] : n;
          if (r() < 0.5) { g.fillStyle = css(tint(pal.base, r() < 0.5 ? 0.95 : 1.05), 0.35); g.fillRect(r() * n, y0, 40 + r() * 80, y1 - y0); }
          g.fillStyle = 'rgba(20,20,18,.5)'; g.fillRect(0, y0, n, 1);
          g.fillStyle = 'rgba(255,255,240,.12)'; g.fillRect(0, y0 + 1, n, 1);
          for (let x = 0; x < n; x += 3 + Math.floor(r() * 2)) if (r() < 0.8) { g.fillStyle = 'rgba(30,28,24,.28)'; g.fillRect(x, y0 + 3, 1, 1); }
          for (let x = r() * 60; x < n; x += 50 + r() * 90) {
            g.fillStyle = 'rgba(20,20,18,.45)'; g.fillRect(x, y0, 1, y1 - y0);
            for (let y = y0 + 3; y < y1 - 2; y += 4) { g.fillStyle = 'rgba(30,28,24,.25)'; g.fillRect(x + 3, y, 1, 1); }
          }
        }
        // Access hatches with fastener dots, small vents.
        for (let i = 0; i < 14; i++) {
          const x = r() * n, y = r() * n, w = 10 + r() * 22, h = 8 + r() * 16;
          g.strokeStyle = 'rgba(20,20,18,.45)'; g.lineWidth = 1; g.strokeRect(x, y, w, h);
          for (const [px, py] of [[x + 2, y + 2], [x + w - 2, y + 2], [x + 2, y + h - 2], [x + w - 2, y + h - 2]]) { g.fillStyle = 'rgba(20,20,18,.5)'; g.fillRect(px - 0.5, py - 0.5, 1.5, 1.5); }
        }
        for (let i = 0; i < 20; i++) blot(g, n, r() * n, r() * n, 6 + r() * 26, pal.grime, 0.05 + r() * 0.06);
        for (let i = 0; i < 30; i++) streak(g, r, n, r() * n, r() * n, 20 + r() * 60, 2 + r() * 6, pal.grime, 0.08 + r() * 0.08);
        scratches(g, r, n, tint(pal.base, 1.25), 30, 10, 0.25);
        return;
      }
      // Ground vehicle weathering: dust, rain-streaked grime, chipped edges and scratches through to primer.
      for (let i = 0; i < 40; i++) blot(g, n, r() * n, r() * n, 12 + r() * 60, pal.dust, 0.06 + r() * 0.1);
      for (let i = 0; i < 18; i++) blot(g, n, r() * n, r() * n, 8 + r() * 30, pal.grime, 0.06 + r() * 0.08);
      for (let i = 0; i < 70; i++) streak(g, r, n, r() * n, r() * n, 20 + r() * 90, 2 + r() * 7, pal.grime, 0.07 + r() * 0.12);
      for (let i = 0; i < 20; i++) streak(g, r, n, r() * n, r() * n, 30 + r() * 60, 6 + r() * 10, pal.dust, 0.08 + r() * 0.08);
      for (let i = 0; i < 90; i++) {
        const big = r() < 0.12;
        chip(g, r, n, r() * n, r() * n, big ? 2 + r() * 3 : 0.6 + r() * 1.4, r() < 0.4 ? [92, 74, 56] : [58, 56, 50], big ? tint(pal.base, 1.15) : null);
      }
      scratches(g, r, n, tint(pal.base, 1.3), 50, 14, 0.35);
      scratches(g, r, n, [60, 56, 50], 20, 10, 0.3);
      for (let i = 0; i < 1500; i++) { g.fillStyle = css(r() < 0.5 ? pal.grime : pal.dust, 0.2 + r() * 0.3); g.fillRect(r() * n, r() * n, 1, 1); }
    };
  }
  // Bare or dark-painted steel.
  function paintMetal(base, rust) {
    return (g, r, n) => {
      const c = rgbOf(base);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      for (let i = 0; i < 40; i++) blot(g, n, r() * n, r() * n, n * (0.05 + r() * 0.2), tint(c, 0.75 + r() * 0.5), 0.3);
      for (let y = 0; y < n; y++) { g.fillStyle = css(tint(c, 0.92 + r() * 0.16), 0.2); g.fillRect(0, y, n, 1); }
      scratches(g, r, n, tint(c, 1.8), 40, n * 0.08, 0.3);
      if (rust) for (let i = 0; i < 30; i++) blot(g, n, r() * n, r() * n, 3 + r() * n * 0.06, [112, 64, 34], 0.15 + r() * 0.25);
      for (let i = 0; i < 400; i++) { g.fillStyle = css(tint(c, r() < 0.5 ? 0.6 : 1.4), 0.4); g.fillRect(r() * n, r() * n, 1, 1); }
    };
  }
  function paintRubber(g, r, n) {
    const c = [34, 33, 31];
    g.fillStyle = css(c); g.fillRect(0, 0, n, n);
    for (let i = 0; i < 30; i++) blot(g, n, r() * n, r() * n, 6 + r() * 20, r() < 0.5 ? [70, 62, 50] : [20, 20, 19], 0.25);
    for (let i = 0; i < 900; i++) { g.fillStyle = css(r() < 0.5 ? [16, 16, 15] : [70, 66, 58], 0.5); g.fillRect(r() * n, r() * n, 1, 1); }
  }
  // Louvred grille: dark gaps between slats, dust caught on the slat tops.
  function paintGrille(g, r, n) {
    g.fillStyle = '#0c0c0b'; g.fillRect(0, 0, n, n);
    const step = n / 8;
    for (let i = 0; i < 8; i++) {
      const y = i * step;
      const grd = g.createLinearGradient(0, y, 0, y + step * 0.62);
      grd.addColorStop(0, '#6c6658'); grd.addColorStop(0.5, '#3e3b35'); grd.addColorStop(1, '#22211e');
      g.fillStyle = grd; g.fillRect(0, y, n, step * 0.62);
    }
    for (let i = 0; i < 30; i++) blot(g, n, r() * n, r() * n, 6 + r() * 20, [120, 104, 80], 0.2);
  }
  function paintCloth(hex, net) {
    return (g, r, n) => {
      const c = rgbOf(hex);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      for (let i = 0; i < 26; i++) blot(g, n, r() * n, r() * n, n * (0.05 + r() * 0.2), tint(c, 0.75 + r() * 0.45), 0.35);
      for (let y = 0; y < n; y += 2) { g.fillStyle = css(tint(c, r() < 0.5 ? 0.84 : 1.1), 0.3); g.fillRect(0, y, n, 1); }
      for (let x = 1; x < n; x += 2) { g.fillStyle = css(tint(c, 0.88), 0.2); g.fillRect(x, 0, 1, n); }
      if (net) {
        // Camo net: leaf scrim in two greens or sands, tied in a diamond mesh.
        const tones = net === 'sand' ? [[176, 150, 104], [128, 100, 66], [204, 186, 140]] : [[64, 74, 46], [94, 98, 64], [40, 46, 32]];
        for (let i = 0; i < 260; i++) {
          const x = r() * n, y = r() * n, s = 3 + r() * 9, col = tones[Math.floor(r() * 3)];
          chip(g, r, n, x, y, s, col, null);
        }
        g.strokeStyle = 'rgba(20,18,14,.55)'; g.lineWidth = 1;
        for (let i = -n; i < n * 2; i += 12) {
          g.beginPath(); g.moveTo(i, 0); g.lineTo(i + n, n); g.stroke();
          g.beginPath(); g.moveTo(i, n); g.lineTo(i + n, 0); g.stroke();
        }
      }
      for (let i = 0; i < 10; i++) blot(g, n, r() * n, r() * n, 8 + r() * 20, [70, 58, 42], 0.15);
    };
  }
  function paintWood(g, r, n) {
    const c = [120, 96, 64];
    g.fillStyle = css(c); g.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 1 + r() * 3) {
      const ph = r() * TAU, amp = 1 + r() * 2;
      g.beginPath();
      for (let x = 0; x <= n; x += 4) { const yy = y + Math.sin((x / n) * TAU + ph) * amp; if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
      g.strokeStyle = css(tint(c, r() < 0.5 ? 0.6 : 1.2), 0.3 + r() * 0.3); g.lineWidth = 0.7 + r(); g.stroke();
    }
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(30,24,18,.6)'; g.fillRect(0, (i * n) / 4, n, 2); }
    for (let i = 0; i < 10; i++) blot(g, n, r() * n, r() * n, 8 + r() * 20, [60, 50, 36], 0.2);
  }
  // Pressed jerrycan side: painted steel with the cross-shaped stiffening ribs.
  function paintJerry(hex) {
    return (g, r, n) => {
      const c = rgbOf(hex);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      for (let i = 0; i < 20; i++) blot(g, n, r() * n, r() * n, 6 + r() * 30, tint(c, 0.8 + r() * 0.4), 0.3);
      g.lineWidth = 7; g.lineCap = 'round';
      g.strokeStyle = css(tint(c, 0.7), 0.8);
      g.beginPath(); g.moveTo(n * 0.18, n * 0.2); g.lineTo(n * 0.82, n * 0.8); g.moveTo(n * 0.82, n * 0.2); g.lineTo(n * 0.18, n * 0.8); g.stroke();
      g.lineWidth = 3; g.strokeStyle = css(tint(c, 1.3), 0.5);
      g.beginPath(); g.moveTo(n * 0.18, n * 0.19); g.lineTo(n * 0.82, n * 0.79); g.moveTo(n * 0.82, n * 0.19); g.lineTo(n * 0.18, n * 0.79); g.stroke();
      g.strokeStyle = css(tint(c, 0.6), 0.8); g.lineWidth = 2; g.strokeRect(n * 0.08, n * 0.08, n * 0.84, n * 0.84);
      for (let i = 0; i < 30; i++) chip(g, r, n, r() * n, r() * n, 0.6 + r() * 2, [58, 56, 50], null);
      for (let i = 0; i < 8; i++) streak(g, r, n, r() * n, r() * n * 0.5, 20 + r() * 40, 3 + r() * 4, [50, 40, 30], 0.15);
    };
  }
  // Tyre tread blocks, laid along u (around the tyre) and v (across it).
  function paintTread(g, r, n) {
    g.fillStyle = '#1a1918'; g.fillRect(0, 0, n, n);
    const lugs = 16;
    for (let i = 0; i < lugs; i++) {
      const y = (i / lugs) * n;
      for (const side of [-1, 1]) {
        g.beginPath();
        const x0 = n / 2 + side * 6, x1 = n / 2 + side * n * 0.48;
        g.moveTo(x0, y + 2); g.lineTo(x1, y + n / lugs * 0.6 + 2); g.lineTo(x1, y + n / lugs * 0.6 + 12); g.lineTo(x0, y + 12);
        g.closePath(); g.fillStyle = '#3a3734'; g.fill();
      }
    }
    for (let i = 0; i < 40; i++) blot(g, n, r() * n, r() * n, 4 + r() * 12, [96, 80, 60], 0.25);
  }
  // Carbon twill weave for the drone.
  function paintCarbon(g, r, n) {
    g.fillStyle = '#141516'; g.fillRect(0, 0, n, n);
    const s = n / 16;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const across = ((x + y) >> 1) % 2 === 0;
      const grd = across ? g.createLinearGradient(x * s, 0, x * s + s, 0) : g.createLinearGradient(0, y * s, 0, y * s + s);
      grd.addColorStop(0, '#1b1c1e'); grd.addColorStop(0.5, '#3a3d42'); grd.addColorStop(1, '#161718');
      g.fillStyle = grd; g.fillRect(x * s + 0.5, y * s + 0.5, s - 1, s - 1);
    }
  }
  // Ballistic missile skin: lighter paint with a seam grid and handling scuffs.
  function paintMissile(hex) {
    return (g, r, n) => {
      const c = rgbOf(hex);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      for (let i = 0; i < 30; i++) blot(g, n, r() * n, r() * n, 10 + r() * 50, tint(c, 0.88 + r() * 0.2), 0.25);
      for (let i = 0; i < 6; i++) { const x = (i * n) / 6 + 4; g.fillStyle = 'rgba(30,30,28,.35)'; g.fillRect(x, 0, 1, n); }
      for (let i = 0; i < 40; i++) streak(g, r, n, r() * n, r() * n, 20 + r() * 60, 2 + r() * 4, [70, 64, 54], 0.07);
      scratches(g, r, n, tint(c, 0.7), 20, 10, 0.25);
    };
  }
  function paintSoot(g, r, n) {
    const f = normalise(noise(n, 4, r, 5)), img = g.createImageData(n, n), d = img.data;
    for (let i = 0; i < n * n; i++) { const v = f[i] * 255; d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  }
  // Flame along a cone: canvas top is the tip (transparent), bottom the nozzle (hot).
  function paintFlame(kind) {
    return (g, r, w, h) => {
      const grd = g.createLinearGradient(0, h, 0, 0);
      if (kind === 'core') {
        grd.addColorStop(0, 'rgba(255,255,250,1)'); grd.addColorStop(0.25, 'rgba(255,236,190,.95)'); grd.addColorStop(0.6, 'rgba(255,170,80,.5)'); grd.addColorStop(1, 'rgba(255,120,40,0)');
      } else if (kind === 'blue') {
        grd.addColorStop(0, 'rgba(190,210,255,.9)'); grd.addColorStop(0.3, 'rgba(255,170,110,.6)'); grd.addColorStop(0.7, 'rgba(255,110,40,.25)'); grd.addColorStop(1, 'rgba(255,80,20,0)');
      } else {
        grd.addColorStop(0, 'rgba(255,200,120,.9)'); grd.addColorStop(0.3, 'rgba(255,140,50,.6)'); grd.addColorStop(0.75, 'rgba(200,70,20,.22)'); grd.addColorStop(1, 'rgba(120,40,10,0)');
      }
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      // Turbulent streaks along the flame.
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.25})`; g.fillRect(r() * w, r() * h * 0.7, 1 + r() * 3, h * (0.1 + r() * 0.3)); }
      g.globalCompositeOperation = 'source-over';
    };
  }
  function paintGlow(color) {
    return (g, r, w) => {
      const c = rgbOf(color), grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.2, css(c, 0.9)); grd.addColorStop(0.5, css(c, 0.3)); grd.addColorStop(1, css(c, 0));
      g.fillStyle = grd; g.fillRect(0, 0, w, w);
    };
  }
  // Mach diamond: an elongated bright lozenge.
  function paintDiamond(g, r, w, h) {
    g.translate(w / 2, h / 2); g.scale(1, h / w);
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    grd.addColorStop(0, 'rgba(255,250,235,1)'); grd.addColorStop(0.35, 'rgba(255,210,150,.6)'); grd.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(0, 0, w / 2, 0, TAU); g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // Prop blur disc: faint, darker at the tips where the blades are fastest.
  function paintPropDisc(g, r, w) {
    const grd = g.createRadialGradient(w / 2, w / 2, w * 0.05, w / 2, w / 2, w / 2);
    grd.addColorStop(0, 'rgba(30,30,30,0)'); grd.addColorStop(0.2, 'rgba(30,30,30,.35)'); grd.addColorStop(0.85, 'rgba(40,40,40,.5)'); grd.addColorStop(0.95, 'rgba(200,200,200,.4)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, w);
  }
  // Cockpit display: dark glass with green symbology.
  function paintMFD(g, r, w, h) {
    g.fillStyle = '#071008'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3cff7a'; g.fillStyle = '#3cff7a'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(10, h * 0.55); g.lineTo(w * 0.45, h * 0.5); g.stroke();
    g.beginPath(); g.arc(w * 0.25, h * 0.5, h * 0.3, 0, TAU); g.stroke();
    g.font = '14px monospace';
    for (let i = 0; i < 5; i++) g.fillText(['NAV', 'A/A', 'FCR', 'SMS', 'TGP'][i], 6 + i * (w / 5), 16);
    for (let i = 0; i < 6; i++) g.fillRect(w * 0.55 + (i % 3) * 22, h * 0.35 + Math.floor(i / 3) * 30, 16, 16);
    g.strokeRect(w * 0.55, h * 0.75, w * 0.38, 10);
  }

  // Decals: transparent canvases laid over the paint.
  function decalText(text, color, w, h, opts) {
    const o = opts || {};
    return painted('dtxt:' + text + color + w + h + (o.outline || ''), w, h, (g, r) => {
      g.clearRect(0, 0, w, h);
      g.font = `${o.weight || 800} ${Math.round(h * (o.size || 0.8))}px ${STENCIL()}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (o.outline) { g.strokeStyle = o.outline; g.lineWidth = h * 0.08; g.strokeText(text, w / 2, h / 2 + h * 0.04, w - 6); }
      g.fillStyle = color; g.fillText(text, w / 2, h / 2 + h * 0.04, w - 6);
      // Stencil bridges and wear.
      g.globalCompositeOperation = 'destination-out';
      if (o.bridges !== false) for (let x = 0; x < w; x += h * 0.42) g.fillRect(x + h * 0.2, h * 0.47, h * 0.05, h * 0.07);
      for (let i = 0; i < (o.wear || 160); i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
      g.globalCompositeOperation = 'source-over';
    });
  }
  // A made-up insignia: a ring with a pointed star-like diamond and a bar, in the team's colours.
  function decalRoundel(team, lowvis) {
    const T = teamOf(team);
    return painted('roundel:' + team + (lowvis ? 'lv' : ''), 256, 256, (g, r, n) => {
      g.clearRect(0, 0, n, n);
      const c = n / 2;
      const main = lowvis ? 'rgba(60,62,58,.85)' : T.main, dark = lowvis ? 'rgba(40,40,38,.85)' : '#1c2024', light = lowvis ? 'rgba(150,152,146,.8)' : '#ece8dc';
      g.beginPath(); g.arc(c, c, n * 0.47, 0, TAU); g.fillStyle = dark; g.fill();
      g.beginPath(); g.arc(c, c, n * 0.42, 0, TAU); g.fillStyle = main; g.fill();
      g.beginPath(); g.arc(c, c, n * 0.31, 0, TAU); g.fillStyle = light; g.fill();
      g.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, rr = i % 2 ? n * 0.1 : n * 0.27; g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); }
      g.closePath(); g.fillStyle = dark; g.fill();
      g.beginPath(); g.arc(c, c, n * 0.06, 0, TAU); g.fillStyle = main; g.fill();
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.6})`; g.fillRect(r() * n, r() * n, 1 + r() * 2, 1 + r() * 2); }
      g.globalCompositeOperation = 'source-over';
    });
  }
  // Tactical marking: inverted V in the team colour, or diagonal warning stripes.
  function decalChevron(team) {
    const T = teamOf(team);
    return painted('chev:' + team, 256, 256, (g, r, n) => {
      g.clearRect(0, 0, n, n);
      g.beginPath(); g.moveTo(n * 0.5, n * 0.12); g.lineTo(n * 0.95, n * 0.88); g.lineTo(n * 0.74, n * 0.88); g.lineTo(n * 0.5, n * 0.47); g.lineTo(n * 0.26, n * 0.88); g.lineTo(n * 0.05, n * 0.88); g.closePath();
      g.fillStyle = T.main; g.fill();
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.8})`; g.fillRect(r() * n, r() * n, 1 + r() * 3, 1 + r() * 2); }
      g.globalCompositeOperation = 'source-over';
    });
  }
  function decalStripes(team, w, h) {
    const T = teamOf(team);
    return painted('stripes:' + team + w + 'x' + h, w, h, (g, r) => {
      g.fillStyle = '#1d1d1b'; g.fillRect(0, 0, w, h);
      g.fillStyle = T.main;
      for (let x = -h; x < w + h; x += h * 0.9) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * 0.45, h); g.lineTo(x + h * 0.45 + h, 0); g.lineTo(x + h, 0); g.closePath(); g.fill(); }
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.6})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
      g.globalCompositeOperation = 'source-over';
    });
  }
  function decalBand(team, w, h) {
    const T = teamOf(team);
    return painted('band:' + team + w + 'x' + h, w, h, (g, r) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#1c2024'; g.fillRect(0, 0, w, h * 0.12); g.fillRect(0, h * 0.88, w, h * 0.12);
      g.fillStyle = T.main; g.fillRect(0, h * 0.16, w, h * 0.68);
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.5})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
      g.globalCompositeOperation = 'source-over';
    });
  }
  // Gold fin band of the key livery.
  function decalGoldBand(w, h) {
    return painted('goldband' + w + 'x' + h, w, h, (g) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#1c1408'; g.fillRect(0, 0, w, h);
      const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#8a5e18'); q.addColorStop(0.5, '#f2cf72'); q.addColorStop(1, '#8a5e18');
      g.fillStyle = q; g.fillRect(0, h * 0.14, w, h * 0.72);
      g.fillStyle = '#1c1408'; for (let x = -h; x < w; x += h * 1.2) { g.beginPath(); g.moveTo(x, h * 0.86); g.lineTo(x + h * 0.4, h * 0.14); g.lineTo(x + h * 0.6, h * 0.14); g.lineTo(x + h * 0.2, h * 0.86); g.fill(); }
    });
  }
  // Ejection-seat warning triangle and rescue arrow, as on real canopies.
  function decalWarning() {
    return painted('dwarn', 128, 128, (g, r, n) => {
      g.clearRect(0, 0, n, n);
      g.beginPath(); g.moveTo(n / 2, 8); g.lineTo(n - 8, n - 14); g.lineTo(8, n - 14); g.closePath();
      g.fillStyle = '#e03a22'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#f0e8d0'; g.stroke();
      g.fillStyle = '#f0e8d0'; g.font = `800 50px ${STENCIL()}`; g.textAlign = 'center'; g.fillText('!', n / 2, n - 26);
    });
  }
  function decalRescue() {
    return painted('drescue', 256, 64, (g, r, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#d8402a';
      g.beginPath(); g.moveTo(0, h * 0.35); g.lineTo(w * 0.7, h * 0.35); g.lineTo(w * 0.7, h * 0.1); g.lineTo(w, h / 2); g.lineTo(w * 0.7, h * 0.9); g.lineTo(w * 0.7, h * 0.65); g.lineTo(0, h * 0.65); g.closePath(); g.fill();
      g.fillStyle = '#f2ead6'; g.font = `800 ${h * 0.26}px ${STENCIL()}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('RESCUE', 8, h / 2 + 1);
    });
  }
  function envCanvas() {
    return painted('vm-env', 128, 64, (g, r, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h / 2);
      sky.addColorStop(0, '#6d86a8'); sky.addColorStop(0.8, '#cfd3cf'); sky.addColorStop(1, '#ece2cc');
      g.fillStyle = sky; g.fillRect(0, 0, w, h / 2);
      const gr = g.createLinearGradient(0, h / 2, 0, h);
      gr.addColorStop(0, '#80705a'); gr.addColorStop(1, '#2e2820');
      g.fillStyle = gr; g.fillRect(0, h / 2, w, h / 2);
      for (let i = 0; i < 10; i++) blot(g, w, r() * w, r() * h * 0.4, 4 + r() * 8, [250, 246, 236], 0.5);
    });
  }

  // ---------- materials ----------

  // Soot: a noise-driven blackening patched into the standard shader. Each live instance owns material clones
  // so damage is per vehicle; the program is shared because the patch source is identical.
  let SOOT_TEX = null;
  const SOOT_KEY = 'rh-vm-soot-1';
  // userData.glitter: flakes per texture repeat. Each flake is a tiny mirror set at its own angle, so it flashes only while
  // the light, the eye and the flake line up; further off the flakes merge into bigger ones and never turn to noise.
  const GLITTER = `
  vec2 glU = vMapUv * uGlitter;
  float glW = max(length(dFdx(glU)), length(dFdy(glU)));
  float glL = exp2(ceil(max(0.0, log2(max(glW, 1e-4) * 1.7))));
  vec2 glP = glU / glL, glC = floor(glP);
  vec3 glH = fract(sin(vec3(dot(glC, vec2(127.1, 311.7)), dot(glC, vec2(269.5, 183.3)), dot(glC, vec2(419.2, 371.9)))) * 43758.5453);
  vec3 glN = normalize(normal + (glH - 0.5) * 1.1);
  vec3 glV = normalize(vViewPosition);
  float glD = 1.0 - smoothstep(0.24, 0.42, length(fract(glP) - 0.5 + (glH.xy - 0.5) * 0.3));
  float glS = 0.0;
  for (int i = 0; i < 3; i++) {
    vec3 d = i == 0 ? vec3(0.45, 0.8, 0.35) : i == 1 ? vec3(-0.7, 0.55, 0.4) : vec3(0.1, 0.5, -0.85);
    glS += pow(max(dot(glN, normalize(glV + normalize((viewMatrix * vec4(d, 0.0)).xyz))), 0.0), 240.0);
  }
  vec3 glT = 0.5 + 0.5 * cos(6.2832 * (glH.z + vec3(0.0, 0.33, 0.67)));
  totalEmissiveRadiance += mix(vec3(1.0), glT, 0.8) * glS * glD * 1.5 * (1.0 - sootK);`;
  function sootify(m) {
    const glitter = m.userData.glitter;
    m.userData.soot = { value: 0 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uSoot = m.userData.soot;
      sh.uniforms.tSoot = { value: SOOT_TEX };
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform float uSoot;\nuniform sampler2D tSoot;\nvoid main() {')
        .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_MAP
  float sootN = texture2D(tSoot, vMapUv * 0.31).r;
#else
  float sootN = 0.55;
#endif
  float sootK = smoothstep(sootN * 0.9, sootN * 0.9 + 0.22, uSoot);
  vec3 sootC = mix(vec3(0.025, 0.023, 0.022), vec3(0.11, 0.06, 0.035), smoothstep(0.62, 0.9, sootN) * step(1.05, uSoot));
  diffuseColor.rgb = mix(diffuseColor.rgb, sootC * (0.7 + sootN * 0.6), sootK);`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.97, sootK);
  metalnessFactor *= 1.0 - sootK * 0.8;`);
      if (glitter) {
        sh.uniforms.uGlitter = { value: glitter };
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uGlitter;\nvoid main() {')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + GLITTER);
      }
    };
    m.customProgramCacheKey = () => SOOT_KEY + (glitter ? 'g' : '');
    return m;
  }

  const LIBS = new WeakMap();
  function lib(kit) {
    let L = LIBS.get(kit);
    if (L) return L;
    const THREE = kit.THREE;
    const mats = new Map(), texs = new Map();
    const tex = (key, w, h, fn, data) => {
      let t = texs.get(key);
      if (!t) {
        const c = painted(key, w, h, fn);
        t = new THREE.CanvasTexture(c);
        if (!data) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        texs.set(key, t);
      }
      return t;
    };
    if (!SOOT_TEX) SOOT_TEX = tex('vm-soot', 256, 256, paintSoot, true);
    const env = tex('vm-env-t', 128, 64, () => {}, false);
    env.image = envCanvas(); env.needsUpdate = true;
    env.mapping = THREE.EquirectangularReflectionMapping;
    env.wrapS = env.wrapT = THREE.ClampToEdgeWrapping;

    // planar: UVs are re-projected from the vehicle frame at bake time, tile metres per texture repeat.
    const std = (key, o, planar, tile, soot, glitter) => {
      let m = mats.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial(Object.assign({ envMap: env, envMapIntensity: 0.55, vertexColors: true }, o));
        m.userData.planar = !!planar; m.userData.tile = tile || 1;
        if (glitter) m.userData.glitter = glitter;
        // Roughness and fine relief painted from the colour tile: scuffs, chips and dust break up
        // the sheen so panels do not read as flat plastic.
        if (o.map && !o.bumpMap && o.map.image && o.map.image.getContext && RH.models && RH.models.detailMaps) {
          const D = RH.models.detailMaps(kit, o.map.image, (o.metalness || 0) >= 0.4);
          m.roughnessMap = D.rough;
          m.roughness = Math.min(1, m.roughness / 0.8);
          m.bumpMap = D.bump;
          m.bumpScale = 0.8;
        }
        if (soot !== false) sootify(m);
        mats.set(key, m);
      }
      return m;
    };
    const basic = (key, o) => {
      let m = mats.get(key);
      if (!m) { m = new THREE.MeshBasicMaterial(o); mats.set(key, m); }
      return m;
    };
    const additive = (key, map, color, opacity) => basic('add:' + key, { map, color: color || 0xffffff, transparent: true, opacity: opacity === undefined ? 1 : opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: true });

    L = {
      THREE, tex, std, basic, additive, env, mats,
      camo: (team, air) => {
        const key = (air ? 'air' : 'ground') + team;
        const pal = CAMO[key];
        return std('camo:' + key, { map: tex('vm-camo-' + key, 512, 512, paintCamo(pal, air)), roughness: air ? 0.55 : 0.78, metalness: air ? 0.18 : 0.12 }, true, air ? 7 : 4.5);
      },
      // The 'key' livery: the same camouflage with the player's key pictures scattered over it,
      // each turned and sized differently, spaced out on a jittered grid (never touching).
      keyed: (team, air, planar) => {
        const key = 'air' + team, name = 'vm-camo-keys-' + key;
        const t = tex(name, 1024, 1024, paintCamo(CAMO[key], true));
        if (!t.userData.keys) {
          t.userData.keys = true;
          const base = document.createElement('canvas'); base.width = base.height = 1024;
          base.getContext('2d').drawImage(t.image, 0, 0);
          const draw = () => {
            const arts = (RH.keyArt || []).filter((im) => im.complete && im.naturalWidth);
            if (!arts.length) return false;
            const g = t.image.getContext('2d');
            g.drawImage(base, 0, 0);
            let s = 7;
            const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
            const cells = 5, cw = 1024 / cells;
            for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
              if ((i + j) % 2 && r() < 0.5) continue;            // gaps: a loose scatter, not wallpaper
              const im = arts[(i * 3 + j) % arts.length];
              const size = cw * (0.42 + r() * 0.28), k = size / Math.max(im.naturalWidth, im.naturalHeight);
              const x = (i + 0.5) * cw + (r() - 0.5) * cw * 0.3, y = (j + 0.5) * cw + (r() - 0.5) * cw * 0.3;
              g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2); if (r() < 0.5) g.scale(-1, 1);
              g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6;
              g.drawImage(im, -im.naturalWidth * k / 2, -im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k);
              g.restore();
            }
            t.needsUpdate = true;
            return true;
          };
          if (!draw()) for (const im of RH.keyArt || []) im.addEventListener('load', draw);
        }
        return std((planar ? 'camokeys:' : 'skinkeys:') + key, { map: t, roughness: 0.5, metalness: 0.2 }, planar, planar ? 9 : 7);
      },
      // The jet fuselage keeps its loft UVs so panel lines run along and around it.
      skin: (team) => {
        const key = 'air' + team;
        return std('skin:' + key, { map: tex('vm-camo-' + key, 512, 512, paintCamo(CAMO[key], true)), roughness: 0.55, metalness: 0.18 }, false, 7);
      },
      metal: (hex, rough, metal, rust, tile) => std('metal:' + hex + rough + metal + (rust ? 'r' : ''), { map: tex('vm-metal-' + hex + (rust ? 'r' : ''), 128, 128, paintMetal(hex, rust)), roughness: rough, metalness: metal }, true, tile || 0.8),
      rubber: () => std('rubber', { map: tex('vm-rubber', 128, 128, paintRubber), roughness: 0.94, metalness: 0 }, true, 0.6),
      grille: () => std('grille', { map: tex('vm-grille', 128, 128, paintGrille), roughness: 0.8, metalness: 0.4 }, true, 0.35),
      cloth: (hex, net) => std('cloth:' + hex + (net || ''), { map: tex('vm-cloth-' + hex + (net || ''), 256, 256, paintCloth(hex, net)), roughness: 0.97, metalness: 0 }, true, net ? 1.2 : 0.5),
      wood: () => std('wood', { map: tex('vm-wood', 128, 128, paintWood), roughness: 0.85, metalness: 0 }, true, 0.6),
      jerry: (hex) => std('jerry:' + hex, { map: tex('vm-jerry-' + hex, 128, 128, paintJerry(hex)), roughness: 0.6, metalness: 0.2 }, false),
      tread: () => std('tread', { map: tex('vm-tread', 128, 128, paintTread), bumpMap: tex('vm-tread', 128, 128, paintTread, true), bumpScale: 3, roughness: 0.92, metalness: 0 }, false),
      carbon: () => std('carbon', { map: tex('vm-carbon', 128, 128, paintCarbon), roughness: 0.35, metalness: 0.3, envMapIntensity: 0.9 }, true, 0.08),
      missileSkin: (hex) => std('mskin:' + hex, { map: tex('vm-mskin-' + hex, 256, 256, paintMissile(hex)), roughness: 0.5, metalness: 0.15 }, false),
      flat: (hex, rough, metal, emissive) => std('flat:' + hex + ':' + rough + ':' + metal + ':' + (emissive || ''), { color: hex, roughness: rough, metalness: metal || 0, emissive: emissive || 0 }),
      // Lights stay bright regardless of the scene; they are hidden on wrecks.
      light: (hex) => basic('light:' + hex, { color: hex, toneMapped: false }),
      glass: (hex, opacity, key) => {
        const k = 'glass:' + hex + ':' + opacity + (key || '');
        let m = mats.get(k);
        if (!m) {
          m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.04, metalness: 0.5, envMap: env, envMapIntensity: 1.6, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
          m.userData.noShadow = true;
          mats.set(k, m);
        }
        return m;
      },
      // Lens, periscope and sensor glass: opaque and dark with a strong reflection.
      lens: (hex) => std('lens:' + hex, { color: hex, roughness: 0.05, metalness: 0.9, envMapIntensity: 2 }, false, 1, false),
      decal: (canvasKey, canvas, rough) => {
        const k = 'decal:' + canvasKey;
        let m = mats.get(k);
        if (!m) {
          const t = new THREE.CanvasTexture(canvas);
          t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
          m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: rough || 0.6, metalness: 0.05, envMap: env, envMapIntensity: 0.4, vertexColors: true });
          m.userData.noShadow = true;
          sootify(m);
          mats.set(k, m);
        }
        return m;
      },
    };
    LIBS.set(kit, L);
    return L;
  }

  // ---------- geometry ----------

  // Lofted surface through rings of [x, y, z] points (all rings the same length, closed around).
  // caps: close both ends; flat: faceted normals. Orientation is fixed so faces point outwards.
  function loft(THREE, rings, o) {
    o = o || {};
    const n = rings[0].length, R = rings.length, tile = o.tile || 1, open = !!o.open;
    const pos = [], uv = [], idx = [];
    const cen = rings.map((ring) => {
      const c = [0, 0, 0];
      for (const p of ring) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
      return [c[0] / n, c[1] / n, c[2] / n];
    });
    let along = 0;
    for (let k = 0; k < R; k++) {
      if (k) along += Math.hypot(cen[k][0] - cen[k - 1][0], cen[k][1] - cen[k - 1][1], cen[k][2] - cen[k - 1][2]);
      let arc = 0;
      for (let i = 0; i <= n; i++) {
        if (open && i === n) { pos.push(0, 0, 0); uv.push(0, 0); continue; }
        const p = rings[k][i % n];
        if (i) { const q = rings[k][i - 1]; arc += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
        pos.push(p[0], p[1], p[2]);
        uv.push(along / tile, arc / tile);
      }
    }
    for (let k = 0; k < R - 1; k++) for (let i = 0; i < (open ? n - 1 : n); i++) {
      const a = k * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    // Majority vote: area-weighted normals against the ring centre.
    let vote = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const ia = idx[t] * 3, ib = idx[t + 1] * 3, ic = idx[t + 2] * 3;
      const ux = pos[ib] - pos[ia], uy = pos[ib + 1] - pos[ia + 1], uz = pos[ib + 2] - pos[ia + 2];
      const vx = pos[ic] - pos[ia], vy = pos[ic + 1] - pos[ia + 1], vz = pos[ic + 2] - pos[ia + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const k = Math.floor(idx[t] / (n + 1)), c = cen[k];
      vote += nx * (pos[ia] - c[0]) + ny * (pos[ia + 1] - c[1]) + nz * (pos[ia + 2] - c[2]);
    }
    if (vote < 0) for (let t = 0; t < idx.length; t += 3) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
    if (o.caps !== false && o.caps !== undefined) {
      const capAt = (k, dirSign) => {
        const ring = rings[k];
        // Newell normal picks the projection plane.
        let nx = 0, ny = 0, nz = 0;
        for (let i = 0; i < n; i++) {
          const p = ring[i], q = ring[(i + 1) % n];
          nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]);
        }
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        const pick = ax >= ay && ax >= az ? [1, 2] : ay >= az ? [0, 2] : [0, 1];
        const pts2 = ring.map((p) => new THREE.Vector2(p[pick[0]], p[pick[1]]));
        const tris = THREE.ShapeUtils.triangulateShape(pts2, []);
        const other = k === 0 ? cen[1] : cen[R - 2];
        const dir = [cen[k][0] - other[0], cen[k][1] - other[1], cen[k][2] - other[2]];
        const base = pos.length / 3;
        for (const p of ring) { pos.push(p[0], p[1], p[2]); uv.push(p[pick[0]] / tile, p[pick[1]] / tile); }
        for (const t of tris) {
          const A = ring[t[0]], B = ring[t[1]], C = ring[t[2]];
          const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
          const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
          if (cx * dir[0] + cy * dir[1] + cz * dir[2] >= 0) idx.push(base + t[0], base + t[1], base + t[2]);
          else idx.push(base + t[0], base + t[2], base + t[1]);
        }
      };
      if (o.caps === true || o.caps === 'start') capAt(0, 1);
      if (o.caps === true || o.caps === 'end') capAt(R - 1, 1);
    }
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    if (o.flat) { geo = geo.toNonIndexed(); geo.computeVertexNormals(); }
    else {
      geo.computeVertexNormals();
      // Weld normals across the UV seam.
      const nr = geo.attributes.normal;
      for (let k = 0; k < (open ? 0 : R); k++) {
        const a = k * (n + 1), b = a + n;
        const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1;
        nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
      }
    }
    return geo;
  }

  // Ring of a superellipse cross-section at station x. top/bot: heights above/below cy, half: half-width.
  function section(x, cy, top, bot, half, sq, n, cz) {
    const pts = [], e = 2 / sq;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
      const z = (cz || 0) + half * Math.sign(c) * Math.pow(Math.abs(c), e);
      const y = cy + (s > 0 ? top : bot) * Math.sign(s) * Math.pow(Math.abs(s), e);
      pts.push([x, y, z]);
    }
    return pts;
  }

  // Symmetric NACA-style aerofoil ring. Span along 'z' (thickness in y) or 'y' (thickness in z).
  // u0..u1 trims the section chordwise (a wing cut at a hinge line, or the control surface behind it).
  const foilT = (t, chord, u) => 5 * t * chord * (0.2969 * Math.sqrt(Math.max(0, u)) - 0.126 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1036 * u * u * u * u) + 0.0015;
  function foil(xLE, chord, t, cy, cz, axis, m, u0, u1) {
    m = m || 9; u0 = u0 || 0; u1 = u1 === undefined ? 1 : u1;
    const pts = [];
    const push = (u, s) => {
      const x = xLE - u * chord, h = foilT(t, chord, u) * s;
      pts.push(axis === 'y' ? [x, cy, cz + h] : [x, cy + h, cz]);
    };
    for (let i = 0; i <= m; i++) push(u0 + (u1 - u0) * (1 + Math.cos((Math.PI * i) / m)) / 2, 1);
    for (let i = 1; i <= m; i++) push(u0 + (u1 - u0) * (1 - Math.cos((Math.PI * i) / m)) / 2, -1);
    return pts;
  }

  // Lathe around X from [x, r] pairs.
  function latheX(THREE, pts, seg) {
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(0, p[1]), p[0])), seg || 32);
    g.rotateZ(-Math.PI / 2);
    return g;
  }
  // Cylinder along X, rBack at -X, rFront at +X.
  function cylX(THREE, rBack, rFront, len, seg, open) {
    const g = new THREE.CylinderGeometry(rFront, rBack, len, seg || 24, 1, !!open);
    g.rotateZ(-Math.PI / 2);
    return g;
  }
  function cylZ(THREE, r, len, seg, open) {
    const g = new THREE.CylinderGeometry(r, r, len, seg || 24, 1, !!open);
    g.rotateX(Math.PI / 2);
    return g;
  }
  // Side profile [x, y] extruded across z0..z1, with chamfered edges.
  function extrudeZ(THREE, pts, z0, z1, bevel) {
    const s = new THREE.Shape();
    pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
    const b = bevel || 0;
    const depth = Math.max(0.001, z1 - z0 - 2 * b);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 6 });
    g.translate(0, 0, z0 + b);
    return g;
  }
  // Top-view outline [x, z] extruded up from y0 to y1.
  function extrudeY(THREE, pts, y0, y1, bevel) {
    const g = extrudeZ(THREE, pts.map((p) => [p[0], -p[1]]), y0, y1, bevel);
    g.rotateX(-Math.PI / 2);
    return g;
  }
  // Wedge-like block from a bottom ring and a top ring of [x, y, z] points (any shape, same count).
  function block(THREE, rings) {
    return loft(THREE, rings, { caps: true, flat: true });
  }
  // Rectangle ring on a plane x = const, for lofting boxy parts along X.
  const rectX = (x, cy, cz, h, w, ch) => {
    const c = ch || 0;
    return [[x, cy - h / 2 + c, cz - w / 2], [x, cy - h / 2, cz - w / 2 + c], [x, cy - h / 2, cz + w / 2 - c], [x, cy - h / 2 + c, cz + w / 2], [x, cy + h / 2 - c, cz + w / 2], [x, cy + h / 2, cz + w / 2 - c], [x, cy + h / 2, cz - w / 2 + c], [x, cy + h / 2 - c, cz - w / 2]];
  };
  // Outline ring [x, z] at height y.
  const ringY = (pts, y) => pts.map((p) => [p[0], typeof y === 'function' ? y(p) : y, p[1]]);
  // Closed convex hull of points (monotone chain), counter-clockwise.
  function hull2(pts) {
    pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }

  // Boxes in planar-mapped or plain finishes get slightly rounded edges of the same outer size,
  // so the edges catch light and wear; glass, lights and tiny bits stay sharp.
  function softBox(kit, geo, mat) {
    if (geo.type !== 'BoxGeometry' || !RH.models || !RH.models.roundBox) return geo;
    if (mat.transparent || mat.isMeshBasicMaterial || (mat.map && !(mat.userData && mat.userData.planar))) return geo;
    const p = geo.parameters, m = Math.min(p.width, p.height, p.depth);
    if (m < 0.04) return geo;
    return RH.models.roundBox(kit, p.width, p.height, p.depth, 1, Math.min(m * 0.12, 0.03));
  }

  // ---------- part baking ----------

  // A part collects (geometry, material, transform) and bakes into one merged mesh per material,
  // with UVs projected for planar materials and vertex colours carrying dirt.
  class Part {
    constructor(kit) { this.kit = kit; this.items = []; this._o = new kit.THREE.Object3D(); }
    add(geo, mat, x, y, z, rx, ry, rz, sx, sy, sz, opt) {
      geo = softBox(this.kit, geo, mat);
      const o = this._o;
      o.position.set(x || 0, y || 0, z || 0);
      o.rotation.set(rx || 0, ry || 0, rz || 0);
      o.scale.set(sx || 1, sy === undefined ? sx || 1 : sy, sz === undefined ? sx || 1 : sz);
      o.updateMatrix();
      this.items.push({ geo, mat, m: o.matrix.clone(), opt: opt || null });
      return this;
    }
    addM(geo, mat, matrix, opt) { this.items.push({ geo, mat, m: matrix.clone(), opt: opt || null }); return this; }
    // Cylinder between two points.
    rod(a, b, r, mat, seg, r2) {
      const THREE = this.kit.THREE;
      const A = new THREE.Vector3(a[0], a[1], a[2]), B = new THREE.Vector3(b[0], b[1], b[2]), d = B.clone().sub(A), len = d.length();
      const g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, seg || 10);
      const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1));
      return this.addM(g, mat, m);
    }
    // Flat decal facing +normal axis: 'x', '-x', 'y', '-y', 'z', '-z'.
    decal(mat, w, h, x, y, z, face, spin) {
      const THREE = this.kit.THREE;
      const g = new THREE.PlaneGeometry(w, h);
      const r = { x: [0, Math.PI / 2, 0], '-x': [0, -Math.PI / 2, 0], y: [-Math.PI / 2, 0, 0], '-y': [Math.PI / 2, 0, 0], z: [0, 0, 0], '-z': [0, Math.PI, 0] }[face];
      if (spin) g.rotateZ(spin);
      return this.add(g, mat, x, y, z, r[0], r[1], r[2], 1, 1, 1, { keepUV: true });
    }
  }

  // off: the part's position in the vehicle frame, so camo and dirt line up across moving parts.
  function bake(part, parent, dirt, off) {
    const THREE = part.kit.THREE;
    const ox = off ? off[0] : 0, oy = off ? off[1] : 0, oz = off ? off[2] : 0;
    const groups = new Map();
    for (const it of part.items) {
      let list = groups.get(it.mat);
      if (!list) { list = []; groups.set(it.mat, list); }
      list.push(it);
    }
    const col = [1, 1, 1];
    const meshes = [];
    const shade = occluders(part);
    for (const [mat, list] of groups) {
      const P = [], N = [], U = [], C = [];
      const planar = mat.userData && mat.userData.planar, tile = (mat.userData && mat.userData.tile) || 1;
      for (const it of list) {
        let g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
        g.applyMatrix4(it.m);
        if (!g.attributes.normal) g.computeVertexNormals();
        const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv, edge = g.attributes.edge;
        const proj = planar && !(it.opt && it.opt.keepUV);
        const us = it.opt && it.opt.uvScale ? it.opt.uvScale : 1;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          P.push(x, y, z); N.push(nr.getX(i), nr.getY(i), nr.getZ(i));
          if (proj) {
            // Project along the face's dominant axis, in vehicle-frame metres.
            const t = i - (i % 3);
            const ax = p.getX(t + 1) - p.getX(t), ay = p.getY(t + 1) - p.getY(t), az = p.getZ(t + 1) - p.getZ(t);
            const bx = p.getX(t + 2) - p.getX(t), by = p.getY(t + 2) - p.getY(t), bz = p.getZ(t + 2) - p.getZ(t);
            const fx = Math.abs(ay * bz - az * by), fy = Math.abs(az * bx - ax * bz), fz = Math.abs(ax * by - ay * bx);
            const X = x + ox, Y = y + oy, Z = z + oz;
            if (fx >= fy && fx >= fz) U.push(Z / tile, Y / tile);
            else if (fy >= fz) U.push(X / tile, Z / tile);
            else U.push(X / tile, Y / tile);
          } else if (uv) U.push(uv.getX(i) * us, uv.getY(i) * us);
          else U.push(0, 0);
          if (dirt) dirt(x + ox, y + oy, z + oz, col); else { col[0] = col[1] = col[2] = 1; }
          const ao = shade && !mat.isMeshBasicMaterial && !mat.transparent ? shade(it, x, y, z, nr.getX(i), nr.getY(i), nr.getZ(i)) : 1;
          // Rounded edges are rubbed lighter, as paint wears off corners first.
          const wear = edge ? 1 + edge.getX(i) * (mat.metalness >= 0.4 ? 0.3 : 0.14) : 1;
          C.push(col[0] * ao * wear, col[1] * ao * wear, col[2] * ao * wear);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      const shadow = !(mat.userData && mat.userData.noShadow) && !mat.transparent;
      mesh.castShadow = shadow; mesh.receiveShadow = !mat.transparent || !!mat.alphaTest;
      if (mat.isMeshBasicMaterial) { mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.light = true; }
      if (parent) parent.add(mesh);
      meshes.push(mesh);
    }
    return meshes;
  }

  // Baked ambient occlusion for a part: a vertex whose outward step lands inside another piece
  // (its own box, in that piece's frame) sits in a crevice and gets darker. Steps scale with the
  // part so a drone and a tank shade alike. Returns shade(item, x, y, z, nx, ny, nz) -> 0.5..1.
  function occluders(part) {
    const THREE = part.kit.THREE;
    const info = new Map(), all = new THREE.Box3();
    for (const it of part.items) {
      if (it.opt && it.opt.keepUV && it.geo.type === 'PlaneGeometry') continue;
      if (it.mat.isMeshBasicMaterial || it.mat.transparent) continue;
      if (!it.geo.boundingBox) it.geo.computeBoundingBox();
      const bb = it.geo.boundingBox, aabb = bb.clone().applyMatrix4(it.m);
      info.set(it, { bb, aabb, mi: it.m.clone().invert(), near: null });
      all.union(aabb);
    }
    if (info.size < 2) return null;
    const D = all.getSize(new THREE.Vector3()).length();
    const steps = [[D * 0.005, 0.24], [D * 0.016, 0.18], [D * 0.04, 0.1]];
    const reach = steps[2][0], grow = new THREE.Box3(), q = new THREE.Vector3(), l = new THREE.Vector3();
    const list = [...info.values()];
    let lastIt = null, near = null;
    return (it, x, y, z, nx, ny, nz) => {
      if (it !== lastIt) {
        lastIt = it;
        const me = info.get(it);
        if (!me) { near = null; return 1; }
        if (!me.near) { grow.copy(me.aabb).expandByScalar(reach); me.near = list.filter((o) => o !== me && o.aabb.intersectsBox(grow)); }
        near = me.near;
      }
      if (!near || !near.length) return 1;
      let ao = 1;
      for (const [d, k] of steps) {
        q.set(x + nx * d, y + ny * d, z + nz * d);
        for (const o of near) {
          if (!o.aabb.containsPoint(q)) continue;
          l.copy(q).applyMatrix4(o.mi);
          if (o.bb.containsPoint(l)) { ao -= k; break; }
        }
      }
      return Math.max(0.5, ao);
    };
  }

  // Dirt: darker, browner and dustier towards the ground, with a little noise so it is not a clean gradient.
  function groundDirt(lo, hi, tintC) {
    const t = tintC || [0.66, 0.56, 0.44];
    return (x, y, z, out) => {
      const n = Math.sin(x * 3.1 + z * 1.7) * 0.5 + Math.sin(x * 7.3 - z * 5.1 + y * 2.3) * 0.25;
      const k = clamp(sstep(hi, lo, y + n * 0.12) * 0.9, 0, 1);
      const d = 1 - Math.max(0, n) * 0.05;
      out[0] = lerp(1, t[0], k) * d; out[1] = lerp(1, t[1], k) * d; out[2] = lerp(1, t[2], k) * d;
    };
  }

  // Template store: one built model per kit, type and team; instances are clones.
  const TPL = new WeakMap();
  function template(kit, key, build) {
    let m = TPL.get(kit);
    if (!m) { m = new Map(); TPL.set(kit, m); }
    let t = m.get(key);
    if (!t) { t = build(); m.set(key, t); }
    return t;
  }
  // Clone a template; sootable materials become per-instance so damage and burner intensity are per vehicle.
  function instance(tpl) {
    const root = tpl.clone(true);
    const own = new Map(), sooty = [], lights = [];
    root.traverse((o) => {
      if (!o.isMesh && !o.isSprite) return;
      if (o.userData.light) lights.push(o);
      const m = o.material;
      if (m && m.userData && m.userData.soot) {
        let c = own.get(m);
        if (!c) {
          c = m.clone();
          sootify(c);
          c.userData.baseRough = m.roughness;
          own.set(m, c); sooty.push(c);
        }
        o.material = c;
      }
    });
    const named = {};
    root.traverse((o) => { if (o.name) named[o.name] = o; });
    return { root, sooty, lights, named, own };
  }
  // Per-instance copy of a material (flames, prop discs) so its opacity can change.
  function ownMaterial(obj, list) {
    const cache = new Map();
    obj.traverse((o) => {
      if (!o.isMesh && !o.isSprite) return;
      let c = cache.get(o.material);
      if (!c) { c = o.material.clone(); cache.set(o.material, c); if (list) list.push(c); }
      o.material = c;
    });
    return cache;
  }
  function applySoot(inst, dmg, dead) {
    const d = clamp(dmg || 0, 0, 1), v = dead ? 1.35 : d > 0 ? 0.1 + d * 0.95 : 0;
    if (inst._soot === v) return;
    inst._soot = v;
    for (const m of inst.sooty) m.userData.soot.value = v;
    for (const l of inst.lights) l.visible = !dead && l.userData.on !== false;
  }
  const empty = (name, x, y, z) => { const o = new (globalThis.THREE.Object3D)(); o.name = name; o.position.set(x || 0, y || 0, z || 0); return o; };
  const group = (THREE, name, x, y, z) => { const g = new THREE.Group(); g.name = name || ''; g.position.set(x || 0, y || 0, z || 0); return g; };

  // Lathe around Z (wheels), from [r, a] pairs ordered by increasing a.
  function latheZ(THREE, pts, seg) {
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(0, p[0]), p[1])), seg || 32);
    g.rotateX(Math.PI / 2);
    return g;
  }
  // Gear outline in XY extruded along Z.
  function gearGeo(THREE, teeth, rRoot, rTip, depth, hole) {
    const s = new THREE.Shape();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * TAU, w = TAU / teeth;
      const pts = [[a - w * 0.5, rRoot], [a - w * 0.22, rRoot], [a - w * 0.12, rTip], [a + w * 0.12, rTip], [a + w * 0.22, rRoot]];
      pts.forEach((p, k) => { const x = Math.cos(p[0]) * p[1], y = Math.sin(p[0]) * p[1]; if (i === 0 && k === 0) s.moveTo(x, y); else s.lineTo(x, y); });
    }
    s.closePath();
    if (hole) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, TAU, true); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 });
    g.translate(0, 0, -depth / 2);
    return g;
  }

  // ======================================================================
  // TANK: modern main battle tank. Hull 7.6 m, 3.6 m over the skirts, turret roof 2.36 m.
  // ======================================================================

  const TK = {
    wheelR: 0.33, wheelY: 0.40, wheelX: [-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4],
    trackZ: 1.40, trackW: 0.64, linkT: 0.065,
    sprocket: [-3.28, 0.64, 0.30], idler: [3.22, 0.62, 0.29],
    rollers: [-1.9, -0.65, 0.65, 1.9], rollerY: 0.865, rollerR: 0.062,
    tx: 0.25, ty: 1.50, // turret ring centre
    gx: 1.55, gy: 0.45, // trunnions, turret frame
    barrel: 6.25,
  };
  const TRACK_SAMPLES = 720;
  let TRACK_PATH = null;
  // Closed path of link centres around idler, road wheels and sprocket, resampled evenly by arc length.
  function trackPath() {
    if (TRACK_PATH) return TRACK_PATH;
    const pts = [], off = TK.linkT / 2;
    const circ = (cx, cy, r) => { for (let i = 0; i < 128; i++) { const a = (i / 128) * TAU; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    circ(TK.idler[0], TK.idler[1], TK.idler[2] + off);
    circ(TK.sprocket[0], TK.sprocket[1], TK.sprocket[2] + off);
    for (const x of TK.wheelX) circ(x, TK.wheelY, TK.wheelR + off);
    const h = hull2(pts);
    const cum = [0];
    for (let i = 1; i <= h.length; i++) { const a = h[i - 1], b = h[i % h.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const len = cum[h.length], M = TRACK_SAMPLES;
    const X = new Float32Array(M + 1), Y = new Float32Array(M + 1), C = new Float32Array(M + 1), S = new Float32Array(M + 1);
    let seg = 0;
    for (let j = 0; j <= M; j++) {
      const s = (j / M) * len;
      while (seg < h.length - 1 && cum[seg + 1] < s) seg++;
      const a = h[seg], b = h[(seg + 1) % h.length], t = (s - cum[seg]) / Math.max(1e-6, cum[seg + 1] - cum[seg]);
      X[j] = a[0] + (b[0] - a[0]) * t; Y[j] = a[1] + (b[1] - a[1]) * t;
    }
    for (let j = 0; j <= M; j++) {
      const a = (j + M - 2) % M, b = (j + 2) % M;
      const ang = Math.atan2(Y[b] - Y[a], X[b] - X[a]);
      C[j] = Math.cos(ang); S[j] = Math.sin(ang);
    }
    TRACK_PATH = { X, Y, C, S, len, M };
    return TRACK_PATH;
  }

  // ---- the unicorn: the same tank, repainted by a crew with too much time and one tin of every colour ----
  const RAINBOW = ['#e23f55', '#f5853a', '#f7cb45', '#52b665', '#3b9be0', '#5a58cf', '#ae55cf'];
  const PLUM = '#3b2142';
  const linear = (hex) => rgbOf(hex).map((v) => { const c = v / 255; return c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  // The colour at t (0..1) along the rainbow, in between two neighbours where it falls there.
  const rainbowAt = (t) => { const k = clamp(t, 0, 1) * 6, i = Math.min(5, k | 0), a = linear(RAINBOW[i]), b = linear(RAINBOW[i + 1]), f = sstep(0.25, 0.75, k - i); return mixc(a, b, f); };
  // Dirt over a coat of one colour: the paint itself is white, the colour rides on the vertices.
  const hued = (c, dirt) => (x, y, z, out) => { if (dirt) dirt(x, y, z, out); else out[0] = out[1] = out[2] = 1; for (let i = 0; i < 3; i++) out[i] *= c[i]; };

  // Mother of pearl, brushed on by hand: broad washes that run into each other, brush marks, a few chips down to the old paint.
  const paintPearl = (team) => (g, r, n) => {
    const f = [0, 1, 2].map(() => normalise(noise(n, 3, r, 4))), brush = noise(n, 90, r, 1), old = CAMO['ground' + team].base;
    const base = team ? [226, 232, 242] : [244, 234, 228], W = [[248, 150, 184], [160, 178, 248], [150, 228, 206]];
    const img = g.createImageData(n, n), d = img.data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      let c = base;
      for (let k = 0; k < 3; k++) c = mixc(c, W[k], sstep(0.48, 0.82, f[k][i]) * 0.72);
      const b = 0.965 + brush[y * n + ((x >> 4) % n)] * 0.05;
      d[i * 4] = Math.min(255, c[0] * b); d[i * 4 + 1] = Math.min(255, c[1] * b); d[i * 4 + 2] = Math.min(255, c[2] * b); d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < 46; i++) {
      const x = r() * n, y = r() * n, k = 1 + r() * 3.4;
      g.fillStyle = css(tint(old, 0.8), 0.85); g.beginPath();
      for (let j = 0; j < 6; j++) { const a = (j / 6) * TAU, q = k * (0.6 + r() * 0.7); g.lineTo(x + Math.cos(a) * q * 1.5, y + Math.sin(a) * q); }
      g.fill();
    }
  };
  // White enamel with the marks of the brush in it, and hair: light and dark strands side by side.
  function paintEnamel(g, r, n) {
    g.fillStyle = '#f4f2f0'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.3})` : `rgba(120,100,120,${r() * 0.09})`; g.fillRect(r() * n - 40, r() * n, 40 + r() * 90, 1); }
  }
  function paintHair(g, r, n) {
    for (let y = 0; y < n; y++) { const v = 176 + r() * 78; g.fillStyle = css([v, v, v]); g.fillRect(0, y, n, 1); }
    for (let i = 0; i < 90; i++) { const v = r() < 0.6 ? 255 : 110; g.strokeStyle = css([v, v, v], 0.22 + r() * 0.3); g.lineWidth = 0.7 + r() * 1.6; const y = r() * n; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(n * 0.3, y + r() * 14 - 7, n * 0.7, y + r() * 14 - 7, n, y); g.stroke(); }
  }
  // Cloth in the seven colours, woven: a horse blanket.
  function paintBlanket(g, r, n) {
    const w = n / 9;
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 9 > 6 ? '#efe4d2' : RAINBOW[i % 9]; g.fillRect(0, i * w, n, w + 1); g.fillStyle = 'rgba(59,33,66,.35)'; g.fillRect(0, i * w, n, 1.5); }
    for (let i = 0; i < n; i += 2) { g.fillStyle = `rgba(40,20,40,${0.05 + r() * 0.07})`; g.fillRect(i, 0, 1, n); g.fillStyle = `rgba(255,250,240,${r() * 0.09})`; g.fillRect(0, i, n, 1); }
  }
  // A stroke of a loaded brush through points [x, y, w]: thick in the middle, thin where it lifts.
  function brushLine(g, pts, color) {
    g.fillStyle = color;
    const L2 = [], R2 = [], N2 = 28;
    const at = (t) => { const k = t * (pts.length - 1), i = Math.min(pts.length - 2, k | 0), f = k - i, q = (j) => pts[clamp(j, 0, pts.length - 1)], a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2);
      return [0, 1, 2].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * f + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * f * f + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * f * f * f)); };
    for (let i = 0; i <= N2; i++) { const p = at(i / N2), q = at(Math.min(1, i / N2 + 0.01)), o = at(Math.max(0, i / N2 - 0.01)), dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, w = Math.max(0.3, p[2]) / 2; L2.push([p[0] - dy / l * w, p[1] + dx / l * w]); R2.push([p[0] + dy / l * w, p[1] - dx / l * w]); }
    g.beginPath(); L2.concat(R2.reverse()).forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill();
  }
  // Nose art: an eye on each cheek, the nose to the right. One looks, the other winks.
  function decalEye(wink, flip) {
    return painted('uni-eye' + (wink ? 'w' : 'o') + (flip ? 'f' : ''), 768, 448, (g, r, w) => {
      if (flip) { g.translate(w, 0); g.scale(-1, 1); }
      // Blush: strokes of dry pink, not a dot.
      for (let i = 0; i < 9; i++) { const x = 400 + i * 24, y = 372 + Math.sin(i * 0.8) * 7; brushLine(g, [[x, y, 3], [x - 14, y + 26, 13 - Math.abs(i - 4)], [x - 26, y + 50 - Math.abs(i - 4) * 5, 2]], 'rgba(233,96,128,.62)'); }
      const lash = (list) => { for (const [a, b, c, k] of list) brushLine(g, [[a[0], a[1], k], [b[0], b[1], k * 0.75], [c[0], c[1], 1]], PLUM); };
      if (wink) {
        brushLine(g, [[196, 196, 6], [282, 268, 26], [402, 296, 31], [520, 262, 24], [596, 190, 5]], PLUM);
        lash([[[228, 226], [176, 262], [112, 262], 17], [[282, 266], [246, 318], [186, 340], 18], [[350, 290], [334, 348], [288, 388], 17], [[424, 292], [430, 340], [408, 384], 14]]);
        brushLine(g, [[236, 132, 5], [330, 84, 20], [452, 78, 22], [556, 118, 5]], PLUM);
        return;
      }
      const lid = () => { g.beginPath(); g.moveTo(186, 226); g.bezierCurveTo(238, 92, 470, 44, 598, 196); g.bezierCurveTo(560, 318, 316, 372, 186, 226); g.closePath(); };
      lid(); g.fillStyle = '#fffaf4'; g.fill();
      g.save(); lid(); g.clip();
      g.fillStyle = 'rgba(150,120,180,.28)'; g.beginPath(); g.ellipse(392, 96, 230, 62, 0.08, 0, TAU); g.fill();
      const ir = g.createLinearGradient(0, 108, 0, 318);
      ir.addColorStop(0, '#4a2f9c'); ir.addColorStop(0.45, '#7a4fd0'); ir.addColorStop(0.75, '#4a9be6'); ir.addColorStop(1, '#7fe0d8');
      g.fillStyle = ir; g.beginPath(); g.ellipse(420, 212, 94, 112, 0, 0, TAU); g.fill();
      g.lineWidth = 9; g.strokeStyle = PLUM; g.stroke();
      for (let i = 0; i < 40; i++) { const a = r() * TAU, k = 0.55 + r() * 0.3; g.strokeStyle = `rgba(255,255,255,${0.1 + r() * 0.22})`; g.lineWidth = 2.5; g.beginPath(); g.moveTo(420 + Math.cos(a) * 94 * k, 212 + Math.sin(a) * 112 * k); g.lineTo(420 + Math.cos(a) * 88, 212 + Math.sin(a) * 104); g.stroke(); }
      g.fillStyle = '#1d1030'; g.beginPath(); g.ellipse(424, 214, 46, 62, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(388, 166, 27, 33, -0.4, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(462, 262, 11, 14, 0, 0, TAU); g.fill();
      g.restore();
      brushLine(g, [[170, 236, 8], [250, 122, 30], [392, 72, 40], [522, 112, 30], [612, 208, 6]], PLUM);
      brushLine(g, [[196, 240, 4], [300, 316, 11], [430, 318, 12], [560, 250, 4]], PLUM);
      lash([[[196, 204], [134, 196], [76, 150], 24], [[226, 156], [168, 126], [124, 66], 25], [[276, 112], [232, 68], [208, 14], 23], [[334, 86], [306, 44], [300, 4], 17]]);
    });
  }
  // The ribbon down the skirts, one long picture for the whole side: seven brushes side by side, running dry at the tail.
  function decalRibbon(flip) {
    return painted('uni-ribbon' + (flip ? 'f' : ''), 2048, 168, (g, r, w, h) => {
      if (flip) { g.translate(w, 0); g.scale(-1, 1); }
      const mid = (x) => h * 0.5 + Math.sin(x * 0.0072 + 0.5) * 25 * sstep(0, 500, x) * sstep(2048, 1500, x), wide = (x) => 12.5 + Math.sin(x * 0.0051 + 2) * 2.6;
      RAINBOW.forEach((c, k) => {
        const end = 26 + ((k * 53) % 90), from = 2040 - ((k * 37) % 34);
        g.fillStyle = c;
        for (let x = end; x < from; x += 2) {
          const q = wide(x), y = mid(x) + (k - 3.5) * q, thin = sstep(end, end + 90, x) * 0.5 + 0.5;
          g.fillRect(x, y + (1 - thin) * q * 0.5 + (r() - 0.5) * 0.8, 2.6, q * thin + 0.7);
        }
      });
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 230; i++) { const x = Math.pow(r(), 2.2) * 620, y = r() * h; g.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.6})`; g.fillRect(x, y, 20 + r() * 110, 0.8 + r() * 1.7); }
      for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(0,0,0,.9)'; g.beginPath(); g.ellipse(r() * w, r() * h, 1 + r() * 4, 0.8 + r() * 2, r() * 3, 0, TAU); g.fill(); }
      g.globalCompositeOperation = 'source-over';
    });
  }
  // The name a crew gives its tank, in a sign painter's hand.
  function decalName(text) {
    return painted('uni-name' + text, 512, 160, (g, r, w, h) => {
      g.font = `italic 700 ${h * 0.6}px "Brush Script MT", "Segoe Script", "Snell Roundhand", "URW Chancery L", cursive`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 15; g.strokeStyle = PLUM; g.strokeText(text, w / 2, h * 0.46, w - 30);
      const f = g.createLinearGradient(0, h * 0.18, 0, h * 0.76); f.addColorStop(0, '#ffe59a'); f.addColorStop(0.5, '#ff9fb8'); f.addColorStop(1, '#c86ad8');
      g.fillStyle = f; g.fillText(text, w / 2, h * 0.46, w - 30);
      brushLine(g, [[92, h * 0.86, 2], [220, h * 0.79, 8], [400, h * 0.86, 2]], PLUM);
    });
  }

  // One lock of hair along points: flat, ribbed, full in the middle, drawn out to a tip.
  function lockGeo(THREE, pts, w, t, seg) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), n = seg || 15, m = 10, len = curve.getLength();
    const F = curve.computeFrenetFrames(n, false), P = [], U = [], I = [], v = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      const k = i / n, c = curve.getPointAt(k), full = (0.5 + 0.5 * sstep(0, 0.3, k)) * Math.pow(Math.max(0.0008, 1 - k), 0.55);
      // Hair lies flat: the wide side stays level with the ground wherever the lock points.
      const side = v.set(0, 1, 0).cross(F.tangents[i]).lengthSq() > 0.02 ? v.clone().normalize() : F.normals[i].clone(), up = F.tangents[i].clone().cross(side).normalize();
      for (let j = 0; j <= m; j++) {
        const a = (j / m) * TAU, rib = j % 2 ? 0.86 : 1.06, x = Math.cos(a) * w * full * rib, y = Math.sin(a) * t * full * rib;
        P.push(c.x + side.x * x + up.x * y, c.y + side.y * x + up.y * y, c.z + side.z * x + up.z * y);
        U.push(k * len * 0.8, j / m);
        if (i < n && j < m) { const q = i * (m + 1) + j, s = q + m + 1; I.push(q, q + 1, s, q + 1, s + 1, s); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I); g.computeVertexNormals();
    return g;
  }
  // A twisted horn along +X from x0 to x1: two ridges winding round it, finer towards the tip.
  function hornGeo(THREE, x0, x1, r0, r1, turns) {
    const n = 230, m = 24, P = [], U = [], I = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, x = x0 + (x1 - x0) * k, R = r0 + (r1 - r0) * Math.pow(k, 0.9), tw = turns * TAU * (k + k * k * 0.22);
      for (let j = 0; j <= m; j++) {
        const a = (j / m) * TAU, w = Math.abs(Math.cos(a - tw)), q = R * (0.83 + 0.2 * Math.pow(w, 0.7));
        P.push(x, Math.sin(a) * q, Math.cos(a) * q); U.push(k * 6, j / m);
        if (i < n && j < m) { const o = i * (m + 1) + j, s = o + m + 1; I.push(o, s, o + 1, o + 1, s, s + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I); g.computeVertexNormals();
    return g;
  }
  // What is painted, combed and tied onto the tank. Everything hangs off the tank's own moving parts.
  function unicornKit(kit, team) {
    const THREE = kit.THREE, L = lib(kit);
    const std = (key, o, planar, tile, glitter) => L.std('uni:' + key, o, planar, tile, true, glitter);
    const U = {
      pearl: std('pearl' + team, { map: L.tex('vm-pearl' + team, 512, 512, paintPearl(team)), roughness: 0.34, metalness: 0.12, envMapIntensity: 0.8 }, true, 4.5, 300),
      candy: std('candy', { map: L.tex('vm-enamel', 128, 128, paintEnamel), roughness: 0.3, metalness: 0.1, envMapIntensity: 0.9 }, true, 0.8, 46),
      hair: std('hair', { map: L.tex('vm-hair', 128, 128, paintHair), roughness: 0.46, metalness: 0.05, envMapIntensity: 0.75, side: THREE.DoubleSide }, false, 1, 34),
      ivory: std('ivory', { map: L.tex('vm-enamel', 128, 128, paintEnamel), color: 0xffeeda, roughness: 0.28, metalness: 0.15, envMapIntensity: 1 }, false, 1, 30),
      gold: L.std('uni:gold', { map: L.tex('vm-metal-#e0ad4a', 128, 128, paintMetal('#e0ad4a')), roughness: 0.28, metalness: 0.92, envMapIntensity: 1.1 }, true, 0.8),
      blanket: std('blanket', { map: L.tex('vm-blanket', 256, 256, paintBlanket), roughness: 0.95, metalness: 0 }, false, 1),
      plum: L.metal('#5d4158', 0.6, 0.5, false), link: L.metal('#93607c', 0.5, 0.6, true),
    };
    U.decal = (key, canvas, glitter) => {
      const m = L.decal('uni:' + key, canvas, 0.42);
      if (glitter && !m.userData.glitter) { m.userData.glitter = glitter; sootify(m); }
      return m;
    };
    return U;
  }

  function tankTemplate(kit, team, uni) {
    const THREE = kit.THREE, L = lib(kit), T = teamOf(team), U = uni ? unicornKit(kit, team) : null;
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const paint = U ? U.pearl : L.camo(team, false);
    const dark = L.metal('#3b3934', 0.68, 0.55, true), steel = L.metal('#6a6861', 0.42, 0.75), rubber = L.rubber();
    const grille = L.grille(), black = L.flat(0x0b0b0b, 0.95), periscope = L.lens(0x2f5248), lensB = L.lens(0x1c2a36);
    const headL = L.light(0xfff0c8), tailL = L.light(0xff2a12), cloth = L.cloth(U ? '#d987a4' : team ? '#5c6345' : '#b39a6c');
    const net = U ? U.blanket : L.cloth(team ? '#4c5434' : '#a08a5c', team ? 'green' : 'sand'), jerry = L.jerry(U ? '#e08aa8' : team ? '#4a5236' : '#8c7a50'), wood = L.wood();
    const linkM = U ? U.link : dark;
    const num = team ? '34' : '21';
    const numMat = L.decal('tnum' + num + team, decalText(num, T.main, 256, 128, { outline: 'rgba(20,20,18,.8)' }));
    const chevMat = L.decal('chev' + team, decalChevron(team));
    const stripeMat = L.decal('tstripe' + team, decalStripes(team, 512, 64));
    const roundel = L.decal('roundel' + team, decalRoundel(team));
    const dirt = groundDirt(0.15, 1.5);
    const boltG = new THREE.CylinderGeometry(0.017, 0.019, 0.03, 6, 1, false);
    const bolt = (p, x, y, z, face, m) => {
      const r = { x: [0, 0, -Math.PI / 2], '-x': [0, 0, Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0], '-z': [-Math.PI / 2, 0, 0] }[face];
      p.add(boltG, m || paint, x, y, z, r[0], r[1], r[2]);
    };

    const root = group(THREE, 'tank');
    const sprung = group(THREE, 'sprung', 0, 0.9, 0); root.add(sprung);
    const body = group(THREE, 'body', 0, -0.9, 0); sprung.add(body);

    // ---- hull ----
    const h = new Part(kit);
    // Lower tub between the tracks and the upper hull over them, with chamfered edges.
    h.add(extrudeZ(THREE, [[3.70, 1.04], [3.05, 0.50], [-3.30, 0.50], [-3.72, 0.82], [-3.72, 1.06], [3.70, 1.06]], -1.06, 1.06, 0.03), paint);
    h.add(extrudeZ(THREE, [[3.86, 1.0], [2.55, 1.47], [-0.95, 1.49], [-1.12, 1.55], [-3.56, 1.55], [-3.80, 1.47], [-3.80, 1.03], [3.62, 1.03]], -1.74, 1.74, 0.035), paint);
    // Add-on armour on the upper glacis, bolted down.
    h.add(block(THREE, [ringY([[3.55, -1.0], [3.55, 1.0], [2.72, 1.0], [2.72, -1.0]], (p) => (p[0] > 3 ? 1.12 : 1.42)), ringY([[3.55, -0.96], [3.55, 0.96], [2.75, 0.96], [2.75, -0.96]], (p) => (p[0] > 3 ? 1.17 : 1.47))]), paint);
    for (let i = 0; i < 6; i++) for (const zz of [-0.9, 0.9]) bolt(h, 3.45 - i * 0.14, 1.19 + i * 0.05, zz * (1 - i * 0.01), 'y');
    // Driver's hatch and periscopes, front right.
    h.add(new THREE.CylinderGeometry(0.34, 0.36, 0.05, 20), paint, 2.15, 1.505, 0.55);
    h.add(B(0.14, 0.04, 0.1), dark, 1.98, 1.54, 0.55);
    for (let i = -1; i <= 1; i++) {
      h.add(B(0.16, 0.09, 0.14), paint, 2.52, 1.48, 0.55 + i * 0.2, 0, i * 0.25, -0.25);
      h.add(B(0.02, 0.05, 0.11), periscope, 2.6, 1.49, 0.55 + i * 0.2 + i * 0.02, 0, i * 0.25, -0.25);
    }
    // Headlight clusters with brush guards, front fenders.
    for (const s of [-1, 1]) {
      const z = s * 1.42;
      h.add(B(0.18, 0.14, 0.32), paint, 3.38, 1.24, z, 0, 0, -0.35);
      h.add(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), dark, 3.47, 1.28, z - s * 0.07, 0, 0, -Math.PI / 2 - 0.35);
      h.add(new THREE.CircleGeometry(0.045, 14), headL, 3.487, 1.287, z - s * 0.07, 0, Math.PI / 2, 0);
      h.add(B(0.03, 0.05, 0.08), headL, 3.47, 1.23, z + s * 0.08);
      h.rod([3.30, 1.20, z - 0.19], [3.56, 1.26, z - 0.19], 0.012, dark);
      h.rod([3.30, 1.20, z + 0.19], [3.56, 1.26, z + 0.19], 0.012, dark);
      h.rod([3.56, 1.26, z - 0.19], [3.56, 1.26, z + 0.19], 0.012, dark);
      // Front mudguard flap.
      h.add(B(0.3, 0.02, 0.68), rubber, 3.86, 0.98, s * 1.40, 0, 0, -0.5);
      // Tow hooks, front and rear.
      for (const x of [3.42, -3.72]) {
        const hx = x > 0 ? 3.42 : -3.75, hy = x > 0 ? 0.78 : 0.7;
        h.add(B(0.14, 0.12, 0.1), dark, hx, hy, s * 0.72);
        h.add(new THREE.TorusGeometry(0.07, 0.024, 8, 16, Math.PI * 1.3), dark, hx + Math.sign(x) * 0.09, hy - 0.02, s * 0.72, 0, 0, x > 0 ? -1.2 : 1.9);
      }
      // Tow cables along the glacis sides.
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(3.6, 1.12, s * 1.2), new THREE.Vector3(3.1, 1.3, s * 1.32), new THREE.Vector3(2.6, 1.5, s * 1.3), new THREE.Vector3(1.4, 1.52, s * 1.42), new THREE.Vector3(0.5, 1.52, s * 1.55)]);
      h.add(new THREE.TubeGeometry(curve, 18, 0.024, 5, false), steel);
      h.add(new THREE.TorusGeometry(0.06, 0.02, 6, 12), steel, 3.62, 1.12, s * 1.2, Math.PI / 2, 0, 0);
      // Tail lights and rear convoy markers.
      h.add(B(0.06, 0.14, 0.22), dark, -3.82, 1.36, s * 1.45);
      h.add(B(0.012, 0.05, 0.08), tailL, -3.853, 1.39, s * 1.49);
      h.add(B(0.012, 0.04, 0.06), L.light(0xffa020), -3.853, 1.33, s * 1.41);
      // Exhaust grilles at the rear deck corners, angled back.
      h.add(B(0.4, 0.16, 0.62), paint, -3.62, 1.47, s * 1.3, 0, 0, 0.3);
      h.add(B(0.02, 0.12, 0.54), grille, -3.81, 1.43, s * 1.3, 0, 0, 0.3);
      // Side tools: shovel, pick handle, crowbar on the sponson tops.
      h.add(B(0.9, 0.035, 0.05), wood, -0.4, 1.565 + 0.02, s * 1.58);
      h.add(B(0.28, 0.02, 0.2), dark, 0.18, 1.575, s * 1.58);
      h.add(B(1.2, 0.03, 0.03), dark, -1.9, 1.57, s * 1.6);
      for (const x of [-0.75, 0.0, -1.5, -2.4]) h.add(B(0.04, 0.05, 0.07), dark, x, 1.565, s * 1.6);
    }
    // Engine deck: grilles, access panel frames, lifting eyes.
    h.add(B(1.1, 0.03, 1.3), grille, -1.9, 1.565, -0.8);
    h.add(B(1.1, 0.03, 1.3), grille, -1.9, 1.565, 0.8);
    h.add(B(0.85, 0.03, 2.8), grille, -3.05, 1.565, 0);
    for (const [x, w, z, d] of [[-1.9, 1.2, -0.8, 1.4], [-1.9, 1.2, 0.8, 1.4], [-3.05, 0.95, 0, 2.9]]) {
      h.add(B(w, 0.05, 0.05), paint, x, 1.57, z - d / 2); h.add(B(w, 0.05, 0.05), paint, x, 1.57, z + d / 2);
      h.add(B(0.05, 0.05, d), paint, x - w / 2, 1.57, z); h.add(B(0.05, 0.05, d), paint, x + w / 2, 1.57, z);
    }
    for (const [x, z] of [[-1.25, -1.55], [-1.25, 1.55], [-3.5, -1.55], [-3.5, 1.55], [2.4, -1.35], [2.4, 1.35]]) {
      h.add(new THREE.TorusGeometry(0.05, 0.016, 6, 12), dark, x, (x > 0 ? 1.5 : 1.58), z, 0, Math.PI / 2, 0);
    }
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) bolt(h, -1.3 - i * 0.28, 1.555, s * 1.67, 'y');
    // Rear plate: spare track links, phone box, jerrycan rack, tow pintle, warning stripes.
    h.add(B(0.1, 0.16, 0.2), dark, -3.85, 1.2, 0.0);
    h.add(new THREE.TorusGeometry(0.06, 0.02, 6, 12), dark, -3.9, 1.12, 0, 0, 0, Math.PI / 2);
    h.add(B(0.1, 0.22, 0.18), paint, -3.85, 1.28, 0.95);
    if (!U) for (const s of [-1, 1]) {
      h.add(B(0.18, 0.46, 0.34), jerry, -3.92, 1.18, s * 0.55);
      h.add(B(0.06, 0.04, 0.12), dark, -3.92, 1.43, s * 0.55 + s * 0.06);
      h.add(B(0.03, 0.03, 0.4), dark, -4.0, 1.12, s * 0.55);
    }
    h.decal(stripeMat, 2.2, 0.16, -3.735, 0.94, 0, '-x');
    h.decal(roundel, 0.26, 0.26, -3.806, 1.22, -0.98, '-x');
    // Side skirts: a heavy front module and five lighter panels a side, bolted along the top, rubber below.
    for (const s of [-1, 1]) {
      const zf = s * 1.80;
      h.add(extrudeZ(THREE, [[3.72, 1.03], [3.72, 0.64], [3.5, 0.44], [2.36, 0.44], [2.36, 1.03]], -0.05, 0.05, 0.012), paint, 0, 0, s * 1.75);
      for (let i = 0; i < 6; i++) bolt(h, 3.6 - i * 0.24, 0.98, zf - s * 0.0, s > 0 ? 'z' : '-z');
      for (let i = 0; i < 4; i++) bolt(h, 3.5 - i * 0.32, 0.56, zf - s * 0.0, s > 0 ? 'z' : '-z');
      for (let k = 0; k < 5; k++) {
        const x0 = 2.33 - k * 1.162, x1 = x0 - 1.14;
        h.add(extrudeZ(THREE, [[x0, 1.03], [x0, 0.50], [x1, 0.50], [x1, 1.03]], -0.018, 0.018, 0.006), paint, 0, 0, s * 1.76);
        for (let i = 0; i < 4; i++) bolt(h, x0 - 0.12 - i * 0.3, 0.985, s * 1.778, s > 0 ? 'z' : '-z');
        h.add(B(1.12, 0.07, 0.02), rubber, (x0 + x1) / 2, 0.47, s * 1.765);
      }
      h.add(B(0.02, 0.4, 0.66), rubber, -3.5, 0.78, s * 1.42, 0, 0, 0.15);
      h.decal(chevMat, 0.46, 0.4, 3.0, 0.76, s * 1.802, s > 0 ? 'z' : '-z');
      if (U) {
        // The ribbon, cut where the panels are.
        const mat = U.decal('ribbon' + (s < 0 ? 'f' : ''), decalRibbon(s < 0), 420), a0 = -3.48, a1 = 2.33;
        for (let k = 0; k < 5; k++) {
          const x0 = 2.33 - k * 1.162, x1 = x0 - 1.14, g = new THREE.PlaneGeometry(1.138, 0.47), uv = g.attributes.uv, u0 = (x1 - a0) / (a1 - a0), u1 = (x0 - a0) / (a1 - a0);
          for (let i = 0; i < 4; i++) { const f = uv.getX(i); uv.setX(i, s > 0 ? u0 + (u1 - u0) * f : 1 - u1 + (u1 - u0) * f); }
          h.add(g, mat, (x0 + x1) / 2, 0.755, s * 1.7815, 0, s > 0 ? 0 : Math.PI, 0, 1, 1, 1, { keepUV: true });
        }
      }
    }
    // Lower glacis plate seam and bolts.
    for (let i = 0; i < 8; i++) bolt(h, 3.4, 0.79, -0.9 + i * 0.257, 'x');
    bake(h, body, dirt);

    // Anchors on the hull.
    const exL = group(THREE, 'exhaustL', -3.86, 1.42, -1.3), exR = group(THREE, 'exhaustR', -3.86, 1.42, 1.3);
    body.add(exL, exR);

    // ---- running gear (unsprung) ----
    const wheelPart = (outer) => {
      const p = new Part(kit);
      // Outer disc fully modelled; the inner disc of the pair is mostly hidden, so it is simpler.
      const dish = latheZ(THREE, [[0, -0.1], [0.2, -0.075], [0.28, -0.095], [0.28, 0.095], [0.2, 0.075], [0.09, 0.1], [0.07, 0.13], [0, 0.13]], 16);
      const tyre = latheZ(THREE, [[0.28, -0.09], [0.322, -0.09], [0.33, -0.065], [0.33, 0.065], [0.322, 0.09], [0.28, 0.09]], 18);
      const zo = outer ? 0.17 : -0.17;
      p.add(dish, U ? U.candy : paint, 0, 0, zo, 0, outer ? 0 : Math.PI, 0);
      p.add(tyre, rubber, 0, 0, zo);
      p.add(cylZ(THREE, 0.28, 0.17, 12), paint, 0, 0, -zo);
      p.add(latheZ(THREE, [[0.28, -0.09], [0.33, -0.07], [0.33, 0.07], [0.28, 0.09]], 14), rubber, 0, 0, -zo);
      const zf = outer ? 0.17 + 0.13 : -0.17 - 0.13;
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; p.add(boltG, dark, Math.cos(a) * 0.05, Math.sin(a) * 0.05, zf, Math.PI / 2, 0, 0); }
      return p;
    };
    const wheelDirt = groundDirt(0.0, 0.9);
    // One baked wheel per side, cloned to each station.
    const wheelMeshes = [-1, 1].map((s) => bake(wheelPart(s > 0), null, wheelDirt, [0, TK.wheelY, 0]));
    const sprocketMeshes = [-1, 1].map((s) => {
      const p = new Part(kit);
      const g = gearGeo(THREE, 11, 0.275, 0.345, 0.05, 0);
      for (const dz of [-0.16, 0.16]) p.add(g, dark, 0, 0, dz);
      p.add(latheZ(THREE, [[0, -0.2], [0.12, -0.2], [0.26, -0.14], [0.26, 0.14], [0.12, 0.2], [0, 0.22]], 20), paint, 0, 0, 0, 0, s > 0 ? 0 : Math.PI, 0);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; p.add(boltG, dark, Math.cos(a) * 0.1, Math.sin(a) * 0.1, s * 0.215, Math.PI / 2, 0, 0); }
      return bake(p, null, wheelDirt, [0, TK.sprocket[1], 0]);
    });
    const idlerMeshes = [-1, 1].map((s) => {
      const p = new Part(kit);
      const rim = latheZ(THREE, [[0.2, -0.1], [0.29, -0.1], [0.29, 0.1], [0.2, 0.1]], 24);
      const disc = latheZ(THREE, [[0, -0.07], [0.22, -0.05], [0.22, 0.05], [0.06, 0.09], [0, 0.1]], 20);
      for (const dz of [-0.17, 0.17]) { p.add(rim, dark, 0, 0, dz); p.add(disc, paint, 0, 0, dz, 0, dz * s > 0 ? 0 : Math.PI, 0); }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; p.add(new THREE.CircleGeometry(0.045, 10), black, Math.cos(a) * 0.14, Math.sin(a) * 0.14, s * (0.17 + 0.075), 0, s > 0 ? 0 : Math.PI, 0); }
      return bake(p, null, wheelDirt, [0, TK.idler[1], 0]);
    });
    const rollerMeshes = bake(new Part(kit).add(cylZ(THREE, TK.rollerR, 0.5, 12), dark).add(cylZ(THREE, 0.03, 0.62, 8), steel), null, wheelDirt, [0, TK.rollerY, 0]);
    const place = (meshes, name, x, y, z) => {
      const g = group(THREE, name, x, y, z);
      for (const m of meshes) g.add(m.clone());
      root.add(g);
      return g;
    };
    for (const [s, side] of [[-1, 'L'], [1, 'R']]) {
      const z = s * TK.trackZ, wi = s > 0 ? 1 : 0;
      // The unicorn's wheels run through the rainbow, red at the nose.
      TK.wheelX.forEach((x, i) => place(U ? bake(wheelPart(s > 0), null, hued(linear(RAINBOW[6 - i]), wheelDirt), [0, TK.wheelY, 0]) : wheelMeshes[wi], 'w' + side + i, x, TK.wheelY, z));
      place(sprocketMeshes[wi], 'sp' + side, TK.sprocket[0], TK.sprocket[1], z);
      place(idlerMeshes[wi], 'id' + side, TK.idler[0], TK.idler[1], z);
      TK.rollers.forEach((x, i) => place(rollerMeshes, 'rr' + side + i, x, TK.rollerY, z));
      // Suspension arms and bump stops on the hull side, unsprung for simplicity.
      const sp = new Part(kit);
      for (const x of TK.wheelX) {
        sp.add(B(0.5, 0.09, 0.12), dark, x + 0.2, TK.wheelY + 0.08, s * 1.07, 0, 0, -0.35);
        sp.add(cylZ(THREE, 0.08, 0.14, 10), dark, x, TK.wheelY, s * 1.12);
      }
      for (const x of [TK.sprocket[0], TK.idler[0]]) sp.add(cylZ(THREE, 0.11, 0.18, 12), dark, x, x > 0 ? TK.idler[1] : TK.sprocket[1], s * 1.1);
      bake(sp, root, wheelDirt);
    }

    // ---- tracks: instanced links running round the path ----
    const path = trackPath();
    const nLinks = Math.round(path.len / 0.18), pitch = path.len / nLinks;
    const lp = new Part(kit);
    lp.add(B(pitch * 0.8, 0.032, TK.trackW - 0.08), linkM, 0, 0, 0);
    for (const z of [-0.17, 0.17]) lp.add(B(pitch * 0.62, 0.024, 0.25), linkM, 0, -0.026, z);
    for (const z of [-0.325, 0.325]) lp.add(B(pitch * 0.98, 0.05, 0.055), steel, 0, 0.0, z);
    lp.add(B(0.07, 0.09, 0.05), linkM, -0.01, 0.06, 0);
    const linkDirt = (x, y, z, out) => {
      const pad = y < -0.02 && Math.abs(Math.abs(z) - 0.17) < 0.13;
      const k = pad ? 0.42 : 0.92 + Math.sin(z * 13) * 0.06;
      out[0] = k * (pad ? 1 : 1.04); out[1] = k * (pad ? 0.98 : 0.98); out[2] = k * (pad ? 0.95 : 0.9);
    };
    const linkMeshes = bake(lp, null, linkDirt);
    const linkGeo = linkMeshes.find((m) => m.material === linkM).geometry, steelLink = linkMeshes.find((m) => m.material === steel).geometry;
    // Merge the pin into the link geometry: one instanced mesh per side.
    const merged = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const a = linkGeo.attributes[name], b = steelLink.attributes[name];
      const arr = new Float32Array(a.array.length + b.array.length);
      arr.set(a.array, 0); arr.set(b.array, a.array.length);
      merged.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
    }
    for (const [s, side] of [[-1, 'L'], [1, 'R']]) {
      const im = new THREE.InstancedMesh(merged, linkM, nLinks);
      im.name = 'track' + side; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      im.userData.z = s * TK.trackZ; im.userData.pitch = pitch;
      root.add(im);
    }
    // Spare links stowed on the turret later reuse this geometry.

    // ---- turret ----
    const turret = group(THREE, 'turret', TK.tx, TK.ty, 0); body.add(turret);
    const tp = new Part(kit), toff = [TK.tx, TK.ty, 0];
    const TP = [[1.70, 0.42], [1.70, 1.48], [1.38, 1.72], [-1.55, 1.72], [-2.30, 1.58], [-2.45, 1.30], [-2.45, -1.30], [-2.30, -1.58], [-1.55, -1.72], [1.38, -1.72], [1.70, -1.48], [1.70, -0.42], [1.30, -0.42], [1.30, 0.42]];
    const shrink = (zk, xk) => TP.map((p) => [p[0] > 1.2 ? p[0] : p[0] * xk, Math.abs(p[1]) <= 0.43 ? p[1] : p[1] * zk]);
    tp.add(block(THREE, [ringY(shrink(0.88, 0.94), 0.06), ringY(TP, 0.3), ringY(shrink(0.94, 0.97), 0.86)]), paint);
    tp.add(new THREE.CylinderGeometry(1.3, 1.3, 0.08, 32), dark, 0, 0.02, 0);
    // Wedge-shaped spaced armour on the front, sloping down towards the gun.
    for (const s of [-1, 1]) {
      const W = [[1.70, 0.45], [2.58, 0.50], [2.52, 0.64], [1.78, 1.62], [1.66, 1.58]].map((p) => [p[0], p[1] * s]);
      tp.add(block(THREE, [ringY(W, (p) => (p[0] > 2.4 ? 0.26 : 0.12)), ringY(W, (p) => (p[0] > 2.4 ? 0.62 : 0.84))]), paint);
      for (let i = 0; i < 4; i++) bolt(tp, 1.85 + i * 0.18, 0.84 - i * 0.05, s * (1.4 - i * 0.24), 'y');
      // Side stowage boxes with latches, smoke launchers ahead of them.
      tp.add(B(1.8, 0.5, 0.2), paint, -1.3, 0.52, s * 1.82);
      for (const x of [-0.7, -1.9]) tp.add(B(0.08, 0.06, 0.03), dark, x, U ? 0.735 : 0.62, s * 1.93);
      tp.decal(numMat, 0.62, 0.31, U ? -1.86 : -1.3, 0.52, s * 1.922, s > 0 ? 'z' : '-z');
      if (U) {
        tp.decal(U.decal('name' + team, decalName(team ? 'Sproetje' : 'Prinses')), 1.02, 0.32, -1.02, 0.5, s * 1.923, s > 0 ? 'z' : '-z');
        // An eye on the slope of each cheek.
        tp.add(new THREE.PlaneGeometry(1.08, 0.63), U.decal('eye' + s, decalEye(s < 0, s < 0)), 2.165 + 0.009, 0.455, s * (1.115 + 0.007), 0, s > 0 ? 0.924 : Math.PI - 0.924, 0, 1, 1, 1, { keepUV: true });
      }
      tp.add(B(0.5, 0.12, 0.22), dark, 0.35, 0.68, s * 1.74);
      for (let i = 0; i < 4; i++) {
        tp.add(new THREE.CylinderGeometry(U ? 0.056 : 0.048, U ? 0.034 : 0.05, 0.3, 10), U ? U.blanket : dark, 0.17 + i * 0.12, 0.84, s * 1.80, s * 0.6, 0, -0.35);
        tp.add(new THREE.CircleGeometry(0.04, 10), black, 0.17 + i * 0.12 - 0.05, 0.97, s * 1.89, -Math.PI / 2 + s * 0.6, 0, -0.35);
      }
      // Grab handles along the roof edge.
      tp.rod([-0.6, 0.86, s * 1.5], [-0.6, 0.94, s * 1.5], 0.012, dark);
      tp.rod([-1.6, 0.86, s * 1.5], [-1.6, 0.94, s * 1.5], 0.012, dark);
      tp.rod([-0.6, 0.94, s * 1.5], [-1.6, 0.94, s * 1.5], 0.012, dark);
    }
    // Roof: armour plates, loader's hatch, ventilator, lifting eyes, wind sensor.
    tp.add(block(THREE, [ringY([[1.6, -1.3], [1.6, 0.3], [0.6, 0.3], [0.6, -1.3]], 0.86), ringY([[1.55, -1.25], [1.55, 0.25], [0.65, 0.25], [0.65, -1.25]], 0.92)]), paint);
    if (!U) {
      tp.add(new THREE.CylinderGeometry(0.36, 0.38, 0.06, 20), paint, -0.35, 0.89, -0.78);
      tp.add(B(0.1, 0.05, 0.3), dark, -0.35, 0.93, -0.78);
    }
    tp.add(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 12), paint, -1.4, 0.9, 0);
    tp.add(new THREE.CylinderGeometry(0.15, 0.12, 0.04, 12), dark, -1.4, 0.96, 0);
    tp.rod([-2.25, 0.86, 0.3], [-2.25, 1.32, 0.3], 0.018, dark);
    tp.add(B(0.1, 0.06, 0.06), dark, -2.25, 1.34, 0.3);
    tp.add(new THREE.SphereGeometry(0.035, 8, 6), dark, -2.25, 1.39, 0.3);
    for (const [x, z] of [[1.2, -1.45], [1.2, 1.45], [-2.1, -1.4], [-2.1, 1.4]]) tp.add(new THREE.TorusGeometry(0.05, 0.015, 6, 12), dark, x, 0.9, z, 0, Math.PI / 2, 0);
    // Gunner's sight block, front right, with an armoured window.
    tp.add(block(THREE, [ringY([[1.66, 0.74], [1.66, 1.16], [0.95, 1.18], [0.95, 0.72]], 0.86), ringY([[1.6, 0.76], [1.6, 1.14], [0.98, 1.16], [0.98, 0.74]], 1.16)]), paint);
    tp.add(B(0.02, 0.17, 0.3), periscope, 1.665, 1.01, 0.95);
    tp.add(B(0.1, 0.03, 0.36), dark, 1.66, 1.12, 0.95);
    // Commander's panoramic sight on a mast.
    tp.add(new THREE.CylinderGeometry(0.15, 0.17, 0.26, 14), paint, 0.62, 0.99, 1.3);
    tp.add(B(0.3, 0.22, 0.3), paint, 0.62, 1.23, 1.3);
    tp.add(B(0.02, 0.12, 0.2), periscope, 0.775, 1.24, 1.3);
    tp.add(B(0.32, 0.03, 0.32), dark, 0.62, 1.35, 1.3);
    // Commander's cupola: ring, periscopes all round, remote weapon station.
    const CX = -0.3, CZ = 0.78;
    tp.add(new THREE.CylinderGeometry(0.46, 0.5, 0.14, 24), paint, CX, 0.93, CZ);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      tp.add(B(0.1, 0.08, 0.16), paint, CX + Math.cos(a) * 0.44, 1.03, CZ + Math.sin(a) * 0.44, 0, -a, 0);
      tp.add(B(0.012, 0.05, 0.12), periscope, CX + Math.cos(a) * 0.495, 1.03, CZ + Math.sin(a) * 0.495, 0, -a, 0);
    }
    tp.add(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 10), dark, CX + 0.28, 1.08, CZ - 0.36);
    tp.add(B(0.34, 0.14, 0.18), dark, CX + 0.3, 1.22, CZ - 0.36);
    tp.add(cylX(THREE, 0.03, 0.022, 0.9, 10), dark, CX + 0.85, 1.24, CZ - 0.36);
    tp.add(cylX(THREE, 0.03, 0.03, 0.12, 10), black, CX + 1.31, 1.24, CZ - 0.36);
    tp.add(B(0.22, 0.16, 0.12), L.jerry(U ? '#e08aa8' : team ? '#4a5236' : '#7c6c48'), CX + 0.22, 1.2, CZ - 0.5);
    tp.add(B(0.14, 0.1, 0.12), lensB, CX + 0.33, 1.34, CZ - 0.36);
    // Bustle rack behind the turret, loaded with jerrycans, crates and a rolled camo net.
    const rack = (a, b) => tp.rod(a, b, 0.016, dark);
    for (const y of [0.25, 0.72]) {
      rack([-2.45, y, -1.5], [-3.05, y, -1.5]); rack([-2.45, y, 1.5], [-3.05, y, 1.5]); rack([-3.05, y, -1.5], [-3.05, y, 1.5]);
    }
    for (let i = 0; i <= 6; i++) { const z = -1.5 + i * 0.5; rack([-3.05, 0.25, z], [-3.05, 0.72, z]); }
    for (const z of [-1.5, 1.5]) rack([-2.75, 0.25, z], [-2.75, 0.72, z]);
    tp.add(B(0.6, 0.03, 3.0), dark, -2.75, 0.24, 0);
    for (const z of [-1.2, -0.85]) { tp.add(B(0.46, 0.44, 0.17), jerry, -2.75, 0.48, z, 0, Math.PI / 2, 0); tp.add(B(0.06, 0.05, 0.1), dark, -2.75, 0.72, z); }
    tp.add(B(0.52, 0.34, 0.7), wood, -2.76, 0.43, -0.2);
    if (U) tp.decal(L.decal('uni:crate', decalText('KONFETTI', PLUM, 256, 96, { wear: 90, size: 0.62 })), 0.62, 0.23, -3.023, 0.44, -0.2, '-x');
    tp.add(B(0.5, 0.3, 0.5), L.jerry(U ? '#8fc4e6' : team ? '#56603e' : '#9a8658'), -2.76, 0.41, 0.45);
    tp.add(B(0.45, 0.4, 0.4), cloth, -2.74, 0.46, 1.1, 0, 0.2, 0);
    tp.add(cylZ(THREE, 0.2, 2.9, 14), net, -2.72, 0.92, 0);
    for (const z of [-1.0, 0, 1.0]) tp.add(new THREE.TorusGeometry(0.205, 0.015, 6, 14), cloth, -2.72, 0.92, z);
    // Spare track links on the turret rear.
    tp.add(merged, linkM, -2.47, 0.55, -0.0, Math.PI / 2, 0, Math.PI / 2, 0.9);
    // Antenna bases.
    for (const s of [-1, 1]) {
      tp.add(new THREE.CylinderGeometry(0.05, 0.07, 0.12, 10), dark, -2.05, 0.92, s * 1.25);
      tp.add(new THREE.CylinderGeometry(0.02, 0.03, 0.1, 8), black, -2.05, 1.02, s * 1.25);
    }
    bake(tp, turret, dirt, toff);

    // Commander's hatch, hinged at the back of the cupola.
    const hatch = group(THREE, 'hatch', CX - 0.36, 1.0, CZ); turret.add(hatch);
    const hp = new Part(kit);
    hp.add(new THREE.CylinderGeometry(0.36, 0.37, 0.06, 20), paint, 0.36, 0.03, 0);
    hp.add(B(0.1, 0.04, 0.26), dark, 0.36, 0.08, 0);
    hp.add(cylZ(THREE, 0.03, 0.2, 8), dark, 0, 0.02, 0);
    bake(hp, hatch, dirt, [TK.tx + CX - 0.36, TK.ty + 1.0, CZ]);

    // Antennas: four-segment whips that sway on springs.
    for (const [s, side] of [[-1, 'L'], [1, 'R']]) {
      let parent = group(THREE, 'ant' + side + '0', -2.05, 1.06, s * 1.25);
      turret.add(parent);
      for (let i = 0; i < 4; i++) {
        const seg = i ? group(THREE, 'ant' + side + i, 0, 0.62, 0) : parent;
        if (i) parent.add(seg);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0045 + (3 - i) * 0.0012, 0.006 + (3 - i) * 0.0012, 0.62, 5), L.flat(0x1e1e1c, 0.6, 0.2));
        m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(m.geometry.attributes.position.count * 3).fill(1), 3));
        m.position.y = 0.31; m.castShadow = true;
        seg.add(m);
        parent = seg;
      }
      const tipM = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), L.flat(0x1e1e1c, 0.6));
      tipM.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(tipM.geometry.attributes.position.count * 3).fill(1), 3));
      tipM.position.y = 0.62; parent.add(tipM);
    }

    // ---- gun ----
    const gun = group(THREE, 'gun', TK.gx, TK.gy, 0); turret.add(gun);
    const gp = new Part(kit), goff = [TK.tx + TK.gx, TK.ty + TK.gy, 0];
    gp.add(block(THREE, [rectX(-0.3, 0, 0, 0.68, 0.8, 0.06), rectX(0.2, 0, 0, 0.62, 0.76, 0.06), rectX(0.48, 0.0, 0, 0.5, 0.62, 0.08)]), paint);
    gp.add(cylX(THREE, 0.27, 0.25, 0.12, 20), paint, 0.53, 0, 0);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; bolt(gp, 0.595, Math.sin(a) * 0.21, Math.cos(a) * 0.21, 'x', dark); }
    gp.add(cylX(THREE, 0.03, 0.03, 0.1, 8), black, 0.5, -0.12, 0.27);
    gp.add(B(0.3, 0.12, 0.1), paint, 0.34, 0.2, -0.26);
    gp.add(B(0.012, 0.07, 0.07), periscope, 0.495, 0.2, -0.26);
    bake(gp, gun, dirt, goff);
    const mg = group(THREE, 'mg', 0.56, -0.12, 0.27); gun.add(mg);

    const barrel = group(THREE, 'barrel'); gun.add(barrel);
    const bp = new Part(kit);
    if (U) {
      // The gun is the horn. A gold wire lies in each groove, and the bore still ends in a steel-dark hole.
      bp.add(cylX(THREE, 0.2, 0.2, 0.7, 20), paint, 0.35, 0, 0);
      bp.add(hornGeo(THREE, 0.55, 6.16, 0.232, 0.112, 6.5), U.ivory);
      for (const o of [0, Math.PI]) {
        const pts = [];
        for (let i = 0; i <= 150; i++) { const k = i / 150, a = 6.5 * TAU * (k + k * k * 0.22) + o + Math.PI / 2, q = (0.232 - 0.12 * Math.pow(k, 0.9)) * 0.88; pts.push(new THREE.Vector3(0.55 + 5.61 * k, Math.sin(a) * q, Math.cos(a) * q)); }
        bp.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.0125, 5), U.gold);
      }
      bp.add(latheX(THREE, [[6.02, 0.1], [6.02, 0.146], [6.06, 0.158], [6.2, 0.15], [6.25, 0.128], [6.25, 0.07], [6.1, 0.07]], 24), U.gold);
      bp.add(new THREE.CircleGeometry(0.072, 16), black, 6.2, 0, 0, 0, Math.PI / 2, 0);
      bp.add(latheX(THREE, [[0.76, 0.2], [0.76, 0.272], [0.84, 0.284], [0.92, 0.268], [0.92, 0.2]], 28), U.gold);
    } else bp.add(latheX(THREE, [[0.0, 0], [0.0, 0.19], [0.62, 0.19], [0.62, 0.2], [2.0, 0.19], [2.0, 0.205], [2.08, 0.205], [2.08, 0.185], [2.9, 0.18], [3.06, 0.226], [3.84, 0.226], [4.0, 0.166], [4.05, 0.172], [4.12, 0.172], [4.12, 0.16], [5.2, 0.151], [5.25, 0.158], [5.3, 0.158], [5.3, 0.148], [6.1, 0.14], [6.12, 0.15], [6.24, 0.15], [6.25, 0.13], [6.25, 0.07]], 40), paint);
    if (!U) bp.add(new THREE.CircleGeometry(0.07, 16), black, 6.251, 0, 0, 0, Math.PI / 2, 0);
    if (!U) for (const x of [2.55, 3.45, 4.6, 5.7]) bp.add(new THREE.TorusGeometry(x < 4 ? (x > 3 ? 0.228 : 0.183) : 0.153, 0.012, 6, 24), dark, x, 0, 0, 0, Math.PI / 2, 0);
    // Muzzle reference sensor near the muzzle.
    if (!U) {
      bp.add(B(0.14, 0.07, 0.08), dark, 5.92, 0.2, 0);
      bp.add(B(0.03, 0.04, 0.05), lensB, 5.84, 0.2, 0);
      bp.add(B(0.02, 0.06, 0.03), dark, 5.92, 0.15, 0);
    }
    // Canvas dust boot between mantlet and barrel.
    bp.add(cylX(THREE, 0.25, 0.21, 0.24, 18), cloth, 0.66, 0, 0);
    bake(bp, barrel, dirt, goff);
    if (U) {
      // A garland round the root of the horn: picked by the road, five petals each, no two the same size.
      const petal = new THREE.SphereGeometry(1, 7, 5), M4 = new THREE.Matrix4(), rf = rng(41), cols = ['#f3e6ee', '#f08aa6', '#f7cb45', '#b99cf0', '#f3e6ee', '#ff9d6a', '#8fc8f4'];
      const leaves = new Part(kit);
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * TAU + rf() * 0.2, sz = 0.062 + rf() * 0.026, base = new THREE.Object3D();
        base.position.set(0.74 + rf() * 0.09, Math.sin(a) * 0.3, Math.cos(a) * 0.3);
        base.lookAt(base.position.x + 0.55 + rf() * 0.3, Math.sin(a) * 1.0, Math.cos(a) * 1.0); base.updateMatrix();
        const fl = new Part(kit), eye2 = new Part(kit);
        for (let k = 0; k < 5; k++) {
          const b = (k / 5) * TAU + rf() * 0.15;
          fl.addM(petal, U.candy, base.matrix.clone().multiply(M4.compose(new THREE.Vector3(Math.cos(b) * sz * 0.72, Math.sin(b) * sz * 0.72, 0.006), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, b)), new THREE.Vector3(sz * 0.62, sz * 0.42, sz * 0.16))));
        }
        eye2.addM(petal, U.candy, base.matrix.clone().multiply(M4.compose(new THREE.Vector3(0, 0, 0.012), new THREE.Quaternion(), new THREE.Vector3(sz * 0.3, sz * 0.3, sz * 0.26))));
        for (const q of [0.6, 2.5]) leaves.addM(petal, U.candy, base.matrix.clone().multiply(M4.compose(new THREE.Vector3(Math.cos(q + i) * sz, Math.sin(q + i) * sz, -0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.4, q + i)), new THREE.Vector3(sz * 0.95, sz * 0.36, sz * 0.1))));
        bake(fl, barrel, hued(linear(cols[i % 7]))); bake(eye2, barrel, hued(linear(i % 7 === 2 ? '#8a5a2a' : '#f2b632')));
      }
      bake(leaves, barrel, hued(linear('#4f8f4a')));
      mergeSame(THREE, barrel);
      unicornHair(kit, U, body, turret);
    }
    barrel.add(group(THREE, 'muzzle', TK.barrel + 0.02, 0, 0));

    // Remaining anchors.
    turret.add(group(THREE, 'sight', 1.7, 1.01, 0.95));
    turret.add(group(THREE, 'cupola', CX, 1.45, CZ));
    turret.add(group(THREE, 'smokeL', 0.35, 1.0, -1.9), group(THREE, 'smokeR', 0.35, 1.0, 1.9));
    return root;
  }

  // The meshes of one group that share a material, as one mesh.
  function mergeSame(THREE, g) {
    const by = new Map();
    for (const m of g.children) if (m.isMesh && !m.isInstancedMesh) (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m);
    for (const list of by.values()) {
      if (list.length < 2) continue;
      const geo = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
        const arr = new Float32Array(list.reduce((n, m) => n + m.geometry.attributes[name].array.length, 0));
        let o = 0;
        for (const m of list) { arr.set(m.geometry.attributes[name].array, o); o += m.geometry.attributes[name].array.length; }
        geo.setAttribute(name, new THREE.BufferAttribute(arr, size));
      }
      geo.computeBoundingSphere();
      list[0].geometry = geo;
      for (const m of list.slice(1)) g.remove(m);
    }
  }
  // Mane, ears, tail and the pom-poms on the aerials.
  function unicornHair(kit, U, body, turret) {
    const THREE = kit.THREE, r = rng(77), j = (k) => (r() - 0.5) * 2 * k;
    const lock = (g, pts, w, t, c) => { const p = new Part(kit); p.add(lockGeo(THREE, pts, w, t), U.hair); bake(p, g, hued(c)); };
    // The mane falls to the left, from between the ears to the back of the turret. Five clumps, each with its own swing.
    for (let c = 0; c < 5; c++) {
      const px = 1.2 - c * 0.76, g = group(THREE, 'mane' + c, px, 0.95, 0.06); turret.add(g);
      for (let i = 0; i < 4; i++) {
        const k = (c * 4 + i) / 19, col = rainbowAt(k);
        // Three to a clump: a broad one underneath, one that waves over it, a thin bright one on top. All start in the parting
        // and are blown back as they fall; each has its own wave, length and curl at the end.
        for (let q = 0; q < 3; q++) {
          const x = 0.32 - i * 0.2 + j(0.07), w = [0.17, 0.12, 0.055][q], h = [0.13, 0.19, 0.24][q] + j(0.03), drop = 0.3 + r() * 0.5, back = 0.3 + r() * 0.4, ph = r() * 6, am = 0.05 + r() * 0.06, curl = r() < 0.5 ? 1 : -1;
          const wv = (t) => x - back * Math.pow(t, 1.5) + Math.sin(ph + t * 7) * am * sstep(0.1, 0.5, t), out = -1.99 - q * 0.05 - r() * 0.1;
          lock(g, [[x, -0.06, j(0.05)], [wv(0.12), h, -0.24 + j(0.05)], [wv(0.32), h + 0.01, -0.86], [wv(0.52), h - 0.1, -1.5], [wv(0.68), -0.13, out + 0.08], [wv(0.84), -0.16 - drop * 0.55, out], [wv(0.96), -0.16 - drop * 0.95, out - 0.05], [wv(1) + curl * 0.1, -0.16 - drop, out - 0.13], [wv(1) + curl * 0.2, -0.08 - drop, out - 0.12]],
            w * (0.9 + r() * 0.25), w * 0.42, q === 2 ? mixc(col, [1, 0.9, 0.92], 0.4) : mixc(col, q ? [1, 0.95, 0.9] : [0.1, 0.02, 0.15], q ? 0.1 : 0.16));
        }
        // Short ones that fell to the other side of the parting.
        lock(g, [[0.3 - i * 0.2, -0.05, 0.02], [0.25 - i * 0.2, 0.13 + j(0.03), 0.15], [0.14 - i * 0.2, 0.07, 0.33], [0.02 - i * 0.2 + j(0.06), -0.02, 0.42 + r() * 0.12], [-0.08 - i * 0.2, -0.045, 0.5 + r() * 0.1]], 0.1, 0.04, col);
      }
      mergeSame(THREE, g);
    }
    // The forelock, over the root of the horn.
    const fore = group(THREE, 'fore', 1.35, 0.95, -0.02); turret.add(fore);
    for (const [z, k, l] of [[-0.12, 0, 0.66], [0.02, 0.1, 0.8], [0.13, 0.19, 0.58], [-0.24, 0.02, 0.5]]) lock(fore, [[-0.16, -0.05, z * 0.4], [0.03, 0.16, z * 0.7], [l * 0.55, 0.13, z * 1.2 - 0.05], [l * 0.85, 0.0, z * 1.6 - 0.1], [l, -0.09, z * 2 - 0.13], [l + 0.12, -0.05, z * 2.2 - 0.12]], 0.1, 0.045, rainbowAt(k));
    mergeSame(THREE, fore);
    // The tail, tied with a gold ring to the back plate.
    const tail = group(THREE, 'tail', -3.84, 1.36, 0); body.add(tail);
    const knot = new Part(kit);
    knot.add(cylX(THREE, 0.12, 0.1, 0.16, 14), U.gold, -0.04, 0.0, 0);
    knot.add(new THREE.TorusGeometry(0.115, 0.03, 8, 20), U.gold, -0.13, 0.02, 0, 0, Math.PI / 2, 0);
    bake(knot, tail);
    for (let i = 0; i < 15; i++) {
      const k = i / 14, z = (k - 0.5) * 2, l = 0.9 + r() * 0.24, out = 0.34 + r() * 0.2;
      lock(tail, [[-0.06, 0, z * 0.05], [-0.22, 0.11 + j(0.04), z * 0.1], [-out - 0.08, 0.05, z * 0.22], [-out - 0.2, -l * 0.35, z * 0.36], [-out - 0.12, -l * 0.7, z * 0.42 + j(0.05)], [-out - 0.2, -l * 0.94, z * 0.44 + j(0.08)], [-out - 0.36, -l, z * 0.46 + j(0.08)]], 0.085, 0.05, rainbowAt(k));
    }
    mergeSame(THREE, tail);
    // Ears: cupped leaves of the same pearl, pink down inside.
    for (const s of [-1, 1]) {
      const ear = group(THREE, s < 0 ? 'earL' : 'earR', 1.12, 0.84, s * 1.43); turret.add(ear);
      const shell = (k, d, th) => {
        const rows = [], n = 9, m = 9;
        for (let i = 0; i <= n; i++) {
          const t = i / n, w = (0.17 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) + 0.012) * k, y = t * 0.58 * (0.94 + k * 0.06), ring = [];
          for (let q = 0; q < m; q++) { const a = (q / (m - 1) - 0.5) * 2; ring.push([-(1 - a * a) * w * 0.72 + d + t * t * 0.07, y, a * w]); }
          for (let q = m - 1; q >= 0; q--) { const a = (q / (m - 1) - 0.5) * 2; ring.push([-(1 - a * a) * w * 0.72 + d + th + t * t * 0.07, y, a * w * 0.92]); }
          rows.push(ring);
        }
        return loft(THREE, rows, { caps: true });
      };
      const p = new Part(kit), q = new Part(kit);
      p.add(shell(1, 0, 0.028), U.pearl);
      q.add(shell(0.8, 0.034, 0.008), U.candy, 0, 0.03, 0);
      bake(p, ear); bake(q, ear, hued(linear('#f08aa6')));
      mergeSame(THREE, ear);
      ear.rotation.set(s * 0.2, -s * 0.5, -0.08); ear.scale.setScalar(1.35);
      // Pom-poms.
      const tip = turret.getObjectByName('ant' + (s < 0 ? 'L' : 'R') + '3');
      if (tip) {
        const f = new Part(kit), ball = new THREE.IcosahedronGeometry(0.075, 2), P = ball.attributes.position;
        for (let i = 0; i < P.count; i++) { const h = Math.sin(P.getX(i) * 910 + P.getY(i) * 530 + P.getZ(i) * 770), k = 1 + h * 0.2; P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); }
        ball.computeVertexNormals();
        f.add(ball, U.hair, 0, 0.64, 0);
        bake(f, tip, hued(linear(s < 0 ? '#f7cb45' : '#f08aa6')));
      }
    }
  }

  function tank(kit, team, livery) {
    team = team ? 1 : 0;
    const uni = livery === 'unicorn';
    const tpl = template(kit, 'tank' + team + (uni ? 'u' : ''), () => tankTemplate(kit, team, uni));
    const inst = instance(tpl);
    const N = inst.named, path = trackPath();
    const wheels = { L: [], R: [] }, rollers = { L: [], R: [] };
    for (const side of ['L', 'R']) {
      for (let i = 0; i < 7; i++) wheels[side].push(N['w' + side + i]);
      for (let i = 0; i < 4; i++) rollers[side].push(N['rr' + side + i]);
    }
    const ants = [[N.antL0, N.antL1, N.antL2, N.antL3], [N.antR0, N.antR1, N.antR2, N.antR3]];
    const tracks = [N.trackL, N.trackR];
    const anchors = {
      muzzle: N.muzzle, sight: N.sight, cupola: N.cupola, exhaustL: N.exhaustL, exhaustR: N.exhaustR,
      smokeL: N.smokeL, smokeR: N.smokeR, mg: N.mg,
    };
    // Running state, integrated here so the model needs only speeds.
    const st = { sL: 0, sR: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, ax: 0, axV: 0, az: 0, azV: 0, lastRecoil: 0, t: 0, h: 0, hV: 0, lastT: 0 };
    const placeLinks = (im, s) => {
      const arr = im.instanceMatrix.array, n = im.count, pitch = im.userData.pitch, z = im.userData.z, M = path.M, len = path.len;
      let base = s % len; if (base < 0) base += len;
      for (let i = 0; i < n; i++) {
        let d = base + i * pitch; if (d >= len) d -= len; if (d >= len) d -= len;
        const f = (d / len) * M, j = f | 0, t = f - j;
        const x = path.X[j] + (path.X[j + 1] - path.X[j]) * t, y = path.Y[j] + (path.Y[j + 1] - path.Y[j]) * t;
        let c = path.C[j] + (path.C[j + 1] - path.C[j]) * t, sn = path.S[j] + (path.S[j + 1] - path.S[j]) * t;
        const l = Math.sqrt(c * c + sn * sn) || 1; c /= l; sn /= l;
        const o = i * 16;
        arr[o] = c; arr[o + 1] = sn; arr[o + 2] = 0; arr[o + 3] = 0;
        arr[o + 4] = -sn; arr[o + 5] = c; arr[o + 6] = 0; arr[o + 7] = 0;
        arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = 1; arr[o + 11] = 0;
        arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
      }
      im.instanceMatrix.needsUpdate = true;
    };
    placeLinks(tracks[0], 0); placeLinks(tracks[1], 0);
    let deadPosed = false;
    function update(state, dt) {
      state = state || {};
      dt = Math.min(dt || 0, 0.1);
      const dead = !!state.dead;
      applySoot(inst, state.dmg, dead);
      st.t += dt;
      // Tracks: bottom run moves backwards relative to the hull when driving forwards.
      if (!dead) {
        const vL = state.trackL || 0, vR = state.trackR || 0;
        if (vL || vR || st.t < dt * 2) {
          st.sL -= vL * dt; st.sR -= vR * dt;
          placeLinks(tracks[0], st.sL); placeLinks(tracks[1], st.sR);
        }
        for (let k = 0; k < 2; k++) {
          const s = k ? st.sR : st.sL, side = k ? 'R' : 'L', w = wheels[side], v = k ? vR : vL;
          for (let i = 0; i < 7; i++) {
            w[i].rotation.z = s / TK.wheelR;
            // A little suspension travel when moving, out of phase wheel to wheel.
            w[i].position.y = TK.wheelY + Math.sin(st.t * 9 + i * 1.7 + k) * Math.min(0.012, Math.abs(v) * 0.002);
          }
          N['sp' + side].rotation.z = s / TK.sprocket[2];
          N['id' + side].rotation.z = s / TK.idler[2];
          for (let i = 0; i < 4; i++) rollers[side][i].rotation.z = -s / TK.rollerR;
        }
      }
      // Hull pitch: squat under acceleration, rock back on firing. Critically damped-ish spring.
      const recoil = dead ? 0 : clamp(state.recoil || 0, 0, 1);
      const turretA = dead ? 0 : state.turret || 0;
      const kick = recoil > st.lastRecoil + 0.3 ? 1 : 0;
      st.lastRecoil = recoil;
      const target = dead ? 0 : clamp((state.accel || 0) * 0.006, -0.04, 0.04);
      st.pitchV += ((target - st.pitch) * 60 - st.pitchV * 9) * dt + kick * 0.25 * Math.cos(turretA);
      st.pitch += st.pitchV * dt;
      st.rollV += ((0 - st.roll) * 60 - st.rollV * 9) * dt - kick * 0.2 * Math.sin(turretA);
      st.roll += st.rollV * dt;
      N.sprung.rotation.z = st.pitch;
      N.sprung.rotation.x = st.roll;
      // Antennas: driven by hull acceleration, speed buzz and firing.
      const spd = Math.abs(state.speed || 0);
      st.axV += ((-st.ax) * 30 - st.axV * 2.2) * dt + ((state.accel || 0) * 0.05 + kick * 3 * Math.cos(turretA)) * dt * 8 + Math.sin(st.t * 23) * spd * 0.004;
      st.ax += st.axV * dt;
      st.azV += ((-st.az) * 30 - st.azV * 2.2) * dt + Math.sin(st.t * 17 + 1) * spd * 0.004 + kick * 2 * Math.sin(turretA) * dt * 8;
      st.az += st.azV * dt;
      for (let k = 0; k < 2; k++) {
        const a = ants[k];
        a[0].visible = !dead;
        for (let i = 0; i < 4; i++) { a[i].rotation.z = st.ax * (0.35 + i * 0.25); a[i].rotation.x = st.az * (0.35 + i * 0.25); }
      }
      // Turret and gun.
      const T = N.turret, G = N.gun;
      if (dead) {
        if (!deadPosed) {
          T.position.set(TK.tx + 0.18, TK.ty + 0.14, 0.12);
          T.rotation.set(0.07, (state.turret || 0) + 0.35, -0.05);
          G.rotation.z = -0.12;
          N.barrel.position.x = -0.2;
          N.hatch.rotation.z = 1.9;
          deadPosed = true;
        }
        return;
      }
      if (deadPosed) { T.position.set(TK.tx, TK.ty, 0); T.rotation.set(0, 0, 0); deadPosed = false; }
      T.rotation.y = turretA;
      G.rotation.z = clamp(state.gun || 0, -0.15, 0.35) + recoil * recoil * 0.035;
      N.barrel.position.x = -0.45 * recoil * (2 - recoil);
      N.hatch.rotation.z = clamp(state.hatch || 0, 0, 1) * 1.9;
      if (uni) {
        // Hair on the wind of the drive, thrown when the turret swings, the hull brakes or the horn goes off.
        const spin = clamp((turretA - st.lastT) / Math.max(dt, 0.001), -2, 2), wind = Math.min(1, spd / 9);
        st.lastT = turretA;
        st.hV += ((spin * 0.09 - st.h) * 46 - st.hV * 5) * dt + kick * 1.1; st.h += st.hV * dt;
        for (let i = 0; i < 5; i++) N['mane' + i].rotation.x = 0.015 + st.h * 0.5 + Math.max(-0.02, Math.sin(st.t * (1.5 + wind * 6) - i * 0.8) * (0.018 + wind * 0.05)) + wind * 0.04;
        N.fore.rotation.z = Math.abs(st.h) * 0.5 + Math.sin(st.t * (1.7 + wind * 7)) * (0.02 + wind * 0.07);
        N.tail.rotation.z = -wind * 0.5 * Math.sign(state.speed || 1) - clamp((state.accel || 0) * 0.03, -0.2, 0.2) + Math.sin(st.t * 2.1) * 0.04 - (kick ? 0.1 : 0);
        N.tail.rotation.x = Math.sin(st.t * (1.3 + wind * 3)) * (0.13 + wind * 0.1);
        // An ear flicks now and then; both go flat when it fires.
        const fl = (o) => Math.pow(Math.max(0, Math.sin(st.t * 0.7 + o)), 40) * Math.sin(st.t * 34) * 0.35;
        N.earL.rotation.z = -0.08 + recoil * 0.9 + fl(0); N.earR.rotation.z = -0.08 + recoil * 0.9 + fl(2.2);
      }
    }
    update({}, 0);
    return { root: inst.root, anchors, update };
  }

  // ======================================================================
  // JET: single-engine multirole fighter. 14.2 m long (pitot excluded), 9.0 m over the wingtip missiles,
  // 4.62 m to the fin tip with the gear down. Origin on the ground under the centre of mass.
  // ======================================================================

  const JT = {
    cy: 1.72,
    wingY: 1.78, wingLE0: 1.45, wingZ0: 1.1, wingZ1: 4.3, wingTE: -2.6, hinge: -2.08,
    tailX: -5.45, tailY: 1.70, tailZ: 0.95,
    finHinge: -5.85, rudY0: 2.45, rudY1: 4.25,
    noseGear: [3.75, 1.40], noseLen: 1.17, noseR: 0.23,
    mainGear: [-0.55, 1.52, 0.72], mainLen: 1.25, mainR: 0.34, mainTilt: 0.33,
    nozzleX: -6.62,
  };
  const wingLE = (z) => JT.wingLE0 - (Math.max(z, JT.wingZ0) - JT.wingZ0) * (2.9 / 3.2);
  const wingChord = (z) => wingLE(z) - JT.wingTE;
  const wingT = (z) => lerp(0.055, 0.04, clamp((z - JT.wingZ0) / 3.2, 0, 1));
  const finLE = (y) => -2.9 - (y - 2.15) * (2.35 / 2.47);

  // Fuselage cross-section at station x: [top, bot, half, squareness, axis offset].
  const FUS = [
    [4.6, 0.50, 0.47, 0.50, 2.1, -0.05], [3.8, 0.56, 0.52, 0.58, 2.3, -0.02], [2.6, 0.60, 0.55, 0.64, 2.6, 0], [1.0, 0.62, 0.56, 0.66, 2.8, 0],
    [-2.5, 0.62, 0.56, 0.68, 2.8, 0], [-4.5, 0.60, 0.50, 0.64, 2.5, 0.03], [-6.0, 0.57, 0.50, 0.58, 2.1, 0.04], [-6.45, 0.56, 0.52, 0.56, 2.0, 0.04],
  ];
  function fusAt(x) {
    if (x >= 4.6) {
      const u = clamp((7.02 - x) / 2.42, 0, 1), k = Math.pow(1 - (1 - u) * (1 - u), 0.66), r = FUS[0];
      return [r[1] * k, r[2] * k, r[3] * k, 2.0 + 0.1 * u, r[5] - (1 - u) * 0.07];
    }
    for (let i = 0; i < FUS.length - 1; i++) {
      const a = FUS[i], b = FUS[i + 1];
      if (x <= a[0] && x >= b[0]) {
        const t = sstep(a[0], b[0], x);
        return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t), lerp(a[4], b[4], t), lerp(a[5], b[5], t)];
      }
    }
    const l = FUS[FUS.length - 1];
    return [l[1], l[2], l[3], l[4], l[5]];
  }
  // Height of the fuselage top surface at (x, z).
  function fusTop(x) { const f = fusAt(x); return JT.cy + f[4] + f[0]; }

  function canopyRing(x, n, grow) {
    // Bubble: half-width and height above the sill along the canopy, sill on the fuselage shoulder.
    const u = clamp((4.55 - x) / 2.9, 0, 1);
    const w = (0.06 + 0.4 * Math.pow(Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.5), 0.8)) * (u > 0.75 ? lerp(1, 0.45, (u - 0.75) / 0.25) : 1);
    const h = 0.62 * Math.pow(Math.sin(u * Math.PI), 0.7) * (u < 0.5 ? 1 : lerp(1, 0.85, (u - 0.5) * 2)) + 0.02;
    const f = fusAt(x), sill = JT.cy + f[4] + f[0] * 0.8;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1)) * Math.PI, c = Math.cos(a), sn = Math.sin(a);
      const z = w * Math.sign(c) * Math.pow(Math.abs(c), 0.8) * (grow || 1);
      const y = sill + (h + f[0] * 0.2) * Math.pow(sn, 0.75) * (grow || 1) - (grow ? 0 : 0);
      pts.push([x, y, z]);
    }
    return pts;
  }

  // What both fighters share: the office, its pilot, the engine, the gear and the stores.
  function jetCockpit(kit, air, frame, dark) {
    const THREE = kit.THREE, L = lib(kit);
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    // Cockpit coaming, HUD, side consoles.
    air.add(block(THREE, [rectX(3.55, 2.34, 0, 0.1, 0.62, 0.02), rectX(3.95, 2.38, 0, 0.06, 0.5, 0.02)]), frame);
    const mfd = L.std('mfd', { map: L.tex('vm-mfd', 256, 160, paintMFD), emissive: 0xffffff, emissiveMap: L.tex('vm-mfd', 256, 160, paintMFD), emissiveIntensity: 0.6, roughness: 0.3 }, false, 1, true);
    for (const z of [-0.17, 0.17]) air.add(new THREE.PlaneGeometry(0.2, 0.14), mfd, 3.545, 2.28, z, 0, -Math.PI / 2, 0, 1, 1, 1, { keepUV: true });
    air.add(B(0.04, 0.1, 0.16), frame, 3.82, 2.46, 0);
    air.add(new THREE.PlaneGeometry(0.16, 0.14), L.glass(0x60ff90, 0.2, 'hud'), 3.8, 2.56, 0, 0, Math.PI / 2, 0.35);
    for (const s of [-1, 1]) air.add(B(1.2, 0.08, 0.1), frame, 2.95, 2.27, s * 0.33);
    // Seat: bucket, headbox, firing handle.
    air.add(B(0.3, 0.12, 0.42), frame, 2.95, 2.2, 0);
    air.add(B(0.12, 0.7, 0.44), frame, 2.68, 2.48, 0, 0, 0, -0.22);
    air.add(B(0.16, 0.22, 0.36), dark, 2.6, 2.86, 0, 0, 0, -0.22);
    air.add(new THREE.TorusGeometry(0.06, 0.012, 6, 12, Math.PI), L.flat(0xe8c020, 0.5), 3.06, 2.22, 0, 0, Math.PI / 2, 0);
  }

  // Pilot in the seat: helmet with the side's colour, mask and hose, hands on stick and throttle.
  function jetPilot(kit, root, teamC, dark) {
    const THREE = kit.THREE, L = lib(kit);
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    // ---- pilot ----
    const pilot = group(THREE, 'pilot'); root.add(pilot);
    const pp = new Part(kit);
    const suit = L.cloth('#5c6248'), helmet = L.flat(0xcfd0c8, 0.4, 0.1), visor = L.lens(0x7a5a18), mask = L.flat(0x2a2a28, 0.7);
    pp.add(new THREE.CylinderGeometry(0.17, 0.15, 0.5, 12), suit, 2.86, 2.33, 0, 0, 0, -0.22, 1, 1, 1.25);
    pp.add(new THREE.SphereGeometry(0.17, 12, 8), suit, 2.84, 2.55, 0, 0, 0, 0, 1, 0.55, 1.35);
    pp.add(B(0.08, 0.36, 0.06), L.flat(0x3c3a30, 0.8), 2.97, 2.38, 0.08, 0, 0, -0.22);
    pp.add(B(0.08, 0.36, 0.06), L.flat(0x3c3a30, 0.8), 2.97, 2.38, -0.08, 0, 0, -0.22);
    pp.add(new THREE.SphereGeometry(0.135, 16, 12), helmet, 2.96, 2.69, 0);
    const vg = new THREE.SphereGeometry(0.14, 16, 8, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.3, Math.PI * 0.34); vg.rotateY(Math.PI / 2);
    pp.add(vg, visor, 2.965, 2.69, 0);
    pp.add(new THREE.TorusGeometry(0.137, 0.012, 6, 20), teamC, 2.96, 2.72, 0, Math.PI / 2, 0, 0.3);
    pp.add(new THREE.CylinderGeometry(0.045, 0.06, 0.1, 10), mask, 3.08, 2.6, 0, 0, 0, Math.PI / 2 + 0.4);
    pp.rod([3.1, 2.56, 0], [3.0, 2.38, 0.06], 0.014, mask);
    for (const s of [-1, 1]) {
      pp.rod([2.86, 2.5, s * 0.2], [3.06, 2.28, s * 0.24], 0.045, suit);
      pp.rod([3.06, 2.28, s * 0.24], [3.3, 2.26, s * 0.2], 0.04, suit);
      pp.add(new THREE.SphereGeometry(0.045, 8, 6), L.flat(0x2a2620, 0.8), 3.32, 2.26, s * 0.2);
    }
    pp.rod([3.32, 2.12, 0.2], [3.32, 2.24, 0.2], 0.015, dark);
    bake(pp, pilot, null);
  }

  // The engine's back end; q scales its bore.
  function jetNozzle(kit, root, nozzleM, black, dark, q) {
    const THREE = kit.THREE;
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    // ---- engine nozzle: shroud, petals (morph target opens them), turbine face, glow ----
    const np = new Part(kit);
    const ncy = JT.cy + 0.04;
    np.add(latheX(THREE, [[-6.62, 0.535 * q], [-6.45, 0.56 * q], [-6.3, 0.565 * q]], 28), nozzleM, 0, ncy, 0);
    np.add(latheX(THREE, [[-6.62, 0.5 * q], [-6.5, 0.46 * q], [-6.5, 0.0]], 24), black, 0, ncy, 0);
    np.add(latheX(THREE, [[-6.62, 0.0], [-6.6, 0.1], [-6.51, 0.16], [-6.5, 0.0]], 12), dark, 0, ncy, 0);
    np.add(new THREE.TorusGeometry(0.3 * q, 0.02, 6, 24), dark, -6.55, JT.cy + 0.04, 0, 0, Math.PI / 2, 0);
    const nozDirt = (x, y, z, out) => { const t = sstep(-6.6, -7.15, x); out[0] = lerp(0.95, 0.55, t); out[1] = lerp(0.85, 0.55, t); out[2] = lerp(0.65, 0.75, t); };
    bake(np, root, nozDirt);
    const petalPart = (theta) => {
      const p = new Part(kit);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const o = new THREE.Object3D(); o.rotation.x = a; o.position.set(JT.nozzleX, JT.cy + 0.04, 0);
        const q1 = new THREE.Object3D(); q1.position.y = 0.535 * q; q1.rotation.z = theta; o.add(q1);
        const r = new THREE.Object3D(); r.position.x = -0.275; q1.add(r);
        o.updateMatrixWorld(true);
        p.addM(B(0.55, 0.018, 0.225 * q), nozzleM, r.matrixWorld);
        const q2 = new THREE.Object3D(); q2.position.y = 0.52 * q; q2.rotation.z = theta; o.add(q2);
        q2.rotation.x = 0; o.rotation.x = a + TAU / 32; o.updateMatrixWorld(true);
        const r2 = new THREE.Object3D(); r2.position.set(-0.27, -0.012, 0); q2.add(r2); r2.updateMatrixWorld(true);
        p.addM(B(0.52, 0.012, 0.12 * q), dark, r2.matrixWorld);
      }
      return p;
    };
    const closed = bake(petalPart(0.3), null, nozDirt), open = bake(petalPart(0.03), null, nozDirt);
    closed.forEach((m, i) => {
      m.geometry.morphAttributes.position = [open[i].geometry.attributes.position];
      m.geometry.morphAttributes.normal = [open[i].geometry.attributes.normal];
      m.morphTargetInfluences = [0];
      m.name = 'petals' + i;
      root.add(m);
    });
  }

  // Undercarriage, its doors and wells.
  function jetGear(kit, root, { camo, dark, black, dirt }) {
    const THREE = kit.THREE, L = lib(kit);
    const gearPaint = L.flat(0xd8d8d2, 0.45, 0.2), chrome = L.metal('#d4d8dc', 0.15, 0.95), rubber = L.rubber();
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    // ---- gear ----
    const wheel = (r, w) => {
      const p = new Part(kit);
      p.add(latheZ(THREE, [[r * 0.6, -w / 2], [r * 0.88, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.88, w / 2], [r * 0.6, w / 2]], 22), rubber);
      p.add(latheZ(THREE, [[0, -w * 0.45], [r * 0.62, -w * 0.45], [r * 0.62, w * 0.45], [r * 0.25, w * 0.55], [0, w * 0.55]], 16), gearPaint);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 6), dark, Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32, w * 0.56, Math.PI / 2, 0, 0); }
      return p;
    };
    // Nose gear: strut, oleo, torque links, taxi light; wheel on its axle.
    const ng = group(THREE, 'noseGear', JT.noseGear[0], JT.noseGear[1], 0); root.add(ng);
    const ngp = new Part(kit), NL = JT.noseLen;
    ngp.add(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 12), gearPaint, 0, -0.36, 0);
    ngp.add(new THREE.CylinderGeometry(0.044, 0.044, 0.38, 12), chrome, 0, -0.85, 0);
    ngp.add(B(0.08, 0.08, 0.22), gearPaint, 0, -NL + 0.05, 0);
    for (const s of [-1, 1]) ngp.add(B(0.05, 0.3, 0.03), gearPaint, 0.03, -NL + 0.14, s * 0.1);
    ngp.rod([0.06, -0.62, 0], [0.16, -0.78, 0], 0.014, gearPaint); ngp.rod([0.16, -0.78, 0], [0.05, -0.95, 0], 0.014, gearPaint);
    ngp.add(B(0.09, 0.07, 0.09), dark, 0.08, -0.42, 0);
    ngp.add(new THREE.CircleGeometry(0.03, 10), L.light(0xfff4d0), 0.126, -0.42, 0, 0, Math.PI / 2, 0);
    ngp.rod([0, -0.2, 0], [-0.55, 0.0, 0], 0.025, gearPaint);
    bake(ngp, ng, null);
    const nw = group(THREE, 'nwheel', 0, -NL, 0); ng.add(nw);
    bake(wheel(JT.noseR, 0.16), nw, null);
    // Main gear: tilted strut (tilt straightens as it folds), wheel kept upright.
    for (const [s, side] of [[-1, 'L'], [1, 'R']]) {
      const mg = group(THREE, 'main' + side, JT.mainGear[0], JT.mainGear[1], s * JT.mainGear[2]); root.add(mg);
      const mp = new Part(kit), ML = JT.mainLen;
      mp.add(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 12), gearPaint, 0, -0.4, 0);
      mp.add(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 12), chrome, 0, -0.98, 0);
      mp.add(B(0.12, 0.1, 0.16), gearPaint, 0, -ML + 0.04, 0);
      mp.rod([0, -0.3, 0], [0.65, 0.02, 0], 0.03, gearPaint);
      mp.rod([0.08, -0.76, 0], [0.2, -0.92, 0], 0.016, gearPaint); mp.rod([0.2, -0.92, 0], [0.07, -1.08, 0], 0.016, gearPaint);
      mp.add(B(0.02, 0.18, 0.06), dark, -0.09, -0.5, 0);
      bake(mp, mg, null);
      const tilt = group(THREE, 'mainTilt' + side, 0, -ML, 0); mg.add(tilt);
      const mw = group(THREE, 'mwheel' + side, 0, 0, s * 0.1); tilt.add(mw);
      bake(wheel(JT.mainR, 0.2), mw, null);
      // Door hinged on the inboard edge of the well; dark well lining shown while it is open.
      const door = group(THREE, 'mdoor' + side, 0.12, 1.19, s * 0.52); root.add(door);
      const dp = new Part(kit);
      dp.add(B(1.5, 0.025, 0.46), camo, 0, -0.012, s * 0.23);
      dp.add(B(1.4, 0.01, 0.4), gearPaint, 0, 0.004, s * 0.23);
      bake(dp, door, dirt, [0.12, 1.19, s * 0.52]);
      const well = new Part(kit);
      well.add(B(1.45, 0.02, 0.44), black, 0.12, 1.185, s * 0.76);
      const wm = bake(well, null, null);
      const wg = group(THREE, 'mwell' + side); for (const m of wm) wg.add(m); root.add(wg);
    }
    for (const [s, side] of [[-1, 'L'], [1, 'R']]) {
      const d = group(THREE, 'ndoor' + side, 3.15, 1.165, s * 0.15); root.add(d);
      const dp = new Part(kit);
      dp.add(B(1.25, 0.02, 0.14), camo, 0, 0, -s * 0.07);
      bake(dp, d, dirt, [3.15, 1.165, s * 0.15]);
    }
    const nwell = group(THREE, 'nwell'); root.add(nwell);
    bake(new Part(kit).add(B(1.2, 0.02, 0.26), black, 3.15, 1.16, 0), nwell, null);
  }

  // Four missiles at pyl and two bombs at bays, each [x, y, z].
  function jetStores(kit, root, team, pyl, bays) {
    const THREE = kit.THREE;
    const aamT = template(kit, 'aam' + team, () => aamTemplate(kit, team));
    const bombT = template(kit, 'bomb' + team, () => bombTemplate(kit, team));
    pyl.forEach((p, i) => {
      const a = group(THREE, 'pylon' + i, p[0], p[1], p[2]); root.add(a);
      const m = aamT.clone(true);
      m.getObjectByName('flame').visible = false;
      m.name = 'store'; a.add(m);
    });
    for (const i of [0, 1]) {
      const a = group(THREE, 'bay' + i, bays[i][0], bays[i][1], bays[i][2]); root.add(a);
      const m = bombT.clone(true); m.name = 'store'; m.position.y = 0.137 - BOMB_R; a.add(m);
    }
  }

  // Strobes (one at top, one under the belly) and the afterburner for a bore of q.
  function jetBurner(kit, root, q, top) {
    const THREE = kit.THREE, L = lib(kit);
    // ---- lights that blink, and the afterburner ----
    const strobe = group(THREE, 'strobe'); root.add(strobe);
    bake(new Part(kit).add(new THREE.SphereGeometry(0.04, 8, 6), L.light(0xffffff), top[0], top[1], top[2]).add(new THREE.SphereGeometry(0.04, 8, 6), L.light(0xff2010), 0.4, 1.15, 0), strobe, null);
    const ab2 = group(THREE, 'burner', JT.nozzleX - 0.45, JT.cy + 0.04, 0); root.add(ab2);
    plume(kit, ab2, 0.44 * q, 7, [
      { tex: 'core', tip: 0.2, base: 0.85, len: 0.3, col: 0xfff0d8, op: 0.8 },
      { tex: 'mid', tip: 0.4, base: 0.98, len: 0.7, col: 0xff9a50, op: 0.5 },
      { tex: 'blue', tip: 0.85, base: 1.06, len: 1, col: 0x9a80ff, op: 0.28 },
    ]);
    const dtex = L.tex('vm-diamond', 64, 128, paintDiamond);
    for (let i = 0; i < 5; i++) {
      const size = (0.62 - i * 0.08) * q;
      for (const rx of [0, Math.PI / 2]) {
        const g = new THREE.PlaneGeometry(size * 1.5, size * 0.75);
        const m = new THREE.Mesh(g, L.additive('diamond', dtex, 0xffe0b0, 0.9));
        m.position.x = -0.55 - i * 0.62; m.rotation.x = rx; m.name = 'diamond'; m.renderOrder = 12; m.userData.k = i;
        ab2.add(m);
      }
    }
    // Dull heat glow deep in the nozzle at high dry thrust.
    const hg = new THREE.Mesh(new THREE.CircleGeometry(0.44 * q, 20), L.additive('heat', L.tex('vm-glow-ff5020', 64, 64, paintGlow('#ff6020')), 0xffffff, 1));
    hg.position.set(-6.53, JT.cy + 0.04, 0); hg.rotation.y = -Math.PI / 2; hg.name = 'heat'; hg.renderOrder = 9;
    root.add(hg);
  }

  function jetTemplate(kit, team, livery) {
    const THREE = kit.THREE, L = lib(kit), T = teamOf(team);
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const skin = livery === 'key' ? L.keyed(team, true, false) : L.skin(team), camo = livery === 'key' ? L.keyed(team, true, true) : L.camo(team, true);
    const radome = L.flat(team ? 0x6d7468 : 0x9a8a6c, 0.5, 0.1), dark = L.metal('#3c3e40', 0.55, 0.6), steel = L.metal('#9a9c9e', 0.35, 0.8);
    const black = L.flat(0x070707, 0.95);
    const nozzleM = L.metal('#7a7670', 0.38, 0.85), glass = L.glass(team ? 0x6a7468 : 0x8a7442, 0.32, 'canopy'), frame = L.flat(0x2a2c2e, 0.5, 0.3);
    const teamC = L.flat(hexNum(T.main), 0.5, 0.1);
    const dirt = (x, y, z, out) => {
      const soot = sstep(-4.8, -6.5, x) * 0.5 + sstep(-6.2, -6.5, x) * 0.15;
      const belly = sstep(1.35, 1.1, y) * 0.12;
      const k = 1 - soot - belly;
      out[0] = k; out[1] = k * 0.99; out[2] = k * 0.97;
    };
    const root = group(THREE, 'jet');
    const air = new Part(kit);

    // ---- fuselage, lofted from cross-sections ----
    const xs = [7.02, 6.98, 6.9, 6.78, 6.6, 6.35, 6.05, 5.7, 5.3, 4.9, 4.6, 4.2, 3.8, 3.2, 2.6, 1.8, 1.0, 0, -1, -2, -2.5, -3.5, -4.5, -5.2, -5.8, -6.1, -6.3, -6.45];
    const NS = 40;
    const fusRings = xs.map((x) => { const f = fusAt(x); return section(x, JT.cy + f[4], Math.max(0.004, f[0]), Math.max(0.004, f[1]), Math.max(0.004, f[2]), f[3], NS); });
    // The radome is a separate colour; it ends at the first bulkhead.
    const ri = xs.indexOf(5.3);
    air.add(loft(THREE, fusRings.slice(0, ri + 1), { caps: 'start', tile: 7 }), radome);
    air.add(loft(THREE, fusRings.slice(ri), { caps: 'end', tile: 7 }), skin);
    // Pitot boom.
    air.add(cylX(THREE, 0.025, 0.012, 0.6, 8), steel, 7.25, JT.cy - 0.12, 0);
    air.add(cylX(THREE, 0.04, 0.025, 0.1, 8), dark, 6.98, JT.cy - 0.12, 0);
    // Intake trunks: raked caret mouths, ducts merging into the fuselage behind the wing.
    for (const s of [-1, 1]) {
      const tr = (x, cz, top, bot, half, sq, rake, scale) => {
        const ring = section(x, 1.58, top * scale, bot * scale, half * scale, sq, 24, s * cz);
        if (rake) for (const p of ring) p[0] += rake * (p[1] - 1.58) / 0.4;
        return ring;
      };
      const rings = [
        tr(2.28, 0.80, 0.40, 0.40, 0.30, 3.2, 0.22, 0.8), tr(2.55, 0.80, 0.40, 0.40, 0.30, 3.2, 0.22, 1.0), tr(2.47, 0.80, 0.42, 0.42, 0.32, 3.2, 0.2, 1.0),
        tr(2.0, 0.81, 0.43, 0.42, 0.32, 3.0, 0.1, 1.0), tr(1.0, 0.80, 0.42, 0.42, 0.32, 3.0, 0, 1.0), tr(-0.5, 0.78, 0.40, 0.42, 0.30, 3.0, 0, 1.0),
        tr(-1.8, 0.72, 0.34, 0.38, 0.25, 2.8, 0, 1.0), tr(-3.0, 0.56, 0.2, 0.26, 0.12, 2.4, 0, 1.0),
      ];
      air.add(loft(THREE, rings, { tile: 7, caps: 'end' }), skin, 0, 0, 0, 0, 0, 0, 1, 1, 1, { keepUV: true });
      air.add(block(THREE, [rings[0], rings[0].map((p) => [p[0] - 0.03, p[1], p[2]])]), black);
      // Splitter plate between the duct and the fuselage boundary layer.
      air.add(B(0.6, 0.62, 0.02), skin, 2.3, 1.62, s * 0.5);
      // Leading-edge root extension blending into the wing.
      air.add(extrudeY(THREE, [[4.6, 0.62], [3.4, 0.92], [2.4, 1.14], [1.45, 1.22], [0.9, 1.05], [0.9, 0.62]].map((p) => [p[0], p[1] * s]), 1.79, 1.85, 0.015), camo);
    }
    // ---- wings ----
    for (const s of [-1, 1]) {
      const st = (z, cut) => {
        const zz = Math.max(z, JT.wingZ0 - 0.4), le = z < JT.wingZ0 ? JT.wingLE0 + (JT.wingZ0 - z) * 0.2 : wingLE(z), ch = le - JT.wingTE;
        const uh = cut ? (le - JT.hinge) / ch : 1;
        return foil(le, ch, wingT(zz), JT.wingY, s * z, 'z', 10, 0, uh);
      };
      air.add(loft(THREE, [st(0.7, 0), st(1.04, 0), st(1.04, 1), st(3.74, 1), st(3.74, 0), st(4.3, 0)], { caps: true, flat: false }), camo);
      // Wingtip launch rail with nav light, pylons beneath.
      air.add(B(2.0, 0.07, 0.06), camo, -1.65, JT.wingY, s * 4.33);
      air.add(B(1.9, 0.03, 0.035), dark, -1.65, JT.wingY - 0.035, s * 4.36);
      air.add(B(0.08, 0.03, 0.03), L.light(s < 0 ? 0xff2020 : 0x20ff40), -1.16, JT.wingY + 0.02, s * 4.25);
      for (const [z, len, kind] of [[1.75, 1.7, 'bomb'], [2.75, 1.5, 'aam']]) {
        const le = wingLE(z) - 0.15, y0 = JT.wingY - 0.05, y1 = JT.wingY - (kind === 'bomb' ? 0.34 : 0.3);
        air.add(loft(THREE, [foil(le, len, 0.09, y0, s * z, 'y', 6), foil(le - 0.05, len - 0.1, 0.09, y1, s * z, 'y', 6)], { caps: true }), camo);
        if (kind === 'aam') air.add(B(1.3, 0.04, 0.05), dark, le - len / 2, y1 - 0.02, s * z);
        else for (const dx of [-0.35, 0.35]) { air.rod([le - len / 2 + dx, y1, s * z], [le - len / 2 + dx * 0.9, y1 - 0.08, s * z + 0.09], 0.012, dark); air.rod([le - len / 2 + dx, y1, s * z], [le - len / 2 + dx * 0.9, y1 - 0.08, s * z - 0.09], 0.012, dark); }
      }
      // Roundels top and bottom, a walkway "NO STEP" stencil near the root.
      const rm = L.decal('roundel-lv' + team, decalRoundel(team, true));
      const rz = 3.25, rx = wingLE(rz) - wingChord(rz) * 0.42, ry = foilT(wingT(rz), wingChord(rz), 0.42);
      air.decal(rm, 0.8, 0.8, rx, JT.wingY + ry + 0.006, s * rz, 'y');
      air.decal(rm, 0.8, 0.8, rx, JT.wingY - ry - 0.006, s * rz, '-y');
      const ns = L.decal('nostep', decalText('NO STEP', 'rgba(40,40,36,.85)', 256, 48, { bridges: false, wear: 40, size: 0.7 }));
      air.decal(ns, 0.6, 0.11, -0.3, JT.wingY + foilT(wingT(1.6), wingChord(1.6), 0.4) + 0.006, s * 1.6, 'y', s < 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    // ---- fin ----
    const fst = (y, cut) => { const le = finLE(y), ch = le + 6.35; return foil(le, ch, 0.045, y, 0, 'y', 10, 0, cut ? (le - JT.finHinge) / ch : 1); };
    air.add(loft(THREE, [fst(2.15, 0), fst(JT.rudY0, 0), fst(JT.rudY0, 1), fst(JT.rudY1, 1), fst(JT.rudY1, 0), fst(4.62, 0)], { caps: true }), camo);
    // Fin cap with antenna fairing, drag chute housing at its base, ventral fins.
    air.add(cylX(THREE, 0.045, 0.02, 1.2, 10), radome, -5.75, 4.62, 0);
    air.add(cylX(THREE, 0.13, 0.12, 0.7, 14), camo, -6.2, 2.34, 0);
    air.add(new THREE.CircleGeometry(0.12, 14), dark, -6.551, 2.34, 0, 0, -Math.PI / 2, 0);
    air.add(B(0.05, 0.03, 0.02), L.light(0xffffff), -6.37, 4.45, 0);
    for (const s of [-1, 1]) air.add(extrudeZ(THREE, [[-3.6, 0], [-5.0, 0], [-5.0, -0.42], [-4.6, -0.45]], -0.02, 0.02, 0.008), camo, 0, 1.25, s * 0.38, s * 0.35, 0, 0);
    // Fin markings: serial, team band at the tip, insignia.
    const serial = team ? 'T-12' : 'A-07';
    const sm = L.decal('jser' + serial, decalText(serial, team ? '#1d2a28' : '#2a241c', 256, 96, { bridges: false, wear: 80 }));
    const key = livery === 'key';
    const bandM = key ? L.decal('jgold', decalGoldBand(256, 64)) : L.decal('jband' + team, decalBand(team, 256, 64));
    for (const s of [-1, 1]) {
      const yS = 3.0, leS = finLE(yS), chS = leS + 6.35, hS = foilT(0.045, chS, 0.4) + 0.004;
      air.decal(sm, 0.9, 0.34, leS - chS * 0.45, yS, s * hS, s > 0 ? 'z' : '-z');
      const yB = 4.15, leB = finLE(yB), chB = leB + 6.35, hB = foilT(0.045, chB, 0.35) + 0.004;
      air.decal(bandM, chB * 0.55, 0.22, leB - chB * 0.33, yB, s * hB, s > 0 ? 'z' : '-z');
      // Intake insignia and rescue / ejection warnings by the cockpit.
      air.decal(L.decal('roundel-lv' + team, decalRoundel(team, true)), 0.5, 0.5, 1.2, 1.6, s * 1.125, s > 0 ? 'z' : '-z');
      air.decal(L.decal('rescue', decalRescue()), 0.5, 0.125, 4.1, 2.02, s * 0.6, s > 0 ? 'z' : '-z', 0);
      air.decal(L.decal('warn', decalWarning()), 0.16, 0.16, 4.45, 1.95, s * 0.53, s > 0 ? 'z' : '-z');
      // Formation light strips and a team stripe along the nose chine.
      air.add(B(0.4, 0.04, 0.01), L.light(0x6a8a50), 4.9, 1.72, s * 0.5);
      air.add(B(0.3, 0.04, 0.012), L.light(0x6a8a50), -5.0, 3.6, s * 0.03);
    }
    // Gun port on the left shoulder, with gas vents.
    air.add(B(0.4, 0.06, 0.08), black, 2.4, 2.02, -0.6, 0, 0.1, 0);
    for (let i = 0; i < 3; i++) air.add(B(0.1, 0.012, 0.03), black, 2.0 - i * 0.14, 2.04, -0.63);
    // Spine details: antennas, fuel dump, panel blisters.
    air.add(B(0.18, 0.12, 0.02), dark, -0.2, 2.4, 0, 0, 0, -0.4);
    air.add(B(0.14, 0.1, 0.02), dark, 5.0, 1.2, 0, 0, 0, 0.4);
    air.add(B(0.7, 0.05, 0.16), skin, -3.2, 2.35, 0);
    // Belly red anti-collision light sits in the strobe group.
    jetCockpit(kit, air, frame, dark);
    // Windscreen: fixed front part of the bubble with its arch.
    const CN = 22;
    const wsX = [4.55, 4.45, 4.3, 4.12, 4.0];
    air.add(loft(THREE, wsX.map((x) => canopyRing(x, CN)), { open: true }), glass, 0, 0, 0, 0, 0, 0, 1, 1, 1, { keepUV: true });
    const arch = (x, grow) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(canopyRing(x, 12, grow).map((p) => new THREE.Vector3(p[0], p[1], p[2]))), 20, 0.022, 5, false);
    air.add(arch(4.0, 1.02), frame);
    bake(air, root, dirt);

    // ---- canopy (hinged at the back) ----
    const cx0 = 1.68, cy0 = fusTop(cx0) - 0.05;
    const canopy = group(THREE, 'canopy', cx0, cy0, 0); root.add(canopy);
    const cp = new Part(kit);
    const cX = [3.99, 3.6, 3.2, 2.8, 2.4, 2.1, 1.9, 1.74];
    cp.add(loft(THREE, cX.map((x) => canopyRing(x, CN, 1.01).map((p) => [p[0] - cx0, p[1] - cy0, p[2]])), { open: true }), glass, 0, 0, 0, 0, 0, 0, 1, 1, 1, { keepUV: true });
    const bow = canopyRing(3.97, 12, 1.035), bowR = canopyRing(2.05, 12, 1.03);
    const tube = (pts) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0] - cx0, p[1] - cy0, p[2]))), 20, 0.014, 5, false);
    cp.add(tube(bow), frame); cp.add(tube(bowR), frame);
    for (const s of [-1, 1]) cp.add(tube(cX.map((x) => canopyRing(x, 2, 1.02)[s < 0 ? 1 : 0])), frame);
    bake(cp, canopy, null, [cx0, cy0, 0]);

    jetPilot(kit, root, teamC, dark);

    // ---- control surfaces ----
    for (const [s, side] of [[-1, 'L'], [1, 'R']]) {
      for (const [name, z0, z1] of [['flap', 1.08, 2.36], ['ail', 2.42, 3.72]]) {
        const g = group(THREE, name + side, JT.hinge, JT.wingY, 0); root.add(g);
        const cpart = new Part(kit);
        const st = (z) => { const le = wingLE(z), ch = le - JT.wingTE, uh = (le - JT.hinge) / ch; return foil(le - JT.hinge, ch, wingT(z), 0, s * z, 'z', 6, uh, 1); };
        cpart.add(loft(THREE, [st(z0), st(z1)], { caps: true }), camo);
        cpart.add(B(0.06, 0.02, 0.04), dark, -0.05, -0.03, s * (z0 + z1) / 2);
        bake(cpart, g, dirt, [JT.hinge, JT.wingY, 0]);
      }
      // All-moving tailplane on its spigot.
      const tg = group(THREE, 'tail' + side, JT.tailX, JT.tailY, s * JT.tailZ); root.add(tg);
      const tpp = new Part(kit);
      const tst = (zl) => { const u = (zl + 0.3) / 2.15, le = lerp(1.05, -0.55, u), ch = lerp(2.3, 0.75, u); return foil(le, ch, 0.045, -zl * 0.15, s * zl, 'z', 8); };
      tpp.add(loft(THREE, [tst(-0.3), tst(0.3), tst(1.85)], { caps: true }), camo);
      bake(tpp, tg, dirt, [JT.tailX, JT.tailY, s * JT.tailZ]);
    }
    const rud = group(THREE, 'rudder', JT.finHinge, JT.rudY0, 0); root.add(rud);
    const rp = new Part(kit);
    const rst = (y) => { const le = finLE(y), ch = le + 6.35; return foil(le - JT.finHinge, ch, 0.045, y - JT.rudY0, 0, 'y', 6, (le - JT.finHinge) / ch, 1); };
    rp.add(loft(THREE, [rst(JT.rudY0 + 0.02), rst(JT.rudY1 - 0.02)], { caps: true }), camo);
    bake(rp, rud, dirt, [JT.finHinge, JT.rudY0, 0]);
    // Dorsal speed brake behind the canopy, hinged at its front edge.
    const abx = -0.35, aby = fusTop(abx);
    const ab = group(THREE, 'airbrake', abx, aby, 0); root.add(ab);
    const abp = new Part(kit);
    const abRing = (x) => {
      const f = fusAt(x), cyy = JT.cy + f[4], pts = [];
      for (let i = 0; i <= 8; i++) { const a = lerp(0.32, Math.PI - 0.32, i / 8), c = Math.cos(a), sn = Math.sin(a), e = 2 / f[3]; pts.push([x - abx, cyy + (f[0] + 0.022) * Math.pow(sn, e) - aby, f[2] * 0.98 * Math.sign(c) * Math.pow(Math.abs(c), e)]); }
      for (let i = 8; i >= 0; i--) { const q = pts[i]; pts.push([q[0], q[1] - 0.03, q[2] * 0.97]); }
      return pts;
    };
    abp.add(loft(THREE, [abRing(abx), abRing(-1.2), abRing(-2.0)], { caps: true, flat: true }), skin, 0, 0, 0, 0, 0, 0, 1, 1, 1, { keepUV: true });
    abp.add(B(0.6, 0.25, 0.03), dark, -0.9, -0.12, 0);
    bake(abp, ab, dirt, [abx, aby, 0]);

    jetNozzle(kit, root, nozzleM, black, dark, 1);
    jetGear(kit, root, { camo, dark, black, dirt });

    // ---- stores: two wingtip and two underwing missiles, two bombs on the inboard pylons ----
    const pyl = [[wingLE(2.75) - 0.15 - 0.75, JT.wingY - 0.3 - 0.1, -2.75], [wingLE(2.75) - 0.15 - 0.75, JT.wingY - 0.3 - 0.1, 2.75], [-1.35, JT.wingY - 0.02, -4.43], [-1.35, JT.wingY - 0.02, 4.43]];
    const bay = (s) => [wingLE(1.75) - 0.15 - 0.85, JT.wingY - 0.34 - 0.155, s * 1.75];
    jetStores(kit, root, team, pyl, [bay(-1), bay(1)]);

    jetBurner(kit, root, 1, [-5.3, 4.66, 0]);

    // ---- anchors ----
    root.add(group(THREE, 'gun', 2.62, 2.03, -0.6));
    const noz = group(THREE, 'nozzle', JT.nozzleX - 0.55, JT.cy + 0.04, 0); noz.rotation.y = Math.PI; root.add(noz);
    root.add(group(THREE, 'cockpit', 3.06, 2.66, 0));
    root.add(group(THREE, 'tipL', -1.9, JT.wingY, -4.45), group(THREE, 'tipR', -1.9, JT.wingY, 4.45));
    root.add(group(THREE, 'chase', -18, 5, 0));
    return root;
  }

  // ======================================================================
  // THE RED COMET: the Army's one-off. A canard on the shoulders and no tailplane, a cranked delta, twin canted fins
  // and one very large engine in the same length and span as the ordinary jet, so it stands on the same gear, carries
  // the same stores and answers to the same rig.
  // ======================================================================

  const CM = { cy: 1.72, wingY: 1.78, hinge: -3.1, te: -3.7, crank: 2.3, q: 1.15, finY: 1.72, finZ: 0.76, cant: 0.36, finHinge: -5.8, rud0: 0.55, rud1: 1.95, finH: 2.5 };
  const cmLE = (z) => (z <= 1 ? 2 : z <= CM.crank ? lerp(2, -0.2, (z - 1) / 1.3) : lerp(-0.2, -2.3, (z - CM.crank) / 2));
  const cmT = (z) => lerp(0.046, 0.038, clamp((z - 1) / 3.3, 0, 1));
  const cmFinLE = (y) => -3.2 - y * 0.94;
  const cmFinTE = (y) => -6.25 - y * 0.12;
  // Smooth curve through a table of rows whose first number falls (x, nose to tail): the values at x.
  function curve(tab, x) {
    const n = tab.length;
    if (x >= tab[0][0]) return tab[0].slice(1);
    if (x <= tab[n - 1][0]) return tab[n - 1].slice(1);
    let i = 0;
    while (x < tab[i + 1][0]) i++;
    const a = tab[i], b = tab[i + 1], w = b[0] - a[0], t = (x - a[0]) / w, t2 = t * t, t3 = t2 * t, out = [];
    const slope = (j, k) => { const p = tab[Math.max(0, j - 1)], q = tab[Math.min(n - 1, j + 1)]; return (q[k] - p[k]) / (q[0] - p[0]); };
    for (let k = 1; k < a.length; k++) out.push((2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * w * slope(i, k) + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * w * slope(i + 1, k));
    return out;
  }
  // Fuselage: [x, top, bot, half, squareness, axis offset], a needle nose growing into a barrel round the engine.
  const CMF = [
    [7.7, 0.012, 0.012, 0.012, 2, -0.17], [7.1, 0.085, 0.085, 0.095, 2, -0.16], [6.4, 0.17, 0.17, 0.2, 2.1, -0.13], [5.6, 0.28, 0.27, 0.33, 2.2, -0.1],
    [4.8, 0.42, 0.4, 0.46, 2.3, -0.06], [3.8, 0.54, 0.52, 0.56, 2.4, -0.02], [2.6, 0.6, 0.55, 0.63, 2.6, 0], [1, 0.62, 0.56, 0.66, 2.8, 0],
    [-2.5, 0.63, 0.56, 0.7, 2.8, 0], [-4.5, 0.65, 0.56, 0.7, 2.5, 0.03], [-5.8, 0.655, 0.62, 0.67, 2.1, 0.04], [-6.45, 0.644, 0.64, 0.644, 2, 0.04],
  ];
  // Canopy and the spine it runs out into: [x, height over the fuselage, half-width].
  const CMC = [
    [4.75, 0.01, 0.05], [4.4, 0.2, 0.22], [4, 0.4, 0.34], [3.6, 0.53, 0.41], [3.2, 0.6, 0.45], [2.8, 0.62, 0.46], [2.4, 0.6, 0.45], [2, 0.54, 0.42],
    [1.6, 0.46, 0.38], [1, 0.34, 0.32], [0.3, 0.22, 0.25], [-0.4, 0.11, 0.18], [-1.1, 0.02, 0.1],
  ];
  function cmRing(x, n, grow) {
    const [h, w] = curve(CMC, x), f = curve(CMF, x), k = grow || 1, sill = CM.cy + f[4] + f[0] * 0.8, pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1)) * Math.PI, c = Math.cos(a), sn = Math.sin(a);
      pts.push([x, sill + (h + f[0] * 0.2) * Math.pow(Math.max(0, sn), 0.78) * k, w * Math.sign(c) * Math.pow(Math.abs(c), 0.82) * k]);
    }
    return pts;
  }

  // Deep crimson lacquer over aluminium: panel joints and rivets, panels a shade apart, a little streaking behind the
  // hatches, and paint worn thin along the joints. Kept clean: somebody polishes this one.
  function paintComet(g, r, n) {
    const base = [172, 13, 18];
    g.fillStyle = css(base); g.fillRect(0, 0, n, n);
    for (let i = 0; i < 50; i++) blot(g, n, r() * n, r() * n, 40 + r() * 150, r() < 0.6 ? [104, 4, 12] : [204, 26, 22], 0.12 + r() * 0.1);
    const rows = [];
    for (let y = 0; y < n;) { rows.push(y); y += 70 + Math.floor(r() * 90); }
    rows.forEach((y0, i) => {
      const y1 = i + 1 < rows.length ? rows[i + 1] : n, cuts = [];
      for (let x = r() * 90; x < n; x += 90 + r() * 170) cuts.push(x);
      cuts.forEach((x, j) => {
        const x1 = j + 1 < cuts.length ? cuts[j + 1] : n;
        // Now and then a panel off another batch, or one left darker.
        if (r() < 0.4) { g.fillStyle = css(r() < 0.65 ? [98, 5, 12] : [196, 22, 22], 0.2 + r() * 0.3); g.fillRect(x, y0, x1 - x, y1 - y0); }
        g.fillStyle = 'rgba(26,2,4,.72)'; g.fillRect(x, y0, 1.6, y1 - y0);
        g.fillStyle = 'rgba(255,150,130,.16)'; g.fillRect(x + 1.6, y0, 1, y1 - y0);
        for (let y = y0 + 6; y < y1 - 4; y += 7) { g.fillStyle = 'rgba(50,2,6,.42)'; g.fillRect(x + 6, y, 1.6, 1.6); g.fillRect(x - 6, y, 1.6, 1.6); }
      });
      g.fillStyle = 'rgba(26,2,4,.72)'; g.fillRect(0, y0, n, 1.6);
      g.fillStyle = 'rgba(255,150,130,.16)'; g.fillRect(0, y0 + 1.6, n, 1);
      for (let x = 0; x < n; x += 7) { g.fillStyle = 'rgba(50,2,6,.4)'; g.fillRect(x, y0 + 6, 1.6, 1.6); }
      // Rubbed through to the metal in short runs along the joint.
      for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(206,196,188,${0.12 + r() * 0.25})`; g.fillRect(r() * n, y0 - 0.6, 6 + r() * 34, 1.2); }
    });
    for (let i = 0; i < 16; i++) {
      const x = r() * n, y = r() * n, w = 22 + r() * 44, h = 16 + r() * 30;
      g.strokeStyle = 'rgba(26,2,4,.65)'; g.lineWidth = 1.5; g.strokeRect(x, y, w, h);
      for (const [px, py] of [[4, 4], [w - 4, 4], [4, h - 4], [w - 4, h - 4]]) { g.fillStyle = 'rgba(214,204,196,.5)'; g.fillRect(x + px - 1, y + py - 1, 2.2, 2.2); }
      streak(g, r, n, x + w / 2, y + h, 30 + r() * 80, 3 + r() * 8, [44, 6, 8], 0.16);
    }
    scratches(g, r, n, [226, 120, 104], 26, 16, 0.14);
  }
  // The badge: a comet with its head at the front, ivory with a gold heart, its tail combed out behind.
  function decalComet(flip) {
    return painted('comet-badge' + (flip ? 'f' : ''), 512, 256, (g, r, w, h) => {
      g.clearRect(0, 0, w, h);
      g.save();
      if (flip) { g.translate(w, 0); g.scale(-1, 1); }
      const hx = w * 0.8, hy = h * 0.4;
      const plume = (y1, bow, thick, color) => {
        g.beginPath(); g.moveTo(hx, hy - thick);
        g.quadraticCurveTo(w * 0.42, hy - thick + bow, w * 0.02, y1);
        g.quadraticCurveTo(w * 0.42, hy + thick + bow, hx, hy + thick);
        g.closePath(); g.fillStyle = color; g.fill();
      };
      plume(h * 0.95, 42, 40, '#1a0a0a'); plume(h * 0.93, 40, 33, '#d9a441');
      plume(h * 0.68, 16, 34, '#efe6d2'); plume(h * 0.42, -14, 26, '#efe6d2'); plume(h * 0.55, 2, 9, '#a80e14');
      g.beginPath(); g.arc(hx, hy, h * 0.27, 0, TAU); g.fillStyle = '#1a0a0a'; g.fill();
      g.beginPath(); g.arc(hx, hy, h * 0.235, 0, TAU); g.fillStyle = '#efe6d2'; g.fill();
      g.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, q = h * (i % 2 ? 0.075 : i % 4 ? 0.15 : 0.21); g.lineTo(hx + Math.cos(a) * q, hy + Math.sin(a) * q); }
      g.closePath(); g.fillStyle = '#b8141a'; g.fill();
      g.beginPath(); g.arc(hx, hy, h * 0.055, 0, TAU); g.fillStyle = '#e6b657'; g.fill();
      g.restore();
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.5})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 1.5); }
      g.globalCompositeOperation = 'source-over';
    });
  }

  function cometTemplate(kit, team) {
    const THREE = kit.THREE, L = lib(kit), T = teamOf(team);
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const paint = { map: L.tex('vm-comet', 1024, 1024, paintComet), roughness: 0.27, metalness: 0.32, envMapIntensity: 0.95 };
    const skin = L.std('comet:skin', paint, false, 6), wingM = L.std('comet:wing', paint, true, 6);
    const ivory = L.std('comet:ivory', { color: 0xe9dfc8, roughness: 0.34, metalness: 0.08, side: THREE.DoubleSide }, false);
    const radome = L.flat(0x0d0e10, 0.34, 0.15), dark = L.metal('#3c3e40', 0.55, 0.6), steel = L.metal('#9a9c9e', 0.35, 0.8);
    const edge = L.std('comet:edge', { map: L.tex('vm-metal-#c4c8cc', 128, 128, paintMetal('#c4c8cc')), roughness: 0.24, metalness: 0.92, envMapIntensity: 0.9 }, true, 0.8);
    const scorched = L.metal('#8c7a68', 0.36, 0.88), nozzleM = L.metal('#7a7670', 0.34, 0.88), black = L.flat(0x070707, 0.95);
    const glass = L.glass(0xa8741c, 0.5, 'comet'), frame = L.flat(0x1c1c1e, 0.45, 0.35);
    // Scorched towards the engine, a touch of grime along the belly.
    const dirt = (x, y, z, out) => {
      const k = 1 - sstep(-4.4, -6.5, x) * 0.34 - sstep(1.35, 1.1, y) * 0.14;
      out[0] = k; out[1] = k * 0.98; out[2] = k * 0.95;
    };
    // Titanium that has been hot: straw, then violet, then blue towards the nozzle.
    const heat = (x, y, z, out) => {
      const a = sstep(-5.3, -5.95, x), b = sstep(-5.9, -6.5, x), n = 0.94 + Math.sin(y * 9 + z * 7) * 0.06;
      out[0] = lerp(lerp(1, 0.86, a), 0.5, b) * n; out[1] = lerp(lerp(0.96, 0.62, a), 0.5, b) * n; out[2] = lerp(lerp(0.88, 0.5, a), 0.72, b) * n;
    };
    const root = group(THREE, 'jet');
    const air = new Part(kit), hotEnd = new Part(kit), edges = new Part(kit);

    // ---- fuselage: black needle radome, lacquered barrel, bare metal round the engine ----
    const xs = [7.7, 7.6, 7.4, 7.1, 6.75, 6.4, 6, 5.6, 5.2, 4.8, 4.4, 4.1, 3.8, 3.2, 2.6, 1.8, 1, 0, -1, -2, -3, -3.8, -4.5, -5.1, -5.45, -5.8, -6.15, -6.45];
    const NS = 40;
    const rings = xs.map((x) => { const f = curve(CMF, x); return section(x, CM.cy + f[4], f[0], f[1], f[2], f[3], NS); });
    const iR = xs.indexOf(5.6), iE = xs.indexOf(-5.1);
    air.add(loft(THREE, rings.slice(0, iR + 1), { caps: 'start', tile: 6 }), radome);
    air.add(loft(THREE, rings.slice(iR, iE + 1), { tile: 6 }), skin);
    hotEnd.add(loft(THREE, rings.slice(iE), { caps: 'end', tile: 1 }), scorched);
    // Riveted straps where the bare section starts, and round its middle.
    for (const x of [-5.12, -5.8]) {
      const f = curve(CMF, x), ring = (dx) => section(x + dx, CM.cy + f[4], f[0] + 0.012, f[1] + 0.012, f[2] + 0.012, f[3], NS);
      hotEnd.add(loft(THREE, [ring(0.05), ring(-0.05)], { tile: 1 }), edge);
    }
    air.add(cylX(THREE, 0.018, 0.008, 0.62, 8), steel, 7.98, CM.cy - 0.17, 0);
    // The ivory flash: thin as a wire at the radome, broadening under the canopy, away into the intake.
    for (const s of [-1, 1]) {
      const strip = (a, b, x0, x1, w0, w1) => {
        const rr = [];
        for (let i = 0; i <= 12; i++) {
          const k = i / 12, x = lerp(x0, x1, k), f = curve(CMF, x), mid = lerp(a, b, k), hw = lerp(w0, w1, k), e = 2 / f[3], ring = [];
          for (let j = 0; j < 4; j++) {
            const q = mid + (j / 1.5 - 1) * hw, c = Math.cos(q), sn = Math.sin(q);
            ring.push([x, CM.cy + f[4] + ((sn > 0 ? f[0] : f[1]) + 0.006) * Math.sign(sn) * Math.pow(Math.abs(sn), e), s * (f[2] + 0.006) * Math.pow(Math.abs(c), e)]);
          }
          rr.push(ring);
        }
        return loft(THREE, rr, { open: true });
      };
      air.add(strip(0.12, 0.3, 5.58, 2.5, 0.05, 0.2), ivory);
      air.add(strip(-0.1, -0.16, 5.58, 2.5, 0.03, 0.045), ivory);
    }
    // ---- shoulder intakes, long booms behind them that carry the fins ----
    for (const s of [-1, 1]) {
      const tr = (x, cz, top, bot, half, sq, rake, k) => {
        const ring = section(x, 1.58, top * k, bot * k, half * k, sq, 24, s * cz);
        if (rake) for (const p of ring) p[0] += rake * (p[1] - 1.58) / 0.4;
        return ring;
      };
      const R = [
        tr(2.0, 0.8, 0.4, 0.4, 0.3, 3.4, 0.42, 0.8), tr(2.34, 0.8, 0.4, 0.4, 0.3, 3.4, 0.42, 1), tr(2.24, 0.8, 0.42, 0.42, 0.32, 3.4, 0.4, 1),
        tr(1.7, 0.81, 0.43, 0.42, 0.32, 3.2, 0.2, 1), tr(0.8, 0.8, 0.42, 0.42, 0.32, 3, 0, 1), tr(-0.6, 0.78, 0.4, 0.42, 0.31, 3, 0, 1),
        tr(-1.9, 0.77, 0.35, 0.38, 0.28, 2.8, 0, 1), tr(-3.2, 0.76, 0.32, 0.3, 0.26, 2.6, 0, 1), tr(-4.6, 0.76, 0.29, 0.25, 0.23, 2.4, 0, 1),
        tr(-5.9, 0.76, 0.24, 0.18, 0.17, 2.2, 0, 1), tr(-6.8, 0.76, 0.07, 0.06, 0.05, 2, 0, 1),
      ];
      air.add(loft(THREE, R, { tile: 6, caps: 'end' }), skin);
      air.add(block(THREE, [R[0], R[0].map((p) => [p[0] - 0.03, p[1], p[2]])]), black);
      // Bare lip round the mouth, the splitter plate standing off the fuselage.
      const lip = tr(2.33, 0.8, 0.412, 0.412, 0.312, 3.4, 0.42, 1);
      edges.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip.map((p) => new THREE.Vector3(p[0], p[1], p[2])), true), 72, 0.017, 6, true), edge);
      air.add(extrudeZ(THREE, [[2.95, 2], [1.9, 2], [1.9, 1.2], [2.2, 1.2]], -0.012, 0.012, 0.004), skin, 0, 0, s * 0.5);
      // Gills that bleed the boundary layer, raked with the mouth.
      for (let i = 0; i < 6; i++) {
        air.add(B(0.045, 0.3, 0.012), black, 0.62 - i * 0.13, 1.66, s * 1.121, 0, 0, -0.42);
        air.add(B(0.012, 0.3, 0.02), edge, 0.655 - i * 0.13, 1.66, s * 1.123, 0, 0, -0.42);
      }
      // Fairing the canard turns on.
      air.add(new THREE.SphereGeometry(1, 16, 10), skin, 1.8, 1.98, s * 0.98, 0, 0, 0, 1.0, 0.1, 0.12);

      // ---- cranked delta ----
      const st = (z, cut) => { const le = cmLE(z), ch = le - CM.te; return foil(le, ch, cmT(z), CM.wingY, s * z, 'z', 10, 0, cut ? (le - CM.hinge) / ch : 1); };
      air.add(loft(THREE, [st(0.7, 0), st(1.04, 0), st(1.04, 1), st(CM.crank, 1), st(3.74, 1), st(3.74, 0), st(4.3, 0)], { caps: true }), wingM);
      // Bare metal wrapped round the leading edge, with a dogtooth at the crank.
      const strip = (z, d) => { const le = cmLE(z) + d, ch = le - CM.te; return foil(le, ch, cmT(z) * 1.07, CM.wingY, s * z, 'z', 5, 0, 0.13 / ch); };
      edges.add(loft(THREE, [strip(1.1, 0.012), strip(CM.crank - 0.02, 0.012)], { caps: true }), edge);
      edges.add(loft(THREE, [strip(CM.crank, 0.09), strip(4.3, 0.012)], { caps: true }), edge);
      // Tip rail, static wicks, navigation light.
      air.add(B(2.1, 0.07, 0.06), wingM, -2.6, CM.wingY, s * 4.33);
      air.add(B(1.9, 0.03, 0.035), dark, -2.6, CM.wingY - 0.035, s * 4.36);
      air.add(B(0.08, 0.03, 0.03), L.light(s < 0 ? 0xff2020 : 0x20ff40), -2.2, CM.wingY + 0.02, s * 4.25);
      for (const z of [3.8, 4.0, 4.2]) air.rod([CM.te, CM.wingY, s * z], [CM.te - 0.17, CM.wingY, s * z], 0.004, dark, 5);
      // Pylons.
      for (const [z, len, bomb] of [[1.75, 1.7, true], [2.75, 1.5, false]]) {
        const le = cmLE(z) - 0.15, y0 = CM.wingY - 0.05, y1 = CM.wingY - (bomb ? 0.34 : 0.3), mx = le - len / 2;
        air.add(loft(THREE, [foil(le, len, 0.09, y0, s * z, 'y', 6), foil(le - 0.05, len - 0.1, 0.09, y1, s * z, 'y', 6)], { caps: true }), wingM);
        if (!bomb) air.add(B(1.3, 0.04, 0.05), dark, mx, y1 - 0.02, s * z);
        else for (const dx of [-0.35, 0.35]) for (const o of [-0.09, 0.09]) air.rod([mx + dx, y1, s * z], [mx + dx * 0.9, y1 - 0.08, s * z + o], 0.012, dark);
      }
      // Insignia over and under, a pair of ivory bars across the outer wing, NO STEP by the root.
      const rz = 3.1, ch = cmLE(rz) - CM.te, rx = cmLE(rz) - ch * 0.42, ry = foilT(cmT(rz), ch, 0.42) + 0.007;
      const rm = L.decal('roundel' + team, decalRoundel(team, false));
      air.decal(rm, 0.74, 0.74, rx, CM.wingY + ry, s * rz, 'y');
      air.decal(rm, 0.74, 0.74, rx, CM.wingY - ry, s * rz, '-y');
      const band = (z, w, up) => {
        const row = (zz) => { const le = cmLE(zz), c = le - CM.te, u1 = (le - CM.hinge) / c - 0.01, pts = []; for (let i = 0; i <= 8; i++) { const u = lerp(0.14 / c, u1, i / 8); pts.push([le - u * c, CM.wingY + up * (foilT(cmT(zz), c, u) + 0.004), s * zz]); } return pts; };
        return loft(THREE, [row(z), row(z + w)], { open: true });
      };
      for (const up of [-1, 1]) { air.add(band(3.56, 0.1, up), ivory); air.add(band(3.7, 0.035, up), ivory); }
      const nx = -0.4, nz = 1.6, nc = cmLE(nz) - CM.te, ny = foilT(cmT(nz), nc, (cmLE(nz) - nx) / nc) + 0.007;
      air.decal(L.decal('comet-nostep', decalText('NO STEP', 'rgba(239,230,210,.85)', 256, 48, { bridges: false, wear: 40, size: 0.7 })), 0.6, 0.11, nx, CM.wingY + ny, s * nz, 'y', s < 0 ? Math.PI / 2 : -Math.PI / 2);
      // Rescue arrow, ejection warning, formation strip.
      air.decal(L.decal('rescue', decalRescue()), 0.5, 0.125, 4.0, 1.99, s * 0.515, s > 0 ? 'z' : '-z');
      air.decal(L.decal('warn', decalWarning()), 0.16, 0.16, 3.5, 2.0, s * 0.555, s > 0 ? 'z' : '-z');
      air.add(B(0.5, 0.045, 0.012), L.light(0x6a8a50), -0.9, 1.72, s * 1.092);
      // Ventral strakes under the engine.
      air.add(extrudeZ(THREE, [[-3.9, 0], [-5.7, 0], [-5.8, -0.4], [-5.2, -0.44]], -0.02, 0.02, 0.008), wingM, 0, 1.31, s * 0.42, -s * 0.4, 0, 0);
    }
    // Cannon port on the left shoulder and its gas vents; infrared ball ahead of the windscreen; aerials, spine vents.
    air.add(B(0.4, 0.06, 0.08), black, 2.4, 2.02, -0.6, 0, 0.1, 0);
    for (let i = 0; i < 4; i++) air.add(B(0.1, 0.012, 0.03), black, 1.96 - i * 0.14, 2.18, -0.52, -0.7, 0, 0);
    const irY = CM.cy + curve(CMF, 5.05)[4] + curve(CMF, 5.05)[0];
    air.add(new THREE.CylinderGeometry(0.1, 0.12, 0.08, 16), dark, 5.05, irY, 0.1);
    air.add(new THREE.SphereGeometry(0.085, 16, 12), L.lens(0x5a1810), 5.05, irY + 0.06, 0.1);
    air.add(B(0.18, 0.14, 0.018), dark, 5.0, 1.24, 0, 0, 0, 0.4);
    air.add(B(0.2, 0.16, 0.018), dark, -3.5, 2.42, 0, 0, 0, -0.4);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) air.add(B(0.14, 0.012, 0.05), black, -3.9 - i * 0.2, 2.385, s * 0.2);
    jetCockpit(kit, air, frame, dark);
    // Windscreen and its arch; behind the canopy the spine fairs away in paint.
    const CN = 22;
    const tube = (pts, r, seg) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), seg || 20, r, 5, false);
    air.add(loft(THREE, [4.75, 4.6, 4.4, 4.2, 4.0].map((x) => cmRing(x, CN)), { open: true }), glass);
    air.add(tube(cmRing(4.0, 12, 1.02), 0.022), frame);
    air.add(loft(THREE, [1.92, 1.6, 1.3, 1, 0.65, 0.3, -0.05, -0.4, -0.75, -1.1].map((x) => cmRing(x, CN)), { open: true, tile: 6 }), skin);
    bake(air, root, dirt);
    bake(hotEnd, root, heat);

    // ---- canopy, hinged at the back ----
    const cx0 = 1.9, cy0 = CM.cy + curve(CMF, cx0)[4] + curve(CMF, cx0)[0] - 0.05;
    const canopy = group(THREE, 'canopy', cx0, cy0, 0); root.add(canopy);
    const cp = new Part(kit), off = (pts) => pts.map((p) => [p[0] - cx0, p[1] - cy0, p[2]]);
    const cX = [3.99, 3.6, 3.2, 2.8, 2.4, 2.15, 1.92];
    cp.add(loft(THREE, cX.map((x) => off(cmRing(x, CN, 1.01))), { open: true }), glass);
    cp.add(tube(off(cmRing(3.97, 12, 1.035)), 0.016), frame); cp.add(tube(off(cmRing(1.95, 12, 1.03)), 0.02), frame);
    for (const i of [0, 1]) cp.add(tube(off(cX.map((x) => cmRing(x, 2, 1.02)[i])), 0.016), frame);
    bake(cp, canopy, null, [cx0, cy0, 0]);
    jetPilot(kit, root, L.flat(hexNum(T.main), 0.5, 0.1), dark);

    // ---- control surfaces: elevons, all-moving canards, twin fins with a rudder each ----
    for (const [s, side] of [[-1, 'L'], [1, 'R']]) {
      for (const [name, z0, z1] of [['flap', 1.08, 2.36], ['ail', 2.42, 3.72]]) {
        const g = group(THREE, name + side, CM.hinge, CM.wingY, 0); root.add(g);
        const c = new Part(kit);
        const st = (z) => { const le = cmLE(z), ch = le - CM.te; return foil(le - CM.hinge, ch, cmT(z), 0, s * z, 'z', 6, (le - CM.hinge) / ch, 1); };
        c.add(loft(THREE, [st(z0), st(z1)], { caps: true }), wingM);
        for (const k of [0.2, 0.8]) c.add(B(0.3, 0.05, 0.05), wingM, 0.02, -0.05, s * lerp(z0, z1, k));
        bake(c, g, dirt, [CM.hinge, CM.wingY, 0]);
      }
      const cg = group(THREE, 'tail' + side, 1.8, 2.03, s * 1.06); root.add(cg);
      const c = new Part(kit), ce = (z) => lerp(0.95, -0.5, z / 1.5), cc = (z) => lerp(1.6, 0.5, z / 1.5);
      const cst = (z) => foil(ce(z), cc(z), 0.042, z * 0.16, s * z, 'z', 8);
      c.add(loft(THREE, [cst(-0.04), cst(0.7), cst(1.5)], { caps: true }), wingM);
      const cl = (z) => foil(ce(z) + 0.01, cc(z), 0.047, z * 0.16, s * z, 'z', 5, 0, 0.09 / cc(z));
      c.add(loft(THREE, [cl(0), cl(1.5)], { caps: true }), edge);
      bake(c, cg, dirt, [1.8, 2.03, s * 1.06]);

      const fin = group(THREE, 'fin' + side, 0, CM.finY, s * CM.finZ); fin.rotation.x = s * CM.cant; root.add(fin);
      const F = new Part(kit);
      const fst = (y, cut) => { const le = cmFinLE(y), ch = le - cmFinTE(y); return foil(le, ch, 0.042, y, 0, 'y', 10, 0, cut ? (le - CM.finHinge) / ch : 1); };
      F.add(loft(THREE, [fst(0, 0), fst(CM.rud0, 0), fst(CM.rud0, 1), fst(CM.rud1, 1), fst(CM.rud1, 0), fst(CM.finH, 0)], { caps: true }), wingM);
      const fl = (y) => { const le = cmFinLE(y) + 0.01, ch = le - cmFinTE(y); return foil(le, ch, 0.046, y, 0, 'y', 5, 0, 0.1 / ch); };
      F.add(loft(THREE, [fl(0.15), fl(CM.finH)], { caps: true }), edge);
      F.add(cylX(THREE, 0.05, 0.022, 1.15, 10), radome, -5.95, CM.finH, 0);
      F.add(B(0.05, 0.03, 0.03), L.light(0xffffff), -6.55, CM.finH, 0);
      // The badge outside and in, the serial under it, the side's band at the tip.
      const hAt = (y, u) => foilT(0.042, cmFinLE(y) - cmFinTE(y), u) + 0.006, xAt = (y, u) => cmFinLE(y) - u * (cmFinLE(y) - cmFinTE(y));
      for (const o of [-1, 1]) {
        const face = o > 0 ? 'z' : '-z';
        F.decal(L.decal('comet-badge' + (o > 0 ? '' : 'f'), decalComet(o < 0)), 1.1, 0.55, -5.1, 1.2, o * hAt(1.2, 0.4), face);
        F.decal(L.decal('comet-serial' + team, decalText(team ? 'RC-2' : 'RC-1', '#efe6d2', 256, 96, { bridges: false, wear: 80 })), 0.56, 0.21, -4.95, 0.68, o * hAt(0.68, 0.4), face);
        F.decal(L.decal('jband' + team, decalBand(team, 256, 64)), (cmFinLE(2.2) - cmFinTE(2.2)) * 0.6, 0.17, xAt(2.2, 0.55), 2.2, o * hAt(2.2, 0.35), face);
      }
      bake(F, fin, (x, y, z, out) => { const k = 1 - sstep(0.7, 0, y) * 0.22; out[0] = k; out[1] = k * 0.97; out[2] = k * 0.95; });
      const rud = group(THREE, 'rudder' + side, CM.finHinge, CM.rud0, 0); fin.add(rud);
      const rp = new Part(kit);
      const rst = (y) => { const le = cmFinLE(y), ch = le - cmFinTE(y); return foil(le - CM.finHinge, ch, 0.042, y - CM.rud0, 0, 'y', 6, (le - CM.finHinge) / ch, 1); };
      rp.add(loft(THREE, [rst(CM.rud0 + 0.02), rst(CM.rud1 - 0.02)], { caps: true }), wingM);
      bake(rp, rud, null, [CM.finHinge, CM.rud0, 0]);
    }
    // Dorsal speed brake.
    const abx = -1.35, f0 = curve(CMF, abx), aby = CM.cy + f0[4] + f0[0];
    const ab = group(THREE, 'airbrake', abx, aby, 0); root.add(ab);
    const abp = new Part(kit);
    const abRing = (x) => {
      const f = curve(CMF, x), e = 2 / f[3], pts = [];
      for (let i = 0; i <= 8; i++) { const a = lerp(0.36, Math.PI - 0.36, i / 8), c = Math.cos(a); pts.push([x - abx, CM.cy + f[4] + (f[0] + 0.022) * Math.pow(Math.sin(a), e) - aby, f[2] * 0.98 * Math.sign(c) * Math.pow(Math.abs(c), e)]); }
      for (let i = 8; i >= 0; i--) { const q = pts[i]; pts.push([q[0], q[1] - 0.03, q[2] * 0.97]); }
      return pts;
    };
    abp.add(loft(THREE, [abRing(abx), abRing(-2.1), abRing(-2.9)], { caps: true, flat: true, tile: 6 }), skin);
    abp.add(B(0.6, 0.25, 0.03), dark, -0.7, -0.12, 0);
    bake(abp, ab, dirt, [abx, aby, 0]);
    // The leading edges on their own, so the Thunderclap can heat them.
    bake(edges, root, null)[0].name = 'hot';

    jetNozzle(kit, root, nozzleM, black, dark, CM.q);
    jetGear(kit, root, { camo: wingM, dark, black, dirt });
    // ---- stores ----
    const mx = cmLE(2.75) - 0.15 - 0.75, bx = cmLE(1.75) - 0.15 - 0.85;
    jetStores(kit, root, team, [[mx, CM.wingY - 0.4, -2.75], [mx, CM.wingY - 0.4, 2.75], [-2.3, CM.wingY - 0.02, -4.43], [-2.3, CM.wingY - 0.02, 4.43]], [[bx, CM.wingY - 0.495, -1.75], [bx, CM.wingY - 0.495, 1.75]]);
    jetBurner(kit, root, CM.q, [-4.9, 2.42, 0]);

    // ---- anchors ----
    root.add(group(THREE, 'gun', 2.62, 2.03, -0.6));
    const noz = group(THREE, 'nozzle', JT.nozzleX - 0.55, JT.cy + 0.04, 0); noz.rotation.y = Math.PI; root.add(noz);
    root.add(group(THREE, 'cockpit', 3.06, 2.66, 0));
    root.add(group(THREE, 'tipL', -3.0, CM.wingY, -4.45), group(THREE, 'tipR', -3.0, CM.wingY, 4.45));
    root.add(group(THREE, 'chase', -18, 5, 0));
    return root;
  }

  function jet(kit, team, livery) {
    team = team ? 1 : 0;
    const inst = instance(template(kit, 'jet' + team + (livery || ''), () => (livery === 'comet' ? cometTemplate(kit, team) : jetTemplate(kit, team, livery))));
    const N = inst.named, root = inst.root;
    const burner = N.burner;
    ownMaterial(burner);
    const heat = N.heat; heat.material = heat.material.clone();
    // The Red Comet's own: canards for a tail (they work the other way round), two rudders, edges that glow in the burst.
    const canard = livery === 'comet', rudders = canard ? [N.rudderL, N.rudderR] : [N.rudder], hot = N.hot ? N.hot.material : null;
    const pl = { cones: burner.children.filter((c) => c.isMesh && c.name !== 'diamond'), sprite: burner.children.find((c) => c.isSprite) };
    const diamonds = burner.children.filter((c) => c.name === 'diamond');
    const petals = []; root.traverse((o) => { if (o.isMesh && o.morphTargetInfluences && /^petals/.test(o.name)) petals.push(o); });
    const pylons = [0, 1, 2, 3].map((i) => N['pylon' + i]), bays = [0, 1].map((i) => N['bay' + i]);
    // Stores are clones of the munition templates: their soot materials belong to this jet already.
    const anchors = { gun: N.gun, nozzle: N.nozzle, cockpit: N.cockpit, pylons, bombBay: bays, tipL: N.tipL, tipR: N.tipR, chase: N.chase };
    const st = { nw: 0, mw: 0, seed: Math.random() * 100 };
    const M = JT;
    function update(state, dt) {
      state = state || {};
      dt = Math.min(dt || 0, 0.1);
      const dead = !!state.dead, t = state.time || 0;
      applySoot(inst, state.dmg, dead);
      // Gear: doors open first, struts swing through the second part of the travel.
      const g = clamp(state.gear === undefined ? 0 : state.gear, 0, 1);
      const door = clamp(g * 4, 0, 1) * (g > 0.999 ? 1 : 1), fold = 1 - sstep(0.15, 1, g);
      N.noseGear.rotation.z = -fold * Math.PI * 0.5;
      N.ndoorL.rotation.x = door * 1.45; N.ndoorR.rotation.x = -door * 1.45;
      N.nwell.visible = g > 0.01; N.mwellL.visible = g > 0.01; N.mwellR.visible = g > 0.01;
      N.noseGear.visible = g > 0.01; N.mainL.visible = g > 0.01; N.mainR.visible = g > 0.01;
      for (const [s, side] of [[-1, 'L'], [1, 'R']]) {
        const mg = N['main' + side], tilt = M.mainTilt * (1 - fold);
        mg.rotation.set(-s * tilt, 0, fold * Math.PI * 0.5);
        N['mainTilt' + side].rotation.x = s * tilt;
        N['mdoor' + side].rotation.x = s * door * 1.5;
      }
      const wv = state.wheel || 0;
      st.nw -= (wv * dt) / M.noseR; st.mw -= (wv * dt) / M.mainR;
      N.nwheel.rotation.z = st.nw; N.mwheelL.rotation.z = st.mw; N.mwheelR.rotation.z = st.mw;
      // Flight controls.
      const ail = clamp(state.aileron || 0, -1, 1), elev = clamp(state.elevator || 0, -1, 1), rud = clamp(state.rudder || 0, -1, 1), flaps = clamp(state.flaps || 0, 0, 1);
      N.ailL.rotation.z = ail * 0.38; N.ailR.rotation.z = -ail * 0.38;
      N.flapL.rotation.z = flaps * 0.6 + ail * 0.12; N.flapR.rotation.z = flaps * 0.6 - ail * 0.12;
      if (canard) {
        N.tailL.rotation.z = (elev + ail * 0.35) * 0.38; N.tailR.rotation.z = (elev - ail * 0.35) * 0.38;
        // With no tailplane the whole trailing edge helps to pitch it.
        for (const c of [N.flapL, N.flapR, N.ailL, N.ailR]) c.rotation.z -= elev * 0.22;
      } else { N.tailL.rotation.z = -(elev - ail * 0.35) * 0.3; N.tailR.rotation.z = -(elev + ail * 0.35) * 0.3; }
      for (const r of rudders) r.rotation.y = -rud * 0.42;
      N.airbrake.rotation.z = -clamp(state.airbrake || 0, 0, 1) * 0.95;
      N.canopy.rotation.z = clamp(state.canopy || 0, 0, 1) * 0.8;
      N.canopy.visible = !dead;
      N.pilot.visible = !!state.pilot && !dead;
      // Stores.
      const nm = clamp(state.missiles === undefined ? 0 : state.missiles, 0, 4) | 0, nb = clamp(state.bombs === undefined ? 0 : state.bombs, 0, 2) | 0;
      for (let i = 0; i < 4; i++) pylons[i].visible = i >= 4 - nm;
      for (let i = 0; i < 2; i++) bays[i].visible = i >= 2 - nb;
      // Engine: petals open with throttle and wide in reheat; flame and diamonds flicker.
      const thr = dead ? 0 : clamp(state.throttle || 0, 0, 1), ab = dead ? 0 : clamp(state.burner || 0, 0, 1);
      const open = clamp(thr * 0.25 + ab * 0.75, 0, 1);
      for (const p of petals) p.morphTargetInfluences[0] = open;
      const boom = dead ? 0 : clamp(state.boom || 0, 0, 1);
      if (canard) {
        // In the burst the flame runs out to twice its length, and the leading edges go a dull red.
        burner.scale.set(1 + boom * 1.1, 1 + boom * 0.22, 1 + boom * 0.22);
        hot.emissive.setRGB(boom * boom * 1.3, boom * boom * 0.2, boom * boom * 0.04);
      }
      drivePlume(pl, Math.max(ab, boom), t, st.seed);
      for (const d of diamonds) {
        d.visible = ab > 0.05;
        if (d.visible) { const k = d.userData.k; d.material.opacity = ab * (0.75 + Math.sin(t * 90 + k * 1.7 + st.seed) * 0.2) * (1 - k * 0.14); d.scale.setScalar(0.85 + 0.15 * ab + Math.sin(t * 50 + k) * 0.04); }
      }
      heat.visible = !dead && (thr > 0.3 || ab > 0);
      heat.material.opacity = clamp((thr - 0.3) * 0.9 + ab, 0, 1);
      // Strobes: double flash every 1.2 s; nav lights steady.
      const ph = (t + st.seed) % 1.2;
      N.strobe.visible = !dead && (ph < 0.05 || (ph > 0.14 && ph < 0.19));
    }
    update({ gear: 1, missiles: 4, bombs: 2 }, 0);
    return { root, anchors, update };
  }

  // ======================================================================
  // MUNITIONS: air-to-air missile, low-drag bomb, ballistic missile, flare. Length along +X, origin at the body centre.
  // ======================================================================

  // Thin fin from a side outline [x, r] (r measured out from the axis), extruded to a thickness, cloned round the body.
  function finGeo(THREE, pts, thick) {
    const g = extrudeZ(THREE, pts, -thick / 2, thick / 2, Math.min(thick * 0.3, 0.01));
    return g;
  }
  function finRing(part, geo, mat, x, count, phase) {
    for (let i = 0; i < count; i++) part.add(geo, mat, x, 0, 0, (phase || 0) + (i / count) * TAU, 0, 0);
  }
  // Exhaust: layered additive cones pointing -X from the origin, plus a glow sprite. Returns parts to flicker.
  function plume(kit, parent, r0, len, kinds) {
    const THREE = kit.THREE, L = lib(kit);
    const cones = [];
    for (const k of kinds) {
      const tex = L.tex('vm-flame-' + k.tex, 32, 128, paintFlame(k.tex));
      const g = new THREE.CylinderGeometry(r0 * k.tip, r0 * k.base, 1, 18, 1, true);
      g.translate(0, 0.5, 0); g.rotateZ(Math.PI / 2);
      const m = new THREE.Mesh(g, L.additive('flame-' + k.tex + k.col, tex, k.col, k.op));
      m.scale.set(len * k.len, 1, 1);
      m.userData.len = len * k.len; m.userData.op = k.op; m.renderOrder = 10;
      m.frustumCulled = false;
      parent.add(m); cones.push(m);
    }
    const glowTex = L.tex('vm-glow-ffa040', 64, 64, paintGlow('#ffa040'));
    const sp = new THREE.Sprite(L.basic('sprite-glow-ffa040', { map: glowTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sp.scale.setScalar(r0 * 6); sp.position.x = -r0 * 0.6; sp.renderOrder = 11; sp.userData.size = r0 * 6;
    parent.add(sp);
    return { cones, sprite: sp };
  }
  // Drive a plume: k 0..1 intensity, t time; materials must be per-instance.
  function drivePlume(p, k, t, seed) {
    const on = k > 0.01;
    for (let i = 0; i < p.cones.length; i++) {
      const c = p.cones[i];
      c.visible = on;
      if (!on) continue;
      const f = 1 + Math.sin(t * (47 + i * 13) + seed) * 0.05 + Math.sin(t * (83 + i * 7) + seed * 2.1) * 0.04;
      c.scale.x = c.userData.len * (0.35 + 0.65 * k) * f;
      const w = 0.9 + 0.1 * k + Math.sin(t * 61 + i + seed) * 0.03;
      c.scale.y = c.scale.z = w;
      c.material.opacity = c.userData.op * Math.min(1, k * 1.3);
    }
    p.sprite.visible = on;
    if (on) { p.sprite.material.opacity = Math.min(1, k) * (0.8 + Math.sin(t * 71 + seed) * 0.2); p.sprite.scale.setScalar(p.sprite.userData.size * (0.6 + 0.4 * k)); }
  }

  // A label bent round a body along X: centred at x, wid along it and hi round it, at angle up from the side (0 the
  // side itself, PI / 2 the top); s is the side it is read from. R may differ at the two ends (a cone).
  function wrapped(part, mat, R, x, wid, hi, s, up) {
    const THREE = part.kit.THREE, nx = 6, na = 8, pos = [], uv = [], idx = [];
    const R0 = Array.isArray(R) ? R[0] : R, R1 = Array.isArray(R) ? R[1] : R;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= na; j++) {
      const u = i / nx, v = j / na, r = lerp(R0, R1, u), a = (up || 0) + (v - 0.5) * (hi / Math.max(R0, R1));
      pos.push(x + (u - 0.5) * wid, Math.sin(a) * r, s * Math.cos(a) * r);
      uv.push(s > 0 ? u : 1 - u, v);
      if (i < nx && j < na) { const q = i * (na + 1) + j, w = q + na + 1; if (s > 0) idx.push(q, w, q + 1, w, w + 1, q + 1); else idx.push(q, q + 1, w, w, q + 1, w + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return part.add(g, mat, 0, 0, 0, 0, 0, 0, 1, 1, 1, { keepUV: true });
  }
  // A thin ring round a body at x.
  const hoop = (part, mat, R, x, w, seg) => part.add(cylX(part.kit.THREE, R, R, w, seg || 24, true), mat, x, 0, 0);
  // A ring of screws round a body.
  function screws(part, mat, R, x, n, size, phase) {
    const g = new part.kit.THREE.CylinderGeometry(size, size, size * 0.6, 6);
    for (let i = 0; i < n; i++) { const a = (phase || 0) + (i / n) * TAU; part.add(g, mat, x, Math.cos(a) * R, Math.sin(a) * R, a, 0, 0); }
  }
  // A wing with a real section: thick at the root, thin at the tip, sharp in front and behind. root and tip: [front x, back
  // x, r, thickness], standing up along +y.
  function bladeGeo(THREE, root, tip) {
    const ring = ([f, b, r, t]) => [[f, r, 0], [lerp(f, b, 0.22), r, t / 2], [lerp(f, b, 0.72), r, t / 2], [b, r, t * 0.12], [b, r, -t * 0.12], [lerp(f, b, 0.72), r, -t / 2], [lerp(f, b, 0.22), r, -t / 2]];
    return loft(THREE, [ring(root), ring(tip)], { caps: 'end', flat: true });
  }

  // Air-to-air: a heat seeker. A glass eye in a steel collar, the dark steering section with its cranked canards, the
  // ring of little windows that feels when it is near enough, the live section, and a motor with clipped wings whose
  // outer corners carry the toothed gyro wheels.
  const AAM_LEN = 2.9, AAM_R = 0.072;
  function aamTemplate(kit, team) {
    const THREE = kit.THREE, L = lib(kit), T = teamOf(team);
    const root = group(THREE, 'aam');
    const body = L.missileSkin('#c3c8c6'), grey = L.missileSkin('#6d7477'), steel = L.metal('#a4a6a4', 0.3, 0.85), dark = L.metal('#3a3c3e', 0.5, 0.6);
    const yellow = L.flat(0xd8b02a, 0.6, 0.1), brown = L.flat(0x7a5a36, 0.7, 0.05), teamC = L.flat(hexNum(T.main), 0.55, 0.1), black = L.flat(0x0c0c0d, 0.9);
    const p = new Part(kit);
    const h = AAM_LEN / 2, r = AAM_R, B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    // Motor tube, live section and window ring, each a hair apart so the joints show.
    p.add(latheX(THREE, [[-h, r * 0.62], [-h, r * 0.94], [-h + 0.015, r], [0.02, r], [0.022, r * 0.95], [0.034, r * 0.95], [0.036, r], [0.52, r], [0.522, r * 0.95], [0.534, r * 0.95], [0.536, r], [0.66, r]], 24), body);
    // Steering section: dark, drawn in towards the seeker.
    p.add(latheX(THREE, [[0.66, r], [0.664, r * 0.94], [0.676, r * 0.94], [0.68, r], [1.02, r], [1.14, r * 0.93], [1.26, r * 0.8], [1.3, r * 0.76]], 24), grey);
    p.add(latheX(THREE, [[1.3, r * 0.76], [1.302, r * 0.82], [1.335, r * 0.8], [1.34, r * 0.7]], 24), steel);
    const eye = new THREE.SphereGeometry(r * 0.7, 20, 10, 0, TAU, 0, Math.PI / 2); eye.rotateZ(-Math.PI / 2); eye.scale(1.25, 1, 1);
    p.add(eye, L.lens(0x5a1c12), 1.338, 0, 0);
    // The windows of the proximity fuse, in pairs round the body, and the plug that feeds it on the rail.
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; p.add(B(0.05, 0.006, 0.026), black, 0.6, Math.cos(a) * r, Math.sin(a) * r, a, 0, 0); }
    p.add(B(0.09, 0.022, 0.03), dark, 0.78, r + 0.006, 0);
    // Cranked canards on their hubs.
    const can = extrudeZ(THREE, [[0.07, 0], [-0.075, 0], [-0.075, 0.075], [-0.052, 0.14], [-0.012, 0.14], [0.012, 0.062]], -0.004, 0.004, 0.002);
    const hub = new THREE.CylinderGeometry(0.026, 0.03, 0.02, 12);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i / 4) * TAU, m = new THREE.Matrix4().makeRotationX(a);
      p.addM(can, steel, m.clone().multiply(new THREE.Matrix4().makeTranslation(0.93, r + 0.004, 0)).multiply(new THREE.Matrix4().makeRotationY(i % 2 ? 0.09 : -0.06)));
      p.addM(hub, dark, m.clone().multiply(new THREE.Matrix4().makeTranslation(0.93, r + 0.004, 0)));
    }
    // Wings: clipped, with the gyro wheel let into the outer back corner of each.
    const wing = bladeGeo(THREE, [-0.93, -1.4, r * 0.8, 0.014], [-1.2, -1.4, r + 0.23, 0.006]);
    const wheel = gearGeo(THREE, 14, 0.026, 0.032, 0.014, 0);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Matrix4().makeRotationX(Math.PI / 4 + (i / 4) * TAU);
      p.addM(wing, body, m);
      p.addM(B(0.4, 0.018, 0.024), body, m.clone().multiply(new THREE.Matrix4().makeTranslation(-1.18, r + 0.004, 0)));
      p.addM(B(0.085, 0.085, 0.018), dark, m.clone().multiply(new THREE.Matrix4().makeTranslation(-1.362, r + 0.192, 0)));
      p.addM(wheel, steel, m.clone().multiply(new THREE.Matrix4().makeTranslation(-1.385, r + 0.205, 0)));
    }
    // Rail hangers, screws, bands: yellow for what goes off, brown for what burns, and whose it is.
    for (const x of [0.4, -0.15, -0.85]) { p.add(B(0.1, 0.02, 0.05), dark, x, r + 0.006, 0); p.add(B(0.1, 0.012, 0.075), dark, x, r + 0.02, 0); }
    screws(p, dark, r, 0.05, 6, 0.006, 0.3); screws(p, dark, r, 0.69, 6, 0.006, 0.3); screws(p, dark, r * 0.99, 1.04, 6, 0.006, 0.5);
    hoop(p, yellow, r + 0.0015, 0.46, 0.05); hoop(p, brown, r + 0.0015, -0.06, 0.05); hoop(p, teamC, r + 0.0015, -0.8, 0.035); hoop(p, teamC, r + 0.0015, -0.86, 0.012);
    const text = L.decal('aamtext', decalText('GUIDED MISSILE  AIR LAUNCHED', '#2c3032', 512, 40, { wear: 60, bridges: false }));
    const care = L.decal('aamcare', decalText('NO STEP', '#a8321e', 128, 40, { wear: 30, bridges: false }));
    for (const s of [-1, 1]) { wrapped(p, text, r + 0.002, -0.4, 0.6, 0.05, s, 0.15); wrapped(p, care, r + 0.002, 0.25, 0.14, 0.04, s, 0.15); }
    // The bore, seen from behind: a throat, not a lid.
    p.add(latheX(THREE, [[-h + 0.12, 0], [-h + 0.1, r * 0.25], [-h, r * 0.62]], 18), black);
    p.add(new THREE.TorusGeometry(r * 0.62, 0.005, 6, 20), dark, -h, 0, 0, 0, Math.PI / 2, 0);
    bake(p, root, null);
    const noz = group(THREE, 'nozzle', -h - 0.01, 0, 0); noz.rotation.y = Math.PI; root.add(noz);
    const fl = group(THREE, 'flame', -h, 0, 0); root.add(fl);
    plume(kit, fl, r * 0.75, 2.4, [{ tex: 'core', tip: 0.25, base: 1, len: 0.3, col: 0xffffff, op: 1 }, { tex: 'mid', tip: 0.6, base: 1.4, len: 1, col: 0xffd0a0, op: 0.7 }]);
    return root;
  }
  function aam(kit, team) {
    team = team ? 1 : 0;
    const inst = instance(template(kit, 'aam' + team, () => aamTemplate(kit, team)));
    const fl = inst.named.flame;
    ownMaterial(fl);
    const pl = { cones: fl.children.filter((c) => c.isMesh), sprite: fl.children.find((c) => c.isSprite) };
    const seed = Math.random() * 100;
    drivePlume(pl, 0, 0, seed);
    return {
      root: inst.root, anchors: { nozzle: inst.named.nozzle },
      update(state, dt) { state = state || {}; drivePlume(pl, clamp(state.burn || 0, 0, 1), state.time || 0, seed); },
    };
  }

  // Bomb casing: thick old paint over a rough coat, dribbled, dusty and rubbed bare where the loading straps ran.
  function paintBomb(g, r, n) {
    const f = normalise(noise(n, 26, r, 3)), q = normalise(noise(n, 5, r, 4)), img = g.createImageData(n, n), d = img.data;
    for (let i = 0; i < n * n; i++) { const k = 0.8 + 0.24 * f[i] + 0.14 * (q[i] - 0.5); d[i * 4] = 88 * k; d[i * 4 + 1] = 92 * k; d[i * 4 + 2] = 58 * k; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < 26; i++) streak(g, r, n, r() * n, r() * n, 14 + r() * 50, 1 + r() * 3, [54, 50, 34], 0.16);
    for (let i = 0; i < 12; i++) chip(g, r, n, r() * n, r() * n, 2 + r() * 5, [116, 112, 100], [60, 62, 40]);
    scratches(g, r, n, [142, 142, 118], 34, 12, 0.3);
  }
  // What the ground crew chalked on it, in a hurry and with a blunt piece.
  function chalk(text) {
    return painted('chalk:' + text, 512, 128, (g, r, w, h) => {
      g.clearRect(0, 0, w, h);
      g.font = `italic 700 ${h * 0.62}px 'Segoe Print','Bradley Hand','Chalkboard SE','Comic Sans MS',cursive`;
      g.textBaseline = 'middle'; g.fillStyle = 'rgba(238,236,224,.92)';
      let x = 0; const full = g.measureText(text).width, k = Math.min(1, (w - 40) / full);
      for (const c of text) { g.save(); g.translate(20 + x * k, h * 0.5 + (r() - 0.5) * h * 0.12); g.rotate((r() - 0.5) * 0.14); g.scale(k, 1); g.fillText(c, 0, 0); g.restore(); x += g.measureText(c).width; }
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.8})`; g.fillRect(r() * w, r() * h, 1 + r() * 2.4, 1 + r() * 1.4); }
      g.globalCompositeOperation = 'source-over';
    });
  }

  // A general purpose bomb: a heavy cast body drawn out to a nose fuse with its little arming propeller, two lugs with the
  // arming wire strung between them, and a cone behind with four stiffened fins.
  const BOMB_R = 0.2;
  function bombTemplate(kit, team) {
    const THREE = kit.THREE, L = lib(kit), T = teamOf(team), R = BOMB_R;
    const root = group(THREE, 'bomb');
    const olive = L.std('bombskin', { map: L.tex('vm-bomb', 256, 256, paintBomb), roughness: 0.86, metalness: 0.08 }, true, 0.9), tail = L.metal('#4c5138', 0.7, 0.3);
    const dark = L.metal('#35362f', 0.6, 0.55), yellow = L.flat(0xd2a522, 0.7, 0.05), steel = L.metal('#a8a9a4', 0.32, 0.85), brass = L.metal('#b08c46', 0.35, 0.85), black = L.flat(0x101010, 0.9);
    const teamC = L.flat(hexNum(T.main), 0.6, 0.05), B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    const p = new Part(kit);
    // Body: fullest a third back from the nose. The profile is the cast one, so it is a curve all the way.
    const prof = [], X0 = -0.72, X1 = 1.12;
    const girth = (x) => { const u = (x - X0) / (X1 - X0); return R * (u < 0.55 ? 0.66 + 0.34 * Math.sin((u / 0.55) * Math.PI / 2) : Math.pow(1 - Math.pow((u - 0.55) / 0.45, 2.2) * 0.86, 0.8)); };
    for (let i = 0; i <= 30; i++) { const x = lerp(X0, X1, i / 30); prof.push([x, girth(x)]); }
    p.add(latheX(THREE, prof, 36), olive);
    // Weld bead and the plugged filling hole.
    p.add(new THREE.TorusGeometry(girth(-0.3) + 0.001, 0.006, 6, 36), olive, -0.3, 0, 0, 0, Math.PI / 2, 0);
    p.add(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 14), dark, 0.0, R - 0.002, 0);
    // Nose: steel collar, the fuse stepped down in brass, and the arming propeller on its spindle.
    const nr = girth(X1);
    p.add(latheX(THREE, [[X1 - 0.05, nr * 1.12], [X1 - 0.03, nr * 1.2], [X1 + 0.02, nr * 1.2], [X1 + 0.03, nr * 0.95], [X1 + 0.1, nr * 0.86], [X1 + 0.11, nr * 0.6]], 20), steel);
    p.add(latheX(THREE, [[X1 + 0.1, nr * 0.72], [X1 + 0.17, nr * 0.66], [X1 + 0.18, nr * 0.4], [X1 + 0.23, nr * 0.34], [X1 + 0.235, 0]], 16), brass);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; p.add(B(0.02, 0.012, 0.02), dark, X1 + 0.005, Math.cos(a) * nr * 1.2, Math.sin(a) * nr * 1.2, a, 0, 0); }
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Matrix4().makeRotationX((i / 4) * TAU).multiply(new THREE.Matrix4().makeTranslation(X1 + 0.205, 0.045, 0)).multiply(new THREE.Matrix4().makeRotationY(0.75));
      p.addM(B(0.034, 0.062, 0.004), steel, m);
    }
    // Yellow bands: live. Laid on the curve so they do not stand off it.
    const strip = (mat, x, w) => { const q = []; for (let i = 0; i <= 4; i++) { const u = x + (i / 4 - 0.5) * w; q.push([u, girth(u) + 0.0018]); } p.add(latheX(THREE, q, 36), mat); };
    strip(yellow, 0.76, 0.05); strip(yellow, 0.66, 0.05); strip(teamC, -0.5, 0.03);
    // Lugs: a boss, the eye, and the saddle plate between them; the wire runs from the fuse back along the top.
    for (const x of [-0.18, 0.38]) {
      p.add(new THREE.CylinderGeometry(0.036, 0.042, 0.03, 14), dark, x, girth(x) + 0.004, 0);
      p.add(new THREE.TorusGeometry(0.03, 0.0105, 8, 16), steel, x, girth(x) + 0.04, 0);
    }
    p.add(B(0.34, 0.014, 0.06), dark, 0.1, R + 0.001, 0);
    const wire = new THREE.CatmullRomCurve3([[X1 + 0.19, 0.03, 0.004], [X1 - 0.1, 0.13, 0.01], [0.72, 0.19, 0.012], [0.38, R + 0.03, 0.006], [0.1, R + 0.016, 0.022], [-0.18, R + 0.03, 0.004], [-0.5, 0.2, 0.012], [-0.84, 0.12, 0.01]].map((q) => new THREE.Vector3(...q)));
    p.add(new THREE.TubeGeometry(wire, 40, 0.0032, 5), brass);
    // Tail: a sheet metal cone over the base plate, seams and screws, and an open end.
    p.add(latheX(THREE, [[-1.34, 0.066], [-1.335, 0.075], [-1.2, 0.082], [-0.74, girth(X0) + 0.008], [-0.7, girth(X0) + 0.008], [-0.695, girth(X0) - 0.01]], 28), tail);
    p.add(latheX(THREE, [[-1.24, 0], [-1.25, 0.03], [-1.34, 0.066]], 16), black);
    screws(p, steel, girth(X0) + 0.008, -0.72, 8, 0.008, 0.39);
    p.add(new THREE.TorusGeometry(0.083, 0.005, 6, 24), tail, -1.19, 0, 0, 0, Math.PI / 2, 0);
    // Fins: swept, folded over at the outer edge, a rib down the middle and a bracket at the root.
    const fin = bladeGeo(THREE, [-0.78, -1.32, 0.08, 0.022], [-1.06, -1.36, 0.3, 0.01]);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Matrix4().makeRotationX(Math.PI / 4 + (i / 4) * TAU), at = (x, y, z, rz) => m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationZ(rz || 0));
      p.addM(fin, tail, m);
      p.addM(B(0.31, 0.01, 0.05), tail, at(-1.21, 0.302, 0));
      p.addM(B(0.012, 0.2, 0.03), tail, at(-1.2, 0.19, 0, 0.12));
      p.addM(B(0.2, 0.018, 0.05), dark, at(-1.16, 0.092, 0, 0.03));
      for (const x of [-1.09, -1.23]) p.addM(new THREE.CylinderGeometry(0.007, 0.007, 0.056, 6), steel, at(x, 0.1, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    }
    // Stencils, and a word from the ground crew on the other side.
    const st = L.decal('bombst', decalText('BOMB GP 1000 LB', '#d6b23a', 512, 80, { wear: 260 })), lot = L.decal('bomblot', decalText('LOT 38-11  TRITONAL', '#c9c2a0', 512, 56, { wear: 200, bridges: false }));
    for (const s of [-1, 1]) wrapped(p, lot, girth(-0.05) + 0.003, -0.08, 0.42, 0.04, s, -0.36);
    wrapped(p, st, R + 0.003, 0.14, 0.6, 0.09, 1, 0.1);
    wrapped(p, L.decal('chalk' + team, chalk(team ? 'retour afzender' : 'groetjes!')), R + 0.003, 0.14, 0.66, 0.16, -1, 0.08);
    bake(p, root, null);
    return root;
  }
  function bomb(kit, team) {
    team = team ? 1 : 0;
    const inst = instance(template(kit, 'bomb' + team, () => bombTemplate(kit, team)));
    return { root: inst.root, anchors: {}, update() {} };
  }

  // Ballistic missile, 9 m long, 0.9 m across: a stepped warhead with a tip, the guidance bay with its hatches, two tank
  // sections in raised bands, a skirt with four big fins (each with its own rudder), and jet vanes in the exhaust.
  const BM_LEN = 9, BM_R = 0.45;
  function missileParts(kit, team) {
    const THREE = kit.THREE, L = lib(kit), T = teamOf(team);
    const skin = L.missileSkin(team ? '#5d6642' : '#d2cab2'), rv = L.missileSkin(team ? '#3a3f32' : '#5f5c55'), pale = L.missileSkin(team ? '#c9c4ae' : '#ece7d8');
    const dark = L.metal('#3a3a38', 0.55, 0.6), steel = L.metal('#8f908c', 0.38, 0.8), noz = L.metal('#2c2a28', 0.45, 0.7, true), black = L.flat(0x0c0c0c, 0.95), ink = L.flat(0x1c2024, 0.6);
    const band = L.flat(hexNum(T.main), 0.55, 0.05), red = L.flat(0xa8301e, 0.6, 0.05);
    const p = new Part(kit), B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    const R = BM_R, seg = 48;
    // Warhead: a long cone in two steps, a steel tip.
    p.add(latheX(THREE, [[2.5, R * 0.97], [2.56, R * 0.97], [2.58, R], [2.7, R], [3.3, R * 0.8], [3.32, R * 0.755], [3.36, R * 0.755], [3.38, R * 0.77], [4.02, R * 0.36], [4.2, R * 0.24]], seg), rv);
    p.add(latheX(THREE, [[4.2, R * 0.24], [4.205, R * 0.27], [4.25, R * 0.255], [4.4, R * 0.14], [4.48, R * 0.06], [4.5, 0]], 24), steel);
    p.add(latheX(THREE, [[2.86, R * 0.952], [2.94, R * 0.925]], seg), red);
    screws(p, steel, R, 2.64, 16, 0.016, 0.1);
    // Body from tail to nose: joints let in, and stiffening bands standing out round the tanks.
    const prof = [[-4.42, R * 0.7], [-4.42, R * 1.1], [-3.92, R * 1.1], [-3.62, R]];
    const rib = (x) => prof.push([x - 0.05, R], [x - 0.036, R + 0.014], [x + 0.036, R + 0.014], [x + 0.05, R]);
    const gap = (x) => prof.push([x - 0.022, R], [x - 0.018, R - 0.014], [x + 0.018, R - 0.014], [x + 0.022, R]);
    rib(-3.2); rib(-2.35); gap(-1.5); rib(-0.65); rib(0.2); gap(1.05); gap(1.5); prof.push([2.45, R], [2.47, R * 0.97], [2.5, R * 0.97]);
    p.add(latheX(THREE, prof, seg), skin);
    // Roll pattern: four painted quarters above the skirt and four round the guidance bay, so you can see it turn.
    const quarter = (x, len, a, mat) => { const g = new THREE.CylinderGeometry(R + 0.004, R + 0.004, len, 12, 1, true, a, Math.PI / 2); g.rotateZ(-Math.PI / 2); p.add(g, mat, x, 0, 0); };
    for (let i = 0; i < 4; i++) { quarter(-3.44, 0.34, (i / 4) * TAU, i % 2 ? ink : pale); quarter(2.18, 0.4, (i / 4) * TAU, i % 2 ? pale : ink); }
    hoop(p, band, R + 0.004, 1.28, 0.24, seg); hoop(p, ink, R + 0.005, 1.15, 0.025, seg); hoop(p, ink, R + 0.005, 1.41, 0.025, seg);
    // Guidance bay hatches, filling and draining points, cable ducts down both sides.
    for (const s of [-1, 1]) {
      const m = new THREE.Matrix4().makeRotationX(s * 0.75), at = (x, y, z) => m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
      p.addM(B(0.42, 0.02, 0.3), skin, at(1.76, R + 0.002, 0));
      for (const x of [1.59, 1.93]) for (const z of [-0.11, 0.11]) p.addM(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 6), steel, at(x, R + 0.016, z));
      p.addM(new THREE.CylinderGeometry(0.075, 0.085, 0.03, 16), steel, at(-0.25, R + 0.006, 0));
      p.addM(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), red, at(-0.25, R + 0.02, 0));
      p.addM(new THREE.CylinderGeometry(0.06, 0.07, 0.03, 16), steel, at(-2.8, R + 0.006, 0));
      const d = new THREE.Matrix4().makeRotationX(s > 0 ? 0 : Math.PI);
      p.addM(block(THREE, [rectX(-3.3, R + 0.01, 0, 0.03, 0.06), rectX(-3.12, R + 0.02, 0, 0.09, 0.12, 0.02), rectX(0.92, R + 0.02, 0, 0.09, 0.12, 0.02), rectX(1.08, R + 0.01, 0, 0.03, 0.06)]), skin, d);
      for (const x of [-2.78, -1.9, -1.05, -0.2, 0.6]) p.addM(B(0.05, 0.02, 0.2), dark, d.clone().multiply(new THREE.Matrix4().makeTranslation(x, R + 0.03, 0)));
    }
    // Lifting rings where the crane takes hold.
    for (const x of [1.05, -1.5]) for (const a of [0.42, -0.42]) {
      const m = new THREE.Matrix4().makeRotationX(a).multiply(new THREE.Matrix4().makeTranslation(x, R + 0.025, 0));
      p.addM(new THREE.TorusGeometry(0.04, 0.012, 6, 14), dark, m);
    }
    // Fins: thick, swept and clipped, on bolted feet, each with a rudder hung behind it on two hinges.
    const fin = bladeGeo(THREE, [-3.05, -4.2, R, 0.09], [-3.88, -4.2, R + 0.72, 0.035]), rud = bladeGeo(THREE, [-4.24, -4.5, R + 0.1, 0.05], [-4.24, -4.44, R + 0.68, 0.025]);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Matrix4().makeRotationX(Math.PI / 4 + (i / 4) * TAU), at = (x, y, z) => m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
      p.addM(fin, i % 2 ? skin : pale, m); p.addM(rud, dark, m);
      p.addM(B(1.0, 0.05, 0.2), skin, at(-3.68, R + 0.04, 0));
      for (let k = 0; k < 4; k++) for (const z of [-0.075, 0.075]) p.addM(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6), steel, at(-3.3 - k * 0.25, R + 0.07, z));
      for (const y of [0.2, 0.56]) p.addM(B(0.12, 0.05, 0.07), steel, at(-4.21, R + y, 0));
      // Jet vanes: heat-stained plates that dip into the exhaust.
      p.addM(B(0.22, 0.16, 0.022), noz, at(-4.72, 0.2, 0));
      p.addM(B(0.05, 0.22, 0.05), dark, at(-4.6, 0.36, 0));
    }
    // Motor bell inside the skirt.
    p.add(latheX(THREE, [[-4.78, 0.315], [-4.76, 0.33], [-4.6, 0.27], [-4.42, 0.2]], 28), noz);
    p.add(new THREE.TorusGeometry(0.322, 0.014, 8, 28), steel, -4.77, 0, 0, 0, Math.PI / 2, 0);
    p.add(latheX(THREE, [[-4.4, 0], [-4.42, 0.12], [-4.6, 0.24], [-4.77, 0.31]], 24), black);
    p.add(new THREE.RingGeometry(0.2, R * 1.08, 32), dark, -4.415, 0, 0, 0, -Math.PI / 2, 0);
    // Serial down the side, big enough to read from the tower; handling text and insignia.
    const label = team ? 'T-12' : 'A-07', lm = L.decal('bm' + label + team, decalText(label, team ? '#e6e2d2' : '#2a2620', 512, 128, { bridges: true }));
    const care = L.decal('bmcare' + team, decalText('LIFT HERE ONLY', '#a8301e', 512, 56, { wear: 120, bridges: false })), roundel = L.decal('roundel' + team, decalRoundel(team));
    for (const s of [-1, 1]) {
      wrapped(p, lm, R + 0.006, -0.42, 1.55, 0.4, s, 0);
      wrapped(p, roundel, R + 0.006, -2.78, 0.5, 0.5, s, 0.05);
      wrapped(p, care, R + 0.006, 0.72, 0.5, 0.055, s, 0.3); wrapped(p, care, R + 0.006, -1.9, 0.5, 0.055, s, 0.3);
    }
    return p;
  }
  function missileTemplate(kit, team) {
    const THREE = kit.THREE;
    const root = group(THREE, 'missile');
    bake(missileParts(kit, team), root, null);
    const noz = group(THREE, 'nozzle', -4.76, 0, 0); noz.rotation.y = Math.PI; root.add(noz);
    const fl = group(THREE, 'flame', -4.72, 0, 0); root.add(fl);
    plume(kit, fl, 0.3, 6, [{ tex: 'core', tip: 0.3, base: 0.95, len: 0.35, col: 0xffffff, op: 1 }, { tex: 'mid', tip: 0.9, base: 1.15, len: 0.75, col: 0xffc890, op: 0.75 }, { tex: 'blue', tip: 1.8, base: 1.25, len: 1, col: 0xff9a60, op: 0.35 }]);
    return root;
  }
  function missile(kit, team) {
    team = team ? 1 : 0;
    const inst = instance(template(kit, 'missile' + team, () => missileTemplate(kit, team)));
    const fl = inst.named.flame;
    ownMaterial(fl);
    const pl = { cones: fl.children.filter((c) => c.isMesh), sprite: fl.children.find((c) => c.isSprite) };
    const seed = Math.random() * 100;
    drivePlume(pl, 0, 0, seed);
    return {
      root: inst.root, anchors: { nozzle: inst.named.nozzle },
      update(state, dt) { state = state || {}; drivePlume(pl, clamp(state.burn || 0, 0, 1), state.time || 0, seed); },
    };
  }

  // Magnesium flare: a white-hot core and a soft glow.
  function flare(kit) {
    const THREE = kit.THREE, L = lib(kit);
    const root = new THREE.Group();
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: L.tex('vm-glow-fff0c0', 64, 64, paintGlow('#ffe6a0')), color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    glow.scale.setScalar(2.4);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: L.tex('vm-glow-ffffff', 64, 64, paintGlow('#ffffff')), color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    core.scale.setScalar(0.6);
    root.add(glow, core);
    let t = Math.random() * 10;
    return {
      root, anchors: {},
      update(state, dt) {
        const k = clamp((state && state.k) || 0, 0, 1);
        t += dt || 0.016;
        const f = 0.85 + Math.sin(t * 57) * 0.1 + Math.sin(t * 131) * 0.05;
        glow.material.opacity = (1 - k) * f; core.material.opacity = 1 - k * k;
        glow.scale.setScalar(2.4 * (1 - k * 0.5) * f);
        core.scale.setScalar(0.6 * (1 - k * 0.6));
      },
    };
  }

  // ---------- drone ----------
  // A camera quadcopter with a gun pod and a grenade rack: 1.1 m across the props.
  const DR = { arm: 0.42, motorY: 0.07, prop: 0.2 };
  function droneTemplate(kit, team) {
    const THREE = kit.THREE, L = lib(kit), T = teamOf(team);
    const root = group(THREE, 'drone');
    const shell = L.flat(team ? 0x39403a : 0x3a3732, 0.55, 0.2), carbon = L.carbon(), dark = L.metal('#202224', 0.5, 0.7);
    const accent = L.flat(hexNum(T.main), 0.5, 0.1);
    const body = new Part(kit);
    // Pod: a rounded box, a raised battery hump, a nose cone and arm roots.
    body.add(new THREE.BoxGeometry(0.34, 0.1, 0.2), shell, 0, 0.02, 0);
    body.add(latheX(THREE, [[0.17, 0.1], [0.24, 0.07], [0.29, 0.0]], 14), shell, 0, 0.02, 0, 0, 0, 0, 1, 0.5, 1);
    body.add(new THREE.BoxGeometry(0.24, 0.06, 0.15), dark, -0.02, 0.1, 0);
    body.add(new THREE.BoxGeometry(0.2, 0.012, 0.155), accent, -0.02, 0.134, 0);
    body.add(new THREE.BoxGeometry(0.06, 0.03, 0.06), L.grille(), -0.17, 0.05, 0);
    // Arms in an X, motors at the tips, LEDs under each motor.
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const x = Math.cos(a) * DR.arm, z = Math.sin(a) * DR.arm;
      body.rod([Math.cos(a) * 0.1, 0.03, Math.sin(a) * 0.1], [x, 0.03, z], 0.016, carbon, 8);
      body.add(new THREE.CylinderGeometry(0.034, 0.03, 0.05, 14), dark, x, DR.motorY - 0.01, z);
      body.add(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), L.metal('#b0b0b0', 0.3, 0.9), x, DR.motorY + 0.025, z);
      body.add(new THREE.SphereGeometry(0.012, 8, 6), L.light(i < 2 ? 0x40ff60 : 0xff3020), x, -0.005, z);
      // Landing legs.
      body.rod([x * 0.55, -0.02, z * 0.55], [x * 0.62, -0.16, z * 0.62], 0.008, carbon, 6);
    }
    // Rack under the belly with a gun pod forward.
    body.add(new THREE.BoxGeometry(0.22, 0.02, 0.12), dark, -0.04, -0.04, 0);
    body.add(new THREE.BoxGeometry(0.14, 0.05, 0.05), dark, 0.06, -0.07, 0.07);
    body.add(cylX(THREE, 0.009, 0.009, 0.16, 8), L.metal('#151515', 0.4, 0.8), 0.18, -0.07, 0.07);
    body.add(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 6), L.flat(0x111111, 0.6), -0.12, 0.16, 0.06, 0.2, 0, 0);
    // Close work: hatch seams and screws, a battery strap and its lead, a GPS puck, vents down the flanks, the second aerial,
    // finned motors on clamped arms, feet, a perforated barrel jacket with a belt box, and wiring out along the arms.
    const steel = L.metal('#9a9c9e', 0.35, 0.85), black = L.flat(0x141516, 0.7), gold = L.metal('#a8843c', 0.35, 0.8);
    for (const s of [-1, 1]) {
      body.add(new THREE.BoxGeometry(0.3, 0.004, 0.004), black, 0, 0.045, s * 0.1); body.add(new THREE.BoxGeometry(0.3, 0.012, 0.03), dark, 0, -0.02, s * 0.092);
      for (const x of [-0.14, -0.05, 0.05, 0.14]) body.add(new THREE.CylinderGeometry(0.004, 0.004, 0.004, 8), steel, x, 0.056, s * 0.1005, Math.PI / 2, 0, 0);
      for (let k = 0; k < 5; k++) body.add(new THREE.BoxGeometry(0.006, 0.03, 0.004), black, -0.05 + k * 0.014, 0.018, s * 0.1012, 0, 0, 0.35);
      body.add(new THREE.BoxGeometry(0.016, 0.07, 0.004), black, 0.05, 0.1, s * 0.0765); body.add(new THREE.BoxGeometry(0.05, 0.02, 0.003), accent, 0.1, 0.02, s * 0.1015);
    }
    body.add(new THREE.BoxGeometry(0.018, 0.005, 0.16), black, 0.05, 0.1415, 0); body.add(new THREE.BoxGeometry(0.024, 0.007, 0.03), steel, 0.05, 0.1435, 0.03);
    body.add(new THREE.CylinderGeometry(0.03, 0.034, 0.016, 20), black, -0.13, 0.078, -0.055); body.add(new THREE.CylinderGeometry(0.022, 0.022, 0.004, 18), shell, -0.13, 0.088, -0.055);
    body.add(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 6), black, -0.12, 0.15, -0.085, -0.35, 0, 0);
    for (const s of [-1, 1]) body.add(new THREE.CylinderGeometry(0.007, 0.007, 0.03, 10), black, -0.12, 0.085, s * 0.07);
    body.rod([-0.14, 0.11, 0.02], [-0.17, 0.066, 0.03], 0.004, L.flat(0xa02a1c, 0.6), 6); body.rod([-0.14, 0.11, -0.005], [-0.17, 0.066, 0.005], 0.004, black, 6);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), x = c * DR.arm, z = s * DR.arm;
      body.add(new THREE.BoxGeometry(0.05, 0.044, 0.046), dark, c * 0.15, 0.03, s * 0.15, 0, -a, 0);
      for (const e of [-1, 1]) body.add(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8), steel, c * 0.15 - s * e * 0.014, 0.032, s * 0.15 + c * e * 0.014);
      for (let k = 0; k < 14; k++) { const b = (k / 14) * Math.PI * 2; body.add(new THREE.BoxGeometry(0.004, 0.034, 0.003), steel, x + Math.cos(b) * 0.0335, DR.motorY - 0.008, z + Math.sin(b) * 0.0335, 0, -b, 0); }
      body.add(new THREE.CylinderGeometry(0.036, 0.036, 0.007, 18), black, x, DR.motorY + 0.017, z); body.add(new THREE.CylinderGeometry(0.028, 0.034, 0.014, 18), black, x, DR.motorY - 0.04, z);
      body.add(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 18), gold, x, DR.motorY - 0.03, z);
      body.rod([c * 0.17, 0.049, s * 0.17], [x * 0.92, 0.047, z * 0.92], 0.003, L.flat(0x7a2418, 0.6), 6);
      for (const q of [0.45, 0.72]) body.add(new THREE.BoxGeometry(0.008, 0.038, 0.038), black, x * q, 0.032, z * q, 0, -a, 0);
      body.add(new THREE.SphereGeometry(0.013, 10, 8), black, x * 0.62, -0.16, z * 0.62, 0, 0, 0, 1, 0.7, 1);
      body.add(new THREE.BoxGeometry(0.03, 0.018, 0.026), dark, x * 0.55, -0.012, z * 0.55, 0, -a, 0);
    }
    body.add(cylX(THREE, 0.0145, 0.0145, 0.075, 14), black, 0.165, -0.07, 0.07); for (let k = 0; k < 4; k++) for (const e of [-1, 1]) body.add(new THREE.BoxGeometry(0.01, 0.007, 0.003), steel, 0.14 + k * 0.017, -0.07, 0.07 + e * 0.0138);
    body.add(cylX(THREE, 0.013, 0.013, 0.02, 14), steel, 0.255, -0.07, 0.07); body.add(new THREE.BoxGeometry(0.075, 0.06, 0.04), L.flat(0x3d4a2a, 0.7), 0.03, -0.075, 0.115); body.add(new THREE.BoxGeometry(0.08, 0.008, 0.045), dark, 0.03, -0.042, 0.115);
    for (let k = 0; k < 6; k++) body.add(cylX(THREE, 0.004, 0.004, 0.026, 6), gold, 0.075, -0.062 + k * 0.0005, 0.092 + k * 0.006, 0, Math.PI / 2, 0);
    for (let i = 0; i < 3; i++) for (const e of [-1, 1]) body.add(new THREE.BoxGeometry(0.008, 0.03, 0.004), steel, -0.1 + i * 0.07, -0.062, -0.03 + e * 0.02);
    bake(body, root, null);
    // Gimbal camera at the nose.
    const gy = group(THREE, 'gimbalY', 0.2, -0.04, 0); root.add(gy);
    const gp = group(THREE, 'gimbalP', 0, -0.03, 0); gy.add(gp);
    const cam = new Part(kit);
    cam.add(new THREE.SphereGeometry(0.045, 16, 12), shell, 0, 0, 0);
    cam.add(cylX(THREE, 0.024, 0.024, 0.03, 14), L.lens(0x0a1420), 0.035, 0, 0);
    cam.add(new THREE.TorusGeometry(0.0255, 0.004, 8, 24), dark, 0.049, 0, 0, 0, Math.PI / 2, 0);
    cam.add(cylX(THREE, 0.008, 0.008, 0.012, 12), L.lens(0x301014), 0.037, 0.027, 0.012); cam.add(cylX(THREE, 0.006, 0.006, 0.012, 12), L.lens(0x101a30), 0.038, 0.026, -0.012);
    for (const s of [-1, 1]) { cam.add(new THREE.CylinderGeometry(0.017, 0.017, 0.008, 16), dark, 0, 0, s * 0.046, Math.PI / 2, 0, 0); cam.add(new THREE.BoxGeometry(0.014, 0.05, 0.006), dark, 0, 0.025, s * 0.052); }
    bake(cam, gp, null);
    gp.add(empty('camera', 0.06, 0, 0));
    gy.add(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.04, 8), dark));
    root.add(empty('gun', 0.27, -0.07, 0.07));
    root.add(empty('drop', -0.04, -0.09, 0));
    // Grenades hanging from the rack.
    for (let i = 0; i < 3; i++) {
      const g = group(THREE, 'gren' + i, -0.1 + i * 0.07, -0.08, -0.03);
      const gp2 = new Part(kit);
      gp2.add(new THREE.CylinderGeometry(0.018, 0.018, 0.06, 10), L.flat(0x3d4a2a, 0.7), 0, 0, 0);
      gp2.add(new THREE.ConeGeometry(0.018, 0.02, 10), L.flat(0x2a2a26, 0.6), 0, -0.04, 0, Math.PI, 0, 0);
      gp2.add(new THREE.CylinderGeometry(0.0186, 0.0186, 0.006, 14), L.flat(0xc9a02c, 0.6), 0, -0.018, 0); gp2.add(new THREE.CylinderGeometry(0.0186, 0.0186, 0.004, 14), L.flat(0x1c1d18, 0.6), 0, 0.02, 0);
      for (const s of [0, 1]) gp2.add(new THREE.BoxGeometry(0.036, 0.018, 0.002), L.flat(0x1c1d18, 0.6), 0, 0.036, 0, 0, s * Math.PI / 2, 0);
      bake(gp2, g, null);
      root.add(g);
    }
    // Props: blades when slow, a soft disc when spinning.
    const blades = new Part(kit);
    for (const s of [0, Math.PI]) blades.add(new THREE.BoxGeometry(DR.prop, 0.004, 0.028), L.flat(0x161616, 0.5), Math.cos(s) * DR.prop / 2, 0, Math.sin(s) * DR.prop / 2, 0, -s, 0.08);
    for (const s of [0, Math.PI]) { blades.add(new THREE.BoxGeometry(0.03, 0.0046, 0.0286), accent, Math.cos(s) * DR.prop * 0.9, 0, 0, 0, -s, 0.08); blades.add(new THREE.BoxGeometry(0.05, 0.007, 0.02), L.flat(0x161616, 0.5), Math.cos(s) * 0.03, 0, 0); }
    blades.add(new THREE.SphereGeometry(0.014, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), accent, 0, 0.002, 0);
    const discTex = L.tex('vm-propdisc-d', 128, 128, (g, r, n) => paintPropDisc(g, r, 128));
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const pg = group(THREE, 'prop' + i, Math.cos(a) * DR.arm, DR.motorY + 0.045, Math.sin(a) * DR.arm);
      bake(blades, pg, null);
      root.add(pg);
      const d = new THREE.Mesh(new THREE.CircleGeometry(DR.prop * 1.02, 32), new THREE.MeshBasicMaterial({ map: discTex, color: 0x303030, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      d.rotation.x = -Math.PI / 2;
      d.name = 'disc' + i;
      d.position.set(Math.cos(a) * DR.arm, DR.motorY + 0.046, Math.sin(a) * DR.arm);
      root.add(d);
    }
    return root;
  }
  function drone(kit, team) {
    team = team ? 1 : 0;
    const inst = instance(template(kit, 'drone' + team, () => droneTemplate(kit, team)));
    const N = inst.named;
    const props = [0, 1, 2, 3].map((i) => N['prop' + i]), discs = [0, 1, 2, 3].map((i) => N['disc' + i]);
    for (const d of discs) d.material = d.material.clone();
    const grens = [0, 1, 2].map((i) => N['gren' + i]);
    // The game's drone is small; the model is drawn a touch larger so it reads at range.
    inst.root.scale.setScalar(1.25);
    return {
      root: inst.root,
      anchors: { camera: N.camera, gun: N.gun, drop: N.drop },
      update(state, dt) {
        state = state || {};
        const dead = !!state.dead;
        applySoot(inst, dead ? 1 : 0, dead);
        const spin = dead ? 0 : clamp(state.spin || 0, 0, 1), rot = state.rotor || 0;
        for (let i = 0; i < 4; i++) {
          props[i].rotation.y = (i % 2 ? -1 : 1) * rot * 3 + i;
          props[i].visible = spin < 0.6;
          discs[i].material.opacity = sstep(0.2, 0.8, spin) * 0.55;
          discs[i].visible = spin > 0.2;
          discs[i].rotation.z = rot * (i % 2 ? -1 : 1);
        }
        N.gimbalY.rotation.y = -(state.gimbalYaw || 0);
        N.gimbalP.rotation.z = clamp(state.gimbal || 0, -1.5, 0.5);
        const g = state.grenades === undefined ? 3 : state.grenades;
        for (let i = 0; i < 3; i++) grens[i].visible = i < g && !dead;
      },
    };
  }

  // ---------- missile launcher (TEL) ----------
  // An eight-wheeled transporter-erector-launcher: cab forward, the missile in a cradle that
  // swings up about a pivot over the rear axle, four jacks that drop before it is raised.
  const TL = { len: 11, wid: 2.9, wheelR: 0.62, axles: [3.7, 2.2, -2.0, -3.5], track: 1.22, deck: 1.45, pivot: [-5.0, 2.3] };
  function telTemplate(kit, team) {
    const THREE = kit.THREE, L = lib(kit), T = teamOf(team);
    const root = group(THREE, 'tel');
    const camo = L.camo(team, false), dark = L.metal('#2a2b28', 0.7, 0.5), steel = L.metal('#55585a', 0.5, 0.7, true);
    const rubber = L.rubber(), glass = L.glass(0x8fa4b0, 0.5, 'tel'), black = L.flat(0x0e0e0e, 0.9);
    const dirt = groundDirt(0.2, 1.6);
    const hull = new Part(kit);
    // Chassis rails and the long deck.
    hull.add(new THREE.BoxGeometry(10.6, 0.35, 1.0), dark, -0.3, 0.95, 0);
    hull.add(new THREE.BoxGeometry(7.2, 0.18, TL.wid), camo, -1.9, TL.deck, 0);
    // Cab: a blunt armoured box with a sloped windscreen, set ahead of the first axle.
    const cab = [[3.9, 1.2], [5.35, 1.2], [5.55, 2.0], [5.2, 3.15], [4.1, 3.25], [3.9, 3.2]];
    hull.add(extrudeZ(THREE, cab, -TL.wid / 2, TL.wid / 2, 0.06), camo, 0, 0, 0);
    hull.add(new THREE.BoxGeometry(0.06, 0.62, TL.wid - 0.4), glass, 5.33, 2.55, 0, 0, 0, -0.32);
    for (const s of [-1, 1]) {
      hull.add(new THREE.BoxGeometry(0.8, 0.55, 0.04), glass, 4.65, 2.6, s * (TL.wid / 2 + 0.005));
      hull.add(new THREE.BoxGeometry(0.06, 0.25, 0.15), dark, 5.35, 2.5, s * (TL.wid / 2 + 0.2));
      hull.rod([5.2, 2.5, s * TL.wid / 2], [5.35, 2.5, s * (TL.wid / 2 + 0.2)], 0.015, dark);
      hull.add(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), L.light(0xfff2d0), 5.57, 1.75, s * 1.05, 0, 0, Math.PI / 2);
      hull.add(new THREE.BoxGeometry(0.05, 0.08, 0.16), L.light(0xff8a20), 5.56, 1.55, s * 1.25);
      // Equipment lockers, fuel tank and toolboxes along the sides.
      hull.add(new THREE.BoxGeometry(2.4, 0.7, 0.25), camo, 0.3, 1.2, s * (TL.wid / 2 - 0.05));
      hull.add(cylX(THREE, 0.32, 0.32, 1.3, 16), steel, -0.9, 1.15, s * (TL.wid / 2 - 0.2));
      hull.add(new THREE.BoxGeometry(0.9, 0.5, 0.22), dark, -4.4, 1.2, s * (TL.wid / 2 - 0.1));
      // Mud flaps and fenders over each axle.
      for (const ax of TL.axles) {
        hull.add(new THREE.BoxGeometry(1.5, 0.05, 0.5), camo, ax, 1.38, s * (TL.wid / 2 - 0.15));
      }
      hull.add(new THREE.BoxGeometry(0.02, 0.5, 0.5), black, -5.3, 0.9, s * (TL.wid / 2 - 0.2));
    }
    // Grille, bumper, tow hooks, exhaust stack and a spare wheel behind the cab.
    hull.add(new THREE.BoxGeometry(0.05, 0.55, 1.4), L.grille(), 5.58, 1.95, 0);
    hull.add(new THREE.BoxGeometry(0.3, 0.25, TL.wid + 0.1), dark, 5.65, 1.25, 0);
    hull.add(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 10), steel, 3.75, 3.2, TL.wid / 2 - 0.25);
    hull.add(new THREE.CylinderGeometry(0.1, 0.07, 0.2, 10), black, 3.75, 4.05, TL.wid / 2 - 0.25);
    // Rear: blast deflector under the pivot and the pad rings.
    hull.add(new THREE.BoxGeometry(0.4, 1.0, TL.wid), steel, -5.25, 1.6, 0);
    hull.add(new THREE.BoxGeometry(1.0, 0.3, 1.6), dark, -4.9, 2.0, 0);
    // Crew stencil and team band.
    hull.add(new THREE.BoxGeometry(0.02, 0.3, TL.wid - 0.2), L.flat(hexNum(T.main), 0.55), 3.88, 2.9, 0);
    bake(hull, root, dirt);
    // Wheels: steering groups over the front two axles.
    const wheel = new Part(kit);
    wheel.add(new THREE.CylinderGeometry(TL.wheelR, TL.wheelR, 0.42, 26), rubber, 0, 0, 0, Math.PI / 2, 0, 0);
    wheel.add(new THREE.TorusGeometry(TL.wheelR - 0.05, 0.05, 6, 26), rubber, 0, 0, 0.2);
    wheel.add(new THREE.CylinderGeometry(0.32, 0.32, 0.44, 12), camo, 0, 0, 0, Math.PI / 2, 0, 0);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; wheel.add(new THREE.CylinderGeometry(0.025, 0.025, 0.46, 6), steel, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0, Math.PI / 2, 0, 0); }
    wheel.add(new THREE.CylinderGeometry(0.1, 0.12, 0.5, 10), dark, 0, 0, 0, Math.PI / 2, 0, 0);
    // Tread blocks around the tyre.
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; wheel.add(new THREE.BoxGeometry(0.06, 0.06, 0.38), rubber, Math.cos(a) * TL.wheelR, Math.sin(a) * TL.wheelR, 0, 0, 0, a); }
    let n = 0;
    TL.axles.forEach((ax, k) => {
      for (const s of [-1, 1]) {
        const st = group(THREE, 'steer' + n, ax, TL.wheelR, s * TL.track);
        const w = group(THREE, 'w' + n, 0, 0, 0);
        if (s < 0) w.rotation.y = Math.PI;
        const spin = group(THREE, 'spin' + n, 0, 0, 0);
        bake(wheel, spin, null);
        w.add(spin); st.add(w); root.add(st);
        st.userData.front = k < 2;
        n++;
      }
    });
    // Jacks: four feet that drop to the ground.
    TL.jacks = [[4.9, -1], [4.9, 1], [-4.9, -1], [-4.9, 1]];
    TL.jacks.forEach(([x, s], i) => {
      const j = group(THREE, 'jack' + i, x, 1.0, s * (TL.wid / 2 + 0.15));
      const jp = new Part(kit);
      jp.add(new THREE.BoxGeometry(0.22, 1.0, 0.22), steel, 0, -0.4, 0);
      jp.add(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 14), dark, 0, -0.92, 0);
      bake(jp, j, null);
      root.add(j);
      const sleeve = new Part(kit);
      sleeve.add(new THREE.BoxGeometry(0.32, 0.6, 0.32), camo, 0, 0.25, 0);
      bake(sleeve, root, null, null).forEach((m) => m.position.set(x, 1.0, s * (TL.wid / 2 + 0.15)));
    });
    // Erector: cradle and missile pivot at the rear; stowed lying forward along the deck.
    const er = group(THREE, 'erector', TL.pivot[0], TL.pivot[1], 0);
    root.add(er);
    const cr = new Part(kit);
    cr.add(new THREE.BoxGeometry(8.6, 0.18, 0.25), steel, 4.3, -0.55, -0.5);
    cr.add(new THREE.BoxGeometry(8.6, 0.18, 0.25), steel, 4.3, -0.55, 0.5);
    for (const x of [1, 3.5, 6, 8.5]) cr.add(new THREE.TorusGeometry(0.52, 0.05, 6, 20, Math.PI), steel, x, 0, 0, Math.PI / 2, Math.PI / 2, 0);
    cr.add(new THREE.BoxGeometry(0.5, 0.5, 1.3), dark, 0, -0.4, 0);
    bake(cr, er, null);
    const ram = group(THREE, 'ram', 0, 0, 0);
    const rp = new Part(kit);
    rp.add(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 12), steel, 0, 1.6, 0);
    rp.add(new THREE.CylinderGeometry(0.07, 0.07, 3.0, 10), L.metal('#c8c8c4', 0.25, 0.95), 0, 4.2, 0);
    bake(rp, ram, null);
    root.add(ram);
    const mg = group(THREE, 'missileG', 4.3, 0, 0);
    bake(missileParts(kit, team), mg, null);
    er.add(mg);
    root.add(empty('missileBase', TL.pivot[0], TL.pivot[1], 0));
    root.add(empty('cab', 4.7, 3.3, -1.0));
    // A folding radio mast behind the cab.
    const mast = group(THREE, 'mast', 4.3, 3.25, -1.2);
    const mp = new Part(kit);
    mp.add(new THREE.CylinderGeometry(0.03, 0.05, 2.4, 8), dark, 0, 1.2, 0);
    mp.add(new THREE.SphereGeometry(0.06, 8, 6), L.light(0xff2010), 0, 2.45, 0);
    bake(mp, mast, null);
    root.add(mast);
    return root;
  }
  function tel(kit, team) {
    team = team ? 1 : 0;
    const inst = instance(template(kit, 'tel' + team, () => telTemplate(kit, team)));
    const N = inst.named;
    const steers = [], spins = [];
    for (let i = 0; i < 8; i++) { steers.push(N['steer' + i]); spins.push(N['spin' + i]); }
    const jacks = [0, 1, 2, 3].map((i) => N['jack' + i]);
    const ramBase = new kit.THREE.Vector3(-2.6, 1.5, 0);
    return {
      root: inst.root,
      anchors: { missileBase: N.missileBase, cab: N.cab, mast: N.mast },
      update(state, dt) {
        state = state || {};
        const dead = !!state.dead;
        applySoot(inst, state.dmg, dead);
        const w = state.wheel || 0, steer = clamp(state.steer || 0, -0.5, 0.5);
        for (let i = 0; i < 8; i++) {
          spins[i].rotation.z = -w;
          steers[i].rotation.y = i < 2 ? -steer * 0.6 : i < 4 ? -steer * 0.35 : 0;
        }
        const rig = sstep(0, 1, state.outriggers || 0);
        for (const j of jacks) j.position.y = 1.0 - rig * 0.45;
        // Erect: 0 lying forward, 1 standing; the hydraulic ram follows from the deck to the cradle.
        const e = sstep(0, 1, state.erect || 0) * (Math.PI / 2) * 0.995;
        // The missile lies forward (+X); a positive turn about +Z swings its nose up.
        N.erector.rotation.z = e;
        const tip = new kit.THREE.Vector3(3.0, -0.55, 0).applyEuler(N.erector.rotation).add(N.erector.position);
        const d = tip.clone().sub(ramBase);
        N.ram.position.copy(ramBase);
        N.ram.rotation.set(0, 0, -Math.atan2(d.x, d.y));
        N.ram.scale.y = d.length() / 4.6;
        N.missileG.visible = !!state.loaded && !dead;
        N.mast.rotation.z = -(1 - (state.lights || 0)) * 1.4;
      },
    };
  }

  // ---------- exports ----------

  RH.vehModels = { tank, jet, drone, tel, aam, bomb, missile, flare };
})(globalThis.RH = globalThis.RH || {});
