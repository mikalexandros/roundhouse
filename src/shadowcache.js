// Shadow cache: the sun's shadow map without redrawing what has not moved.
//
// On the army base the shadow map is redrawn every frame because machines and the Leader move, and that
// redraw used to send every caster in the world (well over a thousand draws) through the shadow pass again.
// Here the casters that have stood still for a moment are drawn once into a cached copy of the map; each frame
// the cache is copied back (colour and depth) and only the casters that are moving are drawn on top. The map
// that comes out is the same one a full redraw makes: anything that moves, appears, vanishes or changes shape
// sends the cache to be rebuilt before it is used again.
//
// It wraps renderer.shadowMap.render and steps aside (full redraw, as before) whenever the case is not the plain
// one it handles: one directional light, WebGL2, a depth-packed (not VSM) shadow map.
(function (RH) {
  'use strict';

  // Layers used only while drawing the shadow map (cameras never look at them).
  const L_STATIC = 29, L_MOVING = 30;
  // Frames a caster must hold still before it joins the cache, and the least frames between rebuilds that only
  // add newly settled casters (a caster that moves or vanishes forces a rebuild at once).
  const SETTLE = 40, CALM = 45;
  // How far (metres, or the same in rotation terms) a cached caster may drift before it counts as moved:
  // far below one shadow texel, so nothing it draws can differ.
  const EPS = 1e-5;

  const VS = `in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const COPY_FS = `precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D map;
out highp vec4 outColor;
void main() { outColor = texelFetch(map, ivec2(gl_FragCoord.xy), 0); }`;
  // The same unpacking three.js uses for RGBA-packed depth, so the depth buffer gets back what was drawn.
  const RESTORE_FS = `precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D map;
out highp vec4 outColor;
const float UnpackDownscale = 255. / 256.;
const vec3 PackFactors = vec3(256. * 256. * 256., 256. * 256., 256.);
const vec4 UnpackFactors = UnpackDownscale / vec4(PackFactors, 1.);
void main() {
  vec4 c = texelFetch(map, ivec2(gl_FragCoord.xy), 0);
  outColor = c;
  gl_FragDepth = clamp(dot(c, UnpackFactors), 0.0, 1.0);
}`;

  function install(THREE, renderer) {
    const sm = renderer.shadowMap;
    if (!sm || sm.__cached || !renderer.capabilities || !renderer.capabilities.isWebGL2) return null;
    if (/[?&]noshadowcache\b/.test((globalThis.location && location.search) || '')) return null;
    const full = sm.render;
    sm.__cached = true;
    // shadowMap.bypassCache = true draws the plain way (for checking the cache against it).
    sm.bypassCache = false;
    // How often the map was rebuilt, reused with movers on top, or left as it was.
    const stats = (sm.cacheStats = { build: 0, reuse: 0, skip: 0, area: 0 });

    const recs = new Map();
    let frame = 0, lastBuild = -1e9, cache = null, cacheOk = false, lastMoving = -1, busy = false, off = false;
    const lightSnap = new Float64Array(16 * 3 + 4);
    let lightMap = null;

    const quadGeo = new THREE.BufferGeometry();
    quadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mk = (fs, depth) => new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms: { map: { value: null } },
      depthTest: depth, depthWrite: depth, depthFunc: THREE.AlwaysDepth, blending: THREE.NoBlending, toneMapped: false,
    });
    const copyMat = mk(COPY_FS, false), restoreMat = mk(RESTORE_FS, true);
    const quad = new THREE.Mesh(quadGeo, copyMat);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const blit = (mat, src, target) => {
      quad.material = mat;
      mat.uniforms.map.value = src;
      renderer.setRenderTarget(target);
      // Errors are looked for in these two whatever the renderer does for the rest, the first time they run.
      const look = renderer.debug.checkShaderErrors, first = !renderer.properties.get(mat).currentProgram;
      if (first) renderer.debug.checkShaderErrors = true;
      try { renderer.render(quadScene, quadCam); } finally { renderer.debug.checkShaderErrors = look; }
      // A device that cannot run these little shaders would leave the map wrong: stop caching there for good.
      const prog = renderer.properties.get(mat).currentProgram;
      if (prog && prog.diagnostics && prog.diagnostics.runnable === false) throw new Error('shadow cache shaders do not run here');
    };

    const sameM = (a, snap) => {
      for (let i = 0; i < 16; i++) if (Math.abs(a[i] - snap[i]) > EPS) return false;
      return true;
    };
    // What else a caster's shadow depends on, kept as plain numbers so the check makes no garbage:
    // geometry and its edits, instance count and matrices, the material(s), their edits, which faces they
    // draw, and for cut-out materials the textures that do the cutting.
    const K = 12;
    const matHash = (x) => {
      if (!x) return 0;
      let h = x.id * 7919 + x.version * 31 + (x.visible ? 1 : 0) + x.side * 3 + (x.shadowSide == null ? 17 : x.shadowSide * 5);
      if (x.alphaTest > 0 || x.alphaMap) {
        h = (Math.imul(h, 31) + Math.round(x.alphaTest * 1000)) | 0;
        if (x.map) h = (Math.imul(h, 31) + x.map.id * 13 + x.map.version) | 0;
        if (x.alphaMap) h = (Math.imul(h, 31) + x.alphaMap.id * 13 + x.alphaMap.version) | 0;
      }
      return h | 0;
    };
    const stamp = (o, out) => {
      const g = o.geometry, p = g && g.attributes && g.attributes.position, m = o.material;
      out[0] = g ? g.id : -1; out[1] = p ? p.version : -1; out[2] = g && g.index ? g.index.version : -1;
      out[3] = g ? g.drawRange.start : 0; out[4] = g ? g.drawRange.count : 0;
      out[5] = o.isInstancedMesh ? o.count : -1; out[6] = o.isInstancedMesh ? o.instanceMatrix.version : -1;
      if (Array.isArray(m)) {
        // Several materials: fold them into one number that changes if any of them does.
        let h = m.length;
        for (const x of m) h = (Math.imul(h, 31) + matHash(x)) | 0;
        out[7] = -1; out[8] = h;
      } else { out[7] = m ? m.id : -1; out[8] = matHash(m); }
      // Morph targets (the jet's nozzle petals): the weights, rounded far below anything a shadow could show.
      let h = 0;
      const mt = o.morphTargetInfluences;
      if (mt) for (let i = 0; i < mt.length; i++) h = (Math.imul(h, 31) + Math.round(mt[i] * 1e6)) | 0;
      out[9] = mt ? mt.length : 0; out[10] = h ^ (o.userData.pose | 0);
      // Geometry groups decide which faces each material draws.
      out[11] = g && g.groups ? g.groups.length : 0;
    };
    const tmp = new Float64Array(K);
    const sameStamp = (a) => { for (let i = 0; i < K; i++) if (a[i] !== tmp[i]) return false; return true; };

    // Things whose shadow can change without their matrix, geometry or material changing.
    const restless = (o) => (o.isSkinnedMesh && o.userData.pose === undefined) || o.customDepthMaterial || o.isLine || o.isPoints;

    // Walks the scene as the shadow pass does and sorts every caster into still or moving.
    // Returns 'build' (the cache must be rebuilt), 'reuse', or 'skip' (the map already holds the right thing).
    function classify(scene, camera, light) {
      frame++;
      let build = !cacheOk, settled = false, moving = 0;
      const stack = [scene];
      while (stack.length) {
        const o = stack.pop();
        if (o.visible === false) continue;
        const ch = o.children;
        for (let i = ch.length - 1; i >= 0; i--) stack.push(ch[i]);
        if (!(o.isMesh || o.isLine || o.isPoints) || !o.castShadow || o.layers.mask === 0) continue;
        const shown = o.layers.test(camera.layers);
        let r = recs.get(o);
        stamp(o, tmp);
        if (!r) {
          r = { snap: new Float64Array(16), st: new Float64Array(K), still: 0, cached: false, shown, seen: frame };
          r.snap.set(o.matrixWorld.elements);
          r.st.set(tmp);
          recs.set(o, r);
        } else {
          const same = r.shown === shown && sameStamp(r.st) && sameM(o.matrixWorld.elements, r.snap);
          if (same && !restless(o)) r.still++;
          else {
            r.still = 0;
            r.snap.set(o.matrixWorld.elements);
            r.st.set(tmp); r.shown = shown;
            if (r.cached) { r.cached = false; build = true; }
          }
        }
        r.seen = frame;
        if (!r.cached && r.still >= SETTLE) settled = true;
        if (!r.cached) moving++;
        // Bit 0 keeps what the cameras see; the shadow pass looks only at the one bit asked for.
        const L = o.layers;
        L.disable(L_STATIC); L.disable(L_MOVING);
        if (shown) L.enable(r.cached ? L_STATIC : L_MOVING);
      }
      // Hidden subtrees and removed objects: anything cached that was not met this time has gone.
      for (const [o, r] of recs) {
        if (r.seen === frame) continue;
        if (r.cached) build = true;
        o.layers.disable(L_STATIC); o.layers.disable(L_MOVING);
        recs.delete(o);
      }
      // The sun or its shadow box moved: everything is new.
      const sh = light.shadow;
      const snapNow = [light.matrixWorld.elements, light.target.matrixWorld.elements, sh.camera.projectionMatrix.elements];
      let lightSame = lightMap === sh.map;
      for (let k = 0; k < 3; k++) for (let i = 0; i < 16; i++) { const v = snapNow[k][i]; if (lightSnap[k * 16 + i] !== v) { lightSame = false; lightSnap[k * 16 + i] = v; } }
      if (lightSnap[48] !== sh.mapSize.x || lightSnap[49] !== sh.mapSize.y || lightSnap[50] !== sh.bias || lightSnap[51] !== sm.type) {
        lightSame = false; lightSnap[48] = sh.mapSize.x; lightSnap[49] = sh.mapSize.y; lightSnap[50] = sh.bias; lightSnap[51] = sm.type;
      }
      if (!lightSame) build = true;
      lightMap = sh.map;
      if (!build && settled && frame - lastBuild >= CALM) build = true;
      if (build) {
        // Everything that has settled joins the cache in this rebuild.
        moving = 0;
        for (const [o, r] of recs) {
          r.cached = r.still >= SETTLE;
          if (!r.cached) moving++;
          const L = o.layers;
          L.disable(L_STATIC); L.disable(L_MOVING);
          if (r.shown) L.enable(r.cached ? L_STATIC : L_MOVING);
        }
        return 'build';
      }
      if (moving === 0 && lastMoving === 0) return 'skip';
      lastMoving = moving;
      return 'reuse';
    }

    // The patch of the map (pixels, GL order) that the moving casters can touch: their bounding spheres seen from
    // the sun, plus a margin. null when nothing moves; 'all' when a caster's reach cannot be bounded that way.
    const ball = new THREE.Sphere(), one = new THREE.Sphere(), v = new THREE.Vector3(), mi = new THREE.Matrix4();
    // One caster's patch as [x0, y0, x1, y1], null if it has nothing to draw, or 'all'.
    function bound(o, cam, W, H) {
      // (three.js grows a geometry's bounding sphere to take in its morph targets, so morphs are bounded too.)
      // A skinned caster may say where it reaches (a world-space sphere); otherwise it could be anywhere.
      const own = o.userData.shadowBall;
      if ((o.isSkinnedMesh && !own) || o.isPoints || o.isLine) return 'all';
      const g = o.geometry;
      if (!own && !g.boundingSphere) g.computeBoundingSphere();
      if (own) ball.copy(own);
      else if (!g.boundingSphere || !isFinite(g.boundingSphere.radius)) return 'all';
      else if (o.isInstancedMesh) {
        // Instances may have moved since three.js last measured them: measure here without touching the mesh.
        ball.makeEmpty();
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, mi); one.copy(g.boundingSphere).applyMatrix4(mi); ball.union(one); }
        if (ball.isEmpty()) return null;
        ball.applyMatrix4(o.matrixWorld);
      } else ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      const e = cam.projectionMatrix.elements;
      v.copy(ball.center).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
      const cx = (v.x * 0.5 + 0.5) * W, cy = (v.y * 0.5 + 0.5) * H, rx = ball.radius * Math.abs(e[0]) * W / 2 + 3, ry = ball.radius * Math.abs(e[5]) * H / 2 + 3;
      if (!isFinite(cx) || !isFinite(cy) || !isFinite(rx) || !isFinite(ry)) return 'all';
      return [cx - rx, cy - ry, cx + rx, cy + ry];
    }
    // Patches as a short list of rectangles: overlapping or nearby ones are joined, and the list is kept short
    // by joining whichever pair grows least, so a mover in each corner does not mean restoring the whole map.
    const areaOf = (r) => (r[2] - r[0]) * (r[3] - r[1]);
    const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
    function addRect(list, r) {
      for (;;) {
        let hit = -1;
        for (let i = 0; i < list.length; i++) { if (areaOf(join(list[i], r)) <= areaOf(list[i]) + areaOf(r)) { hit = i; break; } }
        if (hit < 0) break;
        r = join(list[hit], r);
        list.splice(hit, 1);
      }
      list.push(r);
      while (list.length > 6) {
        let bi = 0, bj = 1, best = Infinity;
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
          const g = areaOf(join(list[i], list[j])) - areaOf(list[i]) - areaOf(list[j]);
          if (g < best) { best = g; bi = i; bj = j; }
        }
        const m = join(list[bi], list[bj]);
        list.splice(bj, 1); list.splice(bi, 1);
        addRect(list, m);
      }
      return list;
    }
    function reach(light, map) {
      const cam = light.shadow.camera, W = map.width, H = map.height, list = [];
      for (const [o, r] of recs) {
        if (r.cached || !r.shown) continue;
        const b = bound(o, cam, W, H);
        if (b === 'all') return 'all';
        if (!b) continue;
        const x0 = Math.max(0, Math.floor(b[0])), y0 = Math.max(0, Math.floor(b[1])), x1 = Math.min(W, Math.ceil(b[2])), y1 = Math.min(H, Math.ceil(b[3]));
        if (x0 < x1 && y0 < y1) addRect(list, [x0, y0, x1, y1]);
      }
      return list;
    }
    // Where last frame's movers were drawn (still to be wiped), in the same terms.
    let drawn = 'all';
    const union = (a, b) => {
      if (a === 'all' || b === 'all') return 'all';
      const list = a.slice();
      for (const r of b) addRect(list, r);
      return list;
    };

    sm.render = function (lights, scene, camera) {
      if (busy || off || this.bypassCache) return full.call(this, lights, scene, camera);
      if (this.enabled === false || (this.autoUpdate === false && this.needsUpdate === false) || !lights.length) return full.call(this, lights, scene, camera);
      const light = lights[0];
      const plain = lights.length === 1 && light.isDirectionalLight && light.shadow && this.type !== THREE.VSMShadowMap && light.shadow.map;
      if (!plain) { cacheOk = false; return full.call(this, lights, scene, camera); }
      busy = true;
      const prevTarget = renderer.getRenderTarget(), prevFace = renderer.getActiveCubeFace(), prevMip = renderer.getActiveMipmapLevel();
      const mask = camera.layers.mask, clear = renderer.clear, autoReset = renderer.info.autoReset;
      renderer.info.autoReset = false;
      try {
        const mode = classify(scene, camera, light);
        stats[mode]++;
        const map = light.shadow.map;
        if (mode === 'build') {
          if (!cache || cache.width !== map.width || cache.height !== map.height) {
            if (cache) cache.dispose();
            cache = new THREE.WebGLRenderTarget(map.width, map.height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
          }
          camera.layers.mask = 1 << L_STATIC;
          this.needsUpdate = true;
          full.call(this, lights, scene, camera);
          blit(copyMat, map.texture, cache);
          cacheOk = true;
          lastBuild = frame;
          lastMoving = -1;
          drawn = 'all';
        } else if (mode === 'reuse') {
          // Only the patch the movers touched last frame or will touch now differs from the cache.
          const now = reach(light, map), rects = union(drawn, now), total = map.width * map.height;
          let sum = 0;
          if (rects !== 'all') for (const r of rects) sum += areaOf(r);
          if (rects === 'all' || sum > 0.6 * total) {
            blit(restoreMat, cache.texture, map);
            stats.area += 1;
          } else {
            try {
              for (const r of rects) {
                map.scissor.set(r[0], r[1], r[2] - r[0], r[3] - r[1]); map.scissorTest = true;
                blit(restoreMat, cache.texture, map);
              }
            } finally { map.scissorTest = false; }
            stats.area += sum / total;
          }
          drawn = now;
        }
        if (mode !== 'skip') {
          // The moving casters on top, against the depth already there (no clear).
          renderer.clear = function () {};
          camera.layers.mask = 1 << L_MOVING;
          this.needsUpdate = true;
          full.call(this, lights, scene, camera);
          if (mode === 'build') drawn = reach(light, map);
        }
      } catch (err) {
        console.error(err);
        // Whatever went wrong, the plain way from now on.
        off = true;
        cacheOk = false;
        drawn = 'all';
        renderer.clear = clear;
        camera.layers.mask = mask;
        this.needsUpdate = true;
        full.call(this, lights, scene, camera);
      } finally {
        renderer.clear = clear;
        camera.layers.mask = mask;
        renderer.info.autoReset = autoReset;
        this.needsUpdate = false;
        renderer.setRenderTarget(prevTarget, prevFace, prevMip);
        busy = false;
      }
    };
    // A new map (setArena) starts from nothing.
    return { reset() { cacheOk = false; drawn = 'all'; recs.clear(); } };
  }

  RH.shadowCache = install;
})(globalThis.RH = globalThis.RH || {});
