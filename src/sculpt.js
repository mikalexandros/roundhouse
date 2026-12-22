// Shapes from signed distances, meshed with surface nets and thinned out: the kit the Leader's statue
// (src/statue.js) is sculpted with. The fighters use its bigger brother at build time (tools/fighters).
(function (RH) {
  'use strict';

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

  RH.sculpt = { Sculpt, mesh, decimate };
})(globalThis.RH = globalThis.RH || {});
