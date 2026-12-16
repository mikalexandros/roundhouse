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
        g.drawImage(img, sx, sy, s, s, x * cell + 2, y * cell + 2, cell - 4, cell - 4);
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
    const chrome = L.metal('#c4c8cc', 0.16, 0.92), iron = L.metal('#2a2a2e', 0.55, 0.6), rubber = L.grip('#19181a', 0.88);
    const eyeMat = new THREE.MeshStandardMaterial({ map: kit.texture(eyeMap()), roughness: 0.25, metalness: 0, emissive: 0x1a1816 });

    if (type === 'stay') {
      // Two pistols bolted side by side, both skinned in the picture, an eyeball loaded in each muzzle.
      const tex = kit.texture(stayPattern(), true);
      tex.repeat.set(1, 1);
      const skin = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.15, emissive: 0x0c0c0c });
      // UVs in metres over a 0.12 m tile, so the picture repeats along the slide.
      const slideGeo = kit.box(0.25, 0.05, 0.032, 0.1);
      const frameGeo = kit.box(0.2, 0.026, 0.03, 0.1);
      for (const s of [-1, 1]) {
        const z = s * 0.024;
        put(slideGeo, skin, 0.08, 0.08, z);
        put(frameGeo, skin, 0.06, 0.044, z);
        tube(0.0105, 0.016, chrome, 0.208, 0.078, z);
        // The eyeball sitting in the muzzle, looking out.
        put(new THREE.SphereGeometry(0.016, 18, 12), eyeMat, 0.222, 0.078, z, 0, -Math.PI / 2, 0);
        box(0.01, 0.012, 0.005, chrome, 0.18, 0.11, z);
        box(0.014, 0.01, 0.016, chrome, -0.03, 0.109, z);
        // Grips, one for each hand's worth, joined.
        box(0.05, 0.12, 0.028, rubber, -0.012, -0.012, z, -0.22);
        box(0.052, 0.012, 0.03, chrome, -0.026, -0.072, z, -0.22);
      }
      // Bridge plates holding the pair together, gold.
      const gold = L.metal('#d8a83c', 0.28, 0.9);
      for (const x of [-0.02, 0.12]) box(0.026, 0.06, 0.07, gold, x, 0.066, 0);
      box(0.24, 0.006, 0.066, gold, 0.08, 0.108, 0);
      put(new THREE.TorusGeometry(0.024, 0.004, 6, 14, Math.PI), chrome, 0.034, 0.03, 0, 0, 0, Math.PI);
      g.userData.muzzle = 0.23;
      g.userData.height = 0.078;
      g.userData.sight = 0.118;
      return g;
    }

    if (type === 'bottle') {
      // A green glass bottle with a cloth rag in the neck (no fire in this one) and a label.
      const glass = new THREE.MeshStandardMaterial({ color: 0x2f7a3a, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.72, envMap: L.env, envMapIntensity: 1.2 });
      const liquid = new THREE.MeshBasicMaterial({ color: 0xf8f6d8 });
      const pts = [[0.0, -0.1], [0.036, -0.1], [0.04, -0.094], [0.04, 0.04], [0.032, 0.07], [0.014, 0.094], [0.013, 0.14], [0.016, 0.146], [0.0, 0.146]].map((p) => new THREE.Vector2(p[0], p[1]));
      const body = put(new THREE.LatheGeometry(pts, 20), glass, 0, 0, 0);
      // Lying along the throw, neck forward.
      body.rotation.z = -Math.PI / 2;
      body.position.set(0.04, 0.03, 0);
      // Glowing white powder inside: the flash waiting.
      const core = put(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 14), liquid, -0.0, 0.03, 0, 0, 0, -Math.PI / 2);
      core.scale.set(1, 1, 1);
      const label = new THREE.MeshStandardMaterial({ map: kit.texture(bottleLabel()), roughness: 0.7, side: THREE.DoubleSide });
      put(new THREE.CylinderGeometry(0.0408, 0.0408, 0.07, 24, 1, true), label, 0.02, 0.03, 0, 0, 0, -Math.PI / 2);
      const rag = L.cloth('#cfc2a0');
      put(new THREE.CylinderGeometry(0.012, 0.016, 0.05, 8), rag, 0.2, 0.03, 0, 0, 0, -Math.PI / 2);
      put(new THREE.SphereGeometry(0.018, 8, 6), rag, 0.23, 0.036, 0.004);
      g.userData.muzzle = 0.24;
      g.userData.height = 0.03;
      g.userData.sight = 0.09;
      return g;
    }

    // Yaraskyeet: a navy and ice-blue cannon shaped from the wolf mark, the head on its flanks.
    const navy = L.paint('#13305a', '#3a3f48', 0.36, 0x02060e), ice = L.paint('#4cc4ec', '#55606a', 0.34, 0x06202c), pale = L.paint('#b9cbe6', '#55606a', 0.38, 0x0c1218);
    const blue = kit.glow(0x5fd8ff);
    tube(0.052, 0.36, navy, 0.2, 0.06, 0, 0.044, 20);
    // Ears: two swept fins on top, like the logo's.
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(0.09, 0); sh.lineTo(-0.02, 0.11); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 });
      const fin = put(geo, s > 0 ? ice : pale, 0.02, 0.1, s * 0.03 - 0.006, s * 0.25, 0, 0);
      fin.userData.fin = true;
    }
    // Muzzle: a snout that flares into an ice ring and a glowing eye-blue core.
    put(kit.cyl(0.075, 0.046, 0.1, 22, T, true), L.both(ice), 0.42, 0.06, 0, 0, 0, -Math.PI / 2);
    put(new THREE.TorusGeometry(0.075, 0.009, 8, 26), pale, 0.47, 0.06, 0, 0, Math.PI / 2, 0);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0x5fd8ff });
    const core = put(new THREE.SphereGeometry(0.036, 16, 12), coreMat, 0.44, 0.06, 0);
    // Fur-like teeth around the snout.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      put(new THREE.ConeGeometry(0.01, 0.05, 6), pale, 0.495, 0.06 + Math.sin(a) * 0.066, Math.cos(a) * 0.066, 0, 0, -Math.PI / 2);
    }
    // Two cells, one per shot, along the top: lit while loaded.
    const cells = [];
    for (let i = 0; i < 2; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0x5fd8ff });
      tube(0.016, 0.07, m, 0.1 + i * 0.09, 0.118, 0);
      tube(0.019, 0.01, chrome, 0.065 + i * 0.09, 0.118, 0);
      tube(0.019, 0.01, chrome, 0.135 + i * 0.09, 0.118, 0);
      cells.push(m);
    }
    // Body and grip.
    box(0.2, 0.07, 0.07, navy, 0.0, 0.04, 0);
    box(0.05, 0.13, 0.044, rubber, -0.03, -0.04, 0, -0.22);
    box(0.054, 0.014, 0.05, ice, -0.044, -0.104, 0, -0.22);
    put(new THREE.TorusGeometry(0.026, 0.004, 6, 14, Math.PI), chrome, 0.03, 0.0, 0, 0, 0, Math.PI);
    box(0.012, 0.016, 0.006, iron, -0.08, 0.135, 0);
    box(0.01, 0.014, 0.004, iron, 0.3, 0.12, 0);
    // The wolf medallion on each side.
    const face = new THREE.MeshBasicMaterial({ map: kit.texture(wolfBadge()), transparent: true, alphaTest: 0.4 });
    for (const s of [-1, 1]) {
      const holder = new THREE.Group();
      holder.position.set(0.0, 0.045, s * 0.037);
      holder.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(holder);
      put(new THREE.CylinderGeometry(0.052, 0.052, 0.008, 28), chrome, 0, 0, -0.003, Math.PI / 2, 0, 0, holder);
      put(new THREE.CircleGeometry(0.047, 32), face, 0, 0, 0.0015, 0, 0, 0, holder);
    }
    let pulse = 0;
    g.userData.muzzle = 0.5;
    g.userData.height = 0.06;
    g.userData.sight = 0.14;
    // loaded: shots left (0 to 2) as a fraction, ready: 0 just fired to 1 ready.
    g.userData.animate = (dt, ready, windup, loaded) => {
      pulse += dt * (ready < 1 ? 2 : 5);
      core.scale.setScalar(ready < 1 ? 0.3 + ready * 0.5 : 1 + Math.sin(pulse) * 0.12);
      coreMat.color.setHex(ready < 1 ? 0x1a4a66 : 0x5fd8ff);
      const n = loaded === undefined ? 2 : Math.round(loaded * 2);
      cells.forEach((m, i) => m.color.setHex(i < n ? 0x5fd8ff : 0x0e1a24));
    };
    g.userData.animate(0, 1, 0, 1);
    return g;
  }

  // Projectiles drawn by fx: an eyeball, a tumbling bottle, the wolf bolt.
  function projectile(kit, type) {
    const { THREE } = kit;
    const g = new THREE.Group();
    if (type === 'stay') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ map: kit.texture(eyeMap()) }));
      // Faces forward along +z (lookAt); the iris is at u = 0.5, which faces -x on a sphere.
      m.rotation.y = Math.PI / 2;
      g.add(m);
    } else if (type === 'bottle') {
      const b = build(kit, 'bottle');
      b.scale.setScalar(1.3);
      b.rotation.y = -Math.PI / 2;
      g.add(b);
      g.userData.tumble = b;
    } else {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.texture(wolf()), transparent: true, depthWrite: false }));
      s.scale.set(0.5, 0.68, 1);
      g.add(s);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.texture(RH.art.puff(false)), color: 0x40b8ff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.set(1.1, 1.1, 1);
      g.add(glow);
    }
    return g;
  }

  Object.assign(RH, { loot: { build, projectile, stayPattern, wolf, wolfBadge, eyeMap } });
})(globalThis.RH = globalThis.RH || {});
