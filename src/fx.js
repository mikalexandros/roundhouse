// Tracers, rockets, the ray beam, particles, bullet marks and explosions.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const TRACER = { pistol: 0xffd890, smg: 0xffc870, ar: 0xffe0a0, shotgun: 0xffa050, rifle: 0xd8ecff, revolver: 0xffd8a0, burst: 0xffe2b0, mini: 0xffc060 };

  // Point particles. Each turns slowly so lumpy smoke never shows the same face twice.
  // tint scales colour for normal-blended systems (smoke is lit by the scene, roughly).
  const DISCO = [0xff2bd6, 0x29f0ff, 0x9dff2e, 0xffe83a, 0x8a4bff, 0xff5a2b];

  function particles(THREE, count, additive, map, tint) {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count), alpha = new Float32Array(count), rot = new Float32Array(count);
    const vel = new Float32Array(count * 3);
    // One lasting record per slot, and which slots are in the air (a burst fills hundreds at once: no garbage).
    const info = Array.from({ length: count }, () => ({ t: 0, life: 1, s0: 0, s1: 0, a: 1, g: 0, drag: 0, floor: false, at: 0, stick: false, soft: false, spin: 0 })), live = new Uint8Array(count);
    // Whether the buffers may differ from what the card has. With nothing in the air they are left alone.
    let stale = true;
    const geo = new THREE.BufferGeometry();
    const attr = (name, array, n) => { const a = new THREE.BufferAttribute(array, n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    const attrs = [attr('position', pos, 3), attr('pcolor', col, 3), attr('psize', size, 1), attr('palpha', alpha, 1), attr('prot', rot, 1)];
    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, scale: { value: 600 }, tint: { value: tint || 1 }, near: { value: 0 } },
      vertexShader: 'attribute vec3 pcolor; attribute float psize; attribute float palpha; attribute float prot; uniform float scale; uniform float near; uniform float tint; varying vec3 vc; varying float va; varying vec2 vr; void main(){ vc = pcolor * tint; va = palpha; vr = vec2(cos(prot), sin(prot)); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(420.0, psize * scale / max(0.15, -mv.z)); ' +
        // Too thin for the pixels to keep any of it (below): not drawn at all. A cloud is at its largest just then.
        'if (near > 0.0) va *= smoothstep(0.15, 1.0, -mv.z / (near * psize + 0.3)); if (va < 0.01) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); } }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vc; varying float va; varying vec2 vr; void main(){ vec2 c = gl_PointCoord - 0.5; c = vec2(c.x * vr.x - c.y * vr.y, c.x * vr.y + c.y * vr.x) + 0.5; float a = texture2D(map, c).a * va; if (a < 0.01) discard; gl_FragColor = vec4(vc, a); }',
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    let next = 0;
    return {
      points,
      material,
      add(x, y, z, vx, vy, vz, o) {
        const i = next;
        next = (next + 1) % count;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        const c = o.color;
        col[i * 3] = ((c >> 16) & 255) / 255; col[i * 3 + 1] = ((c >> 8) & 255) / 255; col[i * 3 + 2] = (c & 255) / 255;
        rot[i] = Math.random() * TAU;
        const p = info[i];
        p.t = 0; p.life = o.life; p.s0 = o.size; p.s1 = o.end === undefined ? o.size : o.end; p.a = o.alpha === undefined ? 1 : o.alpha;
        p.g = o.gravity || 0; p.drag = o.drag || 0; p.floor = !!o.floor || o.floor === 0; p.at = typeof o.floor === 'number' ? o.floor : 0; p.stick = !!o.stick; p.soft = !!o.soft; p.spin = o.soft ? (Math.random() - 0.5) * 1.2 : 0;
        live[i] = 1; stale = true;
      },
      update(dt) {
        if (!stale) return;
        stale = false;
        for (let i = 0; i < count; i++) {
          if (!live[i]) { size[i] = 0; continue; }
          const p = info[i];
          p.t += dt;
          const k = p.t / p.life;
          if (k >= 1) { live[i] = 0; size[i] = 0; alpha[i] = 0; continue; }
          stale = true;
          const d = Math.max(0, 1 - p.drag * dt);
          vel[i * 3] *= d; vel[i * 3 + 2] *= d;
          vel[i * 3 + 1] = vel[i * 3 + 1] * d - p.g * dt;
          pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
          // (stick: what lands stays where it lands.)
          if (p.floor && p.stick && pos[i * 3 + 1] < p.at + 0.02) { pos[i * 3 + 1] = p.at + 0.02; vel[i * 3] = vel[i * 3 + 1] = vel[i * 3 + 2] = 0; }
          else if (p.floor && pos[i * 3 + 1] < p.at + 0.02) { pos[i * 3 + 1] = p.at + 0.02; vel[i * 3 + 1] *= -0.3; vel[i * 3] *= 0.6; vel[i * 3 + 2] *= 0.6; }
          // Smoke grows fast then slows, swells in and thins away; sparks just fade.
          if (p.soft) {
            size[i] = p.s0 + (p.s1 - p.s0) * (1 - (1 - k) * (1 - k));
            alpha[i] = p.a * Math.min(1, k * 7) * Math.pow(1 - k, 1.6);
            rot[i] += p.spin * dt;
          } else {
            size[i] = p.s0 + (p.s1 - p.s0) * k;
            alpha[i] = p.a * (1 - k * k);
          }
        }
        for (const a of attrs) a.needsUpdate = true;
      },
      clear() { live.fill(0); stale = true; },
    };
  }

  // Sparks drawn as short lines along their motion, so they read as streaks, not dots.
  function streaks(THREE, count) {
    const pos = new Float32Array(count * 6), col = new Float32Array(count * 6);
    const p = new Float32Array(count * 3), v = new Float32Array(count * 3);
    const info = Array.from({ length: count }, () => ({ t: 0, life: 1, g: 0, len: 0, r: 0, gr: 0, b: 0 })), live = new Uint8Array(count);
    let stale = true;
    const geo = new THREE.BufferGeometry();
    const pa = new THREE.BufferAttribute(pos, 3), ca = new THREE.BufferAttribute(col, 3);
    pa.setUsage(THREE.DynamicDrawUsage); ca.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pa); geo.setAttribute('color', ca);
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    lines.frustumCulled = false;
    let next = 0;
    return {
      lines,
      add(x, y, z, vx, vy, vz, o) {
        const i = next;
        next = (next + 1) % count;
        p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
        v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz;
        const c = o.color;
        const q = info[i];
        q.t = 0; q.life = o.life; q.g = o.gravity === undefined ? 9 : o.gravity; q.len = o.len || 0.025;
        q.r = ((c >> 16) & 255) / 255; q.gr = ((c >> 8) & 255) / 255; q.b = (c & 255) / 255;
        live[i] = 1; stale = true;
      },
      update(dt) {
        if (!stale) return;
        stale = false;
        for (let i = 0; i < count; i++) {
          const o = i * 6;
          if (!live[i]) { for (let a = o; a < o + 6; a++) col[a] = 0; continue; }
          const q = info[i];
          q.t += dt;
          const k = q.t / q.life;
          if (k >= 1) { live[i] = 0; for (let a = o; a < o + 6; a++) col[a] = 0; continue; }
          stale = true;
          v[i * 3 + 1] -= q.g * dt;
          for (let a = 0; a < 3; a++) p[i * 3 + a] += v[i * 3 + a] * dt;
          if (p[i * 3 + 1] < 0.01 && v[i * 3 + 1] < 0) { p[i * 3 + 1] = 0.01; v[i * 3 + 1] *= -0.35; v[i * 3] *= 0.5; v[i * 3 + 2] *= 0.5; }
          for (let a = 0; a < 3; a++) { pos[o + a] = p[i * 3 + a]; pos[o + 3 + a] = p[i * 3 + a] - v[i * 3 + a] * q.len; }
          // Cools from white-hot through orange to nothing.
          const heat = 1 - k, w = Math.max(0, 1 - k * 3);
          col[o] = (q.r + (1 - q.r) * w) * heat; col[o + 1] = (q.gr + (1 - q.gr) * w) * heat * heat; col[o + 2] = (q.b + (1 - q.b) * w) * heat * heat * heat;
          col[o + 3] = col[o] * 0.3; col[o + 4] = col[o + 1] * 0.2; col[o + 5] = col[o + 2] * 0.1;
        }
        pa.needsUpdate = ca.needsUpdate = true;
      },
      clear() { live.fill(0); stale = true; },
    };
  }

  // Small solid things that fly, tumble, bounce and settle: spent brass and blast debris.
  // Each kind gets its own pool of meshes so a burst of one never steals the other.
  function tumblers(THREE, scene, count, geometry, material) {
    const list = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geometry, material);
      m.visible = false;
      m.castShadow = false;
      m.matrixAutoUpdate = true;
      scene.add(m);
      list.push({ m, t: 0, life: 1, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, k: 1, floor: 0, r: 0.01, s: 1, rest: false, trail: 0, bounced: 0 });
    }
    let next = 0;
    return {
      list,
      add(x, y, z, vx, vy, vz, o) {
        const q = list[next];
        next = (next + 1) % count;
        q.m.position.set(x, y, z);
        q.m.rotation.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU);
        q.vx = vx; q.vy = vy; q.vz = vz;
        const spin = o.spin || 20;
        q.sx = rnd(-spin, spin); q.sy = rnd(-spin, spin); q.sz = rnd(-spin, spin);
        q.t = 0; q.life = o.life; q.k = o.over ? -1 : 1; q.floor = o.floor || 0; q.r = o.r || 0.01; q.s = o.scale || 1; q.rest = false;
        q.trail = o.trail || 0; q.bounced = 0;
        q.m.scale.setScalar(q.s);
        q.m.visible = true;
      },
      update(dt, fx) {
        for (const q of list) {
          if (!q.m.visible) continue;
          q.t += dt;
          if (q.t >= q.life) { q.m.visible = false; continue; }
          const p = q.m.position;
          if (!q.rest) {
            q.vy -= 9.8 * dt * q.k;
            p.x += q.vx * dt; p.y += q.vy * dt; p.z += q.vz * dt;
            q.m.rotation.x += q.sx * dt; q.m.rotation.y += q.sy * dt; q.m.rotation.z += q.sz * dt;
            if (q.trail > 0 && fx && Math.random() < dt * 30) fx.smoke.add(p.x, p.y, p.z, 0, 0.2, 0, { color: 0x3a3430, size: 0.1 * q.trail, end: 0.5 * q.trail, life: rnd(0.6, 1.1), alpha: 0.35, drag: 2, gravity: -0.3, soft: true });
            if ((p.y - q.floor) * q.k < q.r && q.vy * q.k < 0) {
              p.y = q.floor + q.r * q.k;
              q.bounced++;
              // Each bounce loses most of the fall and some of the slide; the spin settles flat.
              q.vy = -q.vy * 0.38; q.vx *= 0.62; q.vz *= 0.62;
              q.sx *= 0.5; q.sy *= 0.7; q.sz *= 0.5;
              q.trail = 0;
              if (Math.abs(q.vy) < 0.35 || q.bounced > 4) {
                q.rest = true;
                // Lie down on the ground.
                q.m.rotation.x = Math.PI / 2; q.m.rotation.z = 0;
              }
            }
          }
          // Shrink away over the last half second.
          const left = q.life - q.t;
          if (left < 0.5) q.m.scale.setScalar(q.s * Math.max(0.01, left / 0.5));
        }
      },
      clear() { for (const q of list) q.m.visible = false; },
    };
  }

  // Events that happen to a body, wherever its feet are.
  const BODILY = new Set(['spawn', 'death', 'land', 'dash', 'jump', 'bone', 'dance', 'stun', 'link', 'yeet', 'yeetland', 'flip']);

  // Which floor patch a point is on, for the right kind of dust.
  function floorKind(arena, x, y) {
    let kind = arena.theme === 'beach' ? 'sand' : arena.theme === 'base' ? 'berm' : arena.theme === 'cinema' ? 'concrete' : arena.theme === 'plumb' ? 'plate' : arena.theme === 'nimbus' ? 'cloud' : 'ground';
    if (!RH.eachCopy || !arena.layout) return kind;
    RH.eachCopy(arena.layout, arena.layout.floors || [], (f) => {
      const a = -((f.a || 0) * Math.PI) / 180, dx = x - f.x, dy = y - f.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= f.w / 2 && Math.abs(ly) <= f.h / 2) kind = f.kind;
    });
    return SURFACE[kind] ? kind : arena.theme === 'beach' ? 'sand' : 'ground';
  }

  // What a bullet kicks off a surface: [dust colour, chip colour, class].
  // Classes: metal (sparks), wood (splinters), stone (grit and dust), sand (a spray), ground (dirt).
  const WOOD = [0x6a5a48, 0x9a7a50, 'wood'], DARKWOOD = [0x5a4634, 0x8a6a44, 'wood'], METAL = [0x4a4640, 0x2a2826, 'metal'], BLACK = [0x4c4854, 0x625c6c, 'stone'];
  const VAPOUR = [0xf2ece6, 0xdfe2f2, 'cloud'];
  const SURFACE = {
    // Cloudhouse: a shot goes into cloud and leaves a dimple.
    cloud: VAPOUR, puff: VAPOUR, pillow: VAPOUR, spire: VAPOUR, arch: VAPOUR, islet: VAPOUR, pipe: VAPOUR, bridge: VAPOUR, terrace: VAPOUR, cloudstep: VAPOUR,
    brick: [0x7a5040, 0x6a3426, 'stone'], coal: [0x1a1a1e, 0x0c0c0e, 'stone'], chimney: [0x7a5040, 0x6a3426, 'stone'],
    rock: [0x6a665e, 0x4a4640, 'stone'], stone: [0x77726a, 0x55504a, 'stone'], road: [0x5a5650, 0x3a3834, 'stone'],
    brickfloor: [0x6a4a3a, 0x5a3426, 'stone'], concrete: [0x77726a, 0x55504a, 'stone'],
    cabin: WOOD, sleepers: DARKWOOD, crate: [0x7a6040, 0xa8844c, 'wood'], boxcar: DARKWOOD, bench: DARKWOOD, flatbed: DARKWOOD,
    plank: WOOD, header: WOOD, sill: WOOD, pillar: WOOD, cabinet: DARKWOOD, pierdeck: WOOD, pile: DARKWOOD, shack: WOOD,
    palm: [0x6a5a40, 0x8a7a50, 'wood'], counter: DARKWOOD, table: DARKWOOD, furniture: DARKWOOD, boat: WOOD, hull: WOOD,
    log: DARKWOOD, fence: WOOD, low: WOOD, planks: WOOD, house: WOOD, veranda: WOOD, boathouse: WOOD,
    loco: METAL, machine: METAL, tank: [0x4a3a30, 0x3a2418, 'metal'], post: METAL, barrel: [0x4a3a30, 0x5a1a10, 'metal'],
    tower: METAL, car: METAL, rail: METAL,
    // Plumb: the same black stone all over, a paler one for the walls that fall, and the bob.
    plate: BLACK, kerb: BLACK, bar: BLACK, block: BLACK, fin: BLACK, beam: BLACK, pier: BLACK, loose: [0x8a8490, 0xaaa4b0, 'stone'], bob: METAL,
    // Army base.
    shelter: [0x8a8478, 0x6a655c, 'stone'], roof: [0x8a8478, 0x6a655c, 'stone'], blast: [0x8a8478, 0x6a655c, 'stone'], ctower: [0x8a8478, 0x6a655c, 'stone'],
    hq: [0x8a7a64, 0x6a5a48, 'stone'], barracks: [0x8a7a64, 0x6a5a48, 'stone'], bunker: [0x8a8478, 0x6a655c, 'stone'], jersey: [0x8a8478, 0x6a655c, 'stone'],
    hall: METAL, container: METAL, container2: METAL, truck: METAL, fueltank: METAL, wtower: METAL, mast: METAL, radome: METAL, generator: METAL, vehicle: METAL,
    bastion: [0x8a8478, 0x6a655c, 'stone'], bastionroof: [0x8a8478, 0x6a655c, 'stone'], deflector: METAL,
    berm: [0xb09a72, 0x8a7656, 'sand'], hesco: [0xb09a72, 0x8a7656, 'sand'], gravel: [0x8a8274, 0x6a6458, 'stone'], asphalt: [0x3a3836, 0x2a2826, 'stone'], runway: [0x3a3836, 0x2a2826, 'stone'],
    sandbag: [0xa08e68, 0xb8a47a, 'sand'], dune: [0xcbb68c, 0xd8c49a, 'sand'], ridge: [0xcbb68c, 0xd8c49a, 'sand'],
    sand: [0xcbb68c, 0xd8c49a, 'sand'], ground: [0x4a443c, 0x2c2824, 'ground'],
    // Cinema: plaster walls, plush and carpet (a soft puff, no chips), the stage's boards, terrazzo and tile.
    cwall: [0x8a7f72, 0xb0a494, 'stone'], column: [0x9a948a, 0xc8c0b4, 'stone'], rubble: [0x8a8074, 0xa89c8c, 'stone'], ledge: [0x8a7f72, 0xb0a494, 'stone'],
    tier: [0x4a2a2c, 0x3a1c1e, 'ground'], carpet: [0x4a2a2c, 0x3a1c1e, 'ground'], seats: [0x5a2226, 0x3a1416, 'ground'],
    stage: DARKWOOD, stagewood: DARKWOOD, step: [0x77726a, 0x55504a, 'stone'], deck: [0x77726a, 0x55504a, 'stone'], parapet: [0x8a7f72, 0xb0a494, 'stone'],
    kiosk: WOOD, standee: [0x6a5a48, 0x8a7a64, 'wood'], speaker: DARKWOOD, shelf: METAL, stall: METAL, boards: WOOD,
    terrazzo: [0x8a857a, 0x5a564e, 'stone'], tile: [0x9a9a92, 0x6a6a62, 'stone'], lino: [0x5a5650, 0x3a3834, 'stone'],
  };
  // Bullet holes by class: [colour, opacity, size].
  const HOLE = { cloud: [0x7d8cc0, 0.4, 0.2], metal: [0x0a0a0a, 0.7, 0.07], wood: [0x0c0805, 0.8, 0.1], stone: [0x14100e, 0.75, 0.11], sand: [0x3a2c18, 0.32, 0.22], ground: [0x0a0806, 0.55, 0.13] };

  // Shows a thing that is mostly not there, or puts it away: out of the scene, not just hidden, because the renderer
  // works out the place of every part of a hidden model each frame all the same.
  RH.shelve = (scene, o, on) => {
    o.visible = on;
    if (on) { if (o.parent !== scene) scene.add(o); } else if (o.parent) o.parent.remove(o);
  };

  // The effects as they are for something worked out in a world given half a turn (whoever hangs head down on Plumb):
  // set back where they are. C is the height of the slab, in metres.
  RH.fxTurned = (fx, C) => {
    const put = (sys) => ({
      add: (x, y, z, vx, vy, vz, o) => {
        const q = o && (o.gravity || o.floor) ? Object.assign({}, o, { gravity: -(o.gravity || 0), floor: false }) : o;
        sys.add(x, C - y, -z, vx, -vy, -vz, q);
      },
    });
    return {
      light: (x, y, z, ...r) => fx.light(x, C - y, -z, ...r),
      decal: (x, y, z, nx, ny, nz, ...r) => fx.decal(x, C - y, -z, nx, -ny, -nz, ...r),
      wave: (x, y, z, ...r) => fx.wave(x, C - y, -z, ...r),
      glows: put(fx.glows), smoke: put(fx.smoke),
    };
  };

  class Effects {
    constructor(THREE, scene, kit) {
      this.THREE = THREE;
      this.scene = scene;
      this.kit = kit;
      const soft = kit.texture(RH.art.puff(false)), hard = kit.texture(RH.art.puff(true));
      this.soft = soft;
      this.flashTex = kit.texture(RH.art.flash());
      // A dark world sets how much light its smoke catches.
      this.glows = particles(THREE, 1600, true, soft);
      this.smoke = particles(THREE, 1400, false, kit.texture(RH.art.smoke()), scene.userData.smokeLight || 1);
      this.sparks = streaks(THREE, 400);
      this.lightScale = scene.userData.fxLight || 1;
      scene.add(this.smoke.points, this.glows.points, this.sparks.lines);

      const additive = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity === undefined ? 1 : opacity, blending: THREE.AdditiveBlending, depthWrite: false });

      // Tracers: thin streaks, each with its own material so it can fade in away from the muzzle.
      // The streak is brightest at the head and thins to nothing at the tail.
      const streak = new THREE.BoxGeometry(1, 1, 1);
      {
        const pos = streak.attributes.position, colors = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const k = pos.getZ(i) + 0.5;
          colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0.15 + 0.85 * k;
        }
        streak.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      this.tracers = [];
      for (let i = 0; i < 110; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: TRACER.pistol, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true, toneMapped: false });
        const m = new THREE.Mesh(streak, mat);
        m.visible = false;
        m.frustumCulled = false;
        scene.add(m);
        this.tracers.push(m);
      }
      // Rifle shots leave a faint line in the air for a moment.
      this.trails = [];
      this.offsets = new WeakMap();
      this.shown = new WeakMap();

      // Spent brass, shotgun hulls and blast debris.
      const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89a48, metalness: 0.85, roughness: 0.3, emissive: 0x2a1a06 });
      const hullMat = new THREE.MeshStandardMaterial({ color: 0x9a2418, metalness: 0.1, roughness: 0.6, emissive: 0x200604 });
      const caseGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.024, 7);
      caseGeo.rotateX(Math.PI / 2);
      const hullGeo = new THREE.CylinderGeometry(0.0095, 0.0095, 0.05, 8);
      hullGeo.rotateX(Math.PI / 2);
      this.brass = tumblers(THREE, scene, 48, caseGeo, brassMat);
      this.hulls = tumblers(THREE, scene, 14, hullGeo, hullMat);
      const chunk = new THREE.DodecahedronGeometry(0.05, 0);
      // The height of the slab while something that happens on its underside is being drawn, else 0: it is all
      // worked out as if on the ground and turned over on the way out (see consume).
      this.over = 0;
      this.debris = tumblers(THREE, scene, 40, chunk, new THREE.MeshStandardMaterial({ color: 0x2c2622, roughness: 0.95, flatShading: true }));

      for (const s of [this.glows, this.smoke, this.sparks, this.brass, this.hulls, this.debris]) {
        const add = s.add;
        s.add = (x, y, z, vx, vy, vz, o) => {
          if (!this.over) { add(x, y, z, vx, vy, vz, o); return; }
          const q = Object.assign({}, o, { over: true });
          if (o.gravity) q.gravity = -o.gravity;
          q.floor = typeof o.floor === 'number' ? this.over - o.floor : false;
          add(x, this.over - y, z, vx, -vy, vz, q);
        };
      }

      this.rockets = [];
      for (let i = 0; i < 8; i++) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.32, 10), new THREE.MeshBasicMaterial({ color: 0x565b4a }));
        body.rotation.x = Math.PI / 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 10), new THREE.MeshBasicMaterial({ color: 0xff5530 }));
        tip.rotation.x = Math.PI / 2;
        tip.position.z = 0.24;
        g.add(body, tip);
        g.visible = false;
        scene.add(g);
        this.rockets.push(g);
      }

      // The quad launcher's bombs: small, round-nosed, with a tail ring and a band in the colour of their fuse.
      this.bomblets = [];
      const steel = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.45, metalness: 0.6 }), nose = new THREE.MeshBasicMaterial({ color: 0xffb02e }), belly = new THREE.MeshBasicMaterial({ color: 0xff5a24 });
      const shape = new THREE.LatheGeometry([[0, -0.085], [0.017, -0.085], [0.02, -0.045], [0.036, -0.025], [0.04, 0.01], [0.037, 0.035]].map(([r, y]) => new THREE.Vector2(r, y)), 12);
      const tipGeo = new THREE.SphereGeometry(0.037, 12, 6, 0, TAU, 0, Math.PI / 2), bandGeo = new THREE.CylinderGeometry(0.0412, 0.0412, 0.012, 12, 1, true), ringGeo = new THREE.CylinderGeometry(0.037, 0.037, 0.026, 12, 1, true), finGeo = new THREE.BoxGeometry(0.072, 0.03, 0.003);
      for (let i = 0; i < 24; i++) {
        const g = new THREE.Group(), b = new THREE.Group(), tip = new THREE.Mesh(tipGeo, nose), belt = new THREE.Mesh(bandGeo, belly), ring = new THREE.Mesh(ringGeo, steel), f1 = new THREE.Mesh(finGeo, steel), f2 = new THREE.Mesh(finGeo, steel);
        tip.position.y = 0.035; belt.position.y = 0.008; ring.position.y = f1.position.y = f2.position.y = -0.072; f2.rotation.y = Math.PI / 2;
        b.add(new THREE.Mesh(shape, steel), tip, belt, ring, f1, f2); b.rotation.x = Math.PI / 2; b.scale.setScalar(1.25);
        g.add(b); g.visible = false; scene.add(g);
        this.bomblets.push(g);
      }

      this.beams = [];
      this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
      this.additive = additive;

      this.lights = [];
      for (let i = 0; i < 4; i++) {
        const l = new THREE.PointLight(0xffc070, 0, 10, 1.6);
        scene.add(l);
        this.lights.push({ light: l, t: 0, life: 1, power: 0 });
      }

      this.sprites = [];
      for (let i = 0; i < 24; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        s.visible = false;
        scene.add(s);
        const slot = { s, t: 0, life: 1, s0: 1, s1: 1, alpha: 1, op: 1, owner: null };
        // A muzzle flash is not drawn for its own shooter's eye: the gun in hand has its own.
        s.onBeforeRender = (r, sc, cam) => {
          const o = slot.owner;
          const mine = o && Math.abs(cam.position.x - o.x * RH.M) < 0.6 && Math.abs(cam.position.z - o.y * RH.M) < 0.6 && Math.abs(cam.position.y - RH.eyeZ(o) * RH.M) < 0.6;
          s.material.opacity = mine ? 0 : slot.op;
        };
        this.sprites.push(slot);
      }

      this.shells = [];
      const ball = new THREE.SphereGeometry(1, 20, 14);
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(ball, additive(0xffa040, 0));
        m.visible = false;
        scene.add(m);
        this.shells.push({ m, t: 1, life: 1, r: 1 });
      }

      this.orbs = [];
      const orb = new THREE.SphereGeometry(1, 18, 14);
      for (let i = 0; i < 4; i++) {
        const g = new THREE.Group();
        const core = new THREE.Mesh(orb, additive(0xfff0e0, 1));
        const shell = new THREE.Mesh(orb, additive(0xff2a12, 0.75));
        const outer = new THREE.Mesh(orb, additive(0xd00808, 0.3));
        core.scale.setScalar(0.14); shell.scale.setScalar(0.27); outer.scale.setScalar(0.45);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.025, 8, 36), additive(0xff8a70, 0.8));
        g.add(core, shell, outer, halo);
        g.visible = false;
        scene.add(g);
        this.orbs.push(g);
      }

      // Shockwaves thrown out by the blast.
      this.waves = [];
      const band = new THREE.TorusGeometry(1, 0.045, 8, 64);
      for (let i = 0; i < 9; i++) {
        const m = new THREE.Mesh(band, additive(0xff3018, 0));
        m.visible = false;
        scene.add(m);
        this.waves.push({ m, t: 0, life: 1, r: 1 });
      }

      // Marks left on surfaces; each fades out on its own time.
      this.decals = [];
      const flatPlane = new THREE.PlaneGeometry(1, 1);
      this.hardTex = hard;
      for (let i = 0; i < 120; i++) {
        const mat = new THREE.MeshBasicMaterial({ map: hard, color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const m = new THREE.Mesh(flatPlane, mat);
        m.visible = false;
        scene.add(m);
        this.decals.push({ m, t: 0, life: 1, alpha: 1 });
      }
      this.nextDecal = 0;
      this.shake = 0;
      this.quakes = [];
    }

    wave(x, y, z, r, life, face, color) {
      const w = this.waves.find((q) => !q.m.visible) || this.waves[0];
      w.m.material.color.setHex(color || 0xff3018);
      if (this.over) y = this.over - y;
      w.m.position.set(x, y, z);
      if (face) w.m.lookAt(x + face.x, y + face.y, z + face.z);
      else w.m.rotation.set(Math.PI / 2, 0, 0);
      w.m.visible = true;
      w.t = 0; w.life = life; w.r = r;
      w.m.scale.setScalar(0.1);
    }

    // Everything it has put away at the moment.
    shelved() {
      const list = [];
      if (this.chips) for (const c of this.chips) list.push(c.m);
      for (const d of this.discos || []) list.push(d.g);
      if (this.loot) for (const t in this.loot) for (const g of this.loot[t]) if (g) list.push(g);
      return list;
    }

    // Everything below that used to be built the first time something happened (a bone, a bottle or a disco ball in the
    // air, a gull's cry) is built here while the map loads, put away. Returns a few loose things in a group for the
    // view to draw once, so their shaders and buffers are ready too (View.touchWorld).
    warm() {
      const bits = new this.THREE.Group();
      if (!this.kit) return bits;
      if (RH.loot) {
        this.makeChips();
        if (!this.rushes) this.rushes = [];
        if (!this.rushes.length) this.rushes.push(this.makeRush());
        if (!this.discos) this.discos = [];
        if (!this.discos.length) this.discos.push(this.makeDisco());
        if (!this.marks) this.marks = [];
        while (this.marks.length < 4) this.marks.push(this.makeMark());
        for (const type of ['stay', 'stay', 'stay', 'stay', 'bottle', 'bottle', 'boogie', 'boogie', 'yeet', 'yeet', 'bone', 'bone', 'groen', 'groen', 'drek', 'drek']) {
          const g = this.lootMesh(type);
          if (g) this.lootPool(type).push(g);
        }
      }
      if (RH.MeeuwFx) {
        if (!this.meeuw) this.meeuw = new RH.MeeuwFx(this);
        bits.add(this.meeuw.warm());
      }
      return bits;
    }

    // Bone chips: little real bones (from the bone kit) thrown by the Skeleton Gun, swirling
    // round the line they were thrown along, then tumbling down and shrinking away.
    boneChips(x, y, z, dx, dy, dz, n, speed, swirl) {
      if (!this.kit || !RH.loot || !RH.loot.boneKit) return;
      this.makeChips();
      const l = Math.hypot(dx, dy, dz) || 1;
      for (let i = 0; i < n; i++) {
        const c = this.chips[this.chipAt++ % this.chips.length];
        c.t = 0; c.life = 0.55 + Math.random() * 0.5;
        c.p.set(x, y, z);
        c.d.set(dx / l, dy / l, dz / l);
        const sp = speed * (0.6 + Math.random() * 0.6);
        c.v.set(c.d.x * sp + (Math.random() - 0.5) * 1.5, c.d.y * sp + Math.random() * 1.2, c.d.z * sp + (Math.random() - 0.5) * 1.5);
        c.a = Math.random() * TAU; c.r = 0; c.w = (swirl || 14) * (Math.random() < 0.5 ? -1 : 1);
        c.spin.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
        RH.shelve(this.scene, c.m, true);
        c.m.scale.setScalar(1);
      }
    }

    makeChips() {
      if (this.chips || !RH.loot.boneKit) return;
      const THREE = this.THREE;
      const K = RH.loot.boneKit(THREE);
      const mat = new THREE.MeshStandardMaterial({ map: this.kit.texture(RH.loot.boneMap(), true), color: 0xf0e8d4, roughness: 0.6, emissive: 0x1c4a16, emissiveIntensity: 0.5 });
      const geos = [K.longBone(0.05, 0.005), K.longBone(0.034, 0.004), K.tooth(0.024, true), K.tooth(0.02), K.vertebra(0.008)];
      this.chips = [];
      for (let i = 0; i < 48; i++) {
        const m = new THREE.Mesh(geos[i % geos.length], mat);
        m.visible = false;
        this.chips.push({ m, t: 0, life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), d: new THREE.Vector3(), a: 0, r: 0, w: 0, spin: new THREE.Vector3() });
      }
      this.chipAt = 0;
    }

    stepChips(dt) {
      if (!this.chips) return;
      const THREE = this.THREE, u = this.chipU || (this.chipU = new THREE.Vector3()), w = this.chipW || (this.chipW = new THREE.Vector3());
      for (const c of this.chips) {
        if (!c.m.visible) continue;
        c.t += dt;
        if (c.t >= c.life) { RH.shelve(this.scene, c.m, false); continue; }
        c.v.y -= 7 * dt;
        c.v.multiplyScalar(Math.exp(-dt * 2.2));
        c.p.addScaledVector(c.v, dt);
        // The swirl: an offset that turns round the throw line and widens, then dies away.
        c.a += c.w * dt;
        c.r = Math.min(0.18, c.r + dt * 0.5) * (1 - c.t / c.life);
        u.set(-c.d.z, 0, c.d.x).normalize();
        if (u.lengthSq() < 0.01) u.set(1, 0, 0);
        w.crossVectors(c.d, u);
        c.m.position.copy(c.p).addScaledVector(u, Math.cos(c.a) * c.r).addScaledVector(w, Math.sin(c.a) * c.r);
        c.m.rotation.x += c.spin.x * dt; c.m.rotation.y += c.spin.y * dt; c.m.rotation.z += c.spin.z * dt;
        c.m.scale.setScalar(Math.min(1, (c.life - c.t) * 4));
      }
    }

    clear() {
      if (this.chips) for (const c of this.chips) RH.shelve(this.scene, c.m, false);
      for (const w of this.waves) w.m.visible = false;
      this.glows.clear();
      this.smoke.clear();
      this.sparks.clear();
      this.trails.length = 0;
      this.quakes.length = 0;
      this.brass.clear(); this.hulls.clear(); this.debris.clear();
      for (const d of this.decals) d.m.visible = false;
      for (const b of this.beams) this.scene.remove(b.group);
      for (const d of this.discos || []) { RH.shelve(this.scene, d.g, false); for (const s of d.spots) s.m.visible = false; }
      this.beams.length = 0;
      for (const s of this.stuck || []) { s.t = 99; s.g.visible = false; }
      for (const l of this.lights) { l.light.intensity = 0; l.power = 0; }
    }

    // Where the muzzle roughly is, in scene space.
    muzzle(p) {
      const M = RH.M, c = Math.cos(p.aim), s = Math.sin(p.aim), cq = Math.cos(p.pitch), sq = Math.sin(p.pitch);
      // The gun moves to the middle when aiming.
      const over = p.inv ? -1 : 1, side = 0.16 * (1 - p.ads) * over, low = p.weapon && p.weapon.type === 'mini', reach = low ? 0.74 : 0.6, drop = (low ? 0.33 - 0.2 * p.ads : 0.14 - 0.07 * p.ads) * over; // the minigun is long and carried low
      let ox = c * cq * reach - s * side, oy = sq * reach - drop, oz = s * cq * reach + c * side;
      // Up against a wall the muzzle would poke out the far side: pull it back to this side,
      // so a shot never seems to start beyond the wall.
      const g = this.game, eye = RH.eyeZ(p);
      if (g && g.raycast3) {
        const h = g.raycast3(p.x, p.y, eye, p.x + ox / M, p.y + oz / M, eye + oy / M);
        if (h) { const k = Math.max(0, h.t - 0.15); ox *= k; oy *= k; oz *= k; }
      }
      return new this.THREE.Vector3(p.x * M + ox, eye * M + oy, p.y * M + oz);
    }

    // sharp: a muzzle pulse that peaks at once and drops away fast, with a flicker.
    light(x, y, z, color, power, life, sharp) {
      let slot = this.lights[0];
      for (const l of this.lights) if (l.light.intensity < slot.light.intensity) slot = l;
      slot.light.position.set(x, this.over ? this.over - y : y, z);
      slot.light.color.setHex(color);
      // Powers were set for the old flat lighting; against real lamp levels they need halving.
      power *= this.lightScale;
      slot.t = 0; slot.life = life; slot.power = power; slot.sharp = !!sharp;
      slot.light.intensity = power;
    }

    // shaped: use the petalled flash, turned at random, instead of a round glow.
    // owner: a player whose own view should not see this sprite.
    sprite(x, y, z, color, s0, s1, life, alpha, shaped, owner) {
      let slot = this.sprites[0];
      for (const q of this.sprites) if (!q.s.visible) { slot = q; break; }
      slot.s.material.map = shaped ? this.flashTex : this.soft;
      slot.s.material.rotation = shaped ? Math.random() * TAU : 0;
      slot.s.position.set(x, y, z);
      slot.s.material.color.setHex(color);
      slot.s.visible = true;
      slot.t = 0; slot.life = life; slot.s0 = s0; slot.s1 = s1; slot.alpha = alpha === undefined ? 1 : alpha;
      slot.s.scale.set(s0, s0, 1);
      slot.s.material.opacity = slot.op = slot.alpha;
      slot.owner = owner || null;
    }

    // A mark on a surface. color/alpha default to a black hole; scorches are soft-edged and last longer.
    decal(x, y, z, nx, ny, nz, size, scorch, color, alpha, softEdge) {
      const d = this.decals[this.nextDecal];
      this.nextDecal = (this.nextDecal + 1) % this.decals.length;
      const m = d.m;
      m.material.map = scorch || softEdge ? this.soft : this.hardTex;
      m.material.color.setHex(color === undefined ? 0x000000 : color);
      d.alpha = alpha === undefined ? (scorch ? 0.85 : 0.75) : alpha;
      m.material.opacity = d.alpha;
      d.t = 0; d.life = scorch ? 24 : 16;
      const lift = scorch ? 0.02 : 0.012;
      if (this.over) { y = this.over - y; ny = -ny; }
      m.position.set(x + nx * lift, y + ny * lift, z + nz * lift);
      m.lookAt(x + nx, y + ny, z + nz);
      m.rotateZ(Math.random() * TAU);
      m.scale.set(size, size, 1);
      m.visible = true;
    }

    // Brass for one shot, flicked out of the right side with a little spin.
    eject(p, m, type, game) {
      const over = p.inv ? -1 : 1, up = (1 - p.ads * 0.3) * over;
      const fx = Math.cos(p.aim), fz = Math.sin(p.aim);
      const floor = p.inv ? game.plumb.ceil * RH.M : p.ground ? p.z * RH.M : Math.max(0, game.floorBelow(p.x, p.y)) * RH.M;
      const sx = m.x - fx * 0.22 - fz * 0.05 * over, sy = m.y + 0.03 * over, sz = m.z - fz * 0.22 + fx * 0.05 * over;
      const out = rnd(1.4, 2.2) * over, back = rnd(-0.6, 0.1);
      // Carry the shooter's motion so brass doesn't hang in the air behind a runner.
      const vx = p.vx * RH.M, vz = p.vy * RH.M;
      const v = [-fz * out + fx * back + vx, rnd(1.4, 2.3) * up, fx * out + fz * back + vz];
      if (type === 'shotgun') this.hulls.add(sx, sy, sz, v[0] * 0.8, v[1], v[2] * 0.8, { life: 4, floor, over: p.inv, r: 0.009, spin: 14 });
      else this.brass.add(sx, sy, sz, v[0], v[1], v[2], { life: type === 'mini' ? 1.6 : type === 'smg' ? 2.5 : 3.5, floor, over: p.inv, r: 0.006, spin: 26, scale: type === 'rifle' ? 1.1 : type === 'ar' || type === 'burst' ? 0.9 : 0.75 });
    }

    // The Boilerman blows off a little steam with every shot, out of both sides behind the barrel.
    steam(m, dir, owner) {
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const v = rnd(0.5, 1.5);
        this.smoke.add(m.x - dir.x * 0.22 - dir.z * 0.03 * s, m.y - dir.y * 0.22, m.z - dir.z * 0.22 + dir.x * 0.03 * s, -dir.z * v * s + owner.vx * RH.M, rnd(0.2, 0.7) * (owner.inv ? -1 : 1), dir.x * v * s + owner.vy * RH.M, { color: 0xdfe4e6, size: 0.03, end: rnd(0.2, 0.34), life: rnd(0.3, 0.6), alpha: 0.3, drag: 3, gravity: -0.5, soft: true });
      }
    }

    // Crossbow bolts, tip forward along z: those in the air, and the last few that stuck in something.
    makeBolt(v) {
      const THREE = this.THREE, kinds = this.boltKinds || (this.boltKinds = [[0xb98a52, 0xa8322a], [0x9aa3a6, 0xe0b52c]].map(([shaft, vane]) => [new THREE.MeshStandardMaterial({ color: shaft, roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: vane, roughness: 0.8, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: 0x8d9398, roughness: 0.35, metalness: 0.7 })]));
      const G = this.boltGeo || (this.boltGeo = [new THREE.CylinderGeometry(0.007, 0.007, 0.4, 8).rotateX(Math.PI / 2).translate(0, 0, -0.24), new THREE.PlaneGeometry(0.05, 0.09).translate(0, 0, 0).rotateX(Math.PI / 2).translate(0, 0, -0.38), new THREE.ConeGeometry(0.014, 0.06, 4).rotateX(Math.PI / 2).translate(0, 0, -0.03)]);
      const g = new THREE.Group(), k = kinds[v ? 1 : 0];
      g.add(new THREE.Mesh(G[0], k[0]), new THREE.Mesh(G[2], k[2]));
      for (const a of [0, Math.PI / 2]) { const f = new THREE.Mesh(G[1], k[1]); f.rotation.z = a; g.add(f); }
      this.scene.add(g);
      return g;
    }
    bolt(i, v) {
      const all = this.bolts || (this.bolts = [[], []]), k = v ? 1 : 0;
      return all[k][i] || (all[k][i] = this.makeBolt(k));
    }
    stickBolt(e) {
      const M = RH.M, S = this.stuck || (this.stuck = []);
      let s = S.length < 16 ? null : S.reduce((a, b) => (b.t > a.t ? b : a));
      if (s && s.v !== e.v) { this.scene.remove(s.g); s.g = this.makeBolt(e.v); s.v = e.v; }
      if (!s) S.push((s = { g: this.makeBolt(e.v), v: e.v }));
      s.t = e.keep ? 0 : 99; s.d = [e.dx, e.dz, e.dy];
      // The tip a little way in.
      s.at = [e.x * M + e.dx * 0.05, e.z * M + e.dz * 0.05, e.y * M + e.dy * 0.05];
      s.g.position.set(...s.at); s.g.lookAt(s.at[0] + e.dx, s.at[1] + e.dz, s.at[2] + e.dy); s.q = s.g.quaternion.clone();
      s.g.visible = !!e.keep;
    }
    stepBolts(flying, dt) {
      if (this.bolts) for (const l of this.bolts) l.forEach((g, i) => { if (i >= flying) g.visible = false; });
      for (const s of this.stuck || []) {
        if (!s.g.visible) continue;
        s.t += dt;
        if (s.t > 14) { s.g.visible = false; continue; }
        // It quivers when it strikes, and fades from the scene by shrinking away.
        const k = s.t < 0.5 ? Math.sin(s.t * 95) * 0.07 * (1 - s.t * 2) : 0;
        s.g.quaternion.copy(s.q); s.g.rotateX(k);
        s.g.scale.setScalar(s.t > 13.4 ? Math.max(0.01, (14 - s.t) / 0.6) : 1);
      }
    }

    burst(sys, x, y, z, n, speed, o, nx, ny, nz) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, u = rnd(-1, 1), q = Math.sqrt(1 - u * u), v = speed * rnd(0.3, 1);
        sys.add(x, y, z, Math.cos(a) * q * v + (nx || 0) * speed * 0.6, u * v + (ny || 0) * speed * 0.6, Math.sin(a) * q * v + (nz || 0) * speed * 0.6, o);
      }
    }

    // The wolf's head rushing down the howl, growing and fading.
    wolfRush(a, b) {
      if (!this.kit || !RH.loot) return;
      const list = this.rushes || (this.rushes = []);
      let r = list.find((q) => !q.s.visible);
      if (!r) {
        if (list.length >= 3) r = list[0];
        else {
          r = this.makeRush();
          list.push(r);
        }
      }
      r.a = a.clone(); r.b = b.clone(); r.t = 0; r.s.visible = true;
    }

    makeRush() {
      const s = new this.THREE.Sprite(new this.THREE.SpriteMaterial({ map: this.kit.texture(RH.loot.wolf()), transparent: true, depthWrite: false, blending: this.THREE.AdditiveBlending, color: 0x9ae8ff }));
      s.visible = false;
      this.scene.add(s);
      return { s };
    }

    stepRushes(dt) {
      for (const r of this.rushes || []) {
        if (!r.s.visible) continue;
        r.t += dt;
        const k = r.t / 0.32;
        if (k >= 1) { r.s.visible = false; continue; }
        r.s.position.lerpVectors(r.a, r.b, Math.min(1, k * 1.4));
        const sz = 0.5 + k * 1.6;
        r.s.scale.set(sz * 0.73, sz, 1);
        r.s.material.opacity = 1 - k;
      }
    }

    makeMark() {
      const THREE = this.THREE;
      const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.kit.texture(RH.loot.eyeMap()), transparent: true, depthTest: false, depthWrite: false }));
      eye.scale.set(0.34, 0.17, 1);
      eye.renderOrder = 10;
      eye.visible = false;
      // Not shown in the marked player's own view.
      eye.onBeforeRender = (r, sc, cam) => {
        const o = eye.userData.p;
        eye.material.opacity = o && Math.abs(cam.position.x - o.x * RH.M) < 0.6 && Math.abs(cam.position.z - o.y * RH.M) < 0.6 ? 0 : eye.userData.op || 1;
      };
      this.scene.add(eye);
      const thread = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), this.additive(0xffde3a, 0.5));
      thread.visible = false;
      thread.frustumCulled = false;
      this.scene.add(thread);
      return { eye, thread };
    }

    // Who is connected: an eye over their head that shows through walls, and a gold thread to
    // the shooter. Thrown players leave a blue streak.
    stepMarkers(game, dt) {
      const THREE = this.THREE, M = RH.M;
      // One eye and thread per player; a game with more players than the last grows the list.
      if (!this.marks) this.marks = [];
      while (this.marks.length < game.players.length) {
        this.marks.push(this.makeMark());
      }
      const up = this.upV || (this.upV = new THREE.Vector3(0, 1, 0)), tmp = this.tmpV || (this.tmpV = new THREE.Vector3()), tmp2 = this.tmpV2 || (this.tmpV2 = new THREE.Vector3());
      game.players.forEach((p, i) => {
        const m = this.marks[i];
        const on = p.alive && p.linkT > 0 && p.linkBy >= 0;
        m.eye.visible = on;
        m.thread.visible = on && game.players[p.linkBy] && game.players[p.linkBy].alive;
        if (on) {
          const pulse = 1 + Math.sin(this.time * 9) * 0.08;
          m.eye.position.set(p.x * M, (p.z + (p.inv ? -92 : 92)) * M + Math.sin(this.time * 3) * 0.03, p.y * M);
          m.eye.scale.set(0.34 * pulse, 0.17 * pulse, 1);
          m.eye.userData.p = p;
          m.eye.userData.op = Math.min(1, p.linkT * 2);
        }
        if (m.thread.visible) {
          const o = game.players[p.linkBy];
          tmp.set(o.x * M, (o.z + (o.inv ? -50 : 50)) * M, o.y * M);
          tmp2.set(p.x * M, (p.z + (p.inv ? -50 : 50)) * M, p.y * M);
          const len = tmp.distanceTo(tmp2);
          m.thread.position.copy(tmp).add(tmp2).multiplyScalar(0.5);
          m.thread.quaternion.setFromUnitVectors(up, tmp2.sub(tmp).normalize());
          m.thread.scale.set(0.006, len, 0.006);
          m.thread.material.opacity = 0.25 + 0.2 * Math.sin(this.time * 12 - len);
        }
        if (p.alive && p.flyT > 0) {
          for (let k = 0; k < 3; k++) this.glows.add(p.x * M + rnd(-0.2, 0.2), (p.z + (p.inv ? -40 : 40)) * M + rnd(-0.4, 0.4), p.y * M + rnd(-0.2, 0.2), 0, 0, 0, { color: k ? 0x5fd8ff : 0xffffff, size: 0.14, end: 0.02, life: 0.5 });
        }
      });
    }

    makeDisco() {
      const THREE = this.THREE;
      const g = RH.loot.build(this.kit, 'boogie');
      g.userData.big = true;
      g.visible = false;
      const spots = [];
      for (let i = 0; i < 9; i++) {
        const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ map: this.soft, color: DISCO[i % DISCO.length], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.visible = false;
        this.scene.add(m);
        spots.push({ m, a: (i / 9) * TAU, r: 0.4 + Math.random(), s: 0.5 + Math.random() * 0.5 });
      }
      return { g, spots };
    }

    // The Booget ball after it pops: it rises to head height and hangs there spinning, throwing
    // long neon beams, coloured spots that sweep the floor and walls, and light that changes on
    // the beat. Confetti on the pop. Whoever dances gets coloured sparkles and notes.
    discoBall(x, y, z, life, reach) {
      if (!this.kit || !RH.loot) return;
      const THREE = this.THREE, list = this.discos || (this.discos = []);
      let d = list.find((q) => !q.g.visible);
      if (!d) {
        if (list.length >= 3) d = list[0];
        else {
          d = this.makeDisco();
          list.push(d);
        }
      }
      d.x = x; d.z = z; d.y0 = y; d.t = 0; d.life = life; d.reach = reach; d.beat = 0; d.c = 0;
      RH.shelve(this.scene, d.g, true);
      d.g.position.set(x, y, z);
      d.g.scale.setScalar(0.1);
      // The pop: a flash of every colour and a shower of confetti.
      this.light(x, y + 0.3, z, 0xff4ae0, 220, 0.4);
      this.sprite(x, y, z, 0xffffff, 0.6, 3.2, 0.25, 1);
      for (let i = 0; i < 5; i++) this.wave(x, 0.06 + i * 0.01, z, reach * (0.5 + i * 0.14), 0.45 + i * 0.08, null, DISCO[i % DISCO.length]);
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * TAU, v = rnd(1, 4.5);
        this.sparks.add(x, y, z, Math.cos(a) * v, rnd(1, 5), Math.sin(a) * v, { color: DISCO[i % DISCO.length], life: rnd(0.6, 1.4), len: 0.03 });
      }
      this.burst(this.glows, x, y, z, 50, 4, { color: 0xffffff, size: 0.08, end: 0.01, life: 0.5, drag: 2 });
    }

    stepDiscos(game, dt) {
      const M = RH.M;
      for (const d of this.discos || []) {
        if (!d.g.visible) continue;
        d.t += dt;
        const k = d.t / d.life;
        if (k >= 1) {
          RH.shelve(this.scene, d.g, false);
          for (const s of d.spots) s.m.visible = false;
          // It bursts into a last spray of glitter.
          this.burst(this.glows, d.g.position.x, d.g.position.y, d.g.position.z, 40, 3, { color: 0xffffff, size: 0.06, end: 0.01, life: 0.6, gravity: 3 });
          continue;
        }
        // Up to head height with a little overshoot, bobbing; grows in, shrinks out.
        const rise = Math.min(1, d.t / 0.45), over = 1 + Math.sin(Math.min(1, d.t / 0.7) * Math.PI) * 0.12;
        const hy = Math.max(d.y0, 1.9) ;
        const y = d.y0 + (hy - d.y0) * (1 - Math.pow(1 - rise, 3)) * over + Math.sin(d.t * 2.4) * 0.05;
        const grow = Math.min(1, d.t / 0.3) * (k > 0.9 ? 1 - (k - 0.9) / 0.1 : 1);
        d.g.position.set(d.x, y, d.z);
        d.g.scale.setScalar(Math.max(0.01, 4.2 * grow));
        d.g.userData.tick(dt, { time: this.time });
        // The beat: twice a second the light jumps to the next colour.
        d.beat += dt;
        // Each beat borrows a light from the shared pool (no new lights, so nothing recompiles).
        if (d.beat > 0.24) { d.beat = 0; d.c = (d.c + 1) % DISCO.length; this.light(d.x, y, d.z, DISCO[d.c], 90 * grow, 0.3); }
        // Spots sweep round the floor, each its own colour, flickering.
        for (const s of d.spots) {
          s.a += dt * (0.9 + s.s);
          const r = d.reach * (0.25 + 0.7 * (0.5 + 0.5 * Math.sin(d.t * s.s * 1.7 + s.r * 3)));
          s.m.visible = true;
          s.m.position.set(d.x + Math.cos(s.a) * r, 0.03, d.z + Math.sin(s.a) * r);
          s.m.scale.setScalar(0.35 + 0.25 * s.s);
          s.m.material.color.setHex(DISCO[(d.c + Math.round(s.r * 5)) % DISCO.length]);
          s.m.material.opacity = grow * (Math.random() < 0.1 ? 0.15 : 0.7);
        }
        if (Math.random() < dt * 30) {
          const a = Math.random() * TAU, v = rnd(0.5, 2);
          this.glows.add(d.x, y, d.z, Math.cos(a) * v, rnd(-0.6, 0.6), Math.sin(a) * v, { color: DISCO[Math.floor(Math.random() * DISCO.length)], size: 0.06, end: 0.01, life: 0.8 });
        }
      }
      // Dancers sparkle in colours, with notes bobbing up over their heads.
      for (const p of game.players) {
        if (!p.alive || !(p.dance > 0)) continue;
        if (Math.random() < dt * 22) {
          const a = Math.random() * TAU;
          this.glows.add(p.x * M + Math.cos(a) * 0.35, (p.z + rnd(5, 80)) * M, p.y * M + Math.sin(a) * 0.35, 0, rnd(0.3, 0.9), 0, { color: DISCO[Math.floor(Math.random() * DISCO.length)], size: 0.07, end: 0.01, life: 0.6 });
        }
        if (Math.random() < dt * 3) this.glows.add(p.x * M + rnd(-0.2, 0.2), (p.z + 90) * M, p.y * M + rnd(-0.2, 0.2), rnd(-0.2, 0.2), 0.8, rnd(-0.2, 0.2), { color: 0xffffff, size: 0.12, end: 0.04, life: 0.9 });
      }
    }

    lootPool(type) {
      const pools = this.loot || (this.loot = { stay: [], bottle: [], boogie: [], yeet: [], bone: [], groen: [], drek: [] });
      return pools[type];
    }

    // At most a dozen of each in flight; more than that are not drawn.
    lootMesh(type) {
      if (!this.kit || !RH.loot || this.lootPool(type).length >= 12) return null;
      // One that cannot be built is not tried again: a failed build every frame would stop the drawing.
      const bad = this.badLoot || (this.badLoot = {});
      if (bad[type]) return null;
      let g;
      try { g = RH.loot.projectile(this.kit, type); } catch (err) { bad[type] = true; console.error(err); return null; }
      g.visible = false;
      return g;
    }

    consume(game) {
      const M = RH.M;
      this.game = game;
      for (const e of game.events) {
        const x = (e.x || 0) * M, z = (e.y || 0) * M;
        let y = (e.z || 0) * M;
        this.over = 0;
        if (game.plumb && e.type !== 'shot' && e.type !== 'impact' && e.type !== 'beam' && e.type !== 'howl' && e.type !== 'hit' && e.type !== 'knolready') {
          // On the underside of the slab: worked out as if it were the ground.
          const C = game.plumb.ceil, who = BODILY.has(e.type) ? game.players[e.id] : null;
          if (who ? who.inv : (e.z || 0) > C * 0.6) { this.over = C * M; y = this.over - y; }
        }
        const low = (p) => (this.over ? game.plumb.ceil - p.z : p.z || 0);
        if (e.type === 'shot') {
          const p = game.players[e.id], m = this.muzzle(p);
          // Aimed shots flash small, so the glow never covers the sights.
          const dim = 1 - 0.85 * p.ads;
          if (e.weapon === 'knol') {
            const dir = new this.THREE.Vector3(Math.cos(e.a) * Math.cos(e.q), Math.sin(e.q), Math.sin(e.a) * Math.cos(e.q));
            this.light(m.x, m.y, m.z, 0xff2810, 90, 0.35);
            this.sprite(m.x, m.y, m.z, 0xff4020, 0.8, 2.2, 0.22, 1, true, p);
            this.wave(m.x + dir.x * 0.4, m.y + dir.y * 0.4, m.z + dir.z * 0.4, 0.9, 0.3, dir);
            this.burst(this.glows, m.x, m.y, m.z, 34, 6, { color: 0xff3a1a, size: 0.09, end: 0.01, life: 0.4, drag: 3 }, dir.x, dir.y, dir.z);
            for (let i = 0; i < 10 * dim; i++) this.smoke.add(m.x, m.y, m.z, dir.x * rnd(0.5, 3) + rnd(-0.6, 0.6), rnd(-0.2, 0.9), dir.z * rnd(0.5, 3) + rnd(-0.6, 0.6), { color: 0x6a5a56, size: 0.25, end: 1.1, life: rnd(0.9, 1.4), alpha: 0.4, drag: 2.5, gravity: -0.2, soft: true });
            continue;
          }
          if (e.weapon === 'bottle' || e.weapon === 'meeuw') continue;
          // Die Groene spits: drops and a green blink (src/groeneview.js).
          if (e.weapon === 'groen') { RH.groene.shotFx(this, m, { x: Math.cos(e.a) * Math.cos(e.q), y: Math.sin(e.q), z: Math.sin(e.a) * Math.cos(e.q) }, p, dim); continue; }
          if (e.weapon === 'drek') { RH.drekview.shotFx(this, m, { x: Math.cos(e.a) * Math.cos(e.q), y: Math.sin(e.q), z: Math.sin(e.a) * Math.cos(e.q) }, p, dim); continue; }
          if (e.weapon === 'bone') {
            // A green breath out of the bored-out knee, and a few loose teeth of light.
            const dir = { x: Math.cos(e.a) * Math.cos(e.q), y: Math.sin(e.q), z: Math.sin(e.a) * Math.cos(e.q) };
            this.light(m.x, m.y, m.z, 0x50ff60, 34, 0.22);
            this.sprite(m.x, m.y, m.z, 0x7aff6a, 0.45, 1.0, 0.16, 1, false, p);
            for (let i = 0; i < 10; i++) this.glows.add(m.x, m.y, m.z, dir.x * rnd(1, 4) + rnd(-0.8, 0.8), dir.y * rnd(1, 4) + rnd(-0.3, 0.9), dir.z * rnd(1, 4) + rnd(-0.8, 0.8), { color: i % 3 ? 0x58ff60 : 0xe8ffd8, size: rnd(0.03, 0.06) * dim, end: 0.005, life: rnd(0.2, 0.45), drag: 3 });
            for (let i = 0; i < 2; i++) this.smoke.add(m.x, m.y, m.z, dir.x * rnd(0.3, 0.9), rnd(0.1, 0.4), dir.z * rnd(0.3, 0.9), { color: 0x3a8a40, size: 0.08, end: 0.5, life: rnd(0.7, 1.1), alpha: 0.25, drag: 2.5, gravity: -0.3, soft: true });
            // Chips of bone spin out of the muzzle round the line of the shot.
            this.boneChips(m.x + dir.x * 0.2, m.y + dir.y * 0.2, m.z + dir.z * 0.2, dir.x, dir.y, dir.z, 3, 5, 16);
            continue;
          }
          if (e.weapon === 'yeet') { this.light(m.x, m.y, m.z, 0x40b8ff, 40, 0.3); this.sprite(m.x, m.y, m.z, 0x60c8ff, 0.5, 1.2, 0.18, 1, false, p); continue; }
          if (e.weapon === 'ray') { this.light(m.x, m.y, m.z, 0xc0ff50, 30, 0.25); this.sprite(m.x, m.y, m.z, 0xd0ff70, 0.6, 1.1, 0.16, 1, false, p); continue; }
          if (e.weapon === 'crossbow') continue; // a string and a stick: nothing to see
          const big = e.weapon === 'shotgun' || e.weapon === 'launcher' || e.weapon === 'quad', rifle = e.weapon === 'rifle' || e.weapon === 'revolver';
          const dir = { x: Math.cos(e.a) * Math.cos(e.q), y: Math.sin(e.q), z: Math.sin(e.a) * Math.cos(e.q) };
          // A hard, short light pulse that lights the walls around the shooter.
          this.light(m.x + dir.x * 0.2, m.y + 0.05, m.z + dir.z * 0.2, 0xffb058, big ? 40 : rifle ? 34 : 20, big || rifle ? 0.11 : 0.07, true);
          this.sprite(m.x, m.y, m.z, 0xffc068, big ? 0.6 : rifle ? 0.5 : 0.34, big ? 0.9 : rifle ? 0.75 : 0.48, big ? 0.07 : 0.05, 1, true, p);
          // A forward tongue of fire and a few hot flecks thrown out of the bore.
          this.sprite(m.x + dir.x * 0.18, m.y + dir.y * 0.18, m.z + dir.z * 0.18, 0xffa040, big ? 0.34 : 0.2, big ? 0.5 : 0.28, 0.04, 0.8, false, p);
          const flecks = big ? 9 : rifle ? 6 : 3;
          for (let i = 0; i < flecks; i++) {
            const v = rnd(5, 11);
            this.glows.add(m.x, m.y, m.z, dir.x * v + rnd(-1, 1), dir.y * v + rnd(-0.6, 1), dir.z * v + rnd(-1, 1), { color: 0xffb860, size: rnd(0.015, 0.03) * (0.4 + dim * 0.6), end: 0.004, life: rnd(0.05, 0.12), drag: 4 });
          }
          const fx = dir.x, fz = dir.z;
          // A wisp that hangs a moment, rises and drifts off; long strings of fire leave more.
          const wisps = big ? 3 : e.weapon === 'mini' ? (p.shots % 3 ? 0 : 1) : p.shots > 6 ? 2 : 1;
          if (p.ads < 0.5 || big) for (let i = 0; i < wisps; i++) this.smoke.add(m.x, m.y, m.z, fx * rnd(0.4, 1.2), rnd(0.1, 0.35), fz * rnd(0.4, 1.2), { color: 0x8a867e, size: 0.08, end: big ? 0.8 : 0.42, life: rnd(0.8, 1.4), alpha: 0.26, drag: 2.5, gravity: -0.25, soft: true });
          if ((e.weapon === 'revolver' || (e.weapon === 'mini' && p.shots % 8 === 1)) && p.weapon && p.weapon.v) this.steam(m, dir, p);
          if (e.weapon === 'quad') {
            // A tongue out of each tube and a ring of smoke pushed ahead of the four.
            const rx = -Math.sin(e.a), rz = Math.cos(e.a);
            for (let n = 0; n < 4; n++) {
              const s = (n & 1 ? 0.045 : -0.045), u = (n & 2 ? 0.045 : -0.045);
              this.sprite(m.x + rx * s + dir.x * 0.08, m.y + u, m.z + rz * s + dir.z * 0.08, 0xffd080, 0.16, 0.34, 0.07, 1, false, p);
              for (let i = 0; i < 3; i++) this.smoke.add(m.x + rx * s, m.y + u, m.z + rz * s, fx * rnd(1.5, 3.4) + rx * s * 14, u * 12 + rnd(-0.1, 0.3), fz * rnd(1.5, 3.4) + rz * s * 14, { color: 0xa09a90, size: 0.06, end: 0.5, life: rnd(0.5, 1), alpha: 0.3, drag: 4, soft: true });
            }
          }
          if (e.weapon !== 'launcher' && e.weapon !== 'quad' && e.weapon !== 'stay' && e.weapon !== 'revolver') this.eject(p, m, e.weapon, game);
          if (e.weapon === 'rifle') {
            // The round leaves a faint line through the air.
            const range = 3200, c = Math.cos(e.q), ex = e.x + Math.cos(e.a) * c * range, ey = e.y + Math.sin(e.a) * c * range, ez = e.z + Math.sin(e.q) * range;
            const hit = game.raycast3(e.x, e.y, e.z, ex, ey, ez);
            const t = hit ? hit.t : 1;
            this.trails.push({ a: m.clone(), b: new this.THREE.Vector3((e.x + (ex - e.x) * t) * M, (e.z + (ez - e.z) * t) * M, (e.y + (ey - e.y) * t) * M), t: 0, life: 0.45 });
          }
        } else if (e.type === 'beam') {
          const a = this.muzzle(game.players[e.id]);
          const b = new this.THREE.Vector3(e.x2 * M, e.z2 * M, e.y2 * M);
          this.beam(a, b);
        } else if (e.type === 'splish') {
          // A shot through the water's surface: a thin spout, a crown of drops, a breath of mist.
          for (let i = 0; i < 5; i++) this.smoke.add(x + rnd(-0.02, 0.02), y + 0.02, z + rnd(-0.02, 0.02), rnd(-0.2, 0.2), rnd(1.6, 3.2), rnd(-0.2, 0.2), { color: 0xa9bfc0, size: rnd(0.025, 0.05), end: 0.015, life: rnd(0.3, 0.55), gravity: 9.8, alpha: 0.7 });
          for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, v = rnd(0.5, 1.2); this.smoke.add(x, y + 0.02, z, Math.cos(a) * v, rnd(0.8, 1.6), Math.sin(a) * v, { color: 0xc4d2d0, size: 0.022, end: 0.012, life: rnd(0.2, 0.4), gravity: 9.8, alpha: 0.65 }); }
          this.smoke.add(x, y + 0.04, z, 0, 0.25, 0, { color: 0x93a8aa, size: 0.07, end: 0.3, life: 0.4, alpha: 0.28, drag: 3, soft: true });
        } else if (e.type === 'boltstick') { this.over = 0; this.stickBolt(e);
        } else if (e.type === 'impact') {
          this.impact(game, e, x, y, z);
        } else if (e.type === 'explosion') { if (e.small) this.pop(x, y, z, e.radius * M); else this.explosion(x, y, z, e.radius * M, e.power); }
        else if (e.type === 'flashbang') {
          // A white burst and glass: no fire.
          this.light(x, y + 0.3, z, 0xffffff, 320, 0.5);
          this.sprite(x, y, z, 0xffffff, 1.2, 7, 0.35, 1);
          this.sprite(x, y, z, 0xfff4d0, 2.5, 5, 0.6, 0.6);
          this.burst(this.glows, x, y, z, 60, 7, { color: 0xffffff, size: 0.09, end: 0.01, life: 0.6, drag: 2 });
          this.wave(x, y, z, 3.5, 0.3, null, 0xffffff);
          // The glare that hangs there a moment.
          for (let i = 0; i < 18; i++) this.glows.add(x + rnd(-1.2, 1.2), y + rnd(-0.3, 1.2), z + rnd(-1.2, 1.2), rnd(-0.2, 0.2), rnd(0, 0.3), rnd(-0.2, 0.2), { color: 0xfffbe8, size: 0.35, end: 0.1, life: rnd(1.6, 2.6), alpha: 0.5 });
          for (let i = 0; i < 22; i++) {
            const a = Math.random() * TAU, v = rnd(1.5, 4.5);
            this.sparks.add(x, y, z, Math.cos(a) * v, rnd(0.5, 3.5), Math.sin(a) * v, { color: 0x7ad08a, life: rnd(0.3, 0.8), len: 0.025 });
          }
          for (let i = 0; i < 14; i++) this.smoke.add(x + rnd(-0.4, 0.4), y + rnd(-0.1, 0.4), z + rnd(-0.4, 0.4), rnd(-1.2, 1.2), rnd(0.2, 1), rnd(-1.2, 1.2), { color: 0xe8e6e0, size: 0.6, end: 2.6, life: rnd(1.5, 2.6), alpha: 0.55, drag: 1.6, gravity: -0.2, soft: true });
        } else if (e.type === 'slate') {
          // A roof slate shatters: shards, a puff of dust and a crack left on the floor.
          this.burst(this.smoke, x, 0.15, z, 10, 2.2, { color: 0x7a7266, size: 0.3, end: 1.1, life: 1.2, alpha: 0.45, drag: 2.2, gravity: -0.3, soft: true });
          for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, v = rnd(1.5, 4); this.debris.add(x, 0.12, z, Math.cos(a) * v, rnd(1, 3.5), Math.sin(a) * v, { life: 2.2, floor: 0, r: 0.035, spin: 18, scale: 1.2 }); }
          this.wave(x, 0.06, z, 1.9, 0.35, null, 0xb0a090);
          this.decal(x, 0.012, z, 0, 1, 0, 0.9, true, 0x14110e, 0.55);
          this.quakes.push({ x, z, k: 0.35 });
        } else if (e.type === 'cartcrash') {
          // The handcar piles into a bumper or a wall: sparks, splinters, a shock.
          this.light(x, 0.8, z, 0xffb060, 120, 0.3);
          for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, v = rnd(2, 7); this.sparks.add(x, 0.4, z, Math.cos(a) * v - (e.ux || 0) * 2, rnd(1, 5), Math.sin(a) * v - (e.uy || 0) * 2, { color: 0xffc070, life: rnd(0.3, 0.9), len: 0.05 }); }
          for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, v = rnd(1.5, 5); this.debris.add(x, 0.4, z, Math.cos(a) * v, rnd(1.5, 4.5), Math.sin(a) * v, { life: 3, floor: 0, r: 0.05, spin: 14, scale: 1.6 }); }
          this.burst(this.smoke, x, 0.4, z, 12, 2.6, { color: 0x6a6056, size: 0.4, end: 1.6, life: 1.4, alpha: 0.45, drag: 2, gravity: -0.3, soft: true });
          this.wave(x, 0.1, z, 2.6, 0.4, null, 0xffb060);
          this.quakes.push({ x, z, k: 0.6 });
        } else if (e.type === 'carthit' || e.type === 'hookhit') {
          this.burst(this.sparks, x, y, z, 24, 5, { color: 0xffd080, life: 0.5, len: 0.04 });
          this.sprite(x, y, z, 0xffe0a0, 0.4, 1.4, 0.2, 0.9);
          this.quakes.push({ x, z, k: 0.45 });
        } else if (e.type === 'thud' || e.type === 'bonk') {
          // A crate lands (or a barrel butts someone): a ring of dust.
          for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; this.smoke.add(x + Math.cos(a) * 0.5, 0.08, z + Math.sin(a) * 0.5, Math.cos(a) * 1.6, 0.15, Math.sin(a) * 1.6, { color: 0x7a6e5e, size: 0.2, end: 0.7, life: 0.7, alpha: 0.4, drag: 3, soft: true }); }
          if (e.type === 'thud') this.quakes.push({ x, z, k: 0.25 });
        } else if (e.type === 'vent') {
          this.wave(x, 0.1, z, (e.r || 90) * M * 1.1, 0.4, null, 0xffffff);
          this.light(x, 1.2, z, 0xfff4e8, 40, 0.5);
        } else if (e.type === 'cartwarn') {
          this.light(x, 0.8, z, 0xfff0b0, 50, 1.2);
        } else if (e.type === 'stir' || e.type === 'tremor') {
          // A heavy groan through the building: the floor jumps a little everywhere.
          for (const p of game.players) if (p.alive) this.quakes.push({ x: p.x * M, z: p.y * M, k: e.type === 'stir' ? 0.6 : 0.25 + 0.3 * (e.k || 0) });
        } else if (e.type === 'boogie') {
          this.discoBall(x, y, z, e.t || 3.8, (e.r || 175) * M);
        } else if (e.type === 'dance') {
          // A ring of neon pops round whoever is caught.
          const p = game.players[e.id];
          if (p) for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; this.glows.add(p.x * M + Math.cos(a) * 0.3, (low(p) + 10) * M, p.y * M + Math.sin(a) * 0.3, Math.cos(a) * 1.6, rnd(0.6, 2), Math.sin(a) * 1.6, { color: DISCO[i % DISCO.length], size: 0.1, end: 0.01, life: 0.7, drag: 1.5 }); }
        } else if (e.type === 'bone') {
          // Stripped to the bone: a shell of green light bursts off the body.
          const p = game.players[e.id];
          if (p) {
            const cx = p.x * M, cz = p.y * M, base = low(p) * M;
            for (let i = 0; i < 46; i++) {
              const a = Math.random() * TAU, h = Math.random() * 1.75;
              this.glows.add(cx + Math.cos(a) * 0.25, base + h, cz + Math.sin(a) * 0.25, Math.cos(a) * rnd(1, 3), rnd(0.2, 1.6), Math.sin(a) * rnd(1, 3), { color: i % 4 ? 0x4cff5a : 0xffffff, size: rnd(0.05, 0.11), end: 0.01, life: rnd(0.35, 0.7), drag: 2 });
            }
            this.wave(cx, base + 0.9, cz, 1.6, 0.25, null, 0x6aff6a);
            this.boneChips(cx, base + 1.1, cz, e.dx || 0, 0.6, e.dy || 0, 14, 2.5, 10);
          }
        } else if (e.type === 'stun') {
          // A ring of gold stars round the head.
          this.burst(this.glows, x, y, z, 26, 2.6, { color: 0xffde3a, size: 0.08, end: 0.01, life: 0.55, drag: 2 });
          const p = game.players[e.id];
          if (p) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; this.glows.add(p.x * M + Math.cos(a) * 0.25, (low(p) + 76) * M, p.y * M + Math.sin(a) * 0.25, -Math.sin(a) * 1.2, 0.1, Math.cos(a) * 1.2, { color: 0xfff2a0, size: 0.07, end: 0.02, life: 0.7 }); }
        } else if (e.type === 'link') {
          this.burst(this.glows, x, y, z, 10 + 6 * (e.n || 1), 1.8, { color: 0xffde3a, size: 0.05, end: 0.01, life: 0.35, drag: 2 });
          this.burst(this.smoke, x, y, z, 5, 1.4, { color: 0xb02820, size: 0.05, end: 0.02, life: 0.35, gravity: 6, alpha: 0.8 });
        } else if (e.type === 'clink') {
          this.burst(this.glows, x, y, z, 8, 2, { color: 0xd8ffe0, size: 0.03, end: 0.005, life: 0.2, drag: 3 });
        } else if (e.type === 'howl') {
          // The howl: a blue bolt with rings rolling down it and the wolf's head rushing out.
          const a = this.muzzle(game.players[e.id]);
          const b = new this.THREE.Vector3(e.x2 * M, e.z2 * M, e.y2 * M);
          const dir = this.beam(a, b, [0xf0fbff, 0x5fd8ff, 0x1a5aff, 0x8ae8ff, 0xc8f2ff, 0x5fd8ff, 0x40b8ff]);
          if (dir) {
            const len = a.distanceTo(b);
            for (let i = 0; i < 4; i++) {
              const d = Math.min(len, 0.6 + i * len / 4);
              this.wave(a.x + dir.x * d, a.y + dir.y * d, a.z + dir.z * d, 0.6 + i * 0.35, 0.35 + i * 0.08, dir, 0x5fd8ff);
            }
            this.wolfRush(a, b);
          }
          this.light(a.x, a.y, a.z, 0x40b8ff, 90, 0.35);
          if (e.hit) this.sprite(b.x, b.y, b.z, 0xffffff, 0.8, 2.6, 0.3);
        } else if (e.type === 'yeetland') {
          this.wave(x, y + 0.08, z, 3.2, 0.5, null, 0x5fd8ff);
          this.wave(x, y + 0.12, z, 1.8, 0.35, null, 0xffffff);
          for (let i = 0; i < 20; i++) this.smoke.add(x + rnd(-0.3, 0.3), y + 0.1, z + rnd(-0.3, 0.3), rnd(-3, 3), rnd(0.2, 1), rnd(-3, 3), { color: 0x6c645a, size: 0.3, end: 1.2, life: 1, alpha: 0.4, drag: 2, soft: true });
          this.burst(this.glows, x, y + 0.3, z, 30, 4, { color: 0x8ae8ff, size: 0.08, end: 0.01, life: 0.6, gravity: 6, floor: true });
          this.quakes.push({ x, z, k: 0.8 });
        } else if (e.type === 'yeet') {
          // A blue column where they stood, and another where they land.
          for (const [px, pz] of [[x, z], [(e.x2 || 0) * M, (e.y2 || 0) * M]]) {
            this.light(px, 1, pz, 0x40b8ff, 140, 0.5);
            for (let i = 0; i < 50; i++) {
              const a = (i / 50) * TAU * 3;
              this.glows.add(px + Math.cos(a) * 0.45, (i / 50) * 2.4, pz + Math.sin(a) * 0.45, Math.cos(a) * 0.6, 1.4, Math.sin(a) * 0.6, { color: i % 2 ? 0x5fd8ff : 0xffffff, size: 0.12, end: 0.02, life: 0.8 });
            }
          }
        }
        else if (e.type === 'knolready') {
          const m = this.muzzle(game.players[e.id]);
          this.burst(this.glows, m.x, m.y, m.z, 16, 1.4, { color: 0xff6040, size: 0.05, life: 0.4, drag: 2 });
        }
        else if (e.type === 'hit') {
          // A quick puff out of the far side and a bright pop of the team colour; heads pop harder.
          const team = Number.parseInt(RH.TEAM[e.id].main.slice(1), 16), head = e.head ? 1.6 : 1;
          this.burst(this.smoke, x, y, z, Math.round(5 * head), 2, { color: 0x5a0c0a, size: 0.07, end: 0.03, life: 0.35, gravity: 8, alpha: 0.8 }, e.dx, 0, e.dy);
          this.smoke.add(x, y, z, (e.dx || 0) * 0.6, 0.1, (e.dy || 0) * 0.6, { color: 0x4a1410, size: 0.12, end: 0.4 * head, life: 0.45, alpha: 0.35, drag: 4, soft: true });
          this.glows.add(x, y, z, 0, 0, 0, { color: 0xfff4e0, size: 0.16 * head, end: 0.02, life: 0.07 });
          this.burst(this.glows, x, y, z, Math.round(4 * head), 2.4, { color: team, size: 0.05, end: 0.01, life: 0.25, drag: 2 });
          // A few short white-hot streaks thrown back towards the shooter: a crisp tick of contact.
          if (e.weapon !== 'bottle' && e.weapon !== 'boogie') {
            const dl = Math.hypot(e.dx || 0, e.dy || 0) || 1, bx = -(e.dx || 0) / dl, bz = -(e.dy || 0) / dl;
            for (let i = 0, n = Math.round(4 * head); i < n; i++) {
              const a = Math.random() * TAU, v = rnd(2.2, 4.8);
              this.sparks.add(x, y, z, (bx * 0.7 + Math.cos(a) * 0.6) * v, rnd(0.1, 0.9) * v, (bz * 0.7 + Math.sin(a) * 0.6) * v, { color: 0xffe0b0, life: rnd(0.06, 0.15), len: 0.012, gravity: 4 });
            }
          }
        } else if (e.type === 'death') {
          this.burst(this.smoke, x, y + 1, z, 26, 3.2, { color: 0x5c0a0a, size: 0.13, end: 0.06, life: 0.8, gravity: 9, floor: true }, e.dx, 0, e.dy);
          this.burst(this.glows, x, y + 1.1, z, 22, 4, { color: Number.parseInt(RH.TEAM[e.id].main.slice(1), 16), size: 0.09, life: 0.55, gravity: 5, floor: true });
        } else if (e.type === 'spawn') {
          const color = Number.parseInt(RH.TEAM[e.id].main.slice(1), 16);
          for (let i = 0; i < 40; i++) {
            const a = (i / 40) * TAU * 3;
            this.glows.add(x + Math.cos(a) * 0.5, y + (i / 40) * 1.9, z + Math.sin(a) * 0.5, -Math.cos(a) * 0.35, 0.7, -Math.sin(a) * 0.35, { color, size: 0.12, end: 0.02, life: 0.7 });
          }
        } else if (e.type === 'break') {
          this.burst(this.smoke, x, 0.8, z, 30, 4, { color: 0x8a6238, size: 0.13, end: 0.09, life: 0.9, gravity: 11, floor: true });
          this.burst(this.smoke, x, 0.7, z, 8, 1.2, { color: 0x8c8274, size: 0.5, end: 1.6, life: 1.2, alpha: 0.4, drag: 2, soft: true });
        } else if (e.type === 'flip') {
          // Let go by one plate: a few streaks past them, the way they are about to fall.
          const c = e.up ? 0xc8386c : 0x5cd0dc, k = e.up ? 1 : -1;
          this.over = 0;
          for (let i = 0; i < 14; i++) this.glows.add(x + rnd(-0.5, 0.5), (e.z || 0) * M + rnd(-0.9, 0.9), z + rnd(-0.5, 0.5), 0, k * rnd(2, 5), 0, { color: c, size: 0.045, end: 0.005, life: rnd(0.25, 0.5) });
        } else if (e.type === 'gravslam') {
          // Everything lands at once: dust jumps off both floors, everywhere.
          for (const p of game.players) if (p.alive) this.quakes.push({ x: p.x * M, z: p.y * M, k: 1 });
          for (let i = 0; i < 90; i++) { const a = Math.random() * TAU, r = 3 + Math.random() * 20; this.smoke.add(Math.cos(a) * r, 0.06, Math.sin(a) * r * 0.8, Math.cos(a) * 1.4, rnd(0.3, 1.1), Math.sin(a) * 1.4, { color: 0x5a5662, size: 0.22, end: rnd(0.8, 1.5), life: rnd(0.8, 1.5), alpha: 0.3, drag: 2.4, soft: true }); }
          this.wave(0, 0.08, 0, 24, 0.75, null, 0x5cd0dc);
        } else if (e.type === 'gravturn' || e.type === 'gravstage' || e.type === 'gravlean') {
          for (const p of game.players) if (p.alive) this.quakes.push({ x: p.x * M, z: p.y * M, k: e.type === 'gravturn' ? 0.7 : 0.4 });
        } else if (e.type === 'looseland') {
          // A wall comes down on its end: grit out from under it all round.
          for (let i = 0; i < 34; i++) { const a = Math.random() * TAU, v = rnd(1.2, 3.6); this.smoke.add(x + Math.cos(a) * 0.7, 0.06, z + Math.sin(a) * 0.7, Math.cos(a) * v, rnd(0.1, 0.7), Math.sin(a) * v, { color: 0x77717e, size: 0.2, end: rnd(0.7, 1.4), life: rnd(0.8, 1.6), alpha: 0.4, drag: 2.4, soft: true }); }
          for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, v = rnd(1.5, 4); this.debris.add(x + Math.cos(a) * 0.6, 0.1, z + Math.sin(a) * 0.6, Math.cos(a) * v, rnd(1, 3), Math.sin(a) * v, { life: 2.4, floor: 0, r: 0.03, spin: 16, scale: rnd(0.3, 0.7) }); }
          this.quakes.push({ x, z, k: 0.8 });
        } else if (e.type === 'pickup' || e.type === 'restock') {
// In the colour of its rarity, and the rarer the more of it.
          const T = RH.rarityOf(e.item), c = Number.parseInt(T.main.slice(1), 16), k = T.rank, py = y - 0.5;
          this.burst(this.glows, x, py + 0.2, z, 10 + k * 5, 1.3 + k * 0.2, { color: c, size: 0.055 + k * 0.006, life: 0.4 + k * 0.06, drag: 3 });
          if (k >= 3) this.wave(x, py + 0.05, z, 0.8 + k * 0.28, 0.35 + k * 0.05, null, c);
          if (k >= 4) this.light(x, py + 0.6, z, c, 16 + k * 8, 0.45);
          if (k >= 5) for (let i = 0; i < 26; i++) {
            const a = (i / 26) * TAU * 2;
            this.glows.add(x + Math.cos(a) * 0.5, py + (i / 26) * 1.5, z + Math.sin(a) * 0.5, -Math.sin(a) * 0.8, 1.1, Math.cos(a) * 0.8, { color: i % 3 ? c : 0xffffff, size: 0.07, end: 0.01, life: 0.7 });
          }
        } else if (e.type === 'jump' && e.boost) {
          // Spring Boots: a violet shock ring kicked out under the feet, sparks flung down and out, a puff of air.
          this.wave(x, y + 0.02, z, 1.6, 0.4, null, 0xb48cff);
          this.wave(x, y + 0.04, z, 0.9, 0.28, null, 0xffffff);
          this.light(x, y + 0.2, z, 0xa070ff, 50, 0.3);
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * TAU, v = rnd(2.2, 3.4);
            this.glows.add(x + Math.cos(a) * 0.2, y + 0.05, z + Math.sin(a) * 0.2, Math.cos(a) * v, rnd(-1.6, -0.4), Math.sin(a) * v, { color: i % 3 ? 0xb48cff : 0xffffff, size: 0.07, end: 0.01, life: 0.45, drag: 3 });
          }
          for (let i = 0; i < 8; i++) this.smoke.add(x + rnd(-0.2, 0.2), y + 0.05, z + rnd(-0.2, 0.2), rnd(-0.9, 0.9), rnd(-0.6, -0.1), rnd(-0.9, 0.9), { color: 0xd8d0f0, size: 0.18, end: 0.7, life: 0.55, alpha: 0.25, drag: 2.5, soft: true });
        } else if (e.type === 'soft' || (e.type === 'dash' && game.arena.theme === 'nimbus')) {
          // Cloud pushed out from under the feet: a low ring of it, that hangs.
          const k = e.type === 'dash' ? 0.7 : Math.min(1, (e.v || 200) / 420), n = Math.round(6 + 12 * k);
          for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(-0.2, 0.2), s = rnd(1, 2.4) * (0.4 + k); this.smoke.add(x + Math.cos(a) * 0.25, y + 0.1, z + Math.sin(a) * 0.25, Math.cos(a) * s - (e.dx || 0), rnd(0.2, 0.7) * k, Math.sin(a) * s - (e.dy || 0), { color: i % 3 ? 0xf6f0ea : 0xdfe4f6, size: 0.16, end: 0.45 + 0.5 * k, life: rnd(0.6, 1.2), alpha: 0.5, drag: 2.6, soft: true }); }
        } else if (e.type === 'spring') {
          for (let i = 0; i < 22; i++) { const a = rnd(0, TAU), r = rnd(0.2, 1); this.smoke.add(x + Math.cos(a) * r, y + rnd(0, 0.5), z + Math.sin(a) * r, Math.cos(a) * 0.5, rnd(2.5, 8), Math.sin(a) * 0.5, { color: i % 3 ? 0xf6f0ea : 0xffe6b4, size: 0.2, end: 0.9, life: rnd(0.7, 1.5), alpha: 0.55, drag: 1.8, soft: true }); }
        } else if ((e.type === 'dash' || e.type === 'land') && !(game.waterLevel && game.waterLevel() > (e.z || 0) + 3)) { // no dust off a flooded floor
          for (let i = 0; i < 9; i++) this.smoke.add(x + rnd(-0.3, 0.3), y + 0.08, z + rnd(-0.3, 0.3), rnd(-0.8, 0.8) - (e.dx || 0), rnd(0.1, 0.4), rnd(-0.8, 0.8) - (e.dy || 0), { color: game.plumb ? 0x55515c : 0x6c645a, size: 0.2, end: 0.8, life: 0.7, alpha: 0.3, drag: 2, soft: true });
        }
      }
      this.over = 0;
    }

    // A bullet striking the world, dressed by what it hit.
    impact(game, e, x, y, z) {
      const nx = e.up ? 0 : e.nx, ny = e.up ? 1 : game.plumb && !e.nx && !e.ny ? -1 : 0, nz = e.up ? 0 : e.ny;
      const kind = e.kind === 'floor' ? floorKind(game.arena, e.x, e.y) : e.kind;
      const surf = SURFACE[kind] || SURFACE.brick, cls = surf[2];
      const ox = x + nx * 0.04, oy = y + ny * 0.04, oz = z + nz * 0.04;
      if (cls === 'metal') {
        // A white-hot pin of light and a spray of sparks that skip off the face.
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * TAU, u = rnd(-0.5, 1), v = rnd(2.5, 7);
          this.sparks.add(ox, oy, oz, (nx + Math.cos(a) * 0.9) * v, (ny + u * 0.8) * v, (nz + Math.sin(a) * 0.9) * v, { color: 0xffa040, life: rnd(0.12, 0.4), len: 0.018 });
        }
        this.glows.add(ox, oy, oz, 0, 0, 0, { color: 0xfff0c8, size: 0.16, end: 0.02, life: 0.05 });
        this.glows.add(ox, oy, oz, 0, 0, 0, { color: 0xff9030, size: 0.3, end: 0.05, life: 0.09, alpha: 0.5 });
        this.smoke.add(ox, oy, oz, nx * 0.4, 0.15, nz * 0.4, { color: surf[0], size: 0.06, end: 0.28, life: rnd(0.4, 0.7), alpha: 0.28, drag: 3.5, soft: true });
      } else if (cls === 'wood') {
        // Splinters flung out, and a little dry dust.
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * TAU, v = rnd(1.5, 3.8);
          this.smoke.add(ox, oy, oz, nx * v + Math.cos(a) * 1.2, ny * v + rnd(0.4, 1.8), nz * v + Math.sin(a) * 1.2, { color: i % 2 ? surf[1] : 0xc8a878, size: rnd(0.018, 0.034), end: 0.012, life: rnd(0.5, 0.9), gravity: 9.8, floor: true });
        }
        for (let i = 0; i < 2; i++) this.smoke.add(ox, oy, oz, nx * rnd(0.3, 0.8) + rnd(-0.2, 0.2), ny * 0.4 + rnd(0.05, 0.25), nz * rnd(0.3, 0.8) + rnd(-0.2, 0.2), { color: surf[0], size: 0.07, end: 0.4, life: rnd(0.5, 0.8), alpha: 0.45, drag: 3.5, soft: true });
      } else if (cls === 'sand') {
        // A tall spray of grains that falls back, and a soft cloud that hangs.
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * TAU, s = rnd(0.2, 1.1);
          this.smoke.add(ox, oy, oz, nx * 1.5 + Math.cos(a) * s, ny * rnd(1.8, 3.6) + rnd(0.6, 1.6), nz * 1.5 + Math.sin(a) * s, { color: i % 3 ? surf[1] : surf[0], size: rnd(0.02, 0.04), end: 0.015, life: rnd(0.5, 0.9), gravity: 9.8, floor: true, alpha: 0.9 });
        }
        for (let i = 0; i < 3; i++) this.smoke.add(ox + rnd(-0.05, 0.05), oy, oz + rnd(-0.05, 0.05), nx * 0.5 + rnd(-0.3, 0.3), ny * 0.6 + rnd(0.2, 0.6), nz * 0.5 + rnd(-0.3, 0.3), { color: surf[0], size: 0.1, end: rnd(0.6, 0.9), life: rnd(0.9, 1.5), alpha: 0.45, drag: 2.8, gravity: 0.15, soft: true });
      } else if (cls === 'cloud') {
        // A puff thrown back out, that spreads and is gone.
        for (let i = 0; i < 5; i++) this.smoke.add(ox, oy, oz, nx * rnd(0.5, 1.8) + rnd(-0.4, 0.4), ny * rnd(0.5, 1.5) + rnd(-0.2, 0.5), nz * rnd(0.5, 1.8) + rnd(-0.4, 0.4), { color: surf[i % 2], size: 0.07, end: rnd(0.35, 0.6), life: rnd(0.5, 1), alpha: 0.6, drag: 3.4, soft: true });
      } else {
        // Stone and dirt: grit, a heavier dust plume, and now and then a dull spark off stone.
        if (cls === 'stone' && Math.random() < 0.35) for (let i = 0; i < 3; i++) this.sparks.add(ox, oy, oz, (nx + rnd(-0.8, 0.8)) * 3, (ny + rnd(0, 0.8)) * 3, (nz + rnd(-0.8, 0.8)) * 3, { color: 0xff9a50, life: rnd(0.08, 0.2), len: 0.012 });
        for (let i = 0; i < 2; i++) this.smoke.add(ox, oy, oz, nx * rnd(0.3, 0.9) + rnd(-0.2, 0.2), ny * 0.5 + rnd(0.05, 0.35), nz * rnd(0.3, 0.9) + rnd(-0.2, 0.2), { color: surf[0], size: 0.08, end: 0.6, life: rnd(0.6, 1), alpha: 0.55, drag: 3.2, soft: true });
        this.burst(this.smoke, ox, oy, oz, 6, 2.4, { color: surf[1], size: 0.026, end: 0.015, life: 0.6, gravity: 9.8, floor: true }, nx, ny, nz);
      }
      // Marks: not on props that break, posts or the turning deck.
      if (!e.deck && e.kind !== 'crate' && e.kind !== 'barrel' && e.kind !== 'post') {
        const h = HOLE[cls];
        // Wood and stone get a pale ring of torn surface under the hole.
        if (cls === 'wood' || cls === 'stone') this.decal(x, y, z, nx, ny, nz, h[2] * 2.1, false, surf[1], 0.22, true);
        this.decal(x + nx * 0.003, y + ny * 0.003, z + nz * 0.003, nx, ny, nz, h[2] * rnd(0.85, 1.2), false, h[0], h[1], cls === 'sand' || cls === 'ground' || cls === 'cloud');
      }
    }

    // One of the quad launcher's bombs: a hard flash, a ball of fire and a puff. Four of them go off at once, so each is a
    // quarter of the work of a rocket.
    pop(x, y, z, r) {
      this.light(x, y + 0.3, z, 0xffa040, 80, 0.26);
      this.sprite(x, y, z, 0xfff0c8, r * 0.35, r * 1.25, 0.12);
      this.sprite(x, y, z, 0xff7a24, r * 0.5, r * 1.05, 0.28, 0.8);
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * TAU, u = rnd(-0.1, 1), q = Math.sqrt(1 - u * u), v = r * rnd(2, 6);
        this.sparks.add(x, y + 0.05, z, Math.cos(a) * q * v, u * v, Math.sin(a) * q * v, { color: 0xffb040, life: rnd(0.2, 0.7), len: 0.025 });
      }
      this.burst(this.glows, x, y, z, 8, r * 1.3, { color: 0xff7a20, size: 0.4, end: 0.1, life: 0.3, drag: 3 });
      for (let i = 0; i < 9; i++) this.smoke.add(x + rnd(-0.25, 0.25), y + rnd(-0.1, 0.35), z + rnd(-0.25, 0.25), rnd(-1.1, 1.1), rnd(0.3, 1.4), rnd(-1.1, 1.1), { color: i % 3 ? 0x332c27 : 0x6a625a, size: rnd(0.2, 0.35), end: rnd(0.9, 1.5), life: rnd(0.8, 1.5), alpha: 0.45, drag: 1.8, gravity: -0.4, soft: true });
      for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, v = rnd(1.5, 4); this.debris.add(x, y + 0.1, z, Math.cos(a) * v, rnd(2, 5), Math.sin(a) * v, { life: rnd(1.4, 2.2), floor: Math.max(y < 0.9 ? Math.min(0, y) : y - 0.5, -3.5), r: 0.025, spin: 16, scale: rnd(0.5, 1) }); }
      if (y < 0.9 && y > -0.2) this.decal(x, 0, z, 0, 1, 0, r * 0.8, true);
      this.quakes.push({ x, z, k: 0.3 });
    }

    explosion(x, y, z, r, power) {
      this.light(x, y + 0.5, z, power ? 0xff2810 : 0xff8a30, power ? 280 : 160, power ? 0.7 : 0.45);
      this.sprite(x, y, z, power ? 0xffffff : 0xffe0a0, r * 0.8, r * (power ? 3.4 : 2.6), power ? 0.24 : 0.18);
      this.sprite(x, y, z, power ? 0xff1808 : 0xff7020, r * 1.2, r * (power ? 2.8 : 2.0), power ? 0.6 : 0.42, 0.8);
      if (power) {
        this.wave(x, Math.max(0.08, y - 0.5), z, r * 1.7, 0.55);
        this.wave(x, y + 0.2, z, r * 1.1, 0.4);
        this.burst(this.glows, x, y, z, 90, r * 3.5, { color: 0xff2818, size: 0.13, end: 0.02, life: 1.0, gravity: 4, drag: 1.8, floor: true });
        this.burst(this.glows, x, y, z, 30, r * 1.6, { color: 0xffd8c8, size: 0.1, end: 0.02, life: 0.5, drag: 2 });
        this.quakes.push({ x, z, k: 1.8 });
      }
      const shell = this.shells.find((s) => !s.m.visible) || this.shells[0];
      shell.m.position.set(x, y, z);
      shell.m.visible = true;
      shell.t = 0; shell.life = power ? 0.45 : 0.3; shell.r = r * (power ? 1.15 : 0.9);
      shell.m.material.color.setHex(power ? 0xff2010 : 0xffa040);
      // Sparks and burning bits thrown out, then debris: cinders, brick and grit that fall back.
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * TAU, u = rnd(-0.1, 1), q = Math.sqrt(1 - u * u), v = r * rnd(2, 7);
        this.sparks.add(x, y + 0.1, z, Math.cos(a) * q * v, u * v, Math.sin(a) * q * v, { color: power ? 0xff3010 : 0xff8a28, life: rnd(0.3, 1.1), len: 0.03 });
      }
      this.burst(this.glows, x, y, z, 26, r * 1.4, { color: 0xff6a18, size: 0.7, end: 0.2, life: 0.4, drag: 3 });
      for (let i = 0; i < 34; i++) {
        const a = Math.random() * TAU, v = r * rnd(1.5, 5);
        this.smoke.add(x, y + 0.2, z, Math.cos(a) * v, rnd(2, 6), Math.sin(a) * v, { color: pick([0x1a1714, 0x3a2a22, 0x4a3a30, 0x2a2622]), size: rnd(0.04, 0.1), life: rnd(0.9, 1.6), gravity: 9.8, floor: true });
      }
      // Billowing smoke: a dark heavy core and paler dust at the skirt, rising and spreading.
      for (let i = 0; i < 26; i++) this.smoke.add(x + rnd(-0.6, 0.6), y + rnd(-0.2, 0.7), z + rnd(-0.6, 0.6), rnd(-1.6, 1.6), rnd(0.3, 1.8), rnd(-1.6, 1.6), { color: i % 3 ? 0x2a2622 : 0x5a544c, size: 0.7, end: rnd(2.4, 3.4), life: rnd(2.4, 4), alpha: 0.7, drag: 1.4, gravity: -0.35, soft: true });
      for (let i = 0; i < 10; i++) this.smoke.add(x + rnd(-0.4, 0.4), 0.15, z + rnd(-0.4, 0.4), rnd(-3, 3), rnd(0, 0.3), rnd(-3, 3), { color: 0x6a6258, size: 0.4, end: 1.8, life: rnd(1, 1.8), alpha: 0.4, drag: 2.2, soft: true });
      // Chunks of debris that tumble out trailing smoke, bounce and lie there a moment.
      const floor = y < 0.9 ? Math.min(0, y) : y - 0.5;
      const chunks = power ? 18 : 12;
      for (let i = 0; i < chunks; i++) {
        const a = Math.random() * TAU, v = rnd(2, 6.5) * (power ? 1.3 : 1);
        this.debris.add(x + rnd(-0.2, 0.2), y + 0.15, z + rnd(-0.2, 0.2), Math.cos(a) * v, rnd(2.5, 7), Math.sin(a) * v, { life: rnd(2, 3.4), floor: Math.max(floor, -3.5), r: 0.03, spin: 16, scale: rnd(0.5, 1.4), trail: i % 3 === 0 ? 1 : 0 });
      }
      // Embers that drift up out of the cloud, and smoke that lingers low long after.
      for (let i = 0; i < (power ? 26 : 18); i++) this.glows.add(x + rnd(-0.5, 0.5), y + rnd(0, 0.8), z + rnd(-0.5, 0.5), rnd(-0.6, 0.6), rnd(0.4, 1.4), rnd(-0.6, 0.6), { color: pick([0xff7a20, 0xffa040, 0xff5010]), size: rnd(0.025, 0.05), end: 0.005, life: rnd(1.2, 2.6), drag: 1.2, gravity: -0.25 });
      for (let i = 0; i < 7; i++) this.smoke.add(x + rnd(-1, 1) * r * 0.4, Math.max(0.2, y), z + rnd(-1, 1) * r * 0.4, rnd(-0.35, 0.35), rnd(0.05, 0.25), rnd(-0.35, 0.35), { color: 0x5a544e, size: r * 0.5, end: r * rnd(1.4, 2), life: rnd(5, 8), alpha: 0.5, drag: 0.6, gravity: -0.05, soft: true });
      if (y < 0.9 && y > -0.2) this.decal(x, 0, z, 0, 1, 0, r * 1.5, true);
      this.quakes.push({ x, z, k: 1 });
    }

    // pal: [core, mid, outer, sparks] colours; the ray gun's lime by default.
    beam(a, b, pal) {
      const THREE = this.THREE;
      const P = pal || [0xf4ffe0, 0xb6ff38, 0x4fd018, 0xb6ff38, 0xd4ff80, 0xc6ff4f, 0xa0ff40];
      const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
      if (len < 0.05) return;
      dir.multiplyScalar(1 / len);
      const group = new THREE.Group();
      group.position.copy(a).addScaledVector(dir, len / 2);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const layers = [[P[0], 0.018, 1], [P[1], 0.055, 0.75], [P[2], 0.15, 0.28]].map(([color, radius, alpha]) => {
        const m = new THREE.Mesh(this.beamGeo, this.additive(color, alpha));
        m.scale.set(radius, len, radius);
        m.frustumCulled = false;
        group.add(m);
        return { m, radius, alpha };
      });
      this.scene.add(group);
      this.beams.push({ group, layers, t: 0, len });
      const u = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), v = new THREE.Vector3().crossVectors(dir, u);
      const n = Math.min(260, Math.floor(len / 0.14));
      for (let i = 0; i < n; i++) {
        const d = (i / n) * len, ang = d * 5.2;
        const ox = u.x * Math.cos(ang) + v.x * Math.sin(ang), oy = u.y * Math.cos(ang) + v.y * Math.sin(ang), oz = u.z * Math.cos(ang) + v.z * Math.sin(ang);
        this.glows.add(a.x + dir.x * d + ox * 0.1, a.y + dir.y * d + oy * 0.1, a.z + dir.z * d + oz * 0.1, ox * 0.35, oy * 0.35, oz * 0.35, { color: P[3], size: 0.055, end: 0.01, life: rnd(0.3, 0.7), alpha: 0.9 });
      }
      this.sprite(b.x, b.y, b.z, P[4], 0.5, 1.6, 0.3);
      this.burst(this.glows, b.x, b.y, b.z, 24, 4, { color: P[5], size: 0.07, life: 0.4, gravity: 7 });
      this.light(b.x - dir.x * 0.3, b.y + 0.2, b.z - dir.z * 0.3, P[6], 60, 0.3);
      return dir;
    }

    tracer(i, ax, ay, az, bx, by, bz, width, color, alpha) {
      const m = this.tracers[i];
      const len = Math.hypot(bx - ax, by - ay, bz - az);
      if (len < 0.02) return false;
      m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
      m.lookAt(bx, by, bz);
      m.scale.set(width, width, len);
      m.material.color.setHex(color);
      m.material.opacity = alpha;
      m.visible = true;
      return true;
    }

    update(game, dt) {
      const M = RH.M;
      this.game = game;
      let used = 0, rocket = 0, bomb = 0, ball = 0, flying = 0;
      const lootUsed = this.lootUsed || (this.lootUsed = {});
      lootUsed.stay = lootUsed.bottle = lootUsed.boogie = lootUsed.yeet = lootUsed.bone = lootUsed.groen = lootUsed.drek = 0;
      this.time = (this.time || 0) + dt;
      if (this.kit && RH.loot) { this.stepRushes(dt); this.stepMarkers(game, dt); this.stepDiscos(game, dt); this.stepChips(dt); }
      for (const p of game.players) {
        // Energy drawn into the muzzle while the blast winds up.
        if (!p.alive || p.charge <= 0 || game.weaponOf(p) !== 'knol') continue;
        const m = this.muzzle(p);
        for (let i = 0; i < 3; i++) {
          const ox = rnd(-0.5, 0.5), oy = rnd(-0.5, 0.5), oz = rnd(-0.5, 0.5);
          this.glows.add(m.x + ox, m.y + oy, m.z + oz, -ox * 5, -oy * 5, -oz * 5, { color: 0xff4a28, size: 0.05, end: 0.02, life: 0.19 });
        }
      }
      if (this.kit && RH.MeeuwFx) (this.meeuw || (this.meeuw = new RH.MeeuwFx(this))).update(game, dt);
      for (const b of game.projectiles) {
        if (b.type === 'meeuw') continue;
        const sp = Math.hypot(b.vx, b.vy, b.vz) || 1;
        const ux = b.vx / sp, uy = b.vz / sp, uz = b.vy / sp;
        const travelled = Math.hypot(b.x - b.ox, b.y - b.oy, b.z - b.oz) * M;
        let off = this.offsets.get(b);
        if (!off) {
          const p = game.players[b.owner], m = this.muzzle(p);
          off = [m.x - b.ox * M, m.y - b.oz * M, m.z - b.oy * M];
          this.offsets.set(b, off);
        }
        const fade = Math.max(0, 1 - travelled / 5);
        const x = b.x * M + off[0] * fade, y = b.z * M + off[1] * fade, z = b.y * M + off[2] * fade;
        if (b.type === 'knol') {
          const g = this.orbs[ball++];
          if (!g) continue;
          g.visible = true;
          g.position.set(x, y, z);
          g.lookAt(x + ux, y + uy, z + uz);
          g.children[3].rotation.z += dt * 14;
          g.scale.setScalar(Math.min(1, 0.35 + travelled / 3) * (1 + Math.random() * 0.12));
          this.light(x, y, z, 0xff2a10, 36, 0.09);
          for (let i = 0; i < 4; i++) this.glows.add(x - ux * i * 0.28, y - uy * i * 0.28, z - uz * i * 0.28, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), { color: i % 2 ? 0xff2010 : 0xff6a40, size: 0.22, end: 0.02, life: 0.3 });
          continue;
        }
        if (b.type === 'stay' || b.type === 'bottle' || b.type === 'boogie' || b.type === 'yeet' || b.type === 'bone' || b.type === 'groen' || b.type === 'drek') {
          // Loot projectiles: eyeballs, bottles and wolf bolts, each from its own small pool.
          const pool = this.lootPool(b.type), n = lootUsed[b.type]++;
          const g = pool[n] || (pool[n] = this.lootMesh(b.type));
          if (!g) continue;
          if (!g.visible) RH.shelve(this.scene, g, true);
          g.position.set(x, y, z);
          g.lookAt(x + ux, y + uy, z + uz);
          if (g.userData.tumble) g.userData.tumble.rotation.z = (game.time - b.born) * 14;
          if (g.userData.spin) g.rotateZ((game.time - b.born) * 18);
          if (g.userData.live) {
            // The ball tumbles end over end, lights already going, shedding neon sparks.
            g.userData.live.rotation.set((game.time - b.born) * 9, (game.time - b.born) * 5, 0);
            g.userData.live.userData.tick(dt, { time: game.time });
            if (Math.random() < dt * 40) this.glows.add(x, y, z, rnd(-0.4, 0.4), rnd(-0.2, 0.4), rnd(-0.4, 0.4), { color: DISCO[Math.floor(Math.random() * DISCO.length)], size: 0.07, end: 0.01, life: 0.35 });
          }
          if (g.userData.glob) {
            // Die Groene's glob wobbles along, dripping.
            g.userData.glob(game.time - b.born, Math.min(1.25, 0.5 + travelled / 2));
            if (Math.random() < dt * 60) this.smoke.add(x - ux * 0.2, y - uy * 0.2, z - uz * 0.2, rnd(-0.4, 0.4), rnd(-0.3, 0.3), rnd(-0.4, 0.4), { color: 0x1fd442, size: rnd(0.03, 0.06), end: 0.02, life: 0.7, alpha: 1, gravity: 9, floor: true });
          }
          if (g.userData.skull) {
            // The skull howls along: jaw snapping, ghost fire flickering behind, a green wake.
            const k = g.userData.skull, age = game.time - b.born;
            k.jaw.rotation.z = -(0.3 + Math.abs(Math.sin(age * 24)) * 0.6);
            k.head.rotation.x = Math.sin(age * 9) * 0.25;
            k.tail.scale.set(0.8 + Math.random() * 0.4, 0.8 + Math.random() * 0.4, 1 + Math.random() * 0.5);
            k.tail2.scale.set(0.7 + Math.random() * 0.5, 0.7 + Math.random() * 0.5, 1 + Math.random() * 0.6);
            k.core.scale.setScalar(0.85 + Math.random() * 0.3);
            // The bones spiral round it and trail back along the flight.
            for (const q of k.bits) {
              const a = q.a + age * 11;
              q.m.position.set(Math.cos(a) * q.r, Math.sin(a) * q.r, q.z + Math.sin(age * 7 + q.a) * 0.03);
              q.m.rotation.set(age * q.s.x, age * q.s.y, age * q.s.z);
            }
            g.scale.setScalar(Math.min(1, 0.4 + travelled / 2.5));
            this.light(x, y, z, 0x48ff58, 22, 0.08);
            for (let i = 0; i < 2; i++) this.glows.add(x - ux * i * 0.25, y - uy * i * 0.25, z - uz * i * 0.25, rnd(-0.4, 0.4), rnd(0, 0.6), rnd(-0.4, 0.4), { color: i ? 0x30e848 : 0xb8ffb0, size: 0.12, end: 0.01, life: 0.35 });
          } else if (b.type === 'yeet') {
            this.light(x, y, z, 0x40b8ff, 24, 0.08);
            for (let i = 0; i < 2; i++) this.glows.add(x - ux * i * 0.3, y - uy * i * 0.3, z - uz * i * 0.3, rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.5, 0.5), { color: i ? 0x2a70ff : 0x8ae8ff, size: 0.16, end: 0.02, life: 0.3 });
          } else if (b.type === 'stay' && Math.random() < dt * 30) {
            this.glows.add(x, y, z, 0, 0, 0, { color: 0xfff6e8, size: 0.05, end: 0.01, life: 0.12 });
          }
          continue;
        }
        if (b.type === 'crossbow') {
          const g = this.bolt(flying++, b.v);
          g.visible = travelled > 0.5; g.position.set(x, y, z); g.lookAt(x + ux, y + uy, z + uz);
          continue;
        }
        if (b.type === 'quad') {
          // The four fly in a square as wide as the tubes from the start (which of the four: by number).
          const g = this.bomblets[bomb++];
          if (!g) continue;
          const n = b.id % 4, l = Math.hypot(ux, uz) || 1, s = n & 1 ? 0.055 : -0.055, u = n & 2 ? 0.055 : -0.055;
          const px = x - (uz / l) * s, py = y + u, pz = z + (ux / l) * s;
          g.visible = travelled > 0.35;
          g.position.set(px, py, pz); g.lookAt(px + ux, py + uy, pz + uz); g.rotateZ(b.id + b.life * 14);
          this.glows.add(px - ux * 0.12, py - uy * 0.12, pz - uz * 0.12, -ux * 1.5 + rnd(-0.2, 0.2), rnd(-0.2, 0.2), -uz * 1.5 + rnd(-0.2, 0.2), { color: n % 3 ? 0xffa030 : 0xffd070, size: 0.14, end: 0.02, life: 0.14 });
          if (Math.random() < dt * 34) this.smoke.add(px - ux * 0.2, py, pz - uz * 0.2, rnd(-0.12, 0.12), rnd(0.05, 0.25), rnd(-0.12, 0.12), { color: 0x99938a, size: 0.08, end: 0.38, life: 0.8, alpha: 0.32, drag: 1 });
          continue;
        }
        if (b.type === 'launcher') {
          const g = this.rockets[rocket++];
          if (!g) continue;
          g.visible = true;
          g.position.set(x, y, z);
          g.lookAt(x + ux, y + uy, z + uz);
          this.glows.add(x - ux * 0.2, y - uy * 0.2, z - uz * 0.2, -ux * 2 + rnd(-0.4, 0.4), rnd(-0.4, 0.4), -uz * 2 + rnd(-0.4, 0.4), { color: 0xffa030, size: 0.26, end: 0.03, life: 0.18 });
          if (Math.random() < dt * 60) this.smoke.add(x - ux * 0.3, y, z - uz * 0.3, rnd(-0.2, 0.2), rnd(0.05, 0.4), rnd(-0.2, 0.2), { color: 0x77726c, size: 0.18, end: 0.8, life: 1.1, alpha: 0.4, drag: 1 });
          continue;
        }
        if (used >= this.tracers.length) break;
        // Only some rounds carry a tracer: every rifle and sidearm shot, about half the SMG, a few pellets.
        let lit = this.shown.get(b);
        if (lit === undefined) {
          lit = b.type === 'mini' ? Math.random() < 0.6 : b.type === 'smg' ? Math.random() < 0.5 : b.type === 'ar' ? Math.random() < 0.6 : b.type === 'shotgun' ? Math.random() < 0.35 : true;
          this.shown.set(b, lit);
        }
        if (!lit) continue;
        const len = Math.min(b.type === 'rifle' ? 5 : b.type === 'ar' || b.type === 'burst' || b.type === 'revolver' ? 3 : b.type === 'shotgun' ? 1.1 : 2.2, travelled);
        // Thin up close, a little wider with distance so it still reads as a line far off.
        const w = (b.type === 'rifle' ? 0.016 : b.type === 'shotgun' ? 0.01 : 0.012) * (1 + Math.min(4, travelled / 7));
        // Fades in clear of the muzzle so it never smears across the shooter's own view.
        const alpha = RH.clamp((travelled - 0.5) / 1.6, 0, 1) * (b.type === 'rifle' ? 1 : 0.85);
        if (alpha > 0.01 && this.tracer(used, x - ux * len, y - uy * len, z - uz * len, x, y, z, w, TRACER[b.type] || TRACER.pistol, alpha)) used++;
      }
      for (let i = this.trails.length - 1; i >= 0; i--) {
        const f = this.trails[i];
        f.t += dt;
        const k = f.t / f.life;
        if (k >= 1) { this.trails.splice(i, 1); continue; }
        if (used < this.tracers.length && this.tracer(used, f.a.x, f.a.y, f.a.z, f.b.x, f.b.y, f.b.z, 0.008 + k * 0.03, 0xc8d8ec, 0.45 * (1 - k) * (1 - k))) used++;
      }
      for (let i = used; i < this.tracers.length; i++) this.tracers[i].visible = false;
      for (let i = rocket; i < this.rockets.length; i++) this.rockets[i].visible = false;
      for (let i = bomb; i < this.bomblets.length; i++) this.bomblets[i].visible = false;
      this.stepBolts(flying, dt);
      for (let i = ball; i < this.orbs.length; i++) this.orbs[i].visible = false;
      if (this.loot) for (const t in this.loot) for (let i = lootUsed[t] || 0; i < this.loot[t].length; i++) if (this.loot[t][i] && this.loot[t][i].visible) RH.shelve(this.scene, this.loot[t][i], false);
      for (const w of this.waves) {
        if (!w.m.visible) continue;
        w.t += dt;
        const k = w.t / w.life;
        if (k >= 1) { w.m.visible = false; continue; }
        w.m.scale.setScalar(w.r * (0.1 + 0.9 * Math.sqrt(k)));
        w.m.material.opacity = 0.9 * (1 - k);
      }

      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.t += dt;
        const k = b.t / 0.5;
        if (k >= 1) { this.scene.remove(b.group); for (const l of b.layers) l.m.material.dispose(); this.beams.splice(i, 1); continue; }
        b.layers.forEach((l, n) => {
          const grow = n === 0 ? 1 - k * 0.8 : 1 + k * n * 0.8;
          l.m.scale.set(l.radius * grow, b.len, l.radius * grow);
          l.m.material.opacity = l.alpha * Math.pow(1 - k, 1.4);
        });
      }
      for (const l of this.lights) {
        if (l.light.intensity <= 0) continue;
        l.t += dt;
        const k = l.t / l.life;
        l.light.intensity = k >= 1 ? 0 : l.sharp ? l.power * (1 - k) * (1 - k) * (1 - k) * (0.8 + Math.random() * 0.4) : l.power * (1 - k);
      }
      // Marks fade over their last few seconds.
      for (const d of this.decals) {
        if (!d.m.visible) continue;
        d.t += dt;
        const left = d.life - d.t;
        if (left <= 0) { d.m.visible = false; continue; }
        if (left < 4) d.m.material.opacity = d.alpha * (left / 4);
      }
      this.brass.update(dt);
      this.hulls.update(dt);
      this.debris.update(dt, this);
      for (const q of this.sprites) {
        if (!q.s.visible) continue;
        q.t += dt;
        const k = q.t / q.life;
        if (k >= 1) { q.s.visible = false; continue; }
        const s = q.s0 + (q.s1 - q.s0) * k;
        q.s.scale.set(s, s, 1);
        q.s.material.opacity = q.op = q.alpha * (1 - k);
      }
      for (const s of this.shells) {
        if (!s.m.visible) continue;
        s.t += dt;
        const k = s.t / s.life;
        if (k >= 1) { s.m.visible = false; continue; }
        s.m.scale.setScalar(s.r * (0.3 + 0.7 * Math.sqrt(k)));
        s.m.material.opacity = 0.55 * (1 - k);
      }
      for (let i = this.quakes.length - 1; i >= 0; i--) {
        this.quakes[i].k -= dt * 3;
        if (this.quakes[i].k <= 0) this.quakes.splice(i, 1);
      }
      this.glows.update(dt);
      this.smoke.update(dt);
      this.sparks.update(dt);
    }

    // How hard the ground is shaking at a point.
    shakeAt(x, z) {
      let s = 0;
      for (const q of this.quakes) s = Math.max(s, q.k * Math.max(0, 1 - Math.hypot(q.x - x, q.z - z) / 14));
      // The waking roundhouse shakes everywhere at once (set by src/haunt.js).
      return Math.max(s, this.tremor || 0);
    }
  }

  RH.Effects = Effects;
  RH.fxParticles = particles;
  RH.fxStreaks = streaks;

  // ?dev&hitbox: wireframe of every hitbox capsule (game.hitboxes), drawn through walls.
  // Head red, torso yellow, limbs cyan. Inert unless the page was opened with both flags.
  const HB_SEG = 12, HB_COLORS = { head: [1, 0.25, 0.2], body: [1, 0.85, 0.2], limb: [0.3, 0.9, 1] };
  class HitboxDebug {
    static wanted() {
      try { const q = new URLSearchParams(location.search); return q.has('dev') && q.has('hitbox'); } catch (e) { return false; }
    }
    constructor(THREE) {
      // Vertices: 4 players x 20 capsules x (6 * HB_SEG + 4) lines x 2 ends.
      const max = 4 * 20 * (HB_SEG * 6 + 4) * 2;
      this.pos = new Float32Array(max * 3);
      this.col = new Float32Array(max * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
      this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.9 }));
      this.lines.frustumCulled = false;
      this.lines.renderOrder = 999;
    }
    update(game, scene) {
      if (this.lines.parent !== scene) scene.add(this.lines);
      const M = RH.M, pos = this.pos, col = this.col;
      let n = 0;
      const line = (a, b, c) => {
        pos.set([a[0] * M, a[2] * M, a[1] * M, b[0] * M, b[2] * M, b[1] * M], n * 3);
        col.set(c, n * 3); col.set(c, n * 3 + 3);
        n += 2;
      };
      for (const p of game.players) {
        if (!p.alive || !game.hitboxes) continue;
        for (const o of game.hitboxes(p)) {
          const c = HB_COLORS[o.kind] || HB_COLORS.body, r = o.r;
          let ux = o.bx - o.ax, uy = o.by - o.ay, uz = o.bz - o.az;
          const l = Math.sqrt(ux * ux + uy * uy + uz * uz);
          if (l > 1e-6) { ux /= l; uy /= l; uz /= l; } else { ux = 0; uy = 0; uz = 1; }
          // Two directions across the axis: v = u x ref, w = u x v.
          const rx = Math.abs(uz) > 0.9 ? 1 : 0, rz = 1 - rx;
          let vx = uy * rz, vy = uz * rx - ux * rz, vz = -uy * rx;
          const vl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
          vx /= vl; vy /= vl; vz /= vl;
          const wx = uy * vz - uz * vy, wy = uz * vx - ux * vz, wz = ux * vy - uy * vx;
          const at = (cx, cy, cz, a, s, h) => [cx + (vx * Math.cos(a) + wx * Math.sin(a)) * s + ux * h, cy + (vy * Math.cos(a) + wy * Math.sin(a)) * s + uy * h, cz + (vz * Math.cos(a) + wz * Math.sin(a)) * s + uz * h];
          for (let i = 0; i < HB_SEG; i++) {
            const a0 = (i / HB_SEG) * TAU, a1 = ((i + 1) / HB_SEG) * TAU;
            // Rings at both ends and the middle of a sphere.
            line(at(o.ax, o.ay, o.az, a0, r, 0), at(o.ax, o.ay, o.az, a1, r, 0), c);
            if (l > 1e-6) line(at(o.bx, o.by, o.bz, a0, r, 0), at(o.bx, o.by, o.bz, a1, r, 0), c);
            // End caps: two half-circle arcs over each end.
            const h0 = (i / HB_SEG) * Math.PI, h1 = ((i + 1) / HB_SEG) * Math.PI;
            for (const k of [0, Math.PI / 2]) {
              line(at(o.bx, o.by, o.bz, k, r * Math.cos(h0), r * Math.sin(h0)), at(o.bx, o.by, o.bz, k, r * Math.cos(h1), r * Math.sin(h1)), c);
              line(at(o.ax, o.ay, o.az, k, r * Math.cos(h0), -r * Math.sin(h0)), at(o.ax, o.ay, o.az, k, r * Math.cos(h1), -r * Math.sin(h1)), c);
            }
          }
          // Four lines down the sides.
          if (l > 1e-6) for (let k = 0; k < 4; k++) line(at(o.ax, o.ay, o.az, k * TAU / 4, r, 0), at(o.bx, o.by, o.bz, k * TAU / 4, r, 0), c);
        }
      }
      const g = this.lines.geometry;
      g.setDrawRange(0, n);
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
    }
  }
  RH.HitboxDebug = HitboxDebug;
})(globalThis.RH = globalThis.RH || {});
