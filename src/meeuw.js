// Karel: a cartoon seagull you hold by its legs. Hold the trigger and it draws breath: the chest
// puffs, the neck stretches, the beak creeps open and trembles, the eye goes small and mad, and a comic
// speech balloon grows out of its beak, KAAAH!!, one more A every half second. Let go and it screams the
// word out as a flying row of chunky cartoon letters, KAAAAH!!. A word that hits bursts apart; a
// word that misses drops to the floor and lies there flapping like a stranded bird until it fades.
// Everything is cel-shaded with ink outlines, like the drawing it comes from.
// The weapon itself (damage, the hold, the projectile) lives in src/sim.js (type 'meeuw').
(function (RH) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ease = (k) => k * k * (3 - 2 * k);
  const backOut = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const spring = (w, z) => ({ x: 0, v: 0, w, z });
  const stepSpring = (s, dt) => {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { s.v += (-s.w * s.w * s.x - 2 * s.z * s.w * s.v) * h; s.x += s.v * h; }
  };
  const HOLD = 15;
  const countA = (held) => clamp(1 + Math.floor(held * 2), 1, 30);
  const word = (n) => 'K' + 'A'.repeat(n) + 'H!!';
  // A cry is drawn exactly as wide as it hits (RH.kaahReach, either side of its line, in sim
  // units): past a handful of A's it gets bigger, not longer. Letters never drop below 20 cm.
  const VIS_A = 6;
  const wordW = (n) => [...word(n)].reduce((s, c) => s + GLYPH[c].w + 0.1, 0);
  const widthM = (n) => 2 * (RH.kaahReach ? RH.kaahReach(n) : 14 + n * 2.2) * RH.M;
  const shown = (n) => clamp(Math.floor(widthM(n) / 0.2 - 2.7), 1, Math.min(n, VIS_A));
  const sizeFor = (n) => widthM(n) / wordW(shown(n));

  // ---- cel shading and ink ----
  const cache = new WeakMap();
  function shared(THREE) {
    let s = cache.get(THREE);
    if (s) return s;
    // Three hard steps of light, like a cartoon.
    const ramp = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
    const toon = (color, glow) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: new THREE.Color(color).multiplyScalar(glow === undefined ? 0.28 : glow) });
    // Ink: the back faces pushed out along their normals, flat black (or white round the black body).
    const ink = (color, width) => {
      const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.inkW = { value: width };
        sh.vertexShader = 'uniform float inkW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += normalize(normal) * inkW;');
      };
      m.customProgramCacheKey = () => 'ink' + width;
      return m;
    };
    s = { ramp, toon, ink, glyphs: glyphGeos(THREE) };
    cache.set(THREE, s);
    return s;
  }

  // ---- 3D comic letters: K, A, H and ! as fat bevelled slabs, leaning forward ----
  // Unit height; base on y = 0 (the hinge they flap on), centred across and through.
  const GLYPH = {
    K: { w: 0.86, outer: [[0, 0], [0.27, 0], [0.27, 0.34], [0.36, 0.44], [0.57, 0], [0.88, 0], [0.55, 0.62], [0.85, 1], [0.55, 1], [0.27, 0.66], [0.27, 1], [0, 1]] },
    A: { w: 0.9, outer: [[0, 0], [0.28, 0], [0.33, 0.2], [0.57, 0.2], [0.62, 0], [0.9, 0], [0.6, 1], [0.3, 1]], hole: [[0.39, 0.4], [0.51, 0.4], [0.45, 0.68]] },
    H: { w: 0.8, outer: [[0, 0], [0.27, 0], [0.27, 0.37], [0.53, 0.37], [0.53, 0], [0.8, 0], [0.8, 1], [0.53, 1], [0.53, 0.63], [0.27, 0.63], [0.27, 1], [0, 1]] },
    '!': { w: 0.32, outer: [[0.03, 0.31], [0.27, 0.31], [0.32, 1], [0, 1]], dot: [[0.04, 0], [0.27, 0], [0.27, 0.22], [0.04, 0.22]] },
  };
  const SLANT = 0.17, DEPTH = 0.3;
  function glyphGeos(THREE) {
    const out = {};
    for (const ch of Object.keys(GLYPH)) {
      const G = GLYPH[ch], sl = (p) => new THREE.Vector2(p[0] + p[1] * SLANT - G.w / 2, p[1]);
      const shapes = [];
      const sh = new THREE.Shape(G.outer.map(sl));
      if (G.hole) sh.holes.push(new THREE.Path(G.hole.map(sl)));
      shapes.push(sh);
      if (G.dot) shapes.push(new THREE.Shape(G.dot.map(sl)));
      const geo = new THREE.ExtrudeGeometry(shapes, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.055, bevelSegments: 3, curveSegments: 7 });
      geo.translate(0, 0.055, -DEPTH / 2);
      geo.computeVertexNormals();
      out[ch] = geo;
    }
    return out;
  }
  // Letter paint: K and A sunny yellow on burnt orange sides, the H!! hot red on deep red.
  function letterMats(THREE, S) {
    return {
      A: [S.toon(0xffd63a, 0.32), S.toon(0xe0661a, 0.18)],
      H: [S.toon(0xff4f2e, 0.3), S.toon(0x9a1e0c, 0.18)],
      ink: S.ink(0x111111, 0.045),
    };
  }
  // A row of letters: returns the group and the letters, each in its own pivot at its base.
  function wordMesh(THREE, S, mats, n, h) {
    const gr = new THREE.Group(), letters = [];
    const chars = word(n);
    const widths = [...chars].map((c) => GLYPH[c].w * h + 0.1 * h);
    let x = -widths.reduce((a, b) => a + b, 0) / 2;
    [...chars].forEach((ch, i) => {
      const pivot = new THREE.Group();
      const m = new THREE.Mesh(S.glyphs[ch], ch === 'H' || ch === '!' ? mats.H : mats.A);
      const o = new THREE.Mesh(S.glyphs[ch], mats.ink);
      m.add(o);
      m.scale.setScalar(h);
      pivot.add(m);
      pivot.position.x = x + widths[i] / 2;
      x += widths[i];
      gr.add(pivot);
      letters.push({ pivot, m, ch, i, x: pivot.position.x });
    });
    return { group: gr, letters, h, n };
  }

  // ---- the cry building up: a comic speech balloon out of the beak ----
  // One flat, crisp picture that always faces whoever looks at it, so the one holding Karel and
  // everyone around them read the same thing: KAAAH!! in fat comic letters inside a balloon, one more
  // A every half second, each A a little bigger than the last. Past three quarters of the breath the
  // balloon turns into a spiky shout burst and goes hot, because it is about to go off by itself.
  // The picture is only redrawn when the A count changes; between that it is moved and scaled.
  const CW = 1024, CH = 640, TAIL = [110, 630], SHOW_A = 7;
  const isHot = (k) => k >= 0.75;
  const FONT = "italic 900 {s}px Impact, 'Arial Black', 'Helvetica Neue', sans-serif";
  function cryBubble(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = CW; canvas.height = CH;
    const g = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, color: 0xf0f0f0, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const sprite = new THREE.Sprite(mat);
    sprite.center.set(TAIL[0] / CW, 1 - TAIL[1] / CH);
    sprite.visible = false;
    sprite.renderOrder = 20;
    let drawn = '';

    // The balloon: a soft round speech balloon, or (hot) a jagged burst, and its tail pointing down-left
    // to the beak. Two separate shapes, so each is filled on its own and the join shows no seam.
    const balloon = (cx, cy, rx, ry, hot) => {
      const body = new Path2D();
      if (hot) {
        const spikes = 18;
        for (let i = 0; i <= spikes * 2; i++) {
          const a = (i / (spikes * 2)) * TAU, out = i % 2 === 0 ? 1.12 + ((i * 7) % 5) * 0.03 : 0.86;
          const x = cx + Math.cos(a) * rx * out, y = cy + Math.sin(a) * ry * out;
          i ? body.lineTo(x, y) : body.moveTo(x, y);
        }
      } else body.ellipse(cx, cy, rx, ry, 0, 0, TAU);
      body.closePath();
      // The tail: a curved wedge from inside the balloon's lower left down to the beak.
      const tail = new Path2D(), bx = cx - rx * 0.5, by = cy + ry * 0.55;
      tail.moveTo(bx - 44, by - 30);
      tail.quadraticCurveTo(bx - 46, by + 50, TAIL[0], TAIL[1] - 8);
      tail.quadraticCurveTo(bx + 34, by + 34, bx + 60, by - 26);
      tail.closePath();
      return [body, tail];
    };

    function draw(n, hot) {
      const key = n + (hot ? 'h' : '');
      if (key === drawn) return;
      drawn = key;
      g.clearRect(0, 0, CW, CH);
      // The letters, laid out first so the balloon can be sized round them. Up to seven A's, each a
      // little bigger than the last (a shout getting louder); after that the word stays that long and
      // the whole balloon keeps growing instead (the sprite's scale), so it never turns into a smear.
      const v = Math.min(n, SHOW_A), base = 84, grow = 0.07;
      const glyphs = [{ c: 'K', s: base }];
      for (let i = 0; i < v; i++) glyphs.push({ c: 'A', s: base * (1 + i * grow) });
      const top = base * (1 + Math.max(0, v - 1) * grow);
      glyphs.push({ c: 'H', s: top }, { c: '!', s: top * 1.08 }, { c: '!', s: top * 1.08 });
      let width = 0;
      for (const L of glyphs) { g.font = FONT.replace('{s}', L.s.toFixed(0)); L.w = g.measureText(L.c).width * 0.92; width += L.w; }
      const maxW = 600, squeeze = Math.min(1, maxW / width), textW = width * squeeze;
      // The balloon grows with the word, up to the picture's edge (with room for the burst's spikes).
      const rx = Math.max(150, textW / 2 + 70), ry = Math.min(150, 80 + top * 0.5), R = 1.3;
      const cx = clamp(TAIL[0] + rx * 0.62 + 40, 10 + R * rx, CW - 10 - R * rx), cy = Math.max(10 + R * ry, TAIL[1] - ry - 170);
      // Shadow, ink, paint.
      const shapes = balloon(cx, cy, rx, ry, hot);
      g.save();
      g.translate(10, 12);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (const sh of shapes) g.fill(sh);
      g.restore();
      g.lineJoin = 'round';
      g.lineWidth = hot ? 20 : 16;
      g.strokeStyle = '#121212';
      for (const sh of shapes) g.stroke(sh);
      if (hot) { g.lineWidth = 9; g.strokeStyle = '#e3261a'; for (const sh of shapes) g.stroke(sh); }
      const fill = g.createRadialGradient(cx - rx * 0.3, cy - ry * 0.4, 10, cx, cy, Math.max(rx, ry) * 1.1);
      if (hot) { fill.addColorStop(0, '#ffffff'); fill.addColorStop(0.7, '#fff1c9'); fill.addColorStop(1, '#ffc8a0'); }
      else { fill.addColorStop(0, '#ffffff'); fill.addColorStop(1, '#e9eef5'); }
      g.fillStyle = fill;
      for (const sh of shapes) g.fill(sh);
      // The word: a dark extruded block behind, a thick ink outline, then a yellow-to-red paint with a shine.
      g.save();
      g.translate(cx - textW / 2, cy + top * 0.36);
      g.scale(squeeze, 1);
      g.textBaseline = 'alphabetic';
      let x = 0;
      const place = [];
      for (const L of glyphs) { place.push(x); x += L.w; }
      const each = (fn) => glyphs.forEach((L, i) => { g.font = FONT.replace('{s}', L.s.toFixed(0)); fn(L, place[i]); });
      for (let d = 9; d >= 1; d -= 2) each((L, px) => { g.fillStyle = L.c === 'K' || L.c === 'A' ? '#8a2a06' : '#5e0d06'; g.fillText(L.c, px + d * 0.8, d); });
      g.lineWidth = 14;
      g.strokeStyle = '#121212';
      each((L, px) => g.strokeText(L.c, px, 0));
      each((L, px) => {
        const gr = g.createLinearGradient(0, -L.s * 0.8, 0, 0);
        if (L.c === 'K' || L.c === 'A') { gr.addColorStop(0, '#fff27a'); gr.addColorStop(0.55, '#ffcf2e'); gr.addColorStop(1, '#f58a14'); }
        else { gr.addColorStop(0, '#ff8a5c'); gr.addColorStop(0.55, '#ff4b2b'); gr.addColorStop(1, '#c41d0e'); }
        g.fillStyle = gr;
        g.fillText(L.c, px, 0);
      });
      // A white shine across the top of the letters.
      g.globalAlpha = 0.55;
      g.fillStyle = '#ffffff';
      each((L, px) => { g.save(); g.beginPath(); g.rect(px - 20, -L.s * 0.8, L.w + 40, L.s * 0.16); g.clip(); g.fillText(L.c, px, 0); g.restore(); });
      g.restore();
      // Little shout strokes round a hot balloon.
      if (hot) {
        g.strokeStyle = '#e3261a';
        g.lineWidth = 11;
        g.lineCap = 'round';
        for (const [a, l] of [[-2.5, 46], [-1.9, 60], [-1.2, 50], [-0.5, 56], [0.15, 44]]) {
          const r0 = 1.22, r1 = r0 + l / Math.max(rx, ry);
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * rx * r0, cy + Math.sin(a) * ry * r0);
          g.lineTo(cx + Math.cos(a) * rx * r1, cy + Math.sin(a) * ry * r1);
          g.stroke();
        }
      }
      tex.needsUpdate = true;
    }
    return { sprite, draw, mat };
  }

  // ---- the gull ----
  function build(kit) {
    const { THREE } = kit;
    const S = shared(THREE);
    const g = new THREE.Group();
    const white = S.toon(0xffffff, 0.34), black = S.toon(0x1b1b20, 0.06), yellow = S.toon(0xffbf1a, 0.3), orange = S.toon(0xf08a12, 0.25);
    const mouthM = S.toon(0x8a1c24, 0.15), tongueM = S.toon(0xd8556a, 0.2), red = S.toon(0xe0281c, 0.25);
    const inkB = S.ink(0x0c0c0c, 0.0042), inkW = S.ink(0xf2f2f2, 0.0032), inkThin = S.ink(0x0c0c0c, 0.0026);
    const put = (geo, m, x, y, z, parent, ink) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      (parent || g).add(mesh);
      if (ink !== false) mesh.add(new THREE.Mesh(geo, ink || inkB));
      return mesh;
    };
    const group = (x, y, z, parent) => { const q = new THREE.Group(); q.position.set(x, y, z); (parent || g).add(q); return q; };
    const curve = (pts, steps) => {
      // Catmull-Rom round a closed loop, so the cartoon shapes have no corners.
      const out = [], n = pts.length;
      for (let i = 0; i < n; i++) {
        const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
        for (let s = 0; s < steps; s++) {
          const t = s / steps, t2 = t * t, t3 = t2 * t;
          out.push(new THREE.Vector2(...[0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3))));
        }
      }
      return out;
    };
    // A puffy slab from a side profile, thinner toward the back (taper) so it reads as a rounded form.
    const slab = (pts, depth, bevel, taper, steps) => {
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(curve(pts, steps || 4)), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 4, curveSegments: 10 });
      geo.translate(0, 0, -depth / 2);
      if (taper) {
        geo.computeBoundingBox();
        const b = geo.boundingBox, pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const u = (pos.getX(i) - b.min.x) / (b.max.x - b.min.x);
          pos.setZ(i, pos.getZ(i) * (1 - taper.k * (taper.dir > 0 ? u : 1 - u)));
        }
      }
      geo.computeVertexNormals();
      return geo;
    };

    // Body: a fat black teardrop, chest high in front, the back running down to the tail.
    const body = group(-0.03, 0.07, 0);
    body.rotation.z = -0.12;
    const bodyGeo = new THREE.LatheGeometry([[0, -0.235], [0.018, -0.215], [0.04, -0.16], [0.06, -0.08], [0.074, 0.0], [0.078, 0.06], [0.07, 0.11], [0.052, 0.145], [0.026, 0.165], [0, 0.17]].map((p) => new THREE.Vector2(p[0], p[1])), 40);
    bodyGeo.rotateZ(-Math.PI / 2);
    const torso = put(bodyGeo, black, 0, 0, 0, body, inkW);
    torso.scale.set(1, 1, 0.86);
    // Tail: black feathers fanning back and down past the wings, outlined in white.
    const tail = group(-0.2, -0.005, 0, body);
    put(slab([[0.02, 0.02], [-0.06, 0.012], [-0.13, -0.018], [-0.125, -0.03], [-0.1, -0.026], [-0.105, -0.042], [-0.05, -0.034], [0.02, -0.02]], 0.03, 0.007, { k: 0.5, dir: -1 }, 3), black, 0, 0, 0, tail, inkW);
    // Wings: big white shields, rounded at the shoulder and running to a point, black flight feathers behind.
    const wings = [];
    for (const s of [-1, 1]) {
      const pivot = group(0.075, 0.03, s * 0.058, body);
      pivot.rotation.y = s * 0.08;
      const wing = put(slab([[0.025, 0.012], [0.0, 0.04], [-0.06, 0.05], [-0.16, 0.034], [-0.25, 0.0], [-0.29, -0.03], [-0.2, -0.032], [-0.08, -0.046], [0.01, -0.03]], 0.008, 0.009, { k: 0.4, dir: -1 }, 4), white, 0, 0, 0, pivot);
      const prim = group(-0.23, -0.012, -s * 0.006, pivot);
      for (let i = 0; i < 3; i++) {
        const f = put(slab([[0.03, 0.006], [-0.05, 0.002], [-0.1, -0.01], [-0.04, -0.012], [0.03, -0.006]], 0.004, 0.003, null, 3), black, 0, -i * 0.007, -s * i * 0.003, prim, inkW);
        f.rotation.z = -0.12 - i * 0.12;
      }
      // Feather lines inked on the white.
      for (let i = 0; i < 3; i++) {
        const line = put(new THREE.CapsuleGeometry(0.0016, 0.035 - i * 0.006, 2, 6), black, -0.15 - i * 0.03, -0.01 + i * 0.005, s * 0.0135, pivot, false);
        line.rotation.z = Math.PI / 2 + 0.35;
      }
      wings.push({ pivot, s, wing });
    }

    // Neck: long and white, curving up out of the chest, with a jagged collar where the white meets the black.
    const neck = group(0.105, 0.05, 0, body);
    neck.rotation.z = 0.12;
    const neckCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.012, -0.01, 0), new THREE.Vector3(0.0, 0.06, 0), new THREE.Vector3(0.022, 0.13, 0), new THREE.Vector3(0.036, 0.19, 0)]);
    const neckGeo = new THREE.TubeGeometry(neckCurve, 32, 1, 20, false);
    // Thicker at the base, a touch thinner under the head.
    {
      const pos = neckGeo.attributes.position, P = neckCurve.getSpacedPoints(24), tmp = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        const seg = Math.floor(i / 17), c = P[Math.min(24, seg)], u = seg / 24;
        tmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(c).multiplyScalar(0.038 - 0.008 * u).add(c);
        pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
      }
      neckGeo.computeVertexNormals();
    }
    put(neckGeo, white, 0, 0, 0, neck);
    // The collar: white points biting down into the black, like the drawing's zigzag.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU, len = 0.026 + ((i * 5) % 3) * 0.009;
      const spike = put(new THREE.ConeGeometry(0.011, len, 4), white, -0.012 + Math.cos(a) * 0.038, -0.008, Math.sin(a) * 0.034, neck, inkThin);
      spike.rotation.set(Math.sin(a) * 0.55, 0, Math.PI - Math.cos(a) * 0.55);
      spike.scale.set(1, 1, 0.45);
    }
    // Head: the round top of the neck, the eye high up near the front, and the beak.
    const head = group(0.036, 0.19, 0, neck);
    const skull = put(new THREE.SphereGeometry(0.036, 32, 24), white, 0.002, 0.012, 0, head);
    skull.scale.set(1.12, 1.15, 0.92);
    const eyes = [];
    for (const s of [-1, 1]) {
      // The drawing's eye: a white dot ringed in ink with a black pupil, a bit startled.
      const eye = group(0.014, 0.026, s * 0.03, head);
      eye.rotation.y = s > 0 ? 0.35 : Math.PI - 0.35;
      const sclera = put(new THREE.SphereGeometry(0.0095, 24, 16), white, 0, 0, 0, eye, S.ink(0x0c0c0c, 0.0024));
      sclera.scale.set(1, 1, 0.45);
      const pupil = put(new THREE.SphereGeometry(0.0036, 16, 12), black, 0.002, 0, 0.0038, eye, false);
      pupil.scale.set(1, 1, 0.5);
      eyes.push({ eye, pupil, s, sclera });
    }
    // Beak: thick at the head, tapering to a hooked tip; the bottom hinged and dropped open; red mouth inside.
    const upper = group(0.03, 0.006, 0, head);
    put(slab([[0, 0.022], [0.04, 0.019], [0.09, 0.011], [0.128, 0.0], [0.142, -0.012], [0.138, -0.026], [0.124, -0.02], [0.112, -0.008], [0.06, -0.004], [0, -0.01]], 0.024, 0.009, { k: 0.62, dir: 1 }, 4), yellow, 0, 0, 0, upper);
    // An orange line along the beak's edge, and the nostril.
    const edge = put(new THREE.CapsuleGeometry(0.0022, 0.09, 4, 10), orange, 0.06, -0.004, 0, upper, false);
    edge.rotation.z = Math.PI / 2 + 0.08; edge.scale.z = 9;
    put(new THREE.SphereGeometry(0.0035, 14, 10), orange, 0.035, 0.012, 0, upper, false).scale.set(2, 0.7, 5.2);
    const lower = group(0.03, -0.006, 0, head);
    put(slab([[0, 0.004], [0.05, 0.002], [0.1, -0.004], [0.112, -0.012], [0.07, -0.018], [0, -0.016]], 0.02, 0.008, { k: 0.55, dir: 1 }, 4), yellow, 0, 0, 0, lower);
    put(new THREE.SphereGeometry(0.0055, 16, 12), red, 0.092, -0.012, 0, lower, false).scale.set(1.3, 0.9, 2.6);
    const mouth = put(new THREE.SphereGeometry(0.022, 24, 16), mouthM, 0.045, -0.004, 0, head, false);
    mouth.scale.set(1.9, 0.5, 0.65);
    const tongue = put(new THREE.SphereGeometry(0.01, 16, 12), tongueM, 0.05, -0.008, 0, head, false);
    tongue.scale.set(2.6, 0.5, 1.1);
    // Legs: the grip. Two yellow legs with knobbly knees, big webbed feet with black claws.
    const legs = group(0.0, 0.03, 0);
    const legParts = [];
    for (const s of [-1, 1]) {
      const leg = group(0, 0, s * 0.017, legs);
      leg.rotation.z = -0.22;
      put(new THREE.CylinderGeometry(0.0095, 0.0105, 0.08, 20), yellow, 0, -0.038, 0, leg);
      put(new THREE.SphereGeometry(0.0135, 20, 14), yellow, 0, -0.078, 0, leg);
      const shin = group(0, -0.078, 0, leg);
      put(new THREE.CylinderGeometry(0.0088, 0.0095, 0.072, 20), yellow, 0, -0.036, 0, shin);
      const foot = group(0, -0.074, 0, shin);
      foot.rotation.z = 0.22;
      const web = new THREE.Shape(curve([[-0.012, 0.004], [0.03, 0.006], [0.07, 0.012], [0.072, -0.0], [0.06, -0.003], [0.068, -0.014], [0.05, -0.012], [0.054, -0.026], [0.03, -0.014], [-0.012, -0.008]], 3));
      const webGeo = new THREE.ExtrudeGeometry(web, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2 });
      webGeo.rotateX(Math.PI / 2); webGeo.computeVertexNormals();
      put(webGeo, orange, 0, 0, s * 0.006, foot);
      for (let i = 0; i < 3; i++) put(new THREE.ConeGeometry(0.0032, 0.011, 6), black, 0.072, 0.0, (i - 1) * 0.013, foot, false).rotation.z = -Math.PI / 2;
      legParts.push({ leg, shin, foot, s });
    }

    // The cry forming: a speech balloon whose tail sits on the beak tip (made the first time it is needed).
    const beakTip = group(0.15, -0.004, 0, head);
    let cry = null, cryN = 0, cryPop = spring(18, 0.35), cryOut = 0, cryK = 0;
    const tmpS = new THREE.Vector3();
    g.traverse((o) => { if (o.isMesh && o.material.side !== THREE.BackSide) o.castShadow = true; });

    const kick = spring(16, 0.32), flap = spring(10, 0.25), nod = spring(13, 0.4);
    let who, lastShot = null, lastDraw = null, t = 0, scream = 0, look = 0, lookTo = 0, glanceT = 2, blink = 0, blinkT = 3, lastN = 0, quiver = 0;
    g.userData.muzzle = 0.34;
    g.userData.height = 0.27;
    g.userData.sight = 0.33;
    g.userData.tick = (dt, st) => {
      if (st.who !== who) {
        who = st.who; lastShot = null; lastDraw = st.again ? 9 : null;
        // Nor does the last one's cry go on in new hands.
        scream = cryOut = cryN = cryPop.x = cryPop.v = 0;
        if (cry) cry.sprite.visible = false;
      }
      t += dt;
      const held = st.hold || 0, k = held / HOLD, n = held > 0 ? countA(held) : 0;
      const since = st.shotAt === undefined ? 9 : (st.time || 0) - st.shotAt;
      if (lastShot !== null && st.shotAt > lastShot) { kick.v += 9; flap.v += 14; scream = 1; }
      if (st.shotAt !== undefined && (lastShot === null || st.shotAt > lastShot)) lastShot = st.shotAt;
      const draw = st.draw === undefined ? 9 : st.draw;
      if (lastDraw !== null && draw < lastDraw) { nod.v -= 10; flap.v += 8; }
      lastDraw = draw;
      if (n > lastN && n > 1) quiver = 1;
      stepSpring(kick, dt); stepSpring(flap, dt); stepSpring(nod, dt);
      scream = Math.max(0, scream - dt * (since < 0.6 ? 1.2 : 2.5));
      quiver = Math.max(0, quiver - dt * 6);
      // Idle: glances about, blinks, now and then a little nod.
      glanceT -= dt;
      if (glanceT <= 0) { glanceT = rnd(1.2, 3.5); lookTo = rnd(-0.5, 0.5); if (Math.random() < 0.3) nod.v += rnd(-6, 6); }
      look += (lookTo - look) * Math.min(1, dt * 10);
      blinkT -= dt;
      if (blinkT <= 0) { blinkT = rnd(2, 5); blink = 1; }
      blink = Math.max(0, blink - dt * 8);
      const glance = held > 0 ? 0 : look;
      // The breath: the chest swells, the neck stretches and leans back, the head lifts.
      const swell = ease(Math.min(1, held / 2.5)) * 0.5 + k * 0.6;
      const tremble = held > 0 ? 0.0015 + k * k * 0.012 : 0;
      const shake = () => (Math.random() - 0.5) * 2 * tremble;
      const breathe = Math.sin(t * 2.2) * 0.02;
      torso.scale.set(1 + swell * 0.06, 1 + swell * 0.22 + breathe, 0.86 * (1 + swell * 0.22 + breathe));
      body.position.set(-0.03 + shake(), 0.07 + shake(), shake());
      const pop = draw < 0.6 ? backOut(clamp(draw / 0.5, 0, 1)) : 1;
      neck.scale.set(1, (0.6 + 0.4 * pop) * (1 + swell * 0.16 + scream * 0.14), 1);
      neck.rotation.z = 0.12 + swell * 0.22 - kick.x * 0.08 - scream * 0.22 + nod.x * 0.02 + shake() * 6;
      head.rotation.set(shake() * 8, glance, -swell * 0.3 + scream * 0.28 + nod.x * 0.05 + kick.x * 0.04);
      // The beak creeps open with the breath, chatters as each A comes, and gapes on the scream.
      const open = Math.max(0.15 + swell * 0.32 + quiver * 0.14 + Math.sin(t * 40) * tremble * 14, scream * 1.1, since < 0.05 ? 1 : 0);
      upper.rotation.z = open * 0.26;
      lower.rotation.z = -open * 0.62;
      mouth.scale.y = 0.5 + open * 1.4;
      tongue.position.y = -0.008 - open * 0.012;
      // Eyes: pupils wander when idle, shrink and judder with the breath, blow wide on the scream.
      for (const e of eyes) {
        e.pupil.position.set(0.002 + glance * 0.002 + shake(), shake(), 0.0038);
        e.pupil.scale.set(1, 1, 0.5).multiplyScalar(Math.max(0.4, 1 - k * 0.6 + scream * 0.7));
        e.sclera.scale.set(1, Math.max(0.08, 1 - blink * 1.8) * (1 + swell * 0.2 + scream * 0.3), 0.45);
      }
      // Wings: tight on the breath, burst open on the scream and settle; the tail flicks.
      for (const w of wings) {
        const out = Math.max(0, flap.x) * 0.05 + scream * 0.5 + Math.sin(t * 50) * tremble * 6;
        w.pivot.rotation.x = -w.s * (out - swell * 0.03);
        w.pivot.rotation.y = w.s * (0.08 + scream * 0.25);
        w.pivot.rotation.z = scream * 0.3 + flap.x * 0.02;
      }
      tail.rotation.z = Math.sin(t * 1.6) * 0.05 + kick.x * 0.08 + swell * 0.12 + Math.sin(t * 30) * tremble * 8;
      g.position.x = -kick.x * 0.012;
      for (const l of legParts) l.shin.rotation.z = -0.04 * swell + Math.sin(t * 60) * tremble * 2;
      // The balloon: a pop each time an A comes, a tremble that grows with the breath, and on the
      // scream it blows up and vanishes as the flying word takes over.
      if (held > 0 || cryOut > 0) {
        if (!cry) { cry = cryBubble(THREE); beakTip.add(cry.sprite); }
        if (held > 0) {
          if (n !== cryN) { cryPop.v += cryN ? 7 : 12; cryN = n; }
          cry.draw(n, isHot(k));
          cryK = k; cryOut = 0.14;
        } else cryOut = Math.max(0, cryOut - dt);
        stepSpring(cryPop, dt);
        const out = held > 0 ? 0 : 1 - cryOut / 0.14;
        // Grows in from nothing over the first moment of the breath.
        const intro = held > 0 ? backOut(clamp(held / 0.22, 0, 1)) : 1;
        // The size it is seen at: in the hands it is sized for the screen, on someone else for the world.
        // The model's own scale is taken out, so the gull's size never changes the balloon's.
        beakTip.getWorldScale(tmpS);
        const size = (st.eye ? 0.26 * (0.8 + 0.4 * cryK) : 2.0 * (0.75 + 0.6 * cryK)) / (tmpS.x || 1);
        const sc = size * (intro + cryPop.x * 0.06 + out * 0.45) * (1 + (isHot(cryK) ? Math.sin(t * 26) * 0.025 : 0));
        cry.sprite.scale.set(sc, (sc * CH) / CW, 1);
        const j = (st.eye ? 0.0012 : 0.01) * (0.2 + cryK * cryK * 2) / (tmpS.x || 1);
        cry.sprite.position.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, 0);
        cry.mat.opacity = 1 - out;
        cry.mat.depthTest = !st.eye;
        cry.sprite.visible = true;
        if (held <= 0 && cryOut <= 0) { cry.sprite.visible = false; cryN = 0; cryPop.x = cryPop.v = 0; }
      }
      lastN = n;
    };
    g.userData.tick(0, {});
    // Turned a little so the one holding it sees its face in profile: the eye, the beak, the letters.
    const holder = new THREE.Group();
    g.rotation.y = 0.42;
    holder.add(g);
    holder.userData = g.userData;
    return holder;
  }

  // ---- the words in flight, burst and on the floor ----
  class MeeuwFx {
    constructor(fx) {
      const THREE = (this.THREE = fx.THREE);
      this.fx = fx; this.scene = fx.scene;
      this.S = shared(THREE);
      this.mats = letterMats(THREE, this.S);
      this.flying = new Map(); // projectile -> word
      this.loose = [];         // dropped or burst words
      this.feathers = [];
      const fs = new THREE.Shape(); fs.moveTo(0, 0.5); fs.quadraticCurveTo(0.24, 0.1, 0.06, -0.5); fs.lineTo(-0.06, -0.5); fs.quadraticCurveTo(-0.22, 0.1, 0, 0.5);
      this.featherGeo = new THREE.ExtrudeGeometry(fs, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
      this.featherMat = this.S.toon(0xffffff, 0.35);
      this.featherInk = this.S.ink(0x111111, 0.03);
    }

    // One word in flight, one fading and a feather, to be drawn once while the map loads. The fading paint is kept
    // for good: as long as it is there, no later word's copy has its shader built again.
    warm() {
      const g = new this.THREE.Group(), S = this.S;
      if (!S.faded) S.faded = this.fadeMats();
      for (const m of [this.mats, S.faded]) g.add(wordMesh(this.THREE, S, m, 1, 0.5).group);
      g.add(new this.THREE.Mesh(this.featherGeo, this.featherMat), new this.THREE.Mesh(this.featherGeo, this.featherInk));
      return g;
    }

    // Each word that lingers gets its own paint, so it can fade out by itself.
    fadeMats() {
      const m = this.mats, c = (x) => { const y = x.clone(); y.transparent = true; return y; };
      const ink = m.ink.clone(); ink.onBeforeCompile = m.ink.onBeforeCompile; ink.customProgramCacheKey = m.ink.customProgramCacheKey; ink.transparent = true;
      return { A: m.A.map(c), H: m.H.map(c), ink };
    }

    dispose(root, mats) {
      this.scene.remove(root);
      if (mats) for (const x of [...mats.A, ...mats.H, mats.ink]) x.dispose();
    }

    floorAt(game, x, y, z) {
      const hit = game.raycast3 ? game.raycast3(x, y, z + 4, x, y, z - 3000) : null;
      return hit ? z + 4 - 3004 * hit.t : 0;
    }

    // A missed word comes down and lies flapping; a hit one bursts.
    drop(game, e, burst) {
      const THREE = this.THREE, M = RH.M, h = sizeFor(e.n);
      const mats = this.fadeMats();
      const w = wordMesh(THREE, this.S, mats, shown(e.n), h);
      const root = new THREE.Group();
      this.scene.add(root);
      const fdir = { x: Math.cos(e.a), y: Math.sin(e.a) };
      // The word lies across the line of flight, readable for the one who screamed it.
      const side = { x: -fdir.y, y: fdir.x };
      const x0 = e.x + (e.nx || 0) * 8, y0 = e.y + (e.ny || 0) * 8;
      // The sim stops the row at a wall (e.lo..e.hi along it): letters past it pile up on this side.
      const lo = e.lo !== undefined ? e.lo : -Infinity, hi = e.hi !== undefined ? e.hi : Infinity;
      const parts = w.letters.map((L) => {
        const at = RH.clamp(L.x / M, lo, hi);
        const p = {
          ch: L.ch, x: x0 + side.x * at, y: y0 + side.y * at, z: e.z + rnd(-6, 6),
          vx: (burst ? rnd(-1, 1) * 420 + fdir.x * 200 : rnd(-60, 60) - fdir.x * 40) + (e.nx || 0) * 120,
          vy: (burst ? rnd(-1, 1) * 420 + fdir.y * 200 : rnd(-60, 60) - fdir.y * 40) + (e.ny || 0) * 120,
          vz: burst ? rnd(150, 420) : rnd(20, 120),
          spin: new THREE.Vector3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)), rot: new THREE.Euler(-e.a - Math.PI / 2 + rnd(-0.3, 0.3), 0, 0),
          ground: null, ph: rnd(0, TAU), rate: rnd(9, 15), hop: 0, holder: L.pivot,
        };
        p.rot.set(rnd(-0.4, 0.4), -e.a - Math.PI / 2 + rnd(-0.3, 0.3), rnd(-0.4, 0.4), 'YXZ');
        p.floor = this.floorAt(game, p.x, p.y, Math.max(p.z, 0));
        root.add(L.pivot);
        L.pivot.position.set(0, 0, 0);
        return p;
      });
      // A dropped word lies as long as the sim keeps its letters biting (e.life).
      this.loose.push({ root, parts, t: 0, life: burst ? 1.1 : e.life || 7, burst, mats, yaw: -e.a - Math.PI / 2, h });
      while (this.loose.length > 14) { const o = this.loose.shift(); this.dispose(o.root, o.mats); }
    }

    feather(x, y, z, n) {
      if (this.feathers.length > 60) return;
      const THREE = this.THREE;
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(this.featherGeo, this.featherMat);
        m.add(new THREE.Mesh(this.featherGeo, this.featherInk));
        m.scale.setScalar(rnd(0.07, 0.11));
        m.position.set(x, y, z);
        this.scene.add(m);
        this.feathers.push({ m, vx: rnd(-1, 1), vy: rnd(0.4, 1.6), vz: rnd(-1, 1), t: 0, life: rnd(2, 3.2), ph: rnd(0, TAU), spin: rnd(-6, 6) });
      }
    }

    update(game, dt) {
      const M = RH.M, fx = this.fx, THREE = this.THREE;
      for (const e of game.events) {
        if (e.type === 'kaahdrop') this.drop(game, e, false);
        else if (e.type === 'kaahhit') {
          this.drop(game, e, true);
          fx.smoke.add(e.x * M, e.z * M, e.y * M, 0, 0.5, 0, { color: 0xffffff, size: 0.4, end: 1.6 + e.n * 0.05, life: 0.5, alpha: 0.6, drag: 3 });
          this.feather(e.x * M, e.z * M, e.y * M, 4);
        } else if (e.type === 'shot' && e.weapon === 'meeuw') {
          const p = game.players[e.id], m = fx.muzzle(p);
          // Breath out of the beak, a few feathers knocked loose.
          for (let i = 0; i < 4 + e.n / 3; i++) fx.smoke.add(m.x, m.y, m.z, Math.cos(e.a) * rnd(0.5, 2), rnd(0, 0.6), Math.sin(e.a) * rnd(0.5, 2), { color: 0xf8f6ee, size: 0.1, end: 0.6 + e.n * 0.02, life: rnd(0.4, 0.8), alpha: 0.35, drag: 3, soft: true });
          this.feather(m.x, m.y + 0.1, m.z, 1 + Math.floor(e.n / 8));
        }
      }
      // Words in flight: they grow out of the beak, rock to show their depth, wave like a shout, and the A's tremble.
      const live = this.live || (this.live = new Set());
      live.clear();
      for (const b of game.projectiles) {
        if (b.type !== 'meeuw') continue;
        live.add(b);
        let f = this.flying.get(b);
        if (!f) {
          f = wordMesh(THREE, this.S, this.mats, shown(b.n), sizeFor(b.n));
          f.n = b.n;
          f.root = new THREE.Group();
          f.root.add(f.group);
          this.scene.add(f.root);
          const p = game.players[b.owner], m = fx.muzzle(p);
          f.off = [m.x - b.ox * M, m.y - b.oz * M, m.z - b.oy * M];
          this.flying.set(b, f);
        }
        const age = Math.max(0, game.time - b.born), travelled = Math.hypot(b.x - b.ox, b.y - b.oy, b.z - b.oz) * M;
        const fade = Math.max(0, 1 - travelled / 5);
        f.root.position.set(b.x * M + f.off[0] * fade, b.z * M + f.off[1] * fade, b.y * M + f.off[2] * fade);
        // Front to the one who screamed it, standing up, rocking from side to side so the depth shows.
        const yaw = Math.atan2(b.vy, b.vx), pitch = Math.atan2(b.vz, Math.hypot(b.vx, b.vy));
        f.root.rotation.set(0, -yaw - Math.PI / 2 + Math.sin(age * 4) * 0.45, 0, 'YXZ');
        f.root.rotateX(pitch * 0.5);
        f.root.rotateZ(Math.sin(age * 5) * 0.1);
        f.root.scale.setScalar(Math.min(1, 0.12 + age * 4));
        f.group.position.y = -f.h * 0.5;
        for (const L of f.letters) {
          const wave = Math.sin(age * 16 - L.i * 0.7);
          L.pivot.position.y = wave * f.h * 0.14;
          L.pivot.rotation.set(Math.sin(age * 9 + L.i) * 0.15, Math.sin(age * 7 + L.i * 1.3) * 0.25, L.ch === 'A' ? Math.sin(age * 31 + L.i * 2.1) * 0.2 : wave * 0.08);
          L.pivot.scale.setScalar(L.ch === 'A' ? 1 + Math.sin(age * 22 + L.i) * 0.1 : 1.08);
        }
        if (Math.random() < dt * 20) fx.smoke.add(f.root.position.x, f.root.position.y, f.root.position.z, rnd(-0.2, 0.2), rnd(-0.1, 0.2), rnd(-0.2, 0.2), { color: 0xffffff, size: 0.12 + f.n * 0.01, end: 0.4 + f.n * 0.02, life: 0.5, alpha: 0.25, drag: 2, soft: true });
      }
      for (const [b, f] of this.flying) if (!live.has(b)) { this.scene.remove(f.root); this.flying.delete(b); }

      // Dropped words: fall, land face up, then flap on the floor like stranded birds, slower and slower, and fade.
      for (let wi = this.loose.length - 1; wi >= 0; wi--) {
        const o = this.loose[wi];
        o.t += dt;
        const left = o.life - o.t;
        if (left <= 0) { this.dispose(o.root, o.mats); this.loose.splice(wi, 1); continue; }
        const op = Math.min(1, left / (o.burst ? 0.6 : 1.5));
        for (const x of o.mats.A) x.opacity = op;
        for (const x of o.mats.H) x.opacity = op;
        o.mats.ink.opacity = op;
        for (const p of o.parts) {
          const hd = p.holder;
          if (!p.ground) {
            p.vz -= 900 * dt;
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
            p.rot.x += p.spin.x * dt * (o.burst ? 1 : 0.4); p.rot.z += p.spin.z * dt * (o.burst ? 1 : 0.4);
            if (!o.burst && p.z <= p.floor + 1) {
              p.z = p.floor + 1;
              p.ground = { t: 0, yaw: o.yaw + rnd(-0.35, 0.35) };
            }
            hd.position.set(p.x * M, p.z * M, p.y * M);
            hd.rotation.copy(p.rot);
            continue;
          }
          const gt = (p.ground.t += dt);
          // Flapping: the letter lifts off the floor from its bottom edge and slaps back down, with hops.
          const strength = Math.pow(Math.max(0, 1 - gt / (o.life * 0.85)), 2);
          const beat = Math.sin(gt * p.rate + p.ph);
          const lift = Math.max(0, beat) * (0.25 + 0.85 * strength);
          if (beat > 0.95 && strength > 0.2 && Math.random() < 0.1) p.hop = 0.12 * strength;
          p.hop = Math.max(0, p.hop - dt * 0.5);
          const hop = Math.sin(Math.min(1, p.hop / 0.12) * Math.PI) * 0.08 * strength;
          p.x += Math.sin(gt * 3 + p.ph) * 6 * strength * dt; p.y += Math.cos(gt * 2.3 + p.ph) * 6 * strength * dt;
          // Lying on its back, its thickness on the floor.
          hd.position.set(p.x * M, p.floor * M + o.h * DEPTH * 0.5 + 0.04 + hop, p.y * M);
          hd.rotation.set(0, p.ground.yaw, 0, 'YXZ');
          hd.rotateX(-Math.PI / 2 + lift);
          hd.rotateZ(Math.sin(gt * p.rate * 0.5 + p.ph) * 0.12 * strength);
        }
      }
      // Loose feathers rock down through the air.
      for (let i = this.feathers.length - 1; i >= 0; i--) {
        const q = this.feathers[i];
        q.t += dt;
        if (q.t > q.life) { this.scene.remove(q.m); this.feathers.splice(i, 1); continue; }
        q.vy = Math.max(-0.35, q.vy - dt * 3);
        q.vx *= Math.exp(-dt * 2); q.vz *= Math.exp(-dt * 2);
        const sway = Math.sin(q.t * 4 + q.ph);
        q.m.position.x += (q.vx + sway * 0.5) * dt; q.m.position.y += q.vy * dt; q.m.position.z += (q.vz + Math.cos(q.t * 4 + q.ph) * 0.3) * dt;
        q.m.rotation.set(sway * 0.8, q.t * q.spin, Math.cos(q.t * 4 + q.ph) * 0.6);
      }
    }
  }

  RH.meeuw = { build, countA, word };
  RH.MeeuwFx = MeeuwFx;

  // ---- sound: the breath, a peep for each new A, and the cry itself, one squawk per A ----
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    S.squawk = function (n, v, pan, at) {
      // "K": a hard click. Then every A is a short gull "kah" pulse, sliding down, with a rasp.
      this.hiss(0.5 * v, 0.04, 3000, 'bandpass', pan, 3, at);
      this.tone(0.25 * v, 0.05, 1600, 900, 'square', pan, at);
      const step = 0.085;
      for (let i = 0; i < n; i++) {
        const d = at + 0.04 + i * step, f = 1250 - Math.min(450, i * 18) + (i % 2) * 90;
        this.tone(0.2 * v, step * 1.4, f * 1.18, f * 0.82, 'sawtooth', pan, d, 0.008);
        this.tone(0.12 * v, step * 1.3, f * 2.02, f * 1.5, 'triangle', pan, d, 0.008);
        this.hiss(0.08 * v, step, f * 2.6, 'bandpass', pan, 4, d);
      }
      // "H!!": the breath running out.
      const end = at + 0.04 + n * step;
      this.hiss(0.32 * v, 0.28, 1800, 'bandpass', pan, 0.9, end);
      this.tone(0.14 * v, 0.2, 700, 380, 'sawtooth', pan, end, 0.01);
    };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !game) return;
      const base = quiet ? 0.25 : 1;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const ev of events) {
        if (ev.type !== 'kaahtick' && ev.type !== 'kaahdrop' && ev.type !== 'kaahhit' && !(ev.type === 'shot' && ev.weapon === 'meeuw') && !(ev.type === 'charge' && ev.weapon === 'meeuw')) continue;
        let v = base, pan = 0;
        this.mf = 0;
        if (ear && ev.x !== undefined && ev.id !== ear.id) {
          const s = RH.spatial(ev, ear, ev.type === 'shot' || ev.type === 'kaahhit' ? 'normal' : 'quiet', game, true);
          pan = s.pan; v *= s.gain; this.mf = s.mf;
        }
        if (v <= 0) continue;
        this.wet = 0.2;
        if (ev.type === 'shot') this.squawk(ev.n || 1, v * 0.9, pan, 0);
        else if (ev.type === 'charge') { this.tone(0.06 * v, 0.3, 300, 520, 'triangle', pan, 0, 0.1); this.hiss(0.08 * v, 0.35, 900, 'bandpass', pan, 1.5); }
        else if (ev.type === 'kaahtick') this.tone((0.04 + ev.n * 0.002) * v, 0.06, 500 + ev.n * 30, 560 + ev.n * 34, 'square', pan, 0, 0.004);
        else if (ev.type === 'kaahhit') { this.hiss(0.4 * v, 0.12, 1400, 'lowpass', pan); this.tone(0.3 * v, 0.15, 260, 90, 'sine', pan); this.hiss(0.2 * v, 0.3, 4000, 'highpass', pan, 0.7, 0.03); }
        else if (ev.type === 'kaahdrop') { for (let i = 0; i < 5; i++) this.hiss(0.06 * v, 0.03, 900 + i * 250, 'bandpass', pan, 3, 0.15 + i * 0.07 + Math.random() * 0.04); }
      }
    };
  }


  // ---- HUD: a slim breath bar under the crosshair, up to fifteen seconds, with the A count ----
  if (RH.Hud) {
    const H = RH.Hud.prototype, orig = H.update;
    H.update = function (game, view, dt) {
      orig.call(this, game, view, dt);
      for (const pane of this.panes) {
        const me = game.players[pane.id];
        const on = me && me.alive && game.weaponOf(me) === 'meeuw' && me.charge > 0;
        if (!pane.kaah && !on) continue;
        if (!pane.kaah) {
          const box = document.createElement('div');
          box.style.cssText = 'position:absolute;left:50%;top:62%;transform:translate(-50%,-50%);pointer-events:none;z-index:6;opacity:0;transition:opacity .15s;display:flex;align-items:center;gap:8px';
          const bar = document.createElement('div');
          bar.style.cssText = 'width:180px;height:8px;border:2px solid #111;background:rgba(255,255,255,.3);border-radius:6px;overflow:hidden;box-shadow:2px 2px 0 #111';
          const fill = document.createElement('div');
          fill.style.cssText = 'height:100%;width:0;background:linear-gradient(90deg,#ffd63a,#f6a21b,#ff4f2e)';
          bar.appendChild(fill);
          const count = document.createElement('div');
          count.style.cssText = "font:900 italic 18px/1 Impact,'Arial Black',sans-serif;color:#ffd63a;-webkit-text-stroke:1px #111;text-shadow:2px 2px 0 #111;min-width:40px";
          box.append(bar, count);
          pane.node.appendChild(box);
          pane.kaah = { box, fill, count, n: -1 };
        }
        const K = pane.kaah;
        K.box.style.opacity = on ? 1 : 0;
        if (!on) continue;
        const n = countA(me.charge), k = me.charge / HOLD;
        if (n !== K.n) { K.n = n; K.count.textContent = n + '×A'; }
        const shake = k * k * 4;
        K.box.style.transform = `translate(calc(-50% + ${((Math.random() - 0.5) * shake).toFixed(1)}px),calc(-50% + ${((Math.random() - 0.5) * shake).toFixed(1)}px))`;
        K.fill.style.width = (k * 100).toFixed(1) + '%';
      }
    };
  }
})(globalThis.RH = globalThis.RH || {});
