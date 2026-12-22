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

  // ---------- bone shapes ----------
  // Shared by the Skeleton Gun, its ghost skull and the skeletons of src/bones.js. Every shape is
  // one geometry (several primitives baked together), sized in whatever units the caller scales to.
  let boneKitCache = null;
  function boneKit(THREE) {
    if (boneKitCache && boneKitCache.THREE === THREE) return boneKitCache;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const gauss = (dx, dy, dz, rx, ry, rz) => Math.exp(-((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + (dz * dz) / (rz * rz)));
    const sm = (v, a, b) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

    // Non-indexed geometries (position, normal, uv) into one.
    function merge(gs) {
      let n = 0;
      for (const g of gs) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      let o = 0;
      for (const g of gs) {
        const c = g.attributes.position.count;
        pos.set(g.attributes.position.array, o * 3);
        if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
        o += c;
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      out.computeBoundingSphere();
      return out;
    }
    // [geometry, x, y, z, rx, ry, rz, sx, sy, sz] each, placed and merged.
    function bake(list) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      return merge(list.map(([geo, x, y, z, rx, ry, rz, sx, sy, sz]) => {
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        m.compose(V(x || 0, y || 0, z || 0), q.setFromEuler(e.set(rx || 0, ry || 0, rz || 0)), V(sx || 1, sy || 1, sz || 1));
        g.applyMatrix4(m);
        return g;
      }));
    }

    // A long bone along y, centred: a slim waisted shaft that swells into a knobbly end at each
    // side, the ends doubled into two rounded condyles like a real femur or humerus.
    // o.head: a ball on a short neck at the top (a femur). o.flat: squash across (a rib or sternum).
    function longBone(len, r, o) {
      o = o || {};
      const pts = [], N = 22, cap = r * 0.55;
      pts.push(new THREE.Vector2(0.0001, -len / 2 - cap * 0.2));
      pts.push(new THREE.Vector2(r * 0.62, -len / 2 + cap * 0.05));
      for (let i = 1; i < N; i++) {
        const t = i / N, y = -len / 2 + t * len;
        const ends = Math.exp(-Math.pow(t / 0.13, 2)) + Math.exp(-Math.pow((1 - t) / 0.13, 2));
        const waist = 0.55 + 0.06 * Math.sin(t * Math.PI * 3);
        pts.push(new THREE.Vector2(r * (waist + 0.55 * ends), y));
      }
      pts.push(new THREE.Vector2(r * 0.62, len / 2 - cap * 0.05));
      pts.push(new THREE.Vector2(0.0001, len / 2 + cap * 0.2));
      const list = [[new THREE.LatheGeometry(pts, 16)]];
      const cs = new THREE.SphereGeometry(1, 16, 12);
      for (const s of [-1, 1]) {
        const y = s * (len / 2 - r * 0.2);
        list.push([cs, -r * 0.42, y, 0, 0, 0, 0, r * 0.62, r * 0.56, r * 0.72]);
        list.push([cs, r * 0.42, y, 0, 0, 0, 0, r * 0.6, r * 0.54, r * 0.7]);
      }
      if (o.head) {
        list.push([new THREE.CylinderGeometry(r * 0.42, r * 0.5, r * 1.6, 10), r * 0.75, len / 2 + r * 0.2, 0, 0, 0, -0.9]);
        list.push([cs, r * 1.35, len / 2 + r * 0.75, 0, 0, 0, 0, r * 0.85, r * 0.85, r * 0.85]);
      }
      const g = bake(list);
      if (o.flat) g.scale(o.flat, 1, 1);
      return g;
    }

    // A vertebra with its axis along x: a rimmed, waisted body, the arch over the canal, the spine
    // rising and raking back, and the two side processes.
    function vertebra(r) {
      const body = [];
      const N = 8;
      for (let i = 0; i <= N; i++) { const t = i / N; body.push(new THREE.Vector2(r * (0.82 + 0.18 * Math.pow(Math.abs(t - 0.5) * 2, 2)), -r * 0.5 + t * r)); }
      const cone = new THREE.ConeGeometry(1, 1, 7);
      return bake([
        [new THREE.LatheGeometry(body, 20), 0, 0, 0, 0, 0, Math.PI / 2],
        [new THREE.TorusGeometry(r * 0.88, r * 0.12, 8, 24), -r * 0.48, 0, 0, 0, Math.PI / 2, 0],
        [new THREE.TorusGeometry(r * 0.88, r * 0.12, 8, 24), r * 0.48, 0, 0, 0, Math.PI / 2, 0],
        [new THREE.TorusGeometry(r * 0.52, r * 0.2, 8, 20, Math.PI), 0, r * 0.95, 0, 0, Math.PI / 2, 0],
        [cone, -r * 0.55, r * 2.15, 0, 0, 0, 0.55, r * 0.3, r * 1.9, r * 0.22],
        [cone, 0, r * 1.15, r * 1.35, 1.25, 0, 0, r * 0.26, r * 1.4, r * 0.3],
        [cone, 0, r * 1.15, -r * 1.35, -1.25, 0, 0, r * 0.26, r * 1.4, r * 0.3],
      ]);
    }

    // A tooth along +y: a root that tapers to a point, a waist, a crown. sharp: a fang.
    function tooth(h, sharp) {
      const p = sharp
        ? [[0.0001, -0.5], [0.1, -0.36], [0.16, -0.1], [0.2, 0.1], [0.15, 0.3], [0.0001, 0.5]]
        : [[0.0001, -0.5], [0.12, -0.32], [0.15, -0.05], [0.23, 0.18], [0.22, 0.38], [0.12, 0.48], [0.0001, 0.5]];
      return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x * h, y * h)), 8);
    }

    // A tube along a smooth curve whose thickness changes along it (r: a number, [from, to] or a
    // function of 0..1), knuckles on the open ends.
    function taper(points, r, segs, radial, closed) {
      segs = segs || 24; radial = radial || 7;
      const curve = new THREE.CatmullRomCurve3(points.map((p) => V(p[0], p[1], p[2])), !!closed, 'centripetal');
      const g = new THREE.TubeGeometry(curve, segs, 1, radial, !!closed);
      const rf = typeof r === 'function' ? r : Array.isArray(r) ? (t) => r[0] + (r[1] - r[0]) * t : () => r;
      const pos = g.attributes.position, c = V(0, 0, 0);
      for (let i = 0; i <= segs; i++) {
        curve.getPointAt(Math.min(1, i / segs), c);
        const rr = rf(i / segs);
        for (let j = 0; j <= radial; j++) {
          const k = i * (radial + 1) + j;
          pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * rr, c.y + (pos.getY(k) - c.y) * rr, c.z + (pos.getZ(k) - c.z) * rr);
        }
      }
      if (closed) return g;
      const list = [[g]], ks = new THREE.SphereGeometry(1, 9, 7);
      const a = curve.getPointAt(0), b = curve.getPointAt(1);
      list.push([ks, a.x, a.y, a.z, 0, 0, 0, rf(0) * 1.3, rf(0) * 1.3, rf(0) * 1.3]);
      list.push([ks, b.x, b.y, b.z, 0, 0, 0, rf(1) * 1.3, rf(1) * 1.3, rf(1) * 1.3]);
      return bake(list);
    }

    // A skull about 2 across, facing +x, y up: cranium, brow, cheekbones, deep sockets, the nose
    // hole, teeth; the jaw apart so it can move. holes: dark inlays for the sockets and nose.
    // eyes: where a glow sits in each socket. pivot: the jaw's hinge.
    function skull() {
      const g = new THREE.SphereGeometry(1, 44, 32);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        let X = x * 1.12, Y = y * 0.98, Z = z * 0.9;
        const low = sm(-y, 0.05, 0.85), front = sm(x, -0.1, 0.85);
        Z *= 1 - 0.3 * low * front;
        X += 0.1 * sm(-y, 0.15, 0.7) * sm(x, 0.3, 0.9);
        if (Y < -0.6) Y = -0.6 + (Y + 0.6) * 0.3;
        X += 0.1 * gauss(x - 0.9, y - 0.22, z, 0.25, 0.12, 0.75);
        for (const s of [-1, 1]) {
          Z += s * 0.12 * gauss(x - 0.5, y + 0.3, z - s * 0.72, 0.25, 0.14, 0.2);
          X -= 0.42 * gauss(x - 0.92, y - 0.02, z - s * 0.37, 0.2, 0.2, 0.19);
          Z -= s * 0.09 * gauss(x - 0.2, y - 0.08, z - s * 0.88, 0.3, 0.25, 0.25);
        }
        X -= 0.3 * gauss(x - 0.98, y + 0.32, z, 0.12, 0.14, 0.09);
        p.setXYZ(i, X, Y, Z);
      }
      g.computeVertexNormals();
      const teeth = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 7 - 0.5) * 1.9, sharp = i === 1 || i === 6;
        teeth.push([tooth(0.2, sharp), 0.84 * Math.cos(a) + 0.1, -0.66, 0.45 * Math.sin(a), 0, -a, Math.PI]);
      }
      const head = bake([[g], ...teeth]);
      const holes = bake([
        [new THREE.SphereGeometry(1, 12, 10), 0.66, 0.0, 0.37, 0, 0, 0, 0.1, 0.19, 0.17],
        [new THREE.SphereGeometry(1, 12, 10), 0.66, 0.0, -0.37, 0, 0, 0, 0.1, 0.19, 0.17],
        [new THREE.ConeGeometry(1, 1, 3), 0.86, -0.3, 0, 0, 0, Math.PI, 0.06, 0.2, 0.09],
      ]);
      const pivot = [-0.12, -0.36, 0];
      const jaw = [
        [-0.12, 0.0, -0.6], [-0.05, -0.36, -0.6], [0.3, -0.5, -0.5], [0.72, -0.5, -0.24], [0.86, -0.5, 0],
        [0.72, -0.5, 0.24], [0.3, -0.5, 0.5], [-0.05, -0.36, 0.6], [-0.12, 0.0, 0.6],
      ].map(([x, y, z]) => [x - pivot[0], y - pivot[1], z]);
      const lower = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 7 - 0.5) * 1.8;
        lower.push([tooth(0.17, i === 1 || i === 6), 0.74 * Math.cos(a) + 0.06 - pivot[0], -0.38 - pivot[1], 0.4 * Math.sin(a), 0, -a, 0]);
      }
      const jawGeo = bake([[taper(jaw, (t) => 0.07 + 0.05 * Math.sin(t * Math.PI), 40, 8)], [new THREE.SphereGeometry(1, 10, 8), 0.95 - pivot[0], -0.5 - pivot[1], 0, 0, 0, 0, 0.1, 0.09, 0.14], ...lower]);
      return { head, holes, jaw: jawGeo, eyes: [[0.7, 0.0, 0.37], [0.7, 0.0, -0.37]], pivot };
    }

    boneKitCache = { THREE, merge, bake, longBone, vertebra, tooth, taper, skull };
    return boneKitCache;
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

  // A gun can pass from one fighter to another (src/view.js keeps a rack): st.who tells them apart, so the last
  // holder's shots and draws are forgotten; st.again: this one has held one like it before.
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
    const box = (w, h, d, m, x, y, z, rz, parent) => put(RH.models.roundBox(kit, w, h, d, T), m, x, y, z, 0, 0, rz || 0, parent);
    const tube = (r, len, m, x, y, z, r2, seg, parent) => put(RH.models.ringCyl(kit, r2 === undefined ? r : r2, r, len, seg && seg <= 8 ? seg : Math.max(24, (seg || 16) * 2), T), m, x, y, z, 0, 0, -Math.PI / 2, parent);
    const group = (x, y, z, parent) => { const q = new THREE.Group(); q.position.set(x, y, z); (parent || g).add(q); return q; };
    const chrome = L.metal('#c4c8cc', 0.16, 0.92), iron = L.metal('#2a2a2e', 0.55, 0.6), rubber = L.grip('#19181a', 0.88);
    const eyeTex = kit.texture(eyeMap());

    if (type === 'stay') return stayConnected();
    if (type === 'bottle') return flesBeng();
    if (type === 'boogie') return bootgetBomb();
    if (type === 'bone') return skeletonGun();
    return yaraskyeet();

    // ===== Skeleton Gun =====
    // A gun-shaped skeleton, open all through so you see between the bones.
    //   Barrel: vertebra rings on three slender bones, a crown of teeth at the muzzle, a fang sight.
    //   Receiver: a spine of real vertebrae over curved, tapering ribs and a breastbone; the green
    //   soul floats inside.
    //   Grip: radius and ulna with a hand's four fingers wrapped round the front; the index finger
    //   curls into the trigger guard.
    //   Stock: a truss of long bones ending in a ring of bone, the ammo souls glowing in its gaps.
    //   Rear sight: a carved skull with burning eyes and a working jaw.
    //   Around it all, loose bones drift in orbit; a shot blasts them out and they swirl back.
    function skeletonGun() {
      const K = boneKit(THREE);
      const boneTex = kit.texture(boneMap(), true);
      const bone = new THREE.MeshStandardMaterial({ map: boneTex, color: 0xf4ecd8, roughness: 0.6, metalness: 0.02, emissive: 0x0c0904, envMap: L.env, envMapIntensity: 0.3 });
      const aged = new THREE.MeshStandardMaterial({ map: boneTex, color: 0xc8b48e, roughness: 0.74, metalness: 0.02, envMap: L.env, envMapIntensity: 0.22 });
      const ghostBone = new THREE.MeshStandardMaterial({ map: boneTex, color: 0xe8f4d8, roughness: 0.55, metalness: 0.02, emissive: 0x1a4a14, emissiveIntensity: 0.4, envMap: L.env, envMapIntensity: 0.3 });
      const hollow = new THREE.MeshBasicMaterial({ color: 0x060504 });
      const glowOf = (o) => new THREE.MeshBasicMaterial({ color: 0x7aff68, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
      const soulMat = glowOf(0.95), haloMat = glowOf(0.2), coreMat = glowOf(0.3);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x9cff7a });
      const mesh = (geo, m, parent, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); (parent || g).add(o); return o; };

      // Pieces hang on groups with a home spot, so they can fly in on the draw.
      const parts = [];
      const piece = (x, y, z, order, parent) => {
        const q = group(x, y, z, parent);
        const a = Math.random() * TAU;
        parts.push({ q, x, y, z, order, sx: Math.cos(a) * 0.2, sy: -0.08 - Math.random() * 0.18, sz: Math.sin(a) * 0.18, rx: (Math.random() - 0.5) * 7, rz: (Math.random() - 0.5) * 5, j: Math.random() * TAU });
        return q;
      };
      // A long bone from a to b (same units as the gun), as a list entry for K.bake.
      const Y = new THREE.Vector3(0, 1, 0), dv = new THREE.Vector3(), qq = new THREE.Quaternion(), ee = new THREE.Euler();
      const span = (a, b, r, o) => {
        dv.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const l = dv.length();
        ee.setFromQuaternion(qq.setFromUnitVectors(Y, dv.normalize()));
        return [K.longBone(l, r, o), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, ee.x, ee.y, ee.z];
      };

      // ---- barrel ----
      const BL = 0.29, BR = 0.021;
      const barrel = piece(0.135, 0.062, 0, 3);
      const rails = [];
      for (let k = 0; k < 3; k++) {
        const a = Math.PI / 2 + (k / 3) * TAU, y = Math.cos(a) * BR, z = Math.sin(a) * BR;
        rails.push(span([0, y, z], [BL, y, z], 0.0042));
      }
      mesh(K.bake(rails), bone, barrel);
      const ringGeo = K.bake([
        [new THREE.TorusGeometry(BR, 0.0036, 10, 36), 0, 0, 0, 0, Math.PI / 2, 0],
        ...[0, 1, 2].map((k) => { const a = (k / 3) * TAU + Math.PI / 6; return [K.tooth(0.012, true), 0, Math.cos(a) * (BR + 0.006), Math.sin(a) * (BR + 0.006), a, 0, 0]; }),
      ]);
      const glowRing = new THREE.TorusGeometry(BR, 0.007, 6, 26);
      const rings = [];
      for (let i = 0; i < 7; i++) {
        const rg = group(0.012 + (i / 6) * (BL - 0.024), 0, 0, barrel);
        mesh(ringGeo, i % 2 ? aged : bone, rg);
        const gm = glowOf(0);
        const gl = mesh(glowRing, gm, rg); gl.rotation.y = Math.PI / 2;
        rings.push({ rg, gm, i });
      }
      const core = mesh(new THREE.CylinderGeometry(0.003, 0.003, BL, 6), coreMat, barrel, BL / 2);
      core.rotation.z = Math.PI / 2;
      const bead = mesh(new THREE.SphereGeometry(0.011, 12, 10), soulMat, barrel);
      // Fang front sight.
      mesh(K.tooth(0.04, true), bone, barrel, BL - 0.012, BR + 0.022);
      // Crown of teeth round the muzzle, each on its own hinge.
      const crown = [];
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU;
        const h = group(BL + 0.002, Math.cos(a) * BR, Math.sin(a) * BR, barrel);
        h.rotation.x = a;
        const tm = mesh(K.tooth(0.024, k % 2 === 0), k % 3 ? bone : aged, h, 0.01, 0, 0);
        tm.rotation.z = -Math.PI / 2;
        crown.push(h);
      }

      // ---- receiver: spine, ribs, breastbone, soul ----
      const verts = [];
      const vgeo = K.vertebra(0.0088);
      for (let i = 0; i < 8; i++) {
        const v = piece(-0.078 + i * 0.027, 0.106, 0, 2 + i * 0.22);
        mesh(vgeo, i % 2 ? aged : bone, v).rotation.x = (i % 2) * 0.05;
        verts.push(v);
      }
      const cage = piece(0.02, 0.0, 0, 1.5);
      mesh(K.bake([span([-0.075, 0.004, 0], [0.13, 0.008, 0], 0.0062, { flat: 0.55 })]), aged, cage);
      const ribs = [];
      for (let i = 0; i < 5; i++) {
        const x0 = -0.06 + i * 0.038, w = 0.04 - Math.abs(i - 2) * 0.003;
        const geo = K.taper([[0, 0, 0], [0.006, -0.012, 0.03], [0.014, -0.045, w], [0.022, -0.078, w * 0.7], [0.026, -0.094, 0.006]], [0.0042, 0.0024], 28, 7);
        for (const s of [-1, 1]) {
          const hinge = group(x0, 0.098, s * 0.008, cage);
          const m = mesh(geo, (i + (s > 0 ? 1 : 0)) % 2 ? aged : bone, hinge);
          m.scale.z = s;
          ribs.push({ hinge, s, i });
        }
      }
      const soul = mesh(new THREE.SphereGeometry(0.019, 28, 20), soulMat, cage, 0.035, 0.052);
      const halo = mesh(new THREE.SphereGeometry(0.034, 16, 12), haloMat, cage, 0.035, 0.052);
      const wisps = [];
      for (let i = 0; i < 7; i++) wisps.push({ m: mesh(new THREE.SphereGeometry(0.0038, 6, 5), soulMat, cage), a: Math.random() * TAU, r: 0.02 + Math.random() * 0.012, sp: 2 + Math.random() * 1.5 });

      // ---- grip: forearm bones, a hand wrapped round them ----
      const grip = piece(-0.02, 0.0, 0, 0);
      const fT = [0.016, 0.004, 0], fB = [-0.016, -0.114, 0], bT = [-0.026, 0.008, 0], bB = [-0.058, -0.108, 0];
      const carpal = new THREE.SphereGeometry(1, 9, 7);
      mesh(K.bake([
        span(fT, fB, 0.0072), span(bT, bB, 0.0082),
        ...[[-0.004, 0.012, -0.006], [-0.014, 0.014, 0.005], [-0.024, 0.01, -0.004], [0.006, 0.01, 0.005], [-0.034, -0.118, 0], [-0.046, -0.114, 0.004], [-0.024, -0.118, -0.004]]
          .map(([x, y, z], i) => [carpal, x, y, z, i, i * 0.7, 0, 0.0068, 0.0058, 0.0062]),
      ]), bone, grip);
      // Four fingers: from the back bone across and round the front, each in three phalanges.
      const fingers = [];
      for (let i = 0; i < 4; i++) {
        const k = 0.22 + i * 0.2;
        const bx = bT[0] + (bB[0] - bT[0]) * k, by = bT[1] + (bB[1] - bT[1]) * k;
        const fx = fT[0] + (fB[0] - fT[0]) * k, fy = fT[1] + (fB[1] - fT[1]) * k;
        const fg = group(bx, by, 0, grip);
        const pts = [[0, 0, 0.009], [fx - bx - 0.008, fy - by + 0.004, 0.011], [fx - bx + 0.008, fy - by - 0.002, 0.004], [fx - bx + 0.006, fy - by - 0.016, -0.004]];
        mesh(K.taper(pts, [0.0045, 0.003], 20, 6), i % 2 ? aged : bone, fg);
        for (const p of pts.slice(1, 3)) mesh(carpal, bone, fg, p[0], p[1], p[2]).scale.setScalar(0.0047);
        fingers.push({ fg, i });
      }

      // ---- trigger: the index finger curls under into the guard; its tip is the trigger ----
      const guard = piece(0.016, 0.004, 0, 0.6);
      mesh(K.taper([[0, 0, 0], [0.022, -0.018, 0], [0.046, -0.024, 0], [0.06, -0.008, 0], [0.054, 0.006, 0]], [0.0042, 0.0032], 26, 7), bone, guard);
      const trig = group(0.016, 0.0, 0, guard);
      mesh(K.taper([[0, 0, 0], [0.002, -0.009, 0], [-0.003, -0.018, 0]], [0.0035, 0.0028], 12, 6), aged, trig);

      // ---- stock ----
      const stock = piece(-0.078, 0.0, 0, 3.6);
      const sTop = [[0, 0.1, 0], [-0.222, 0.084, 0]], sBot = [[0.014, 0.022, 0], [-0.222, -0.008, 0]];
      const along = (s2, k) => [s2[0][0] + (s2[1][0] - s2[0][0]) * k, s2[0][1] + (s2[1][1] - s2[0][1]) * k, 0];
      const truss = [span(sTop[0], sTop[1], 0.0064), span(sBot[0], sBot[1], 0.0064)];
      for (let i = 0; i < 4; i++) truss.push(span(along(sTop, 0.08 + i * 0.24 + (i % 2 ? 0.2 : 0)), along(sBot, 0.08 + i * 0.24 + (i % 2 ? 0 : 0.2)), 0.0036));
      mesh(K.bake(truss), bone, stock);
      // Butt: a closed ring of bone like a pelvis seen end on, with two hooks.
      const ringPts = [];
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ringPts.push([0, Math.sin(a) * 0.05 + 0.038, Math.cos(a) * (0.022 + 0.006 * Math.cos(a * 2))]); }
      mesh(K.bake([
        [K.taper(ringPts, (t) => 0.0055 + 0.002 * Math.sin(t * TAU * 2), 48, 7, true)],
        [K.tooth(0.022, true), -0.004, 0.092, 0.006, 0.3, 0, 0.5],
        [K.tooth(0.022, true), -0.004, -0.016, 0.006, 0.3, 0, Math.PI - 0.5],
      ]), aged, stock, -0.226, 0, 0);
      const shells = [];
      for (let i = 0; i < 6; i++) {
        const m = new THREE.MeshBasicMaterial({ color: 0x7aff68 });
        const k = 0.12 + i * 0.15;
        const s = mesh(new THREE.SphereGeometry(0.0062, 12, 10), m, stock, -0.222 * k + 0.004, 0.061 - 0.02 * k - 0.006 * (i % 2), 0);
        shells.push({ s, m, y: s.position.y });
      }

      // ---- rear sight: the skull ----
      const SK = K.skull();
      const skull = piece(-0.095, 0.112, 0, 5);
      const head = group(0, 0, 0, skull);
      head.scale.setScalar(0.02);
      mesh(SK.head, bone, head);
      mesh(SK.holes, hollow, head);
      const eyes = SK.eyes.map((e) => mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeMat, head, e[0], e[1], e[2]));
      const jaw = group(SK.pivot[0], SK.pivot[1], 0, head);
      mesh(SK.jaw, bone, jaw);

      // ---- loose bones in orbit ----
      const loose = [];
      const looseGeos = [K.longBone(0.026, 0.0026), K.longBone(0.018, 0.0022), K.tooth(0.011, true), K.tooth(0.01), K.vertebra(0.0042), K.taper([[0, 0, 0], [0.006, -0.004, 0], [0.012, -0.004, 0], [0.016, 0.001, 0]], [0.0022, 0.0015], 10, 5)];
      const orbit = group(0.13, 0.062, 0);
      for (let i = 0; i < 12; i++) {
        const o = group(0, 0, 0, orbit);
        const m = mesh(looseGeos[i % looseGeos.length], i % 4 === 0 ? ghostBone : i % 2 ? aged : bone, o);
        m.rotation.set(Math.random() * TAU, Math.random() * TAU, 0);
        loose.push({
          o, m, a: (i / 12) * TAU + Math.random() * 0.3, r: 0.07 + (i % 3) * 0.014, x: -0.1 + (i / 11) * 0.32, sp: (i % 2 ? 0.5 : -0.42) * (0.8 + Math.random() * 0.4),
          bob: Math.random() * TAU, dx: 0, dr: 0, vdx: 0, vdr: 0, spin: new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2), fast: 0,
        });
      }

      const mk = spring(15, 0.3), kick = spring(20, 0.4);
      let who, lastShot = null, chatter = 0, t = 0, flash = 0, lastDraw = null, fid = null, fidT = 4 + Math.random() * 3, wasEmpty = false;
      g.userData.muzzle = 0.45;
      g.userData.height = 0.062;
      g.userData.sight = 0.13;
      g.userData.tick = (dt, st) => {
        if (st.who !== who) { who = st.who; lastShot = null; lastDraw = st.again ? 9 : null; }
        t += dt;
        const since = st.shotAt === undefined ? 9 : (st.time || 0) - st.shotAt;
        const fired = lastShot !== null && st.shotAt > lastShot;
        if (fired) {
          mk.v += 10; kick.v += 8; chatter = 1; flash = 1; fid = null;
          // The loose bones are blown out and forward, spinning, and swirl back on their springs.
          for (const b of loose) { b.vdr += 0.6 + Math.random() * 0.5; b.vdx += 0.5 + Math.random() * 0.9; b.fast = 1; }
        }
        if (st.shotAt !== undefined && (lastShot === null || st.shotAt > lastShot)) lastShot = st.shotAt;
        stepSpring(mk, dt); stepSpring(kick, dt);
        chatter = Math.max(0, chatter - dt * 1.6);
        flash = Math.max(0, flash - dt * 5);
        const ammo = st.ammo === undefined ? 1 : st.ammo, empty = ammo <= 0;
        const draw = st.draw === undefined ? 9 : st.draw, drawing = draw < 0.9;
        if (lastDraw !== null && draw < lastDraw) { mk.v += 3; fid = null; }
        lastDraw = draw;
        const move = st.move || 0;

        // Fidgets while it sits idle: the skull looks round, the ribs drum, the loose bones
        // circle up into a fast ring, or the vertebrae roll one by one.
        if (!drawing && since > 1.5 && !empty) {
          if (fid) { fid.t += dt; if (fid.t > fid.len) { fid = null; fidT = 5 + Math.random() * 5; } }
          else if ((fidT -= dt) <= 0) { const kind = Math.floor(Math.random() * 4); fid = { kind, t: 0, len: [1.8, 1.4, 1.6, 1.3][kind], side: Math.random() < 0.5 ? -1 : 1 }; }
        } else if (drawing || since < 1.5) fid = null;
        const fk = fid ? Math.sin(Math.min(1, fid.t / fid.len) * Math.PI) : 0;

        // Drawn: loose bones fly in and click home, grip first and the skull last.
        for (const p of parts) {
          const k = drawing ? backOut(seg(draw, 0.04 + p.order * 0.045, 0.24 + p.order * 0.05)) : 1;
          const off = 1 - k, rattle = chatter * 0.0035 * Math.sin(t * 70 + p.j);
          p.q.position.set(p.x + p.sx * off + rattle, p.y + p.sy * off + rattle * 0.6, p.z + p.sz * off);
          p.q.rotation.set(p.rx * off, 0, p.rz * off);
        }

        // Barrel: rings turn against each other; a shot runs a pulse of green through them.
        const run = since / 0.13;
        for (const r of rings) {
          const roll = fid && fid.kind === 3 ? Math.max(0, Math.sin((fid.t * 4 - r.i * 0.25) * Math.PI)) * TAU * 0.5 : 0;
          r.rg.rotation.x = empty ? r.i * 0.6 : t * (r.i % 2 ? 0.6 : -0.6) + r.i * 0.9 + roll + Math.sin(t * 50 + r.i) * 0.1 * chatter;
          const d = run * 7 - r.i;
          r.gm.opacity = (since < 0.4 ? Math.max(0, 1 - Math.abs(d) * 0.75) : 0) + (empty ? 0 : 0.05 + Math.sin(t * 3 + r.i * 0.8) * 0.035);
          r.rg.scale.setScalar(1 + Math.max(0, 1 - Math.abs(d)) * 0.25 * (since < 0.4 ? 1 : 0));
        }
        bead.visible = since < 0.13;
        bead.position.x = Math.min(1, run) * BL;
        bead.scale.setScalar(1 + flash * 0.8);
        coreMat.opacity = empty ? 0.03 : 0.22 + Math.sin(t * 9) * 0.07 + flash * 0.6;
        core.scale.set(1 + flash * 1.6, 1, 1 + flash * 1.6);
        // Teeth: bite open on the shot, chatter shut, part a little as it breathes.
        const bite = Math.max(flash * 0.95, (empty ? 0.02 : 0.05 + Math.sin(t * 2) * 0.04) + Math.abs(Math.sin(t * 40)) * 0.3 * chatter);
        crown.forEach((h, k) => { h.rotation.z = bite + Math.sin(t * 6 + k) * 0.02; });

        // Spine ripples from the muzzle back; in a fidget, each vertebra rolls in turn.
        verts.forEach((v, i) => {
          const wave = Math.max(0, Math.sin(since * 26 - (7 - i) * 0.7)) * Math.exp(-since * 6);
          v.rotation.z = -wave * 0.5 + Math.sin(t * 2 + i * 0.6) * 0.03 * move;
          v.position.y += wave * 0.01 - (empty ? 0.002 : 0);
          if (fid && fid.kind === 3) v.rotation.x += Math.max(0, Math.sin((fid.t * 3 - i * 0.18) * Math.PI)) * 0.9;
        });

        // Ribs: breathe; clench as the soul is squeezed out, flare as it leaves, settle.
        // A drum fidget runs a flare from front to back like tapping fingers.
        const breathe = Math.sin(t * 2.2) * 0.05;
        const clench = since < 0.05 ? since / 0.05 : since < 0.1 ? 1 - (since - 0.05) / 0.05 : 0;
        const out = since < 0.1 ? 0 : since < 0.5 ? Math.sin(((since - 0.1) / 0.4) * Math.PI) : 0;
        for (const r of ribs) {
          const drum = fid && fid.kind === 1 ? Math.max(0, Math.sin((fid.t * 3.2 - (4 - r.i) * 0.16) * Math.PI)) * 0.4 : 0;
          r.hinge.rotation.x = -r.s * (breathe - clench * 0.25 + out * 0.55 + drum + (empty ? 0.2 : 0) + Math.sin(t * 9 + r.i) * 0.04 * chatter);
        }

        // The soul: squashed by the clench, gone with the shot, grown back from the wisps.
        const regrow = Math.min(1, since / 0.7);
        const sz = empty ? 0.12 + Math.abs(Math.sin(t * 9)) * 0.08 : (0.45 + ammo * 0.55) * (since < 0.1 ? 1 : 0.2 + 0.8 * ease(regrow));
        const pulse = 1 + Math.sin(t * 7) * 0.07 + Math.sin(t * 17.3) * 0.04;
        const lit = drawing ? seg(draw, 0.35, 0.6) : 1;
        soul.scale.set(sz * pulse * (1 + clench * 0.5) * lit, sz * pulse * (1 - clench * 0.35) * lit, sz * pulse * (1 + clench * 0.5) * lit);
        soul.position.y = 0.052 + Math.sin(t * 1.9) * 0.004;
        halo.position.y = soul.position.y;
        halo.scale.setScalar((sz * pulse + flash) * 1.1 * lit);
        haloMat.opacity = (empty ? 0.05 : 0.15 + Math.sin(t * 3) * 0.05) + flash * 0.5;
        // Wisps circle the soul; while it grows back they spiral in from the cage.
        const inward = since < 0.7 ? 1 - ease(regrow) : 0;
        for (const w of wisps) {
          w.a += dt * w.sp * (1 + inward * 3);
          const r = w.r + inward * 0.03;
          w.m.position.set(0.035 + Math.cos(w.a) * r, soul.position.y + Math.sin(w.a * 1.3) * (0.014 + inward * 0.02), Math.sin(w.a) * r);
          w.m.visible = !empty;
        }

        // Fingers squeeze on the shot and drum during a fidget; the trigger pulls.
        for (const f of fingers) {
          const tap = fid && fid.kind === 1 ? Math.max(0, Math.sin((fid.t * 3 - f.i * 0.15) * Math.PI)) * 0.25 : 0;
          f.fg.rotation.z = -Math.exp(-since * 10) * 0.2 - tap;
        }
        trig.rotation.z = since < 0.1 ? 0.45 : 0.06;

        // Ammo souls in the stock: one per shot left, the next kindling as the soul regrows.
        const n = Math.round(ammo * 6);
        shells.forEach((sh, i) => {
          const k = i < n ? (i === n - 1 && regrow < 1 ? 0.3 + 0.7 * regrow : 1) : 0.07;
          sh.m.color.setRGB(0.48 * k, k, 0.4 * k);
          sh.s.scale.setScalar(i < n ? 0.85 + Math.sin(t * 4 + i) * 0.15 : 0.55);
          sh.s.position.y = sh.y + Math.sin(t * 2.6 + i * 0.9) * 0.0022;
        });

        // The skull: grins while the gun builds itself, chatters after a shot, and in a fidget
        // turns to look at you and clacks its jaw.
        const look = fid && fid.kind === 0 ? fk : 0;
        const grin = drawing ? Math.sin(seg(draw, 0.3, 0.85) * Math.PI) * 0.7 : 0;
        const clack = look > 0.3 ? Math.abs(Math.sin(fid.t * 18)) * 0.45 : 0;
        jaw.rotation.z = -(Math.abs(Math.sin(t * 38)) * 0.55 * chatter + grin + clack + 0.05 + Math.sin(t * 1.3) * 0.03 + (empty ? 0.35 : 0));
        head.rotation.y = Math.sin(t * 0.7) * 0.1 + look * 1.1 * (fid ? fid.side : 1);
        head.rotation.x = look * 0.25 * (fid ? fid.side : 1);
        head.rotation.z = kick.x * 0.12 + Math.sin(t * 50) * 0.05 * chatter + (empty ? -0.25 : 0);
        const glow = empty ? 0.12 + Math.abs(Math.sin(t * 7)) * 0.08 : 0.75 + Math.sin(t * 23) * 0.08 + Math.sin(t * 5.1) * 0.1 + flash + look * 0.4;
        eyeMat.color.setRGB(0.6 * glow, glow, 0.48 * glow);
        for (const e of eyes) e.scale.setScalar(0.85 + flash * 0.9 + look * 0.3);

        // Loose bones: orbit, bob and tumble; trail behind when you move; sink when empty;
        // gather in from the scatter as it is drawn; burst out on a shot and swirl back.
        const flourish = fid && fid.kind === 2 ? fk : 0;
        for (const b of loose) {
          b.vdr += (-80 * b.dr - 9 * b.vdr) * dt; b.dr += b.vdr * dt;
          b.vdx += (-60 * b.dx - 8 * b.vdx) * dt; b.dx += b.vdx * dt;
          b.fast = Math.max(0, b.fast - dt * 1.4);
          b.a += dt * b.sp * (empty ? 0.25 : 1 + b.fast * 6 + flourish * 5);
          const gather = drawing ? 1 - ease(seg(draw, 0.35, 0.85)) : 0;
          const r = (b.r + b.dr * 0.08 + gather * 0.15) * (1 - flourish * 0.35);
          const x = b.x + b.dx * 0.12 - move * 0.03 - gather * 0.1 + flourish * (0.12 - b.x) * 0.6;
          const bob = Math.sin(t * 1.7 + b.bob) * 0.008;
          // Flattened top and bottom, so they never drift across the sights.
          b.o.position.set(x, Math.cos(b.a) * r * 0.62 - 0.01 + bob - (empty ? 0.04 : 0), Math.sin(b.a) * r);
          b.m.rotation.x += dt * b.spin.x * (1 + b.fast * 10);
          b.m.rotation.y += dt * b.spin.y * (1 + b.fast * 10);
          b.m.rotation.z += dt * b.spin.z * (1 + b.fast * 6);
          b.o.scale.setScalar(drawing ? seg(draw, 0.3, 0.6) : 1);
        }
        ghostBone.emissiveIntensity = 0.3 + flash * 1.2 + Math.sin(t * 4) * 0.1;

        barrel.position.x += -kick.x * 0.012;
        stock.position.x += -kick.x * 0.004;
        if (empty !== wasEmpty) { wasEmpty = empty; mk.v += 2; }
      };
      g.userData.tick(0, {});
      RH.models.finish(kit, g, { steps: [[0.004, 0.2]] });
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
      // Shared by the flank eyes: the eyeball, its lids (caps over the top and bottom that roll
      // shut), and the thin gold lash line on each lid's edge.
      const flankBall = new THREE.SphereGeometry(0.0185, 36, 26);
      const flankEyeMat = new THREE.MeshStandardMaterial({ map: eyeTex, roughness: 0.12, metalness: 0, emissive: 0x2a2622, envMap: L.env, envMapIntensity: 0.6 });
      const lidUp = new THREE.SphereGeometry(0.0194, 36, 12, 0, TAU, 0, 0.95);
      const lidLo = new THREE.SphereGeometry(0.0194, 36, 12, 0, TAU, Math.PI - 0.95, 0.95);
      const lidEdge = new THREE.TorusGeometry(0.0194 * Math.sin(0.95), 0.0011, 8, 36);
      lidEdge.rotateX(Math.PI / 2);
      lidEdge.translate(0, 0.0194 * Math.cos(0.95), 0);
      for (const side of [1, -1]) {
        const z = side * 0.043;
        const gun = group(0, 0, z);
        const slide = group(0, 0, 0, gun);
        put(RH.models.roundBox(kit, 0.235, 0.044, 0.032, 0.09), slideMats, 0.088, 0.084, 0, 0, 0, 0, slide);
        // Cuts along the slide and a chrome rib with sights.
        for (let i = 0; i < 6; i++) for (const s of [-1, 1]) box(0.003, 0.03, 0.002, black, -0.012 + i * 0.006, 0.084, s * 0.0165, 0, slide);
        box(0.21, 0.006, 0.012, chrome, 0.09, 0.109, 0, 0, slide);
        box(0.008, 0.012, 0.005, chrome, 0.19, 0.116, 0, 0, slide);
        box(0.012, 0.008, 0.016, chrome, -0.018, 0.114, 0, 0, slide);
        // Two big round eyes, one bulging out of each flank of the slide in a gold rim, with lids
        // that blink. They ride the slide, glance about, pop wide on a shot and stare when connected.
        const flankEyes = [];
        for (const s of [1, -1]) {
          const root = group(0.13, 0.084, s * 0.016, slide);
          put(new THREE.TorusGeometry(0.0198, 0.0029, 12, 40), gold, 0, 0, 0.0008 * s, 0, 0, 0, root);
          const glowMat = new THREE.MeshBasicMaterial({ color: 0xffde3a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
          put(new THREE.TorusGeometry(0.0205, 0.0055, 6, 30), glowMat, 0, 0, 0.001 * s, 0, 0, 0, root);
          const holder = group(0, 0, 0, root);
          const ball = new THREE.Mesh(flankBall, flankEyeMat);
          ball.userData.noFinish = true;
          holder.add(ball);
          holder.rotation.y = -s * Math.PI / 2;
          const up = put(lidUp, black, 0, 0, 0, 0, 0, 0, root);
          const lo = put(lidLo, black, 0, 0, 0, 0, 0, 0, root);
          up.userData.noFinish = lo.userData.noFinish = true;
          // A gold lash line along each lid's edge.
          put(lidEdge, gold, 0, 0, 0, 0, 0, 0, up);
          put(lidEdge, gold, 0, 0, 0, Math.PI, 0, 0, lo);
          flankEyes.push({ s, holder, ball, up, lo, glowMat });
        }
        // Frame, rail and trigger guard.
        put(RH.models.roundBox(kit, 0.19, 0.026, 0.03, T), black, 0.062, 0.05, 0, 0, 0, 0, gun);
        box(0.06, 0.008, 0.026, chrome, 0.12, 0.035, 0, 0, gun);
        put(new THREE.TorusGeometry(0.022, 0.0035, 12, 28, Math.PI), chrome, 0.034, 0.034, 0, 0, 0, Math.PI, gun);
        const trig = box(0.005, 0.02, 0.006, chrome, 0.03, 0.03, 0, 0.25, gun);
        // Grip, with the picture in the side panels.
        put(RH.models.roundBox(kit, 0.05, 0.12, 0.03, 0.09), [rubber, rubber, rubber, rubber, skin, skin], -0.012, -0.012, 0, 0, 0, -0.22, gun);
        box(0.054, 0.012, 0.032, gold, -0.026, -0.072, 0, -0.22, gun);
        // Barrel and iris muzzle.
        tube(0.0115, 0.03, chrome, 0.218, 0.08, 0, undefined, 14, gun);
        const irisRoot = group(0.234, 0.08, 0, gun);
        put(new THREE.TorusGeometry(0.0118, 0.0025, 10, 32), gold, 0, 0, 0, 0, Math.PI / 2, 0, irisRoot);
        const blades = [];
        for (let i = 0; i < 6; i++) {
          const b = put(new THREE.CircleGeometry(0.0075, 3, 0, Math.PI / 2.4), black, 0, 0, 0.0002, 0, Math.PI / 2, (i / 6) * TAU, irisRoot);
          blades.push(b);
        }
        const pupil = put(new THREE.CircleGeometry(0.006, 28), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }), 0.0004, 0, 0, 0, Math.PI / 2, 0, irisRoot);
        // Eye tank: glass dome over a live eyeball, its own glow.
        const tank = group(0.0, 0.122, 0, gun);
        const glass = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28, envMap: L.env, envMapIntensity: 1.4, depthWrite: false });
        const fluidMat = new THREE.MeshBasicMaterial({ color: 0x3aa0ff, transparent: true, opacity: 0.22, depthWrite: false });
        put(new THREE.SphereGeometry(0.021, 32, 16, 0, TAU, 0, Math.PI * 0.62), glass, 0, 0, 0, 0, 0, 0, tank);
        put(new THREE.SphereGeometry(0.019, 24, 16), fluidMat, 0, 0, 0, 0, 0, 0, tank);
        put(RH.models.ringCyl(kit, 0.023, 0.024, 0.008, 36, T), gold, 0, -0.012, 0, 0, 0, 0, tank);
        const lid = group(-0.02, 0.016, 0, tank);
        put(new THREE.SphereGeometry(0.0222, 28, 8, 0, TAU, 0, 0.5), gold, 0.02, -0.016, 0, 0, 0, 0, lid);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 28, 20), new THREE.MeshStandardMaterial({ map: eyeTex, roughness: 0.2, emissive: 0x262420 }));
        // The iris (u = 0.5 of the map) already faces +x on a sphere.
        eye.userData.noFinish = true;
        const eyeHolder = group(0, 0, 0, tank);
        eyeHolder.add(eye);
        guns.push({ gun, slide, blades, pupil, tank, lid, eyeHolder, eye, fluidMat, trig, side, flankEyes,
          wide: spring(22, 0.35), blinkT: 0, nextBlink: 1 + Math.random() * 3, blinkAfter: 0, wink: 0, gl: [0.3, 0], glTo: [0.3, 0], nextGl: Math.random(),
          kick: spring(26, 0.42), slideK: spring(60, 0.7), iris: 0, look: [0, 0], to: [0, 0], next: Math.random() * 1.5 });
      }
      // The curly cord between the grips.
      const coil = [];
      for (let i = 0; i <= 160; i++) {
        const t = i / 160, a = t * TAU * 16, sag = Math.sin(Math.PI * t);
        const zc = 0.043 - t * 0.086;
        coil.push(new THREE.Vector3(-0.04 - sag * 0.018 + Math.cos(a) * 0.006, -0.07 - sag * 0.05 + Math.sin(a) * 0.006, zc));
      }
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 480, 0.0019, 7), L.plain(0xffde3a, 0.5, 0), 0, 0, 0);
      // Gold clamp joining the guns under the barrels, and the antenna with its signal bars.
      box(0.03, 0.02, 0.116, gold, 0.15, 0.04, 0);
      put(RH.models.ringCyl(kit, 0.002, 0.003, 0.07, 10, T), chrome, -0.035, 0.14, -0.043, 0, 0, -0.35);
      put(new THREE.SphereGeometry(0.0045, 14, 10), L.plain(0xff3a2a, 0.4, 0), -0.047, 0.173, -0.043);
      const bars = [];
      for (let i = 0; i < 3; i++) {
        const m = new THREE.MeshBasicMaterial({ color: 0x2a2410 });
        box(0.005, 0.006 + i * 0.005, 0.004, m, -0.03 + i * 0.008, 0.112 + i * 0.0025, -0.062, 0);
        bars.push(m);
      }
      let who, lastShot = null, lastDraw = null, t = 0;
      g.userData.muzzle = 0.24;
      g.userData.height = 0.08;
      g.userData.sight = 0.118;
      g.userData.tick = (dt, st) => {
        if (st.who !== who) { who = st.who; lastShot = null; lastDraw = st.again ? 9 : null; }
        t += dt;
        const shotAt = st.shotAt === undefined ? null : st.shotAt;
        // Only a shot newer than the last one seen counts, so coming back to this gun never fakes a kick.
        if (lastShot !== null && shotAt !== null && shotAt > lastShot) {
          // The hand that fired: kick, slide, iris and a startled eye.
          const q = guns[st.hand ? 0 : 1];
          q.kick.v += 9; q.slideK.v -= 2.6; q.iris = 1;
          q.look = [(Math.random() - 0.5) * 1.2, 0.5];
          // Its flank eyes pop wide and snap forward, then blink hard.
          q.wide.v += 7; q.gl = [1, 0.15]; q.blinkAfter = 0.2;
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
          // Flank eyes. Lids: relaxed a touch over the top, blinking now and then (sometimes only
          // one eye: a wink), heavy when the ammo runs low, squeezed shut while it reloads, shut at
          // the start of the draw and then popping open wide.
          stepSpring(q.wide, dt);
          if (q.blinkAfter > 0 && (q.blinkAfter -= dt) <= 0) { q.blinkT = 0.15; q.wink = 0; }
          if ((q.nextBlink -= dt) <= 0) { q.nextBlink = 1.6 + Math.random() * 3.6; q.blinkT = 0.15; q.wink = Math.random() < 0.15 ? (Math.random() < 0.5 ? 1 : -1) : 0; }
          q.blinkT = Math.max(0, q.blinkT - dt);
          const blink = q.blinkT > 0 ? Math.sin(Math.PI * (1 - q.blinkT / 0.15)) : 0;
          const tired = st.ammo !== undefined && st.ammo < 0.25 ? 0.28 : 0;
          const drawShut = draw < 0.6 ? 1 - backOut(seg(draw, 0.22 + i * 0.06, 0.5 + i * 0.06)) : 0;
          if (draw < 0.6 && lastDraw !== null && draw > 0.44 + i * 0.06 && draw - dt <= 0.44 + i * 0.06) q.wide.v += 5;
          // Glances: a new spot every so often, quick to get there; straight ahead when connected.
          if ((q.nextGl -= dt) <= 0) { q.nextGl = 0.35 + Math.random() * 1.4; q.glTo = [-0.5 + Math.random() * 1.5, (Math.random() - 0.5) * 0.9]; }
          const glWant = link > 0 ? [1, -0.05 + Math.sin(t * 9) * 0.03] : q.glTo;
          q.gl[0] += (glWant[0] - q.gl[0]) * Math.min(1, dt * 16);
          q.gl[1] += (glWant[1] - q.gl[1]) * Math.min(1, dt * 16);
          for (const e of q.flankEyes) {
            const b = q.wink && q.wink !== e.s ? 0 : blink;
            const close = RH.clamp(0.1 + tired + b * 0.75 + tip * 0.7 + drawShut * 0.75 - q.wide.x * 0.09, -0.25, 0.8);
            e.up.rotation.x = e.s * (close + tired * 0.3);
            e.lo.rotation.x = -e.s * close * 0.85;
            e.holder.rotation.y = -e.s * Math.PI / 2 + e.s * q.gl[0] * 0.7;
            e.holder.rotation.z = q.gl[1] * 0.5;
            e.ball.scale.setScalar(1 + Math.max(0, q.wide.x) * 0.045 + (link > 0 ? Math.sin(t * 8) * 0.03 : 0));
            e.glowMat.opacity = link > 0 ? 0.35 + Math.sin(t * 6 + i) * 0.15 : Math.max(0, q.wide.x) * 0.12;
          }
          const low = st.ammo !== undefined && st.ammo < 0.25;
          q.fluidMat.color.setHex(link > 0 ? 0xffde3a : low ? 0xff3a2a : 0x3aa0ff);
          q.fluidMat.opacity = 0.18 + 0.1 * Math.sin(t * 5 + i * 2) + (link > 0 ? 0.15 : 0);
        });
        const link = st.link || 0;
        bars.forEach((m, i) => m.color.setHex(i < link ? 0xffde3a : 0x2a2410));
      };
      g.userData.tick(0, {});
      RH.models.finish(kit, g, { flat: [skin] });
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
      put(new THREE.LatheGeometry(outline.map((p) => new THREE.Vector2(p[0], p[1])), 48), glass, 0, 0, 0, 0, 0, 0, inner);
      // The powder: a shorter glowing core that sloshes.
      const fill = group(0, -0.02, 0, inner);
      const powder = put(new THREE.CylinderGeometry(0.034, 0.035, 0.13, 36), glowMat, 0, 0, 0, 0, 0, 0, fill);
      const bubbles = [];
      for (let i = 0; i < 7; i++) {
        const b = put(new THREE.SphereGeometry(0.003 + (i % 3) * 0.0012, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 0, 0, 0, 0, 0, inner);
        bubbles.push({ b, a: Math.random() * TAU, r: 0.012 + Math.random() * 0.018, y: Math.random(), v: 0.25 + Math.random() * 0.35 });
      }
      // Label with the name, and gold foil round the neck.
      const label = new THREE.MeshStandardMaterial({ map: kit.texture(bottleLabel()), roughness: 0.7 });
      put(new THREE.CylinderGeometry(0.0408, 0.0408, 0.075, 48, 1, true), label, 0, -0.03, 0, 0, Math.PI / 2, 0, inner);
      put(new THREE.CylinderGeometry(0.0175, 0.028, 0.028, 40, 1, true), L.metal('#d9b24a', 0.25, 0.95), 0, 0.083, 0, 0, 0, 0, inner);
      // Swing-top: the stopper hinges on the wire at the lip.
      const hinge = group(0, 0.131, 0.0, inner);
      const cap = group(0, 0, 0, hinge);
      const ceramic = L.plain(0xf4f0e6, 0.35, 0), seal = L.plain(0xc8281e, 0.6, 0), wire = L.metal('#b9bcc0', 0.3, 0.9);
      put(RH.models.ringCyl(kit, 0.0125, 0.015, 0.016, 32, T), ceramic, 0, 0.016, 0, 0, 0, 0, cap);
      put(new THREE.SphereGeometry(0.0125, 32, 10, 0, TAU, 0, Math.PI / 2), ceramic, 0, 0.024, 0, 0, 0, 0, cap);
      put(RH.models.ringCyl(kit, 0.0165, 0.0165, 0.004, 32, T), seal, 0, 0.007, 0, 0, 0, 0, cap);
      for (const s of [-1, 1]) {
        put(new THREE.TorusGeometry(0.018, 0.0012, 6, 24, Math.PI * 0.8), wire, 0, 0.012, s * 0.016, 0, s > 0 ? 0 : Math.PI, Math.PI * 0.6, cap);
        put(RH.models.ringCyl(kit, 0.0012, 0.0012, 0.04, 8, T), wire, 0, 0.112, s * 0.0165, 0.1 * s, 0, 0, inner);
      }
      const lever = group(0, 0.094, 0, inner);
      put(new THREE.TorusGeometry(0.019, 0.0015, 6, 28, Math.PI), wire, 0, 0, 0, Math.PI / 2, 0, 0, lever);
      // Cartoon fire out of the open neck: flat, cel-coloured teardrop tongues (red round orange
      // round yellow) that lick up, sway, stretch and pinch off on smooth random rhythms, with now
      // and then a little round puff breaking free and floating off.
      const flameG = group(0, 0.139, 0, inner);
      const tear = (() => { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - t * 0.55) * 0.5, t)); } return new THREE.LatheGeometry(pts, 16); })();
      const fm = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 1, toneMapped: false, depthWrite: false });
      const FC = [fm(0xff3a12), fm(0xff9a1a), fm(0xffe45a)];
      const tongues = [];
      for (let i = 0; i < 6; i++) {
        const layer = i < 2 ? 0 : i < 4 ? 1 : 2, m = put(tear, FC[layer], 0, 0, 0, 0, 0, 0, flameG);
        m.renderOrder = 3 + layer;
        tongues.push({ m, layer, ph: Math.random() * TAU, f: 5 + Math.random() * 6, off: (i % 2 ? 1 : -1) * (0.002 + Math.random() * 0.004), lean: (Math.random() - 0.5) * 0.5 });
      }
      const puffG = new THREE.SphereGeometry(0.5, 10, 8), puffs = [];
      for (let i = 0; i < 5; i++) { const m = put(puffG, fm(i % 2 ? 0xff9a1a : 0xffd24a), 0, 0, 0, 0, 0, 0, flameG); m.visible = false; puffs.push({ m, t: 1, vx: 0, vz: 0, life: 0.5 }); }
      let fireT = 0, puffIn = 0.3, gust = 0, gustV = 0;
      const stepFire = (dt, open) => {
        fireT += dt;
        // A slow random gust swells and dies the whole fire; the springy follow keeps it smooth.
        gustV += ((Math.sin(fireT * 1.7) * Math.sin(fireT * 2.9 + 1) - gust) * 30 - gustV * 7) * dt;
        gust += gustV * dt;
        const k = open * (0.85 + 0.35 * gust);
        flameG.visible = k > 0.02;
        if (!flameG.visible) return;
        for (const q of tongues) {
          const w = Math.sin(fireT * q.f + q.ph), w2 = Math.sin(fireT * q.f * 1.73 + q.ph * 2);
          const size = [1, 0.74, 0.46][q.layer] * k;
          const h = 0.085 * size * (1 + 0.32 * w + 0.12 * w2), r = 0.03 * size * (1 - 0.18 * w);
          q.m.scale.set(r, h, r);
          q.m.position.set(q.off + 0.004 * w2, 0, q.off * 0.6);
          q.m.rotation.set(0.25 * w2 * size, 0, q.lean + 0.22 * w);
        }
        // Puffs: pinch off the tip, rise, drift, shrink.
        puffIn -= dt;
        if (puffIn <= 0) {
          puffIn = 0.12 + Math.random() * 0.35;
          const p = puffs.find((q) => q.t >= 1);
          if (p) { p.t = 0; p.life = 0.35 + Math.random() * 0.3; p.vx = (Math.random() - 0.5) * 0.08; p.vz = (Math.random() - 0.5) * 0.08; p.m.position.set(0, 0.07 * k, 0); }
        }
        for (const p of puffs) {
          if (p.t >= 1) { p.m.visible = false; continue; }
          p.t = Math.min(1, p.t + dt / p.life);
          p.m.visible = true;
          p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt; p.m.position.y += (0.16 + 0.1 * (1 - p.t)) * dt;
          const sz = 0.018 * k * Math.sin(Math.PI * Math.min(1, p.t * 1.6 + 0.1)) * (1 - p.t * 0.5);
          p.m.scale.setScalar(Math.max(0.0001, sz));
        }
      };
      let who, lastShot = null, lastDraw = null, slosh = 0, sloshV = 0, prevMove = 0, flick = 1;
      g.userData.muzzle = 0.18;
      g.userData.height = 0.03;
      g.userData.sight = 0.09;
      g.userData.tick = (dt, st) => {
        if (st.who !== who) { who = st.who; lastShot = null; lastDraw = st.again ? 9 : null; }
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
        stepFire(dt, open);
      };
      g.userData.tick(0.016, {});
      RH.models.finish(kit, g, { flat: [label] });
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
      put(RH.models.ringCyl(kit, R * 0.24, R * 0.3, R * 0.16, 32, T), chrome, 0, 0, 0, 0, 0, 0, cap);
      put(RH.models.ringCyl(kit, R * 0.1, R * 0.12, R * 0.12, 24, T), chrome, 0, R * 0.13, 0, 0, 0, 0, cap);
      put(new THREE.TorusGeometry(R * 0.11, R * 0.025, 10, 28), chrome, 0, R * 0.28, 0, 0, 0, 0, cap);
      // Small neon pips round the cap.
      const pips = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        pips.push(put(new THREE.SphereGeometry(R * 0.035, 6, 4), add(NEON[i % NEON.length], 1), Math.cos(a) * R * 0.27, R * 0.02, Math.sin(a) * R * 0.27, 0, 0, 0, cap));
      }
      const pull = group(R * 0.16, R * 0.28, 0, cap);
      put(new THREE.TorusGeometry(R * 0.26, R * 0.03, 10, 36), L.metal('#e8c45a', 0.22, 0.95), R * 0.26, 0, 0, Math.PI / 2 * 0.25, 0, 0, pull);
      put(RH.models.ringCyl(kit, R * 0.02, R * 0.02, R * 0.12, 10, T), chrome, 0, 0, 0, 0, 0, Math.PI / 2, pull);
      let who, lastShot = null, lastDraw = null, boot = 1, spin = 0, wob = 0, hue = 0, hueT = 0, glintT = 0, strobe = 0;
      g.userData.muzzle = 0.16;
      g.userData.height = 0.035;
      g.userData.sight = 0.1;
      g.userData.ball = ball;
      g.userData.tick = (dt, st) => {
        if (st.who !== who) { who = st.who; lastShot = null; lastDraw = st.again ? 9 : null; }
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
      RH.models.finish(kit, g);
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
      put(new THREE.TorusGeometry(0.026, 0.004, 12, 28, Math.PI), chrome, 0.028, 0.0, 0, 0, 0, Math.PI);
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
        put(new THREE.CylinderGeometry(0.045, 0.045, 0.006, 48), chrome, 0, 0, -0.002, Math.PI / 2, 0, 0, holder);
        put(new THREE.CircleGeometry(0.041, 48), face, 0, 0, 0.0015, 0, 0, 0, holder);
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
        eyes.push(put(new THREE.SphereGeometry(0.0095, 16, 12), eyeMat, 0.06, 0.016, s * 0.028, 0, 0, 0, head));
        box(0.03, 0.008, 0.014, deep, 0.062, 0.03, s * 0.028, s * 0.0, head).rotation.x = s * 0.45;
      }
      // Jaws pivot just behind the cheeks.
      const upper = group(0.05, 0.0, 0, head);
      angular(0.04, 0.018, 0.12, snow, 0.06, 0.006, 0, upper).scale.set(1, 1, 0.75);
      put(new THREE.SphereGeometry(0.014, 16, 12), deep, 0.122, 0.012, 0, 0, 0, 0, upper);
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
      const core = put(new THREE.SphereGeometry(0.03, 24, 18), coreMat, 0.08, -0.004, 0, 0, 0, 0, head);
      // Ears: navy with a pale inside, hinged at the base.
      const ears = [];
      for (const s of [-1, 1]) {
        const ear = group(-0.012, 0.05, s * 0.032, head);
        const shape = new THREE.Shape();
        shape.moveTo(-0.025, 0); shape.lineTo(0.022, 0); shape.lineTo(-0.012, 0.075); shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2 });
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
      let who, lastShot = null, jaw = 0, prevReady = 1, t = 0, lastDraw = null;
      g.userData.muzzle = 0.5;
      g.userData.height = 0.06;
      g.userData.sight = 0.13;
      g.userData.tick = (dt, st) => {
        if (st.who !== who) { who = st.who; lastShot = null; lastDraw = st.again ? 9 : null; }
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
      RH.models.finish(kit, g);
      return g;
    }
  }

  // What every ghost skull of a map is made of: built once, so another skull in the air costs a few empty meshes.
  const ghosts = new WeakMap();
  function ghostParts(kit) {
    if (ghosts.has(kit)) return ghosts.get(kit);
    const { THREE } = kit, K = boneKit(THREE);
    const cone = (r, h, n) => { const c = new THREE.ConeGeometry(r, h, n, 1, true); c.rotateX(-Math.PI / 2); return c; };
    const SK = K.skull();
    const q = {
      SK,
      eyes: K.bake(SK.eyes.map((e) => [new THREE.SphereGeometry(0.12, 8, 6), e[0], e[1], e[2]])),
      glow: new THREE.MeshStandardMaterial({ map: kit.texture(boneMap(), true), color: 0xe6ffd8, emissive: 0x58ff50, emissiveIntensity: 0.9, roughness: 0.5 }),
      dark: new THREE.MeshBasicMaterial({ color: 0x041a06 }),
      eye: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      fire: new THREE.MeshBasicMaterial({ color: 0x4cff5a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
      tail: cone(0.07, 0.46, 14), tail2: cone(0.045, 0.3, 10), core: new THREE.SphereGeometry(0.095, 14, 10),
      bits: [K.longBone(0.05, 0.005), K.tooth(0.022, true), K.vertebra(0.008), K.longBone(0.035, 0.004)],
    };
    ghosts.set(kit, q);
    return q;
  }

  // Projectiles drawn by fx: an eyeball trailing its nerve, and a tumbling bottle.
  function projectile(kit, type) {
    if (type === 'groen') return RH.groene.projectile(kit);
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
      // A howling ghost skull (the same carved skull), jaw wide, a tail of ghost fire behind it and
      // a handful of small bones spiralling round it as it flies. It faces +z (lookAt flies +z).
      const Q = ghostParts(kit), SK = Q.SK;
      const head = new THREE.Group();
      head.rotation.y = -Math.PI / 2;
      head.scale.setScalar(0.062);
      g.add(head);
      head.add(new THREE.Mesh(SK.head, Q.glow), new THREE.Mesh(SK.holes, Q.dark), new THREE.Mesh(Q.eyes, Q.eye));
      const jaw = new THREE.Group();
      jaw.position.set(SK.pivot[0], SK.pivot[1], 0);
      jaw.add(new THREE.Mesh(SK.jaw, Q.glow));
      head.add(jaw);
      const tail = new THREE.Mesh(Q.tail, Q.fire), tail2 = new THREE.Mesh(Q.tail2, Q.fire), core = new THREE.Mesh(Q.core, Q.fire);
      tail.position.z = -0.26;
      tail2.position.z = -0.18;
      g.add(tail, tail2, core);
      const bits = [];
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(Q.bits[i % Q.bits.length], Q.glow);
        g.add(m);
        bits.push({ m, a: (i / 6) * TAU, z: -0.05 - (i % 3) * 0.08, r: 0.09 + (i % 2) * 0.03, s: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9) });
      }
      g.userData.skull = { head, jaw, tail, tail2, core, bits };
    } else if (type === 'boogie') {
      const b = build(kit, 'boogie');
      b.scale.setScalar(1.25);
      g.add(b);
      g.userData.tumble = b;
      g.userData.live = b;
    }
    return g;
  }

  Object.assign(RH, { loot: { build, projectile, stayPattern, wolf, wolfBadge, eyeMap, boneMap, boneKit } });
})(globalThis.RH = globalThis.RH || {});
