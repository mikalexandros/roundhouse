// Smile Dog, the part you see and hear: the dog itself (a husky, dark cap and back, white face and
// chest, a far too wide human grin full of teeth and red gum, round pale staring eyes with pin-prick
// pupils, all of it washed in a sick orange-red glow), its pad model, the dogs in the world, the
// jumpscare when it gets you (the grinning face fills the screen, a shriek, the view shakes), the
// red drip while you bleed, and its sounds. Everything is drawn here, no image files.
// The dog's behaviour lives in src/smile.js.
(function (RH) {
  'use strict';
  const M = 1 / 40;
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------- the dog ----------
  // Facing +x, feet on y = 0, about 0.8 m nose to tail. Fur is painted per vertex from the unit
  // shape (before scaling), so the husky mask follows the head however it is squashed.
  // Linear colour: the dark coat has to be very low to read as near-black on screen.
  const DARK = [0.022, 0.02, 0.022], GREY = [0.09, 0.085, 0.088], WHITE = [0.86, 0.82, 0.76];
  function build(kit, opts) {
    const { THREE } = kit;
    const o = opts || {};
    const g = new THREE.Group();
    // A touch of orange-red in everything, as if lit from below by something wrong.
    const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
    const gum = new THREE.MeshStandardMaterial({ color: 0xc0142a, roughness: 0.35, emissive: 0x6a0610, emissiveIntensity: 0.7 });
    const maw = new THREE.MeshStandardMaterial({ color: 0x4a0408, roughness: 0.5, emissive: 0x2a0204, emissiveIntensity: 0.6 });
    const tooth = new THREE.MeshStandardMaterial({ color: 0xf4eedc, roughness: 0.3, emissive: 0x5a5040, emissiveIntensity: 0.5 });
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xcfc8a0 });
    const pupilM = new THREE.MeshBasicMaterial({ color: 0x050303 });
    const rimM = new THREE.MeshBasicMaterial({ color: 0x5a120c });
    const noseM = new THREE.MeshStandardMaterial({ color: 0x0c0a0a, roughness: 0.3 });
    const pinkM = new THREE.MeshStandardMaterial({ color: 0x9a5050, roughness: 0.8, emissive: 0x401010 });
    const paint = (geo, fn) => {
      const pos = geo.attributes.position, c = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const col = fn(pos.getX(i), pos.getY(i), pos.getZ(i));
        // A little noise in the coat so it reads as fur, not plastic.
        const n = 0.92 + Math.random() * 0.12;
        c[i * 3] = col[0] * n; c[i * 3 + 1] = col[1] * n; c[i * 3 + 2] = col[2] * n;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return geo;
    };
    const blob = (fn, sx, sy, sz, x, y, z, parent, seg) => {
      const geo = paint(new THREE.SphereGeometry(1, seg || 20, Math.round((seg || 20) * 0.75)), fn);
      const m = new THREE.Mesh(geo, fur);
      m.scale.set(sx, sy, sz); m.position.set(x, y, z);
      (parent || g).add(m);
      return m;
    };
    const pivot = (x, y, z, parent) => { const q = new THREE.Group(); q.position.set(x, y, z); (parent || g).add(q); return q; };

    // Body: dark saddle, white belly and chest.
    const root = pivot(0, -0.07, 0);
    const body = pivot(0, 0, 0, root);
    blob((x, y, z) => (y > -0.35 + 0.25 * x ? DARK : y > -0.55 ? GREY : WHITE), 0.3, 0.17, 0.16, -0.04, 0.42, 0, body);
    // Chest ruff: white.
    blob((x, y) => (y > 0.35 && x < 0.5 ? DARK : WHITE), 0.15, 0.17, 0.16, 0.18, 0.43, 0, body);
    // Ruff: a thick collar of fur round the neck, dark behind, white under the jaw.
    blob((x, y) => (x > 0.35 && y < 0.3 ? WHITE : DARK), 0.13, 0.15, 0.17, 0.24, 0.55, 0, body);
    // Neck: dark behind, white in front.
    const neck = pivot(0.2, 0.52, 0, body);
    blob((x) => (x > 0.3 ? WHITE : DARK), 0.12, 0.15, 0.12, 0.03, 0.05, 0, neck);

    // Head.
    const head = pivot(0.11, 0.14, 0, neck);
    // Skull: the husky mask. Dark cap and widow's peak down the brow; white round the eyes, cheeks and jaw.
    blob((x, y, z) => {
      if (x < -0.35) return DARK;
      if (y > 0.55) return DARK;
      if (Math.abs(z) < 0.2 && y > -0.05 && x > 0.2) return GREY; // the peak between the eyes
      if (y > 0.25 && Math.abs(z) > 0.55 && x > 0.1 && x < 0.55) return WHITE; // white brows
      if (x > 0.15 || y < -0.1) return WHITE;
      return DARK;
    }, 0.14, 0.13, 0.135, 0, 0, 0, head, 28);
    // Cheeks puffed out wide to make room for the grin.
    for (const s of [-1, 1]) blob(() => WHITE, 0.08, 0.07, 0.07, 0.07, -0.05, s * 0.075, head);
    // Muzzle.
    blob((x, y) => (y > 0.55 && x < 0.3 ? GREY : WHITE), 0.145, 0.072, 0.08, 0.14, -0.035, 0, head);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), noseM);
    nose.scale.set(0.9, 0.75, 1.15); nose.position.set(0.275, -0.002, 0);
    head.add(nose);
    // Ears: tall, pointed, pink inside.
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(paint(new THREE.ConeGeometry(0.052, 0.18, 4, 1), () => DARK), fur);
      ear.position.set(-0.03, 0.17, s * 0.075); ear.rotation.set(s * -0.18, 0.78, s * -0.08);
      head.add(ear);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 4, 1), pinkM);
      inner.position.set(0.012, -0.012, 0); ear.add(inner);
    }
    // Eyes: huge, round, pale, wide open; tiny pupils that never move off you.
    const eyes = [];
    for (const s of [-1, 1]) {
      const e = pivot(0.11, 0.045, s * 0.068, head);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0035, 6, 24), rimM);
      rim.rotation.y = Math.PI / 2 - s * 0.45; e.add(rim);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.041, 20, 14), eyeM);
      ball.scale.set(0.85, 1, 1); ball.position.x = 0.006; e.add(ball);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 10, 8), pupilM);
      pupil.position.set(0.041, 0.002, -s * 0.004); e.add(pupil);
      e.rotation.y = -s * 0.45;
      eyes.push({ e, pupil });
    }

    // The grin: an arc along the lower face, curling up and back into the cheeks, much wider than
    // a dog's mouth should go. Upper teeth on the head, lower teeth on a jaw that drops open.
    const arc = (u, lift) => new THREE.Vector3(0.245 - 0.2 * u * u, -0.065 + 0.075 * u * u + lift, 0.15 * u);
    const curve = (lift, k) => new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => arc((i / 8 * 2 - 1) * k, lift)));
    const mouth = pivot(0, 0, 0, head);
    const back = new THREE.Mesh(new THREE.TubeGeometry(curve(-0.012, 1), 40, 0.03, 8, false), maw);
    back.scale.set(0.97, 1, 1); mouth.add(back);
    mouth.add(new THREE.Mesh(new THREE.TubeGeometry(curve(0.014, 1.02), 40, 0.016, 8, false), gum));
    const jaw = pivot(0.1, -0.03, 0, head); // hinge near the cheeks
    const jawIn = pivot(-0.1, 0.03, 0, jaw);
    jawIn.add(new THREE.Mesh(new THREE.TubeGeometry(curve(-0.038, 1.02), 40, 0.016, 8, false), gum));
    blob(() => WHITE, 0.12, 0.032, 0.085, 0.13, -0.085, 0, jawIn);
    const toothGeo = new THREE.BoxGeometry(0.008, 0.026, 0.015);
    const teeth = (n, lift, down, parent) => {
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n * 2 - 1, p = arc(u * 0.98, lift);
        const t = new THREE.Mesh(toothGeo, tooth);
        // Square-ish human teeth in front, longer and sharper toward the corners.
        const big = 1 + 0.25 * (1 - Math.abs(u));
        t.scale.set(1, big * (0.95 - 0.2 * Math.abs(u)), big);
        t.position.copy(p).add(new THREE.Vector3(0.012, down ? 0.013 : -0.013, 0));
        t.rotation.y = Math.atan2(-0.135, 0.26 * u) + Math.PI / 2;
        parent.add(t);
      }
    };
    teeth(19, 0.014, false, mouth);
    teeth(17, -0.038, true, jawIn);

    // Legs: dark at the top, white socks.
    const legs = [];
    for (const [x, s] of [[0.17, -1], [0.17, 1], [-0.2, -1], [-0.2, 1]]) {
      const hip = pivot(x, 0.4, s * 0.095, body);
      const leg = new THREE.Mesh(paint(new THREE.CylinderGeometry(0.055, 0.04, 0.34, 10, 6), (px, py, pz) => (py > -0.06 && pz * s > -0.01 ? DARK : py > 0.08 ? GREY : WHITE)), fur);
      leg.position.y = -0.17; hip.add(leg);
      if (x < 0) { leg.rotation.z = 0.18; leg.position.x = 0.03; }
      const paw = blob(() => WHITE, 0.055, 0.03, 0.048, 0.02, -0.33, 0, hip);
      legs.push({ hip, front: x > 0, side: s, paw });
    }
    // Tail: curled up over the back.
    const tailPivot = pivot(-0.32, 0.5, 0, body);
    const tailCurve = new THREE.CatmullRomCurve3([[0, 0, 0], [-0.08, 0.1, 0], [-0.04, 0.22, 0.02], [0.08, 0.24, 0.03], [0.12, 0.17, 0.02]].map((a) => new THREE.Vector3(...a)));
    const tail = new THREE.Mesh(paint(new THREE.TubeGeometry(tailCurve, 20, 0.045, 8, false), (x, y) => (y > 0.2 ? WHITE : DARK)), fur);
    tailPivot.add(tail);

    // The sick glow round the head and over the body.
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.texture(RH.art.puff(false)), color: 0xff3a10, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(1.1, 1.1, 1); glow.position.set(0.3, 0.6, 0); glow.material.opacity = 0.35;
    g.add(glow);
    const glow2 = new THREE.Sprite(glow.material.clone());
    glow2.material.opacity = 0.25; glow2.scale.set(1.6, 1.1, 1); glow2.position.set(0, 0.45, 0);
    g.add(glow2);
    // A beacon instead of a real light (adding lights recompiles every shader in the scene):
    // a wide faint halo that reads from across the map, and two eye glints.
    if (o.light) {
      const halo = new THREE.Sprite(glow.material.clone());
      halo.material.opacity = 0.22; halo.scale.set(2.6, 2.2, 1); halo.position.set(0.1, 0.5, 0);
      g.add(halo);
      for (const E of eyes) {
        const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow.material.map, color: 0xffd8a0, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
        gl.scale.set(0.09, 0.09, 1); gl.position.x = 0.05; E.e.add(gl);
      }
    }
    for (const m of [g]) m.traverse((q) => { if (q.isMesh) { q.castShadow = !o.noShadow; } });

    // Pose: run is the stride phase (0..1), speed 0..1, leap 0..1 through a lunge, open 0..1 the jaw.
    let t = rnd(0, 10);
    const pose = (dt, s) => {
      t += dt;
      const sp = s.speed || 0, leap = s.leap || 0, ph = (s.run || 0) * TAU;
      const sit = s.sit || 0;
      // Legs: a trot (diagonal pairs) at speed, stretched out front and back in the leap.
      for (const L of legs) {
        const pair = L.front === (L.side > 0) ? 0 : Math.PI;
        let a = Math.sin(ph + pair) * 0.75 * sp;
        if (leap > 0) a = L.front ? -1.1 * leap : 0.95 * leap;
        if (sit > 0) a = L.front ? -0.38 * sit : 1.05 * sit;
        L.hip.rotation.z = a;
      }
      body.position.y = Math.abs(Math.sin(ph)) * 0.03 * sp - 0.12 * sit + 0.06 * leap;
      body.rotation.z = (leap > 0 ? -0.25 * Math.sin(leap * Math.PI) : 0) + 0.38 * sit;
      body.position.x = -0.08 * sit;
      // Head: low and forward on the hunt; at rest it tilts slowly, too far, and stares.
      const tilt = Math.sin(t * 0.7) * 0.35 * (1 - sp) * (1 - leap);
      neck.rotation.z = -0.15 * sp + 0.3 * leap - 0.38 * sit;
      head.rotation.x = tilt + Math.sin(t * 13) * 0.04 * leap;
      head.rotation.z = 0.05 * Math.sin(t * 1.3) + 0.2 * leap;
      // The jaw hangs open in that smile; wide open in the leap.
      const open = clamp((s.open != null ? s.open : 0.15) + 0.85 * Math.sin(Math.min(1, leap * 1.4) * Math.PI * 0.5), 0, 1);
      jaw.rotation.z = -0.55 * open;
      tailPivot.rotation.x = Math.sin(t * (2 + 9 * sp)) * 0.25;
      for (const E of eyes) E.pupil.scale.setScalar(1 - 0.35 * leap);
      glow.material.opacity = 0.3 + 0.1 * Math.sin(t * 5.1) + 0.3 * leap;
    };
    g.userData.pose = pose;
    g.userData.glow = [glow, glow2];
    pose(0, { speed: 0 });
    return g;
  }

  // On its pad: sitting, grinning, staring at whoever comes near.
  function pickupModel(kit) {
    const holder = new kit.THREE.Group();
    const dog = build(kit, { noShadow: true });
    dog.scale.setScalar(0.9);
    dog.position.set(-0.05, -0.62, 0);
    holder.add(dog);
    holder.userData.muzzle = 0;
    holder.userData.animate = (dt) => { dog.rotation.y += dt * 0.7; dog.userData.pose(dt, { sit: 1, open: 0.45 }); };
    return holder;
  }

  // ---------- the dogs in the world ----------
  class SmileFx {
    constructor(fx) {
      this.fx = fx; this.THREE = fx.THREE; this.scene = fx.scene; this.kit = fx.kit;
      this.dogs = new Map();
    }
    update(game, dt) {
      const fx = this.fx, seen = new Set();
      for (const e of game.events) {
        const x = (e.x || 0) * M, y = (e.z || 0) * M + 0.3, z = (e.y || 0) * M;
        if (e.type === 'smile') {
          // Arrives out of a burst of red smoke.
          fx.burst(fx.smoke, x, y, z, 16, 1.4, { color: 0x6a1008, size: 0.2, end: 0.7, life: 0.8, alpha: 0.6, drag: 3, soft: true });
          fx.burst(fx.glows, x, y + 0.2, z, 18, 2, { color: 0xff4a1a, size: 0.06, life: 0.5, drag: 2 });
        } else if (e.type === 'smilegone') {
          fx.burst(fx.smoke, x, y, z, 24, 1.8, { color: 0x3a0604, size: 0.25, end: 0.9, life: 1.1, alpha: 0.7, drag: 2.5, soft: true });
          fx.burst(fx.glows, x, y + 0.3, z, 26, 2.6, { color: 0xff3a10, size: 0.07, life: 0.7, drag: 1.5 });
        } else if (e.type === 'smilebite') {
          fx.burst(fx.smoke, x, y, z, 14, 2.6, { color: 0x7a0606, size: 0.07, end: 0.03, life: 0.6, gravity: 9, floor: true }, e.dx, 0, e.dy);
          fx.burst(fx.glows, x, y, z, 10, 2, { color: 0xff5020, size: 0.05, life: 0.3, drag: 2 });
        } else if (e.type === 'hit' && e.weapon === 'bleed' && Math.random() < 0.8) {
          // Drops falling from the wound.
          for (let i = 0; i < 3; i++) fx.smoke.add(x + rnd(-0.12, 0.12), y - 0.2, z + rnd(-0.12, 0.12), rnd(-0.3, 0.3), rnd(-0.2, 0.3), rnd(-0.3, 0.3), { color: 0x6a0404, size: 0.04, end: 0.025, life: 0.7, gravity: 9, floor: true });
        }
      }
      for (const d of game.pets || []) {
        seen.add(d.id);
        let v = this.dogs.get(d.id);
        if (!v) {
          v = { root: build(this.kit, { light: true }), run: d.run || 0, yaw: d.yaw, x: d.x, y: d.y, z: d.z };
          this.scene.add(v.root);
          this.dogs.set(d.id, v);
        }
        // Smoothed between steps and snapshots.
        const k = Math.min(1, dt * 18);
        v.x += (d.x - v.x) * k; v.y += (d.y - v.y) * k; v.z += (d.z - v.z) * Math.min(1, dt * 30);
        v.yaw += RH.wrapAngle(d.yaw - v.yaw) * Math.min(1, dt * 12);
        v.root.position.set(v.x * M, v.z * M, v.y * M);
        v.root.rotation.y = -v.yaw;
        const speed = clamp(Math.hypot(d.vx, d.vy) / 360, 0, 1);
        v.run = (d.run || 0) / 46;
        const leap = d.state === 2 ? clamp(d.lungeT / 0.42, 0, 1) : 0;
        // The last seconds: it flickers.
        v.root.visible = d.t > 3 || Math.floor(d.t * 10) % 3 !== 0;
        v.root.userData.pose(dt, { speed: d.state === 2 ? 0 : speed, leap: leap > 0 ? Math.max(0.05, leap) : 0, run: v.run, open: d.target >= 0 ? 0.35 : 0.15 });
        if (Math.random() < dt * 6) fx.glows.add(v.x * M + rnd(-0.2, 0.2), v.z * M + rnd(0.3, 0.8), v.y * M + rnd(-0.2, 0.2), 0, rnd(0.1, 0.4), 0, { color: 0xff4010, size: 0.03, end: 0.005, life: 0.8 });
      }
      for (const [id, v] of this.dogs) if (!seen.has(id)) { this.scene.remove(v.root); this.dogs.delete(id); }
    }
  }

  // ---------- the face that fills the screen ----------
  // Drawn once onto a canvas, procedurally: dark husky cap, white face, eyes like saucers, and the grin.
  let faceCanvas = null;
  function face() {
    if (faceCanvas) return faceCanvas;
    const W = 640, H = 640, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    // Background: a dirty dark-red murk, lit from the middle.
    let gr = x.createRadialGradient(W / 2, H * 0.55, 20, W / 2, H * 0.55, W * 0.7);
    gr.addColorStop(0, '#5a1408'); gr.addColorStop(0.5, '#1a0504'); gr.addColorStop(1, '#050101');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    const fill = (col, f) => { x.beginPath(); f(); x.fillStyle = col; x.fill(); };
    // Ears.
    for (const s of [-1, 1]) {
      fill('#0c0a0b', () => { x.moveTo(W / 2 + s * 90, 170); x.lineTo(W / 2 + s * 230, -10); x.lineTo(W / 2 + s * 270, 210); x.closePath(); });
      fill('#2a1c1c', () => { x.moveTo(W / 2 + s * 130, 170); x.lineTo(W / 2 + s * 225, 40); x.lineTo(W / 2 + s * 245, 190); x.closePath(); });
    }
    // Head: dark cap.
    fill('#0f0d0e', () => x.ellipse(W / 2, 330, 260, 250, 0, 0, TAU));
    // White face: cheeks wide and low, a dark peak coming down between the eyes.
    fill('#ece8e0', () => {
      x.moveTo(W / 2, 250);
      x.bezierCurveTo(W / 2 - 40, 200, W / 2 - 120, 190, W / 2 - 170, 240);
      x.bezierCurveTo(W / 2 - 280, 330, W / 2 - 270, 520, W / 2, 600);
      x.bezierCurveTo(W / 2 + 270, 520, W / 2 + 280, 330, W / 2 + 170, 240);
      x.bezierCurveTo(W / 2 + 120, 190, W / 2 + 40, 200, W / 2, 250);
    });
    fill('#141112', () => { x.moveTo(W / 2 - 30, 150); x.lineTo(W / 2 + 30, 150); x.lineTo(W / 2 + 12, 330); x.lineTo(W / 2 - 12, 330); x.closePath(); });
    // Fur strokes.
    x.strokeStyle = 'rgba(90,80,80,.22)'; x.lineWidth = 1.5;
    for (let i = 0; i < 500; i++) {
      const a = Math.random() * TAU, r = Math.random() * 250, px = W / 2 + Math.cos(a) * r, py = 340 + Math.sin(a) * r * 0.95;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 10, py + Math.sin(a) * 10); x.stroke();
    }
    // Eyes: huge pale discs, red-rimmed, with pin-prick pupils.
    for (const s of [-1, 1]) {
      const ex = W / 2 + s * 110, ey = 285;
      fill('#2a0806', () => x.ellipse(ex, ey, 62, 59, 0, 0, TAU));
      gr = x.createRadialGradient(ex - 10, ey - 12, 4, ex, ey, 58);
      gr.addColorStop(0, '#f6f2d8'); gr.addColorStop(0.7, '#ddd4a8'); gr.addColorStop(1, '#a8946a');
      fill(gr, () => x.ellipse(ex, ey, 56, 54, 0, 0, TAU));
      x.strokeStyle = 'rgba(170,30,20,.5)'; x.lineWidth = 1;
      for (let i = 0; i < 9; i++) { const a = Math.random() * TAU; x.beginPath(); x.moveTo(ex + Math.cos(a) * 54, ey + Math.sin(a) * 52); x.quadraticCurveTo(ex + Math.cos(a + 0.3) * 35, ey + Math.sin(a + 0.3) * 35, ex + Math.cos(a) * 22, ey + Math.sin(a) * 22); x.stroke(); }
      fill('#050202', () => x.arc(ex + s * -4, ey + 2, 4, 0, TAU));
      fill('rgba(255,255,255,.9)', () => x.arc(ex - 18, ey - 18, 6, 0, TAU));
    }
    // Nose.
    fill('#0b0909', () => x.ellipse(W / 2, 390, 40, 26, 0, 0, TAU));
    fill('rgba(255,255,255,.25)', () => x.ellipse(W / 2 - 10, 382, 12, 6, -0.3, 0, TAU));
    // The grin: ear to ear, curling up at the corners, gums and two rows of human teeth.
    const mouth = (inset) => {
      x.moveTo(W / 2 - 230 + inset, 400);
      x.bezierCurveTo(W / 2 - 150, 560 - inset, W / 2 + 150, 560 - inset, W / 2 + 230 - inset, 400);
      x.bezierCurveTo(W / 2 + 140, 470 - inset * 0.3, W / 2 - 140, 470 - inset * 0.3, W / 2 - 230 + inset, 400);
    };
    fill('#a01020', () => mouth(0));
    fill('#3a0206', () => mouth(26));
    const bez = (t, a, b, c2, d) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c2 + t ** 3 * d;
    const row = (top, n) => {
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const px = bez(t, W / 2 - 215, W / 2 - 140, W / 2 + 140, W / 2 + 215);
        const py = top ? bez(t, 408, 470, 470, 408) + 2 : bez(t, 412, 545, 545, 412) - 4;
        const w = 22 * (0.65 + 0.5 * Math.sin(t * Math.PI)), h = 34 * (0.6 + 0.5 * Math.sin(t * Math.PI));
        // Square human teeth, packed edge to edge, dark gaps between them.
        x.beginPath();
        const ww = w * 1.05, hh = h * 0.95;
        if (top) x.rect(px - ww / 2, py, ww, hh); else x.rect(px - ww / 2, py - hh, ww, hh);
        const sh = (i % 3) * 6;
        x.fillStyle = `rgb(${242 - sh},${238 - sh},${222 - sh * 1.5})`; x.fill();
        x.strokeStyle = 'rgba(30,4,4,.85)'; x.lineWidth = 2.5; x.stroke();
      }
    };
    row(true, 17); row(false, 15);
    // The whole picture washed in orange-red, film grain and a hard vignette.
    x.globalCompositeOperation = 'multiply';
    x.fillStyle = 'rgba(255,215,195,.4)'; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'overlay';
    x.fillStyle = 'rgba(200,40,10,.12)'; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';
    const img = x.getImageData(0, 0, W, H), dta = img.data;
    for (let i = 0; i < dta.length; i += 4) { const n = (Math.random() - 0.5) * 55; dta[i] += n; dta[i + 1] += n; dta[i + 2] += n; }
    x.putImageData(img, 0, 0);
    gr = x.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W * 0.72);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.95)');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    faceCanvas = c;
    return c;
  }

  RH.smile = { build, pickupModel, face };
  RH.SmileFx = SmileFx;

  // Hook the dogs into the effects pass (src/fx.js).
  if (RH.Effects) {
    const F = RH.Effects.prototype, orig = F.update;
    F.update = function (game, dt) {
      orig.call(this, game, dt);
      if (this.kit) (this.smileFx || (this.smileFx = new SmileFx(this))).update(game, dt);
    };
  }

  // ---------- sound ----------
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    // The jumpscare: a tearing shriek gliding down, then a wet snarl.
    S.smileShriek = function (v, pan) {
      this.wet = 0.35;
      for (const det of [1, 1.07, 0.93]) this.tone(0.2 * v, 0.55, 1900 * det, 560 * det, 'sawtooth', pan, 0, 0.005);
      this.tone(0.16 * v, 0.5, 2600, 900, 'square', pan, 0.02, 0.005);
      this.hiss(0.4 * v, 0.5, 2400, 'bandpass', pan, 1.2);
      this.hiss(0.3 * v, 0.3, 700, 'lowpass', pan, 0, 0.05);
      this.tone(0.3 * v, 0.6, 130, 60, 'sawtooth', pan, 0.25, 0.02);
      this.hiss(0.2 * v, 0.5, 300, 'bandpass', pan, 2, 0.25);
    };
    S.smileGrowl = function (v, pan, len) {
      for (let i = 0; i < 6; i++) this.tone(0.07 * v, 0.1, 95 + Math.random() * 25, 70, 'sawtooth', pan, i * len / 6, 0.02);
      this.hiss(0.08 * v, len, 260, 'bandpass', pan, 3);
    };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !game) return;
      const base = quiet ? 0.25 : 1;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const ev of events) {
        if (!/^smile/.test(ev.type)) continue;
        let v = base, pan = 0;
        const mine = ear && (ev.id === ear.id);
        if (ear && ev.x !== undefined && !mine) {
          // Growls and snarls carry like a voice (src/audio.js RH.spatial): clear close, gone past ~40 m.
          const s = RH.spatial ? RH.spatial(ev, ear, { ref: 400, max: 1600 }, game, true) : { pan: 0, gain: 1 };
          pan = s.pan; v *= s.gain;
          if (v <= 0) continue;
        }
        this.mf = 0;
        if (ev.type === 'smilebite') this.smileShriek(mine ? v * 1.3 : v * 0.7, mine ? 0 : pan);
        else if (ev.type === 'smilelunge') { this.smileGrowl(v * 1.2, pan, 0.3); this.tone(0.12 * v, 0.25, 300, 900, 'sawtooth', pan, 0.05, 0.05); }
        else if (ev.type === 'smilegrowl') this.smileGrowl(v * 0.8, pan, 0.6);
        else if (ev.type === 'smile') { this.smileGrowl(v, pan, 0.5); this.tone(0.08 * v, 0.4, 700, 1100, 'triangle', pan, 0.45, 0.05); }
        else if (ev.type === 'smilegone') { this.tone(0.1 * v, 0.6, 900, 380, 'triangle', pan, 0, 0.04); this.hiss(0.12 * v, 0.6, 500, 'lowpass', pan); }
      }
    };
  }

  // ---------- HUD: the jumpscare and the bleeding ----------
  if (RH.Hud) {
    const H = RH.Hud.prototype, orig = H.update;
    H.update = function (game, view, dt) {
      orig.call(this, game, view, dt);
      const shake = view ? (view.scareShake || (view.scareShake = {})) : {};
      for (const k in shake) shake[k] = Math.max(0, shake[k] - dt * 0.09);
      let scared = false;
      for (const pane of this.panes) {
        const me = game.players[pane.id];
        if (!me) continue;
        for (const e of game.events) if (e.type === 'smilebite' && e.id === pane.id) {
          // The full face once every few seconds; later bites only shake the view.
          if (!(pane.scareLock > game.time)) { pane.scareT = 1; pane.scareLock = game.time + 4; }
          shake[pane.id] = 0.09;
        }
        if (pane.scareLock > game.time + 5) pane.scareLock = 0; // the clock went back (new match)
        const bleeding = me.alive && me.bleedT > 0 && !game.over;
        if (!pane.smile && !(pane.scareT > 0) && !bleeding) continue;
        if (!pane.smile) {
          const box = document.createElement('div');
          box.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:50;opacity:0;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#000';
          const img = face();
          const cv = document.createElement('canvas');
          cv.width = img.width; cv.height = img.height;
          cv.getContext('2d').drawImage(img, 0, 0);
          cv.style.cssText = 'height:118%;aspect-ratio:1;flex:none;image-rendering:auto';
          box.appendChild(cv);
          pane.node.appendChild(box);
          const bleed = document.createElement('div');
          bleed.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:4;opacity:0;box-shadow:inset 0 0 140px 40px rgba(150,0,0,.75);overflow:hidden';
          const drips = [];
          for (let i = 0; i < 9; i++) {
            const dr = document.createElement('i');
            dr.style.cssText = `position:absolute;top:0;left:${(4 + i * 11 + Math.random() * 5).toFixed(1)}%;width:${(5 + Math.random() * 7).toFixed(0)}px;height:40%;border-radius:0 0 10px 10px;background:linear-gradient(#5a0000,#a30a0a 80%,#d01818);transform-origin:top;transform:scaleY(0)`;
            bleed.appendChild(dr);
            drips.push({ dr, len: 0, speed: rnd(0.2, 0.6), max: rnd(0.3, 1) });
          }
          pane.node.appendChild(bleed);
          pane.smile = { box, cv, bleed, drips, amt: 0 };
        }
        const S = pane.smile;
        // The scare: a near-instant cut to the face, held, shaking and growing, then a fast fade.
        if (pane.scareT > 0) {
          pane.scareT = Math.max(0, pane.scareT - dt * 1.15);
          const k = pane.scareT, flick = k > 0.8 && Math.random() < 0.12 ? 0.8 : 1;
          S.box.style.opacity = (Math.min(k > 0.65 ? 1 : 0.7, k * 3) * flick).toFixed(2);
          const j = 14 * k;
          S.cv.style.transform = `translate(${((Math.random() - 0.5) * j).toFixed(1)}px,${((Math.random() - 0.5) * j).toFixed(1)}px) scale(${(1.25 - 0.3 * k).toFixed(3)})`;
          S.cv.style.filter = `contrast(${(1.2 + 0.5 * k).toFixed(2)}) saturate(${(1.1 + k).toFixed(2)})`;
        } else S.box.style.opacity = 0;
        scared = scared || pane.scareT > 0;
        // Bleeding: a red rim that pulses with the heart, and drips running down from the top.
        S.amt += ((bleeding ? Math.min(1, 0.45 + me.bleedT / 8) : 0) - S.amt) * Math.min(1, dt * 4);
        S.bleed.style.opacity = (S.amt * (0.75 + 0.25 * Math.sin(game.time * 7))).toFixed(2);
        for (const D of S.drips) {
          D.len = bleeding ? Math.min(D.max, D.len + D.speed * dt) : Math.max(0, D.len - dt * 0.8);
          D.dr.style.transform = `scaleY(${D.len.toFixed(3)})`;
        }
      }
      // The face covers the score plate too.
      const sc = document.getElementById('score');
      if (sc && (scared || sc.dataset.scare)) { sc.style.visibility = scared ? 'hidden' : ''; sc.dataset.scare = scared ? '1' : ''; }
    };
  }
})(globalThis.RH = globalThis.RH || {});
