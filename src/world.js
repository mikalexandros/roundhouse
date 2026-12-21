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
    const cyl = (r1, r2, h, seg, tile, open) => {
      const g = new THREE.CylinderGeometry(r1, r2, h, seg || 16, 1, !!open);
      if (tile) {
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * TAU * r2) / tile, (uv.getY(i) * h) / tile);
      }
      return g;
    };
    return { THREE, texture, surf, bump, mat, flat, glow, lit, box, cyl };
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
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(base, dummy.matrix));
        let list = groups.get(mat);
        if (!list) groups.set(mat, (list = []));
        list.push(g);
      },
      build(parent, shadows) {
        for (const [mat, list] of groups) {
          let n = 0;
          for (const g of list) n += g.attributes.position.count;
          const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
          let o = 0;
          for (const g of list) {
            pos.set(g.attributes.position.array, o * 3);
            nor.set(g.attributes.normal.array, o * 3);
            if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
            o += g.attributes.position.count;
            g.dispose();
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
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

    const wheel = (x, z, radius) => {
      B.add(cyl(radius, radius, 0.14, 18), iron, x, radius, z, Math.PI / 2);
      B.add(torus(radius * 0.93, 0.035), steel, x, radius, z + Math.sign(z) * 0.08);
      B.add(cyl(radius * 0.2, radius * 0.2, 0.2, 10), brass, x, radius, z, Math.PI / 2);
      for (let i = 0; i < 4; i++) B.add(box(radius * 1.7, 0.05, 0.03), steel, x, radius, z + Math.sign(z) * 0.075, 0, 0, (i * Math.PI) / 4);
    };

    const soot = flat(0x141210, 0, 0.95);
    // Green enamel outside, chipped; both faces drawn.
    const shade = new THREE.MeshStandardMaterial({ color: 0x2e3a2c, roughness: 0.5, side: THREE.DoubleSide });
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
        B.add(box(w - 0.2, 0.55, d - 0.35), dark, 0, 0.45, 0);
        for (const x of [-w / 2 + 0.45, -w / 2 + 1.15, w / 2 - 1.15, w / 2 - 0.45]) for (const z of [-d / 2 + 0.12, d / 2 - 0.12]) wheel(x, z, 0.32);
        B.add(box(w, 0.14, d, 2), mat('metalBlack'), 0, 0.77, 0);
        const bodyH = H - 0.84 - 0.2;
        B.add(box(w - 0.06, bodyH, d - 0.06, 1.6), skin, 0, 0.84 + bodyH / 2, 0);
        const roofY = 0.84 + bodyH;
        for (const s of [-1, 1]) B.add(box(w + 0.1, 0.07, d / 2 + 0.1, 1.4), mat('metalRust'), 0, roofY + 0.1, (s * d) / 4, s * 0.2);
        B.add(box(w + 0.12, 0.08, 0.14), iron, 0, roofY + 0.22, 0);
        for (const x of [-w / 2 + 0.06, -w / 6, w / 6, w / 2 - 0.06]) for (const z of [-d / 2, d / 2]) B.add(box(0.1, bodyH, 0.07), iron, x, 0.84 + bodyH / 2, z);
        for (const s of [-1, 1]) {
          B.add(box(w / 3 - 0.12, bodyH - 0.2, 0.06, 1.6), mat('plankBrown'), 0, 0.84 + bodyH / 2 - 0.05, s * (d / 2 + 0.01));
          B.add(box(w / 2.4, 0.07, 0.09), steel, 0, 0.84 + bodyH - 0.06, s * (d / 2 + 0.03));
          B.add(box(0.08, 0.4, 0.05), steel, w / 8 - 0.1, 0.84 + bodyH / 2, s * (d / 2 + 0.064));
          for (const z of [-d * 0.28, d * 0.28]) B.add(cyl(0.09, 0.09, 0.3, 10), steel, s * (w / 2 + 0.08), 0.78, z, 0, 0, Math.PI / 2);
        }
      },
      loco(w, d, H) {
        const front = w / 2, back = -w / 2, cab = Math.min(w * 0.32, 1.9);
        B.add(box(w - 0.1, 0.7, d * 0.62), dark, 0, 0.55, 0);
        B.add(box(w, 0.14, d, 2), mat('metalBlack'), 0, 1.02, 0);
        const wr = Math.min(0.62, w / 9);
        for (let i = 0; i < 3; i++) for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) wheel(back + cab + 0.55 + (i * (w - cab - 1.3)) / 2, z, i === 2 ? wr * 0.7 : wr);
        for (const z of [-d / 2 - 0.05, d / 2 + 0.05]) B.add(box((w - cab) * 0.55, 0.07, 0.04), steel, back + cab + (w - cab) * 0.34, wr * 0.8, z);
        const bl = w - cab - 0.35, br = Math.min(d * 0.4, 0.68), by = 1.1 + br;
        B.add(cyl(br, br, bl, 22, 1.6), mat('metalBlack'), back + cab + bl / 2, by, 0, 0, 0, Math.PI / 2);
        for (let i = 0; i <= 3; i++) B.add(torus(br + 0.015, 0.03), brass, back + cab + 0.12 + (i * (bl - 0.3)) / 3, by, 0, 0, Math.PI / 2);
        B.add(cyl(br * 0.86, br * 0.86, 0.1, 22), iron, back + cab + bl + 0.05, by, 0, 0, 0, Math.PI / 2);
        B.add(torus(br * 0.45, 0.03), steel, back + cab + bl + 0.11, by, 0, 0, Math.PI / 2);
        B.add(cyl(0.26, 0.17, H - by - br + 0.15, 14), iron, back + cab + bl - 0.45, (H + by + br) / 2, 0);
        B.add(cyl(0.29, 0.29, 0.1, 14), iron, back + cab + bl - 0.45, H + 0.06, 0);
        B.add(sphere, brass, back + cab + bl * 0.4, by + br - 0.05, 0, 0, 0, 0, 0.27, 0.34, 0.27);
        // Cab with lit windows.
        B.add(box(cab, H - 1.3, d, 1.6), mat('metalBlack'), back + cab / 2, 1.09 + (H - 1.3) / 2, 0);
        B.add(box(cab + 0.25, 0.14, d + 0.18, 2), mat('metalRust'), back + cab / 2, H - 0.14, 0);
        for (const s of [-1, 1]) {
          B.add(box(cab * 0.55, 0.62, 0.03), glow(0x14100c), back + cab / 2, H - 0.85, s * (d / 2 + 0.01));
          B.add(box(cab * 0.6, 0.05, 0.06), brass, back + cab / 2, H - 1.18, s * (d / 2 + 0.02));
        }
        B.add(box(0.22, 0.4, d + 0.06), mat('metalRed'), front - 0.02, 0.92, 0);
        for (const z of [-d * 0.3, d * 0.3]) {
          B.add(cyl(0.08, 0.08, 0.34, 10), steel, front + 0.2, 0.92, z, 0, 0, Math.PI / 2);
          B.add(cyl(0.17, 0.17, 0.07, 14), iron, front + 0.4, 0.92, z, 0, 0, Math.PI / 2);
        }
        B.add(sphere, glow(0xffd48a), back + cab + bl + 0.02, by + br * 0.75, 0, 0, 0, 0, 0.12, 0.12, 0.12);
      },
      coal(w, d, H, r) {
        const long = w > d;
        for (const s of [-1, 1]) {
          B.add(box(w, 1.0, 0.09, 1.4), mat('plankBrown'), 0, 0.5, s * (d / 2 - 0.05));
          B.add(box(0.09, 1.0, d, 1.4), mat('plankBrown'), s * (w / 2 - 0.05), 0.5, 0);
        }
        B.add(box(w - 0.15, 0.95, d - 0.15, 1.3), mat('coal'), 0, 0.48, 0);
        const n = Math.ceil(Math.max(w, d) / 0.5);
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n - 0.5, s = Math.min(w, d) * (0.42 + r() * 0.2);
          B.add(rock, mat('coal'), long ? u * (w - s) : (r() - 0.5) * 0.15, 0.95 + r() * 0.2, long ? (r() - 0.5) * 0.15 : u * (d - s), r() * 3, r() * 3, 0, s, H - 1.1 + r() * 0.25, s);
        }
      },
      coalRound(R, H, r) {
        B.add(cyl(R, R * 1.02, 0.5, 18, 1.2), mat('coal'), 0, 0.25, 0);
        B.add(cyl(R * 0.15, R * 0.98, H - 0.4, 11, 1.2), mat('coal'), 0, 0.5 + (H - 0.4) / 2, 0);
        for (let i = 0; i < 14; i++) {
          const a = r() * TAU, k = r() * 0.75;
          B.add(rock, mat('coal'), Math.cos(a) * R * k, 0.55 + (1 - k) * (H - 0.5), Math.sin(a) * R * k, r() * 3, r() * 3, 0, 0.18 + r() * 0.14, 0.14, 0.18 + r() * 0.14);
        }
      },
      tankRound(R, H) {
        if (R < 1.35) {
          // Iron storage tank.
          B.add(cyl(R, R, H, 22, 1.8), mat('metalRust'), 0, H / 2, 0);
          for (const y of [0.25, H * 0.55, H - 0.15]) B.add(torus(R + 0.02, 0.05), iron, 0, y, 0, Math.PI / 2);
          B.add(sphere, mat('metalRust'), 0, H, 0, 0, 0, 0, R, R * 0.35, R);
          B.add(cyl(0.08, 0.08, H, 8), steel, R + 0.05, H / 2, 0);
          return;
        }
        // Water tower: brick pump house, iron legs and a timber tank.
        B.add(cyl(R, R, H, 28, 2), mat('brick'), 0, H / 2, 0);
        B.add(cyl(R + 0.08, R + 0.08, 0.16, 28), mat('concrete'), 0, H + 0.08, 0);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          B.add(box(0.14, 1.6, 0.14), iron, Math.cos(a) * R * 0.75, H + 0.95, Math.sin(a) * R * 0.75);
          B.add(box(0.05, 2.0, 0.05), iron, Math.cos(a + 0.52) * R * 0.7, H + 0.95, Math.sin(a + 0.52) * R * 0.7, 0, -a, 0.6);
        }
        B.add(cyl(R * 1.12, R * 1.05, 2.3, 28, 1.6), mat('plankBrown'), 0, H + 2.9, 0);
        for (const y of [H + 2.0, H + 2.9, H + 3.8]) B.add(torus(R * 1.11, 0.045), iron, 0, y, 0, Math.PI / 2);
        B.add(cyl(0.12, R * 1.25, 1.0, 28, 1.4), mat('roof'), 0, H + 4.55, 0);
        B.add(cyl(0.11, 0.11, 2.2, 8), steel, R + 0.14, H + 0.7, 0);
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
        for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) B.add(box(0.1, eave, 0.1), flat(0x9c937c), x, eave / 2, z);
        B.add(box(w - 0.04, 0.34, d * 0.42, 1.4), mat('plankGreen'), 0, eave + 0.17, 0);
        // Chimney stack, black with a century of soot, a pot leaning on it.
        B.add(box(0.28, 0.8, 0.28, 2), mat('brick'), w * 0.22, eave + 0.55, 0);
        B.add(box(0.34, 0.08, 0.34), soot, w * 0.22, eave + 0.98, 0);
        B.add(cyl(0.06, 0.075, 0.26, 8), soot, w * 0.22 + 0.03, eave + 1.14, 0.02, 0.08, 0, 0.12);
      },
      machine(w, d, H) {
        B.add(box(w + 0.08, 0.2, d + 0.08, 1), mat('concrete'), 0, 0.1, 0);
        B.add(box(w, H * 0.62, d, 1.4), mat('metalGrey'), 0, 0.2 + H * 0.31, 0);
        B.add(cyl(d * 0.3, d * 0.3, w * 0.7, 16, 1.2), mat('metalRust'), 0, H * 0.62 + 0.2 + d * 0.2, 0, 0, 0, Math.PI / 2);
        for (const s of [-1, 1]) {
          B.add(torus(Math.min(0.55, H * 0.28), 0.06), iron, -w * 0.2, H * 0.48, s * (d / 2 + 0.07));
          for (let i = 0; i < 3; i++) B.add(box(Math.min(1.05, H * 0.55), 0.05, 0.04), iron, -w * 0.2, H * 0.48, s * (d / 2 + 0.07), 0, 0, (i * Math.PI) / 3);
          B.add(sphere, glow(0xff9d3c), w * 0.28, H * 0.55, s * (d / 2 + 0.02), 0, 0, 0, 0.06, 0.06, 0.04);
        }
        B.add(cyl(0.09, 0.09, H * 0.5, 8), steel, w * 0.36, H * 0.82, 0);
      },
      machineRound(R, H) {
        B.add(cyl(R, R * 1.05, 0.2, 20), mat('concrete'), 0, 0.1, 0);
        B.add(cyl(R * 0.92, R * 0.92, H - 0.3, 20, 1.4), mat('metalRust'), 0, 0.2 + (H - 0.3) / 2, 0);
        B.add(sphere, mat('metalRust'), 0, H - 0.1, 0, 0, 0, 0, R * 0.92, R * 0.4, R * 0.92);
        for (const y of [0.5, H * 0.6]) B.add(torus(R * 0.93, 0.045), iron, 0, y, 0, Math.PI / 2);
        B.add(cyl(0.16, 0.16, 1.5, 10), iron, 0, H + 0.7, 0);
        B.add(box(0.5, 0.55, 0.08), iron, 0, 0.75, R * 0.9);
        B.add(box(0.34, 0.3, 0.02), glow(0xff7a22), 0, 0.72, R * 0.9 + 0.05);
      },
      sleepers(w, d, H, r) {
        const long = w >= d, L = long ? w : d, T = long ? d : w, ry = long ? 0 : Math.PI / 2;
        const layers = 4, lh = H / layers, n = Math.max(2, Math.round(T / 0.3));
        for (let k = 0; k < layers; k++) {
          for (let i = 0; i < n; i++) {
            const off = ((i + 0.5) / n - 0.5) * T, slide = (r() - 0.5) * 0.18;
            B.add(box(L - 0.12, lh - 0.015, T / n - 0.025, 1.3), mat('plankBrown'), long ? slide : off, lh * (k + 0.5), long ? off : slide, 0, ry);
          }
        }
      },
      sandbag(w, d, H, r) {
        const long = w >= d, L = long ? w : d, T = long ? d : w;
        const bag = new THREE.CapsuleGeometry(0.5, 0.55, 4, 10);
        const layers = 3, lh = H / layers, n = Math.max(2, Math.round(L / 0.62)), step = L / n;
        for (let k = 0; k < layers; k++) {
          for (let i = 0; i < n + (k % 2); i++) {
            const u = -L / 2 + (i + 0.5 - (k % 2) * 0.5) * step;
            if (Math.abs(u) > L / 2 - 0.12) continue;
            const ry = (long ? 0 : Math.PI / 2) + (r() - 0.5) * 0.14;
            B.add(bag, mat('sandbag'), long ? u : (r() - 0.5) * 0.05, lh * (k + 0.5), long ? (r() - 0.5) * 0.05 : u, 0, ry, Math.PI / 2, lh * 1.12, step * 0.64, T * 0.92);
          }
        }
        bag.dispose();
      },
      bench(w, d, H, r) {
        B.add(box(w, 0.12, d, 1.2), mat('plankBrown'), 0, H - 0.06, 0);
        for (const x of [-w / 2 + 0.1, 0, w / 2 - 0.1]) for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) B.add(box(0.09, H - 0.12, 0.09), iron, x, (H - 0.12) / 2, z);
        B.add(box(w - 0.1, 0.06, d - 0.1, 1.2), mat('plankBrown'), 0, 0.25, 0);
        for (let i = 0; i < 4; i++) B.add(box(0.14 + r() * 0.3, 0.08 + r() * 0.16, 0.14 + r() * 0.15), i % 2 ? steel : mat('metalRed'), (r() - 0.5) * (w - 0.5), H + 0.08, (r() - 0.5) * (d - 0.3), 0, r() * 3);
      },
      flatbed(w, d, H) {
        const long = w >= d, L = long ? w : d, T = long ? d : w, ry = long ? 0 : Math.PI / 2;
        const put = (g, m, u, y, v) => B.add(g, m, long ? u : v, y, long ? v : u, 0, ry);
        put(box(L, 0.16, T, 1.2), mat('plankBrown'), 0, H - 0.08, 0);
        put(box(L - 0.1, 0.24, T - 0.2), dark, 0, H - 0.3, 0);
        for (const u of [-L / 2 + 0.45, L / 2 - 0.45]) for (const v of [-T / 2 + 0.12, T / 2 - 0.12]) {
          B.add(cyl(0.29, 0.29, 0.13, 16), iron, long ? u : v, 0.29, long ? v : u, long ? Math.PI / 2 : 0, 0, long ? 0 : Math.PI / 2);
        }
        for (const u of [-L / 2 + 0.06, L / 2 - 0.06]) for (const v of [-T / 2 + 0.06, T / 2 - 0.06]) put(box(0.09, 0.2, 0.09), steel, u, H + 0.08, v);
      },
      // Lamp standard; on: whether the bulb still works.
      post(on, r) {
        const lean = (r() - 0.5) * 0.05;
        B.add(cyl(0.07, 0.1, 3.3, 14), iron, 0, 1.65, 0, lean, 0, lean * 0.6);
        B.add(cyl(0.13, 0.15, 0.5, 14), iron, 0, 0.25, 0);
        B.add(box(0.5, 0.06, 0.06), iron, 0.2, 3.25, 0, 0, 0, -0.06);
        B.add(box(0.04, 0.3, 0.04), iron, 0.08, 3.08, 0, 0, 0, 0.7);
        B.add(cyl(0.06, 0.26, 0.17, 20, 0, true), shade, 0.42, 3.17, 0);
        B.add(sphere, on ? glow(0xffc27a) : flat(0x3a362e, 0, 0.2), 0.42, 3.06, 0, 0, 0, 0, 0.07, 0.09, 0.07);
      },
      // Enamel shade on a drop, hung from a span wire.
      hanging(on, y) {
        B.add(cyl(0.008, 0.008, 0.5, 4), iron, 0, y + 0.25, 0);
        B.add(cyl(0.05, 0.3, 0.18, 20, 0, true), shade, 0, y - 0.04, 0);
        B.add(sphere, on ? glow(0xffc27a) : flat(0x3a362e, 0, 0.2), 0, y - 0.12, 0, 0, 0, 0, 0.06, 0.08, 0.06);
      },
    };
  }

  class World {
    constructor(THREE, arena) {
      // Each theme has its own world; a constructor may hand back a different object.
      if (arena.layout.theme === 'beach' && RH.BeachWorld) return new RH.BeachWorld(THREE, arena);
      if (arena.layout.theme === 'base' && RH.BaseWorld) return new RH.BaseWorld(THREE, arena);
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
      const steel = kit.flat(0x77726a, 0, 0.32, 0.75), rust = kit.flat(0x4a2c1e, 0, 0.9);
      RH.art.mirrored(this.arena.layout.tracks, (t) => {
        const dx = (t.x2 - t.x1) * M, dz = (t.y2 - t.y1) * M, len = Math.hypot(dx, dz);
        if (len < 0.2) return;
        B.at(((t.x1 + t.x2) / 2) * M, ((t.y1 + t.y2) / 2) * M, -Math.atan2(dz, dx));
        for (const s of [-17 * M, 17 * M]) {
          B.add(kit.box(len, 0.05, 0.11), rust, 0, 0.026, s);
          B.add(kit.box(len, 0.025, 0.06), steel, 0, 0.062, s);
        }
      });
      B.at(0, 0, 0);
    }

    decor(kit, B) {
      const { THREE, box, cyl, mat, flat } = kit;
      const iron = flat(0x26282b, 0, 0.7, 0.35), red = flat(0x7a2a1e, 0, 0.7), cream = flat(0xa89e86, 0, 0.7), green = flat(0x4a5030, 0, 0.9);
      const rock = new THREE.IcosahedronGeometry(1, 0), blade = new THREE.ConeGeometry(0.035, 1, 4);
      const list = (this.arena.layout.half || {}).decor;
      let n = 0;
      RH.art.mirrored(list, (d) => {
        const r = RH.rng(31 + n++);
        const w = (d.w || 60) * M, h = (d.h || 40) * M;
        B.at(d.x * M, d.y * M, -(d.a || 0) * DEG);
        if (d.kind === 'wheelset') {
          B.add(cyl(0.06, 0.06, 1.3, 8), iron, 0, 0.33, 0, 0, 0, Math.PI / 2);
          for (const x of [-0.55, 0.55]) B.add(cyl(0.33, 0.33, 0.1, 16), mat('metalRust'), x, 0.33, 0, 0, 0, Math.PI / 2);
        } else if (d.kind === 'cart') {
          B.add(box(1.0, 0.3, 0.7, 1), mat('plankBrown'), 0, 0.4, 0);
          for (const x of [-0.32, 0.32]) for (const z of [-0.38, 0.38]) B.add(cyl(0.18, 0.18, 0.08, 12), iron, x, 0.18, z, Math.PI / 2);
          B.add(box(0.7, 0.05, 0.05), iron, 0.8, 0.45, 0, 0, 0, 0.3);
        } else if (d.kind === 'pipes') {
          for (let i = 0; i < 3; i++) B.add(cyl(0.09, 0.09, w, 10, 1), mat('metalRust'), 0, 0.09 + (i === 2 ? 0.15 : 0), i === 2 ? 0.1 : i * 0.2, 0, 0, Math.PI / 2);
        } else if (d.kind === 'rubble') {
          for (let i = 0; i < 16; i++) B.add(rock, mat('brick'), (r() - 0.5) * w, 0.05, (r() - 0.5) * h, r() * 3, r() * 3, 0, 0.06 + r() * 0.13, 0.04 + r() * 0.08, 0.06 + r() * 0.13);
        } else if (d.kind === 'grass') {
          for (let i = 0; i < 80; i++) B.add(blade, green, (r() - 0.5) * w, 0.14, (r() - 0.5) * h, (r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6, 1, 0.18 + r() * 0.24, 1);
        } else if (d.kind === 'signal') {
          B.add(cyl(0.07, 0.1, 5, 12), iron, 0, 2.5, 0);
          B.add(box(1.1, 0.24, 0.05), red, 0.5, 4.6, 0, 0, 0, 0.45);
          B.add(box(0.14, 0.24, 0.06), cream, 0.82, 4.76, 0, 0, 0, 0.45);
          B.add(new THREE.SphereGeometry(0.11, 10, 8), kit.glow(0xff4a2a), -0.1, 4.45, 0.04);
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
          B.add(cyl(0.035, 0.035, 2.35, 6), iron, 0, 1.17, 0);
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
      const iron = flat(0x2c2a29), steel = flat(0x9a938a), hazard = flat(0xd9a521, 0x2a1d00);
      B.at(0, 0, 0);
      B.add(box(L * 2, 0.14, W, 1.4), mat('plankBrown'), 0, -0.055, 0);
      for (const s of [-1, 1]) {
        const z = (s * W) / 2;
        B.add(box(L * 2, 0.75, 0.12, 2), mat('metalRust'), 0, -0.45, z);
        B.add(box(L * 2, 0.07, 0.2), iron, 0, 0.05, z);
        for (let x = -L + 0.3; x < L; x += 0.75) B.add(box(0.08, 0.75, 0.18), iron, x, -0.45, z);
        // Rail stands on the deck (it floated 7 mm over it) with its head level with the yard rails.
        B.add(box(L * 2, 0.06, 0.06), steel, 0, 0.0445, (s * 17) * M);
        for (let x = -L + 0.2; x < L; x += 1.3) B.add(box(0.05, 0.95, 0.05), iron, x, 0.5, z);
        B.add(box(L * 2 - 0.3, 0.05, 0.05), steel, 0, 0.98, z);
      }
      for (let x = -L + 0.5; x < L; x += 1.7) B.add(box(0.14, 0.12, W), iron, x, -0.62, 0);
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B.add(box(0.22, 0.02, W / 6), i % 2 ? iron : hazard, s * (L - 0.12), 0.025, -W / 2 + (i + 0.5) * (W / 6));
      B.add(new THREE.CylinderGeometry(0.62, 0.62, 0.03, 24), iron, 0, 0.022, 0);
      // Operator huts ride on the deck.
      for (const c of a.deckCover) {
        const x = c.lx * M, z = c.ly * M, w = c.w * M, d = c.h * M, h = 90 * M;
        B.add(box(w, h, d, 1.2), mat('plankRed'), x, h / 2, z);
        B.add(box(w + 0.04, 0.22, d + 0.04), iron, x, 0.11, z);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(box(0.09, h, 0.09), flat(0x9c937c), x + sx * (w / 2), h / 2, z + sz * (d / 2));
        for (const s of [-1, 1]) {
          B.add(box(w + 0.24, 0.07, d / 2 + 0.2, 1.2), mat('corrugated'), x, h + 0.16, z + (s * d) / 4, s * 0.3);
          B.add(box(w * 0.66, 0.5, 0.02), kit.lit('window'), x, h * 0.7, z + s * (d / 2 + 0.012));
          B.add(box(w * 0.74, 0.06, 0.07), flat(0x9c937c), x, h * 0.7 - 0.29, z + s * (d / 2 + 0.03));
          B.add(box(0.02, 0.4, d * 0.5), kit.lit('window'), x + s * (w / 2 + 0.012), h * 0.72, z);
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
      for (const o of this.arena.crates) {
        const g = new THREE.Group(), s = o.w * M, h = o.height * M;
        const low = new THREE.Mesh(box(s, h * 0.56, s), mat('crate'));
        low.position.y = h * 0.28;
        const top = new THREE.Mesh(box(s * 0.82, h * 0.44, s * 0.82), mat('crate'));
        top.position.y = h * 0.78;
        top.rotation.y = 0.18;
        for (const m of [low, top]) { m.castShadow = m.receiveShadow = true; g.add(m); }
        g.position.set(o.x * M, 0, o.y * M);
        g.rotation.y = -o.a;
        this.scene.add(g);
        props.set('c' + Math.round(o.x) + ',' + Math.round(o.y), g);
      }
      for (const o of this.arena.barrels) {
        const g = new THREE.Group(), r = o.r * M, h = o.height * M;
        const drum = new THREE.Mesh(cyl(r, r, h, 18, 1), mat('metalRed'));
        drum.position.y = h / 2;
        g.add(drum);
        for (const y of [0.06, h * 0.35, h * 0.68, h - 0.02]) {
          const band = new THREE.Mesh(new THREE.TorusGeometry(r + 0.006, 0.022, 6, 20), flat(0x3a1a10, 0, 0.7, 0.3));
          band.rotation.x = Math.PI / 2;
          band.position.y = y;
          g.add(band);
        }
        const mark = new THREE.Mesh(cyl(r + 0.004, r + 0.004, 0.16, 18, 0, true), flat(0x9a7a2e, 0, 0.7));
        mark.position.y = h * 0.52;
        g.add(mark);
        g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
        g.position.set(o.x * M, 0, o.y * M);
        this.scene.add(g);
        props.set('b' + Math.round(o.x) + ',' + Math.round(o.y), g);
      }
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
