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
  // A real husky, not a cartoon: thick coat, broad chest, a dark cap and saddle flowing into the
  // shoulders, cream muzzle, cheeks and chest, and on the lower face a human grin stretched ear to
  // ear, many big crooked teeth in swollen red lips and gums, the skin round it red and puckered.
  // Pale staring eyes with pin-prick pupils in red rims. All of it lit as if by one orange-red
  // flash: the fur shader adds an emissive glow in the fur's own colour, strongest where the
  // surface faces the camera, so whites read orange-cream and the darks stay black.
  // Facing +x, feet on y = 0, about 0.8 m nose to tail. Geometry is sculpted from many-segment
  // shapes (vertex displacement, tufted fur noise, painted vertex colours), built once per
  // renderer and shared by every dog.
  const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let xf = x - xi, yf = y - yi, zf = z - zi;
    xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); zf = zf * zf * (3 - 2 * zf);
    let r = 0;
    for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      r += (dx ? xf : 1 - xf) * (dy ? yf : 1 - yf) * (dz ? zf : 1 - zf) * hash3(xi + dx, yi + dy, zi + dz);
    }
    return r;
  }
  const fbm = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.3 + 7, y * 2.3, z * 2.3) * 0.3 + noise3(x * 5.3, y * 5.3 + 3, z * 5.3) * 0.15;
  let seed = 7;
  const srnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // Linear colours. The coat darks have to be very low to read as black on screen.
  const BLACK = [0.008, 0.005, 0.004], DARK = [0.022, 0.011, 0.008], BROWN = [0.07, 0.022, 0.012];
  const CREAM = [0.72, 0.36, 0.15], WHITE = [0.9, 0.52, 0.24];
  const RED = [0.6, 0.06, 0.025], FLESH = [0.85, 0.22, 0.1], GUM = [0.62, 0.05, 0.05], MAW = [0.05, 0.003, 0.003];

  // Shared fur material: emissive in the surface's own colour, strongest facing the camera.
  function glowMat(THREE, o) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.95, metalness: 0, emissive: 0xff5a26, emissiveIntensity: 0.85 }, o));
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= diffuseColor.rgb * (0.12 + 0.88 * pow(clamp(normal.z, 0.0, 1.0), 1.4));');
    };
    m.customProgramCacheKey = () => 'smileglow';
    return m;
  }
  // Normals averaged across the UV seam, so the flash lighting has no hard lines.
  function smoothNormals(geo) {
    geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, acc = new Map();
    const key = (i) => Math.round(p.getX(i) * 2e4) + ',' + Math.round(p.getY(i) * 2e4) + ',' + Math.round(p.getZ(i) * 2e4);
    for (let i = 0; i < p.count; i++) {
      const k = key(i), a = acc.get(k) || [0, 0, 0];
      a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); acc.set(k, a);
    }
    for (let i = 0; i < p.count; i++) {
      const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1;
      n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l);
    }
    n.needsUpdate = true;
    return geo;
  }
  // Sculpt a unit shape: shape(x, y, z) -> [x, y, z] in metres, colour(x, y, z, p) -> linear rgb,
  // fur(x, y, z, p) -> how far the coat stands out along the normal there (tufted).
  function sculpt(THREE, geo, shape, colour, fur, post) {
    const pos = geo.attributes.position, n = pos.count;
    const unit = new Float32Array(pos.array);
    for (let i = 0; i < n; i++) { const q = shape(unit[i * 3], unit[i * 3 + 1], unit[i * 3 + 2]); pos.setXYZ(i, q[0], q[1], q[2]); }
    smoothNormals(geo);
    const nr = geo.attributes.normal, c = new Float32Array(n * 3), out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = unit[i * 3], y = unit[i * 3 + 1], z = unit[i * 3 + 2];
      const p = [pos.getX(i), pos.getY(i), pos.getZ(i)], nn = [nr.getX(i), nr.getY(i), nr.getZ(i)];
      let col = colour(x, y, z, p, nn);
      const f = fur ? fur(x, y, z, p, nn) : 0;
      // Tufts lie down and back, the way a coat is combed.
      out[i * 3] = p[0] + nn[0] * f - f * 0.25; out[i * 3 + 1] = p[1] + nn[1] * f - f * 0.2; out[i * 3 + 2] = p[2] + nn[2] * f;
      if (post) { const r = post(x, y, z, out, i, col); if (r) col = r; }
      // Tips catch more light than the roots.
      const tip = 0.85 + (fur ? clamp(f * 25, 0, 0.3) : 0.15) + (hash3(x * 91, y * 91, z * 91) - 0.5) * 0.18;
      c[i * 3] = col[0] * tip; c[i * 3 + 1] = col[1] * tip; c[i * 3 + 2] = col[2] * tip;
    }
    pos.array.set(out); pos.needsUpdate = true;
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    smoothNormals(geo);
    return geo;
  }
  const tuft = (amp, freq) => (x, y, z) => {
    const t = noise3(x * freq, y * freq, z * freq), s = noise3(x * freq * 2.7 + 5, y * freq * 2.7, z * freq * 2.7);
    return amp * (0.15 + 1.2 * Math.pow(t, 3) + 0.5 * s * s);
  };
  // A tube with a varying radius and colour: legs, tail, lips. out: the faces look outward (the lips show their
  // far inside, which is how the grin was drawn from the start).
  function tube(THREE, pts, ref, segs, ring, rad, colour, out) {
    const curve = new THREE.CatmullRomCurve3(pts.map((a) => new THREE.Vector3(a[0], a[1], a[2])));
    const P = [], C = [], T2 = [], idx = [];
    const R = new THREE.Vector3(...ref), B = new THREE.Vector3(), N = new THREE.Vector3(), D = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const s = i / segs, c = curve.getPointAt(s), T = curve.getTangentAt(s);
      B.crossVectors(T, R).normalize(); N.crossVectors(B, T).normalize();
      for (let j = 0; j <= ring; j++) {
        const a = j / ring * TAU;
        D.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        const r = rad(s, a, i, j, D, c);
        P.push(c.x + D.x * r, c.y + D.y * r, c.z + D.z * r);
        C.push(...colour(s, a, D));
        T2.push(j / ring, s);
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < ring; j++) {
      const a = i * (ring + 1) + j, b = a + ring + 1;
      if (out) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(T2, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // Many small pieces into one geometry (one draw call): [{ geo, m (Matrix4), colour(x, y, z) }].
  function merge(THREE, list) {
    const P = [], N = [], C = [];
    for (const it of list) {
      const g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
      const p0 = g.attributes.position.array.slice();
      g.applyMatrix4(it.m);
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < p.length; i += 3) {
        P.push(p[i], p[i + 1], p[i + 2]); N.push(n[i], n[i + 1], n[i + 2]);
        C.push(...it.colour(p0[i], p0[i + 1], p0[i + 2]));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    return g;
  }

  // ---------- the skeleton under the fur ----------
  // The whole coat but the head's is one skin over these bones, so back, legs and tail bend without a seam.
  // [name, parent, x, y, z]: where each joint is as it stands, in metres (paws' soles at GROUND). z is to its right.
  const GROUND = 0.07;
  const BONES = [['pelvis', -1, -0.16, 0.47, 0], ['loin', 0, -0.04, 0.5, 0], ['chest', 1, 0.08, 0.5, 0], ['ribs', 2, 0.05, 0.42, 0], ['neck', 2, 0.2, 0.56, 0]];
  const PELVIS = 0, LOIN = 1, CHEST = 2, RIBS = 3, NECK = 4, TAIL = 5, LEGS = 10;
  // The tail curls up over the back; its five bones sit on the curve (filled in by makeParts).
  const TAIL_PTS = [[-0.31, 0.5, 0], [-0.39, 0.59, 0], [-0.38, 0.71, 0.01], [-0.28, 0.77, 0.02], [-0.19, 0.72, 0.02], [-0.18, 0.65, 0.01]];
  // Joints of a leg, from the top: shoulder, elbow, wrist, paw; hip, stifle, hock (pointing back), paw.
  const FORE = [[0.19, 0.42], [0.145, 0.285], [0.165, 0.145], [0.185, 0.098]];
  const HIND = [[-0.21, 0.43], [-0.165, 0.3], [-0.262, 0.185], [-0.235, 0.098]];
  // Left fore, right fore, left hind, right hind: [joints, side].
  const LIMBS = [[FORE, -1], [FORE, 1], [HIND, -1], [HIND, 1]];
  const LEG_Z = 0.1;
  for (let k = 0; k < 5; k++) BONES.push(['tail' + k, k ? TAIL + k - 1 : PELVIS, 0, 0, 0]);
  LIMBS.forEach(([J, s], n) => J.forEach((q, k) => BONES.push(['leg' + n + k, k ? LEGS + n * 4 + k - 1 : n < 2 ? CHEST : PELVIS, q[0], q[1], s * LEG_Z])));

  // Several pieces of coat into one skin: [{ geo, m (Matrix4 or null), skin(put, x, y, z, i) }]; skin calls put(bone, weight).
  function flesh(THREE, list) {
    const P = [], N = [], C = [], U = [], SI = [], SW = [], idx = [];
    const got = [];
    const put = (b, w) => { if (w > 0.001) got.push([w, b]); };
    let base = 0;
    for (const it of list) {
      const g = it.geo.clone();
      if (it.m) g.applyMatrix4(it.m);
      const A = g.attributes, p = A.position;
      for (let i = 0; i < p.count; i++) {
        P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i));
        C.push(A.color.getX(i), A.color.getY(i), A.color.getZ(i)); U.push(A.uv.getX(i), A.uv.getY(i));
        got.length = 0;
        it.skin(put, p.getX(i), p.getY(i), p.getZ(i), i);
        got.sort((a, b) => b[0] - a[0]);
        got.length = Math.min(4, got.length);
        const sum = got.reduce((a, b) => a + b[0], 0);
        for (let k = 0; k < 4; k++) { SI.push(got[k] ? got[k][1] : 0); SW.push(got[k] ? got[k][0] / sum : 0); }
      }
      for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
      base += p.count;
      g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
    g.setIndex(idx);
    return g;
  }
  // Weights along a chain: bones[k] hands over to bones[k + 1] round at[k], over w to either side.
  function along(put, s, bones, at, w) {
    let k = 0;
    while (k < at.length && s > at[k] - w) k++;
    if (!k) { put(bones[0], 1); return; }
    const t = sm(at[k - 1] - w, at[k - 1] + w, s);
    put(bones[k - 1], 1 - t); put(bones[k], t);
  }
  // A radius out of a list of [way along, radius].
  function girth(table, a) {
    let i = 1;
    while (i < table.length - 1 && a > table[i][0]) i++;
    const p = table[i - 1], q = table[i], t = sm(p[0], q[0], a);
    return p[1] + (q[1] - p[1]) * t;
  }

  // Fur detail: short combed strokes, grey, multiplied over the vertex colour.
  function furCanvas() {
    const S = 256, c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    x.fillStyle = '#d0d0d0'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 6000; i++) {
      const px = Math.random() * S, py = Math.random() * S, l = 3 + Math.random() * 6, a = Math.PI / 2 + (Math.random() - 0.5) * 1.2;
      const v = Math.floor(150 + Math.random() * 105);
      x.strokeStyle = `rgba(${v},${v},${v},.5)`; x.lineWidth = 0.6 + Math.random() * 1.2;
      for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
        if (px + ox < -20 || px + ox > S + 20 || py + oy < -20 || py + oy > S + 20) continue;
        x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l); x.stroke();
      }
    }
    return c;
  }
  // The eyeball, pole forward: pin-prick pupil, a thin pale iris, cream sclera webbed with red
  // veins, going pink and raw toward the lids.
  function eyeCanvas() {
    const W = 256, H = 128, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#fff6e0'); gr.addColorStop(0.18, '#fbecd0'); gr.addColorStop(0.32, '#f0c8a0'); gr.addColorStop(0.42, '#c86048'); gr.addColorStop(0.6, '#5a1008'); gr.addColorStop(1, '#200404');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      let px = Math.random() * W, py = H * (0.3 + Math.random() * 0.2);
      x.strokeStyle = `rgba(${150 + Math.random() * 60 | 0},${10 + Math.random() * 20 | 0},10,${0.35 + Math.random() * 0.5})`; x.lineWidth = 0.6 + Math.random() * 1.1;
      x.beginPath(); x.moveTo(px, py);
      const end = H * (0.05 + Math.random() * 0.08);
      while (py > end) { px += (Math.random() - 0.5) * 5; py -= 2 + Math.random() * 3; x.lineTo(px, py); }
      x.stroke();
    }
    // Iris: thin, washed out, dark limbal ring.
    x.fillStyle = '#6a5a40'; x.fillRect(0, 0, W, 9);
    x.fillStyle = '#c8b890'; x.fillRect(0, 0, W, 7.5);
    x.fillStyle = '#e0d4b0'; x.fillRect(0, 0, W, 4.5);
    x.fillStyle = '#050202'; x.fillRect(0, 0, W, 2.5);
    return c;
  }

  // Grin layout in head space (skull centre at the origin): u runs -1..1 corner to corner round
  // an axis at x = MCX. The corners ride up into the cheeks, just under the eyes.
  const MCX = -0.03, FMAX = 1.12;
  const yUp = (u) => -0.05 + 0.045 * u * u;
  const yLo = (u) => -0.112 + 0.107 * u * u;

  let parts = null;
  function makeParts(kit) {
    const { THREE } = kit;
    seed = 7;
    const furTex = kit.texture(furCanvas(), true);
    furTex.repeat.set(6, 4);
    const eyeTex = kit.texture(eyeCanvas());
    const mat = {
      fur: glowMat(THREE, { map: furTex }),
      // (Its own copy: one material on both skinned and plain meshes is set up afresh at every change between them.)
      coat: glowMat(THREE, { map: furTex }),
      wet: glowMat(THREE, { roughness: 0.42, emissiveIntensity: 0.75 }),
      tooth: glowMat(THREE, { roughness: 0.3, emissive: 0xff7a40, emissiveIntensity: 0.5 }),
      nose: glowMat(THREE, { roughness: 0.22, emissiveIntensity: 0.4 }),
      eye: new THREE.MeshStandardMaterial({ map: eyeTex, emissiveMap: eyeTex, emissive: 0xffb48a, emissiveIntensity: 0.75, roughness: 0.12 }),
      pupil: new THREE.MeshBasicMaterial({ color: 0x030101 }),
    };
    const geo = {};
    const S = (w, h) => new THREE.SphereGeometry(1, w, h);

    // ---- head ----
    const headShape = (x, y, z) => {
      let px = x * 0.13, py = y * 0.125, pz = z * 0.138;
      pz *= 1 + 0.14 * sm(0.35, -0.6, y);                 // wide fluffy cheeks low on the face
      if (x > 0) px *= 0.9;                                // a broad, flat face
      const fx = Math.max(0, x);
      px += 0.065 * Math.exp(-((y + 0.36) ** 2) / 0.1 - (z * z) / 0.3) * fx ** 1.4;   // short muzzle, pulled up
      px += 0.012 * Math.exp(-((y - 0.5) ** 2) / 0.03 - (z * z) / 0.2) * fx;        // brow
      for (const s of [-1, 1]) px -= 0.014 * Math.exp(-((y - 0.27) ** 2 + (z - s * 0.44) ** 2) / 0.02) * fx; // sockets
      if (y < 0) py *= 1 + 0.12 * fx;                      // heavy lower face
      return [px, py, pz];
    };
    // Radius of the face round the grin axis at angle f and height y, sampled off the shape.
    const hs = S(64, 48), samp = [];
    {
      const p = hs.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const q = headShape(p.getX(i), p.getY(i), p.getZ(i));
        if (q[0] > MCX) samp.push([Math.atan2(q[2], q[0] - MCX), q[1], Math.hypot(q[0] - MCX, q[2]), q]);
      }
    }
    const radAt = (f, y) => {
      let best = [1e9, 0], b2 = [1e9, 0];
      for (const s of samp) {
        const d = ((s[0] - f) * 0.15) ** 2 + (s[1] - y) ** 2;
        if (d < best[0]) { b2 = best; best = [d, s[2]]; } else if (d < b2[0]) b2 = [d, s[2]];
      }
      return (best[1] + b2[1]) / 2;
    };
    const onFace = (u, y, out) => { const f = u * FMAX, r = radAt(f, y) + (out || 0); return [MCX + Math.cos(f) * r, y, Math.sin(f) * r]; };
    const where = (p) => { const f = Math.atan2(p[2], p[0] - MCX); return { u: f / FMAX, r: Math.hypot(p[0] - MCX, p[2]) }; };
    geo.head = sculpt(THREE, hs, headShape, (x, y, z, p) => {
      const w = (fbm(x * 5, y * 5, z * 5) - 0.5) * 0.3;
      const az = Math.abs(z);
      // Dark: the back, the long hair down both sides of the face, the cap.
      let dark = Math.max(sm(0.3 + w, 0.05 + w, x), sm(0.78, 0.95, az + w * 0.5) * sm(-0.7, -0.2, -x + 0.9));
      // The mask: dark goggles round the eyes, joined to the cap; a pale blaze up the middle and pale brows.
      const eyeBand = sm(0.02 + w, 0.18 + w, y) * sm(0.12, 0.26, az);
      dark = Math.max(dark, eyeBand, sm(0.48 + w, 0.62 + w, y));
      const blaze = sm(0.13 - (y - 0.2) * 0.12, 0.05, az) * sm(0.12, 0.3, y) * sm(0.98, 0.7, y);
      let brow = 0;
      for (const s of [-1, 1]) brow = Math.max(brow, sm(0.022, 0.008, (y - 0.5) ** 2 + ((z - s * 0.37) * 0.8) ** 2 + w * 0.01));
      dark *= 1 - Math.max(blaze, brow) * sm(-0.1, 0.4, x);
      dark = Math.max(dark, sm(-0.05, 0.15, -x));
      let col = mix(WHITE, BLACK, dark);
      col = mix(col, BROWN, sm(0.2, 0.5, dark) * sm(0.95, 0.5, dark) * 0.8);
      // The whole face flushed raw pink-red, as if the skin under the fur were showing.
      col = mix(col, mul(FLESH, 0.8), sm(0.2, 0.6, x) * sm(0.35, 0.0, y) * (1 - dark) * 0.55);
      // Lower face: red, puckered skin round the grin and up the muzzle; paler out on the cheeks.
      const m = where(p);
      if (p[0] > MCX && Math.abs(m.u) < 1.35) {
        const up = p[1] - yUp(clamp(m.u, -1, 1)), lo = yLo(clamp(m.u, -1, 1)) - p[1];
        const near = Math.max(0, Math.max(up, lo));
        let red = sm(0.1, 0.0, near) * sm(1.35, 0.95, Math.abs(m.u));
        red = Math.max(red, sm(0.15, 0.0, up) * sm(0.7, 0.15, Math.abs(m.u)) * sm(0.04, -0.01, p[1]));   // the muzzle
        const crease = 0.75 + 0.25 * Math.sin(near * 520 + noise3(x * 9, y * 9, z * 9) * 6);
        col = mix(col, mul(mix(RED, FLESH, sm(0.04, 0, near) * 0.6), crease), red * (1 - dark * 0.6));
      }
      return col;
    }, (x, y, z, p) => {
      const front = sm(0.1, 0.5, x) * sm(0.85, 0.4, Math.abs(z));
      return tuft(0.016 * (1 - 0.8 * front) + 0.002, 11)(x, y, z);
    }, (x, y, z, out, i, col) => {
      // Carve the mouth: inside the grin the face sinks into a red-black throat.
      const p = [out[i * 3], out[i * 3 + 1], out[i * 3 + 2]];
      if (p[0] < MCX + 0.02) return null;
      const m = where(p), u = m.u;
      if (Math.abs(u) > 1) return null;
      const top = yUp(u) - p[1], bot = p[1] - (yLo(u) - 0.05);
      if (top < 0 || bot < 0) return null;
      const k = sm(0, 0.012, Math.min(top, bot)) * sm(1, 0.9, Math.abs(u));
      const s = 1 - 0.32 * k * (1 - Math.abs(u) * 0.5);
      out[i * 3] = MCX + (p[0] - MCX) * s; out[i * 3 + 2] = p[2] * s;
      return mix(col, top < 0.016 ? GUM : MAW, k);
    });

    // ---- the grin ----
    const lipPts = (yf, out, k) => Array.from({ length: 23 }, (_, i) => { const u = (i / 22 * 2 - 1) * k; return onFace(u, yf(u), out); });
    const lipRad = (base, lump) => (s, a, i) => {
      const u = s * 2 - 1, n = noise3(i * 0.9, 3, lump) * 0.55 + noise3(i * 2.7, 9, lump) * 0.25;
      return base * (1 - 0.55 * u * u) * (0.7 + n) * (1 + 0.25 * Math.cos(a * 2));
    };
    const lipCol = (s, a, D) => {
      const n = noise3(s * 60, a, 1);
      return mul(mix(RED, FLESH, 0.35 + 0.4 * Math.max(0, D.y)), 0.65 + 0.5 * n);
    };
    geo.lipUp = tube(THREE, lipPts((u) => yUp(u) + 0.007, 0.002, 1.04), [0, 0, 1], 64, 10, lipRad(0.0075, 1), lipCol);
    geo.lipLo = tube(THREE, lipPts((u) => yLo(u) - 0.007, 0.002, 1.04), [0, 0, 1], 64, 10, lipRad(0.008, 4), lipCol);
    // Gums: a band from the lip in to the tooth roots.
    const band = (yf, dy, k) => {
      const P = [], C = [], idx = [], n = 40;
      for (let i = 0; i <= n; i++) {
        const u = (i / n * 2 - 1) * k;
        const a = onFace(u, yf(u), -0.002), b = onFace(u, yf(u) + dy, -0.012);
        P.push(...a, ...b);
        const g = mul(GUM, 0.8 + 0.4 * noise3(i * 0.8, 2, 2));
        C.push(...g, ...mul(g, 0.7));
        if (i < n) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    geo.gumUp = band((u) => yUp(u) + 0.004, -0.016, 1.0);
    geo.gumLo = band((u) => yLo(u) - 0.004, 0.014, 1.0);
    // Teeth: human ones. Shovel-shaped incisors, pointed canines, wide premolars; big in front,
    // smaller toward the corners, every one a little crooked, a second row behind.
    const toothGeo = (canine) => {
      const g = new THREE.BoxGeometry(1, 1, 1, 4, 6, 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i) + 0.5, z = p.getZ(i), ax = Math.abs(2 * x);
        let w = canine ? 0.3 + 0.7 * sm(0, 0.65, y) : 1 - 0.28 * y;
        let yy = y + (canine ? 0.42 * ax * (1 - y) : 0.12 * ax ** 3);
        const zz = z * (0.32 + 0.3 * y) + (z > 0 ? 0.14 * (1 - ax * ax) * (1 - y * 0.5) : 0);
        p.setXYZ(i, x * w * (1 - 0.1 * (2 * z) ** 2), yy, zz);
      }
      g.computeVertexNormals();
      return g;
    };
    const incisor = toothGeo(false), canine = toothGeo(true);
    const toothRow = (upper, n, inset, scale, shade) => {
      const list = [], wts = [];
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1; wts.push(0.55 + 0.75 * Math.cos(u * Math.PI / 2)); }
      const tot = wts.reduce((a, b) => a + b, 0);
      let acc = 0;
      for (let i = 0; i < n; i++) {
        const u = ((acc + wts[i] / 2) / tot * 2 - 1) * 0.97;
        acc += wts[i];
        const yf = upper ? yUp(u) - 0.002 : yLo(u) + 0.002;
        const f = u * FMAX, r = radAt(f, yf) - 0.005 - inset;
        const width = wts[i] / tot * 2 * FMAX * r * 1.08 * scale;
        const isCan = Math.floor(Math.abs(i - (n - 1) / 2)) === 2;
        const h = width * (isCan ? 1.85 : 1.55) * (upper ? 1 : 0.8) * (0.9 + srnd() * 0.22);
        const m = new THREE.Matrix4(), rot = new THREE.Matrix4(), tw = new THREE.Matrix4();
        const X = new THREE.Vector3(Math.sin(f), 0, -Math.cos(f)), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(Math.cos(f), 0, Math.sin(f));
        rot.makeBasis(X, Y, Z);
        tw.makeRotationFromEuler(new THREE.Euler((srnd() - 0.5) * 0.25 - 0.15, (srnd() - 0.5) * 0.5, (srnd() - 0.5) * 0.3));
        const sy = upper ? 1 : -1;
        m.makeTranslation(MCX + Math.cos(f) * r, yf + sy * (srnd() - 0.3) * 0.002, Math.sin(f) * r)
          .multiply(rot).multiply(tw)
          .multiply(new THREE.Matrix4().makeScale(width * sy, h * sy, width * 0.9));
        // Root at the gum, biting edge pointing into the mouth.
        m.multiply(new THREE.Matrix4().makeTranslation(0, -1, 0));
        const tint = shade * (0.78 + srnd() * 0.3), yel = srnd() * 0.15;
        list.push({ geo: isCan ? canine : incisor, m, colour: (x, y, z) => {
          const root = sm(0.6, 1.05, y);
          return mix(mul([0.95, 0.8 - yel, 0.56 - yel * 2], tint * (1 - 0.25 * Math.abs(2 * x) ** 3)), mul(GUM, 0.8), root * 0.6);
        } });
      }
      return list;
    };
    geo.teethUp = merge(THREE, [...toothRow(true, 18, 0, 1, 1), ...toothRow(true, 15, 0.011, 0.9, 0.55)]);
    geo.teethLo = merge(THREE, [...toothRow(false, 16, 0, 1, 0.92), ...toothRow(false, 13, 0.011, 0.9, 0.5)]);
    // Chin and lower jaw under the grin, red where it meets the lip.
    geo.chin = sculpt(THREE, S(28, 20), (x, y, z) => {
      const p = [x * 0.06, y * 0.035, z * 0.08];
      if (y > 0) p[1] *= 0.6;
      return [p[0] + 0.045, p[1] - 0.116, p[2]];
    }, (x, y, z) => mix(mix(WHITE, BLACK, sm(-0.1, -0.5, x)), RED, sm(-0.4, 0.6, y) * sm(-0.3, 0.4, x) * 0.85), tuft(0.01, 9));
    // Nose: a wet black blob above the grin.
    {
      const c = onFace(0, yUp(0) + 0.034, 0.006);
      geo.nose = sculpt(THREE, S(20, 14), (x, y, z) => {
        const dent = Math.exp(-((z - 0.4) ** 2 + (y + 0.2) ** 2) / 0.04) + Math.exp(-((z + 0.4) ** 2 + (y + 0.2) ** 2) / 0.04);
        return [c[0] + x * 0.022 * (1 - 0.25 * dent * Math.max(0, x)), c[1] + y * 0.017, c[2] + z * 0.03 * (1 + 0.15 * Math.max(0, -y))];
      }, (x, y, z) => mix([0.03, 0.012, 0.01], [0.2, 0.03, 0.02], sm(0, -0.8, y) * 0.5));
    }

    // Eyes: where they sit on the face.
    geo.eyeAt = [-1, 1].map((s) => {
      const d = new THREE.Vector3(0.78, 0.27, s * 0.44).normalize();
      return headShape(d.x, d.y, d.z);
    });
    geo.ball = new THREE.SphereGeometry(0.0225, 24, 16);
    geo.pupil = new THREE.SphereGeometry(0.0042, 10, 8);
    geo.lid = (() => {
      const g = new THREE.TorusGeometry(0.023, 0.0062, 8, 28);
      const p = g.attributes.position, c = [];
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), n = noise3(p.getX(i) * 300, y * 300, 1);
        // Swollen and raw below, darker above.
        p.setXYZ(i, p.getX(i), y, p.getZ(i) * (1 + (y < 0 ? 0.6 : 0)));
        c.push(...mul(mix([0.5, 0.04, 0.025], [0.16, 0.02, 0.012], sm(-0.005, 0.022, y)), 0.7 + 0.5 * n));
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.computeVertexNormals();
      return g;
    })();

    // Ears: pointed, dark, half lost in the fluff.
    geo.ear = sculpt(THREE, new THREE.ConeGeometry(1, 1, 10, 4), (x, y, z) => [x * 0.045 * (z > 0 ? 0.4 : 1), (y + 0.5) * 0.11, z * 0.04], (x, y, z) => (z > 0.2 && y < 0.3 ? [0.12, 0.03, 0.02] : DARK), tuft(0.006, 7));

    // ---- body ----
    geo.torso = sculpt(THREE, S(44, 30), (x, y, z) => {
      const chest = sm(-0.3, 0.7, x);
      let py = y * (0.15 + 0.05 * chest), pz = z * (0.13 + 0.055 * chest);
      if (y < 0) py -= 0.06 * chest * (-y) * (1 - 0.5 * Math.abs(z));
      if (y < 0) py += 0.05 * sm(0, 0.8, -x) * (-y);
      return [x * 0.3 - 0.03, py + 0.43, pz];
    }, (x, y, z) => {
      const w = (fbm(x * 4, y * 4, z * 4) - 0.5) * 0.5;
      const d = sm(-0.3, -0.05, y + w - 0.3 * sm(0.3, 1, x) - 0.15 * Math.abs(z));
      let col = mix(CREAM, DARK, d * (1 - sm(0.55, 0.85, x) * sm(0.5, 0.2, y)));
      col = mix(col, BROWN, sm(0.15, 0.45, d) * sm(0.85, 0.45, d) * 0.7);
      return x > 0.55 && y < 0.4 ? mix(col, WHITE, sm(0.55, 0.8, x)) : col;
    }, (x, y, z) => tuft(0.016, 9)(x, y, z) * (1 + 0.4 * sm(0, -0.8, y)));
    // Ruff round the neck: dark behind and on the sides, cream at the throat. Long and thick.
    geo.ruff = sculpt(THREE, S(36, 26), (x, y, z) => [x * 0.135 + 0.03, y * 0.17 + 0.05, z * 0.17],
      (x, y, z) => {
        const w = (fbm(x * 4, y * 4 + 3, z * 4) - 0.5) * 0.5;
        return mix(DARK, WHITE, sm(0.25, 0.55, x + w - 0.25 * y) * sm(0.6, 0.35, Math.abs(z) + w * 0.3));
      }, tuft(0.022, 8));
    // The chest: a deep cream bib.
    geo.bib = sculpt(THREE, S(32, 24), (x, y, z) => [x * 0.12, y * 0.18 * (y < 0 ? 1.1 : 1), z * 0.16],
      (x, y, z) => mix(WHITE, CREAM, sm(0.2, -0.6, x) + 0.3 * sm(0.2, 0.9, Math.abs(z))), tuft(0.018, 8));
    // Legs: one tapered, feathered tube each from inside the body down through elbow and wrist (or stifle and hock)
    // into the paw, dark on the outer thigh, cream below, with the bony points of elbow and hock at the back.
    const list = [];
    const at = (x, y, z, turn) => new THREE.Matrix4().makeRotationZ(turn || 0).setPosition(x, y, z);
    const paw = sculpt(THREE, S(18, 12), (x, y, z) => [x * 0.05 * (1 + 0.07 * Math.max(0, x) * Math.cos(z * 9.4)), y * 0.028, z * 0.042], () => WHITE, tuft(0.006, 8));
    const GIRTH = {
      fore: [[0, 0.035], [0.05, 0.062], [0.08, 0.07], [0.15, 0.06], [0.192, 0.05], [0.25, 0.041], [0.31, 0.034], [0.334, 0.036], [0.36, 0.032], [0.39, 0.03]],
      hind: [[0, 0.035], [0.05, 0.052], [0.12, 0.057], [0.188, 0.049], [0.25, 0.042], [0.31, 0.031], [0.338, 0.033], [0.37, 0.028], [0.429, 0.03]],
    };
    LIMBS.forEach(([J, s], n) => {
      const front = n < 2, b = LEGS + n * 4, trunk = front ? CHEST : PELVIS, z0 = s * LEG_Z;
      const pts = [[J[0][0], J[0][1] + 0.05, z0]].concat(J.map((q) => [q[0], q[1], z0])), cut = [0];
      for (let i = 1; i < pts.length; i++) cut.push(cut[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const len = cut[4], bend = [cut[2] / len, cut[3] / len], ring = 16;
      const tab = GIRTH[front ? 'fore' : 'hind'], tuftOf = tuft(0.012, 120);
      const g = tube(THREE, pts, [0, 0, 1], 38, ring, (v, a, i, j, D, c) => {
        const l = v * len, back = Math.max(0, -D.x), fwd = Math.max(0, D.x);
        const near = (x, w) => Math.exp(-(((l - x) / w) ** 2));
        let r = girth(tab, l);
        if (front) r += 0.013 * back * near(cut[2] - 0.004, 0.022);
        else r += 0.015 * back * near(cut[3], 0.018) + 0.012 * fwd * near(cut[2], 0.035);
        // The coat, longer down the back of the leg, short from the wrist down.
        return r + 0.004 + tuftOf(D.x * r, c.y, D.z * r * s + n * 0.13) * (1 + 1.5 * back) * sm(len - 0.03, len * 0.55, l);
      }, (v, a, D) => {
        const l = v * len, out = Math.max(0, D.z * s) * 0.05 + Math.max(0, -D.x) * 0.03;
        const col = mix(CREAM, DARK, sm(0.17, 0.06, l) * sm(0.1, 0.5, out + (front ? 0 : 0.3)));
        return mul(mix(col, WHITE, sm(0.8, 1, v) * 0.6), 0.85 + 0.3 * hash3(v * 97, D.x * 31, D.z * 17 + n));
      }, true);
      smoothNormals(g);
      list.push({ geo: g, m: null, skin: (put, x, y, z, i) => {
        const v = Math.floor(i / (ring + 1)) / 38, hold = 0.55 * sm(0.3, 0.04, v);
        put(trunk, hold);
        along((q, w) => put(q, w * (1 - hold)), v, [b, b + 1, b + 2], bend, 0.065);
      } });
      // The muscle over its top joint: shoulder, or thigh.
      const big = front
        ? sculpt(THREE, S(22, 16), (x, y, z) => [x * 0.072, y * 0.105, z * 0.055], (x, y, z) => mix(CREAM, DARK, sm(0.0, 0.8, y + z * s * 0.3)), tuft(0.018, 6))
        : sculpt(THREE, S(24, 18), (x, y, z) => [x * 0.085, y * 0.12, z * 0.065], (x, y, z) => mix(CREAM, DARK, sm(-0.3, 0.3, y + z * s * 0.5)), tuft(0.02, 6));
      list.push({ geo: big, m: front ? at(J[0][0] - 0.015, J[0][1] - 0.04, z0 * 0.95, -0.32) : at(J[0][0] + 0.008, J[0][1] - 0.05, z0, 0.3),
        skin: (put, x, y) => { const k = sm(J[0][1] - 0.02, J[0][1] + 0.07, y) * 0.75; put(trunk, k); put(b, 1 - k); } });
      list.push({ geo: paw, m: at(J[3][0] + 0.012, J[3][1], z0), skin: (put) => put(b + 3, 1) });
    });
    // Tail: thick, curled up over the back, dark on top and cream beneath.
    {
      const curve = new THREE.CatmullRomCurve3(TAIL_PTS.map((a) => new THREE.Vector3(...a)));
      for (let k = 0; k < 5; k++) { const p = curve.getPointAt(k / 5), B = BONES[TAIL + k]; B[2] = p.x; B[3] = p.y; B[4] = p.z; }
      const tail = tube(THREE, TAIL_PTS, [0, 0, 1], 34, 14,
        (s, a, i, j) => (0.02 + 0.05 * Math.sin(Math.min(1, s * 1.15) * Math.PI) ** 0.6) * (0.75 + 0.7 * Math.pow(noise3(i * 1.07, (j % 14) * 1.5, 2), 2)) + 0.002,
        (s, a, D) => mix(DARK, CREAM, sm(0.2, -0.5, D.x * 0.3 + D.y) * 0.9 + sm(0.85, 1, s) * 0.4), true);
      smoothNormals(tail);
      list.push({ geo: tail, m: null, skin: (put, x, y, z, i) => {
        const v = Math.floor(i / 15) / 34, hold = 0.6 * sm(0.09, 0, v);
        put(PELVIS, hold);
        along((q, w) => put(q, w * (1 - hold)), v, [TAIL, TAIL + 1, TAIL + 2, TAIL + 3, TAIL + 4], [0.2, 0.4, 0.6, 0.8], 0.09);
      } });
    }
    // Trunk, bib and ruff. The ribs swell with its breath; the ruff follows the neck, its foot stays on the shoulders.
    list.push({ geo: geo.torso, m: null, skin: (put, x) => {
      const c = sm(-0.02, 0.14, x), p = sm(-0.06, -0.2, x), l = Math.max(0, 1 - c - p), r = 0.75 * Math.exp(-(((x - 0.07) / 0.13) ** 2));
      put(CHEST, c * (1 - r)); put(LOIN, l * (1 - r)); put(PELVIS, p); put(RIBS, (c + l) * r);
    } });
    list.push({ geo: geo.bib, m: at(0.2, 0.42, 0), skin: (put, x, y) => { const k = 0.4 * sm(0.46, 0.62, y); put(NECK, k); put(CHEST, 1 - k); } });
    list.push({ geo: geo.ruff, m: at(0.2, 0.56, 0), skin: (put, x, y) => { const k = sm(0.45, 0.63, y); put(NECK, k); put(CHEST, 1 - k); } });
    geo.coat = flesh(THREE, list);
    parts = { mat, geo };
    return parts;
  }

  // ---------- how it moves ----------
  // Everything is worked out in the plane of its spine (x ahead, y up, metres): first where chest, pelvis, neck and head
  // are wanted, then where each paw is, then the legs are bent to reach. Paws on the ground stay put, because the
  // stride runs on the way it has covered (d.run), not on the clock.
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
  const frac = (v) => v - Math.floor(v);
  const lerp3 = (a, b, c, k1, k2) => lerp(lerp(a, b, k1), c, k2);
  // When each leg (left fore, right fore, left hind, right hind) comes down, in strides: a four-beat walk, a trot on
  // the diagonals, and a gallop: hinds one after the other, flight stretched out, fores one after the other, flight gathered.
  const BEAT = { walk: [0.25, 0.75, 0, 0.5], trot: [0.5, 1, 0, 0.5], gallop: [0.44, 0.54, 0, 0.1] };
  // Pace in metres a second at which walk gives way to trot and trot to gallop.
  const TROT0 = 1.2, TROT1 = 2.1, GALLOP0 = 3.9, GALLOP1 = 5.4;
  const segment = (p, q) => ({ l: Math.hypot(q[0] - p[0], q[1] - p[1]), a: Math.atan2(q[1] - p[1], q[0] - p[0]) });
  const GAUGE = LIMBS.map(([J]) => [segment(J[0], J[1]), segment(J[1], J[2]), segment(J[2], J[3])]);
  // Resting, with nothing asked of it.
  const STILL = { speed: 0 };

  // The pose of one dog. B: its bones by number; R: root, head, jaw, ears, eyes, glow.
  function rig(B, R) {
    const A = {};
    const TA = []; // which way each bone of the tail points at rest
    for (let k = 0; k < 5; k++) {
      const p = BONES[TAIL + k], q = k < 4 ? BONES[TAIL + k + 1] : [0, 0, TAIL_PTS[5][0], TAIL_PTS[5][1]];
      TA.push(Math.atan2(q[3] - p[3], q[2] - p[2]));
    }
    // Back to a dog that has just stood up: all that is remembered from frame to frame is in A.
    const reset = () => {
      A.t = rnd(0, 10); A.sp = 0; A.ph = 0; A.leap = 0; A.lp = 0; A.swim = 0; A.sit = 0; A.hunt = 0; A.cr = 0; A.fall = 0; A.turn = 0; A.look = 0;
      A.open = 0.15; A.pant = 0; A.br = rnd(0, TAU); A.pad = 0; A.wade = 0; A.wag = 0;
      A.earIn = rnd(1, 4); A.earT = 9; A.ear = 0; A.sniffIn = rnd(5, 12); A.sniffT = 9; A.calm = 0;
    };
    reset();

    // Bends leg n so that its paw is at (x, y), its last bone turned by lean from rest and its paw by flat, seen from the
    // joint at (jx, jy) on a trunk turned by ta. roll: the trunk's roll, to be undone; aside: the paw's way out (metres).
    function bend(n, x, y, lean, flat, jx, jy, ta, roll, aside) {
      const G = GAUGE[n], b = LEGS + n * 4, l1 = G[0].l, l2 = G[1].l, l3 = G[2].l;
      const wx = x - l3 * Math.cos(G[2].a + lean) - jx, wy = y - l3 * Math.sin(G[2].a + lean) - jy;
      const d = clamp(Math.sqrt(wx * wx + wy * wy), 0.04, (l1 + l2) * 0.997), to = Math.atan2(wy, wx);
      const open = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      // Elbows point back, stifles forward.
      const a1 = to + (n < 2 ? -open : open);
      const a2 = Math.atan2(d * Math.sin(to) - l1 * Math.sin(a1), d * Math.cos(to) - l1 * Math.cos(a1));
      const r1 = a1 - G[0].a, r2 = a2 - G[1].a;
      B[b].rotation.set(-roll - aside / 0.33, 0, r1 - ta);
      B[b + 1].rotation.z = r2 - r1;
      B[b + 2].rotation.z = lean - r2;
      B[b + 3].rotation.z = flat - lean;
    }

    // s: speed (m/s), dist (metres covered since the last frame), turn (rad/s, to the right +), leap (0..1 through a
    // lunge, 0 on the ground), crouch, swim, wade, sit, hunt (0..1), fall (speed down, m/s), open (the jaw), look (where
    // to stare, radians to its right), bite, land, shake (seconds since; left out or < 0: not now).
    const pose = (dt, s) => {
      const t = (A.t += dt), lp = s.leap || 0;
      const sp = (A.sp += ((s.speed || 0) - A.sp) * ease(12, dt));
      const lw = (A.leap += ((lp > 0 ? 1 : 0) - A.leap) * ease(lp > 0 ? 32 : 13, dt));
      if (lp > 0) A.lp = lp;
      const sw = (A.swim += ((s.swim || 0) - A.swim) * ease(7, dt));
      const wade = (A.wade += ((s.wade || 0) - A.wade) * ease(7, dt));
      const sitTo = s.sit || 0, sit = (A.sit += (sitTo - A.sit) * ease(sitTo > A.sit ? 3.2 : 9, dt));
      const hunt = (A.hunt += ((s.hunt || 0) - A.hunt) * ease(5, dt));
      const cr = (A.cr += ((s.crouch || 0) - A.cr) * ease(24, dt));
      const fall = (A.fall += (sm(1.6, 3.4, s.fall || 0) - A.fall) * ease(12, dt)) * (1 - lw) * (1 - sw);
      const turn = (A.turn += (clamp(s.turn || 0, -5, 5) - A.turn) * ease(7, dt));
      const look = (A.look += (clamp(s.look || 0, -1.25, 1.25) - A.look) * ease(hunt > 0.3 ? 9 : 2.6, dt));
      const go = sm(0.06, 0.45, sp), w1 = sm(TROT0, TROT1, sp), w2 = sm(GALLOP0, GALLOP1, sp);
      const still = (1 - go) * (1 - lw) * (1 - sw);

      // ---- the stride: its length, the share of it a paw is down and the way the body goes over it meanwhile ----
      const long = lerp3(0.36 + 0.16 * sp, 0.8 + 0.16 * sp, 1.2 + 0.15 * sp, w1, w2);
      if (s.dist > 0) A.ph = frac(A.ph + s.dist / long);
      const down = Math.min(0.72, lerp3(0.27, 0.33, 0.38, w1, w2) / long), way = down * long * go, ph = A.ph;
      const lift = (lerp3(0.045, 0.085, 0.13, w1, w2) + 0.05 * wade) * go;
      // F: gathered under itself (1) and stretched out (-1) in the gallop's two flights.
      const F = Math.cos(TAU * (ph - 0.85)) * w2;

      // ---- the moments ----
      const la = s.land >= 0 ? s.land : 9, squash = sm(0, 0.05, la) * sm(0.42, 0.09, la);
      const ba = s.bite >= 0 ? s.bite : 9, tear = sm(0, 0.05, ba) * sm(0.7, 0.45, ba), rip = Math.sin(ba * TAU * 6.4);
      const sa = s.shake >= 0 ? s.shake : 9, dry = sm(0, 0.16, sa) * sm(1.25, 0.85, sa), wob = sa * TAU * 5.4;
      // Now and then, at rest: a sniff at the ground, a flick of an ear.
      A.calm = still > 0.9 && hunt < 0.1 && dry < 0.01 ? A.calm + dt : 0;
      if (A.sniffT > 3 && A.calm > 1 && (A.sniffIn -= dt) <= 0) { A.sniffT = 0; A.sniffIn = rnd(7, 16); }
      if (A.sniffT < 3) A.sniffT += A.calm > 0 ? dt : dt * 6;
      const sniff = sm(0, 0.5, A.sniffT) * sm(2.7, 2.1, A.sniffT) * still * (1 - sit) * (1 - hunt);
      if ((A.earIn -= dt) <= 0) { A.earIn = Math.random() < 0.3 ? 0.35 : rnd(1.6, 5.5); A.earT = 0; A.ear = Math.random() < 0.5 ? 0 : 1; }
      A.earT += dt;
      const flick = A.earT < 0.3 ? Math.sin(A.earT / 0.3 * Math.PI) * Math.sin(A.earT * 52) : 0;

      // Breath: slow and deep at rest, panting after a run.
      const hot = sm(2, 7, sp);
      A.pant += (hot - A.pant) * ease(hot > A.pant ? 0.6 : 0.16, dt);
      A.br += dt * (1.7 + 13 * A.pant);
      const breath = Math.sin(A.br), swell = 0.02 + 0.012 * A.pant;
      B[RIBS].scale.set(1, 1 + swell * breath, 1 + 1.3 * swell * breath);

      // ---- the trunk on the ground ----
      const low = 0.006 * go + 0.006 * w1 + 0.022 * w2 + 0.045 * hunt * (1 - sit);
      const bob = 0.005 * go * (1 - w1) * Math.cos(2 * TAU * ph) - 0.013 * w1 * (1 - w2) * Math.cos(2 * TAU * (ph - 0.13)) + 0.02 * w2 * Math.cos(2 * TAU * (ph - 0.345));
      const rock = 0.022 * w2 * Math.cos(TAU * (ph - 0.3));
      const hind = -low + bob - rock - 0.085 * cr - 0.05 * squash, fore = -low + bob + rock - 0.05 * cr - 0.09 * squash - 0.015 * hunt - 0.075 * sniff;
      const slope = (fore - hind) / 0.24, arch = 0.04 * w2 + 0.2 * F + 0.13 * cr + 0.09 * squash + 0.05 * sniff + 0.012 * breath * (1 - go);
      let px = -0.16 + 0.018 * F - 0.02 * cr, py = 0.47 + hind;
      let aP = slope + arch, aL = slope - arch, aC = slope - 1.2 * arch;
      // Neck and head, as angles in the world: low and forward on the hunt, nodding with the stride.
      let nk = 0.025 * breath * (1 - go) - 0.1 * w1 - 0.2 * w2 + 0.07 * w2 * Math.cos(TAU * (ph - 0.25)) + 0.03 * go * (1 - w2) * Math.sin(2 * TAU * ph) - 0.52 * hunt * (1 - 0.35 * w2) - 0.22 * cr - 0.18 * squash - 1.3 * sniff;
      let hd = 0.04 * Math.sin(t * 1.3) * still + 0.08 * hunt - 0.04 * w2 * Math.cos(TAU * (ph - 0.25)) - 0.75 * sniff + 0.05 * sniff * Math.sin(t * 24);

      // ---- afloat: level, hindquarters a little lower, the head held up out of it ----
      A.pad = frac(A.pad + dt * Math.min(3.1, 1.35 + 0.3 * sp));
      const pd = A.pad * TAU;
      px = lerp(px, -0.16, sw); py = lerp(py, 0.47 + 0.006 * Math.sin(pd * 2), sw);
      aP = lerp(aP, 0.03, sw); aL = lerp(aL, 0, sw); aC = lerp(aC, 0.05, sw);
      nk = lerp(nk, 0.42 + 0.04 * Math.sin(pd * 2), sw); hd = lerp(hd, 0.02 + 0.03 * Math.sin(pd * 2 + 1), sw);

      // ---- the leap: driven off the hind legs, stretched, gathering for the landing ----
      const p = A.lp, late = sm(0.62, 1, p), up = sm(0.06, 0.34, p), la1 = lerp(-0.2, 0.15, late);
      const nose = lerp(0.36, -0.2, sm(0.1, 0.95, p)) * lw + 0.1 * sw * (1 - lw);
      px = lerp(px, -0.16, lw); py = lerp(py, 0.47, lw);
      aP = lerp(aP, la1, lw); aL = lerp(aL, -la1, lw); aC = lerp(aC, -1.2 * la1, lw);
      nk = lerp(nk, lerp(-0.35, 0.05, up), lw); hd = lerp(hd, 0.18 - 0.5 * nose, lw);

      // ---- sitting: rump on the ground, forelegs straight, chest up ----
      px = lerp(px, -0.17, sit); py = lerp(py, 0.205, sit);
      aP = lerp(aP, 1, sit); aL = lerp(aL, 0.8 + 0.01 * breath, sit); aC = lerp(aC, 0.74 + 0.012 * breath, sit);
      nk = lerp(nk, 0.06 + 0.02 * breath, sit); hd = lerp(hd, 0.02 + 0.04 * Math.sin(t * 1.3), sit);

      // Rolls: weight from one side to the other at rest, the churn of the paddling, a coat shaken dry from nose to tail.
      const shift = (Math.sin(t * 0.43) + 0.5 * Math.sin(t * 0.91 + 2)) * still * (1 - sit) * (1 - hunt);
      const churn = 0.075 * sw * Math.sin(pd);
      const rP = 0.02 * shift + churn + 0.3 * dry * Math.sin(wob - 1.7), rC = -0.012 * shift + churn + 0.34 * dry * Math.sin(wob - 0.8), sway = 0.011 * shift;
      const lean = clamp(turn * sp * 0.011, -0.3, 0.3) * (1 - lw) * (1 - 0.6 * sw);
      const curve = -clamp(turn * 0.05, -0.22, 0.22) * (go + sw * (1 - go)) * (1 - lw);

      // The body as a whole tips about its middle, and leans into a turn from the ground.
      R.root.rotation.set(lean, 0, nose);
      R.root.position.set(0.45 * Math.sin(nose), -GROUND + 0.45 * (1 - Math.cos(nose)), 0);
      B[PELVIS].position.set(px, py, sway);
      B[PELVIS].rotation.set(rP, 0, aP);
      B[LOIN].rotation.set((rC - rP) * 0.5, curve * 0.5, aL - aP);
      B[CHEST].rotation.set((rC - rP) * 0.5, curve * 0.5 - 0.12 * tear * rip, aC - aL);
      // In the gallop the back shortens as it gathers.
      const short = 0.012 * F * (1 - sw) * (1 - lw);
      B[LOIN].position.x = 0.12 - short; B[CHEST].position.x = 0.12 - short;

      // ---- neck, head, jaw, ears, eyes ----
      const stare = look * (1 - 0.7 * dry) * (1 - tear);
      // The uncanny one: the head goes over slowly, too far, stays there, and comes slowly back the other way.
      const q = Math.sin(t * 0.47), tilt = (q < 0 ? -1 : 1) * sm(0.12, 0.85, Math.abs(q)) * 0.4 * still * (1 - 0.6 * hunt) * (1 - sniff) + 0.05 * Math.sin(t * 0.7);
      B[NECK].position.y = 0.06 + 0.035 * sw * (1 - lw);
      B[NECK].rotation.set(0.4 * tilt - rC * 0.5 * (1 - dry) + 0.3 * dry * Math.sin(wob - 0.3) - rC * dry, -0.45 * stare - 0.45 * tear * rip, nk - aC);
      R.head.rotation.set(0.75 * tilt + 0.45 * dry * Math.sin(wob) + 0.3 * tear * Math.cos(ba * TAU * 6.4) + 0.04 * lw * Math.sin(t * 13), -0.55 * stare - 0.75 * tear * rip, hd - nk);
      const base = s.open != null ? s.open : 0.15;
      let open = base + 0.12 * A.pant * (0.6 + 0.4 * Math.sin(A.br)) + 0.25 * cr;
      open = lerp(open, 0.35 + 0.65 * sm(0, 0.45, p), lw);
      open = lerp(open, 0.32 + 0.22 * Math.abs(rip), tear);
      A.open += (clamp(open, 0, 1) - A.open) * ease(24, dt);
      R.jaw.rotation.z = -0.5 * A.open;
      const back = 0.6 * Math.max(lw, cr, 0.6 * hunt, 0.4 * w2, 0.45 * sw);
      for (let k = 0; k < 2; k++) {
        const side = k ? 1 : -1;
        R.ears[k].rotation.set(side * (0.75 + 0.2 * back) + (k === A.ear ? side * 0.45 * flick : 0) + 0.5 * dry * Math.sin(wob + 0.9), side * -0.5, 0.15 + back + 0.05 * w1 * Math.sin(2 * TAU * ph));
        const pupil = 1 - 0.35 * lw;
        R.eyes[k].pupil.scale.set(0.35, pupil, pupil);
      }
      R.glow.material.opacity = 0.22 + 0.08 * Math.sin(t * 5.1) + 0.25 * lw;

      // ---- the tail: curled over the back at rest, streaming behind at speed, a rudder in the water ----
      let str = 0.1 + 0.4 * w1 + 0.25 * w2, dir = 2.7, curl = -0.13;
      str = lerp(str, 0.85, hunt); dir = lerp(dir, 3.45, hunt); curl = lerp(curl, -0.05, hunt);
      str = lerp(str, 0.97, sw); dir = lerp(dir, 3.0, sw); curl = lerp(curl, 0.02, sw);
      str = lerp(str, 0.9, lw); dir = lerp(dir, 2.85, lw); curl = lerp(curl, 0.04, lw);
      str = lerp(str, 0.94, sit); dir = lerp(dir, 2.98, sit); curl = lerp(curl, -0.04, sit);
      const beat = (still > 0.5 ? 1.9 : 3 + 1.2 * Math.min(sp, 6)), wag = lerp(0.1 + 0.05 * w1, 0.16, sw);
      A.wag = frac(A.wag + dt * beat / TAU);
      let was = aP;
      for (let k = 0; k < 5; k++) {
        const turned = (dir + curl * k - TA[k]) * str;
        const yaw = wag * Math.sin(A.wag * TAU - k * 0.8) + 0.11 * clamp(turn, -2.5, 2.5) * (0.4 * go + sw) + 0.25 * dry * Math.sin(wob - 2.2 - k * 0.7);
        // About the body's own upright, whichever way the bone before this one points by now.
        B[TAIL + k].rotation.set(yaw * Math.sin(was), yaw * Math.cos(was), turned - was);
        was = turned;
      }

      // ---- the legs ----
      const cP = Math.cos(aP), sP = Math.sin(aP), seg = 0.12 - short;
      const cx = px + seg * cP - 0.03 * sP + seg * Math.cos(aL), cy = py + seg * sP + 0.03 * cP + seg * Math.sin(aL);
      const cC = Math.cos(aC), sC = Math.sin(aC), tl = Math.sin(lean);
      for (let n = 0; n < 4; n++) {
        const front = n < 2, J = front ? FORE : HIND, side = LIMBS[n][1], push = front ? 0.95 : 0.85;
        const u = frac(ph - lerp3(BEAT.walk[n], BEAT.trot[n], BEAT.gallop[n], w1, w2));
        let x, y = 0, turnBack, flat;
        if (u < down) {
          // Down: it goes back under the body exactly as fast as the body goes on; the heel comes up at the end.
          const k = u / down, off = sm(0.55, 1, k) * go * (0.45 + 0.55 * w1);
          x = way * (0.5 - k);
          turnBack = -push * off; flat = -0.7 * off;
        } else {
          // In the air: still going back as it leaves the ground, folded up, thrown forward past its mark and drawn back onto it.
          const k = (u - down) / (1 - down), k2 = k * k, k3 = k2 * k, m = Math.min(0.9, 0.45 * way * (1 - down) / down);
          x = -way / 2 * (2 * k3 - 3 * k2 + 1) + way / 2 * (3 * k2 - 2 * k3) - m * (2 * k3 - 3 * k2 + k);
          y = lift * Math.sin(Math.PI * Math.pow(k, 0.8));
          const fold = front ? lerp3(1, 1.45, 1.75, w1, w2) : lerp3(0.8, 0.95, 1.15, w1, w2), out = 1 - sm(0.5, 0.93, k);
          turnBack = -lerp(push * (0.45 + 0.55 * w1), fold, sm(0, 0.35, k)) * out * go;
          flat = lerp(-0.7 * (0.45 + 0.55 * w1), -0.75 * fold, sm(0, 0.35, k)) * out * go;
        }
        x += J[3][0] + (front ? 0.012 * w2 + 0.045 * squash - 0.02 * cr + 0.05 * sniff : 0.03 * w2 + 0.055 * cr + 0.03 * squash);
        // On its toes the paw needs more room; on a lean the ground is not level to it.
        y += J[3][1] + 0.035 * Math.abs(Math.sin(flat)) + side * LEG_Z * tl;
        if (fall > 0.01) {
          x = lerp(x, front ? 0.29 : -0.27, fall); y = lerp(y, front ? 0.15 : 0.13, fall);
          turnBack = lerp(turnBack, -0.2, fall); flat = lerp(flat, -0.3, fall);
        }
        if (sw > 0.01) {
          // Dog paddle: up and forward with the paw folded, down and back with it spread; fore and hind in turn.
          const w = pd + (front === side > 0 ? 0 : Math.PI), c = Math.cos(w), rise = Math.sin(w), f = 0.5 - 0.5 * c;
          // (w: 0 at the bottom of the round, going back; half way at the top, coming forward.)
          x = lerp(x, (front ? 0.29 : -0.24) - (front ? 0.125 : 0.1) * rise, sw);
          y = lerp(y, (front ? 0.235 : 0.215) - (front ? 0.1 : 0.06) * c, sw);
          turnBack = lerp(turnBack, front ? 0.25 - 1.35 * f * (0.6 + 0.4 * rise) : -0.25 - 0.6 * f, sw);
          flat = lerp(flat, front ? -1.1 * f : -0.5 - 0.5 * f, sw);
        }
        if (lw > 0.01) {
          let lx, ly, lt, lf;
          if (front) {
            // Tucked under the chest, thrown out ahead, coming down to land.
            lx = lerp(lerp(0.25, 0.53, up), 0.42, late) + 0.02 * side; ly = lerp(lerp(0.25, 0.39, up), 0.15, late);
            lt = lerp(lerp(-1.3, 0.75, up), 0.15, late); lf = lerp(lerp(-1.2, 0.35, up), -0.1, late);
          } else {
            // Straight out behind from the push, drawn up under the body at the end.
            lx = lerp(-0.5, -0.17, late) - 0.02 * side; ly = lerp(lerp(0.12, 0.26, up), 0.15, late);
            lt = lerp(-1.15, -0.35, late); lf = lerp(-1.5, -0.3, late);
          }
          if (front && tear > 0) { lx = lerp(lx, 0.36, tear); ly = lerp(ly, 0.3 + 0.03 * side * rip, tear); lt = lerp(lt, -0.5, tear); lf = lerp(lf, -0.9, tear); }
          x = lerp(x, lx, lw); y = lerp(y, ly, lw); turnBack = lerp(turnBack, lt, lw); flat = lerp(flat, lf, lw);
        }
        if (sit > 0.01) {
          x = lerp(x, front ? 0.1 + 0.006 * side : 0.03, sit); y = lerp(y, J[3][1], sit);
          turnBack = lerp(turnBack, front ? 0.05 : 1.1, sit); flat = lerp(flat, 0, sit);
        }
        // The top joint, off the trunk as it now lies; the shoulder blade glides with the reach.
        let jx, jy;
        if (front) {
          const rx = J[0][0] - 0.08, ry = J[0][1] - 0.5, gl = clamp((x - J[3][0]) * 0.22, -0.035, 0.04) * (1 - sit);
          jx = cx + (rx + gl) * cC - ry * sC; jy = cy + (rx + gl) * sC + ry * cC;
          B[LEGS + n * 4].position.x = rx + gl;
        } else {
          const rx = J[0][0] + 0.16, ry = J[0][1] - 0.47;
          jx = px + rx * cP - ry * sP; jy = py + rx * sP + ry * cP;
        }
        // Closer to one line the faster it goes; planted while the weight shifts over them; knees out when it sits.
        const aside = (-0.022 * w1 * (1 - lw) * (1 - sw) + (front ? 0 : 0.03 * sit) + 0.015 * cr + 0.02 * dry) * side - sway;
        bend(n, x, y, turnBack, flat, jx, jy, front ? aC : aP, front ? rC : rP, aside);
      }
    };
    return { pose, reset };
  }

  function build(kit, opts) {
    const { THREE } = kit;
    const o = opts || {};
    const P = parts && parts.three === THREE ? parts : Object.assign(makeParts(kit), { three: THREE });
    const { mat, geo } = P;
    const g = new THREE.Group();
    const pivot = (x, y, z, parent) => { const q = new THREE.Group(); q.position.set(x, y, z); (parent || g).add(q); return q; };
    const add = (gm, m, parent, x, y, z) => { const me = new THREE.Mesh(gm, m); if (x != null) me.position.set(x, y, z); parent.add(me); return me; };

    const root = pivot(0, -GROUND, 0);
    // The bones, and the coat over them.
    const bones = BONES.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b; });
    BONES.forEach(([, up, x, y, z], i) => {
      const q = up < 0 ? null : BONES[up];
      if (q) { bones[i].position.set(x - q[2], y - q[3], z - q[4]); bones[up].add(bones[i]); } else { bones[i].position.set(x, y, z); root.add(bones[i]); }
    });
    const skeleton = new THREE.Skeleton(bones, BONES.map(([, , x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z)));
    const coat = new THREE.SkinnedMesh(geo.coat, mat.coat);
    coat.bind(skeleton, new THREE.Matrix4());
    if (!(RH.cull && RH.cull.skinned(THREE, coat))) coat.frustumCulled = false;
    root.add(coat);
    // The bones' texture goes when the map's things are freed (made anew if this dog is drawn again).
    const free = () => { geo.coat.removeEventListener('dispose', free); skeleton.dispose(); };
    geo.coat.addEventListener('dispose', free);

    // Head.
    const neck = bones[NECK];
    const head = pivot(0.1, 0.17, 0, neck);
    head.scale.setScalar(1.22);
    add(geo.head, mat.fur, head);
    const ears = [];
    for (const s of [-1, 1]) {
      const ear = add(geo.ear, mat.fur, head, -0.04, 0.08, s * 0.085);
      ear.scale.setScalar(0.8);
      ears.push(ear);
    }
    add(geo.nose, mat.nose, head);
    const mouth = pivot(0, 0, 0, head);
    add(geo.gumUp, mat.wet, mouth);
    add(geo.teethUp, mat.tooth, mouth);
    add(geo.lipUp, mat.wet, mouth);
    const jaw = pivot(-0.04, -0.08, 0, head); // hinge low and back, so the jaw drops more than it swings
    const jawIn = pivot(0.04, 0.08, 0, jaw);
    add(geo.gumLo, mat.wet, jawIn);
    add(geo.teethLo, mat.tooth, jawIn);
    add(geo.lipLo, mat.wet, jawIn);
    add(geo.chin, mat.fur, jawIn);
    // Eyes: pale, staring, pupils like pin pricks, in raw red rims.
    const eyes = [];
    geo.eyeAt.forEach((at, k) => {
      const s = k ? 1 : -1;
      const e = pivot(at[0] - 0.006, at[1], at[2], head);
      e.rotation.y = -s * 0.3;
      const ball = add(geo.ball, mat.eye, e);
      ball.rotation.z = -Math.PI / 2;
      const lid = add(geo.lid, mat.wet, e, 0.008, 0, 0);
      lid.rotation.y = Math.PI / 2;
      const pupil = add(geo.pupil, mat.pupil, e, 0.0218, 0.001, 0);
      pupil.scale.set(0.35, 1, 1);
      eyes.push({ e, pupil });
    });
    // A faint sick glow round the head (the scene's lights stay as they are: a real light per dog
    // would recompile every shader whenever one came or went).
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.texture(RH.art.puff(false)), color: 0xff3a10, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(0.9, 0.9, 1); glow.position.set(0.12, 0.13, 0);
    neck.add(glow);
    const glow2 = new THREE.Sprite(glow.material.clone());
    glow2.material.opacity = 0.14; glow2.scale.set(1.5, 1.1, 1); glow2.position.set(0, 0.45, 0);
    g.add(glow2);
    if (o.light) {
      const halo = new THREE.Sprite(glow.material.clone());
      halo.material.opacity = 0.16; halo.scale.set(2.6, 2.2, 1); halo.position.set(0.1, 0.5, 0);
      g.add(halo);
      for (const E of eyes) {
        const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow.material.map, color: 0xffc890, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
        gl.scale.set(0.07, 0.07, 1); gl.position.x = 0.03; E.e.add(gl);
      }
    }
    g.traverse((q) => { if (q.isMesh) q.castShadow = !o.noShadow; });

    const R = rig(bones, { root, head, jaw, ears, eyes, glow });
    g.userData.pose = R.pose;
    g.userData.reset = R.reset;
    g.userData.coat = coat;
    g.userData.glow = [glow, glow2];
    R.pose(0, STILL);
    return g;
  }

  // On its pad: sitting, grinning, staring at whoever comes near.
  function pickupModel(kit) {
    const holder = new kit.THREE.Group(), turn = new kit.THREE.Group();
    const dog = build(kit, { noShadow: true });
    dog.scale.setScalar(0.9);
    dog.position.set(0, -0.62, 0);
    turn.add(dog); holder.add(turn);
    holder.userData.muzzle = 0;
    const still = { speed: 0, sit: 1, open: 0.45 };
    dog.userData.pose(4, still);
    // Turns about the middle of the dog, tail and all.
    const mid = RH.models.solidBox(kit, dog, 'dog on its pad').getCenter(new kit.THREE.Vector3());
    dog.position.x -= mid.x; dog.position.z -= mid.z;
    holder.userData.animate = (dt) => { turn.rotation.y += dt * 0.7; dog.userData.pose(dt, still); };
    return holder;
  }

  // ---------- the dogs in the world ----------
  const EMBER = { color: 0xff4010, size: 0.03, end: 0.005, life: 0.8 };
  const DROP = { color: 0xa9bfc0, size: 0.028, end: 0.012, life: 0.55, gravity: 9.8, alpha: 0.7, floor: true };
  const D = RH.SMILE || { LUNGE_R: 250, LUNGE_T: 0.42, LUNGE_CD: 1.6, FLOAT: 21 };
  const NEVER = 99;

  // All it needs is what a guest has too: where the dog is drawn, its state, its way (run), whom it is after, and the
  // water on the match clock. What it does between two reports is worked out from those here, on every screen alike.
  class SmileFx {
    constructor(fx) {
      this.fx = fx; this.THREE = fx.THREE; this.scene = fx.scene; this.kit = fx.kit;
      this.dogs = new Map();
      // Dogs built and not in the world now: the next one to appear is one of these.
      this.kennel = [];
      this.game = null;
      this.tide = null; // the cinema's water as drawn (see the end of this part)
      this.frame = 0;
      this.leave = (v, id) => { if (v.seen !== this.frame) { this.scene.remove(v.root); this.kennel.push(v.root); this.dogs.delete(id); } };
    }
    whelp() {
      const g = build(this.kit, { light: true });
      // How far its shadow can reach, for src/shadowcache.js.
      g.userData.coat.userData.shadowBall = new this.THREE.Sphere(new this.THREE.Vector3(), 1.1);
      return g;
    }
    // Out of the kennel, with nothing left of the dog it was before.
    fetch(d) {
      const root = this.kennel.pop() || this.whelp();
      root.userData.reset();
      this.scene.add(root);
      const v = {
        root, run: d.run || 0, yaw: d.yaw, x: d.x, y: d.y, z: d.z, seen: 0, state: d.state, float: 0, deep: 0,
        cd: 0.8, wet: 0, calm: 0, idle: 0, biteT: NEVER, landT: NEVER, shakeT: NEVER, airT: NEVER, ringT: 0, churn: 0, paw: 1,
        s: { speed: 0, dist: 0, turn: 0, leap: 0, crouch: 0, swim: 0, wade: 0, sit: 0, hunt: 0, fall: 0, open: 0.15, look: 0, bite: -1, land: -1, shake: -1 },
      };
      this.dogs.set(d.id, v);
      return v;
    }
    update(game, dt) {
      const fx = this.fx;
      // Another match: its dogs are other dogs, whatever their numbers.
      if (this.game !== game) { this.frame++; this.dogs.forEach(this.leave); this.game = game; }
      this.frame++;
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
          // Its head tears at what it has hold of. (A guest hears of the bite a moment before it sees the dog get there.)
          const v = this.dogs.get(e.pet);
          if (v) v.biteT = game.guest ? -0.09 : 0;
        } else if (e.type === 'hit' && e.weapon === 'bleed' && Math.random() < 0.8) {
          // Drops falling from the wound.
          for (let i = 0; i < 3; i++) fx.smoke.add(x + rnd(-0.12, 0.12), y - 0.2, z + rnd(-0.12, 0.12), rnd(-0.3, 0.3), rnd(-0.2, 0.3), rnd(-0.3, 0.3), { color: 0x6a0404, size: 0.04, end: 0.025, life: 0.7, gravity: 9, floor: true });
        }
      }
      const pets = game.pets;
      if (pets) for (let i = 0; i < pets.length; i++) this.dog(game, pets[i], dt);
      this.dogs.forEach(this.leave);
    }
    dog(game, d, dt) {
      const fx = this.fx, v = this.dogs.get(d.id) || this.fetch(d), s = v.s;
      v.seen = this.frame;
      // Blinked back to heel: it does not slide there.
      if (RH.hypot(d.x - v.x, d.y - v.y) > 300) { v.x = d.x; v.y = d.y; v.z = d.z; v.yaw = d.yaw; v.run = d.run || 0; }
      // Smoothed between steps; a guest's dogs come smooth already (src/networld.js), a second time would only trail.
      // The way it has gone trails its place by just as much, so that the paws stay where they are put.
      const k = game.guest ? 1 : Math.min(1, dt * 18), run0 = v.run, z0 = v.z, yaw0 = v.yaw;
      v.x += (d.x - v.x) * k; v.y += (d.y - v.y) * k; v.z += (d.z - v.z) * (game.guest ? 1 : Math.min(1, dt * 30));
      v.run += ((d.run || 0) - v.run) * k;
      v.yaw += RH.wrapAngle(d.yaw - v.yaw) * Math.min(1, dt * 12);

      // The water: how deep its paws are in it, and whether it hangs in it.
      const sea = this.tide && this.tide.on && this.tide.lv > 0 ? this.tide : null;
      const lv = sea ? sea.lv : game.waterLevel ? game.waterLevel() : 0, leaping = d.state === 2;
      v.deep = lv > 0 ? lv - v.z : 0;
      const afloat = leaping ? 0 : sm(D.FLOAT - 3, D.FLOAT - 0.8, v.deep);
      v.float += (afloat - v.float) * ease(9, dt);
      const lift = sea && v.float > 0.01 ? clamp(sea.swell(v.x, v.y), -8, 8) * v.float : 0;
      v.root.position.set(v.x * M, (v.z + lift) * M, v.y * M);
      v.root.rotation.y = -v.yaw;
      v.root.userData.coat.userData.shadowBall.center.set(v.x * M, v.z * M + 0.45, v.y * M);
      // The last seconds: it flickers.
      v.root.visible = d.t > 3 || Math.floor(d.t * 10) % 3 !== 0;

      // What it is up to.
      const speed = leaping ? 0 : Math.hypot(d.vx, d.vy) * M;
      const prey = d.target >= 0 ? game.players[d.target] : null, owner = game.players[d.owner];
      v.biteT = Math.min(NEVER, v.biteT + dt); v.landT = Math.min(NEVER, v.landT + dt); v.shakeT = Math.min(NEVER, v.shakeT + dt); v.airT = Math.min(NEVER, v.airT + dt);
      v.cd = Math.max(0, v.cd - dt);
      if (v.state === 2 && !leaping) { v.cd = D.LUNGE_CD; v.landT = v.deep > D.FLOAT - 6 ? NEVER : 0; }
      if (v.state !== 2 && leaping) { v.airT = 0; v.shakeT = NEVER; }
      v.state = d.state;
      // It crouches in the last moments before a leap: when the next one is due (d.cd; a guest counts from the last
      // landing) and the prey will be in reach.
      let crouch = 0;
      if (prey && !leaping && v.float < 0.5) {
        const r = RH.hypot(prey.x - v.x, prey.y - v.y), cd = d.cd === undefined ? v.cd : d.cd;
        const due = Math.max(cd, (r - D.LUNGE_R) / 335);
        // (In reach, ready, and still it does not go: something is in the way.)
        if (Math.abs(prey.z - v.z) < 120 && !(cd <= 0 && r < D.LUNGE_R - 25)) crouch = sm(0.24, 0.05, due);
      }
      // Whom it stares at: its prey, or, standing about, its owner.
      const at = prey || (speed < 0.6 && owner && owner.alive ? owner : null);
      let look = 0;
      if (at && !leaping) { look = RH.wrapAngle(Math.atan2(at.y - v.y, at.x - v.x) - v.yaw); if (Math.abs(look) > 2.4) look = 0; }

      // Out of the water and at ease, it shakes its coat dry.
      if (v.deep > 6) v.wet = Math.min(1, v.wet + dt * 2); else v.wet = Math.max(0, v.wet - dt / 40);
      v.calm = v.deep < 2 && !leaping && !prey && speed < 1.7 ? v.calm + dt : 0;
      if (v.wet > 0.4 && v.calm > 0.45) { v.shakeT = 0; v.wet = 0; }
      const shaking = v.shakeT < 1.25;
      // Left standing for long, it sits down.
      v.idle = v.calm > 0 && speed < 0.12 && !shaking ? v.idle + dt : 0;

      s.speed = speed; s.dist = leaping ? 0 : Math.max(0, v.run - run0) * M;
      s.turn = dt > 0 ? RH.wrapAngle(v.yaw - yaw0) / dt : 0;
      s.leap = leaping ? clamp(d.lungeT / D.LUNGE_T, 0.05, 1) : 0;
      s.crouch = crouch; s.swim = afloat; s.wade = leaping ? 0 : sm(2, 12, v.deep);
      s.sit = v.idle > 6 ? 1 : 0; s.hunt = prey ? 1 : 0; s.fall = dt > 0 && v.deep < 2 && !leaping ? (z0 - v.z) * M / dt : 0;
      s.open = prey ? 0.35 : 0.15; s.look = look;
      s.bite = v.biteT < 0.7 ? v.biteT : -1; s.land = v.landT < 0.5 ? v.landT : -1; s.shake = shaking ? v.shakeT : -1;
      v.root.userData.pose(dt, s);

      if (Math.random() < dt * 6) fx.glows.add(v.x * M + rnd(-0.2, 0.2), v.z * M + rnd(0.3, 0.8), v.y * M + rnd(-0.2, 0.2), 0, rnd(0.1, 0.4), 0, EMBER);
      // Water flung off the coat, all round, and still running off it at the start of a leap out of the water.
      if (shaking && v.shakeT > 0.1 && v.shakeT < 1.05) this.spray(v, dt * 150, 1.5, 0.45);
      else if (leaping && v.airT < 0.35 && v.wet > 0.3) this.spray(v, dt * 90, 0.5, 0.3);
    }
    // n drops off its coat (a fraction: by chance), thrown out across its back at speed out.
    spray(v, n, out, up) {
      const c = Math.cos(v.yaw), q = Math.sin(v.yaw);
      for (n = Math.min(12, Math.floor(n + Math.random())); n > 0; n--) {
        const f = rnd(-0.32, 0.42), a = rnd(-1.5, 1.5), side = Math.sin(a), h = Math.cos(a), w = out * rnd(0.6, 1.7), l = 0.15 * side;
        this.fx.smoke.add(v.x * M + c * f - q * l, v.z * M + up + 0.14 * h, v.y * M + q * f + c * l, -q * side * w + rnd(-0.2, 0.2), h * w * 0.9 + 0.3, c * side * w + rnd(-0.2, 0.2), DROP);
      }
    }
    // The water's own rings and drops round a dog that wades or swims (from TideView.bodies). step: seconds.
    wake(tide, step) {
      this.tide = tide;
      if (step <= 0 || tide.lv < 1) return;
      this.sea = tide; this.seaStep = step;
      this.dogs.forEach(this.stir || (this.stir = (v) => this.stirred(v, this.sea, this.seaStep)));
    }
    stirred(v, tide, step) {
      v.ringT -= step;
      if (v.deep < 1 || v.state === 2) return;
      const lv = tide.lv, sp = v.s.speed, k = Math.min(1, sp / 5), c = Math.cos(v.yaw), q = Math.sin(v.yaw);
      if (v.ringT <= 0) {
        v.ringT = sp > 0.6 ? clamp(0.85 / sp, 0.12, 0.6) : 1.1;
        tide.ring(v.x + c * 6 + rnd(-3, 3), v.y + q * 6 + rnd(-3, 3), 0.45 + 0.5 * k, 0.3 + 0.45 * k, 1.1);
      }
      // Kicked up by running paws; by a swimmer's forepaws, one side and then the other.
      v.churn += step * (v.float > 0.5 ? 2.7 + 0.6 * sp : 1.6 * sp);
      if (v.churn < 1) return;
      v.churn %= 1;
      v.paw = -v.paw;
      const px = v.x + c * 14 - q * 5 * v.paw, py = v.y + q * 14 + c * 5 * v.paw, n = 2 + Math.floor(4 * k);
      for (let i = 0; i < n; i++) tide.drop(0, px + rnd(-3, 3), py + rnd(-3, 3), lv + 1, c * sp * rnd(0.2, 0.7) + rnd(-0.6, 0.6), q * sp * rnd(0.2, 0.7) + rnd(-0.6, 0.6), rnd(0.6, 1.3 + k), 1, rnd(0.009, 0.02), lv);
    }
  }

  // The flood in the cinema (src/tideview.js) stirs round the dogs as it does round the fighters.
  if (RH.TideView) {
    const W = RH.TideView.prototype, bodies = W.bodies;
    if (bodies) W.bodies = function (game, t, step) {
      bodies.call(this, game, t, step);
      if (this.fx && this.fx.smileFx) this.fx.smileFx.wake(this, step);
    };
  }

  // ---------- the face that fills the screen ----------
  // Painted once, procedurally, to look like that photo: a husky's face pushed into the lens,
  // blown out in orange-red, dark mane framing it, pale staring eyes, and the grin, ear to ear,
  // swollen lips and gums and two rows of big crooked human teeth. Then film grain, a smear,
  // colour fringes and a hard vignette.
  let faceCanvas = null;
  function face() {
    if (faceCanvas) return faceCanvas;
    const W = 720, H = 720, c = document.createElement('canvas');
    c.width = W; c.height = H;
    let x = c.getContext('2d');
    let sd = 11;
    // Soft-edged drawing without canvas filters (blur filters crawl on software renderers): draw at
    // 1/k size and scale back up, smoothing does the blur.
    const soft = (k, f) => {
      const o = document.createElement('canvas'), main = x, t = main.getTransform();
      o.width = W / k; o.height = H / k;
      x = o.getContext('2d');
      x.setTransform(t.a / k, t.b / k, t.c / k, t.d / k, t.e / k, t.f / k);
      x.lineCap = main.lineCap;
      f();
      x = main;
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, W, H); x.restore();
    };
    const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const CX = W / 2;
    const path = (f) => { x.beginPath(); f(); };
    const fill = (col, f) => { path(f); x.fillStyle = col; x.fill(); };
    const radial = (px, py, r0, r1, stops) => { const g = x.createRadialGradient(px, py, r0, px, py, r1); for (const s of stops) g.addColorStop(s[0], s[1]); return g; };
    const strokes = (n, area, col, len, wid, dir) => {
      for (let i = 0; i < n; i++) {
        const p = area();
        if (!p) continue;
        const a = (dir ? dir(p[0], p[1]) : Math.PI / 2) + (R() - 0.5) * 0.6, l = len * (0.5 + R());
        x.strokeStyle = col(p[0], p[1]); x.lineWidth = wid * (0.5 + R());
        x.beginPath(); x.moveTo(p[0], p[1]);
        x.quadraticCurveTo(p[0] + Math.cos(a) * l * 0.5 + (R() - 0.5) * 4, p[1] + Math.sin(a) * l * 0.5, p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l);
        x.stroke();
      }
    };

    // Background: a dim room soaked in red, a blown-out window glare up behind.
    x.fillStyle = '#1a0300'; x.fillRect(0, 0, W, H);
    x.save(); x.translate(CX, H / 2); x.rotate(-0.05); x.translate(-CX, -H / 2);
    x.fillStyle = radial(W * 0.2, H * 0.08, 10, W * 0.6, [[0, 'rgba(255,190,80,.95)'], [0.25, 'rgba(230,80,10,.6)'], [1, 'rgba(60,5,0,0)']]);
    x.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(20,2,0,${0.25 + R() * 0.3})`; x.fillRect(i * 140 + R() * 40, 0, 18 + R() * 30, H); }

    // Mane: dark, a big shaggy head shape, the hair hanging down the sides to the shoulders.
    const mane = () => {
      x.moveTo(CX, 40);
      x.bezierCurveTo(CX + 220, 20, CX + 330, 140, CX + 330, 330);
      x.bezierCurveTo(CX + 340, 480, CX + 300, 620, CX + 340, H + 20);
      x.lineTo(CX - 340, H + 20);
      x.bezierCurveTo(CX - 300, 620, CX - 340, 480, CX - 330, 330);
      x.bezierCurveTo(CX - 330, 140, CX - 220, 20, CX, 40);
    };
    soft(8, () => fill('#1c0603', mane));
    // Ragged fur round the edge, rim lit orange where the glare catches it.
    strokes(2600, () => { const a = R() * Math.PI * 1.15 - Math.PI * 1.07, r = 300 + R() * 50; return [CX + Math.cos(a) * r * 1.05, 330 + Math.sin(a) * r]; },
      (px, py) => (px < CX && py < 260 && R() < 0.5 ? `rgba(${170 + R() * 60 | 0},${50 + R() * 30 | 0},10,.5)` : `rgba(${30 + R() * 30 | 0},6,3,.7)`), 26, 2.2, (px, py) => Math.atan2(py - 330, px - CX) + 0.5 * Math.sign(px - CX));
    strokes(1400, () => { const s = R() < 0.5 ? -1 : 1; return [CX + s * (250 + R() * 90), 300 + R() * 420]; },
      () => `rgba(${25 + R() * 50 | 0},${5 + R() * 8 | 0},3,.6)`, 40, 2.5, () => Math.PI / 2);

    // Chest: cream, overexposed, at the bottom.
    soft(10, () => fill(radial(CX, H + 60, 40, 330, [[0, '#ffe8b8'], [0.55, '#f0b070'], [1, 'rgba(200,90,30,0)']]), () => x.ellipse(CX, H + 40, 330, 220, 0, 0, TAU)));
    strokes(1500, () => [CX + (R() - 0.5) * 560, H - R() * 170], () => (R() < 0.5 ? 'rgba(255,230,190,.25)' : 'rgba(150,60,20,.25)'), 22, 1.6, (px) => Math.PI / 2 + (px - CX) / 600);

    // The face: orange-red, brightest in the middle.
    const faceShape = () => {
      x.moveTo(CX, 60);
      x.bezierCurveTo(CX + 180, 60, CX + 275, 170, CX + 290, 320);
      x.bezierCurveTo(CX + 300, 440, CX + 200, 560, CX + 90, 640);
      x.quadraticCurveTo(CX, 690, CX - 90, 640);
      x.bezierCurveTo(CX - 200, 560, CX - 300, 440, CX - 290, 320);
      x.bezierCurveTo(CX - 275, 170, CX - 180, 60, CX, 60);
    };
    soft(10, () => fill(radial(CX, 380, 30, 330, [[0, '#ffc080'], [0.35, '#ff7a3a'], [0.7, '#d0300c'], [1, '#5a0c02']]), faceShape));
    x.save(); path(faceShape); x.clip();
    soft(8, () => {
    // The dark mask: cap over the top, goggles round both eyes reaching out to the sides.
    x.fillStyle = 'rgba(40,6,2,.92)';
    path(() => {
      x.moveTo(CX - 300, 330); x.bezierCurveTo(CX - 260, 200, CX - 120, 200, CX - 60, 230);
      x.bezierCurveTo(CX - 30, 140, CX + 30, 140, CX + 60, 230);
      x.bezierCurveTo(CX + 120, 200, CX + 260, 200, CX + 300, 330);
      x.lineTo(CX + 300, 0); x.lineTo(CX - 300, 0); x.closePath();
    }); x.fill();
    for (const s of [-1, 1]) {
      fill(radial(CX + s * 140, 262, 30, 120, [[0, 'rgba(40,6,2,.95)'], [0.7, 'rgba(60,10,3,.8)'], [1, 'rgba(90,16,4,0)']]), () => x.ellipse(CX + s * 150, 265, 130, 85, s * 0.25, 0, TAU));
    }
    });
    // Pale blaze up the forehead and pale brow spots.
    fill(radial(CX, 200, 5, 120, [[0, 'rgba(255,170,110,.95)'], [1, 'rgba(240,110,50,0)']]), () => { x.moveTo(CX - 18, 70); x.lineTo(CX + 18, 70); x.quadraticCurveTo(CX + 46, 220, CX + 30, 270); x.lineTo(CX - 30, 270); x.quadraticCurveTo(CX - 46, 220, CX - 18, 70); });
    for (const s of [-1, 1]) fill(radial(CX + s * 120, 185, 3, 40, [[0, 'rgba(255,190,130,.9)'], [1, 'rgba(255,140,80,0)']]), () => x.ellipse(CX + s * 120, 185, 42, 24, s * 0.3, 0, TAU));
    // Fur texture across the face, combed out from the middle.
    strokes(5000, () => [CX + (R() - 0.5) * 580, 70 + R() * 580], (px, py) => (R() < 0.5 ? `rgba(255,${150 + R() * 80 | 0},${90 + R() * 60 | 0},.13)` : 'rgba(40,4,0,.16)'), 14, 1.4, (px, py) => Math.atan2(py - 250, px - CX) * 0.6 + Math.PI / 2 * 0.4);

    // Muzzle: the snout pulled up, red and puckered, the nose a dark blob on top of it.
    fill(radial(CX, 370, 10, 170, [[0, '#ff9a6a'], [0.5, '#f04a2a'], [1, 'rgba(200,30,10,0)']]), () => x.ellipse(CX, 380, 200, 110, 0, 0, TAU));
    x.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const s = R() < 0.5 ? -1 : 1, px = CX + s * (40 + R() * 170), py = 340 + R() * 80;
      x.strokeStyle = `rgba(${110 + R() * 50 | 0},10,5,${0.35 + R() * 0.3})`; x.lineWidth = 1.5 + R() * 3;
      path(() => { x.moveTo(px, py); x.quadraticCurveTo(px + s * 20, py + 15 + R() * 10, px + s * (10 + R() * 30), py + 35 + R() * 20); }); x.stroke();
      x.strokeStyle = 'rgba(255,170,120,.25)'; x.lineWidth = 1.5;
      path(() => { x.moveTo(px + s * 4, py - 2); x.quadraticCurveTo(px + s * 24, py + 13, px + s * 16, py + 30); }); x.stroke();
    }
    fill(radial(CX - 10, 330, 3, 50, [[0, '#4a1008'], [0.6, '#1c0402'], [1, '#0a0100']]), () => { x.moveTo(CX - 46, 320); x.bezierCurveTo(CX - 46, 290, CX + 46, 290, CX + 46, 320); x.bezierCurveTo(CX + 40, 350, CX + 10, 360, CX, 362); x.bezierCurveTo(CX - 10, 360, CX - 40, 350, CX - 46, 320); });
    for (const s of [-1, 1]) fill('rgba(0,0,0,.85)', () => x.ellipse(CX + s * 20, 334, 10, 6, s * 0.5, 0, TAU));
    fill('rgba(255,200,160,.55)', () => x.ellipse(CX - 14, 306, 13, 5, -0.2, 0, TAU));
    x.strokeStyle = 'rgba(90,6,2,.7)'; x.lineWidth = 3; path(() => { x.moveTo(CX, 362); x.quadraticCurveTo(CX + 3, 400, CX, 440); }); x.stroke();
    x.restore();
    // Break the outline of the face up into fur: tufts combed out over the dark mane.
    strokes(3200, () => { const a = R() * TAU, r = 1 + (R() - 0.6) * 0.16; const px = CX + Math.cos(a) * 285 * r, py = 360 + Math.sin(a) * 300 * r; return py > 80 ? [px, py] : null; },
      (px, py) => (py > 300 && R() < 0.6 ? `rgba(${200 + R() * 55 | 0},${70 + R() * 50 | 0},${20 + R() * 30 | 0},.5)` : `rgba(${50 + R() * 40 | 0},8,3,.6)`), 30, 2.2, (px, py) => Math.atan2(py - 360, px - CX) + 0.4 * (R() - 0.3));

    // The grin: from cheek to cheek, curling up at the corners under the eyes.
    const bz = (t, a, b, c2, d) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c2 + t ** 3 * d;
    const L = { x0: CX - 262, x1: CX + 262, y0: 300 };
    const up = (t, d) => [bz(t, L.x0, CX - 175, CX + 175, L.x1), bz(t, L.y0, 500 + (d || 0), 500 + (d || 0), L.y0)];
    const lo = (t, d) => [bz(t, L.x0 + 6, CX - 165, CX + 165, L.x1 - 6), bz(t, L.y0 + 6, 650 + (d || 0), 650 + (d || 0), L.y0 + 6)];
    const curveTo = (fn, d, back) => { for (let i = 0; i <= 40; i++) { const p = fn(back ? 1 - i / 40 : i / 40, d); i || back ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); } };
    // Lips and gums: swollen red all the way round, the inside dark.
    const mouthPath = (d1, d2) => path(() => { curveTo(up, d1); curveTo(lo, d2, true); x.closePath(); });
    soft(3, () => { mouthPath(-24, 20); x.fillStyle = '#b8180c'; x.fill(); mouthPath(-13, 11); x.fillStyle = '#f0402e'; x.fill(); });
    mouthPath(0, 0); x.fillStyle = '#c01828'; x.fill();
    mouthPath(26, -24); x.fillStyle = radial(CX, 520, 10, 260, [[0, '#2a0000'], [1, '#100000']]); x.fill();
    // Teeth: shovel incisors, pointed canines, big in the middle, crooked, yellowed at the gum.
    const tooth = (px, py, w, h, ang, can, down, shade) => {
      x.save(); x.translate(px, py); x.rotate(ang); if (!down) x.scale(1, -1);
      path(() => {
        x.moveTo(-w * 0.36, 0);
        x.bezierCurveTo(-w * 0.5, h * 0.3, -w * 0.52, h * 0.7, can ? -w * 0.25 : -w * 0.48, h * 0.95);
        if (can) x.quadraticCurveTo(0, h * 1.18, w * 0.25, h * 0.95);
        else x.quadraticCurveTo(0, h * 1.06, w * 0.48, h * 0.95);
        x.bezierCurveTo(w * 0.52, h * 0.7, w * 0.5, h * 0.3, w * 0.36, 0);
        x.closePath();
      });
      const g = x.createLinearGradient(0, 0, 0, h);
      const k = shade;
      g.addColorStop(0, `rgb(${150 * k | 0},${70 * k | 0},${40 * k | 0})`);
      g.addColorStop(0.25, `rgb(${235 * k | 0},${200 * k | 0},${140 * k | 0})`);
      g.addColorStop(0.6, `rgb(${255 * k | 0},${244 * k | 0},${205 * k | 0})`);
      g.addColorStop(1, `rgb(${225 * k | 0},${190 * k | 0},${140 * k | 0})`);
      x.fillStyle = g; x.fill();
      const sg = x.createLinearGradient(-w / 2, 0, w / 2, 0);
      sg.addColorStop(0, 'rgba(90,20,0,.55)'); sg.addColorStop(0.3, 'rgba(90,20,0,0)'); sg.addColorStop(0.75, 'rgba(90,20,0,0)'); sg.addColorStop(1, 'rgba(90,20,0,.6)');
      x.fillStyle = sg; x.fill();
      x.strokeStyle = 'rgba(40,5,0,.9)'; x.lineWidth = 2; x.stroke();
      fill('rgba(255,255,240,.45)', () => x.ellipse(-w * 0.12, h * 0.55, w * 0.08, h * 0.22, 0, 0, TAU));
      x.restore();
    };
    const row = (fn, n, down, d, scale, shade) => {
      const list = [];
      const ws = Array.from({ length: n }, (_, i) => 0.5 + 0.8 * Math.sin((i + 0.5) / n * Math.PI));
      const tot = ws.reduce((a, b) => a + b, 0);
      let acc = 0;
      for (let i = 0; i < n; i++) {
        const t = 0.035 + 0.93 * (acc + ws[i] / 2) / tot; acc += ws[i];
        const p = fn(t, d), q = fn(t + 0.01, d);
        const ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + (R() - 0.5) * 0.22;
        const w = ws[i] / tot * 560 * 1.15 * scale, can = Math.floor(Math.abs(i - (n - 1) / 2)) === 2;
        list.push([Math.abs(i - (n - 1) / 2), () => tooth(p[0] + (R() - 0.5) * 3, p[1] + (R() - 0.3) * 4, w, w * (can ? 1.7 : 1.4) * (down ? 1 : 0.9) * (0.9 + R() * 0.2), ang, can, down, shade * (0.85 + R() * 0.2))]);
      }
      // Outer teeth first, so the big front ones overlap them.
      list.sort((a, b) => b[0] - a[0]).forEach((e) => e[1]());
    };
    x.save(); mouthPath(4, -4); x.clip();
    row(up, 15, true, 30, 0.85, 0.55); row(lo, 13, false, -30, 0.85, 0.5);
    row(up, 17, true, 6, 1.05, 1.08); row(lo, 15, false, -6, 1.05, 1);
    // Wet gum between the tooth roots.
    for (const [fn, d] of [[up, 2], [lo, -2]]) { x.strokeStyle = '#c8182a'; x.lineWidth = 9; path(() => curveTo(fn, d)); x.stroke(); }
    x.restore();
    // The cheeks bunch up over the grin: a deep crease above it, a hot highlight above that.
    x.lineCap = 'round';
    soft(5, () => {
      x.lineCap = 'round';
      x.strokeStyle = 'rgba(70,4,0,.55)'; x.lineWidth = 16; path(() => curveTo(up, -42)); x.stroke();
      x.strokeStyle = 'rgba(255,190,130,.35)'; x.lineWidth = 22; path(() => curveTo(up, -70)); x.stroke();
      x.strokeStyle = 'rgba(60,0,0,.5)'; x.lineWidth = 20; path(() => curveTo(lo, 42)); x.stroke();
    });
    // Lip highlights, swollen.
    x.strokeStyle = 'rgba(255,150,110,.55)'; x.lineWidth = 4;
    path(() => curveTo(up, -15)); x.stroke(); path(() => curveTo(lo, 13)); x.stroke();
    x.strokeStyle = 'rgba(80,0,0,.5)'; x.lineWidth = 3;
    path(() => curveTo(up, -25)); x.stroke(); path(() => curveTo(lo, 21)); x.stroke();

    x.restore();
    // Grade it like the photo: drenched in orange-red, highlights blown out, shadows crushed.
    x.globalCompositeOperation = 'multiply';
    x.fillStyle = '#ffa878'; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'screen';
    x.fillStyle = radial(CX, 360, 40, 420, [[0, 'rgba(255,120,40,.35)'], [1, 'rgba(120,20,0,0)']]); x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'overlay';
    x.fillStyle = 'rgba(230,40,0,.35)'; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';
    x.save(); x.translate(CX, H / 2); x.rotate(-0.05); x.translate(-CX, -H / 2);
    // Eyes: pale and wide, white all round, pin-prick pupils, raw red rims. They glow.
    for (const s of [-1, 1]) {
      const ex = CX + s * 132, ey = 258;
      fill('rgba(20,2,0,.9)', () => x.ellipse(ex, ey, 58, 52, s * 0.15, 0, TAU));
      fill(radial(ex, ey + 4, 30, 50, [[0, '#ff6040'], [0.6, '#c02010'], [1, 'rgba(90,10,0,0)']]), () => x.ellipse(ex, ey + 4, 50, 46, 0, 0, TAU));
      fill(radial(ex - 6, ey - 6, 4, 40, [[0, '#fbf6ec'], [0.5, '#efe2d0'], [0.82, '#e0a888'], [1, '#b04a30']]), () => x.ellipse(ex, ey, 38, 36, 0, 0, TAU));
      for (let i = 0; i < 16; i++) {
        const a = R() * TAU; let r = 37, px = ex + Math.cos(a) * r, py = ey + Math.sin(a) * r;
        x.strokeStyle = `rgba(${170 + R() * 60 | 0},20,10,${0.3 + R() * 0.5})`; x.lineWidth = 0.8 + R();
        path(() => { x.moveTo(px, py); while (r > 14 + R() * 6) { r -= 3; const aa = a + (R() - 0.5) * 0.3; px = ex + Math.cos(aa) * r; py = ey + Math.sin(aa) * r; x.lineTo(px, py); } }); x.stroke();
      }
      fill('rgba(110,80,50,.9)', () => x.arc(ex + s * -3, ey + 1, 11, 0, TAU));
      fill('#d8ccb4', () => x.arc(ex + s * -3, ey + 1, 8.5, 0, TAU));
      fill('#060101', () => x.arc(ex + s * -3, ey + 1, 4.2, 0, TAU));
      fill('rgba(255,255,255,.95)', () => x.arc(ex - 12, ey - 12, 5, 0, TAU));
      x.globalCompositeOperation = 'lighter';
      fill(radial(ex, ey, 10, 90, [[0, 'rgba(255,190,150,.22)'], [1, 'rgba(255,80,20,0)']]), () => x.arc(ex, ey, 90, 0, TAU));
      x.globalCompositeOperation = 'source-over';
    }

    x.restore();
    // Smear: a ghost of the picture dragged sideways.
    x.globalCompositeOperation = 'lighten'; x.globalAlpha = 0.22;
    x.drawImage(c, 7, 2); x.drawImage(c, -4, 5);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    // Colour fringes, grain, dust.
    const img = x.getImageData(0, 0, W, H), d = img.data, src = new Uint8ClampedArray(d);
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const i = (py * W + px) * 4, rx = Math.min(W - 1, px + 3), bx = Math.max(0, px - 3);
        const n = (R() - 0.5) * 60;
        // Blown highlights, crushed shadows: the look of a cheap flash photo.
        const r = src[(py * W + rx) * 4] / 255, g = src[i + 1] / 255, b = src[(py * W + bx) * 4 + 2] / 255;
        d[i] = 255 * Math.min(1, Math.pow(r, 1.15) * 1.45) + n;
        d[i + 1] = 255 * Math.min(1, Math.pow(g, 1.3) * 1.6) + n * 0.8;
        d[i + 2] = 255 * Math.min(1, Math.pow(b, 1.4) * 1.5) + n * 0.6;
      }
    }
    x.putImageData(img, 0, 0);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,${200 + R() * 55 | 0},${150 + R() * 80 | 0},${0.2 + R() * 0.5})`; x.fillRect(R() * W, R() * H, 1 + R() * 2, 1 + R() * 2); }
    x.fillStyle = radial(CX, H * 0.47, W * 0.28, W * 0.72, [[0, 'rgba(0,0,0,0)'], [0.7, 'rgba(10,0,0,.6)'], [1, 'rgba(0,0,0,.97)']]);
    x.fillRect(0, 0, W, H);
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
    // Two dogs are built with the map, and drawn once with everything else that is put away (View.touchWorld).
    const warm = F.warm, shelved = F.shelved;
    if (warm && shelved) {
      F.warm = function () {
        const bits = warm.call(this);
        if (this.kit) {
          if (!this.smileFx) this.smileFx = new SmileFx(this);
          while (this.smileFx.kennel.length < 2) this.smileFx.kennel.push(this.smileFx.whelp());
        }
        return bits;
      };
      F.shelved = function () { return shelved.call(this).concat(this.smileFx ? this.smileFx.kennel : []); };
    }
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
