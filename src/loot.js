// The rare loot: Stay Connected (double eyeball pistol), Fles-Beng (blinding bottle)
// and the Yaraskyeet (wolf cannon). Weapons point along +x with the grip at the origin.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;

  // ---------- painted faces ----------

  // Stay Connected's skin: the picture (assets/stay.jpg or .png, when the page was built with one)
  // repeated over and over. Without it, a stand-in of staring eyes and the name.
  let stayCanvas = null;
  function stayPattern() {
    if (stayCanvas) return stayCanvas;
    const n = 512;
    stayCanvas = RH.art.canvas(n, n);
    const g = stayCanvas.getContext('2d');
    const img = RH.STAY;
    if (img && img.width) {
      g.fillStyle = '#101014';
      g.fillRect(0, 0, n, n);
      // A 4 x 4 grid of the picture, each a square crop from the middle-top (where a face usually is).
      const s = Math.min(img.width, img.height), sx = (img.width - s) / 2, sy = Math.max(0, (img.height - s) * 0.2);
      const cell = n / 4;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        g.drawImage(img, sx, sy, s, s, x * cell + 1, y * cell + 1, cell - 2, cell - 2);
      }
      return stayCanvas;
    }
    g.fillStyle = '#17131a';
    g.fillRect(0, 0, n, n);
    const cell = n / 4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = x * cell + cell / 2 + (y % 2 ? cell / 4 : 0), cy = y * cell + cell / 2;
      for (const ox of [-cell, 0, cell]) eyeball(g, ((cx + ox) % (n + cell)), cy, cell * 0.3, (x + y) % 3);
    }
    g.save();
    g.font = `800 ${cell * 0.2}px ${RH.STENCIL || 'sans-serif'}`;
    g.fillStyle = '#ffde3a';
    g.textAlign = 'center';
    for (let y = 0; y < 4; y++) g.fillText('STAY CONNECTED', n / 2, y * cell + cell * 0.95);
    g.restore();
    return stayCanvas;
  }

  // Old bone: ivory with pores, darker grain along the length and a few hairline cracks.
  let boneCanvas = null;
  function boneMap() {
    if (boneCanvas) return boneCanvas;
    const n = 256;
    boneCanvas = RH.art.canvas(n, n);
    const g = boneCanvas.getContext('2d');
    g.fillStyle = '#e4d8bc';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 60; i++) {
      // Long faint grain streaks.
      const y = Math.random() * n, w = 1 + Math.random() * 3;
      g.fillStyle = `rgba(${150 + Math.random() * 40 | 0},${130 + Math.random() * 30 | 0},${90 + Math.random() * 20 | 0},${0.08 + Math.random() * 0.1})`;
      g.fillRect(0, y, n, w);
    }
    for (let i = 0; i < 900; i++) {
      // Pores.
      const r = Math.random() * 1.6 + 0.3;
      g.fillStyle = `rgba(90,70,40,${0.1 + Math.random() * 0.25})`;
      g.beginPath(); g.arc(Math.random() * n, Math.random() * n, r, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(70,52,30,.45)';
    g.lineWidth = 0.8;
    for (let i = 0; i < 7; i++) {
      // Cracks.
      let x = Math.random() * n, y = Math.random() * n;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 22; y += (Math.random() - 0.3) * 14; g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 14; i++) {
      // Stains.
      const x = Math.random() * n, y = Math.random() * n, r = 8 + Math.random() * 26;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(120,96,56,.22)'); gr.addColorStop(1, 'rgba(120,96,56,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return boneCanvas;
  }

  // A cartoon eyeball: white, a coloured iris, a pupil and a glint. look picks the iris colour.
  function eyeball(g, x, y, r, look) {
    const iris = ['#3a8fd8', '#4caf50', '#8a5a2c'][look || 0];
    g.fillStyle = '#f6f2ea';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(200,40,40,.5)';
    g.lineWidth = r * 0.04;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.3;
      g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
      g.quadraticCurveTo(x + Math.cos(a + 0.2) * r * 0.75, y + Math.sin(a + 0.2) * r * 0.75, x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55);
      g.stroke();
    }
    g.fillStyle = iris;
    g.beginPath(); g.arc(x, y, r * 0.48, 0, TAU); g.fill();
    g.fillStyle = '#060606';
    g.beginPath(); g.arc(x, y, r * 0.24, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.beginPath(); g.arc(x - r * 0.14, y - r * 0.16, r * 0.09, 0, TAU); g.fill();
  }

  // A square eyeball face for spheres (wrapped as an equirectangular map: the iris sits at u = 0.5).
  let eyeCanvas = null;
  function eyeMap() {
    if (eyeCanvas) return eyeCanvas;
    eyeCanvas = RH.art.canvas(256, 128);
    const g = eyeCanvas.getContext('2d');
    g.fillStyle = '#f6f2ea';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = 'rgba(200,40,40,.55)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      const y = 20 + (i * 89) % 90, x = (i * 53) % 256;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y + 8, x + 40, y - 4); g.stroke();
    }
    g.fillStyle = '#3a8fd8';
    g.beginPath(); g.ellipse(128, 64, 30, 30, 0, 0, TAU); g.fill();
    g.fillStyle = '#060606';
    g.beginPath(); g.ellipse(128, 64, 14, 14, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(122, 57, 4, 0, TAU); g.fill();
    return eyeCanvas;
  }

  // The wolf mark, trimmed to its outline.
  let wolfCanvas = null;
  function wolf() {
    if (wolfCanvas) return wolfCanvas;
    wolfCanvas = RH.art.canvas(256, 352);
    const g = wolfCanvas.getContext('2d');
    if (RH.WOLF && RH.WOLF.width) g.drawImage(RH.WOLF, 0, 0, 256, 352);
    else {
      // Stand-in: a blue wolf head of simple shapes.
      g.fillStyle = '#3c8fd6';
      g.beginPath();
      g.moveTo(128, 340); g.lineTo(20, 200); g.lineTo(40, 20); g.lineTo(100, 110); g.lineTo(156, 110); g.lineTo(216, 20); g.lineTo(236, 200); g.closePath();
      g.fill();
      g.fillStyle = '#5fd0f0';
      g.beginPath(); g.arc(90, 180, 12, 0, TAU); g.arc(166, 180, 12, 0, TAU); g.fill();
    }
    return wolfCanvas;
  }

  // The wolf on a round dark medallion with a blue rim.
  let wolfBadgeCanvas = null;
  function wolfBadge() {
    if (wolfBadgeCanvas) return wolfBadgeCanvas;
    wolfBadgeCanvas = RH.art.canvas(256, 256);
    const g = wolfBadgeCanvas.getContext('2d');
    RH.art.disc(g, 128, 128, 126, '#0f2340');
    RH.art.ring(g, 128, 128, 118, '#4cc4ec', 10);
    g.drawImage(wolf(), 128 - 74, 128 - 102, 148, 204);
    return wolfBadgeCanvas;
  }

  // The bottle's label.
  let labelCanvas = null;
  function bottleLabel() {
    if (labelCanvas) return labelCanvas;
    labelCanvas = RH.art.canvas(256, 128);
    const g = labelCanvas.getContext('2d');
    g.fillStyle = '#f1e6c8';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#c8201a';
    g.fillRect(0, 0, 256, 18);
    g.fillRect(0, 110, 256, 18);
    g.fillStyle = '#1a1410';
    g.font = `800 40px ${RH.STENCIL || 'sans-serif'}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('FLES-BENG', 128, 62, 236);
    // A little lightning bolt each side.
    g.fillStyle = '#e8b81c';
    for (const x of [22, 234]) { g.beginPath(); g.moveTo(x - 4, 36); g.lineTo(x + 8, 36); g.lineTo(x, 60); g.lineTo(x + 8, 60); g.lineTo(x - 8, 92); g.lineTo(x - 2, 66); g.lineTo(x - 10, 66); g.closePath(); g.fill(); }
    return labelCanvas;
  }

  // ---------- models ----------
  // The Booget bomb's skin: black mirror tiles in a grid that matches the sphere's facets, each with
  // its own faint sheen; and the neon layer that glows through the seams and a scatter of tiles.
  const BALL_U = 24, BALL_V = 14;
  const NEON = [0xff2bd6, 0x29f0ff, 0x9dff2e, 0xffe83a, 0x8a4bff, 0xff5a2b];
  const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
  let tileCanvas = null, seamCanvas = null, glintCanvas = null, rayCanvas = null;
  function ballTiles() {
    if (tileCanvas) return tileCanvas;
    const c = document.createElement('canvas'); c.width = 768; c.height = 448;
    const g = c.getContext('2d'), cw = c.width / BALL_U, ch = c.height / BALL_V;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    for (let v = 0; v < BALL_V; v++) for (let u = 0; u < BALL_U; u++) {
      const x = u * cw + 1.5, y = v * ch + 1.5, w = cw - 3, h = ch - 3;
      const l = 10 + Math.floor(Math.random() * 16);
      const gr = g.createLinearGradient(x, y, x + w, y + h);
      gr.addColorStop(0, `rgb(${l + 26},${l + 26},${l + 34})`);
      gr.addColorStop(0.35, `rgb(${l},${l},${l + 6})`);
      gr.addColorStop(1, `rgb(${Math.max(4, l - 6)},${Math.max(4, l - 6)},${l})`);
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      // A few tiles hold a tint of the neon they have soaked up.
      if (Math.random() < 0.12) { g.fillStyle = css(NEON[(u + v) % NEON.length]) + '22'; g.fillRect(x, y, w, h); }
    }
    tileCanvas = c;
    return c;
  }
  // Seams: thin neon lines between the tiles, hue sweeping round the ball.
  function ballSeams() {
    if (seamCanvas) return seamCanvas;
    const c = document.createElement('canvas'); c.width = 768; c.height = 448;
    const g = c.getContext('2d'), cw = c.width / BALL_U, ch = c.height / BALL_V;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'lighter';
    for (let pass = 0; pass < 2; pass++) {
      g.lineWidth = pass ? 1.6 : 5;
      g.globalAlpha = pass ? 1 : 0.35;
      for (let u = 0; u <= BALL_U; u++) {
        g.strokeStyle = css(NEON[Math.floor(u / 4) % NEON.length]);
        g.beginPath(); g.moveTo(u * cw, 0); g.lineTo(u * cw, c.height); g.stroke();
      }
      for (let v = 0; v <= BALL_V; v++) {
        const gr = g.createLinearGradient(0, 0, c.width, 0);
        NEON.forEach((n, i) => gr.addColorStop(i / NEON.length, css(n)));
        gr.addColorStop(1, css(NEON[0]));
        g.strokeStyle = gr;
        g.beginPath(); g.moveTo(0, v * ch); g.lineTo(c.width, v * ch); g.stroke();
      }
    }
    seamCanvas = c;
    return c;
  }
  // Lit tiles: a sparse scatter that the model slides round the ball so different tiles light up.
  function ballGlints() {
    if (glintCanvas) return glintCanvas;
    const c = document.createElement('canvas'); c.width = 768; c.height = 448;
    const g = c.getContext('2d'), cw = c.width / BALL_U, ch = c.height / BALL_V;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    for (let v = 1; v < BALL_V - 1; v++) for (let u = 0; u < BALL_U; u++) {
      if (Math.random() > 0.16) continue;
      const col = css(NEON[Math.floor(Math.random() * NEON.length)]);
      const x = u * cw + 2, y = v * ch + 2, w = cw - 4, h = ch - 4;
      const gr = g.createRadialGradient(x + w * 0.5, y + h * 0.5, 0, x + w * 0.5, y + h * 0.5, w * 0.7);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, col); gr.addColorStop(1, '#000000');
      g.fillStyle = gr; g.fillRect(x, y, w, h);
    }
    glintCanvas = c;
    return c;
  }
  // A beam of light: bright at the ball, gone at the tip, soft at the edges.
  function rayFade() {
    if (rayCanvas) return rayCanvas;
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    const v = g.createLinearGradient(0, 128, 0, 0);
    v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.25, 'rgba(255,255,255,0.55)'); v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v; g.fillRect(0, 0, 64, 128);
    g.globalCompositeOperation = 'destination-in';
    const h = g.createLinearGradient(0, 0, 64, 0);
    h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = h; g.fillRect(0, 0, 64, 128);
    rayCanvas = c;
    return c;
  }

  // Every model gets userData.tick(dt, st), called each frame by whoever draws it (first person,
  // third person, the pickup on the floor). st: { time, shotAt, hand, charge 0-1, ready 0-1,
  // ammo 0-1, reload -1 or 0-1, draw (seconds since it came out), link 0-3, move 0-1 }.
  // Missing fields mean "at rest", so a pickup can pass {}.

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const ease = (k) => k * k * (3 - 2 * k);
  const backOut = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  // A damped spring that is kicked and settles: x is the offset, v its speed.
  const spring = (w, z) => ({ x: 0, v: 0, w, z });
  const stepSpring = (s, dt) => {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { s.v += (-s.w * s.w * s.x - 2 * s.z * s.w * s.v) * h; s.x += s.v * h; }
  };

  function build(kit, type) {
    const { THREE } = kit;
    const L = RH.models.look(kit);
    const T = 0.12;
    const g = new THREE.Group();
    const put = (geo, m, x, y, z, rx, ry, rz, parent) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx || 0, ry || 0, rz || 0);
      (parent || g).add(mesh);
      return mesh;
    };
    const box = (w, h, d, m, x, y, z, rz, parent) => put(kit.box(w, h, d, T), m, x, y, z, 0, 0, rz || 0, parent);
    const tube = (r, len, m, x, y, z, r2, seg, parent) => put(kit.cyl(r2 === undefined ? r : r2, r, len, seg || 16, T), m, x, y, z, 0, 0, -Math.PI / 2, parent);
    const group = (x, y, z, parent) => { const q = new THREE.Group(); q.position.set(x, y, z); (parent || g).add(q); return q; };
    const chrome = L.metal('#c4c8cc', 0.16, 0.92), iron = L.metal('#2a2a2e', 0.55, 0.6), rubber = L.grip('#19181a', 0.88);
    const eyeTex = kit.texture(eyeMap());

    if (type === 'stay') return stayConnected();
    if (type === 'bottle') return flesBeng();
    if (type === 'boogie') return bootgetBomb();
    if (type === 'bone') return skeletonGun();
    return yaraskyeet();

    // ===== Skeleton Gun =====
    // A gun-shaped skeleton, mostly air: you can see through every part of it. The barrel is a
    // tube of vertebra rings held by three thin bones, crowned with teeth at the muzzle. The receiver
    // is a ribcage on a spine with the green soul floating inside it. The grip is a ladder of finger
    // bones, the stock an open truss with the ammo glowing in the gaps, and a small skull watches
    // over the top as the rear sight. Drawn, the loose bones fly in and click together; a shot sends
    // a pulse of green down the rings and the teeth snap open.
    function skeletonGun() {
      const bone = new THREE.MeshStandardMaterial({ map: kit.texture(boneMap(), true), roughness: 0.68, metalness: 0.02, emissive: 0x0e0a04, envMap: L.env, envMapIntensity: 0.25 });
      const aged = new THREE.MeshStandardMaterial({ map: kit.texture(boneMap(), true), color: 0xbca886, roughness: 0.8, metalness: 0.02, envMap: L.env, envMapIntensity: 0.2 });
      const hollow = new THREE.MeshBasicMaterial({ color: 0x070504 });
      const glowOf = (o) => new THREE.MeshBasicMaterial({ color: 0x7aff68, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
      const soulMat = glowOf(0.9), haloMat = glowOf(0.22), coreMat = glowOf(0.35);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x9cff7a });
      const Y = new THREE.Vector3(0, 1, 0);
      // Every piece hangs on its own group with a home spot, so it can fly in on the draw.
      const parts = [];
      const piece = (x, y, z, order, parent) => {
        const q = group(x, y, z, parent);
        const a = Math.random() * TAU;
        parts.push({ q, x, y, z, order, sx: Math.cos(a) * 0.2, sy: -0.1 - Math.random() * 0.18, sz: Math.sin(a) * 0.18, spin: (Math.random() - 0.5) * 9, j: Math.random() * TAU });
        return q;
      };
      // A thin bone between two points, with a knuckle at each end.
      const knob = new THREE.SphereGeometry(1, 8, 6);
      const strut = (a, b, r, m, parent, ends) => {
        const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const l = v.length();
        const mesh = put(new THREE.CylinderGeometry(r * 0.7, r * 0.8, l, 7), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 0, 0, 0, parent);
        mesh.quaternion.setFromUnitVectors(Y, v.normalize());
        if (ends !== false) for (const e of [a, b]) put(knob, m, e[0], e[1], e[2], 0, 0, 0, parent).scale.setScalar(r * 1.35);
        return mesh;
      };

      // ---- barrel: a hollow tube of vertebra rings ----
      const barrel = piece(0.13, 0.06, 0, 3);
      const BR = 0.022, BLEN = 0.3, rings = [];
      const ringGeo = new THREE.TorusGeometry(BR, 0.0042, 6, 20, TAU * 0.84);
      const ringGlowGeo = new THREE.TorusGeometry(BR, 0.0075, 6, 20, TAU * 0.84);
      for (let i = 0; i < 8; i++) {
        const x = (i / 7) * BLEN;
        const rg = group(x, 0, 0, barrel);
        rg.rotation.y = Math.PI / 2;
        const spinner = group(0, 0, 0, rg);
        put(ringGeo, i % 2 ? aged : bone, 0, 0, 0, 0, 0, 0, spinner);
        // Each ring has little processes sticking out, like a vertebra seen end on.
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * TAU + (i % 2 ? 0.5 : 0);
          put(new THREE.ConeGeometry(0.0035, 0.012, 4), aged, Math.cos(a) * (BR + 0.007), Math.sin(a) * (BR + 0.007), 0, 0, 0, a - Math.PI / 2, spinner);
        }
        const gm = glowOf(0);
        put(ringGlowGeo, gm, 0, 0, 0, 0, 0, 0, spinner);
        rings.push({ spinner, gm, i });
      }
      // Three long thin bones hold the rings apart; you look straight through between them.
      for (let k = 0; k < 3; k++) {
        const a = Math.PI / 2 + (k / 3) * TAU, cy = Math.cos(a) * BR, cz = Math.sin(a) * BR;
        strut([0, cy, cz], [BLEN, cy, cz], 0.0042, bone, barrel, false);
        for (let i = 0; i <= 7; i += 7) put(knob, bone, (i / 7) * BLEN, cy, cz, 0, 0, 0, barrel).scale.setScalar(0.0065);
      }
      // Down the middle, a faint thread of green; a shot runs along it as a bright bead.
      const core = put(new THREE.CylinderGeometry(0.0035, 0.0035, BLEN, 6), coreMat, BLEN / 2, 0, 0, 0, 0, Math.PI / 2, barrel);
      const bead = put(new THREE.SphereGeometry(0.012, 10, 8), soulMat, 0, 0, 0, 0, 0, 0, barrel);
      // Front sight: one tall spine on the last ring.
      put(new THREE.ConeGeometry(0.0045, 0.045, 5), bone, BLEN - 0.01, BR + 0.022, 0, 0, 0, 0, barrel);
      // Muzzle crown: a ring of teeth that snap open on a shot.
      const teeth = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        const h = group(BLEN + 0.004, Math.cos(a) * BR, Math.sin(a) * BR, barrel);
        h.rotation.x = a;
        const tooth = put(new THREE.ConeGeometry(0.0055, 0.022, 5), k % 2 ? aged : bone, 0.011, 0, 0, 0, 0, -Math.PI / 2, h);
        tooth.scale.z = 0.7;
        teeth.push(h);
      }

      // ---- receiver: a ribcage on a spine, the soul inside ----
      const cage = piece(0.02, 0.05, 0, 1.5);
      strut([-0.085, -0.036, 0], [0.11, -0.03, 0], 0.0062, aged, cage);
      // The keel's breastbone notches.
      for (let i = 0; i < 5; i++) put(knob, bone, -0.06 + i * 0.04, -0.034 + i * 0.0015, 0, 0, 0, 0, cage).scale.set(0.009, 0.006, 0.009);
      const ribs = [];
      for (let i = 0; i < 5; i++) {
        for (const s of [-1, 1]) {
          const hinge = group(-0.07 + i * 0.04, 0.046, s * 0.004, cage);
          const r = 0.04 - Math.abs(i - 2) * 0.002;
          // Half a hoop from the spine round side s down to the keel (z turn first, then y).
          put(new THREE.TorusGeometry(r, 0.0036, 6, 16, Math.PI * 0.94), i % 2 ? aged : bone, 0, -r, 0, 0, s * Math.PI / 2, Math.PI / 2, hinge);
          ribs.push({ hinge, s, i });
        }
      }
      const soul = put(new THREE.SphereGeometry(0.02, 18, 14), soulMat, 0.015, 0.006, 0, 0, 0, 0, cage);
      const halo = put(new THREE.SphereGeometry(0.036, 16, 12), haloMat, 0.015, 0.006, 0, 0, 0, 0, cage);
      const wisps = [];
      for (let i = 0; i < 6; i++) wisps.push(put(new THREE.SphereGeometry(0.0042, 6, 5), soulMat, 0.015, 0.006, 0, 0, 0, 0, cage));
      // Spine along the top: separate vertebrae that ripple on a shot.
      const verts = [];
      for (let i = 0; i < 8; i++) {
        const v = piece(-0.075 + i * 0.027, 0.103, 0, 2 + i * 0.25);
        put(new THREE.CylinderGeometry(0.0095, 0.0105, 0.016, 10), i % 2 ? bone : aged, 0, 0, 0, 0, 0, Math.PI / 2, v);
        put(new THREE.ConeGeometry(0.0045, 0.02, 4), bone, -0.004, 0.014, 0, 0, 0, 0.55, v);
        for (const s of [-1, 1]) put(new THREE.ConeGeometry(0.0035, 0.016, 4), aged, 0, 0.002, s * 0.012, s * 1.3, 0, 0, v);
        verts.push(v);
      }

      // ---- grip: two bones laddered with finger bones, open between ----
      const grip = piece(-0.02, 0.01, 0, 0);
      const gF = [[0.014, 0, 0], [-0.016, -0.118, 0]], gB = [[-0.026, 0.004, 0], [-0.058, -0.112, 0]];
      strut(gF[0], gF[1], 0.0075, bone, grip);
      strut(gB[0], gB[1], 0.0085, aged, grip);
      for (let i = 1; i <= 4; i++) {
        const k = i / 5, f = [gF[0][0] + (gF[1][0] - gF[0][0]) * k, gF[0][1] + (gF[1][1] - gF[0][1]) * k, 0];
        const b = [gB[0][0] + (gB[1][0] - gB[0][0]) * k, gB[0][1] + (gB[1][1] - gB[0][1]) * k, 0];
        strut(f, b, 0.0038, i % 2 ? aged : bone, grip);
      }
      // Pommel: a knot of wrist bones.
      for (let i = 0; i < 5; i++) put(knob, i % 2 ? aged : bone, -0.036 + (i - 2) * 0.009, -0.124 + Math.abs(i - 2) * 0.003, (i % 2 ? 1 : -1) * 0.004, 0, 0, 0, grip).scale.setScalar(0.0085);

      // ---- trigger guard: a curled finger; the trigger its last joint ----
      const guard = piece(0.036, 0.004, 0, 0.5);
      for (let i = 0; i < 4; i++) {
        const a0 = Math.PI + (i / 4) * Math.PI, a1 = Math.PI + ((i + 1) / 4) * Math.PI;
        strut([Math.cos(a0) * 0.026, Math.sin(a0) * 0.022, 0], [Math.cos(a1) * 0.026, Math.sin(a1) * 0.022, 0], 0.0036, i % 2 ? bone : aged, guard);
      }
      const trig = group(-0.006, 0.004, 0, guard);
      strut([0, 0, 0], [0.004, -0.02, 0], 0.0036, bone, trig);
      trig.rotation.z = 0.25;

      // ---- stock: an open truss of long bones ending in an oval of bone ----
      const stock = piece(-0.08, 0.05, 0, 3.6);
      const top = [[0, 0.05, 0], [-0.22, 0.032, 0]], bot = [[-0.012, -0.03, 0], [-0.22, -0.058, 0]];
      strut(top[0], top[1], 0.0065, bone, stock);
      strut(bot[0], bot[1], 0.0065, bone, stock);
      const at = (seg2, k) => [seg2[0][0] + (seg2[1][0] - seg2[0][0]) * k, seg2[0][1] + (seg2[1][1] - seg2[0][1]) * k, 0];
      for (let i = 0; i < 4; i++) strut(at(top, i / 4 + (i % 2 ? 0.25 : 0)), at(bot, i / 4 + (i % 2 ? 0 : 0.25)), 0.0038, aged, stock);
      const butt = group(-0.226, -0.012, 0, stock);
      butt.rotation.y = Math.PI / 2;
      put(new THREE.TorusGeometry(0.044, 0.0065, 6, 22), bone, 0, 0, 0, 0, 0, 0, butt).scale.set(0.62, 1.15, 1);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        put(knob, aged, Math.cos(a) * 0.027, Math.sin(a) * 0.05, 0, 0, 0, 0, butt).scale.setScalar(0.0055);
      }
      // The ammo: six little souls held in the gaps of the truss, one per shot left.
      const shells = [];
      for (let i = 0; i < 6; i++) {
        const m = new THREE.MeshBasicMaterial({ color: 0x7aff68 });
        const s = put(new THREE.SphereGeometry(0.0065, 10, 8), m, -0.03 - i * 0.032, 0.006 - i * 0.003, 0, 0, 0, 0, stock);
        shells.push({ s, m, y: s.position.y });
      }

      // ---- rear sight: a small skull on the spine, watching ahead ----
      const skull = piece(-0.1, 0.104, 0, 5);
      const cran = put(new THREE.SphereGeometry(0.022, 18, 14), bone, -0.004, 0.006, 0, 0, 0, 0, skull);
      cran.scale.set(1.08, 0.95, 0.9);
      put(new THREE.SphereGeometry(0.014, 12, 10), bone, 0.013, -0.008, 0, 0, 0, 0, skull).scale.set(0.85, 0.9, 1.1);
      const eyes = [];
      for (const s of [-1, 1]) {
        put(new THREE.SphereGeometry(0.0062, 10, 8), hollow, 0.017, 0.002, s * 0.0085, 0, 0, 0, skull).scale.set(0.55, 1, 1);
        eyes.push(put(new THREE.SphereGeometry(0.0026, 8, 6), eyeMat, 0.02, 0.002, s * 0.0085, 0, 0, 0, skull));
      }
      put(new THREE.ConeGeometry(0.003, 0.006, 3), hollow, 0.024, -0.007, 0, 0, 0, Math.PI, skull);
      const jaw = group(0.0, -0.014, 0, skull);
      put(new THREE.TorusGeometry(0.012, 0.003, 6, 12, Math.PI), bone, 0.004, 0, 0, Math.PI / 2, 0, -Math.PI / 2, jaw);
      for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(0.0022, 0.0035, 0.0025), aged, 0.015, 0.002, -0.0045 + i * 0.003, 0, 0, 0, jaw);

      const mk = spring(15, 0.3), kick = spring(20, 0.4);
      let lastShot = null, chatter = 0, t = 0, flash = 0, lastDraw = null;
      g.userData.muzzle = 0.45;
      g.userData.height = 0.06;
      g.userData.sight = 0.13;
      g.userData.tick = (dt, st) => {
        t += dt;
        const since = st.shotAt === undefined ? 9 : (st.time || 0) - st.shotAt;
        if (lastShot !== null && st.shotAt > lastShot) { mk.v += 10; kick.v += 8; chatter = 1; flash = 1; }
        if (st.shotAt !== undefined && (lastShot === null || st.shotAt > lastShot)) lastShot = st.shotAt;
        stepSpring(mk, dt); stepSpring(kick, dt);
        chatter = Math.max(0, chatter - dt * 1.6);
        flash = Math.max(0, flash - dt * 5);
        const ammo = st.ammo === undefined ? 1 : st.ammo;
        const draw = st.draw === undefined ? 9 : st.draw;
        if (lastDraw !== null && draw < lastDraw) mk.v += 3;
        lastDraw = draw;
        // Drawn: the loose bones fly in and click into place, grip first, skull last.
        for (const p of parts) {
          const k = draw < 0.9 ? backOut(seg(draw, 0.04 + p.order * 0.045, 0.24 + p.order * 0.05)) : 1;
          const off = 1 - k;
          const rattle = chatter * 0.0035 * Math.sin(t * 70 + p.j);
          p.q.position.set(p.x + p.sx * off + rattle, p.y + p.sy * off + rattle * 0.6, p.z + p.sz * off);
          p.q.rotation.x = p.spin * off;
        }
        // Barrel: the rings turn slowly, odd against even; a shot runs a green pulse along them.
        const run = since / 0.16;
        rings.forEach((r) => {
          r.spinner.rotation.z = t * (r.i % 2 ? 0.7 : -0.7) + r.i * 0.8 + Math.sin(t * 50 + r.i) * 0.08 * chatter;
          const d = run * 8 - r.i;
          r.gm.opacity = Math.max(0, 1 - Math.abs(d) * 0.7) * (since < 0.4 ? 1 : 0) + (ammo > 0 ? 0.04 + Math.sin(t * 3 + r.i * 0.7) * 0.03 : 0);
        });
        bead.visible = since < 0.16;
        bead.position.x = Math.min(1, run) * BLEN;
        bead.scale.setScalar(1 + flash);
        coreMat.opacity = ammo > 0 ? 0.25 + Math.sin(t * 9) * 0.08 + flash * 0.6 : 0.05;
        core.scale.set(1 + flash * 1.5, 1, 1 + flash * 1.5);
        // Teeth: snap open on the shot, close in a chatter, breathe a little at rest.
        const open = Math.max(flash * 0.9, Math.sin(t * 2) * 0.06 + 0.06) + Math.abs(Math.sin(t * 40)) * 0.25 * chatter;
        for (const h of teeth) h.rotation.z = open;
        // The spine ripples from the muzzle back to the skull.
        verts.forEach((v, i) => {
          const wave = Math.max(0, Math.sin(since * 26 - (7 - i) * 0.7)) * Math.exp(-since * 6);
          v.rotation.z = -wave * 0.5 + Math.sin(t * 2 + i * 0.6) * 0.03 * (st.move || 0);
          v.position.y += wave * 0.01;
        });
        // Ribs breathe at rest, flare as the soul leaves, clench after.
        const breathe = Math.sin(t * 2.2) * 0.05;
        const out = since < 0.08 ? since / 0.08 : since < 0.5 ? 1 - (since - 0.08) / 0.42 : 0;
        for (const r of ribs) r.hinge.rotation.x = -r.s * (breathe + out * 0.5 + Math.sin(t * 9 + r.i) * 0.03 * chatter);
        // The soul: its size is the ammo; spent on a shot, it swells back from a spark.
        const regrow = Math.min(1, since / 0.7);
        const sz = ammo > 0 ? (0.4 + ammo * 0.6) * (0.25 + 0.75 * ease(regrow)) : 0.1;
        const pulse = 1 + Math.sin(t * 7) * 0.08 + Math.sin(t * 17.3) * 0.04;
        soul.scale.setScalar(sz * pulse + flash * 0.5);
        soul.position.y = 0.006 + Math.sin(t * 1.9) * 0.004;
        halo.position.y = soul.position.y;
        halo.scale.setScalar((sz * pulse + flash) * 1.1);
        haloMat.opacity = 0.16 + flash * 0.5 + Math.sin(t * 3) * 0.05;
        wisps.forEach((w, i) => {
          const a = t * (2.4 + i * 0.35) + i * 1.1, r = 0.024 + Math.sin(t * 1.7 + i) * 0.006;
          w.position.set(0.015 + Math.cos(a) * r, soul.position.y + Math.sin(a * 1.3) * 0.016, Math.sin(a) * r);
          w.visible = ammo > 0;
        });
        // Ammo souls in the stock: lit for each shot left, the next one kindling as the soul regrows.
        const n = Math.round(ammo * 6);
        shells.forEach((sh, i) => {
          const lit = i < n ? (i === n - 1 && regrow < 1 ? 0.3 + 0.7 * regrow : 1) : 0.08;
          sh.m.color.setRGB(0.48 * lit, lit, 0.4 * lit);
          sh.s.scale.setScalar(i < n ? 0.85 + Math.sin(t * 4 + i) * 0.15 : 0.6);
          sh.s.position.y = sh.y + Math.sin(t * 2.6 + i * 0.9) * 0.002;
        });
        // The skull: jaw chatters after a shot and grins while the gun puts itself together.
        const grin = draw < 0.9 ? Math.sin(seg(draw, 0.3, 0.85) * Math.PI) * 0.6 : 0;
        jaw.rotation.z = -(Math.abs(Math.sin(t * 38)) * 0.5 * chatter + grin + 0.05 + Math.sin(t * 1.3) * 0.03);
        const glow = ammo > 0 ? 0.75 + Math.sin(t * 23) * 0.08 + Math.sin(t * 5.1) * 0.1 + flash : 0.2;
        eyeMat.color.setRGB(0.6 * glow, glow, 0.48 * glow);
        for (const e of eyes) e.scale.setScalar(0.8 + flash * 0.9);
        skull.rotation.z = kick.x * 0.1 + Math.sin(t * 50) * 0.04 * chatter;
        skull.rotation.y = Math.sin(t * 0.7) * 0.12;
        barrel.position.x += -kick.x * 0.01;
        trig.rotation.z = 0.25 + (since < 0.1 ? 0.4 : 0);
      };
      g.userData.tick(0, {});
      return g;
    }

    // ===== Stay Connected =====
    // Two compact pistols, side by side, skinned in the picture. Each carries a glass eye tank on its
    // back with a live eyeball that glances about; the muzzles are irises that snap shut on a shot.
    // A curly cord joins the grips and an antenna shows the connection, one bar per landed hit.
    function stayConnected() {
      const tex = kit.texture(stayPattern(), true);
      const skin = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.12, emissive: 0x0a0a0a, envMap: L.env, envMapIntensity: 0.35 });
      const black = L.metal('#17171b', 0.35, 0.7), gold = L.metal('#d8a83c', 0.26, 0.92);
      // Slide: the picture on both flanks, dark steel elsewhere. Box faces: +x -x +y -y +z -z.
      const slideMats = [black, black, black, black, skin, skin];
      const guns = [];
      for (const side of [1, -1]) {
        const z = side * 0.043;
        const gun = group(0, 0, z);
        const slide = group(0, 0, 0, gun);
        put(kit.box(0.235, 0.044, 0.032, 0.09), slideMats, 0.088, 0.084, 0, 0, 0, 0, slide);
        // Cuts along the slide and a chrome rib with sights.
        for (let i = 0; i < 6; i++) for (const s of [-1, 1]) box(0.003, 0.03, 0.002, black, -0.012 + i * 0.006, 0.084, s * 0.0165, 0, slide);
        box(0.21, 0.006, 0.012, chrome, 0.09, 0.109, 0, 0, slide);
        box(0.008, 0.012, 0.005, chrome, 0.19, 0.116, 0, 0, slide);
        box(0.012, 0.008, 0.016, chrome, -0.018, 0.114, 0, 0, slide);
        // Frame, rail and trigger guard.
        put(kit.box(0.19, 0.026, 0.03, T), black, 0.062, 0.05, 0, 0, 0, 0, gun);
        box(0.06, 0.008, 0.026, chrome, 0.12, 0.035, 0, 0, gun);
        put(new THREE.TorusGeometry(0.022, 0.0035, 6, 14, Math.PI), chrome, 0.034, 0.034, 0, 0, 0, Math.PI, gun);
        const trig = box(0.005, 0.02, 0.006, chrome, 0.03, 0.03, 0, 0.25, gun);
        // Grip, with the picture in the side panels.
        put(kit.box(0.05, 0.12, 0.03, 0.09), [rubber, rubber, rubber, rubber, skin, skin], -0.012, -0.012, 0, 0, 0, -0.22, gun);
        box(0.054, 0.012, 0.032, gold, -0.026, -0.072, 0, -0.22, gun);
        // Barrel and iris muzzle.
        tube(0.0115, 0.03, chrome, 0.218, 0.08, 0, undefined, 14, gun);
        const irisRoot = group(0.234, 0.08, 0, gun);
        put(new THREE.TorusGeometry(0.0118, 0.0025, 6, 18), gold, 0, 0, 0, 0, Math.PI / 2, 0, irisRoot);
        const blades = [];
        for (let i = 0; i < 6; i++) {
          const b = put(new THREE.CircleGeometry(0.0075, 3, 0, Math.PI / 2.4), black, 0, 0, 0.0002, 0, Math.PI / 2, (i / 6) * TAU, irisRoot);
          blades.push(b);
        }
        const pupil = put(new THREE.CircleGeometry(0.006, 14), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }), 0.0004, 0, 0, 0, Math.PI / 2, 0, irisRoot);
        // Eye tank: glass dome over a live eyeball, its own glow.
        const tank = group(0.0, 0.122, 0, gun);
        const glass = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28, envMap: L.env, envMapIntensity: 1.4, depthWrite: false });
        const fluidMat = new THREE.MeshBasicMaterial({ color: 0x3aa0ff, transparent: true, opacity: 0.22, depthWrite: false });
        put(new THREE.SphereGeometry(0.021, 18, 12, 0, TAU, 0, Math.PI * 0.62), glass, 0, 0, 0, 0, 0, 0, tank);
        put(new THREE.SphereGeometry(0.019, 14, 10), fluidMat, 0, 0, 0, 0, 0, 0, tank);
        put(kit.cyl(0.023, 0.024, 0.008, 18, T), gold, 0, -0.012, 0, 0, 0, 0, tank);
        const lid = group(-0.02, 0.016, 0, tank);
        put(new THREE.SphereGeometry(0.0222, 14, 6, 0, TAU, 0, 0.5), gold, 0.02, -0.016, 0, 0, 0, 0, lid);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 18, 12), new THREE.MeshStandardMaterial({ map: eyeTex, roughness: 0.2, emissive: 0x262420 }));
        // The iris (u = 0.5 of the map) already faces +x on a sphere.
        const eyeHolder = group(0, 0, 0, tank);
        eyeHolder.add(eye);
        guns.push({ gun, slide, blades, pupil, tank, lid, eyeHolder, eye, fluidMat, trig, side,
          kick: spring(26, 0.42), slideK: spring(60, 0.7), iris: 0, look: [0, 0], to: [0, 0], next: Math.random() * 1.5 });
      }
      // The curly cord between the grips.
      const coil = [];
      for (let i = 0; i <= 160; i++) {
        const t = i / 160, a = t * TAU * 16, sag = Math.sin(Math.PI * t);
        const zc = 0.043 - t * 0.086;
        coil.push(new THREE.Vector3(-0.04 - sag * 0.018 + Math.cos(a) * 0.006, -0.07 - sag * 0.05 + Math.sin(a) * 0.006, zc));
      }
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 320, 0.0019, 5), L.plain(0xffde3a, 0.5, 0), 0, 0, 0);
      // Gold clamp joining the guns under the barrels, and the antenna with its signal bars.
      box(0.03, 0.02, 0.116, gold, 0.15, 0.04, 0);
      put(kit.cyl(0.002, 0.003, 0.07, 6, T), chrome, -0.035, 0.14, -0.043, 0, 0, -0.35);
      put(new THREE.SphereGeometry(0.0045, 8, 6), L.plain(0xff3a2a, 0.4, 0), -0.047, 0.173, -0.043);
      const bars = [];
      for (let i = 0; i < 3; i++) {
        const m = new THREE.MeshBasicMaterial({ color: 0x2a2410 });
        box(0.005, 0.006 + i * 0.005, 0.004, m, -0.03 + i * 0.008, 0.112 + i * 0.0025, -0.062, 0);
        bars.push(m);
      }
      let lastShot = null, lastDraw = null, t = 0;
      g.userData.muzzle = 0.24;
      g.userData.height = 0.08;
      g.userData.sight = 0.118;
      g.userData.tick = (dt, st) => {
        t += dt;
        const shotAt = st.shotAt === undefined ? null : st.shotAt;
        // Only a shot newer than the last one seen counts, so coming back to this gun never fakes a kick.
        if (lastShot !== null && shotAt !== null && shotAt > lastShot) {
          // The hand that fired: kick, slide, iris and a startled eye.
          const q = guns[st.hand ? 0 : 1];
          q.kick.v += 9; q.slideK.v -= 2.6; q.iris = 1;
          q.look = [(Math.random() - 0.5) * 1.2, 0.5];
        }
        if (shotAt !== null && (lastShot === null || shotAt > lastShot)) lastShot = shotAt;
        // Drawn: both guns spin once round the trigger finger, one after the other.
        const draw = st.draw === undefined ? 9 : st.draw;
        if (lastDraw !== null && draw < lastDraw) for (const q of guns) q.iris = 0.6;
        lastDraw = draw;
        const reload = st.reload === undefined ? -1 : st.reload;
        guns.forEach((q, i) => {
          stepSpring(q.kick, dt); stepSpring(q.slideK, dt);
          const spin = draw < 0.6 ? -TAU * (1 - Math.pow(1 - ease(seg(draw, 0.04 + i * 0.08, 0.38 + i * 0.08)), 2)) : 0;
          // Reload: tip back, lid flips, the old eye drops out, a fresh one pops in.
          const tip = reload >= 0 ? Math.sin(Math.PI * seg(reload, 0.02, 0.9)) : 0;
          q.gun.rotation.z = q.kick.x * 0.05 + spin + tip * (0.75 + i * 0.12);
          q.gun.position.x = -q.kick.x * 0.004;
          q.gun.position.y = q.kick.x * 0.0015 + tip * 0.02;
          q.slide.position.x = Math.max(-0.035, q.slideK.x * 0.012);
          q.lid.rotation.z = reload >= 0 ? 2.2 * (seg(reload, 0.08, 0.22) - seg(reload, 0.78, 0.9)) : 0;
          const out = reload >= 0 && reload > 0.2 && reload < 0.55;
          const drop = reload >= 0 ? seg(reload, 0.22, 0.45) : 0;
          q.eyeHolder.position.y = out ? drop * 0.05 : reload >= 0.55 && reload < 0.8 ? (1 - seg(reload, 0.55, 0.72)) * 0.04 : 0;
          q.eye.scale.setScalar(out ? 1 - drop * 0.6 : 1);
          q.trig.rotation.z = 0.25 - Math.min(1, q.kick.x * 0.6) * 0.3;
          // Iris: snaps shut on the shot, opens again.
          q.iris = Math.max(0, q.iris - dt * 7);
          const shut = q.iris;
          q.blades.forEach((b, k) => { b.position.set(0.0003, Math.cos((k / 6) * TAU) * 0.004 * (1 - shut), Math.sin((k / 6) * TAU) * 0.004 * (1 - shut)); b.scale.setScalar(0.6 + shut * 0.6); });
          q.pupil.scale.setScalar(1 - shut * 0.7);
          // The eye glances about, a little restless; it looks at the target once connected.
          q.next -= dt;
          if (q.next <= 0) { q.next = 0.5 + Math.random() * 1.6; q.to = [(Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.7]; }
          const link = st.link || 0;
          const want = link > 0 ? [0, -0.05] : q.to;
          q.look[0] += (want[0] - q.look[0]) * Math.min(1, dt * 18);
          q.look[1] += (want[1] - q.look[1]) * Math.min(1, dt * 18);
          q.eyeHolder.rotation.set(0, q.look[0], q.look[1]);
          const low = st.ammo !== undefined && st.ammo < 0.25;
          q.fluidMat.color.setHex(link > 0 ? 0xffde3a : low ? 0xff3a2a : 0x3aa0ff);
          q.fluidMat.opacity = 0.18 + 0.1 * Math.sin(t * 5 + i * 2) + (link > 0 ? 0.15 : 0);
        });
        const link = st.link || 0;
        bars.forEach((m, i) => m.color.setHex(i < link ? 0xffde3a : 0x2a2410));
      };
      g.userData.tick(0, {});
      return g;
    }

    // ===== Fles-Beng =====
    // A swing-top bottle (a beugelfles) full of glowing white powder: ceramic stopper on a wire bail,
    // a foil collar, a label. The thumb flips the stopper open when it comes out; then it is thrown.
    function flesBeng() {
      const glass = new THREE.MeshStandardMaterial({ color: 0x2f8a44, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.6, envMap: L.env, envMapIntensity: 1.5, depthWrite: false, side: THREE.DoubleSide });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xf6f6dc, transparent: true, opacity: 0.85 });
      const bottle = group(0.02, 0.03, 0);
      // Neck forward (+x): the lathe is built along +y and turned.
      const inner = group(0, 0, 0, bottle);
      inner.rotation.z = -Math.PI / 2;
      const outline = [[0.0, -0.105], [0.034, -0.105], [0.039, -0.098], [0.04, -0.09], [0.04, 0.035], [0.037, 0.055], [0.027, 0.075], [0.017, 0.092], [0.0145, 0.108], [0.0145, 0.128], [0.017, 0.131], [0.017, 0.139], [0.0, 0.139]];
      put(new THREE.LatheGeometry(outline.map((p) => new THREE.Vector2(p[0], p[1])), 24), glass, 0, 0, 0, 0, 0, 0, inner);
      // The powder: a shorter glowing core that sloshes.
      const fill = group(0, -0.02, 0, inner);
      const powder = put(new THREE.CylinderGeometry(0.034, 0.035, 0.13, 18), glowMat, 0, 0, 0, 0, 0, 0, fill);
      const bubbles = [];
      for (let i = 0; i < 7; i++) {
        const b = put(new THREE.SphereGeometry(0.003 + (i % 3) * 0.0012, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 0, 0, 0, 0, 0, inner);
        bubbles.push({ b, a: Math.random() * TAU, r: 0.012 + Math.random() * 0.018, y: Math.random(), v: 0.25 + Math.random() * 0.35 });
      }
      // Label with the name, and gold foil round the neck.
      const label = new THREE.MeshStandardMaterial({ map: kit.texture(bottleLabel()), roughness: 0.7 });
      put(new THREE.CylinderGeometry(0.0408, 0.0408, 0.075, 28, 1, true), label, 0, -0.03, 0, 0, Math.PI / 2, 0, inner);
      put(new THREE.CylinderGeometry(0.0175, 0.028, 0.028, 18, 1, true), L.metal('#d9b24a', 0.25, 0.95), 0, 0.083, 0, 0, 0, 0, inner);
      // Swing-top: the stopper hinges on the wire at the lip.
      const hinge = group(0, 0.131, 0.0, inner);
      const cap = group(0, 0, 0, hinge);
      const ceramic = L.plain(0xf4f0e6, 0.35, 0), seal = L.plain(0xc8281e, 0.6, 0), wire = L.metal('#b9bcc0', 0.3, 0.9);
      put(kit.cyl(0.0125, 0.015, 0.016, 16, T), ceramic, 0, 0.016, 0, 0, 0, 0, cap);
      put(new THREE.SphereGeometry(0.0125, 14, 8, 0, TAU, 0, Math.PI / 2), ceramic, 0, 0.024, 0, 0, 0, 0, cap);
      put(kit.cyl(0.0165, 0.0165, 0.004, 16, T), seal, 0, 0.007, 0, 0, 0, 0, cap);
      for (const s of [-1, 1]) {
        put(new THREE.TorusGeometry(0.018, 0.0012, 4, 12, Math.PI * 0.8), wire, 0, 0.012, s * 0.016, 0, s > 0 ? 0 : Math.PI, Math.PI * 0.6, cap);
        put(kit.cyl(0.0012, 0.0012, 0.04, 4, T), wire, 0, 0.112, s * 0.0165, 0.1 * s, 0, 0, inner);
      }
      const lever = group(0, 0.094, 0, inner);
      put(new THREE.TorusGeometry(0.019, 0.0015, 4, 14, Math.PI), wire, 0, 0, 0, Math.PI / 2, 0, 0, lever);
      let lastShot = null, lastDraw = null, slosh = 0, sloshV = 0, prevMove = 0, flick = 1;
      g.userData.muzzle = 0.18;
      g.userData.height = 0.03;
      g.userData.sight = 0.09;
      g.userData.tick = (dt, st) => {
        const now = st.time || 0, since = st.shotAt === undefined ? 9 : now - st.shotAt;
        // A thrown bottle is gone from the hand; the next one comes up closed and is flipped open.
        const gone = since >= 0 && since < 0.42;
        bottle.visible = !gone;
        const draw = st.draw === undefined ? 9 : st.draw;
        if (lastShot !== null && st.shotAt > lastShot) flick = 0;
        if (lastDraw !== null && draw < lastDraw) flick = 0;
        if (st.shotAt !== undefined && (lastShot === null || st.shotAt > lastShot)) lastShot = st.shotAt;
        lastDraw = draw;
        if (!gone) flick = Math.min(1, flick + dt * 2.6);
        const open = ease(seg(flick, 0.45, 0.85));
        hinge.rotation.z = open * 2.5;
        lever.rotation.z = open * 0.9;
        // A pop of light when the stopper comes off.
        powder.scale.y = 1 + Math.sin(Math.PI * seg(flick, 0.75, 1)) * 0.06;
        // The powder sloshes against changes of pace.
        const move = st.move || 0;
        sloshV += ((move - prevMove) * -9 - slosh * 60) * dt - sloshV * 6 * dt;
        prevMove = move;
        slosh += sloshV * dt;
        fill.rotation.x = clamp(slosh, -0.3, 0.3);
        fill.position.x = clamp(slosh, -0.3, 0.3) * 0.01;
        glowMat.opacity = 0.75 + 0.15 * Math.sin(now * 6) + open * 0.1;
        for (const q of bubbles) {
          q.y = (q.y + dt * q.v * (1 + open)) % 1;
          q.a += dt * 2;
          q.b.position.set(Math.cos(q.a) * q.r, -0.08 + q.y * 0.13, Math.sin(q.a) * q.r);
        }
      };
      g.userData.tick(0, {});
      return g;
    }

    // ===== Booget bomb =====
    // A black mirror ball the size of a fist: glossy black tiles, neon bleeding through every seam,
    // a ring of neon round the middle, and beams of coloured light that spin out of it and flicker
    // like a club gone wrong. A chrome cap with a hanging loop and a pull ring on top. When it comes
    // out the ring is pulled and the lights stutter on; when it is thrown the hand is empty a moment.
    // userData.big turns it into the hanging disco ball of a burst: long beams, brighter, faster.
    function bootgetBomb() {
      const R = 0.05;
      const holder = group(0.03, 0.035, 0);
      const ball = group(0, 0, 0, holder);
      const add = (color, opacity, map) => new THREE.MeshBasicMaterial({ color, map: map || null, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
      // The ball: one facet per tile.
      const shell = new THREE.MeshStandardMaterial({ map: kit.texture(ballTiles()), color: 0xffffff, metalness: 0.85, roughness: 0.16, envMap: L.env, envMapIntensity: 1.6, flatShading: true });
      put(new THREE.SphereGeometry(R, BALL_U, BALL_V), shell, 0, 0, 0, 0, 0, 0, ball);
      const seamMat = add(0xffffff, 0.9, kit.texture(ballSeams()));
      put(new THREE.SphereGeometry(R * 1.004, BALL_U, BALL_V), seamMat, 0, 0, 0, 0, 0, 0, ball);
      // The lit tiles slide round the ball a column at a time, so its own copy of the map.
      const glintTex = kit.texture(ballGlints());
      glintTex.wrapS = THREE.RepeatWrapping;
      glintTex.needsUpdate = true;
      const glintMat = add(0xffffff, 0.8, glintTex);
      put(new THREE.SphereGeometry(R * 1.008, BALL_U, BALL_V), glintMat, 0, 0, 0, 0, 0, 0, ball);
      // A band of neon round the equator, and a thinner one each side.
      const band = put(new THREE.TorusGeometry(R * 1.03, R * 0.04, 6, 48), add(NEON[0], 0.95), 0, 0, 0, Math.PI / 2, 0, 0, holder);
      const bandsThin = [-1, 1].map((sd) => {
        const y = sd * R * 0.42, rr = Math.sqrt(R * R - y * y) * 1.03;
        return put(new THREE.TorusGeometry(rr, R * 0.018, 5, 40), add(NEON[1], 0.8), 0, y, 0, Math.PI / 2, 0, 0, holder);
      });
      // A soft halo of the current colour behind the ball, so its rim always glows.
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.texture(RH.art.puff(false)), color: NEON[0], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.set(R * 4.2, R * 4.2, 1);
      holder.add(halo);
      // Beams: thin cones out of the ball through its tiles, each with its own colour and flicker.
      const rayGeo = new THREE.CylinderGeometry(1, 0.08, 1, 10, 1, true);
      rayGeo.translate(0, 0.5, 0);
      const rayTex = kit.texture(rayFade());
      const rays = [];
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < 14; i++) {
        // Spread evenly over the ball (a spiral), a little jittered.
        const k = (i + 0.5) / 14, phi = Math.acos(1 - 2 * k), th = i * 2.399963 + Math.random() * 0.3;
        const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(th), Math.cos(phi) * 0.8, Math.sin(phi) * Math.sin(th)).normalize();
        const mat = add(NEON[i % NEON.length], 0, rayTex);
        mat.side = THREE.DoubleSide;
        const m = new THREE.Mesh(rayGeo, mat);
        m.quaternion.setFromUnitVectors(up, dir);
        m.position.copy(dir).multiplyScalar(R * 0.7);
        m.frustumCulled = false;
        ball.add(m);
        rays.push({ m, mat, c: i % NEON.length, len: 0.6 + Math.random() * 0.6, w: 0.5 + Math.random() * 0.7, on: Math.random() < 0.6, t: Math.random() * 0.4, lit: 0 });
      }
      // Chrome cap, hanging loop, and the pull ring on a short link.
      const cap = group(0, R * 0.96, 0, holder);
      put(kit.cyl(R * 0.24, R * 0.3, R * 0.16, 16, T), chrome, 0, 0, 0, 0, 0, 0, cap);
      put(kit.cyl(R * 0.1, R * 0.12, R * 0.12, 10, T), chrome, 0, R * 0.13, 0, 0, 0, 0, cap);
      put(new THREE.TorusGeometry(R * 0.11, R * 0.025, 6, 16), chrome, 0, R * 0.28, 0, 0, 0, 0, cap);
      // Small neon pips round the cap.
      const pips = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        pips.push(put(new THREE.SphereGeometry(R * 0.035, 6, 4), add(NEON[i % NEON.length], 1), Math.cos(a) * R * 0.27, R * 0.02, Math.sin(a) * R * 0.27, 0, 0, 0, cap));
      }
      const pull = group(R * 0.16, R * 0.28, 0, cap);
      put(new THREE.TorusGeometry(R * 0.26, R * 0.03, 6, 22), L.metal('#e8c45a', 0.22, 0.95), R * 0.26, 0, 0, Math.PI / 2 * 0.25, 0, 0, pull);
      put(kit.cyl(R * 0.02, R * 0.02, R * 0.12, 5, T), chrome, 0, 0, 0, 0, 0, Math.PI / 2, pull);
      let lastShot = null, lastDraw = null, boot = 1, spin = 0, wob = 0, hue = 0, hueT = 0, glintT = 0, strobe = 0;
      g.userData.muzzle = 0.16;
      g.userData.height = 0.035;
      g.userData.sight = 0.1;
      g.userData.ball = ball;
      g.userData.tick = (dt, st) => {
        const big = !!g.userData.big;
        const now = st.time || 0, since = st.shotAt === undefined ? 9 : now - st.shotAt;
        // Thrown: the hand is empty a moment, then the next ball comes up dark and is woken.
        const gone = !big && since >= 0 && since < 0.42;
        holder.visible = !gone;
        const draw = st.draw === undefined ? 9 : st.draw;
        if (lastShot !== null && st.shotAt > lastShot) boot = 0;
        if (lastDraw !== null && draw < lastDraw) boot = 0;
        if (st.shotAt !== undefined && (lastShot === null || st.shotAt > lastShot)) lastShot = st.shotAt;
        lastDraw = draw;
        if (!gone) boot = Math.min(1, boot + dt * 1.9);
        // The pin ring is yanked off, then the ball powers up in stutters.
        const yank = ease(seg(boot, 0.15, 0.4));
        pull.visible = !big && yank < 1;
        pull.position.set(R * 0.16 + yank * R * 1.6, R * 0.28 + yank * R * 2.2, 0);
        pull.rotation.z = -yank * 2.4;
        const power = big ? 1 : boot < 0.4 ? 0 : boot < 0.95 ? (Math.sin(boot * 90) > 0.2 - boot ? seg(boot, 0.4, 0.95) : 0.08) : 1;
        // Spin: lazy in the hand, fast once it is a disco ball; a wobble when the carrier moves.
        const move = st.move || 0;
        spin += dt * (big ? 2.2 : 0.9 + power * 0.8);
        wob += (move * 0.25 - wob) * Math.min(1, dt * 4);
        ball.rotation.set(Math.sin(now * 3.1) * 0.06 * (1 + move * 2), spin, wob * Math.sin(now * 9));
        // The colour moves on to the beat, about twice a second.
        hueT += dt;
        if (hueT > (big ? 0.24 : 0.48)) { hueT = 0; hue = (hue + 1) % NEON.length; }
        const c0 = NEON[hue], c1 = NEON[(hue + 2) % NEON.length];
        band.material.color.setHex(c0);
        band.material.opacity = (0.35 + 0.65 * power) * (0.85 + 0.15 * Math.sin(now * 23));
        bandsThin.forEach((b, i) => { b.material.color.setHex(i ? c1 : NEON[(hue + 4) % NEON.length]); b.material.opacity = 0.75 * power; });
        halo.material.color.setHex(c0);
        halo.material.opacity = (big ? 0.85 : 0.5) * power * (0.8 + 0.2 * Math.sin(now * 17));
        halo.scale.setScalar(R * (big ? 6 : 4.2) * (1 + 0.08 * Math.sin(now * 12)));
        // Seams breathe; now and then the whole ball strobes.
        strobe = Math.max(0, strobe - dt * 7);
        if (Math.random() < dt * (big ? 1.6 : 0.5)) strobe = 1;
        seamMat.opacity = power * (0.55 + 0.25 * Math.sin(now * 6) + 0.4 * strobe);
        // Lit tiles hop round one column at a time.
        glintT += dt;
        if (glintT > (big ? 0.09 : 0.16)) { glintT = 0; glintTex.offset.x = (glintTex.offset.x + (Math.random() < 0.5 ? 1 : 3) / BALL_U) % 1; }
        glintMat.opacity = power * (0.55 + 0.45 * Math.random());
        pips.forEach((p, i) => { p.material.color.setHex(NEON[(hue + i) % NEON.length]); p.material.opacity = power * (Math.sin(now * 14 + i * 1.3) > -0.2 ? 1 : 0.15); });
        // Beams: each flips on and off on its own short timer, takes the beat's colours, and is
        // longer and brighter as a disco ball.
        for (const r of rays) {
          r.t -= dt;
          if (r.t <= 0) { r.on = Math.random() < (big ? 0.72 : 0.55); r.t = 0.04 + Math.random() * (r.on ? 0.35 : 0.18); }
          r.lit += ((r.on ? 1 : 0) - r.lit) * Math.min(1, dt * 40);
          const flick = r.lit * (0.75 + 0.25 * Math.random());
          r.mat.color.setHex(NEON[(r.c + hue) % NEON.length]);
          r.mat.opacity = power * flick * (big ? 0.5 : 0.3);
          const len = (big ? 1.5 : 0.11) * r.len, wide = (big ? 0.11 : 0.012) * r.w;
          r.m.scale.set(wide, len, wide);
        }
      };
      g.userData.tick(0, {});
      return g;
    }

    // ===== Yaraskyeet =====
    // A cannon that ends in the wolf from the logo: angular navy and ice-blue head, glowing eyes,
    // ears that fold back as it winds up, jaws that open on a core of blue light, and a mane that
    // bristles when it howls. Three cells on top, one per howl.
    function yaraskyeet() {
      const navy = L.paint('#13305a', '#3a3f48', 0.36, 0x02060e), deep = L.paint('#0c1d38', '#33373e', 0.4, 0x01030a);
      const ice = L.paint('#4cc4ec', '#55606a', 0.34, 0x06202c), pale = L.paint('#c4d4ec', '#55606a', 0.38, 0x0c1218), snow = L.paint('#f2f6fc', '#606870', 0.4, 0x101418);
      // Body: a tapered barrel and receiver.
      tube(0.05, 0.3, navy, 0.17, 0.06, 0, 0.044, 8);
      box(0.2, 0.074, 0.074, navy, -0.005, 0.045, 0);
      box(0.18, 0.012, 0.078, ice, -0.005, 0.085, 0);
      box(0.05, 0.13, 0.046, rubber, -0.035, -0.04, 0, -0.22);
      box(0.054, 0.014, 0.05, ice, -0.05, -0.104, 0, -0.22);
      put(new THREE.TorusGeometry(0.026, 0.004, 6, 14, Math.PI), chrome, 0.028, 0.0, 0, 0, 0, Math.PI);
      const trig = box(0.006, 0.024, 0.007, chrome, 0.024, -0.004, 0, 0.3);
      box(0.012, 0.016, 0.006, iron, -0.085, 0.1, 0);
      // Cells: lit while there is a howl in them.
      const cells = [];
      for (let i = 0; i < 3; i++) {
        const m = new THREE.MeshBasicMaterial({ color: 0x5fd8ff });
        tube(0.012, 0.05, m, 0.06 + i * 0.065, 0.105, 0, undefined, 10);
        tube(0.015, 0.008, chrome, 0.033 + i * 0.065, 0.105, 0, undefined, 10);
        tube(0.015, 0.008, chrome, 0.087 + i * 0.065, 0.105, 0, undefined, 10);
        cells.push(m);
      }
      // Wolf medallions on the receiver.
      const face = new THREE.MeshBasicMaterial({ map: kit.texture(wolfBadge()), transparent: true, alphaTest: 0.4 });
      for (const s of [-1, 1]) {
        const holder = group(-0.01, 0.045, s * 0.038);
        holder.rotation.y = s > 0 ? 0 : Math.PI;
        put(new THREE.CylinderGeometry(0.045, 0.045, 0.006, 28), chrome, 0, 0, -0.002, Math.PI / 2, 0, 0, holder);
        put(new THREE.CircleGeometry(0.041, 32), face, 0, 0, 0.0015, 0, 0, 0, holder);
      }
      // The head.
      const head = group(0.33, 0.06, 0);
      const angular = (r1, r2, h, m, x, y, z, parent) => { const mesh = put(new THREE.CylinderGeometry(r2, r1, h, 4), m, x, y, z, 0, 0, -Math.PI / 2, parent); mesh.rotation.x = Math.PI / 4; return mesh; };
      // Skull and cheeks.
      const skull = put(new THREE.IcosahedronGeometry(0.07, 0), navy, 0, 0.004, 0, 0, 0, 0, head);
      skull.scale.set(1.05, 0.85, 0.95);
      for (const s of [-1, 1]) {
        const cheek = put(new THREE.IcosahedronGeometry(0.034, 0), pale, 0.04, -0.018, s * 0.04, 0, 0, 0, head);
        cheek.scale.set(1.3, 0.8, 0.7);
      }
      const brow = put(new THREE.IcosahedronGeometry(0.04, 0), snow, 0.04, 0.03, 0, 0, 0, 0, head);
      brow.scale.set(1.5, 0.45, 1.05);
      // Eyes under an angry brow line.
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x5fd8ff });
      const eyes = [];
      for (const s of [-1, 1]) {
        eyes.push(put(new THREE.SphereGeometry(0.0095, 10, 8), eyeMat, 0.06, 0.016, s * 0.028, 0, 0, 0, head));
        box(0.03, 0.008, 0.014, deep, 0.062, 0.03, s * 0.028, s * 0.0, head).rotation.x = s * 0.45;
      }
      // Jaws pivot just behind the cheeks.
      const upper = group(0.05, 0.0, 0, head);
      angular(0.04, 0.018, 0.12, snow, 0.06, 0.006, 0, upper).scale.set(1, 1, 0.75);
      put(new THREE.SphereGeometry(0.014, 10, 8), deep, 0.122, 0.012, 0, 0, 0, 0, upper);
      const lower = group(0.05, -0.012, 0, head);
      angular(0.03, 0.014, 0.1, pale, 0.05, -0.008, 0, lower).scale.set(1, 0.7, 0.7);
      for (let i = 0; i < 4; i++) {
        for (const s of [-1, 1]) {
          put(new THREE.ConeGeometry(0.004, 0.016, 5), snow, 0.03 + i * 0.022, -0.012, s * (0.018 - i * 0.003), Math.PI, 0, 0, upper);
          put(new THREE.ConeGeometry(0.0035, 0.012, 5), snow, 0.03 + i * 0.02, 0.003, s * (0.014 - i * 0.002), 0, 0, 0, lower);
        }
      }
      // The core of light inside the mouth.
      const coreMat = new THREE.MeshBasicMaterial({ color: 0x9ae8ff, transparent: true, opacity: 0.95 });
      const core = put(new THREE.SphereGeometry(0.03, 16, 12), coreMat, 0.08, -0.004, 0, 0, 0, 0, head);
      // Ears: navy with a pale inside, hinged at the base.
      const ears = [];
      for (const s of [-1, 1]) {
        const ear = group(-0.012, 0.05, s * 0.032, head);
        const shape = new THREE.Shape();
        shape.moveTo(-0.025, 0); shape.lineTo(0.022, 0); shape.lineTo(-0.012, 0.075); shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
        geo.translate(0, 0, -0.004);
        put(geo, navy, 0, 0, 0, 0, 0, 0, ear);
        const inside = new THREE.Shape();
        inside.moveTo(-0.014, 0.008); inside.lineTo(0.01, 0.008); inside.lineTo(-0.008, 0.052); inside.closePath();
        put(new THREE.ShapeGeometry(inside), ice, 0, 0, s * 0.0062, 0, s > 0 ? 0 : Math.PI, 0, ear);
        ear.rotation.x = -s * 0.22;
        ears.push({ ear, s, twitch: 0 });
      }
      // Mane: tufts round the back of the head.
      const mane = group(-0.04, 0.0, 0, head);
      const tufts = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        const tuft = group(0, Math.cos(a) * 0.055, Math.sin(a) * 0.06, mane);
        tuft.rotation.x = -a;
        const c = put(new THREE.ConeGeometry(0.014, 0.06, 4), i % 2 ? pale : ice, -0.018, 0.022, 0, 0, 0, 0.95, tuft);
        tufts.push({ tuft, c, a });
      }
      const mk = spring(14, 0.35), kick = spring(18, 0.45);
      let lastShot = null, jaw = 0, prevReady = 1, t = 0, lastDraw = null;
      g.userData.muzzle = 0.5;
      g.userData.height = 0.06;
      g.userData.sight = 0.13;
      g.userData.tick = (dt, st) => {
        t += dt;
        const charge = st.charge || 0, ready = st.ready === undefined ? 1 : st.ready;
        const since = st.shotAt === undefined ? 9 : (st.time || 0) - st.shotAt;
        if (lastShot !== null && st.shotAt > lastShot) { mk.v += 9; kick.v += 7; jaw = 1; }
        if (st.shotAt !== undefined && (lastShot === null || st.shotAt > lastShot)) lastShot = st.shotAt;
        stepSpring(mk, dt); stepSpring(kick, dt);
        // Jaws: part as it winds up, gape on the howl, close slowly after.
        jaw = Math.max(0, jaw - dt * 2.4);
        const open = Math.max(charge * 0.45, ease(jaw) * 0.75, since < 0.06 ? 0.75 : 0);
        upper.rotation.z = open * 0.55;
        lower.rotation.z = -open * 0.7;
        // Core: grows with the wind-up, flares on the howl, gone while it recharges.
        const flare = since >= 0 && since < 0.18 ? 1 - since / 0.18 : 0;
        core.scale.setScalar(Math.max(0.05, charge * 1.2 + flare * 1.6 + (ready >= 1 ? 0.25 + Math.sin(t * 6) * 0.06 : ready * 0.2)));
        coreMat.color.setHex(flare > 0 ? 0xffffff : 0x9ae8ff);
        // Ears go flat as it winds up, spring up after, and one flicks when it is ready again.
        if (prevReady < 1 && ready >= 1) ears[Math.random() < 0.5 ? 0 : 1].twitch = 1;
        prevReady = ready;
        const draw = st.draw === undefined ? 9 : st.draw;
        const perk = draw < 0.7 ? backOut(seg(draw, 0.15, 0.6)) : 1;
        if (lastDraw !== null && draw < lastDraw) mk.v += 4;
        lastDraw = draw;
        for (const e of ears) {
          e.twitch = Math.max(0, e.twitch - dt * 4);
          e.ear.rotation.z = -charge * 1.1 - mk.x * 0.12 + Math.sin(e.twitch * Math.PI * 3) * 0.3 * e.twitch - (1 - perk) * 1.3;
        }
        // Mane bristles on the howl and with the wind-up.
        const bristle = Math.max(0, mk.x * 0.5) + charge * 0.35;
        for (const q of tufts) { q.c.rotation.z = 0.95 + bristle * 0.6; q.c.scale.setScalar(1 + bristle * 0.3); q.tuft.rotation.y = Math.sin(t * 3 + q.a * 2) * 0.05; }
        // Head nods back with the kick; eyes burn with the charge and dim while it recharges.
        head.position.x = 0.33 - kick.x * 0.012;
        head.rotation.z = kick.x * 0.08 + Math.sin(t * 40) * 0.01 * charge;
        const glow = ready < 1 ? 0.25 + ready * 0.5 : 0.85 + charge * 0.15;
        eyeMat.color.setRGB(0.37 * glow + charge * 0.5, 0.85 * glow + charge * 0.15, glow);
        for (const e of eyes) e.scale.setScalar(1 + charge * 0.4 + flare * 0.6);
        trig.rotation.z = 0.3 - Math.min(1, charge * 2) * 0.3;
        const n = st.ammo === undefined ? 3 : Math.round(st.ammo * 3);
        cells.forEach((m, i) => {
          // The next cell fills up as the wait runs down.
          const filling = i === n - 1 && ready < 1;
          const k = i < n ? (filling ? ready : 1) : 0;
          m.color.setRGB(0.06 + 0.31 * k, 0.1 + 0.75 * k, 0.14 + 0.86 * k);
        });
      };
      g.userData.tick(0, {});
      return g;
    }
  }

  // Projectiles drawn by fx: an eyeball trailing its nerve, and a tumbling bottle.
  function projectile(kit, type) {
    const { THREE } = kit;
    const g = new THREE.Group();
    if (type === 'stay') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 18, 12), new THREE.MeshBasicMaterial({ map: kit.texture(eyeMap()) }));
      // lookAt points +z along the flight; the iris (u = 0.5) faces -x on a sphere, so turn it forward.
      m.rotation.y = -Math.PI / 2;
      g.add(m);
      const nerve = [];
      for (let i = 0; i <= 10; i++) nerve.push(new THREE.Vector3(Math.sin(i * 0.9) * 0.02, Math.cos(i * 0.7) * 0.015, -0.06 - i * 0.035));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(nerve), 20, 0.012, 5), new THREE.MeshBasicMaterial({ color: 0xc8302a })));
      g.userData.spin = m;
    } else if (type === 'bottle') {
      const b = build(kit, 'bottle');
      b.scale.setScalar(1.3);
      b.rotation.y = -Math.PI / 2;
      g.add(b);
      g.userData.tumble = b;
    } else if (type === 'bone') {
      // A howling green skull, jaw wide, trailing a tail of ghost fire.
      const glow = new THREE.MeshBasicMaterial({ color: 0xcaffb0 });
      const dark = new THREE.MeshBasicMaterial({ color: 0x0c2a10 });
      const fire = new THREE.MeshBasicMaterial({ color: 0x4cff5a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
      const head = new THREE.Group();
      g.add(head);
      const cran = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), glow);
      cran.scale.set(0.9, 0.95, 1.05);
      head.add(cran);
      // Facing +z (lookAt points +z along the flight).
      for (const s of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), dark);
        e.position.set(s * 0.028, 0.012, 0.058);
        head.add(e);
      }
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.02, 3), dark);
      nose.position.set(0, -0.016, 0.07); nose.rotation.x = Math.PI;
      head.add(nose);
      const jaw = new THREE.Group();
      jaw.position.set(0, -0.04, 0.0);
      const mand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.08), glow);
      mand.position.set(0, -0.012, 0.03);
      jaw.add(mand);
      head.add(jaw);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.42, 12, 1, true), fire);
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -0.24;
      g.add(tail);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), fire);
      g.add(core);
      g.userData.skull = { head, jaw, tail, core };
      b.scale.setScalar(1.25);
      g.add(b);
      g.userData.tumble = b;
      g.userData.live = b;
    }
    return g;
  }

  Object.assign(RH, { loot: { build, projectile, stayPattern, wolf, wolfBadge, eyeMap, boneMap } });
})(globalThis.RH = globalThis.RH || {});
