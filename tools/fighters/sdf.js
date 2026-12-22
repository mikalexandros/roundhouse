// Modelling kit for the fighters (build time only; the page ships the finished meshes).
// Shapes are signed distance functions (metres, x forward, y up, z right). A garment is one such
// function, meshed on its own with surface nets, pulled onto the true surface and thinned out.
'use strict';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return (a < b ? a : b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Smooth 3D value noise, -1..1.
const PERM = (() => { const r = rng(77), a = new Float32Array(4096); for (let i = 0; i < 4096; i++) a[i] = r() * 2 - 1; return a; })();
const hash3 = (i, j, k) => PERM[(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & 4095];
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  return mix(mix(mix(hash3(i, j, k), hash3(i + 1, j, k), u), mix(hash3(i, j + 1, k), hash3(i + 1, j + 1, k), u), v),
    mix(mix(hash3(i, j, k + 1), hash3(i + 1, j, k + 1), u), mix(hash3(i, j + 1, k + 1), hash3(i + 1, j + 1, k + 1), u), v), w);
}

// ---------- shapes ----------
const sph = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
// Rotation as world-to-local rows. euler: about x, then y, then z.
function euler(rx, ry, rz) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  const R = [c * e, -c * f, d, af + be * d, ae - bf * d, -b * c, bf - ae * d, be + af * d, a * c];
  return [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
}
// Rows whose x runs along n (a surface normal) and y as near to up as it can.
function face(n, up) {
  const x = norm(n); let y = sub(up || [0, 1, 0], mul(x, dot(up || [0, 1, 0], x))); y = norm(y);
  const z = cross(x, y); return [...x, ...y, ...z];
}
const local = (m, c, x, y, z, o) => { const a = x - c[0], b = y - c[1], d = z - c[2]; if (!m) { o[0] = a; o[1] = b; o[2] = d; } else { o[0] = m[0] * a + m[1] * b + m[2] * d; o[1] = m[3] * a + m[4] * b + m[5] * d; o[2] = m[6] * a + m[7] * b + m[8] * d; } return o; };
function ell(c, r, m) {
  const o = [0, 0, 0];
  return (x, y, z) => {
    local(m, c, x, y, z, o);
    const ax = o[0] / r[0], ay = o[1] / r[1], az = o[2] / r[2], k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = ax / r[0], by = ay / r[1], bz = az / r[2], k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(r[0], r[1], r[2]);
  };
}
function box(c, h, rr, m) {
  const o = [0, 0, 0], a = h[0] - rr, b = h[1] - rr, d = h[2] - rr;
  return (x, y, z) => {
    local(m, c, x, y, z, o);
    const qx = Math.abs(o[0]) - a, qy = Math.abs(o[1]) - b, qz = Math.abs(o[2]) - d;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - rr;
  };
}
// Round cone; sq = [axis, k] flattens it along an axis by k.
function cap(a, b, ra, rb, sq) {
  const ba = sub(b, a), inv = 1 / Math.max(1e-9, dot(ba, ba)), e = sq && norm(sq[0]), k = sq && 1 / sq[1] - 1;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * ba[0] + py * ba[1] + pz * ba[2]) * inv, 0, 1);
    let vx = px - ba[0] * t, vy = py - ba[1] * t, vz = pz - ba[2] * t;
    if (e) { const q = (vx * e[0] + vy * e[1] + vz * e[2]) * k; vx += e[0] * q; vy += e[1] * q; vz += e[2] * q; }
    return Math.sqrt(vx * vx + vy * vy + vz * vz) - (ra + (rb - ra) * t);
  };
}
function tor(c, R, r, m, sx, sz) {
  const o = [0, 0, 0]; sx = sx || 1; sz = sz || 1;
  return (x, y, z) => { local(m, c, x, y, z, o); const q = Math.hypot(o[0] / sx, o[2] / sz) - R; return Math.hypot(q, o[1]) - r; };
}
// A disc or drum about local y: radius r, half height h, rounded by rr.
function drum(c, r, h, rr, m) {
  const o = [0, 0, 0];
  return (x, y, z) => { local(m, c, x, y, z, o); const q = Math.hypot(o[0], o[2]) - r + rr, w = Math.abs(o[1]) - h + rr; return Math.hypot(Math.max(q, 0), Math.max(w, 0)) + Math.min(Math.max(q, w), 0) - rr; };
}
const uni = (list, k) => (x, y, z) => { let d = list[0](x, y, z); for (let i = 1; i < list.length; i++) d = smin(d, list[i](x, y, z), k || 0); return d; };
const cut = (a, b, k) => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k || 0);
const both = (a, b, k) => (x, y, z) => smax(a(x, y, z), b(x, y, z), k || 0);
const grow = (a, r) => (x, y, z) => a(x, y, z) - r;
// What lies under the plane n.p = w.
const under = (n, w) => { w /= len(n); n = norm(n); return (x, y, z) => n[0] * x + n[1] * y + n[2] * z - w; };
const mirror = (f) => (x, y, z) => f(x, y, Math.abs(z));

// Catmull-Rom through rows of numbers keyed by their first entry.
function rows(R) {
  return (v, o) => {
    let i = 0; while (i < R.length - 2 && v > R[i + 1][0]) i++;
    const b = R[i], c = R[i + 1], a = R[Math.max(0, i - 1)], e = R[Math.min(R.length - 1, i + 2)];
    const h = c[0] - b[0], t = clamp((v - b[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
    for (let j = 1; j < b.length; j++) {
      const m0 = i ? (c[j] - a[j]) / (c[0] - a[0]) * h : c[j] - b[j], m1 = i < R.length - 2 ? (e[j] - b[j]) / (e[0] - b[0]) * h : c[j] - b[j];
      o[j] = (2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[j] + (t3 - t2) * m1;
    }
    return o;
  };
}
// A body standing along y with a superellipse section. Rows: [y, cx, front, back, side, n].
// fold(y, th, x, z) pushes the surface out.
function loft(R, fold, cap) {
  const at = rows(R), o = [0, 0, 0, 0, 0, 0], y0 = R[0][0], y1 = R[R.length - 1][0], ck = cap === undefined ? 0.02 : cap;
  const f = (x, y, z) => {
    at(y, o);
    const dx = x - o[1], a = dx > 0 ? o[2] : o[3], n = o[5], r = Math.hypot(dx, z);
    const q = Math.pow(Math.pow(Math.abs(dx) / a, n) + Math.pow(Math.abs(z) / o[4], n), 1 / n);
    let d = q > 1e-6 ? r - r / q : -Math.min(a, o[4]);
    if (fold && d < 0.05 && d > -0.05) d -= fold(y, Math.atan2(z, dx), x, z);
    return smax(smax(d, y - y1, ck), y0 - y, ck);
  };
  return f;
}
// A limb along a bent line of joints. rad rows: [s (metres from the start), front, back, out, in].
// front is where ref points; out is away from the body (side * z). fold(s, th) pushes the surface out;
// th runs from the front (0) through out (pi/2) to the back (pi).
function limb(P, ref, side, rad, fold, bend) {
  // The line is rounded at its joints so the section never creases there.
  const pts = [], N = 40, seg = [], L = [];
  const curve = (u) => { const n = P.length - 1, i = Math.min(n - 1, Math.floor(u * n)), t = u * n - i; return lerp(P[i], P[i + 1], t); };
  void bend;
  for (let i = 0; i <= N; i++) { let q = [0, 0, 0], w = 0; for (let k = -2; k <= 2; k++) { const g = Math.exp(-k * k * 0.4); q = add(q, mul(curve(clamp((i + k * Math.min(1, i / 2, (N - i) / 2)) / N, 0, 1)), g)); w += g; } pts.push(mul(q, 1 / w)); }
  L.push(0); for (let i = 1; i <= N; i++) { seg.push(sub(pts[i], pts[i - 1])); L.push(L[i - 1] + len(seg[i - 1])); }
  const at = rows(rad), o = [0, 0, 0, 0, 0], total = L[N];
  const fr = seg.map((d) => { const y = norm(d); const x = norm(sub(ref, mul(y, dot(ref, y)))); let z = cross(x, y); if (z[2] * side < 0) z = mul(z, -1); return { x, y, z }; });
  const probe = (x, y, z, R) => {
    let bi = 0, bt = 0, bd = 1e9;
    for (let i = 0; i < N; i++) {
      const a = pts[i], s = seg[i], px = x - a[0], py = y - a[1], pz = z - a[2];
      let t = (px * s[0] + py * s[1] + pz * s[2]) / (s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
      t = i === 0 && t < 0 ? t : i === N - 1 && t > 1 ? t : clamp(t, 0, 1);
      const vx = px - s[0] * t, vy = py - s[1] * t, vz = pz - s[2] * t, d = vx * vx + vy * vy + vz * vz;
      if (d < bd) { bd = d; bi = i; bt = t; }
    }
    const F = fr[bi], F2 = fr[Math.min(N - 1, bi + 1)], a = pts[bi], s = seg[bi], w = clamp(bt, 0, 1) * 0.999;
    const v = [x - a[0] - s[0] * bt, y - a[1] - s[1] * bt, z - a[2] - s[2] * bt];
    R.u = dot(v, F.x) * (1 - w) + dot(v, F2.x) * w; R.w = dot(v, F.z) * (1 - w) + dot(v, F2.z) * w;
    R.s = L[bi] + (L[bi + 1] - L[bi]) * bt; R.r = Math.sqrt(bd);
    return R;
  };
  const R = {};
  const f = (x, y, z) => {
    probe(x, y, z, R);
    at(clamp(R.s, 0, total), o);
    const a = R.u > 0 ? o[1] : o[2], b = R.w > 0 ? o[3] : o[4], q = Math.hypot(R.u / a, R.w / b);
    let d = q > 1e-6 ? R.r - R.r / q : -Math.min(a, b);
    if (fold && d < 0.05 && d > -0.05) d -= fold(R.s, Math.atan2(R.w, R.u), x, y, z);
    return smax(smax(d, R.s - total, 0.012), -R.s, 0.03);
  };
  f.probe = probe; f.total = total; f.pts = pts; f.L = L;
  f.at = (s) => { let i = 0; while (i < N - 1 && s > L[i + 1]) i++; return lerp(pts[i], pts[i + 1], (s - L[i]) / (L[i + 1] - L[i])); };
  f.frame = (s) => { let i = 0; while (i < N - 1 && s > L[i + 1]) i++; return fr[i]; };
  return f;
}

// ---------- cloth ----------
// Folds of a sleeve or trouser leg: each a ridge with a sharp valley beside it, running part of the way
// round and climbing as it goes. list: { s, th, span, amp, w, slant }.
function folds(list) {
  const L = list.map((f) => ({ ...f, reach: (f.w + Math.abs(f.slant || 0)) * 3 + 0.01 }));
  return (s, th) => {
    let d = 0;
    for (const f of L) {
      if (Math.abs(s - f.s) > f.reach) continue;
      let a = th - f.th; a -= Math.PI * 2 * Math.round(a / (Math.PI * 2));
      const q = Math.abs(a) / f.span; if (q >= 1) continue;
      const win = (1 - q * q) * (1 - q * q), u = (s - f.s - (f.slant || 0) * a - (f.arc || 0) * a * a) / f.w;
      // A round ridge, and a narrower, deeper crease just under it.
      d += f.amp * win * (Math.exp(-u * u) - 0.75 * Math.exp(-(u + 1.25) * (u + 1.25) * 2.4));
    }
    return d;
  };
}
// A patch of cloth lying on base: off thick, inside the outline rim (a distance in its own plane).
const patch = (base, off, rim, k) => { const f = (x, y, z) => smax(base(x, y, z) - off, rim(x, y, z), k === undefined ? 0.005 : k); f.cover = 1; return f; };
// Outline of a rounded rectangle seen along a direction. m: rows (x along the view).
function rect(c, hy, hz, r, m) {
  const o = [0, 0, 0];
  return (x, y, z) => { local(m, c, x, y, z, o); const a = Math.abs(o[1]) - hy + r, b = Math.abs(o[2]) - hz + r; return smax(Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r, -o[0] - 0.03, 0); };
}
// Band between two planes a distance apart.
const slab = (n, w, half) => { n = norm(n); return (x, y, z) => Math.abs(n[0] * x + n[1] * y + n[2] * z - w) - half; };

// First point on f going from a along dir.
function hit(f, a, dir) {
  dir = norm(dir); let t = 0.5;
  for (let i = 0; i < 900 && f(a[0] + dir[0] * t, a[1] + dir[1] * t, a[2] + dir[2] * t) > 0; i++) t -= 0.0008;
  const p = add(a, mul(dir, t)); return { p, n: grad(f, p[0], p[1], p[2], 0.004) };
}
function grad(f, x, y, z, e) { return norm([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]); }

// ---------- meshing ----------
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
// slack: how far the shape's distances may overshoot (blocks further off than that are skipped).
function mesh(f, lo, hi, h, slack) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 2, ny = Math.ceil((hi[1] - lo[1]) / h) + 2, nz = Math.ceil((hi[2] - lo[2]) / h) + 2;
  const V = new Float32Array(nx * ny * nz), exact = new Uint8Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  const BS = 4, reach = BS * 0.5 * Math.sqrt(3) * h * (slack || 3) + h;
  for (let bk = 0; bk < nz - 1; bk += BS) for (let bj = 0; bj < ny - 1; bj += BS) for (let bi = 0; bi < nx - 1; bi += BS) {
    const ci = Math.min(bi + BS, nx - 1), cj = Math.min(bj + BS, ny - 1), ck = Math.min(bk + BS, nz - 1);
    const dc = f(lo[0] + (bi + ci) * 0.5 * h, lo[1] + (bj + cj) * 0.5 * h, lo[2] + (bk + ck) * 0.5 * h), far = Math.abs(dc) > reach;
    for (let k = bk; k <= ck; k++) for (let j = bj; j <= cj; j++) for (let i = bi; i <= ci; i++) {
      const q = id(i, j, k); if (exact[q]) continue;
      if (far) { V[q] = dc; continue; }
      V[q] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); exact[q] = 1;
    }
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const v = V[id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]; cv[c] = v; if (v < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of EDGES) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
    }
    cell[id(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  const quads = [], quad = (a, b, c, d) => { if (a >= 0 && b >= 0 && c >= 0 && d >= 0) quads.push(a, b, c, d); };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = V[id(i, j, k)] < 0;
    if (i < nx - 1 && j > 0 && k > 0 && (V[id(i + 1, j, k)] < 0) !== v) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)]);
    if (j < ny - 1 && i > 0 && k > 0 && (V[id(i, j + 1, k)] < 0) !== v) quad(cell[id(i - 1, j, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i - 1, j, k)]);
    if (k < nz - 1 && i > 0 && j > 0 && (V[id(i, j, k + 1)] < 0) !== v) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)]);
  }
  const nv = pos.length / 3, P = new Float64Array(pos), N = new Float32Array(nv * 3), e = h * 0.35;
  for (let v = 0; v < nv; v++) {
    let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], g = [0, 0, 1];
    for (let it = 0; it < 3; it++) {
      const d = f(x, y, z), gx = (f(x + e, y, z) - f(x - e, y, z)) / (2 * e), gy = (f(x, y + e, z) - f(x, y - e, z)) / (2 * e), gz = (f(x, y, z + e) - f(x, y, z - e)) / (2 * e), l = Math.hypot(gx, gy, gz) || 1;
      g = [gx / l, gy / l, gz / l];
      const st = clamp(d / Math.max(0.4, l), -h * 0.5, h * 0.5);
      if (it < 2) { x -= g[0] * st; y -= g[1] * st; z -= g[2] * st; }
    }
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; N.set(g, v * 3);
  }
  const T = [], L2 = (a, c) => (P[a * 3] - P[c * 3]) ** 2 + (P[a * 3 + 1] - P[c * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[c * 3 + 2]) ** 2;
  const tri = (a, b, c) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], wx = P[c * 3] - P[a * 3], wy = P[c * 3 + 1] - P[a * 3 + 1], wz = P[c * 3 + 2] - P[a * 3 + 2];
    const s = (uy * wz - uz * wy) * (N[a * 3] + N[b * 3] + N[c * 3]) + (uz * wx - ux * wz) * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + (ux * wy - uy * wx) * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
    if (s < 0) T.push(a, c, b); else T.push(a, b, c);
  };
  for (let q = 0; q < quads.length; q += 4) { const [a, b, c, d] = [quads[q], quads[q + 1], quads[q + 2], quads[q + 3]]; if (L2(a, c) < L2(b, d)) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); } }
  return { P, N, T };
}

// Quadric-error thinning by half-edge collapse: every vertex that stays keeps its place and normal, so the
// coarser versions for far away index the very same vertices. dens(v) > 1 keeps more around a vertex.
// targets: falling triangle counts; returns one index list per target.
// m.cls marks the vertices on a seam line: those only ever slide along it (m.on(x, y, z): distance to the line),
// so a line of stitches stays exactly where it was drawn.
function thin(m, targets, dens) {
  const { P, N } = m, T = Int32Array.from(m.T), nv = P.length / 3, nf = T.length / 3, out = [];
  const Q = new Float64Array(nv * 10), vf = Array.from({ length: nv }, () => []), fn = new Float64Array(nf * 3);
  const fnorm = (a, b, c, o) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], wx = P[c * 3] - P[a * 3], wy = P[c * 3 + 1] - P[a * 3 + 1], wz = P[c * 3 + 2] - P[a * 3 + 2];
    o[0] = uy * wz - uz * wy; o[1] = uz * wx - ux * wz; o[2] = ux * wy - uy * wx; o[4] = Math.max(ux * ux + uy * uy + uz * uz, wx * wx + wy * wy + wz * wz);
    const l = (o[3] = Math.hypot(o[0], o[1], o[2]) || 1e-12); o[0] /= l; o[1] /= l; o[2] /= l; return o;
  };
  const F = [0, 0, 0, 0, 0], W = new Float64Array(nv);
  for (let v = 0; v < nv; v++) W[v] = dens ? dens(v) : 1;
  for (let f = 0; f < nf; f++) {
    const a = T[f * 3], b = T[f * 3 + 1], c = T[f * 3 + 2]; fnorm(a, b, c, F);
    const [x, y, z, l] = F; fn[f * 3] = x; fn[f * 3 + 1] = y; fn[f * 3 + 2] = z;
    const d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]), q = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
    for (const v of [a, b, c]) { vf[v].push(f); for (let j = 0; j < 10; j++) Q[v * 10 + j] += q[j] * l * W[v]; }
  }
  const edge = new Map(), lock = new Uint8Array(nv), kf = (a, b) => (a < b ? a * nv + b : b * nv + a);
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) { const e = kf(T[f * 3 + k], T[f * 3 + (k + 1) % 3]); edge.set(e, (edge.get(e) || 0) + 1); }
  for (const [e, n] of edge) if (n !== 2) { lock[Math.floor(e / nv)] = 1; lock[e % nv] = 1; }
  let cls = m.cls;
  const cost = (u, v) => {
    if (cls && cls[u] && (!cls[v] || m.on((P[u * 3] + P[v * 3]) / 2, (P[u * 3 + 1] + P[v * 3 + 1]) / 2, (P[u * 3 + 2] + P[v * 3 + 2]) / 2) > 0.0022)) return 1e9;
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], q = (j) => Q[u * 10 + j] + Q[v * 10 + j];
    const e = q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
    // Long edges and turning normals cost a little too: the shading keeps its shape.
    const l2 = (P[u * 3] - x) ** 2 + (P[u * 3 + 1] - y) ** 2 + (P[u * 3 + 2] - z) ** 2, nd = 1 - (N[u * 3] * N[v * 3] + N[u * 3 + 1] * N[v * 3 + 1] + N[u * 3 + 2] * N[v * 3 + 2]);
    return Math.max(0, e) + l2 * (nd * 1.2e-3 + l2 * 0.012) * W[u];
  };
  let cap = 1 << 20, n = 0, hc = new Float64Array(cap), hu = new Int32Array(cap), hv = new Int32Array(cap), hs = new Float64Array(cap);
  const ver = new Uint32Array(nv), stampOf = (u, v) => ver[u] * 1048576 + ver[v];
  const push = (c, u, v, s) => {
    if (n === cap) { cap *= 2; const g = (A, B) => { B.set(A); return B; }; hc = g(hc, new Float64Array(cap)); hu = g(hu, new Int32Array(cap)); hv = g(hv, new Int32Array(cap)); hs = g(hs, new Float64Array(cap)); }
    let i = n++;
    while (i > 0) { const p = (i - 1) >> 1; if (hc[p] <= c) break; hc[i] = hc[p]; hu[i] = hu[p]; hv[i] = hv[p]; hs[i] = hs[p]; i = p; }
    hc[i] = c; hu[i] = u; hv[i] = v; hs[i] = s;
  };
  const pop = () => {
    const c = hc[--n], u = hu[n], v = hv[n], s = hs[n]; let i = 0;
    for (;;) { let k = i * 2 + 1; if (k >= n) break; if (k + 1 < n && hc[k + 1] < hc[k]) k++; if (hc[k] >= c) break; hc[i] = hc[k]; hu[i] = hu[k]; hv[i] = hv[k]; hs[i] = hs[k]; i = k; }
    hc[i] = c; hu[i] = u; hv[i] = v; hs[i] = s;
  };
  const consider = (a, b) => { const x = lock[a] && !lock[b] ? 1e9 : cost(a, b), y = lock[b] && !lock[a] ? 1e9 : cost(b, a); if (x >= 1e9 && y >= 1e9) return; if (x <= y) push(x, a, b, stampOf(a, b)); else push(y, b, a, stampOf(b, a)); };
  for (const e of edge.keys()) consider(Math.floor(e / nv), e % nv);
  const alive = new Uint8Array(nf).fill(1), dead = new Uint8Array(nv), NU = new Set(), NV = new Set();
  const nb = (v, o) => { o.clear(); for (const f of vf[v]) if (alive[f]) for (let k = 0; k < 3; k++) if (T[f * 3 + k] !== v) o.add(T[f * 3 + k]); return o; };
  let faces = nf;
  for (const target of targets) {
    while (faces > target && n) {
      const u = hu[0], v = hv[0], s = hs[0]; pop();
      if (dead[u] || dead[v] || s !== stampOf(u, v)) continue;
      nb(u, NU); if (!NU.has(v)) continue; nb(v, NV);
      let common = 0; for (const w of NU) if (NV.has(w)) common++;
      // The rim of a cut may slide along the rim, and only there.
      let shared = 0; for (const f of vf[u]) if (alive[f] && (T[f * 3] === v || T[f * 3 + 1] === v || T[f * 3 + 2] === v)) shared++;
      if (common !== shared || (lock[u] ? shared !== 1 : shared !== 2)) continue;
      let ok = true;
      // No edge may bridge two seams: everything between them would read as seam.
      if (cls && cls[v]) for (const w of NU) if (w !== v && cls[w] && !NV.has(w) && m.on((P[w * 3] + P[v * 3]) / 2, (P[w * 3 + 1] + P[v * 3 + 1]) / 2, (P[w * 3 + 2] + P[v * 3 + 2]) / 2) > 0.0022) { ok = false; break; }
      if (!ok) continue;
      for (const f of vf[u]) {
        if (!alive[f]) continue;
        const a = T[f * 3], b = T[f * 3 + 1], c = T[f * 3 + 2];
        if (a === v || b === v || c === v) continue;
        fnorm(a === u ? v : a, b === u ? v : b, c === u ? v : c, F);
        if (F[3] < 1e-13 || F[0] * fn[f * 3] + F[1] * fn[f * 3 + 1] + F[2] * fn[f * 3 + 2] < 0.3 || F[3] / F[4] < 0.1) { ok = false; break; }
      }
      if (!ok) continue;
      for (const f of vf[u]) {
        if (!alive[f]) continue;
        let gone = false;
        for (let k = 0; k < 3; k++) if (T[f * 3 + k] === v) gone = true;
        if (gone) { alive[f] = 0; faces--; continue; }
        for (let k = 0; k < 3; k++) if (T[f * 3 + k] === u) T[f * 3 + k] = v;
        vf[v].push(f); fnorm(T[f * 3], T[f * 3 + 1], T[f * 3 + 2], F); fn[f * 3] = F[0]; fn[f * 3 + 1] = F[1]; fn[f * 3 + 2] = F[2];
      }
      dead[u] = 1; for (let j = 0; j < 10; j++) Q[v * 10 + j] += Q[u * 10 + j];
      ver[v]++; vf[v] = vf[v].filter((f) => alive[f]);
      nb(v, NV); for (const w of NV) consider(v, w);
    }
    const idx = []; for (let f = 0; f < nf; f++) if (alive[f]) idx.push(T[f * 3], T[f * 3 + 1], T[f * 3 + 2]);
    out.push(idx);
    // From further off nobody can follow a seam: the rest of the thinning is free to cross them.
    if (cls) { cls = null; n = 0; const E = new Set(); for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) E.add(kf(idx[i + k], idx[i + (k + 1) % 3])); for (const e of E) consider(Math.floor(e / nv), e % nv); }
  }
  return out;
}

module.exports = { clamp, smooth, mix, smin, smax, add, sub, mul, dot, len, norm, cross, lerp, rng, noise, sph, ell, box, cap, tor, drum, uni, cut, both, grow, under, mirror, rows, loft, limb, folds, patch, rect, slab, hit, grad, euler, face, local, mesh, thin };
