// The Leader's statue on the army base: one skinned bronze figure instead of a kit of balls and tubes.
//
// The cloth (coat, sleeves, cape, collar, lapels, cap) is modelled as smooth parametric surfaces with real
// thickness: every edge is a rolled rim, every overlap (the coat's front flap, the cuffs, the lapels) sits
// on top of what is under it instead of passing through it. The compact organic parts (head, hands, boots)
// are sculpted from distance shapes with RH.sculpt's mesher. Everything is skinned to the joints that
// src/leaderview.js poses, so the sleeves bend at the elbow, the coat swings from the belt, and no joint
// shows. Built in the rest pose (arms hanging straight down, legs straight), then posed.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  // Smoothstep from a to b (a may be larger than b).
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.sqrt(dot(a, a));
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const gauss = (x, w) => Math.exp(-(x * x) / (w * w));

  // Catmull-Rom through rows of numbers; t runs 0..rows-1.
  function key(K, t) {
    const n = K.length, i = clamp(Math.floor(t), 0, n - 2), f = clamp(t - i, 0, 1);
    const p0 = K[Math.max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(n - 1, i + 2)];
    const f2 = f * f, f3 = f2 * f, out = new Array(p1.length);
    for (let c = 0; c < p1.length; c++) {
      out[c] = 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * f + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * f2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * f3);
    }
    return out;
  }
  // n+1 values from a to b.
  const span = (n, a, b) => { const o = []; for (let i = 0; i <= n; i++) o.push(a + (b - a) * i / n); return o; };
  // n values round a full turn from a (a closed loop: no repeat of the first).
  const turn = (n, a) => { const o = []; for (let i = 0; i < n; i++) o.push((a || 0) + TAU * i / n); return o; };
  // Extra samples packed round some values, merged and sorted.
  function refine(list, at, half, n) {
    const o = list.slice();
    for (const c of at) for (let i = 0; i <= n; i++) o.push(c - half + 2 * half * i / n);
    o.sort((a, b) => a - b);
    return o.filter((v, i) => i === 0 || v - o[i - 1] > 1e-6);
  }
  // Value noise in 3D, for the bronze's mottling.
  const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    let r = 0;
    for (let c = 0; c < 8; c++) {
      const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1;
      r += hash3(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
    }
    return r;
  }
  const fbm = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.15;

  // Euler XYZ rotation as world-to-local rows (the form RH.sculpt's shapes take).
  function euler(rx, ry, rz) {
    const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
    const ae = a * e, af = a * f, be = b * e, bf = b * f;
    const R = [c * e, -c * f, d, af + be * d, ae - bf * d, -b * c, bf - ae * d, be + af * d, a * c];
    return [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
  }

  // ---------- parts ----------
  // A part is one closed surface: positions, triangles, optional normals, and per-vertex data (aux) that
  // its weight function may use. Weights are worked out from the rest pose position.
  class Part {
    constructor(w, mat) { this.p = []; this.i = []; this.aux = []; this.w = w; this.mat = mat || 0; this.n = null; this.fixed = false; }
    v(p, aux) { this.p.push(p[0], p[1], p[2]); this.aux.push(aux || null); return this.p.length / 3 - 1; }
    at(i) { return [this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]]; }
    // A triangle turned to face ex (when given).
    tri(a, b, c, ex) {
      if (ex) {
        const A = this.at(a), n = cross(sub(this.at(b), A), sub(this.at(c), A));
        if (dot(n, ex) < 0) { this.i.push(a, c, b); return; }
      }
      this.i.push(a, b, c);
    }
    quad(a, b, c, d, ex) { this.tri(a, b, c, ex); this.tri(a, c, d, ex); }
  }

  // A surface closed round u (a loft: us is a loop, vs open). Ends close where the surface pinches to a
  // point. Faces are turned outward afterwards by the sign of the enclosed volume.
  function loft(part, us, vs, f) {
    const nu = us.length, nv = vs.length, id = [];
    for (let j = 0; j < nv; j++) { const row = (id[j] = []); for (let i = 0; i < nu; i++) row.push(part.v(f(us[i], vs[j]), [us[i], vs[j]])); }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu; i++) {
      const i2 = (i + 1) % nu;
      part.quad(id[j][i], id[j][i2], id[j + 1][i2], id[j + 1][i]);
    }
    part.closed = true;
    return id;
  }

  // A sheet with thickness: f(u, v) is the outside face, the inside lies t behind it (away from the side
  // inward() points to), and every open border is a rounded rim. closedU makes a ring (rims only at the
  // two ends of v).
  function shell(part, us, vs, f, t, opts) {
    opts = opts || {};
    const closedU = !!opts.closedU, R = opts.rim || 4;
    const nu = us.length, nv = vs.length;
    const O = [];
    for (let j = 0; j < nv; j++) { const row = (O[j] = []); for (let i = 0; i < nu; i++) row.push(f(us[i], vs[j])); }
    const iw = (i) => (closedU ? (i + nu) % nu : clamp(i, 0, nu - 1));
    // Grid normals (du x dv), all turned to point away from the inside.
    const N = [];
    for (let j = 0; j < nv; j++) {
      N[j] = [];
      for (let i = 0; i < nu; i++) {
        const du = sub(O[j][iw(i + 1)], O[j][iw(i - 1)]), dv = sub(O[clamp(j + 1, 0, nv - 1)][i], O[clamp(j - 1, 0, nv - 1)][i]);
        N[j][i] = norm(cross(du, dv));
      }
    }
    const cj = nv >> 1, ci = nu >> 1;
    const inward = opts.inward ? opts.inward(O[cj][ci]) : mul(O[cj][ci], -1);
    const sgn = dot(N[cj][ci], inward) > 0 ? -1 : 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) N[j][i] = mul(N[j][i], sgn);
    const oid = [], iid = [];
    for (let j = 0; j < nv; j++) {
      oid[j] = []; iid[j] = [];
      for (let i = 0; i < nu; i++) {
        const aux = [us[i], vs[j]];
        oid[j].push(part.v(O[j][i], aux));
        iid[j].push(part.v(sub(O[j][i], mul(N[j][i], t)), aux));
      }
    }
    const cu = closedU ? nu : nu - 1;
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < cu; i++) {
      const i2 = (i + 1) % nu;
      const ex = norm(add(add(N[j][i], N[j][i2]), add(N[j + 1][i2], N[j + 1][i])));
      part.quad(oid[j][i], oid[j][i2], oid[j + 1][i2], oid[j + 1][i], ex);
      part.quad(iid[j][i], iid[j][i2], iid[j + 1][i2], iid[j + 1][i], mul(ex, -1));
    }
    // The border loops, each vertex with its outward edge direction (away from its inside neighbour).
    const loops = [];
    if (closedU) {
      for (const j of [0, nv - 1]) { const L = []; for (let i = 0; i < nu; i++) L.push([i, j]); loops.push(L); }
    } else {
      const L = [];
      for (let i = 0; i < nu; i++) L.push([i, 0]);
      for (let j = 1; j < nv; j++) L.push([nu - 1, j]);
      for (let i = nu - 2; i >= 0; i--) L.push([i, nv - 1]);
      for (let j = nv - 2; j >= 1; j--) L.push([0, j]);
      loops.push(L);
    }
    for (const L of loops) {
      const rows = [];
      const E = L.map(([i, j]) => {
        const ii = closedU ? i : i === 0 ? 1 : i === nu - 1 ? nu - 2 : i;
        const jj = j === 0 ? 1 : j === nv - 1 ? nv - 2 : j;
        const out = sub(O[j][i], O[jj][ii]), n = N[j][i];
        return norm(sub(out, mul(n, dot(out, n))));
      });
      for (let r = 0; r <= R; r++) {
        rows.push(L.map(([i, j], k) => {
          if (r === 0) return oid[j][i];
          if (r === R) return iid[j][i];
          const th = Math.PI * r / R, n = N[j][i];
          const p = add(sub(O[j][i], mul(n, t / 2)), add(mul(n, (t / 2) * Math.cos(th)), mul(E[k], (t / 2) * Math.sin(th))));
          return part.v(p, [us[i], vs[j]]);
        }));
      }
      const m = L.length;
      for (let r = 0; r < R; r++) for (let k = 0; k < m; k++) {
        const k2 = (k + 1) % m;
        const [i, j] = L[k], th = Math.PI * (r + 0.5) / R;
        const ex = add(mul(N[j][i], Math.cos(th)), mul(E[k], Math.sin(th)));
        part.quad(rows[r][k], rows[r][k2], rows[r + 1][k2], rows[r + 1][k], ex);
      }
    }
    part.fixed = true;
  }

  // A tube swept along a path p(s), s in [0, 1], with an elliptical section rx (along side) by ry (along
  // up), both functions of s; the ends close in round caps. up(s) gives the section's reference direction.
  function tube(part, n, m, path, rx, ry, up, closedPath) {
    const P = [], T = [];
    for (let k = 0; k <= m; k++) P.push(path(k / m));
    for (let k = 0; k <= m; k++) {
      const a = closedPath ? P[(k - 1 + m) % m] : P[Math.max(0, k - 1)], b = closedPath ? P[(k + 1) % m] : P[Math.min(m, k + 1)];
      T.push(norm(sub(b, a)));
    }
    const us = turn(n), ids = [];
    const ring = (k, scale, shift) => {
      const s = k / m, t = T[k];
      let u = up ? up(s) : [0, 1, 0];
      u = sub(u, mul(t, dot(u, t)));
      if (len(u) < 1e-6) u = Math.abs(t[1]) < 0.9 ? cross(t, [0, 1, 0]) : cross(t, [1, 0, 0]);
      u = norm(u);
      const side = cross(t, u);
      return us.map((a) => part.v(add(add(P[k], mul(t, shift || 0)), add(mul(side, Math.cos(a) * rx(s) * scale), mul(u, Math.sin(a) * ry(s) * scale))), [s, a]));
    };
    const caps = closedPath ? 0 : 3;
    // Round caps: rings shrinking past each end.
    if (caps) for (let c = caps; c >= 1; c--) { const th = (c / (caps + 1)) * Math.PI / 2; ids.push(ring(0, Math.cos(th), -Math.sin(th) * Math.min(rx(0), ry(0)))); }
    const pole0 = caps ? part.v(sub(P[0], mul(T[0], Math.min(rx(0), ry(0)))), [0, 0]) : -1;
    for (let k = 0; k <= (closedPath ? m - 1 : m); k++) ids.push(ring(k, 1, 0));
    if (caps) for (let c = 1; c <= caps; c++) { const th = (c / (caps + 1)) * Math.PI / 2; ids.push(ring(m, Math.cos(th), Math.sin(th) * Math.min(rx(1), ry(1)))); }
    const pole1 = caps ? part.v(add(P[m], mul(T[m], Math.min(rx(1), ry(1)))), [1, 0]) : -1;
    const rowsN = ids.length;
    for (let j = 0; j < (closedPath ? rowsN : rowsN - 1); j++) {
      const j2 = (j + 1) % rowsN;
      for (let i = 0; i < n; i++) { const i2 = (i + 1) % n; part.quad(ids[j][i], ids[j][i2], ids[j2][i2], ids[j2][i]); }
    }
    if (caps) for (let i = 0; i < n; i++) { const i2 = (i + 1) % n; part.tri(pole0, ids[0][i2], ids[0][i]); part.tri(pole1, ids[rowsN - 1][i], ids[rowsN - 1][i2]); }
    part.closed = true;
  }

  // A rounded slab or dome (a superellipsoid) at c, with half sizes a (along X), b (along Y), h (along Z)
  // in the frame X, Y, Z. e1 shapes the profile (small: flat top, sharp-ish rim), e2 the outline.
  function blob(part, c, X, Y, Z, a, b, h, e1, e2, nu, nv) {
    nu = nu || 20; nv = nv || 12;
    const sp = (w, e) => Math.sign(w) * Math.pow(Math.abs(w), e);
    const us = turn(nu), vs = span(nv, -Math.PI / 2, Math.PI / 2);
    loft(part, us, vs, (u, v) => {
      const cv = sp(Math.cos(v), e1), sv = sp(Math.sin(v), e1);
      const x = a * cv * sp(Math.cos(u), e2), y = b * cv * sp(Math.sin(u), e2), z = h * sv;
      return add(c, add(add(mul(X, x), mul(Y, y)), mul(Z, z)));
    });
  }

  // Joins coincident vertices and drops triangles that collapse.
  function weld(part) {
    const map = new Map(), remap = new Int32Array(part.p.length / 3), P = [], A = [];
    for (let i = 0; i < remap.length; i++) {
      const x = part.p[i * 3], y = part.p[i * 3 + 1], z = part.p[i * 3 + 2];
      const k = Math.round(x * 2e5) + ',' + Math.round(y * 2e5) + ',' + Math.round(z * 2e5);
      let j = map.get(k);
      if (j === undefined) { j = P.length / 3; map.set(k, j); P.push(x, y, z); A.push(part.aux[i]); }
      remap[i] = j;
    }
    const I = [];
    for (let t = 0; t < part.i.length; t += 3) {
      const a = remap[part.i[t]], b = remap[part.i[t + 1]], c = remap[part.i[t + 2]];
      if (a !== b && b !== c && a !== c) I.push(a, b, c);
    }
    part.p = P; part.i = I; part.aux = A;
  }
  function orient(part) {
    if (!part.closed || part.fixed) return;
    let vol = 0;
    const P = part.p, I = part.i;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
    }
    if (vol < 0) for (let t = 0; t < I.length; t += 3) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; }
  }
  function normals(part) {
    if (part.n) return;
    const P = part.p, I = part.i, N = new Float64Array(P.length);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
    }
    for (let q = 0; q < N.length; q += 3) { const l = Math.hypot(N[q], N[q + 1], N[q + 2]) || 1; N[q] /= l; N[q + 1] /= l; N[q + 2] /= l; }
    part.n = Array.from(N);
  }

  // A sculpt (RH.sculpt's distance shapes) meshed into a part, in place.
  // Meshed fine, then thinned to keep tris triangles where the shape needs them.
  function sculpted(S, h, w, map, keep) {
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of S.prims) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.lo[i] - p.k - h * 3); hi[i] = Math.max(hi[i], p.hi[i] + p.k + h * 3); }
    const M = RH.sculpt.mesh(S, lo, hi, h);
    const verts = [];
    for (let i = 0; i < M.pos.length; i += 3) verts.push({ p: [M.pos[i], M.pos[i + 1], M.pos[i + 2]], n: [M.nor[i], M.nor[i + 1], M.nor[i + 2]], mat: 0 });
    let pc = { verts, tris: Array.from(M.tris) };
    if (keep && RH.sculpt.decimate) pc = RH.sculpt.decimate(pc, keep);
    const part = new Part(w);
    part.n = []; part.cav = [];
    // Hollowness from the distance field's Laplacian: smooth, whatever the triangles look like.
    const e = 0.006, b = 0.1, rho = 0.014;
    for (const v of pc.verts) {
      part.v(map ? map(v.p) : v.p); part.n.push(v.n[0], v.n[1], v.n[2]);
      const [x, y, z] = v.p, d0 = S.dist(x, y, z, b);
      const lap = (S.dist(x + e, y, z, b) + S.dist(x - e, y, z, b) + S.dist(x, y + e, z, b) + S.dist(x, y - e, z, b) + S.dist(x, y, z + e, b) + S.dist(x, y, z - e, b) - 6 * d0) / (e * e);
      part.cav.push(clamp(-lap * rho / 4, -0.5, 0.5));
    }
    part.i = pc.tris.slice();
    return part;
  }

  // ---------- the figure ----------
  // Figure units: metres of a 1.85 m man, feet on y = 0, facing +z; his right is -x.
  // Joints in the rest pose (they match src/leaderview.js): pelvis 0.95, hips x +-0.14, knees 0.50,
  // ankles 0.08; waist pivot 1.0; shoulders x +-0.235 at 1.46; elbows 1.16; wrists 0.875; neck 1.59.

  // The coat's upper body: superellipse sections (y, half width, front depth, back depth, squareness, z shift).
  const BOD = [
    [0.925, 0.000, 0.000, 0.000, 2.2, 0.000],
    [0.940, 0.165, 0.128, 0.130, 2.2, 0.000],
    [0.960, 0.186, 0.146, 0.148, 2.3, 0.000],
    [1.030, 0.190, 0.150, 0.152, 2.3, 0.000],
    [1.130, 0.205, 0.163, 0.156, 2.4, 0.000],
    [1.240, 0.227, 0.181, 0.162, 2.5, 0.004],
    [1.340, 0.247, 0.189, 0.166, 2.6, 0.006],
    [1.420, 0.262, 0.177, 0.164, 2.7, 0.000],
    [1.480, 0.270, 0.150, 0.150, 2.9, -0.010],
    [1.515, 0.248, 0.120, 0.126, 3.0, -0.014],
    [1.540, 0.190, 0.097, 0.106, 2.8, -0.015],
    [1.557, 0.126, 0.084, 0.090, 2.4, -0.015],
    [1.569, 0.088, 0.075, 0.079, 2.1, -0.015],
    [1.577, 0.000, 0.000, 0.000, 2.0, -0.015],
  ];
  const FRONT_EDGE = -0.45; // where the coat's top (left) front panel ends, on his right side
  const sp = (w, e) => Math.sign(w) * Math.pow(Math.abs(w), e);
  // Point of a superellipse section at angle phi (0 = front, +pi/2 = his left).
  function secPt(phi, W, Df, Db, n, zc) {
    const s = Math.sin(phi), c = Math.cos(phi), e = 2 / n;
    return [Math.max(0, W) * sp(s, e), zc + Math.max(0, c >= 0 ? Df : Db) * sp(c, e)];
  }
  function secN(phi, W, Df, Db, n, zc) {
    const a = secPt(phi - 0.002, W, Df, Db, n, zc), b = secPt(phi + 0.002, W, Df, Db, n, zc);
    const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
    return [-tz / l, 0, tx / l];
  }
  // Rows at key position t; y rises with t.
  const bodRow = (t) => key(BOD, t);
  // The coat's overlap: the top panel stands a little proud of the one under it, from its edge round
  // to his left side, fading out at the back.
  const overlap = (phi) => { const w = wrapPi(phi); return 0.0055 * ss(FRONT_EDGE - 0.01, FRONT_EDGE + 0.01, w) * (1 - ss(1.4, 2.7, w)); };
  function bodicePt(phi, t, opts) {
    const r = bodRow(t), y = r[0];
    const q = secPt(phi, r[1], r[2], r[3], r[4], r[5]);
    if (r[1] <= 0) return [q[0], y, q[1]];
    const n = secN(phi, r[1], r[2], r[3], r[4], r[5]);
    let d = 0;
    if (!(opts && opts.base)) {
      d += overlap(phi) * ss(1.575, 1.55, y);
      // The cloth gathered under the belt.
      d += 0.0022 * (0.5 - 0.5 * Math.cos(phi * 23)) * ss(1.13, 1.03, y);
    }
    d += (opts && opts.lift) || 0;
    return [q[0] + n[0] * d, y, q[1] + n[2] * d];
  }
  // Key position for a height (search; the table is monotone in y).
  function bodT(y) {
    let lo = 0, hi = BOD.length - 1;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (bodRow(m)[0] < y) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  // Point and outward normal on the coat at (phi, y), for things laid on it.
  function onBodice(phi, y, lift) {
    const t = bodT(y);
    const p = bodicePt(phi, t, { base: true, lift: lift || 0 });
    const a = bodicePt(phi - 0.01, t, { base: true }), b = bodicePt(phi + 0.01, t, { base: true });
    const c = bodicePt(phi, bodT(y - 0.006), { base: true }), d = bodicePt(phi, bodT(y + 0.006), { base: true });
    const n = norm(cross(sub(b, a), sub(d, c)));
    return { p, n: dot(n, [p[0], 0, p[2]]) < 0 ? mul(n, -1) : n };
  }

  // The coat's skirt: keyed by v (0 at the belt, 1 at the hem).
  const SKIRT = [[0.192, 0.152, 0.154, 2.3], [0.222, 0.170, 0.180, 2.22], [0.246, 0.190, 0.199, 2.15], [0.273, 0.222, 0.229, 2.08], [0.312, 0.268, 0.280, 2.0]];
  const FOLDS = [
    [Math.PI, 0.03, 0.13], [Math.PI - 0.5, 0.026, 0.15], [Math.PI + 0.48, 0.027, 0.15], [Math.PI - 0.98, 0.022, 0.14], [Math.PI + 1.02, 0.021, 0.14],
    [1.5, 0.028, 0.17], [-1.55, 0.027, 0.17], [1.15, 0.012, 0.09], [-1.2, 0.013, 0.09], [0.82, 0.02, 0.13], [-0.85, 0.016, 0.12], [0.3, 0.012, 0.1],
    [1.95, 0.014, 0.1], [-2.0, 0.015, 0.1], [2.38, 0.011, 0.09], [-2.4, 0.012, 0.09],
  ];
  const hemY = (phi) => 0.405 - 0.012 * Math.max(0, -Math.cos(phi)) + 0.005 * Math.sin(2.3 * phi + 0.4);
  const folds = (phi) => { let d = 0; for (const [a, amp, w] of FOLDS) d += amp * gauss(wrapPi(phi - a), w); return d; };
  // fe runs from the top panel's edge (his right, in front) round his left, the back, his right, to the
  // edge of the panel underneath (in front, under the top one).
  function skirtPt(fe, v, extra) {
    const phi = fe, r = key(SKIRT, v * (SKIRT.length - 1));
    const y = lerp(1.02, hemY(phi) + 0.5 * folds(phi) * v * v, v);
    const q = secPt(phi, r[0], r[1], r[2], r[3], 0), n = secN(phi, r[0], r[1], r[2], r[3], 0);
    let d = (folds(phi) - 0.008) * Math.pow(clamp(v, 0, 1), 1.25) + (extra || 0);
    d -= 0.017 * ss(TAU + FRONT_EDGE - 0.17, TAU + FRONT_EDGE - 0.03, fe);
    return [q[0] + n[0] * d, y, q[1] + n[2] * d];
  }
  function onSkirt(fe, v, lift) {
    const p = skirtPt(fe, v, lift);
    const a = skirtPt(fe - 0.01, v), b = skirtPt(fe + 0.01, v), c = skirtPt(fe, v - 0.01), d = skirtPt(fe, v + 0.01);
    let n = norm(cross(sub(b, a), sub(d, c)));
    if (dot(n, [p[0], 0, p[2]]) < 0) n = mul(n, -1);
    return { p, n };
  }

  // ---------- skin weights ----------
  const BONES = ['root', 'pelvis', 'torso', 'chest', 'head', 'sh0', 'eh0', 'el0', 'hd0', 'sh1', 'eh1', 'el1', 'hd1',
    'hip0', 'kh0', 'kn0', 'an0', 'hip1', 'kh1', 'kn1', 'an1', 'c0', 'c1', 'c2', 'c3', 'sabre', 'hilt'];
  const BI = {}; BONES.forEach((n, i) => { BI[n] = i; });
  // The coat and what lies on it: pelvis below the belt, torso above, the chest (which swells) between.
  const bodyW = (p) => {
    const y = p[1], tw = ss(0.975, 1.06, y), ch = 0.9 * ss(1.14, 1.26, y) * (1 - ss(1.4, 1.5, y));
    return [['pelvis', 1 - tw], ['torso', tw * (1 - ch)], ['chest', tw * ch]];
  };
  // Elbows and knees bend half on a helper joint so the sleeve and trouser keep their volume.
  const chain3 = (f, a, b, c) => [[a, Math.max(0, 1 - 2 * f)], [b, 1 - Math.abs(2 * f - 1)], [c, Math.max(0, 2 * f - 1)]];
  const sideOf = (x) => (x < 0 ? 0 : 1);
  const sleeveW = (p) => {
    const s = sideOf(p[0]), y = p[1], t = ss(1.53, 1.40, y);
    return [['torso', 1 - t]].concat(chain3(ss(1.24, 1.08, y), 'sh' + s, 'eh' + s, 'el' + s).map(([b, w]) => [b, w * t]));
  };
  const legW = (p) => {
    const s = sideOf(p[0]), y = p[1], top = ss(0.9, 1.0, y);
    const out = chain3(ss(0.57, 0.43, y), 'hip' + s, 'kh' + s, 'kn' + s).map(([b, w]) => [b, w * (1 - top)]);
    out.push(['pelvis', top]);
    return out;
  };
  const bootW = (p) => { const s = sideOf(p[0]), a = ss(0.16, 0.085, p[1]), k = ss(0.43, 0.47, p[1]); return [['an' + s, a], ['kn' + s, (1 - a) * (1 - k * 0.3)], ['kh' + s, (1 - a) * k * 0.3]]; };
  // Skirt: from the belt it swings more and more with the four coat panels (front-left c2, back-left c0,
  // back-right c1, front-right c3), blended round the body by the panel's place along the cloth.
  const CC = [[Math.PI / 4, 'c2'], [3 * Math.PI / 4, 'c0'], [5 * Math.PI / 4, 'c1'], [7 * Math.PI / 4, 'c3']];
  function coatPanels(fe) {
    if (fe <= CC[0][0]) return [[CC[0][1], 1]];
    if (fe >= CC[3][0]) return [[CC[3][1], 1]];
    for (let k = 0; k < 3; k++) if (fe <= CC[k + 1][0]) { const f = ss(CC[k][0], CC[k + 1][0], fe); return [[CC[k][1], 1 - f], [CC[k + 1][1], f]]; }
    return [[CC[3][1], 1]];
  }
  const skirtW = (p, aux) => {
    const c = ss(0.99, 0.72, p[1]), fe = aux ? aux[0] : Math.atan2(p[0], p[2]);
    return [['pelvis', 1 - c]].concat(coatPanels(fe < FRONT_EDGE ? fe + TAU : fe).map(([b, w]) => [b, w * c]));
  };
  const one = (b) => () => [[b, 1]];

  // ---------- build ----------
  function build(THREE) {
    const parts = [];
    let label = '';
    const _push = parts.push.bind(parts);
    // Every part is tagged with the group it moves with (the baked shading only looks within a group).
    const GROUP = { sleeves: 'arm', cuffs: 'arm', hands: 'arm', head: 'head', cap: 'head', eyes: 'head', breeches: 'legs', boots: 'legs' };
    parts.push = (...a) => {
      for (const p of a) if (!p.grp) {
        const g = GROUP[label] || 'body';
        // Each arm is its own group: it moves away from everything else.
        p.grp = g === 'arm' ? 'arm' + (p.p[0] < 0 ? 0 : 1) : g;
      }
      return _push(...a);
    };
    const T0 = performance.now();

    label = 'bodice';
    // The coat's upper body.
    const bodice = new Part(bodyW);
    {
      const us = refine(turn(100, -Math.PI), [FRONT_EDGE], 0.045, 10).filter((u) => u < Math.PI - 1e-6);
      const vs = span((BOD.length - 1) * 5, BOD.length - 1, 0);
      loft(bodice, us, vs, (phi, t) => bodicePt(phi, t));
      parts.push(bodice);
    }

    label = 'sleeves';
    // Sleeves: shaped sections from the shoulder cap to the cuff, with creases at the elbow.
    const SLV = [
      // y, rx, rz, x shift (out)
      [1.549, 0.000, 0.000, 0.000], [1.546, 0.024, 0.024, 0.004], [1.538, 0.046, 0.045, 0.006], [1.526, 0.062, 0.060, 0.008],
      [1.505, 0.078, 0.075, 0.010], [1.47, 0.086, 0.081, 0.010], [1.42, 0.085, 0.080, 0.008], [1.35, 0.079, 0.075, 0.004],
      [1.27, 0.072, 0.069, 0.0], [1.20, 0.066, 0.066, 0.0], [1.14, 0.064, 0.063, 0.0], [1.06, 0.063, 0.061, 0.0],
      [0.98, 0.059, 0.057, 0.0], [0.93, 0.058, 0.056, 0.0], [0.905, 0.050, 0.048, 0.0], [0.897, 0.000, 0.000, 0.0],
    ];
    const sleeves = [0, 1].map((side) => {
      const s = side ? 1 : -1, cx = s * 0.235;
      const part = new Part(sleeveW);
      const us = turn(48);
      const vs = span((SLV.length - 1) * 4, 0, SLV.length - 1);
      loft(part, us, vs, (phi, t) => {
        const r = key(SLV, t), y = r[0];
        let rx = Math.max(0, r[1]), rz = Math.max(0, r[2]);
        const c = Math.cos(phi);
        let d = 0;
        if (rx > 0.03) {
          // Creases in front of the elbow, tension behind it, drape folds hanging from the shoulder.
          for (const yk of [1.125, 1.15, 1.175, 1.2]) d += 0.0032 * gauss(y - yk, 0.009) * Math.pow(Math.max(0, c), 1.5);
          d += 0.004 * gauss(y - 1.16, 0.03) * Math.max(0, -c);
          d += 0.0026 * Math.cos(3 * phi + 0.8 * s) * ss(1.43, 1.36, y) * ss(1.24, 1.32, y);
          d += 0.0022 * Math.sin(5 * phi + y * 30) * ss(1.1, 1.02, y) * ss(0.94, 0.99, y);
        }
        return [cx + r[3] * s + Math.sin(phi) * (rx + d), y, Math.cos(phi) * (rz + d)];
      });
      parts.push(part);
      return part;
    });
    const sleeveR = (y) => { // the sleeve's half widths at a height
      let lo = 0, hi = SLV.length - 1;
      for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (key(SLV, m)[0] > y) lo = m; else hi = m; }
      const r = key(SLV, (lo + hi) / 2);
      return [r[1], r[2]];
    };

    // A map of the shoulders' top, for what lies on them.
    const HC = 0.006, height = new Map();
    for (const part of [bodice].concat(sleeves)) {
      for (let i = 0; i < part.p.length; i += 3) {
        const k = Math.round(part.p[i] / HC) + ',' + Math.round(part.p[i + 2] / HC);
        const y = part.p[i + 1];
        if (!(height.get(k) >= y)) height.set(k, y);
      }
    }
    const topY = (x, z, r) => {
      const ix = Math.round(x / HC), iz = Math.round(z / HC), R = r || 2;
      let m = -1;
      for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const y = height.get((ix + a) + ',' + (iz + b)); if (y > m) m = y; }
      return m;
    };

    label = 'cuffs';
    // Cuffs: turned back, a ring with thickness over the sleeve's end, and two buttons.
    for (const side of [0, 1]) {
      const s = side ? 1 : -1, cx = s * 0.235;
      const part = new Part(one('el' + side));
      shell(part, turn(56), span(8, 0, 1), (phi, v) => {
        const y = lerp(0.878, 0.958, v), r = sleeveR(Math.max(0.93, y));
        const g = 0.004 + 0.006 * (1 - v);
        return [cx + Math.sin(phi) * (r[0] + g), y, Math.cos(phi) * (r[1] + g)];
      }, 0.008, { closedU: true, inward: (p) => [cx - p[0], 0, -p[2]] });
      parts.push(part);
      const bp = new Part(one('el' + side));
      for (const y of [0.9, 0.935]) {
        const r = sleeveR(0.93), phi = s * Math.PI / 2 + 0.35 * s, n = [Math.sin(phi), 0, Math.cos(phi)];
        const c = [cx + Math.sin(phi) * (r[0] + 0.019), y, Math.cos(phi) * (r[1] + 0.019)];
        blob(bp, c, cross([0, 1, 0], n), [0, 1, 0], n, 0.0075, 0.0075, 0.004, 0.45, 1, 16, 8);
      }
      parts.push(bp);
    }

    label = 'skirt';
    // The skirt: one cloth from the belt to the hem, the left panel crossing over the right in front.
    {
      const part = new Part(skirtW);
      const us = span(150, FRONT_EDGE, TAU - FRONT_EDGE);
      const vs = span(34, 0, 1);
      shell(part, us, vs, (fe, v) => skirtPt(fe, v), 0.011, { inward: (p) => [-p[0], 0, -p[2]] });
      parts.push(part);
    }

    label = 'belt';
    // Belt and buckle.
    {
      const part = new Part(bodyW);
      const y0 = 0.972, y1 = 1.032, th = 0.011, rr = 0.004;
      // A rounded rectangle walked round: (outward offset, y).
      const prof = [];
      const cornerArc = (cxo, cy, a0) => { for (let k = 0; k <= 2; k++) { const a = a0 + (Math.PI / 2) * k / 2; prof.push([cxo + rr * Math.cos(a), cy + rr * Math.sin(a)]); } };
      cornerArc(th - rr, y1 - rr, 0); cornerArc(rr, y1 - rr, Math.PI / 2); cornerArc(rr, y0 + rr, Math.PI); cornerArc(th - rr, y0 + rr, 1.5 * Math.PI);
      const us = turn(110), ids = [];
      for (let j = 0; j < us.length; j++) {
        const phi = us[j], t = bodT((y0 + y1) / 2), r = bodRow(t);
        const n = secN(phi, r[1], r[2], r[3], r[4], r[5]);
        ids.push(prof.map(([o, y]) => {
          const b = bodicePt(phi, bodT(y), { base: true });
          const off = 0.0075 + o;
          return part.v([b[0] + n[0] * off, y, b[2] + n[2] * off]);
        }));
      }
      for (let j = 0; j < us.length; j++) for (let k = 0; k < prof.length; k++) {
        const j2 = (j + 1) % us.length, k2 = (k + 1) % prof.length;
        part.quad(ids[j][k], ids[j][k2], ids[j2][k2], ids[j2][k]);
      }
      part.closed = true;
      parts.push(part);
      // Buckle: a plate with a raised frame.
      const f = onBodice(0, 1.002, 0.0075 + th);
      const Z = [0, 0, 1], X = [1, 0, 0], Y = [0, 1, 0];
      const bk = new Part(bodyW);
      blob(bk, add(f.p, [0, 0, 0.002]), X, Y, Z, 0.034, 0.038, 0.006, 0.35, 0.25, 28, 10);
      const frame = new Part(bodyW);
      const fw = 0.026, fh = 0.03, fr = 0.008;
      tube(frame, 10, 80, (s) => {
        // A rounded rectangle path.
        const L = [fw - fr, fh - fr], per = 4 * (L[0] + L[1]) + TAU * fr;
        let d = s * per;
        const segs = [[2 * L[0], (u) => [-L[0] + u, fh, 0]], [Math.PI / 2 * fr, (u) => { const a = Math.PI / 2 - u / fr; return [L[0] + fr * Math.cos(a), L[1] + fr * Math.sin(a), 0]; }],
          [2 * L[1], (u) => [fw, L[1] - u, 0]], [Math.PI / 2 * fr, (u) => { const a = -u / fr; return [L[0] + fr * Math.cos(a), -L[1] + fr * Math.sin(a), 0]; }],
          [2 * L[0], (u) => [L[0] - u, -fh, 0]], [Math.PI / 2 * fr, (u) => { const a = -Math.PI / 2 - u / fr; return [-L[0] + fr * Math.cos(a), -L[1] + fr * Math.sin(a), 0]; }],
          [2 * L[1], (u) => [-fw, -L[1] + u, 0]], [Math.PI / 2 * fr, (u) => { const a = Math.PI - u / fr; return [-L[0] + fr * Math.cos(a), L[1] + fr * Math.sin(a), 0]; }]];
        for (const [l, g] of segs) { if (d <= l + 1e-9) { const q = g(d); return add(f.p, [q[0], q[1], 0.009]); } d -= l; }
        return add(f.p, [-L[0], fh, 0.009]);
      }, () => 0.0035, () => 0.0035, () => [0, 0, 1], true);
      blob(frame, add(f.p, [0, 0, 0.009]), X, Y, Z, 0.011, 0.011, 0.004, 0.5, 1, 18, 8);
      parts.push(bk, frame);
    }

    label = 'buttons';
    // Buttons: two rows down the front, on the top panel.
    {
      const part = new Part(bodyW);
      for (const y of [1.08, 1.175, 1.27, 1.365]) for (const phi of [-0.31, 0.31]) {
        const f = onBodice(phi, y, overlap(phi) + 0.001);
        const X = norm(cross([0, 1, 0], f.n)), Y = cross(f.n, X);
        blob(part, f.p, X, Y, f.n, 0.0105, 0.0105, 0.0055, 0.45, 1, 18, 8);
      }
      parts.push(part);
    }

    label = 'lapels';
    // Lapels: thick folded-back revers lying on the chest, from the collar to mid chest.
    for (const s of [-1, 1]) {
      const part = new Part(bodyW);
      // Corners in (phi, y): inner top at the collar, the peak out toward the shoulder, outer bottom, inner bottom.
      const C = [[s * 0.33, 1.565], [s * 0.98, 1.505], [s * 0.56, 1.335], [s * 0.1, 1.385]];
      const at = (u, v) => {
        const top = [lerp(C[0][0], C[1][0], u), lerp(C[0][1], C[1][1], u)], bot = [lerp(C[3][0], C[2][0], u), lerp(C[3][1], C[2][1], u)];
        // The outer edge bellies out a little.
        const phi = lerp(top[0], bot[0], v) + s * 0.06 * Math.sin(Math.PI * v) * u, y = lerp(top[1], bot[1], v);
        return { phi, y };
      };
      shell(part, span(14, 0, 1), span(22, 0, 1), (u, v) => { const a = at(u, v); return onBodice(a.phi, a.y, 0.0075 + 0.002 * u).p; }, 0.0075, {
        inward: (p) => [-p[0], 0, -p[2]],
      });
      parts.push(part);
    }

    label = 'collar';
    // The collar: a stand collar round the neck, open at the throat.
    {
      const part = new Part(one('torso'));
      shell(part, span(60, 0.2, TAU - 0.2), span(10, 0, 1), (phi, v) => {
        const rx = lerp(0.091, 0.099, v), rz = lerp(0.087, 0.095, v);
        const y = lerp(1.548, 1.622 - 0.012 * (0.5 + 0.5 * Math.cos(phi)), v);
        return [Math.sin(phi) * rx, y, -0.014 + Math.cos(phi) * rz];
      }, 0.011, { inward: (p) => [-p[0], 0, -0.014 - p[2]] });
      parts.push(part);
    }

    label = 'boards';
    // Shoulder boards, flat on top of the shoulders, with a button at the collar end.
    for (const side of [0, 1]) {
      const s = side ? 1 : -1;
      const part = new Part(one('torso'));
      const L0 = 0.112, L1 = 0.312, W0 = 0.033;
      const along = span(18, 0, 1), crest = along.map((a) => {
        const x = s * lerp(L0, L1, a);
        let m = -1;
        for (let k = -3; k <= 3; k++) m = Math.max(m, topY(x, k * 0.01, 1));
        return m;
      });
      // Smoothed so the board stays a stiff board.
      const sm = crest.map((y, i) => { let a = 0, n = 0; for (let k = -3; k <= 3; k++) { const j = clamp(i + k, 0, crest.length - 1); a += crest[j]; n++; } return Math.max(y, a / n); });
      const crestY = (a) => { const f = a * (along.length - 1), i = clamp(Math.floor(f), 0, along.length - 2); return lerp(sm[i], sm[i + 1], f - i); };
      shell(part, span(10, 0, 1), along, (u, a) => {
        const w = a > 0.82 ? W0 * Math.sqrt(Math.max(0, 1 - ((a - 0.82) / 0.18) ** 2)) : W0;
        const x = s * lerp(L0, L1, a), z = -0.006 + (u - 0.5) * 2 * Math.max(w, 0.0005);
        return [x, crestY(a) + 0.003 + 0.0015 * Math.cos((u - 0.5) * Math.PI), z];
      }, 0.009, { inward: () => [0, -1, 0] });
      parts.push(part);
      const bp = new Part(one('torso'));
      blob(bp, [s * (L0 + 0.022), crestY(0.11) + 0.012, -0.006], [1, 0, 0], [0, 0, 1], [0, 1, 0], 0.009, 0.009, 0.005, 0.45, 1, 16, 8);
      parts.push(bp);
    }

    label = 'medals';
    // Medals on his left breast: three ribbon bars and a star below them.
    {
      const part = new Part(bodyW);
      for (const [phi, y, a, b] of [[0.54, 1.322, 0.017, 0.0065], [0.66, 1.322, 0.017, 0.0065], [0.78, 1.322, 0.017, 0.0065], [0.6, 1.307, 0.017, 0.0065], [0.72, 1.307, 0.017, 0.0065]]) {
        const f = onBodice(phi, y, overlap(phi) + 0.0005);
        const X = norm(cross([0, 1, 0], f.n)), Y = cross(f.n, X);
        blob(part, f.p, X, Y, f.n, a, b, 0.004, 0.25, 0.3, 20, 8);
      }
      const f = onBodice(0.66, 1.262, overlap(0.66) + 0.001);
      const X = norm(cross([0, 1, 0], f.n)), Y = cross(f.n, X);
      // A star: a pointed outline as a domed slab.
      const star = new Part(bodyW);
      loft(star, turn(60), span(8, -Math.PI / 2, Math.PI / 2), (u, v) => {
        const r = 0.0225 * (0.62 + 0.38 * Math.pow(Math.abs(Math.cos(2.5 * u)), 3));
        const cv = Math.cos(v), sv = Math.sin(v);
        return add(f.p, add(add(mul(X, r * Math.sin(u) * sp(cv, 0.5)), mul(Y, r * Math.cos(u) * sp(cv, 0.5))), mul(f.n, 0.005 * sv)));
      });
      blob(star, add(f.p, mul(f.n, 0.004)), X, Y, f.n, 0.008, 0.008, 0.004, 0.5, 1, 16, 8);
      parts.push(part, star);
    }

    label = 'pockets';
    // Side pocket flaps on the skirt, with a button each.
    for (const s of [-1, 1]) {
      const fe0 = s > 0 ? 0.92 : TAU - 0.92 - 0.42, fe1 = fe0 + 0.42;
      const part = new Part(skirtW);
      shell(part, span(16, fe0, fe1), span(6, 0.25, 0.33), (fe, v) => {
        const u = (fe - fe0) / (fe1 - fe0);
        const vv = v + 0.012 * (s > 0 ? u : 1 - u) + (v > 0.3 ? 0.012 * Math.sin(Math.PI * u) : 0);
        return onSkirt(fe, vv, 0.0035).p;
      }, 0.007, { inward: (p) => [-p[0], 0, -p[2]] });
      parts.push(part);
    }

    label = 'breeches';
    // Breeches, into the boots.
    const BR = [[1.025, 0.0], [1.012, 0.045], [0.99, 0.068], [0.93, 0.078], [0.82, 0.082], [0.70, 0.074], [0.6, 0.064], [0.5, 0.061], [0.44, 0.06], [0.425, 0.03], [0.42, 0.0]];
    for (const side of [0, 1]) {
      const s = side ? 1 : -1, part = new Part(legW);
      loft(part, turn(40), span((BR.length - 1) * 4, 0, BR.length - 1), (phi, t) => {
        const r = key(BR, t), rr = Math.max(0, r[1]);
        return [s * 0.14 + Math.sin(phi) * rr, r[0], 0.004 + Math.cos(phi) * rr * 1.04];
      });
      parts.push(part);
    }

    label = 'boots';
    // Riding boots: a stiff shaft, a high front, a broad toe, a stacked heel and a welted sole.
    const Sculpt = RH.sculpt.Sculpt;
    {
      const x = 0.14;
      const S = new Sculpt(0.002);
      const topCut = [0, 1, -0.32, 0.47]; // keep below a plane rising to the front
      const tn = norm([topCut[0], topCut[1], topCut[2]]), td = topCut[3] / len([topCut[0], topCut[1], topCut[2]]);
      const inner = S.cap([x, 0.36, 0.004], [x, 0.62, 0.004], 0.064, 0.068, { ghost: true, k: 0.004 });
      const clip = [[tn[0], tn[1], tn[2], td]];
      const shaft = S.cap([x, 0.47, 0.004], [x, 0.135, 0.0], 0.076, 0.054, { k: 0, squash: [[1, 0, 0], 0.9], clip, cut: [inner] });
      const calf = S.ell([x, 0.33, -0.012], [0.069, 0.11, 0.078], { k: 0.06, clip, cut: [inner] });
      const foot = S.ell([x, 0.06, 0.07], [0.05, 0.05, 0.128], { k: 0.035 });
      const toe = S.ell([x, 0.045, 0.18], [0.045, 0.033, 0.072], { k: 0.03 });
      const heel = S.ell([x, 0.076, -0.032], [0.05, 0.062, 0.054], { k: 0.03 });
      void shaft; void calf;
      // Rolled top edge.
      S.grow([shaft, calf], 0.0035, { k: 0, clip: [[tn[0], tn[1], tn[2], td], [-tn[0], -tn[1], -tn[2], -(td - 0.014)]], cut: [inner] });
      // Welt and sole following the foot, cut flat; a stacked heel.
      // One welted sole and a heel block, no stack of slabs.
      S.grow([foot, toe, heel], 0.0065, { k: 0, ck: 0.0025, clip: [[0, 1, 0, 0.026], [0, -1, 0, 0]] });
      S.box([x, 0.017, -0.036], [0.045, 0.017, 0.046], 0.008, { k: 0.004 });
      const part = sculpted(S, 0.005, bootW, null, 8500);
      // Nothing below the floor.
      for (let i = 1; i < part.p.length; i += 3) part.p[i] = Math.max(0.0005, part.p[i]);
      // The right boot is the left one mirrored.
      const mirror = new Part(bootW);
      mirror.p = part.p.map((v, i) => (i % 3 === 0 ? -v : v));
      mirror.n = part.n.map((v, i) => (i % 3 === 0 ? -v : v));
      mirror.aux = part.aux.slice();
      mirror.cav = part.cav.slice();
      for (let t = 0; t < part.i.length; t += 3) mirror.i.push(part.i[t], part.i[t + 2], part.i[t + 1]);
      parts.push(mirror, part);
    }

    label = 'hands';
    // Hands, sculpted: the right one points, the left is a fist. Hand space: y down the fingers, the
    // palm faces in (-s x), the thumb in front (+z).
    for (const side of [0, 1]) {
      const s = side ? 1 : -1, pointing = side === 0;
      const S = new Sculpt(0.0015);
      const I = -s; // inward along x
      S.cap([0, 0.05, 0], [0, -0.01, 0], 0.035, 0.033, { k: 0, squash: [[1, 0, 0], 0.78] });
      S.box([0, -0.052, 0], [0.02, 0.04, 0.041], 0.017, { k: 0.02 });
      S.ell([I * 0.012, -0.036, 0.03], [0.016, 0.03, 0.018], { k: 0.015 });
      const fz = [0.029, 0.01, -0.009, -0.027], fr = [0.0108, 0.0112, 0.0106, 0.0094];
      fz.forEach((z, i) => {
        const r = fr[i], kb = -0.088 - (i === 1 ? 0.003 : 0) + (i === 3 ? 0.006 : 0);
        S.sph([s * 0.003, kb, z], r * 1.15, { k: 0.006 });
        if (pointing && i === 0) {
          const p = [[0, kb, z], [I * 0.002, kb - 0.036, z + 0.002], [I * 0.003, kb - 0.064, z + 0.003], [I * 0.004, kb - 0.087, z + 0.003]];
          S.cap(p[0], p[1], r, r * 0.95, { k: 0.004 }); S.cap(p[1], p[2], r * 0.95, r * 0.88, { k: 0.003 }); S.cap(p[2], p[3], r * 0.88, r * 0.8, { k: 0.003 });
        } else {
          const p0 = [0, kb, z], p1 = [I * 0.013, kb - 0.03, z], p2 = [I * 0.038, kb - 0.016, z], p3 = [I * 0.041, kb + 0.006, z];
          S.cap(p0, p1, r, r * 0.95, { k: 0.004 }); S.cap(p1, p2, r * 0.95, r * 0.88, { k: 0.004 }); S.cap(p2, p3, r * 0.88, r * 0.8, { k: 0.004 });
        }
      });
      if (pointing) {
        S.cap([I * 0.008, -0.028, 0.04], [I * 0.02, -0.062, 0.05], 0.0135, 0.012, { k: 0.008 });
        S.cap([I * 0.02, -0.062, 0.05], [I * 0.027, -0.088, 0.043], 0.012, 0.0105, { k: 0.005 });
      } else {
        S.cap([I * 0.008, -0.028, 0.04], [I * 0.03, -0.06, 0.046], 0.0135, 0.012, { k: 0.008 });
        S.cap([I * 0.03, -0.06, 0.046], [I * 0.046, -0.088, 0.026], 0.012, 0.0105, { k: 0.005 });
      }
      const k = 1.14, wrist = [s * 0.235, 0.875, 0];
      parts.push(sculpted(S, 0.0028, one('hd' + side), (p) => add(wrist, mul(p, k)), 6500));
    }

    label = 'head';
    // The head: a square jaw, a heavy brow, a hard-edged moustache, a bull neck. Head space has its
    // origin at the neck joint (0, 1.59, 0.01).
    const HEAD = [0, 1.59, 0.01];
    // Heroic proportions: the head and cap a little larger than life, grown about the neck joint.
    const HS = 1.13, hp = (p) => add(HEAD, mul(p, HS));
    {
      const S = new Sculpt(0.002);
      S.ell([0, 0.125, -0.012], [0.086, 0.098, 0.103], { k: 0 });
      S.ell([0, 0.1, 0.03], [0.077, 0.075, 0.07], { k: 0.03 });
      for (const s of [-1, 1]) {
        S.ell([s * 0.051, 0.083, 0.06], [0.028, 0.02, 0.026], { k: 0.02 });
        S.ell([s * 0.057, 0.04, 0.004], [0.024, 0.03, 0.036], { k: 0.03 });
        // Ears lie close to the skull: a flat leaf with a soft rim and a shallow bowl, not a ring.
        const ear = S.ell([s * 0.08, 0.096, -0.008], [0.009, 0.025, 0.016], { k: 0.012, rot: euler(0.12, s * 0.5, 0) });
        ear.cut = [S.ell([s * 0.093, 0.099, -0.003], [0.0045, 0.011, 0.007], { ghost: true, k: 0.006 })];
        // Moustache wings: thick, swept down and out, with a crisp lower edge.
        S.cap([s * 0.006, 0.058, 0.103], [s * 0.044, 0.043, 0.079], 0.0115, 0.007, { k: 0.006, squash: [[0, 1, 0], 0.62] });
        S.ell([s * 0.013, 0.068, 0.104], [0.0095, 0.0085, 0.0095], { k: 0.007 });
      }
      S.box([0, 0.045, 0.026], [0.064, 0.034, 0.05], 0.022, { k: 0.03 });
      S.box([0, 0.017, 0.068], [0.029, 0.019, 0.017], 0.013, { k: 0.02 });
      S.ell([0, 0.046, 0.07], [0.04, 0.03, 0.03], { k: 0.02 });
      S.cap([-0.05, 0.123, 0.082], [0.05, 0.123, 0.082], 0.0145, 0.0145, { k: 0.016 });
      S.ell([0, 0.117, 0.089], [0.019, 0.011, 0.012], { k: 0.01 });
      S.cap([0, 0.112, 0.093], [0, 0.074, 0.118], 0.0085, 0.0125, { k: 0.01, squash: [[1, 0, 0], 0.72] });
      S.sph([0, 0.071, 0.117], 0.012, { k: 0.008 });
      S.ell([0, 0.057, 0.101], [0.016, 0.0085, 0.01], { k: 0.006 });
      S.ell([0, 0.031, 0.088], [0.02, 0.0062, 0.009], { k: 0.008 });
      S.cap([0, 0.07, -0.016], [0, -0.09, -0.02], 0.055, 0.061, { k: 0.03 });
      for (const s of [-1, 1]) S.subs.push(S.ell([s * 0.034, 0.106, 0.093], [0.021, 0.013, 0.02], { ghost: true, k: 0.009 }));
      S.subs.push(S.ell([0, 0.0395, 0.089], [0.017, 0.0022, 0.008], { ghost: true, k: 0.004 }));
      const part = sculpted(S, 0.0032, (p) => { const w = ss(-0.035, 0.02, p[1] - HEAD[1]); return [['head', w], ['torso', 1 - w]]; }, (p) => hp(p), 20000);
      parts.push(part);
    }

    label = 'cap';
    // The peaked cap: one profile for the band, the flared crown and its piped rim, lifted at the front.
    {
      const part = new Part(one('head'));
      const prof = [[0, 0.2], [0.09, 0.2], [0.091, 0.142], [0.093, 0.137], [0.097, 0.137], [0.099, 0.142], [0.1, 0.18], [0.104, 0.184], [0.104, 0.189], [0.112, 0.194],
        [0.128, 0.208], [0.143, 0.224], [0.151, 0.234], [0.155, 0.241], [0.153, 0.247], [0.146, 0.251], [0.12, 0.254], [0.07, 0.257], [0, 0.258]];
      loft(part, turn(64), span((prof.length - 1) * 2, 0, prof.length - 1), (phi, t) => {
        const [r, y] = key(prof, t);
        const crown = ss(0.186, 0.235, y), rr = Math.max(0, r) * (1 + 0.05 * crown * Math.max(0, Math.cos(phi)));
        const zz = Math.cos(phi) * rr * 1.06;
        // The crown rises toward the front (a smooth tilt by z, so the top stays one smooth dish).
        const rise = crown * (0.008 + 0.15 * zz + 0.6 * zz * zz);
        return hp([Math.sin(phi) * rr * 0.95, y + rise, 0.008 + zz]);
      });
      parts.push(part);
      // The peak: a stiff curved visor from the band's front.
      const vis = new Part(one('head'));
      shell(vis, span(36, -1.38, 1.38), span(10, 0, 1), (phi, v) => {
        const rb = 0.0985, L = 0.006 + 0.062 * Math.pow(Math.max(0, 1 - (phi / 1.38) ** 2), 0.45);
        const out = [Math.sin(phi) * 0.95, 0, Math.cos(phi) * 1.06];
        const base = [Math.sin(phi) * rb * 0.95, 0.147, 0.008 + Math.cos(phi) * rb * 1.06];
        return hp(add(add(base, mul(out, L * v)), [0, -0.026 * Math.pow(v, 1.2) + 0.003 * Math.sin(Math.PI * v), 0]));
      }, 0.0055, { inward: () => [0, -1, 0] });
      parts.push(vis);
      // Chin cord across the band, a button at each end, a cockade on the crown.
      const cord = new Part(one('head'));
      tube(cord, 8, 40, (s) => { const phi = lerp(-1.25, 1.25, s); return hp([Math.sin(phi) * 0.1035 * 0.95, 0.158, 0.008 + Math.cos(phi) * 0.1035 * 1.06]); }, () => 0.004, () => 0.004);
      parts.push(cord);
      const bt = new Part(one('head'));
      for (const phi of [-1.27, 1.27]) {
        const n = norm([Math.sin(phi) * 0.95, 0, Math.cos(phi) * 1.06]);
        blob(bt, hp([Math.sin(phi) * 0.104 * 0.95, 0.158, 0.008 + Math.cos(phi) * 0.104 * 1.06]), cross([0, 1, 0], n), [0, 1, 0], n, 0.0075, 0.0075, 0.004, 0.5, 1, 14, 6);
      }
      const cn = norm([0, 0.45, 1]);
      blob(bt, hp([0, 0.207, 0.008 + 0.124 * 1.06]), [1, 0, 0], norm(cross(cn, [1, 0, 0])), cn, 0.017, 0.021, 0.006, 0.5, 1, 24, 8);
      blob(bt, hp(add([0, 0.207, 0.008 + 0.124 * 1.06], mul(cn, 0.005))), [1, 0, 0], norm(cross(cn, [1, 0, 0])), cn, 0.009, 0.011, 0.004, 0.5, 1, 20, 8);
      parts.push(bt);
    }

    label = 'eyes';
    // Eyes: set deep under the brow; they glow.
    const eyes = new Part(one('head'), 1);
    for (const s of [-1, 1]) blob(eyes, hp([s * 0.035, 0.108, 0.087]), [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.0115, 0.0068, 0.006, 1, 1, 16, 10);
    parts.push(eyes);

    label = 'cape';
    // The cape: hung from the shoulders under the boards, falling behind, blown out to his left.
    {
      const part = new Part((p) => {
        const c = 0.9 * ss(0.95, 0.55, p[1]), l = ss(-0.15, 0.15, p[0]);
        return [['torso', 1 - c], ['c0', c * l], ['c1', c * (1 - l)]];
      });
      const top = (u) => {
        const x = lerp(-0.262, 0.262, u), q = x / 0.262;
        const z = -0.03 - 0.088 * Math.pow(Math.max(0, 1 - q * q), 0.65);
        return [x, Math.max(topY(x, z, 1), 1.5) + 0.006, z];
      };
      const bodyBack = (x, y) => {
        // The coat's back (with its folds) at a height: the cape must stay behind it.
        if (y > 0.97) {
          const r = bodRow(bodT(y));
          if (Math.abs(x) >= r[1]) return 1;
          return r[5] - r[3] * Math.pow(1 - Math.pow(Math.abs(x) / r[1], r[4]), 1 / r[4]);
        }
        const v = clamp((1.02 - y) / (1.02 - 0.4), 0, 1), r = key(SKIRT, v * (SKIRT.length - 1));
        const W = r[0] + 0.02;
        if (Math.abs(x) >= W) return 1;
        return -(r[2] + 0.035 * Math.pow(v, 1.25)) * Math.pow(1 - Math.pow(Math.abs(x) / W, r[3]), 1 / r[3]) - 0.012;
      };
      const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
      shell(part, span(96, 0, 1), span(50, 0, 1), (u, v) => {
        const a = top(u);
        const bx = lerp(-0.4, 0.47, u) + 0.03 * Math.sin(u * 3), by = 0.43 + 0.04 * (u - 0.5) + 0.012 * Math.sin(u * 9 + 1);
        const bz = -0.31 - 0.07 * Math.sin(Math.PI * u) + 0.06 * u;
        const e = Math.pow(v, 0.85);
        let x = lerp(a[0], bx, e * e * (0.4 + 0.6 * e) + 0.0 * v), y = lerp(a[1], by, v), z = lerp(a[2], bz, Math.sqrt(v));
        // Folds: deep ones fanning from the shoulders, growing toward the hem.
        // Five or six heavy tubular folds: born as ripples under the shoulder boards, deep at the hem,
        // with the hem riding up over each inward fold and hanging down under each outward one.
        const fa = Math.pow(v, 0.8);
        const ph = u * 33 + 0.6 + 3.0 * v * u, sf = Math.sin(ph) + 0.28 * Math.sin(2 * ph + 0.5);
        z += fa * (0.05 * sf + 0.012 * Math.sin(u * 61 + 2.1 + v * 4));
        x += fa * 0.024 * Math.cos(ph);
        y += 0.013 * Math.pow(v, 6) * sf;
        z = smin(z, bodyBack(x, y) - 0.02 - 0.06 * fa, 0.06);
        return [x, y, z];
      }, 0.0095, { inward: () => [0, 0, 1] });
      parts.push(part);
    }

    label = 'sabre';
    // The sabre on his left hip: a curved scabbard down the coat's side and a hilt with a knuckle bow.
    {
      const part = new Part(one('sabre'));
      const path = (s) => {
        const fe = lerp(Math.PI / 2 + 0.16, Math.PI / 2 + 0.64, s);
        const v = lerp(-0.03, 0.97, s);
        const f = onSkirt(fe, Math.max(0, v), 0);
        const out = 0.024 + 0.012 * s;
        let p = add(f.p, mul(f.n, out));
        if (v < 0) p = add(p, [0, -v * 0.6, 0]);
        return p;
      };
      const upAt = (s) => { const fe = lerp(Math.PI / 2 + 0.16, Math.PI / 2 + 0.64, s); return onSkirt(fe, Math.max(0, lerp(-0.03, 0.97, s)), 0).n; };
      tube(part, 16, 48, path, (s) => 0.0125 * (1 - 0.35 * ss(0.85, 1, s)), (s) => 0.024 * (1 - 0.5 * ss(0.8, 1, s)), (s) => { const n = upAt(s); const t = norm(sub(path(Math.min(1, s + 0.01)), path(Math.max(0, s - 0.01)))); return cross(t, n); });
      // Throat and suspension bands.
      for (const sb of [0.02, 0.14, 0.42]) {
        tube(part, 16, 4, (s) => { const a = path(Math.max(0, sb - 0.012)), b = path(sb + 0.012); return add(a, mul(sub(b, a), s)); }, () => 0.0145, () => 0.0265,
          () => { const n = upAt(sb); const t = norm(sub(path(sb + 0.01), path(Math.max(0, sb - 0.01)))); return cross(t, n); });
      }
      // Chape at the tip.
      tube(part, 16, 6, (s) => { const a = path(0.9), b = path(0.995); return add(a, mul(sub(b, a), s)); }, (s) => 0.0118 * (1 - 0.3 * s), (s) => 0.0185 * (1 - 0.6 * s),
        () => { const n = upAt(0.95); const t = norm(sub(path(0.96), path(0.94))); return cross(t, n); });
      // Hilt: grip rising forward from the throat, a pommel, a knuckle bow. On a bone of its own, so it can be drawn.
      const hilt = new Part(one('hilt'));
      const p0 = path(0), t0 = norm(sub(path(0), path(0.03)));
      const gEnd = add(p0, mul(norm(add(t0, [0, 0.25, 0.35])), 0.105));
      tube(hilt, 12, 10, (s) => add(p0, mul(sub(gEnd, p0), s)), (s) => 0.0105 + 0.002 * Math.sin(Math.PI * s), (s) => 0.0105 + 0.002 * Math.sin(Math.PI * s), () => [0, 0, 1]);
      blob(hilt, gEnd, [1, 0, 0], [0, 0, 1], norm(sub(gEnd, p0)), 0.014, 0.014, 0.011, 0.7, 1, 16, 10);
      const sideN = upAt(0);
      tube(hilt, 8, 24, (s) => {
        const b = add(add(p0, mul(sub(gEnd, p0), s)), mul(sideN, 0.034 * Math.sin(Math.PI * s) + 0.004));
        return b;
      }, () => 0.0042, () => 0.0042, () => [0, 0, 1]);
      parts.push(part, hilt);
    }

    // ---------- assemble ----------
    let nv = 0, ni = 0;
    for (const p of parts) { weld(p); orient(p); normals(p); nv += p.p.length / 3; ni += p.i.length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 4);
    const sIdx = new Uint16Array(nv * 4), sW = new Float32Array(nv * 4);
    const idx = new Uint32Array(ni);
    const isEye = new Uint8Array(nv), grp = new Uint8Array(nv), cavIn = new Float32Array(nv).fill(NaN);
    const GID = { body: 0, legs: 1, head: 2, arm0: 3, arm1: 4 };
    let vo = 0, io = 0;
    const groups = [];
    const ordered = parts.filter((p) => p.mat === 0).concat(parts.filter((p) => p.mat === 1));
    let gStart = 0, gMat = 0;
    for (const p of ordered) {
      if (p.mat !== gMat) { groups.push([gStart, io - gStart, gMat]); gStart = io; gMat = p.mat; }
      const n = p.p.length / 3;
      for (let i = 0; i < n; i++) {
        const q = [p.p[i * 3], p.p[i * 3 + 1], p.p[i * 3 + 2]];
        pos.set(q, (vo + i) * 3);
        nor.set([p.n[i * 3], p.n[i * 3 + 1], p.n[i * 3 + 2]], (vo + i) * 3);
        const ws = p.w(q, p.aux[i]).filter((e) => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
        let tot = 0;
        for (const e of ws) tot += e[1];
        ws.forEach((e, k) => { sIdx[(vo + i) * 4 + k] = BI[e[0]]; sW[(vo + i) * 4 + k] = e[1] / (tot || 1); });
        if (p.mat === 1) isEye[vo + i] = 1;
        grp[vo + i] = GID[p.grp] || 0;
        if (p.cav) cavIn[vo + i] = p.cav[i];
      }
      for (let t = 0; t < p.i.length; t++) idx[io + t] = p.i[t] + vo;
      vo += n; io += p.i.length;
    }
    groups.push([gStart, io - gStart, gMat]);

    patina(pos, nor, col, isEye, grp, cavIn);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(sIdx, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    for (const [s, c, m] of groups) geo.addGroup(s, c, m);
    geo.computeBoundingSphere();
    return { geo, tris: ni / 3, verts: nv, ms: performance.now() - T0 };
  }

  // ---------- the bronze ----------
  // Vertex colours: the metal's colour darkened where it is shut in, worn bright on the high points,
  // and green with verdigris in the hollows and on what faces the sky. Alpha says how much patina
  // (the material turns that into less metal, more rough).
  const lin = (c) => Math.pow(clamp(c, 0, 1), 2.2);
  // Who may shade whom: an arm only itself (it swings away from the body), the head and legs also the
  // coat round them, the coat itself and the legs under it.
  const SEES = [[1, 1, 0, 0, 0], [1, 1, 0, 0, 0], [1, 0, 1, 0, 0], [0, 0, 0, 1, 0], [0, 0, 0, 0, 1]];
  function patina(pos, nor, col, isEye, grp, cavIn) {
    const n = pos.length / 3;
    // Two buckets of points: a sparse one for what shuts a point in, a dense one for its hollowness.
    const bucket = (C, step) => {
      const g = new Map();
      for (let i = 0; i < n; i += step) {
        if (isEye[i]) continue;
        const k = (Math.floor(pos[i * 3] / C) + 512) * 1048576 + (Math.floor(pos[i * 3 + 1] / C) + 512) * 1024 + (Math.floor(pos[i * 3 + 2] / C) + 512);
        let a = g.get(k);
        if (!a) g.set(k, (a = []));
        a.push(i);
      }
      return g;
    };
    const R = 0.05, r = 0.014, GA = bucket(R, 5), GB = bucket(r, 1);
    const occ = new Float32Array(n), cav = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (isEye[i]) continue;
      const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2], nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2];
      let o = 0, cs = 0, cw = 0;
      const sees = SEES[grp[i]], g0 = grp[i];
      let cx = Math.floor(px / R), cy = Math.floor(py / R), cz = Math.floor(pz / R);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const list = GA.get((cx + a + 512) * 1048576 + (cy + b + 512) * 1024 + (cz + c + 512));
        if (!list) continue;
        for (let q = 0; q < list.length; q++) {
          const j = list[q];
          if (!sees[grp[j]]) continue;
          const dx = pos[j * 3] - px, dy = pos[j * 3 + 1] - py, dz = pos[j * 3 + 2] - pz;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > R * R || d2 < 1.6e-5) continue;
          const d = Math.sqrt(d2), h = (dx * nx + dy * ny + dz * nz) / d;
          if (h <= 0.25) continue;
          // Facing back at us counts more: that is a surface hanging over this one.
          const back = -(dx * nor[j * 3] + dy * nor[j * 3 + 1] + dz * nor[j * 3 + 2]) / d;
          o += (h - 0.25) * (1 - d / R) * (0.35 + 0.65 * Math.max(0, back));
        }
      }
      occ[i] = 1 - clamp(o * 0.1, 0, 0.85);
      if (!isNaN(cavIn[i])) { cav[i] = cavIn[i]; continue; }
      cx = Math.floor(px / r); cy = Math.floor(py / r); cz = Math.floor(pz / r);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const list = GB.get((cx + a + 512) * 1048576 + (cy + b + 512) * 1024 + (cz + c + 512));
        if (!list) continue;
        for (let q = 0; q < list.length; q++) {
          const j = list[q];
          if (grp[j] !== g0) continue;
          const dx = pos[j * 3] - px, dy = pos[j * 3 + 1] - py, dz = pos[j * 3 + 2] - pz;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > r * r || d2 < 1e-12) continue;
          const d = Math.sqrt(d2), wgt = 1 - d / r;
          cs += ((dx * nx + dy * ny + dz * nz) / d) * wgt; cw += wgt;
        }
      }
      cav[i] = cw > 0 ? cs / cw : 0;
    }
    for (let i = 0; i < n; i++) {
      if (isEye[i]) { col.set([1, 1, 1, 0], i * 4); continue; }
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const up = nor[i * 3 + 1];
      const m = fbm(x * 18, y * 18, z * 18), streak = fbm(x * 40, y * 3, z * 40);
      const convex = clamp(-cav[i] * 7, 0, 1), concave = clamp(cav[i] * 6, 0, 1);
      // Statuary bronze: dark brown metal, golden where hands and weather have rubbed it.
      let cr = 0.23 + 0.04 * (m - 0.5), cg = 0.165 + 0.03 * (m - 0.5), cb = 0.115 + 0.02 * (m - 0.5);
      const w = convex * 0.55;
      cr = lerp(cr, 0.56, w); cg = lerp(cg, 0.41, w); cb = lerp(cb, 0.26, w);
      const sh = 0.32 + 0.68 * Math.pow(occ[i], 1.4);
      cr *= sh; cg *= sh; cb *= sh;
      // Verdigris: in the hollows and shut-in places, on what faces the sky, in a few runs below.
      let pa = concave * 0.75 + (1 - occ[i]) * 0.35 + Math.max(0, up) * 0.18 * ss(0.5, 0.75, m) + 0.12 * ss(0.7, 0.82, streak) * (1 - convex) * concave;
      pa = clamp(pa - 0.14, 0, 0.6);
      const g = 0.45 + 0.4 * occ[i];
      const gr = (0.19 + 0.04 * m) * g, gg = (0.26 + 0.05 * m) * g, gb = (0.21 + 0.04 * m) * g;
      // Picked as screen (sRGB) colours; three.js wants vertex colours linear.
      col.set([lin(lerp(cr, gr, pa)), lin(lerp(cg, gg, pa)), lin(lerp(cb, gb, pa)), pa], i * 4);
    }
  }

  // Bronze material: the vertex colour's alpha (patina) takes metal away and adds roughness.
  function material(THREE) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.85, roughness: 0.44, envMapIntensity: 0.85 });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.a = opacity;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor *= 1.0 - 0.8 * vColor.a;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix(roughnessFactor, 0.82, vColor.a);');
    };
    m.customProgramCacheKey = () => 'rh-bronze';
    return m;
  }

  // The rig: joints as bones (the same names and places src/leaderview.js poses), one skinned mesh.
  let made = null;

  // Where the skirt hangs in front of and behind each leg, for the view's cloth: per leg (0 at -x)
  // and side (front, back), the cloth's angle round the coat panels' pivot (pelvis + 0.05, so figure
  // y 1.0; 0 straight down, + forward) by distance from the pivot, belt to hem.
  let clearCache = null;
  function skirtClear() {
    if (clearCache) return clearCache;
    const out = { front: [[], []], back: [[], []], pivot: 1.0 };
    for (let iv = 1; iv <= 24; iv++) {
      const v = iv / 24;
      for (let leg = 0; leg < 2; leg++) {
        const x0 = leg ? 0.14 : -0.14;
        let bf = null, bb = null;
        for (let k = 0; k <= 720; k++) {
          const fe = FRONT_EDGE + (TAU + 0.25) * k / 720, p = skirtPt(fe, v);
          const e = Math.abs(p[0] - x0);
          if (p[2] > 0 && (!bf || e < bf.e)) bf = { e, p };
          if (p[2] < 0 && (!bb || e < bb.e)) bb = { e, p };
        }
        for (const [b, arr] of [[bf, out.front[leg]], [bb, out.back[leg]]]) {
          const dy = out.pivot - b.p[1];
          arr.push({ rho: Math.hypot(dy, b.p[2]), th: Math.atan2(b.p[2], dy), w: ss(0.99, 0.72, b.p[1]) });
        }
      }
    }
    return (clearCache = out);
  }
  function rig(THREE, root, eyeMat) {
    const B = {};
    const bone = (name, parent, x, y, z) => { const b = new THREE.Bone(); b.name = 'leader-' + name; b.position.set(x || 0, y || 0, z || 0); (parent || root).add(b); B[name] = b; return b; };
    B.root = new THREE.Bone(); root.add(B.root);
    const pelvis = bone('pelvis', B.root, 0, 0.95, 0);
    const legs = [];
    for (const side of [0, 1]) {
      const s = side ? 1 : -1;
      const hip = bone('hip' + side, pelvis, s * 0.14, 0, 0);
      const kh = bone('kh' + side, hip, 0, -0.45, 0);
      const knee = bone('kn' + side, hip, 0, -0.45, 0);
      const ankle = bone('an' + side, knee, 0, -0.42, 0);
      legs.push({ hip, knee, ankle, side: s, half: kh });
    }
    const coat = [];
    const panels = [[Math.PI / 2, -1], [Math.PI, -1], [0, 1], [-Math.PI / 2, 0]];
    panels.forEach(([phi0, follow], i) => { const g = bone('c' + i, pelvis, 0, 0.05, 0); coat.push({ g, leg: follow, front: phi0 === 0 || phi0 === -Math.PI / 2 }); });
    coat[2].leg = 1; coat[3].leg = 0;
    const sabre = bone('sabre', pelvis, 0.22, 0.03, 0.02);
    const hilt = bone('hilt', sabre, 0, 0, 0);
    const torso = bone('torso', pelvis, 0, 0.05, 0);
    const chest = bone('chest', torso, 0, 0.3, 0);
    const arms = [];
    for (const side of [0, 1]) {
      const s = side ? 1 : -1;
      const shoulder = bone('sh' + side, torso, s * 0.235, 0.46, 0);
      const eh = bone('eh' + side, shoulder, 0, -0.3, 0);
      const elbow = bone('el' + side, shoulder, 0, -0.3, 0);
      const hand = bone('hd' + side, elbow, 0, -0.285, 0);
      const grip = new THREE.Group(); grip.position.y = -0.07; hand.add(grip);
      arms.push({ shoulder, elbow, hand, grip, side: s, half: eh });
    }
    const head = bone('head', torso, 0, 0.59, 0.01);

    // The geometry takes a second or two to make: made once, shared by every rig after.
    const built = made || (made = build(THREE));
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(BONES.map((n) => B[n]));
    const mesh = new THREE.SkinnedMesh(built.geo, [material(THREE), eyeMat]);
    mesh.name = 'leader-statue';
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    root.updateMatrixWorld(true);
    mesh.bind(skeleton, mesh.matrixWorld);
    // Culled only when no part of him can be on screen (his ball follows the bones: see cull.js).
    if (RH.cull) RH.cull.skinned(THREE, mesh);

    // Half joints follow their elbow or knee; a pose stamp and a bounding ball let the shadow cache keep
    // him while he stands still.
    const I = new THREE.Quaternion(), ball = new THREE.Sphere(), cv = new THREE.Vector3();
    mesh.userData.shadowBall = ball;
    const sync = () => {
      for (const a of arms) a.half.quaternion.slerpQuaternions(I, a.elbow.quaternion, 0.5);
      for (const l of legs) l.half.quaternion.slerpQuaternions(I, l.knee.quaternion, 0.5);
      let h = 0;
      for (const b of skeleton.bones) {
        const q = b.quaternion, p = b.position, sc = b.scale;
        for (const v of [q.x, q.y, q.z, q.w, p.x, p.y, p.z, sc.x, sc.y, sc.z]) h = (Math.imul(h, 31) + Math.round(v * 1e5)) | 0;
      }
      mesh.userData.pose = h;
      root.updateMatrixWorld();
      cv.set(0, 1.05, 0).applyMatrix4(root.matrixWorld);
      ball.set(cv, 1.35 * root.scale.x);
    };
    return { pelvis, legs, coat, torso, chest, arms, head, sabre, hilt, mesh, sync, stats: built, clear: skirtClear() };
  }

  RH.statue = { rig, build };
})(globalThis.RH = globalThis.RH || {});
