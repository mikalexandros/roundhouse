// De Meeuw: a cartoon seagull you hold by its legs. Hold the trigger and it draws breath: the neck
// stretches, the chest puffs, the beak creeps open and trembles, the eye goes small and mad, and a
// speech bubble over its head fills with A's. Let go and it screams the word out of its beak as
// flying letters, KAAAAH!!. A word that hits bursts apart; a word that misses drops to the floor
// and lies there flapping like a stranded bird until it fades.
// The weapon itself (damage, the hold, the projectile) lives in src/sim.js.
(function (RH) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ease = (k) => k * k * (3 - 2 * k);
  const backOut = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const spring = (w, z) => ({ x: 0, v: 0, w, z });
  const stepSpring = (s, dt) => {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { s.v += (-s.w * s.w * s.x - 2 * s.z * s.w * s.v) * h; s.x += s.v * h; }
  };
  const HOLD = 15;
  const countA = (held) => clamp(1 + Math.floor(held * 2), 1, 30);
  const word = (n) => 'K' + 'A'.repeat(n) + 'H!!';
  const YELLOW = 0xf6b21b, ORANGE = 0xe88a10;
  const FONT = "900 italic 104px Impact, 'Arial Black', 'Helvetica Neue', Arial, sans-serif";

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // ---- letters: one cell each for K, A, H, ! and a feather ----
  const GLYPHS = ['K', 'A', 'H', '!', 'feather'];
  let atlasCanvas = null;
  function atlas() {
    if (atlasCanvas) return atlasCanvas;
    const C = 128, c = canvas(C * GLYPHS.length, C), g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    GLYPHS.forEach((ch, i) => {
      const x = i * C + C / 2, y = C / 2 + 4;
      if (ch === 'feather') {
        // A small white gull feather with a grey tip and a quill.
        g.save(); g.translate(x, y); g.rotate(-0.6);
        g.fillStyle = '#ffffff'; g.strokeStyle = '#1a1a1a'; g.lineWidth = 5;
        g.beginPath(); g.moveTo(0, -52); g.quadraticCurveTo(26, -12, 8, 44); g.lineTo(-8, 44); g.quadraticCurveTo(-24, -10, 0, -52); g.fill(); g.stroke();
        g.fillStyle = '#9aa0a6'; g.beginPath(); g.moveTo(0, -52); g.quadraticCurveTo(14, -36, 12, -24); g.lineTo(-12, -24); g.quadraticCurveTo(-13, -38, 0, -52); g.fill();
        g.strokeStyle = '#555'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -46); g.lineTo(0, 56); g.stroke();
        g.restore();
        return;
      }
      g.font = FONT;
      // Comic lettering: a fat black outline with a drop shadow, white inside; the H!! in gull yellow.
      g.lineWidth = 22; g.strokeStyle = '#111'; g.strokeText(ch, x + 5, y + 6);
      g.strokeText(ch, x, y);
      g.fillStyle = ch === 'A' || ch === 'K' ? '#ffffff' : '#ffd24a';
      g.fillText(ch, x, y);
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.25)'; g.strokeText(ch, x, y);
    });
    atlasCanvas = c;
    return c;
  }
  // One plane per glyph, its UVs on that glyph's cell, base on y = 0 and the hinge for flapping at the bottom.
  function glyphGeos(THREE) {
    return GLYPHS.map((ch, i) => {
      const geo = new THREE.PlaneGeometry(ch === '!' ? 0.5 : ch === 'feather' ? 0.55 : 0.86, 1);
      const uv = geo.attributes.uv, n = GLYPHS.length, w = ch === '!' ? 0.25 : ch === 'feather' ? 0.28 : 0.43;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + 0.5 + (uv.getX(k) - 0.5) * w * 2) / n, uv.getY(k));
      geo.translate(0, 0.5, 0);
      return geo;
    });
  }

  // The speech bubble over the bird's head: white, black outline, a tail down to the beak.
  function drawBubble(c, text, shake) {
    const g = c.getContext('2d'), W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    const bx = 14, by = 10, bw = W - 28, bh = H * 0.7;
    g.lineJoin = 'round';
    g.fillStyle = '#ffffff'; g.strokeStyle = '#111'; g.lineWidth = 9;
    g.beginPath(); g.ellipse(W / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(W * 0.3, by + bh - 14); g.lineTo(W * 0.2, H - 6); g.lineTo(W * 0.42, by + bh - 10); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ffffff'; g.fillRect(W * 0.3, by + bh - 22, W * 0.12, 14);
    // The letters, each a little crooked, squeezed to fit.
    const n = text.length;
    let size = Math.min(bh * 0.62, (bw * 0.86) / (n * 0.62));
    g.font = FONT.replace('104px', Math.round(size) + 'px');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = Math.min(size * 0.64, (bw * 0.82) / n), x0 = W / 2 - (step * (n - 1)) / 2;
    for (let i = 0; i < n; i++) {
      g.save();
      g.translate(x0 + i * step + (Math.random() - 0.5) * shake * 6, by + bh / 2 + 4 + (Math.random() - 0.5) * shake * 8);
      g.rotate((((i * 7919) % 13) / 13 - 0.5) * 0.3);
      g.fillStyle = '#111';
      g.fillText(text[i], 0, 0);
      g.restore();
    }
  }

  // ---- the gull ----
  function build(kit) {
    const { THREE } = kit;
    const L = RH.models.look(kit);
    const g = new THREE.Group();
    const mat = (color, rough, emissive) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, emissive: emissive || 0, envMap: L.env, envMapIntensity: 0.25 });
    const white = mat(0xffffff, 0.5, 0x4a4a48), black = mat(0x16161a, 0.5), yellow = mat(YELLOW, 0.42, 0x2a1600), orange = mat(ORANGE, 0.5, 0x1a0a00);
    const mouth = mat(0x7a1a22, 0.6), grey = mat(0x8a9096, 0.6);
    const inkBlack = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.BackSide });
    const inkWhite = new THREE.MeshBasicMaterial({ color: 0xf4f4f4, side: THREE.BackSide });
    const shell = [];
    // Every part gets a cartoon outline: the same shape a touch bigger, drawn from the inside.
    const put = (geo, m, x, y, z, parent, ink, grow) => {
      const mesh = new THREE.Mesh(geo, m);
      // Shapes are centred so their outline grows evenly all round; put them back where they were drawn.
      const c = geo.userData.c;
      mesh.position.set(x + (c ? c.x : 0), y + (c ? c.y : 0), z);
      (parent || g).add(mesh);
      if (ink !== false) {
        const o = new THREE.Mesh(geo, ink || inkBlack);
        o.scale.setScalar(1 + (grow || 0.09));
        mesh.add(o);
        shell.push(o);
      }
      return mesh;
    };
    const group = (x, y, z, parent) => { const q = new THREE.Group(); q.position.set(x, y, z); (parent || g).add(q); return q; };
    const extrude = (pts, depth, bevel) => {
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
      sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8 });
      geo.translate(0, 0, -depth / 2);
      geo.computeBoundingBox();
      const c = geo.boundingBox.getCenter(new THREE.Vector3());
      geo.translate(-c.x, -c.y, 0);
      geo.userData.c = c;
      return geo;
    };
    const smoothPts = (pts, steps) => {
      // Catmull-Rom round a closed loop, so the cartoon shapes have no corners.
      const out = [], n = pts.length;
      for (let i = 0; i < n; i++) {
        const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
        for (let s = 0; s < steps; s++) {
          const t = s / steps, t2 = t * t, t3 = t2 * t;
          out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
        }
      }
      return out;
    };

    // Body: a black egg, chest up front, the back sloping down to the tail. It breathes and puffs.
    const body = group(-0.03, 0.065, 0);
    const torso = put(new THREE.SphereGeometry(1, 28, 18), black, 0, 0, 0, body, inkWhite, 0.035);
    torso.scale.set(0.165, 0.074, 0.068);
    torso.rotation.z = -0.1;
    const chest = put(new THREE.SphereGeometry(1, 20, 14), black, 0.1, 0.012, 0, body, inkWhite, 0.04);
    chest.scale.set(0.07, 0.068, 0.062);
    // Tail: black and pointed with a notched end, tipped up a little; it flicks.
    const tail = group(-0.15, 0.0, 0, body);
    put(extrude(smoothPts([[0, 0.028], [-0.07, 0.012], [-0.15, -0.01], [-0.135, -0.022], [-0.145, -0.036], [-0.07, -0.03], [0, -0.03]], 3), 0.03, 0.006), black, 0, 0, 0, tail, inkWhite, 0.05);
    // Wings: big white shields along each side, folded, the black flight feathers sticking out behind.
    const wings = [];
    for (const s of [-1, 1]) {
      const pivot = group(0.08, 0.04, s * 0.06, body);
      const wingShape = smoothPts([[0.02, 0.0], [-0.04, 0.035], [-0.15, 0.03], [-0.26, -0.005], [-0.17, -0.03], [-0.06, -0.05], [0.015, -0.04]], 4);
      const wing = put(extrude(wingShape, 0.01, 0.006), white, 0, 0, 0, pivot, inkBlack, 0.04);
      const prim = put(extrude(smoothPts([[-0.2, 0.012], [-0.3, -0.015], [-0.33, -0.03], [-0.22, -0.03], [-0.17, -0.01]], 3), 0.008, 0.004), black, 0, 0, -s * 0.004, pivot, inkWhite, 0.06);
      // A few feather lines drawn on the white.
      for (let i = 0; i < 3; i++) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.0025, 0.002), inkBlack.clone());
        line.material.side = THREE.FrontSide;
        line.position.set(-0.12 - i * 0.035, -0.012 + i * 0.006, s * 0.009);
        line.rotation.z = 0.35;
        pivot.add(line);
      }
      wings.push({ pivot, s, wing, prim });
    }
    // Neck: long and white, leaning forward out of the chest, with a jagged edge where the white meets the black.
    const neck = group(0.1, 0.085, 0, body);
    neck.rotation.z = -0.32;
    const NECK = 0.165;
    const neckTube = put(new THREE.CylinderGeometry(0.03, 0.036, NECK, 20, 1), white, 0, NECK / 2, 0, neck, inkBlack, 0.12);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const spike = put(new THREE.ConeGeometry(0.012, 0.03 + (i % 3) * 0.008, 5), white, Math.cos(a) * 0.035, -0.002, Math.sin(a) * 0.035, neck, false);
      spike.rotation.set(Math.sin(a) * 0.4, 0, Math.PI - Math.cos(a) * 0.4);
    }
    // Head: the round top of the neck, one wonky eye each side, and the beak.
    const head = group(0, NECK, 0, neck);
    head.rotation.z = 0.32;
    const skull = put(new THREE.SphereGeometry(0.036, 22, 16), white, 0.004, 0.006, 0, head, inkBlack, 0.12);
    skull.scale.set(1.05, 1.18, 0.95);
    const eyes = [];
    for (const s of [-1, 1]) {
      const eye = group(0.014, 0.016, s * 0.029, head);
      const sclera = put(new THREE.SphereGeometry(0.0105, 14, 10), white, 0, 0, 0, eye, inkBlack, 0.35);
      sclera.scale.set(1, 1, 0.6);
      const pupil = put(new THREE.SphereGeometry(0.0042, 10, 8), black, 0.003, 0, s * 0.006, eye, false);
      eyes.push({ eye, pupil, s, sclera });
    }
    // Beak: an open yellow beak, the top with a hooked tip, the bottom hinged; a red mouth inside.
    const upper = group(0.028, -0.002, 0, head);
    put(extrude(smoothPts([[0, 0.02], [0.05, 0.016], [0.11, 0.008], [0.14, -0.002], [0.142, -0.016], [0.128, -0.012], [0.11, -0.004], [0.05, -0.004], [0, -0.008]], 3), 0.024, 0.007), yellow, 0, 0, 0, upper, inkBlack, 0.06);
    put(new THREE.SphereGeometry(0.004, 8, 6), orange, 0.04, 0.01, 0.014, upper, false);
    put(new THREE.SphereGeometry(0.004, 8, 6), orange, 0.04, 0.01, -0.014, upper, false);
    const lower = group(0.026, -0.012, 0, head);
    put(extrude(smoothPts([[0, 0.002], [0.06, 0.0], [0.115, -0.004], [0.12, -0.012], [0.07, -0.016], [0, -0.016]], 3), 0.02, 0.006), yellow, 0, 0, 0, lower, inkBlack, 0.06);
    // The red spot on the lower beak, as on a real gull.
    put(new THREE.SphereGeometry(0.006, 8, 6), mat(0xd0221a, 0.5), 0.1, -0.009, 0, lower, false).scale.set(1.2, 1, 2.2);
    const gape = put(new THREE.PlaneGeometry(0.1, 0.012), mouth, 0.05, -0.006, 0, head, false);
    gape.rotation.y = 0; gape.material.side = THREE.DoubleSide;
    const tongue = put(new THREE.SphereGeometry(0.01, 10, 8), mat(0xc84a5a, 0.6), 0.035, -0.012, 0, head, false);
    tongue.scale.set(2.4, 0.6, 1);
    // Legs: the grip. Two thin yellow legs with knobbly knees, webbed feet with black claws at the bottom.
    const legs = group(0.0, 0.02, 0);
    const legParts = [];
    for (const s of [-1, 1]) {
      const leg = group(0, 0, s * 0.016, legs);
      leg.rotation.z = -0.22;
      put(new THREE.CylinderGeometry(0.0095, 0.0095, 0.075, 10), yellow, 0, -0.035, 0, leg, inkBlack, 0.25);
      put(new THREE.SphereGeometry(0.013, 10, 8), yellow, 0, -0.072, 0, leg, inkBlack, 0.2);
      const shin = group(0, -0.072, 0, leg);
      put(new THREE.CylinderGeometry(0.009, 0.009, 0.07, 10), yellow, 0, -0.035, 0, shin, inkBlack, 0.25);
      const foot = group(0, -0.072, 0, shin);
      foot.rotation.z = 0.22;
      const web = put(extrude([[0, 0.002], [0.055, 0.0], [0.06, -0.006], [0.046, -0.004], [0.04, -0.008], [0.028, -0.004], [0.018, -0.008], [0, -0.006]], 0.024, 0.003), yellow, 0, 0, 0, foot, inkBlack, 0.07);
      web.rotation.x = 0;
      for (let i = 0; i < 3; i++) put(new THREE.ConeGeometry(0.003, 0.01, 5), black, 0.058, -0.004, (i - 1) * 0.01, foot, false).rotation.z = -Math.PI / 2;
      legParts.push({ leg, shin, foot, s });
    }
    // Trigger: a curled black tail feather under the belly, just ahead of the legs.
    const trig = group(0.035, 0.005, 0);
    put(new THREE.TorusGeometry(0.012, 0.0035, 6, 12, Math.PI * 1.2), black, 0, -0.012, 0, trig, false).rotation.z = Math.PI * 0.9;

    // The speech bubble: a sprite, so it always faces whoever looks.
    const bubbleCanvas = canvas(512, 256);
    const bubbleTex = new THREE.CanvasTexture(bubbleCanvas);
    if (THREE.SRGBColorSpace) bubbleTex.colorSpace = THREE.SRGBColorSpace;
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex, transparent: true, depthWrite: false }));
    bubble.renderOrder = 20;
    bubble.position.set(0.14, 0.42, 0);
    bubble.visible = false;
    g.add(bubble);

    g.traverse((o) => { if (o.isMesh && o.material.side !== THREE.BackSide) { o.castShadow = true; } });

    const kick = spring(16, 0.32), flap = spring(10, 0.25), nod = spring(13, 0.4);
    let lastShot = null, lastDraw = null, t = 0, scream = 0, glance = 0, glanceT = 2, look = 0, lookTo = 0, blink = 0, blinkT = 3;
    let shownN = -1, bubblePop = 0, lastN = 0, quiver = 0;
    g.userData.muzzle = 0.33;
    g.userData.height = 0.255;
    g.userData.sight = 0.31;
    g.userData.tick = (dt, st) => {
      t += dt;
      const held = st.hold || 0, k = held / HOLD, n = held > 0 ? countA(held) : 0;
      const since = st.shotAt === undefined ? 9 : (st.time || 0) - st.shotAt;
      if (lastShot !== null && st.shotAt > lastShot) { kick.v += 9; flap.v += 14; scream = 1; bubblePop = 1; }
      if (st.shotAt !== undefined && (lastShot === null || st.shotAt > lastShot)) lastShot = st.shotAt;
      const draw = st.draw === undefined ? 9 : st.draw;
      if (lastDraw !== null && draw < lastDraw) { nod.v -= 10; flap.v += 8; }
      lastDraw = draw;
      if (n > lastN && n > 1) quiver = 1;
      lastN = n;
      stepSpring(kick, dt); stepSpring(flap, dt); stepSpring(nod, dt);
      scream = Math.max(0, scream - dt * (since < 0.6 ? 1.2 : 2.5));
      quiver = Math.max(0, quiver - dt * 6);
      // Idle: glances about, blinks, now and then a little beak clack.
      glanceT -= dt;
      if (glanceT <= 0) { glanceT = rnd(1.2, 3.5); lookTo = rnd(-0.5, 0.5); if (Math.random() < 0.3) nod.v += rnd(-6, 6); }
      look += (lookTo - look) * Math.min(1, dt * 10);
      blinkT -= dt;
      if (blinkT <= 0) { blinkT = rnd(2, 5); blink = 1; }
      blink = Math.max(0, blink - dt * 8);
      glance = held > 0 ? 0 : look;
      // The breath: the chest swells, the neck stretches and leans back, the head lifts.
      const swell = ease(Math.min(1, held / 2.5)) * 0.5 + k * 0.6;
      const tremble = held > 0 ? (0.004 + k * k * 0.03) : 0;
      const shake = () => (Math.random() - 0.5) * 2 * tremble;
      const breathe = Math.sin(t * 2.2) * 0.02;
      torso.scale.set(0.165 * (1 + swell * 0.12), 0.074 * (1 + swell * 0.3 + breathe), 0.068 * (1 + swell * 0.3 + breathe));
      chest.scale.set(0.07 * (1 + swell * 0.3), 0.068 * (1 + swell * 0.4), 0.062 * (1 + swell * 0.4));
      body.position.set(-0.03 + shake(), 0.065 + shake(), shake());
      const pop = draw < 0.6 ? backOut(clamp(draw / 0.5, 0, 1)) : 1;
      neck.scale.set(1, (0.55 + 0.45 * pop) * (1 + swell * 0.25 + scream * 0.2), 1);
      neck.rotation.z = -0.32 + swell * 0.28 - kick.x * 0.09 - scream * 0.25 + nod.x * 0.02 + shake() * 3;
      neck.rotation.x = Math.sin(t * 0.7) * 0.03;
      head.rotation.set(shake() * 4, glance, 0.32 - swell * 0.35 + scream * 0.3 + nod.x * 0.05 + kick.x * 0.04);
      // The beak creeps open with the breath, chatters as each A comes, and gapes on the scream.
      const open = Math.max(0.12 + swell * 0.3 + quiver * 0.12 + Math.sin(t * 40) * tremble * 6, scream * 1.1, since < 0.05 ? 1 : 0);
      upper.rotation.z = open * 0.32;
      lower.rotation.z = -open * 0.6;
      gape.scale.y = 1 + open * 5;
      tongue.position.y = -0.012 - open * 0.012;
      // Eyes: pupils wander when idle, shrink and judder with the breath, go huge on the scream.
      for (const e of eyes) {
        e.pupil.position.set(0.003 + shake() * 0.5, glance * 0.004 * e.s + shake() * 0.5, e.s * 0.006);
        e.pupil.scale.setScalar(Math.max(0.35, 1 - k * 0.65 + scream * 0.8));
        e.sclera.scale.set(1, Math.max(0.1, 1 - blink * 1.8) * (1 + swell * 0.25 + scream * 0.3), 0.6);
      }
      // Wings: fold tight on the breath, burst open on the scream and settle; the tail flicks.
      for (const w of wings) {
        const out = Math.max(0, flap.x) * 0.06 + scream * 0.5 + Math.sin(t * 50) * tremble * 3;
        w.pivot.rotation.x = -w.s * (out - swell * 0.04);
        w.pivot.rotation.y = w.s * scream * 0.25;
        w.pivot.rotation.z = scream * 0.3 + flap.x * 0.02;
      }
      tail.rotation.z = Math.sin(t * 1.6) * 0.05 + kick.x * 0.08 + swell * 0.15 + Math.sin(t * 30) * tremble * 4;
      g.position.x = -kick.x * 0.012;
      trig.rotation.z = held > 0 ? -0.45 : 0;
      for (const l of legParts) l.shin.rotation.z = -0.05 * swell + Math.sin(t * 60) * tremble;
      // The bubble: shows the cry as it grows, then bursts when it is screamed.
      bubblePop = Math.max(0, bubblePop - dt * 4);
      const showing = held > 0 || bubblePop > 0;
      bubble.visible = showing;
      if (held > 0 && n !== shownN) { shownN = n; drawBubble(bubbleCanvas, word(n), 0); bubbleTex.needsUpdate = true; }
      if (held > 0 && k > 0.6 && Math.random() < dt * 20) { drawBubble(bubbleCanvas, word(n), (k - 0.6) * 2.5); bubbleTex.needsUpdate = true; }
      if (held <= 0 && !bubblePop) shownN = -1;
      if (showing) {
        const len = word(Math.max(1, shownN)).length;
        const w = 0.16 + len * 0.012, s = held > 0 ? 1 + quiver * 0.12 : 1 + (1 - bubblePop) * 0.8;
        bubble.scale.set(w * s, w * 0.5 * s, 1);
        bubble.material.opacity = held > 0 ? 1 : bubblePop;
        bubble.position.set(0.14 + shake(), 0.4 + w * 0.12 + shake(), 0);
        bubble.material.rotation = held > 0 ? shake() * 4 : 0;
      }
    };
    g.userData.tick(0, {});
    // Turned a little so the one holding it sees its face in profile: the eye, the beak, the bubble.
    const holder = new THREE.Group();
    g.rotation.y = 0.38;
    holder.add(g);
    holder.userData = g.userData;
    return holder;
  }

  // ---- the words in flight, burst and on the floor ----
  class MeeuwFx {
    constructor(fx) {
      const THREE = (this.THREE = fx.THREE);
      this.fx = fx; this.scene = fx.scene;
      this.geos = glyphGeos(THREE);
      const tex = fx.kit.texture(atlas());
      this.mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.FrontSide, depthWrite: true });
      this.matBoth = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, depthWrite: true });
      this.flying = new Map(); // projectile -> word
      this.loose = [];         // dropped or burst words
      this.feathers = [];
      this.tmp = new THREE.Vector3();
    }

    // A word: K, n A's, H, !, ! as planes in a row, centred, along local x; front faces local +z.
    makeWord(n, h, both) {
      const THREE = this.THREE, gr = new THREE.Group(), letters = [];
      const chars = word(n), step = h * 0.6, x0 = -((chars.length - 1) * step) / 2;
      for (let i = 0; i < chars.length; i++) {
        const gi = GLYPHS.indexOf(chars[i]);
        const m = new THREE.Mesh(this.geos[gi], both ? this.matBoth : this.mat);
        m.scale.setScalar(h);
        m.position.x = x0 + i * step - (chars[i] === '!' ? step * 0.25 * (i - chars.length + 3) : 0);
        gr.add(m);
        letters.push({ m, ch: chars[i], i, x: m.position.x });
      }
      return { group: gr, letters, h, n };
    }

    flight(b) {
      const THREE = this.THREE, h = 0.32 + b.n * 0.022;
      const root = new THREE.Group();
      // Two copies back to back: whoever is behind it or in front of it reads it the right way round.
      const front = this.makeWord(b.n, h, false), back = this.makeWord(b.n, h, false);
      back.group.rotation.y = Math.PI;
      root.add(front.group, back.group);
      this.scene.add(root);
      return { root, words: [front, back], h, n: b.n };
    }

    dispose(root) {
      this.scene.remove(root);
      root.traverse((o) => { if (o.material && o.material !== this.mat && o.material !== this.matBoth) o.material.dispose(); });
    }

    floorAt(game, x, y, z) {
      const hit = game.raycast3 ? game.raycast3(x, y, z + 4, x, y, z - 3000) : null;
      return hit ? z + 4 - 3004 * hit.t : 0;
    }

    // A missed word comes down and lies flapping; a hit one bursts.
    drop(game, e, burst) {
      const THREE = this.THREE, M = RH.M, h = 0.32 + e.n * 0.022;
      const w = this.makeWord(e.n, h, true);
      const root = new THREE.Group();
      root.add(w.group);
      this.scene.add(root);
      const fdir = { x: Math.cos(e.a), y: Math.sin(e.a) };
      // The word lies across the line of flight, readable for the one who screamed it.
      const side = { x: -fdir.y, y: fdir.x };
      const x0 = e.x - (e.nx || 0) * -8, y0 = e.y - (e.ny || 0) * -8;
      const parts = w.letters.map((L) => {
        root.remove(w.group);
        const m = L.m;
        const px = x0 + (side.x * L.x) / M, py = y0 + (side.y * L.x) / M;
        const p = {
          m, ch: L.ch, x: px, y: py, z: e.z + rnd(-6, 6),
          vx: (burst ? rnd(-1, 1) * 420 + fdir.x * 200 : rnd(-60, 60) - fdir.x * 40) + (e.nx || 0) * 120,
          vy: (burst ? rnd(-1, 1) * 420 + fdir.y * 200 : rnd(-60, 60) - fdir.y * 40) + (e.ny || 0) * 120,
          vz: burst ? rnd(150, 420) : rnd(20, 120),
          spin: new THREE.Vector3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)), rot: new THREE.Euler(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)),
          ground: null, ph: rnd(0, TAU), rate: rnd(9, 15), hop: 0,
        };
        p.floor = this.floorAt(game, p.x, p.y, Math.max(p.z, 0));
        const holder = new THREE.Group();
        holder.add(m);
        m.position.set(0, 0, 0);
        root.add(holder);
        p.holder = holder;
        return p;
      });
      // Each word gets its own material so it can fade out on its own.
      const mat = this.matBoth.clone();
      for (const p of parts) p.m.material = mat;
      this.loose.push({ root, parts, t: 0, life: burst ? 1.1 : rnd(6.5, 8), burst, mat, yaw: -e.a - Math.PI / 2, h });
      while (this.loose.length > 14) { const o = this.loose.shift(); this.dispose(o.root); }
    }

    feather(x, y, z, n) {
      if (this.feathers.length > 60) return;
      const THREE = this.THREE;
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(this.geos[4], this.matBoth);
        m.scale.setScalar(rnd(0.05, 0.09));
        m.position.set(x, y, z);
        this.scene.add(m);
        this.feathers.push({ m, vx: rnd(-1, 1), vy: rnd(0.4, 1.6), vz: rnd(-1, 1), t: 0, life: rnd(2, 3.2), ph: rnd(0, TAU), spin: rnd(-6, 6) });
      }
    }

    update(game, dt) {
      const M = RH.M, fx = this.fx;
      for (const e of game.events) {
        if (e.type === 'kaahdrop') this.drop(game, e, false);
        else if (e.type === 'kaahhit') {
          this.drop(game, e, true);
          fx.smoke.add(e.x * M, e.z * M, e.y * M, 0, 0.5, 0, { color: 0xffffff, size: 0.4, end: 1.6 + e.n * 0.05, life: 0.5, alpha: 0.6, drag: 3 });
          this.feather(e.x * M, e.z * M, e.y * M, 4);
        } else if (e.type === 'shot' && e.weapon === 'meeuw') {
          const p = game.players[e.id], m = fx.muzzle(p);
          // Breath out of the beak, a few feathers knocked loose.
          for (let i = 0; i < 4 + e.n / 3; i++) fx.smoke.add(m.x, m.y, m.z, Math.cos(e.a) * rnd(0.5, 2), rnd(0, 0.6), Math.sin(e.a) * rnd(0.5, 2), { color: 0xf8f6ee, size: 0.1, end: 0.6 + e.n * 0.02, life: rnd(0.4, 0.8), alpha: 0.35, drag: 3, soft: true });
          this.feather(m.x, m.y + 0.1, m.z, 1 + Math.floor(e.n / 8));
        }
      }
      // Words in flight: they grow out of the beak, wave like a shout, and the A's tremble.
      const live = new Set();
      for (const b of game.projectiles) {
        if (b.type !== 'meeuw') continue;
        live.add(b);
        let f = this.flying.get(b);
        if (!f) {
          f = this.flight(b);
          const p = game.players[b.owner], m = fx.muzzle(p);
          f.off = [m.x - b.ox * M, m.y - b.oz * M, m.z - b.oy * M];
          this.flying.set(b, f);
        }
        const age = game.time - b.born, travelled = Math.hypot(b.x - b.ox, b.y - b.oy, b.z - b.oz) * M;
        const fade = Math.max(0, 1 - travelled / 5);
        f.root.position.set(b.x * M + f.off[0] * fade, b.z * M + f.off[1] * fade, b.y * M + f.off[2] * fade);
        // Face back along the flight, standing up, with a little tilt into the climb or the fall.
        const yaw = Math.atan2(b.vy, b.vx), pitch = Math.atan2(b.vz, Math.hypot(b.vx, b.vy));
        f.root.rotation.set(0, -yaw - Math.PI / 2, 0, 'YXZ');
        f.root.rotateX(pitch * 0.5);
        f.root.rotateZ(Math.sin(age * 5) * 0.08);
        const grow = Math.min(1, 0.12 + age * 4);
        f.root.scale.setScalar(grow);
        for (const w of f.words) for (const L of w.letters) {
          const wave = Math.sin(age * 16 - L.i * 0.7);
          L.m.position.y = wave * f.h * 0.12;
          L.m.rotation.z = (L.ch === 'A' ? Math.sin(age * 31 + L.i * 2.1) * 0.18 : wave * 0.06);
          L.m.scale.setScalar(f.h * (L.ch === 'A' ? 1 + Math.sin(age * 22 + L.i) * 0.08 : 1.06));
        }
        if (Math.random() < dt * 20) fx.smoke.add(f.root.position.x, f.root.position.y, f.root.position.z, rnd(-0.2, 0.2), rnd(-0.1, 0.2), rnd(-0.2, 0.2), { color: 0xffffff, size: 0.12 + f.n * 0.01, end: 0.4 + f.n * 0.02, life: 0.5, alpha: 0.25, drag: 2, soft: true });
      }
      for (const [b, f] of this.flying) if (!live.has(b)) { this.dispose(f.root); this.flying.delete(b); }

      // Dropped words: fall, land, then flap on the floor like stranded birds, slower and slower, and fade.
      for (let wi = this.loose.length - 1; wi >= 0; wi--) {
        const o = this.loose[wi];
        o.t += dt;
        const left = o.life - o.t;
        if (left <= 0) { this.dispose(o.root); this.loose.splice(wi, 1); continue; }
        o.mat.opacity = Math.min(1, left / (o.burst ? 0.6 : 1.5));
        o.mat.alphaTest = o.mat.opacity < 1 ? 0.02 : 0.35;
        for (const p of o.parts) {
          const hd = p.holder;
          if (!p.ground) {
            p.vz -= 900 * dt;
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
            p.rot.x += p.spin.x * dt; p.rot.y += p.spin.y * dt; p.rot.z += p.spin.z * dt;
            if (!o.burst && p.z <= p.floor + 1) {
              p.z = p.floor + 1;
              // Lands face up, across the flight line, the way it was screamed.
              p.ground = { t: 0, yaw: o.yaw + rnd(-0.35, 0.35) };
              p.vx = p.vy = 0;
            }
            hd.position.set(p.x * M, p.z * M, p.y * M);
            hd.rotation.copy(p.rot);
            continue;
          }
          const gt = (p.ground.t += dt);
          // Flapping: the letter lifts off the floor from its bottom edge and slaps back down, with hops.
          const life = Math.max(0, 1 - gt / (o.life * 0.85));
          const strength = life * life;
          const beat = Math.sin(gt * p.rate + p.ph);
          const lift = Math.max(0, beat) * (0.25 + 0.85 * strength) * (Math.random() < 0.02 ? 1.6 : 1);
          if (beat > 0.95 && strength > 0.2 && Math.random() < 0.1) p.hop = 0.12 * strength;
          p.hop = Math.max(0, p.hop - dt * 0.5);
          const hop = Math.sin(Math.min(1, p.hop / 0.12) * Math.PI) * 0.06 * strength;
          // Little shuffles across the floor while it still has strength.
          p.x += Math.sin(gt * 3 + p.ph) * 6 * strength * dt; p.y += Math.cos(gt * 2.3 + p.ph) * 6 * strength * dt;
          hd.position.set(p.x * M, p.floor * M + 0.02 + hop, p.y * M);
          hd.rotation.set(0, p.ground.yaw, 0, 'YXZ');
          hd.rotateX(-Math.PI / 2 + lift);
          hd.rotateZ(Math.sin(gt * p.rate * 0.5 + p.ph) * 0.12 * strength);
        }
      }
      // Loose feathers rock down through the air.
      for (let i = this.feathers.length - 1; i >= 0; i--) {
        const q = this.feathers[i];
        q.t += dt;
        if (q.t > q.life) { this.scene.remove(q.m); this.feathers.splice(i, 1); continue; }
        q.vy = Math.max(-0.35, q.vy - dt * 3);
        q.vx *= Math.exp(-dt * 2); q.vz *= Math.exp(-dt * 2);
        const sway = Math.sin(q.t * 4 + q.ph);
        q.m.position.x += (q.vx + sway * 0.5) * dt; q.m.position.y += q.vy * dt; q.m.position.z += (q.vz + Math.cos(q.t * 4 + q.ph) * 0.3) * dt;
        q.m.rotation.set(sway * 0.8, q.t * q.spin, Math.cos(q.t * 4 + q.ph) * 0.6);
      }
    }
  }

  RH.meeuw = { build, countA, word, atlas };
  RH.MeeuwFx = MeeuwFx;

  // ---- sound: the breath, a peep for each new A, and the cry itself, one squawk per A ----
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    S.squawk = function (n, v, pan, at) {
      // "K": a hard click. Then every A is a short gull "kah" pulse, sliding down, with a rasp.
      this.hiss(0.5 * v, 0.04, 3000, 'bandpass', pan, 3, at);
      this.tone(0.25 * v, 0.05, 1600, 900, 'square', pan, at);
      const step = 0.085;
      for (let i = 0; i < n; i++) {
        const d = at + 0.04 + i * step, f = 1250 - Math.min(450, i * 18) + (i % 2) * 90;
        this.tone(0.2 * v, step * 1.4, f * 1.18, f * 0.82, 'sawtooth', pan, d, 0.008);
        this.tone(0.12 * v, step * 1.3, f * 2.02, f * 1.5, 'triangle', pan, d, 0.008);
        this.hiss(0.08 * v, step, f * 2.6, 'bandpass', pan, 4, d);
      }
      // "H!!": the breath running out.
      const end = at + 0.04 + n * step;
      this.hiss(0.32 * v, 0.28, 1800, 'bandpass', pan, 0.9, end);
      this.tone(0.14 * v, 0.2, 700, 380, 'sawtooth', pan, end, 0.01);
    };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !game) return;
      const base = quiet ? 0.25 : 1;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const ev of events) {
        if (ev.type !== 'kaahtick' && ev.type !== 'kaahdrop' && ev.type !== 'kaahhit' && !(ev.type === 'shot' && ev.weapon === 'meeuw') && !(ev.type === 'charge' && ev.weapon === 'meeuw')) continue;
        let v = base, pan = 0;
        if (ear && ev.x !== undefined && ev.id !== ear.id) {
          const dx = ev.x - ear.x, dy = ev.y - ear.y, d = Math.hypot(dx, dy);
          pan = Math.sin(RH.wrapAngle(Math.atan2(dy, dx) - ear.aim)) * 0.8 * Math.min(1, d / 150);
          v *= 1 / (1 + Math.pow(d / 900, 1.4));
        }
        this.wet = 0.2;
        if (ev.type === 'shot') this.squawk(ev.n || 1, v * 0.9, pan, 0);
        else if (ev.type === 'charge') { this.tone(0.06 * v, 0.3, 300, 520, 'triangle', pan, 0, 0.1); this.hiss(0.08 * v, 0.35, 900, 'bandpass', pan, 1.5); }
        else if (ev.type === 'kaahtick') this.tone((0.04 + ev.n * 0.002) * v, 0.06, 500 + ev.n * 30, 560 + ev.n * 34, 'square', pan, 0, 0.004);
        else if (ev.type === 'kaahhit') { this.hiss(0.4 * v, 0.12, 1400, 'lowpass', pan); this.tone(0.3 * v, 0.15, 260, 90, 'sine', pan); this.hiss(0.2 * v, 0.3, 4000, 'highpass', pan, 0.7, 0.03); }
        else if (ev.type === 'kaahdrop') { for (let i = 0; i < 5; i++) this.hiss(0.06 * v, 0.03, 900 + i * 250, 'bandpass', pan, 3, 0.15 + i * 0.07 + Math.random() * 0.04); }
      }
    };
  }

  // ---- HUD: the cry building up under the crosshair, and a bar up to fifteen seconds ----
  if (RH.Hud) {
    const H = RH.Hud.prototype, orig = H.update;
    H.update = function (game, view, dt) {
      orig.call(this, game, view, dt);
      for (const pane of this.panes) {
        const me = game.players[pane.id];
        const on = me && me.alive && game.weaponOf(me) === 'meeuw' && me.charge > 0;
        if (!pane.kaah && !on) continue;
        if (!pane.kaah) {
          const box = document.createElement('div');
          box.style.cssText = 'position:absolute;left:50%;top:64%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;z-index:6;opacity:0;transition:opacity .15s';
          const txt = document.createElement('div');
          txt.style.cssText = "font:900 italic 34px/1 Impact,'Arial Black',sans-serif;color:#fff;letter-spacing:.02em;-webkit-text-stroke:2px #111;text-shadow:3px 3px 0 #111;white-space:nowrap";
          const bar = document.createElement('div');
          bar.style.cssText = 'margin:8px auto 0;width:220px;height:7px;border:2px solid #111;background:rgba(255,255,255,.35);border-radius:5px;overflow:hidden';
          const fill = document.createElement('div');
          fill.style.cssText = 'height:100%;width:0;background:linear-gradient(90deg,#ffd24a,#f6b21b,#ff5a2a)';
          bar.appendChild(fill);
          box.append(txt, bar);
          pane.node.appendChild(box);
          pane.kaah = { box, txt, fill, n: -1 };
        }
        const K = pane.kaah;
        K.box.style.opacity = on ? 1 : 0;
        if (!on) continue;
        const n = countA(me.charge), k = me.charge / HOLD;
        if (n !== K.n) { K.n = n; K.txt.textContent = word(n); }
        const shake = k * k * 6;
        K.txt.style.transform = `translate(${((Math.random() - 0.5) * shake).toFixed(1)}px,${((Math.random() - 0.5) * shake).toFixed(1)}px) scale(${(0.8 + k * 0.5).toFixed(3)})`;
        K.txt.style.color = k > 0.85 ? '#ffd24a' : '#fff';
        K.fill.style.width = (k * 100).toFixed(1) + '%';
      }
    };
  }
})(globalThis.RH = globalThis.RH || {});
