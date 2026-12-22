// How a burning oil drum looks (src/drums.js decides which burn and when they go): the lid torn open from inside, paint
// scorched off round the top, an oily flame standing out of the hole with embers and black smoke, its light on the ground.
// Somebody close by makes it lean up and roar; each time the dice are thrown it spits.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // Bare burnt steel round the hole: straw, violet and blue where it ran hot, soot over all of it.
  function paintLid() {
    const c = canvas(256, 256), g = c.getContext('2d'), r = RH.rng(5);
    g.fillStyle = '#17120f'; g.beginPath(); g.arc(128, 128, 127, 0, TAU); g.fill();
    for (const [q, col] of [[118, 'rgba(92,48,30,.5)'], [100, 'rgba(70,66,86,.55)'], [88, 'rgba(120,84,44,.5)'], [78, 'rgba(30,24,22,.9)']]) { g.fillStyle = col; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, k = q + (r() - 0.5) * 12; g.lineTo(128 + Math.cos(a) * k, 128 + Math.sin(a) * k); } g.fill(); }
    for (let i = 0; i < 900; i++) { const a = r() * TAU, k = 60 + r() * 66; g.fillStyle = r() < 0.6 ? `rgba(8,6,5,${r() * 0.6})` : `rgba(150,110,80,${r() * 0.18})`; g.fillRect(128 + Math.cos(a) * k, 128 + Math.sin(a) * k, 1 + r() * 4, 1 + r() * 2); }
    // Down the hole: embers.
    const e = g.createRadialGradient(128, 128, 0, 128, 128, 66);
    e.addColorStop(0, '#ffd27a'); e.addColorStop(0.45, '#ff7a1e'); e.addColorStop(0.85, '#9c2206'); e.addColorStop(1, '#1c0804');
    g.fillStyle = e; g.beginPath(); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, k = 56 + (i % 2 ? 9 : -4) + r() * 5; g.lineTo(128 + Math.cos(a) * k, 128 + Math.sin(a) * k); } g.fill();
    return c;
  }
  // Soot licking down the side from the rim, longest where the wind pushed it.
  function paintSoot() {
    const c = canvas(512, 128), g = c.getContext('2d'), r = RH.rng(9);
    for (let x = 0; x < 512; x++) {
      const w = (x / 512) * TAU, l = 44 + 26 * Math.sin(w + 1) + 13 * Math.sin(w * 3 + 2) + 7 * Math.sin(w * 7) + r() * 12;
      const f = g.createLinearGradient(0, 0, 0, l);
      f.addColorStop(0, 'rgba(12,9,8,.96)'); f.addColorStop(0.5, 'rgba(20,14,11,.72)'); f.addColorStop(1, 'rgba(34,20,14,0)');
      g.fillStyle = f; g.fillRect(x, 0, 1, l);
    }
    for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,62,34' : '10,8,7'},${r() * 0.55})`; g.beginPath(); g.ellipse(r() * 512, r() * r() * 90, 1 + r() * 7, 1 + r() * 3, 0, 0, TAU); g.fill(); }
    return c;
  }
  // The lid peeled up round the hole, in tongues of plate no two the same.
  function petals(THREE) {
    const P = [], N = 9, r = RH.rng(31), a3 = (a, q, y) => [Math.cos(a) * q, y, Math.sin(a) * q];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, w = TAU / N * 0.47, up = 0.075 + r() * 0.13, out = 0.5 + r() * 0.24, tw = (r() - 0.5) * 0.35;
      const A = a3(a - w, 0.52, 0.0), B = a3(a + w, 0.52, 0.0), C = a3(a - w * 0.62, 0.5 + (out - 0.5) * 0.5, up * 0.62), D = a3(a + w * 0.62, 0.5 + (out - 0.5) * 0.5, up * 0.7), T = a3(a + tw * 0.6, out, up);
      for (const t of [[A, C, B], [B, C, D], [C, T, D]]) for (const p of t) P.push(...p);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    return g;
  }

  const FLAME = `
    varying vec2 vP; varying float vSeed; varying float vK; uniform float uT;
    float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ return n2(p) * 0.54 + n2(p * 2.07 + 3.1) * 0.29 + n2(p * 4.3 + 8.7) * 0.17; }
    void main(){
      float y = vP.y, x = vP.x, t = uT * (1.0 + 0.25 * vK) + vSeed * 17.0;
      // The whole column wanders, the more the higher up; whirls ride up along its edges.
      x += (n2(vec2(t * 1.3, y * 1.1 + vSeed)) - 0.5) * 0.75 * y;
      x += (fbm(vec2(x * 1.7 + vSeed * 5.0, y * 2.1 - t * 2.3)) - 0.5) * (0.18 + 0.75 * y);
      float w = 0.4 * pow(max(0.0, 1.0 - y), 0.62) * (0.72 + 0.5 * smoothstep(0.0, 0.22, y));
      float n = fbm(vec2(x * 3.4 + vSeed * 9.0, y * 2.7 - t * 3.1));
      float f = 1.0 - abs(x) / max(w, 0.02);
      f += (n - 0.52) * (0.7 + 2.6 * y);
      float body = smoothstep(0.02, 0.3, f) * smoothstep(0.0, 0.16, y - x * x * 0.25) * smoothstep(1.0, 0.82, y);
      float hot = clamp(f * (1.12 - 0.85 * y), 0.0, 1.0);
      vec3 c = mix(vec3(0.5, 0.045, 0.008), vec3(1.3, 0.27, 0.022), smoothstep(0.05, 0.42, hot));
      c = mix(c, vec3(1.75, 0.66, 0.09), smoothstep(0.38, 0.74, hot));
      c = mix(c, vec3(2.0, 1.25, 0.42), smoothstep(0.76, 1.0, hot));
      // Right over the hole the oil is still vapour: thin, bluish and see-through.
      float root = 1.0 - smoothstep(0.0, 0.13, y);
      c = mix(c, vec3(0.5, 0.42, 0.7), root * 0.55 * (1.0 - hot * 0.6));
      float a = body * (1.0 - 0.45 * root);
      if (a < 0.004) discard;
      gl_FragColor = vec4(c * a, a * (0.42 + 0.3 * (1.0 - hot)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  class DrumFire {
    constructor(THREE, scene, kit, arena, world, fx) {
      this.THREE = THREE; this.fx = fx; this.world = world; this.time = 0; this.lightT = 0;
      this.home = arena.barrels.map((o) => 'b' + Math.round(o.x) + ',' + Math.round(o.y));
      const n = arena.barrels.length;
      this.list = arena.barrels.map((o, i) => ({ k: 0, flare: 0, close: 0, smoke: Math.random(), ember: Math.random(), seed: (i * 0.37 + 0.13) % 1, on: false }));
      if (!n) return;
      const inst = (geo, mat, order) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (order) m.renderOrder = order; scene.add(m); return m; };
      const lid = new THREE.CircleGeometry(0.95, 26); lid.rotateX(-Math.PI / 2);
      this.lid = inst(lid, new THREE.MeshBasicMaterial({ map: kit.texture(paintLid()), color: 0xb8b0a8, transparent: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      this.petals = inst(petals(THREE), new THREE.MeshStandardMaterial({ color: 0x3a2c26, roughness: 0.62, metalness: 0.7, side: THREE.DoubleSide, emissive: 0x7a2204, emissiveIntensity: 0.5 }));
      this.petals.castShadow = false;
      this.soot = inst(new THREE.CylinderGeometry(0.992, 0.992, 0.5, 30, 1, true), new THREE.MeshStandardMaterial({ map: kit.texture(paintSoot()), roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      // Light on the ground round it.
      const pool = new THREE.PlaneGeometry(1, 1); pool.rotateX(-Math.PI / 2);
      this.pool = inst(pool, new THREE.MeshBasicMaterial({ map: fx.soft, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 2);
      this.pool.setColorAt(0, new THREE.Color(0, 0, 0));
      // The flame: one upright card a drum, always turned to the eye. aAt: foot; aFire: width, height, seed, how wild.
      const card = new THREE.InstancedBufferGeometry();
      card.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
      card.setIndex([0, 1, 2, 0, 2, 3]);
      this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.fire = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      this.at.setUsage(THREE.DynamicDrawUsage); this.fire.setUsage(THREE.DynamicDrawUsage);
      card.setAttribute('aAt', this.at); card.setAttribute('aFire', this.fire);
      card.instanceCount = n;
      this.uT = { value: 0 };
      this.flame = new THREE.Mesh(card, new THREE.ShaderMaterial({
        uniforms: { uT: this.uT },
        vertexShader: `attribute vec3 aAt; attribute vec4 aFire; varying vec2 vP; varying float vSeed; varying float vK;
          void main(){
            vP = vec2(position.x, position.y); vSeed = aFire.z; vK = aFire.w;
            vec3 to = cameraPosition - aAt; vec3 s = normalize(vec3(to.z, 0.0, -to.x) + vec3(1e-5, 0.0, 0.0));
            // Seen from above it leans away from the eye, so it never shrinks to a line.
            vec3 up = normalize(vec3(0.0, 1.0, 0.0) - normalize(to) * 0.55 * max(0.0, normalize(to).y));
            vec3 w = aAt + s * position.x * aFire.x + up * position.y * aFire.y;
            gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
          }`,
        fragmentShader: FLAME, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      }));
      this.flame.frustumCulled = false; this.flame.renderOrder = 6;
      scene.add(this.flame);
      this.m = new THREE.Matrix4(); this.m2 = new THREE.Matrix4(); this.none = new THREE.Matrix4().makeScale(0, 0, 0); this.v = new THREE.Vector3(); this.c = new THREE.Color(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3();
    }

    event(game, ev) {
      const M = RH.M, i = game.barrels.findIndex((o) => Math.abs(o.x - ev.x) < 30 && Math.abs(o.y - ev.y) < 30);
      const d = this.list[i], X = ev.x * M, Y = ev.z * M, Z = ev.y * M, fx = this.fx;
      if (!d) return;
      if (ev.type === 'drumlick') {
        d.flare = 1;
        for (let k = 0; k < 9; k++) fx.sparks.add(X, Y, Z, rnd(-1.1, 1.1), rnd(1.6, 3.6), rnd(-1.1, 1.1), { color: 0xff9a40, life: rnd(0.4, 0.9), len: 0.03, gravity: 4 });
        fx.light(X, Y + 0.5, Z, 0xff8a38, 34, 0.35);
      } else if (ev.type === 'drumgo') {
        d.flare = 2.6;
        for (let k = 0; k < 22; k++) fx.glows.add(X + rnd(-0.12, 0.12), Y, Z + rnd(-0.12, 0.12), rnd(-0.5, 0.5), rnd(4, 9), rnd(-0.5, 0.5), { color: k % 2 ? 0xffb050 : 0xff6a20, size: rnd(0.25, 0.55), end: 0.06, life: rnd(0.2, 0.4), drag: 2 });
        for (let k = 0; k < 18; k++) fx.sparks.add(X, Y, Z, rnd(-2, 2), rnd(3, 7), rnd(-2, 2), { color: 0xffc060, life: rnd(0.4, 0.8), len: 0.035, gravity: 6 });
        fx.light(X, Y + 0.7, Z, 0xffa040, 90, 0.4);
      } else if (ev.type === 'drumout') {
        for (let k = 0; k < 12; k++) fx.smoke.add(X + rnd(-0.2, 0.2), Y, Z + rnd(-0.2, 0.2), rnd(-0.4, 0.4), rnd(0.8, 1.8), rnd(-0.4, 0.4), { color: 0xd8dcdc, size: 0.2, end: 1.1, life: rnd(0.9, 1.6), alpha: 0.4, drag: 1.5, gravity: -0.3, soft: true });
      }
    }

    update(game, dt) {
      if (!this.list.length) return;
      this.time += dt; this.uT.value = this.time;
      for (const ev of game.events) if (ev.type === 'drumlick' || ev.type === 'drumgo' || ev.type === 'drumout') this.event(game, ev);
      const M = RH.M, t = this.time, { m, m2, v, fx } = this;
      let near = null, nd = 700;
      game.barrels.forEach((o, i) => {
        const d = this.list[i], on = !!o.lit && !o.dead;
        // It grows up out of a new drum, and dies with an old one at once.
        d.k = on ? Math.min(1, d.k + dt * 1.6) : 0;
        if (!on) {
          if (d.on || !this.was) { for (const s of [this.lid, this.petals, this.soot, this.pool]) { s.setMatrixAt(i, this.none); s.instanceMatrix.needsUpdate = true; } this.fire.setXYZW(i, 0, 0, 0, 0); this.fire.needsUpdate = true; }
          d.on = false; d.flare = 0;
          return;
        }
        d.on = true;
        let close = 0;
        for (const p of game.players) {
          if (!p.alive) continue;
          const q = RH.hypot(p.x - o.x, p.y - o.y);
          if (q < nd) { nd = q; near = o; }
          if (q < RH.DRUM.reach && Math.abs(p.z) < 100 && !(game.shielded && game.shielded(p))) close = 1;
        }
        d.close += (close - d.close) * Math.min(1, dt * 5);
        d.flare = Math.max(0, d.flare - dt * 2.4);
        const R = o.r * M, H = o.height * M;
        // Where the drum itself is drawn, so that one that waddles (src/haunt.js) takes its fire along.
        const prop = this.world.props && this.world.props.get && this.world.props.get(this.home[i]);
        if (prop && prop.isGroup && prop.parent) { prop.updateMatrixWorld(); m.copy(prop.matrixWorld); } else m.makeTranslation(o.x * M, 0, o.y * M);
        const put = (s, y, k) => { m2.makeScale(k * R, k === 1 ? R : H, k * R); m2.setPosition(0, y, 0); s.setMatrixAt(i, m2.premultiply(m)); s.instanceMatrix.needsUpdate = true; };
        put(this.lid, H * 0.978, 1); put(this.petals, H * 0.979, 1);
        m2.makeScale(R, H, R); m2.setPosition(0, H * 0.75, 0); this.soot.setMatrixAt(i, m2.premultiply(m)); this.soot.instanceMatrix.needsUpdate = true;
        const wild = d.close * 0.45 + d.flare, fl = 0.9 + 0.1 * Math.sin(t * 11 + i * 3) * Math.sin(t * 6.3 + i);
        v.set(0, H * 0.965, 0).applyMatrix4(m);
        this.at.setXYZ(i, v.x, v.y, v.z);
        this.fire.setXYZW(i, 0.62 * d.k * (1 + wild * 0.22), 1.18 * d.k * fl * (1 + wild * 0.42), d.seed, wild);
        const gl = d.k * fl * (0.15 + wild * 0.1), sz = 4.6 * (1 + wild * 0.2);
        m2.makeScale(sz, 1, sz); m2.setPosition(o.x * M, 0.025, o.y * M); this.pool.setMatrixAt(i, m2); this.pool.setColorAt(i, this.c.setRGB(gl, gl * 0.4, gl * 0.11));
        this.pool.instanceMatrix.needsUpdate = this.pool.instanceColor.needsUpdate = this.at.needsUpdate = this.fire.needsUpdate = true;
        d.smoke -= dt * (3 + wild * 3);
        if (d.smoke < 0) { d.smoke = rnd(0.7, 1.3); fx.smoke.add(v.x + rnd(-0.1, 0.1), v.y + 0.75 + wild * 0.3, v.z + rnd(-0.1, 0.1), rnd(-0.15, 0.25), rnd(0.9, 1.4), rnd(-0.15, 0.15), { color: 0x14110f, size: 0.22, end: rnd(1.0, 1.5), life: rnd(1.6, 2.6), alpha: 0.42, drag: 0.7, gravity: -0.25, soft: true }); }
        d.ember -= dt * (2.2 + wild * 9);
        if (d.ember < 0) { d.ember = rnd(0.5, 1.5); fx.sparks.add(v.x + rnd(-0.12, 0.12), v.y + 0.2, v.z + rnd(-0.12, 0.12), rnd(-0.45, 0.45), rnd(0.9, 2.1), rnd(-0.45, 0.45), { color: 0xff8a30, life: rnd(0.6, 1.4), len: 0.018, gravity: -0.4 }); }
      });
      this.was = true;
      // The nearest one lights what is round it.
      this.lightT -= dt;
      if (near && this.lightT <= 0) { this.lightT = 0.09; const y = (near.height + 22) * M; fx.light(near.x * M + rnd(-0.05, 0.05), y, near.y * M + rnd(-0.05, 0.05), 0xff7e30, rnd(6, 9), 0.24); }
    }
  }

  RH.DrumFire = DrumFire;
})(globalThis.RH = globalThis.RH || {});
