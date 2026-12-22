// The six ordinary guns, each in two makes: the issue one (v 0) and a second make of the same gun (v 1) that looks
// different but handles, sounds and shoots exactly alike. Grip at the origin, barrel along +x, y up, metres; the muzzle,
// the sight line and the places the hands go are the same for both makes (src/view.js and src/skeleton.js rely on it).
//
// Everything is made with a few tools: solids of one section run along the barrel (run), parts turned on a lathe
// (turn), plates cut from sheet with rounded edges (plate), soft bars along a path (bar), sleeves with real holes
// (vented) and wood, rubber and polymer carved as solids from a side view and a thickness (carved).
'use strict';
((RH) => {
  const TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const TILE = 0.12;

  // ---------- painted finishes ----------
  const hex3 = (s) => { const v = parseInt(s.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  // A seamless sheet of soft noise, 0 to 1.
  function cloud(r, n, cells, rows) {
    rows = rows || cells;
    const g = []; for (let i = 0; i < cells * rows; i++) g.push(r());
    return (x, y) => {
      const fx = (x / n) * cells, fy = (y / n) * rows, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const at = (i, j) => g[(((j % rows) + rows) % rows) * cells + (((i % cells) + cells) % cells)], sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      return lerp(lerp(at(x0, y0), at(x0 + 1, y0), sx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), sx), sy);
    };
  }
  function pixels(n, seed, f) {
    const c = RH.art.canvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), r = RH.rng(seed), px = f(r, n), o = [0, 0, 0];
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { px(x, y, o); im.data[i] = o[0]; im.data[i + 1] = o[1]; im.data[i + 2] = o[2]; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0);
    c.fine = true; // detailMaps (src/models.js) scratches these lightly
    return c;
  }
  const FINISH = {
    // Oiled wood: the growth rings run along the part and drift, darker streaks, open pores.
    wood: (base, dark, seed) => pixels(256, seed, (r, n) => {
      const A = hex3(base), B = hex3(dark), warp = cloud(r, n, 4, 2), fine = cloud(r, n, 4, 90), finer = cloud(r, n, 3, 200), fig = cloud(r, n, 3, 7), tone = cloud(r, n, 4), pore = new Float32Array(n * n);
      for (let i = 0; i < 620; i++) { const x = Math.floor(r() * n), y = Math.floor(r() * n), l = 4 + r() * 16, a = 0.25 + r() * 0.5; for (let k = 0; k < l; k++) pore[y * n + ((x + k) % n)] = a; }
      return (x, y, o) => {
        const v = y + warp(x, y) * 34 + fig(x, y) * 8, ring = 0.5 + 0.5 * Math.sin((v / n) * TAU * 9), hair = fine(x, y), hair2 = finer(x, y);
        let k = 0.26 * Math.pow(ring, 1.5) + 0.2 * hair + 0.16 * hair2 + 0.3 * fig(x, y) - 0.1;
        k = clamp(k + pore[y * n + x] * 0.34, 0, 1);
        const lift = 1.06 - 0.12 * tone(x, y);
        for (let c = 0; c < 3; c++) o[c] = clamp(lerp(A[c], B[c], k) * lift, 0, 255);
      };
    }),
    // Cut checkering: rows of little pyramids, lit from one side, the tips worn.
    check: (base, dark, seed) => pixels(256, seed, (r, n) => {
      const A = hex3(base), B = hex3(dark), wear = cloud(r, n, 5), S = 32;
      return (x, y, o) => {
        const u = ((x + y) / n) * S, v = ((x - y + n) / n) * S, fu = u - Math.floor(u) - 0.5, fv = v - Math.floor(v) - 0.5;
        const h = 1 - 2 * Math.max(Math.abs(fu), Math.abs(fv)), side = fu + fv > 0 ? 0.92 : 1.12, w = wear(x, y);
        const k = clamp(1 - h * 1.7, 0, 1);
        for (let c = 0; c < 3; c++) o[c] = clamp(lerp(A[c] * (0.92 + w * 0.3), B[c], k) * side, 0, 255);
      };
    }),
    // Phosphated or blasted steel: a fine even grain, cloudy, rubbed in places.
    grain: (base, dark, seed) => pixels(256, seed, (r, n) => {
      const A = hex3(base), B = hex3(dark), big = cloud(r, n, 5), mid = cloud(r, n, 17);
      return (x, y, o) => { const k = clamp(0.55 * big(x, y) + 0.3 * mid(x, y) + (r() - 0.5) * 0.35, 0, 1); for (let c = 0; c < 3; c++) o[c] = lerp(A[c], B[c], k); };
    }),
    // Polished steel: long draw lines and cloudy bluing.
    polish: (base, dark, seed) => pixels(256, seed, (r, n) => {
      const A = hex3(base), B = hex3(dark), big = cloud(r, n, 4), mid = cloud(r, n, 11), line = []; for (let i = 0; i < n; i++) line.push(r());
      return (x, y, o) => { const k = clamp(0.7 * big(x, y) + 0.2 * mid(x, y) + 0.22 * line[y] - 0.08, 0, 1); for (let c = 0; c < 3; c++) o[c] = lerp(A[c], B[c], k); };
    }),
    // Colour case hardening: straw, blue and plum in smoky bands over grey steel.
    cased: (base, dark, seed) => pixels(256, seed, (r, n) => {
      const a = cloud(r, n, 5), b = cloud(r, n, 9), d = cloud(r, n, 23), tones = [[156, 152, 144], [168, 148, 116], [132, 134, 138], [106, 114, 132], [128, 116, 120], [148, 144, 136]];
      return (x, y, o) => {
        const t = clamp(a(x + b(x, y) * 60, y + b(y, x) * 60) * 1.5 - 0.25, 0, 0.999) * (tones.length - 1), i = Math.floor(t), f = ss(0, 1, t - i), g = 0.88 + d(x, y) * 0.22;
        for (let c = 0; c < 3; c++) o[c] = lerp(tones[i][c], tones[i + 1][c], f) * g;
      };
    }),
  };

  // Scroll engraving with a border, bright cuts on nothing.
  function scrolls() {
    const c = RH.art.canvas(256, 128), g = c.getContext('2d');
    g.lineCap = 'round';
    const curl = (x, y, r, dir, a0) => {
      for (const [col, off] of [['rgba(20,16,12,.75)', 0.9], ['rgba(236,226,200,.75)', 0]]) {
        g.strokeStyle = col; g.lineWidth = 1.7; g.beginPath();
        for (let i = 0; i <= 40; i++) { const t = i / 40, a = a0 + dir * t * TAU * 1.35, q = r * (1 - t * 0.86); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q + off, y + Math.sin(a) * q + off); }
        g.stroke();
        for (let i = 1; i < 6; i++) { const a = a0 + dir * (i / 6) * TAU * 0.8, q = r * (1 - (i / 6) * 0.5); g.beginPath(); g.moveTo(x + Math.cos(a) * q + off, y + Math.sin(a) * q + off); g.quadraticCurveTo(x + Math.cos(a + dir * 0.3) * q * 1.25 + off, y + Math.sin(a + dir * 0.3) * q * 1.25 + off, x + Math.cos(a + dir * 0.55) * q * 1.28 + off, y + Math.sin(a + dir * 0.55) * q * 1.28 + off); g.stroke(); }
      }
    };
    curl(62, 66, 34, 1, 2.6); curl(128, 58, 30, -1, 0.4); curl(192, 70, 28, 1, 3.4); curl(98, 98, 14, -1, 1); curl(160, 100, 13, 1, 2); curl(226, 50, 14, -1, 2.4); curl(28, 40, 13, -1, 0.5);
    return c;
  }

  // ---------- shapes ----------
  function tools(THREE) {
    if (tools.kept && tools.kept.THREE === THREE) return tools.kept;
    // Loose triangles into a geometry whose edges are smooth where faces meet gently and crisp where they do not.
    function solid(pos, uv, deg) {
      const n = pos.length / 3, F = new Float32Array(n), N = new Float32Array(pos.length), lim = Math.cos(((deg === undefined ? 34 : deg) * Math.PI) / 180), by = new Map(), cn = new Float32Array(pos.length);
      for (let i = 0; i < n; i += 3) {
        const a = i * 3, ux = pos[a + 3] - pos[a], uy = pos[a + 4] - pos[a + 1], uz = pos[a + 5] - pos[a + 2], vx = pos[a + 6] - pos[a], vy = pos[a + 7] - pos[a + 1], vz = pos[a + 8] - pos[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
        for (let k = 0; k < 3; k++) { const j = i + k; F[j] = l; cn[j * 3] = l ? x / l : 0; cn[j * 3 + 1] = l ? y / l : 0; cn[j * 3 + 2] = l ? z / l : 0; const key = Math.round(pos[j * 3] * 4e4) + ',' + Math.round(pos[j * 3 + 1] * 4e4) + ',' + Math.round(pos[j * 3 + 2] * 4e4); const q = by.get(key); if (q) q.push(j); else by.set(key, [j]); }
      }
      for (const list of by.values()) for (const i of list) {
        let x = 0, y = 0, z = 0;
        for (const j of list) { if (cn[i * 3] * cn[j * 3] + cn[i * 3 + 1] * cn[j * 3 + 1] + cn[i * 3 + 2] * cn[j * 3 + 2] < lim) continue; x += cn[j * 3] * F[j]; y += cn[j * 3 + 1] * F[j]; z += cn[j * 3 + 2] * F[j]; }
        const l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return g;
    }
    // Rings of points joined into a skin; ends closed. rings: [[x, y, z], ...] each, all the same length; us: how far along each lies.
    function skin(rings, us, deg, open) {
      const P = [], U = [], m = rings[0].length, tri = (a, b, c, ua, ub, uc) => { P.push(...a, ...b, ...c); U.push(...ua, ...ub, ...uc); };
      const vs = rings.map((R) => { const v = [0]; for (let j = 1; j <= m; j++) v.push(v[j - 1] + Math.hypot(R[j % m][0] - R[j - 1][0], R[j % m][1] - R[j - 1][1], R[j % m][2] - R[j - 1][2]) / TILE); return v; });
      for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < m; j++) {
        const k = (j + 1) % m, a = rings[i][j], b = rings[i + 1][j], c = rings[i + 1][k], d = rings[i][k], u0 = us[i] / TILE, u1 = us[i + 1] / TILE;
        tri(a, b, c, [u0, vs[i][j]], [u1, vs[i][j]], [u1, vs[i][j + 1]]); tri(a, c, d, [u0, vs[i][j]], [u1, vs[i][j + 1]], [u0, vs[i][j + 1]]);
      }
      if (!open) for (const e of [0, rings.length - 1]) {
        const R = rings[e], c = [0, 0, 0]; for (const p of R) for (let q = 0; q < 3; q++) c[q] += p[q] / m;
        for (let j = 0; j < m; j++) { const a = R[j], b = R[(j + 1) % m], uv = (p) => [(p[2] + p[0]) / TILE, p[1] / TILE]; if (e) tri(a, c, b, uv(a), uv(c), uv(b)); else tri(b, c, a, uv(b), uv(c), uv(a)); }
      }
      // Outside is out: checked once by the volume enclosed.
      let vol = 0;
      for (let i = 0; i < P.length; i += 9) vol += P[i] * (P[i + 4] * P[i + 8] - P[i + 5] * P[i + 7]) + P[i + 1] * (P[i + 5] * P[i + 6] - P[i + 3] * P[i + 8]) + P[i + 2] * (P[i + 3] * P[i + 7] - P[i + 4] * P[i + 6]);
      if (vol < 0) for (let i = 0, u = 0; i < P.length; i += 9, u += 6) { for (let k = 0; k < 3; k++) { const t = P[i + 3 + k]; P[i + 3 + k] = P[i + 6 + k]; P[i + 6 + k] = t; } for (let k = 0; k < 2; k++) { const t = U[u + 2 + k]; U[u + 2 + k] = U[u + 4 + k]; U[u + 4 + k] = t; } }
      return solid(P, U, deg);
    }
    // A box section from y0 to y1, w to each side, its corners rounded (rt above, rb below).
    function sec(y0, y1, w, rt, rb, k) {
      const o = [], n = k || 3; rb = rb === undefined ? rt : rb;
      const arc = (cy, cz, r, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; o.push([cy + Math.sin(a) * r, cz + Math.cos(a) * r]); } };
      arc(y1 - rt, w - rt, rt, 0); arc(y1 - rt, -w + rt, rt, Math.PI / 2); arc(y0 + rb, -w + rb, rb, Math.PI); arc(y0 + rb, w - rb, rb, Math.PI * 1.5);
      return o;
    }
    // A section drawn in: by c on every side.
    function inset(S, c) {
      let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const [y, z] of S) { a = Math.min(a, y); b = Math.max(b, y); d = Math.min(d, z); e = Math.max(e, z); }
      const cy = (a + b) / 2, cz = (d + e) / 2, ky = Math.max(0.05, 1 - (2 * c) / (b - a)), kz = Math.max(0.05, 1 - (2 * c) / (e - d));
      return S.map(([y, z]) => [cy + (y - cy) * ky, cz + (z - cz) * kz]);
    }
    // Sections at places along the barrel: [[x, section], ...].
    const sweep = (list, deg) => skin(list.map(([x, S]) => S.map(([y, z]) => [x, y, z])), list.map((q) => q[0]), deg);
    // One section from x0 to x1 with its ends broken by c.
    const run = (x0, x1, S, c, deg) => { c = c === undefined ? 0.0016 : c; const I = inset(S, c); return sweep(c ? [[x0, I], [x0 + c, S], [x1 - c, S], [x1, I]] : [[x0, S], [x1, S]], deg); };
    // Turned about the barrel's own line: [[x, radius], ...]. The outside goes forward; coming back
    // makes it hollow.
    function turn(pts, seg, deg, a0) {
      const n = seg || 36, P = [], U = [];
      let s = 0;
      for (let i = 0; i + 1 < pts.length; i++) {
        const [x0, r0] = pts[i], [x1, r1] = pts[i + 1], l = Math.hypot(x1 - x0, r1 - r0), R = Math.max(r0, r1);
        for (let j = 0; j < n; j++) {
          const a = (a0 || 0) + (j / n) * TAU, b = (a0 || 0) + ((j + 1) / n) * TAU, q = (x, r, t) => [x, Math.cos(t) * r, Math.sin(t) * r], u = (e, t) => [(s + e) / TILE, ((t - (a0 || 0)) * R) / TILE];
          const A = q(x0, r0, a), B = q(x1, r1, a), C = q(x1, r1, b), D = q(x0, r0, b);
          if (r1 > 1e-6) { P.push(...A, ...C, ...B); U.push(...u(0, a), ...u(l, b), ...u(l, a)); }
          if (r0 > 1e-6) { P.push(...A, ...D, ...C); U.push(...u(0, a), ...u(0, b), ...u(l, b)); }
        }
        s += l;
      }
      return solid(P, U, deg);
    }
    const path2 = (pts, S) => { pts.forEach((p, i) => { if (p[0] === 'q') S.quadraticCurveTo(p[1], p[2], p[3], p[4]); else if (i) S.lineTo(p[0], p[1]); else S.moveTo(p[0], p[1]); }); return S; };
    // Sheet or billet cut to a side view, thick across the gun, its edges rounded by b. holes: more outlines, or [x, y, r].
    function plate(pts, thick, b, holes) {
      const S = path2(pts, new THREE.Shape()); b = b === undefined ? 0.002 : b;
      for (const h of holes || []) S.holes.push(typeof h[0] === 'number' ? new THREE.Path().absarc(h[0], h[1], h[2], 0, TAU, true) : path2(h, new THREE.Path()));
      const g = new THREE.ExtrudeGeometry(S, { depth: Math.max(0.0004, thick - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 10 });
      g.translate(0, 0, -Math.max(0.0004, thick - 2 * b) / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
      const s = solid(g.attributes.position.array, uv.array, 38); s.type = 'ExtrudeGeometry';
      return s;
    }
    // A soft bar along a line in the gun's plane. st: [x, y, front, back, half width, squareness], front being the side to the left of the way it goes.
    function bar(st, o) {
      o = o || {};
      const sub = o.sub || 5, m = o.seg || 20, R = [], us = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), Q = [];
      const N = st.length;
      for (let i = 0; i + 1 < N; i++) for (let k = 0; k < sub; k++) { const t = k / sub, a = st[Math.max(0, i - 1)], b = st[i], c = st[i + 1], d = st[Math.min(N - 1, i + 2)]; Q.push(b.map((_, j) => cr(a[j], b[j], c[j], d[j], t))); }
      Q.push(st[N - 1].slice());
      let s = 0;
      const ring = (q, tx, ty, k, back) => { const out = []; for (let j = 0; j < m; j++) { const a = (j / m) * TAU, c = Math.cos(a), e = Math.sin(a), p = 2 / (q[5] || 2), h = Math.sign(e) * Math.pow(Math.abs(e), p) * (e > 0 ? q[2] : q[3]) * k, z = Math.sign(c) * Math.pow(Math.abs(c), p) * q[4] * k; out.push([q[0] - ty * h + tx * back, q[1] + tx * h + ty * back, z + (q[6] || 0)]); } return out; };
      const cap = o.cap === undefined ? 0.5 : o.cap;
      Q.forEach((q, i) => {
        const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        if (i) s += Math.hypot(q[0] - a[0], q[1] - a[1]);
        const r = Math.min(q[2], q[3], q[4]) * cap;
        if (!i && cap) for (const e of [0.12, 0.5, 0.85]) { R.push(ring(q, tx, ty, 1 - cap * (1 - Math.sqrt(1 - (1 - e) * (1 - e))), -r * (1 - e))); us.push(s - r * (1 - e)); }
        R.push(ring(q, tx, ty, 1, 0)); us.push(s);
        if (i === Q.length - 1 && cap) for (const e of [0.85, 0.5, 0.12]) { R.push(ring(q, tx, ty, 1 - cap * (1 - Math.sqrt(1 - (1 - e) * (1 - e))), r * (1 - e))); us.push(s + r * (1 - e)); }
      });
      const g = skin(R, us, o.deg === undefined ? 50 : o.deg); g.userData.loose = true;
      return g;
    }
    // Wire or hose through points in space.
    const wire = (pts, r, seg, sides, closed) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!closed, 'centripetal'), seg || 40, r, sides || 10, !!closed); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i)); g.userData.loose = true; return g; };
    // A sleeve about the barrel's line with real holes: around x along of them, half sizes hx (along) and ha (share of a cell round it).
    // R: a radius, or a function of the angle for one with flats. sq: how square the holes are.
    function vented(R, t, x0, x1, around, along, hx, ha, sq, stagger, a0) {
      const rad = typeof R === 'function' ? R : () => R, P = [], U = [], K = 16, dx = (x1 - x0) / along / 2, da = Math.PI / around;
      const at = (x, a, d) => { const r = rad(a) - d; return [x, Math.cos(a) * r, Math.sin(a) * r]; }, uv = (x, a) => [x / TILE, (a * rad(0)) / TILE];
      const quad = (a, b, c, d, ua, ub, uc, ud) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); U.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); };
      for (let i = 0; i < along; i++) for (let j = 0; j < around; j++) {
        const cx = x0 + dx * (2 * i + 1), ca = (a0 || 0) + da * (2 * j + (stagger && i % 2 ? 1 : 0));
        const out = [], hole = [];
        for (let k = 0; k < K; k++) { const w = (k / K) * TAU, c = Math.cos(w), s = Math.sin(w), m = Math.max(Math.abs(c), Math.abs(s)), p = 2 / (sq || 2); out.push([cx + (c / m) * dx, ca + (s / m) * da]); hole.push([cx + Math.sign(c) * Math.pow(Math.abs(c), p) * hx, ca + Math.sign(s) * Math.pow(Math.abs(s), p) * da * ha]); }
        for (let k = 0; k < K; k++) {
          const a = out[k], b = out[(k + 1) % K], c = hole[(k + 1) % K], d = hole[k], V = (p, e) => at(p[0], p[1], e), u = (p) => uv(p[0], p[1]);
          quad(V(a, 0), V(d, 0), V(c, 0), V(b, 0), u(a), u(d), u(c), u(b));
          quad(V(d, 0), V(d, t), V(c, t), V(c, 0), u(d), u(d), u(c), u(c));
          quad(V(a, t), V(b, t), V(c, t), V(d, t), u(a), u(b), u(c), u(d));
        }
      }
      for (const [x, f] of [[x0, 1], [x1, -1]]) for (let j = 0; j < around * 4; j++) { const a = (a0 || 0) + (j / 4) * 2 * da, b = a + da / 2, q = [at(x, a, 0), at(x, a, t), at(x, b, t), at(x, b, 0)], v = [uv(x, a), uv(x, a), uv(x, b), uv(x, b)]; if (f > 0) quad(q[3], q[2], q[1], q[0], ...v); else quad(...q, ...v); }
      const g = solid(P, U, 40); g.userData.loose = true;
      // Which way round the triangles go is settled by the first one: it must face away from the middle.
      const p = g.attributes.position.array, nx = g.attributes.normal.array;
      if (p[1] * nx[1] + p[2] * nx[2] < 0) return flip(g);
      return g;
    }
    function flip(g) {
      for (const [n, s] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = g.attributes[n].array; for (let v = 0; v < a.length / s; v += 3) for (let c = 0; c < s; c++) { const t = a[(v + 1) * s + c]; a[(v + 1) * s + c] = a[(v + 2) * s + c]; a[(v + 2) * s + c] = t; } }
      const n = g.attributes.normal.array; for (let i = 0; i < n.length; i++) n[i] = -n[i];
      return g;
    }
    // ----- carving -----
    // How far (x, y) is from a side view's edge, below 0 inside.
    function side(pts) {
      const S = path2(pts, new THREE.Shape()).getPoints(9), n = S.length;
      return (x, y) => {
        let d = 1e9, inn = false;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const ax = S[j].x, ay = S[j].y, bx = S[i].x, by = S[i].y, ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1), px = wx - ex * t, py = wy - ey * t;
          d = Math.min(d, px * px + py * py);
          if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inn = !inn;
        }
        return inn ? -Math.sqrt(d) : Math.sqrt(d);
      };
    }
    // Soft ways to join two solids and to keep only what both have.
    const join = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
    const both = (a, b, k) => -join(-a, -b, k);
    const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = Math.sqrt(a * a + b * b + c * c), q = Math.sqrt((a * a) / (rx * rx) + (b * b) / (ry * ry) + (c * c) / (rz * rz)); return q < 1e-6 ? -Math.min(rx, ry, rz) : (k * (k - 1)) / q; };
    // The solid with this side view, w(x, y) thick to each side and rounded over by k. more(f, x, y, z): anything added or cut.
    function body(pts, w, k, more) {
      const S = side(pts), W = typeof w === 'function' ? w : () => w;
      const f = (x, y, z) => { let v = both(S(x, y), Math.abs(z) - W(x, y), k); if (more) v = more(v, x, y, z); return v; };
      f.box = pts.reduce((b, p) => { const q = p[0] === 'q' ? [[p[1], p[2]], [p[3], p[4]]] : [p]; for (const [x, y] of q) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; }, [1e9, 1e9, -1e9, -1e9]);
      return f;
    }
    function carved(f, h, half, box) {
      const b = box || f.box, e = h * 2.2, g = RH.loot.boneKit(THREE).carve(f, [b[0] - e, b[1] - e, -half - e], [b[2] + e, b[3] + e, half + e], h);
      const p = g.attributes.position, uv = g.attributes.uv;
      // The grain runs the long way of the piece.
      const up = b[3] - b[1] > (b[2] - b[0]) * 1.25;
      for (let i = 0; i < p.count; i++) if (up) uv.setXY(i, p.getY(i) / TILE, (p.getX(i) + p.getZ(i) * 0.5) / TILE); else uv.setXY(i, p.getX(i) / TILE, (p.getY(i) + p.getZ(i) * 0.5) / TILE);
      g.userData.loose = true;
      return g;
    }
    // A patch laid on a carved side: the four corners of its outline (x, y), s which side, lift off the wood.
    function patch(f, q, s, lift, nu, nv) {
      nu = nu || 12; nv = nv || 10; const P = [], N = [], U = [], I = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, x = lerp(lerp(q[0][0], q[1][0], u), lerp(q[3][0], q[2][0], u), v), y = lerp(lerp(q[0][1], q[1][1], u), lerp(q[3][1], q[2][1], u), v);
        let a = 0, b = 0.09; if (f(x, y, 0) > 0) b = 0; for (let k = 0; k < 16 && b; k++) { const m = (a + b) / 2; if (f(x, y, s * m) < 0) a = m; else b = m; }
        const z = s * a, d = 0.002; let gx = f(x + d, y, z) - f(x - d, y, z), gy = f(x, y + d, z) - f(x, y - d, z), gz = f(x, y, z + d) - f(x, y, z - d); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
        const edge = i === 0 || j === 0 || i === nu || j === nv ? -0.0007 : typeof lift === 'function' ? lift(u, v) : lift; P.push(x + gx * edge, y + gy * edge, z + gz * edge); N.push(gx, gy, gz); U.push(x / TILE, y / TILE);
        if (i && j) { const c = j * (nu + 1) + i, w = nu + 1; if (s > 0) I.push(c - w - 1, c - w, c, c - w - 1, c, c - 1); else I.push(c - w - 1, c, c - w, c - w - 1, c - 1, c); }
      }
      // Corners given clockwise come out facing in: turned round here.
      const A = (q[1][0] - q[0][0]) * (q[3][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[3][0] - q[0][0]); if (A < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.userData.loose = true; if (typeof lift === 'function') g.computeVertexNormals();
      return g;
    }
    return (tools.kept = { THREE, solid, skin, sec, inset, sweep, run, turn, plate, bar, wire, vented, side, join, both, egg, body, carved, patch });
  }

  // ---------- the bench: a group to put parts on, the finishes, the small hardware ----------
  function bench(kit, key) {
    const { THREE } = kit, L = RH.models.look(kit), Q = tools(THREE), g = new THREE.Group(), rnd = RH.rng(key.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7));
    const made = bench.made || (bench.made = new Map());
    const fin = (kind, a, b, o) => {
      const k = 'gun ' + kind + a + b, m = L.std(k + JSON.stringify(o), Object.assign({ map: L.std(k, {}).userData.tex || (L.std(k, {}).userData.tex = kit.texture(made.get(k) || (made.set(k, FINISH[kind](a, b, k.length * 97 + parseInt(a.slice(1), 16))), made.get(k)), true)) }, o));
      return m;
    };
    const B = { THREE, kit, L, Q, g, rnd, fin,
      blued: fin('polish', '#606b7c', '#2b323d', { roughness: 0.3, metalness: 0.72, envMapIntensity: 1 }),
      steel: fin('polish', '#a9adb0', '#7d8184', { roughness: 0.3, metalness: 0.8, envMapIntensity: 0.9 }),
      dull: fin('grain', '#74797a', '#474c4e', { roughness: 0.5, metalness: 0.55, envMapIntensity: 0.8 }),
      park: fin('grain', '#696a5e', '#3e3f37', { roughness: 0.62, metalness: 0.45, envMapIntensity: 0.7 }),
      black: fin('grain', '#4c5054', '#282b2e', { roughness: 0.5, metalness: 0.5, envMapIntensity: 0.8 }),
      brass: fin('polish', '#c79a4a', '#8a6528', { roughness: 0.3, metalness: 0.85, envMapIntensity: 0.9 }),
      cased: fin('cased', '#9e988e', '#000000', { roughness: 0.32, metalness: 0.65, envMapIntensity: 0.9 }),
      poly: fin('grain', '#3b3a37', '#22221f', { roughness: 0.82, metalness: 0, envMapIntensity: 0.3 }),
      rubber: fin('grain', '#2a2927', '#171615', { roughness: 0.95, metalness: 0, envMapIntensity: 0.2 }),
      bore: L.plain(0x060606, 1, 0), white: L.plain(0xe6e0cc, 0.6, 0), red: L.plain(0x9c2f1c, 0.6, 0),
      wood: (a, b, r) => fin('wood', a, b, { roughness: r || 0.5, metalness: 0, envMapIntensity: 0.4 }),
      check: (a, b) => fin('check', a, b, { roughness: 0.66, metalness: 0, envMapIntensity: 0.25 }),
    };
    B.put = (geo, m, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); g.add(o); return o; };
    B.run = (x0, x1, S, m, c, deg) => B.put(Q.run(x0, x1, S, c, deg), m);
    B.turn = (pts, m, y, z, seg, deg) => B.put(Q.turn(pts, seg, deg), m, 0, y, z || 0);
    B.plate = (pts, t, m, z, b, holes) => B.put(Q.plate(pts, t, b, holes), m, 0, 0, z || 0);
    B.bar = (st, m, o, z) => B.put(Q.bar(st, o), m, 0, 0, z || 0);
    B.wire = (pts, r, m, seg, sides, closed) => B.put(Q.wire(pts, r, seg, sides, closed), m);
    B.box = (w, h, d, m, x, y, z, rz, ry, rx) => B.put(RH.models.roundBox(kit, w, h, d, TILE), m, x, y, z, rx, ry, rz);
    B.carve = (f, h, half, m, box) => B.put(Q.carved(f, h, half, box), m);
    B.patch = (f, q, s, m, lift, nu, nv) => B.put(Q.patch(f, q, s, lift === undefined ? 0.0009 : lift, nu, nv), m);
    // A turned part across the gun: [[out, radius], ...] from the middle plane, on side s.
    B.knob = (pts, m, x, y, s, seg) => B.put(Q.turn(pts, seg || 24), m, x, y, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
    // The same standing up from (x, y).
    B.post = (pts, m, x, y, z, seg) => B.put(Q.turn(pts, seg || 24), m, x, y, z || 0, 0, 0, Math.PI / 2);
    B.ring = (r, t, m, x, y, z, rx, ry, rz, seg) => B.put(new THREE.TorusGeometry(r, t, 10, seg || 32), m, x, y, z || 0, rx || 0, ry === undefined ? Math.PI / 2 : ry, rz || 0);
    B.pin = (x, y, z, r, m) => { const s = Math.sign(z); B.knob([[Math.abs(z) - 0.004, r], [Math.abs(z) + 0.0004, r], [Math.abs(z) + 0.0012, r * 0.7], [Math.abs(z) + 0.0012, 0]], m || B.steel, x, y, s, 14); };
    // A slotted screw let into a side face; no two slots line up.
    B.screw = (x, y, z, m, r) => {
      const s = Math.sign(z), a = Math.abs(z); r = r || 0.0042;
      B.knob([[a - 0.003, r], [a + 0.0004, r], [a + 0.0013, r * 0.82], [a + 0.0014, 0]], m || B.steel, x, y, s, 18);
      B.put(new THREE.BoxGeometry(r * 1.8, r * 0.26, 0.0009), B.bore, x, y, z + s * 0.0012, 0, 0, rnd() * Math.PI);
    };
    B.hexbolt = (x, y, z, r, h, m, nx, ny, nz) => { const o = B.put(Q.turn([[0, r], [h * 0.8, r], [h, r * 0.8], [h, 0]], 6), m || B.steel, x, y, z); o.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(nx, ny, nz).normalize()); return o; };
    B.mark = (text, size, x, y, z, s, color, alpha) => {
      const m = L.std('gunmark' + text + (color || ''), { map: kit.texture(RH.models.stencil(text, color || '#c9c6b8')), transparent: true, opacity: alpha || (color ? 0.9 : 0.62), roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      return B.put(new THREE.PlaneGeometry(size, size / 4), m, x, y, z + s * 0.0006, 0, s > 0 ? 0 : Math.PI, 0);
    };
    // Milled grooves across a side face: n of them from x, step apart, from y0 to y1.
    B.grooves = (x, step, n, y0, y1, z, m, w, tilt) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) B.box(w || step * 0.45, y1 - y0, 0.0012, m || B.bore, x + i * step, (y0 + y1) / 2, s * z, tilt || 0); };
    // A trigger and its guard: the bow runs from (x0, y0) down and round to (x1, y1), hanging d below.
    B.trigger = (x0, y0, x1, y1, d, m, tm, w) => {
      const h = w || 0.0052, q = (x, y, t) => [x, y, t || 0.0018, t || 0.0018, h, 3.4], mx = (x0 + x1) / 2, yb = Math.min(y0, y1) - d;
      B.bar([q(x1, y1 + 0.002, 0.0026), q(x1 + 0.0005, lerp(y1, yb, 0.45)), q(lerp(x1, mx, 0.35), yb + d * 0.07), q(mx, yb), q(lerp(x0, mx, 0.4), yb + d * 0.05), q(x0 - 0.001, lerp(y0, yb, 0.5)), q(x0 - 0.002, y0 + 0.002, 0.0026)], m, { sub: 5, seg: 14 });
      const tx = lerp(x0, x1, 0.42), ty = Math.max(y0, y1);
      B.bar([[tx - 0.002, ty + 0.004, 0.0026, 0.0026, 0.0036, 2.6], [tx - 0.0045, ty - d * 0.3, 0.0022, 0.0022, 0.0036, 2.6], [tx - 0.0035, ty - d * 0.55, 0.0019, 0.0019, 0.0037, 2.6], [tx + 0.0025, ty - d * 0.78, 0.0015, 0.0015, 0.0034, 2.6]], tm || B.steel, { sub: 4, seg: 12 });
    };
    // A rail with real teeth from x0 to x1, its top at y.
    B.rail = (x0, x1, y, m) => {
      const S = [[y, 0.0088], [y - 0.0026, 0.0118], [y - 0.0052, 0.0094], [y - 0.0075, 0.0094], [y - 0.0075, -0.0094], [y - 0.0052, -0.0094], [y - 0.0026, -0.0118], [y, -0.0088]];
      B.run(x0, x1, [[y - 0.0032, 0.0114], [y - 0.0052, 0.0092], [y - 0.0085, 0.0092], [y - 0.0085, -0.0092], [y - 0.0052, -0.0092], [y - 0.0032, -0.0114]], m, 0);
      const p = 0.0104; for (let x = x0; x + 0.0056 <= x1 + 1e-6; x += p) B.run(x, x + 0.0056, S, m, 0.0005);
    };
    // A ringed eyelet for a sling, hanging at (x, y).
    B.swivel = (x, y, m) => { B.post([[-0.006, 0.0036], [0.004, 0.0036], [0.005, 0.0026]], m || B.steel, x, y, 0, 14); B.put(new THREE.TorusGeometry(0.0098, 0.0017, 8, 22), m || B.steel, x, y - 0.0145, 0); };
    // A flat strap hanging between points, w wide.
    B.strap = (pts, w, t, m) => B.bar(pts.map(([x, y]) => [x, y, t, t, w, 5]), m, { sub: 9, seg: 12, cap: 0.3 });
    return B;
  }

  const MAKE = {};
  const TWO = [-1, 1];

  // ---------- sidearm ----------
  // The issue pistol: blued slide on a greyer frame, checkered walnut.
  MAKE.pistol = (B) => {
    const { Q, blued, dull, steel, bore } = B, wal = B.wood('#7a4a2c', '#371c0f');
    const top = (w, y0, y1) => Q.sec(y0, y1, w, 0.0062, 0.0016, 4);
    // The slide: grooves cut into it front and back, open on the right where the brass comes out.
    const S = top(0.0168, 0.0585, 0.1), I = top(0.0152, 0.0585, 0.0992), rear = [[-0.043, top(0.0145, 0.061, 0.0975)], [-0.041, S], [-0.037, S]];
    for (let i = 0; i < 9; i++) { const x = -0.0365 + i * 0.0042; rear.push([x, S], [x + 0.0008, I], [x + 0.0022, I], [x + 0.003, S]); }
    rear.push([0.052, S]);
    B.put(Q.sweep(rear, 25), blued);
    B.put(Q.sweep([[0.052, S.map(([y, z]) => [z > 0.002 && y > 0.079 ? Math.min(y, 0.0795) : y, z])], [0.106, S.map(([y, z]) => [z > 0.002 && y > 0.079 ? Math.min(y, 0.0795) : y, z])]], 25), blued);
    const front = [[0.106, S]];
    for (let i = 0; i < 6; i++) { const x = 0.15 + i * 0.0042; front.push([x, S], [x + 0.0008, I], [x + 0.0022, I], [x + 0.003, S]); }
    front.push([0.189, S], [0.197, top(0.0158, 0.0595, 0.0985)], [0.2, top(0.0132, 0.062, 0.0955)]);
    B.put(Q.sweep(front, 25), blued);
    // What shows in the port: the chamber end of the barrel, its number, the extractor beside it.
    B.run(0.05, 0.108, Q.sec(0.066, 0.0975, 0.0118, 0.006, 0.002, 4), steel, 0.0008); B.run(0.0505, 0.0545, Q.sec(0.066, 0.0965, 0.0124, 0.005, 0.002), bore, 0);
    B.box(0.034, 0.0042, 0.0026, steel, 0.03, 0.0855, 0.0168);
    // Muzzle: a crowned barrel in its bushing, the spring plug under it.
    B.turn([[0.192, 0.0125], [0.2012, 0.0125], [0.2022, 0.0116], [0.2022, 0.0095], [0.206, 0.0092], [0.2068, 0.0084], [0.2066, 0.006], [0.2, 0.0056], [0.196, 0]], steel, 0.0805, 0, 32);
    B.turn([[0.19, 0.0074], [0.2005, 0.0074], [0.2015, 0.0062], [0.2015, 0.0026], [0.199, 0]], dull, 0.0655);
    // Sights: a ramped post, a dovetailed notch, white dots.
    B.plate([[0.168, 0.0992], [0.19, 0.0992], [0.19, 0.1115], [0.187, 0.113], [0.1805, 0.113], [0.1795, 0.1105]], 0.0054, blued, 0, 0.0007); B.put(new B.THREE.CircleGeometry(0.0017, 18), B.white, 0.1797, 0.1095, 0, 0, -Math.PI / 2, 0);
    B.run(-0.0325, -0.0125, [[0.0985, 0.0165], [0.104, 0.0145], [0.104, -0.0145], [0.0985, -0.0165]], blued, 0.0006);
    for (const s of TWO) { B.plate([[-0.0318, 0.103], [-0.0138, 0.103], [-0.0165, 0.1135], [-0.019, 0.1163], [-0.0318, 0.1163]], 0.0112, blued, s * 0.0085, 0.0008); B.put(new B.THREE.CircleGeometry(0.0016, 18), B.white, -0.0322, 0.1108, s * 0.0085, 0, -Math.PI / 2, 0); }
    // The frame: dust cover with its moulding, the grip bent back, tang and beavertail.
    B.put(Q.sweep([[0.012, Q.sec(0.0285, 0.0588, 0.0142, 0.001, 0.005)], [0.055, Q.sec(0.0285, 0.0588, 0.0142, 0.001, 0.005)], [0.062, Q.sec(0.033, 0.0588, 0.0142, 0.001, 0.0055)], [0.18, Q.sec(0.0345, 0.0588, 0.0142, 0.001, 0.006)], [0.188, Q.sec(0.038, 0.0588, 0.0135, 0.001, 0.007)], [0.191, Q.sec(0.043, 0.058, 0.0115, 0.001, 0.006)]], 30), dull);
    for (let i = 0; i < 4; i++) B.run(0.118 + i * 0.0145, 0.1235 + i * 0.0145, Q.sec(0.033, 0.0405, 0.0147, 0.001, 0.0045), blued, 0.0004);
    const F = Q.body([[0.022, 0.058], [0.022, 0.03], ['q', 0.008, -0.012, -0.004, -0.106], [-0.011, -0.1135], [-0.0585, -0.121], ['q', -0.0525, -0.062, -0.0505, -0.012], ['q', -0.0505, 0.018, -0.063, 0.034], [-0.0705, 0.042], [-0.0685, 0.049], ['q', -0.054, 0.05, -0.044, 0.0585]], 0.0142, 0.011);
    B.carve(F, 0.0042, 0.016, dull);
    // The front strap is cut with fine lines; the back strap carries a chequered housing.
    for (let i = 0; i < 12; i++) { const t = i / 11; B.box(0.0016, 0.003, 0.0125, bore, lerp(0.0128, -0.0036, Math.pow(t, 0.8)), lerp(0.004, -0.094, t), 0, 0.13); }
    // Walnut slabs, full in the hand, with a diamond left plain round each screw.
    for (const s of TWO) {
      const W = Q.body([[0.0085, 0.014], ['q', -0.002, -0.03, -0.0085, -0.098], [-0.012, -0.1025], [-0.0495, -0.1085], [-0.0535, -0.104], ['q', -0.0475, -0.05, -0.0455, -0.008], [-0.036, 0.012], [-0.006, 0.0175]], (x, y) => 0.0072 - Math.pow((x + 0.024 + (y + 0.045) * -0.1) / 0.036, 2) * 0.004, 0.0052);
      const o = B.carve(W, 0.0034, 0.008, wal); o.position.z = s * 0.0136;
      const c = B.patch(W, [[0.001, 0.004], [-0.011, -0.093], [-0.0475, -0.0985], [-0.041, -0.002]], s, B.check('#6d4026', '#24110a'), 0.0007); c.position.z = s * 0.0136;
      for (const [x, y] of [[-0.02, 0.001], [-0.0325, -0.094]]) { const d = B.plate([[x, y - 0.0105], [x + 0.0075, y], [x, y + 0.0105], [x - 0.0075, y]], 0.003, wal, s * 0.0196, 0.0008); d.renderOrder = 0; B.screw(x, y, s * 0.0212); }
    }
    // Magazine foot, trigger, hammer and the levers.
    B.plate([[-0.007, -0.1115], [-0.059, -0.1195], [-0.061, -0.1265], [-0.06, -0.1288], [-0.0055, -0.1205], [-0.003, -0.1155]], 0.0295, blued, 0, 0.002);
    B.trigger(0.016, 0.03, 0.0665, 0.034, 0.0295, dull, steel);
    B.bar([[-0.041, 0.071, 0.004, 0.004, 0.0042, 3], [-0.049, 0.084, 0.0042, 0.0042, 0.0042, 3], [-0.0555, 0.0945, 0.0036, 0.004, 0.0042, 3], [-0.0655, 0.0985, 0.0024, 0.0026, 0.0052, 3]], blued, { sub: 5, seg: 16 }); for (let i = 0; i < 4; i++) B.box(0.0012, 0.0012, 0.0098, bore, -0.0588 - i * 0.002, 0.1003 + i * 0.0002, 0, 0.35);
    B.plate([[0.012, 0.047], [0.05, 0.05], [0.0525, 0.0535], [0.05, 0.057], [0.014, 0.0565], [0.008, 0.052]], 0.0035, blued, -0.0155, 0.001); B.knob([[0.0165, 0.0045], [0.0186, 0.0042], [0.019, 0.003], [0.019, 0]], blued, 0.047, 0.0535, -1);
    B.plate([[-0.048, 0.053], [-0.03, 0.0565], [-0.013, 0.0555], [-0.0125, 0.06], [-0.032, 0.0625], [-0.048, 0.061]], 0.0042, blued, -0.0158, 0.0011); for (let i = 0; i < 4; i++) B.box(0.0009, 0.004, 0.001, bore, -0.0145 - i * 0.0022, 0.058, -0.0181);
    B.knob([[0.0135, 0.0056], [0.0168, 0.0056], [0.0176, 0.0046], [0.0176, 0]], steel, 0.0095, 0.0225, -1); B.knob([[0.0135, 0.0072], [0.0148, 0.0072], [0.0152, 0.006]], dull, 0.0095, 0.0225, -1);
    for (const [x, y] of [[0.047, 0.0535], [-0.0365, 0.0465], [0.02, 0.041]]) B.pin(x, y, 0.0142, 0.0026);
    B.put(new B.THREE.TorusGeometry(0.0072, 0.0016, 8, 20), steel, -0.0635, -0.106, 0);
    B.mark('No 4471', 0.042, 0.085, 0.049, 0.0143, 1); B.mark('ARMOURY 9MM', 0.062, 0.1, 0.079, -0.0169, -1); B.mark('PAT. 1911', 0.034, 0.129, 0.071, 0.0169, 1);
    return { muzzle: 0.25, sight: 0.112, height: 0.08 };
  };

  // The other pistol: an officer's piece from an older war. Bare tapered barrel, raked grip in cream bakelite, a lanyard.
  MAKE.pistol1 = (B) => {
    const { Q, steel, bore, brass } = B, gm = B.fin('polish', '#8b8f90', '#54595c', { roughness: 0.32, metalness: 0.75, envMapIntensity: 0.95 }), ivory = B.fin('polish', '#dccfae', '#b39f77', { roughness: 0.42, metalness: 0, envMapIntensity: 0.45 });
    // Barrel: stepped at the root, a swell at the muzzle carrying the blade.
    B.turn([[0.07, 0], [0.07, 0.0148], [0.093, 0.0148], [0.0945, 0.0136], [0.103, 0.0136], [0.106, 0.0112], [0.182, 0.0088], [0.184, 0.0108], [0.2035, 0.0104], [0.2055, 0.0092], [0.2055, 0.0062], [0.2, 0.0055], [0.19, 0]], gm, 0.079, 0, 36);
    B.ring(0.0138, 0.0009, steel, 0.0945, 0.079);
    B.plate([[0.176, 0.0865], [0.2, 0.0865], [0.197, 0.1], [0.192, 0.1128], [0.189, 0.1128], [0.182, 0.098]], 0.0042, gm, 0, 0.0009); B.put(new B.THREE.CircleGeometry(0.0015, 16), brass, 0.1868, 0.1078, 0, 0, -Math.PI / 2, -0.3);
    // The bolt housing: round on top, knurled wings at the back to draw it by.
    const U = (w, y1) => Q.sec(0.0575, y1, w, w * 0.9, 0.002, 6);
    B.put(Q.sweep([[-0.045, U(0.0125, 0.0945)], [-0.0435, U(0.0142, 0.0965)], [-0.018, U(0.0142, 0.0965)], [-0.016, U(0.0155, 0.0985)], [0.07, U(0.0155, 0.0985)], [0.0725, U(0.0168, 0.0995)], [0.083, U(0.0168, 0.0995)], [0.0845, U(0.0152, 0.098)]], 30), gm);
    B.turn([[-0.071, 0], [-0.071, 0.009], [-0.0695, 0.0104], [-0.0655, 0.0104], [-0.064, 0.0088], [-0.056, 0.0088], [-0.044, 0.0108]], gm, 0.078, 0, 30);
    for (const s of TWO) { B.knob([[0.011, 0.0068], [0.0195, 0.0068], [0.0205, 0.0098], [0.0255, 0.0098], [0.0268, 0.0086], [0.0268, 0.004], [0.026, 0]], steel, -0.0325, 0.078, s, 26); for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; B.put(new B.THREE.BoxGeometry(0.0013, 0.0013, 0.0046), bore, -0.0325 + Math.cos(a) * 0.0097, 0.078 + Math.sin(a) * 0.0097, s * 0.023, 0, 0, a); } }
    B.box(0.044, 0.013, 0.004, bore, 0.03, 0.0905, 0.0126, 0, 0, -0.6); B.box(0.04, 0.0085, 0.003, steel, 0.03, 0.0905, 0.0133, 0, 0, -0.6);
    // Notch on its own little bridge.
    B.plate([[-0.03, 0.094], [-0.008, 0.094], [-0.012, 0.1045], [-0.026, 0.1045]], 0.02, gm, 0, 0.0012); for (const s of TWO) B.plate([[-0.0265, 0.103], [-0.0125, 0.103], [-0.017, 0.1163], [-0.0235, 0.1163]], 0.0066, gm, s * 0.0062, 0.0008);
    // Frame: slim ahead of the guard, the grip raked well back.
    B.put(Q.sweep([[-0.03, Q.sec(0.036, 0.058, 0.0132, 0.001, 0.004)], [0.052, Q.sec(0.034, 0.058, 0.0132, 0.001, 0.004)], [0.075, Q.sec(0.042, 0.058, 0.0128, 0.001, 0.004)], [0.102, Q.sec(0.05, 0.063, 0.0108, 0.003, 0.004)], [0.108, Q.sec(0.054, 0.063, 0.008, 0.003, 0.003)]], 30), gm);
    const F = Q.body([[0.014, 0.058], [0.015, 0.032], ['q', 0.003, -0.02, -0.0125, -0.107], [-0.0185, -0.1145], [-0.0625, -0.1215], ['q', -0.0605, -0.07, -0.0505, -0.02], ['q', -0.046, 0.012, -0.058, 0.034], [-0.0605, 0.045], [-0.048, 0.054], [-0.04, 0.058]], 0.0128, 0.01);
    B.carve(F, 0.0042, 0.015, gm);
    for (const s of TWO) {
      const G = Q.body([[0.0055, 0.02], ['q', -0.006, -0.03, -0.0165, -0.1], [-0.021, -0.1045], [-0.054, -0.1095], [-0.0575, -0.105], ['q', -0.0545, -0.06, -0.0465, -0.02], [-0.04, 0.014], [-0.012, 0.0265]], (x, y) => 0.0088 - Math.pow((x + 0.026 - (y + 0.045) * 0.17) / 0.034, 2) * 0.005, 0.0056);
      // Ribs across the palm.
      const rib = B.patch(G, [[-0.0015, -0.016], [-0.0165, -0.097], [-0.052, -0.103], [-0.0425, -0.022]], s, ivory, (u) => 0.0002 + 0.0013 * Math.abs(Math.sin(u * Math.PI * 9)), 54, 8); rib.position.z = s * 0.0118;
      const o = B.carve(G, 0.0034, 0.009, ivory); o.position.z = s * 0.0118;
      B.screw(-0.0385, -0.086, s * 0.0204, brass); B.knob([[0.0165, 0.0082], [0.0205, 0.0082], [0.0214, 0.0072], [0.0214, 0]], brass, -0.0185, -0.004, s, 26); B.ring(0.0056, 0.0006, gm, -0.0185, -0.004, s * 0.0214, 0, 0, 0);
    }
    B.plate([[-0.012, -0.1135], [-0.0645, -0.1215], [-0.0665, -0.1285], [-0.0105, -0.1205]], 0.027, gm, 0, 0.0018);
    B.knob([[0.012, 0.0072], [0.0165, 0.0072], [0.0172, 0.0058], [0.0172, 0]], steel, -0.0465, -0.1225, 1, 20); B.knob([[0.012, 0.0072], [0.0165, 0.0072], [0.0172, 0.0058], [0.0172, 0]], steel, -0.0465, -0.1225, -1, 20);
    B.trigger(0.01, 0.034, 0.06, 0.038, 0.031, gm, steel, 0.0046);
    B.bar([[-0.03, 0.05, 0.0024, 0.0024, 0.0016, 3], [-0.012, 0.0525, 0.0022, 0.0022, 0.0016, 3], [0.004, 0.0475, 0.0032, 0.0032, 0.0018, 3]], steel, { sub: 5, seg: 12 }, -0.0142);
    for (const [x, y] of [[0.045, 0.047], [-0.028, 0.044]]) for (const s of TWO) B.pin(x, y, s * 0.0132, 0.0026);
    B.mark('OFFICER', 0.036, 0.03, 0.047, 0.0133, 1); B.mark('4 4 1 8', 0.032, 0.03, 0.074, -0.0156, -1);
    // Lanyard: a loop at the heel and a plaited cord, knotted.
    B.put(new B.THREE.TorusGeometry(0.0074, 0.0015, 8, 20), steel, -0.0695, -0.1115, 0);
    const cord = B.L.cloth('#6d2620');
    for (const p of [0, Math.PI]) { const P = []; for (let i = 0; i <= 26; i++) { const t = i / 26, x = -0.074 - 0.03 * Math.sin(t * 2.4), y = -0.117 - 0.058 * t; P.push([x + Math.cos(t * 30 + p) * 0.0019, y, Math.sin(t * 30 + p) * 0.0019]); } B.wire(P, 0.0021, cord, 70, 7); }
    B.put(new B.THREE.SphereGeometry(0.0056, 14, 10), cord, -0.0945, -0.176, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; B.wire([[-0.0945, -0.178, 0], [-0.0945 + Math.cos(a) * 0.003, -0.19, Math.sin(a) * 0.003], [-0.0945 + Math.cos(a) * 0.0046, -0.2, Math.sin(a) * 0.0046]], 0.0012, cord, 6, 5); }
    return { muzzle: 0.25, sight: 0.112, height: 0.08 };
  };

  // ---------- submachine gun ----------
  // The issue one: a slab of pressed steel, a drilled shroud, ring sights, a stock of bent rod.
  MAKE.smg = (B) => {
    const { Q, park, blued, dull, steel, bore, rubber, poly } = B, dark = B.black;
    const S = (y0, y1, w) => Q.sec(y0, y1, w, 0.0105, 0.005, 3);
    const R = [[-0.1, S(0.013, 0.094, 0.027)], [-0.0965, S(0.0085, 0.0995, 0.0302)], [-0.092, S(0.0085, 0.0995, 0.0302)], [-0.09, S(0.01, 0.098, 0.0288)], [-0.087, S(0.01, 0.098, 0.0288)], [-0.085, S(0.008, 0.1, 0.031)], [0.206, S(0.008, 0.1, 0.031)], [0.232, S(0.014, 0.093, 0.0285)], [0.249, S(0.024, 0.081, 0.0262)], [0.253, S(0.028, 0.077, 0.0235)]];
    B.put(Q.sweep(R, 32), park);
    // Pressings in the sheet: two long ribs and a dished panel each side, the seam underneath, spot welds.
    for (const s of TWO) {
      for (const y of [0.0285, 0.043]) B.bar([[-0.078, y, 0.0026, 0.0026, 0.0022, 2], [0.09, y, 0.0026, 0.0026, 0.0022, 2]], park, { sub: 2, seg: 14 }, s * 0.0308);
      for (let i = 0; i < 10; i++) B.knob([[0.0305, 0.0027], [0.0312, 0.0024], [0.0308, 0.0012], [0.0308, 0]], dull, -0.078 + i * 0.03, 0.0148, s, 12);
      B.run(-0.085, 0.206, Q.sec(0.0096, 0.012, 0.0008, 0.0003), dull, 0).position.z = s * 0.0311;
    }
    // The port on the right, its bolt showing, the cover folded down on a hinge.
    B.plate([[0.106, 0.057], [0.176, 0.057], [0.176, 0.086], [0.106, 0.086]], 0.0032, dull, 0.0312, 0.0009, [[[0.1105, 0.0615], [0.1105, 0.0815], [0.1715, 0.0815], [0.1715, 0.0615]]]);
    B.box(0.062, 0.021, 0.001, bore, 0.141, 0.0715, 0.0309); B.turn([[0.112, 0], [0.112, 0.0085], [0.156, 0.0085], [0.158, 0.007], [0.158, 0]], steel, 0.0715, 0.0252, 22); B.box(0.013, 0.0035, 0.002, bore, 0.148, 0.0745, 0.0334);
    B.plate([[0.109, 0.034], [0.173, 0.034], [0.173, 0.054], [0.109, 0.054]], 0.0022, park, 0.0335, 0.0008); B.bar([[0.118, 0.044, 0.0022, 0.0022, 0.0014, 2], [0.164, 0.044, 0.0022, 0.0022, 0.0014, 2]], park, { sub: 2, seg: 10 }, 0.0346); B.turn([[0.107, 0], [0.107, 0.0022], [0.175, 0.0022], [0.175, 0]], steel, 0.0553, 0.0336, 12);
    // Barrel in its drilled shroud: real holes, the barrel dark inside.
    B.turn([[0.246, 0.0245], [0.251, 0.0298], [0.268, 0.0298], [0.271, 0.0278], [0.271, 0.02]], blued, 0.054, 0, 40); for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; B.put(new B.THREE.BoxGeometry(0.0135, 0.0017, 0.0014), dark, 0.2595, 0.054 + Math.cos(a) * 0.0298, Math.sin(a) * 0.0298, -a + Math.PI / 2, 0, 0); }
    B.put(Q.vented(0.0268, 0.0022, 0.27, 0.409, 8, 7, 0.0068, 0.62, 2.2, true), park, 0, 0.054, 0);
    B.turn([[0.25, 0.0118], [0.412, 0.0108]], dark, 0.054, 0, 24);
    B.turn([[0.405, 0.0262], [0.408, 0.028], [0.4165, 0.028], [0.4185, 0.0258], [0.4185, 0.0155], [0.4325, 0.0148], [0.4345, 0.0132], [0.4345, 0.0076], [0.425, 0.0066], [0.41, 0]], blued, 0.054, 0, 40);
    // Cocking tube over the shroud, slotted, with a turned handle to the left.
    B.turn([[0.23, 0], [0.23, 0.0118], [0.404, 0.0118], [0.407, 0.0098], [0.407, 0]], park, 0.0885, 0, 26);
    B.box(0.085, 0.005, 0.0012, bore, 0.305, 0.0895, -0.0116); B.knob([[0.01, 0.0042], [0.03, 0.0042], [0.0315, 0.0068], [0.0345, 0.0078], [0.05, 0.0068], [0.056, 0.0076], [0.0585, 0.006], [0.059, 0]], steel, 0.3, 0.0895, -1, 24);
    // Ring sights: a post hooded up front, a drum with ears at the back.
    B.plate([[0.375, 0.094], [0.405, 0.094], [0.3985, 0.113], [0.3815, 0.113]], 0.011, park, 0, 0.0016); B.put(Q.turn([[0.3815, 0.0145], [0.3815, 0.0186], [0.3835, 0.0196], [0.3965, 0.0196], [0.3985, 0.0186], [0.3985, 0.0145], [0.3815, 0.0145]], 36), park, 0, 0.127, 0); B.plate([[0.388, 0.108], [0.392, 0.108], [0.391, 0.136], [0.389, 0.136]], 0.0034, blued, 0, 0.0005);
    B.plate([[0.044, 0.099], [0.096, 0.099], [0.09, 0.1105], [0.05, 0.1105]], 0.03, park, 0, 0.002);
    for (const s of TWO) B.plate([[0.054, 0.107], [0.087, 0.107], [0.0835, 0.143], ['q', 0.081, 0.15, 0.0755, 0.15], [0.0665, 0.15], ['q', 0.061, 0.15, 0.0585, 0.143]], 0.0046, park, s * 0.0195, 0.0014, [[0.071, 0.136, 0.0058]]);
    B.put(Q.turn([[0.0665, 0.0066], [0.0665, 0.0138], [0.068, 0.0148], [0.074, 0.0148], [0.0755, 0.0138], [0.0755, 0.0066], [0.0665, 0.0066]], 32), blued, 0, 0.136, 0); B.post([[0.108, 0.0052], [0.1235, 0.0052]], blued, 0.071, 0, 0, 16);
    // Lower: grip frame in ribbed polymer with finger swells.
    B.put(Q.sweep([[-0.09, Q.sec(0.0, 0.0135, 0.022, 0.002, 0.006)], [-0.06, Q.sec(-0.012, 0.0135, 0.0245, 0.002, 0.007)], [0.082, Q.sec(-0.012, 0.0135, 0.0245, 0.002, 0.007)], [0.102, Q.sec(-0.004, 0.0135, 0.0235, 0.002, 0.007)]], 32), poly);
    const G = Q.body([[0.03, -0.004], [0.022, -0.02], ['q', 0.019, -0.034, 0.0105, -0.0435], ['q', 0.021, -0.057, 0.0065, -0.0695], ['q', 0.0165, -0.083, 0.0015, -0.0965], ['q', 0.007, -0.109, -0.003, -0.119], [-0.0525, -0.129], ['q', -0.0465, -0.072, -0.043, -0.03], [-0.05, -0.004]], 0.0205, 0.017);
    B.carve(G, 0.0046, 0.022, poly); for (const s of TWO) B.patch(G, [[0.004, -0.028], [-0.006, -0.11], [-0.045, -0.117], [-0.037, -0.03]], s, B.check('#383734', '#141413'), 0.0006);
    B.plate([[-0.006, -0.1175], [-0.0505, -0.1265], [-0.051, -0.1312], [-0.0055, -0.122]], 0.032, dull, 0, 0.0016);
    // Magwell lip and a long curved magazine with pressed ribs and witness holes.
    B.put(Q.sweep([[0.099, Q.sec(-0.0185, 0.009, 0.0205, 0.002, 0.004)], [0.102, Q.sec(-0.021, 0.009, 0.0225, 0.002, 0.004)], [0.1655, Q.sec(-0.021, 0.009, 0.0225, 0.002, 0.004)], [0.1685, Q.sec(-0.0185, 0.009, 0.0205, 0.002, 0.004)]], 30), park);
    const mag = (k) => [0.1335 + 0.042 * k * k + 0.002 * k, 0.004 - 0.211 * k];
    B.bar([0, 0.25, 0.5, 0.75, 1].map((k) => [...mag(k), 0.0235, 0.0235, 0.0142, 9]), blued, { sub: 4, seg: 28, cap: 0.1, deg: 40 });
    for (const s of TWO) { for (const o of [-0.0115, 0.0115]) B.bar([0.13, 0.35, 0.6, 0.94].map((k) => { const p = mag(k), a = 0.4 * k + 0.02; return [p[0] + o * Math.cos(a), p[1] + o * Math.sin(a), 0.0028, 0.0028, 0.0018, 2]; }), blued, { sub: 4, seg: 10 }, s * 0.0138); for (let i = 0; i < 4; i++) { const p = mag(0.24 + i * 0.2); B.knob([[0.0139, 0.0033], [0.0145, 0.0031], [0.0143, 0.0022], [0.0139, 0]], i % 2 ? B.brass : bore, p[0], p[1], s, 14); } }
    { const p = mag(1.02); const o = B.box(0.055, 0.009, 0.035, park, p[0], p[1], 0, 0.36); o.name = 'foot'; }
    B.trigger(0.026, -0.007, 0.077, -0.009, 0.026, poly, steel);
    // The stock: one rod each side bent round the butt, a ribbed rubber pad riveted to it.
    B.run(-0.112, -0.098, Q.sec(0.02, 0.088, 0.03, 0.008, 0.006), dull);
    for (const s of TWO) { B.wire([[-0.1, 0.068, s * 0.0235], [-0.17, 0.068, s * 0.0235], [-0.25, 0.069, s * 0.0235], [-0.276, 0.066, s * 0.0235], [-0.2835, 0.05, s * 0.0235], [-0.286, 0.02, s * 0.0235], [-0.284, -0.004, s * 0.0235], [-0.272, -0.013, s * 0.0235], [-0.2, 0.007, s * 0.0235], [-0.1, 0.031, s * 0.0235]], 0.0048, steel, 90, 12); B.turn([[-0.118, 0.0066], [-0.116, 0.0082], [-0.1, 0.0082]], dull, 0.068, s * 0.0235, 18); B.turn([[-0.118, 0.0066], [-0.116, 0.0082], [-0.1, 0.0082]], dull, 0.0295, s * 0.0235, 18); }
    const pad = Q.body([[-0.2785, 0.086], ['q', -0.281, 0.03, -0.277, -0.024], [-0.296, -0.026], ['q', -0.3025, 0.03, -0.299, 0.089]], 0.034, 0.012, (v, x, y) => (x < -0.29 ? v + 0.0022 * ss(0.3, 0.5, Math.abs((((y + 1) / 0.0125) % 1) - 0.5)) : v)); B.carve(pad, 0.0045, 0.036, rubber);
    // Selector, sling rings, makers' marks.
    B.knob([[0.03, 0.0076], [0.0335, 0.0076], [0.0345, 0.0064], [0.0345, 0]], steel, -0.045, 0.034, -1, 20); B.bar([[-0.045, 0.034, 0.0028, 0.0028, 0.0014, 3], [-0.0335, 0.041, 0.0018, 0.0018, 0.0014, 3]], steel, { sub: 3, seg: 10 }, -0.0345); B.put(new B.THREE.CircleGeometry(0.0022, 14), B.white, -0.056, 0.047, -0.0315, 0, Math.PI, 0); B.put(new B.THREE.CircleGeometry(0.0022, 14), B.red, -0.0335, 0.0505, -0.0315, 0, Math.PI, 0);
    for (const [x, y] of [[-0.066, 0.055], [0.05, 0.055], [0.194, 0.03]]) for (const s of TWO) B.pin(x, y, s * 0.031, 0.0036);
    B.put(new B.THREE.TorusGeometry(0.0105, 0.002, 8, 22), steel, -0.105, 0.05, -0.036); B.put(new B.THREE.TorusGeometry(0.0095, 0.0018, 8, 22), steel, 0.408, 0.0195, 0);
    B.mark('M44 SMG', 0.062, 0.012, 0.073, 0.0311, 1); B.mark('KNOL WERKEN', 0.072, 0.13, 0.066, -0.0311, -1); B.mark('F     S', 0.03, -0.045, 0.0595, -0.0311, -1);
    return { muzzle: 0.42, sight: 0.136, height: 0.054 };
  };

  // The other one: a round tube of a gun with cooling fins, a fat drum and a stock and fore-end of real wood.
  MAKE.smg1 = (B) => {
    const { Q, blued, steel, bore, brass, dull } = B, oak = B.wood('#a8713c', '#5c3415'), dark = B.black;
    B.turn([[-0.112, 0], [-0.112, 0.021], [-0.109, 0.0265], [-0.09, 0.0265], [-0.088, 0.0245], [-0.084, 0.0245], [-0.082, 0.0275], [0.196, 0.0275], [0.2, 0.0255], [0.203, 0.0255], [0.206, 0.0278], [0.219, 0.0278], [0.222, 0.0245], [0.222, 0]], blued, 0.062, 0, 44);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; B.put(new B.THREE.BoxGeometry(0.016, 0.0018, 0.0016), dark, -0.0995, 0.062 + Math.cos(a) * 0.0266, Math.sin(a) * 0.0266, -a + Math.PI / 2, 0, 0); }
    // A tray under the tube holds the trigger work.
    B.put(Q.sweep([[-0.096, Q.sec(0.022, 0.05, 0.0165, 0.001, 0.006)], [-0.08, Q.sec(0.003, 0.05, 0.0185, 0.001, 0.007)], [0.09, Q.sec(-0.004, 0.05, 0.0185, 0.001, 0.007)], [0.19, Q.sec(0.008, 0.05, 0.0185, 0.001, 0.007)], [0.212, Q.sec(0.02, 0.05, 0.016, 0.001, 0.007)]], 32), dull);
    // Barrel with turned fins, a slanted compensator.
    const fins = [[0.22, 0.0135], [0.232, 0.0135]]; for (let i = 0; i < 9; i++) { const x = 0.332 + i * 0.0068; fins.push([x, 0.0115], [x + 0.0006, 0.0205 - i * 0.00045], [x + 0.0027, 0.0205 - i * 0.00045], [x + 0.0033, 0.0115]); }
    fins.push([0.397, 0.0105], [0.4, 0.0105]); B.turn(fins, blued, 0.062, 0, 40);
    B.turn([[0.396, 0.0105], [0.398, 0.0155], [0.43, 0.0155], [0.4325, 0.0138], [0.4325, 0.0085], [0.42, 0.0076], [0.405, 0]], steel, 0.062, 0, 34); for (let i = 0; i < 3; i++) B.box(0.0042, 0.006, 0.0235, bore, 0.4055 + i * 0.0085, 0.0755, 0, 0.25);
    // Port with the bolt behind it, the handle in a long slot on the left.
    B.box(0.066, 0.02, 0.004, bore, 0.145, 0.0695, 0.0246, 0, 0, -0.28); B.turn([[0.12, 0], [0.12, 0.0095], [0.168, 0.0095], [0.17, 0.008], [0.17, 0]], steel, 0.0685, 0.0192, 22); B.box(0.12, 0.006, 0.003, bore, 0.06, 0.071, -0.0258, 0, 0, 0.32);
    B.knob([[0.02, 0.0046], [0.0345, 0.0046], [0.037, 0.0085], [0.044, 0.0098], [0.052, 0.0085], [0.0545, 0.005], [0.055, 0]], brass, 0.108, 0.071, -1, 24);
    // Sights at the same height as on the other: a post in a hoop, a ring between ears.
    B.plate([[0.376, 0.072], [0.4035, 0.072], [0.3975, 0.112], [0.3825, 0.112]], 0.0075, blued, 0, 0.0016, [[0.39, 0.0925, 0.0058]]); B.put(Q.turn([[0.3835, 0.0138], [0.3835, 0.0172], [0.3965, 0.0172], [0.3965, 0.0138], [0.3835, 0.0138]], 34), blued, 0, 0.127, 0); B.plate([[0.388, 0.11], [0.392, 0.11], [0.3908, 0.136], [0.3892, 0.136]], 0.0034, steel, 0, 0.0004);
    B.plate([[0.036, 0.083], [0.108, 0.083], [0.098, 0.106], [0.088, 0.1165], [0.055, 0.1165], [0.046, 0.106]], 0.02, blued, 0, 0.003); for (const s of TWO) B.bar([[0.071, 0.112, 0.008, 0.008, 0.0017, 3], [0.071, 0.132, 0.0068, 0.0068, 0.0017, 3], [0.071, 0.1455, 0.0046, 0.0046, 0.0017, 3]], blued, { sub: 4, seg: 14 }, s * 0.0165); B.put(Q.turn([[0.067, 0.0066], [0.067, 0.0128], [0.0685, 0.0138], [0.0735, 0.0138], [0.075, 0.0128], [0.075, 0.0066], [0.067, 0.0066]], 32), steel, 0, 0.136, 0); B.post([[0.114, 0.005], [0.1245, 0.005]], blued, 0.071, 0, 0, 16);
    // The drum: a dished tin with a winding key, clipped into a short well.
    B.run(0.106, 0.166, Q.sec(-0.022, 0.012, 0.021, 0.002, 0.004), dull); const cy = -0.0935;
    for (const s of TWO) { B.knob([[0, 0.071], [0.0165, 0.071], [0.0205, 0.0682], [0.0215, 0.0625], [0.0205, 0.059], [0.0205, 0.044], [0.0225, 0.0405], [0.0225, 0.0225], [0.0205, 0.02], [0.0205, 0]], blued, 0.136, cy, s, 56); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; const o = B.bar([[0.027, 0, 0.0026, 0.0026, 0.002, 2], [0.056, 0, 0.0036, 0.0036, 0.002, 2]], blued, { sub: 2, seg: 10 }, s * 0.0212); o.position.x = 0.136; o.position.y = cy; o.rotation.z = a; } }
    B.put(new B.THREE.TorusGeometry(0.0712, 0.0021, 8, 60), dull, 0.136, cy, 0);
    B.knob([[0.0205, 0.0125], [0.0265, 0.0125], [0.0278, 0.011], [0.0278, 0]], brass, 0.136, cy, 1, 28); B.plate([[0.124, cy - 0.0045], [0.148, cy - 0.0045], [0.148, cy + 0.0045], [0.124, cy + 0.0045]], 0.0085, brass, 0.0312, 0.0026); B.knob([[0.0205, 0.011], [0.0245, 0.011], [0.0255, 0.0095], [0.0255, 0]], brass, 0.136, cy, -1, 28); B.mark('50', 0.05, 0.136, cy - 0.052, 0.0207, 1, '#d8cfa8', 0.7);
    // Wood: a fore-end with finger grooves, a grip, a small buttstock with a brass plate.
    const fore = Q.body([[0.222, 0.05], [0.222, 0.02], ['q', 0.232, 0.012, 0.246, 0.0145], ['q', 0.256, 0.021, 0.266, 0.0145], ['q', 0.276, 0.021, 0.286, 0.0155], ['q', 0.297, 0.022, 0.308, 0.017], ['q', 0.324, 0.018, 0.33, 0.034], [0.33, 0.058]], (x) => 0.0205 - 0.004 * ss(0.3, 0.33, x), 0.02); B.carve(fore, 0.005, 0.022, oak); B.turn([[0.325, 0.013], [0.327, 0.0195], [0.332, 0.0195], [0.334, 0.013]], steel, 0.057, 0, 30);
    const G = Q.body([[0.026, 0.006], [0.018, -0.016], ['q', 0.012, -0.05, 0.004, -0.104], [-0.003, -0.115], [-0.0495, -0.124], ['q', -0.0455, -0.072, -0.043, -0.03], [-0.054, 0.008]], (x, y) => 0.0195 + 0.003 * ss(-0.03, -0.1, y), 0.022); B.carve(G, 0.0048, 0.024, oak); for (const s of TWO) { B.patch(G, [[0.004, -0.022], [-0.007, -0.1], [-0.042, -0.107], [-0.037, -0.024]], s, B.check('#8a5a2e', '#33190a'), 0.0007); B.screw(-0.0215, -0.062, s * 0.0205, brass, 0.0046); }
    const stock = Q.body([[-0.094, 0.05], [-0.15, 0.058], [-0.28, 0.066], [-0.2875, 0.062], ['q', -0.2835, 0.02, -0.2865, -0.026], [-0.281, -0.031], ['q', -0.21, -0.012, -0.155, 0.014], ['q', -0.125, 0.026, -0.094, 0.024]], (x) => 0.0165 + 0.0065 * ss(-0.13, -0.26, x), 0.02, (v, x, y, z) => Math.max(v, -(Math.hypot((x + 0.205) * 0.55, y - 0.027) - 0.0118))); B.carve(stock, 0.0056, 0.026, oak); B.plate([[-0.286, 0.0665], ['q', -0.281, 0.02, -0.285, -0.0315], [-0.2905, -0.0325], ['q', -0.2872, 0.02, -0.291, 0.0665]], 0.043, brass, 0, 0.002); B.turn([[-0.1, 0.0135], [-0.098, 0.0195], [-0.093, 0.0195]], steel, 0.038, 0, 26);
    B.trigger(0.022, 0.002, 0.074, 0, 0.0275, dull, steel);
    for (const [x, y] of [[-0.06, 0.03], [0.05, 0.026], [0.176, 0.03]]) for (const s of TWO) B.screw(x, y, s * 0.0186); B.knob([[0.018, 0.007], [0.0225, 0.007], [0.0235, 0.0058], [0.0235, 0]], steel, -0.03, 0.022, -1, 20); B.bar([[-0.03, 0.022, 0.0026, 0.0026, 0.0014, 3], [-0.017, 0.0285, 0.0017, 0.0017, 0.0014, 3]], steel, { sub: 3, seg: 10 }, -0.0235);
    B.mark('TROMMEL', 0.07, 0.0, 0.0125, 0.0187, 1); B.mark('No 208', 0.045, 0.1, 0.0125, -0.0187, -1);
    return { muzzle: 0.42, sight: 0.136, height: 0.06 };
  };

  // ---------- shotgun ----------
  // The side-by-side: two long blued barrels, a case-coloured action with engraved locks, walnut, shells in a cuff.
  MAKE.shotgun = (B) => {
    const { Q, blued, steel, bore, brass, cased, rubber } = B, wal = B.wood('#96562f', '#40200f');
    for (const z of [-0.0236, 0.0236]) {
      B.turn([[0.078, 0], [0.078, 0.0262], [0.094, 0.0262], [0.1, 0.0252], [0.2, 0.0236], [0.63, 0.0214], [0.639, 0.0214], [0.6405, 0.0204], [0.6405, 0.0178], [0.6385, 0.0168], [0.56, 0.0168], [0.56, 0]], blued, 0.065, z, 44); B.put(new B.THREE.CircleGeometry(0.0166, 30), bore, 0.575, 0.065, z, 0, Math.PI / 2, 0);
      B.turn([[0.622, 0.0217], [0.623, 0.0223], [0.627, 0.0223], [0.628, 0.0216]], steel, 0.065, z, 44);
    }
    // The rib between, filed so it does not shine, swept up to the breech; ivory bead over brass.
    B.put(Q.sweep([[0.082, [[0.0835, 0.0075], [0.0935, 0.0062], [0.0935, -0.0062], [0.0835, -0.0075]]], [0.2, [[0.08, 0.0068], [0.0905, 0.0052], [0.0905, -0.0052], [0.08, -0.0068]]], [0.634, [[0.076, 0.0056], [0.0888, 0.0042], [0.0888, -0.0042], [0.076, -0.0056]]]], 25), blued);
    for (let i = 0; i < 40; i++) { const x = 0.092 + i * 0.0134; B.box(0.0011, 0.0006, 0.0098 - i * 0.00004, bore, x, lerp(0.0935, 0.0888, clamp((x - 0.082) / 0.3, 0, 1)) + 0.0001, 0); }
    B.post([[0.0885, 0.0032], [0.091, 0.0024], [0.0915, 0.0018]], brass, 0.624, 0, 0, 14); B.put(new B.THREE.SphereGeometry(0.0033, 14, 10), B.white, 0.624, 0.0932, 0);
    B.put(Q.sweep([[0.1, Q.sec(0.036, 0.055, 0.0085, 0.002, 0.004)], [0.63, Q.sec(0.044, 0.055, 0.0062, 0.002, 0.003)]], 30), blued);
    // The action: a solid block, its shoulders rounded up behind the barrels.
    const A = Q.body([[0.084, 0.0885], [0.02, 0.0915], ['q', -0.018, 0.0925, -0.046, 0.084], ['q', -0.068, 0.074, -0.068, 0.05], [-0.066, 0.03], ['q', -0.044, 0.01, -0.016, 0.0055], [0.066, 0.006], [0.084, 0.013]], (x, y) => 0.0385 - 0.0115 * ss(0.0, -0.075, x), 0.014, (v, x, y, z) => { const b = Math.hypot(y - 0.066, Math.abs(z) - 0.021) - 0.0262; return x > 0.02 ? Q.join(v, Math.max(b, x - 0.0845), 0.006) : v; }); B.carve(A, 0.0052, 0.042, cased);
    for (const s of TWO) {
      // Side lock: a thin steel plate with scrolls cut in it, its screws and a pin.
      B.plate([[0.066, 0.034], ['q', 0.07, 0.052, 0.056, 0.064], ['q', 0.02, 0.075, -0.024, 0.0665], ['q', -0.05, 0.06, -0.053, 0.045], ['q', -0.046, 0.033, -0.02, 0.026], ['q', 0.03, 0.019, 0.066, 0.034]], 0.0034, cased, s * 0.0378, 0.0012);
      const m = B.L.std('gunscroll', { map: B.kit.texture(bench.scroll || (bench.scroll = scrolls())), transparent: true, opacity: 0.85, roughness: 0.4, metalness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); B.put(new B.THREE.PlaneGeometry(0.092, 0.042), m, 0.008, 0.047, s * 0.0398, 0, s > 0 ? 0 : Math.PI, 0.03 * s);
      B.screw(0.055, 0.042, s * 0.0396, steel, 0.0038); B.screw(-0.036, 0.047, s * 0.0396, steel, 0.0038); B.knob([[0.03, 0.0088], [0.0402, 0.0088], [0.0412, 0.0076], [0.0412, 0]], blued, 0.074, 0.0225, s, 24);
      B.mark('DE WAIN & ZN', 0.056, 0.03, 0.0815, s * 0.0388, s);
    }
    // Lever on top, safety behind it, both chequered.
    B.put(Q.bar([[0.012, 0, 0.0085, 0.0085, 0.0028, 3], [-0.016, 0.001, 0.0062, 0.0062, 0.003, 3], [-0.036, 0.0035, 0.0052, 0.0052, 0.0032, 3], [-0.0525, 0.0085, 0.0068, 0.0068, 0.003, 3]], { sub: 5, seg: 18 }), blued, 0, 0.0925, 0).rotation.set(-Math.PI / 2, -0.12, 0);
    B.box(0.014, 0.005, 0.0085, steel, -0.0635, 0.0795, 0, 0.5);
    // Fore-end: a beaver's tail of walnut with a steel tip and a latch.
    const FE = Q.body([[0.09, 0.052], [0.09, 0.0225], ['q', 0.12, 0.011, 0.19, 0.0095], ['q', 0.28, 0.011, 0.326, 0.023], ['q', 0.348, 0.032, 0.349, 0.049], [0.34, 0.056]], (x) => 0.0385 - 0.0085 * ss(0.16, 0.345, x), 0.024); B.carve(FE, 0.0062, 0.041, wal);
    for (const s of TWO) B.patch(FE, [[0.118, 0.0225], [0.306, 0.026], [0.296, 0.0475], [0.124, 0.0485]], s, B.check('#6b3a1f', '#1f0e06'), 0.0008, 20, 8);
    B.plate([[0.155, 0.007], [0.2, 0.007], [0.2, 0.013], [0.155, 0.013]], 0.013, blued, 0, 0.0016); B.bar([[0.178, 0.0075, 0.0028, 0.0028, 0.0044, 3], [0.196, 0.005, 0.0022, 0.0022, 0.0044, 3]], steel, { sub: 3, seg: 12 }); B.swivel(0.29, 0.014);
    // The stock: high comb, a wrist you can close a hand round, a half pistol grip with a steel cap.
    const ST = Q.body([[-0.044, 0.083], ['q', -0.075, 0.074, -0.105, 0.069], ['q', -0.13, 0.067, -0.15, 0.0705], [-0.36, 0.0585], [-0.385, 0.0565], ['q', -0.378, 0.0, -0.3885, -0.0655], [-0.383, -0.0715], ['q', -0.27, -0.0465, -0.16, -0.0235], ['q', -0.112, -0.018, -0.0845, -0.052], ['q', -0.074, -0.07, -0.0725, -0.0995], [-0.0275, -0.1065], ['q', -0.0235, -0.058, -0.012, -0.03], ['q', -0.003, -0.012, -0.004, 0.01], [-0.044, 0.022]], (x, y) => 0.0262 - 0.0045 * Math.exp(-Math.pow((x + 0.105) / 0.05, 2)) + 0.0035 * ss(-0.2, -0.36, x) + 0.0015 * ss(-0.03, -0.1, y), 0.03, (v, x, y, z) => Q.join(v, Q.egg(x, y, z, -0.262, 0.036, -0.0145, 0.082, 0.021, 0.0185), 0.012)); B.carve(ST, 0.0062, 0.032, wal);
    for (const s of TWO) B.patch(ST, [[-0.022, -0.022], [-0.034, -0.09], [-0.066, -0.0835], [-0.071, -0.028]], s, B.check('#6b3a1f', '#1f0e06'), 0.0008);
    B.plate([[-0.0305, -0.1025], [-0.0705, -0.096], [-0.0715, -0.1], [-0.0315, -0.1068]], 0.036, blued, 0, 0.0022); B.put(new B.THREE.CylinderGeometry(0.004, 0.004, 0.003, 16), steel, -0.05, -0.1062, 0, 0, 0, -0.15);
    B.carve(Q.body([[-0.3835, 0.061], ['q', -0.377, 0.0, -0.3875, -0.0745], [-0.4025, -0.077], ['q', -0.396, 0.0, -0.4035, 0.0625]], 0.0288, 0.014), 0.0052, 0.031, rubber); B.plate([[-0.3795, 0.0605], ['q', -0.373, 0.0, -0.3835, -0.074], [-0.3862, -0.0745], ['q', -0.3757, 0.0, -0.3822, 0.0608]], 0.0535, B.white, 0, 0.001);
    B.swivel(-0.315, -0.053);
    // Triggers, one for each barrel, in a wide bow.
    B.trigger(-0.012, 0.007, 0.056, 0.007, 0.0285, blued, steel); B.bar([[0.03, 0.01, 0.0026, 0.0026, 0.0034, 2.6], [0.028, 0.0, 0.0022, 0.0022, 0.0034, 2.6], [0.0305, -0.009, 0.0018, 0.0018, 0.0034, 2.6], [0.0355, -0.0145, 0.0014, 0.0014, 0.0032, 2.6]], steel, { sub: 4, seg: 12 });
    // A leather cuff laced round the butt with five shells in its loops.
    const hide = B.L.leather('#5a3a22'), C = (x, y, z) => Math.max(ST(x, y, z) - 0.0024, Math.abs(x + 0.246 + (y - 0.005) * 0.09) - 0.056); C.box = [-0.31, -0.065, -0.18, 0.08]; B.carve(C, 0.0058, 0.036, hide);
    for (let i = 0; i < 5; i++) {
      const x = -0.2895 + i * 0.0218, z = 0.0375; B.post([[-0.0265, 0], [-0.0265, 0.0104], [-0.0252, 0.0104], [-0.0246, 0.0093], [-0.0125, 0.0093], [-0.0122, 0.0089]], brass, x, 0, z, 22); B.post([[-0.0125, 0.0089], [0.026, 0.0089], [0.0278, 0.0078], [0.0282, 0.0052], [0.0272, 0.003], [0.0272, 0]], B.L.paint('#a5301f', '#5a1a10', 0.5), x, 0, z, 22);
      B.bar([[x - 0.0109, 0.0062, 0.0085, 0.0085, 0.0012, 4, 0.0335], [x - 0.0092, 0.0062, 0.0085, 0.0085, 0.0012, 4, 0.0425], [x, 0.0062, 0.0085, 0.0085, 0.0012, 4, 0.0478], [x + 0.0092, 0.0062, 0.0085, 0.0085, 0.0012, 4, 0.0425], [x + 0.0109, 0.0062, 0.0085, 0.0085, 0.0012, 4, 0.0335]], hide, { sub: 3, seg: 10, cap: 0 });
    }
    return { muzzle: 0.66, sight: 0.096, height: 0.065 };
  };

  // The other: a single barrel over a long magazine, a drilled heat guard, a ribbed slide of blond ash.
  MAKE.shotgun1 = (B) => {
    const { Q, blued, steel, bore, brass, park, black } = B, ash = B.wood('#c79a5e', '#8a5f30'), rec = B.fin('grain', '#6a6d70', '#3f4245', { roughness: 0.46, metalness: 0.6, envMapIntensity: 0.9 });
    B.turn([[0.08, 0], [0.08, 0.0185], [0.63, 0.0172], [0.6385, 0.0172], [0.6402, 0.0162], [0.6402, 0.0132], [0.636, 0.0122], [0.56, 0.0122], [0.56, 0]], blued, 0.067, 0, 40); B.put(new B.THREE.CircleGeometry(0.0121, 26), bore, 0.58, 0.067, 0, 0, Math.PI / 2, 0);
    B.turn([[0.08, 0], [0.08, 0.0152], [0.585, 0.0152], [0.587, 0.0174], [0.609, 0.0174], [0.6115, 0.0158], [0.6135, 0.0095], [0.6135, 0]], blued, 0.0275, 0, 34); for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; B.put(new B.THREE.BoxGeometry(0.018, 0.0017, 0.0015), black, 0.598, 0.0275 + Math.cos(a) * 0.0174, Math.sin(a) * 0.0174, -a + Math.PI / 2, 0, 0); }
    // Heat guard: a sleeve with slots, open beneath, screwed to a clamp that holds both tubes.
    B.put(Q.vented(0.0232, 0.0018, 0.13, 0.5, 8, 8, 0.0165, 0.42, 4, false, 0), park, 0, 0.067, 0);
    B.put(Q.sweep([[0.53, Q.sec(0.0085, 0.0865, 0.0175, 0.017, 0.017, 6)], [0.532, Q.sec(0.0065, 0.0885, 0.0195, 0.019, 0.019, 6)], [0.55, Q.sec(0.0065, 0.0885, 0.0195, 0.019, 0.019, 6)], [0.552, Q.sec(0.0085, 0.0865, 0.0175, 0.017, 0.017, 6)]], 35), rec); for (const s of TWO) B.hexbolt(0.541, 0.0475, s * 0.0192, 0.0052, 0.003, steel, 0, 0, s); B.swivel(0.541, 0.006);
    // Front blade on a ramp and a low rail with a ghost ring: the same line as the bead on the double.
    B.plate([[0.582, 0.082], [0.63, 0.082], [0.625, 0.0885], [0.612, 0.0985], [0.607, 0.0985], [0.6, 0.0885]], 0.0052, blued, 0, 0.0009); B.put(new B.THREE.CircleGeometry(0.0018, 14), brass, 0.6025, 0.0945, 0, 0, -Math.PI / 2, 0);
    // Receiver, machined flat with a round back.
    const S = Q.sec(0.006, 0.0905, 0.0232, 0.0135, 0.006, 5); B.put(Q.sweep([[-0.068, Q.sec(0.026, 0.066, 0.0165, 0.01, 0.006, 5)], [-0.058, Q.sec(0.014, 0.0805, 0.021, 0.0125, 0.006, 5)], [-0.044, S], [0.118, S], [0.1205, Q.sec(0.0085, 0.088, 0.021, 0.012, 0.005, 5)]], 34), rec);
    B.plate([[0.012, 0.047], [0.094, 0.047], [0.094, 0.078], [0.012, 0.078]], 0.002, rec, 0.0232, 0.0008, [[[0.0155, 0.0505], [0.0155, 0.0745], [0.0905, 0.0745], [0.0905, 0.0505]]]); B.box(0.0745, 0.024, 0.001, bore, 0.053, 0.0625, 0.0232); B.turn([[0.018, 0], [0.018, 0.0105], [0.075, 0.0105], [0.077, 0.009], [0.077, 0]], steel, 0.0625, 0.0135, 26); B.box(0.026, 0.004, 0.002, bore, 0.055, 0.066, 0.0239);
    B.run(-0.045, 0.1, [[0.0895, 0.0062], [0.0925, 0.0048], [0.0925, -0.0048], [0.0895, -0.0062]], black, 0.0005); for (const s of TWO) B.plate([[-0.044, 0.0915], [-0.024, 0.0915], [-0.028, 0.0985], [-0.0385, 0.0985]], 0.0036, black, s * 0.0048, 0.0008);
    // Slide: turned ash with deep rings, on two steel bars.
    const rings = [[0.198, 0.0165], [0.199, 0.0262], [0.203, 0.0285]]; for (let i = 0; i < 10; i++) { const x = 0.206 + i * 0.0136; rings.push([x, 0.0298], [x + 0.0078, 0.0298], [x + 0.0096, 0.0262], [x + 0.0118, 0.0262]); } rings.push([0.343, 0.0296], [0.35, 0.0292], [0.354, 0.0268], [0.355, 0.0165]);
    B.turn(rings, ash, 0.0275, 0, 44, 40); for (const s of TWO) B.box(0.12, 0.0085, 0.0028, steel, 0.15, 0.0335, s * 0.0178);
    // Shells on the left of the receiver, held in a sprung rack.
    B.plate([[-0.03, 0.0245], [0.094, 0.0245], [0.094, 0.0545], [-0.03, 0.0545]], 0.0035, black, -0.0252, 0.001);
    for (let i = 0; i < 5; i++) { const x = -0.017 + i * 0.0245, z = -0.0368; B.post([[0.0065, 0], [0.0065, 0.0104], [0.0078, 0.0104], [0.0084, 0.0093], [0.0205, 0.0093]], brass, x, 0, z, 22); B.post([[0.0205, 0.009], [0.059, 0.009], [0.0608, 0.0078], [0.0612, 0.005], [0.0602, 0.003], [0.0602, 0]], B.L.paint('#2f5a3a', '#16301e', 0.5), x, 0, z, 22); for (const s of TWO) B.bar([[x + s * 0.0112, 0.0395, 0.012, 0.012, 0.0011, 4, -0.027], [x + s * 0.0112, 0.0395, 0.012, 0.012, 0.0011, 4, -0.037], [x + s * 0.0082, 0.0395, 0.0115, 0.0115, 0.0011, 4, -0.0445]], black, { sub: 3, seg: 10, cap: 0 }); }
    // Stock of the same ash, straight and plain, a ribbed pad, a canvas wrap at the wrist.
    const ST = Q.body([[-0.056, 0.0745], ['q', -0.09, 0.066, -0.12, 0.062], [-0.38, 0.0535], [-0.3855, 0.049], ['q', -0.381, 0.0, -0.3875, -0.0585], [-0.381, -0.0645], ['q', -0.27, -0.042, -0.16, -0.021], ['q', -0.112, -0.016, -0.088, -0.05], [-0.0765, -0.0985], ['q', -0.053, -0.113, -0.03, -0.1025], ['q', -0.0235, -0.058, -0.012, -0.03], ['q', -0.001, -0.012, 0.0, 0.012], [-0.056, 0.02]], (x, y) => 0.0245 - 0.003 * Math.exp(-Math.pow((x + 0.11) / 0.05, 2)) + 0.003 * ss(-0.2, -0.36, x), 0.03); B.carve(ST, 0.0062, 0.029, ash);
    const web = B.L.cloth('#5b5a45'), W = (x, y, z) => { const t = (x * 0.35 + y) / 0.0125, d = Math.abs(((t % 1) + 1) % 1 - 0.5); return Math.max(ST(x, y, z) - 0.0022 + 0.0014 * ss(0.32, 0.5, d), y + 0.018, -0.0945 - y); }; W.box = [-0.092, -0.1, 0.0, -0.01]; B.carve(W, 0.0042, 0.03, web);
    B.carve(Q.body([[-0.3835, 0.0575], ['q', -0.379, 0.0, -0.3855, -0.0675], [-0.4025, -0.0695], ['q', -0.3965, 0.0, -0.4025, 0.058]], 0.0278, 0.013, (v, x, y) => (x < -0.393 ? v + 0.0022 * ss(0.3, 0.5, Math.abs((((y + 1) / 0.0145) % 1) - 0.5)) : v)), 0.0048, 0.03, B.rubber); B.swivel(-0.315, -0.049);
    B.trigger(-0.006, 0.007, 0.054, 0.007, 0.0285, black, steel); B.knob([[0.02, 0.0052], [0.0268, 0.0052], [0.0278, 0.0042], [0.0278, 0]], B.red, 0.048, 0.0155, 1, 18); B.knob([[0.02, 0.0052], [0.0262, 0.0052], [0.027, 0.0042], [0.027, 0]], steel, 0.048, 0.0155, -1, 18);
    for (const [x, y] of [[-0.03, 0.03], [0.012, 0.022], [0.086, 0.022]]) B.pin(x, y, 0.0232, 0.0032); B.mark('KAL 12', 0.045, -0.02, 0.055, 0.0233, 1); B.mark('VOORRAAD', 0.05, 0.03, 0.072, -0.0233, -1);
    return { muzzle: 0.66, sight: 0.096, height: 0.067 };
  };

  // ---------- AR ----------
  // The issue carbine: dark receivers under one long rail, a tan guard with real slots, a curved magazine, a torch.
  MAKE.ar = (B) => {
    const { Q, blued, steel, bore, brass, rubber, poly, dull } = B, anod = B.black, tan = B.fin('grain', '#b39a6c', '#80693f', { roughness: 0.7, metalness: 0.05, envMapIntensity: 0.4 });
    // Upper receiver: round shoulders into the rail, the port open on the right with the bolt in it.
    const U = Q.sec(0.0425, 0.0925, 0.0245, 0.0095, 0.002, 4); B.put(Q.sweep([[-0.0975, Q.sec(0.046, 0.0885, 0.022, 0.008, 0.002, 4)], [-0.0945, U], [0.168, U], [0.1715, Q.sec(0.0445, 0.09, 0.0225, 0.0085, 0.002, 4)]], 32), anod);
    B.plate([[0.034, 0.0555], [0.106, 0.0555], [0.106, 0.083], [0.034, 0.083]], 0.0026, anod, 0.0246, 0.0009, [[[0.0385, 0.0595], [0.0385, 0.079], [0.1015, 0.079], [0.1015, 0.0595]]]); B.box(0.063, 0.02, 0.001, bore, 0.07, 0.0692, 0.0246); B.turn([[0.04, 0], [0.04, 0.0092], [0.09, 0.0092], [0.0925, 0.0078], [0.0925, 0]], steel, 0.0692, 0.0168, 24); B.box(0.02, 0.0034, 0.002, bore, 0.066, 0.0725, 0.0258);
    B.plate([[0.036, 0.0355], [0.104, 0.0355], [0.104, 0.0535], [0.036, 0.0535]], 0.002, dull, 0.0262, 0.0007); B.turn([[0.033, 0], [0.033, 0.002], [0.107, 0.002], [0.107, 0]], steel, 0.0545, 0.0264, 12);
    B.put(Q.turn([[0, 0.0095], [0.022, 0.0095], [0.0235, 0.0082], [0.0235, 0]], 24), anod, -0.05, 0.0745, 0.0165, 0, -1.15, 0); B.plate([[0.012, 0.062], [0.032, 0.062], [0.024, 0.081], [0.012, 0.081]], 0.012, anod, 0.0228, 0.003);
    // Lower: its magazine well flared at the mouth, a boss for each pin.
    const lo = Q.body([[-0.09, 0.044], [-0.0915, 0.032], ['q', -0.078, 0.016, -0.05, 0.0085], [-0.01, 0.0055], [0.066, 0.0055], ['q', 0.08, 0.004, 0.087, -0.006], [0.0875, -0.0225], [0.1545, -0.0225], [0.1555, -0.004], ['q', 0.1585, 0.016, 0.158, 0.044]], (x, y) => 0.0215 + 0.0035 * ss(-0.008, -0.022, y), 0.006); B.carve(lo, 0.0046, 0.027, anod);
    for (const s of TWO) for (const [x, y] of [[-0.066, 0.034], [0.135, 0.034], [0.03, 0.024], [-0.012, 0.024]]) { B.knob([[0.018, x > 0.1 || x < -0.05 ? 0.0066 : 0.004], [0.0228, x > 0.1 || x < -0.05 ? 0.0062 : 0.0036], [0.0232, 0]], anod, x, y, s, 20); B.pin(x, y, s * 0.0232, x > 0.1 || x < -0.05 ? 0.0036 : 0.0022); }
    B.rail(-0.09, 0.43, 0.105, anod);
    B.plate([[-0.118, 0.0838], [-0.092, 0.0838], [-0.092, 0.0945], [-0.114, 0.0945]], 0.04, anod, 0, 0.002); for (const s of TWO) for (let i = 0; i < 4; i++) B.box(0.0012, 0.008, 0.001, bore, -0.115 + i * 0.0035, 0.089, s * 0.0202);
    // The guard: eight flats, two rows of slots a side, dark steel inside.
    const flat = (a) => { const k = Math.PI / 4, m = (((a % k) + k) % k) - k / 2; return 0.0268 / Math.cos(m); };
    B.put(Q.vented(flat, 0.0026, 0.178, 0.436, 8, 6, 0.0148, 0.5, 3.4, false, Math.PI / 8), tan, 0, 0.066, 0); B.turn([[0.17, 0], [0.17, 0.0298], [0.1725, 0.0306], [0.1795, 0.0306], [0.182, 0.0292]], anod, 0.066, 0, 40); B.turn([[0.433, 0.0288], [0.4355, 0.0302], [0.4405, 0.0302], [0.443, 0.0286], [0.443, 0.012]], anod, 0.066, 0, 40); B.turn([[0.18, 0.0145], [0.44, 0.0145]], blued, 0.066, 0, 20);
    // Barrel, gas block, a brake cut through from side to side.
    B.turn([[0.44, 0.0105], [0.5, 0.0105], [0.503, 0.0092], [0.63, 0.0088], [0.64, 0.0098], [0.642, 0.0098]], blued, 0.066, 0, 30); B.put(Q.sweep([[0.452, Q.sec(0.0545, 0.087, 0.0115, 0.006, 0.008, 4)], [0.476, Q.sec(0.0545, 0.087, 0.0115, 0.006, 0.008, 4)]], 30), anod); B.turn([[0.43, 0.0036], [0.4545, 0.0036]], steel, 0.0815, 0, 12); for (const x of [0.457, 0.471]) B.pin(x, 0.0565, 0.0112, 0.0018);
    B.turn([[0.64, 0.0112], [0.6415, 0.0125], [0.6475, 0.0125], [0.648, 0.0118], [0.649, 0.0142], [0.651, 0.0146]], anod, 0.066, 0, 32); B.put(Q.vented(0.0146, 0.0042, 0.651, 0.688, 4, 3, 0.0038, 0.62, 5, false, Math.PI / 4), anod, 0, 0.066, 0); B.turn([[0.688, 0.0146], [0.6905, 0.0138], [0.6915, 0.0124], [0.6915, 0.0062], [0.686, 0.0056], [0.686, 0.0104]], anod, 0.066, 0, 32); B.turn([[0.64, 0], [0.688, 0]].map(([x]) => [x, 0.0042]), bore, 0.066, 0, 12);
    // Sights: a hooded post and a folding ring, clamped to the rail.
    for (const [x, n] of [[0.405, 0], [-0.05, 1]]) {
      B.put(Q.sweep([[x - 0.0145, Q.sec(0.0985, 0.1115, 0.0128, 0.003, 0.002)], [x + 0.0145, Q.sec(0.0985, 0.1115, 0.0128, 0.003, 0.002)]], 30), anod); B.knob([[0.012, 0.0045], [0.0165, 0.0045], [0.0172, 0.0036], [0.0172, 0]], steel, x, 0.1025, n ? -1 : 1, 16);
      for (const s of TWO) B.plate([[x - 0.0105, 0.109], [x + 0.0105, 0.109], [x + 0.0075, 0.138], ['q', x + 0.006, 0.1435, x, 0.1435], ['q', x - 0.006, 0.1435, x - 0.0075, 0.138]], 0.0034, anod, s * (n ? 0.0148 : 0.0152), 0.0011);
      if (n) { B.put(Q.turn([[x - 0.0032, 0.0062], [x - 0.0032, 0.0112], [x - 0.002, 0.0124], [x + 0.002, 0.0124], [x + 0.0032, 0.0112], [x + 0.0032, 0.0062], [x - 0.0032, 0.0062]], 32), blued, 0, 0.13, 0); B.box(0.0055, 0.012, 0.009, anod, x, 0.1145, 0); }
      else { B.post([[0.109, 0.0036], [0.119, 0.0036], [0.1195, 0.0016], [0.1325, 0.0013], [0.1325, 0]], blued, x, 0, 0, 14); B.put(new B.THREE.TorusGeometry(0.0148, 0.0019, 8, 26, Math.PI), anod, x, 0.132, 0, 0, Math.PI / 2, 0); }
    }
    // Magazine: curved, ribbed, a window of brass down each side.
    const mag = (k) => [0.1215 + 0.05 * k * k + 0.004 * k, -0.006 - 0.2 * k], magm = B.fin('grain', '#5c5c55', '#3a3a35', { roughness: 0.6, metalness: 0.4, envMapIntensity: 0.7 });
    B.bar([0, 0.25, 0.5, 0.75, 1].map((k) => [...mag(k), 0.0268, 0.0268, 0.0138, 9]), magm, { sub: 4, seg: 28, cap: 0.1, deg: 40 });
    for (const s of TWO) { for (const o of [-0.0165, 0.0005, 0.0165]) B.bar([0.14, 0.4, 0.65, 0.92].map((k) => { const p = mag(k), a = 0.48 * k; return [p[0] + o * Math.cos(a), p[1] + o * Math.sin(a), 0.003, 0.003, 0.0017, 2.4]; }), magm, { sub: 4, seg: 10 }, s * 0.0134); for (let i = 0; i < 4; i++) { const p = mag(0.26 + i * 0.17), a = 0.48 * (0.26 + i * 0.17); B.knob([[0.0132, 0.0034], [0.0142, 0.0032], [0.0138, 0]], brass, p[0] + 0.0085 * Math.cos(a), p[1] + 0.0085 * Math.sin(a), s, 14); } }
    { const p = mag(1.02); B.box(0.0605, 0.0105, 0.0345, poly, p[0], p[1], 0, 0.45); }
    // Grip, trigger, the small levers.
    const G = Q.body([[0.034, 0.008], [0.021, -0.012], ['q', 0.019, -0.03, 0.0095, -0.043], ['q', 0.0185, -0.054, 0.007, -0.068], ['q', 0.0045, -0.088, -0.002, -0.114], [-0.0065, -0.1185], [-0.0515, -0.1255], ['q', -0.0455, -0.075, -0.0425, -0.034], ['q', -0.043, -0.012, -0.0565, 0.008]], (x, y) => 0.0165 + 0.002 * ss(-0.05, -0.11, y), 0.018); B.carve(G, 0.0045, 0.021, poly); for (const s of TWO) B.patch(G, [[0.0065, -0.024], [-0.0065, -0.106], [-0.044, -0.1125], [-0.0365, -0.03]], s, B.check('#3e3c38', '#121211'), 0.0006); B.plate([[-0.0075, -0.114], [-0.0505, -0.1205], [-0.051, -0.1255], [-0.0085, -0.119]], 0.0295, poly, 0, 0.0018);
    B.trigger(0.028, 0.007, 0.0835, 0.0, 0.0275, anod, steel); B.knob([[0.02, 0.0062], [0.0248, 0.0062], [0.0256, 0.005], [0.0256, 0]], steel, -0.0235, 0.0305, -1, 20); B.bar([[-0.0235, 0.0305, 0.003, 0.003, 0.0014, 3], [-0.0095, 0.0355, 0.0019, 0.0019, 0.0014, 3]], steel, { sub: 3, seg: 10 }, -0.0262);
    B.put(new B.THREE.CircleGeometry(0.0021, 14), B.white, -0.0355, 0.0405, -0.0242, 0, Math.PI, 0); B.put(new B.THREE.CircleGeometry(0.0021, 14), B.red, -0.0105, 0.0425, -0.0242, 0, Math.PI, 0); B.plate([[0.084, 0.0185], [0.0905, 0.0185], [0.0925, 0.0395], [0.0815, 0.0395]], 0.0034, steel, -0.0243, 0.001); B.knob([[0.02, 0.0066], [0.0252, 0.0066], [0.026, 0.0056], [0.026, 0]], steel, 0.0985, 0.0085, 1, 20);
    // Stock on its tube: hollowed, with a rubber pad.
    B.turn([[-0.225, 0], [-0.225, 0.0148], [-0.108, 0.0148], [-0.106, 0.0175], [-0.0985, 0.0175], [-0.096, 0.0155]], anod, 0.0705, 0, 32); for (let i = 0; i < 5; i++) B.box(0.0065, 0.002, 0.007, bore, -0.128 - i * 0.0155, 0.0562, 0);
    const hol = Q.side([[-0.262, 0.0545], [-0.378, 0.0545], [-0.38, 0.006], [-0.3425, 0.0065], [-0.284, 0.038]]), ST = Q.body([[-0.196, 0.0885], ['q', -0.2, 0.0925, -0.21, 0.0925], [-0.3905, 0.0915], [-0.398, 0.0855], ['q', -0.3935, 0.03, -0.3975, -0.0285], [-0.3895, -0.035], [-0.345, -0.0225], ['q', -0.275, 0.018, -0.225, 0.0475], [-0.2, 0.0505]], (x, y) => 0.0165 + 0.0065 * ss(0.045, 0.072, y), 0.012, (v, x, y, z) => { const c = Math.max(hol(x, y), 0.0095 - Math.abs(z)); return Math.max(v, -c); }); B.carve(ST, 0.0056, 0.026, poly);
    for (const s of TWO) B.box(0.052, 0.0055, 0.002, bore, -0.352, 0.0715, s * 0.0224); B.carve(Q.body([[-0.3955, 0.0935], ['q', -0.391, 0.03, -0.395, -0.0375], [-0.4085, -0.039], ['q', -0.4125, 0.03, -0.4105, 0.0945]], 0.0225, 0.01, (v, x, y) => (x < -0.4045 ? v + 0.0022 * ss(0.3, 0.5, Math.abs((((y + 1) / 0.0115) % 1) - 0.5)) : v)), 0.0045, 0.025, rubber);
    B.plate([[-0.262, 0.034], [-0.236, 0.047], [-0.234, 0.042], [-0.258, 0.0285]], 0.02, anod, 0, 0.002);
    // The torch on the left, its glass behind a crenellated rim.
    B.box(0.05, 0.014, 0.012, anod, 0.372, 0.066, -0.032); for (const x of [0.358, 0.386]) B.pin(x, 0.0725, -0.0382, 0.0026); B.turn([[0.338, 0], [0.338, 0.0082], [0.341, 0.0098], [0.348, 0.0098], [0.35, 0.0112], [0.352, 0.0118], [0.414, 0.0118], [0.4185, 0.0155], [0.4395, 0.0155], [0.4415, 0.0146], [0.4415, 0.0128], [0.437, 0.0122]], anod, 0.066, -0.0485, 34); B.put(new B.THREE.CircleGeometry(0.0123, 28), B.L.glass(0xbfd0c8), 0.4382, 0.066, -0.0485, 0, Math.PI / 2, 0); for (let i = 0; i < 5; i++) B.turn([[0.362 + i * 0.0052, 0.0117], [0.3625 + i * 0.0052, 0.0125], [0.3645 + i * 0.0052, 0.0125], [0.365 + i * 0.0052, 0.0117]], anod, 0.066, -0.0485, 26); B.turn([[0.334, 0], [0.334, 0.006], [0.3385, 0.0066]], rubber, 0.066, -0.0485, 18);
    B.put(new B.THREE.TorusGeometry(0.0095, 0.0018, 8, 20), steel, -0.105, 0.0535, 0); B.put(new B.THREE.TorusGeometry(0.0095, 0.0018, 8, 20), steel, -0.372, -0.037, 0);
    B.mark('KNOL ARMS', 0.056, 0.121, -0.0085, 0.0232, 1); B.mark('CAL 5.56 M7', 0.056, 0.121, -0.0085, -0.0232, -1); B.mark('SAFE  FIRE', 0.034, -0.0235, 0.0465, -0.0246, -1);
    return { muzzle: 0.69, sight: 0.13, height: 0.066 };
  };

  // The other: an older pattern of the same rifle. Carry handle, ribbed round guard, tower front sight, a straight fixed
  // stock, all in sea-grey, with a turn of red tape someone put on it.
  MAKE.ar1 = (B) => {
    const { Q, blued, steel, bore, brass, rubber } = B, alu = B.fin('grain', '#7b8082', '#54595b', { roughness: 0.5, metalness: 0.55, envMapIntensity: 0.85 }), grey = B.fin('grain', '#7f8b8c', '#5c6768', { roughness: 0.72, metalness: 0.03, envMapIntensity: 0.4 });
    const U = Q.sec(0.0425, 0.089, 0.0232, 0.021, 0.002, 6); B.put(Q.sweep([[-0.0975, Q.sec(0.0455, 0.086, 0.021, 0.019, 0.002, 6)], [-0.0945, U], [0.166, U], [0.169, Q.sec(0.045, 0.0865, 0.0212, 0.019, 0.002, 6)]], 32), alu);
    B.plate([[0.034, 0.0525], [0.106, 0.0525], [0.106, 0.079], [0.034, 0.079]], 0.004, alu, 0.0225, 0.001, [[[0.0385, 0.0565], [0.0385, 0.075], [0.1015, 0.075], [0.1015, 0.0565]]]); B.box(0.063, 0.019, 0.001, bore, 0.07, 0.0658, 0.0234); B.turn([[0.04, 0], [0.04, 0.0088], [0.09, 0.0088], [0.0925, 0.0075], [0.0925, 0]], brass, 0.0658, 0.0162, 24); B.put(Q.turn([[0, 0.0095], [0.022, 0.0095], [0.0235, 0.0082], [0.0235, 0]], 24), alu, -0.05, 0.0715, 0.0155, 0, -1.15, 0);
    const lo = Q.body([[-0.09, 0.044], [-0.0915, 0.032], ['q', -0.078, 0.016, -0.05, 0.0085], [-0.01, 0.0055], [0.066, 0.0055], ['q', 0.08, 0.004, 0.087, -0.006], [0.0875, -0.0225], [0.1545, -0.0225], [0.1555, -0.004], ['q', 0.1585, 0.016, 0.158, 0.044]], 0.0212, 0.006); B.carve(lo, 0.0046, 0.024, alu);
    for (const s of TWO) { for (const [x, y, r] of [[-0.066, 0.034, 0.0062], [0.135, 0.034, 0.0062], [0.03, 0.024, 0.0036], [-0.012, 0.024, 0.0036]]) { B.knob([[0.018, r + 0.0004], [0.0222, r], [0.0226, 0]], alu, x, y, s, 20); B.pin(x, y, s * 0.0226, r * 0.58); } for (const y of [-0.0135, -0.0045]) B.box(0.052, 0.003, 0.0014, alu, 0.121, y, s * 0.0214); }
    // Carry handle: an arch you can see under, the ring sight at its back.
    B.plate([[-0.078, 0.084], [-0.0745, 0.1235], ['q', -0.073, 0.128, -0.067, 0.1285], [-0.035, 0.1245], [0.072, 0.1225], ['q', 0.086, 0.121, 0.096, 0.107], [0.114, 0.084]], 0.0165, alu, 0, 0.004, [[[-0.0475, 0.0895], [0.082, 0.0895], ['q', 0.0755, 0.106, 0.064, 0.1095], [-0.0435, 0.1115], ['q', -0.0515, 0.11, -0.0475, 0.0895]]]);
    for (const s of TWO) B.plate([[-0.0705, 0.12], [-0.033, 0.12], [-0.0375, 0.1375], ['q', -0.039, 0.1425, -0.0445, 0.1425], [-0.0585, 0.1425], ['q', -0.064, 0.1425, -0.0655, 0.1375]], 0.0038, alu, s * 0.0132, 0.0012); B.put(Q.turn([[-0.0535, 0.0062], [-0.0535, 0.0108], [-0.0522, 0.012], [-0.0478, 0.012], [-0.0465, 0.0108], [-0.0465, 0.0062], [-0.0535, 0.0062]], 30), blued, 0, 0.13, 0); B.knob([[0.0135, 0.0078], [0.0215, 0.0078], [0.0225, 0.0066], [0.0225, 0]], alu, -0.05, 0.131, 1, 22); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; B.put(new B.THREE.BoxGeometry(0.0012, 0.0012, 0.0066), bore, -0.05 + Math.cos(a) * 0.0078, 0.131 + Math.sin(a) * 0.0078, 0.0178, 0, 0, a); }
    // Guard: round ribs between a flared cup and a cap, slits along the top.
    const r = [[0.172, 0.0205], [0.174, 0.0275]]; for (let i = 0; i < 16; i++) { const x = 0.184 + i * 0.0155, k = 0.0288 - i * 0.00022; r.push([x, k - 0.0034], [x + 0.0024, k], [x + 0.0095, k], [x + 0.0122, k - 0.0034]); } r.push([0.434, 0.0222], [0.4355, 0.014]);
    B.turn(r, grey, 0.066, 0, 44, 42); B.turn([[0.166, 0.0205], [0.1665, 0.0268], [0.169, 0.0302], [0.1775, 0.0318], [0.181, 0.0308], [0.181, 0.026]], alu, 0.066, 0, 40); B.turn([[0.43, 0.0232], [0.4315, 0.0252], [0.4375, 0.0252], [0.4395, 0.0236], [0.4395, 0.009]], alu, 0.066, 0, 36); for (let i = 0; i < 8; i++) B.box(0.0095, 0.003, 0.004, bore, 0.2105 + i * 0.0266, 0.0944 - i * 0.0004, 0); for (const s of TWO) B.box(0.248, 0.0016, 0.0022, bore, 0.308, 0.066, s * 0.0262);
    // Barrel, the sight tower on it, a slotted cage at the end.
    B.turn([[0.43, 0.0092], [0.63, 0.0086], [0.6335, 0.0104], [0.6385, 0.0104], [0.64, 0.0092]], blued, 0.066, 0, 28); B.plate([[0.3835, 0.0895], [0.4735, 0.0745], [0.4735, 0.057], [0.4435, 0.057], [0.4435, 0.0745], [0.412, 0.108], [0.4135, 0.121], [0.3975, 0.121], [0.3965, 0.108]], 0.012, blued, 0, 0.0025, [[[0.4115, 0.0925], [0.4305, 0.0825], [0.4155, 0.0985]]]); B.turn([[0.444, 0.0125], [0.4455, 0.0138], [0.4715, 0.0138], [0.473, 0.0125], [0.473, 0.009]], blued, 0.066, 0, 26);
    for (const s of TWO) B.bar([[0.405, 0.117, 0.0055, 0.0055, 0.0015, 3, s * 0.006], [0.405, 0.127, 0.005, 0.005, 0.0015, 3, s * 0.0118], [0.405, 0.1425, 0.0036, 0.0036, 0.0015, 3, s * 0.0145]], blued, { sub: 4, seg: 12 }); B.post([[0.118, 0.0036], [0.1215, 0.0036], [0.122, 0.0015], [0.1325, 0.0013], [0.1325, 0]], steel, 0.405, 0, 0, 14);
    B.turn([[0.64, 0.0108], [0.6415, 0.0125], [0.65, 0.0125]], blued, 0.066, 0, 28); B.put(Q.vented(0.0125, 0.0034, 0.65, 0.686, 6, 1, 0.0135, 0.44, 5, false), blued, 0, 0.066, 0); B.turn([[0.686, 0.0125], [0.689, 0.0115], [0.6915, 0.0098], [0.6915, 0.0062], [0.686, 0.0056]], blued, 0.066, 0, 28); B.turn([[0.645, 0.0045], [0.689, 0.0045]], bore, 0.066, 0, 12); B.swivel(0.4585, 0.049);
    // A straight-walled magazine that only bends at the foot, bare alloy, taped.
    const mag = (k) => [0.1215 + 0.03 * k * k * k + 0.012 * k, -0.006 - 0.2 * k]; B.bar([0, 0.3, 0.6, 0.8, 1].map((k) => [...mag(k), 0.0262, 0.0262, 0.0132, 9]), alu, { sub: 4, seg: 28, cap: 0.1, deg: 40 }); for (const s of TWO) for (const o of [-0.0125, 0.0125]) B.bar([0.14, 0.4, 0.62].map((k) => { const p = mag(k); return [p[0] + o, p[1], 0.0045, 0.0045, 0.0014, 3]; }), alu, { sub: 3, seg: 10 }, s * 0.0132); { const p = mag(1.02); B.box(0.058, 0.0085, 0.0315, alu, p[0], p[1], 0, 0.42); }
    const tape = B.L.cloth('#9c3324'); { const a = mag(0.74), b = mag(0.86); B.bar([[...a, 0.0274, 0.0274, 0.0146, 9], [...b, 0.0274, 0.0274, 0.0146, 9]], tape, { sub: 2, seg: 28, cap: 0.05 }); } B.turn([[0.3395, 0.0288], [0.34, 0.0296], [0.3585, 0.0296], [0.359, 0.0288]], tape, 0.066, 0, 40);
    // Grip with one ridge, trigger, levers.
    const G = Q.body([[0.034, 0.008], [0.021, -0.012], ['q', 0.0175, -0.036, 0.011, -0.05], ['q', 0.014, -0.058, 0.0055, -0.0645], ['q', 0.0, -0.088, -0.006, -0.112], [-0.011, -0.1165], [-0.0525, -0.1225], ['q', -0.0485, -0.075, -0.0435, -0.034], ['q', -0.043, -0.012, -0.0565, 0.008]], 0.0162, 0.017); B.carve(G, 0.0045, 0.019, grey); for (const s of TWO) B.patch(G, [[0.0035, -0.026], [-0.0105, -0.104], [-0.0455, -0.109], [-0.037, -0.03]], s, B.check('#6b7677', '#2f3637'), 0.0006);
    B.trigger(0.028, 0.007, 0.0835, 0.0, 0.0275, alu, steel); B.knob([[0.02, 0.0062], [0.0238, 0.0062], [0.0246, 0.005], [0.0246, 0]], steel, -0.0235, 0.0305, -1, 20); B.bar([[-0.0235, 0.0305, 0.003, 0.003, 0.0014, 3], [-0.0095, 0.0355, 0.0019, 0.0019, 0.0014, 3]], steel, { sub: 3, seg: 10 }, -0.0252); B.knob([[0.02, 0.0066], [0.0242, 0.0066], [0.025, 0.0056], [0.025, 0]], steel, 0.0985, 0.0085, 1, 20); B.plate([[-0.114, 0.0775], [-0.092, 0.0775], [-0.092, 0.087], [-0.11, 0.087]], 0.038, alu, 0, 0.002);
    // The fixed stock: one long wedge, a chequered butt plate, a trap in it.
    const ST = Q.body([[-0.0975, 0.0875], [-0.385, 0.0845], [-0.3945, 0.0795], ['q', -0.3905, 0.02, -0.396, -0.043], [-0.3885, -0.0495], [-0.355, -0.042], ['q', -0.23, 0.012, -0.13, 0.044], [-0.0975, 0.0505]], (x) => 0.0175 + 0.0042 * ss(-0.12, -0.3, x), 0.018); B.carve(ST, 0.006, 0.025, grey); B.plate([[-0.392, 0.0855], ['q', -0.388, 0.02, -0.3935, -0.0505], [-0.4015, -0.052], ['q', -0.396, 0.02, -0.4, 0.0865]], 0.043, rubber, 0, 0.003); for (let i = 0; i < 11; i++) B.box(0.0012, 0.0016, 0.034, bore, -0.4 + Math.pow((i - 5) / 5, 2) * -0.0005, -0.04 + i * 0.0115, 0); B.swivel(-0.345, -0.0385); B.turn([[-0.106, 0.0205], [-0.1045, 0.0218], [-0.0985, 0.0218], [-0.097, 0.0205]], alu, 0.069, 0, 34);
    B.mark('M7  OUD MODEL', 0.062, 0.05, 0.035, -0.0218, -1); B.mark('No 60311', 0.045, 0.05, 0.035, 0.0218, 1);
    return { muzzle: 0.69, sight: 0.13, height: 0.066 };
  };

  // ---------- rifle ----------
  // The hunting rifle: walnut stock, long tapering barrel, turned-down bolt, a scope in rings, a leather sling.
  MAKE.rifle = (B) => {
    const { Q, blued, steel, bore, brass, rubber } = B, wal = B.wood('#8a5434', '#3a1d10'), sc = B.fin('grain', '#45484c', '#2a2c2f', { roughness: 0.42, metalness: 0.5, envMapIntensity: 0.9 });
    B.turn([[0.2, 0], [0.2, 0.0205], [0.225, 0.0205], [0.27, 0.0158], [0.785, 0.0106], [0.7965, 0.0106], [0.8, 0.0092], [0.7995, 0.0066], [0.794, 0.0056], [0.78, 0]], blued, 0.062, 0, 38);
    // Receiver: a round bar, cut open on the right, the bolt lying in it.
    const cutR = (r, x0, x1) => Q.sweep([x0, x1].map((x) => { const o = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, y = 0.064 + Math.sin(a) * r, z = Math.cos(a) * r; o.push([z > 0.004 && y > 0.058 ? 0.058 + (y - 0.058) * 0.02 : y, z > 0.004 && y > 0.058 ? Math.min(z, 0.02) : z]); } return [x, o]; }), 28);
    B.turn([[-0.074, 0.017], [-0.072, 0.0205], [-0.068, 0.0215], [0.036, 0.0215], [0.036, 0.012]], blued, 0.064, 0, 40); B.put(cutR(0.0215, 0.036, 0.128), blued); B.turn([[0.128, 0.012], [0.128, 0.0215], [0.19, 0.0215], [0.195, 0.0232], [0.206, 0.0232], [0.209, 0.0215], [0.209, 0]], blued, 0.064, 0, 40);
    B.turn([[-0.106, 0], [-0.106, 0.0095], [-0.103, 0.0132], [-0.09, 0.0142], [-0.074, 0.0142], [-0.074, 0.0118], [0.13, 0.0118]], steel, 0.064, 0, 30); for (let i = 0; i < 5; i++) { const a = 0.5 + i * 0.28; B.put(new B.THREE.BoxGeometry(0.08, 0.0012, 0.0024), bore, 0.083, 0.064 + Math.sin(a) * 0.0117, Math.cos(a) * 0.0117, -a, 0, 0); }
    // Bolt handle: swept back and down to a chequered knob.
    B.wire([[-0.03, 0.066, 0.012], [-0.032, 0.065, 0.026], [-0.036, 0.058, 0.04], [-0.043, 0.046, 0.054], [-0.0475, 0.041, 0.061]], 0.0052, steel, 24, 12); B.put(new B.THREE.SphereGeometry(0.0122, 26, 18), blued, -0.0495, 0.0385, 0.0655); B.turn([[-0.037, 0.0145], [-0.035, 0.0165], [-0.0235, 0.0165], [-0.022, 0.0145]], steel, 0.064, 0, 30); B.bar([[-0.089, 0.076, 0.0035, 0.0035, 0.0036, 3], [-0.0895, 0.089, 0.0042, 0.0042, 0.0046, 3]], steel, { sub: 4, seg: 14 });
    // The stock, all of a piece from the fore-end tip to the pad.
    const ST = Q.body([[0.536, 0.0485], [0.22, 0.0535], [-0.066, 0.0535], ['q', -0.095, 0.052, -0.118, 0.045], ['q', -0.138, 0.0375, -0.152, 0.044], ['q', -0.178, 0.0705, -0.226, 0.078], [-0.42, 0.0745], [-0.4465, 0.071], ['q', -0.4415, -0.01, -0.4535, -0.0885], [-0.4475, -0.0955], ['q', -0.31, -0.069, -0.182, -0.0385], ['q', -0.122, -0.0245, -0.0935, -0.058], ['q', -0.0815, -0.074, -0.079, -0.1035], [-0.0305, -0.1105], ['q', -0.0265, -0.062, -0.0145, -0.031], ['q', -0.0065, -0.01, 0.0045, -0.0005], [0.12, 0.0], ['q', 0.2, 0.001, 0.29, 0.0175], ['q', 0.42, 0.0225, 0.536, 0.0265]], (x, y) => 0.0262 - 0.0055 * ss(0.12, 0.45, x) - 0.0045 * Math.exp(-Math.pow((x + 0.115) / 0.045, 2)) + 0.003 * ss(-0.22, -0.4, x), 0.028, (v, x, y, z) => { v = Q.join(v, Q.egg(x, y, z, -0.292, 0.051, -0.0165, 0.082, 0.024, 0.021), 0.012); return Math.max(v, -Math.max(Math.hypot(y - 0.063, z) - (x > 0.2 ? 0.0175 : 0.0222), -0.11 - x)); }); B.carve(ST, 0.0066, 0.034, wal);
    for (const s of TWO) { B.patch(ST, [[-0.0245, -0.023], [-0.0385, -0.0935], [-0.072, -0.0875], [-0.0785, -0.031]], s, B.check('#5c3421', '#1a0c06'), 0.0008); B.patch(ST, [[0.262, 0.0255], [0.44, 0.0315], [0.43, 0.0465], [0.274, 0.0465]], s, B.check('#5c3421', '#1a0c06'), 0.0008, 20, 6); }
    B.carve(Q.body([[0.53, 0.049], [0.53, 0.0255], ['q', 0.549, 0.0255, 0.5545, 0.033], ['q', 0.556, 0.045, 0.545, 0.0495]], 0.0208, 0.02, (v, x, y, z) => Math.max(v, -(Math.hypot(y - 0.063, z) - 0.0172))), 0.0046, 0.022, B.wood('#2c1c14', '#120a06')); B.plate([[0.5265, 0.0485], [0.5265, 0.0258], [0.5305, 0.0258], [0.5305, 0.0485]], 0.0418, B.white, 0, 0.0008);
    B.plate([[-0.0335, -0.1065], [-0.0765, -0.1], [-0.0775, -0.104], [-0.0345, -0.111]], 0.037, B.wood('#2c1c14', '#120a06'), 0, 0.0022);
    B.carve(Q.body([[-0.4445, 0.0745], ['q', -0.4395, -0.01, -0.4515, -0.0985], [-0.4685, -0.101], ['q', -0.4595, -0.01, -0.4645, 0.076]], 0.029, 0.014), 0.0054, 0.031, B.fin('grain', '#6d3a26', '#4a2418', { roughness: 0.9, metalness: 0, envMapIntensity: 0.2 })); B.plate([[-0.4415, 0.0745], ['q', -0.4365, -0.01, -0.4485, -0.098], [-0.4512, -0.0984], ['q', -0.4392, -0.01, -0.4442, 0.0746]], 0.0555, B.white, 0, 0.001);
    // Floor plate and guard in one curve of steel.
    B.plate([[0.004, -0.0035], [0.142, 0.0015], [0.145, 0.006], [0.0, 0.006]], 0.027, blued, 0, 0.0016); B.trigger(-0.012, 0.001, 0.0505, -0.0025, 0.0285, blued, steel); B.screw(0.135, 0.0045, 0.0138, steel, 0.003);
    B.swivel(-0.34, -0.07); B.swivel(0.42, 0.024);
    // The scope: bell, tube, saddle with two capped turrets, eyepiece with a rubber cup.
    B.turn([[-0.137, 0.0182], [-0.137, 0.0215], [-0.1345, 0.0238], [-0.128, 0.0238], [-0.1265, 0.0225], [-0.119, 0.0225], [-0.117, 0.0238], [-0.09, 0.0238], [-0.086, 0.0222], [-0.05, 0.0168], [0.04, 0.0165], [0.042, 0.0208], [0.0455, 0.0222], [0.1045, 0.0222], [0.108, 0.0208], [0.11, 0.0165], [0.2, 0.0165], [0.238, 0.0262], [0.244, 0.0272], [0.294, 0.0272], [0.296, 0.0282], [0.3015, 0.0282], [0.303, 0.0272], [0.303, 0.0242], [0.292, 0.0236]], sc, 0.14, 0, 44);
    B.put(new B.THREE.CircleGeometry(0.0238, 34), B.L.glass(0x2a4a58), 0.2945, 0.14, 0, 0, Math.PI / 2, 0); B.put(new B.THREE.CircleGeometry(0.0184, 30), B.L.glass(0x16262c), -0.1355, 0.14, 0, 0, -Math.PI / 2, 0); B.turn([[0.2955, 0.0283], [0.2965, 0.0287], [0.2995, 0.0287], [0.3005, 0.0283]], steel, 0.14, 0, 44); B.turn([[-0.143, 0.0205], [-0.143, 0.0232], [-0.141, 0.0246], [-0.13, 0.0246], [-0.13, 0.0238]], rubber, 0.14, 0, 36);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; B.put(new B.THREE.BoxGeometry(0.022, 0.0016, 0.0014), rubber, -0.1035, 0.14 + Math.cos(a) * 0.0238, Math.sin(a) * 0.0238, -a + Math.PI / 2, 0, 0); }
    const cap = [[0.017, 0.0128], [0.0245, 0.0128], [0.025, 0.0142], [0.0385, 0.0142], [0.0395, 0.0132], [0.0395, 0]]; B.post(cap.map(([y, r]) => [y + 0.14, r]), sc, 0.075, 0, 0, 28); B.knob(cap, sc, 0.075, 0.14, 1, 28); for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; B.put(new B.THREE.BoxGeometry(0.0013, 0.0115, 0.0013), bore, 0.075 + Math.cos(a) * 0.0142, 0.1718, Math.sin(a) * 0.0142, 0, -a, 0); B.put(new B.THREE.BoxGeometry(0.0013, 0.0013, 0.0115), bore, 0.075 + Math.cos(a) * 0.0142, 0.14 + Math.sin(a) * 0.0142, 0.0318, 0, 0, a); } B.box(0.0014, 0.0045, 0.0012, B.white, 0.075, 0.1615, 0.0128);
    for (const x of [0.0, 0.15]) { B.turn([[x - 0.0095, 0.0165], [x - 0.0085, 0.0205], [x + 0.0085, 0.0205], [x + 0.0095, 0.0165]], sc, 0.14, 0, 36); B.plate([[x - 0.0095, 0.0815], [x + 0.0095, 0.0815], [x + 0.008, 0.124], [x - 0.008, 0.124]], 0.017, sc, 0, 0.0028); for (const s of TWO) { B.box(0.0165, 0.0095, 0.0075, sc, x, 0.14, s * 0.0215); B.post([[0.1435, 0.0026], [0.147, 0.0026], [0.1475, 0.0018], [0.1475, 0]], steel, x, 0, s * 0.0218, 14); } B.screw(x, 0.096, 0.0086, steel, 0.0034); }
    B.run(-0.04, 0.19, Q.sec(0.08, 0.0885, 0.0082, 0.002, 0.0005), sc, 0.0008); B.mark('4 x 32', 0.026, -0.021, 0.14, 0.0168, 1); B.mark('KAL .308', 0.052, 0.166, 0.066, 0.0216, 1); B.mark('No 1187', 0.048, 0.166, 0.066, -0.0216, -1);
    // The sling: a flat strap, darker where it is folded back and buckled.
    const hide = B.L.leather('#6a4427'); B.strap([[-0.34, -0.0965], [-0.285, -0.132], [-0.14, -0.166], [0.03, -0.168], [0.2, -0.128], [0.34, -0.064], [0.42, -0.0025]], 0.0112, 0.0016, hide); B.strap([[-0.34, -0.0965], [-0.296, -0.1225], [-0.245, -0.1395]].map(([x, y]) => [x, y + 0.0034]), 0.0112, 0.0014, hide); B.put(new B.THREE.TorusGeometry(0.0125, 0.0017, 6, 4), brass, -0.247, -0.1405, 0, Math.PI / 2 - 0.25, 0, Math.PI / 4); for (const k of [0.33, 0.37, 0.41]) B.put(new B.THREE.CylinderGeometry(0.0016, 0.0016, 0.0046, 10), bore, lerp(0.2, 0.34, k), lerp(-0.128, -0.064, k) - 0.001, 0, 0, 0, 0.42);
    return { muzzle: 0.8, sight: 0.14, height: 0.062 };
  };

  // The other: an expedition rifle. Blackened stock nearly to the muzzle under brass bands, and a long thin telescope
  // of lacquered brass on tall mounts.
  MAKE.rifle1 = (B) => {
    const { Q, blued, steel, bore, brass } = B, ebon = B.wood('#4a3a30', '#1c1410', 0.4), old = B.fin('polish', '#b98d44', '#74531f', { roughness: 0.34, metalness: 0.8, envMapIntensity: 0.9 });
    B.turn([[0.2, 0], [0.2, 0.0195], [0.23, 0.0195], [0.26, 0.015], [0.785, 0.0112], [0.7975, 0.0112], [0.8, 0.0098], [0.7995, 0.0066], [0.794, 0.0056], [0.78, 0]], blued, 0.062, 0, 36);
    B.turn([[-0.072, 0.017], [-0.07, 0.0208], [0.036, 0.0208], [0.036, 0.012]], blued, 0.064, 0, 38); B.turn([[0.128, 0.012], [0.128, 0.0208], [0.204, 0.0208], [0.206, 0.019], [0.206, 0]], blued, 0.064, 0, 38); B.run(0.036, 0.128, Q.sec(0.045, 0.058, 0.0205, 0.001, 0.006), blued, 0);
    B.turn([[-0.11, 0], [-0.11, 0.008], [-0.108, 0.0125], [-0.1, 0.0135], [-0.074, 0.0135], [-0.074, 0.0115], [0.13, 0.0115]], steel, 0.064, 0, 28); B.wire([[-0.03, 0.066, 0.01], [-0.03, 0.065, 0.03], [-0.031, 0.06, 0.046], [-0.034, 0.049, 0.058], [-0.036, 0.042, 0.064]], 0.0048, steel, 22, 12); B.put(new B.THREE.SphereGeometry(0.0118, 24, 16), steel, -0.0375, 0.0365, 0.0685);
    // Stock: straight along the top, deep in the belly, carried on under the barrel.
    const ST = Q.body([[0.715, 0.0545], [0.22, 0.0545], [-0.066, 0.0525], ['q', -0.1, 0.05, -0.135, 0.044], ['q', -0.16, 0.043, -0.19, 0.0505], [-0.43, 0.0445], [-0.449, 0.0415], ['q', -0.4435, -0.02, -0.453, -0.0905], [-0.447, -0.0965], ['q', -0.31, -0.069, -0.182, -0.0385], ['q', -0.122, -0.0245, -0.0915, -0.056], ['q', -0.082, -0.077, -0.0775, -0.1], ['q', -0.054, -0.1175, -0.031, -0.106], ['q', -0.0265, -0.062, -0.0145, -0.031], ['q', -0.0065, -0.01, 0.0045, 0.0], [0.13, 0.002], ['q', 0.2, 0.008, 0.29, 0.0195], [0.715, 0.0315]], (x) => 0.0248 - 0.0068 * ss(0.12, 0.6, x) - 0.0035 * Math.exp(-Math.pow((x + 0.12) / 0.05, 2)) + 0.003 * ss(-0.22, -0.4, x), 0.026, (v, x, y, z) => Math.max(v, -Math.max(Math.hypot(y - 0.063, z) - (x > 0.2 ? 0.0158 : 0.0215), -0.115 - x))); B.carve(ST, 0.0072, 0.031, ebon);
    for (const s of TWO) { B.plate([[-0.27, -0.012], ['q', -0.268, 0.006, -0.25, 0.008], ['q', -0.232, 0.006, -0.23, -0.012], ['q', -0.232, -0.03, -0.25, -0.032], ['q', -0.268, -0.03, -0.27, -0.012]], 0.004, old, s * 0.0262, 0.0014); B.screw(-0.25, 0.0025, s * 0.0282, brass, 0.0026); B.screw(-0.25, -0.0265, s * 0.0282, brass, 0.0026); for (let i = 0; i < 2; i++) B.plate([[0.31 + i * 0.05, 0.032], [0.35 + i * 0.05, 0.0335], [0.35 + i * 0.05, 0.0385], [0.31 + i * 0.05, 0.037]], 0.001, bore, s * 0.0229, 0); }
    B.mark('XII', 0.03, -0.25, -0.012, 0.0283, 1, '#3a2a10', 0.8);
    // Bands, a nose cap with its lug, a ladder of nothing but brass and time.
    for (const [x, y0, w] of [[0.24, 0.0125, 0.0232], [0.47, 0.023, 0.0205], [0.7, 0.029, 0.0192]]) { const y1 = 0.079; B.put(Q.sweep([[x - 0.0075, Q.sec(y0 + 0.001, y1 - 0.001, w - 0.001, 0.0165, 0.01, 6)], [x - 0.006, Q.sec(y0, y1, w, 0.017, 0.0105, 6)], [x + 0.006, Q.sec(y0, y1, w, 0.017, 0.0105, 6)], [x + 0.0075, Q.sec(y0 + 0.001, y1 - 0.001, w - 0.001, 0.0165, 0.01, 6)]], 34), old); B.screw(x, 0.045, w, brass, 0.003); }
    B.carve(Q.body([[0.706, 0.057], [0.706, 0.029], ['q', 0.728, 0.028, 0.734, 0.037], ['q', 0.737, 0.05, 0.728, 0.057]], 0.0186, 0.018, (v, x, y, z) => Math.max(v, -(Math.hypot(y - 0.063, z) - 0.0128))), 0.0044, 0.02, old); B.turn([[0.715, 0], [0.715, 0.0032], [0.772, 0.0032], [0.7735, 0.0044], [0.7765, 0.0044], [0.778, 0.003], [0.778, 0]], steel, 0.0395, 0, 16); B.swivel(0.47, 0.0225, old); B.swivel(-0.34, -0.0705, old);
    B.plate([[-0.4445, 0.044], ['q', -0.439, -0.02, -0.4488, -0.0975], [-0.4585, -0.0995], ['q', -0.4485, -0.02, -0.4555, 0.0455]], 0.0555, old, 0, 0.0028); for (const y of [0.026, -0.076]) B.put(new B.THREE.SphereGeometry(0.0042, 14, 8), brass, -0.4545 + (y < 0 ? -0.001 : 0.0005), y, 0).scale.x = 0.4;
    B.plate([[0.0, -0.0025], [0.142, 0.0025], [0.145, 0.0075], [0.0, 0.0075]], 0.024, old, 0, 0.0016); B.trigger(-0.012, 0.0015, 0.0505, -0.0015, 0.0285, old, steel);
    // The telescope: one long slim tube, a slide at the eye end, blued mounts with thumbscrews.
    B.turn([[-0.143, 0.0125], [-0.143, 0.0165], [-0.141, 0.0182], [-0.134, 0.0182], [-0.132, 0.0165], [-0.125, 0.0165], [-0.124, 0.0138], [-0.062, 0.0138], [-0.061, 0.0158], [-0.053, 0.0158], [-0.052, 0.0148], [0.33, 0.0148], [0.331, 0.0162], [0.337, 0.0162], [0.338, 0.0156], [0.386, 0.0166], [0.388, 0.0182], [0.3955, 0.0182], [0.397, 0.0168], [0.397, 0.0148], [0.39, 0.0142]], old, 0.14, 0, 38); B.put(new B.THREE.CircleGeometry(0.0144, 28), B.L.glass(0x38545e), 0.392, 0.14, 0, 0, Math.PI / 2, 0); B.put(new B.THREE.CircleGeometry(0.0127, 26), B.L.glass(0x16262c), -0.1415, 0.14, 0, 0, -Math.PI / 2, 0);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; B.put(new B.THREE.BoxGeometry(0.0062, 0.0013, 0.0011), bore, -0.1375, 0.14 + Math.cos(a) * 0.0182, Math.sin(a) * 0.0182, -a + Math.PI / 2, 0, 0); } for (const x of [-0.02, 0.0, 0.02, 0.215, 0.235]) B.ring(0.0149, 0.0005, bore, x + 0.05, 0.14);
    for (const x of [-0.015, 0.255]) { B.turn([[x - 0.0075, 0.0148], [x - 0.0065, 0.0185], [x + 0.0065, 0.0185], [x + 0.0075, 0.0148]], blued, 0.14, 0, 34); B.plate(x > 0.1 ? [[x - 0.012, 0.074], [x + 0.012, 0.074], [x + 0.0045, 0.105], [x + 0.006, 0.126], [x - 0.006, 0.126], [x - 0.0045, 0.105]] : [[x - 0.012, 0.082], [x + 0.012, 0.082], [x + 0.0045, 0.105], [x + 0.006, 0.126], [x - 0.006, 0.126], [x - 0.0045, 0.105]], 0.013, blued, 0, 0.0022); B.knob([[0.0165, 0.003], [0.0235, 0.003], [0.024, 0.0068], [0.03, 0.0068], [0.031, 0.0058], [0.031, 0]], brass, x, 0.14, -1, 22); B.post([[0.156, 0.003], [0.1635, 0.003], [0.164, 0.0062], [0.17, 0.0062], [0.171, 0.0052], [0.171, 0]], brass, x, 0, 0, 22); }
    B.put(Q.sweep([[-0.03, Q.sec(0.0795, 0.0865, 0.0075, 0.002, 0.0005)], [0.0, Q.sec(0.0795, 0.0865, 0.0075, 0.002, 0.0005)]], 30), blued);
    B.mark('EXPEDITIE', 0.056, 0.166, 0.066, 0.0209, 1); B.mark('1887', 0.036, 0.166, 0.066, -0.0209, -1);
    // Its strap is grey webbing, wound once about the fore-end.
    const web = B.L.cloth('#8a8468'); B.strap([[-0.34, -0.097], [-0.26, -0.134], [-0.1, -0.158], [0.1, -0.152], [0.28, -0.108], [0.4, -0.05], [0.47, -0.004]], 0.0108, 0.0013, web); B.put(new B.THREE.TorusGeometry(0.0125, 0.0017, 6, 4), old, 0.1, -0.152, 0, Math.PI / 2 + 0.1, 0, Math.PI / 4);
    return { muzzle: 0.8, sight: 0.14, height: 0.062 };
  };

  // ---------- launcher ----------
  // The recoilless tube: chipped olive, a flared venturi, clamps, leaf sights, a tan-nosed round, webbing.
  MAKE.launcher = (B) => {
    const { Q, steel, bore, brass, rubber, poly, black } = B, olive = B.L.paint('#5d6840', '#3a3a34', 0.68), dark = B.dull, y = 0.07;
    // Tube: a rolled lip in front, two pressed beads, the inside to be seen behind the round.
    B.turn([[-0.275, 0.086], [-0.2, 0.086], [-0.196, 0.0885], [-0.188, 0.0885], [-0.184, 0.086], [0.23, 0.086], [0.234, 0.0885], [0.242, 0.0885], [0.246, 0.086], [0.44, 0.086]], olive, y, 0, 60); B.turn([[0.436, 0.086], [0.439, 0.0915], [0.443, 0.0935], [0.466, 0.0935], [0.471, 0.091], [0.472, 0.0865], [0.468, 0.0805], [0.4, 0.0795], [0.4, 0]], dark, y, 0, 60);
    // Venturi: hollow, the throat narrow, vanes standing in it, a bead round the edge.
    B.turn([[-0.28, 0], [-0.28, 0.05], [-0.292, 0.05], [-0.31, 0.064], [-0.36, 0.092], [-0.402, 0.1035], [-0.4065, 0.1065], [-0.4055, 0.1105], [-0.4, 0.111], [-0.394, 0.1085], [-0.36, 0.1005], [-0.31, 0.0905], [-0.29, 0.0885], [-0.284, 0.092], [-0.27, 0.092], [-0.264, 0.0905], [-0.262, 0.086]], dark, y, 0, 60); B.put(new B.THREE.CircleGeometry(0.0505, 36), bore, -0.289, y, 0, 0, -Math.PI / 2, 0);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26, m = B.put(Q.plate([[-0.392, 0.0], [-0.3, 0.0], [-0.3, 0.052], [-0.392, 0.092]], 0.0036, 0.001), black, 0, y, 0); m.rotation.x = a; } B.turn([[-0.398, 0], [-0.396, 0.009], [-0.385, 0.014], [-0.3, 0.014]], black, y, 0, 26);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, m = B.put(Q.plate([[-0.3, 0.0885], [-0.392, 0.1075], [-0.392, 0.1115], [-0.36, 0.1085], [-0.3, 0.0945]], 0.0046, 0.0012), dark, 0, y, 0); m.rotation.x = a; }
    // The round: an olive body in the mouth, fins behind the shoulder, a tan nose, a brass fuse.
    B.turn([[0.41, 0], [0.41, 0.074], [0.474, 0.0745], [0.478, 0.0705], [0.486, 0.0705], [0.49, 0.0745], [0.526, 0.0755], [0.5345, 0.0745]], olive, y, 0, 54); B.turn([[0.5345, 0.0745], [0.537, 0.0725], [0.55, 0.0705], [0.571, 0.0605], [0.59, 0.044], [0.6015, 0.027], [0.605, 0.0165]], B.L.paint('#b7a273', '#4a453a', 0.62), y, 0, 54); B.turn([[0.6035, 0.0172], [0.6065, 0.0172], [0.608, 0.0135], [0.6135, 0.0125], [0.6145, 0.0072], [0.622, 0.0062], [0.6245, 0.0042], [0.6245, 0]], brass, y, 0, 30);
    B.turn([[0.5355, 0.0748], [0.536, 0.0754], [0.5385, 0.0732]], B.L.paint('#b8952e', '#4a453a', 0.6), y, 0, 54); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; B.put(new B.THREE.BoxGeometry(0.0062, 0.0036, 0.0062), steel, 0.482, y + Math.cos(a) * 0.0725, Math.sin(a) * 0.0725, a, 0, 0); }
    B.turn([[0.366, 0.0862], [0.3664, 0.0868], [0.3856, 0.0868], [0.386, 0.0862]], B.L.paint('#c79f33', '#4a453a', 0.62), y, 0, 60);
    // Clamps with ears and real bolts.
    for (const x of [-0.135, 0.2]) { B.turn([[x - 0.012, 0.0862], [x - 0.011, 0.0895], [x + 0.011, 0.0895], [x + 0.012, 0.0862]], dark, y, 0, 60); for (const s of TWO) { const a = s * 2.5; const m = B.put(Q.plate([[x - 0.0105, 0.086], [x + 0.0105, 0.086], [x + 0.0085, 0.1015], [x - 0.0085, 0.1015]], 0.0072, 0.0014), dark, 0, y, 0); m.rotation.x = a; B.hexbolt(x, y + Math.cos(a) * 0.095 - Math.sin(a) * -0.0035 * s, Math.sin(a) * 0.095 + Math.cos(a) * 0.0035 * s, 0.0052, 0.0036, steel, 0, -Math.sin(a) * s, Math.cos(a) * s); } }
    // Words.
    for (const s of TWO) { B.mark('HEAT 84 MM', 0.2, 0.045, y, s * 0.0864, s, '#e2d09a'); B.mark('BACK BLAST', 0.115, -0.212, y, s * 0.0864, s, '#c8482f'); B.mark('LOT 7-44', 0.075, 0.305, y - 0.022, s * 0.0838, s, '#e2d09a'); }
    // Grip and trigger on a cast bracket, a ribbed fore-grip, a rest for the shoulder.
    B.plate([[-0.062, -0.006], [0.072, -0.006], [0.066, -0.0225], [-0.052, -0.0235]], 0.036, dark, 0, 0.0035); for (const s of TWO) for (const x of [-0.044, 0.056]) B.hexbolt(x, -0.0145, s * 0.0178, 0.0045, 0.003, steel, 0, 0, s);
    const G = Q.body([[0.034, -0.018], [0.0235, -0.034], ['q', 0.022, -0.05, 0.0135, -0.06], ['q', 0.022, -0.073, 0.0105, -0.0845], ['q', 0.018, -0.098, 0.0065, -0.109], ['q', 0.0095, -0.124, 0.002, -0.133], [-0.003, -0.1375], [-0.044, -0.1435], ['q', -0.0415, -0.09, -0.0395, -0.05], [-0.047, -0.018]], 0.0208, 0.02); B.carve(G, 0.0048, 0.024, poly); for (const s of TWO) B.patch(G, [[0.0085, -0.042], [-0.004, -0.127], [-0.039, -0.132], [-0.034, -0.048]], s, B.check('#3e3c38', '#121211'), 0.0006);
    B.trigger(0.027, -0.021, 0.0785, -0.02, 0.0285, dark, steel);
    B.plate([[0.212, -0.004], [0.268, -0.004], [0.262, -0.022], [0.218, -0.022]], 0.036, dark, 0, 0.003); const gr = [[-0.018, 0], [-0.018, 0.0165], [-0.021, 0.0195]]; for (let i = 0; i < 8; i++) { const q = -0.025 - i * 0.0118; gr.push([q, 0.0212], [q - 0.0066, 0.0212], [q - 0.0082, 0.0188], [q - 0.0106, 0.0188]); } gr.push([-0.121, 0.0208], [-0.1275, 0.0192], [-0.1295, 0.0145], [-0.1295, 0]); B.post(gr.reverse(), poly, 0.24, 0, 0, 34);
    const SH = Q.body([[-0.25, -0.004], [-0.066, -0.004], ['q', -0.07, -0.028, -0.092, -0.034], ['q', -0.156, -0.022, -0.222, -0.036], ['q', -0.246, -0.034, -0.25, -0.004]], 0.037, 0.018); B.carve(SH, 0.0058, 0.041, rubber); B.plate([[-0.25, 0.004], [-0.066, 0.004], [-0.066, -0.0085], [-0.25, -0.0085]], 0.07, dark, 0, 0.003);
    // Sights: a ring in a folding frame and a stepped post, on the same line as ever.
    for (const [x, back] of [[0.0, 1], [0.3, 0]]) {
      B.plate([[x - 0.022, 0.15], [x + 0.022, 0.15], [x + 0.016, 0.1665], [x - 0.016, 0.1665]], 0.034, dark, 0, 0.003); B.knob([[0.0, 0.0034], [0.0195, 0.0034], [0.0205, 0.0055], [0.0245, 0.0055], [0.0252, 0.0045], [0.0252, 0]], steel, x, 0.169, 1, 18); B.knob([[0, 0.0034], [0.0188, 0.0034], [0.0195, 0.0024], [0.0195, 0]], steel, x, 0.169, -1, 16);
      for (const s of TWO) B.plate([[x - 0.0055, 0.163], [x + 0.0055, 0.163], [x + 0.004, 0.2195], [x - 0.004, 0.2195]], 0.0034, dark, s * 0.0138, 0.001);
      if (back) { B.put(Q.turn([[-0.0024, 0.0052], [-0.0024, 0.0092], [-0.0012, 0.0104], [0.0012, 0.0104], [0.0024, 0.0092], [0.0024, 0.0052], [-0.0024, 0.0052]], 28), steel, x, 0.205, 0); for (const s of TWO) B.box(0.0036, 0.0036, 0.0048, dark, x, 0.205, s * 0.0118); B.box(0.0072, 0.0036, 0.0305, dark, x, 0.2205, 0); }
      else { B.plate([[x - 0.0022, 0.164], [x + 0.0022, 0.164], [x + 0.0013, 0.205], [x - 0.0013, 0.205]], 0.0032, steel, 0, 0.0005); for (const yy of [0.178, 0.19]) B.box(0.0034, 0.0022, 0.0135, steel, x, yy, 0); }
    }
    // A carrying handle on the left and a webbing sling on two rings.
    B.wire([[0.03, 0.118, -0.077], [0.03, 0.125, -0.098], [0.045, 0.128, -0.111], [0.09, 0.129, -0.114], [0.135, 0.128, -0.111], [0.15, 0.125, -0.098], [0.15, 0.118, -0.077]], 0.0046, steel, 50, 12); B.put(Q.turn([[0.058, 0.0062], [0.06, 0.0092], [0.12, 0.0092], [0.122, 0.0062]], 22), rubber, 0, 0.129, -0.1135);
    for (const x of [-0.262, 0.4]) B.put(new B.THREE.TorusGeometry(0.0125, 0.0024, 8, 22), steel, x, x < 0 ? -0.0325 : -0.031, 0); B.strap([[-0.262, -0.044], [-0.2, -0.105], [-0.08, -0.168], [0.08, -0.186], [0.24, -0.158], [0.35, -0.1], [0.4, -0.043]], 0.0155, 0.0016, B.L.cloth('#7a7650')); B.box(0.026, 0.0052, 0.036, black, 0.08, -0.186, 0);
    return { muzzle: 0.6, sight: 0.205, height: 0.07 };
  };

  // The other: a bazooka of a thing. A slim grey pipe bound with wire, wooden grips, a cone to keep the flash off your
  // face and a fat red-nosed rocket that will not fit inside.
  MAKE.launcher1 = (B) => {
    const { Q, steel, bore, brass, rubber } = B, grey = B.L.paint('#8b8f86', '#4a4c48', 0.66), dark = B.black, beech = B.wood('#b4803f', '#6d431c'), red = B.L.paint('#a53a26', '#4a453a', 0.55), y = 0.07;
    B.turn([[-0.392, 0.0508], [-0.392, 0.0565], [-0.388, 0.0595], [-0.382, 0.0595], [-0.379, 0.056], [-0.05, 0.056], [-0.048, 0.0595], [-0.026, 0.0595], [-0.024, 0.056], [0.398, 0.056]], grey, y, 0, 52); B.turn([[-0.2, 0], [-0.2, 0.0508], [-0.392, 0.0508]], bore, y, 0, 40);
    // Wire wound over the back half, tied off under two bands.
    B.turn([[-0.342, 0.0562], [-0.14, 0.0562]], B.brass, y, 0, 44); const w = []; for (let i = 0; i <= 34 * 12; i++) { const a = (i / 12) * TAU, x = -0.34 + (i / (34 * 12)) * 0.198; w.push([x, y + Math.cos(a) * 0.0578, Math.sin(a) * 0.0578]); } B.put(new B.THREE.TubeGeometry(new B.THREE.CatmullRomCurve3(w.map((p) => new B.THREE.Vector3(...p))), 34 * 16, 0.0026, 5), steel); for (const x of [-0.346, -0.136]) B.turn([[x - 0.007, 0.0562], [x - 0.006, 0.0622], [x + 0.006, 0.0622], [x + 0.007, 0.0562]], dark, y, 0, 48);
    // A wire cage at the back against burrs.
    B.put(new B.THREE.TorusGeometry(0.0615, 0.0026, 8, 44), steel, -0.4185, y, 0, 0, Math.PI / 2, 0); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; B.wire([[-0.37, y + Math.cos(a) * 0.0585, Math.sin(a) * 0.0585], [-0.395, y + Math.cos(a) * 0.063, Math.sin(a) * 0.063], [-0.4185, y + Math.cos(a) * 0.0615, Math.sin(a) * 0.0615]], 0.0021, steel, 8, 7); }
    // Flash cone and the rocket sitting in it.
    B.turn([[0.392, 0.056], [0.394, 0.0605], [0.404, 0.0605], [0.41, 0.0575], [0.44, 0.0685], [0.47, 0.088], [0.474, 0.0925], [0.4785, 0.0935], [0.4795, 0.0905], [0.474, 0.0862], [0.44, 0.0655], [0.41, 0.0545]], dark, y, 0, 52);
    B.turn([[0.4, 0], [0.4, 0.034], [0.448, 0.036], [0.462, 0.0605], [0.4665, 0.0665], [0.5, 0.0705], [0.503, 0.0722], [0.512, 0.0722], [0.515, 0.0705]], grey, y, 0, 50); B.turn([[0.515, 0.0705], [0.535, 0.0675], [0.562, 0.0525], [0.586, 0.0335], [0.6, 0.0205], [0.603, 0.0155]], red, y, 0, 50); B.turn([[0.602, 0.016], [0.606, 0.0155], [0.6085, 0.0105], [0.6185, 0.0085], [0.623, 0.0055], [0.6235, 0]], brass, y, 0, 26); B.turn([[0.4945, 0.0701], [0.495, 0.0712], [0.4995, 0.0716], [0.5, 0.0705]], B.L.paint('#d9cfae', '#4a453a', 0.6), y, 0, 50);
    // Wood: a trigger grip, a fore-grip, and a crutch for the shoulder.
    B.plate([[-0.06, 0.014], [0.07, 0.014], [0.064, -0.0125], [0.05, -0.02], [-0.044, -0.02], [-0.054, -0.0125]], 0.03, dark, 0, 0.003); const G = Q.body([[0.03, -0.016], [0.022, -0.034], ['q', 0.0165, -0.08, 0.008, -0.126], [0.0, -0.1375], ['q', -0.022, -0.146, -0.0415, -0.1405], ['q', -0.0425, -0.09, -0.0385, -0.05], [-0.046, -0.016]], (x, yy) => 0.0205 + 0.003 * ss(-0.06, -0.13, yy), 0.024); B.carve(G, 0.005, 0.026, beech); for (const s of TWO) { B.screw(-0.008, -0.052, s * 0.0205, brass, 0.0045); B.screw(-0.0175, -0.115, s * 0.0222, brass, 0.0045); for (const x of [-0.042, 0.054]) B.hexbolt(x, -0.003, s * 0.0148, 0.0044, 0.003, steel, 0, 0, s); }
    B.trigger(0.026, -0.018, 0.078, -0.017, 0.0285, dark, steel);
    B.turn([[0.222, 0.0562], [0.2225, 0.0598], [0.2575, 0.0598], [0.258, 0.0562]], dark, y, 0, 48); B.plate([[0.222, 0.018], [0.258, 0.018], [0.254, -0.022], [0.226, -0.022]], 0.026, dark, 0, 0.003); B.post([[-0.1335, 0], [-0.1335, 0.013], [-0.131, 0.0195], [-0.124, 0.0225], [-0.11, 0.0218], [-0.075, 0.0178], [-0.045, 0.0192], [-0.028, 0.0212], [-0.022, 0.0205], [-0.02, 0.017]], beech, 0.24, 0, 0, 32);
    const SH = Q.body([[-0.262, 0.018], [-0.098, 0.018], [-0.098, -0.002], ['q', -0.106, -0.05, -0.134, -0.0545], ['q', -0.15, -0.054, -0.154, -0.04], ['q', -0.164, -0.0195, -0.196, -0.0195], ['q', -0.226, -0.0195, -0.234, -0.043], ['q', -0.24, -0.0565, -0.254, -0.0545], ['q', -0.268, -0.05, -0.262, 0.018]], 0.0185, 0.014); B.carve(SH, 0.0056, 0.022, beech); for (const x of [-0.245, -0.115]) { B.turn([[x - 0.007, 0.062], [x - 0.006, 0.0655], [x + 0.006, 0.0655], [x + 0.007, 0.062]], dark, y, 0, 46); B.screw(x, -0.004, 0.0186, brass, 0.0042); B.screw(x, -0.004, -0.0186, brass, 0.0042); }
    // Sights on tall wire frames, on the same line as the other launcher's.
    for (const [x, back] of [[0.0, 1], [0.3, 0]]) { B.turn([[x - 0.013, 0.0562], [x - 0.0125, 0.0592], [x + 0.0125, 0.0592], [x + 0.013, 0.0562]], dark, y, 0, 46); B.plate([[x - 0.011, 0.126], [x + 0.011, 0.126], [x + 0.008, 0.139], [x - 0.008, 0.139]], 0.03, dark, 0, 0.0025); B.wire([[x, 0.135, -0.0125], [x, 0.165, -0.0135], [x, 0.21, -0.0145], [x, 0.221, -0.0105], [x, 0.2235, 0], [x, 0.221, 0.0105], [x, 0.21, 0.0145], [x, 0.165, 0.0135], [x, 0.135, 0.0125]], 0.0022, steel, 60, 8); if (back) { B.put(Q.turn([[-0.002, 0.0052], [-0.002, 0.0088], [0.002, 0.0088], [0.002, 0.0052], [-0.002, 0.0052]], 26), steel, x, 0.205, 0); for (const s of TWO) B.box(0.0028, 0.0028, 0.006, steel, x, 0.205, s * 0.0115); } else { B.plate([[x - 0.002, 0.135], [x + 0.002, 0.135], [x + 0.0012, 0.205], [x - 0.0012, 0.205]], 0.003, steel, 0, 0.0004); for (const yy of [0.17, 0.182, 0.194]) B.box(0.0026, 0.0018, 0.012, steel, x, yy, 0); } }
    // Firing wire from the grip to the back, a battery box, a strap of old rope.
    B.wire([[-0.05, -0.006, 0.013], [-0.075, 0.0, 0.03], [-0.1, 0.02, 0.05], [-0.118, 0.036, 0.0565], [-0.17, 0.046, 0.061], [-0.25, 0.05, 0.0625], [-0.34, 0.054, 0.0605], [-0.375, 0.06, 0.0585]], 0.0026, red, 60, 8); B.run(0.075, 0.135, Q.sec(0.02, 0.05, 0.011, 0.003, 0.003), dark, 0.002).position.z = 0.0545; B.mark('6 V', 0.034, 0.105, 0.035, 0.0656, 1, '#e2d09a');
    for (const s of TWO) { B.mark('RAKET 60', 0.15, 0.13, y + 0.012, s * 0.0562, s, '#2c2f2c', 0.8); }
    const rope = B.L.cloth('#a08a5c'), R = []; for (const p of [0, 2.1, 4.2]) { const P = []; for (let i = 0; i <= 90; i++) { const t = i / 90, x = lerp(-0.285, 0.205, t), yy = lerp(0.008, 0.012, t) - 0.165 * Math.sin(Math.PI * t) * (0.94 + 0.1 * t), a = t * 105 + p; P.push([x, yy + Math.cos(a) * 0.0027, Math.sin(a) * 0.0027]); } R.push(B.put(new B.THREE.TubeGeometry(new B.THREE.CatmullRomCurve3(P.map((q) => new B.THREE.Vector3(...q))), 220, 0.0033, 5), rope)); } R.forEach((m) => { m.geometry.userData.loose = true; });
    return { muzzle: 0.6, sight: 0.205, height: 0.07 };
  };
  function build(kit, type, v) {
    const key = type + (v || ''), B = bench(kit, key), u = (MAKE[key] || MAKE[type])(B);
    RH.models.finish(kit, B.g);
    Object.assign(B.g.userData, u);
    return B.g;
  }

  // The guns that come in two makes. GUN_ODDS: how often the second one lies there.
  RH.guns = { build, tools, bench, MAKE };
})(globalThis.RH = globalThis.RH || {});
