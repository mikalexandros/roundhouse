// The Machine-Gun Extreme: a steel bowl on a fan, open at the top, with a face in front and a heavy machine gun running
// round the rim. Three makes, one machine to everything else, each built round one idea:
//   0 Anvil: a shipyard hull of lapped plates in bare steel, with a shark's mouth painted on by hand.
//   1 Black Forge: a knight's helm, folded from black plate to a sharp prow, one burning slit to look through.
//   2 Chrome Maw: a polished streamliner whose nose is the jaw: shut it is one smooth shape, firing it opens.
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
  // Ground steel: one direction, hardly any contrast; the light has to do the work.
  const ground = (hex, k) => (g, r, n) => {
    const c = W.rgbOf(hex); g.fillStyle = W.css(c); g.fillRect(0, 0, n, n);
    for (let i = 0; i < 14; i++) W.blot(g, n, r() * n, r() * n, n * (0.15 + r() * 0.25), W.tint(c, 0.9 + r() * 0.16), 0.3);
    for (let y = 0; y < n; y++) { g.fillStyle = W.css(W.tint(c, 0.95 + r() * 0.1), 0.35 * k); g.fillRect(0, y, n, 1); }
  };
  const leather = (hex) => (g, r, n) => { const c = W.rgbOf(hex); g.fillStyle = W.css(c); g.fillRect(0, 0, n, n); for (let i = 0; i < 40; i++) W.blot(g, n, r() * n, r() * n, 8 + r() * 24, W.tint(c, 0.8 + r() * 0.4), 0.25); };
  const deck = (g, r, n) => { g.fillStyle = '#3c3f41'; g.fillRect(0, 0, n, n); const s = n / 8; g.lineCap = 'round'; g.lineWidth = 4; g.strokeStyle = '#6d7173'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const e = (x + y) % 2 ? 1 : -1, cx = (x + 0.5) * s, cy = (y + 0.5) * s; g.beginPath(); g.moveTo(cx - s * 0.24, cy - s * 0.24 * e); g.lineTo(cx + s * 0.24, cy + s * 0.24 * e); g.stroke(); } };
  // What polished steel shows: sky, a soft dark line of far things, warm ground.
  const studio = () => painted('mgx-env', 256, 128, (g, r, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, '#2b3f58'], [0.25, '#7f9bb4'], [0.44, '#dbe4e8'], [0.495, '#fffaf0'], [0.515, '#2a2624'], [0.6, '#4c4037'], [0.8, '#8d7961'], [1, '#5b4d40']]) s.addColorStop(t, c); g.fillStyle = s; g.fillRect(0, 0, w, h);
  });
  function steels(kit) {
    const L = lib(kit), T = (key, n, f) => L.tex('mgx-' + key, n, n, f), own = RH.tune.env(kit.THREE, 'chrome', studio);
    const S = {
      L,
      steel: L.std('mgx steel', { map: T('steel', 256, ground('#b4b8bb', 1)), roughness: 0.32, metalness: 0.9, envMap: own, envMapIntensity: 0.8 }, false, 0.9),
      plate: L.std('mgx plate', { map: T('plate', 256, ground('#8b8f93', 0.8)), roughness: 0.4, metalness: 0.85, envMap: own, envMapIntensity: 0.75 }, true, 0.7),
      dark: L.std('mgx dark', { map: T('dark', 256, ground('#383b3f', 0.7)), roughness: 0.48, metalness: 0.7, envMapIntensity: 0.9 }, true, 0.6),
      forge: L.std('mgx forge', { map: T('forge', 256, ground('#41444b', 0.6)), roughness: 0.42, metalness: 0.8, envMap: own, envMapIntensity: 0.75 }, true, 0.9),
      edge: L.std('mgx edge', { map: T('edge', 256, ground('#989ca4', 1)), roughness: 0.28, metalness: 0.9, envMap: own, envMapIntensity: 0.8 }, true, 0.5),
      chrome: L.std('mgx chrome', { color: 0xc4cad0, roughness: 0.13, metalness: 1, envMap: own, envMapIntensity: 1.1 }, false),
      satin: L.std('mgx satin', { color: 0x9aa1a8, roughness: 0.3, metalness: 1, envMap: own, envMapIntensity: 0.9 }, false),
      brass: L.std('mgx brass', { color: 0xb48a45, roughness: 0.3, metalness: 0.95, envMap: own, envMapIntensity: 0.85 }, false),
      copper: L.std('mgx copper', { color: 0x9a6248, roughness: 0.36, metalness: 0.95, envMap: own, envMapIntensity: 0.8 }, false),
      hide: L.std('mgx hide', { map: T('hide', 128, leather('#5a3521')), roughness: 0.7, metalness: 0 }, true, 0.45),
      black: L.std('mgx black', { map: T('blackhide', 128, leather('#232120')), roughness: 0.75, metalness: 0 }, true, 0.45),
      floor: L.std('mgx floor', { map: T('tread', 256, deck), roughness: 0.6, metalness: 0.5 }, true, 0.42),
      hole: L.flat(0x070708, 1, 0), glassRed: L.lens(0x5a0d08),
    };
    // Ground smooth: no dents worked into it from the picture.
    for (const k of ['steel', 'plate', 'dark', 'forge', 'edge']) S[k].bumpScale = 0.1;
    return S;
  }
  // The barrels' own metal: it glows (each machine its own, see instance in src/vehmodels.js).
  const hotMetal = (L, key, o) => L.std('mgx hot ' + key, Object.assign({ roughness: 0.38, metalness: 0.85, emissive: 0xff3c08, emissiveIntensity: 0, envMapIntensity: 1 }, o), false, 0.5);

  // ---------- the hull as one surface ----------
  // surf(a, y) is the radius at angle a (0 ahead, + right) and height y. Every plate, stripe and picture is a piece of it,
  // so all of them follow the same shape.
  const curve = (S, y, k) => {
    let i = 0; while (i < S.length - 2 && y > S[i + 1][0]) i++;
    const p = S[Math.max(0, i - 1)], q = S[i], u = S[i + 1], w = S[Math.min(S.length - 1, i + 2)], h = u[0] - q[0], t = clamp((y - q[0]) / h, 0, 1), m0 = (u[k] - p[k]) / (u[0] - p[0]) * h, m1 = (w[k] - q[k]) / (w[0] - q[0]) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * q[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * u[k] + (t3 - t2) * m1;
  };
  // Round: [y, ahead, behind, half width] per station.
  const roundHull = (S) => (a, y) => { const l = curve(S, y, Math.cos(a) >= 0 ? 1 : 2), w = curve(S, y, 3), c = Math.cos(a) / l, s = Math.sin(a) / w; return 1 / Math.sqrt(c * c + s * s); };
  // Folded: corners at fixed angles, straight between them. Stations [y, r at each corner from the prow to the tail].
  const foldedHull = (S, A) => (a, y) => {
    a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); let i = 0; while (i < A.length - 2 && a > A[i + 1]) i++; let j = 0; while (j < S.length - 2 && y > S[j + 1][0]) j++;
    const t = clamp((y - S[j][0]) / (S[j + 1][0] - S[j][0]), 0, 1), p = lerp(S[j][i + 1], S[j + 1][i + 1], t), q = lerp(S[j][i + 2], S[j + 1][i + 2], t);
    return p * q * Math.sin(A[i + 1] - A[i]) / (p * Math.sin(a - A[i]) + q * Math.sin(A[i + 1] - a));
  };
  const spot = (surf, a, y, o) => { const e = 0.004, at = (a, y) => { const r = surf(a, y); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, p = at(a, y), u = at(a - e, y), v = at(a + e, y), d = at(a, y - e), w = at(a, y + e), A = v.map((x, i) => x - u[i]), B = w.map((x, i) => x - d[i]); const n = [B[1] * A[2] - B[2] * A[1], B[2] * A[0] - B[0] * A[2], B[0] * A[1] - B[1] * A[0]], l = Math.hypot(...n) || 1; for (let i = 0; i < 3; i++) { n[i] /= l; p[i] += n[i] * (o || 0); } return { p, n }; };
  // A piece of it. map(u, v) gives [a, y]; out: how far it stands off; thick: walls down round its edge; unit: the
  // picture runs once over the piece, otherwise metres.
  function sheet(THREE, surf, map, o) {
    const nu = o.nu || 24, nv = o.nv || 12, out = o.out || 0, P = [], N = [], U = [], G = [], tile = o.tile || 0.9;
    const put = (g, n) => { P.push(...g.p); N.push(...(n || g.n)); U.push(...g.uv); };
    for (let j = 0; j <= nv; j++) { G.push([]); for (let i = 0; i <= nu; i++) { const [a, y] = map(i / nu, j / nv), s = spot(surf, o.flat ? a + (map(0.5, 0.5)[0] - a) * 0.002 : a, y, out); s.uv = o.unit ? [i / nu, j / nv] : [a / tile, y / tile]; s.a = a; s.y = y; G[j].push(s); } }
    const back = map(0.7, 0.5)[0] < map(0.3, 0.5)[0], tri = (a, b, c, n) => { if (back) { put(a, n); put(c, n); put(b, n); } else { put(a, n); put(b, n); put(c, n); } }, mid = G[nv >> 1][nu >> 1].n;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = G[j][i], b = G[j][i + 1], c = G[j + 1][i + 1], d = G[j + 1][i], n = o.flat ? spot(surf, map((i + 0.5) / nu, (j + 0.5) / nv)[0], map((i + 0.5) / nu, (j + 0.5) / nv)[1]).n : null; tri(a, d, c, n); tri(a, c, b, n); }
    if (o.thick) {
      const E = []; for (let i = 0; i <= nu; i++) E.push(G[0][i]); for (let j = 1; j <= nv; j++) E.push(G[j][nu]); for (let i = nu - 1; i >= 0; i--) E.push(G[nv][i]); for (let j = nv - 1; j >= 0; j--) E.push(G[j][0]);
      for (let i = 0; i + 1 < E.length; i++) { const a = E[i], b = E[i + 1], low = (q) => ({ p: q.p.map((x, k) => x - q.n[k] * o.thick), n: q.n, uv: q.uv }), c = low(b), d = low(a), e = b.p.map((x, k) => x - a.p[k]), n = [e[1] * mid[2] - e[2] * mid[1], e[2] * mid[0] - e[0] * mid[2], e[0] * mid[1] - e[1] * mid[0]].map((x) => (back ? -x : x)), l = Math.hypot(...n) || 1, w = n.map((x) => -x / l); void w; const f = n.map((x) => x / l); tri(a, c, d, f); tri(a, b, c, f); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.userData.shell = true;
    return g;
  }
  const patch = (a0, a1, y0, y1) => (u, v) => [lerp(a0, a1, u), lerp(typeof y0 === 'function' ? y0(lerp(a0, a1, u)) : y0, typeof y1 === 'function' ? y1(lerp(a0, a1, u)) : y1, v)];
  // Local +x out of the hull at (a, y).
  const seat = (THREE, surf, a, y, o) => { const s = spot(surf, a, y, o); return new THREE.Matrix4().compose(new THREE.Vector3(...s.p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...s.n)), new THREE.Vector3(1, 1, 1)); };
  const along = (surf, f, n, o) => Array.from({ length: n + 1 }, (_, i) => spot(surf, ...f(i / n), o).p);
  // A number painted on the side, over the curve of it.
  const number = (p, S, surf, key, text, col, a, y, w, h) => { for (const s of TWO) p.addM(sheet(p.kit.THREE, surf, patch(s * a + w / 2, s * a - w / 2, y - h / 2, y + h / 2), { unit: true, out: 0.004, nu: 10, nv: 3 }), S.L.decal('mgx no ' + key, W.decalText(text, col, 256, 96, { bridges: false }), 0.6), new p.kit.THREE.Matrix4()); };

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
    p.add(spin(THREE, [[0.6, 0.44], [0.585, 0.3], [0.6, 0.165], [0.625, 0.148], [0.655, 0.155], [0.675, 0.2], [0.7, 0.33], [0.76, 0.48], [0.84, 0.57]], { seg: 56, tile: 0.5 }), o.duct);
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
  // Two bent tubes to stand on, a hoop of the same tube across the front and back pair of feet.
  function skids(p, S, m) {
    const { THREE } = p.kit;
    for (const s of TWO) {
      p.add(wire(THREE, [[-1.2, 0.04, s * 0.96], [-0.6, 0.036, s * 0.96], [0.62, 0.036, s * 0.96], [1.06, 0.05, s * 0.96], [1.3, 0.14, s * 0.95], [1.4, 0.27, s * 0.94]], 0.037, 44, 12), m);
      for (const x of [-1.2, 1.4]) p.add(new THREE.SphereGeometry(0.037, 12, 8), m, x, x < 0 ? 0.04 : 0.27, s * (x < 0 ? 0.96 : 0.94));
      for (const x of [-0.68, 0.68]) { p.add(wire(THREE, [[x, 0.04, s * 0.96], [x * 0.98, 0.17, s * 0.985], [x * 0.94, 0.33, s * 0.9], [x * 0.88, 0.45, s * 0.7]], 0.034, 20, 12), m); p.add(cylX(THREE, 0.05, 0.05, 0.13, 14), S.dark, x, 0.038, s * 0.96); }
    }
  }
  // The carriage on the ring: a shoe on the race, two cheeks up to the pin. Ring frame: gun ahead (+x).
  function carriage(p, S, o) {
    const { THREE } = p.kit;
    p.add(spin(THREE, [[0.9, 1.44], [0.912, 1.45], [0.912, 1.492], [0.89, 1.515], [0.745, 1.515], [0.73, 1.5], [0.73, 1.45]], { a0: -0.4, a1: 0.4, seg: 18, tile: 0.4 }), o.shoe);
    for (const a of [-0.4, 0.4]) p.addM(cylX(THREE, 0.032, 0.032, 0.18, 14), S.dark, new THREE.Matrix4().makeRotationY(-a).multiply(new THREE.Matrix4().makeTranslation(0.82, 1.487, 0)));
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

  // The collar between a hull and the race.
  const collar = (THREE, surf, y) => { const g = sheet(THREE, (a, h) => lerp(surf(a, y), 0.87, clamp((h - y) / 0.02, 0, 1)), patch(-Math.PI, Math.PI, y, y + 0.02), { nu: 72, nv: 1 }); return g; };

  // ---------- 0: Anvil ----------
  // Heavy in the belly and long in the tail; above that it slopes in, so that the gun can be tipped down over it.
  const ANVIL = [[0.28, 0.86, 0.86, 0.84], [0.46, 1.27, 1.28, 1.1], [0.68, 1.49, 1.56, 1.25], [0.86, 1.5, 1.56, 1.27], [1.07, 1.32, 1.35, 1.17], [1.27, 1.1, 1.12, 1.04], [1.42, 0.95, 0.95, 0.95]];
  // The shark, as somebody with a tin of paint and an afternoon does it: black mouth, red tongue, white teeth, an eye.
  // Spread over the front from -1.3 to 1.3 and from 0.56 to 1.3.
  const shark = (team) => painted('mgx shark' + team, 2048, 582, (g, r, w, h) => {
    const T = W.teamOf(team), X = (a) => (a + 1.3) / 2.6 * w, Y = (y) => (1.3 - y) / 0.74 * h, wob = () => (r() - 0.5) * 5; g.clearRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round';
    const top = (a) => 0.965 - 0.035 * Math.cos(a * 1.5) + 0.12 * Math.pow(Math.abs(a) / 1.08, 2.4), low = (a) => 0.655 + 0.41 * Math.pow(Math.abs(a) / 1.08, 2.2), run = (f, a0, a1, first) => { for (let i = 0; i <= 60; i++) { const a = lerp(a0, a1, i / 60); (i || !first ? g.lineTo : g.moveTo).call(g, X(a), Y(f(a))); } };
    const mouth = () => { g.beginPath(); run(top, -1.08, 1.08, true); run(low, 1.08, -1.08); g.closePath(); };
    mouth(); g.fillStyle = '#17120f'; g.fill(); g.save(); mouth(); g.clip();
    g.fillStyle = '#9c1f17'; g.beginPath(); g.ellipse(X(0), Y(0.655), w * 0.27, h * 0.16, 0, 0, TAU); g.fill(); g.strokeStyle = '#6f120d'; g.lineWidth = 6; g.beginPath(); g.moveTo(X(0), Y(0.8)); g.lineTo(X(0.01), Y(0.6)); g.stroke();
    g.fillStyle = '#ece6d6';
    const teeth = (f, dir, n, off) => { for (let i = 0; i < n; i++) { const a0 = lerp(-1.02, 1.02, (i + off) / n), a1 = lerp(-1.02, 1.02, (i + 1 + off) / n), m = (a0 + a1) / 2, k = (1 - 0.6 * Math.abs(m)) * (0.94 + r() * 0.12), tall = 0.098 * k; g.beginPath(); g.moveTo(X(a0) + 3, Y(f(a0) - dir * 0.012)); g.quadraticCurveTo(X(lerp(a0, m, 0.7)), Y(f(a0) + dir * tall * 0.55), X(m) + wob(), Y(f(m) + dir * tall)); g.quadraticCurveTo(X(lerp(a1, m, 0.7)), Y(f(a1) + dir * tall * 0.55), X(a1) - 3, Y(f(a1) - dir * 0.012)); g.closePath(); g.fill(); } };
    teeth(top, -1, 15, 0); teeth(low, 1, 15, 0.5); g.restore();
    mouth(); g.strokeStyle = T.main; g.lineWidth = 19; g.stroke();
    for (const s of TWO) { // The eye, and the lamp sits in it for a pupil.
      const x = X(s * 0.46), y = Y(1.145); g.beginPath(); g.moveTo(x - s * 118, y + 34); g.quadraticCurveTo(x - s * 20, y - 34, x + s * 124, y - 66); g.quadraticCurveTo(x + s * 104, y + 62, x - s * 6, y + 66); g.quadraticCurveTo(x - s * 70, y + 62, x - s * 118, y + 34); g.closePath(); g.fillStyle = '#ece6d6'; g.fill(); g.strokeStyle = '#17120f'; g.lineWidth = 13; g.stroke();
    }
    // Brush marks, and chips along the front where the sand hits.
    g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 240; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(r() * w, r() * h, 60 + r() * 220, 2 + r() * 5); }
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 150; i++) { const x = w / 2 + (r() + r() + r() - 1.5) * w * 0.62, y = r() * h, q = 1 + r() * r() * 8; g.beginPath(); for (let k = 0; k < 7; k++) g.lineTo(x + Math.cos(k * 0.9) * q * (0.5 + r()), y + Math.sin(k * 0.9) * q * (0.5 + r())); g.fill(); }
  });
  function anvil(kit, S, team) {
    const { THREE } = kit, L = S.L, T = W.teamOf(team), paint = L.flat(W.hexNum(T.main), 0.5, 0.15), hull = new Part(kit), H = roundHull(ANVIL), I = new THREE.Matrix4(), piece = (m, map, o) => hull.addM(sheet(THREE, H, map, o), m, I);
    // Two strakes: the lower one goes under the upper one all round, with one line of rivets where they lap.
    piece(S.steel, patch(-Math.PI, Math.PI, 0.28, 1.1), { nu: 96, nv: 20 }); piece(S.steel, patch(-Math.PI, Math.PI, 1.05, 1.42), { nu: 96, nv: 10, out: 0.014, thick: 0.016 }); hull.add(collar(THREE, H, 1.42), S.steel);
    const rv = rivet(THREE, 0.0105); for (let i = 0; i < 104; i++) { const a = i / 104 * TAU; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 1.2) hull.addM(rv, S.steel, seat(THREE, H, a, 1.078, 0.014)); }
    // Butt joints in the lower strake: a fine dark line, a rivet line on one side of it.
    for (const a of [1.42]) for (const s of TWO) { hull.add(wire(THREE, along(H, (t) => [s * a, lerp(0.36, 1.05, t)], 12, 0), 0.0032, 20, 5), S.hole); for (let k = 0; k < 12; k++) hull.addM(rv, S.steel, seat(THREE, H, s * (a + 0.03), 0.38 + k * 0.057, 0)); }
    piece(L.decal('mgx shark' + team, shark(team), 0.55), patch(1.3, -1.3, 0.56, 1.3), { unit: true, out: 0.016, nu: 64, nv: 22 });
    number(hull, S, H, 'a' + team, team ? 'EX-07' : 'EX-04', '#1c1b1a', 2.12, 0.84, 0.42, 0.2);
    tub(hull, S, { pad: S.hide, trim: S.dark, race: S.plate }); duct(hull, S, { duct: S.plate, band: paint }); skids(hull, S, S.dark);
    // Lamps, sunk in their rings.
    const eyes = TWO.map((s) => seat(THREE, H, s * 0.46, 1.14, 0.0)); for (const m of eyes) hull.addM(latheX(THREE, [[-0.02, 0.083], [0.04, 0.083], [0.05, 0.078], [0.05, 0.069], [0.02, 0.064]], 34), S.dark, m);
    // The engine sits in the tail under a pressed cowl: louvres in it, one fat pipe out of each side.
    const cowl = (a, y) => H(a, y) + 0.13 * sstep(0.62, 0.36, Math.abs(Math.abs(a) - Math.PI) * 1) * sstep(0.44, 0.6, y) * sstep(1.2, 0.98, y); hull.addM(sheet(THREE, cowl, patch(Math.PI - 0.64, Math.PI + 0.64, 0.42, 1.22), { nu: 40, nv: 24, out: 0.016 }), S.steel, I);
    for (let i = 0; i < 6; i++) { const y = 0.64 + i * 0.052; hull.addM(sheet(THREE, cowl, patch(Math.PI - 0.27, Math.PI + 0.27, y, y + 0.02), { nu: 14, nv: 1, out: 0.019 }), S.hole, I); hull.addM(sheet(THREE, cowl, patch(Math.PI - 0.28, Math.PI + 0.28, y + 0.018, y + 0.034), { nu: 14, nv: 1, out: 0.034, thick: 0.018 }), S.steel, I); }
    for (const s of TWO) { hull.add(wire(THREE, [[-1.05, 0.74, s * 0.66], [-1.42, 0.73, s * 0.82], [-1.58, 0.8, s * 0.86], [-1.65, 0.96, s * 0.865], [-1.68, 1.18, s * 0.87]], 0.07, 30, 16), S.copper); hull.add(latheX(THREE, [[-0.05, 0.073], [0.0, 0.08], [0.07, 0.08], [0.07, 0.065], [-0.02, 0.062]], 22), S.dark, -1.682, 1.18, s * 0.87, 0, 0, Math.PI / 2 + 0.1); hull.add(new THREE.CircleGeometry(0.065, 18), S.hole, -1.684, 1.2, s * 0.87, -Math.PI / 2, 0, 0); }

    // Six barrels in three plates, a motor behind them, a drum of rounds on the left.
    const hot = hotMetal(L, 'anvil', { color: 0x4a4e54 }), gun = new Part(kit), bar = new Part(kit);
    gun.add(latheX(THREE, [[-0.3, 0.02], [-0.3, 0.082], [-0.285, 0.094], [0.03, 0.094], [0.035, 0.108], [0.07, 0.108], [0.075, 0.094], [0.17, 0.094], [0.18, 0.086]], 40), S.plate); gun.add(latheX(THREE, [[-0.15, 0.0945], [-0.148, 0.101], [-0.09, 0.101], [-0.088, 0.0945]], 40), paint);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; gun.add(nut(THREE, 0.009, 0.01), S.steel, 0.07, Math.cos(a) * 0.1, Math.sin(a) * 0.1); }
    for (let i = 0; i < 7; i++) gun.add(latheX(THREE, [[-0.27 + i * 0.016, 0.0935], [-0.267 + i * 0.016, 0.1], [-0.262 + i * 0.016, 0.1], [-0.259 + i * 0.016, 0.0935]], 36), S.dark);
    gun.add(box(THREE, 0.34, 0.03, 0.09), S.plate, -0.04, 0.098, 0); gun.add(box(THREE, 0.2, 0.06, 0.12), S.dark, -0.06, -0.1, 0);
    spade(gun, S, { arm: S.steel, grip: S.hide, trigger: S.brass }); sights(gun, S, { web: S.dark, top: 0.1 }); gauge(gun, S, { trim: S.brass }, -0.3, 0.125, 0); gun.add(box(THREE, 0.03, 0.05, 0.05), S.plate, -0.29, 0.08, 0);
    const D = [-0.03, -0.01, -0.3];
    gun.add(cylZ(THREE, 0.17, 0.2, 40), S.plate, ...D); for (const z of [-0.105, 0.105]) { gun.add(new THREE.TorusGeometry(0.163, 0.013, 8, 40), S.steel, D[0], D[1], D[2] + z); } gun.add(cylZ(THREE, 0.05, 0.225, 20), S.dark, ...D); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; gun.add(box(THREE, 0.1, 0.018, 0.01), S.dark, D[0] + Math.cos(a) * 0.1, D[1] + Math.sin(a) * 0.1, D[2] - 0.103, 0, 0, a); }
    gun.add(new THREE.TorusGeometry(0.171, 0.005, 6, 40), paint, D[0], D[1], D[2]); gun.rod([-0.03, -0.01, -0.2], [-0.03, -0.01, -0.09], 0.032, S.dark, 14);
    // The belt over the top from drum to breech, brass showing.
    for (let i = 0; i < 9; i++) { const t = i / 8, a = Math.PI * (0.92 - 0.72 * t), y = Math.sin(a) * 0.13 + 0.055, z = -0.185 + Math.cos(a) * 0.115; gun.add(cylX(THREE, 0.0125, 0.0125, 0.075, 10), S.brass, 0.0, y, z); gun.add(cylX(THREE, 0.0095, 0.002, 0.03, 10), S.copper, 0.052, y, z); gun.add(box(THREE, 0.02, 0.026, 0.02), S.dark, -0.008, y, z, -a, 0, 0); }
    // Two shields, cut low so you look over them.
    for (const s of TWO) { gun.add(extrudeZ(THREE, [[0, -0.16], [0.17, -0.13], [0.24, 0.02], [0.2, 0.17], [0.05, 0.215], [0, 0.17]], -0.007, 0.007, 0.003), S.plate, 0.135, 0, s * 0.15, 0, s > 0 ? -Math.PI / 2 + 0.24 : Math.PI / 2 - 0.24, 0); gun.rod([0.12, 0.0, s * 0.09], [0.15, 0.0, s * 0.22], 0.012, S.dark, 8); for (const y of [-0.08, 0.04, 0.13]) gun.add(rv, S.steel, 0.134 - 0.03, y, s * 0.27, 0, Math.PI, 0); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, y = Math.cos(a) * 0.05, z = Math.sin(a) * 0.05; bar.add(latheX(THREE, [[0.1, 0.0185], [0.55, 0.0175], [0.56, 0.015], [1.0, 0.0145]], 14), S.dark, 0, y, z); bar.add(latheX(THREE, [[1.0, 0.0145], [1.25, 0.0145], [1.255, 0.0185], [1.39, 0.0185], [1.4, 0.0155], [1.4, 0.0105], [1.36, 0.0095]], 16), hot, 0, y, z); bar.add(new THREE.CircleGeometry(0.0102, 12), S.hole, 1.368, y, z, 0, Math.PI / 2, 0); }
    for (const [x, t] of [[0.2, 0.03], [0.62, 0.02], [1.02, 0.02], [1.27, 0.026]]) { bar.add(latheX(THREE, [[x, 0.02], [x, 0.071], [x + 0.004, 0.076], [x + t - 0.004, 0.076], [x + t, 0.071], [x + t, 0.02]], 30), x > 1.2 ? hot : S.plate); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; bar.add(nut(THREE, 0.0075, 0.008), S.steel, x + t, Math.cos(a) * 0.06, Math.sin(a) * 0.06); } }
    bar.add(cylX(THREE, 0.022, 0.022, 1.0, 14), S.dark, 0.66, 0, 0);
    return { hull, gun, bar, hot, lamp: { mat: L.light(0xffe2a0), at: eyes.map((m) => [m.clone().multiply(new THREE.Matrix4().makeTranslation(0.022, 0, 0)), 0.066]), pupil: S.hole }, fan: { blade: S.plate, hub: S.dark, blades: 7 }, carr: { shoe: S.plate, cheek: S.plate, trim: S.dark }, exhaust: TWO.map((s) => [-1.69, 1.27, s * 0.87]), pods: { shell: S.steel, band: paint, blade: S.dark } };
  }

  // ---------- 1: Black Forge ----------
  const FOLDS = [0, 0.8, 1.66, 2.5, Math.PI], FORGE = [[0.28, 0.98, 0.94, 0.92, 0.94, 0.98], [0.54, 1.46, 1.32, 1.24, 1.32, 1.42], [0.84, 1.68, 1.42, 1.3, 1.42, 1.56], [1.1, 1.36, 1.22, 1.17, 1.22, 1.3], [1.42, 0.99, 0.99, 1.0, 0.99, 0.99]];
  function blackForge(kit, S, team) {
    const { THREE } = kit, L = S.L, T = W.teamOf(team), paint = L.flat(W.hexNum(T.main), 0.5, 0.15), hull = new Part(kit), H = foldedHull(FORGE, FOLDS), I = new THREE.Matrix4(), ember = L.light(0xff7a22), Yk = FORGE.map((q) => q[0]);
    // Stands off by scale, so folds stay folds.
    const put = (m, a0, a1, y0, y1, o) => { const k = 1 + ((o && o.out) || 0) / 1.35, Q = (a, y) => H(a, y) * k; for (const s of TWO) hull.addM(sheet(THREE, Q, patch(s * a0, s * a1, y0, y1), Object.assign({ flat: true, nu: 1, nv: 1 }, o, { out: 0 })), m, I); };
    for (let i = 0; i + 1 < FOLDS.length; i++) for (let j = 0; j + 1 < Yk.length; j++) put(S.forge, FOLDS[i], FOLDS[i + 1], Yk[j], Yk[j + 1]); hull.add(collar(THREE, H, 1.42), S.forge);
    // The visor. The brow above and the faceplate below stand off the hull; between them, deep in, it burns.
    const e = 0.0005, up = (a) => 0.995 + 0.125 * a, lo = (a) => up(a) - 0.058 - 0.045 * a;
    put(ember, e, 0.72, (a) => lo(a) - 0.02, (a) => up(a) + 0.02, { out: 0.02, nu: 8 });
    // Brow: two folds, the lower edge ground bright. Nothing else on it.
    put(S.forge, e, 0.8, up, 1.1, { out: 0.06, thick: 0.062, nu: 8 }); put(S.forge, e, 0.8, 1.1, 1.35, { out: 0.06, thick: 0.062, nu: 8 }); put(S.edge, e, 0.8, (a) => up(a), (a) => up(a) + 0.011, { out: 0.063, nu: 8 });
    put(S.forge, e, 0.8, 0.84, lo, { out: 0.05, thick: 0.052, nu: 8 }); put(S.forge, e, 0.8, 0.54, 0.84, { out: 0.05, thick: 0.052, nu: 8 }); put(S.forge, e, 0.8, 0.4, 0.54, { out: 0.05, thick: 0.052, nu: 8 }); put(S.edge, e, 0.8, (a) => lo(a) - 0.011, lo, { out: 0.053, nu: 8 });
    // Breaths: cuts in the faceplate, shorter towards the cheek.
    for (let i = 0; i < 5; i++) { const a = 0.13 + i * 0.115; put(S.hole, a, a + 0.05, 0.575 + i * 0.012, 0.81 - i * 0.012, { out: 0.0525 }); }
    // The prow: one bright edge from brow to chin.
    for (const [k, ys] of [[0.05, [0.4, 0.54, 0.84, 0.936]], [0.06, [0.995, 1.1, 1.35]]]) for (let i = 0; i + 1 < ys.length; i++) hull.rod(...[ys[i], ys[i + 1]].map((y) => [H(0, y) * (1 + k / 1.35) - 0.002, y, 0]), 0.0095, S.edge, 8);
    // A long plate down each flank, the owner's colour across its end and the number in it.
    put(S.forge, 0.88, 1.63, 0.565, 0.825, { out: 0.034, thick: 0.036, nu: 6 }); put(S.forge, 1.69, 2.44, 0.565, 0.825, { out: 0.034, thick: 0.036, nu: 6 }); put(paint, 2.24, 2.44, 0.575, 0.815, { out: 0.042, nu: 4 });
    number(hull, S, (a, y) => H(a, y) + 0.036, 'f' + team, team ? '66' : '13', '#d8d3c6', 2.04, 0.69, 0.24, 0.18);
    // Horns: smooth, short, swept back along the rim instead of standing out from it.
    for (const s of TWO) {
      const cv = new THREE.CatmullRomCurve3([[0.56, 1.06, 0.78], [0.52, 1.17, 1.08], [0.26, 1.31, 1.32], [-0.14, 1.44, 1.38], [-0.5, 1.62, 1.28]].map(([x, y, z]) => new THREE.Vector3(x, y, z * s)), false, 'centripetal'), N = 26, fr = cv.computeFrenetFrames(N, false), R = [], tip = [];
      for (let i = 0; i <= N; i++) { const t = i / N, q = cv.getPointAt(t), rr = 0.118 * Math.pow(1 - t, 0.7) + 0.001, ring = []; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, c = Math.cos(a) * rr, d = Math.sin(a) * rr; ring.push([q.x + fr.normals[i].x * c + fr.binormals[i].x * d, q.y + fr.normals[i].y * c + fr.binormals[i].y * d, q.z + fr.normals[i].z * c + fr.binormals[i].z * d]); } if (i <= 17) R.push(ring); if (i >= 17) tip.push(ring); }
      hull.add(W.loft(THREE, R, { caps: 'start' }), S.forge); hull.add(W.loft(THREE, tip, { caps: 'end' }), S.edge);
    }
    tub(hull, S, { pad: S.black, trim: S.dark, race: S.forge, bolt: S.edge }); duct(hull, S, { duct: S.forge, band: paint }); skids(hull, S, S.forge);
    // The tail: three slots with the fire behind them.
    for (const [a, b] of [[0.42, 0.54], [0.54, 0.84], [0.84, 1.06]]) put(S.forge, 2.54, Math.PI - e, a, b, { out: 0.08, thick: 0.082, nu: 6 }); for (let i = 0; i < 3; i++) put(ember, 2.66, Math.PI - e, 0.585 + i * 0.085, 0.617 + i * 0.085, { out: 0.088, nu: 6 });

    // Two heavy barrels in slotted square jackets, side by side, breech like a safe.
    const hot = hotMetal(L, 'forge', { color: 0x3b3d45 }), gun = new Part(kit), P = [0.066, -0.066];
    gun.add(W.block(THREE, [[-0.3, 0.085, 0.11], [-0.27, 0.105, 0.135], [0.17, 0.105, 0.135], [0.21, 0.08, 0.115]].map(([x, h, w]) => { const c = 0.03; return [[x, -h + c, -w], [x, -h, -w + c], [x, -h, w - c], [x, -h + c, w], [x, h - c, w], [x, h, w - c], [x, h, -w + c], [x, h - c, -w]]; })), S.forge);
    gun.add(box(THREE, 0.26, 0.03, 0.12), S.edge, -0.05, 0.108, 0); for (const s of TWO) { for (let i = 0; i < 5; i++) gun.add(box(THREE, 0.014, 0.12, 0.02), S.edge, -0.197 + i * 0.055, 0, s * 0.135); for (const [x, y] of [[-0.25, 0.07], [-0.25, -0.07], [0.13, 0.07], [0.13, -0.07]]) gun.add(cylZ(THREE, 0.013, 0.012, 6), S.edge, x, y, s * 0.139); }
    for (const z of P) {
      // The jacket: eight bars between square frames, the barrel glowing between them.
      for (const u of TWO) for (const v of TWO) gun.add(box(THREE, 0.78, 0.018, 0.018), S.forge, 0.58, u * 0.045, z + v * 0.045);
      for (let i = 0; i < 9; i++) { const x = 0.21 + i * 0.094; for (const u of TWO) { gun.add(box(THREE, 0.024, 0.02, 0.108), S.forge, x, u * 0.045, z); gun.add(box(THREE, 0.024, 0.108, 0.02), S.forge, x, 0, z + u * 0.045); } }
      gun.add(latheX(THREE, [[0.18, 0.032], [0.6, 0.03], [1.02, 0.026], [1.2, 0.026]], 18), hot, 0, 0, z);
      gun.add(latheX(THREE, [[1.19, 0.028], [1.2, 0.044], [1.215, 0.048], [1.385, 0.048], [1.4, 0.04], [1.4, 0.021], [1.35, 0.02]], 8), hot, 0, 0, z); gun.add(new THREE.CircleGeometry(0.021, 12), S.hole, 1.36, 0, z, 0, Math.PI / 2, 0); for (const x of [1.25, 1.3, 1.35]) gun.add(box(THREE, 0.018, 0.03, 0.104), S.hole, x, 0, z);
    }
    gun.add(box(THREE, 0.05, 0.05, 0.19), S.edge, 1.0, 0, 0); spade(gun, S, { arm: S.edge, grip: S.black, trigger: L.flat(0xb8401c, 0.5, 0.2) }); sights(gun, S, { web: S.edge, top: 0.11 }); gauge(gun, S, { trim: S.edge }, -0.3, 0.135, 0); gun.add(box(THREE, 0.04, 0.06, 0.05), S.forge, -0.285, 0.09, 0);
    // A box of rounds on each side, a chain over the top of each.
    for (const s of TWO) { gun.add(box(THREE, 0.25, 0.2, 0.14), S.forge, -0.05, -0.06, s * 0.285); gun.add(box(THREE, 0.262, 0.018, 0.152), S.edge, -0.05, 0.045, s * 0.285); gun.add(box(THREE, 0.262, 0.018, 0.152), S.edge, -0.05, -0.13, s * 0.285); gun.add(chipOut(THREE, [[-0.05, -0.035], [0.01, -0.035], [0.05, 0.035], [-0.01, 0.035]], 0.004), paint, -0.05, -0.045, s * 0.355, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0); for (let i = 0; i < 6; i++) { const a = Math.PI * (i / 5), y = Math.sin(a) * 0.055 + 0.055, z = s * (0.205 + Math.cos(a) * 0.075); gun.add(cylX(THREE, 0.014, 0.014, 0.085, 10), S.brass, -0.02, y, z); gun.add(cylX(THREE, 0.011, 0.002, 0.034, 10), S.dark, 0.04, y, z); } }
    return { hull, gun, bar: null, hot, twin: P, lamp: { mat: ember, at: [], pupil: null }, fan: { blade: S.edge, hub: S.forge, blades: 5 }, carr: { shoe: S.forge, cheek: S.forge, trim: S.edge }, exhaust: [-0.2, 0.2].map((z) => [-1.5, 1.0, z]), pods: { shell: S.forge, band: paint, blade: S.edge, sides: 8 }, embers: [ember] };
  }

  // ---------- 2: Chrome Maw ----------
  const MAW = [[0.28, 0.86, 0.86, 0.84], [0.46, 1.32, 1.28, 1.1], [0.68, 1.6, 1.58, 1.24], [0.85, 1.6, 1.56, 1.25], [1.07, 1.35, 1.35, 1.15], [1.27, 1.1, 1.12, 1.03], [1.42, 0.95, 0.95, 0.95]];
  function chromeMaw(kit, S, team) {
    const { THREE } = kit, L = S.L, T = W.teamOf(team), paint = L.std('mgx candy' + team, { color: W.hexNum(T.main), roughness: 0.22, metalness: 0.35, envMap: S.chrome.envMap, envMapIntensity: 0.8 }, false), hull = new Part(kit), jaw = new Part(kit), H = roundHull(MAW), I = new THREE.Matrix4(), J = [0.5, 0.8];
    const gum = L.flat(0x7c1814, 0.45, 0.05), dark = L.std('mgx throat', { color: 0x1a0606, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }, false), ivory = L.flat(0xeee7d6, 0.35, 0.05), put = (p, m, map, o) => p.addM(sheet(THREE, H, map, o), m, p === jaw ? new THREE.Matrix4().makeTranslation(-J[0], -J[1], 0) : I);
    // One shape, cut along a grin: everything under the line and forward of the cheeks swings down.
    const A = 1.02, line = (a) => 0.71 + 0.17 * Math.pow(Math.abs(a) / A, 2.2), chin = 0.4;
    put(hull, S.chrome, patch(A, TAU - A, 0.28, 1.42), { nu: 84, nv: 30 }); put(hull, S.chrome, patch(-A, A, line, 1.42), { nu: 48, nv: 20, thick: 0.03 }); put(hull, S.chrome, patch(-A, A, 0.28, chin), { nu: 48, nv: 3 }); hull.add(collar(THREE, H, 1.42), S.chrome);
    put(jaw, S.chrome, patch(-A + 0.006, A - 0.006, chin + 0.004, (a) => line(a) - 0.007), { nu: 48, nv: 12, thick: 0.03 });
    // Behind it: throat, gums, two even rows of teeth that pass each other when it shuts.
    hull.addM(sheet(THREE, (a, y) => H(a, y) * 0.84, patch(-A, A, 0.36, 0.95), { nu: 30, nv: 4 }), dark, I); put(jaw, dark, patch(-A + 0.01, A - 0.01, chin + 0.01, (a) => line(a) - 0.012), { nu: 40, nv: 6, out: -0.026 });
    hull.addM(sheet(THREE, H, patch(-A + 0.05, A - 0.05, (a) => line(a) - 0.012, (a) => line(a) + 0.05), { nu: 40, nv: 2, out: -0.045 }), gum, I); put(jaw, gum, patch(-A + 0.05, A - 0.05, (a) => line(a) - 0.09, (a) => line(a) - 0.02), { nu: 40, nv: 2, out: -0.05 });
    const tooth = (h, w) => { const g = new THREE.ConeGeometry(w, h, 16, 3); g.scale(0.55, 1, 1); return g; };
    for (let i = 0; i < 15; i++) { const a = (i - 7) / 7 * (A - 0.13), h = 0.135 - 0.04 * Math.abs(i - 7) / 7, q = spot(H, a, line(a) - h / 2 + 0.012, -0.045).p; hull.add(tooth(h, 0.053), ivory, ...q, Math.PI, a, 0); }
    for (let i = 0; i < 14; i++) { const a = (i - 6.5) / 6.5 * (A - 0.2), h = 0.12 - 0.035 * Math.abs(i - 6.5) / 6.5, q = spot(H, a, line(a) + h / 2 - 0.03, -0.085).p; jaw.add(tooth(h, 0.05), ivory, q[0] - J[0], q[1] - J[1], q[2], 0, -a, 0); }
    // The one ornament: a spear of paint from the corner of the mouth to the tail, a thin bright line round it.
    const E = Math.PI - 0.22, mid = (a) => 0.9 + 0.03 * (a - A), wide = (a) => 0.088 * Math.sqrt(clamp((a - A - 0.05) / 0.35, 0, 1)) * (1 - sstep(1.5, E, a)) ;
    for (const s of TWO) { put(hull, paint, (u, v) => { const a = lerp(A + 0.06, E, u); return [s * a, mid(a) + (v * 2 - 1) * wide(a)]; }, { nu: 60, nv: 3, out: 0.0035 }); for (const e of TWO) hull.add(wire(THREE, along(H, (t) => { const a = lerp(A + 0.06, E, t); return [s * a, mid(a) + e * wide(a)]; }, 40, 0.004), 0.0062, 90, 7), S.chrome); }
    tub(hull, S, { pad: S.hide, trim: S.satin, race: S.satin, bolt: S.satin }); duct(hull, S, { duct: S.satin, band: paint }); skids(hull, S, S.satin);
    // Lamps for eyes, faired into the body, half shut.
    const eyes = TWO.map((s) => seat(THREE, H, s * 0.47, 1.06, -0.02));
    TWO.forEach((s, i) => { hull.addM(latheX(THREE, [[-0.03, 0.128], [0.03, 0.118], [0.056, 0.104], [0.06, 0.096], [0.05, 0.09], [0.02, 0.088]], 40), S.chrome, eyes[i]); const lid = new THREE.SphereGeometry(0.104, 32, 14, 0, TAU, 0, Math.PI / 2); lid.scale(0.72, 1, 1); hull.addM(lid, S.chrome, eyes[i].clone().multiply(new THREE.Matrix4().makeTranslation(0.022, 0.026, 0)).multiply(new THREE.Matrix4().makeRotationX(s * 0.36))); });
    // A single tail fin with the lamp let into its edge, and a pair of pipes under it.
    const prof = new THREE.Shape(); prof.moveTo(-0.95, 1.16); prof.bezierCurveTo(-1.25, 1.22, -1.5, 1.34, -1.84, 1.5); prof.bezierCurveTo(-1.84, 1.25, -1.76, 0.95, -1.5, 0.66); prof.lineTo(-1.1, 0.7); prof.closePath();
    const fin = new THREE.ExtrudeGeometry(prof, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.022, bevelSegments: 4, curveSegments: 18 }); fin.translate(0, 0, -0.006); hull.add(fin, paint); hull.add(wire(THREE, [[-1.855, 1.4, 0], [-1.845, 1.28, 0], [-1.81, 1.15, 0]], 0.017, 14, 10), L.light(0xff3a24));
    for (const s of TWO) { hull.add(latheX(THREE, [[0, 0.055], [0.3, 0.055], [0.36, 0.07], [0.37, 0.066], [0.33, 0.05], [0.2, 0.046]], 28), S.chrome, -1.08, 0.5, s * 0.4, 0, Math.PI, 0, 1.25); hull.add(new THREE.CircleGeometry(0.062, 20), S.hole, -1.42, 0.5, s * 0.4, 0, -Math.PI / 2, 0); }

    // Four slim barrels in a square, each in a polished water jacket with brass rings; two flat pans of rounds.
    const hot = hotMetal(L, 'maw', { color: 0x9aa0a6, roughness: 0.2 }), gun = new Part(kit), Q = [[0.044, 0.05], [0.044, -0.05], [-0.044, 0.05], [-0.044, -0.05]];
    gun.add(latheX(THREE, [[-0.3, 0], [-0.3, 0.07], [-0.27, 0.1], [-0.05, 0.112], [0.12, 0.112], [0.2, 0.1], [0.215, 0.09], [0.215, 0]], 40), S.chrome); for (const x of [-0.235, 0.0, 0.17]) gun.add(new THREE.TorusGeometry(x < -0.1 ? 0.104 : x < 0.1 ? 0.1125 : 0.106, 0.008, 8, 40), S.satin, x, 0, 0, 0, Math.PI / 2, 0); gun.add(box(THREE, 0.24, 0.02, 0.07), S.satin, -0.03, 0.112, 0);
    for (const [y, z] of Q) { gun.add(latheX(THREE, [[0.2, 0.034], [0.215, 0.037], [0.9, 0.037], [0.915, 0.032]], 22), S.chrome, 0, y, z); for (const x of [0.25, 0.44, 0.63, 0.86]) gun.add(latheX(THREE, [[x, 0.037], [x + 0.003, 0.0415], [x + 0.017, 0.0415], [x + 0.02, 0.037]], 22), S.satin, 0, y, z); gun.add(latheX(THREE, [[0.9, 0.0175], [1.27, 0.0165], [1.275, 0.021], [1.33, 0.0235], [1.385, 0.032], [1.4, 0.032], [1.398, 0.024], [1.34, 0.0135]], 20), hot, 0, y, z); gun.add(new THREE.CircleGeometry(0.0145, 12), S.hole, 1.345, y, z, 0, Math.PI / 2, 0); }
    for (const x of [0.96, 1.22]) gun.add(W.loft(THREE, [[x, 1], [x + 0.022, 1]].map(([x]) => { const o = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = 0.072 + 0.02 * Math.cos(4 * (a - Math.PI / 4)); o.push([x, Math.cos(a) * r, Math.sin(a) * r]); } return o; }), { caps: true }), S.satin);
    // Water pipes looping back from the jackets.
    for (const s of TWO) gun.add(wire(THREE, [[0.82, 0.05, s * 0.085], [0.78, 0.095, s * 0.115], [0.5, 0.115, s * 0.125], [0.2, 0.11, s * 0.13], [0.06, 0.07, s * 0.12]], 0.0105, 40, 8), S.satin);
    for (const s of TWO) { gun.add(cylZ(THREE, 0.125, 0.07, 36), S.chrome, -0.02, 0.035, s * 0.215); gun.add(new THREE.TorusGeometry(0.125, 0.011, 8, 36), S.satin, -0.02, 0.035, s * 0.252); gun.add(cylZ(THREE, 0.034, 0.1, 16), S.satin, -0.02, 0.035, s * 0.215); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; gun.add(cylZ(THREE, 0.0105, 0.012, 10), S.satin, -0.02 + Math.cos(a) * 0.087, 0.035 + Math.sin(a) * 0.087, s * 0.252); } gun.rod([-0.02, 0.02, s * 0.1], [-0.02, 0.03, s * 0.19], 0.03, S.satin, 14); }
    spade(gun, S, { arm: S.satin, grip: S.hide, trigger: paint }); sights(gun, S, { web: S.satin, top: 0.11 }); gauge(gun, S, { trim: S.satin }, -0.3, 0.14, 0); gun.add(box(THREE, 0.03, 0.07, 0.04), S.satin, -0.285, 0.095, 0);
    return { hull, gun, bar: null, jaw, jawAt: J, hot, quad: Q, lamp: { mat: L.light(0xffe9a8), at: eyes.map((m) => [m.clone().multiply(new THREE.Matrix4().makeTranslation(0.026, 0, 0)), 0.088]), pupil: S.hole, slit: true }, fan: { blade: S.satin, hub: S.chrome, blades: 9 }, carr: { shoe: S.satin, cheek: S.satin, trim: S.dark }, exhaust: TWO.map((s) => [-1.54, 0.5, s * 0.4]), pods: { shell: S.chrome, band: paint, blade: S.satin } };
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
    for (const s of TWO) { const g = group(THREE, s > 0 ? 'podR' : 'podL', -0.15, 0.9, s * 1.53), h = group(THREE, s > 0 ? 'pfR' : 'pfL'); bake(pod(kit, S, D.pods, s), g, null); bake(podFan(kit, S, D.pods), h, null); g.add(h); root.add(g); }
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
    // The fire in the forge is each machine's own: it burns up as the gun gets hot.
    const fire = []; if (tpl.embers) inst.root.traverse((o) => { if (o.isMesh && tpl.embers.includes(o.material)) { o.material = o.material.clone(); fire.push([o.material, o.material.color.clone()]); } });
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
        for (const [m, c] of fire) m.color.copy(c).multiplyScalar(dead ? 0 : (0.62 + 0.75 * Math.max(st.heat || 0, st.lock || 0)) * (0.94 + 0.06 * Math.sin(t * 5.3)));
        if (N.needle) N.needle.rotation.x = (-0.75 + 1.5 * clamp(st.lock > 0 ? 1 : st.heat || 0, 0, 1)) * Math.PI + (st.lock > 0 ? Math.sin(t * 60) * 0.05 : 0);
        // It looks where the gun looks; with nobody in it, about.
        idle = st.look ? 0 : idle + dt; const wx = st.look ? clamp((st.tur || 0) * 0.8, -1, 1) : Math.sin(t * 0.7) * Math.sin(t * 0.31) * 0.8, wy = st.look ? clamp((st.gun || 0) * 1.6, -1, 1) : Math.sin(t * 0.43) * 0.35;
        px += (wx - px) * Math.min(1, dt * 12); py += (wy - py) * Math.min(1, dt * 12);
        for (let i = 0; i < 2; i++) { const q = N['pupil' + i], e = N['eye' + i]; if (q) q.position.set(0.027, py * 0.03, px * 0.034); if (e) e.visible = !dead; }
        if (N.jaw) { const want = dead ? 0.5 : st.lock > 0 ? 0.34 : (st.shot || 9) < 0.18 ? 0.3 + 0.1 * Math.sin(t * 46) : st.look ? 0.15 + 0.02 * Math.sin(t * 2.2) : 0.06; jaw += (want - jaw) * Math.min(1, dt * (want > jaw ? 26 : 9)); N.jaw.rotation.z = -jaw; }
      },
    };
  }
  // Its landing pad, painted on the ground: a dark round, one ring in the owner's colour with a gap at each quarter, the
  // emblem of src/emblem.js in the middle.
  function pad(kit, team) {
    const { THREE } = kit, c = painted('mgx pad' + team, 1024, 1024, (g, r, n) => {
      const T = W.teamOf(team), h = n / 2, badge = RH.emblem && RH.emblem('mgx'); g.clearRect(0, 0, n, n); g.translate(h, h);
      g.fillStyle = 'rgba(38,40,42,.94)'; g.beginPath(); g.arc(0, 0, 500, 0, TAU); g.fill();
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + TAU / 8, k = TAU / 8 - 0.09; g.strokeStyle = T.main; g.lineWidth = 34; g.beginPath(); g.arc(0, 0, 440, a - k, a + k); g.stroke(); g.save(); g.rotate(i / 4 * TAU); g.fillStyle = '#d9dcda'; g.fillRect(412, -9, 88, 18); g.restore(); }
      if (badge) g.drawImage(badge, -330, -330, 660, 660);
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
