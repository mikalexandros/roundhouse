// The 3D yard: ground, pit, turntable, rolling stock, buildings, sheds, lamps and sky.
(function (RH) {
  'use strict';

  const M = 1 / 40; // sim units to metres
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;

  function makeKit(THREE) {
    const mats = new Map(), textures = new Map();
    const texture = (source, repeat) => {
      const t = new THREE.CanvasTexture(source);
      t.colorSpace = THREE.SRGBColorSpace;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      return t;
    };
    const surf = (name) => {
      let t = textures.get(name);
      if (!t) { t = texture(RH.art.surface(name), true); textures.set(name, t); }
      return t;
    };
    // Height maps are linear data, not colour.
    const bump = (name) => {
      const key = 'bump:' + name;
      if (textures.has(key)) return textures.get(key);
      const src = RH.art.surfaceBump(name);
      let t = null;
      if (src) { t = new THREE.CanvasTexture(src); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
      textures.set(key, t);
      return t;
    };
    // Textured surface material, shared by name. Roughness and relief come from the painter.
    const mat = (name) => {
      let m = mats.get(name);
      if (!m) {
        const f = RH.art.finish(name), b = bump(name);
        m = new THREE.MeshStandardMaterial({ map: surf(name), roughness: f.rough, metalness: f.metal || 0 });
        if (b) { m.bumpMap = b; m.bumpScale = f.bump; }
        if (RH.art.weathering(name)) RH.art.weather(m, RH.art.weathering(name));
        mats.set(name, m);
      }
      return m;
    };
    // Plain colour. rough and metal are optional; the default reads like painted or dull stuff.
    const flat = (color, emissive, rough, metal) => {
      const key = 'c' + color + ':' + (emissive || 0) + ':' + (rough || '') + ':' + (metal || '');
      let m = mats.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, emissive: emissive || 0, roughness: rough === undefined ? 0.82 : rough, metalness: metal || 0 });
        RH.art.detail(m);
        mats.set(key, m);
      }
      return m;
    };
    const glow = (color) => {
      const key = 'g' + color;
      let m = mats.get(key);
      if (!m) { m = new THREE.MeshBasicMaterial({ color }); mats.set(key, m); }
      return m;
    };
    const lit = (name) => {
      const key = 'lit:' + name;
      let m = mats.get(key);
      if (!m) { m = new THREE.MeshBasicMaterial({ map: surf(name), color: 0x8a8580 }); mats.set(key, m); }
      return m;
    };

    // Box whose texture repeats every `tile` metres instead of stretching.
    const box = (w, h, d, tile) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (tile) {
        const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
        for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
          const i = f * 4 + v;
          uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
        }
      }
      return g;
    };
    // Any plain BoxGeometry, laid out sx, sy, sz times its size: the same box with its edges taken off, so they
    // catch the light instead of ending in a razor line. Same 24 corners, just drawn in: each face keeps its own
    // normal and the bevels blend from one to the next. Big slabs (walls, floors) meet others flush and stay
    // sharp, and so do slips too thin to show it. Returns null when the box is better left alone.
    const chamfer = (g, sx, sy, sz) => {
      const p = g.parameters, at = g.attributes.position;
      if (g.type !== 'BoxGeometry' || at.count !== 24) return null;
      const w = p.width * sx, h = p.height * sy, d = p.depth * sz;
      const lo = Math.min(w, h, d), hi = Math.max(w, h, d), mid = w + h + d - lo - hi;
      if (!(lo >= 0.024) || (mid > 1.6 && hi > 2.4) || mid > 2.6) return null;
      // Moved or bent after it was made: leave it.
      for (let i = 0; i < 24; i++) if (Math.abs(Math.abs(at.getX(i)) - p.width / 2) > 1e-5 || Math.abs(Math.abs(at.getY(i)) - p.height / 2) > 1e-5 || Math.abs(Math.abs(at.getZ(i)) - p.depth / 2) > 1e-5) return null;
      const r = Math.min(lo * 0.22, 0.007 + mid * 0.012, 0.024);
      const out = g.clone(), pos = out.attributes.position, nor = out.attributes.normal, uv = out.attributes.uv, uv0 = uv.array.slice();
      const rr = [r / sx, r / sy, r / sz];
      const face = new Map();
      for (let f = 0; f < 6; f++) {
        const b = f * 4, axis = f >> 1;
        for (let v = 0; v < 4; v++) {
          const i = b + v, s = [Math.sign(pos.getX(i)), Math.sign(pos.getY(i)), Math.sign(pos.getZ(i))];
          face.set(axis + ':' + s.join(), i);
          const c = [pos.getX(i), pos.getY(i), pos.getZ(i)];
          for (let a = 0; a < 3; a++) if (a !== axis) c[a] -= s[a] * rr[a];
          pos.setXYZ(i, c[0], c[1], c[2]);
        }
        // Texture drawn in by the same share (corners run 0 1 / 2 3).
        const size = [[p.depth, p.height], [p.width, p.depth], [p.width, p.height]][axis];
        const inset = axis === 0 ? [rr[2], rr[1]] : axis === 1 ? [rr[0], rr[2]] : [rr[0], rr[1]];
        const ku = inset[0] / size[0], kv = inset[1] / size[1], U = (v, c) => uv0[(b + v) * 2 + c];
        for (let v = 0; v < 4; v++) {
          const hx = v ^ 1, vy = v ^ 2;
          uv.setXY(b + v, U(v, 0) + (U(hx, 0) - U(v, 0)) * ku + (U(vy, 0) - U(v, 0)) * kv, U(v, 1) + (U(hx, 1) - U(v, 1)) * ku + (U(vy, 1) - U(v, 1)) * kv);
        }
      }
      const idx = Array.from(g.index.array), P = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)], N = (i) => [nor.getX(i), nor.getY(i), nor.getZ(i)];
      // Wind each new triangle to face the way its corners' normals point.
      const tri = (a, b, c) => {
        const A = P(a), B = P(b), C = P(c), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const m = [a, b, c].map(N).reduce((q, z) => [q[0] + z[0], q[1] + z[1], q[2] + z[2]]);
        if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) idx.push(a, c, b); else idx.push(a, b, c);
      };
      const F = (axis, s) => face.get(axis + ':' + s.join());
      for (let a = 0; a < 3; a++) {
        // Edges along axis a join the faces of the other two.
        const b = (a + 1) % 3, c = (a + 2) % 3;
        for (const sb of [-1, 1]) for (const sc of [-1, 1]) {
          const s0 = [0, 0, 0], s1 = [0, 0, 0];
          s0[a] = -1; s1[a] = 1; s0[b] = s1[b] = sb; s0[c] = s1[c] = sc;
          tri(F(b, s0), F(b, s1), F(c, s0)); tri(F(b, s1), F(c, s1), F(c, s0));
        }
      }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(F(0, [x, y, z]), F(1, [x, y, z]), F(2, [x, y, z]));
      out.setIndex(idx);
      return out;
    };
    const cyl = (r1, r2, h, seg, tile, open) => {
      const g = new THREE.CylinderGeometry(r1, r2, h, seg || 16, 1, !!open);
      if (tile) {
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * TAU * r2) / tile, (uv.getY(i) * h) / tile);
      }
      return g;
    };
    return { THREE, texture, surf, bump, mat, flat, glow, lit, box, cyl, chamfer };
  }

  // Collects static geometry and welds it into one mesh per material.
  function makeBatch(kit) {
    const THREE = kit.THREE;
    const groups = new Map();
    const dummy = new THREE.Object3D();
    let base = new THREE.Matrix4();
    return {
      // Following parts are placed relative to this footprint.
      at(x, z, ry) { dummy.position.set(x, 0, z); dummy.rotation.set(0, ry || 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); base = dummy.matrix.clone(); },
      add(geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
        dummy.position.set(x, y, z);
        dummy.rotation.set(rx || 0, ry || 0, rz || 0);
        dummy.scale.set(sx || 1, sy || 1, sz || 1);
        dummy.updateMatrix();
        // Glowing panes and decals are light or paint, not things with edges.
        const g = (!mat.isMeshBasicMaterial && !mat.transparent && kit.chamfer(geo, Math.abs(sx || 1), Math.abs(sy || 1), Math.abs(sz || 1))) || geo.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(base, dummy.matrix));
        let list = groups.get(mat);
        if (!list) groups.set(mat, (list = []));
        list.push(g);
      },
      build(parent, shadows) {
        for (const [mat, list] of groups) {
          let n = 0, ni = 0;
          for (const g of list) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
          const idx = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
          let k = 0;
          const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
          let o = 0;
          for (const g of list) {
            pos.set(g.attributes.position.array, o * 3);
            nor.set(g.attributes.normal.array, o * 3);
            if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
            const c = g.attributes.position.count;
            if (g.index) for (let i = 0; i < g.index.count; i++) idx[k++] = g.index.array[i] + o;
            else for (let i = 0; i < c; i++) idx[k++] = o + i;
            o += c;
            g.dispose();
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          geo.setIndex(new THREE.BufferAttribute(idx, 1));
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = shadows !== false && !mat.isMeshBasicMaterial;
          mesh.receiveShadow = true;
          mesh.matrixAutoUpdate = false;
          parent.add(mesh);
        }
        groups.clear();
      },
    };
  }

  // Static props (crates, barrels) that only ever appear or vanish: their pieces are baked into one mesh per
  // material for all of them, so a yard of drums costs a handful of draws instead of hundreds. Each prop gets a
  // stand-in with a `visible` switch that folds its own vertices away (or back), so worlds keep toggling
  // `.visible` as before. entries: [key, THREE.Group] pairs, already placed and filled (not added to the scene);
  // returns Map key -> stand-in (a repeated key keeps the last, as Map.set did).
  function mergeProps(THREE, scene, entries) {
    const buckets = new Map();
    entries.forEach(([, g], key) => {
      g.updateMatrixWorld(true);
      g.traverse((m) => {
        if (!m.isMesh || !m.visible) return;
        const sig = m.material.uuid + (m.castShadow ? 'c' : '') + (m.receiveShadow ? 'r' : '');
        let b = buckets.get(sig);
        if (!b) buckets.set(sig, (b = { mat: m.material, cast: m.castShadow, recv: m.receiveShadow, list: [], n: 0, ni: 0 }));
        const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
        b.list.push({ geo, key });
      });
    });
    const ranges = new Map();
    for (const b of buckets.values()) {
      for (const it of b.list) { it.start = b.n; b.n += it.geo.attributes.position.count; b.ni += it.geo.index ? it.geo.index.count : it.geo.attributes.position.count; }
      const pos = new Float32Array(b.n * 3), nor = new Float32Array(b.n * 3), uv = new Float32Array(b.n * 2);
      const idx = b.n > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
      let k = 0;
      for (const it of b.list) {
        const g = it.geo, c = g.attributes.position.count;
        pos.set(g.attributes.position.array, it.start * 3);
        nor.set(g.attributes.normal.array, it.start * 3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array, it.start * 2);
        if (g.index) for (let i = 0; i < g.index.count; i++) idx[k++] = g.index.array[i] + it.start;
        else for (let i = 0; i < c; i++) idx[k++] = it.start + i;
        g.dispose();
        let r = ranges.get(it.key);
        if (!r) ranges.set(it.key, (r = []));
        r.push({ b, start: it.start, count: c, saved: null });
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, b.mat);
      mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      b.mesh = mesh;
      b.list = null;
    }
    const out = new Map();
    entries.forEach(([name], key) => {
      const rs = ranges.get(key) || [];
      let shown = true;
      out.set(name, {
        get visible() { return shown; },
        set visible(v) {
          v = !!v;
          if (v === shown) return;
          shown = v;
          for (const r of rs) {
            const a = r.b.mesh.geometry.attributes.position, arr = a.array, s = r.start * 3, e = (r.start + r.count) * 3;
            if (!v) {
              // Every vertex on one point: the triangles have no area and draw nothing, in sight or in the shadow map.
              r.saved = arr.slice(s, e);
              for (let i = s; i < e; i += 3) { arr[i] = arr[s]; arr[i + 1] = arr[s + 1]; arr[i + 2] = arr[s + 2]; }
            } else if (r.saved) { arr.set(r.saved, s); r.saved = null; }
            a.needsUpdate = true;
          }
        },
      });
    });
    return out;
  }

  // Builders work in the footprint's own frame: x along width w, z along depth d, y up.
  function builders(kit, B) {
    const { THREE, mat, flat, glow, lit, box, cyl } = kit;
    const sphere = new THREE.SphereGeometry(1, 16, 10);
    const rock = new THREE.IcosahedronGeometry(1, 0);
    const torus = (r, t) => new THREE.TorusGeometry(r, t, 8, 20);
    // Worn iron and steel: dull, a little metallic, never bright.
    const iron = flat(0x2a2826, 0, 0.7, 0.35), dark = flat(0x161412, 0, 0.9), brass = flat(0x8a6a34, 0, 0.45, 0.6), steel = flat(0x6b6964, 0, 0.5, 0.5);

    const S = RH.stock(kit);
    const tyre = flat(0x3a3734, 0, 0.55, 0.45), oily = flat(0x1d1b1a, 0, 0.45, 0.4);
    // Railway wheel under a wagon: spokes, tyre and flange, the axlebox and leaf spring in front of it.
    const wheel = (x, z, radius, o) => {
      const s = Math.sign(z) || 1;
      S.wheel(B, x, radius, z, radius, s, Object.assign({ rim: tyre, hub: oily, spokes: 9, wide: 0.12, turn: x * 2.7 }, o || {}));
      if (o && o.bare) return;
      B.add(box(0.2, 0.17, 0.09), iron, x, radius, z + s * 0.1);
      B.add(box(0.12, 0.1, 0.03), oily, x, radius - 0.005, z + s * 0.155);
      for (let i = 0; i < 4; i++) B.add(box(0.62 - i * 0.13, 0.022, 0.07), iron, x, radius + 0.105 + i * 0.024, z + s * 0.1);
      B.add(box(0.05, 0.13, 0.09), iron, x, radius + 0.15, z + s * 0.1);
      for (const e of [-1, 1]) B.add(box(0.03, 0.12, 0.05), iron, x + e * 0.31, radius + 0.15, z + s * 0.1);
    };
    // Sprung buffer: housing, shank and a slightly domed head, facing +x (s 1) or -x.
    const buffer = (x, y, z, s) => {
      B.add(S.turn([[0.13, 0], [0.13, 0.03], [0.095, 0.05], [0.075, 0.2], [0.05, 0.2], [0.05, 0.3], [0.17, 0.3], [0.175, 0.325], [0.12, 0.345], [0, 0.352]], 16, 0, true), tyre, x, y, z, 0, 0, -s * Math.PI / 2);
      S.bolts(B, iron, x + s * 0.03, y, z, 0.108, 4, 'x', s);
    };
    // Three-link coupling hanging off its hook.
    const coupling = (x, y, s) => {
      B.add(box(0.2, 0.06, 0.05), oily, x + s * 0.08, y, 0);
      for (let i = 0; i < 3; i++) B.add(new THREE.TorusGeometry(0.05, 0.014, 6, 12), oily, x + s * (0.17 + i * 0.01), y - 0.06 - i * 0.085, 0, 0, i % 2 ? 0 : Math.PI / 2, 0, 0.75, 1.15, 1);
    };
    const rivets = (m, x0, y0, z0, x1, y1, z1, step, rx, rz) => {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / step));
      for (let i = 0; i <= n; i++) { const t = i / n; B.add(S.rivet, m, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, rx || 0, 0, rz || 0); }
    };
    const tube = (m, a, b, R) => S.pipe(B, m, a, b, R, { flange: false });

    const soot = flat(0x141210, 0, 0.95);
    // Green enamel outside, chipped; both faces drawn.
    const shade = new THREE.MeshStandardMaterial({ color: 0x2e3a2c, roughness: 0.5, side: THREE.DoubleSide });
    // Lamp fitting whose bulb sits at (x, y): gallery, coolie shade with a rolled lip, white inside, the bulb in its cage.
    const inner = new THREE.MeshStandardMaterial({ color: 0xb8b4a4, roughness: 0.6, side: THREE.BackSide });
    const lampHead = (on, x, y) => {
      B.add(S.turn([[0.04, 0.27], [0.055, 0.25], [0.055, 0.19], [0.07, 0.17]].reverse(), 14), iron, x, y, 0);
      const lip = [[0.292, 0.018], [0.3, 0.024], [0.292, 0.034], [0.22, 0.092], [0.13, 0.135], [0.07, 0.165]];
      B.add(S.turn(lip, 28), shade, x, y, 0);
      B.add(S.turn(lip.map((q) => [q[0] * 0.97, q[1] - 0.006]), 28), on ? glow(0x8a5a2c) : inner, x, y, 0, 0, 0, 0, 0.985, 1, 0.985);
      B.add(cyl(0.026, 0.026, 0.09, 10), brass, x, y + 0.12, 0);
      B.add(S.turn([[0, -0.075], [0.03, -0.068], [0.055, -0.035], [0.056, 0], [0.036, 0.045], [0.024, 0.08]], 16), on ? glow(0xffc27a) : flat(0x3a362e, 0, 0.2), x, y, 0);
      for (let i = 0; i < 3; i++) B.add(new THREE.TorusGeometry(0.082, 0.0035, 4, 14, Math.PI), iron, x, y + 0.02, 0, 0, (i * Math.PI) / 3, Math.PI);
      B.add(new THREE.TorusGeometry(0.081, 0.0035, 4, 16), iron, x, y + 0.02, 0, Math.PI / 2);
    };
    // Painted frame round a window: head, sill, jambs and a glazing bar; some frames have dropped.
    const frame = (put, u, y, w, h, t, r) => {
      const paint = flat(0x47443b, 0, 0.85);
      put(w + 0.1, 0.06, t, u, y + h / 2 + 0.02, paint);
      put(w + 0.16, 0.07, t + 0.06, u, y - h / 2 - 0.03, flat(0x4a473f, 0, 0.95));
      for (const sx of [-1, 1]) put(0.05, h, t, u + sx * (w / 2 + 0.02), y, paint);
      if (r() < 0.75) put(0.03, h, t + 0.01, u + (r() - 0.5) * 0.04, y, paint);
      put(w, 0.03, t + 0.01, u, y + (r() - 0.5) * 0.06, paint);
    };

    return {
      brick(w, d, H, r) {
        B.add(box(w, H, d, 2), mat('brick'), 0, H / 2, 0);
        B.add(box(w + 0.1, 0.12, d + 0.1, 1.5), mat('concrete'), 0, H + 0.06, 0);
        B.add(box(w + 0.06, 0.3, d + 0.06, 1.5), mat('concrete'), 0, 0.15, 0);
        // Loose courses on top, where the roof used to sit.
        const L = Math.max(w, d), along = w >= d;
        for (let i = 0; i < L * 1.3; i++) {
          if (r() < 0.45) continue;
          const u = (r() - 0.5) * (L - 0.4), bw = 0.2 + r() * 0.4, bh = 0.1 + r() * 0.2;
          // Sat on the coping (top at H + 0.12), not hovering over it or sunk through it.
          B.add(box(bw, bh, 0.25, 2), mat('brick'), along ? u : 0, H + 0.115 + bh / 2, along ? 0 : u, 0, along ? 0 : Math.PI / 2);
        }
      },
      boxcar(w, d, H, r) {
        const skin = mat(['plankRed', 'plankRed', 'plankBrown', 'plankGreen'][Math.floor(r() * 4)]);
        // Underframe: sole bars, cross members, truss rods and a brake cylinder.
        B.add(box(w - 0.2, 0.2, d - 0.5), dark, 0, 0.62, 0);
        for (const s of [-1, 1]) {
          B.add(box(w - 0.04, 0.2, 0.08), mat('metalBlack'), 0, 0.66, s * (d / 2 - 0.16));
          tube(iron, [-w * 0.24, 0.56, s * (d / 2 - 0.2)], [-w * 0.1, 0.3, s * (d / 2 - 0.2)], 0.014);
          tube(iron, [-w * 0.1, 0.3, s * (d / 2 - 0.2)], [w * 0.1, 0.3, s * (d / 2 - 0.2)], 0.014);
          tube(iron, [w * 0.1, 0.3, s * (d / 2 - 0.2)], [w * 0.24, 0.56, s * (d / 2 - 0.2)], 0.014);
        }
        B.add(cyl(0.14, 0.14, 0.42, 14), iron, 0.1, 0.42, 0.1, 0, 0, Math.PI / 2);
        for (const x of [-w / 2 + 0.45, -w / 2 + 1.15, w / 2 - 1.15, w / 2 - 0.45]) for (const z of [-d / 2 + 0.16, d / 2 - 0.16]) wheel(x, z, 0.32);
        for (const x of [-w / 2 + 0.45, -w / 2 + 1.15, w / 2 - 1.15, w / 2 - 0.45]) B.add(cyl(0.05, 0.05, d - 0.3, 8), oily, x, 0.32, 0, Math.PI / 2);
        B.add(box(w, 0.14, d, 2), mat('metalBlack'), 0, 0.77, 0);
        const bodyH = H - 0.84 - 0.2, roofY = 0.84 + bodyH, midY = 0.84 + bodyH / 2;
        B.add(box(w - 0.06, bodyH, d - 0.06, 1.6), skin, 0, midY, 0);
        // Roof: two pitches over rounded eaves, seams across, a running board along the ridge.
        for (const s of [-1, 1]) {
          B.add(box(w + 0.1, 0.05, d / 2 + 0.08, 1.4), mat('metalRust'), 0, roofY + 0.1, (s * d) / 4, s * 0.2);
          B.add(cyl(0.035, 0.035, w + 0.1, 8), iron, 0, roofY + 0.02, s * (d / 2 + 0.03), 0, 0, Math.PI / 2);
          for (let i = 0, n = Math.round(w / 0.62); i <= n; i++) B.add(box(0.035, 0.03, d / 2 + 0.06), mat('metalRust'), -w / 2 + (i * w) / n, roofY + 0.135, (s * d) / 4, s * 0.2);
        }
        for (const z of [-0.09, 0.03]) B.add(S.board(w + 0.06, 0.03, 0.1, r), mat('pineDark'), 0, roofY + 0.255, z + 0.03);
        for (let x = -w / 2 + 0.3; x < w / 2; x += 0.9) B.add(box(0.05, 0.05, 0.28), iron, x, roofY + 0.225, 0);
        // Body frame: posts, sill and head rails, diagonal braces either side of the door, bolts through.
        for (const z of [-1, 1]) {
          for (const y of [0.88, roofY - 0.04]) B.add(box(w - 0.02, 0.08, 0.05), iron, 0, y, z * (d / 2 - 0.005));
          for (const x of [-w / 2 + 0.05, -w / 6, w / 6, w / 2 - 0.05]) {
            B.add(box(0.09, bodyH, 0.07), iron, x, midY, z * d / 2);
            for (let k = 0; k < 5; k++) B.add(S.bolt, iron, x, 0.95 + (k * (bodyH - 0.22)) / 4, z * (d / 2 + 0.036), z * Math.PI / 2);
          }
          for (const e of [-1, 1]) {
            const dx = w / 3 - 0.14, dy = bodyH - 0.16;
            B.add(box(Math.hypot(dx, dy), 0.06, 0.035), iron, e * (w / 3 - 0.025), midY, z * (d / 2 + 0.005), 0, 0, e * z * 0 + e * Math.atan2(dy, dx));
          }
        }
        for (const s of [-1, 1]) {
          // Sliding door: ledged and strapped, hung from a rail on two rollers.
          const dz = s * (d / 2 + 0.03);
          B.add(box(w / 3 - 0.12, bodyH - 0.2, 0.05, 1.6), mat('plankBrown'), 0, midY - 0.05, dz);
          for (const y of [1.02, midY - 0.05, roofY - 0.28]) B.add(box(w / 3 - 0.14, 0.055, 0.02), iron, 0, y, dz + s * 0.03);
          B.add(box(w / 2.2, 0.05, 0.05), steel, 0, roofY - 0.07, s * (d / 2 + 0.05));
          B.add(box(w / 2.4, 0.04, 0.05), iron, 0, 0.86, s * (d / 2 + 0.05));
          for (const e of [-1, 1]) {
            B.add(cyl(0.05, 0.05, 0.03, 14), steel, e * w * 0.12, roofY - 0.1, s * (d / 2 + 0.075), Math.PI / 2);
            B.add(box(0.045, 0.2, 0.014), iron, e * w * 0.12, roofY - 0.19, s * (d / 2 + 0.068));
          }
          // Hasp, its pin on a chain, and a pull handle.
          B.add(box(0.16, 0.05, 0.02), steel, w / 6 - 0.1, midY, dz + s * 0.045);
          B.add(cyl(0.012, 0.012, 0.13, 6), steel, w / 6 - 0.06, midY - 0.01, dz + s * 0.06);
          tube(steel, [w / 8 - 0.16, midY - 0.18, dz + s * 0.07], [w / 8 - 0.16, midY + 0.18, dz + s * 0.07], 0.014);
          for (const e of [-1, 1]) B.add(box(0.03, 0.03, 0.05), steel, w / 8 - 0.16, midY + e * 0.18, dz + s * 0.045);
          // End ladder and grab rails, a lamp iron, buffers and coupling.
          const ex = s * (w / 2 + 0.05), lz = s * (d / 2 - 0.26);
          for (const e of [-0.15, 0.15]) tube(iron, [ex, 0.86, lz + e], [ex, roofY + 0.02, lz + e], 0.013);
          for (let y = 1.0; y < roofY; y += 0.27) tube(iron, [ex, y, lz - 0.15], [ex, y, lz + 0.15], 0.011);
          for (const z of [-d * 0.32, 0.0, d * 0.32]) B.add(box(0.05, bodyH, 0.07), iron, s * (w / 2 - 0.02), midY, z);
          B.add(box(0.1, 0.22, d - 0.02), mat('metalBlack'), s * (w / 2 - 0.03), 0.7, 0);
          for (const z of [-d * 0.28, d * 0.28]) buffer(s * (w / 2 + 0.01), 0.74, z, s);
          coupling(s * (w / 2 + 0.02), 0.7, s);
        }
      },
      loco(w, d, H) {
        const front = w / 2, back = -w / 2, cab = Math.min(w * 0.32, 1.9);
        const red = mat('metalRed'), black = mat('metalBlack');
        // Frames, running plate with its angle iron and a line of rivets, and steps up to the cab.
        B.add(box(w - 0.1, 0.42, d * 0.5), dark, 0, 0.72, 0);
        for (const z of [-1, 1]) B.add(box(w - 0.12, 0.34, 0.05), black, 0, 0.8, z * d * 0.3);
        B.add(box(w, 0.07, d, 2), black, 0, 1.055, 0);
        for (const z of [-1, 1]) {
          B.add(box(w, 0.13, 0.03), red, 0, 1.0, z * (d / 2 - 0.01));
          rivets(iron, back + 0.1, 1.0, z * (d / 2 + 0.004), front - 0.1, 1.0, z * (d / 2 + 0.004), 0.16, z * Math.PI / 2);
          for (let k = 0; k < 2; k++) B.add(box(0.34, 0.025, 0.2), iron, back + cab * 0.4, 0.38 + k * 0.32, z * (d / 2 - 0.06));
          for (const e of [-0.16, 0.16]) B.add(box(0.03, 0.72, 0.03), iron, back + cab * 0.4 + e, 0.7, z * (d / 2 - 0.13));
        }
        // Wheels: big spoked drivers with balance weights, coupled by the side rods.
        const wr = Math.min(0.62, w / 9), wx = [];
        for (let i = 0; i < 3; i++) {
          const R = i === 2 ? wr * 0.7 : wr, x = back + cab + 0.55 + (i * (w - cab - 1.3)) / 2;
          for (const z of [-d / 2 + 0.12, d / 2 - 0.12]) wheel(x, z, R, { bare: true, spokes: i === 2 ? 10 : 14, weight: i < 2, wide: 0.13, thin: 0.87, rim: red, turn: 0.4 });
          B.add(cyl(0.07, 0.07, d - 0.24, 10), oily, x, R, 0, Math.PI / 2);
          if (i < 2) wx.push(x);
          // Splasher over each wheel, brass beaded.
          if (i < 2 && R > 0.45) for (const z of [-1, 1]) {
            B.add(new THREE.CylinderGeometry(R * 0.98, R * 0.98, 0.2, 18, 1, false, -Math.PI / 2 + 0.42, Math.PI - 0.84), black, x, R + 0.1, z * (d / 2 - 0.14), Math.PI / 2, 0, 0);
          }
        }
        for (const z of [-1, 1]) {
          const y = wr - 0.08, zz = z * (d / 2 + 0.01);
          B.add(box(wx[1] - wx[0] + 0.14, 0.075, 0.035), steel, (wx[0] + wx[1]) / 2, y, zz);
          for (const x of wx) { B.add(cyl(0.075, 0.075, 0.06, 14), steel, x, y, zz, Math.PI / 2); B.add(cyl(0.03, 0.03, 0.1, 10), brass, x, y, zz, Math.PI / 2); }
          // Connecting rod up to the crosshead, the cylinder with its covers and drain cocks.
          const cx = Math.min(front - 0.45, wx[1] + 0.95), cy = wr + 0.02;
          B.add(cyl(0.17, 0.17, 0.52, 18, 1), black, cx, cy, z * (d / 2 - 0.06), 0, 0, Math.PI / 2);
          for (const e of [-1, 1]) { B.add(cyl(0.19, 0.19, 0.045, 18), iron, cx + e * 0.26, cy, z * (d / 2 - 0.06), 0, 0, Math.PI / 2); S.bolts(B, steel, cx + e * 0.29, cy, z * (d / 2 - 0.06), 0.15, 8, 'x', e); }
          tube(steel, [cx - 0.28, cy, z * (d / 2 - 0.03)], [cx - 0.62, cy, z * (d / 2 - 0.03)], 0.022);
          B.add(box(0.1, 0.16, 0.08), steel, cx - 0.62, cy, z * (d / 2 - 0.02));
          tube(brass, [cx - 0.1, cy - 0.17, z * (d / 2 - 0.05)], [cx - 0.1, cy - 0.27, z * (d / 2 - 0.05)], 0.014);
        }
        const bl = w - cab - 0.35, br = Math.min(d * 0.4, 0.68), by = 1.1 + br, b0 = back + cab, b1 = b0 + bl;
        // Boiler in rings, banded; the smokebox a touch fatter, riveted, with its door, hinges and dart.
        B.add(cyl(br, br, bl, 30, 1.6), black, b0 + bl / 2, by, 0, 0, 0, Math.PI / 2);
        const sbL = Math.min(0.85, bl * 0.28);
        for (let i = 0; i <= 3; i++) B.add(cyl(br + 0.012, br + 0.012, 0.045, 30), brass, b0 + 0.08 + (i * (bl - sbL - 0.16)) / 3, by, 0, 0, 0, Math.PI / 2);
        B.add(cyl(br + 0.03, br + 0.03, sbL, 30, 1.6), black, b1 - sbL / 2, by, 0, 0, 0, Math.PI / 2);
        for (const x of [b1 - sbL + 0.05, b1 - 0.05]) for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; B.add(S.rivet, iron, x, by + Math.cos(a) * (br + 0.03), Math.sin(a) * (br + 0.03), a); }
        B.add(S.turn([[0, 0.1], [br * 0.3, 0.094], [br * 0.6, 0.07], [br * 0.8, 0.03], [br * 0.84, 0.0]].reverse(), 26), iron, b1, by, 0, 0, 0, -Math.PI / 2);
        B.add(torus(br * 0.88, 0.028), iron, b1 + 0.005, by, 0, 0, Math.PI / 2);
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.3; B.add(box(0.05, 0.075, 0.045), iron, b1 + 0.025, by + Math.cos(a) * br * 0.86, Math.sin(a) * br * 0.86, a); }
        for (const y of [-0.3, 0.3]) B.add(box(0.03, 0.05, br * 1.05), iron, b1 + 0.09, by + y * br, -br * 0.22);
        S.handwheel(B, steel, b1 + 0.15, by, 0, br * 0.2, 0, Math.PI / 2);
        B.add(cyl(0.025, 0.025, 0.12, 8), steel, b1 + 0.12, by, 0, 0, 0, Math.PI / 2);
        // Chimney with a flared foot and a rolled lip; its mouth is open and black.
        const ch = H - by - br + 0.12, cxx = b1 - sbL * 0.52;
        B.add(S.turn([[0.36, 0], [0.24, 0.07], [0.175, 0.17], [0.19, ch * 0.75], [0.225, ch - 0.09], [0.27, ch - 0.07], [0.285, ch - 0.03], [0.265, ch], [0.19, ch], [0.17, ch - 0.12]], 22), iron, cxx, by + br - 0.05, 0);
        B.add(cyl(0.18, 0.18, 0.02, 16), soot, cxx, by + br + ch - 0.15, 0);
        // Steam dome, safety valves and whistle in brass, a sandbox, and the handrail with its stanchions.
        B.add(S.turn([[0.36, -0.06], [0.3, 0.02], [0.27, 0.08], [0.265, 0.24], [0.23, 0.35], [0.14, 0.42], [0, 0.44]], 24), brass, b0 + bl * 0.42, by + br - 0.03, 0);
        if (bl > 2.4) B.add(S.turn([[0.26, -0.08], [0.22, 0.02], [0.215, 0.18], [0.17, 0.26], [0.05, 0.29], [0, 0.29]], 20), black, b0 + bl * 0.64, by + br - 0.03, 0);
        for (const z of [-0.07, 0.07]) B.add(S.turn([[0.05, 0], [0.045, 0.14], [0.06, 0.15], [0.06, 0.18], [0.02, 0.2], [0, 0.26]], 12), brass, b0 + 0.28, by + br - 0.01, z);
        B.add(S.turn([[0.018, 0], [0.018, 0.12], [0.034, 0.13], [0.034, 0.24], [0, 0.26]], 10), brass, b0 + 0.12, by + br - 0.01, 0.16);
        for (const z of [-1, 1]) {
          const hz = z * (br * 0.86 + 0.06), hy = by + br * 0.5;
          tube(steel, [b0 + 0.05, hy, hz], [b1 - 0.02, hy, hz], 0.015);
          for (let i = 0; i <= 4; i++) { const x = b0 + 0.15 + (i * (bl - 0.3)) / 4; tube(steel, [x, hy - 0.03, hz - z * 0.09], [x, hy, hz], 0.01); B.add(S.rivet, steel, x, hy, hz, z * Math.PI / 2, 0, 0, 1.5, 1.5, 1.5); }
          // Injector pipework curling down off the boiler.
          tube(flat(0x7a4a2c, 0, 0.45, 0.6), [b0 + 0.18, 1.1, z * (br + 0.07)], [b0 + 0.18, by, z * (br + 0.05)], 0.022);
          tube(flat(0x7a4a2c, 0, 0.45, 0.6), [b0 + 0.18, by, z * (br + 0.05)], [b0 + bl * 0.55, by + 0.02, z * (br + 0.05)], 0.022);
          S.pipe(B, flat(0x7a4a2c, 0, 0.45, 0.6), [b0 + bl * 0.55, by + 0.02, z * (br + 0.05)], [b0 + bl * 0.55 + 0.01, by + 0.02, z * (br - 0.02)], 0.03);
        }
        // Cab: panelled sides with an open window either side, beading, a number plate and a curved roof.
        const ch0 = H - 1.3;
        B.add(box(cab, ch0, d, 1.6), black, back + cab / 2, 1.09 + ch0 / 2, 0);
        for (const s of [-1, 1]) {
          B.add(box(cab * 0.55, 0.62, 0.03), glow(0x14100c), back + cab / 2, H - 0.85, s * (d / 2 + 0.004));
          const zz = s * (d / 2 + 0.018), ww = cab * 0.55;
          for (const e of [-1, 1]) { B.add(box(0.045, 0.72, 0.04), brass, back + cab / 2 + e * (ww / 2 + 0.01), H - 0.85, zz); B.add(box(ww + 0.06, 0.045, 0.04), brass, back + cab / 2, H - 0.85 + e * 0.335, zz); }
          B.add(box(0.03, 0.62, 0.03), iron, back + cab / 2, H - 0.85, zz);
          B.add(box(cab * 0.62, 0.045, 0.1), mat('pineDark'), back + cab / 2, H - 1.23, s * (d / 2 + 0.03));
          // Lined-out panel and an oval works plate under the window.
          for (const e of [-1, 1]) { B.add(box(cab * 0.78, 0.016, 0.008), brass, back + cab / 2, 1.42 + e * 0.23, s * (d / 2 + 0.004)); B.add(box(0.016, 0.46, 0.008), brass, back + cab / 2 + e * cab * 0.39, 1.42, s * (d / 2 + 0.004)); }
          B.add(cyl(0.15, 0.15, 0.02, 20), brass, back + cab / 2, 1.42, s * (d / 2 + 0.008), Math.PI / 2, 0, 0, 1.3, 1, 0.75);
          B.add(cyl(0.13, 0.13, 0.024, 20), red, back + cab / 2, 1.42, s * (d / 2 + 0.009), Math.PI / 2, 0, 0, 1.32, 1, 0.72);
          rivets(iron, back + 0.05, 1.15, zz - s * 0.012, back + 0.05, H - 0.3, zz - s * 0.012, 0.13, s * Math.PI / 2);
          rivets(iron, back + cab - 0.05, 1.15, zz - s * 0.012, back + cab - 0.05, H - 0.3, zz - s * 0.012, 0.13, s * Math.PI / 2);
          tube(steel, [back + 0.02, 1.2, s * (d / 2 + 0.05)], [back + 0.02, 2.2, s * (d / 2 + 0.05)], 0.014);
          // Round spectacle windows looking out along the boiler.
          B.add(cyl(0.14, 0.14, 0.03, 18), glow(0x2a1c0c), back + cab + 0.005, H - 0.62, s * d * 0.34, 0, 0, Math.PI / 2);
          B.add(new THREE.TorusGeometry(0.145, 0.018, 8, 20), brass, back + cab + 0.02, H - 0.62, s * d * 0.34, 0, Math.PI / 2);
        }
        const rr = d * 0.95, half = Math.asin((d / 2 + 0.1) / rr);
        B.add(new THREE.CylinderGeometry(rr, rr, cab + 0.3, 18, 1, true, -half, half * 2).rotateX(Math.PI / 2).rotateY(Math.PI / 2).rotateX(0), kit.mat('metalRust'), back + cab / 2, H - 0.05 - rr, 0);
        B.add(box(cab + 0.28, 0.05, d + 0.16, 2), mat('metalRust'), back + cab / 2, H - 0.2, 0);
        for (const s of [-1, 1]) tube(iron, [back - 0.14, H - 0.17, s * (d / 2 + 0.09)], [back + cab + 0.15, H - 0.17, s * (d / 2 + 0.09)], 0.022);
        // Buffer beams front and back: red, riveted, with buffers, coupling and a vacuum pipe.
        for (const s of [-1, 1]) {
          const bx = s > 0 ? front - 0.02 : back + 0.02;
          B.add(box(0.12, 0.4, d + 0.06), red, bx, 0.92, 0);
          for (const z of [-d * 0.42, d * 0.42]) rivets(iron, bx + s * 0.062, 0.78, z, bx + s * 0.062, 1.06, z, 0.09, 0, -s * Math.PI / 2);
          for (const z of [-d * 0.3, d * 0.3]) buffer(bx + s * 0.05, 0.92, z, s);
          coupling(bx + s * 0.05, 0.9, s);
          B.add(new THREE.TorusGeometry(0.09, 0.024, 8, 12, Math.PI), oily, bx + s * 0.09, 1.16, d * 0.16, 0, 0, 0);
          tube(oily, [bx + s * 0.01, 0.8, d * 0.16], [bx + s * 0.01, 1.16, d * 0.16], 0.024);
        }
        // Headlamp: a proper lantern on its bracket.
        const lx = b1 + 0.02, ly = by + br * 0.86;
        B.add(box(0.05, 0.16, 0.05), iron, lx - 0.04, ly - 0.05, 0);
        B.add(cyl(0.13, 0.13, 0.22, 18), brass, lx + 0.04, ly + 0.1, 0, 0, 0, Math.PI / 2);
        B.add(cyl(0.15, 0.14, 0.04, 18), brass, lx + 0.16, ly + 0.1, 0, 0, 0, -Math.PI / 2);
        B.add(cyl(0.05, 0.07, 0.08, 10), iron, lx + 0.03, ly + 0.26, 0);
        B.add(sphere, glow(0xffd48a), lx + 0.16, ly + 0.1, 0, 0, 0, 0, 0.05, 0.115, 0.115);
      },
      coal(w, d, H, r) {
        // Bunker of old sleepers and boards, bulging a little, held by stakes and tie bars.
        const long = w > d, L = long ? w : d, T = long ? d : w, ry = long ? 0 : Math.PI / 2;
        const put = (g, m, u, y, v, a, tilt) => B.add(g, m, long ? u : v, y, long ? v : -u, 0, ry + (a || 0), tilt || 0);
        for (const s of [-1, 1]) {
          for (let k = 0; k < 4; k++) put(S.board(L - r() * 0.05, 0.235, 0.05, r, 1.1), mat('pineDark'), (r() - 0.5) * 0.04, 0.125 + k * 0.245, s * (T / 2 - 0.075 + (r() - 0.5) * 0.012), 0, (r() - 0.5) * 0.008);
          for (let k = 0; k < 4; k++) put(S.board(T - 0.1, 0.235, 0.05, r, 1.1), mat('pineDark'), s * (L / 2 - 0.035), 0.125 + k * 0.245, 0, Math.PI / 2);
          const n = Math.max(2, Math.round(L / 0.95));
          for (let i = 0; i <= n; i++) put(box(0.09, 1.1 + r() * 0.1, 0.06), iron, -L / 2 + 0.08 + (i * (L - 0.16)) / n, 0.54, s * (T / 2 - 0.02));
        }
        B.add(box(w - 0.2, 0.9, d - 0.2, 1.3), mat('coal'), 0, 0.46, 0);
        B.add(S.heap(w - 0.18, d - 0.18, 0.86, H, Math.round(w * 90 + d * 7), false, 0.9), mat('coal'), 0, 0, 0);
        for (let i = 0; i < 26; i++) {
          const u = (r() - 0.5) * (w - 0.3), v = (r() - 0.5) * (d - 0.3), a = (2 * u) / (w - 0.18), b = (2 * v) / (d - 0.18), k = Math.pow((1 - Math.pow(Math.abs(a), 2.6)) * (1 - Math.pow(Math.abs(b), 2.6)), 0.6), q = 0.05 + r() * 0.07;
          B.add(S.lump(i), mat('coal'), u, 0.86 + (H - 0.86) * k * 0.97, v, r() * 3, r() * 3, 0, q, q * 0.8, q);
        }
        for (let i = 0; i < 12; i++) { const s = r() < 0.5 ? -1 : 1, q = 0.03 + r() * 0.05; put(S.lump(i), mat('coal'), (r() - 0.5) * L, q * 0.6, s * (T / 2 + 0.03 + r() * 0.16), r() * 3); B.add(S.lump(i), mat('coal'), 0, -5, 0, 0, 0, 0, 0.001, 0.001, 0.001); }
      },
      coalRound(R, H, r) {
        // A tip of loose coal at its own slope, with lumps rolled down round the foot and a shovel left in it.
        B.add(S.heap(R * 2.06, R * 2.06, 0, H, Math.round(R * 1000), true, 0.9), mat('coal'), 0, 0, 0);
        for (let i = 0; i < 54; i++) {
          const a = r() * TAU, k = Math.pow(r(), 0.6), q = 0.04 + r() * 0.09;
          B.add(S.lump(i), mat('coal'), Math.cos(a) * R * k * 1.05, H * Math.pow(Math.max(0, 1 - k), 0.72) * 0.96 + q * 0.4, Math.sin(a) * R * k * 1.05, r() * 3, r() * 3, 0, q, q * 0.8, q);
        }
        const a = r() * TAU, c = Math.cos(a), s = Math.sin(a);
        B.add(cyl(0.016, 0.018, 0.9, 8), mat('pine'), c * R * 0.86, 0.75, s * R * 0.86, 0.35 * s, 0, -0.35 * c);
        B.add(box(0.2, 0.26, 0.02), steel, c * R * 0.7, 0.3, s * R * 0.7, 0.35 * s, -a + Math.PI / 2, 0);
      },
      tankRound(R, H) {
        if (R < 1.35) {
          // Riveted iron storage tank on a brick plinth: dished lid, manhole, sight glass, valve and ladder.
          B.add(cyl(R * 1.0, R * 1.02, 0.16, 26, 1), mat('concrete'), 0, 0.08, 0);
          B.add(cyl(R * 0.96, R * 0.96, H - 0.2, 32, 1.8), mat('metalRust'), 0, H / 2 + 0.05, 0);
          for (const y of [0.24, H * 0.36, H * 0.68, H - 0.1]) {
            B.add(cyl(R * 0.975, R * 0.975, 0.11, 32), iron, 0, y, 0);
            const n = Math.round(R * 34);
            for (const e of [-0.032, 0.032]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU; B.add(S.rivet, iron, Math.cos(a) * R * 0.975, y + e, Math.sin(a) * R * 0.975, 0, -a, -Math.PI / 2, 0.8, 0.8, 0.8); }
          }
          B.add(S.turn([[R * 0.96, 0], [R * 0.85, R * 0.14], [R * 0.6, R * 0.25], [R * 0.3, R * 0.31], [0, R * 0.33]], 32, 1.6), mat('metalRust'), 0, H - 0.06, 0);
          B.add(cyl(R * 0.3, R * 0.3, 0.1, 18), iron, 0, H + R * 0.29, 0);
          S.bolts(B, steel, 0, H + R * 0.29 + 0.055, 0, R * 0.24, 8, 'y');
          // Ladder up the back, pipe and wheel valve at the front.
          for (const z of [-0.17, 0.17]) S.pipe(B, steel, [-R * 0.99 - 0.06, 0.1, z], [-R * 0.99 - 0.06, H + 0.1, z], 0.016, { flange: false });
          for (let y = 0.35; y < H; y += 0.3) S.pipe(B, steel, [-R * 0.99 - 0.06, y, -0.17], [-R * 0.99 - 0.06, y, 0.17], 0.012, { flange: false });
          S.pipe(B, iron, [R * 0.9, 0.45, 0], [R + 0.16, 0.45, 0], 0.055);
          S.pipe(B, iron, [R + 0.14, 0.5, 0], [R + 0.14, 0.02, 0], 0.055, { flange: false });
          B.add(cyl(0.03, 0.03, 0.2, 8), steel, R + 0.08, 0.6, 0);
          S.handwheel(B, mat('metalRed'), R + 0.08, 0.7, 0, 0.09, Math.PI / 2, 0);
          S.gauge(B, 0, H * 0.52, R * 0.98, 0.09, 0, brass);
          return;
        }
        // Water tower: brick pump house, iron legs and a timber tank.
        B.add(cyl(R, R, H, 32, 2), mat('brick'), 0, H / 2, 0);
        B.add(cyl(R + 0.05, R + 0.07, 0.3, 32, 1.5), mat('concrete'), 0, 0.15, 0);
        B.add(S.turn([[R - 0.02, 0], [R + 0.12, 0.05], [R + 0.12, 0.13], [R + 0.04, 0.18], [0, 0.2]], 32, 1.5), mat('concrete'), 0, H - 0.02, 0);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          B.add(box(0.14, 1.6, 0.14), iron, Math.cos(a) * R * 0.75, H + 0.95, Math.sin(a) * R * 0.75, 0, -a);
          B.add(box(0.26, 0.04, 0.26), iron, Math.cos(a) * R * 0.75, H + 0.2, Math.sin(a) * R * 0.75, 0, -a);
          for (const e of [-1, 1]) B.add(box(0.05, 2.0, 0.03), iron, Math.cos(a + 0.52) * R * 0.66, H + 0.95, Math.sin(a + 0.52) * R * 0.66, 0, -a - 0.52 + Math.PI / 2, e * 0.72);
          B.add(cyl(0.05, 0.05, 0.03, 10), steel, Math.cos(a + 0.52) * R * 0.68, H + 0.95, Math.sin(a + 0.52) * R * 0.68, Math.PI / 2, 0, a + 0.52 + Math.PI / 2);
        }
        // Tank floor on joists, staves held by hoops with their tightening lugs.
        B.add(cyl(R * 1.14, R * 1.14, 0.1, 32), mat('pineDark'), 0, H + 1.72, 0);
        for (let i = -3; i <= 3; i++) { const l = 2 * Math.sqrt(Math.max(0.1, R * R * 1.25 - (i * R * 0.3) * (i * R * 0.3))); B.add(box(l, 0.14, 0.1, 1), mat('pineDark'), 0, H + 1.64, i * R * 0.3); }
        B.add(cyl(R * 1.12, R * 1.05, 2.3, 32, 1.6), mat('plankBrown'), 0, H + 2.9, 0);
        [H + 1.95, H + 2.35, H + 2.9, H + 3.45, H + 3.95].forEach((y, i) => {
          const rh = R * (1.05 + 0.07 * ((y - H - 1.75) / 2.3)) + 0.015;
          B.add(new THREE.TorusGeometry(rh, 0.022, 6, 40), iron, 0, y, 0, Math.PI / 2, 0, 0, 1, 1, 1.8);
          B.add(box(0.14, 0.07, 0.08), iron, Math.cos(i * 0.9) * (rh + 0.03), y, Math.sin(i * 0.9) * (rh + 0.03), 0, -i * 0.9 + Math.PI / 2);
        });
        B.add(cyl(0.12, R * 1.25, 1.0, 32, 1.4), mat('roof'), 0, H + 4.55, 0);
        B.add(S.turn([[0.16, 0], [0.12, 0.08], [0.05, 0.14], [0.05, 0.24], [0.09, 0.3], [0.05, 0.38], [0, 0.42]], 12), iron, 0, H + 5.0, 0);
        S.pipe(B, steel, [R + 0.14, 0, 0], [R + 0.14, H + 1.9, 0], 0.08);
        for (const y of [H * 0.35, H * 0.8]) B.add(box(0.2, 0.05, 0.26), iron, R + 0.08, y, 0);
        for (const z of [-0.2, 0.2]) S.pipe(B, iron, [-R * 1.1 - 0.12, H, z], [-R * 1.16 - 0.12, H + 4.1, z], 0.018, { flange: false });
        for (let y = H + 0.3; y < H + 4; y += 0.32) S.pipe(B, iron, [-R * 1.13 - 0.12, y, -0.2], [-R * 1.13 - 0.12, y, 0.2], 0.014, { flange: false });
      },
      cabin(w, d, H, r) {
        if (Math.min(w, d) <= 0.85) {
          // Timber partition with windows.
          const long = w >= d, L = long ? w : d, T = long ? d : w, ry = long ? 0 : Math.PI / 2;
          const part = (lw, lh, lt, u, y, m, tile) => B.add(box(lw, lh, lt, tile), m, long ? u : 0, y, long ? 0 : u, 0, ry);
          part(L, 1.15, T, 0, 0.575, mat('brick'), 2);
          part(L, H - 1.15, T * 0.8, 0, 1.15 + (H - 1.15) / 2, mat('plankGreen'), 1.4);
          part(L + 0.1, 0.12, T + 0.1, 0, H + 0.06, iron);
          const n = Math.max(1, Math.floor(L / 1.3));
          for (let i = 0; i < n; i++) {
            const u = ((i + 0.5) / n - 0.5) * L;
            part(0.72, 0.62, T * 0.8 + 0.04, u, 1.85, lit('window'), 0);
            frame(part, u, 1.85, 0.72, 0.62, T * 0.8 + 0.08, r);
          }
          return;
        }
        const eave = H * 0.86;
        B.add(box(w, 1.1, d, 2), mat('brick'), 0, 0.55, 0);
        B.add(box(w, eave - 1.1, d, 1.4), mat('plankGreen'), 0, 1.1 + (eave - 1.1) / 2, 0);
        for (const s of [-1, 1]) {
          B.add(box(w * 0.66, 0.66, 0.04), lit('window'), 0, 1.8, s * (d / 2 + 0.01));
          B.add(box(0.04, 0.66, d * 0.6), lit('window'), s * (w / 2 + 0.01), 1.8, 0);
          frame((lw, lh, lt, u, y, m) => B.add(box(lw, lh, lt), m, u, y, s * (d / 2 + 0.02)), 0, 1.8, w * 0.66, 0.66, 0.06, r);
          frame((lw, lh, lt, u, y, m) => B.add(box(lw, lh, lt), m, s * (w / 2 + 0.02), y, u, 0, Math.PI / 2), 0, 1.8, d * 0.6, 0.66, 0.06, r);
          B.add(box(w + 0.3, 0.09, d / 2 + 0.28, 1.2), mat('roof'), 0, eave + 0.24, (s * d) / 4, s * 0.45);
        }
        const trim = mat('pine');
        for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) B.add(S.board(eave, 0.1, 0.1, r), trim, x, eave / 2, z, 0, 0, Math.PI / 2);
        // Sill band over the brickwork, fascia and gutter along the eaves, barge boards up the gables, a ridge cap.
        for (const s of [-1, 1]) {
          B.add(S.board(w + 0.08, 0.07, 0.07, r), trim, 0, 1.12, s * (d / 2 + 0.015));
          B.add(S.board(d + 0.08, 0.07, 0.07, r), trim, s * (w / 2 + 0.015), 1.12, 0, 0, Math.PI / 2);
          B.add(cyl(0.05, 0.05, w + 0.36, 10), iron, 0, eave + 0.05, s * (d / 2 + 0.25), 0, 0, Math.PI / 2);
          B.add(cyl(0.03, 0.03, eave, 8), iron, s * (w / 2 + 0.05), eave / 2, s * (d / 2 + 0.09));
          for (const e of [-1, 1]) B.add(box(0.035, 0.13, d / 2 + 0.32), trim, e * (w / 2 + 0.16), eave + 0.23, (s * d) / 4, s * 0.45);
        }
        B.add(cyl(0.06, 0.06, w + 0.34, 10), iron, 0, eave + 0.24 + d * 0.125, 0, 0, 0, Math.PI / 2);
        B.add(box(w - 0.04, 0.34, d * 0.42, 1.4), mat('plankGreen'), 0, eave + 0.17, 0);
        // Chimney stack, black with a century of soot, a pot leaning on it.
        B.add(box(0.28, 0.8, 0.28, 2), mat('brick'), w * 0.22, eave + 0.55, 0);
        B.add(box(0.34, 0.08, 0.34), soot, w * 0.22, eave + 0.98, 0);
        B.add(cyl(0.06, 0.075, 0.26, 8), soot, w * 0.22 + 0.03, eave + 1.14, 0.02, 0.08, 0, 0.12);
      },
      machine(w, d, H) {
        const y0 = 0.2, bh = H * 0.62, top = y0 + bh, red = mat('metalRed');
        B.add(box(w + 0.08, 0.2, d + 0.08, 1), mat('concrete'), 0, 0.1, 0);
        B.add(box(w - 0.02, 0.1, d - 0.02, 1.4), mat('metalBlack'), 0, y0 + 0.05, 0);
        B.add(box(w - 0.07, bh - 0.05, d - 0.07, 1.4), mat('metalGrey'), 0, y0 + bh / 2, 0);
        // Cast frame: corner posts and a heavy top plate with its holding-down bolts.
        for (const x of [-1, 1]) for (const z of [-1, 1]) {
          B.add(box(0.09, bh, 0.09), mat('metalBlack'), x * (w / 2 - 0.045), y0 + bh / 2, z * (d / 2 - 0.045));
          B.add(S.bolt, steel, x * (w / 2 - 0.06), top + 0.05, z * (d / 2 - 0.06), 0, 0, 0, 1.6, 1.6, 1.6);
        }
        B.add(box(w, 0.07, d, 1.4), mat('metalBlack'), 0, top + 0.01, 0);
        // Drum on top in its saddles, with end covers and a flanged pipe out.
        const dr = d * 0.27, dy = top + 0.06 + dr, dl = w * 0.66;
        B.add(cyl(dr, dr, dl, 26, 1.2), mat('metalRust'), 0, dy, 0, 0, 0, Math.PI / 2);
        for (const e of [-1, 1]) {
          B.add(cyl(dr * 1.12, dr * 1.12, 0.05, 26), iron, e * dl / 2, dy, 0, 0, 0, Math.PI / 2);
          B.add(S.turn([[dr * 0.98, 0], [dr * 0.8, dr * 0.18], [dr * 0.4, dr * 0.3], [0, dr * 0.33]], 24), mat('metalRust'), e * (dl / 2 + 0.02), dy, 0, 0, 0, -e * Math.PI / 2);
          S.bolts(B, steel, e * (dl / 2 + 0.03), dy, 0, dr * 1.03, 10, 'x', e);
          B.add(box(0.1, dr * 0.9, d * 0.5), iron, e * dl * 0.3, top + dr * 0.42, 0);
          B.add(cyl(dr * 1.03, dr * 1.03, 0.04, 26), iron, e * dl * 0.3, dy, 0, 0, 0, Math.PI / 2);
        }
        S.gauge(B, 0, dy + dr * 0.5, dr * 0.98, 0.07, 0, brass);
        for (const s of [-1, 1]) {
          const z = s * (d / 2 + 0.035), R = Math.min(0.5, bh * 0.36), wx = -w * 0.2, wy = y0 + bh * 0.52;
          // Belt wheel on its shaft.
          S.wheel(B, wx, wy, z + s * 0.03, R, s, { rim: iron, hub: steel, spokes: 6, flange: false, wide: 0.07, thin: 0.86, turn: 0.2 });
          // Inspection plate, louvres, nameplate and a pair of tell-tale lamps.
          const pw = w * 0.36, px = w * 0.24;
          B.add(box(pw, bh * 0.44, 0.022), mat('metalGrey'), px, y0 + bh * 0.68, z - s * 0.025);
          for (const e of [-1, 1]) for (const f of [-1, 1]) B.add(S.bolt, steel, px + e * (pw / 2 - 0.03), y0 + bh * 0.68 + f * (bh * 0.22 - 0.03), z - s * 0.01, s * Math.PI / 2);
          B.add(box(pw * 0.5, 0.06, 0.008), brass, px, y0 + bh * 0.82, z - s * 0.01);
          for (let k = 0; k < 5; k++) B.add(box(pw * 0.8, 0.022, 0.03), iron, px, y0 + bh * 0.16 + k * 0.045, z - s * 0.025, s * 0.6);
          B.add(cyl(0.04, 0.045, 0.03, 12), brass, w * 0.28, H * 0.55, z - s * 0.012, Math.PI / 2);
          B.add(sphere, glow(0xff9d3c), w * 0.28, H * 0.55, z + s * 0.004, 0, 0, 0, 0.03, 0.03, 0.02);
          // Lever with a ball end.
          tube(steel, [w * 0.44, y0 + 0.16, z], [w * 0.42, y0 + 0.62, z + s * 0.08], 0.013);
          B.add(sphere, red, w * 0.42, y0 + 0.64, z + s * 0.085, 0, 0, 0, 0.032, 0.032, 0.032);
        }
        S.pipe(B, steel, [w * 0.36, top, 0], [w * 0.36, H * 1.07, 0], 0.055);
        S.handwheel(B, red, w * 0.36, H * 1.07 + 0.03, 0, 0.1, Math.PI / 2, 0);
        const cu = flat(0x7a4a2c, 0, 0.45, 0.6);
        tube(cu, [-w * 0.42, top, -d * 0.3], [-w * 0.42, dy, -d * 0.3], 0.018); tube(cu, [-w * 0.42, dy, -d * 0.3], [-w * 0.3, dy, -d * 0.2], 0.018);
      },
      machineRound(R, H) {
        // Upright riveted boiler: fire door and ash pit, gauges and a sight glass, manhole, flanged flue.
        const r0 = R * 0.92, copper = flat(0x7a4a2c, 0, 0.45, 0.6);
        B.add(cyl(R, R * 1.05, 0.2, 28, 1), mat('concrete'), 0, 0.1, 0);
        B.add(cyl(r0, r0, H - 0.3, 36, 1.4), mat('metalRust'), 0, 0.2 + (H - 0.3) / 2, 0);
        B.add(S.turn([[r0, 0], [r0 * 0.96, R * 0.12], [r0 * 0.8, R * 0.26], [r0 * 0.5, R * 0.36], [0.17, R * 0.4]], 36, 1.4), mat('metalRust'), 0, H - 0.1, 0);
        for (const y of [0.32, H * 0.42, H * 0.74, H - 0.14]) {
          B.add(cyl(r0 + 0.02, r0 + 0.02, 0.12, 36), iron, 0, y, 0);
          const n = Math.round(R * 30);
          for (const e of [-0.035, 0.035]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU; B.add(S.rivet, iron, Math.cos(a) * (r0 + 0.02), y + e, Math.sin(a) * (r0 + 0.02), 0, -a, -Math.PI / 2, 0.8, 0.8, 0.8); }
        }
        // One lap seam up the side.
        for (let y = 0.45; y < H - 0.2; y += 0.09) B.add(S.rivet, iron, r0 * Math.cos(2.2), y, r0 * Math.sin(2.2), 0, -2.2, -Math.PI / 2, 0.8, 0.8, 0.8);
        // Flue with a flange, a damper lever and a stay ring.
        S.pipe(B, iron, [0, H + R * 0.22, 0], [0, H + 1.45, 0], 0.16);
        S.bolts(B, steel, 0, H + R * 0.22 + 0.075, 0, 0.22, 8, 'y');
        B.add(cyl(0.2, 0.2, 0.05, 16), iron, 0, H + 1.1, 0);
        // Fire door: cast frame, two hinged leaves with the glow round them, a latch, the ash pit under.
        const z = r0 + 0.02;
        B.add(box(0.56, 0.58, 0.1), iron, 0, 0.76, z - 0.02);
        B.add(box(0.36, 0.33, 0.02), glow(0xff7a22), 0, 0.8, z + 0.028);
        for (const e of [-1, 1]) {
          B.add(box(0.165, 0.3, 0.035), mat('metalBlack'), e * 0.09, 0.8, z + 0.045);
          for (const y of [0.71, 0.89]) { B.add(box(0.2, 0.03, 0.02), iron, e * 0.13, y, z + 0.068); B.add(cyl(0.018, 0.018, 0.06, 8), steel, e * 0.225, y, z + 0.055); }
          for (let k = 0; k < 3; k++) B.add(box(0.09, 0.012, 0.004), glow(0xff8a2a), e * 0.09, 0.76 + k * 0.04, z + 0.0635);
        }
        B.add(box(0.13, 0.025, 0.025), steel, 0, 0.8, z + 0.08);
        B.add(box(0.4, 0.09, 0.02), glow(0x7a2408), 0, 0.545, z + 0.024);
        for (let k = -3; k <= 3; k++) B.add(box(0.02, 0.1, 0.03), iron, k * 0.055, 0.545, z + 0.03);
        S.bolts(B, steel, 0, 0.76, z + 0.032, 0.32, 0, 'z');
        // Gauges on a copper line, the water glass beside them.
        S.gauge(B, -0.16, H * 0.6, r0 + 0.05, 0.09, 0, brass); S.gauge(B, 0.1, H * 0.62, r0 + 0.05, 0.065, 0, brass);
        tube(copper, [-0.16, H * 0.6, r0], [-0.16, H * 0.74, r0 + 0.03], 0.012); tube(copper, [0.1, H * 0.62, r0], [0.1, H * 0.74, r0 + 0.03], 0.012);
        tube(flat(0x9fb4b0, 0, 0.2), [0.3, H * 0.5, r0 * 0.97 + 0.06], [0.3, H * 0.68, r0 * 0.97 + 0.06], 0.016);
        for (const y of [H * 0.49, H * 0.69]) B.add(cyl(0.026, 0.026, 0.05, 10), brass, 0.3, y, r0 * 0.97 + 0.06);
        // Steam main away over the shoulder, with its stop valve.
        const a = 2.6, c = Math.cos(a), s = Math.sin(a);
        S.pipe(B, copper, [c * r0 * 0.9, H * 0.86, s * r0 * 0.9], [c * (r0 + 0.13), H * 0.86, s * (r0 + 0.13)], 0.045);
        S.pipe(B, copper, [c * (r0 + 0.12), H * 0.88, s * (r0 + 0.12)], [c * (r0 + 0.12), 0.1, s * (r0 + 0.12)], 0.045, { flange: false });
        S.handwheel(B, mat('metalRed'), c * (r0 + 0.2), 1.2, s * (r0 + 0.2), 0.11, 0, -a + Math.PI / 2);
      },
      sleepers(w, d, H, r) {
        const long = w >= d, L = long ? w : d, T = long ? d : w, ry = long ? 0 : Math.PI / 2;
        const layers = 4, lh = H / layers, n = Math.max(2, Math.round(T / 0.27));
        const put = (g, m, u, y, v, tilt, a) => B.add(g, m, long ? u : v, y, long ? v : -u, 0, ry + (a || 0), tilt || 0);
        // Creosoted baulks, no two quite the same length; the chairs' bolts and marks still show on the top ones.
        for (let k = 0; k < layers; k++) {
          for (let i = 0; i < n; i++) {
            if (k === layers - 1 && i === n - 1 && n > 3) continue;
            const off = ((i + 0.5) / n - 0.5) * T, slide = (r() - 0.5) * 0.14, len = L - 0.1 - r() * 0.1;
            put(S.board(len, lh - 0.012, T / n - 0.02 - r() * 0.02, r, 0.9), mat('sleeper'), slide, lh * (k + 0.5), off, (r() - 0.5) * 0.006, (r() - 0.5) * 0.012);
            if (k === layers - 1) for (const e of [-1, 1]) {
              put(box(0.2, 0.012, 0.12), mat('metalRust'), slide + e * len * 0.29, H - 0.002, off);
              for (const q of [-1, 1]) put(S.bolt, iron, slide + e * len * 0.29 + q * 0.07, H + 0.008, off + q * 0.03);
            }
          }
        }
        // Steel bands round the stack.
        for (const e of [-1, 1]) for (const s of [-1, 1]) put(box(0.04, H, 0.006), mat('metalRust'), e * L * 0.18, H / 2, s * (T / 2 + 0.002));
      },
      sandbag(w, d, H, r) {
        const long = w >= d, L = long ? w : d, T = long ? d : w;
        const layers = 3, lh = H / layers, n = Math.max(2, Math.round(L / 0.56)), step = L / n;
        for (let k = 0; k < layers; k++) {
          for (let i = 0; i < n + (k % 2); i++) {
            let u = -L / 2 + (i + 0.5 - (k % 2) * 0.5) * step, len = step * 1.05;
            // Half bags turn the corner at the ends of every other course.
            if (Math.abs(u) > L / 2 - 0.12) { u -= Math.sign(u) * step * 0.24; len = step * 0.56; }
            const ry = (long ? 0 : Math.PI / 2) + (r() - 0.5) * 0.12, sk = Math.floor(r() * 4);
            for (const v of T > 0.55 ? [-1, 1] : [0]) {
              const vv = v * T * 0.25 + (r() - 0.5) * 0.04;
              B.add(S.sack(sk), mat('sandbag'), long ? u : vv, lh * (k + 0.5), long ? vv : u, (r() - 0.5) * 0.08, ry, (r() - 0.5) * 0.05, len, lh * 1.2, T * (v ? 0.54 : 0.98));
              // The tied neck sticking out of an end here and there.
              if (r() < 0.4) B.add(cyl(0.02, 0.045, 0.07, 7), mat('sandbag'), long ? u + len * 0.47 : vv, lh * (k + 0.5), long ? vv : u - len * 0.47, 0, ry, -Math.PI / 2 + (r() - 0.5) * 0.4);
            }
          }
        }
      },
      bench(w, d, H, r) {
        // Fitter's bench: thick boards on a braced frame, a vice, a drawer, a shelf, and work left lying about.
        const n = Math.max(3, Math.round(d / 0.17)), bw = d / n;
        for (let i = 0; i < n; i++) B.add(S.board(w, 0.07, bw - 0.006, r), mat('pineDark'), (r() - 0.5) * 0.02, H - 0.035, (i - (n - 1) / 2) * bw, 0, (r() - 0.5) * 0.004);
        for (const s of [-1, 1]) B.add(S.board(w - 0.1, 0.1, 0.035, r), mat('pineDark'), 0, H - 0.12, s * (d / 2 - 0.05));
        for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) {
          for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) B.add(S.board(H - 0.07, 0.09, 0.09, r), mat('pineDark'), x, (H - 0.07) / 2, z, 0, 0, Math.PI / 2);
          B.add(S.board(d - 0.2, 0.07, 0.05, r), mat('pineDark'), x, 0.2, 0, 0, Math.PI / 2);
        }
        for (let i = 0; i < 3; i++) B.add(S.board(w - 0.06, 0.025, (d - 0.12) / 3 - 0.01, r), mat('pine'), 0, 0.25, (i - 1) * (d - 0.12) / 3);
        for (const s of [-1, 1]) {
          B.add(box(0.46, 0.12, 0.02), mat('pine'), w * 0.18, H - 0.13, s * (d / 2 - 0.025));
          B.add(cyl(0.018, 0.022, 0.03, 10), iron, w * 0.18, H - 0.13, s * (d / 2 - 0.002), Math.PI / 2);
        }
        // Vice: base, fixed and sliding jaws, screw and tommy bar.
        const vx = -w * 0.32, vz = d * 0.12;
        B.add(cyl(0.075, 0.09, 0.04, 14), iron, vx, H + 0.02, vz);
        B.add(box(0.1, 0.1, 0.13), mat('metalBlack'), vx, H + 0.09, vz);
        B.add(box(0.13, 0.06, 0.04), steel, vx, H + 0.155, vz + 0.045); B.add(box(0.13, 0.12, 0.045), mat('metalBlack'), vx, H + 0.12, vz + 0.13);
        tube(steel, [vx, H + 0.08, vz], [vx, H + 0.08, vz + 0.24], 0.014); tube(steel, [vx - 0.08, H + 0.08, vz + 0.23], [vx + 0.08, H + 0.08, vz + 0.23], 0.007);
        // Open toolbox, a mallet, spanner, oil can and a tin of rag.
        const tx = w * 0.26, red = mat('metalRed');
        B.add(box(0.36, 0.015, 0.18), red, tx, H + 0.01, 0);
        for (const s of [-1, 1]) { B.add(box(0.36, 0.13, 0.012), red, tx, H + 0.07, s * 0.09); B.add(box(0.012, 0.13, 0.18), red, tx + s * 0.18, H + 0.07, 0); B.add(box(0.02, 0.1, 0.03), iron, tx + s * 0.17, H + 0.17, 0); }
        tube(steel, [tx - 0.17, H + 0.21, 0], [tx + 0.17, H + 0.21, 0], 0.011);
        for (let i = 0; i < 4; i++) tube(i % 2 ? steel : mat('pine'), [tx - 0.13 + i * 0.03, H + 0.05, -0.05 + i * 0.03], [tx + 0.1, H + 0.1 + i * 0.012, -0.04 + i * 0.03], 0.011);
        B.add(cyl(0.013, 0.015, 0.3, 8), mat('pine'), -w * 0.04, H + 0.025, -d * 0.18, Math.PI / 2, 0, 1.1);
        B.add(box(0.07, 0.07, 0.13, 0.4), mat('pineDark'), -w * 0.04 + 0.13, H + 0.035, -d * 0.18 - 0.065, 0, 0.45);
        B.add(box(0.24, 0.012, 0.028), steel, 0.02, H + 0.008, d * 0.22, 0, 0.5);
        B.add(S.turn([[0, 0], [0.05, 0], [0.05, 0.05], [0.012, 0.1], [0.008, 0.12]], 14), brass, -w * 0.12, H, -d * 0.1); tube(brass, [-w * 0.12, H + 0.11, -d * 0.1], [-w * 0.12 + 0.12, H + 0.17, -d * 0.1], 0.004);
        B.add(cyl(0.055, 0.05, 0.12, 14), steel, w * 0.44, H + 0.06, -d * 0.22);
      },
      flatbed(w, d, H) {
        const long = w >= d, L = long ? w : d, T = long ? d : w, ry = long ? 0 : Math.PI / 2, r = RH.rng(Math.round(L * 100));
        const put = (g, m, u, y, v, a, tilt) => B.add(g, m, long ? u : v, y, long ? v : -u, 0, ry + (a || 0), tilt || 0);
        // Deck of boards laid across, an iron edge round them, one board gone.
        const n = Math.round(L / 0.2), bw = L / n, gone = Math.floor(n * 0.7);
        for (let i = 0; i < n; i++) if (i !== gone) put(S.board(T - 0.04, 0.05, bw - 0.008, r), mat('pineDark'), -L / 2 + (i + 0.5) * bw, H - 0.025, 0, Math.PI / 2, (r() - 0.5) * 0.006);
        for (const s of [-1, 1]) {
          put(box(L, 0.11, 0.035), iron, 0, H - 0.06, s * (T / 2 - 0.0175)); put(box(0.035, 0.11, T), iron, s * (L / 2 - 0.0175), H - 0.06, 0);
          put(box(L - 0.12, 0.15, 0.08), mat('metalBlack'), 0, H - 0.16, s * T * 0.26);
          for (let u = -L / 2 + 0.2; u < L / 2; u += 0.42) put(S.bolt, iron, u, H - 0.05, s * (T / 2 + 0.004), 0);
        }
        for (const u of [-L / 2 + 0.45, L / 2 - 0.45]) {
          put(box(0.09, 0.09, T - 0.1), oily, u, 0.29, 0);
          for (const s of [-1, 1]) {
            const v = s * (T / 2 - 0.1), R = 0.28, x = long ? u : v, z = long ? v : -u;
            if (long) S.wheel(B, x, R, z, R, s, { rim: tyre, hub: oily, spokes: 6, wide: 0.1 });
            else { // the same wheel turned to face sideways
              B.add(S.turn([[R * 0.8, -0.05], [R * 1.08, -0.05], [R * 1.08, -0.03], [R, -0.015], [R, 0.05], [R * 0.8, 0.05], [R * 0.8, -0.05]], 24), tyre, x, R, z, 0, 0, -s * Math.PI / 2);
              for (let i = 0; i < 6; i++) B.add(cyl(0.012, 0.02, R * 0.72, 6), tyre, x, R + Math.cos(i * TAU / 6) * R * 0.48, z + Math.sin(i * TAU / 6) * R * 0.48, i * TAU / 6);
              B.add(cyl(0.05, 0.06, 0.13, 12), oily, x, R, z, 0, 0, Math.PI / 2);
            }
          }
        }
        // Stake pockets with a stake or two left in, and the pull bar.
        for (const e of [-1, 1]) for (const s of [-1, 1]) {
          put(box(0.12, 0.13, 0.09), steel, e * (L / 2 - 0.12), H - 0.05, s * (T / 2 + 0.005));
          if (e * s > 0) put(S.board(0.42, 0.06, 0.05, r), mat('pine'), e * (L / 2 - 0.12), H + 0.1, s * (T / 2 - 0.01), 0, Math.PI / 2);
        }
        put(new THREE.TorusGeometry(0.06, 0.013, 6, 14), steel, L / 2 + 0.05, H - 0.14, 0, 0, 0);
      },
      // Lamp standard; on: whether the bulb still works.
      post(on, r) {
        const lean = (r() - 0.5) * 0.05;
        // Cast column: a moulded foot, a fluted shaft, a ladder bar and a scroll carrying the arm.
        B.add(S.turn([[0.17, 0], [0.17, 0.06], [0.145, 0.09], [0.14, 0.34], [0.155, 0.37], [0.155, 0.41], [0.11, 0.47], [0.095, 0.56]], 18), iron, 0, 0, 0);
        S.bolts(B, iron, 0, 0.065, 0, 0.155, 0, 'y');
        B.add(box(0.12, 0.17, 0.02), mat('metalBlack'), 0, 0.215, 0.135);
        const shaft = new THREE.CylinderGeometry(0.062, 0.088, 2.85, 24, 1), sp = shaft.attributes.position;
        for (let i = 0; i < sp.count; i++) if (i % 2) { sp.setX(i, sp.getX(i) * 0.88); sp.setZ(i, sp.getZ(i) * 0.88); }
        shaft.computeVertexNormals();
        B.add(shaft, iron, 0, 1.94, 0, lean, 0, lean * 0.6);
        for (const y of [0.62, 1.9, 2.92]) B.add(S.turn([[0.07, -0.035], [0.1, -0.02], [0.105, 0], [0.1, 0.02], [0.07, 0.035]], 16), iron, 0, y, 0);
        B.add(S.turn([[0.07, 0], [0.085, 0.03], [0.05, 0.07], [0.03, 0.1], [0.05, 0.14], [0.035, 0.19], [0, 0.23]], 14), iron, 0, 3.35, 0);
        tube(iron, [-0.26, 2.78, 0], [0.26, 2.78, 0], 0.015);
        for (const e of [-1, 1]) B.add(sphere, iron, e * 0.27, 2.78, 0, 0, 0, 0, 0.026, 0.026, 0.026);
        tube(iron, [0, 3.27, 0], [0.42, 3.25, 0], 0.024);
        B.add(new THREE.TorusGeometry(0.15, 0.013, 6, 18, Math.PI * 1.5), iron, 0.17, 3.09, 0, 0, 0, Math.PI * 0.6);
        B.add(new THREE.TorusGeometry(0.055, 0.011, 6, 14), iron, 0.17, 3.12, 0);
        lampHead(on, 0.42, 3.06);
      },
      // Enamel shade on a drop, hung from a span wire.
      hanging(on, y) {
        B.add(cyl(0.008, 0.008, 0.5, 4), iron, 0, y + 0.25, 0);
        lampHead(on, 0, y - 0.12);
      },
    };
  }

  class World {
    constructor(THREE, arena) {
      // Each theme has its own world; a constructor may hand back a different object.
      if (arena.layout.theme === 'beach' && RH.BeachWorld) return new RH.BeachWorld(THREE, arena);
      if (arena.layout.theme === 'base' && RH.BaseWorld) return new RH.BaseWorld(THREE, arena);
      if (arena.layout.theme === 'plumb' && RH.PlumbWorld) return new RH.PlumbWorld(THREE, arena);
      if (arena.layout.theme === 'nimbus' && RH.NimbusWorld) return new RH.NimbusWorld(THREE, arena);
      if (arena.layout.theme === 'cinema' && RH.CinemaWorld) return new RH.CinemaWorld(THREE, arena);
      this.THREE = THREE;
      this.arena = arena;
      const kit = (this.kit = makeKit(THREE));
      const scene = (this.scene = new THREE.Scene());
      // Cold damp haze: near things read clearly, the far wall softens, the town beyond is a shape.
      scene.fog = new THREE.FogExp2(0x1a1f29, 0.019);
      scene.background = new THREE.Color(0x0b0e15);
      // View reads these: tone-mapping exposure, and a small scene baked into reflections.
      this.exposure = 1.2;
      // Smoke catches only a little of this light.
      scene.userData.smokeLight = 0.6;
      scene.userData.fxLight = 0.5;
      this.pickLamps();
      this.sky(kit);
      this.lights();
      this.ground(kit);
      if (arena.turntable) this.pit(kit);
      const B = makeBatch(kit);
      const build = builders(kit, B);
      this.solids(B, build);
      B.build(scene);
      this.rails(kit, B);
      this.decor(kit, B);
      this.walls(kit, B);
      B.build(scene);
      this.sheds(kit, B);
      this.fittings(kit, B, build);
      B.build(scene);
      this.wires(kit, B);
      B.build(scene, false);
      this.skyline(kit, B);
      B.build(scene, false);
      this.puddles(kit);
      this.weeds(kit);
      this.deck = arena.turntable ? this.turntable(kit, B, build) : null;
      this.props = this.makeProps(kit);
      this.warning = arena.turntable ? this.warningLamps(kit) : [];
      if (RH.props) RH.props.dress('roundhouse', this);
    }

    // Half the yard's lamps died years ago. Lamps come in mirrored pairs, so pick by pair and
    // both sides stay equally lit. One pair flickers.
    pickLamps() {
      const lamps = this.arena.lamps, on = new Set([0, 1, 2, 4, 6, 9, 11]);
      this.lamps = lamps.map((l, i) => {
        const post = this.arena.statics.find((o) => o.kind === 'post' && Math.hypot(o.x - l.x, o.y - l.y) < 40);
        const pair = i >> 1;
        // A post's bulb hangs off its arm; a free lamp hangs from a span wire.
        return { x: l.x, y: l.y, r: l.r, post, on: on.has(pair), flicker: pair === 9, lx: (post ? post.x : l.x) * M + (post ? 0.42 : 0), ly: post ? 3.06 : 3.7, lz: (post ? post.y : l.y) * M };
      });
    }

    sky(kit) {
      const { THREE } = kit;
      // Overcast night: low cloud lit from below by the town, a thin gap where the moon is.
      const shader = {
        side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: [
          'varying vec3 p;',
          'float h2(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }',
          'float vn(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);',
          '  return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }',
          'float fbm(vec2 q){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(q); q = q * 2.03 + 7.1; a *= 0.5; } return s; }',
          'void main(){',
          '  vec3 d = normalize(p); float h = clamp(d.y, 0.0, 1.0);',
          '  vec3 c = mix(vec3(0.055,0.06,0.075), vec3(0.012,0.016,0.03), pow(h, 0.45));',
          '  vec2 uv = d.xz / (d.y + 0.12) * 1.6;',
          '  float cl = smoothstep(0.42, 0.78, fbm(uv + vec2(3.0, 1.0)));',
          '  vec3 moonDir = normalize(vec3(-0.5, 0.52, -0.69));',
          '  float m = max(dot(d, moonDir), 0.0);',
          '  vec3 cloud = vec3(0.05,0.052,0.06) + vec3(0.07,0.075,0.09) * pow(m, 6.0) + vec3(0.05,0.03,0.012) * pow(1.0 - h, 5.0);',
          '  c = mix(c, cloud, cl * 0.9);',
          '  c += vec3(0.075,0.045,0.018) * pow(1.0 - h, 9.0);',
          '  gl_FragColor = vec4(c, 1.0);',
          '}'].join('\n'),
      };
      const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 16), new THREE.ShaderMaterial(shader));
      this.scene.add(dome);
      // The same sky, small, for reflections in water and wet iron.
      this.envScene = new THREE.Scene();
      // Plain vertex colours here: dark zenith, the town's warm glow low down, black ground.
      const env = new THREE.SphereGeometry(50, 24, 12), ep = env.attributes.position, ec = [];
      const zen = new THREE.Color(0x0a0d14), low = new THREE.Color(0x2a2219), floor = new THREE.Color(0x060505), c = new THREE.Color();
      for (let i = 0; i < ep.count; i++) {
        const y = ep.getY(i) / 50;
        if (y < 0) c.copy(low).lerp(floor, Math.min(1, -y * 4)); else c.copy(low).lerp(zen, Math.pow(y, 0.4));
        ec.push(c.r, c.g, c.b);
      }
      env.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3));
      this.envScene.add(new THREE.Mesh(env, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      const r = RH.rng(5);
      for (const [n, size, col] of [[520, 1.1, 0x8890a8], [70, 1.9, 0xb8c0d4]]) {
        const pts = [];
        for (let i = 0; i < n; i++) {
          const a = r() * TAU, y = 0.12 + r() * 0.88, q = Math.sqrt(1 - y * y);
          pts.push(Math.cos(a) * q * 170, y * 170, Math.sin(a) * q * 170);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        this.scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: col, size, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7, depthWrite: false })));
      }
      const moonTex = kit.texture(RH.art.puff(true));
      const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, color: 0xc8ccd4, fog: false, depthWrite: false }));
      moon.position.set(-80, 85, -110);
      moon.scale.set(7, 7, 1);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.texture(RH.art.puff(false)), color: 0x2a3040, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
      halo.position.copy(moon.position);
      halo.scale.set(48, 48, 1);
      this.scene.add(halo, moon);
    }

    lights() {
      const THREE = this.THREE, scene = this.scene;
      // Very little ambient: the yard is lit by the moon and the lamps that still work.
      scene.add(new THREE.HemisphereLight(0x5a6a92, 0x2a241f, 1.02));
      const moon = new THREE.DirectionalLight(0xa4b4dc, 1.85);
      moon.position.set(-24, 40, -30);
      moon.castShadow = true;
      moon.shadow.mapSize.set(2048, 2048);
      Object.assign(moon.shadow.camera, { left: -38, right: 38, top: 30, bottom: -30, near: 5, far: 100 });
      moon.shadow.bias = -0.0005;
      moon.shadow.normalBias = 0.04;
      moon.shadow.radius = 2.5;
      scene.add(moon);
      // Sodium-ish tungsten: warm, falls off like a real bulb.
      this.flicker = [];
      for (const l of this.lamps) {
        if (!l.on) continue;
        const p = new THREE.PointLight(0xffa458, 30, 24, 2);
        p.position.set(l.lx, l.ly - 0.1, l.lz);
        scene.add(p);
        if (l.flicker) this.flicker.push(p);
      }
      // Glow in the haze round each working bulb, one draw for all of them.
      const pts = [];
      for (const l of this.lamps) if (l.on) pts.push(l.lx, l.ly - 0.08, l.lz);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.halos = new THREE.Points(geo, new THREE.PointsMaterial({ map: this.kit.texture(RH.art.puff(false)), color: 0x6a3c18, size: 1.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      scene.add(this.halos);
      // Bulbs for the reflection scene.
      for (const l of this.lamps) if (l.on) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb060 }));
        b.position.set(l.lx, l.ly, l.lz);
        this.envScene.add(b);
      }
    }

    ground(kit) {
      const { THREE } = kit, a = this.arena, W = a.w * M, H = a.h * M, R = a.turntable ? a.turntable.radius * M : 0;
      const shape = new THREE.Shape();
      shape.moveTo(-W / 2, -H / 2);
      shape.lineTo(W / 2, -H / 2);
      shape.lineTo(W / 2, H / 2);
      shape.lineTo(-W / 2, H / 2);
      if (R) {
        const hole = new THREE.Path();
        hole.absarc(0, 0, R, 0, TAU, true);
        shape.holes.push(hole);
      }
      const geo = new THREE.ShapeGeometry(shape, 64);
      const pos = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + W / 2) / W, (pos.getY(i) + H / 2) / H);
      geo.rotateX(-Math.PI / 2);
      const src = RH.art.ground(a, 1.35, this.lamps.filter((l) => l.on));
      const tex = kit.texture(src);
      tex.anisotropy = 8;
      const rough = new THREE.CanvasTexture(src.rough);
      // Grit for close up: the concrete relief tiled small over the whole floor.
      const grit = kit.bump('concrete').clone();
      grit.repeat.set(W / 1.2, H / 1.2);
      grit.needsUpdate = true;
      const floor = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughnessMap: rough, roughness: 1, metalness: 0, bumpMap: grit, bumpScale: 0.6 }));
      floor.receiveShadow = true;
      this.scene.add(floor);
    }
    pit(kit) {
      const { THREE, box, cyl, mat, flat } = kit, R = this.arena.turntable.radius * M, D = RH.PIT_DEPTH * M;
      const wallMat = new THREE.MeshStandardMaterial({ map: kit.surf('brick'), bumpMap: kit.bump('brick'), bumpScale: 1.4, roughness: 0.92, side: THREE.BackSide });
      // Damp climbs from the pit floor; the lip stays drier.
      RH.art.weather(wallMat, Object.assign({}, RH.art.weathering('brick'), { y0: -D, gh: D * 0.8, grime: 0.6 }));
      const wall = new THREE.Mesh(cyl(R, R, D, 72, 2, true), wallMat);
      wall.position.y = -D / 2;
      this.scene.add(wall);
      const B = makeBatch(kit);
      // Pit floor: wet, sooty concrete (it was one flat colour), the texture tiled at 1.5 m.
      const floor = new THREE.CircleGeometry(R, 64), fuv = floor.attributes.uv;
      for (let i = 0; i < fuv.count; i++) fuv.setXY(i, (fuv.getX(i) * 2 * R) / 1.5, (fuv.getY(i) * 2 * R) / 1.5);
      const pitFloor = mat('concrete').clone();
      pitFloor.color.setHex(0x4a4440);
      pitFloor.roughness = 0.75;
      pitFloor.userData = {};
      RH.art.weather(pitFloor, { amp: 0.22, scale: 0.45, grime: 0, rough: 0.35 });
      B.add(floor, pitFloor, 0, -D, 0, -Math.PI / 2);
      B.add(new THREE.TorusGeometry(R * 0.74, 0.07, 6, 72), flat(0x6f6a62), 0, -D + 0.08, 0, Math.PI / 2);
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * TAU;
        B.add(box(0.75, 0.08, 0.2), flat(0x33261b), Math.cos(a) * R * 0.74, -D + 0.04, Math.sin(a) * R * 0.74, 0, -a);
      }
      B.add(cyl(0.9, 1.15, D - 0.25, 20, 2), mat('concrete'), 0, -D + (D - 0.25) / 2, 0);
      const r = RH.rng(9);
      for (let i = 0; i < 70; i++) {
        const a = r() * TAU, d = 1.4 + r() * (R - 1.8);
        B.add(new THREE.IcosahedronGeometry(0.08 + r() * 0.2, 0), mat('brick'), Math.cos(a) * d, -D + 0.06, Math.sin(a) * d, r() * 3, r() * 3);
      }
      // Stone coping round the lip.
      for (let i = 0; i < 72; i++) {
        const a = ((i + 0.5) / 72) * TAU;
        B.add(box(0.3, 0.09, (TAU * R) / 72 - 0.03, 1), mat('concrete'), Math.cos(a) * (R + 0.14), 0.0, Math.sin(a) * (R + 0.14), 0, -a);
      }
      B.build(this.scene, false);
    }

    solids(B, build) {
      const a = this.arena;
      for (const o of a.statics) {
        if (o.bound || o.roofed) continue;
        const r = RH.rng(Math.abs(Math.round(o.x * 31 + o.y * 17)) + 3), H = o.height * M;
        if (o.circle) {
          B.at(o.x * M, o.y * M, 0);
          if (o.kind === 'post') build.post(this.lamps.some((l) => l.post === o && l.on), r);
          else if (o.kind === 'coal') build.coalRound(o.r * M, H, r);
          else if (o.kind === 'tank') build.tankRound(o.r * M, H);
          else build.machineRound(o.r * M, H);
        } else {
          B.at(o.x * M, o.y * M, -o.a);
          const fn = build[o.kind] || build.brick;
          if (o.kind === 'tank') { B.add(this.kit.cyl(o.h * M * 0.5, o.h * M * 0.5, o.w * M, 20, 1.6), this.kit.mat('metalRust'), 0, H - o.h * M * 0.5, 0, 0, 0, Math.PI / 2); B.add(this.kit.box(o.w * M, H - o.h * M, o.h * M, 2), this.kit.mat('brick'), 0, (H - o.h * M) / 2, 0); }
          else fn(o.w * M, o.h * M, H, r);
        }
      }
      B.at(0, 0, 0);
    }

    rails(kit, B) {
      // Rail heads stay bright where wheels last ran; the webs are rust.
      const steel = kit.flat(0x77726a, 0, 0.32, 0.75), rust = kit.flat(0x4a2c1e, 0, 0.9), ST = RH.stock(kit);
      RH.art.mirrored(this.arena.layout.tracks, (t) => {
        const dx = (t.x2 - t.x1) * M, dz = (t.y2 - t.y1) * M, len = Math.hypot(dx, dz);
        if (len < 0.2) return;
        B.at(((t.x1 + t.x2) / 2) * M, ((t.y1 + t.y2) / 2) * M, -Math.atan2(dz, dx));
        for (const s of [-17 * M, 17 * M]) {
          B.add(kit.box(len, 0.022, 0.12), rust, 0, 0.012, s);
          B.add(kit.box(len, 0.034, 0.03), rust, 0, 0.034, s);
          B.add(kit.box(len, 0.025, 0.06), steel, 0, 0.062, s);
          // Chairs with their keys and coach screws, and a fishplate at the joints.
          for (let x = -len / 2 + 0.3, i = 0; x < len / 2 - 0.1; x += 0.62, i++) {
            B.add(kit.box(0.11, 0.022, 0.21), rust, x, 0.022, s);
            for (const e of [-1, 1]) B.add(kit.box(0.026, 0.014, 0.026), rust, x, 0.039, s + e * 0.082);
            if (i % 9 === 5) for (const e of [-1, 1]) B.add(kit.box(0.42, 0.03, 0.014), rust, x + 0.31, 0.036, s + e * 0.024);
          }
        }
      });
      B.at(0, 0, 0);
    }

    decor(kit, B) {
      const { THREE, box, cyl, mat, flat } = kit;
      const iron = flat(0x26282b, 0, 0.7, 0.35), red = flat(0x7a2a1e, 0, 0.7), cream = flat(0xa89e86, 0, 0.7), green = flat(0x4a5030, 0, 0.9);
      const rock = new THREE.IcosahedronGeometry(1, 0), blade = new THREE.ConeGeometry(0.035, 1, 4);
      const list = (this.arena.layout.half || {}).decor, ST = RH.stock(kit);
      let n = 0;
      RH.art.mirrored(list, (d) => {
        const r = RH.rng(31 + n++);
        const w = (d.w || 60) * M, h = (d.h || 40) * M;
        B.at(d.x * M, d.y * M, -(d.a || 0) * DEG);
        if (d.kind === 'wheelset') {
          // A pair of wheels on their axle, rolled clear of the track and left to rust.
          B.add(ST.turn([[0.045, -0.72], [0.045, -0.5], [0.06, -0.48], [0.05, -0.2], [0.05, 0.2], [0.06, 0.48], [0.045, 0.5], [0.045, 0.72]], 12), iron, 0, 0.33, 0, 0, 0, Math.PI / 2);
          for (const s of [-1, 1]) {
            const R = 0.33;
            B.add(ST.turn([[R * 0.83, -0.055], [R * 1.08, -0.055], [R * 1.08, -0.034], [R, -0.02], [R * 0.985, 0.05], [R * 0.83, 0.05], [R * 0.83, -0.055]], 26, 1), mat('metalRust'), s * 0.55, R, 0, 0, 0, -s * Math.PI / 2);
            B.add(cyl(0.075, 0.085, 0.15, 14), mat('metalRust'), s * 0.55, R, 0, 0, 0, Math.PI / 2);
            for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + s; B.add(cyl(0.013, 0.021, R * 0.62, 6), mat('metalRust'), s * 0.55, R + Math.cos(a) * R * 0.53, Math.sin(a) * R * 0.53, a); }
          }
          B.add(box(0.2, 0.09, 0.12, 0.6), mat('pineDark'), 0.55, 0.045, 0.27, 0, 0.1);
        } else if (d.kind === 'cart') {
          // Platform barrow: boards on a frame, spoked wheels, a T handle, a sack and a box forgotten on it.
          for (let i = 0; i < 5; i++) B.add(ST.board(1.02, 0.035, 0.132, r), mat('pine'), (r() - 0.5) * 0.02, 0.52, (i - 2) * 0.14);
          for (const s of [-1, 1]) { B.add(ST.board(0.98, 0.08, 0.05, r), mat('pineDark'), 0, 0.46, s * 0.27); B.add(ST.board(0.66, 0.1, 0.05, r), mat('pineDark'), s * 0.32, 0.4, 0, 0, Math.PI / 2); }
          for (const x of [-0.5, 0.5]) for (const z of [-0.3, 0.3]) B.add(box(0.05, 0.05, 0.05), iron, x, 0.53, z);
          for (const x of [-0.32, 0.32]) {
            B.add(cyl(0.018, 0.018, 0.78, 8), iron, x, 0.2, 0, Math.PI / 2);
            for (const z of [-0.36, 0.36]) ST.wheel(B, x, 0.2, z, 0.2, Math.sign(z), { rim: iron, hub: mat('metalRust'), spokes: 6, flange: false, wide: 0.05, thin: 0.86, turn: r() });
            for (const z of [-0.22, 0.22]) B.add(box(0.05, 0.2, 0.03), iron, x, 0.29, z);
          }
          ST.pipe(B, iron, [0.46, 0.42, 0], [1.1, 0.68, 0], 0.016, { flange: false });
          ST.pipe(B, iron, [1.1, 0.68, -0.13], [1.1, 0.68, 0.13], 0.016, { flange: false });
          B.add(ST.sack(1), mat('sandbag'), -0.2, 0.64, 0.02, 0, 0.5, 0, 0.55, 0.22, 0.34);
          ST.crate(B, 0.3, 0.22, 0.26, { wood: mat('pine'), frame: mat('pineDark'), iron, dark: flat(0x120d09), r, brace: false, x: 0.26, y: 0.54, z: -0.08, ry: 0.3 });
        } else if (d.kind === 'pipes') {
          // Flanged pipes, stacked and chocked; you can see into the ends.
          for (let i = 0; i < 3; i++) {
            const y = i === 2 ? 0.27 : 0.12, z = i === 2 ? 0.115 : i * 0.23, L = w * (0.94 + r() * 0.08), o = (r() - 0.5) * 0.12;
            ST.pipe(B, mat('metalRust'), [o - L / 2, y, z], [o + L / 2, y, z], 0.085, { trim: iron });
            for (const e of [-1, 1]) {
              B.add(new THREE.CircleGeometry(0.068, 14), flat(0x070605, 0, 1), o + e * (L / 2 + 0.002), y, z, 0, e * Math.PI / 2);
              ST.bolts(B, mat('metalRust'), o + e * (L / 2 + 0.002), y, z, 0.112, 6, 'x', e);
            }
          }
          for (const e of [-1, 1]) B.add(box(0.1, 0.05, 0.5, 0.6), mat('sleeper'), e * w * 0.3, 0.018, 0.11);
        } else if (d.kind === 'rubble') {
          // Fallen brickwork: whole bricks, halves with the mortar on, crumbs, a broken slate or two.
          const n = Math.round(14 + w * h * 12);
          for (let i = 0; i < n; i++) {
            const k = Math.sqrt(-Math.log(1 - r() * 0.9)) * 0.42, a = r() * TAU, x = Math.cos(a) * w * k * 0.6, z = Math.sin(a) * h * k * 0.6, pile = Math.max(0, 1 - k * 1.9), q = r();
            if (q < 0.5) B.add(box(q < 0.24 ? 0.215 : 0.08 + r() * 0.07, 0.065, 0.1, 0.8), mat('brick'), x, 0.034 + pile * r() * 0.2, z, (r() - 0.5) * (0.2 + pile), r() * 3, (r() - 0.5) * (0.2 + pile));
            else if (q < 0.9) { const s = 0.03 + r() * 0.05; B.add(ST.lump(i), q < 0.72 ? mat('brick') : mat('concrete'), x, s * 0.5 + pile * r() * 0.12, z, r() * 3, r() * 3, 0, s * 1.2, s * 0.8, s); }
            else B.add(box(0.2 + r() * 0.12, 0.012, 0.14, 1), mat('roof'), x, 0.03 + pile * 0.14, z, (r() - 0.5) * 0.7, r() * 3, (r() - 0.5) * 0.5);
          }
        } else if (d.kind === 'grass') {
          for (let i = 0; i < 80; i++) B.add(blade, green, (r() - 0.5) * w, 0.14, (r() - 0.5) * h, (r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6, 1, 0.18 + r() * 0.24, 1);
        } else if (d.kind === 'signal') {
          // Semaphore: a tapering post with a finial, the arm on its pivot plate with two spectacle glasses,
          // balance weight and wire at the foot, and a ladder up the back.
          B.add(ST.turn([[0.2, 0], [0.2, 0.05], [0.13, 0.08], [0.12, 0.4], [0.1, 0.46]], 14), iron, 0, 0, 0);
          B.add(cyl(0.06, 0.095, 4.9, 14, 1), mat('metalGrey'), 0, 2.45, 0);
          B.add(ST.turn([[0.075, 0], [0.09, 0.03], [0.06, 0.07], [0.045, 0.1], [0.085, 0.17], [0.075, 0.25], [0.02, 0.4], [0, 0.5]], 14), red, 0, 4.88, 0);
          for (const [x0, x1, m, t] of [[0.02, 0.8, red, 0.026], [0.8, 0.94, cream, 0.03], [0.94, 1.12, red, 0.026]]) {
            const mid = (x0 + x1) / 2, ca = Math.cos(0.45), sa = Math.sin(0.45);
            B.add(box(x1 - x0, 0.24, t), m, mid * ca, 4.42 + mid * sa, 0.1, 0, 0, 0.45);
          }
          B.add(cyl(0.07, 0.07, 0.07, 16), iron, 0, 4.42, 0.09, Math.PI / 2);
          B.add(box(0.36, 0.3, 0.02), iron, -0.15, 4.38, 0.085, 0, 0, 0.45);
          for (const [x, y, c] of [[-0.12, 4.46, 0xff4a2a], [-0.2, 4.26, 0x2a6a4a]]) { B.add(new THREE.TorusGeometry(0.075, 0.016, 6, 16), iron, x, y, 0.1); B.add(cyl(0.07, 0.07, 0.012, 16), kit.glow(c), x, y, 0.102, Math.PI / 2); }
          B.add(box(0.13, 0.2, 0.13), iron, -0.12, 4.44, -0.02); B.add(cyl(0.04, 0.06, 0.07, 10), iron, -0.12, 4.57, -0.02);
          for (const z of [-0.14, 0.14]) ST.pipe(B, iron, [-0.42, 0, z], [-0.12, 4.3, z], 0.014, { flange: false });
          for (let k = 1; k < 14; k++) { const t = k / 14; ST.pipe(B, iron, [-0.42 + 0.3 * t, 4.3 * t, -0.14], [-0.42 + 0.3 * t, 4.3 * t, 0.14], 0.01, { flange: false }); }
          B.add(box(0.5, 0.045, 0.03), iron, 0.1, 0.9, 0.11, 0, 0, -0.25); B.add(cyl(0.09, 0.09, 0.06, 14), iron, 0.32, 0.84, 0.11, Math.PI / 2);
          ST.pipe(B, iron, [-0.1, 0.95, 0.11], [-0.08, 4.35, 0.1], 0.006, { flange: false });
        } else if (d.kind === 'sign') {
          const tex = kit.texture(RH.art.sign(String(d.text || 'DANGER').toUpperCase().slice(0, 22)));
          const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: 0x0b0a08 }));
          // Face the plate towards the middle of the yard.
          const x = d.x * M, z = d.y * M, face = Math.atan2(-x, -z);
          const sign = new THREE.Group();
          sign.position.set(x, 2.55, z);
          sign.rotation.y = face;
          const back = plate.clone();
          back.rotation.y = Math.PI;
          plate.position.z = 0.02; back.position.z = -0.02;
          sign.add(plate, back);
          this.scene.add(sign);
          // Post with a cap and foot, and the angle-iron frame the plate is bolted to.
          B.at(x, z, face);
          B.add(cyl(0.036, 0.042, 2.86, 12), iron, 0, 1.43, 0);
          B.add(ST.turn([[0.12, 0], [0.1, 0.05], [0.05, 0.09], [0.045, 0.2]], 12), iron, 0, 0, 0);
          B.add(ST.turn([[0.045, 0], [0.055, 0.02], [0.03, 0.05], [0, 0.07]], 12), iron, 0, 2.85, 0);
          for (const e of [-1, 1]) {
            B.add(box(1.86, 0.035, 0.05), iron, 0, 2.55 + e * 0.235, 0); B.add(box(0.035, 0.5, 0.05), iron, e * 0.915, 2.55, 0);
            B.add(box(0.1, 0.06, 0.1), iron, 0, 2.55 + e * 0.235, 0);
          }
        }
      });
      B.at(0, 0, 0);
    }

    walls(kit, B) {
      const { THREE, box, cyl, mat, flat } = kit, a = this.arena, W = a.w * M, H = a.h * M, T = 1.0, tall = 5.2;
      const arch = new THREE.PlaneGeometry(2.2, 2.2);
      const pipe = flat(0x23211f, 0, 0.6, 0.4), r = RH.rng(818);
      const side = (len, x, z, ry) => {
        B.at(x, z, ry);
        B.add(box(len + T * 2, tall, T, 2), mat('brick'), 0, tall / 2, -T / 2);
        // Coping: a few stones gone, the rest not quite in line.
        const nc = Math.round(len / 1.1);
        for (let i = 0; i < nc; i++) {
          if (r() < 0.06) continue;
          const u = -len / 2 - T + ((i + 0.5) / nc) * (len + T * 2);
          B.add(box((len + T * 2) / nc - 0.03, 0.2, T + 0.2, 1.5), mat('concrete'), u, tall + 0.1 + (r() - 0.5) * 0.03, -T / 2 + (r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.03);
        }
        // Plinth of blue bricks, damp at the foot.
        B.add(box(len + T * 2, 0.45, 0.08, 1.5), mat('concrete'), 0, 0.22, 0.04);
        const n = Math.round(len / 5);
        // Cast-iron gutter along the top, sagging between brackets; a length has dropped.
        const drop = Math.floor(r() * n);
        for (let i = 0; i < n; i++) {
          const u0 = -len / 2 + (i * len) / n, seg = len / n;
          if (i === drop) {
            B.add(cyl(0.07, 0.07, seg * 0.9, 8, 0, true), pipe, u0 + seg * 0.5, 0.06, 0.6, 0.2, 0.3, Math.PI / 2);
            continue;
          }
          B.add(cyl(0.07, 0.07, seg, 8, 0, true), pipe, u0 + seg / 2, tall - 0.12 - r() * 0.05, 0.12, 0, 0, Math.PI / 2 + (r() - 0.5) * 0.02);
        }
        for (let i = 0; i <= n; i++) {
          const u = -len / 2 + (i * len) / n;
          B.add(box(0.55, tall + 0.2, 0.24, 2), mat('brick'), u, (tall + 0.2) / 2, 0.1);
          B.add(box(0.7, 0.16, 0.4, 1.5), mat('concrete'), u, tall + 0.28, 0.08);
          if (i < n) {
            const mid = u + len / n / 2;
            B.add(arch, mat('arch'), mid, 2.9, 0.015);
            B.add(box(1.25, 0.09, 0.16, 1), mat('concrete'), mid, 2.9 - 0.82, 0.06);
          }
          // Downpipe on every other pier, with a hopper head; one has come away and hangs off.
          if (i % 2 === 1 && i < n) {
            const px = u + 0.42;
            const loose = r() < 0.25;
            B.add(box(0.2, 0.2, 0.2), pipe, px, tall - 0.3, 0.14);
            B.add(cyl(0.045, 0.045, tall - 0.5, 8), pipe, px + (loose ? 0.3 : 0), (tall - 0.5) / 2 + (loose ? 0.15 : 0), 0.13 + (loose ? 0.15 : 0), loose ? 0.12 : 0, 0, loose ? -0.12 : 0);
            B.add(cyl(0.05, 0.07, 0.25, 8), pipe, px + (loose ? 0.1 : 0), 0.12, 0.2, 0.7, 0, 0);
            for (let k = 1; k < 4; k++) if (!loose || k < 2) B.add(box(0.12, 0.03, 0.06), pipe, px, (k * tall) / 4, 0.1);
          }
        }
      };
      side(W, 0, -H / 2, 0);
      side(W, 0, H / 2, Math.PI);
      side(H, -W / 2, 0, Math.PI / 2);
      side(H, W / 2, 0, -Math.PI / 2);
      B.at(0, 0, 0);
    }

    // Open timber roofs over the engine roads and the signal box. Sheets have slipped and gone,
    // and the odd rafter has broken and hangs into the bay.
    sheds(kit, B) {
      const { box, mat, flat } = kit, iron = flat(0x2a2623, 0, 0.7, 0.35);
      let n = 0;
      RH.art.mirrored(this.arena.layout.floors, (f) => {
        if (f.kind !== 'brickfloor' && f.kind !== 'planks') return;
        const r = RH.rng(71 + n++), w = f.w * M, d = f.h * M, y = f.kind === 'planks' ? 3.7 : 4.4;
        B.at(f.x * M, f.y * M, -(f.a || 0) * DEG);
        for (const z of [-d / 2 + 0.1, d / 2 - 0.1]) B.add(box(w, 0.16, 0.14, 1.2), mat('plankBrown'), 0, y, z);
        const bays = Math.max(2, Math.round(w / 1.5));
        for (let i = 0; i <= bays; i++) {
          const x = -w / 2 + (i * w) / bays + (r() - 0.5) * 0.08;
          B.add(box(0.1, 0.14, d, 1.2), mat('plankBrown'), x, y + 0.02, 0, (r() - 0.5) * 0.015);
          for (const s of [-1, 1]) {
            if (r() < 0.1) {
              // Snapped near the ridge, the free end hanging down.
              B.add(box(0.08, 0.09, d * 0.3, 1.2), mat('plankBrown'), x, y + 0.14, s * d * 0.38, s * 0.22);
              B.add(box(0.08, 0.09, d * 0.26, 1.2), mat('plankBrown'), x + 0.03, y - 0.25, s * d * 0.15, s * -0.9 + (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
              continue;
            }
            B.add(box(0.08, 0.09, d / 2 + 0.15, 1.2), mat('plankBrown'), x, y + 0.34, (s * d) / 4, s * 0.22);
          }
          B.add(box(0.05, 0.62, 0.05), iron, x, y + 0.34, 0);
          if (i < bays) for (const s of [-1, 1]) {
            const k = r();
            if (k < 0.5) continue;
            const sw = w / bays - 0.04, rz = (r() - 0.5) * 0.04;
            if (k < 0.58) {
              // Slipped sheet, hanging off the eaves at a tilt.
              B.add(box(sw * 0.9, 0.035, d / 2, 1.3), mat('corrugated'), x + w / bays / 2 + (r() - 0.5) * 0.2, y - 0.1, s * (d / 2 - 0.1), s * 0.9, (r() - 0.5) * 0.3, rz * 3);
              continue;
            }
            B.add(box(sw, 0.035, d / 2 + 0.16 - (r() < 0.3 ? 0.4 + r() * 0.8 : 0), 1.3), mat('corrugated'), x + w / bays / 2, y + 0.42 + r() * 0.03, (s * d) / 4, s * (0.22 + (r() - 0.5) * 0.04), (r() - 0.5) * 0.04, rz);
          }
        }
      });
      B.at(0, 0, 0);
    }

    // Lamp fittings that do not stand on a post: hung from a span wire, or from the roof timbers.
    fittings(kit, B, build) {
      this.spans = [];
      const a = this.arena, W = a.w * M, H = a.h * M;
      const posts = a.statics.filter((o) => o.kind === 'post').map((o) => ({ x: o.x * M + 0.1, y: 3.25, z: o.y * M }));
      for (const l of this.lamps) {
        if (l.post) continue;
        const top = { x: l.lx, y: l.ly + 0.5, z: l.lz };
        // Two anchors in different directions: wall tops, posts and the tops of ruined walls.
        const cands = [
          { x: l.lx, y: 5.1, z: -H / 2 + 0.1 }, { x: l.lx, y: 5.1, z: H / 2 - 0.1 },
          { x: -W / 2 + 0.1, y: 5.1, z: l.lz }, { x: W / 2 - 0.1, y: 5.1, z: l.lz },
        ].concat(posts);
        for (const o of a.statics) if (o.kind === 'brick' && !o.bound) cands.push({ x: o.x * M, y: o.height * M, z: o.y * M });
        const dist = (c) => Math.hypot(c.x - top.x, c.z - top.z);
        cands.sort((p, q) => dist(p) - dist(q));
        const first = cands.find((c) => dist(c) > 1.5);
        const fa = Math.atan2(first.z - top.z, first.x - top.x);
        const second = cands.find((c) => c !== first && dist(c) > 1.5 && Math.abs(RH.wrapAngle(Math.atan2(c.z - top.z, c.x - top.x) - fa)) > 2);
        for (const c of [first, second]) if (c && dist(c) < 22) this.spans.push([c, top]);
        B.at(l.lx, l.lz, 0);
        build.hanging(l.on, l.ly + 0.1);
        B.at(0, 0, 0);
      }
      // A few wires between the posts and the nearest wall top, for the yard telephone.
      for (const p of posts) {
        const wall = [{ x: p.x, y: 5.0, z: Math.sign(p.z || 1) * (H / 2 - 0.1) }, { x: Math.sign(p.x || 1) * (W / 2 - 0.1), y: 5.0, z: p.z }];
        wall.sort((u, v) => Math.hypot(u.x - p.x, u.z - p.z) - Math.hypot(v.x - p.x, v.z - p.z));
        if (Math.hypot(wall[0].x - p.x, wall[0].z - p.z) < 20) this.spans.push([wall[0], { x: p.x, y: p.y + 0.02, z: p.z }]);
      }
    }

    // Wires sag under their own weight; two strands on some spans.
    wires(kit, B) {
      const THREE = kit.THREE, black = kit.flat(0x121212, 0, 0.6);
      const r = RH.rng(77);
      for (const [p, q] of this.spans) {
        const len = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
        const strands = r() < 0.35 ? 2 : 1;
        for (let s = 0; s < strands; s++) {
          const sag = len * (0.035 + r() * 0.03) + s * 0.08, pts = [];
          for (let i = 0; i <= 10; i++) {
            const t = i / 10;
            pts.push(new THREE.Vector3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t - sag * 4 * t * (1 - t) - s * 0.12, p.z + (q.z - p.z) * t + s * 0.05));
          }
          B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.011, 3, false), black, 0, 0, 0);
        }
      }
    }

    // Standing water: dark, glassy, catches the lamps and the sky.
    puddles(kit) {
      const { THREE } = kit, list = (this.arena.layout.half || {}).decor;
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      let n = 0;
      RH.art.mirrored(list, (d) => {
        if (d.kind !== 'puddle') return;
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
          color: 0x07080a, roughness: 0.06, metalness: 0, alphaMap: kit.texture(RH.art.blob(300 + n++)), transparent: true, depthWrite: false,
          polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 1.6,
        }));
        m.position.set(d.x * M, 0.006, d.y * M);
        m.rotation.y = -(d.a || 0) * DEG;
        m.scale.set((d.w || 80) * M * 1.25, 1, (d.h || 40) * M * 1.25);
        m.receiveShadow = true;
        m.renderOrder = -1;
        this.scene.add(m);
      });
    }

    // Weeds in the angles where nobody walks: wall feet, round ruins, along the ballast.
    weeds(kit) {
      const { THREE } = kit, a = this.arena, W = a.w * M, H = a.h * M, r = RH.rng(4242);
      const q = new THREE.PlaneGeometry(1, 1);
      q.translate(0, 0.5, 0);
      const q2 = q.clone().rotateY(Math.PI / 2), q3 = q.clone().rotateY(Math.PI / 4);
      const parts = [q, q2, q3];
      const geo = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) {
        const arrays = parts.map((g) => g.attributes[name].array), size = parts[0].attributes[name].itemSize;
        const all = new Float32Array(arrays.reduce((s, x) => s + x.length, 0));
        let o = 0; for (const x of arrays) { all.set(x, o); o += x.length; }
        geo.setAttribute(name, new THREE.BufferAttribute(all, size));
      }
      let off = 0; const idx = [];
      for (const g of parts) { for (const i of g.index.array) idx.push(i + off); off += g.attributes.position.count; }
      geo.setIndex(idx);
      // Normals straight up so the clumps light like the ground they grow from.
      const nor = geo.attributes.normal;
      for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
      const spots = [];
      const near = (x, z, s) => spots.push([x, z, s]);
      for (let i = 0; i < 260; i++) {
        const t = r(), side = Math.floor(r() * 4), j = 0.15 + r() * r() * 0.6;
        if (side === 0) near((t - 0.5) * W, -H / 2 + j, 0.6 + r() * 0.6);
        else if (side === 1) near((t - 0.5) * W, H / 2 - j, 0.6 + r() * 0.6);
        else if (side === 2) near(-W / 2 + j, (t - 0.5) * H, 0.6 + r() * 0.6);
        else near(W / 2 - j, (t - 0.5) * H, 0.6 + r() * 0.6);
      }
      for (const o of a.statics) {
        if (o.bound || o.kind === 'post' || o.base) continue;
        const k = o.kind === 'brick' ? 6 : o.kind === 'boxcar' || o.kind === 'coal' || o.kind === 'sleepers' ? 3 : 1;
        for (let i = 0; i < k; i++) {
          if (o.circle) { const ang = r() * TAU; near((o.x + Math.cos(ang) * (o.r + 6)) * M, (o.y + Math.sin(ang) * (o.r + 6)) * M, 0.5 + r() * 0.5); continue; }
          const p = o.pts[Math.floor(r() * 4)], p2 = o.pts[(o.pts.indexOf(p) + 1) % 4], t = r();
          near((p[0] + (p2[0] - p[0]) * t) * M + (r() - 0.5) * 0.3, (p[1] + (p2[1] - p[1]) * t) * M + (r() - 0.5) * 0.3, 0.45 + r() * 0.6);
        }
      }
      RH.art.mirrored(this.arena.layout.tracks, (t) => {
        for (let i = 0; i < 5; i++) {
          const k = r(), side = r() < 0.5 ? -1 : 1, dx = t.x2 - t.x1, dy = t.y2 - t.y1, L = Math.hypot(dx, dy) || 1;
          near((t.x1 + dx * k - (dy / L) * side * 34) * M, (t.y1 + dy * k + (dx / L) * side * 34) * M, 0.35 + r() * 0.4);
        }
      });
      const tt = a.turntable ? a.turntable.radius * M + 0.3 : 0;
      const keep = spots.filter(([x, z]) => !tt || Math.hypot(x, z) > tt);
      const mtl = new THREE.MeshStandardMaterial({ map: kit.texture(RH.art.weeds()), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 });
      RH.art.leafLight(mtl);
      const mesh = new THREE.InstancedMesh(geo, mtl, keep.length);
      const dummy = new THREE.Object3D();
      keep.forEach(([x, z, s], i) => {
        dummy.position.set(x, 0, z);
        dummy.rotation.set((r() - 0.5) * 0.2, r() * TAU, (r() - 0.5) * 0.2);
        dummy.scale.set(s * (0.8 + r() * 0.6), s * (0.5 + r() * 0.7), s * (0.8 + r() * 0.6));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        // Tint near white so the painted greens and straw show; some clumps dead and yellowed.
        const c = new THREE.Color().setHSL(0.12 + r() * 0.08, 0.2 + r() * 0.25, 0.72 + r() * 0.22);
        mesh.setColorAt(i, c);
      });
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // Silhouettes beyond the wall, so the yard sits in a town.
    skyline(kit, B) {
      const { box, cyl, flat, glow } = kit, a = this.arena, W = a.w * M, H = a.h * M;
      const r = RH.rng(404);
      const shade = [flat(0x10121a), flat(0x161824), flat(0x1b1c28)];
      // Most of the town is dark too; a few windows still burn.
      const pane = [glow(0x8a5c26), glow(0x5e4222), glow(0x2c3444)];
      const roof = new kit.THREE.ConeGeometry(1, 1, 4, 1);
      roof.rotateY(Math.PI / 4);
      B.at(0, 0, 0);
      for (let i = 0; i < 90; i++) {
        const a0 = (i / 90) * TAU + r() * 0.05;
        const x = Math.cos(a0) * (W / 2 + 9 + r() * 18), z = Math.sin(a0) * (H / 2 + 9 + r() * 18);
        const w = 3 + r() * 7, h = 5 + r() * 11, d = 3 + r() * 6;
        B.add(box(w, h, d), shade[i % 3], x, h / 2, z, 0, -a0);
        if (r() < 0.6) B.add(roof, shade[(i + 1) % 3], x, h + 1.1, z, 0, -a0, 0, w * 0.74, 2.2 + r() * 1.5, d * 0.74);
        else if (r() < 0.5) B.add(box(0.5, 1.6, 0.5), shade[0], x + (r() - 0.5) * w * 0.6, h + 0.8, z);
        const inward = [-Math.cos(a0), -Math.sin(a0)];
        for (let k = 0; k < 4; k++) if (r() < 0.12) {
          B.add(box(0.35, 0.5, 0.06), pane[Math.floor(r() * 3)], x + inward[0] * (d / 2 + 0.05) + (r() - 0.5) * 2, 2 + r() * (h - 3), z + inward[1] * (d / 2 + 0.05) + (r() - 0.5) * 2, 0, Math.atan2(inward[0], inward[1]));
        }
      }
      for (const [x, z, h] of [[-W / 2 - 12, -H / 2 - 8, 26], [W / 2 + 14, H / 2 + 10, 30], [W / 2 + 7, -H / 2 - 16, 21], [-W / 2 - 16, H / 2 + 6, 23]]) {
        B.add(cyl(0.9, 1.4, h, 12), shade[1], x, h / 2, z);
        B.add(cyl(1.05, 1.05, 0.5, 12), shade[0], x, h, z);
        B.add(box(0.3, 0.3, 0.3), glow(0xff3320), x, h + 0.5, z);
      }
      // Gasholder frame.
      const gx = 6, gz = -H / 2 - 22;
      for (let i = 0; i < 14; i++) B.add(box(0.3, 17, 0.3), shade[2], gx + Math.cos((i / 14) * TAU) * 9, 8.5, gz + Math.sin((i / 14) * TAU) * 9);
      for (const y of [6, 11.5, 17]) B.add(new kit.THREE.TorusGeometry(9, 0.14, 4, 42), shade[2], gx, y, gz, Math.PI / 2);
      B.add(cyl(8.6, 8.6, 7, 32), shade[0], gx, 3.5, gz);
    }

    turntable(kit, B, build) {
      const { THREE, box, mat, flat } = kit, a = this.arena, R = a.turntable.radius * M, W = a.turntable.deckWidth * M, L = (a.turntable.radius + 26) * M;
      const group = new THREE.Group();
      const iron = flat(0x2c2a29), steel = flat(0x9a938a), hazard = flat(0xd9a521, 0x2a1d00), ST = RH.stock(kit);
      B.at(0, 0, 0);
      B.add(box(L * 2, 0.14, W, 1.4), mat('plankBrown'), 0, -0.055, 0);
      for (const s of [-1, 1]) {
        const z = (s * W) / 2;
        B.add(box(L * 2, 0.75, 0.12, 2), mat('metalRust'), 0, -0.45, z);
        B.add(box(L * 2, 0.07, 0.2), iron, 0, 0.05, z);
        for (let x = -L + 0.3; x < L; x += 0.75) B.add(box(0.08, 0.75, 0.18), iron, x, -0.45, z);
        // Rail stands on the deck (it floated 7 mm over it) with its head level with the yard rails.
        B.add(box(L * 2, 0.06, 0.06), steel, 0, 0.0445, (s * 17) * M);
        for (let x = -L + 0.2; x < L; x += 1.3) {
          B.add(ST.turn([[0.05, 0.02], [0.05, 0.06], [0.026, 0.1], [0.022, 0.46], [0.04, 0.49], [0.022, 0.52], [0.02, 0.93], [0.042, 0.95], [0.046, 0.98], [0.036, 1.015], [0, 1.03]], 10), iron, x, 0.03, z);
        }
        for (const y of [0.5, 0.98]) ST.pipe(B, steel, [-L + 0.15, y, z], [L - 0.15, y, z], y > 0.6 ? 0.024 : 0.016, { flange: false });
        // Girder flanges, riveted.
        for (const y of [-0.8, -0.1]) { B.add(box(L * 2, 0.04, 0.2), iron, 0, y, z); for (let x = -L + 0.12; x < L; x += 0.25) B.add(ST.rivet, iron, x, y + (y < -0.5 ? 0.07 : -0.07), z + s * 0.062, s * Math.PI / 2); }
      }
      for (let x = -L + 0.5; x < L; x += 1.7) B.add(box(0.14, 0.12, W), iron, x, -0.62, 0);
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B.add(box(0.22, 0.02, W / 6), i % 2 ? iron : hazard, s * (L - 0.12), 0.025, -W / 2 + (i + 0.5) * (W / 6));
      B.add(new THREE.CylinderGeometry(0.62, 0.62, 0.03, 24), iron, 0, 0.022, 0);
      // Operator huts ride on the deck.
      for (const c of a.deckCover) {
        const x = c.lx * M, z = c.ly * M, w = c.w * M, d = c.h * M, h = 90 * M;
        B.add(box(w, h, d, 1.2), mat('plankRed'), x, h / 2, z);
        B.add(box(w + 0.04, 0.22, d + 0.04), iron, x, 0.11, z);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(ST.board(h, 0.09, 0.09), mat('pine'), x + sx * (w / 2), h / 2, z + sz * (d / 2), 0, 0, Math.PI / 2);
        for (const s of [-1, 1]) {
          B.add(box(w + 0.24, 0.07, d / 2 + 0.2, 1.2), mat('corrugated'), x, h + 0.16, z + (s * d) / 4, s * 0.3);
          B.add(box(w * 0.66, 0.5, 0.02), kit.lit('window'), x, h * 0.7, z + s * (d / 2 + 0.012));
          B.add(box(w * 0.74, 0.06, 0.07), flat(0x9c937c), x, h * 0.7 - 0.29, z + s * (d / 2 + 0.03));
          B.add(box(0.02, 0.4, d * 0.5), kit.lit('window'), x + s * (w / 2 + 0.012), h * 0.72, z);
          // Frames round the panes, a glazing bar, and boards up the gable.
          for (const e of [-1, 1]) {
            B.add(box(0.05, 0.56, 0.05), mat('pine'), x + e * w * 0.35, h * 0.7, z + s * (d / 2 + 0.02)); B.add(box(0.05, 0.46, 0.05), mat('pine'), x + s * (w / 2 + 0.02), h * 0.72, z + e * d * 0.27);
            B.add(box(0.035, 0.09, d / 2 + 0.24), mat('pine'), x + e * (w / 2 + 0.12), h + 0.15, z + (s * d) / 4, s * 0.3);
          }
          B.add(box(w * 0.74, 0.05, 0.05), mat('pine'), x, h * 0.7 + 0.27, z + s * (d / 2 + 0.02));
          B.add(box(0.025, 0.5, 0.03), mat('pine'), x, h * 0.7, z + s * (d / 2 + 0.015));
        }
        B.add(new THREE.SphereGeometry(0.09, 10, 8), kit.glow(0xffb02e), x, h + 0.36, z);
      }
      B.build(group);
      // The deck turns, so its weathering rides with it rather than sliding over the boards.
      const local = new Map();
      for (const m of group.children) {
        const was = m.material;
        if (!was.userData.weathered) continue;
        if (!local.has(was)) {
          const c = was.clone();
          c.userData = {};
          local.set(was, RH.art.weather(c, Object.assign({}, was.userData.weather, { local: true })));
        }
        m.material = local.get(was);
      }
      this.scene.add(group);
      return group;
    }

    makeProps(kit) {
      const { THREE, box, cyl, mat, flat } = kit;
      const props = new Map();
      const S = RH.stock(kit), iron = flat(0x2a2623, 0, 0.7, 0.35);
      const looks = [['pine', 'pineDark'], ['pine', 'pine'], ['pineDark', 'pineDark']];
      const label = new THREE.MeshStandardMaterial({ map: kit.texture(RH.art.consign()), transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      this.arena.crates.forEach((o, k) => {
        const g = new THREE.Group(), s = o.w * M, h = o.height * M, r = RH.rng(k * 97 + 13), [wood, frame] = looks[k % 3];
        // The second child is the upper box: it lifts like a jaw when the yard wakes up (src/haunt.js).
        const make = (w, hh, brace) => RH.stockPiece(kit, (B) => {
          B.at(0, 0, 0);
          S.crate(B, w, hh, w, { wood: mat(wood), frame: mat(frame), iron, dark: flat(0x2a1e13, 0, 1), r, y: -hh / 2, gaps: true, brace });
          const q = w * 0.5;
          for (const a of [0, Math.PI]) B.add(new THREE.PlaneGeometry(q, q / 2), label, Math.sin(a) * (w / 2 - 0.0285), brace ? hh * 0.2 : 0, Math.cos(a) * (w / 2 - 0.0285), 0, a);
        });
        const low = make(s, h * 0.56, true), top = make(s * 0.82, h * 0.44, false);
        low.position.y = h * 0.28;
        top.position.y = h * 0.78 + 0.012;
        top.rotation.y = 0.18;
        for (const p of [low, top]) { p.updateMatrixWorld(true); g.add(p); }
        g.traverse((m) => { if (m.isMesh && m.material === label) m.castShadow = false; });
        g.position.set(o.x * M, 0, o.y * M);
        g.rotation.y = -o.a;
        this.scene.add(g);
        props.set('c' + Math.round(o.x) + ',' + Math.round(o.y), g);
      });
      this.arena.barrels.forEach((o, k) => {
        const r = o.r * M, h = o.height * M;
        const g = RH.stockPiece(kit, (B) => {
          B.at(0, 0, 0);
          S.drum(B, r, h, { shell: mat('metalRed'), lid: mat('metalRust'), trim: flat(0x3a1a10, 0, 0.7, 0.3), band: flat(0x9a7a2e, 0, 0.7), seed: k });
        });
        g.position.set(o.x * M, 0, o.y * M);
        this.scene.add(g);
        props.set('b' + Math.round(o.x) + ',' + Math.round(o.y), g);
      });
      return props;
    }

    warningLamps(kit) {
      const { THREE } = kit, R = this.arena.turntable.radius * M;
      const lamps = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + TAU / 16;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0x3a2808 }));
        m.position.set(Math.cos(a) * (R + 0.42), 0.14, Math.sin(a) * (R + 0.42));
        this.scene.add(m);
        lamps.push(m);
      }
      return lamps;
    }

    // Returns true when the shadows need drawing again.
    sync(game, time) {
      if (this.deck) this.deck.rotation.y = -game.turntable.angle;
      let changed = false;
      // Props are found by where they first stood (the waking roundhouse moves them about).
      for (const [list, prefix, src] of [[game.crates, 'c', this.arena.crates], [game.barrels, 'b', this.arena.barrels]]) {
        for (let i = 0; i < list.length; i++) {
          const o = list[i], s = src[i] || o;
          const mesh = this.props.get(prefix + Math.round(s.x) + ',' + Math.round(s.y));
          if (mesh && mesh.visible === o.dead) { mesh.visible = !o.dead; changed = true; }
        }
      }
      // A failing lamp: mostly on, with short stutters.
      if (this.flicker && this.flicker.length) {
        const k = Math.sin(time * 13.1) + Math.sin(time * 7.3) * 0.6 + Math.sin(time * 0.71) * 1.4;
        const v = k > 1.5 ? 0.15 + 0.2 * Math.random() : 1 - Math.random() * 0.06;
        for (const p of this.flicker) p.intensity = 30 * v;
      }
      const busy = game.turntable.state !== 'idle', on = Math.floor(time * 5) % 2;
      this.warning.forEach((m, i) => m.material.color.setHex(busy && i % 2 === on ? 0xffb02e : 0x3a2808));
      if (this.lastAngle !== game.turntable.angle) { this.lastAngle = game.turntable.angle; changed = true; }
      return changed;
    }
  }

  Object.assign(RH, { World, M, makeKit, makeBatch, mergeProps });
})(globalThis.RH = globalThis.RH || {});
