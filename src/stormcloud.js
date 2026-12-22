// The lightning cloud's look: a fat cartoon thunderhead that breathes and rolls, lit from inside when it crackles, with
// bolts jumping about under its belly. The same cloud and the same bolts serve the pickup on its pad and, much larger, the
// strike out in the world (src/stormview.js).
(function (RH) {
  'use strict';
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---- the cloud ----
  // Puffs: x, y, z, radius, in a cloud about 1.6 wide. Fat ones in the middle, small ones round the rim and on top.
  const PUFFS = [
    [0, 0.1, 0, 0.42], [-0.36, 0.02, 0.04, 0.33], [0.38, 0.03, -0.02, 0.34], [-0.13, 0.33, -0.02, 0.29], [0.2, 0.3, 0.05, 0.27],
    [-0.62, -0.05, -0.02, 0.21], [0.66, -0.06, 0.02, 0.2], [0.04, 0.0, 0.3, 0.3], [-0.3, 0.0, 0.26, 0.23], [0.34, -0.02, 0.26, 0.24],
    [0.02, 0.02, -0.3, 0.29], [-0.32, 0.0, -0.24, 0.24], [0.32, 0.02, -0.26, 0.23], [0.02, 0.5, 0.0, 0.18], [-0.46, 0.2, 0.02, 0.18], [0.5, 0.2, 0.0, 0.17],
  ];
  let geoOf = null;
  function cloudGeo(THREE) {
    if (geoOf) return geoOf;
    const ball = new THREE.IcosahedronGeometry(1, 4), n = ball.attributes.position.count, all = n * PUFFS.length;
    const pos = new Float32Array(all * 3), mid = new Float32Array(all * 4);
    PUFFS.forEach((p, k) => {
      for (let i = 0; i < n; i++) {
        const o = k * n + i;
        pos[o * 3] = ball.attributes.position.getX(i); pos[o * 3 + 1] = ball.attributes.position.getY(i); pos[o * 3 + 2] = ball.attributes.position.getZ(i);
        mid[o * 4] = p[0]; mid[o * 4 + 1] = p[1]; mid[o * 4 + 2] = p[2]; mid[o * 4 + 3] = p[3];
      }
    });
    const g = (geoOf = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('puff', new THREE.BufferAttribute(mid, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.1, 0), 1.1);
    return g;
  }
  const VERT = `
attribute vec4 puff;
uniform float time, grow;
varying vec3 vN, vP, vV;
float wave(vec3 p) { return sin(p.x * 5.1 + time * 0.9) * sin(p.y * 4.3 - time * 0.7) * sin(p.z * 4.7 + time * 0.6); }
void main() {
  // Every puff breathes at a pace of its own and wanders a little; lumps roll over its skin.
  float ph = puff.x * 7.0 + puff.z * 11.0 + puff.y * 5.0;
  float r = puff.w * (1.0 + 0.075 * sin(time * 1.6 + ph)) * grow;
  vec3 c = puff.xyz * mix(0.35, 1.0, grow) + 0.022 * vec3(sin(time * 0.9 + ph), sin(time * 1.2 + ph * 1.7), cos(time * 0.8 + ph));
  vec3 q = c + position * r;
  q += position * r * 0.17 * wave(q * 1.7);
  // A flat belly.
  float low = -0.17;
  if (q.y < low) q.y = low + (q.y - low) * 0.3;
  vec3 whole = normalize(vec3(q.x * 0.8, q.y * 1.9 - 0.1, q.z * 1.2));
  vN = normalize(normalMatrix * normalize(position * 0.72 + whole * 0.5));
  vP = q;
  vec4 mv = modelViewMatrix * vec4(q, 1.0);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
  const FRAG = `
uniform float flash, dark, alpha;
uniform vec3 spark, up;
varying vec3 vN, vP, vV;
void main() {
  vec3 n = normalize(vN), v = normalize(vV);
  float top = 0.5 + 0.5 * dot(n, up), h = clamp((vP.y + 0.2) / 0.85, 0.0, 1.0);
  // Three soft steps, like painted cels: night-blue belly, violet flank, cream-lilac crown.
  float k = top * 0.46 + h * 0.62 - 0.05 - dark * 0.3;
  vec3 belly = vec3(0.035, 0.026, 0.12), flank = vec3(0.20, 0.13, 0.46), crown = vec3(0.86, 0.80, 1.0);
  // The one that comes for somebody is a real thunderhead: slate where this one is cream.
  crown = mix(crown, vec3(0.36, 0.32, 0.56), dark);
  vec3 col = mix(belly, flank, smoothstep(0.16, 0.42, k));
  col = mix(col, crown, smoothstep(0.46, 0.94, k));
  float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.6);
  col += rim * vec3(0.26, 0.17, 0.60) * (0.25 + 0.6 * top);
  // Lightning inside: brightest round the spot where it jumps.
  float d = length((vP - spark) * vec3(1.0, 1.3, 1.0));
  col += flash * (exp(-d * d * 7.0) * vec3(1.9, 1.6, 2.5) + exp(-d * d * 1.6) * vec3(0.32, 0.22, 0.62));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
  function cloud(THREE) {
    const material = new THREE.ShaderMaterial({
      uniforms: { time: { value: rnd(0, 50) }, grow: { value: 1 }, flash: { value: 0 }, dark: { value: 0 }, alpha: { value: 1 }, spark: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3(0, 1, 0) } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true,
    });
    const mesh = new THREE.Mesh(cloudGeo(THREE), material), V = new THREE.Vector3();
    // Light comes from above the cloud, wherever the eye is.
    mesh.onBeforeRender = (r, s, cam) => { material.uniforms.up.value.copy(V.set(0, 1, 0).transformDirection(mesh.matrixWorld).transformDirection(cam.matrixWorldInverse)); };
    return mesh;
  }

  // ---- bolts ----
  // One jagged main line and a few branches, as thin four-sided tubes: a white-hot core in a violet glow. The shape is
  // thrown anew every few hundredths of a second, which is what makes it live.
  const MAIN = 17, SIDE = 7, ARMS = 5, POINTS = MAIN + SIDE * ARMS;
  const TUBE_V = `
attribute vec4 side; uniform float radius;
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + side.xyz * side.w * radius, 1.0); }`;
  const TUBE_F = `
uniform vec3 color; uniform float alpha;
void main() { gl_FragColor = vec4(color * alpha, 1.0); }`;
  class Bolt {
    constructor(THREE, radius) {
      const g = (this.geo = new THREE.BufferGeometry());
      this.pos = new Float32Array(POINTS * 12); this.side = new Float32Array(POINTS * 16);
      this.a = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.b = new THREE.BufferAttribute(this.side, 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', this.a); g.setAttribute('side', this.b);
      const idx = [], strip = (at, n) => { for (let i = 0; i < n - 1; i++) for (let s = 0; s < 4; s++) { const p = (at + i) * 4 + s, q = (at + i) * 4 + (s + 1) % 4; idx.push(p, q, p + 4, q, q + 4, p + 4); } };
      strip(0, MAIN); for (let i = 0; i < ARMS; i++) strip(MAIN + i * SIDE, SIDE);
      g.setIndex(idx);
      this.group = new THREE.Group();
      this.mats = [[1, 0xffffff], [3.4, 0x9a5cff], [8, 0x4a22c8]].map(([k, c], i) => {
        const m = new THREE.ShaderMaterial({ uniforms: { radius: { value: radius * k }, color: { value: new THREE.Color(c) }, alpha: { value: 1 } }, vertexShader: TUBE_V, fragmentShader: TUBE_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
        m.userData.k = [1.6, 0.5, 0.16][i];
        const mesh = new THREE.Mesh(g, m);
        mesh.frustumCulled = false; mesh.renderOrder = 8;
        this.group.add(mesh);
        return m;
      });
      this.pts = new Float32Array(MAIN * 3);
    }
    power(a) { this.group.visible = a > 0.02; for (const m of this.mats) m.uniforms.alpha.value = a * m.userData.k; }
    put(i, x, y, z, w) {
      const S = this.side, P = this.pos;
      for (let s = 0; s < 4; s++) {
        const o = i * 4 + s, a = (s / 4) * TAU + 0.6;
        P[o * 3] = x; P[o * 3 + 1] = y; P[o * 3 + 2] = z;
        S[o * 4] = Math.cos(a); S[o * 4 + 1] = Math.sin(a) * 0.25; S[o * 4 + 2] = Math.sin(a); S[o * 4 + 3] = w;
      }
    }
    // A jagged line from a to b (x, y, z each) thrown afresh; jag: how far it strays, as a share of its length.
    build(ax, ay, az, bx, by, bz, jag, arms) {
      const p = this.pts, len = Math.hypot(bx - ax, by - ay, bz - az), last = (MAIN - 1) * 3;
      p[0] = ax; p[1] = ay; p[2] = az; p[last] = bx; p[last + 1] = by; p[last + 2] = bz;
      for (let step = MAIN - 1, d = len * jag; step > 1; step /= 2, d *= 0.56) {
        const h = step / 2;
        for (let i = h; i < MAIN; i += step) for (let c = 0; c < 3; c++) p[i * 3 + c] = (p[(i - h) * 3 + c] + p[(i + h) * 3 + c]) / 2 + rnd(-d, d) * (c === 1 ? 0.35 : 1);
      }
      for (let i = 0; i < MAIN; i++) this.put(i, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 1 - 0.45 * (i / (MAIN - 1)));
      for (let k = 0; k < ARMS; k++) {
        const at = MAIN + k * SIDE, from = 2 + Math.floor(Math.random() * (MAIN - 6)), on = k < (arms === undefined ? ARMS : arms);
        let x = p[from * 3], y = p[from * 3 + 1], z = p[from * 3 + 2];
        const L = len * rnd(0.1, 0.3) / SIDE, a = Math.random() * TAU, dy = (by - ay) / (len || 1);
        for (let i = 0; i < SIDE; i++) {
          this.put(at + i, x, y, z, on ? 0.6 * (1 - i / (SIDE - 1)) : 0);
          x += (Math.cos(a) * 0.7 + rnd(-0.6, 0.6)) * L; y += (dy * 0.8 + rnd(-0.3, 0.3)) * L; z += (Math.sin(a) * 0.7 + rnd(-0.6, 0.6)) * L;
        }
      }
      this.a.needsUpdate = this.b.needsUpdate = true;
    }
  }

  // ---- crackling under a cloud: n bolts that jump about under its belly ----
  // drop: how far down they reach; each flickers for a moment, dies and starts again somewhere else.
  class Crackle {
    constructor(THREE, mesh, n, drop, radius) {
      this.mesh = mesh; this.drop = drop; this.rate = 1;
      this.bolts = [];
      for (let i = 0; i < n; i++) { const b = new Bolt(THREE, radius); b.power(0); b.wait = rnd(0, 0.5) + i * 0.25; b.t = 0; b.life = 0; mesh.parent.add(b.group); this.bolts.push(b); }
      this.spots = [];
    }
    step(dt) {
      const u = this.mesh.material.uniforms, s = this.mesh.scale.x, o = this.mesh.position;
      u.time.value += dt;
      u.flash.value *= Math.exp(-dt * 9);
      for (const b of this.bolts) {
        if (b.life <= 0) {
          b.wait -= dt * this.rate;
          if (b.wait > 0) continue;
          b.life = rnd(0.16, 0.42); b.t = 0; b.next = 0;
          const a = Math.random() * TAU, r = Math.sqrt(Math.random());
          b.x = Math.cos(a) * r * 0.5; b.z = Math.sin(a) * r * 0.26; b.tx = b.x * 0.8 + rnd(-0.2, 0.2); b.tz = b.z + rnd(-0.14, 0.14); b.vx = rnd(-0.9, 0.9); b.vz = rnd(-0.5, 0.5);
          u.spark.value.set(b.x, -0.05, b.z);
        }
        b.t += dt; b.next -= dt;
        // The foot of it wanders over the ground while it lasts.
        b.tx += b.vx * dt; b.tz += b.vz * dt;
        if (b.next <= 0) {
          b.next = rnd(0.03, 0.065);
          b.build(o.x + b.x * s, o.y - 0.14 * s, o.z + b.z * s, o.x + b.tx * s, o.y - this.drop * rnd(0.86, 1), o.z + b.tz * s, 0.13, 3);
          b.lit = rnd(0.55, 1);
          u.flash.value = Math.max(u.flash.value, b.lit);
        }
        const k = b.t / b.life;
        b.power(k >= 1 ? 0 : b.lit * (1 - k * k));
        if (k >= 1) { b.life = 0; b.wait = rnd(0.05, 0.6); }
      }
    }
  }

  // ---- the pickup ----
  const SIZE = 0.57;
  function model(kit) {
    const { THREE } = kit, g = new THREE.Group(), box = new THREE.Group();
    g.add(box);
    const c = cloud(THREE);
    c.scale.setScalar(SIZE);
    c.position.y = 0.06;
    box.add(c);
    const crack = new Crackle(THREE, c, 4, 0.62, 0.0066);
    // The spots where the bolts touch down light up the pad.
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ map: kit.texture(RH.art.puff(false)), color: 0xa070ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -0.64;
    box.add(glow);
    // What counts as its body when it is centred on the pad: not the bolts.
    g.userData.solid = c;
    let t = rnd(0, 9);
    g.userData.tick = (dt) => {
      t += dt || 0;
      box.position.x = 0.035 * Math.sin(t * 0.9); box.position.z = 0.025 * Math.sin(t * 0.7 + 1);
      box.rotation.z = 0.05 * Math.sin(t * 1.1);
      crack.step(dt || 0);
      const f = c.material.uniforms.flash.value;
      glow.material.opacity = 0.75 * f;
      // It flinches at its own thunder.
      c.scale.set(SIZE * (1 + 0.035 * f), SIZE * (1 - 0.03 * f), SIZE * (1 + 0.035 * f));
    };
    return g;
  }

  RH.storm = { model, cloud, Bolt, Crackle };
})(globalThis.RH = globalThis.RH || {});
