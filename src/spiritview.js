// The spirit of Cloudhouse at work: where its body is and how it holds itself, the light it lives in, the streams that run to
// it, and everything it does to the floor below. Also its sounds and what the HUD says about it.
// All of it follows game.spirit and the events of src/spirit.js, so an online guest sees the same. The shapes themselves
// are in src/spiritform.js.
(function (RH) {
  'use strict';
  const F = RH.spiritForm, R = RH.spirit;
  if (!F || !R) return;
  const TAU = Math.PI * 2, M = 1 / 40;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const { GOLD, OUT, blend } = F;
  const h01 = (n) => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
  const NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }`;
  const CALM = { wing: 0.5, beat: 0.3, lift: 0.05, fold: 0, spin: 0.55, wild: 0, hot: 0, curl: 0.12, shape: 0 };
  const SIZE = [1, 1.35, 1.2, 1.12, 1.12, 1.08, 1, 0.92, 1, 1, 1], GRAINS = [F.N, 52000, 36000, 22000, 14000];
  // What hangs from each shape: places on it (metres, before it is turned), which way a ribbon leaves, how long, how wide.
  const HANG = {
    1: [[-0.35, -0.1, -3, -0.2, 0, -1, 7, 0.2], [0.35, -0.1, -3, 0.2, 0, -1, 7, 0.2], [0, -0.1, -3.2, 0, 0.1, -1, 9, 0.26]],
    2: [[-1.18, 1, 0.8, -0.2, -1, 0, 5, 0.14], [1.18, 1, 0.8, 0.2, -1, 0, 5, 0.14], [-1.1, -3.6, -0.3, -0.5, -0.5, -0.6, 8, 0.26], [1.1, -3.6, -0.3, 0.5, -0.5, -0.6, 8, 0.26], [0, -3.8, -0.9, 0, -0.5, -1, 9, 0.3], [0.3, 3.2, -0.4, 0.3, 0.6, -0.6, 6, 0.16], [-0.3, 3.2, -0.4, -0.3, 0.6, -0.6, 6, 0.16]],
    4: [[-0.5, -3.4, -0.2, -0.4, -0.6, -0.5, 8, 0.24], [0.5, -3.4, -0.2, 0.4, -0.6, -0.5, 8, 0.24], [0, -3.6, -0.4, 0, -0.6, -0.8, 9, 0.28]],
    5: [[-1.5, -5.6, -0.5, -0.5, -0.6, -0.6, 11, 0.34], [1.5, -5.6, -0.5, 0.5, -0.6, -0.6, 11, 0.34], [0, -6, -1, 0, -0.5, -1, 12, 0.36], [-2.2, 2.8, 0.7, -0.4, -0.6, 0.2, 6, 0.18], [2.2, 2.8, 0.7, 0.4, -0.6, 0.2, 6, 0.18], [0.5, 4.2, -0.5, 0.4, 0.7, -0.5, 8, 0.2], [-0.5, 4.2, -0.5, -0.4, 0.7, -0.5, 8, 0.2]],
    6: [[0, 1.2, -4.4, 0, 0.7, -1, 11, 0.5], [-1.4, 0.9, -4, -0.3, 0.6, -1, 10, 0.4], [1.4, 0.9, -4, 0.3, 0.6, -1, 10, 0.4], [-0.9, 0.3, -3.4, -0.6, 0.2, -0.8, 8, 0.3], [0.9, 0.3, -3.4, 0.6, 0.2, -0.8, 8, 0.3]],
    7: [[-4.4, 0, 0, -1, 0.1, -0.3, 11, 0.4], [4.4, 0, 0, 1, 0.1, -0.3, 11, 0.4], [-3, 2, -0.2, -0.6, 0.8, -0.3, 7, 0.22], [3, 2, -0.2, 0.6, 0.8, -0.3, 7, 0.22], [-1.2, 3, -0.2, -0.2, 1, -0.3, 6, 0.2], [1.2, 3, -0.2, 0.2, 1, -0.3, 6, 0.2], [-2, -2.4, 0.1, -0.2, -1, -0.1, 8, 0.24], [2, -2.4, 0.1, 0.2, -1, -0.1, 8, 0.24], [0, -2.8, 0.1, 0, -1, -0.1, 10, 0.28]],
  };

  // ---- Grains that fly by themselves: trails, bursts, and streams that go from one place to another ---------------
  class Grains {
    constructor(THREE, shared) {
      const n = (this.n = 5000), g = new THREE.BufferGeometry();
      this.at = 0; this.lo = n; this.hi = 0;
      this.A = ['a', 'b', 'c'].map((k) => { const t = new THREE.BufferAttribute(new Float32Array(n * 4), 4); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; });
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      this.A[0].array.fill(-99);
      this.U = Object.assign({ uT: { value: 0 } }, shared);
      this.points = new THREE.Points(g, new THREE.ShaderMaterial(Object.assign({
        uniforms: this.U,
        // a: where and when; b: which way (or how far to the other end) and for how long; c: kind, size, hue, chance.
        // Kinds: 0 thrown, slowed by the air; 1 a stream to a + b, winding round the straight line; 2 sinks; 3 drawn in to a from a + b.
        vertexShader: `attribute vec4 a, b, c; varying vec4 vC; uniform float uT, uScale, uDay; ${GOLD}
          void main(){ float e = uT - a.w, k = e / max(b.w, .01); vec3 p = a.xyz; float A = 1.;
            if (k < 0. || k > 1. || a.w < 0.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vC = vec4(0.); return; }
            if (c.x < .5) { p += b.xyz * (1. - exp(-e * 2.4)) / 2.4; p.y -= e * e * .3; A = 1. - k * k; }
            else if (c.x < 1.5) { float t = k * k * (3. - 2. * k); p += b.xyz * t; vec3 d = normalize(b.xyz + 1e-4), s = normalize(cross(d, vec3(.3, 1., .2))), u = cross(s, d); float w = c.w * 6.283 + k * 9., r = sin(3.1416 * k) * (.35 + .9 * c.w); p += (s * cos(w) + u * sin(w)) * r; p.y += sin(3.1416 * k) * length(b.xz) * .1; A = smoothstep(0., .1, k) * smoothstep(1., .9, k); }
            else if (c.x < 2.5) { p += b.xyz * e; p.x += sin(e * 2. + c.w * 20.) * .3; p.z += cos(e * 1.6 + c.w * 30.) * .3; A = smoothstep(0., .15, k) * (1. - k); }
            else { float t = 1. - pow(k, 1.7), w = (1. - t) * 5. * (c.w > .5 ? 1. : -1.); vec3 q = b.xyz * t; q.xz = mat2(cos(w), sin(w), -sin(w), cos(w)) * q.xz; p += q; A = smoothstep(0., .2, k); }
            vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(c.y * uScale / -v.z * (c.x < .5 ? 1. - .5 * k : 1.), 1.1, 70.);
            vC = vec4(gold(c.z) * (1. + .3 * sin(uT * 20. + c.w * 90.)), A); }`,
        fragmentShader: `varying vec4 vC; uniform float uDay; void main(){ float d = length(gl_PointCoord - .5) * 2., A = vC.a * smoothstep(1., .05, d); if (A < .01) discard; gl_FragColor = vec4(vC.rgb * (1. + .6 * smoothstep(.45, 0., d)), 1.);${OUT}`,
      }, blend(THREE))));
      this.points.frustumCulled = false; this.points.renderOrder = 8;
    }
    // Everything in metres. o: { kind, life, size, hue, wait }
    add(x, y, z, vx, vy, vz, o) {
      const i = this.at++ % this.n, j = i * 4, [a, b, c] = this.A;
      a.array[j] = x; a.array[j + 1] = y; a.array[j + 2] = z; a.array[j + 3] = this.U.uT.value + (o.wait || 0);
      b.array[j] = vx; b.array[j + 1] = vy; b.array[j + 2] = vz; b.array[j + 3] = o.life || 1;
      c.array[j] = o.kind || 0; c.array[j + 1] = o.size || 0.05; c.array[j + 2] = o.hue === undefined ? Math.random() * 0.6 : o.hue; c.array[j + 3] = Math.random();
      if (i < this.lo) this.lo = i; if (i + 1 > this.hi) this.hi = i + 1;
    }
    burst(x, y, z, n, v, o) { for (let i = 0; i < n; i++) { const w = Math.random() * TAU, c = Math.random() * 2 - 1, q = Math.sqrt(1 - c * c), s = v * (0.3 + 0.7 * Math.random()); this.add(x, y, z, Math.cos(w) * q * s, (o.up ? Math.abs(c) * o.up : c) * s, Math.sin(w) * q * s, Object.assign({}, o, { life: (o.life || 1) * (0.5 + 0.6 * Math.random()), size: (o.size || 0.05) * (0.6 + 0.8 * Math.random()) })); } }
    stream(x, y, z, X, Y, Z, n, o) { for (let i = 0; i < n; i++) { const j = 0.35; this.add(x + rnd(-j, j), y + rnd(-j, j), z + rnd(-j, j), X - x, Y - y, Z - z, Object.assign({ kind: 1, size: rnd(0.04, 0.1) }, o, { life: (o.life || 1.4) * rnd(0.8, 1.2), wait: (o.wait || 0) + Math.random() * (o.over || 0.8) })); } }
    flush() {
      if (this.hi <= this.lo) return;
      for (const t of this.A) { if (t.addUpdateRange) { t.clearUpdateRanges(); t.addUpdateRange(this.lo * 4, (this.hi - this.lo) * 4); } t.needsUpdate = true; }
      this.lo = this.n; this.hi = 0;
    }
  }

  // ---- Many of one thing in one go: set(matrix parts, four numbers), as many as are wanted this frame ---------------
  class Lot {
    constructor(THREE, geo, n, shared, vs, fs, o) {
      this.n = n; this.i = 0; this.q = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.q.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('q', this.q);
      this.U = Object.assign({ uT: { value: 0 } }, shared);
      this.m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial(Object.assign({ uniforms: this.U, side: THREE.DoubleSide,
        vertexShader: `attribute vec4 q; varying vec4 vQ; varying vec2 vU; varying vec3 vP, vW; uniform float uT; void main(){ vQ = q; vU = uv; vP = position; vec3 p = position; ${vs || ''} vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `varying vec4 vQ; varying vec2 vU; varying vec3 vP, vW; uniform float uT, uDay; ${GOLD} ${NOISE} void main(){ float A = 0.; vec3 c = vec3(1.); ${fs} if (A < .005) discard; gl_FragColor = vec4(c, 1.);${OUT}` }, blend(THREE), o || {})), n);
      this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.frustumCulled = false; this.m.renderOrder = 6; this.m.count = 0; this.m.visible = false;
      this.mat = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.r = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.e = new THREE.Euler(); this.up = new THREE.Vector3(0, 1, 0); this.d = new THREE.Vector3();
    }
    begin(t) { this.i = 0; this.U.uT.value = t; }
    put(a, b, c, d) { if (this.i >= this.n) return; this.m.setMatrixAt(this.i, this.mat.compose(this.p, this.r, this.s)); this.q.setXYZW(this.i++, a, b, c, d); }
    // Turned by ry about the vertical (and rx, rz before that).
    set(x, y, z, sx, sy, sz, ry, a, b, c, d, rx, rz) { this.p.set(x, y, z); this.s.set(sx, sy, sz); this.r.setFromEuler(this.e.set(rx || 0, ry || 0, rz || 0, 'YXZ')); this.put(a, b, c, d); }
    // From one place to another (its own y runs along the line, 0 to 1).
    line(x, y, z, X, Y, Z, w, a, b, c, d) { this.d.set(X - x, Y - y, Z - z); const l = this.d.length() || 0.001; this.p.set(x, y, z); this.s.set(w, l, w); this.r.setFromUnitVectors(this.up, this.d.multiplyScalar(1 / l)); this.put(a, b, c, d); }
    end() { this.m.count = this.i; this.m.visible = this.i > 0; if (this.i) { this.m.instanceMatrix.needsUpdate = true; this.q.needsUpdate = true; } }
  }

  // ---- The view -------------------------------------------------------------------------------------------------------
  class Spirit {
    constructor(view) {
      const THREE = view.THREE, G = (this.g = new THREE.Group()), low = view.quality && view.quality.level > 1;
      this.THREE = THREE;
      this.shared = { uScale: { value: 500 }, uDay: { value: 0.85 }, uRage: { value: 0 } };
      const S = this.shared;
      this.body = new F.Body(THREE, S, view.renderer || null, F.N); G.add(this.body.g);
      // The other birds of the flock: they have no weight, only a place.
      this.flock = [0, 1].map(() => { const b = new F.Body(THREE, S, null, low ? 6000 : 13000, true); b.forms(1, 1, 1, 0, 1.6, 1.6); b.D.uShow.value = 1; b.g.visible = false; G.add(b.g); return b; });
      this.ribbons = new F.Ribbons(THREE, S, 14, 26); G.add(this.ribbons.mesh);
      this.rivers = new F.Rivers(THREE, S, 18, 520); G.add(this.rivers.mesh);
      this.grains = new Grains(THREE, S); G.add(this.grains.points);
      const plane = (w, h) => new THREE.PlaneGeometry(w || 1, h || 1);
      const flat = () => plane(2, 2).rotateX(-Math.PI / 2);

      // Marks on the floor. q: kind, how far along (0..1, 1 is now), seed, strength.
      this.marks = new Lot(THREE, flat(), 96, S, '', `
        vec2 p = vP.xz; float r = length(p), a = atan(p.y, p.x), k = vQ.y, aw = fwidth(r) * 1.5, near = 1. - k;
        if (r > 1.) discard;
        if (vQ.x < .5) { // it comes down here: a ring, and another that closes on it
          float ring = smoothstep(.05 + aw, .02, abs(r - .93)), in_ = smoothstep(.07 + aw, .02, abs(r - mix(.12, .93, near))) * step(.02, k);
          float seg = smoothstep(.25, .4, abs(fract(a * 1.2732 + uT * .15) - .5)), fill = smoothstep(1., .1, r) * k * k * .5;
          A = (ring * (.45 + .55 * seg) + in_ * .9 + fill) ; c = gold(.95 - .6 * k + .1 * r); }
        else if (vQ.x < 1.5) { // judged: a wheel of rays, turning, with twelve marks
          float ring = smoothstep(.03 + aw, .01, abs(r - .95)) + smoothstep(.02 + aw, .005, abs(r - .8)), tick = smoothstep(.35, .45, abs(fract(a * 1.90986 + uT * .2) - .5)) * step(.8, r) * step(r, .95);
          float ray = pow(.5 + .5 * cos(a * 12. - uT * 1.4), 8.) * smoothstep(.8, .3, r) * smoothstep(.06, .2, r), cl = smoothstep(.05 + aw, .01, abs(r - mix(.08, .8, near)));
          A = ring + tick * .8 + ray * (.35 + .5 * k) + cl + smoothstep(.95, 0., r) * k * .35; c = gold(.85 - .75 * k); }
        else if (vQ.x < 2.5) { // up: rings that run inwards
          float run = pow(.5 + .5 * sin(r * 16. + uT * 7.), 4.) * smoothstep(1., .5, r); A = smoothstep(.04 + aw, .01, abs(r - .96)) + run * (.2 + .5 * k) + .15 * k; c = gold(.55 - .3 * k); }
        else if (vQ.x < 3.5) { // struck: it lies there glowing and cools
          float n = vn(p * 6. + vQ.z * 9.), burn = smoothstep(1., .2, r + (n - .5) * .5); A = burn * near * near * .95 + smoothstep(.06 + aw, 0., abs(r - (1. - near * near))) * near; c = gold(.1 + .9 * k); }
        else { // a soft pool of light
          A = pow(1. - r, 2.) * .8; c = gold(.25 + .5 * r); }
        A *= vQ.w;`, { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
      // Lanes the birds come down along. q: how far along, half the width / length, seed, strength.
      this.lanes = new Lot(THREE, plane(2, 1).rotateX(-Math.PI / 2), 4, S, '', `
        float x = vP.x, y = vU.y, L = 41., s = y * L; float edge = smoothstep(.1, .02, abs(abs(x) - .93)), chev = smoothstep(.16, .06, abs(fract(s * .42 - uT * 1.7 + abs(x) * .55) - .5) * .8) * smoothstep(1., .5, abs(x));
        float front = smoothstep(vQ.x * 1.25, vQ.x * 1.25 - .25, y); A = (edge * .75 + chev * .55 + .12) * front * smoothstep(0., .06, y) * smoothstep(1., .94, y) * vQ.w; c = gold(.95 - .5 * vQ.x);`, { polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });

      // Beams: a tube along its own y. q: strength, seed, how much it runs, how soft.
      const tube = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0);
      this.beams = new Lot(THREE, tube, 90, S, 'vP = normalize(normalMatrix * mat3(instanceMatrix) * vec3(position.x, 0., position.z)); ', `
        float f = abs(vP.z), core = pow(f, mix(3.5, 1.4, vQ.w)), run = vn(vec2(vU.x * 9. + vQ.y * 7., vU.y * 14. * vQ.z - uT * 9.));
        A = core * vQ.x * smoothstep(1., 8., distance(cameraPosition, vW)) * (.72 + .55 * run * step(.01, vQ.z)) * mix(1., smoothstep(1., .55, vU.y), step(.75, vQ.w)); c = gold(clamp(.62 - .75 * core * vQ.x + .25 * (run - .5), 0., 1.)) * (1. + .7 * pow(f, 7.) * vQ.x);`);
      // Soft round lights that face you. q: hue, strength, rays, seed.
      this.glows = new Lot(THREE, plane(2, 2), 48, S, 'vec4 o = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); vec4 vv = viewMatrix * o; float sz = length(instanceMatrix[0].xyz); vv.xy += position.xy * sz; vv.xyz *= 1. - min(.4, sz * .5 / max(1., -vv.z)); vW = o.xyz; gl_Position = projectionMatrix * vv; return; ', `
        float r = length(vP.xy), a = atan(vP.y, vP.x); if (r > 1.) discard;
        float ray = pow(vn(vec2(a * 5.1 + vQ.w * 9., uT * .35 + vQ.w)) * vn(vec2(a * 11. - uT * .2, vQ.w * 3.)), 1.6) * 3.2; ray = mix(ray, pow(.5 + .5 * cos(a * 16. + uT * .3), 6.), .25);
        A = (pow(1. - r, 2.6) * .8 + smoothstep(.14, 0., r) * .5 * step(.01, vQ.z) + vQ.z * ray * pow(1. - r, 1.5) * .8) * vQ.y * smoothstep(1., 11., distance(cameraPosition, vW)); c = gold(clamp(vQ.x + r * .55, 0., 1.));`);
      // Feathers. q: hue, strength, seed, how much it is a dart (they come down point first).
      this.feathers = new Lot(THREE, plane(1, 1, 1, 6), 110, S, 'p.z += .12 * sin(position.y * 2.4) ; ', `
        float t = vU.y, x = (vU.x - .5) * 2., w = pow(sin(3.1416 * pow(t, .75)), .75) * .82, bend = x - .1 * sin(t * 3.); float vane = smoothstep(w, w - .14, abs(bend));
        float barb = .62 + .38 * sin((t * 30. - abs(bend) * 7.)), split = smoothstep(.0, .1, abs(fract(t * 3.3 + .2 * abs(bend) + vQ.z) - .5) - .04 * step(.55, abs(bend) / max(w, .05)));
        float quill = smoothstep(.07, .02, abs(bend)) * step(t, .96); A = max(vane * barb * mix(.75, 1., split), quill) * vQ.y; c = gold(clamp(vQ.x + .5 * abs(bend) - .3 * quill, 0., 1.)) * (1. + .5 * quill);`);
      // Rings that run out over the floor, waist-low walls of light. q: how far out (0..1), seed, strength, crest.
      this.rings = new Lot(THREE, new THREE.CylinderGeometry(1, 1, 1, 128, 1, true).translate(0, 0.5, 0), 10, S, '', `
        float n = vn(vec2(vU.x * 90. + vQ.y * 9., vU.y * 2.2 - uT * 5.)), top = .62 + .38 * n; A = smoothstep(top, top - .5, vU.y) * vQ.z * (.65 + .5 * n) + smoothstep(.1, .0, vU.y) * vQ.z; c = gold(.12 + .75 * vU.y);`);
      // The arms of the wheel: blades of light that stand on the floor. q: length, seed, strength, which way it turns.
      this.arms = new Lot(THREE, new THREE.BoxGeometry(1, 1, 1, 24, 1, 1).translate(0.5, 0.5, 0), 8, S, 'p.z += (.5 - abs(position.x - .5)) * 0.; p.y *= .8 + .2 * sin(position.x * 30. - uT * 8.); ', `
        float n = vn(vec2(vU.x * vQ.x * 2.2 - uT * 9., vU.y * 3. + vQ.y)); A = (.35 + .65 * n) * smoothstep(1., .35, vU.y) * vQ.z * smoothstep(1., .985, vU.x); c = gold(.1 + .8 * vU.y - .2 * n);`);
      // The veil: one sheet. Its doors are in uniforms.
      this.veilU = { uDoor: { value: new Float32Array(7) }, uN: { value: 0 }, uGap: { value: R.ACTS.veil.gap * M } };
      this.veil = new Lot(THREE, new THREE.PlaneGeometry(1, 1, 90, 6).translate(0, 0.5, 0), 1, Object.assign({}, S, this.veilU), 'p.z += sin(position.x * 60. + uT * 2.) * .35 * (1. - .3 * uv.y) + sin(position.x * 23. - uT * 1.3) * .4 * uv.y; ', `
        float s = vP.x * vQ.x, d = 99.; for (int i = 0; i < 7; i++) if (float(i) < uN) d = min(d, abs(s - uDoor[i]) - uGap);
        float fold = .5 + .5 * sin(vP.x * 60. + uT * 2.), hang = vn(vec2(s * 1.6, vU.y * .8 - uT * .25)), up = smoothstep(1., .55, vU.y + .25 * hang);
        A = (.42 + .4 * fold * hang + .55 * smoothstep(.12, 0., vU.y)) * up * smoothstep(0., .25, d); float post = smoothstep(.32, .06, abs(d - .06)) * smoothstep(1., .4, vU.y); A = (A + post) * vQ.z; c = gold(clamp(.7 - .5 * fold * hang - post * .7 + .15 * vU.y, 0., 1.));`.replace('float s = vP', 'float s = vP'));
      // (its own uniforms have to be declared)
      { const m = this.veil.m.material; m.fragmentShader = 'uniform float uDoor[7]; uniform float uN, uGap;\n' + m.fragmentShader; }
      // A shell of light: the dawn, and the ring a stage begins with. q: how far gone, seed, strength.
      this.shells = new Lot(THREE, new THREE.SphereGeometry(1, 72, 40), 4, S, '', `
        vec3 V = normalize(cameraPosition - vW), N = normalize(vP); float f = 1. - abs(dot(V, N)), n = vn(vec2(atan(N.z, N.x) * 6., N.y * 9.) + vQ.y); A = (pow(f, 3.) * 1.1 + .16 * n) * vQ.z; c = gold(.55 - .45 * f);`);
      // Halos over the heads of the choir, and over whoever wears one.
      this.halos = new Lot(THREE, new THREE.TorusGeometry(1, 0.085, 8, 44).rotateX(Math.PI / 2), 14, S, '', `A = vQ.y; c = gold(vQ.x) * (1.05 + .25 * sin(uT * 3. + vU.x * 25.));`, { depthWrite: false });
      // Its heart, over everything else of it while it is open: a white coal in a ring with four teeth. q: how open, seed.
      this.heart = new Lot(THREE, plane(2, 2), 1, S, 'vec4 o = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); vec4 vv = viewMatrix * o; float sz = length(instanceMatrix[0].xyz); vv.xy += position.xy * sz; vv.xyz *= 1. - min(.3, 1.5 / max(1., -vv.z)); vW = o.xyz; gl_Position = projectionMatrix * vv; return; ', `
        float r = length(vP.xy), a = atan(vP.y, vP.x) + uT * 1.3, aw = fwidth(r) * 1.5; if (r > 1.) discard;
        float coal = smoothstep(.36 + aw, .3, r), ring = smoothstep(.07 + aw, .035, abs(r - .66)), teeth = smoothstep(.86, .93, abs(cos(a * 2.))) * smoothstep(.03, .0, abs(r - .84) - .1), dark = smoothstep(.9, .5, r) * .55;
        A = clamp(max(max(coal, ring), max(teeth, dark)), 0., 1.) * vQ.x; c = mix(vec3(.42, .06, .02), vec3(1., .97, .86), clamp(max(coal, max(ring, teeth)), 0., 1.));`);
      this.heart.m.renderOrder = 10;
      this.lots = [this.marks, this.lanes, this.beams, this.glows, this.feathers, this.rings, this.arms, this.veil, this.shells, this.halos, this.heart];
      for (const l of this.lots) G.add(l.m);

      this.t = 0; this.stage = 0; this.form = 0; this.from = 0; this.morph = 1; this.ph = 0; this.spin = 0; this.yaw = 0; this.show = 0; this.hurt = 0; this.rage = 0; this.burst = 9;
      this.pos = new THREE.Vector3(0, 22, 0); this.vel = new THREE.Vector3(); this.was = new THREE.Vector3(0, 22, 0); this.v = new THREE.Vector3(); this.pose = Object.assign({}, CALM);
      this.small = window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? 2 : 0; // a phone starts with fewer
      this.mid = 0; this.span = 3.1; this.move = new THREE.Vector3(); this.rot = new THREE.Matrix4(); this.eul = new THREE.Euler(); this.ends = [];
      this.scars = []; this.waves = []; this.flash = 0; this.dark = 0; this.trail = []; this.loose = [];
      for (let i = 0; i < 26; i++) this.loose.push({ x: 0, y: -99, z: 0, r: 0, t: 99, T: 1, s: 1 });
      this.falling = 0;
    }

    pointScale(s) { this.shared.uScale.value = s; }
    // A feather that comes loose and sinks.
    drop(x, y, z, vx, vy, vz) { const f = this.loose[this.falling++ % this.loose.length]; Object.assign(f, { x, y, z, vx: vx || 0, vy: vy || 0, vz: vz || 0, r: Math.random() * TAU, t: 0, T: rnd(4, 8), s: rnd(0.35, 0.7) }); }

    update(view, game, dt) {
      const S = game.spirit, on = game.spiritOn && game.spiritOn(), t = game.time;
      if (this.g.visible !== !!on) this.g.visible = !!on;
      this.flash = Math.max(0, this.flash - dt * 1.1);
      if (!on) return;
      this.t += dt;
      const T = this.t, gr = this.grains, world = view.world, W = world.U;
      gr.U.uT.value = T;
      for (const l of this.lots) l.begin(T);
      this.rivers.begin(T);
      // By day light has to cover what is behind it, at night it only adds.
      const hour = world.hour || 0; this.shared.uDay.value = [0.97, 0.94, 0.9, 0.84, 0.84][Math.min(4, Math.round(hour))];
      this.shared.uRage.value = game.boss === 'extreme' ? 1 : 0;
      this.events(view, game, S);

      const st = S ? S.stage : 0, gone = S && t < S.gone, here = st > 0 && !gone;
      // The light gathers: streams out of the whole sky, to one place high over the middle.
      if (st === 0 && t > R.DAWN && t < R.STARTS[0] + 1) {
        const k = (t - R.DAWN) / (R.STARTS[0] - R.DAWN); this.more = (this.more || 0) + dt * (30 + 190 * k * k);
        for (; this.more > 1; this.more--) { const a = Math.random() * TAU, d = rnd(16, 46), y = 22; gr.add(0, y, 0, Math.cos(a) * d, rnd(-13, 14), Math.sin(a) * d, { kind: 3, life: rnd(1.6, 3), size: rnd(0.05, 0.14) }); }
        this.glows.set(0, 22, 0, 2 + 7 * k, 1, 1, 0, 0.1, 0.75 * k, 0.7, 0.3);
        this.beams.line(0, 22, 0, 0, 60, 0, 0.15 + 0.7 * k * k, 0.6 * k, 1, 1, 1);
      }
      const fresh = st !== this.stage;
      if (fresh) { this.stage = st; if (st === 1 && this.form !== 1) this.body.fresh = 2; }

      // Where it is, how fast it goes, which way it looks.
      const P = this.pos, V = this.vel, K = this.body, D = K.D, river = here && this.form === F.RIVER;
      if (S && st) {
        this.v.set(S.at.x * M, S.at.z * M, S.at.y * M); this.move.copy(P);
        if (P.distanceTo(this.v) > 14 || gone) { P.copy(this.v); this.was.copy(this.v); this.vel.set(0, 0, 0); this.move.copy(P); }
        if (river) P.copy(this.v); else P.lerp(this.v, 1 - Math.exp(-dt * 22));
        this.move.subVectors(P, this.move);
        if (dt > 0) { this.v.copy(P).sub(this.was).divideScalar(dt); if (this.v.length() < 60) this.vel.lerp(this.v, 1 - Math.exp(-dt * 7)); }
        this.was.copy(P);
      }
      const speed = V.length(), want = Object.assign({}, CALM);
      if (st === 1) { want.beat = 0.72; want.wing = 1.15 + clamp01(V.y / 6) * 1.1; if (speed < 0.6) { want.beat = 0.16; want.wing = 0.35; want.lift = -0.25; want.fold = 0.3; } } // it sits, or hovers
      if (st === 2) { want.beat = 0.34; want.wing = 0.5; }
      if (st === 3) { want.spin = 0.75; }
      if (st === 4) { want.beat = 0.28; want.wing = 0.4; }
      if (st === 5) { want.beat = 0.32; want.wing = 0.42; want.spin = 0.9; }
      let face = S && S.look >= 0 && game.players[S.look] ? game.players[S.look] : null, dive = 0, tilt = 0;
      if (here) for (const a of S.acts) { const q = this.act(view, game, S, a, R.since(a, t), want, dt); if (q && q.face) face = q.face; if (q && q.dive) dive = q.dive; if (q && q.tilt) tilt = q.tilt; }
      this.idle(view, game, S, here, dt);
      // From one shape to the next: by way of something else when a stage begins, straight over to do something.
      const goal = st ? (fresh || (this.mid && this.morph < 1) ? st : want.shape || st) : 0;
      if (goal !== this.form || fresh) { this.from = this.form; this.form = goal; this.morph = st ? 0 : 1; this.mid = fresh ? st : 0; this.span = fresh ? 3.1 : goal === F.RIVER || goal === F.HAND ? 0.9 : 1.1; }
      this.morph = Math.min(1, this.morph + dt / this.span); if (this.morph >= 1) this.mid = 0;
      const act = this.form !== st && st > 0; delete want.shape;
      for (const k in want) this.pose[k] += (want[k] - this.pose[k]) * (1 - Math.exp(-dt * (k === 'curl' ? 14 : k === 'fold' || k === 'lift' ? 6 : 3)));
      const O = this.pose; this.ph += dt * O.wing * TAU; this.spin += dt * O.spin;
      if (S && st) {
        const fast = this.form === 1, go = speed > (fast ? 1.5 : 9) && !(this.form >= F.HAND), tx = go ? V.x : face ? face.x * M - P.x : -P.x, tz = go ? V.z : face ? face.y * M - P.z : -P.z;
        if (Math.abs(tx) + Math.abs(tz) > 0.2 && this.form !== F.HAND) { const w = Math.atan2(tx, tz); let d = (w - this.yaw) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; this.yaw += d * (1 - Math.exp(-dt * (dive ? 9 : this.form === F.EYE ? 6 : 2.4))); this.turn = (this.turn || 0) + (d * 0.5 - (this.turn || 0)) * (1 - Math.exp(-dt * 3)); }
        const at = face ? Math.atan2(P.y - face.z * M - 1, Math.max(3, Math.hypot(tx, tz))) : 0, down = at * (this.form === F.EYE ? 1 : st === 3 || st === 4 ? 0.55 : 0.2);
        let pitch = dive ? -Math.atan2(V.y, Math.hypot(V.x, V.z)) * 0.9 : fast ? -Math.max(-0.6, Math.min(0.5, V.y * 0.05)) : down + (this.form === F.EYE ? 0 : Math.min(0.35, speed * 0.018)) + tilt;
        if (this.form === F.ROSE) pitch = 1.25; if (this.form === F.HAND) pitch = tilt;
        this.pitch = (this.pitch || 0) + (pitch - (this.pitch || 0)) * (1 - Math.exp(-dt * (this.form === F.HAND ? 11 : 6)));
        this.rot.makeRotationFromEuler(this.eul.set(this.pitch, this.yaw, act && !fast ? 0 : Math.max(-0.6, Math.min(0.6, -(this.turn || 0) * (st === 1 || st === 5 ? 1 : 0.4))), 'YXZ')); K.P.uRot.value.setFromMatrix4(this.rot);
      }
      this.show += ((here ? 1 : 0) - this.show) * (1 - Math.exp(-dt * (here ? 2.2 : 1.6)));
      this.hurt = Math.max(0, this.hurt - dt * 3.2); this.burst += dt;
      this.wings(K, this.ph, O);
      const back = S && S.gone > 0 && t >= S.gone ? clamp01(1 - (t - S.gone) / 1.8) : 0, big = (f) => SIZE[f] * (f === 1 && st > 1 ? 1.3 : 1);
      K.forms(this.from, this.form, this.morph, this.mid, big(this.from), big(this.form));
      Object.entries({ uT: T, uSpin: this.spin, uCurl: O.curl, uWild: O.wild }).forEach(([k, v]) => { K.P[k].value = v; });
      D.uHot.value = Math.min(1.3, O.hot + this.hurt * 0.8); D.uWeak.value = S && st ? clamp01(1 - S.hp / R.TOUGH[st]) : 0; D.uShow.value = here || gone ? Math.min(1, 1 - back * 0.4) : 0; D.uGone.value = gone ? this.burst * 1.15 : 0;
      D.uGo.value.copy(V); D.uAt.value.copy(gone && this.burstAt ? this.burstAt : P); K.g.visible = st > 0 && (here || this.burst < 4);
      if (river) this.stream(S, t);
      if (this.returned !== !!back) { this.returned = !!back; if (back) K.fresh = 2; }
      if (K.S && view.renderer) {
        const L = Math.min(GRAINS.length - 1, (view.quality ? view.quality.level || 0 : 0) + this.small); if (view.quality && K.g.visible) { K.grains.geometry.instanceCount = GRAINS[L]; D.uFat.value = Math.pow(F.N / GRAINS[L], 0.4); }
        K.S.uWeak.value = D.uWeak.value; K.S.uLoose.value = gone ? 1 : 0; K.S.uPull.value = Math.max(back, this.from === 0 && this.mid === 1 ? 1 - smooth(this.morph * 1.6) : 0); K.S.uKick.value.copy(V);
        if (K.g.visible) K.step(view.renderer, dt, gone ? this.v.set(0, 0, 0) : this.move);
      }
      this.hang(here, st, big(this.form), T, dt);

      const open = here && R.heartOpen(S, t) ? 1 : 0; this.open = (this.open || 0) + (open - (this.open || 0)) * (1 - Math.exp(-dt * 12));
      if (this.open > 0.03) { const r = R.HEART * M * (1.55 + 0.12 * Math.sin(T * 9) + 0.5 * this.hurt); this.heart.set(P.x, P.y, P.z, r * this.open, 1, 1, 0, this.open, 0, 0, 0); this.glows.set(P.x, P.y, P.z, r * 2.6, 1, 1, 0, 0, 0.8 * this.open, 1, 0.7); }
      // Light round it, on the clouds under it, and in the sky behind it.
      if (here) {
        const k = 0.55 + 0.1 * Math.sin(T * 1.7) + 0.5 * O.hot + 0.6 * this.hurt, wide = [0, 4.2, 5.2, 6.2, 7, 10, 6, 7, 9, 3, 8][this.form] || 5;
        this.glows.set(P.x, P.y, P.z, wide * 1.25, 1, 1, 0, 0.3, k * 0.42 * this.show, 0.6, 0.13); this.glows.set(P.x, P.y, P.z, wide * (st > 3 ? 0.27 : 0.4), 1, 1, 0, 0, k * (st > 2 ? 0.35 : 0.5) * this.show, 0, 0.5);
      }
      const lum = (here ? this.show * (0.5 + 0.12 * st) * (1 + O.hot + this.hurt) : 0) + this.flash * 2 + (st === 0 && t > R.DAWN ? 0.6 * clamp01((t - R.DAWN) / 10) : 0);
      if (W && W.uGold) { W.uGold.value.set(P.x, P.y, P.z, lum * clamp01(P.y / 11 - 0.12)); W.uDark && (W.uDark.value = this.dark); }
      if (world.glow) { world.glow.position.copy(P); world.glow.intensity = 60 * lum * Math.min(1, 0.25 + P.y / 12); }
      this.fallen(game, S, T, t, dt);
      for (const l of this.lots) l.end();
      this.rivers.end(); gr.flush();
    }

    // The three joints of every wing. The elbow comes after the shoulder and the wrist after that; on the way up it folds.
    wings(K, ph, O) {
      for (let p = 0; p < 3; p++) {
        const a = ph - p * 0.7, k = O.beat * (p === 2 ? 0.55 : p === 0 ? 0.85 : 1), up = Math.max(0, Math.cos(a - 0.4)) * k, L = O.lift * (p === 2 ? -0.4 : 1), f = O.fold, sway = 0.05 * Math.sin(this.t * 0.8 + p * 2);
        K.wing(p, [Math.sin(a) * k + L * 0.8 + sway - 0.15 * f, Math.sin(a - 0.8) * k * 0.85 + L * 0.45 - 0.3 * up, Math.sin(a - 1.5) * k * 0.8 + L * 0.3 + 0.1 * f], [0.12 * up + 0.25 * f, 0.4 * up + 0.75 * f, -0.2 * up + 0.4 * f], Math.cos(a) * k * 0.45);
      }
    }
    // The river, as the body needs it: places down the stream, round where its head is. Before it runs it lies wound up.
    stream(S, t) {
      const Q = this.body.P.uPath.value, P = this.pos, m = S.mo, n = Q.length, len = R.ACTS.river.len, e = (t - m[1]) * S.pace;
      for (let i = 0; i < n; i++) {
        const b = (i / (n - 2)) * len, q = m[0] === 6 ? R.riverAt(S, t, b) : null;
        if (q) { Q[i].set(q[0] * M - P.x, q[2] * M - P.y, q[1] * M - P.z); continue; }
        const l = m[0] === 6 ? Math.max(0, b - Math.max(0, e - R.RIVER.warn) * m[6]) * M : b * M, w = l * 0.42 - this.t * 1.5, r = 1.2 + 2.6 * (1 - Math.exp(-l * 0.25)), X = m[0] === 6 ? m[3] * M : P.x, Y = m[0] === 6 ? m[5] * M : P.y, Z = m[0] === 6 ? m[4] * M : P.z;
        Q[i].set(X - P.x + Math.cos(w) * r - 1.2 * Math.cos(this.t * -1.5), Y - P.y + l * 0.13, Z - P.z + Math.sin(w) * r - 1.2 * Math.sin(this.t * -1.5));
      }
    }
    // Ribbons: off the tips of the wings, the hem, the hands; off the rims of what turns.
    hang(here, st, size, T, dt) {
      const E = this.ends, K = this.body, P = this.pos, f = this.form, v = this.v, m = K.P.uRot.value, a = here && this.morph > 0.45 ? 0.95 * this.show : 0; E.length = 0;
      const add = (x, y, z, dx, dy, dz, len, w) => { v.set(dx, dy, dz).applyMatrix3(m); const X = v.x, Y = v.y, Z = v.z; v.set(x * size, y * size, z * size).applyMatrix3(m); E.push({ x: P.x + v.x, y: P.y + v.y, z: P.z + v.z, dx: X, dy: Y, dz: Z, len, w: w * 1.4, hue: 0.05 + 0.25 * h01(E.length), a }); };
      if (here) {
        const J = K.J[f] || [];
        for (let p = 0; p < 3; p++) if (J[p]) for (const e of [-1, 1]) { K.tip(f, p, e, size, v); const x = v.x, y = v.y, z = v.z; v.set(e * 0.4, 0, -1).applyMatrix3(m); E.push({ x: P.x + x, y: P.y + y, z: P.z + z, dx: v.x, dy: v.y, dz: v.z, len: [0, 7.5, 8, 0, 8, 11][f] || 8, w: st > 3 ? 0.36 : 0.3, hue: 0.12, a }); }
        for (const q of HANG[f] || []) if (E.length < 14) add(...q);
        const round = (n, r, len, w, sp, flat) => { for (let i = 0; i < n; i++) { const g = (i / n) * TAU + T * sp, c = Math.cos(g), s = Math.sin(g), e = Math.sign(sp); add(c * r, s * r, flat || 0, s * e * 0.9 + c * 0.35, -c * e * 0.9 + s * 0.35, -0.25, len, w); } };
        if (f === 3) round(8, 4.4, 9, 0.24, 0.5); if (f === F.ROSE) round(12, 7.2, 10, 0.26, -0.16); if (f === F.SUN) round(8, 2.4, 11, 0.3, 0.35);
        if (f === F.RIVER) { const Q = K.P.uPath.value; for (let i = 0; i < 12; i++) { const q = Q[1 + i], n = Q[2 + i], g = i * 2.1 + T * 3; v.subVectors(n, q).normalize(); E.push({ x: P.x + q.x + Math.cos(g) * 0.8, y: P.y + q.y + Math.sin(g) * 0.8, z: P.z + q.z, dx: v.x, dy: v.y, dz: v.z, len: 8, w: 0.22, hue: 0.1, a }); } }
      }
      this.ribbons.update(E, T, dt, -this.vel.x, -this.vel.y, -this.vel.z);
    }

    // What it does between things: feathers come loose, light runs after it, the souls it has taken go round it.
    idle(view, game, S, here, dt) {
      if (!here) return;
      const P = this.pos, V = this.vel, st = S.stage, gr = this.grains, sp = V.length();
      this.drip = (this.drip || 0) + dt * (14 + 5 * st + sp * 5);
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw), span = [0, 5, 6, 4.6, 6.5, 8.5, 3, 4.5, 3, 1, 7][this.form] || 5;
      for (; this.drip > 1; this.drip--) { // off the tips of the wings and the hem
        const e = Math.random() < 0.5 ? -1 : 1, u = st === 3 ? rnd(-1, 1) : e * rnd(0.5, 1), y = st === 3 ? rnd(-3, 3) : rnd(-0.5, 1.2) - (Math.random() < 0.35 ? st : 0);
        gr.add(P.x + c * u * span, P.y + y, P.z - s * u * span, V.x * 0.25 + rnd(-0.4, 0.4), rnd(-0.9, 0.1), V.z * 0.25 + rnd(-0.4, 0.4), { kind: 2, life: rnd(1, 3), size: rnd(0.035, 0.09) });
      }
      if (st !== 3 && Math.random() < dt * (0.5 + sp * 0.09)) this.drop(P.x + rnd(-3, 3), P.y + rnd(-1, 1), P.z + rnd(-3, 3), V.x * 0.2, 0, V.z * 0.2);
      // Rivers out of the sky keep it alight, more of them the further along it is; and from stage III the ring feeds it too.
      const nova = this.form === F.SUN, n = nova ? 9 : this.form >= F.HAND ? 3 : Math.min(6, 1 + st), Rv = this.rivers, A = view.arena.sky.ring, T = this.t;
      for (let i = 0; i < n; i++) { const w = (i / n) * TAU + T * 0.05 + Math.sin(T * 0.13 + i) * 0.4, d = 52, y = 20 + 14 * Math.sin(i * 2.3 + 1), c2 = Math.cos(w + 0.7), s2 = Math.sin(w + 0.7), up = 7 + 4 * Math.sin(T * 0.4 + i * 1.7); Rv.add(P.x + Math.cos(w) * d, P.y + y, P.z + Math.sin(w) * d, P.x + c2 * 30, P.y + y * 0.2 - 3, P.z + s2 * 30, P.x + Math.cos(w + 1.9) * 11, P.y + up, P.z + Math.sin(w + 1.9) * 11, P.x, P.y + 0.3, P.z, { flow: nova ? 1 : 0.55, wide: nova ? 1.6 : 1, fast: nova ? 38 : 16, hue: 0.3 }); }
      if (st >= 3 && A && !nova && this.form !== F.RIVER) for (let i = 0; i < 3; i++) { const w = (i / 3) * TAU + T * 0.12, r = A.r * M, c1 = Math.cos(w), s1 = Math.sin(w), Y = A.z * M; Rv.add(c1 * r, Y, s1 * r, Math.cos(w + 0.8) * r, Y + 2.5, Math.sin(w + 0.8) * r, P.x + Math.cos(w + 2) * 5, P.y - 5, P.z + Math.sin(w + 2) * 5, P.x, P.y - 1, P.z, { flow: 0.4, wide: 0.45, fast: 11, hue: 0.15 }); }
    }

    // ---- What it does. e: seconds in. Returns how it holds itself.
    act(view, game, S, a, e, want, dt) {
      const P = this.pos, gr = this.grains, D = R.ACTS[a.k], t = game.time, who = a.p && game.players[a.p[0]], out = {}, y0 = 0.17;
      const spot = (kind, q, r, lead) => { const k = 1 - (q[3] - e) / lead; if (k < 0 || e > q[3]) return -1; this.marks.set(q[0] * M, q[2] * M + y0, q[1] * M, r * M, 1, r * M, 0, kind, k, a.id, 0.95); return k; };
      switch (a.k) {
        case 'feathers': { // they leave the wings, hang in the air, turn over and dart
          want.lift = 0.45; want.beat = 0.5; want.wing = 1.1; want.hot = 0.25;
          a.s.forEach((q, i) => {
            spot(0, q, D.r, 1.1); const T0 = q[3] - 1.35, k = (e - T0) / 1.35; if (k < 0 || k > 1) return;
            const w = i * 2.4 + a.id, hx = P.x + Math.cos(w) * 4.5, hy = P.y + 1.5 + Math.sin(i * 1.7) * 1.2, hz = P.z + Math.sin(w) * 4.5, X = q[0] * M, Y = q[2] * M, Z = q[1] * M, f = Math.pow(clamp01((k - 0.6) / 0.4), 1.8), g = smooth(k / 0.45);
            const x = P.x + (hx - P.x) * g + (X - hx) * f, y = P.y + (hy - P.y) * g + (Y - hy) * f, z = P.z + (hz - P.z) * g + (Z - hz) * f, l = this.feathers;
            l.d.set(hx - X, hy - Y, hz - Z).normalize(); l.p.set(x, y, z).addScaledVector(l.d, 0.6); l.s.set(0.42, 1.7, 0.42); l.r.setFromUnitVectors(l.up, l.d); if (k < 0.6) { l.r.multiply(new this.THREE.Quaternion().setFromAxisAngle(l.up, k * 14)); }
            l.put(0.05, clamp01(k * 6), i, 1); if (f > 0 && Math.random() < 0.8) gr.add(x, y, z, rnd(-0.3, 0.3), rnd(0, 1), rnd(-0.3, 0.3), { life: 0.6, size: 0.07, hue: rnd(0, 0.5) });
          });
          break;
        }
        case 'pillars': { want.lift = 0.35 + 0.3 * Math.sin(e * 5); want.hot = 0.35; want.spin = 1.4; for (const q of a.s) { const k = spot(0, q, D.r, 1.0); if (k > 0) this.rivers.add(P.x, P.y, P.z, P.x + (q[0] * M - P.x) * 0.3, P.y + 12, P.z + (q[1] * M - P.z) * 0.3, q[0] * M, q[2] * M + 26, q[1] * M, q[0] * M, q[2] * M + 14 * (1 - k), q[1] * M, { flow: 0.5 + 0.5 * k, wide: 0.5, fast: 46, hue: 0.1 }); if (k > 0.15) this.beams.line(q[0] * M, q[2] * M, q[1] * M, q[0] * M, q[2] * M + 30, q[1] * M, 0.05 + 0.08 * k, 0.3 + 0.5 * k, a.id, 1, 0.6); } break; }
        case 'swoop':
          a.s.forEach((l, i) => {
            const lead = (e - l[4] + 1.3) / 1.3, u = (e - l[4]) / l[5];
            if (lead > 0 && u < 1) { const dx = l[2] - l[0], dy = l[3] - l[1], L = Math.hypot(dx, dy), k = clamp01(lead); this.lanes.set((l[0] + l[2]) / 2 * M, y0, (l[1] + l[3]) / 2 * M, D.r * M, 1, L * M, Math.atan2(-dx, -dy), k, 0, i, u > 0 ? clamp01(1 - u * 1.4) : 1); }
            const own = i === a.p[0] || a.s.length === 2;
            if (own) { if (u > -0.45 && u < 1.05) want.shape = 1; if (u > -0.12 && u < 1.02) { out.dive = 1; want.fold = u < 0.55 ? 0.85 : 0.1; want.beat = u < 0.55 ? 0.05 : 0.7; want.wing = 1.6; want.lift = 0.1; want.hot = 0.5; if (u > 0.2 && u < 0.85) for (let j = 0; j < 4; j++) gr.add(P.x + rnd(-2.5, 2.5), P.y + rnd(-0.6, 0.6), P.z + rnd(-2.5, 2.5), this.vel.x * 0.2, rnd(0, 1.5), this.vel.z * 0.2, { life: rnd(0.4, 1), size: rnd(0.05, 0.13) }); } else if (u < 0) { want.lift = 0.6; want.beat = 0.15; } }
            const d = !own && R.diver(l, e), b = this.flock[i > a.p[0] ? 1 : 0];
            if (d) {
              b.forms(1, 1, 1, 0, 1.6, 1.6);
              const ahead = R.diver(l, e + 0.03) || d, vx = ahead.x - d.x, vy = ahead.y - d.y, vz = ahead.z - d.z, f = M / 0.03, x = d.x * M, y = d.z * M, z = d.y * M; b.g.visible = true; b.live = this.t;
              b.D.uAt.value.set(x, y, z); b.D.uGo.value.set(vx * f, vz * f, vy * f); b.P.uT.value = this.t + i * 3; if (vx || vy) b.P.uRot.value.setFromMatrix4(this.rot.makeRotationFromEuler(this.eul.set(-Math.atan2(vz, Math.hypot(vx, vy)) * 0.9, Math.atan2(vx, vy), 0, 'YXZ')));
              this.wings(b, this.t * 9 + i, { beat: d.u < 0.55 ? 0.05 : 0.5, lift: 0.1, fold: d.u < 0.55 ? 0.85 : 0.1 }); b.D.uShow.value = clamp01(d.u * 8) * clamp01((1 - d.u) * 5);
              for (let j = 0; j < 3; j++) gr.add(x + rnd(-2, 2), y + rnd(-0.4, 0.4), z + rnd(-2, 2), 0, rnd(0, 1), 0, { life: rnd(0.4, 0.9), size: rnd(0.05, 0.11) });
            }
          });
          break;
        case 'gust': { // three beats of the wings, and the wind can be seen
          let on = 0; for (const T of R.GUST_AT) { if (e > T - 0.45 && e < T) { want.lift = 0.85; want.beat = 0.05; } if (e >= T && e < T + R.GUST_ON) { on = Math.sin((e - T) / R.GUST_ON * Math.PI); want.lift = -0.5; want.beat = 0.1; } }
          const c = Math.cos(a.p[0]), s = Math.sin(a.p[0]), X = a.p[1] * M, Z = a.p[2] * M;
          out.face = { x: a.p[1] + c * 600, y: a.p[2] + s * 600, z: 0 };
          const n = (e < R.GUST_AT[0] ? 90 : 1100 * on) * dt; for (let i = 0; i < n || Math.random() < n - i; i++) { const w = a.p[0] + rnd(-D.half, D.half), d = rnd(1, 34), v = e < R.GUST_AT[0] ? 5 : 26; gr.add(X + Math.cos(w) * d, rnd(0.2, 3.2), Z + Math.sin(w) * d, Math.cos(w) * v, rnd(-0.4, 0.6), Math.sin(w) * v, { life: rnd(0.4, 0.8), size: rnd(0.07, 0.16), hue: rnd(0.2, 0.9) }); }
          break;
        }
        case 'mercy': { want.hot = 0.2; want.lift = 0.3; if (who) { out.face = who; const k = Math.sin(clamp01(e / 3.2) * Math.PI); this.rivers.add(P.x, P.y, P.z, P.x, P.y + 5, P.z, who.x * M, who.z * M + 12, who.y * M, who.x * M, who.z * M + 0.5, who.y * M, { flow: k, wide: 0.9, fast: 13, hue: 0 }); this.beams.line(who.x * M, who.z * M, who.y * M, P.x, P.y, P.z, 1.1, 0.24 * k, 3, 0.5, 1); this.marks.set(who.x * M, who.z * M + y0, who.y * M, 2, 1, 2, 0, 4, 0, 0, 0.7 * k); } break; }
        case 'lance': {
          const A = a.aim; if (!A) break; out.face = who; want.lift = 0.25; if (S.stage > 2) want.shape = F.EYE; this.look(A[0] * M, A[2] * M, A[1] * M, 0.1); const n = a.p[2], L = R.LANCE, X = A[0] * M, Y = A[2] * M, Z = A[1] * M;
          for (let i = 0; i < n; i++) {
            const t0 = i * L.every, lock = t0 + L.track, fire = lock + L.lock, begin = i ? t0 + L.track - L.every + L.lock + 0.15 : 0.15; if (e < begin || e > fire) continue;
            const k = clamp01((e - begin) / (lock - begin)), hot = e > lock; want.hot = hot ? 0.9 : 0.35 * k; want.wild = hot ? 0.6 : 0;
            // On past where it points, as the light itself will.
            this.v.set(X - P.x, Y - P.y, Z - P.z); this.beams.line(P.x, P.y, P.z, X, Y, Z, hot ? 0.035 : 0.02 + 0.03 * (1 - k), hot ? 0.95 + 0.4 * Math.sin(e * 60) : 0.55, 5, 1, 0.3);
            this.marks.set(X, Math.max(y0, (who ? who.z * M : 0) + y0), Z, hot ? 0.8 : 0.9 + 1.2 * (1 - k), 1, hot ? 0.8 : 0.9 + 1.2 * (1 - k), this.t, 1, hot ? (e - lock) / L.lock : 0.1, 0, 0.9);
            if (hot) for (let j = 0; j < 3; j++) { const w = Math.random() * TAU; gr.add(P.x, P.y, P.z, Math.cos(w) * 4, rnd(-3, 3), Math.sin(w) * 4, { kind: 3, life: 0.35, size: 0.08, hue: 0.1 }); }
          }
          for (const q of a.s) { const k = (e - q[3]) / L.on; if (k < 0 || k > 1.6) continue; const f = k < 1 ? 1 : 1 - (k - 1) / 0.6; this.beams.line(P.x, P.y, P.z, q[0] * M, q[2] * M, q[1] * M, 0.62 * f + 0.04, 1.35 * f, 2, 1, 0.5); this.beams.line(P.x, P.y, P.z, q[0] * M, q[2] * M, q[1] * M, 1.5 * f, 0.35 * f, 7, 0.6, 1); this.glows.set(q[0] * M, q[2] * M + 0.3, q[1] * M, 3.4 * f, 1, 1, 0, 0.05, f, 0.6, q[3]); }
          const last = (n - 1) * L.every + L.track + L.lock + L.on;
          if (a.p[1] && e > last && e < last + L.drag) { want.hot = 1; this.beams.line(P.x, P.y, P.z, X, Y, Z, 0.5 + 0.08 * Math.sin(e * 50), 1.2, 4, 1, 0.5); this.beams.line(P.x, P.y, P.z, X, Y, Z, 1.2, 0.35, 8, 0.6, 1); this.glows.set(X, Y + 0.3, Z, 2.8, 1, 1, 0, 0.1, 0.95, 0.6, 4); gr.burst(X, Y, Z, 3, 7, { up: 1.3, life: 0.7, size: 0.09 }); if (Math.random() < dt * 14) this.scars.push({ x: X, y: Y, z: Z, r: 0.9, t: 0, T: 2.4, s: Math.random() }); }
          break;
        }
        case 'river': { // it lies wound up in the air, then runs, and it is the river
          want.shape = e < a.T - 0.35 ? F.RIVER : 0; want.hot = 0.25; const m = S.mo; if (m[0] !== 6) break;
          const run = Math.max(0, e - R.RIVER.warn) * m[6]; let l = 0;
          // Where it will come by lies on the floor beforehand.
          for (let i = 10; i < m.length; i += 3) { const dx = m[i] - m[i - 3], dy = m[i + 1] - m[i - 2], dz = m[i + 2] - m[i - 1], d = Math.sqrt(dx * dx + dy * dy + dz * dz); l += d; if (m[i + 2] > 240) continue; const left = (l - run) / m[6]; if (left > -0.1 && left < 1.6) { const k = clamp01(1 - left / 1.6); this.marks.set(m[i] * M, Math.max(0, m[i + 2] - 40) * M + y0, m[i + 1] * M, D.r * M * 1.25, 1, D.r * M * 1.25, 0, 0, k, i, 0.8); } }
          if (e > R.RIVER.warn) for (let i = 0; i < 9; i++) { const q = R.riverAt(S, t, Math.random() * D.len * 0.85); if (!q) continue; const low = q[2] < 150; gr.add(q[0] * M + rnd(-1.2, 1.2), q[2] * M + rnd(-1, 1), q[1] * M + rnd(-1.2, 1.2), rnd(-2, 2), low ? rnd(1, 5) : rnd(-1, 1), rnd(-2, 2), { life: rnd(0.5, 1.2), size: rnd(0.05, 0.12), hue: rnd(0, 0.6) }); if (low && i < 2) this.glows.set(q[0] * M, 0.25, q[1] * M, 3.2, 1, 1, 0, 0.3, 0.35, 0, i); }
          break;
        }
        case 'hand': { // it comes over them, stops, opens, and comes down
          const H = R.HAND, A = a.aim; if (!A) break; const off = H.at + H.stay; want.shape = e < off ? F.HAND : 0; const lock = e > H.follow, x = A[0] * M, z = A[1] * M, k = clamp01(e / H.at), r = D.r * M;
          want.hot = lock ? 0.45 : 0.05; want.curl = e < H.follow ? 0.35 + 0.18 * Math.sin(e * 5) : e < H.at ? -0.12 : 0.12 + 0.5 * clamp01((e - H.at - 0.2) * 3); out.tilt = e < H.follow ? -0.35 : e < H.at - 0.24 ? -0.7 : 0;
          if (e < H.at) { this.marks.set(x, y0 + A[2] * M, z, r * (1.5 - 0.5 * clamp01(e / H.follow)), 1, r * (1.5 - 0.5 * clamp01(e / H.follow)), 0, lock ? 0 : 1, lock ? 0.55 + 0.45 * clamp01((e - H.follow) / (H.at - H.follow)) : k * 0.6, a.id, 0.95); this.beams.line(x, 0, z, P.x, P.y, P.z, r * 0.9, 0.1 + 0.16 * k, 2, 0.8, 1); }
          this.rivers.add(P.x, P.y + 44, P.z, P.x + 9, P.y + 26, P.z + 6, P.x - 5, P.y + 11, P.z - 5, P.x, P.y + 1.5, P.z, { flow: 0.8, wide: 1.8, fast: 30, hue: 0.3 });
          break;
        }
        case 'motes': want.hot = 0.3; want.lift = 0.3 * Math.sin(e * 9); break;
        case 'halo': {
          want.hot = 0.3; for (let i = 0; i < a.p[2]; i++) {
            const T = R.HALO.warn + i * R.HALO.every, q = (e - T) * D.v; if (e > T - 0.5 && e < T) { want.lift = 0.9; want.fold = 0; } if (e >= T && e < T + 0.25) want.lift = -0.6;
            if (e < T && e > T - R.HALO.warn) { const k = 1 - (T - e) / R.HALO.warn; for (let j = 0; j < 3; j++) { const w = j * 2.094 + this.t; this.rivers.add(P.x, P.y, P.z, P.x + Math.cos(w) * 8, P.y - 2, P.z + Math.sin(w) * 8, a.p[0] * M + Math.cos(w + 2) * 5, 6, a.p[1] * M + Math.sin(w + 2) * 5, a.p[0] * M, 0.2, a.p[1] * M, { flow: k, wide: 0.6, fast: 34, hue: 0.1 }); } this.marks.set(a.p[0] * M, y0, a.p[1] * M, 3.4 * (1.3 - k * 0.5), 1, 3.4 * (1.3 - k * 0.5), 0, 2, k, i, 0.9); }
            if (q > 0 && q < D.max) { const f = clamp01(q / 60) * clamp01((D.max - q) / 260); this.rings.set(a.p[0] * M, 0, a.p[1] * M, q * M, D.high * M * 1.25, q * M, i, 0, i, f, 1); this.rings.set(a.p[0] * M, 0, a.p[1] * M, Math.max(0.1, q * M - 0.5), D.high * M * 0.6, Math.max(0.1, q * M - 0.5), i + 1, 0, i + 4, f * 0.6, 1);
              for (let j = 0; j < 3; j++) { const w = Math.random() * TAU; gr.add((a.p[0] + Math.cos(w) * q) * M, 0.5, (a.p[1] + Math.sin(w) * q) * M, Math.cos(w) * 6, rnd(1, 3), Math.sin(w) * 6, { life: 0.6, size: rnd(0.05, 0.1) }); } }
          }
          break;
        }
        case 'sweep': {
          want.spin = 2.2; want.hot = 0.4; want.lift = -0.1; const n = a.p[3], o = R.armOut(e), w = R.armTurn(a, e), w2 = R.armTurn(a, e + 0.05);
          for (let i = 0; i < n; i++) {
            const ang = w + (i / n) * TAU, c = Math.cos(ang), s = Math.sin(ang);
            if (e < R.SWEEP.warn) this.lanes.set(c * D.len / 2 * M, y0, s * D.len / 2 * M, 0.7, 1, D.len * M, Math.atan2(-c, -s), clamp01(e / R.SWEEP.warn), 0, 0, 0.9);
            if (o <= 0) continue;
            // It stops at whatever stands in its way.
            const h = game.raycast3(c * 41, s * 41, D.z, c * D.len, s * D.len, D.z), L = (h ? 41 + (D.len - 41) * h.t : D.len) * o * M, dir = Math.sign(w2 - w) || 1;
            this.arms.set(0, 0.02, 0, L, D.high * M * 1.2, 0.34, -ang, L, i, 1.15 * o, dir); this.arms.set(0, 0.02, 0, L, D.high * M * 0.75, 0.9, -ang, L, i + 5, 0.35 * o, dir);
            if (h) { this.glows.set(c * L, 0.7, s * L, 1.5, 1, 1, 0, 0.2, 0.6 * o, 0, i); if (Math.random() < 0.6) gr.burst(c * L, 0.7, s * L, 1, 5, { life: 0.5, size: 0.08 }); }
            for (let j = 0; j < 2; j++) { const q = Math.random() * L; gr.add(c * q, rnd(0.1, 0.9), s * q, -s * -dir * 2, rnd(0.5, 2), c * -dir * 2, { life: 0.7, size: rnd(0.04, 0.09) }); }
          }
          this.beams.line(0, 0, 0, P.x, P.y, P.z, 0.9, 0.7 * clamp01(e / R.SWEEP.warn) * clamp01((R.SWEEP.T - e) * 2), 3, 1, 0.8);
          break;
        }
        case 'judge': {
          const J = R.JUDGE; want.shape = F.EYE; for (const id of a.p) { const p = game.players[id]; if (p && p.alive && e < J.follow) this.rivers.add(p.x * M, p.z * M + 1, p.y * M, p.x * M, p.z * M + 9, p.y * M, P.x, P.y - 6, P.z, P.x, P.y, P.z, { flow: 0.3 + 0.6 * e / J.follow, wide: 0.7, fast: 18, hue: 0.1 }); } if (who) this.look(who.x * M, who.z * M, who.y * M, 0.16); want.lift = 0.5; want.hot = 0.2 + 0.5 * clamp01(e / J.follow); out.face = who;
          if (e < J.follow) for (const id of a.p) { const p = game.players[id]; if (!p || !p.alive) continue; const k = e / J.follow, x = p.x * M, z = p.y * M, y = p.z * M, r = D.r * M * (1.7 - 0.7 * k); this.marks.set(x, y + y0, z, r, 1, r, this.t * 0.6, 1, k * 0.75, id, 0.95); this.beams.line(x, y, z, x, y + 34, z, 0.75 - 0.5 * k, 0.16 + 0.3 * k, id, 0.6, 1); this.halos.set(x, y + 2.6 + 0.12 * Math.sin(e * 5), z, 0.6, 0.6, 0.6, e * 2, 0.7 - 0.6 * k, 0.9, 0, 0); }
          for (const q of a.s) { const k = clamp01(1 - (q[3] - e) / J.lock); if (e > q[3]) continue; this.marks.set(q[0] * M, q[2] * M + y0, q[1] * M, D.r * M, 1, D.r * M, 0, 1, 0.75 + 0.25 * k, 1, 1); this.beams.line(q[0] * M, q[2] * M, q[1] * M, q[0] * M, q[2] * M + 34, q[1] * M, 0.1, 1, 2, 1, 0.4); }
          break;
        }
        case 'rapture': {
          const Q = R.RAPT; want.shape = F.ROSE; for (const q of a.s) if (e < Q.warn + Q.on) this.rivers.add(q[0] * M, 0.2, q[1] * M, q[0] * M, 14, q[1] * M, P.x + (q[0] * M - P.x) * 0.3, P.y + 4, P.z + (q[1] * M - P.z) * 0.3, P.x, P.y, P.z, { flow: clamp01(e / Q.warn), wide: 1.6, fast: 20, hue: 0.15 }); want.lift = 0.8; want.hot = 0.3; want.beat = 0.12; const r = D.r * M;
          for (const q of a.s) { const x = q[0] * M, z = q[1] * M, k = e / Q.warn, on = clamp01((e - Q.warn) / 0.4) * clamp01((Q.warn + Q.on - e) / 0.5); this.marks.set(x, y0, z, r, 1, r, 0, 2, clamp01(k), 1, clamp01(k * 3) * clamp01((a.T - e) * 2)); if (on > 0) { this.beams.line(x, 0, z, x, 13, z, r, 0.42 * on, q[0], 0.8, 1); this.beams.line(x, 0, z, x, 30, z, r * 0.45, 0.25 * on, q[1], 0.8, 1); for (let j = 0; j < 4; j++) { const w = Math.random() * TAU, d = Math.sqrt(Math.random()) * r; gr.add(x + Math.cos(w) * d, rnd(0, 5), z + Math.sin(w) * d, rnd(-0.3, 0.3), rnd(7, 16), rnd(-0.3, 0.3), { life: rnd(0.6, 1.4), size: rnd(0.05, 0.12) }); } } }
          break;
        }
        case 'choir': { // five small ones round the sky, each with a halo; they sing, and then they look at somebody
          want.shape = F.ROSE; want.lift = 0.6; want.hot = 0.3; const inn = smooth(e / 1.1) * clamp01((a.T - e) / 0.6);
          for (let i = 0; i < R.CHOIR.n; i++) {
            const c = R.choirAt(a, i, t), x = P.x + (c.x * M - P.x) * smooth(e / 1.1), y = P.y + (c.z * M - P.y) * smooth(e / 1.1), z = P.z + (c.y * M - P.z) * smooth(e / 1.1); let hot = 0;
            for (const q of a.s) if (q[4] === i) { const k = 1 - (q[3] - e) / R.CHOIR.lock; if (k > 0 && k < 1) { hot = k; const X = q[0] * M, Y = q[2] * M, Z = q[1] * M; this.beams.line(x, y, z, X, Y, Z, 0.03, 0.5 + 0.5 * k, i, 1, 0.3); this.marks.set(X, Math.max(0, Y - 0.75) + y0, Z, D.r * M * 1.5, 1, D.r * M * 1.5, 0, 0, k, i, 0.95); } }
            this.rivers.add(P.x, P.y, P.z, P.x, P.y + 7, P.z, x, y + 7, z, x, y, z, { flow: 0.55 * inn, wide: 0.5, fast: 17, hue: 0.2 }); this.glows.set(x, y, z, 1.5 + hot, 1, 1, 0, 0.08, (0.8 + 0.5 * hot) * inn, 0.5, i); this.halos.set(x, y + 1.05, z, 0.62, 0.62, 0.62, this.t, 0.05, inn, 0, 0, 0.25 * Math.sin(this.t + i), 0);
            for (const e2 of [-1, 1]) { const w = -Math.atan2(z, x); this.feathers.set(x + Math.sin(w) * 0.75 * e2, y + 0.15, z + Math.cos(w) * 0.75 * e2, 0.75, 1.9, 1, w + Math.PI / 2, 0.15, inn, i, 0, 0, e2 * (-0.95 + 0.3 * Math.sin(this.t * 5 + i))); }
            if (Math.random() < 0.5) gr.add(x, y - 0.4, z, rnd(-0.3, 0.3), rnd(-1.6, -0.3), rnd(-0.3, 0.3), { kind: 2, life: 1.4, size: 0.07 });
          }
          break;
        }
        case 'veil': {
          want.lift = 0.7; want.beat = 0.1; const f = R.veilAt(a, t), c = Math.cos(a.p[0]), s = Math.sin(a.p[0]), w = 3400 * M, k = clamp01(e / R.VEIL.warn) * clamp01((a.T - e) / 0.6), U = this.veilU;
          // Its own x runs along the sheet the way the doors are counted: (-sin, cos).
          U.uN.value = a.p.length - 2; for (let i = 0; i < 7; i++) U.uDoor.value[i] = i + 2 < a.p.length ? a.p[i + 2] * M : 999;
          this.veil.set(c * f * M, -0.05, s * f * M, w, 6.4 * k + 0.05, 1, Math.atan2(-c, -s), w, 0, k, 0);
          for (let j = 0; j < 5; j++) { const q = rnd(-34, 34); if (!R.inDoor(a, q / M)) gr.add(c * f * M - s * q, rnd(0, 5), s * f * M + c * q, c * 4, rnd(-0.5, 1), s * 4, { life: 0.9, size: rnd(0.05, 0.1) }); }
          // Where the doors are, on the floor before it.
          for (let i = 2; i < a.p.length; i++) { const q = a.p[i] * M, d = f * M + 5; if (Math.abs(q) < 30) this.marks.set(c * d - s * q, y0, s * d + c * q, D.gap * M, 1, D.gap * M, 0, 4, 0, i, 0.55 * k); }
          break;
        }
        case 'nova': { // it draws all the light in, and the sky goes dark; then it is dawn
          const N = R.NOVA.at, k = clamp01(e / N); out.tilt = -0.1; want.spin = 0.6 + 5 * k; want.hot = 1.2 * k; want.wild = k;
          if (e < N + 0.9) want.shape = F.SUN;
          if (e < N) { want.fold = 0.9 * k; want.lift = 0.95; want.beat = 0.03; this.dark = Math.max(this.dark, 0.72 * smooth(k * 1.3)); for (let j = 0; j < 14 * k + 3; j++) { const w = Math.random() * TAU, d = rnd(8, 34); gr.add(P.x, P.y, P.z, Math.cos(w) * d, rnd(-10, 12), Math.sin(w) * d, { kind: 3, life: rnd(0.5, 1.1), size: rnd(0.05, 0.13), hue: rnd(0, 0.5) }); }
            this.glows.set(P.x, P.y, P.z, 2 + 5 * k, 1, 1, 0, 0, 0.5 + k, 1, 2); this.rings.set(P.x, P.y, P.z, 14 * (1 - ((e * 0.9) % 1)), 0.18, 14 * (1 - ((e * 0.9) % 1)), 0, 0, 1, 0.8 * k, 0); }
          else { want.fold = 0; want.lift = 0.4; }
          break;
        }
        case 'vapor': { // it fills itself with cloud, and breathes out (the clouds themselves: src/vaporview.js)
          const k = clamp01(e / R.VAPOR.at), after = e - R.VAPOR.at; out.tilt = -0.12;
          if (after < 0) { want.lift = 0.35 + 0.6 * k; want.fold = 0.55 * k; want.beat = 0.05; want.hot = 0.9 * k * k; want.wild = 0.5 * k; want.spin = 0.6 + 2.2 * k; this.dark = Math.max(this.dark, 0.3 * smooth(k * 1.4)); this.glows.set(P.x, P.y, P.z, 2 + 4 * k, 1, 1, 0, 0, 0.35 * k, 0.2, 5); }
          else { want.lift = -0.35; want.fold = 0; want.beat = after < 0.7 ? 0.95 : 0.4; want.wing = 1; want.hot = 0.7 * (1 - smooth(after)); }
          break;
        }
        case 'bond': { // a thread of light from where they stood; that place is going up
          const B = R.BOND, q = a.s[0], r = D.r * M; out.face = who; want.hot = 0.3; want.lift = 0.3; if (!who) break;
          if (!q) { if (e > B.tie || !who.alive) break; const k = e / B.tie, x = who.x * M, z = who.y * M, y = who.z * M; this.rivers.add(P.x, P.y, P.z, P.x, P.y - 4, P.z, x, y + 8, z, x, y + 0.6, z, { flow: k, wide: 0.5, fast: 30, hue: 0.1 }); this.marks.set(x, y + y0, z, r * (1.5 - 0.5 * k), 1, r * (1.5 - 0.5 * k), this.t * 0.6, 1, k * 0.4, a.id, 0.8 * k); break; }
          if (q[4] || e > B.at) break;
          const k = (e - B.tie) / (B.at - B.tie), x = q[0] * M, y = q[2] * M, z = q[1] * M, X = who.x * M, Y = who.z * M + 0.95, Z = who.y * M, beat = 0.5 + 0.5 * Math.sin(e * e * 7);
          this.marks.set(x, y + y0, z, r, 1, r, 0, 0, k, a.id, 0.95); this.marks.set(x, y + y0, z, r * 0.3, 1, r * 0.3, 0, 1, k, 2, 0.9); this.glows.set(x, y + 0.9, z, 0.9 + 1.3 * k + 0.4 * beat, 1, 1, 0, 0.1, 0.9, 1, a.id);
          this.beams.line(x, y + 0.9, z, x, y + 26, z, 0.12 + 0.1 * k, 0.5 + 0.4 * beat, a.id, 1, 0.6); this.beams.line(x, y + 0.9, z, X, Y, Z, 0.045 + 0.03 * beat, 1.2, 3, 1, 0.3); this.rivers.add(x, y + 0.9, z, x + (X - x) * 0.3, y + 1.6, z + (Z - z) * 0.3, x + (X - x) * 0.7, Y + 0.5, z + (Z - z) * 0.7, X, Y, Z, { flow: 0.9, wide: 0.35, fast: 9, hue: 0.15 });
          break;
        }
        case 'mirror': { // it comes apart into three of itself, and they all take aim
          const Q = R.MIRROR, st = S.stage, sz = SIZE[st]; out.face = who; want.hot = 0.35; want.lift = 0.3; const go = smooth(e / Q.come), at = [];
          at[a.p[1]] = [P.x, P.y, P.z];
          a.s.forEach((q, j) => {
            if (!q[3]) return; const x = P.x + (q[0] * M - P.x) * go, y = P.y + (q[2] * M - P.y) * go, z = P.z + (q[1] * M - P.z) * go, b = this.flock[j]; at[q[4]] = [x, y, z];
            b.g.visible = true; b.live = this.t; b.forms(st, st, 1, 0, sz, sz); b.P.uT.value = this.t + j * 5 + 2; b.P.uSpin.value = this.spin + j; b.D.uAt.value.set(x, y, z); b.D.uGo.value.set(0, 0, 0); b.D.uShow.value = clamp01(e / 0.6) * clamp01((a.T - e) * 2.5); if (who) b.P.uRot.value.setFromMatrix4(this.rot.makeRotationFromEuler(this.eul.set(0, Math.atan2(who.x * M - x, who.y * M - z), 0, 'YXZ'))); this.wings(b, this.ph + 1 + j, this.pose);
            this.glows.set(x, y, z, 5, 1, 1, 0, 0.3, 0.3 * go, 0.4, j); if (Math.random() < 0.6) gr.add(x + rnd(-3, 3), y + rnd(-3, 3), z + rnd(-3, 3), 0, rnd(-1.2, 0), 0, { kind: 2, life: 1.3, size: 0.07 });
          });
          for (let i = 0; i < Q.n; i++) {
            const f = Q.first + i * Q.every, lock = f - Q.lock, c = at[i]; if (!c || e < Q.come || e > f || !who) continue; const hot = e >= lock && a.aim, X = (hot ? a.aim[i * 3] : who.x) * M, Y = hot ? a.aim[i * 3 + 2] * M : who.z * M + 0.85, Z = (hot ? a.aim[i * 3 + 1] : who.y) * M;
            this.beams.line(c[0], c[1], c[2], X, Y, Z, hot ? 0.035 : 0.022, hot ? 1 : 0.45, i, 1, 0.3); if (hot) this.marks.set(X, Math.max(0, Y - 0.85) + y0, Z, D.r * M * 1.5, 1, D.r * M * 1.5, 0, 0, clamp01((e - lock) / Q.lock), i, 0.95);
          }
          break;
        }
        case 'swords': { // they hang over the floor, drop one by one, stand, and go back to the middle all at once
          const Q = R.SWORDS, cx = a.p[0] * M, cz = a.p[1] * M, back = a.p[2]; want.lift = e < back - 0.4 ? 0.7 : -0.5; want.hot = 0.35; want.beat = 0.15;
          a.s.forEach((q, i) => {
            const x = q[0] * M, y = q[2] * M, z = q[1] * M, T1 = q[3], came = clamp01((e - 0.1 - i * 0.06) / 0.6), L = 4.6; if (came <= 0) return; spot(0, q, D.r, 1.1);
            const dx = cx - x, dz = cz - z, l = Math.hypot(dx, dz) || 1, u = R.swordRun(a, e), gone = clamp01((e - back - Q.run) / 0.35); if (gone >= 1) return;
            let X = x, Y = y - 0.35, Z = z, ax = 0, ay = 1, az = 0;
            if (e < T1) { const f = clamp01((e - T1 + 0.24) / 0.24), h = 9 + 0.35 * Math.sin(e * 3 + i); Y += h * (1 - f * f); X = P.x + (x - P.x) * smooth(came); Z = P.z + (z - P.z) * smooth(came); Y = P.y + (Y - P.y) * smooth(came); }
            else if (e > back - 0.45) { const g = clamp01((e - back + 0.45) / 0.45), n = g * g * 1.25; Y += 0.35 + 0.75 * g; X += dx * u; Z += dz * u; ax = -dx / l * Math.sin(n); az = -dz / l * Math.sin(n); ay = Math.cos(n); }
            const s = (1 - gone) * came, bx = X + ax * L, by = Y + ay * L, bz = Z + az * L, w = i * 1.3, sx = -az * ay + Math.cos(w) * ay * ay, sz2 = ax * ay + Math.sin(w) * ay * ay, gx = X + ax * L * 0.78, gy = Y + ay * L * 0.78, gz = Z + az * L * 0.78;
            this.beams.line(X, Y, Z, gx, gy, gz, 0.15 * s, 1.4 * s, i, 0.6, 0.15); this.beams.line(X, Y, Z, bx, by, bz, 0.5 * s, 0.4 * s, i, 0.6, 1); this.beams.line(gx, gy, gz, bx, by, bz, 0.07, 1.2 * s, i, 0, 0.3); this.beams.line(gx - sx * 0.7, gy, gz - sz2 * 0.7, gx + sx * 0.7, gy, gz + sz2 * 0.7, 0.08, 1.3 * s, i, 0, 0.3); this.glows.set(bx, by, bz, 0.6, 1, 1, 0, 0, 0.9 * s, 0.7, i);
            if (e > back - 1.05 && e < back + Q.run) { const k = clamp01((e - back + 1.05) * 3); this.beams.line(x, y + 0.2, z, cx, 0.2, cz, D.half * M * 0.5, 0.55 * k, i, 1, 0.5); }
            if (u > 0 && u < 1) for (let j = 0; j < 3; j++) gr.add(X + rnd(-0.4, 0.4), Y + rnd(-0.2, 0.6), Z + rnd(-0.4, 0.4), dx / l * 3, rnd(0.5, 3), dz / l * 3, { life: rnd(0.4, 0.9), size: rnd(0.05, 0.12) });
          });
          if (e > back - 1.05 && e < back + Q.run) this.marks.set(cx, y0, cz, 1.7, 1, 1.7, 0, 2, clamp01(e - back + 1.05), 1, 0.9);
          break;
        }
      }
      return out;
    }

    // A cone of light from its eye to what it looks at.
    look(x, y, z, k) { const P = this.pos; this.beams.line(x, y, z, P.x, P.y, P.z, 1.5, k, 1.5, 0.4, 1); }

    // ---- What stays behind: scars, waves, feathers, wisps, and halos on heads
    fallen(game, S, T, t, dt) {
      this.dark = Math.max(0, this.dark - dt * 1.4);
      for (const b of this.flock) if (b.live !== this.t) b.g.visible = false;
      for (let i = this.scars.length - 1; i >= 0; i--) { const s = this.scars[i]; s.t += dt; if (s.t > s.T) { this.scars.splice(i, 1); continue; } this.marks.set(s.x, s.y + 0.15, s.z, s.r, 1, s.r, 0, 3, s.t / s.T, s.s, 0.9); if (s.beam) { const k = 1 - s.t / 0.5; if (k > 0) { this.beams.line(s.x, s.y, s.z, s.x, s.y + 42, s.z, s.beam * (0.35 + 0.65 * k), 1.35 * k, s.s, 1, 0.55); this.beams.line(s.x, s.y, s.z, s.x, s.y + 42, s.z, s.beam * 2, 0.3 * k, s.s, 0.6, 1); this.glows.set(s.x, s.y + 0.5, s.z, s.beam * 5, 1, 1, 0, 0.05, k, 0.6, s.s); } } }
      for (let i = this.waves.length - 1; i >= 0; i--) { const w = this.waves[i]; w.t += dt; const k = w.t / w.T; if (k > 1) { this.waves.splice(i, 1); continue; } const r = w.r * (1 - Math.pow(1 - k, 2.2)); this.shells.set(w.x, w.y, w.z, r, r, r, 0, k, w.s, (1 - k) * w.k, 0); }
      for (const f of this.loose) { if (f.t > f.T) continue; f.t += dt; const w = f.r + f.t * 1.7; f.vx *= 1 - dt; f.vz *= 1 - dt; f.x += (Math.cos(w) * 0.9 + f.vx) * dt; f.z += (Math.sin(w) * 0.9 + f.vz) * dt; f.y = Math.max(0.12, f.y - (0.9 + 0.4 * Math.sin(w * 2)) * dt); this.feathers.set(f.x, f.y, f.z, f.s * 0.34, f.s * 1.2, 1, w, 0.25, 0.85 * clamp01(f.t * 3) * clamp01((f.T - f.t) * 0.8), f.r, 0, 1.2 + 0.5 * Math.sin(w * 2), 0.4 * Math.cos(w)); }
      if (!S) return;
      for (const g of S.gifts) { // the healing ones: bigger, white, over a pool of light
        const e = t - g.t0, k = smooth(e / g.T), w = g.id * 2.4 + e * 1.3, y = (g.z0 + (g.z + 26 - g.z0) * k) * M + 0.12 * Math.sin(e * 2.2), sway = (1 - k) * 1.3, x = g.x * M + Math.cos(w) * sway, z = g.y * M + Math.sin(w) * sway, f = clamp01((24 - e) * 0.7);
        this.feathers.set(x, y, z, 0.5, 1.45, 1, w, 0, f, g.id, 0, 0.35 + (1 - k) * 0.5, 0.3); this.feathers.set(x, y, z, 0.5, 1.45, 1, w + 1.57, 0, f * 0.7, g.id, 0, 0.35, 0.3); this.glows.set(x, y, z, 0.95, 1, 1, 0, 0.05, 0.75 * f, 0.35, g.id);
        if (k >= 1) this.marks.set(g.x * M, g.z * M + 0.16, g.y * M, 1, 1, 1, 0, 4, 0, 0, f); if (Math.random() < dt * 9) this.grains.add(x, y, z, rnd(-0.4, 0.4), rnd(0.3, 1.4), rnd(-0.4, 0.4), { kind: 2, life: 1.2, size: 0.05, hue: 0.05 });
      }
      for (const m of S.motes) { const x = m.x * M, y = m.z * M, z = m.y * M; this.glows.set(x, y, z, 0.75 + 0.12 * Math.sin(T * 14 + m.id), 1, 1, 0, 0.02, 1, 0.8, m.id); this.halos.set(x, y, z, 0.3, 0.3, 0.3, T * 5, 0.3, 0.9, 0, 0, T * 3 + m.id, 0); this.grains.add(x + rnd(-0.1, 0.1), y + rnd(-0.1, 0.1), z + rnd(-0.1, 0.1), rnd(-0.3, 0.3), rnd(-0.2, 0.5), rnd(-0.3, 0.3), { life: rnd(0.4, 0.9), size: rnd(0.06, 0.12) }); }
      const p = game.players[S.grace[0]];
      if (p && p.alive && t < S.grace[1]) { const x = p.x * M, z = p.y * M, y = (p.z + (RH.eyeZ ? RH.eyeZ(p) - p.z : 60)) * M + 0.52, f = S.grace[1] - t < 3 ? 0.55 + 0.45 * Math.sin(t * 14) : 1; this.halos.set(x, y + 0.03 * Math.sin(T * 2), z, 0.25, 0.25, 0.25, T, 0.05, f, 0, 0, 0.14, 0); if (Math.random() < dt * 14) this.grains.add(x + rnd(-0.3, 0.3), y - rnd(0.1, 1.4), z + rnd(-0.3, 0.3), 0, rnd(0.2, 0.7), 0, { kind: 2, life: 1, size: 0.045, hue: 0.1 }); }
    }

    events(view, game, S) {
      const gr = this.grains, P = this.pos, shake = (x, z, k) => { if (view.fx && view.fx.quakes) view.fx.quakes.push({ x, z, k }); };
      for (const e of game.events) {
        const x = e.x * M, y = (e.z || 0) * M, z = e.y * M;
        switch (e.type) {
          case 'death': if (S && S.stage && game.time >= S.gone) { gr.stream(x, y + 1, z, P.x, P.y, P.z, 90, { life: 1.8, over: 1.1, hue: undefined }); gr.burst(x, y + 0.9, z, 24, 3.5, { life: 1.1, size: 0.08 }); } break; // the light in them goes to it
          case 'spstage': this.waves.push({ x: P.x, y: P.y, z: P.z, r: 34, t: 0, T: 1.8, k: 0.9, s: e.stage }); gr.burst(P.x, P.y, P.z, 260, 16, { life: 2, size: 0.11 }); this.flash = Math.max(this.flash, 0.35); for (let i = 0; i < 10; i++) this.drop(P.x + rnd(-3, 3), P.y + rnd(-2, 2), P.z + rnd(-3, 3), rnd(-3, 3), 0, rnd(-3, 3)); break;
          case 'spstrike': { if (e.k === 'hand') { this.body.hit(0, -1, 0, 9); this.waves.push({ x, y, z, r: R.ACTS.hand.wave * M, t: 0, T: 0.8, k: 0.9, s: 2 }); this.scars.push({ x, y, z, r: e.r * M * 1.2, t: 0, T: 4, s: Math.random() }); for (let i = 0; i < 150; i++) { const w = Math.random() * TAU, v = rnd(8, 19); gr.add(x + Math.cos(w) * 2, y + 0.3, z + Math.sin(w) * 2, Math.cos(w) * v, rnd(1, 7), Math.sin(w) * v, { life: rnd(0.6, 1.4), size: rnd(0.07, 0.16) }); } shake(x, z, 1.8); break; }
            const j = e.k === 'judge' || e.k === 'bond', b = e.k === 'pillars' ? 0.85 : j ? 1.6 : 0; this.scars.push({ x, y, z, r: e.r * M * 1.05, t: 0, T: j ? 3 : 1.6, s: Math.random(), beam: b }); if (this.scars.length > 60) this.scars.shift(); gr.burst(x, y + 0.2, z, j ? 90 : 26, j ? 12 : 7, { up: 1.5, life: j ? 1.4 : 0.9, size: j ? 0.13 : 0.09 }); shake(x, z, j ? 1.1 : b ? 0.5 : 0.25); if (!b) this.drop(x, y + 0.5, z, rnd(-1, 1), 0, rnd(-1, 1)); break; }
          case 'splance': { const X = e.x2 * M, Y = e.z2 * M, Z = e.y2 * M; gr.burst(X, Y, Z, 40, 9, { up: 1.2, life: 1, size: 0.1 }); this.scars.push({ x: X, y: Y, z: Z, r: 1.3, t: 0, T: 2, s: Math.random() }); if (e.n) this.scars[this.scars.length - 1].from = [x, y, z]; for (let i = 0; i < 26; i++) { const k = Math.random(); gr.add(x + (X - x) * k, y + (Y - y) * k, z + (Z - z) * k, rnd(-1.4, 1.4), rnd(-1, 1.4), rnd(-1.4, 1.4), { life: rnd(0.4, 1.1), size: rnd(0.05, 0.11) }); } if (e.n) this.shot = (this.shot || []).concat({ a: [x, y, z], b: [X, Y, Z], t: 0 }); break; }
          case 'spshatter': gr.burst(x, y, z, 260, 15, { life: 1.6, size: 0.11 }); this.waves.push({ x, y, z, r: 8, t: 0, T: 0.6, k: 0.9, s: 3 }); for (let i = 0; i < 6; i++) this.drop(x + rnd(-1, 1), y, z + rnd(-1, 1), rnd(-4, 4), 0, rnd(-4, 4)); break;
          case 'spbond': gr.burst(x, y + 0.4, z, 40, 5, { up: 1, life: 0.8, size: 0.09 }); break;
          case 'spsnap': gr.burst(x, y, z, 50, 7, { life: 0.8, size: 0.09 }); break;
          case 'spswords': this.flash = Math.max(this.flash, 0.1); break;
          case 'spmote': gr.burst(x, y, z, 34, 6, { life: 0.8, size: 0.09 }); break;
          case 'spmoteout': gr.burst(P.x, P.y, P.z, 14, 6, { life: 0.6, size: 0.09 }); break;
          case 'spheal': gr.burst(x, y + 0.8, z, 40, 3, { up: 1.6, life: 1.4, size: 0.08, hue: 0.05 }); break;
          case 'spsmite': gr.burst(x, y, z, 26, 6, { life: 0.8, size: 0.09 }); break;
          case 'sphurt': this.hurt = Math.min(1, this.hurt + (e.heart ? 0.6 : 0.3)); this.body.hit(x - P.x, y - P.y, z - P.z, e.heart ? 11 : 7); gr.burst(x, y, z, e.heart ? 22 : 7, 6, { life: 0.8, size: 0.09 }); break;
          case 'sphalo': gr.burst(x, 0.5, z, 60, 11, { up: 0.5, life: 0.9, size: 0.1 }); this.flash = Math.max(this.flash, 0.12); break;
          case 'spgust': for (let i = 0; i < 5; i++) this.drop(P.x + rnd(-2, 2), P.y, P.z + rnd(-2, 2), Math.cos(e.a) * 9, 0, Math.sin(e.a) * 9); break;
          case 'spriver': this.waves.push({ x, y, z, r: 9, t: 0, T: 0.7, k: 0.8, s: 5 }); gr.burst(x, y, z, 120, 11, { life: 1.2, size: 0.1 }); break;
          case 'spnova': this.body.bang(0, 0, 0, 16); this.flash = 1; this.dark = 0; shake(x, z, 3); this.waves.push({ x, y, z, r: 80, t: 0, T: 1.5, k: 1.3, s: 1 }, { x, y, z, r: 46, t: 0, T: 1.1, k: 1, s: 4 }); gr.burst(x, y, z, 700, 34, { life: 2.2, size: 0.16 }); break;
          case 'spscatter': this.body.bang(0, 0, 0, 30); this.burst = 0; this.burstAt = this.pos.clone(); this.flash = Math.max(this.flash, 0.5); this.waves.push({ x: P.x, y: P.y, z: P.z, r: 30, t: 0, T: 1, k: 0.5, s: 2 }); gr.burst(P.x, P.y, P.z, 500, 22, { life: 2.6, size: 0.13 }); for (let i = 0; i < 16; i++) this.drop(P.x + rnd(-2, 2), P.y + rnd(-2, 2), P.z + rnd(-2, 2), rnd(-6, 6), 0, rnd(-6, 6)); { const p = game.players[e.id]; if (p) gr.stream(P.x, P.y, P.z, p.x * M, p.z * M + 1.7, p.y * M, 120, { life: 1.5, over: 0.7 }); } break;
          case 'spvapor': this.body.bang(0, 0, 0, 9); shake(x, z, 1); this.waves.push({ x: P.x, y: P.y, z: P.z, r: 52, t: 0, T: 1.4, k: 0.45, s: 3 }); this.flash = Math.max(this.flash, 0.25); break;
          case 'spback': this.waves.push({ x, y, z, r: 14, t: 0, T: 1, k: 0.8, s: 3 }); break;
        }
      }
      // The choir's own beams: there for a blink.
      if (this.shot) { for (const s of this.shot) { s.t += 1 / 60; const k = 1 - s.t / 0.28; if (k > 0) { this.beams.line(...s.a, ...s.b, 0.32 * k + 0.03, 1.3 * k, 3, 1, 0.5); this.glows.set(...s.b, 2 * k, 1, 1, 0, 0.05, k, 0.5, 2); } } this.shot = this.shot.filter((s) => s.t < 0.28); if (!this.shot.length) this.shot = null; }
    }

    dispose() { this.body.dispose(); this.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
  }
  RH.SpiritBody = Spirit;

  // On the minimap: it, its wisps, and where its light comes down.
  if (RH.Hud && RH.Hud.layers) RH.Hud.layers.push(function (pane, game, me, g) {
    const S = game.spirit, t = game.time;
    if (!S || !S.stage || !game.spiritOn() || t < S.gone) return;
    const A = this._sa || (this._sa = {}), B = this._sb || (this._sb = {});
    const dot = (x, y, r, fill, line) => { this.mapXY(pane, x, y, A); if (!this.mapIn(A, r)) return; g.beginPath(); g.arc(A.x, A.y, r, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = 1.5; g.stroke(); } };
    const bar = (x, y, X, Y, w, c) => { this.mapXY(pane, x, y, A); this.mapXY(pane, X, Y, B); g.strokeStyle = c; g.lineWidth = Math.max(1.5, this.mapLen(pane, w)); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); };
    for (const a of S.acts) {
      const e = R.since(a, t), D = R.ACTS[a.k];
      if (a.k === 'feathers' || a.k === 'pillars' || a.k === 'judge' || a.k === 'swords' || (a.k === 'bond' && a.s[0] && !a.s[0][4])) for (const q of a.s) { const k = 1 - (q[3] - e); if (e < q[3] && (k > 0 || a.k === 'bond')) dot(q[0], q[1], Math.max(2, this.mapLen(pane, D.r)), `rgba(255,190,60,${(0.25 + 0.5 * clamp01(k)).toFixed(2)})`); }
      if (a.k === 'swords' && e > a.p[2] - 1.05 && e < a.p[2] + R.SWORDS.run) for (const q of a.s) bar(q[0], q[1], a.p[0], a.p[1], D.half * 2, 'rgba(255,190,60,.55)');
      if (a.k === 'swoop') for (const l of a.s) if (e > l[4] - 1.3 && e < l[4] + l[5]) bar(l[0], l[1], l[2], l[3], D.r * 2, 'rgba(255,190,60,.4)');
      if (a.k === 'hand' && a.aim && e < R.HAND.at) dot(a.aim[0], a.aim[1], this.mapLen(pane, D.r), 'rgba(255,170,40,.5)');
      if (a.k === 'halo') for (let i = 0; i < a.p[2]; i++) { const r = (e - R.HALO.warn - i * R.HALO.every) * D.v; if (r > 0 && r < D.max) dot(a.p[0], a.p[1], this.mapLen(pane, r), null, 'rgba(255,205,90,.85)'); }
    }
    for (const m of S.motes) dot(m.x, m.y, 2, '#ffe9a8');
    for (const f of S.gifts) dot(f.x, f.y, 2.5, '#fff', 'rgba(255,205,90,.9)');
    dot(S.at.x, S.at.y, 4.5, '#ffc848', '#5a2a04');
  });

  // From src/view.js, every frame.
  RH.spiritView = function (view, game, dt) {
    if (view.arena.theme !== 'nimbus') { if (view.spirit) view.spirit.dispose(); view.spirit = null; return; }
    if (!view.spirit || view.spiritScene !== view.scene) { if (view.spirit) view.spirit.dispose(); view.spiritScene = view.scene; view.spirit = new Spirit(view); view.scene.add(view.spirit.g); }
    view.spirit.update(view, game, dt);
  };

  // ---- Sounds ----
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    // One soft voice of a choir: two waves a hair apart, slow to come.
    const sing = (s, v, f, T, pan, at) => { s.tone(v, T, f, f * 1.004, 'triangle', pan, at, T * 0.35); s.tone(v * 0.6, T, f * 2.003, f * 1.998, 'sine', pan, at, T * 0.4); };
    // Each stage has its chord; it goes from daylight to something with teeth.
    const CHORD = [[], [392, 494, 587], [349, 440, 587, 698], [311, 392, 466, 622], [277, 349, 415, 554, 698], [262, 330, 392, 523, 659, 784]];
    const chord = (s, st, v, T, pan, at) => { const c = CHORD[st] || CHORD[1]; c.forEach((f, i) => sing(s, v / c.length * 1.7, f, T, pan + (i / c.length - 0.5) * 0.5, (at || 0) + i * 0.05)); };
    const bell = (s, v, f, pan, at) => { s.tone(v, 1.4, f, f, 'sine', pan, at); s.tone(v * 0.45, 0.9, f * 2.76, f * 2.75, 'sine', pan, at); s.tone(v * 0.25, 0.4, f * 5.4, f * 5.4, 'sine', pan, at); };
    const FAR = new Set(['spdawn', 'spstage', 'spnova', 'spscatter', 'spback', 'spact', 'spsweep', 'spvapor']);
    const LS = {
      spdawn(v, pan) { this.wet = 0.9; [196, 294, 392].forEach((f, i) => sing(this, 0.12 * v, f, 7, (i - 1) * 0.4, i * 1.4)); },
      spstage(v, pan, dl, e) { this.wet = 0.95; chord(this, e.stage, 0.34 * v, 4.5, 0); this.tone(0.5 * v, 2.6, 65, 49, 'sine', 0, 0, 0.3); this.hiss(0.2 * v, 3, 2600, 'bandpass', 0, 0.7); for (let i = 0; i < 5; i++) bell(this, 0.08 * v, CHORD[e.stage][i % CHORD[e.stage].length] * 2, rnd(-0.6, 0.6), 0.2 + i * 0.16); },
      spact(v, pan, dl, e) {
        const st = (this.spStage || 1), slow = 1 / (this.spPace || 1); this.wet = 0.85;
        if (e.k === 'nova') { [131, 196, 262, 330, 392, 523].forEach((f, i) => sing(this, 0.12 * v, f * 0.75, (3.9 - i * 0.35) * slow, (i - 2.5) * 0.2, i * 0.35 * slow)); this.tone(0.35 * v, 3.7 * slow, 40, 160, 'sawtooth', 0, 0, 3 * slow); this.hiss(0.4 * v, 3.7 * slow, 700, 'bandpass', 0, 0.5); }
        else if (e.k === 'judge') { bell(this, 0.3 * v, 196, pan); bell(this, 0.26 * v, 196, pan, 0.9); bell(this, 0.24 * v, 196, pan, 1.8); }
        else if (e.k === 'veil' || e.k === 'choir' || e.k === 'rapture') chord(this, st, 0.26 * v, 2.6, pan);
        else if (e.k === 'hand') { [98, 147, 196].forEach((f, i) => sing(this, 0.22 * v, f, 2.6, pan, i * 0.25)); this.tone(0.4 * v, 2.6, 44, 70, 'sine', pan, 0, 1); }
        else if (e.k === 'river') { CHORD[st].forEach((f, i) => sing(this, 0.12 * v, f * 1.5, 1.4, pan, i * 0.13)); }
        else if (e.k === 'bond') { for (let i = 0; i < 8; i++) this.tone(0.2 * v, 0.12, 196 + i * 18, 190 + i * 18, 'triangle', pan, (0.9 + 2.8 * (1 - Math.pow(1 - i / 8, 1.6))) * slow); sing(this, 0.16 * v, CHORD[st][0], 1, pan); }
        else if (e.k === 'mirror') { [0, 1, 2].forEach((i) => sing(this, 0.18 * v, CHORD[st][i], 2.4, (i - 1) * 0.6, i * 0.2)); }
        else if (e.k === 'swords') { for (let i = 0; i < 5; i++) { bell(this, 0.1 * v, 880 + i * 110, (i - 2) * 0.25, i * 0.12); } chord(this, st, 0.18 * v, 1.8, pan); }
        else if (e.k === 'vapor') { this.hiss(0.5 * v, 3.3 * slow, 500, 'bandpass', 0, 0.7); this.tone(0.3 * v, 3.3 * slow, 60, 120, 'sine', 0, 0, 2 * slow); [330, 392, 494, 587, 740, 880].forEach((f, i) => sing(this, 0.12 * v, f, (3.3 - i * 0.45) * slow, (i - 2.5) * 0.25, i * 0.45 * slow)); }
        else if (e.k === 'gust') { this.hiss(0.4 * v, 1.2, 420, 'bandpass', pan, 0.6, 0.2); }
        else if (e.k === 'swoop') { this.tone(0.2 * v, 0.7, 880, 1500, 'sine', pan, 0, 0.1); this.tone(0.16 * v, 0.5, 1500, 900, 'sine', pan, 0.55, 0.1); }
        else sing(this, 0.16 * v, CHORD[st][1] * 1.5, 1.1, pan);
      },
      spriver(v, pan, dl) { this.wet = 0.5; this.hiss(0.7 * v, 4, 1300, 'bandpass', pan, 0.7, dl); this.hiss(0.4 * v, 4, 420, 'lowpass', pan, 0, dl); this.tone(0.25 * v, 1.2, 300, 900, 'triangle', pan, dl, 0.2); },
      spdive(v, pan, dl) { this.wet = 0.4; this.hiss(0.8 * v, 1.1, 900, 'bandpass', pan, 0.8, dl); this.tone(0.25 * v, 1, 1300, 320, 'triangle', pan, dl, 0.15); },
      spgust(v, pan, dl) { this.wet = 0.3; this.hiss(1 * v, 0.7, 320, 'lowpass', pan, 0, dl); this.hiss(0.5 * v, 0.9, 1100, 'bandpass', pan, 0.6, dl + 0.05); },
      splock(v, pan, dl) { this.wet = 0.5; for (let i = 0; i < 5; i++) this.tone(0.14 * v, 0.07, 1500 + i * 130, 1550 + i * 130, 'sine', pan, dl + i * 0.09); },
      splance(v, pan, dl, e) { this.wet = 0.6; const k = e.n ? 0.6 : 1; this.tone(0.7 * k * v, 0.5, 1800, 160, 'sawtooth', pan, dl); this.hiss(0.8 * k * v, 0.4, 3600, 'bandpass', pan, 0.6, dl); this.tone(0.8 * k * v, 0.7, 90, 38, 'sine', pan, dl); bell(this, 0.12 * k * v, 1046, pan, dl); },
      spchoir(v, pan, dl, e) { this.wet = 0.8; sing(this, 0.2 * v, [523, 587, 659, 784, 880][e.n % 5], 0.7, pan, dl); },
      spstrike(v, pan, dl, e) {
        this.wet = 0.45;
        if (e.k === 'hand') { this.tone(1.1 * v, 1.6, 62, 24, 'sine', pan, dl); this.hiss(1 * v, 0.9, 900, 'lowpass', pan, 0, dl); this.hiss(0.6 * v, 1.6, 3000, 'bandpass', pan, 0.5, dl + 0.05); bell(this, 0.3 * v, 98, pan, dl); }
        else if (e.k === 'swords') { bell(this, 0.22 * v, 988 + Math.random() * 200, pan, dl); this.tone(0.6 * v, 0.3, 160, 50, 'sine', pan, dl); this.hiss(0.5 * v, 0.12, 5200, 'bandpass', pan, 1, dl); }
        else if (e.k === 'judge' || e.k === 'bond') { bell(this, 0.4 * v, 131, pan, dl); this.tone(1 * v, 1.4, 70, 26, 'sine', pan, dl); this.hiss(1 * v, 1.1, 1500, 'lowpass', pan, 0, dl); this.tone(0.4 * v, 0.6, 1400, 200, 'sawtooth', pan, dl); }
        else if (e.k === 'pillars') { this.tone(0.6 * v, 0.5, 110, 42, 'sine', pan, dl); this.hiss(0.6 * v, 0.4, 2400, 'bandpass', pan, 0.6, dl); bell(this, 0.1 * v, 700 + Math.random() * 300, pan, dl); }
        else { this.hiss(0.45 * v, 0.14, 4200, 'bandpass', pan, 1, dl); this.tone(0.35 * v, 0.2, 420, 90, 'triangle', pan, dl); bell(this, 0.08 * v, 1200 + Math.random() * 500, pan, dl); }
      },
      spmoteout(v, pan, dl) { this.wet = 0.6; bell(this, 0.1 * v, 1300 + Math.random() * 600, pan, dl); },
      spmote(v, pan, dl) { this.wet = 0.5; this.hiss(0.3 * v, 0.15, 5000, 'bandpass', pan, 1, dl); bell(this, 0.13 * v, 1760, pan, dl); },
      sphalo(v, pan, dl) { this.wet = 0.7; bell(this, 0.34 * v, 262, pan, dl); this.tone(0.7 * v, 0.9, 80, 34, 'sine', pan, dl); this.hiss(0.4 * v, 1.3, 800, 'bandpass', pan, 0.5, dl); },
      spsweep(v, pan, dl) { this.wet = 0.6; const T = 7.4 / (this.spPace || 1); this.tone(0.3 * v, T, 98, 110, 'sawtooth', pan, dl, 0.5); this.tone(0.3 * v, T, 147, 165, 'triangle', pan, dl, 0.5); this.hiss(0.3 * v, T, 1500, 'bandpass', pan, 0.8, dl); },
      sprapt(v, pan, dl) { this.wet = 0.8; this.tone(0.3 * v, 3, 220, 660, 'triangle', pan, dl, 0.6); this.hiss(0.35 * v, 3, 1900, 'bandpass', pan, 0.7, dl); },
      spnova(v) { this.wet = 1; this.tone(1 * v, 3, 60, 22, 'sine', 0); this.hiss(1 * v, 2.6, 5000, 'lowpass', 0); chord(this, 5, 0.6 * v, 4, 0, 0.05); },
      spgift(v, pan, dl) { this.wet = 0.8; [784, 988, 1175].forEach((f, i) => bell(this, 0.12 * v, f, pan, dl + i * 0.12)); },
      spheal(v, pan, dl) { this.wet = 0.5; [784, 988, 1175, 1568].forEach((f, i) => this.tone(0.16 * v, 0.35, f, f, 'sine', pan, dl + i * 0.06)); },
      spshatter(v, pan, dl) { this.wet = 0.6; [2093, 1760, 1480, 1175].forEach((f, i) => bell(this, 0.12 * v, f, pan, dl + i * 0.04)); this.hiss(0.5 * v, 0.4, 6000, 'highpass', pan, 0, dl); },
      spsnap(v, pan, dl) { this.wet = 0.4; this.tone(0.4 * v, 0.25, 1400, 300, 'triangle', pan, dl); this.hiss(0.4 * v, 0.1, 4200, 'bandpass', pan, 1, dl); },
      spswords(v, pan, dl) { this.wet = 0.5; this.hiss(0.7 * v, 0.6, 2600, 'bandpass', pan, 0.8, dl); this.tone(0.3 * v, 0.55, 500, 1700, 'triangle', pan, dl, 0.1); bell(this, 0.2 * v, 1318, pan, dl + 0.5); },
      sphurt(v, pan, dl, e) { this.wet = 0.4; if (e.heart) bell(this, 0.16 * v, 2093, pan, dl); this.tone(0.1 * v, 0.18, 1900 + Math.random() * 500, 1500, 'sine', pan, dl); },
      spsmite(v, pan, dl) { this.wet = 0.3; this.hiss(0.5 * v, 0.2, 2600, 'bandpass', pan, 0.7, dl); this.tone(0.4 * v, 0.3, 300, 80, 'triangle', pan, dl); },
      spscatter(v) { this.wet = 1; this.hiss(0.8 * v, 1.6, 6000, 'highpass', 0); [1568, 1318, 1046, 784, 659, 523, 392].forEach((f, i) => bell(this, 0.16 * v, f, (i % 2 ? 1 : -1) * 0.3, i * 0.07)); this.tone(0.8 * v, 1.6, 120, 36, 'sine', 0); },
      spback(v, pan, dl, e) { this.wet = 0.9; chord(this, e.stage, 0.24 * v, 2.4, 0); },
    };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !this.on || !game || !game.spirit) return;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null, st = game.spirit.stage; this.spStage = st; this.spPace = game.spirit.pace;
      let hurt = 0;
      for (const e of events) {
        const fn = LS[e.type];
        if (!fn || (e.type === 'sphurt' && hurt++ > 0)) continue;
        let v = quiet ? 0.2 : 1, pan = 0, dl = 0;
        this.mf = 0; this.wet = 0.3;
        if (ear && !(e.id === ear.id && (e.type === 'spsmite' || e.type === 'spheal'))) { const far = FAR.has(e.type), s = RH.spatial(e, ear, far ? RH.audioRange.huge : RH.audioRange.loud, null, false); v *= far ? Math.max(0.45, s.gain) : s.gain; pan = s.pan; dl = far ? 0 : s.delay; this.mf = far ? 0 : s.mf; }
        if (v > 0) fn.call(this, v, pan, dl, e);
      }
      // It is never quite silent while it is there: a slow breath of its chord.
      if (!quiet && st && game.time >= game.spirit.gone && !(this.spNext > this.ctx.currentTime)) { this.spNext = this.ctx.currentTime + 5.5; this.wet = 1; this.mf = 0; chord(this, st, 0.05 + 0.012 * st, 6, 0); }
    };
  }

  // ---- HUD ----
  if (RH.Hud) {
    const H = RH.Hud.prototype, consume = H.consume, update = H.update;
    // What to do about it, said once when it starts. Only where it is not plain to see.
    const TELL = { vapor: ['Cloud breath', 'Break its heart, or lose all you carry'], nova: ['Hide', 'Get something between you and the light'], sweep: ['Jump', 'Over the turning light'], hand: ['The hand', 'Run. When it stops, run on'], river: ['River of light', 'Get off its path'], halo: ['Jump', 'Over the ring'], veil: ['Find a door', 'The curtain has gaps'], mirror: ['Three of it', 'Shoot the false ones'], swords: ['Swords', 'Keep out of the middle'] };
    H.consume = function (game, names) {
      consume.call(this, game, names);
      const S = game.spirit;
      for (const e of game.events) for (const pane of this.panes) {
        const me = pane.id, held = S && S.grace[0] === me && game.time < S.grace[1];
        if (e.type === 'spstage') this.banner(pane, RH.SPIRIT_TITLE ? RH.SPIRIT_TITLE[e.stage] : 'The ' + R.NAMES[e.stage], e.stage === 1 ? 'A light over the clouds. You can shoot it' : 'It changes shape', 2.6);
        else if (e.type === 'spact' && !held) {
          const a = S && S.acts.find((q) => q.id === e.n), t = TELL[e.k];
          if (e.k === 'judge' && a && a.p.includes(me)) this.banner(pane, 'Judged', 'Run when the light stops', 2);
          else if (e.k === 'bond' && a && a.p[0] === me) this.banner(pane, 'Tied', 'Run out, or put a wall between', 2);
          else if (!t && R.OPEN[e.k] && e.k !== 'gust' && e.k !== 'judge' && e.k !== 'bond' && !pane.spHeart) { pane.spHeart = true; this.banner(pane, 'Its heart is open', 'Shoot it for double damage', 2); }
          else if (t && !(pane.spTold && pane.spTold[e.k] > (e.k === 'nova' || e.k === 'vapor' ? 99 : 1))) { (pane.spTold || (pane.spTold = {}))[e.k] = ((pane.spTold || {})[e.k] || 0) + 1; this.banner(pane, t[0], t[1], 2); }
        } else if (e.type === 'spscatter') this.banner(pane, e.id === me ? 'You broke it' : `${names[e.id] || ''} broke it`, e.id === me ? `Its halo is yours for ${R.GRACE}s` : 'Feathers fall. They heal', 2.4);
        else if (e.type === 'spheal' && e.id === me) { pane.toast = `+${R.HEAL} health`; pane.toastT = 1.2; pane.toastFor = pane.toast; pane.toastTier = 0; }
      }
    };
    H.update = function (game, view, dt) {
      update.call(this, game, view, dt);
      const V = view.spirit, S = game.spirit, on = V && V.g.visible && game.spiritOn && game.spiritOn();
      for (const pane of this.panes) {
        if (!pane.spEl) { if (!on) continue; const el = (pane.spEl = document.createElement('div')); el.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:4;opacity:0'; pane.node.appendChild(el); }
        const f = on ? V.flash : 0, me = game.players[pane.id], held = on && S && S.grace[0] === pane.id && game.time < S.grace[1] && me && me.alive, k = held ? 0.5 + 0.12 * Math.sin(game.time * 3) : 0, key = f > 0.02 ? 1 : held ? 2 : 0;
        if (pane.spKey !== key) { pane.spKey = key; pane.spEl.style.background = key === 1 ? 'radial-gradient(circle at 50% 35%, rgba(255,252,235,.98), rgba(255,221,130,.85) 60%, rgba(255,190,70,.7))' : 'radial-gradient(ellipse at 50% 50%, transparent 62%, rgba(255,205,96,.55))'; }
        const o = key === 1 ? Math.min(0.92, f * f * 1.1) : k; if (pane.spO !== o) { pane.spO = o; pane.spEl.style.opacity = o.toFixed(3); }
      }
    };
  }
})(globalThis.RH = globalThis.RH || {});
