// Machines on screen: tanks, jets, drones and missile launchers from src/vehicles.js, the
// ordnance they throw, the smoke, dust, contrails and fire they make, and the cameras a
// player sees through while driving or flying one.
//
// Models come from src/vehmodels.js (RH.vehModels[kind](kit, team) -> { root, anchors,
// update(state, dt) }, metres, forward +X, up +Y). A plain stand-in is used if that is missing.
// Sim units: 40 = 1 m, sim (x, y) on the ground, z up; three = (x * M, z * M, y * M).
(function (RH) {
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const follow = (cur, want, rate, dt) => cur + (want - cur) * (1 - Math.exp(-rate * dt));
  const wrapFollow = (cur, want, rate, dt) => cur + RH.wrapAngle(want - cur) * (1 - Math.exp(-rate * dt));

  // Camera distances (metres) and fields of view.
  const CAM = {
    tank: { back: 10.5, up: 3.6, fov: 68, sightFov: 11 },
    tel: { back: 15, up: 5.2, fov: 66 },
    jet: { back: 19, up: 4.2, fov: 72 },
    drone: { fov: 74, zoomFov: 22 },
    mgx: { back: 5.75, fov: 74, sightFov: 46 },
  };

  // The unicorn's seven colours: its powder, its paper and its tracers.
  const PARTY = [0xe23f55, 0xf5853a, 0xf7cb45, 0x52b665, 0x3b9be0, 0x5a58cf, 0xae55cf];

  // ---- The Red Comet's Thunderclap ---------------------------------------------------------------
  // Shared by the shaders below: smooth 3D value noise and a few octaves of it.
  const NOISE = `
    float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1.0,0.0,0.0)), f.x), mix(h3(i + vec3(0.0,1.0,0.0)), h3(i + vec3(1.0,1.0,0.0)), f.x), f.y),
        mix(mix(h3(i + vec3(0.0,0.0,1.0)), h3(i + vec3(1.0,0.0,1.0)), f.x), mix(h3(i + vec3(0.0,1.0,1.0)), h3(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z); }
    float fbm3(vec3 p){ return n3(p) * 0.55 + n3(p * 2.1 + 7.3) * 0.3 + n3(p * 4.3 + 1.9) * 0.15; }
  `;
  // The turned shapes' vertex shader: v runs along the profile from its first point to its last.
  const TURNED = `
    varying vec2 vUv; varying vec3 vN; varying vec3 vW;
    void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
  `;
  const RIB = 130; // points along the ribbon

  // One of these per Red Comet, built with the world and idle until the burst: the vapour cone round the fuselage,
  // the shock front off its nose, the ring where it broke, and the burning ribbon out of the tail.
  class CometFx {
    constructor(THREE, scene, sunDir) {
      this.THREE = THREE;
      this.on = 0; this.time = 0; this.ringT = 9; this.n = 0; this.gap = 0;
      const sun = { value: sunDir || new THREE.Vector3(-0.6, 0.5, 0.4).normalize() };
      const mesh = (geo, uniforms, frag, order) => {
        const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: Object.assign({ uT: { value: 0 }, uK: { value: 0 }, uSun: sun }, uniforms), vertexShader: TURNED,
          fragmentShader: `uniform float uT; uniform float uK; uniform vec3 uSun; varying vec2 vUv; varying vec3 vN; varying vec3 vW; ${NOISE} void main(){ ${frag}
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        m.visible = false; m.frustumCulled = false; m.renderOrder = order;
        scene.add(m);
        return m;
      };
      // A profile of [distance forward, radius] turned round the line of flight (+X), its first point at uv.y 0.
      const turned = (pts, seg) => { const g = new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r, x)), seg); g.rotateZ(-Math.PI / 2); return g; };

      // The cloud that snaps round it: tight behind the cockpit, flaring back over the wings to a torn rim.
      const cone = [];
      for (let i = 0; i <= 18; i++) { const k = i / 18; cone.push([2.4 - 5.9 * k, 1.3 + 4.9 * Math.pow(k, 0.6)]); }
      this.cone = mesh(turned(cone, 56), {}, `
        float a = vUv.x * 6.2832, v = vUv.y;
        float n = fbm3(vec3(cos(a) * 2.6, sin(a) * 2.6, v * 3.0 + uT * 11.0));
        float rim = 1.0 - smoothstep(0.62, 0.98, v + (n - 0.5) * 0.55);
        float d = smoothstep(0.0, 0.1, v) * rim * (0.3 + 0.9 * n);
        vec3 V = normalize(cameraPosition - vW);
        float skim = max(0.0, 1.0 - abs(dot(normalize(vN), V)));
        d *= 0.42 + 0.85 * skim * skim;
        d = clamp(d * uK, 0.0, 0.8);
        if (d < 0.008) discard;
        float lit = 0.5 - 0.5 * dot(normalize(vN), uSun); // (this profile runs backwards, so its normals point in)
        vec3 c = mix(vec3(0.46, 0.54, 0.66), vec3(1.5, 1.38, 1.2), lit * (0.55 + 0.6 * n));
        // The burner's light in the back of it.
        c += vec3(0.75, 0.16, 0.05) * smoothstep(0.45, 1.0, v) * 0.5;
        gl_FragColor = vec4(c, d);`, 7);

      // The shock front: a taut skin of squeezed air from the nose back past the wingtips, seen mostly where it is edge on.
      this.front = mesh(turned([[7.6, 0.08], [4, 2.3], [-2, 6.1], [-9, 10.6], [-17, 15.8]], 72), {}, `
        float a = vUv.x * 6.2832, v = vUv.y;
        vec3 V = normalize(cameraPosition - vW);
        float skim = max(0.0, 1.0 - abs(dot(normalize(vN), V)));
        float n = n3(vec3(cos(a) * 9.0, sin(a) * 9.0, v * 2.5 + uT * 16.0));
        // It runs back off the nose as the barrier breaks (uK 0..1), and thins out towards the tail end.
        float reach = 1.0 - smoothstep(uK * 1.1 - 0.12, uK * 1.1, v);
        float d = (0.05 + 0.6 * pow(skim, 4.0)) * (0.55 + 0.6 * n) * reach * pow(max(0.0, 1.0 - v), 0.7);
        d += 0.35 * (1.0 - smoothstep(0.0, 0.07, v)) * reach * (0.5 + n * 0.5);
        d = clamp(d * smoothstep(0.0, 0.2, uK), 0.0, 0.75);
        if (d < 0.006) discard;
        gl_FragColor = vec4(mix(vec3(0.74, 0.84, 0.98), vec3(1.35, 1.25, 1.1), skim * 0.6), d);`, 8);

      // The ring that bursts outwards where it went through: a rolled collar of cloud, grown by the mesh's own scale.
      const ring = [];
      for (let i = 0; i <= 14; i++) { const q = (i / 14) * TAU; ring.push([Math.sin(q) * 0.075, 1 + Math.cos(q) * 0.13]); }
      this.ring = mesh(turned(ring, 96), {}, `
        float a = vUv.x * 6.2832, b = vUv.y * 6.2832;
        float n = fbm3(vec3(cos(a) * 7.0 + cos(b) * 0.7, sin(a) * 7.0 + sin(b) * 0.7, uT * 1.6));
        float skim = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW)));
        // It wears through from the thin places first (uK 0..1 over its life).
        float d = smoothstep(uK * 0.75, uK * 0.75 + 0.35, n) * pow(1.0 - uK, 0.8) * (0.85 - 0.55 * skim);
        if (d < 0.008) discard;
        float lit = 0.5 + 0.5 * dot(normalize(vN), uSun);
        gl_FragColor = vec4(mix(vec3(0.5, 0.56, 0.66), vec3(1.5, 1.36, 1.16), lit), d);`, 6);

      // The ribbon: a strip that always turns its flat to the eye, white-hot at the nozzle, crimson, then red smoke.
      const pos = new Float32Array(RIB * 6), dir = new Float32Array(RIB * 6), side = new Float32Array(RIB * 2), born = new Float32Array(RIB * 2), idx = [];
      for (let i = 0; i < RIB; i++) {
        side[i * 2] = -1; side[i * 2 + 1] = 1;
        if (i) { const o = i * 2; idx.push(o - 2, o - 1, o, o - 1, o + 1, o); }
      }
      const geo = new THREE.BufferGeometry();
      const at = (name, arr, size, live) => { const b = new THREE.BufferAttribute(arr, size); if (live) b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, b); return b; };
      this.pos = at('position', pos, 3, true); this.dir = at('aDir', dir, 3, true); this.born = at('aBorn', born, 1, true);
      at('aSide', side, 1, false);
      geo.setIndex(idx);
      geo.setDrawRange(0, 0);
      this.ribbon = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uLife: { value: 1.9 } },
        vertexShader: `
          attribute vec3 aDir; attribute float aSide; attribute float aBorn; uniform float uT; uniform float uLife;
          varying float vS; varying float vK; varying float vB;
          void main(){
            float age = max(0.0, uT - aBorn);
            vK = clamp(age / uLife, 0.0, 1.0); vS = aSide; vB = aBorn;
            vec3 w = position; w.y += age * 0.5;
            vec3 s = cross(aDir, cameraPosition - w);
            float l = length(s);
            s = l > 0.0001 ? s / l : vec3(0.0, 1.0, 0.0);
            w += s * aSide * mix(0.6, 2.9, sqrt(vK));
            gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
          }`,
        fragmentShader: `
          uniform float uT; varying float vS; varying float vK; varying float vB; ${NOISE}
          void main(){
            float d = abs(vS);
            float n = fbm3(vec3(vS * 1.6, vB * 26.0, uT * 1.7));
            float body = 1.0 - smoothstep(0.3, 1.0, d + (n - 0.45) * (0.5 + 1.1 * vK));
            float heat = pow(1.0 - vK, 3.5);
            float core = exp(-d * d * 9.0);
            // Light it gives off, and the smoke that is left hanging: added and laid over in one go (premultiplied).
            vec3 fire = mix(vec3(1.7, 0.2, 0.05), vec3(4.6, 2.7, 1.3), core * heat) * body * heat;
            float smoke = body * (1.0 - heat * 0.75) * pow(1.0 - vK, 1.1) * 0.72;
            vec3 c = fire + mix(vec3(0.34, 0.035, 0.03), vec3(0.62, 0.16, 0.12), n) * smoke;
            if (smoke < 0.004 && heat * body < 0.01) discard;
            // Graded as a plain colour, then laid down by how much of it there is, or its thin edges would glow.
            float much = clamp(max(smoke, body * heat), 0.01, 1.0);
            gl_FragColor = vec4(c / much, smoke);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            gl_FragColor.rgb *= much;
          }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true,
      }));
      this.ribbon.visible = false; this.ribbon.frustumCulled = false; this.ribbon.renderOrder = 4;
      scene.add(this.ribbon);
      this.last = new THREE.Vector3();
      this.axis = new THREE.Vector3(1, 0, 0);
      this.vec = new THREE.Vector3();
    }

    // The machine is back on its pad, or gone: nothing of it left in the air at once.
    clear() { this.on = 0; this.k = 0; this.n = 0; this.ringT = 9; for (const m of [this.cone, this.front, this.ring, this.ribbon]) m.visible = false; }

    // The barrier breaks at (x, y, z), going along (dx, dy, dz): scene metres and a unit vector.
    burst(x, y, z, dx, dy, dz) {
      this.ringT = 0;
      this.ring.position.set(x, y, z);
      this.ring.quaternion.setFromUnitVectors(this.axis, this.vec.set(dx, dy, dz).normalize());
    }

    // burning: the burst is running; sonic: and it is through the barrier. tail: the nozzle, F: its nose, both in the scene.
    step(root, tail, F, burning, sonic, dt) {
      this.time += dt;
      const t = this.time;
      this.k = (this.k || 0) + ((sonic ? 1 : 0) - (this.k || 0)) * (1 - Math.exp(-dt * (sonic ? 16 : 5)));
      const show = this.k > 0.015;
      for (const m of [this.cone, this.front]) {
        m.visible = show;
        if (!show) continue;
        m.position.copy(root.position); m.quaternion.copy(root.quaternion);
        // The model's middle line sits 1.7 m above its origin.
        m.translateY(1.72);
        m.material.uniforms.uT.value = t;
      }
      // The cloud flickers as it holds on; the front is steady.
      this.cone.material.uniforms.uK.value = this.k * (0.86 + 0.14 * Math.sin(t * 41) * Math.sin(t * 23));
      this.front.material.uniforms.uK.value = this.k;

      this.ringT += dt;
      const rk = this.ringT / 0.95;
      this.ring.visible = rk < 1;
      if (rk < 1) {
        this.ring.scale.setScalar(3 + 27 * (1 - Math.pow(1 - rk, 2.6)));
        this.ring.material.uniforms.uK.value = rk;
        this.ring.material.uniforms.uT.value = t;
      }

      // The ribbon: point 0 rides on the nozzle; every couple of metres it is left behind and the rest move down one.
      const P = this.pos.array, D = this.dir.array, B = this.born.array;
      if (burning) {
        if (!this.on) { this.n = 0; this.last.copy(tail); }
        if (this.n === 0 || tail.distanceToSquared(this.last) > 4) {
          P.copyWithin(6, 0, RIB * 6 - 6); D.copyWithin(6, 0, RIB * 6 - 6); B.copyWithin(2, 0, RIB * 2 - 2);
          this.n = Math.min(RIB, this.n === 0 ? 2 : this.n + 1);
          if (this.n === 2) this.put(1, tail, F, t);
          this.last.copy(tail);
        }
        this.put(0, tail, F, t);
      }
      this.on = burning ? 1 : 0;
      while (this.n > 0 && t - B[this.n * 2 - 1] > this.ribbon.material.uniforms.uLife.value) this.n--;
      this.ribbon.visible = this.n > 1;
      if (this.ribbon.visible) {
        this.ribbon.geometry.setDrawRange(0, (this.n - 1) * 6);
        this.ribbon.material.uniforms.uT.value = t;
        if (burning) this.pos.needsUpdate = this.dir.needsUpdate = this.born.needsUpdate = true;
      }
    }

    // Both edges of ribbon point i.
    put(i, p, F, t) {
      const P = this.pos.array, D = this.dir.array, B = this.born.array;
      for (let s = 0; s < 2; s++) {
        const o = i * 6 + s * 3;
        P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z;
        D[o] = F.x; D[o + 1] = F.y; D[o + 2] = F.z;
        B[i * 2 + s] = t;
      }
    }
  }

  class VehView {
    constructor(THREE, scene, kit, fx, arena, world) {
      this.THREE = THREE;
      this.scene = scene;
      this.kit = kit;
      this.fx = fx;
      this.arena = arena;
      this.world = world;
      // By machine id; one set for every choice of machines (game.machines), as the ids shift with it.
      this.models = new Map();
      this.fleets = new Map([['all', this.models]]);
      this.ords = new Map();
      this.cams = [0, 1, 2, 3].map(() => ({ on: false, x: 0, y: 0, z: 0, aim: 0, pitch: 0, roll: 0, fov: 70, shake: 0, kind: '', mode: 0, sight: 0, missile: 0 }));
      this.time = 0;
      const M = RH.M;
      // Own particle pools: the base's machines make far more smoke than a gunfight.
      const soft = kit.texture(RH.art.puff(false));
      this.glows = RH.fxParticles(THREE, 2600, true, soft);
      this.smoke = RH.fxParticles(THREE, 4200, false, kit.texture(RH.art.smoke()), scene.userData.smokeLight || 1);
      // A puff the eye is all but inside of thins away: it would only be a flat patch over the whole screen, and dozens
      // of those on top of each other are more than most graphics cards can lay down in a frame.
      this.smoke.material.uniforms.near.value = 0.8;
      this.sparks = RH.fxStreaks(THREE, 600);
      scene.add(this.smoke.points, this.glows.points, this.sparks.lines);

      // Tracers for shells and bullets: a stretched additive box per round in flight.
      const box = new THREE.BoxGeometry(1, 1, 1);
      this.tracerGeo = box;
      this.tracerPool = [];
      for (let i = 0; i < 160; i++) {
        const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        m.visible = false;
        m.frustumCulled = false;
        scene.add(m);
        this.tracerPool.push(m);
      }

      // Parachutes for ejected pilots.
      this.chutes = [0, 1, 2, 3].map((id) => this.makeChute(id));

      // Ground markers: where a launcher is aiming (seen only by its driver) and where a
      // missile is coming down (seen by everyone: the base's warning radar paints it).
      this.reticle = this.makeRing(0x40ff70, 0.9);
      this.reticle.visible = false;
      this.impactRings = [this.makeRing(0xff2a18, 0.8), this.makeRing(0xff2a18, 0.8)];
      for (const r of this.impactRings) r.visible = false;

      // A smoke screen: clouds kept alive from game.vsmokes.
      this.smokeEmit = 0;
      // Mushroom clouds still rising.
      this.mushrooms = [];
      this.fires = [];
      // What the Red Comets leave in the air, by machine id: built now, so its shaders compile with the world.
      this.comets = new Map();
      (arena.vehicles || []).forEach((h, i) => { if (h.kind === 'jet' && h.livery === 'comet') this.comets.set(i, new CometFx(THREE, scene, world.sunDir)); });
      // The unicorn's paper.
      this.confetti = RH.Confetti && (arena.vehicles || []).some((h) => h.kind === 'tank') ? new RH.Confetti(THREE, scene, world.sunDir) : null;
      // The landing pads of the Machine-Gun Extremes, with its emblem on them: there whether it is home or not.
      this.pads = [];
      if (RH.vehModels && RH.vehModels.mgxPad) (arena.vehicles || []).forEach((h) => { if (h.kind !== 'mgx') return; const g = RH.vehModels.mgxPad(kit, h.side === undefined ? 0 : h.side); g.position.set(h.x * M, 0.032, h.y * M); g.rotation.y = -(h.a || 0) - Math.PI / 2; scene.add(g); this.pads.push(g); });
      this.far = world.far || Math.max(600, (arena.air ? Math.max(arena.air.w, arena.air.h) : arena.w * 3) * M * 1.1);
      this.tmpV = new THREE.Vector3();
      this.tmpQ = new THREE.Quaternion();
      this.tmpM = new THREE.Matrix4();
      // Missiles, bombs, grenades and flares are built now, hidden, and used again and again: building one the
      // moment it was fired held up the picture.
      this.ordPool = new Map();
      for (const type of ['aam', 'aam', 'bomb', 'bomb', 'icbm', 'grenade', 'flare', 'flare', 'flare', 'flare', 'flare', 'flare']) this.dropOrd(this.makeOrd({ type }));
    }

    // ---- Small builders -------------------------------------------------------------------------
    makeRing(color, opacity) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending }));
      ring.rotation.x = -Math.PI / 2;
      g.add(ring);
      const inner = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.5, 48), ring.material);
      inner.rotation.x = -Math.PI / 2;
      g.add(inner);
      // Cross hairs.
      for (let i = 0; i < 4; i++) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.025), ring.material);
        bar.rotation.x = -Math.PI / 2;
        bar.rotation.z = (i * Math.PI) / 2;
        const a = (i * Math.PI) / 2;
        bar.position.set(Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72);
        bar.rotation.set(-Math.PI / 2, 0, -a);
        g.add(bar);
      }
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
      disc.rotation.x = -Math.PI / 2;
      g.add(disc);
      g.userData.ring = ring; g.userData.disc = disc;
      g.renderOrder = 5;
      this.scene.add(g);
      return g;
    }

    makeChute(id) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      // A ribbed canopy: a squashed half-dome of alternating panels, with lines to the harness.
      const team = RH.TEAM && RH.TEAM[id] ? Number.parseInt(RH.TEAM[id].main.slice(1), 16) : id ? 0x3a78d8 : 0xd84a3a;
      const panels = 16;
      for (let i = 0; i < panels; i++) {
        const geo = new THREE.SphereGeometry(3.6, 3, 8, (i / panels) * TAU, TAU / panels, 0, Math.PI * 0.42);
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: i % 2 ? team : 0xe8e2d4, roughness: 0.9, side: THREE.DoubleSide }));
        m.scale.y = 0.6;
        m.castShadow = true;
        g.add(m);
      }
      const pts = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        pts.push(new THREE.Vector3(Math.cos(a) * 3.2, 0.9, Math.sin(a) * 3.2), new THREE.Vector3(0, -5.2, 0));
      }
      const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a2a2a }));
      g.add(lines);
      g.visible = false;
      g.userData.open = 0;
      this.scene.add(g);
      return g;
    }

    // A crude stand-in if vehmodels.js is missing.
    standIn(kind, team) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      const S = { tank: [7.6, 2.4, 3.6], jet: [15, 2.2, 3], drone: [0.9, 0.3, 0.9], tel: [12, 3, 3], mgx: [2.1, 1.45, 2.1] }[kind] || [2, 2, 2];
      const m = new THREE.Mesh(new THREE.BoxGeometry(S[0], S[1], S[2]), new THREE.MeshStandardMaterial({ color: team ? 0x4a5a40 : 0x5a5040, roughness: 0.8 }));
      m.position.y = S[1] / 2;
      m.castShadow = true;
      g.add(m);
      if (kind === 'jet') {
        const w = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 11), m.material);
        w.position.y = 1.2;
        g.add(w);
      }
      return { root: g, anchors: {}, update() {} };
    }

    // World position (three, metres) of a model anchor, or of a local offset if missing.
    anchor(entry, name, fallback) {
      const a = entry.model.anchors && entry.model.anchors[name];
      const v = new this.THREE.Vector3();
      if (a && a.isObject3D) return a.getWorldPosition(v);
      if (a && a.isVector3) return v.copy(a).applyMatrix4(entry.model.root.matrixWorld);
      if (fallback) return v.set(fallback[0], fallback[1], fallback[2]).applyMatrix4(entry.model.root.matrixWorld);
      return v.copy(entry.model.root.position);
    }

    // ---- Machines -----------------------------------------------------------------------------
    entry(v) {
      // Which of its looks a machine came with: a tank or the unicorn, one of the three makes of the Machine-Gun Extreme.
      const look = (v) => (v.kind === 'mgx' ? v.mk | 0 : +!!v.uni);
      let e = this.models.get(v.id);
      if (e && e.kind === v.kind) {
        // This time the depot sent the other tank: the hull on this spot is swapped for its twin.
        if (e.pair && e.uni !== look(v)) { e.uni = look(v); e.model.root.visible = false; e.model = e.pair[e.uni]; e.model.root.visible = true; }
        return e;
      }
      const team = v.side === undefined ? 0 : v.side;
      const make = RH.vehModels && RH.vehModels[v.kind];
      let model;
      try { model = make ? make(this.kit, team, v.kind === 'mgx' ? 0 : v.home && v.home.livery) : this.standIn(v.kind, team); } catch (err) { console.error(err); model = this.standIn(v.kind, team); }
      const add = (m) => { m.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.scene.add(m.root); RH.fuse.watch(m.root); };
      add(model);
      // Both tanks stand ready from the start: building the unicorn in the middle of a match would hold up the picture.
      let pair = null;
      if (v.kind === 'tank' && make) {
        try { const u = make(this.kit, team, 'unicorn'); add(u); pair = [model, u]; pair[+!v.uni].root.visible = false; model = pair[+!!v.uni]; } catch (err) { console.error(err); }
      }
      if (v.kind === 'mgx' && make) {
        try { pair = [model]; for (let i = 1; i < RH.VEH.mgx.makes; i++) { const m = make(this.kit, team, i); add(m); pair.push(m); } } catch (err) { console.error(err); pair = null; }
        if (pair) { for (const m of pair) m.root.visible = false; model = pair[look(v)]; model.root.visible = true; }
      }
      e = {
        pair, uni: pair ? look(v) : undefined,
        kind: v.kind, model, version: v.version,
        x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: 0, roll: 0, pv: 0, rv: 0, tur: 0, gun: 0, recoil: 0,
        trackL: 0, trackR: 0, wheel: 0, rotor: 0, flapT: 0, gear: 1, canopy: 0, hatch: 0, smoothE: 0, burn: 0,
        lastSpeed: 0, emitT: 0, dustT: 0, pylonsFired: 0, fwdLag: 0, dead: false, deadT: 0, smokeT: 0,
      };
      this.models.set(v.id, e);
      return e;
    }

    // Only the machines of this match stand in the world.
    fleet(key) {
      let next = this.fleets.get(key);
      if (!next) this.fleets.set(key, next = new Map());
      if (next === this.models) return;
      const roots = (all) => { const out = []; for (const e of all.values()) for (const m of e.pair || [e.model]) out.push(m.root); return out; };
      for (const r of roots(this.models)) this.scene.remove(r);
      for (const r of roots(next)) this.scene.add(r);
      this.models = next;
    }

    // Called once per frame before rendering any view.
    update(game, dt) {
      const M = RH.M;
      this.time += dt;
      const t = this.time;
      for (const g of this.pads) g.visible = !!game.vehicles && game.vehicles.some((v) => v.kind === 'mgx');
      if (!game.vehicles) return;
      this.fleet(game.machines || 'all');
      for (const ev of game.events) this.event(game, ev);

      for (const v of game.vehicles) {
        const e = this.entry(v);
        if (e.version !== v.version || (e.dead && v.alive)) {
          // A fresh machine on its pad (or a new match, where the versions start over): snap there, clear the wreck look.
          e.version = v.version; e.x = v.x; e.y = v.y; e.z = v.z; e.yaw = v.yaw; e.dead = false; e.deadT = 0; e.pv = e.rv = e.pitch = e.roll = 0;
          if (this.comets.has(v.id)) this.comets.get(v.id).clear();
        }
        // Drawn where the match has it. (On a guest too: src/networld.js makes the way between the host's reports
        // smooth, and easing after it a second time would only make the machine trail its own controls.)
        e.x = v.x; e.y = v.y; e.z = v.z; e.yaw = v.yaw;
        if (!v.alive && !e.dead) { e.dead = true; e.deadT = 0; }
        if (e.dead) e.deadT += dt;
        const fn = this['pose_' + v.kind];
        if (fn) fn.call(this, e, v, game, dt, t);
        e.model.root.updateMatrixWorld(true);
        this.emitFor(e, v, game, dt, t);
        if (v.comet) this.emitComet(e, v, dt);
      }
      this.updateOrdnance(game, dt);
      this.updateSmokeScreens(game, dt);
      this.updateMushrooms(dt);
      this.updateChutes(game, dt);
      this.updateRings(game, dt);
      if (this.confetti) this.confetti.update(dt);
      this.glows.update(dt);
      this.smoke.update(dt);
      this.sparks.update(dt);
    }

    place(e, z) {
      const M = RH.M;
      e.model.root.position.set(e.x * M, (z === undefined ? e.z : z) * M, e.y * M);
    }

    // Ground machines: yaw from the sim; nose dip and squat from acceleration and braking, lean
    // in turns, all on springs so a stop rocks the hull forward and back.
    springBody(e, v, dt, mass) {
      const speed = v.speed || 0;
      const acc = (speed - e.lastSpeed) / Math.max(dt, 1e-3);
      e.lastSpeed = speed;
      const wantP = RH.clamp(acc / 2600, -0.06, 0.06) * mass;
      const wantR = RH.clamp(-(v.turnRate || 0) * speed / 4000, -0.05, 0.05) * mass;
      // Damped springs: stiff enough to settle in under a second.
      const kS = 60, kD = 9;
      e.pv += ((wantP - e.pitch) * kS - e.pv * kD) * dt; e.pitch += e.pv * dt;
      e.rv += ((wantR - e.roll) * kS - e.rv * kD) * dt; e.roll += e.rv * dt;
      // Firing kicks the hull back.
      if (e.kick) { e.pv += e.kick * Math.cos(e.tur || 0); e.rv -= e.kick * Math.sin(e.tur || 0); e.kick = 0; }
      // Rough ground: a little rumble with speed.
      const rumble = Math.min(1, Math.abs(speed) / 500) * 0.006;
      return { p: e.pitch + Math.sin(this.time * 23 + e.x * 0.01) * rumble, r: e.roll + Math.sin(this.time * 17.3) * rumble };
    }

    orient(e, yaw, pitch, roll) {
      // Model: forward +X, up +Y, right +Z. Sim yaw a turns +X toward +Z (sim +y).
      const r = e.model.root;
      r.rotation.order = 'YZX';
      r.rotation.set(roll, -yaw, pitch);
    }

    pose_tank(e, v, game, dt) {
      const b = e.dead ? { p: 0, r: 0 } : this.springBody(e, v, dt, 1);
      this.place(e);
      this.orient(e, e.yaw, b.p, b.r);
      e.tur = wrapFollow(e.tur, v.tur || 0, 30, dt);
      e.gun = follow(e.gun, v.gun || 0, 30, dt);
      e.recoil = Math.max(0, e.recoil - dt * 2.2);
      // Tracks run with the ground; the sim keeps the distance each side has rolled.
      e.trackL = v.trackL || 0; e.trackR = v.trackR || 0;
      e.hatch = follow(e.hatch, v.driver >= 0 ? 0 : 1, 3, dt);
      e.model.update({
        turret: e.tur, gun: e.gun, recoil: e.recoil, trackL: e.trackL * RH.M, trackR: e.trackR * RH.M, speed: (v.speed || 0) * RH.M, accel: (v.accel || 0) * RH.M,
        dmg: 1 - v.hp / v.maxHp, dead: e.dead, hatch: e.hatch, time: this.time, smoke: v.smokeCd > 20,
      }, dt);
    }

    pose_tel(e, v, game, dt) {
      const b = e.dead ? { p: 0, r: 0 } : this.springBody(e, v, dt, 0.7);
      this.place(e);
      this.orient(e, e.yaw, b.p, b.r);
      e.wheel += (v.speed || 0) * RH.M * dt / 0.55;
      e.steer = follow(e.steer || 0, RH.clamp((v.turnRate || 0) * 1.4, -0.5, 0.5), 6, dt);
      e.erect = follow(e.erect || 0, v.erect || 0, 8, dt);
      e.rig = follow(e.rig || 0, v.rig || 0, 4, dt);
      e.model.update({ erect: e.erect, outriggers: e.rig, loaded: !!v.loaded && v.missile < 0 || !!v.loaded, wheel: e.wheel, steer: e.steer, dmg: 1 - v.hp / v.maxHp, dead: e.dead, time: this.time, lights: v.mode ? 1 : 0 }, dt);
    }

    pose_drone(e, v, game, dt) {
      this.place(e);
      // Tilts into its motion like a real quad: pitch toward travel, roll into strafes.
      const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
      const fwd = (v.vx * c + v.vy * s) / 560, side = (-v.vx * s + v.vy * c) / 560;
      const tumble = v.alive ? 0 : e.deadT * 4;
      e.pitch = follow(e.pitch, v.alive ? -RH.clamp(fwd, -1, 1) * 0.35 : tumble, 6, dt);
      e.roll = follow(e.roll, v.alive ? RH.clamp(side, -1, 1) * 0.35 : tumble * 0.6, 6, dt);
      this.orient(e, e.yaw, e.pitch, e.roll);
      e.rotor = (e.rotor + (v.rotor || 0) * dt * 90) % TAU;
      const gim = RH.wrapAngle((v.cam || 0) - e.yaw);
      e.model.update({ rotor: e.rotor, spin: v.rotor || 0, gimbal: v.camP || 0, gimbalYaw: gim, grenades: v.grenades, time: this.time, dead: e.dead, docked: v.docked, light: v.driver >= 0 ? 1 : 0 }, dt);
    }

    pose_mgx(e, v, game, dt) {
      const M = RH.M, c = Math.cos(e.yaw), s = Math.sin(e.yaw), fwd = v.vx * c + v.vy * s, side = -v.vx * s + v.vy * c, up = RH.clamp((v.z - (v.floorZ || 0)) / 26, 0, 1);
      // It leans into the way it goes about its rim, and hangs a little uneasily when it hangs. The gun stays level.
      const wob = up * (v.rotor || 0) * 0.012, wantP = v.alive ? -RH.clamp(fwd / 780, -1, 1) * 0.095 * up + Math.sin(this.time * 1.7 + v.id) * wob : 0.16, wantR = v.alive ? RH.clamp(side / 780, -1, 1) * 0.095 * up + Math.sin(this.time * 1.3 + v.id * 2) * wob : 0.12;
      const kick = (e.kick || 0) * 0.012; e.kick = Math.max(0, (e.kick || 0) - dt * 14);
      e.pitch = follow(e.pitch, wantP, 6, dt); e.roll = follow(e.roll, wantR, 6, dt);
      this.orient(e, e.yaw, e.pitch + kick, e.roll);
      const r = e.model.root, h = this.tmpV.set(0, 1.45, 0).applyQuaternion(r.quaternion);
      r.position.set(e.x * M - h.x, e.z * M + 1.45 - h.y, e.y * M - h.z);
      e.rotor = follow(e.rotor, v.rotor || 0, 5, dt);
      e.model.update({ tur: v.tur || 0, gun: v.gun || 0, spool: v.spool || 0, heat: v.heat || 0, soak: v.soak || 0, lock: v.overheat > 0 && v.lockT > 0 ? v.overheat / v.lockT : 0, shot: this.time - (e.shotT || -9), rotor: e.rotor, pitch: e.pitch + kick, roll: e.roll, vx: fwd * M, dmg: 1 - v.hp / v.maxHp, dead: e.dead, look: v.driver >= 0 ? 1 : 0, time: this.time }, dt);
    }

    emit_mgx(e, v, game, dt) {
      const M = RH.M, p = e.model.root.position, rot = e.rotor, h = (v.z - (v.floorZ || 0)) * M, vx = v.vx * M, vz = v.vy * M;
      // The wash of the fan flattens out on whatever is below it.
      if (rot > 0.25 && h < 5 && Math.random() < dt * 46 * rot * (1 - h / 5)) {
        const a = rnd(0, TAU), k = rnd(3.5, 7), y = (v.floorZ || 0) * M + 0.12;
        this.smoke.add(e.x * M + Math.cos(a) * 0.9, y, e.y * M + Math.sin(a) * 0.9, Math.cos(a) * k + vx * 0.3, rnd(0.1, 0.7), Math.sin(a) * k + vz * 0.3, { color: pick([0x9a8a72, 0xa8987c]), size: 0.35, end: rnd(1.4, 2.4), life: rnd(0.6, 1.2), alpha: 0.26, drag: 2.2, soft: true });
      }
      // Stacks: a puff each turn, thicker under power. The Black Forge spits sparks.
      e.emitT -= dt * (0.4 + rot + v.speed / 700);
      if (rot > 0.1 && e.emitT <= 0) {
        e.emitT = 0.09;
        const i = (e.stack = ((e.stack || 0) + 1) % (e.model.exhausts || 1)), q = this.anchor(e, 'ex' + i, [-1.1, 1.4, 0]);
        this.smoke.add(q.x, q.y, q.z, vx * 0.35 + rnd(-0.2, 0.2), rnd(0.8, 1.5), vz * 0.35 + rnd(-0.2, 0.2), { color: pick([0x3a3834, 0x55524c]), size: 0.13, end: rnd(0.6, 1), life: rnd(0.5, 1), alpha: 0.26, drag: 1.4, gravity: -0.3, soft: true });
        if (e.model.mk === 1 && Math.random() < 0.5) this.sparks.add(q.x, q.y, q.z, vx * 0.5 + rnd(-0.8, 0.8), rnd(1.5, 3.5), vz * 0.5 + rnd(-0.8, 0.8), { color: 0xff8030, life: rnd(0.3, 0.7), len: 0.02 });
      }
      // Hot barrels smoke; shut by the heat, they pour steam until they are ready again.
      const lock = v.overheat > 0;
      if ((lock || (v.heat > 0.45 && this.time - (e.shotT || -9) > 0.12)) && Math.random() < dt * (lock ? 55 : 26 * v.heat)) {
        const a = this.anchor(e, 'vent', [1.3, 1.8, 0]), b = this.anchor(e, 'muzzle', [2.1, 1.7, 0]), k = Math.random();
        this.smoke.add(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + 0.04, a.z + (b.z - a.z) * k, vx * 0.4 + rnd(-0.25, 0.25), rnd(0.7, 1.7), vz * 0.4 + rnd(-0.25, 0.25), { color: lock ? pick([0xf2f2ee, 0xdcdcd8]) : 0xb8b4ac, size: 0.09, end: lock ? rnd(0.6, 1.1) : 0.45, life: rnd(0.5, 1.1), alpha: lock ? 0.42 : 0.2, drag: 1.5, gravity: -0.3, soft: true });
      }
    }

    // Whether player id has an eye down the sights of the gun they stand at: their own body is then in the way.
    downSights(id) { const s = this.cams[id]; return !!(s && s.on && s.kind === 'mgx' && s.sight > 0.35); }

    pose_jet(e, v, game, dt) {
      const THREE = this.THREE;
      this.place(e);
      // The sim keeps the jet's own frame: f nose, u canopy; right = f x u in three's axes.
      const f = v.f || [Math.cos(v.yaw), Math.sin(v.yaw), 0], u = v.u || [0, 0, 1];
      const F = new THREE.Vector3(f[0], f[2], f[1]).normalize();
      let U = new THREE.Vector3(u[0], u[2], u[1]);
      U.addScaledVector(F, -U.dot(F)).normalize();
      if (!Number.isFinite(U.x) || U.lengthSq() < 0.5) U.set(0, 1, 0);
      const R = new THREE.Vector3().crossVectors(F, U).normalize();
      this.tmpM.makeBasis(F, U, R);
      e.model.root.quaternion.setFromRotationMatrix(this.tmpM);
      e.gear = follow(e.gear, v.gear || 0, 6, dt);
      e.wheel += (v.ground ? v.speed : 0) * RH.M * dt / 0.4;
      const air = !v.ground;
      e.flapT = follow(e.flapT, air ? (v.speed < 1600 && v.gear > 0.2 ? 0.5 : 0) : (v.throttle > 0.5 ? 0.35 : 0.15), 3, dt);
      e.canopy = follow(e.canopy, v.driver < 0 && v.ground && v.speed < 40 ? 1 : 0, 2.2, dt);
      e.ail = follow(e.ail || 0, v.ail || 0, 14, dt);
      e.elev = follow(e.elev || 0, v.elev || 0, 14, dt);
      e.rud = follow(e.rud || 0, v.rud || 0, 14, dt);
      e.throttle = follow(e.throttle || 0, v.throttle || 0, 4, dt);
      e.burnerV = follow(e.burnerV || 0, v.burner || 0, 6, dt);
      e.brake = follow(e.brake || 0, v.driver >= 0 && v.throttle < 0.03 && v.speed > (v.ground ? 200 : 1400) ? 1 : 0, 4, dt);
      e.model.update({
        gear: e.gear, aileron: e.ail, elevator: e.elev, rudder: e.rud, flaps: e.flapT, airbrake: e.brake, throttle: e.throttle, burner: e.burnerV,
        canopy: e.canopy, wheel: e.wheel, missiles: v.missiles, bombs: v.bombs, time: this.time, dmg: 1 - v.hp / v.maxHp, dead: e.dead, pilot: v.driver >= 0,
        boom: (e.boom = follow(e.boom || 0, v.alive && v.boomT > 0 ? 1 : 0, 9, dt)),
      }, dt);
    }

    // ---- Exhaust, dust, vapour, fire ------------------------------------------------------------
    emitFor(e, v, game, dt, t) {
      const M = RH.M, root = e.model.root;
      const hpK = v.hp / v.maxHp;
      // Damage: thin grey smoke under half, black smoke and flames when nearly gone, a pyre when dead.
      if (v.alive && hpK < 0.55 && Math.random() < dt * (hpK < 0.2 ? 40 : 14)) {
        const p = root.position;
        const up = v.kind === 'drone' ? 0.1 : v.kind === 'jet' ? 0.6 : v.kind === 'mgx' ? 0.9 : 2.2;
        const dark = hpK < 0.25;
        this.smoke.add(p.x + rnd(-0.6, 0.6), p.y + up, p.z + rnd(-0.6, 0.6), rnd(-0.3, 0.3) - v.vx * M * 0.2, rnd(1.2, 2.4), rnd(-0.3, 0.3) - v.vy * M * 0.2,
          { color: dark ? pick([0x141210, 0x1e1a16]) : pick([0x5a5650, 0x6a665e]), size: 0.8, end: dark ? 5 : 3.2, life: rnd(2, 3.6), alpha: dark ? 0.75 : 0.45, drag: 0.5, gravity: -0.3, soft: true });
        if (hpK < 0.2) this.glows.add(p.x + rnd(-0.5, 0.5), p.y + up, p.z + rnd(-0.5, 0.5), rnd(-0.3, 0.3), rnd(1, 2.5), rnd(-0.3, 0.3), { color: pick([0xff7020, 0xff9a30, 0xff5010]), size: rnd(0.6, 1.1), end: 0.1, life: rnd(0.3, 0.6), drag: 1 });
      }
      if (!v.alive) {
        // The wreck burns: a column of black smoke, flames licking at the base, sparks now and then.
        const p = root.position;
        const fade = RH.clamp(1 - e.deadT / 26, 0.15, 1);
        if (Math.random() < dt * 30 * fade) this.smoke.add(p.x + rnd(-1, 1), p.y + 1.5, p.z + rnd(-1, 1), rnd(-0.4, 0.4) + 0.4, rnd(2, 3.5), rnd(-0.4, 0.4), { color: pick([0x0e0c0a, 0x1a1612, 0x24201a]), size: 1.4, end: rnd(7, 10), life: rnd(4, 7), alpha: 0.8 * fade, drag: 0.35, gravity: -0.35, soft: true });
        if (Math.random() < dt * 34 * fade) this.glows.add(p.x + rnd(-1.4, 1.4), p.y + rnd(0.4, 1.6), p.z + rnd(-1.4, 1.4), rnd(-0.3, 0.3), rnd(1.5, 3), rnd(-0.3, 0.3), { color: pick([0xff6a18, 0xff9030, 0xffb040, 0xff4a10]), size: rnd(0.9, 1.8), end: 0.2, life: rnd(0.35, 0.7), drag: 0.8 });
        if (Math.random() < dt * 3 * fade) this.sparks.add(p.x, p.y + 1, p.z, rnd(-3, 3), rnd(3, 7), rnd(-3, 3), { color: 0xff8030, life: rnd(0.6, 1.2), len: 0.03 });
        if (Math.random() < dt * 4 * fade) this.fx.light(p.x, p.y + 1.6, p.z, 0xff7020, 40 * fade, 0.35);
        return;
      }
      const fn = this['emit_' + v.kind];
      if (fn) fn.call(this, e, v, game, dt, t);
    }

    emit_tank(e, v, game, dt) {
      const M = RH.M;
      this.groundExtras(e, v, dt, 1.6, 7.6);
      const speed = Math.abs(v.speed || 0), throttle = RH.clamp(Math.abs(v.accel || 0) / 600 + speed / 700, 0, 1);
      // The unicorn sheds glitter from its mane, and runs on something that burns pink.
      if (v.uni && this.confetti && speed > 60 && Math.random() < dt * speed / 40) {
        const p = e.model.root.position, c = Math.cos(e.yaw), s = Math.sin(e.yaw), a = rnd(-3, 1.4), b = rnd(-2, -0.4);
        this.confetti.add(this.confetti.flakes, p.x + c * a - s * b, 2.5, p.z + s * a + c * b, -c * 1.5, rnd(0.4, 1.4), -s * 1.5, { size: rnd(0.03, 0.06), life: rnd(1.6, 3) });
      }
      // Diesel exhaust: a puff each stroke, black when the throttle opens.
      e.emitT -= dt;
      if (e.emitT <= 0) {
        e.emitT = 0.09 - throttle * 0.04;
        for (const side of ['exhaustL', 'exhaustR']) {
          const p = this.anchor(e, side, [-3.6, 1.6, side === 'exhaustL' ? -1.2 : 1.2]);
          const back = -1, c = Math.cos(e.yaw), s = Math.sin(e.yaw);
          this.smoke.add(p.x, p.y, p.z, c * back * 0.8 + rnd(-0.2, 0.2), 0.6 + rnd(0, 0.4), s * back * 0.8 + rnd(-0.2, 0.2),
            { color: v.uni ? pick([0xe89ab8, 0xc9a0e0, 0xf0b8c8]) : throttle > 0.6 ? 0x1a1816 : 0x3a3834, size: 0.25, end: 1.6 + throttle, life: rnd(0.8, 1.4), alpha: 0.18 + throttle * 0.35, drag: 1.4, gravity: -0.4, soft: true });
          if (throttle > 0.4) this.glows.add(p.x, p.y, p.z, 0, 0.2, 0, { color: 0x8a6040, size: 0.05, end: 0.01, life: 0.08, alpha: 0.5 });
        }
      }
      // Dust kicked up by the tracks, thrown back and up, heavier in turns.
      e.dustT -= dt * (speed / 260 + Math.abs(v.turnRate || 0) * 1.5);
      if (e.dustT <= 0) {
        e.dustT = 0.05;
        const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
        for (const side of [-1, 1]) {
          const lx = -3.2, lz = side * 1.6;
          const p = e.model.root.position;
          const x = p.x + c * lx - s * lz, z = p.z + s * lx + c * lz;
          this.smoke.add(x + rnd(-0.3, 0.3), 0.3, z + rnd(-0.3, 0.3), -c * speed * M * 0.12 + rnd(-0.5, 0.5), rnd(0.6, 1.4), -s * speed * M * 0.12 + rnd(-0.5, 0.5),
            { color: pick([0x8a7a62, 0x9a8a70, 0x7a6c58]), size: 0.6, end: rnd(2.8, 4), life: rnd(1.4, 2.4), alpha: 0.35, drag: 1.6, gravity: -0.05, soft: true });
        }
      }
    }

    // Extra life for tracked and wheeled machines: a pivot on the spot churns dirt off both track
    // ends in opposite directions, a hard stop ploughs a bow wave of dust out in front, and an
    // engine start coughs black smoke (e.start is set by the venter event).
    groundExtras(e, v, dt, half, len) {
      const M = RH.M, speed = v.speed || 0, turn = v.turnRate || 0;
      const p = e.model.root.position, c = Math.cos(e.yaw), s = Math.sin(e.yaw);
      const at = (f, l) => [p.x + c * f - s * l, p.z + s * f + c * l];
      if (Math.abs(turn) > 0.25 && Math.abs(speed) < 140 && Math.random() < dt * 28 * Math.min(1, Math.abs(turn))) {
        const side = Math.random() < 0.5 ? -1 : 1, end = Math.random() < 0.5 ? -1 : 1;
        const [x, z] = at(end * len * 0.45, side * half);
        // The track end sweeps sideways: dirt flies out along the sweep.
        const sweep = turn * end * 6;
        for (let i = 0; i < 2; i++) this.smoke.add(x + rnd(-0.3, 0.3), 0.25, z + rnd(-0.3, 0.3), -s * sweep + rnd(-0.6, 0.6), rnd(0.5, 1.6), c * sweep + rnd(-0.6, 0.6),
          { color: pick([0x7a6a52, 0x8a7a62, 0x6a5c48]), size: 0.4, end: rnd(1.6, 2.6), life: rnd(0.8, 1.4), alpha: 0.4, drag: 1.8, gravity: 0.3, soft: true });
        if (Math.random() < 0.4) this.sparks.add(x, 0.2, z, -s * sweep * 0.8, rnd(1.5, 3), c * sweep * 0.8, { color: 0x5a4a38, life: rnd(0.3, 0.6), len: 0.04 });
      }
      const acc = v.accel || 0;
      if (Math.abs(speed) > 140 && acc * speed < 0 && Math.abs(acc) > 300 && Math.random() < dt * 40) {
        const dir = Math.sign(speed);
        for (const side of [-1, 1]) {
          const [x, z] = at(dir * len * 0.5, side * half);
          this.smoke.add(x + rnd(-0.4, 0.4), 0.3, z + rnd(-0.4, 0.4), c * dir * Math.abs(speed) * M * 0.35 + rnd(-0.8, 0.8), rnd(0.4, 1.2), s * dir * Math.abs(speed) * M * 0.35 + rnd(-0.8, 0.8),
            { color: pick([0x9a8a70, 0x8a7a62]), size: 0.6, end: rnd(2.4, 3.6), life: rnd(1.2, 2), alpha: 0.4, drag: 2, soft: true });
        }
      }
      if (e.start > 0) {
        const k = e.start;
        e.start = Math.max(0, e.start - dt);
        if (Math.random() < dt * 60 * k) {
          const [x, z] = at(-len * 0.48, rnd(-half * 0.6, half * 0.6));
          this.smoke.add(x, 1.4 + rnd(0, 0.4), z, -c * 1.6 + rnd(-0.4, 0.4), rnd(1.2, 2.4), -s * 1.6 + rnd(-0.4, 0.4),
            { color: pick([0x0e0c0a, 0x1a1714]), size: 0.5, end: rnd(2.4, 3.4), life: rnd(1.4, 2.2), alpha: 0.6 * k, drag: 1, gravity: -0.4, soft: true });
        }
      }
    }

    emit_tel(e, v, game, dt) {
      this.groundExtras(e, v, dt, 1.5, 11);
      const speed = Math.abs(v.speed || 0);
      e.emitT -= dt;
      if (e.emitT <= 0) {
        e.emitT = 0.12;
        const p = this.anchor(e, 'cab', [4.8, 3.4, -1.3]);
        this.smoke.add(p.x, p.y + 0.8, p.z, rnd(-0.2, 0.2), 1.2, rnd(-0.2, 0.2), { color: speed > 100 ? 0x24221e : 0x4a4640, size: 0.2, end: 1.4, life: 1.1, alpha: 0.3, drag: 1, gravity: -0.4, soft: true });
      }
      if (speed > 60 && Math.random() < dt * speed / 25) {
        const p = e.model.root.position, c = Math.cos(e.yaw), s = Math.sin(e.yaw);
        const lx = rnd(-5, 4), side = Math.random() < 0.5 ? -1.5 : 1.5;
        this.smoke.add(p.x + c * lx - s * side, 0.3, p.z + s * lx + c * side, rnd(-0.4, 0.4), rnd(0.5, 1), rnd(-0.4, 0.4), { color: 0x8a7a62, size: 0.6, end: 3, life: 1.8, alpha: 0.3, drag: 1.5, soft: true });
      }
      // A missile ready on the rail breathes off cold oxidiser vapour.
      if (v.loaded && (v.erect || 0) > 0.9 && Math.random() < dt * 8) {
        const p = this.anchor(e, 'missileBase', [-4, 3, 0]);
        this.smoke.add(p.x + rnd(-0.4, 0.4), p.y + rnd(0, 6), p.z + rnd(-0.4, 0.4), rnd(-0.2, 0.2), -0.4, rnd(-0.2, 0.2), { color: 0xd8dce0, size: 0.4, end: 1.6, life: 1.4, alpha: 0.3, drag: 1, gravity: 0.6, soft: true });
      }
    }

    emit_drone(e, v, game, dt) {
      // Rotor wash: dust rings under it when low and spinning.
      const h = v.z * RH.M;
      if ((v.rotor || 0) > 0.3 && h < 6 && Math.random() < dt * 40 * (1 - h / 6)) {
        const p = e.model.root.position, a = rnd(0, TAU), r = rnd(0.3, 1.2);
        this.smoke.add(p.x + Math.cos(a) * r, 0.1, p.z + Math.sin(a) * r, Math.cos(a) * 3, 0.15, Math.sin(a) * 3, { color: 0x9a8a72, size: 0.25, end: 1.4, life: 0.8, alpha: 0.25, drag: 2.5, soft: true });
      }
      // Diving on a strike: a red strobe and a smoke streak behind it.
      if (v.striking) {
        const p = e.model.root.position;
        if (Math.random() < dt * 50) this.smoke.add(p.x, p.y, p.z, 0, 0.2, 0, { color: 0x3a3632, size: 0.2, end: 0.9, life: 0.6, alpha: 0.45, drag: 2, soft: true });
        if (Math.floor(this.time * 10) % 2 === 0) this.glows.add(p.x, p.y + 0.05, p.z, 0, 0, 0, { color: 0xff2010, size: 0.35, end: 0.1, life: 0.06 });
      }
      // The nav lights blink.
      if (v.driver >= 0 && Math.floor(this.time * 1.5) !== Math.floor((this.time - dt) * 1.5)) {
        const p = e.model.root.position;
        this.glows.add(p.x, p.y - 0.05, p.z, 0, 0, 0, { color: v.side ? 0x40a0ff : 0xff4030, size: 0.12, end: 0.04, life: 0.12 });
      }
    }

    emit_jet(e, v, game, dt) {
      const M = RH.M;
      const nozzle = this.anchor(e, 'nozzle', [-7.4, 1.1, 0]);
      const f = v.f || [1, 0, 0];
      const F = { x: f[0], y: f[2], z: f[1] };
      const vel = { x: v.vx * M, y: v.vz * M, z: v.vy * M };
      const thr = v.throttle || 0, burner = v.burner || 0;
      // Heat shimmer and a faint grey trail; afterburner: shock diamonds glow and an orange core.
      if (Math.random() < dt * (20 + thr * 40)) {
        this.smoke.add(nozzle.x - F.x * 1.2, nozzle.y - F.y * 1.2, nozzle.z - F.z * 1.2, vel.x * 0.2 - F.x * 4, vel.y * 0.2 - F.y * 4, vel.z * 0.2 - F.z * 4,
          { color: 0x6a6660, size: 0.4, end: 2.4 + thr * 2, life: rnd(0.6, 1.2), alpha: 0.06 + thr * 0.1, drag: 1.5, soft: true });
      }
      if (burner > 0.1) {
        for (let i = 0; i < 3; i++) {
          const d = 0.8 + i * 1.3;
          this.glows.add(nozzle.x - F.x * d, nozzle.y - F.y * d, nozzle.z - F.z * d, vel.x * 0.9, vel.y * 0.9, vel.z * 0.9, { color: i ? 0xff7a30 : 0xffd8a0, size: (1.2 - i * 0.25) * burner, end: 0.2, life: 0.06, alpha: 0.9 * burner });
        }
        if (Math.random() < dt * 4) this.fx.light(nozzle.x - F.x * 2, nozzle.y - F.y * 2, nozzle.z - F.z * 2, 0xff8a40, 60 * burner, 0.15);
      }
      // Vapour off the wingtips in hard pulls, and a condensation cone near the speed of sound.
      const g = v.g || 1;
      if (!v.ground && g > 4.5) {
        const k = RH.clamp((g - 4.5) / 4, 0, 1);
        for (const tip of ['tipL', 'tipR']) {
          if (Math.random() > dt * 60 * k) continue;
          const p = this.anchor(e, tip, [-2.5, 1.2, tip === 'tipL' ? -4.8 : 4.8]);
          this.smoke.add(p.x, p.y, p.z, vel.x * 0.05, vel.y * 0.05, vel.z * 0.05, { color: 0xf0f4f8, size: 0.12, end: 0.5, life: 0.7 + k * 0.5, alpha: 0.55 * k, drag: 0.6, soft: true });
        }
        if (g > 6.5 && Math.random() < dt * 30 * k) {
          // Vapour over the wing in the pull.
          const p = e.model.root.position;
          const U = v.u ? { x: v.u[0], y: v.u[2], z: v.u[1] } : { x: 0, y: 1, z: 0 };
          this.smoke.add(p.x + U.x * 1.2 + rnd(-1, 1), p.y + U.y * 1.2, p.z + U.z * 1.2 + rnd(-1, 1), vel.x * 0.6, vel.y * 0.6, vel.z * 0.6, { color: 0xf4f6f8, size: 1.2, end: 2.4, life: 0.25, alpha: 0.35 * k, drag: 2, soft: true });
        }
      }
      const speed = Math.hypot(v.vx, v.vy, v.vz);
      if (!v.ground && speed > 2600 && Math.random() < dt * 30) {
        const p = e.model.root.position;
        this.smoke.add(p.x + F.x * 2, p.y + F.y * 2, p.z + F.z * 2, vel.x * 0.85, vel.y * 0.85, vel.z * 0.85, { color: 0xf8fafc, size: 2.4, end: 3.6, life: 0.2, alpha: 0.18, drag: 1, soft: true });
      }
      // Low over the ground: the jet blast whips up dust.
      const h = v.z * M;
      if (thr > 0.3 && h < 12 && Math.random() < dt * 40 * thr * (1 - h / 12)) {
        const x = nozzle.x - F.x * 4, z = nozzle.z - F.z * 4;
        this.smoke.add(x + rnd(-1, 1), 0.2, z + rnd(-1, 1), -F.x * 8 + rnd(-2, 2), rnd(0.4, 1.2), -F.z * 8 + rnd(-2, 2), { color: 0x8a7e6c, size: 0.8, end: 4, life: rnd(1, 1.8), alpha: 0.3, drag: 1.6, soft: true });
      }
      // Touchdown: a puff of tyre smoke.
      if (e.touch) {
        e.touch = 0;
        const p = e.model.root.position;
        for (let i = 0; i < 12; i++) this.smoke.add(p.x + rnd(-1.5, 1.5), 0.2, p.z + rnd(-1.5, 1.5), vel.x * 0.3 + rnd(-1, 1), rnd(0.3, 1), vel.z * 0.3 + rnd(-1, 1), { color: 0xd8d4cc, size: 0.5, end: 2.2, life: rnd(1, 1.8), alpha: 0.45, drag: 1.5, soft: true });
      }
    }

    // The Red Comet in and after its burst: cone, front, ring and ribbon, the long flame, and what a low pass does below.
    emitComet(e, v, dt) {
      const c = this.comets.get(v.id);
      if (!c) return;
      const M = RH.M, f = v.f || [1, 0, 0], F = this.tmpV.set(f[0], f[2], f[1]);
      const burning = !!v.alive && v.boomT > 0, sonic = burning && !!v.sonic;
      if (!burning && !c.on && !c.ribbon.visible && !c.ring.visible && !c.cone.visible) return;
      const n = this.anchor(e, 'nozzle', [-7.2, 1.7, 0]);
      c.step(e.model.root, n, F, burning, sonic, dt);
      if (!burning) return;
      const vx = v.vx * M, vy = v.vz * M, vz = v.vy * M;
      // Sparks and gobbets of flame shed along the ribbon.
      if (Math.random() < dt * 90) this.glows.add(n.x - F.x * 2, n.y - F.y * 2, n.z - F.z * 2, vx * 0.12 + rnd(-3, 3), vy * 0.12 + rnd(-3, 3), vz * 0.12 + rnd(-3, 3), { color: pick([0xff5a20, 0xff8a38, 0xff3414]), size: rnd(0.4, 0.9), end: 0.05, life: rnd(0.25, 0.6), drag: 1.5, gravity: 2 });
      if (Math.random() < dt * 60) this.sparks.add(n.x - F.x * 2, n.y - F.y * 2, n.z - F.z * 2, vx * 0.2 + rnd(-7, 7), vy * 0.2 + rnd(-7, 7), vz * 0.2 + rnd(-7, 7), { color: 0xff7038, life: rnd(0.3, 0.8), len: 0.03 });
      if (Math.random() < dt * 9) this.fx.light(n.x - F.x * 3, n.y - F.y * 3, n.z - F.z * 3, 0xff6430, 110, 0.12);
      // A low pass: the ground jumps, and two curling walls of dust are thrown out along the line it flew.
      const h = v.z * M;
      if (!sonic || h > 17.5) return;
      const x = e.model.root.position.x, z = e.model.root.position.z, near = 1 - h / 17.5;
      e.quakeT = (e.quakeT || 0) - dt;
      if (e.quakeT <= 0) { e.quakeT = 0.05; this.fx.quakes.push({ x, z, k: 0.8 + near }); }
      const fl = Math.hypot(F.x, F.z) || 1, rx = -F.z / fl, rz = F.x / fl;
      // (Half as many as it takes to look thick, each half as dense again: the same wall for half the drawing. Counted
      // over time, so a fast screen does not throw up more of it than a slow one.)
      e.dust = Math.min(8, (e.dust || 0) + dt * 200 * (0.4 + near * 0.6));
      const count = Math.floor(e.dust);
      e.dust -= count;
      for (let i = 0; i < count; i++) {
        const s = (e.dustS = -(e.dustS || 1)), back = Math.random() * Math.hypot(vx, vz) * dt, out = rnd(1, 3) + h * 0.35;
        this.smoke.add(x - F.x / fl * back + rx * s * out, 0.25, z - F.z / fl * back + rz * s * out, rx * s * rnd(9, 17) + F.x * rnd(2, 6), rnd(1.5, 5), rz * s * rnd(9, 17) + F.z * rnd(2, 6),
          { color: pick([0xa8946e, 0xb8a680, 0x94825e]), size: 0.9, end: rnd(4.5, 7), life: rnd(1.3, 2.6), alpha: 0.66 * (0.4 + near * 0.6), drag: 2.1, gravity: 0.6, soft: true });
      }
    }

    // ---- Events ---------------------------------------------------------------------------------
    event(game, ev) {
      const M = RH.M;
      let X = (ev.x || 0) * M, Y = (ev.z || 0) * M, Z = (ev.y || 0) * M;
      if (game.guest && ev.vid !== undefined) {
        // On a guest the machine is not drawn where it was when the host fired: the flash goes on the gun as drawn.
        const v = game.vehicles[ev.vid];
        if (ev.type === 'vfire') {
          const m = game.vehMuzzle ? game.vehMuzzle(v, ev.weapon, ev.pylon) : null;
          if (m) {
            X = m[0] * M; Y = m[2] * M; Z = m[1] * M;
            ev = Object.assign({}, ev, { dx: m[3], dy: m[4], dz: m[5] });
          }
        } else if (ev.type === 'vsonic' && v && v.alive) { X = v.x * M; Y = v.z * M; Z = v.y * M; }
      }
      switch (ev.type) {
        case 'vfire': this.muzzle(game, ev, X, Y, Z); break;
        case 'vboom': {
          const r = (ev.r || 200) * M;
          this.blast(X, Y, Z, r, ev.weapon);
          break;
        }
        case 'vdestroy': this.destroyed(game, ev, X, Y, Z); break;
        case 'vcrash': this.blast(X, Math.max(0.3, Y), Z, 7, 'crash'); break;
        case 'vintercept': this.blast(X, Y, Z, 9, 'intercept'); break;
        case 'icbmhit': this.mushroom(X, Z, (ev.r || 660) * M); break;
        case 'icbm': this.launchCloud(game, ev); break;
        case 'vimpact': this.impact(ev, X, Y, Z); break;
        case 'vhit': {
          // Metal struck: sparks off the armour.
          const n = ev.weapon === 'shell' || ev.weapon === 'aam' ? 0 : 10;
          for (let i = 0; i < n; i++) this.sparks.add(X, Y, Z, rnd(-4, 4), rnd(0, 5), rnd(-4, 4), { color: 0xffc070, life: rnd(0.15, 0.4), len: 0.02 });
          if (n) this.glows.add(X, Y, Z, 0, 0, 0, { color: 0xfff0c0, size: 0.35, end: 0.05, life: 0.06 });
          break;
        }
        case 'vthunder': {
          // Lit: a white-hot kick out of the tail.
          const e = this.models.get(ev.vid);
          const n = e ? this.anchor(e, 'nozzle', [-7.2, 1.7, 0]) : this.tmpV.set(X, Y, Z).clone();
          this.fx.sprite(n.x, n.y, n.z, 0xffc8a0, 2.4, 9, 0.18, 1, true);
          this.fx.light(n.x, n.y, n.z, 0xff7038, 200, 0.3, true);
          for (let i = 0; i < 18; i++) this.glows.add(n.x, n.y, n.z, -ev.dx * rnd(4, 30) + rnd(-5, 5), -ev.dz * rnd(4, 30) + rnd(-5, 5), -ev.dy * rnd(4, 30) + rnd(-5, 5), { color: pick([0xffb070, 0xff6a30]), size: rnd(0.6, 1.3), end: 0.1, life: rnd(0.15, 0.35), drag: 3 });
          this.kick(ev.vid, 0.6);
          break;
        }
        case 'vsonic': {
          const c = this.comets.get(ev.vid), y = Y + 1.72;
          if (c) c.burst(X, y, Z, ev.dx, ev.dz, ev.dy);
          // Rags of cloud thrown out with the ring, square to the line of flight.
          const F = new this.THREE.Vector3(ev.dx, ev.dz, ev.dy).normalize();
          const A = new this.THREE.Vector3(0, 1, 0).cross(F);
          if (A.lengthSq() < 0.01) A.set(1, 0, 0);
          A.normalize();
          const B = new this.THREE.Vector3().crossVectors(F, A);
          for (let i = 0; i < 40; i++) {
            const a = (i / 40) * TAU + rnd(-0.06, 0.06), ca = Math.cos(a), sa = Math.sin(a), k = rnd(34, 52);
            const ox = A.x * ca + B.x * sa, oy = A.y * ca + B.y * sa, oz = A.z * ca + B.z * sa;
            this.smoke.add(X + ox * 3, y + oy * 3, Z + oz * 3, ox * k + F.x * 9, oy * k + F.y * 9, oz * k + F.z * 9, { color: 0xf2f5f8, size: 1.1, end: rnd(3.4, 5), life: rnd(0.5, 1), alpha: 0.34, drag: 2.3, soft: true });
          }
          this.fx.quakes.push({ x: X, z: Z, k: Math.max(0, 1.5 - Y / 40) });
          // Low enough, and it slams a ring of dust out across the ground below.
          if (Y < 20) for (let i = 0; i < 44; i++) {
            const a = (i / 44) * TAU, k = rnd(16, 26) * (1 - Y / 30);
            this.smoke.add(X + Math.cos(a) * 2, 0.3, Z + Math.sin(a) * 2, Math.cos(a) * k, rnd(0.6, 2.4), Math.sin(a) * k, { color: pick([0xa8946e, 0xb8a680]), size: 1, end: rnd(5, 7.5), life: rnd(1.4, 2.4), alpha: 0.42, drag: 1.7, gravity: 0.3, soft: true });
          }
          this.kick(ev.vid, 1);
          break;
        }
        case 'vland': { const e = this.models.get(ev.vid); if (e) e.touch = 1; break; }
        case 'venter': {
          const e = this.models.get(ev.vid);
          if (!e) break;
          if (ev.kind === 'tank' || ev.kind === 'tel') {
            // The engine catches: a cough of black smoke and the hull shudders on its springs.
            e.start = 1.1;
            e.pv = (e.pv || 0) - 0.35; e.rv = (e.rv || 0) + (Math.random() < 0.5 ? -0.25 : 0.25);
          } else if (ev.kind === 'mgx') {
            // The fan bites: dust thrown out all round, both stacks cough.
            for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; this.smoke.add(X + Math.cos(a) * 0.8, Y * 0 + 0.12, Z + Math.sin(a) * 0.8, Math.cos(a) * 7, 0.3, Math.sin(a) * 7, { color: 0x9a8a72, size: 0.4, end: 2, life: rnd(0.8, 1.3), alpha: 0.36, drag: 2.3, soft: true }); }
            for (let i = 0; i < 8; i++) { const q = this.anchor(e, 'ex' + (i % (e.model.exhausts || 1)), [-1.1, 1.4, 0]); this.smoke.add(q.x, q.y, q.z, rnd(-0.4, 0.4), rnd(1, 2.4), rnd(-0.4, 0.4), { color: 0x24211e, size: 0.2, end: 1.2, life: rnd(0.8, 1.4), alpha: 0.5, drag: 1.2, soft: true }); }
          } else if (ev.kind === 'drone') {
            // Rotors spin up: a ring of dust blown flat off the pad.
            for (let i = 0; i < 18; i++) {
              const a = (i / 18) * TAU;
              this.smoke.add(X + Math.cos(a) * 0.4, 0.1, Z + Math.sin(a) * 0.4, Math.cos(a) * 4.5, 0.2, Math.sin(a) * 4.5, { color: 0x9a8a72, size: 0.25, end: 1.2, life: 0.9, alpha: 0.35, drag: 2.4, soft: true });
            }
          } else if (ev.kind === 'jet') {
            // Engine light-off: a heat-flash at the nozzle.
            const n = this.anchor(e, 'nozzle', [-7.4, 1.1, 0]);
            this.glows.add(n.x, n.y, n.z, 0, 0, 0, { color: 0xffa040, size: 1.4, end: 0.2, life: 0.3 });
            for (let i = 0; i < 6; i++) this.smoke.add(n.x, n.y, n.z, rnd(-0.6, 0.6), rnd(0, 0.6), rnd(-0.6, 0.6), { color: 0x4a4640, size: 0.4, end: 2, life: rnd(1, 1.6), alpha: 0.35, drag: 1.2, soft: true });
          }
          break;
        }
        case 'vsmoke': this.smokeLaunch(game, ev); break;
        case 'eject': {
          // Canopy away and the seat's rocket: a flash, a smoke streak straight up.
          for (let i = 0; i < 20; i++) this.smoke.add(X + rnd(-0.3, 0.3), Y - i * 0.4, Z + rnd(-0.3, 0.3), rnd(-0.4, 0.4), rnd(0, 1), rnd(-0.4, 0.4), { color: 0xcac6be, size: 0.4, end: 2, life: rnd(1.5, 3), alpha: 0.5, drag: 1, soft: true });
          this.glows.add(X, Y, Z, 0, -2, 0, { color: 0xffc070, size: 2.2, end: 0.3, life: 0.25 });
          this.fx.light(X, Y, Z, 0xffa040, 80, 0.3);
          break;
        }
        case 'voverheat': {
          // Too much: the whole gun goes up in steam.
          const e = this.models.get(ev.vid);
          if (!e || e.kind !== 'mgx') break;
          const a = this.anchor(e, 'vent', [1.3, 1.8, 0]), b = this.anchor(e, 'muzzle', [2.1, 1.7, 0]);
          for (let i = 0; i < 34; i++) { const k = Math.random(); this.smoke.add(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k, rnd(-2.4, 2.4), rnd(0.6, 3.4), rnd(-2.4, 2.4), { color: pick([0xffffff, 0xe6e6e2]), size: 0.14, end: rnd(0.9, 1.7), life: rnd(0.6, 1.3), alpha: 0.5, drag: 2.6, soft: true }); }
          for (let i = 0; i < 12; i++) this.sparks.add(b.x, b.y, b.z, rnd(-3, 3), rnd(0, 4), rnd(-3, 3), { color: 0xff7a30, life: rnd(0.3, 0.7), len: 0.02 });
          this.fx.light(a.x, a.y, a.z, 0xff5a20, 26, 0.35);
          this.kick(ev.vid, 0.8);
          break;
        }
        case 'vcool': {
          const e = this.models.get(ev.vid); if (!e || e.kind !== 'mgx') break;
          const b = this.anchor(e, 'muzzle', [2.1, 1.7, 0]);
          for (let i = 0; i < 6; i++) this.smoke.add(b.x, b.y, b.z, rnd(-0.8, 0.8), rnd(0.2, 1.2), rnd(-0.8, 0.8), { color: 0xe6e6e2, size: 0.08, end: 0.6, life: 0.6, alpha: 0.35, drag: 2, soft: true });
          break;
        }
        case 'vdrop': break;
        case 'vbump': {
          for (let i = 0; i < 8; i++) this.smoke.add(X + rnd(-1, 1), 0.3, Z + rnd(-1, 1), rnd(-1.5, 1.5), rnd(0.3, 1.2), rnd(-1.5, 1.5), { color: 0x8a7a62, size: 0.5, end: 2.4, life: 1.4, alpha: 0.35, drag: 1.8, soft: true });
          break;
        }
        case 'vspawn': break;
        case 'vwreckland': this.blast(X, 0.5, Z, 5, 'crash'); break;
        default: break;
      }
    }

    // Jolts the camera of whoever is flying machine vid.
    kick(vid, k) { for (const s of this.cams) if (s.on && s.vid === vid) s.kick = Math.max(s.kick || 0, k); }

    muzzle(game, ev, X, Y, Z) {
      const dx = ev.dx || 0, dy = ev.dz || 0, dz = ev.dy || 0;
      const e = this.models.get(ev.vid);
      switch (ev.weapon) {
        case 'shell': {
          // The main gun: a white-hot flash, a fireball shoved out the bore, a dust ring blown off
          // the ground, the muzzle brake's side jets, and a long lingering grey cloud.
          this.fx.light(X, Y, Z, 0xffb060, 260, 0.18, true);
          this.fx.sprite(X + dx * 1.5, Y + dy * 1.5, Z + dz * 1.5, 0xfff0d0, 1.5, 6.5, 0.12, 1, true);
          this.fx.sprite(X + dx * 3, Y + dy * 3, Z + dz * 3, 0xff8a30, 2, 7, 0.22, 0.85);
          for (let i = 0; i < 22; i++) {
            const k = rnd(0.5, 1);
            this.glows.add(X, Y, Z, dx * 30 * k + rnd(-2, 2), dy * 30 * k + rnd(-2, 2), dz * 30 * k + rnd(-2, 2), { color: pick([0xffd080, 0xff9a40]), size: rnd(0.5, 1.2), end: 0.1, life: rnd(0.08, 0.18), drag: 6 });
          }
          // Side blasts out of the muzzle brake.
          const sx = -dz, sz = dx;
          for (const side of [-1, 1]) for (let i = 0; i < 6; i++) this.glows.add(X, Y, Z, sx * side * rnd(12, 20), rnd(-1, 1), sz * side * rnd(12, 20), { color: 0xffb060, size: 0.6, end: 0.1, life: 0.1, drag: 8 });
          for (let i = 0; i < 26; i++) {
            const k = rnd(0.1, 1);
            this.smoke.add(X + dx * k * 4, Y + dy * k * 4, Z + dz * k * 4, dx * rnd(4, 12) + rnd(-1, 1), dy * rnd(4, 12) + rnd(0, 1.2), dz * rnd(4, 12) + rnd(-1, 1),
              { color: pick([0x8a8478, 0xa29c90, 0x6e6a62]), size: 0.9, end: rnd(4, 6), life: rnd(2, 4), alpha: 0.5, drag: 1.6, gravity: -0.12, soft: true });
          }
          // The blast throws dust off the ground under the barrel.
          for (let i = 0; i < 26; i++) {
            const a = rnd(0, TAU);
            this.smoke.add(X + dx * 2, 0.2, Z + dz * 2, Math.cos(a) * rnd(4, 9) + dx * 4, rnd(0.2, 0.8), Math.sin(a) * rnd(4, 9) + dz * 4, { color: 0x9a8a70, size: 0.7, end: 3.6, life: rnd(1.2, 2.2), alpha: 0.35, drag: 2.2, soft: true });
          }
          this.fx.quakes.push({ x: X, z: Z, k: 0.9 });
          if (e) { e.recoil = 1; e.kick = 0.9; }
          break;
        }
        case 'konfetti': {
          // The horn goes off: a pink-white pop, a cone of paper, puffs of powder paint, and the same kick as the real gun.
          this.fx.light(X, Y, Z, 0xffb0d8, 200, 0.2, true);
          this.fx.sprite(X + dx * 1.2, Y + dy * 1.2, Z + dz * 1.2, 0xffe6f4, 1.2, 5, 0.12, 1, true);
          if (this.confetti) this.confetti.pop(X, Y, Z, dx, dy, dz, 260, 34);
          for (let i = 0; i < 24; i++) {
            const k = rnd(0.1, 1);
            this.smoke.add(X + dx * k * 3, Y + dy * k * 3, Z + dz * k * 3, dx * rnd(3, 13) + rnd(-1.4, 1.4), dy * rnd(3, 13) + rnd(-0.2, 1.3), dz * rnd(3, 13) + rnd(-1.4, 1.4),
              { color: PARTY[i % 7], size: 0.6, end: rnd(2.6, 4), life: rnd(1.2, 2.2), alpha: 0.55, drag: 1.9, gravity: 0.1, soft: true });
          }
          for (let i = 0; i < 16; i++) { const a = rnd(0, TAU); this.smoke.add(X + dx * 2, 0.2, Z + dz * 2, Math.cos(a) * rnd(4, 9) + dx * 4, rnd(0.2, 0.8), Math.sin(a) * rnd(4, 9) + dz * 4, { color: 0x9a8a70, size: 0.7, end: 3.2, life: rnd(1.2, 2), alpha: 0.28, drag: 2.2, soft: true }); }
          this.fx.quakes.push({ x: X, z: Z, k: 0.8 });
          if (e) { e.recoil = 1; e.kick = 0.9; }
          break;
        }
        case 'sprinkle': {
          this.hue = ((this.hue || 0) + 1) % 7;
          this.fx.sprite(X + dx * 0.3, Y + dy * 0.3, Z + dz * 0.3, PARTY[this.hue], 0.25, 0.75, 0.05, 1, true);
          if (this.confetti && Math.random() < 0.6) this.confetti.pop(X, Y, Z, dx, dy, dz, 2, 9);
          break;
        }
        case 'xmg': {
          // Each barrel in turn, where there is more than one mouth: a star of flame, the case thrown out to the right.
          const q = e && e.model.bores, n = e ? (e.bore = (e.bore || 0) + 1) : 0, l = Math.hypot(dx, dz) || 1, rx = -dz / l, rz = dx / l;
          if (q) { const o = q[n % q.length], u = Array.isArray(o) ? o[0] : 0, w = Array.isArray(o) ? o[1] : o; X += rx * w; Z += rz * w; Y += u; }
          this.fx.sprite(X + dx * 0.16, Y + dy * 0.16, Z + dz * 0.16, 0xffe2a4, 0.3, rnd(0.7, 1), 0.045, 1, true);
          this.fx.sprite(X + dx * 0.55, Y + dy * 0.55, Z + dz * 0.55, 0xff8a30, 0.22, 0.6, 0.05, 0.8);
          if (n % 2) this.fx.light(X, Y, Z, 0xffb050, 26, 0.05, true);
          if (n % 3 === 0) this.smoke.add(X, Y, Z, dx * 2.5, dy * 2.5 + 0.3, dz * 2.5, { color: 0x9a948a, size: 0.14, end: 0.8, life: 0.55, alpha: 0.2, drag: 2, soft: true });
          if (e) {
            e.shotT = this.time; e.kick = Math.min(1, (e.kick || 0) + 0.6); this.kick(ev.vid, 0.22);
            const j = this.anchor(e, 'eject', [0.7, 1.65, 0.13]);
            this.sparks.add(j.x, j.y, j.z, rx * rnd(2, 3.4) + rnd(-0.3, 0.3), rnd(0.8, 1.8), rz * rnd(2, 3.4) + rnd(-0.3, 0.3), { color: 0xd8a040, life: rnd(0.5, 0.8), len: 0.022, gravity: 9 });
          }
          break;
        }
        case 'mg':
        case 'dgun': {
          const s = ev.weapon === 'mg' ? 1 : 0.5;
          this.fx.sprite(X + dx * 0.3, Y + dy * 0.3, Z + dz * 0.3, 0xffe0a0, 0.25 * s, 0.7 * s, 0.04, 1, true);
          if (Math.random() < 0.5) this.fx.light(X, Y, Z, 0xffb050, 18 * s, 0.05, true);
          this.smoke.add(X, Y, Z, dx * 2, dy * 2 + 0.3, dz * 2, { color: 0x9a948a, size: 0.12 * s, end: 0.7 * s, life: 0.6, alpha: 0.25, drag: 2, soft: true });
          break;
        }
        case 'cannon': {
          // Jet cannon: a buzz of flashes from the gun port, and a haze trailing off the nose.
          this.fx.sprite(X + dx * 0.5, Y + dy * 0.5, Z + dz * 0.5, 0xfff0c0, 0.5, 1.6, 0.04, 1, true);
          if (Math.random() < 0.6) this.fx.light(X, Y, Z, 0xffc060, 40, 0.05, true);
          if (Math.random() < 0.5) this.smoke.add(X, Y, Z, dx * 5, dy * 5, dz * 5, { color: 0xa8a49c, size: 0.25, end: 1.6, life: 0.6, alpha: 0.25, drag: 3, soft: true });
          break;
        }
        case 'aam': {
          this.fx.light(X, Y, Z, 0xffc080, 90, 0.2);
          for (let i = 0; i < 14; i++) this.smoke.add(X + rnd(-0.4, 0.4), Y + rnd(-0.4, 0.4), Z + rnd(-0.4, 0.4), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), { color: 0xe8e4dc, size: 0.6, end: 2.6, life: rnd(1.2, 2.2), alpha: 0.5, drag: 1.4, soft: true });
          break;
        }
        case 'bomb': break;
        default: break;
      }
    }

    impact(ev, X, Y, Z) {
      const up = ev.up ? 1 : 0;
      const nx = ev.nx || 0, nz = ev.ny || 0;
      const ny = up;
      if (ev.weapon === 'sprinkle') {
        this.smoke.add(X, Y, Z, nx + rnd(-0.4, 0.4), ny * 1.4 + 0.3, nz + rnd(-0.4, 0.4), { color: pick(PARTY), size: 0.12, end: 0.7, life: rnd(0.4, 0.7), alpha: 0.6, drag: 2.5, soft: true });
        if (this.confetti) this.confetti.burst(X, Y + 0.02, Z, 3, 3);
        return;
      }
      if (ev.weapon === 'cannon' || ev.weapon === 'mg' || ev.weapon === 'dgun' || ev.weapon === 'xmg') {
        // Cannon shells kick up a fountain of dirt; on metal they spark.
        const big = ev.weapon === 'cannon' ? 1 : ev.weapon === 'xmg' ? 0.7 : 0.5;
        if (ev.veh || ev.kind === 'metal') {
          for (let i = 0; i < 8; i++) this.sparks.add(X, Y, Z, nx * 3 + rnd(-3, 3), ny * 3 + rnd(0, 3), nz * 3 + rnd(-3, 3), { color: 0xffc070, life: rnd(0.15, 0.35), len: 0.02 });
        } else {
          for (let i = 0; i < 6 * big; i++) this.smoke.add(X + rnd(-0.2, 0.2), Y, Z + rnd(-0.2, 0.2), nx * 2 + rnd(-1, 1), ny * rnd(3, 7) + rnd(0, 1), nz * 2 + rnd(-1, 1), { color: pick([0x6a5a48, 0x7a6a54, 0x4a4036]), size: 0.25 * big, end: 1.6 * big, life: rnd(0.6, 1.4), alpha: 0.6, drag: 1.5, gravity: 4, soft: true });
          this.glows.add(X, Y, Z, 0, 0, 0, { color: 0xffd8a0, size: 0.4 * big, end: 0.05, life: 0.05 });
        }
        if (Math.random() < 0.3 && up) this.fx.decal(X, Math.max(0, Y), Z, 0, 1, 0, 0.35 * big, true);
      }
    }

    // A confetti shell: paper to the tops of the hangars, clouds of powder paint, streamers. Still a shell: it digs its hole.
    party(X, Y, Z, r) {
      this.fx.sprite(X, Y + 0.6, Z, 0xfff0fa, 2, 8, 0.16, 1, true);
      this.fx.light(X, Y + 1, Z, 0xffa8d8, 240, 0.5);
      this.fx.wave(X, Math.max(0.15, Y), Z, r * 1.25, 0.45, null, 0xff9ad0);
      this.fx.wave(X, Math.max(0.2, Y), Z, r * 0.85, 0.55, null, 0x8fd8ff);
      if (this.confetti) this.confetti.burst(X, Math.max(0.3, Y), Z, 620, 17);
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * TAU * 3, s = r * rnd(0.5, 1.7), u = rnd(0.1, 1);
        this.smoke.add(X + rnd(-0.5, 0.5), Math.max(0.3, Y) + rnd(0, 0.6), Z + rnd(-0.5, 0.5), Math.cos(a) * s * (1 - u * 0.5), u * r * 1.3, Math.sin(a) * s * (1 - u * 0.5),
          { color: PARTY[i % 7], size: 0.9, end: rnd(3.2, 5.2), life: rnd(1.6, 3.2), alpha: 0.62, drag: 1.9, gravity: 0.5, soft: true });
      }
      for (let i = 0; i < 30; i++) { const a = rnd(0, TAU), u = rnd(0.1, 1), s = r * rnd(1.5, 3.5); this.sparks.add(X, Y + 0.2, Z, Math.cos(a) * s, u * s, Math.sin(a) * s, { color: PARTY[i % 7], life: rnd(0.4, 1), len: 0.035 }); }
      if (Y < 3) for (let i = 0; i < 16; i++) { const a = rnd(0, TAU), s = r * rnd(1.1, 2); this.smoke.add(X, 0.3, Z, Math.cos(a) * s, rnd(0.2, 0.8), Math.sin(a) * s, { color: 0x8a7a62, size: 0.9, end: 3.4, life: rnd(1.3, 2.4), alpha: 0.3, drag: 2.2, soft: true }); }
      if (Y < 3) this.fx.decal(X, 0, Z, 0, 1, 0, r * 0.7, true);
      this.fx.quakes.push({ x: X, z: Z, k: 1.1 });
    }

    blast(X, Y, Z, r, weapon) {
      if (weapon === 'konfetti') { this.party(X, Y, Z, r); return; }
      // The game's own explosion, sized up, plus more fire and a heavier cloud for big warheads.
      const fxR = Math.min(r * 0.32, 4.5);
      this.fx.explosion(X, Math.max(0.2, Y), Z, fxR, false);
      const big = RH.clamp(r / 6, 0.4, 2.5);
      for (let i = 0; i < 30 * big; i++) {
        const a = rnd(0, TAU), u = rnd(-0.2, 1), q = Math.sqrt(1 - u * u), s = r * rnd(0.4, 1.4);
        this.glows.add(X, Y, Z, Math.cos(a) * q * s, u * s, Math.sin(a) * q * s, { color: pick([0xff6a18, 0xff9a30, 0xffc050]), size: rnd(1.2, 2.4) * big, end: 0.3, life: rnd(0.3, 0.6), drag: 4 });
      }
      for (let i = 0; i < 26 * big; i++) {
        const a = rnd(0, TAU), s = r * rnd(0.2, 0.9);
        this.smoke.add(X + rnd(-1, 1), Math.max(0.3, Y) + rnd(0, 1), Z + rnd(-1, 1), Math.cos(a) * s * 0.6, rnd(1, 4) * big, Math.sin(a) * s * 0.6,
          { color: pick([0x1a1714, 0x2a2420, 0x3a332c, 0x524a40]), size: 1.5 * big, end: rnd(6, 9) * big, life: rnd(3, 6), alpha: 0.75, drag: 1.1, gravity: -0.25, soft: true });
      }
      for (let i = 0; i < 40 * big; i++) {
        const a = rnd(0, TAU), u = rnd(0, 1), q = Math.sqrt(1 - u * u), s = r * rnd(1.5, 4);
        this.sparks.add(X, Y + 0.2, Z, Math.cos(a) * q * s, u * s, Math.sin(a) * q * s, { color: 0xff9030, life: rnd(0.5, 1.4), len: 0.04 });
      }
      // Ground-level dust skirt.
      if (Y < 3) for (let i = 0; i < 20 * big; i++) {
        const a = rnd(0, TAU), s = r * rnd(1.2, 2.2);
        this.smoke.add(X, 0.3, Z, Math.cos(a) * s, rnd(0.2, 0.8), Math.sin(a) * s, { color: 0x8a7a62, size: 1, end: 4 * big, life: rnd(1.5, 3), alpha: 0.4, drag: 2.2, soft: true });
      }
      this.fx.light(X, Y + 1, Z, 0xff8a30, 200 * big, 0.5);
      this.fx.wave(X, Math.max(0.15, Y), Z, r * 1.3, 0.45, null, 0xffa060);
      if (Y < 3) this.fx.decal(X, 0, Z, 0, 1, 0, r * 0.9, true);
      this.fx.quakes.push({ x: X, z: Z, k: 1.4 * big });
    }

    destroyed(game, ev, X, Y, Z) {
      const kind = ev.kind;
      const r = kind === 'drone' ? 3 : kind === 'mgx' ? 6 : kind === 'jet' ? 10 : kind === 'tel' ? 12 : 9;
      this.blast(X, Math.max(0.6, Y + (kind === 'drone' ? 0 : 1.5)), Z, r, 'destroy');
      // A tank's ammunition cooks off: a jet of flame straight up out of the turret ring.
      if (kind === 'tank') {
        for (let i = 0; i < 60; i++) this.glows.add(X + rnd(-0.6, 0.6), Y + 2.2, Z + rnd(-0.6, 0.6), rnd(-1.5, 1.5), rnd(14, 32), rnd(-1.5, 1.5), { color: pick([0xffd080, 0xff9a30, 0xff6018]), size: rnd(1.2, 2.2), end: 0.4, life: rnd(0.4, 0.9), drag: 1.8, gravity: 6 });
        this.fx.light(X, Y + 6, Z, 0xffa040, 320, 1.2);
      }
      const lost = this.models.get(ev.vid);
      if (lost && lost.uni && this.confetti) this.confetti.burst(X, Y + 2.4, Z, 900, 20);
      // Bits flung off, trailing smoke.
      for (let i = 0; i < 14; i++) {
        const a = rnd(0, TAU), s = rnd(6, 16);
        this.fx.debris.add(X, Y + 1.5, Z, Math.cos(a) * s, rnd(6, 16), Math.sin(a) * s, { life: rnd(2.5, 4), floor: 0, r: 0.12, spin: 10, scale: rnd(2, 5), trail: 1 });
      }
    }

    // A tactical missile arriving: flash, fireball, a rolling ground ring, a stem and cap of smoke.
    mushroom(X, Z, r) {
      this.fx.light(X, 6, Z, 0xfff0d0, 900, 1.6);
      this.fx.sprite(X, 3, Z, 0xffffff, r * 0.6, r * 3.2, 0.35, 1);
      this.fx.sprite(X, 5, Z, 0xff7a20, r, r * 2.6, 1.2, 0.9);
      this.fx.wave(X, 0.3, Z, r * 2.6, 1.1, null, 0xffc080);
      this.fx.wave(X, 2, Z, r * 1.6, 0.8, null, 0xff6020);
      this.fx.decal(X, 0, Z, 0, 1, 0, r * 1.7, true);
      this.fx.quakes.push({ x: X, z: Z, k: 4 });
      this.blast(X, 1, Z, r * 0.6, 'icbm');
      this.mushrooms.push({ x: X, z: Z, r, t: 0 });
    }

    updateMushrooms(dt) {
      for (let i = this.mushrooms.length - 1; i >= 0; i--) {
        const m = this.mushrooms[i];
        m.t += dt;
        const k = m.t / 9;
        if (k >= 1) { this.mushrooms.splice(i, 1); continue; }
        const capY = 4 + Math.min(1, m.t / 4) * m.r * 2.2;
        // Fire in the stem early, then smoke; the cap rolls outward as it climbs.
        const n = Math.floor(dt * (k < 0.4 ? 140 : 60));
        for (let j = 0; j < n; j++) {
          const stem = Math.random() < 0.45;
          if (stem) {
            const y = rnd(0, capY), w = m.r * 0.18 * (1 + y / capY * 0.4);
            const a = rnd(0, TAU);
            this.smoke.add(m.x + Math.cos(a) * w, y, m.z + Math.sin(a) * w, 0, rnd(4, 8), 0, { color: k < 0.25 ? pick([0x5a3020, 0x3a2418]) : pick([0x3a3430, 0x4a423a]), size: m.r * 0.18, end: m.r * 0.35, life: rnd(1.5, 2.5), alpha: 0.7, drag: 0.6, soft: true });
          } else {
            const a = rnd(0, TAU), w = rnd(0.2, 1) * m.r * 0.7 * (0.5 + Math.min(1, m.t / 5));
            this.smoke.add(m.x + Math.cos(a) * w, capY + rnd(-1, 1) * m.r * 0.15, m.z + Math.sin(a) * w, Math.cos(a) * rnd(1, 3), rnd(0.5, 2), Math.sin(a) * rnd(1, 3),
              { color: k < 0.2 ? pick([0xff7020, 0xd04a18]) : pick([0x4a423a, 0x5a5048, 0x3a332e]), size: m.r * 0.3, end: m.r * 0.7, life: rnd(3, 6), alpha: 0.8, drag: 0.5, gravity: -0.1, soft: true });
          }
          if (k < 0.3 && Math.random() < 0.3) this.glows.add(m.x + rnd(-1, 1) * m.r * 0.3, rnd(0, capY), m.z + rnd(-1, 1) * m.r * 0.3, 0, rnd(4, 9), 0, { color: pick([0xff8a30, 0xffc060]), size: m.r * 0.15, end: 0.3, life: 0.6, drag: 1 });
        }
        // The ground ring of dust rolling out.
        if (m.t < 2.5) for (let j = 0; j < dt * 120; j++) {
          const a = rnd(0, TAU), w = m.r * (0.6 + m.t * 0.8);
          this.smoke.add(m.x + Math.cos(a) * w, 0.6, m.z + Math.sin(a) * w, Math.cos(a) * 6, rnd(0.5, 1.5), Math.sin(a) * 6, { color: 0x8a7a62, size: 2, end: 6, life: rnd(2, 4), alpha: 0.5, drag: 1.2, soft: true });
        }
      }
    }

    launchCloud(game, ev) {
      const M = RH.M, X = ev.x * M, Z = ev.y * M;
      // Ignition: a ground-hugging billow out of the flame trench, white and huge.
      for (let i = 0; i < 90; i++) {
        const a = rnd(0, TAU), s = rnd(4, 14);
        this.smoke.add(X + rnd(-1, 1), rnd(0.3, 2), Z + rnd(-1, 1), Math.cos(a) * s, rnd(0.5, 3), Math.sin(a) * s, { color: pick([0xe8e4dc, 0xd4d0c8, 0xc0bab0]), size: 2, end: rnd(8, 12), life: rnd(4, 8), alpha: 0.7, drag: 0.9, gravity: -0.1, soft: true });
      }
      this.fx.light(X, 4, Z, 0xffc080, 500, 1.5);
      this.fx.quakes.push({ x: X, z: Z, k: 2 });
    }

    smokeLaunch(game, ev) {
      // Grenades arc out from the turret dischargers and burst into a wall of white.
      const M = RH.M, lit = this.models.get(ev.vid);
      if (lit && lit.uni && this.confetti) for (let i = 0; i < 6; i++) { const a = (ev.a || 0) + (i - 2.5) * 0.3; this.confetti.pop(ev.x * M + Math.cos(a) * 1.6, 2.6, ev.y * M + Math.sin(a) * 1.6, Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8, 34, 13); }
      for (let i = 0; i < 8; i++) {
        const a = (ev.a || 0) + (i - 3.5) * 0.18;
        this.sparks.add(ev.x * M, 2.6, ev.y * M, Math.cos(a) * 9, 5, Math.sin(a) * 9, { color: 0xffd090, life: 0.6, len: 0.05, gravity: 9 });
      }
    }

    updateSmokeScreens(game, dt) {
      const M = RH.M;
      for (const c of game.vsmokes || []) {
        if (c.t <= 0) continue;
        const r = c.r * M;
        const n = dt * 26 * Math.min(1, c.t / 3);
        for (let j = 0; j < n; j++) {
          const a = rnd(0, TAU), w = rnd(0, r);
          this.smoke.add(c.x * M + Math.cos(a) * w, rnd(0.3, r * 0.8), c.y * M + Math.sin(a) * w, rnd(-0.3, 0.3), rnd(0.05, 0.4), rnd(-0.3, 0.3),
            { color: pick([0xe4e2dc, 0xd8d6d0, 0xccc8c0]), size: r * 0.5, end: r * 0.9, life: rnd(3, 5), alpha: 0.85, drag: 0.5, gravity: -0.02, soft: true });
        }
      }
    }

    // ---- Ordnance -------------------------------------------------------------------------------
    updateOrdnance(game, dt) {
      const M = RH.M, seen = new Set();
      let tracer = 0;
      for (const o of game.ord || []) {
        seen.add(o.id);
        const X = o.x * M, Y = o.z * M, Z = o.y * M;
        const sp = Math.hypot(o.vx, o.vy, o.vz) || 1;
        const dx = o.vx / sp, dy = o.vz / sp, dz = o.vy / sp;
        const uni = o.type === 'konfetti' || o.type === 'sprinkle';
        if (o.type === 'shell' || o.type === 'mg' || o.type === 'cannon' || o.type === 'dgun' || o.type === 'xmg' || uni) {
          if (tracer >= this.tracerPool.length) continue;
          const m = this.tracerPool[tracer++];
          // The streak trails the round by a frame or two of travel, clipped near the muzzle.
          const travelled = Math.hypot(o.x - o.ox, o.y - o.oy, o.z - o.oz) * M;
          const len = Math.min(travelled, o.type === 'shell' ? 9 : o.type === 'konfetti' ? 7 : o.type === 'cannon' ? 14 : o.type === 'xmg' ? 8 : 5);
          if (len < 0.05) { m.visible = false; continue; }
          m.position.set(X - dx * len / 2, Y - dy * len / 2, Z - dz * len / 2);
          m.lookAt(X, Y, Z);
          const w = o.type === 'shell' ? 0.14 : o.type === 'konfetti' ? 0.2 : o.type === 'cannon' ? 0.07 : o.type === 'xmg' ? 0.055 : 0.045;
          m.scale.set(w, w, len);
          m.material.color.setHex(uni ? PARTY[(o.type === 'sprinkle' ? o.id : Math.floor(this.time * 40) + o.id) % 7] : o.type === 'shell' ? 0xffd090 : o.type === 'cannon' ? 0xffb060 : 0xff9040);
          m.material.opacity = o.type === 'xmg' ? (o.id % 2 ? 1 : 0.4) : o.type === 'mg' || o.type === 'dgun' ? (o.id % 3 === 0 ? 1 : 0.25) : 1;
          m.visible = true;
          if (o.type === 'konfetti') {
            // It leaks on the way: a line of paper left hanging, one colour after another.
            const n = Math.min(4, dt * 220);
            for (let i = 0; i < n && this.confetti; i++) { const q = -Math.random() * sp * M * dt; this.confetti.add(this.confetti.flakes, X + dx * q, Y + dy * q, Z + dz * q, dx * 7 + rnd(-1, 1), dy * 7 + rnd(-0.5, 1.4), dz * 7 + rnd(-1, 1), { life: rnd(2, 3.6) }); }
            this.smoke.add(X, Y, Z, 0, 0.1, 0, { color: PARTY[Math.floor(this.time * 40) % 7], size: 0.25, end: 0.8, life: 0.6, alpha: 0.4, drag: 1, soft: true });
          }
          if (o.type === 'shell' && Math.random() < dt * 60) this.smoke.add(X, Y, Z, 0, 0.1, 0, { color: 0xb0aaa0, size: 0.2, end: 0.6, life: 0.5, alpha: 0.18, drag: 1, soft: true });
          continue;
        }
        let rec = this.ords.get(o.id);
        if (!rec) {
          rec = this.takeOrd(o);
          this.ords.set(o.id, rec);
        }
        if (!rec) continue;
        const root = rec.model.root;
        root.position.set(X, Y, Z);
        // Point the body along its flight (+X forward in model space).
        const F = this.tmpV.set(dx, dy, dz);
        if (o.type === 'bomb' || o.type === 'aam' || o.type === 'icbm') {
          this.tmpQ.setFromUnitVectors(new this.THREE.Vector3(1, 0, 0), F);
          if (o.type === 'icbm' && sp < 1) this.tmpQ.setFromUnitVectors(new this.THREE.Vector3(1, 0, 0), new this.THREE.Vector3(0, 1, 0));
          root.quaternion.slerp(this.tmpQ, rec.fresh ? 1 : 1 - Math.exp(-dt * 25));
          if (o.type === 'aam') root.rotateX(this.time * 6);
        }
        rec.fresh = false;
        rec.model.update({ burn: o.type === 'aam' ? (game.time - o.born < 2.4 ? 1 : 0) : o.type === 'icbm' ? 1 : 0, time: this.time, phase: o.phase }, dt);
        const nozzle = rec.model.anchors && rec.model.anchors.nozzle ? this.anchor(rec, 'nozzle') : new this.THREE.Vector3(X - dx, Y - dy, Z - dz);
        if (o.type === 'aam' && game.time - o.born < 2.4) {
          // A rocket motor: white-hot flame and a thick white trail that hangs and drifts.
          const n = Math.ceil(dt * 120);
          for (let i = 0; i < n; i++) {
            const k = i / n;
            this.smoke.add(nozzle.x - o.vx * M * dt * k, nozzle.y - o.vz * M * dt * k, nozzle.z - o.vy * M * dt * k, rnd(-0.2, 0.2), rnd(0, 0.3), rnd(-0.2, 0.2), { color: pick([0xf2f0ea, 0xe0ddd6]), size: 0.5, end: rnd(2.5, 3.5), life: rnd(3, 5), alpha: 0.55, drag: 0.4, soft: true });
          }
          this.glows.add(nozzle.x, nozzle.y, nozzle.z, 0, 0, 0, { color: 0xfff0d0, size: 1.4, end: 0.4, life: 0.04 });
        }
        if (o.type === 'flare') {
          // Magnesium: blinding white, a dense white smoke wake, sparks dripping off.
          this.glows.add(X, Y, Z, 0, 0, 0, { color: 0xfff8e0, size: rnd(2, 3.2), end: 1, life: 0.05 });
          if (Math.random() < dt * 50) this.smoke.add(X, Y, Z, rnd(-0.2, 0.2), rnd(-0.1, 0.3), rnd(-0.2, 0.2), { color: 0xf4f2ee, size: 0.6, end: 2.6, life: rnd(2.5, 4), alpha: 0.6, drag: 0.6, soft: true });
          if (Math.random() < dt * 20) this.sparks.add(X, Y, Z, rnd(-2, 2), rnd(-3, 0), rnd(-2, 2), { color: 0xffe0a0, life: 0.5, len: 0.05 });
          if (Math.random() < dt * 8) this.fx.light(X, Y, Z, 0xfff0d0, 60, 0.15);
        }
        if (o.type === 'icbm') {
          // A booster: a dazzling plume, a pillar of smoke rising from the pad and a contrail
          // across the sky; the trail is the warning everyone on the base sees.
          const fire = o.phase === 'boost' ? 1.6 : 1;
          this.glows.add(nozzle.x, nozzle.y, nozzle.z, -dx * 6, -dy * 6, -dz * 6, { color: 0xfff4d8, size: 4 * fire, end: 1.2, life: 0.06 });
          this.glows.add(nozzle.x - dx * 3, nozzle.y - dy * 3, nozzle.z - dz * 3, -dx * 10, -dy * 10, -dz * 10, { color: 0xff9040, size: 3 * fire, end: 0.6, life: 0.12 });
          const n = Math.ceil(dt * 160);
          for (let i = 0; i < n; i++) {
            const k = i / n;
            this.smoke.add(nozzle.x - o.vx * M * dt * k + rnd(-0.6, 0.6), nozzle.y - o.vz * M * dt * k, nozzle.z - o.vy * M * dt * k + rnd(-0.6, 0.6), rnd(-0.4, 0.4), rnd(-0.2, 0.4), rnd(-0.4, 0.4),
              { color: pick([0xf0ede6, 0xe2ded6, 0xd4d0c8]), size: 1.4, end: rnd(6, 9), life: rnd(8, 14), alpha: 0.6, drag: 0.25, soft: true });
          }
          if (Math.random() < dt * 10) this.fx.light(nozzle.x, nozzle.y, nozzle.z, 0xffb060, 300, 0.2);
          // On the pad: the exhaust boils out sideways from the trench.
          if (Y < 25) for (let i = 0; i < dt * 60; i++) {
            const a = rnd(0, TAU);
            this.smoke.add(X, 0.5, Z, Math.cos(a) * rnd(8, 18), rnd(0.2, 2), Math.sin(a) * rnd(8, 18), { color: 0xe0dcd4, size: 2, end: 9, life: rnd(4, 7), alpha: 0.6, drag: 1, soft: true });
          }
        }
      }
      for (let i = tracer; i < this.tracerPool.length; i++) this.tracerPool[i].visible = false;
      for (const [id, rec] of this.ords) if (!seen.has(id)) { this.dropOrd(rec); this.ords.delete(id); }
    }

    // One put back earlier if there is one, else a new one.
    takeOrd(o) {
      const list = this.ordPool.get(o.type);
      const rec = list && list.length ? list.pop() : this.makeOrd(o);
      rec.fresh = true;
      rec.model.root.visible = true;
      return rec;
    }
    dropOrd(rec) {
      rec.model.root.visible = false;
      const list = this.ordPool.get(rec.type);
      if (list) list.push(rec); else this.ordPool.set(rec.type, [rec]);
    }

    makeOrd(o) {
      const kind = o.type === 'icbm' ? 'missile' : o.type;
      const make = RH.vehModels && RH.vehModels[kind];
      let model;
      try { model = make ? make(this.kit, 0) : null; } catch (err) { model = null; }
      if (!model) {
        const THREE = this.THREE;
        const s = { aam: [3, 0.18], bomb: [3.2, 0.35], missile: [12, 0.8], grenade: [0.25, 0.08], flare: [0.15, 0.15] }[kind] || [0.4, 0.1];
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.CylinderGeometry(s[1], s[1], s[0], 10), new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: 0.6 }));
        m.rotation.z = Math.PI / 2;
        g.add(m);
        model = { root: g, anchors: {}, update() {} };
      }
      this.scene.add(model.root);
      return { model, type: o.type, fresh: true };
    }

    // ---- Parachutes, rings ---------------------------------------------------------------------
    updateChutes(game, dt) {
      const M = RH.M;
      for (let i = 0; i < this.chutes.length; i++) {
        const p = game.players[i], c = this.chutes[i];
        const want = p && p.alive && p.chute ? 1 : 0;
        c.userData.open = follow(c.userData.open, want, want ? 3 : 6, dt);
        c.visible = c.userData.open > 0.03;
        if (!c.visible) continue;
        const o = c.userData.open;
        c.position.set(p.x * M, (p.z + 74) * M + 5.2 * o, p.y * M);
        c.scale.set(0.3 + o * 0.7, o, 0.3 + o * 0.7);
        // Sways under the drift.
        c.rotation.set(Math.sin(this.time * 1.3 + i) * 0.08 + RH.clamp(p.vy / 600, -0.25, 0.25), 0, Math.cos(this.time * 1.1) * 0.08 - RH.clamp(p.vx / 600, -0.25, 0.25));
      }
    }

    updateRings(game, dt) {
      const M = RH.M;
      let n = 0;
      for (const o of game.ord || []) {
        if (o.type !== 'icbm' || n >= this.impactRings.length) continue;
        const ring = this.impactRings[n++];
        const r = RH.ORD && RH.ORD.icbm ? RH.ORD.icbm.r * M : 16;
        ring.visible = true;
        ring.position.set(o.tx * M, 0.08, o.ty * M);
        const left = Math.max(0, (o.T || 10) - (o.t || 0));
        // Pulses faster as it closes.
        const pulse = 0.5 + 0.5 * Math.sin(this.time * (4 + 14 / Math.max(0.6, left)));
        ring.scale.set(r, 1, r);
        ring.userData.ring.material.opacity = 0.5 + pulse * 0.5;
        ring.userData.disc.material.opacity = 0.08 + pulse * 0.12;
        ring.rotation.y = this.time * 0.6;
      }
      for (let i = n; i < this.impactRings.length; i++) this.impactRings[i].visible = false;
    }

    // ---- Per view -------------------------------------------------------------------------------
    // Before drawing the view of player id: the launcher's own aim ring is only for its driver.
    prepare(game, id) {
      const M = RH.M, p = game.players[id];
      const v = p && p.veh >= 0 ? game.vehicles[p.veh] : null;
      if (v && v.kind === 'tel' && v.mode) {
        this.reticle.visible = true;
        const r = RH.ORD && RH.ORD.icbm ? RH.ORD.icbm.r * M : 16;
        this.reticle.position.set(v.tx * M, 0.1, v.ty * M);
        this.reticle.scale.set(r, 1, r);
        this.reticle.rotation.y = -this.time * 0.4;
        const inRange = true;
        this.reticle.userData.ring.material.color.setHex(v.lock >= 0 ? 0xff3a2a : v.loaded ? 0x40ff70 : 0xffb030);
      } else this.reticle.visible = false;
      // Hide the cockpit glass/pilot of your own jet? The chase cam shows the whole jet, so no.
    }

    // Sets cam for a player in a machine. Returns false when the player is on foot.
    camera(cam, game, id, dt, eye) {
      const THREE = this.THREE, M = RH.M;
      const p = game.players[id];
      const s = this.cams[id];
      const v = p && p.alive && p.veh >= 0 ? game.vehicles[p.veh] : null;
      if (!v) { if (s.on) { cam.near = 0.05; cam.updateProjectionMatrix(); } s.on = false; return false; }
      const e = this.models.get(v.id);
      if (!e) return false;
      const first = !s.on || s.vid !== v.id;
      s.on = true; s.vid = v.id;
      cam.far = this.far;
      cam.near = 0.1;
      const aim = p.input.aim, pitch = p.input.pitch || 0;
      if (first) { s.aim = aim; s.pitch = pitch; s.roll = 0; s.fov = 70; s.sight = 0; s.mode = 0; s.boom = 0; s.kick = 0; }
      // Shake from nearby blasts and the machine's own gun.
      const shake = this.fx.shakeAt(e.model.root.position.x, e.model.root.position.z);
      const sh = (k) => (Math.random() - 0.5) * k * shake;
      const dirTo = (a, q) => new THREE.Vector3(Math.cos(a) * Math.cos(q), Math.sin(q), Math.sin(a) * Math.cos(q));
      const root = e.model.root.position;
      let pos, look, up = new THREE.Vector3(0, 1, 0), fov = 70;

      if (v.kind === 'tank') {
        s.sight = follow(s.sight, p.input.ads ? 1 : 0, 9, dt);
        const d = dirTo(aim, pitch);
        if (s.sight > 0.5) {
          // Gunner's sight: on the gun's own line; the reticle in the HUD shows the ballistic drop.
          pos = this.anchor(e, 'sight', [0.6, 2.7, 0.7]).addScaledVector(d, 1.1); // clear of the sight's own housing
          look = pos.clone().addScaledVector(d, 100);
          fov = CAM.tank.sightFov + (1 - s.sight) * 40;
        } else {
          // Over the turret, looking where the mouse says; the turret chases that.
          const pivot = new THREE.Vector3(root.x, root.y + 2.6, root.z);
          const back = CAM.tank.back, upm = CAM.tank.up;
          pos = pivot.clone().addScaledVector(d, -back);
          pos.y += upm - Math.sin(pitch) * 2;
          pos.y = Math.max(pos.y, 0.8);
          pos = this.pullIn(game, pivot, pos);
          look = pos.clone().addScaledVector(d, 100);
          fov = CAM.tank.fov;
        }
      } else if (v.kind === 'tel') {
        if (v.mode) {
          // Targeting: the strike camera hangs over the aim point, looking down at the reticle.
          const missile = (game.ord || []).find((o) => o.type === 'icbm' && o.id === v.missile);
          if (missile) {
            // Ride the missile down: just behind and above it.
            const mp = new THREE.Vector3(missile.x * M, missile.z * M, missile.y * M);
            const sp = Math.hypot(missile.vx, missile.vy, missile.vz) || 1;
            const md = new THREE.Vector3(missile.vx / sp, missile.vz / sp, missile.vy / sp);
            pos = mp.clone().addScaledVector(md, -22);
            pos.y += 6;
            look = mp.clone().addScaledVector(md, 30);
            fov = 60;
          } else {
            const tx = v.tx * M, tz = v.ty * M;
            const toT = new THREE.Vector3(tx - root.x, 0, tz - root.z);
            const dist = toT.length() || 1;
            toT.multiplyScalar(1 / dist);
            pos = new THREE.Vector3(tx - toT.x * 36, 115, tz - toT.z * 36);
            look = new THREE.Vector3(tx, 0, tz);
            fov = 50;
          }
        } else {
          const d = dirTo(aim, Math.min(pitch, 0.3));
          const pivot = new THREE.Vector3(root.x, root.y + 3.4, root.z);
          pos = pivot.clone().addScaledVector(d, -CAM.tel.back);
          pos.y += CAM.tel.up;
          pos.y = Math.max(pos.y, 1);
          pos = this.pullIn(game, pivot, pos);
          look = pivot.clone().addScaledVector(d, 40);
          fov = CAM.tel.fov;
        }
      } else if (v.kind === 'drone') {
        // FPV through the gimbal camera; the zoom is a narrower lens, with a little rotor buzz.
        s.sight = follow(s.sight, p.input.ads ? 1 : 0, 8, dt);
        pos = this.anchor(e, 'camera', [0.25, -0.12, 0]);
        const d = dirTo(v.cam === undefined ? aim : aim, Math.min(pitch, 0.5));
        look = pos.clone().addScaledVector(d, 50);
        const buzz = (v.rotor || 0) * 0.004;
        look.x += (Math.random() - 0.5) * buzz * 50; look.y += (Math.random() - 0.5) * buzz * 50;
        fov = CAM.drone.fov + (CAM.drone.zoomFov - CAM.drone.fov) * s.sight;
      } else if (v.kind === 'mgx') {
        // Over the gunner's head, on the very line the shots are aimed along (P.mgxEye): so the crosshair never lies.
        // Aiming, the eye goes down behind the ring sight.
        s.sight = follow(s.sight, p.input.ads ? 1 : 0, 13, dt); s.kick = Math.max(0, (s.kick || 0) - dt * 5);
        const k = RH.VEH.mgx, q = RH.clamp(pitch, k.gunMin, k.gunMax), d = dirTo(aim, q), a = game.mgxEye(v, false), b = game.mgxEye(v, true), pivot = new THREE.Vector3(a[0] * M, a[2] * M, a[1] * M);
        // Looking up, the camera comes in before it would dig into the ground.
        const back = d.y > 0.05 ? Math.min(CAM.mgx.back, Math.max(0.6, (pivot.y - (v.floorZ || 0) * M - 0.5) / d.y)) : CAM.mgx.back;
        pos = this.pullIn(game, pivot, pivot.clone().addScaledVector(d, -back));
        const t = s.sight * s.sight * (3 - 2 * s.sight);
        pos.lerp(this.tmpV.set(b[0] * M, b[2] * M, b[1] * M), t > 0.995 ? 1 : t);
        if (t > 0.3) cam.near = 0.04;
        look = pos.clone().addScaledVector(d, 100);
        pos.addScaledVector(d, -s.kick * 0.05); pos.y += (Math.random() - 0.5) * s.kick * 0.02;
        fov = CAM.mgx.fov + (CAM.mgx.sightFov - CAM.mgx.fov) * t + Math.min(6, v.speed / 160) * (1 - t);
      } else if (v.kind === 'jet') {
        // Chase camera behind the mouse-aim direction: the jet flies toward the centre of the
        // screen and the camera rolls a little with it.
        const d = dirTo(aim, RH.clamp(pitch, -1.5, 1.5));
        const speed = Math.hypot(v.vx, v.vy, v.vz);
        // Straight on the hand's aim, place and look alike: any easing here is felt as the controls dragging.
        const sd = d;
        // The Thunderclap: the jet leaps out ahead of the camera, which drops back, widens and shudders.
        s.boom = follow(s.boom || 0, v.boomT > 0 ? 1 : 0, v.boomT > 0 ? 7 : 2.2, dt);
        s.kick = Math.max(0, (s.kick || 0) - dt * 2.4);
        const back = CAM.jet.back + Math.min(6, speed / 900) + s.boom * 6 + s.kick * 2.5;
        const center = root.clone();
        // Look-at point a little ahead of the jet so the jet sits low in the frame.
        pos = center.clone().addScaledVector(sd, -back);
        const camUp = new THREE.Vector3(0, 1, 0);
        // Keep camera up perpendicular to view; avoid flipping near the vertical.
        const right = new THREE.Vector3().crossVectors(sd, camUp);
        if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
        right.normalize();
        const cu = new THREE.Vector3().crossVectors(right, sd).normalize();
        pos.addScaledVector(cu, CAM.jet.up);
        if (v.ground) pos.y = Math.max(pos.y, 1.6);
        else pos.y = Math.max(pos.y, 0.6);
        // In its hangar, or low between buildings, the camera stays on the jet's side of the wall: in at once, out slowly.
        if (v.z < 900) {
          const pivot = new THREE.Vector3(root.x, root.y + 3, root.z), far = pivot.distanceTo(pos), free = pivot.distanceTo(this.pullIn(game, pivot, pos)) / far;
          s.room = first || !(s.room >= 0) || free < s.room ? free : follow(s.room, free, 2.5, dt);
        } else s.room = follow(s.room >= 0 ? s.room : 1, 1, 2.5, dt);
        if (s.room < 0.999) { pos.lerp(this.tmpV.set(root.x, root.y + 3, root.z), 1 - s.room); pos.y += Math.min(1, (1 - s.room) * 5) * (v.ground ? 1.3 : 0); } // (up over its own tail)
        look = pos.clone().addScaledVector(d, 200);
        // Lean with the jet's bank, by how far its canopy leans to the side: that has no jump in it when it rolls over.
        s.roll = follow(s.roll, v.u ? 0.3 * (v.u[0] * right.x + v.u[2] * right.y + v.u[1] * right.z) : 0, 6, dt);
        up = cu.clone().applyAxisAngle(sd, -s.roll);
        // Faster = wider; afterburner pushes it wider still; high g pulls in a touch.
        fov = CAM.jet.fov + Math.min(10, speed / 400) + (v.burner || 0) * 4 + s.boom * 15;
        const g = v.g || 1;
        pos.x += sh(0.5) + (Math.random() - 0.5) * Math.max(0, g - 6) * 0.015;
        pos.y += sh(0.5) + (Math.random() - 0.5) * Math.max(0, g - 6) * 0.015;
        if (s.boom > 0.01) {
          // Buffet as slow swings, not white noise, with a hard knock when the barrier breaks.
          const t = this.time, b = s.boom * 0.1 + s.kick * s.kick * 0.55;
          pos.addScaledVector(right, (Math.sin(t * 47) + Math.sin(t * 71.3 + 1.3)) * b * 0.5);
          pos.addScaledVector(cu, (Math.sin(t * 53.7 + 0.6) + Math.sin(t * 83.1)) * b * 0.5);
          s.roll += Math.sin(t * 39) * s.kick * 0.02;
        }
      }
      if (!pos) return false;
      pos.x += sh(0.25); pos.y += sh(0.25); pos.z += sh(0.25);
      s.fov = first ? fov : follow(s.fov, fov, 10, dt);
      cam.position.copy(pos);
      cam.up.copy(up);
      cam.lookAt(look);
      cam.fov = RH.wideFov(s.fov, cam.aspect);
      cam.updateProjectionMatrix();
      s.kind = v.kind;
      return true;
    }

    // Keep a third-person camera out of walls: walk it back toward the pivot until clear.
    pullIn(game, pivot, pos) {
      const M = RH.M;
      if (!game.raycast3) return pos;
      const h = game.raycast3(pivot.x / M, pivot.z / M, pivot.y / M, pos.x / M, pos.z / M, pos.y / M);
      if (!h) return pos;
      const t = Math.max(0.1, h.t - 0.06);
      return pivot.clone().lerp(pos, t);
    }

    // Who to hide in a view: bodies inside tanks, jets and launchers are never drawn.
    hidesBody(game, i) {
      const p = game.players[i];
      return !!(p && p.veh >= 0 && game.shielded && game.shielded(p));
    }

    pointScale(s) {
      this.glows.material.uniforms.scale.value = s;
      this.smoke.material.uniforms.scale.value = s;
    }
  }

  RH.VehView = VehView;
})(globalThis.RH = globalThis.RH || {});
