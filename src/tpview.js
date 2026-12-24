// /tp as you see it: a slab of charge taped to a plate with a big button on it, a little screen, and four coils that
// lightning keeps jumping between (the bolts are the ones of src/stormcloud.js, in blue). The same model lies on its pad,
// on the floor where it was put down, and in your free hand while you press it. Also the flash at both ends of a trip, its
// sounds and what the HUD says. All of it runs on src/tp.js and its events, so a guest sees the same.
(function (RH) {
  'use strict';
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (k) => k * k * (3 - 2 * k);
  const BLUE = 0x4fd0ff, DEEP = 0x1c5cff;

  // A bolt of the lightning cloud's, turned blue.
  function bolt(THREE, radius) {
    const b = new RH.storm.Bolt(THREE, radius);
    b.mats[1].uniforms.color.value.setHex(0x38b4ff); b.mats[2].uniforms.color.value.setHex(0x1848e0);
    b.power(0);
    return b;
  }

  // ---- the model: x across, y up, z towards you; metres, standing on y = 0 ----
  const POST = [[-0.122, -0.066], [0.122, -0.066], [-0.122, 0.066], [0.122, 0.066]], TIP = 0.142;
  const shared = new WeakMap(); // per kit: what every copy uses
  function parts(kit) {
    let S = shared.get(kit);
    if (S) return S;
    const { THREE } = kit, std = (color, rough, metal, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
    const M = {
      clay: std(0xc9bd9a, 0.85, 0), wrap: std(0x5a6340, 0.7, 0.05), tape: std(0x17181a, 0.45, 0.1), plate: std(0x2a3036, 0.42, 0.75), edge: std(0x6f7b86, 0.3, 0.9),
      copper: std(0xc8702e, 0.3, 0.95), chrome: std(0xdfe7ee, 0.14, 1), yellow: std(0xf2b81c, 0.5, 0.1), red: std(0xb3261c, 0.5, 0), blue: std(0x2558b8, 0.5, 0),
    };
    const body = new THREE.Group();
    const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; body.add(m); return m; };
    const rbox = (w, h, d, r) => RH.models.roundBox(kit, w, h, d, 1, r);
    // Three bricks side by side in their wrappers, the clay showing at both ends.
    for (const x of [-0.104, 0, 0.104]) {
      add(rbox(0.098, 0.062, 0.2, 0.012), M.clay, x, 0.033, 0);
      add(rbox(0.1005, 0.0645, 0.158, 0.012), M.wrap, x, 0.033, 0);
    }
    // Two bands of tape round the lot, a torn end on one.
    for (const z of [-0.05, 0.05]) add(rbox(0.322, 0.0675, 0.024, 0.01), M.tape, 0, 0.0335, z);
    add(rbox(0.05, 0.003, 0.022, 0.001), M.tape, 0.1, 0.068, 0.056, 0, 0.18, 0);
    // The plate on top, its bright edge and four screws.
    add(rbox(0.218, 0.012, 0.142, 0.004), M.edge, 0, 0.071, 0);
    add(rbox(0.21, 0.014, 0.134, 0.004), M.plate, 0, 0.074, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 6), M.edge, sx * 0.096, 0.082, sz * 0.058);
    // The collar of the button: yellow with black teeth.
    add(new THREE.CylinderGeometry(0.05, 0.053, 0.012, 32), M.yellow, -0.036, 0.086, 0.008);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; add(rbox(0.014, 0.0125, 0.008, 0.001), M.tape, -0.036 + Math.cos(a) * 0.0465, 0.0865, 0.008 + Math.sin(a) * 0.0465, 0, -a + 0.5, 0); }
    add(new THREE.TorusGeometry(0.04, 0.0035, 8, 32), M.chrome, -0.036, 0.0925, 0.008, Math.PI / 2);
    // The screen's housing, tipped towards you.
    add(rbox(0.082, 0.016, 0.052, 0.004), M.tape, 0.056, 0.089, 0.012, 0.32);
    // Coils at the corners with a ball on each.
    for (const [x, z] of POST) {
      add(new THREE.CylinderGeometry(0.012, 0.014, 0.012, 14), M.tape, x, 0.07, z);
      add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 10), M.chrome, x, 0.1, z);
      for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.0095 - i * 0.0006, 0.0024, 6, 16), M.copper, x, 0.081 + i * 0.0085, z, Math.PI / 2);
      add(new THREE.SphereGeometry(0.0105, 16, 12), M.chrome, x, 0.132, z);
    }
    // Wires from the plate down into the bricks.
    const wire = (mat, pts) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 18, 0.0032, 7), mat, 0, 0, 0);
    wire(M.red, [[-0.02, 0.08, -0.05], [-0.03, 0.098, -0.082], [-0.06, 0.082, -0.106], [-0.09, 0.04, -0.103], [-0.1, 0.03, -0.09]]);
    wire(M.blue, [[0.02, 0.08, -0.05], [0.025, 0.1, -0.08], [0.0, 0.085, -0.108], [0.0, 0.04, -0.103], [0.0, 0.03, -0.09]]);
    wire(M.red, [[0.05, 0.08, -0.05], [0.06, 0.1, -0.082], [0.09, 0.082, -0.106], [0.104, 0.04, -0.103], [0.104, 0.03, -0.09]]);
    RH.models.compact(kit, body);
    // The screen's two faces: '/tp' with a cursor, and what it says once it is down.
    const face = (line, small, ink) => {
      const c = RH.art.canvas(256, 144), g = c.getContext('2d');
      g.fillStyle = '#04121c'; g.fillRect(0, 0, 256, 144);
      g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'center';
      g.font = '900 86px monospace'; g.fillText(line, 128, 62);
      g.font = '700 26px monospace'; g.fillText(small, 128, 122);
      g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < 144; y += 6) g.fillRect(0, y, 256, 2);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    S = {
      body, idle: face('/tp', 'READY', '#57d8ff'), down: face('/tp', 'SET', '#6dff9c'),
      dome: new THREE.SphereGeometry(0.036, 28, 12, 0, TAU, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 0, 0), stem: new THREE.CylinderGeometry(0.036, 0.036, 0.012, 28),
      face: new THREE.PlaneGeometry(0.07, 0.04),
    };
    shared.set(kit, S);
    return S;
  }

  // bolts: how many arcs jump about on it.
  function build(kit, bolts) {
    const { THREE } = kit, S = parts(kit), g = new THREE.Group();
    g.add(S.body.clone());
    const cap = new THREE.MeshStandardMaterial({ color: 0xe0241a, roughness: 0.28, metalness: 0, emissive: 0xff2a14, emissiveIntensity: 0.5 });
    const btn = new THREE.Group(), dome = new THREE.Mesh(S.dome, cap), stem = new THREE.Mesh(S.stem, cap);
    dome.position.y = 0.006; btn.add(dome, stem); btn.position.set(-0.036, 0.098, 0.008);
    g.add(btn);
    const lcd = new THREE.MeshBasicMaterial({ map: S.idle, toneMapped: false }), screen = new THREE.Mesh(S.face, lcd);
    screen.position.set(0.056, 0.0985, 0.0145); screen.rotation.x = -Math.PI / 2 + 0.32;
    g.add(screen);
    const glowMat = new THREE.SpriteMaterial({ map: kit.texture(RH.art.puff(false)), color: BLUE, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });
    const glow = new THREE.Sprite(glowMat);
    glow.position.y = 0.11; glow.scale.set(0.42, 0.3, 1);
    g.add(glow);
    const arcs = Array.from({ length: bolts }, (_, i) => { const b = bolt(THREE, 0.0011); b.wait = i * 0.12; b.life = 0; g.add(b.group); return b; });
    let t = rnd(0, 9), lit = 0;
    const st = { down: 0, press: 0, wild: 1, ground: false };
    // Between two coils, from a coil down the side, or (lying on a floor) out over the ground.
    const aim = (b) => {
      const a = POST[Math.floor(Math.random() * 4)], how = Math.random();
      b.from = [a[0], TIP - 0.01, a[1]];
      if (how < 0.55) { let c; do c = POST[Math.floor(Math.random() * 4)]; while (c === a); b.to = [c[0], TIP - 0.01, c[1]]; b.jag = 0.2; }
      else if (how < 0.75 || !st.ground) { b.to = [a[0] * 1.38 + rnd(-0.02, 0.02), rnd(0.01, 0.05), a[1] * 1.6 + rnd(-0.03, 0.03)]; b.jag = 0.26; }
      else { const d = Math.atan2(a[1], a[0]) + rnd(-0.6, 0.6), r = rnd(0.28, 0.46); b.to = [Math.cos(d) * r, 0.006, Math.sin(d) * r]; b.jag = 0.17; }
    };
    g.userData.solid = g.children[0];
    g.userData.state = st;
    g.userData.tick = (dt) => {
      dt = dt || 0; t += dt;
      lit *= Math.exp(-dt * 12);
      for (const b of arcs) {
        if (b.life <= 0) {
          b.wait -= dt * st.wild;
          if (b.wait > 0) continue;
          b.life = rnd(0.1, 0.3); b.t = 0; b.next = 0; aim(b);
        }
        b.t += dt; b.next -= dt;
        if (b.next <= 0) { b.next = rnd(0.03, 0.06); b.build(...b.from, ...b.to, b.jag, 2); b.lit = rnd(0.6, 1); lit = Math.max(lit, b.lit); }
        const k = b.t / b.life;
        b.power(k >= 1 ? 0 : b.lit * (1 - k * k));
        if (k >= 1) { b.life = 0; b.wait = rnd(0.03, 0.4); }
      }
      // Pressed it stays in and turns green; waiting it breathes red.
      const down = Math.max(st.down, st.press);
      btn.position.y = 0.098 - 0.011 * down;
      cap.color.setHex(st.down > 0.5 ? 0x25b45a : 0xe0241a); cap.emissive.setHex(st.down > 0.5 ? 0x2cff7a : 0xff2a14);
      cap.emissiveIntensity = st.down > 0.5 ? 0.55 + 0.35 * Math.sin(t * 5) : 0.45 + 0.35 * Math.sin(t * 3.2) + 1.2 * st.press;
      const face = st.down > 0.5 ? S.down : S.idle;
      if (lcd.map !== face) lcd.map = face;
      glowMat.opacity = 0.14 + 0.34 * lit;
    };
    g.userData.tick(0);
    return g;
  }

  // On its pad: tipped towards whoever looks at it, or all there is to see is the side of three bricks.
  function model(kit) {
    const g = new kit.THREE.Group(), tip = build(kit, 4);
    tip.scale.setScalar(2); tip.rotation.x = 0.5;
    g.add(tip);
    g.userData.solid = tip.userData.solid;
    g.userData.tick = tip.userData.tick;
    return g;
  }

  // ---- the one lying on the floor ----
  class Beacon {
    constructor(view, id) {
      const { THREE } = view, col = new THREE.Color(RH.TEAM[id].main);
      this.g = new THREE.Group();
      this.box = build(view.gear, 4);
      this.box.scale.setScalar(1.35);
      this.box.userData.state.down = 1; this.box.userData.state.ground = true;
      this.g.add(this.box);
      // A ring in its owner's colour, and one that keeps running out from it.
      const ring = (a, b) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; this.g.add(m); return m; };
      this.ring = ring(0.37, 0.4); this.wave = ring(0.96, 1);
      this.t = 0; this.on = false;
    }
    step(view, b, dt) {
      const M = RH.M;
      if (!this.on) { this.on = true; this.t = 0; this.x = b.x * M; this.y = b.z * M; this.z = b.y * M; this.yaw = -(b.aim || 0) - Math.PI / 2; view.scene.add(this.g); }
      this.t += dt;
      // Snapshots come in steps: it eases along with them.
      const k = 1 - Math.exp(-dt * 25);
      this.x += (b.x * M - this.x) * k; this.y += (b.z * M - this.y) * k; this.z += (b.y * M - this.z) * k;
      this.g.position.set(this.x, this.y, this.z);
      this.g.rotation.x = b.up ? Math.PI : 0;
      this.box.rotation.y = this.yaw;
      // It lands with a squash, and is wilder for a moment.
      const s = this.t < 0.35 ? Math.sin((this.t / 0.35) * Math.PI * 2) * 0.16 * (1 - this.t / 0.35) : 0;
      this.box.scale.set(1.35 * (1 + s), 1.35 * (1 - s), 1.35 * (1 + s));
      this.box.userData.state.wild = this.t < 0.8 ? 5 : 1.3;
      this.box.userData.tick(dt);
      const w = (this.t * 0.6) % 1, r = 0.4 + 0.5 * w;
      this.wave.scale.set(r, r, 1); this.wave.material.opacity = 0.45 * (1 - w);
      this.ring.material.opacity = 0.5 + 0.2 * Math.sin(this.t * 4);
    }
    off(view) { if (this.on) { this.on = false; view.scene.remove(this.g); } }
  }

  // ---- lightning round a body, at either end of a trip ----
  class Zap {
    constructor(view) {
      const { THREE } = view;
      this.g = new THREE.Group(); this.free = true;
      this.main = [0, 1].map((i) => { const b = bolt(THREE, i ? 0.014 : 0.026); this.g.add(b.group); return b; });
      this.arcs = [0, 1, 2, 3, 4].map(() => { const b = bolt(THREE, 0.007); this.g.add(b.group); return b; });
    }
    start(view, e, own) {
      const M = RH.M, s = e.up ? -1 : 1, x = e.x * M, y = e.z * M, z = e.y * M, fx = view.fx, into = e.type === 'tpin';
      this.free = false; this.t = 0; this.next = 0; this.own = own;
      this.g.position.set(x, y, z); this.g.scale.y = s;
      view.scene.add(this.g);
      // (over: how the effects are told that something is on the slab. Here up and down are worked out already.)
      fx.over = 0;
      fx.light(x, y + 1.1 * s, z, 0x7fd8ff, own ? 40 : 160, 0.35);
      if (!own) { fx.sprite(x, y + 0.95 * s, z, 0xc8f0ff, 1.1, 3.2, 0.16); fx.sprite(x, y + 0.9 * s, z, DEEP, 0.9, 3.2, 0.4, 0.7); }
      for (let i = 0; i < 34; i++) { const a = Math.random() * TAU, v = rnd(1.5, 6), h = rnd(0.1, 1.7); fx.sparks.add(x + Math.cos(a) * 0.3, y + h * s, z + Math.sin(a) * 0.3, Math.cos(a) * v, rnd(-1, 4) * s, Math.sin(a) * v, { color: i % 3 ? BLUE : 0xffffff, life: rnd(0.2, 0.55), len: 0.025, gravity: 9 * s }); }
      // Gathered in where it leaves from, thrown out where it arrives.
      for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, h = rnd(0.1, 1.8), r = into ? 0.2 : 1.1, v = into ? rnd(1, 3) : -rnd(1.6, 2.8); fx.glows.add(x + Math.cos(a) * r, y + h * s, z + Math.sin(a) * r, Math.cos(a) * v, rnd(-0.3, 0.6) * s, Math.sin(a) * v, { color: i % 3 ? BLUE : 0xffffff, size: 0.075, end: 0.01, life: rnd(0.25, 0.45) }); }
      fx.wave(x, y + 0.05 * s, z, into ? 2.4 : 1.5, 0.35, null, BLUE);
    }
    step(view, dt) {
      this.t += dt; this.next -= dt;
      const k = this.t / 0.5;
      if (k >= 1) { this.stop(view); return; }
      if (this.next <= 0) {
        this.next = 0.04;
        for (const b of this.main) b.build(rnd(-0.25, 0.25), 2.5, rnd(-0.25, 0.25), rnd(-0.1, 0.1), 0.02, rnd(-0.1, 0.1), 0.11);
        for (const b of this.arcs) { const a = rnd(0, TAU), c = a + rnd(1.2, 3.4), y = rnd(0.1, 1.7), r = 0.42; b.build(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(c) * r, clamp(y + rnd(-0.7, 0.7), 0.05, 1.8), Math.sin(c) * r, 0.2, 2); }
      }
      // Not in the eyes of whoever stands in it.
      const see = this.own ? 0 : 1;
      for (const b of this.main) b.power(see * (k < 0.5 ? 1 - k : 0));
      for (const b of this.arcs) b.power(see * rnd(0.3, 1) * (1 - k));
    }
    stop(view) { view.scene.remove(this.g); this.free = true; for (const b of this.main.concat(this.arcs)) b.power(0); }
  }

  RH.tpView = function (view, game, dt) {
    let V = view.tps;
    if (!V || V.scene !== view.scene) V = view.tps = { scene: view.scene, list: [], zaps: [] };
    game.players.forEach((p, i) => {
      const b = !view.showcase && game.tpOf ? game.tpOf(i) : null;
      if (b) (V.list[i] || (V.list[i] = new Beacon(view, i))).step(view, b, dt); else if (V.list[i]) V.list[i].off(view);
    });
    // (A seat that is not in this match any more.)
    for (let i = game.players.length; i < V.list.length; i++) if (V.list[i]) V.list[i].off(view);
    for (const e of game.events) {
      if (e.type === 'tpin' || e.type === 'tpout') {
        let z = V.zaps.find((q) => q.free);
        if (!z) V.zaps.push(z = new Zap(view));
        z.start(view, e, e.type === 'tpin' && view.ownStorm === e.id);
      } else if (e.type === 'tpoff') {
        const s = e.up ? -1 : 1;
        view.fx.over = 0;
        for (let i = 0; i < 18; i++) { const a = Math.random() * TAU, v = rnd(0.6, 2.4); view.fx.sparks.add(e.x * RH.M, (e.z + 5 * s) * RH.M, e.y * RH.M, Math.cos(a) * v, rnd(0.5, 3) * s, Math.sin(a) * v, { color: BLUE, life: rnd(0.2, 0.5), len: 0.02, gravity: 9 * s }); }
      }
      // The free hand comes up with it.
      if (e.type === 'tpset' || e.type === 'tpin') { const eye = view.eyes[e.id]; if (eye) { eye.tpT = 0; eye.tpDown = e.type === 'tpin'; } }
    }
    for (const z of V.zaps) if (!z.free) z.step(view, dt);
  };

  // First person: the free hand brings it up, the thumb goes down on the button, and it drops out of view again. Coming
  // back it is already up and pressed. The gun stays in the other hand and works as it did.
  const LEN = 0.62;
  RH.tpHand = function (view, eye, p, dt) {
    const T = eye.tpT, on = T !== undefined && T < LEN && p.alive && !(p.ladder >= 0) && !p.swim && !(p.veh >= 0) && !eye.scoped;
    const gun = eye.guns[eye.make].userData.support;
    if (!on) {
      if (eye.tpHand && eye.tpHand.visible) { eye.tpHand.visible = false; if (eye.tpGun) eye.tpGun.visible = true; eye.tpGun = null; }
      eye.tpT = LEN;
      return;
    }
    if (!eye.tpHand) {
      const g = (eye.tpHand = new view.THREE.Group()), box = (eye.tpBox = build(view.gear, 3));
      box.scale.setScalar(0.42); box.rotation.set(0.7, 0.22, 0);
      const arm = (eye.tpArm = RH.models.sleeve(view.gear, eye.id, 'cup', view.kindOf(eye.id)));
      arm.position.set(0.004, -0.04, 0.036); arm.rotation.set(0.35, Math.PI / 2 + 0.25, 0); arm.scale.setScalar(0.86);
      g.add(box, arm);
      eye.vm.add(g);
    }
    // Whoever this seat has become since.
    if (T === 0) RH.models.sleeve(view.gear, eye.id, 'cup', view.kindOf(eye.id), eye.tpArm);
    // The hand on the gun is this one.
    if (eye.tpGun !== gun) { if (eye.tpGun) eye.tpGun.visible = true; eye.tpGun = gun; gun.visible = false; }
    eye.tpT = T + dt;
    const k = T / LEN, up = (eye.tpDown ? 1 : ease(clamp(k / 0.28, 0, 1))) * (1 - ease(clamp((k - 0.62) / 0.38, 0, 1)));
    const push = clamp(1 - Math.abs(k - (eye.tpDown ? 0.05 : 0.42)) / 0.2, 0, 1), st = eye.tpBox.userData.state;
    st.press = push; st.down = eye.tpDown || k < 0.42 ? 0 : 1; st.wild = 4;
    eye.tpBox.userData.tick(dt);
    eye.tpHand.position.set(-0.095, -0.118 - 0.3 * (1 - up) - 0.008 * push, -0.4);
    eye.tpHand.rotation.set(0.5 * (1 - up), 0, 0.12 * (1 - up));
    eye.tpHand.visible = true;
  };

  RH.tp = { model, build };

  // ---- sounds ----
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    const crackle = (s, v, pan, dl, n, over) => { for (let i = 0; i < n; i++) s.hiss(0.16 * v, 0.03, 2600 + Math.random() * 4200, 'bandpass', pan, 3, dl + Math.random() * over); };
    const LS = {
      tpset(v, pan, dl) { this.tone(0.3 * v, 0.05, 190, 90, 'square', pan, dl); this.hiss(0.2 * v, 0.03, 2400, 'bandpass', pan, 2, dl); this.tone(0.11 * v, 0.1, 660, 660, 'sine', pan, dl + 0.09); this.tone(0.11 * v, 0.16, 990, 990, 'sine', pan, dl + 0.19); crackle(this, v, pan, dl + 0.08, 6, 0.35); },
      tpout(v, pan, dl) { this.wet = 0.3; this.tone(0.26 * v, 0.2, 260, 1900, 'sawtooth', pan, dl); this.hiss(0.4 * v, 0.16, 3800, 'bandpass', pan, 0.8, dl); crackle(this, v, pan, dl, 6, 0.2); },
      tpin(v, pan, dl) { this.wet = 0.45; this.hiss(0.7 * v, 0.06, 6500, 'lowpass', pan, 0, dl); this.tone(0.3 * v, 0.24, 1700, 110, 'sawtooth', pan, dl); this.tone(0.5 * v, 0.4, 110, 38, 'sine', pan, dl); crackle(this, v, pan, dl + 0.04, 9, 0.45); },
      tpoff(v, pan, dl) { this.tone(0.12 * v, 0.22, 520, 120, 'triangle', pan, dl); crackle(this, v * 0.7, pan, dl, 4, 0.2); },
      tpno(v, pan) { this.tone(0.07 * v, 0.07, 240, 200, 'square', pan); this.tone(0.06 * v, 0.09, 180, 150, 'square', pan, 0.09); },
    };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !this.on || !game) return;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const e of events) {
        const fn = LS[e.type];
        if (!fn || (e.type === 'tpno' && ids && !ids.includes(e.id))) continue;
        // Your own trip is heard once, where you come out.
        if (e.type === 'tpout' && ear && e.id === ear.id) continue;
        let v = quiet ? 0.2 : 1, pan = 0, dl = 0;
        this.mf = 0; this.wet = 0.15;
        if (ear && e.id !== ear.id) { const s = RH.spatial(e, ear, RH.audioRange.loud, null, false); v *= s.gain; pan = s.pan; dl = s.delay; this.mf = s.mf; }
        if (v > 0) fn.call(this, v, pan, dl, e);
      }
    };
  }

  // ---- HUD ----
  if (RH.Hud) {
    const H = RH.Hud.prototype, consume = H.consume, update = H.update;
    const NO = { veh: 'get out first', busy: 'not now', floor: 'no floor here', blocked: 'something is in the way' };
    H.consume = function (game, names) {
      consume.call(this, game, names);
      for (const e of game.events) for (const pane of this.panes) {
        if (e.id !== pane.id || !/^tp/.test(e.type)) continue;
        const say = (t, s) => { pane.toast = t; pane.toastT = s; pane.toastFor = t; pane.toastTier = RH.rarityOf('tp'); };
        if (e.type === 'tpset') say(`/tp set  ·  ${pane.tpKey} takes you back`, 1.6);
        else if (e.type === 'tpin') { pane.warp = 1; say(e.left > 0 ? `/tp  ·  ${e.left} left` : '/tp  ·  used up', 1.4); }
        else if (e.type === 'tpoff' && e.lost) say('/tp fell off the map  ·  set it again', 1.8);
        else if (e.type === 'tpno') say(`/tp  ·  ${NO[e.why] || `ready in ${Math.max(1, Math.ceil(e.left))}s`}`, 1.2);
      }
    };
    H.update = function (game, view, dt) {
      update.call(this, game, view, dt);
      for (const pane of this.panes) {
        const me = game.players[pane.id], on = !!(me.alive && me.tp > 0), b = game.tpOf ? game.tpOf(pane.id) : null, t = pane.tpEl;
        t.box.classList.toggle('on', on);
        if (on) {
          t.box.classList.toggle('set', !!b);
          t.pips.forEach((q, i) => q.classList.toggle('spent', i >= me.tp));
          const wait = me.tpCd || 0;
          // How far off it is, and on Plumb which way its floor is.
          const line = b ? `back ${Math.round(Math.hypot(b.x - me.x, b.y - me.y, b.z - me.z) / 40)} m${game.plumb ? (b.up ? ' ▲' : ' ▼') : ''}` : wait > 0 ? `${Math.ceil(wait)}s` : 'set';
          const say = `/tp · ${pane.tpKey === 'T' ? 'T ' : ''}${line}`;
          if (t.was !== say) { t.was = say; t.txt.textContent = say; }
        }
        if (!(pane.warp > 0) && !pane.warpEl) continue;
        if (!pane.warpEl) { pane.warpEl = document.createElement('div'); pane.warpEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5;background:radial-gradient(circle at 50% 50%, rgba(214,244,255,.55) 0%, rgba(90,200,255,.6) 45%, rgba(20,60,210,.85) 100%)'; pane.node.appendChild(pane.warpEl); }
        pane.warp = Math.max(0, pane.warp - dt * 2.6);
        pane.warpEl.style.opacity = (pane.warp * pane.warp * 0.85).toFixed(2);
      }
    };
    // The minimap: where it lies, pulled back on to the frame when that is further off.
    if (RH.Hud.layers) RH.Hud.layers.push(function (pane, game, me, g) {
      const b = game.tpOf ? game.tpOf(pane.id) : null;
      if (!b) return;
      const P = this.mapXY(pane, b.x, b.y), edge = this.mapEdge(P, 8);
      g.save();
      g.translate(P.x, P.y);
      // Faint when it is on the other plate.
      g.globalAlpha = game.plumb && b.up !== (me.inv || 0) ? 0.5 : 1;
      g.strokeStyle = '#06131c'; g.fillStyle = '#4fd0ff'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(1.5, -7); g.lineTo(-5, 1); g.lineTo(-0.5, 1); g.lineTo(-1.5, 7); g.lineTo(5, -1); g.lineTo(0.5, -1); g.closePath(); g.stroke(); g.fill();
      if (!edge) { g.strokeStyle = '#4fd0ff'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 8.5 + Math.sin(game.time * 4), 0, TAU); g.stroke(); }
      g.restore();
    });
  }
})(globalThis.RH = globalThis.RH || {});
