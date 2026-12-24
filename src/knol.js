// The Knol-powerblast: a red engine-driven cannon built from the KP mark.
// The camera held on the open hand is its sight.
(function (RH) {
  'use strict';

  const RED = 0xf0101a, DEEP = 0x8c050c;

  let logoCanvas = null;
  function logo() {
    if (logoCanvas) return logoCanvas;
    logoCanvas = RH.art.canvas(256, 336);
    if (RH.LOGO) logoCanvas.getContext('2d').drawImage(RH.LOGO, 0, 0, 256, 336);
    return logoCanvas;
  }

  // The mark in red on a white medallion, so it reads at a glance.
  let badgeCanvas = null;
  function badge() {
    if (badgeCanvas) return badgeCanvas;
    const mark = RH.art.canvas(256, 336), m = mark.getContext('2d');
    m.drawImage(logo(), 0, 0);
    m.globalCompositeOperation = 'source-in';
    m.fillStyle = '#e8000c';
    m.fillRect(0, 0, 256, 336);
    badgeCanvas = RH.art.canvas(256, 256);
    const g = badgeCanvas.getContext('2d');
    RH.art.disc(g, 128, 128, 126, '#ffffff');
    RH.art.ring(g, 128, 128, 119, '#e8000c', 12);
    // Drawn twice with a small offset to thicken the fine strokes.
    for (const dx of [-1.5, 1.5]) g.drawImage(mark, 46 + dx, 20, 165, 216);
    return badgeCanvas;
  }

  // Weapons point along +x with the grip at the origin.
  function knol(kit) {
    const { THREE, glow } = kit;
    const L = RH.models.look(kit);
    const T = 0.16; // texture tile in metres
    const g = new THREE.Group();
    // Gloss enamel over steel, chipped to grey primer where hands and knocks reach.
    const red = L.paint('#e8141c', '#6e6a64', 0.34, 0x2c0204), deep = L.paint('#8c050c', '#3c3834', 0.4, 0x120102), white = L.paint('#f4eee4', '#57524c', 0.36, 0x1c1a18);
    const chrome = L.metal('#c4c8cc', 0.16, 0.92);
    const iron = L.metal('#2a2a2e', 0.55, 0.6), rubber = L.grip('#19181a', 0.88), brass = L.metal('#a9853f', 0.34, 0.85);
    const ceramic = L.plain(0xe8e2d4, 0.3, 0), hot = glow(0xff3a2a);
    const add = (geo, m, x, y, z, rx, ry, rz, parent) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx || 0, ry || 0, rz || 0);
      (parent || g).add(mesh);
      return mesh;
    };
    const box = (w, h, d, m, x, y, z, rz, parent) => add(RH.models.roundBox(kit, w, h, d, T), m, x, y, z, 0, 0, rz, parent);
    const tube = (r, len, m, x, y, z, r2, parent) => add(RH.models.ringCyl(kit, r2 === undefined ? r : r2, r, len, 36, T), m, x, y, z, 0, 0, -Math.PI / 2, parent);
    // Hex bolt head facing 'y', '+z' or '-z'; each one turned a little differently.
    const rnd = RH.rng(4242);
    const bolt = (x, y, z, dir, size, parent) => {
      const r = size || 0.0065;
      const b = add(new THREE.CylinderGeometry(r, r, r * 0.9, 6), chrome, x, y, z, 0, rnd(), 0, parent);
      if (dir !== 'y') b.rotation.x = dir === '-z' ? -Math.PI / 2 : Math.PI / 2;
      return b;
    };
    const hoop = (r, t, m, x, y) => add(new THREE.TorusGeometry(r, t, 12, 44), m, x, y, 0, 0, Math.PI / 2);
    // A flat side-on shape given some thickness.
    const slab = (draw, depth, m, z) => {
      const s = new THREE.Shape();
      draw(s);
      const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.008, bevelSegments: 2, curveSegments: 14 });
      geo.translate(0, 0, -depth / 2 + (z || 0));
      RH.models.scaleUV(geo, 1 / T);
      // The rounded edges wear first, so they get the rubbed finish.
      return add(geo, [m, L.worn(m)], 0, 0, 0);
    };

    // Body: one sweeping brush stroke from the tail to the muzzle.
    slab((s) => {
      s.moveTo(-0.24, 0.02);
      s.quadraticCurveTo(-0.21, 0.14, -0.07, 0.125);
      s.quadraticCurveTo(0.1, 0.11, 0.2, 0.135);
      s.quadraticCurveTo(0.34, 0.15, 0.4, 0.105);
      s.lineTo(0.4, 0.005);
      s.quadraticCurveTo(0.3, -0.035, 0.17, -0.025);
      s.quadraticCurveTo(0.05, -0.012, -0.05, -0.02);
      s.quadraticCurveTo(-0.17, -0.04, -0.3, -0.11);
      s.quadraticCurveTo(-0.23, -0.03, -0.24, 0.02);
    }, 0.096, red);
    // White flash and dark underside, like the gaps in the lettering.
    slab((s) => {
      s.moveTo(-0.2, 0.035);
      s.quadraticCurveTo(0.02, 0.095, 0.36, 0.085);
      s.quadraticCurveTo(0.06, 0.066, -0.2, 0.035);
    }, 0.118, white);
    slab((s) => {
      s.moveTo(-0.02, -0.018);
      s.quadraticCurveTo(0.14, -0.085, 0.36, -0.03);
      s.quadraticCurveTo(0.17, -0.03, -0.02, -0.018);
    }, 0.07, deep);

    // The hand: a swooping arm that opens into a palm under the camera.
    slab((s) => {
      s.moveTo(-0.2, 0.11);
      s.quadraticCurveTo(-0.08, 0.13, -0.01, 0.168);
      s.quadraticCurveTo(0.05, 0.19, 0.12, 0.178);
      s.quadraticCurveTo(0.17, 0.176, 0.21, 0.205);
      s.quadraticCurveTo(0.2, 0.152, 0.11, 0.148);
      s.quadraticCurveTo(0.03, 0.142, -0.05, 0.11);
      s.lineTo(-0.2, 0.11);
    }, 0.05, red);

    // The camera, held just above the palm.
    const cam = new THREE.Group();
    cam.position.set(0.055, 0.222, 0);
    g.add(cam);
    box(0.07, 0.072, 0.118, red, 0, 0, 0, 0, cam);
    box(0.074, 0.018, 0.122, white, 0, 0.012, 0, 0, cam);
    box(0.04, 0.02, 0.04, red, 0, 0.044, -0.022, 0, cam);
    box(0.02, 0.012, 0.022, white, 0, 0.042, 0.036, 0, cam);
    tube(0.03, 0.03, white, 0.048, -0.004, 0, undefined, cam);
    tube(0.022, 0.036, iron, 0.052, -0.004, 0, undefined, cam);
    const lens = new THREE.MeshBasicMaterial({ color: 0xff3020 });
    add(new THREE.CircleGeometry(0.014, 32), lens, 0.0715, -0.004, 0, 0, Math.PI / 2, 0, cam);
    // Viewfinder screen facing the shooter.
    add(new THREE.PlaneGeometry(0.064, 0.04), glow(0x200608), -0.0362, -0.008, 0.012, 0, -Math.PI / 2, 0, cam);
    add(new THREE.RingGeometry(0.01, 0.013, 40), hot, -0.0368, -0.008, 0.012, 0, -Math.PI / 2, 0, cam);
    // Knurled focus ring, shutter button, strap lugs and the screws holding the shell.
    add(RH.models.ringCyl(kit, 0.026, 0.026, 0.01, 40, T), rubber, 0.06, -0.004, 0, 0, 0, -Math.PI / 2, cam);
    add(new THREE.CylinderGeometry(0.007, 0.007, 0.008, 20), chrome, 0.015, 0.04, 0.036, 0, 0, 0, cam);
    for (const s of [-1, 1]) {
      add(new THREE.TorusGeometry(0.006, 0.0018, 8, 16), chrome, -0.01, 0.026, s * 0.061, 0, 0, 0, cam);
      for (const x of [-0.026, 0.026]) bolt(x, -0.026, s * 0.0595, s > 0 ? '+z' : '-z', 0.0035, cam);
    }

    // Barrel and flared muzzle.
    tube(0.052, 0.15, chrome, 0.44, 0.055, 0);
    for (let i = 0; i < 3; i++) hoop(0.064, 0.011, i === 1 ? white : red, 0.405 + i * 0.045, 0.055);
    add(RH.models.ringCyl(kit, 0.108, 0.062, 0.11, 48, T, true), L.both(red), 0.555, 0.055, 0, 0, 0, -Math.PI / 2);
    hoop(0.108, 0.012, white, 0.61, 0.055);
    hoop(0.07, 0.006, hot, 0.575, 0.055);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      add(new THREE.ConeGeometry(0.016, 0.09, 16), chrome, 0.625, 0.055 + Math.sin(a) * 0.104, Math.cos(a) * 0.104, 0, 0, -Math.PI / 2);
    }
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xff5a30 });
    const core = add(new THREE.SphereGeometry(0.05, 24, 18), coreMat, 0.55, 0.055, 0);

    // Engine: finned block, pistons, flywheels and twin exhausts.
    box(0.17, 0.07, 0.09, iron, 0.27, -0.035, 0);
    for (let i = 0; i < 7; i++) box(0.011, 0.085, 0.126, chrome, 0.2 + i * 0.023, -0.035, 0);
    const pistons = [], wheels = [];
    for (const s of [-1, 1]) {
      tube(0.022, 0.15, iron, 0.27, 0.02, s * 0.072);
      const rod = new THREE.Group();
      g.add(rod);
      tube(0.011, 0.12, chrome, 0.38, 0.02, s * 0.072, undefined, rod);
      tube(0.02, 0.022, red, 0.44, 0.02, s * 0.072, undefined, rod);
      pistons.push({ rod, side: s });

      const wheel = new THREE.Group();
      wheel.position.set(-0.11, 0.045, s * 0.066);
      g.add(wheel);
      add(new THREE.TorusGeometry(0.05, 0.009, 12, 40), chrome, 0, 0, 0, 0, 0, 0, wheel);
      for (let i = 0; i < 3; i++) box(0.098, 0.012, 0.008, white, 0, 0, 0, (i * Math.PI) / 3, wheel);
      add(new THREE.CylinderGeometry(0.017, 0.017, 0.022, 24), red, 0, 0, 0, Math.PI / 2, 0, 0, wheel);
      wheels.push(wheel);

      const pipe = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.18, -0.055, s * 0.05),
        new THREE.Vector3(0.02, -0.05, s * 0.085),
        new THREE.Vector3(-0.14, -0.015, s * 0.078),
        new THREE.Vector3(-0.27, 0.075, s * 0.062),
      ]);
      add(new THREE.TubeGeometry(pipe, 40, 0.016, 16), chrome, 0, 0, 0);
      add(new THREE.TorusGeometry(0.019, 0.006, 10, 24), iron, -0.27, 0.075, s * 0.062, 0, Math.PI / 2, -0.6);
      // Its mouth is black inside, not a way through the wall of the pipe.
      const end = pipe.getPoint(0.97), soot = add(new THREE.CircleGeometry(0.0162, 20), L.plain(0x070707, 1, 0), end.x, end.y, end.z);
      soot.lookAt(end.clone().add(pipe.getTangent(0.97)));
    }

    // Bolts where the stroke is fixed to the frame, both sides.
    for (const s of [-1, 1]) {
      for (const [x, y] of [[-0.19, 0.06], [-0.1, 0.095], [0.2, 0.1], [0.36, 0.065], [0.33, 0.0], [-0.22, -0.055]]) bolt(x, y, s * 0.0575, s > 0 ? '+z' : '-z');
      // Spark plug and its lead on each cylinder.
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.024, 16), ceramic, 0.22, 0.05, s * 0.072);
      add(new THREE.CylinderGeometry(0.005, 0.005, 0.012, 6), chrome, 0.22, 0.067, s * 0.072);
      const lead = new THREE.CatmullRomCurve3([new THREE.Vector3(0.22, 0.072, s * 0.072), new THREE.Vector3(0.18, 0.1, s * 0.09), new THREE.Vector3(0.1, 0.09, s * 0.068)]);
      add(new THREE.TubeGeometry(lead, 20, 0.0032, 8), deep, 0, 0, 0);
    }
    for (let i = 0; i < 3; i++) bolt(0.2 + i * 0.07, -0.072, 0, 'y', 0.006).rotation.x = Math.PI;

    // Recharge gauge along the top, facing the shooter.
    const gauge = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0x3a0a0c });
      box(0.026, 0.012, 0.03, m, -0.19 + i * 0.034, 0.132 - Math.abs(i - 2) * 0.002, -0.036);
      gauge.push(m);
    }

    // Grips.
    box(0.066, 0.15, 0.052, rubber, -0.015, -0.085, 0, -0.24);
    box(0.072, 0.02, 0.058, red, -0.035, -0.16, 0, -0.24);
    for (let i = 0; i < 3; i++) box(0.012, 0.01, 0.054, rubber, 0.014 - i * 0.01, -0.05 - i * 0.034, 0, -0.24);
    box(0.05, 0.1, 0.05, rubber, 0.25, -0.115, 0);
    for (let i = 0; i < 4; i++) box(0.054, 0.006, 0.054, rubber, 0.25, -0.08 - i * 0.022, 0);
    box(0.062, 0.018, 0.058, red, 0.25, -0.168, 0);
    add(new THREE.TorusGeometry(0.038, 0.006, 12, 32, Math.PI), iron, 0.04, -0.028, 0, 0, 0, Math.PI);

    // The mark: a medallion standing proud of each side, and one facing the shooter.
    const face = new THREE.MeshBasicMaterial({ map: kit.texture(badge()), transparent: true, alphaTest: 0.5 });
    const medal = (r, x, y, z, turn) => {
      const holder = new THREE.Group();
      holder.position.set(x, y, z);
      holder.rotation.y = turn;
      g.add(holder);
      add(new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.016, 32), chrome, 0, 0, -0.009, Math.PI / 2, 0, 0, holder);
      add(new THREE.TorusGeometry(r * 1.2, 0.004, 10, 48), L.worn(chrome), 0, 0, -0.001, 0, 0, 0, holder);
      add(new THREE.CircleGeometry(r, 40), face, 0, 0, 0.001, 0, 0, 0, holder);
      const n = r > 0.08 ? 8 : 5;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.2; bolt(Math.cos(a) * r * 1.11, Math.sin(a) * r * 1.11, 0.0, '+z', r > 0.08 ? 0.0055 : 0.004, holder); }
    };
    medal(0.105, 0.07, 0.055, 0.114, 0);
    medal(0.105, 0.07, 0.055, -0.114, Math.PI);
    medal(0.062, -0.205, 0.108, -0.088, -Math.PI / 2 - 0.3);

    let phase = 0, spin = 0;
    g.userData.muzzle = 0.62;
    g.userData.height = 0.055;
    g.userData.sight = 0.285;
    // ready: 0 just fired, 1 charged. windup: the trigger delay, 0 to 1.
    g.userData.animate = (dt, ready, windup) => {
      const running = ready < 1;
      const revs = windup > 0 ? 12 + windup * 45 : running ? 5 + ready * ready * 26 : 1.4;
      spin += dt * revs;
      phase += dt * revs * 1.7;
      for (const w of wheels) w.rotation.z = -spin;
      for (const p of pistons) p.rod.position.x = running || windup > 0 ? (Math.sin(phase + (p.side > 0 ? Math.PI : 0)) - 1) * 0.022 : 0;
      const pulse = running ? ready * 0.75 : 1 + Math.sin(phase * 2) * 0.12;
      core.scale.setScalar(Math.max(0.05, pulse) * (1 + windup * 0.9));
      coreMat.color.setHex(windup > 0.6 ? 0xffe0c0 : running ? 0xb02010 : 0xff5a30);
      lens.color.setHex(running ? 0x501008 : 0xff3020);
      gauge.forEach((m, i) => m.color.setHex(ready * 5 >= i + 1 ? (running ? 0xff7040 : 0xfff0e8) : 0x3a0a0c));
    };
    g.userData.animate(0, 1, 0);
    RH.models.finish(kit, g);
    return g;
  }

  Object.assign(RH, { knol: { build: knol, logo, badge } });
})(globalThis.RH = globalThis.RH || {});
