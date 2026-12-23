// The minigun, in two makes like the guns in src/guns.js and made with the same tools: the Turntable (an electric yard
// tool in signal yellow, six barrels) and the Calliope (a steam organ of a gun, five brass pipes). Both share the
// muzzle, the sight line and where the hands go.
//
// Its works follow the rules in src/sim.js: st.spin (0 to 1) is how far the barrels have wound up. They turn with it, the
// belt creeps into the feeder round by round, the muzzles glow when they have been at it for a while, and the box comes
// off with a reload. In other hands and on a pad only the barrels turn (the rotor, see solidWeapon in src/models.js).
((RH) => {
  'use strict';
  const { MAKE } = RH.guns;
  const TAU = Math.PI * 2, TWO = [-1, 1];
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const Y = 0.075;              // the line the barrels turn about
  const FAST = 23, IDLE = 0.55; // radians a second: wound up, and turning over on a pad
  const FEED = 0.055;           // how far along the gun the belt goes in

  // Parts made inside f hang on a group of their own instead of the gun, about (x, y, z).
  function group(B, x, y, z, f) {
    const o = new B.THREE.Group(), n = B.g.children.length;
    f(o);
    for (const c of B.g.children.slice(n)) { o.add(c); c.position.x -= x; c.position.y -= y; c.position.z -= z; }
    o.position.set(x, y, z);
    B.g.add(o);
    return o;
  }
  // n places on a circle of radius r about the barrels' line: f(y, z, angle, i).
  const round = (n, r, f, a0) => { for (let i = 0; i < n; i++) { const a = (a0 || 0) + (i / n) * TAU; f(Y + Math.cos(a) * r, Math.sin(a) * r, a, i); } };
  // A plate standing across the gun: its outline is drawn as seen from the front.
  const disc = (B, x, pts, t, m, b, holes) => B.put(B.Q.plate(pts, t, b, holes), m, x, Y, 0, 0, -Math.PI / 2, 0);
  const lobes = (n, r, d, k) => { const o = []; for (let i = 0; i < k; i++) { const a = (i / k) * TAU, q = r + d * Math.cos(a * n); o.push([Math.sin(a) * q, Math.cos(a) * q]); } return o; };
  const holesAt = (n, r, h, a0) => { const o = []; for (let i = 0; i < n; i++) { const a = (a0 || 0) + (i / n) * TAU; o.push([Math.sin(a) * r, Math.cos(a) * r, h]); } return o; };

  // Metal that can glow: a finish of its own for this one gun.
  const glowing = (m) => { const c = m.clone(); c.emissive.setHex(0xff3a08); c.emissiveIntensity = 0; return c; };

  // The rounds on their way from the box into the feeder, lying along the gun.
  function belt(B, path, n, shell, tip, link) {
    const { THREE } = B, curve = new THREE.CatmullRomCurve3(path.map(([y, z]) => new THREE.Vector3(FEED, y, z)), false, 'centripetal'), a = new THREE.Vector3(), b = new THREE.Vector3(), rounds = [];
    for (let i = 0; i < n; i++) rounds.push(group(B, 0, 0, 0, () => {
      B.turn([[-0.026, 0], [-0.026, 0.0047], [-0.0245, 0.0047], [-0.0238, 0.0038], [-0.0225, 0.0047], [0.006, 0.0045], [0.0095, 0.0031], [0.0125, 0.0031]], shell, 0, 0, 14);
      B.turn([[0.0115, 0.003], [0.017, 0.0026], [0.0225, 0.0012], [0.0238, 0]], tip, 0, 0, 12);
      for (const x of [-0.0155, 0.0005]) { B.turn([[x - 0.0026, 0.0048], [x - 0.0022, 0.0055], [x + 0.0022, 0.0055], [x + 0.0026, 0.0048]], link, 0, 0, 12); B.box(0.0044, 0.0024, 0.0125, link, x, -0.0042, 0.0045); }
    }));
    const put = (k, left, on) => rounds.forEach((r, i) => {
      const u = (i + k) / n;
      curve.getPointAt(u, a); curve.getTangentAt(u, b);
      r.position.copy(a); r.rotation.x = Math.atan2(-b.y, b.z);
      r.visible = on && n - 1 - i < left;
    });
    put(0, 999, true);
    return put;
  }

  // Everything that moves, the same for both. box: the group that comes off with a reload; hot: what glows; more(dt, s): the rest,
  // told s.spin, s.turn (the barrels' angle), s.heat, s.time.
  function drive(rotor, feed, box, hot, more) {
    rotor.name = 'rotor';
    const at = box.position.clone(), s = { spin: 0, turn: 0, heat: 0, time: 0 };
    let shot = -99, fed = 0, gone = 0;
    return (dt, st) => {
      const r = st.reload === undefined ? -1 : st.reload;
      s.time = st.time || 0;
      s.spin = st.spin === undefined ? 0 : st.spin;
      s.turn = (s.turn + dt * (st.spin === undefined ? IDLE : FAST * s.spin * (0.35 + 0.65 * s.spin))) % (TAU * 60);
      rotor.rotation.x = s.turn;
      if (st.shotAt !== shot) { if (st.shotAt > 0) { fed++; s.heat = Math.min(1, s.heat + 0.021); } shot = st.shotAt; }
      s.heat *= Math.exp(-dt * (s.spin > 0.9 ? 0.16 : 0.4));
      gone += (fed - gone) * (1 - Math.exp(-dt * 32));
      const off = r >= 0 ? ss(0.16, 0.36, r) * (1 - ss(0.45, 0.65, r)) : 0;
      box.position.set(at.x - 0.03 * off, at.y - 0.34 * off, at.z - 0.1 * off);
      box.rotation.x = -0.5 * off;
      feed(((gone % 1) + 1) % 1, r >= 0 && r > 0.4 ? 999 : st.loaded === undefined ? 999 : st.loaded, r < 0 || r < 0.1 || r > 0.68);
      const g = ss(0.3, 1, s.heat);
      for (const m of hot) m.emissiveIntensity = g * (1.15 + 0.12 * Math.sin(s.time * 31));
      if (more) more(dt, s);
    };
  }

  // The hands' places: a grip with its trigger under the housing, a post under the front bearing.
  const GRIP = [[0.034, -0.016], [0.0235, -0.034], ['q', 0.02, -0.052, 0.0135, -0.062], ['q', 0.0165, -0.1, 0.004, -0.132], [-0.002, -0.1375], [-0.043, -0.1435], ['q', -0.0405, -0.09, -0.0385, -0.05], [-0.047, -0.016]];
  // Sights on one line, 0.168 up: a ring over the housing, a post on the front bearing.
  const EYE = 0.168;
  function sights(B, m, bead, foot) {
    const { Q, steel } = B;
    B.plate([[-0.052, foot], [-0.016, foot], [-0.024, 0.153], [-0.044, 0.153]], 0.013, m, 0, 0.0022);
    B.put(Q.turn([[-0.0375, 0.0096], [-0.0375, 0.0138], [-0.036, 0.0152], [-0.032, 0.0152], [-0.0305, 0.0138], [-0.0305, 0.0096], [-0.0375, 0.0096]], 36), m, 0, EYE, 0);
    B.plate([[0.236, 0.132], [0.264, 0.132], [0.257, 0.151], [0.243, 0.151]], 0.01, m, 0, 0.0018);
    for (const s of TWO) B.plate([[0.2445, 0.148], [0.2555, 0.148], [0.253, 0.174], [0.247, 0.174]], 0.0026, m, s * 0.0125, 0.0007); B.box(0.009, 0.003, 0.027, m, 0.25, 0.1495, 0);
    B.post([[0.149, 0.0021], [0.1655, 0.0012], [0.166, 0]], steel, 0.25, 0, 0, 14); B.put(new B.THREE.SphereGeometry(0.0018, 14, 10), bead, 0.25, 0.1668, 0);
  }

  // The Turntable: the yard's own power tool. Signal yellow over cast steel, warning stripes, a finned motor, a row of
  // lamps that fill as it winds up, a steel ammunition box on the left.
  MAKE.mini = (B) => {
    const { Q, L, blued, steel, dull, black, bore, brass, rubber, poly } = B, yellow = L.paint('#d8a21c', '#4a453a', 0.5), copper = B.fin('polish', '#b9764a', '#7a4426', { roughness: 0.35, metalness: 0.8, envMapIntensity: 0.9 });
    const N = 6, R = 0.0335, hot = glowing(blued);
    // Six barrels about a shaft, held by three scalloped plates, each with its own crown.
    const rotor = group(B, 0, Y, 0, () => {
      round(N, R, (y, z) => {
        B.turn([[0.12, 0.0112], [0.205, 0.0112], [0.209, 0.0096], [0.5, 0.0088]], blued, y, z, 22);
        B.turn([[0.498, 0.0088], [0.545, 0.0088], [0.5475, 0.0112], [0.596, 0.0112], [0.6, 0.0096], [0.6, 0.0056], [0.57, 0.005]], hot, y, z, 24); B.turn([[0.571, 0.0052], [0.571, 0]], bore, y, z, 14);
        for (const x of [0.556, 0.568, 0.58]) B.turn([[x - 0.002, 0.0113], [x - 0.0012, 0.0121], [x + 0.0012, 0.0121], [x + 0.002, 0.0113]], hot, y, z, 22);
      });
      B.turn([[0.12, 0.0125], [0.5, 0.0125], [0.504, 0.0105], [0.528, 0.0105], [0.532, 0.0072], [0.532, 0]], dull, Y, 0, 28);
      for (const [x, t] of [[0.168, 0.012], [0.352, 0.01], [0.484, 0.014]]) {
        disc(B, x, lobes(N, 0.0465, 0.0035, 84), t, x > 0.4 ? steel : black, 0.0014, holesAt(N, 0.0335, 0.0085).concat(holesAt(N, 0.0255, 0.0038, Math.PI / N)));
        round(N, 0.0405, (y, z) => B.hexbolt(x + t / 2, y, z, 0.0036, 0.0032, steel, 1, 0, 0), Math.PI / N);
      }
      B.turn([[0.122, 0.0475], [0.126, 0.0505], [0.144, 0.0505], [0.148, 0.047], [0.148, 0.012]], black, Y, 0, 48); round(24, 0.0505, (y, z, a) => B.box(0.014, 0.0024, 0.004, steel, 0.135, y, z, 0, 0, a));
      for (const x of [0.36, 0.49]) B.hexbolt(x, Y, 0, 0.001, 0.001, steel, 1, 0, 0);
    });
    // Housing: a cast drum with two flanges, stripes round its waist.
    B.turn([[-0.148, 0.03], [-0.148, 0.0515], [-0.143, 0.0565], [-0.026, 0.0565]], yellow, Y, 0, 60); B.turn([[-0.028, 0.0565], [-0.026, 0.0622], [-0.012, 0.0622], [-0.01, 0.0565]], dull, Y, 0, 60); B.turn([[-0.012, 0.0565], [0.093, 0.0565]], yellow, Y, 0, 60); B.turn([[0.09, 0.0565], [0.093, 0.0632], [0.115, 0.0632], [0.119, 0.0595], [0.119, 0.052], [0.114, 0.05], [0.114, 0]], dull, Y, 0, 60);
    round(12, 0.0592, (y, z) => { B.hexbolt(-0.0125, y, z, 0.0026, 0.0026, steel, 1, 0, 0); B.hexbolt(0.1185, y, z, 0.0026, 0.0022, steel, 1, 0, 0); }, 0.13);
    round(20, 0.0567, (y, z, a) => B.box(0.044, 0.0013, 0.0088, poly, 0.0415, y, z, 0, 0.62, a)); for (const x of [0.018, 0.065]) B.turn([[x - 0.0045, 0.0565], [x - 0.004, 0.0581], [x + 0.004, 0.0581], [x + 0.0045, 0.0565]], black, Y, 0, 60);
    // Motor: finned, a fan grille at the back, its cable armoured.
    B.turn([[-0.274, 0.012], [-0.274, 0.036], [-0.268, 0.0415], [-0.146, 0.0415]], black, Y, 0, 48); for (let i = 0; i < 9; i++) { const x = -0.254 + i * 0.0115; B.turn([[x - 0.0024, 0.0415], [x - 0.0018, 0.0492], [x + 0.0018, 0.0492], [x + 0.0024, 0.0415]], dull, Y, 0, 48); }
    B.put(new B.THREE.CircleGeometry(0.0335, 36), bore, -0.2744, Y, 0, 0, -Math.PI / 2, 0); for (const r of [0.012, 0.022, 0.032]) B.ring(r, 0.0013, steel, -0.2755, Y, 0); round(8, 0.022, (y, z, a) => B.box(0.0022, 0.022, 0.0022, steel, -0.2752, y, z, 0, 0, a)); B.turn([[-0.279, 0], [-0.279, 0.006], [-0.276, 0.008], [-0.273, 0.008]], yellow, Y, 0, 22);
    B.wire([[-0.232, 0.045, 0.034], [-0.212, 0.008, 0.052], [-0.15, -0.006, 0.05], [-0.09, 0.0, 0.04], [-0.062, -0.004, 0.018]], 0.0052, rubber, 60, 10); for (const [x, y, z] of [[-0.231, 0.046, 0.0335], [-0.064, -0.003, 0.02]]) B.put(new B.THREE.SphereGeometry(0.0082, 16, 12), steel, x, y, z);
    // The spine under it all, with the front bearing the barrels run in.
    B.put(Q.sweep([[-0.118, Q.sec(0.004, 0.03, 0.02, 0.004, 0.005)], [-0.104, Q.sec(-0.018, 0.03, 0.02, 0.004, 0.005)], [0.112, Q.sec(-0.018, 0.03, 0.02, 0.004, 0.005)], [0.126, Q.sec(-0.018, 0.012, 0.0175, 0.004, 0.005)], [0.268, Q.sec(-0.018, 0.012, 0.0175, 0.004, 0.005)], [0.276, Q.sec(-0.012, 0.008, 0.0145, 0.004, 0.004)]], 30), dull);
    for (const s of TWO) { B.run(0.136, 0.226, Q.sec(-0.0085, 0.0045, 0.001, 0.0004), bore, 0).position.z = s * 0.0172; for (const x of [-0.092, -0.052, 0.076, 0.1]) B.hexbolt(x, 0.013, s * 0.0198, 0.0042, 0.003, steel, 0, 0, s); }
    B.turn([[0.236, 0.0535], [0.236, 0.0592], [0.2385, 0.0615], [0.2615, 0.0615], [0.264, 0.0592], [0.264, 0.0535], [0.236, 0.0535]], yellow, Y, 0, 60); round(16, 0.0617, (y, z, a) => B.box(0.017, 0.0011, 0.0078, poly, 0.25, y, z, 0, 0.7, a), 0.09);
    B.plate([[0.232, 0.006], [0.268, 0.006], [0.264, 0.022], [0.236, 0.022]], 0.036, dull, 0, 0.002);
    sights(B, black, L.plain(0xff7a1c, 0.5, 0), 0.129);
    // Hands.
    const G = Q.body(GRIP, 0.0195, 0.019); B.carve(G, 0.0048, 0.023, poly); for (const s of TWO) { B.patch(G, [[0.0085, -0.044], [-0.003, -0.125], [-0.039, -0.13], [-0.036, -0.048]], s, B.check('#3b3a37', '#191816'), 0.0009); B.screw(-0.012, -0.03, s * 0.0196, steel, 0.0034); }
    B.trigger(0.027, -0.017, 0.082, -0.016, 0.03, dull, L.plain(0xd8541c, 0.5, 0));
    const post = [[-0.138, 0], [-0.138, 0.014], [-0.1355, 0.0185], [-0.128, 0.0205]]; for (let i = 0; i < 8; i++) { const q = -0.1235 + i * 0.0118; post.push([q, 0.0208], [q + 0.0066, 0.0208], [q + 0.0082, 0.0184], [q + 0.0106, 0.0184]); } post.push([-0.028, 0.0212], [-0.02, 0.0212], [-0.018, 0.016]); B.post(post, poly, 0.24, 0, 0, 34);
    // Lamps along the shoulder, towards the one who holds it: dark, green, amber, red.
    const lampAt = -0.66, ly = (r) => Y + Math.cos(lampAt) * r, lz = (r) => Math.sin(lampAt) * r; B.box(0.106, 0.006, 0.0165, black, -0.0865, ly(0.0575), lz(0.0575), 0, 0, lampAt);
    const tone = [0x46ff6a, 0x46ff6a, 0x9cff46, 0xffd23a, 0xffa52a, 0xff5a24, 0xff2f1c].map((c) => new B.THREE.Color(c)), lamps = tone.map((c, i) => { const m = new B.THREE.MeshBasicMaterial({ color: c, toneMapped: false }); B.box(0.0098, 0.0024, 0.009, m, -0.1285 + i * 0.014, ly(0.0611), lz(0.0611), 0, 0, lampAt); return m; });
    // Feeder and chute, the box hung on a hook beside it.
    B.box(0.076, 0.03, 0.03, black, FEED, 0.112, -0.05, 0, 0, -0.75); B.box(0.066, 0.012, 0.004, steel, FEED, 0.1265, -0.064, 0, 0, -0.75);
    const path = [[0.052, -0.128], [0.092, -0.133], [0.121, -0.118], [0.13, -0.093], [0.118, -0.066]];
    for (const x of [-0.031, 0.029]) for (const o of [0.0085, -0.0085]) B.wire(path.map(([y, z], i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(4, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [FEED + x, y + ((b[1] - a[1]) / l) * o, z - ((b[0] - a[0]) / l) * o]; }), 0.0016, steel, 34, 7);
    const feed = belt(B, path, 9, brass, copper, black);
    B.box(0.05, 0.012, 0.05, dull, FEED, 0.024, -0.072); for (const x of [0.04, 0.07]) B.hexbolt(x, 0.03, -0.072, 0.0036, 0.003, steel, 0, 1, 0);
    const box = group(B, FEED, 0, -0.128, () => {
      B.run(0.0, 0.11, Q.sec(-0.056, 0.048, 0.034, 0.006, 0.006), yellow, 0.003).position.z = -0.128; B.run(-0.002, 0.112, Q.sec(0.036, 0.0465, 0.0355, 0.004, 0.002), black, 0.0016).position.z = -0.128;
      for (const y of [-0.04, 0.016]) B.run(-0.0012, 0.1112, Q.sec(y, y + 0.007, 0.0352, 0.002), yellow, 0.001).position.z = -0.128;
      B.box(0.026, 0.024, 0.004, steel, FEED, 0.034, -0.1645); B.wire([[FEED - 0.01, 0.026, -0.167], [FEED - 0.01, 0.012, -0.1705], [FEED + 0.01, 0.012, -0.1705], [FEED + 0.01, 0.026, -0.167]], 0.0016, steel, 24, 7);
      B.mark('TURNTABLE', 0.082, FEED, -0.012, -0.1622, -1, '#1d1b18', 0.9); B.box(0.052, 0.006, 0.02, bore, FEED, 0.0475, -0.128);
      for (let i = 0; i < 4; i++) B.box(0.009, 0.016, 0.0009, poly, 0.018 + i * 0.024, -0.0475 + 0.0205, -0.1621, -0.6);
    });
    B.mark('TURNTABLE  No 6', 0.085, -0.09, Y, 0.0568, 1, '#1d1b18', 0.9); B.mark('KEEP HANDS CLEAR', 0.07, 0.196, -0.002, 0.0181, 1, '#e8dfc4', 0.8); B.mark('KEEP HANDS CLEAR', 0.07, 0.196, -0.002, -0.0181, -1, '#e8dfc4', 0.8); B.swivel(-0.1, 0.004, steel);
    const tick = drive(rotor, feed, box, [hot], (dt, s) => {
      lamps.forEach((m, i) => { const on = s.spin >= (i + 0.6) / 7, hurry = s.heat > 0.75 && i > 4 ? 0.55 + 0.45 * Math.sin(s.time * 22) : 1; m.color.copy(tone[i]).multiplyScalar(on ? hurry : 0.13); });
    });
    return { muzzle: 0.6, sight: EYE, height: Y + R, tick, rotor: true };
  };

  // The Calliope: a fairground steam organ that took a wrong turn. Five brass pipes with trumpet mouths on spoked wheels,
  // an oxblood boiler, a flywheel, a gauge, and a governor whose balls fly out as it gathers speed.
  MAKE.mini1 = (B) => {
    const { THREE, Q, L, steel, dull, black, bore, brass } = B, ox = L.paint('#7a1f1c', '#3a2a20', 0.36), cream = L.paint('#e4d7b0', '#6a5a40', 0.5), copper = B.fin('polish', '#c47a4c', '#7c4424', { roughness: 0.3, metalness: 0.85, envMapIntensity: 0.95 }), wood = B.wood('#6d3a22', '#2c130a', 0.36), staves = B.wood('#8a5a34', '#4a2a16', 0.42);
    const N = 5, R = 0.034, hot = glowing(brass);
    const spokes = (x, r0, r1, n, m, w, a0) => round(n, (r0 + r1) / 2, (y, z, a) => B.box(w, r1 - r0, 0.0052, m, x, y, z, 0, 0, a), a0);
    const rotor = group(B, 0, Y, 0, () => {
      round(N, R, (y, z) => {
        B.turn([[0.12, 0.0118], [0.198, 0.0118], [0.202, 0.0098], [0.505, 0.0092]], brass, y, z, 24);
        // Rings along the pipe, the lip of an organ pipe cut in its side, and a trumpet mouth.
        for (const x of [0.225, 0.3, 0.415]) { B.turn([[x - 0.005, 0.0096], [x - 0.0035, 0.0118], [x + 0.0035, 0.0118], [x + 0.005, 0.0096]], copper, y, z, 24); }
        B.turn([[0.503, 0.0092], [0.548, 0.0094], [0.57, 0.0112], [0.587, 0.0142], [0.596, 0.0172], [0.6, 0.0178], [0.6005, 0.0166], [0.592, 0.0132], [0.57, 0.0078], [0.55, 0.006]], hot, y, z, 30); B.turn([[0.556, 0.0066], [0.556, 0]], bore, y, z, 16);
      });
      round(N, R + 0.0088, (y, z, a) => { B.box(0.02, 0.0024, 0.0072, bore, 0.262, y, z, 0, 0, a); B.box(0.008, 0.003, 0.009, copper, 0.2475, y, z, 0.35, 0, a); });
      B.turn([[0.12, 0.0132], [0.49, 0.0112], [0.494, 0.0148], [0.504, 0.0148], [0.51, 0.0118], [0.524, 0.0108], [0.538, 0.0062], [0.545, 0]], copper, Y, 0, 30);
      // Wheels: a rim, spokes between the pipes.
      for (const x of [0.17, 0.352, 0.482]) { B.turn([[x - 0.0065, 0.0462], [x - 0.0065, 0.0492], [x - 0.0045, 0.0512], [x + 0.0045, 0.0512], [x + 0.0065, 0.0492], [x + 0.0065, 0.0462], [x - 0.0065, 0.0462]], x > 0.4 ? brass : ox, Y, 0, 60); spokes(x, 0.011, 0.047, N, x > 0.4 ? brass : ox, 0.008, Math.PI / N); round(N, R, (y, z) => B.turn([[x - 0.0075, 0.0098], [x - 0.006, 0.0128], [x + 0.006, 0.0128], [x + 0.0075, 0.0098]], x > 0.4 ? brass : copper, y, z, 24)); }
      B.turn([[0.122, 0.046], [0.126, 0.0495], [0.143, 0.0495], [0.147, 0.046], [0.147, 0.012]], brass, Y, 0, 50); round(30, 0.0495, (y, z, a) => B.box(0.012, 0.0022, 0.0042, brass, 0.1345, y, z, 0, 0, a));
    });
    // The boiler: lacquer between brass bands with a row of rivets on each.
    B.turn([[-0.152, 0.02], [-0.158, 0.03], [-0.156, 0.046], [-0.146, 0.0555], [-0.136, 0.0575], [0.094, 0.0575]], ox, Y, 0, 64);
    for (const [x, w] of [[-0.132, 0.007], [-0.064, 0.0055], [0.012, 0.0055]]) { B.turn([[x - w, 0.0575], [x - w + 0.001, 0.0602], [x + w - 0.001, 0.0602], [x + w, 0.0575]], brass, Y, 0, 64); round(18, 0.0602, (y, z) => B.put(new THREE.SphereGeometry(0.0019, 8, 6), brass, x, y, z), 0.17); }
    B.turn([[0.09, 0.0575], [0.093, 0.0638], [0.114, 0.0638], [0.119, 0.0605], [0.119, 0.051], [0.114, 0.049], [0.114, 0]], brass, Y, 0, 64); round(12, 0.0563, (y, z) => B.hexbolt(0.118, y, z, 0.0028, 0.0026, steel, 1, 0, 0), 0.1);
    for (const s of TWO) { for (const y of [Y - 0.017, Y + 0.017]) B.box(0.056, 0.0014, 0.001, cream, -0.026, y, s * (Math.sqrt(0.0575 * 0.0575 - 0.017 * 0.017) + 0.0004), 0, 0, s * (y > Y ? -0.3 : 0.3)); }
    // Flywheel behind, on its shaft, going round with the barrels.
    B.turn([[-0.222, 0.0062], [-0.15, 0.0062]], steel, Y, 0, 18); B.turn([[-0.178, 0.0065], [-0.176, 0.014], [-0.162, 0.018], [-0.152, 0.024]], brass, Y, 0, 30);
    const wheel = group(B, -0.206, Y, 0, () => { const x = -0.206; B.turn([[x - 0.0085, 0.0405], [x - 0.0085, 0.0465], [x - 0.006, 0.0485], [x + 0.006, 0.0485], [x + 0.0085, 0.0465], [x + 0.0085, 0.0405], [x - 0.0085, 0.0405]], ox, Y, 0, 60); B.ring(0.0445, 0.0012, brass, x - 0.0086, Y, 0, 0, Math.PI / 2, 0, 50); spokes(x, 0.008, 0.042, 6, brass, 0.0065); B.turn([[x - 0.013, 0], [x - 0.013, 0.005], [x - 0.0105, 0.0095], [x + 0.0105, 0.0095], [x + 0.012, 0.0065]], brass, Y, 0, 26); });
    // Spine and front bearing: walnut below, a brass collar the pipes run through.
    const spine = Q.body([[-0.112, 0.03], [-0.116, 0.004], ['q', -0.108, -0.018, -0.07, -0.018], [0.258, -0.018], ['q', 0.278, -0.017, 0.279, 0.0], [0.274, 0.013], [0.136, 0.013], ['q', 0.12, 0.013, 0.116, 0.03]], 0.0195, 0.009); B.carve(spine, 0.0052, 0.023, wood);
    for (const s of TWO) { for (const x of [-0.09, 0.09]) { B.knob([[0.0175, 0.0088], [0.0205, 0.0088], [0.0213, 0.0074], [0.0213, 0]], brass, x, 0.006, s, 26); B.screw(x, 0.006, s * 0.0214, steel, 0.0036); } B.box(0.086, 0.0022, 0.0012, brass, 0.184, -0.0025, s * 0.0196); }
    B.turn([[0.235, 0.0535], [0.235, 0.0598], [0.238, 0.0622], [0.2425, 0.0605], [0.2575, 0.0605], [0.262, 0.0622], [0.265, 0.0598], [0.265, 0.0535], [0.235, 0.0535]], brass, Y, 0, 64); B.plate([[0.234, 0.008], [0.266, 0.008], [0.263, 0.022], [0.237, 0.022]], 0.032, brass, 0, 0.002);
    sights(B, brass, L.plain(0xf4ead0, 0.5, 0), 0.13);
    // Hands: carved walnut, a turned fore-grip with a brass foot.
    const G = Q.body(GRIP, (x, y) => 0.0195 + 0.002 * ss(-0.06, -0.13, y), 0.021); B.carve(G, 0.0048, 0.024, wood); for (const s of TWO) { B.patch(G, [[0.0085, -0.044], [-0.003, -0.125], [-0.039, -0.13], [-0.036, -0.048]], s, B.check('#5c301c', '#1e0c06'), 0.0009); B.screw(-0.012, -0.03, s * 0.0198, brass, 0.0034); }
    B.trigger(0.027, -0.017, 0.082, -0.016, 0.03, brass, steel);
    B.post([[-0.1405, 0], [-0.1405, 0.013], [-0.138, 0.0185], [-0.131, 0.0205], [-0.127, 0.0195]], brass, 0.24, 0, 0, 34); B.post([[-0.128, 0.0185], [-0.116, 0.0218], [-0.098, 0.0205], [-0.07, 0.0172], [-0.046, 0.0188], [-0.032, 0.0212], [-0.026, 0.0202]], wood, 0.24, 0, 0, 34); B.post([[-0.027, 0.0195], [-0.025, 0.0222], [-0.019, 0.0222], [-0.0165, 0.018]], brass, 0.24, 0, 0, 34);
    // Governor: a spindle on the shoulder, two balls on hinged arms.
    const gx = -0.1, gz = -0.045, base = 0.113, top = 0.166; B.post([[base - 0.006, 0.0105], [base + 0.002, 0.0105], [base + 0.005, 0.006], [base + 0.009, 0.0045]], brass, gx, 0, gz, 22);
    const gov = group(B, gx, top, gz, () => { B.post([[base, 0.0021], [top, 0.0021], [top + 0.002, 0.0044], [top + 0.006, 0.0044], [top + 0.0095, 0]], steel, gx, 0, gz, 14); B.box(0.013, 0.0034, 0.0046, brass, gx, top, gz); });
    const arms = TWO.map((s) => { const a = group(B, gx + s * 0.0055, top, gz, () => { B.box(0.0024, 0.023, 0.003, steel, gx + s * 0.0055, top - 0.0115, gz); B.put(new THREE.SphereGeometry(0.0072, 20, 14), brass, gx + s * 0.0055, top - 0.0245, gz); }); gov.add(a); a.position.set(s * 0.0055, 0, 0); return a; });
    const collar = group(B, gx, base + 0.018, gz, () => B.post([[base + 0.0145, 0.0022], [base + 0.0145, 0.0062], [base + 0.0215, 0.0062], [base + 0.0215, 0.0022]], copper, gx, 0, gz, 18));
    // A gauge that looks back at you, its pipe running down to the boiler.
    const px = -0.158, py = 0.139, pz = -0.012; B.wire([[-0.128, 0.126, -0.012], [-0.142, 0.129, -0.012], [px + 0.007, py - 0.004, pz]], 0.0032, copper, 20, 9); B.put(Q.turn([[-0.0055, 0.0165], [-0.0065, 0.0185], [-0.0045, 0.0198], [0.004, 0.0198], [0.0065, 0.016], [0.0065, 0]], 34), brass, px, py, pz); B.put(new THREE.CircleGeometry(0.0172, 34), cream, px - 0.0046, py, pz, 0, -Math.PI / 2, 0);
    for (let i = 0; i < 9; i++) { const a = lerp(-2.2, 2.2, i / 8); B.box(0.0006, 0.0032, 0.0011, i > 6 ? B.red : bore, px - 0.0051, py + Math.cos(a) * 0.0134, pz + Math.sin(a) * 0.0134, 0, 0, a); }
    const needle = group(B, px - 0.0056, py, pz, () => { B.box(0.0007, 0.0135, 0.0014, B.red, px - 0.0056, py + 0.0045, pz); B.put(new THREE.SphereGeometry(0.0021, 12, 8), brass, px - 0.0056, py, pz); });
    // Two copper pipes along the right flank, a whistle at their end.
    for (const [r, a] of [[0.0635, 1.0], [0.0635, 1.26]]) B.wire([[-0.12, Y + Math.cos(a) * 0.05, Math.sin(a) * 0.05], [-0.112, Y + Math.cos(a) * r, Math.sin(a) * r], [-0.06, Y + Math.cos(a) * (r + 0.001), Math.sin(a) * (r + 0.001)], [0.066, Y + Math.cos(a) * r, Math.sin(a) * r], [0.076, Y + Math.cos(a) * 0.05, Math.sin(a) * 0.05]], 0.0036, copper, 44, 9);
    // Feeder, chute and cask.
    B.box(0.076, 0.03, 0.03, brass, FEED, 0.112, -0.05, 0, 0, -0.75); B.box(0.062, 0.018, 0.004, ox, FEED, 0.1255, -0.0625, 0, 0, -0.75);
    const path = [[0.044, -0.128], [0.09, -0.134], [0.121, -0.118], [0.13, -0.093], [0.118, -0.066]];
    for (const x of [-0.031, 0.029]) for (const o of [0.0085, -0.0085]) B.wire(path.map(([y, z], i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(4, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [FEED + x, y + ((b[1] - a[1]) / l) * o, z - ((b[0] - a[0]) / l) * o]; }), 0.0017, copper, 34, 7);
    const feed = belt(B, path, 9, copper, steel, brass);
    B.box(0.044, 0.012, 0.046, brass, FEED, 0.026, -0.076);
    const cy = -0.004, cz = -0.128, box = group(B, FEED, 0, cz, () => {
      const T = (pts, m) => B.turn(pts, m, cy, cz, 48);
      T([[-0.004, 0], [-0.004, 0.0425], [-0.001, 0.046], [0.055, 0.0505], [0.111, 0.046], [0.114, 0.0425], [0.114, 0]], staves);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; for (const [x0, x1, r0, r1] of [[0.0, 0.055, 0.0462, 0.0508], [0.055, 0.11, 0.0508, 0.0462]]) B.box(x1 - x0, 0.0008, 0.0011, bore, (x0 + x1) / 2, cy + Math.cos(a) * ((r0 + r1) / 2), cz + Math.sin(a) * ((r0 + r1) / 2), Math.atan2(r1 - r0, x1 - x0), 0, a); }
      for (const [x, r] of [[0.006, 0.0472], [0.03, 0.0498], [0.08, 0.0498], [0.104, 0.0472]]) T([[x - 0.0045, r - 0.001], [x - 0.004, r + 0.0015], [x + 0.004, r + 0.0015], [x + 0.0045, r - 0.001]], brass);
      T([[-0.0055, 0], [-0.0055, 0.03], [-0.003, 0.033]], brass); B.box(0.056, 0.012, 0.024, brass, FEED, cy + 0.0485, cz); B.box(0.05, 0.004, 0.016, bore, FEED, cy + 0.0535, cz);
      B.box(0.036, 0.02, 0.0016, brass, FEED, cy, cz - 0.0506); B.mark('CALLIOPE No 5', 0.034, FEED, cy, cz - 0.0516, -1, '#3a1410', 0.95);
    });
    for (const s of TWO) B.mark('CALLIOPE', 0.066, -0.026, Y, s * 0.0577, s, '#e8c878', 0.95); B.swivel(-0.095, -0.012, brass);
    let fly = 0, beat = 0;
    const tick = drive(rotor, feed, box, [hot], (dt, s) => {
      wheel.rotation.x = s.turn;
      // The balls lag a little behind the speed, and swing out with it.
      fly += (s.spin - fly) * (1 - Math.exp(-dt * 7)); beat += dt * 26 * fly;
      gov.rotation.y = beat; arms.forEach((a, i) => { a.rotation.z = TWO[i] * (0.16 + 1.12 * fly); }); collar.position.y = base + 0.018 + 0.013 * fly;
      needle.rotation.x = lerp(-2.2, 2.2, clamp(0.72 * fly + 0.28 * s.heat, 0, 1)) + 0.05 * fly * Math.sin(s.time * 47);
    });
    return { muzzle: 0.6, sight: EYE, height: Y + R, tick, rotor: true };
  };

  // The barrels of a copy in somebody else's hands or on a pad (src/models.js).
  RH.guns.turning = (rotor) => { let a = 0; return (dt, st) => { const k = st.spin; a = (a + dt * (k === undefined ? IDLE : FAST * k * (0.35 + 0.65 * k))) % (TAU * 60); rotor.rotation.x = a; }; };
})(globalThis.RH = globalThis.RH || {});
