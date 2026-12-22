// Fighters, weapons and the things lying around to be picked up.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;

  const TEAM = [
    { main: '#ff6a3d', coat: '#b8432a', dark: '#6e2617' },
    { main: '#3fd6c8', coat: '#23807c', dark: '#12494a' },
    { main: '#b98bff', coat: '#6f4aa8', dark: '#3a2460' },
    { main: '#f2d23a', coat: '#a88a1a', dark: '#5c4a0c' },
  ];

  const LABEL = { knol: 'KNOL-POWERBLAST', smg: 'SMG', ar: 'AR', shotgun: 'SHOTGUN', rifle: 'RIFLE', launcher: 'LAUNCHER', ray: 'RAY GUN', medkit: 'MEDKIT', pistol: 'SIDEARM', stay: 'STAY CONNECTED', bottle: 'FLES-BENG', boogie: 'BOOGET BOMB', yeet: 'YARASKYEET', bone: 'SKELETON GUN', groen: 'DIE GROENE', meeuw: 'KAREL', smile: 'SMILE DOG', boots: 'SPRING BOOTS', jetpack: 'JETPACK' };
  // Pickup colours: the rare ones stand out.
  const ITEM_COLOR = { ray: '#c6ff4f', knol: '#ff4a3c', stay: '#ffde3a', yeet: '#5fd8ff', bottle: '#f4f4ff', boogie: '#ff3ad8', bone: '#9cff7a', groen: '#1dff4a', meeuw: '#ffc22e', smile: '#ff5a2a', boots: '#b48cff', jetpack: '#ff8a2a' };

  // ---------- painted textures ----------
  // Small tiles painted once and shared. They wrap, so UVs can be in metres.

  const hashKey = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const rgb = (hex) => { const v = typeof hex === 'string' ? parseInt(hex.slice(1), 16) : hex; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a === undefined ? 1 : a})`;
  const tint = (c, k) => c.map((v) => Math.min(255, v * k));
  const towards = (c, d, t) => c.map((v, i) => v + (d[i] - v) * t);
  const DIRT = [66, 56, 44], RUST = [120, 66, 36];

  const CANVAS = new Map();
  function painted(key, n, fn) {
    let c = CANVAS.get(key);
    if (!c) {
      c = RH.art.canvas(n, n);
      fn(c.getContext('2d'), RH.rng(hashKey(key)), n);
      CANVAS.set(key, c);
    }
    return c;
  }

  // Draws near an edge again on the far side so the tile has no seam.
  function wrap(n, x, y, reach, fn) {
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
      const px = x + dx, py = y + dy;
      if (px < -reach || px > n + reach || py < -reach || py > n + reach) continue;
      fn(px, py);
    }
  }
  function blot(g, n, x, y, rad, col, a) {
    wrap(n, x, y, rad, (px, py) => {
      const grd = g.createRadialGradient(px, py, 0, px, py, rad);
      grd.addColorStop(0, css(col, a));
      grd.addColorStop(1, css(col, 0));
      g.fillStyle = grd;
      g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    });
  }
  // Uneven tone, so no surface reads as one flat colour.
  function mottle(g, r, n, c, count, size, a) {
    for (let i = 0; i < count; i++) blot(g, n, r() * n, r() * n, size * (0.4 + r()), tint(c, 0.78 + r() * 0.42), a * (0.5 + r()));
  }
  function scratches(g, r, n, col, count, len, a, flat) {
    g.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = r() * n, y = r() * n, ang = flat ? (r() - 0.5) * 0.5 : r() * TAU, l = len * (0.3 + r());
      const ex = Math.cos(ang) * l, ey = Math.sin(ang) * l;
      wrap(n, x, y, l, (px, py) => {
        g.beginPath();
        g.moveTo(px, py);
        g.quadraticCurveTo(px + ex * 0.5 + (r() - 0.5) * 3, py + ey * 0.5 + (r() - 0.5) * 3, px + ex, py + ey);
        g.strokeStyle = css(col, a * (0.4 + r() * 0.6));
        g.lineWidth = 0.5 + r() * 0.8;
        g.stroke();
      });
    }
  }
  function chip(g, r, n, x, y, size, col, edge) {
    const pts = [], k = 4 + Math.floor(r() * 4);
    for (let i = 0; i < k; i++) {
      const a = (i / k) * TAU + r() * 0.6, d = size * (0.45 + r() * 0.7);
      pts.push([Math.cos(a) * d, Math.sin(a) * d * (0.6 + r() * 0.5)]);
    }
    wrap(n, x, y, size * 1.4, (px, py) => {
      const path = () => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(px + p[0], py + p[1]) : g.moveTo(px + p[0], py + p[1]))); g.closePath(); };
      if (edge) { path(); g.strokeStyle = css(edge, 0.55); g.lineWidth = 1.4; g.stroke(); }
      path(); g.fillStyle = css(col); g.fill();
    });
  }

  const PAINT = {
    // Canvas weave with slubs, fading and ground-in dirt.
    cloth: (base) => (g, r, n) => {
      const c = rgb(base);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      mottle(g, r, n, c, 22, n * 0.3, 0.3);
      for (let i = 0; i < 9; i++) blot(g, n, r() * n, r() * n, 10 + r() * 26, tint(c, 1.18), 0.12 + r() * 0.1);
      for (let i = 0; i < 14; i++) blot(g, n, r() * n, r() * n, 6 + r() * 22, DIRT, 0.08 + r() * 0.14);
      for (let y = 0; y < n; y += 2) { g.fillStyle = css(tint(c, r() < 0.5 ? 0.84 : 1.1), 0.32); g.fillRect(0, y, n, 1); }
      for (let x = 1; x < n; x += 2) { g.fillStyle = css(tint(c, 0.88), 0.2); g.fillRect(x, 0, 1, n); }
      for (let i = 0; i < 80; i++) {
        const x = r() * n, y = Math.floor(r() * n), l = 2 + r() * 7;
        wrap(n, x, y, l, (px, py) => { g.fillStyle = css(tint(c, r() < 0.5 ? 0.72 : 1.22), 0.35); g.fillRect(px, py, l, 1); });
      }
      for (let i = 0; i < 40; i++) { g.fillStyle = css(r() < 0.6 ? DIRT : tint(c, 1.3), 0.35); g.fillRect(r() * n, r() * n, 1, 1); }
    },
    // Oiled leather: creases and scuffed lighter patches.
    leather: (base) => (g, r, n) => {
      const c = rgb(base);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      mottle(g, r, n, c, 26, n * 0.22, 0.4);
      for (let i = 0; i < 10; i++) blot(g, n, r() * n, r() * n, 5 + r() * 14, tint(c, 1.35), 0.2);
      scratches(g, r, n, tint(c, 0.55), 26, 14, 0.5, false);
      scratches(g, r, n, tint(c, 1.4), 12, 8, 0.4, false);
    },
    // Machined steel: blotchy finish, fine scratches and the odd pit.
    metal: (base) => (g, r, n) => {
      const c = rgb(base);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      mottle(g, r, n, c, 30, n * 0.25, 0.35);
      for (let y = 0; y < n; y++) { g.fillStyle = css(tint(c, 0.92 + r() * 0.16), 0.25); g.fillRect(0, y, n, 1); }
      scratches(g, r, n, tint(c, 1.7), 34, 18, 0.35, true);
      scratches(g, r, n, tint(c, 1.5), 10, 10, 0.3, false);
      for (let i = 0; i < 26; i++) { g.fillStyle = css(towards(tint(c, 0.6), RUST, 0.3), 0.5); g.fillRect(r() * n, r() * n, 1 + r(), 1 + r()); }
    },
    // Colour case hardening: dull straw, blue and plum blotches on grey steel.
    cased: () => (g, r, n) => {
      const c = [128, 124, 116];
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      const tones = [[150, 128, 86], [78, 92, 118], [104, 82, 100], [96, 90, 80]];
      for (let i = 0; i < 60; i++) blot(g, n, r() * n, r() * n, 6 + r() * 20, tones[Math.floor(r() * tones.length)], 0.25 + r() * 0.25);
      scratches(g, r, n, [210, 206, 196], 30, 14, 0.3, true);
    },
    // Wood with grain running along the part, a knot or two, and handling grime.
    wood: (base) => (g, r, n) => {
      const c = rgb(base);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      // Broad bands of early and late wood first, then fine lines over them.
      for (let y = 0; y < n; y += 6 + r() * 10) {
        g.fillStyle = css(tint(c, 0.78 + r() * 0.12), 0.5);
        g.fillRect(0, y, n, 2 + r() * 4);
      }
      for (let y = 0; y < n; y += 1 + r() * 2.5) {
        const k = 1 + Math.floor(r() * 2), ph = r() * TAU, amp = 1 + r() * 3, dark = r() < 0.55;
        g.beginPath();
        for (let x = 0; x <= n; x += 4) {
          const yy = y + Math.sin((x / n) * TAU * k + ph) * amp;
          if (x) g.lineTo(x, yy); else g.moveTo(x, yy);
        }
        g.strokeStyle = css(tint(c, dark ? 0.5 + r() * 0.2 : 1.15 + r() * 0.15), 0.35 + r() * 0.4);
        g.lineWidth = 0.6 + r() * 1.4;
        g.stroke();
      }
      for (let i = 0; i < 2; i++) {
        const x = r() * n, y = r() * n;
        for (let k = 4; k > 0; k--) wrap(n, x, y, 14, (px, py) => { g.beginPath(); g.ellipse(px, py, k * 3.2, k * 1.4, 0, 0, TAU); g.strokeStyle = css(tint(c, 0.5), 0.35); g.lineWidth = 1; g.stroke(); });
      }
      mottle(g, r, n, c, 14, n * 0.3, 0.25);
      for (let i = 0; i < 8; i++) blot(g, n, r() * n, r() * n, 8 + r() * 18, DIRT, 0.12);
    },
    // Hand-cut checkering on grip panels.
    checker: (base) => (g, r, n) => {
      PAINT.wood(base)(g, r, n);
      const c = tint(rgb(base), 0.45);
      g.strokeStyle = css(c, 0.6); g.lineWidth = 1;
      for (let i = -n; i < n * 2; i += 6) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + n, n); g.stroke();
        g.beginPath(); g.moveTo(i, n); g.lineTo(i + n, 0); g.stroke();
      }
    },
    // Stippled polymer or rubber.
    grip: (base) => (g, r, n) => {
      const c = rgb(base);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      mottle(g, r, n, c, 16, n * 0.3, 0.25);
      for (let i = 0; i < 900; i++) { g.fillStyle = css(tint(c, r() < 0.5 ? 0.6 : 1.5), 0.5); g.fillRect(r() * n, r() * n, 1, 1); }
      for (let i = 0; i < 6; i++) blot(g, n, r() * n, r() * n, 8 + r() * 16, [150, 140, 125], 0.12);
    },
    // Paint over metal, chipped through to primer and steel, with brush marks.
    paint: (base, under) => (g, r, n) => {
      const c = rgb(base), u = rgb(under);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      mottle(g, r, n, c, 18, n * 0.3, 0.22);
      for (let y = 0; y < n; y += 1) { g.fillStyle = css(tint(c, 0.94 + r() * 0.12), 0.3); g.fillRect(0, y, n, 1); }
      for (let i = 0; i < 6; i++) blot(g, n, r() * n, r() * n, 8 + r() * 20, DIRT, 0.1);
      // Mostly pinpricks and a few real chips, some only through the top coat.
      for (let i = 0; i < 22; i++) {
        const big = r() < 0.15, deep = r() < 0.5;
        const col = deep ? (r() < 0.3 ? towards(u, RUST, 0.4) : u) : towards(c, u, 0.35);
        chip(g, r, n, r() * n, r() * n, big ? 2.5 + r() * 3.5 : 0.6 + r() * 1.6, col, deep ? tint(c, 0.6) : null);
      }
      scratches(g, r, n, tint(u, 1.2), 14, 12, 0.5, false);
    },
    // Barrel shroud: rows of cooling holes.
    holes: (base) => (g, r, n) => {
      PAINT.metal(base)(g, r, n);
      for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
        const x = (col + (row % 2) * 0.5) * (n / 4) + n / 8, y = row * (n / 4) + n / 8;
        wrap(n, x, y, 10, (px, py) => {
          g.beginPath(); g.arc(px, py, n / 13, 0, TAU); g.fillStyle = '#050505'; g.fill();
          g.beginPath(); g.arc(px - 1, py - 1, n / 13, Math.PI * 0.9, Math.PI * 1.6); g.strokeStyle = 'rgba(200,200,200,.35)'; g.lineWidth = 1; g.stroke();
        });
      }
    },
    skin: (base) => (g, r, n) => {
      const c = rgb(base);
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      mottle(g, r, n, c, 30, n * 0.2, 0.25);
      for (let i = 0; i < 8; i++) blot(g, n, r() * n, r() * n, 6 + r() * 14, towards(c, [150, 60, 50], 0.5), 0.15);
    },
  };

  // The face of the first-aid tin: chipped enamel, a faded cross, rust bleeding from the lid seam.
  function tinFace() {
    return painted('tinface', 256, (g, r, n) => {
      const c = [214, 205, 182];
      g.fillStyle = css(c); g.fillRect(0, 0, n, n);
      mottle(g, r, n, c, 30, 40, 0.25);
      for (let i = 0; i < 10; i++) blot(g, n, r() * n, n * (0.55 + r() * 0.35), 20 + r() * 30, DIRT, 0.12);
      const cx = n / 2, cy = n / 2 + 6, arm = 30, len = 80;
      g.fillStyle = '#9b2a20';
      g.fillRect(cx - arm / 2, cy - len / 2, arm, len);
      g.fillRect(cx - len / 2, cy - arm / 2, len, arm);
      for (let i = 0; i < 10; i++) blot(g, n, cx + (r() - 0.5) * 70, cy + (r() - 0.5) * 70, 10 + r() * 14, c, 0.16);
      // Lid seam across the top, with rust running down from it.
      const seam = 80;
      g.fillStyle = 'rgba(40,34,28,.85)'; g.fillRect(0, seam, n, 2);
      g.fillStyle = 'rgba(255,250,235,.25)'; g.fillRect(0, seam + 2, n, 1);
      for (let i = 0; i < 9; i++) {
        const x = r() * n, l = 10 + r() * 50;
        const grd = g.createLinearGradient(0, seam, 0, seam + l);
        grd.addColorStop(0, css(RUST, 0.55)); grd.addColorStop(1, css(RUST, 0));
        g.fillStyle = grd; g.fillRect(x, seam + 2, 1.5 + r() * 2.5, l);
      }
      // Chips cluster at the edges where the tin gets knocked.
      for (let i = 0; i < 90; i++) {
        const edge = r() < 0.7;
        let x = r() * n, y = 40 + r() * (n - 80);
        if (edge) { if (r() < 0.5) x = r() < 0.5 ? 4 + r() * 14 : n - 4 - r() * 14; else y = r() < 0.5 ? 42 + r() * 12 : n - 42 - r() * 12; }
        chip(g, r, n, x, y, 1 + r() * (edge ? 6 : 3), r() < 0.4 ? [92, 58, 36] : [58, 56, 52], [120, 110, 95]);
      }
      scratches(g, r, n, [90, 84, 74], 30, 20, 0.35, false);
    });
  }

  // Stencilled lettering, worn half away.
  function stencil(text, color) {
    return painted('stencil:' + text, 256, (g, r, n) => {
      g.clearRect(0, 0, n, n);
      g.font = `800 64px ${RH.STENCIL}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = color;
      g.fillText(text, n / 2, n / 2, n - 16);
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`; g.fillRect(r() * n, n / 2 - 40 + r() * 80, 1 + r() * 4, 1 + r() * 3); }
      g.globalCompositeOperation = 'source-over';
    });
  }

  // A little pressure dial for the ray gun.
  function dial() {
    return painted('dial', 128, (g, r, n) => {
      g.fillStyle = '#d8ccae'; g.fillRect(0, 0, n, n);
      mottle(g, r, n, [216, 204, 174], 12, 30, 0.3);
      g.translate(n / 2, n / 2);
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * 0.8 + (i / 10) * Math.PI * 1.4;
        g.beginPath(); g.moveTo(Math.cos(a) * 44, Math.sin(a) * 44); g.lineTo(Math.cos(a) * (i % 5 ? 52 : 56), Math.sin(a) * (i % 5 ? 52 : 56));
        g.strokeStyle = i > 7 ? '#8e2a1a' : '#2a2620'; g.lineWidth = i % 5 ? 2 : 4; g.stroke();
      }
      g.beginPath(); g.moveTo(-6, 4); g.lineTo(40, -26); g.strokeStyle = '#1c1a17'; g.lineWidth = 3; g.stroke();
      g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fillStyle = '#2a2620'; g.fill();
      g.setTransform(1, 0, 0, 1, 0, 0);
      blot(g, n, 40, 90, 40, DIRT, 0.25);
    });
  }

  // Soft surroundings for reflections: pale sky, a bright horizon, dusty ground.
  function envCanvas() {
    return painted('env', 128, (g, r, n) => {
      const h = n / 2;
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#7f8fa3'); sky.addColorStop(0.75, '#c9c6bb'); sky.addColorStop(1, '#e6dcc6');
      g.fillStyle = sky; g.fillRect(0, 0, n, h);
      const ground = g.createLinearGradient(0, h, 0, n);
      ground.addColorStop(0, '#6f604e'); ground.addColorStop(1, '#2c251f');
      g.fillStyle = ground; g.fillRect(0, h, n, h);
      for (let i = 0; i < 10; i++) blot(g, n, r() * n, r() * h * 0.8, 6 + r() * 14, [240, 236, 226], 0.4);
      for (let i = 0; i < 8; i++) blot(g, n, r() * n, h + r() * h * 0.5, 6 + r() * 12, [30, 26, 22], 0.4);
    });
  }

  // ---------- materials ----------

  const LOOKS = new WeakMap();
  function look(kit) {
    let L = LOOKS.get(kit);
    if (L) return L;
    const { THREE } = kit;
    const mats = new Map(), texs = new Map();
    const tex = (key, painter, n) => {
      let t = texs.get(key);
      if (!t) { t = kit.texture(painted(key, n || 128, painter), true); texs.set(key, t); }
      return t;
    };
    const env = kit.texture(envCanvas());
    env.mapping = THREE.EquirectangularReflectionMapping;
    const std = (key, o) => {
      let m = mats.get(key);
      if (!m) { m = new THREE.MeshStandardMaterial(Object.assign({ envMap: env, envMapIntensity: 0.4 }, o)); mats.set(key, m); }
      return m;
    };
    const variant = (m, tag, change) => {
      const key = m.uuid + tag;
      let v = mats.get(key);
      if (!v) { v = m.clone(); change(v); mats.set(key, v); }
      return v;
    };
    L = {
      THREE, tex, std, env,
      cloth: (hex, glow) => std('cloth' + hex + (glow || ''), { map: tex('cloth' + hex, PAINT.cloth(hex)), roughness: 0.96, metalness: 0, envMapIntensity: 0.15, emissive: glow || 0 }),
      leather: (hex) => std('leather' + hex, { map: tex('leather' + hex, PAINT.leather(hex)), roughness: 0.72, metalness: 0, envMapIntensity: 0.3 }),
      skin: (hex) => std('skin' + hex, { map: tex('skin' + hex, PAINT.skin(hex)), roughness: 0.75, metalness: 0, envMapIntensity: 0.15 }),
      metal: (hex, rough, metal) => std('metal' + hex + rough + metal, { map: tex('metal' + hex, PAINT.metal(hex)), roughness: rough, metalness: metal, envMapIntensity: 0.8 }),
      cased: () => std('cased', { map: tex('cased', PAINT.cased()), roughness: 0.35, metalness: 0.7, envMapIntensity: 0.9 }),
      wood: (hex) => std('wood' + hex, { map: tex('wood' + hex, PAINT.wood(hex)), roughness: 0.55, metalness: 0, envMapIntensity: 0.35 }),
      checker: (hex) => std('checker' + hex, { map: tex('checker' + hex, PAINT.checker(hex)), roughness: 0.7, metalness: 0, envMapIntensity: 0.2 }),
      grip: (hex, rough) => std('grip' + hex + (rough || 0.8), { map: tex('grip' + hex, PAINT.grip(hex)), roughness: rough || 0.8, metalness: 0, envMapIntensity: 0.25 }),
      paint: (hex, under, rough, glow) => std('paint' + hex + under + (glow || ''), { map: tex('paint' + hex + under, PAINT.paint(hex, under)), roughness: rough || 0.5, metalness: 0.1, envMapIntensity: 0.5, emissive: glow || 0 }),
      holes: (hex) => std('holes' + hex, { map: tex('holes' + hex, PAINT.holes(hex)), roughness: 0.6, metalness: 0.5, envMapIntensity: 0.6 }),
      plain: (hex, rough, metal) => std('plain' + hex + rough + metal, { color: hex, roughness: rough, metalness: metal || 0 }),
      glass: (hex) => std('glass' + hex, { color: hex, roughness: 0.06, metalness: 0.3, envMapIntensity: 1.4 }),
      // The same finish rubbed lighter, for edges and corners that get handled.
      worn: (m) => variant(m, 'worn', (v) => { v.color.setScalar(1.22); v.roughness = Math.min(1, v.roughness + 0.08); }),
      both: (m) => variant(m, 'both', (v) => { v.side = THREE.DoubleSide; }),
    };
    LOOKS.set(kit, L);
    return L;
  }

  // ---------- shared geometry helpers ----------

  function scaleUV(geo, k) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
    return geo;
  }

  // A side-on outline: [x, y] points, or ['q', cx, cy, x, y] for a curve.
  function outline(THREE, pts) {
    const s = new THREE.Shape();
    pts.forEach((p, i) => {
      if (p[0] === 'q') s.quadraticCurveTo(p[1], p[2], p[3], p[4]);
      else if (i) s.lineTo(p[0], p[1]);
      else s.moveTo(p[0], p[1]);
    });
    return s;
  }

  // Extruded outline with chamfered edges; the chamfers use the worn finish.
  function profile(kit, pts, thick, tile, bevel) {
    const THREE = kit.THREE;
    const b = bevel === undefined ? Math.min(0.004, thick * 0.2) : bevel;
    const depth = Math.max(0.001, thick - 2 * b);
    const geo = new THREE.ExtrudeGeometry(outline(THREE, pts), { depth, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 2, curveSegments: 12 });
    geo.translate(0, 0, -depth / 2);
    return scaleUV(geo, 1 / tile);
  }

  // Lathe with UVs in tiles, so fabric weave keeps its size.
  function lathe(kit, pts, tile, seg, phiStart, phiLen) {
    const THREE = kit.THREE;
    const geo = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg || 14, phiStart || 0, phiLen || TAU);
    const rmax = Math.max(...pts.map((p) => p[0])), len = Math.abs(pts[pts.length - 1][1] - pts[0][1]) + 0.01;
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (phiLen || TAU) * rmax) / tile, (uv.getY(i) * len) / tile);
    return geo;
  }

  // Flat strap laid along a path; `normals` point away from what it lies on.
  function ribbon(kit, pts, normals, width, tile) {
    const THREE = kit.THREE;
    const pos = [], uv = [], idx = [];
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const along = b.clone().sub(a).normalize();
      const side = new THREE.Vector3().crossVectors(along, normals[i]).normalize().multiplyScalar(width / 2);
      if (i) run += pts[i].distanceTo(pts[i - 1]);
      pos.push(...pts[i].clone().add(side).toArray(), ...pts[i].clone().sub(side).toArray());
      uv.push(0, run / tile, width / tile, run / tile);
      if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // Box with rounded edges and the same outer size as BoxGeometry(w, h, d), so highlights catch
  // the edges. UVs repeat every `tile` metres. Very thin parts stay sharp boxes.
  function roundBox(kit, w, h, d, tile, rad) {
    const THREE = kit.THREE;
    const r = Math.min(rad === undefined ? Math.min(Math.min(w, h, d) * 0.24, 0.0035) : rad, w / 2, h / 2, d / 2);
    if (r < 0.0004) { const geo = kit.box(w, h, d, tile); geo.userData.rbox = true; return geo; }
    const s = 3, half = 0.5 / s;
    const geo = new THREE.BoxGeometry(1, 1, 1, s, s, s).toNonIndexed();
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    const bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r, per = pos.count / 6, n = new THREE.Vector3();
    const edge = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      n.set(x - Math.sign(x) * half, y - Math.sign(y) * half, z - Math.sign(z) * half).normalize();
      const px = Math.sign(x) * bx + n.x * r, py = Math.sign(y) * by + n.y * r, pz = Math.sign(z) * bz + n.z * r;
      pos.setXYZ(i, px, py, pz);
      nor.setXYZ(i, n.x, n.y, n.z);
      edge[i] = Math.min(1, Math.max(0, 1 - Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z))) * 2.5);
      const side = Math.floor(i / per) >> 1, k = tile || 1;
      if (side === 0) uv.setXY(i, pz / k, py / k);
      else if (side === 1) uv.setXY(i, px / k, pz / k);
      else uv.setXY(i, px / k, py / k);
    }
    geo.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
    geo.userData.rbox = true;
    return geo;
  }

  // Cylinder (r1 top, r2 bottom) cut into rings along its length, so baked shading has somewhere
  // to change; UVs in tiles like kit.cyl.
  function ringCyl(kit, r1, r2, h, seg, tile, open) {
    const THREE = kit.THREE;
    const rings = Math.max(1, Math.min(16, Math.round(h / 0.025)));
    const geo = new THREE.CylinderGeometry(r1, r2, h, seg || 32, rings, !!open);
    if (tile) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * TAU * r2) / tile, (uv.getY(i) * h) / tile);
    }
    return geo;
  }

  // ---------- finishing: surface detail, grime and wear ----------

  // Roughness and relief painted from a colour tile: bright scratches polish, grime and pits dull,
  // and on metal the scratches cut in rather than stand up.
  const DETAIL = new Map();
  function detailMaps(kit, src, metal) {
    const key = src;
    let D = DETAIL.get(key);
    if (D && D[metal ? 1 : 0]) return D[metal ? 1 : 0];
    if (!D) DETAIL.set(key, (D = []));
    const THREE = kit.THREE, n = src.width, m = src.height;
    const img = src.getContext('2d').getImageData(0, 0, n, m).data;
    const lum = new Float32Array(n * m);
    let mean = 0;
    for (let i = 0; i < n * m; i++) { lum[i] = (img[i * 4] * 0.3 + img[i * 4 + 1] * 0.59 + img[i * 4 + 2] * 0.11) / 255; mean += lum[i]; }
    mean /= n * m;
    // Local detail only: subtract a soft wrapped blur so broad colour patches (camo, grain bands)
    // do not turn into steps in the relief.
    const B = Math.max(4, Math.round(n / 16)), bw = Math.ceil(n / B), bh = Math.ceil(m / B), low = new Float32Array(bw * bh);
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) low[Math.floor(y / B) * bw + Math.floor(x / B)] += lum[y * n + x] / (B * B);
    const lowAt = (x, y) => {
      const fx = x / B - 0.5, fy = y / B - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const at = (i, j) => low[(((j % bh) + bh) % bh) * bw + (((i % bw) + bw) % bw)];
      return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
    };
    const hi = new Float32Array(n * m);
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) hi[y * n + x] = lum[y * n + x] - lowAt(x, y);
    // Soft blotches of grime and handling polish, plus fine scratches, painted on their own.
    const extra = RH.art.canvas(n, m), g = extra.getContext('2d'), r = RH.rng(hashKey('detail' + n + (metal ? 'm' : 'd') + mean.toFixed(3)));
    g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, n, m);
    for (let i = 0; i < 18; i++) blot(g, n, r() * n, r() * m, n * (0.08 + r() * 0.22), r() < 0.55 ? [190, 190, 190] : [70, 70, 70], 0.35 + r() * 0.3);
    if (metal) scratches(g, r, n, [20, 20, 20], 70, n * 0.12, 0.6, false);
    else scratches(g, r, n, [95, 95, 95], 24, n * 0.1, 0.35, false);
    const ex = g.getImageData(0, 0, n, m).data;
    const rough = RH.art.canvas(n, m), bump = RH.art.canvas(n, m);
    const rg = rough.getContext('2d'), bg = bump.getContext('2d');
    const ri = rg.createImageData(n, m), bi = bg.createImageData(n, m);
    for (let i = 0; i < n * m; i++) {
      const d = (lum[i] - mean) * 0.4 + hi[i], e = (ex[i * 4] - 128) / 128;
      // Base 0.8 so the material's own roughness stays the average.
      let rv = 0.8 + (metal ? -d * 1.1 : d * 0.35) + e * (metal ? 0.22 : 0.14);
      rv = Math.max(0.3, Math.min(1, rv));
      let bv = metal ? 0.5 - hi[i] * 1.6 + Math.min(0, e) * 0.5 : 0.5 + hi[i] * 1.3 + Math.min(0, e) * 0.35;
      bv = Math.max(0, Math.min(1, bv));
      const R = (rv * 255) | 0, B = (bv * 255) | 0;
      ri.data[i * 4] = ri.data[i * 4 + 1] = ri.data[i * 4 + 2] = R; ri.data[i * 4 + 3] = 255;
      bi.data[i * 4] = bi.data[i * 4 + 1] = bi.data[i * 4 + 2] = B; bi.data[i * 4 + 3] = 255;
    }
    rg.putImageData(ri, 0, 0); bg.putImageData(bi, 0, 0);
    const mk = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
    return (D[metal ? 1 : 0] = { rough: mk(rough), bump: mk(bump) });
  }

  // A plain finish still gets uneven roughness: a shared tile of smudges and hairline scratches.
  function smudgeTile(kit) {
    return detailMaps(kit, painted('smudge', 128, (g, r, n) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
      mottle(g, r, n, [128, 128, 128], 30, n * 0.25, 0.4);
    }), false);
  }

  // Reflections for the finished guns: a dim yard at night with a warm lamp, a cold moonlit sky
  // and a pale band on the horizon, so barrels and edges carry long highlights instead of a flat sheen.
  function gunEnvCanvas() {
    return painted('gunenv', 256, (g, r, n) => {
      const h = n / 2;
      // Square tile used as a 2:1 panorama: the top half sky, the bottom half ground.
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#5e6a7e'); sky.addColorStop(0.7, '#9a9c9c'); sky.addColorStop(0.96, '#e4dccb'); sky.addColorStop(1, '#bcae94');
      g.fillStyle = sky; g.fillRect(0, 0, n, h);
      const ground = g.createLinearGradient(0, h, 0, n);
      ground.addColorStop(0, '#6d6050'); ground.addColorStop(0.35, '#3c342b'); ground.addColorStop(1, '#231e19');
      g.fillStyle = ground; g.fillRect(0, h, n, h);
      // Soft boxes: a big cool window, a warm lamp, a thin bright strip.
      const soft = (x, y, w, hh, col, a) => {
        const grd = g.createRadialGradient(x, y, 0, x, y, Math.max(w, hh));
        grd.addColorStop(0, css(col, a)); grd.addColorStop(0.45, css(col, a * 0.55)); grd.addColorStop(1, css(col, 0));
        g.save(); g.translate(x, y); g.scale(w / Math.max(w, hh), hh / Math.max(w, hh)); g.translate(-x, -y);
        g.fillStyle = grd; g.fillRect(x - Math.max(w, hh), y - Math.max(w, hh), Math.max(w, hh) * 2, Math.max(w, hh) * 2);
        g.restore();
      };
      soft(n * 0.2, h * 0.45, 34, 22, [220, 230, 255], 0.9);
      soft(n * 0.68, h * 0.62, 16, 14, [255, 196, 120], 1);
      soft(n * 0.45, h * 0.2, 60, 8, [240, 240, 236], 0.55);
      soft(n * 0.9, h * 0.75, 22, 6, [255, 220, 170], 0.6);
      for (let i = 0; i < 6; i++) blot(g, n, r() * n, h + r() * h * 0.4, 6 + r() * 12, [12, 10, 8], 0.5);
    });
  }
  const GUNENV = new WeakMap();
  function gunEnv(kit) {
    let t = GUNENV.get(kit);
    if (!t) {
      t = kit.texture(gunEnvCanvas());
      t.mapping = kit.THREE.EquirectangularReflectionMapping;
      GUNENV.set(kit, t);
    }
    return t;
  }

  // Wood and bakelite tiles: warm brown on average.
  const BROWN = new WeakMap();
  function brownish(src) {
    if (BROWN.has(src)) return BROWN.get(src);
    const d = src.getContext('2d').getImageData(0, 0, src.width, src.height).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 16) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const yes = r > g * 1.25 && g > b * 1.05 && r > b * 1.6;
    BROWN.set(src, yes);
    return yes;
  }

  // The same material with the detail maps and baked shading (vertex colours) switched on.
  const FINE = new WeakMap();
  function fineMat(kit, m, flat) {
    // Glass and lenses keep their own clean reflection.
    if (!m || !m.isMeshStandardMaterial || m.transparent || m.roughness < 0.1) return m;
    let f = FINE.get(m);
    if (f) return f;
    const metal = m.metalness >= 0.4;
    // Oiled steel and finished wood carry a thin clear film: a sharp highlight over a dark base.
    const src0 = m.map && m.map.image && m.map.image.getContext ? m.map.image : null;
    const woody = !metal && src0 && m.roughness < 0.75 && brownish(src0);
    if (metal || woody) {
      f = new kit.THREE.MeshPhysicalMaterial();
      kit.THREE.MeshStandardMaterial.prototype.copy.call(f, m);
      f.defines = { STANDARD: '', PHYSICAL: '' };
      f.clearcoat = metal ? 0.35 : 0.3;
      f.clearcoatRoughness = metal ? 0.3 : 0.42;
    } else f = m.clone();
    f.vertexColors = true;
    const src = !flat && m.map && m.map.image && m.map.image.getContext ? m.map.image : null;
    const D = src ? detailMaps(kit, src, metal) : smudgeTile(kit);
    f.roughnessMap = D.rough;
    f.roughness = Math.min(1, m.roughness / 0.8);
    if (src) { f.bumpMap = D.bump; f.bumpScale = metal ? 1.2 : 1.5; }
    f.envMap = gunEnv(kit);
    f.envMapIntensity = metal ? Math.max(1, m.envMapIntensity * 1.4) : m.envMap ? Math.max(0.35, m.envMapIntensity) : 0.15;
    FINE.set(m, f);
    FINE.set(f, f);
    return f;
  }

  // Bakes ambient occlusion and edge wear into vertex colours: a vertex whose outward step lands
  // inside another part is in a crevice and gathers grime; rounded box edges are rubbed bright
  // (bare steel on metal, polish on wood and polymer). Then swaps in the fine materials.
  function finish(kit, root, opts) {
    const THREE = kit.THREE, o = opts || {};
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();
    const parts = [];
    root.traverse((obj) => {
      if (!obj.isMesh || obj.userData.noFinish) return;
      const m = new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld);
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      parts.push({ obj, m, mi: m.clone().invert(), bb, aabb: bb.clone().applyMatrix4(m) });
    });
    const pairs = new Map(), flat = new Set(o.flat || []);
    const seen = new Set(), p = new THREE.Vector3(), nv = new THREE.Vector3(), q = new THREE.Vector3(), l = new THREE.Vector3(), nm = new THREE.Matrix3();
    const steps = o.steps || [[0.003, 0.26], [0.009, 0.2], [0.022, 0.12]];
    const wearK = o.wear === undefined ? 1 : o.wear;
    for (const P of parts) {
      const mats = [].concat(P.obj.material);
      if (!mats.some((m) => m && m.isMeshStandardMaterial && !m.transparent)) continue;
      let geo = P.obj.geometry;
      if (seen.has(geo)) geo = P.obj.geometry = geo.clone();
      seen.add(geo);
      const pos = geo.attributes.position, nor = geo.attributes.normal;
      if (!nor) continue;
      nm.getNormalMatrix(P.m);
      // Only parts within reach of this one can shade it.
      const reach = steps.length ? steps[steps.length - 1][0] : 0;
      const near = reach ? parts.filter((Q) => Q !== P && Q.aabb.intersectsBox(P.aabb.clone().expandByScalar(reach))) : [];
      const metal = mats[0] && mats[0].metalness >= 0.4;
      const col = new Float32Array(pos.count * 3);
      const rbox = geo.userData.rbox;
      // Flat faces made of long slivers or fans would smear a corner's shade across the part.
      const sliver = geo.type === 'ExtrudeGeometry' ? 'z' : geo.type === 'CircleGeometry' || geo.type === 'ShapeGeometry' ? 'all' : '';
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(P.m);
        nv.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        let ao = 1;
        const skip = sliver === 'all' || (sliver === 'z' && Math.abs(nor.getZ(i)) > 0.7);
        if (!skip && near.length) for (const [d, k] of steps) {
          q.copy(p).addScaledVector(nv, d);
          for (const Q of near) {
            if (!Q.aabb.containsPoint(q)) continue;
            l.copy(q).applyMatrix4(Q.mi);
            if (Q.bb.containsPoint(l)) { ao -= k; break; }
          }
        }
        let c = Math.max(0.45, ao);
        if (rbox) {
          const a = nor.getX(i), b = nor.getY(i), e = nor.getZ(i);
          const edge = 1 - Math.max(Math.abs(a), Math.abs(b), Math.abs(e));
          if (edge > 0.05) c *= 1 + (metal ? 0.55 : 0.22) * wearK * Math.min(1, edge * 2.5);
        }
        // Grime settles on the underside a touch.
        c *= 1 - Math.max(0, -nv.y) * 0.08;
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const swap = (m) => { const f = fineMat(kit, m, flat.has(m)); if (f !== m) pairs.set(m, f); return f; };
      P.obj.material = Array.isArray(P.obj.material) ? P.obj.material.map(swap) : swap(P.obj.material);
    }
    // Animated models keep changing their original materials; the finished copies follow.
    const list = [...pairs];
    for (const hook of ['tick', 'animate']) {
      const fn = root.userData[hook];
      if (!fn || !list.length) continue;
      root.userData[hook] = function () {
        const out = fn.apply(this, arguments);
        for (const [m, f] of list) {
          f.color.copy(m.color);
          f.emissive.copy(m.emissive);
          f.emissiveIntensity = m.emissiveIntensity;
          f.opacity = m.opacity;
          f.visible = m.visible;
        }
        return out;
      };
    }
    return root;
  }

  // ---------- weapons ----------

  // Weapons point along +x with the grip at the origin.
  // Models nothing moves inside (no tick, no animate) are built once per kit and handed out as copies that share
  // the geometry and the materials: the same picture, without the tenth of a second a new build takes.
  const STILL = new WeakMap();
  function still(kit, key, make) {
    let by = STILL.get(kit);
    if (!by) STILL.set(kit, (by = new Map()));
    let g = by.get(key);
    if (!g) {
      g = make();
      if (g.userData.tick || g.userData.animate) return g;
      by.set(key, g);
    }
    return g.clone();
  }

  const weapon = (kit, type) => still(kit, type, () => buildWeapon(kit, type));

  function buildWeapon(kit, type) {
    if (type === 'knol') return RH.knol.build(kit);
    if (type === 'stay' || type === 'bottle' || type === 'boogie' || type === 'yeet' || type === 'bone') return RH.loot.build(kit, type);
    if (type === 'meeuw') return RH.meeuw.build(kit);
    if (type === 'groen') return RH.groene.build(kit);
    const { THREE } = kit;
    const L = look(kit);
    const T = 0.12; // texture tile in metres
    const rnd = RH.rng(hashKey('gun' + type));
    const jit = (a) => (rnd() - 0.5) * 2 * a;
    const g = new THREE.Group();

    const blued = L.metal('#2d3034', 0.4, 0.6), frame = L.metal('#36383b', 0.55, 0.45), park = L.metal('#3b3b37', 0.72, 0.35);
    const bare = L.metal('#8d9194', 0.32, 0.75), wear = L.metal('#9a9c9a', 0.38, 0.7), brass = L.metal('#a9853f', 0.34, 0.85);
    const poly = L.grip('#262624'), rubber = L.grip('#1b1a19', 0.92), bore = L.plain(0x070707, 1, 0), white = L.plain(0xe6e0cc, 0.6, 0);

    const put = (geo, m, x, y, z, rx, ry, rz, parent) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx || 0, ry || 0, rz || 0);
      (parent || g).add(mesh);
      return mesh;
    };
    const box = (w, h, d, m, x, y, z, rz, ry) => put(roundBox(kit, w, h, d, T), m, x, y, z, 0, ry || 0, rz || 0);
    // Cylinder along x; r is the back radius, r2 the front.
    const tube = (r, len, m, x, y, z, r2, seg) => put(ringCyl(kit, r2 === undefined ? r : r2, r, len, Math.max(32, (seg || 14) * 2), T), m, x, y, z, 0, 0, -Math.PI / 2);
    // Short cylinder across the gun, for pins and screws.
    const pin = (r, len, m, x, y, z) => put(new THREE.CylinderGeometry(r, r, len, 16), m, x, y, z, Math.PI / 2, 0, 0);
    const ring = (r, t, m, x, y, z, arc) => put(new THREE.TorusGeometry(r, t, 10, 40, arc || TAU), m, x, y, z || 0, 0, Math.PI / 2, 0);
    // Disc facing +x (s 1), -x (s -1) or +-z (axis 'z').
    const disc = (r, m, x, y, z, s, axis) => put(new THREE.CircleGeometry(r, 32), m, x, y, z, 0, axis === 'z' ? (s > 0 ? 0 : Math.PI) : (s * Math.PI) / 2, 0);
    const prof = (pts, thick, m, z, bev) => {
      const mesh = put(profile(kit, pts, thick, T, bev), [m, L.worn(m)], 0, 0, z || 0);
      return mesh;
    };
    const rod = (a, b, r, m) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A);
      const mesh = put(new THREE.CylinderGeometry(r, r, dir.length(), 14), m, 0, 0, 0);
      mesh.position.copy(A).add(B).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      return mesh;
    };
    // Slotted screw head on a side face; slots never line up.
    const screw = (x, y, z, m) => {
      const s = Math.sign(z) || 1;
      pin(0.0042, 0.002, m || bare, x, y, z);
      const slot = box(0.0072, 0.0011, 0.0012, bore, x, y, z + s * 0.001);
      slot.rotation.z = rnd() * Math.PI;
    };

    // Lettering stamped or painted on a side face (s: which side); size is its length.
    const mark = (text, size, x, y, z, s, color) => {
      const key = 'mark' + text + (color || '');
      const m = L.std(key, { map: kit.texture(stencil(text, color || '#b9b7ac')), transparent: true, opacity: color ? 0.9 : 0.6, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      put(new THREE.PlaneGeometry(size, size / 4), m, x, y, z + s * 0.0007, 0, s > 0 ? 0 : Math.PI, 0);
    };
    // Row of knurling round a tube.
    const knurl = (r, len, n, m, x, y, z) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; put(new THREE.BoxGeometry(len, 0.0016, 0.0016), m, x, y + Math.cos(a) * r, z + Math.sin(a) * r, -a, 0, 0); } };

    let muzzle = 0.3;
    if (type === 'pistol') {
      // Worn service pistol: blued slide on a slightly greyer frame, walnut grips.
      prof([[-0.042, 0.058], [0.196, 0.058], [0.2, 0.064], [0.2, 0.094], [0.194, 0.1], [-0.034, 0.1], [-0.042, 0.093]], 0.034, blued);
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) box(0.0026, 0.03, 0.003, bore, -0.034 + i * 0.0046, 0.08, s * 0.017);
      box(0.052, 0.017, 0.003, bore, 0.086, 0.088, 0.0172);
      box(0.044, 0.011, 0.003, bare, 0.088, 0.089, 0.0178);
      for (const s of [-1, 1]) box(0.19, 0.0022, 0.0022, wear, 0.078, 0.0992, s * 0.0158);
      tube(0.0115, 0.012, bare, 0.199, 0.079, 0);
      disc(0.0065, bore, 0.2052, 0.079, 0, 1);
      // Sights: post up front, notch at the back, worn white dots.
      box(0.011, 0.013, 0.0055, blued, 0.184, 0.1065, 0);
      disc(0.0017, white, 0.1783, 0.1095, 0, -1);
      box(0.016, 0.005, 0.034, blued, -0.022, 0.1025, 0);
      for (const s of [-1, 1]) {
        box(0.016, 0.0135, 0.012, blued, -0.022, 0.1095, s * 0.011);
        disc(0.0016, white, -0.0302, 0.111, s * 0.011, -1);
      }
      prof([[-0.05, 0.057], [0.19, 0.057], [0.19, 0.03], [0.176, 0.023], [0.06, 0.023], [0.05, 0.018], [0.012, 0.018], [-0.004, 0.026], [-0.046, 0.04], [-0.056, 0.05]], 0.03, frame);
      for (let i = 0; i < 3; i++) box(0.008, 0.004, 0.031, bore, 0.122 + i * 0.019, 0.0236, 0);
      prof([[0.016, 0.022], ['q', 0.0, -0.04, -0.01, -0.112], [-0.062, -0.12], ['q', -0.052, -0.06, -0.05, -0.01], ['q', -0.052, 0.03, -0.064, 0.046], [-0.046, 0.052], [-0.03, 0.035]], 0.028, frame);
      const panel = L.checker('#5a3520');
      for (const s of [-1, 1]) {
        prof([[0.006, 0.008], ['q', -0.006, -0.04, -0.014, -0.1], [-0.054, -0.106], ['q', -0.046, -0.06, -0.044, -0.012], [-0.03, 0.01]], 0.005, panel, s * 0.0158, 0.0012);
        screw(-0.022, -0.008, s * 0.0186);
        screw(-0.036, -0.086, s * 0.0186);
      }
      box(0.06, 0.009, 0.032, blued, -0.036, -0.123, 0, -0.15);
      put(new THREE.TorusGeometry(0.028, 0.0042, 12, 28, Math.PI), frame, 0.042, 0.021, 0, 0, 0, Math.PI);
      box(0.006, 0.026, 0.007, bare, 0.034, 0.006, 0, 0.3);
      box(0.013, 0.02, 0.01, blued, -0.05, 0.09, 0, 0.45);
      box(0.038, 0.006, 0.004, blued, 0.035, 0.05, -0.0165);
      box(0.016, 0.008, 0.004, blued, -0.036, 0.066, -0.0168, 0.2);
      pin(0.004, 0.034, bare, 0.11, 0.045, 0);
      // Maker's marks, magazine catch, front cocking grooves, extractor, spring plug, sling loop, fluted front strap.
      for (const s of [-1, 1]) mark(s > 0 ? 'No 4471' : 'ARMOURY 9MM', 0.055, s > 0 ? 0.0 : 0.075, s > 0 ? 0.047 : 0.078, s * (s > 0 ? 0.0152 : 0.0172), s);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) box(0.0022, 0.024, 0.0024, bore, 0.162 + i * 0.0046, 0.077, s * 0.017);
      pin(0.0052, 0.004, bare, 0.004, 0.016, -0.0158); ring(0.0062, 0.0011, frame, 0, 0, 0).position.set(0.004, 0.016, -0.0168);
      box(0.03, 0.004, 0.0022, bare, 0.042, 0.0865, 0.0174);
      tube(0.0068, 0.006, bare, 0.199, 0.0625, 0); disc(0.003, bore, 0.2022, 0.0625, 0, 1);
      for (let i = 0; i < 9; i++) box(0.0014, 0.0022, 0.018, bore, 0.0065 - i * 0.0019, -0.016 - i * 0.0095, 0, 0.18);
      put(new THREE.TorusGeometry(0.007, 0.0016, 8, 18), bare, -0.062, -0.108, 0);
      for (const s of [-1, 1]) box(0.04, 0.0014, 0.003, wear, -0.036, -0.1186, s * 0.0148, -0.15);
      box(0.006, 0.012, 0.012, frame, -0.053, 0.1, 0, 0.5); for (let i = 0; i < 3; i++) box(0.0016, 0.0016, 0.011, bore, -0.0556 - i * 0.0012, 0.098 + i * 0.0028, 0, 0.5);
      muzzle = 0.25;
    } else if (type === 'smg') {
      // Stamped receiver, polymer lower, perforated shroud and a folding wire stock.
      prof([[-0.1, 0.008], [-0.1, 0.09], [-0.088, 0.1], [0.21, 0.1], [0.232, 0.088], [0.25, 0.07], [0.25, 0.03], [0.235, 0.018], [0.11, 0.008]], 0.062, park);
      prof([[-0.084, 0.014], [0.1, 0.014], [0.1, -0.004], [0.08, -0.012], [-0.06, -0.012], [-0.088, 0.0]], 0.05, poly);
      prof([[0.002, -0.008], [0.03, -0.008], ['q', 0.018, -0.05, 0.012, -0.06], ['q', 0.022, -0.075, 0.006, -0.088], ['q', 0.012, -0.1, -0.002, -0.118], [-0.05, -0.128], ['q', -0.044, -0.07, -0.035, -0.008]], 0.044, poly);
      prof([[0.108, 0.008], [0.158, 0.008], ['q', 0.166, -0.1, 0.198, -0.2], [0.152, -0.212], ['q', 0.126, -0.11, 0.108, 0.008]], 0.03, blued);
      box(0.054, 0.01, 0.036, park, 0.175, -0.209, 0, 0.25);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) disc(0.0032, bore, 0.136 + i * 0.008, -0.04 - i * 0.045, s * 0.0152, s, 'z');
      box(0.066, 0.03, 0.044, park, 0.133, -0.004, 0);
      box(0.06, 0.022, 0.003, bore, 0.14, 0.07, 0.0322);
      box(0.012, 0.03, 0.004, L.metal('#45453f', 0.6, 0.4), 0.2, 0.066, 0.0326);
      tube(0.027, 0.17, L.holes('#33332f'), 0.33, 0.054, 0);
      tube(0.015, 0.02, blued, 0.425, 0.054, 0);
      for (const x of [0.418, 0.426]) ring(0.0155, 0.0018, bare, x, 0.054);
      disc(0.0075, bore, 0.4352, 0.054, 0, 1);
      tube(0.012, 0.2, park, 0.31, 0.088, 0);
      box(0.012, 0.012, 0.04, park, 0.3, 0.09, -0.032);
      tube(0.008, 0.016, rubber, 0.3, 0.09, -0.056);
      // Hooded post up front, rotary peep at the back: the eye sits in the ring.
      box(0.02, 0.045, 0.014, park, 0.39, 0.093, 0);
      ring(0.017, 0.0038, park, 0.39, 0.126);
      box(0.004, 0.03, 0.004, blued, 0.39, 0.121, 0);
      box(0.03, 0.016, 0.03, park, 0.07, 0.108, 0);
      ring(0.012, 0.0042, blued, 0.07, 0.136);
      box(0.008, 0.012, 0.006, park, 0.07, 0.119, 0);
      for (const s of [-1, 1]) box(0.022, 0.05, 0.005, park, 0.07, 0.125, s * 0.021);
      for (const s of [-1, 1]) {
        tube(0.0055, 0.19, bare, -0.195, 0.066, s * 0.026);
        rod([-0.28, -0.012, s * 0.026], [-0.1, 0.022, s * 0.026], 0.005, bare);
        box(0.3, 0.002, 0.002, wear, 0.06, 0.0994, s * 0.0298);
        for (const [x, y] of [[-0.06, 0.03], [0.06, 0.03], [0.2, 0.05]]) disc(0.0038, bare, x, y, s * 0.0322, s, 'z');
      }
      box(0.02, 0.03, 0.064, park, -0.106, 0.06, 0);
      box(0.016, 0.11, 0.07, park, -0.285, 0.035, 0);
      box(0.012, 0.11, 0.07, rubber, -0.297, 0.035, 0);
      box(0.012, 0.02, 0.004, bare, -0.045, 0.035, -0.0318, 0.5);
      disc(0.0022, white, -0.055, 0.05, -0.0322, -1, 'z');
      disc(0.0022, L.plain(0x8e2a1a, 0.6), -0.035, 0.052, -0.0322, -1, 'z');
      put(new THREE.TorusGeometry(0.011, 0.0022, 10, 24), bare, -0.094, 0.04, -0.034);
      put(new THREE.TorusGeometry(0.022, 0.004, 12, 28, Math.PI), poly, 0.05, -0.006, 0, 0, 0, Math.PI);
      box(0.006, 0.024, 0.007, bare, 0.044, -0.014, 0, 0.3);
      // Pressed ribs down the receiver, a hinged port cover, spot welds, marks, a barrel nut, a sling and its swivel.
      for (const s of [-1, 1]) {
        for (const y of [0.028, 0.044]) box(0.09, 0.0045, 0.003, park, -0.03 + (s > 0 ? 0 : 0.0), y, s * 0.0316);
        for (let i = 0; i < 9; i++) disc(0.0018, wear, -0.085 + i * 0.038, 0.0145, s * 0.0314, s, 'z');
        mark(s > 0 ? 'M44 SMG' : 'F      S', s > 0 ? 0.06 : 0.04, s > 0 ? 0.02 : -0.045, s > 0 ? 0.082 : 0.062, s * 0.0313, s);
      }
      box(0.062, 0.02, 0.002, park, 0.14, 0.049, 0.0335); pin(0.002, 0.004, bare, 0.112, 0.058, 0.033); pin(0.002, 0.004, bare, 0.168, 0.058, 0.033);
      tube(0.0295, 0.016, blued, 0.254, 0.054, 0); knurl(0.0296, 0.014, 28, park, 0.254, 0.054, 0);
      for (let i = 0; i < 7; i++) box(0.0016, 0.0022, 0.03, bore, 0.014 - i * 0.001, -0.02 - i * 0.012, 0, 0.1);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) box(0.028, 0.0028, 0.002, park, 0.14 + i * 0.008, -0.035 - i * 0.045, s * 0.0153, -0.18);
      for (let i = 0; i < 6; i++) box(0.0025, 0.012, 0.071, bore, -0.3035, -0.005 + i * 0.016, 0);
      put(new THREE.TorusGeometry(0.009, 0.0019, 8, 18), bare, 0.36, 0.022, -0.012);
      muzzle = 0.42;
    } else if (type === 'shotgun') {
      // Old side-by-side: case-hardened action, walnut that has seen weather.
      const walnut = L.wood('#5e3520'), cased = L.cased();
      for (const z of [-0.0245, 0.0245]) {
        tube(0.0235, 0.56, blued, 0.36, 0.065, z, 0.022);
        disc(0.0175, bore, 0.6402, 0.065, z, 1);
        box(0.5, 0.0022, 0.003, wear, 0.37, 0.0864, z * 0.9);
      }
      box(0.54, 0.008, 0.014, blued, 0.36, 0.0885, 0);
      put(new THREE.SphereGeometry(0.0036, 14, 10), brass, 0.625, 0.0955, 0);
      box(0.4, 0.012, 0.012, blued, 0.44, 0.043, 0);
      prof([[0.085, 0.018], [0.085, 0.092], [0.0, 0.092], [-0.042, 0.086], [-0.062, 0.062], [-0.066, 0.03], [-0.02, 0.004], [0.05, 0.004]], 0.068, cased);
      pin(0.008, 0.072, bare, 0.078, 0.022, 0);
      box(0.046, 0.008, 0.016, blued, -0.032, 0.0945, 0.006, 0, -0.3);
      box(0.012, 0.006, 0.008, bare, -0.056, 0.086, 0);
      prof([[0.1, 0.048], [0.33, 0.048], ['q', 0.35, 0.04, 0.342, 0.024], [0.13, 0.016], ['q', 0.097, 0.022, 0.1, 0.048]], 0.062, walnut);
      box(0.04, 0.01, 0.04, cased, 0.15, 0.018, 0);
      prof([[-0.05, 0.085], [-0.14, 0.068], [-0.37, 0.055], [-0.385, 0.05], [-0.392, -0.06], [-0.38, -0.075], ['q', -0.26, -0.05, -0.12, -0.026], ['q', -0.085, -0.03, -0.07, -0.1], [-0.025, -0.108], ['q', -0.022, -0.06, -0.01, -0.03], [0.0, 0.004], [-0.05, 0.02]], 0.05, walnut);
      box(0.016, 0.142, 0.056, rubber, -0.398, -0.008, 0, -0.05);
      box(0.003, 0.142, 0.057, white, -0.389, -0.008, 0, -0.05);
      box(0.04, 0.006, 0.03, blued, -0.048, -0.106, 0, 0.12);
      for (const s of [-1, 1]) {
        box(0.044, 0.058, 0.002, L.checker('#5e3520'), -0.04, -0.056, s * 0.0262, -0.3);
        screw(-0.03, 0.045, s * 0.0352);
        screw(0.05, 0.03, s * 0.0352);
      }
      put(new THREE.TorusGeometry(0.026, 0.004, 12, 28, Math.PI), cased, 0.018, 0.004, 0, 0, 0, Math.PI);
      for (const x of [0.012, 0.028]) box(0.005, 0.024, 0.006, bare, x, -0.006, 0, 0.25);
      put(new THREE.TorusGeometry(0.01, 0.002, 10, 24), bare, -0.3, -0.068, 0);
      put(new THREE.TorusGeometry(0.01, 0.002, 10, 24), bare, 0.28, 0.031, 0);
      // Side locks with a scroll border, checkered fore-end, ribs between the barrels, bead-blasted muzzle band, two shells in a cuff on the stock.
      for (const s of [-1, 1]) {
        put(new THREE.TorusGeometry(0.019, 0.0009, 6, 32), brass, 0.012, 0.05, s * 0.0346, 0, 0, 0).scale.set(1.9, 1, 1);
        put(new THREE.TorusGeometry(0.0085, 0.0008, 6, 22), wear, 0.03, 0.05, s * 0.0346); put(new THREE.TorusGeometry(0.0055, 0.0008, 6, 18), wear, 0.008, 0.053, s * 0.0346); put(new THREE.TorusGeometry(0.004, 0.0007, 6, 16), wear, -0.008, 0.049, s * 0.0346);
        mark('DE WAIN & ZN', 0.05, 0.05, 0.072, s * 0.0341, s);
        box(0.11, 0.018, 0.0018, L.checker('#5e3520'), 0.22, 0.034, s * 0.0312);
        ring(0.0226, 0.0011, wear, 0.632, 0.065, s * 0.0245);
      }
      const cuff = L.leather('#3d2718');
      box(0.1, 0.1, 0.056, cuff, -0.215, 0.008, 0, 0.06);
      for (let i = 0; i < 4; i++) {
        const x = -0.248 + i * 0.022;
        put(ringCyl(kit, 0.0092, 0.0092, 0.042, 18, T), L.paint('#8e2a1e', '#3a201a', 0.55), x, 0.022, 0.034); put(ringCyl(kit, 0.0097, 0.0097, 0.012, 18, T), brass, x, -0.002, 0.034);
        box(0.0215, 0.02, 0.006, cuff, x, 0.013, 0.041);
      }
      for (let i = 0; i < 5; i++) box(0.0012, 0.005, 0.004, L.cloth('#cbb68a'), -0.262 + i * 0.022, 0.013, 0.0432);
      for (let i = 0; i < 14; i++) box(0.0014, 0.0014, 0.013, bore, 0.12 + i * 0.036, 0.0926, 0);
      muzzle = 0.66;
    } else if (type === 'ar') {
      // Plain service carbine: anodised upper and lower on a long top rail, tan vented handguard, brake.
      const anod = L.metal('#2a2c2e', 0.6, 0.45), tan = L.paint('#7d6c4c', '#2a2824', 0.7), furn = L.grip('#2a2926');
      // Upper receiver, then the lower with its magwell.
      prof([[-0.095, 0.04], [0.17, 0.04], [0.17, 0.092], [-0.085, 0.092], [-0.095, 0.084]], 0.05, anod);
      prof([[-0.085, 0.042], [0.155, 0.042], [0.155, 0.012], [0.15, -0.006], [0.088, -0.006], [0.07, 0.006], [-0.03, 0.006], [-0.075, 0.02], [-0.088, 0.032]], 0.046, anod);
      box(0.07, 0.03, 0.05, anod, 0.122, -0.012, 0);
      box(0.064, 0.004, 0.044, bore, 0.122, -0.027, 0);
      // Long top rail with its cross slots, carried on over the handguard.
      box(0.52, 0.012, 0.024, anod, 0.17, 0.098, 0);
      for (let i = 0; i < 40; i++) box(0.005, 0.0035, 0.0245, bore, -0.075 + i * 0.0128, 0.1025, 0);
      // Ejection port and dust cover on the right, forward assist behind, charging handle at the back.
      box(0.06, 0.018, 0.003, bore, 0.07, 0.068, 0.0252);
      box(0.064, 0.02, 0.002, L.metal('#3a3b3a', 0.5, 0.5), 0.07, 0.054, 0.0258);
      put(kit.cyl(0.0085, 0.0085, 0.02, 10, T), anod, -0.045, 0.074, 0.03, 0.5, 0, 0);
      box(0.03, 0.009, 0.036, anod, -0.105, 0.088, 0);
      box(0.012, 0.008, 0.016, anod, -0.112, 0.088, -0.022);
      // Handguard: eight-sided, tan, rows of vents, a barrel nut where it meets the receiver.
      tube(0.028, 0.27, tan, 0.305, 0.066, 0, 0.028, 8);
      ring(0.0285, 0.003, anod, 0.172, 0.066);
      ring(0.0285, 0.003, anod, 0.438, 0.066);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
        box(0.024, 0.008, 0.003, bore, 0.21 + i * 0.038, 0.074, s * 0.0262);
        box(0.024, 0.008, 0.003, bore, 0.21 + i * 0.038, 0.056, s * 0.0262);
      }
      for (let i = 0; i < 5; i++) box(0.022, 0.003, 0.012, bore, 0.23 + i * 0.045, 0.0385, 0);
      // Barrel, gas block, and a slotted muzzle brake.
      tube(0.0095, 0.2, blued, 0.54, 0.066, 0);
      box(0.022, 0.026, 0.022, blued, 0.462, 0.072, 0);
      tube(0.0135, 0.052, blued, 0.666, 0.066, 0);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) box(0.008, 0.01, 0.003, bore, 0.652 + i * 0.014, 0.068, s * 0.0128);
      for (let i = 0; i < 3; i++) box(0.008, 0.003, 0.012, bore, 0.652 + i * 0.014, 0.0795, 0);
      ring(0.0136, 0.0016, wear, 0.692, 0.066);
      disc(0.0065, bore, 0.6925, 0.066, 0, 1);
      // Iron sights on the rail: hooded post up front, flip-up peep at the back. The eye sits in the ring.
      box(0.022, 0.008, 0.026, anod, 0.405, 0.108, 0);
      box(0.012, 0.012, 0.012, anod, 0.405, 0.117, 0);
      box(0.003, 0.012, 0.003, blued, 0.405, 0.127, 0);
      ring(0.0145, 0.0026, anod, 0.405, 0.13, 0, Math.PI * 1.3);
      for (const s of [-1, 1]) box(0.008, 0.022, 0.004, anod, 0.405, 0.122, s * 0.0125);
      box(0.026, 0.008, 0.026, anod, -0.05, 0.108, 0);
      box(0.012, 0.012, 0.01, anod, -0.05, 0.117, 0);
      ring(0.0105, 0.0035, anod, -0.05, 0.13);
      for (const s of [-1, 1]) box(0.012, 0.028, 0.004, anod, -0.05, 0.125, s * 0.016);
      // Curved thirty-round magazine with ribs and a floor plate.
      prof([[0.094, -0.004], [0.15, -0.004], ['q', 0.156, -0.11, 0.196, -0.2], [0.146, -0.214], ['q', 0.11, -0.11, 0.094, -0.004]], 0.03, L.metal('#33332f', 0.62, 0.4));
      for (const k of [0.25, 0.5, 0.72]) for (const s of [-1, 1]) {
        const y = -0.004 - k * 0.2, x = 0.122 + k * k * 0.05;
        box(0.03, 0.006, 0.002, park, x, y, s * 0.0152, -0.18 - k * 0.35);
      }
      box(0.058, 0.01, 0.036, furn, 0.172, -0.212, 0, 0.28);
      // Pistol grip, trigger and guard.
      prof([[-0.004, 0.006], [0.03, 0.006], ['q', 0.018, -0.05, 0.012, -0.06], ['q', 0.022, -0.075, 0.006, -0.088], ['q', 0.012, -0.1, -0.002, -0.118], [-0.052, -0.124], ['q', -0.046, -0.07, -0.04, 0.006]], 0.034, furn);
      box(0.054, 0.008, 0.036, furn, -0.026, -0.123, 0, -0.1);
      put(new THREE.TorusGeometry(0.024, 0.0035, 6, 14, Math.PI), anod, 0.058, 0.004, 0, 0, 0, Math.PI);
      box(0.006, 0.024, 0.007, bare, 0.052, -0.006, 0, 0.3);
      // Selector and mag release on the left, pins through the lower.
      box(0.014, 0.006, 0.004, bare, -0.02, 0.03, -0.0255, 0.3);
      disc(0.0022, white, -0.034, 0.038, -0.0252, -1, 'z');
      disc(0.0022, L.plain(0x8e2a1a, 0.6), -0.012, 0.04, -0.0252, -1, 'z');
      for (const s of [-1, 1]) for (const x of [-0.06, 0.13]) disc(0.0034, bare, x, 0.032, s * 0.0242, s, 'z');
      put(kit.cyl(0.006, 0.006, 0.006, 10, T), bare, 0.16, 0.018, 0.026, Math.PI / 2, 0, 0);
      // Buffer tube and a six-position stock with a rubber pad.
      tube(0.015, 0.22, anod, -0.2, 0.07, 0);
      ring(0.0155, 0.003, bare, -0.1, 0.07);
      prof([[-0.2, 0.09], [-0.392, 0.09], [-0.4, 0.084], [-0.4, -0.03], [-0.388, -0.036], ['q', -0.3, 0.0, -0.22, 0.045], [-0.2, 0.05]], 0.044, furn);
      box(0.014, 0.13, 0.046, rubber, -0.406, 0.028, 0);
      box(0.03, 0.006, 0.046, bore, -0.33, 0.075, 0);
      put(new THREE.TorusGeometry(0.01, 0.002, 5, 12), bare, -0.36, -0.024, 0);
      for (const s of [-1, 1]) box(0.24, 0.0022, 0.002, wear, 0.04, 0.0915, s * 0.0242);
      // Lettering, bolt catch, brass showing at the magazine, a flashlight on the rail, a sling loop, grip ridges, the gas tube.
      mark('CAL 5.56  M7', 0.06, 0.02, 0.022, -0.0232, -1); mark('SEMI  AUTO', 0.036, -0.018, 0.0455, -0.0252, -1); mark('KNOL ARMS', 0.055, 0.02, 0.022, 0.0232, 1);
      box(0.008, 0.024, 0.004, bare, 0.086, 0.03, -0.025); box(0.012, 0.009, 0.005, anod, 0.086, 0.036, -0.026);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) disc(0.0028, brass, 0.128 + i * 0.006, -0.045 - i * 0.045, s * 0.0153, s, 'z');
      for (let i = 0; i < 8; i++) box(0.0018, 0.0024, 0.024, bore, 0.0175 - i * 0.0012, -0.02 - i * 0.011, 0, 0.1);
      box(0.045, 0.012, 0.012, anod, 0.37, 0.066, -0.033); tube(0.011, 0.075, anod, 0.385, 0.066, -0.047); tube(0.0145, 0.022, anod, 0.43, 0.066, -0.047, 0.0155);
      knurl(0.0112, 0.03, 20, blued, 0.37, 0.066, -0.047); disc(0.0125, L.glass(0x9fb0a8), 0.4412, 0.066, -0.047, 1); tube(0.008, 0.006, rubber, 0.345, 0.066, -0.047);
      rod([0.44, 0.083, 0], [0.47, 0.083, 0], 0.0035, bare);
      put(new THREE.TorusGeometry(0.009, 0.0018, 8, 18), bare, -0.105, 0.056, 0);
      for (let i = 0; i < 6; i++) box(0.0025, 0.01, 0.047, bore, -0.4132, -0.02 + i * 0.019, 0);
      for (const s of [-1, 1]) { box(0.1, 0.004, 0.002, bore, -0.32, 0.052, s * 0.0222, 0.18); box(0.13, 0.004, 0.002, bore, -0.31, 0.034, s * 0.0222, 0.24); }
      muzzle = 0.69;
    } else if (type === 'rifle') {
      // Bolt-action hunting rifle with a proper scope in rings.
      const walnut = L.wood('#56392a'), scope = L.metal('#202124', 0.5, 0.45);
      tube(0.0165, 0.6, blued, 0.5, 0.062, 0, 0.012);
      ring(0.0122, 0.0016, wear, 0.799, 0.062);
      disc(0.006, bore, 0.8003, 0.062, 0, 1);
      tube(0.024, 0.3, L.metal('#33363a', 0.42, 0.6), 0.075, 0.064, 0);
      tube(0.02, 0.03, blued, -0.09, 0.064, 0, 0.024);
      box(0.07, 0.02, 0.004, bore, 0.08, 0.072, 0.0228);
      box(0.06, 0.011, 0.003, bare, 0.08, 0.072, 0.0242);
      rod([-0.03, 0.07, 0.018], [-0.044, 0.046, 0.062], 0.0055, bare);
      put(new THREE.SphereGeometry(0.012, 24, 16), blued, -0.047, 0.042, 0.066);
      prof([[0.53, 0.046], [0.24, 0.046], [0.22, 0.058], [-0.07, 0.058], [-0.1, 0.05], [-0.15, 0.035], ['q', -0.2, 0.07, -0.25, 0.078], [-0.43, 0.074], [-0.445, 0.068], [-0.455, -0.09], [-0.44, -0.102], ['q', -0.3, -0.07, -0.16, -0.042], ['q', -0.11, -0.035, -0.085, -0.06], [-0.07, -0.105], [-0.03, -0.112], ['q', -0.02, -0.06, -0.012, -0.02], [0.0, 0.005], [0.12, 0.004], ['q', 0.2, 0.004, 0.3, 0.022], [0.52, 0.03], ['q', 0.535, 0.034, 0.53, 0.046]], 0.052, walnut);
      box(0.022, 0.02, 0.054, L.wood('#211914'), 0.534, 0.038, 0);
      box(0.02, 0.172, 0.056, L.grip('#3b2219', 0.9), -0.462, -0.015, 0, -0.04);
      box(0.13, 0.006, 0.03, blued, 0.06, 0.002, 0);
      put(new THREE.TorusGeometry(0.024, 0.004, 12, 28, Math.PI), blued, 0.02, 0.002, 0, 0, 0, Math.PI);
      box(0.006, 0.024, 0.007, bare, 0.016, -0.008, 0, 0.3);
      for (const [x, y] of [[-0.33, -0.088], [0.42, 0.02]]) {
        put(new THREE.CylinderGeometry(0.004, 0.004, 0.012, 16), bare, x, y - 0.004, 0);
        put(new THREE.TorusGeometry(0.011, 0.0022, 10, 24), bare, x, y - 0.016, 0);
      }
      // Scope: tube, saddle with turrets, bells and dark glass.
      tube(0.0165, 0.25, scope, 0.075, 0.14, 0);
      tube(0.021, 0.05, scope, 0.075, 0.14, 0);
      put(ringCyl(kit, 0.012, 0.012, 0.022, 28, T), scope, 0.075, 0.172, 0);
      put(ringCyl(kit, 0.0135, 0.0135, 0.011, 32, T), L.grip('#1c1c1c', 0.6), 0.075, 0.188, 0);
      put(ringCyl(kit, 0.011, 0.011, 0.02, 28, T), scope, 0.075, 0.14, 0.03, Math.PI / 2, 0, 0);
      tube(0.0165, 0.04, scope, 0.22, 0.14, 0, 0.027);
      tube(0.027, 0.06, scope, 0.27, 0.14, 0);
      ring(0.026, 0.0022, wear, 0.3, 0.14);
      disc(0.023, L.glass(0x16262c), 0.3004, 0.14, 0, 1);
      tube(0.022, 0.035, scope, -0.0675, 0.14, 0, 0.0165);
      tube(0.023, 0.05, scope, -0.11, 0.14, 0);
      ring(0.0225, 0.004, rubber, -0.135, 0.14);
      disc(0.018, L.glass(0x101a1e), -0.1356, 0.14, 0, -1);
      for (const x of [0.0, 0.15]) {
        ring(0.0185, 0.0045, scope, x, 0.14);
        box(0.018, 0.032, 0.022, scope, x, 0.106, 0);
        for (const s of [-1, 1]) pin(0.0028, 0.006, bare, x, 0.14, s * 0.0235);
      }
      for (const s of [-1, 1]) box(0.2, 0.0022, 0.002, wear, 0.08, 0.0855, s * 0.009);
      // Checkered wrist and fore-end, action screws, marks, knurled turrets with their index, bolt flutes, a leather sling hanging slack.
      for (const s of [-1, 1]) {
        box(0.05, 0.05, 0.0018, L.checker('#56392a'), -0.052, -0.052, s * 0.0262, -0.25); box(0.15, 0.018, 0.0018, L.checker('#56392a'), 0.4, 0.036, s * 0.0262);
        mark(s > 0 ? 'KAL .308' : 'No 1187', 0.055, 0.18, 0.064, s * 0.0232, s); screw(0.1, 0.028, s * 0.0264);
        for (const x of [0.0, 0.15]) screw(x, 0.113, s * 0.0112);
      }
      put(ringCyl(kit, 0.0138, 0.0138, 0.002, 28, T), wear, 0.075, 0.1945, 0);
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; put(new THREE.BoxGeometry(0.0014, 0.009, 0.0014), scope, 0.075 + Math.cos(a) * 0.0136, 0.188, Math.sin(a) * 0.0136, 0, -a, 0); }
      box(0.0014, 0.004, 0.0014, white, 0.075, 0.1795, 0.0125); knurl(0.0232, 0.022, 26, rubber, -0.112, 0.14, 0);
      ring(0.0172, 0.0012, wear, 0.052, 0.14); ring(0.0172, 0.0012, wear, 0.098, 0.14); mark('4x32', 0.03, 0.02, 0.14, 0.0166, 1);
      const hang = new THREE.CatmullRomCurve3([[-0.33, -0.11], [-0.22, -0.158], [0.03, -0.175], [0.28, -0.1], [0.42, -0.014]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
      const strap = put(new THREE.TubeGeometry(hang, 48, 0.0085, 8), L.leather('#4a2e1c'), 0, 0, 0); strap.scale.z = 1; // rounded leather, thin enough to read as a strap from the side
      for (const t of [0.12, 0.86]) { const q = hang.getPoint(t); put(new THREE.TorusGeometry(0.011, 0.0018, 8, 18), brass, q.x, q.y, 0, 0, Math.PI / 2, 0); }
      muzzle = 0.8;
    } else if (type === 'launcher') {
      // Recoilless tube in chipped olive paint, flip-up sights, stencilled round.
      const olive = L.paint('#4c5433', '#2a2824', 0.75), steel = L.metal('#2a2b2a', 0.6, 0.5);
      tube(0.086, 0.74, olive, 0.1, 0.07, 0, 0.086, 20);
      tube(0.11, 0.13, steel, -0.335, 0.07, 0, 0.086, 20);
      disc(0.1, bore, -0.4006, 0.07, 0, -1);
      ring(0.104, 0.006, steel, -0.4, 0.07);
      tube(0.093, 0.03, steel, 0.46, 0.07, 0, 0.093, 20);
      // The round: olive body, tan nose, steel fuse.
      const head = (pts, m) => put(lathe(kit, pts, T, 40), m, 0, 0.07, 0, 0, 0, -Math.PI / 2);
      head([[0.0, 0.47], [0.058, 0.47], [0.06, 0.5], [0.074, 0.53], [0.072, 0.556]], L.paint('#59603c', '#2a2824', 0.7));
      head([[0.072, 0.556], [0.055, 0.58], [0.03, 0.6], [0.012, 0.612], [0.0, 0.613]], L.paint('#9a8a62', '#3a362e', 0.7));
      tube(0.006, 0.016, bare, 0.618, 0.07, 0, 0.004);
      tube(0.0868, 0.014, L.paint('#b8952e', '#2a2824', 0.7), 0.38, 0.07, 0, 0.0868, 20);
      for (const x of [-0.17, 0.2]) {
        tube(0.0895, 0.02, steel, x, 0.07, 0, 0.0895, 20);
        box(0.02, 0.012, 0.014, steel, x, 0.07, -0.094);
        pin(0.003, 0.03, bare, x, 0.07, -0.098);
      }
      const decal = new THREE.MeshStandardMaterial({ map: kit.texture(stencil('HEAT 84 MM', '#d9c690')), transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      for (const s of [-1, 1]) put(new THREE.PlaneGeometry(0.2, 0.05), decal, 0.04, 0.07, s * 0.0866, 0, s > 0 ? 0 : Math.PI, 0);
      box(0.1, 0.02, 0.04, steel, 0.0, -0.012, 0);
      prof([[-0.035, -0.012], [0.03, -0.012], ['q', 0.02, -0.06, 0.012, -0.13], [-0.035, -0.138], ['q', -0.036, -0.07, -0.035, -0.012]], 0.044, poly);
      put(new THREE.TorusGeometry(0.022, 0.0042, 12, 28, Math.PI), steel, 0.054, -0.022, 0, 0, 0, Math.PI);
      box(0.006, 0.024, 0.007, bare, 0.048, -0.032, 0, 0.3);
      box(0.05, 0.02, 0.035, steel, 0.24, -0.01, 0);
      put(ringCyl(kit, 0.019, 0.021, 0.11, 24, T), poly, 0.24, -0.068, 0);
      box(0.15, 0.03, 0.07, rubber, -0.16, -0.012, 0);
      // Flip-up sights on the top line: aperture at the back, post with ears in front.
      box(0.03, 0.012, 0.032, steel, 0.0, 0.161, 0);
      for (const s of [-1, 1]) box(0.006, 0.058, 0.004, steel, 0.0, 0.19, s * 0.012);
      ring(0.0075, 0.0026, steel, 0.0, 0.205);
      box(0.004, 0.004, 0.028, steel, 0.0, 0.2155, 0);
      box(0.03, 0.012, 0.032, steel, 0.3, 0.161, 0);
      box(0.004, 0.04, 0.004, steel, 0.3, 0.185, 0);
      for (const s of [-1, 1]) box(0.006, 0.05, 0.004, steel, 0.3, 0.19, s * 0.013);
      put(new THREE.TorusGeometry(0.014, 0.0025, 10, 24), bare, -0.24, -0.02, 0);
      // Bolted clamps, venturi ribs, a carry handle on the off side, a warning by the back blast, a canvas sling, the round's fins and lugs.
      for (const x of [-0.17, 0.2]) for (const s of [-1, 1]) for (const e of [-1, 1]) { const a = 0.9 * s + (e > 0 ? 0 : Math.PI); put(new THREE.CylinderGeometry(0.004, 0.0045, 0.004, 6), bare, x, 0.07 + Math.cos(a) * 0.09, Math.sin(a) * 0.09, a, 0, 0); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; put(new THREE.BoxGeometry(0.11, 0.006, 0.005), steel, -0.335, 0.07 + Math.cos(a) * 0.1, Math.sin(a) * 0.1, -a, 0, 0); }
      for (const s of [-1, 1]) { mark('BACK BLAST', 0.13, -0.07, 0.105, s * 0.083, s, '#c8402a'); mark('LOT 7-44', 0.08, 0.27, 0.07, s * 0.0868, s, '#d9c690'); }
      const web = new THREE.CatmullRomCurve3([[-0.24, -0.032], [-0.13, -0.12], [0.1, -0.175], [0.3, -0.11], [0.38, -0.018]].map(([x, y]) => new THREE.Vector3(x, y, 0.0)));
      put(new THREE.TubeGeometry(web, 44, 0.009, 8), L.cloth('#5c5a3c'), 0, 0, 0);
      put(new THREE.TorusGeometry(0.012, 0.0024, 8, 20), bare, 0.38, -0.012, 0);
      for (let i = 0; i < 6; i++) put(ringCyl(kit, 0.0225, 0.0225, 0.004, 24, T), rubber, 0.24, -0.03 - i * 0.014, 0);
      for (let i = 0; i < 7; i++) box(0.0024, 0.003, 0.034, bore, 0.021 - i * 0.0016, -0.035 - i * 0.013, 0, 0.15);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; put(new THREE.BoxGeometry(0.022, 0.006, 0.008), steel, 0.488, 0.07 + Math.cos(a) * 0.06, Math.sin(a) * 0.06, -a, 0, 0); }
      muzzle = 0.6;
    } else {
      // Ray gun: a brass and bakelite contraption with a coil, a dial and a cell under the barrel.
      const copper = L.metal('#9a5a36', 0.36, 0.85), bakelite = L.std('bakelite', { map: L.tex('wood#4a2216', PAINT.wood('#4a2216')), roughness: 0.38, metalness: 0, envMapIntensity: 0.7 });
      const lime = kit.glow(0xc6ff4f);
      put(lathe(kit, [[0.0, -0.13], [0.03, -0.125], [0.048, -0.1], [0.056, -0.06], [0.056, 0.0], [0.05, 0.06], [0.036, 0.1], [0.026, 0.14]], T, 44), brass, 0, 0.06, 0, 0, 0, -Math.PI / 2);
      for (const x of [-0.06, 0.03]) ring(x < 0 ? 0.057 : 0.052, 0.004, copper, x, 0.06);
      tube(0.017, 0.33, L.metal('#6f706c', 0.4, 0.7), 0.3, 0.06, 0);
      const turns = 10, helix = [];
      for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * turns * TAU; helix.push(new THREE.Vector3(0.15 + t * 0.18, 0.06 + Math.cos(a) * 0.025, Math.sin(a) * 0.025)); }
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 240, 0.0042, 8), copper, 0, 0, 0);
      for (const x of [0.145, 0.335]) tube(0.031, 0.012, brass, x, 0.06, 0);
      [0.05, 0.044, 0.038].forEach((r, i) => tube(r, 0.006, copper, 0.375 + i * 0.026, 0.06, 0, r, 18));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.4;
        rod([0.44, 0.06 + Math.cos(a) * 0.028, Math.sin(a) * 0.028], [0.505, 0.06 + Math.cos(a) * 0.012, Math.sin(a) * 0.012], 0.0022, brass);
      }
      put(new THREE.SphereGeometry(0.016, 24, 18), lime, 0.5, 0.06, 0);
      // Power cell under the barrel: glass, a lit filament, brass caps and clips.
      const glass = new THREE.MeshStandardMaterial({ color: 0xcfe0c4, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.32, envMap: L.env, envMapIntensity: 1.2, depthWrite: false });
      tube(0.003, 0.1, lime, 0.23, 0.014, 0);
      tube(0.017, 0.11, glass, 0.23, 0.014, 0);
      for (const x of [0.17, 0.29]) tube(0.02, 0.014, brass, x, 0.014, 0);
      for (const x of [0.2, 0.26]) box(0.008, 0.03, 0.03, brass, x, 0.035, 0);
      // Top strap carries the sights: notch at the back, blade up front.
      box(0.22, 0.008, 0.012, brass, 0.02, 0.118, 0);
      for (const x of [-0.06, 0.1]) box(0.008, 0.02, 0.008, brass, x, 0.104, 0);
      for (const s of [-1, 1]) box(0.01, 0.012, 0.005, brass, -0.085, 0.128, s * 0.005);
      box(0.012, 0.008, 0.003, brass, 0.125, 0.126, 0);
      put(ringCyl(kit, 0.022, 0.022, 0.012, 32, T), brass, -0.035, 0.065, -0.054, Math.PI / 2, 0, 0);
      put(new THREE.CircleGeometry(0.0185, 36), new THREE.MeshStandardMaterial({ map: kit.texture(dial()), roughness: 0.4, envMap: L.env, envMapIntensity: 0.6 }), -0.035, 0.065, -0.0605, 0, Math.PI, 0);
      prof([[0.0, 0.02], [0.03, 0.02], ['q', 0.018, -0.04, 0.022, -0.06], ['q', 0.008, -0.07, 0.014, -0.085], ['q', 0.0, -0.1, 0.004, -0.115], [-0.05, -0.122], ['q', -0.045, -0.06, -0.035, 0.02]], 0.042, bakelite);
      box(0.056, 0.008, 0.044, brass, -0.023, -0.12, 0, -0.12);
      put(new THREE.TorusGeometry(0.025, 0.004, 12, 28, Math.PI), brass, 0.048, 0.018, 0, 0, 0, Math.PI);
      box(0.006, 0.026, 0.007, brass, 0.04, 0.008, 0, 0.35);
      const wire = L.cloth('#5a2b1e');
      for (const s of [-1, 1]) {
        const path = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.07, 0.02, s * 0.03), new THREE.Vector3(0.02, -0.01, s * 0.045), new THREE.Vector3(0.12, 0.0, s * 0.03), new THREE.Vector3(0.165, 0.014, s * 0.012)]);
        put(new THREE.TubeGeometry(path, 28, 0.0035, 8), wire, 0, 0, 0);
        for (const x of [-0.1, -0.02, 0.07]) pin(0.004, 0.003, brass, x, 0.06, s * (x < 0 ? 0.0555 : 0.05));
      }
      // Rivets round the bands, cooling fins behind the coil, glowing slits in the shell, a knurled tuning knob, screwed grip plates.
      for (const [x, r] of [[-0.06, 0.0575], [0.03, 0.0525]]) for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; put(new THREE.SphereGeometry(0.0024, 8, 6), brass, x, 0.06 + Math.cos(a) * (r + 0.003), Math.sin(a) * (r + 0.003)); }
      for (let i = 0; i < 4; i++) ring(0.036 - i * 0.0028, 0.0022, copper, 0.098 + i * 0.011, 0.06);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(0.018, 0.0028, 0.003, lime, -0.012, 0.078 - i * 0.0085, s * 0.0545);
      tube(0.013, 0.014, bakelite, -0.139, 0.06, 0); knurl(0.0132, 0.012, 18, brass, -0.139, 0.06, 0); put(new THREE.SphereGeometry(0.005, 12, 8), lime, -0.148, 0.06, 0);
      for (const s of [-1, 1]) { screw(-0.008, 0.0, s * 0.0215, brass); screw(-0.03, -0.1, s * 0.0215, brass); }
      for (let i = 0; i < 3; i++) ring(0.0178, 0.0009, brass, 0.205 + i * 0.025, 0.014);
      muzzle = 0.52;
    }
    // Tiny tilt so parts from different makers never sit quite square.
    g.children.forEach((m) => { if (m.geometry && m.geometry.userData.rbox) m.rotation.y += jit(0.006); });
    finish(kit, g);
    g.userData.muzzle = muzzle;
    g.userData.height = 0.06;
    // Where the eye lines up when aiming.
    g.userData.sight = { pistol: 0.112, smg: 0.136, ar: 0.13, shotgun: 0.096, rifle: 0.14, launcher: 0.205, ray: 0.13 }[type];
    return g;
  }

  // ---------- fighters ----------

  // Four rival scavengers (two cuts of jacket, see src/body.js). Each entry says what they wear;
  // team colour is the jacket and the band.
  const OUTFIT = [
    {
      jacket: '#a5532f', trousers: '#4a4634', lining: '#5a3f2b', boots: '#4a3424', gloves: '#8a6a48', skin: '#b98466',
      torso: [[0.19, -0.115], [0.212, -0.1], [0.21, -0.04], [0.197, 0.06], [0.193, 0.16], [0.206, 0.28], [0.216, 0.4], [0.21, 0.48], [0.19, 0.545], [0.14, 0.595], [0.085, 0.625], [0.07, 0.64]],
    },
    {
      jacket: '#2f746c', trousers: '#3d4044', lining: '#2a2c2c', boots: '#2e2925', gloves: '#3a3833', skin: '#8d5e45',
      torso: [[0.2, -0.215], [0.224, -0.2], [0.218, -0.08], [0.203, 0.06], [0.198, 0.16], [0.21, 0.28], [0.22, 0.4], [0.214, 0.48], [0.194, 0.545], [0.145, 0.595], [0.095, 0.625], [0.085, 0.66]],
    },
    {
      jacket: '#6c4aa4', trousers: '#34383a', lining: '#3a2a4a', boots: '#3a3030', gloves: '#5a4a68', skin: '#d2a07c',
      torso: [[0.19, -0.115], [0.208, -0.1], [0.206, -0.04], [0.195, 0.06], [0.19, 0.16], [0.202, 0.28], [0.21, 0.4], [0.204, 0.48], [0.186, 0.545], [0.138, 0.595], [0.083, 0.625], [0.07, 0.64]],
    },
    {
      jacket: '#b09a28', trousers: '#4a3f30', lining: '#3a3220', boots: '#3a2c20', gloves: '#6a5a30', skin: '#6b4632',
      torso: [[0.2, -0.215], [0.22, -0.2], [0.214, -0.08], [0.2, 0.06], [0.196, 0.16], [0.208, 0.28], [0.217, 0.4], [0.211, 0.48], [0.192, 0.545], [0.143, 0.595], [0.093, 0.625], [0.083, 0.66]],
    },
  ];

  // A figure about 1.85 m tall, facing +x: one smooth skinned body (src/body.js) posed from
  // RH.skeleton, holding the same weapon models as before.
  // Returns { root, body, bones, hold, guns, shadow, type, dead, equip(type), pose(p, dt, floor),
  // hit(dx, dy, dmg, head), die(dx, dy), revive() }.
  // rack (optional): { take(type), give(type, gun) }, where its guns come from and go back to (src/view.js).
  function fighter(kit, id, kind, rack) {
    return RH.body.fighter(kit, id, { look: look(kit), outfit: OUTFIT[id], team: TEAM[id], weapon: rack ? (k, type) => rack.take(type) : weapon, stow: rack ? rack.give : null, kind });
  }

  // Finishes for the first-person arms, so they match the fighter's own jacket and gloves.
  function armLook(kit, id) {
    const L = look(kit), THREE = kit.THREE, team = TEAM[id], fit = OUTFIT[id];
    const glowOf = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();
    return {
      sleeve: L.cloth(fit.jacket, glowOf(team.dark, 0.18)),
      band: L.cloth('#' + new THREE.Color(team.main).multiplyScalar(0.86).getHexString(), glowOf(team.main, 0.08)),
      glove: L.leather(fit.gloves),
    };
  }

  // Name plate that hides behind walls like anything else.
  function label(kit, text, color) {
    const { THREE } = kit;
    const c = RH.art.canvas(256, 64), g = c.getContext('2d');
    g.font = `800 40px ${RH.STENCIL}`;
    const w = Math.min(248, g.measureText(text).width + 30);
    g.fillStyle = 'rgba(16,14,13,.82)';
    g.fillRect(128 - w / 2, 8, w, 48);
    g.fillStyle = color || '#f1e8cc';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 35, 236);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.texture(c), transparent: true, depthWrite: false }));
    s.scale.set(1.0, 0.25, 1);
    return s;
  }

  // A dented old first-aid tin: enamel worn through at the corners, a lid lip, a wire handle.
  function medkit(kit) {
    const { THREE } = kit;
    const L = look(kit);
    const g = new THREE.Group();
    const rect = (w, h, r) => [[-w / 2 + r, -h / 2], [w / 2 - r, -h / 2], ['q', w / 2, -h / 2, w / 2, -h / 2 + r], [w / 2, h / 2 - r], ['q', w / 2, h / 2, w / 2 - r, h / 2], [-w / 2 + r, h / 2], ['q', -w / 2, h / 2, -w / 2, h / 2 - r], [-w / 2, -h / 2 + r], ['q', -w / 2, -h / 2, -w / 2 + r, -h / 2]];
    // Face UVs span the tin so the painted cross sits in the middle.
    const body = profile(kit, rect(0.33, 0.23, 0.026), 0.14, 1, 0.008);
    const uv = body.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.36 + 0.5, uv.getY(i) / 0.36 + 0.5);
    const faceTex = kit.texture(tinFace());
    const face = L.std('tinface', { map: faceTex, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.5, emissive: 0x140806 });
    const enamel = L.paint('#d6cfb8', '#4a4640', 0.5);
    g.add(new THREE.Mesh(body, [face, enamel]));
    const lip = new THREE.Mesh(profile(kit, rect(0.346, 0.158, 0.012), 0.012, 0.12, 0.003), [enamel, L.worn(enamel)]);
    lip.rotation.x = -Math.PI / 2;
    lip.position.y = 0.07;
    g.add(lip);
    const steel = L.metal('#8a8a84', 0.4, 0.7);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.0055, 12, 32, Math.PI), steel);
    handle.position.set(0, 0.123, 0);
    handle.rotation.x = -0.25;
    g.add(handle);
    for (const s of [-1, 1]) {
      const lug = new THREE.Mesh(roundBox(kit, 0.014, 0.012, 0.018, 0.12), steel);
      lug.position.set(s * 0.048, 0.121, 0);
      g.add(lug);
      const latch = new THREE.Mesh(roundBox(kit, 0.01, 0.042, 0.03, 0.12), L.metal('#7a6a58', 0.5, 0.6));
      latch.position.set(s * 0.17, 0.06, 0);
      latch.rotation.z = s * 0.05;
      g.add(latch);
    }
    // Rolled seams with corner rivets, hinges behind, rubber feet, a web strap over the lid, a lead seal on its wire.
    const addTo = (geo, m, x, y, z, rx, ry, rz) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx || 0, ry || 0, rz || 0); g.add(q); return q; };
    const web = L.cloth('#6d6647'), brass = L.metal('#a9853f', 0.34, 0.85), dark = L.grip('#1b1a19', 0.92);
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) for (const y of [-0.085, 0.04, 0.095]) addTo(new THREE.SphereGeometry(0.0042, 10, 6), steel, s * 0.146, y, e * 0.0715, 0, 0, 0);
      addTo(roundBox(kit, 0.05, 0.026, 0.006, 0.12), steel, s * 0.09, 0.07, -0.079); addTo(new THREE.CylinderGeometry(0.0042, 0.0042, 0.052, 12), steel, s * 0.09, 0.07, -0.0835, 0, 0, Math.PI / 2);
      for (const e of [-1, 1]) addTo(new THREE.CylinderGeometry(0.011, 0.013, 0.012, 16), dark, s * 0.125, -0.118, e * 0.045);
      addTo(new THREE.TorusGeometry(0.0095, 0.0022, 8, 18), steel, s * 0.178, 0.048, 0, 0, 0, 0);
      addTo(roundBox(kit, 0.022, 0.246, 0.005, 0.12), web, s * 0.112, 0, 0.0745); addTo(roundBox(kit, 0.022, 0.246, 0.005, 0.12), web, s * 0.112, 0, -0.0745); addTo(roundBox(kit, 0.022, 0.005, 0.15, 0.12), web, s * 0.112, 0.1195, 0);
      addTo(roundBox(kit, 0.03, 0.022, 0.006, 0.12), brass, s * 0.112, 0.052, 0.0775); addTo(roundBox(kit, 0.018, 0.012, 0.007, 0.12), web, s * 0.112, 0.052, 0.0778);
    }
    addTo(ringCyl(kit, 0.0085, 0.0085, 0.036, 18, 0.12), dark, 0, 0.169, -0.0115, 0, 0, Math.PI / 2);
    addTo(new THREE.TorusGeometry(0.012, 0.0009, 6, 18), steel, 0.186, 0.032, 0.006, 0, 0.4, 0); addTo(new THREE.CylinderGeometry(0.0065, 0.0065, 0.004, 14), L.metal('#7a2a22', 0.6, 0.3), 0.187, 0.018, 0.008, Math.PI / 2);
    finish(kit, g, { steps: [[0.008, 0.25], [0.025, 0.15]] });
    return g;
  }

  // Spring Boots: a pair of laced leather boots, each standing on a fat steel coil with a violet glow
  // inside it, a little glowing wing on the outer ankle and a glowing cuff. On the pad the coils keep
  // bouncing (userData.tick), so the pickup reads as "jump" from across the yard.
  function springBoots(kit) {
    const { THREE } = kit;
    const L = look(kit);
    const g = new THREE.Group(), inner = new THREE.Group();
    const hide = L.leather('#6a3f27'), sole = L.grip('#242120'), steel = L.metal('#c2bfcc', 0.28, 0.85), lace = L.cloth('#e9e1c9');
    const glow = L.std('bootglow', { color: 0x2c1c48, emissive: 0xb48cff, emissiveIntensity: 1.3, roughness: 0.4, metalness: 0.1 });
    const wingMat = L.std('bootwing', { color: 0xe6dcff, emissive: 0x8a5cff, emissiveIntensity: 0.9, roughness: 0.5, metalness: 0, side: THREE.DoubleSide });
    const add = (parent, geo, mat, x, y, z, rx, ry, rz) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx || 0, ry || 0, rz || 0);
      parent.add(m);
      return m;
    };
    const COIL_H = 0.09, coilPts = [];
    for (let i = 0; i <= 96; i++) {
      const u = i / 96, a = u * 4.5 * TAU;
      coilPts.push(new THREE.Vector3(Math.cos(a) * 0.034, u * COIL_H, Math.sin(a) * 0.034));
    }
    const coilCurve = new THREE.CatmullRomCurve3(coilPts);
    // A feather-edged wing: three rounded lobes sweeping back.
    const wing = new THREE.Shape();
    wing.moveTo(0, 0);
    wing.quadraticCurveTo(-0.02, 0.07, -0.085, 0.085);
    wing.quadraticCurveTo(-0.07, 0.06, -0.095, 0.055);
    wing.quadraticCurveTo(-0.07, 0.035, -0.09, 0.022);
    wing.quadraticCurveTo(-0.055, 0.012, -0.06, -0.004);
    wing.quadraticCurveTo(-0.03, 0.004, 0, 0);
    const parts = [];
    for (const s of [-1, 1]) {
      const foot = new THREE.Group();
      foot.position.set(s * 0.068, 0, s * 0.02);
      foot.rotation.y = s * 0.12;
      inner.add(foot);
      // The spring: a foot plate, the coil and the glow inside it.
      add(foot, ringCyl(kit, 0.045, 0.047, 0.012, 24), steel, 0, 0.006, 0.03);
      const spring = new THREE.Group();
      spring.position.set(0, 0.012, 0.03);
      foot.add(spring);
      // Each piece gets its own geometry: finish() bakes shading into it.
      add(spring, new THREE.TubeGeometry(coilCurve, 160, 0.0055, 8, false), steel, 0, 0, 0);
      add(spring, ringCyl(kit, 0.017, 0.017, COIL_H, 16), glow, 0, COIL_H / 2, 0);
      // The boot rides on top of the spring.
      const boot = new THREE.Group();
      boot.position.y = 0.012 + COIL_H;
      foot.add(boot);
      add(boot, roundBox(kit, 0.1, 0.026, 0.27, 0.1, 0.01), sole, 0, 0.013, 0.025);
      add(boot, roundBox(kit, 0.094, 0.1, 0.14, 0.1, 0.03), hide, 0, 0.075, -0.035);
      add(boot, roundBox(kit, 0.09, 0.062, 0.13, 0.1, 0.028), hide, 0, 0.056, 0.085);
      add(boot, roundBox(kit, 0.096, 0.03, 0.05, 0.1, 0.012), L.leather('#4e2d1b'), 0, 0.04, 0.14);
      add(boot, ringCyl(kit, 0.05, 0.047, 0.11, 22), hide, 0, 0.17, -0.045);
      add(boot, new THREE.TorusGeometry(0.05, 0.0075, 10, 28), glow, 0, 0.228, -0.045, Math.PI / 2);
      for (let i = 0; i < 4; i++) add(boot, roundBox(kit, 0.052, 0.006, 0.008, 0.1, 0.002), lace, 0, 0.1 + i * 0.03, 0.006 - i * 0.004, 0.25);
      // Turned so the lobes sweep back towards the heel, on the outer side of the ankle.
      add(boot, new THREE.ExtrudeGeometry(wing, { depth: 0.004, bevelEnabled: false }), wingMat, s * (s > 0 ? 0.052 : 0.048), 0.15, -0.03, 0, -Math.PI / 2, 0);
      // Welt stitching, eyelets, a stacked heel with treads, a buckled ankle strap, a pull loop, brass toe rivets.
      const brass = L.metal('#a9853f', 0.34, 0.85), strap = L.leather('#4e2d1b');
      for (let i = 0; i < 11; i++) for (const e of [-1, 1]) add(boot, new THREE.BoxGeometry(0.0022, 0.0022, 0.011), lace, e * 0.0492, 0.0265, -0.09 + i * 0.022);
      for (let i = 0; i < 4; i++) for (const e of [-1, 1]) { add(boot, new THREE.TorusGeometry(0.0042, 0.0013, 6, 14), brass, e * 0.029, 0.1 + i * 0.03, 0.0095 - i * 0.004, 0.25); }
      for (let i = 0; i < 8; i++) add(boot, new THREE.BoxGeometry(0.098, 0.006, 0.012), sole, 0, -0.002, -0.085 + i * 0.031);
      add(boot, roundBox(kit, 0.096, 0.012, 0.075, 0.1, 0.004), strap, 0, 0.032, -0.071);
      add(boot, ringCyl(kit, 0.0525, 0.0525, 0.018, 24), strap, 0, 0.146, -0.045);
      add(boot, roundBox(kit, 0.005, 0.024, 0.022, 0.1, 0.002), brass, -s * 0.054, 0.146, -0.04); add(boot, roundBox(kit, 0.007, 0.014, 0.012, 0.1, 0.002), strap, -s * 0.0545, 0.146, -0.04);
      add(boot, new THREE.TorusGeometry(0.014, 0.0035, 8, 18, Math.PI), strap, 0, 0.226, -0.096, 0, 0, 0);
      for (const e of [-1, 0, 1]) add(boot, new THREE.SphereGeometry(0.0042, 10, 6), brass, e * 0.028, 0.052, 0.163 - Math.abs(e) * 0.001);
      parts.push({ spring, boot, s });
    }
    inner.position.y = -0.15;
    g.add(inner);
    let t = 0;
    g.userData.tick = (dt) => {
      t += dt || 0;
      for (const q of parts) {
        // Each coil squashes and springs back on its own beat, the boot riding it.
        const k = 0.72 + 0.28 * Math.abs(Math.sin(t * 3.2 + (q.s > 0 ? 0 : 1.3)));
        q.spring.scale.y = k;
        q.boot.position.y = 0.012 + COIL_H * k;
      }
      glow.emissiveIntensity = 1.1 + 0.4 * Math.sin(t * 5);
    };
    // After the tick is set, so the finished material copies follow the glow pulse.
    finish(kit, g, { flat: [glow, wingMat] });
    g.userData.tick(0);
    return g;
  }

  // Bakes a model whose pieces never move against each other into one mesh per material: the same triangles,
  // normals, UVs and baked shading, drawn in a few calls instead of one per screw. Transparent, hidden or unusual
  // meshes (morphs, skinning, interleaved data) are left as they are. Only for models nothing animates inside.
  function compact(kit, root) {
    const THREE = kit.THREE;
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();
    const buckets = new Map();
    const plain = (a) => a && !a.isInterleavedBufferAttribute && a.array instanceof Float32Array;
    root.traverse((o) => {
      if (!o.isMesh || o === root || o.isSkinnedMesh || o.isInstancedMesh || !o.visible || o.children.length) return;
      for (let p = o.parent; p && p !== root; p = p.parent) if (!p.visible) return;
      const g = o.geometry, mats = [].concat(o.material);
      if (!g || !g.attributes.position || Object.keys(g.morphAttributes).length) return;
      if (mats.some((m) => !m || m.transparent || !m.visible)) return;
      const names = Object.keys(g.attributes).sort();
      if (!names.every((n) => plain(g.attributes[n]))) return;
      const sig = [mats.map((m) => m.id).join('+'), names.map((n) => n + g.attributes[n].itemSize).join(','), !!g.index, o.castShadow, o.receiveShadow, o.renderOrder, o.frustumCulled].join('|');
      let b = buckets.get(sig);
      if (!b) buckets.set(sig, (b = { material: o.material, multi: Array.isArray(o.material), names, indexed: !!g.index, cast: o.castShadow, recv: o.receiveShadow, order: o.renderOrder, culled: o.frustumCulled, list: [], meshes: [] }));
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const geo = g.clone().applyMatrix4(m);
      // A mirrored piece is drawn with flipped winding by three.js; once baked, flip its triangles instead.
      if (m.determinant() < 0) {
        if (geo.index) { const a = geo.index.array; for (let i = 0; i + 2 < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
        else for (const n of names) {
          const a = geo.attributes[n].array, s = geo.attributes[n].itemSize;
          for (let v = 0; v + 2 < geo.attributes.position.count; v += 3) for (let c = 0; c < s; c++) { const t = a[(v + 1) * s + c]; a[(v + 1) * s + c] = a[(v + 2) * s + c]; a[(v + 2) * s + c] = t; }
        }
      }
      b.list.push(geo);
      b.meshes.push(o);
    });
    for (const b of buckets.values()) {
      // A piece with nothing to join stays as it was.
      if (b.list.length < 2) { for (const geo of b.list) geo.dispose(); b.skip = true; continue; }
      for (const o of b.meshes) o.parent.remove(o);
    }
    for (const b of buckets.values()) {
      if (b.skip) continue;
      const geo = new THREE.BufferGeometry();
      let verts = 0, idx = 0;
      for (const g of b.list) { verts += g.attributes.position.count; idx += g.index ? g.index.count : 0; }
      for (const n of b.names) {
        const s = b.list[0].attributes[n].itemSize, arr = new Float32Array(verts * s);
        let o = 0;
        for (const g of b.list) { arr.set(g.attributes[n].array, o); o += g.attributes[n].count * s; }
        geo.setAttribute(n, new THREE.BufferAttribute(arr, s, b.list[0].attributes[n].normalized));
      }
      let vo = 0, io = 0;
      const index = b.indexed ? (verts > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)) : null;
      for (const g of b.list) {
        const n = g.attributes.position.count, cnt = b.indexed ? g.index.count : n, start = b.indexed ? io : vo;
        if (b.indexed) { const a = g.index.array; for (let i = 0; i < a.length; i++) index[io + i] = a[i] + vo; }
        if (b.multi) {
          if (g.groups.length) for (const gr of g.groups) geo.addGroup(start + gr.start, Math.min(gr.count, cnt - gr.start), gr.materialIndex);
          else geo.addGroup(start, cnt, 0);
        }
        vo += n; io += b.indexed ? g.index.count : 0;
        g.dispose();
      }
      if (index) geo.setIndex(new THREE.BufferAttribute(index, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, b.material);
      mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; mesh.renderOrder = b.order; mesh.frustumCulled = b.culled;
      root.add(mesh);
    }
    return root;
  }

  // A pickup on the floor: ring, turning model, name and refill meter.
  function pickup(kit, item) {
    const { THREE } = kit;
    const root = new THREE.Group();
    const ray = item === 'ray' || item === 'stay' || item === 'yeet' || item === 'bone' || item === 'meeuw' || item === 'groen' || item === 'smile' || item === 'boots' || item === 'jetpack';
    const hue = ITEM_COLOR[item];
    const ringMat = new THREE.MeshBasicMaterial({ map: kit.texture(item === 'knol' ? RH.knol.badge() : item === 'yeet' ? RH.loot.wolfBadge() : RH.art.pad(ray, hue)), transparent: true, depthWrite: false, opacity: 0.9 });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    root.add(ring);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(0.5, 28), new THREE.MeshBasicMaterial({ color: hue ? new THREE.Color(hue).getHex() : 0xe8dfc4, transparent: true, opacity: 0.22, depthWrite: false }));
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.045;
    root.add(fill);
    const spin = new THREE.Group();
    // Smile Dog sits on its pad, not a gun: its model lives in src/smileview.js.
    const dog = item === 'smile' && RH.smile;
    const boots = item === 'boots', jet = item === 'jetpack' && RH.jetpack;
    // A plain gun or medkit on its pad turns as one piece: baked into a few meshes, it looks the same for far fewer draws.
    // Loot that moves inside (eyes, bones, the gull, the dog) keeps its parts.
    const model = dog ? RH.smile.pickupModel(kit) : boots ? springBoots(kit) : jet ? RH.jetpack.model(kit, true)
      : still(kit, 'pad ' + item, () => { const m = item === 'medkit' ? medkit(kit) : weapon(kit, item); return m.userData.animate || m.userData.tick ? m : compact(kit, m); });
    const power = item === 'knol';
    if (boots) model.scale.setScalar(1.3);
    else if (jet) model.scale.setScalar(1.25);
    else if (item !== 'medkit' && !dog) {
      model.scale.setScalar(power ? 1.6 : item === 'bottle' ? 1.9 : item === 'boogie' ? 1.7 : 1.45);
      model.position.x = -model.userData.muzzle * 0.45;
    }
    spin.add(model);
    spin.position.y = 0.72;
    root.add(spin);
    // A soft warm haze rather than a neon halo.
    const glowMat = new THREE.SpriteMaterial({ map: kit.texture(RH.art.puff(false)), color: hue && item !== 'bottle' ? new THREE.Color(hue).getHex() : item === 'medkit' ? 0xff6a50 : 0xffc066, transparent: true, opacity: ray ? 0.5 : 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
    const halo = new THREE.Sprite(glowMat);
    halo.position.y = 0.7;
    halo.scale.set(1.2, 1.2, 1);
    root.add(halo);
    // Stay Connected goes without a name over it: the eyes say enough.
    const tag = item === 'stay' ? new THREE.Group() : label(kit, LABEL[item], hue || '#f1e8cc');
    tag.position.y = 1.28;
    root.add(tag);
    return { root, ring, ringMat, fill, spin, halo, tag };
  }

  Object.assign(RH, { TEAM, LABEL, ITEM_COLOR, models: { weapon, springBoots, fighter, pickup, label, look, profile, scaleUV, armLook, roundBox, ringCyl, finish, detailMaps, compact } });
})(globalThis.RH = globalThis.RH || {});
