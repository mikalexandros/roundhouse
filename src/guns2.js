// Three more plain guns, each in two makes like those in src/guns.js and made with the same tools: the revolver
// (the Stationmaster and the Boilerman), the burst rifle (the Dispatcher and the Night Mail) and the crossbow
// (the Poacher and the Linesman). Both makes of a gun share the muzzle, the sight line and where the hands go.
//
// These have works that move in your own hands: a cylinder that turns and swings out, lamps that count the burst,
// a string that is drawn. Each is posed by userData.tick; settled says that everywhere else it lies still.
'use strict';
((RH) => {
  const { MAKE, tools } = RH.guns;
  const TAU = Math.PI * 2, TWO = [-1, 1];
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // Parts made inside f hang on a group of their own instead of the gun, about (x, y, z).
  function group(B, x, y, z, f, into) {
    const o = new B.THREE.Group(), n = B.g.children.length;
    f(o);
    for (const c of B.g.children.slice(n)) { o.add(c); c.position.x -= x; c.position.y -= y; c.position.z -= z; }
    o.position.set(x, y, z);
    (into || B.g).add(o);
    return o;
  }
  const circle = (r, n) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; o.push([Math.cos(a) * r, Math.sin(a) * r]); } return o; };

  // ---------- revolver ----------
  // The bore is at BORE; six chambers lie about an axis below it, one of them always in line.
  const BORE = 0.08, REACH = 0.0162, AXIS = BORE - REACH, C0 = 0.0165, C1 = 0.0635;
  const HINGE = [0.04, -0.0115]; // the crane's hinge: low on the left of the frame

  // The cylinder with its rounds, on a crane that swings out to the left; a loader; the hammer. skin(B): the outside
  // of the cylinder about its own line. more(t, st): anything else that moves.
  function works(B, skin, hammer, more) {
    const { Q, steel, brass, bore } = B, copper = B.fin('polish', '#c07a4a', '#7c4424', { roughness: 0.35, metalness: 0.8, envMapIntensity: 0.9 });
    let drum, shells, loader;
    const at = (i) => { const a = (i / 6) * TAU; return [AXIS + Math.cos(a) * REACH, Math.sin(a) * REACH]; };
    const crane = group(B, 0, HINGE[0], HINGE[1], () => {
      B.plate([[C1, AXIS - 0.024], [C1 + 0.0055, AXIS - 0.024], [C1 + 0.0055, AXIS + 0.006], [C1, AXIS + 0.006]], 0.013, steel, 0, 0.0012);
      B.turn([[C1, 0.0046], [C1 + 0.03, 0.0046], [C1 + 0.031, 0.0036], [C1 + 0.031, 0]], steel, AXIS, 0, 18);
      drum = group(B, 0, AXIS, 0, () => {
        skin(B);
        for (let i = 0; i < 6; i++) { const [y, z] = at(i); B.turn([[C1 + 0.0002, 0.0062], [C1 + 0.0004, 0]], bore, y, z, 18); B.turn([[C1 - 0.0004, 0.0068], [C1 + 0.0009, 0.0066], [C1 + 0.0009, 0.0056]], steel, y, z, 20); B.turn([[C0 - 0.0002, 0], [C0 - 0.0002, 0.0064]], bore, y, z, 16); }
        B.turn([[C0 - 0.0022, 0], [C0 - 0.0022, 0.0052], [C0, 0.0058]], steel, AXIS, 0, 12);
        shells = group(B, 0, AXIS, 0, () => { for (let i = 0; i < 6; i++) { const [y, z] = at(i); B.turn([[C0 - 0.0019, 0], [C0 - 0.0021, 0.0021], [C0 - 0.0016, 0.0023], [C0 - 0.0019, 0.0072], [C0 - 0.0012, 0.0076], [C0 - 0.0003, 0.0076], [C0, 0.0062], [C0 + 0.012, 0.006]], brass, y, z, 18); B.turn([[C0 - 0.0026, 0], [C0 - 0.0021, 0.0019]], copper, y, z, 12); } });
      });
      loader = group(B, 0, AXIS, 0, () => {
        for (let i = 0; i < 6; i++) { const [y, z] = at(i); B.turn([[C0 - 0.002, 0.0072], [C0, 0.006], [C0 + 0.02, 0.0058], [C0 + 0.026, 0.004], [C0 + 0.0275, 0]], brass, y, z, 16); }
        B.turn([[C0 - 0.022, 0], [C0 - 0.022, 0.0085], [C0 - 0.013, 0.0085], [C0 - 0.012, 0.022], [C0 - 0.0105, 0.0232], [C0 - 0.004, 0.0232], [C0 - 0.0026, 0.022], [C0 - 0.0026, 0]], B.red, AXIS, 0, 26);
      });
      loader.visible = false;
    });
    // drum and loader were hung on the gun while the crane's own group was being filled: they came along with it.
    const cock = group(B, -0.0235, 0.066, 0, () => hammer(B));
    let shot = -99, turn = 0, from = 0;
    const tick = (dt, st) => {
      const t = st.time, r = st.reload;
      if (st.shotAt !== shot) { shot = st.shotAt; if (shot > 0 && t - shot < 1) { from = turn; turn += 1; } }
      const since = t - shot, step = since < 1 ? ss(0.12, 0.27, since) : 1;
      let spin = lerp(from, turn, step);
      // The hammer falls with the shot and is drawn back as the next chamber comes round.
      cock.rotation.z = since < 1 ? 0.62 * ss(0.1, 0.27, since) : 0.62;
      const out = r >= 0 ? ss(0.09, 0.19, r) * (1 - ss(0.84, 0.9, r)) : 0;
      crane.rotation.x = -1.75 * out;
      if (r >= 0) { spin += ss(0.84, 1, r) * 3; cock.rotation.z = 0.62 * (1 - out); if (r > 0.97) { turn = Math.round(turn); from = turn; } }
      drum.rotation.x = -(spin / 6) * TAU;
      const throwOut = r >= 0 ? ss(0.26, 0.31, r) : 0, back = r >= 0 && r < 0.36;
      shells.position.x = -0.03 * throwOut * (r < 0.36 ? 1 : 0);
      shells.visible = !(r >= 0.36 && r < 0.7) && !(r < 0 && st.loaded === 0 && since > 1.2) || back;
      loader.visible = r > 0.42 && r < 0.74;
      const go = 1 - ss(0.46, 0.64, r), off = ss(0.68, 0.74, r);
      loader.position.x = -0.12 * go - 0.07 * off; loader.position.y = AXIS - HINGE[0] - 0.03 * off; loader.rotation.x = drum.rotation.x;
      if (more) more(dt, st, since);
    };
    tick(0, { time: 0, shotAt: -99, reload: -1, loaded: 6 });
    return tick;
  }
  // Frame with its window, the shield behind the cylinder and the grip's steel, shared in outline, not in metal.
  const FRAME = [[-0.037, 0.046], ['q', -0.036, 0.066, -0.0235, 0.0795], [-0.0125, 0.0935], [-0.002, 0.0985], [0.084, 0.0985], [0.0905, 0.093], [0.0905, 0.0345], [0.083, 0.0285], [0.012, 0.0285], ['q', -0.006, 0.026, -0.018, 0.018], [-0.044, 0.026], [-0.0465, 0.038]];
  const WINDOW = [[C0 - 0.0035, 0.0375], [C1 + 0.0062, 0.0375], [C1 + 0.0062, 0.0895], [C0 - 0.0035, 0.0895]];

  // The Stationmaster: long blued barrel under a full rib, walnut, brass where a hand polishes it, a crest on the side.
  MAKE.revolver = (B) => {
    const { Q, blued, steel, brass, bore } = B, wal = B.wood('#84502f', '#3a1d10', 0.42);
    B.plate(FRAME, 0.0265, blued, 0, 0.0034, [WINDOW]);
    for (const s of TWO) B.turn([[C0 - 0.0105, 0.0195], [C0 - 0.006, 0.0238], [C0 - 0.0034, 0.0238], [C0 - 0.0034, 0.005]], blued, AXIS, s * 0.0005, 40);
    // Barrel with a crown, the rib along its top, the shroud the rod lies in.
    B.turn([[0.084, 0.0142], [0.092, 0.0142], [0.094, 0.0132], [0.238, 0.0116], [0.2395, 0.0124], [0.2475, 0.0124], [0.25, 0.0108], [0.2495, 0.0078], [0.243, 0.0066], [0.225, 0]], blued, BORE, 0, 40);
    B.put(Q.sweep([[0.086, Q.sec(0.086, 0.0985, 0.0062, 0.0014, 0.001)], [0.236, Q.sec(0.0865, 0.0985, 0.0052, 0.0014, 0.001)], [0.241, Q.sec(0.0865, 0.0945, 0.0046, 0.001, 0.001)]], 30), blued);
    for (let i = 0; i < 24; i++) B.box(0.0016, 0.0008, 0.0086, bore, 0.096 + i * 0.0052, 0.0987, 0);
    B.put(Q.sweep([[0.086, Q.sec(0.0545, 0.0745, 0.0098, 0.003, 0.0085, 5)], [0.176, Q.sec(0.0575, 0.0745, 0.0088, 0.003, 0.0078, 5)], [0.196, Q.sec(0.0665, 0.0745, 0.0062, 0.002, 0.0038, 5)]], 34), blued);
    B.turn([[0.09, 0.0151], [0.0915, 0.016], [0.0965, 0.016], [0.098, 0.0151]], brass, BORE, 0, 40); B.turn([[0.2365, 0.0124], [0.2375, 0.0131], [0.2395, 0.0131], [0.2405, 0.0124]], brass, BORE, 0, 40);
    // Blade with a brass bead, a notch cut in a raised leaf.
    B.plate([[0.212, 0.097], [0.24, 0.097], [0.238, 0.108], [0.2335, 0.1128], [0.23, 0.1128], ['q', 0.222, 0.103, 0.212, 0.0995]], 0.0036, blued, 0, 0.0007); B.put(new B.THREE.SphereGeometry(0.0021, 14, 10), brass, 0.2318, 0.1112, 0);
    B.run(-0.004, 0.02, Q.sec(0.097, 0.1035, 0.0125, 0.002, 0.0005), blued, 0.001); for (const s of TWO) B.plate([[-0.0035, 0.102], [0.0095, 0.102], [0.007, 0.1145], [0.0035, 0.1163], [-0.0035, 0.1163]], 0.0098, blued, s * 0.0077, 0.0009);
    // The sideplate: a thin brass line round it, the company's crest: a winged wheel.
    for (const s of TWO) { B.screw(-0.0255, 0.0415, s * 0.0133, steel, 0.0032); B.screw(0.0765, 0.0335, s * 0.0133, steel, 0.0028); B.screw(0.0035, 0.0345, s * 0.0133, steel, 0.0028); }
    for (const s of TWO) {
      const x = -0.0115, y = 0.0585, z = s * 0.0137; B.ring(0.0072, 0.0009, brass, x, y, z, 0, 0, 0, 30); B.ring(0.0019, 0.0009, brass, x, y, z, 0, 0, 0, 14);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26; B.box(0.0055, 0.0009, 0.0009, brass, x + Math.cos(a) * 0.0045, y + Math.sin(a) * 0.0045, z, a); }
    }
    B.plate([[-0.0195, 0.0715], [-0.0085, 0.0745], [-0.0085, 0.079], [-0.0175, 0.0765]], 0.004, steel, -0.0145, 0.0011); for (let i = 0; i < 4; i++) B.box(0.0009, 0.004, 0.001, bore, -0.0105 - i * 0.002, 0.0755 - i * 0.0005, -0.0166);
    // Grip: a plough-handle's curve, swelling to the palm, a brass cap, a long screw; diamonds of chequering.
    const G = Q.body([[0.0125, 0.03], ['q', 0.011, 0.012, 0.0005, 0.0], ['q', 0.0065, -0.012, 0.0015, -0.034], ['q', -0.0045, -0.068, -0.0065, -0.094], [-0.0085, -0.1085], [-0.0625, -0.1145], ['q', -0.0565, -0.082, -0.0475, -0.05], ['q', -0.0405, -0.022, -0.0465, 0.004], ['q', -0.0525, 0.026, -0.0465, 0.0405], [-0.034, 0.0375], [-0.018, 0.0245]], (x, y) => 0.0142 + 0.0042 * ss(-0.02, -0.09, y) - 0.002 * ss(-0.005, 0.02, y), 0.015);
    B.carve(G, 0.004, 0.0205, wal);
    for (const s of TWO) { B.patch(G, [[-0.0035, -0.03], [-0.0135, -0.089], [-0.0525, -0.0935], [-0.0385, -0.034]], s, B.check('#74462a', '#26120a'), 0.0009); B.knob([[0.013, 0.0052], [0.0182, 0.0052], [0.0191, 0.0042], [0.0191, 0]], brass, -0.0235, -0.012, s, 22); B.screw(-0.0235, -0.012, s * 0.0189, brass, 0.0026); }
    B.plate([[-0.0062, -0.1055], [-0.0642, -0.1118], [-0.0665, -0.117], [-0.0655, -0.1195], [-0.0068, -0.1128], [-0.0045, -0.109]], 0.0375, brass, 0, 0.0022); B.put(new B.THREE.TorusGeometry(0.0078, 0.0016, 8, 22), brass, -0.0375, -0.1235, 0);
    B.trigger(0.0125, 0.03, 0.0605, 0.03, 0.031, blued, brass);
    B.mark('STATIONMASTER', 0.062, 0.166, 0.08, 0.0128, 1, '#d8b568', 0.8); B.mark('No 0714', 0.036, 0.04, 0.0335, -0.0133, -1); B.mark('.44 SPOOR', 0.05, 0.166, 0.08, -0.0128, -1);
    // The cylinder is fluted between the chambers.
    const tick = works(B, () => {
      const S = (d, k) => { const o = []; for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU, m = Math.abs((((a / TAU) * 6 + 0.5) % 1 + 1) % 1 - 0), q = Math.min(m, 1 - m), r = (0.0241 - k) - d * Math.pow(clamp(1 - q / 0.24, 0, 1), 0.7) * 0.0052; o.push([AXIS + Math.cos(a) * r, Math.sin(a) * r]); } return o; };
      B.put(Q.sweep([[C0, S(0, 0.0012)], [C0 + 0.0012, S(0, 0)], [C0 + 0.018, S(0, 0)], [C0 + 0.0225, S(0.75, 0)], [C0 + 0.027, S(1, 0)], [C1 - 0.0015, S(1, 0)], [C1, S(1, 0.0014)]], 34), blued);
      for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; B.put(new B.THREE.BoxGeometry(0.0042, 0.0006, 0.0034), bore, C0 + 0.0085, AXIS + Math.cos(a) * 0.0241, Math.sin(a) * 0.0241, a, 0, 0); }
      B.turn([[C0 + 0.0024, 0.0241], [C0 + 0.003, 0.0244], [C0 + 0.0042, 0.0244], [C0 + 0.0048, 0.0241]], brass, AXIS, 0, 48);
    }, () => {
      B.bar([[-0.0235, 0.066, 0.005, 0.005, 0.0042, 3], [-0.0225, 0.078, 0.0046, 0.0046, 0.0042, 3], [-0.0215, 0.0885, 0.004, 0.0046, 0.0042, 3], [-0.0275, 0.0965, 0.0028, 0.003, 0.0046, 3], [-0.0385, 0.098, 0.0017, 0.002, 0.0056, 3]], steel, { sub: 5, seg: 16 });
      for (let i = 0; i < 5; i++) B.box(0.0009, 0.0011, 0.0098, bore, -0.0285 - i * 0.0021, 0.0994 + i * 0.0002, 0, -0.1); B.plate([[-0.02, 0.079], [-0.0125, 0.08], [-0.0125, 0.0825], [-0.02, 0.0845]], 0.004, steel, 0, 0.0008);
    });
    return { muzzle: 0.272, sight: 0.112, height: BORE, tick, settled: true };
  };

  // The Boilerman: the same gun as a fitter would build it. Riveted plate, a stub of a barrel in a collar of bolts, a
  // copper cylinder in iron hoops, a steam pipe and a gauge that jumps with every shot, sacking wound round the grip.
  MAKE.revolver1 = (B) => {
    const { Q, steel, dull, bore, brass } = B, iron = B.fin('grain', '#7d8286', '#4d5256', { roughness: 0.46, metalness: 0.65, envMapIntensity: 0.9 }), dark = B.fin('grain', '#50545a', '#2c2f33', { roughness: 0.5, metalness: 0.6, envMapIntensity: 0.8 });
    const copper = B.fin('polish', '#c9794a', '#8a4526', { roughness: 0.32, metalness: 0.82, envMapIntensity: 0.95 });
    const rivet = (x, y, z, r) => { const o = B.put(new B.THREE.SphereGeometry(r || 0.0021, 12, 8), steel, x, y, z); o.scale.z = 0.55; };
    B.plate(FRAME, 0.029, iron, 0, 0.0026, [WINDOW]);
    for (const s of TWO) { for (const [x, y] of [[-0.03, 0.052], [-0.0225, 0.0685], [-0.0085, 0.0885], [-0.0035, 0.0345], [0.02, 0.0325], [0.042, 0.0325], [0.064, 0.0325], [0.08, 0.036], [0.081, 0.055], [0.081, 0.074], [0.08, 0.0925], [0.06, 0.0945], [0.04, 0.0945], [0.02, 0.0945]]) rivet(x, y, s * 0.0146); }
    for (const s of TWO) B.turn([[C0 - 0.0115, 0.0205], [C0 - 0.006, 0.0248], [C0 - 0.0034, 0.0248], [C0 - 0.0034, 0.005]], iron, AXIS, s * 0.0005, 36);
    // Barrel: eight flats, then a bolted collar with a wide mouth.
    const oct = (r) => { const o = []; for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; o.push([BORE + Math.cos(a) * r, Math.sin(a) * r]); } return o; };
    B.put(Q.sweep([[0.0885, oct(0.0184)], [0.09, oct(0.0192)], [0.196, oct(0.0178)]], 20), dark);
    B.turn([[0.194, 0.0165], [0.194, 0.0212], [0.1955, 0.0224], [0.2045, 0.0224], [0.206, 0.0212], [0.206, 0.0186], [0.22, 0.0178], [0.2225, 0.0192], [0.2275, 0.0192], [0.2295, 0.0176], [0.2295, 0.0098], [0.222, 0.0068], [0.2, 0]], iron, BORE, 0, 40);
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; B.hexbolt(0.2058, BORE + Math.cos(a) * 0.0196, Math.sin(a) * 0.0196, 0.0026, 0.0026, steel, 1, 0, 0); }
    for (const x of [0.104, 0.18]) B.turn([[x - 0.004, 0.0192], [x - 0.0032, 0.0205], [x + 0.0032, 0.0205], [x + 0.004, 0.0192]], steel, BORE, 0, 8);
    // The pipe under the barrel, with its union nuts, bending up into the frame.
    B.wire([[0.078, 0.047, 0], [0.096, 0.0485, 0], [0.11, 0.0525, 0], [0.13, 0.054, 0], [0.172, 0.054, 0], [0.186, 0.057, 0], [0.198, 0.065, 0]], 0.0052, copper, 44, 14);
    for (const x of [0.128, 0.166]) { B.put(Q.turn([[-0.004, 0.0052], [-0.004, 0.0074], [0.004, 0.0074], [0.004, 0.0052]], 6), brass, x, 0.054, 0); } B.box(0.005, 0.014, 0.006, dark, 0.147, 0.0595, 0);
    // Sights off a boiler door: a thick post, a notch between two lugs.
    B.plate([[0.196, 0.098], [0.21, 0.098], [0.207, 0.1128], [0.2, 0.1128]], 0.0044, iron, 0, 0.0008); B.put(new B.THREE.CircleGeometry(0.0017, 16), B.white, 0.1981, 0.1095, 0, 0, -Math.PI / 2, 0);
    B.run(-0.004, 0.02, Q.sec(0.097, 0.1035, 0.0135, 0.0015, 0.0005), iron, 0.001); for (const s of TWO) { B.plate([[-0.0035, 0.102], [0.0105, 0.102], [0.0105, 0.1163], [-0.0035, 0.1163]], 0.0098, iron, s * 0.0082, 0.0012); B.put(new B.THREE.CircleGeometry(0.0015, 14), B.white, -0.0037, 0.1105, s * 0.0082, 0, -Math.PI / 2, 0); }
    // The gauge, facing back and out on the left where its owner can read it.
    const gx = -0.016, gy = 0.0575, face = -0.0215;
    B.knob([[0.012, 0.0085], [0.0195, 0.0085], [0.0205, 0.0098], [0.0222, 0.0098], [0.0228, 0.009], [0.0222, 0.0084]], brass, gx, gy, -1, 30); B.put(new B.THREE.CircleGeometry(0.0086, 26), B.white, gx, gy, face, 0, Math.PI, 0);
    for (let i = 0; i < 9; i++) { const a = -0.6 + (i / 8) * (Math.PI + 1.2); B.put(new B.THREE.BoxGeometry(0.0018, 0.0004, 0.0003), i > 6 ? B.red : bore, gx - Math.cos(a) * 0.0071, gy + Math.sin(a) * 0.0071, face - 0.0002, 0, 0, -a); }
    const hand = group(B, gx, gy, face - 0.0006, () => { B.box(0.0072, 0.0007, 0.0004, B.red, gx + 0.0028, gy, face - 0.0006); B.box(0.0024, 0.0024, 0.0008, bore, gx, gy, face - 0.0006, 0.78); });
    // Grip: a plain core, sacking wound round it, tied off with cord.
    const cloth = B.L.cloth('#8d8062'), G = Q.body([[0.0125, 0.03], ['q', 0.0095, 0.01, 0.003, -0.012], ['q', -0.0025, -0.06, -0.0075, -0.104], [-0.0105, -0.109], [-0.0565, -0.1145], ['q', -0.0525, -0.07, -0.0475, -0.032], ['q', -0.0445, 0.002, -0.0485, 0.028], [-0.0455, 0.04], [-0.018, 0.0245]], 0.0146, 0.012);
    B.carve(G, 0.0044, 0.0165, B.wood('#5a4434', '#2a1c12'));
    for (let i = 0; i < 9; i++) { const y = -0.008 - i * 0.0103, x = -0.0182 - 0.00115 * i, w = 0.0272 - 0.0002 * i; B.bar([[x - 0.0015, y - 0.0062, w, w - 0.002, 0.0168, 3.4], [x + 0.0008, y + 0.0062, w - 0.0006, w - 0.0025, 0.0162, 3.4]].map((q) => q), cloth, { sub: 2, seg: 26, cap: 0.12 }).rotation.z = i % 2 ? 0.012 : -0.012; }
    for (const y of [0.0005, -0.0985]) B.bar([[-0.0215 - (y < -0.05 ? 0.011 : 0), y - 0.0012, 0.0276, 0.0262, 0.0176, 3.4], [-0.0215 - (y < -0.05 ? 0.011 : 0), y + 0.0012, 0.0276, 0.0262, 0.0176, 3.4]], B.L.cloth('#5d4a30'), { sub: 2, seg: 26, cap: 0.1 });
    B.plate([[-0.0062, -0.1055], [-0.0592, -0.1118], [-0.0605, -0.1195], [-0.0068, -0.1135]], 0.034, iron, 0, 0.002); for (const s of TWO) B.put(new B.THREE.SphereGeometry(0.002, 10, 8), steel, -0.033, -0.1125, s * 0.017);
    B.trigger(0.0125, 0.03, 0.0605, 0.03, 0.031, iron, copper, 0.0062);
    B.mark('BOILERMAN', 0.05, 0.148, BORE, 0.0173, 1); B.mark('MAX 12 BAR', 0.044, 0.148, BORE, -0.0173, -1);
    let needle = 0.4;
    const tick = works(B, () => {
      B.turn([[C0, 0.0228], [C0 + 0.0012, 0.0238], [C1 - 0.0012, 0.0238], [C1, 0.0226]], copper, AXIS, 0, 48);
      for (const x of [C0 + 0.006, C1 - 0.007]) { B.turn([[x - 0.0036, 0.0236], [x - 0.003, 0.0249], [x + 0.003, 0.0249], [x + 0.0036, 0.0236]], dark, AXIS, 0, 48); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU, o = B.put(new B.THREE.SphereGeometry(0.0019, 10, 8), steel, x, AXIS + Math.cos(a) * 0.0248, Math.sin(a) * 0.0248); o.scale.setScalar(0.9); } }
      for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; B.put(new B.THREE.BoxGeometry(0.018, 0.0012, 0.0042), dark, (C0 + C1) / 2, AXIS + Math.cos(a) * 0.0236, Math.sin(a) * 0.0236, a, 0, 0); }
    }, () => {
      B.bar([[-0.0235, 0.066, 0.0055, 0.0055, 0.005, 4], [-0.0225, 0.079, 0.005, 0.005, 0.005, 4], [-0.0225, 0.0895, 0.0045, 0.005, 0.005, 4], [-0.0305, 0.0965, 0.003, 0.003, 0.005, 3]], iron, { sub: 5, seg: 14 });
      // Its spur is a little valve wheel.
      B.put(new B.THREE.TorusGeometry(0.0078, 0.0019, 9, 24), copper, -0.0345, 0.099, 0, Math.PI / 2, 0.25, 0); for (let i = 0; i < 3; i++) B.box(0.0145, 0.0014, 0.0016, copper, -0.0345, 0.099, 0, 0, (i / 3) * Math.PI); B.plate([[-0.02, 0.079], [-0.0125, 0.08], [-0.0125, 0.0825], [-0.02, 0.0845]], 0.005, steel, 0, 0.0008);
    }, (dt, st, since) => {
      const want = since < 0.09 ? 3.3 : 0.5 + Math.sin(st.time * 5) * 0.03;
      needle += (want - needle) * (1 - Math.exp(-dt * (since < 0.09 ? 50 : 4)));
      hand.rotation.z = Math.PI - needle;
    });
    return { muzzle: 0.272, sight: 0.112, height: BORE, tick, settled: true };
  };

  // ---------- burst rifle ----------
  // Three small tell-tales at the back, one for each round of the burst: they go out one after another and come back
  // together when the next burst is ready. show(i, on).
  function counter(show) {
    let shot = -99, n = 0;
    const lit = [null, null, null];
    return (dt, st) => {
      if (st.shotAt !== shot) { n = st.shotAt - shot > 0.2 ? 1 : n + 1; shot = st.shotAt; }
      const since = st.time - shot, back = since > 0.32 && st.reload < 0;
      for (let i = 0; i < 3; i++) { const on = st.reload < 0 && (back || i >= n) ? 1 : 0; if (on !== lit[i]) { lit[i] = on; show(i, on); } }
    };
  }
  const magazine = (B, m, foot, bend) => {
    // Behind the grip, raked a little forward at the foot.
    const at = (k) => [-0.136 + bend * k * k, 0.022 - 0.152 * k];
    B.bar([0, 0.25, 0.5, 0.75, 1].map((k) => [...at(k), 0.0255, 0.0255, 0.0132, 9]), m, { sub: 4, seg: 28, cap: 0.1, deg: 40 });
    const p = at(1.02); B.box(0.058, 0.0105, 0.0325, foot, p[0], p[1], 0, bend * 9);
    return at;
  };

  // The Dispatcher: a short rifle with its magazine behind the hand, in signal cream and slate, a flat glass for a
  // sight and three amber lamps that count the burst.
  MAKE.burst = (B) => {
    const { Q, blued, steel, bore, rubber, black, poly } = B, slate = B.fin('grain', '#49545c', '#2d363c', { roughness: 0.6, metalness: 0.15, envMapIntensity: 0.5 }), cream = B.fin('grain', '#dcd4bd', '#b5ac92', { roughness: 0.62, metalness: 0.02, envMapIntensity: 0.4 }), amber = B.L.plain(0xc8741c, 0.5, 0);
    // The body in two halves: a slate chassis with a cream shell let into it.
    const under = Q.body([[0.312, 0.05], [0.306, 0.0385], [0.156, 0.0365], ['q', 0.128, 0.034, 0.112, 0.018], [0.09, 0.006], [-0.095, 0.006], [-0.1, -0.022], [-0.172, -0.022], [-0.18, -0.004], [-0.33, -0.03], ['q', -0.345, -0.032, -0.3455, -0.018], [-0.342, 0.06], [0.312, 0.06]], (x, y) => 0.0205 + 0.002 * ss(-0.05, -0.12, x), 0.007); B.carve(under, 0.005, 0.0245, slate);
    const shell = Q.body([[0.306, 0.0525], [0.298, 0.082], ['q', 0.294, 0.0905, 0.28, 0.0915], [-0.2, 0.0935], ['q', -0.29, 0.0935, -0.341, 0.084], [-0.3435, 0.034], [-0.236, 0.041], ['q', -0.2, 0.0445, -0.176, 0.0445], [0.066, 0.0445], [0.1, 0.0525]], (x, y) => 0.0238 - 0.005 * ss(0.075, 0.095, y), 0.0085); B.carve(shell, 0.005, 0.0265, cream);
    B.carve(Q.body([[-0.34, 0.0865], ['q', -0.337, 0.03, -0.342, -0.0335], [-0.357, -0.0355], ['q', -0.36, 0.03, -0.3585, 0.088]], 0.0225, 0.01), 0.0045, 0.025, rubber);
    // An amber stripe, vents over the barrel, the port with its bolt on the right behind the hand.
    for (const s of TWO) { for (let i = 0; i < 5; i++) B.plate([[0.158 + i * 0.026, 0.06], [0.174 + i * 0.026, 0.06], [0.18 + i * 0.026, 0.076], [0.164 + i * 0.026, 0.076]], 0.0022, bore, s * 0.0234, 0.0006); B.box(0.1, 0.0042, 0.0014, amber, 0.02, 0.0535, s * 0.0238); B.plate([[0.076, 0.0514], [0.084, 0.0514], [0.09, 0.0556], [0.082, 0.0556]], 0.0014, amber, s * 0.0238, 0.0003); B.plate([[0.09, 0.0514], [0.098, 0.0514], [0.104, 0.0556], [0.096, 0.0556]], 0.0014, amber, s * 0.0238, 0.0003); }
    B.plate([[-0.166, 0.053], [-0.1, 0.053], [-0.1, 0.0785], [-0.166, 0.0785]], 0.003, slate, 0.0232, 0.001); B.box(0.056, 0.0175, 0.001, bore, -0.133, 0.0658, 0.0248); B.box(0.05, 0.012, 0.0022, steel, -0.134, 0.0665, 0.0248);
    B.box(0.022, 0.008, 0.012, black, 0.128, 0.083, -0.0265); B.box(0.044, 0.0032, 0.001, bore, 0.128, 0.083, -0.0222);
    // Barrel, a sleeve with three rings on it, a brake of three slots.
    B.turn([[0.3, 0.0155], [0.312, 0.0155], [0.3135, 0.0142], [0.336, 0.0142], [0.338, 0.0098], [0.535, 0.0092]], blued, 0.066, 0, 34); for (let i = 0; i < 3; i++) B.turn([[0.3165 + i * 0.0065, 0.0142], [0.317 + i * 0.0065, 0.0151], [0.3195 + i * 0.0065, 0.0151], [0.32 + i * 0.0065, 0.0142]], black, 0.066, 0, 34);
    B.turn([[0.53, 0.0094], [0.5315, 0.0132], [0.54, 0.0138]], black, 0.066, 0, 34); B.put(Q.vented(0.0138, 0.0042, 0.54, 0.579, 4, 3, 0.004, 0.6, 5, false, Math.PI / 4), black, 0, 0.066, 0); B.turn([[0.579, 0.0138], [0.5825, 0.0128], [0.5835, 0.0116], [0.5835, 0.0062], [0.577, 0.0056], [0.577, 0.01]], black, 0.066, 0, 34); B.turn([[0.535, 0.0048], [0.581, 0.0048]], bore, 0.066, 0, 12);
    // Rail, and a flat glass in a hoop with one lit dot.
    B.rail(-0.055, 0.262, 0.1045, black); B.run(0.052, 0.104, Q.sec(0.1, 0.1125, 0.0145, 0.003, 0.002), black, 0.0012); B.knob([[0.014, 0.0052], [0.0185, 0.0052], [0.0192, 0.0042], [0.0192, 0]], steel, 0.078, 0.106, 1, 18);
    B.put(Q.plate([[-0.02, 0.1105], [0.02, 0.1105], [0.0205, 0.1405], ['q', 0.0205, 0.1505, 0.0105, 0.1505], [-0.0105, 0.1505], ['q', -0.0205, 0.1505, -0.0205, 0.1405]], 0.012, 0.0014, [[[-0.0165, 0.114], [0.0165, 0.114], [0.017, 0.139], ['q', 0.017, 0.147, 0.009, 0.147], [-0.009, 0.147], ['q', -0.017, 0.147, -0.017, 0.139]]]), black, 0.092, 0, 0, 0, Math.PI / 2, 0);
    const pane = new B.THREE.MeshStandardMaterial({ color: 0x9fc4c8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.13, depthWrite: false }); B.put(new B.THREE.PlaneGeometry(0.034, 0.034), pane, 0.092, 0.13, 0, 0, -Math.PI / 2, 0); B.put(new B.THREE.CircleGeometry(0.0009, 14), new B.THREE.MeshBasicMaterial({ color: 0xff5a2a, toneMapped: false }), 0.0915, 0.13, 0, 0, -Math.PI / 2, 0);
    const at = magazine(B, B.fin('grain', '#5a5f60', '#3a3e40', { roughness: 0.6, metalness: 0.3, envMapIntensity: 0.6 }), poly, 0.012); for (const s of TWO) for (const o of [-0.014, 0, 0.014]) B.bar([0.3, 0.6, 0.92].map((k) => [at(k)[0] + o, at(k)[1], 0.0028, 0.0028, 0.0015, 2.6]), slate, { sub: 3, seg: 10 }, s * 0.013);
    // Grip and guard in one bow.
    const G = Q.body([[0.034, 0.01], [0.021, -0.012], ['q', 0.018, -0.034, 0.0095, -0.046], ['q', 0.0145, -0.056, 0.0065, -0.07], ['q', 0.003, -0.09, -0.003, -0.112], [-0.0075, -0.1165], [-0.0505, -0.1225], ['q', -0.0455, -0.075, -0.0425, -0.034], ['q', -0.043, -0.012, -0.0565, 0.01]], 0.0165, 0.017); B.carve(G, 0.0045, 0.02, slate); for (const s of TWO) B.patch(G, [[0.004, -0.03], [-0.009, -0.102], [-0.0445, -0.106], [-0.037, -0.034]], s, B.check('#424c53', '#1f262b'), 0.0009);
    B.trigger(0.028, 0.008, 0.096, 0.008, 0.032, slate, amber);
    // Three lamps in a black strip on the left of the hump, tilted to the one who holds it.
    B.box(0.046, 0.0125, 0.004, black, -0.028, 0.079, -0.0232, 0, 0, -0.14); const lamps = [0, 1, 2].map((i) => { const m = new B.THREE.MeshBasicMaterial({ color: 0xffa52a, toneMapped: false }); B.put(new B.THREE.CapsuleGeometry(0.0026, 0.005, 4, 10), m, -0.014 - i * 0.014, 0.0792, -0.0252, 0, 0, Math.PI / 2); return m; });
    for (const x of [-0.27, -0.225, 0.135, 0.28]) for (const s of TWO) B.screw(x, x < -0.2 ? 0.012 : 0.0465, s * (x < -0.2 ? 0.0225 : 0.0205), steel, 0.003);
    B.mark('DISPATCHER 3', 0.072, -0.244, 0.066, 0.0239, 1, '#3a4248', 0.85); B.mark('DISPATCHER 3', 0.072, -0.244, 0.066, -0.0239, -1, '#3a4248', 0.85); B.mark('1 2 3', 0.03, -0.028, 0.068, -0.0239, -1, '#3a4248', 0.8);
    const tick = counter((i, on) => lamps[i].color.setHex(on ? 0xffa52a : 0x3a2410));
    return { muzzle: 0.585, sight: 0.13, height: 0.066, tick, settled: true };
  };

  // The Night Mail: the same rifle from the mail coach's locker. Oxblood lacquer over wood, brass bands, a jacket of
  // drilled brass round the barrel, a leather cheek, and three brass pins that drop one by one.
  MAKE.burst1 = (B) => {
    const { Q, blued, steel, bore, brass } = B, ox = B.wood('#7c2c22', '#3a100c', 0.32), old = B.fin('polish', '#b98d44', '#74531f', { roughness: 0.34, metalness: 0.8, envMapIntensity: 0.9 }), hide = B.L.leather('#4a3020');
    const stock = Q.body([[0.3, 0.05], ['q', 0.302, 0.0375, 0.288, 0.0365], [0.156, 0.0355], ['q', 0.128, 0.033, 0.112, 0.018], [0.092, 0.008], [-0.092, 0.008], [-0.1, -0.012], [-0.176, -0.012], ['q', -0.196, -0.002, -0.215, -0.007], ['q', -0.29, -0.03, -0.334, -0.042], [-0.341, -0.036], ['q', -0.336, 0.02, -0.3405, 0.0735], [-0.334, 0.08], ['q', -0.26, 0.0905, -0.19, 0.0905], [-0.064, 0.0905], ['q', -0.05, 0.089, -0.046, 0.075], [-0.04, 0.062], [0.3, 0.062]], (x, y) => 0.021 + 0.003 * ss(-0.06, -0.2, x), 0.0125); B.carve(stock, 0.0048, 0.0265, ox);
    // Receiver: a rounded steel bridge set into the wood; port on the right.
    B.put(Q.sweep([[-0.05, Q.sec(0.05, 0.0905, 0.0195, 0.0165, 0.002, 6)], [-0.047, Q.sec(0.05, 0.0935, 0.0215, 0.0185, 0.002, 6)], [0.128, Q.sec(0.05, 0.0935, 0.0215, 0.0185, 0.002, 6)], [0.131, Q.sec(0.05, 0.0905, 0.0195, 0.0165, 0.002, 6)]], 34), blued);
    B.plate([[-0.166, 0.05], [-0.1, 0.05], [-0.1, 0.0765], [-0.166, 0.0765]], 0.003, old, 0.0238, 0.001); B.box(0.056, 0.018, 0.001, bore, -0.133, 0.0633, 0.0254); B.box(0.05, 0.012, 0.0022, steel, -0.134, 0.064, 0.0254); for (const x of [-0.162, -0.104]) for (const y of [0.0535, 0.073]) B.screw(x, y, 0.0252, brass, 0.0022);
    B.wire([[0.09, 0.078, -0.018], [0.09, 0.081, -0.03], [0.092, 0.081, -0.041]], 0.0036, steel, 14, 10); B.put(new B.THREE.SphereGeometry(0.0078, 20, 14), brass, 0.0925, 0.081, -0.0465);
    // Drilled jacket, bands, barrel.
    B.put(Q.vented(0.0205, 0.0022, 0.142, 0.42, 6, 9, 0.0092, 0.5, 2, true), old, 0, 0.068, 0); B.turn([[0.14, 0.009], [0.418, 0.0088]], blued, 0.066, 0, 22);
    B.turn([[0.128, 0.0205], [0.1295, 0.0238], [0.1425, 0.0238], [0.144, 0.0205]], old, 0.068, 0, 40); B.turn([[0.414, 0.0205], [0.4155, 0.0225], [0.4255, 0.0225], [0.427, 0.021], [0.431, 0.012], [0.431, 0.009]], old, 0.068, 0, 40); for (const x of [0.2, 0.284]) B.put(Q.sweep([[x - 0.006, Q.sec(0.0355, 0.0905, 0.0226, 0.0195, 0.011, 6)], [x + 0.006, Q.sec(0.0355, 0.0905, 0.0226, 0.0195, 0.011, 6)]], 34), old);
    B.turn([[0.43, 0.0092], [0.552, 0.0088], [0.5535, 0.0118], [0.562, 0.0125], [0.578, 0.0145], [0.5835, 0.0148], [0.5835, 0.0128], [0.572, 0.0062], [0.56, 0]], blued, 0.066, 0, 34); for (const x of [0.5555, 0.5595]) B.ring(0.0125, 0.0008, brass, x, 0.066, 0);
    // Sights: a hooped post on the jacket's cap, a ring on a slender bridge.
    B.plate([[0.402, 0.0875], [0.426, 0.0875], [0.42, 0.112], [0.409, 0.112]], 0.007, old, 0, 0.0014); B.post([[0.11, 0.003], [0.1185, 0.003], [0.119, 0.0015], [0.1325, 0.0012], [0.1325, 0]], steel, 0.4145, 0, 0, 14); B.ring(0.0152, 0.0016, old, 0.4145, 0.128, 0, 0, Math.PI / 2, 0, 34);
    B.plate([[-0.036, 0.092], [0.006, 0.092], [-0.006, 0.1155], [-0.022, 0.1155]], 0.012, blued, 0, 0.002); B.put(Q.turn([[-0.0175, 0.0066], [-0.0175, 0.0116], [-0.0162, 0.0128], [-0.0118, 0.0128], [-0.0105, 0.0116], [-0.0105, 0.0066], [-0.0175, 0.0066]], 32), old, 0, 0.13, 0);
    // Leather over the comb, laced underneath; a brass butt plate; the mail horn on the side.
    B.bar([[-0.308, 0.0515, 0.0385, 0.034, 0.0292, 4], [-0.21, 0.056, 0.0395, 0.03, 0.0288, 4]], hide, { sub: 6, seg: 26, cap: 0.06 }); for (let i = 0; i < 6; i++) for (const s of TWO) B.wire([[-0.3 + i * 0.016, 0.03, s * 0.0252], [-0.292 + i * 0.016, 0.022, s * 0.0252]], 0.0011, B.L.cloth('#c9b88c'), 4, 6);
    B.plate([[-0.334, 0.0775], ['q', -0.33, 0.02, -0.3345, -0.043], [-0.3475, -0.0455], ['q', -0.342, 0.02, -0.347, 0.08]], 0.048, old, 0, 0.0026); for (const y of [0.055, -0.024]) B.put(new B.THREE.SphereGeometry(0.004, 14, 8), brass, -0.345, y, 0).scale.x = 0.4;
    for (const s of TWO) { const z = s * 0.0216; B.ring(0.0062, 0.0012, brass, 0.004, 0.032, z, 0, 0, 0, 24); B.plate([[0.009, 0.0372], [0.026, 0.0388], [0.031, 0.0425], [0.031, 0.0335], [0.026, 0.0372], [0.009, 0.0358]], 0.0022, brass, z, 0.0004); }
    const at = magazine(B, B.fin('polish', '#6c7076', '#3b3f45', { roughness: 0.4, metalness: 0.6, envMapIntensity: 0.8 }), old, 0.016); for (const s of TWO) for (let i = 0; i < 4; i++) { const p = at(0.34 + i * 0.16); B.knob([[0.0126, 0.0034], [0.0136, 0.0032], [0.0134, 0]], brass, p[0], p[1], s, 14); }
    const G = Q.body([[0.034, 0.012], [0.021, -0.012], ['q', 0.0165, -0.05, 0.004, -0.075], ['q', -0.0005, -0.092, -0.0045, -0.108], [-0.009, -0.1135], [-0.0525, -0.1195], ['q', -0.0465, -0.07, -0.0425, -0.034], ['q', -0.043, -0.01, -0.0565, 0.012]], (x, y) => 0.0155 + 0.0025 * ss(-0.05, -0.1, y), 0.018); B.carve(G, 0.0045, 0.0205, ox); for (const s of TWO) B.patch(G, [[0.004, -0.028], [-0.011, -0.098], [-0.0455, -0.102], [-0.037, -0.032]], s, B.check('#6a251c', '#26090a'), 0.0009);
    B.plate([[-0.0035, -0.1095], [-0.0545, -0.1165], [-0.055, -0.121], [-0.004, -0.1145]], 0.035, old, 0, 0.0018); B.trigger(0.028, 0.01, 0.096, 0.01, 0.034, old, steel);
    // The pins stand in a brass strip on the left of the bridge.
    B.box(0.05, 0.004, 0.009, old, -0.012, 0.0935, -0.0125, 0, 0, -0.5);
    const pins = [0, 1, 2].map((i) => group(B, 0.003 - i * 0.015, 0.0945, -0.0135, () => { const x = 0.003 - i * 0.015; B.post([[0.0925, 0.0026], [0.1015, 0.0026], [0.102, 0.0038], [0.1052, 0.0038], [0.106, 0.0028], [0.106, 0]], brass, x, 0, -0.0135, 16); B.post([[0.099, 0.0028], [0.1008, 0.0028]], B.red, x, 0, -0.0135, 14); }));
    B.mark('NIGHT MAIL', 0.06, 0.04, 0.074, 0.0219, 1, '#d8b568', 0.8); B.mark('POST  No 3', 0.05, 0.03, 0.074, -0.0219, -1, '#d8b568', 0.7); B.swivel(-0.27, -0.022, old); B.swivel(0.284, 0.034, old);
    const tick = counter((i, on) => { pins[i].position.y = 0.0945 - (on ? 0 : 0.0082); });
    return { muzzle: 0.585, sight: 0.13, height: 0.066, tick, settled: true };
  };

  // ---------- crossbow ----------
  // The bolt lies along DECK; the string is held at NOCK when drawn and rests at REST.
  const DECK = 0.0785, NOCK = 0.062, REST = 0.292, HEAD = 0.352;
  // A bolt in the groove, tip at x. Shaft and vanes as they fly (src/fx.js).
  function laid(B, shaft, vane) {
    return group(B, 0, 0, 0, () => {
      B.turn([[NOCK, 0], [NOCK, 0.0042], [NOCK + 0.01, 0.0042], [NOCK + 0.011, 0.0036], [0.43, 0.0036]], shaft, DECK, 0, 14);
      B.turn([[0.425, 0.0036], [0.427, 0.005], [0.434, 0.005], [0.442, 0.0066], [0.468, 0.0005], [0.468, 0]], B.steel, DECK, 0, 4);
      for (const a of [Math.PI / 2, -0.35, Math.PI + 0.35]) { const o = B.plate([[NOCK + 0.014, 0.003], [NOCK + 0.074, 0.003], [NOCK + 0.058, 0.0115], [NOCK + 0.018, 0.0155]], 0.0012, vane, 0, 0.0003); o.position.y = DECK; o.rotation.x = Math.PI / 2 - a; }
    });
  }
  // Limbs that bend and a string between them. limb(s): fills a limb on side s, about its root. tips: how far out and
  // back its end is, at rest. Returns the tick.
  function bow(B, root, limb, tip, string, r, bolt, give, more) {
    const { THREE } = B, limbs = TWO.map((s) => group(B, root[0], root[1], s * root[2], () => limb(s)));
    const G = new THREE.CylinderGeometry(r, r, 1, 8).rotateX(Math.PI / 2), half = TWO.map(() => B.put(G, string)), knot = group(B, 0, DECK, 0, () => { B.turn([[-0.0004, r * 1.5], [-0.0004, r * 1.5]], string, DECK, 0, 8); });
    const serve = B.put(new THREE.CylinderGeometry(r * 1.7, r * 1.7, 0.03, 10).rotateX(Math.PI / 2), B.L.cloth('#3a2c20'));
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    // Out and back from the root to the string's end.
    const pose = (k, shake) => {
      const nx = lerp(REST, NOCK, k) + (shake || 0);
      TWO.forEach((s, i) => {
        const w = give * k + (shake || 0) * 0.6; limbs[i].rotation.y = s * w;
        const c = Math.cos(s * w), q = Math.sin(s * w), dx = tip[0] - root[0], dz = s * (tip[2] - root[2]);
        a.set(root[0] + dx * c + dz * q, tip[1], s * root[2] - dx * q + dz * c); b.set(nx, DECK, s * 0.006);
        const o = half[i]; o.position.copy(a).add(b).multiplyScalar(0.5); o.scale.set(1, 1, a.distanceTo(b)); o.lookAt(0, 0, 0); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize());
      });
      serve.position.set(nx, DECK, 0); knot.position.x = nx;
      return nx;
    };
    const tick = (dt, st) => {
      const re = st.reload, since = st.time - st.shotAt;
      const k = re >= 0 ? ss(0.24, 0.51, re) + 0.0 : st.loaded > 0 ? 1 : 0;
      pose(k, !k && since < 0.5 ? Math.sin(since * 120) * 0.012 * Math.exp(-since * 11) : 0);
      bolt.visible = re >= 0 ? re > 0.74 : st.loaded > 0;
      bolt.position.y = re >= 0 ? 0.03 * (1 - ss(0.74, 0.8, re)) : 0;
      if (more) more(k, st);
    };
    tick(0, { time: 0, shotAt: -99, reload: -1, loaded: 1 });
    return tick;
  }
  const ironSights = (B, m, x0, x1) => {
    const { Q, steel } = B;
    B.post([[0.098, 0.0032], [0.1165, 0.0032], [0.117, 0.0015], [0.1305, 0.0012], [0.1305, 0]], steel, x1, 0, 0, 14); B.ring(0.0148, 0.0016, m, x1, 0.126, 0, 0, Math.PI / 2, 0, 32); B.box(0.012, 0.026, 0.0075, m, x1, 0.1, 0); for (const s of TWO) { B.box(0.012, 0.0045, 0.0075, m, x1, 0.0885, s * 0.007); B.box(0.012, 0.024, 0.0036, m, x1, 0.079, s * 0.0122); }
    B.put(Q.turn([[x0 - 0.003, 0.0064], [x0 - 0.003, 0.0112], [x0 - 0.0018, 0.0123], [x0 + 0.0018, 0.0123], [x0 + 0.003, 0.0112], [x0 + 0.003, 0.0064], [x0 - 0.003, 0.0064]], 30), m, 0, 0.128, 0); B.plate([[x0 - 0.016, 0.07], [x0 + 0.017, 0.07], [x0 + 0.005, 0.1165], [x0 - 0.005, 0.1165]], 0.009, m, 0, 0.0016);
  };

  // The Poacher: a dark walnut tiller with an ash bow bound on in rawhide, a horn groove, a hemp string.
  MAKE.crossbow = (B) => {
    const { Q, blued, steel, bore, brass } = B, wal = B.wood('#7d4c2c', '#34190d', 0.55), ash = B.wood('#b78a52', '#6f4a24', 0.5), horn = B.fin('polish', '#cbb98f', '#8f7a52', { roughness: 0.4, metalness: 0, envMapIntensity: 0.4 }), hide = B.L.leather('#5c3a22'), raw = B.L.cloth('#b39a68'), hemp = B.L.cloth('#cbb78a');
    const ST = Q.body([[0.375, 0.07], ['q', 0.384, 0.055, 0.366, 0.046], ['q', 0.3, 0.036, 0.2, 0.034], ['q', 0.13, 0.033, 0.104, 0.017], [0.086, 0.004], [-0.05, 0.004], ['q', -0.052, -0.034, -0.057, -0.098], ['q', -0.0585, -0.112, -0.05, -0.116], [-0.018, -0.111], ['q', -0.008, -0.108, -0.006, -0.094], ['q', 0.004, -0.045, 0.024, 0.004], [-0.05, 0.004]].slice(0, 6).concat([['q', -0.09, -0.004, -0.13, 0.004], ['q', -0.24, -0.012, -0.35, -0.052], [-0.362, -0.046], ['q', -0.356, 0.01, -0.3625, 0.066], [-0.354, 0.073], ['q', -0.24, 0.0725, -0.17, 0.0605], ['q', -0.115, 0.0535, -0.078, 0.064], ['q', -0.06, 0.07, -0.03, 0.07]]), (x, y) => 0.0195 + 0.0035 * ss(-0.15, -0.3, x) - 0.002 * ss(0.05, 0.2, x), 0.014); B.carve(ST, 0.0048, 0.025, wal);
    const G = Q.body([[0.03, 0.012], ['q', 0.018, -0.03, 0.004, -0.07], ['q', -0.0015, -0.09, -0.0045, -0.106], [-0.0095, -0.113], [-0.0515, -0.119], ['q', -0.0465, -0.07, -0.044, -0.034], ['q', -0.046, -0.01, -0.066, 0.012]], 0.0165, 0.017); B.carve(G, 0.0045, 0.02, wal); for (let i = 0; i < 6; i++) B.bar([[-0.0165 - i * 0.003, -0.032 - i * 0.0112, 0.0262, 0.0245, 0.0182, 3], [-0.0145 - i * 0.003, -0.0225 - i * 0.0112, 0.0268, 0.0245, 0.0182, 3]], hide, { sub: 2, seg: 24, cap: 0.12 });
    // Groove: two strips of horn with the bolt between; the lock and its claw.
    for (const s of TWO) B.run(0.04, 0.372, Q.sec(0.0675, 0.0752, 0.0032, 0.001, 0.0005).map(([y, z]) => [y, z + s * 0.0062]), horn, 0.0008);
    B.plate([[-0.03, 0.05], [0.066, 0.05], [0.066, 0.0705], [0.052, 0.0745], [-0.02, 0.0745], [-0.03, 0.068]], 0.0425, blued, 0, 0.0022); for (const s of TWO) { B.screw(-0.0205, 0.059, s * 0.0212, steel, 0.0032); B.screw(0.054, 0.057, s * 0.0212, steel, 0.0032); B.knob([[0.018, 0.0078], [0.0222, 0.0078], [0.023, 0.0066], [0.023, 0]], brass, 0.018, 0.061, s, 26); } for (const s of TWO) B.plate([[0.036, 0.073], [0.058, 0.073], [0.0605, 0.083], [0.055, 0.0845], [0.051, 0.078], [0.036, 0.078]], 0.0042, steel, s * 0.0085, 0.001);
    B.trigger(0.026, 0.008, 0.084, 0.008, 0.032, blued, brass);
    // Stirrup of bent iron, leather where the boot goes; the binding that holds the bow.
    B.wire([[0.372, 0.06, -0.015], [0.392, 0.06, -0.026], [0.424, 0.06, -0.031], [0.442, 0.06, -0.018], [0.446, 0.06, 0], [0.442, 0.06, 0.018], [0.424, 0.06, 0.031], [0.392, 0.06, 0.026], [0.372, 0.06, 0.015]], 0.0042, blued, 60, 12); B.wire([[0.4425, 0.06, -0.017], [0.446, 0.06, 0], [0.4425, 0.06, 0.017]], 0.0062, hide, 16, 12);
    for (let i = 0; i < 5; i++) { B.wire([[HEAD - 0.017 + i * 0.001, 0.0425 + i * 0.0012, -0.022], [HEAD - 0.004 + i * 0.0035, 0.066, -0.0245], [HEAD + 0.007 + i * 0.003, 0.071, -0.012]], 0.0021, raw, 14, 7); B.wire([[HEAD - 0.017 + i * 0.001, 0.0425 + i * 0.0012, 0.022], [HEAD - 0.004 + i * 0.0035, 0.066, 0.0245], [HEAD + 0.007 + i * 0.003, 0.071, 0.012]], 0.0021, raw, 14, 7); }
    ironSights(B, blued, -0.02, 0.33);
    for (const s of TWO) { B.patch(ST, [[0.12, 0.034], [0.27, 0.041], [0.262, 0.059], [0.13, 0.056]], s, B.check('#5e3820', '#1e0e07'), 0.0009, 18, 6); B.plate([[-0.265, 0.024], ['q', -0.25, 0.04, -0.235, 0.024], ['q', -0.25, 0.008, -0.265, 0.024]], 0.003, horn, s * 0.0238, 0.0008); }
    B.plate([[-0.3535, 0.0695], ['q', -0.348, 0.01, -0.354, -0.0525], [-0.364, -0.054], ['q', -0.357, 0.01, -0.3645, 0.071]], 0.0465, horn, 0, 0.0024);
    // Two spare bolts strapped under the fore-end.
    for (const z of [-0.0058, 0.0058]) { B.turn([[0.128, 0], [0.128, 0.0034], [0.318, 0.0034], [0.32, 0.0046], [0.344, 0.0004]], ash, 0.0285, z, 10); for (const a of [0.5, 2.6, 4.7]) { const o = B.plate([[0.134, 0.003], [0.172, 0.003], [0.16, 0.009], [0.137, 0.011]], 0.001, B.L.cloth('#a8322a'), 0, 0.0002); o.position.set(0, 0.0285, z); o.rotation.x = a; } } for (const x of [0.2, 0.292]) B.bar([[x - 0.005, 0.0375, 0.013, 0.0145, 0.0212, 4], [x + 0.005, 0.0375, 0.013, 0.0145, 0.0212, 4]], hide, { sub: 2, seg: 22, cap: 0.08 });
    B.mark('POACHER', 0.05, 0.018, 0.0545, 0.0215, 1);
    const bolt = laid(B, ash, B.L.cloth('#a8322a'));
    // The bow: ash with a dark belly, wound with rawhide near the tips, horn nocks.
    const tick = bow(B, [HEAD, 0.0665, 0.012], (s) => {
      const st = []; for (let i = 0; i <= 10; i++) { const t = i / 10, z = 0.262 * t, x = HEAD + 0.014 * Math.sin(t * 2.2) - 0.054 * t * t; st.push([z, x, lerp(0.0085, 0.0045, t), lerp(0.0085, 0.0045, t), lerp(0.0135, 0.0072, Math.pow(t, 1.3)), 3]); }
      // Made lying along x, then turned to stand across the gun.
      const o = B.put(Q.bar(st, { sub: 4, seg: 18, cap: 0.4 }), ash, 0, 0.0665, 0); o.quaternion.setFromRotationMatrix(new B.THREE.Matrix4().makeBasis(new B.THREE.Vector3(0, 0, s), new B.THREE.Vector3(1, 0, 0), new B.THREE.Vector3(0, s, 0)));
      for (const t of [0.34, 0.37, 0.4, 0.86, 0.89]) { const z = 0.262 * t, x = HEAD + 0.014 * Math.sin(t * 2.2) - 0.054 * t * t, q = B.put(new B.THREE.TorusGeometry(1, 0.16, 7, 18), raw, x, 0.0665, s * z); q.scale.set(lerp(0.0088, 0.0048, t) * 1.02, lerp(0.0138, 0.0075, t) * 1.02, 0.009); }
      const e = B.turn([[0, 0.0052], [0.012, 0.0058], [0.022, 0.0022], [0.022, 0]], horn, 0, 0, 14); e.position.set(HEAD - 0.0435, 0.0665, s * 0.258); e.rotation.y = -s * Math.PI / 2;
    }, [HEAD - 0.0445, 0.0675, 0.262], hemp, 0.0019, bolt, 0.17);
    return { muzzle: 0.46, sight: 0.128, height: DECK, tick, settled: true };
  };

  // The Linesman: built on the job from what a line gang carries. The bow is a wagon's leaf spring, wire rope runs over
  // two glazed insulators, the stock is pipe; hazard yellow, so nobody trips over it.
  MAKE.crossbow1 = (B) => {
    const { Q, steel, dull, bore, brass, rubber, black } = B, hi = B.fin('grain', '#e2a91f', '#b07a10', { roughness: 0.55, metalness: 0.1, envMapIntensity: 0.5 }), spring = B.fin('grain', '#5c6166', '#33373b', { roughness: 0.42, metalness: 0.7, envMapIntensity: 0.9 }), glaze = B.L.plain(0x6e3a22, 0.16, 0.05), rope = B.L.metal ? B.L.metal('#a9b0b3', 0.35, 0.8) : steel;
    // A square beam with holes punched through it, a channel on top.
    B.plate([[0.022, 0.0375], [0.366, 0.0375], [0.374, 0.0455], [0.374, 0.064], [-0.052, 0.064], [-0.052, 0.046], [0.0, 0.0375]], 0.036, hi, 0, 0.0022, [0, 1, 2, 3, 4, 5].map((i) => [0.128 + i * 0.0385, 0.0505, 0.0078]));
    for (let i = 0; i < 6; i++) for (const s of TWO) B.ring(0.0084, 0.0012, dull, 0.128 + i * 0.0385, 0.0505, s * 0.018, 0, 0, 0, 24);
    for (const s of TWO) { B.run(0.03, 0.372, Q.sec(0.0635, 0.0745, 0.0032, 0.0008, 0.0004).map(([y, z]) => [y, z + s * 0.0074]), dull, 0.0008); for (let i = 0; i < 3; i++) { const x = 0.022 + i * 0.022; B.plate([[x, 0.0385], [x + 0.011, 0.0385], [x + 0.023, 0.063], [x + 0.012, 0.063]], 0.0016, bore, s * 0.0181, 0.0003); } }
    // Lock: a block with a hinge bolt right through and two jaws.
    B.plate([[-0.056, 0.0555], [0.064, 0.0555], [0.064, 0.0695], [0.054, 0.0745], [-0.05, 0.0745], [-0.056, 0.0695]], 0.043, black, 0, 0.002); for (const s of TWO) { for (const x of [-0.04, 0.042]) B.hexbolt(x, 0.0645, s * 0.0212, 0.0058, 0.0046, steel, 0, 0, s); B.plate([[0.036, 0.073], [0.058, 0.073], [0.0605, 0.083], [0.055, 0.0845], [0.051, 0.078], [0.036, 0.078]], 0.0046, steel, s * 0.0088, 0.001); }
    // Grip from a jack handle in ribbed rubber.
    const G = Q.body([[0.03, 0.04], ['q', 0.022, -0.02, 0.008, -0.056], ['q', 0.0005, -0.085, -0.004, -0.108], [-0.009, -0.1135], [-0.05, -0.119], ['q', -0.046, -0.07, -0.0435, -0.034], ['q', -0.0435, 0.0, -0.05, 0.04]], 0.0165, 0.016, (v, x, y) => v + 0.0016 * ss(0.32, 0.5, Math.abs((((y + 1) / 0.0098) % 1) - 0.5)) * ss(0.0, -0.02, y)); B.carve(G, 0.0042, 0.02, rubber); B.trigger(0.026, 0.038, 0.09, 0.038, 0.06, dull, hi);
    // Pipe stock with a T of a shoulder piece; the tail wound with tape.
    B.turn([[-0.345, 0], [-0.345, 0.0125], [-0.054, 0.0125]], dull, 0.052, 0, 28); B.wire([[-0.34, 0.046, 0], [-0.3, 0.02, 0], [-0.22, 0.004, 0], [-0.1, 0.012, 0], [-0.045, 0.03, 0]], 0.0066, dull, 40, 12); B.turn([[-0.3, 0.0125], [-0.299, 0.0152], [-0.176, 0.0152], [-0.175, 0.0125]], rubber, 0.052, 0, 28); for (const x of [-0.3, -0.172, -0.07]) B.turn([[x - 0.006, 0.0125], [x - 0.0055, 0.0168], [x + 0.0055, 0.0168], [x + 0.006, 0.0125]], hi, 0.052, 0, 8);
    B.carve(Q.body([[-0.342, 0.083], ['q', -0.336, 0.02, -0.342, -0.042], [-0.359, -0.044], ['q', -0.353, 0.02, -0.3595, 0.085]], 0.0205, 0.01), 0.0046, 0.0235, rubber);
    // The clamp for the spring: two U-bolts and a plate with four nuts.
    B.plate([[HEAD - 0.024, 0.045], [HEAD + 0.02, 0.045], [HEAD + 0.02, 0.088], [HEAD - 0.024, 0.088]], 0.008, dull, -0.0235, 0.0016); B.plate([[HEAD - 0.024, 0.045], [HEAD + 0.02, 0.045], [HEAD + 0.02, 0.088], [HEAD - 0.024, 0.088]], 0.008, dull, 0.0235, 0.0016); for (const s of TWO) for (const x of [HEAD - 0.017, HEAD + 0.013]) for (const y of [0.0505, 0.0825]) B.hexbolt(x, y, s * 0.027, 0.0046, 0.0044, steel, 0, 0, s);
    // A foot loop out of rebar.
    B.wire([[0.37, 0.055, -0.013], [0.392, 0.055, -0.03], [0.43, 0.055, -0.032], [0.448, 0.055, -0.024], [0.448, 0.055, 0.024], [0.43, 0.055, 0.032], [0.392, 0.055, 0.03], [0.37, 0.055, 0.013]], 0.0044, spring, 60, 10); for (const x of [0.398, 0.408, 0.418, 0.428]) for (const s of TWO) B.ring(0.0046, 0.0009, spring, x, 0.055, s * 0.0312, 0, Math.PI / 2, 0, 12);
    ironSights(B, black, -0.02, 0.33); B.put(new B.THREE.SphereGeometry(0.0021, 12, 8), B.L.plain(0xff7a1a, 0.4, 0), 0.33, 0.129, 0);
    B.mark('LIJN 3  WERK', 0.056, 0.004, 0.0645, 0.0217, 1); B.mark('LINESMAN', 0.05, 0.004, 0.0645, -0.0217, -1);
    // Spare bolts in clips along the left.
    for (let i = 0; i < 2; i++) { const y = 0.042 + i * 0.0125; B.turn([[0.128, 0], [0.128, 0.003], [0.31, 0.003], [0.312, 0.0044], [0.334, 0.0004]], dull, y, -0.0245, 10); B.turn([[0.132, 0.003], [0.133, 0.0052], [0.158, 0.0046], [0.166, 0.003]], hi, y, -0.0245, 12); } for (const x of [0.186, 0.292]) B.box(0.009, 0.029, 0.0085, black, x, 0.0485, -0.0225);
    const bolt = laid(B, dull, hi);
    const Z = 0.236, X = HEAD - 0.03;
    const tick = bow(B, [HEAD, 0.0665, 0.018], (s) => {
      // Leaves, each shorter than the one before it.
      [[0.25, 0.0], [0.185, 1], [0.125, 2], [0.072, 3]].forEach(([len, n]) => {
        const st = []; for (let i = 0; i <= 8; i++) { const t = (i / 8) * len; st.push([t, HEAD + 0.006 - n * -0.0052 - 0.54 * t * t, 0.0022, 0.0022, 0.0125, 8]); }
        const o = B.put(Q.bar(st, { sub: 3, seg: 16, cap: 0.2, deg: 40 }), n % 2 ? dull : spring, 0, 0.0665, 0); o.quaternion.setFromRotationMatrix(new B.THREE.Matrix4().makeBasis(new B.THREE.Vector3(0, 0, s), new B.THREE.Vector3(1, 0, 0), new B.THREE.Vector3(0, s, 0)));
      });
      for (const t of [0.066, 0.119]) B.box(0.026, 0.031, 0.009, black, HEAD + 0.012 - 0.54 * t * t, 0.0665, s * t);
      // The insulator the rope runs over.
      B.post([[0.044, 0.0042], [0.0445, 0.0062], [0.048, 0.0062], [0.05, 0.013], [0.057, 0.015], [0.0615, 0.0125], [0.0645, 0.0098], [0.0705, 0.0098], [0.0735, 0.0125], [0.0785, 0.0138], [0.0845, 0.0112], [0.0885, 0.007], [0.0885, 0]], glaze, X - 0.012, 0, s * Z, 26); B.post([[0.0885, 0.0046], [0.093, 0.0046], [0.0935, 0.0036], [0.0935, 0]], steel, X - 0.012, 0, s * Z, 6); B.box(0.02, 0.01, 0.012, black, X + 0.003, 0.0665, s * Z);
    }, [X - 0.0215, 0.0675, Z + 0.004], rope, 0.0016, bolt, 0.16);
    return { muzzle: 0.46, sight: 0.128, height: DECK, tick, settled: true };
  };
})(globalThis.RH = globalThis.RH || {});
