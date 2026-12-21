// The cinema map: the Majestic, a picture palace on a high street that died around it, shut for years.
// Two screens (the big house with its balcony and projection booth, and a small one half fallen in), a
// grand lobby with its concession stand and chandelier, the foyer and box office, and the back of house.
//
// Contract (as src/beach.js): RH.World hands over here when arena.layout.theme === 'cinema'.
//   world.scene, world.kit, world.sync(game, time) -> true when shadows need redrawing,
//   world.exposure, world.envScene, world.lamps (warm light on the gun in hand), world.gunKey.
// Units: sim x,y on the ground (y south), z up, 40 = 1 m. Three.js position = (x*M, z*M, y*M).
// Symmetry is 'mirror' (x -> -x). layout.cinema holds the numbers this file builds the rooms from.
//
// It is never quite still: the power comes and goes on a cycle every screen shares (it runs off the match
// clock), and while it is on the house lights stutter up, the chandelier burns, the neon buzzes, the
// arcade wakes, the popcorn kettle turns and the projector in the booth rolls a reel on the big screen
// (whose light floods the stalls) until the film burns through and the breaker trips again. Daylight comes
// in shafts through the holes in the roof, dust turning in it. Pigeons roost on the proscenium and the
// chandelier and scatter at gunfire. The chandelier swings when a shot clips it, bullets punch holes in
// the screen, water drips into puddles, loose cables spark, and plaster sifts down where a shot hits the
// ceiling.
(function (RH) {
  'use strict';

  const M = 1 / 40;
  const TAU = Math.PI * 2;
  const ENV = 0.3;

  // ---------------------------------------------------------------------------------------------
  // Painting: every surface is drawn into canvases once, when the map is built.
  // ---------------------------------------------------------------------------------------------
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function makeNoise(seed) {
    const r = RH.rng(seed), N = 256, v = new Float32Array(N * N);
    for (let i = 0; i < v.length; i++) v[i] = r();
    const noise = (x, y, p) => {
      p = p ? Math.round(p) : 256;
      let xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      xi %= p; if (xi < 0) xi += p;
      yi %= p; if (yi < 0) yi += p;
      let x1 = xi + 1; if (x1 >= p) x1 = 0;
      let y1 = yi + 1; if (y1 >= p) y1 = 0;
      const r0 = (yi & 255) << 8, r1 = (y1 & 255) << 8;
      xi &= 255; x1 &= 255;
      const a = v[r0 + xi], b = v[r0 + x1], c = v[r1 + xi], d = v[r1 + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    const fbm = (x, y, p, oct) => {
      let s = 0, amp = 0.5, tot = 0;
      for (let i = 0; i < (oct || 4); i++) { s += noise(x, y, p) * amp; tot += amp; x *= 2; y *= 2; p *= 2; amp *= 0.5; }
      return s / tot;
    };
    return { noise, fbm, r };
  }
  const hex = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rgb = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a === undefined ? 1 : a})`;

  // Per-pixel pass over a canvas (drawn first with paths): fn(x, y, [r,g,b], out) edits the colour in
  // place and may set out[3] (a bump value 0..1). Returns {map, bump}.
  function grade(c, fn, withBump) {
    const w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true }), img = g.getImageData(0, 0, w, h), d = img.data;
    let bc = null, bimg = null, bd = null;
    if (withBump) { bc = canvas(w, h); bimg = bc.getContext('2d').createImageData(w, h); bd = bimg.data; }
    const col = [0, 0, 0, 0.5];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      col[0] = d[i]; col[1] = d[i + 1]; col[2] = d[i + 2]; col[3] = 0.5;
      fn(x, y, col);
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
      if (bd) { const b = clamp01(col[3]) * 255; bd[i] = bd[i + 1] = bd[i + 2] = b; bd[i + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    if (bc) bc.getContext('2d').putImageData(bimg, 0, 0);
    return { map: c, bump: bc };
  }

  // Grime common to every wall: damp rising from the floor with a tide line, water run from above,
  // a few cracks, scuffs at hip height. t: how bad.
  const set3 = (c, v) => { c[0] = v[0]; c[1] = v[1]; c[2] = v[2]; };
  function grime(nz, x, y, w, h, c, t, o, dry) {
    const v = y / h;
    const damp = nz.fbm(x / w * 3, 5.1, 3, 3);
    const tide = dry !== false ? 9 : 0.78 + damp * 0.12; // the damp line only on textures that span a whole wall
    if (v > tide) set3(c, mixc(c, [c[0] * 0.55, c[1] * 0.52, c[2] * 0.46], (0.55 + nz.noise(x * 0.06, y * 0.06, 64) * 0.4) * t));
    else if (v > tide - 0.012) set3(c, mixc(c, [92, 74, 56], 0.45 * t));
    // (Streaks from the leaks are laid on in world space by the age shader, so they never repeat.)
    const crack = Math.abs(nz.fbm(x / w * 7 + 9, y / h * 7, 7, 5) - 0.5);
    // Hairline cracks, only in patches (contours everywhere read as a map).
    if (crack < 0.0022 * t && nz.fbm(x / w * 2 + 20, y / h * 2, 2, 2) > 0.6) { c[0] *= 0.86; c[1] *= 0.85; c[2] *= 0.84; if (o) o[3] = 0.36; }
    const n = nz.noise(x * 0.8, y * 0.8, 256);
    c[0] *= 0.94 + n * 0.1; c[1] *= 0.94 + n * 0.1; c[2] *= 0.94 + n * 0.1;
  }

  const painters = {
    // Painted plaster, two tones split by a dado line (opt.dado: lower colour, opt.line: line height 0..1 from top).
    plaster(seed, top, opt) {
      opt = opt || {};
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
      const a = hex(top), b = hex(opt.dado || top), line = opt.line || 0.64;
      return grade(c, (x, y, col) => {
        const v = y / H, f = nz.fbm(x / W * 5, y / H * 5, 5, 4);
        let k = v > line ? b : a;
        k = k.map((q) => q * (0.9 + f * 0.16));
        if (opt.dado && Math.abs(v - line) < 0.008) k = k.map((q) => q * 0.7);
        // Paint coming away in maps, plaster under it.
        // Paint coming away in big ragged sheets (not spots): a slow field with a torn edge.
        const peel = nz.fbm(x / W * 3 + 3, y / H * 3, 3, 4) + (nz.noise(x * 0.35, y * 0.35, 256) - 0.5) * 0.07;
        const pt = (opt.peel || 0.3) - 0.08;
        if (peel < pt) k = mixc(k, [196, 186, 168].map((q) => q * (0.86 + f * 0.2)), 0.85);
        else if (peel < pt + 0.008) k = k.map((q) => q * 0.8);
        else if (peel < pt + 0.03) k = k.map((q) => q * 1.04);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        grime(nz, x, y, W, H, col, opt.grime === undefined ? 1 : opt.grime, col, opt.dry);
        col[3] = 0.45 + f * 0.15 - (peel < pt ? 0.1 : 0);
      }, true);
    },
    // Damask wallpaper over a dark wood wainscot (the lower 28%). Strips peel away and hang.
    damask(seed, ground, ink, withWain) {
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
      const G = hex(ground), I = hex(ink);
      g.fillStyle = rgb(G); g.fillRect(0, 0, W, H);
      // Ogee lattice of a palmette, repeat 128 x 160, printed tone-on-tone (the gold only a sheen in it).
      const Ik = mixc(I, G, 0.5), Il = mixc(I, G, 0.25);
      const leaf = (x, y, len, wid, ang) => {
        g.save(); g.translate(x, y); g.rotate(ang);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(wid, -len * 0.5, 0, -len); g.quadraticCurveTo(-wid, -len * 0.5, 0, 0); g.fill();
        g.restore();
      };
      const motif = (cx, cy, s) => {
        g.save(); g.translate(cx, cy); g.scale(s, s);
        g.fillStyle = rgb(Ik, 0.75);
        // The body: a tall pointed ogee.
        g.beginPath();
        g.moveTo(0, -64);
        g.bezierCurveTo(16, -44, 30, -20, 12, 2); g.bezierCurveTo(30, 22, 18, 46, 0, 62);
        g.bezierCurveTo(-18, 46, -30, 22, -12, 2); g.bezierCurveTo(-30, -20, -16, -44, 0, -64);
        g.fill();
        // A palmette inside it: leaves fanning up from a cup, cut in the ground colour.
        g.fillStyle = rgb(G, 0.9);
        for (let k = -3; k <= 3; k++) leaf(0, 26, 34 - Math.abs(k) * 4, 4.5, k * 0.26);
        g.beginPath(); g.moveTo(-12, 30); g.quadraticCurveTo(0, 42, 12, 30); g.lineTo(8, 34); g.quadraticCurveTo(0, 40, -8, 34); g.fill();
        g.fillStyle = rgb(Il, 0.8);
        leaf(0, -18, 30, 6, 0);
        // Acanthus scrolls off each side, ending in curled leaves.
        g.strokeStyle = rgb(Ik, 0.7); g.lineWidth = 2.5; g.fillStyle = rgb(Ik, 0.7);
        for (const sx of [-1, 1]) {
          g.beginPath(); g.moveTo(sx * 8, -30); g.bezierCurveTo(sx * 34, -46, sx * 50, -16, sx * 32, 4); g.bezierCurveTo(sx * 22, 14, sx * 30, 30, sx * 44, 26); g.stroke();
          leaf(sx * 32, 4, 16, 5, sx * 2.2);
          leaf(sx * 44, 26, 14, 5, sx * 1.3);
          leaf(sx * 30, -38, 14, 4, sx * -0.9);
        }
        // Small lozenge where the lattice crosses.
        g.fillStyle = rgb(Il, 0.6);
        g.beginPath(); g.moveTo(64, 74); g.lineTo(70, 80); g.lineTo(64, 86); g.lineTo(58, 80); g.fill();
        g.restore();
      };
      for (let j = -1; j < 5; j++) for (let i = -1; i < 6; i++) motif(i * 128 + (j % 2 ? 64 : 0), j * 160 + 80, 1);
      // Thin gilt pinstripe either side of each motif column.
      g.fillStyle = rgb(I, 0.22);
      for (let i = 0; i < 8; i++) g.fillRect(i * 64 + 31, 0, 2, H);
      const wain = withWain ? H * 0.72 : H * 9;
      return grade(c, (x, y, col) => {
        const v = y / H;
        if (y > wain) {
          // Dark varnished panelling with a moulded cap rail.
          const pan = ((x % 128) < 6 || (x % 128) > 122) ? 0.6 : 1;
          const grain = nz.fbm(x / W * 2, y / H * 30, 2, 3);
          let k = [62, 38, 26].map((q) => q * (0.75 + grain * 0.5) * pan);
          if (y < wain + 10) k = [96, 64, 40].map((q) => q * (y < wain + 3 ? 1.3 : 0.8));
          col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
          col[3] = 0.5 + grain * 0.2;
        } else {
          // Paper: faded where the light reached, seams, a peeled strip showing grey plaster.
          const fade = nz.fbm(x / W * 2, y / H * 2, 2, 3);
          col[0] = col[0] * (0.8 + fade * 0.35); col[1] = col[1] * (0.8 + fade * 0.35); col[2] = col[2] * (0.8 + fade * 0.35);
          // Strips of paper (85 px wide) that have come away from the top, a torn ragged edge.
          const strip = Math.floor(x / 85);
          const peelTop = 0.12 + nz.noise(strip * 3.1, 7, 64) * 0.3 + (nz.fbm(x / W * 14, 3.3, 14, 3) - 0.5) * 0.08;
          const peeled = false; // torn paper is laid on per wall, not per tile
          if (peeled && v < peelTop) {
            const p = nz.fbm(x / W * 6, y / H * 6, 6, 3);
            col[0] = 112 * (0.85 + p * 0.3); col[1] = 104 * (0.85 + p * 0.3); col[2] = 90 * (0.85 + p * 0.3); col[3] = 0.35;
          } else if (peeled && v < peelTop + 0.01) { col[0] *= 1.25; col[1] *= 1.2; col[2] *= 1.15; col[3] = 0.7; }
          else col[3] = 0.55;
          if ((x % 85) < 1) { col[0] *= 0.8; col[1] *= 0.8; col[2] *= 0.8; }
        }
        grime(nz, x, y, W, H, col, 0.9, col, !withWain);
      }, true);
    },
    // Fluted acoustic fabric panels between gilt bands (the big house's side walls).
    acoustic(seed, base) {
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
      const B = hex(base);
      g.fillStyle = rgb(B); g.fillRect(0, 0, W, H);
      // In every bay a stencilled fountain, a shade darker than the cloth: a stepped stem, three arcs
      // of spray falling either side, a sunburst over it.
      const S = rgb(B.map((q) => q * 0.72)), S2 = rgb(mixc(B, [176, 140, 80], 0.35));
      for (let i = 0; i < 4; i++) {
        g.save(); g.translate(i * 128 + 64, 300);
        g.fillStyle = S;
        for (let k = 0; k < 4; k++) g.fillRect(-14 + k * 3, -k * 14, 28 - k * 6, 14);
        g.strokeStyle = S; g.lineWidth = 4;
        for (let k = 0; k < 3; k++) for (const e of [-1, 1]) { g.beginPath(); g.moveTo(0, -58); g.quadraticCurveTo(e * (22 + k * 10), -96 - k * 8, e * (34 + k * 9), -20 + k * 10); g.stroke(); }
        g.strokeStyle = S2; g.lineWidth = 2;
        for (let k = 0; k < 9; k++) { const t = Math.PI + (k / 8) * Math.PI; g.beginPath(); g.moveTo(Math.cos(t) * 30, -120 + Math.sin(t) * 30); g.lineTo(Math.cos(t) * 46, -120 + Math.sin(t) * 46); g.stroke(); }
        g.fillStyle = S2; g.beginPath(); g.arc(0, -120, 12, Math.PI, 0); g.fill();
        g.restore();
      }
      return grade(c, (x, y, col) => {
        const u = (x % 128) / 128, v = y / H;
        let k;
        if (u < 0.06 || u > 0.94) k = [128, 100, 58].map((q) => q * (0.7 + nz.noise(x * 0.3, y * 0.05, 128) * 0.5));
        else {
          const flute = 0.82 + Math.sin(u * TAU * 6) * 0.08;
          k = [col[0], col[1], col[2]].map((q) => q * flute * (0.88 + nz.fbm(x / W * 6, y / H * 6, 6, 3) * 0.22));
        }
        if (v > 0.495 && v < 0.505) k = k.map((q) => q * 0.6);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        grime(nz, x, y, W, H, col, 0.7, col, true);
        col[3] = u < 0.06 || u > 0.94 ? 0.8 : 0.4 + Math.sin(u * TAU * 6) * 0.1;
      }, true);
    },
    // Velvet: nap that catches light unevenly, worn shiny patches, moth holes.
    velvet(seed, color) {
      const nz = makeNoise(seed), W = 256, H = 256, c = canvas(W, H);
      const C = hex(color);
      return grade(c, (x, y, col) => {
        const f = nz.fbm(x / W * 4, y / H * 4, 4, 4), n = nz.noise(x * 1.3, y * 1.3, 256);
        let k = C.map((q) => q * (0.7 + f * 0.5 + (n - 0.5) * 0.12));
        const worn = nz.fbm(x / W * 2 + 5, y / H * 2, 2, 3);
        if (worn > 0.62) k = mixc(k, [k[0] * 1.3 + 20, k[1] * 1.1 + 14, k[2] * 1.05 + 12], (worn - 0.62) * 2);
        if (nz.noise(x * 0.4, y * 0.4, 128) > 0.93) k = [34, 22, 18];
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        col[3] = 0.5 + f * 0.3;
      }, true);
    },
    // The house carpet, woven to a regular repeat as an Axminster would be: style 0 a diamond trellis
    // with a sunburst medallion in every diamond and a stepped knot where the lines cross (the big
    // house and the lobby); style 1 overlapping fans in rows (the small house). Trodden grey in the lanes.
    carpet(seed, field, a, b, style) {
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
      const F = hex(field), A = mixc(hex(a), F, 0.22), Bc = mixc(hex(b), F, 0.28), D = F.map((q) => q * 0.66), Lt = mixc(F, [228, 206, 160], 0.16);
      g.fillStyle = rgb(F); g.fillRect(0, 0, W, H);
      if (style === 1) {
        // Fans: each a nest of rings, every row laid over the one above (the repeat closes on 64 x 32).
        for (let j = -2; j <= 17; j++) for (let i = -1; i <= 8; i++) {
          const cx = i * 64 + (j & 1 ? 32 : 0), cy = j * 32;
          const rings = [[32, Lt], [30, D], [24, Bc], [21, F], [14, A], [11, F], [5, Bc]];
          for (const [rr, cc] of rings) { g.fillStyle = rgb(cc); g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.fill(); }
        }
      } else {
        // The trellis: two sets of diagonals, a dark double line.
        g.lineCap = 'butt';
        for (const [lw, cc] of [[9, D], [3, mixc(A, F, 0.25)], [1, Lt]]) {
          g.strokeStyle = rgb(cc); g.lineWidth = lw;
          for (let k = -4; k <= 8; k++) {
            g.beginPath(); g.moveTo(k * 128, 0); g.lineTo(k * 128 + 512, 512); g.stroke();
            g.beginPath(); g.moveTo(k * 128, 0); g.lineTo(k * 128 - 512, 512); g.stroke();
          }
        }
        for (let m = -1; m <= 8; m++) for (let n = -1; n <= 8; n++) {
          const x = m * 64, y = n * 64;
          g.save(); g.translate(x, y);
          if ((m + n) & 1) {
            // A fine line round the inside of the diamond.
            g.strokeStyle = rgb(A, 0.7); g.lineWidth = 1.5;
            g.beginPath(); g.moveTo(0, -50); g.lineTo(50, 0); g.lineTo(0, 50); g.lineTo(-50, 0); g.closePath(); g.stroke();
            // The medallion: a ring, sixteen rays, eight petals, a light boss; dots on the axes.
            g.fillStyle = rgb(D); g.beginPath(); g.arc(0, 0, 27, 0, TAU); g.fill();
            g.strokeStyle = rgb(A); g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 25, 0, TAU); g.stroke();
            g.strokeStyle = rgb(Bc); g.lineWidth = 1.6;
            for (let k = 0; k < 16; k++) { const t = (k / 16) * TAU; g.beginPath(); g.moveTo(Math.cos(t) * 8, Math.sin(t) * 8); g.lineTo(Math.cos(t) * 20, Math.sin(t) * 20); g.stroke(); }
            g.fillStyle = rgb(Bc);
            for (let k = 0; k < 8; k++) { const t = (k / 8) * TAU + TAU / 16; g.beginPath(); g.ellipse(Math.cos(t) * 32, Math.sin(t) * 32, 6, 2.6, t, 0, TAU); g.fill(); }
            g.fillStyle = rgb(Lt); g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill();
            g.fillStyle = rgb(A);
            for (let k = 0; k < 4; k++) { const t = (k / 4) * TAU; g.beginPath(); g.arc(Math.cos(t) * 41, Math.sin(t) * 41, 2.6, 0, TAU); g.fill(); }
          } else {
            // Where the lines cross: a stepped square knot.
            g.rotate(Math.PI / 4);
            for (const [s, cc] of [[13, D], [10, Bc], [6.5, F], [3.5, A]]) { g.fillStyle = rgb(cc); g.fillRect(-s, -s, 2 * s, 2 * s); }
          }
          g.restore();
        }
      }
      // A faint abrash: the dye lots of the wool never quite matched, so the field bands across.
      for (let y = 0; y < H; y += 2) { g.fillStyle = 'rgba(0,0,0,' + (0.03 + 0.03 * Math.sin(y / H * TAU * 3 + seed)) + ')'; g.fillRect(0, y, W, 2); }
      return grade(c, (x, y, col) => {
        // The pile: tufts in rows (the weave), soft variation, no blotches.
        const f = nz.fbm(x / W * 6, y / H * 6, 6, 3), n = nz.noise(x * 1.7, y * 1.7, 256), tuft = ((x & 1) ^ (y & 1)) ? 0.97 : 1.03;
        const k = (0.84 + f * 0.16 + (n - 0.5) * 0.12) * tuft;
        col[0] *= k; col[1] *= k; col[2] *= k;
        // Trodden flat and faded to a brownish grey where the feet went; the pattern half gone there.
        const worn = smooth(0.52, 0.76, nz.fbm(x / W * 2 + 31, y / H * 2, 2, 4));
        const lum = (col[0] + col[1] + col[2]) / 3;
        set3(col, mixc(col, [lum * 0.85 + 22, lum * 0.78 + 16, lum * 0.7 + 12], worn * 0.6));
        const stain = nz.fbm(x / W * 3 + 11, y / H * 3, 3, 4);
        if (stain > 0.64) { const t = Math.min(1, (stain - 0.64) * 3); col[0] = col[0] * (1 - t * 0.5) + 40 * t * 0.3; col[1] *= 1 - t * 0.45; col[2] *= 1 - t * 0.5; }
        col[3] = 0.42 + n * 0.12 + (tuft - 1) * 2;
      }, true);
    },
    // Floorboards laid properly: each row its own run of planks with butt joints staggered from the next
    // row, two nail heads by every joint, a hairline gap between rows, the grain running with the plank,
    // a knot now and then. opt.paint: stage black, worn through to the timber where feet went.
    boards(seed, base, opt) {
      opt = opt || {};
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), n = opt.n || 8, bw = H / n;
      const B = hex(base), rr = RH.rng(seed * 7 + 1);
      // Per row: which plank each x falls in, and how far it is from the nearest joint (wrapping).
      const rows = [];
      for (let b = 0; b < n; b++) {
        const joints = [];
        let x = rr() * 200;
        while (x < W - 60) { joints.push(x); x += 150 + rr() * 210; }
        if (!joints.length) joints.push(0);
        const seg = new Int16Array(W), dist = new Float32Array(W), knot = [];
        for (let px = 0; px < W; px++) {
          let best = 1e9, s = joints.length - 1;
          for (let k = 0; k < joints.length; k++) {
            const d = Math.abs(px - joints[k]), dw = Math.min(d, W - d);
            if (dw < best) best = dw;
            if (px >= joints[k]) s = k;
          }
          seg[px] = s + b * 31; dist[px] = best;
        }
        for (let k = 0; k < joints.length; k++) if (rr() < 0.35) knot.push([(joints[k] + 40 + rr() * 80) % W, b * bw + bw * (0.3 + rr() * 0.4), 3 + rr() * 4]);
        rows.push({ seg, dist, knot });
      }
      return grade(c, (x, y, col) => {
        const b = Math.min(n - 1, Math.floor(y / bw)), t = (y % bw) / bw, R = rows[b], s = R.seg[x], dj = R.dist[x];
        // Grain: long streaks, warped round any knot.
        let wy = 0;
        for (const [kx, ky, kr] of R.knot) { const dx = x - kx, dy = y - ky, d2 = dx * dx * 0.08 + dy * dy; if (d2 < 900) wy += (kr * 6) / (1 + d2 * 0.05) * Math.sign(dy || 1); }
        const grain = nz.fbm((x + s * 97) / W * 2.5, (y + wy + s * 13) / H * 46, 3, 4);
        const ring = 0.5 + 0.5 * Math.sin((y + wy) * 0.9 + grain * 9);
        let k = B.map((q) => q * (0.7 + grain * 0.36 + ring * 0.08) * (0.88 + ((s * 37) % 9) * 0.03));
        for (const [kx, ky, kr] of R.knot) { const d = Math.hypot((x - kx) * 0.6, y - ky); if (d < kr) k = k.map((q) => q * (0.45 + d / kr * 0.4)); }
        if (opt.paint) {
          const wear = nz.fbm(x / W * 4, y / H * 4, 4, 3) + (grain - 0.5) * 0.15;
          if (wear > (opt.cover || 0.42)) k = mixc(k, hex(opt.paint), Math.min(1, (wear - (opt.cover || 0.42)) * 5));
        }
        const edge = t < 0.03 || t > 0.975, joint = dj < 1.1;
        if (edge || joint) k = k.map((q) => q * 0.5);
        else if (t < 0.055 || t > 0.955 || dj < 2.2) k = k.map((q) => q * 0.92);
        // Two nails by each joint, a third of the way in from each edge.
        const nail = dj > 5.5 && dj < 7.5 && (Math.abs(t - 0.3) < 0.03 || Math.abs(t - 0.7) < 0.03);
        if (nail) k = k.map((q) => q * 0.6);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        col[3] = edge || joint ? 0.12 : nail ? 0.42 : 0.52 + grain * 0.06;
      }, true);
    },
    // Marble: veined, polished, cracked here and there.
    marble(seed, base, vein) {
      // Clouded ground, veins as warped ridges (thin, soft, never a contour map), a few fine cracks.
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H);
      const B = hex(base), V = hex(vein), D = B.map((q) => q * 0.78);
      return grade(c, (x, y, col) => {
        const u = x / W, v = y / H;
        const cloud = nz.fbm(u * 3, v * 3, 3, 5);
        const wx = nz.fbm(u * 2 + 5.3, v * 2, 2, 4) - 0.5, wy = nz.fbm(u * 2, v * 2 + 9.1, 2, 4) - 0.5;
        const r1 = 1 - Math.abs(nz.fbm(u * 2 + wx * 1.6, v * 2 + wy * 1.6, 2, 5) * 2 - 1);
        const r2 = 1 - Math.abs(nz.fbm(u * 5 + wx * 3, v * 5 + wy * 3, 5, 4) * 2 - 1);
        let k = mixc(D, B, smooth(0.3, 0.7, cloud));
        k = mixc(k, V, Math.pow(r1, 22) * 0.5 + Math.pow(r2, 40) * 0.25);
        const n = nz.noise(x * 0.9, y * 0.9, 256);
        k = k.map((q) => q * (0.96 + n * 0.06));
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        col[3] = 0.5 - Math.pow(r1, 22) * 0.06;
      }, true);
    },
    // Terrazzo with brass strips in squares.
    terrazzo(seed, base) {
      // Fine marble chips close in tone to the ground, worn smooth and dull, with thin brass dividers.
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
      const r = RH.rng(seed), B = hex(base);
      g.fillStyle = rgb(B); g.fillRect(0, 0, W, H);
      const chips = [[236, 230, 216], [150, 138, 122], [96, 88, 80], [176, 140, 110], [206, 196, 178], [120, 126, 118]];
      for (let i = 0; i < 9000; i++) {
        const s = 0.6 + r() * r() * 3.4, cc = mixc(chips[Math.floor(r() * chips.length)], B, 0.35 + r() * 0.35);
        g.fillStyle = rgb(cc);
        g.beginPath(); g.ellipse(r() * W, r() * H, s, s * (0.45 + r() * 0.55), r() * 3, 0, TAU); g.fill();
      }
      return grade(c, (x, y, col) => {
        if ((x % 256) < 2 || (y % 256) < 2) { col[0] = 118; col[1] = 96; col[2] = 58; col[3] = 0.62; return; }
        const f = nz.fbm(x / W * 4, y / H * 4, 4, 4);
        const k = 0.86 + f * 0.2;
        col[0] *= k; col[1] *= k; col[2] *= k;
        const dirt = nz.fbm(x / W * 2 + 7, y / H * 2, 2, 4);
        if (dirt > 0.55) { const t = Math.min(1, (dirt - 0.55) * 2); col[0] = col[0] * (1 - t * 0.35) + 60 * t * 0.2; col[1] = col[1] * (1 - t * 0.38) + 50 * t * 0.2; col[2] = col[2] * (1 - t * 0.42) + 40 * t * 0.2; }
        // Hairline crazing across the slab, very faint.
        const cr = Math.abs(nz.fbm(x / W * 6 + 3, y / H * 6, 6, 3) - 0.5);
        if (cr < 0.006) { col[0] *= 0.86; col[1] *= 0.85; col[2] *= 0.84; }
        col[3] = 0.5;
      }, true);
    },
    // Square glazed tiles with grout (opt.hex for the hexagon floor mosaic).
    tile(seed, base, opt) {
      opt = opt || {};
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), n = opt.n || 8, s = W / n;
      const B = hex(base);
      return grade(c, (x, y, col) => {
        let gx = x % s, gy = y % s, ti = Math.floor(x / s) * 31 + Math.floor(y / s) * 17;
        let grout = gx < 2 || gy < 2;
        if (opt.hex) {
          const hs = s / 2, row = Math.floor(y / (hs * 1.5)), ox = row % 2 ? hs * 0.866 : 0;
          const cx = ((x + ox) % (hs * 1.732)) - hs * 0.866, cy = (y % (hs * 1.5)) - hs * 0.75;
          grout = Math.abs(cx) > hs * 0.8 || Math.abs(cy) + Math.abs(cx) * 0.577 > hs * 0.82;
          ti = Math.floor((x + ox) / (hs * 1.732)) * 13 + row * 7;
        }
        let k = B.map((q) => q * (0.86 + ((ti * 7919) % 13) / 13 * 0.18));
        // Yellowed glaze in patches, grout gone black with dirt.
        const yel = nz.fbm(x / W * 2 + 8, y / H * 2, 2, 4);
        if (yel > 0.55) k = mixc(k, [k[0] * 0.92, k[1] * 0.84, k[2] * 0.66], Math.min(1, (yel - 0.55) * 3));
        if (grout) k = [k[0] * 0.38, k[1] * 0.37, k[2] * 0.34];
        const crackT = nz.noise(ti * 0.37, 3, 256) > 0.9 && Math.abs(nz.fbm(x / W * 10, y / H * 10, 10, 3) - 0.5) < 0.02;
        if (crackT) k = k.map((q) => q * 0.4);
        if (nz.noise(ti * 0.91, 9, 256) > 0.94 && !grout) k = [70, 66, 60];
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        grime(nz, x, y, W, H, col, opt.grime || 0.6);
        const e = opt.hex ? 9 : Math.min(gx, gy, s - gx, s - gy);
        const craze = Math.abs(nz.fbm(x / W * 18, y / H * 18, 18, 2) - 0.5) < 0.008;
        if (craze && !grout) { col[0] *= 0.9; col[1] *= 0.9; col[2] *= 0.88; }
        col[3] = grout ? 0.15 : 0.36 + smooth(2, 7, e) * 0.28;
      }, true);
    },
    // Vinyl floor tiles, two colours chequered, speckled, worn through in the lanes.
    lino(seed, a, b) {
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), s = W / 4;
      const A = hex(a), Bc = hex(b);
      return grade(c, (x, y, col) => {
        const ch = (Math.floor(x / s) + Math.floor(y / s)) % 2;

        // Marbled through the body of the tile, the streak turned a quarter in every other one.
        const tu = ch ? x / W : y / H, tv = ch ? y / H : x / W;
        const wq = nz.fbm(tu * 3 + 7, tv * 3, 3, 3) - 0.5;
        const ridge = 1 - Math.abs(nz.fbm(tu * 8 + wq * 0.6, tv * 2 + wq, 8, 4) * 2 - 1);
        let k = mixc(ch ? A : Bc, (ch ? A : Bc).map((q) => q * 1.35 + 18), Math.pow(ridge, 14) * 0.32);
        const sp = nz.noise(x * 0.9, y * 0.9, 256);
        k = k.map((q) => q * (0.9 + sp * 0.12));
        if ((x % s) < 1 || (y % s) < 1) k = k.map((q) => q * 0.6);
        const lift = nz.fbm(x / W * 3, y / H * 3, 3, 4);
        if (lift > 0.68) k = mixc(k, [60, 54, 46], 0.8);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        col[3] = 0.5 - (lift > 0.68 ? 0.2 : 0);
      }, true);
    },
    // Bare concrete, power-floated, oil and damp.
    concrete(seed, base) {
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H);
      const B = hex(base);
      return grade(c, (x, y, col) => {
        const f = nz.fbm(x / W * 5, y / H * 5, 5, 5);
        let k = B.map((q) => q * (0.8 + f * 0.3));
        const crack = Math.abs(nz.fbm(x / W * 3 + 4, y / H * 3, 3, 4) - 0.5) < 0.004 && nz.fbm(x / W * 2 + 40, y / H * 2, 2, 2) > 0.6;
        if (crack) k = k.map((q) => q * 0.62);
        if ((x % 256) < 2 || (y % 256) < 2) k = k.map((q) => q * 0.8);
        const pit = nz.noise(x * 1.9, y * 1.9, 256);
        if (pit > 0.88) k = k.map((q) => q * 0.85);
        const oil = nz.fbm(x / W * 2 + 17, y / H * 2, 2, 4);
        if (oil > 0.63) k = mixc(k, [k[0] * 0.45, k[1] * 0.44, k[2] * 0.42], Math.min(1, (oil - 0.63) * 4) * 0.7);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        col[3] = 0.45 + f * 0.2 - (crack ? 0.15 : 0) - (pit > 0.88 ? 0.08 : 0);
      }, true);
    },
    // Painted brick.
    brick(seed, paint) {
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), bh = H / 16, bw = W / 4;
      const P = hex(paint);
      return grade(c, (x, y, col) => {
        const row = Math.floor(y / bh), ox = row % 2 ? bw / 2 : 0, bx = (x + ox) % bw, by = y % bh;
        const mortar = bx < 4 || by < 4;
        const f = nz.fbm(x / W * 6, y / H * 6, 6, 3);
        let k = mortar ? P.map((q) => q * 0.72) : P.map((q) => q * (0.86 + f * 0.2 + ((Math.floor((x + ox) / bw) * 7 + row * 3) % 5) * 0.02));
        // Where the paint has gone the bricks show, each its own fired colour, the mortar grey between.
        const peel = nz.fbm(x / W * 2.5 + 2, y / H * 2.5, 2.5, 4) + (nz.noise(x * 0.3, y * 0.3, 256) - 0.5) * 0.08;
        if (peel < 0.24) {
          const bi = (Math.floor((x + ox) / bw) * 13 + row * 7) % 9;
          k = mortar ? [118, 112, 102] : [150 + bi * 5, 92 + bi * 3, 70 + bi * 2].map((q) => q * (0.8 + f * 0.35));
        } else if (peel < 0.252) k = k.map((q) => q * 0.85);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        grime(nz, x, y, W, H, col, 1, col);
        col[3] = mortar ? 0.15 : 0.6;
      }, true);
    },
    // Suspended ceiling tiles in a steel grid: water-stained, some sagging (their gaps are geometry).
    ceilTile(seed) {
      const nz = makeNoise(seed), W = 256, H = 256, c = canvas(W, H), s = W / 2;
      return grade(c, (x, y, col) => {
        const grid = (x % s) < 3 || (y % s) < 3;
        const ti = Math.floor(x / s) * 3 + Math.floor(y / s);
        let k = grid ? [150, 146, 138] : [196, 190, 176].map((q) => q * (0.9 + nz.noise(x * 1.1, y * 1.1, 256) * 0.1));
        const stain = nz.fbm(x / W * 2 + ti, y / H * 2, 2, 4);
        if (!grid && stain > 0.58) { const t = Math.min(1, (stain - 0.58) * 3); k = mixc(k, [150, 118, 70], t * 0.7); if (Math.abs(stain - 0.6) < 0.006) k = [120, 90, 50]; }
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        col[3] = grid ? 0.8 : 0.4 + nz.noise(x * 2, y * 2, 256) * 0.2;
      }, true);
    },
    // Coffered plaster: deep square coffers with gilt rims and a rosette.
    coffer(seed) {
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H), s = 256;
      return grade(c, (x, y, col) => {
        const u = (x % s) / s, v = (y % s) / s, e = Math.min(u, v, 1 - u, 1 - v);
        let k, b;
        if (e < 0.08) { k = [184, 172, 150]; b = 0.9; }
        else if (e < 0.11) { k = [168, 132, 70]; b = 0.75; }
        else if (e < 0.2) { k = [150, 140, 122].map((q) => q * (0.7 + (e - 0.11) * 3)); b = 0.6 - (e - 0.11) * 3; }
        else { k = [112, 104, 92]; b = 0.3; }
        const d = Math.hypot(u - 0.5, v - 0.5);
        if (d < 0.09) { const pet = 0.5 + 0.5 * Math.cos(Math.atan2(v - 0.5, u - 0.5) * 8); k = [176 * (0.8 + pet * 0.3), 140 * (0.8 + pet * 0.3), 76]; b = 0.5 + pet * 0.4; }
        const f = nz.fbm(x / W * 4, y / H * 4, 4, 4);
        k = k.map((q) => q * (0.82 + f * 0.25));
        const stain = nz.fbm(x / W * 2 + 3, y / H * 2, 2, 4);
        if (stain > 0.62) k = mixc(k, [96, 78, 52], Math.min(1, (stain - 0.62) * 3) * 0.8);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        col[3] = b;
      }, true);
    },
    // The atmospheric ceiling of the big house: a night sky painted over plaster, clouds, flaking.
    sky(seed) {
      const nz = makeNoise(seed), W = 1024, H = 512, c = canvas(W, H), g = c.getContext('2d');
      const r = RH.rng(seed);
      return grade(c, (x, y, col) => {
        const f = nz.fbm(x / W * 4, y / H * 2, 4, 5);
        let k = mixc([14, 20, 44], [30, 40, 74], f);
        const cl = nz.fbm(x / W * 3 + 9, y / H * 1.5, 3, 5);
        if (cl > 0.55) k = mixc(k, [70, 70, 92], Math.min(1, (cl - 0.55) * 3) * 0.55);
        const flake = nz.fbm(x / W * 8 + 1, y / H * 4, 8, 4);
        if (flake < 0.28) k = mixc(k, [168, 160, 146], 0.9);
        const stain = nz.fbm(x / W * 2 + 5, y / H, 2, 4);
        if (stain > 0.66) k = mixc(k, [80, 64, 40], 0.6);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        col[3] = flake < 0.28 ? 0.7 : 0.4;
      }, true);
    },
    // Old gilt plaster: gold leaf rubbed through to red bole and white gesso, dust in the hollows.
    gilt(seed) {
      const nz = makeNoise(seed), W = 256, H = 256, c = canvas(W, H);
      return grade(c, (x, y, col) => {
        const f = nz.fbm(x / W * 6, y / H * 6, 6, 4);
        let k = [176, 138, 70].map((q) => q * (0.8 + f * 0.4));
        const rub = nz.fbm(x / W * 4 + 3, y / H * 4, 4, 4);
        if (rub < 0.36) k = [120, 54, 40];
        if (rub < 0.3) k = [190, 182, 166];
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        col[3] = 0.4 + f * 0.4;
      }, true);
    },
    // Wood veneer, book-matched: leaves 128 px wide, each the mirror of its neighbour, so the figure
    // meets in chevrons at every joint; a satin varnish gone dull in patches. (The panels' mouldings are
    // geometry, laid on in dressFace.)
    panel(seed, base) {
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H);
      const B = hex(base);
      return grade(c, (x, y, col) => {
        const u = x % 128, m = Math.abs(u - 63.5), leaf = Math.floor(x / 128) & 1;
        const flame = nz.fbm(m / W * 5, y / H * 3 - m / W * 3.2, 5, 4);
        const grain = nz.fbm(m / W * 40 + flame * 0.8, y / H * 1.5, 40, 3);
        const lines = 0.5 + 0.5 * Math.sin(m * 0.55 + flame * 14);
        let k = B.map((q) => q * (0.7 + grain * 0.32 + lines * 0.1) * (leaf ? 1.02 : 0.98));
        if (u < 1 || u > 126) k = k.map((q) => q * 0.86);
        const satin = nz.fbm(x / W * 2 + 4, y / H * 2, 2, 3);
        k = k.map((q) => q * (0.92 + satin * 0.14));
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        grime(nz, x, y, W, H, col, 0.6, col);
        col[3] = 0.5 + grain * 0.04;
      }, true);
    },
    // Screen 2's walls: black-blue drapes on battens, sun-rotted.
    drape(seed, base) {
      const nz = makeNoise(seed), W = 512, H = 512, c = canvas(W, H);
      const B = hex(base);
      return grade(c, (x, y, col) => {
        const fold = 0.75 + 0.25 * Math.sin(x / W * TAU * 10 + nz.noise(x * 0.02, y * 0.01, 64) * 2);
        let k = B.map((q) => q * fold * (0.9 + nz.fbm(x / W * 8, y / H * 8, 8, 3) * 0.2));
        const rot = nz.fbm(x / W * 3, y / H * 3, 3, 4);
        if (rot > 0.66) k = mixc(k, [90, 84, 72], 0.5);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
        grime(nz, x, y, W, H, col, 0.7, null, true);
        col[3] = 0.3 + fold * 0.4;
      }, true);
    },
    // The cinema screen fabric: perforated, grey-white, yellowed with a tide of damp at the bottom.
    screenCloth(seed) {
      const nz = makeNoise(seed), W = 512, H = 256, c = canvas(W, H);
      return grade(c, (x, y, col) => {
        const f = nz.fbm(x / W * 4, y / H * 2, 4, 4);
        let k = [178, 174, 162].map((q) => q * (0.9 + f * 0.12));
        if ((x % 3) === 0 && (y % 3) === 0) k = k.map((q) => q * 0.85);
        const v = y / H;
        if (v > 0.7) k = mixc(k, [120, 104, 76], smooth(0.7, 1, v) * (0.6 + f * 0.4));
        const run = nz.fbm(x / W * 12, 1, 12, 2);
        if (run > 0.66) k = mixc(k, [130, 120, 96], Math.min(1, (run - 0.66) * 4) * 0.6);
        col[0] = k[0]; col[1] = k[1]; col[2] = k[2];
      });
    },
  };

  // ---------------------------------------------------------------------------------------------
  // Pictures: what is left in the poster cases, signs, the menu board.
  // ---------------------------------------------------------------------------------------------
  // What is left in the poster cases years after the last bill went up. Nothing to read: 'empty' is the
  // backing board with the torn corners and tape of every bill it held; 'bleached' a bill the sun has
  // taken back to cyan ghosts, folded in quarters like all of them were, the credit block a smear of
  // marks; 'torn' layer on layer of bills ripped down to scraps.
  function caseCanvas(seed, kind, w, h) {
    w = w || 256; h = h || 384;
    const c = canvas(w, h), g = c.getContext('2d'), r = RH.rng(seed), nz = makeNoise(seed + 3);
    const board = [[58, 30, 28], [28, 26, 30], [70, 54, 40]][seed % 3];
    g.fillStyle = rgb(board); g.fillRect(0, 0, w, h);
    const tornPoly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    const ragged = (x0, y0, x1, y1, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push([x0 + (x1 - x0) * t + (r() - 0.5) * 7, y0 + (y1 - y0) * t + (r() - 0.5) * 7]); } return o; };
    const halftone = (x0, y0, x1, y1, ink, s) => {
      for (let y = y0; y < y1; y += s) for (let x = x0 + ((y / s) & 1 ? s / 2 : 0); x < x1; x += s) {
        const v = nz.fbm(x / w * 2.2, y / h * 2.2, 2, 4), d = smooth(0.35, 0.75, v) * s * 0.55;
        if (d > 0.3) { g.fillStyle = ink; g.beginPath(); g.arc(x, y, d, 0, TAU); g.fill(); }
      }
    };
    const bill = (x0, y0, x1, y1) => {
      // A bleached print: posterised pale cyan where the picture was, a band of ghost blocks where the
      // title was, rows of tiny marks for the credits.
      g.fillStyle = '#d9dcd2'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      halftone(x0, y0, x1, y0 + (y1 - y0) * 0.66, 'rgba(110,150,160,.55)', 5);
      g.save(); if ('filter' in g) g.filter = 'blur(2px)';
      g.fillStyle = 'rgba(120,140,150,.35)';
      let x = x0 + 14; const ty = y0 + (y1 - y0) * 0.7;
      while (x < x1 - 20) { const bw = 8 + r() * 22; g.fillRect(x, ty, bw, 26); x += bw + 4 + r() * 4; }
      g.restore();
      g.fillStyle = 'rgba(90,100,110,.35)';
      for (let row = 0; row < 5; row++) { let xx = x0 + 24; const yy = y1 - 34 + row * 5; while (xx < x1 - 24) { const mw = 2 + r() * 6; g.fillRect(xx, yy, mw, 2.4); xx += mw + 1.5 + (r() < 0.1 ? 5 : 0); } }
      // Fold lines: halves across, thirds down.
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect((x0 + x1) / 2 - 1, y0, 2, y1 - y0);
      g.fillStyle = 'rgba(0,0,0,.08)'; for (const t of [1 / 3, 2 / 3]) g.fillRect(x0, y0 + (y1 - y0) * t, x1 - x0, 1.5);
    };
    if (kind === 'bleached') {
      bill(6, 6, w - 6, h - 6);
      // A corner torn off to the board, the paper's white core showing at the tear.
      const tc = r() < 0.5;
      g.save(); g.globalCompositeOperation = 'destination-out';
      tornPoly([[tc ? w : 0, h], ...ragged(tc ? w - 70 : 70, h, tc ? w : 0, h - 110, 8)]); g.fill(); g.restore();
      g.globalCompositeOperation = 'destination-over'; g.fillStyle = rgb(board); g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    } else if (kind === 'torn') {
      // Scraps of three bills, one over another, torn down; glue streaks over the board.
      for (let k = 0; k < 7; k++) {
        const x = r() * w, y = r() * h, s = 40 + r() * 90, pts = [];
        for (let i = 0; i < 9; i++) { const t = (i / 9) * TAU, rr = s * (0.5 + r() * 0.6); pts.push([x + Math.cos(t) * rr, y + Math.sin(t) * rr]); }
        g.save(); tornPoly(pts); g.clip();
        const tone = [['#cfd2c6', 'rgba(150,80,80,.5)'], ['#d8cfae', 'rgba(60,60,70,.5)'], ['#c8d6d8', 'rgba(70,120,140,.5)']][k % 3];
        g.fillStyle = tone[0]; g.fillRect(0, 0, w, h); halftone(0, 0, w, h, tone[1], 4 + (k % 2) * 2);
        g.restore();
        g.strokeStyle = 'rgba(240,236,224,.9)'; g.lineWidth = 2; tornPoly(pts); g.stroke();
      }
      g.strokeStyle = 'rgba(200,190,160,.18)'; g.lineWidth = 10;
      for (let k = 0; k < 6; k++) { g.beginPath(); const x = r() * w; g.moveTo(x, 0); g.bezierCurveTo(x + 30, h / 3, x - 30, h / 2, x + 10, h); g.stroke(); }
    } else {
      // The margin the sun reached is a shade lighter than where the bill hung.
      g.fillStyle = 'rgba(255,240,220,.07)'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10); g.fillRect(0, 0, 10, h); g.fillRect(w - 10, 0, 10, h);
      for (const [cx, cy, sx, sy] of [[10, 10, 1, 1], [w - 10, 10, -1, 1], [10, h - 10, 1, -1], [w - 10, h - 10, -1, -1]]) {
        if (r() < 0.2) continue;
        const a = 18 + r() * 26, b = 18 + r() * 26;
        g.fillStyle = '#d6d6cc'; tornPoly([[cx - sx * 4, cy - sy * 4], ...ragged(cx + sx * a, cy - sy * 4, cx - sx * 4, cy + sy * b, 5)]); g.fill();
        g.fillStyle = '#9a9a98'; g.fillRect(cx + sx * 5 - 3, cy + sy * 5 - 1, 7, 2);
      }
    }
    // Tape strips gone amber, drawing-pin holes.
    for (let k = 0; k < 4 + r() * 5; k++) { g.save(); g.translate(r() * w, r() * h); g.rotate((r() - 0.5) * 1.2); g.fillStyle = 'rgba(200,160,80,.32)'; g.fillRect(-14, -5, 28, 10); g.restore(); }
    for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(10,8,6,.7)'; g.beginPath(); g.arc(r() * w, r() * h, 1.2, 0, TAU); g.fill(); }
    return grade(c, (x, y, col) => {
      const f = nz.fbm(x / w * 3, y / h * 3, 3, 4), st = nz.fbm(x / w * 2 + 4, y / h * 2, 2, 4);
      const k = 0.86 + f * 0.2; col[0] *= k; col[1] *= k; col[2] *= k;
      if (st > 0.62) { const t = Math.min(1, (st - 0.62) * 3); col[0] *= 1 - t * 0.25; col[1] *= 1 - t * 0.32; col[2] *= 1 - t * 0.45; }
      if (Math.abs(st - 0.62) < 0.005) { col[0] *= 0.7; col[1] *= 0.62; col[2] *= 0.52; }
    }).map;
  }
  // Lit sign text: a canvas with transparent ground; the world draws it twice (dark tube / lit glow).
  function neonCanvas(text, opt) {
    opt = opt || {};
    const fs = opt.size || 96, pad = 30;
    const m = canvas(8, 8).getContext('2d');
    m.font = `${opt.weight || 700} ${fs}px ${opt.font || "'Brush Script MT', 'Segoe Script', cursive"}`;
    const w = Math.ceil(m.measureText(text).width) + pad * 2, h = Math.ceil(fs * 1.4) + pad * 2;
    const c = canvas(w, h), g = c.getContext('2d');
    g.font = m.font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.shadowColor = opt.glow || '#ff3a6a'; g.shadowBlur = 18;
    g.strokeStyle = opt.color || '#ffd0e0'; g.lineWidth = Math.max(3, fs / 16);
    g.strokeText(text, w / 2, h / 2);
    g.shadowBlur = 0;
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1.5, fs / 40);
    g.strokeText(text, w / 2, h / 2);
    return c;
  }

  // Street work on the walls, painted the way writers paint, not the way a sign-writer letters a slogan:
  //  tag    a fast handstyle signature: slanted, joined, one even marker line, overspray, a drip or two
  //  throw  a bubble throw-up: black outline round the whole piece, a colour line, a silver or white fill
  //  paste  a wheatpaste: a posterised eye printed in black on cheap paper, one word on a red bar, torn
  //  bird   a stencilled pigeon with the bridges of the stencil left in, overspray round it
  //  stick  a cluster of slap stickers by a door frame, half peeled
  // The names are made up, the way writers' names are: short, hard letters.
  function streetCanvas(kind, seed, word, color) {
    const r = RH.rng(seed);
    const sans = "'Arial Black', 'Helvetica Neue', Arial, sans-serif";
    if (kind === 'tag') {
      const c = canvas(1024, 384), g = c.getContext('2d');
      const chars = [...word], lw = 7 + r() * 4;
      g.lineCap = 'round'; g.lineJoin = 'round';
      const pass = (blur, alpha, width) => {
        g.save();
        g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width; g.shadowColor = color; g.shadowBlur = blur;
        g.setTransform(1, 0, -0.38, 1, 120, 0);
        let x = 90;
        chars.forEach((ch, i) => {
          const sz = (i === 0 ? 250 : 170 + Math.sin(i * 2.1 + seed) * 30);
          g.save();
          g.translate(x, 270 - (i === 0 ? 20 : Math.sin(i * 1.7 + seed) * 18));
          g.rotate((Math.sin(i * 3.3 + seed) * 0.12));
          g.scale(0.62, 1);
          g.font = `700 ${sz}px ${sans}`;
          g.strokeText(ch, 0, 0);
          g.restore();
          x += sz * 0.42;
        });
        // The swoosh: off the last letter, under the name, and a flick back up.
        g.beginPath(); g.moveTo(x - 20, 250); g.bezierCurveTo(x + 60, 330, 120, 360, 30, 300); g.quadraticCurveTo(10, 285, 40, 270); g.stroke();
        g.restore();
      };
      pass(18, 0.25, lw * 2.4);
      pass(2, 0.95, lw);
      g.strokeStyle = color; g.lineWidth = 2.2; g.globalAlpha = 0.8;
      for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) { const x = 180 + r() * 600, y = 280 + r() * 30; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + 20 + r() * 60); g.stroke(); g.beginPath(); g.arc(x, y + 22 + 30, 2, 0, TAU); }
      g.globalAlpha = 1;
      return c;
    }
    if (kind === 'throw') {
      const c = canvas(1024, 512), g = c.getContext('2d');
      const chars = [...word], sz = 330, step = 820 / chars.length;
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.font = `900 ${sz}px ${sans}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const place = (i) => { g.setTransform(1, 0, 0, 1, 0, 0); g.translate(100 + step * (i + 0.5), 270 + Math.sin(i * 2.3 + seed) * 22); g.rotate(Math.sin(i * 1.9 + seed) * 0.14); g.scale(1.05 + Math.sin(i + seed) * 0.08, 0.95); };
      const fill = color === 'chrome' ? '#d6d8d6' : '#ece8de', line = color === 'chrome' ? '#1d4fa8' : color;
      // Shadow block offset down-right, then the outline, the colour line, the fill (one piece, not letters).
      for (let i = 0; i < chars.length; i++) { place(i); g.translate(16, 14); g.strokeStyle = '#121212'; g.lineWidth = 70; g.strokeText(chars[i], 0, 0); g.fillStyle = '#121212'; g.fillText(chars[i], 0, 0); }
      for (let i = 0; i < chars.length; i++) { place(i); g.strokeStyle = '#121212'; g.lineWidth = 70; g.strokeText(chars[i], 0, 0); }
      for (let i = 0; i < chars.length; i++) { place(i); g.strokeStyle = line; g.lineWidth = 50; g.strokeText(chars[i], 0, 0); }
      for (let i = 0; i < chars.length; i++) {
        place(i); g.strokeStyle = fill; g.lineWidth = 28; g.strokeText(chars[i], 0, 0); g.fillStyle = fill; g.fillText(chars[i], 0, 0);
        if (color === 'chrome') { const gr = g.createLinearGradient(0, -sz / 2, 0, sz / 2); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(120,130,140,.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,.2)'); g.fillStyle = gr; g.fillText(chars[i], 0, 0); }
      }
      // Shine: short white dashes on the top-left of each letter, quickly done.
      g.strokeStyle = '#fff'; g.lineWidth = 9;
      for (let i = 0; i < chars.length; i++) { place(i); g.beginPath(); g.moveTo(-sz * 0.22, -sz * 0.24); g.lineTo(-sz * 0.12, -sz * 0.3); g.stroke(); g.beginPath(); g.arc(-sz * 0.04, -sz * 0.31, 4, 0, TAU); g.stroke(); }
      g.setTransform(1, 0, 0, 1, 0, 0);
      // Drips from the bottom of the outline.
      g.strokeStyle = '#121212'; g.lineWidth = 4;
      for (let i = 0; i < 6; i++) { const x = 140 + r() * 760, y = 400 + r() * 20; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 20 + r() * 70); g.stroke(); }
      // Where the paint ran thin, the wall shows through.
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 900; i++) { g.globalAlpha = r() * 0.35; g.fillRect(r() * 1024, r() * 512, 2 + r() * 4, 2 + r() * 4); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      return c;
    }
    if (kind === 'paste') {
      const c = canvas(512, 720), g = c.getContext('2d');
      // The torn outline: ragged edges, a strip gone from one corner.
      const edge = [];
      const rag = (x0, y0, x1, y1, n, amp) => { for (let i = 0; i < n; i++) { const t = i / n; edge.push([x0 + (x1 - x0) * t + (r() - 0.5) * amp, y0 + (y1 - y0) * t + (r() - 0.5) * amp]); } };
      const cut = 90 + r() * 120;
      rag(14, 14, 498, 10, 30, 8); rag(500, 12, 494, 560, 30, 8); rag(494, 560, 498 - cut * 0.4, 700, 8, 20); rag(498 - cut, 706, 16, 700, 30, 10); rag(16, 700, 12, 14, 30, 8);
      g.beginPath(); edge.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.save(); g.clip();
      g.fillStyle = '#e2ddd0'; g.fillRect(0, 0, 512, 720);
      // Paste wrinkles: soft long creases.
      for (let i = 0; i < 14; i++) { const y = r() * 720; const gr = g.createLinearGradient(0, y - 8, 0, y + 8); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, `rgba(60,50,40,${0.05 + r() * 0.08})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.translate(256, y); g.rotate((r() - 0.5) * 0.5); g.translate(-256, -y); g.fillStyle = gr; g.fillRect(-50, y - 8, 612, 16); g.restore(); }
      // The eye, posterised to three tones: lids, the iris, the hard catchlight, lashes, the brow.
      g.save(); g.translate(256, 250);
      g.fillStyle = '#141414';
      g.beginPath(); g.moveTo(-200, -120); g.quadraticCurveTo(-40, -190, 190, -140); g.lineTo(200, -112); g.quadraticCurveTo(-30, -150, -196, -96); g.fill();
      g.beginPath(); g.moveTo(-210, 10); g.bezierCurveTo(-120, -110, 120, -120, 214, 0); g.bezierCurveTo(110, 96, -110, 100, -210, 10); g.closePath(); g.fill();
      g.fillStyle = '#e2ddd0'; g.beginPath(); g.moveTo(-180, 12); g.bezierCurveTo(-100, -80, 100, -88, 186, 4); g.bezierCurveTo(100, 74, -100, 80, -180, 12); g.fill();
      g.fillStyle = '#8a8478'; g.beginPath(); g.moveTo(-180, 12); g.bezierCurveTo(-100, -80, 100, -88, 186, 4); g.bezierCurveTo(100, -30, -100, -40, -180, 12); g.fill();
      g.fillStyle = '#141414'; g.beginPath(); g.arc(10, 2, 80, 0, TAU); g.fill();
      g.fillStyle = '#4a4640'; g.beginPath(); g.arc(10, 2, 60, 0, TAU); g.fill();
      g.fillStyle = '#141414'; g.beginPath(); g.arc(10, 2, 30, 0, TAU); g.fill();
      g.fillStyle = '#e2ddd0'; g.beginPath(); g.ellipse(-20, -28, 18, 13, -0.5, 0, TAU); g.fill();
      g.strokeStyle = '#141414'; g.lineWidth = 7; g.lineCap = 'round';
      for (let i = 0; i < 9; i++) { const t = i / 8, x = -150 + t * 300, y = 70 - Math.sin(t * Math.PI) * 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 10 + t * 20, y + 26); g.stroke(); }
      g.restore();
      // One word on the red bar, the way a print shop sets it.
      g.fillStyle = '#b8211c'; g.fillRect(0, 470, 512, 150);
      g.fillStyle = '#efe9da'; g.font = `900 ${word.length > 6 ? 100 : 128}px ${sans}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.save(); g.translate(256, 548); g.scale(Math.min(1, 470 / g.measureText(word).width), 1); g.fillText(word, 0, 0); g.restore();
      // Halftone grain and weather: rain streaks, the print rubbed back to the wall in places.
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(20,18,16,${r() * 0.12})`; g.fillRect(r() * 512, r() * 720, 2, 2); }
      for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(120,100,70,${0.04 + r() * 0.06})`; g.fillRect(r() * 512, 0, 2 + r() * 6, 720); }
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(r() * 512, r() * 720, 10 + r() * 40, 6 + r() * 20, r() * 3, 0, TAU); g.globalAlpha = 0.6 + r() * 0.4; g.fill(); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.restore();
      return c;
    }
    if (kind === 'bird') {
      const c = canvas(512, 512), g = c.getContext('2d');
      const shape = () => {
        g.beginPath(); g.ellipse(250, 300, 120, 78, -0.25, 0, TAU);                  // body
        g.moveTo(370, 200); g.arc(340, 200, 44, 0, TAU);                              // head
        g.moveTo(380, 195); g.lineTo(430, 210); g.lineTo(382, 218);                   // beak
        g.moveTo(150, 290); g.lineTo(40, 360); g.lineTo(70, 380); g.lineTo(170, 340); // tail
        g.moveTo(300, 240); g.quadraticCurveTo(230, 250, 300, 268);                   // chest
      };
      g.fillStyle = color; g.globalAlpha = 0.18; g.filter = 'blur(14px)'; shape(); g.fill(); g.filter = 'none';
      g.globalAlpha = 0.95; shape(); g.fill();
      g.lineWidth = 8; g.strokeStyle = color; g.beginPath(); g.moveTo(240, 370); g.lineTo(226, 440); g.lineTo(206, 448); g.moveTo(226, 440); g.lineTo(240, 452); g.moveTo(280, 366); g.lineTo(286, 440); g.lineTo(266, 450); g.moveTo(286, 440); g.lineTo(300, 452); g.stroke();
      // Bridges: the stencil card's ties across the wing and round the eye.
      g.globalCompositeOperation = 'destination-out';
      g.lineWidth = 7; g.beginPath(); g.moveTo(170, 280); g.quadraticCurveTo(250, 240, 330, 300); g.moveTo(190, 320); g.quadraticCurveTo(250, 300, 320, 340); g.stroke();
      g.beginPath(); g.arc(350, 190, 9, 0, TAU); g.fill();
      g.globalCompositeOperation = 'source-over';
      // Over-spray mist at the card's edge.
      g.fillStyle = color;
      for (let i = 0; i < 1600; i++) { const a = r() * TAU, d = 150 + r() * 120; g.globalAlpha = r() * 0.25; g.fillRect(256 + Math.cos(a) * d, 290 + Math.sin(a) * d * 0.8, 2, 2); }
      g.globalAlpha = 1;
      return c;
    }
    // Stickers: small rectangles slapped on by different hands, some half peeled to the white glue.
    const c = canvas(512, 512), g = c.getContext('2d');
    const papers = ['#e8e4d8', '#d8c24a', '#c43a2a', '#2a2a2a', '#3a6ab0', '#e8e4d8'];
    for (let i = 0; i < 11; i++) {
      const w = 90 + r() * 90, h = 50 + r() * 70, x = 60 + r() * 330, y = 60 + r() * 360;
      g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.9);
      const bg = papers[Math.floor(r() * papers.length)], dark = bg === '#2a2a2a' || bg === '#c43a2a' || bg === '#3a6ab0';
      g.fillStyle = bg; g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = dark ? '#efe9da' : '#1a1a1a'; g.strokeStyle = g.fillStyle;
      const k = Math.floor(r() * 4);
      if (k === 0) { g.font = `900 ${h * 0.55}px ${sans}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(['VLK', 'ORNO', 'KSM', 'ZEPH', 'TYBO', 'JUBE'][Math.floor(r() * 6)], 0, 2, w * 0.86); }
      if (k === 1) { g.lineWidth = 3; g.beginPath(); g.arc(0, 0, h * 0.34, 0, TAU); g.stroke(); g.fillRect(-h * 0.14, -h * 0.08, 5, 5); g.fillRect(h * 0.08, -h * 0.08, 5, 5); g.fillRect(-h * 0.12, h * 0.12, h * 0.24, 3); }
      if (k === 2) { g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); for (let j = 0; j < 4; j++) { g.moveTo(-w * 0.38, -h * 0.25 + j * h * 0.16); g.lineTo(-w * 0.38 + w * (0.3 + r() * 0.45), -h * 0.25 + j * h * 0.16); } g.stroke(); }
      if (k === 3) { g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-w * 0.35, h * 0.2); g.lineTo(-w * 0.1, -h * 0.25); g.lineTo(w * 0.1, h * 0.1); g.lineTo(w * 0.35, -h * 0.25); g.stroke(); }
      if (r() < 0.45) { g.fillStyle = 'rgba(236,232,220,.9)'; g.beginPath(); g.moveTo(w / 2, -h / 2); g.lineTo(w / 2 - w * (0.2 + r() * 0.4), -h / 2); g.lineTo(w / 2, -h / 2 + h * (0.3 + r() * 0.5)); g.fill(); }
      g.restore();
    }
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(40,32,24,${r() * 0.12})`; g.fillRect(r() * 512, r() * 512, 2, 2); }
    return c;
  }
  // Flat sign: boxed lettering (EXIT, SCREEN 1, room doors).
  function signCanvas(text, bg, fg, opt) {
    opt = opt || {};
    const w = opt.w || 256, h = opt.h || 96, c = canvas(w, h), g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (opt.border) { g.strokeStyle = opt.border; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${opt.weight || 800} ${opt.size || Math.round(h * 0.55)}px ${opt.font || "'Arial Narrow', Arial, sans-serif"}`;
    g.fillText(text, w / 2, h / 2 + 2);
    if (opt.arrow) { g.beginPath(); const ax = opt.arrow > 0 ? w - 34 : 34, d = opt.arrow; g.moveTo(ax - 14 * d, h / 2 - 14); g.lineTo(ax + 6 * d, h / 2); g.lineTo(ax - 14 * d, h / 2 + 14); g.fill(); }
    return c;
  }

  // The concession menu board: backlit panels, prices in a currency that went with the place.
  function menuCanvas() {
    const w = 1024, h = 256, c = canvas(w, h), g = c.getContext('2d');
    g.fillStyle = '#1a0f0c'; g.fillRect(0, 0, w, h);
    const items = [['POPCORN', 'S 2.50   M 3.75   L 4.90'], ['SODA', 'S 1.80   M 2.40   L 2.90'], ['CANDY', 'PICK & MIX  1.20 / 100g'], ['HOT DOGS', 'PLAIN 2.20  ·  LOADED 3.10']];
    items.forEach(([t, p], i) => {
      const x = 16 + i * 252;
      const grd = g.createLinearGradient(x, 0, x, h);
      grd.addColorStop(0, i % 2 ? '#f2d27a' : '#f4e6c0'); grd.addColorStop(1, i % 2 ? '#d9a944' : '#e2c890');
      g.fillStyle = grd; g.fillRect(x, 16, 236, h - 32);
      g.fillStyle = '#8a1a1a'; g.font = "900 46px Impact, 'Arial Narrow', sans-serif"; g.textAlign = 'center';
      g.fillText(t, x + 118, 86);
      g.fillStyle = '#2a1408'; g.font = "600 21px 'Arial Narrow', Arial, sans-serif";
      p.split('  ·  ').forEach((s, k) => g.fillText(s, x + 118, 140 + k * 30));
      // Little drawings: a striped tub, a cup, a sweet, a sausage.
      g.save(); g.translate(x + 118, 210);
      if (i === 0) { g.fillStyle = '#c8282a'; g.fillRect(-20, -18, 40, 30); g.fillStyle = '#fff'; for (let k = 0; k < 3; k++) g.fillRect(-14 + k * 12, -18, 5, 30); g.fillStyle = '#fff3c0'; g.beginPath(); g.arc(-10, -20, 9, 0, TAU); g.arc(4, -24, 10, 0, TAU); g.arc(14, -19, 8, 0, TAU); g.fill(); }
      if (i === 1) { g.fillStyle = '#2050a0'; g.beginPath(); g.moveTo(-16, -22); g.lineTo(16, -22); g.lineTo(11, 14); g.lineTo(-11, 14); g.fill(); g.fillStyle = '#fff'; g.fillRect(2, -36, 3, 16); }
      if (i === 2) { g.fillStyle = '#d0308a'; g.beginPath(); g.ellipse(0, -4, 16, 11, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(-16, -4); g.lineTo(-28, -14); g.lineTo(-28, 6); g.moveTo(16, -4); g.lineTo(28, -14); g.lineTo(28, 6); g.fill(); }
      if (i === 3) { g.fillStyle = '#d8a050'; g.beginPath(); g.ellipse(0, -2, 30, 11, 0, 0, TAU); g.fill(); g.fillStyle = '#a03a20'; g.beginPath(); g.ellipse(0, -6, 32, 6, 0, 0, TAU); g.fill(); g.strokeStyle = '#f0d020'; g.lineWidth = 3; g.beginPath(); for (let k = -24; k <= 24; k += 6) g.lineTo(k, -8 + (k % 12 ? 3 : -3)); g.stroke(); }
      g.restore();
    });
    // Two panels have died: their tubes dark behind the cracked plastic.
    return c;
  }

  // ---------------------------------------------------------------------------------------------
  // Geometry helpers.
  // ---------------------------------------------------------------------------------------------
  // A quad between two floor points (sim units) from z0 to z1 (sim units), facing +normal; UVs in metres / tile.
  function wallQuad(THREE, ax, ay, bx, by, z0, z1, tile, u0) {
    const g = new THREE.BufferGeometry();
    const X0 = ax * M, Z0 = ay * M, X1 = bx * M, Z1 = by * M, Y0 = z0 * M, Y1 = z1 * M;
    const len = Math.hypot(X1 - X0, Z1 - Z0), t = tile || 2, uo = u0 || 0;
    const nx = (Z1 - Z0) / len, nz = -(X1 - X0) / len;
    g.setAttribute('position', new THREE.Float32BufferAttribute([X0, Y0, Z0, X1, Y1, Z1, X1, Y0, Z1, X0, Y0, Z0, X0, Y1, Z0, X1, Y1, Z1], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz], 3));
    const u1 = uo + len / t, v0 = Y0 / t, v1 = Y1 / t;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([uo, v0, u1, v1, u1, v0, uo, v0, uo, v1, u1, v1], 2));
    return g;
  }
  // A horizontal quad over a sim rectangle at height z (sim), facing up (or down), UVs in metres / tile.
  function flatQuad(THREE, x0, y0, x1, y1, z, tile, down) {
    const g = new THREE.BufferGeometry(), t = tile || 2;
    const X0 = x0 * M, X1 = x1 * M, Z0 = y0 * M, Z1 = y1 * M, Y = z * M, ny = down ? -1 : 1;
    const p = down ? [X0, Y, Z0, X1, Y, Z0, X1, Y, Z1, X0, Y, Z0, X1, Y, Z1, X0, Y, Z1] : [X0, Y, Z0, X1, Y, Z1, X1, Y, Z0, X0, Y, Z0, X0, Y, Z1, X1, Y, Z1];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    const n = []; for (let i = 0; i < 6; i++) n.push(0, ny, 0);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    const uv = []; for (let i = 0; i < p.length; i += 3) uv.push(p[i] / t, -p[i + 2] / t);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }

  // Merges geometries (each with a matrix) into one non-indexed geometry: position, normal, uv.
  function merge(THREE, parts) {
    let n = 0;
    const list = parts.map(([geo, m]) => { const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m); n += g.attributes.position.count; return g; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      o += g.attributes.position.count;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    return out;
  }

  // Moulding profiles, metres: [out from the wall, up], from the foot at the wall round to the head.
  const arcPts = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * (i / n); o.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } return o; };
  const PROF = {
    // Skirting: a square plinth, a step, an ogee to the wall.
    skirt: [[0, 0], [0.024, 0], [0.024, 0.13], [0.03, 0.134], ...arcPts(0.03, 0.15, 0.016, -Math.PI / 2, 0, 3).slice(1), ...arcPts(0.046 - 0.024, 0.166, 0.008, 0, Math.PI / 2, 3).slice(1), [0.016, 0.174], [0.016, 0.18], [0, 0.18]],
    // Dado rail: a fillet, a bold torus, a fillet.
    rail: [[0, 0], [0.012, 0], [0.012, 0.012], ...arcPts(0.014, 0.035, 0.022, -Math.PI / 2, Math.PI / 2, 8).map(([d, h]) => [d + 0.004, h]), [0.012, 0.058], [0.012, 0.07], [0, 0.07]],
    // Bolection: a small raised frame round a panel.
    bolect: [[0, 0], [0.006, 0], ...arcPts(0.006, 0.017, 0.017, -Math.PI / 2, Math.PI / 2, 6).map(([d, h]) => [d * 0.8 + 0.002, h]), [0, 0.034]],
    // The raised field of a panel: bevelled up on all sides from the wall (one sweep of the four bevels
    // drawn as a flattened profile up the panel).
    field: (h) => [[0, 0], [0.012, 0.035], [0.014, 0.04], [0.014, h - 0.04], [0.012, h - 0.035], [0, h]],
    // The main cornice (to 40 cm under the ceiling): bed mouldings, a dentil-sized step, a deep cove.
    cornice: [[0, 0], [0.02, 0], [0.02, 0.03], [0.035, 0.04], [0.035, 0.07], [0.05, 0.075], [0.05, 0.1], ...arcPts(0.05, 0.13, 0.03, -Math.PI / 2, 0, 4).slice(1).map(([d, h]) => [d + 0.01, h]),
      [0.09, 0.15], [0.1, 0.16], ...arcPts(0.3, 0.16, 0.2, Math.PI, Math.PI / 2, 10).slice(1).map(([d, h]) => [d - 0.1 + 0.1, h + 0.0]), [0.3, 0.37], [0.32, 0.37], [0.32, 0.4], [0, 0.4]],
    // A plain cove (16 cm) for the lesser rooms.
    cove: [[0, 0], [0.015, 0], [0.015, 0.02], ...arcPts(0.15, 0.02, 0.135, Math.PI, Math.PI / 2, 8).slice(1), [0.15, 0.16], [0, 0.16]],
  };
  // How each room dresses its walls: lower band (to lowH metres) and the wall above, rails and skirting.
  const STYLE = {
    screen1: { low: 'panelDark', lowH: 1.1, high: 'acoustic', rail: 'gilt', skirt: 'woodDark', crown: 'gilt', panels: 'gilt' },
    lobby: { low: 'panelMahog', lowH: 1.0, high: 'damask', rail: 'gilt', skirt: 'woodDark', crown: 'gilt', panels: 'gilt' },
    foyer: { low: 'marbleGreen', lowH: 1.3, high: 'plasterCream', rail: 'brass', skirt: 'marbleDark', crown: 'plasterCream' },
    screen2: { low: 'drape', lowH: 0, high: 'drape', skirt: 'black' },
    stairs1: { low: 'plasterMaroon', lowH: 1.0, high: 'plasterCorr', rail: 'woodDark', skirt: 'woodDark', crown: 'plasterCorr', cornice: 'small' },
    passage2: { low: 'plasterMaroon', lowH: 1.0, high: 'plasterCorr', rail: 'woodDark', skirt: 'woodDark', crown: 'plasterCorr', cornice: 'small' },
    corridor: { low: 'plasterMaroon', lowH: 1.0, high: 'plasterCorr', rail: 'woodDark', skirt: 'woodDark', crown: 'plasterCorr', cornice: 'small' },
    office: { low: 'panelTeak', lowH: 1.1, high: 'plasterBeige', rail: 'woodMid', skirt: 'woodMid', crown: 'plasterBeige', cornice: 'small', panels: 'woodMid' },
    boiler: { low: 'brickGrey', lowH: 1.2, high: 'brickCream' },
    vault: { low: 'brickGrey', lowH: 1.2, high: 'brickCream' },
    bay: { low: 'brickGrey', lowH: 1.2, high: 'brickCream' },
    restroom: { low: 'tileWhite', lowH: 1.7, high: 'plasterSage', rail: 'tileTrim', skirt: 'tileDark' },
    party: { low: 'plasterPink', lowH: 1.0, high: 'plasterParty', rail: 'woodWhite', skirt: 'woodWhite', crown: 'plasterParty', cornice: 'small' },
  };

  class CinemaWorld {
    constructor(THREE, arena) {
      this.THREE = THREE;
      this.arena = arena;
      const kit = (this.kit = RH.makeKit(THREE));
      const scene = (this.scene = new THREE.Scene());
      this.data = arena.layout.cinema;
      this.mirror = true;
      this.exposure = 1.25;
      this.gunKey = 0.18;
      this.texCache = new Map();
      this.mats = new Map();
      this.anim = [];
      this.faces = [];         // dressed wall faces, for wallDress: {a, b, nx, ny, top, st, room}
      this.used = [];          // spots on the walls already taken: [x, y, radius] (sim)
      this.toggles = [];        // things that light up with the power: { set(k) }
      this.swingers = [];       // hanging things a shot can set swinging
      this.sunDir = new THREE.Vector3(0.36, 0.86, 0.36).normalize();
      this.fogColor = new THREE.Color(0x15110f);
      scene.fog = new THREE.FogExp2(this.fogColor, 0.017);
      scene.background = this.fogColor.clone();
      scene.userData.smokeLight = 0.55;
      scene.userData.fxLight = 0.5;
      this.rooms = [];
      this.floors = [];
      RH.eachCopy(arena.layout, arena.layout.floors, (f) => {
        const r = { x0: f.x - f.w / 2, x1: f.x + f.w / 2, y0: f.y - f.h / 2, y1: f.y + f.h / 2, room: f.room, kind: f.kind };
        this.floors.push(r);
        if (f.room) this.rooms.push(r);
      });
      this.walk = arena.statics.filter((o) => o.walk && !(o.base > 0));
      this.holes = arena.decor.filter((d) => d.kind === 'roofhole').map((d) => ({ x0: d.x - d.w / 2, x1: d.x + d.w / 2, y0: d.y - d.h / 2, y1: d.y + d.h / 2, x: d.x, y: d.y }));

      this.makeLights();
      this.makeEnv();
      const B = (this.B = RH.makeBatch(kit));
      const G = (this.G = RH.makeBatch(kit)); // glass, glow, decals: no shadow
      this.floorsAndWalls();
      this.ceilings();
      this.walkSurfaces();
      B.build(scene); G.build(scene, false);
      this.seats();
      this.screenOne();
      this.balcony();
      B.build(scene); G.build(scene, false);
      this.screenTwo();
      this.lobby();
      this.foyer();
      B.build(scene); G.build(scene, false);
      this.backOfHouse();
      this.southRooms();
      this.furnishings();
      this.wallDress();
      B.build(scene); G.build(scene, false);
      this.dynamics();
      B.build(scene); G.build(scene, false);
      this.props = this.makeProps();
      if (RH.props) RH.props.dress('cinema', this);
      this.age();
    }

    // ---- age ----
    // Years of neglect, laid over every surface by one shader: a map baked once from the plan says where
    // the walls and furniture stand (blurred tight and wide), how high the floor is and where the ceiling
    // hangs. From it each fragment knows how near it is to a corner and how far above the floor, and
    // darkens where light never reached, where dirt drifted against the skirting and soot gathered under
    // the ceiling. World-space noise breaks every repeat of a texture, damp rises up the walls to a
    // tide line, and a grey dust settles on whatever faces up.
    age() {
      const THREE = this.THREE, a = this.arena, S = 4;
      const W = Math.ceil(a.w / S), H = Math.ceil(a.h / S), ox = a.w / 2, oy = a.h / 2;
      const solid = canvas(W, H), g = solid.getContext('2d');
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 3;
      g.strokeRect(0, 0, W, H);
      const FLOORS = ['tier', 'step', 'stage', 'deck'];
      for (const o of a.statics) {
        if (FLOORS.includes(o.kind) || o.kind === 'lintel' || o.base > 0 || !o.pts) continue;
        g.fillStyle = o.kind === 'seats' ? '#888' : '#fff';
        g.beginPath();
        o.pts.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, (p[0] + ox) / S, (p[1] + oy) / S));
        g.closePath(); g.fill();
      }
      for (const c of a.crates || []) if (c.pts) { g.beginPath(); c.pts.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, (p[0] + ox) / S, (p[1] + oy) / S)); g.closePath(); g.fill(); }
      for (const c of a.barrels || []) { g.beginPath(); g.arc((c.x + ox) / S, (c.y + oy) / S, 15 / S, 0, TAU); g.fill(); }
      const blur = (px) => {
        const c = canvas(W, H), q = c.getContext('2d', { willReadFrequently: true });
        q.fillStyle = '#fff'; q.fillRect(0, 0, W, H); // outside the map counts as wall
        q.filter = 'blur(' + px + 'px)';
        q.drawImage(solid, 0, 0);
        return q.getImageData(0, 0, W, H).data;
      };
      const tight = blur(4), wide = blur(11);
      const floors = this.walk.filter((o) => o.kind !== 'deck');
      const floorAt = (x, y) => {
        let h = 0;
        for (const o of floors) {
          const b = o.bbox;
          if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
          if (o.height > h && RH.pointInPts(x, y, o.pts)) h = o.height;
        }
        return h;
      };
      const data = new Uint8Array(W * H * 4);
      for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) {
        const x = i * S - ox + S, y = j * S - oy + S;
        const f = Math.min(255, Math.round(floorAt(x, y))), c = Math.min(255, Math.round(this.ceilingAt(x, y) / 2));
        for (let dj = 0; dj < 2 && j + dj < H; dj++) for (let di = 0; di < 2 && i + di < W; di++) {
          const k = ((j + dj) * W + i + di) * 4;
          data[k] = tight[k]; data[k + 1] = wide[k]; data[k + 2] = f; data[k + 3] = c;
        }
      }
      const ageTex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
      ageTex.magFilter = ageTex.minFilter = THREE.LinearFilter;
      ageTex.generateMipmaps = false;
      ageTex.needsUpdate = true;
      // Tiling noise: three independent fields in r, g, b.
      const N = 256, nd = new Uint8Array(N * N * 4), n1 = makeNoise(901), n2 = makeNoise(902), n3 = makeNoise(903);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = (y * N + x) * 4;
        nd[k] = clamp01((n1.fbm(x / N * 4, y / N * 4, 4, 5) - 0.5) * 1.8 + 0.5) * 255;
        nd[k + 1] = clamp01((n2.fbm(x / N * 8, y / N * 8, 8, 4) - 0.5) * 1.8 + 0.5) * 255;
        nd[k + 2] = clamp01((n3.fbm(x / N * 3, y / N * 3, 3, 5) - 0.5) * 2 + 0.5) * 255;
        nd[k + 3] = 255;
      }
      const noiseTex = new THREE.DataTexture(nd, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
      noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
      noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
      noiseTex.generateMipmaps = true;
      noiseTex.needsUpdate = true;
      const uniforms = { rhAge: { value: ageTex }, rhNoise: { value: noiseTex }, rhInfo: { value: new THREE.Vector4(ox, oy, 1 / a.w, 1 / a.h) } };
      this.ageUniforms = uniforms;
      const VERT_HEAD = 'varying vec3 vRhW;\nvarying vec3 vRhN;\n';
      const VERT = `
        {
          vec4 rw = vec4( transformed, 1.0 );
          vec3 rn = objectNormal;
          #ifdef USE_INSTANCING
            rw = instanceMatrix * rw;
            rn = mat3( instanceMatrix ) * rn;
          #endif
          rw = modelMatrix * rw;
          vRhW = rw.xyz;
          vRhN = normalize( mat3( modelMatrix ) * rn );
        }`;
      const FRAG_HEAD = `
        uniform sampler2D rhAge;
        uniform sampler2D rhNoise;
        uniform vec4 rhInfo;
        varying vec3 vRhW;
        varying vec3 vRhN;
      `;
      const FRAG_ALBEDO = `
        vec3 rP = vRhW * ${(1 / M).toFixed(1)};
        vec4 rA = texture2D( rhAge, vec2( ( rP.x + rhInfo.x ) * rhInfo.z, ( rP.z + rhInfo.y ) * rhInfo.w ) );
        float rH = max( rP.y - rA.b * 255.0, 0.0 );
        float rTop = max( rA.a * 510.0 - rP.y, 0.0 );
        vec3 rN = normalize( vRhN );
        vec3 rAn = abs( rN );
        vec2 rUV = rAn.y > 0.6 ? rP.xz : ( rAn.x > rAn.z ? rP.zy : rP.xy );
        float rN1 = texture2D( rhNoise, rUV / 1100.0 ).r;
        float rN2 = texture2D( rhNoise, rUV / 240.0 ).g;
        float rN3 = texture2D( rhNoise, rUV / 1700.0 + 0.37 ).b;
        // Broad uneven fading, so no tile repeats.
        diffuseColor.rgb *= 0.74 + 0.4 * rN1;
        // Dirt drifted into corners and along the skirting.
        float rEdge = clamp( rA.g * 1.4, 0.0, 1.0 );
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.5, 0.45, 0.39 ), rEdge * exp( -rH / 26.0 ) * ( 0.55 + 0.45 * rN2 ) );
        if ( rAn.y < 0.5 ) {
          // Damp up the walls to a ragged tide line, and soot under the ceiling.
          float rTide = 22.0 + 70.0 * rN3 + 10.0 * rN2;
          float rWet = smoothstep( 0.42, 0.62, rN3 * 0.75 + rN2 * 0.35 );
          diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.6, 0.55, 0.45 ), smoothstep( rTide + 2.0, rTide - 30.0, rH ) * rWet );
          diffuseColor.rgb *= 1.0 - 0.3 * rWet * exp( -pow( ( rH - rTide ) / 1.8, 2.0 ) );
          diffuseColor.rgb *= 1.0 - 0.4 * exp( -rTop / 50.0 ) * ( 0.45 + 0.55 * rN2 );
          // Water run down from the leaks.
          float rRun = texture2D( rhNoise, vec2( rUV.x / 90.0, rUV.y / 2400.0 ) ).g;
          diffuseColor.rgb *= 1.0 - 0.22 * smoothstep( 0.62, 0.8, rRun ) * smoothstep( 0.4, 0.7, rN1 );
        }
        // Dust on everything that faces up: thick on ledges, seats and counters, thinner on the trodden floor.
        float rDust = smoothstep( 0.55, 0.95, rN.y ) * ( rH > 5.0 ? 0.55 : 0.2 ) * smoothstep( 0.15, 0.75, rN2 * 0.6 + rN1 * 0.6 );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.18, 0.15 ) * ( 0.85 + 0.3 * rN1 ), rDust );
      `;
      const FRAG_ROUGH = `
        roughnessFactor = mix( roughnessFactor, 1.0, clamp( rDust * 1.6, 0.0, 1.0 ) );
      `;
      const FRAG_AO = `
        {
          float rWide = clamp( rA.g * 2.4, 0.0, 1.0 );
          float rOcc = clamp( rA.r * 2.2, 0.0, 1.0 ) * exp( -rH / 20.0 ) * 0.55
                     + rWide * exp( -rH / 60.0 ) * 0.4
                     + rWide * exp( -rTop / 50.0 ) * 0.45;
          float rAO = clamp( 1.0 - rOcc, 0.18, 1.0 );
          reflectedLight.indirectDiffuse *= rAO;
          reflectedLight.indirectSpecular *= rAO;
          reflectedLight.directDiffuse *= mix( 1.0, rAO, 0.6 );
          reflectedLight.directSpecular *= rAO;
        }
      `;
      const patch = (m) => {
        m.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, uniforms);
          sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>' + VERT);
          sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
            .replace('#include <map_fragment>', '#include <map_fragment>' + FRAG_ALBEDO)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + FRAG_ROUGH)
            .replace('#include <aomap_fragment>', '#include <aomap_fragment>' + FRAG_AO);
        };
        m.customProgramCacheKey = () => 'rh-age';
        m.needsUpdate = true;
      };
      const seen = new Set();
      this.scene.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material || [])) {
          if (seen.has(m)) continue;
          seen.add(m);
          if (!m.isMeshStandardMaterial || m.transparent || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) continue;
          if (m.userData.clean || (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b > 0 || m.emissiveMap))) continue;
          patch(m);
        }
      });
    }

    // ---- materials ----
    tex(name, make, repeat) {
      let t = this.texCache.get(name);
      if (!t) {
        const src = make(), THREE = this.THREE;
        const mk = (c, color) => {
          const x = new THREE.CanvasTexture(c);
          if (color) x.colorSpace = THREE.SRGBColorSpace;
          if (repeat !== false) x.wrapS = x.wrapT = THREE.RepeatWrapping;
          x.anisotropy = 8;
          return x;
        };
        t = src.map ? { map: mk(src.map, true), bump: src.bump ? mk(src.bump, false) : null } : { map: mk(src, true), bump: null };
        this.texCache.set(name, t);
      }
      return t;
    }
    surf(key, painter, args, o) {
      const k = 's:' + key;
      let m = this.mats.get(k);
      if (m) return m;
      o = o || {};
      const t = this.tex(painter + JSON.stringify(args), () => painters[painter](...args));
      m = new this.THREE.MeshStandardMaterial({ map: t.map, roughness: o.rough === undefined ? 0.88 : o.rough, metalness: o.metal || 0, color: o.color === undefined ? 0xffffff : o.color });
      if (t.bump && o.bump !== 0) { m.bumpMap = t.bump; m.bumpScale = o.bump || 1.4; }
      m.envMapIntensity = ENV;
      if (o.side) m.side = this.THREE.DoubleSide;
      this.mats.set(k, m);
      return m;
    }
    col(color, rough, metal, opts) {
      const key = 'c:' + color + ':' + rough + ':' + metal + ':' + JSON.stringify(opts || {});
      let m = this.mats.get(key);
      if (!m) {
        m = new this.THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough === undefined ? 0.85 : rough, metalness: metal || 0, envMapIntensity: ENV }, opts || {}));
        this.mats.set(key, m);
      }
      return m;
    }
    basic(color, opts) {
      const key = 'b:' + color + JSON.stringify(opts || {});
      let m = this.mats.get(key);
      if (!m) { m = new this.THREE.MeshBasicMaterial(Object.assign({ color }, opts || {})); this.mats.set(key, m); }
      return m;
    }
    get M() {
      if (this._m) return this._m;
      const s = (k, p, a, o) => this.surf(k, p, a, o);
      const m = (this._m = {
        panelDark: s('panelDark', 'panel', [3, 0x3a2418]),
        panelMahog: s('panelMahog', 'panel', [4, 0x4a2618]),
        panelTeak: s('panelTeak', 'panel', [5, 0x7a5232]),
        acoustic: s('acoustic', 'acoustic', [6, 0x5a1c22], { bump: 2 }),
        damask: s('damask', 'damask', [7, 0x5a1e22, 0xa07a3a]),
        plasterCream: s('plasterCream', 'plaster', [8, 0xcfc2a2, { dry: true, peel: 0.26 }]),
        plasterCorr: s('plasterCorr', 'plaster', [9, 0xc8b894, { dry: true }]),
        plasterMaroon: s('plasterMaroon', 'plaster', [10, 0x6a2a26, { peel: 0.22 }]),
        plasterBeige: s('plasterBeige', 'plaster', [11, 0xbfae8c, { dry: true }]),
        plasterSage: s('plasterSage', 'plaster', [12, 0x9aa896, { dry: true }]),
        plasterPink: s('plasterPink', 'plaster', [13, 0xc88c8c, { peel: 0.3 }]),
        plasterParty: s('plasterParty', 'plaster', [14, 0xd8c890, { dry: true, peel: 0.24 }]),
        plasterCeil: s('plasterCeil', 'plaster', [15, 0xbab09a, { dry: true, grime: 0.6 }]),
        brickGrey: s('brickGrey', 'brick', [16, 0x7a8a7e]),
        brickCream: s('brickCream', 'brick', [17, 0xbcb294], { color: 0xe8e2d4 }),
        marbleGreen: s('marbleGreen', 'marble', [18, 0x2a4a3e, 0xb8c4b0], { rough: 0.35 }),
        marbleDark: s('marbleDark', 'marble', [19, 0x262220, 0x8a8278], { rough: 0.35 }),
        marbleWhite: s('marbleWhite', 'marble', [20, 0xc8c0b2, 0x6a6258], { rough: 0.3 }),
        drape: s('drape', 'drape', [21, 0x1e2230]),
        tileWhite: s('tileWhite', 'tile', [22, 0xd8d6cc], { rough: 0.35 }),
        tileFloor: s('tileFloor', 'tile', [23, 0x9e9a8e, { hex: true, n: 10, grime: 1 }], { rough: 0.5 }),
        carpet: s('carpet', 'carpet', [24, 0x4a0f16, 0xb08a3a, 0x2a6a6a]),
        carpet2: s('carpet2', 'carpet', [25, 0x16203a, 0x6a3a8a, 0x2a8a9a, 1]),
        terrazzo: s('terrazzo', 'terrazzo', [26, 0xb0a48e], { rough: 0.45 }),
        lino: s('lino', 'lino', [27, 0x8a6a4a, 0x5a4a3a], { rough: 0.6 }),
        concrete: s('concrete', 'concrete', [28, 0x8a857a]),
        stageBoards: s('stageBoards', 'boards', [29, 0x6a4a30, { paint: 0x1a1816, n: 10, cover: 0.34 }]),
        floorBoards: s('floorBoards', 'boards', [30, 0x8a6a48, { n: 12 }]),
        ceilTile: s('ceilTile', 'ceilTile', [31]),
        coffer: s('coffer', 'coffer', [32], { bump: 3 }),
        sky: s('sky', 'sky', [33]),
        gilt: s('gilt', 'gilt', [34], { rough: 0.42, metal: 0.35 }),
        velvet: s('velvet', 'velvet', [35, 0x7a1a20], { side: true }),
        velvetBlue: s('velvetBlue', 'velvet', [36, 0x23305a]),
        curtain: s('curtain', 'velvet', [37, 0x6a1018], { side: true, bump: 2 }),
        screenCloth: s('screenCloth', 'screenCloth', [38], { rough: 0.95 }),
        woodDark: this.col(0x2e1c12, 0.6),
        woodMid: this.col(0x6a4a2e, 0.65),
        woodWhite: this.col(0xd8d0c0, 0.6),
        brass: this.col(0xa07a3a, 0.4, 0.5),
        iron: this.col(0x2a2624, 0.6, 0.3),
        steel: this.col(0x6a6c6e, 0.5, 0.4),
        chrome: this.col(0xb0b2b4, 0.3, 0.6),
        rust: this.col(0x6a3a24, 0.9, 0.2),
        black: this.col(0x121012, 0.9),
        foam: this.col(0xc8a85a, 1),
        porcelain: this.col(0xe4e0d6, 0.25),
        tileTrim: this.col(0x2a5a4a, 0.4),
        tileDark: this.col(0x1e2a26, 0.5),
        paper: this.col(0xd8ceb4, 0.95, 0, { side: THREE.DoubleSide }),
        card: this.col(0x9a8466, 0.95),
        plastic: this.col(0x2a2a30, 0.5),
        glass: this.col(0xa8b4b0, 0.05, 0, { transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
        dust: this.col(0x8a8274, 1),
        lath: this.col(0x5a4632, 0.95),
        soot: this.col(0x0c0a09, 1),
      });
      return m;
    }

    // Which room a sim point is in (null in a wall).
    roomAt(x, y) {
      for (const r of this.rooms) if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return r.room;
      return null;
    }
    // The height of the floor to stand on at a sim point (raked rows, stairs, stage), 0 elsewhere.
    floorAt(x, y) {
      let h = 0;
      for (const o of this.walk) {
        const b = o.bbox;
        if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
        if (o.height > h && RH.pointInPts(x, y, o.pts)) h = o.height;
      }
      return h;
    }
    ceilingAt(x, y) { const c = RH.ceilingAt(this.arena, x, y); return c === Infinity ? 300 : c; }
    // Places geometry in metres (three.js axes); B: which batch.
    put(B, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) { B.at(0, 0, 0); B.add(geo, mat, x, y, z, rx, ry, rz, sx, sy, sz); }
    box(B, mat, x0, y0, z0, x1, y1, z1, tile) {
      const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
      this.put(B, this.kit.box(w, h, d, tile), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    }

    // ---- light ----
    makeLights() {
      const THREE = this.THREE, scene = this.scene, a = this.arena;
      this.hemi = new THREE.HemisphereLight(0x8c96b4, 0x3a2a22, 0.4);
      scene.add(this.hemi);
      // Daylight: only reaches in through the holes in the roof (the ceilings cast its shadow everywhere else).
      const sun = (this.sun = new THREE.DirectionalLight(0xffe8c8, 7.5));
      const target = new THREE.Object3D();
      scene.add(target);
      sun.target = target;
      sun.position.copy(this.sunDir).multiplyScalar(60);
      sun.castShadow = true;
      sun.shadow.mapSize.set(4096, 4096);
      const cam = sun.shadow.camera;
      sun.updateMatrixWorld(); target.updateMatrixWorld();
      const look = new THREE.Matrix4().lookAt(sun.position, target.position, new THREE.Vector3(0, 1, 0)), inv = look.clone().invert();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const W = a.w * M / 2 + 1, H = a.h * M / 2 + 1;
      for (const x of [-W, W]) for (const z of [-H, H]) for (const y of [0, 12]) {
        const p = new THREE.Vector3(x, y, z).sub(sun.position).applyMatrix4(inv);
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      }
      Object.assign(cam, { left: x0, right: x1, bottom: y0, top: y1, near: 20, far: 120 });
      cam.updateProjectionMatrix();
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
      scene.add(sun);
      // Point lights (a fixed set: switching them on and off only changes their strength, never the shaders).
      this.points = {};
      const pl = (name, color, x, y, z, dist) => {
        const p = new THREE.PointLight(color, 0, dist, 2);
        p.position.set(x * M, y * M, z * M);
        scene.add(p);
        this.points[name] = p;
        return p;
      };
      pl('screen1', 0xd8e0ff, 0, 200, -360, 34);
      pl('screen2', 0x6a8aff, 0, 150, 470, 16);
      pl('chandelier', 0xffc888, 0, 250, 90, 22);
      for (const s of [-1, 1]) {
        pl('foyer' + s, 0xd8e4ff, s * 1520, 140, 60, 15);
        pl('tube' + s, 0xd8f0e8, s * 698, 230, -440, 9);
        pl('corr' + s, 0xd8f0e8, s * 1080, 200, 464, 10);
        pl('bay' + s, 0xd0dcff, s * 980, 50, -960, 13);
      }
      pl('spark', 0xa8c8ff, 0, -400, 0, 8);
      // The big lights throw shadows (drawn once, then only when something changes), so light stays in
      // its own room instead of soaking through the walls.
      for (const k of ['screen1', 'chandelier', 'foyer-1', 'foyer1']) {
        const p = this.points[k];
        p.castShadow = true;
        p.shadow.mapSize.set(512, 512);
        p.shadow.camera.near = 0.2;
        p.shadow.bias = -0.002;
        p.shadow.normalBias = 0.04;
      }
      // The projector's beam: a spot from the booth onto the screen.
      const b = this.data.balcony;
      const spot = (this.beamLight = new THREE.SpotLight(0xfff4e0, 0, 34, 0.22, 0.4, 1.6));
      spot.position.set(0, (b.top + 56) * M, (b.booth.s - 4) * M);
      spot.target.position.set(0, 230 * M, -280 * M);
      scene.add(spot, spot.target);
      // Lamps for the gun in hand (view.js): whichever of these burn at the moment.
      this.lamps = [
        { lx: 0, ly: 6.2, lz: 90 * M, on: false },
        { lx: 0, ly: 5, lz: -400 * M, on: false },
        { lx: 0, ly: 3.7, lz: 470 * M, on: false },
      ];
      for (const s of [-1, 1]) this.lamps.push({ lx: s * 1520 * M, ly: 3.5, lz: 60 * M, on: true }, { lx: s * 980 * M, ly: 1.3, lz: -960 * M, on: true });
    }
    makeEnv() {
      const THREE = this.THREE, env = new THREE.Scene();
      const geo = new THREE.SphereGeometry(10, 24, 12), col = [], pos = geo.attributes.position, c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) / 10;
        if (y > 0.6) c.setRGB(0.32, 0.3, 0.32, THREE.LinearSRGBColorSpace);
        else if (y > 0) c.setRGB(0.12 + 0.1 * y, 0.08 + 0.06 * y, 0.06, THREE.LinearSRGBColorSpace);
        else c.setRGB(0.05, 0.03, 0.03, THREE.LinearSRGBColorSpace);
        col.push(c.r, c.g, c.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      for (const [x, y, z, s] of [[2, 9, -3, 1.2], [-6, 4, 5, 0.6], [6, 3, -6, 0.8]]) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 2) }));
        b.position.set(x, y, z);
        env.add(b);
      }
      this.envScene = env;
    }

    // ---------------------------------------------------------------------------------------------
    // The shell: floors, walls with their rails and skirting, doorframes and doors, holes knocked through.
    // ---------------------------------------------------------------------------------------------
    floorsAndWalls() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G;
      const FLOOR = { carpet: Mt.carpet, terrazzo: Mt.terrazzo, lino: Mt.lino, concrete: Mt.concrete, boards: Mt.floorBoards, tile: Mt.tileFloor, stagewood: null };
      for (const f of this.floors) {
        let mat = FLOOR[f.kind];
        if (f.room === 'screen2') mat = Mt.carpet2;
        if (!mat) continue;
        this.put(B, flatQuad(THREE, f.x0, f.y0, f.x1, f.y1, 0, f.kind === 'carpet' ? 4.4 : 2), mat, 0, 0, 0);
      }
      // A brass star and the house name set into the foyer terrazzo.
      for (const s of [-1, 1]) {
        const c = canvas(512, 512), g = c.getContext('2d');
        g.translate(256, 256); g.strokeStyle = '#b08a3c'; g.lineWidth = 10;
        g.beginPath(); g.arc(0, 0, 220, 0, TAU); g.stroke();
        g.beginPath(); for (let i = 0; i < 16; i++) { const rr = i % 2 ? 70 : 200, t = (i / 16) * TAU - Math.PI / 2; g.lineTo(Math.cos(t) * rr, Math.sin(t) * rr); } g.closePath(); g.stroke();
        g.fillStyle = '#b08a3c'; g.font = "700 44px Georgia, serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.save(); g.rotate(s > 0 ? Math.PI / 2 : -Math.PI / 2); g.fillText('MAJESTIC', 0, 0); g.restore();
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.35, metalness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), mat);
        m.rotation.x = -Math.PI / 2; m.position.set(s * 1300 * M, 0.004, -150 * M);
        m.receiveShadow = true;
        this.scene.add(m);
      }

      // Walls: each face takes the dress of the room it faces.
      const doorFrames = [];
      for (const o of this.arena.statics) {
        if (o.bound || !['cwall', 'lintel', 'ledge', 'parapet'].includes(o.kind)) continue;
        if (o.kind === 'parapet') continue; // drawn with the balcony
        const base = o.base || 0, top = o.height, pts = o.pts;
        for (let i = 0; i < 4; i++) {
          const p = pts[i], q = pts[(i + 1) % 4];
          const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (L < 1) continue;
          let nx = (q[1] - p[1]) / L, ny = -(q[0] - p[0]) / L;
          const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
          let a = p, b = q;
          if ((mx - o.x) * nx + (my - o.y) * ny < 0) { nx = -nx; ny = -ny; a = q; b = p; }
          // wallQuad faces left of a->b; ours must face (nx, ny).
          const tx = b[0] - a[0], ty = b[1] - a[1];
          if (tx * ny - ty * nx > 0) { const t = a; a = b; b = t; }
          const room = this.roomAt(mx + nx * 14, my + ny * 14) || this.roomAt(mx + nx * 30, my + ny * 30);
          const st = STYLE[room] || STYLE.corridor;
          const jamb = L < 20;
          const floor = Math.max(this.floorAt(mx + nx * 10, my + ny * 10), 0);
          const z0 = Math.max(base, o.kind === 'ledge' ? 0 : 0);
          const u0 = (a[0] + a[1]) * M / 2;
          if (o.kind === 'ledge' || jamb) {
            const mat = o.kind === 'ledge' || o.label === 'hole' ? Mt.brickGrey : (st.skirt && Mt[st.skirt]) || Mt.plasterCorr;
            this.put(B, wallQuad(THREE, a[0], a[1], b[0], b[1], z0, top, 2, u0), o.label === 'door' || o.label === 'raised' ? Mt.woodDark : mat, 0, 0, 0);
            continue;
          }
          this.dressFace(a, b, nx, ny, z0, top, st, L > 30 && base === 0, top >= this.ceilingAt(mx + nx * 14, my + ny * 14) - 4);
        }
        // Underside of a lintel (the door head) and the top of a ledge.
        if (base > 0 && o.kind === 'lintel') {
          const b0 = o.bbox;
          this.put(B, flatQuad(THREE, b0[0], b0[1], b0[2], b0[3], base, 1, true), o.label === 'hole' ? Mt.brickGrey : Mt.plasterCorr, 0, 0, 0);
          if (o.label === 'door' || o.label === 'arch') doorFrames.push(o);
          if (o.label === 'hole') this.raggedHole(o);
        }
        if (o.kind === 'ledge') { const b0 = o.bbox; this.put(B, flatQuad(THREE, b0[0], b0[1], b0[2], b0[3], top, 1), Mt.brickGrey, 0, 0, 0); }
        // A wall that stops short of the ceiling (the booth) shows its top.
        if (o.kind === 'cwall' && base > 0) { const b0 = o.bbox; this.put(B, flatQuad(THREE, b0[0], b0[1], b0[2], b0[3], top, 1), Mt.plasterCorr, 0, 0, 0); }
      }
      for (const o of doorFrames) this.doorway(o);
      // The outer walls (the map's bounds): each room dresses the stretch of them it touches.
      const W = this.arena.w / 2, H = this.arena.h / 2;
      for (const f of this.rooms) {
        const edges = [];
        if (f.y0 <= -H + 1) edges.push([f.x1, -H, f.x0, -H, 0, 1]);
        if (f.y1 >= H - 1) edges.push([f.x0, H, f.x1, H, 0, -1]);
        if (f.x0 <= -W + 1) edges.push([-W, f.y0, -W, f.y1, 1, 0]);
        if (f.x1 >= W - 1) edges.push([W, f.y1, W, f.y0, -1, 0]);
        const st = STYLE[f.room] || STYLE.corridor;
        for (const [ax, ay, bx, by, nx, ny] of edges) {
          const mx = (ax + bx) / 2, my = (ay + by) / 2;
          this.dressFace([ax, ay], [bx, by], nx, ny, 0, this.ceilingAt(mx + nx * 20, my + ny * 20), st, true, true);
        }
      }
    }

    // One wall face from a to b (sim), facing (nx, ny), z0..top: the room's lower band and the wall above,
    // skirting, dado rail and cornice. Along a raked floor or a stair the face is cut into short pieces so the
    // band and its rail climb with the floor.
    // A run of moulding: a profile [[d, h], ...] in metres (d out from the surface, h across the run, from
    // the bottom at the surface out and round to the top at the surface), swept from O along A for len.
    // U is the direction of h, N the outward one (three.js axes, unit arrays). Facets flat: crisp arrises.
    mould(B, mat, prof, O, A, U, N, len) {
      const THREE = this.THREE, pos = [], nor = [], uv = [];
      let acc = 0;
      const P = (d, h, t) => [O[0] + N[0] * d + U[0] * h + A[0] * t, O[1] + N[1] * d + U[1] * h + A[1] * t, O[2] + N[2] * d + U[2] * h + A[2] * t];
      for (let i = 0; i < prof.length - 1; i++) {
        const [d0, h0] = prof[i], [d1, h1] = prof[i + 1], sl = Math.hypot(d1 - d0, h1 - h0);
        if (sl < 1e-6) continue;
        const nd = (h1 - h0) / sl, nh = -(d1 - d0) / sl;
        const n = [N[0] * nd + U[0] * nh, N[1] * nd + U[1] * nh, N[2] * nd + U[2] * nh];
        const a = P(d0, h0, 0), b = P(d1, h1, 0), c = P(d1, h1, len), e = P(d0, h0, len);
        const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const cr = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
        const flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0;
        const v0 = acc / 0.1, v1 = (acc + sl) / 0.1, u1 = len / 0.5;
        const tri = flip ? [[a, 0, v0], [c, u1, v1], [b, 0, v1], [a, 0, v0], [e, u1, v0], [c, u1, v1]] : [[a, 0, v0], [b, 0, v1], [c, u1, v1], [a, 0, v0], [c, u1, v1], [e, u1, v0]];
        for (const [p, u, v] of tri) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(u, v); }
        acc += sl;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      this.put(B, g, mat, 0, 0, 0);
      g.dispose();
    }
    dressFace(a, b, nx, ny, z0, top, st, trim, crown) {
      const THREE = this.THREE, Mt = this.M, B = this.B;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (trim && z0 === 0) { const mx = (a[0] + b[0]) / 2 + nx * 14, my = (a[1] + b[1]) / 2 + ny * 14; this.faces.push({ a, b, nx, ny, top, st, room: this.roomAt(mx, my) }); }
      const fAt = (t) => Math.max(0, this.floorAt(a[0] + (b[0] - a[0]) * t + nx * 8, a[1] + (b[1] - a[1]) * t + ny * 8));
      let n = 1;
      if (L > 24) { for (const t of [0.02, 0.25, 0.5, 0.75, 0.98]) if (Math.abs(fAt(t) - fAt(0.5)) > 2) { n = Math.ceil(L / 11.5); break; } }
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n;
        const p = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], q = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
        const floor = fAt((t0 + t1) / 2), u0 = (p[0] + p[1]) * M / 2;
        const lowTop = floor + st.lowH / M;
        if (st.lowH && z0 < lowTop) {
          this.put(B, wallQuad(THREE, p[0], p[1], q[0], q[1], z0, Math.min(top, lowTop), st.lowH, u0), Mt[st.low], 0, 0, 0);
          if (top > lowTop) this.put(B, wallQuad(THREE, p[0], p[1], q[0], q[1], lowTop, top, 2.2, u0), Mt[st.high], 0, 0, 0);
        } else this.put(B, wallQuad(THREE, p[0], p[1], q[0], q[1], z0, top, 2.2, u0), Mt[st.high], 0, 0, 0);
        if (!trim) continue;
        // Skirting with a moulded top, the dado rail, and (on the panelled walls, where the floor is level)
        // fielded panels framed in a bolection moulding.
        const len = (t1 - t0) * L * M + 0.002, A3 = [Math.cos(ang), 0, Math.sin(ang)], N3 = [nx, 0, ny], UP = [0, 1, 0];
        const O = (h, s) => [p[0] * M + nx * 0.003 + A3[0] * (s || 0), h, p[1] * M + ny * 0.003 + A3[2] * (s || 0)];
        const fy = floor * M;
        if (st.skirt) this.mould(B, Mt[st.skirt], PROF.skirt, O(fy), A3, UP, N3, len);
        if (st.rail && st.lowH) this.mould(B, Mt[st.rail], PROF.rail, O(fy + st.lowH - 0.035), A3, UP, N3, len);
        if (st.panels && n === 1 && len > 0.7 && top > lowTop) {
          const k = Math.max(1, Math.round((len - 0.16) / 1.15)), gap = 0.12, pw = (len - 0.16 - gap * (k - 1)) / k;
          const h0 = fy + 0.27, h1 = fy + st.lowH - 0.12, fr = Mt[st.panels];
          for (let j = 0; j < k; j++) {
            const s0 = 0.08 + j * (pw + gap);
            this.mould(B, fr, PROF.bolect, O(h0, s0), A3, UP, N3, pw);
            this.mould(B, fr, PROF.bolect, O(h1 - 0.034, s0), A3, UP, N3, pw);
            this.mould(B, fr, PROF.bolect, O(h0, s0 + 0.034), UP, A3.map((q) => -q), N3, h1 - h0);
            this.mould(B, fr, PROF.bolect, O(h0, s0 + pw), UP, A3.map((q) => -q), N3, h1 - h0);
            // The raised field inside the frame.
            const fc = O((h0 + h1) / 2, s0 + pw / 2);
            this.put(B, this.kit.box(pw - 0.13, h1 - h0 - 0.13, 0.024), Mt[st.low], fc[0], fc[1], fc[2], 0, -ang, 0);
          }
        }
      }
      if (trim && crown && st.crown) {
        const A3 = [Math.cos(ang), 0, Math.sin(ang)];
        this.mould(B, Mt[st.crown], st.cornice === 'small' ? PROF.cove : PROF.cornice, [a[0] * M + nx * 0.003, top * M - (st.cornice === 'small' ? 0.16 : 0.4), a[1] * M + ny * 0.003], A3, [0, 1, 0], [nx, 0, ny], L * M);
      }
    }

    // Architrave round a door, and what is left of the door itself: open, off a hinge, or gone.
    doorway(o) {
      const Mt = this.M, B = this.B, THREE = this.THREE;
      const b = o.bbox, alongX = (b[2] - b[0]) > (b[3] - b[1]);
      const r = RH.rng(Math.round(o.x * 13 + o.y * 7));
      const w = (alongX ? b[2] - b[0] : b[3] - b[1]) * M, t = (alongX ? b[3] - b[1] : b[2] - b[0]) * M, h = o.base * M;
      const cx = o.x * M, cz = o.y * M, ry = alongX ? 0 : Math.PI / 2;
      const arch = o.label === 'arch';
      const trim = arch ? Mt.gilt : Mt.woodDark;
      const tw = arch ? 0.22 : 0.09;
      for (const side of [-1, 1]) {
        const off = side * (t / 2 + 0.015);
        const ox = alongX ? 0 : off, oz = alongX ? off : 0;
        for (const e of [-1, 1]) {
          const ex = alongX ? e * (w / 2 + tw / 2 - 0.01) : 0, ez = alongX ? 0 : e * (w / 2 + tw / 2 - 0.01);
          this.put(B, this.kit.box(tw, h + tw, 0.03), trim, cx + ox + ex, (h + tw) / 2, cz + oz + ez, 0, ry, 0);
        }
        this.put(B, this.kit.box(w + tw * 2, tw, 0.03), trim, cx + ox, h + tw / 2, cz + oz, 0, ry, 0);
        if (arch) {
          // A keystone and a plaster swag over the arch.
          this.put(B, this.kit.box(0.3, 0.42, 0.06), trim, cx + ox, h + 0.2, cz + oz, 0, ry, 0);
        }
      }
      if (arch) return;
      // The door leaf (or two): swung open against the wall, hanging, lying on the floor, or missing.
      const fate = r();
      if (fate < 0.18) return;
      const leaves = w > 2.2 ? 2 : 1, lw = w / leaves - 0.02;
      const mat = o.label === 'door' && this.roomAt(o.x, o.y + 30) === 'restroom' ? Mt.woodWhite : Mt.woodMid;
      for (let k = 0; k < leaves; k++) {
        const hingeSide = leaves === 2 ? (k ? 1 : -1) : (r() < 0.5 ? -1 : 1);
        const face = r() < 0.5 ? -1 : 1;
        const hx = hingeSide * w / 2;
        let open = (1.1 + r() * 0.45) * face * -hingeSide, tilt = 0, drop = 0;
        if (fate > 0.88) { tilt = 0.12 * hingeSide; drop = 0.06; }
        const g = this.kit.box(lw, h - 0.03 - drop, 0.045);
        const leaf = new THREE.Group();
        const mesh = new THREE.Mesh(g, mat);
        mesh.position.set(-hingeSide * lw / 2, (h - drop) / 2, 0);
        mesh.rotation.z = tilt;
        leaf.add(mesh);
        // Push plate and kick plate.
        const plate = new THREE.Mesh(this.kit.box(0.1, 0.3, 0.05), Mt.brass);
        plate.position.set(-hingeSide * (lw - 0.15), h * 0.5, 0);
        leaf.add(plate);
        const kick = new THREE.Mesh(this.kit.box(lw - 0.06, 0.2, 0.05), Mt.brass);
        kick.position.set(-hingeSide * lw / 2, 0.12, 0);
        leaf.add(kick);
        leaf.position.set(hx, 0, 0);
        leaf.rotation.y = open;
        const holder = new THREE.Group();
        holder.add(leaf);
        holder.position.set(cx, 0, cz);
        holder.rotation.y = ry;
        holder.updateMatrixWorld(true);
        leaf.traverse((m) => { if (m.isMesh) { B.at(0, 0, 0); const e = new THREE.Euler().setFromRotationMatrix(m.matrixWorld), p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld); B.add(m.geometry, m.material, p.x, p.y, p.z, e.x, e.y, e.z); } });
      }
    }

    // Bricks and lath torn round a hole knocked through a wall, a few on the floor under it.
    raggedHole(o) {
      const Mt = this.M, B = this.B, r = RH.rng(Math.round(o.x * 3 + o.y));
      const b = o.bbox, alongX = (b[2] - b[0]) > (b[3] - b[1]);
      const w = (alongX ? b[2] - b[0] : b[3] - b[1]), sill = this.arena.statics.find((s) => s.kind === 'ledge' && Math.abs(s.x - o.x) < 2 && Math.abs(s.y - o.y) < 2);
      const z0 = (sill ? sill.height : 24) * M, z1 = o.base * M;
      const brick = this.kit.box(0.22, 0.07, 0.1);
      for (let i = 0; i < 46; i++) {
        const t = r(), side = r();
        let u, v;
        if (side < 0.35) { u = (t - 0.5) * w * M; v = z1 - r() * 0.15; }
        else if (side < 0.5) { u = (t - 0.5) * w * M; v = z0 + r() * 0.08; }
        else { u = (r() < 0.5 ? -1 : 1) * (w * M / 2 - r() * 0.12); v = z0 + t * (z1 - z0); }
        const off = (r() - 0.5) * 0.4;
        const x = o.x * M + (alongX ? u : off), z = o.y * M + (alongX ? off : u);
        this.put(B, brick, r() < 0.7 ? Mt.brickGrey : Mt.plasterCorr, x, v, z, r() * 0.6, r() * 3, r() * 0.6);
      }
      for (let i = 0; i < 14; i++) {
        const u = (r() - 0.5) * w * M * 1.4, off = (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.5);
        const x = o.x * M + (alongX ? u : off), z = o.y * M + (alongX ? off : u);
        const fz = this.floorAt(x / M, z / M) * M;
        this.put(B, brick, Mt.brickGrey, x, fz + 0.035, z, 0, r() * 3, (r() - 0.5) * 0.3);
      }
    }

    // ---------------------------------------------------------------------------------------------
    // Ceilings: one sheet per box, holed where the roof has gone; what shows up through the holes.
    // ---------------------------------------------------------------------------------------------
    ceilings() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G, H = this.data.heights;
      for (const c of this.arena.layout.ceilings) {
        const h = c.h, cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
        const room = this.roomAt(cx, cy) || this.roomAt(c.x0 + 40, c.y0 + 40);
        const mat = h === H.C1 ? Mt.sky : h === H.CL ? Mt.coffer : room === 'screen2' ? Mt.black : room === 'foyer' ? Mt.plasterCeil : Mt.ceilTile;
        const tile = h === H.C1 ? 22 : h === H.CL ? 3.2 : 1.2;
        const shape = new THREE.Shape();
        shape.moveTo(c.x0, c.y0); shape.lineTo(c.x1, c.y0); shape.lineTo(c.x1, c.y1); shape.lineTo(c.x0, c.y1); shape.closePath();
        for (const ho of this.holes) {
          if (ho.x0 < c.x0 || ho.x1 > c.x1 || ho.y0 < c.y0 || ho.y1 > c.y1) continue;
          const path = new THREE.Path(), r = RH.rng(Math.round(ho.x + ho.y)), n = 14;
          for (let i = 0; i < n; i++) {
            const t = (i / n) * TAU, rx = (ho.x1 - ho.x0) / 2, ry = (ho.y1 - ho.y0) / 2, k = 0.75 + r() * 0.25;
            const px = ho.x + Math.cos(t) * rx * k, py = ho.y + Math.sin(t) * ry * k;
            if (i) path.lineTo(px, py); else path.moveTo(px, py);
          }
          path.closePath();
          shape.holes.push(path);
          ho.h = h;
          ho.path = path;
        }
        const geo = new THREE.ShapeGeometry(shape, 1);
        const pos = geo.attributes.position, n = pos.count;
        const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
          const x = pos.getX(i), y = pos.getY(i);
          P[i * 3] = x * M; P[i * 3 + 1] = h * M; P[i * 3 + 2] = y * M;
          N[i * 3 + 1] = -1;
          U[i * 2] = x * M / tile; U[i * 2 + 1] = y * M / tile;
        }
        const g2 = new THREE.BufferGeometry();
        g2.setAttribute('position', new THREE.BufferAttribute(P, 3));
        g2.setAttribute('normal', new THREE.BufferAttribute(N, 3));
        g2.setAttribute('uv', new THREE.BufferAttribute(U, 2));
        // (x, y) -> (x, h, y) turns the shape's winding over: it already faces down.
        g2.setIndex(new THREE.BufferAttribute(geo.index.array.slice(), 1));

        geo.dispose();
        const mesh = new THREE.Mesh(g2, mat);
        mesh.castShadow = true; mesh.receiveShadow = true;
        this.scene.add(mesh);
        // The lobby's coffers are cut deep: a grid of moulded beams under the painted ceiling, on the
        // lines of the painted coffers (every 1.6 m), each with an ovolo along both lower arrises and a
        // gilt bead; a boss where they cross. They stop short of the holes the roof has let through.
        if (h === H.CL) {
          const step = 64, deep = 0.2, wide = 0.24, Y = h * M;
          const blocked = (x0, y0, x1, y1) => this.holes.some((ho) => x1 > ho.x0 - 10 && x0 < ho.x1 + 10 && y1 > ho.y0 - 10 && y0 < ho.y1 + 10);
          const beam = (x0, y0, x1, y1) => {
            const alongX = Math.abs(x1 - x0) > Math.abs(y1 - y0), L = (alongX ? x1 - x0 : y1 - y0) * M;
            const A = alongX ? [1, 0, 0] : [0, 0, 1], S = alongX ? [0, 0, 1] : [1, 0, 0];
            const mx = (x0 + x1) / 2 * M, mz = (y0 + y1) / 2 * M;
            this.put(B, alongX ? this.kit.box(L, deep, wide) : this.kit.box(wide, deep, L), Mt.plasterCream, mx, Y - deep / 2, mz);
            for (const e of [-1, 1]) {
              const side = S.map((q) => q * e);
              const O = [x0 * M + side[0] * wide / 2, Y - deep, y0 * M + side[2] * wide / 2];
              this.mould(B, Mt.gilt, [[0, 0], [0.006, 0], [0.016, 0.006], [0.022, 0.016], [0.022, 0.024], [0.012, 0.034], [0, 0.036]], O, A, [0, 1, 0], side, L);
            }
            this.put(B, alongX ? this.kit.box(L, 0.012, 0.04) : this.kit.box(0.04, 0.012, L), Mt.gilt, mx, Y - deep - 0.006, mz);
          };
          const gx0 = Math.ceil((c.x0 + 8) / step) * step, gy0 = Math.ceil((c.y0 + 8) / step) * step;
          for (let y = gy0; y < c.y1 - 8; y += step) {
            let run = null;
            for (let x = c.x0; x < c.x1; x += step / 4) {
              const ok = !blocked(x, y - 6, x + step / 4, y + 6);
              if (ok && run === null) run = x;
              if ((!ok || x + step / 4 >= c.x1) && run !== null) { const e = ok ? c.x1 : x; if (e - run > 20) beam(run, y, e, y); run = null; }
            }
          }
          for (let x = gx0; x < c.x1 - 8; x += step) {
            let run = null;
            for (let y = c.y0; y < c.y1; y += step / 4) {
              const ok = !blocked(x - 6, y, x + 6, y + step / 4);
              if (ok && run === null) run = y;
              if ((!ok || y + step / 4 >= c.y1) && run !== null) { const e = ok ? c.y1 : y; if (e - run > 20) beam(x, run, x, e); run = null; }
            }
          }
          const boss = this.lathe([[0.09, 0], [0.085, 0.012], [0.06, 0.03], [0.03, 0.045], [0, 0.05]], 16);
          boss.rotateX(Math.PI);
          for (let y = gy0; y < c.y1 - 8; y += step) for (let x = gx0; x < c.x1 - 8; x += step) if (!blocked(x - 8, y - 8, x + 8, y + 8)) this.put(B, boss, Mt.gilt, x * M, Y - deep - 0.012, y * M);
        }
        // Missing tiles in the suspended ceilings: black voids with cables hanging out.
        if (mat === Mt.ceilTile || mat === Mt.black) {
          const r = RH.rng(Math.round(c.x0 * 7 + c.y0 * 3));
          const area = (c.x1 - c.x0) * (c.y1 - c.y0) * M * M;
          for (let i = 0; i < area / 9; i++) {
            const x = (c.x0 + 30 + r() * (c.x1 - c.x0 - 60)) * M, z = (c.y0 + 30 + r() * (c.y1 - c.y0 - 60)) * M;
            const gx = Math.round(x / 0.6) * 0.6 + 0.3, gz = Math.round(z / 0.6) * 0.6 + 0.3;
            this.put(G, flatQuad(THREE, (gx - 0.29) / M, (gz - 0.29) / M, (gx + 0.29) / M, (gz + 0.29) / M, h - 0.4, 1, true), Mt.soot, 0, 0, 0);
            if (r() < 0.45) {
              // The tile itself hangs from one corner or lies on the floor below.
              if (r() < 0.5) this.put(B, this.kit.box(0.58, 0.015, 0.58), mat, gx + 0.2, h * M - 0.32, gz, 0.2, r() * 3, 1.1);
              else this.put(B, this.kit.box(0.58, 0.015, 0.58), mat, gx + (r() - 0.5) * 0.8, this.floorAt(gx / M, gz / M) * M + 0.01, gz + (r() - 0.5) * 0.8, 0, r() * 3, (r() - 0.5) * 0.2);
            }
            if (r() < 0.5) this.cable(gx, h * M - 0.02, gz, 0.4 + r() * 1.1, r);
          }
        }
      }
      // Through each hole: lath and broken joists, then the sky (bright, casts nothing).
      const skyMat = this.basic(0xcfd8e4, { fog: false });
      for (const ho of this.holes) {
        if (!ho.h) continue;
        const r = RH.rng(Math.round(ho.x * 5 + ho.y));
        const y0 = ho.h * M, rx = (ho.x1 - ho.x0) / 2 * M, rz = (ho.y1 - ho.y0) / 2 * M, cx = ho.x * M, cz = ho.y * M;
        // The well: short walls of plaster and lath up to the roof boards.
        const pts = ho.path.getPoints();
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          this.put(B, wallQuad(THREE, b.x, b.y, a.x, a.y, ho.h, ho.h + 46, 1), Mt.lath, 0, 0, 0);
        }
        this.put(G, flatQuad(THREE, ho.x0 - 40, ho.y0 - 40, ho.x1 + 40, ho.y1 + 40, ho.h + 70, 4, true), skyMat, 0, 0, 0);
        // Joists across, one snapped and hanging down.
        for (let k = -1; k <= 1; k++) {
          const z = cz + k * rz * 0.6;
          if (k === 0 && r() < 0.6) { this.put(B, this.kit.box(0.09, 0.2, rx * 1.3), Mt.lath, cx - rx * 0.3, y0 - 0.1, z, 0.5, Math.PI / 2, 0.9); continue; }
          this.put(B, this.kit.box(rx * 2.6, 0.2, 0.09), Mt.lath, cx, y0 + 1.0, z);
        }
        // Lath strips hanging into the room.
        for (let i = 0; i < 10; i++) {
          const t = r() * TAU, x = cx + Math.cos(t) * rx * 0.9, z = cz + Math.sin(t) * rz * 0.9, len = 0.3 + r() * 0.8;
          this.put(B, this.kit.box(0.03, len, 0.008), Mt.lath, x, y0 - len / 2 + 0.05, z, (r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6);
        }
        // A heap of fallen plaster on the floor below (where the layout has none of its own).
        const fx = ho.x, fy = ho.y, fz = this.floorAt(fx, fy) * M;
        for (let i = 0; i < 30; i++) {
          const a = r() * TAU, d = Math.sqrt(r()) * Math.max(rx, rz) * 0.9, s = 0.05 + r() * r() * 0.3;
          this.put(B, this.kit.box(s, s * 0.25, s * 0.8), r() < 0.6 ? Mt.plasterCeil : Mt.lath, cx + Math.cos(a) * d, fz + s * 0.12, cz + Math.sin(a) * d, (r() - 0.5) * 0.5, r() * 3, (r() - 0.5) * 0.5);
        }
      }
    }

    // A cable hanging from the ceiling, curling at the end (metres).
    cable(x, y, z, len, r) {
      const THREE = this.THREE, pts = [];
      const bx = (r() - 0.5) * 0.3, bz = (r() - 0.5) * 0.3;
      for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new THREE.Vector3(x + bx * t * t, y - len * t, z + bz * t * t + Math.sin(t * 5) * 0.03)); }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.008, 4, false);
      this.put(this.B, g, this.M.black, 0, 0, 0);
      g.dispose();
    }

    // ---------------------------------------------------------------------------------------------
    // Floors to stand on: raked rows, stairs, the stages, sills. Tops and the faces that drop away.
    // ---------------------------------------------------------------------------------------------
    walkSurfaces() {
      const THREE = this.THREE, Mt = this.M, B = this.B;
      for (const o of this.walk) {
        if (o.kind === 'ledge') continue;
        const b = o.bbox, room = this.roomAt(o.x, o.y);
        const top = o.kind === 'stage' ? Mt.stageBoards : room === 'screen2' ? Mt.carpet2 : room === 'stairs1' ? Mt.lino : Mt.carpet;
        this.put(B, flatQuad(THREE, b[0], b[1], b[2], b[3], o.height, o.kind === 'stage' ? 1.6 : top === Mt.lino ? 2.4 : 4.4), top, 0, 0, 0);
        const pts = o.pts;
        for (let i = 0; i < 4; i++) {
          const p = pts[i], q = pts[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
          let nx = (q[1] - p[1]) / L, ny = -(q[0] - p[0]) / L;
          const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
          let a = p, c = q;
          if ((mx - o.x) * nx + (my - o.y) * ny < 0) { nx = -nx; ny = -ny; a = q; c = p; }
          if ((c[0] - a[0]) * ny - (c[1] - a[1]) * nx > 0) { const t = a; a = c; c = t; }
          // Sample the floor just outside along the face (a few points: the face may run past several heights).
          let low = Infinity;
          for (const t of [0.1, 0.5, 0.9]) low = Math.min(low, this.floorAt(p[0] + (q[0] - p[0]) * t + nx * 6, p[1] + (q[1] - p[1]) * t + ny * 6));
          if (low >= o.height - 0.5) continue;
          const face = o.kind === 'stage' ? Mt.black : o.kind === 'step' && room === 'stairs1' ? Mt.plasterMaroon : Mt.woodDark;
          this.put(B, wallQuad(THREE, a[0], a[1], c[0], c[1], low, o.height, 1), face, 0, 0, 0);
          // Brass nosing on stair and row edges.
          if (o.kind !== 'stage' && L > 20) {
            const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
            this.put(B, this.kit.box(L * M, 0.025, 0.03), Mt.brass, mx * M + nx * 0.012, o.height * M - 0.012, my * M + ny * 0.012, 0, -ang, 0);
          }
        }
      }
    }

    // ---------------------------------------------------------------------------------------------
    // Seats: one instanced mesh per kind of wreck and material.
    // ---------------------------------------------------------------------------------------------
    seats() {
      const THREE = this.THREE, Mt = this.M, kit = this.kit;
      const mx = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1));
      // A padded block: rounded in plan, bevelled all round; bend curves it (a seat back cupped to the sitter).
      const pad = (w, h, d, r, bend, sag) => {
        const sh = new THREE.Shape(), a = w / 2 - r, c = h / 2 - r, q = r * 0.6;
        sh.moveTo(-a + q, -c); sh.lineTo(a - q, -c); sh.quadraticCurveTo(a, -c, a, -c + q); sh.lineTo(a, c - q);
        sh.quadraticCurveTo(a, c, a - q, c); sh.lineTo(-a + q, c); sh.quadraticCurveTo(-a, c, -a, c - q); sh.lineTo(-a, -c + q);
        sh.quadraticCurveTo(-a, -c, -a + q, -c);
        const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.002, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 4 });
        g.translate(0, 0, -(d - 2 * r) / 2);
        const P = g.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const x = P.getX(i), y = P.getY(i);
          let z = P.getZ(i) + (bend || 0) * x * x;
          // A cushion sags in the middle and puffs at the seams.
          if (sag && z > 0) z -= sag * (1 - Math.pow(Math.abs(x) / (w / 2), 2)) * (1 - Math.pow(Math.abs(y) / (h / 2), 2));
          P.setZ(i, z);
        }
        g.computeVertexNormals();
        return g;
      };
      // The cast-iron standard: a fluted Art Deco side, splayed foot, scrolled under the arm.
      const standard = (() => {
        const sh = new THREE.Shape();
        sh.moveTo(-0.27, 0); sh.lineTo(0.2, 0); sh.lineTo(0.2, 0.025); sh.lineTo(0.12, 0.04);
        sh.quadraticCurveTo(0.05, 0.2, 0.1, 0.36); sh.quadraticCurveTo(0.16, 0.5, 0.17, 0.6);
        sh.lineTo(0.17, 0.62); sh.lineTo(-0.2, 0.62); sh.quadraticCurveTo(-0.24, 0.62, -0.25, 0.56);
        sh.quadraticCurveTo(-0.18, 0.3, -0.2, 0.05); sh.lineTo(-0.27, 0.025); sh.closePath();
        const hole = new THREE.Path();
        hole.moveTo(-0.1, 0.16); hole.quadraticCurveTo(-0.02, 0.22, -0.06, 0.42); hole.quadraticCurveTo(-0.13, 0.36, -0.1, 0.16);
        sh.holes.push(hole);
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 6 });
        g.translate(0, 0, -0.011);
        g.rotateY(-Math.PI / 2);
        return g;
      })();
      const std = [standard, mx(-0.27, 0, 0)];
      const arm = [pad(0.07, 0.4, 0.035, 0.014), mx(-0.27, 0.64, -0.02, -Math.PI / 2)];
      const medal = [kit.cyl(0.03, 0.03, 0.01, 12), mx(-0.27 - 0.022, 0.42, -0.03, 0, 0, Math.PI / 2)];
      // Seat parts, in the seat's frame: x across, y up, z towards the screen.
      const backG = pad(0.47, 0.56, 0.1, 0.035, 0.35, 0.012), shellG = pad(0.5, 0.6, 0.035, 0.012, 0.35);
      const backV = [backG, mx(0, 0.72, -0.2, -0.16)];
      const shell = [shellG, mx(0, 0.71, -0.262, -0.16)];
      const cushion = pad(0.45, 0.43, 0.1, 0.035, 0, 0.018);
      const seatDown = [cushion, mx(0, 0.45, 0.03, -Math.PI / 2 - 0.05)];
      const panDown = [kit.box(0.44, 0.03, 0.4), mx(0, 0.39, 0.03)];
      // Tipped up on its spring, as they rest: hinged at the back.
      const seatUp = [cushion, mx(0, 0.62, -0.1, -0.12)];
      const panUp = [kit.box(0.44, 0.4, 0.03), mx(0, 0.62, -0.05, -0.12)];
      // Slashed: the velvet split and the yellow foam bulging out.
      const foam = [pad(0.26, 0.2, 0.05, 0.02, 0, -0.02), mx(0.03, 0.5, 0.05, -Math.PI / 2 - 0.05, 0, 0.3)];
      // Back snapped off its bracket, slumped forward onto the seat.
      const backTilt = [backG, mx(0.05, 0.53, -0.02, 0.95, 0.15, 0.25)];
      const shellTilt = [shellG, mx(0.05, 0.52, -0.07, 0.95, 0.15, 0.25)];
      const V = [
        { w: 0.42, parts: { iron: [std, panUp], arm: [arm], velvet: [backV, seatUp], wood: [shell] } },
        { w: 0.3, parts: { iron: [std, panDown], arm: [arm], velvet: [backV, seatDown], wood: [shell] } },
        { w: 0.12, parts: { iron: [std, panDown], arm: [arm], velvet: [backV, seatDown], wood: [shell], foam: [foam] } },
        { w: 0.1, parts: { iron: [std, panDown], arm: [arm], velvet: [backTilt, seatDown], wood: [shellTilt] } },
        { w: 0.06, parts: { iron: [std] } },
      ];
      const lists = V.map(() => []);
      const ends = [];
      const r = RH.rng(77);
      for (const o of this.arena.statics) {
        if (o.kind !== 'seats') continue;
        const room = this.roomAt(o.x, o.y + 1) || (o.y < -270 ? 'screen1' : 'screen2');
        const ry = room === 'screen2' ? Math.PI : 0;
        const floorZ = (o.height - 34) * M;
        const b = o.bbox, w = b[2] - b[0], n = Math.max(1, Math.round(w / 22)), pitch = w / n;
        const cy = o.y * M + (room === 'screen2' ? -0.01 : 0.01);
        const blue = room === 'screen2';
        for (let i = 0; i < n; i++) {
          let pick = r(), v = 0;
          for (let k = 0; k < V.length; k++) { pick -= V[k].w; if (pick <= 0) { v = k; break; } }
          const x = (b[0] + pitch * (i + 0.5)) * M;
          lists[v].push({ m: mx(x, floorZ, cy, 0, ry + (r() - 0.5) * 0.05), blue });
        }
        // The standard closing the row at its right end.
        const ex = (ry ? b[0] : b[2]) * M;
        ends.push(mx(ex + (ry ? -0.27 : 0.27) * (ry ? -1 : 1), floorZ, cy, 0, ry));
      }
      const matOf = { iron: Mt.iron, wood: Mt.woodDark, velvet: Mt.velvet, foam: Mt.foam, arm: Mt.woodMid };
      const add = (geo, mat, mats) => {
        if (!mats.length) return;
        const im = new THREE.InstancedMesh(geo, mat, mats.length);
        mats.forEach((m, i) => im.setMatrixAt(i, m));
        im.castShadow = true; im.receiveShadow = true;
        im.computeBoundingSphere && im.computeBoundingSphere();
        this.scene.add(im);
      };
      V.forEach((v, vi) => {
        for (const key of Object.keys(v.parts)) {
          const geo = merge(THREE, v.parts[key]);
          const red = lists[vi].filter((e) => !e.blue).map((e) => e.m), blue = lists[vi].filter((e) => e.blue).map((e) => e.m);
          if (key === 'velvet') { add(geo, Mt.velvet, red); add(geo, Mt.velvetBlue, blue); }
          else add(geo, matOf[key], red.concat(blue));
        }
      });
      add(merge(THREE, [std]), Mt.iron, ends);
      add(merge(THREE, [arm]), Mt.woodMid, ends);
      add(merge(THREE, [medal]), Mt.brass, ends);
      this.seatCount = lists.reduce((s, l) => s + l.length, 0);
    }

    // ---- placing things in sim units ----
    // A box by its centre (x, y on the ground), its bottom z, its size (w along x, d along y, h up), turned a.
    cube(B, mat, x, y, z, w, d, h, a, tile) {
      this.put(B, this.kit.box(w * M, h * M, d * M, tile), mat, x * M, (z + h / 2) * M, y * M, 0, -(a || 0), 0);
    }
    // A geometry (metres) at a sim point, turned a about the vertical, and optionally tilted first.
    at(B, geo, mat, x, y, z, a, rx, rz) {
      if (rx || rz) {
        const THREE = this.THREE, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -(a || 0), 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, 0, rz || 0)));
        const e = new THREE.Euler().setFromQuaternion(q);
        this.put(B, geo, mat, x * M, z * M, y * M, e.x, e.y, e.z);
      } else this.put(B, geo, mat, x * M, z * M, y * M, 0, -(a || 0), 0);
    }
    // A frame turned a about (x, y): place boxes by local coordinates (lx right, ly forward = +y when a = 0).
    frame(x, y, a, B) {
      const c = Math.cos(a || 0), s = Math.sin(a || 0), self = this;
      B = B || this.B;
      const P = (lx, ly) => [x + lx * c - ly * s, y + lx * s + ly * c];
      return {
        P,
        box(mat, lx, ly, z, w, d, h, tile, b2) { const [px, py] = P(lx, ly); self.cube(b2 || B, mat, px, py, z, w, d, h, a, tile); },
        geo(geo, mat, lx, ly, z, ra, rx, rz, b2) { const [px, py] = P(lx, ly); self.at(b2 || B, geo, mat, px, py, z, (a || 0) + (ra || 0), rx, rz); },
      };
    }
    // A flat picture on a wall face: centre (x, y), z0..z1 in sim units, facing the direction a (0 = facing +y).
    picture(B, mat, x, y, z0, z1, w, a) {
      this.used.push([x, y, w / 2]);
      const g = new this.THREE.PlaneGeometry(w * M, (z1 - z0) * M);
      this.put(B, g, mat, x * M, (z0 + z1) / 2 * M, y * M, 0, -(a || 0), 0);
    }
    canvasMat(c, o) {
      const THREE = this.THREE, t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      o = o || {};
      const m = o.basic ? new THREE.MeshBasicMaterial({ map: t, transparent: !!o.transparent, toneMapped: o.toneMapped !== false, fog: o.fog !== false }) :
        new THREE.MeshStandardMaterial({ map: t, roughness: o.rough === undefined ? 0.8 : o.rough, metalness: o.metal || 0, transparent: !!o.transparent, alphaTest: o.alphaTest || 0, side: o.side ? THREE.DoubleSide : THREE.FrontSide });
      if (!o.basic) m.envMapIntensity = ENV;
      if (o.emissive) { m.emissiveMap = t; m.emissive = new THREE.Color(0x000000); }
      return m;
    }
    // A framed film poster on a wall (facing a), lit from inside when glowing (a lightbox case).
    poster(x, y, z, a, film, seed, lightbox) {
      const c = caseCanvas(seed, ['bleached', 'empty', 'torn'][film % 3], 256, 384);
      this.used.push([x, y, 36]);
      const mat = this.canvasMat(c, { rough: 0.55, emissive: lightbox });
      const F = this.frame(x, y, a);
      F.box(lightbox ? this.M.brass : this.M.woodDark, 0, 0.4, z - 4, 64, 3, 92);
      F.geo(new this.THREE.PlaneGeometry(1.4, 2.1), mat, 0, 2.1, z + 42);
      F.geo(new this.THREE.PlaneGeometry(1.42, 2.12), this.M.glass, 0, 2.6, z + 42, 0, 0, 0, this.G);
      if (lightbox) this.toggles.push({ mat, k: 0.55, color: 0xfff0d8, flick: 0.2 });
      return mat;
    }
    // Something that lights with the power: an emissive material, or a basic glow.
    glowMat(color, k) {
      const THREE = this.THREE, m = new THREE.MeshStandardMaterial({ color: 0x302a24, roughness: 0.4, emissive: new THREE.Color(color), emissiveIntensity: 0 });
      m.envMapIntensity = ENV;
      this.toggles.push({ mat: m, k: k || 1, color });
      return m;
    }

    // ---------------------------------------------------------------------------------------------
    // SCREEN 1: the proscenium, the screen and its curtains, the organ and the piano, sconces and exits.
    // ---------------------------------------------------------------------------------------------
    screenOne() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G, S = this.data.screen1;
      const yW = -280; // the face of the screen wall
      // The screen: its picture is drawn in dynamics(); here the black masking round it.
      const top = 392, bot = 70;
      this.screen1 = { x0: S.x0, x1: S.x1, z0: bot, z1: top, y: yW - 1.5 };
      this.cube(B, Mt.black, 0, yW - 1, bot - 10, (S.x1 - S.x0) + 40, 1, 10);
      this.cube(B, Mt.black, 0, yW - 1, top, (S.x1 - S.x0) + 40, 1, 8);
      for (const s of [-1, 1]) this.cube(B, Mt.black, s * (S.x1 + 10), yW - 1, bot - 10, 20, 1, top - bot + 18);
      // Proscenium: fluted gilt pilasters from the stage up, a frieze across the top, gilt masks of comedy and tragedy.
      for (const s of [-1, 1]) {
        const x = s * 500;
        this.cube(B, Mt.gilt, x, yW - 6, 30, 44, 12, 410, 0, 1);
        for (let k = -1; k <= 1; k++) this.cube(B, Mt.woodDark, x + k * 12, yW - 12.3, 50, 4, 1, 360);
        this.cube(B, Mt.gilt, x, yW - 9, 30, 56, 18, 22, 0, 1);       // base
        this.cube(B, Mt.gilt, x, yW - 9, 400, 60, 18, 16, 0, 1);      // capital
        // The mask: a disc with eyes and a mouth cut into it, smiling one side, weeping the other.
        const mask = new THREE.SphereGeometry(0.42, 18, 12, 0, TAU, 0, Math.PI / 2);
        this.at(B, mask, Mt.gilt, x, yW - 12, 330, 0, -Math.PI / 2);
        for (const e of [-1, 1]) this.at(B, new THREE.SphereGeometry(0.07, 8, 6), Mt.black, x + e * 6, yW - 28, 338);
        const mouth = new THREE.TorusGeometry(0.14, 0.03, 6, 12, Math.PI);
        this.at(B, mouth, Mt.black, x, yW - 28, s < 0 ? 324 : 318, 0, 0, s < 0 ? Math.PI : 0);
      }
      // The pelmet across the top: swagged velvet with a gold fringe (hides the top of the screen frame).
      const pel = new THREE.PlaneGeometry(1080 * M, 48 * M, 60, 4), pp = pel.attributes.position;
      for (let i = 0; i < pp.count; i++) {
        const x = pp.getX(i), y = pp.getY(i);
        const sw = Math.abs(Math.sin(x / 1080 * M * 0 + x * 2.2)) * 0.35;  // swags
        pp.setY(i, y - (y < 0 ? sw : 0));
        pp.setZ(i, Math.sin(x * 9) * 0.05 + 0.05);
      }
      pel.computeVertexNormals();
      this.put(B, pel, Mt.curtain, 0, (440 - 24) * M, (yW - 20) * M);
      for (let i = 0; i < 108; i++) {
        const x = (-540 + i * 10 + 5) * M, sw = Math.abs(Math.sin(x * 2.2)) * 0.35;
        this.put(B, this.kit.box(0.06, 0.16, 0.02), Mt.gilt, x, (440 - 48) * M - sw - 0.06, (yW - 19) * M);
      }
      // Tab curtains, drawn back to the sides (separate meshes: they stir when the doors bang and shots pass).
      this.curtains = [];
      const mkCurtain = (w, h, folds, torn) => {
        const g = new THREE.PlaneGeometry(w, h, folds * 4, 12), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), t = (y + h / 2) / h;
          p.setZ(i, Math.sin((x / w) * folds * TAU) * 0.12 * (0.6 + 0.4 * t));
          if (torn && y < -h / 2 + 0.6 && x > 0) p.setY(i, y + (x / w) * 1.4); // the hem ripped away on a slant
        }
        g.computeVertexNormals();
        g.translate(0, -h / 2, 0);
        return g;
      };
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        const torn = s > 0;
        const m = new THREE.Mesh(mkCurtain(3.4, 9.4, 7, torn), Mt.curtain);
        m.position.set(s * (S.x1 + 60) * M, 0, 0);
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
        g.position.set(0, 438 * M, (yW - 30) * M);
        if (torn) { m.rotation.z = 0.05; } // hangs off a broken runner
        this.scene.add(g);
        this.curtains.push({ g, m, phase: s * 1.7 });
      }
      // The east curtain has come half off its rail: a heap of velvet on the stage below it.
      const heap = new THREE.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI / 2);
      this.at(B, heap, Mt.curtain, 520, -330, 30, 0, 0, 0);
      this.put(B, heap, Mt.curtain, 520 * M, 30 * M, -330 * M, 0, 0.4, 0, 1.4, 0.35, 0.9);
      // Footlights along the stage lip; the stage front itself.
      // Each a brass shell turned to the stage with its bulb (some gone), on an iron trough.
      const fhood = new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI, 0, Math.PI / 2), fbulb = new THREE.SphereGeometry(0.032, 8, 6);
      const fbrass = this.col(0x8a6a34, 0.45, 0.5, { side: THREE.DoubleSide }), fglass = this.col(0xd8d2c0, 0.15);
      for (const s of [-1, 1]) this.cube(B, Mt.iron, s * 320, -383, 30, 580, 9, 1.6);
      let fl = 0;
      for (let x = -600; x <= 600; x += 40) {
        if (Math.abs(x) < 30) continue;
        this.at(B, fhood, fbrass, x, -382, 31.6, Math.PI);
        this.cube(B, Mt.iron, x, -382, 31.6, 3, 3, 1.5);
        if (fl++ % 5 !== 3) this.at(B, fbulb, fglass, x, -382, 34);
      }
      // Stage clutter: a stepladder on its side, a microphone stand, a coil of cable, film cans, a chair.
      const F = this.frame(-200, -330, 0.4);
      for (const e of [-1, 1]) F.box(Mt.steel, e * 16, 0, 30, 4, 140, 4);
      for (let k = 0; k < 6; k++) F.box(Mt.steel, 0, -60 + k * 24, 30, 32, 3, 3);
      const mic = this.frame(140, -350, 0);
      mic.geo(this.kit.cyl(0.18, 0.2, 0.02, 14), Mt.iron, 0, 0, 30);
      mic.geo(this.kit.cyl(0.012, 0.012, 1.6, 6), Mt.chrome, 0, 30, 34, 0, Math.PI / 2 - 0.05);
      mic.geo(this.kit.cyl(0.022, 0.018, 0.12, 10), Mt.black, 0, 63.5, 35.6, 0, Math.PI / 2 - 0.05);
      mic.geo(new THREE.SphereGeometry(0.034, 12, 8), Mt.chrome, 0, 67, 35.8);
      for (let k = 0; k < 3; k++) mic.geo(this.kit.cyl(0.008, 0.008, 0.34, 5), Mt.iron, Math.cos(k * 2.09) * 4, Math.sin(k * 2.09) * 4, 31.5, k * 2.09 + Math.PI / 2, Math.PI / 2 - 0.12);
      this.coil(80, -320, 30, 0.35);
      this.reels(-60, -300, 30, 4, 7);
      this.chair(320, -340, 30, 2.4, true);

      // The organ console (west) and a grand piano under a dust sheet (east).
      // The theatre organ's console: ivory lacquer and gilt, three manuals stepping back under a horseshoe
      // of coloured stop tabs, a music desk with the last score on it, the bench and the pedalboard on the
      // house side (the organist sat with their back to the audience). A dust sheet slid half off one end.
      const org = this.frame(-425, -414, 0);
      const ivory = this.col(0xcfc3a4, 0.4), black = this.col(0x141212, 0.35);
      org.geo(this.slab(2.3, 0.9, 0.08, 0.05), Mt.marbleDark, 0, 2, 0);
      org.geo(this.slab(2.16, 0.62, 0.8, 0.12), ivory, 0, 8, 3);
      org.geo(this.slab(2.2, 0.66, 0.03, 0.13), Mt.gilt, 0, 8, 6);
      org.geo(this.slab(2.2, 0.66, 0.03, 0.13), Mt.gilt, 0, 8, 34);
      for (const e of [-1, 1]) {
        org.geo(this.slab(0.12, 0.86, 1.1, 0.04), ivory, e * 44, 2, 3);
        org.geo(new THREE.TorusGeometry(0.1, 0.014, 6, 16, Math.PI * 1.5), Mt.gilt, e * 46.6, -8, 34, Math.PI / 2, 0, 0);
        org.geo(new THREE.TorusGeometry(0.06, 0.012, 6, 14, Math.PI * 1.5), Mt.gilt, e * 46.6, 4, 22, Math.PI / 2, 0, 0);
      }
      // Manuals: key bed, naturals, sharps, three tiers.
      for (let m = 0; m < 3; m++) {
        const z = 31 + m * 4.2, ly = -10 + m * 4.6;
        org.box(black, 0, ly, z - 1.2, 80, 6, 1.2);
        org.box(Mt.porcelain, 0, ly - 1.2, z, 74, 5.4, 0.9);
        for (let k = 0; k < 36; k++) if ([1, 3, 6, 8, 10].includes(k % 12)) org.box(black, -36 + k * 2.06, ly + 0.6, z + 0.9, 1.1, 3.2, 0.8);
      }
      // The horseshoe stop rail and its tabs in three rows.
      const rail = new THREE.TorusGeometry(0.98, 0.05, 6, 30, Math.PI);
      rail.scale(1, 0.42, 1);
      for (const z of [48, 53]) org.geo(rail, Mt.gilt, 0, 12, z, 0, -Math.PI / 2, 0);
      const TAB = [this.col(0xc82020, 0.4), this.col(0xe8e0d0, 0.4), black, this.col(0xd8a020, 0.4)];
      for (let row = 0; row < 3; row++) for (let i = 0; i < 22; i++) {
        const t = 0.12 * Math.PI + (i / 21) * 0.76 * Math.PI, R = 39 - row * 2;
        const lx = Math.cos(t) * R, ly = 12 - Math.sin(t) * R * 0.42;
        org.geo(this.kit.box(0.035, 0.012, 0.06), TAB[(i * 7 + row * 3) % 4], lx, ly, 49 + row * 1.6 + (i % 5 === 2 ? -1.2 : 0), -t + Math.PI / 2, -0.5, 0);
      }
      // Music desk: an angled panel with a lamp and the score left open.
      org.geo(this.kit.box(0.9, 0.36, 0.02), ivory, 0, 6, 58, 0, -0.35, 0);
      org.geo(this.kit.box(0.56, 0.28, 0.006), Mt.paper, 0, 5.3, 58.5, 0, -0.35, 0);
      org.geo(this.kit.cyl(0.012, 0.012, 0.2, 6), Mt.brass, 12, 7, 64, 0, 0.5, 0);
      org.geo(new THREE.CylinderGeometry(0.03, 0.06, 0.06, 10, 1, true), Mt.brass, 12, 4, 67, 0, 0.9, 0);
      // Bench, pedalboard.
      org.geo(this.slab(1.1, 0.36, 0.08, 0.04), this.col(0x5a1a1e, 0.75), 0, -30, 20);
      for (const e of [-1, 1]) org.box(ivory, e * 24, -30, 0, 3, 12, 20);
      org.box(Mt.woodMid, 0, -24, 0, 70, 22, 2);
      for (let k = 0; k < 13; k++) org.geo(this.kit.box(0.05, 0.03, 0.5), k % 3 === 1 ? black : Mt.woodMid, -30 + k * 5, -26, 3, (k - 6) * 0.025, 0, 0);
      // The dust sheet, slid off the west end into a heap.
      const sheetHeap = new THREE.SphereGeometry(1, 12, 8, 0, TAU, 0, Math.PI / 2), hp = sheetHeap.attributes.position;
      for (let i = 0; i < hp.count; i++) hp.setY(i, hp.getY(i) * (0.7 + Math.sin(i * 1.7) * 0.15));
      sheetHeap.computeVertexNormals();
      this.put(B, sheetHeap, this.col(0xb8b0a0, 0.95), -470 * M, 0, -428 * M, 0, 0.4, 0, 0.35, 0.22, 0.3);
      org.geo(this.kit.box(0.7, 0.01, 0.62), this.col(0xb8b0a0, 0.95), -32, 8, 35.5, 0, 0, 0.08);
      // The grand piano under its dust sheet: the cloth takes the shape of the case and the music desk,
      // falls in folds to the knee, and the turned legs, the pedal lyre and the stool show beneath.
      {
        const P = this.frame(425, -414, 0.35), cloth = this.col(0xb8b0a0, 0.95), lacquer = this.col(0x0e0c0c, 0.25);
        const out = new THREE.Shape();
        out.moveTo(-0.78, -0.38); out.lineTo(0.78, -0.38); out.lineTo(0.78, 0.45);
        out.bezierCurveTo(0.78, 0.95, 0.26, 1.0, 0.16, 1.45); out.bezierCurveTo(0.1, 1.78, -0.78, 1.84, -0.78, 1.42); out.closePath();
        const sheet = new THREE.ExtrudeGeometry(out, { depth: 0.6, steps: 6, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 18 });
        sheet.rotateX(-Math.PI / 2);
        const sp = sheet.attributes.position;
        for (let i = 0; i < sp.count; i++) {
          const vx = sp.getX(i), vy = sp.getY(i), vz = sp.getZ(i) + 0.6, f = Math.max(0, Math.min(1, (0.45 - vy) / 0.45));
          if (f <= 0) continue;
          const ang = Math.atan2(vz, vx), d = Math.hypot(vx, vz) || 1, push = f * (0.05 + 0.045 * Math.sin(ang * 15) + 0.02 * Math.sin(ang * 37));
          sp.setX(i, vx + (vx / d) * push); sp.setZ(i, sp.getZ(i) + (vz / d) * push);
          sp.setY(i, vy + f * 0.03 * Math.sin(ang * 9));
        }
        sheet.computeVertexNormals();
        P.geo(sheet, cloth, 0, 0, 18);
        P.geo(this.slab(0.95, 0.16, 0.2, 0.06), cloth, 0, 2, 43);
        const leg = this.lathe([[0.05, 0], [0.055, 0.03], [0.03, 0.08], [0.045, 0.25], [0.06, 0.55], [0.07, 0.7]], 12);
        for (const [lx, ly] of [[-24, 8], [24, 8], [-14, -52]]) { P.geo(leg, lacquer, lx, ly, 0); P.geo(this.kit.cyl(0.03, 0.03, 0.03, 10), Mt.brass, lx, ly, 0.6, 0, 0, Math.PI / 2); }
        P.box(lacquer, 0, 4, 2, 14, 5, 3);
        for (const e of [-1, 1]) P.geo(this.kit.cyl(0.012, 0.012, 0.6, 6), lacquer, e * 4, 4, 14);
        for (const e of [-1, 0, 1]) P.box(Mt.brass, e * 3, 8, 2.4, 1.6, 5, 0.6);
        // The stool, pushed back.
        P.geo(this.lathe([[0.17, 0], [0.17, 0.015], [0.03, 0.05], [0.025, 0.4], [0.05, 0.46]], 14), lacquer, 8, 46, 0);
        P.geo(this.kit.cyl(0.17, 0.17, 0.07, 18), Mt.velvet, 8, 46, 19.8);
      }
      // Sconces along the side walls (scallop shells of frosted glass), and the gilt grilles of the organ chambers.
      const shell = new THREE.SphereGeometry(0.28, 12, 6, 0, Math.PI, 0, Math.PI / 2);
      const sconceGlow = this.glowMat(0xffc890, 2.2);
      for (const s of [-1, 1]) {
        for (const y of [-860, -720, -580]) {
          if (y === -720 && s) { /* under the balcony on both sides: still lit */ }
          this.at(B, shell, sconceGlow, s * 618, y, 250, s < 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0);
          this.cube(B, Mt.gilt, s * 618, y, 236, 6, 30, 14);
        }
        // Organ grilles high on the side walls by the stage.
        const gx = s * 619;
        this.cube(B, Mt.gilt, gx, -360, 200, 4, 140, 200);
        for (let k = 0; k < 9; k++) this.cube(B, Mt.woodDark, gx + s * -1.2, -424 + k * 16, 210, 2, 4, 180);
        for (let k = 0; k < 6; k++) this.cube(B, Mt.gilt, gx + s * -2, -360, 214 + k * 30, 2, 136, 3);
      }
      // Step lights on the aisle risers: tiny amber lamps that come on with the house.
      const stepGlow = this.glowMat(0xffa860, 1.4);
      for (let i = 0; i < S.rows; i++) {
        const y = S.front - S.row * i;
        for (const x of [-590, -325]) this.cube(B, stepGlow, x, y - 1, (i) * 6 + 1, 8, 1.5, 3);
      }
      // Wall-mounted exit signs over the doors.
      this.exit(-619, -425, 108, -Math.PI / 2);
      this.exit(-619, -960, 108 + 162, -Math.PI / 2);
      this.exit(-1008 + 9, 160, 140, -Math.PI / 2);
    }

    // A coil of cable on the floor (sim units, radius in metres).
    coil(x, y, z, r) {
      const THREE = this.THREE;
      for (let k = 0; k < 4; k++) this.at(this.B, new THREE.TorusGeometry(r * (1 - k * 0.08), 0.015, 5, 24), this.M.black, x + k, y, z + 1 + k * 1.2, 0, Math.PI / 2 + k * 0.05);
    }
    // Film cans, some open with a spill of film.
    reels(x, y, z, n, seed) {
      const THREE = this.THREE, r = RH.rng(seed), can = this.kit.cyl(0.19, 0.19, 0.04, 18);
      const tin = this.col(0x8a8a86, 0.4, 0.7);
      const loose = Math.min(2, n - 2);
      for (let i = 0; i < n - loose; i++) this.at(this.B, can, i % 3 ? tin : this.M.rust, x + (r() - 0.5) * 2.4, y + (r() - 0.5) * 2.4, z + 0.8 + i * 1.62, r() * 3);
      for (let i = 0; i < loose; i++) { const a = r() * TAU, d = 16 + r() * 8; this.at(this.B, can, tin, x + Math.cos(a) * d, y + Math.sin(a) * d, z + 0.8 + i * 1.62, r() * 3); }
      const pts = [];
      for (let i = 0; i < 9; i++) pts.push(new THREE.Vector3((x + 10 + i * 6) * M, (z + 0.3) * M, (y + Math.sin(i) * 6) * M));
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.006, 3, false);
      this.put(this.B, g, this.col(0x2a1a10, 0.3), 0, 0, 0);
    }
    // A plain wooden chair, possibly on its back.
    chair(x, y, z, a, fallen) {
      const THREE = this.THREE, Mt = this.M;
      if (!this.chairGeo) {
        // Turned front legs, back legs that run on up as the posts of a raked back, stretchers, a
        // rounded seat, a crest rail and a middle rail with three spindles between them.
        const parts = [], rod = (r, len) => new THREE.CylinderGeometry(r, r, len, 6);
        for (const e of [-1, 1]) {
          parts.push([new THREE.CylinderGeometry(0.02, 0.013, 0.45, 8), e * 0.18, 0.225, 0.17, 0.04, 0, -e * 0.04]);
          parts.push([new THREE.CylinderGeometry(0.016, 0.014, 0.92, 8), e * 0.17, 0.46, -0.19, -0.1, 0, -e * 0.02]);
          parts.push([rod(0.009, 0.36), e * 0.18, 0.16, -0.01, Math.PI / 2, 0, 0]);
        }
        parts.push([rod(0.009, 0.36), 0, 0.2, 0.17, 0, 0, Math.PI / 2]);
        parts.push([this.slab(0.42, 0.4, 0.03, 0.06), 0, 0.44, 0]);
        parts.push([new THREE.BoxGeometry(0.38, 0.09, 0.022), 0, 0.86, -0.23, -0.1, 0, 0]);
        parts.push([new THREE.BoxGeometry(0.34, 0.035, 0.018), 0, 0.62, -0.206, -0.1, 0, 0]);
        for (const k of [-1, 0, 1]) parts.push([rod(0.007, 0.22), k * 0.09, 0.74, -0.218, -0.1, 0, 0]);
        this.chairGeo = this.join(parts);
      }
      if (fallen) this.at(this.B, this.chairGeo, Mt.woodMid, x, y, z + 9.6, a, -Math.PI / 2);
      else this.at(this.B, this.chairGeo, Mt.woodMid, x, y, z, a);
    }
    // A green running-man exit sign (glows dimly always: its battery has outlived everything else).
    exit(x, y, z, a) {
      this.used.push([x, y, 16]);
      if (!this.exitMat) {
        const c = signCanvas('EXIT', '#0b4a2a', '#c8ffd8', { w: 256, h: 96, font: "800 64px 'Arial Narrow', Arial, sans-serif" });
        this.exitMat = this.canvasMat(c, { basic: true });
        this.exitMat.color.setScalar(0.5);
        this.exitSigns = [];
      }
      const F = this.frame(x, y, a);
      F.box(this.M.plastic, 0, 0, z, 44, 4, 17);
      F.geo(new this.THREE.PlaneGeometry(1.0, 0.38), this.exitMat, 0, 2.2, z + 8.5, 0, 0, 0, this.G);
      this.exitSigns.push([x, y, z]);
    }

    // ---------------------------------------------------------------------------------------------
    // The balcony: deck, its gilded front, three rows, and the projection booth behind them.
    // ---------------------------------------------------------------------------------------------
    balcony() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G, b = this.data.balcony;
      const x0 = -620, x1 = 620;
      // Deck: carpet on top, plaster soffit underneath with recessed downlights, a deep moulded fascia.
      this.put(B, flatQuad(THREE, x0, b.n, x1, b.s, b.top, 4.4), Mt.carpet, 0, 0, 0);
      this.put(B, flatQuad(THREE, x0, b.n, x1, b.s, b.base, 1.5, true), Mt.plasterCeil, 0, 0, 0);
      this.put(B, wallQuad(THREE, x1, b.s, x0, b.s, b.base - 2, b.top, 1), Mt.plasterCream, 0, 0, 0);
      this.cube(B, Mt.gilt, 0, b.s + 2, b.base - 6, 1240, 5, 6);
      const down = this.glowMat(0xffd8a8, 1.6);
      for (let x = -560; x <= 560; x += 140) for (const y of [-800, -880, -960]) {
        this.put(G, new THREE.CircleGeometry(0.12, 12), down, x * M, b.base * M - 0.005, y * M, Math.PI / 2, 0, 0);
      }
      // A patch of soffit has come down: lath showing, plaster on the seats below.
      this.put(G, flatQuad(THREE, -250, -830, -170, -790, b.base - 0.5, 0.5, true), Mt.lath, 0, 0, 0);
      for (let i = 0; i < 9; i++) this.cube(B, Mt.lath, -250 + i * 9, -810, b.base - 3, 1.5, 40, 1.2);
      // The parapet: plaster panels framed in gilt, a velvet-topped rail, brass lamps at the ends.
      for (const o of this.arena.statics) {
        if (o.kind !== 'parapet') continue;
        const bb = o.bbox, w = bb[2] - bb[0], cx = o.x;
        this.cube(B, Mt.plasterCream, cx, o.y, b.top, w, 10, 34);
        this.cube(B, Mt.velvet, cx, o.y, b.top + 34, w + 2, 14, 4);
        this.cube(B, Mt.gilt, cx, o.y + 5.5, b.top + 4, w, 1, 3);
        this.cube(B, Mt.gilt, cx, o.y + 5.5, b.top + 28, w, 1, 3);
        const n = Math.max(1, Math.round(w / 64));
        for (let k = 0; k < n; k++) {
          const px = bb[0] + (k + 0.5) * (w / n);
          this.cube(B, Mt.gilt, px, o.y + 5.6, b.top + 10, w / n - 14, 0.6, 1.2);
          this.cube(B, Mt.gilt, px, o.y + 5.6, b.top + 22, w / n - 14, 0.6, 1.2);
          // A shield boss on each panel.
          this.at(B, new THREE.SphereGeometry(0.09, 10, 6, 0, TAU, 0, Math.PI / 2), Mt.gilt, px, o.y + 5.6, b.top + 17, 0, -Math.PI / 2);
        }
        // The fascia under it down to the soffit continues the moulding.
        this.put(B, wallQuad(THREE, bb[2], b.s - 0.1, bb[0], b.s - 0.1, b.base - 2, b.top, 1), Mt.plasterCream, 0, 0, 0);
      }
      // The parapet's gap: a brass handrail bent where someone fell through.
      const rail = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-300 * M, 196 * M, -765 * M), new THREE.Vector3(-260 * M, 190 * M, -758 * M), new THREE.Vector3(-232 * M, 168 * M, -745 * M), new THREE.Vector3(-214 * M, 150 * M, -742 * M)]), 12, 0.02, 6, false);
      this.put(B, rail, Mt.brass, 0, 0, 0);
      // The booth: windows for the projectors in its front, a door each side (in the layout), a sign over the door.
      const bo = b.booth;
      for (const s of [-1, 1]) {
        const x = s * 60;
        this.cube(G, Mt.soot, x, bo.s + 8.6, 210, 34, 1, 24);
        this.put(G, new THREE.PlaneGeometry(30 * M, 20 * M), Mt.glass, x * M, 222 * M, (bo.s + 9.2) * M);
      }
      const sign = this.canvasMat(signCanvas('PROJECTION', '#2a1a12', '#d8c090', { w: 512, h: 96, font: "700 52px Georgia, serif" }), { rough: 0.6 });
      this.picture(B, sign, 0, bo.s + 9, 250, 262, 70, 0);
      // Booth interior: two great projectors on their pedestals facing the ports, a rewind bench, reel racks.
      for (const s of [-1, 1]) {
        const F = this.frame(s * 60, -950, 0);
        // A carbon-arc projector: a cast pedestal, the mechanism head with its lens turret, the drum of
        // the lamphouse behind with a flue to the roof, a film magazine above and another below.
        const T = b.top, enamel = this.col(0x38463e, 0.45, 0.5), drum = this.col(0x2c3630, 0.4, 0.6);
        F.geo(this.slab(0.8, 1.3, 0.05, 0.05), Mt.iron, 0, 0, T);
        F.geo(this.slab(0.42, 0.5, 1.1, 0.1), enamel, 0, -4, T + 2);
        F.geo(this.slab(0.5, 0.7, 0.62, 0.06), enamel, 0, 8, T + 46);
        F.geo(this.kit.cyl(0.3, 0.3, 0.75, 20), enamel, 0, -30, T + 62, 0, Math.PI / 2);
        for (let k = 0; k < 5; k++) F.geo(new THREE.TorusGeometry(0.305, 0.012, 5, 24), Mt.iron, 0, -42 + k * 6, T + 62);
        F.geo(this.kit.cyl(0.2, 0.2, 0.03, 18), Mt.iron, 0, -45.4, T + 62, 0, Math.PI / 2);
        F.geo(this.kit.cyl(0.03, 0.03, 0.04, 8), Mt.brass, 5, -46.2, T + 62, 0, Math.PI / 2);
        F.geo(this.kit.cyl(0.06, 0.06, 1.7, 10), Mt.steel, 0, -30, T + 107);
        F.geo(this.kit.cyl(0.09, 0.09, 0.05, 10), Mt.steel, 0, -30, T + 75);
        for (const [ly, z] of [[10, T + 88], [20, T + 28]]) {
          F.geo(this.kit.cyl(0.42, 0.42, 0.12, 28), drum, 0, ly, z, 0, 0, Math.PI / 2);
          F.geo(this.kit.cyl(0.07, 0.07, 0.15, 12), Mt.chrome, 0, ly, z, 0, 0, Math.PI / 2);
          F.geo(new THREE.TorusGeometry(0.42, 0.012, 5, 28), Mt.iron, 3.2, ly, z, Math.PI / 2);
        }
        F.box(this.col(0x2a1a10, 0.3), -2, 18, T + 44, 0.3, 1.4, 30);
        F.geo(this.kit.cyl(0.1, 0.1, 0.22, 14), Mt.iron, 0, 26, T + 60, 0, Math.PI / 2);
        F.geo(this.kit.cyl(0.07, 0.085, 0.26, 14), Mt.chrome, 0, 34, T + 60, 0, Math.PI / 2);
        F.geo(this.kit.cyl(0.062, 0.062, 0.01, 14), this.col(0x10141c, 0.05), 0, 39.3, T + 60, 0, Math.PI / 2);
        F.geo(new THREE.TorusGeometry(0.08, 0.01, 5, 16), Mt.iron, 11, 2, T + 56, Math.PI / 2);
        F.geo(this.kit.cyl(0.012, 0.012, 0.06, 6), Mt.iron, 10.6, 2, T + 56, 0, 0, Math.PI / 2);
        F.box(Mt.brass, 10.2, 12, T + 62, 0.4, 8, 3);
        F.box(Mt.iron, -9.4, -4, T + 24, 2, 8, 10);
        F.geo(this.kit.box(0.012, 0.14, 0.012), Mt.brass, -11, -4, T + 31, 0, 0.5);
      }
      this.cube(B, Mt.woodMid, 0, -990, b.top, 120, 16, 34);                       // rewind bench
      this.reels(-20, -990, b.top + 34, 5, 21);
      for (const s of [-1, 1]) this.cube(B, Mt.steel, s * 140, -960, b.top, 10, 60, 90);
      // A fluorescent tube that only half lights in the booth (and a cot someone slept on).
      this.cube(B, this.col(0x5a6a5a, 0.8), 100, -925, b.top, 30, 70, 14);
      this.boothTube = this.glowMat(0xd8ffe8, 2.4);
      this.cube(B, this.boothTube, 0, -950, 270, 80, 4, 2);
    }

    // ---------------------------------------------------------------------------------------------
    // SCREEN 2: the small house. Its screen is slashed, the back row has rotted through and a sapling
    // grows there under the hole in the roof; someone has camped on the stage.
    // ---------------------------------------------------------------------------------------------
    screenTwo() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G, S = this.data.screen2;
      const yW = 408;
      this.screen2 = { x0: S.x0, x1: S.x1, z0: 60, z1: 280, y: yW + 1.5 };
      // Black masking and a plain aluminium frame (this one was a cheap conversion of the old ballroom).
      this.cube(B, Mt.black, 0, yW + 1, 50, 640, 1, 10);
      this.cube(B, Mt.black, 0, yW + 1, 280, 640, 1, 20);
      for (const s of [-1, 1]) this.cube(B, Mt.black, s * 310, yW + 1, 50, 20, 1, 250);
      this.cube(B, Mt.steel, 0, yW + 3, 282, 620, 2, 3);
      // The slashed part hangs forward in a flap.
      const flap = new THREE.PlaneGeometry(1.4, 2.2, 4, 6), fp = flap.attributes.position;
      for (let i = 0; i < fp.count; i++) { const y = fp.getY(i); fp.setZ(i, (1.1 - y) * (1.1 - y) * 0.18); }
      flap.computeVertexNormals();
      this.put(B, flap, this.M.screenCloth, 120 * M, 190 * M, (yW + 6) * M, 0, Math.PI, 0.25);
      // Wall drapes: hung in great folds on all walls (the walls behind them are drawn plain).
      const fold = (len, h) => {
        const g = new THREE.PlaneGeometry(len, h, Math.round(len * 3), 1), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.06 + 0.07);
        g.computeVertexNormals();
        return g;
      };
      for (const s of [-1, 1]) {
        this.put(B, fold(5.4, 6.2), Mt.drape, s * 399 * M, 3.4, 700 * M, 0, -s * Math.PI / 2, 0);
        this.put(B, fold(2.4, 5.0), Mt.drape, s * 399 * M, 3.4 + 0.6, 920 * M, 0, -s * Math.PI / 2, 0);
      }
      this.put(B, fold(19, 6.4), Mt.drape, 0, 3.3, 998 * M, 0, Math.PI, 0);
      // A drape has come down in a heap.
      this.put(B, new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), Mt.drape, -380 * M, 0.85, 640 * M, 0, 0.3, 0, 0.5, 0.4, 1.6);
      // The back row: boards gone, joists showing, a young tree reaching for the hole in the roof.
      this.sapling(120, 930);
      // The camp: a mattress, sleeping bag, a stove and candles stuck in their own wax, tins, a radio.
      const cx = 210, cy = 445, z = 24, F = this.frame(cx, cy, 0.15);
      F.geo(this.slab(2.0, 0.9, 0.16, 0.08), this.col(0x8a7a6a, 0.95), 0, 0, z);
      for (let k = 0; k < 9; k++) F.box(this.col(0x6a5c50, 0.95), -36 + k * 9, 0, z + 6.4, 0.8, 35, 0.15);   // ticking stripes
      F.geo(this.slab(1.6, 0.7, 0.1, 0.25), this.col(0x2a4a6a, 0.9), -4, 2, z + 6.5);
      for (let k = 0; k < 6; k++) F.box(this.col(0x223c58, 0.9), -30 + k * 10, 2, z + 10.4, 0.8, 24, 0.3);
      F.geo(this.slab(0.5, 0.34, 0.09, 0.1), this.col(0xc8c0b0, 0.95), 31, -1, z + 6.5, 0.2);
      F.geo(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 10), this.col(0x2a4a6a, 0.9), -30, 0, z + 14, 0, 0, Math.PI / 2);
      F.box(Mt.steel, -60, 14, z, 12, 12, 6);
      F.geo(this.kit.cyl(0.1, 0.1, 0.12, 12), this.col(0x5a5a58, 0.4, 0.7), -60, 14, z + 6);
      for (let i = 0; i < 6; i++) F.geo(this.kit.cyl(0.035, 0.035, 0.11, 8), this.col(0x9a9a92, 0.35, 0.8), -50 + i * 6, -24 + (i % 2) * 6, z + (i === 2 ? 1.5 : 0), 0, i === 2 ? Math.PI / 2 : 0);
      F.box(this.col(0x3a3a3a, 0.5), 50, -16, z, 14, 6, 9);
      this.candles = [];
      for (const [lx, ly] of [[-44, -12], [44, 16], [-20, 22]]) {
        F.geo(this.kit.cyl(0.035, 0.05, 0.08, 8), this.col(0xe8dcc0, 0.6), lx, ly, z);
        const [px, py] = F.P(lx, ly);
        this.candles.push([px, py, z + 4]);
      }
      // Paperbacks and a photo pinned to the wall: they meant to stay a while.
      for (let i = 0; i < 4; i++) F.box(this.col([0x7a2a20, 0x2a4a6a, 0xa08a3a, 0x3a5a3a][i], 0.8), 30 + i * 2, 20, z + i * 1.5, 7, 10, 1.5);
      this.chair(260, 470, 24, -0.6, false);
      // An exit, and Screen 2's own little projector (a box on a shelf at the back).
      this.exit(-400 + 8, 518, 108, -Math.PI / 2);
      const pj = this.frame(0, 954, 0);
      pj.box(Mt.woodDark, 0, 0, 0, 48, 48, 96);
      pj.box(this.col(0xc8c8c0, 0.45), 0, -4, 96, 30, 26, 12);
      pj.geo(this.kit.cyl(0.05, 0.05, 0.06, 12), Mt.black, 0, -18, 102, 0, Math.PI / 2);
      this.proj2 = [0, 954 - 20, 102];
    }
    // A young tree: a crooked trunk, a few branches, leaves in clumps (and moss round its foot).
    sapling(x, y) {
      const THREE = this.THREE, r = RH.rng(31), B = this.B;
      const bark = this.col(0x4a3a2a, 0.95), leaf = this.col(0x4a6a2a, 0.8, 0, { side: THREE.DoubleSide });
      const leaf2 = this.col(0x7a8a36, 0.8, 0, { side: THREE.DoubleSide });
      // The rotten boards: a black hole with broken ends round it.
      this.put(this.G, new THREE.CircleGeometry(1.1, 18), this.M.soot, x * M, this.floorAt(x, y) * M + 0.01, y * M, -Math.PI / 2, 0, 0);
      for (let i = 0; i < 10; i++) { const a = r() * TAU; this.at(B, this.kit.box(0.08, 0.03, 0.5 + r() * 0.4), this.M.floorBoards, x + Math.cos(a) * 44, y + Math.sin(a) * 44, this.floorAt(x, y) - 2, a, (r() - 0.5) * 0.6); }
      const branch = (p, dir, len, rad, depth) => {
        const q = p.clone().addScaledVector(dir, len);
        const g = new THREE.CylinderGeometry(rad * 0.7, rad, len, 6);
        g.translate(0, len / 2, 0);
        const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), dir, new THREE.Vector3(0, 0, 1));
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        const e = new THREE.Euler().setFromQuaternion(quat);
        this.put(B, g, bark, p.x, p.y, p.z, e.x, e.y, e.z);
        if (depth >= 3 || len < 0.3) {
          for (let i = 0; i < 6; i++) { const k = 0.9 + r() * 0.8; this.put(B, this.leafClump(), i % 3 ? leaf : leaf2, q.x + (r() - 0.5) * 0.5, q.y + (r() - 0.3) * 0.4, q.z + (r() - 0.5) * 0.5, r() * 6, r() * 6, r() * 6, k, k, k); }
          return;
        }
        for (let k = 0; k < 2 + (r() < 0.4 ? 1 : 0); k++) {
          const d = dir.clone().add(new THREE.Vector3((r() - 0.5) * 1.2, 0.3 + r() * 0.3, (r() - 0.5) * 1.2)).normalize();
          branch(q, d, len * (0.6 + r() * 0.2), rad * 0.65, depth + 1);
        }
      };
      branch(new THREE.Vector3(x * M, (this.floorAt(x, y) - 10) * M, y * M), new THREE.Vector3(0.1, 1, -0.15).normalize(), 1.7, 0.08, 0);
      this.put(this.G, new THREE.CircleGeometry(1.6, 16), this.col(0x3a5a22, 1, 0, { polygonOffset: true, polygonOffsetFactor: -3 }), x * M, this.floorAt(x, y) * M + 0.012, (y - 30) * M, -Math.PI / 2, 0, 0);
    }

    // ---------------------------------------------------------------------------------------------
    // The grand lobby: concession stand, menu board, chandelier (built in dynamics), marble columns,
    // the arcade corner and the claw machine, standees, and poster cases on every wall.
    // ---------------------------------------------------------------------------------------------
    lobby() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G;
      // Back bar against the screen wall: cupboards below, steel top, the kettle and the fountain on it.
      const bb = { x0: -320, x1: 320, y0: -264, y1: -228, h: 44 };
      this.cube(B, Mt.woodDark, 0, (bb.y0 + bb.y1) / 2, 0, 640, 36, 42);
      this.cube(B, Mt.steel, 0, (bb.y0 + bb.y1) / 2 + 1, 42, 644, 38, 2);
      for (let x = -300; x < 300; x += 50) { this.cube(B, Mt.woodMid, x + 25, bb.y1 + 0.5, 4, 44, 1, 34); this.cube(B, Mt.brass, x + 40, bb.y1 + 1.2, 30, 3, 1, 2); }
      // A door hangs off one cupboard.
      this.at(B, this.kit.box(44 * M, 34 * M, 1.5 * M), Mt.woodMid, 140, bb.y1 + 14, 4 + 17, 0.9);
      // The popcorn kettle (west) and drinks fountain (east) on the back bar.
      this.popcorn = this.popcornMachine(-140, -247, 44);
      const fz = 44, fx = 140, fy = -248;
      // The soda fountain: an enamel cabinet banded in chrome, a red header that lit, five taps with black
      // levers over the drip grille, a stack of paper cups beside it.
      const FN = this.frame(fx, fy, 0);
      FN.geo(this.slab(1.4, 0.65, 1.0, 0.08), this.col(0xb8b4a8, 0.35, 0.3), 0, 0, fz);
      for (const z of [fz + 3, fz + 24, fz + 39]) FN.geo(this.slab(1.42, 0.67, 0.025, 0.085), Mt.chrome, 0, 0, z);
      FN.geo(this.slab(1.3, 0.5, 0.42, 0.06), this.col(0xa82020, 0.4), 0, -1.5, fz + 40);
      this.fountainGlow = this.glowMat(0xff6050, 1.2);
      FN.box(this.fountainGlow, 0, 8.7, fz + 44, 44, 0.6, 10);
      for (let k = -2; k <= 2; k++) {
        FN.geo(this.kit.cyl(0.018, 0.018, 0.12, 8), Mt.chrome, k * 10, 15, fz + 30, 0, Math.PI / 2);
        FN.geo(this.kit.cyl(0.014, 0.01, 0.07, 8), Mt.chrome, k * 10, 17, fz + 27.4);
        FN.geo(this.kit.cyl(0.012, 0.016, 0.1, 8), Mt.black, k * 10, 16.6, fz + 33, 0, k === 1 ? 0.9 : 0.25);
      }
      FN.box(Mt.steel, 0, 16.5, fz, 56, 7, 1.6);
      for (let k = 0; k < 9; k++) FN.box(Mt.iron, -24 + k * 6, 16.5, fz + 1.6, 0.8, 6, 0.3);
      for (let k = 0; k < 7; k++) FN.geo(this.kit.cyl(0.04, 0.03, 0.1, 10), Mt.paper, 36, 4, fz + 2.1 + k * 0.8);
      // A penny gumball machine further along: cast base, a glass globe a third full, a red cap.
      const gb = this.frame(40, -244, 0.3), gred = this.col(0xa02020, 0.4, 0.2), gr = RH.rng(61);
      gb.geo(this.lathe([[0.09, 0], [0.1, 0.02], [0.07, 0.06], [0.06, 0.16], [0.08, 0.2]], 14), gred, 0, 0, 44);
      gb.geo(new THREE.SphereGeometry(0.13, 16, 12), Mt.glass, 0, 0, 56.6, 0, 0, 0, G);
      for (let k = 0; k < 16; k++) { const a = gr() * TAU, d = gr() * 3.2; gb.geo(new THREE.SphereGeometry(0.02, 6, 5), this.col([0xb84a4a, 0xc8b050, 0x5a8ab0, 0x6aa070, 0xd8d0c0][k % 5], 0.5), Math.cos(a) * d, Math.sin(a) * d, 52.6 + gr() * 2 + (3.2 - d) * 0.2); }
      gb.geo(this.lathe([[0.07, 0], [0.08, 0.015], [0.03, 0.04], [0, 0.045]], 12), gred, 0, 0, 61.4);
      gb.box(Mt.chrome, 0, 3.4, 47, 3, 1, 3);
      // Napkin dispenser and a jar of straws.
      this.cube(B, Mt.chrome, -40, -244, 44, 8, 6, 8);
      this.cube(B, Mt.paper, -40, -240.8, 46, 6, 0.4, 3);
      this.at(G, this.kit.cyl(0.035, 0.035, 0.16, 12, 1, true), Mt.glass, -52, -246, 47.2);
      for (let k = 0; k < 7; k++) this.at(B, this.kit.cyl(0.003, 0.003, 0.2, 4), this.col(k % 2 ? 0xc84040 : 0xe8e0d0, 0.6), -52 + Math.cos(k) * 0.9, -246 + Math.sin(k) * 0.9, 48.5, k, 0.08);
      // Hot dog roller and a till with its drawer out.
      const roll = this.frame(-250, -247, 0);
      roll.box(Mt.chrome, 0, 0, 44, 50, 26, 10);
      for (let k = 0; k < 7; k++) roll.geo(this.kit.cyl(0.03, 0.03, 1.1, 8), this.col(0x6a3a2a, 0.7), 0, -10 + k * 3.4, 56, 0, 0, Math.PI / 2);
      const till = this.frame(250, -244, Math.PI);
      // A brass cash register: a bank of keys on the slope, the flags up in the window, a crank at the
      // side, and the drawer sprung open and empty.
      const brassD = this.col(0x8a6a30, 0.4, 0.6);
      till.geo(this.slab(0.56, 0.52, 0.12, 0.03), Mt.woodDark, 0, 0, 44);
      till.geo(this.slab(0.5, 0.44, 0.2, 0.05), brassD, 0, 1, 48.8);
      till.geo(this.slab(0.46, 0.2, 0.2, 0.05), brassD, 0, 5.5, 56.8);
      till.geo(this.kit.box(0.44, 0.02, 0.26), brassD, 0, -3.5, 58.5, 0, -0.6);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) {
        const t = (j - 1.5) * 2.4;
        till.geo(this.kit.cyl(0.011, 0.011, 0.014, 8), (i + j) % 3 ? Mt.porcelain : Mt.black, -9 + i * 3, -3.5 + t * 0.825, 59.5 + t * 0.565, 0, -0.6);
      }
      till.geo(this.slab(0.36, 0.1, 0.12, 0.02), brassD, 0, 6, 64.8);
      till.box(Mt.paper, -3, 6, 69.6, 5, 0.4, 3);
      till.box(Mt.paper, 3.5, 6, 69.6, 5, 0.4, 3.6);
      till.geo(this.kit.cyl(0.008, 0.008, 0.1, 6), brassD, 11.5, 2, 54, 0, 0, Math.PI / 2);
      till.geo(new THREE.SphereGeometry(0.018, 8, 6), Mt.woodDark, 13.6, 2, 54);
      till.box(Mt.woodDark, 0, -16, 44.6, 20, 16, 3.4);
      till.box(brassD, 0, -24.3, 45, 20, 0.6, 3.6);
      for (const e of [-5, 0, 5]) till.box(Mt.woodMid, e, -16, 48, 0.5, 15, 0.4);
      // The menu board over the back bar (four lightboxes; one has died), a neon script over it.
      const menu = menuCanvas();
      const mg = menu.getContext('2d');
      mg.fillStyle = 'rgba(0,0,0,.82)'; mg.fillRect(16 + 252 * 2, 16, 236, 224);
      this.menuMat = this.canvasMat(menu, { rough: 0.5, emissive: true });
      this.toggles.push({ mat: this.menuMat, k: 0.3, color: 0xfff0d8, flick: 0.15 });
      this.cube(B, Mt.black, 0, -263, 150, 520, 6, 120);
      this.picture(B, this.menuMat, 0, -259.8, 158, 262, 500, 0);
      const neonC = neonCanvas('Refreshments', { size: 120, color: '#ffe0b0', glow: '#ff7a20' });
      this.neon1 = this.neonSign(neonC, 0, -258, 270, 312, 0, 0xff8a3a);
      // The front counter: streamline Moderne, rounded ends, mahogany with three chrome speed lines, a black
      // marble kick and top, and a glass sweets case on it, half the glass gone, the boxes faded inside.
      const fc = { y: -133, h: 40 };
      this.at(B, this.slab(4.6, 0.86, 0.1, 0.43), Mt.marbleDark, 0, fc.y, 0);
      this.at(B, this.slab(4.54, 0.8, 0.46, 0.4), Mt.panelMahog, 0, fc.y, 4);
      for (const z of [8, 11, 14]) this.at(B, this.slab(4.56, 0.82, 0.012, 0.41), Mt.chrome, 0, fc.y, z);
      this.at(B, this.slab(4.64, 0.9, 0.05, 0.45), Mt.marbleDark, 0, fc.y, 22);
      this.at(B, this.slab(4.56, 0.76, 0.02, 0.38), Mt.steel, 0, fc.y, 24);
      // Inside the case: a stepped shelf and rows of boxes, sun-faded.
      this.cube(B, Mt.woodMid, 0, fc.y - 6, 24.5, 440, 14, 5);
      for (let k = 0; k < 40; k++) {
        const r = RH.rng(k + 300), x = -220 + k * 11 + r() * 3, back = k % 2;
        // Sun-bleached: the reds gone pink, the blues grey.
        const c0 = [0xa86a62, 0x6a7a8e, 0xb8a46a, 0x6a8a72, 0xa87a92, 0xc8bca0][k % 6];
        this.cube(B, this.col(c0, 0.8), x, fc.y + (back ? -6 : 6) + (r() - 0.5) * 3, back ? 29.5 : 24.5, 6, 2.6, 6 + r() * 3, (r() - 0.5) * 0.3);
        if (r() < 0.15) this.cube(B, this.col(c0, 0.8), x + 4, fc.y + 9, 25, 7, 3, 2.4, 1.2 + r());
      }
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) this.cube(B, Mt.brass, s * (230 - k * 115), fc.y + 17, 24, 2, 2, 16);
      // Stools on the customer side, one knocked over.
      for (const [x, fallen] of [[-170, false], [-60, true], [90, false], [190, false]]) {
        if (fallen) { this.at(B, this.kit.cyl(0.19, 0.19, 0.05, 14), Mt.velvet, x, -92, 9, 0, Math.PI / 2 - 0.2); this.at(B, this.kit.cyl(0.02, 0.02, 0.7, 6), Mt.chrome, x + 14, -90, 4, 1.3, Math.PI / 2); continue; }
        // A soda-fountain stool: flared chrome pedestal, a foot ring on three spokes, a buttoned pad.
        this.at(B, this.lathe([[0.19, 0], [0.19, 0.012], [0.05, 0.035], [0.028, 0.08], [0.028, 0.6], [0.05, 0.66], [0.09, 0.69]], 16), Mt.chrome, x, -98, 0);
        this.at(B, new THREE.TorusGeometry(0.14, 0.01, 6, 20), Mt.chrome, x, -98, 9, 0, Math.PI / 2);
        for (let k = 0; k < 3; k++) { const a = k * 2.094; this.at(B, this.kit.cyl(0.006, 0.006, 0.14, 5), Mt.chrome, x + Math.cos(a) * 2.8, -98 + Math.sin(a) * 2.8, 9, a, 0, Math.PI / 2); }
        this.at(B, this.lathe([[0.17, 0], [0.2, 0.02], [0.2, 0.07], [0.17, 0.1], [0, 0.11]], 18), Mt.velvet, x, -98, 27.5);
        this.at(B, this.kit.cyl(0.205, 0.205, 0.02, 18), Mt.chrome, x, -98, 28.7);
        this.at(B, new THREE.SphereGeometry(0.015, 6, 5), Mt.brass, x, -98, 31.8);
      }
      // Columns: fluted marble shafts on moulded gilt bases, stepped deco capitals; chipped (one has lost a
      // chunk and shows its brick core).
      for (const o of this.arena.statics) {
        if (o.kind !== 'column') continue;
        const R = o.r * M, top = this.ceilingAt(o.x, o.y), sh = (top - 52) * M;
        const key = 'col' + o.r + ':' + top;
        let shaft = this.texCache.get(key);
        if (!shaft) {
          shaft = new THREE.CylinderGeometry(R, R * 1.04, sh, 64, 12, true);
          const P = shaft.attributes.position;
          for (let i = 0; i < P.count; i++) {
            const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), rr = Math.hypot(x, z);
            const fl = Math.pow(Math.max(0, Math.cos(a * 16)), 0.6) * 0.06;
            P.setX(i, x / rr * rr * (1 - fl)); P.setZ(i, z / rr * rr * (1 - fl));
          }
          shaft.computeVertexNormals();
          this.texCache.set(key, shaft);
        }
        this.at(B, shaft, Mt.marbleWhite, o.x, o.y, 22 + (top - 52) / 2);
        // Base: square plinth, two tori and a scotia.
        this.at(B, this.slab(R * 3, R * 3, 8 * M, 0.02), Mt.marbleDark, o.x, o.y, 0);
        this.at(B, new THREE.TorusGeometry(R * 1.18, R * 0.16, 8, 32), Mt.gilt, o.x, o.y, 11, 0, Math.PI / 2);
        this.at(B, this.kit.cyl(R * 1.08, R * 1.2, 6 * M, 32), Mt.gilt, o.x, o.y, 14);
        this.at(B, new THREE.TorusGeometry(R * 1.06, R * 0.1, 8, 32), Mt.gilt, o.x, o.y, 19.5, 0, Math.PI / 2);
        // Capital: necking ring, a flared bell, stepped slabs, then the abacus under the ceiling.
        const cz = top - 30;
        this.at(B, new THREE.TorusGeometry(R * 1.02, R * 0.08, 6, 32), Mt.gilt, o.x, o.y, cz - 1, 0, Math.PI / 2);
        this.at(B, this.kit.cyl(R * 1.35, R * 1.02, 12 * M, 32), Mt.gilt, o.x, o.y, cz + 6);
        this.at(B, this.slab(R * 2.9, R * 2.9, 4 * M, 0.03), Mt.gilt, o.x, o.y, cz + 12);
        this.at(B, this.slab(R * 3.3, R * 3.3, 5 * M, 0.02), Mt.plasterCream, o.x, o.y, cz + 16);
        this.at(B, this.slab(R * 3.6, R * 3.6, 9 * M, 0.02), Mt.plasterCream, o.x, o.y, cz + 21);
        if (Math.abs(o.x) === 640 && o.y === 0) {
          const s = o.x < 0 ? 1 : -1;
          this.at(B, this.kit.box(0.22, 0.46, 0.05), Mt.brickGrey, o.x + 20.5 * s, o.y + 6, 80, Math.PI / 2 + 0.2);
          for (let k = 0; k < 6; k++) this.at(B, new THREE.DodecahedronGeometry(0.03 + k * 0.006), Mt.marbleWhite, o.x + s * (26 + k * 4), o.y + 4 + k * 3, 1, k, k * 0.5);
        }
      }
      // The arcade corner: cabinets with their screens (drawn in dynamics), the claw machine full of bears.
      this.arcades = [];
      for (const o of this.arena.statics) {
        if (o.label === 'arcade') this.arcades.push(this.arcade(o));
        if (o.label === 'claw') this.clawMachine(o);
      }
      // The lobby sofa (curved, velvet, split) and the round ottoman.
      for (const o of this.arena.statics) {
        if (o.label === 'sofa' && this.roomAt(o.x, o.y) === 'lobby') {
          const F = this.frame(o.x, o.y, o.a);
          // A long velvet banquette: rolled arms, a buttoned back, three seat cushions (one split to the
          // foam), on short turned feet.
          F.geo(this.slab(3.25, 0.95, 0.24, 0.1), Mt.velvet, 0, 0, 6);
          for (let k = -1; k <= 1; k++) F.geo(this.slab(1.04, 0.72, 0.14, 0.09), Mt.velvet, k * 42, -4, 15);
          F.geo(this.slab(3.25, 0.26, 0.62, 0.1), Mt.velvet, 0, 14, 15);
          for (const e of [-1, 1]) F.geo(this.kit.cyl(0.13, 0.13, 0.95, 14), Mt.velvet, e * 63, 0, 27, 0, Math.PI / 2);
          for (let k = -5; k <= 5; k++) for (const z of [25, 33]) F.geo(new THREE.SphereGeometry(0.016, 6, 5), Mt.brass, k * 11 + (z > 30 ? 5.5 : 0), 8.6, z);
          for (const ex of [-1, 1]) for (const ey of [-1, 1]) F.geo(this.kit.cyl(0.035, 0.022, 0.15, 8), Mt.woodDark, ex * 58, ey * 14, 3);
          F.box(Mt.foam, -42, -5, 20.3, 22, 15, 0.7);
        }
        if (o.label === 'ottoman') {
          // A round borne settee: a buttoned seat about a waisted centre drum, a gilt urn on top.
          const R = o.r * M;
          this.at(B, this.lathe([[R * 0.92, 0], [R * 0.95, 0.06], [R, 0.12], [R, 0.34], [R * 0.96, 0.41], [R * 0.8, 0.44], [0.3, 0.44]], 28), Mt.velvet, o.x, o.y, 0);
          this.at(B, this.lathe([[0.3, 0.44], [0.27, 0.6], [0.22, 0.95], [0.26, 1.0], [0.1, 1.04]], 20), Mt.velvet, o.x, o.y, 0);
          this.at(B, this.lathe([[0.06, 0], [0.1, 0.03], [0.04, 0.07], [0.11, 0.16], [0.13, 0.24], [0.08, 0.3], [0.1, 0.34], [0, 0.36]], 14), Mt.gilt, o.x, o.y, 41);
          for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; this.at(B, new THREE.SphereGeometry(0.018, 6, 5), Mt.brass, o.x + Math.cos(a) * (o.r - 0.2), o.y + Math.sin(a) * (o.r - 0.2), 7 + (k % 2) * 4); }
        }
        if (o.label === 'cart' && this.roomAt(o.x, o.y) === 'lobby') {
          // The old popcorn cart: a cherry-red cabinet on two big spoked wheels, a glass case with brass
          // corner posts and a kettle inside, a scalloped striped canopy; two panes smashed, the push bar bent.
          const F = this.frame(o.x, o.y, o.a);
          const red = this.col(0x8a1c1e, 0.45), cream = this.col(0xe0d4b8, 0.7);
          F.geo(this.slab(1.4, 0.86, 0.72, 0.06), red, 0, 0, 10);
          F.geo(this.slab(1.46, 0.92, 0.03, 0.07), Mt.brass, 0, 0, 38);
          F.geo(this.slab(1.42, 0.88, 0.02, 0.065), Mt.brass, 0, 0, 12);
          F.box(cream, 0, -21.6, 18, 40, 0.6, 14);
          // Wheels: rim, hub, eight spokes.
          for (const e of [-1, 1]) {
            F.geo(new THREE.TorusGeometry(0.3, 0.02, 6, 24), red, e * 31, 0, 12, Math.PI / 2, 0, 0);
            F.geo(this.kit.cyl(0.04, 0.04, 0.06, 10), Mt.brass, e * 31, 0, 12, 0, 0, Math.PI / 2);
            for (let k = 0; k < 8; k++) F.geo(this.kit.cyl(0.006, 0.006, 0.58, 4), red, e * 31, 0, 12, 0, k * Math.PI / 8, 0);
          }
          F.geo(this.kit.cyl(0.02, 0.02, 0.36, 6), Mt.iron, 0, -12, 4);
          // The glass case.
          for (const ex of [-1, 1]) for (const ey of [-1, 1]) F.geo(this.kit.cyl(0.015, 0.015, 1.0, 8), Mt.brass, ex * 26, ey * 15, 59.5);
          for (const [lx, ly, w, a] of [[0, 15.5, 52, 0], [-26.5, 0, 30, Math.PI / 2]]) F.geo(new THREE.PlaneGeometry(w * M, 38 * M), Mt.glass, lx, ly, 60, a, 0, 0, this.G);
          F.box(Mt.steel, 0, 0, 40, 52, 30, 1);
          F.geo(this.kit.cyl(0.11, 0.09, 0.14, 14), Mt.chrome, 4, 2, 66);
          F.geo(this.kit.cyl(0.005, 0.005, 0.3, 4), Mt.chrome, 4, 2, 76);
          F.box(this.col(0xd8c890, 0.95), -10, 4, 41, 24, 20, 3);
          // Canopy: four striped slopes meeting at a finial, scalloped valance.
          const canopy = new THREE.ConeGeometry(0.98, 0.32, 4, 1, true, Math.PI / 4);
          canopy.scale(1, 1, 0.66);
          F.geo(canopy, this.col(0xa82422, 0.75, 0, { side: THREE.DoubleSide }), 0, 0, 86);
          for (let k = 0; k < 10; k++) {
            const t = (k + 0.5) / 10, x = -27 + t * 54;
            for (const e of [-1, 1]) F.geo(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 10, 1, false, 0, Math.PI), k % 2 ? cream : this.col(0xa82422, 0.75), x, e * 17.6, 79.5, e > 0 ? 0 : Math.PI, Math.PI / 2, 0);
          }
          F.geo(new THREE.SphereGeometry(0.035, 10, 8), Mt.brass, 0, 0, 93);
          F.geo(this.kit.cyl(0.012, 0.012, 0.8, 6), Mt.chrome, 36, 0, 40, 0, 0.25, 0);
          for (let k = 0; k < 8; k++) F.geo(new THREE.OctahedronGeometry(0.012 + (k % 3) * 0.01), Mt.glass, -26 - k * 4, -8 + k * 3, 0.6, k);
        }
      }
      // Posters along the lobby's south wall (lightbox cases) and either side of the screen doors.
      let f = 0;
      for (const x of [-930, -700, -260, -120]) this.poster(x, 392, 90, Math.PI, f++, 400 + f, true);
      for (const x of [-860, -540]) this.poster(x, -264, 90, 0, f++, 400 + f, true);
      // Signs over the doors to the houses.
      const s1 = this.canvasMat(signCanvas('SCREEN 1', '#1a0c08', '#e8c070', { w: 384, h: 96, border: '#a07a3a', font: "700 54px Georgia, serif" }), { emissive: true });
      this.toggles.push({ mat: s1, k: 0.7, color: 0xffe0b0 });
      this.picture(B, s1, -698, -263, 112, 132, 80, 0);
      const s2 = this.canvasMat(signCanvas('SCREEN 2', '#1a0c08', '#e8c070', { w: 384, h: 96, border: '#a07a3a', font: "700 54px Georgia, serif" }), { emissive: true });
      this.toggles.push({ mat: s2, k: 0.7, color: 0xffe0b0 });
      this.picture(B, s2, -482, 391, 112, 132, 80, Math.PI);
      // The great neon over the lobby: the house name in script, one letter dead.
      const big = neonCanvas('Majestic', { size: 150, color: '#ffd0f0', glow: '#ff2a8a' });
      this.neon2 = this.neonSign(big, 0, 391, 250, 300, Math.PI, 0xff3a9a);
      // On the walls: cast-iron radiators and fire extinguishers by the screen wall, the house clock
      // (stopped), a coin telephone with its receiver hanging.
      for (const s of [-1, 1]) { this.radiator(s * 415, -264, 0, 14); this.extinguisher(s * 472, -264, 0); }
      this.extinguisher(-600, 392, Math.PI);
      this.wallClock(330, 392, 205, Math.PI);
      this.payphone(612, 392, Math.PI);
      // Dead potted palms, bins, a stack of chairs from the café, a shopping trolley left behind.
    }
    neonSign(c, x, y, z0, z1, a, color) {
      const THREE = this.THREE, h = (z1 - z0), w = h * c.width / c.height;
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const tube = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: 0x2a2224, fog: true });
      const glow = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(color), opacity: 0 });
      const g = new THREE.PlaneGeometry(w * M, h * M);
      const F = this.frame(x, y, a);
      F.geo(g, tube, 0, 1, (z0 + z1) / 2 - h / 2 + h / 2, 0, 0, 0, this.G);
      const m = new THREE.Mesh(g, glow);
      const [px, py] = F.P(0, 1.5);
      m.position.set(px * M, (z0 + z1) / 2 * M, py * M);
      m.rotation.y = -(a || 0);
      m.renderOrder = 2;
      this.scene.add(m);
      // The backing rails and transformer box.
      F.box(this.M.iron, 0, 0.3, z0 + h * 0.2, w * 0.9, 1, 1.5);
      F.box(this.M.iron, 0, 0.3, z0 + h * 0.8, w * 0.9, 1, 1.5);
      return { glow, color: new THREE.Color(color) };
    }
    popcornMachine(x, y, z) {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G, F = this.frame(x, y, 0);
      const red = this.col(0xa82020, 0.45);
      F.geo(this.slab(1.42, 0.72, 0.4, 0.05), red, 0, 0, z);
      F.geo(this.slab(1.46, 0.76, 0.25, 0.07), red, 0, 0, z + 66);
      F.geo(this.slab(1.48, 0.78, 0.025, 0.075), Mt.brass, 0, 0, z + 15.6);
      F.geo(this.slab(1.48, 0.78, 0.025, 0.075), Mt.brass, 0, 0, z + 65.4);
      F.geo(new THREE.PlaneGeometry(1.2, 0.2), this.canvasMat(signCanvas('POPCORN', '#a82020', '#f0d890', { w: 384, h: 64, font: "800 46px Georgia, serif" })), 0, 15.4, z + 71);
      for (const ex of [-1, 1]) for (const ey of [-1, 1]) F.box(Mt.chrome, ex * 27, ey * 13, z + 16, 2, 2, 50);
      // Glass box; inside, stale popcorn and the kettle hanging from the roof.
      for (const [lx, ly, w, a] of [[0, 14, 54, 0], [0, -14, 54, 0], [27, 0, 26, Math.PI / 2], [-27, 0, 26, Math.PI / 2]])
        F.geo(new THREE.PlaneGeometry(w * M, 50 * M), Mt.glass, lx, ly, z + 41, a, 0, 0, G);
      F.box(this.col(0xe8d890, 0.95), 0, 0, z + 16, 52, 24, 8);
      const kettle = new THREE.Group();
      const pot = new THREE.Mesh(this.lathe([[0, -0.11], [0.13, -0.11], [0.17, -0.06], [0.18, 0.08], [0.19, 0.11], [0.17, 0.115], [0, 0.12]], 16), Mt.chrome);
      pot.castShadow = true;
      kettle.add(pot);
      const arm = new THREE.Mesh(this.kit.box(0.02, 0.3, 0.02), Mt.chrome);
      arm.position.y = 0.25; kettle.add(arm);
      kettle.position.set(x * M, (z + 50) * M, y * M);
      this.scene.add(kettle);
      const lamp = this.glowMat(0xffd080, 1.6);
      F.box(lamp, 0, 0, z + 65, 40, 4, 1);
      return kettle;
    }
    arcade(o) {
      const THREE = this.THREE, Mt = this.M, F = this.frame(o.x, o.y, o.a);
      const r = RH.rng(Math.round(o.x)), kind = Math.abs(Math.round(o.x / 52)) % 3, hue = [0x2a2a7a, 0x7a1a1a, 0x1a5a2a][kind];
      const body = this.col(hue, 0.55), dark = this.col(0x141416, 0.6), trim = this.col([0xe0c020, 0xe8e0d0, 0xe07a20][kind], 0.4);
      // The upright's silhouette: side panels cut to a profile (kick, control shelf, raked screen, the
      // marquee jutting over it), and between them the coin door, the deck and the bezel.
      if (!this.arcadeSide) {
        const sh = new THREE.Shape([[-16, 0], [-16, 60], [-21, 64], [-21, 69], [-11, 74], [-2.5, 110], [-15, 112], [-15, 123], [8, 126], [16, 118], [16, 0]].map(([a2, b2]) => new THREE.Vector2(a2 * M, b2 * M)));
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
        g.translate(0, 0, -0.0225); g.rotateY(-Math.PI / 2);
        this.arcadeSide = g;
      }
      for (const e of [-1, 1]) {
        F.geo(this.arcadeSide, body, e * 21, 0, 0);
        for (const z of [30, 35]) F.box(trim, e * 22.3, 0, z, 0.3, 30, 2.4);
      }
      F.box(dark, 0, 15, 0, 41, 1.5, 117);
      F.box(body, 0, -14.5, 5, 41, 1.5, 55);
      F.box(dark, 0, -14, 0, 41, 3, 5);
      F.box(Mt.steel, 0, -15.5, 20, 16, 0.8, 24);
      for (const e of [-1, 1]) F.box(trim, e * 3.5, -16, 34, 3, 0.5, 4.5);
      F.box(Mt.black, 0, -16, 24, 10, 0.5, 5);
      F.box(dark, 0, -15.5, 60, 41, 11, 9);
      F.geo(this.kit.box(1.02, 0.94, 0.02), dark, 0, -5.3, 92, 0, 0.232);
      F.box(dark, 0, -8.5, 111, 41, 13, 12);
      F.box(dark, 0, 6, 100, 41, 18, 22);
      // The deck: a ball-top stick, four buttons, the two start buttons.
      F.geo(this.kit.cyl(0.006, 0.006, 0.08, 6), Mt.chrome, -10, -16, 70.6);
      F.geo(new THREE.SphereGeometry(0.02, 10, 8), this.col(0xc82020, 0.35), -10, -16, 72.6);
      F.geo(this.kit.cyl(0.03, 0.03, 0.006, 12), Mt.black, -10, -16, 69.1);
      for (let k = 0; k < 4; k++) F.geo(this.kit.cyl(0.015, 0.015, 0.014, 10), this.col([0xe02020, 0xe0c020, 0x2060e0, 0x20c040][k], 0.4), 1 + (k % 2) * 5 + (k > 1 ? 2 : 0), -17.5 + (k > 1 ? 4 : 0), 69.2);
      for (const e of [13, 16.5]) F.geo(this.kit.cyl(0.009, 0.009, 0.01, 8), Mt.porcelain, e, -12.5, 69.2);
      // Marquee and screen (the screen's picture is a canvas drawn in sync).
      const c = canvas(128, 96);
      const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x101010 });
      mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.map.magFilter = THREE.NearestFilter;
      const [px, py] = F.P(0, -5);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.66), mat);
      scr.position.set(px * M, 98 * M, py * M);
      scr.rotation.set(0, -(o.a + Math.PI), 0);
      scr.rotateX(-0.25);
      this.scene.add(scr);
      const mq = this.glowMat(0xffe0a0, 0.9);
      F.box(mq, 0, -15.3, 113.5, 39, 0.8, 8);
      return { c, g: c.getContext('2d'), mat, seed: r() * 100, kind: Math.abs(Math.round(o.x / 52)) % 3 };
    }
    clawMachine(o) {
      // A crane game: faded cherry enamel with chrome bands, a sloped control deck (stick, button, coin door),
      // glass on four sides, a heap of plush bears gone grey with dust, the claw hanging open.
      const THREE = this.THREE, Mt = this.M, F = this.frame(o.x, o.y, o.a), G = this.G;
      const enamel = this.col(0x7a2632, 0.45), trim = Mt.chrome;
      F.geo(this.slab(1.4, 1.4, 0.95, 0.08), enamel, 0, 0, 0);
      for (const z of [6, 36]) F.geo(this.slab(1.42, 1.42, 0.03, 0.085), trim, 0, 0, z);
      F.geo(this.slab(1.44, 1.44, 0.04, 0.09), trim, 0, 0, 38);
      F.geo(this.slab(1.4, 1.4, 0.36, 0.08), enamel, 0, 0, 118);
      F.geo(this.slab(1.44, 1.44, 0.03, 0.09), trim, 0, 0, 117);
      for (const ex of [-1, 1]) for (const ey of [-1, 1]) F.geo(this.kit.cyl(0.03, 0.03, 2, 8), trim, ex * 26, ey * 26, 79);
      for (const [lx, ly, a] of [[0, 27.5, 0], [0, -27.5, 0], [27.5, 0, Math.PI / 2], [-27.5, 0, Math.PI / 2]])
        F.geo(new THREE.PlaneGeometry(52 * M, 78 * M), Mt.glass, lx, ly, 79, a, 0, 0, G);
      // Control deck on the front (-y): sloped panel, stick and button, a coin door below.
      F.geo(this.kit.box(1.3, 0.04, 0.34), this.col(0x1c1a1a, 0.5), 0, -31, 36, 0, -0.5);
      F.geo(this.kit.cyl(0.008, 0.008, 0.12, 6), trim, -10, -33, 40, 0, -0.5);
      F.geo(new THREE.SphereGeometry(0.03, 10, 8), this.col(0xb83020, 0.4), -10, -35, 42.5);
      F.geo(this.kit.cyl(0.04, 0.04, 0.03, 12), this.col(0xc8a020, 0.4), 10, -33, 39.5, 0, -0.5);
      F.box(trim, 0, -28.4, 12, 18, 1, 16);
      F.box(this.col(0x1c1a1a, 0.6), 0, -28.9, 18, 6, 0.6, 3);
      // Plush bears: body, head, two ears each, colours bleached.
      const r = RH.rng(5);
      for (let i = 0; i < 20; i++) {
        const lx = (r() - 0.5) * 42, ly = (r() - 0.5) * 42, z = 42 + (i % 3) * 5 + r() * 2, tilt = (r() - 0.5) * 1.4;
        const c = [0x9a7a5e, 0x8a9aa6, 0xb08a96, 0xa8a080, 0x8a9e86, 0x7a6a62][i % 6];
        const m = this.col(c, 1);
        F.geo(new THREE.SphereGeometry(0.1, 10, 8), m, lx, ly, z, r() * 6, tilt, 0);
        const hx = lx + Math.sin(tilt) * 4, hz = z + 7;
        F.geo(new THREE.SphereGeometry(0.07, 10, 8), m, hx, ly, hz);
        for (const e of [-1, 1]) F.geo(new THREE.SphereGeometry(0.028, 6, 5), m, hx + e * 2.4, ly, hz + 2.4);
        F.geo(new THREE.SphereGeometry(0.03, 6, 5), this.col(0xd8ccb8, 1), hx, ly - 2.4, hz - 0.6);
      }
      // Gantry and the claw, hanging open on its cable.
      F.box(trim, 0, 0, 114, 50, 2, 2); F.box(trim, 0, 6, 112, 3, 3, 3);
      F.geo(this.kit.cyl(0.003, 0.003, 0.25, 4), Mt.black, 0, 6, 106);
      F.geo(this.kit.cyl(0.03, 0.02, 0.05, 8), trim, 0, 6, 100);
      for (let k = 0; k < 3; k++) F.geo(this.kit.box(0.01, 0.12, 0.01), trim, Math.cos(k * 2.1) * 3, 6 + Math.sin(k * 2.1) * 3, 95, 0, Math.cos(k * 2.1) * 0.5, Math.sin(k * 2.1) * 0.5);
      // Marquee light across the top front, a dull rose when there is power.
      this.clawLight = this.glowMat(0xd86a8a, 0.7);
      F.box(this.clawLight, 0, -28.5, 124, 48, 0.5, 8);
    }

    // ---------------------------------------------------------------------------------------------
    // The foyer: box office, the boarded entrance with daylight round the boards, the coat check.
    // ---------------------------------------------------------------------------------------------
    foyer() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G;
      for (const o of this.arena.statics) {
        if (o.label === 'boxoffice') this.boxOffice(o);
        if (o.label === 'coatcheck') {
          const F = this.frame(o.x, o.y, 0), s = o.x < 0 ? 1 : -1;
          F.box(Mt.panelMahog, 0, 0, 0, 60, 114, 42);
          F.box(Mt.marbleDark, 0, 0, 42, 64, 118, 2);
          F.geo(this.kit.cyl(0.02, 0.02, 2.6, 6), Mt.brass, -s * 18, 0, 80, 0, Math.PI / 2);
          for (let k = 0; k < 9; k++) F.geo(this.kit.box(0.4, 0.02, 0.01), Mt.steel, -s * 18, -48 + k * 12, 76, Math.PI / 2, 0, 0.2);
          // Two coats nobody came back for.
          for (const [ly, c, len] of [[-20, 0x3a3028, 0.95], [24, 0x6a2a20, 0.8], [36, 0x4a4a3a, 0.6]]) {
            const cm = this.col(c, 0.95), z0 = 76 - len * 40;
            F.geo(this.slab(0.15, 0.4, len, 0.07), cm, -s * 18, ly, z0);
            F.geo(this.kit.cyl(0.075, 0.075, 0.46, 10), cm, -s * 18, ly, 75, 0, Math.PI / 2);
            for (const e of [-1, 1]) F.geo(this.slab(0.1, 0.1, len * 0.7, 0.045), cm, -s * 18, ly + e * 9.5, 76 - len * 28);
            F.geo(new THREE.TorusGeometry(0.03, 0.004, 4, 10, Math.PI), Mt.steel, -s * 18, ly, 78, Math.PI / 2);
          }
          // Brass number tags left on their hooks, and the bell on the counter.
          for (let k = 0; k < 6; k++) F.geo(this.kit.cyl(0.02, 0.02, 0.004, 10), Mt.brass, -s * 27, -40 + k * 9, 60, Math.PI / 2, Math.PI / 2);
          F.geo(new THREE.SphereGeometry(0.05, 12, 6, 0, TAU, 0, Math.PI / 2), Mt.brass, s * 14, -36, 44);
          F.geo(this.kit.cyl(0.006, 0.006, 0.03, 5), Mt.brass, s * 14, -36, 46.4);
          F.geo(new THREE.PlaneGeometry(0.4, 0.15), this.canvasMat(signCanvas('CLOAKS', '#e8dcc0', '#3a1a10', { w: 256, h: 96 })), s * 30.5, 0, 52, -s * Math.PI / 2);
        }
        if (o.label === 'photobooth') {
          const F = this.frame(o.x, o.y, o.x < 0 ? -Math.PI / 2 : Math.PI / 2);
          F.box(this.col(0x2a3a6a, 0.5), 0, 0, 0, 68, 54, 130);
          F.box(Mt.chrome, 0, 27.3, 90, 60, 1, 30);
          // Chrome corners and kick rail, a ribbed roof with a rounded sign box, bulbs along it, coin slots and a mirror.
          for (const e of [-1, 1]) for (const f of [-1, 1]) F.geo(this.kit.cyl(0.03, 0.03, 130 * M, 10), Mt.chrome, e * 34, f * 27, 65);
          for (const z of [3, 127]) { F.box(Mt.chrome, 0, 27.2, z - 2, 66, 0.8, 4); for (const e of [-1, 1]) F.box(Mt.chrome, e * 34.2, 0, z - 2, 0.8, 52, 4); }
          F.box(this.col(0xd8c89a, 0.6), 0, 20, 130, 58, 12, 9); F.box(Mt.chrome, 0, 20, 138.6, 60, 14, 1.2);
          for (let k = 0; k < 9; k++) F.geo(new THREE.SphereGeometry(0.028, 10, 8), this.col(k % 3 ? 0xe8dcc0 : 0x5a5248, 0.3), -26 + k * 6.5, 26.6, 134.5);
          for (const e of [-1, 1]) for (const z of [32, 82]) { F.box(this.col(0x1c2850, 0.55), e * 34.3, 0, z - 17, 0.6, 42, 38); }
          F.box(this.col(0xaab4b8, 0.12, 0.6), 29, 27.9, 86, 8, 0.3, 14); F.geo(this.kit.cyl(0.022, 0.022, 0.02, 14), this.col(0xb02020, 0.4), 29, 28.1, 64, 0, Math.PI / 2);
          // Curtain doorway on the open side, half torn off its rail.
          const cur = new THREE.PlaneGeometry(26 * M, 100 * M, 26, 1), cp = cur.attributes.position;
          for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 44) * 0.022);
          cur.computeVertexNormals();
          F.geo(cur, this.col(0xa02028, 0.95, 0, { side: THREE.DoubleSide }), -14, 28.6, 60);
          F.geo(this.kit.cyl(0.01, 0.01, 0.62, 6), Mt.chrome, 0, 28.6, 111, 0, 0, Math.PI / 2);
          F.box(Mt.chrome, 29, 27.6, 56, 6, 0.6, 22);
          F.box(Mt.black, 29, 28, 70, 3, 0.4, 1);
          F.box(Mt.soot, 14, 27.4, 10, 28, 0.5, 100);
          F.geo(new THREE.PlaneGeometry(0.5, 0.2), this.canvasMat(signCanvas('PHOTOS  4 FOR 1.00', '#f0d040', '#1a1a3a', { w: 512, h: 96, size: 44 })), 0, 27.9, 112);
          // A strip of four photos stuck in the slot (faces long faded to white).
          F.geo(new THREE.PlaneGeometry(0.1, 0.36), this.col(0xe8e4d8, 0.6), 30, 27.9, 70);
        }
        if (o.label === 'bench') {
          const F = this.frame(o.x, o.y, 0);
          // A slatted hall bench on cast-iron ends: five slats to the seat, three to the back.
          const bs = o.x < 0 ? -1 : 1;
          for (let k = 0; k < 5; k++) F.box(Mt.woodMid, -10 + k * 5, 0, 16.5 - (k === 0 || k === 4 ? 0.6 : 0), 4, 110, 1.6);
          for (let k = 0; k < 3; k++) F.box(Mt.woodMid, bs * (12.6 + k * 0.9), 0, 21 + k * 6, 1.6, 110, 4.6);
          for (const e of [-1, 1]) {
            F.box(Mt.iron, 0, e * 46, 0, 26, 3, 2.4);
            for (const q of [-9, 9]) F.box(Mt.iron, q, e * 46, 0, 3, 3, 15.4);
            F.box(Mt.iron, 0, e * 46, 13.4, 24, 3, 2);
            F.box(Mt.iron, bs * 13, e * 46, 14, 2.4, 3, 26);
            F.geo(new THREE.TorusGeometry(0.1, 0.014, 6, 14, Math.PI), Mt.iron, -bs * 2, e * 46, 17, Math.PI / 2);
          }
        }
        if (o.label === 'sofa' && this.roomAt(o.x, o.y) === 'office') {
          const F = this.frame(o.x, o.y, 0), s = o.x < 0 ? -1 : 1;
          F.box(this.col(0x5a4030, 0.7), 0, 0, 0, 40, 110, 16);
          F.box(this.col(0x5a4030, 0.7), s * 16, 0, 16, 8, 110, 16);
          for (const e of [-1, 1]) F.box(this.col(0x5a4030, 0.7), 0, e * 51, 16, 40, 8, 8);
          F.box(this.col(0x3a2a20, 0.8), 0, -20, 16, 30, 50, 4); // a blanket
        }
      }
      // The entrance: the outer wall (x = ±1600) has three pairs of glass doors, boarded, the light of the
      // street knifing in between the boards.
      for (const s of [-1, 1]) {
        const x = s * 1599;
        for (const y of [-120, 60, 240]) {
          const F = this.frame(x, y, s < 0 ? -Math.PI / 2 : Math.PI / 2);
          F.box(Mt.brass, 0, 0.5, 0, 112, 2, 4);
          F.box(Mt.brass, 0, 0.5, 108, 112, 2, 4);
          for (const e of [-56, 0, 56]) F.box(Mt.brass, e, 0.5, 0, 4, 2, 112);
          // The street glow behind (bright, flat).
          F.geo(new THREE.PlaneGeometry(2.7, 2.65), this.basic(0xf0f0ff, { fog: false }), 0, 0.2, 56, 0, 0, 0, G);
          // Plywood boards with gaps.
          const r = RH.rng(Math.round(y + s * 31));
          let z = 2;
          while (z < 108) {
            const h = 14 + r() * 16, tilt = (r() - 0.5) * 0.06;
            F.geo(this.kit.box(2.9, h * M, 0.025), r() < 0.5 ? this.col(0x9a8466, 0.9) : this.col(0x8a7a5e, 0.9), 0, 2, z + h / 2, 0, 0, tilt);
            z += h + 1.2 + r() * 2.4;
          }
          // Nails, a notice.
          if (y === 60) F.geo(new THREE.PlaneGeometry(0.5, 0.7), this.canvasMat(this.noticeCanvas()), 0, 3.3, 70);
          // Mail and leaflets drifted against the doors.
          for (let k = 0; k < 18; k++) { const [px, py] = F.P((r() - 0.5) * 100, 8 + r() * r() * 34); this.drop(this.B, this.sheetGeo(k), this.sheetMat(), px, py, 0, r() * TAU, 0, 0.7 + r() * 0.3, 0.05 + k * 0.03); }
        }
      }
      // Velvet-rope queue lines (decor ropes) and the posters' "coming soon" cases along the foyer walls.
      let f = 6;
      for (const y of [-22, 62]) this.poster(-1017, y, 90, Math.PI / 2, f++, 600 + f, false);
      for (const x of [-1540, -1189]) this.poster(x, 392, 90, Math.PI, f++, 600 + f, false);
      for (const x of [-1540]) this.poster(x, -264, 90, 0, f++, 600 + f, false);
      this.foyerWalls();
      // A chandelier fell here years ago: its wreck on the terrazzo under the hole it tore.
      const r = RH.rng(77), wx = -1380, wy = -170;
      this.at(B, new THREE.TorusGeometry(0.5, 0.03, 6, 18), Mt.brass, wx, wy, 2, 0, Math.PI / 2 - 0.15);
      this.at(B, new THREE.TorusGeometry(0.32, 0.025, 6, 16), Mt.brass, wx + 8, wy + 4, 6, 0, Math.PI / 2 + 0.35);
      for (let i = 0; i < 40; i++) {
        const a = r() * TAU, d = r() * 60;
        this.at(G, new THREE.OctahedronGeometry(0.03 + r() * 0.03), this.M.glass, wx + Math.cos(a) * d, wy + Math.sin(a) * d, 1, r() * 3, r(), r());
      }
    }
    // The foyer's walls were the showpiece: marble-footed pilasters with stepped gilt capitals, a chevron
    // frieze under the cornice, fan sconces (most dead, one hanging by its flex), tall mirrors in deco
    // frames gone to spots and one starred by a bottle, and a sunburst panel over the entrance doors.
    foyerWalls() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G, r = RH.rng(515);
      const W0 = -1600, W1 = -1016, N = -264, S = 392, top = 300;
      const walls = [
        { a: 0, at: (u) => [u, N], from: W0, to: W1 },          // north wall, facing +y
        { a: Math.PI, at: (u) => [u, S], from: W0, to: W1 },    // south wall, facing -y
      ];
      const fr = this.canvasMat(this.friezeCanvas(), { rough: 0.5, metal: 0.2 });
      fr.map.wrapS = THREE.RepeatWrapping;
      const sconce = this.glowMat(0xffd8a0, 1.4);
      const fan = new THREE.CylinderGeometry(0.2, 0.02, 0.26, 12, 1, true, -Math.PI / 2, Math.PI);
      const mir = this.mirrorMat || (this.mirrorMat = this.canvasMat(this.mirrorCanvas(), { rough: 0.12, metal: 0.25 }));
      const pilaster = (x, y, a) => {
        const F = this.frame(x, y, a);
        F.box(Mt.marbleDark, 0, 3, 0, 30, 7, 52);
        F.box(Mt.plasterCream, 0, 2.5, 52, 24, 5, 196);
        for (const e of [-6, 0, 6]) F.box(Mt.plasterCream, e, 5.2, 58, 2.4, 1, 184);
        F.box(Mt.gilt, 0, 3.5, 248, 30, 7, 4);
        F.box(Mt.gilt, 0, 4.5, 252, 26, 9, 4);
        F.box(Mt.gilt, 0, 5.5, 256, 20, 11, 6);
        F.box(Mt.plasterCream, 0, 3, 262, 34, 6, top - 262 - 12);
        return F;
      };
      const sconceAt = (F, broken) => {
        F.box(Mt.brass, 0, 6, 180, 6, 2, 10);
        if (broken === 2) {
          // Hanging by its flex, the glass fan gone.
          F.geo(this.kit.cyl(0.004, 0.004, 0.5, 4), Mt.black, 0, 9, 172, 0, 0.2);
          F.geo(this.kit.box(0.08, 0.06, 0.05), Mt.brass, 0, 13, 160, 0, 0.4, 0.3);
          return;
        }
        F.geo(fan, broken ? this.col(0xd8ccb0, 0.3) : sconce, 0, 9, 188, Math.PI, 0, 0);
        F.box(Mt.brass, 0, 8, 175, 8, 6, 2);
      };
      for (const w of walls) {
        // Pilasters on the long run east of the door, a mirror between each pair.
        const xs = [-1372, -1250, -1128, -1030];
        xs.forEach((x, i) => {
          const [px, py] = w.at(x);
          const F = pilaster(px, py, w.a);
          sconceAt(F, i === 1 ? 2 : r() < 0.6 ? 1 : 0);
          if (i < xs.length - 1) {
            const mx = (x + xs[i + 1]) / 2;
            if (w.a === Math.PI && Math.abs(mx - (-1189)) < 30) return; // the poster's place
            const [qx, qy] = w.at(mx), M2 = this.frame(qx, qy, w.a);
            const mw = Math.abs(xs[i + 1] - x) - 50;
            M2.box(Mt.gilt, 0, 1, 60, mw + 8, 2, 4);
            M2.box(Mt.gilt, 0, 1, 196, mw + 8, 2, 4);
            for (const e of [-1, 1]) M2.box(Mt.gilt, e * (mw / 2 + 2), 1, 60, 4, 2, 140);
            M2.box(Mt.gilt, 0, 1, 200, mw * 0.6, 2, 6);
            M2.box(Mt.gilt, 0, 1, 206, mw * 0.3, 2, 6);
            const smashed = i === 0 && w.a === 0;
            this.picture(B, smashed ? Mt.soot : mir, qx, qy + (w.a === 0 ? 0.6 : -0.6), 64, 196, mw, w.a);
            if (smashed) for (let k = 0; k < 14; k++) this.at(G, new THREE.OctahedronGeometry(0.01 + r() * 0.03), Mt.glass, qx + (r() - 0.5) * 50, qy + 8 + r() * 30, 0.6, r() * 3, r(), r());
          }
        });
        // The frieze under the cornice, the whole length of the wall.
        const [cx, cy] = w.at((w.from + w.to) / 2), len = w.to - w.from;
        const g = new THREE.PlaneGeometry(len * M, 22 * M), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 120);
        this.put(B, g, fr, cx * M, (top - 52) * M, (cy + (w.a === 0 ? 0.5 : -0.5)) * M, 0, -w.a, 0);
      }
      // West wall: the sunburst over the entrance and sconces between the doors.
      const sun = this.canvasMat(this.sunburstCanvas(), { rough: 0.45, metal: 0.3 });
      this.picture(B, sun, W0 + 0.6, 64, 140, 236, 520, -Math.PI / 2);
      const F = this.frame(W0, 64, -Math.PI / 2);
      F.box(Mt.gilt, 0, 1, 136, 528, 3, 4); F.box(Mt.gilt, 0, 1, 236, 528, 3, 4);
      for (const e of [-1, 1]) F.box(Mt.gilt, e * 262, 1, 136, 4, 3, 104);
      for (const y of [-30, 150]) sconceAt(this.frame(W0, y, -Math.PI / 2), y > 0 ? 1 : 0);
      const g2 = new THREE.PlaneGeometry(584 * M, 22 * M), uv2 = g2.attributes.uv;
      for (let i = 0; i < uv2.count; i++) uv2.setX(i, uv2.getX(i) * 584 / 120);
      this.put(B, g2, fr, (W0 + 0.5) * M, (top - 52) * M, 64 * M, 0, Math.PI / 2, 0);
    }
    friezeCanvas() {
      const c = canvas(512, 96), g = c.getContext('2d');
      g.fillStyle = '#2a2018'; g.fillRect(0, 0, 512, 96);
      g.strokeStyle = '#b08a44'; g.lineWidth = 5;
      g.strokeRect(0, 6, 512, 84);
      g.lineWidth = 6;
      for (let k = 0; k < 2; k++) { g.beginPath(); for (let x = 0; x <= 512; x += 32) g.lineTo(x, (x / 32) % 2 ? 22 + k * 30 : 46 + k * 30); g.stroke(); }
      g.fillStyle = '#c8a050';
      for (let x = 16; x < 512; x += 64) { g.beginPath(); g.moveTo(x, 36); g.lineTo(x + 8, 48); g.lineTo(x, 60); g.lineTo(x - 8, 48); g.fill(); }
      return grade(c, (x, y, col) => { const n = Math.sin(x * 0.37) * Math.sin(y * 0.71) * 0.06 + (x * 7 % 13) / 130; col[0] *= 0.9 + n; col[1] *= 0.9 + n; col[2] *= 0.9 + n; }).map;
    }
    sunburstCanvas() {
      const c = canvas(1024, 192), g = c.getContext('2d'), nz = makeNoise(77);
      g.fillStyle = '#e2d2a8'; g.fillRect(0, 0, 1024, 192);
      g.save(); g.translate(512, 200);
      for (let i = 0; i < 25; i++) {
        const a0 = Math.PI + (i / 25) * Math.PI, a1 = Math.PI + ((i + 0.5) / 25) * Math.PI;
        g.fillStyle = i % 2 ? '#c49a50' : '#a8783a';
        g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a0) * 700, Math.sin(a0) * 700); g.lineTo(Math.cos(a1) * 700, Math.sin(a1) * 700); g.fill();
      }
      g.fillStyle = '#e8d8a8'; g.beginPath(); g.arc(0, 0, 90, 0, TAU); g.fill();
      g.strokeStyle = '#8a5a2a'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 90, Math.PI, TAU); g.stroke();
      g.restore();
      g.fillStyle = '#5a2a1a'; g.font = "700 46px Georgia, serif"; g.textAlign = 'center'; g.fillText('THE  MAJESTIC', 512, 160);
      return grade(c, (x, y, col) => {
        const f = nz.fbm(x / 1024 * 6, y / 192 * 1.2, 6, 4);
        const k = 0.78 + f * 0.3;
        col[0] *= k; col[1] *= k; col[2] *= k;
        if (nz.fbm(x / 1024 * 8 + 3, y / 192 * 1.5, 8, 3) < 0.3) { col[0] = col[0] * 0.5 + 60; col[1] = col[1] * 0.5 + 55; col[2] = col[2] * 0.5 + 48; }
      }).map;
    }
    noticeCanvas() {
      const c = canvas(256, 360), g = c.getContext('2d');
      g.fillStyle = '#e8e0c8'; g.fillRect(0, 0, 256, 360);
      g.fillStyle = '#2a1a10'; g.textAlign = 'center';
      g.font = "900 34px 'Arial Narrow', Arial, sans-serif"; g.fillText('NOTICE', 128, 54);
      g.fillRect(28, 66, 200, 2);
      // Typed lines, too faded and small to read, a reference number, a stamp.
      const rn = RH.rng(5);
      g.fillStyle = 'rgba(42,26,16,.55)';
      for (let row = 0; row < 14; row++) { let x = 30; const y = 92 + row * 13, end = row % 5 === 4 ? 120 + rn() * 60 : 226; while (x < end) { const mw = 3 + rn() * 9; g.fillRect(x, y, mw, 3); x += mw + 2.5; } }
      g.strokeStyle = 'rgba(150,40,40,.5)'; g.lineWidth = 3; g.beginPath(); g.arc(70, 300, 30, 0, TAU); g.stroke(); g.beginPath(); g.arc(70, 300, 22, 0, TAU); g.stroke();
      g.fillStyle = '#2a1a10';
      g.fillStyle = 'rgba(90,60,30,.35)'; g.beginPath(); g.ellipse(190, 300, 60, 40, 0.3, 0, TAU); g.fill();
      g.fillStyle = '#b8b0a0'; g.fillRect(118, 8, 20, 8);
      return c;
    }
    // A rounded-corner prism standing on y = 0 (metres): plinths, counters, fascias.
    slab(w, d, h, r) {
      const THREE = this.THREE, sh = new THREE.Shape(), a = w / 2, b = d / 2;
      r = Math.max(0.002, Math.min(r, a - 0.001, b - 0.001));
      sh.moveTo(-a + r, -b); sh.lineTo(a - r, -b); sh.absarc(a - r, -b + r, r, -Math.PI / 2, 0, false);
      sh.lineTo(a, b - r); sh.absarc(a - r, b - r, r, 0, Math.PI / 2, false);
      sh.lineTo(-a + r, b); sh.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false);
      sh.lineTo(-a, -b + r); sh.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5, false);
      const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 8 });
      g.rotateX(-Math.PI / 2);
      return g;
    }
    // Points every step (sim units) round a rounded rectangle centred on 0: [x, y, outward angle].
    around(w, d, r, step) {
      const a = w / 2 - r, b = d / 2 - r, segs = [], out = [];
      segs.push([2 * a, (t) => [-a + t, -b - r, -Math.PI / 2]]);
      segs.push([r * Math.PI / 2, (t) => { const q = -Math.PI / 2 + t / r; return [a + Math.cos(q) * r, -b + Math.sin(q) * r, q]; }]);
      segs.push([2 * b, (t) => [a + r, -b + t, 0]]);
      segs.push([r * Math.PI / 2, (t) => { const q = t / r; return [a + Math.cos(q) * r, b + Math.sin(q) * r, q]; }]);
      segs.push([2 * a, (t) => [a - t, b + r, Math.PI / 2]]);
      segs.push([r * Math.PI / 2, (t) => { const q = Math.PI / 2 + t / r; return [-a + Math.cos(q) * r, b + Math.sin(q) * r, q]; }]);
      segs.push([2 * b, (t) => [-a - r, b - t, Math.PI]]);
      segs.push([r * Math.PI / 2, (t) => { const q = Math.PI + t / r; return [-a + Math.cos(q) * r, -b + Math.sin(q) * r, q]; }]);
      const total = segs.reduce((s, q) => s + q[0], 0), n = Math.max(4, Math.round(total / step));
      let k = 0, acc = 0;
      for (let i = 0; i < n; i++) {
        let t = (i / n) * total;
        while (k < segs.length - 1 && t > acc + segs[k][0]) { acc += segs[k][0]; k++; }
        out.push(segs[k][1](t - acc));
      }
      return out;
    }
    // A shape turned on a lathe: the profile as [radius, height] pairs in metres, from the bottom up.
    // Turns of a thing lying about: tilt (rx), yaw (ry, last) and roll (rz), as a quaternion.
    lie(rx, ry, rz) {
      const THREE = this.THREE;
      return new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ'));
    }
    // How far below its origin a geometry reaches once scaled and turned (metres): what rests it on a floor.
    reach(geo, q, sc) {
      const P = geo.attributes.position, v = this._rv || (this._rv = new this.THREE.Vector3());
      let lo = Infinity;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); v.set(v.x * sc[0], v.y * sc[1], v.z * sc[2]).applyQuaternion(q); if (v.y < lo) lo = v.y; }
      return lo;
    }
    // Lays a geometry down at (x, y) so its lowest point just meets the floor (or the height z, sim).
    drop(B, geo, mat, x, y, rx, ry, rz, s, z) {
      const THREE = this.THREE, sc = typeof s === 'number' ? [s, s, s] : s || [1, 1, 1], q = this.lie(rx, ry, rz);
      const fz = (z === undefined ? this.floorAt(x, y) : z) * M, e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
      this.put(B, geo, mat, x * M, fz - this.reach(geo, q, sc) + 0.0015, y * M, e.x, e.y, e.z, sc[0], sc[1], sc[2]);
    }
    restMatrix(geo, x, y, z, q, sc) {
      const THREE = this.THREE;
      return new THREE.Matrix4().compose(new THREE.Vector3(x * M, z * M - this.reach(geo, q, sc) + 0.0015, y * M), q, new THREE.Vector3(sc[0], sc[1], sc[2]));
    }
    // A sheet of paper, curled a little at the edges (three variants), and the typed page on it.
    sheetGeo(k) {
      const THREE = this.THREE, key = '_sheet' + (k % 3);
      if (this[key]) return this[key];
      const g = new THREE.PlaneGeometry(0.21, 0.297, 6, 6), P = g.attributes.position, r = RH.rng(31 + k % 3);
      const cx = 0.6 + r() * 0.8, cy = 0.3 + r() * 0.8;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i) / 0.105, y = P.getY(i) / 0.1485; P.setZ(i, 0.006 * cx * x * x + 0.004 * cy * Math.max(0, y) * y + (k % 3 === 2 ? 0.01 * Math.max(0, x + y - 1) : 0)); }
      g.rotateX(-Math.PI / 2);
      g.computeVertexNormals();
      return (this[key] = g);
    }
    sheetMat() {
      if (this._sheetMat) return this._sheetMat;
      const c = canvas(128, 180), g = c.getContext('2d'), r = RH.rng(77);
      g.fillStyle = '#d8d0bc'; g.fillRect(0, 0, 128, 180);
      g.fillStyle = 'rgba(40,36,30,.35)';
      for (let row = 0; row < 22; row++) { let x = 14; const y = 16 + row * 7, end = row % 6 === 5 ? 60 : 114; while (x < end) { const w = 2 + r() * 6; g.fillRect(x, y, w, 1.6); x += w + 1.6; } }
      g.fillStyle = 'rgba(120,90,50,.18)'; g.beginPath(); g.ellipse(90, 140, 30, 22, 0.4, 0, TAU); g.fill();
      return (this._sheetMat = this.canvasMat(c, { rough: 0.95, side: true }));
    }
    // A ball of screwed-up paper.
    crumpleGeo() {
      if (this._crumple) return this._crumple;
      const THREE = this.THREE, g = new THREE.IcosahedronGeometry(0.035, 1), P = g.attributes.position, r = RH.rng(12);
      const seen = new Map();
      for (let i = 0; i < P.count; i++) {
        const key = P.getX(i).toFixed(4) + P.getY(i).toFixed(4) + P.getZ(i).toFixed(4);
        let k = seen.get(key); if (k === undefined) { k = 0.65 + r() * 0.55; seen.set(key, k); }
        P.setXYZ(i, P.getX(i) * k, P.getY(i) * k * 0.85, P.getZ(i) * k);
      }
      g.computeVertexNormals();
      return (this._crumple = g);
    }
    lathe(profile, seg) {
      const THREE = this.THREE;
      return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), seg || 16);
    }
    // A tube through points in sim units [x, y, z]; rad in metres.
    pipe(B, mat, pts, rad, sides) {
      const THREE = this.THREE, v = pts.map(([x, y, z]) => new THREE.Vector3(x * M, z * M, y * M));
      const g = new THREE.TubeGeometry(v.length > 2 ? new THREE.CatmullRomCurve3(v) : new THREE.LineCurve3(v[0], v[1]), Math.max(1, (v.length - 1) * 5), rad, sides || 6, false);
      this.put(B, g, mat, 0, 0, 0);
      g.dispose();
    }
    // Parts ([geometry, x, y, z, rx, ry, rz], metres, three.js axes) joined into one geometry.
    join(parts) {
      const THREE = this.THREE;
      return merge(THREE, parts.map(([g, x, y, z, rx, ry, rz]) => [g, new THREE.Matrix4().compose(new THREE.Vector3(x || 0, y || 0, z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1))]));
    }
    // A clump of leaves: small folded blades set every way about a point.
    leafClump() {
      if (this._leaf) return this._leaf;
      const THREE = this.THREE, r = RH.rng(909), pos = [], uv = [];
      const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let i = 0; i < 22; i++) {
        e.set(r() * TAU, r() * TAU, r() * TAU); q.setFromEuler(e);
        const len = 0.1 + r() * 0.07, w = len * 0.42, off = 0.08 + r() * 0.2;
        for (const [x, y, z] of [[0, 0, 0], [w, len * 0.45, 0.02], [0, len, 0], [0, 0, 0], [0, len, 0], [-w, len * 0.45, 0.02]]) {
          v.set(x, y + off, z).applyQuaternion(q); pos.push(v.x, v.y, v.z); uv.push(0.5, 0.5);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return (this._leaf = g);
    }
    // A cast-iron column radiator against a wall (facing a), with its feed pipe and wheel valve.
    radiator(x, y, a, n) {
      this.used.push([x, y, n * 1.3 + 6]);
      const F = this.frame(x, y, a), Mt = this.M, iron = this.col(0x8a8474, 0.6, 0.3);
      const sec = this._radSec || (this._radSec = this.slab(0.055, 0.2, 0.72, 0.027));
      const w = n * 2.6;
      for (let k = 0; k < n; k++) F.geo(sec, iron, -w / 2 + (k + 0.5) * 2.6, 6, 5);
      for (const z of [8, 31]) F.geo(this.kit.cyl(0.02, 0.02, w * M, 8), iron, 0, 6, z, 0, 0, Math.PI / 2);
      for (const e of [-1, 1]) F.box(iron, e * (w / 2 - 1.5), 6, 0, 2.4, 7, 5);
      this.pipe(this.B, Mt.rust, [F.P(-w / 2 - 1, 6).concat(8), F.P(-w / 2 - 5, 6).concat(8), F.P(-w / 2 - 6, 5).concat(4), F.P(-w / 2 - 6, 5).concat(0)], 0.012, 6);
      F.geo(new this.THREE.TorusGeometry(0.035, 0.008, 5, 12), Mt.brass, -w / 2 - 3, 6, 11, 0, Math.PI / 2);
      F.geo(this.kit.cyl(0.006, 0.006, 0.07, 5), Mt.brass, -w / 2 - 3, 6, 9.6);
    }
    // A fire extinguisher on its wall bracket, under its sign.
    extinguisher(x, y, a) {
      this.used.push([x, y, 14]);
      const F = this.frame(x, y, a), Mt = this.M, red = this.col(0x9a1c18, 0.4, 0.2);
      F.geo(this.lathe([[0, 0], [0.07, 0.005], [0.075, 0.03], [0.075, 0.42], [0.06, 0.48], [0.025, 0.51], [0.025, 0.54]], 14), red, 0, 4.5, 34);
      F.geo(this.kit.box(0.07, 0.025, 0.05), Mt.black, 0, 4.5, 56.2);
      F.geo(this.kit.box(0.02, 0.012, 0.12), Mt.black, 0, 6.5, 57.6, 0, 0.3);
      this.pipe(this.B, Mt.black, [F.P(2, 4.5).concat(55.5), F.P(5, 5).concat(52), F.P(4.4, 5.5).concat(42), F.P(3.6, 5).concat(38)], 0.007, 5);
      F.box(Mt.steel, 0, 0.6, 40, 8, 1.2, 3);
      F.box(Mt.paper, 0, 7.45, 44, 5, 0.2, 5);
      const sign = this.fireSign || (this.fireSign = this.canvasMat(signCanvas('FIRE', '#b01c18', '#f0e8d8', { w: 192, h: 96, font: "800 60px Arial, sans-serif" })));
      F.geo(new this.THREE.PlaneGeometry(0.34, 0.17), sign, 0, 0.4, 76);
    }
    clockCanvas() {
      const c = canvas(256, 256), g = c.getContext('2d'), r = RH.rng(212);
      g.fillStyle = '#e4dcc4'; g.beginPath(); g.arc(128, 128, 127, 0, TAU); g.fill();
      g.strokeStyle = '#2a1c12'; g.fillStyle = '#2a1c12'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 113, 0, TAU); g.stroke();
      g.font = "700 28px Georgia, serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
      const R = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU - Math.PI / 2; g.fillText(R[i], 128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86); }
      for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, s = i % 5 ? 2 : 5; g.fillRect(128 + Math.cos(a) * 107 - s / 2, 128 + Math.sin(a) * 107 - s / 2, s, s); }
      g.font = 'italic 14px Georgia, serif'; g.fillText('Majestic', 128, 170);
      // Stopped at eleven minutes to nine.
      g.lineCap = 'round';
      const hand = (a, len, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len); g.stroke(); };
      hand((8.82 / 12) * TAU - Math.PI / 2, 56, 7); hand((49 / 60) * TAU - Math.PI / 2, 90, 4);
      g.beginPath(); g.arc(128, 128, 7, 0, TAU); g.fill();
      // Foxing, and damp that got in behind the glass.
      for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(110,80,40,' + (0.05 + r() * 0.12) + ')'; g.beginPath(); g.arc(r() * 256, r() * 256, 2 + r() * 9, 0, TAU); g.fill(); }
      const gr = g.createRadialGradient(70, 210, 5, 70, 210, 90);
      gr.addColorStop(0, 'rgba(90,70,40,.45)'); gr.addColorStop(1, 'rgba(90,70,40,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      return c;
    }
    // A big station clock on a wall, stopped.
    wallClock(x, y, z, a) {
      this.used.push([x, y, 24]);
      const F = this.frame(x, y, a), THREE = this.THREE, Mt = this.M;
      F.geo(this.kit.cyl(0.42, 0.42, 0.07, 32), Mt.woodDark, 0, 1.4, z, 0, Math.PI / 2);
      F.geo(new THREE.TorusGeometry(0.385, 0.03, 8, 36), Mt.brass, 0, 2.8, z);
      F.geo(new THREE.CircleGeometry(0.37, 32), this.canvasMat(this.clockCanvas(), { rough: 0.5 }), 0, 3, z);
      F.geo(new THREE.CircleGeometry(0.375, 32), Mt.glass, 0, 3.7, z, 0, 0, 0, this.G);
    }
    // A coin telephone under its hood, the receiver left hanging.
    payphone(x, y, a) {
      this.used.push([x, y, 24]);
      const F = this.frame(x, y, a), Mt = this.M, THREE = this.THREE, blk = this.col(0x161616, 0.4, 0.3);
      F.box(Mt.steel, 0, 9, 96, 34, 18, 1.5);
      for (const e of [-1, 1]) F.box(Mt.steel, e * 17, 9, 50, 1.5, 18, 47);
      F.box(Mt.woodDark, 0, 8, 50, 34, 16, 1.5);
      F.geo(this.slab(0.4, 0.2, 0.6, 0.03), blk, 0, 4, 60);
      F.geo(this.kit.cyl(0.07, 0.07, 0.015, 18), Mt.chrome, -2, 8.3, 74, 0, Math.PI / 2);
      F.geo(new THREE.TorusGeometry(0.05, 0.012, 6, 16), blk, -2, 8.8, 74);
      F.box(Mt.chrome, 5, 8.2, 80, 4, 0.6, 2.5);
      F.box(Mt.chrome, 0, 8.2, 62, 8, 0.6, 4);
      F.box(Mt.chrome, -9.5, 5, 78, 1.5, 3, 5);
      this.pipe(this.B, Mt.chrome, [F.P(-6, 8).concat(62), F.P(-9, 11).concat(48), F.P(-10, 10).concat(30)], 0.006, 5);
      F.geo(this.kit.box(0.045, 0.2, 0.04), blk, -10, 10, 26);
      for (const dz of [-3.6, 3.6]) F.geo(this.kit.cyl(0.03, 0.03, 0.035, 10), blk, -10, 11, 26 + dz, 0, Math.PI / 2);
      const sign = this.phoneSign || (this.phoneSign = this.canvasMat(signCanvas('TELEPHONE', '#1a3a5a', '#e8e0d0', { w: 384, h: 96, size: 44 })));
      F.geo(new THREE.PlaneGeometry(0.5, 0.14), sign, 0, 0.5, 108);
      // The directory, swollen with damp, on the shelf.
      F.box(this.col(0xc8b888, 0.95), 8, 7, 51.5, 12, 9, 3);
    }
    boxOffice(o) {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G, b = o.bbox;
      const x0 = b[0], x1 = b[2], y0 = b[1], y1 = b[3], cx = o.x, cy = o.y, w = x1 - x0, d = y1 - y0;
      const r = RH.rng(Math.round(cx));
      // An Art Deco ticket booth: black marble plinth, a fluted mahogany body with brass reeds, a marble
      // counter, glass all round between slim brass mullions (curved at the corners), and a stepped cream
      // fascia with a fin sign on top. One pane is gone; the blind on another hangs crooked.
      const sl = (W, D, h, rad, mat, z, bb) => this.at(bb || B, this.slab(W * M, D * M, h * M, rad * M), mat, cx, cy, z);
      sl(w + 6, d + 6, 8, 16, Mt.marbleDark, 0);
      sl(w, d, 40, 13, Mt.panelMahog, 8);
      for (const [px, py] of this.around(w + 1.6, d + 1.6, 13, 7)) this.at(B, this.kit.cyl(0.022, 0.022, 0.86, 6), Mt.brass, cx + px, cy + py, 10.5);
      sl(w + 3, d + 3, 3, 14, Mt.brass, 46);
      sl(w + 12, d + 12, 3.5, 18, Mt.marbleDark, 49);
      const gz0 = 52.5, gz1 = 108, gh = gz1 - gz0, rr = 10, a2 = (w - 8) / 2 - rr, b2 = (d - 8) / 2 - rr;
      for (const [px, py] of this.around(w - 8, d - 8, rr, 34)) this.at(B, this.kit.cyl(0.03, 0.03, gh * M, 8), Mt.brass, cx + px, cy + py, gz0 + gh / 2);
      // Glass: four straight runs (west one smashed out) and quarter-round corners.
      const pane = (ax, ay, bx2, by2) => { const L = Math.hypot(bx2 - ax, by2 - ay); this.put(G, new THREE.PlaneGeometry(L * M, gh * M), Mt.glass, (cx + (ax + bx2) / 2) * M, (gz0 + gh / 2) * M, (cy + (ay + by2) / 2) * M, 0, -Math.atan2(by2 - ay, bx2 - ax), 0); };
      const hx = a2 + rr, hy = b2 + rr;
      pane(-a2, hy, a2, hy); pane(-a2, -hy, a2, -hy); pane(hx, -b2, hx, b2);
      for (const [qx, qy, q0] of [[a2, b2, 0], [-a2, b2, Math.PI / 2], [-a2, -b2, Math.PI], [a2, -b2, Math.PI * 1.5]]) {
        const cg = new THREE.CylinderGeometry(rr * M, rr * M, gh * M, 8, 1, true, Math.PI / 2 - q0 - Math.PI / 2, Math.PI / 2);
        this.put(G, cg, Mt.glass, (cx + qx) * M, (gz0 + gh / 2) * M, (cy + qy) * M);
      }
      // The smashed west pane: teeth of glass left in the frame, the rest across the counter and floor.
      for (let i = 0; i < 7; i++) {
        const t = -b2 + r() * b2 * 2, h = 4 + r() * 10;
        const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -0.06), new THREE.Vector3(0, 0, 0.06), new THREE.Vector3(0, h * M, (r() - 0.5) * 0.08)]);
        tri.computeVertexNormals();
        this.put(G, tri, Mt.glass, (cx - hx) * M, (i % 2 ? gz1 - h - 0.5 : gz0) * M + (i % 2 ? 0 : 0), (cy + t) * M, i % 2 ? Math.PI : 0, Math.PI / 2, 0);
      }
      for (let i = 0; i < 26; i++) this.at(G, new THREE.OctahedronGeometry(0.012 + r() * 0.03), Mt.glass, cx - hx - 4 - r() * 40, cy + (r() - 0.5) * d, i < 6 ? 53 : 0.6, r() * 3, r(), r());
      // Head rail, fascia (cream with a gilt inlay line and a dentil row), deco steps.
      sl(w - 4, d - 4, 4, 11, Mt.brass, gz1);
      sl(w + 6, d + 6, 18, 16, Mt.plasterCream, gz1 + 4);
      sl(w + 7, d + 7, 1.4, 16.5, Mt.gilt, gz1 + 14);
      for (const [px, py, q] of this.around(w + 7, d + 7, 16.5, 5)) this.at(B, this.kit.box(0.04, 0.05, 0.03), Mt.plasterCream, cx + px, cy + py, gz1 + 6, q);
      sl(w - 8, d - 8, 6, 12, Mt.plasterCream, gz1 + 22);
      sl(w - 6, d - 6, 1.2, 12.5, Mt.gilt, gz1 + 27);
      sl(w - 34, d - 34, 5, 8, Mt.plasterCream, gz1 + 28);
      // The fin on top: BOX OFFICE both faces, a stepped crest, brass edges.
      const fz = gz1 + 33, fw = 86, fh = 30;
      this.cube(B, Mt.plasterCream, cx, cy, fz, fw, 3, fh);
      for (const e of [-1, 1]) this.cube(B, Mt.gilt, cx + e * (fw / 2 + 0.5), cy, fz, 2, 4, fh);
      this.cube(B, Mt.plasterCream, cx, cy, fz + fh, fw - 20, 3, 5);
      this.cube(B, Mt.plasterCream, cx, cy, fz + fh + 5, fw - 44, 3, 4);
      this.cube(B, Mt.gilt, cx, cy, fz + fh + 9, 6, 4, 6);
      const fin = this.canvasMat(signCanvas('BOX OFFICE', '#efe2c0', '#5a1a14', { w: 512, h: 160, font: "700 74px Georgia, serif" }), { emissive: true });
      this.toggles.push({ mat: fin, k: 0.22, color: 0xffe2b8 });
      this.picture(G, fin, cx, cy + 1.7, fz + 3, fz + fh - 3, fw - 6, 0);
      this.picture(G, fin, cx, cy - 1.7, fz + 3, fz + fh - 3, fw - 6, Math.PI);
      // TICKETS lettering on the fascia's long faces, lit when there is power.
      const t = this.canvasMat(signCanvas('TICKETS', '#1a0c08', '#e8c070', { w: 384, h: 96, font: "700 58px Georgia, serif" }), { emissive: true });
      this.toggles.push({ mat: t, k: 0.8, color: 0xffe0b0 });
      this.picture(G, t, cx, cy + d / 2 + 3.2, gz1 + 5, gz1 + 13, 56, 0);
      this.picture(G, t, cx, cy - d / 2 - 3.2, gz1 + 5, gz1 + 13, 56, Math.PI);
      // Speaking grilles and brass money troughs at the windows.
      for (const [lx, ly, q] of [[-28, hy, 0], [28, hy, 0], [-28, -hy, Math.PI], [28, -hy, Math.PI], [hx, 0, -Math.PI / 2]]) {
        const F = this.frame(cx + lx, cy + ly, q);
        F.geo(new THREE.TorusGeometry(0.11, 0.012, 6, 20), Mt.brass, 0, 0.4, 80, 0, 0, 0);
        F.geo(this.kit.cyl(0.1, 0.1, 0.008, 18), Mt.iron, 0, 0.3, 80, 0, Math.PI / 2);
        for (let k = -3; k <= 3; k++) F.box(Mt.brass, k * 2.6, 0.6, 76.5, 0.6, 0.4, 7);
        F.geo(new THREE.CylinderGeometry(0.16, 0.16, 0.36, 12, 1, true, 0, Math.PI), Mt.brass, 0, 2, 51, Math.PI / 2, 0, Math.PI / 2);
      }
      // A venetian blind down behind the north glass, one cord snapped so it hangs skew.
      for (let k = 0; k < 16; k++) this.at(B, this.kit.box(0.7, 0.006, 0.04), this.col(0xb8b0a0, 0.7), cx - 26, cy - hy + 3, gz1 - 4 - k * 2.6 - (k > 9 ? (k - 9) * 0.3 : 0), 0, 0, 0.02 + k * 0.016);
      // Inside: a stool, the till, a ticket machine with tickets still in its throats, a lamp, a mug.
      this.at(B, this.kit.cyl(0.14, 0.14, 0.04, 14), this.col(0x5a2a1e, 0.7), cx, cy - 8, 32);
      this.at(B, this.kit.cyl(0.02, 0.02, 0.75, 6), Mt.chrome, cx, cy - 8, 16);
      this.at(B, new THREE.TorusGeometry(0.12, 0.01, 5, 14), Mt.chrome, cx, cy - 8, 12, 0, Math.PI / 2);
      const T = this.frame(cx + 30, cy + hy - 16, 0);
      T.box(this.col(0x3a3632, 0.4, 0.5), 0, 0, 53, 22, 18, 9);
      T.geo(this.kit.box(0.5, 0.02, 0.3), this.col(0x2a2826, 0.5, 0.4), 0, -2, 62.5, 0, -0.5);
      for (let k = 0; k < 9; k++) T.geo(this.kit.cyl(0.016, 0.016, 0.02, 8), this.col(0xd8d0c0, 0.5), -7 + (k % 3) * 7, -6 + Math.floor(k / 3) * 3, 65 + Math.floor(k / 3) * 1.2);
      const K = this.frame(cx - 30, cy + hy - 14, 0);
      K.box(this.col(0x4a4a42, 0.5, 0.5), 0, 0, 53, 20, 14, 14);
      for (const [k, c] of [[-6, 0xd86a3a], [0, 0x3a8a6a], [6, 0xd8b83a]]) { K.box(Mt.chrome, k, 7.2, 63, 4, 0.5, 1.2); K.box(this.col(c, 0.8), k, 9.5, 61, 3, 4.6, 0.3); }
      this.at(B, this.kit.cyl(0.05, 0.07, 0.02, 12), Mt.brass, cx + 52, cy - 20, 53);
      this.at(B, this.kit.cyl(0.006, 0.006, 0.3, 5), Mt.brass, cx + 52, cy - 20, 58, 0, 0.3);
      this.at(B, new THREE.ConeGeometry(0.07, 0.1, 12, 1, true), this.col(0x2a4a3a, 0.5), cx + 55, cy - 20, 65, 0, 0.9);
      this.at(B, this.kit.cyl(0.03, 0.028, 0.08, 10), this.col(0xe8e0d0, 0.4), cx - 52, cy + 10, 54.5);
      // A roll of tickets unspooled out under the broken pane and across the floor.
      const pts = [];
      for (let i = 0; i < 12; i++) pts.push(new THREE.Vector3((cx - hx - i * 11) * M, (i < 2 ? (53 - i * 26) : 0.4) * M, (cy - 10 + Math.sin(i * 0.9) * 10) * M));
      const roll = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.02, 2, false);
      this.put(B, roll, this.col(0xd85a3a, 0.8), 0, 0, 0);
    }

    // ---------------------------------------------------------------------------------------------
    // Back of house: manager's office, boiler room, film vault, loading bay.
    // ---------------------------------------------------------------------------------------------
    backOfHouse() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G;
      this.sparkAt = [];
      for (const o of this.arena.statics) {
        const lab = o.label, s = o.x < 0 ? -1 : 1;
        if (lab === 'desk') {
          const F = this.frame(o.x, o.y, 0);
          // A manager's pedestal desk: moulded top with a green leather inlay, two drawer pedestals on
          // plinths, brass pulls, a modesty panel; one drawer hanging open.
          F.geo(this.slab(3.1, 1.3, 0.05, 0.04), Mt.woodDark, 0, 0, 33.5);
          F.geo(this.slab(2.5, 0.9, 0.006, 0.02), this.col(0x2a4030, 0.6), 0, 2, 35.5);
          for (const e of [-1, 1]) {
            F.geo(this.slab(0.8, 1.16, 0.06, 0.01), Mt.woodDark, e * 44, 0, 0);
            F.geo(this.slab(0.74, 1.12, 0.78, 0.01), Mt.woodMid, e * 44, 0, 2.4);
            for (let k = 0; k < 3; k++) {
              const open = e > 0 && k === 1 ? 14 : 0;
              F.box(Mt.woodMid, e * 44, -23.2 - open, 4.5 + k * 9.6, 26, 1.2, 8.6);
              F.box(Mt.brass, e * 44, -24.2 - open, 8.2 + k * 9.6, 6, 0.8, 1.2);
              if (open) { for (const q of [-1, 1]) F.box(Mt.woodMid, e * 44 + q * 12.5, -16, 4.5 + k * 9.6, 1, 14, 7); F.box(Mt.paper, e * 44, -14, 7 + k * 9.6, 20, 10, 2); }
            }
          }
          F.box(Mt.woodMid, 0, 18, 6, 56, 2, 27);
          F.box(Mt.woodMid, 0, -22, 26, 56, 2, 7);
          // A typewriter (body, carriage, keys), a ledger open, a banker's lamp, a dial telephone off the
          // hook, an ashtray full, a cold mug.
          const T = this.frame(o.x - 22, o.y + 4, 0.15);
          T.geo(this.slab(0.5, 0.42, 0.12, 0.05), this.col(0x1e1e1c, 0.4, 0.3), 0, 0, 36);
          T.geo(this.kit.cyl(0.03, 0.03, 0.6, 10), this.col(0x1e1e1c, 0.4, 0.3), 0, 6, 42.5, 0, 0, Math.PI / 2);
          T.geo(this.kit.box(0.26, 0.002, 0.16), Mt.paper, 0, 8, 46, 0, -0.3);
          for (let k = 0; k < 24; k++) T.geo(this.kit.cyl(0.012, 0.012, 0.01, 6), this.col(0xc8c0b0, 0.5), -7 + (k % 8) * 2, -6 + Math.floor(k / 8) * 2.4, 40.3 + Math.floor(k / 8) * 0.5);
          F.box(this.col(0x5a2018, 0.7), 18, 2, 36, 30, 20, 0.8);
          F.box(Mt.paper, 11, 2, 36.8, 14, 19, 0.4); F.box(Mt.paper, 25, 2, 36.8, 14, 19, 0.4);
          F.geo(this.kit.cyl(0.08, 0.1, 0.02, 14), Mt.brass, 44, 14, 36);
          F.geo(this.kit.cyl(0.01, 0.01, 0.3, 6), Mt.brass, 44, 14, 42);
          F.geo(new THREE.CylinderGeometry(0.06, 0.13, 0.09, 14, 1, true, 0, Math.PI), this.col(0x1a5a3a, 0.25), 44, 12, 49.5, 0, Math.PI / 2);
          const P = this.frame(o.x - 50, o.y + 12, -0.3);
          P.geo(this.slab(0.24, 0.3, 0.09, 0.05), this.col(0x121212, 0.35), 0, 0, 36);
          P.geo(this.kit.cyl(0.07, 0.07, 0.01, 14), this.col(0xd8d0c0, 0.4), 0, -2, 39.4, 0, -0.4);
          P.geo(this.kit.box(0.24, 0.05, 0.06), this.col(0x121212, 0.35), 8, -22, 35.5, 0.6);
          const cord = [];
          for (let i = 0; i < 6; i++) cord.push(new THREE.Vector3((o.x - 46 + i * 2) * M, (36 - Math.sin(i / 5 * Math.PI) * 10) * M, (o.y + 6 - i * 6) * M));
          this.put(B, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord), 12, 0.004, 3, false), this.col(0x121212, 0.5), 0, 0, 0);
          F.geo(this.kit.cyl(0.06, 0.05, 0.02, 14), this.col(0x8a9a9a, 0.2), 4, 18, 36);
          for (let k = 0; k < 4; k++) F.geo(this.kit.cyl(0.005, 0.005, 0.07, 4), this.col(0xd8d0b8, 0.8), 3 + k, 17 + k * 0.6, 37, k, 1.4);
          F.geo(this.kit.cyl(0.03, 0.028, 0.08, 10), this.col(0xe8e0d0, 0.4), -6, 16, 37.6);
          // The chair, rolled back and tipped.
          this.chair(o.x + 4, o.y + 40, 0, Math.PI + 0.3, false);
          // Papers everywhere.
          const r = RH.rng(12);
          for (let k = 0; k < 30; k++) this.drop(B, this.sheetGeo(k), this.sheetMat(), o.x + (r() - 0.5) * 240, o.y + (r() - 0.5) * 160, 0, r() * TAU, 0, 1, 0.05 + (k % 5) * 0.03);
          for (let k = 0; k < 5; k++) this.drop(B, this.crumpleGeo(), this.sheetMat(), o.x + (r() - 0.5) * 200, o.y + (r() - 0.5) * 140, r() * 3, r() * 3, r() * 3, 1.4);
          // Wall calendar stuck on a month long gone, a framed photo of the opening night.
          this.picture(B, this.canvasMat(this.calendarCanvas()), o.x, -679.5, 130, 172, 30, 0);
          this.picture(B, this.canvasMat(this.photoCanvas(3)), o.x - 80, -679.5, 120, 160, 52, 0);
        }
        if (lab === 'filing') {
          const F = this.frame(o.x, o.y, s * Math.PI / 2);
          F.box(this.col(0x6a7a6a, 0.5, 0.4), 0, 0, 0, 72, 44, 76);
          for (let k = 0; k < 4; k++) {
            F.box(Mt.steel, 0, 22.5, 6 + k * 18, 60, 1, 14);
            F.box(Mt.chrome, 0, 23.4, 15 + k * 18, 14, 0.8, 1.2);
            F.box(Mt.paper, 0, 23.1, 9 + k * 18, 9, 0.3, 3);
          }
          F.box(this.col(0x6a7a6a, 0.5, 0.4), 0, 40, 42, 60, 36, 14);  // a drawer pulled right out
          for (let k = 0; k < 8; k++) F.box(this.col(0xc8b890, 0.9), -24 + k * 6, 40, 50, 1, 30, 9);
        }
        if (lab === 'safe') {
          const F = this.frame(o.x, o.y, 0);
          // A floor safe on cast feet, its thick stepped door swung wide: the bolts drawn, the shelves bare
          // but for a cash tray; a brass dial and a spoked handle on the door's face.
          const green = this.col(0x2a3a2a, 0.45, 0.5);
          F.geo(this.slab(1.25, 1.1, 1.36, 0.04), green, 0, 0, 1.6);
          for (const ex of [-1, 1]) for (const ey of [-1, 1]) F.geo(this.kit.cyl(0.05, 0.06, 0.04, 10), Mt.iron, ex * 20, ey * 17, 0.8);
          F.box(Mt.soot, 0, 22.2, 8, 40, 0.5, 42);
          F.box(Mt.steel, 0, 21.4, 28, 40, 1.6, 0.8);
          F.box(Mt.steel, 0, 21.6, 9, 28, 1.4, 2.4);
          const D = this.frame(o.x + 25, o.y + 22, -0.25);
          D.box(green, 0, 21, 5, 4.5, 42, 46);
          D.box(Mt.steel, -2.8, 21, 8, 1.2, 36, 40);
          for (let k = 0; k < 3; k++) D.geo(this.kit.cyl(0.02, 0.02, 0.07, 8), Mt.chrome, -2.8, 39.6, 14 + k * 14, 0, Math.PI / 2);
          D.geo(this.kit.cyl(0.07, 0.07, 0.03, 16), Mt.brass, 2.8, 21, 37, 0, 0, Math.PI / 2);
          D.geo(this.kit.cyl(0.035, 0.035, 0.05, 12), Mt.brass, 3.4, 21, 37, 0, 0, Math.PI / 2);
          for (let k = 0; k < 3; k++) D.geo(this.kit.cyl(0.008, 0.008, 0.22, 6), Mt.chrome, 3.8, 21, 25, 0, k * Math.PI / 3);
          D.geo(this.kit.cyl(0.025, 0.025, 0.07, 10), Mt.chrome, 3.4, 21, 25, 0, 0, Math.PI / 2);
          for (const z of [14, 42]) D.geo(this.kit.cyl(0.022, 0.022, 0.14, 8), Mt.iron, 0, 0, z);
          D.box(Mt.brass, 2.4, 21, 44, 0.3, 10, 3);
        }
        if (o.kind === 'tank' && lab === 'boiler') {
          // Boiler: a riveted drum on a brick plinth, lagging peeling off, pipes up into the ceiling.
          const R = o.r * M;
          this.at(B, this.kit.box(R * 2.2, 0.3, R * 2.2), Mt.brickGrey, o.x, o.y, 6);
          this.at(B, this.kit.cyl(R, R, 126 * M, 24, 1), this.col(0x5a2a20, 0.6, 0.4), o.x, o.y, 75);
          this.at(B, new THREE.SphereGeometry(R, 24, 8, 0, TAU, 0, Math.PI / 2), this.col(0x5a2a20, 0.6, 0.4), o.x, o.y, 150 - 12);
          for (let k = 0; k < 4; k++) this.at(B, new THREE.TorusGeometry(R + 0.01, 0.02, 4, 24), Mt.iron, o.x, o.y, 24 + k * 34, 0, Math.PI / 2);
          // Lagging hanging in strips.
          const r = RH.rng(3);
          for (let k = 0; k < 8; k++) { const a = r() * TAU; this.at(B, this.kit.box(0.2, 0.6, 0.01), this.col(0xc8c0a8, 1), o.x + Math.cos(a) * (o.r + 1), o.y + Math.sin(a) * (o.r + 1), 70 + r() * 40, -a + Math.PI / 2, 0, (r() - 0.5) * 0.4); }
          // Pipes: a flue straight up, two pipes running off along the ceiling to the wall.
          const ceil = this.ceilingAt(o.x, o.y);
          this.at(B, this.kit.cyl(0.12, 0.12, (ceil - 150) * M, 12), Mt.rust, o.x, o.y, 150 + (ceil - 150) / 2);
          for (const [dy, z] of [[-1, ceil - 20], [1, ceil - 34]]) {
            this.at(B, this.kit.cyl(0.05, 0.05, (z - 120) * M, 8), Mt.rust, o.x + 40, o.y + dy * 24, 120 + (z - 120) / 2);
            this.at(B, this.kit.cyl(0.05, 0.05, 240 * M, 8), Mt.rust, o.x + 40 + 120, o.y + dy * 24, z, Math.PI / 2, 0, Math.PI / 2);
          }
          // Gauges and the fire door.
          for (let k = 0; k < 2; k++) {
            this.at(B, this.kit.cyl(0.08, 0.08, 0.03, 14), Mt.brass, o.x + o.r + 2, o.y - 14 + k * 28, 112, Math.PI / 2, 0, Math.PI / 2);
            this.at(B, this.kit.cyl(0.07, 0.07, 0.032, 14), Mt.porcelain, o.x + o.r + 2.4, o.y - 14 + k * 28, 112, Math.PI / 2, 0, Math.PI / 2);
          }
          // Rivets round every band, a wheel valve and flanges on each pipe, strap hinges on the fire door.
          const rivet = new THREE.SphereGeometry(0.014, 5, 4), vred = this.col(0x8a2a20, 0.6, 0.3);
          for (let k = 0; k < 4; k++) for (let j = 0; j < 20; j++) { const a = (j / 20) * TAU; this.at(B, rivet, Mt.iron, o.x + Math.cos(a) * (o.r + 0.7), o.y + Math.sin(a) * (o.r + 0.7), 27 + k * 34); }
          for (const dy of [-1, 1]) {
            const px = o.x + 40, py = o.y + dy * 24;
            for (const z of [84, 124]) this.at(B, this.kit.cyl(0.08, 0.08, 0.03, 12), Mt.rust, px, py, z);
            this.at(B, this.kit.cyl(0.01, 0.01, 0.2, 6), Mt.iron, px + 4, py, 104, 0, 0, Math.PI / 2);
            this.at(B, new THREE.TorusGeometry(0.09, 0.011, 5, 16), vred, px + 8, py, 104, Math.PI / 2);
            this.at(B, this.kit.cyl(0.006, 0.006, 0.18, 5), vred, px + 8, py, 104);
            this.at(B, this.kit.cyl(0.006, 0.006, 0.18, 5), vred, px + 8, py, 104, 0, Math.PI / 2);
          }
          for (const z of [34, 50]) this.cube(B, Mt.rust, o.x - o.r - 4.2, o.y - 4, z, 0.6, 24, 2);
          this.cube(B, Mt.iron, o.x - o.r - 4.6, o.y + 10, 40, 1.4, 2, 8);
          this.cube(B, Mt.iron, o.x - o.r, o.y, 30, 8, 30, 26);
        }
        if (lab === 'switchboard') {
          const F = this.frame(o.x, o.y, s < 0 ? -Math.PI / 2 : Math.PI / 2);
          // Faces away from the wall it is fixed to (the stair wall to the east of the boiler room).
          F.box(this.col(0x3a3a34, 0.55, 0.3), 0, 0, 20, 66, 14, 100);
          for (let row = 0; row < 3; row++) for (let k = 0; k < 6; k++) {
            F.box(Mt.porcelain, -25 + k * 10, -7.5, 92 - row * 22, 6, 1, 12);
            F.box(Mt.black, -25 + k * 10, -8.2, 94 - row * 22 + (k % 3 === 0 ? -4 : 0), 2, 1.5, 4);
          }
          F.box(this.col(0xc82020, 0.5), 26, -8, 50, 8, 2, 14); // the big red lever: down
          // A torn-out cable hanging down, its end the source of the sparks.
          const [px, py] = F.P(-20, -14);
          this.cable(px * M, 120 * M, py * M, 1.3, RH.rng(4));
          this.sparkAt.push([px, py, 120 - 52]);
          this.picture(B, this.canvasMat(signCanvas('DANGER  415 V', '#f0c020', '#1a1a1a', { w: 384, h: 96, size: 46 })), ...F.P(0, -7.6), 124, 134, 40, s < 0 ? -Math.PI / 2 + Math.PI : Math.PI / 2 + Math.PI);
        }
        if (lab === 'shelf') this.shelving(o, true);
        if (lab === 'cratestack') {
          // Crates of marquee letters, one burst open: the big red plastic letters spill out.
          const b = o.bbox, r = RH.rng(9);
          for (let i = 0; i < 6; i++) {
            const bx = b[0] + 26 + (i % 3) * 25, by = (b[1] + b[3]) / 2, bz = Math.floor(i / 3) * 66;
            this.cube(B, Mt.card, bx, by + (r() - 0.5) * 6, bz, 30, 56, 64, (r() - 0.5) * 0.1);
          }
          this.marqueeLetters(o.x + 10, o.y + 50, 'MAJESTC', 15);
        }
        if (o.kind === 'car' && lab === 'forklift') this.forklift(o);
      }
      // Loading bay: a roller shutter on the north wall, jammed a foot off the floor: daylight under it.
      for (const d of this.arena.decor) {
        if (d.kind !== 'shutter') continue;
        const w = 200, x = d.x, y = d.y + 9;
        const F = this.frame(x, y, 0);
        F.box(this.col(0x6a6e6a, 0.5, 0.5), 0, 0, 26, w, 3, 200);
        for (let k = 0; k < 40; k++) F.box(this.col(0x4a4e4a, 0.5, 0.5), 0, 1.6, 26 + k * 5, w, 0.5, 1);
        F.box(Mt.steel, -w / 2 - 4, 1, 0, 6, 6, 230);
        F.box(Mt.steel, w / 2 + 4, 1, 0, 6, 6, 230);
        F.box(Mt.iron, 0, 6, 226, w + 20, 18, 14);
        F.geo(new THREE.PlaneGeometry(w * M, 26 * M), this.basic(0xf4f0e8, { fog: false }), 0, 0.2, 13, 0, 0, 0, G);
        this.bayGap = [x, y];
      }
      // The film vault: a sign on its door, cans stacked on the floor too.
      this.reels(-1300, -900, 0, 7, 51);
      this.reels(-1500, -880, 0, 5, 52);
    }
    shelving(o, cans) {
      const THREE = this.THREE, Mt = this.M, b = o.bbox, w = b[2] - b[0], d = b[3] - b[1], h = o.height;
      const alongX = w > d, len = alongX ? w : d, dep = alongX ? d : w, a = alongX ? 0 : Math.PI / 2;
      const F = this.frame(o.x, o.y, a), r = RH.rng(Math.round(o.x * 3 + o.y));
      for (const e of [-1, 1]) for (const f of [-1, 1]) F.box(Mt.steel, e * (len / 2 - 2), f * (dep / 2 - 2), 0, 3, 3, h);
      const levels = Math.round(h / 32);
      const can = this.kit.cyl(0.19, 0.19, 0.04, 16), tin = this.col(0x8a8a86, 0.4, 0.7), red = this.col(0x8a3a2a, 0.5, 0.5);
      for (let l = 0; l < levels; l++) {
        const z = 4 + l * (h - 8) / Math.max(1, levels - 1);
        F.box(Mt.steel, 0, 0, z, len, dep, 1.2);
        if (!cans) continue;
        // Film cans stacked in towers along the shelf, some towers fallen.
        for (let x = -len / 2 + 12; x < len / 2 - 10; x += 18) {
          if (r() < 0.2) continue;
          const n = 1 + Math.floor(r() * 5);
          for (let k = 0; k < n; k++) F.geo(can, r() < 0.15 ? red : tin, x + (r() - 0.5) * 2, (r() - 0.5) * 4, z + 1.2 + k * 1.7, 0, (r() - 0.5) * 0.06);
          if (l === 0 && r() < 0.25) F.geo(can, tin, x + 8 + (r() - 0.5) * 6, dep / 2 + 10 + r() * 8, 0.8, r() * 3);
        }
      }
    }
    marqueeLetters(x, y, word, seed) {
      const THREE = this.THREE, r = RH.rng(seed), red = this.col(0xb82020, 0.5), B = this.B;
      [...word].forEach((ch, i) => {
        const c = canvas(64, 64), g = c.getContext('2d');
        g.font = "900 60px Impact, 'Arial Narrow', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#fff'; g.fillText(ch, 32, 34);
        const shape = new THREE.Shape(); // simple: a slab with the letter painted on
        const mat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), color: 0xc82020, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5 });
        mat.map.colorSpace = THREE.SRGBColorSpace;
        const a = r() * 3, lx = x + (r() - 0.5) * 90, ly = y + (r() - 0.5) * 60;
        this.at(B, new THREE.PlaneGeometry(0.55, 0.55), mat, lx, ly, this.floorAt(lx, ly) + 0.15 + i * 0.06, a, -Math.PI / 2);
      });
    }
    forklift(o) {
      // A counterbalance truck left where it stopped: paint chipped to rust, a pallet still on the forks.
      const THREE = this.THREE, Mt = this.M, F = this.frame(o.x, o.y, 0.6);
      const yel = this.col(0xb8901c, 0.6, 0.15), dark = this.col(0x2a2826, 0.6, 0.4), rub = this.col(0x161514, 0.9);
      F.geo(this.slab(1.3, 1.6, 0.36, 0.12), yel, 0, 4, 12);
      F.geo(this.slab(1.36, 0.46, 0.66, 0.2), yel, 0, 34, 12);          // counterweight, rounded at the back
      F.geo(this.slab(1.1, 0.7, 0.05, 0.08), dark, 0, 6, 26.5);          // floor plate
      F.geo(this.slab(1.2, 1.0, 0.2, 0.1), yel, 0, 16, 26);              // engine hood
      // Seat (padded, split), steering column and wheel.
      F.geo(this.slab(0.5, 0.44, 0.1, 0.06), this.col(0x1e1c1a, 0.7), 0, 18, 34);
      F.box(this.col(0x1e1c1a, 0.7), 0, 27, 37, 20, 4, 18);
      F.geo(this.kit.cyl(0.025, 0.025, 0.5, 8), dark, 0, -10, 40, 0, 0.5);
      F.geo(new THREE.TorusGeometry(0.15, 0.015, 6, 20), rub, 0, -6, 48, 0, -1.0);
      // Overhead guard: four tube posts and a slatted roof.
      for (const [ex, ey] of [[-22, -16], [22, -16], [-22, 30], [22, 30]]) F.geo(this.kit.cyl(0.025, 0.025, 2.1, 8), dark, ex, ey, 64, 0, ey < 0 ? -0.08 : 0);
      for (let k = 0; k < 7; k++) F.box(dark, 0, -18 + k * 8, 106, 48, 2, 2);
      for (const e of [-1, 1]) F.box(dark, e * 22, 7, 105, 3, 52, 3);
      // Mast: two channels, cross bars, the carriage and forks, the chains.
      for (const e of [-1, 1]) { F.box(dark, e * 18, -34, 2, 4, 6, 128); F.box(dark, e * 13, -37, 2, 3, 4, 120); }
      for (const z of [30, 80, 128]) F.box(dark, 0, -34, z, 40, 4, 3);
      F.box(dark, 0, -40, 6, 36, 3, 24);
      for (const e of [-1, 1]) { F.box(Mt.steel, e * 12, -41, 2, 7, 3, 26); F.box(Mt.steel, e * 12, -62, 2, 7, 44, 2); }
      for (const e of [-1, 1]) F.geo(this.kit.cyl(0.006, 0.006, 3, 4), Mt.iron, e * 6, -36, 60);
      // Tyres with hubs.
      for (const [ex, ey, rr] of [[-26, -22, 0.26], [26, -22, 0.26], [-26, 30, 0.22], [26, 30, 0.22]]) {
        F.geo(this.kit.cyl(rr, rr, 0.22, 18), rub, ex, ey, rr / M, 0, 0, Math.PI / 2);
        F.geo(this.kit.cyl(rr * 0.5, rr * 0.5, 0.235, 12), this.col(0x8a8a84, 0.5, 0.5), ex, ey, rr / M, 0, 0, Math.PI / 2);
      }
      // Beacon, lamps, a dented panel of rust.
      F.geo(new THREE.SphereGeometry(0.05, 10, 6, 0, TAU, 0, Math.PI / 2), this.col(0xd86010, 0.4), 18, 20, 108);
      for (const e of [-1, 1]) F.geo(this.kit.cyl(0.05, 0.05, 0.05, 10), Mt.chrome, e * 20, -18, 92, 0, Math.PI / 2);
      F.box(this.col(0x6a3a1e, 0.95), 26.2, 30, 16, 1, 30, 18);
      F.box(this.col(0x8a6a4a, 0.9), 0, -64, 4, 50, 42, 6);             // the pallet still on the forks
      for (const k of [-18, 0, 18]) F.box(this.col(0x7a5a3a, 0.9), k, -64, 0, 8, 42, 4);
    }
    calendarCanvas() {
      const c = canvas(128, 180), g = c.getContext('2d');
      g.fillStyle = '#e8e0cc'; g.fillRect(0, 0, 128, 180);
      g.fillStyle = '#8a1a1a'; g.fillRect(0, 0, 128, 70);
      g.fillStyle = '#e8e0cc'; g.font = "800 22px Georgia, serif"; g.textAlign = 'center'; g.fillText('NOVEMBER', 64, 44);
      g.fillStyle = '#2a1a10'; g.font = '11px Arial';
      for (let d = 1; d <= 30; d++) { const i = d + 2, x = 10 + (i % 7) * 17, y = 88 + Math.floor(i / 7) * 18; g.fillText(String(d), x + 6, y); if (d === 17) { g.strokeStyle = '#c02020'; g.lineWidth = 2; g.beginPath(); g.arc(x + 6, y - 4, 8, 0, TAU); g.stroke(); } }
      return c;
    }
    photoCanvas(seed) {
      const c = canvas(160, 120), g = c.getContext('2d'), r = RH.rng(seed);
      g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, 160, 120);
      g.fillStyle = '#d8ccb0'; g.fillRect(8, 8, 144, 104);
      g.fillStyle = '#8a7a64'; g.fillRect(14, 14, 132, 60);
      // The front of the house with its name lit, a crowd in front.
      g.fillStyle = '#4a3e30'; g.fillRect(30, 20, 100, 50); g.fillStyle = '#f0e8d0'; g.font = "700 12px Georgia"; g.textAlign = 'center'; g.fillText('MAJESTIC', 80, 36);
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(40,30,20,${0.5 + r() * 0.5})`; g.beginPath(); g.arc(16 + r() * 128, 70 + r() * 30, 3 + r() * 2, 0, TAU); g.fill(); }
      g.fillStyle = '#5a4a3a'; g.font = 'italic 9px Georgia'; g.fillText('Opening night', 80, 108);
      return c;
    }

    // ---------------------------------------------------------------------------------------------
    // The south rooms: restrooms (gents and ladies), the party rooms, the corridor to them.
    // ---------------------------------------------------------------------------------------------
    southRooms() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G;
      let gents = null;
      for (const d of this.arena.decor) if (d.kind === 'restroom') { if (d.theme === 'gents') gents = d.x < 0 ? -1 : 1; }
      for (const o of this.arena.statics) {
        const lab = o.label, s = o.x < 0 ? -1 : 1;
        if (lab === 'stall') {
          // A laminate partition raised off the floor on a chrome foot; between partitions a cubicle with its
          // toilet (bowl turned on a lathe, seat, cistern, flush lever), a roll holder, a door on chrome hinges.
          const lam = this.col(0xa8b4a8, 0.45), r = RH.rng(Math.round(o.x * 3));
          this.at(B, this.slab(0.1, 2.2, 1.8, 0.02), lam, o.x, o.y, 12);
          this.at(B, this.kit.cyl(0.02, 0.02, 0.3, 8), Mt.chrome, o.x, o.y - 42, 6);
          this.at(B, this.kit.cyl(0.04, 0.045, 0.03, 10), Mt.chrome, o.x, o.y - 42, 0.6);
          this.cube(B, Mt.chrome, o.x, o.y - 30, 30, 1, 2, 1.6);
          const tx = o.x + s * 36;
          if (Math.abs(tx) < 1000 && Math.abs(tx) > 680) {
            const bowl = this.bowlGeo || (this.bowlGeo = new THREE.LatheGeometry([[0.09, 0], [0.12, 0.01], [0.11, 0.06], [0.1, 0.18], [0.13, 0.3], [0.17, 0.37], [0.18, 0.4], [0.165, 0.41], [0.13, 0.385], [0.06, 0.3], [0.0, 0.29]].map(([a2, b2]) => new THREE.Vector2(a2, b2)), 20));
            this.put(B, bowl, Mt.porcelain, tx * M, 0, 968 * M, 0, 0, 0, 1, 1, 1.3);
            const seatG = this.seatGeo || (this.seatGeo = new THREE.TorusGeometry(0.15, 0.025, 6, 20));
            const up = r() < 0.4;
            if (up) this.at(B, seatG, this.col(0x1a1a1a, 0.4), tx, 984, 32, 0, -0.15, 0);
            else this.put(B, seatG, this.col(0x1a1a1a, 0.4), tx * M, 0.425, 967 * M, Math.PI / 2, 0, 0, 1, 1.25, 1);
            this.at(B, this.slab(0.44, 0.17, 0.36, 0.03), Mt.porcelain, tx, 989, 22);
            this.at(B, this.slab(0.47, 0.2, 0.03, 0.03), Mt.porcelain, tx, 989, 36.4);
            this.at(B, this.kit.box(0.07, 0.015, 0.015), Mt.chrome, tx - 7, 984.5, 33);
            this.at(B, this.kit.cyl(0.022, 0.022, 0.2, 8), Mt.chrome, tx, 984, 17, 0, 0.5);
            // The roll holder on the partition, its paper long since unwound to the floor.
            const hx = o.x + s * 3;
            this.at(B, this.kit.cyl(0.05, 0.05, 0.11, 12), this.col(0xd8d2c4, 0.95), hx + s * 3, 950, 28, 0, 0, Math.PI / 2);
            this.cube(B, Mt.chrome, hx + s * 1, 950, 30, 2, 4, 1);
            const pts = [];
            for (let i = 0; i < 6; i++) pts.push(new THREE.Vector3((hx + s * (3 + i * 3)) * M, Math.max(0.005, (26 - i * 6)) * M, (952 + i * i * 2.5) * M));
            this.put(B, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.006, 3, false), this.col(0xd8d2c4, 0.95), 0, 0, 0);
            // The headrail across the front, and the door.
            this.cube(B, Mt.chrome, tx, o.y - 44, 84, 72, 3, 2.5);
            const fate = r();
            if (fate < 0.28) this.at(B, this.kit.box(0.82, 0.035, 1.6), lam, tx + (r() - 0.5) * 20, 890, 1.2, (r() - 0.5) * 0.8);
            else {
              const hinge = o.x + s * 2, ang = (fate < 0.7 ? 0.9 : 1.6) + r() * 0.4;
              const F = this.frame(hinge, o.y - 44, -s * ang);
              F.box(lam, s * 16.5, 0, 14, 32, 1.4, 66);
              for (const z of [20, 70]) F.box(Mt.chrome, s * 0.8, 0, z, 2, 2.4, 6);
              F.box(Mt.chrome, s * 30, -1.2, 46, 2, 1, 4);
            }
          }
        }
        if (lab === 'sinks') {
          const b = o.bbox, cx = o.x, fx = s < 0 ? b[2] : b[0];
          this.cube(B, Mt.marbleWhite, cx, o.y, 30, b[2] - b[0], b[3] - b[1], 6);
          for (let k = 0; k < 3; k++) {
            const y = b[1] + 34 + k * 66;
            this.at(B, new THREE.SphereGeometry(0.16, 14, 6, 0, TAU, Math.PI / 2, Math.PI / 2), Mt.porcelain, cx, y, 36);
            for (const e of [-1, 1]) {
              this.at(B, this.kit.cyl(0.012, 0.016, 0.09, 8), Mt.chrome, cx + s * 11, y + e * 6, 38);
              this.pipe(B, Mt.chrome, [[cx + s * 11, y + e * 6, 39.5], [cx + s * 10, y + e * 6, 42], [cx + s * 7, y + e * 6, 41.5], [cx + s * 6.4, y + e * 6, 40]], 0.007, 6);
              this.at(B, this.kit.box(0.05, 0.008, 0.012), Mt.chrome, cx + s * 11, y + e * 6, 40.6, e * 0.7);
            }
            // The waste and its trap under the slab.
            this.pipe(B, Mt.chrome, [[cx, y, 30], [cx, y, 22], [cx + s * 3, y, 19], [cx + s * 6, y, 22], [cx + s * 14, y, 23]], 0.016, 8);
            // Mirror over each basin: silvering gone patchy, one smashed (shards in the basin).
            const mir = this.mirrorMat || (this.mirrorMat = this.canvasMat(this.mirrorCanvas(), { rough: 0.12, metal: 0.25 }));
            this.picture(B, k === 1 ? Mt.soot : mir, cx + s * 15.5, y, 60, 120, 50, s < 0 ? -Math.PI / 2 : Math.PI / 2);
            this.cube(B, Mt.chrome, cx + s * 13, y, 58, 4, 54, 2);
          }
          // Hand dryer hanging off by its cable, paper towels drifting.
          this.at(B, this.kit.box(0.28, 0.24, 0.16), Mt.chrome, cx + s * 10, b[3] + 20, 52, 0.3, 0.4, 0);
        }
        if (o.kind === 'table') {
          this.at(B, this.kit.cyl(o.r * M, o.r * M, 0.04, 20), Mt.woodWhite, o.x, o.y, 29);
          this.at(B, this.kit.cyl(0.04, 0.04, 0.72, 8), Mt.chrome, o.x, o.y, 14.5);
          this.at(B, this.kit.cyl(0.25, 0.3, 0.03, 14), Mt.chrome, o.x, o.y, 0.6);
          // A paper tablecloth, plates, a party hat.
          this.at(B, this.kit.cyl(o.r * M + 0.04, o.r * M + 0.06, 0.06, 20, 1, true), this.col(s < 0 ? 0xe8a0c0 : 0x3a2a3a, 0.9, 0, { side: THREE.DoubleSide }), o.x, o.y, 28);
          for (let k = 0; k < 4; k++) this.at(B, this.kit.cyl(0.1, 0.1, 0.01, 12), Mt.paper, o.x + Math.cos(k * 1.57) * 22, o.y + Math.sin(k * 1.57) * 22, 31);
          this.at(B, new THREE.ConeGeometry(0.06, 0.18, 10), this.col(s < 0 ? 0x30a0e0 : 0xe07a20, 0.7), o.x + 6, o.y - 4, 35);
          for (let k = 0; k < 4; k++) this.chair(o.x + Math.cos(k * 1.57 + 0.4) * 52, o.y + Math.sin(k * 1.57 + 0.4) * 52, 0, -k * 1.57 - 0.4 + Math.PI / 2, k === 2);
        }
        if (lab === 'buffet') {
          this.cube(B, Mt.woodWhite, o.x, o.y, 0, 40, 150, 34);
          this.cube(B, this.col(s < 0 ? 0xe8c0d0 : 0x2a1a2a, 0.9), o.x, o.y, 34, 44, 154, 2);
          // The cake: three tiers, collapsed, grey with age.
          this.at(B, this.kit.cyl(0.3, 0.3, 0.2, 18), this.col(0xb8b0a0, 0.95), o.x, o.y + 20, 40);
          this.at(B, this.kit.cyl(0.2, 0.22, 0.16, 16), this.col(0xa8a090, 0.95), o.x + 2, o.y + 20, 47, 0, 0.15);
          // On a stemmed stand, piped round each tier, a knife left in it.
          this.at(B, this.lathe([[0.1, 0], [0.11, 0.01], [0.03, 0.03], [0.03, 0.08], [0.34, 0.1], [0.34, 0.11]], 20), Mt.porcelain, o.x, o.y + 20, 36);
          for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; this.at(B, new THREE.SphereGeometry(0.022, 6, 5), this.col(0xc8c0b0, 0.9), o.x + Math.cos(a) * 11.6, o.y + 20 + Math.sin(a) * 11.6, 44.2); }
          this.at(B, this.kit.box(0.02, 0.004, 0.26), Mt.chrome, o.x - 8, o.y + 14, 46, 0.7, 0.5);
          for (let k = 0; k < 6; k++) this.at(B, this.kit.cyl(0.01, 0.01, 0.1, 5), this.col([0xe02020, 0x2060e0, 0xe0c020][k % 3], 0.6), o.x + Math.cos(k) * 6, o.y + 20 + Math.sin(k) * 6, 52, (k - 3) * 0.2);
          for (let k = 0; k < 5; k++) this.at(B, this.kit.cyl(0.04, 0.03, 0.1, 10), this.col(0xc02020, 0.4), o.x, o.y - 60 + k * 14, 38);
        }
        if (lab === 'chairs') {
          for (let k = 0; k < 7; k++) {
            const F = this.frame(o.x, o.y, k * 0.05);
            F.box(Mt.chrome, 0, 0, k * 10, 36, 36, 1);
            F.box(this.col(0x8a2030, 0.8), 0, 0, k * 10 + 1, 34, 34, 2);
            F.box(this.col(0x8a2030, 0.8), 0, -17, k * 10 + 1, 34, 2, 14);
          }
          this.chair(o.x + 30, o.y + 60, 0, 1.2, true);
        }
      }
      // Gents: urinals on the south wall; ladies: a powder counter with a long mirror and a chaise.
      for (const d of this.arena.decor) {
        if (d.kind !== 'restroom') continue;
        const s = d.x < 0 ? -1 : 1;
        const sign = this.canvasMat(signCanvas(d.theme === 'gents' ? 'GENTLEMEN' : 'LADIES', '#1a0c08', '#e8c070', { w: 384, h: 96, font: "700 50px Georgia, serif" }));
        this.picture(B, sign, s * 850, 519.5, 104, 118, 70, Math.PI);
        // The cleaner's last round: a yellow caution board fallen flat, the mop dropped beside it.
        const J = this.frame(d.x + s * 20, d.y - 60, 0.7), yel = this.col(0xd8b020, 0.6);
        J.box(yel, 0, 0, 0.3, 12, 26, 0.8);
        J.box(yel, 3, 2, 1.1, 12, 26, 0.8);
        J.geo(this.kit.cyl(0.012, 0.012, 1.3, 6), Mt.woodMid, 24, 0, 1, 0.2, Math.PI / 2);
        J.box(this.col(0x9a968a, 0.95), 22, 30, 0.2, 12, 10, 1.6);
        if (d.theme === 'gents') {
          // Wall-hung urinals: a rounded porcelain hood, a lip, the chrome flush pipe and its valve, a drain;
          // slate screens between, one cracked off and leaning.
          const hood = this.urinalGeo || (this.urinalGeo = (() => { const g = new THREE.CylinderGeometry(0.17, 0.13, 0.95, 16, 3, false, -Math.PI / 2, Math.PI); g.scale(1, 1, 0.9); return g; })());
          const face = s < 0 ? -Math.PI / 2 : Math.PI / 2;
          for (let k = 0; k < 3; k++) {
            const y = 600 + k * 50, F = this.frame(s * 560, y, face);
            F.geo(hood, Mt.porcelain, 0, 0, 44);
            F.geo(this.kit.box(0.36, 0.03, 0.1), Mt.porcelain, 0, -1.5, 25);
            F.geo(this.kit.cyl(0.012, 0.012, 0.6, 8), Mt.chrome, 0, -1, 70);
            F.geo(this.kit.cyl(0.03, 0.03, 0.06, 10), Mt.chrome, 0, 0, 82, 0, Math.PI / 2);
            F.geo(this.kit.cyl(0.03, 0.03, 0.01, 10), Mt.chrome, 0, 1, 27);
            if (k < 2) {
              const broken = k === 1;
              F.geo(this.kit.box(0.04, 1.0, 0.5), this.col(0x2a2e2e, 0.5), broken ? 30 : 25, broken ? -18 : -7, broken ? 22 : 50, broken ? 0.3 : 0, broken ? 0.35 : 0);
            }
          }
        } else {
          // The powder room: a marble-topped dressing counter on tapered legs under a long mirror ringed
          // with bulbs, three stools, things left on it; and a buttoned chaise with one rolled arm.
          const V = this.frame(s * 568, 650, s < 0 ? Math.PI / 2 : -Math.PI / 2);
          V.geo(this.slab(3.0, 0.5, 0.05, 0.2), Mt.marbleWhite, 0, 0, 29);
          V.geo(this.slab(2.9, 0.42, 0.14, 0.18), Mt.woodWhite, 0, -1, 23.4);
          for (const ex of [-1, 1]) for (const ey of [-1, 1]) V.geo(this.kit.cyl(0.022, 0.012, 0.59, 8), Mt.woodWhite, ex * 50, ey * 5, 11.8);
          this.picture(B, this.mirrorMat || Mt.chrome, s * 557, 650, 50, 120, 110, s < 0 ? Math.PI / 2 : -Math.PI / 2);
          V.box(Mt.gilt, 0, -11.4, 120, 122, 0.8, 6);
          for (const e of [-1, 1]) V.box(Mt.gilt, e * 58, -11.4, 50, 6, 0.8, 70);
          const pb = new THREE.SphereGeometry(0.032, 8, 6), pbm = this.col(0xe8e0c8, 0.2);
          for (let k = 0; k < 9; k++) if (k !== 6) V.geo(pb, pbm, -56 + k * 14, -10.2, 123);
          for (const e of [-1, 1]) for (let k = 0; k < 5; k++) if (!(e > 0 && k === 1)) V.geo(pb, pbm, e * 58, -10.2, 56 + k * 13.5);
          const pink = this.col(0xa86a7a, 0.9);
          for (const [lx, ly, tip] of [[-40, 18, 0], [0, 22, 0], [42, 30, 1]]) {
            if (tip) { V.geo(this.kit.cyl(0.15, 0.15, 0.09, 16), pink, lx, ly, 6, 0.4, Math.PI / 2 - 0.1); V.geo(this.kit.cyl(0.025, 0.025, 0.4, 8), Mt.brass, lx + 6, ly + 5, 3, 0.4, Math.PI / 2); continue; }
            V.geo(this.lathe([[0.14, 0], [0.14, 0.015], [0.03, 0.04], [0.025, 0.36], [0.06, 0.4]], 14), Mt.brass, lx, ly, 0);
            V.geo(this.lathe([[0.12, 0], [0.16, 0.02], [0.16, 0.07], [0.13, 0.1], [0, 0.11]], 16), pink, lx, ly, 16);
          }
          // Scent bottles, a powder bowl with its puff, a hairbrush, a lipstick left open.
          for (const [lx, c] of [[-44, 0x8a6a9a], [-36, 0xb89a5a], [-30, 0x6a9a9a]]) {
            V.geo(this.kit.cyl(0.022, 0.03, 0.08, 8), this.col(c, 0.15), lx, -4, 32.6);
            V.geo(new THREE.SphereGeometry(0.016, 8, 6), Mt.brass, lx, -4, 34.8);
          }
          V.geo(this.kit.cyl(0.05, 0.04, 0.035, 14), Mt.porcelain, 10, -2, 31.7);
          V.geo(new THREE.SphereGeometry(0.04, 10, 6, 0, TAU, 0, Math.PI / 2), this.col(0xe0b8c0, 1), 10, -2, 32);
          V.geo(this.kit.box(0.2, 0.02, 0.05), Mt.woodDark, 30, 2, 31.4, 0.5);
          V.geo(this.kit.cyl(0.008, 0.008, 0.06, 8), Mt.brass, 20, 4, 31.3, 0.8, Math.PI / 2);
          const F = this.frame(s * 830, 600, 0.3);
          F.geo(this.slab(2.25, 0.75, 0.2, 0.2), Mt.velvet, 0, 0, 7);
          F.geo(this.kit.cyl(0.14, 0.14, 0.75, 14), Mt.velvet, -40, 0, 22, 0, Math.PI / 2);
          F.geo(this.slab(1.3, 0.14, 0.34, 0.07), Mt.velvet, -18, 12, 15);
          const foot = this.lathe([[0.03, 0], [0.04, 0.03], [0.02, 0.08], [0.045, 0.16], [0.05, 0.18]], 10);
          for (const ex of [-1, 1]) for (const ey of [-1, 1]) F.geo(foot, Mt.woodDark, ex * 38, ey * 10, 0);
          for (let k = 0; k < 6; k++) F.geo(new THREE.SphereGeometry(0.015, 6, 5), Mt.brass, -26 + k * 12, -4 + (k % 2) * 8, 15);
        }
      }
      // The party themes: a birthday that never ended (west), a horror all-nighter (east).
      for (const d of this.arena.decor) {
        if (d.kind !== 'party') continue;
        const s = d.x < 0 ? -1 : 1;
        if (d.theme === 'birthday') {
          const ban = this.canvasMat(this.bannerCanvas('HAPPY BIRTHDAY', ['#e83a5a', '#f0c030', '#30a0e0', '#40c070']), { side: true, alphaTest: 0.4, transparent: true });
          this.picture(B, ban, d.x, 536 + 4, 150, 186, 360, 0);
          // Balloons: shrivelled on the floor, a cluster still tied to a chair (gone soft, hanging low on
          // their strings), one stuck against the ceiling all these years.
          const r = RH.rng(8), BAL = [0xc84a5a, 0xd8b040, 0x3a8ac0, 0x4aa070, 0xc8a0c0];
          const ball = new THREE.SphereGeometry(0.13, 12, 10);
          for (let k = 0; k < 10; k++) this.put(B, ball, this.col(BAL[k % 5], 0.35), (d.x + (r() - 0.5) * 360) * M, 0.03, (d.y + (r() - 0.5) * 300) * M, r(), r(), r(), 0.8, 0.28, 0.7);
          const kx = d.x - 120 * s, ky = d.y + 60;
          for (let k = 0; k < 5; k++) {
            const bx = kx + (r() - 0.5) * 24, by = ky + (r() - 0.5) * 24, bz = 70 + r() * 30;
            this.put(B, ball, this.col(BAL[k], 0.35), bx * M, bz * M, by * M, 0, 0, 0, 0.92, 1.05, 0.92);
            this.put(B, new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(bx * M, (bz - 5) * M, by * M), new THREE.Vector3(kx * M, 0.8, ky * M)), 1, 0.003, 3, false), this.col(0xd8d0c0, 0.8), 0, 0, 0);
          }
          this.at(B, ball, this.col(BAL[2], 0.3), d.x + 80 * s, d.y - 40, this.ceilingAt(d.x, d.y) - 6);
          // Crepe streamers sagging from the corners to the middle of the ceiling.
          const top = this.ceilingAt(d.x, d.y) - 2;
          for (const [ex, ey, c] of [[-1, -1, 0xd85a7a], [1, -1, 0xe8c040], [-1, 1, 0x4a9ad0], [1, 1, 0x5ab07a]]) {
            const pts = [];
            for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3((d.x + ex * 220 * (1 - t)) * M, (top - Math.sin(t * Math.PI) * 46 - (i === 8 ? 0 : 0)) * M, (d.y + ey * 180 * (1 - t)) * M)); }
            this.put(B, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.025, 2, false), this.col(c, 0.85, 0, { side: THREE.DoubleSide }), 0, 0, 0, 0, 0, 0, 1, 1, 1);
          }
          // Presents never opened, stacked by the buffet; their ribbons faded.
          const pr = [[0, 0, 26, 20, 18, 0xa86a8a], [22, 4, 18, 18, 14, 0x6a8ab0], [8, 2, 16, 14, 12, 0xc8b060], [-18, -10, 20, 16, 16, 0x7aa088]];
          for (const [lx, ly, w, dd, h, c] of pr) {
            const px = d.x + 200 * s + lx, py = d.y - 60 + ly, z0 = lx === 8 ? 18 : 0;
            this.cube(B, this.col(c, 0.85), px, py, z0, w, dd, h, 0.2);
            this.cube(B, this.col(0xe8e0d0, 0.7), px, py, z0 + 0.2, 2, dd + 0.4, h + 0.3, 0.2);
            this.cube(B, this.col(0xe8e0d0, 0.7), px, py, z0 + 0.2, w + 0.4, 2, h + 0.3, 0.2);
            for (const e of [-1, 1]) this.at(B, new THREE.TorusGeometry(0.035, 0.008, 5, 10), this.col(0xe8e0d0, 0.7), px + e * 1.4, py, z0 + h + 1.4, 0.2 + e * 0.5, 0, e * 0.5);
          }
          // Drawings the children did that afternoon, taped along the wall.
          for (let k = 0; k < 6; k++) this.picture(B, this.canvasMat(this.drawingCanvas(k)), d.x - 150 + k * 60, 536 + 2, 96 + (k % 2) * 6, 128 + (k % 2) * 6, 24, 0);
        } else {
          const ban = this.canvasMat(this.bannerCanvas('________________', ['#1a1a1a', '#e07a20']), { side: true, alphaTest: 0.4, transparent: true });
          this.picture(B, ban, d.x, 536 + 4, 150, 186, 360, 0);
          // Jack-o'-lanterns, long rotted to husks, and a cardboard coffin.
          for (let k = 0; k < 3; k++) {
            // Ribbed, a dried stalk, the grin and the eyes cut through to the dark; each sagged its own way.
            const pk = new THREE.SphereGeometry(0.17, 24, 12), pv = pk.attributes.position, sq = 0.78 - k * 0.1;
            for (let i = 0; i < pv.count; i++) { const x = pv.getX(i), z = pv.getZ(i), q = 1 - 0.07 * Math.abs(Math.sin(Math.atan2(z, x) * 5)); pv.setXYZ(i, x * q, pv.getY(i) * sq, z * q); }
            pk.computeVertexNormals();
            const kx = d.x - 260 * s + k * 40 * s, kz = 31.6 + 6.8 * sq;
            this.at(B, pk, this.col(0x6a3a1a, 0.9), kx, 900, kz, k * 0.4);
            this.at(B, this.kit.cyl(0.012, 0.022, 0.07, 6), this.col(0x3a3020, 0.95), kx, 900, kz + 6.8 * sq + 1, 0, 0.3);
            for (const e of [-1, 1]) this.at(B, this.kit.box(0.04, 0.04, 0.02), Mt.soot, kx + e * 2.4, 900 - 6, kz + 1.6, 0, 0, Math.PI / 4);
            this.cube(B, Mt.soot, kx, 900 - 6.2, kz - 2.6, 5.4, 0.8, 1.2);
          }
          // A coffin (hexagonal, lid shoved aside), a plastic skeleton slumped against the wall, a VHS stack.
          const F = this.frame(d.x + 120 * s, d.y - 120, 0.4);
          const sh = new THREE.Shape([[-0.32, -0.95], [0.32, -0.95], [0.42, 0.5], [0.24, 0.95], [-0.24, 0.95], [-0.42, 0.5]].map(([a2, b2]) => new THREE.Vector2(a2, b2)));
          const box = new THREE.ExtrudeGeometry(sh, { depth: 0.36, bevelEnabled: false }); box.rotateX(-Math.PI / 2);
          const lid = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }); lid.rotateX(-Math.PI / 2);
          F.geo(box, this.col(0x2a1c16, 0.6), 0, 0, 0);
          F.geo(lid, this.col(0x2e1e18, 0.6), 18, 10, 6, 0.4, 0, 0.25);
          F.box(this.col(0x6a1018, 0.95), 0, 0, 13, 28, 70, 1);
          const K = this.frame(d.x + 300 * s, 520 + 16, Math.PI), bone = this.col(0xd8d0b8, 0.6);
          K.geo(new THREE.SphereGeometry(0.09, 10, 8), bone, 0, 4, 52); K.geo(this.kit.box(0.08, 0.05, 0.05), bone, 0, 6, 47);
          K.geo(this.kit.cyl(0.025, 0.025, 0.5, 6), bone, 0, 4, 32, 0, 0.25);
          for (let k = 0; k < 5; k++) K.geo(new THREE.TorusGeometry(0.1 - k * 0.006, 0.01, 4, 12, Math.PI), bone, 0, 3, 42 - k * 3.4, 0, 0.25);
          for (const e of [-1, 1]) { K.geo(this.kit.cyl(0.018, 0.016, 0.6, 6), bone, e * 8, -6, 6, 0, 1.4, e * 0.2); K.geo(this.kit.cyl(0.016, 0.014, 0.55, 6), bone, e * 12, 2, 30, 0, 0.3, e * 0.5); }
          for (let k = 0; k < 7; k++) this.cube(B, this.col(k % 3 ? 0x1a1a1a : 0x2a2a3a, 0.5), d.x - 200 * s, 880, k * 2.6, 19, 10.4, 2.5, k * 0.12);
        }
      }
    }
    mirrorCanvas() {
      // Old silvering: a pale grey-gold sheen gone to foxing, black where the backing has lifted.
      const c = canvas(256, 256), g = c.getContext('2d'), nz = makeNoise(4);
      g.fillStyle = '#b8b8ac'; g.fillRect(0, 0, 256, 256);
      return grade(c, (x, y, col) => {
        const f = nz.fbm(x / 64, y / 64, 4, 4), d = nz.noise(x * 0.4, y * 0.4, 256);
        let k = 0.85 + (y / 256) * 0.2 + (f - 0.5) * 0.2;
        if (f > 0.62) k *= 0.35 + (1 - Math.min(1, (f - 0.62) * 6)) * 0.4;
        if (d > 0.86) k *= 0.6;
        col[0] *= k; col[1] *= k * 0.98; col[2] *= k * 0.9;
      }).map;
    }
    drawingCanvas(k) {
      // Crayon on sugar paper: a house, a sun, a stick family, a balloon, curling at the corners.
      const c = canvas(128, 160), g = c.getContext('2d'), r = RH.rng(900 + k);
      g.fillStyle = ['#e8dcc0', '#d8e0e8', '#e8d0d8', '#e0e4c8'][k % 4]; g.fillRect(0, 0, 128, 160);
      g.lineWidth = 3; g.lineCap = 'round';
      const col = () => ['#c83a3a', '#2a6ac0', '#e0a020', '#3a9a4a', '#8a3aa0'][Math.floor(r() * 5)];
      g.strokeStyle = '#e0a020'; g.beginPath(); g.arc(100, 26, 12, 0, TAU); g.stroke();
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.moveTo(100 + Math.cos(a) * 16, 26 + Math.sin(a) * 16); g.lineTo(100 + Math.cos(a) * 24, 26 + Math.sin(a) * 24); g.stroke(); }
      if (k % 2) { g.strokeStyle = col(); g.strokeRect(20, 80, 50, 46); g.beginPath(); g.moveTo(14, 82); g.lineTo(45, 52); g.lineTo(76, 82); g.stroke(); }
      for (let p = 0; p < 2 + (k % 3); p++) {
        const x = 30 + p * 26 + (k % 2) * 30, y = 120; g.strokeStyle = col();
        g.beginPath(); g.arc(x, y - 22, 6, 0, TAU); g.moveTo(x, y - 16); g.lineTo(x, y); g.lineTo(x - 6, y + 14); g.moveTo(x, y); g.lineTo(x + 6, y + 14); g.moveTo(x - 9, y - 10); g.lineTo(x + 9, y - 10); g.stroke();
      }
      g.strokeStyle = '#2a2a2a'; g.lineWidth = 1; g.beginPath(); g.moveTo(60, 70); g.lineTo(62, 40); g.stroke();
      g.fillStyle = col(); g.beginPath(); g.ellipse(62, 32, 9, 11, 0, 0, TAU); g.fill();
      g.fillStyle = '#2a2a2a'; g.font = '700 14px sans-serif'; g.fillText(['SAMMY', 'MUM', 'ME', 'PARTY', '9!', 'CAKE'][k], 10, 150);
      g.fillStyle = 'rgba(220,220,200,.7)'; g.fillRect(50, 0, 28, 8);
      return grade(c, (x, y, cc) => { const f = 0.8 + (Math.sin(x * 0.3 + y * 0.2) * 0.02) + (y / 160) * 0.12; cc[0] *= f; cc[1] *= f * 0.97; cc[2] *= f * 0.9; }).map;
    }
    bannerCanvas(text, cols) {
      const c = canvas(1024, 112), g = c.getContext('2d');
      const n = text.length, w = 1024 / n;
      [...text].forEach((ch, i) => {

        const x = i * w, sag = Math.sin((i / n) * Math.PI) * 14;
        g.fillStyle = cols[i % cols.length];
        g.beginPath(); g.moveTo(x + 2, 6 + sag); g.lineTo(x + w - 2, 6 + sag); g.lineTo(x + w / 2, 104 + sag * 0.5); g.closePath(); g.fill();
        if (ch === ' ' || ch === '_') return;
        g.fillStyle = '#fff'; g.font = `900 ${Math.round(w * 0.9)}px Impact, 'Arial Narrow', sans-serif`; g.textAlign = 'center';
        g.fillText(ch, x + w / 2, 50 + sag);
      });
      g.strokeStyle = '#ddd'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= 1024; x += 8) g.lineTo(x, 6 + Math.sin((x / 1024) * Math.PI) * 14); g.stroke();
      return c;
    }

    // ---------------------------------------------------------------------------------------------
    // Things left lying about: standees, rubble, speakers, bins, plants, trolleys, ropes, puddles,
    // cobwebs, graffiti, and the litter of the last full house.
    // ---------------------------------------------------------------------------------------------
    furnishings() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G;
      let film = 3;
      for (const o of this.arena.statics) {
        if (o.label === 'standee' && o.kind === 'standee') {
          // A cardboard standee: the poster on a board, a title header cut to shape, a strut behind.
          const F = this.frame(o.x, o.y, o.a), r = RH.rng(Math.round(o.x + o.y * 3));
          const pm = this.canvasMat(caseCanvas(900 + film++, 'bleached', 256, 384), { rough: 0.8 });
          const lean = (r() - 0.5) * 0.12;
          F.geo(this.kit.box(1.4, 2.1, 0.02), Mt.card, 0, 0, 42 + 5, 0, lean);
          F.geo(new THREE.PlaneGeometry(1.36, 2.06), pm, 0, -0.6, 47, 0, lean, 0);
          F.geo(new THREE.PlaneGeometry(1.36, 2.06), Mt.card, 0, 0.6, 47, Math.PI, -lean, 0);
          F.geo(this.kit.box(0.02, 1.6, 0.5), Mt.card, 0, 6, 32, 0, -0.35);
          F.box(Mt.card, 0, 0, 0, 56, 10, 4);
        }
        if (o.kind === 'rubble') {
          const r = RH.rng(Math.round(o.x * 7 + o.y)), R = o.r;
          // A mound (low dome) of plaster and broken lath, chunks around it.
          const mound = new THREE.IcosahedronGeometry(1, 2), mp = mound.attributes.position;
          for (let i = 0; i < mp.count; i++) { const y = mp.getY(i), k = 0.8 + Math.sin(i * 12.9898) * 0.2; mp.setXYZ(i, mp.getX(i) * k, Math.max(0, y) * k, mp.getZ(i) * k); }
          mound.computeVertexNormals();
          this.put(B, mound, this.col(0x7a7266, 1), o.x * M, 0, o.y * M, 0, r() * 3, 0, R * M, 26 * M, R * M * 0.85);
          for (let i = 0; i < 36; i++) {
            const a = r() * TAU, d = R * (0.3 + r() * 0.9), sz = 0.06 + r() * r() * 0.28;
            const z = Math.max(0, 26 * (1 - (d / R) * (d / R))) * 0.8;
            this.at(B, this.kit.box(sz, sz * 0.3, sz * 0.8), r() < 0.7 ? Mt.plasterCeil : Mt.coffer, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, z, r() * 3, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8);
          }
          for (let i = 0; i < 10; i++) {
            const lx = (r() - 0.5) * R, ly = (r() - 0.5) * R, e = (lx / R) ** 2 + (ly / (R * 0.85)) ** 2;
            this.at(B, this.kit.box(1.0 + r(), 0.025, 0.05), Mt.lath, o.x + lx, o.y + ly, 26 * 0.82 * Math.sqrt(Math.max(0, 1 - e)) + 0.6, r() * 3, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3);
          }
        }
        if (o.label === 'speaker') {
          const F = this.frame(o.x, o.y, Math.PI);
          F.box(Mt.black, 0, 0, 30, 56, 38, 140);
          for (const [z, R] of [[60, 0.26], [110, 0.26]]) {
            F.geo(this.kit.cyl(R, R * 0.7, 0.06, 18), this.col(0x2a2826, 0.9), 0, 19.5, z, 0, Math.PI / 2);
            F.geo(this.kit.cyl(0.05, 0.05, 0.07, 10), this.col(0x5a5856, 0.5), 0, 20, z, 0, Math.PI / 2);
          }
          for (const [z, R] of [[60, 0.26], [110, 0.26]]) F.geo(new THREE.TorusGeometry(R, 0.016, 6, 24), this.col(0x1a1816, 0.8), 0, 20.6, z);
          for (const ex of [-1, 1]) for (const z of [30, 167]) { F.box(Mt.steel, ex * 27, 18, z, 3, 3, 3); F.box(Mt.steel, ex * 27, -18, z, 3, 3, 3); }
          for (const ex of [-1, 1]) { F.box(Mt.soot, ex * 28.1, 0, 96, 0.4, 14, 5); F.geo(this.kit.cyl(0.008, 0.008, 0.3, 5), Mt.chrome, ex * 28.6, 0, 98.5, 0, Math.PI / 2); }
          F.box(Mt.brass, 0, 19.8, 34, 12, 0.4, 3);
          F.box(this.col(0x3a3836, 0.8), 0, 19.5, 140, 40, 1, 20);
          // The grille cloth has rotted off the lower cone.
        }
      }
      for (const d of this.arena.decor) {
        const r = RH.rng(Math.round(d.x * 3 + d.y * 7));
        if (d.kind === 'cart') {
          // A shopping trolley, a wire basket on castors.
          const F = this.frame(d.x, d.y, (d.a || 0) * Math.PI / 180);
          const wire = Mt.chrome, w = 22, l = 36;
          // Real wires: a basket that tapers to the front, its rim, chassis, castors in their forks, a child seat flap.
          const S = RH.stock(this.kit), rod = (m, p, q, R) => S.pipe(B, m, [p[0] * M, p[1] * M, p[2] * M], [q[0] * M, q[1] * M, q[2] * M], R, { flange: false });
          B.at(d.x * M, d.y * M, -((d.a || 0) * Math.PI) / 180);
          const at = (u, v, h) => { const k = 1 - (1 - u) * 0.18, dn = 28 + (1 - u) * 3; return [-l / 2 + u * (l + 3), dn + h * (58 - dn), v * (w / 2) * k * (0.86 + h * 0.14)]; };
          for (let k = 0; k <= 9; k++) { const h = k / 9; for (const v of [-1, 1]) rod(wire, at(0, v, h), at(1, v, h), k === 9 ? 0.009 : 0.0045); if (k % 9 === 0 || k < 9) { rod(wire, at(0, -1, h), at(0, 1, h), k === 9 ? 0.009 : 0.0045); rod(wire, at(1, -1, h), at(1, 1, h), k === 9 ? 0.009 : 0.0045); } }
          for (let k = 0; k <= 12; k++) { const u = k / 12; for (const v of [-1, 1]) rod(wire, at(u, v, 0), at(u, v, 1), 0.0035); rod(wire, at(u, -1, 0), at(u, 1, 0), 0.0035); }
          for (let k = 1; k < 7; k++) { const v = -1 + (k * 2) / 7; rod(wire, at(0, v, 0), at(0, v, 1), 0.0035); rod(wire, at(1, v, 0), at(1, v, 1), 0.0035); rod(wire, at(0, v, 0), at(1, v, 0), 0.0035); }
          for (const v of [-1, 1]) {
            const z = v * w * 0.42;
            rod(Mt.steel, [l / 2, 58, z], [l / 2 - 4, 8, z], 0.013); rod(Mt.steel, [l / 2 - 4, 8, z], [-l * 0.44, 8, z * 0.8], 0.013); rod(Mt.steel, [-l * 0.3, 8, z * 0.82], [-l * 0.1, 28, z * 0.9], 0.011);
            rod(Mt.steel, [l / 2, 58, z], [l / 2 + 7, 62, z], 0.012);
            for (const [x, zz] of [[l / 2 - 5, z], [-l * 0.42, z * 0.8]]) {
              B.add(S.turn([[0.018, -0.016], [0.058, -0.016], [0.062, -0.01], [0.062, 0.01], [0.058, 0.016], [0.018, 0.016]], 18), Mt.black, x * M, 0.062, zz * M, Math.PI / 2, 0, 0);
              B.add(this.kit.cyl(0.02, 0.02, 0.045, 10), Mt.chrome, x * M, 0.062, zz * M, Math.PI / 2, 0, 0);
              for (const e of [-1, 1]) B.add(this.kit.box(0.035, 0.12, 0.006), Mt.steel, x * M, 0.12, zz * M + e * 0.025);
              B.add(this.kit.box(0.05, 0.012, 0.06), Mt.steel, x * M, 0.182, zz * M);
            }
          }
          B.add(this.kit.cyl(0.017, 0.017, 0.5, 12), this.col(0xb82020, 0.5), (l / 2 + 7) * M, 62 * M, 0, Math.PI / 2, 0, 0);
          B.add(this.kit.box(0.02, 0.09, 0.2), this.col(0xb82020, 0.5), (l / 2 + 2.5) * M, 52 * M, 0, 0, 0, -0.1);
          // Somebody's belongings: a tied bag, a rolled blanket.
          B.add(S.sack(2), this.col(0x3a4a3a, 0.9), -0.12, 0.92, 0.02, 0, 0.4, 0, 0.44, 0.34, 0.34);
          B.add(this.kit.cyl(0.085, 0.085, 0.42, 16), this.col(0x7a4a3a, 1), 0.27, 0.86, 0, Math.PI / 2, 0, 0); for (const e of [-1, 1]) B.add(new THREE.TorusGeometry(0.087, 0.006, 6, 20), this.col(0xb8a888, 0.95), 0.27, 0.86, e * 0.11);
          B.at(0, 0, 0);
        }
        if (d.kind === 'ropes') {
          // Brass stanchions in a line with velvet ropes swagged between them; one post down.
          const n = 4;
          const posts = [];
          for (let k = 0; k < n; k++) {
            const x = d.x + (k - 1.5) * 60, y = d.y, down = k === 2;
            if (down) { this.at(B, this.kit.cyl(0.02, 0.02, 0.95, 8), Mt.brass, x, y + 16, 3, 1.2, Math.PI / 2); this.at(B, this.kit.cyl(0.14, 0.15, 0.03, 14), Mt.brass, x, y, 0.6, 0, 0.3, Math.PI / 2); continue; }
            this.at(B, this.lathe([[0.15, 0], [0.15, 0.015], [0.1, 0.03], [0.035, 0.06], [0.022, 0.1], [0.022, 0.82], [0.035, 0.85], [0.022, 0.88], [0.045, 0.93], [0.05, 0.97], [0.03, 1.0], [0, 1.01]], 14), Mt.brass, x, y, 0);
            posts.push([x, y]);
          }
          for (let k = 0; k < posts.length - 1; k++) {
            const [ax, ay] = posts[k], [bx, by] = posts[k + 1];
            if (bx - ax > 70) { // dangling from one post to the floor
              const pts = [new THREE.Vector3(ax * M, 37 * M, ay * M), new THREE.Vector3((ax + 20) * M, 12 * M, (ay + 6) * M), new THREE.Vector3((ax + 40) * M, 0.02, (ay + 10) * M)];
              this.put(B, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.018, 5, false), Mt.velvet, 0, 0, 0);
              continue;
            }
            const pts = [];
            for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3((ax + (bx - ax) * t) * M, (37 - Math.sin(t * Math.PI) * 9) * M, (ay + (by - ay) * t) * M)); }
            this.put(B, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.018, 5, false), Mt.velvet, 0, 0, 0);
          }
        }
        if (d.kind === 'bin') {
          this.at(B, this.kit.cyl(0.2, 0.17, 0.8, 14, 1, true), this.col(0x2a3a2a, 0.5, 0.4, { side: THREE.DoubleSide }), d.x, d.y, 16);
          // Swing-top: beaded lid with its flap, brass bands, a scuffed skirt, a painted crown plate.
          const S = RH.stock(this.kit), lidM = this.col(0x2a3a2a, 0.5, 0.4);
          this.at(B, S.turn([[0.212, 0], [0.214, 0.03], [0.205, 0.05], [0.19, 0.09], [0.15, 0.15], [0.09, 0.19], [0.03, 0.2], [0, 0.2]], 24), lidM, d.x, d.y, 31.5);
          this.at(B, S.turn([[0.205, -0.03], [0.222, -0.025], [0.222, 0.02], [0.205, 0.026]], 24), Mt.brass, d.x, d.y, 32);
          this.at(B, S.turn([[0.172, 0], [0.185, 0.005], [0.187, 0.05], [0.176, 0.056]], 24), Mt.brass, d.x, d.y, 0.2);
          this.at(B, new THREE.SphereGeometry(0.024, 12, 8), Mt.brass, d.x, d.y, 40);
          this.at(B, this.kit.box(0.2, 0.1, 0.012), Mt.brass, d.x, d.y + 7.0, 34.6, 0, -0.5);
          this.at(B, this.kit.cyl(0.085, 0.085, 0.012, 20), Mt.brass, d.x, d.y + 7.6, 19, 0, Math.PI / 2);
          for (let k = 0; k < 6; k++) this.drop(B, this.crumpleGeo(), k % 2 ? this.sheetMat() : this.col(0xb8a888, 0.95), d.x + 12 + r() * 20, d.y + (r() - 0.5) * 20, r() * 3, r() * 3, r() * 3, 1.2 + r() * 0.6);
        }
        if (d.kind === 'plant') {
          // A great urn with a palm that died in it: grey fronds drooping to the floor.
          const S = RH.stock(this.kit);
          this.at(B, S.turn([[0.22, 0], [0.22, 0.05], [0.16, 0.08], [0.13, 0.12], [0.2, 0.2], [0.29, 0.33], [0.32, 0.46], [0.3, 0.55], [0.31, 0.6], [0.27, 0.6], [0.26, 0.56]], 28), this.col(0x6a5a4a, 0.6), d.x, d.y, 0);
          this.at(B, S.turn([[0.3, 0], [0.34, 0.012], [0.345, 0.04], [0.32, 0.055], [0.27, 0.05]], 28), Mt.gilt, d.x, d.y, 23); this.at(B, new THREE.TorusGeometry(0.318, 0.012, 8, 32), Mt.gilt, d.x, d.y, 17.5, 0, Math.PI / 2);
          this.at(B, new THREE.CircleGeometry(0.27, 24), Mt.soot, d.x, d.y, 23.2, 0, -Math.PI / 2);
          for (const e of [-1, 1]) this.at(B, new THREE.TorusGeometry(0.07, 0.016, 8, 18), Mt.gilt, d.x + e * 13.2, d.y, 14);
          this.at(B, this.kit.cyl(0.03, 0.05, 1.0, 6), this.col(0x5a4a36, 0.95), d.x, d.y, 44);
          for (let k = 0; k < 7; k++) {
            const a = (k / 7) * TAU + r(), len = 0.9 + r() * 0.5, droop = 0.6 + r() * 1.2;
            const pts = [];
            for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(new THREE.Vector3(d.x * M + Math.cos(a) * len * t, (64 * M) + 0.3 * t - droop * t * t, d.y * M + Math.sin(a) * len * t)); }
            const dead = this.col(0x7a7058, 0.95, 0, { side: THREE.DoubleSide }), spine = new THREE.CatmullRomCurve3(pts);
            this.put(B, new THREE.TubeGeometry(spine, 10, 0.009, 5, false), dead, 0, 0, 0);
            // Leaflets hanging from the rib, shorter to the tip, many gone.
            const pos = [], uv = [];
            for (let i = 1; i < 22; i++) for (const e of [-1, 1]) {
              if (r() < 0.22) continue;
              const t = i / 22, q = spine.getPoint(t), n = 0.26 * Math.sin(Math.min(1, t * 1.6 + 0.2) * Math.PI * 0.62) * (0.7 + r() * 0.4), sx = -Math.sin(a) * e, sz = Math.cos(a) * e, fx = Math.cos(a), fz = Math.sin(a), sag = 0.5 + r() * 0.5;
              const tip = [q.x + (sx * 0.75 + fx * 0.6) * n, q.y - n * sag, q.z + (sz * 0.75 + fz * 0.6) * n];
              pos.push(q.x - fx * 0.013, q.y, q.z - fz * 0.013, q.x + fx * 0.013, q.y, q.z + fz * 0.013, ...tip); uv.push(0, 0, 1, 0, 0.5, 1);
            }
            const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); lg.computeVertexNormals();
            this.put(B, lg, dead, 0, 0, 0);
          }
        }
        if (d.kind === 'puddle') {
          const z = this.floorAt(d.x, d.y);
          if (!this.waterMat) {
            // Standing water: a dark glossy film, thin and soft at the edges where it meets the dry floor.
            const ac = canvas(128, 128), ag = ac.getContext('2d'), gr = ag.createRadialGradient(64, 64, 10, 64, 64, 64);
            gr.addColorStop(0, '#fff'); gr.addColorStop(0.62, '#ddd'); gr.addColorStop(1, '#000');
            ag.fillStyle = gr; ag.fillRect(0, 0, 128, 128);
            this.waterMat = new THREE.MeshStandardMaterial({ color: 0x07090a, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.85, alphaMap: new THREE.CanvasTexture(ac), envMapIntensity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
          }
          const water = this.waterMat;
          const g = new THREE.CircleGeometry(d.r * M, 24), p = g.attributes.position;
          for (let i = 1; i < p.count; i++) { const k = 0.75 + r() * 0.35; p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * (0.7 + r() * 0.3)); }
          this.put(G, g, water, d.x * M, z * M + 0.006, d.y * M, -Math.PI / 2, 0, 0);
        }
      }
      // Litter from the last full house: popcorn tubs, cups, cartons in the rows and over the lobby carpet.
      this.litter();
      // Cobwebs in the high corners of the rooms.
      const web = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(this.webCanvas()), transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0x9a9a92 });
      web.map.colorSpace = THREE.SRGBColorSpace;
      const rw = RH.rng(66);
      for (const f of this.rooms) {
        for (const [cx, cy, sx, sy] of [[f.x0, f.y0, 1, 1], [f.x1, f.y0, -1, 1], [f.x0, f.y1, 1, -1], [f.x1, f.y1, -1, -1]]) {
          if (rw() < 0.45) continue;
          const h = this.ceilingAt(cx + sx * 20, cy + sy * 20), s = 0.8 + rw() * 0.9;
          const g = new THREE.BufferGeometry();
          const X = cx * M, Z = cy * M, Y = h * M - 0.02;
          g.setAttribute('position', new THREE.Float32BufferAttribute([X, Y, Z, X + sx * s, Y, Z, X, Y, Z + sy * s, X, Y, Z, X, Y - s * 0.8, Z, X + sx * s * 0.6, Y - 0.05, Z + sy * s * 0.6], 3));
          g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0.6, 0.6], 2));
          g.computeVertexNormals();
          this.put(G, g, web, 0, 0, 0);
        }
      }
      // Street work: kids and writers got in through the loading bay and the foyer boards and worked
      // their way through the back corridors. Names, a few throw-ups, wheatpastes, a stencil, stickers.
      const PI = Math.PI, H = PI / 2, sf = (x, y) => this.floorAt(x, y);
      const pieces = [
        // [kind, word, colour, x, y, a, z above the floor, width]
        ['throw', 'ORNO', 'chrome', -1450, -391.5, 0, 26, 220], ['tag', 'KASM', '#e8e4da', -1120, -391.5, 0, 76, 130], ['paste', 'WATCH', '', -850, -391.5, 0, 92, 58],
        ['throw', 'VELK', '#d23a2a', 1450, -391.5, 0, 26, 220], ['tag', 'ZEPH', '#e8e4da', 1110, -391.5, 0, 70, 130], ['paste', 'SILENCE', '', 850, -391.5, 0, 92, 58],
        ['tag', 'TYBO', '#1c1c1c', -1450, 519.5, PI, 64, 120], ['throw', 'JUBE', '#2a8a5a', -1050, 519.5, PI, 30, 200], ['stick', '', '', -778, 519.5, PI, 108, 34],
        ['tag', 'KASM', '#c8302a', 1450, 519.5, PI, 70, 120], ['throw', 'ORNO', '#e0a020', 1050, 519.5, PI, 30, 200], ['stick', '', '', 778, 519.5, PI, 112, 34],
        ['paste', 'SIT DOWN', '', -1250, 408.5, 0, 92, 58], ['bird', '', '#151515', -700, 408.5, 0, 34, 50],
        ['paste', 'WATCH', '', 1250, 408.5, 0, 96, 58], ['bird', '', '#e8e4da', 1100, 408.5, 0, 30, 50],
        ['tag', 'VELK', '#e8e4da', -636.5, -540, H, 72, 110], ['throw', 'KASM', '#7a3ab0', -759.5, -800, -H, 34, 180],
        ['tag', 'ORNO', '#151515', 636.5, -540, -H, 72, 110], ['throw', 'ZEPH', 'chrome', 759.5, -800, H, 34, 180],
        ['tag', 'JUBE', '#151515', -1595.8, -120, -H, 46, 96], ['stick', '', '', -1595.8, 60, -H, 64, 34], ['paste', 'SILENCE', '', -1595.8, 240, -H, 40, 50],
        ['throw', 'TYBO', '#2a6ab0', 1595.8, 60, H, 22, 104], ['tag', 'ZEPH', '#d23a2a', 1595.8, 240, H, 52, 96],
        ['throw', 'VELK', '#151515', -980, -988.8, 0, 66, 180], ['throw', 'JUBE', '#c03070', 980, -988.8, 0, 66, 180],
        ['paste', 'SILENCE', '', -420, -263.5, 0, 104, 54], ['tag', 'TYBO', '#e8e4da', 470, -263.5, 0, 70, 110],
      ];
      pieces.forEach(([kind, word, color, x, y, a, dz, w], i) => {
        const c = streetCanvas(kind, 300 + i * 17, word, color);
        const m = this.canvasMat(c, { transparent: true, rough: kind === 'paste' ? 0.7 : 0.9 });
        m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2;
        const z0 = sf(x - Math.sin(a) * 20, y + Math.cos(a) * 20) + dz;
        this.picture(G, m, x, y, z0, z0 + w * c.height / c.width, w, a);
      });
    }
    // ---------------------------------------------------------------------------------------------
    // What is on the walls between the big pieces: the services a building needs (sockets, conduit,
    // fuse boxes, vents, extinguishers, the council's notices) and what people left (a print gone
    // crooked, a cork board, a paler patch where a frame hung). Each room gets the things it would have.
    // ---------------------------------------------------------------------------------------------
    wallDress() {
      const THREE = this.THREE, Mt = this.M, B = this.B, G = this.G, r = RH.rng(5150);
      const W = {
        corridor: { socket: 3, conduit: 2, ghost: 1, fuse: 1, vent: 2, notice: 1, smoke: 1, ext: 1, none: 3 },
        passage2: { socket: 2, conduit: 1, vent: 1, smoke: 1, ext: 1, none: 3 },
        stairs1: { socket: 1, conduit: 1, ghost: 1, vent: 1, smoke: 1, none: 3 },
        office: { socket: 3, print: 2, ghost: 2, notice: 2, vent: 1, none: 1 },
        boiler: { conduit: 3, fuse: 2, vent: 1, smoke: 1, socket: 1, ext: 1, none: 1 },
        vault: { conduit: 2, fuse: 1, vent: 1, smoke: 2, ext: 1, none: 2 },
        bay: { conduit: 3, fuse: 2, vent: 1, socket: 1, ext: 1, none: 2 },
        lobby: { ghost: 3, print: 1, socket: 2, vent: 1, none: 4 },
        party: { print: 2, ghost: 3, socket: 2, notice: 1, none: 2 },
        restroom: { tiles: 4, vent: 1, none: 2 },
        screen1: { socket: 1, vent: 1, none: 8 },
      };
      const solids = this.arena.statics.filter((o) => !o.bound && !['cwall', 'lintel', 'ledge', 'parapet'].includes(o.kind));
      const blocked = (x, y, R) => {
        for (const [ux, uy, ur] of this.used) if (Math.hypot(ux - x, uy - y) < ur + R + 6) return true;
        for (const o of solids) { const b = o.bbox; if (x > b[0] - R && x < b[2] + R && y > b[1] - R && y < b[3] + R) return true; }
        return false;
      };
      const pick = (w) => { let t = 0; for (const k in w) t += w[k]; let v = r() * t; for (const k in w) { v -= w[k]; if (v <= 0) return k; } return 'none'; };
      const plate = this.col(0xd8d2c0, 0.5), grey = this.col(0x7a7c78, 0.5, 0.4), cork = this.col(0x8a6a44, 0.95);
      const ghostMat = this.ghostMat || (this.ghostMat = (() => {
        const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
        g.fillStyle = 'rgba(255,246,224,.16)'; g.fillRect(4, 4, 56, 56);
        g.fillStyle = 'rgba(255,246,224,.08)'; g.fillRect(1, 1, 62, 62);
        gr.addColorStop(0, 'rgba(60,40,20,.18)'); gr.addColorStop(0.08, 'rgba(60,40,20,0)'); g.fillStyle = gr; g.fillRect(4, 4, 56, 56);
        const m = this.canvasMat(c, { transparent: true, rough: 0.9 }); m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; return m;
      })());
      const hazard = this.hazardMat || (this.hazardMat = (() => {
        const c = canvas(128, 112), g = c.getContext('2d');
        g.fillStyle = '#e8c020'; g.strokeStyle = '#111'; g.lineWidth = 8; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(64, 8); g.lineTo(122, 106); g.lineTo(6, 106); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#111'; g.beginPath(); g.moveTo(70, 32); g.lineTo(48, 72); g.lineTo(64, 72); g.lineTo(56, 98); g.lineTo(82, 58); g.lineTo(66, 58); g.lineTo(74, 32); g.fill();
        return this.canvasMat(c, { transparent: true, alphaTest: 0.5, rough: 0.5 });
      })());
      const smoke = this.smokeMat || (this.smokeMat = this.canvasMat(signCanvas('NO SMOKING', '#ece6d8', '#a8201c', { w: 256, h: 96, size: 40, border: '#a8201c' }), { rough: 0.5 }));
      const tileMat = this.col(0xd8d6cc, 0.35), glue = this.glueMat || (this.glueMat = (() => {
        const c = canvas(96, 64), g = c.getContext('2d');
        g.fillStyle = '#8a8270'; g.fillRect(0, 0, 96, 64);
        g.strokeStyle = 'rgba(50,44,36,.45)'; g.lineWidth = 2;
        for (let y = 3; y < 64; y += 6) { g.beginPath(); for (let x = 0; x <= 96; x += 8) g.lineTo(x, y + Math.sin(x * 0.2 + y) * 1.5); g.stroke(); }
        g.fillStyle = '#d0cec4'; for (let k = 0; k < 4; k++) g.fillRect(k * 24, 0, 1.5, 64); g.fillRect(0, 31, 96, 1.5);
        return this.canvasMat(c, { rough: 0.95 });
      })());
      let prints = 0;
      for (const f of this.faces) {
        const w = W[f.room];
        if (!w) continue;
        const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
        if (L < 80) continue;
        const ux = (f.b[0] - f.a[0]) / L, uy = (f.b[1] - f.a[1]) / L, a = Math.atan2(-f.nx, f.ny);
        for (let t = 30 + r() * 70; t < L - 30; t += 90 + r() * 160) {
          const kind = pick(w);
          if (kind === 'none') continue;
          const x = f.a[0] + ux * t, y = f.a[1] + uy * t;
          const fl = Math.max(0, this.floorAt(x + f.nx * 10, y + f.ny * 10)), lowZ = fl + (f.st.lowH || 0) / M;
          const off = f.st.panels ? 1.4 : f.st.lowH ? 0.3 : 0;
          const R = { socket: 6, conduit: 8, ghost: 32, print: 32, fuse: 18, vent: 18, notice: 42, smoke: 12, ext: 14, tiles: 16 }[kind];
          if (blocked(x + f.nx * 8, y + f.ny * 8, R)) continue;
          const F = this.frame(x, y, a);
          if (kind === 'socket') {
            const two = r() < 0.6, wd = two ? 6.8 : 3.4, z = fl + 12;
            F.box(plate, 0, off + 0.2, z, wd, 0.4, 3.4);
            for (const s of two ? [-1.7, 1.7] : [0]) { F.box(Mt.black, s - 0.6, off + 0.45, z + 1.6, 0.25, 0.1, 0.6); F.box(Mt.black, s + 0.6, off + 0.45, z + 1.6, 0.25, 0.1, 0.6); F.box(Mt.black, s, off + 0.45, z + 0.7, 0.25, 0.1, 0.6); }
            if (r() < 0.3) F.box(plate, two ? 2 : 1, off + 0.6, z + 2.2, 0.6, 0.4, 0.8);
          } else if (kind === 'conduit') {
            const z0 = fl + 44 + r() * 30, top = f.top - 1, P = F.P(0, 0.9);
            this.pipe(B, Mt.steel, [[P[0], P[1], z0 + 8], [P[0], P[1], top]], 0.01, 6);
            for (let z = z0 + 30; z < top - 10; z += 44) F.box(Mt.steel, 0, 0.5, z, 3, 1.4, 0.9);
            F.box(grey, 0, 0.6, z0, 6, 2.6, 8);
            F.box(Mt.black, 0, 2.1, z0 + 3, 1.2, 1.4, 2.2);
          } else if (kind === 'fuse') {
            if (f.top < fl + 180) continue;
            const z = fl + 104;
            F.box(grey, 0, 1, z, 28, 7, 38);
            F.box(this.col(0x5a5c5a, 0.6, 0.4), 0, 4.6, z + 1, 26.6, 0.4, 35.6);
            F.box(Mt.steel, 11, 5, z + 17, 1.2, 1.4, 4);
            F.geo(new THREE.PlaneGeometry(0.22, 0.19), hazard, 0, 5.2, z + 26);
            const P = F.P(0, 3);
            this.pipe(B, Mt.steel, [[P[0], P[1], z + 38], [P[0], P[1], f.top - 1]], 0.014, 6);
            const Q = F.P(-9, 3);
            this.pipe(B, Mt.steel, [[Q[0], Q[1], z + 38], [Q[0], Q[1], f.top - 1]], 0.01, 6);
          } else if (kind === 'vent') {
            const high = r() < 0.5 && f.top > fl + 120, z = high ? f.top - 34 : fl + 10;
            F.box(this.col(0x8a8a80, 0.6, 0.3), 0, off + 0.2, z, 30, 0.6, 16);
            F.box(Mt.black, 0, off + 0.35, z + 1.5, 26, 0.4, 13);
            for (let k = 0; k < 6; k++) F.box(this.col(0x7a7a70, 0.6, 0.3), 0, off + 0.9, z + 2.6 + k * 2, 26, 0.6, 0.8);
          } else if (kind === 'smoke') {
            if (f.top < fl + 170) continue;
            F.geo(new THREE.PlaneGeometry(0.42, 0.16), smoke, 0, off + 0.25, fl + 150);
          } else if (kind === 'ext') {
            if (fl > 0 || this.floorAt(x + f.nx * 20 + ux * 20, y + f.ny * 20 + uy * 20) > 0) continue;
            this.extinguisher(x + f.nx * off, y + f.ny * off, a);
          } else if (kind === 'ghost' || kind === 'print') {
            const z = Math.max(lowZ + 30, fl + 90 + r() * 30), wd = 28 + r() * 30, ht = wd * (0.7 + r() * 0.6);
            if (z + ht / 2 > f.top - 20) continue;
            const ly = f.st.lowH && z - ht / 2 < lowZ + 2 ? off : 0;
            if (kind === 'ghost' || prints > 10) {
              F.geo(new THREE.PlaneGeometry(wd * M, ht * M), ghostMat, 0, ly + 0.15, z, 0, 0, 0, G);
              F.geo(this.kit.cyl(0.003, 0.003, 0.03, 4), Mt.iron, 0, ly + 0.6, z + ht / 2 + 4, 0, Math.PI / 2);
            } else {
              prints++;
              const roll = (r() - 0.5) * 0.14, frm = r() < 0.5 ? Mt.woodDark : this.col(0x9a8a6a, 0.5, 0.3);
              F.geo(this.kit.box((wd + 4) * M, (ht + 4) * M, 0.022), frm, 0, ly + 0.5, z, 0, 0, roll);
              F.geo(new THREE.PlaneGeometry(wd * M, ht * M), this.canvasMat(this.printCanvas(70 + prints * 13)), 0, ly + 1.05, z, 0, 0, roll);
              F.geo(new THREE.PlaneGeometry(wd * M, ht * M), Mt.glass, 0, ly + 1.15, z, 0, 0, roll, G);
              if (r() < 0.5) F.geo(new THREE.PlaneGeometry((wd + 2) * M, (ht + 2) * M), ghostMat, (r() - 0.5) * 6, ly + 0.15, z + 3, 0, 0, 0, G);
            }
          } else if (kind === 'notice') {
            const z = fl + 100;
            if (z + 54 > f.top - 10) continue;
            F.box(cork, 0, off + 0.2, z, 76, 1.4, 52);
            for (const [lx, zz, ww, hh] of [[0, z - 1, 78, 2], [0, z + 51, 78, 2]]) F.box(Mt.woodMid, lx, off + 0.4, zz, ww, 1.6, hh);
            for (const e of [-1, 1]) F.box(Mt.woodMid, e * 38, off + 0.4, z, 2, 1.6, 53);
            const n = 3 + Math.floor(r() * 4);
            for (let k = 0; k < n; k++) {
              const lx = -28 + (k / Math.max(1, n - 1)) * 56 + (r() - 0.5) * 6, zz = z + 16 + r() * 22, rz = (r() - 0.5) * 0.3;
              F.geo(new THREE.PlaneGeometry(0.21 * 0.8, 0.297 * 0.8), this.sheetMat(), lx, off + 1.7 + k * 0.05, zz, 0, 0, rz);
              F.geo(this.kit.cyl(0.006, 0.006, 0.01, 6), this.col([0xb02020, 0x2050a0, 0xe0c020, 0xe8e8e8][k % 4], 0.4), lx, off + 2.1, zz + 4.6, 0, Math.PI / 2);
            }
          } else if (kind === 'tiles') {
            const z = fl + 22 + r() * 30;
            if (z + 12 > lowZ) continue;
            F.geo(new THREE.PlaneGeometry(0.6, 0.4), glue, 0, 0.12, z);
            for (let k = 0; k < 3 + Math.floor(r() * 3); k++) {
              const [px, py] = F.P((r() - 0.5) * 30, 5 + r() * 22), half = r() < 0.4;
              this.drop(B, this.kit.box(0.15, 0.008, half ? 0.08 : 0.15), tileMat, px, py, (r() - 0.5) * 0.2, r() * TAU, (r() - 0.5) * 0.2, 1);
            }
          }
          this.used.push([x, y, R]);
        }
      }
    }
    // A cheap framed print: a faded landscape off a print shop's rack, the mount gone yellow.
    printCanvas(seed) {
      const c = canvas(128, 160), g = c.getContext('2d'), r = RH.rng(seed);
      const pal = [['#b8b8a0', '#8a9a7a', '#5a6a4a', '#3a4a3a'], ['#c8b090', '#a08060', '#6a5a4a', '#4a3a2a'], ['#a8b8c0', '#7a8a90', '#4a5a60', '#2a3a40']][seed % 3];
      g.fillStyle = '#e0d6b8'; g.fillRect(0, 0, 128, 160);
      g.save(); g.beginPath(); g.rect(14, 14, 100, 132); g.clip();
      g.fillStyle = pal[0]; g.fillRect(14, 14, 100, 132);
      let hz = 70 + r() * 30;
      for (let k = 1; k < 4; k++) {
        g.fillStyle = pal[k]; g.beginPath(); g.moveTo(14, 160);
        for (let x = 14; x <= 114; x += 4) g.lineTo(x, hz + Math.sin(x * (0.03 + k * 0.02) + seed) * (12 - k * 2) + (r() - 0.5) * 2);
        g.lineTo(114, 160); g.fill(); hz += 18 + r() * 10;
      }
      if (r() < 0.6) { g.fillStyle = pal[3]; const tx = 30 + r() * 60, ty = hz - 30; g.fillRect(tx, ty, 2, 26); g.beginPath(); g.ellipse(tx + 1, ty, 9, 12, 0, 0, TAU); g.fill(); }
      g.restore();
      // Faded by the light from one side, foxed.
      const gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(240,230,200,.35)'); gr.addColorStop(1, 'rgba(240,230,200,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 160);
      for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(120,90,50,${0.04 + r() * 0.1})`; g.beginPath(); g.arc(r() * 128, r() * 160, 1 + r() * 4, 0, TAU); g.fill(); }
      return c;
    }
    litter() {
      // The last full house left its rubbish where it sat: striped popcorn cartons (some trodden flat, a
      // spill of corn beside a few), waxed cups with their lids and straws, cups crushed underfoot, ticket
      // stubs and screwed-up paper. Each instance is laid so its lowest point meets the floor.
      const THREE = this.THREE, r = RH.rng(404);
      const sc = canvas(128, 64), sg = sc.getContext('2d');
      sg.fillStyle = '#e4dccb'; sg.fillRect(0, 0, 128, 64);
      sg.fillStyle = '#b8302a'; for (let k = 0; k < 8; k++) sg.fillRect(k * 16, 0, 8, 64);
      sg.fillStyle = 'rgba(228,220,203,.9)'; sg.fillRect(0, 26, 128, 12);
      sg.fillStyle = '#b8302a'; for (let k = 0; k < 4; k++) { sg.beginPath(); sg.arc(16 + k * 32, 32, 4, 0, TAU); sg.fill(); }
      const cc = canvas(64, 64), cg = cc.getContext('2d');
      cg.fillStyle = '#e8e2d4'; cg.fillRect(0, 0, 64, 64);
      cg.fillStyle = '#2a4f8a'; cg.fillRect(0, 20, 64, 22); cg.fillStyle = '#e8e2d4'; cg.fillRect(0, 29, 64, 3);
      const cc2 = canvas(64, 64), cg2 = cc2.getContext('2d');
      cg2.fillStyle = '#e8e2d4'; cg2.fillRect(0, 0, 64, 64);
      cg2.fillStyle = '#a82a2a'; cg2.fillRect(0, 18, 64, 26); cg2.fillStyle = '#e8c860'; for (let k = 0; k < 4; k++) cg2.fillRect(k * 16 + 4, 28, 8, 6);
      const tex = (c) => { const m = this.canvasMat(c, { rough: 0.75, side: true }); return m; };
      const carton = new THREE.CylinderGeometry(0.075, 0.052, 0.17, 4, 1, true); carton.rotateY(Math.PI / 4);
      const cup = this.lathe([[0, 0], [0.032, 0], [0.034, 0.004], [0.044, 0.125], [0.048, 0.13], [0.048, 0.138], [0.02, 0.141], [0, 0.141]], 12);
      const straw = new THREE.CylinderGeometry(0.0035, 0.0035, 0.2, 5); straw.translate(0.012, 0.2, 0);
      const cupS = merge(THREE, [[cup, new THREE.Matrix4()], [straw, new THREE.Matrix4().makeRotationZ(-0.12)]]);
      const stub = new THREE.BoxGeometry(0.075, 0.0012, 0.032);
      const kernel = new THREE.IcosahedronGeometry(0.008, 0);
      const KINDS = [
        { geo: carton, mat: tex(sc), w: 0.24 },
        { geo: cupS, mat: tex(cc), w: 0.12 },
        { geo: cupS, mat: tex(cc2), w: 0.1 },
        { geo: cup, mat: tex(cc), w: 0.1, flat: true },
        { geo: stub, mat: this.col(0xc8b48a, 0.9), w: 0.2 },
        { geo: this.crumpleGeo(), mat: this.col(0xd2c9b4, 0.95), w: 0.14 },
      ];
      const lists = KINDS.map(() => []), corn = [];
      const place = (x, y, z) => {
        let pick = r(), k = 0;
        for (; k < KINDS.length - 1; k++) { pick -= KINDS[k].w; if (pick <= 0) break; }
        const K = KINDS[k], yaw = r() * TAU;
        let q, s = [1, 1, 1];
        if (k === 0) { const lying = r() < 0.75; q = this.lie(lying ? Math.PI / 2 : 0, yaw, lying ? (r() - 0.5) * 0.3 : 0); if (r() < 0.3) s = [1, 1, 0.35]; }
        else if (k <= 2) { const lying = r() < 0.8; q = this.lie(lying ? Math.PI / 2 : 0, yaw, lying ? r() * TAU : 0); }
        else if (K.flat) { q = this.lie(Math.PI / 2, yaw, (r() - 0.5) * 0.3); s = [1, 1, 0.28]; }
        else if (k === 4) q = this.lie((r() - 0.5) * 0.06, yaw, 0);
        else q = this.lie(r() * TAU, yaw, r() * TAU);
        lists[k].push(this.restMatrix(K.geo, x, y, z, q, s));
        if (k === 0 && r() < 0.35) for (let i = 0; i < 6 + r() * 10; i++) {
          const a = r() * TAU, d = 2 + r() * 9;
          corn.push(this.restMatrix(kernel, x + Math.cos(a) * d, y + Math.sin(a) * d, z, this.lie(r() * 3, r() * 3, r() * 3), [1, 0.8, 1.1]));
        }
      };
      for (let i = 0; i < 260; i++) {
        const x = (r() - 0.5) * 1200, y = -1000 + r() * 640;
        if (y > -440 || RH.ceilingAt(this.arena, x, y) < 200) { if (r() < 0.5) continue; }
        place(x, y, this.floorAt(x, y));
      }
      for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 760, y = 540 + r() * 440; place(x, y, this.floorAt(x, y)); }
      for (let i = 0; i < 90; i++) { const x = (r() - 0.5) * 1900, y = -100 + r() * 480; place(x, y, 0); }
      for (let i = 0; i < 50; i++) { const x = (r() - 0.5) * 1200, y = -1000 + r() * 230; place(x, y, this.data.balcony.top); }
      const add = (geo, mat, l, shadow) => {
        if (!l.length) return;
        const im = new THREE.InstancedMesh(geo, mat, l.length);
        l.forEach((m, i) => im.setMatrixAt(i, m));
        im.castShadow = !!shadow; im.receiveShadow = true;
        this.scene.add(im);
      };
      KINDS.forEach((K, k) => add(K.geo, K.mat, lists[k], k < 4));
      add(kernel, this.col(0xe8dcb0, 0.9), corn, false);
    }
    webCanvas() {
      const c = canvas(256, 256), g = c.getContext('2d'), r = RH.rng(12);
      g.strokeStyle = 'rgba(230,230,220,.55)'; g.lineWidth = 1.2;
      const spokes = 9;
      for (let k = 0; k <= spokes; k++) { const a = (k / spokes) * Math.PI / 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 256, Math.sin(a) * 256); g.stroke(); }
      for (let rr = 20; rr < 250; rr += 14 + r() * 10) {
        g.beginPath();
        for (let k = 0; k <= spokes; k++) { const a = (k / spokes) * Math.PI / 2, d = rr * (0.92 + r() * 0.1); const x = Math.cos(a) * d, y = Math.sin(a) * d; if (k) g.quadraticCurveTo(Math.cos(a - 0.08) * d * 0.94, Math.sin(a - 0.08) * d * 0.94, x, y); else g.moveTo(x, y); }
        g.stroke();
      }
      g.fillStyle = 'rgba(200,200,190,.18)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(120, 10); g.lineTo(10, 120); g.fill();
      return c;
    }

    // ---------------------------------------------------------------------------------------------
    // What moves: the film, the beam, dust in the light, the chandelier, pigeons, drips, sparks.
    // ---------------------------------------------------------------------------------------------
    dynamics() {
      const THREE = this.THREE, Mt = this.M, scene = this.scene;
      // --- Screen 1: one canvas, the cloth when dark, the film when the projector runs; holes stay.
      const s1 = this.screen1;
      const cloth = painters.screenCloth(81);
      this.cloth = cloth.map || cloth;
      this.film = { c: canvas(640, 240), holes: [], dirty: true, last: -1 };
      this.film.g = this.film.c.getContext('2d');
      const tex = new THREE.CanvasTexture(this.film.c);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      this.film.tex = tex;
      this.film.mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, roughness: 0.95 });
      this.film.mat.envMapIntensity = 0.1;
      const sm = new THREE.Mesh(new THREE.PlaneGeometry((s1.x1 - s1.x0) * M, (s1.z1 - s1.z0) * M), this.film.mat);
      sm.position.set(0, (s1.z0 + s1.z1) / 2 * M, s1.y * M);
      sm.rotation.y = Math.PI;
      sm.receiveShadow = true;
      scene.add(sm);
      // --- Screen 2: a test card / no-signal blue when its digital projector wakes; the slash always black.
      const s2 = this.screen2;
      this.tv = { c: canvas(320, 120), holes: [], dirty: true };
      this.tv.g = this.tv.c.getContext('2d');
      const t2 = new THREE.CanvasTexture(this.tv.c); t2.colorSpace = THREE.SRGBColorSpace;
      this.tv.tex = t2;
      this.tv.mat = new THREE.MeshStandardMaterial({ map: t2, emissiveMap: t2, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, roughness: 0.95 });
      const tm = new THREE.Mesh(new THREE.PlaneGeometry((s2.x1 - s2.x0) * M, (s2.z1 - s2.z0) * M), this.tv.mat);
      tm.position.set(0, (s2.z0 + s2.z1) / 2 * M, s2.y * M);
      tm.receiveShadow = true;
      scene.add(tm);
      // --- The projector beam: a pyramid of light from the port to the screen, and the dust turning in it.
      const port = new THREE.Vector3(-60 * M, 222 * M, (this.data.balcony.booth.s + 9) * M);
      this.beamLight.position.copy(port);
      const cs = [[s1.x0, s1.z0], [s1.x1, s1.z0], [s1.x1, s1.z1], [s1.x0, s1.z1]].map(([x, z]) => new THREE.Vector3(x * M, z * M, (s1.y - 2) * M));
      const pos = [], col = [];
      const A = new THREE.Color(0.9, 0.88, 0.8), Z = new THREE.Color(0.08, 0.08, 0.07);
      for (let i = 0; i < 4; i++) {
        const a = cs[i], b = cs[(i + 1) % 4];
        pos.push(port.x, port.y, port.z, a.x, a.y, a.z, b.x, b.y, b.z);
        col.push(A.r, A.g, A.b, Z.r, Z.g, Z.b, Z.r, Z.g, Z.b);
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      this.beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const beam = new THREE.Mesh(bg, this.beamMat);
      beam.renderOrder = 3;
      scene.add(beam);
      this.beamMotes = this.motes(420, (r, v) => {
        const t = Math.sqrt(r()), c = cs[0].clone().lerp(cs[2], 0.5);
        v.copy(port).lerp(c, t);
        v.x += (r() - 0.5) * (s1.x1 - s1.x0) * M * t * 0.9;
        v.y += (r() - 0.5) * (s1.z1 - s1.z0) * M * t * 0.9;
      }, 0xfff0d0, 0.016);
      // --- Daylight shafts through the roof holes: prisms from the hole down along the light, motes in them.
      const down = this.sunDir.clone().negate();
      this.shafts = [];
      for (const ho of this.holes) {
        if (!ho.path) continue;
        const ring = ho.path.getPoints(14);
        const top = ho.h * M, P = [], C = [];
        const floor = this.floorAt(ho.x, ho.y) * M;
        const len = (top - floor) / -down.y;
        const T = new THREE.Color(0.85, 0.78, 0.6), Bc = new THREE.Color(0.12, 0.1, 0.08);
        for (let i = 0; i < ring.length - 1; i++) {
          const a = ring[i], b = ring[i + 1];
          const a0 = new THREE.Vector3(a.x * M, top, a.y * M), b0 = new THREE.Vector3(b.x * M, top, b.y * M);
          const a1 = a0.clone().addScaledVector(down, len), b1 = b0.clone().addScaledVector(down, len);
          P.push(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b1.x, b1.y, b1.z, a0.x, a0.y, a0.z, b1.x, b1.y, b1.z, b0.x, b0.y, b0.z);
          C.push(T.r, T.g, T.b, Bc.r, Bc.g, Bc.b, Bc.r, Bc.g, Bc.b, T.r, T.g, T.b, Bc.r, Bc.g, Bc.b, T.r, T.g, T.b);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.085, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
        const mesh = new THREE.Mesh(g, m);
        mesh.renderOrder = 3;
        scene.add(mesh);
        const rx = (ho.x1 - ho.x0) / 2 * M * 0.8, rz = (ho.y1 - ho.y0) / 2 * M * 0.8;
        this.motes(70, (r, v) => {
          const t = r(), a = r() * TAU, d = Math.sqrt(r());
          v.set(ho.x * M + Math.cos(a) * rx * d, top, ho.y * M + Math.sin(a) * rz * d).addScaledVector(down, len * t);
        }, 0xfff0d0, 0.02, 0.4);
        this.shafts.push({ mesh, m, ho });
      }
      // --- The chandelier.
      this.chandelier();
      // --- Pigeons.
      this.pigeons();
      // --- Drips into the puddles, rings spreading.
      this.drips = [];
      const dropMat = new THREE.MeshBasicMaterial({ color: 0xb8c8d0, transparent: true, opacity: 0.7 });
      const ringMat = () => new THREE.MeshBasicMaterial({ color: 0xc8d4dc, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      let k = 0;
      for (const d of this.arena.decor) {
        if (d.kind !== 'puddle') continue;
        const z = this.floorAt(d.x, d.y), top = this.ceilingAt(d.x, d.y);
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), dropMat);
        drop.scale.y = 2.5;
        const rings = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 24), ringMat()); m.rotation.x = -Math.PI / 2; scene.add(m); return m; });
        scene.add(drop);
        this.drips.push({ x: d.x, y: d.y, z, top, drop, rings, period: 1.6 + (k * 0.73) % 2.2, off: k * 0.37 });
        // A dark stain on the ceiling where it comes through.
        this.put(this.G, new THREE.CircleGeometry(0.5, 14), this.col(0x2a2418, 1, 0, { transparent: true, opacity: 0.55, depthWrite: false }), d.x * M, top * M - 0.01, d.y * M, Math.PI / 2, 0, 0);
        k++;
      }
      // --- Sparks: a pool of points for the bursts at the torn cables.
      const SP = 40;
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SP * 3), 3));
      this.spark = { pts: new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffe0a0, size: 0.05, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false })), vel: new Float32Array(SP * 3), t: 99, n: SP, at: 0 };
      this.spark.pts.frustumCulled = false;
      scene.add(this.spark.pts);
      // --- Plaster sifting down where shots hit the ceiling: a few bursts in rotation.
      this.dust = [];
      for (let i = 0; i < 6; i++) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(26 * 3), 3));
        const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xc8c0b0, size: 0.035, transparent: true, opacity: 0, depthWrite: false }));
        p.frustumCulled = false;
        scene.add(p);
        this.dust.push({ p, vel: new Float32Array(26 * 3), t: 99 });
      }
      this.dustNext = 0;
      // --- Candle flames at the camp (someone still comes back here) and their light.
      this.flames = [];
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb050, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      for (const [x, y, z] of this.candles || []) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.045, 6), flameMat);
        f.position.set(x * M, z * M + 0.04, y * M);
        scene.add(f);
        this.flames.push(f);
      }
      this.campLight = new THREE.PointLight(0xff9a40, 2.2, 6, 2);
      this.campLight.position.set(210 * M, 40 * M, 445 * M);
      scene.add(this.campLight);
    }
    // A cloud of motes: n points placed by fn(r, vec), drifting; returns its material (opacity is driven).
    motes(n, fn, color, size, opacity) {
      const THREE = this.THREE, r = RH.rng(n * 7 + Math.round(size * 1000)), v = new THREE.Vector3();
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { fn(r, v); arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const m = new THREE.PointsMaterial({ color, size, transparent: true, opacity: opacity === undefined ? 0 : opacity, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
      const p = new THREE.Points(g, m);
      this.scene.add(p);
      const base = arr.slice(), ph = new Float32Array(n);
      for (let i = 0; i < n; i++) ph[i] = r() * 100;
      this.anim.push((t) => {
        if (m.opacity < 0.01) return;
        for (let i = 0; i < n; i++) {
          const q = ph[i];
          arr[i * 3] = base[i * 3] + Math.sin(t * 0.13 + q) * 0.12;
          arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.09 + q * 1.3) * 0.15;
          arr[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.11 + q * 0.7) * 0.12;
        }
        g.attributes.position.needsUpdate = true;
      });
      return m;
    }

    chandelier() {
      const THREE = this.THREE, Mt = this.M;
      const d = this.arena.decor.find((q) => q.kind === 'chandelier');
      const top = this.ceilingAt(d.x, d.y);
      const pivot = new THREE.Group();
      pivot.position.set(d.x * M, top * M, d.y * M);
      this.scene.add(pivot);
      const body = new THREE.Group();
      body.position.y = -(top - d.z) * M;
      pivot.add(body);
      // Ceiling rose and the chain.
      const rose = new THREE.Mesh(this.kit.cyl(0.5, 0.35, 0.12, 24), Mt.gilt);
      rose.position.set(d.x * M, top * M - 0.06, d.y * M);
      this.scene.add(rose);
      const chainLen = (top - d.z) * M;
      for (let i = 0; i < 10; i++) {
        const l = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 4, 8), Mt.brass);
        l.position.y = -i * chainLen / 10 - 0.03;
        l.rotation.y = i % 2 ? Math.PI / 2 : 0;
        pivot.add(l);
      }
      // Tiers: brass hoops hung with crystal drops; candle bulbs round the hoops.
      const crystal = new THREE.MeshStandardMaterial({ color: 0xe8f0f4, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.75, envMapIntensity: 2.2 });
      const bulb = (this.chBulb = new THREE.MeshStandardMaterial({ color: 0xfff0d8, emissive: new THREE.Color(0xffc880), emissiveIntensity: 0, roughness: 0.3 }));
      const r = RH.rng(19), drops = [], bulbs = [];
      const dropG = new THREE.OctahedronGeometry(0.035);
      dropG.scale(1, 2.2, 1);
      const bulbG = new THREE.SphereGeometry(0.035, 8, 6);
      bulbG.scale(1, 1.5, 1);
      const tiers = [[1.0, 0], [0.7, -0.45], [0.4, -0.85]];
      for (const [R, y] of tiers) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(R, 0.025, 6, 48), Mt.gilt);
        hoop.rotation.x = Math.PI / 2; hoop.position.y = y; hoop.castShadow = true;
        body.add(hoop);
        const n = Math.round(R * 34);
        for (let i = 0; i < n; i++) {
          if (r() < 0.22) continue; // the ones that have fallen
          const a = (i / n) * TAU;
          for (let k = 0; k < 3; k++) drops.push(new THREE.Matrix4().makeTranslation(Math.cos(a) * R, y - 0.08 - k * 0.09, Math.sin(a) * R));
        }
        const nb = Math.round(R * 10);
        for (let i = 0; i < nb; i++) { const a = (i / nb) * TAU + 0.2; bulbs.push(new THREE.Matrix4().makeTranslation(Math.cos(a) * R, y + 0.07, Math.sin(a) * R)); }
        // Arms to the centre.
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU, arm = new THREE.Mesh(this.kit.box(R, 0.02, 0.02), Mt.gilt);
          arm.position.set(Math.cos(a) * R / 2, y, Math.sin(a) * R / 2);
          arm.rotation.y = -a;
          body.add(arm);
        }
      }
      // One arm bent down where something hit it, a string of drops hanging slack.
      // A crown above the big hoop; swags of crystal fall from it to the hoop and from each hoop to
      // the next (strings missing where they have dropped), and a turned baluster runs down the middle.
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 24), Mt.gilt);
      crown.rotation.x = Math.PI / 2; crown.position.y = 0.55;
      body.add(crown);
      const small = new THREE.Matrix4().makeScale(0.6, 0.5, 0.6);
      const swag = (R0, y0, R1, y1, n, sag) => {
        for (let i = 0; i < n; i++) {
          if (r() < 0.2) continue;
          const a = (i / n) * TAU + 0.1;
          for (let k = 1; k < 7; k++) {
            const t = k / 7, R = R0 + (R1 - R0) * t, y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag;
            drops.push(new THREE.Matrix4().makeTranslation(Math.cos(a) * R, y, Math.sin(a) * R).multiply(small));
          }
        }
      };
      swag(0.22, 0.55, 1.0, 0, 12, 0.12);
      swag(1.0, 0, 0.7, -0.45, 10, 0.1);
      swag(0.7, -0.45, 0.4, -0.85, 8, 0.08);
      const stem = new THREE.Mesh(this.lathe([[0.02, 0], [0.07, 0.04], [0.1, 0.12], [0.05, 0.22], [0.04, 0.4], [0.09, 0.5], [0.11, 0.6], [0.05, 0.72], [0.035, 1.0], [0.07, 1.1], [0.09, 1.2], [0.04, 1.32], [0.03, 1.7]], 16), Mt.gilt);
      stem.position.y = -1.1;
      const cupI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.012, 0.05, 8), Mt.gilt, bulbs.length);
      const down = new THREE.Matrix4().makeTranslation(0, -0.07, 0);
      bulbs.forEach((m, i) => cupI.setMatrixAt(i, m.clone().multiply(down)));
      body.add(cupI);
      body.add(stem);
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), crystal);
      fin.position.y = -1.15;
      body.add(fin);
      const dI = new THREE.InstancedMesh(dropG, crystal, drops.length);
      drops.forEach((m, i) => dI.setMatrixAt(i, m));
      body.add(dI);
      const bI = new THREE.InstancedMesh(bulbG, bulb, bulbs.length);
      bulbs.forEach((m, i) => bI.setMatrixAt(i, m));
      body.add(bI);
      body.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      this.chand = { pivot, body, ax: 0.0, az: 0.0, vx: 0, vz: 0, x: d.x, y: d.y, z: d.z, len: chainLen + 0.5 };
      this.swingers.push(this.chand);
    }

    pigeons() {
      const THREE = this.THREE;
      // A bird in one geometry: body, head, tail and the wings (wings are scaled to flap).
      const parts = [];
      const body = new THREE.SphereGeometry(0.09, 10, 6); body.scale(1, 0.85, 1.6);
      parts.push([body, new THREE.Matrix4()]);
      const head = new THREE.SphereGeometry(0.05, 8, 6);
      parts.push([head, new THREE.Matrix4().makeTranslation(0, 0.08, 0.13)]);
      const beak = new THREE.ConeGeometry(0.012, 0.035, 5); beak.rotateX(Math.PI / 2);
      parts.push([beak, new THREE.Matrix4().makeTranslation(0, 0.075, 0.19)]);
      const tail = new THREE.BoxGeometry(0.08, 0.015, 0.12);
      parts.push([tail, new THREE.Matrix4().makeRotationX(0.25).setPosition(0, 0.0, -0.18)]);
      const wingL = new THREE.BoxGeometry(0.2, 0.01, 0.12);
      parts.push([wingL, new THREE.Matrix4().makeTranslation(0.12, 0.03, 0)]);
      parts.push([wingL, new THREE.Matrix4().makeTranslation(-0.12, 0.03, 0)]);
      const geo = merge(THREE, parts);
      const mat = this.col(0x6a6c74, 0.85);
      const roosts = [];
      for (const s of [-1, 1]) {
        roosts.push([s * 500, -290, 418], [s * 515, -292, 418], [s * 400, -766, 202], [s * 120, -766, 202], [s * 60, -762, 202]);
        roosts.push([s * 220, -263, 272], [s * 180, 405, 286], [s * 1290 - 30 * s, 60, 120 + 0.42 * 150 * 0.9]);
      }
      roosts.push([-40, -262, 272], [40, -262, 272], [0, 402, 286], [90, 404, 286]);
      const n = 16;
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.castShadow = true;
      im.frustumCulled = false;
      this.scene.add(im);
      const birds = [];
      const r = RH.rng(88);
      const used = new Set();
      for (let i = 0; i < n; i++) {
        let k; do k = Math.floor(r() * roosts.length); while (used.has(k));
        used.add(k);
        birds.push({ roost: k, state: 'sit', t: 0, x: roosts[k][0], y: roosts[k][1], z: roosts[k][2], yaw: r() * TAU, path: null, ph: r() * 10, back: 0 });
      }
      this.birds = { im, birds, roosts, used, dummy: new THREE.Object3D(), r: RH.rng(99) };
    }
    // Startle the birds near (x, y): each flies for the nearest hole in the roof and out of it.
    startle(x, y, range) {
      const B = this.birds;
      for (const b of B.birds) {
        if (b.state !== 'sit') continue;
        if (Math.hypot(b.x - x, b.y - y) > range) continue;
        let best = null, bd = Infinity;
        for (const h of this.holes) { if (!h.h) continue; const d = Math.hypot(h.x - b.x, h.y - b.y); if (d < bd) { bd = d; best = h; } }
        if (!best) continue;
        b.state = 'fly';
        b.t = 0;
        B.used.delete(b.roost);
        const jx = (B.r() - 0.5) * 40, jy = (B.r() - 0.5) * 40;
        b.path = [[b.x, b.y, b.z], [b.x + (B.r() - 0.5) * 120, b.y + (B.r() - 0.5) * 120, b.z + 30], [best.x + jx * 0.5, best.y + jy * 0.5, best.h - 20], [best.x + jx, best.y + jy, best.h + 260]];
        b.dur = 1.4 + bd / 260;
        b.back = 14 + B.r() * 20;
      }
    }
    flyBirds(dt, time) {
      const B = this.birds, d = B.dummy, im = B.im;
      for (let i = 0; i < B.birds.length; i++) {
        const b = B.birds[i];
        let flap = 0;
        if (b.state === 'fly' || b.state === 'return') {
          b.t += dt / b.dur;
          const t = Math.min(1, b.t), P = b.path, n = P.length - 1;
          const seg = Math.min(n - 1, Math.floor(t * n)), u = t * n - seg;
          const a = P[seg], c = P[seg + 1];
          const s = u * u * (3 - 2 * u);
          const nx = a[0] + (c[0] - a[0]) * s, ny = a[1] + (c[1] - a[1]) * s, nz = a[2] + (c[2] - a[2]) * s;
          if (Math.hypot(nx - b.x, ny - b.y) > 0.01) b.yaw = Math.atan2(nx - b.x, ny - b.y);
          b.x = nx; b.y = ny; b.z = nz;
          flap = 1;
          if (b.t >= 1) {
            if (b.state === 'fly') { b.state = 'gone'; b.t = 0; }
            else { b.state = 'sit'; }
          }
        } else if (b.state === 'gone') {
          b.t += dt;
          if (b.t > b.back) {
            // Back in through the same hole to a free perch.
            let k, tries = 0; do { k = Math.floor(B.r() * B.roosts.length); tries++; } while (B.used.has(k) && tries < 40);
            if (B.used.has(k)) { b.t = 0; continue; }
            B.used.add(k); b.roost = k;
            const R = B.roosts[k], P0 = [b.x, b.y, b.z];
            b.path = [P0, [b.x, b.y, b.z - 280], [(b.x + R[0]) / 2, (b.y + R[1]) / 2, Math.max(R[2], b.z - 290) + 20], [R[0], R[1], R[2]]];
            b.state = 'return'; b.t = 0; b.dur = 2 + Math.hypot(R[0] - b.x, R[1] - b.y) / 300;
          }
        }
        // Perched: the odd head bob and turn.
        let bob = 0;
        if (b.state === 'sit') { const q = Math.sin(time * 1.7 + b.ph); bob = q > 0.92 ? 0.02 : 0; if (Math.sin(time * 0.31 + b.ph * 3) > 0.995) b.yaw += 0.04; }
        d.position.set(b.x * M, b.z * M + bob, b.y * M);
        d.rotation.set(flap ? -0.2 : 0, b.yaw, 0);
        const w = flap ? 0.35 + 0.65 * Math.abs(Math.sin(time * 22 + b.ph)) : 0.42;
        d.scale.set(w, 1, 1);
        if (b.state === 'gone') d.scale.set(0.0001, 0.0001, 0.0001);
        d.updateMatrix();
        im.setMatrixAt(i, d.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
    }

    // ---------------------------------------------------------------------------------------------
    // The film: drawn frame by frame onto the screen canvas while the projector runs.
    // ---------------------------------------------------------------------------------------------
    // ft: seconds into the reel. Returns how bright the picture is (lights the stalls).
    drawFilm(ft, time) {
      const F = this.film, g = F.g, w = F.c.width, h = F.c.height;
      const rnd = RH.rng(Math.floor(time * 18) + 7);
      let bright = 0.5;
      g.save();
      // Gate weave: the whole picture shudders a pixel or two.
      g.translate((rnd() - 0.5) * 2, (rnd() - 0.5) * 3);
      if (ft < 4) {
        // Academy leader: a countdown with the sweep.
        const n = 4 - Math.floor(ft), u = ft % 1;
        g.fillStyle = '#9a9690'; g.fillRect(-4, -4, w + 8, h + 8);
        g.fillStyle = '#5a5650';
        g.beginPath(); g.moveTo(w / 2, h / 2); g.arc(w / 2, h / 2, h, -Math.PI / 2, -Math.PI / 2 + u * TAU); g.closePath(); g.fill();
        g.strokeStyle = '#e8e4dc'; g.lineWidth = 3;
        for (const R of [h * 0.36, h * 0.42]) { g.beginPath(); g.arc(w / 2, h / 2, R, 0, TAU); g.stroke(); }
        g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
        g.fillStyle = '#141210'; g.font = `900 ${Math.round(h * 0.5)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(Math.max(1, n)), w / 2, h / 2 + 6);
        bright = 0.75;
      } else if (ft < 7.5) {
        // Title card.
        const a = Math.min(1, (ft - 4) / 0.8) * Math.min(1, (7.5 - ft) / 0.5);
        g.fillStyle = '#0c0a08'; g.fillRect(-4, -4, w + 8, h + 8);
        g.globalAlpha = a;
        g.strokeStyle = '#d8c8a0'; g.lineWidth = 2;
        g.strokeRect(w * 0.2, h * 0.18, w * 0.6, h * 0.64);
        g.fillStyle = '#e8dcc0'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `italic 400 ${Math.round(h * 0.08)}px Georgia, serif`; g.fillText('The Majestic presents', w / 2, h * 0.34);
        g.font = `700 ${Math.round(h * 0.17)}px Georgia, serif`; g.fillText('NIGHT FERRY', w / 2, h * 0.53);
        g.font = `400 ${Math.round(h * 0.055)}px Georgia, serif`; g.fillText('A PICTURE IN SEVEN REELS', w / 2, h * 0.7);
        g.globalAlpha = 1;
        bright = 0.35 * a + 0.05;
      } else if (ft < 15.5) {
        // Night: a ferry crossing a moonlit sound, its windows lit, the wake behind it.
        const u = (ft - 7.5) / 8;
        const sky = g.createLinearGradient(0, 0, 0, h * 0.6);
        sky.addColorStop(0, '#0a1420'); sky.addColorStop(1, '#2a3a4a');
        g.fillStyle = sky; g.fillRect(-4, -4, w + 8, h * 0.6 + 4);
        g.fillStyle = '#0c1620'; g.fillRect(-4, h * 0.6, w + 8, h * 0.4 + 4);
        g.fillStyle = '#e8e8d8'; g.beginPath(); g.arc(w * 0.72, h * 0.22, h * 0.07, 0, TAU); g.fill();
        // The moon's road on the water.
        for (let i = 0; i < 24; i++) { const y = h * 0.62 + i * 4, ww = 6 + i * 2 + Math.sin(time * 3 + i) * 4; g.fillStyle = `rgba(230,230,210,${0.5 - i * 0.018})`; g.fillRect(w * 0.72 - ww / 2 + Math.sin(i * 1.7 + time * 2) * 6, y, ww, 1.5); }
        // Far shore lights.
        g.fillStyle = '#1a2430'; g.fillRect(-4, h * 0.56, w + 8, h * 0.05);
        for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(255,220,150,.8)'; g.fillRect((i * 47 + 13) % w, h * 0.57 + (i % 3), 2, 2); }
        // The ferry.
        const fx = -w * 0.2 + u * w * 1.1, fy = h * 0.6 + Math.sin(time * 1.6) * 1.5;
        g.fillStyle = '#05080c';
        g.beginPath(); g.moveTo(fx - 90, fy - 8); g.lineTo(fx + 100, fy - 8); g.lineTo(fx + 80, fy + 10); g.lineTo(fx - 80, fy + 10); g.fill();
        g.fillRect(fx - 60, fy - 26, 120, 18); g.fillRect(fx - 30, fy - 40, 50, 14); g.fillRect(fx + 2, fy - 60, 10, 20);
        g.fillStyle = 'rgba(255,214,140,.95)';
        for (let i = 0; i < 12; i++) g.fillRect(fx - 54 + i * 9.5, fy - 21, 4, 4);
        for (let i = 0; i < 5; i++) g.fillRect(fx - 26 + i * 9, fy - 36, 4, 3);
        g.fillStyle = 'rgba(220,230,240,.25)'; g.fillRect(fx - 200, fy + 6, 110, 2);
        bright = 0.3;
      } else if (ft < 19) {
        // Intertitle.
        g.fillStyle = '#0c0a08'; g.fillRect(-4, -4, w + 8, h + 8);
        g.strokeStyle = '#a8986c'; g.lineWidth = 2; g.strokeRect(w * 0.15, h * 0.14, w * 0.7, h * 0.72);
        g.fillStyle = '#e8dcc0'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `italic 400 ${Math.round(h * 0.1)}px Georgia, serif`;
        g.fillText('She never came back', w / 2, h * 0.43);
        g.fillText('to the pier.', w / 2, h * 0.58);
        bright = 0.4;
      } else if (ft < 30.5) {
        // An empty picture house, seen from the screen: rows and rows of seats... and one is taken.
        // Each cut is closer.
        const cut = ft < 23 ? 0 : ft < 27 ? 1 : 2, zoom = [1, 1.7, 3.2][cut];
        g.fillStyle = '#16120e'; g.fillRect(-4, -4, w + 8, h + 8);
        g.save();
        g.translate(w / 2, h * 0.35); g.scale(zoom, zoom); g.translate(-w / 2, -h * 0.35);
        for (let row = 9; row >= 0; row--) {
          const y = h * 0.18 + row * h * 0.075, sc = 0.55 + row * 0.06, sw = 22 * sc;
          for (let x = -w; x < w * 2; x += sw) { g.fillStyle = row % 2 ? '#3a1416' : '#321214'; g.fillRect(x + 2, y, sw - 4, 18 * sc); g.fillStyle = '#1e0a0a'; g.fillRect(x + 2, y + 14 * sc, sw - 4, 4 * sc); }
          if (row === 4) {
            // The figure: a pale face over a dark coat, sitting very straight.
            const fx = w * 0.62, fy = y - 12 * sc;
            g.fillStyle = '#0a0808'; g.fillRect(fx - 7 * sc, fy + 6 * sc, 14 * sc, 18 * sc);
            g.fillStyle = '#c8c0b0'; g.beginPath(); g.ellipse(fx, fy + 2 * sc, 5 * sc, 6.5 * sc, 0, 0, TAU); g.fill();
            if (cut === 2) { g.fillStyle = '#0a0808'; g.fillRect(fx - 3 * sc, fy + 1 * sc, 1.6 * sc, 1.6 * sc); g.fillRect(fx + 1.4 * sc, fy + 1 * sc, 1.6 * sc, 1.6 * sc); }
          }
        }
        g.restore();
        // A cone of projector light from the back, like the real one.
        const lg = g.createRadialGradient(w / 2, 0, 4, w / 2, 0, w * 0.6);
        lg.addColorStop(0, 'rgba(255,240,210,.22)'); lg.addColorStop(1, 'rgba(255,240,210,0)');
        g.fillStyle = lg; g.fillRect(0, 0, w, h);
        bright = 0.28;
      } else if (ft < 32.5) {
        // The film jumps the gate: the last frame shudders, overexposed, rolling.
        const roll = ((ft - 30.5) * 2 % 1) * h;
        g.fillStyle = '#d8ccb4'; g.fillRect(-4, -4, w + 8, h + 8);
        g.fillStyle = '#16120e'; g.fillRect(-4, roll - 10, w + 8, 14);
        g.fillStyle = 'rgba(40,20,10,.5)'; g.fillRect(w * 0.5, 0, 6, h);
        bright = 0.9;
      } else {
        // And burns: a bubbling brown hole that spreads from the middle until the screen is white.
        const u = (ft - 32.5) / 2.5;
        g.fillStyle = '#c8bca4'; g.fillRect(-4, -4, w + 8, h + 8);
        const R = u * w * 0.8;
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * TAU, rr = R * (0.8 + rnd() * 0.4);
          g.fillStyle = `rgba(${120 + rnd() * 60},${50 + rnd() * 30},10,.6)`;
          g.beginPath(); g.arc(w / 2 + Math.cos(a) * rr * 0.7, h / 2 + Math.sin(a) * rr * 0.4, 6 + rnd() * 18, 0, TAU); g.fill();
        }
        const wg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(1, R * 0.8));
        wg.addColorStop(0, '#fffef8'); wg.addColorStop(0.85, '#fff4d8'); wg.addColorStop(1, 'rgba(160,80,20,0)');
        g.fillStyle = wg; g.fillRect(0, 0, w, h);
        bright = 0.8 + u * 0.4;
      }
      g.restore();
      // Grain, dust and scratches over every frame; the flicker of the shutter.
      if (ft < 32.5) {
        g.fillStyle = 'rgba(255,255,255,.07)';
        for (let i = 0; i < 160; i++) g.fillRect(rnd() * w, rnd() * h, 1, 1);
        g.fillStyle = 'rgba(0,0,0,.25)';
        for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 2, 0, TAU); g.fill(); }
        g.fillStyle = 'rgba(230,230,220,.25)';
        for (let i = 0; i < 2; i++) if (rnd() < 0.6) g.fillRect(rnd() * w, 0, 1, h);
        if (rnd() < 0.15) { g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 6, 2, rnd() * 3, 0, TAU); g.fill(); }
        const fl = 0.08 * rnd();
        g.fillStyle = `rgba(0,0,0,${fl})`; g.fillRect(0, 0, w, h);
      }
      // A soft vignette from the old lens.
      const vg = g.createRadialGradient(w / 2, h / 2, h * 0.4, w / 2, h / 2, w * 0.6);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
      g.fillStyle = vg; g.fillRect(0, 0, w, h);
      return bright;
    }
    // The screen when the projector is off: the cloth, its stains, and every hole shot through it.
    drawCloth() {
      const F = this.film, g = F.g;
      g.drawImage(this.cloth, 0, 0, F.c.width, F.c.height);
      // Rust-brown water stains run down from the top where the roof leaked onto it.
      const r = RH.rng(5);
      for (let i = 0; i < 5; i++) {
        const x = r() * F.c.width, lg = g.createLinearGradient(0, 0, 0, F.c.height * (0.3 + r() * 0.5));
        lg.addColorStop(0, 'rgba(110,80,40,.45)'); lg.addColorStop(1, 'rgba(110,80,40,0)');
        g.fillStyle = lg; g.fillRect(x, 0, 14 + r() * 40, F.c.height);
      }
    }
    drawHoles(F, lit) {
      const g = F.g, w = F.c.width, h = F.c.height;
      for (const [u, v, s] of F.holes) {
        const x = u * w, y = v * h;
        g.fillStyle = lit ? 'rgba(0,0,0,.95)' : 'rgba(10,8,6,.9)';
        g.beginPath(); g.arc(x, y, 1.2 * s, 0, TAU); g.fill();
        g.strokeStyle = lit ? 'rgba(0,0,0,.35)' : 'rgba(60,50,40,.35)'; g.lineWidth = 0.7;
        for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + u * 9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 3.5 * s, y + Math.sin(a) * 3.5 * s); g.stroke(); }
      }
    }
    drawTv(on, time) {
      const T = this.tv, g = T.g, w = T.c.width, h = T.c.height;
      const rnd = RH.rng(Math.floor(time * 15));
      if (on > 0.5) {
        const phase = Math.floor(time / 6) % 3;
        if (phase === 0) { g.fillStyle = '#1a3aa8'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8ecff'; g.font = "700 18px 'Courier New', monospace"; g.textAlign = 'left'; g.fillText('NO SIGNAL', 20, 30); g.fillText('HDMI 1', 20, 52); }
        else if (phase === 1) { const cols = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0']; cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * w / 7, 0, w / 7 + 1, h * 0.7); }); g.fillStyle = '#101010'; g.fillRect(0, h * 0.7, w, h * 0.3); g.fillStyle = '#e0e0e0'; g.font = "700 16px Arial"; g.textAlign = 'center'; g.fillText('SCREEN 2', w / 2, h * 0.88); }
        else { const img = g.createImageData(w, h); for (let i = 0; i < img.data.length; i += 4) { const v = rnd() * 200; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; } g.putImageData(img, 0, 0); }
      } else {
        g.drawImage(this.cloth, 0, 0, w, h);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, w, h);
      }
      // The slash: a long tear from upper middle down and to the right, black behind.
      g.fillStyle = '#050403';
      g.beginPath(); g.moveTo(w * 0.52, h * 0.12); g.lineTo(w * 0.58, h * 0.16); g.lineTo(w * 0.74, h * 0.9); g.lineTo(w * 0.66, h * 0.95); g.lineTo(w * 0.6, h * 0.5); g.closePath(); g.fill();
      this.drawHoles(T, on > 0.5);
      T.tex.needsUpdate = true;
    }
    drawArcade(a, on, time) {
      const g = a.g, w = 128, h = 96;
      if (!on) { if (a.lit !== false) { g.fillStyle = '#020302'; g.fillRect(0, 0, w, h); a.mat.map.needsUpdate = true; a.mat.color.setScalar(0.06); a.lit = false; } return; }
      a.lit = true;
      a.mat.color.setScalar(1);
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      const t = time + a.seed;
      if (a.kind === 0) {
        // A shoot-'em-up attract loop: stars scroll, a ship weaves, invaders drift.
        for (let i = 0; i < 30; i++) { g.fillStyle = i % 3 ? '#556' : '#ccd'; g.fillRect((i * 37) % w, ((i * 53) + t * (20 + i % 3 * 15)) % h, 1, 1); }
        g.fillStyle = '#4af'; const sx = w / 2 + Math.sin(t * 1.3) * 40; g.fillRect(sx - 4, h - 12, 9, 4); g.fillRect(sx - 1, h - 15, 3, 3);
        for (let i = 0; i < 12; i++) { g.fillStyle = ['#f44', '#ff4', '#4f4'][i % 3]; const x = 16 + (i % 6) * 18 + Math.sin(t) * 8, y = 14 + Math.floor(i / 6) * 12; g.fillRect(x, y, 8, 5); g.fillRect(x + (Math.floor(t * 4) % 2 ? 0 : 6), y + 5, 2, 2); }
        if (Math.floor(t * 3) % 4 === 0) { g.fillStyle = '#fff'; g.fillRect(sx, h - 30 - (t * 120 % 50), 1, 4); }
      } else if (a.kind === 1) {
        // A maze with a chomping yellow disc.
        g.strokeStyle = '#22c'; g.lineWidth = 2;
        for (let i = 0; i < 5; i++) g.strokeRect(6 + i * 4, 6 + i * 4, w - 12 - i * 8, h - 12 - i * 8);
        g.fillStyle = '#fc8'; for (let i = 0; i < 20; i++) g.fillRect(14 + i * 5, 46, 1.5, 1.5);
        const px = 14 + (t * 30 % 100), m = Math.abs(Math.sin(t * 10)) * 0.7;
        g.fillStyle = '#ff0'; g.beginPath(); g.moveTo(px, 47); g.arc(px, 47, 5, m, TAU - m); g.fill();
        g.fillStyle = '#f0f'; g.fillRect(px - 20, 42, 9, 9);
      } else {
        // Insert coin and the high-score table (top name stuck on SAM).
        if (Math.floor(t * 2) % 2) { g.fillStyle = '#ff4'; g.font = "bold 12px monospace"; g.textAlign = 'center'; g.fillText('INSERT COIN', w / 2, 20); }
        g.fillStyle = '#4ff'; g.font = "10px monospace"; g.textAlign = 'left';
        ['1 SAM 98710', '2 SAM 74220', '3 JJB 51990', '4 ACE 40410', '5 ??? 00010'].forEach((s, i) => g.fillText(s, 26, 40 + i * 11));
      }
      // Scanlines.
      g.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < h; y += 2) g.fillRect(0, y, w, 1);
      a.mat.map.needsUpdate = true;
    }

    // ---------------------------------------------------------------------------------------------
    // Crates (tea chests of film and junk) and barrels (oil drums from the boiler room).
    // ---------------------------------------------------------------------------------------------
    // Stencil on the packing cases, worn through.
    stampCanvas() {
      const c = document.createElement('canvas'); c.width = 512; c.height = 150;
      const g = c.getContext('2d'), r = RH.rng(77);
      g.fillStyle = 'rgba(26,14,8,.9)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 62px "Arial Narrow", Impact, Arial'; g.fillText('MAJESTIC', 256, 48, 480);
      g.font = '800 40px "Arial Narrow", Impact, Arial'; g.fillText('FRAGILE · THIS WAY UP', 256, 110, 490);
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`; g.fillRect(r() * 512, r() * 150, 2 + r() * 12, 0.8 + r() * 1.8); }
      return c;
    }
    makeProps() {
      const THREE = this.THREE, Mt = this.M;
      const props = [];
      const S = RH.stock(this.kit), ply = [0x8a6a44, 0x7a5a3a, 0x967650].map((c, i) => this.surf('crateWood' + i, 'boards', [44 + i, c, { n: 1 }], { bump: 1 })), gloom = this.col(0x0e0a07, 1);
      const stencil = this.canvasMat(this.stampCanvas(), { rough: 0.9, transparent: true });
      stencil.depthWrite = false; stencil.polygonOffset = true; stencil.polygonOffsetFactor = -2;
      this.arena.crates.forEach((o, k) => {
        const s = o.w * M, h = o.height * M, r = RH.rng(k * 31 + 7), two = h > 1.1;
        const g = RH.stockPiece(this.kit, (B) => {
          B.at(0, 0, 0);
          // A slatted case, or a bigger one with a smaller on top; film cans left on the lid.
          const parts = two ? [[s, h * 0.58, 0, 0], [s * 0.86, h * 0.42 - 0.012, h * 0.58 + 0.012, 0.12]] : [[s, h - 0.03, 0, 0]];
          parts.forEach(([w, hh, y, ry], i) => {
            S.crate(B, w, hh, w, { wood: ply[(k + i) % 3], frame: ply[(k + i + 1) % 3], iron: Mt.iron, dark: gloom, r, y, ry, brace: i === 0 && k % 2 === 0, gaps: true });
            for (const a of [0, Math.PI]) B.add(new THREE.PlaneGeometry(w * 0.68, w * 0.2), stencil, Math.sin(a + ry) * (w / 2 - 0.024), y + hh * (k % 2 === 0 && i === 0 ? 0.8 : 0.5), Math.cos(a + ry) * (w / 2 - 0.024), 0, a + ry);
          });
        });
        g.position.set(o.x * M, 0, o.y * M);
        g.rotation.y = -o.a;
        g.traverse((m) => { if (m.isMesh && m.material === stencil) m.castShadow = false; });
        props.push(['c' + Math.round(o.x) + ',' + Math.round(o.y), g]);
      });
      const drum = [this.col(0x2a4a5a, 0.55, 0.45), this.col(0x5a3226, 0.6, 0.4), this.col(0x44503a, 0.6, 0.4)];
      this.arena.barrels.forEach((o, k) => {
        const R = o.r * M, h = o.height * M;
        const g = RH.stockPiece(this.kit, (B) => { B.at(0, 0, 0); S.drum(B, R, h, { shell: drum[k % 3], lid: Mt.rust, trim: Mt.iron, seed: k, band: k % 2 ? null : this.col(0xb8a468, 0.75) }); });
        g.position.set(o.x * M, 0, o.y * M);
        g.rotation.y = o.x * 0.37;
        props.push(['b' + Math.round(o.x) + ',' + Math.round(o.y), g]);
      });
      return RH.mergeProps(THREE, this.scene, props);
    }

    // ---------------------------------------------------------------------------------------------
    // Every frame.
    // ---------------------------------------------------------------------------------------------
    // The power: one cycle every 80 s of match time, so every screen online sees the same.
    // Returns { p: 0..1 house power, film: seconds into the reel or -1 }.
    power(gt) {
      const P = 80, t = (gt + 30) % P;
      const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
      if (t < 24) return { p: 0, film: -1, t };
      if (t < 27) return { p: hash(Math.floor(t * 10)) < 0.4 + (t - 24) * 0.2 ? 1 : 0.05, film: -1, t };
      if (t < 63.5) return { p: hash(Math.floor(t * 8)) < 0.012 ? 0.5 : 1, film: t >= 28 ? t - 28 : -1, t };
      if (t < 67) return { p: hash(Math.floor(t * 12)) < (67 - t) / 4 ? 0.7 : 0.03, film: -1, t };
      return { p: 0, film: -1, t };
    }
    sync(game, time) {
      const THREE = this.THREE, dt = Math.min(0.1, Math.max(0, time - (this.lastT === undefined ? time : this.lastT)));
      this.lastT = time;
      const pw = this.power(game.time || 0), p = pw.p;
      // Events: gunfire scares the pigeons; shots punch holes in the screens, rock the chandelier, bring down plaster.
      for (const e of game.events) {
        if (e.type === 'shot') this.startle(e.x, e.y, 700);
        else if (e.type === 'impact') this.impact(e);
      }
      for (const fn of this.anim) fn(time);
      // House lights.
      const ease = (cur, to, k) => cur + (to - cur) * Math.min(1, dt * k);
      this.pLight = p > (this.pLight || 0) ? p : ease(this.pLight || 0, p, 6);
      const L = this.pLight;
      this.hemi.intensity = 0.4 + 0.4 * L;
      const pts = this.points;
      pts.chandelier.intensity = 30 * L;
      for (const s of [-1, 1]) {
        pts['foyer' + s].intensity = 16;
        pts['bay' + s].intensity = 14;
        const fl = Math.sin(time * 37 + s) > 0.97 || Math.sin(time * 3.1 + s * 2) > 0.995 ? 0.1 : 1;
        pts['tube' + s].intensity = 4 * fl;
        pts['corr' + s].intensity = (s < 0 ? 4 : 1.4) * (Math.sin(time * 23 + s * 5) > 0.9 ? 0.3 : 1);
      }
      for (const t of this.toggles) {
        let k = L * t.k;
        if (t.flick && Math.sin(time * 41 + t.k * 13) > 1 - t.flick * 0.1) k *= 0.3;
        t.mat.emissive.setHex(t.color);
        t.mat.emissiveIntensity = k;
      }
      if (this.boothTube) this.boothTube.emissiveIntensity = (Math.sin(time * 61) > 0.3 || Math.sin(time * 2.3) > 0.7 ? 2.4 : 0.15);
      if (this.chBulb) this.chBulb.emissiveIntensity = 3 * L;
      if (this.exitMat) this.exitMat.color.setScalar(Math.sin(time * 17) > 0.985 ? 0.15 : 0.55);
      if (this.neon1) this.neon1.glow.opacity = L * (Math.sin(time * 53) > 0.9 ? 0.4 : 1);
      if (this.neon2) this.neon2.glow.opacity = L * (Math.sin(time * 7.3) * Math.sin(time * 11.7) > 0.6 ? 0.15 : 0.95);
      // The film.
      const F = this.film;
      let bright = 0;
      if (pw.film >= 0 && p > 0.4) {
        const frame = Math.floor(time * 15);
        if (frame !== F.last) { F.last = frame; F.bright = this.drawFilm(pw.film, time); this.drawHoles(F, true); F.tex.needsUpdate = true; F.dirty = true; }
        bright = F.bright || 0.4;
        F.mat.emissiveIntensity = 1.15;
        F.mat.color.setScalar(0.25);
      } else {
        if (F.dirty) { this.drawCloth(); this.drawHoles(F, false); F.tex.needsUpdate = true; F.dirty = false; F.last = -1; }
        F.mat.emissiveIntensity = 0;
        F.mat.color.setScalar(1);
      }
      this.beamMat.opacity = bright > 0 ? 0.055 * (0.6 + bright) : 0;
      this.beamMotes.opacity = bright > 0 ? 0.3 : 0;
      this.beamLight.intensity = bright * 260;
      pts.screen1.intensity = bright * 260;
      // Screen 2's little projector runs whenever there is power.
      const on2 = p > 0.4 ? 1 : 0;
      if (on2 || this.tvOn !== on2 || this.tv.dirty) {
        const fr = Math.floor(time * 8);
        if (fr !== this.tvFrame || this.tvOn !== on2 || this.tv.dirty) { this.tvFrame = fr; this.drawTv(on2, time); this.tv.dirty = false; }
      }
      this.tvOn = on2;
      this.tv.mat.emissiveIntensity = on2 ? 0.9 : 0;
      pts.screen2.intensity = on2 ? 22 : 0;
      // Lamps for the gun in hand.
      this.lamps[0].on = L > 0.5; this.lamps[1].on = bright > 0; this.lamps[2].on = on2 > 0;
      this.gunKey = 0.16 + 0.1 * L;
      // Arcades and the claw machine; the popcorn kettle turns.
      const af = Math.floor(time * 10);
      if (af !== this.arcFrame) { this.arcFrame = af; for (const a of this.arcades) this.drawArcade(a, L > 0.5, time); }
      if (this.popcorn && L > 0.5) { this.popcorn.rotation.y += dt * 2.5; this.popcorn.rotation.z = Math.sin(time * 0.7) > 0.95 ? -0.6 : 0; }
      // Chandelier: a pendulum, damped; a draught keeps it barely moving.
      const C = this.chand;
      if (C) {
        const w2 = 9.8 / C.len;
        C.vx += (-w2 * C.ax + Math.sin(time * 0.4) * 0.002) * dt; C.vz += (-w2 * C.az + Math.cos(time * 0.33) * 0.002) * dt;
        C.vx *= 1 - dt * 0.25; C.vz *= 1 - dt * 0.25;
        C.ax += C.vx * dt; C.az += C.vz * dt;
        C.pivot.rotation.set(C.ax, 0, C.az);
        const by = C.body.position.y;
        pts.chandelier.position.set(C.x * M - Math.sin(C.az) * by, C.pivot.position.y + by * Math.cos(C.ax), C.y * M + Math.sin(C.ax) * by);
        if (Math.abs(C.vx) + Math.abs(C.vz) > 0.05) this.lamps[0].lx = pts.chandelier.position.x;
      }
      // Curtains stir.
      for (const c of this.curtains) { c.g.rotation.x = Math.sin(time * 0.6 + c.phase) * 0.012 + (c.kick || 0) * Math.sin(time * 4); c.kick = (c.kick || 0) * (1 - dt * 1.5); }
      // Pigeons, drips, sparks, plaster dust, candles.
      this.flyBirds(dt, time);
      for (const d of this.drips) {
        const u = ((time + d.off) % d.period) / d.period;
        const fall = Math.sqrt(2 * ((d.top - d.z) * M) / 9.8), tf = fall / d.period;
        if (u < tf) { const k = u / tf; d.drop.visible = true; d.drop.position.set(d.x * M, d.top * M - 4.9 * Math.pow(k * fall, 2), d.y * M); }
        else d.drop.visible = false;
        d.rings.forEach((r, i) => {
          const v = u - tf - i * 0.12;
          if (v < 0 || v > 0.6) { r.material.opacity = 0; return; }
          const s = 0.02 + v * 0.5;
          r.scale.set(s, s, s);
          r.position.set(d.x * M, d.z * M + 0.012, d.y * M);
          r.material.opacity = 0.55 * (1 - v / 0.6);
        });
      }
      this.sparks(dt, time, L);
      for (const D of this.dust) {
        if (D.t > 3) continue;
        D.t += dt;
        const a = D.p.geometry.attributes.position.array;
        for (let i = 0; i < a.length; i += 3) { a[i] += D.vel[i] * dt; a[i + 1] += D.vel[i + 1] * dt; a[i + 2] += D.vel[i + 2] * dt; D.vel[i + 1] = Math.max(-0.6, D.vel[i + 1] - 1.2 * dt); D.vel[i] *= 0.98; D.vel[i + 2] *= 0.98; }
        D.p.geometry.attributes.position.needsUpdate = true;
        D.p.material.opacity = Math.max(0, 0.8 * (1 - D.t / 3));
      }
      const fk = 0.85 + 0.15 * Math.sin(time * 13) * Math.sin(time * 7.7);
      for (const f of this.flames) { f.scale.set(1, fk * (0.9 + 0.2 * Math.sin(time * 19 + f.position.x * 50)), 1); }
      this.campLight.intensity = 2.0 * fk;
      // Crates and barrels.
      let changed = false;
      for (const [list, prefix] of [[game.crates, 'c'], [game.barrels, 'b']]) {
        for (const o of list) {
          const mesh = this.props.get(prefix + Math.round(o.x) + ',' + Math.round(o.y));
          if (mesh && mesh.visible === o.dead) { mesh.visible = !o.dead; changed = true; }
        }
      }
      return changed;
    }
    impact(e) {
      const THREE = this.THREE;
      // The screens.
      for (const [S, T] of [[this.screen1, this.film], [this.screen2, this.tv]]) {
        if (!S || Math.abs(e.y - S.y) > 10 || e.x < S.x0 || e.x > S.x1 || e.z < S.z0 || e.z > S.z1) continue;
        if (T.holes.length > 240) T.holes.shift();
        T.holes.push([(e.x - S.x0) / (S.x1 - S.x0), (S.z1 - e.z) / (S.z1 - S.z0), e.kind === 'blast' ? 4 : 1]);
        T.dirty = true;
        if (T === this.film) this.film.last = -1;
      }
      // The chandelier.
      const C = this.chand;
      if (C && Math.hypot(e.x - C.x, e.y - C.y) < 60 && e.z > C.z - 60) {
        C.vx += (e.ny || (Math.random() - 0.5)) * 0.25 + (Math.random() - 0.5) * 0.2;
        C.vz += -(e.nx || (Math.random() - 0.5)) * 0.25 + (Math.random() - 0.5) * 0.2;
      }
      // The curtains.
      for (const c of this.curtains) if (Math.abs(e.y + 310) < 50 && Math.abs(Math.abs(e.x) - 500) < 120) c.kick = 0.05;
      // Plaster from the ceiling.
      const ceil = this.ceilingAt(e.x, e.y);
      if (e.z > ceil - 8 || e.kind === 'plank') {
        const D = this.dust[this.dustNext++ % this.dust.length];
        D.t = 0;
        const a = D.p.geometry.attributes.position.array;
        for (let i = 0; i < a.length; i += 3) {
          a[i] = e.x * M; a[i + 1] = Math.min(e.z, ceil) * M - 0.02; a[i + 2] = e.y * M;
          D.vel[i] = (Math.random() - 0.5) * 0.6; D.vel[i + 1] = -Math.random() * 0.4; D.vel[i + 2] = (Math.random() - 0.5) * 0.6;
        }
        D.p.geometry.attributes.position.needsUpdate = true;
      }
    }
    sparks(dt, time, L) {
      const S = this.spark;
      const at = this.sparkAt || [];
      const light = this.points.spark;
      // A burst every few seconds from one of the torn cables (more often with the power on).
      const slot = Math.floor(time / 2.3), hash = Math.sin(slot * 91.7) * 43758.5;
      const go = (hash - Math.floor(hash)) < (L > 0.5 ? 0.55 : 0.12);
      if (go && slot !== S.slot && at.length) {
        S.slot = slot;
        const k = Math.floor((hash * 7) % at.length + at.length) % at.length, [x, y, z] = at[k];
        S.t = 0; S.at = [x, y, z];
        const a = S.pts.geometry.attributes.position.array;
        for (let i = 0; i < S.n; i++) {
          a[i * 3] = x * M; a[i * 3 + 1] = z * M; a[i * 3 + 2] = y * M;
          S.vel[i * 3] = (Math.random() - 0.5) * 2.4; S.vel[i * 3 + 1] = Math.random() * 1.8; S.vel[i * 3 + 2] = (Math.random() - 0.5) * 2.4;
        }
        light.position.set(x * M, z * M + 0.1, y * M);
      }
      if (S.t < 1) {
        S.t += dt;
        const a = S.pts.geometry.attributes.position.array;
        for (let i = 0; i < S.n; i++) {
          S.vel[i * 3 + 1] -= 9.8 * dt;
          a[i * 3] += S.vel[i * 3] * dt; a[i * 3 + 1] = Math.max(0.01, a[i * 3 + 1] + S.vel[i * 3 + 1] * dt); a[i * 3 + 2] += S.vel[i * 3 + 2] * dt;
        }
        S.pts.geometry.attributes.position.needsUpdate = true;
        S.pts.material.opacity = Math.max(0, 1 - S.t);
        light.intensity = S.t < 0.12 ? 18 * (1 - S.t / 0.12) + (Math.random() < 0.3 ? 6 : 0) : 0;
      } else { S.pts.material.opacity = 0; light.intensity = 0; }
    }
  }

  RH.CinemaWorld = CinemaWorld;
  RH.cinemaArt = { painters, caseCanvas, menuCanvas, neonCanvas, signCanvas, streetCanvas };
})(globalThis.RH = globalThis.RH || {});
