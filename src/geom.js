// Shared math and collision primitives. Runs in the browser and in Node tests.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const hypot = (x, y) => Math.sqrt(x * x + y * y);

  function wrapAngle(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }

  // Seeded generator so matches and ground art are reproducible.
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

  function rectPts(cx, cy, w, h, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const hw = w / 2, hh = h / 2;
    return [
      [cx - hw * c + hh * s, cy - hw * s - hh * c],
      [cx + hw * c + hh * s, cy + hw * s - hh * c],
      [cx + hw * c - hh * s, cy + hw * s + hh * c],
      [cx - hw * c - hh * s, cy - hw * s + hh * c],
    ];
  }

  function bboxOf(o) {
    if (o.circle) return [o.x - o.r, o.y - o.r, o.x + o.r, o.y + o.r];
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const p of o.pts) {
      if (p[0] < a) a = p[0];
      if (p[1] < b) b = p[1];
      if (p[0] > c) c = p[0];
      if (p[1] > d) d = p[1];
    }
    return [a, b, c, d];
  }

  function pointInPts(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // Nearest point on the polygon outline.
  function closestOnPts(x, y, pts) {
    let bx = 0, by = 0, bd = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], ay = pts[j][1];
      const dx = pts[i][0] - ax, dy = pts[i][1] - ay;
      const len = dx * dx + dy * dy || 1;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / len, 0, 1);
      const px = ax + dx * t, py = ay + dy * t;
      const d = (x - px) * (x - px) + (y - py) * (y - py);
      if (d < bd) { bd = d; bx = px; by = py; }
    }
    return [bx, by, Math.sqrt(bd)];
  }

  function circleTouches(x, y, r, o) {
    const b = o.bbox;
    if (x + r < b[0] || x - r > b[2] || y + r < b[1] || y - r > b[3]) return false;
    if (o.circle) return (x - o.x) * (x - o.x) + (y - o.y) * (y - o.y) < (r + o.r) * (r + o.r);
    if (pointInPts(x, y, o.pts)) return true;
    return closestOnPts(x, y, o.pts)[2] < r;
  }

  // Moves circle {x,y} out of obstacle o. Returns true if it was touching.
  function pushOut(p, r, o) {
    const b = o.bbox;
    if (p.x + r < b[0] || p.x - r > b[2] || p.y + r < b[1] || p.y - r > b[3]) return false;
    if (o.circle) {
      const dx = p.x - o.x, dy = p.y - o.y;
      const d = hypot(dx, dy), m = r + o.r;
      if (d >= m) return false;
      if (d < 1e-6) { p.x += m; return true; }
      p.x = o.x + (dx / d) * m;
      p.y = o.y + (dy / d) * m;
      return true;
    }
    const inside = pointInPts(p.x, p.y, o.pts);
    const c = closestOnPts(p.x, p.y, o.pts);
    if (!inside && c[2] >= r) return false;
    let dx = p.x - c[0], dy = p.y - c[1];
    const d = hypot(dx, dy);
    if (d < 1e-6) {
      // Exactly on an edge: leave along the direction away from the centre.
      let mx = 0, my = 0;
      for (const q of o.pts) { mx += q[0]; my += q[1]; }
      dx = c[0] - mx / o.pts.length;
      dy = c[1] - my / o.pts.length;
      const l = hypot(dx, dy) || 1;
      p.x = c[0] + (dx / l) * r;
      p.y = c[1] + (dy / l) * r;
      return true;
    }
    const sign = inside ? -1 : 1;
    p.x = c[0] + (sign * dx / d) * r;
    p.y = c[1] + (sign * dy / d) * r;
    return true;
  }

  // First hit of segment against obstacle: {t, nx, ny} or null.
  function segHit(x1, y1, x2, y2, o) {
    const b = o.bbox;
    if (Math.max(x1, x2) < b[0] || Math.min(x1, x2) > b[2] || Math.max(y1, y2) < b[1] || Math.min(y1, y2) > b[3]) return null;
    const dx = x2 - x1, dy = y2 - y1;
    if (o.circle) {
      const fx = x1 - o.x, fy = y1 - o.y;
      const A = dx * dx + dy * dy || 1e-9;
      const B = 2 * (fx * dx + fy * dy);
      const C = fx * fx + fy * fy - o.r * o.r;
      if (C <= 0) return { t: 0, nx: fx / o.r, ny: fy / o.r };
      const D = B * B - 4 * A * C;
      if (D < 0) return null;
      const t = (-B - Math.sqrt(D)) / (2 * A);
      if (t < 0 || t > 1) return null;
      return { t, nx: (fx + dx * t) / o.r, ny: (fy + dy * t) / o.r };
    }
    const pts = o.pts;
    let best = null;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], ay = pts[j][1];
      const ex = pts[i][0] - ax, ey = pts[i][1] - ay;
      const den = dx * ey - dy * ex;
      if (den > -1e-9 && den < 1e-9) continue;
      const t = ((ax - x1) * ey - (ay - y1) * ex) / den;
      const u = ((ax - x1) * dy - (ay - y1) * dx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && (!best || t < best.t)) {
        const l = hypot(ex, ey) || 1;
        let nx = ey / l, ny = -ex / l;
        if (nx * dx + ny * dy > 0) { nx = -nx; ny = -ny; }
        best = { t, nx, ny };
      }
    }
    if (!best && pointInPts(x1, y1, pts)) return { t: 0, nx: 0, ny: 0 };
    return best;
  }

  // Squared distance from point P to segment AB (3D), and the segment parameter of the nearest point.
  function pointSegDist2(px, py, pz, ax, ay, az, bx, by, bz) {
    const ex = bx - ax, ey = by - ay, ez = bz - az;
    const ee = ex * ex + ey * ey + ez * ez;
    const u = ee > 1e-9 ? clamp(((px - ax) * ex + (py - ay) * ey + (pz - az) * ez) / ee, 0, 1) : 0;
    const qx = ax + ex * u - px, qy = ay + ey * u - py, qz = az + ez * u - pz;
    return qx * qx + qy * qy + qz * qz;
  }

  // First entry of a sphere (centre c, radius r) along P + D*t; Infinity when missed or behind.
  function raySphereT(px, py, pz, dx, dy, dz, cx, cy, cz, r) {
    const fx = px - cx, fy = py - cy, fz = pz - cz;
    const A = dx * dx + dy * dy + dz * dz;
    const B = fx * dx + fy * dy + fz * dz;
    const C = fx * fx + fy * fy + fz * fz - r * r;
    const h = B * B - A * C;
    if (h < 0 || A < 1e-12) return Infinity;
    const t = (-B - Math.sqrt(h)) / A;
    return t >= 0 ? t : Infinity;
  }

  // Segment P1 -> P1 + D (t in 0..1) against the capsule around A-B with radius r.
  // Returns the entry t, 0 when P1 starts inside, or -1 on a miss. A === B gives a sphere.
  // The capsule is the union of a cylinder and two end spheres, so the first entry is the
  // earliest entry of any of the three.
  function segCapsule(px, py, pz, dx, dy, dz, ax, ay, az, bx, by, bz, r) {
    if (pointSegDist2(px, py, pz, ax, ay, az, bx, by, bz) <= r * r) return 0;
    let best = Math.min(raySphereT(px, py, pz, dx, dy, dz, ax, ay, az, r), raySphereT(px, py, pz, dx, dy, dz, bx, by, bz, r));
    const ex = bx - ax, ey = by - ay, ez = bz - az;
    const baba = ex * ex + ey * ey + ez * ez;
    if (baba > 1e-9) {
      const ox = px - ax, oy = py - ay, oz = pz - az;
      const bard = ex * dx + ey * dy + ez * dz, baoa = ex * ox + ey * oy + ez * oz;
      const rdoa = dx * ox + dy * oy + dz * oz, oaoa = ox * ox + oy * oy + oz * oz;
      const dd = dx * dx + dy * dy + dz * dz;
      const a = baba * dd - bard * bard;
      if (a > 1e-9 * baba * dd) {
        const b = baba * rdoa - baoa * bard;
        const c = baba * oaoa - baoa * baoa - r * r * baba;
        const h = b * b - a * c;
        if (h >= 0) {
          const t = (-b - Math.sqrt(h)) / a;
          const y = baoa + t * bard;
          if (t >= 0 && y > 0 && y < baba && t < best) best = t;
        }
      }
    }
    return best <= 1 ? best : -1;
  }

  // ---- Wide screens ----
  // Field of view is kept as a vertical angle. Held fixed it fisheyes an ultra-wide screen (the sides stretch and
  // everything shrinks); grown to a fixed sideways angle it crops the top and bottom. So past 16:9 the sideways
  // angle grows slowly (about +11 degrees at 21:9, +21 at 32:9) and the vertical angle shrinks only a little.
  const WIDE_BASE = 16 / 9;
  function wideFov(vfov, aspect) {
    if (!(aspect > WIDE_BASE + 0.01)) return vfov;
    const half = (d) => Math.tan((d * Math.PI) / 360);
    const hNom = (2 * Math.atan(half(vfov) * WIDE_BASE) * 180) / Math.PI;
    const grow = 26 * (1 - Math.exp(-(aspect - WIDE_BASE) / 1.1));
    const h = Math.min(hNom + Math.min(24, grow), 128);
    const wide = (2 * Math.atan(half(h) / aspect) * 180) / Math.PI;
    // Scopes and zoomed sights (narrow angles) keep their true magnification.
    return vfov + (wide - vfov) * clamp((vfov - 30) / 20, 0, 1);
  }
  // Overlay (HUD) room kept clear at each side of a pane: the read-outs sit in the middle 2:1 of the picture,
  // not out in the far corners of a 21:9 or 32:9 screen.
  const HUD_ASPECT = 2;
  const hudInset = (w, h) => Math.max(0, Math.round((w - Math.min(w, h * HUD_ASPECT)) / 2));

  Object.assign(RH, { wideFov, hudInset, WIDE_BASE, TAU, clamp, lerp, hypot, wrapAngle, rng, rectPts, bboxOf, pointInPts, closestOnPts, circleTouches, pushOut, segHit, pointSegDist2, segCapsule });
})(globalThis.RH = globalThis.RH || {});
