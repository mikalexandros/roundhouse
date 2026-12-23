// Die Groene to look at and listen to: the gun (a slime with a smug face, wedged into a worn spray gun), the glob it
// spits, the goo a victim turns into with that same face, the lumps it loses, how those crawl home and how the goo
// stands up as a person again, the sound and the HUD. The rules live in src/groene.js.
//
// The face is traced from the drawing it was made after (coordinates in pixels of that drawing) and built in relief:
// eyeballs bulging out of the outline, lids that really slide over them, puffed-up teeth, a mouth cut into the body
// and ink lines that are round cords, not paint.
(function (RH) {
  'use strict';
  if (!RH.loot || !RH.models) return;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const backOut = (k) => { k = clamp(k, 0, 1); const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const spring = (w, z) => ({ x: 0, v: 0, w, z });
  const stepSpring = (s, dt) => {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { s.v += (-s.w * s.w * s.x - 2 * s.z * s.w * s.v) * h; s.x += s.v * h; }
  };
  const GREEN = 0x00ff33, BRIGHT = 0x5cff7c;

  // ---------- the drawing ----------
  const S = 0.00024;           // metres a pixel, as the gun wears it
  const CU = 966, CV = 965;    // the middle of the face
  const INK = 20 * S;          // half a line (it sinks into the surface a little)
  const nat = (l) => l.map(([u, v]) => [(u - CU) * S, (CV - v) * S]);
  // Each eye: its middle, the outer edge of its outline, and where it looks (across and up, 1 is the edge).
  const EYES = [
    { c: [417, 799], look: [-0.55, 0.55], pts: [[425, 648], [463, 652], [530, 672], [565, 705], [576, 740], [576, 765], [572, 810], [560, 855], [530, 903], [490, 935], [460, 948], [400, 948], [370, 940], [325, 908], [283, 855], [262, 810], [258, 770], [266, 730], [290, 690], [340, 660]] },
    { c: [1450, 832], look: [-0.62, 0.56], pts: [[1450, 613], [1540, 632], [1620, 685], [1660, 760], [1674, 840], [1668, 900], [1640, 965], [1595, 1018], [1545, 1037], [1435, 1052], [1390, 1042], [1340, 1010], [1290, 950], [1250, 895], [1230, 825], [1228, 775], [1250, 725], [1300, 655], [1370, 622]] },
  ];
  const TEETH = nat([[606, 990], [640, 984], [735, 978], [900, 978], [1080, 981], [1180, 987], [1242, 996], [1222, 1013], [1150, 1035], [1060, 1052], [960, 1059], [890, 1055], [800, 1048], [700, 1031], [645, 1012]]);
  const MOUTH = nat([[584, 990], [604, 963], [640, 955], [735, 951], [900, 952], [1080, 954], [1180, 959], [1247, 966], [1300, 985], [1362, 1045], [1335, 1105], [1280, 1170], [1185, 1252], [1120, 1278], [1000, 1303], [880, 1315], [800, 1319], [764, 1316], [761, 1298], [768, 1283], [820, 1257], [868, 1220], [892, 1180], [900, 1145], [893, 1105], [881, 1083], [800, 1077], [700, 1060], [620, 1025]]);
  // Loose strokes: the points, and half the line at either end.
  const STROKES = [
    { pts: nat([[524, 892], [580, 893], [612, 892], [644, 891]]), r: [0.8, 0.12] },
    { pts: nat([[1120, 919], [1180, 913], [1258, 899]]), r: [0.72, 0.72] },
    { pts: nat([[1379, 1040], [1381, 1105], [1368, 1160], [1340, 1212], [1308, 1258]]), r: [0.75, 0.15] },
  ];

  const inside = (poly, x, y) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  const edge = (poly, x, y) => {
    let best = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[j], b = poly[i], ex = b[0] - a[0], ey = b[1] - a[1];
      const u = clamp(((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1), 0, 1);
      best = Math.min(best, Math.hypot(x - a[0] - ex * u, y - a[1] - ey * u));
    }
    return best;
  };

  // ---------- materials ----------
  // Drawn, not lit: the drawing's flat colours stay what they are on every map, day or night. A surface that turns
  // to the floor gets the darker tone, one that catches the light from above a crisp shine; nothing in between.
  const MATS = new WeakMap();
  function mats(kit) {
    let m = MATS.get(kit);
    if (m) return m;
    const { THREE } = kit;
    const cel = (color, dark, shine, much) => {
      const c = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });
      c.onBeforeCompile = (sh) => {
        sh.uniforms.celDark = { value: new THREE.Color(dark) };
        sh.uniforms.celShine = { value: new THREE.Color(shine) };
        sh.uniforms.celMuch = { value: much };
        sh.vertexShader = 'varying vec3 celN; varying vec3 celV;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  celN = normalMatrix * normal; celV = -mvPosition.xyz;');
        sh.fragmentShader = 'varying vec3 celN; varying vec3 celV; uniform vec3 celDark; uniform vec3 celShine; uniform float celMuch;\nfloat step2(float at, float v) { float w = max(fwidth(v), 1e-4); return smoothstep(at - w, at + w, v); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          vec3 cn = normalize(celN) * (gl_FrontFacing ? 1.0 : -1.0), cv = normalize(celV), cu = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          diffuseColor.rgb = mix(celDark, diffuseColor.rgb, step2(-0.86, dot(cn, cu)));
          float ch = dot(cn, normalize(normalize(cu * 1.15 + vec3(-0.35, 0.0, 0.3)) + cv));
          diffuseColor.rgb = mix(diffuseColor.rgb, celShine, celMuch * step2(0.977, ch));`);
      };
      c.customProgramCacheKey = () => 'groene-cel';
      return c;
    };
    // Ink round the outside: the back faces, pushed out. far: measured in the world, and never thinner than a line
    // on the screen, for things that are stretched and seen from a distance.
    const hull = (w, far, grow = 0.0011) => {
      const c = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });
      c.onBeforeCompile = (sh) => {
        sh.vertexShader = far
          ? sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n  mvPosition.xyz += normalize(normalMatrix * normal) * (${w} + ${grow.toFixed(4)} * length(mvPosition.xyz)); gl_Position = projectionMatrix * mvPosition;`)
          : sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  transformed += normalize(normal) * ${w};`);
      };
      c.customProgramCacheKey = () => 'groene-hull' + w + far + grow;
      return c;
    };
    const flat = (color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });
    m = {
      slime: cel(GREEN, 0x00cf2c, 0xc4ffd0, 0.9), goo: cel(GREEN, 0x00cf2c, 0x8affa4, 0.75), white: cel(0xffffff, 0xffffff, 0xffffff, 0), black: cel(0x232826, 0x121513, 0x7d8a83, 0.8),
      ink: flat(0x000000), hole: flat(0x000000), glint: flat(0xffffff), skin: flat(GREEN), coal: flat(0x232826), back: new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide }), shine: flat(0xc4ffd0), hull: hull(0.0062, false), lash: hull(0.0036, false), thin: hull(0.0036, true, 0), wide: hull(0.0085, true),
    };
    MATS.set(kit, m);
    return m;
  }
  // The slime's material is tinted per vertex; what has no tint of its own is plain.
  function plain(THREE, g, shade) {
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = shade ? shade(g.attributes.position, i) : 1; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }

  // ---------- pieces of the face ----------
  // A flat outline filled in, cut fine and laid over the surface z = base(x, y), raised by lift(distance to the edge).
  function patch(THREE, poly, base, lift, levels) {
    const flat = new THREE.ShapeGeometry(new THREE.Shape(poly.map((p) => new THREE.Vector2(p[0], p[1]))));
    const g0 = flat.index ? flat.toNonIndexed() : flat;
    let tri = [];
    const a = g0.attributes.position;
    for (let i = 0; i < a.count; i++) tri.push(a.getX(i), a.getY(i));
    for (let l = 0; l < levels; l++) {
      const out = [];
      for (let i = 0; i < tri.length; i += 6) {
        const [ax, ay, bx, by, cx, cy] = tri.slice(i, i + 6);
        const dx = (ax + bx) / 2, dy = (ay + by) / 2, ex = (bx + cx) / 2, ey = (by + cy) / 2, fx = (cx + ax) / 2, fy = (cy + ay) / 2;
        out.push(ax, ay, dx, dy, fx, fy, dx, dy, bx, by, ex, ey, fx, fy, ex, ey, cx, cy, dx, dy, ex, ey, fx, fy);
      }
      tri = out;
    }
    const n = tri.length / 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), h = (x, y) => base(x, y) + lift(edge(poly, x, y));
    for (let i = 0; i < n; i++) {
      const x = tri[i * 2], y = tri[i * 2 + 1], z = h(x, y), e = 0.0006;
      const nx = (h(x - e, y) - h(x + e, y)) / (2 * e), ny = (h(x, y - e) - h(x, y + e)) / (2 * e), l = Math.hypot(nx, ny, 1);
      pos.set([x, y, z], i * 3); nor.set([nx / l, ny / l, 1 / l], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }
  const puff = (h, w) => (d) => h * Math.sqrt(clamp(d / w, 0, 1) * (2 - clamp(d / w, 0, 1)));

  // A round cord through the points, r thick (one number, or one for either end), its ends just rounded off.
  function cord(THREE, pts, r, segs) {
    const K = RH.loot.boneKit(THREE), at = Array.isArray(r) ? r : [r, r], tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), segs, 1, 14);
    const p = tube.attributes.position, c = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      tube.parameters.path.getPointAt(i / segs, c);
      const k = lerp(at[0], at[1], i / segs);
      for (let j = 0; j <= 14; j++) { const n = i * 15 + j; p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k); }
    }
    const end = new THREE.SphereGeometry(1, 16, 12), a = pts[0], b = pts[pts.length - 1];
    return K.bake([[tube], [end, a[0], a[1], a[2], 0, 0, 0, at[0], at[0], at[0]], [end, b[0], b[1], b[2], 0, 0, 0, at[1], at[1], at[1]]]);
  }

  // An ink line lying on the surface.
  function line(THREE, pts, base, r, closed, up) {
    const at = pts.map(([x, y]) => [x, y, base(x, y) + (up || 0)]);
    return closed ? RH.loot.boneKit(THREE).taper(at, r, pts.length * 8, 10, true) : cord(THREE, at, r, 30);
  }

  // The mouth: teeth, their ink, the strokes; and where the body is not cut open for it, a black filling.
  function mouthParts(THREE, base, filled) {
    const out = [];
    // On the gun it is a real hollow (the body behind it is pushed in further still), on the goo a black skin.
    out.push(['hole', patch(THREE, MOUTH, base, filled ? puff(0.0016, 0.006) : (d) => -0.024 * ease(d / 0.014), 4)]);
    out.push(['ink', line(THREE, MOUTH, base, INK * 0.8, true, 0.001)]);
    out.push(['white', patch(THREE, TEETH, base, (d) => 0.001 + puff(0.005, 0.009)(d), 3)]);
    out.push(['ink', line(THREE, TEETH, base, INK * 0.7, true, 0.002)]);
    for (const s of STROKES) out.push(['ink', line(THREE, s.pts, base, [INK * s.r[0], INK * s.r[1]], false, 0.0018)]);
    // One mesh for each colour.
    const by = new Map();
    for (const [m, g] of out) by.set(m, (by.get(m) || []).concat([[g]]));
    return [...by].map(([m, list]) => [m, RH.loot.boneKit(THREE).bake(list)]);
  }

  // An eye: a ball the shape of its outline, with a pupil that rolls over it and a lid that slides up from below.
  // The meshes are made by hang(); set(lid, across, up) moves them. lid: 0 as drawn, -0.6 wide awake, 1.45 shut.
  function eye(THREE, def, depth) {
    const c = def.c, polar = def.pts.map(([u, v]) => { const x = u - c[0], y = c[1] - v, r = Math.hypot(x, y); return [Math.atan2(y, x), (r - 14) * S]; }).sort((a, b) => a[0] - b[0]);
    const N = 96, R = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = -Math.PI + (i / N) * TAU;
      let k = polar.findIndex((p) => p[0] > a);
      if (k < 0) k = 0;
      const q = polar[k], p = polar[(k + polar.length - 1) % polar.length];
      const span = (q[0] - p[0] + TAU) % TAU || TAU, t = ((a - p[0] + TAU) % TAU) / span;
      R[i] = lerp(p[1], q[1], t);
    }
    // The corners between the traced points, rounded.
    for (let n = 0; n < 7; n++) { const o = R.slice(); for (let i = 0; i < N; i++) R[i] = (o[(i + N - 1) % N] + 2 * o[i] + o[(i + 1) % N]) / 4; }
    const rAt = (a) => { const f = ((a + Math.PI) / TAU) * N, i = Math.floor(f), t = f - i; return lerp(R[((i % N) + N) % N], R[(i + 1) % N], t); };
    // From the unit ball to the eye.
    const warp = (arr, i, x, y, z) => {
      const p = Math.hypot(x, y), r = p > 1e-6 ? rAt(Math.atan2(y, x)) : 0;
      arr[i * 3] = p > 1e-6 ? x * r : 0; arr[i * 3 + 1] = p > 1e-6 ? y * r : 0; arr[i * 3 + 2] = z * depth;
    };
    const ball = new THREE.SphereGeometry(1, 36, 24);
    const bp = ball.attributes.position;
    for (let i = 0; i < bp.count; i++) warp(bp.array, i, bp.getX(i), bp.getY(i), bp.getZ(i));
    ball.computeVertexNormals();
    const ring = [];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, r = rAt(a > Math.PI ? a - TAU : a); ring.push([Math.cos(a) * r, Math.sin(a) * r, 0.0045]); }
    const outline = RH.loot.boneKit(THREE).taper(ring, INK, 90, 8, true);
    const grid = (rows, cols, wrap) => {
      const g = new THREE.BufferGeometry(), idx = [], w = wrap ? cols : cols + 1;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((rows + 1) * w * 3), 3));
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * w + j, b = i * w + ((j + 1) % w); idx.push(a, b, a + w, b, b + w, a + w); }
      g.setIndex(idx);
      g.userData.w = w;
      return g;
    };
    const pupil = grid(10, 40, true), glint = grid(3, 20, true), lid = plain(THREE, grid(12, 26)), rim = grid(26, 7, true);
    const cap = (g, rows, cols, gx, gy, rad, lift) => {
      // A round patch of the ball about the direction (gx, gy).
      const gz = Math.sqrt(Math.max(0.04, 1 - gx * gx - gy * gy)), l = Math.hypot(gx, gy, gz), dx = gx / l, dy = gy / l, dz = gz / l;
      const hx = Math.hypot(dx, dz) || 1, ux = dz / hx, uz = -dx / hx, vx = dy * uz, vy = dz * ux - dx * uz, vz = -dy * ux;
      const a = g.attributes.position.array;
      for (let i = 0; i <= rows; i++) for (let j = 0; j < cols; j++) {
        const q = (i / rows) * rad, t = (j / cols) * TAU, s = Math.sin(q), k = Math.cos(q), e = lift * (1 + (i < rows ? 0.012 : -0.03));
        const cu = Math.cos(t) * s, cv = Math.sin(t) * s;
        warp(a, i * cols + j, (dx * k + ux * cu + vx * cv) * e, (dy * k + vy * cv) * e, (dz * k + uz * cu + vz * cv) * e);
      }
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
    };
    // Half the lid's line, as thick as all the others.
    const w = (INK * 0.8 * N) / R.reduce((a, b) => a + b, 0);
    let was = null;
    const set = (open, gx, gy) => {
      open = clamp(open, -0.9, 1.5);
      const r = Math.hypot(gx, gy);
      if (r > 0.84) { gx *= 0.84 / r; gy *= 0.84 / r; }
      if (was && Math.abs(was[0] - open) + Math.abs(was[1] - gx) + Math.abs(was[2] - gy) < 0.003) return;
      was = [open, gx, gy];
      cap(pupil, 10, 40, gx, gy, 0.6, 1.02);
      cap(glint, 3, 20, gx, gy, 0.15, 1.05);
      const a = lid.attributes.position.array, b = rim.attributes.position.array, K = 1.055;
      const top = (s) => open - 0.26 * (1 - s) * (1 - s) * 2;
      for (let i = 0; i <= 12; i++) for (let j = 0; j <= 26; j++) {
        const t = (j / 26) * Math.PI, s = Math.sin(t), f = lerp(-Math.PI * 0.62, top(s), i / 12);
        warp(a, i * 27 + j, Math.cos(t) * K, s * Math.sin(f) * K, s * Math.cos(f) * K);
      }
      for (let i = 0; i <= 26; i++) {
        const t = lerp(0.1, Math.PI - 0.1, i / 26), s = Math.sin(t), f = top(s);
        for (let j = 0; j < 7; j++) {
          const q = (j / 7) * TAU, o = K - 0.015 + Math.cos(q) * w, d = f + Math.sin(q) * w;
          warp(b, i * 7 + j, Math.cos(t) * o, s * Math.sin(d) * o, s * Math.cos(d) * o);
        }
      }
      lid.attributes.position.needsUpdate = rim.attributes.position.needsUpdate = true;
      lid.computeVertexNormals(); rim.computeVertexNormals();
    };
    set(0, def.look[0], def.look[1]);
    const hang = (kit) => {
      const M = mats(kit), g = new THREE.Group();
      for (const [geo, m] of [[ball, M.lash], [ball, M.white], [outline, M.ink], [pupil, M.ink], [glint, M.glint], [lid, M.slime], [rim, M.ink]]) {
        const mesh = new THREE.Mesh(geo, m);
        mesh.userData.noFinish = true;
        // They change shape inside a ball that stays the same.
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.09);
        g.add(mesh);
      }
      return g;
    };
    return { hang, set, look: def.look, x: (c[0] - CU) * S, y: (CV - c[1]) * S };
  }

  // How a face behaves: blinks, glances and moods, the same on the gun and on the goo.
  function mood() {
    const m = { blink: 0, next: rnd(1, 4), gx: 0, gy: 0, tx: 0, ty: 0, hold: 0, wide: 0 };
    // want: how far shut it is by itself; at: a glance [across, up] it is made to take, or null.
    m.step = (dt, eyes, want, at) => {
      m.next -= dt;
      if (m.next <= 0) { m.next = Math.random() < 0.2 ? 0.22 : rnd(1.6, 5); m.blink = 1; }
      m.blink = Math.max(0, m.blink - dt * 5.5);
      m.hold -= dt;
      if (m.hold <= 0) { const away = Math.random() < 0.3; m.tx = away ? rnd(0.5, 1.05) : 0; m.ty = away ? rnd(-0.45, 0.1) : 0; m.hold = away ? rnd(0.6, 1.2) : rnd(3, 7); }
      m.wide = Math.max(0, m.wide - dt * 1.7);
      const k = 1 - Math.exp(-dt * 13), sx = at ? at[0] : m.tx, sy = at ? at[1] : m.ty;
      m.gx += (sx - m.gx) * k; m.gy += (sy - m.gy) * k;
      const shut = Math.sin(m.blink * Math.PI);
      for (const e of eyes) e.set(lerp(want - m.wide * 0.8, 1.45, shut), e.look[0] + m.gx, e.look[1] + m.gy);
    };
    return m;
  }

  // ---------- the gun ----------
  // The drawing itself as a blaster: one smooth block of its green with the face over the whole flank, running out
  // into a neck and a fat round lip. Everything that is not green is black, and it is all drawn round in ink.
  // The block's middle (gun space: +x the muzzle, the grip at the origin), its half height and width.
  const FX = 0.17, FY = 0.118, BH = 0.115, BW = 0.082, SQ = 3.1;
  const TAIL = -0.225, NOSE = 0.246, NECK = 0.056, LIP = 0.274, LR = 0.062, LT = 0.019;
  // The block's half height, half width and squareness at u along it (forward from the middle).
  const ring = (u) => {
    const t = clamp((-0.12 - u) / (-0.12 - TAIL), 0, 1), e = Math.pow(Math.max(0, 1 - Math.pow(t, 2.7)), 1 / 2.7), n = clamp((u - 0.15) / (NOSE - 0.15), 0, 1), k = 1 - Math.pow(Math.max(0, 1 - Math.pow(n, 2.7)), 1 / 2.7);
    return [lerp(BH * e, NECK, k), lerp(BW * lerp(e, 1, 0.12 * (1 - t)), NECK, k), lerp(SQ, 2, k)];
  };
  // Height of its flank over the middle plane, in the drawing's own directions (x to the right is to the rear).
  const flank = (X, Y) => {
    const [h, w, q] = ring(clamp(-X, TAIL + 0.004, LIP)), c = clamp(Math.abs(Y) / h, 0, 0.99);
    return w * Math.pow(1 - Math.pow(c, q), 1 / q);
  };
  const GEO = new WeakMap();
  function shapes(THREE) {
    let G = GEO.get(THREE);
    if (G) return G;
    const NT = 144, rows = [];
    for (let i = 0; i <= 26; i++) rows.push([lerp(TAIL, -0.12, 1 - Math.cos((i / 26) * Math.PI / 2)), null]);
    for (let i = 1; i <= 56; i++) rows.push([lerp(-0.12, 0.15, i / 56), null]);
    for (let i = 1; i <= 26; i++) rows.push([lerp(0.15, NOSE, Math.sin((i / 26) * Math.PI / 2)), null]);
    rows.push([LIP - LT, null]);
    for (let i = 0; i <= 20; i++) { const a = Math.PI * (1 - (i / 20) * 1.55); rows.push([LIP + Math.cos(a) * LT, LR + Math.sin(a) * LT]); }
    const pos = new Float32Array(rows.length * NT * 3), idx = [];
    rows.forEach(([u, r], i) => {
      const [h, w, q] = r ? [r, r, 2] : ring(u);
      for (let j = 0; j < NT; j++) {
        const a = (j / NT) * TAU, c = Math.cos(a), s = Math.sin(a), k = i * NT + j;
        const y = Math.sign(c) * Math.pow(Math.abs(c), 2 / q) * h;
        let z = Math.sign(s) * Math.pow(Math.abs(s), 2 / q) * w;
        // The mouth is cut into it, on both flanks.
        if (Math.abs(z) > 0.012 && inside(MOUTH, -u, y)) z -= Math.sign(z) * (0.005 + 0.026 * ease(edge(MOUTH, -u, y) / 0.014));
        pos.set([u, y, z], k * 3);
        if (i < rows.length - 1) { const b = i * NT + ((j + 1) % NT); idx.push(k, b, k + NT, b, b + NT, k + NT); }
      }
    });
    const body = new THREE.BufferGeometry();
    body.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    body.setIndex(idx);
    body.computeVertexNormals();
    // A drip hanging from y = 0, 1 long: a full round end, a neck, and a foot that spreads out and sinks into the flank.
    const dr = [], ds = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, neck = ease((t - 0.3) / 0.3), up = clamp((t - 0.55) / 0.45, 0, 1), r = t < 0.3 ? 0.29 * Math.sqrt(1 - Math.pow(1 - t / 0.3, 2)) : lerp(0.29, 0.225, neck);
      for (let j = 0; j < 32; j++) { const a = (j / 32) * TAU; dr.push(Math.sin(a) * (r + 0.16 * up * up), t - 1, Math.cos(a) * r * (1 - 0.97 * up)); if (i < 40) { const k = i * 32 + j, n = i * 32 + ((j + 1) % 32); ds.push(k, n, k + 32, n, n + 32, k + 32); } }
    }
    const drip = new THREE.BufferGeometry();
    drip.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dr), 3));
    drip.setIndex(ds);
    G = {
      body, face: mouthParts(THREE, flank, false),
      // On the goo the face lies on a rounder, softer front.
      flat: mouthParts(THREE, (x, y) => -(x * x) / 0.36 - (y * y) / 0.7, true),
      drip: weld(THREE, drip.toNonIndexed()),
      shine: [[-0.147, -0.07], [-0.047, -0.044]].map(([a, b]) => { const l = []; for (let i = 0; i <= 8; i++) { const x = lerp(a, b, i / 8); l.push([x, 0.0915, flank(x, 0.0915) - 0.0008]); } return cord(THREE, l, 0.0044, 24); }),
    };
    GEO.set(THREE, G);
    return G;
  }

  // Corners that lie on each other made one, so the shading runs on and the ink round it stays closed.
  function weld(THREE, geo) {
    const p = geo.attributes.position, at = new Map(), out = [], idx = [];
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 2e5)).join();
      if (!at.has(key)) { at.set(key, out.length / 3); out.push(p.getX(i), p.getY(i), p.getZ(i)); }
      idx.push(at.get(key));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function build(kit) {
    const { THREE } = kit, M = mats(kit), G = shapes(THREE);
    // fixed: all that never moves, joined into a few meshes at the end.
    const g = new THREE.Group(), fixed = new THREE.Group();
    g.add(fixed);
    const put = (geo, m, x, y, z, parent) => { const q = new THREE.Mesh(geo, m); q.position.set(x || 0, y || 0, z || 0); q.userData.noFinish = true; (parent || fixed).add(q); return q; };
    const group = (x, y, z, parent) => { const q = new THREE.Group(); q.position.set(x || 0, y || 0, z || 0); (parent || g).add(q); return q; };
    const inked = (geo, m, x, y, z, parent, line) => { put(geo, line || M.hull, x, y, z, parent); return put(geo, m, x, y, z, parent); };
    // A side view given thickness, its edges rounded over; its ink is the same shape cut a line larger all round.
    const slab = (pts, thick, round, x, y, z) => {
      const s = new THREE.Shape();
      pts.forEach((p, i) => { if (p[0] === 'q') s.quadraticCurveTo(p[1], p[2], p[3], p[4]); else if (i) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); });
      for (const more of [0.0055, 0]) {
        const b = round * 0.8, geo = new THREE.ExtrudeGeometry(s, { depth: thick - 2 * round, bevelEnabled: true, bevelThickness: round + more, bevelSize: b + more, bevelOffset: -b, bevelSegments: 8, curveSegments: 24 });
        put(geo.translate(0, 0, round - thick / 2), more ? M.back : M.coal, x, y, z);
      }
    };

    // ---- the block with the face, on a point of its own so it can wobble ----
    const slime = group(FX, FY, 0);
    inked(G.body, M.skin, 0, 0, 0, slime);
    const eyes = EYES.map((d, i) => eye(THREE, d, i ? 0.021 : 0.017));
    for (const side of [-1, 1]) {
      // The left flank carries the drawing as it is, looking towards the muzzle; the right one its mirror image.
      const f = group(0, 0, 0, slime);
      f.scale.set(-1, 1, side);
      for (const [m, geo] of G.face) put(geo, M[m], 0, 0, 0, f);
      for (const geo of G.shine) put(geo, M.shine, 0, 0, 0, f);
      for (const e of eyes) {
        const q = e.hang(kit), h = 0.02;
        const nx = (flank(e.x - h, e.y) - flank(e.x + h, e.y)) / (2 * h), ny = (flank(e.x, e.y - h) - flank(e.x, e.y + h)) / (2 * h);
        q.position.set(e.x, e.y, flank(e.x, e.y) - 0.003);
        q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx * 0.6, ny * 0.6, 1).normalize());
        f.add(q);
      }
    }
    // The bore: black, and closed off deep inside.
    const bore = new THREE.CylinderGeometry(LR - LT + 0.002, LR - LT + 0.002, 0.09, 40, 1, true);
    bore.rotateZ(Math.PI / 2);
    put(bore, M.hole, LIP - 0.043, 0, 0, slime);
    const end = new THREE.CircleGeometry(LR - LT + 0.002, 40);
    end.rotateY(Math.PI / 2);
    put(end, M.hole, LIP - 0.085, 0, 0, slime);
    // Shine: on the lip, and on either shoulder at the back, where the shooter looks at it.
    for (const side of [-1, 1]) {
      const onLip = (a) => [LIP + LT * 0.62, Math.cos(a) * (LR + LT * 0.62), side * Math.sin(a) * (LR + LT * 0.62)];
      const [h, w, q] = ring(-0.2), onBack = (a) => [-0.2, Math.pow(Math.cos(a), 2 / q) * h, side * Math.pow(Math.sin(a), 2 / q) * w];
      for (const [on, a, b, r] of [[onLip, 0.45, 0.95, 0.0042], [onLip, 1.13, 1.15, 0.0042], [onBack, 0.24, 0.62, 0.0045], [onBack, 0.86, 0.88, 0.0045]]) {
        const pts = [];
        for (let i = 0; i <= 8; i++) pts.push(on(lerp(a, b, i / 8)));
        put(cord(THREE, pts, r, 24), M.shine, 0, 0, 0, slime);
      }
    }
    // A few heavy drips off the lower edge, clear of the mouth.
    const drips = [];
    for (const side of [-1, 1]) for (const [u, len, r] of [[-0.15, 0.046, 0.0125], [-0.112, 0.029, 0.0105], [0.1, 0.031, 0.0105], [0.141, 0.056, 0.0135]]) {
      const d = group(u, -0.098, side * (flank(-u, -0.098) - r * 0.5), slime);
      inked(G.drip, M.skin, 0, 0, 0, d, M.thin);
      drips.push({ d, len, r: r / 0.29, s: spring(12 + len * 40, 0.12), k: Math.random() * 9 });
    }

    // ---- the black: grip, rail, guard and trigger ----
    slab([[-0.02, 0.03], [0.335, 0.03], ['q', 0.35, 0.03, 0.346, 0.014], ['q', 0.34, -0.014, 0.318, -0.016], [-0.02, -0.016]], 0.05, 0.012, 0, 0, 0);
    slab([[-0.036, 0.03], [0.026, 0.03], ['q', 0.022, -0.03, 0.017, -0.06], ['q', 0.013, -0.088, 0.006, -0.112], ['q', 0.002, -0.124, -0.012, -0.124], [-0.05, -0.124], ['q', -0.066, -0.123, -0.062, -0.108], ['q', -0.05, -0.05, -0.05, -0.01], ['q', -0.05, 0.03, -0.036, 0.03]], 0.05, 0.012, 0, 0, 0);
    // Three grooves for the fingers, on either side.
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) { const y = -0.05 - i * 0.021, x = -0.021 - i * 0.0035; put(cord(THREE, [[x - 0.016, y - 0.003, side * 0.025], [x, y - 0.001, side * 0.025], [x + 0.016, y + 0.003, side * 0.025]], 0.0024, 12), M.ink); }
    inked(cord(THREE, [[0.016, -0.014, 0], [0.024, -0.05, 0], [0.05, -0.058, 0], [0.078, -0.05, 0], [0.092, -0.014, 0]], 0.0062, 40), M.coal, 0, 0, 0, fixed, M.thin);
    const trig = group(0.046, -0.012, 0);
    inked(cord(THREE, [[0, 0, 0], [0.004, -0.013, 0], [-0.002, -0.027, 0]], [0.0062, 0.005], 18), M.skin, 0, 0, 0, trig, M.thin);

    // ---- sights: two black posts behind, a white bead in front ----
    const top = FY + BH, sy = top + 0.026;
    slab([[0.02, 0], [0.32, 0], ['q', 0.312, 0.012, 0.296, 0.012], [0.044, 0.012], ['q', 0.028, 0.012, 0.02, 0]], 0.024, 0.0045, 0, top - 0.004, 0);
    for (const s of [-1, 1]) slab([[0.03, 0], [0.062, 0], ['q', 0.058, 0.028, 0.048, 0.028], ['q', 0.034, 0.028, 0.03, 0]], 0.0065, 0.0025, 0, top + 0.002, s * 0.0095);
    slab([[0.27, 0], [0.3, 0], ['q', 0.292, 0.022, 0.286, 0.022], ['q', 0.276, 0.022, 0.27, 0]], 0.005, 0.002, 0, top + 0.002, 0);
    put(new THREE.SphereGeometry(0.0056, 20, 14), M.white, 0.285, sy, 0);

    // ---- behind: a black cap, and in it a green dot for every shot left ----
    const cap = new THREE.LatheGeometry([[0.0001, 0.013], [0.03, 0.0125], [0.046, 0.0105], [0.0525, 0.006], [0.0555, 0], [0.0555, -0.016]].map((p) => new THREE.Vector2(p[0], p[1])).reverse(), 48);
    cap.rotateZ(Math.PI / 2);
    const rear = group(TAIL + 0.006, 0, 0, slime);
    put(cap, M.black, 0, 0, 0, rear);
    const band = new THREE.TorusGeometry(0.0562, 0.0052, 14, 64);
    band.rotateY(Math.PI / 2);
    put(band, M.ink, 0.0015, 0, 0, rear);
    const shots = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, q = put(new THREE.SphereGeometry(1, 20, 14), M.slime, -0.0125, Math.cos(a) * 0.031, Math.sin(a) * 0.031, rear);
      shots.push({ q, k: 1 });
    }

    const wob = spring(17, 0.16), kick = spring(24, 0.35), mind = mood();
    let who, lastShot = null, lastDraw = null, t = Math.random() * 9;
    g.userData.muzzle = FX + LIP + LT;
    g.userData.height = FY;
    g.userData.sight = sy;
    g.userData.tick = (dt, st) => {
      if (st.who !== who) { who = st.who; lastShot = null; lastDraw = st.again ? 9 : null; }
      t += dt;
      const since = st.shotAt === undefined ? 9 : (st.time || 0) - st.shotAt, fired = lastShot !== null && st.shotAt > lastShot;
      if (fired) { wob.v += 3.4; kick.v += 11; mind.wide = 1; mind.blink = 0; for (const d of drips) d.s.v += rnd(3, 6); }
      if (st.shotAt !== undefined && (lastShot === null || st.shotAt > lastShot)) lastShot = st.shotAt;
      const draw = st.draw === undefined ? 9 : st.draw;
      if (lastDraw !== null && draw < lastDraw) wob.v += 2.4;
      lastDraw = draw;
      stepSpring(wob, dt); stepSpring(kick, dt);
      const ammo = st.ammo === undefined ? 1 : clamp(st.ammo, 0, 1), move = st.move || 0;
      // Clenched for the shot, it bulges out behind the glob and shivers itself still.
      const squeeze = since < 0.09 ? Math.sin((since / 0.09) * Math.PI) : 0, breath = Math.sin(t * 1.9) * 0.006, w = clamp(wob.x, -0.2, 0.2);
      slime.scale.set(1 + w * 0.3 - squeeze * 0.05, 1 - w * 0.36 + breath - squeeze * 0.08, 1 - w * 0.26 + breath + squeeze * 0.09);
      slime.position.x = FX - clamp(kick.x, -0.5, 1) * 0.014;
      // Asleep until it is drawn; drowsier the emptier it gets. At rest it is the drawing.
      const asleep = 1.45 * (1 - ease((draw - 0.22) / 0.2));
      mind.step(dt, eyes, Math.max(asleep, Math.max(0, 0.5 - ammo) * 0.9), since < 0.5 ? [-0.02, -0.25] : null);
      trig.rotation.z = since < 0.12 ? -0.35 * (1 - since / 0.12) : 0;
      const left = Math.round(ammo * 6);
      shots.forEach((s, i) => { s.k += ((i < left ? 1 : 0.001) - s.k) * Math.min(1, dt * 12); s.q.scale.set(0.0045 * s.k, 0.0092 * s.k, 0.0092 * s.k); });
      for (const d of drips) {
        stepSpring(d.s, dt);
        const long = d.len * (1 + clamp(d.s.x, -0.3, 0.5) * 0.7 + 0.05 * Math.sin(t * 1.3 + d.k) + 0.05 * move * Math.sin(t * 9 + d.k));
        d.d.scale.set(d.r, long, d.r);
        d.d.rotation.z = -clamp(kick.x, -0.5, 0.5) * 0.5 + 0.03 * move * Math.sin(t * 8 + d.k);
      }
    };
    g.userData.tick(0, {});
    if (RH.models.compact) RH.models.compact(kit, fixed);
    return g;
  }

  // ---------- the glob in flight (faces +z) ----------
  function projectile(kit) {
    const { THREE } = kit, M = mats(kit), g = new THREE.Group();
    const geo = new THREE.SphereGeometry(1, 30, 22), p = geo.attributes.position;
    // A fat head and a tail drawn out behind it.
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), b = Math.max(0, -z);
      const thin = 1 - 0.72 * Math.pow(b, 1.3), knob = 1 + 0.08 * Math.sin(x * 7 + z * 3) * Math.cos(y * 6);
      p.setXYZ(i, x * 0.075 * thin * knob, y * 0.075 * thin * knob, z * (z > 0 ? 0.078 : 0.25));
    }
    geo.computeVertexNormals();
    const blob = new THREE.Mesh(plain(THREE, geo), M.slime);
    blob.add(new THREE.Mesh(geo, M.wide));
    g.add(blob);
    // The same two eyes, wide open, delighted.
    const eyes = EYES.map((d, i) => { const e = eye(THREE, d, 0.04), h = e.hang(kit); h.scale.setScalar(i ? 0.6 : 0.55); h.position.set(i ? 0.036 : -0.034, 0.028, 0.055); h.rotation.set(-0.35, i ? 0.4 : -0.4, 0); e.set(-0.75, 0, 0.1); g.add(h); return h; });
    const bits = [];
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(plain(THREE, new THREE.SphereGeometry(0.016 + (i % 2) * 0.008, 12, 9)), M.slime); g.add(m); bits.push(m); }
    g.userData.glob = (age, grown) => {
      const w = Math.sin(age * 34) * 0.16;
      blob.scale.set(1 + w, 1 - w, 1 + Math.sin(age * 21) * 0.08);
      eyes.forEach((h, i) => { h.position.y = 0.028 + Math.sin(age * 34 + i) * 0.006; });
      bits.forEach((m, i) => { const a = age * 9 + i * 1.7; m.position.set(Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.16 - i * 0.075 - Math.sin(age * 12 + i) * 0.02); });
      g.scale.setScalar(grown);
    };
    return g;
  }

  // ---------- drops and splashes ----------
  const HUE = [GREEN, GREEN, BRIGHT, 0x00c42a];
  const hue = () => HUE[Math.floor(Math.random() * HUE.length)];
  // n drops from a point, thrown about at speed v and along (dx, dy, dz) at speed k. Metres.
  // at: the height of what lies under it, where the drops stick.
  function spray(fx, x, y, z, n, v, dx, dy, dz, k, big, at) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, u = rnd(-0.4, 1), s = v * rnd(0.3, 1), f = (k || 0) * rnd(0.4, 1.1), h = Math.sqrt(Math.max(0, 1 - u * u));
      fx.smoke.add(x, y, z, Math.cos(a) * h * s + (dx || 0) * f, u * s + (dy || 0) * f, Math.sin(a) * h * s + (dz || 0) * f, { color: hue(), size: rnd(0.035, 0.085) * (big || 1), end: 0.025, life: rnd(0.5, 1), alpha: 1, gravity: 9, drag: 0.4, floor: at === undefined ? true : at, stick: true });
    }
  }
  // ---------- what the slime lies on ----------
  // The ground about a spot, felt out with rays: in every direction how far off the nearest wall is, where the ground
  // ends, how deep it goes there and how it rises and falls on the way. "Ground" is whatever it sticks to: a floor, a
  // roof or a wall. bend() then lays a shape over it: against a wall it is pressed flat and creeps up, over an edge it
  // folds and hangs down the side. All in metres.
  const NEAR = 4; // rings of feelers
  function basis(n) {
    // Two directions along the ground (u, v) for its normal n; on a wall v points down.
    let v;
    if (Math.abs(n[1]) > 0.75) { const l = Math.hypot(n[1], n[2]) || 1; v = [0, -n[2] / l, n[1] / l]; }
    else { const l = Math.sqrt(1 - n[1] * n[1]) || 1; v = [(n[0] * n[1]) / l, (n[1] * n[1] - 1) / l, (n[2] * n[1]) / l]; }
    return { n, v, u: [n[1] * v[2] - n[2] * v[1], n[2] * v[0] - n[0] * v[2], n[0] * v[1] - n[1] * v[0]] };
  }
  function feel(F, ray, o, B, R, lift, deep, dirs) {
    if (!F || F.dirs !== dirs) F = { dirs, wall: new Float32Array(dirs), edge: new Float32Array(dirs), drop: new Float32Array(dirs), g: new Float32Array(dirs * (NEAR + 1)) };
    const { n, u, v } = B, dn = [-n[0], -n[1], -n[2]], d = [0, 0, 0], q = [0, 0, 0];
    F.R = R;
    const depth = (r) => {
      for (let i = 0; i < 3; i++) q[i] = o[i] + n[i] * lift + d[i] * r;
      const h = ray(q, dn, lift + deep);
      return h === null ? -deep : lift - h;
    };
    for (let j = 0; j < dirs; j++) {
      const a = (j / dirs) * TAU, c = Math.cos(a), s = Math.sin(a), G = j * (NEAR + 1);
      for (let i = 0; i < 3; i++) { d[i] = u[i] * c + v[i] * s; q[i] = o[i] + n[i] * lift; }
      const w = ray(q, d, R), far = w === null ? R : Math.max(0.03, w);
      // (As one over the distance: that runs straight along a straight wall.)
      F.wall[j] = w === null ? 0 : 1 / far;
      F.edge[j] = 0; F.drop[j] = deep; F.g[G] = 0;
      let last = 0, was = 0;
      for (let k = 1; k <= NEAR; k++) {
        const r = Math.min((R * k) / NEAR, far - 0.01), g = F.edge[j] || r <= was ? last : depth(r);
        if (!F.edge[j] && last - g > 0.09 + (r - was) * 0.7) {
          let lo = was, hi = r, low = g;
          for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2, t = depth(m); if (last - t > 0.09 + (m - was) * 0.7) { hi = m; low = t; } else lo = m; }
          F.edge[j] = 1 / Math.max(0.02, lo); F.drop[j] = last - low;
        } else if (!F.edge[j]) last = g;
        was = Math.max(was, r);
        F.g[G + k] = last;
      }
    }
    return F;
  }
  // Where a point r out in direction a and h above the ground ends up: [r, h]. foot, H: how far out and how high the
  // whole shape goes; creep: how far it climbs a wall; pull: whether a wall just out of reach draws it over.
  function bend(F, a, r, h, foot, H, creep, pull, out) {
    const t = ((a / TAU) % 1 + 1) % 1 * F.dirs, j = Math.floor(t) % F.dirs, i = (j + 1) % F.dirs, k = t - Math.floor(t);
    const wall = lerp(F.wall[j], F.wall[i], k), lim = wall > 1e-3 ? Math.max(0.01, 1 / wall - 0.008) : 1e9;
    if (pull && lim > foot && lim < foot * 1.5) { const low = 1 - clamp(h / H, 0, 1), near = ease((1.5 - lim / foot) / 0.3); r *= 1 + (lim / foot - 1) * near * low; h += H * 0.3 * near * low * ease((r / lim - 0.75) * 4); }
    if (r > lim) { h += (r - lim) * creep; r = lim; }
    // (Where only one of the two directions meets an edge, its corner lies in between.)
    const e0 = F.edge[j], e1 = F.edge[i], edge = e0 && e1 ? lerp(e0, e1, k) : (e0 || e1) && (e0 ? 1 - k : k) > 0.5 ? e0 || e1 : 0, lip = edge > 1e-3 ? 1 / edge : 1e9;
    const x = (Math.min(r, lip, F.R) / F.R) * NEAR, m = Math.min(NEAR - 1, Math.floor(x)), y = x - m, S = NEAR + 1;
    const g = lerp(lerp(F.g[j * S + m], F.g[j * S + m + 1], y), lerp(F.g[i * S + m], F.g[i * S + m + 1], y), k);
    if (r > lip) {
      const over = r - lip, turn = ease(over / (foot * 0.3 + 0.01)) * Math.PI / 2, drop = e0 && e1 ? lerp(F.drop[j], F.drop[i], k) : e0 ? F.drop[j] : F.drop[i], thick = Math.min(h, 0.16);
      const hang = Math.min(over * Math.sin(turn), drop);
      // What reaches the ground below spreads out on it.
      out[0] = lip + 0.012 * (turn / 1.571) + thick * Math.sin(turn) * 0.8 + over * Math.cos(turn) + Math.max(0, over - drop) * 0.7;
      out[1] = g - hang + h * Math.cos(turn) + (h - thick) * Math.sin(turn) * 0.6 + 0.004;
      // Something with a body to it keeps that up and leans out over the edge; its foot is what hangs down.
      if (F.body) { const up = ease(h / (H * 0.55)); out[0] = lerp(out[0], r, up); out[1] = lerp(out[1], h + g, up); }
    } else { out[0] = r; out[1] = h + g; }
    return out;
  }

  function shotFx(fx, m, dir, p, dim) {
    fx.light(m.x, m.y, m.z, 0x3cff5a, 26, 0.16);
    fx.sprite(m.x, m.y, m.z, 0x58ff70, 0.24, 0.6, 0.1, 0.8, false, p);
    spray(fx, m.x, m.y, m.z, Math.round(4 + 10 * dim), 0.9, dir.x, dir.y, dir.z, 5, 0.6);
  }

  // ---------- the goo a victim turns into ----------
  const ROWS = 56, COLS = 48;
  // The person the goo stands up as, from the soles to the crown: [share of the way up the mesh, height, half width
  // across, half depth], metres.
  const MAN = [[0, 0, 0.17, 0.15], [0.08, 0.06, 0.15, 0.13], [0.22, 0.42, 0.15, 0.115], [0.38, 0.82, 0.175, 0.13], [0.5, 1.02, 0.14, 0.11], [0.63, 1.26, 0.2, 0.13], [0.71, 1.4, 0.235, 0.115], [0.75, 1.46, 0.15, 0.09], [0.78, 1.5, 0.07, 0.07], [0.82, 1.54, 0.095, 0.095], [0.87, 1.61, 0.13, 0.13], [0.92, 1.7, 0.13, 0.13], [0.96, 1.775, 0.09, 0.09], [0.985, 1.808, 0.05, 0.05], [1, 1.818, 0, 0]];
  const man = (t, out) => {
    let i = 1;
    while (i < MAN.length - 1 && MAN[i][0] < t) i++;
    const a = MAN[i - 1], b = MAN[i], p = MAN[i - 2] || a, n = MAN[i + 1] || b, d = b[0] - a[0], k = clamp((t - a[0]) / d, 0, 1);
    // A smooth curve through the rows.
    const k2 = k * k, k3 = k2 * k, h = (c) => {
      const m0 = ((b[c] - p[c]) / (b[0] - p[0])) * d, m1 = ((n[c] - a[c]) / (n[0] - a[0])) * d;
      return (2 * k3 - 3 * k2 + 1) * a[c] + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * b[c] + (k3 - k2) * m1;
    };
    out[0] = lerp(a[1], b[1], k); out[1] = Math.max(0, h(2)); out[2] = Math.max(0, h(3));
    return out;
  };
  const FLAT = basis([0, 1, 0]);
  const FALL = 0.5;  // the last seconds, in which the goo runs down off the person it has made

  class GooView {
    constructor(THREE, scene, kit, fx) {
      this.THREE = THREE; this.scene = scene; this.kit = kit; this.fx = fx;
      this.figs = [];
      this.lumps = new Map(); // by the lump's number
      this.spare = [];
      this.made = 0;
      this.v = new THREE.Vector3(); this.w = new THREE.Vector3();
      this.o = [0, 0, 0]; this.q = [0, 0, 0]; this.b = [0, 0];
      this.stains = [[], []]; this.nextStain = [0, 0];
      this.ray = (o, d, len) => this.cast(o, d, len);
      // The person's outline and the dome's, row by row.
      this.rows = [];
      for (let i = 0; i <= ROWS; i++) {
        const t = i / ROWS, a = (t * Math.PI) / 2, m = man(t, [0, 0, 0]);
        this.rows.push({ t, my: m[0], mw: m[1], md: m[2], r: Math.pow(Math.max(0, Math.cos(a)), 0.72), h: Math.sin(a), skirt: Math.pow(1 - t, 7) });
      }
      this.rows[ROWS].r = 0;
    }

    figure(id) {
      if (this.figs[id]) return this.figs[id];
      const { THREE } = this, M = mats(this.kit), G = shapes(THREE), root = new THREE.Group();
      root.visible = false;
      const geo = new THREE.BufferGeometry(), idx = [];
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ROWS + 1) * COLS * 3), 3));
      for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { const a = i * COLS + j, b = i * COLS + ((j + 1) % COLS); idx.push(a, b, a + COLS, b, b + COLS, a + COLS); }
      geo.setIndex(idx);
      plain(THREE, geo, (p, i) => 0.78 + 0.26 * (Math.floor(i / COLS) / ROWS));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 1.6);
      const skin = new THREE.Mesh(geo, M.goo);
      const line = new THREE.Mesh(geo, M.wide);
      root.add(line, skin);
      // Arms, only there while it is a person.
      const armGeo = plain(THREE, new THREE.CapsuleGeometry(0.052, 0.5, 6, 14)); armGeo.translate(0, -0.28, 0);
      const arms = [-1, 1].map((s) => { const a = new THREE.Mesh(armGeo, M.goo); a.add(new THREE.Mesh(armGeo, M.wide)); root.add(a); return { a, s }; });
      const eyes = EYES.map((d, i) => eye(THREE, d, i ? 0.05 : 0.042)), sockets = eyes.map((e) => { const h = e.hang(this.kit); root.add(h); return h; });
      const mouth = new THREE.Group();
      for (const [m, g] of G.flat) mouth.add(new THREE.Mesh(g, M[m]));
      root.add(mouth);
      // The dark where it touches the floor.
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.kit.texture(RH.art.puff(false)), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
      shade.rotation.x = -Math.PI / 2; shade.position.y = 0.012;
      root.add(shade);
      const f = { root, geo, skin, arms, eyes, sockets, mouth, shade, mind: mood(), on: false, dead: 0, t: 0, size: 1, jig: spring(15, 0.12), lx: spring(9, 0.35), lz: spring(9, 0.35), yaw: 0, hurt: 0, trail: 0, run: 0, back: false, risen: false, y: 0, vy: 0, air: 0, feelT: 0, at: [1e9, 0, 0] };
      return (this.figs[id] = f);
    }

    // Whether the fighter's own body is hidden this frame: until the goo starts to run off it again.
    hides(id) { const f = this.figs[id]; return !!(f && f.on && !f.back); }
    show(id, yes) { const f = this.figs[id]; if (f) f.root.visible = f.on && yes; }
    clear() {
      for (const l of this.stains) for (const q of l) RH.shelve(this.scene, q.m, false);
      for (const f of this.figs) if (f) this.end(f);
      for (const l of this.lumps.values()) this.drop(l);
      this.lumps.clear();
    }
    end(f) { f.on = false; f.dead = 0; f.back = false; RH.shelve(this.scene, f.root, false); }
    warm() { for (let i = 0; i < 4; i++) this.figure(i); while (this.spare.length < 6) this.spare.push(this.lump()); this.stain(0); this.stain(1); this.nextStain = [0, 0]; }
    shelved() {
      const out = this.spare.map((l) => l.root).concat(this.spare.map((l) => l.arm));
      for (const l of this.lumps.values()) out.push(l.root, l.arm);
      for (const f of this.figs) if (f) out.push(f.root);
      for (const l of this.stains) for (const q of l) out.push(q.m);
      return out;
    }

    // ---- the surfaces ----
    // A ray in the metres things are drawn in (the right way up, also for what hangs head down): how far, or null.
    // What it hit is in this.hit, its normal in this.hn.
    cast(o, d, len) {
      const g = this.game, M = RH.M, C = this.inv ? this.turner.C : 0, k = this.inv ? -1 : 1;
      if (!g || !g.raycast3) return null;
      const z = (y) => (this.inv ? C - y / M : y / M);
      const h = g.raycast3(o[0] / M, (o[2] / M) * k, z(o[1]), (o[0] + d[0] * len) / M, ((o[2] + d[2] * len) / M) * k, z(o[1] + d[1] * len), null, this.near);
      this.hit = h;
      if (!h) return null;
      const n = this.hn || (this.hn = [0, 1, 0]);
      if (h.nx || h.ny) { n[0] = h.nx; n[1] = 0; n[2] = h.ny * k; }
      else if (h.roof) { const r = h.roof, s = (r.h1 - r.h0) / (r.y1 - r.y0), l = Math.hypot(1, s), up = h.under ? -1 : 1; n[0] = 0; n[1] = up / l; n[2] = (-s * up) / l; }
      else { n[0] = 0; n[1] = d[1] > 0 ? -1 : 1; n[2] = 0; }
      return h.t * len;
    }
    // Feels out the ground about a spot, looking only at what is near it.
    feel(F, o, B, R, lift, deep, dirs) {
      const M = RH.M, r = R / M, x = o[0] / M, y = (o[2] / M) * (this.inv ? -1 : 1);
      this.near = this.game.gooNear ? this.game.gooNear(x - r, y - r, x + r, y + r) : null;
      F = feel(F, this.ray, o, B, R, lift, deep, dirs);
      this.near = null;
      return F;
    }
    // Drops, which stay where they come down.
    drops(fx, x, y, z, n, v, dx, dy, dz, k, big) {
      const h = this.cast([x, y + 0.03, z], [0, -1, 0], 6);
      spray(fx, x, y, z, n, v, dx, dy, dz, k, big, h === null ? y - 9 : y + 0.03 - h);
    }

    // A mark that lies on what it is on: folded over edges and into corners. kind 0: a splash, with smaller ones round
    // about it; 1: the soft wet trail.
    stain(kind) {
      const { THREE } = this, L = this.stains[kind], MOST = kind ? 56 : 30, at = this.nextStain[kind];
      this.nextStain[kind] = (at + 1) % MOST;
      if (L[at]) return L[at];
      const N = kind ? 1 : 5, A = 20, K = 6, geo = new THREE.BufferGeometry(), idx = [], count = N * (K + 1) * A;
      const uv = new Float32Array(count * 2), col = new Float32Array(count * 3), big = new THREE.Color(0x15b834), small = new THREE.Color(0x22d445);
      for (let n = 0; n < N; n++) for (let k = 0; k <= K; k++) for (let a = 0; a < A; a++) {
        const i = (n * (K + 1) + k) * A + a, b = n ? small : big;
        col[i * 3] = b.r; col[i * 3 + 1] = b.g; col[i * 3 + 2] = b.b;
        if (k < K) { const j = (n * (K + 1) + k) * A + ((a + 1) % A); idx.push(i, j, i + A, j, j + A, i + A); }
      }
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(idx);
      const maps = this.stainMaps || (this.stainMaps = [true, false].map((hard) => this.kit.texture(RH.art.puff(hard)))), map = maps[kind];
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.visible = false; m.frustumCulled = false;
      return (L[at] = { m, N, A, K, t: 0, alpha: 1, look: 0, o: [0, 0, 0], n: [0, 1, 0], deck: null });
    }
    // On the surface at (x, y, z) that faces (nx, ny, nz).
    splat(x, y, z, nx, ny, nz, size, kind) {
      const dn = [-nx, -ny, -nz], lift = 0.12, h = this.cast([x + nx * lift, y + ny * lift, z + nz * lift], dn, 0.7);
      if (h === null) return;
      const n = this.hn.slice(), o = [x + nx * (lift - h), y + ny * (lift - h), z + nz * (lift - h)], B = basis(n), q = this.stain(kind ? 1 : 0), M = RH.M;
      const R = size * 0.5, F = (this.field = this.feel(this.field, o, B, R * 1.5, 0.1, Math.max(0.2, R), 20));
      const p = q.m.geometry.attributes.position.array, uv = q.m.geometry.attributes.uv.array, b = this.b, spin = Math.random() * TAU;
      for (let c = 0, i = 0; c < q.N; c++) {
        // The small ones keep to their side of any edge or corner.
        const da = Math.random() * TAU, dj = Math.round((da / TAU) * F.dirs) % F.dirs, r = c ? size * rnd(0.07, 0.16) : R, room = 1 / Math.max(F.wall[dj], F.edge[dj], 1e-3) - r;
        const away = c ? Math.min(size * rnd(0.45, 0.72), room) : 0, cx = Math.cos(da) * away, cy = Math.sin(da) * away, k = away < 0 ? 0 : r;
        for (let j = 0; j <= q.K; j++) for (let a = 0; a < q.A; a++, i++) {
          const w = (a / q.A) * TAU;
          let s = (k * j) / q.K;
          if (!c) {
            // A ring of its points right on the edge or in the corner, so that the fold is sharp.
            const f = Math.round((w / TAU) * F.dirs) % F.dirs, e = 1 / Math.max(F.wall[f], F.edge[f], 1e-3);
            if (e < R && j && j < q.K && j === clamp(Math.round((e / R) * q.K), 1, q.K - 1)) s = F.edge[f] >= F.wall[f] ? e : e - 0.008;
          }
          const lx = cx + Math.cos(w) * s, ly = cy + Math.sin(w) * s, ro = Math.hypot(lx, ly);
          bend(F, Math.atan2(ly, lx), ro, 0.016 + c * 0.0006, 0.03, 1, 1, false, b);
          const e = ro > 1e-5 ? b[0] / ro : 1, ux = lx * e, uy = ly * e;
          for (let g = 0; g < 3; g++) p[i * 3 + g] = o[g] + B.u[g] * ux + B.v[g] * uy + n[g] * b[1];
          uv[i * 2] = 0.5 + (k ? (s / k) * 0.5 : 0) * Math.cos(w + spin); uv[i * 2 + 1] = 0.5 + (k ? (s / k) * 0.5 : 0) * Math.sin(w + spin);
        }
      }
      q.m.geometry.attributes.position.needsUpdate = q.m.geometry.attributes.uv.needsUpdate = true;
      const T = this.game.arena.turntable, on = T && !this.inv && Math.abs(o[1]) < 2.4 && RH.hypot(o[0], o[2]) < T.radius * M && RH.onDeck(T, o[0] / M, o[2] / M, this.game.turntable.angle, 0);
      q.t = 0; q.look = rnd(0.2, 0.5); q.alpha = kind ? 0.4 : 0.85; q.o = o; q.n = n; q.inv = this.inv; q.deck = on ? this.game.turntable.angle : null;
      q.m.material.opacity = q.alpha; q.m.rotation.y = 0;
      RH.shelve(this.turner ? this.hang(this.inv) : this.scene, q.m, true);
    }
    // They dry up, ride round on the turntable, and go with what they were on.
    fade(game, dt) {
      const at = this.inv;
      for (const L of this.stains) for (const q of L) {
        if (!q.m.visible) continue;
        q.t += dt; q.look -= dt;
        if (q.deck !== null) {
          // (The table's angle starts over every half turn.)
          const a = game.turntable.angle, d = a - q.deck;
          q.m.rotation.y -= d - Math.PI * Math.round(d / Math.PI); q.deck = a;
        }
        else if (q.look <= 0) {
          q.look = 0.4; this.inv = q.inv;
          if (q.t < 15.6 && this.cast([q.o[0] + q.n[0] * 0.05, q.o[1] + q.n[1] * 0.05, q.o[2] + q.n[2] * 0.05], [-q.n[0], -q.n[1], -q.n[2]], 0.12) === null) q.t = 15.6;
        }
        if (q.t >= 16) RH.shelve(this.scene, q.m, false); else q.m.material.opacity = q.alpha * Math.min(1, (16 - q.t) / 4);
      }
      this.inv = at;
    }

    // turner: how the view puts a body head down (Plumb), or null; stands: what each figure hangs in there.
    update(game, fighters, dt, turner, stands) {
      if (this.game !== game) { this.clear(); this.game = game; }
      this.turner = turner; this.inv = 0;
      this.fade(game, dt);
      for (const e of game.events) this.event(e, game);
      for (let id = 0; id < fighters.length; id++) {
        const p = game.players[id];
        let f = this.figs[id];
        if (!p) { if (f && f.on) this.end(f); continue; }
        if (p.alive && p.goo > 0) {
          f = this.figure(id);
          if (!f.on || f.dead) {
            f.on = true; f.dead = 0; f.size = 1; f.risen = false; f.yaw = p.aim; f.run = 0; f.hurt = 0;
            f.jig.x = f.lx.x = f.lz.x = f.lx.v = f.lz.v = 0; f.jig.v = 2; f.y = NaN; f.air = 0; f.at[0] = 1e9;
            RH.shelve(this.scene, f.root, true);
          }
          f.p = p;
          if (turner && f.root.parent !== stands[id]) stands[id].add(f.root);
          this.turn(p.inv);
          this.pose(f, turner ? turner.body(p) : p, game, dt);
          this.turn(0);
        } else if (f && f.on) {
          if (!p.alive && f.dead) { this.inv = f.inv; this.dying(f, dt); this.inv = 0; }
          else this.end(f);
        }
      }
      // The lumps.
      this.stamp = (this.stamp || 0) + 1;
      for (const q of game.goos || []) this.lie(q, game, dt);
      for (const [k, l] of this.lumps) if (l.stamp !== this.stamp) {
        // Dried up, or home: it sinks into itself in a moment.
        l.gone += dt * 4;
        if (l.gone >= 1) { this.drop(l); this.lumps.delete(k); } else { l.root.scale.setScalar(1 - l.gone); l.arm.visible = false; }
      }
    }

    event(e, game) {
      if (!/^goo|^groen/.test(e.type)) return;
      const f = this.figs[e.id], who = game.players[e.id];
      // Head down it is worked out the right way up, and the effects turn it over.
      const over = game.plumb && e.type !== 'groensplat' && (e.type === 'gooland' || e.type === 'gooburn' || e.type === 'gooslap' || !who ? e.up : who.inv) ? 1 : 0;
      if (over) { this.turn(1); e = Object.assign({}, e, { y: -e.y, z: game.plumb.ceil - e.z, dy: -(e.dy || 0), ny: -(e.ny || 0), up: 0 }); }
      this.splash(e, f, this.fx);
      if (over) this.turn(0);
    }
    // The effects as they are for a body head down, or as ever.
    turn(on) {
      this.inv = on && this.turner ? 1 : 0;
      if (!this.fx0) this.fx0 = this.fx;
      this.fx = on && this.turner ? this.fxT || (this.fxT = RH.fxTurned(this.fx0, this.turner.C * RH.M)) : this.fx0;
    }

    splash(e, f, fx) {
      const M = RH.M, x = (e.x || 0) * M, y = (e.z || 0) * M, z = (e.y || 0) * M;
      if (e.type === 'goo') {
        for (let i = 0; i < 5; i++) this.drops(fx, x, y + 0.25 + i * 0.3, z, 9, 2.2, e.dx, 0.2, e.dy, 1.6);
        fx.light(x, y + 0.9, z, 0x40ff60, 34, 0.3);
        fx.wave(x, y + 0.9, z, 1.3, 0.24, null, 0x5cff70);
      } else if (e.type === 'goosplat') {
        this.drops(fx, x, y, z, 10 + 6 * (e.n || 0), 2.4, e.dx, 0.5, e.dy, 2.2, 1.1);
        if (f) { f.jig.v += 5; f.hurt = 1; f.lx.v += rnd(-1, 1); }
      } else if (e.type === 'gooland') {
        this.drops(fx, x, y + 0.05, z, 7, 1.6, 0, 0.6, 0, 1, 0.8);
        this.splat(x, y, z, 0, 1, 0, (e.r || 12) * M * 1.9);
      } else if (e.type === 'gooslap') {
        this.drops(fx, x, y, z, 6, 1.2, e.nx, 0.2, e.ny, 1.2, 0.8);
        if (!e.veh) this.splat(x, y, z, e.nx, 0, e.ny, 0.4);
      } else if (e.type === 'goojoin') {
        // One swallowed: it gulps.
        this.drops(fx, x, y + 0.2, z, 8, 1.5, 0, 1, 0, 1.4, 0.8);
        if (f) { f.jig.v += 3.6; f.size += 0.04; }
      } else if (e.type === 'goorise') {
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; this.drops(fx, x + Math.cos(a) * 0.35, y + 0.05, z + Math.sin(a) * 0.35, 1, 0.3, -Math.cos(a), 1.7, -Math.sin(a), 2, 0.9); }
        fx.light(x, y + 0.5, z, 0x40ff60, 22, 0.8);
      } else if (e.type === 'gooend') {
        this.drops(fx, x, y + 0.06, z, 22, 2.2, 0, 0.3, 0, 1);
        this.splat(x, y, z, 0, 1, 0, 0.85);
        fx.wave(x, y + 0.1, z, 1.1, 0.25, null, 0x5cff70);
      } else if (e.type === 'goodie') {
        this.drops(fx, x, y + 0.2, z, 46, 4.2, 0, 1, 0, 1.6, 1.4);
        this.splat(x, y, z, 0, 1, 0, 1.5);
        if (f && f.on) f.dead = 0.001;
      } else if (e.type === 'gooburn') {
        this.drops(fx, x, y + 0.05, z, e.wet ? 14 : 4, e.wet ? 2 : 0.9, 0, 1, 0, 0.8, 0.8);
        for (let i = 0; i < 4; i++) fx.smoke.add(x + rnd(-0.15, 0.15), y + 0.1, z + rnd(-0.15, 0.15), rnd(-0.1, 0.1), rnd(0.4, 0.9), rnd(-0.1, 0.1), { color: 0x9adf7a, size: 0.08, end: 0.34, life: rnd(0.5, 0.9), alpha: 0.35, drag: 1.5, soft: true });
      } else if (e.type === 'groensplat') {
        this.drops(fx, x, y, z, e.body ? 20 : 26, 3, -(e.dx || 0), 0.4, -(e.dy || 0), 1.4);
        fx.light(x, y, z, 0x40ff60, 16, 0.14);
        if (!e.body) this.splat(x, y, z, e.up || e.under ? 0 : e.nx, e.up ? 1 : e.under ? -1 : 0, e.up || e.under ? 0 : e.ny, 0.6);
      }
    }

    // Where the skin is at row value i (0 the floor, ROWS the top) and angle a, in the figure's own space.
    // F holds the shape of this frame.
    skinAt(F, i, a, out) {
      const lo = Math.min(ROWS - 1, Math.floor(i)), k = i - lo, A = this.rows[lo], B = this.rows[lo + 1];
      const t = lerp(A.t, B.t, k), s = Math.sin(a), c = Math.cos(a);
      return this.shape(F, t, lerp(A.my, B.my, k), lerp(A.mw, B.mw, k), lerp(A.md, B.md, k), lerp(A.r, B.r, k), lerp(A.h, B.h, k), lerp(A.skirt, B.skirt, k), s, c, a, out);
    }
    shape(F, t, my, mw, md, br, bh, skirt, s, c, a, out) {
      const T = F.T, tm = F.time;
      // The top leads the way up and the foot follows; the width comes in after the height.
      const up = ease(T * 1.35 - 0.35 * (1 - t)), slim = ease(T * 1.2 - 0.2 * t), loose = (1 - T) * 0.8 + 4 * T * (1 - T) * 0.7;
      // Goo is never round: slow lobes, more at the foot than at the face, twisting as it is wrung upwards.
      const front = Math.max(0, c), calm = 1 - 0.75 * front * front * (t > 0.2 ? 1 : 0.3), b = a + F.twist * t;
      const lobes = 1 + loose * calm * (0.075 * Math.sin(3 * b + tm * 1.7) + 0.05 * Math.sin(5 * b - tm * 2.3) + 0.09 * skirt * Math.sin(8 * b + tm * 0.9));
      const R = F.R * (br + 0.34 * skirt) * lobes, jig = F.jig * Math.sin(t * 7 - tm * 11) * (0.2 + 0.8 * t);
      const ripple = 1 + loose * 0.05 * Math.sin(t * 13 - tm * 9 + 2 * a) * F.stir + jig * 0.35;
      let y = lerp(F.H * bh, my, up) * (1 + F.jig * 0.5 * (1 - T));
      const wx = lerp(R, mw * F.fat, slim) * ripple, wz = lerp(R, md * F.fat, slim) * ripple;
      // It leans back from the way it goes, and the foot creeps ahead in waves.
      const lag = y * (1 - T * 0.7), inch = 1 + F.pull * (1 - t) * 0.16;
      let x = s * wx + F.lx * lag, z = c * wz + F.lz * lag;
      if (F.pull) { const along = s * F.dx + c * F.dz; x += F.dx * along * R * (inch - 1) * 1.6; z += F.dz * along * R * (inch - 1) * 1.6; }
      if (y > F.cut) {
        // Running down off the finished person: all that was above the edge is gathered in a fat, uneven rim.
        const over = Math.min(1, (y - F.cut) * 3);
        const m = man(clamp(F.cutT, 0, 0.98), this.q), bead = 1.18 + 0.12 * Math.sin(5 * a + tm * 6);
        y = F.cut - 0.05 * Math.max(0, Math.sin(6 * a + 1)) - 0.02 * over;
        x = s * m[1] * bead; z = c * m[2] * bead;
      }
      y = Math.max(0.004, y * F.flat);
      if (F.field) {
        // Laid over what is really there; the body comes after the foot when that goes up or down a step.
        const r = Math.hypot(x, z), b = bend(F.field, F.yaw - Math.atan2(x, z), r, y, F.foot, F.H * F.flat, 0.55, F.stick > 0.5, this.b), k = r > 1e-5 ? b[0] / r : 1;
        // (What stands up again lets go of the ground, but still keeps out of the wall.)
        const s = F.stick * (1 - up * Math.min(1, t * 6));
        x *= lerp(Math.min(1, k), k, s); z *= lerp(Math.min(1, k), k, s);
        y = lerp(y, b[1], s) - F.sink * (1 - bh) * (1 - T);
      }
      out[0] = x; out[1] = y; out[2] = z;
      return out;
    }

    pose(f, p, game, dt) {
      const M = RH.M, G = RH.GOO, len = p.gooLen || 8, left = p.goo, age = len - left;
      f.t += dt;
      const time = f.t;
      stepSpring(f.jig, dt);
      f.hurt = Math.max(0, f.hurt - dt * 1.5);
      // Smaller for every lump that is out, and back to full size as they come home.
      f.size += (1 - 0.034 * (p.gooOut || 0) - f.size) * (1 - Math.exp(-dt * 9));
      f.yaw += RH.wrapAngle(p.aim - f.yaw) * (1 - Math.exp(-dt * 10));
      const px = p.x * M, py = p.z * M, pz = p.y * M;
      // In the air it is drawn out by its fall; when it comes down it splashes flat.
      if (!(Math.abs(f.y - py) < 1.2)) { f.y = py; f.vy = 0; }
      f.air += ((p.ground || p.swim ? 0 : 1) - f.air) * (1 - Math.exp(-dt * (p.ground ? 22 : 9)));
      if (!p.ground) { f.y = py; f.vy = Math.min(0, (p.vz || 0) * M); }
      else {
        if (f.vy < -1.5) { const hard = clamp(-f.vy / 7, 0.2, 1); f.jig.v -= 7 * hard; this.drops(this.fx, px, py + 0.05, pz, Math.round(18 * hard), 2.4, 0, 0.5, 0, 1, 0.9); this.splat(px, py, pz, 0, 1, 0, 0.8 + 0.5 * hard); }
        f.vy = 0; f.y += (py - f.y) * (1 - Math.exp(-dt * 16));
      }
      f.root.position.set(px, f.y, pz);
      f.inv = this.inv;
      f.feelT -= dt;
      if (f.feelT <= 0 || Math.abs(f.at[0] - px) + Math.abs(f.at[1] - py) + Math.abs(f.at[2] - pz) > 0.012) {
        f.feelT = 0.12; f.at = [px, py, pz];
        f.field = this.feel(f.field, f.at, FLAT, 0.95, 0.22, 0.6, 24);
      }
      f.root.rotation.y = Math.PI / 2 - f.yaw;

      const melt = 1 - ease((age - 0.1) / G.MELT), rise = left < G.RISE ? ease((G.RISE - left) / (G.RISE - FALL)) : 0;
      // A last stretch past its full height, then it settles.
      const T = Math.max(melt, rise), off = left < FALL ? clamp(1 - left / FALL, 0, 1) : 0;
      f.back = off > 0;
      const sn = Math.sin(f.yaw), cs = Math.cos(f.yaw), vz = (p.vx * cs + p.vy * sn) * M, vx = (p.vx * sn - p.vy * cs) * M, sp = Math.hypot(vx, vz);
      const go = clamp(sp / 1.1, 0, 1);
      f.run += dt * (2.5 + sp * 5);
      // The lean is a spring, so it wobbles on when it stops.
      const tx = -clamp(vx, -3, 3) * 0.3, tz = -clamp(vz, -3, 3) * 0.3;
      stepSpring(f.lx, dt); stepSpring(f.lz, dt);
      f.lx.v += tx * f.lx.w * f.lx.w * dt; f.lz.v += tz * f.lz.w * f.lz.w * dt;
      // The lumps coming in: it swells to meet them, trembling.
      const call = left < G.HOME && left > G.RISE ? ease((G.HOME - left) / 0.3) : 0;
      const pant = Math.sin(time * 2.6) * 0.03, wave = Math.sin(f.run) * 0.5 + 0.5;
      const F = f.F || (f.F = {});
      F.T = T; F.time = time; F.twist = rise > 0 && rise < 1 ? 4 * rise * (1 - rise) * 2.6 : melt > 0 && melt < 1 ? -4 * melt * (1 - melt) * 1.4 : 0;
      F.jig = clamp(f.jig.x, -0.5, 0.5); F.R = 0.33 * f.size * (1 + pant * 0.5 + 0.05 * go * (1 - wave) - call * 0.08); F.H = 0.36 * f.size * (1 + pant - 0.12 * go * (1 - wave) + call * 0.22);
      F.fat = 1.12 + 0.3 * 4 * T * (1 - T); F.stir = 1 + call * 2 + f.hurt;
      F.lx = clamp(f.lx.x, -0.6, 0.6); F.lz = clamp(f.lz.x, -0.6, 0.6);
      F.pull = go * wave; F.dx = sp > 0.05 ? vx / sp : 0; F.dz = sp > 0.05 ? vz / sp : 0;
      const fall = f.air * (1 - T) * clamp(-(p.vz || 0) * M / 6, 0, 1);
      f.field.body = true;
      F.R *= 1 - 0.3 * fall; F.H *= 1 + 0.7 * fall;
      F.flat = 1; F.field = f.field; F.yaw = f.yaw; F.stick = 1 - f.air; F.foot = F.R * 1.34; F.sink = f.y - py;
      F.cut = off > 0 ? 1.8 * (1 - off * off) : 9;
      if (off > 0) { let i = 1; while (i < MAN.length - 1 && MAN[i][1] < F.cut) i++; const a = MAN[i - 1], b = MAN[i]; F.cutT = lerp(a[0], b[0], clamp((F.cut - a[1]) / (b[1] - a[1] || 1), 0, 1)); }
      this.skin(f, F);
      this.face(f, F, dt, off, go);

      // Arms: they swell out of the shoulders late in the rise, and are the first to run off again.
      for (const { a, s } of f.arms) {
        const k = off > 0 ? 1 - ease(off * 3.5) : ease((T - 0.35) / 0.5);
        a.visible = k > 0.02;
        if (!a.visible) continue;
        a.position.set(s * 0.235 * (0.6 + 0.4 * k), 1.39 * lerp(0.6, 1, T), 0);
        a.rotation.set(-0.35 * k + Math.sin(time * 9 + s) * 0.12 * (1 - k), 0, s * (0.24 + (1 - k) * 0.7));
        a.scale.set(0.5 + 0.6 * k, k, 0.5 + 0.6 * k);
      }
      this.dark(f, lerp(F.R * 2.9, 0.75, T), 0.5 * (1 - off) * (1 - f.air), py - f.y);

      // Rising, it sheds what it cannot use; sliding, it leaves a wet trail.
      const fx = this.fx, rx = p.x * M, ry = p.z * M, rz = p.y * M;
      if ((T > 0.05 && T < 0.98) || off > 0) for (let n = dt * 70; n > Math.random(); n--) { const h = off > 0 ? F.cut : Math.random() * 1.6 * T, a = Math.random() * TAU; fx.smoke.add(rx + Math.cos(a) * 0.2, ry + Math.max(0.05, h), rz + Math.sin(a) * 0.2, Math.cos(a) * 0.4, rnd(-0.4, 0.5), Math.sin(a) * 0.4, { color: hue(), size: rnd(0.04, 0.075), end: 0.02, life: 0.7, alpha: 1, gravity: 9, floor: p.ground ? ry : true, stick: true }); }
      f.trail += sp * dt;
      if (f.trail > 0.3 && p.ground) { f.trail = 0; this.splat(rx, ry, rz, 0, 1, 0, 0.62 * f.size, 1); }
    }

    // The dark under it, no wider than the ground it stands on.
    dark(f, w, alpha, y) {
      let most = 0;
      for (let j = 0; f.field && j < f.field.dirs; j++) most = Math.max(most, f.field.wall[j], f.field.edge[j]);
      if (most) w = Math.min(w, 2.6 / most);
      f.shade.scale.set(w, w, 1); f.shade.position.y = 0.012 + y;
      f.shade.material.opacity = alpha;
    }

    skin(f, F) {
      const a = f.geo.attributes.position.array, o = this.o;
      for (let i = 0, k = 0; i <= ROWS; i++) {
        const r = this.rows[i];
        for (let j = 0; j < COLS; j++, k += 3) {
          const q = (j / COLS) * TAU;
          this.shape(F, r.t, r.my, r.mw, r.md, r.r, r.h, r.skirt, Math.sin(q), Math.cos(q), q, o);
          a[k] = o[0]; a[k + 1] = o[1]; a[k + 2] = o[2];
        }
      }
      f.geo.attributes.position.needsUpdate = true;
      f.geo.computeVertexNormals();
    }

    // The face rides on the skin: spread over the front of the goo, gathered on the head of the person.
    face(f, F, dt, off, go) {
      const T = F.T, o = this.o, fade = off > 0 ? 1 - ease(off * 5) : 1, k = ease(T);
      f.sockets.forEach((h, i) => {
        const side = i ? 1 : -1, a = side * lerp(i ? 0.5 : 0.56, 0.5, k), row = lerp(i ? 0.56 : 0.53, 0.9, k) * ROWS;
        this.skinAt(F, row, a, o);
        h.visible = fade > 0.02;
        const s = lerp(i ? 1.85 : 1.95, 0.85, k) * lerp(1, f.size, 0.6) * fade * (1 + f.jig.x * 0.3 * side);
        h.scale.setScalar(Math.max(0.001, s));
        // A little into the skin, looking out and up from the low goo, straight ahead from the head.
        h.position.set(o[0] * 0.97, o[1], o[2] * 0.97);
        h.rotation.set(lerp(-0.62, -0.05, k), a * 0.8, F.jig * 0.5 * side, 'YXZ');
      });
      this.skinAt(F, lerp(0.27, 0.86, k) * ROWS, 0, o);
      const m = f.mouth, s = lerp(1.7, 0.62, k) * lerp(1, f.size, 0.6) * fade;
      m.visible = fade > 0.02;
      m.scale.set(s * (1 + F.jig * 0.5), s * (1 - F.jig * 0.9 + 0.05 * Math.sin(f.t * 2.6) + 0.18 * f.hurt), s);
      // The drawing's mouth hangs below the middle of the face: put its own middle on the skin.
      m.position.set(o[0], o[1] + s * 0.035, o[2] + 0.02 * (1 - k) + 0.006);
      m.rotation.set(lerp(-0.34, 0, k), 0, F.jig * 0.25);
      if (f.hurt > 0.95) { f.mind.wide = 1.1; f.mind.blink = 0; }
      // Eyes screwed up while it wrings itself into shape, wide once it is there; else it looks where it goes.
      const strain = T > 0.04 && T < 0.9 ? 1.1 : 0;
      f.mind.step(dt, f.eyes, strain || (T >= 0.9 ? -0.5 : 0.02), go > 0.3 ? [0.45 + F.dx * 0.55, -0.35] : null);
    }

    // Killed as goo: it collapses into a wide flat puddle and dries up.
    dying(f, dt) {
      f.dead += dt;
      f.t += dt;
      const F = f.F, k = ease(f.dead / 0.35), dry = clamp((f.dead - 2.2) / 1.2, 0, 1);
      if (!F || dry >= 1) { f.root.visible = false; return; }
      f.field.body = k < 0.5;
      if (f.dead <= dt * 1.5) f.field = this.feel(f.field, f.at, FLAT, 0.95, 0.22, 0.6, 24);
      f.y += (f.at[1] - f.y) * (1 - Math.exp(-dt * 16)); f.root.position.y = f.y;
      F.stick = 1; F.sink = f.y - f.at[1];
      F.T = 0; F.time = f.t; F.twist = 0; F.cut = 9; F.jig = 0; F.pull = 0; F.lx = F.lz = 0; F.stir = 0.4;
      F.R = 0.33 * f.size * (1 + 0.7 * k) * (1 - dry); F.H = 0.36 * f.size * (1 - dry); F.flat = lerp(1, 0.14, k); F.foot = F.R * 1.34;
      this.skin(f, F);
      f.mind.wide = 0;
      f.mind.step(dt, f.eyes, 1.45, null);
      f.sockets.forEach((h, i) => { this.skinAt(F, 0.5 * ROWS, i ? 0.6 : -0.6, this.o); h.position.set(this.o[0], this.o[1], this.o[2]); h.rotation.set(lerp(-0.6, -1.35, k), 0, 0); h.scale.setScalar(Math.max(0.001, 1.7 * (1 - dry) * (1 - 0.3 * k))); });
      f.mouth.visible = f.dead < 0.12;
      for (const { a } of f.arms) a.visible = false;
      this.dark(f, F.R * 2.8, 0.5, F.sink * -1);
    }

    // ---- the lumps ----
    lump() {
      const { THREE } = this, M = mats(this.kit), n = this.made++;
      if (!this.lumpGeo) {
        // A low cushion with a wandering edge, three of them; radius and height 1.
        this.lumpGeo = [0, 1, 2].map((v) => {
          const g = new THREE.SphereGeometry(1, 34, 16, 0, TAU, 0, Math.PI * 0.62), p = g.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), low = Math.pow(clamp(1 - y, 0, 1.4), 1.6);
            const r = 1 + low * (0.16 * Math.sin(3 * a + v * 2) + 0.12 * Math.sin(5 * a + v) + 0.07 * Math.sin(9 * a + v * 3)) + 0.05 * Math.sin(4 * a + y * 5);
            p.setXYZ(i, x * r, Math.max(-0.05, y * (1 + 0.12 * Math.sin(2 * a + v))), z * r);
          }
          g.computeVertexNormals();
          return plain(THREE, g, (q, i) => 0.72 + 0.32 * clamp(q.getY(i), 0, 1));
        });
        this.ballGeo = plain(THREE, new THREE.SphereGeometry(1, 22, 16));
        const pts = [];
        for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(0.3 + 0.7 * Math.pow(Math.abs(t * 2 - 1), 2.2), t)); }
        this.armGeo = plain(THREE, new THREE.LatheGeometry(pts, 14));
        this.armGeo.rotateX(Math.PI / 2);
      }
      const root = new THREE.Group(), base = this.lumpGeo[n % 3], geo = base.clone(), pool = new THREE.Mesh(geo, M.goo), ball = new THREE.Mesh(this.ballGeo, M.goo);
      const bubble = new THREE.Mesh(this.ballGeo, M.goo);
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.6);
      for (const q of [pool, ball, bubble]) q.add(new THREE.Mesh(q.geometry, M.wide));
      root.add(pool, ball, bubble);
      // The thread that catches hold of the body it comes from, once it is near enough.
      const arm = new THREE.Mesh(this.armGeo, M.goo);
      arm.add(new THREE.Mesh(this.armGeo, M.wide));
      root.visible = arm.visible = false;
      return { base: base.attributes.position.array, geo, n: [0, 1, 0], hist: [], at: [1e9, 0, 0], feelT: 0, turn: Math.random() * TAU, sag: 0, wet: 0, root, pool, ball, bubble, arm, x: 0, y: 0, z: 0, state: 0, sq: spring(17, 0.2), stamp: 0, gone: 0, t: 0, pop: 0, trail: 0 };
    }
    drop(l) { RH.shelve(this.scene, l.root, false); RH.shelve(this.scene, l.arm, false); this.spare.push(l); }

    lie(q, game, dt) {
      const M = RH.M, T = this.turner, inv = T && q.inv ? 1 : 0;
      let l = this.lumps.get(q.id);
      const real = q, home0 = q.state === 2 ? game.players[q.owner] : null;
      if (inv) q = Object.assign({}, q, { y: -q.y, z: T.C - q.z, vy: -q.vy, vz: -q.vz });
      // It has fallen to the other plate: carry on from the same place, seen the other way up.
      if (l && l.inv !== inv) { l.inv = inv; l.y = -l.y; l.z = T.C - l.z; }
      this.turn(inv);
      this.lump1(q, real, l, inv, home0 && inv ? T.body(home0) : home0, game, dt);
      this.turn(0);
      l = this.lumps.get(q.id);
      if (T) { const g = this.hang(inv); if (l.root.parent !== g) g.add(l.root); if (l.arm.parent && l.arm.parent !== g) g.add(l.arm); }
    }
    // What lumps lie in on Plumb: the scene, or the scene given half a turn.
    hang(inv) {
      if (!inv) return this.scene;
      if (!this.under) { this.under = new this.THREE.Group(); this.under.rotation.x = Math.PI; this.under.position.y = this.turner.C * RH.M; }
      if (this.under.parent !== this.scene) this.scene.add(this.under);
      return this.under;
    }

    // A lump that lies or hangs: its cushion laid over what it is on. w, h: how wide and high; sag: how far it runs
    // down (on a wall).
    lay(l, w, h, sag) {
      const P = l.base, a = l.geo.attributes.position.array, b = this.b, B = l.B, c = Math.cos(l.turn), s = Math.sin(l.turn);
      for (let i = 0; i < a.length; i += 3) {
        let x = (P[i] * c - P[i + 2] * s) * w, z = (P[i] * s + P[i + 2] * c) * w, y = Math.max(0, P[i + 1]) * h;
        // Heavier at the bottom, thin where it still holds on.
        if (sag) { const k = clamp(z / w, -1, 1); y *= 1 + 0.45 * sag * k; x *= 1 + 0.18 * sag * k; z *= 1 + 0.45 * sag; }
        const r = Math.hypot(x, z), q = bend(l.field, Math.atan2(z, x), r, y, w * 1.15, h, 0.6, true, b), e = r > 1e-5 ? q[0] / r : 1;
        x *= e; z *= e;
        for (let g = 0; g < 3; g++) a[i + g] = B.u[g] * x + B.v[g] * z + B.n[g] * q[1];
      }
      l.geo.attributes.position.needsUpdate = true;
      l.geo.computeVertexNormals();
    }
    // A lump that crawls: a slug lying along the way it has come, round every corner of it.
    slug(l, w, h, long, o) {
      const P = l.base, a = l.geo.attributes.position.array, H = l.hist, c = Math.cos(l.turn), s = Math.sin(l.turn), t = this.slugAt || (this.slugAt = { p: [0, 0, 0], n: [0, 1, 0], d: [0, 0, 1] });
      for (let i = 0; i < a.length; i += 3) {
        const x = (P[i] * c - P[i + 2] * s) * w, z = (P[i] * s + P[i + 2] * c) * long, y = Math.max(0, P[i + 1]) * h;
        this.back(H, long - z - w, t);
        const { p, n, d } = t;
        a[i] = p[0] - o[0] + (n[1] * d[2] - n[2] * d[1]) * x + n[0] * y;
        a[i + 1] = p[1] - o[1] + (n[2] * d[0] - n[0] * d[2]) * x + n[1] * y;
        a[i + 2] = p[2] - o[2] + (n[0] * d[1] - n[1] * d[0]) * x + n[2] * y;
      }
      l.geo.attributes.position.needsUpdate = true;
      l.geo.computeVertexNormals();
    }
    // The spot s metres back along the way H (newest first), the way it faces there and the direction of travel.
    // Beyond either end it runs on straight.
    back(H, s, t) {
      let i = 0;
      while (s > 0 && i < H.length - 2 && s > H[i].len) { s -= H[i].len; i++; }
      const A = H[i], B = H[i + 1] || A, far = A.len || 1, k = A.len ? clamp(s / far, 0, 1) : 0;
      let l = 0;
      for (let g = 0; g < 3; g++) { t.n[g] = lerp(A.n[g], B.n[g], k); t.d[g] = A.d[g]; t.p[g] = A.p[g] - A.d[g] * s; }
      // Square to the way it goes.
      const dot = t.n[0] * t.d[0] + t.n[1] * t.d[1] + t.n[2] * t.d[2];
      for (let g = 0; g < 3; g++) { t.n[g] -= t.d[g] * dot; l += t.n[g] * t.n[g]; }
      l = Math.sqrt(l);
      if (l > 0.05) for (let g = 0; g < 3; g++) t.n[g] /= l;
      else { t.n[0] = A.n[0]; t.n[1] = A.n[1]; t.n[2] = A.n[2]; }
    }

    lump1(q, real, l, inv, home, game, dt) {
      const M = RH.M;
      if (!l) {
        l = this.spare.pop() || this.lump();
        l.inv = inv; l.x = q.x; l.y = q.y; l.z = q.z; l.state = q.state; l.gone = 0; l.t = Math.random() * 9; l.sq.x = l.sq.v = 0; l.pop = Math.random(); l.trail = 0;
        l.hist.length = 0; l.at[0] = 1e9; l.sag = 0; l.fresh = true;
        l.root.scale.setScalar(1); l.root.rotation.set(0, 0, 0);
        this.lumps.set(q.id, l);
        RH.shelve(this.turner ? this.hang(inv) : this.scene, l.root, true);
      }
      l.stamp = this.stamp;
      l.t += dt;
      const ox = l.x, oy = l.y, oz = l.z;
      // A guest hears of it a few times a second: in the air it carries on by itself, and is drawn towards the news.
      if (game.guest && q.state === 0) {
        q.vz -= 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(game.plumb ? -1e4 : 0, q.z + q.vz * dt);
        if (inv) { real.x = q.x; real.y = -q.y; real.z = this.turner.C - q.z; real.vz = -q.vz; }
      }
      const k = game.guest ? 1 - Math.exp(-dt * 14) : 1;
      l.x += (q.x - l.x) * k; l.y += (q.y - l.y) * k; l.z += (q.z - l.z) * k;
      if (l.state !== q.state) { l.sq.v += q.state === 1 ? (l.state === 3 ? 4 : 9) : q.state === 3 ? 10 : -5; l.state = q.state; l.at[0] = 1e9; l.hist.length = 0; }
      stepSpring(l.sq, dt);
      const r = q.r * M, sq = clamp(l.sq.x, -0.45, 0.45), air = q.state === 0, wall = q.state === 3;
      const x = l.x * M, z = l.y * M;
      const y = l.z * M;
      l.pool.visible = !air; l.ball.visible = air;
      let hop = 0, near = Infinity;
      l.root.position.set(x, y, z);
      // The way the surface under it faces.
      const nx = q.nx || 0, nz = (q.ny || 0) * (inv ? -1 : 1), side = Math.hypot(nx, nz) > 0.5;
      if (home) {
        // Crawling back: pulled long towards home, and over the last stretch it leaps.
        near = Math.hypot(home.x - l.x, home.y - l.y, home.z - l.z) * M;
        hop = !side && near < 0.9 && near > 0.02 ? Math.sin(clamp(1 - near / 0.9, 0, 1) * Math.PI) * 0.3 : 0;
        const H = l.hist, moved = Math.hypot(l.x - ox, l.y - oy, l.z - oz) * M;
        if (!H.length) {
          const dx = home.x - l.x, dz = home.y - l.y, m = Math.hypot(dx, dz) || 1, n = side ? [nx, 0, nz] : [0, 1, 0];
          H.push({ p: [x, y, z], n, d: side ? [0, -1, 0] : [dx / m, 0, dz / m], len: 0 });
        } else if (moved > 0.004) {
          const o = H[0], d = [x - o.p[0], y + hop - o.p[1], z - o.p[2]], m = Math.hypot(d[0], d[1], d[2]) || 1;
          // Going mostly up or down, it is on the side of something.
          H.unshift({ p: [x, y + hop, z], n: side && Math.abs(d[1]) > 0.4 * m ? [nx, 0, nz] : [0, 1, 0], d: [d[0] / m, d[1] / m, d[2] / m], len: m });
          if (H.length > 90) H.pop();
        }
        const sp = moved / Math.max(dt, 1e-3), pulse = 0.5 + 0.5 * Math.sin(l.t * 16);
        l.long = (l.long || 0) + (clamp(sp * 0.28, 0, 1.3) - (l.long || 0)) * (1 - Math.exp(-dt * 12));
        this.slug(l, r * 0.95 * (1 - l.long * 0.3), r * (0.62 + pulse * 0.25) + hop * 0.15, r * (0.95 + l.long * (0.6 + pulse * 0.5)), [x, y, z]);
        l.trail += moved;
        if (l.trail > 0.25) { l.trail = 0; this.drops(this.fx, x, y + 0.05, z, 2, 0.5, 0, 1, 0, 0.6, 0.7); if (side) this.splat(x, y, z, nx, 0, nz, r * 2, 1); else this.splat(x, y, z, 0, 1, 0, r * 2, 1); }
      } else if (!air) {
        l.long = 0;
        const orphan = q.owner < 0 ? clamp((q.t - RH.GOO.DRY + 1.5) / 1.5, 0, 1) : 0;
        l.feelT -= dt;
        const shift = Math.abs(l.at[0] - x) + Math.abs(l.at[1] - y) + Math.abs(l.at[2] - z), look = shift > 0.03 || l.feelT <= 0;
        if (look) {
          if (shift > 0.03) {
            // Which way it faces: along the wall, or square to the floor or roof below it.
            const n = [0, 1, 0];
            if (wall && side) { n[0] = nx; n[1] = 0; n[2] = nz; }
            else if (this.cast([x, y + 0.12, z], [0, -1, 0], 0.4) !== null && this.hn[1] > 0.3) { n[0] = this.hn[0]; n[1] = this.hn[1]; n[2] = this.hn[2]; }
            l.B = basis(n);
          }
          l.at = [x, y, z]; l.feelT = rnd(0.25, 0.4);
          l.field = this.feel(l.field, l.at, l.B, r * 2.4, 0.13, 0.5, 16);
        }
        const down = wall ? clamp(Math.abs(q.vz) / 60, 0.25, 1) : 0;
        l.sag += (down - l.sag) * (1 - Math.exp(-dt * 8));
        const breathe = 1 + 0.05 * Math.sin(l.t * 2.4), w = r * 1.15 * (1 + sq * 0.5) * breathe * (1 - orphan * 0.6);
        // (One that lies still hardly changes: laid afresh every few frames.)
        if (look || wall || orphan || Math.abs(l.sq.v) > 0.2 || l.sag > 0.02 || (this.stamp + q.id) % 4 === 0) this.lay(l, w * (wall ? 0.85 : 1), r * 0.62 * (1 - sq * 1.3) / breathe * (1 - orphan * 0.8), l.sag);
        // It leaves a wet streak down the wall.
        if (wall) { l.trail += Math.abs(l.z - oz) * M; if (l.trail > 0.14) { l.trail = 0; this.splat(x, y, z, nx, 0, nz, r * 1.7, 1); } }
      } else {
        const v = Math.hypot(q.vx, q.vy, q.vz) * M, long = 1 + clamp(v * 0.07, 0, 0.7) + Math.sin(l.t * 24) * 0.1;
        this.v.set(q.vx, q.vz, q.vy);
        if (this.v.lengthSq() > 1) l.ball.lookAt(this.w.set(x, y, z).add(this.v));
        l.ball.scale.set(r * 0.72 / Math.sqrt(long), r * 0.72 / Math.sqrt(long), r * 0.72 * long);
        if (Math.random() < dt * 26) this.drops(this.fx, x, y, z, 1, 0.3, 0, 0, 0, 0, 0.7);
      }
      // A bubble swells on it and bursts, now and then.
      l.pop += dt * 0.55;
      if (l.pop >= 1) { l.pop = -Math.random(); if (q.state === 1) this.drops(this.fx, x, y + r * 0.6, z, 3, 0.6, 0, 1, 0, 0.7, 0.6); }
      l.bubble.visible = q.state === 1 && l.pop > 0.2 && !!l.field;
      if (l.bubble.visible) {
        const b = r * 0.34 * ease((l.pop - 0.2) / 0.8), q2 = bend(l.field, 0.46, r * 0.45, r * 0.45, r * 1.3, r * 0.62, 0.6, true, this.b), B = l.B, c = Math.cos(0.46) * q2[0], s = Math.sin(0.46) * q2[0];
        l.bubble.position.set(B.u[0] * c + B.v[0] * s + B.n[0] * q2[1], B.u[1] * c + B.v[1] * s + B.n[1] * q2[1], B.u[2] * c + B.v[2] * s + B.n[2] * q2[1]);
        l.bubble.scale.setScalar(b);
      }
      let tie = !!home && near < 1.7 && near > 0.18;
      if (tie) {
        // Only when there is nothing in between.
        const a = [x, y + 0.12, z], d = [home.x * M - x, home.z * M + 0.16 - a[1], home.y * M - z], m = Math.hypot(d[0], d[1], d[2]) || 1;
        tie = this.cast(a, [d[0] / m, d[1] / m, d[2] / m], m) === null;
      }
      if (tie !== l.arm.visible) RH.shelve(this.turner ? this.hang(inv) : this.scene, l.arm, tie);
      if (tie) {
        const th = 0.075 * (1 - near / 1.9) + 0.012;
        l.arm.position.set(x, y + hop + r * 0.35, z);
        this.v.set(home.x * M, home.z * M + 0.16, home.y * M);
        const len = this.v.distanceTo(l.arm.position);
        l.arm.lookAt(this.v);
        l.arm.scale.set(th, th * (1 + 0.2 * Math.sin(l.t * 30)), len);
      }
    }
  }

  RH.groene = { build, projectile, shotFx };
  RH.GooView = GooView;

  // ---------- sound ----------
  if (RH.Sound) {
    const S2 = RH.Sound.prototype, orig = S2.consume;
    // A wet slap: a dull thud under a burst that glides through the middle.
    S2.gooSlap = function (v, pan, at, pitch) {
      const p = pitch || 1;
      this.tone(0.26 * v, 0.11, 210 * p, 70 * p, 'sine', pan, at);
      this.hiss(0.24 * v, 0.09, 900 * p, 'bandpass', pan, 1.6, at);
      this.hiss(0.13 * v, 0.16, 420 * p, 'bandpass', pan, 3, (at || 0) + 0.03);
    };
    // A blub: a bubble coming up, the tone rising as it bursts.
    S2.gooBlub = function (v, pan, at, pitch) { this.tone(0.15 * v, 0.09, 130 * pitch, 360 * pitch, 'sine', pan, at, 0.012); };
    S2.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !this.on || !game) return;
      const base = quiet ? 0.2 : 1, ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const ev of events) {
        if (!/^goo|^groen/.test(ev.type)) continue;
        let v = base, pan = 0;
        const mine = ear && ev.id === ear.id && ev.type !== 'gooland';
        if (ear && ev.x !== undefined && !mine) {
          const s = RH.spatial ? RH.spatial(ev, ear, { ref: 380, max: 1500 }, game, true) : { pan: 0, gain: 1 };
          pan = s.pan; v *= s.gain;
          if (v <= 0) continue;
        }
        this.mf = 0; this.wet = 0.12;
        if (ev.type === 'goo') {
          // Down it goes: a splash, a long sagging groan and the bubbles after it.
          this.gooSlap(v * 1.4, pan, 0, 0.8);
          this.tone(0.2 * v, 0.7, 420, 70, 'triangle', pan, 0.04, 0.03); this.tone(0.1 * v, 0.6, 300, 58, 'sawtooth', pan, 0.08, 0.05);
          for (let i = 0; i < 7; i++) this.gooBlub(v * (1 - i * 0.09), pan, 0.4 + i * 0.09 + Math.random() * 0.05, 0.8 + Math.random() * 0.9);
        } else if (ev.type === 'goosplat') { this.gooSlap(v * 1.1, pan, 0, 1.1); for (let i = 0; i < (ev.n || 0); i++) this.gooBlub(v * 0.7, pan, 0.05 + i * 0.05, 1.2 + Math.random()); }
        else if (ev.type === 'gooland') this.gooSlap(v * 0.6, pan, 0, 0.9 + Math.random() * 0.5);
        else if (ev.type === 'gooslap') this.gooSlap(v * 0.5, pan, 0, 1.3 + Math.random() * 0.3);
        else if (ev.type === 'gooburn') { this.gooSlap(v * 0.45, pan, 0, 1.4); this.hiss(0.12 * v, 0.3, 2400, 'highpass', pan, 0, 0.03); }
        else if (ev.type === 'gooback') { this.tone(0.12 * v, 1.1, 90, 260, 'triangle', pan, 0, 0.4); this.hiss(0.14 * v, 1, 500, 'bandpass', pan, 2.5); for (let i = 0; i < 6; i++) this.gooBlub(v * 0.6, pan, i * 0.13, 0.7 + i * 0.12); }
        else if (ev.type === 'goojoin') { this.gooBlub(v * 1.3, pan, 0, 0.8 + Math.random() * 0.6); this.gooSlap(v * 0.4, pan, 0.02, 1.2); }
        else if (ev.type === 'goorise') {
          // Wrung upwards: a rubbery climb, blubs racing up with it, and a pop at the top.
          this.tone(0.17 * v, 0.8, 80, 420, 'triangle', pan, 0, 0.12); this.tone(0.07 * v, 0.75, 160, 840, 'sawtooth', pan, 0.05, 0.2);
          for (let i = 0; i < 10; i++) this.gooBlub(v * 0.8, pan, 0.06 + i * 0.075, 0.7 + i * 0.17);
          this.tone(0.2 * v, 0.07, 340, 900, 'sine', pan, 0.82); this.hiss(0.2 * v, 0.4, 700, 'bandpass', pan, 1.4, 0.84);
        } else if (ev.type === 'gooend') this.gooSlap(v * 1.1, pan, 0, 0.7);
        else if (ev.type === 'goodie') { this.gooSlap(v * 1.8, pan, 0, 0.6); this.gooSlap(v, pan, 0.06, 1.1); this.tone(0.2 * v, 0.6, 300, 50, 'sawtooth', pan, 0.02, 0.02); }
        else if (ev.type === 'groensplat') this.gooSlap(v, pan, 0, 1);
      }
    };
  }

  // ---------- HUD ----------
  if (RH.Hud) {
    const H = RH.Hud.prototype, orig = H.update;
    H.update = function (game, view, dt) {
      orig.call(this, game, view, dt);
      for (const pane of this.panes) {
        const me = game.players[pane.id], on = !!me && me.alive && me.goo > 0 && !game.over;
        if (!on) {
          if (pane.gooOn) { pane.gooOn = false; pane.gooBox.style.opacity = 0; pane.cross.style.opacity = ''; }
          continue;
        }
        if (!pane.gooBox) {
          const box = document.createElement('div');
          box.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:4;opacity:0;overflow:hidden';
          const rim = document.createElement('div');
          rim.style.cssText = 'position:absolute;inset:0;box-shadow:inset 0 0 120px 26px rgba(14,200,54,.5)';
          box.appendChild(rim);
          // Slime hanging off the top edge, each run with its own pace.
          const runs = [];
          for (let i = 0; i < 13; i++) {
            const d = document.createElement('i'), w = 14 + Math.random() * 34;
            d.style.cssText = `position:absolute;top:-6px;left:${(i * 8 - 2 + Math.random() * 4).toFixed(1)}%;width:${w.toFixed(0)}px;height:${(12 + Math.random() * 20).toFixed(0)}%;border-radius:0 0 ${w}px ${w}px;background:linear-gradient(90deg,#0c9a2b,#2dfa55 35%,#14d63c 70%,#0b8a26);transform-origin:top;box-shadow:inset 0 -6px 8px rgba(255,255,255,.35)`;
            box.appendChild(d);
            runs.push({ d, a: Math.random() * 6, s: 0.5 + Math.random() * 0.9 });
          }
          const tag = document.createElement('div');
          tag.style.cssText = "position:absolute;left:50%;top:25%;transform:translate(-50%,-50%);font:900 42px/1.05 'Arial Black',Impact,sans-serif;letter-spacing:.06em;color:#38ff5c;text-align:center;-webkit-text-stroke:2px #04140a;paint-order:stroke fill;text-shadow:0 5px 0 #04140a,0 0 26px rgba(40,255,90,.55)";
          box.appendChild(tag);
          pane.node.appendChild(box);
          pane.gooBox = box; pane.gooRuns = runs; pane.gooTag = tag;
        }
        pane.gooOn = true;
        const G = RH.GOO, age = (me.gooLen || 8) - me.goo, t = game.time, back = me.goo < G.HOME;
        pane.gooBox.style.opacity = Math.min(1, age * 4, me.goo * 2.5).toFixed(2);
        // The runs draw back up as the goo pulls itself together.
        const long = Math.min(1, age * 1.4) * (back ? Math.max(0, me.goo / G.HOME) : 1);
        for (const r of pane.gooRuns) r.d.style.transform = `scaleY(${(long * (0.7 + 0.3 * Math.sin(t * r.s + r.a))).toFixed(3)})`;
        const small = '<div style="font-size:17px;margin-top:9px;letter-spacing:.16em;color:#eafff0">';
        const html = me.goo < G.RISE ? 'STANDING UP' : back ? 'COMING TOGETHER' : `GOO ${Math.ceil(me.goo - G.HOME)}${small}SLIDE AWAY${(me.gooOut || 0) > 0 ? ' · ' + me.gooOut + ' LUMPS OUT' : ''}</div>`;
        if (pane.gooHtml !== html) { pane.gooHtml = html; pane.gooTag.innerHTML = html; }
        const w = Math.sin(t * 5) * 0.04;
        pane.gooTag.style.transform = `translate(-50%,-50%) scale(${(1 + w).toFixed(3)},${(1 - w).toFixed(3)})`;
        pane.cross.style.opacity = 0;
      }
    };
  }
})(globalThis.RH = globalThis.RH || {});
