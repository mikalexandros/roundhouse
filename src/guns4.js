// The quad launcher, in three makes, built with the same tools as the guns in src/guns.js: the Kwartet (a grey-blue naval
// piece with signal orange), the Klavertje Vier (green enamel and brass, shaped like the clover) and the Four Chimneys
// (stove pipes, hose clamps and a floorboard). They share the four bores, the muzzle, the sight line and where the hands go.
//
// Its works follow the rules in src/sim.js: a bomb's nose stands in every bore until the shot; with a reload the gate at the
// back swings open, four new ones slide home one after the other and it shuts again. Only in your own hands: elsewhere it is
// baked with four in it.
((RH) => {
  'use strict';
  const { MAKE } = RH.guns;
  const TAU = Math.PI * 2, TWO = [-1, 1];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const Y = 0.07;                                             // the line down the middle of the four
  const D = 0.0365, R = 0.0325;                               // how far each bore stands off it both ways, and a tube's outside
  const BACK = -0.27, MUZZLE = 0.5;
  const BORES = [[1, -1], [1, 1], [-1, -1], [-1, 1]];         // up/down, left/right, in the order they are fired and filled
  const each = (f) => BORES.forEach(([u, s], i) => f(Y + u * D, s * D, i, u, s));

  // Parts made inside f hang on a group of their own instead of the gun, about (x, y, z).
  function group(B, x, y, z, f) {
    const o = new B.THREE.Group(), n = B.g.children.length;
    f(o);
    for (const c of B.g.children.slice(n)) { o.add(c); c.position.x -= x; c.position.y -= y; c.position.z -= z; }
    o.position.set(x, y, z);
    B.g.add(o);
    return o;
  }
  // A plate standing across the gun at x: its outline drawn as seen from the back.
  const disc = (B, x, pts, t, m, b, holes, y) => B.put(B.Q.plate(pts, t, b, holes), m, x, y === undefined ? Y : y, 0, 0, -Math.PI / 2, 0);
  const four = (r) => BORES.map(([u, s]) => [s * D, u * D, r]);
  // The clover's outline: four round leaves of radius r about the four bores. n: points a leaf; as [across, up].
  const clover = (r, n) => {
    const o = [], half = Math.PI * 0.75 - Math.acos(clamp(D / r, -1, 1));
    for (let q = 0; q < 4; q++) {
      const mid = Math.PI / 4 + (q * Math.PI) / 2, cx = Math.cos(mid) * D * Math.SQRT2, cy = Math.sin(mid) * D * Math.SQRT2;
      for (let i = 0; i < n; i++) { const a = mid + (i / (n - 1) - 0.5) * 2 * (half - 0.001); o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    }
    return o;
  };
  const square = (w, c) => [[-w + c, -w], [w - c, -w], [w, -w + c], [w, w - c], [w - c, w], [-w + c, w], [-w, w - c], [-w, -w + c]];
  const upright = (pts) => pts.map(([z, y]) => [Y + y, z]);

  // One bomb: finned tail, a waist, a fat round body with its band, a fuse cap on the nose. (0,0,0) is the tip.
  function bomb(B, body, cap, band) {
    const { steel, dull } = B;
    B.turn([[-0.132, 0], [-0.132, 0.0085], [-0.098, 0.0095], [-0.086, 0.016], [-0.074, 0.0245], [-0.066, 0.0262], [-0.036, 0.0262], [-0.027, 0.0245]], body, 0, 0, 30);
    B.turn([[-0.0275, 0.0246], [-0.022, 0.0228], [-0.013, 0.0175], [-0.0065, 0.0112]], cap, 0, 0, 30);
    B.turn([[-0.0068, 0.0112], [-0.0066, 0.0088], [-0.0022, 0.0082], [0, 0.0058], [0.0004, 0]], steel, 0, 0, 20);
    B.turn([[-0.053, 0.0262], [-0.0525, 0.0268], [-0.0455, 0.0268], [-0.045, 0.0262]], band, 0, 0, 30);
    B.turn([[-0.134, 0.0225], [-0.134, 0.0248], [-0.116, 0.0248], [-0.116, 0.0225], [-0.134, 0.0225]], dull, 0, 0, 30);
    for (let i = 0; i < 4; i++) { const m = B.plate([[-0.134, 0], [-0.1, 0], [-0.116, 0.0236], [-0.134, 0.0236]], 0.0016, dull, 0, 0.0004); m.rotation.x = (i / 4) * TAU + 0.4; }
  }

  // The moving parts, the same for all three. gate: the group that swings (about its own upright line, by swing).
  function works(bombs, gate, swing, extra) {
    const home = bombs.map((b) => b.position.x);
    return (dt, st) => {
      const r = st.reload === undefined || st.reload === null ? -1 : st.reload, some = st.loaded === undefined || st.loaded > 0;
      const open = r < 0 ? 0 : ss(0.1, 0.24, r) * (1 - ss(0.8, 0.88, r));
      gate.rotation.y = swing * open * (1 + 0.05 * Math.sin(Math.min(1, Math.max(0, (r - 0.22) / 0.12)) * Math.PI));
      bombs.forEach((b, i) => {
        if (r < 0) { b.visible = some; b.position.x = home[i]; b.rotation.x = i * 0.7; return; }
        // Each comes up behind its own tube, waits a blink and is pushed all the way home.
        const t = 0.26 + i * 0.125, up = ss(t, t + 0.05, r), push = ss(t + 0.045, t + 0.12, r);
        b.visible = r > t;
        b.position.x = home[i] + (BACK - home[i] + 0.02 - 0.05 * (1 - up)) * (1 - push);
        b.rotation.x = i * 0.7 + (1 - up) * 1.4;
      });
      if (extra) extra(dt, st, open, r);
    };
  }

  // The four tubes with their noses. wall: the metal; lip: what stands round each mouth.
  function tubes(B, wall, x0, x1) {
    each((y, z) => {
      B.turn([[x0, R - 0.004], [x0, R], [x1, R], [x1 + 0.0012, R - 0.0012], [x1 + 0.0012, R - 0.0052], [x1 - 0.001, R - 0.0058], [x0, R - 0.0058]], wall, y, z, 40);
      // Black a hand's breadth down, so an empty bore is a hole.
      B.turn([[x1 - 0.17, R - 0.006], [x1 - 0.17, 0]], B.bore, y, z, 30);
      B.turn([[x1 - 0.002, R - 0.0059], [x1 - 0.17, R - 0.0059]], B.bore, y, z, 30);
      B.turn([[x0 + 0.03, 0], [x0 + 0.03, R - 0.0059]], B.bore, y, z, 30);
    });
  }
  const load = (B, body, cap, band) => BORES.map(([u, s], i) => group(B, MUZZLE - 0.014, Y + u * D, s * D, (o) => { const n = B.g.children.length; bomb(B, body, cap, band); for (const c of B.g.children.slice(n)) { c.position.x += MUZZLE - 0.014; c.position.y += Y + u * D; c.position.z += s * D; } o.rotation.x = i * 0.7; }));

  // Where the hands go.
  const GRIP = [[0.034, -0.018], [0.0235, -0.034], ['q', 0.022, -0.05, 0.0135, -0.06], ['q', 0.022, -0.073, 0.0105, -0.0845], ['q', 0.018, -0.098, 0.0065, -0.109], ['q', 0.0095, -0.124, 0.002, -0.133], [-0.003, -0.1375], [-0.044, -0.1435], ['q', -0.0415, -0.09, -0.0395, -0.05], [-0.047, -0.018]];
  const REST = [[-0.25, -0.004], [-0.066, -0.004], ['q', -0.07, -0.028, -0.092, -0.034], ['q', -0.156, -0.022, -0.222, -0.036], ['q', -0.246, -0.034, -0.25, -0.004]];
  const PANEL = [[0.0085, -0.042], [-0.004, -0.127], [-0.039, -0.132], [-0.034, -0.048]];
  const ribbed = (r, n) => { const o = [[-0.018, 0], [-0.018, r * 0.78], [-0.021, r * 0.92]]; for (let i = 0; i < n; i++) { const q = -0.025 - i * 0.0118; o.push([q, r], [q - 0.0066, r], [q - 0.0082, r * 0.885], [q - 0.0106, r * 0.885]); } const e = -0.026 - n * 0.0118; o.push([e, r * 0.98], [e - 0.007, r * 0.9], [e - 0.009, r * 0.68], [e - 0.009, 0]); return o.reverse(); };
  const EYE = 0.205;

  // ---------- the Kwartet ----------
  // Off a patrol boat: sea-grey tubes in a cast cage, a square breech with a wheel to lock it, orange where it bites.
  MAKE.quad = (B) => {
    const { Q, L, steel, dull, black, bore, brass, rubber, poly } = B;
    const sea = L.paint('#8ba3b2', '#4a4f52', 0.5), deep = L.paint('#4d616e', '#2a2c2d', 0.55), orange = L.paint('#e2581b', '#5a4a40', 0.5), white = L.plain(0xe9e4d2, 0.6, 0);
    tubes(B, sea, BACK, MUZZLE);
    // Muzzle: one cast block round the four, stepped, cut away between them, a tooth on every corner.
    disc(B, 0.478, square(0.083, 0.022), 0.03, deep, 0.0035, four(R - 0.0008).concat([[0, 0, 0.0085]]));
    disc(B, 0.4975, square(0.078, 0.021), 0.012, orange, 0.0022, four(R - 0.0008).concat([[0, 0, 0.0085]]));
    for (const u of TWO) for (const s of TWO) B.hexbolt(0.503, Y + u * 0.0715, s * 0.007, 0.0052, 0.004, steel, 1, 0, 0);
    for (const s of TWO) B.hexbolt(0.503, Y, s * 0.0715, 0.0052, 0.004, steel, 1, 0, 0);
    each((y, z, i, u, s) => { const m = B.put(Q.plate([[-0.012, -0.006], [0.012, -0.006], [0.007, 0.0085], [-0.007, 0.0085]], 0.05, 0.002), deep, 0.478, Y + u * 0.0735, s * 0.0735); m.rotation.x = Math.atan2(s, u); });
    // The cage: three frames and the rails that tie them, a sheet-metal guard with slots above and below the front hand.
    for (const [x, t] of [[0.405, 0.012], [0.135, 0.016], [-0.045, 0.014], [-0.2, 0.014]]) {
      disc(B, x, square(0.0765, 0.026), t, x === 0.135 ? orange : deep, 0.0026, four(R - 0.0012));
      for (const u of TWO) for (const s of TWO) B.hexbolt(x + t / 2, Y + u * 0.0605, s * 0.0045, 0.0038, 0.003, steel, 1, 0, 0);
    }
    for (const s of TWO) {
      B.run(-0.205, 0.41, Q.sec(Y - 0.0075, Y + 0.0075, 0.004, 0.0016), deep, 0.002).position.z = s * 0.0745;
      for (let i = 0; i < 9; i++) { const x = 0.155 + i * 0.0275; B.box(0.016, 0.0052, 0.0012, bore, x, Y, s * 0.0787); }
      for (const x of [-0.18, -0.02, 0.112]) B.hexbolt(x, Y, s * 0.0785, 0.0046, 0.0034, steel, 0, 0, s);
    }
    B.run(-0.205, 0.41, Q.sec(Y - 0.0085, Y + 0.0085, 0.0085, 0.003), black, 0.002);
    // Bands of paint and what is written on it.
    each((y, z, i, u, s) => { B.turn([[0.43, R], [0.4304, R + 0.0009], [0.4496, R + 0.0009], [0.45, R]], orange, y, z, 40); for (const x of [0.03, 0.27]) B.turn([[x, R], [x + 0.0006, R + 0.0016], [x + 0.0074, R + 0.0016], [x + 0.008, R]], sea, y, z, 40); });
    for (const s of TWO) { B.mark('KWARTET', 0.13, 0.315, Y + D, s * (D + R + 0.0002), s, '#e9e4d2', 0.85); B.mark('4 x 40', 0.07, 0.065, Y + D, s * (D + R + 0.0002), s, '#e9e4d2', 0.75); B.mark('No 04-17', 0.062, 0.2, Y - D, s * (D + R + 0.0002), s, '#c9c6b8', 0.6); }
    // Spine: a lifting handle that carries the sights.
    B.plate([[-0.056, 0.128], [-0.03, 0.128], [-0.016, 0.158], [0.29, 0.158], [0.302, 0.128], [0.328, 0.128], [0.314, 0.171], [0.306, 0.176], [-0.032, 0.176], [-0.041, 0.171]], 0.019, deep, 0, 0.0034, [[[0.0, 0.1635], [0.12, 0.1635], [0.12, 0.1705], [0.0, 0.1705]], [[0.14, 0.1635], [0.27, 0.1635], [0.27, 0.1705], [0.14, 0.1705]]]);
    for (const x of [-0.036, 0.308]) B.box(0.052, 0.006, 0.034, deep, x, 0.1385, 0);
    B.run(0.02, 0.25, Q.sec(0.1545, 0.1785, 0.0126, 0.008, 0.008), rubber, 0.003); for (let i = 0; i < 12; i++) B.box(0.003, 0.0252, 0.0262, black, 0.036 + i * 0.018, 0.1665, 0);
    // Sights: a square frame with a dot in it, a fork with a bead.
    B.put(Q.plate([[-0.0185, 0], [0.0185, 0], [0.0185, 0.044], [0.0145, 0.048], [-0.0145, 0.048], [-0.0185, 0.044]], 0.008, 0.0016, [[[-0.0148, 0.012], [0.0148, 0.012], [0.0148, 0.042], [0.0125, 0.0445], [-0.0125, 0.0445], [-0.0148, 0.042]]]), black, 0, 0.176, 0, 0, Math.PI / 2, 0);
    for (const s of TWO) B.box(0.0024, 0.0026, 0.0085, steel, 0, EYE, s * 0.0105);
    for (const s of TWO) B.plate([[0.292, 0.172], [0.306, 0.172], [0.303, 0.206], [0.296, 0.206]], 0.0028, black, s * 0.0135, 0.0008); B.box(0.014, 0.004, 0.029, black, 0.299, 0.177, 0); B.post([[0.176, 0.002], [0.2018, 0.0012], [0.202, 0]], steel, 0.299, 0, 0, 14); B.put(new B.THREE.SphereGeometry(0.0021, 14, 10), L.plain(0xff7a1c, 0.5, 0), 0.299, 0.2038, 0);
    // Receiver, grip, trigger, front hand, shoulder.
    B.run(-0.062, 0.1, Q.sec(-0.0215, 0.012, 0.0205, 0.004, 0.0045), deep, 0.003); for (const s of TWO) { B.screw(-0.045, -0.006, s * 0.0205, steel, 0.005); B.screw(0.086, -0.006, s * 0.0205, steel, 0.005); B.knob([[0.0205, 0.0085], [0.0235, 0.0085], [0.0245, 0.0072], [0.0245, 0]], orange, 0.02, -0.004, s, 22); B.box(0.018, 0.0036, 0.0036, white, 0.027, -0.004, s * 0.0252, 0.5); }
    const G = Q.body(GRIP, 0.0208, 0.02); B.carve(G, 0.0048, 0.024, poly); for (const s of TWO) { B.patch(G, PANEL, s, B.check('#3c3f41', '#141516'), 0.0007); B.screw(-0.014, -0.034, s * 0.0202, steel, 0.0036); }
    B.trigger(0.027, -0.021, 0.0785, -0.02, 0.0285, deep, orange);
    B.plate([[0.2, 0.012], [0.28, 0.012], [0.265, -0.022], [0.215, -0.022]], 0.036, deep, 0, 0.003); B.post(ribbed(0.0212, 8), poly, 0.24, 0, 0, 34); B.post([[-0.132, 0.0195], [-0.13, 0.0212], [-0.122, 0.0212], [-0.12, 0.0195]], orange, 0.24, 0, 0, 34);
    const SH = Q.body(REST, 0.037, 0.018); B.carve(SH, 0.0058, 0.041, rubber); B.plate([[-0.25, 0.008], [-0.066, 0.008], [-0.066, -0.0085], [-0.25, -0.0085]], 0.07, deep, 0, 0.003);
    B.swivel(-0.235, -0.028, steel); B.swivel(0.345, 0.002, steel);
    // The breech: a square ring, and the gate with its hand wheel on a hinge at the right.
    disc(B, BACK + 0.012, square(0.0815, 0.024), 0.026, deep, 0.003, four(R - 0.001));
    const gate = group(B, BACK - 0.006, Y, 0.0865, () => {
      disc(B, BACK - 0.011, square(0.079, 0.0235), 0.018, sea, 0.0034);
      each((y, z, i, u, s) => { B.turn([[BACK - 0.0265, 0], [BACK - 0.0265, 0.016], [BACK - 0.0245, 0.0195], [BACK - 0.018, 0.0195]], deep, y, z, 34); B.turn([[BACK - 0.0305, 0], [BACK - 0.0305, 0.0052], [BACK - 0.0285, 0.0068], [BACK - 0.026, 0.0068]], brass, y, z, 20); });
      B.turn([[BACK - 0.045, 0], [BACK - 0.045, 0.008], [BACK - 0.0425, 0.0105], [BACK - 0.018, 0.0105]], steel, Y, 0, 28); B.ring(0.0285, 0.0034, orange, BACK - 0.041, Y, 0); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; const m = B.box(0.0042, 0.027, 0.0042, steel, BACK - 0.041, Y + Math.cos(a) * 0.0155, Math.sin(a) * 0.0155); m.rotation.x = a; }
      for (const u of TWO) { B.post([[-0.011, 0.0068], [0.011, 0.0068]], steel, BACK - 0.007, Y + u * 0.038, 0.0865, 20); B.box(0.013, 0.018, 0.02, deep, BACK - 0.011, Y + u * 0.038, 0.0775); }
    });
    for (const u of TWO) B.post([[-0.03, 0.0055], [0.03, 0.0055]], dull, BACK - 0.007, Y + u * 0.026, 0.0865, 16);
    const bombs = load(B, dull, L.plain(0xe2581b, 0.5, 0), white);
    return { muzzle: MUZZLE, sight: EYE, height: Y, settled: true, tick: works(bombs, gate, 1.95) };
  };

  // ---------- the Klavertje Vier ----------
  // Made for luck by a man who built carousels: a clover right through, in bottle-green enamel with brass edges, a walnut
  // handle, a little lucky charm on a chain.
  MAKE.quad1 = (B) => {
    const { Q, L, steel, dull, bore, brass, black, blued } = B;
    const green = L.paint('#1f6b3c', '#4c3f24', 0.34), pale = L.paint('#5fae58', '#4c3f24', 0.4), cream = L.plain(0xf0e4c0, 0.5, 0), wal = B.wood('#7d4a29', '#351a0c', 0.42), gold = B.fin('polish', '#e0b35c', '#9a6f2c', { roughness: 0.24, metalness: 0.88, envMapIntensity: 1 });
    tubes(B, blued, BACK, MUZZLE);
    const leaf = (x0, x1, r, m, c) => B.run(x0, x1, upright(clover(r, 14)), m, c === undefined ? 0.002 : c, 40);
    // The body: clover sections, waisted between brass bands, a cream line along each edge.
    const S = (r) => upright(clover(r, 16));
    B.put(Q.sweep([[-0.235, S(0.036)], [-0.225, S(0.0385)], [-0.13, S(0.0385)], [-0.105, S(0.0365)], [0.02, S(0.0365)], [0.05, S(0.0395)], [0.205, S(0.0395)], [0.222, S(0.037)]], 40), green);
    for (const [x, w, r] of [[-0.222, 0.012, 0.0405], [-0.118, 0.01, 0.0395], [0.036, 0.01, 0.0398], [0.208, 0.016, 0.0415]]) leaf(x, x + w, r, gold, 0.0028);
    for (const [x0, x1, r] of [[-0.206, -0.203, 0.0391], [-0.131, -0.128, 0.0391], [0.053, 0.056, 0.0401], [0.198, 0.201, 0.0401]]) leaf(x0, x1, r, cream, 0.0004);
    // Bare blued tubes with two thin collars, then the flower: four brass petals turned out like trumpets on a clover plate.
    for (const x of [0.29, 0.372]) leaf(x, x + 0.007, 0.0362, gold, 0.0018);
    leaf(0.43, 0.446, 0.0385, green, 0.003); leaf(0.446, 0.45, 0.0395, gold, 0.0012);
    each((y, z) => B.turn([[0.45, R], [0.468, R + 0.0006], [0.486, R + 0.0035], [0.498, R + 0.0088], [0.5035, R + 0.0098], [0.5045, R + 0.0082], [0.4995, R + 0.001], [0.488, R - 0.0036], [0.47, R - 0.005]], gold, y, z, 44));
    // A boss in the middle of the flower and on each side a painted clover in a brass ring.
    B.turn([[0.44, 0.0125], [0.476, 0.0125], [0.488, 0.0095], [0.494, 0.004], [0.4945, 0]], green, Y, 0, 26); B.turn([[0.468, 0.0132], [0.4685, 0.0146], [0.4735, 0.0146], [0.474, 0.0132]], gold, Y, 0, 26);
    for (const s of TWO) {
      const z0 = D + 0.0395, cx = 0.128, cy = Y;
      B.knob([[0.052, 0.034], [z0 + 0.001, 0.034], [z0 + 0.0035, 0.0318], [z0 + 0.0035, 0.029], [z0 + 0.0015, 0.0275], [z0 + 0.0015, 0]], gold, cx, cy, s, 44); B.knob([[z0, 0.0278], [z0 + 0.002, 0.0278], [z0 + 0.002, 0]], cream, cx, cy, s, 40);
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, x = cx + Math.cos(a) * 0.0118, y = cy + Math.sin(a) * 0.0118 + 0.002; B.knob([[z0 + 0.001, 0.0093], [z0 + 0.0034, 0.0088], [z0 + 0.0042, 0.006], [z0 + 0.0042, 0]], i % 2 ? green : pale, x, y, s, 20); }
      B.box(0.0032, 0.017, 0.0016, green, cx + 0.0035, cy - 0.0158, s * (z0 + 0.0026), 0.3);
      B.mark('KLAVERTJE VIER', 0.1, -0.035, Y + D, s * (D + 0.0366), s, '#f0e4c0', 0.95);
      for (let i = 0; i < 5; i++) { const x = -0.09 + i * 0.026; B.knob([[0.068, 0.0036], [0.0738, 0.0036], [0.0746, 0.0026], [0.0746, 0]], gold, x, Y - D, s, 14); }
      B.wire([[0.062, Y + D, s * (z0 + 0.0008)], [0.09, Y + D + 0.02, s * (z0 - 0.0055)], [0.128, Y + D + 0.0225, s * (z0 - 0.0072)], [0.166, Y + D + 0.02, s * (z0 - 0.0055)], [0.192, Y + D, s * (z0 + 0.0008)]], 0.0014, gold, 40, 7);
    }
    // Sights on two brass bridges: a ring with a clover cut in it, a leaf-shaped post.
    B.plate([[-0.03, 0.112], [0.03, 0.112], [0.016, 0.158], [0.008, 0.184], [-0.008, 0.184], [-0.016, 0.158]], 0.012, gold, 0, 0.003, [[0, 0.142, 0.0085]]);
    B.put(Q.turn([[-0.004, 0.0125], [-0.004, 0.0172], [-0.002, 0.0188], [0.002, 0.0188], [0.004, 0.0172], [0.004, 0.0125], [-0.004, 0.0125]], 40), gold, 0, EYE, 0);
    B.plate([[0.27, 0.13], [0.326, 0.13], [0.309, 0.172], [0.303, 0.19], [0.296, 0.19], [0.29, 0.172]], 0.011, gold, 0, 0.003, [[0.299, 0.151, 0.007]]); B.post([[0.186, 0.0024], [0.2016, 0.0013], [0.202, 0]], steel, 0.3, 0, 0, 14); B.put(new B.THREE.SphereGeometry(0.0022, 14, 10), cream, 0.3, 0.2038, 0);
    for (const s of TWO) B.wire([[0.3, 0.176, s * 0.004], [0.302, 0.186, s * 0.0145], [0.303, 0.203, s * 0.0165], [0.302, 0.214, s * 0.0115]], 0.0015, gold, 24, 7);
    // Underneath: a brass-bound receiver with scrolls on it, walnut in both hands, a buttoned leather shoulder.
    B.run(-0.062, 0.1, Q.sec(-0.0215, 0.014, 0.0195, 0.004, 0.006), gold, 0.003); for (const s of TWO) { B.put(new B.THREE.PlaneGeometry(0.1, 0.027), L.std('quadscroll', { map: B.kit.texture(scrollwork()), transparent: true, roughness: 0.4, metalness: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 0.02, -0.004, s * 0.0198, 0, s > 0 ? 0 : Math.PI, 0); B.screw(-0.05, -0.005, s * 0.0195, steel, 0.0042); B.screw(0.089, -0.005, s * 0.0195, steel, 0.0042); }
    const G = Q.body(GRIP, 0.0208, 0.02); B.carve(G, 0.0044, 0.024, wal); for (const s of TWO) { B.patch(G, PANEL, s, B.check('#6d3e22', '#2a1409'), 0.0007); } B.plate([[-0.0025, -0.1335], [-0.0445, -0.1395], [-0.0435, -0.1455], [-0.0015, -0.1395]], 0.043, gold, 0, 0.0024);
    B.trigger(0.027, -0.021, 0.0785, -0.02, 0.0285, gold, steel);
    B.post([[-0.146, 0], [-0.146, 0.006], [-0.142, 0.0095], [-0.136, 0.0098], [-0.133, 0.0135], [-0.128, 0.0195], [-0.112, 0.0225], [-0.09, 0.0212], [-0.066, 0.0178], [-0.046, 0.0182], [-0.034, 0.0208]], wal, 0.24, 0, 0, 36); B.post([[-0.036, 0.0218], [-0.034, 0.0232], [-0.024, 0.0232], [-0.02, 0.0205], [0.0, 0.0205]], gold, 0.24, 0, 0, 36); B.plate([[0.205, 0.022], [0.275, 0.022], [0.262, -0.004], [0.218, -0.004]], 0.038, gold, 0, 0.003); B.put(new B.THREE.SphereGeometry(0.0088, 18, 14), gold, 0.24, -0.148, 0);
    const hide = L.leather('#5a2f1a'), SH = Q.body(REST, 0.037, 0.018); B.carve(SH, 0.0058, 0.041, hide); B.plate([[-0.25, 0.01], [-0.066, 0.01], [-0.066, -0.0085], [-0.25, -0.0085]], 0.066, gold, 0, 0.003); for (const s of TWO) for (let i = 0; i < 6; i++) B.put(new B.THREE.SphereGeometry(0.0031, 12, 8), gold, -0.236 + i * 0.0305, -0.0125, s * 0.0355);
    // The charm: a horseshoe on a few links, off the front band.
    for (let i = 0; i < 4; i++) B.put(new B.THREE.TorusGeometry(0.0048, 0.0011, 7, 16), gold, 0.33, 0.0005 - i * 0.0076 - 0.004, -0.024, 0, i % 2 ? Math.PI / 2 : 0, 0); B.put(new B.THREE.TorusGeometry(0.0115, 0.0026, 9, 24, Math.PI * 1.45), steel, 0.33, -0.045, -0.024, 0, 0, -Math.PI * 0.225);
    // Breech: a clover gate with a leaf of enamel over every bore and a brass key to turn.
    disc(B, BACK + 0.013, clover(0.0395, 14), 0.026, gold, 0.003, four(R - 0.001));
    const gate = group(B, BACK - 0.004, Y, 0.082, () => {
      leaf(BACK - 0.014, BACK - 0.0004, 0.0395, green, 0.004);
      each((y, z, i) => { B.turn([[BACK - 0.0205, 0], [BACK - 0.0205, 0.0165], [BACK - 0.018, 0.0212], [BACK - 0.013, 0.0235]], i % 3 ? pale : green, y, z, 34); B.turn([[BACK - 0.0145, 0.0232], [BACK - 0.0165, 0.0245], [BACK - 0.0165, 0.027], [BACK - 0.013, 0.0275]].reverse(), gold, y, z, 34); B.turn([[BACK - 0.0235, 0], [BACK - 0.0235, 0.0046], [BACK - 0.02, 0.006]], gold, y, z, 18); });
      B.turn([[BACK - 0.034, 0], [BACK - 0.034, 0.005], [BACK - 0.031, 0.0085], [BACK - 0.013, 0.0095]], gold, Y, 0, 26);
      for (const u of TWO) B.put(new B.THREE.TorusGeometry(0.0095, 0.0027, 9, 24), gold, BACK - 0.038, Y + u * 0.0125, 0, 0, Math.PI / 2, 0);
      B.box(0.009, 0.024, 0.013, gold, BACK - 0.008, Y, 0.079);
      B.post([[-0.014, 0.0058], [0.014, 0.0058]], gold, BACK - 0.004, Y, 0.082, 18);
    });
    for (const u of TWO) B.post([[-0.0075, 0.0062], [0.0075, 0.0062]], gold, BACK - 0.004, Y + u * 0.022, 0.082, 18); B.box(0.024, 0.056, 0.012, gold, BACK + 0.012, Y, 0.0745);
    const bombs = load(B, B.brass, L.paint('#1f6b3c', '#4c3f24', 0.34), cream);
    return { muzzle: MUZZLE, sight: EYE, height: Y, settled: true, tick: works(bombs, gate, 1.9) };
  };

  let scroll = null;
  // Curling vines for the receiver, dark in the brass.
  function scrollwork() {
    if (scroll) return scroll;
    const c = (scroll = RH.art.canvas(256, 64)), g = c.getContext('2d');
    g.strokeStyle = 'rgba(52,32,8,.85)'; g.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      const x = 26 + k * 41, d = k % 2 ? -1 : 1;
      g.lineWidth = 2.6; g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, a = d * (t * TAU * 1.3 + 0.6), q = 20 * (1 - t * 0.86); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, 32 + Math.sin(a) * q); } g.stroke();
      g.lineWidth = 1.8; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(x + 18, 32 + e * 4); g.quadraticCurveTo(x + 24, 32 + e * 22, x + 36, 32 + e * 18); g.stroke(); }
    }
    g.lineWidth = 2; g.strokeRect(4, 4, 248, 56);
    return c;
  }

  // ---------- the Four Chimneys ----------
  // Off a roof and out of a shed: sooty stove pipe with folded seams, hose clamps, a floorboard, a hinge from a cupboard,
  // tape, and little cowls over the mouths.
  MAKE.quad2 = (B) => {
    const { Q, L, steel, dull, bore, brass, rubber, black, park } = B;
    const tin = B.fin('grain', '#8b8378', '#4f4539', { roughness: 0.55, metalness: 0.5, envMapIntensity: 0.7 }), rust = B.fin('grain', '#94502a', '#4b2614', { roughness: 0.85, metalness: 0.2, envMapIntensity: 0.4 }), soot = B.fin('grain', '#2f2b28', '#171412', { roughness: 0.9, metalness: 0.1, envMapIntensity: 0.3 }), copper = B.fin('polish', '#b9704a', '#6d3a20', { roughness: 0.4, metalness: 0.75, envMapIntensity: 0.8 });
    const board = B.wood('#a98556', '#5b3f22', 0.7), tape = B.fin('grain', '#a9a59b', '#7f7b72', { roughness: 0.75, metalness: 0.1, envMapIntensity: 0.4 }), blue = L.paint('#3f6f94', '#6a4a30', 0.6), red = L.paint('#b03424', '#5a4636', 0.6);
    const skin = [tin, rust, blue, tin];
    tubes(B, tin, BACK, MUZZLE - 0.02);
    // Each pipe is two lengths pushed into one another, each its own colour, with a folded seam down the outside.
    each((y, z, i, u, s) => {
      const j = [0.17, 0.245, 0.225, 0.15][i], m = skin[i];
      B.turn([[BACK + 0.03, R + 0.0002], [BACK + 0.031, R + 0.0013], [j - 0.004, R + 0.0013], [j, R + 0.0028], [j + 0.004, R + 0.0013], [j + 0.012, R + 0.0013], [j + 0.013, R]], m, y, z, 40);
      for (const x of [j - 0.016, j - 0.024]) B.turn([[x - 0.003, R + 0.0012], [x, R + 0.0025], [x + 0.003, R + 0.0012]], m, y, z, 40);
      const a = Math.atan2(s, u) + 0.5 * s * u; B.box(j - BACK - 0.05, 0.0032, 0.0052, m, (j + BACK) / 2, y + Math.cos(a) * (R + 0.002), z + Math.sin(a) * (R + 0.002), 0, 0, a);
      for (let k = 0; k < 4; k++) { const x = BACK + 0.06 + k * 0.11; if (x < j - 0.03) B.hexbolt(x, y + Math.cos(a + 0.34) * (R + 0.001), z + Math.sin(a + 0.34) * (R + 0.001), 0.0027, 0.0022, steel, 0, Math.cos(a + 0.34), Math.sin(a + 0.34)); }
      // The mouth: burnt black, a rolled lip, and a little rain cowl on three straps, pushed back out of the way.
      B.turn([[0.41, R + 0.0002], [0.411, R + 0.0009], [0.474, R + 0.0012]], soot, y, z, 40); B.turn([[0.472, R], [0.474, R + 0.0036], [0.4785, R + 0.005], [0.4835, R + 0.0036], [0.485, R], [0.483, R - 0.004]], i === 1 ? copper : m, y, z, 40);
      for (let k = 0; k < 3; k++) { const b = Math.atan2(s, u) + (k - 1) * 0.72, q = B.plate([[0.44, R], [0.499, R + 0.007], [0.499, R + 0.0088], [0.44, R + 0.0022]], 0.0075, steel, 0, 0.0005); q.position.set(0, y, z); q.rotation.x = b; }
      const c = B.put(B.Q.turn([[0.488, R + 0.004], [0.489, R + 0.0062], [0.499, R + 0.0098], [0.5, R + 0.0088], [0.491, R + 0.004], [0.488, R + 0.004]], 22, 34, 0), [rust, copper, tin, red][i], 0, y, z); c.rotation.x = 0;
    });
    // Two crates' worth of angle iron and four long hose clamps with their worm screws.
    const wrap = (x, w, m) => { B.run(x, x + w, upright(clover(R + 0.0028, 10)), m, 0.0008, 40); };
    for (const [x, m] of [[-0.215, steel], [-0.03, steel], [0.12, copper], [0.33, steel]]) {
      wrap(x, 0.012, m); for (let k = 0; k < 9; k++) B.box(0.007, 0.0008, 0.0018, bore, x + 0.006, Y + D + R + 0.0032, -0.056 + k * 0.0048);
      B.box(0.017, 0.012, 0.019, m, x + 0.006, Y + D + R + 0.006, 0.02); B.put(Q.turn([[-0.013, 0], [-0.013, 0.0052], [0.013, 0.0052], [0.0135, 0]], 6), steel, x + 0.006, Y + D + R + 0.0078, 0.034, 0, Math.PI / 2, 0); B.box(0.0015, 0.0085, 0.001, bore, x + 0.006, Y + D + R + 0.0078, 0.0478);
    }
    wrap(0.26, 0.036, tape); wrap(0.268, 0.016, tape);
    // The board along the top, nailed; a carrying strap of old belt; sights of a bent nail and a washer.
    B.plate([[-0.18, Y + D + R + 0.0035], [0.375, Y + D + R + 0.0035], [0.369, 0.1595], [0.02, 0.1605], [-0.176, 0.1585]], 0.036, board, 0, 0.0028); for (let i = 0; i < 6; i++) for (const s of TWO) B.hexbolt(-0.16 + i * 0.1, 0.1598, s * 0.011, 0.0034, 0.0014, i === 3 ? brass : steel, 0, 1, 0);
    B.mark('ROOK VRIJ', 0.1, 0.07, 0.1525, 0.0184, 1, '#2a1a0c', 0.8); B.mark('ROOK VRIJ', 0.1, 0.07, 0.1525, -0.0184, -1, '#2a1a0c', 0.8);
    B.post([[0.158, 0.0032], [0.19, 0.0026]], steel, 0, 0, 0, 12); B.put(Q.turn([[-0.0014, 0.0085], [-0.0014, 0.0165], [0.0014, 0.0165], [0.0014, 0.0085], [-0.0014, 0.0085]], 30), brass, 0, EYE, 0); B.hexbolt(0, 0.159, 0, 0.0058, 0.0045, steel, 0, 1, 0);
    B.wire([[0.3, 0.155, 0], [0.3, 0.18, 0.0006], [0.3005, 0.2, 0]], 0.0016, steel, 16, 8); B.put(new B.THREE.SphereGeometry(0.0031, 12, 9), L.plain(0xf1e6c2, 0.6, 0), 0.3005, 0.2028, 0); for (const s of TWO) B.wire([[0.3, 0.157, s * 0.013], [0.298, 0.18, s * 0.0155], [0.3, 0.204, s * 0.0145]], 0.0018, rust, 16, 7);
    // Below: a sawn stock block, a broom handle, a bicycle brake for a trigger guard, a folded blanket on the shoulder.
    B.plate([[-0.066, 0.014], [0.106, 0.014], [0.1, -0.021], [-0.058, -0.0215]], 0.043, board, 0, 0.003); for (const s of TWO) { B.plate([[-0.05, 0.006], [0.092, 0.006], [0.088, -0.0135], [-0.046, -0.0135]], 0.0022, rust, s * 0.0225, 0.0006); for (const x of [-0.037, 0.02, 0.077]) B.hexbolt(x, -0.004, s * 0.0236, 0.0046, 0.0032, x === 0.02 ? brass : steel, 0, 0, s); }
    const G = Q.body(GRIP, 0.0205, 0.0195); B.carve(G, 0.0048, 0.024, board); for (let i = 0; i < 5; i++) { const y = -0.066 - i * 0.0125, x0 = -0.0385 - i * 0.0009, x1 = 0.0125 - i * 0.0022; B.put(Q.bar([[x0 - 0.0012, y - 0.0028, 0.0066, 0.0066, 0.0216, 5], [x1 + 0.0006, y + 0.0018, 0.0066, 0.0066, 0.0216, 5]], { sub: 2, seg: 14, cap: 0.15 }), i % 2 ? tape : black); }
    B.trigger(0.027, -0.021, 0.0785, -0.02, 0.0285, steel, brass);
    B.post([[-0.148, 0], [-0.148, 0.009], [-0.144, 0.0135], [-0.03, 0.0145], [0.004, 0.0145]], board, 0.24, 0, 0, 28); for (let i = 0; i < 7; i++) B.post([[-0.0605 - i * 0.011, 0.0162], [-0.0535 - i * 0.011, 0.0176], [-0.0505 - i * 0.011, 0.0162]], i % 3 ? rubber : black, 0.24, 0, 0, 26); B.post([[-0.03, 0.0195], [-0.028, 0.0205], [-0.006, 0.0205], [-0.004, 0.0195]], copper, 0.24, 0, 0, 26); B.plate([[0.205, 0.014], [0.275, 0.014], [0.268, -0.006], [0.212, -0.006]], 0.034, rust, 0, 0.0022);
    const felt = L.cloth('#6d5238'), SH = Q.body(REST, 0.037, 0.018); B.carve(SH, 0.0058, 0.041, felt); B.plate([[-0.25, 0.014], [-0.066, 0.014], [-0.066, -0.0085], [-0.25, -0.0085]], 0.056, board, 0, 0.0026); for (const x of [-0.205, -0.115]) { B.put(Q.bar([[x, 0.012, 0.007, 0.007, 0.0395, 6], [x + 0.003, -0.0385, 0.007, 0.007, 0.0395, 6]], { sub: 3, seg: 16, cap: 0.1 }), L.leather('#3c2415')); B.box(0.013, 0.012, 0.002, brass, x + 0.001, -0.006, -0.0402); }
    // A fuse cord wound along the pipes and a kettle's thermometer nobody can read.
    B.wire([[-0.05, 0.02, -0.036], [0.0, 0.004, -0.078], [0.07, 0.012, -0.0745], [0.14, 0.001, -0.066], [0.2, -0.006, -0.03]], 0.003, red, 60, 8);
    B.knob([[0.069, 0.017], [0.0775, 0.017], [0.0785, 0.0155], [0.0775, 0.0145], [0.0765, 0]], brass, -0.075, Y, -1, 34); B.knob([[0.0768, 0.0142], [0.0771, 0.0142], [0.0771, 0]], L.plain(0xf1e8d0, 0.5, 0), -0.075, Y, -1, 30); B.box(0.011, 0.0012, 0.0008, L.plain(0xb01c10, 0.5, 0), -0.0715, Y + 0.0025, -0.0774, 0.7);
    // The breech: a cupboard door of tin on a brass hinge, latched with a hook.
    disc(B, BACK + 0.008, clover(R + 0.005, 10), 0.016, rust, 0.0016, four(R - 0.001));
    const gate = group(B, BACK - 0.004, Y, 0.08, () => {
      disc(B, BACK - 0.0065, square(0.076, 0.012), 0.009, tin, 0.0018);
      B.plate([[-0.062, -0.006], [0.062, -0.006], [0.062, 0.006], [-0.062, 0.006]], 0.0055, board, 0, 0.0016).position.set(BACK - 0.0135, Y, 0); const bar = B.g.children[B.g.children.length - 1]; bar.rotation.y = Math.PI / 2; bar.rotation.x = 0;
      each((y, z, i) => { B.turn([[BACK - 0.0165, 0], [BACK - 0.0165, 0.0195], [BACK - 0.0145, 0.0215], [BACK - 0.01, 0.0215]], [red, tin, copper, blue][i], y, z, 30); B.hexbolt(BACK - 0.0155, y, z, 0.0062, 0.0055, steel, -1, 0, 0); });
      B.put(new B.THREE.TorusGeometry(0.0125, 0.0024, 8, 22), steel, BACK - 0.0235, Y, 0, 0, Math.PI / 2, 0);
      B.box(0.003, 0.036, 0.022, brass, BACK - 0.0125, Y + 0.0, 0.068);
      B.post([[-0.024, 0.0042], [0.024, 0.0042]], brass, BACK - 0.004, Y, 0.08, 14);
    });
    for (const u of TWO) B.post([[-0.008, 0.0045], [0.008, 0.0045]], brass, BACK - 0.004, Y + u * 0.034, 0.08, 14);
    const bombs = load(B, soot, red, L.plain(0xf1e6c2, 0.6, 0));
    return { muzzle: MUZZLE, sight: EYE, height: Y, settled: true, tick: works(bombs, gate, 2.1) };
  };
})(globalThis.RH = globalThis.RH || {});
