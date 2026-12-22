// The jetpack: a cartoon rocket pack. Twin candy-red tanks with cream bands and chrome domes, a little
// bulb on each, fins and flared bells, and fat layered cartoon flames (red, orange, yellow, a white core,
// with tongues licking round the rim) that roar out of the bells while Space is held in the air.
// model(kit, pickup) builds one (on its pad the pilot flames just flicker); JetView straps one on the
// back of every fighter who carries fuel and drives the flames and a trail of cartoon smoke puffs.
// Model axes: x forward (out of the wearer's chest), y up, z right; metres.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // A flame, nozzle at the origin, licking down -y: wide and domed at the top, wavy sides, a point below.
  function flameGeo(THREE, R, L) {
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18, y = -L * (1 - t);
      const r = R * Math.pow(t, 0.75) * (1 + 0.14 * Math.sin(t * 11));
      pts.push(new THREE.Vector2(Math.max(0.0005, r), y));
    }
    pts.push(new THREE.Vector2(R * 0.75, R * 0.3), new THREE.Vector2(0.0005, R * 0.45));
    return new THREE.LatheGeometry(pts, 14);
  }

  function model(kit, pickup) {
    const { THREE } = kit;
    const g = new THREE.Group();
    const std = (color, rough, metal, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
    const red = std(0xe2402a, 0.38, 0.15), cream = std(0xf3e3bd, 0.55, 0.05), chrome = std(0xdfe3ea, 0.18, 0.95);
    const dark = std(0x2b2624, 0.6, 0.4), strap = std(0x3b2b20, 0.85, 0), fin = std(0xff8a2a, 0.45, 0.1);
    const bulb = std(0xffe27a, 0.3, 0, { emissive: 0xffc23a, emissiveIntensity: 1.4 });
    const add = (geo, mat, x, y, z, rx, ry, rz, parent) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx || 0, ry || 0, rz || 0);
      (parent || g).add(m);
      return m;
    };
    // Backplate between the tanks, with the harness buckle.
    add(new THREE.BoxGeometry(0.06, 0.3, 0.12), dark, -0.02, 0.01, 0);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16), chrome, 0.012, 0.06, 0, 0, 0, Math.PI / 2);
    // Tank profile: a rounded rocket body, bulging a touch in the middle.
    const prof = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, y = -0.16 + 0.32 * t;
      prof.push(new THREE.Vector2(0.07 * (0.82 + 0.18 * Math.sin(Math.PI * t)), y));
    }
    const tankGeo = new THREE.LatheGeometry(prof, 22);
    const nozzles = [];
    for (const s of [-1, 1]) {
      const z = s * 0.085, x = -0.075;
      add(tankGeo, red, x, 0, z);
      // Cream bands, chrome rims.
      for (const y of [0.075, -0.07]) add(new THREE.CylinderGeometry(0.0725, 0.0725, 0.03, 22), cream, x, y, z);
      add(new THREE.TorusGeometry(0.058, 0.008, 8, 22), chrome, x, -0.16, z, Math.PI / 2);
      // Dome and bulb on top.
      add(new THREE.SphereGeometry(0.058, 20, 10, 0, TAU, 0, Math.PI / 2), chrome, x, 0.16, z);
      add(new THREE.SphereGeometry(0.018, 12, 8), bulb, x, 0.222, z);
      // Fin on the outer side, swept back.
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.quadraticCurveTo(0.05, -0.02, 0.07, -0.11); sh.lineTo(0.02, -0.085); sh.lineTo(0, -0.07); sh.closePath();
      const fg = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
      fg.translate(0, 0, -0.006);
      const f = add(fg, fin, x, -0.06, z + s * 0.06, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      f.scale.set(1, 1, 1);
      // A flared bell under the tank.
      const bell = [new THREE.Vector2(0.032, 0), new THREE.Vector2(0.036, -0.02), new THREE.Vector2(0.05, -0.05), new THREE.Vector2(0.056, -0.058), new THREE.Vector2(0.05, -0.058), new THREE.Vector2(0.03, -0.022)];
      add(new THREE.LatheGeometry(bell, 18), dark, x, -0.16, z);
      const noz = new THREE.Group();
      noz.position.set(x, -0.22, z);
      g.add(noz);
      nozzles.push(noz);
    }
    // Shoulder straps over the top and down the front (worn only).
    if (!pickup) {
      for (const s of [-1, 1]) {
        const t = add(new THREE.TorusGeometry(0.11, 0.012, 6, 16, Math.PI * 0.9), strap, 0.06, 0.13, s * 0.1, 0, 0, -Math.PI * 0.05);
        t.scale.set(1, 1.15, 0.5);
      }
    }
    // Flames: layered teardrops, tongues round the rim, and a soft glow, per bell.
    const flames = [];
    // All see-through and drawn outside-in without writing depth, so each inner layer shows over the one round it.
    const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false });
    const layers = [[0.06, 0.26, mat(0xff3a12, 0.9)], [0.047, 0.2, mat(0xff8a12, 0.95)], [0.033, 0.14, mat(0xffd22a, 1)], [0.018, 0.075, mat(0xfffbe6, 1)]];
    const geos = layers.map(([R, L]) => flameGeo(THREE, R, L));
    const tongueGeo = flameGeo(THREE, 0.02, 0.11), tongueMat = mat(0xffa21a, 0.9);
    const glowMat = new THREE.SpriteMaterial({ map: kit.texture(RH.art.puff(false)), color: 0xff8a2a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const noz of nozzles) {
      const fl = new THREE.Group();
      noz.add(fl);
      const parts = layers.map((l, i) => { const m = new THREE.Mesh(geos[i], l[2]); m.renderOrder = 5 + i; fl.add(m); return m; });
      const tongues = [];
      for (let i = 0; i < 4; i++) {
        const tg = new THREE.Mesh(tongueGeo, tongueMat);
        const a = (i / 4) * TAU + 0.4;
        tg.position.set(Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03);
        tg.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
        tg.renderOrder = 5;
        fl.add(tg);
        tongues.push(tg);
      }
      const glow = new THREE.Sprite(glowMat);
      glow.position.y = -0.08;
      fl.add(glow);
      flames.push({ fl, parts, tongues, glow, k: 0.6, ph: Math.random() * 10 });
    }
    g.userData.flames = flames;
    g.userData.nozzles = nozzles;
    g.userData.level = pickup ? 0.3 : 0;
    // Flicker: each frame every layer stretches and wobbles on its own beat; level 0..1 is how hard it burns.
    g.userData.tick = (dt, o) => {
      const t = (o && o.time) || 0, lv = g.userData.level;
      for (const f of flames) {
        f.k += (0.8 + Math.random() * 0.5 - f.k) * Math.min(1, dt * 30);
        const on = lv > 0.02;
        f.fl.visible = on;
        if (!on) continue;
        const len = lv * f.k, wide = 0.7 + 0.55 * lv;
        f.fl.scale.set(wide, 0.35 + len * 1.05, wide);
        f.parts.forEach((m, i) => { m.scale.set(1 + 0.08 * Math.sin(t * (23 + i * 7) + f.ph), 1 + 0.18 * Math.sin(t * (31 + i * 5) + f.ph * 2), 1); });
        f.tongues.forEach((m, i) => {
          const w = Math.sin(t * (19 + i * 6) + f.ph + i);
          m.scale.set(1, 0.6 + 0.6 * (0.5 + 0.5 * w), 1);
          m.visible = lv > 0.4;
        });
        f.glow.scale.setScalar(0.25 + 0.35 * lv * f.k);
        f.glow.material.opacity = 0.35 + 0.35 * lv;
      }
    };
    return g;
  }

  // Worn jetpacks and their smoke.
  class JetView {
    constructor(THREE, scene, kit) {
      this.THREE = THREE; this.scene = scene; this.kit = kit;
      this.packs = [];
      this.puffs = [];
      this.puffMat = new THREE.SpriteMaterial({ map: kit.texture(RH.art.puff(false)), color: 0xf2ece2, transparent: true, opacity: 0.8, depthWrite: false });
      for (let i = 0; i < 48; i++) {
        const s = new THREE.Sprite(this.puffMat.clone());
        s.visible = false;
        scene.add(s);
        this.puffs.push({ s, t: 1, life: 1, vx: 0, vy: 0, vz: 0 });
      }
      this.next = 0;
      this.tmp = new THREE.Vector3();
      this.m = new THREE.Matrix4();
    }

    pack(i) {
      if (!this.packs[i]) {
        const g = model(this.kit, false);
        g.scale.setScalar(1.15);
        this.packs[i] = { g, parent: null, level: 0, emit: 0 };
      }
      return this.packs[i];
    }

    update(game, fighters, time, dt) {
      const M = RH.M;
      for (let i = 0; i < fighters.length; i++) {
        const f = fighters[i], p = game.players[i];
        const wear = !!(p && p.alive && p.jet > 0 && f && f.rec && f.rec.alive && !(p.veh >= 0));
        // Off the back it hangs nowhere, so it costs nothing until it is worn.
        if (!wear) {
          const k = this.packs[i];
          if (k) { if (k.parent) { k.parent.remove(k.g); k.parent = null; } k.level = 0; }
          continue;
        }
        const k = this.pack(i), g = k.g;
        if (k.parent !== f.root) { if (k.parent) k.parent.remove(g); f.root.add(g); k.parent = f.root; }
        g.visible = true;
        // On the back: behind the chest, along the torso frame (sim x fwd, y right, z up -> three x, z, y).
        const r = f.rec, F = r.torsoF, c = r.chest, root = f.root.position;
        const fx = F[0], ry = F[1], up = F[2];
        const e = this.m.elements;
        e[0] = fx[0]; e[1] = fx[2]; e[2] = fx[1]; e[3] = 0;
        e[4] = up[0]; e[5] = up[2]; e[6] = up[1]; e[7] = 0;
        e[8] = ry[0]; e[9] = ry[2]; e[10] = ry[1]; e[11] = 0;
        const bx = c[0] - fx[0] * 6.2 + up[0] * 2, by = c[1] - fx[1] * 6.2 + up[1] * 2, bz = c[2] - fx[2] * 6.2 + up[2] * 2;
        e[12] = bx * M - root.x; e[13] = bz * M - root.y; e[14] = by * M - root.z; e[15] = 1;
        this.m.decompose(g.position, g.quaternion, this.tmp);
        g.scale.setScalar(1.15);
        // Flames: a roar while burning, a small pilot flame while carried.
        const want = p.jetOn ? 1 : 0.12;
        k.level += (want - k.level) * Math.min(1, dt * (p.jetOn ? 14 : 6));
        g.userData.level = k.level;
        g.userData.tick(dt, { time });
        // Cartoon smoke puffs out of each bell while burning.
        if (p.jetOn) {
          k.emit -= dt;
          if (k.emit <= 0) {
            k.emit = 0.035;
            g.updateMatrixWorld(true);
            for (const n of g.userData.nozzles) {
              n.getWorldPosition(this.tmp);
              const q = this.puffs[this.next++ % this.puffs.length];
              q.s.position.copy(this.tmp);
              q.t = 0; q.life = 0.55 + Math.random() * 0.35;
              q.vx = (Math.random() - 0.5) * 0.6 - p.vx * M * 0.15; q.vz = (Math.random() - 0.5) * 0.6 - p.vy * M * 0.15; q.k = p.inv ? -1 : 1; q.vy = (-2.2 - Math.random()) * q.k;
              q.s.visible = true;
            }
          }
        }
      }
      for (const q of this.puffs) {
        if (!q.s.visible) continue;
        q.t += dt;
        const u = q.t / q.life;
        if (u >= 1) { q.s.visible = false; continue; }
        q.vy *= 1 - Math.min(1, dt * 3);
        q.s.position.x += q.vx * dt; q.s.position.y = q.k < 0 ? q.s.position.y + q.vy * dt : Math.max(0.1, q.s.position.y + q.vy * dt); q.s.position.z += q.vz * dt;
        q.s.scale.setScalar(0.15 + 0.6 * Math.sqrt(u));
        // Hot and orange at first, then white smoke that fades.
        const hot = clamp(1 - u * 4, 0, 1);
        q.s.material.color.setRGB(0.95, 0.92 - 0.35 * hot, 0.88 - 0.7 * hot);
        q.s.material.opacity = 0.75 * (1 - u);
      }
    }

    clear() {
      for (const k of this.packs) if (k && k.parent) { k.parent.remove(k.g); k.parent = null; }
      for (const q of this.puffs) q.s.visible = false;
    }
  }

  RH.jetpack = { model, JetView };
})(globalThis.RH = globalThis.RH || {});
