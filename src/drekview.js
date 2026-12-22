// The Beerput on screen: the launcher somebody built out of a soil pipe, an enamel chamber pot and a plunger, what it
// fires, what that does to a wall, a coat and above all to the view of whoever gets it in the face, and how it sounds.
// The rules are in src/drek.js.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const TWO = [1, -1];

  // ---------- paint ----------
  function noise(r, n) {
    const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r();
    return (x, y) => {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), at = (p, q) => g[(((q % n) + n) % n) * n + (((p % n) + n) % n)];
      return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b);
    };
  }
  const paint = (n, seed, make) => {
    const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), r = RH.rng(seed), f = make(r, n), o = [0, 0, 0, 255];
    for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) { o[3] = 255; f(x, y, o); im.data[k] = o[0]; im.data[k + 1] = o[1]; im.data[k + 2] = o[2]; im.data[k + 3] = o[3]; }
    g.putImageData(im, 0, 0); c.fine = true; return c;
  };
  // The stuff itself: uneven brown, darker where it lies thick, bits in it.
  const muckTex = () => paint(256, 71, (r, n) => {
    const a = noise(r, 6), b = noise(r, 19), c = noise(r, 64), bits = [];
    for (let i = 0; i < 46; i++) bits.push([r() * n, r() * n, 1.4 + r() * 3.2, r() * 3, r() < 0.55 ? [52, 31, 14] : [128, 90, 46]]);
    return (x, y, o) => {
      const u = x / n, v = y / n, k = clamp(0.5 * a(u * 6, v * 6) + 0.34 * b(u * 19, v * 19) + 0.3 * c(u * 64, v * 64) - 0.06, 0, 1);
      o[0] = lerp(126, 62, k); o[1] = lerp(82, 36, k); o[2] = lerp(38, 14, k);
      for (const [p, q, s, w, col] of bits) { const dx = (x - p) * Math.cos(w) + (y - q) * Math.sin(w), dy = (y - q) * Math.cos(w) - (x - p) * Math.sin(w), d = Math.hypot(dx / 1.7, dy) / s; if (d < 1) { const t = ss(1, 0.6, d); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], col[i], t); } }
    };
  });
  // Cast iron that has lain in the ground: near black, rust coming through in blooms, chalky where it stood in water.
  const ironTex = () => paint(256, 23, (r, n) => {
    const a = noise(r, 5), b = noise(r, 13), c = noise(r, 60), d = noise(r, 128);
    return (x, y, o) => {
      const u = x / n, v = y / n, g = d(u * 128, v * 128), rust = ss(0.5, 0.78, 0.55 * a(u * 5, v * 5) + 0.35 * b(u * 13, v * 13) + 0.2 * g), lime = ss(0.7, 0.95, b(v * 13 + 4, u * 13) * 0.7 + c(u * 60, v * 60) * 0.35);
      const k = 0.82 + 0.36 * g - 0.16 * c(u * 60, v * 60);
      o[0] = lerp(lerp(66, 128, rust), 150, lime * 0.5) * k; o[1] = lerp(lerp(63, 70, rust), 142, lime * 0.5) * k; o[2] = lerp(lerp(60, 38, rust), 124, lime * 0.5) * k;
    };
  });
  // Old enamel: milk white gone yellow, hair cracks, chips down to the iron with a rusty edge, brown runs.
  const enamelTex = () => paint(512, 9, (r, n) => {
    const a = noise(r, 5), b = noise(r, 40), w = noise(r, 9), run = noise(r, 26), chips = [];
    for (let i = 0; i < 15; i++) chips.push([r() * n, r() * n, 3 + r() * r() * 22]);
    return (x, y, o) => {
      const u = x / n, v = y / n, t = a(u * 5, v * 5), crack = Math.abs(w(u * 9 + b(u * 40, v * 40) * 0.12, v * 9) - 0.5) < 0.0035 ? 0.86 : 1, st = ss(0.6, 0.95, 0.7 * run(v * 26, u * 3) + 0.3 * a(u * 5 + 2, v * 5)) * 0.42;
      o[0] = lerp(236, 214, t) * crack; o[1] = lerp(230, 200, t) * crack; o[2] = lerp(212, 160, t) * crack;
      o[0] = lerp(o[0], 128, st); o[1] = lerp(o[1], 88, st); o[2] = lerp(o[2], 42, st);
      for (const [p, q, s] of chips) {
        let dx = Math.abs(x - p), dy = Math.abs(y - q); dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy);
        const d = Math.hypot(dx, dy) / s + (b(u * 40, v * 40) - 0.5) * 0.7; if (d > 1.35) continue;
        const e = ss(1.35, 1, d), m = ss(0.98, 0.9, d); o[0] = lerp(lerp(o[0], 150, e * 0.8), 44, m); o[1] = lerp(lerp(o[1], 84, e * 0.8), 38, m); o[2] = lerp(lerp(o[2], 40, e * 0.8), 34, m);
      }
    };
  });

  const MATS = new WeakMap();
  function mats(kit) {
    let M = MATS.get(kit); if (M) return M;
    const { THREE } = kit, L = RH.models.look(kit), rep = (c) => { const t = kit.texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const muck = rep(muckTex());
    M = {
      muck: L.std('drek muck', { map: muck, bumpMap: muck, bumpScale: 0.0025, roughness: 0.24, metalness: 0, envMapIntensity: 1.1 }),
      dry: L.std('drek dry', { map: muck, color: 0xc9b089, bumpMap: muck, bumpScale: 0.004, roughness: 0.92, metalness: 0, envMapIntensity: 0.25 }),
      iron: L.std('drek iron', { map: rep(ironTex()), roughness: 0.74, metalness: 0.45, envMapIntensity: 0.6 }),
      enamel: L.std('drek enamel', { map: rep(enamelTex()), roughness: 0.2, metalness: 0, envMapIntensity: 0.8, side: THREE.DoubleSide }),
      blue: L.std('drek blue', { color: 0x2b4674, roughness: 0.25, metalness: 0, envMapIntensity: 0.8 }),
      cup: L.std('drek cup', { color: 0x8c2d1c, roughness: 0.62, metalness: 0, envMapIntensity: 0.4 }),
      soup: L.std('drek soup', { map: muck, color: 0xa58a72, roughness: 0.12, metalness: 0, envMapIntensity: 1.2, side: THREE.DoubleSide }),
      paper: L.std('drek paper', { color: 0xe9e2d2, roughness: 0.95, metalness: 0, envMapIntensity: 0.3, side: THREE.DoubleSide }),
      glass: new THREE.MeshStandardMaterial({ color: 0xcfd8c4, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.1, envMapIntensity: 1.6, depthWrite: false }),
      face: new THREE.MeshStandardMaterial({ map: kit.texture(dial()), roughness: 0.4 }),
      fly: L.plain(0x14140f, 0.5, 0.1), wing: new THREE.MeshBasicMaterial({ color: 0xdfe6e6, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
    };
    MATS.set(kit, M); return M;
  }
  // The gauge: PRESSURE, from a little to far too much.
  function dial() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128);
    g.fillStyle = '#e7dfc6'; g.beginPath(); g.arc(0, 0, 127, 0, TAU); g.fill(); g.lineWidth = 15; g.strokeStyle = '#a03a22'; g.beginPath(); g.arc(0, 0, 90, -0.55, 0.78); g.stroke();
    g.strokeStyle = g.fillStyle = '#26211a'; for (let i = 0; i <= 20; i++) { const a = 2.36 + (i / 20) * 4.71, l = i % 5 ? 12 : 24; g.lineWidth = i % 5 ? 3 : 6; g.beginPath(); g.moveTo(Math.cos(a) * 110, Math.sin(a) * 110); g.lineTo(Math.cos(a) * (110 - l), Math.sin(a) * (110 - l)); g.stroke(); }
    g.textAlign = 'center'; g.font = 'bold 27px Georgia, serif'; g.fillText('DRUK', 0, 62); g.font = '18px Georgia, serif'; g.fillText('atm', 0, 84);
    g.globalAlpha = 0.35; g.fillStyle = '#6b431c'; for (const [x, y, r] of [[-60, -40, 22], [-40, -54, 13], [54, 66, 17], [-76, 12, 9]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    return c;
  }

  // ---------- lumps, runs and drips ----------
  // A field of soft blobs [x, y, z, rx, ry, rz], melted together, uneven, minus whatever it clings to.
  function heap(Q, blobs, melt, rough) {
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const b of blobs) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], b[i] - b[i + 3]); hi[i] = Math.max(hi[i], b[i] + b[i + 3]); }
    const R = blobs.map((b) => Math.max(b[3], b[4], b[5]) + melt * 2);
    const f = (x, y, z) => {
      let v = 0.05;
      for (let i = 0; i < blobs.length; i++) { const b = blobs[i], dx = x - b[0], dy = y - b[1], dz = z - b[2]; if (dx * dx + dy * dy + dz * dz > R[i] * R[i] * 1.6) continue; v = Q.join(v, Q.egg(x, y, z, b[0], b[1], b[2], b[3], b[4], b[5]), melt); }
      return v + rough * (Math.sin(x * 310 + z * 190) * Math.sin(y * 270 + x * 90) + 0.6 * Math.sin(z * 520 + y * 410 + x * 130));
    };
    return { f, lo, hi };
  }
  function pile(kit, Q, blobs, melt, h, rough) {
    h *= 1.32;
    const H = heap(Q, blobs, melt, rough), e = h * 2.5 + melt * 0.4, g = RH.loot.boneKit(kit.THREE).carve(H.f, H.lo.map((v) => v - e), H.hi.map((v) => v + e), h);
    // Laid on from the three sides, each triangle from the one it faces most; corners are only doubled along the seams.
    const p = g.attributes.position.array, n = g.attributes.normal.array, I = g.index ? g.index.array : Array.from({ length: p.length / 3 }, (_, i) => i), at = new Map(), P = [], N = [], U = [], O = [];
    for (let i = 0; i < I.length; i += 3) {
      const s = [0, 1, 2].map((k) => Math.abs(n[I[i] * 3 + k] + n[I[i + 1] * 3 + k] + n[I[i + 2] * 3 + k])), ax = s[0] > s[1] && s[0] > s[2] ? 0 : s[1] > s[2] ? 1 : 2;
      for (let k = 0; k < 3; k++) { const v = I[i + k], key = v * 3 + ax; let o = at.get(key); if (o === undefined) { at.set(key, (o = P.length / 3)); const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2]; P.push(x, y, z); N.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); U.push((ax === 0 ? z : x) * 9, (ax === 1 ? z : y) * 9); } O.push(o); }
    }
    const q = new kit.THREE.BufferGeometry(); q.setAttribute('position', new kit.THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new kit.THREE.Float32BufferAttribute(N, 3)); q.setAttribute('uv', new kit.THREE.Float32BufferAttribute(U, 2)); q.setIndex(O);
    q.userData.loose = true; return q;
  }
  // A run down the side of a pipe (radius R about y): from angle a0 to a1 (0 is the top, + the near side), swelling at the end.
  const runs = (out, x, a0, a1, w, R, y, t) => {
    const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * R / (w * 0.75)));
    for (let i = 0; i <= n; i++) { const k = i / n, a = lerp(a0, a1, k), s = w * (i === n ? 1.12 : 0.62 + 0.38 * Math.pow(1 - k, 1.6)), th = t * (i === n ? 1.35 : 0.8), wob = Math.sin(k * 5 + x * 90) * w * 0.18; out.push([x + wob, y + Math.cos(a) * R, Math.sin(a) * R, s, lerp(th, s * 1.15, Math.abs(Math.sin(a))), lerp(s, th, Math.abs(Math.sin(a)))]); }
  };

  // ---------- the launcher ----------
  const BASE = new WeakMap(), Y = 0.07, TANK = { x0: -0.06, x1: 0.13, y: 0.112, z: -0.128, r: 0.044 };
  function sculpt(kit) {
    const B = RH.guns.bench(kit, 'drek'), { THREE, Q, steel, brass, rubber, bore } = B, M = mats(kit), r = RH.rng(404), ash = B.wood('#a87a48', '#5c3a1c', 0.62);
    // The pipe: two lengths of cast iron, hubs with a lead joint, flanges bolted together.
    B.turn([[-0.27, 0.0705], [-0.268, 0.079], [-0.262, 0.0815], [-0.236, 0.0815], [-0.231, 0.078], [-0.226, 0.0695], [-0.04, 0.0695]], M.iron, Y, 0, 52);
    B.turn([[-0.04, 0.0695], [-0.0395, 0.0925], [-0.037, 0.0945], [-0.0275, 0.0945], [-0.0262, 0.0932], [-0.0262, 0.09], [-0.0232, 0.09], [-0.0232, 0.0932], [-0.022, 0.0945], [-0.0125, 0.0945], [-0.01, 0.0925], [-0.0095, 0.0695], [0.17, 0.0695], [0.176, 0.0745], [0.182, 0.0835], [0.215, 0.085], [0.219, 0.0835], [0.2205, 0.076], [0.226, 0.0712], [0.4, 0.0695]], M.iron, Y, 0, 52);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.52, y = Y + Math.cos(a) * 0.0835, z = Math.sin(a) * 0.0835; for (const s of TWO) B.hexbolt(s > 0 ? -0.0098 : -0.0393, y, z, 0.0062, 0.0055, i === 4 ? brass : M.iron, s, 0, 0); }
    B.turn([[0.2195, 0.071], [0.2215, 0.0775], [0.2245, 0.0772], [0.227, 0.0705]], B.dull, Y, 0, 48); B.turn([[-0.2265, 0.0705], [-0.2245, 0.0745], [-0.222, 0.0745], [-0.22, 0.0698]], B.dull, Y, 0, 48);
    // Behind the shoulder it swings up like the bend under a sink, and ends in a hub, open.
    { const P = [[-0.255, Y, 0], [-0.292, Y, 0], [-0.328, Y + 0.008, 0], [-0.354, Y + 0.034, 0], [-0.363, Y + 0.068, 0]]; B.wire(P, 0.0625, M.iron, 40, 34); B.put(Q.turn([[0, 0.0625], [0.004, 0.0725], [0.01, 0.0755], [0.034, 0.0755], [0.0385, 0.073], [0.0385, 0.0625], [0.036, 0.0585], [0.0, 0.0585], [0.0, 0]], 44), M.iron, -0.3635, Y + 0.062, 0, 0, 0, Math.PI / 2 + 0.06); B.put(new THREE.CircleGeometry(0.0592, 36), M.iron, -0.3665, Y + 0.074, 0, -Math.PI / 2, 0, 0); B.wire([[-0.3, Y - 0.063, 0], [-0.322, Y - 0.06, 0], [-0.345, Y - 0.05, 0]], 0.0105, M.iron, 10, 12); B.hexbolt(-0.328, Y - 0.066, 0, 0.0125, 0.012, brass, -0.45, -0.9, 0); }
    // Enamel is one sheet, not a tile: laid once round the pot.
    const sheet = (m, k) => { const q = m.geometry.attributes.position, u = m.geometry.attributes.uv; for (let i = 0; i < q.count; i++) u.setXY(i, q.getX(i) * 2.6 + k, Math.abs(Math.atan2(q.getZ(i), q.getY(i))) / Math.PI * 0.98 ); return m; };
    // In front a chamber pot, bottom knocked out: a foot ring, a full belly, a rolled lip with a blue edge.
    sheet(B.turn([[0.386, 0.0705], [0.388, 0.0765], [0.396, 0.0775], [0.4, 0.0735], [0.41, 0.0745], [0.428, 0.0885], [0.452, 0.1005], [0.482, 0.1065], [0.512, 0.1045], [0.536, 0.0985], [0.552, 0.098], [0.566, 0.1045], [0.5785, 0.1155], [0.5845, 0.1185]], M.enamel, Y, 0, 64, 60), 0);
    B.put(new THREE.TorusGeometry(0.1175, 0.0045, 12, 64), M.blue, 0.5862, Y, 0, 0, Math.PI / 2, 0);
    sheet(B.turn([[0.44, 0], [0.446, 0.07], [0.482, 0.1025], [0.512, 0.1005], [0.536, 0.0945], [0.552, 0.094], [0.566, 0.1005], [0.5785, 0.1118], [0.585, 0.115]].map((q) => [q[0], q[1]]).reverse(), M.enamel, Y, 0, 64, 60), 0.4);
    // Its ear: a flat enamelled handle, on the right.
    B.wire([[0.44, Y + 0.012, 0.093], [0.436, Y + 0.02, 0.122], [0.452, Y + 0.022, 0.142], [0.486, Y + 0.018, 0.147], [0.516, Y + 0.01, 0.136], [0.53, Y + 0.004, 0.1]], 0.0088, M.enamel, 46, 12);
    // Pipe clips with wing nuts.
    for (const x of [0.115, 0.34]) { B.turn([[x - 0.01, 0.0697], [x - 0.0092, 0.0728], [x + 0.0092, 0.0728], [x + 0.01, 0.0697]], steel, Y, 0, 50); B.box(0.018, 0.016, 0.004, steel, x, Y + 0.08, 0.0026); B.box(0.018, 0.016, 0.004, steel, x, Y + 0.08, -0.0026); }
    // Trigger and grip: the lever box of an old cistern with a turned handle under it.
    B.plate([[-0.062, 0.006], [0.076, 0.006], [0.07, -0.0215], [-0.054, -0.0225]], 0.034, M.iron, 0, 0.004); for (const s of TWO) for (const x of [-0.044, 0.058]) B.hexbolt(x, -0.0085, s * 0.0168, 0.0048, 0.0036, brass, 0, 0, s);
    const G = Q.body([[0.031, -0.018], [0.0225, -0.036], ['q', 0.0155, -0.06, 0.017, -0.084], ['q', 0.013, -0.11, 0.0065, -0.131], ['q', -0.012, -0.147, -0.0425, -0.143], ['q', -0.0445, -0.1, -0.038, -0.052], [-0.046, -0.018]], (x, y) => 0.0205 + 0.0028 * ss(-0.07, -0.13, y), 0.026); B.carve(G, 0.005, 0.026, ash);
    const rag = B.L.cloth('#8d8468'), W = (x, y, z) => { const t = (x * 0.4 + y) / 0.0135, d = Math.abs(((t % 1) + 1) % 1 - 0.5); return Math.max(G(x, y, z) - 0.003 + 0.0018 * ss(0.3, 0.5, d), y + 0.05, -0.112 - y); }; W.box = [-0.05, -0.115, 0.026, -0.045]; B.carve(W, 0.0042, 0.03, rag);
    B.trigger(0.027, -0.019, 0.078, -0.018, 0.0285, M.iron, brass);
    // The fore-grip is a plunger, stuck to the underside for good.
    B.post([[-0.0445, 0.0135], [-0.043, 0.0195], [-0.033, 0.0215], [-0.029, 0.026], [-0.024, 0.0395], [-0.014, 0.0475], [0.004, 0.0495], [0.008, 0.0475], [0.0085, 0.042]], M.cup, 0.24, 0, 0, 40); for (const y of [-0.021, -0.008]) B.ring(y < -0.01 ? 0.0438 : 0.0492, 0.0016, M.cup, 0.24, y, 0, Math.PI / 2, 0, 0, 44);
    B.post([[-0.154, 0], [-0.154, 0.008], [-0.151, 0.0138], [-0.145, 0.0155], [-0.138, 0.0142], [-0.133, 0.0125], [-0.06, 0.0128], [-0.04, 0.0135]], ash, 0.24, 0, 0, 26);
    // A sack tied over the pipe where it lies on the shoulder.
    { const S = (x, y, z) => { const a = Math.atan2(z, y - Y), q = Math.hypot(y - Y, z), f = 0.0022 * Math.sin(x * 210 + a * 3) + 0.0018 * Math.sin(x * 90 - a * 7), waist = 0.004 * (Math.exp(-Math.pow((x + 0.203) / 0.005, 2)) + Math.exp(-Math.pow((x + 0.082) / 0.005, 2))); return Math.max(Math.abs(q - 0.0735) - 0.0075 - f + waist * 1.2, Math.abs(x + 0.142) - 0.074 - 0.004 * Math.sin(a * 5), y - Y - 0.036 - 0.006 * Math.sin(x * 60)); }; S.box = [-0.225, -0.025, -0.06, 0.115]; B.carve(S, 0.0058, 0.09, rag); }
    for (const x of [-0.203, -0.082]) B.put(new THREE.TorusGeometry(0.0785, 0.0024, 7, 44), B.L.cloth('#b39b62'), x, Y, 0, 0, Math.PI / 2, 0);
    // The jar: brass caps, stay rods, a hose down into the pipe. What is in it is added per gun (below).
    { const T = TANK, c = [T.y, T.z]; for (const [x, s] of [[T.x0, -1], [T.x1, 1]]) { const a = [[0, 0.0425], [0, T.r + 0.0045], [0.003, T.r + 0.006], [0.014, T.r + 0.006], [0.017, T.r + 0.0035], [0.019, 0.032], [0.024, 0.026], [0.024, 0]]; B.put(Q.turn(a, 44), brass, x - s * 0.006, c[0], c[1], 0, s > 0 ? 0 : Math.PI, 0); }
      for (const a of [0.7, 2.4, 3.9, 5.5]) B.wire([[T.x0 - 0.006, c[0] + Math.cos(a) * (T.r + 0.0105), c[1] + Math.sin(a) * (T.r + 0.0105)], [T.x1 + 0.006, c[0] + Math.cos(a) * (T.r + 0.0105), c[1] + Math.sin(a) * (T.r + 0.0105)]], 0.0022, steel, 4, 8);
      for (const x of [T.x0 - 0.0, T.x1 - 0.0]) { B.plate([[x - 0.006, 0.05], [x + 0.006, 0.05], [x + 0.006, 0.11], [x - 0.006, 0.11]], 0.012, M.iron, -0.073, 0.002); }
      B.wire([[T.x1 + 0.016, c[0], c[1]], [T.x1 + 0.044, c[0] - 0.002, c[1]], [T.x1 + 0.062, c[0] - 0.004, c[1] + 0.012], [T.x1 + 0.068, c[0] - 0.012, c[1] + 0.036], [T.x1 + 0.07, Y + 0.018, -0.066]], 0.0118, rubber, 40, 16); for (const [x, y, z, ry] of [[T.x1 + 0.028, c[0] - 0.0005, c[1], Math.PI / 2], [T.x1 + 0.069, Y + 0.024, -0.078, 0.2]]) B.put(new THREE.TorusGeometry(0.0125, 0.0022, 8, 24), brass, x, y, z, 0, ry, 0);
      B.post([[0.0, 0.009], [0.008, 0.009], [0.009, 0.0125], [0.02, 0.0125], [0.0215, 0.011], [0.0215, 0]], brass, 0.035, T.y + T.r - 0.002, T.z, 20); }
    // Gauge on a stub of pipe, turned to whoever is shooting.
    B.post([[0.0, 0.0062], [0.03, 0.0062]], brass, -0.095, Y + 0.066, -0.028, 14); B.put(new THREE.SphereGeometry(0.0095, 16, 12), brass, -0.095, Y + 0.098, -0.028);
    { const q = B.put(Q.turn([[-0.009, 0], [-0.009, 0.0185], [-0.006, 0.0225], [0.004, 0.0235], [0.008, 0.0235], [0.009, 0.022], [0.009, 0.02], [0.006, 0.0195]], 36), brass, -0.1, Y + 0.118, -0.034, 0, 0, 0); q.rotation.set(0, Math.PI - 0.35, 0); const d = B.put(new THREE.CircleGeometry(0.0197, 34), M.face, 0, 0, 0); d.position.set(-0.1, Y + 0.118, -0.034); d.rotation.set(0, -Math.PI / 2 - 0.35, 0); d.translateZ(0.0062); d.userData.noFinish = true; }
    // Sights bent from fence wire on two clips: a ring and a post.
    for (const [x, back] of [[0.0, 1], [0.3, 0]]) {
      B.turn([[x - 0.0085, 0.0697], [x - 0.0078, x ? 0.0726 : 0.0726], [x + 0.0078, 0.0726], [x + 0.0085, 0.0697]], back ? M.iron : steel, Y, 0, 48);
      B.box(0.013, 0.012, 0.026, M.iron, x, Y + 0.0765, 0);
      if (back) { B.wire([[x, Y + 0.08, -0.009], [x, 0.17, -0.0085], [x, 0.188, -0.003], [x, 0.1945, 0]], 0.0021, steel, 24, 8); B.wire([[x, Y + 0.08, 0.009], [x, 0.17, 0.0085], [x, 0.188, 0.003], [x, 0.1945, 0]], 0.0021, steel, 24, 8); B.put(new THREE.TorusGeometry(0.0096, 0.0021, 8, 28), steel, x, 0.205, 0, 0, Math.PI / 2, 0); }
      else { B.wire([[x, Y + 0.08, 0], [x + 0.0035, 0.165, 0.002], [x - 0.002, 0.182, -0.0014], [x, 0.205, 0]], 0.0017, steel, 24, 8); B.wire([[x, 0.156, -0.0125], [x, 0.18, -0.0165], [x, 0.205, -0.0155], [x, 0.219, -0.009], [x, 0.2235, 0], [x, 0.219, 0.009], [x, 0.205, 0.0155], [x, 0.18, 0.0165], [x, 0.156, 0.0125]], 0.002, steel, 50, 8); }
    }
    // On the right: a roll on a bent wire, for afterwards.
    { const rx = -0.135, ry = Y + 0.018, rz = 0.13; B.put(Q.turn([[-0.043, 0.0165], [-0.043, 0.0365], [-0.0415, 0.038], [0.0415, 0.038], [0.043, 0.0365], [0.043, 0.0165], [-0.043, 0.0165]], 36), M.paper, rx, ry, rz); B.put(Q.turn([[-0.0425, 0.0168], [0.0425, 0.0168]].reverse(), 24), B.L.cloth('#9a7a50'), rx, ry, rz); for (const s of TWO) for (const q of [0.022, 0.0275, 0.0325]) B.put(new THREE.TorusGeometry(q, 0.0005, 5, 34), B.L.plain(0xb7ad98, 1, 0), rx + s * 0.0432, ry, rz, 0, Math.PI / 2, 0);
      B.wire([[rx + 0.062, Y + 0.02, 0.066], [rx + 0.062, ry + 0.006, 0.1], [rx + 0.06, ry, rz - 0.006], [rx + 0.052, ry, rz], [rx - 0.05, ry, rz], [rx - 0.056, ry + 0.004, rz], [rx - 0.056, ry + 0.012, rz]], 0.0026, steel, 60, 8);
      // One sheet hangs off it, used.
      const n = 14, P = [], U = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= 4; j++) { const t = i / n, w = j / 4 - 0.5, a = -0.2 + Math.min(1, t * 3.2) * 1.8; const y = t < 0.31 ? ry + Math.cos(a) * 0.0388 : ry - 0.001 - (t - 0.31) * 0.125, z = t < 0.31 ? rz + Math.sin(a) * 0.0388 : rz + 0.0388 + 0.007 * Math.sin((t - 0.31) * 7 + w); P.push(rx + w * 0.083 + (t > 0.31 ? 0.005 * Math.sin(t * 5) : 0), y + (i === n ? 0.004 * Math.sin(j * 2.2) : 0), z + 0.002 * Math.sin(w * 9 + t * 4)); U.push(j / 4, t); if (i && j) { const c = i * 5 + j; I.push(c - 6, c - 5, c, c - 6, c, c - 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); g.userData.loose = true; B.put(g, M.paper); }
    // A chain down from the lever, with a turned pull on the end.
    B.wire([[-0.05, Y + 0.055, 0.046], [-0.05, Y + 0.062, 0.075], [-0.052, Y + 0.058, 0.1]], 0.0042, brass, 14, 9);
    for (let i = 0; i < 13; i++) B.put(new THREE.TorusGeometry(0.0046, 0.0012, 6, 12), brass, -0.052, Y + 0.05 - i * 0.0076, 0.1, 0, i % 2 ? Math.PI / 2 : 0, 0).scale.y = 1.25;
    B.post([[-0.043, 0], [-0.043, 0.006], [-0.04, 0.0095], [-0.031, 0.0105], [-0.02, 0.0072], [-0.012, 0.0085], [-0.004, 0.0062], [0, 0.003], [0, 0]], ash, -0.052, Y - 0.046, 0.1, 22);

    // And over all of it, the reason for the name. Thick and wet where it came out or leaked, dried on elsewhere.
    const wet = [], old = [], j = (a) => (r() - 0.5) * 2 * a;
    // Round the lip of the pot: a rope of it, with runs over the edge and down the belly.
    const lip = []; for (let i = 0; i < 34; i++) { const a = (i / 34) * TAU, low = 0.5 - 0.5 * Math.cos(a), t = 0.0065 + 0.0075 * low + j(0.0028); if (r() < 0.2 * (1 - low)) continue; lip.push([0.5815 + j(0.005), Y + Math.cos(a) * 0.1135, Math.sin(a) * 0.1135, 0.009 + low * 0.005, t * 1.5, t * 1.5]); }
    for (const [a, l] of [[2.0, 0.05], [2.55, 0.034], [3.0, 0.062], [3.5, 0.03], [4.15, 0.055], [1.2, 0.022], [5.0, 0.028]]) for (let i = 0; i < 7; i++) { const t = i / 6, s = i === 6 ? 0.0095 : 0.0075 - 0.0025 * t; lip.push([0.585 + 0.004 * Math.sin(t * 3), Y + Math.cos(a) * 0.118 - t * l, Math.sin(a) * 0.118, s * 0.9, s * 1.35, s]); }
    B.put(pile(kit, Q, lip, 0.007, 0.0043, 0.0005), M.muck);
    // What is still in the pot.
    const inn = []; for (let i = 0; i < 30; i++) { const a = Math.PI + j(1.5), q = 0.03 + r() * 0.055; inn.push([0.47 + r() * 0.075, Y + Math.cos(a) * q - 0.012, Math.sin(a) * q, 0.014 + r() * 0.012, 0.012 + r() * 0.012, 0.014 + r() * 0.012]); } B.put(pile(kit, Q, inn, 0.012, 0.0058, 0.0009), M.muck);
    // Down the outside of the belly.
    for (const [x, a0, a1, w] of [[0.455, 0.35, 2.2, 0.0105], [0.495, 0.1, 1.35, 0.0125], [0.515, -0.3, -1.9, 0.011], [0.47, -0.6, -2.5, 0.0085], [0.437, 0.9, 2.7, 0.008]]) runs(wet, x, a0, a1, w, x < 0.45 ? 0.094 : 0.105, Y, 0.0062);
    // Leaking joints and flange.
    for (const [x, R] of [[0.222, 0.0745], [-0.0245, 0.0915]]) for (let i = 0; i < 6; i++) { const a = -2.6 + i * 1.02 + j(0.3); runs(wet, x + j(0.006), a, a + Math.sign(a || 1) * (0.5 + r() * 0.8), 0.0078 + r() * 0.005, R, Y, 0.0058); }
    for (const [x, a0, a1, w] of [[0.06, 0.15, 1.7, 0.0115], [0.142, -0.5, 0.9, 0.013], [0.285, 0.2, 2.0, 0.0105], [0.372, -0.2, -1.6, 0.011], [0.265, -0.4, -1.9, 0.0095], [0.325, 0.5, 1.5, 0.008], [0.028, 0.6, 1.25, 0.0075]]) runs(wet, x, a0, a1, w, 0.0705, Y, 0.006);
    { const at = [[], [], []]; for (const b of wet) at[b[0] < 0.1 ? 0 : b[0] < 0.31 ? 1 : 2].push(b); for (const l of at) B.put(pile(kit, Q, l, 0.006, 0.0043, 0.0005), M.muck); }
    // A real heap on top, where the jar was filled in a hurry, and drops hanging off the bottom.
    const top = []; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, q = 0.021; top.push([0.168 + Math.cos(a) * q, Y + 0.073, Math.sin(a) * q * 0.9 + 0.006, 0.0165, 0.0105, 0.0165]); } for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.4; top.push([0.166 + Math.cos(a) * 0.0125, Y + 0.0865, Math.sin(a) * 0.012 + 0.006, 0.0125, 0.0088, 0.0125]); } top.push([0.167, Y + 0.098, 0.0065, 0.0115, 0.0092, 0.0115], [0.1655, Y + 0.107, 0.0075, 0.0068, 0.007, 0.0068], [0.1615, Y + 0.1125, 0.0085, 0.0034, 0.0042, 0.0034]); B.put(pile(kit, Q, top, 0.0045, 0.0034, 0.0005), M.muck);
    const hang = []; for (const [x, l, w] of [[-0.024, 0.026, 0.0085], [0.222, 0.0, 0], [0.31, 0.028, 0.008], [0.155, 0.02, 0.0075], [0.37, 0.018, 0.0065], [0.485, 0.03, 0.0095], [0.52, 0.018, 0.007]]) { if (!w) continue; const y = Y - (x > 0.43 ? 0.105 : x < 0 ? 0.0935 : 0.0695); for (let i = 0; i < 6; i++) { const t = i / 5; hang.push([x + j(0.0006), y - t * l, 0.002, i === 5 ? w : w * (1 - 0.6 * t), w * 0.95, i === 5 ? w : w * (1 - 0.6 * t)]); } } B.put(pile(kit, Q, hang, 0.004, 0.0036, 0.0002), M.muck);
    // Old spatters, dried pale: on the sack, the box, the plunger, the jar's caps, the roll.
    for (let i = 0; i < 46; i++) { const x = -0.27 + r() * 0.67, a = j(2.2), R = 0.0702 + (x < -0.07 && x > -0.21 ? 0.0085 : 0), s = 0.0035 + r() * r() * 0.0095; old.push([x, Y + Math.cos(a) * R, Math.sin(a) * R, s * (1 + r() * 0.6), lerp(0.0028, s, Math.abs(Math.sin(a))), lerp(s, 0.0028, Math.abs(Math.sin(a)))]); }
    for (let i = 0; i < 9; i++) old.push([0.24 + j(0.035), -0.012 + j(0.014), (r() < 0.5 ? 1 : -1) * 0.044, 0.004 + r() * 0.005, 0.004 + r() * 0.005, 0.0035]); for (let i = 0; i < 6; i++) old.push([-0.03 + j(0.04), -0.008 + j(0.01), (i % 2 ? 1 : -1) * 0.0175, 0.0055, 0.0045, 0.0026]);
    B.put(pile(kit, Q, old, 0.003, 0.0034, 0.0004), M.dry);
    const more = [[-0.135, Y + 0.058, 0.126, 0.015, 0.0032, 0.0105], [-0.122, Y + 0.057, 0.132, 0.008, 0.003, 0.007], [-0.128, Y - 0.05, 0.1705, 0.0125, 0.012, 0.0032], [-0.14, Y - 0.036, 0.1705, 0.009, 0.013, 0.003], [-0.118, Y - 0.062, 0.171, 0.006, 0.009, 0.003]]; for (let i = 0; i < 12; i++) { const a = -2.6 + i * 0.3; more.push([TANK.x1 + 0.004 + j(0.006), TANK.y + Math.cos(a) * 0.05, TANK.z + Math.sin(a) * 0.05, 0.007 + r() * 0.005, 0.005 + r() * 0.004, 0.005 + r() * 0.004]); } for (let i = 0; i < 7; i++) more.push([0.036 + j(0.014), TANK.y + 0.049 - i * 0.004 * (i % 2), TANK.z + j(0.018), 0.009, 0.005, 0.008]);
    B.put(pile(kit, Q, more, 0.004, 0.0036, 0.0004), M.muck);
    const last = []; for (let i = 0; i < 22; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 0.05; last.push([-0.3665 + Math.cos(a) * q, Y + 0.071 + j(0.004), Math.sin(a) * q, 0.016, 0.0085, 0.016]); } B.put(pile(kit, Q, last, 0.01, 0.005, 0.0008), M.muck);
    // Maize. There is always maize.
    const corn = new THREE.SphereGeometry(1, 10, 8), cm = B.L.std('drek corn', { color: 0xc99a2e, roughness: 0.35, metalness: 0 }); for (const [x, y, z] of [[0.183, Y + 0.081, 0.0145], [0.155, Y + 0.094, 0.0135], [0.5845, Y - 0.127, 0.012], [0.497, Y + 0.0995, 0.044], [0.142, Y + 0.0745, -0.012], [0.285, Y + 0.052, 0.054], [0.51, Y - 0.06, 0.02], [-0.0225, Y + 0.05, -0.081]]) { const m = B.put(corn, cm, x, y, z, r() * 3, r() * 3, r() * 3); m.scale.set(0.0052, 0.0042, 0.0034); }
    B.mark('BEERPUT No 2', 0.11, 0.055, Y - 0.018, 0.0672, 1, '#d8cfa8', 0.7);
    RH.models.finish(kit, B.g);
    return B.g;
  }

  // The level in the jar: a slice of a cylinder whose top swings.
  function slosh(kit) {
    const { THREE } = kit, N = 46, T = TANK, R = T.r - 0.0025, L = T.x1 - T.x0 - 0.002, P = new Float32Array((N * 4 + 4) * 3), I = [], U = new Float32Array((N * 4 + 4) * 2), geo = new THREE.BufferGeometry();
    // Two ends (fans) and the skin between them; the flat part of each outline is the surface.
    for (let i = 1; i + 1 < N; i++) { I.push(0, i + 1, i, N, N + i, N + i + 1); } for (let i = 0; i < N; i++) { const a = 2 * N + i, b = 2 * N + ((i + 1) % N); I.push(a, b, a + N, b, b + N, a + N); }
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(I); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((T.x0 + T.x1) / 2, T.y, T.z), 0.14);
    const set = (level, tx, tz) => {
      for (let e = 0; e < 2; e++) {
        const h = clamp(level * 2 - 1 + (e ? tx : -tx), -0.97, 0.97), c = Math.acos(clamp(-h, -1, 1));
        // From one shore under the keel to the other; the last few go back across the surface.
        for (let i = 0; i < N; i++) {
          const k = i / (N - 7); let y, z; if (k <= 1) { const a = -c + 2 * c * k; y = -Math.cos(a) * R; z = Math.sin(a) * R; } else { const q = (i - (N - 7)) / 7, w = Math.sin(c) * R; z = w - 2 * w * q; y = h * R; }
          y += tz * z * (0.4 + 0.6 * Math.abs(z) / R); const m = Math.hypot(y, z); if (m > R) { y *= R / m; z *= R / m; }
          for (const base of [e * N, 2 * N + e * N]) { const o = (base + i) * 3; P[o] = T.x0 + 0.001 + e * L; P[o + 1] = T.y + y; P[o + 2] = T.z + z; U[(base + i) * 2] = e * L * 9; U[(base + i) * 2 + 1] = (y + z) * 9; }
        }
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.uv.needsUpdate = true; geo.computeVertexNormals();
    };
    set(0.8, 0, 0); return { geo, set };
  }

  function build(kit) {
    const { THREE } = kit, M = mats(kit); let base = BASE.get(kit); if (!base) BASE.set(kit, (base = sculpt(kit)));
    const g = base.clone(), T = TANK, soup = slosh(kit);
    const s = new THREE.Mesh(soup.geo, M.soup); s.userData.noFinish = true; g.add(s);
    const film = new THREE.Mesh(new THREE.CylinderGeometry(T.r, T.r, T.x1 - T.x0, 40, 1, true), M.glass); film.rotation.z = Math.PI / 2; film.position.set((T.x0 + T.x1) / 2, T.y, T.z); film.renderOrder = 2; g.add(film);
    const needle = new THREE.Group(), nm = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.0165, 0.0008), M.fly); nm.position.y = 0.0065; needle.add(nm); const hub = new THREE.Group(); hub.position.set(-0.1, Y + 0.118, -0.034); hub.rotation.y = -Math.PI / 2 - 0.35; needle.position.z = 0.0078; hub.add(needle); g.add(hub);
    // Company: four flies that never leave it.
    const flies = []; for (let i = 0; i < 4; i++) { const f = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 8, 6), M.fly); b.scale.set(1.5, 0.9, 0.95); f.add(b); const w = TWO.map((q) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.0046, 8), M.wing); m.scale.set(0.6, 1.2, 1); m.position.set(-0.001, 0.0028, q * 0.0042); f.add(m); return m; }); g.add(f); flies.push({ f, w, a: Math.random() * 9, s: 0.8 + Math.random() * 0.6, at: [[0.17, Y + 0.13, 0], [0.5, Y + 0.05, 0.02], [0.02, Y + 0.1, -0.09], [0.4, Y + 0.12, 0.03]][i] }); }
    let level = 0.86, sx = 0, vx = 0, sz = 0, vz = 0, shot = -9, was = null, press = 0.4;
    g.userData.tick = (dt, st) => {
      const t = (st && st.time) || 0, want = st && st.ammo !== undefined ? 0.1 + 0.76 * clamp(st.ammo, 0, 1) : 0.86;
      dt = Math.min(dt, 0.05); level += (want - level) * (1 - Math.exp(-dt * 3));
      if (st && st.shotAt !== undefined && st.shotAt !== was) { if (was !== null && st.shotAt > 0) { shot = t; vx -= 5; vz += 2; } was = st.shotAt; }
      const mv = (st && st.move) || 0; vx += Math.sin(t * 9.2) * mv * dt * 5; vz += Math.cos(t * 7.1) * mv * dt * 6;
      for (let k = 0; k < 2; k++) { const h = dt / 2; vx += (-150 * sx - 3.4 * vx) * h; sx += vx * h; vz += (-190 * sz - 3.2 * vz) * h; sz += vz * h; }
      sx = clamp(sx, -0.4, 0.4); sz = clamp(sz, -0.6, 0.6); soup.set(level, sx, sz);
      const ready = st && st.ready !== undefined ? st.ready : 1; press += ((0.12 + 0.74 * ready) - press) * (1 - Math.exp(-dt * 9)); needle.rotation.z = 2.36 - press * 4.7 + Math.sin(t * 31) * 0.05 * (0.4 + ready) + Math.sin(t * 7) * 0.03;
      const scare = Math.max(0, 1 - (t - shot) * 1.2) * (shot > 0 ? 1 : 0);
      for (const q of flies) {
        q.a += dt * q.s * (2.4 + scare * 6); const a = q.a, sit = Math.sin(a * 0.31 + q.s * 9) > 0.62 && scare < 0.05, R = 0.032 + 0.018 * Math.sin(a * 0.7) + scare * 0.09;
        if (!sit) { const x = q.at[0] + Math.cos(a * 1.9) * R + Math.sin(a * 5.3) * 0.009, y = q.at[1] + Math.sin(a * 2.7) * R * 0.6 + 0.01 + scare * 0.05, z = q.at[2] + Math.sin(a * 1.4) * R + Math.cos(a * 6.1) * 0.007; q.f.rotation.y = Math.atan2(q.f.position.z - z, x - q.f.position.x); q.f.position.set(x, y, z); }
        const b = sit ? 0.15 : 0.9 * Math.sin(t * 190 + q.s * 20); q.w[0].rotation.x = -1.2 + b; q.w[1].rotation.x = 1.2 - b;
      }
    };
    g.userData.muzzle = 0.6; g.userData.sight = 0.205; g.userData.height = Y;
    g.userData.tick(0.016, { time: 1, ammo: 1 });
    return g;
  }

  // ---------- in flight (faces +z) ----------
  function projectile(kit) {
    const { THREE } = kit, M = mats(kit), g = new THREE.Group(), Q = RH.guns.tools(THREE), blobs = [[0, 0, 0.02, 0.068, 0.064, 0.07], [0.035, 0.02, -0.01, 0.045, 0.04, 0.05], [-0.034, -0.018, 0.0, 0.044, 0.04, 0.052], [0.01, -0.035, 0.035, 0.036, 0.03, 0.036], [-0.02, 0.036, 0.03, 0.035, 0.03, 0.034], [0, 0, -0.06, 0.042, 0.04, 0.05], [0.006, 0.004, -0.115, 0.026, 0.025, 0.045], [0.002, 0.008, -0.17, 0.014, 0.014, 0.036]];
    const geo = pile(kit, Q, blobs, 0.03, 0.0125, 0.0016), blob = new THREE.Mesh(geo, M.muck), bits = []; blob.castShadow = true; g.add(blob);
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.01 + (i % 3) * 0.006, 10, 8), M.muck); g.add(m); bits.push(m); }
    g.userData.glob = (age, grown) => { const w = Math.sin(age * 29) * 0.13; blob.scale.set(1 + w, 1 - w, 1 + Math.sin(age * 18) * 0.1); blob.rotation.z = age * 5; bits.forEach((m, i) => { const a = age * 8 + i * 1.9; m.position.set(Math.cos(a) * 0.055, Math.sin(a) * 0.055, -0.12 - i * 0.06 - Math.sin(age * 11 + i) * 0.02); }); g.scale.setScalar(grown * 1.15); };
    return g;
  }

  // ---------- splats ----------
  // One splat as you would see it on a pane right in front of your eyes: thick, wet, runs hanging from it. Painted
  // from a height field so that it has a lit side, a shine and a thin see-through edge. Runs hang from the middle down.
  const SPLATS = [], KINDS = 6, SIZE = 512;
  function splatCanvas(i) {
    if (SPLATS[i]) return SPLATS[i];
    const n = SIZE, r = RH.rng(9001 + i * 77), nz = noise(r, 16), fine = noise(r, 64), cx = 0.5, cy = 0.37, R = 0.17 + r() * 0.03, H = new Float32Array(n * n), D = new Float32Array(n * n).fill(1);
    const join = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
    // Each shape is only worked out in its own corner of the picture.
    const add = (x0, y0, x1, y1, pad, k, f) => { for (let y = Math.max(0, Math.floor((Math.min(y0, y1) - pad) * n)); y < Math.min(n, (Math.max(y0, y1) + pad) * n); y++) for (let x = Math.max(0, Math.floor((Math.min(x0, x1) - pad) * n)); x < Math.min(n, (Math.max(x0, x1) + pad) * n); x++) { const o = y * n + x, q = f(x / n, y / n); if (q < D[o] + k) D[o] = join(D[o], q, k); } };
    const dot = (x, y, s, a, long) => { const c = Math.cos(a), t = Math.sin(a), l = long || 1; add(x, y, x, y, s * l + 0.03, 0.016, (u, v) => (Math.hypot(((u - x) * c + (v - y) * t) / l, (v - y) * c - (u - x) * t) - s)); };
    const ray = (x0, y0, x1, y1, w0, w1, k) => { const ax = x1 - x0, ay = y1 - y0, l = ax * ax + ay * ay || 1e-6; add(x0, y0, x1, y1, Math.max(w0, w1) + 0.03, k, (u, v) => { const t = clamp(((u - x0) * ax + (v - y0) * ay) / l, 0, 1); return Math.hypot(u - x0 - ax * t, v - y0 - ay * t) - lerp(w0, w1, 1 - (1 - t) * (1 - t)); }); };
    // The middle: a puddle with a ragged edge, burst apart from the point where it struck.
    const lobes = []; for (let k = 0; k < 5; k++) lobes.push([2 + k * 2 + Math.floor(r() * 2), r() * TAU, 0.16 / (1 + k * 0.7)]);
    add(cx, cy, cx, cy, 0.36, 0.02, (u, v) => { const x = u - cx, y = (v - cy) * 1.12, a = Math.atan2(y, x); let q = 1; for (const l of lobes) q += l[2] * Math.sin(a * l[0] + l[1]) * 0.8; return Math.hypot(x, y) - R * q + (nz(u * 14, v * 14) - 0.5) * 0.035; });
    const n1 = 34; for (let k = 0; k < n1; k++) {
      const a = (k / n1) * TAU + r() * 0.3, p = r(), l = R * (0.95 + p * p * 1.35), w = 0.006 + r() * 0.013, c = Math.cos(a), t = Math.sin(a) * 0.9, b = R * 0.72; ray(cx + c * b, cy + t * b, cx + c * l, cy + t * l, w * 1.9, w * 0.32, 0.03);
      if (r() < 0.75) dot(cx + c * (l + 0.006), cy + t * (l + 0.006), w * (0.5 + r() * 0.35), a, 1.6);
      let q = l + 0.02; while (r() < 0.62 && q < 0.47) { q += 0.012 + r() * 0.05; dot(cx + c * q, cy + t * q, (0.0022 + r() * r() * 0.0075), a, 1.3 + r() * 1.4); }
    }
    for (let k = 0; k < 46; k++) { const a = r() * TAU, q = R + Math.sqrt(r()) * (0.47 - R); dot(cx + Math.cos(a) * q, cy + Math.sin(a) * q * 0.8, 0.0014 + r() * r() * r() * 0.012, a, 1 + r()); }
    // Runs: thin, swaying a little, a drop at the end of each.
    for (let k = 0; k < 8; k++) { const x = cx + (r() - 0.5) * R * 2.1, l = 0.08 + r() * 0.42, w = 0.0045 + r() * 0.0085, y = cy + Math.sqrt(Math.max(0, R * R - (x - cx) * (x - cx))) * 0.72, y1 = Math.min(0.965, y + l), sway = (r() - 0.5) * 0.012; ray(x, y - 0.03, x + sway, (y + y1) / 2, w * 2.1, w * 0.9, 0.03); ray(x + sway, (y + y1) / 2, x + sway * 0.4, y1, w * 0.9, w * 0.8, 0.01); dot(x + sway * 0.4, y1, w * 1.55, Math.PI / 2, 1.45); }
    const lumps = []; for (let k = 0; k < 9; k++) { const a = r() * TAU, q = Math.sqrt(r()) * R * 0.85; lumps.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q * 0.85, 0.008 + r() * 0.022, r() * 3]); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const o = y * n + x, u = x / n, v = y / n, d = D[o] + (fine(u * 46, v * 46) - 0.5) * 0.0028; if (d >= 0) continue;
      // A bead round the edge where the wet draws together, a thin uneven film behind it with lumps lying in it.
      const e = Math.min(1, -d / 0.011), g = Math.min(1, -d / 0.05), dx = u - cx, dy = v - cy, a = Math.atan2(dy, dx), q = Math.hypot(dx, dy);
      let h = Math.sqrt(e * (2 - e)) * 0.0105 + 0.0045 * g * (nz(u * 12 + 5, v * 12) + 0.8 * ss(0.02, 0.09, q) * (nz(a * 5 + 8, q * 9) - 0.4));
      for (const l of lumps) { const ex = (u - l[0]) * Math.cos(l[3]) + (v - l[1]) * Math.sin(l[3]), ey = (v - l[1]) * Math.cos(l[3]) - (u - l[0]) * Math.sin(l[3]), k = 1 - (ex * ex / 1.9 + ey * ey) / (l[2] * l[2]) + (fine(u * 60, v * 60) - 0.5) * 0.5 + (nz(u * 40, v * 40) - 0.5) * 1.3; if (k > 0) h += Math.sqrt(k) * Math.min(1, k * 1.6) * l[2] * 0.24; }
      H[o] = h + (fine(u * 60, v * 60) - 0.5) * 0.0012 * g + 0.0006;
    }
    SPLATS[i] = paint(n, 5 + i, (q, m) => {
      const a = noise(q, 5), b = noise(q, 22), c = noise(q, 64), at = (x, y) => H[clamp(y, 0, m - 1) * m + clamp(x, 0, m - 1)];
      return (x, y, o) => {
        const h = at(x, y); if (h <= 0) { o[0] = 58; o[1] = 34; o[2] = 14; o[3] = 0; return; }
        const gx = (at(x + 1, y) - at(x - 1, y)) * m * 0.5, gy = (at(x, y + 1) - at(x, y - 1)) * m * 0.5, l = 1 / Math.hypot(gx, gy, 1), nx = -gx * l, ny = -gy * l, u = x / m, v = y / m;
        const lit = clamp(nx * -0.5 + ny * -0.6 + l * 0.62, 0, 1), hz = clamp(nx * -0.28 + ny * -0.46 + l * 0.843, 0, 1), sp = Math.pow(hz, 90) * 0.8 * ss(0.12, 0.5, Math.hypot(gx, gy)) + Math.pow(hz, 14) * 0.07, k = clamp(0.62 * a(u * 5, v * 5) + 0.3 * b(u * 22, v * 22) + 0.18 * c(u * 64, v * 64) - 0.05, 0, 1), thick = ss(0.002, 0.0145, h);
        // Thin it is ochre and lets light through; thick it is nearly black.
        const R0 = lerp(lerp(132, 104, k), lerp(84, 44, k), thick), G0 = lerp(lerp(88, 62, k), lerp(51, 25, k), thick), B0 = lerp(lerp(34, 22, k), lerp(20, 9, k), thick), s = 0.45 + 0.86 * lit;
        o[0] = clamp(R0 * s + sp * 225, 0, 255); o[1] = clamp(G0 * s + sp * 214, 0, 255); o[2] = clamp(B0 * s + sp * 190, 0, 255); o[3] = 255 * lerp(0.84, 1, thick) * ss(0.0004, 0.0052, h);
      };
    });
    return SPLATS[i];
  }
  // Which cells of a coarse grid a splat of kind i covers, for keeping count of how much of the view is gone.
  const MASKS = [], MG = 32;
  function mask(i) {
    if (MASKS[i]) return MASKS[i];
    const c = splatCanvas(i), d = c.getContext('2d').getImageData(0, 0, SIZE, SIZE).data, o = new Uint8Array(MG * MG);
    for (let y = 0; y < MG; y++) for (let x = 0; x < MG; x++) { const p = Math.floor(((y + 0.5) / MG) * SIZE) * SIZE + Math.floor(((x + 0.5) / MG) * SIZE); o[y * MG + x] = d[p * 4 + 3] > 120 ? 1 : 0; }
    return (MASKS[i] = o);
  }
  const GW = 96, GH = 54;
  // Adds splats to a view until `share` more of it is covered.
  function fling(S, share, aspect) {
    const need = Math.min(GW * GH, Math.round((S.cover + share) * GW * GH)); let have = 0; for (const c of S.grid) have += c;
    const born = S.t; S.cover += share;
    for (let k = 0; k < 90 && have < need; k++) {
      // The first of a load is a big one near the middle; the last few fill in what is asked for.
      const kind = Math.floor(Math.random() * KINDS), gap = (need - have) / (GW * GH), m = mask(kind);
      let best = null;
      for (let q = 0; q < 14; q++) {
        const s = k === 0 ? 0.5 + Math.random() * 0.12 : k < 3 ? 0.3 + Math.random() * 0.14 : 0.16 + Math.random() * 0.2 + Math.sqrt(gap) * 0.35, w = s, h = w * aspect, x = k === 0 ? 0.3 + Math.random() * 0.4 : Math.random(), y = k === 0 ? 0.3 + Math.random() * 0.3 : Math.random();
        let gain = 0, tot = 0; for (let j = 0; j < MG; j++) for (let i = 0; i < MG; i++) { if (!m[j * MG + i]) continue; tot++; const gx = Math.floor((x + ((i + 0.5) / MG - 0.5) * w) * GW), gy = Math.floor((y + ((j + 0.5) / MG - 0.37) * h) * GH); if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue; if (!S.grid[gy * GW + gx]) gain++; }
        const cells = gain * (w * GW / MG) * (h * GH / MG), v = (cells > need - have + 90 ? -cells : cells) + (S.cover < 0.6 ? (gain / (tot || 1)) * 60 : 0); if (!best || v > best.v) best = { v, x, y, w, h, cells };
      }
      const b = best; for (let gy = Math.max(0, Math.floor((b.y - 0.37 * b.h) * GH)); gy < Math.min(GH, (b.y + 0.63 * b.h) * GH); gy++) for (let gx = Math.max(0, Math.floor((b.x - b.w / 2) * GW)); gx < Math.min(GW, (b.x + b.w / 2) * GW); gx++) { const i = Math.floor((((gx + 0.5) / GW - b.x) / b.w + 0.5) * MG), j = Math.floor((((gy + 0.5) / GH - b.y) / b.h + 0.37) * MG); if (i < 0 || j < 0 || i >= MG || j >= MG || !m[j * MG + i]) continue; const c = gy * GW + gx; if (!S.grid[c]) { S.grid[c] = 1; have++; } }
      S.list.push({ kind, x: b.x, y: b.y, w: b.w, h: b.h, flip: Math.random() < 0.5 ? -1 : 1, born: born + (k === 0 ? 0 : Math.random() * 0.09), sag: 0.6 + Math.random(), go: Math.random() });
    }
  }
  const pane0 = () => ({ grid: new Uint8Array(GW * GH), list: [], cover: 0, t: 0 });

  // left: seconds until it has all run off.
  function drawSplats(S, g, W, H, left) {
    g.clearRect(0, 0, W, H);
    const out = clamp(1 - left / 0.9, 0, 1);
    for (const s of S.list) {
      const age = S.t - s.born; if (age < 0) continue;
      const pop = age < 0.09 ? 0.55 + 0.5 * (age / 0.09) : 1 + 0.05 * Math.exp(-(age - 0.09) * 16), w = s.w * W * pop, h = s.h * H * pop, slip = (0.012 * age * s.sag + 0.55 * out * out * (0.5 + s.go)) * H, long = 1 + Math.min(0.5, age * 0.13 * s.sag) + out * 0.9;
      const c = splatCanvas(s.kind), mid = Math.round(SIZE * 0.4), x = s.x * W, y = s.y * H + slip, y0 = y - h * 0.37, hm = h * (mid / SIZE);
      g.globalAlpha = 1 - ss(0.35, 1, out); g.save(); g.translate(x, 0); g.scale(s.flip, 1);
      // The lower half is drawn out as it runs down.
      g.drawImage(c, 0, 0, SIZE, mid + 1, -w / 2, y0, w, hm + 1); g.drawImage(c, 0, mid, SIZE, SIZE - mid, -w / 2, y0 + hm, w, (h - hm) * long);
      g.restore();
    }
    g.globalAlpha = 1;
  }

  // ---------- in the world ----------
  const HUES = [0x5a3516, 0x6b421d, 0x44260e, 0x7a5228];
  function spray(fx, x, y, z, n, v, dx, dy, dz, k, big) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = rnd(-0.4, 1), s = v * rnd(0.3, 1), f = (k || 0) * rnd(0.4, 1.1), h = Math.sqrt(Math.max(0, 1 - u * u)); fx.smoke.add(x, y, z, Math.cos(a) * h * s + (dx || 0) * f, u * s + (dy || 0) * f, Math.sin(a) * h * s + (dz || 0) * f, { color: HUES[Math.floor(Math.random() * HUES.length)], size: rnd(0.04, 0.1) * (big || 1), end: 0.03, life: rnd(0.5, 1.1), alpha: 1, gravity: 9, drag: 0.4, floor: true }); }
  }
  const TEX = new WeakMap();
  function mark(fx, x, y, z, nx, ny, nz, size) {
    const kit = fx.kit; if (!kit) return; let l = TEX.get(kit); if (!l) { l = [0, 1, 2].map((i) => kit.texture(splatCanvas(i))); TEX.set(kit, l); }
    const d = fx.decals[fx.nextDecal]; fx.decal(x, y, z, nx, ny, nz, size, false, 0xffffff, 0.97); d.m.material.map = l[Math.floor(Math.random() * l.length)]; d.m.material.color.setRGB(2.3, 2.15, 1.9);
    // On a wall the runs hang down.
    if (Math.abs(ny) < 0.5) { const o = d.m.position, up = fx.over ? -1 : 1; d.m.up.set(0, up, 0); d.m.lookAt(o.x + nx, o.y, o.z + nz); d.m.up.set(0, 1, 0); }
  }
  function splash(e, game, fx) {
    const M = RH.M, x = e.x * M, y = e.z * M, z = e.y * M;
    spray(fx, x, y, z, e.body ? 34 : 42, 3.4, -(e.dx || 0), 0.5, -(e.dy || 0), 1.4, 1.15);
    for (let i = 0; i < 5; i++) fx.smoke.add(x, y, z, rnd(-0.7, 0.7), rnd(0.1, 0.8), rnd(-0.7, 0.7), { color: 0x6f5a32, size: 0.2, end: 0.9, life: rnd(0.7, 1.2), alpha: 0.3, drag: 2, soft: true });
    if (e.body) { const f = game.floorUnder ? game.floorUnder(e.x, e.y, e.z) : 0; if (e.z - f < 110 && f > -500) for (let i = 0; i < 3; i++) mark(fx, x + rnd(-0.6, 0.6), f * M, z + rnd(-0.6, 0.6), 0, 1, 0, rnd(0.35, 0.8)); return; }
    const flat = e.up || e.under, nx = flat ? 0 : e.nx, ny = e.up ? 1 : e.under ? -1 : 0, nz = flat ? 0 : e.ny; mark(fx, x, y, z, nx, ny, nz, 1.75);
    const l = Math.hypot(nx, nz) || 1; for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, r = rnd(0.55, 1.15), c = Math.cos(a) * r, s = Math.sin(a) * r, py = y + (flat ? 0 : s); if (!flat && py < 0.1) continue; mark(fx, x + (flat ? c : (-nz / l) * c), py, z + (flat ? s : (nx / l) * c), nx, ny, nz, rnd(0.2, 0.5)); }
  }
  function shotFx(fx, m, dir, p, dim) {
    spray(fx, m.x, m.y, m.z, Math.round(5 + 14 * dim), 1, dir.x, dir.y, dir.z, 5, 0.7);
    for (let i = 0; i < 4; i++) fx.smoke.add(m.x, m.y, m.z, dir.x * rnd(0.6, 2) + rnd(-0.3, 0.3), dir.y * 1.2 + rnd(0, 0.5), dir.z * rnd(0.6, 2) + rnd(-0.3, 0.3), { color: 0x7d6a3a, size: 0.1, end: 0.65 * (0.5 + 0.5 * dim), life: rnd(0.6, 1.1), alpha: 0.26, drag: 2.4, gravity: -0.15, soft: true });
  }
  // Whoever is covered in it leaves a trail of drops.
  function drip(fx, game, p, dt) {
    if (!p.alive || !(p.muckT > 0) || (p.veh >= 0 && game.shielded && game.shielded(p))) return;
    if (Math.random() > dt * (6 + 22 * p.muck)) return;
    const M = RH.M, a = Math.random() * TAU, r = rnd(0.08, 0.26), up = p.inv ? -1 : 1;
    fx.smoke.add(p.x * M + Math.cos(a) * r, (p.z + up * rnd(38, 68)) * M, p.y * M + Math.sin(a) * r, p.vx * M * 0.5, 0, p.vy * M * 0.5, { color: HUES[Math.floor(Math.random() * HUES.length)], size: rnd(0.035, 0.07), end: 0.03, life: 0.7, alpha: 1, gravity: 9 * up, floor: true });
  }
  // A cap of it that sits on a head: hangs over the brow and down the back.
  const CAP = new WeakMap();
  function cap(kit) {
    let c = CAP.get(kit); if (!c) {
      const Q = RH.guns.tools(kit.THREE), r = RH.rng(31), l = []; for (let i = 0; i < 26; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 0.088; l.push([Math.cos(a) * q, 0.088 - q * q * 4.6, Math.sin(a) * q, 0.03, 0.019, 0.03]); } for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r() * 0.4, d = 0.045 + r() * 0.085; for (let k = 0; k <= 6; k++) { const t = k / 6, s = k === 6 ? 0.0145 : 0.0125 - 0.004 * t; l.push([Math.cos(a) * 0.099, 0.05 - t * d, Math.sin(a) * 0.099, s, s * 1.3, s]); } }
      c = pile(kit, Q, l, 0.016, 0.0085, 0.0008); CAP.set(kit, c);
    }
    const m = new kit.THREE.Mesh(c, mats(kit).muck); m.castShadow = true; return m;
  }

  // Once a frame: the splashes of this step, the drops, and the cap on every head that took one.
  function world(view, game, dt) {
    for (const e of game.events) if (e.type === 'dreksplat') splash(e, game, view.fx);
    view.fighters.forEach((f, i) => {
      const p = game.players[i], on = !!(p && p.alive && p.muckT > 0); if (p) drip(view.fx, game, p, dt);
      let c = f.muckCap; if (!on && !(c && c.visible)) return;
      if (!c) { c = f.muckCap = cap(view.gear); const at = CROWN[f.kind] || CROWN[0]; c.position.set(at[0], at[1], 0); c.fit = at[2]; f.bones.find((b) => b.name === 'head').add(c); }
      c.visible = on; if (on) { const k = ss(0, 0.5, p.muckT) * (0.82 + 0.18 * Math.min(1, p.muck / 0.5)); c.scale.setScalar(k * c.fit); }
    });
  }
  // Where the crown of the head sits from the neck, and how wide it is, for each set of clothes: cap, hood, hat.
  const CROWN = [[-0.026, 0.158, 1.1], [-0.032, 0.172, 1.16], [-0.024, 0.172, 1.08]];

  RH.drekview = { build, projectile, shotFx, splash, world, drip, cap, mark, splatCanvas, mask, fling, drawSplats, pane0, KINDS };

  // ---------- sound ----------
  if (RH.Sound) {
    const S2 = RH.Sound.prototype, orig = S2.consume;
    // A fat wet slap with a long tail of drips.
    S2.drekSlap = function (v, pan, at, p) { at = at || 0; this.tone(0.34 * v, 0.14, 150 * p, 46 * p, 'sine', pan, at); this.hiss(0.32 * v, 0.1, 620 * p, 'bandpass', pan, 1.3, at); this.hiss(0.2 * v, 0.26, 300 * p, 'bandpass', pan, 2.6, at + 0.03); this.hiss(0.09 * v, 0.2, 1900 * p, 'bandpass', pan, 2, at + 0.05); for (let i = 0; i < 4; i++) this.tone(0.07 * v, 0.05, 300 + Math.random() * 300, 150, 'sine', pan, at + 0.16 + i * 0.09 + Math.random() * 0.05, 0.006); };
    S2.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !this.on || !game) return;
      const base = quiet ? 0.2 : 1, ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const ev of events) {
        if (ev.type !== 'dreksplat' && ev.type !== 'muck' && ev.type !== 'drekprize') continue;
        const mine = ear && ev.id === ear.id; let v = base, pan = 0;
        if (ear && !mine) { if (ev.type !== 'dreksplat') continue; const s = RH.spatial ? RH.spatial(ev, ear, { ref: 420, max: 1800 }, game, true) : { pan: 0, gain: 1 }; pan = s.pan; v *= s.gain; if (v <= 0) continue; }
        this.mf = 0; this.wet = 0.14;
        if (ev.type === 'dreksplat') this.drekSlap(v, pan, 0, 0.9 + Math.random() * 0.25);
        // In your own face: close, dull, and the world goes quiet behind it for a blink.
        else if (ev.type === 'muck' && mine) { this.drekSlap(1.25 * base, 0, 0, 0.72); this.hiss(0.2 * base, 0.5, 240, 'lowpass', 0, 0, 0.05); this.tone(0.1 * base, 0.22, 190, 120, 'triangle', 0, 0.2, 0.03); }
        // Three out of three: the cistern fills up again.
        else if (ev.type === 'drekprize' && mine) { for (let i = 0; i < 6; i++) this.tone(0.11 * base, 0.08, 170 + i * 55, 330 + i * 95, 'sine', 0, i * 0.07, 0.012); this.tone(0.12 * base, 0.35, 660, 990, 'triangle', 0, 0.44, 0.02); }
      }
    };
  }

  // ---------- on your own screen ----------
  if (RH.Hud) {
    const H = RH.Hud.prototype, orig = H.update;
    H.update = function (game, view, dt) {
      orig.call(this, game, view, dt);
      for (const pane of this.panes) {
        const me = game.players[pane.id], n = me && me.alive && !game.over && me.muckT > 0 ? me.muck : 0, S = pane.muck || (pane.muck = pane0());
        if (!(n > 0)) { if (S.on) { S.on = false; S.list.length = 0; S.grid.fill(0); S.cover = 0; pane.muckBox.style.display = 'none'; } continue; }
        if (!pane.muckBox) { const c = document.createElement('canvas'); c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none'; pane.node.insertBefore(c, pane.node.firstChild); pane.muckBox = c; pane.muckG = c.getContext('2d'); }
        const c = pane.muckBox, k = Math.min(1.5, (globalThis.devicePixelRatio || 1), 1920 / (pane.w || 1280)), W = Math.max(2, Math.round((pane.w || 1280) * k)), Hh = Math.max(2, Math.round((pane.h || 720) * k));
        if (c.width !== W || c.height !== Hh) { c.width = W; c.height = Hh; }
        if (!S.on) { S.on = true; c.style.display = 'block'; }
        S.t += dt; if (n > S.cover + 0.01) fling(S, n - S.cover, W / Hh);
        drawSplats(S, pane.muckG, W, Hh, me.muckT);
      }
    };
  }
})(globalThis.RH = globalThis.RH || {});
