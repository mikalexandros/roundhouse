// Paper in the air: confetti flakes, foil and curled streamers, for the unicorn tank (src/vehview.js). Each piece is thrown
// once; the graphics card works out the rest of its flight (the throw dying in the air, the flutter down, lying on the ground).
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const HUES = [0xe23f55, 0xf5853a, 0xf7cb45, 0x52b665, 0x3b9be0, 0x5a58cf, 0xae55cf, 0xff8fb4, 0xfff4e6];

  const VERT = `
    attribute vec3 aFrom; attribute vec3 aVel; attribute vec4 aLife; attribute vec4 aLook; attribute vec3 aCol;
    uniform float uT; uniform vec3 uSun; varying vec3 vC; varying float vA;
    // aLife: born, how long, drag, ground. aLook: size, seed, fall speed, foil.
    mat3 turn(vec3 k, float a){ float c = cos(a), s = sin(a), o = 1.0 - c; return mat3(c + k.x*k.x*o, k.x*k.y*o + k.z*s, k.x*k.z*o - k.y*s, k.x*k.y*o - k.z*s, c + k.y*k.y*o, k.y*k.z*o + k.x*s, k.x*k.z*o + k.y*s, k.y*k.z*o - k.x*s, c + k.z*k.z*o); }
    void main(){
      float t = uT - aLife.x, k = t / aLife.y;
      if (t < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vec3(0.0); vA = 0.0; return; }
      float d = aLife.z, e = (1.0 - exp(-d * t)) / d, s = aLook.y;
      vec3 p = aFrom + aVel * e;
      p.y -= aLook.z * (t - e);
      float air = smoothstep(0.25, 1.2, t);
      p.x += sin(t * 2.7 + s * 40.0) * 0.22 * air; p.z += cos(t * 2.3 + s * 71.0) * 0.22 * air;
      float g = aLife.w + 0.02 + s * 0.02, down = step(p.y, g);
      vec3 ax = normalize(vec3(sin(s * 91.0), 0.35, cos(s * 57.0)));
      mat3 R = turn(ax, t * (5.0 + s * 9.0) * (1.0 - 0.6 * air) + s * 6.28);
      if (down > 0.5) { p.y = g; R = turn(vec3(0.0, 1.0, 0.0), s * 6.28) * turn(vec3(1.0, 0.0, 0.0), -1.5708 + (s - 0.5) * 0.5); }
      vec3 n = R * vec3(0.0, 0.0, 1.0), at = p + R * position * aLook.x * (1.0 - smoothstep(0.86, 1.0, k));
      vec3 V = normalize(cameraPosition - at);
      if (dot(n, V) < 0.0) n = -n;
      float lit = 0.5 + 0.62 * max(0.0, dot(n, uSun));
      // Foil throws the sun back for a moment as it turns over.
      float sp = pow(max(0.0, dot(reflect(-uSun, n), V)), 24.0) * aLook.w;
      vC = aCol * lit + vec3(1.0, 0.95, 0.85) * sp * 2.4; vA = 1.0;
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
    }`;
  const FRAG = `varying vec3 vC; varying float vA; void main(){ if (vA < 0.5) discard; gl_FragColor = vec4(vC, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

  class Confetti {
    constructor(THREE, scene, sunDir) {
      this.uT = { value: 0 };
      const sun = { value: sunDir ? sunDir.clone().normalize() : new THREE.Vector3(-0.5, 0.7, 0.4).normalize() };
      this.cols = HUES.map((h) => new THREE.Color(h));
      const pool = (pos, idx, n) => {
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = n;
        const a = {};
        for (const [name, size] of [['aFrom', 3], ['aVel', 3], ['aLife', 4], ['aLook', 4], ['aCol', 3]]) { a[name] = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a[name].setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a[name]); }
        for (let i = 0; i < n; i++) a.aLife.setXYZW(i, -99, 1, 1, 0);
        const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT: this.uT, uSun: sun }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
        m.frustumCulled = false; scene.add(m);
        return { a, n, next: 0, dirty: false };
      };
      // A flake is cut a little askew; a streamer is a strip wound round nothing.
      this.flakes = pool([-0.5, -0.34, 0, 0.5, -0.3, 0.05, 0.46, 0.34, 0, -0.52, 0.31, 0.05], [0, 1, 2, 0, 2, 3], 3600);
      const P = [], I = [], S = 26;
      for (let i = 0; i <= S; i++) { const k = i / S, w = k * TAU * 3.2, q = 0.16 + 0.1 * k; for (const y of [-0.035, 0.035]) P.push(Math.cos(w) * q, k * 1.5 - 0.75 + y, Math.sin(w) * q); if (i < S) { const o = i * 2; I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
      this.curls = pool(P, I, 160);
    }
    add(pool, x, y, z, vx, vy, vz, o) {
      const i = pool.next, a = pool.a, c = this.cols[o.hue === undefined ? Math.floor(Math.random() * HUES.length) : o.hue % HUES.length];
      pool.next = (i + 1) % pool.n; pool.dirty = true;
      a.aFrom.setXYZ(i, x, y, z); a.aVel.setXYZ(i, vx, vy, vz);
      a.aLife.setXYZW(i, this.uT.value, o.life || rnd(4, 7), o.drag || rnd(1.6, 3), o.floor || 0);
      a.aLook.setXYZW(i, o.size || rnd(0.07, 0.13), Math.random(), o.fall || rnd(0.7, 1.5), Math.random() < 0.35 ? 1 : 0);
      a.aCol.setXYZ(i, c.r, c.g, c.b);
    }
    // Thrown out of a barrel along (dx, dy, dz).
    pop(x, y, z, dx, dy, dz, n, speed) {
      for (let i = 0; i < n; i++) { const k = speed * Math.pow(Math.random(), 0.6), w = speed * 0.2; this.add(this.flakes, x, y, z, dx * k + rnd(-w, w), dy * k + rnd(-w * 0.6, w), dz * k + rnd(-w, w), {}); }
      for (let i = 0; i < n / 26; i++) { const k = speed * rnd(0.4, 0.9), w = speed * 0.14; this.add(this.curls, x, y, z, dx * k + rnd(-w, w), dy * k + rnd(0, w), dz * k + rnd(-w, w), { size: rnd(0.7, 1.2), fall: rnd(1, 1.6) }); }
    }
    // Everywhere at once, mostly up.
    burst(x, y, z, n, speed) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, u = rnd(0.05, 1), q = Math.sqrt(1 - u * u), k = speed * rnd(0.35, 1.1);
        this.add(this.flakes, x, y, z, Math.cos(a) * q * k, u * k * 1.15, Math.sin(a) * q * k, { size: rnd(0.08, 0.17), life: rnd(5, 9) });
      }
      for (let i = 0; i < n / 18; i++) { const a = Math.random() * TAU, k = speed * rnd(0.4, 0.8); this.add(this.curls, x, y, z, Math.cos(a) * k * 0.7, k, Math.sin(a) * k * 0.7, { size: rnd(0.8, 1.5), fall: rnd(1, 1.7), life: rnd(5, 8) }); }
    }
    update(dt) {
      this.uT.value += dt;
      for (const p of [this.flakes, this.curls]) if (p.dirty) { p.dirty = false; for (const k in p.a) p.a[k].needsUpdate = true; }
    }
    clear() { for (const p of [this.flakes, this.curls]) { for (let i = 0; i < p.n; i++) p.a.aLife.setX(i, -99); p.dirty = true; } }
  }

  RH.Confetti = Confetti;
  RH.CONFETTI_HUES = HUES;
})(globalThis.RH = globalThis.RH || {});
