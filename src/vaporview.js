// What people carry turns to cloud (Cloudhouse; the rules are at the end of src/spirit.js). Cloud wells up out of a gun, a
// jetpack or a dog where its surface is, in a wave from one end to the other, until the thing stands there in cloud; then the
// thing itself is gone, and its cloud swells, comes apart from that same end and blows away. The sidearm comes back the
// other way round.
// No model needs anything for this: spots are picked all over its surface (shape) and every spot carries one head of cloud.
// A head is a flat card that draws a lumpy ball with a true depth, so that heads melt into one body like the clouds of the
// map, in the same light, with a card of loose cloud out of the map's own picture over it.
(function (RH) {
  'use strict';
  const M = 1 / 40, TAU = Math.PI * 2;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const swell = (x) => { x = clamp01(x) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; }; // a little past full size, and back
  const small = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? 0.6 : 1;

  // ---- Heads of cloud, drawn all in two calls -----------------------------------------------------
  class Heads {
    // lens: for the scene of the first-person view, which stands still while the world turns round it.
    constructor(THREE, U, max, lens) {
      this.max = max; this.n = 0;
      const g = (this.geo = new THREE.InstancedBufferGeometry()), at = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      this.at = at('at'); this.sd = at('sd'); this.no = at('no'); g.instanceCount = 0;
      this.own = { uTo: { value: new THREE.Matrix3() }, uEye: { value: new THREE.Vector3() }, uFar: { value: lens ? 0 : 1 } };
      const uniforms = Object.assign({}, U, this.own), G = RH.NIMBUS_GLSL;
      const vert = (loose) => `attribute vec4 at, sd, no; varying vec2 vQ; varying vec3 vV, vO, vR, vF, vC; varying vec4 vS; varying float vZ, vK; ${loose ? 'varying vec2 vU; uniform float uT;' : ''}
        void main(){
          vec4 v = viewMatrix * vec4(at.xyz, 1.); vS = sd; vO = no.xyz; vK = no.w; vZ = at.w; vC = at.xyz;
          vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vF = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float ang = sd.x * 6.283, s = sin(ang), c = cos(ang), z = at.w * ${loose ? '2.15' : '1.3'};
          vQ = position.xy * ${loose ? '1.' : '1.3'}; vec2 q = position.xy;
          ${loose ? `float id = floor(fract(sd.x * 7.31) * 6.), f = sd.x > .5 ? 1. : -1., a = (sd.x - .5) * 1.4 + sin(uT * .7 + ang) * .12; q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q * vec2(1.15, 1.);
          vU = (vec2(mod(id, 3.), floor(id / 3.)) + vec2(position.x * f, -position.y) * .485 + .5) / vec2(3., 2.); v.xyz *= 1. - min(.4, at.w * .9 / max(-v.z, .05)); if (sd.w < .004) z = 0.;` : 'if (sd.y > .995) z = 0.;'}
          v.xy += q * z; vV = v.xyz; gl_Position = projectionMatrix * v; }`;
      const top = `precision highp float; varying vec2 vQ; varying vec3 vV, vO, vR, vF, vC; varying vec4 vS; varying float vZ, vK; uniform mat3 uTo; uniform vec3 uEye; uniform float uFar; uniform sampler2D tG, tPuff; uniform mat4 projectionMatrix;
        vec3 vW; ${G}`;
      const mk = (o) => new THREE.ShaderMaterial(Object.assign({ uniforms, transparent: true, fog: false }, o));
      // The heads themselves. sd: seed, how far it has worn away, how much sun gets here, how much loose cloud. no: the way out of the thing.
      const core = new THREE.Mesh(g, mk({ vertexShader: vert(false), depthWrite: true, fragmentShader: `${top}
        void main(){
          float ang = vS.x * 6.283; mat2 T = mat2(cos(ang), sin(ang), -sin(ang), cos(ang));
          vec2 u = T * vQ; vec4 a = texture2D(tG, u * .15 + vS.x * 3.7), b = texture2D(tG, u * .41 + vS.x * 9.1 + uT * .012);
          float worn = vS.y, r = length(vQ), R = (.8 + .62 * (a.b - .42) + .34 * (b.b - .4)) * (1. - .5 * worn);
          // Worn away it goes ragged from the rim inwards, and then holes open.
          R -= worn * .75 * b.a; float aw = fwidth(r) * 1.4; if (r > R || a.a * .75 + b.b * .4 < worn * 1.02 - .12) discard;
          float q = r / R, z = sqrt(max(0., 1. - q * q));
          vec2 sl = ((a.rg - .5) * 1.5 + (b.rg - .5) * .7) * T;
          vec3 F = cross(vR, vF), n = normalize(vec3(vQ / R * .8 - sl * 1.05, z + .42)), N = normalize(vR * n.x + vF * n.y + F * n.z); N = normalize(mix(N, vO, .5 * (1. - worn)));
          N = normalize(uTo * N); vW = uTo * vC + uEye; vec3 V = normalize(uTo * -(vR * vV.x + vF * vV.y + F * vV.z));
          float cav = clamp(a.b * .75 + b.b * .3 + .22 * z - .02 + .25 * worn, 0., 1.);
          vec3 c = cloudLight(N, V, cav, vS.z); c = mix(c, uLit * .96, .13 + .12 * N.y);
          c = soft(mix(c, air(c, vW), uFar)); gl_FragColor = vec4(c, smoothstep(R, R - aw, r) * vK);
          #include <colorspace_fragment>
          vec4 p = projectionMatrix * vec4(vV.xy, vV.z + (z * .8 + .35) * vZ, 1.); gl_FragDepth = clamp(.5 + .5 * p.z / p.w, 0., 1.); }` }));
      const loose = new THREE.Mesh(g, mk({ vertexShader: vert(true), depthWrite: false, fragmentShader: `${top} varying vec2 vU;
        void main(){ float A = texture2D(tPuff, vec2(vU.x, 1. - (vU.y * .5 + .5))).r * vS.w; if (A < .006) discard; float L = texture2D(tPuff, vec2(vU.x, 1. - vU.y * .5)).r;
          vW = uTo * vC + uEye; vec3 F = cross(vR, vF), V = normalize(uTo * -(vR * vV.x + vF * vV.y + F * vV.z)); float thru = pow(max(0., dot(-V, SUN)), 3.);
          vec3 c = heapLight(L * mix(.62, 1.04, vS.z) + .06 * vQ.y, A, thru * vS.z), g = uGold.xyz - vW; c += vec3(1., .72, .28) * uGold.w * .6 / (1. + dot(g, g) * .012);
          gl_FragColor = vec4(soft(mix(c, air(c, vW), uFar)), A);
          #include <colorspace_fragment>
        }` }));
      core.frustumCulled = loose.frustumCulled = false; core.renderOrder = 3; loose.renderOrder = 4;
      this.g = new THREE.Group(); this.g.add(core, loose); this.mats = [core.material, loose.material];
      this.air = []; // heads that belong to nothing any more
    }
    begin() { this.n = 0; }
    // r: size. worn: 0 whole, 1 gone. fluff: loose cloud round it. nx, ny, nz: the way out of what it covers. a: how solid.
    put(x, y, z, r, seed, worn, fluff, nx, ny, nz, sun, a) {
      const i = this.n; if (i >= this.max || r <= 0.0005) return; this.n++;
      const A = this.at.array, S = this.sd.array, N = this.no.array, o = i * 4;
      A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = r; S[o] = seed; S[o + 1] = worn; S[o + 2] = sun === undefined ? 0.95 : sun; S[o + 3] = fluff; N[o] = nx || 0; N[o + 1] = ny === undefined ? 1 : ny; N[o + 2] = nz || 0; N[o + 3] = a === undefined ? 1 : a;
    }
    // Let go: it drifts on by itself, up, and thins out. o: { life, rise, wild, grow, fluff, worn }
    free(x, y, z, vx, vy, vz, r, seed, o) {
      if (this.air.length > this.max * 0.8) this.air.shift();
      this.air.push({ x, y, z, vx, vy, vz, r, seed, t: 0, L: o.life, rise: o.rise, wild: o.wild, grow: o.grow, fluff: o.fluff, worn: o.worn || 0 });
    }
    drift(dt) {
      const A = this.air, drag = Math.exp(-dt * 1.7);
      let n = 0;
      for (let i = 0; i < A.length; i++) {
        const q = A[i]; q.t += dt; const k = q.t / q.L; if (k >= 1) continue;
        // It curls: each goes round its own small circles, wider the longer it is out.
        const w = q.seed * 40 + q.t * (2.2 + 2 * q.seed), c = q.wild * (0.4 + k);
        q.vx = q.vx * drag + Math.cos(w) * c * dt; q.vz = q.vz * drag + Math.sin(w * 0.9 + q.seed * 9) * c * dt; q.vy = q.vy * drag + (q.rise + Math.sin(w * 1.3) * c * 0.5) * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        const s = q.r * (1 + q.grow * (1 - (1 - k) * (1 - k)));
        this.put(q.x, q.y, q.z, s, q.seed, Math.max(q.worn, smooth((k - 0.08) / 0.8)), q.fluff * smooth(k * 7) * (1 - smooth((k - 0.3) / 0.7)), 0, 1, 0);
        A[n++] = q;
      }
      A.length = n;
    }
    end() {
      this.geo.instanceCount = this.n; this.g.visible = this.n > 0; if (!this.n) return;
      for (const a of [this.at, this.sd, this.no]) { if (a.clearUpdateRanges) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); } a.needsUpdate = true; } // only what is used is sent
    }
    dispose() { if (this.g.parent) this.g.parent.remove(this.g); this.geo.dispose(); for (const m of this.mats) m.dispose(); }
  }

  // ---- Spots all over the surface of a model --------------------------------------------------------
  // In the model's own space, spread as evenly as can be, the first few already spread over all of it. n: how many.
  // Returns { p, o (the way out), w (0 where the wave begins, 1 where it ends), n, far (how far a spot is from the next, by
  // how many are used), size, mid }.
  function shape(THREE, root, n, axis) {
    root.updateWorldMatrix(true, true);
    const back = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4(), V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], N = new THREE.Vector3(), Q = new THREE.Vector3(), E = new THREE.Vector3();
    const parts = []; let all = 0;
    const walk = (o) => {
      if (!o.visible && o !== root) return;
      const mat = o.material && (Array.isArray(o.material) ? o.material[0] : o.material), P = o.isMesh && o.geometry && o.geometry.attributes.position;
      if (P && !o.isInstancedMesh && !/^fused/.test(o.name) && !(mat && ((mat.transparent && !(mat.opacity > 0.8)) || mat.blending === THREE.AdditiveBlending || mat.visible === false))) {
        const I = o.geometry.index, dr = o.geometry.drawRange, from = Math.floor((dr.start || 0) / 3), tris = Math.min(Math.floor((I ? I.count : P.count) / 3), from + (Number.isFinite(dr.count) ? Math.floor(dr.count / 3) : Infinity)), step = Math.max(1, Math.floor((tris - from) / 6000)), sums = [];
        m.multiplyMatrices(back, o.matrixWorld); let sum = 0;
        const at = (t, c) => (I ? I.getX(t * 3 + c) : t * 3 + c);
        for (let t = from; t < tris; t += step) { for (let c = 0; c < 3; c++) V[c].fromBufferAttribute(P, at(t, c)).applyMatrix4(m); sum += Q.subVectors(V[1], V[0]).cross(E.subVectors(V[2], V[0])).length() * step; sums.push(sum); }
        if (sum > 0) { parts.push({ o, P, at, from, step, sums, sum, m: m.clone() }); all += sum; }
      }
      for (const c of o.children) walk(c);
    };
    walk(root);
    if (!parts.length) return null;
    // More than are needed, by area; then again and again the one furthest from all that are taken.
    const C = Math.min(900, n * 6), cp = new Float32Array(C * 3), cn = new Float32Array(C * 3);
    let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < C; i++) {
      let a = ((i + rand()) / C) * all, k = 0; while (k < parts.length - 1 && a > parts[k].sum) { a -= parts[k].sum; k++; }
      const q = parts[k]; let lo = 0, hi = q.sums.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (q.sums[mid] < a) lo = mid + 1; else hi = mid; }
      const t = q.from + lo * q.step; let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      for (let c = 0; c < 3; c++) { const vi = q.at(t, c); V[c].fromBufferAttribute(q.P, vi); if (q.o.isSkinnedMesh) q.o.applyBoneTransform(vi, V[c]); V[c].applyMatrix4(q.m); }
      N.subVectors(V[1], V[0]).cross(Q.subVectors(V[2], V[0])).normalize();
      for (let c = 0; c < 3; c++) { const g = 'xyz'[c]; cp[i * 3 + c] = V[0][g] + (V[1][g] - V[0][g]) * u + (V[2][g] - V[0][g]) * v; cn[i * 3 + c] = N[g]; }
    }
    n = Math.min(n, C);
    const p = new Float32Array(n * 3), o = new Float32Array(n * 3), far = new Float32Array(n), D = new Float32Array(C).fill(Infinity), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      let b = 0; if (i) for (let j = 1; j < C; j++) if (D[j] > D[b]) b = j;
      far[i] = i ? Math.sqrt(D[b]) : 0;
      const x = cp[b * 3], y = cp[b * 3 + 1], z = cp[b * 3 + 2];
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; o[i * 3] = cn[b * 3]; o[i * 3 + 1] = cn[b * 3 + 1]; o[i * 3 + 2] = cn[b * 3 + 2];
      for (let j = 0; j < C; j++) { const d = (cp[j * 3] - x) ** 2 + (cp[j * 3 + 1] - y) ** 2 + (cp[j * 3 + 2] - z) ** 2; if (d < D[j]) D[j] = d; }
      [x, y, z].forEach((v, c) => { lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); });
    }
    far[0] = far[1] || 0.1;
    const ax = axis === undefined ? 0 : axis, w = new Float32Array(n), L = hi[ax] - lo[ax] || 1;
    for (let i = 0; i < n; i++) w[i] = clamp01((hi[ax] - p[i * 3 + ax]) / L * 0.86 + 0.14 * rand());
    return { p, o, w, n, far, size: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), mid: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2] };
  }

  // ---- One thing on its way into cloud, or out of it -------------------------------------------------
  // o: { shape, n: how many heads, heads: where they are drawn, at(m): fills in where the thing stands now (false: it is not
  //   there any more), clock(): how far the player's own clock says it is (0..1, or -1: it no longer says), T: how long it takes,
  //   air: how it blows away, back: it gathers instead, grown(u): told how far it is }
  class Turn {
    constructor(THREE, o) {
      Object.assign(this, o);
      const n = (this.n = Math.max(8, Math.min(this.shape.n, Math.round(this.n * small)))); // fewer heads are bigger ones
      this.m = new THREE.Matrix4(); this.was = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.seen = false;
      this.r = this.shape.far[n - 1] * 0.92; this.off = new Uint8Array(n); this.left = n; this.u = 0;
      this.sd = Float32Array.from({ length: n }, () => Math.random()); this.jig = Float32Array.from({ length: n }, () => 0.68 + 0.85 * Math.pow(Math.random(), 1.7));
      this.t = 0;
    }
    // Returns false when there is nothing left to do.
    step(dt) {
      const c = this.clock ? this.clock() : -1;
      // The player's clock leads; where it stops, this one goes on by itself.
      this.u = c >= 0 ? (this.u ? this.u + (c - this.u) * Math.min(1, dt * 14) + dt / this.T * 0.2 : c) : this.u + dt / this.T;
      if (c >= 0) this.u = Math.min(this.u, c + 0.03);
      this.t += dt;
      if (this.at(this.m)) {
        const e = this.m.elements;
        if (this.seen && dt > 0) { const k = 1 - Math.exp(-dt * 12); this.vel.x += ((e[12] - this.was.x) / dt - this.vel.x) * k; this.vel.y += ((e[13] - this.was.y) / dt - this.vel.y) * k; this.vel.z += ((e[14] - this.was.z) / dt - this.vel.z) * k; }
        this.was.set(e[12], e[13], e[14]); this.seen = true;
        if (this.vel.lengthSq() > 144) this.vel.setLength(12);
      } else if (!this.seen) return this.u < 1; else if (!this.back) this.lost = true; else return false;
      return this.back ? this.gather() : this.go();
    }
    go() {
      const fluff = this.near ? 0.42 : 0.55;
      const { shape: S, m, heads: H, r, sd, jig, off, air, t } = this, e = m.elements, u = this.u, k = Math.hypot(e[0], e[1], e[2]);
      for (let i = 0; i < this.n; i++) {
        if (off[i]) continue;
        const w = S.w[i], a = clamp01((u - w * 0.37) / 0.2);
        if (a <= 0) { if (this.lost) { off[i] = 1; this.left--; } continue; }
        const j = i * 3, puff = smooth((u - 0.5) / 0.4), out = r * (-0.15 + 0.5 * puff + 0.1 * Math.sin(t * 5 + sd[i] * 30)), wob = r * 0.2 * puff;
        const x = S.p[j] + S.o[j] * out + wob * Math.sin(t * 3.1 + sd[i] * 50), y = S.p[j + 1] + S.o[j + 1] * out + wob * Math.sin(t * 2.7 + sd[i] * 70), z = S.p[j + 2] + S.o[j + 2] * out;
        const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
        const nx = (e[0] * S.o[j] + e[4] * S.o[j + 1] + e[8] * S.o[j + 2]) / k, ny = (e[1] * S.o[j] + e[5] * S.o[j + 1] + e[9] * S.o[j + 2]) / k, nz = (e[2] * S.o[j] + e[6] * S.o[j + 1] + e[10] * S.o[j + 2]) / k;
        const R = r * k * jig[i] * swell(a) * (1 + 0.4 * puff);
        if (this.lost || u > 0.6 + 0.4 * w) {
          // Off it goes, with what the thing had of speed, away from it and up.
          off[i] = 1; this.left--; const f = air.push;
          H.free(X, Y, Z, this.vel.x * 0.55 + nx * f * rnd(0.3, 1) + rnd(-0.3, 0.3) * f, this.vel.y * 0.4 + ny * f * 0.6 + f * rnd(0.3, 1), this.vel.z * 0.55 + nz * f * rnd(0.3, 1) + rnd(-0.3, 0.3) * f, R, sd[i], { life: air.life * rnd(0.6, 1.25), rise: air.rise, wild: air.wild, grow: rnd(0.5, 1.3), fluff });
          continue;
        }
        H.put(X, Y, Z, R, sd[i], 0, (0.24 + 0.3 * puff) * a, nx, ny, nz);
      }
      return this.left > 0;
    }
    // Out of the air: they come in on a turn, lie down where the surface will be, and sink into it.
    gather() {
      const { shape: S, m, heads: H, r, sd, jig, t } = this, e = m.elements, u = this.u, k = Math.hypot(e[0], e[1], e[2]); let any = false;
      for (let i = 0; i < this.n; i++) {
        const w = 1 - S.w[i], a = smooth((u - w * 0.22) / 0.46), gone = smooth((u - 0.76 - w * 0.3) / 0.24);
        if (gone >= 1) continue; any = true; if (u < w * 0.22) continue;
        const j = i * 3, q = 1 - a, g = sd[i] * TAU + q * 3.4, far = q * this.reach / k, x = S.p[j] - S.o[j] * r * 0.3 * gone, y = S.p[j + 1] - S.o[j + 1] * r * 0.3 * gone, z = S.p[j + 2] - S.o[j + 2] * r * 0.3 * gone;
        const X = e[0] * x + e[4] * y + e[8] * z + e[12] + Math.cos(g) * far * k * (0.5 + jig[i] * 0.5), Y = e[1] * x + e[5] * y + e[9] * z + e[13] + (0.55 * Math.sin(g * 1.3) - 0.25) * far * k, Z = e[2] * x + e[6] * y + e[10] * z + e[14] + Math.sin(g) * far * k * 0.7;
        const nx = (e[0] * S.o[j] + e[4] * S.o[j + 1] + e[8] * S.o[j + 2]) / k, ny = (e[1] * S.o[j] + e[5] * S.o[j + 1] + e[9] * S.o[j + 2]) / k, nz = (e[2] * S.o[j] + e[6] * S.o[j + 1] + e[10] * S.o[j + 2]) / k;
        H.put(X, Y, Z, r * k * jig[i] * (0.5 + 0.6 * smooth((u - w * 0.22) / 0.2)) * (1 - gone), sd[i], 0.62 * q + 0.35 * gone, 0.16 + 0.4 * q * smooth((u - w * 0.22) / 0.1), nx, ny, nz);
      }
      return any;
    }
  }

  const AIR = { push: 0.75, life: 1.7, rise: 0.75, wild: 2.4 }, NEAR = { push: 0.3, life: 1.15, rise: 0.38, wild: 1 };

  // ---- Everything of it in one view -------------------------------------------------------------------
  class Vapors {
    constructor(view) {
      this.view = view; this.THREE = view.THREE; this.U = view.world.U; this.gear = view.gear;
      this.world = new Heads(view.THREE, this.U, Math.round(4200 * small)); view.scene.add(this.world.g);
      this.turns = []; this.near = []; this.shapes = new Map(); this.list = []; this.rings = [];
      this.last = []; this.lens = []; this.props = new Map(); this.game = null; this.t = 0;
      this.v = new view.THREE.Vector3(); this.tm = new view.THREE.Matrix4(); this.q = new view.THREE.Quaternion(); this.s = new view.THREE.Vector3(); this.e = new view.THREE.Euler();
      for (const e of view.eyes || []) this.eye(e);
    }
    dispose() { this.clear(); this.world.dispose(); for (const L of this.lens) if (L) { L.heads.dispose(); if (L.hands.parent) L.hands.parent.remove(L.hands); if (L.bag.parent) L.bag.parent.remove(L.bag); } this.lens = []; }
    clear() { for (const q of this.near.concat(this.turns)) if (q.end) q.end(); this.turns = []; this.near = []; this.rings = []; this.last = []; this.world.air.length = 0; for (const L of this.lens) if (L) L.heads.air.length = 0; }

    // What a seat needs in its own little scene: heads of cloud, two empty hands, and room for the things that float by.
    eye(eye) {
      let L = this.lens[eye.id]; if (L && L.eye === eye) return L;
      const THREE = this.THREE, heads = new Heads(THREE, this.U, Math.round(2000 * small), true), hands = new THREE.Group(), bag = new THREE.Group();
      hands.visible = false;
      const kind = this.view.kindOf(eye.id), arms = [-1, 1].map((s) => {
        // The one open hand there is, turned up; the other is the same in a mirror.
        const g = new THREE.Group(), m = RH.models.sleeve(this.gear, eye.id, 'open', kind); m.userData.how = 'open';
        g.add(m); g.scale.x = -s; hands.add(g); g.userData.arm = m; return g;
      });
      eye.vm.add(heads.g, hands, bag);
      // The four things that are no guns have never been in this scene: made and drawn for it once, now, while the map loads.
      for (const k of ['boots', 'jetpack', 'storm', 'tp']) { const m = this.prop(k); if (m) { m.visible = false; bag.add(m); } }
      return (this.lens[eye.id] = { eye, heads, hands, arms, bag, k: 0, wisp: 0 });
    }
    // A model of a thing to float in front of the eye (one of each, kept).
    prop(type) {
      if (this.props.has(type)) return this.props.get(type);
      const k = this.gear; let m = null;
      try { m = type === 'boots' ? RH.boots.model(k) : type === 'jetpack' ? RH.jetpack.model(k, true) : type === 'storm' ? RH.storm.model(k) : type === 'tp' ? RH.tp.model(k) : RH.models.solidWeapon(k, type); } catch (err) { console.error(err); }
      if (m) { const g = new this.THREE.Group(); g.add(m); g.userData.model = m; m = g; }
      this.props.set(type, m); return m;
    }
    shape(type) {
      let s = this.shapes.get(type);
      if (s === undefined) { const m = this.prop(type); if (m) { const g = m.userData.model, up = m.parent; if (up) up.remove(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); const see = m.visible; m.visible = true; s = shape(this.THREE, g, 240, type === 'jetpack' || type === 'boots' ? 1 : 0); m.visible = see; if (up) up.add(m); } this.shapes.set(type, s || null); }
      return s;
    }

    // Everything somebody has on them, best first.
    carried(p) {
      const out = [], make = (w) => RH.gunMake(w.type, w.v);
      const held = RH.heldMake(p); out.push([held, 'hand']);
      const other = p.slots && p.slots[1 - p.active]; if (other) out.push([make(other)]);
      if (p.weapon) out.push([RH.gunMake('pistol', p.pv)]); // the sidearm, wherever they keep it
      if (p.jet > 0) out.push(['jetpack', 'back']); if (p.storm > 0) out.push(['storm']); if (p.tp > 0) out.push(['tp']); if (p.boost > 0) out.push(['boots']);
      return out;
    }

    // It begins for somebody. mine: this is who looks out of here.
    start(game, p, mine) {
      const id = p.id, clock = () => (p.alive && p.vapT > 0 ? RH.vapor.turn(p) : -1), T = RH.spirit.VAPOR.turn, list = this.carried(p), rest = list.filter((q) => q[1] !== 'hand' && (mine || q[1] !== 'back'));
      const add = (o) => (o.near ? this.near : this.turns).push(new Turn(this.THREE, Object.assign({ clock, T, id, air: AIR, heads: this.world }, o)));
      const fig = this.view.fighters[id];
      if (!mine && fig) {
        const type = list[0][0], s = this.shape(type);
        if (s) add({ shape: s, n: 190, at: (m) => { const g = fig.guns && fig.guns[type]; if (!g || !p.alive) return false; g.updateWorldMatrix(true, false); m.copy(g.matrixWorld); return true; } });
        if (list.some((q) => q[1] === 'back')) {
          const s2 = this.shape('jetpack'), JV = this.view.jetView;
          if (s2) add({ shape: s2, n: 130, at: (m) => { const k = JV && JV.packs[id]; if (!k || !k.parent || !p.alive) return false; if (RH.vapor.turn(p) > RH.vapor.HIDE) k.g.visible = false; k.g.updateWorldMatrix(true, false); m.copy(k.g.matrixWorld); return true; } });
        }
        // What they have about them where nobody sees it comes out as cloud straight away, and goes round them.
        rest.forEach(([type2], i) => {
          const s3 = this.shape(type2); if (!s3) return; const k = 0.62 / s3.size, w0 = (i / rest.length) * TAU + 1; let e = 0;
          add({ shape: s3, n: 70, at: (m) => {
            if (!p.alive) return false; const u = RH.vapor.turn(p); e = Math.max(e, u); const w = w0 + e * 2.6 + p.aim, r = 0.25 + 0.5 * smooth(e * 2.4), q = this.q.setFromEuler(this.e.set(0.25 * Math.sin(w), -w * 1.3, 0.2));
            this.v.set(-s3.mid[0], -s3.mid[1], -s3.mid[2]).multiplyScalar(k).applyQuaternion(q); m.compose(this.v.add(this.s.set(p.x * M + Math.cos(w) * r, p.z * M + 0.75 + 0.45 * smooth(e * 1.6) + 0.1 * Math.sin(w * 2), p.y * M + Math.sin(w) * r)), q, this.s.set(k, k, k)); return true;
          } });
        });
      }
      if (mine) {
        const L = this.eye(this.view.eyes[id]), eye = L.eye, s = this.shape(list[0][0]);
        if (s) add({ near: true, heads: L.heads, air: NEAR, shape: s, n: 240, at: (m) => { const g = eye.guns[eye.make], gun = g && eye.make === list[0][0] && g.userData.gun; if (!gun || !p.alive) return false; gun.updateWorldMatrix(true, false); m.copy(gun.matrixWorld); return true; } });
        // The rest rises into view side by side, each in its own shape, and goes the same way.
        const wide = Math.min(0.2, 0.86 * Math.tan(27 * Math.PI / 180) * Math.min(2, eye.vmCam.aspect || 1.7) / Math.max(1, rest.length));
        rest.forEach(([type2], i) => {
          const s4 = this.shape(type2), prop = this.prop(type2); if (!s4 || !prop) return;
          const k = Math.min(0.21, wide * 1.05) / s4.size, model = prop.userData.model, x0 = (i - (rest.length - 1) / 2) * wide - 0.05; let e = 0;
          L.bag.add(prop); prop.visible = false;
          add({ near: true, heads: L.heads, air: NEAR, shape: s4, n: 110,
            end: () => { prop.visible = false; },
            at: (m) => {
              if (!p.alive || !(p.vapT > 0)) { prop.visible = false; return false; }
              const u = RH.vapor.turn(p); e = Math.max(e, u); const up = smooth((e * T - i * 0.07) / 0.42), q = this.q.setFromEuler(this.e.set(0.16, -0.5 + e * 1.5 + i * 0.4, 0.1 * Math.sin(e * 5 + i)));
              prop.scale.setScalar(k); prop.quaternion.copy(q); this.v.set(-s4.mid[0], -s4.mid[1], -s4.mid[2]).multiplyScalar(k).applyQuaternion(q);
              prop.position.set(x0, -0.52 + 0.45 * up - 0.03 * Math.abs(i - (rest.length - 1) / 2) + 0.012 * Math.sin(e * 6 + i * 2), -0.78).add(this.v);
              prop.visible = u < RH.vapor.HIDE; if (model.userData.tick && prop.visible && type2 !== 'jetpack') try { model.userData.tick(0.016, { time: this.t }); } catch (err) { /* stands still */ }
              prop.updateWorldMatrix(true, false); m.multiplyMatrices(prop.matrixWorld, model.matrix); return true;
            } });
        });
      }
    }
    // The sidearm on its way back.
    gather(game, p, mine) {
      const type = RH.gunMake('pistol', p.pv), s = this.shape(type), T = RH.spirit.VAPOR.back, id = p.id; if (!s) return;
      const o = { shape: s, n: mine ? 150 : 90, back: true, id, T, clock: () => (p.alive && p.bare > 0 && !p.weapon ? RH.vapor.back(p) : -1) };
      if (mine) { const L = this.eye(this.view.eyes[id]), eye = L.eye; this.near.push(new Turn(this.THREE, Object.assign(o, { heads: L.heads, reach: 0.22, at: (m) => { const g = eye.guns[eye.make], gun = g && g.userData.gun; if (!gun || !p.alive || p.weapon || p.vapT > 0) return false; gun.updateWorldMatrix(true, false); m.copy(gun.matrixWorld); return true; } }))); }
      else { const fig = this.view.fighters[id]; if (fig) this.turns.push(new Turn(this.THREE, Object.assign(o, { heads: this.world, reach: 0.6, at: (m) => { const g = fig.guns && fig.guns[type]; if (!g || !p.alive || p.weapon || p.vapT > 0) return false; g.updateWorldMatrix(true, false); m.copy(g.matrixWorld); return true; } }))); }
    }
    // A dog: from the tail to the nose, so that the grin goes last.
    dog(d, v) {
      const root = v.root, T = RH.spirit.VAPOR.turn; let gone = false, s = null;
      try { s = shape(this.THREE, root, Math.round(230 * small), 0); } catch (err) { console.error(err); } if (!s) return;
      for (let i = 0; i < s.n; i++) s.w[i] = 1 - s.w[i];
      const at = new this.THREE.Matrix4().copy(root.matrixWorld);
      this.turns.push(new Turn(this.THREE, { dog: d.id, shape: s, n: 230, heads: this.world, air: Object.assign({}, AIR, { rise: 0.9 }), T, clock: () => { const q = (this.game.pets || []).find((o) => o.id === d.id); if (!q || !(q.vapT > 0)) { gone = true; return -1; } return clamp01(1 - q.vapT / T); }, at: (m) => { if (!gone && root.parent) { root.updateWorldMatrix(true, false); at.copy(root.matrixWorld); } m.copy(at); return true; } }));
    }
    // A handful of cloud at a place in the world.
    puff(x, y, z, n, r, push) { for (let i = 0; i < n * small; i++) { const w = Math.random() * TAU, u = rnd(-0.3, 1), c = Math.sqrt(1 - Math.min(1, u * u)); this.world.free(x + Math.cos(w) * c * r, y + u * r, z + Math.sin(w) * c * r, Math.cos(w) * c * push, u * push + 0.3, Math.sin(w) * c * push, r * rnd(0.35, 0.8), Math.random(), { life: rnd(0.9, 1.9), rise: 0.6, wild: 2, grow: 1, fluff: 0.6 }); } }

    update(game, dt, ids) {
      const view = this.view, W = this.world, S = game.spirit, R = RH.spirit;
      if (this.game !== game) { this.clear(); this.game = game; }
      this.t += dt; W.begin(); W.own.uFar.value = 1;
      for (const e of view.eyes || []) this.eye(e);
      // On its way: the shapes of what they carry are worked out in the warning, one a frame.
      const act = S && S.acts.find((a) => a.k === 'vapor'), e = act ? R.since(act, game.time) : -1;
      if (act && e < R.VAPOR.at) {
        if (!this.ready || this.ready.id !== act.id) { const all = new Set(); for (const p of game.players) if (p.alive) for (const [k] of this.carried(p)) all.add(k); this.ready = { id: act.id, todo: [...all].filter((k) => !this.shapes.has(k)) }; }
        const k = this.ready.todo.pop(); if (k) this.shape(k);
        this.breathe(S, e / R.VAPOR.at, dt);
        // Wisps come off the guns already.
        if (e > 1.2 && dt > 0) for (const p of game.players) if (p.alive && Math.random() < dt * 9 * small && !(p.id === S.grace[0] && game.time < S.grace[1])) {
          if (ids.includes(p.id)) { const L = this.eye(view.eyes[p.id]), g = L.eye.guns[L.eye.make]; if (g) { g.updateWorldMatrix(true, false); this.v.set(0, 0.02, -Math.random() * (g.userData.muzzle || 0.4)); this.v.applyMatrix4(L.eye.rig.matrixWorld); L.heads.free(this.v.x, this.v.y, this.v.z, rnd(-0.05, 0.05), 0.06, 0, rnd(0.008, 0.02), Math.random(), { life: 0.9, rise: 0.25, wild: 0.6, grow: 1.5, fluff: 0.5, worn: 0.3 }); } }
          else { const f = view.fighters[p.id], g = f && f.guns && f.guns[f.type]; if (g) { this.v.set(rnd(0, 0.5), 0.05, 0).applyMatrix4(g.matrixWorld); W.free(this.v.x, this.v.y, this.v.z, 0, 0.2, 0, rnd(0.03, 0.07), Math.random(), { life: 1.1, rise: 0.6, wild: 1.6, grow: 1.4, fluff: 0.5, worn: 0.3 }); } }
        }
      }
      for (const q of game.events) {
        if (q.type === 'spvapor') this.rings.push({ x: q.x * M, z: q.y * M, y: (q.z || 0) * M, t: 0 });
        else if (q.type === 'tpoff' || q.type === 'vapdog') { if (q.type === 'vapdog' || (game.players[q.id] && game.players[q.id].bare > 0)) this.puff(q.x * M, q.z * M + 0.12, q.y * M, 16, 0.24, 0.8); }
      }
      this.ring(dt);
      // Who has begun, by what their own clocks say: a guest's screen goes by the same.
      for (const p of game.players) {
        const was = this.last[p.id] || (this.last[p.id] = { v: 0, b: 0 }), v = p.alive ? p.vapT || 0 : 0, b = p.alive && !p.weapon && !(v > 0) ? p.bare || 0 : 0, mine = ids.includes(p.id), T = R.VAPOR.back;
        if (v > 0 && !(was.v > 0)) this.start(game, p, mine);
        if (b > 0 && b < T && !(was.b > 0 && was.b < T)) this.gather(game, p, mine);
        was.v = v; was.b = b;
      }
      // Dogs: a moment in, when they stand.
      const fx = view.fx && view.fx.smileFx;
      if (fx) for (const d of game.pets || []) if (d.vapT > 0) { const v = fx.dogs.get(d.id), u = 1 - d.vapT / R.VAPOR.turn; if (!v) continue; if (u > 0.1 && v.vapor !== d.id) { v.vapor = d.id; this.dog(d, v); } if (u > 0.6) v.root.visible = false; }
      this.turns = this.turns.filter((q) => q.step(dt));
      W.drift(dt); W.end();
    }
    // The spirit draws the clouds in: they come from all round, turning, and go into it.
    breathe(S, k, dt) {
      const x = S.at.x * M, y = S.at.z * M, z = S.at.y * M, n = Math.round(64 * small);
      for (let i = 0; i < n; i++) {
        const h = (i * 0.618034) % 1, u = (this.t * (0.28 + 0.2 * k) + h * 5.3) % 1, a = h * TAU * 3 + u * 2.8 + i, d = 15 * (1 - u * u) + 1.2, q = smooth(u * 5) * smooth(k * 5) * (1 - smooth((u - 0.86) / 0.14));
        this.world.put(x + Math.cos(a) * d, y - 7.5 * (1 - u) * (1 - u) + 3.2 * Math.sin(i * 2.3) * (1 - u), z + Math.sin(a) * d, (1.15 - 0.75 * u) * q * (0.6 + 0.8 * h), h, 0.42 * (1 - q) + 0.2, 0.8 * q, 0, 1, 0);
      }
    }
    // It breathes out: a bank of cloud runs over the floor from the middle, as fast as things turn.
    ring(dt) {
      const V = RH.spirit.VAPOR.v * M * ((this.game.spirit && this.game.spirit.pace) || 1);
      this.rings = this.rings.filter((q) => {
        q.t += dt; const r = q.t * V, n = Math.round(150 * small), f = 1 - smooth((r - 34) / 22); if (r > 56) return false;
        for (let i = 0; i < n; i++) {
          const h = (i * 0.754877) % 1, a = (i / n) * TAU + h * 0.05, d = r - h * 5.5 * smooth(r / 12); if (d < 1) continue;
          const lift = 0.45 + 2.5 * Math.pow(1 - h, 2) * (0.6 + 0.4 * Math.sin(i * 1.9 + q.t * 9)), x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d, drop = Math.max(0, 1 - r / 9), s = (0.75 + 0.9 * ((i * 0.41) % 1)) * (1 - 0.35 * h) * Math.min(1, 0.35 + r / 14);
          this.world.put(x, lift + (q.y - 1) * drop * drop, z, s * (0.4 + 0.6 * f), h, 0.12 + 0.55 * h * h + 0.6 * (1 - f), 0.5 * f, Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5);
        }
        return true;
      });
    }

    // Out of somebody's own eyes, once their hands are where they will be drawn.
    hand(eye, p, dt) {
      const L = this.eye(eye), H = L.heads, cam = eye.camera;
      H.begin();
      cam.updateMatrixWorld(); H.own.uTo.value.setFromMatrix4(cam.matrixWorld); H.own.uEye.value.setFromMatrixPosition(cam.matrixWorld);
      eye.rig.updateWorldMatrix(true, false);
      this.near = this.near.filter((q) => { if (q.id !== eye.id) return true; const on = q.step(dt); if (!on && q.end) q.end(); return on; });
      // Two open hands with a last wisp in them, and then nothing.
      const none = p.alive && p.bare > 0 && !(p.vapT > 0) && !p.weapon && !(p.ladder >= 0) && !(p.dance > 0) && !(p.veh >= 0), want = none && RH.vapor.back(p) < 0.2 ? 1 : 0;
      L.k += (want - L.k) * (1 - Math.exp(-dt * (want ? 6 : 11)));
      const k = L.k, on = k > 0.02; if (L.hands.visible !== on) { L.hands.visible = on; if (on) for (const g of L.arms) RH.models.sleeve(this.gear, eye.id, 'open', this.view.kindOf(eye.id), g.userData.arm); }
      if (on) {
        const t = this.t, step = p.walk / 62, amp = eye.amp || 0;
        if (none) { if (!L.full || p.bare > L.full) L.full = p.bare; } else L.full = 0;
        const fresh = none && L.full ? 1 - smooth((L.full - p.bare - 1.4) / 1.2) : 0; // held up to be looked at, then they come down
        L.arms.forEach((g, i) => {
          const s = i ? 1 : -1, sw = Math.sin(Math.PI * step + (i ? Math.PI : 0)) * amp;
          g.position.set(s * (0.15 - 0.02 * fresh) + eye.tilt * -0.006, -0.235 + 0.05 * fresh - 0.24 * (1 - smooth(k)) + 0.005 * Math.sin(t * 1.9 + i) + 0.02 * sw, -0.43 - 0.045 * sw - 0.02 * fresh);
          g.rotation.set(0.12 * fresh + 0.1 * sw, 0, s * (0.16 * Math.sin(t * 1.3 + i * 2) * fresh + 0.05), 'YXZ');
        });
        L.wisp += dt * 26 * fresh * small;
        for (; L.wisp > 1; L.wisp--) { const s = Math.random() < 0.5 ? -1 : 1; H.free(s * 0.145 + rnd(-0.035, 0.035), -0.165 + rnd(-0.01, 0.01), -0.47 + rnd(-0.04, 0.04), rnd(-0.03, 0.03), rnd(0.03, 0.1), 0, rnd(0.01, 0.026), Math.random(), { life: rnd(0.7, 1.2), rise: 0.22, wild: 0.7, grow: 1.2, fluff: 0.5, worn: 0.2 }); }
      }
      H.drift(dt); H.end();
    }
  }

  RH.vaporView = function (view, game, dt, ids) {
    const on = view.arena.theme === 'nimbus' && view.world && view.world.U && RH.NIMBUS_GLSL && RH.spirit;
    if (view.vapors && (!on || view.vaporScene !== view.scene)) { view.vapors.dispose(); view.vapors = null; }
    if (!on) return;
    if (!view.vapors) { view.vaporScene = view.scene; view.vapors = new Vapors(view); }
    view.vapors.update(game, dt, ids || []);
  };
  RH.vaporHand = function (view, eye, p, dt) { if (view.vapors) view.vapors.hand(eye, p, dt); };

  // ---- Sounds ----
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    const LS = {
      // The breath out: a wall of soft air, with a chord that slides down through it.
      spvapor(v) { this.wet = 1; this.hiss(0.9 * v, 1.9, 900, 'lowpass', 0, 0); this.hiss(0.5 * v, 1.5, 2600, 'bandpass', 0, 0.5, 0.08); this.tone(0.6 * v, 1.5, 92, 40, 'sine', 0); [659, 523, 392, 330].forEach((f, i) => this.tone(0.13 * v, 1.9, f, f * 0.75, 'triangle', (i - 1.5) * 0.3, i * 0.06, 0.15)); },
      // One person's things: a long soft puff, and small glassy notes going up one after another.
      vapor(v, pan, dl, e, mine) { this.wet = 0.7; this.hiss(0.42 * v, 2, 1500, 'bandpass', pan, 0.6, dl); this.hiss(0.3 * v, 1.6, 420, 'lowpass', pan, 0, dl); const n = mine ? 9 : 4; for (let i = 0; i < n; i++) this.tone(0.06 * v, 0.55, 523 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19][i] / 12), 540 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19][i] / 12), 'sine', pan + (mine ? (i % 2 ? 0.25 : -0.25) : 0), dl + 0.15 + i * 0.17, 0.05); },
      vapgone(v, pan, dl) { this.wet = 0.8; this.hiss(0.5 * v, 0.5, 700, 'lowpass', pan, 0, dl); this.hiss(0.25 * v, 0.9, 3400, 'bandpass', pan, 0.4, dl); },
      vapdog(v, pan, dl) { this.wet = 0.8; this.hiss(0.4 * v, 0.6, 800, 'lowpass', pan, 0, dl); this.tone(0.14 * v, 0.7, 620, 1240, 'sine', pan, dl, 0.05); },
      vapback(v, pan, dl) { this.wet = 0.4; this.hiss(0.25 * v, 0.25, 1800, 'bandpass', pan, 0.8, dl); this.tone(0.14 * v, 0.09, 420, 700, 'triangle', pan, dl); this.tone(0.12 * v, 0.06, 1500, 1300, 'square', pan, dl + 0.09); },
    };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !this.on || !game || !game.spirit) return;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const e of events) {
        const fn = LS[e.type]; if (!fn) continue;
        const all = e.type === 'spvapor', mine = !!ear && e.id === ear.id && !all; let v = quiet ? 0.2 : 1, pan = 0, dl = 0; this.mf = 0; this.wet = 0.3;
        if (ear && !mine && !all) { const s = RH.spatial(e, ear, RH.audioRange.loud, null, false); v *= s.gain; pan = s.pan; dl = s.delay; this.mf = s.mf; }
        if (v > 0) fn.call(this, v, pan, dl, e, mine);
      }
    };
  }

  // ---- HUD ----
  if (RH.Hud) {
    const H = RH.Hud.prototype, consume = H.consume, update = H.update;
    H.consume = function (game, names) {
      consume.call(this, game, names);
      const S = game.spirit, toast = (pane, s) => { pane.toast = s; pane.toastT = 1.6; pane.toastFor = s; pane.toastTier = 0; };
      for (const e of game.events) for (const pane of this.panes) {
        if (e.type === 'vapgone' && e.id === pane.id) this.banner(pane, 'All gone', 'Grab a gun. Your sidearm comes back later', 2.4);
        else if (e.type === 'spvapor' && S && S.grace[0] === pane.id && game.time < S.grace[1]) toast(pane, 'Your halo kept your things');
        else if (e.type === 'vapback' && e.id === pane.id && !(game.players[pane.id].weapon)) toast(pane, 'Sidearm is back');
      }
    };
    // Mist over the picture while it happens to you.
    H.update = function (game, view, dt) {
      update.call(this, game, view, dt);
      for (const pane of this.panes) {
        const p = game.players[pane.id], u = p && p.alive && p.vapT > 0 ? RH.vapor.turn(p) : 0, o = u > 0 ? 0.62 * Math.sin(Math.PI * Math.min(1, u * 1.02)) : 0;
        if (!pane.vapEl) { if (!o) continue; const el = (pane.vapEl = document.createElement('div')); el.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:3;opacity:0;background:radial-gradient(ellipse at 50% 46%, transparent 38%, rgba(236,242,252,.5) 78%, rgba(255,250,240,.85))'; pane.node.appendChild(el); }
        if (pane.vapO !== o) { pane.vapO = o; pane.vapEl.style.opacity = o.toFixed(3); }
      }
    };
  }
})(globalThis.RH = globalThis.RH || {});
