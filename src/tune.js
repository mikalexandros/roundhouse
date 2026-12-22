// Work saved without changing the picture.
//
// matrices: three.js works out every object's matrix again on every frame, moved or not, seen or not. A map holds
//   thousands of things that never move, so here an object that stands exactly where it stood keeps the matrix it has.
// env: the little painted skies that guns, clothes and machines reflect. Each is filtered once for the whole
//   session, whatever map or kit asks for it, and all are the size of the maps' own, so the same shader serves.
// single: see-through surfaces seen from both sides are drawn twice by three.js, back then front, and it sets the
//   material up again for each. Where the order cannot show, once gives the same picture.
// keep: painted surfaces are kept for the next visit to their map.
// pin: shaders that every map shares stay ready when the map they were made for goes.
(function (RH) {
  'use strict';

  function matrices(THREE) {
    const P = THREE.Object3D.prototype;
    if (P.updateMatrix.lean) return;
    P.updateMatrix = function () {
      const p = this.position, q = this.quaternion, s = this.scale;
      let c = this._was;
      if (!c) c = this._was = new Float64Array(10).fill(NaN);
      else if (this._under === this.parent && c[0] === p.x && c[1] === p.y && c[2] === p.z && c[3] === q._x && c[4] === q._y && c[5] === q._z && c[6] === q._w && c[7] === s.x && c[8] === s.y && c[9] === s.z) return;
      c[0] = p.x; c[1] = p.y; c[2] = p.z; c[3] = q._x; c[4] = q._y; c[5] = q._z; c[6] = q._w; c[7] = s.x; c[8] = s.y; c[9] = s.z;
      this._under = this.parent;
      this.matrix.compose(p, q, s);
      this.matrixWorldNeedsUpdate = true;
    };
    P.updateMatrix.lean = true;
    // For a frame, what hangs under a hidden thing is left out too; it is caught up when it shows (or is asked for).
    let frame = false;
    P.updateMatrixWorld = function (force) {
      if (this.matrixAutoUpdate) this.updateMatrix();
      if (this.matrixWorldNeedsUpdate || force) {
        if (this.parent === null) this.matrixWorld.copy(this.matrix);
        else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
        this.matrixWorldNeedsUpdate = false;
        force = true;
      }
      if (frame && this.visible === false) { if (force) this._late = true; return; }
      if (this._late) { this._late = false; force = true; }
      const ch = this.children;
      for (let i = 0, n = ch.length; i < n; i++) { const c = ch[i]; if (c.matrixWorldAutoUpdate === true || force === true) c.updateMatrixWorld(force); }
    };
    THREE.Scene.prototype.updateMatrixWorld = function (force) {
      frame = !force;
      try { P.updateMatrixWorld.call(this, force); } finally { frame = false; }
    };
    // Turned or squashed straight through its matrix: worked out afresh next time.
    const apply = P.applyMatrix4;
    P.applyMatrix4 = function (m) { this._was = null; const r = apply.call(this, m); this._was = null; return r; };
  }

  const ENV = new Map();
  function env(THREE, key, paint) {
    let t = ENV.get(key);
    if (t) return t;
    const src = paint(), c = document.createElement('canvas');
    // 1024 round the horizon filters to the same size as a map's own surroundings (256 to a side).
    c.width = 1024; c.height = 512;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, 1024, 512);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.userData.shared = true;
    ENV.set(key, t);
    return t;
  }

  // Whether every triangle of a mesh lies in one plane (a pane, a decal, a card).
  const FLAT = new WeakMap();
  function flat(g) {
    if (FLAT.has(g)) return FLAT.get(g);
    const p = g.attributes.position, a = p && p.array;
    let ok = !!a && !p.isInterleavedBufferAttribute && p.count >= 3 && p.usage === 35044 && !Object.keys(g.morphAttributes).length;
    if (ok) {
      const ix = g.index, n = ix ? ix.count : p.count, at = (i) => (ix ? ix.getX(i) : i) * 3;
      let nx = 0, ny = 0, nz = 0, d = 0, have = false;
      for (let i = 0; i + 2 < n && ok; i += 3) {
        const A = at(i), B = at(i + 1), C = at(i + 2);
        const ux = a[B] - a[A], uy = a[B + 1] - a[A + 1], uz = a[B + 2] - a[A + 2], vx = a[C] - a[A], vy = a[C + 1] - a[A + 1], vz = a[C + 2] - a[A + 2];
        let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        const l = Math.hypot(x, y, z);
        if (l < 1e-12) continue;
        x /= l; y /= l; z /= l;
        if (!have) { nx = x; ny = y; nz = z; d = x * a[A] + y * a[A + 1] + z * a[A + 2]; have = true; }
        ok = Math.abs(nx * x + ny * y + nz * z) > 0.99999 && [A, B, C].every((k) => Math.abs(nx * a[k] + ny * a[k + 1] + nz * a[k + 2] - d) < 1e-4);
      }
    }
    FLAT.set(g, ok);
    return ok;
  }
  function single(THREE, roots) {
    const seen = new Map();
    for (const root of roots) root.traverse((o) => {
      if (!o.geometry) return;
      for (const m of [].concat(o.material || [])) {
        if (!m || !m.transparent || m.side !== THREE.DoubleSide || m.forceSinglePass) continue;
        // Light added to light comes to the same in any order.
        const adds = m.blending === THREE.AdditiveBlending && !m.depthWrite;
        const ok = adds || (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !m.isShaderMaterial && !m.displacementMap && flat(o.geometry));
        seen.set(m, seen.has(m) ? seen.get(m) && ok : ok);
      }
    });
    for (const [m, ok] of seen) if (ok) m.forceSinglePass = true;
  }

  // The shaders the shadow maps are drawn with. renderer.compile leaves those out, so they used to be asked for, and
  // waited for, one after another in the first frame of a map. One stand-in for each sort of thing that casts one.
  const SHADES = new Map();
  let aim = null;
  function shades(renderer, scene, camera) {
    const THREE = globalThis.THREE, T = THREE, side = { [T.FrontSide]: T.BackSide, [T.BackSide]: T.FrontSide, [T.DoubleSide]: T.DoubleSide };
    if (!renderer.shadowMap.enabled) return;
    let sun = false, lamp = false;
    scene.traverseVisible((o) => { if (o.isLight && o.castShadow) { if (o.isPointLight) lamp = true; else sun = true; } });
    const seen = new Set(), list = [];
    scene.traverse((o) => {
      if (!o.castShadow || !o.geometry || !(o.isMesh || o.isLine || o.isPoints)) return;
      for (const m of [].concat(o.material || [])) {
        if (!m) continue;
        const s = m.shadowSide !== null && m.shadowSide !== undefined ? m.shadowSide : side[m.side];
        for (const far of [false, true]) {
          if (!(far ? lamp : sun) || (far ? o.customDistanceMaterial : o.customDepthMaterial)) continue;
          const g = o.geometry, sig = [far, s, !!m.map, m.map && m.map.channel, !!m.alphaMap, m.alphaTest > 0, !!m.displacementMap, !!o.isInstancedMesh, !!o.instanceColor, !!o.isSkinnedMesh, !!g.attributes.color && g.attributes.color.itemSize, Object.keys(g.morphAttributes).length, !!g.attributes.uv1, !!g.attributes.tangent].join();
          if (seen.has(sig)) continue;
          seen.add(sig);
          let d = SHADES.get(sig);
          if (!d) SHADES.set(sig, (d = far ? new T.MeshDistanceMaterial() : new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })));
          d.side = s; d.map = m.map || null; d.alphaMap = m.alphaMap || null; d.alphaTest = m.alphaTest; d.displacementMap = m.displacementMap || null;
          list.push(Object.create(o, { material: { value: d } }));
        }
      }
    });
    if (!list.length) return;
    const fog = scene.fog, env = scene.environment, was = renderer.getRenderTarget();
    scene.fog = null; scene.environment = null;
    try {
      renderer.setRenderTarget(aim || (aim = new T.WebGLRenderTarget(4, 4)));
      renderer.compile({ traverse(f) { list.forEach(f); }, traverseVisible() {} }, camera, scene);
    } finally { scene.fog = fog; scene.environment = env; renderer.setRenderTarget(was); }
  }

  // Only three.js's own shaders: a hand-written one gets a new number each time it is made, so is never met again.
  const pinned = new WeakSet();
  function pin(renderer) {
    for (const p of renderer.info.programs || []) if (!pinned.has(p) && !/^\d/.test(p.cacheKey)) { pinned.add(p); p.usedTimes++; }
  }
  // Whether every shader asked for so far has been built. Most browsers build them beside the page and can say how
  // far they are; one that cannot is asked for a few at a time, so the page never stands still for long.
  const asked = new WeakSet();
  function ready(renderer) {
    const list = renderer.info.programs || [];
    if (renderer.extensions.has('KHR_parallel_shader_compile')) return list.every((p) => p.isReady());
    const end = performance.now() + 24;
    for (const p of list) {
      if (asked.has(p)) continue;
      if (performance.now() > end) return false;
      asked.add(p);
      p.getUniforms();
    }
    return true;
  }

  // What a map's painters made, kept for the next visit where the machine has the memory for it.
  const roomy = (globalThis.navigator && navigator.deviceMemory || 0) >= 8, kept = new Map();
  function keep(key, make) {
    let c = kept.get(key);
    if (!c) { c = make(); if (roomy) kept.set(key, c); }
    return c;
  }

  RH.tune = { roomy, keep, matrices, env, single, shades, pin, ready };
})(globalThis.RH = globalThis.RH || {});
