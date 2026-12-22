// Things every yard has a heap of, built once properly and used on all the maps: nailed-up crates, oil drums,
// spoked and flanged wheels, heaps of coal, bolts, valves, gauges, pipes with flanges. All made of real parts
// (boards with gaps, lathed shells, rims and spokes) rather than one box with a picture on it.
//   const S = RH.stock(kit);  S.crate(B, w, h, d, opt) ...  B is an RH.makeBatch; pieces go in its current frame.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const KITS = new WeakMap();

  function stock(kit) {
    let S = KITS.get(kit);
    if (S) return S;
    const { THREE, box, flat } = kit;
    const cache = new Map();
    const get = (key, make) => { let g = cache.get(key); if (!g) cache.set(key, (g = make())); return g; };
    const V2 = (x, y) => new THREE.Vector2(x, y);

    // Corners of a turned profile get a point just either side, so faces stay flat up to a soft edge instead of
    // the whole part shading like a pebble. (plain: leave them out, for parts used by the hundred.)
    const crease = (pts) => {
      const out = [pts[0]];
      for (let i = 1; i < pts.length - 1; i++) {
        const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
        const sharp = lu > 1e-6 && lv > 1e-6 && (ux * vx + uy * vy) / (lu * lv) < 0.8, e = 0.0025;
        if (sharp && lu > e * 3) out.push([b[0] - (ux / lu) * e, b[1] - (uy / lu) * e]);
        out.push(b);
        if (sharp && lv > e * 3) out.push([b[0] + (vx / lv) * e, b[1] + (vy / lv) * e]);
      }
      out.push(pts[pts.length - 1]);
      return out;
    };
    // Lathe with UVs in metres / tile. pts: [radius, height] from the bottom up.
    const turn = (raw, seg, tile, plain) => get('turn' + raw.join() + ':' + seg + ':' + tile + ':' + (plain ? 1 : 0), () => {
      const pts = plain ? raw : crease(raw);
      const g = new THREE.LatheGeometry(pts.map((p) => V2(p[0], p[1])), seg || 20);
      if (tile) {
        const uv = g.attributes.uv, rm = Math.max(...pts.map((p) => p[0])), run = [0];
        for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * TAU * rm) / tile, run[i % pts.length] / tile);
      }
      return g;
    });

    // A length of timber along x, the grain running with it, cut from its own piece of the texture.
    const board = (len, h, d, r, tile) => {
      const g = box(len, h, d, tile || 0.9), uv = g.attributes.uv, u0 = r ? r() * 7 : 0, v0 = r ? r() * 7 : 0;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + u0, uv.getY(i) + v0);
      return g;
    };
    const bolt = get('bolt', () => new THREE.CylinderGeometry(0.013, 0.017, 0.014, 6));
    const rivet = get('rivet', () => { const g = new THREE.SphereGeometry(0.016, 6, 2, 0, TAU, 0, Math.PI / 2); g.scale(1, 0.7, 1); return g; });

    // Oil drum shell: rolled chimes, two hoops, a dent or two. Unit height and radius, so it can be scaled.
    const drumGeo = (seed) => get('drum' + seed, () => {
      const pts = [[0.93, 0.012], [0.96, 0], [1, 0.004], [1, 0.026], [0.965, 0.038], [0.965, 0.18], [0.965, 0.322], [0.985, 0.33], [1, 0.342], [1, 0.352], [0.985, 0.364], [0.965, 0.372],
        [0.965, 0.5], [0.965, 0.642], [0.985, 0.65], [1, 0.662], [1, 0.672], [0.985, 0.684], [0.965, 0.692], [0.965, 0.83], [0.965, 0.962], [1, 0.974], [1, 0.994], [0.97, 1], [0.94, 0.992], [0.935, 0.975]];
      const g = new THREE.LatheGeometry(pts.map((p) => V2(p[0], p[1])), 28), p = g.attributes.position, uv = g.attributes.uv, r = RH.rng(seed * 31 + 5), dents = [];
      for (let i = 0; i < 2 + (seed % 2); i++) dents.push([r() * TAU, 0.12 + r() * 0.76, 0.05 + r() * 0.09, 0.2 + r() * 0.3, 0.06 + r() * 0.09]);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
        let k = 1;
        for (const [a0, y0, deep, wa, wy] of dents) { const da = RH.wrapAngle(a - a0); k -= deep * Math.exp(-(da * da) / (wa * wa) - ((y - y0) * (y - y0)) / (wy * wy)); }
        p.setX(i, x * k); p.setZ(i, z * k);
        uv.setXY(i, uv.getX(i) * 2, y);
      }
      g.computeVertexNormals();
      return g;
    });
    const drumLid = get('drumlid', () => new THREE.LatheGeometry([V2(0, 0.968), V2(0.55, 0.968), V2(0.6, 0.974), V2(0.68, 0.974), V2(0.73, 0.966), V2(0.94, 0.964)].reverse(), 28));

    S = {
      turn, board, bolt, rivet,

      // o: shell, lid, trim materials; band (material) paints a stripe; seed.
      drum(B, R, h, o) {
        const seed = Math.abs(o.seed | 0) % 5, r = RH.rng(seed + 11), a = r() * TAU;
        B.add(drumGeo(seed), o.shell, 0, 0, 0, 0, a, 0, R, h, R);
        B.add(drumLid, o.lid || o.shell, 0, 0, 0, 0, 0, 0, R, h, R);
        // Big and small bung, each on its boss.
        for (const [d, s] of [[0.66, 1], [-0.62, 0.62]]) {
          B.add(turn([[0.052, 0], [0.05, 0.012], [0.036, 0.016], [0.034, 0.024], [0, 0.025]], 12), o.trim, Math.cos(a) * R * d, h * 0.966, Math.sin(a) * R * d, 0, 0, 0, s, 1, s);
          B.add(box(0.05, 0.012, 0.01), o.trim, Math.cos(a) * R * d, h * 0.966 + 0.028, Math.sin(a) * R * d, 0, r() * 3, 0, s, 1, s);
        }
        if (o.band) B.add(get('band', () => new THREE.CylinderGeometry(0.978, 0.978, 0.15, 28, 1, true)), o.band, 0, h * 0.508, 0, 0, 0, 0, R, h * 1.1, R);
      },

      // Slatted crate standing on the origin, w along x, d along z. o: wood, frame, iron, dark, r, brace, lid.
      crate(B, w, h, d, o) {
        const r = o.r || RH.rng(3), t = Math.min(0.03, h * 0.08), pw = Math.min(0.085, w * 0.13), y0 = o.y || 0, ry = o.ry || 0, c = Math.cos(ry), s = Math.sin(ry);
        const put = (g, m, x, y, z, a, tilt) => B.add(g, m, (o.x || 0) + x * c + z * s, y0 + y, (o.z || 0) - x * s + z * c, 0, ry + (a || 0), tilt || 0);
        // What is inside is dark; the boards stand off it with gaps between.
        put(box(w - t * 3, h - t * 2, d - t * 3), o.dark, 0, h / 2, 0);
        const n = Math.max(2, Math.round((h - pw * 2) / 0.14)), sh = (h - 0.01) / n;
        for (const [len, off, a] of [[w, d / 2, 0], [w, d / 2, Math.PI], [d, w / 2, Math.PI / 2], [d, w / 2, -Math.PI / 2]]) {
          const ca = Math.cos(a), sa = Math.sin(a), L = len - t * 2.2;
          const face = (g, m, u, y, v, tilt) => put(g, m, u * ca + v * sa, y, -u * sa + v * ca, a, tilt);
          for (let i = 0; i < n; i++) {
            if (o.gaps && r() < 0.05) continue;
            face(board(L, sh - 0.008 - r() * 0.012, t * 0.8, r), o.wood, 0, sh * (i + 0.5) + 0.005, off - t * 1.55 + (r() - 0.5) * 0.003, (r() - 0.5) * 0.012);
          }
          // Frame: rails top and bottom, stiles between, a brace across, all nailed.
          for (const y of [pw / 2, h - pw / 2]) face(board(len - 0.004, pw, t, r), o.frame, 0, y, off - t / 2);
          for (const e of [-1, 1]) face(board(h - pw * 2, pw, t, r), o.frame, e * (len / 2 - pw / 2 - t * 0.4), h / 2, off - t / 2, Math.PI / 2);
          if (o.brace !== false) {
            const bw = len - pw * 2 - t, bh = h - pw * 2, al = Math.atan2(bh, bw) * (a > 0 ? 1 : -1);
            face(board(Math.hypot(bw, bh) - pw * 0.7, pw * 0.85, t * 0.8, r), o.frame, 0, h / 2, off - t * 0.62, al);
          }
          // Iron straps folded over the corners.
          for (const e of [-1, 1]) for (const y of [0.05, h - 0.05]) {
            face(box(0.1, 0.035, 0.005), o.iron, e * (len / 2 - 0.05), y, off + 0.002);
            for (const q of [0.03, 0.075]) face(box(0.012, 0.012, 0.006), o.iron, e * (len / 2 - q), y, off + 0.004);
          }
        }
        // Lid boards, one or two a little proud.
        const m = Math.max(3, Math.round(d / 0.15)), bw = (d - 0.004) / m;
        for (let i = 0; i < m; i++) put(board(w - 0.004, t * 0.8, bw - 0.008, r), o.wood, 0, h - t * 0.4 + r() * 0.004, (i - (m - 1) / 2) * bw, (r() - 0.5) * 0.01);
        for (const e of [-1, 1]) put(board(d - 0.02, t * 0.7, pw, r), o.frame, e * (w / 2 - pw * 0.9), h + t * 0.3, 0, Math.PI / 2);
      },

      // Railway or cart wheel in the xy plane, its outer face towards +z (side 1) or -z.
      // o: rim, hub, spokes (count), wide, flange (false for a cart wheel), weight (a loco's balance weight).
      wheel(B, x, y, z, R, side, o) {
        const wide = o.wide || 0.11, n = o.spokes || 9, fl = o.flange === false ? 0 : R * 0.075, rin = R * (o.thin || 0.84);
        const rim = turn([[rin, -wide / 2], [R + fl, -wide / 2], [R + fl, -wide * 0.3], [R, -wide * 0.18], [R * 0.99, wide * 0.44], [R * 0.965, wide / 2], [rin * 1.02, wide / 2], [rin, wide * 0.36], [rin, -wide / 2]], 24, 0, true);
        const rx = side * Math.PI / 2;
        B.add(rim, o.rim, x, y, z, rx, 0, 0);
        B.add(turn([[0, -wide * 0.5], [R * 0.21, -wide * 0.5], [R * 0.2, wide * 0.35], [R * 0.15, wide * 0.5], [R * 0.12, wide * 0.5], [R * 0.11, wide * 0.78], [0, wide * 0.82]], 12, 0, true), o.hub, x, y, z, rx, 0, 0);
        const sp = get(`spoke${R},${wide}`, () => { const g = new THREE.CylinderGeometry(R * 0.036, R * 0.062, R * 0.72, 5, 1, true); g.scale(1, 1, 0.62); g.translate(0, R * 0.51, 0); return g; });
        const a0 = o.turn === undefined ? 0.3 : o.turn;
        for (let i = 0; i < n; i++) B.add(sp, o.rim, x, y, z, 0, 0, a0 + (i / n) * TAU);
        if (o.weight) {
          const w = get('weight' + R, () => { const q = new THREE.Shape(); q.absarc(0, 0, rin * 1.01, 0.9, Math.PI - 0.9, false); return new THREE.ExtrudeGeometry(q, { depth: wide * 0.5, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -wide * 0.25); });
          B.add(w, o.rim, x, y, z, 0, 0, a0 + 2);
        }
      },

      // Handwheel in the xy plane. m: iron.
      handwheel(B, m, x, y, z, R, rx, ry) {
        B.add(get('hw' + R, () => new THREE.TorusGeometry(R, R * 0.1, 7, 22)), m, x, y, z, rx, ry);
        for (let i = 0; i < 3; i++) B.add(get('hs' + R, () => new THREE.CylinderGeometry(R * 0.06, R * 0.06, R * 2, 5)), m, x, y, z, rx, ry, (i * Math.PI) / 3);
        B.add(get('hh' + R, () => new THREE.SphereGeometry(R * 0.2, 8, 6)), m, x, y, z);
      },

      // Pressure gauge facing +z (turn it with ry).
      gauge(B, x, y, z, R, ry, rimM) {
        B.add(get('ga' + R, () => new THREE.CylinderGeometry(R, R, R * 0.6, 18).rotateX(Math.PI / 2)), rimM, x, y, z, 0, ry);
        const s = Math.sin(ry || 0), c = Math.cos(ry || 0), k = R * 0.31;
        B.add(get('gf' + R, () => new THREE.CircleGeometry(R * 0.84, 18)), flat(0xcfc6ac, 0, 0.35), x + s * k, y, z + c * k, 0, ry);
        B.add(get('gn' + R, () => new THREE.BoxGeometry(R * 0.08, R * 0.75, 0.002).translate(0, R * 0.25, 0.001)), flat(0x16120e, 0, 0.6), x + s * k, y, z + c * k, 0, ry, 0.7);
      },

      // Straight pipe between two points, with bolted flanges at the ends (o.flange === false for none).
      pipe(B, m, a, b, R, o) {
        const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize()));
        const g = new THREE.CylinderGeometry(R, R, L, 12, 1, true), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * TAU * R, uv.getY(i) * L);
        const mid = A.clone().addScaledVector(D, 0.5);
        B.add(g, m, mid.x, mid.y, mid.z, e.x, e.y, e.z);
        if (o && o.flange === false) return;
        for (const k of [0, 1]) {
          const p = A.clone().addScaledVector(D, k ? 1 - R * 0.2 / L : R * 0.2 / L);
          B.add(get('fl' + R, () => new THREE.CylinderGeometry(R * 1.65, R * 1.65, R * 0.4, 14)), (o && o.trim) || m, p.x, p.y, p.z, e.x, e.y, e.z);
        }
      },

      // Ring of bolt heads on a circle whose axis is 'x', 'y' or 'z' (dir: which way they face).
      bolts(B, m, x, y, z, R, n, axis, dir) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU, u = Math.cos(a) * R, v = Math.sin(a) * R, d = dir || 1;
          if (axis === 'y') B.add(bolt, m, x + u, y, z + v, d < 0 ? Math.PI : 0);
          else if (axis === 'x') B.add(bolt, m, x, y + u, z + v, 0, 0, -d * Math.PI / 2);
          else B.add(bolt, m, x + u, y + v, z, d * Math.PI / 2);
        }
      },

      // Heap of loose lumps filling a w x d footprint from y0 up to H, or a round one (round: true, w the width).
      heap(w, d, y0, H, seed, round, tile) {
        const nx = Math.max(6, Math.round(w / 0.16)), nz = Math.max(6, Math.round(d / 0.16)), r = RH.rng(seed);
        const g = new THREE.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, uv = g.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          let u = p.getX(i) * 2, v = p.getY(i) * 2, k;
          if (round) {
            // Square grid pulled onto a disc.
            const m = Math.max(Math.abs(u), Math.abs(v)), l = Math.hypot(u, v) || 1;
            u *= m / l; v *= m / l; k = Math.pow(Math.max(0, 1 - Math.hypot(u, v)), 0.72);
          } else k = Math.pow((1 - Math.pow(Math.abs(u), 2.6)) * (1 - Math.pow(Math.abs(v), 2.6)), 0.6);
          const edge = k < 0.001, j = edge ? 0 : 0.07;
          const x = (u * w) / 2 + (r() - 0.5) * j * 1.4, z = (v * d) / 2 + (r() - 0.5) * j * 1.4;
          const y = y0 + (H - y0) * k * (0.93 + r() * 0.07) + (edge ? 0 : (r() - 0.6) * j);
          p.setXYZ(i, x, Math.max(y0, y), z);
          uv.setXY(i, x / (tile || 1), (z + y * 0.6) / (tile || 1));
        }
        // PlaneGeometry winds for +z; laid on x and z it has to turn over to face up.
        const ix = g.index.array;
        for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
        const f = g.toNonIndexed();
        f.computeVertexNormals();
        // Each facet takes its texture from the side it faces, so steep flanks do not smear.
        const q = f.attributes.position, m = f.attributes.normal, t = f.attributes.uv, k = 1 / (tile || 1);
        for (let i = 0; i < q.count; i++) {
          const ax = Math.abs(m.getX(i)), ay = Math.abs(m.getY(i)), az = Math.abs(m.getZ(i));
          if (ay >= ax * 0.8 && ay >= az * 0.8) t.setXY(i, q.getX(i) * k, q.getZ(i) * k);
          else if (ax > az) t.setXY(i, q.getZ(i) * k, q.getY(i) * k);
          else t.setXY(i, q.getX(i) * k, q.getY(i) * k);
        }
        return f;
      },
      // One broken lump.
      lump: (seed) => get('lump' + (seed % 5), () => {
        const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, r = RH.rng(seed % 5 + 60), cut = [];
        for (let i = 0; i < 7; i++) { const a = r() * TAU, y = r() * 2 - 1, q = Math.sqrt(1 - y * y); cut.push([Math.cos(a) * q, y, Math.sin(a) * q, 0.55 + r() * 0.25]); }
        for (let i = 0; i < p.count; i++) {
          let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          for (const [a, b, c, d] of cut) { const k = x * a + y * b + z * c - d; if (k > 0) { x -= a * k; y -= b * k; z -= c * k; } }
          p.setXYZ(i, x, y, z);
        }
        g.computeVertexNormals();
        return g;
      }),

      // Steel ammunition can standing on the origin, long side along x: ribbed sides, a hinged lid with its latch and handle.
      ammoCan(B, w, h, d, o) {
        const { paint, dark, x = 0, y = 0, z = 0, ry = 0, label } = o, c = Math.cos(ry), s = Math.sin(ry);
        const put = (g, m, a, b, e, rx, r2, rz) => B.add(g, m, x + a * c + e * s, y + b, z - a * s + e * c, rx || 0, ry + (r2 || 0), rz || 0);
        const lh = h * 0.2;
        put(box(w * 0.97, h - lh, d * 0.96), paint, 0, (h - lh) / 2, 0);
        put(box(w, lh, d), paint, 0, h - lh / 2 - 0.012, 0);
        put(box(w * 0.9, 0.014, d * 0.86), paint, 0, h - 0.007, 0);
        put(box(w * 0.985, 0.03, d * 0.98), paint, 0, 0.03, 0);
        for (const e of [-1, 1]) {
          for (const k of [-1, 1]) put(box(0.022, h - lh - 0.07, 0.014), paint, k * w * 0.43, (h - lh) / 2 + 0.02, e * d * 0.484);
          put(box(w * 0.84, 0.016, 0.012), paint, 0, h * 0.7, e * d * 0.484);
          // Latch at one end, hinge pin at the other, both lids' edges.
          put(box(0.012, h * 0.3, d * 0.26), dark, e * w * 0.497, h * 0.74, 0);
          put(new THREE.CylinderGeometry(0.009, 0.009, d * 0.34, 7).rotateX(Math.PI / 2), dark, e * (w * 0.497 + 0.008), h * 0.8, 0);
          put(new THREE.CylinderGeometry(0.007, 0.007, 0.035, 6), dark, e * w * 0.15, h + 0.012, 0);
          if (label) put(get('acl' + w + h, () => new THREE.PlaneGeometry(w * 0.74, h * 0.42)), label, 0, h * 0.45, e * (d * 0.48 + 0.002), 0, e > 0 ? 0 : Math.PI);
        }
        put(new THREE.CylinderGeometry(0.01, 0.01, w * 0.32, 8).rotateZ(Math.PI / 2), dark, 0, h + 0.03, 0);
      },

      // Filled sack with pinched, sewn ends: unit size, x along its length. lite: for walls of hundreds.
      sack: (seed, lite) => get('sack' + (seed % 4) + (lite ? 'l' : ''), () => {
        const g = lite ? new THREE.BoxGeometry(1, 1, 1, 6, 2, 2) : new THREE.BoxGeometry(1, 1, 1, 10, 4, 4), p = g.attributes.position, r = RH.rng(seed % 4 * 17 + 3), ph = [r() * 6, r() * 6, r() * 6];
        for (let i = 0; i < p.count; i++) {
          let x = p.getX(i) * 2, y = p.getY(i) * 2, z = p.getZ(i) * 2;
          const yy = y, l = Math.pow(Math.pow(Math.abs(y), 3.2) + Math.pow(Math.abs(z), 3.2), 1 / 3.2) || 1, m = Math.max(Math.abs(y), Math.abs(z));
          y *= m / l; z *= m / l;
          const e = Math.abs(x), pin = 1 - Math.pow(e, 5) * 0.62;
          y *= pin * (1 + Math.sin(x * 4 + ph[0]) * 0.05) - (yy > 0 ? Math.exp(-x * x * 4) * 0.08 : 0);
          z *= (1 - Math.pow(e, 6) * 0.22) * (1 + Math.sin(x * 5 + ph[1]) * 0.03);
          x *= 1 - z * z * 0.05;
          p.setXYZ(i, x / 2, y / 2, z / 2);
        }
        g.computeVertexNormals();
        return g;
      }),
    };
    KITS.set(kit, S);
    return S;
  }

  // Runs fill(batch) and hands back a THREE.Group of the pieces, one mesh per material.
  function piece(kit, fill) {
    const g = new kit.THREE.Group(), B = RH.makeBatch(kit);
    fill(B);
    B.build(g);
    return g;
  }

  Object.assign(RH, { stock, stockPiece: piece });
})(globalThis.RH = globalThis.RH || {});
