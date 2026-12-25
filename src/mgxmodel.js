// The Machine-Gun Extreme: a steel bowl on a fan, open at the top, with a face in front and a heavy machine gun running
// round the rim. Three makes, one machine to everything else:
//   0 Anvil: bare brushed steel, welded and riveted, a grille of teeth, six turning barrels.
//   1 Black Forge: black plate off the anvil, blue and straw where the fire was, embers in the seams, horns, two barrels.
//   2 Chrome Maw: polished like a mirror, a jaw that drops when it fires, brass, tail fins, four barrels.
// Frame as in src/vehmodels.js: metres, +X forward, +Y up, +Z right; 0 is the ground under the skids. The gunner stands on
// the floor (0.45), the rim is at 1.45, the gun tips on a pin at (0.725, 1.725) of the ring and its muzzle is 1.4 m ahead
// of that: the numbers of KIND.mgx and the P.mgx... functions in src/vehicles.js.
(function (RH) {
  'use strict';
  const W = RH.vehShop;
  if (!W) return;
  const { TAU, clamp, lerp, sstep, painted, lib, latheX, cylX, cylZ, extrudeZ, gearGeo, Part, bake, template, instance, group } = W;
  const TWO = [-1, 1], PIN = [0.725, 1.725], MUZZLE = 1.4, RIM = 1.45, SIGHT = 0.325;

  // ---------- steel ----------
  const brushed = (hex, k) => (g, r, n) => {
    const c = W.rgbOf(hex); g.fillStyle = W.css(c); g.fillRect(0, 0, n, n);
    for (let i = 0; i < 34; i++) W.blot(g, n, r() * n, r() * n, n * (0.06 + r() * 0.18), W.tint(c, 0.8 + r() * 0.36), 0.28);
    for (let y = 0; y < n; y++) { g.fillStyle = W.css(W.tint(c, 0.86 + r() * 0.28), 0.3 * k); g.fillRect(0, y, n, 1); }
    for (let i = 0; i < 500 * k; i++) { g.fillStyle = W.css(W.tint(c, r() < 0.5 ? 0.62 : 1.4), 0.12 + r() * 0.2); g.fillRect(r() * n, r() * n, 20 + r() * n * 0.4, 1); }
    // Handled steel: oily thumb marks, a stain below a bolt here and there.
    for (let i = 0; i < 16; i++) W.streak(g, r, n, r() * n, r() * n, 14 + r() * 50, 2 + r() * 6, [54, 46, 38], 0.1 + r() * 0.1);
    W.scratches(g, r, n, W.tint(c, 1.6), 46, 18, 0.35); W.scratches(g, r, n, [40, 40, 42], 22, 12, 0.3);
  };
  // Hammered black, tempered at random: straw, plum and blue swim up out of it.
  const forged = (g, r, n) => {
    const f = W.normalise(W.noise(n, 4, r, 4)), h = W.normalise(W.noise(n, 26, r, 2)), t = W.normalise(W.noise(n, 3, r, 3)), im = g.createImageData(n, n), d = im.data;
    const tones = [[30, 31, 35], [38, 44, 62], [44, 60, 96], [74, 52, 84], [112, 78, 46]];
    for (let i = 0; i < n * n; i++) {
      const k = clamp((f[i] - 0.5) * 2.6, 0, 1) * 3.99, a = Math.floor(k), u = k - a, b = 0.72 + h[i] * 0.5, dim = 0.55 + 0.45 * t[i];
      for (let q = 0; q < 3; q++) d[i * 4 + q] = lerp(tones[0][q], lerp(tones[a][q], tones[Math.min(4, a + 1)][q], u), dim) * b;
      d[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    for (let i = 0; i < 90; i++) { const x = r() * n, y = r() * n, q = 5 + r() * 9; W.blot(g, n, x, y, q, [14, 14, 17], 0.3); W.blot(g, n, x - 2, y - 2, q * 0.5, [96, 100, 114], 0.14); }
    W.scratches(g, r, n, [150, 152, 160], 36, 12, 0.4);
  };
  const leather = (hex) => (g, r, n) => { const c = W.rgbOf(hex); g.fillStyle = W.css(c); g.fillRect(0, 0, n, n); for (let i = 0; i < 60; i++) W.blot(g, n, r() * n, r() * n, 4 + r() * 24, W.tint(c, 0.6 + r() * 0.7), 0.3); for (let i = 0; i < 1600; i++) { g.fillStyle = W.css(W.tint(c, r() < 0.6 ? 0.5 : 1.4), 0.25); g.fillRect(r() * n, r() * n, 1 + r() * 2, 1); } };
  const treadplate = (g, r, n) => {
    g.fillStyle = '#4b4e50'; g.fillRect(0, 0, n, n); for (let i = 0; i < 20; i++) W.blot(g, n, r() * n, r() * n, 20 + r() * 20, [28, 27, 25], 0.4);
    const s = n / 8; g.lineCap = 'round'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const e = (x + y) % 2 ? 1 : -1, cx = (x + 0.5) * s, cy = (y + 0.5) * s; for (const [o, c, w] of [[1.4, 'rgba(12,12,12,.7)', 5], [0, '#a2a5a6', 4]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(cx - s * 0.26 + o, cy - s * 0.26 * e + o); g.lineTo(cx + s * 0.26 + o, cy + s * 0.26 * e + o); g.stroke(); } }
  };

  // What polished steel shows: a blue sky going white at the horizon, a hard black line of far things, warm ground below.
  const studio = () => painted('mgx-env', 256, 128, (g, r, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h * 0.5); s.addColorStop(0, '#16263e'); s.addColorStop(0.45, '#4f7194'); s.addColorStop(0.85, '#c9d8e0'); s.addColorStop(1, '#fbf6e6'); g.fillStyle = s; g.fillRect(0, 0, w, h * 0.5);
    const e = g.createLinearGradient(0, h * 0.5, 0, h); e.addColorStop(0, '#0d0c0c'); e.addColorStop(0.12, '#2b231c'); e.addColorStop(0.45, '#93785a'); e.addColorStop(1, '#40352b'); g.fillStyle = e; g.fillRect(0, h * 0.5, w, h * 0.5);
    g.fillStyle = '#171718'; for (let x = 0; x < w;) { const b = 5 + r() * 20, t = 2 + r() * 8; g.fillRect(x, h * 0.5 - t, b, t + 1); x += b + (r() < 0.3 ? 8 : 0); }
    for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(r() * w, h * (0.16 + r() * 0.2), 10 + r() * 22, 2 + r() * 4, 0, 0, TAU); g.fill(); }
  });
  function steels(kit) {
    const L = lib(kit), T = (key, n, f) => L.tex('mgx-' + key, n, n, f);
    return {
      L,
      steel: L.std('mgx steel', { map: T('steel', 512, brushed('#a9adb1', 1)), roughness: 0.34, metalness: 0.88, envMapIntensity: 1.15 }, false, 0.9),
      plate: L.std('mgx plate', { map: T('plate', 256, brushed('#84888c', 0.8)), roughness: 0.42, metalness: 0.82, envMapIntensity: 1 }, true, 0.7),
      dark: L.std('mgx dark', { map: T('dark', 256, brushed('#3b3e42', 0.7)), roughness: 0.46, metalness: 0.75, envMapIntensity: 0.9 }, true, 0.6),
      forge: L.std('mgx forge', { map: T('forge', 512, forged), roughness: 0.4, metalness: 0.78, envMapIntensity: 1.25 }, true, 1.1),
      edge: L.std('mgx edge', { map: T('edge', 256, brushed('#8d919a', 1)), roughness: 0.28, metalness: 0.9, envMapIntensity: 1.1 }, true, 0.5),
      chrome: L.std('mgx chrome', { color: 0xc9d0d6, roughness: 0.09, metalness: 1, envMap: RH.tune.env(kit.THREE, 'chrome', studio), envMapIntensity: 1.25 }, false),
      satin: L.std('mgx satin', { color: 0x9aa1a8, roughness: 0.27, metalness: 1, envMapIntensity: 1.2 }, false),
      brass: L.std('mgx brass', { map: T('brass', 256, brushed('#c08f3e', 0.7)), roughness: 0.26, metalness: 0.9, envMapIntensity: 1.1 }, true, 0.5),
      copper: L.std('mgx copper', { map: T('copper', 256, brushed('#a85f3a', 0.7)), roughness: 0.32, metalness: 0.88, envMapIntensity: 1 }, true, 0.5),
      hide: L.std('mgx hide', { map: T('hide', 256, leather('#5b3018')), roughness: 0.68, metalness: 0 }, true, 0.45),
      black: L.std('mgx black', { map: T('blackhide', 256, leather('#211f1e')), roughness: 0.72, metalness: 0 }, true, 0.45),
      floor: L.std('mgx floor', { map: T('tread', 256, treadplate), roughness: 0.55, metalness: 0.6 }, true, 0.42),
      hole: L.flat(0x070708, 1, 0), glassRed: L.lens(0x5a0d08),
    };
  }
  // The barrels' own metal: it glows (each machine its own, see instance in src/vehmodels.js).
  const hotMetal = (L, key, o) => L.std('mgx hot ' + key, Object.assign({ roughness: 0.38, metalness: 0.85, emissive: 0xff3c08, emissiveIntensity: 0, envMapIntensity: 1 }, o), false, 0.5);

  // ---------- shapes ----------
  // A profile [[r, y], ...] spun about the upright axis from a0 to a1, crisp where it turns sharply; going up, it faces out.
  // sides: that many flat faces instead of round.
  function spin(THREE, pts, o) {
    o = o || {};
    const a0 = o.a0 || 0, a1 = o.a1 === undefined ? TAU : o.a1, seg = o.sides || o.seg || 64, tile = o.tile || 0.9, lim = Math.cos((o.crease || 34) * Math.PI / 180);
    const N = pts.map((p, j) => (j + 1 < pts.length ? [pts[j + 1][1] - p[1], p[0] - pts[j + 1][0]] : null)).slice(0, -1).map(([x, y]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
    const at = (j, e) => { const n = N[j], m = N[j + e]; if (!m || n[0] * m[0] + n[1] * m[1] < lim) return n; const x = n[0] + m[0], y = n[1] + m[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const P = [], V = [], U = [], R = Math.max(...pts.map((p) => p[0])), turns = Math.max(1, Math.round((a1 - a0) * R / tile));
    let s = 0;
    for (let j = 0; j + 1 < pts.length; j++) {
      const [r0, y0] = pts[j], [r1, y1] = pts[j + 1], l = Math.hypot(r1 - r0, y1 - y0), n0 = at(j, -1), n1 = at(j, 1);
      for (let i = 0; i < seg; i++) {
        const a = a0 + (i / seg) * (a1 - a0), b = a0 + ((i + 1) / seg) * (a1 - a0), m = (a + b) / 2;
        const put = (t, r, y, n, v) => { const q = o.sides ? m : t; P.push(Math.cos(t) * r, y, Math.sin(t) * r); V.push(Math.cos(q) * n[0], n[1], Math.sin(q) * n[0]); U.push(((t - a0) / (a1 - a0)) * turns, v / tile); };
        if (r0 > 1e-5) { put(a, r0, y0, n0, s); put(b, r1, y1, n1, s + l); put(b, r0, y0, n0, s); }
        if (r1 > 1e-5) { put(a, r0, y0, n0, s); put(a, r1, y1, n1, s + l); put(b, r1, y1, n1, s + l); }
      }
      s += l;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    return g;
  }
  // Puts things on the skin of the bowl: at angle a (0 ahead, + to the right) and height y, local +x pointing out of the steel.
  function skin(THREE, prof, squash) {
    const at = (y) => { for (let j = 0; j + 1 < prof.length; j++) { const [r0, y0] = prof[j], [r1, y1] = prof[j + 1]; if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1) && y1 !== y0) { const t = (y - y0) / (y1 - y0), l = Math.hypot(r1 - r0, y1 - y0); return [lerp(r0, r1, t), Math.atan2(r0 - r1, y1 - y0), l]; } } return [prof[0][0], 0, 1]; };
    const M = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1));
    // out: off the skin; roll: turned in the skin; flat: standing upright instead of leaning with it.
    return {
      r: (y) => at(y)[0],
      m: (a, y, out, roll, flat) => { const [r, tilt] = at(y); const n = M(0, 0, 0, 0, -a, 0); n.multiply(M(r, y, 0, 0, 0, flat ? 0 : tilt)); n.multiply(M(out || 0, 0, 0, roll || 0, 0, 0)); if (squash) n.premultiply(squash); return n; },
    };
  }
  const box = (THREE, x, y, z) => new THREE.BoxGeometry(x, y, z);
  // A dome-headed rivet standing on +x.
  const rivet = (THREE, r) => { const g = new THREE.SphereGeometry(r, 8, 4, 0, TAU, 0, Math.PI / 2); g.rotateZ(-Math.PI / 2); g.scale(0.7, 1, 1); return g; };
  const nut = (THREE, r, h) => { const g = new THREE.CylinderGeometry(r, r, h, 6); g.rotateZ(-Math.PI / 2); g.translate(h / 2, 0, 0); return g; };
  const wire = (THREE, pts, r, seg, sides) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), seg || 24, r, sides || 8, false);
  // A flat outline [z, y] lying in the skin, thick out of it.
  const chipOut = (THREE, pts, t, b) => { const g = extrudeZ(THREE, pts.map(([z, y]) => [-z, y]), 0, t, b || 0); g.rotateY(Math.PI / 2); return g; };

  // ---------- what all three share ----------
  // The tub inside: floor, padded wall, a ring of teeth on the rim that the gun carriage runs on.
  function tub(p, S, o) {
    const { THREE } = p.kit;
    p.add(spin(THREE, [[0, 0.452], [0.655, 0.452]].reverse(), { seg: 40 }), S.floor);
    p.add(spin(THREE, [[0.735, 1.44], [0.705, 1.36], [0.672, 0.5], [0.652, 0.45]], { seg: 56, tile: 0.7 }), S.dark);
    // Pads with a seam between, held by two straps.
    for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * TAU, w = TAU / 9 - 0.05; p.add(spin(THREE, [[0.69, 1.33], [0.655, 1.31], [0.642, 1.1], [0.648, 0.92], [0.678, 0.89]], { a0: a - w / 2, a1: a + w / 2, seg: 7 }), o.pad); }
    for (const y of [1.19, 1.01]) p.add(spin(THREE, [[0.651, y + 0.022], [0.636, y + 0.018], [0.634, y - 0.018], [0.649, y - 0.022]], { seg: 56 }), o.trim);
    // The race with its teeth inside, and bolts all round.
    p.add(spin(THREE, [[0.885, 1.4], [0.893, 1.432], [0.885, 1.462], [0.862, 1.474], [0.765, 1.474], [0.745, 1.462], [0.742, 1.42]], { seg: 72, tile: 0.4 }), o.race);
    const teeth = gearGeo(THREE, 72, 0.762, 0.786, 0.02, 0.744); teeth.rotateX(Math.PI / 2); p.add(teeth, S.dark, 0, 1.478, 0);
    const b = new THREE.CylinderGeometry(0.0125, 0.0125, 0.014, 6);
    for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * TAU; p.add(b, o.bolt || S.steel, Math.cos(a) * 0.838, 1.479, Math.sin(a) * 0.838, 0, a, 0); }
  }
  // Fan and duct below. style: blades and colours.
  function duct(p, S, o) {
    const { THREE } = p.kit;
    p.add(spin(THREE, [[0.6, 0.44], [0.585, 0.3], [0.6, 0.165], [0.625, 0.148], [0.655, 0.155], [0.675, 0.2], [0.7, 0.33], [0.76, 0.5]], { seg: 56, tile: 0.5 }), o.duct);
    p.add(spin(THREE, [[0.606, 0.44], [0.0, 0.44]], { seg: 40 }), S.hole);
    p.add(spin(THREE, [[0.6785, 0.2], [0.69, 0.205], [0.7, 0.235], [0.6955, 0.265]], { seg: 56 }), o.band);
    // Stator vanes and a guard of three hoops.
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.26, m = new THREE.Matrix4().makeRotationY(-a).multiply(new THREE.Matrix4().makeTranslation(0.34, 0.185, 0)); p.addM(box(THREE, 0.52, 0.03, 0.012), S.dark, m); }
    for (const r of [0.2, 0.36, 0.5]) { const t = new THREE.TorusGeometry(r, 0.0065, 6, 44); t.rotateX(Math.PI / 2); p.add(t, S.dark, 0, 0.172, 0); }
  }
  function fan(kit, S, o) {
    const { THREE } = kit, p = new Part(kit), n = o.blades || 7;
    p.add(spin(THREE, [[0, -0.07], [0.06, -0.06], [0.1, -0.02], [0.1, 0.05], [0, 0.05]], { seg: 24 }), o.hub);
    for (let i = 0; i < n; i++) {
      const g = W.loft(THREE, [0, 0.35, 0.7, 1].map((t) => { const x = lerp(0.09, 0.565, t), c = lerp(0.075, 0.12, Math.sin(t * 2.2)), tw = lerp(0.95, 0.34, t), sweep = t * t * 0.09, R = []; for (const [u, h] of [[-1, 0], [-0.3, 0.011], [0.5, 0.009], [1, 0], [0.5, -0.004], [-0.3, -0.005]]) R.push([x, u * c * Math.sin(tw) + h * Math.cos(tw), u * c * Math.cos(tw) + sweep - h * Math.sin(tw)]); return R; }), { caps: true });
      p.add(g, o.blade, 0, 0, 0, 0, i / n * TAU, 0);
    }
    return p;
  }
  // Four skids on sprung legs. o.foot: metal.
  function legs(p, S, o) {
    const { THREE } = p.kit;
    for (const a of [0.72, -0.72, Math.PI - 0.72, Math.PI + 0.72]) {
      const c = Math.cos(a), s = Math.sin(a), at = (r, y) => [c * r, y, s * r];
      p.rod(at(0.74, 0.56), at(0.94, 0.16), 0.03, S.dark, 12); p.rod(at(0.79, 0.46), at(0.905, 0.23), 0.041, o.foot, 14); p.rod(at(0.62, 0.36), at(0.92, 0.2), 0.016, S.dark, 8);
      for (let k = 0; k < 5; k++) { const t = k / 4; const g = new THREE.TorusGeometry(0.043, 0.0085, 6, 16); g.rotateX(Math.PI / 2); const m = new THREE.Matrix4().makeRotationY(-a).multiply(new THREE.Matrix4().makeTranslation(lerp(0.8, 0.895, t), lerp(0.44, 0.25, t), 0)).multiply(new THREE.Matrix4().makeRotationZ(0.46)); p.addM(g, S.edge, m); }
      const f = extrudeZ(THREE, [[-0.15, 0.022], [-0.12, 0], [0.12, 0], [0.17, 0.045], [0.15, 0.062], [0.1, 0.036], [-0.13, 0.036]], -0.055, 0.055, 0.006); p.add(f, o.foot, c * 0.95, 0.004, s * 0.95, 0, c > 0 ? -a * 0.35 : -(a - Math.PI) * 0.35 + Math.PI, 0);
      p.add(new THREE.SphereGeometry(0.036, 12, 8), S.dark, c * 0.945, 0.115, s * 0.945); p.rod(at(0.945, 0.12), at(0.95, 0.035), 0.022, S.dark, 10);
    }
  }
  // The carriage on the ring: a shoe on the race, two cheeks up to the pin. Ring frame: gun ahead (+x).
  function carriage(p, S, o) {
    const { THREE } = p.kit;
    p.add(spin(THREE, [[0.902, 1.36], [0.908, 1.485], [0.895, 1.515], [0.735, 1.515], [0.725, 1.49], [0.732, 1.36]], { a0: -0.42, a1: 0.42, seg: 18, tile: 0.4 }), o.shoe);
    for (const a of [-0.42, 0.42]) p.addM(box(THREE, 0.175, 0.055, 0.03), o.shoe, new THREE.Matrix4().makeRotationY(-a).multiply(new THREE.Matrix4().makeTranslation(0.815, 1.487, 0)));
    for (const a of [-0.34, -0.2, 0.2, 0.34]) p.add(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 6), S.steel, Math.cos(a) * 0.86, 1.522, Math.sin(a) * 0.86);
    const g = extrudeZ(THREE, [[-0.085, -0.235], [0.125, -0.235], [0.085, -0.12], [0.05, 0.012], [0.03, 0.042], [-0.03, 0.042], [-0.05, 0.012], [-0.062, -0.12]], -0.0125, 0.0125, 0.004);
    for (const s of TWO) {
      p.add(g, o.cheek, PIN[0], PIN[1], s * 0.158); p.add(cylZ(THREE, 0.034, 0.03, 20), S.edge, PIN[0], PIN[1], s * 0.176); p.add(cylZ(THREE, 0.018, 0.02, 6), o.shoe, PIN[0], PIN[1], s * 0.198);
      p.rod([PIN[0] + 0.1, PIN[1] - 0.225, s * 0.158], [0.8, 1.5, s * 0.29], 0.013, S.dark, 8);
    }
    p.add(box(THREE, 0.15, 0.026, 0.3), o.cheek, PIN[0] + 0.02, PIN[1] - 0.205, 0);
    // A hand crank with its worm, on the right.
    p.add(cylZ(THREE, 0.026, 0.06, 14), S.dark, 0.77, 1.545, 0.2); p.rod([0.77, 1.545, 0.235], [0.71, 1.572, 0.245], 0.008, S.steel, 8); p.rod([0.71, 1.572, 0.24], [0.71, 1.572, 0.3], 0.012, o.trim, 10);
  }
  // Two upright grips behind the gun with a thumb trigger between them, the web sight and its bead. Gun frame.
  function spade(p, S, o) {
    const { THREE } = p.kit, x = -0.405;
    for (const s of TWO) {
      p.rod([-0.29, 0.058, s * 0.05], [x, 0.082, s * 0.125], 0.0125, o.arm, 10); p.rod([-0.29, -0.058, s * 0.05], [x, -0.082, s * 0.125], 0.0125, o.arm, 10);
      const g = new THREE.LatheGeometry([[0, -0.086], [0.017, -0.084], [0.0205, -0.07], [0.0175, -0.045], [0.0215, -0.02], [0.018, 0.005], [0.0215, 0.03], [0.0175, 0.055], [0.0195, 0.075], [0.0145, 0.086], [0, 0.088]].map((q) => new THREE.Vector2(q[0], q[1])), 14);
      p.add(g, o.grip, x, 0, s * 0.125); for (const u of TWO) p.add(new THREE.SphereGeometry(0.019, 12, 8), o.arm, x, u * 0.088, s * 0.125);
    }
    p.add(box(THREE, 0.014, 0.018, 0.2), o.arm, x + 0.03, 0.045, 0); for (const s of TWO) p.add(extrudeZ(THREE, [[0, 0], [0.016, 0.006], [0.01, 0.052], [-0.006, 0.05]], -0.018, 0.018, 0.003), o.trigger, x + 0.012, 0.018, s * 0.052);
  }
  function sights(p, S, o) {
    const { THREE } = p.kit, x = 0.3;
    // The web: two rings, eight wires, a stem.
    for (const [r, t] of [[0.105, 0.0062], [0.052, 0.0032]]) p.add(new THREE.TorusGeometry(r, t, 7, 40), o.web, x, SIGHT, 0, 0, Math.PI / 2, 0);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; p.rod([x, SIGHT + Math.cos(a) * 0.018, Math.sin(a) * 0.018], [x, SIGHT + Math.cos(a) * 0.105, Math.sin(a) * 0.105], 0.0021, o.web, 5); }
    p.rod([x, o.top || 0.1, 0], [x, SIGHT - 0.103, 0], 0.0105, o.web, 8, 0.007); p.add(new THREE.SphereGeometry(0.0058, 10, 8), S.L.light(0xff5a28), x, SIGHT, 0); p.rod([x, SIGHT - 0.052, 0], [x, SIGHT - 0.006, 0], 0.002, o.web, 5);
    // Behind it a notch on a leaf.
    p.add(extrudeZ(THREE, [[-0.006, 0.09], [0.006, 0.09], [0.004, SIGHT - 0.024], [-0.004, SIGHT - 0.024]], -0.0055, 0.0055, 0.0015), o.web, -0.2, 0, 0);
    for (const s of TWO) p.add(box(THREE, 0.006, 0.026, 0.005), o.web, -0.2, SIGHT - 0.012, s * 0.0125); p.add(box(THREE, 0.006, 0.005, 0.03), o.web, -0.2, SIGHT - 0.026, 0);
  }
  // A dial on the back of the gun; the needle hangs in a group of its own.
  function gauge(p, S, o, x, y, z) {
    const { THREE } = p.kit, face = S.L.decal('mgx dial', painted('mgx dial', 128, 128, (g, r, n) => {
      const c = n / 2; g.fillStyle = '#efe6cc'; g.beginPath(); g.arc(c, c, c, 0, TAU); g.fill();
      const A = (t) => Math.PI * 0.75 + t * Math.PI * 1.5; g.lineWidth = 13;
      for (const [a, b, col] of [[0, 0.55, '#4d7a4a'], [0.55, 0.8, '#d99a2a'], [0.8, 1, '#c0301a']]) { g.strokeStyle = col; g.beginPath(); g.arc(c, c, 46, A(a), A(b)); g.stroke(); }
      g.strokeStyle = '#1b1712'; g.lineWidth = 3; for (let i = 0; i <= 10; i++) { const a = A(i / 10), q = i % 5 ? 34 : 28; g.beginPath(); g.moveTo(c + Math.cos(a) * q, c + Math.sin(a) * q); g.lineTo(c + Math.cos(a) * 54, c + Math.sin(a) * 54); g.stroke(); }
      g.fillStyle = '#1b1712'; g.font = `800 17px ${RH.STENCIL || 'sans-serif'}`; g.textAlign = 'center'; g.fillText('HEAT', c, c + 40);
    }));
    p.add(latheX(THREE, [[-0.02, 0.02], [-0.02, 0.05], [0.018, 0.05]], 30), o.trim, x, y, z); p.add(new THREE.TorusGeometry(0.047, 0.0052, 8, 30), o.trim, x - 0.021, y, z, 0, Math.PI / 2, 0); p.decal(face, 0.09, 0.09, x - 0.0215, y, z, '-x');
  }

  // ---------- 0: Anvil ----------
  const ANVIL = [[0.62, 0.42], [0.8, 0.5], [0.95, 0.63], [1.035, 0.8], [1.06, 0.97], [1.04, 1.12], [0.985, 1.26], [0.915, 1.37], [0.875, 1.415]];
  function anvil(kit, S, team) {
    const { THREE } = kit, L = S.L, T = W.teamOf(team), paint = L.flat(W.hexNum(T.main), 0.5, 0.15), hull = new Part(kit), K = skin(THREE, ANVIL), lampGlass = L.light(0xffe7a6);
    hull.add(spin(THREE, ANVIL, { seg: 72 }), S.steel);
    tub(hull, S, { pad: S.hide, trim: S.brass, race: S.plate }); duct(hull, S, { duct: S.plate, band: paint }); legs(hull, S, { foot: S.plate });
    // Three hoops hold the plates together: rivets by the dozen; between them upright welds.
    const rv = rivet(THREE, 0.0145), big = rivet(THREE, 0.021);
    for (const [y, w, m] of [[0.6, 0.042, S.plate], [1.3, 0.045, S.plate]]) {
      const r0 = K.r(y - w), r1 = K.r(y + w); hull.add(spin(THREE, [[r0 + 0.002, y - w], [r0 + 0.017, y - w * 0.9], [r1 + 0.017, y + w * 0.9], [r1 + 0.002, y + w]], { seg: 72, tile: 0.5 }), m);
      for (let i = 0; i < 40; i++) hull.addM(rv, S.steel, K.m((i + 0.5) / 40 * TAU, y, 0.018));
    }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; if (Math.cos(a) > 0.7) continue; hull.add(wire(THREE, [0.66, 0.78, 0.9, 1.02, 1.14, 1.25].map((y) => { const r = K.r(y) + 0.002; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), 0.009, 22, 6), S.edge); for (const s of TWO) for (let k = 0; k < 6; k++) hull.addM(rv, S.steel, K.m(a + s * 0.05, 0.71 + k * 0.1, 0.001)); }
    // The painted waist band with the number on it, scuffed.
    hull.add(spin(THREE, [[1.0595, 0.94], [1.0635, 0.945], [1.063, 1.0], [1.0585, 1.005]], { a0: 0.98, a1: TAU - 0.98, seg: 54 }), paint);
    for (const s of TWO) { const m = K.m(s * 1.5, 1.13, 0.012); hull.addM(new THREE.PlaneGeometry(0.4, 0.11).rotateY(Math.PI / 2), L.decal('mgx a no' + team, W.decalText(team ? 'EX-07' : 'EX-04', '#f1e9d6', 256, 72)), m); }
    // The face. A cast mask with a snarl cut in it, eight square teeth above and below.
    const mask = (a0, a1, y0, y1, t, m) => hull.add(spin(THREE, [[K.r(y0) + 0.001, y0], [K.r(y0) + t, y0 + 0.012], ...[0.25, 0.5, 0.75].map((u) => [K.r(lerp(y0, y1, u)) + t, lerp(y0, y1, u)]), [K.r(y1) + t, y1 - 0.012], [K.r(y1) + 0.001, y1]], { a0, a1, seg: Math.max(4, Math.round(Math.abs(a1 - a0) * 18)) }), m);
    mask(-0.62, 0.62, 0.665, 0.955, 0.012, S.hole);
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.13, smile = Math.abs(i - 4) / 4, h = 0.125 - 0.03 * smile, lift = 0.05 * smile * smile;
      const tooth = chipOut(THREE, [[-0.057, -h / 2 + 0.012], [-0.045, -h / 2], [0.045, -h / 2], [0.057, -h / 2 + 0.012], [0.054, h / 2 - 0.018], [0.034, h / 2], [-0.034, h / 2], [-0.054, h / 2 - 0.018]], 0.034, 0.007);
      hull.addM(tooth, S.steel, K.m(a, 0.741 + lift, 0.008)); hull.addM(tooth, S.steel, K.m(a, 0.876 + lift * 0.85, 0.008, Math.PI));
    }
    // Lips and cheeks round it, bolted on.
    const lip = (pts, r) => hull.add(wire(THREE, pts.map(([a, y, o]) => { const q = K.r(y) + (o || 0.02); return [Math.cos(a) * q, y, Math.sin(a) * q]; }), r, 48, 10), S.plate);
    lip([[-0.68, 0.86], [-0.6, 0.72], [-0.4, 0.665], [-0.15, 0.648], [0.15, 0.648], [0.4, 0.665], [0.6, 0.72], [0.68, 0.86]], 0.026); lip([[-0.69, 0.85], [-0.62, 0.965], [-0.4, 0.985], [-0.15, 0.963], [0, 0.955], [0.15, 0.963], [0.4, 0.985], [0.62, 0.965], [0.69, 0.85]], 0.026);
    for (const s of TWO) for (const [a, y] of [[0.74, 0.8], [0.76, 0.92]]) hull.addM(big, S.brass, K.m(s * a, y, 0.004));
    // Lamps for eyes, in deep cups, under one heavy brow that dips in the middle.
    for (const s of TWO) {
      const m = K.m(s * 0.33, 1.115, 0, 0, true), at = (x, y, z) => m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
      hull.addM(latheX(THREE, [[-0.05, 0.118], [0.05, 0.118], [0.066, 0.112], [0.07, 0.1], [0.062, 0.094], [0.03, 0.09]], 34), S.plate, m); hull.addM(latheX(THREE, [[0.03, 0.09], [0.012, 0.05], [0.008, 0]].reverse(), 30), S.steel, m);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; hull.addM(nut(THREE, 0.0095, 0.009), S.steel, at(0.066, Math.cos(a) * 0.105, Math.sin(a) * 0.105)); }
    }
    const brow = (s) => { const g = extrudeZ(THREE, [[0, 0], [0.1, 0.012], [0.115, 0.034], [0.085, 0.052], [0, 0.056]], -0.19, 0.19, 0.008); const m = K.m(s * 0.33, 1.172, -0.012, -s * 0.36, true); hull.addM(g, S.plate, m); for (const z of [-0.13, 0, 0.13]) hull.addM(big, S.brass, m.clone().multiply(new THREE.Matrix4().makeTranslation(0.09, 0.05, z)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2 - 0.3))); }; brow(-1); brow(1);
    // The nose: an anvil's horn.
    hull.addM(latheX(THREE, [[-0.03, 0.05], [0.02, 0.048], [0.06, 0.036], [0.105, 0.018], [0.12, 0]], 20), S.plate, K.m(0, 1.045, 0, 0, true));
    // Behind: engine box with a grille, two stacks, a towing hook.
    const back = new Part(kit); hull.addM(chipOut(THREE, [[-0.26, -0.2], [0.26, -0.2], [0.31, -0.1], [0.31, 0.12], [0.24, 0.2], [-0.24, 0.2], [-0.31, 0.12], [-0.31, -0.1]], 0.12, 0.016), S.plate, K.m(Math.PI, 0.95, -0.03, 0, true));
    for (let i = 0; i < 6; i++) hull.addM(box(THREE, 0.012, 0.018, 0.42), S.dark, K.m(Math.PI, 0.83 + i * 0.042, 0.098, 0, true)); void back;
    for (const s of TWO) { hull.add(wire(THREE, [[-1.02, 0.86, s * 0.36], [-1.16, 0.9, s * 0.4], [-1.2, 1.06, s * 0.41], [-1.22, 1.33, s * 0.42]], 0.052, 26, 14), S.copper); hull.add(latheX(THREE, [[-0.05, 0.056], [0.03, 0.064], [0.075, 0.07], [0.08, 0.062], [0.0, 0.048]], 20), S.plate, -1.222, 1.36, s * 0.42, 0, 0, Math.PI / 2 + 0.05); hull.add(new THREE.CircleGeometry(0.05, 18), S.hole, -1.222, 1.37, s * 0.42, -Math.PI / 2, 0, 0); for (const y of [1.0, 1.2]) hull.add(new THREE.TorusGeometry(0.056, 0.009, 7, 20), S.dark, -1.195 - (y - 1) * 0.08, y, s * 0.412, Math.PI / 2, 0, 0); }
    // Handles on the rim to climb in by.
    for (const a of [Math.PI / 2 + 0.35, -Math.PI / 2 - 0.35]) { const q = (o, y, da) => { const r = K.r(y) + o; return [Math.cos(a + da) * r, y, Math.sin(a + da) * r]; }; hull.add(wire(THREE, [q(0, 1.2, -0.13), q(0.07, 1.2, -0.12), q(0.075, 1.2, 0), q(0.07, 1.2, 0.12), q(0, 1.2, 0.13)], 0.013, 26, 8), S.brass); hull.add(wire(THREE, [q(0, 0.72, -0.13), q(0.09, 0.71, -0.12), q(0.095, 0.71, 0), q(0.09, 0.71, 0.12), q(0, 0.72, 0.13)], 0.015, 26, 8), S.plate); }

    // Six barrels in three plates, a motor behind them, a drum of rounds on the left.
    const hot = hotMetal(L, 'anvil', { color: 0x4a4e54 }), gun = new Part(kit), bar = new Part(kit);
    gun.add(latheX(THREE, [[-0.3, 0.02], [-0.3, 0.082], [-0.285, 0.094], [0.03, 0.094], [0.035, 0.108], [0.07, 0.108], [0.075, 0.094], [0.17, 0.094], [0.18, 0.086]], 40), S.plate); gun.add(latheX(THREE, [[-0.15, 0.0945], [-0.148, 0.101], [-0.09, 0.101], [-0.088, 0.0945]], 40), paint);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; gun.add(nut(THREE, 0.009, 0.01), S.steel, 0.07, Math.cos(a) * 0.1, Math.sin(a) * 0.1); }
    for (let i = 0; i < 7; i++) gun.add(latheX(THREE, [[-0.27 + i * 0.016, 0.0935], [-0.267 + i * 0.016, 0.1], [-0.262 + i * 0.016, 0.1], [-0.259 + i * 0.016, 0.0935]], 36), S.dark);
    gun.add(box(THREE, 0.34, 0.03, 0.09), S.plate, -0.04, 0.098, 0); gun.add(box(THREE, 0.2, 0.06, 0.12), S.dark, -0.06, -0.1, 0);
    spade(gun, S, { arm: S.steel, grip: S.hide, trigger: S.brass }); sights(gun, S, { web: S.dark, top: 0.1 }); gauge(gun, S, { trim: S.brass }, -0.3, 0.125, 0); gun.add(box(THREE, 0.03, 0.05, 0.05), S.plate, -0.29, 0.08, 0);
    const D = [-0.03, -0.01, -0.3];
    gun.add(cylZ(THREE, 0.17, 0.2, 40), S.plate, ...D); for (const z of [-0.105, 0.105]) { gun.add(new THREE.TorusGeometry(0.163, 0.013, 8, 40), S.steel, D[0], D[1], D[2] + z); } gun.add(cylZ(THREE, 0.05, 0.225, 20), S.brass, ...D); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; gun.add(box(THREE, 0.1, 0.018, 0.01), S.dark, D[0] + Math.cos(a) * 0.1, D[1] + Math.sin(a) * 0.1, D[2] - 0.103, 0, 0, a); }
    gun.add(new THREE.TorusGeometry(0.171, 0.005, 6, 40), paint, D[0], D[1], D[2]); gun.rod([-0.03, -0.01, -0.2], [-0.03, -0.01, -0.09], 0.032, S.dark, 14);
    // The belt over the top from drum to breech, brass showing.
    for (let i = 0; i < 9; i++) { const t = i / 8, a = Math.PI * (0.92 - 0.72 * t), y = Math.sin(a) * 0.13 + 0.055, z = -0.185 + Math.cos(a) * 0.115; gun.add(cylX(THREE, 0.0125, 0.0125, 0.075, 10), S.brass, 0.0, y, z); gun.add(cylX(THREE, 0.0095, 0.002, 0.03, 10), S.copper, 0.052, y, z); gun.add(box(THREE, 0.02, 0.026, 0.02), S.dark, -0.008, y, z, -a, 0, 0); }
    // Two shields, cut low so you look over them.
    for (const s of TWO) { gun.add(extrudeZ(THREE, [[0, -0.16], [0.17, -0.13], [0.24, 0.02], [0.2, 0.17], [0.05, 0.215], [0, 0.17]], -0.007, 0.007, 0.003), S.plate, 0.135, 0, s * 0.15, 0, s > 0 ? -Math.PI / 2 + 0.24 : Math.PI / 2 - 0.24, 0); gun.rod([0.12, 0.0, s * 0.09], [0.15, 0.0, s * 0.22], 0.012, S.dark, 8); for (const y of [-0.08, 0.04, 0.13]) gun.add(rv, S.steel, 0.134 - 0.03, y, s * 0.27, 0, Math.PI, 0); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, y = Math.cos(a) * 0.05, z = Math.sin(a) * 0.05; bar.add(latheX(THREE, [[0.1, 0.0185], [0.55, 0.0175], [0.56, 0.015], [1.0, 0.0145]], 14), S.dark, 0, y, z); bar.add(latheX(THREE, [[1.0, 0.0145], [1.25, 0.0145], [1.255, 0.0185], [1.39, 0.0185], [1.4, 0.0155], [1.4, 0.0105], [1.36, 0.0095]], 16), hot, 0, y, z); bar.add(new THREE.CircleGeometry(0.0102, 12), S.hole, 1.368, y, z, 0, Math.PI / 2, 0); }
    for (const [x, t] of [[0.2, 0.03], [0.62, 0.02], [1.02, 0.02], [1.27, 0.026]]) { bar.add(latheX(THREE, [[x, 0.02], [x, 0.071], [x + 0.004, 0.076], [x + t - 0.004, 0.076], [x + t, 0.071], [x + t, 0.02]], 30), x > 1.2 ? hot : S.plate); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; bar.add(nut(THREE, 0.0075, 0.008), S.steel, x + t, Math.cos(a) * 0.06, Math.sin(a) * 0.06); } }
    bar.add(cylX(THREE, 0.022, 0.022, 1.0, 14), S.dark, 0.66, 0, 0);
    return { hull, gun, bar, hot, lamp: { mat: lampGlass, at: TWO.map((s) => [K.m(s * 0.33, 1.115, 0.034, 0, true), 0.088]), pupil: S.dark }, fan: { blade: S.plate, hub: S.brass, blades: 7 }, carr: { shoe: S.plate, cheek: S.steel, trim: S.brass }, exhaust: TWO.map((s) => [-1.225, 1.4, s * 0.42]), pods: { shell: S.plate, band: paint, blade: S.dark } };
  }

  // ---------- 1: Black Forge ----------
  const FORGE = [[0.62, 0.42], [0.86, 0.52], [1.06, 0.72], [1.1, 0.98], [1.0, 1.26], [0.9, 1.415]];
  function blackForge(kit, S, team) {
    const { THREE } = kit, L = S.L, T = W.teamOf(team), paint = L.flat(W.hexNum(T.main), 0.5, 0.15), hull = new Part(kit), n = 10, off = Math.PI / n;
    const ember = L.light(0xff6a1e), core = L.light(0xffc45a);
    // Flat faces: the middle of one looks ahead. A face's own distance is less than its corners'.
    const flatK = Math.cos(off), K = skin(THREE, FORGE.map(([r, y]) => [r * flatK, y]));
    // Fire in the seams, plates over it.
    hull.add(spin(THREE, FORGE.map(([r, y]) => [r - 0.03, y]), { sides: n, a0: -off, a1: TAU - off }), ember);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU;
      for (let j = 0; j + 1 < FORGE.length; j++) {
        const [r0, y0] = FORGE[j], [r1, y1] = FORGE[j + 1], g = 0.011, h = Math.hypot(r1 - r0, y1 - y0), w0 = Math.tan(off) * r0 * flatK - g, w1 = Math.tan(off) * r1 * flatK - g, c = Math.min(0.045, w1 * 0.2);
        const up = h - g * 2, m = new THREE.Matrix4().makeRotationY(-a).multiply(new THREE.Matrix4().makeTranslation(r0 * flatK, y0, 0)).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2((r0 - r1) * flatK, y1 - y0)));
        if (i === 0 && j === 2) continue;
        hull.addM(chipOut(THREE, [[-w0 + c * 0.4, g], [w0 - c * 0.4, g], [w1 + (w0 - w1) * 0.1, up - c], [w1 - c, up], [-w1 + c, up], [-w1 - (w0 - w1) * 0.1, up - c]], 0.03, 0.01), S.forge, m);
        if (j === 1 || j === 3) for (const s of TWO) hull.addM(nut(THREE, 0.018, 0.014), S.edge, m.clone().multiply(new THREE.Matrix4().makeTranslation(0.03, h * 0.78, s * (w1 - 0.045))));
      }
      // A spike of raw steel on every second corner of the waist.
      const b = a + off; if (i % 2 === 0 && Math.cos(b) < 0.75) { const m = new THREE.Matrix4().makeRotationY(-b).multiply(new THREE.Matrix4().makeTranslation(1.085, 0.975, 0)); hull.addM(latheX(THREE, [[-0.03, 0.052], [0.012, 0.05], [0.02, 0.036], [0.15, 0]], 4), S.edge, m); }
    }
    tub(hull, S, { pad: S.black, trim: S.edge, race: S.forge, bolt: S.edge }); duct(hull, S, { duct: S.forge, band: paint }); legs(hull, S, { foot: S.forge });
    // The mask: a furnace door with bars, slits for eyes and a wedge of a brow.
    const F = (y, o) => K.m(0, y, o || 0, 0, true);
    hull.addM(chipOut(THREE, [[-0.33, -0.16], [-0.22, -0.2], [0.22, -0.2], [0.33, -0.16], [0.3, 0.05], [0.12, 0.012], [-0.12, 0.012], [-0.3, 0.05]], 0.012, 0), core, F(0.86, 0.004));
    for (let i = 0; i < 8; i++) { const z = (i - 3.5) * 0.078, h = 0.2 - Math.abs(i - 3.5) * 0.008; hull.addM(chipOut(THREE, [[-0.021, -h / 2], [0.021, -h / 2], [0.027, h / 2 - 0.04], [0, h / 2 + 0.026], [-0.027, h / 2 - 0.04]], 0.05, 0.009), S.edge, new THREE.Matrix4().makeTranslation(0.0, 0.0, z).premultiply(F(0.775 + Math.abs(i - 3.5) * 0.012, 0.014))); hull.addM(chipOut(THREE, [[-0.022, 0.09], [0.022, 0.09], [0.024, 0.03], [0, -0.028], [-0.024, 0.03]], 0.044, 0.008), S.forge, new THREE.Matrix4().makeTranslation(0, 0, z + 0.039).premultiply(F(0.84 + Math.abs(i - 3) * 0.008, 0.012))); }
    hull.addM(chipOut(THREE, [[-0.4, -0.05], [-0.3, -0.088], [0.3, -0.088], [0.4, -0.05], [0.37, 0.0], [0.25, -0.038], [-0.25, -0.038], [-0.37, 0.0]], 0.085, 0.012), S.forge, F(0.735, 0)); for (const s of TWO) for (const z of [0.12, 0.27]) hull.addM(nut(THREE, 0.017, 0.012), S.edge, new THREE.Matrix4().makeTranslation(0, 0, s * z).premultiply(F(0.671, 0.085)));
    // Brow in one piece, folded down the middle, over two burning slits.
    for (const s of TWO) {
      hull.addM(chipOut(THREE, [[0.045 * s, -0.02], [0.33 * s, 0.075], [0.31 * s, 0.105], [0.06 * s, 0.03]], 0.02, 0), core, F(1.055, 0.004));
      hull.addM(chipOut(THREE, [[0, 0.0], [0.38 * s, 0.128], [0.44 * s, 0.24], [0.2 * s, 0.2], [0, 0.17]], 0.1, 0.014), S.forge, F(1.075, -0.02)); hull.addM(chipOut(THREE, [[0.02 * s, 0.012], [0.35 * s, 0.123], [0.36 * s, 0.142], [0.02 * s, 0.035]], 0.02, 0.004), S.edge, F(1.07, 0.078));
      hull.addM(chipOut(THREE, [[0.05 * s, -0.03], [0.31 * s, 0.035], [0.36 * s, -0.06], [0.33 * s, -0.12], [0.16 * s, -0.09]], 0.055, 0.012), S.forge, F(1.018, 0));
      // Horns: ridged, black at the root, bright at the point.
      const path = [[0.46, 1.3, 0.76], [0.55, 1.36, 0.96], [0.71, 1.43, 1.09], [0.93, 1.5, 1.1], [1.12, 1.63, 1.0]].map(([x, y, z]) => new THREE.Vector3(x, y, z * s)), cv = new THREE.CatmullRomCurve3(path, false, 'centripetal'), N = 24, R = [], tip = [];
      const fr = cv.computeFrenetFrames(N, false);
      for (let i = 0; i <= N; i++) { const t = i / N, q = cv.getPointAt(t), r = 0.088 * Math.pow(1 - t, 0.75) * (1 + 0.1 * Math.cos(i * Math.PI)) + 0.002, ring = []; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, c = Math.cos(a) * r, e = Math.sin(a) * r; ring.push([q.x + fr.normals[i].x * c + fr.binormals[i].x * e, q.y + fr.normals[i].y * c + fr.binormals[i].y * e, q.z + fr.normals[i].z * c + fr.binormals[i].z * e]); } (i <= 15 ? R : tip).push(ring); if (i === 15) tip.push(ring); }
      hull.add(W.loft(THREE, R, { caps: 'start' }), S.forge); hull.add(W.loft(THREE, tip, { caps: 'end' }), S.edge); hull.add(new THREE.TorusGeometry(0.098, 0.018, 8, 20), S.edge, 0.475, 1.31, s * 0.79, 0.25, s * 0.42, 0);
      hull.addM(new THREE.PlaneGeometry(0.3, 0.11).rotateY(Math.PI / 2), L.decal('mgx f no' + team, W.decalText(team ? 'F-66' : 'F-13', '#d9d2c4', 256, 96)), K.m(s * TAU / n * 2, 1.12, 0.034));
      hull.addM(chipOut(THREE, [[-0.1, -0.07], [0.02, -0.07], [0.1, 0.07], [-0.02, 0.07]], 0.006, 0), paint, K.m(s * TAU / n * 3, 1.12, 0.03)); hull.addM(chipOut(THREE, [[-0.1, -0.07], [0.02, -0.07], [0.1, 0.07], [-0.02, 0.07]], 0.006, 0), paint, K.m(s * TAU / n * 2, 0.85, 0.03));
    }
    // Behind: a chimney hood with glowing slots and three pipes, a hammer hung on its hooks.
    const B = (y, o) => K.m(Math.PI, y, o || 0, 0, true);
    hull.addM(chipOut(THREE, [[-0.3, -0.24], [0.3, -0.24], [0.34, 0.05], [0.24, 0.26], [-0.24, 0.26], [-0.34, 0.05]], 0.13, 0.02), S.forge, B(0.98, -0.02)); for (let i = 0; i < 5; i++) { hull.addM(box(THREE, 0.01, 0.018, 0.36 - i * 0.03), ember, B(0.85 + i * 0.055, 0.108)); hull.addM(box(THREE, 0.034, 0.014, 0.4 - i * 0.03), S.edge, B(0.872 + i * 0.055, 0.114)); }
    for (const z of [-0.16, 0, 0.16]) { hull.add(latheX(THREE, [[0, 0.05], [0.22 + (z ? 0 : 0.07), 0.05], [0.225 + (z ? 0 : 0.07), 0.062], [0.26 + (z ? 0 : 0.07), 0.062], [0.262 + (z ? 0 : 0.07), 0.045], [0.2, 0.04]], 8), S.forge, -1.13, 1.2, z, 0, 0, Math.PI / 2 + 0.16); hull.add(new THREE.CircleGeometry(0.043, 8), ember, -1.165 - (z ? 0 : 0.012), 1.415 + (z ? 0 : 0.07), z, -Math.PI / 2, 0, 0); }

    // Two heavy barrels in slotted square jackets, side by side, breech like a safe.
    const hot = hotMetal(L, 'forge', { color: 0x3b3d45 }), gun = new Part(kit), P = [0.066, -0.066];
    gun.add(W.block(THREE, [[-0.3, 0.085, 0.11], [-0.27, 0.105, 0.135], [0.17, 0.105, 0.135], [0.21, 0.08, 0.115]].map(([x, h, w]) => { const c = 0.03; return [[x, -h + c, -w], [x, -h, -w + c], [x, -h, w - c], [x, -h + c, w], [x, h - c, w], [x, h, w - c], [x, h, -w + c], [x, h - c, -w]]; })), S.forge);
    gun.add(box(THREE, 0.26, 0.03, 0.12), S.edge, -0.05, 0.108, 0); for (const s of TWO) { for (let i = 0; i < 4; i++) gun.add(box(THREE, 0.03, 0.1, 0.006), ember, -0.17 + i * 0.055, 0, s * 0.134); for (let i = 0; i < 5; i++) gun.add(box(THREE, 0.014, 0.12, 0.02), S.edge, -0.197 + i * 0.055, 0, s * 0.135); for (const [x, y] of [[-0.25, 0.07], [-0.25, -0.07], [0.13, 0.07], [0.13, -0.07]]) gun.add(cylZ(THREE, 0.013, 0.012, 6), S.edge, x, y, s * 0.139); }
    for (const z of P) {
      // The jacket: eight bars between square frames, the barrel glowing between them.
      for (const u of TWO) for (const v of TWO) gun.add(box(THREE, 0.78, 0.018, 0.018), S.forge, 0.58, u * 0.045, z + v * 0.045);
      for (let i = 0; i < 9; i++) { const x = 0.21 + i * 0.094; for (const u of TWO) { gun.add(box(THREE, 0.024, 0.02, 0.108), i % 4 ? S.forge : S.edge, x, u * 0.045, z); gun.add(box(THREE, 0.024, 0.108, 0.02), i % 4 ? S.forge : S.edge, x, 0, z + u * 0.045); } }
      gun.add(latheX(THREE, [[0.18, 0.032], [0.6, 0.03], [1.02, 0.026], [1.2, 0.026]], 18), hot, 0, 0, z);
      gun.add(latheX(THREE, [[1.19, 0.028], [1.2, 0.044], [1.215, 0.048], [1.385, 0.048], [1.4, 0.04], [1.4, 0.021], [1.35, 0.02]], 8), hot, 0, 0, z); gun.add(new THREE.CircleGeometry(0.021, 12), S.hole, 1.36, 0, z, 0, Math.PI / 2, 0); for (const x of [1.25, 1.3, 1.35]) gun.add(box(THREE, 0.018, 0.03, 0.104), S.hole, x, 0, z);
    }
    gun.add(box(THREE, 0.05, 0.05, 0.19), S.edge, 1.0, 0, 0); spade(gun, S, { arm: S.edge, grip: S.black, trigger: L.flat(0xb8401c, 0.5, 0.2) }); sights(gun, S, { web: S.edge, top: 0.11 }); gauge(gun, S, { trim: S.edge }, -0.3, 0.135, 0); gun.add(box(THREE, 0.04, 0.06, 0.05), S.forge, -0.285, 0.09, 0);
    // A box of rounds on each side, a chain over the top of each.
    for (const s of TWO) { gun.add(box(THREE, 0.25, 0.2, 0.14), S.forge, -0.05, -0.06, s * 0.285); gun.add(box(THREE, 0.262, 0.018, 0.152), S.edge, -0.05, 0.045, s * 0.285); gun.add(box(THREE, 0.262, 0.018, 0.152), S.edge, -0.05, -0.13, s * 0.285); gun.add(chipOut(THREE, [[-0.05, -0.035], [0.01, -0.035], [0.05, 0.035], [-0.01, 0.035]], 0.004), paint, -0.05, -0.045, s * 0.355, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0); for (let i = 0; i < 6; i++) { const a = Math.PI * (i / 5), y = Math.sin(a) * 0.055 + 0.055, z = s * (0.205 + Math.cos(a) * 0.075); gun.add(cylX(THREE, 0.014, 0.014, 0.085, 10), S.brass, -0.02, y, z); gun.add(cylX(THREE, 0.011, 0.002, 0.034, 10), S.dark, 0.04, y, z); } }
    // Two blades of armour either side of the barrels.
    for (const s of TWO) { gun.add(extrudeZ(THREE, [[0, -0.15], [0.12, -0.2], [0.27, -0.06], [0.33, 0.21], [0.2, 0.13], [0, 0.15]], -0.012, 0.012, 0.005), S.forge, 0.175, 0, s * 0.135, 0, s > 0 ? -Math.PI / 2 + 0.38 : Math.PI / 2 - 0.38, 0); gun.rod([0.12, -0.02, s * 0.12], [0.13, -0.02, s * 0.3], 0.014, S.edge, 8); }
    const slits = TWO.map((s) => [new THREE.Matrix4().makeTranslation(0, 0.045, s * 0.19).premultiply(F(1.055, 0.03)), 0.028]);
    return { hull, gun, bar: null, hot, twin: P, lamp: { mat: ember, at: slits, pupil: null, small: true }, fan: { blade: S.edge, hub: S.forge, blades: 5 }, carr: { shoe: S.forge, cheek: S.forge, trim: S.edge }, exhaust: [-0.16, 0, 0.16].map((z) => [-1.17, 1.45, z]), pods: { shell: S.forge, band: paint, blade: S.edge, sides: 8 }, embers: [ember, core] };
  }

  // ---------- 2: Chrome Maw ----------
  const MAW = [[0.62, 0.42], [0.78, 0.47], [0.93, 0.58], [1.02, 0.74], [1.05, 0.92], [1.03, 1.09], [0.975, 1.24], [0.905, 1.36], [0.875, 1.415]];
  function chromeMaw(kit, S, team) {
    const { THREE } = kit, L = S.L, T = W.teamOf(team), paint = L.flat(W.hexNum(T.main), 0.32, 0.25), hull = new Part(kit), jaw = new Part(kit), K = skin(THREE, MAW);
    const gum = L.flat(0x8e1712, 0.42, 0.05), dark = L.flat(0x240605, 0.8, 0), ivory = L.flat(0xf2ead2, 0.3, 0.05);
    const A = 0.74, U = 0.885, B0 = 0.6;
    // The bowl, with the mouth left open: whole above and behind, the rest is jaw.
    const cut = (y0, y1) => { const o = [[K.r(y0), y0]]; for (const [r, y] of MAW) if (y > y0 + 0.004 && y < y1 - 0.004) o.push([r, y]); o.push([K.r(y1), y1]); return o; };
    hull.add(spin(THREE, cut(0.42, 1.415), { a0: A, a1: TAU - A, seg: 60 }), S.chrome); hull.add(spin(THREE, cut(U + 0.03, 1.415), { a0: -A, a1: A, seg: 22 }), S.chrome); hull.add(spin(THREE, cut(0.42, 0.5), { a0: -A, a1: A, seg: 22 }), S.chrome);
    // Inside the mouth: red, then dark.
    hull.add(spin(THREE, [[0.99, 0.55], [0.86, 0.6], [0.8, 0.75], [0.86, 0.9], [1.0, 0.93]].map(([r, y]) => [r * 0.97, y]), { a0: -A, a1: A, seg: 22 }), gum); hull.add(spin(THREE, [[0.79, 0.62], [0.775, 0.75], [0.79, 0.88]], { a0: -0.4, a1: 0.4, seg: 12 }), dark);
    for (const s of TWO) hull.addM(box(THREE, 0.2, 0.4, 0.012), gum, new THREE.Matrix4().makeRotationY(-s * A).multiply(new THREE.Matrix4().makeTranslation(0.92, 0.73, 0)));
    // The snout stands out over it, with a row of shark's teeth, the longest at the corners.
    const lipR = (a) => K.r(0.92) + 0.03 + 0.09 * Math.pow(Math.cos(a / A * Math.PI / 2), 1.2), up = (a, y, o) => [Math.cos(a) * (lipR(a) + (o || 0)), y, Math.sin(a) * (lipR(a) + (o || 0))], span = (f, n) => Array.from({ length: n + 1 }, (_, i) => f(-A + (i / n) * 2 * A));
    const arch = (a) => 0.045 * Math.pow(Math.abs(a) / A, 2);
    hull.add(W.loft(THREE, [[U + 0.0, -0.05], [U - 0.012, 0.0], [U + 0.02, 0.022], [U + 0.09, 0.0], [U + 0.16, -0.075]].map(([y, o]) => span((a) => up(a, y + arch(a) * (y < U + 0.1 ? 1 : 0.3), Math.min(o, o < 0 && y > U + 0.1 ? K.r(U + 0.16) - lipR(a) + 0.003 : o)), 26)), { open: true }), S.chrome);
    const tooth = (h, w) => { const g = new THREE.ConeGeometry(w, h, 4, 1); g.rotateY(Math.PI / 4); g.scale(0.5, 1, 1); return g; };
    for (let i = 0; i < 12; i++) { const a = (i - 5.5) / 5.5 * (A - 0.07), e = Math.abs(i - 5.5) / 5.5, h = 0.1 + 0.05 * (e > 0.6 && e < 0.95 ? 1 : 0.2), q = up(a, U + arch(a) - h / 2 + 0.006, -0.022); hull.add(tooth(h, 0.052), ivory, q[0], q[1], q[2], Math.PI, a, 0); }
    // A brass line along the lip, nostrils, gills on the cheeks.
    hull.add(wire(THREE, span((a) => up(a, U + 0.012 + arch(a), 0.018), 20), 0.0085, 60, 7), S.brass); for (const s of TWO) { hull.add(new THREE.SphereGeometry(0.026, 14, 8), S.hole, ...up(s * 0.13, U + 0.105, -0.018), 0, -s * 0.13, 0.5, 0.7, 0.55, 1.2); for (let i = 0; i < 4; i++) { const a = s * (0.98 + i * 0.105), g = wire(THREE, [0.74, 0.84, 0.95, 1.05].map((y, k) => { const r = K.r(y) + 0.004, b = a + s * 0.03 * Math.sin(k); return [Math.cos(b) * r, y, Math.sin(b) * r]; }), 0.0135, 16, 7); hull.add(g, S.hole); hull.add(wire(THREE, [0.735, 0.84, 0.95, 1.055].map((y, k) => { const r = K.r(y) + 0.004, b = a + s * (0.03 * Math.sin(k) + 0.02); return [Math.cos(b) * r, y, Math.sin(b) * r]; }), 0.007, 16, 7), S.brass); } }
    // The jaw hangs on a hinge at the cheeks (0.68 back from the lip) and carries its own teeth.
    const J = [0.52, 0.66]; const jr = (a) => K.r(0.66) + 0.07 * Math.cos(a / A * Math.PI / 2), low = (a, y, o) => [Math.cos(a) * (jr(a) + o) - J[0], y - J[1], Math.sin(a) * (jr(a) + o)];
    jaw.add(W.loft(THREE, [[0.735, -0.03], [0.745, 0.0], [0.7, 0.028], [0.6, 0.0], [0.52, -0.1], [0.47, -0.24]].map(([y, o]) => span((a) => low(a, y + 0.06 * Math.pow(Math.abs(a) / A, 2) * (y > 0.6 ? 1 : 0), o), 24)), { open: true }), S.chrome); jaw.add(W.loft(THREE, [[0.735, -0.03], [0.63, -0.08], [0.56, -0.24]].map(([y, o]) => span((a) => low(a, y + 0.06 * Math.pow(Math.abs(a) / A, 2), o), 20)), { open: true }), gum);
    const line = wire(THREE, span((a) => low(a, 0.732 + 0.06 * Math.pow(Math.abs(a) / A, 2), 0.021), 20), 0.0085, 60, 7); jaw.add(line, S.brass);
    for (let i = 0; i < 11; i++) { const a = (i - 5) / 5 * (A - 0.1), h = i % 5 ? 0.095 : 0.12, q = low(a, 0.738 + 0.06 * Math.pow(Math.abs(a) / A, 2) + h / 2 - 0.008, -0.022); jaw.add(tooth(h, 0.05), ivory, q[0], q[1], q[2], 0, -a, 0); }
    tub(hull, S, { pad: S.hide, trim: S.brass, race: S.satin, bolt: S.brass }); duct(hull, S, { duct: S.satin, band: paint }); legs(hull, S, { foot: S.satin });
    // Speed lines in brass and one broad stripe in the owner's colour; pipes low along the sides, five a side.
    hull.add(spin(THREE, [[1.0135, 1.13], [1.0155, 1.135], [0.9965, 1.185], [0.9945, 1.19]], { a0: 0.8, a1: TAU - 0.8, seg: 60 }), paint); for (const y of [1.118, 1.202]) hull.add(spin(THREE, [[K.r(y - 0.006) + 0.001, y - 0.006], [K.r(y) + 0.006, y], [K.r(y + 0.006) + 0.001, y + 0.006]], { a0: 0.8, a1: TAU - 0.8, seg: 60 }), S.brass);
    for (const s of TWO) for (let i = 0; i < 5; i++) { const a = 1.62 + i * 0.13, q = (a, y, o) => [Math.cos(a) * (K.r(y) + o), y, s * Math.sin(a) * (K.r(y) + o)]; hull.add(wire(THREE, [q(a, 0.86, -0.02), q(a + 0.01, 0.84, 0.06), q(a + 0.1, 0.7, 0.085), q(a + 0.34, 0.6, 0.1), [-1.12 - i * 0.012, 0.56 + i * 0.016, s * (0.62 - i * 0.075)], [-1.3, 0.6 + i * 0.03, s * (0.6 - i * 0.075)]], 0.027, 40, 10), i % 2 ? S.brass : S.chrome); }
    // Three fins at the tail, swept like the wings of an old car, lamps in their tips.
    const fin = (h, l) => W.loft(THREE, [[0, 1, 0.045], [0.35, 0.78, 0.034], [0.75, 0.46, 0.02], [1, 0.26, 0.008]].map(([t, c, w]) => { const x = -0.02 - t * t * 0.34, y = t * h, e = l * c; return [[x, y, 0], [x - e * 0.3, y, w], [x - e * 0.75, y, w * 0.8], [x - e, y, 0], [x - e * 0.75, y, -w * 0.8], [x - e * 0.3, y, -w]]; }), { caps: true });
    hull.add(fin(0.5, 0.42), S.chrome, -0.72, 1.12, 0); for (const s of TWO) hull.add(fin(0.4, 0.4), S.chrome, -0.6, 1.02, s * 0.62, s * 0.62, 0, 0); hull.add(new THREE.SphereGeometry(0.022, 12, 8), L.light(0xff3a24), -1.18, 1.61, 0); for (const s of TWO) hull.add(new THREE.SphereGeometry(0.02, 12, 8), L.light(0xff3a24), -1.05, 1.335, s * 0.86);
    // Slanted lamps under chrome lids.
    const eyeAt = TWO.map((s) => K.m(s * 0.4, 1.135, 0.0, 0, true));
    TWO.forEach((s, i) => { const m = eyeAt[i]; hull.addM(latheX(THREE, [[-0.06, 0.098], [0.03, 0.105], [0.048, 0.1], [0.05, 0.088], [0.025, 0.082]], 34), S.brass, m); hull.addM(latheX(THREE, [[0.025, 0.082], [0.008, 0.04], [0.006, 0]].reverse(), 28), S.satin, m); const lid = new THREE.SphereGeometry(0.128, 28, 12, 0, TAU, 0, Math.PI / 2); hull.addM(lid, S.chrome, m.clone().multiply(new THREE.Matrix4().makeTranslation(-0.012, 0.03, 0)).multiply(new THREE.Matrix4().makeRotationX(s * 0.42)).multiply(new THREE.Matrix4().makeRotationZ(-0.24))); });
    hull.addM(new THREE.PlaneGeometry(0.34, 0.085).rotateY(Math.PI / 2), L.decal('mgx m no' + team, W.decalText(team ? 'NO. 9' : 'NO. 5', '#3a2608', 256, 64, { bridges: false })), K.m(2.35, 1.03, 0.008)); hull.addM(new THREE.PlaneGeometry(0.34, 0.085).rotateY(Math.PI / 2), L.decal('mgx m no' + team, W.decalText(team ? 'NO. 9' : 'NO. 5', '#3a2608', 256, 64, { bridges: false })), K.m(-2.35, 1.03, 0.008));

    // Four slim barrels in a square, each in a polished water jacket with brass rings; two flat pans of rounds.
    const hot = hotMetal(L, 'maw', { color: 0x9aa0a6, roughness: 0.2 }), gun = new Part(kit), Q = [[0.044, 0.05], [0.044, -0.05], [-0.044, 0.05], [-0.044, -0.05]];
    gun.add(latheX(THREE, [[-0.3, 0], [-0.3, 0.07], [-0.27, 0.1], [-0.05, 0.112], [0.12, 0.112], [0.2, 0.1], [0.215, 0.09], [0.215, 0]], 40), S.chrome); for (const x of [-0.235, 0.0, 0.17]) gun.add(new THREE.TorusGeometry(x < -0.1 ? 0.104 : x < 0.1 ? 0.1125 : 0.106, 0.008, 8, 40), S.brass, x, 0, 0, 0, Math.PI / 2, 0); gun.add(box(THREE, 0.24, 0.02, 0.07), S.satin, -0.03, 0.112, 0);
    for (const [y, z] of Q) { gun.add(latheX(THREE, [[0.2, 0.034], [0.215, 0.037], [0.9, 0.037], [0.915, 0.032]], 22), S.chrome, 0, y, z); for (const x of [0.25, 0.44, 0.63, 0.86]) gun.add(latheX(THREE, [[x, 0.037], [x + 0.003, 0.0415], [x + 0.017, 0.0415], [x + 0.02, 0.037]], 22), S.brass, 0, y, z); gun.add(latheX(THREE, [[0.9, 0.0175], [1.27, 0.0165], [1.275, 0.021], [1.33, 0.0235], [1.385, 0.032], [1.4, 0.032], [1.398, 0.024], [1.34, 0.0135]], 20), hot, 0, y, z); gun.add(new THREE.CircleGeometry(0.0145, 12), S.hole, 1.345, y, z, 0, Math.PI / 2, 0); }
    for (const x of [0.96, 1.22]) gun.add(W.loft(THREE, [[x, 1], [x + 0.022, 1]].map(([x]) => { const o = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = 0.072 + 0.02 * Math.cos(4 * (a - Math.PI / 4)); o.push([x, Math.cos(a) * r, Math.sin(a) * r]); } return o; }), { caps: true }), S.brass);
    // Water pipes looping back from the jackets.
    for (const s of TWO) gun.add(wire(THREE, [[0.82, 0.05, s * 0.085], [0.78, 0.095, s * 0.115], [0.5, 0.115, s * 0.125], [0.2, 0.11, s * 0.13], [0.06, 0.07, s * 0.12]], 0.0105, 40, 8), S.brass);
    for (const s of TWO) { gun.add(cylZ(THREE, 0.125, 0.07, 36), S.chrome, -0.02, 0.035, s * 0.215); gun.add(new THREE.TorusGeometry(0.125, 0.011, 8, 36), S.brass, -0.02, 0.035, s * 0.252); gun.add(cylZ(THREE, 0.034, 0.1, 16), S.brass, -0.02, 0.035, s * 0.215); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; gun.add(cylZ(THREE, 0.0105, 0.012, 10), S.brass, -0.02 + Math.cos(a) * 0.087, 0.035 + Math.sin(a) * 0.087, s * 0.252); } gun.rod([-0.02, 0.02, s * 0.1], [-0.02, 0.03, s * 0.19], 0.03, S.satin, 14); }
    spade(gun, S, { arm: S.brass, grip: S.hide, trigger: paint }); sights(gun, S, { web: S.brass, top: 0.11 }); gauge(gun, S, { trim: S.brass }, -0.3, 0.14, 0); gun.add(box(THREE, 0.03, 0.07, 0.04), S.satin, -0.285, 0.095, 0);
    // A fan of chrome feathers for a shield.
    for (const s of TWO) for (let i = 0; i < 4; i++) { const t = i / 3, w = lerp(-0.5, 0.85, t); gun.add(extrudeZ(THREE, [[0, -0.028], [0.2, -0.04], [0.28 - t * 0.03, 0], [0.2, 0.04], [0, 0.028]], -0.005, 0.005, 0.003), i % 2 ? S.brass : S.chrome, 0.16 + 0.007 * i, Math.sin(w) * 0.05, s * 0.1, s > 0 ? -w : w, s > 0 ? -Math.PI / 2 + 0.3 : Math.PI / 2 - 0.3, 0); }
    return { hull, gun, bar: null, jaw, jawAt: J, hot, quad: Q, lamp: { mat: L.light(0xfff0b8), at: eyeAt.map((m) => [m.clone().multiply(new THREE.Matrix4().makeTranslation(0.028, 0, 0)), 0.08]), pupil: S.hole, slit: true }, fan: { blade: S.brass, hub: S.chrome, blades: 9 }, carr: { shoe: S.satin, cheek: S.chrome, trim: S.brass }, exhaust: TWO.map((s) => [-1.34, 0.68, s * 0.45]), pods: { shell: S.chrome, band: paint, blade: S.brass } };
  }

  // ---------- put together ----------
  // A little ducted fan on a stub at each hip: it tips with the way the machine goes. Its own frame: the axle at 0.
  function pod(kit, S, o, s) {
    const { THREE } = kit, p = new Part(kit), g = { seg: 32, sides: o.sides, tile: 0.4 };
    p.add(spin(THREE, [[0.142, 0.07], [0.136, -0.02], [0.142, -0.085], [0.158, -0.1], [0.178, -0.075], [0.188, 0], [0.178, 0.07], [0.158, 0.09], [0.142, 0.07]], g), o.shell); p.add(spin(THREE, [[0.186, -0.022], [0.193, -0.018], [0.193, 0.018], [0.186, 0.022]], g), o.band);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; p.rod([0, -0.05, 0], [Math.cos(a) * 0.14, -0.05, Math.sin(a) * 0.14], 0.0075, S.dark, 6); }
    p.rod([0, 0, -s * 0.28], [0, 0, -s * 0.165], 0.032, o.shell, 12, 0.05); p.add(cylZ(THREE, 0.05, 0.03, 16), S.edge, 0, 0, -s * 0.2);
    return p;
  }
  function podFan(kit, S, o) {
    const { THREE } = kit, p = new Part(kit); p.add(spin(THREE, [[0, -0.035], [0.03, -0.025], [0.034, 0.02], [0, 0.045]], { seg: 14 }), o.shell);
    for (let i = 0; i < 5; i++) { const g = box(THREE, 0.1, 0.005, 0.042); g.rotateX(0.55); g.translate(0.08, 0, 0); p.add(g, o.blade, 0, 0, 0, 0, i / 5 * TAU, 0); }
    return p;
  }
  // The dirt of the yard, low on the hull.
  const dust = (x, y, z, out) => { const n = Math.sin(x * 9 + z * 5) * 0.5 + Math.sin(z * 17 - y * 11) * 0.3, k = clamp(sstep(0.62, 0.1, y + n * 0.05), 0, 1) * 0.5; out[0] = lerp(1, 0.72, k); out[1] = lerp(1, 0.64, k); out[2] = lerp(1, 0.54, k); };

  function build(kit, mk, team) {
    const { THREE } = kit, S = steels(kit), root = group(THREE, 'mgx'), D = [anvil, blackForge, chromeMaw][mk](kit, S, team);
    bake(D.hull, root, dust);
    const f = group(THREE, 'fan', 0, 0.3, 0); bake(fan(kit, S, D.fan), f, null); root.add(f);
    const blur = new THREE.Mesh(new THREE.CircleGeometry(0.58, 40), S.L.basic('mgx blur', { map: S.L.tex('vm-propdisc', 128, 128, W.paintPropDisc), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); blur.rotation.x = -Math.PI / 2; blur.position.y = 0.27; blur.name = 'blur'; root.add(blur);
    for (const s of TWO) { const g = group(THREE, s > 0 ? 'podR' : 'podL', -0.12, 0.98, s * 1.27), h = group(THREE, s > 0 ? 'pfR' : 'pfL'); bake(pod(kit, S, D.pods, s), g, null); bake(podFan(kit, S, D.pods), h, null); g.add(h); root.add(g); }
    if (D.jaw) { const j = group(THREE, 'jaw', D.jawAt[0], D.jawAt[1], 0); bake(D.jaw, j, null, [D.jawAt[0], D.jawAt[1], 0]); root.add(j); }
    // Eyes: a glass that shines and something that looks about in it.
    D.lamp.at.forEach(([m, r], i) => {
      const g = group(THREE, 'eye' + i); g.applyMatrix4(m);
      const glass = new Part(kit); if (D.lamp.small) glass.add(new THREE.SphereGeometry(r, 12, 8), D.lamp.mat); else glass.add(latheX(THREE, [[0, r], [0.014, r * 0.86], [0.022, r * 0.5], [0.025, 0]].map(([x, q]) => [x, q]), 28), D.lamp.mat); bake(glass, g, null);
      if (D.lamp.pupil) { const q = group(THREE, 'pupil' + i, 0.028, 0, 0), pp = new Part(kit); if (D.lamp.slit) pp.add(new THREE.SphereGeometry(r * 0.72, 16, 10), D.lamp.pupil, 0, 0, 0, 0, 0, 0, 0.06, 1, 0.3); else { pp.add(latheX(THREE, [[-0.004, r * 0.34], [0.006, r * 0.3], [0.008, 0]], 20), D.lamp.pupil); pp.add(new THREE.TorusGeometry(r * 0.55, 0.0045, 6, 26), D.lamp.pupil, 0.0, 0, 0, 0, Math.PI / 2, 0); } bake(pp, q, null); g.add(q); }
      root.add(g);
    });
    const ring = group(THREE, 'ring'), gun = group(THREE, 'gun', PIN[0], PIN[1], 0), kick = group(THREE, 'kick'), carr = new Part(kit); carriage(carr, S, D.carr); bake(carr, ring, null); bake(D.gun, kick, null);
    if (D.bar) { const b = group(THREE, 'bar'); bake(D.bar, b, null); kick.add(b); }
    const n = group(THREE, 'needle', -0.3245, [0.125, 0.135, 0.14][mk], 0), np = new Part(kit); np.add(box(THREE, 0.002, 0.036, 0.0045), S.L.flat(0xb01c10, 0.5, 0), 0, 0.014, 0); np.add(cylX(THREE, 0.006, 0.006, 0.004, 10), S.dark); bake(np, n, null); kick.add(n);
    const mz = group(THREE, 'muzzle', MUZZLE, 0, 0); kick.add(mz); const vent = group(THREE, 'vent', 0.62, 0.08, 0); kick.add(vent); const ej = group(THREE, 'eject', -0.02, -0.08, 0.13); kick.add(ej);
    gun.add(kick); ring.add(gun); root.add(ring);
    D.exhaust.forEach((e, i) => root.add(group(THREE, 'ex' + i, ...e)));
    return { root, hot: D.hot, ex: D.exhaust.length, twin: D.twin || D.quad || null, embers: D.embers || null };
  }

  // One machine. state: tur, gun (radians), spool, heat, soak, lock (0..1 of the time it stays shut), shot (seconds since the
  // last round), rotor, pitch and roll (how the hull leans, already on the root), vx (forward speed, m/s), dmg, dead, look (is somebody in it), time.
  function mgx(kit, team, mk) {
    mk = clamp(mk | 0, 0, 2); team = team ? 1 : 0;
    const { THREE } = kit, tpl = template(kit, 'mgx' + mk + team, () => build(kit, mk, team)), inst = instance(tpl.root), N = inst.named, hot = inst.own.get(tpl.hot), anchors = { muzzle: N.muzzle, vent: N.vent, fan: N.fan, eject: N.eject };
    const blur = N.blur.material = N.blur.material.clone(), WHITE = new THREE.Color(0xff8a2a), RED = new THREE.Color(0xff2404), seed = Math.random() * 40;
    for (let i = 0; i < tpl.ex; i++) anchors['ex' + i] = N['ex' + i];
    const leanQ = new THREE.Quaternion(), turnQ = new THREE.Quaternion(), leanE = new THREE.Euler(), tmp = new THREE.Vector3();
    let fanA = 0, barA = 0, jaw = 0, idle = 0, px = 0, py = 0, tip = 0;
    return {
      root: inst.root, anchors, mk, exhausts: tpl.ex, bores: tpl.twin,
      update(st, dt) {
        const t = (st.time || 0) + seed, dead = !!st.dead, rotor = dead ? 0 : st.rotor || 0, spool = dead ? 0 : st.spool || 0;
        W.applySoot(inst, st.dmg, dead);
        // The hull leans under the gun: the ring itself stays level, or the sights would leave the eye behind them.
        leanQ.setFromEuler(leanE.set(-(st.roll || 0), 0, 0)).multiply(turnQ.setFromEuler(leanE.set(0, 0, -(st.pitch || 0))));
        N.ring.position.set(0, RIM, 0).sub(tmp.set(0, RIM, 0).applyQuaternion(leanQ)); N.ring.quaternion.copy(leanQ).multiply(turnQ.setFromEuler(leanE.set(0, -(st.tur || 0), 0)));
        N.gun.rotation.z = clamp(st.gun || 0, -0.95, 1.15) - (dead ? 0.35 : 0);
        const k = Math.max(0, 1 - (st.shot === undefined ? 9 : st.shot) / 0.06); N.kick.position.x = -0.028 * k; N.kick.rotation.z = 0.004 * k * Math.sin(t * 90);
        barA += dt * spool * spool * 34; if (N.bar) N.bar.rotation.x = barA;
        fanA += dt * rotor * 31; N.fan.rotation.y = -fanA; N.pfL.rotation.y = fanA * 1.3; N.pfR.rotation.y = -fanA * 1.3; blur.opacity = rotor * rotor * 0.75;
        tip += (clamp(-(st.vx || 0) / 26, -0.75, 0.75) - tip) * Math.min(1, dt * 7); N.podL.rotation.z = N.podR.rotation.z = tip;
        // Steel that has had enough: dull red first, then orange, the more the deeper the heat sits.
        if (hot) { const h = Math.max(st.heat || 0, st.lock || 0), g = sstep(0.28, 1, h); hot.emissive.copy(RED).lerp(WHITE, sstep(0.75, 1, h) * 0.45); hot.emissiveIntensity = dead ? 0 : g * (0.95 + (st.soak || 0) * 0.5) * (0.93 + 0.07 * Math.sin(t * 23)); }
        if (N.needle) N.needle.rotation.x = -(-0.75 + 1.5 * clamp(st.lock > 0 ? 1 : st.heat || 0, 0, 1)) * Math.PI + (st.lock > 0 ? Math.sin(t * 60) * 0.05 : 0);
        // It looks where the gun looks; with nobody in it, about.
        idle = st.look ? 0 : idle + dt; const wx = st.look ? clamp((st.tur || 0) * 0.8, -1, 1) : Math.sin(t * 0.7) * Math.sin(t * 0.31) * 0.8, wy = st.look ? clamp((st.gun || 0) * 1.6, -1, 1) : Math.sin(t * 0.43) * 0.35;
        px += (wx - px) * Math.min(1, dt * 12); py += (wy - py) * Math.min(1, dt * 12);
        for (let i = 0; i < 2; i++) { const q = N['pupil' + i], e = N['eye' + i]; if (q) q.position.set(0.027, py * 0.03, px * 0.034); if (e) e.visible = !dead; }
        if (N.jaw) { const want = dead ? 0.5 : st.lock > 0 ? 0.34 : (st.shot || 9) < 0.18 ? 0.24 + 0.1 * Math.sin(t * 46) : st.look ? 0.03 + 0.02 * Math.sin(t * 2.2) : 0; jaw += (want - jaw) * Math.min(1, dt * (want > jaw ? 26 : 9)); N.jaw.rotation.z = -jaw; }
      },
    };
  }
  // Its landing pad, painted on the ground: hazard stripes round the edge, the name twice round the band, the emblem of
  // src/emblem.js big in the middle and three small ones between, which show when the machine stands on the big one.
  function pad(kit, team) {
    const { THREE } = kit, c = painted('mgx pad' + team, 1024, 1024, (g, r, n) => {
      const T = W.teamOf(team), h = n / 2, badge = RH.emblem && RH.emblem('mgx'); g.clearRect(0, 0, n, n); g.translate(h, h);
      const disc = (q, col) => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fill(); }, line = (q, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.stroke(); };
      disc(506, '#17181a'); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, w = TAU / 80, k = 0.05; g.fillStyle = T.main; g.beginPath(); g.arc(0, 0, 500, a, a + w); g.arc(0, 0, 458, a + w + k, a + k, true); g.closePath(); g.fill(); }
      line(452, 7, '#d9dde0'); disc(446, '#26292c'); line(438, 3, T.main); disc(316, '#1b1d1f'); line(316, 8, '#aeb5ba'); line(303, 3, T.main);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 76px ${RH.STENCIL || 'sans-serif'}`;
      const round = (s, mid, col) => { const w = [...s].map((q) => g.measureText(q).width + 5), all = w.reduce((a, b) => a + b, 0); let x = -all / 2; g.fillStyle = col; [...s].forEach((q, i) => { const a = mid + (x + w[i] / 2) / 380; x += w[i]; g.save(); g.rotate(a); g.translate(0, -378); g.fillText(q, 0, 0); g.restore(); }); };
      for (const [s, a] of [['MACHINE', 0], ['GUN', TAU / 3], ['EXTREME', TAU * 2 / 3]]) round(s, a, '#e6e8e6');
      if (badge) { g.drawImage(badge, -290, -290, 580, 580); for (let i = 0; i < 3; i++) { const a = TAU / 3 * i + TAU / 6; g.save(); g.rotate(a); g.translate(0, -378); g.drawImage(badge, -76, -76, 152, 152); g.restore(); } }
      // Skids and boots have been over it.
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.12 + r() * 0.4})`; g.fillRect(r() * n, r() * n, 2 + r() * 9, 1 + r() * 4); }
      g.globalCompositeOperation = 'source-over';
    });
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.75, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.renderOrder = 2; const root = new THREE.Group(); root.add(m); return root;
  }
  RH.vehModels.mgx = mgx;
  RH.vehModels.mgxPad = pad;
})(globalThis.RH = globalThis.RH || {});
