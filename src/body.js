// Fighter bodies: one smooth skinned mesh per fighter.
// The body is sculpted from signed-distance shapes (muscle masses, clothing layers, boots,
// a modelled head and gloved hands), meshed once with surface nets, cut cleanly along
// material borders, skinned to a 19-bone skeleton and posed every frame from
// RH.skeleton, the same joint maths the hit boxes use. Death is a small verlet ragdoll.
(function (RH) {
  'use strict';

  const M = 1 / 40;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return (a < b ? a : b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const v3 = (x, y, z) => [x, y, z];
  const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const vlerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vlen = (a) => Math.sqrt(vdot(a, a));
  const vnorm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // ---------- signed distance shapes ----------
  // t: 0 sphere, 1 ellipsoid, 2 round cone, 3 rounded box, 4 torus, 5 grown copy of other shapes.
  function dist(p, x, y, z) {
    let d;
    switch (p.t) {
      case 0: { const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2]; d = Math.sqrt(dx * dx + dy * dy + dz * dz) - p.r; break; }
      case 1: {
        let dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
        if (p.m) { const m = p.m, a = m[0] * dx + m[1] * dy + m[2] * dz, b = m[3] * dx + m[4] * dy + m[5] * dz, c = m[6] * dx + m[7] * dy + m[8] * dz; dx = a; dy = b; dz = c; }
        const r = p.rv, ax = dx / r[0], ay = dy / r[1], az = dz / r[2];
        const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
        const bx = ax / r[0], by = ay / r[1], bz = az / r[2];
        const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
        d = k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -p.rmin;
        break;
      }
      case 2: {
        const ax = x - p.a[0], ay = y - p.a[1], az = z - p.a[2], ba = p.ba;
        let t = (ax * ba[0] + ay * ba[1] + az * ba[2]) * p.inv;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        let vx = ax - ba[0] * t, vy = ay - ba[1] * t, vz = az - ba[2] * t;
        if (p.sq) { const e = p.sq, ve = (vx * e[0] + vy * e[1] + vz * e[2]) * (e[3] - 1); vx += e[0] * ve; vy += e[1] * ve; vz += e[2] * ve; }
        d = Math.sqrt(vx * vx + vy * vy + vz * vz) - (p.ra + (p.rb - p.ra) * t);
        break;
      }
      case 3: {
        let dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
        if (p.m) { const m = p.m, a = m[0] * dx + m[1] * dy + m[2] * dz, b = m[3] * dx + m[4] * dy + m[5] * dz, c = m[6] * dx + m[7] * dy + m[8] * dz; dx = a; dy = b; dz = c; }
        const qx = Math.abs(dx) - p.h[0], qy = Math.abs(dy) - p.h[1], qz = Math.abs(dz) - p.h[2];
        const mx = qx > 0 ? qx : 0, my = qy > 0 ? qy : 0, mz = qz > 0 ? qz : 0;
        d = Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - p.rr;
        break;
      }
      case 4: {
        let dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
        if (p.m) { const m = p.m, a = m[0] * dx + m[1] * dy + m[2] * dz, b = m[3] * dx + m[4] * dy + m[5] * dz, c = m[6] * dx + m[7] * dy + m[8] * dz; dx = a; dy = b; dz = c; }
        if (p.sx) { dx /= p.sx; dz /= p.sz; }
        const q = Math.sqrt(dx * dx + dz * dz) - p.R;
        d = Math.sqrt(q * q + dy * dy) - p.r;
        break;
      }
      default: {
        // Several grown layers share one list of shapes: remember its value at the last point.
        const of = p.of;
        if (of.cx === x && of.cy === y && of.cz === z) d = of.cd;
        else {
          d = 1e9;
          for (let i = 0; i < of.length; i++) { const o = of[i], od = dist(o, x, y, z); d = d === 1e9 ? od : smin(d, od, o.k); }
          of.cx = x; of.cy = y; of.cz = z; of.cd = d;
        }
        d -= p.off;
      }
    }
    // Clipping planes are rounded off so cut edges stay clean at any grid size.
    if (p.clip) for (let i = 0; i < p.clip.length; i++) { const c = p.clip[i]; d = smax(d, c[0] * x + c[1] * y + c[2] * z - c[3], p.ck); }
    if (p.cut) for (let i = 0; i < p.cut.length; i++) { const c = p.cut[i]; d = smax(d, -dist(c, x, y, z), c.k); }
    return d;
  }

  // Rotation (world to local rows) whose local y runs along dir; ref picks the local x.
  function alignY(dir, ref) {
    const y = vnorm(dir);
    let x = vsub(ref || [1, 0, 0], vmul(y, vdot(ref || [1, 0, 0], y)));
    if (vlen(x) < 1e-4) x = vsub([0, 0, 1], vmul(y, y[2]));
    x = vnorm(x);
    const z = vcross(x, y);
    return [x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]];
  }
  // Local x along n (a surface normal), local y as close to world up as possible.
  function alignX(n, up) {
    const x = vnorm(n);
    let y = vsub(up || [0, 1, 0], vmul(x, vdot(up || [0, 1, 0], x)));
    if (vlen(y) < 1e-4) y = [0, 0, 1];
    y = vnorm(y);
    const z = vcross(x, y);
    return [x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]];
  }
  // Euler XYZ rotation as world-to-local rows.
  function euler(rx, ry, rz) {
    const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
    // R = Rx * Ry * Rz (local to world); rows of R^T are its columns.
    const ae = a * e, af = a * f, be = b * e, bf = b * f;
    const R = [c * e, -c * f, d, af + be * d, ae - bf * d, -b * c, bf - ae * d, be + af * d, a * c];
    return [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
  }

  const Z3 = [0, 0, 0];
  class Sculpt {
    constructor(ck) { this.prims = []; this.subs = []; this.paint = null; this.ck = ck || 0.004; }
    _add(q, o) {
      o = o || {};
      // Every shape gets the same fields in the same order so the distance loop stays fast.
      const p = { t: q.t, c: q.c || Z3, r: q.r || 0, rv: q.rv || Z3, rmin: q.rmin || 0, a: q.a || Z3, b: q.b || Z3, ba: q.ba || Z3, inv: q.inv || 0, ra: q.ra || 0, rb: q.rb || 0,
        h: q.h || Z3, rr: q.rr || 0, R: q.R || 0, sx: q.sx || 0, sz: q.sz || 1, m: q.m || null, sq: q.sq || null, of: q.of || null, off: q.off || 0,
        clip: null, cut: null, ck: 0, k: 0, mat: 0, reg: 'T', bias: 0, fold: null, lo: null, hi: null };
      p.k = o.k === undefined ? 0.02 : o.k;
      p.mat = o.mat || 0;
      p.reg = o.reg || 'T';
      p.bias = o.bias || 0;
      p.fold = o.fold || null;
      p.ck = o.ck === undefined ? this.ck : o.ck;
      if (o.clip) p.clip = o.clip;
      if (o.cut) p.cut = o.cut;
      this._bounds(p);
      if (o.ghost) return p;
      (o.sub ? this.subs : this.prims).push(p);
      return p;
    }
    _bounds(p) {
      let lo, hi;
      if (p.t === 0) { lo = vsub(p.c, [p.r, p.r, p.r]); hi = vadd(p.c, [p.r, p.r, p.r]); }
      else if (p.t === 1) { const r = Math.max(p.rv[0], p.rv[1], p.rv[2]); lo = vsub(p.c, [r, r, r]); hi = vadd(p.c, [r, r, r]); }
      else if (p.t === 2) { const r = Math.max(p.ra, p.rb); lo = [0, 1, 2].map((i) => Math.min(p.a[i], p.b[i]) - r); hi = [0, 1, 2].map((i) => Math.max(p.a[i], p.b[i]) + r); }
      else if (p.t === 3) { const r = vlen(p.h) + p.rr; lo = vsub(p.c, [r, r, r]); hi = vadd(p.c, [r, r, r]); }
      else if (p.t === 4) { const r = (p.R + p.r) * Math.max(p.sx || 1, p.sz || 1); lo = vsub(p.c, [r, r, r]); hi = vadd(p.c, [r, r, r]); }
      else { lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9]; for (const o of p.of) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], o.lo[i] - p.off); hi[i] = Math.max(hi[i], o.hi[i] + p.off); } }
      if (p.clip) for (const c of p.clip) {
        for (let i = 0; i < 3; i++) {
          if (Math.abs(c[i]) > 0.999) { if (c[i] > 0) hi[i] = Math.min(hi[i], c[3]); else lo[i] = Math.max(lo[i], -c[3]); }
        }
      }
      p.lo = lo; p.hi = hi;
    }
    sph(c, r, o) { return this._add({ t: 0, c, r }, o); }
    ell(c, r, o) { const p = { t: 1, c, rv: r, rmin: Math.min(r[0], r[1], r[2]) }; if (o && o.rot) p.m = o.rot; return this._add(p, o); }
    cap(a, b, ra, rb, o) {
      const ba = vsub(b, a), p = { t: 2, a, b, ba, inv: 1 / Math.max(1e-9, vdot(ba, ba)), ra, rb };
      if (o && o.squash) { const e = vnorm(o.squash[0]); p.sq = [e[0], e[1], e[2], 1 / o.squash[1]]; }
      return this._add(p, o);
    }
    box(c, h, rr, o) { const p = { t: 3, c, h: h.map((v) => Math.max(1e-4, v - rr)), rr }; if (o && o.rot) p.m = o.rot; return this._add(p, o); }
    tor(c, R, r, o) { const p = { t: 4, c, R, r }; if (o && o.rot) p.m = o.rot; if (o && o.scale) { p.sx = o.scale[0]; p.sz = o.scale[1]; } return this._add(p, o); }
    grow(of, off, o) { return this._add({ t: 5, of, off }, o); }

    // Distance with culling: only shapes within band of the point are evaluated.
    dist(x, y, z, band) {
      let d = 1e9;
      const P = this.prims;
      for (let i = 0; i < P.length; i++) {
        const p = P[i], m = band + p.k, lo = p.lo, hi = p.hi;
        if (x < lo[0] - m || x > hi[0] + m || y < lo[1] - m || y > hi[1] + m || z < lo[2] - m || z > hi[2] + m) continue;
        const v = dist(p, x, y, z);
        d = d === 1e9 ? v : smin(d, v, p.k);
      }
      if (d === 1e9) return band;
      const S = this.subs;
      for (let i = 0; i < S.length; i++) {
        const p = S[i], m = band + p.k, lo = p.lo, hi = p.hi;
        if (x < lo[0] - m || x > hi[0] + m || y < lo[1] - m || y > hi[1] + m || z < lo[2] - m || z > hi[2] + m) continue;
        d = smax(d, -dist(p, x, y, z), p.k);
      }
      return d;
    }
    // Surface point along a ray from inside the shape.
    surface(from, dir) {
      dir = vnorm(dir);
      let t = 0;
      for (let i = 0; i < 400 && this.dist(from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t, 1) < 0; i++) t += 0.0015;
      const p = vadd(from, vmul(dir, t));
      return { p, n: this.normal(p[0], p[1], p[2], 0.002) };
    }
    normal(x, y, z, e) {
      const b = 1;
      const n = [this.dist(x + e, y, z, b) - this.dist(x - e, y, z, b), this.dist(x, y + e, z, b) - this.dist(x, y - e, z, b), this.dist(x, y, z + e, b) - this.dist(x, y, z - e, b)];
      return vnorm(n);
    }
  }

  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

  // Surface nets: one vertex per surface cell, one quad per crossing edge. Vertices are then
  // pulled onto the true surface and get normals from the distance gradient.
  function mesh(S, lo, hi, h) {
    const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
    const band = h * 2.6;
    const V = new Float32Array(nx * ny * nz);
    const exact = new Uint8Array(nx * ny * nz);
    const id = (i, j, k) => i + nx * (j + ny * k);
    // Blocks of 4 cells: a block whose centre is far from the surface just takes its sign.
    const BS = 4, reach = (BS * 0.5 * Math.sqrt(3) * h) * 1.7 + band;
    for (let bk = 0; bk < nz - 1; bk += BS) for (let bj = 0; bj < ny - 1; bj += BS) for (let bi = 0; bi < nx - 1; bi += BS) {
      const ci = Math.min(bi + BS, nx - 1), cj = Math.min(bj + BS, ny - 1), ck = Math.min(bk + BS, nz - 1);
      const dc = S.dist(lo[0] + (bi + ci) * 0.5 * h, lo[1] + (bj + cj) * 0.5 * h, lo[2] + (bk + ck) * 0.5 * h, reach);
      const far = Math.abs(dc) >= reach * 0.999;
      for (let k = bk; k <= ck; k++) for (let j = bj; j <= cj; j++) for (let i = bi; i <= ci; i++) {
        const q = id(i, j, k);
        if (exact[q]) continue;
        if (far) { V[q] = dc > 0 ? band : -band; continue; }
        V[q] = S.dist(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h, band);
        exact[q] = 1;
      }
    }
    const cell = new Int32Array(nx * ny * nz).fill(-1);
    const pos = [];
    const cv = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { const v = V[id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]; cv[c] = v; if (v < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (const [a, b] of EDGES) {
        if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
        const t = cv[a] / (cv[a] - cv[b]);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t;
        sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
        cnt++;
      }
      cell[id(i, j, k)] = pos.length / 3;
      pos.push(lo[0] + (i + sx / cnt) * h, lo[1] + (j + sy / cnt) * h, lo[2] + (k + sz / cnt) * h);
    }
    const quads = [];
    const quad = (a, b, c, d) => { if (a >= 0 && b >= 0 && c >= 0 && d >= 0) quads.push(a, b, c, d); };
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = V[id(i, j, k)] < 0;
      if (i < nx - 1 && j > 0 && k > 0 && (V[id(i + 1, j, k)] < 0) !== v) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)]);
      if (j < ny - 1 && i > 0 && k > 0 && (V[id(i, j + 1, k)] < 0) !== v) quad(cell[id(i - 1, j, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i - 1, j, k)]);
      if (k < nz - 1 && i > 0 && j > 0 && (V[id(i, j, k + 1)] < 0) !== v) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)]);
    }
    // Pull onto the surface and take normals from the gradient.
    const nv = pos.length / 3, nor = new Float32Array(nv * 3), P = new Float32Array(pos);
    const e = h * 0.2, b = band * 2;
    for (let v = 0; v < nv; v++) {
      let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      let gx = 0, gy = 0, gz = 1;
      for (let it = 0; it < 2; it++) {
        const d = S.dist(x, y, z, b);
        gx = S.dist(x + e, y, z, b) - d;
        gy = S.dist(x, y + e, z, b) - d;
        gz = S.dist(x, y, z + e, b) - d;
        const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        gx /= gl; gy /= gl; gz /= gl;
        const step = clamp(d, -h * 0.6, h * 0.6);
        x -= gx * step; y -= gy * step; z -= gz * step;
      }
      P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
      nor[v * 3] = gx; nor[v * 3 + 1] = gy; nor[v * 3 + 2] = gz;
    }
    // Triangles, split along the shorter diagonal and wound to face outwards.
    const tris = [];
    const L2 = (a, c) => { const dx = P[a * 3] - P[c * 3], dy = P[a * 3 + 1] - P[c * 3 + 1], dz = P[a * 3 + 2] - P[c * 3 + 2]; return dx * dx + dy * dy + dz * dz; };
    const tri = (a, b, c) => {
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const wx = P[c * 3] - P[a * 3], wy = P[c * 3 + 1] - P[a * 3 + 1], wz = P[c * 3 + 2] - P[a * 3 + 2];
      const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
      const sx = nor[a * 3] + nor[b * 3] + nor[c * 3], sy = nor[a * 3 + 1] + nor[b * 3 + 1] + nor[c * 3 + 1], sz = nor[a * 3 + 2] + nor[b * 3 + 2] + nor[c * 3 + 2];
      if (cx * sx + cy * sy + cz * sz < 0) tris.push(a, c, b); else tris.push(a, b, c);
    };
    for (let q = 0; q < quads.length; q += 4) {
      const a = quads[q], b = quads[q + 1], c = quads[q + 2], d = quads[q + 3];
      if (L2(a, c) < L2(b, d)) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
    }
    return { pos: P, nor, tris };
  }

  // ---------- skeleton ----------
  const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavicle_L', 'upperarm_L', 'forearm_L', 'hand_L',
    'clavicle_R', 'upperarm_R', 'forearm_R', 'hand_R', 'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R'];
  const B = {}; BONES.forEach((n, i) => { B[n] = i; });
  const NB = BONES.length;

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
      const dir = vnorm([0.12, s * 0.616, -0.788]);
      const el = vadd(o['shoulder' + L], vmul(dir, 12.4));
      const dir2 = vnorm(vadd(dir, [0.28, 0, 0]));
      const wr = vadd(el, vmul(dir2, 10.8));
      set(o['elbow' + L], el[0], el[1], el[2]); set(o['wrist' + L], wr[0], wr[1], wr[2]);
      const Y = dir2;
      let X = [0, -s, 0]; X = vnorm(vsub(X, vmul(Y, vdot(X, Y))));
      const Z = vcross(Y, X);
      const F = o['hand' + L + 'F'];
      set(F[0], X[0], X[1], X[2]); set(F[1], Y[0], Y[1], Y[2]); set(F[2], Z[0], Z[1], Z[2]);
      const pole = vnorm(vsub([-1, 0, 0], vmul(dir, vdot([-1, 0, 0], dir))));
      set(o['elbowPole' + L], pole[0], pole[1], pole[2]);
      set(o['kneePole' + L], 1, 0, 0.15);
    }
    return o;
  }
  // Sim point/direction to three model space (x forward, y up, z right).
  const toThree = (a) => [a[0] * M, a[2] * M, a[1] * M];

  // Bone matrices from a skeleton record, relative to the sim point (px, py, pz).
  // Written without closures or temporary arrays: it runs for both fighters every frame.
  const SIDE = ['L', 'R'];
  const KEYS = {};
  for (const L of SIDE) KEYS[L] = { clav: 'clav' + L, shoulder: 'shoulder' + L, elbow: 'elbow' + L, wrist: 'wrist' + L, hip: 'hip' + L, knee: 'knee' + L, ankle: 'ankle' + L, toe: 'toe' + L, elbowPole: 'elbowPole' + L, kneePole: 'kneePole' + L, handF: 'hand' + L + 'F', footF: 'foot' + L + 'F' };
  const FO = [0, 0, 0], FB = [0, 0, 0], FA = [0, 0, 0], F1 = [0, 0, 0], F2 = [0, 0, 0], F3 = [0, 0, 0];
  let FPX = 0, FPY = 0, FPZ = 0;
  const fP = (o, a) => { o[0] = (a[0] - FPX) * M; o[1] = (a[2] - FPZ) * M; o[2] = (a[1] - FPY) * M; return o; };
  const fD = (o, a) => { o[0] = a[0]; o[1] = a[2]; o[2] = a[1]; return o; };
  // B along the bone, A the reference made perpendicular, C = A x B; origin FO.
  function fPut(m) {
    let l = Math.hypot(FB[0], FB[1], FB[2]) || 1;
    const b0 = FB[0] / l, b1 = FB[1] / l, b2 = FB[2] / l;
    const k = FA[0] * b0 + FA[1] * b1 + FA[2] * b2;
    let a0 = FA[0] - b0 * k, a1 = FA[1] - b1 * k, a2 = FA[2] - b2 * k;
    l = Math.hypot(a0, a1, a2);
    if (l < 1e-5) { a0 = b1; a1 = -b0; a2 = 0; l = Math.hypot(a0, a1); if (l < 1e-5) { a0 = 1; a1 = 0; a2 = 0; l = 1; } }
    a0 /= l; a1 /= l; a2 /= l;
    const e = m.elements;
    e[0] = a0; e[1] = a1; e[2] = a2; e[3] = 0;
    e[4] = b0; e[5] = b1; e[6] = b2; e[7] = 0;
    e[8] = a1 * b2 - a2 * b1; e[9] = a2 * b0 - a0 * b2; e[10] = a0 * b1 - a1 * b0; e[11] = 0;
    e[12] = FO[0]; e[13] = FO[1]; e[14] = FO[2]; e[15] = 1;
  }
  function fSeg(m, from, to, ref) { fP(FO, from); fP(F1, to); FB[0] = F1[0] - FO[0]; FB[1] = F1[1] - FO[1]; FB[2] = F1[2] - FO[2]; fD(FA, ref); fPut(m); }
  // FA = perp(a) + perp(b) about FB.
  function fPerpAdd(a, b) {
    const l = Math.hypot(FB[0], FB[1], FB[2]) || 1, x0 = FB[0] / l, x1 = FB[1] / l, x2 = FB[2] / l;
    const ka = a[0] * x0 + a[1] * x1 + a[2] * x2, kb = b[0] * x0 + b[1] * x1 + b[2] * x2;
    const p0 = a[0] - x0 * ka, p1 = a[1] - x1 * ka, p2 = a[2] - x2 * ka, la = Math.hypot(p0, p1, p2) || 1;
    const q0 = b[0] - x0 * kb, q1 = b[1] - x1 * kb, q2 = b[2] - x2 * kb, lb = Math.hypot(q0, q1, q2) || 1;
    FA[0] = p0 / la + q0 / lb; FA[1] = p1 / la + q1 / lb; FA[2] = p2 / la + q2 / lb;
  }
  function frames(rec, px, py, pz, mats) {
    FPX = px; FPY = py; FPZ = pz;
    fP(FO, rec.pelvis); fD(FB, rec.pelvisF[2]); fD(FA, rec.pelvisF[0]); fPut(mats[B.hips]);
    fD(F2, rec.pelvisF[0]); fD(F3, rec.torsoF[0]);
    fP(FO, rec.pelvis); fP(F1, rec.chest); FB[0] = F1[0] - FO[0]; FB[1] = F1[1] - FO[1]; FB[2] = F1[2] - FO[2];
    FA[0] = F2[0] + F3[0]; FA[1] = F2[1] + F3[1]; FA[2] = F2[2] + F3[2]; fPut(mats[B.spine]);
    fSeg(mats[B.chest], rec.chest, rec.neck, rec.torsoF[0]);
    fD(F2, rec.headF[0]); fD(F3, rec.torsoF[0]);
    fP(FO, rec.neck); fP(F1, rec.head); FB[0] = F1[0] - FO[0]; FB[1] = F1[1] - FO[1]; FB[2] = F1[2] - FO[2];
    FA[0] = F2[0] + F3[0]; FA[1] = F2[1] + F3[1]; FA[2] = F2[2] + F3[2]; fPut(mats[B.neck]);
    fP(FO, rec.neck); fP(F1, rec.head); FO[0] = (FO[0] + F1[0]) * 0.5; FO[1] = (FO[1] + F1[1]) * 0.5; FO[2] = (FO[2] + F1[2]) * 0.5;
    fD(FB, rec.headF[2]); fD(FA, rec.headF[0]); fPut(mats[B.head]);
    for (let si = 0; si < 2; si++) {
      const K = KEYS[SIDE[si]], r = si === 1;
      fSeg(mats[r ? B.clavicle_R : B.clavicle_L], rec[K.clav], rec[K.shoulder], rec.torsoF[0]);
      fSeg(mats[r ? B.upperarm_R : B.upperarm_L], rec[K.shoulder], rec[K.elbow], rec[K.elbowPole]);
      fP(FO, rec[K.elbow]); fP(F1, rec[K.wrist]); FB[0] = F1[0] - FO[0]; FB[1] = F1[1] - FO[1]; FB[2] = F1[2] - FO[2];
      fD(F2, rec[K.elbowPole]); fD(F3, rec[K.handF][0]); fPerpAdd(F2, F3); fPut(mats[r ? B.forearm_R : B.forearm_L]);
      fP(FO, rec[K.wrist]); fD(FB, rec[K.handF][1]); fD(FA, rec[K.handF][0]); fPut(mats[r ? B.hand_R : B.hand_L]);
      fSeg(mats[r ? B.thigh_R : B.thigh_L], rec[K.hip], rec[K.knee], rec[K.kneePole]);
      fSeg(mats[r ? B.shin_R : B.shin_L], rec[K.knee], rec[K.ankle], rec[K.kneePole]);
      fSeg(mats[r ? B.foot_R : B.foot_L], rec[K.ankle], rec[K.toe], rec[K.footF][2]);
    }
  }

  // ---------- materials of the body ----------
  // Kind of surface detail: 0 cloth, 1 leather, 2 skin, 3 smooth, 4 rubber.
  const MAT = { SKIN: 0, JACKET: 1, JDARK: 2, BAND: 3, TROUSER: 4, PATCH: 5, BOOT: 6, SOLE: 7, BELT: 8, METAL: 9, GLOVE: 10, LINING: 11, HAIR: 12, CAP: 13, CANVAS: 14, STRAP: 15, SCARF: 16, EYE: 17, LENS: 18, RUBBER: 19, BANDANA: 20, BLANKET: 21, LIP: 22, KNIT: 23 };
  const NMAT = 24;

  // Three cuts of clothing: the coat and cap (0), the hooded parka (1) and the rambler's striped
  // roll-neck jumper, bush hat and spectacles (2). Each match deals every seat one of them at random
  // (src/sim.js chars); KIND is only the default. Colour tells the seats apart: jacket, band, skin, hair.
  const KIND = (id) => id & 1;
  const PATCHES = ['#6c6650', '#585c5a', '#5a4e6c', '#6a5a2a'];
  const HAIRS = ['#2e2219', '#1b1512', '#6a4a26', '#120e0c'];
  const IRIS = [['#3c5262', '#6f8a8c'], ['#3a2414', '#5a3820'], ['#3a4a2c', '#7a8c4e'], ['#2a1a10', '#4a3020']];
  const SEEDS = [7713, 5521, 9137, 3319];

  function palette(id, fit, team) {
    const mul = (hex, k) => '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');
    const P = [];
    const def = (i, c, r, m, kind, glow) => { P[i] = { c, r, m, kind, glow: glow || 0 }; };
    def(MAT.SKIN, fit.skin, 0.62, 0, 2);
    def(MAT.JACKET, fit.jacket, 0.93, 0, 0, 0.05);
    def(MAT.JDARK, mul(fit.jacket, 0.7), 0.95, 0, 0, 0.03);
    def(MAT.BAND, mul(team.main, 0.9), 0.7, 0, 0, 0.32);
    def(MAT.TROUSER, mul(fit.trousers, 1.45), 0.95, 0, 0);
    def(MAT.PATCH, PATCHES[id] || PATCHES[KIND(id)], 0.96, 0, 0);
    def(MAT.BOOT, mul(fit.boots, 1.25), 0.58, 0, 1);
    def(MAT.SOLE, '#1f1c19', 0.9, 0, 4);
    def(MAT.BELT, '#3e2c1d', 0.6, 0, 1);
    def(MAT.METAL, '#8a8780', 0.38, 0.85, 3);
    def(MAT.GLOVE, fit.gloves, 0.66, 0, 1);
    def(MAT.LINING, fit.lining, 0.97, 0, 0);
    def(MAT.HAIR, HAIRS[id] || HAIRS[KIND(id)], 0.8, 0, 0);
    def(MAT.CAP, '#6b6247', 0.95, 0, 0);
    def(MAT.CANVAS, '#6f6247', 0.95, 0, 0);
    def(MAT.STRAP, '#3a2a1c', 0.65, 0, 1);
    def(MAT.SCARF, '#3e4552', 0.97, 0, 0);
    def(MAT.EYE, '#d8d2c8', 0.25, 0, 3);
    def(MAT.LENS, '#2a1d10', 0.08, 0.4, 3);
    def(MAT.RUBBER, '#232120', 0.75, 0, 4);
    def(MAT.BANDANA, '#3f4447', 0.97, 0, 0);
    def(MAT.BLANKET, '#5d5f58', 0.98, 0, 0);
    def(MAT.LIP, mul(fit.skin, 0.82), 0.5, 0, 2);
    def(MAT.KNIT, '#e2d6bc', 0.97, 0, 0, 0.02);
    return P;
  }

  // ---------- the sculpt ----------
  // Head layout shared by the head shapes and the painted face.
  const HEAD = { eyeX: 0.08, eyeY: 1.712, eyeZ: 0.032, eyeR: 0.0125, faceZ: 0.075, faceY0: 1.57, faceY1: 1.80 };

  // Slims shapes across (not along y): the rambler is a lanky one.
  function thin(prims, f) {
    for (const p of prims) {
      if (p.t === 1) p.rv = [p.rv[0] * f, p.rv[1], p.rv[2] * f];
      else if (p.t === 2) { p.ra *= f; p.rb *= f; }
    }
  }

  function sculptBody(id, J) {
    const S = new Sculpt(0.012);
    const T = 'T';
    const lanky = id === 2;
    const hem = lanky ? 0.885 : id ? 0.8 : 0.845;
    // Trousers: seat and legs.
    S.ell([0.0, 0.955, 0], [0.11, 0.12, 0.17], { mat: MAT.TROUSER, k: 0.03, fold: [0, 1, 0, 0.12] });
    for (const s of [-1, 1]) S.ell([-0.048, 0.9, s * 0.072], [0.072, 0.085, 0.078], { mat: MAT.TROUSER, k: 0.04 });
    const legs = { '-1': [], '1': [] };
    for (const s of [-1, 1]) {
      const reg = s < 0 ? 'LL' : 'LR', L = legs[s];
      const o = (k, fold) => ({ mat: MAT.TROUSER, reg, k, fold });
      L.push(S.cap([0.0, 0.93, s * 0.098], [0.014, 0.52, s * 0.104], 0.086, 0.06, o(0.05, [0, 1, 0, 0.2])));
      L.push(S.ell([0.03, 0.75, s * 0.1], [0.064, 0.16, 0.066], o(0.05, [0, 1, 0, 0.2])));
      L.push(S.ell([0.0, 0.8, s * 0.132], [0.058, 0.12, 0.045], o(0.05, [0, 1, 0, 0.2])));
      L.push(S.ell([-0.03, 0.72, s * 0.1], [0.058, 0.15, 0.064], o(0.05, [0, 1, 0, 0.25])));
      L.push(S.ell([0.022, 0.5, s * 0.105], [0.054, 0.056, 0.054], o(0.04, [0, 1, 0, 0.7])));
      L.push(S.cap([0.014, 0.5, s * 0.105], [0.0, 0.3, s * 0.107], 0.054, 0.046, o(0.04, [0, 1, 0, 0.35])));
      L.push(S.ell([-0.024, 0.39, s * 0.107], [0.055, 0.1, 0.054], o(0.05, [0, 1, 0, 0.3])));
      // Trousers blouse over the boot tops.
      L.push(S.ell([-0.002, 0.292, s * 0.108], [0.062, 0.034, 0.061], o(0.03, [0, 1, 0, 1])));
      // Laced work boots with a chunky sole.
      const b = (k) => ({ mat: MAT.BOOT, reg, k, fold: [1, 0, 0, 0.15] });
      const shaft = S.cap([-0.004, 0.285, s * 0.108], [-0.008, 0.1, s * 0.11], 0.054, 0.052, b(0));
      const foot = S.ell([0.045, 0.062, s * 0.112], [0.128, 0.056, 0.052], b(0.03));
      const toe = S.ell([0.14, 0.047, s * 0.115], [0.062, 0.042, 0.053], b(0.03));
      const heel = S.ell([-0.052, 0.058, s * 0.11], [0.046, 0.052, 0.046], b(0.03));
      // Sole follows the foot: a grown copy of the boot's lower part, cut flat at the welt.
      S.grow([foot, toe, heel], 0.007, { mat: MAT.SOLE, reg, k: 0, clip: [[0, 1, 0, 0.03]] });
      // A stacked heel under the back of the sole, so the boot stands on a heel and a tread.
      S.box([-0.05, 0.014, s * 0.11], [0.04, 0.014, 0.044], 0.008, { mat: MAT.SOLE, reg, k: 0.004 });
      // Padded collar at the boot top and a tongue with laces.
      S.grow([shaft], 0.005, { mat: MAT.BOOT, reg, k: 0, clip: [[0, 1, 0, 0.29], [0, -1, 0, -0.262]] });
      const zc = s * 0.112;
      S.grow([foot, toe, shaft], 0.003, { mat: MAT.STRAP, reg, k: 0, clip: [[0, 0, 1, zc + 0.02], [0, 0, -1, -(zc - 0.02)], [-1, 0, 0, -0.01], [1, 0, 0, 0.13], [0, -1, 0, -0.075]] });
    }

    if (lanky) {
      for (const s of [-1, 1]) {
        thin(legs[s], 0.9);
        // Corduroy trousers turned up once over the boots.
        S.grow(legs[s].slice(6, 8), 0.007, { mat: MAT.TROUSER, reg: s < 0 ? 'LL' : 'LR', k: 0, clip: [[0, 1, 0, 0.335], [0, -1, 0, -0.3]], fold: [1, 0, 0, 0.4] });
      }
    }
    // Jacket body: belly, ribcage, chest, back, trapezius, and the skirt down to the hem.
    const jk = (k, fold) => ({ mat: MAT.JACKET, reg: T, k, fold: fold || [0, 1, 0, 0.15] });
    const torso = [];
    torso.push(S.cap([0.0, 1.1, 0], [0.0, hem - 0.03, 0], 0.182, 0.198, Object.assign(jk(0.05, [0, 1, 0, 0.3]), { squash: [[1, 0, 0], 0.7], clip: [[0, -1, 0, -hem]] })));
    torso.push(S.ell([0.006, 1.13, 0], [0.123, 0.17, 0.168], jk(0.06, [0, 1, 0, 0.35])));
    torso.push(S.ell([-0.004, 1.315, 0], [0.13, 0.16, 0.178], jk(0.06)));
    for (const s of [-1, 1]) {
      torso.push(S.ell([0.066, 1.36, s * 0.075], [0.068, 0.072, 0.084], jk(0.04)));
      torso.push(S.ell([-0.06, 1.335, s * 0.085], [0.074, 0.13, 0.088], jk(0.05)));
      torso.push(S.cap([-0.022, 1.525, s * 0.03], [-0.016, 1.466, s * 0.172], 0.052, 0.046, jk(0.05)));
    }
    if (lanky) {
      thin(torso, 0.93);
      // A knitted jumper: cream stripes round a body in the team colour, a ribbed welt at the hem.
      for (let y = hem + 0.07; y < 1.43; y += 0.078) S.grow(torso, 0.0032, { mat: MAT.KNIT, reg: T, k: 0, clip: [[0, 1, 0, y + 0.03], [0, -1, 0, -y]] });
      S.grow(torso, 0.006, { mat: MAT.JDARK, reg: T, k: 0, clip: [[0, 1, 0, hem + 0.04], [0, -1, 0, -hem + 0.001]], fold: [0, 1, 0, 0.9] });
    } else {
      // Hi-vis band round the body in the team colour.
      const bandY = id ? [1.205, 1.245] : [1.02, 1.06];
      S.grow(torso, 0.005, { mat: MAT.BAND, reg: T, k: 0, clip: [[0, 1, 0, bandY[1]], [0, -1, 0, -bandY[0]]] });
      // Placket down the front.
      S.grow(torso, 0.004, { mat: MAT.JDARK, reg: T, k: 0, clip: [[0, 0, 1, 0.017], [0, 0, -1, 0.017], [-1, 0, 0, -0.05], [0, 1, 0, 1.47], [0, -1, 0, -hem + 0.002]] });
    }

    // Sleeves: deltoid, upper arm, elbow, forearm, cuff.
    const arms = { '-1': [], '1': [] };
    for (const s of [-1, 1]) {
      const L = s < 0 ? 'L' : 'R', reg = s < 0 ? 'AL' : 'AR', A = arms[s];
      const Sh = J['shoulder' + L], E = J['elbow' + L], W = J['wrist' + L];
      const d1 = vnorm(vsub(E, Sh)), d2 = vnorm(vsub(W, E));
      const o = (k, f) => ({ mat: MAT.JACKET, reg, k, fold: [d1[0], d1[1], d1[2], f] });
      const o2 = (k, f) => ({ mat: MAT.JACKET, reg, k, fold: [d2[0], d2[1], d2[2], f] });
      A.push(S.ell(vadd(Sh, [0.0, 0.004, s * 0.016]), [0.064, 0.072, 0.06], Object.assign(o(0.05, 0.1), { rot: alignY(d1, [1, 0, 0]) })));
      A.push(S.cap(vadd(Sh, vmul(d1, 0.02)), E, 0.058, 0.046, o(0.04, 0.25)));
      A.push(S.ell(vadd(vlerp(Sh, E, 0.5), [0.014, 0, 0]), [0.048, 0.1, 0.048], Object.assign(o(0.04, 0.2), { rot: alignY(d1, [1, 0, 0]) })));
      A.push(S.sph(E, 0.047, o(0.03, 0.8)));
      const cuffAt = vsub(W, vmul(d2, 0.03));
      A.push(S.cap(E, cuffAt, 0.048, 0.039, o2(0.04, 0.35)));
      A.push(S.ell(vadd(E, vmul(d2, 0.075)), [0.05, 0.085, 0.047], Object.assign(o2(0.04, 0.3), { rot: alignY(d2, [1, 0, 0]) })));
      if (lanky) {
        thin(A, 0.9);
        // Ribbed cuffs, and the stripes carried down the sleeves.
        S.cap(vsub(W, vmul(d2, 0.075)), cuffAt, 0.041, 0.04, { mat: MAT.JDARK, reg, k: 0.004, fold: [d2[0], d2[1], d2[2], 0.9] });
        const band = (P0, d, from, to, list) => {
          const a = vadd(P0, vmul(d, from)), b = vadd(P0, vmul(d, to));
          S.grow(list, 0.003, { mat: MAT.KNIT, reg, k: 0, clip: [[d[0], d[1], d[2], vdot(d, b)], [-d[0], -d[1], -d[2], -vdot(d, a)]] });
        };
        for (const t of [0.07, 0.148, 0.226]) band(Sh, d1, t, t + 0.03, A.slice(0, 4));
        for (const t of [0.05, 0.128]) band(E, d2, t, t + 0.03, A.slice(4, 6));
      } else {
        // Rolled cuff (coat) or a knitted storm cuff (parka).
        S.cap(vsub(W, vmul(d2, id ? 0.07 : 0.085)), cuffAt, id ? 0.044 : 0.049, id ? 0.043 : 0.048, { mat: id ? MAT.JDARK : MAT.LINING, reg, k: 0.004, fold: [d2[0], d2[1], d2[2], 0.6] });
      }
      // Armband on one arm: the other side's quickest tell.
      if ((id === 0 && s < 0) || (id === 1 && s > 0)) {
        const a0 = vlerp(Sh, E, 0.42), a1 = vlerp(Sh, E, 0.62);
        S.grow(A.slice(1, 3), 0.005, { mat: MAT.BAND, reg, k: 0, clip: [[d1[0], d1[1], d1[2], vdot(d1, a1)], [-d1[0], -d1[1], -d1[2], -vdot(d1, a0)]] });
      }
    }

    // A dip in the shoulders for the neck; the collar itself is its own finer piece.
    const neckHole = S.cap([-0.016, 1.44, 0], [-0.02, 1.7, 0], 0.067, 0.067, { ghost: true, k: 0.012 });
    S.subs.push(neckHole);

    // Pockets and gear sit on the surface built so far.
    const onSurf = (y, z, ang) => S.surface([0.0, y, z * 0.3], [Math.cos(ang), 0, Math.sin(ang)]);
    const pocket = (y, z, ang, w, h, flapMat, mat) => {
      const { p, n } = onSurf(y, z, ang);
      const rot = alignX(n);
      S.box(vadd(p, vmul(n, -0.002)), [0.008, h, w], 0.006, { mat: mat || MAT.JACKET, reg: T, k: 0.004, rot });
      S.box(vadd(vadd(p, vmul(n, 0.002)), [0, h * 0.8, 0]), [0.008, h * 0.28, w + 0.004], 0.005, { mat: flapMat, reg: T, k: 0.002, rot });
    };
    if (id === 0) {
      for (const s of [-1, 1]) pocket(1.35, s * 0.085, s * 0.58, 0.046, 0.05, MAT.JDARK);
      for (const s of [-1, 1]) pocket(0.98, s * 0.11, s * 0.72, 0.058, 0.06, MAT.JDARK);
      // Satchel strap from the right shoulder to the left hip; the bag hangs there.
      const n = vnorm([0, 0.537, -0.844]);
      const strapTorso = torso.concat(arms[1].slice(0, 1));
      S.grow(strapTorso, 0.009, { mat: MAT.STRAP, reg: T, k: 0, clip: [[n[0], n[1], n[2], vdot(n, [0, 1.22, 0]) + 0.022], [-n[0], -n[1], -n[2], -(vdot(n, [0, 1.22, 0]) - 0.022)], [0, -1, 0, -0.9]] });
      const bagC = [0.0, 0.93, -0.235];
      S.box(bagC, [0.1, 0.085, 0.036], 0.022, { mat: MAT.CANVAS, reg: 'R:hips', k: 0.006, rot: euler(0, 0, 0.06) });
      S.box(vadd(bagC, [0, 0.045, -0.034]), [0.102, 0.05, 0.008], 0.006, { mat: MAT.STRAP, reg: 'R:hips', k: 0.002, rot: euler(0, 0, 0.06) });
      S.box(vadd(bagC, [0.0, 0.0, -0.043]), [0.016, 0.012, 0.004], 0.003, { mat: MAT.METAL, reg: 'R:hips', k: 0 });
    } else if (lanky) {
      // A small canvas daypack high on the back, a tin mug clipped to it, straps over both shoulders.
      S.box([-0.19, 1.29, 0], [0.05, 0.13, 0.115], 0.045, { mat: MAT.CANVAS, reg: 'R:chest', k: 0.015, fold: [0, 1, 0, 0.25] });
      S.box([-0.205, 1.39, 0], [0.042, 0.04, 0.118], 0.03, { mat: MAT.STRAP, reg: 'R:chest', k: 0.006 });
      S.box([-0.238, 1.25, 0], [0.012, 0.06, 0.07], 0.012, { mat: MAT.CANVAS, reg: 'R:chest', k: 0.01 });
      const mug = [-0.2, 1.2, 0.13];
      S.cap(vadd(mug, [0, -0.03, 0]), vadd(mug, [0, 0.03, 0]), 0.026, 0.028, { mat: MAT.METAL, reg: 'R:chest', k: 0.003 });
      S.tor(vadd(mug, [0, 0, 0.03]), 0.016, 0.0045, { mat: MAT.METAL, reg: 'R:chest', k: 0, rot: euler(Math.PI / 2, 0, 0) });
      for (const s of [-1, 1]) {
        S.grow(torso, 0.008, { mat: MAT.STRAP, reg: T, k: 0, clip: [[0, 0, 1, s * 0.1 + 0.016], [0, 0, -1, -(s * 0.1 - 0.016)], [0, -1, 0, -1.12]] });
      }
    } else {
      // Belt over the parka with a buckle and pouches.
      const belt = S.grow(torso, 0.011, { mat: MAT.BELT, reg: T, k: 0, clip: [[0, 1, 0, 1.075], [0, -1, 0, -1.035]] });
      void belt;
      const { p: bp, n: bn } = onSurf(1.055, 0, 0);
      S.box(vadd(bp, vmul(bn, 0.012)), [0.006, 0.028, 0.034], 0.004, { mat: MAT.METAL, reg: T, k: 0.002, rot: alignX(bn) });
      for (const [z, ang] of [[0.12, 0.95], [-0.12, -0.95], [0.16, 1.7]]) {
        const { p, n } = onSurf(1.025, z, ang);
        S.box(vadd(p, vmul(n, 0.03)), [0.028, 0.05, 0.04], 0.012, { mat: MAT.CANVAS, reg: 'R:hips', k: 0.005, rot: alignX(n) });
        S.box(vadd(vadd(p, vmul(n, 0.034)), [0, 0.045, 0]), [0.03, 0.012, 0.043], 0.006, { mat: MAT.STRAP, reg: 'R:hips', k: 0.002, rot: alignX(n) });
      }
      for (const s of [-1, 1]) pocket(1.36, s * 0.09, s * 0.55, 0.05, 0.055, MAT.JDARK);
      // Cargo pockets on the outer thighs.
      for (const s of [-1, 1]) {
        const { p, n } = S.surface([0.0, 0.66, s * 0.1], [0.15, 0, s]);
        const rot = alignX(n);
        S.box(vadd(p, vmul(n, 0.006)), [0.014, 0.068, 0.055], 0.01, { mat: MAT.TROUSER, reg: s < 0 ? 'LL' : 'LR', k: 0.006, rot, fold: [0, 1, 0, 0.3] });
        S.box(vadd(vadd(p, vmul(n, 0.012)), [0, 0.058, 0]), [0.012, 0.016, 0.058], 0.006, { mat: MAT.PATCH, reg: s < 0 ? 'LL' : 'LR', k: 0.003, rot });
      }
      // Backpack with a rolled blanket, straps over both shoulders.
      S.box([-0.215, 1.29, 0], [0.065, 0.17, 0.14], 0.04, { mat: MAT.CANVAS, reg: 'R:chest', k: 0.02, fold: [0, 1, 0, 0.2] });
      S.box([-0.27, 1.22, 0], [0.025, 0.08, 0.1], 0.02, { mat: MAT.CANVAS, reg: 'R:chest', k: 0.015 });
      S.cap([-0.2, 1.495, -0.17], [-0.2, 1.495, 0.17], 0.052, 0.052, { mat: MAT.BLANKET, reg: 'R:chest', k: 0.01, fold: [0, 0, 1, 0.6] });
      for (const z of [-0.1, 0.1]) S.tor([-0.2, 1.495, z], 0.054, 0.007, { mat: MAT.STRAP, reg: 'R:chest', k: 0, rot: euler(Math.PI / 2, 0, 0) });
      for (const s of [-1, 1]) {
        S.grow(torso, 0.012, { mat: MAT.STRAP, reg: T, k: 0, clip: [[0, 0, 1, s * 0.105 + 0.021], [0, 0, -1, -(s * 0.105 - 0.021)], [0, -1, 0, -1.1]] });
      }
    }
    // Knee patches sewn on by hand (not on the rambler's corduroys).
    for (const s of lanky ? [] : [-1, 1]) {
      const reg = s < 0 ? 'LL' : 'LR';
      // Cut from the knee's own shape, so the patch wraps round the leg instead of lying flat on it,
      // a touch proud of the cloth so the trouser never shows through it on a bent knee.
      const hy = id ? 0.05 : 0.058, hz = id ? 0.05 : 0.046, zc = s * 0.105, y0 = 0.5 + s * 0.004 * (id ? -1 : 1);
      S.grow(legs[s].slice(3, 7), 0.0042, { mat: MAT.PATCH, reg, k: 0, ck: 0.006, clip: [[0, 1, 0, y0 + hy], [0, -1, 0, -(y0 - hy)], [0, 0, 1, zc + hz], [0, 0, -1, -(zc - hz)], [-1, 0, 0, -0.0]] });
    }
    return S;
  }

  // Collar and scarf (coat) or the high collar and bunched hood (parka): fine detail round the
  // neck, meshed finer than the body it sits on.
  function sculptCollar(id) {
    const S = new Sculpt(0.005);
    const T = 'T';
    const hole = S.cap([-0.016, 1.38, 0], [-0.02, 1.72, 0], 0.066, 0.066, { ghost: true, k: 0.006 });
    const n = vnorm([0.32, 1, 0]);
    const top = (y) => [n[0], n[1], 0, vdot(n, [-0.02, y, 0])];
    if (id === 0) {
      const front = S.ell([0.1, 1.575, 0], [0.07, 0.085, 0.03], { ghost: true, k: 0.012 });
      S.cap([-0.015, 1.45, 0], [-0.02, 1.6, 0], 0.094, 0.084, { mat: MAT.LINING, reg: T, k: 0, cut: [hole, front], clip: [top(1.6)], fold: [0, 1, 0, 0.25] });
      for (const s of [-1, 1]) S.ell([0.086, 1.5, s * 0.056], [0.014, 0.048, 0.034], { mat: MAT.LINING, reg: T, k: 0.006, rot: euler(s * 0.25, 0, -0.25) });
      // Wool scarf wound once round the base of the collar and knotted at the front.
      S.tor([-0.012, 1.515, 0], 0.094, 0.024, { mat: MAT.SCARF, reg: T, k: 0.01, rot: euler(0, 0, 0.18), scale: [1, 1.08], fold: [0, 0, 1, 0.5] });
      S.ell([0.09, 1.49, -0.022], [0.03, 0.034, 0.036], { mat: MAT.SCARF, reg: T, k: 0.012 });
      S.cap([0.098, 1.462, -0.025], [0.118, 1.36, -0.05], 0.022, 0.017, { mat: MAT.SCARF, reg: T, k: 0.012, squash: [[1, 0, 0], 0.45], fold: [0, 1, 0, 0.6] });
      S.cap([0.096, 1.462, -0.012], [0.11, 1.39, 0.01], 0.02, 0.016, { mat: MAT.SCARF, reg: T, k: 0.012, squash: [[1, 0, 0], 0.45], fold: [0, 1, 0, 0.6] });
    } else if (id === 2) {
      // The jumper's roll neck: a ribbed tube folded over on itself.
      S.cap([-0.016, 1.45, 0], [-0.02, 1.59, 0], 0.084, 0.078, { mat: MAT.JACKET, reg: T, k: 0, cut: [hole], clip: [top(1.595)], fold: [0, 1, 0, 0.8] });
      S.tor([-0.018, 1.555, 0], 0.082, 0.02, { mat: MAT.JACKET, reg: T, k: 0.008, cut: [hole], rot: euler(0, 0, 0.12), fold: [0, 1, 0, 0.8] });
    } else {
      S.cap([-0.016, 1.45, 0], [-0.02, 1.62, 0], 0.098, 0.088, { mat: MAT.JDARK, reg: T, k: 0, cut: [hole], clip: [top(1.625)], fold: [0, 1, 0, 0.35] });
      // Zip up the front of the collar and the hood bunched behind the neck.
      // Set into the collar, so it reads as a seam instead of a stick poking out under the bandana.
      S.box([0.079, 1.5, 0], [0.002, 0.034, 0.005], 0.0015, { mat: MAT.METAL, reg: T, k: 0.002, rot: euler(0, 0, -0.05) });
      S.ell([-0.095, 1.545, 0], [0.07, 0.065, 0.12], { mat: MAT.JDARK, reg: T, k: 0.03, fold: [0, 1, 0, 0.5] });
    }
    return S;
  }

  function sculptHead(id) {
    const S = new Sculpt(0.005);
    const R = 'H', sk = (k, o) => Object.assign({ mat: MAT.SKIN, reg: R, k }, o || {});
    const H = HEAD;
    const sockets = [-1, 1].map((s) => S.ell([0.097, H.eyeY + 0.001, s * H.eyeZ], [0.017, 0.0125, 0.019], { ghost: true, k: 0.009 }));
    const cut = { cut: sockets };
    const w = id ? 1.04 : 1;
    S.ell([-0.008, 1.722, 0], [0.1, 0.108, 0.078 * w], sk(0, cut));
    S.ell([0.04, 1.746, 0], [0.062, 0.055, 0.064 * w], sk(0.03, cut));
    S.ell([0.05, 1.68, 0], [0.055, 0.05, 0.055 * w], sk(0.03, cut));
    S.ell([0.032, 1.635, 0], [0.066, 0.048, 0.053 * w], sk(0.03));
    for (const s of [-1, 1]) {
      S.ell([-0.004, 1.648, s * 0.046 * w], [0.028, 0.034, 0.016], sk(0.025));
      S.ell([0.066, 1.69, s * 0.046 * w], [0.028, 0.02, 0.022], sk(0.02, cut));
      S.ell([0.066, 1.656, s * 0.035 * w], [0.03, 0.028, 0.026], sk(0.03));
      S.ell([0.088, 1.736, s * 0.029], [0.016, 0.011, 0.028], sk(0.015, cut));
      // Eyes, with lids that leave an almond opening.
      S.sph([H.eyeX, H.eyeY, s * H.eyeZ], H.eyeR, { mat: MAT.EYE, reg: R, k: 0 });
      S.ell([H.eyeX + 0.002, H.eyeY + 0.0035, s * H.eyeZ], [0.0136, 0.0095, 0.0162], sk(0.003, { clip: [[0, -1, 0, -(H.eyeY + 0.0058)]], ck: 0.003 }));
      S.ell([H.eyeX + 0.001, H.eyeY - 0.002, s * H.eyeZ], [0.0132, 0.007, 0.0152], sk(0.003, { clip: [[0, 1, 0, H.eyeY - 0.0068]], ck: 0.003 }));
      // Ears.
      const ear = S.ell([-0.008, 1.708, s * 0.08 * w], [0.027, 0.032, 0.009], sk(0.006, { rot: euler(s * 0.25, 0, -0.18) }));
      ear.cut = [S.ell([-0.004, 1.71, s * 0.089 * w], [0.016, 0.02, 0.006], { ghost: true, k: 0.004 })];
      // Neck muscles under the jaw.
      S.cap([-0.03, 1.68, s * 0.045], [0.032, 1.52, s * 0.02], 0.016, 0.014, sk(0.02));
    }
    S.chin = S.ell([0.088, 1.6, 0], [0.024, 0.022, 0.028], sk(0.02));
    S.cap([0.096, 1.728, 0], [0.119, 1.674, 0], 0.0085, 0.0105, sk(0.012));
    S.sph([0.117, 1.668, 0], 0.0125, sk(0.008));
    for (const s of [-1, 1]) S.ell([0.105, 1.666, s * 0.0135], [0.011, 0.009, 0.009], sk(0.006));
    const mouth = S.ell([0.111, 1.6285, 0], [0.009, 0.0016, 0.021], { ghost: true, k: 0.002 });
    S.ell([0.1, 1.637, 0], [0.014, 0.012, 0.026], sk(0.012, { cut: [mouth] }));
    S.ell([0.098, 1.619, 0], [0.013, 0.0085, 0.021], sk(0.008, { cut: [mouth] }));
    S.ell([0.04, 1.585, 0], [0.012, 0.016, 0.012], sk(0.015));
    S.cap([-0.012, 1.655, 0], [-0.02, 1.49, 0], 0.053, 0.056, sk(0.03));
    S.ell([-0.05, 1.53, 0], [0.04, 0.04, 0.06], sk(0.03));

    if (id === 0) {
      // Cropped hair under a faded work cap with a sewn-on team patch.
      S.ell([-0.012, 1.726, 0], [0.105, 0.114, 0.084], { mat: MAT.HAIR, reg: R, k: 0, clip: [[1, 0, 0, 0.05], [0, -1, 0, -1.655], [0, 1, 0, 1.775]] });
      for (const s of [-1, 1]) S.ell([0.03, 1.69, s * 0.075], [0.015, 0.028, 0.008], { mat: MAT.HAIR, reg: R, k: 0.004 });
      S.ell([-0.006, 1.745, 0], [0.113, 0.1, 0.093], { mat: MAT.CAP, reg: R, k: 0, clip: [[0, -1, 0, -1.758]], fold: [0, 1, 0, 0.1] });
      // Brim: an even slab with a rounded rim, tipped down at the front.
      const bt = 0.22, bn = [Math.sin(bt), Math.cos(bt), 0], bc = [0.1, 1.766, 0];
      S.ell(bc, [0.074, 0.03, 0.08], { mat: MAT.CAP, reg: R, k: 0.004, rot: euler(0, 0, bt), ck: 0.004, clip: [[-1, 0, 0, -0.045], [bn[0], bn[1], 0, vdot(bn, bc) + 0.0055], [-bn[0], -bn[1], 0, -vdot(bn, bc) + 0.0055]] });
      S.sph([-0.006, 1.845, 0], 0.009, { mat: MAT.CAP, reg: R, k: 0.003 });
      S.box([0.104, 1.792, 0], [0.006, 0.014, 0.022], 0.003, { mat: MAT.BAND, reg: R, k: 0.002, rot: euler(0, 0, 0.42) });
    } else if (id === 2) {
      // Tousled hair under a soft bush hat with a band in the team colour; thin rectangular
      // spectacles; an easy grin.
      S.ell([-0.014, 1.725, 0], [0.106, 0.112, 0.086], { mat: MAT.HAIR, reg: R, k: 0, clip: [[1, 0, 0, 0.035], [0, -1, 0, -1.645], [0, 1, 0, 1.77]] });
      for (const s of [-1, 1]) {
        S.ell([0.028, 1.692, s * 0.077], [0.016, 0.03, 0.009], { mat: MAT.HAIR, reg: R, k: 0.004 });
        S.ell([-0.06, 1.7, s * 0.06], [0.03, 0.04, 0.03], { mat: MAT.HAIR, reg: R, k: 0.01 });
      }
      const dent = S.ell([-0.008, 1.858, 0], [0.012, 0.014, 0.07], { ghost: true, k: 0.012 });
      const crown = S.cap([-0.008, 1.75, 0], [-0.01, 1.83, 0], 0.099, 0.084, { mat: MAT.CAP, reg: R, k: 0, ck: 0.012, cut: [dent], clip: [[0, -1, 0, -1.752], [0, 1, 0, 1.848]], squash: [[1, 0, 0], 1.06], fold: [0, 1, 0, 0.2] });
      S.grow([crown], 0.004, { mat: MAT.BAND, reg: R, k: 0, clip: [[0, 1, 0, 1.784], [0, -1, 0, -1.757]] });
      // The brim: a soft disc drooping a little all round, rolled at its edge.
      const brimC = [-0.006, 1.76, 0];
      const brim = S.ell(brimC, [0.168, 0.05, 0.16], { mat: MAT.CAP, reg: R, k: 0.003, ck: 0.004, clip: [[0, 1, 0, 1.766], [0, -1, 0, -1.756]], fold: [1, 0, 0, 0.15] });
      void brim;
      S.tor([-0.006, 1.758, 0], 0.158, 0.0055, { mat: MAT.CAP, reg: R, k: 0.003, scale: [1.04, 1] });
      // Spectacles: two thin oblong frames, a bridge, arms back to the ears.
      for (const s of [-1, 1]) {
        const c = [H.eyeX + 0.03, H.eyeY - 0.001, s * (H.eyeZ + 0.002)];
        const hole = S.box(c, [0.01, 0.0112, 0.0158], 0.005, { ghost: true, k: 0 });
        S.box(c, [0.0028, 0.0158, 0.0205], 0.006, { mat: MAT.RUBBER, reg: R, k: 0, cut: [hole] });
        S.cap(vadd(c, [-0.002, 0.007, s * 0.019]), [0.0, H.eyeY + 0.006, s * 0.086], 0.0028, 0.0028, { mat: MAT.RUBBER, reg: R, k: 0.001 });
      }
      S.cap([H.eyeX + 0.031, H.eyeY + 0.005, -0.015], [H.eyeX + 0.036, H.eyeY + 0.007, 0], 0.0028, 0.0028, { mat: MAT.RUBBER, reg: R, k: 0.001 });
      S.cap([H.eyeX + 0.036, H.eyeY + 0.007, 0], [H.eyeX + 0.031, H.eyeY + 0.005, 0.015], 0.0028, 0.0028, { mat: MAT.RUBBER, reg: R, k: 0.001 });
    } else {
      // Hood up, goggles pushed onto the forehead, bandana over the mouth.
      // Solid hood with the face opening cut out; the face shows through the opening.
      const open = S.ell([0.13, 1.68, 0], [0.085, 0.112, 0.074], { ghost: true, k: 0.012 });
      const hood = S.ell([-0.018, 1.718, 0], [0.13, 0.14, 0.112], { mat: MAT.JDARK, reg: R, k: 0, cut: [open], clip: [[0, -1, 0, -1.56]], fold: [0, 1, 0, 0.35] });
      S.grow([hood], 0.004, { mat: MAT.RUBBER, reg: R, k: 0, clip: [[0, 1, 0, 1.792], [0, -1, 0, -1.774]] });
      for (const s of [-1, 1]) {
        S.ell([0.11, 1.785, s * 0.034], [0.014, 0.021, 0.026], { mat: MAT.RUBBER, reg: R, k: 0.004, rot: euler(0, 0, 0.3) });
        S.ell([0.12, 1.788, s * 0.034], [0.008, 0.017, 0.021], { mat: MAT.LENS, reg: R, k: 0.002, rot: euler(0, 0, 0.3) });
      }
      S.cap([0.122, 1.787, -0.012], [0.122, 1.787, 0.012], 0.005, 0.005, { mat: MAT.RUBBER, reg: R, k: 0.003 });
      const face = S.prims.filter((p) => p.mat === MAT.SKIN && p.c && p.c[0] > 0.0 && p.c[1] < 1.69 && p.c[1] > 1.59);
      S.grow(face.concat([S.chin]), 0.006, { mat: MAT.BANDANA, reg: R, k: 0, clip: [[0, 1, 0, 1.677], [-1, 0, 0, 0.02], [0, -1, 0, -1.565]], fold: [0, 1, 0, 0.5] });
      S.ell([0.074, 1.582, 0], [0.022, 0.034, 0.043], { mat: MAT.BANDANA, reg: R, k: 0.02, fold: [0, 1, 0, 0.5] });
    }
    return S;
  }

  // A gloved hand closed round a grip, in hand space: x palm normal, y wrist to knuckles,
  // z across the knuckles (index at -z for the right hand; side -1 mirrors it).
  function sculptHand(side, trigger) {
    const S = new Sculpt(0.004);
    const g = (k, o) => Object.assign({ mat: MAT.GLOVE, reg: 'HD', k }, o || {});
    const z = (v) => v * side;
    S.cap([0, -0.06, 0], [0, -0.012, 0], 0.041, 0.035, g(0, { squash: [[1, 0, 0], 0.74], fold: [0, 1, 0, 0.5] }));
    S.box([0.0, 0.05, 0], [0.017, 0.046, 0.041], 0.015, g(0.016));
    S.ell([-0.006, 0.056, 0], [0.015, 0.05, 0.041], g(0.016));
    S.ell([0.013, 0.03, z(-0.024)], [0.016, 0.03, 0.018], g(0.016));
    S.ell([0.011, 0.036, z(0.027)], [0.012, 0.032, 0.014], g(0.016));
    const fingers = [
      { z: -0.026, kb: 0.09, len: [0.04, 0.025, 0.021], r: 0.0095 },
      { z: -0.0085, kb: 0.093, len: [0.044, 0.028, 0.022], r: 0.0098 },
      { z: 0.009, kb: 0.09, len: [0.041, 0.026, 0.021], r: 0.0093 },
      { z: 0.025, kb: 0.082, len: [0.032, 0.02, 0.018], r: 0.0083 },
    ];
    fingers.forEach((f, i) => {
      const bends = trigger && i === 0 ? [0.3, 0.45, 0.3] : [1.25, 1.4, 0.7];
      let p = [0.003, f.kb, z(f.z)], ang = 0, r = f.r;
      S.sph(p, r * 1.12, g(0.008));
      for (let j = 0; j < 3; j++) {
        ang += bends[j];
        const q = vadd(p, [Math.sin(ang) * f.len[j], Math.cos(ang) * f.len[j], 0]);
        S.cap(p, q, r, r * 0.9, g(0.006));
        p = q; r *= 0.9;
      }
    });
    const th = [[0.008, 0.02, z(-0.03)], [0.03, 0.044, z(-0.042)], [0.05, 0.06, z(-0.036)], [0.057, 0.076, z(-0.021)]];
    S.cap(th[0], th[1], 0.013, 0.0115, g(0.012));
    S.cap(th[1], th[2], 0.0115, 0.0105, g(0.006));
    S.cap(th[2], th[3], 0.0105, 0.0092, g(0.006));
    // Strap over the back of the wrist.
    S.box([-0.03, -0.035, 0], [0.008, 0.012, 0.036], 0.005, { mat: MAT.STRAP, reg: 'HD', k: 0.004 });
    return S;
  }

  // ---------- skin weights ----------
  function chain(acc, v, js, bones, rbs, parent, rb0, scale) {
    let rem = scale;
    if (parent) {
      const n = vnorm(vsub(js[1], js[0]));
      const w = smooth(-rb0, rb0, vdot(vsub(v, js[0]), n));
      for (const [b, k] of parent) acc[b] += rem * (1 - w) * k;
      rem *= w;
    }
    for (let i = 1; i < bones.length; i++) {
      const u1 = vnorm(vsub(js[i], js[i - 1])), u2 = vnorm(vsub(js[i + 1], js[i])), n = vnorm(vadd(u1, u2));
      const w = smooth(-rbs[i - 1], rbs[i - 1], vdot(vsub(v, js[i]), n));
      acc[bones[i - 1]] += rem * (1 - w);
      rem *= w;
    }
    acc[bones[bones.length - 1]] += rem;
  }

  function weigher(J) {
    const torsoJ = [[0, 0.8, 0], [0, 1.04, 0], [0, 1.25, 0], [0, 1.7, 0]];
    const headJ = [[0, 1.4, 0], [0, 1.5, 0], [0, 1.615, 0], [0, 1.95, 0]];
    const leg = (L) => [J['hip' + L], J['knee' + L], J['ankle' + L], J['toe' + L]];
    const arm = (L) => [J['shoulder' + L], J['elbow' + L], J['wrist' + L], vadd(J['wrist' + L], vmul(vnorm(vsub(J['wrist' + L], J['elbow' + L])), 0.1))];
    return (acc, reg, v, k) => {
      if (reg === 'T') {
        const t = smooth(0.15, 0.215, Math.abs(v[2])) * smooth(1.33, 1.45, v[1]);
        chain(acc, v, torsoJ, [B.hips, B.spine, B.chest], [0.1, 0.1], null, 0, k * (1 - t * 0.55));
        const s = v[2] < 0 ? 'L' : 'R';
        acc[B['clavicle_' + s]] += k * t * 0.35;
        acc[B['upperarm_' + s]] += k * t * 0.2;
      } else if (reg === 'H') chain(acc, v, headJ, [B.chest, B.neck, B.head], [0.035, 0.03], null, 0, k);
      else if (reg === 'LL' || reg === 'LR') {
        const s = reg === 'LL' ? 'L' : 'R';
        chain(acc, v, leg(s), [B['thigh_' + s], B['shin_' + s], B['foot_' + s]], [0.08, 0.035], [[B.hips, 1]], 0.07, k);
      } else if (reg === 'AL' || reg === 'AR') {
        const s = reg === 'AL' ? 'L' : 'R';
        chain(acc, v, arm(s), [B['upperarm_' + s], B['forearm_' + s], B['hand_' + s]], [0.06, 0.012], [[B.chest, 0.45], [B['clavicle_' + s], 0.55]], 0.055, k);
      } else if (reg.startsWith('R:')) acc[B[reg.slice(2)]] += k;
    };
  }

  // ---------- turning shapes into one buffer ----------
  // Every vertex carries its own record so material borders can be cut cleanly.
  function piece(S, lo, hi, h, opts) {
    const { pos, nor, tris } = mesh(S, lo, hi, h);
    const nv = pos.length / 3;
    const xf = opts.xf; // optional 4x4 (column-major) from local to bind space
    const weigh = opts.weigh;
    const prims = S.prims;
    const verts = [];
    for (let v = 0; v < nv; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      // Per-material and per-region nearness.
      const md = new Float32Array(NMAT).fill(1);
      const rd = {};
      let best = 1e9, bp = null;
      for (const p of prims) {
        const lo = p.lo, hi = p.hi, m = 0.05 + p.k;
        if (x < lo[0] - m || x > hi[0] + m || y < lo[1] - m || y > hi[1] + m || z < lo[2] - m || z > hi[2] + m) continue;
        const d = dist(p, x, y, z);
        if (d - p.bias < best) { best = d - p.bias; bp = p; }
        if (d < md[p.mat]) md[p.mat] = d;
        if (rd[p.reg] === undefined || d < rd[p.reg]) rd[p.reg] = d;
      }
      // Ambient occlusion from the distance field along the normal.
      const nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
      let occ = 0, wsum = 0;
      for (let i = 1; i <= 4; i++) {
        const t = i * 0.011, d = S.dist(x + nx * t, y + ny * t, z + nz * t, 0.1);
        occ += Math.max(0, t - d) / t * (1 / i);
        wsum += 1 / i;
      }
      const ao = clamp(1 - occ / wsum * 1.4, 0.25, 1);
      // Convexity: edges and ridges wear lighter.
      const cv = clamp((S.dist(x - nx * 0.01, y - ny * 0.01, z - nz * 0.01, 0.1) + 0.01) / 0.01, -1, 1);
      // Bone weights blended across regions.
      const wts = new Float32Array(NB);
      if (opts.rigid !== undefined) wts[opts.rigid] = 1;
      else {
        let dmin = 1e9;
        for (const k in rd) dmin = Math.min(dmin, rd[k]);
        let tot = 0;
        const rw = {};
        for (const k in rd) { const w = Math.exp(-(rd[k] - dmin) / 0.01); if (w > 0.01) { rw[k] = w; tot += w; } }
        for (const k in rw) weigh(wts, k, [x, y, z], rw[k] / tot);
      }
      let px = x, py = y, pz = z, qx = nx, qy = ny, qz = nz;
      if (xf) {
        const e = xf;
        px = e[0] * x + e[4] * y + e[8] * z + e[12]; py = e[1] * x + e[5] * y + e[9] * z + e[13]; pz = e[2] * x + e[6] * y + e[10] * z + e[14];
        qx = e[0] * nx + e[4] * ny + e[8] * nz; qy = e[1] * nx + e[5] * ny + e[9] * nz; qz = e[2] * nx + e[6] * ny + e[10] * nz;
      }
      if (!bp) { rd.T = 0; }
      let mat = bp ? bp.mat : 0;
      if (S.paint) mat = S.paint(mat, px, py, pz);
      const fold = bp && bp.fold ? bp.fold : null;
      verts.push({ p: [px, py, pz], n: [qx, qy, qz], md, mat, ao, w: wts, fold: fold ? [fold[0] * fold[3], fold[1] * fold[3], fold[2] * fold[3]] : [0, 0, 0], head: !!opts.head, local: [x, y, z], cv });
    }
    return { verts, tris };
  }

  // Cut triangles whose corners disagree on material along the material border.
  function cutBorders(pc) {
    const { verts } = pc, out = [];
    const lerpV = (a, b, t, mat) => {
      const w = new Float32Array(NB);
      for (let i = 0; i < NB; i++) w[i] = a.w[i] + (b.w[i] - a.w[i]) * t;
      return { p: vlerp(a.p, b.p, t), n: vnorm(vlerp(a.n, b.n, t)), md: a.md, mat, ao: a.ao + (b.ao - a.ao) * t, w, fold: vlerp(a.fold, b.fold, t), head: a.head, local: vlerp(a.local, b.local, t), cv: a.cv + (b.cv - a.cv) * t };
    };
    const cache = new Map();
    const edge = (ia, ib, matA, matB) => {
      // Where the border between matA (wins at ia) and matB (wins at ib) crosses the edge.
      const key = ia < ib ? ia + ':' + ib : ib + ':' + ia;
      let hit = cache.get(key);
      if (!hit) {
        const a = verts[ia], b = verts[ib];
        const ga = a.md[matA] - a.md[matB], gb = b.md[matA] - b.md[matB];
        let t = ga === gb ? 0.5 : ga / (ga - gb);
        t = clamp(t, 0.02, 0.98);
        const va = lerpV(a, b, t, matA), vb = lerpV(a, b, t, matB);
        verts.push(va, vb);
        hit = { t, a: verts.length - 2, b: verts.length - 1, ia };
        cache.set(key, hit);
      }
      // Return the copy for each material, whichever end we came from.
      return hit;
    };
    const T = pc.tris;
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i], b = T[i + 1], c = T[i + 2];
      const ma = verts[a].mat, mb = verts[b].mat, mc = verts[c].mat;
      if (ma === mb && mb === mc) { out.push(a, b, c); continue; }
      if (ma !== mb && mb !== mc && ma !== mc) { out.push(a, b, c); continue; }
      // Rotate so the odd one out is first: o, then p, q share a material.
      let o, p, q;
      if (mb === mc) { o = a; p = b; q = c; } else if (ma === mc) { o = b; p = c; q = a; } else { o = c; p = a; q = b; }
      const mo = verts[o].mat, mp = verts[p].mat;
      const e1 = edge(o, p, mo, mp), e2 = edge(o, q, mo, mp);
      const pick = (e, m) => (verts[e.a].mat === m ? e.a : e.b);
      const o1 = pick(e1, mo), o2 = pick(e2, mo), p1 = pick(e1, mp), q2 = pick(e2, mp);
      void o1; void o2;
      out.push(o, o1, o2);
      // The p/q side uses the copies that carry p's material.
      out.push(p1, p, q, p1, q, q2);
    }
    pc.tris = out;
    return pc;
  }

  // Quadric-error decimation by half-edge collapse. Material borders and open edges stay
  // put, so the clean cuts survive; kept vertices keep their exact attributes.
  function decimate(pc, target) {
    const V = pc.verts, nv = V.length, T = pc.tris.slice(), nf = T.length / 3;
    if (nf <= target) return pc;
    const P = new Float64Array(nv * 3);
    V.forEach((v, i) => { P[i * 3] = v.p[0]; P[i * 3 + 1] = v.p[1]; P[i * 3 + 2] = v.p[2]; });
    const Q = new Float64Array(nv * 10);
    const vf = Array.from({ length: nv }, () => []);
    const fn = new Float64Array(nf * 3);
    for (let f = 0; f < nf; f++) {
      const a = T[f * 3] * 3, b = T[f * 3 + 1] * 3, c = T[f * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1e-12;
      nx /= l; ny /= l; nz /= l;
      fn[f * 3] = nx; fn[f * 3 + 1] = ny; fn[f * 3 + 2] = nz;
      const d = -(nx * P[a] + ny * P[a + 1] + nz * P[a + 2]), w = l;
      const q = [nx * nx, nx * ny, nx * nz, nx * d, ny * ny, ny * nz, ny * d, nz * nz, nz * d, d * d];
      for (let k = 0; k < 3; k++) { const v = T[f * 3 + k]; vf[v].push(f); for (let j = 0; j < 10; j++) Q[v * 10 + j] += q[j] * w; }
    }
    // Lock open-edge vertices and vertices where materials meet.
    const lock = new Uint8Array(nv), ecount = new Map();
    for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) {
      const a = T[f * 3 + k], b = T[f * 3 + (k + 1) % 3], key = a < b ? a * nv + b : b * nv + a;
      ecount.set(key, (ecount.get(key) || 0) + 1);
    }
    for (const [key, n] of ecount) if (n !== 2) { lock[Math.floor(key / nv)] = 1; lock[key % nv] = 1; }
    for (let f = 0; f < nf; f++) {
      const a = T[f * 3], b = T[f * 3 + 1], c = T[f * 3 + 2];
      if (V[a].mat !== V[b].mat || V[b].mat !== V[c].mat) { lock[a] = lock[b] = lock[c] = 1; }
    }
    const err = (q, o, x, y, z) => q[o] * x * x + 2 * q[o + 1] * x * y + 2 * q[o + 2] * x * z + 2 * q[o + 3] * x + q[o + 4] * y * y + 2 * q[o + 5] * y * z + 2 * q[o + 6] * y + q[o + 7] * z * z + 2 * q[o + 8] * z + q[o + 9];
    const qs = new Float64Array(10);
    const costTo = (u, v) => { for (let j = 0; j < 10; j++) qs[j] = Q[u * 10 + j] + Q[v * 10 + j]; return err(qs, 0, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); };
    // Binary heap of candidate collapses u -> v.
    const hc = [], hu = [], hv = [], hs = [];
    const ver = new Uint32Array(nv);
    const push = (c, u, v) => {
      let i = hc.length; hc.push(c); hu.push(u); hv.push(v); hs.push(ver[u] + ver[v] * 65536);
      while (i > 0) { const p = (i - 1) >> 1; if (hc[p] <= hc[i]) break; [hc[p], hc[i]] = [hc[i], hc[p]]; [hu[p], hu[i]] = [hu[i], hu[p]]; [hv[p], hv[i]] = [hv[i], hv[p]]; [hs[p], hs[i]] = [hs[i], hs[p]]; i = p; }
    };
    const pop = () => {
      const top = [hc[0], hu[0], hv[0], hs[0]];
      const last = hc.length - 1;
      hc[0] = hc[last]; hu[0] = hu[last]; hv[0] = hv[last]; hs[0] = hs[last];
      hc.pop(); hu.pop(); hv.pop(); hs.pop();
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < hc.length && hc[l] < hc[m]) m = l;
        if (r < hc.length && hc[r] < hc[m]) m = r;
        if (m === i) break;
        [hc[m], hc[i]] = [hc[i], hc[m]]; [hu[m], hu[i]] = [hu[i], hu[m]]; [hv[m], hv[i]] = [hv[i], hv[m]]; [hs[m], hs[i]] = [hs[i], hs[m]];
        i = m;
      }
      return top;
    };
    const alive = new Uint8Array(nf).fill(1), dead = new Uint8Array(nv);
    const consider = (a, b) => {
      if (lock[a] && lock[b]) return;
      if (!lock[a]) push(costTo(a, b), a, b);
      if (!lock[b]) push(costTo(b, a), b, a);
    };
    for (const key of ecount.keys()) consider(Math.floor(key / nv), key % nv);
    const nb = (v, out) => { out.clear(); for (const f of vf[v]) if (alive[f]) for (let k = 0; k < 3; k++) { const w = T[f * 3 + k]; if (w !== v) out.add(w); } return out; };
    const NU = new Set(), NV = new Set();
    let faces = nf;
    while (faces > target && hc.length) {
      const [, u, v, stamp] = pop();
      if (dead[u] || dead[v] || stamp !== ver[u] + ver[v] * 65536) continue;
      nb(u, NU); if (!NU.has(v)) continue;
      nb(v, NV);
      let common = 0;
      for (const w of NU) if (NV.has(w)) common++;
      if (common !== 2) continue;
      // Reject collapses that flip or squash a face.
      let ok = true;
      for (const f of vf[u]) {
        if (!alive[f]) continue;
        const a = T[f * 3], b = T[f * 3 + 1], c = T[f * 3 + 2];
        if (a === v || b === v || c === v) continue;
        const ia = (a === u ? v : a) * 3, ib = (b === u ? v : b) * 3, ic = (c === u ? v : c) * 3;
        const ux = P[ib] - P[ia], uy = P[ib + 1] - P[ia + 1], uz = P[ib + 2] - P[ia + 2], wx = P[ic] - P[ia], wy = P[ic + 1] - P[ia + 1], wz = P[ic + 2] - P[ia + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz);
        if (l < 1e-12 || (nx * fn[f * 3] + ny * fn[f * 3 + 1] + nz * fn[f * 3 + 2]) / l < 0.35) { ok = false; break; }
        // Keep triangles from getting needle thin.
        const e1 = ux * ux + uy * uy + uz * uz, e2 = wx * wx + wy * wy + wz * wz;
        if (l / Math.max(e1, e2) < 0.12) { ok = false; break; }
      }
      if (!ok) continue;
      for (const f of vf[u]) {
        if (!alive[f]) continue;
        const a = T[f * 3], b = T[f * 3 + 1], c = T[f * 3 + 2];
        if (a === v || b === v || c === v) { alive[f] = 0; faces--; continue; }
        for (let k = 0; k < 3; k++) if (T[f * 3 + k] === u) T[f * 3 + k] = v;
        vf[v].push(f);
        // Refresh the stored face normal.
        const ia = T[f * 3] * 3, ib = T[f * 3 + 1] * 3, ic = T[f * 3 + 2] * 3;
        const ux = P[ib] - P[ia], uy = P[ib + 1] - P[ia + 1], uz = P[ib + 2] - P[ia + 2], wx = P[ic] - P[ia], wy = P[ic + 1] - P[ia + 1], wz = P[ic + 2] - P[ia + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
        fn[f * 3] = nx / l; fn[f * 3 + 1] = ny / l; fn[f * 3 + 2] = nz / l;
      }
      dead[u] = 1;
      for (let j = 0; j < 10; j++) Q[v * 10 + j] += Q[u * 10 + j];
      ver[v]++;
      nb(v, NV);
      for (const w of NV) consider(v, w);
    }
    // Compact.
    const remap = new Int32Array(nv).fill(-1), verts = [], tris = [];
    for (let f = 0; f < nf; f++) {
      if (!alive[f]) continue;
      for (let k = 0; k < 3; k++) {
        const v = T[f * 3 + k];
        if (remap[v] < 0) { remap[v] = verts.length; verts.push(V[v]); }
        tris.push(remap[v]);
      }
    }
    pc.verts = verts; pc.tris = tris;
    return pc;
  }

  // ---------- painted detail ----------
  let DETAIL = null;
  function detailCanvas() {
    if (DETAIL) return DETAIL;
    const N = 256, c = RH.art.canvas(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
    const rnd = RH.rng(9917);
    // Periodic value noise.
    const grid = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
    const noise = (gr, n, x, y) => {
      const fx = x * n, fy = y * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (i, j) => gr[((i % n + n) % n) + ((j % n + n) % n) * n];
      return (at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy;
    };
    const g8 = grid(8), g16 = grid(16), g32 = grid(32), g64 = grid(64), g128 = grid(128), g4 = grid(4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = (x + y * N) * 4;
      // Cloth: a twill weave with slubs.
      const tw = Math.sin((x + y) * Math.PI / 2) * 0.5 + 0.5;
      const warp = Math.sin(x * Math.PI / 2) * 0.5 + 0.5, weft = Math.sin(y * Math.PI / 2) * 0.5 + 0.5;
      const cloth = clamp(0.35 + 0.3 * tw * (y % 4 < 2 ? warp : weft) + 0.25 * noise(g64, 64, u, v) + 0.15 * noise(g16, 16, u, v), 0, 1);
      // Leather: pebbled grain and creases.
      const pebble = Math.abs(noise(g64, 64, u, v) - 0.5) * 2;
      const leather = clamp(0.25 + 0.5 * (1 - pebble) * 0.8 + 0.25 * noise(g128, 128, u, v) + 0.2 * (noise(g8, 8, u, v) > 0.62 ? -0.4 : 0), 0, 1);
      // Skin: fine pores and soft mottling.
      const skin = clamp(0.5 + 0.3 * (noise(g128, 128, u, v) - 0.5) + 0.35 * (noise(g32, 32, u, v) - 0.5), 0, 1);
      // Grime: broad stains.
      const grime = clamp(noise(g4, 4, u, v) * 0.55 + noise(g8, 8, u, v) * 0.3 + noise(g16, 16, u, v) * 0.15, 0, 1);
      d[i] = cloth * 255; d[i + 1] = leather * 255; d[i + 2] = skin * 255; d[i + 3] = grime * 255;
    }
    g.putImageData(img, 0, 0);
    DETAIL = c;
    return c;
  }

  // The painted face: a skin layer (brows, lash lines, lips, stubble) on the left half and an
  // eye layer (whites, irises) on the right half, both projected from the front.
  const FACES = {};
  function faceCanvas(id, fit, kind) {
    if (kind === undefined) kind = KIND(id);
    const key = id + ':' + kind;
    if (FACES[key]) return FACES[key];
    const W = 256, c = RH.art.canvas(W * 2, W), g = c.getContext('2d'), H = HEAD;
    const rnd = RH.rng(SEEDS[id] || SEEDS[kind & 1]);
    const P = (z, y) => [(z + H.faceZ) / (2 * H.faceZ) * W, (1 - (y - H.faceY0) / (H.faceY1 - H.faceY0)) * W];
    const S = W / (H.faceY1 - H.faceY0); // pixels per metre (vertical)
    const SZ = W / (2 * H.faceZ);
    g.clearRect(0, 0, W * 2, W);
    // Stubble and beard shadow (coat) or a short dark beard line (parka, mostly hidden).
    const stub = kind === 1 ? 'rgba(20,12,8,' : 'rgba(46,32,22,';
    for (let i = 0; i < 2600; i++) {
      const z = (rnd() - 0.5) * 0.12, y = 1.585 + rnd() * 0.075;
      const fz = Math.abs(z);
      const jaw = y < 1.64 + fz * 0.4 && (y > 1.6 - fz || fz > 0.03);
      const lip = y > 1.633 && y < 1.648 && fz < 0.028;
      const notLips = !(y > 1.612 && y < 1.643 && fz < 0.024);
      if ((jaw || lip) && notLips && fz < 0.062) {
        const [x, yy] = P(z, y);
        g.fillStyle = stub + (0.18 + rnd() * 0.25) + ')';
        g.fillRect(x, yy, 1.2, 1.2);
      }
    }
    // Lips.
    const [lx, ly] = P(0, 1.6285);
    const lg = g.createRadialGradient(lx, ly, 2, lx, ly, 0.024 * SZ);
    lg.addColorStop(0, kind === 1 ? 'rgba(92,48,40,0.65)' : 'rgba(140,72,62,0.6)');
    lg.addColorStop(1, 'rgba(120,60,50,0)');
    g.fillStyle = lg;
    g.beginPath(); g.ellipse(lx, ly, 0.024 * SZ, 0.0125 * S, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(40,18,14,0.75)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(...P(-0.021, 1.6292)); g.quadraticCurveTo(...P(0, 1.6265), ...P(0.021, 1.6292)); g.stroke();
    for (const s of [-1, 1]) {
      // Brows: many short strokes along an arch.
      for (let i = 0; i < 70; i++) {
        const t = rnd();
        const z = s * (0.012 + t * 0.04), y = 1.7375 + Math.sin(t * Math.PI * 0.9) * 0.0045 - t * 0.002 + (rnd() - 0.5) * 0.0035 * (1 - t * 0.5);
        const [x, yy] = P(z, y);
        g.strokeStyle = id === 2 ? 'rgba(86,58,32,0.75)' : kind === 1 ? 'rgba(18,12,10,0.8)' : 'rgba(52,36,24,0.75)';
        g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * (2 + rnd() * 2), yy - 1 - rnd()); g.stroke();
      }
      // Lash line along the upper lid and a soft shadow in the socket.
      g.strokeStyle = 'rgba(16,10,8,0.9)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(...P(s * (H.eyeZ - 0.0125), H.eyeY + 0.001)); g.quadraticCurveTo(...P(s * H.eyeZ, H.eyeY + 0.0075), ...P(s * (H.eyeZ + 0.0125), H.eyeY + 0.0015)); g.stroke();
      const [ex, ey] = P(s * H.eyeZ, H.eyeY + 0.004);
      const sg = g.createRadialGradient(ex, ey, 1, ex, ey, 0.02 * SZ);
      sg.addColorStop(0, 'rgba(50,28,22,0.28)'); sg.addColorStop(1, 'rgba(50,28,22,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(ex, ey, 0.02 * SZ, 0, Math.PI * 2); g.fill();
      // Eye layer: white with soft corners, iris, pupil, a catchlight.
      const [ix, iy] = P(s * H.eyeZ, H.eyeY);
      const X = ix + W;
      const wg = g.createRadialGradient(X, iy, 1, X, iy, 0.016 * SZ);
      wg.addColorStop(0, '#e9e4da'); wg.addColorStop(0.7, '#cfc6b8'); wg.addColorStop(1, '#8a7a6c');
      g.fillStyle = wg; g.beginPath(); g.arc(X, iy, 0.018 * SZ, 0, Math.PI * 2); g.fill();
      const iris = IRIS[id] || IRIS[kind];
      const ig = g.createRadialGradient(X, iy, 0.5, X, iy, 0.0058 * SZ);
      ig.addColorStop(0, iris[1]); ig.addColorStop(0.75, iris[0]); ig.addColorStop(1, '#141010');
      g.fillStyle = ig; g.beginPath(); g.arc(X, iy, 0.0058 * SZ, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0b0807'; g.beginPath(); g.arc(X, iy, 0.0024 * SZ, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,250,0.85)'; g.beginPath(); g.arc(X + 0.0018 * SZ, iy - 0.0018 * S, 0.0011 * SZ, 0, Math.PI * 2); g.fill();
      // Upper lid shadow on the eyeball.
      const shg = g.createLinearGradient(X, iy - 0.007 * S, X, iy - 0.001 * S);
      shg.addColorStop(0, 'rgba(30,18,14,0.75)'); shg.addColorStop(1, 'rgba(30,18,14,0)');
      g.fillStyle = shg; g.fillRect(X - 0.02 * SZ, iy - 0.009 * S, 0.04 * SZ, 0.008 * S);
    }
    // Nostrils.
    for (const s of [-1, 1]) { const [nx, ny] = P(s * 0.0085, 1.6625); g.fillStyle = 'rgba(40,20,16,0.55)'; g.beginPath(); g.ellipse(nx, ny, 2.4, 1.4, 0, 0, Math.PI * 2); g.fill(); }
    // Weathered cheeks.
    for (const s of [-1, 1]) {
      const [cx, cy] = P(s * 0.045, 1.67);
      const cg = g.createRadialGradient(cx, cy, 1, cx, cy, 0.03 * SZ);
      cg.addColorStop(0, kind === 1 ? 'rgba(90,40,30,0.18)' : 'rgba(170,70,55,0.2)'); cg.addColorStop(1, 'rgba(170,70,55,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(cx, cy, 0.03 * SZ, 0, Math.PI * 2); g.fill();
    }
    void fit;
    FACES[key] = c;
    return c;
  }

  // ---------- assembling the fighter mesh ----------
  const GEOS = {};
  // Grid spacing in metres for each part.
  const RES = { body: 0.0125, collar: 0.0055, head: 0.0046, hand: 0.0045 };
  // The meshed parts depend only on the cut of the clothes (KIND), so the two fighters that share
  // one are sculpted once; only the colours are packed per fighter.
  const BASES = {};
  function buildPieces(THREE, kind) {
    if (BASES[kind]) return BASES[kind];
    const id = kind, t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
    const rec = bindRecord();
    const J = {};
    for (const n of RH.skeleton.JOINTS) if (rec[n]) J[n] = toThree(rec[n]);
    const bindM = Array.from({ length: NB }, () => new THREE.Matrix4());
    frames(rec, 0, 0, 0, bindM);
    const weigh = weigher(J);
    const pieces = [], parts = [];
    const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
    const add = (name, S, lo, hi, h, o) => {
      const t = now();
      const pc = cutBorders(piece(S, lo, hi, h, o));
      if (o.keep) decimate(pc, o.keep);
      pieces.push(pc);
      parts.push({ name, tris: pc.tris.length / 3, ms: Math.round(now() - t) });
    };
    add('body', sculptBody(id, J), [-0.33, -0.01, -0.68], [0.3, 1.64, 0.68], RES.body, { weigh, keep: 18000 });
    add('collar', sculptCollar(id), [-0.2, 1.4, -0.145], [0.16, 1.68, 0.145], RES.collar, { weigh, keep: 2600 });
    // The head is drawn 6% large, a touch of stylisation that helps it read at range, and sits
    // a little low so the collar hides most of the neck.
    const HS = 1.06, hx = [HS, 0, 0, 0, 0, HS, 0, 0, 0, 0, HS, 0, 0, 1.6 * (1 - HS) - 0.025, 0, 1];
    const wide = id === 2 ? 0.05 : 0; // the bush hat's brim
    add('head', sculptHead(id), [-0.17 - wide, 1.47, -0.145 - wide], [0.165 + wide, 1.87 + wide * 0.4, 0.145 + wide], RES.head, { weigh, head: true, keep: 9000, xf: hx });
    for (const s of [-1, 1]) {
      const m = bindM[s < 0 ? B.hand_L : B.hand_R];
      add('hand', sculptHand(s, s > 0), [-0.05, -0.08, -0.075], [0.085, 0.135, 0.075], RES.hand, { rigid: s < 0 ? B.hand_L : B.hand_R, xf: m.elements, keep: 2200 });
    }
    BASES[kind] = { bindM, pieces, parts, ms: (typeof performance !== 'undefined' ? performance.now() : 0) - t0 };
    return BASES[kind];
  }

  function buildGeometry(THREE, id, fit, team, kind) {
    if (kind === undefined) kind = KIND(id);
    const key = id + ':' + kind;
    if (GEOS[key]) return GEOS[key];
    const t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
    const { bindM, pieces, parts } = buildPieces(THREE, kind);
    // Pack.
    const pal = palette(id, fit, team);
    const cols = pal.map((p) => new THREE.Color(p.c));
    let nv = 0, ni = 0;
    for (const pc of pieces) { nv += pc.verts.length; ni += pc.tris.length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), matA = new Float32Array(nv * 4);
    const fold = new Float32Array(nv * 3), face = new Float32Array(nv), fuv = new Float32Array(nv * 2), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
    const index = new Uint32Array(ni);
    const H = HEAD;
    const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
    let vo = 0, io = 0;
    for (const pc of pieces) {
      for (let i = 0; i < pc.tris.length; i++) index[io++] = pc.tris[i] + vo;
      for (const v of pc.verts) {
        const o = vo++;
        pos.set(v.p, o * 3); nor.set(vnorm(v.n), o * 3);
        const P = pal[v.mat], cc = cols[v.mat];
        // Colour: material, dust towards the ground, a little unevenness, ambient occlusion.
        const [x, y, z] = v.p;
        let k = v.ao * (0.94 + 0.12 * hash(Math.floor(x * 30), Math.floor(y * 30), Math.floor(z * 30)));
        // Worn edges on fabric and leather, sun-faded tops of the shoulders and cap.
        if (P.kind <= 1) k *= 1 + Math.max(0, v.cv - 0.15) * 0.45;
        if (P.kind === 0) k *= 1 + Math.max(0, v.n[1]) * 0.1;
        let r = cc.r * k, gg = cc.g * k, b = cc.b * k;
        if (y < 0.45 && v.mat !== MAT.SOLE) { const dust = (1 - y / 0.45) * 0.22; r += (0.13 - r) * dust; gg += (0.1 - gg) * dust; b += (0.07 - b) * dust; }
        col[o * 3] = r; col[o * 3 + 1] = gg; col[o * 3 + 2] = b;
        matA[o * 4] = P.r; matA[o * 4 + 1] = P.m; matA[o * 4 + 2] = P.kind; matA[o * 4 + 3] = P.glow;
        fold.set(v.fold, o * 3);
        // Face projection.
        if (v.head && (v.mat === MAT.SKIN || v.mat === MAT.EYE)) {
          const lz = v.local[2], ly = v.local[1];
          const u = (lz + H.faceZ) / (2 * H.faceZ), vv = (ly - H.faceY0) / (H.faceY1 - H.faceY0);
          const eye = v.mat === MAT.EYE;
          fuv[o * 2] = eye ? 0.5 + u * 0.5 : u * 0.5; fuv[o * 2 + 1] = vv;
          face[o] = eye ? 1 : smooth(0.05, 0.45, v.n[0]) * (u > 0 && u < 1 && vv > 0 && vv < 1 ? 1 : 0);
        }
        // Four strongest bones.
        const idx = [0, 1, 2, 3], wv = [0, 0, 0, 0];
        for (let bi = 0; bi < NB; bi++) {
          const w = v.w[bi];
          if (w <= wv[3]) continue;
          let j = 3;
          while (j > 0 && wv[j - 1] < w) { wv[j] = wv[j - 1]; idx[j] = idx[j - 1]; j--; }
          wv[j] = w; idx[j] = bi;
        }
        const tot = wv[0] + wv[1] + wv[2] + wv[3] || 1;
        for (let j = 0; j < 4; j++) { si[o * 4 + j] = wv[j] > 0 ? idx[j] : 0; sw[o * 4 + j] = wv[j] / tot; }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aMat', new THREE.BufferAttribute(matA, 4));
    geo.setAttribute('aFold', new THREE.BufferAttribute(fold, 3));
    geo.setAttribute('aFace', new THREE.BufferAttribute(face, 1));
    geo.setAttribute('aFaceUv', new THREE.BufferAttribute(fuv, 2));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingSphere();
    const ms = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
    GEOS[key] = { geo, bindM, tris: ni / 3, verts: nv, ms, parts };
    return GEOS[key];
  }

  // ---------- the material ----------
  function bodyMaterial(THREE, kit, L, id, fit, kind) {
    const detail = new THREE.CanvasTexture(detailCanvas());
    detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
    detail.anisotropy = 4;
    const face = new THREE.CanvasTexture(faceCanvas(id, fit, kind));
    face.colorSpace = THREE.SRGBColorSpace;
    face.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMap: L.env, envMapIntensity: 0.35 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.tDetail = { value: detail };
      sh.uniforms.tFace = { value: face };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec4 aMat; attribute vec3 aFold; attribute float aFace; attribute vec2 aFaceUv;
varying vec4 vMat; varying vec3 vFold; varying float vFace; varying vec2 vFaceUv; varying vec3 vObj; varying vec3 vObjN;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vMat = aMat; vFold = aFold; vFace = aFace; vFaceUv = aFaceUv; vObj = position; vObjN = normal;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tDetail; uniform sampler2D tFace;
varying vec4 vMat; varying vec3 vFold; varying float vFace; varying vec2 vFaceUv; varying vec3 vObj; varying vec3 vObjN;
vec4 triRH(vec3 p, vec3 w, float s) { return texture2D(tDetail, p.zy * s) * w.x + texture2D(tDetail, p.xz * s) * w.y + texture2D(tDetail, p.xy * s) * w.z; }
vec3 bumpRH(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
  vec3 vSigmaX = dFdx(surf_pos.xyz); vec3 vSigmaY = dFdy(surf_pos.xyz); vec3 vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN); vec3 R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
vec3 twRH = pow(abs(normalize(vObjN)), vec3(4.0)); twRH /= (twRH.x + twRH.y + twRH.z);
float kindRH = vMat.z;
float scaleRH = kindRH < 0.5 ? 7.0 : kindRH < 1.5 ? 9.0 : kindRH < 2.5 ? 18.0 : 9.0;
vec4 dtRH = triRH(vObj, twRH, scaleRH);
vec4 grRH = triRH(vObj, twRH, 1.3);
float hRH = kindRH < 0.5 ? dtRH.r : kindRH < 1.5 ? dtRH.g : kindRH < 2.5 ? dtRH.b : kindRH < 3.5 ? 0.5 : dtRH.g;
float foldRH = 0.0;
float fsRH = length(vFold);
if (fsRH > 0.001) foldRH = sin(dot(vObj, vFold / fsRH) * 150.0 + grRH.a * 14.0 + dtRH.a * 0.0) * fsRH * smoothstep(0.25, 0.65, grRH.b);
diffuseColor.rgb *= (kindRH < 0.5 ? 0.88 + 0.24 * hRH : kindRH < 2.5 ? 0.82 + 0.36 * hRH : 1.0) * (1.0 + 0.1 * foldRH) * (0.86 + 0.24 * grRH.a);
if (vFace > 0.001) { vec4 fRH = texture2D(tFace, vFaceUv); diffuseColor.rgb = mix(diffuseColor.rgb, fRH.rgb, fRH.a * vFace); }
float fadeRH = clamp(1.6 - length(vViewPosition) * 0.1, 0.0, 1.0);
float bumpRHh = (hRH * (kindRH < 0.5 ? 0.0003 : kindRH < 1.5 ? 0.0004 : kindRH < 2.5 ? 0.00012 : 0.0002) + foldRH * 0.0045) * fadeRH;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.x * (0.9 + 0.2 * hRH), 0.04, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = bumpRH(-vViewPosition, normal, vec2(dFdx(bumpRHh), dFdy(bumpRHh)), faceDirection);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vMat.w;`);
    };
    mat.customProgramCacheKey = () => 'rhbody';
    // Its own two pictures go when it goes.
    mat.addEventListener('dispose', () => { detail.dispose(); face.dispose(); });
    return mat;
  }

  // ---------- the live fighter ----------
  // Ragdoll particle radii (sim units), in RH.skeleton.JOINTS order (without the gun).
  // Sized to the drawn mesh (head with its cap or hood, the padded chest, a gloved fist at
  // the wrist) so a body at rest lies on the floor instead of sinking into it.
  const RAD = [6.4, 7.2, 4.4, 6.2, 4.6, 3.3, 2.9, 1.8, 4.6, 3.3, 2.9, 1.8, 4.5, 4.2, 3.2, 2.9, 4.5, 4.2, 3.2, 2.9];
  const NP = 20;
  const LINKS = [
    [0, 1], [1, 2], [2, 3], [0, 4], [0, 8], [4, 8], [4, 5], [5, 6], [6, 7], [8, 9], [9, 10], [10, 11],
    [1, 12], [12, 13], [13, 14], [14, 15], [1, 16], [16, 17], [17, 18], [18, 19],
    [1, 13], [1, 17], [13, 17], [2, 13], [2, 17], [2, 12], [2, 16], [0, 13, 0.4], [0, 17, 0.4], [1, 4], [1, 8], [3, 1, 0.6], [3, 13, 0.3], [3, 17, 0.3],
    [5, 7, 0.8], [9, 11, 0.8], [4, 13, 0.3], [8, 17, 0.3],
  ];

  // Damped spring on two fields of an object (semi-implicit, steady at any frame rate here).
  function spring(o, x, v, k, c, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { o[v] += (-k * o[x] - c * o[v]) * h; o[x] += o[v] * h; }
  }
  const LIMBS = [[4, 5, 6], [8, 9, 10], [13, 14, 15], [17, 18, 19]];
  const R1 = [0, 0, 0], U1 = [0, 0, 0], HU = [0, 0, 0];
  // Where the drawn body stands (its height damped on steps); solve only reads x, y, z of it.
  const SP = { x: 0, y: 0, z: 0 };

  function fighter(kit, id, opts) {
    const { THREE } = kit;
    const L = opts.look, fit = opts.outfit, team = opts.team;
    const kind = opts.kind === undefined ? KIND(id) : opts.kind;
    const G = buildGeometry(THREE, id, fit, team, kind);
    const root = new THREE.Group();
    const bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = false; root.add(b); return b; });
    const inv = G.bindM.map((m) => m.clone().invert());
    const skel = new THREE.Skeleton(bones, inv);
    const material = bodyMaterial(THREE, kit, L, id, fit, kind);
    const body = new THREE.SkinnedMesh(G.geo, material);
    body.bind(skel, new THREE.Matrix4());
    // Culled only when no part of it can be on screen (its ball follows the bones: see cull.js).
    if (!(RH.cull && RH.cull.skinned(THREE, body))) body.frustumCulled = false;
    // The shadow map is baked once per world change, so moving bodies use a soft blob instead.
    body.castShadow = false;
    body.receiveShadow = true;
    body.name = 'fighter-body';
    root.add(body);
    const hold = new THREE.Group();
    hold.name = 'hold';
    root.add(hold);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1),
      new THREE.MeshBasicMaterial({ map: kit.texture(RH.art.puff(false)), color: 0x000000, transparent: true, opacity: 0.65, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    root.add(shadow);

    const STANCE_DRV = ['crouch', 'kneelK', 'flat', 'legsBack', 'hipsDown', 'brace', 'knees', 'low'];
    const mats = bones.map((b) => b.matrix);
    const rec = RH.skeleton.create();
    const raw = {}, d = { phase: 0, breathe: Math.random() * 6 };
    const st = { walk: null, feetYaw: null, turning: false, ground: true, vz: 0, fwd: 0, side: 0, squat: 0, squatV: 0, fp: 0, fpV: 0, fr: 0, frV: 0, fy: 0, fyV: 0, init: false };
    // had: every kind of gun this body has held; again: whether it held one like the present one before.
    const guns = {}, had = {};
    let again = false;
    const model = {
      root, body, bones, skeleton: skel, hold, guns, shadow, type: null, dead: 0, rec, kind, drv: d,
      stats: { tris: G.tris, verts: G.verts, ms: G.ms, parts: G.parts },
    };
    const holdM = new THREE.Matrix4(), tmpM = new THREE.Matrix4();

    model.equip = (type) => {
      if (model.type === type) return;
      if (opts.stow) model.stow();
      else if (model.type) guns[model.type].visible = false;
      if (!guns[type]) { guns[type] = opts.weapon(kit, type); hold.add(guns[type]); }
      guns[type].visible = true;
      model.type = type;
      again = !!had[type];
      had[type] = true;
    };
    // Hands the gun back to the shared rack (src/view.js), for the next fighter who draws one of its kind.
    model.stow = () => {
      const t = model.type;
      if (!t || !opts.stow) return;
      const g = guns[t];
      hold.remove(g);
      delete guns[t];
      model.type = null;
      opts.stow(t, g);
    };

    // Hits: the torso and head snap away along the shot.
    model.hit = (dx, dy, dmg, head) => {
      const a = d.aim || 0, f = (dx || 0) * Math.cos(a) + (dy || 0) * Math.sin(a), r = -(dx || 0) * Math.sin(a) + (dy || 0) * Math.cos(a);
      const k = clamp((dmg || 20) / 30, 0.35, 1.5) * (head ? 1.3 : 1);
      st.fpV += f * k * 6; st.frV += r * k * 5; st.fyV += (r >= 0 ? 1 : -1) * k * 2.5 * (0.5 + Math.random());
      st.fkV = (st.fkV || 0) + k * 9;
    };

    const setBones = (px, py, pz) => {
      frames(rec, px, py, pz, mats);
      for (const b of bones) b.matrixWorldNeedsUpdate = true;
    };
    const placeGun = (px, py, pz) => {
      const g = rec.gun, F = rec.gunF;
      const e = holdM.elements;
      e[0] = F[0][0]; e[1] = F[0][2]; e[2] = F[0][1]; e[3] = 0;
      e[4] = F[2][0]; e[5] = F[2][2]; e[6] = F[2][1]; e[7] = 0;
      e[8] = F[1][0]; e[9] = F[1][2]; e[10] = F[1][1]; e[11] = 0;
      e[12] = (g[0] - px) * M; e[13] = (g[2] - pz) * M; e[14] = (g[1] - py) * M; e[15] = 1;
      holdM.decompose(hold.position, hold.quaternion, hold.scale);
      hold.scale.setScalar((RH.skeleton.HOLD[model.type] || RH.skeleton.HOLD[String(model.type).replace(/1$/, '')] || RH.skeleton.HOLD.smg).scale);
    };

    // ---- foot locking ----
    // The pose is stateless, so a change of direction or pace would let a planted foot skate.
    // A planted foot is pinned where it landed (up to a few units of give), and lets go
    // smoothly when it lifts. Visual only: the hitboxes stay on the stateless pose.
    const feet = [{ on: false, x: 0, y: 0, ox: 0, oy: 0 }, { on: false, x: 0, y: 0, ox: 0, oy: 0 }];
    const FK = [['ankleL', 'toeL', 'hipL', 'kneeL', 'kneePoleL'], ['ankleR', 'toeR', 'hipR', 'kneeR', 'kneePoleR']];
    const LT = [0, 0, 0];
    function lockFeet(dt, ground) {
      const s = RH.skeleton.stanceFor(d), R = RH.skeleton.REST;
      for (let si = 0; si < 2; si++) {
        const F = feet[si], K = FK[si], an = rec[K[0]], tp = rec[K[1]];
        const ph = (d.phase + (si ? 0.5 : 0)) % 1;
        if (ground && d.air < 0.15 && d.move > 0.15 && ph < s - 0.02) {
          // The contact point: the heel early in the stance, the ball of the foot once the
          // heel peels up (both are still in between), so the roll itself is never fought.
          const w = smooth(0.25, 0.5, ph / s), cx = an[0] + (tp[0] - an[0]) * w, cy = an[1] + (tp[1] - an[1]) * w;
          if (!F.on) { F.on = true; F.x = cx + F.ox; F.y = cy + F.oy; }
          let ox = F.x - cx, oy = F.y - cy;
          const l = Math.hypot(ox, oy), cap = 5;
          if (l > cap) { ox *= cap / l; oy *= cap / l; F.x = cx + ox; F.y = cy + oy; }
          F.ox = ox; F.oy = oy;
        } else {
          F.on = false;
          const k = Math.exp(-16 * dt); F.ox *= k; F.oy *= k;
        }
        if (Math.abs(F.ox) + Math.abs(F.oy) < 0.02) continue;
        const toe = rec[K[1]], x0 = an[0], y0 = an[1], z0 = an[2];
        LT[0] = x0 + F.ox; LT[1] = y0 + F.oy; LT[2] = z0;
        RH.skeleton.ik(rec[K[3]], an, rec[K[2]], LT, R.thigh, R.shin, rec[K[4]]);
        toe[0] += an[0] - x0; toe[1] += an[1] - y0; toe[2] += an[2] - z0;
      }
    }

    // ---- idle and inertia (drawn only) ----
    // Springs for the gun lagging behind the aim, a slow weight shift, the head looking about and
    // the odd look over the gun, plus how winded the fighter is. Each fidget waits for a calm moment
    // (standing, not shooting, reloading or aiming) and any action cuts it short.
    const idl = { calm: 0, next: 2 + Math.random() * 4, kind: -1, t: 0, len: 0,
      shift: 0, shiftV: 0, shiftT: (Math.random() - 0.5) * 1.4, lookY: 0, lookYV: 0, lookP: 0, lookPV: 0,
      ins: 0, insV: 0, swY: 0, swYV: 0, swP: 0, swPV: 0, puff: 0, aim: null, pitch: 0, seed: Math.random() * 100 };
    function idle(p, dt, raw, free) {
      // Inertia: the gun hangs back on a fast turn and swings through a little when it stops.
      if (idl.aim === null) { idl.aim = d.aim; idl.pitch = d.pitch; }
      const wy = RH.wrapAngle(d.aim - idl.aim) / Math.max(dt, 1e-3), wp = (d.pitch - idl.pitch) / Math.max(dt, 1e-3);
      idl.aim = d.aim; idl.pitch = d.pitch;
      const hold = 1 - 0.7 * (d.ads || 0);
      idl.swYV -= clamp(wy, -14, 14) * 2.0 * hold * dt;
      idl.swPV -= clamp(wp, -10, 10) * 1.5 * hold * dt;
      spring(idl, 'swY', 'swYV', 90, 11, dt); spring(idl, 'swP', 'swPV', 110, 12, dt);
      d.swayY = clamp(idl.swY, -0.22, 0.22); d.swayP = clamp(idl.swP, -0.16, 0.16);
      // Winded: builds while running and fades over a few seconds of standing.
      const run = smooth(0.6, 1.1, d.amp) * (1 - d.air);
      idl.puff += ((run > 0.2 ? 1 : 0) - idl.puff) * (1 - Math.exp(-(run > 0.2 ? 0.25 : 0.35) * dt));
      d.puff = idl.puff * (1 - 0.6 * d.move);
      // Calm: standing still with the gun down.
      const busy = d.move > 0.15 || d.air > 0.1 || (p.recoil || 0) > 0.02 || p.reload > 0 || (p.ads || 0) > 0.05 || p.charge > 0 || !free || Math.abs(wy) > 2.5;
      idl.calm = busy ? 0 : idl.calm + dt;
      if (busy) { idl.kind = -1; idl.next = Math.max(idl.next, 1.5 + Math.random() * 2); }
      else if (idl.kind < 0 && (idl.next -= dt) <= 0) {
        // 0: look round, 1: look the gun over, 2: settle onto the other leg.
        const r = Math.random();
        idl.kind = r < 0.45 ? 0 : r < 0.72 ? 1 : 2; idl.t = 0;
        idl.len = idl.kind === 0 ? 2.6 + Math.random() * 1.6 : idl.kind === 1 ? 2.2 : 0.01;
        if (idl.kind === 2) { idl.shiftT = -Math.sign(idl.shiftT || 1) * (0.55 + Math.random() * 0.45); idl.kind = -1; }
        idl.dir = Math.random() < 0.5 ? -1 : 1;
        idl.next = 4 + Math.random() * 6;
      }
      let ly = 0, lp = 0, ins = 0;
      if (idl.kind >= 0) {
        idl.t += dt;
        const u = clamp(idl.t / idl.len, 0, 1), env = smooth(0, 0.18, u) * (1 - smooth(0.78, 1, u));
        if (idl.kind === 0) {
          // A glance one way, a pause, then across to the other side and back to the front.
          const sweep = u < 0.45 ? smooth(0.05, 0.3, u) : 1 - 2 * smooth(0.45, 0.75, u);
          ly = idl.dir * 0.75 * sweep * env; lp = (0.08 + 0.05 * Math.sin(idl.t * 2.1)) * env * -1 + 0.04 * env;
        } else {
          ins = env; lp = 0.05 * env;
        }
        if (u >= 1) idl.kind = -1;
      }
      // Idle weight: settles onto a leg after a while still; any movement brings it back square.
      const settle = smooth(1.2, 3, idl.calm);
      const sway = Math.sin(idl.seed + idl.calm * 0.7) * 0.08;
      const shiftWant = (idl.shiftT + sway) * settle;
      idl.shiftV += (shiftWant - idl.shift) * 26 * dt; spring(idl, 'shift', 'shiftV', 0, 7, dt);
      idl.lookYV += (ly - idl.lookY) * 70 * dt; spring(idl, 'lookY', 'lookYV', 0, 13, dt);
      idl.lookPV += (lp - idl.lookP) * 70 * dt; spring(idl, 'lookP', 'lookPV', 0, 13, dt);
      idl.insV += (ins - idl.ins) * 60 * dt; spring(idl, 'ins', 'insV', 0, 12, dt);
      d.shift = clamp(idl.shift, -1, 1) * (1 - 0.6 * (d.crouch || 0)) * (1 - (d.legsBack || 0)); d.lookY = idl.lookY; d.lookP = idl.lookP; d.inspect = clamp(idl.ins, 0, 1);
      // A slow tilt of the head as the weight settles, so the stance never looks frozen.
      d.cant = d.shift * 0.06 + Math.sin(idl.seed * 1.3 + idl.calm * 0.45) * 0.03 * settle;
    }

    // ---- alive ----
    function alive(p, dt, floor) {
      model.equip(RH.heldMake ? RH.heldMake(p) : RH.heldType(p));
      const held = guns[model.type];
      // Dancing to a Booget bomb: the weapon is put away while the hands are busy.
      held.visible = !(RH.skeleton.danceK && RH.skeleton.danceK(p) > 0.5);
      if (held.userData.animate) held.userData.animate(dt, 1 - p.blastCool / p.blastTotal, p.charge / RH.WEAPONS.knol.charge);
      // The loot guns animate themselves from the same state the first-person view uses.
      if (held.userData.tick) {
        const w = RH.WEAPONS[RH.heldType(p)];
        const ts = st.tick || (st.tick = { who: model });
        ts.again = again;
        ts.time = (st.clock = (st.clock || 0) + dt);
        // Shots are timed against this body's own clock: a new shot restarts it.
        if (p.shotAt !== st.lastShotAt) { st.lastShotAt = p.shotAt; st.shotClock = ts.time; }
        ts.shotAt = p.shotType === RH.heldType(p) ? st.shotClock : -9; ts.hand = p.hand;
        ts.charge = w.charge && p.charge > 0 ? Math.min(1, p.charge / w.charge) : 0;
        ts.hold = w.hold && p.charge > 0 ? p.charge : 0;
        ts.ready = w.rate > 1.5 ? 1 - Math.min(1, Math.max(0, p.cool) / w.rate) : 1;
        ts.ammo = p.weapon && Number.isFinite(p.weapon.ammo) ? p.weapon.ammo / w.ammo : 1;
        ts.reload = p.reload > 0 && w.reload ? 1 - p.reload / w.reload : -1;
        if (p.switchAt !== st.lastSwitchAt) { st.lastSwitchAt = p.switchAt; st.switchClock = ts.time; }
        ts.draw = ts.time - (st.switchClock || -9);
        ts.link = 0; ts.move = Math.min(1, Math.hypot(p.vx, p.vy) / RH.SPEED);
        held.userData.tick(dt, ts);
      }
      RH.skeleton.drivers(p, raw);
      const ease = (rate) => 1 - Math.exp(-rate * dt);
      const pz = p.z || 0;
      if (!st.init || st.walk === null || Math.abs(p.walk - st.walk) > 400) {
        st.init = true; st.walk = p.walk || 0; st.vx = p.vx; st.vy = p.vy; feet[0].on = feet[1].on = false; feet[0].ox = feet[0].oy = feet[1].ox = feet[1].oy = 0; st.feetYaw = p.aim; st.fwd = raw.fwd; st.side = raw.side; st.ground = p.ground !== false;
        st.aim = raw.aim; st.pitch = raw.pitch; st.z = pz; st.dash = raw.dash; st.flail = 0; st.flailT = 0; st.stunK = 0; st.stunT = 0; st.blindK = 0; st.hurtK = 0; st.clutchK = 0;
        st.lw = 0; st.lwV = 0; st.fk = 0; st.fkV = 0; st.lastSwitchBody = p.switchAt;
        Object.assign(d, raw, { phase: d.phase || 0, breathe: d.breathe || 0, kickT: d.kickT || Math.random() * 8, treadT: d.treadT || Math.random() * 8 });
        st.climb = 1; st.climbOff = true; st.swam = !!raw.swim; st.armT = 0;
        st.stanceN = p.stanceN; st.stance = p.stance; st.flatHit = (raw.hipsDown || 0) > 0.9;
      }
      // The drawn body damps towards the sim (never past it): the aim, so a bot's snap turn or
      // a jittery remote aim reads as a fast turn instead of a pop, and the height on steps and
      // ledges while grounded. Damping only, so it composes with any interpolation upstream.
      st.aim += RH.wrapAngle(raw.aim - st.aim) * ease(30);
      st.pitch += (raw.pitch - st.pitch) * ease(30);
      if (Math.abs(RH.wrapAngle(raw.aim - st.aim)) > 1.2) st.aim = RH.wrapAngle(raw.aim - Math.sign(RH.wrapAngle(raw.aim - st.aim)) * 1.2);
      const grounded = p.ground !== false && st.ground;
      st.z = grounded && Math.abs(pz - st.z) < 24 ? st.z + (pz - st.z) * ease(22) : pz;
      const zd = st.z;
      root.position.set(p.x * M, zd * M, p.y * M);
      d.aim = st.aim; d.pitch = st.pitch; d.ads = raw.ads; d.recoil = raw.recoil; d.reload = raw.reload; d.type = raw.type; d.vz = raw.vz; d.danceK = raw.danceK; d.danceT = raw.danceT;
      // Velocity drivers, eased in the world (so turning the aim never drags the stride
      // direction round with it); the lean also feels acceleration.
      const pf = st.fwd, ps = st.side;
      if (st.vx === undefined) { st.vx = p.vx; st.vy = p.vy; }
      st.vx += (p.vx - st.vx) * ease(14); st.vy += (p.vy - st.vy) * ease(14);
      { const ca = Math.cos(p.aim), sa = Math.sin(p.aim);
        st.fwd = (st.vx * ca + st.vy * sa) / 285; st.side = (-st.vx * sa + st.vy * ca) / 285; }
      const accF = (st.fwd - pf) / Math.max(dt, 1e-3), accS = (st.side - ps) / Math.max(dt, 1e-3);
      d.fwd = st.fwd; d.side = st.side;
      const speed = Math.hypot(st.fwd, st.side);
      d.amp = clamp(speed, 0, 1.4);
      d.move += (smooth(0.06, 0.3, Math.hypot(raw.fwd, raw.side)) - (d.move || 0)) * ease(9);
      // Stride direction straight from the sim velocity (already accel-limited): any lag here
      // would drag planted feet sideways on every change of direction.
      const rawSp = Math.hypot(raw.fwd, raw.side);
      d.rel = rawSp > 0.04 ? Math.atan2(raw.side, raw.fwd) : speed > 0.04 ? Math.atan2(st.side, st.fwd) : d.rel || 0;
      let rel = d.rel;
      if (Math.abs(rel) > Math.PI * 0.62) rel = RH.wrapAngle(rel + Math.PI);
      const legT = clamp(rel * 0.75, -0.95, 0.95) * d.move;
      d.legYaw = (d.legYaw || 0) + (legT - (d.legYaw || 0)) * ease(10);
      // Same stride length as the sim integrates p.stride with, so planted feet stay put.
      d.cycle = p.stride !== undefined ? raw.cycle : RH.skeleton.cycleOf(d.amp, p.low);
      const dw = Math.max(0, (p.walk || 0) - st.walk);
      st.walk = p.walk || 0;
      // Stride phase from the sim (p.stride), so the legs match the leg hitboxes exactly.
      d.phase = p.stride !== undefined ? raw.phase : (d.phase + dw / d.cycle) % 1;
      d.lean += (raw.lean + clamp(accF * 0.012, -0.12, 0.12) - d.lean) * ease(raw.dash ? 14 : 8);
      d.roll += (raw.roll + clamp(accS * 0.01, -0.1, 0.1) - d.roll) * ease(raw.dash ? 14 : 8);
      d.air += (raw.air - d.air) * ease(raw.air ? 9 : 18);
      d.jet = (d.jet || 0) + ((raw.jet || 0) - (d.jet || 0)) * ease(raw.jet ? 7 : 4);
      d.jetT = raw.jetT;
      // Swimming: over into it and out of it smoothly. The stroke keeps to the sim's way covered; the legs and
      // the hand on the spot have clocks of their own (the kick quicker in the push for the surface, idle while
      // sinking), added up here so a change of pace never makes them jump.
      d.swim = (d.swim || 0) + ((raw.swim || 0) - (d.swim || 0)) * ease(raw.swim ? 6 : 9);
      d.swimW = (d.swimW || 0) + ((raw.swimW || 0) - (d.swimW || 0)) * ease(5);
      d.swimV = (d.swimV || 0) + ((raw.swimV || 0) - (d.swimV || 0)) * ease(5);
      d.swimT = raw.swimT || 0;
      d.treadT = (d.treadT || 0) + dt;
      d.kickT = (d.kickT || 0) + dt * (1.1 + 1.2 * (d.swimRise || 0) - 0.5 * (d.swimSink || 0) * (1 - (d.swimLeg || 0)) - 1.1 * (d.swimLeg || 0));
      // Well under way it settles on a whole kick, so the legs beat with the stroke alone, as the hitboxes do.
      d.kickT += (Math.round(d.kickT) - d.kickT) * ease(1.8 * d.swim * smooth(0.6, 1, d.swimLeg || 0) * (1 - (d.swimRise || 0)));
      // The free hand snaps back to the gun to shoot, aim or reload, stays on it a moment, then swims on.
      if (raw.swimArm < 0.6 || p.charge > 0) st.armT = 0.5; else st.armT = Math.max(0, (st.armT || 0) - dt);
      d.swimArm += ((st.armT > 0 ? 0 : 1) - d.swimArm) * ease(st.armT > 0 ? 22 : 4.5);
      // Hopping out of the water: the free arm goes over the edge and pushes down, over half a second.
      if (st.swam && !raw.swim && raw.air && raw.vz > 150 && !raw.jet) { st.climb = 0; st.climbOff = false; }
      st.swam = !!raw.swim;
      if (st.climb < 1) st.climb = Math.min(1, st.climb + dt / 0.55);
      if (raw.swim || raw.jet || st.armT > 0) st.climbOff = true;
      d.climbU = st.climb;
      d.climbK += ((st.climb < 1 && !st.climbOff ? 1 - smooth(0.7, 1, st.climb) : 0) - d.climbK) * ease(16);
      // Dash: snaps in, eases out, so the lean and crouch never pop.
      st.dash += (raw.dash - st.dash) * ease(raw.dash > st.dash ? 30 : 7);
      d.dash = st.dash;
      // Turning on the spot: the feet hold until the twist gets too much, then shuffle round.
      if (d.move > 0.4) { st.feetYaw = d.aim + d.legYaw; st.turning = false; }
      else if (d.swim > 0.3) { st.feetYaw += RH.wrapAngle(d.aim + d.legYaw - st.feetYaw) * ease(6); st.turning = false; d.shuffle = 0; }
      else {
        const diff = RH.wrapAngle(d.aim - st.feetYaw);
        if (Math.abs(diff) > 0.75) st.turning = true;
        if (st.turning) {
          st.feetYaw += diff * ease(9);
          d.shuffle = (d.shuffle + dt * 2.6) % 1;
          if (Math.abs(diff) < 0.05) { st.turning = false; d.shuffle = 0; }
        } else d.shuffle = 0;
      }
      d.stanceYaw = RH.wrapAngle(st.feetYaw - d.aim - d.legYaw) * (1 - d.move);
      // Stances: the shape eases after the sim's (a quick change of mind never pops the body), and
      // each change gets some weight of its own: dropping into a crouch sinks a little past it and
      // comes back, coming up out of one gives a small lift, lying down ends with the chest
      // settling onto the floor. Each one a little different.
      const sE = ease(15), sE2 = ease(22);
      for (const k of STANCE_DRV) d[k] = (d[k] || 0) + ((raw[k] || 0) - (d[k] || 0)) * (k === 'crouch' || k === 'hipsDown' ? sE2 : sE);
      d.drawUp += ((raw.drawUp || 0) - (d.drawUp || 0)) * ease(4);
      d.lowSide = raw.lowSide;
      if (p.stanceN !== st.stanceN) {
        const from = st.stance | 0, to = p.stance | 0, r = 0.75 + Math.random() * 0.5;
        if (to === 1 && from === 0) { st.squatV += 30 * r; st.fpV += 0.5 * r; st.fyV += (Math.random() - 0.5) * 1.2; }
        else if (to === 0) { st.squatV -= 13 * r; st.fpV -= 0.35 * r; }
        else if (to === 1 && from === 2) st.fyV += (Math.random() - 0.5) * 1.4;
        st.stanceN = p.stanceN; st.stance = p.stance;
      }
      const flatNow = (raw.hipsDown || 0) > 0.9 && p.stance === 2;
      if (flatNow && !st.flatHit) { const r = 0.7 + Math.random() * 0.6; st.fpV += 2.2 * r; st.frV += (Math.random() - 0.5) * 1.6; st.fkV = (st.fkV || 0) + 3 * r; }
      st.flatHit = flatNow;
      // Landing squash, and a stretch through the legs on take-off.
      const ground = p.ground !== false;
      if (ground && !st.ground) st.squatV += clamp(-st.vz / 600, 0, 1.2) * 55;
      if (!ground && st.ground && (p.vz || 0) > 120) st.squatV -= 22;
      st.ground = ground; st.vz = p.vz || 0;
      spring(st, 'squat', 'squatV', 160, 13, dt);
      d.squat = Math.max(-1, st.squat) + d.dash * 1.5;
      spring(st, 'fp', 'fpV', 150, 12, dt);
      spring(st, 'fr', 'frV', 150, 12, dt);
      spring(st, 'fy', 'fyV', 120, 11, dt);
      d.flinchP = clamp(st.fp, -0.5, 0.5); d.flinchR = clamp(st.fr, -0.5, 0.5); d.flinchY = clamp(st.fy, -0.5, 0.5);
      // A hit also jolts the arms (on top of the gun's own recoil).
      spring(st, 'fk', 'fkV', 170, 14, dt);
      d.recoil = raw.recoil + clamp(st.fk, 0, 0.8);
      // Weapon switch: the gun dips out of the hands and the new one comes up.
      if (p.switchAt !== st.lastSwitchBody) { st.lastSwitchBody = p.switchAt; st.lwV += 9; }
      spring(st, 'lw', 'lwV', 75, 13, dt);
      // Stunned (a Yaraskyeet landing, a third Stay Connected hit): knees buckle, the head lolls,
      // the gun sags. Thrown: arms and legs flail on the way across the map.
      const stunned = p.stun > 0 && !(raw.danceK > 0) && !(p.bone > 0) && !(p.goo > 0);
      st.stunK += ((stunned ? 1 : 0) - st.stunK) * ease(stunned ? 14 : 5);
      st.stunT += dt;
      const flying = p.flyT > 0;
      st.flail += ((flying ? 1 : 0) - st.flail) * ease(flying ? 10 : 8);
      st.flailT += dt;
      d.stunK = st.stunK; d.stunT = st.stunT; d.flail = st.flail; d.flailT = st.flailT;
      // Blinded by a flash: snaps in, eases off as the sight comes back. Hurt (low health,
      // slowed by Stay Connected, bleeding from a bite): a slow hunch. Bleeding and not shooting:
      // the free hand goes to the wound.
      const free = !(raw.danceK > 0) && !(p.bone > 0) && !(p.goo > 0) && !flying;
      const blindNow = free && p.blind > 0.4;
      st.blindK += ((blindNow ? 1 : 0) - st.blindK) * ease(blindNow ? 12 : 4);
      const hurt = free ? Math.max(p.hp < 35 ? ((35 - p.hp) / 35) * 0.7 : 0, p.slow > 0 ? 0.55 : 0, p.bleedT > 0 ? 0.8 : 0) : 0;
      st.hurtK += (hurt - st.hurtK) * ease(4);
      const clutch = free && p.bleedT > 0 && !(p.reload > 0) && (p.recoil || 0) < 0.05 ? 0.85 : 0;
      st.clutchK += (clutch - st.clutchK) * ease(clutch ? 6 : 10);
      d.blindK = st.blindK; d.hurtK = st.hurtK; d.clutchK = st.clutchK;
      d.lower = clamp(Math.max(st.lw, 0) + 0.55 * st.stunK + 0.45 * st.blindK + 0.6 * (d.brace || 0) + 0.35 * (d.knees || 0), 0, 1);
      idle(p, dt, raw, free && !stunned);
      d.breathe = (d.breathe + dt * (1.5 + d.amp * 2.5 + d.puff * 1.6)) % (Math.PI * 2);
      SP.x = p.x; SP.y = p.y; SP.z = zd;
      RH.skeleton.solve(SP, d, rec);
      lockFeet(dt, ground && st.flail < 0.1 && (d.legsBack || 0) < 0.15 && (d.knees || 0) < 0.2 && (d.kneelK || 0) * (1 - d.move) < 0.3);
      setBones(p.x, p.y, zd);
      placeGun(p.x, p.y, zd);
      shadow.position.y = floor * M - root.position.y + 0.015;
      // Swimming, the floor is far below in the dark water.
      shadow.material.opacity = 0.65 * (1 - 0.85 * d.swim);
      shadow.visible = true;
    }

    // ---- ragdoll ----
    const rag = { near: [], game: null, q: { x: 0, y: 0 }, x: new Float32Array(NP * 3), o: new Float32Array(NP * 3), len: new Float32Array(LINKS.length), acc: 0, t: 0, floor: 0, px: 0, py: 0, pz: 0 };
    const handRel = [new THREE.Matrix4(), new THREE.Matrix4()], gunRel = new THREE.Matrix4();
    const JN = RH.skeleton.JOINTS;
    function startRagdoll(dx, dy, p) {
      const X = rag.x, O = rag.o;
      for (let i = 0; i < NP; i++) { const j = rec[JN[i]]; X[i * 3] = j[0]; X[i * 3 + 1] = j[1]; X[i * 3 + 2] = j[2]; }
      LINKS.forEach((l, i) => { const a = l[0] * 3, b = l[1] * 3; rag.len[i] = Math.hypot(X[a] - X[b], X[a + 1] - X[b + 1], X[a + 2] - X[b + 2]); });
      // Hands and gun ride the forearms.
      tmpM.copy(mats[B.forearm_L]).invert(); handRel[0].multiplyMatrices(tmpM, mats[B.hand_L]);
      tmpM.copy(mats[B.forearm_R]).invert(); handRel[1].multiplyMatrices(tmpM, mats[B.hand_R]);
      hold.updateMatrix();
      tmpM.copy(mats[B.hand_R]).invert(); gunRel.multiplyMatrices(tmpM, hold.matrix);
      // Shot direction pushes the top of the body hardest; the knees give.
      const l = Math.hypot(dx || 0, dy || 0) || 1, ux = (dx || 0) / l, uy = (dy || 0) / l;
      const push = [30, 75, 85, 95, 22, 10, -6, -10, 22, 10, -6, -10, 70, 65, 55, 50, 70, 65, 55, 50];
      const vx = p ? p.vx * 0.8 : 0, vy = p ? p.vy * 0.8 : 0, vz = p ? Math.max(-200, p.vz || 0) * 0.5 : 0;
      const step = 1 / 120;
      const fx = Math.cos(d.aim || 0), fy = Math.sin(d.aim || 0);
      const twist = (Math.random() - 0.5) * 40;
      for (let i = 0; i < NP; i++) {
        let ix = vx + ux * push[i], iy = vy + uy * push[i], iz = vz + (i === 5 || i === 9 ? -30 : 0);
        // Knees buckle forward, a little twist so no two deaths look alike.
        if (i === 5 || i === 9) { ix += fx * 35; iy += fy * 35; }
        if (i >= 12) { const s = i < 16 ? -1 : 1; ix += -fy * s * twist * 0.3; iy += fx * s * twist * 0.3; }
        O[i * 3] = X[i * 3] - ix * step; O[i * 3 + 1] = X[i * 3 + 1] - iy * step; O[i * 3 + 2] = X[i * 3 + 2] - iz * step;
      }
      rag.acc = 0; rag.t = 0;
      // Walls, crates and props near the body, so a ragdoll folds against them instead of
      // sinking through (the sim's own solids, checked as columns like the player is).
      rag.near.length = 0;
      const G = rag.game;
      if (G && G.solids) {
        const lists = [G.solids(), G.deck || []], cx = X[0], cy = X[1];
        for (const list of lists) for (const o of list) {
          const b = o.bbox;
          if (!b || !o.move || o.dead || o.plate) continue;
          if (cx + 90 < b[0] || cx - 90 > b[2] || cy + 90 < b[1] || cy - 90 > b[3]) continue;
          rag.near.push(o);
        }
      }
      rag.px = p ? p.x : X[0]; rag.py = p ? p.y : X[1]; rag.pz = p ? p.z || 0 : 0;
      root.position.set(rag.px * M, rag.pz * M, rag.py * M);
    }
    function stepRagdoll(dt, floor) {
      const X = rag.x, O = rag.o, step = 1 / 120;
      rag.acc = Math.min(rag.acc + dt, 0.1);
      rag.t += dt;
      // Shot in the water the body goes limp and sinks slowly instead of dropping.
      const lv = rag.game && rag.game.waterLevel ? rag.game.waterLevel() : 0, wl = lv > 0 ? lv : -Infinity; // no water: nothing is wet, not even down a pit
      while (rag.acc >= step) {
        rag.acc -= step;
        // Settles: free fall at first, then heavier damping so a body comes to rest instead of twitching.
        const damp = rag.t > 2.2 ? 0.9 : rag.t > 1.2 ? 0.975 : 0.996;
        for (let i = 0; i < NP; i++) {
          const a = i * 3;
          const wet = X[a + 2] < wl;
          for (let c = 0; c < 3; c++) {
            const x = X[a + c], v = (x - O[a + c]) * (wet ? Math.min(damp, 0.965) : damp);
            O[a + c] = x;
            X[a + c] = x + v + (c === 2 ? (wet ? -90 : -620) * step * step : 0);
          }
        }
        for (let it = 0; it < 8; it++) {
          for (let li = 0; li < LINKS.length; li++) {
            const l = LINKS[li], a = l[0] * 3, b = l[1] * 3, stiff = l[2] || 1;
            const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2];
            const dd = Math.hypot(dx, dy, dz) || 1e-6, diff = (dd - rag.len[li]) / dd * 0.5 * stiff;
            X[a] += dx * diff; X[a + 1] += dy * diff; X[a + 2] += dz * diff;
            X[b] -= dx * diff; X[b + 1] -= dy * diff; X[b + 2] -= dz * diff;
          }
          // Knees and elbows keep some bend room, and never fold backwards through the joint.
          for (let li = 0; li < 4; li++) {
            const h = LIMBS[li][0], f = LIMBS[li][2];
            const a = h * 3, c = f * 3;
            const dx = X[c] - X[a], dy = X[c + 1] - X[a + 1], dz = X[c + 2] - X[a + 2], dd = Math.hypot(dx, dy, dz) || 1e-6;
            const min = (h < 12 ? 34 * 0.55 : 23.2 * 0.45);
            if (dd < min) { const s = (min - dd) / dd * 0.5; X[a] -= dx * s; X[a + 1] -= dy * s; X[a + 2] -= dz * s; X[c] += dx * s; X[c + 1] += dy * s; X[c + 2] += dz * s; }
          }
          // Knees are hinges: they only ever bend forwards (no scorpion legs). Forward is
          // the pelvis right axis crossed with its up axis.
          {
            const rx = X[24] - X[12], ry = X[25] - X[13], rz = X[26] - X[14];
            const ux = X[3] - X[0], uy = X[4] - X[1], uz = X[5] - X[2];
            let fx = ry * uz - rz * uy, fy = rz * ux - rx * uz, fz = rx * uy - ry * ux;
            const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
            for (let li = 0; li < 2; li++) {
              const a = LIMBS[li][0] * 3, k = LIMBS[li][1] * 3, c = LIMBS[li][2] * 3;
              let lx = X[c] - X[a], ly = X[c + 1] - X[a + 1], lz = X[c + 2] - X[a + 2];
              const ll = Math.hypot(lx, ly, lz) || 1; lx /= ll; ly /= ll; lz /= ll;
              let vx = X[k] - (X[a] + X[c]) / 2, vy = X[k + 1] - (X[a + 1] + X[c + 1]) / 2, vz = X[k + 2] - (X[a + 2] + X[c + 2]) / 2;
              const al = vx * lx + vy * ly + vz * lz; vx -= lx * al; vy -= ly * al; vz -= lz * al;
              const fd = vx * fx + vy * fy + vz * fz;
              if (fd < 0) {
                const e = -fd * 0.5;
                X[k] += fx * e; X[k + 1] += fy * e; X[k + 2] += fz * e;
                X[a] -= fx * e * 0.5; X[a + 1] -= fy * e * 0.5; X[a + 2] -= fz * e * 0.5;
                X[c] -= fx * e * 0.5; X[c + 1] -= fy * e * 0.5; X[c + 2] -= fz * e * 0.5;
              }
            }
          }
          // Nearby solids.
          if (rag.near.length && (it & 1)) {
            const q = rag.q;
            for (let i = 0; i < NP; i++) {
              const a = i * 3, z = X[a + 2];
              for (const o of rag.near) {
                if (!(o.height > z - RAD[i]) || o.base >= z + RAD[i]) continue;
                // Came down from above onto the top (a dune, crate or car someone died on):
                // rest on it rather than being shoved off the side to the ground.
                const top = o.height + RAD[i];
                if (O[a + 2] >= top - 3 && (o.circle ? Math.hypot(X[a] - o.x, X[a + 1] - o.y) < o.r : RH.pointInPts(X[a], X[a + 1], o.pts))) {
                  X[a + 2] = top;
                  O[a] += (X[a] - O[a]) * 0.35; O[a + 1] += (X[a + 1] - O[a + 1]) * 0.35;
                  if (O[a + 2] < top) O[a + 2] = top;
                  continue;
                }
                q.x = X[a]; q.y = X[a + 1];
                if (RH.pushOut(q, RAD[i], o)) {
                  X[a] = q.x; X[a + 1] = q.y;
                  O[a] += (X[a] - O[a]) * 0.3; O[a + 1] += (X[a + 1] - O[a + 1]) * 0.3;
                }
              }
            }
          }
          // Ground.
          for (let i = 0; i < NP; i++) {
            const a = i * 3, lo = floor + RAD[i];
            if (X[a + 2] < lo) {
              X[a + 2] = lo;
              // Friction: drag the previous position along.
              O[a] += (X[a] - O[a]) * 0.35; O[a + 1] += (X[a + 1] - O[a + 1]) * 0.35;
              if (O[a + 2] < lo) O[a + 2] = lo;
            }
          }
        }
      }
      // Rebuild the record from the particles.
      for (let i = 0; i < NP; i++) { const j = rec[JN[i]]; j[0] = X[i * 3]; j[1] = X[i * 3 + 1]; j[2] = X[i * 3 + 2]; }
      const sub = (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; };
      const nrm = (o) => { const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return o; };
      const crs = (o, a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; };
      const frameFrom = (F, right, up) => { nrm(up); crs(F[0], right, up); nrm(F[0]); crs(F[1], up, F[0]); nrm(F[1]); F[2][0] = up[0]; F[2][1] = up[1]; F[2][2] = up[2]; };
      frameFrom(rec.pelvisF, sub(R1, rec.hipR, rec.hipL), sub(U1, rec.chest, rec.pelvis));
      frameFrom(rec.torsoF, sub(R1, rec.shoulderR, rec.shoulderL), sub(U1, rec.neck, rec.chest));
      frameFrom(rec.headF, rec.torsoF[1], sub(HU, rec.head, rec.neck));
      for (let si = 0; si < 2; si++) {
        const L = SIDE[si];
        const K = KEYS[L];
        const hip = rec[K.hip], knee = rec[K.knee], ank = rec[K.ankle];
        const pole = rec[K.kneePole];
        pole[0] = knee[0] - (hip[0] + ank[0]) / 2; pole[1] = knee[1] - (hip[1] + ank[1]) / 2; pole[2] = knee[2] - (hip[2] + ank[2]) / 2;
        const pl = Math.hypot(pole[0], pole[1], pole[2]);
        if (pl < 1.5) { const f = rec.pelvisF[0], k = 1 - pl / 1.5; pole[0] += f[0] * k * 2; pole[1] += f[1] * k * 2; pole[2] += f[2] * k * 2; }
        nrm(pole);
        const sh = rec[K.shoulder], el = rec[K.elbow], wr = rec[K.wrist], ep = rec[K.elbowPole];
        ep[0] = el[0] - (sh[0] + wr[0]) / 2; ep[1] = el[1] - (sh[1] + wr[1]) / 2; ep[2] = el[2] - (sh[2] + wr[2]) / 2;
        const el2 = Math.hypot(ep[0], ep[1], ep[2]);
        if (el2 < 1.5) { const f = rec.torsoF[0], k = 1 - el2 / 1.5; ep[0] -= f[0] * k * 2; ep[1] -= f[1] * k * 2; ep[2] -= f[2] * k * 2; }
        nrm(ep);
        const FF = rec[K.footF];
        sub(FF[2], knee, ank); nrm(FF[2]);
      }
      setBones(rag.px, rag.py, rag.pz);
      mats[B.hand_L].multiplyMatrices(mats[B.forearm_L], handRel[0]);
      mats[B.hand_R].multiplyMatrices(mats[B.forearm_R], handRel[1]);
      holdM.multiplyMatrices(mats[B.hand_R], gunRel);
      holdM.decompose(hold.position, hold.quaternion, hold.scale);
    }

    model.die = (dx, dy) => {
      if (model.dead) return;
      model.dead = 0.001;
      model.pendingDie = [dx, dy];
    };
    model.revive = () => {
      model.dead = 0;
      model.pendingDie = null;
      st.init = false;
    };
    model.pose = (p, dt, floor, game) => {
      rag.game = game || null;
      if (p.alive) {
        if (model.dead) model.revive();
        alive(p, dt, floor);
        return;
      }
      if (!model.dead) model.die(0, 0);
      if (model.pendingDie) {
        if (!st.init) alive(Object.assign({}, p, { alive: true }), 0, floor);
        startRagdoll(model.pendingDie[0], model.pendingDie[1], p);
        model.pendingDie = null;
      }
      rag.floor = floor;
      stepRagdoll(dt, floor);
      model.dead = Math.min(1, model.dead + dt * 2.2);
      shadow.visible = false;
    };
    return model;
  }

  RH.body = { RES, GEOS, sculptBody, sculptCollar, sculptHead, sculptHand, fighter, BONES, MAT, HEAD, buildGeometry, buildPieces, BASES, frames, bindRecord, Sculpt, mesh, decimate };
})(globalThis.RH = globalThis.RH || {});
