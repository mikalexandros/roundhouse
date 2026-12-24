// What Extreme adds, on screen (src/extreme.js has the rules): the marks on the floor that say where and when, what falls
// or runs there, and what is left. Everything is drawn from the list of things and the match clock, so a guest sees the
// same; the bangs come from events. Also its sounds, its lines on the HUD and its marks on the minimap.
(function (RH) {
  'use strict';
  const X = RH.extreme, TAU = Math.PI * 2;
  if (!X) return;
  const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // c: the colour of its mark. fall: what comes down on it, and from how high (metres). boom: what it does when it hits:
  // 'fire' an explosion, 'dust', 'steam', 'glass', 'water', 'spark'.
  const SKIN = {
    splinter: { c: 0xffa040, fall: 'slate', h: 3, s: 0.3, boom: 'dust' }, slates: { c: 0xff8a30, fall: 'slate', h: 11, s: 0.85, boom: 'dust' }, shudder: { c: 0xffb060 }, scald: { c: 0xdfeee8, patch: 'steam' }, steam: { c: 0xf0f4f0, patch: 'steam', high: 2.6 },
    // (deep colours: they lie on white cloud)
    quill: { c: 0xf08a10, fall: 'quill', trail: 0xffc040, h: 12, s: 1.1, boom: 'spark' }, toll: { c: 0xf59a18 }, glare: { c: 0xf07810, patch: 'light' }, curtain: { c: 0xf59a20, patch: 'light', high: 2.6 }, spoke: { c: 0xf08a10 },
    call: { c: 0xd86a08, well: 'call' }, burst: { c: 0xe06008, boom: 'spark' }, sunfall: { c: 0xe86a08, fall: 'sun', trail: 0xffa020, h: 20, s: 1.5, boom: 'fire' },
    wreckage: { c: 0xff5a20, boom: 'fire' }, fire: { c: 0xff7a20, patch: 'fire' }, ghost: { c: 0x8fe8d8, run: 'train' }, crateload: { c: 0xffc070 }, slag: { c: 0xff5010, patch: 'slag' }, load: { c: 0xffb020, fall: 'crate', h: 13, s: 2.1, boom: 'dust' },
    magnet: { c: 0xffd040, well: 'magnet' }, keg: { c: 0xff5a20, boom: 'fire' }, furnace: { c: 0xff6a18 }, boiler: { c: 0xffd8a0, boom: 'steam' },
    after: { c: 0xffb060 }, shard: { c: 0xffc040, fall: 'medal', h: 12, s: 1.1, boom: 'spark' }, echo: { c: 0xffd8a0 }, trace: { c: 0xff4020, fall: 'shell', h: 60, s: 0.8, boom: 'fire' }, barrage: { c: 0xff3a18, fall: 'shell', h: 80, s: 1.3, boom: 'fire' }, blaze: { c: 0xff6a18, patch: 'fire' }, burn: { c: 0xff3010, patch: 'slag' },
    scrap: { c: 0xffa040, fall: 'plate', h: 22, s: 1.7, boom: 'dust' }, crack: { c: 0xff7a30, run: 'crack' }, verdict: { c: 0xff2010, run: 'wall' }, grip: { c: 0xff3018, well: 'grip' }, crush: { c: 0xff3018, boom: 'fire' }, stone: { c: 0xffb070, fall: 'rock', h: 45, s: 1.5, boom: 'dust' }, meteor: { c: 0xff6a20, fall: 'meteor', h: 95, s: 1.5, boom: 'fire' }, plinth: { c: 0xffa050 },
    cargo: { c: 0xffb050, fall: 'crate', h: 6, s: 0.9, boom: 'water' }, plaster: { c: 0xf0e0c8, fall: 'rock', h: 6, s: 0.55, boom: 'dust' }, horn: { c: 0xbfe0f0 }, lamp: { c: 0xffe090, fall: 'lamp', h: 6, s: 0.55, boom: 'glass' }, live: { c: 0x9fd8ff, patch: 'live' }, whirl: { c: 0x8fd0e0, well: 'whirl' }, spout: { c: 0x9fe0f0, boom: 'water' }, oil: { c: 0xff7a20, patch: 'fire' }, depth: { c: 0xff9a40, fall: 'keg', h: 6, s: 0.55, boom: 'water' }, hull: { c: 0x9fe0f0 },
    slamring: { c: 0xc8a0ff }, star: { c: 0xd8c0ff, fall: 'star', h: 9, s: 0.4, boom: 'spark' }, stones: { c: 0xb8a0e8, fall: 'rock', h: 8, s: 0.75, boom: 'dust' }, hole: { c: 0xb080ff, well: 'hole' }, nova: { c: 0xe0c8ff, boom: 'spark' }, bolt: { c: 0xd8c8ff, boom: 'bolt' }, thread: { c: 0xe8b0ff, run: 'line' }, wallring: { c: 0xd0c0f0 }, eclipse: { c: 0x9060ff }, storm: { c: 0xa888ff, patch: 'live', high: 2.2 },
  };

  // Every flat mark is one square with this on it: mode 0 a blast filling up, 1 fire and slag, 2 a whirl, 3 a lane, 4 a ring,
  // 5 sparks over water. size: its half width and half length in metres, so lines keep their thickness.
  // lift: how much nearer the depth test thinks it is, as a part of the distance, so waves do not swallow it.
  const VERT = 'varying vec2 q; uniform float lift; void main() { q = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z += lift * projectionMatrix[3][2]; }';
  const FRAG = `
    varying vec2 q; uniform vec3 c; uniform float mode, k, time, a, seed; uniform vec2 size;
    float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 m = q * size; float d = length(q), dm = d * size.x, o = 0.0; vec3 col = c;
      if (mode < 0.5) {
        float R = size.x, w = clamp(R * 0.06, 0.05, 0.22);
        if (d > 1.0) discard;
        float edge = smoothstep(R - w * 1.6, R - w, dm), ang = atan(q.y, q.x);
        float dash = step(0.38, fract(ang / 6.28318 * floor(8.0 + R * 2.0) + time * 0.5));
        float grow = smoothstep(k * R + 0.03, k * R - 0.03, dm), lip = smoothstep(w * 1.5, 0.0, abs(dm - k * R));
        float late = smoothstep(0.72, 1.0, k);
        o = edge * (0.55 + 0.45 * dash) + grow * (0.13 + 0.25 * late * (0.6 + 0.4 * sin(time * 40.0))) + lip * 0.6;
      } else if (mode < 1.5) {
        if (d > 1.0) discard;
        float f = n2(m * 1.7 + vec2(seed, time * 0.9)) * 0.6 + n2(m * 4.1 - vec2(time * 1.3, seed)) * 0.4;
        float body = smoothstep(1.0, 0.55, d + (f - 0.5) * 0.35);
        col = mix(c, vec3(1.0, 0.85, 0.45), smoothstep(0.55, 0.85, f)); o = body * (0.25 + 0.95 * f * f) + smoothstep(0.1, 0.0, abs(d - 0.93)) * 0.45;
      } else if (mode < 2.5) {
        if (d > 1.0) discard;
        float ang = atan(q.y, q.x), s = sin(ang * 3.0 + log(d + 0.03) * 5.0 + time * 7.0);
        o = smoothstep(0.1, 0.95, s) * (1.0 - d) * 0.9 + smoothstep(0.05, 0.0, abs(d - 0.97)) * 0.5 + smoothstep(0.25, 0.0, d) * 0.5;
      } else if (mode < 3.5) {
        float L = size.x * 2.0, s = (q.x + 1.0) * size.x, y = abs(q.y), e = (1.0 - y) * size.y;
        float edge = smoothstep(0.14, 0.04, e), chev = step(0.62, fract(s * 0.35 - time * 1.6 - y * 0.5));
        float run = k > 1.0 ? smoothstep(3.0, 0.0, abs(s - (k - 1.0) * L)) : 0.0;
        o = edge * 0.85 + chev * 0.28 * min(1.0, k * 1.5) + 0.07 + 0.2 * step(s, k * L) * step(k, 1.0) + run * 0.8;
      } else if (mode < 4.5) {
        float e = size.x - dm; if (e < 0.0 || e > 1.6) discard;
        o = smoothstep(1.6, 0.25, e) * smoothstep(0.0, 0.12, e) * 0.9;
      } else {
        if (d > 1.0) discard;
        float ang = atan(q.y, q.x), t = floor(time * 14.0), z = 0.0;
        for (int i = 0; i < 4; i++) { float fi = float(i), b = h2(vec2(t + seed, fi)) * 6.28318, w = (n2(vec2(dm * 2.6 + fi * 9.0, t)) - 0.5) * 1.1; float df = abs(mod(ang - b - w + 3.14159, 6.28318) - 3.14159) * dm; z += smoothstep(0.09, 0.0, df); }
        col = mix(c, vec3(1.0), clamp(z, 0.0, 1.0) * 0.7); o = z * (1.0 - d * 0.5) + smoothstep(0.08, 0.0, abs(d - 0.95)) * (0.35 + 0.3 * h2(vec2(t, 3.0))) + 0.07;
      }
      gl_FragColor = vec4(col * o * a, 1.0);
    }`;
  // The standing part of a ring, a wall or a low flame: brightest at the foot.
  const WALL_V = 'varying float y; varying float u; void main() { y = position.y + 0.5; u = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const WALL_F = 'varying float y; varying float u; uniform vec3 c; uniform float a, time; void main() { float f = pow(1.0 - y, 1.6) * (0.75 + 0.25 * sin(u * 180.0 + time * 9.0)); gl_FragColor = vec4(c * f * a, 1.0); }';
  // On white cloud light alone cannot be seen: there the marks cover what is under them.
  const cover = (fs) => fs.replace('gl_FragColor = vec4(col * o * a, 1.0);', 'float A = clamp(o * a, 0.0, 1.0); gl_FragColor = vec4(col * A, A);').replace('gl_FragColor = vec4(c * f * a, 1.0);', 'float A = clamp(f * a, 0.0, 1.0); gl_FragColor = vec4(c * A, A);');
  const MODE = { fire: 1, light: 1, slag: 1, steam: 1, live: 5 };

  class ExtremeView {
    constructor(view) {
      const T = (this.T = view.THREE), M = RH.M;
      this.view = view; this.M = M; this.game = null;
      this.root = new T.Group(); this.root.name = 'extreme';
      view.scene.add(this.root);
      this.geo = {
        flat: new T.PlaneGeometry(1, 1), hoop: new T.CylinderGeometry(1, 1, 1, 96, 1, true), wall: new T.PlaneGeometry(1, 1), ball: new T.SphereGeometry(1, 24, 16),
        slate: new T.BoxGeometry(1, 0.08, 0.7), crate: new T.BoxGeometry(1, 0.9, 1), medal: new T.CylinderGeometry(0.5, 0.5, 0.12, 10), shell: new T.ConeGeometry(0.28, 1.5, 10).rotateX(Math.PI), plate: new T.BoxGeometry(1.3, 0.12, 0.8), rock: new T.DodecahedronGeometry(0.55, 0),
        lamp: new T.CylinderGeometry(0.16, 0.5, 0.5, 12, 1, true), keg: new T.CylinderGeometry(0.38, 0.38, 1, 12).rotateZ(Math.PI / 2), star: new T.OctahedronGeometry(0.6, 0), sun: new T.SphereGeometry(0.6, 20, 14), quill: new T.ConeGeometry(0.16, 1.7, 5).rotateX(Math.PI),
        boiler: new T.CylinderGeometry(0.72, 0.72, 4.4, 16).rotateZ(Math.PI / 2), cab: new T.BoxGeometry(1.7, 2.4, 1.9), stack: new T.CylinderGeometry(0.3, 0.2, 0.9, 12), bed: new T.BoxGeometry(6.6, 0.35, 1.7),
      };
      const solid = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.05 }, o));
      this.mat = { slate: solid(0x3c4148), crate: solid(0x7a5532), medal: solid(0xd8a838, { metalness: 0.8, roughness: 0.35, emissive: 0x402800 }), shell: solid(0x2c2e2a, { metalness: 0.5 }), plate: solid(0x5a5f4a, { metalness: 0.5, roughness: 0.6 }), rock: solid(0x8a8074, { flatShading: true }),
        lamp: solid(0xffe0a0, { emissive: 0xffc060, emissiveIntensity: 1.6, side: T.DoubleSide }), keg: solid(0x4a4e52, { metalness: 0.6, roughness: 0.5 }), star: new T.MeshBasicMaterial({ color: 0xf0e4ff }), sun: new T.ShaderMaterial({ vertexShader: 'varying vec3 n; varying vec3 p; void main() { vec4 q = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; p = q.xyz; gl_Position = projectionMatrix * q; }', fragmentShader: 'varying vec3 n; varying vec3 p; void main() { float f = clamp(-dot(normalize(n), normalize(p)), 0.0, 1.0); gl_FragColor = vec4(mix(vec3(1.0, 0.3, 0.02), mix(vec3(1.0, 0.68, 0.14), vec3(1.0, 0.97, 0.82), smoothstep(0.55, 1.0, f)), smoothstep(0.0, 0.6, f)), 1.0); }' }), quill: new T.MeshBasicMaterial({ color: 0xffe9a8 }), meteor: solid(0x3a2018, { emissive: 0xff5010, emissiveIntensity: 1.4, flatShading: true }),
        black: new T.MeshBasicMaterial({ color: 0x050308 }), ghost: new T.MeshBasicMaterial({ color: 0x7fe0d0, transparent: true, opacity: 0.34, blending: T.AdditiveBlending, depthWrite: false }) };
      // One set of pieces for every slot, made when first needed.
      this.slots = new Array(X.SLOTS).fill(null);
      this.t = 0; this.budget = 0;
    }
    // additive: what is drawn with the shader above.
    shade(vs, fs, uniforms) {
      const T = this.T;
      if (this.view.arena.theme === 'nimbus') return new T.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: cover(fs), transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
      return new this.T.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: this.T.DoubleSide, blending: this.T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    }
    slot(i) {
      let s = this.slots[i];
      if (s) return s;
      const T = this.T, g = new T.Group();
      const fm = this.shade(VERT, FRAG, { c: { value: new T.Color() }, mode: { value: 0 }, k: { value: 0 }, time: { value: 0 }, a: { value: 1 }, seed: { value: 0 }, lift: { value: 0 }, size: { value: new T.Vector2(1, 1) } });
      const flat = new T.Mesh(this.geo.flat, fm); flat.rotation.x = -Math.PI / 2; flat.renderOrder = 4;
      const wm = this.shade(WALL_V, WALL_F, { c: { value: new T.Color() }, a: { value: 1 }, time: { value: 0 } });
      const hoop = new T.Mesh(this.geo.hoop, wm), wall = new T.Mesh(this.geo.wall, wm), body = new T.Mesh(this.geo.rock, this.mat.rock);
      for (const m of [flat, hoop, wall, body]) { m.frustumCulled = false; g.add(m); }
      g.visible = false; this.root.add(g);
      return (this.slots[i] = s = { g, flat, hoop, wall, body, fu: fm.uniforms, wu: wm.uniforms, id: -1, puff: 0, train: null });
    }
    train(s) {
      if (s.train) return s.train;
      const T = this.T, t = new T.Group(), add = (geo, x, y) => { const m = new T.Mesh(this.geo[geo], this.mat.ghost); m.position.set(x, y, 0); t.add(m); return m; };
      add('bed', 0, 0.55); add('boiler', 0.9, 1.5); add('cab', -2.2, 1.75); add('stack', 2.4, 2.5);
      const lamp = new T.Mesh(this.geo.ball, new T.MeshBasicMaterial({ color: 0xf4fff0 })); lamp.scale.setScalar(0.2); lamp.position.set(3.25, 1.6, 0); t.add(lamp);
      s.g.add(t);
      return (s.train = t);
    }

    update(game, dt) {
      const list = game.xList ? game.xList() : [], t = game.time, M = this.M, V = this.view, fx = V.fx;
      this.t += dt; this.budget = Math.min(60, this.budget + dt * 420);
      let any = false;
      for (const o of list) if (o) { any = true; break; }
      this.root.visible = any;
      for (let i = 0; i < X.SLOTS; i++) {
        const o = list[i];
        if (!o) { if (this.slots[i]) { this.slots[i].g.visible = false; this.slots[i].id = -1; } continue; }
        const s = this.slot(i), K = SKIN[o.kind];
        if (s.id !== o.id) { s.id = o.id; s.puff = 0; s.fu.c.value.setHex(K.c); s.wu.c.value.setHex(K.c); s.fu.seed.value = (o.id * 7.31) % 97; if (s.train) s.train.visible = false; this.dress(s, o, K); }
        s.g.visible = true;
        s.g.position.set(o.x * M, o.z * M + (o.up ? -0.05 : 0.05), o.y * M);
        s.g.rotation.set(0, 0, 0); s.g.scale.set(1, o.up ? -1 : 1, 1);
        s.fu.time.value = s.wu.time.value = this.t;
        // On the water: over the waves, with a rim that stands up out of them.
        const sea = this.sea(game, o);
        s.fu.lift.value = sea ? 0.09 : 0.002; s.sea = sea;
        s.flat.visible = true; s.hoop.visible = s.wall.visible = s.body.visible = false;
        this[o.type](s, o, K, t, dt, game);
      }
      this.bangs(game, fx);
    }
    sea(game, o) { const lv = game.waterLevel ? game.waterLevel() : 0; return lv > 12 && o.z < lv + 25; }
    // The rim of a mark on the water.
    rim(s, r, h, a) { s.hoop.visible = true; s.hoop.scale.set(r, h, r); s.hoop.position.y = h / 2 - 0.1; s.wu.a.value = a; }
    dress(s, o, K) {
      const kind = K.fall === 'meteor' ? 'rock' : K.fall || (o.type === 'well' ? 'ball' : 'rock');
      s.body.geometry = this.geo[kind];
      s.body.material = K.well === 'hole' ? this.mat.black : K.well === 'magnet' ? this.mat.keg : this.mat[K.fall] || this.mat.rock;
      s.body.castShadow = false;
    }
    puff(n) { if (this.budget < n) return false; this.budget -= n; return true; }
    // Runs fn with the effects turned over for the underside of a slab: y in it is height over that floor.
    on(o, fn) { const fx = this.view.fx; fx.over = o.up ? o.z * this.M : 0; fn(o.up ? 0 : o.z * this.M); fx.over = 0; }

    blast(s, o, K, t) {
      const M = this.M, r = o.a * M, from = o.t - o.T, k = clamp((t - from) / o.T, 0, 1), left = o.t - t, near = (o.kind === 'load' || o.kind === 'crush' || o.kind === 'nova' || o.kind === 'burst' || o.kind === 'spout') && o.T > 1.8;
      if (t < from || left <= 0) { s.g.visible = false; return; }
      s.fu.mode.value = 0; s.fu.k.value = k; s.fu.a.value = Math.min(1, (t - from) * 6) * (near ? 0.9 : 0.8); s.fu.size.value.set(r, r); s.flat.scale.set(r * 2, r * 2, 1);
      if (s.sea) this.rim(s, r, 0.45, 0.5 + 0.7 * k);
      if (!K.fall) return;
      // It comes into view late and fast, and lands when the circle is full.
      const fly = Math.min(o.T, K.h > 30 ? 1 : 0.7);
      if (left > fly) return;
      const q = left / fly, b = s.body;
      b.visible = true;
      b.scale.setScalar(K.s); b.position.set(K.h > 30 ? q * K.h * 0.25 : 0, K.s * 0.4 + K.h * q * (0.35 + 0.65 * q), 0);
      if (K.fall === 'quill') b.rotation.set(0, t * 6 + o.id, 0); else if (K.fall === 'shell') b.rotation.set(0, 0, -0.24); else b.rotation.set(t * 5 + o.id, t * 3.1, t * 2.3);
      if ((K.fall === 'meteor' || K.fall === 'shell' || K.fall === 'star' || K.fall === 'sun' || K.fall === 'quill') && this.puff(1.5)) this.on(o, (y) => {
        const fx = this.view.fx, x = o.x * M + b.position.x, h = y + b.position.y;
        fx.glows.add(x, h, o.y * M, rnd(-0.4, 0.4), rnd(0, 2), rnd(-0.4, 0.4), { color: K.trail || (K.fall === 'star' ? 0xd0b0ff : 0xff7a20), size: K.s * (K.fall === 'meteor' ? 1.1 : 0.45), end: 0.05, life: 0.4 });
        if (K.fall === 'meteor') fx.smoke.add(x, h + 0.6, o.y * M, 0, 1, 0, { color: 0x2a2220, size: 1.1, end: 3, life: 1, alpha: 0.5 });
      });
    }
    ring(s, o, K, t) {
      const M = this.M, r = X.front(o, t) * M;
      if (t < o.t || r <= 0.05) {
        // It is told where it starts: a circle that beats faster.
        const w = o.t - t;
        if (w > 1.3 || w < 0) { s.g.visible = false; return; }
        const R = (o.a > 0 ? Math.max(o.c, 60) : o.b) * M;
        s.fu.mode.value = 4; s.fu.size.value.set(R, R); s.fu.a.value = 0.35 + 0.35 * Math.sin((1.3 - w) * (1.3 - w) * 22); s.flat.scale.set(R * 2, R * 2, 1);
        return;
      }
      const reach = o.b * M, fade = o.a > 0 ? clamp((reach - r) / (reach * 0.18), 0, 1) : clamp((r - o.c * M) / 1.5, 0.15, 1), high = reach > 60 ? 2.2 : reach > 20 ? 1.15 : 0.7;
      s.fu.mode.value = 4; s.fu.size.value.set(r, r); s.fu.a.value = 0.9 * fade; s.flat.scale.set(r * 2, r * 2, 1);
      s.hoop.visible = true; s.hoop.scale.set(r, high, r); s.hoop.position.y = high / 2; s.wu.a.value = 1.15 * fade;
      if (this.puff(3)) this.on(o, (y) => {
        const fx = this.view.fx, water = o.kind === 'hull' || o.kind === 'horn', v = (Math.abs(o.a) * M) * 0.4 * Math.sign(o.a);
        for (let i = 0; i < 3; i++) { const a = Math.random() * TAU; fx.smoke.add((o.x * M) + Math.cos(a) * r, y + 0.15, (o.y * M) + Math.sin(a) * r, Math.cos(a) * v, rnd(0.5, 2.2), Math.sin(a) * v, { color: water ? 0xc8dce0 : o.up || K.c === 0xc8a0ff || K.c === 0x9060ff ? 0x8a80a0 : 0xb09a7c, size: 0.25 * high + 0.1, end: 0.9 * high, life: 0.7, alpha: 0.4 * fade, drag: 2 }); }
      });
    }
    patch(s, o, K, t) {
      const M = this.M, e = t - o.t, left = o.t + o.T - t, r = o.a * M * (0.75 + 0.25 * clamp(e / 0.35, 0, 1)), at = X.patchAt(o, t, this.at || (this.at = [0, 0]));
      if (left <= 0) { s.g.visible = false; return; }
      const game = this.view.lastGame, wet = K.patch === 'live' && o.kind === 'live', lv = game && game.waterLevel ? game.waterLevel() : 0;
      // What lies on the water goes up with it; a live wire in a dry spot is only a wire.
      const z = Math.max(o.z, X.KINDS[o.kind].wet || X.KINDS[o.kind].float ? lv : 0);
      s.g.position.set(at[0] * M, z * M + (o.up ? -0.05 : 0.06), at[1] * M);
      const a = (e < 0 ? 0.35 + 0.25 * Math.sin(this.t * 22) : 1) * clamp(left / 0.7, 0, 1);
      s.fu.mode.value = e < 0 ? 0 : MODE[K.patch]; s.fu.k.value = 0; s.fu.size.value.set(r, r); s.fu.a.value = a * (K.patch === 'steam' ? 0.4 : wet && lv - o.z < -1 ? 0.25 : 1); s.flat.scale.set(r * 2, r * 2, 1);
      if (e < 0) return;
      if (K.high || K.patch === 'fire' || K.patch === 'light') { s.hoop.visible = true; const h = K.high || 0.55 + 0.12 * Math.sin(this.t * 11 + o.id); s.hoop.scale.set(r * 0.94, h, r * 0.94); s.hoop.position.y = h / 2; s.wu.a.value = a * (K.patch === 'steam' ? 0.3 : 0.5); }
      const big = Math.min(4, 1 + (r / 2 | 0));
      if (!this.puff(big * 1.2)) return;
      this.on(Object.assign({}, o, { z }), (y) => {
        const fx = this.view.fx;
        for (let i = 0; i < big; i++) {
          const q = Math.random() * TAU, d = Math.sqrt(Math.random()) * r * 0.9, x = at[0] * M + Math.cos(q) * d, w = at[1] * M + Math.sin(q) * d;
          if (K.patch === 'fire') { fx.glows.add(x, y + 0.1, w, rnd(-0.3, 0.3), rnd(1, 2.6), rnd(-0.3, 0.3), { color: Math.random() < 0.5 ? 0xff7a20 : 0xffb040, size: 0.35 + r * 0.06, end: 0.04, life: rnd(0.35, 0.7) }); if (i === 0 && Math.random() < 0.3) fx.smoke.add(x, y + 0.9, w, 0, rnd(1, 2), 0, { color: 0x241e1a, size: 0.5, end: 1.8, life: 1.4, alpha: 0.35 }); }
          else if (K.patch === 'steam') fx.smoke.add(x, y + 0.2, w, rnd(-0.3, 0.3), rnd(0.8, 2.2), rnd(-0.3, 0.3), { color: 0xe8ecea, size: 0.5, end: 1.7, life: rnd(0.6, 1.1), alpha: 0.42 });
          else if (K.patch === 'light') { fx.glows.add(x, y + 0.1, w, rnd(-0.2, 0.2), rnd(0.8, 2.4), rnd(-0.2, 0.2), { color: Math.random() < 0.5 ? 0xffc040 : 0xff8a20, size: 0.3, end: 0.03, life: rnd(0.4, 0.8) }); if (o.kind === 'curtain') fx.glows.add(x, y + 1.4, w, 0, rnd(0.5, 1.5), 0, { color: 0xffb030, size: 0.4, end: 0.04, life: 0.6 }); }
          else if (K.patch === 'slag') fx.glows.add(x, y + 0.05, w, rnd(-0.2, 0.2), rnd(0.3, 1.2), rnd(-0.2, 0.2), { color: 0xff6a20, size: 0.12, end: 0.02, life: 0.6 });
          else if (Math.random() < 0.6) fx.sparks.add(x, y + 0.1, w, rnd(-2, 2), rnd(1, 4), rnd(-2, 2), { color: K.c, life: 0.35, len: 0.03 });
        }
      });
    }
    well(s, o, K, t) {
      const M = this.M, e = t - o.t, left = o.t + o.T - t, r = o.a * M;
      if (e < -0.8 || left <= 0) { s.g.visible = false; return; }
      const a = clamp((e + 0.8) / 0.8, 0, 1) * clamp(left / 0.3, 0, 1), b = s.body;
      s.fu.mode.value = 2; s.fu.size.value.set(r, r); s.fu.a.value = 0.85 * a; s.flat.scale.set(r * 2, r * 2, 1);
      if (s.sea) this.rim(s, r, 0.5, 0.9 * a);
      if (K.well === 'hole') { b.visible = true; b.scale.setScalar(0.75 * a + 0.04 * Math.sin(this.t * 17)); b.position.set(0, 1.5, 0); s.hoop.visible = true; s.hoop.scale.set(1.05 * a, 0.12, 1.05 * a); s.hoop.position.y = 1.5; s.wu.a.value = 2 * a; }
      if (K.well === 'magnet') { b.visible = true; b.scale.set(1.1, 0.28, 1.1); b.position.set(0, 4.2 + 0.05 * Math.sin(this.t * 30), 0); }
      if (e > 0 && this.puff(3)) this.on(o, (y) => {
        const fx = this.view.fx;
        for (let i = 0; i < 3; i++) {
          const q = Math.random() * TAU, d = r * rnd(0.35, 0.95), v = 3 + r * 0.35, x = o.x * M + Math.cos(q) * d, w = o.y * M + Math.sin(q) * d;
          (K.well === 'hole' || K.well === 'magnet' || K.well === 'call' ? fx.glows : fx.smoke).add(x, y + rnd(0.1, 1.2), w, -Math.cos(q) * v - Math.sin(q) * v * 0.6, rnd(0, 0.8), -Math.sin(q) * v + Math.cos(q) * v * 0.6, { color: K.well === 'whirl' ? 0xd8f0f4 : K.well === 'grip' ? 0x9a7a5c : K.c, size: K.well === 'grip' ? 1.2 : 0.16, end: K.well === 'grip' ? 2.4 : 0.03, life: 0.6, alpha: 0.5 });
        }
      });
    }
    lane(s, o, K, t) {
      const M = this.M, len = o.b * M, w = o.c * M, from = o.t - o.T, run = (t - o.t) * o.d / o.b;
      if (t < from || run > 1.15) { s.g.visible = false; return; }
      s.g.rotation.y = -o.a * (o.up ? 1 : 1);
      s.flat.position.set(len / 2, 0, 0); s.flat.scale.set(len, w * 2, 1);
      s.fu.mode.value = 3; s.fu.size.value.set(len / 2, w); s.fu.k.value = run > 0 ? 1 + run : clamp((t - from) / o.T, 0, 1); s.fu.a.value = run > 0 ? clamp(1.15 - run, 0, 1) * 0.8 : 0.75;
      if (run <= 0) return;
      const at = Math.min(1, run) * len, c = Math.cos(o.a), n = Math.sin(o.a), px = o.x * M + c * at, pz = o.y * M + n * at;
      if (K.run === 'train') { const T = this.train(s); T.visible = run < 1; T.position.set(at - 3, 0, 0); this.mat.ghost.opacity = 0.3 + 0.08 * Math.sin(this.t * 40); }
      else if (K.run !== 'crack') { const h = K.run === 'wall' ? 7 : 1.5; s.wall.visible = true; s.wall.position.set(at / 2, h / 2, 0); s.wall.rotation.y = 0; s.wall.scale.set(at, h, 1); s.wu.a.value = 1.3 * clamp(1.1 - run, 0, 1); }
      if (run < 1 && this.puff(5)) this.on(o, (y) => {
        const fx = this.view.fx;
        for (let i = 0; i < 5; i++) {
          const q = rnd(-w, w) * 0.8, x = px - n * q, z = pz + c * q;
          if (K.run === 'train') fx.smoke.add(x, y + rnd(0.2, 2.8), z, rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1), { color: 0xa8dcd4, size: 0.6, end: 2.2, life: 0.9, alpha: 0.35 });
          else if (K.run === 'crack') { fx.sparks.add(x, y + 0.2, z, rnd(-3, 3), rnd(4, 12), rnd(-3, 3), { color: i % 2 ? 0xff7a30 : 0x9a8468, life: rnd(0.4, 1), len: 0.07 }); fx.smoke.add(x, y + 0.2, z, rnd(-1, 1), rnd(3, 8), rnd(-1, 1), { color: 0x6a5a48, size: 0.9, end: 3, life: 1.1, alpha: 0.55, drag: 1.5 }); }
          else fx.sparks.add(x, y + 0.1, z, rnd(-3, 3), rnd(2, 7), rnd(-3, 3), { color: K.c, life: 0.4, len: 0.05 });
        }
        if (K.run === 'crack' && Math.random() < 0.35) fx.decal(px, y, pz, 0, 1, 0, w * 2.4, true);
      });
    }

    // ---- the moment it hits ----
    bangs(game, fx) {
      const M = this.M;
      let big = 0;
      for (const e of game.events) {
        if (e.type !== 'xblast') continue;
        const K = SKIN[e.kind], r = e.r * M, x = e.x * M, z = e.y * M;
        this.on(e, (y) => {
          const dust = (color, n, v, size) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = rnd(0.3, 1) * v; fx.smoke.add(x + Math.cos(a) * r * 0.3, y + 0.2, z + Math.sin(a) * r * 0.3, Math.cos(a) * q, rnd(0.6, 3), Math.sin(a) * q, { color, size: size * 0.5, end: size * 1.7, life: rnd(0.7, 1.4), alpha: 0.55, drag: 2 }); } };
          const spark = (color, n, v) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = rnd(0.2, 1) * v; fx.sparks.add(x, y + 0.15, z, Math.cos(a) * q, rnd(1, v), Math.sin(a) * q, { color, life: rnd(0.3, 0.9), len: 0.04 }); } };
          fx.wave(x, y + 0.06, z, r * 1.05, 0.35, null, K.c);
          if (K.boom === 'fire' && !e.up) {
            if (big++ < 2) fx.explosion(x, y + 0.7, z, clamp(r * 0.9, 1.4, 4.2), false);
            else { fx.light(x, y + 0.6, z, 0xff8a30, 120, 0.3); dust(0x3a302a, 14, 6, 1 + r * 0.2); spark(0xff8a28, 24, 9); }
          } else if (K.boom === 'dust') { dust(e.up || K.c === 0xb8a0e8 ? 0x8a80a0 : 0xa89a88, 12 + r * 2, 3 + r, 0.6 + r * 0.15); spark(0x9a8a78, 14, 4 + r); fx.decal(x, y, z, 0, 1, 0, r * 0.9, true); }
          else if (K.boom === 'steam') { dust(0xeef2f0, 34, 7, 1.6); fx.light(x, y + 1, z, 0xffe0b0, 60, 0.3); }
          else if (K.boom === 'glass') { spark(0xfff0c0, 34, 6); fx.light(x, y + 0.5, z, 0xffe090, 80, 0.2); }
          else if (K.boom === 'water') { const wet = game.waterLevel && game.waterLevel() > e.z - 2 && game.waterLevel() > 3; if (wet) { for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, d = Math.random() * r * 0.6; fx.smoke.add(x + Math.cos(a) * d, y + 0.1, z + Math.sin(a) * d, Math.cos(a) * 2, rnd(3, 8.5), Math.sin(a) * 2, { color: 0xd4e6ea, size: 0.2, end: 0.7, life: rnd(0.6, 1.1), alpha: 0.6, gravity: 9 }); } } else { dust(0xa89a88, 14, 4, 0.8); spark(0xb09070, 16, 5); } if (e.kind === 'depth' || e.kind === 'spout') fx.light(x, y + 0.4, z, e.kind === 'depth' ? 0xffa050 : 0x9fe0f0, 110, 0.3); }
          else if (K.boom === 'bolt') { fx.light(x, y + 1.5, z, 0xd8c8ff, 300, 0.3); spark(0xd8c8ff, 40, 8); fx.decal(x, y, z, 0, 1, 0, r * 1.2, true); for (let i = 0; i < 26; i++) fx.glows.add(x + rnd(-0.14, 0.14), y + i * 0.42, z + rnd(-0.14, 0.14), 0, 0, 0, { color: 0xe8dcff, size: 0.42, end: 0.05, life: 0.22 }); }
          else { fx.light(x, y + 0.8, z, K.c, 90 + r * 20, 0.3); spark(K.c, 24, 4 + r * 1.5); }
        });
        fx.quakes.push({ x, z, k: clamp(r * 0.16, 0.15, 1.4) });
      }
    }
  }

  RH.extremeView = function (view, game, dt) {
    if (!game.xt) { if (view.extreme) view.extreme.root.visible = false; return; }
    if (view.extremeScene !== view.scene) { view.extremeScene = view.scene; view.extreme = new ExtremeView(view); }
    view.lastGame = game;
    view.extreme.update(game, dt);
  };

  // ---- sounds ----
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    // What a hit sounds like, by what it does.
    const BOOM = {
      fire(v, pan, dl) { this.wet = 0.3; this.tone(0.8 * v, 0.5, 92, 30, 'sine', pan, dl); this.hiss(0.7 * v, 0.5, 900, 'lowpass', pan, 0, dl); },
      dust(v, pan, dl) { this.tone(0.55 * v, 0.22, 130, 48, 'sine', pan, dl); this.hiss(0.5 * v, 0.18, 1500, 'bandpass', pan, 0.8, dl); },
      steam(v, pan, dl) { this.wet = 0.25; this.hiss(0.6 * v, 0.8, 3800, 'bandpass', pan, 0.6, dl); this.tone(0.5 * v, 0.4, 80, 34, 'sine', pan, dl); },
      glass(v, pan, dl) { for (let i = 0; i < 4; i++) this.tone(0.14 * v, 0.14, rnd(2400, 5200), rnd(1800, 3000), 'triangle', pan, dl + i * 0.03); this.hiss(0.4 * v, 0.16, 5200, 'highpass', pan, 0, dl); },
      water(v, pan, dl) { this.hiss(0.6 * v, 0.6, 1100, 'lowpass', pan, 0, dl); this.tone(0.45 * v, 0.4, 100, 36, 'sine', pan, dl); },
      bolt(v, pan, dl) { this.wet = 0.3; this.hiss(0.9 * v, 0.08, 6800, 'lowpass', pan, 0, dl); this.tone(0.7 * v, 0.8, 72, 26, 'sine', pan, dl + 0.02); this.hiss(0.5 * v, 0.7, 420, 'lowpass', pan, 0, dl + 0.03); },
      spark(v, pan, dl) { this.wet = 0.3; this.tone(0.3 * v, 0.3, 900, 180, 'triangle', pan, dl); this.tone(0.4 * v, 0.3, 120, 44, 'sine', pan, dl); },
    };
    const LS = {
      xblast(v, pan, dl, e) { (BOOM[SKIN[e.kind].boom] || BOOM.spark).call(this, v * clamp(0.45 + e.r / 260, 0.45, 1), pan, dl); },
      xring(v, pan, dl) { this.wet = 0.3; this.tone(0.6 * v, 0.7, 64, 30, 'sine', pan, dl); this.hiss(0.4 * v, 0.8, 300, 'lowpass', pan, 0, dl, 0.05); },
      xlane(v, pan, dl, e) {
        this.wet = 0.3;
        if (e.kind === 'ghost') { for (const f of [311, 370, 466]) this.tone(0.12 * v, 0.9, f, f * 0.94, 'triangle', pan, dl, 0.08); this.hiss(0.5 * v, 0.9, 520, 'bandpass', pan, 0.8, dl); }
        else if (e.kind === 'crack') { this.hiss(0.6 * v, 0.8, 460, 'lowpass', pan, 0, dl); this.tone(0.5 * v, 0.6, 58, 28, 'sawtooth', pan, dl); }
        else { this.tone(0.2 * v, 0.4, 1400, 240, 'sawtooth', pan, dl); this.hiss(0.35 * v, 0.35, 2400, 'bandpass', pan, 1, dl); }
      },
      // A new move: two low notes and a tick, the same for every boss, so it is known without looking.
      xcall(v, pan) { this.wet = 0.3; this.tone(0.26 * v, 0.28, 147, 144, 'square', pan, 0, 0.01); this.tone(0.3 * v, 0.5, 104, 98, 'square', pan, 0.16, 0.01); this.hiss(0.2 * v, 0.1, 2200, 'bandpass', pan, 1.2, 0.16); },
    };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !this.on || !game || !game.xt) return;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      let left = 6;
      for (const e of events) {
        const fn = LS[e.type];
        if (!fn || left <= 0) continue;
        let v = quiet ? 0.2 : 0.9, pan = 0, dl = 0;
        this.mf = 0; this.wet = 0.15;
        if (ear && e.type !== 'xcall') { const s = RH.spatial(e, ear, e.type === 'xblast' && e.r < 90 ? RH.audioRange.loud : RH.audioRange.huge, null, false); v *= s.gain; pan = s.pan; dl = s.delay; this.mf = s.mf; }
        if (v > 0.02) { left--; fn.call(this, v, pan, dl, e); }
      }
    };
  }

  // ---- HUD ----
  if (RH.Hud) {
    const H = RH.Hud.prototype, consume = H.consume;
    H.consume = function (game, names) {
      consume.call(this, game, names);
      if (!game.xt) return;
      for (const e of game.events) {
        const say = e.type === 'xcall' && X.SAY[e.move];
        if (!say) continue;
        for (const pane of this.panes) {
          const me = game.players[pane.id];
          // On the base the other end of the map is somebody else's trouble.
          if (!me || !me.alive || (e.id !== pane.id && e.move !== 'plinth' && RH.hypot(e.x - me.x, e.y - me.y) > 3600)) continue;
          pane.toast = `${say[0]}  ·  ${say[1]}`; pane.toastT = 2.2; pane.toastFor = null; pane.toastTier = null;
        }
      }
    };
    const css = (c, a) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`;
    RH.Hud.layers.push(function (pane, game, me, g) {
      if (!game.xt) return;
      const t = game.time, A = this._xa || (this._xa = {}), B = this._xb || (this._xb = {}), at = [0, 0];
      for (const o of game.xList()) {
        if (!o || (o.up ? 1 : 0) !== (me.inv ? 1 : 0)) continue;
        const c = SKIN[o.kind].c;
        if (o.type === 'blast') {
          if (t < o.t - o.T || t > o.t) continue;
          this.mapXY(pane, o.x, o.y, A); const r = Math.max(2, this.mapLen(pane, o.a));
          if (!this.mapIn(A, r)) continue;
          g.fillStyle = css(c, 0.25 + 0.5 * (1 - (o.t - t) / o.T)); g.beginPath(); g.arc(A.x, A.y, r, 0, TAU); g.fill();
        } else if (o.type === 'ring') {
          if (t < o.t) continue;
          this.mapXY(pane, o.x, o.y, A); g.strokeStyle = css(c, 0.8); g.lineWidth = 1.5; g.beginPath(); g.arc(A.x, A.y, Math.max(0, this.mapLen(pane, X.front(o, t))), 0, TAU); g.stroke();
        } else if (o.type === 'lane') {
          if (t < o.t - o.T) continue;
          this.mapXY(pane, o.x, o.y, A); this.mapXY(pane, o.x + Math.cos(o.a) * o.b, o.y + Math.sin(o.a) * o.b, B);
          g.strokeStyle = css(c, t < o.t ? 0.45 : 0.9); g.lineWidth = Math.max(1.5, this.mapLen(pane, o.c * 2)); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke();
        } else {
          if (t < o.t - 0.6) continue;
          if (o.type === 'patch') X.patchAt(o, t, at); else { at[0] = o.x; at[1] = o.y; }
          this.mapXY(pane, at[0], at[1], A); const r = Math.max(2, this.mapLen(pane, o.a));
          if (!this.mapIn(A, r)) continue;
          g.beginPath(); g.arc(A.x, A.y, r, 0, TAU);
          if (o.type === 'patch') { g.fillStyle = css(c, 0.5); g.fill(); } else { g.strokeStyle = css(c, 0.9); g.lineWidth = 1.5; g.stroke(); }
        }
      }
    });
  }
  RH.EXTREME_SKIN = SKIN;
})(globalThis.RH = globalThis.RH || {});
