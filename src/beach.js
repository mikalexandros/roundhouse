// The beach house map in broad daylight: a timber house nobody came back to, its beach, pier and road.
//
// Contract: RH.World hands over to this class when arena.layout.theme === 'beach'
// (new RH.World(THREE, arena) returns a BeachWorld). The rest of the game only uses:
//   world.scene            THREE.Scene holding everything; View adds fighters, effects and pickups to it,
//                          and disposes every geometry, material and texture in it when the map changes.
//   world.kit              RH.makeKit(THREE) result. models.js, fx.js and view.js call kit.texture,
//                          kit.flat, kit.glow, kit.mat (and kit.THREE); keep those working.
//   world.sync(game, time) called every frame; must return true when shadows need drawing again
//                          (a crate or barrel appeared or vanished, anything that casts moved).
//   world.exposure, world.envScene   optional: tone-mapping exposure and a small scene View turns
//                          into the environment map (then frees).
// Crates and barrels: game.crates / game.barrels are copies of arena.crates / arena.barrels with
// .dead set while broken; hide the mesh while dead (keyed by kind + rounded x,y as world.js does).
// Units: sim x,y on the ground (y south), z up, 40 = 1 m. Three.js position = (x*M, z*M, y*M).
// Obstacles may have base (bottom z, default 0): draw them from base to height.
// Symmetry is 'mirror' (x -> -x): decor copies carry flip: true on the east side.
// layout.beach is free-form data for this file: shore (sim y where the water starts), rooms, house, roofHole.
(function (RH) {
  'use strict';

  const M = 1 / 40;
  const TAU = Math.PI * 2;
  const WALL_H = 132 * M;          // house walls, 3.3 m
  const TEX_W = 2;                 // wall textures span 2 m across and the full wall height
  const ENV = 0.38;                // how much the sky environment fills shadows; the sun does the rest

  // ---------------------------------------------------------------------------------------------
  // Painting helpers. Everything is drawn into canvases once when the map is built.
  // ---------------------------------------------------------------------------------------------
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // Tileable value noise: the lattice wraps every `p` cells.
  function makeNoise(seed) {
    const r = RH.rng(seed), N = 256, v = new Float32Array(N * N);
    for (let i = 0; i < v.length; i++) v[i] = r();
    // Integer wrap done once per corner; this runs millions of times while painting.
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
    return { noise, fbm };
  }

  const hex = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  // Runs fn(x, y) -> [r, g, b] (and optional bump value) for every pixel. Painters work in their
  // nominal size; the big ones are sampled on a coarser grid so the map builds in a few seconds
  // instead of a quarter of a minute (the detail they lose is below what the mip levels show).
  function pixels(w0, h0, fn, withBump, exact) {
    const k = exact ? 1 : w0 * h0 >= 512 * 1024 ? 1.5 : w0 * h0 >= 512 * 512 ? 1.25 : 1;
    const w = Math.round(w0 / k), h = Math.round(h0 / k), sx = w0 / w, sy = h0 / h;
    const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    let bc = null, bd = null, bimg = null;
    if (withBump) { bc = canvas(w, h); bimg = bc.getContext('2d').createImageData(w, h); bd = bimg.data; }
    const out = [0, 0, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      out[3] = 0.5;
      fn(Math.floor(x * sx), Math.floor(y * sy), out);
      const i = (y * w + x) * 4;
      d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = 255;
      if (bd) { const b = clamp01(out[3]) * 255; bd[i] = bd[i + 1] = bd[i + 2] = b; bd[i + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    if (bc) bc.getContext('2d').putImageData(bimg, 0, 0);
    return { map: c, bump: bc };
  }

  // Weathered softwood under the paint: silver-grey, grain running along x.
  function woodTone(nz, x, y, w, h, base) {
    const grain = nz.fbm((x / w) * 3, (y / h) * 40, 3, 3);
    const streak = nz.noise((x / w) * 6, (y / h) * 90, 6);
    const k = 0.75 + grain * 0.35 + (streak - 0.5) * 0.18;
    return [base[0] * k, base[1] * k, base[2] * k];
  }

  // ---- surfaces (each returns {map, bump}) ----
  const painters = {
    // Clapboard on the outside: 16 boards up the 3.3 m wall, faded duck-egg paint flaking off the
    // silvered timber, grime splashed up from the sand, rust run from the nails.
    clap(seed) {
      const nz = makeNoise(seed), W = 512, H = 1024, boards = 16, bh = H / boards;
      const paint = hex(0xb5c5bf), paint2 = hex(0xc9d2c9), wood = hex(0x958d80);
      return pixels(W, H, (x, y, o) => {
        const b = Math.floor(y / bh), t = (y % bh) / bh;
        const peel = nz.fbm((x / W) * 4 + b * 7.3, (y / H) * 6, 4, 4) + (b % 3 === 1 ? 0.06 : 0) - (y > H * 0.8 ? 0.06 : 0);
        const fade = nz.fbm((x / W) * 2, (y / H) * 2, 2, 3);
        let c = mixc(paint, paint2, fade);
        c = mixc(c, [255, 252, 244], (1 - y / H) * 0.12);
        const bare = peel < 0.36;
        if (bare) c = woodTone(nz, x, y, W, H, wood);
        else if (peel < 0.39) c = mixc(c, [110, 104, 96], 0.45);
        // Board lip: shadow at the top of each board, brighter at its thick bottom edge.
        const lip = t < 0.07 ? 0.62 + t * 3 : 1 - (1 - t) * 0.08;
        c = c.map((v) => v * lip);
        // Nails every 40 cm with rust running down.
        const nx = (x + 30) % 102;
        if (nx < 3 && t > 0.82 && t < 0.92) c = [70, 52, 40];
        else if (nx < 3 && t > 0.9 && nz.noise(x * 0.2, b, 64) > 0.45) c = mixc(c, [120, 82, 55], 0.35);
        // Sand-splash and mildew near the ground.
        const low = smooth(H * 0.82, H, y);
        c = mixc(c, [140, 128, 108], low * (0.25 + nz.noise(x * 0.08, y * 0.08, 64) * 0.3));
        const v = 0.92 + (nz.noise(x * 0.5, y * 0.5, 256) - 0.5) * 0.08;
        o[0] = c[0] * v; o[1] = c[1] * v; o[2] = c[2] * v;
        o[3] = (t < 0.07 ? 0.1 : 0.25 + t * 0.7) - (bare ? 0.08 : 0);
      }, true);
    },
    // Vertical boards of the boathouse, grey with ghosts of red paint.
    shed(seed) {
      const nz = makeNoise(seed), W = 512, H = 1024, n = 9, bw = W / n;
      const wood = hex(0x8d877c), red = hex(0x8a4a3a);
      return pixels(W, H, (x, y, o) => {
        const b = Math.floor(x / bw), t = (x % bw) / bw;
        let c = woodTone(nz, y, x, H, W, wood);
        c = c.map((v) => v * (0.9 + ((b * 37) % 7) * 0.025));
        const ghost = nz.fbm((x / W) * 5, (y / H) * 3, 5, 3);
        if (ghost > 0.58) c = mixc(c, red, (ghost - 0.58) * 2.2);
        if (t < 0.05 || t > 0.97) c = c.map((v) => v * 0.35);
        const low = smooth(H * 0.85, H, y);
        c = mixc(c, [90, 84, 72], low * 0.4);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
        o[3] = t < 0.05 || t > 0.97 ? 0.1 : 0.6 + (nz.noise(x * 0.3, y * 0.02, 256) - 0.5) * 0.3;
      }, true);
    },
    shedIn(seed) { return painters.shed(seed + 3); },
    // Painted tongue-and-groove inside: narrow vertical boards over a skirting board.
    boards(seed, color, opt) {
      opt = opt || {};
      const nz = makeNoise(seed), W = 512, H = 1024, n = 20, bw = W / n;
      const paint = hex(color);
      return pixels(W, H, (x, y, o) => {
        const t = (x % bw) / bw;
        let c = paint.slice();
        const f = nz.fbm((x / W) * 3, (y / H) * 3, 3, 4);
        c = mixc(c, [255, 255, 250], (f - 0.5) * 0.3);
        // Sun bleaching from above, damp and grime from below.
        c = mixc(c, [92, 84, 70], smooth(0.75, 1, y / H) * 0.25);
        // Paint lifts in strips along the grain, not in round spots.
        if (opt.peel && nz.fbm((x / W) * 5, (y / H) * 8, 5, 4) + (nz.noise(x * 0.3, y * 0.015, 256) - 0.5) * 0.16 < 0.3) c = woodTone(nz, y, x, H, W, hex(0x9a8f7e));
        // Water stains: tea-coloured tide marks running down from the roof.
        const st = nz.fbm((x / W) * 2 + 9, (y / H) * 1.2, 2, 4);
        if (st > 0.62 && y < H * 0.6) c = mixc(c, [150, 120, 80], Math.min(0.35, (st - 0.62) * 3) * (1 - y / H));
        if (t < 0.06) c = c.map((v) => v * 0.6);
        // Skirting board and dado rail.
        if (y > H * 0.965) c = mixc(paint, [70, 64, 56], 0.4);
        else if (y > H * 0.955) c = c.map((v) => v * 0.55);
        if (opt.dado && Math.abs(y - H * 0.73) < 5) c = mixc(paint, [60, 52, 44], 0.35);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
        o[3] = t < 0.06 ? 0.2 : 0.6;
      }, true);
    },
    // Faded wallpaper over a painted dado; strips coming away at the seams.
    paper(seed, ground, ink, opt) {
      opt = opt || {};
      const nz = makeNoise(seed), W = 512, H = 1024;
      const g0 = hex(ground), k = hex(ink), dado = hex(opt.dado || 0x9c8f78);
      return pixels(W, H, (x, y, o) => {
        let c;
        if (y > H * 0.73) {
          const t = (x % 26) / 26;
          c = dado.slice();
          if (t < 0.07) c = c.map((v) => v * 0.65);
          if (y > H * 0.965) c = c.map((v) => v * 0.7);
        } else {
          c = g0.slice();
          // Stripes and small sprigs, all washed out by forty summers of light.
          const stripe = Math.abs(((x + 16) % 64) - 32);
          if (stripe < 2) c = mixc(c, k, 0.35);
          const cx = (x % 64) - 32, cy = ((y + (Math.floor(x / 64) % 2) * 40) % 80) - 40;
          const d = Math.hypot(cx, cy * 1.3);
          if (d < 7) c = mixc(c, k, 0.45 * (1 - d / 7));
          if (opt.flower && d > 9 && d < 12 && (Math.atan2(cy, cx) * 3) % 1 > 0.5) c = mixc(c, k, 0.25);
          // Seams lifting.
          const seam = x % 128;
          if ((seam < 4 || seam > 124) && nz.noise(3, y * 0.02, 64) > 0.4) c = mixc(c, [80, 70, 60], 0.35);
          const lift = nz.fbm((x / W) * 3, (y / H) * 4, 3, 4);
          if (lift < 0.3) c = mixc(hex(0xb7ab92), [140, 126, 104], nz.noise(x * 0.1, y * 0.1, 256));
          if (y > H * 0.715) c = c.map((v) => v * 0.6);
        }
        const st = nz.fbm((x / W) * 2 + 4, (y / H) * 1.4 + 2, 2, 4);
        if (st > 0.64 && y < H * 0.7) c = mixc(c, [140, 108, 70], Math.min(0.4, (st - 0.64) * 3));
        const f = nz.fbm((x / W) * 4, (y / H) * 4, 4, 3);
        c = c.map((v) => v * (0.88 + f * 0.2));
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
        o[3] = 0.5 + (y > H * 0.73 && (x % 26) < 2 ? -0.3 : 0);
      }, true);
    },
    // Hall: cream boards with paler squares where the pictures hung.
    hall(seed) {
      const base = painters.boards(seed, 0xd2c6a6, { dado: true });
      const g = base.map.getContext('2d'), r = RH.rng(seed + 5);
      g.save(); g.scale(base.map.width / 512, base.map.height / 1024); // drawn in the painter's 512x1024 frame
      for (let i = 0; i < 3; i++) {
        const w = 60 + r() * 70, h = 70 + r() * 60, x = 30 + r() * (512 - w - 60), y = 330 + r() * 140;
        g.fillStyle = 'rgba(244,236,212,.5)';
        g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(60,48,36,.5)';
        g.fillRect(x + w / 2 - 1, y - 10, 2, 3);
      }
      g.restore();
      return base;
    },
    // White tiles to shoulder height, cracked and some gone, paint above.
    tiles(seed, paint) {
      const nz = makeNoise(seed), W = 512, H = 1024, s = 512 / 20, top = H * 0.62;
      const p = hex(paint || 0xc9d0c4), r = RH.rng(seed);
      const gone = new Set();
      for (let i = 0; i < 18; i++) gone.add(Math.floor(r() * 20) + ',' + Math.floor(top / s + r() * ((H - top) / s)));
      return pixels(W, H, (x, y, o) => {
        let c;
        if (y < top) {
          c = mixc(p, [255, 255, 250], (nz.fbm(x / 128, y / 128, 4, 3) - 0.5) * 0.3);
          const st = nz.fbm(x / 200 + 2, y / 300, 3, 4);
          if (st > 0.6) c = mixc(c, [150, 120, 80], (st - 0.6) * 1.5);
          o[3] = 0.5;
        } else {
          const tx = Math.floor(x / s), ty = Math.floor(y / s), fx = (x % s) / s, fy = (y % s) / s;
          c = hex(0xe8e4d8);
          c = mixc(c, [200, 196, 180], nz.noise(tx * 3.1, ty * 2.7, 256) * 0.4);
          if (fx < 0.08 || fy < 0.08) c = [150, 146, 134];
          if (gone.has(tx + ',' + ty)) c = mixc([120, 112, 96], [90, 84, 72], nz.noise(x * 0.2, y * 0.2, 256));
          if (Math.abs(y - top) < 6) c = [196, 190, 176];
          o[3] = fx < 0.08 || fy < 0.08 ? 0.3 : 0.6;
        }
        if (y > H * 0.965) c = c.map((v) => v * 0.6);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
      }, true);
    },
    // Floorboards, 2 m tile: honey pine gone grey, sand gritted into the gaps, a dark water patch.
    floor(seed, tint) {
      const nz = makeNoise(seed), W = 512, H = 512, bw = 36;
      const base = hex(tint || 0xa99478), r = RH.rng(seed);
      const ends = [];
      for (let i = 0; i < 20; i++) ends.push([Math.floor(r() * W), r() * W]);
      return pixels(W, H, (x, y, o) => {
        const b = Math.floor(y / bw), t = (y % bw) / bw;
        let c = woodTone(nz, x, y, W, H, base);
        c = c.map((v) => v * (0.88 + ((b * 53) % 9) * 0.025));
        const wear = nz.fbm(x / 170, y / 170, 3, 4);
        c = mixc(c, [196, 182, 156], smooth(0.5, 0.75, wear) * 0.35);
        const damp = nz.fbm(x / 128 + 5, y / 128, 4, 4);
        if (damp > 0.63) c = mixc(c, [70, 60, 48], (damp - 0.63) * 2);
        const end = ends[b % ends.length];
        const gap = t < 0.06 || Math.abs(x - end[0]) < 2 || Math.abs(x - (end[0] + 256) % W) < 2;
        if (gap) c = mixc([60, 52, 42], [196, 178, 140], nz.noise(x * 0.3, y * 0.3, 256));
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
        o[3] = gap ? 0.15 : 0.55 + (nz.noise(x * 0.05, y, 64) - 0.5) * 0.15;
      }, true);
    },
    // Kitchen lino: a faded green and cream check worn through to the boards.
    lino(seed) {
      const nz = makeNoise(seed), W = 512, H = 512, s = 512 / 7;
      const fc = painters.floor(seed + 1).map, fw = fc.width, fh = fc.height;
      const fl = fc.getContext('2d').getImageData(0, 0, fw, fh).data;
      return pixels(W, H, (x, y, o) => {
        const chk = (Math.floor(x / s) + Math.floor(y / s)) % 2;
        let c = chk ? hex(0xcfc6a8) : hex(0x8fa08a);
        c = mixc(c, [240, 236, 220], (nz.fbm(x / 128, y / 128, 4, 3) - 0.4) * 0.4);
        const worn = nz.fbm(x / 100, y / 100, 5, 5);
        const i = (Math.min(fh - 1, Math.floor((y * fh) / H)) * fw + Math.min(fw - 1, Math.floor((x * fw) / W))) * 4;
        if (worn < 0.34) { c = [fl[i], fl[i + 1], fl[i + 2]]; o[3] = 0.3; }
        else if (worn < 0.37) { c = c.map((v) => v * 0.6); o[3] = 0.6; }
        else o[3] = 0.55;
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
      }, true);
    },
    // Cedar shingles, 1.2 m tile: silvered, some newer brown ones, lichen.
    shingle(seed) {
      const nz = makeNoise(seed), W = 512, H = 512, rows = 6, rh = H / rows, r = RH.rng(seed);
      const cuts = [];
      // Each shingle draws its own tone and brightness (a fixed cycle made diagonal stripes down the roof).
      const shade = [];
      for (let i = 0; i < rows; i++) { const row = [0], sh = []; let x = 0; while (x < W) { x += 22 + r() * 60; row.push(Math.min(W, x)); sh.push([Math.floor(r() * 5), 0.84 + r() * 0.3]); } cuts.push(row); shade.push(sh); }
      const tone = [hex(0x8a857c), hex(0x7d776d), hex(0x958e82), hex(0x7a6650), hex(0x6e6a63)];
      return pixels(W, H, (x, y, o) => {
        const row = Math.floor(y / rh), t = (y % rh) / rh, cs = cuts[row];
        let k = 0;
        while (k < cs.length - 1 && cs[k + 1] < x) k++;
        const edge = Math.min(x - cs[k], (cs[k + 1] || W) - x);
        const sh = shade[row][Math.min(k, shade[row].length - 1)];
        let c = tone[sh[0]].map((v) => v * sh[1]);
        c = woodTone(nz, y, x, H, W, c);
        const lich = nz.fbm(x / 40, y / 40, 13, 3);
        if (lich > 0.68) c = mixc(c, [170, 176, 150], 0.6);
        if (t > 0.85) c = c.map((v) => v * (1 - (t - 0.85) * 3));
        if (edge < 2) c = c.map((v) => v * 0.4);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
        o[3] = edge < 2 ? 0 : 0.3 + t * 0.6;
      }, true);
    },
    // Rough sawn sarking boards seen from inside the roof.
    sheath(seed) {
      const nz = makeNoise(seed), W = 512, H = 512;
      return pixels(W, H, (x, y, o) => {
        const t = (y % 64) / 64;
        let c = woodTone(nz, x, y, W, H, hex(0x6f6455));
        if (t < 0.04) c = [36, 30, 26];
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = t < 0.04 ? 0.1 : 0.6;
      }, true);
    },
    // Corrugated iron, 1 m tile: corrugations along u, paint chalked and rusting.
    tin(seed, paint) {
      const nz = makeNoise(seed), W = 512, H = 512, p = hex(paint);
      return pixels(W, H, (x, y, o) => {
        const wave = Math.sin((x / W) * TAU * 13);
        let c = p.map((v) => v * (0.85 + wave * 0.12));
        const rust = nz.fbm(x / 90, y / 160, 5, 5);
        if (rust > 0.55) c = mixc(c, [122, 70, 42], Math.min(1, (rust - 0.55) * 4));
        const run = nz.noise(x / 6, 0, 512 / 6);
        if (run > 0.82) c = mixc(c, [110, 64, 40], (run - 0.82) * 3 * (y / H));
        c = mixc(c, [200, 200, 190], (nz.fbm(x / 50, y / 50, 10, 3) - 0.5) * 0.3);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0.5 + wave * 0.45;
      }, true);
    },
    // Silver driftwood boards for the pier, fence and boats left bare.
    // Diamond mesh for a net, see-through between the twine.
    net() {
      const c = canvas(128, 128), g = c.getContext('2d');
      g.strokeStyle = '#6d8272'; g.lineWidth = 6; g.lineCap = 'round';
      for (let k = -4; k <= 8; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 128, 128); g.moveTo(k * 32, 0); g.lineTo(k * 32 - 128, 128); g.stroke(); }
      g.fillStyle = '#8a9c84'; for (let y = 0; y <= 8; y++) for (let x = 0; x <= 8; x++) if ((x + y) % 2 === 0) { g.beginPath(); g.arc(x * 16, y * 16, 5, 0, TAU); g.fill(); }
      return { map: c };
    },
    // Flat painted sheet for drums: sun-faded, blistered, rust running from the hoops.
    sheetmetal(seed, paint) {
      const W = 256, c = canvas(W, W), g = c.getContext('2d'), r = RH.rng(seed);
      g.fillStyle = '#' + paint.toString(16).padStart(6, '0'); g.fillRect(0, 0, W, W);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '235,228,205' : '30,34,34'},${0.03 + r() * 0.06})`; g.beginPath(); g.ellipse(r() * W, r() * W, 10 + r() * 40, 6 + r() * 26, r() * 3, 0, TAU); g.fill(); }
      const rust = (x, y, q) => { g.fillStyle = `rgba(${96 + r() * 40},${50 + r() * 22},28,${0.55 + r() * 0.35})`; g.beginPath(); for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU, d = q * (0.5 + r() * 0.7); g.lineTo(x + Math.cos(a) * d * 1.3, y + Math.sin(a) * d); } g.closePath(); g.fill(); };
      for (const y of [4, 86, 170, 250]) for (let i = 0; i < 26; i++) {
        const x = r() * W, l = 8 + r() * 44, gr = g.createLinearGradient(0, y, 0, y + l);
        gr.addColorStop(0, 'rgba(112,58,30,.55)'); gr.addColorStop(1, 'rgba(112,58,30,0)'); g.fillStyle = gr; g.fillRect(x, y, 1 + r() * 4, l);
        rust(x, y + (r() - 0.5) * 9, 2 + r() * 6);
      }
      for (let i = 0; i < 22; i++) rust(r() * W, r() * W, 1 + r() * 7);
      return { map: c };
    },
    drift(seed) {
      const nz = makeNoise(seed), W = 512, H = 512;
      return pixels(W, H, (x, y, o) => {
        let c = woodTone(nz, x, y, W, H, hex(0x9d958a));
        const crack = nz.noise(x / 30, y / 3, 512 / 30);
        if (crack > 0.8) c = c.map((v) => v * 0.55);
        c = mixc(c, [70, 64, 56], smooth(0.6, 0.8, nz.fbm(x / 80, y / 80, 6, 4)) * 0.3);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = crack > 0.8 ? 0.15 : 0.55;
      }, true);
    },
    // Salt-white trim paint flaking off grey wood.
    trim(seed) {
      const nz = makeNoise(seed), W = 256, H = 256;
      return pixels(W, H, (x, y, o) => {
        const peel = nz.fbm(x / 40, y / 60, 6, 4);
        let c = mixc(hex(0xe4e0d4), hex(0xcfcabb), nz.fbm(x / 80, y / 80, 3, 3));
        if (peel < 0.38) { c = woodTone(nz, x, y, W, H, hex(0x8e877c)); o[3] = 0.35; }
        else o[3] = 0.6;
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
      }, true);
    },
    // Whitewashed brick for the chimney, worn back to the red at the edges.
    brick(seed) {
      const nz = makeNoise(seed), W = 512, H = 512, bh = 512 / 13, bw = 512 / 4.4;
      return pixels(W, H, (x, y, o) => {
        const row = Math.floor(y / bh), off = row % 2 ? bw / 2 : 0;
        const fx = ((x + off) % bw) / bw, fy = (y % bh) / bh;
        const mortar = fx < 0.04 || fy < 0.1;
        let c = mortar ? [196, 190, 176] : mixc(hex(0x9c5e48), hex(0x7d4a3a), nz.noise((x + off) / bw * 3, row * 1.7, 64));
        const wash = nz.fbm(x / 50, y / 50, 10, 4);
        // A thin wash everywhere so the courses still read through; thicker where it hasn't weathered.
        const grain = nz.noise(x / 6, y / 6, 85);
        c = mixc(mixc(c, [150, 130, 116], 0.35), hex(0xd6d0c0), 0.5 + smooth(0.2, 0.7, wash) * 0.38 + (grain - 0.5) * 0.12);
        const soot = nz.fbm(x / 60 + 3, y / 200, 8, 3);
        c = mixc(c, [60, 54, 48], smooth(0.6, 0.8, soot) * 0.4);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = mortar ? 0.2 : 0.6;
      }, true);
    },
    // Rough stone blocks of the sea wall, weed on the seaward bottom.
    stone(seed) {
      const nz = makeNoise(seed), W = 512, H = 512, r = RH.rng(seed);
      const rows = [0, 92, 170, 268, 352, 440, 512], cuts = rows.map(() => { const a = [0]; let x = 0; while (x < W) { x += 60 + r() * 110; a.push(Math.min(W, x)); } return a; });
      return pixels(W, H, (x, y, o) => {
        let row = 0;
        while (row < rows.length - 2 && y >= rows[row + 1]) row++;
        const cs = cuts[row];
        let k = 0;
        while (k < cs.length - 1 && cs[k + 1] < x) k++;
        const edge = Math.min(x - cs[k], (cs[k + 1] || W) - x, y - rows[row], rows[row + 1] - y);
        let c = mixc(hex(0x9a958a), hex(0x7f7b72), nz.noise(k * 3.3 + row, row * 2.1, 64));
        c = c.map((v) => v * (0.8 + nz.fbm(x / 30, y / 30, 17, 4) * 0.4));
        c = mixc(c, [80, 82, 58], smooth(H * 0.6, H, y) * 0.55 * nz.fbm(x / 40, y / 40, 13, 3));
        if (edge < 4) c = c.map((v) => v * (0.45 + edge * 0.1));
        if (nz.noise(x / 3, y / 3, 512 / 3) > 0.9 && y > H * 0.7) c = [210, 205, 190];
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = edge < 4 ? edge / 8 : 0.55 + nz.fbm(x / 20, y / 20, 26, 3) * 0.3;
      }, true);
    },
    rock(seed) {
      const nz = makeNoise(seed), W = 256, H = 256;
      return pixels(W, H, (x, y, o) => {
        let c = mixc(hex(0x8a857b), hex(0x6a645b), nz.fbm(x / 60, y / 60, 4, 5));
        const lich = nz.fbm(x / 18, y / 18, 14, 3);
        if (lich > 0.66) c = mixc(c, [196, 190, 160], 0.55);
        if (nz.noise(x / 2, y / 2, 128) > 0.92) c = c.map((v) => v * 0.7);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = nz.fbm(x / 20, y / 20, 13, 4);
      }, true);
    },
    // Fine sand relief for close up: wind ripples and grain.
    sandBump(seed) {
      const nz = makeNoise(seed), W = 256, H = 256;
      return pixels(W, H, (x, y, o) => {
        const wob = nz.fbm(x / 64, y / 64, 4, 3) * 9;
        const rip = Math.sin(((y + wob * 6) / H) * TAU * 7) * 0.5 + 0.5;
        const g = nz.noise(x, y, 256);
        o[0] = o[1] = o[2] = 0;
        o[3] = rip * 0.55 + g * 0.45;
      }, true);
    },
    sand(seed) {
      const nz = makeNoise(seed), W = 256, H = 256;
      return pixels(W, H, (x, y, o) => {
        let c = mixc(hex(0xd0bf9d), hex(0xbfab86), nz.fbm(x / 64, y / 64, 4, 4));
        c = c.map((v) => v * (0.94 + nz.noise(x, y, 256) * 0.1));
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = nz.noise(x * 0.5, y * 0.5, 128);
      }, true);
    },
    // Hull planks: faded blue topsides, white sheer strake, rust-red bottom paint, rust weeping from fastenings.
    hull(seed) {
      const nz = makeNoise(seed), W = 1024, H = 256, strakes = 9;
      return pixels(W, H, (x, y, o) => {
        const s = Math.floor((y / H) * strakes), t = ((y / H) * strakes) % 1;
        let c = s === 0 ? hex(0xd9d6cb) : s < 4 ? hex(0x5f7f8e) : hex(0x8a4f3c);
        c = mixc(c, [210, 206, 196], (nz.fbm(x / 200, y / 60, 5, 4) - 0.45) * 0.6);
        if (nz.fbm(x / 70, y / 30, 15, 4) < 0.34) c = woodTone(nz, x, y, W, H, hex(0x8f877a));
        if (t < 0.06) c = c.map((v) => v * 0.55);
        const nail = (x % 80) < 3 && t > 0.4 && t < 0.6;
        if (nail) c = [80, 50, 34];
        if ((x % 80) < 3 && t > 0.5 && nz.noise(x, s, 64) > 0.4) c = mixc(c, [130, 76, 44], 0.5);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = t < 0.06 ? 0.1 : 0.55;
      }, true);
    },
    // Car paint: mint over cream, sandblasted on the sea side, rust bubbling through.
    car(seed) {
      const nz = makeNoise(seed), W = 512, H = 256;
      return pixels(W, H, (x, y, o) => {
        let c = y < H * 0.45 ? hex(0xd9d3bf) : hex(0x8fb3a3);
        c = mixc(c, [225, 222, 210], nz.fbm(x / 120, y / 120, 4, 4) * 0.45);
        const rust = nz.fbm(x / 50, y / 50, 10, 5) + (y / H) * 0.25;
        if (rust > 0.72) c = mixc(c, [118, 66, 38], Math.min(1, (rust - 0.72) * 5));
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0.5 + (rust > 0.72 ? 0.2 : 0);
      }, true);
    },
    // Fabric: stripes faded by sun, a little dirty.
    stripes(seed, a, b, width, opt) {
      opt = opt || {};
      const nz = makeNoise(seed), W = 256, H = 256, ca = hex(a), cb = hex(b);
      return pixels(W, H, (x, y, o) => {
        const s = Math.floor((opt.across ? y : x) / width) % 2;
        let c = s ? ca : cb;
        c = mixc(c, [238, 234, 222], nz.fbm(x / 80, y / 80, 3, 3) * 0.35);
        c = c.map((v) => v * (0.92 + nz.noise(x * 0.7, y * 0.7, 256) * 0.1));
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0.5;
      }, true);
    },
    // A faded rug: border, field and a lozenge, worn bald in the middle.
    rug(seed, field, border) {
      const nz = makeNoise(seed), W = 256, H = 256, f = hex(field), b = hex(border);
      return pixels(W, H, (x, y, o) => {
        const e = Math.min(x, y, W - x, H - y);
        let c = e < 22 ? b : f;
        if (e > 26 && e < 32) c = b;
        const lz = Math.abs(x - 128) / 90 + Math.abs(y - 128) / 70;
        if (lz < 1 && lz > 0.85) c = b;
        if (lz < 0.4) c = mixc(f, b, 0.5);
        c = mixc(c, [214, 202, 178], smooth(0.4, 0.8, nz.fbm(x / 60, y / 60, 4, 4)) * 0.5);
        if (((x + y) % 4) === 0) c = c.map((v) => v * 0.93);
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 0.5;
      }, true);
    },
    // Palm trunk: rings of old leaf bases.
    bark(seed) {
      const nz = makeNoise(seed), W = 128, H = 256;
      return pixels(W, H, (x, y, o) => {
        const t = (y % 21) / 21;
        let c = mixc(hex(0x8a7d6c), hex(0x6b6052), nz.fbm(x / 30, y / 30, 4, 4));
        c = c.map((v) => v * (0.7 + t * 0.4));
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = t;
      }, true);
    },
  };

  // Palm frond with leaflets cut out by alpha. Green or dead brown.
  function frondCanvas(dead, seed) {
    const W = 64, H = 256, c = canvas(W, H), g = c.getContext('2d'), r = RH.rng(seed);
    g.clearRect(0, 0, W, H);
    for (let y = 6; y < H; y += 5) {
      const len = (W / 2 - 2) * Math.sin((y / H) * Math.PI * 0.9 + 0.2) * (0.75 + r() * 0.25);
      const col = dead ? `rgb(${130 + r() * 30},${104 + r() * 20},${70 + r() * 10})` : `rgb(${92 + r() * 30},${108 + r() * 25},${66 + r() * 16})`;
      g.strokeStyle = col;
      g.lineWidth = 2.6;
      for (const s of [-1, 1]) {
        if (r() < (dead ? 0.25 : 0.08)) continue;
        g.beginPath(); g.moveTo(W / 2, y); g.quadraticCurveTo(W / 2 + s * len * 0.6, y + 2, W / 2 + s * len, y + 10 + r() * 6); g.stroke();
      }
    }
    g.strokeStyle = dead ? '#7a6248' : '#6f7350';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
    return c;
  }

  // Jigsaw: a sailing-boat picture, two thirds done; the rest is bare table.
  function jigsawCanvas() {
    const W = 256, H = 192, c = canvas(W, H), g = c.getContext('2d'), r = RH.rng(77);
    const sky = g.createLinearGradient(0, 0, 0, H * 0.55);
    sky.addColorStop(0, '#9cb5c4'); sky.addColorStop(1, '#d9dccf');
    g.fillStyle = sky; g.fillRect(0, 0, W, H * 0.55);
    g.fillStyle = '#4f6f78'; g.fillRect(0, H * 0.55, W, H * 0.45);
    g.fillStyle = '#e8e4d6'; g.beginPath(); g.moveTo(120, 40); g.lineTo(120, 104); g.lineTo(168, 104); g.closePath(); g.fill();
    g.fillStyle = '#7a3a2c'; g.fillRect(100, 104, 80, 10);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(r() * W, H * 0.6 + r() * H * 0.4, 6 + r() * 10, 1); }
    // Grid of pieces; missing ones are cut away.
    const cols = 12, rows = 9, pw = W / cols, ph = H / rows;
    const img = g.getImageData(0, 0, W, H), d = img.data;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const done = i < 7 || (j > 5 && i < 10) || (i < 9 && j < 2) || r() < 0.12;
      for (let y = Math.floor(j * ph); y < (j + 1) * ph; y++) for (let x = Math.floor(i * pw); x < (i + 1) * pw; x++) {
        const k = (y * W + x) * 4;
        if (!done) d[k + 3] = 0;
        else if (x % pw < 1 || y % ph < 1) { d[k] *= 0.6; d[k + 1] *= 0.6; d[k + 2] *= 0.6; }
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // Calendar on the kitchen wall: crossed off up to the 17th.
  function calendarCanvas() {
    const c = canvas(128, 192), g = c.getContext('2d');
    g.fillStyle = '#e6dfcd'; g.fillRect(0, 0, 128, 192);
    g.fillStyle = '#6e8a8f'; g.fillRect(6, 6, 116, 70);
    g.fillStyle = '#c9c2a9'; g.beginPath(); g.arc(64, 52, 18, Math.PI, 0); g.fill();
    g.fillStyle = '#3a3630'; g.font = 'bold 15px Georgia, serif'; g.textAlign = 'center';
    g.fillText('AUGUST', 64, 96);
    g.strokeStyle = 'rgba(60,54,48,.5)'; g.lineWidth = 1;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) {
      const x = 8 + i * 16, y = 104 + j * 16, day = j * 7 + i - 2;
      g.strokeRect(x, y, 16, 16);
      if (day >= 1 && day <= 31) {
        g.fillStyle = '#4a443c'; g.font = '8px sans-serif'; g.fillText(String(day), x + 8, y + 10);
        if (day < 17) { g.strokeStyle = 'rgba(40,40,60,.75)'; g.beginPath(); g.moveTo(x + 3, y + 3); g.lineTo(x + 13, y + 13); g.moveTo(x + 13, y + 3); g.lineTo(x + 3, y + 13); g.stroke(); g.strokeStyle = 'rgba(60,54,48,.5)'; }
      }
    }
    return c;
  }

  function signCanvas(text) {
    const c = canvas(512, 128), g = c.getContext('2d'), nz = makeNoise(9);
    g.fillStyle = '#ddd6c4'; g.fillRect(0, 0, 512, 128);
    g.fillStyle = '#9a4a3a'; g.font = 'bold 44px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 66, 480);
    const img = g.getImageData(0, 0, 512, 128), d = img.data;
    for (let y = 0; y < 128; y++) for (let x = 0; x < 512; x++) {
      const k = (y * 512 + x) * 4, f = nz.fbm(x / 60, y / 60, 9, 4);
      if (f < 0.4) { d[k] = 150 + f * 60; d[k + 1] = 142 + f * 60; d[k + 2] = 128 + f * 50; }
      else if (f < 0.5) { d[k] = d[k] * 0.5 + 110; d[k + 1] = d[k + 1] * 0.5 + 104; d[k + 2] = d[k + 2] * 0.5 + 95; }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // Sand blown across a floor in a fan; alpha only.
  function fanCanvas(seed) {
    const W = 256, H = 256, nz = makeNoise(seed);
    return pixels(W, H, (x, y, o) => {
      const dx = (x - 128) / 128, dy = y / H;
      const ang = Math.abs(Math.atan2(dx, dy + 0.05));
      const reach = 0.65 + nz.fbm(ang * 3, 1, 8, 3) * 0.5;
      const k = clamp01(1 - dy / reach) * clamp01(1 - ang / 1.1) * (0.6 + nz.fbm(x / 30, y / 30, 9, 4) * 0.7);
      const c = mixc(hex(0xd5c6a5), hex(0xbfae8c), nz.noise(x / 6, y / 6, 64));
      o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = k;
    }, false);
  }

  // ---------------------------------------------------------------------------------------------
  // The world.
  // ---------------------------------------------------------------------------------------------
  class BeachWorld {
    constructor(THREE, arena) {
      this.THREE = THREE;
      this.arena = arena;
      const kit = (this.kit = RH.makeKit(THREE));
      const scene = (this.scene = new THREE.Scene());
      const data = arena.layout.beach || {};
      this.shore = (data.shore || arena.h / 2 - 150) * M;
      this.data = data;
      this.mirror = arena.symmetry === 'mirror';
      this.exposure = 0.76;
      this.texCache = new Map();
      this.mats = new Map();
      this.anim = [];
      this.uniforms = [];
      this.sunDir = new THREE.Vector3(-0.42, 0.78, 0.46).normalize();
      this.fogColor = new THREE.Color(0xd3dad8);
      scene.fog = new THREE.Fog(this.fogColor, 70, 330);
      scene.background = this.fogColor.clone();

      this.makeSky();
      this.makeLights();
      this.makeEnv();
      this.makeGround();
      this.makeSea();

      const B = (this.B = RH.makeBatch(kit));
      const G = (this.G = RH.makeBatch(kit)); // things that catch light but cast no shadow (glass, decals, sand)
      this.dunes = [];
      this.house();
      this.solids();
      this.decor();
      this.outskirts();
      B.build(scene);
      G.build(scene, false);
      this.grass();
      this.shafts();
      this.props = this.makeProps();
      if (RH.props) RH.props.dress('beach', this);
    }

    // ---- materials ----
    tex(name, make, repeat) {
      let t = this.texCache.get(name);
      if (!t) {
        const src = make();
        const THREE = this.THREE;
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
    // Textured material by name; painter args after the name.
    surf(name, opts) {
      const key = 's:' + name + JSON.stringify(opts || {});
      let m = this.mats.get(key);
      if (m) return m;
      const o = opts || {};
      const args = o.args || [name.length * 131 + 7];
      const t = this.tex((o.painter || name) + JSON.stringify(args), () => painters[o.painter || name](...args));
      m = new this.THREE.MeshStandardMaterial({ map: t.map, roughness: o.rough === undefined ? 0.9 : o.rough, metalness: o.metal || 0, color: o.color === undefined ? 0xffffff : o.color });
      if (t.bump && o.bump !== 0) { m.bumpMap = t.bump; m.bumpScale = o.bump || 1.5; }
      m.envMapIntensity = ENV;
      if (o.side) m.side = this.THREE.DoubleSide;
      if (o.alpha) { m.alphaTest = 0.5; m.side = this.THREE.DoubleSide; }
      this.mats.set(key, m);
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
    get M() {
      // The common palette, made once.
      if (this._m) return this._m;
      const s = (n, o) => this.surf(n, o);
      this._m = {
        clap: s('clap', { bump: 2.2 }),
        shed: s('shed', { bump: 2 }),
        shedIn: s('shedIn', { painter: 'shed', args: [44], color: 0xb8b0a4 }),
        trim: s('trim', { bump: 1 }),
        drift: s('drift', { bump: 1.6 }),
        wet: s('drift', { v: 'w', color: 0x6d675e, bump: 1.4 }),
        floor: s('floor', { bump: 1, args: [11, 0xa99478] }),
        floorPale: s('floorPale', { painter: 'floor', bump: 1, args: [12, 0xbcae94] }),
        lino: s('lino', { bump: 0.6, args: [13] }),
        shingle: s('shingle', { bump: 2.5, args: [14] }),
        sheath: s('sheath', { args: [15] }),
        tinGreen: s('tinGreen', { painter: 'tin', bump: 3, args: [16, 0x7f8f84], rough: 0.7, metal: 0.25 }),
        tinRust: s('tinRust', { painter: 'tin', bump: 3, args: [17, 0x8a6a58], rough: 0.75, metal: 0.25 }),
        brick: s('brick', { bump: 1.5, args: [18] }),
        stone: s('stone', { bump: 2, args: [19] }),
        rock: s('rock', { bump: 3, args: [20] }),
        hull: s('hull', { bump: 1.2, args: [21], side: true }),
        car: s('car', { args: [22], rough: 0.6, metal: 0.15 }),
        bark: s('bark', { bump: 2, args: [23] }),
        sand: s('sand', { args: [24] }),
        glass: this.col(0xc8d4d0, 0.08, 0, { transparent: true, opacity: 0.32, depthWrite: false, side: this.THREE.DoubleSide }),
        dark: this.col(0x1a1714, 0.95),
        iron: this.col(0x3a3532, 0.7, 0.4),
        rust: this.col(0x6e4a34, 0.9, 0.2),
        chrome: this.col(0x9a9890, 0.35, 0.7),
        enamel: this.col(0xd9d2bd, 0.45),
        white: this.col(0xe2ddcf, 0.6),
        crockery: this.col(0xe9e4d6, 0.35),
        black: this.col(0x24211e, 0.6),
        rope: this.col(0x9c8a66, 1),
        pileWood: this.col(0x7d776c, 0.95),
        weed: this.col(0x4a4a2e, 0.9),
        soot: this.col(0x15120f, 1),
        ash: this.col(0x8a857c, 1),
        cushion: this.col(0x8a9a8c, 1),
        linen: this.surf('linen', { painter: 'stripes', args: [30, 0xe6e1d3, 0xd9d4c4, 18], side: true }),
        blanket: this.surf('blanket', { painter: 'stripes', args: [31, 0x8b6f63, 0xa48d74, 20, { across: true }], side: true }),
        mattress: this.surf('mattress', { painter: 'stripes', args: [32, 0xd6cfbb, 0x9aa1a4, 8] }),
        towel: this.surf('towel', { painter: 'stripes', args: [33, 0xb06a5a, 0xe2dccb, 22, { across: true }], side: true }),
        canvasBlue: this.surf('canvasBlue', { painter: 'stripes', args: [34, 0x6f8fa0, 0xe0dccd, 26], side: true }),
        canvasGreen: this.surf('canvasGreen', { painter: 'stripes', args: [35, 0x7d9a82, 0xe2dccb, 20], side: true }),
        floral: this.surf('floral', { painter: 'paper', args: [36, 0xb8b29a, 0x8a7f62], color: 0xffffff }),
        rug: this.surf('rug', { painter: 'rug', args: [37, 0x9a6a58, 0x5e6a70] }),
        runner: this.surf('runner', { painter: 'rug', args: [38, 0x6a7a6c, 0x8e6a50] }),
      };
      // Salt-bleached patches and sand-grey grime up the foot of everything left out in the weather,
      // so long walls and boards stop reading as one tile repeated.
      const salt = [0.82, 0.76, 0.66];
      for (const [names, o] of [
        [['clap', 'shed', 'trim', 'sheath'], { amp: 0.12, scale: 0.3, grime: 0.4, gh: 0.9, tint: salt, rough: 0.12 }],
        [['drift', 'wet', 'pileWood', 'hull', 'bark'], { amp: 0.12, scale: 0.45, grime: 0.3, gh: 0.8, tint: salt, rough: 0.15 }],
        [['tinGreen', 'tinRust', 'iron', 'rust'], { amp: 0.14, scale: 0.45, grime: 0.35, gh: 0.8, tint: [0.72, 0.56, 0.44], rough: 0.25 }],
        [['brick', 'stone'], { amp: 0.14, scale: 0.35, grime: 0.4, gh: 0.9, tint: salt, rough: 0.12 }],
        [['rock'], { amp: 0.16, scale: 0.25, grime: 0.35, gh: 0.6, tint: [0.7, 0.68, 0.62], rough: 0.2 }],
        [['floor', 'floorPale', 'lino', 'shingle'], { amp: 0.1, scale: 0.4, grime: 0, rough: 0.15 }],
      ]) for (const n of names) RH.art.weather(this._m[n], o);
      return this._m;
    }
    // Interior wall face for a room.
    roomMat(room) {
      // Damp creeping up from the skirting, and walls a little uneven from bay to bay.
      return RH.art.weather(this.roomFace(room), { amp: 0.08, scale: 0.4, grime: 0.28, gh: 0.7, tint: [0.78, 0.72, 0.6], rough: 0.1 });
    }
    roomFace(room) {
      const s = (n, o) => this.surf(n, o);
      switch (room) {
        case 'kitchen': return s('kitchen', { painter: 'boards', args: [40, 0xaec2ad, { peel: true }], bump: 1 });
        case 'sunroom': return s('sunroom', { painter: 'boards', args: [41, 0xdcd7c8, { peel: true }], bump: 1 });
        case 'living': return s('living', { painter: 'paper', args: [42, 0xc7bfa4, 0x7d8a86, { dado: 0x8e9c94 }] });
        case 'hall': return s('hall', { args: [43], bump: 1 });
        case 'bedroom': return s('bedroom', { painter: 'paper', args: [44, 0xd0c3a8, 0x9a7a6a, { flower: true, dado: 0xa8998a }] });
        case 'kidsroom': return s('kidsroom', { painter: 'boards', args: [45, 0xa9bccb], bump: 1 });
        case 'bathroom': return s('bathroom', { painter: 'tiles', args: [46, 0xc4cfc6] });
        case 'laundry': return s('laundry', { painter: 'tiles', args: [47, 0xd3cbb8] });
        case 'porch': return s('porch', { painter: 'boards', args: [48, 0x9f9584, { peel: true }], bump: 1 });
        case 'boathouse': return this.M.shedIn;
        default: return this.M.clap;
      }
    }
    floorMat(room) {
      if (room === 'kitchen') return this.M.lino;
      if (room === 'bathroom' || room === 'laundry') return this.surf('bathfloor', { painter: 'lino', args: [49], color: 0xe6e2d8, bump: 0.5 });
      if (room === 'sunroom' || room === 'kidsroom') return this.M.floorPale;
      if (room === 'boathouse') return this.M.sand;
      return this.M.floor;
    }

    // Which room a sim point is in (null outside).
    roomAt(x, y) {
      for (const r of this.data.rooms || []) {
        const wx = x <= 0 ? x : -x;
        if (wx >= r.x0 && wx <= r.x1 && y >= r.y0 && y <= r.y1) return x <= 0 ? r.w : r.e;
      }
      return null;
    }

    // ---- sky, light, environment ----
    makeSky() {
      const THREE = this.THREE;
      const u = { uSun: { value: this.sunDir }, uTime: { value: 0 }, uHaze: { value: this.fogColor } };
      this.uniforms.push(u);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), new THREE.ShaderMaterial({
        uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; }',
        fragmentShader: `
          uniform vec3 uSun; uniform vec3 uHaze; uniform float uTime; varying vec3 vD;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a*n(p); p = p*2.07 + 3.1; a *= 0.5; } return s; }
          void main(){
            vec3 d = normalize(vD);
            float y = max(d.y, 0.0);
            // Bleached summer sky: pale at the horizon, a washed-out blue overhead.
            vec3 top = vec3(0.30, 0.46, 0.66), mid = vec3(0.62, 0.72, 0.80);
            vec3 c = mix(uHaze, mid, smoothstep(0.0, 0.18, y));
            c = mix(c, top, smoothstep(0.15, 0.9, y));
            float s = max(dot(d, uSun), 0.0);
            c += vec3(1.0, 0.93, 0.8) * (pow(s, 8.0) * 0.35 + pow(s, 64.0) * 0.6) + vec3(6.0) * smoothstep(0.9995, 0.99985, s);
            // High thin cloud streaks, drifting very slowly.
            vec2 q = d.xz / (d.y + 0.12);
            float cl = fbm(q * vec2(0.9, 2.6) + vec2(uTime * 0.004, 0.0));
            cl = smoothstep(0.52, 0.8, cl) * smoothstep(0.02, 0.2, y);
            c = mix(c, vec3(0.95, 0.95, 0.92), cl * 0.55);
            c = mix(c, uHaze, smoothstep(0.08, -0.02, d.y));
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      dome.frustumCulled = false;
      dome.renderOrder = -10;
      this.scene.add(dome);
      this.dome = dome;
    }

    makeLights() {
      const THREE = this.THREE, scene = this.scene, a = this.arena;
      scene.add(new THREE.HemisphereLight(0xd6e3ec, 0xb9a682, 0.28));
      const sun = new THREE.DirectionalLight(0xfff1dc, 4.6);
      const target = new THREE.Object3D();
      target.position.set(0, 0, 0);
      scene.add(target);
      sun.target = target;
      sun.position.copy(this.sunDir).multiplyScalar(90);
      sun.castShadow = true;
      sun.shadow.mapSize.set(4096, 4096);
      // Fit the shadow box round the arena (plus the tall things just outside it).
      const cam = sun.shadow.camera;
      sun.updateMatrixWorld();
      target.updateMatrixWorld();
      const look = new THREE.Matrix4().lookAt(sun.position, target.position, new THREE.Vector3(0, 1, 0));
      const inv = look.clone().invert();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const W = a.w * M / 2 + 4, H = a.h * M / 2 + 3;
      for (const x of [-W, W]) for (const z of [-H - 2, H]) for (const y of [0, 9]) {
        const p = new THREE.Vector3(x, y, z).sub(sun.position).applyMatrix4(inv);
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      }
      Object.assign(cam, { left: x0, right: x1, bottom: y0, top: y1, near: 20, far: 180 });
      cam.updateProjectionMatrix();
      sun.shadow.bias = -0.00025;
      sun.shadow.normalBias = 0.025;
      scene.add(sun);
    }

    // A tiny sky and sand world for reflections and soft fill.
    makeEnv() {
      const THREE = this.THREE, env = new THREE.Scene();
      const geo = new THREE.SphereGeometry(10, 24, 12), col = [];
      const pos = geo.attributes.position, c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) / 10;
        if (y > 0) c.setRGB(0.55 + 0.25 * (1 - y), 0.65 + 0.2 * (1 - y), 0.82, THREE.LinearSRGBColorSpace).multiplyScalar(1.1);
        else c.setRGB(0.55, 0.48, 0.36, THREE.LinearSRGBColorSpace);
        col.push(c.r, c.g, c.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 7.4, 6.4) }));
      sun.position.copy(this.sunDir).multiplyScalar(9);
      env.add(sun);
      this.envScene = env;
    }

    // ---- ground: one painted canvas over the play area, tiled grain for close up ----
    makeGround() {
      const THREE = this.THREE, a = this.arena;
      // Painted region in metres.
      const R = (this.groundRect = { x0: -44, x1: 44, z0: -27, z1: 23 });
      const SX = 160, SZ = 120, nx = 96, nz = 72;
      const geo = new THREE.PlaneGeometry(SX, SZ, nx, nz);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position, uv = geo.attributes.uv, uv1 = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i) - 18;
        pos.setXYZ(i, x, this.terrain(x, z), z);
        uv.setXY(i, (x - R.x0) / (R.x1 - R.x0), 1 - (z - R.z0) / (R.z1 - R.z0));
        uv1[i * 2] = x / 1.6; uv1[i * 2 + 1] = z / 1.6;
      }
      geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
      geo.computeVertexNormals();
      const paint = this.paintGround();
      const map = new THREE.CanvasTexture(paint.color);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const rough = new THREE.CanvasTexture(paint.rough);
      const grain = this.tex('sandBump', () => painters.sandBump(25)).bump;
      grain.channel = 1;
      const mat = new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, bumpMap: grain, bumpScale: 1.2, envMapIntensity: ENV });
      const ground = new THREE.Mesh(geo, mat);
      ground.receiveShadow = true;
      this.scene.add(ground);
    }

    // Height of the land outside the play area (inside it the ground is flat, as the sim is).
    terrain(x, z) {
      const a = this.arena, hw = a.w * M / 2, hn = -a.h * M / 2, hs = a.h * M / 2;
      const nz = this.tnoise || (this.tnoise = makeNoise(808));
      const dx = Math.max(0, Math.abs(x) - hw - 0.4);
      const dn = Math.max(0, hn - 1.4 - z);       // past the road
      let y = 0;
      // Dune banks behind the road and at both ends, lumpy.
      const lump = 0.6 + nz.fbm(x * 0.05 + 7, z * 0.05, 64, 4) * 0.9;
      y += smooth(0, 9, dn) * 5.5 * lump;
      const beachEnd = smooth(this.shore - 6, this.shore + 2, z);
      y += smooth(0.5, 10, dx) * 4.5 * lump * (1 - beachEnd * 0.6);
      // The road runs out through the dunes at both ends.
      if (z > hn - 2.2 && z < hn + 2.6) y *= smooth(hw + 6, hw + 18, Math.abs(x)) * 0.8 + 0.2 * smooth(hw, hw + 4, Math.abs(x));
      // Beyond the bound the beach shelves away under the sea.
      if (z > hs) y -= Math.min(4, (z - hs) * 0.16);
      return Math.max(y, -4);
    }

    paintGround() {
      const a = this.arena, R = this.groundRect, PPM = 18;
      const W = Math.round((R.x1 - R.x0) * PPM), H = Math.round((R.z1 - R.z0) * PPM);
      const shore = this.shore, nz = makeNoise(4242), r = RH.rng(99);
      const toPx = (x, z) => [(x - R.x0) * PPM, (z - R.z0) * PPM];
      const sim = (sx, sy) => toPx(sx * M, sy * M);
      const roadN = -a.h * M / 2 - 1.3, roadS = -16.5;
      const dry = hex(0xd2c19f), dry2 = hex(0xbfac88), wetC = hex(0x9e8f73), scrub = hex(0xb7ae94), asph = hex(0x5d5a55);
      const shoreAt = (x) => shore + 0.5 * Math.sin(x * 0.21 + 1.3) + 0.35 * Math.sin(x * 0.53);
      const base = pixels(W, H, (px, py, o) => {
        const x = R.x0 + px / PPM, z = R.z0 + py / PPM;
        const f = nz.fbm(x * 0.12, z * 0.12, 4096, 5), g = nz.noise(px * 0.7, py * 0.7, 4096);
        let c = mixc(dry, dry2, f);
        // Fine ripples on the dry upper beach.
        const rip = Math.sin((z * 5.5 + nz.fbm(x * 0.3, z * 0.3, 4096, 3) * 6)) * 0.5 + 0.5;
        c = c.map((v) => v * (0.97 + rip * 0.035 + (g - 0.5) * 0.07));
        // Scrubby, greyer ground towards the dunes.
        const north = smooth(-6, -15, z);
        c = mixc(c, scrub, north * (0.35 + f * 0.4));
        if (north > 0.3 && g > 0.93) c = c.map((v) => v * 0.7);
        // Wet sand by the water, a dark tidemark and a wrack line of weed above it.
        const sw = shoreAt(x);
        const wet = smooth(sw - 1.6, sw - 0.2, z);
        c = mixc(c, wetC, wet * (0.75 + f * 0.25));
        const wrack = Math.abs(z - (sw - 2.6 - nz.fbm(x * 0.2, 3, 4096, 3) * 1.2));
        const bits = nz.fbm(x * 1.6, z * 1.6, 4096, 3);
        if (wrack < 0.45 && bits > 0.5) c = mixc(c, bits > 0.62 ? [70, 66, 44] : [118, 104, 76], 0.75);
        if (wrack < 0.8 && g > 0.985) c = [232, 228, 216];
        // Road: cracked tarmac with sand blown across it in tongues.
        if (z > roadN && z < roadS) {
          let t = mixc(asph, [110, 106, 100], f * 0.5);
          if (Math.abs(z - (roadN + roadS) / 2) < 0.06 && Math.floor(x / 2.2) % 2 === 0 && nz.noise(x, 1, 4096) > 0.3) t = [190, 184, 160];
          if (Math.abs(z - roadS + 0.35) < 0.05) t = [170, 166, 150];
          const crack = Math.abs(nz.fbm(x * 0.8, z * 0.8, 4096, 3) - 0.5);
          if (crack < 0.012) t = [40, 38, 36];
          const tongue = nz.fbm(x * 0.18, z * 0.9, 4096, 4) + smooth(roadS - 1.5, roadS, z) * 0.4;
          c = mixc(t, c, smooth(0.45, 0.6, tongue));
          if (z < roadN + 0.25 || z > roadS - 0.15) c = mixc(c, dry2, 0.6);
        }
        o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
        // Roughness: wet sand is smoother.
        o[3] = 1 - wet * 0.55;
      }, true, true);
      const g = base.map.getContext('2d'), gr = base.bump.getContext('2d');

      // Soft shade on the sand where things have stood for years: hull, rocks, car, house, walls.
      const blob = (x, z, rx, rz, ang, alpha) => {
        g.save(); g.translate(x, z); g.rotate(ang); g.scale(1, rz / rx);
        const grd = g.createRadialGradient(0, 0, 0, 0, 0, rx);
        grd.addColorStop(0, `rgba(80,66,46,${alpha})`); grd.addColorStop(1, 'rgba(80,66,46,0)');
        g.fillStyle = grd; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
      };
      for (const o of a.statics) {
        if (o.bound || o.base > 0) continue;
        const [px, py] = sim(o.x, o.y);
        if (o.circle) blob(px, py, o.r * M * PPM * 1.9, o.r * M * PPM * 1.9, 0, 0.3);
        else if (['hull', 'car', 'boat', 'stone', 'log', 'shack', 'plank', 'dune', 'ridge'].includes(o.kind)) {
          blob(px, py, (o.w / 2 + 30) * M * PPM, (o.h / 2 + 30) * M * PPM, o.a, o.kind === 'plank' ? 0.12 : 0.22);
        }
      }
      // Sand piled against the walls of the house, paler and smoother.
      const hs = this.data.house || { x: 400, n: -320, s: 100 };
      g.globalAlpha = 0.5;
      for (let i = 0; i < 70; i++) {
        const side = i % 4, t = r();
        let sx, sy;
        if (side === 0) { sx = -hs.x + t * hs.x * 2; sy = hs.n - 14; } else if (side === 1) { sx = -hs.x - 14; sy = hs.n + t * (hs.s - hs.n); }
        else if (side === 2) { sx = hs.x + 14; sy = hs.n + t * (hs.s - hs.n); } else { sx = -hs.x + t * hs.x * 2; sy = hs.veranda + 10; }
        const [px, py] = sim(sx, sy);
        const grd = g.createRadialGradient(px, py, 0, px, py, 26 + r() * 20);
        grd.addColorStop(0, 'rgba(232,222,198,.7)'); grd.addColorStop(1, 'rgba(232,222,198,0)');
        g.fillStyle = grd; g.beginPath(); g.arc(px, py, 46, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      // A trodden path of crushed shell from the back door to the gate.
      g.strokeStyle = 'rgba(226,220,204,.55)'; g.lineWidth = 1.5 * PPM; g.lineCap = 'round';
      g.beginPath(); const p0 = sim(0, -330), p1 = sim(6, -380), p2 = sim(-4, -430), p3 = sim(0, -480);
      g.moveTo(...p0); g.bezierCurveTo(...p1, ...p2, ...p3); g.stroke();
      // Old tyre ruts by the car.
      g.strokeStyle = 'rgba(120,108,88,.18)'; g.lineWidth = 0.25 * PPM;
      for (const s of [-1, 1]) for (const k of [-0.8, 0.8]) {
        g.beginPath(); const [ax, ay] = sim(s * 520, -690 + k * 32); const [bx, by] = sim(s * 760, -655 + k * 32); const [cx, cy] = sim(s * 900, -690 + k * 32);
        g.moveTo(ax, ay); g.quadraticCurveTo(bx, by, cx, cy); g.stroke();
      }
      // Footprints: bare feet, alternating, from the steps to the water. The last ones hold water.
      for (const d of a.decor) {
        if (d.kind === 'tidepool') {
          const [px, py] = sim(d.x, d.y);
          for (let i = 0; i < 6; i++) {
            const ox = (r() - 0.5) * 2.4 * PPM, oy = (r() - 0.5) * 1.4 * PPM, rr = (0.4 + r() * 0.6) * PPM;
            g.fillStyle = 'rgba(70,84,78,.75)'; g.beginPath(); g.ellipse(px + ox, py + oy, rr * 1.4, rr, r() * 3, 0, TAU); g.fill();
            gr.fillStyle = 'rgba(30,30,30,1)'; gr.beginPath(); gr.ellipse(px + ox, py + oy, rr * 1.4, rr, 0, 0, TAU); gr.fill();
          }
        }
        if (d.kind !== 'footprints') continue;
        const pts = d.pts.map(([x, y]) => [x * M, y * M]);
        let acc = 0, left = 0;
        const step = 0.62, all = [];
        for (let i = 1; i < pts.length; i++) {
          const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = Math.hypot(bx - ax, bz - az);
          while (acc < len) {
            const t = acc / len, x = ax + (bx - ax) * t, z = az + (bz - az) * t, dir = Math.atan2(bz - az, bx - ax);
            all.push([x, z, dir]);
            acc += step;
          }
          acc -= len;
        }
        all.forEach(([x, z, dir], i) => {
          const s = i % 2 ? 1 : -1, ox = -Math.sin(dir) * 0.11 * s, oz = Math.cos(dir) * 0.11 * s;
          const [px, py] = toPx(x + ox, z + oz);
          const wetPrint = i >= all.length - 3;
          g.save(); g.translate(px, py); g.rotate(dir + Math.PI / 2 + (r() - 0.5) * 0.2);
          const k = PPM / 22;
          g.fillStyle = wetPrint ? 'rgba(70,74,66,.7)' : 'rgba(150,132,104,.55)';
          g.beginPath(); g.ellipse(0, 3 * k, 1.6 * k, 2.4 * k, 0, 0, TAU); g.fill();
          g.beginPath(); g.ellipse(0, -1.8 * k, 1.9 * k, 2.6 * k, 0, 0, TAU); g.fill();
          for (let tI = 0; tI < 4; tI++) { g.beginPath(); g.arc((-1.4 + tI * 0.95) * k * s * -1, -5 * k + Math.abs(tI - 1) * 0.3 * k, 0.55 * k, 0, TAU); g.fill(); }
          g.fillStyle = 'rgba(240,232,212,.4)';
          g.beginPath(); g.ellipse(1.6 * k, 0, 0.5 * k, 3 * k, 0, 0, TAU); g.fill();
          g.restore();
          if (wetPrint) { gr.fillStyle = 'rgba(60,60,60,1)'; gr.beginPath(); gr.arc(px, py, 3, 0, TAU); gr.fill(); }
        });
      }
      // Fade the painted sheet's edges into the plain sand of the land beyond.
      const edge = 3 * PPM;
      const fade = (x0, y0, x1, y1, gx0, gy0, gx1, gy1) => {
        const grd = g.createLinearGradient(gx0, gy0, gx1, gy1);
        grd.addColorStop(0, 'rgba(203,190,160,1)'); grd.addColorStop(1, 'rgba(203,190,160,0)');
        g.fillStyle = grd; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      };
      fade(0, 0, edge, H, 0, 0, edge, 0);
      fade(W - edge, 0, W, H, W, 0, W - edge, 0);
      fade(0, 0, W, edge, 0, 0, 0, edge);
      return { color: base.map, rough: base.bump };
    }

    // ---- the sea: one shader plane, waves rolling in and washing up the sand ----
    makeSea() {
      const THREE = this.THREE;
      const u = {
        uTime: { value: 0 }, uShore: { value: this.shore }, uSun: { value: this.sunDir },
        uDeep: { value: new THREE.Color(0x1f4f58) }, uShallow: { value: new THREE.Color(0x6c9c94) }, uSky: { value: new THREE.Color(0xb8c8d0) },
        uFog: { value: this.fogColor }, uFogNear: { value: 70 }, uFogFar: { value: 330 },
      };
      this.uniforms.push(u);
      const geo = new THREE.PlaneGeometry(900, 420, 1, 1);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, 0.07, this.shore - 4 + 210);
      const mat = new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `
          uniform float uTime, uShore, uFogNear, uFogFar; uniform vec3 uSun, uDeep, uShallow, uSky, uFog;
          varying vec3 vW;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a*n(p); p = p*2.03 + 1.7; a *= 0.5; } return s; }
          void main(){
            float t = uTime;
            float edge = uShore + 0.5*sin(vW.x*0.21 + 1.3) + 0.35*sin(vW.x*0.53);
            float d = vW.z - edge;
            // The wash runs up and draws back every few seconds.
            float swash = 0.85*sin(t*0.42) + 0.35*sin(t*0.19 + 2.0);
            float lace = (fbm(vec2(vW.x*0.6, t*0.25)) - 0.5) * 0.8;
            float e = d + swash + lace;
            float a = smoothstep(-0.1, 0.7, e);
            float depth = clamp(d / 30.0, 0.0, 1.0);
            vec3 col = mix(uShallow, uDeep, pow(depth, 0.5));
            vec2 p = vW.xz;
            float w1 = fbm(p*0.32 + vec2(t*0.04, t*0.10));
            float w2 = fbm(p*1.4 + vec2(-t*0.12, t*0.06));
            float w3 = fbm(p*0.32 + vec2(5.2, t*0.08));
            vec3 N = normalize(vec3((w1-0.5)*0.5 + (w2-0.5)*0.25, 1.0, (w3-0.5)*0.5 + (w2-0.5)*0.25));
            vec3 V = normalize(cameraPosition - vW);
            float fres = 0.03 + 0.97*pow(1.0 - max(dot(N, V), 0.0), 5.0);
            col = mix(col, uSky, fres * 0.75);
            vec3 R = reflect(-V, N);
            float spec = pow(max(dot(R, uSun), 0.0), 220.0) * 4.0 + pow(max(dot(R, uSun), 0.0), 18.0) * 0.08;
            // Lines of surf rolling in and breaking.
            float phase = d*0.38 - t*0.16 + fbm(vec2(vW.x*0.06, d*0.04))*1.8;
            float band = fract(phase);
            float crest = smoothstep(0.82, 0.96, band) * (1.0 - smoothstep(0.96, 1.0, band));
            float zone = smoothstep(0.5, 3.0, d) * (1.0 - smoothstep(10.0, 22.0, d));
            float fn = fbm(vec2(vW.x*0.8, d*1.3 - t*0.4));
            float foam = crest * zone * smoothstep(0.3, 0.6, fn);
            float front = smoothstep(0.0, 0.18, e) * (1.0 - smoothstep(0.18, 0.75, e));
            foam += front * smoothstep(0.32, 0.6, fbm(vec2(vW.x*1.6, vW.z*1.6 + t*0.2))) * 0.85;
            foam += smoothstep(0.58, 0.78, fbm(p*0.8 + vec2(0.0, -t*0.12))) * (1.0 - smoothstep(0.0, 7.0, d)) * 0.3;
            foam = clamp(foam, 0.0, 1.0);
            col = mix(col, vec3(0.9, 0.91, 0.87), foam);
            col += spec * vec3(1.0, 0.95, 0.85);
            float alpha = a * mix(0.45, 1.0, smoothstep(0.2, 6.0, d));
            alpha = max(alpha, foam * a);
            float dist = length(cameraPosition - vW);
            col = mix(col, uFog, smoothstep(uFogNear, uFogFar, dist));
            gl_FragColor = vec4(col, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const sea = new THREE.Mesh(geo, mat);
      sea.renderOrder = 1;
      this.scene.add(sea);
    }

    // ---- shared geometry ----
    // A wall slab whose texture spans 2 m across and the full wall height, so boards line up.
    slab(len, y0, y1, th, u0) {
      const g = new this.THREE.BoxGeometry(len, y1 - y0, th);
      const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, yc = (y0 + y1) / 2;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i) + yc, z = pos.getZ(i);
        if (Math.abs(nor.getZ(i)) > 0.5) uv.setXY(i, ((u0 + x) / TEX_W) * Math.sign(nor.getZ(i)), y / WALL_H);
        else if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, (u0 + z) / TEX_W, y / WALL_H);
        else uv.setXY(i, (u0 + x) / TEX_W, z / TEX_W);
      }
      return g;
    }
    // Displaced icosahedron: a believable boulder.
    rockGeo(seed, detail) {
      const THREE = this.THREE, nz = makeNoise(seed);
      const g = new THREE.IcosahedronGeometry(1, detail === undefined ? 2 : detail);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const k = 0.78 + nz.fbm(x * 1.3 + 5, y * 1.3 + z * 0.7, 64, 3) * 0.5;
        pos.setXYZ(i, x * k, y * k * (y < 0 ? 0.6 : 1), z * k);
      }
      const ng = g.toNonIndexed ? g : g;
      ng.computeVertexNormals();
      const uv = ng.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.7 + pos.getZ(i) * 0.3, pos.getY(i) * 0.7);
      return ng;
    }
    // Smooth sand mound: flat-topped at `h` over the w x d footprint, slumping away beyond it.
    moundGeo(w, d, h, skirt, seed) {
      const THREE = this.THREE, nz = makeNoise(seed);
      const W = w + skirt * 2, D = d + skirt * 2;
      const g = new THREE.PlaneGeometry(W, D, Math.max(8, Math.round(W * 3)), Math.max(6, Math.round(D * 3)));
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const ex = Math.max(0, Math.abs(x) - w / 2 + 0.25), ez = Math.max(0, Math.abs(z) - d / 2 + 0.25);
        const e = Math.hypot(ex, ez) / (skirt + 0.25);
        let y = h * Math.pow(clamp01(1 - e), 1.6);
        y += (nz.fbm(x * 0.6 + 3, z * 0.6, 64, 3) - 0.5) * 0.12 * h * (1 - e);
        if (e >= 1) y = -0.05;
        pos.setY(i, y);
        uv.setXY(i, x / 1.6, z / 1.6);
      }
      g.computeVertexNormals();
      return g;
    }
    // Hull surface: u from stern to bow, around from one gunwale down the keel to the other.
    hullGeo(L, beam, depth, opt) {
      opt = opt || {};
      const THREE = this.THREE, nu = 28, nv = 14;
      const pos = [], uv = [], idx = [];
      const half = (u) => (u < 0.25 ? 0.78 + u * 0.88 : Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.25) / 0.75, 2.2)))) * beam / 2;
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, b = Math.max(half(u), 0.02), dep = depth * (1 - 0.15 * u) + (u > 0.9 ? -(u - 0.9) * depth * 2 : 0);
        const sheer = 0.12 * depth * (Math.pow(u - 0.45, 2) * 4);
        for (let j = 0; j <= nv; j++) {
          const v = j / nv, ang = (v - 0.5) * Math.PI;
          const x = u * L - L / 2, z = Math.sin(ang) * b, y = depth + sheer - Math.pow(Math.cos(ang), 0.8) * dep;
          pos.push(x, y, z);
          uv.push(u * L / 7.5, v);
        }
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        if (opt.hole && opt.hole(i / nu, j / nv)) continue;
        const a = i * (nv + 1) + j, b = a + nv + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.userData.section = (u, v) => {
        const b = Math.max(half(u), 0.02), dep = depth * (1 - 0.15 * u), ang = (v - 0.5) * Math.PI;
        return [u * L - L / 2, depth + 0.12 * depth * (Math.pow(u - 0.45, 2) * 4) - Math.pow(Math.cos(ang), 0.8) * dep, Math.sin(ang) * b];
      };
      return g;
    }

    // Placement helper in a footprint frame; flips z for mirrored copies.
    placer(B, flip) {
      return (geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) =>
        B.add(geo, mat, x, y, flip ? -z : z, flip ? -(rx || 0) : rx, flip ? -(ry || 0) : ry, rz, sx, sy, sz);
    }

    // ---------------------------------------------------------------------------------------------
    // The house.
    // ---------------------------------------------------------------------------------------------
    house() {
      const THREE = this.THREE, B = this.B, G = this.G, Mt = this.M, a = this.arena;
      const hs = this.data.house || { x: 400, n: -320, s: 100, veranda: 232 };
      const r = RH.rng(31);
      const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

      // Floors, room by room.
      for (const room of this.data.rooms || []) {
        for (const side of [0, 1]) {
          const x0 = side ? -room.x1 : room.x0, x1 = side ? -room.x0 : room.x1;
          const name = side ? room.e : room.w;
          const w = (x1 - x0) * M, d = (room.y1 - room.y0) * M;
          const g = new THREE.PlaneGeometry(w, d);
          g.rotateX(-Math.PI / 2);
          const uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2, uv.getY(i) * d / 2);
          B.at(0, 0, 0);
          B.add(g, this.floorMat(name), (x0 + x1) / 2 * M, 0.022, (room.y0 + room.y1) / 2 * M);
        }
      }

      // Walls, openings and the furniture that stands as solids.
      for (const o of a.statics) {
        if (o.bound) continue;
        if (o.kind === 'plank' || o.kind === 'shack') this.wall(o);
        // A small high window is drawn once, from its head (its sill is a solid of its own).
        else if (o.kind === 'header') this.opening(o);
      }

      // Exterior trim: corner boards, a skirt of lattice where the house sits on its low stilts.
      B.at(0, 0, 0);
      const X = hs.x * M, N = hs.n * M, S = hs.s * M, T = 12 * M;
      for (const cx of [-X, X]) for (const cz of [N, S]) {
        B.add(this.kit.box(0.16, WALL_H + 0.05, 0.16, 0.6), Mt.trim, cx + Math.sign(cx) * (T / 2 + 0.02), WALL_H / 2, cz + Math.sign(cz - (N + S) / 2) * (T / 2 + 0.02));
      }
      const lattice = this.latticeMat();
      for (const [x0, z0, x1, z1] of [[-X, N, X, N], [-X, N, -X, S], [X, N, X, S]]) {
        const len = Math.hypot(x1 - x0, z1 - z0), along = z0 === z1;
        const out = along ? -1 : Math.sign(x0);
        B.add(box(len, 0.3, 0.03), lattice, (x0 + x1) / 2 + (along ? 0 : out * (T / 2 + 0.015)), 0.15, (z0 + z1) / 2 + (along ? out * (T / 2 + 0.015) : 0), 0, along ? 0 : Math.PI / 2);
        B.add(box(len, 0.08, 0.05), Mt.trim, (x0 + x1) / 2 + (along ? 0 : out * (T / 2 + 0.025)), 0.34, (z0 + z1) / 2 + (along ? out * (T / 2 + 0.025) : 0), 0, along ? 0 : Math.PI / 2);
      }

      this.veranda(hs);
      this.roof(hs);
      this.chimney();
      this.furniture();
    }

    latticeMat() {
      if (this._lattice) return this._lattice;
      const c = canvas(128, 64), g = c.getContext('2d');
      g.fillStyle = '#2a2520'; g.fillRect(0, 0, 128, 64);
      g.strokeStyle = '#cfc9b8'; g.lineWidth = 6;
      for (let i = -64; i < 192; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
      g.fillStyle = 'rgba(214,200,170,.9)'; g.fillRect(0, 44, 128, 20);
      const t = new this.THREE.CanvasTexture(c);
      t.colorSpace = this.THREE.SRGBColorSpace; t.wrapS = t.wrapT = this.THREE.RepeatWrapping; t.repeat.set(6, 1);
      this._lattice = new this.THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
      return this._lattice;
    }

    // Frame of reference for a wall-like rect: along its length, which way is in/out.
    wallFrame(o) {
      const along = o.w >= o.h, L = (along ? o.w : o.h) * M, T = (along ? o.h : o.w) * M;
      const ry = along ? 0 : -Math.PI / 2;
      // Local +z points to sim +y for an x wall, to sim -x for a y wall.
      const nx = along ? 0 : -1, ny = along ? 1 : 0;
      const off = (along ? o.h : o.w) / 2 + 18;
      const front = this.roomAt(o.x + nx * off, o.y + ny * off), back = this.roomAt(o.x - nx * off, o.y - ny * off);
      const u0 = (along ? o.x : o.y) * M - L / 2;
      return { along, L, T, ry, front, back, u0 };
    }
    faceMat(o, room) {
      if (room) return this.roomMat(room);
      return o.kind === 'shack' ? this.M.shed : this.M.clap;
    }

    // Plain wall: two slabs, each faced for its own side.
    wall(o) {
      const B = this.B, f = this.wallFrame(o);
      B.at(o.x * M, o.y * M, f.ry);
      const top = o.height * M;
      B.add(this.slab(f.L, 0, top, f.T / 2, f.u0), this.faceMat(o, f.front), 0, top / 2, f.T / 4);
      B.add(this.slab(f.L, 0, top, f.T / 2, f.u0), this.faceMat(o, f.back), 0, top / 2, -f.T / 4);
      // Wall plate along the top.
      B.add(new this.THREE.BoxGeometry(f.L, 0.06, f.T + 0.02), this.M.drift, 0, top + 0.03, 0);
    }

    // Door, window, broken hole: the wall above and below, frame, sash, glass and door leaves.
    opening(o) {
      const THREE = this.THREE, B = this.B, G = this.G, Mt = this.M, f = this.wallFrame(o);
      const r = RH.rng(Math.abs(Math.round(o.x * 13 + o.y * 7)) + 1);
      const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
      const L = f.L, T = f.T, label = o.label;
      const top = WALL_H, shed = o.kind === 'shack' || this.roomAt(o.x, o.y) === 'boathouse';
      const ext = !f.front || !f.back;
      const inSign = !f.front ? -1 : 1;            // which local z side is indoors
      const fm = this.faceMat(o, f.front), bm = this.faceMat(o, f.back);
      const slabs = (y0, y1) => {
        if (y1 - y0 < 0.01) return;
        B.add(this.slab(L, y0, y1, T / 2, f.u0), fm, 0, (y0 + y1) / 2, T / 4);
        B.add(this.slab(L, y0, y1, T / 2, f.u0), bm, 0, (y0 + y1) / 2, -T / 4);
      };
      B.at(o.x * M, o.y * M, f.ry);
      G.at(o.x * M, o.y * M, f.ry); // glass shares the opening's frame
      const paint = shed ? Mt.drift : Mt.trim;
      // Architrave round the opening on both faces.
      const casing = (y0, y1, sill) => {
        for (const s of [-1, 1]) {
          B.add(box(0.1, y1 - y0 + 0.1, T + 0.05), paint, s * (L / 2 + 0.03), (y0 + y1) / 2 + 0.03, 0);
        }
        B.add(box(L + 0.3, 0.12, T + 0.06), paint, 0, y1 + 0.06, 0);
        if (sill) B.add(box(L + 0.24, 0.05, T + 0.12), paint, 0, y0 - 0.02, 0);
      };

      if (label === 'window' || label === 'small') {
        // The head starts at 104, where the solid above the opening does, so no bullet slips through drawn wall.
        const y0 = (label === 'small' ? 62 : 24) * M, y1 = 104 * M;
        slabs(0, y0);
        slabs(y1, top);
        casing(y0, y1, true);
        // Two sashes, glazing bars, most panes smashed; a few shards hang on in the corners.
        const sash = box(0.05, 0.05, 0.05);
        const mid = (y0 + y1) / 2 + (r() - 0.5) * 0.1;
        const fallen = r() < 0.2;
        for (const [a0, a1, zoff] of [[y0, mid + 0.02, 0.02], [mid - 0.02, y1, -0.02]]) {
          if (fallen && a0 === y0) continue;
          B.add(box(L, 0.05, 0.05), paint, 0, a0 + 0.025, zoff);
          B.add(box(L, 0.05, 0.05), paint, 0, a1 - 0.025, zoff);
          for (const s of [-1, 1]) B.add(box(0.05, a1 - a0, 0.05), paint, s * (L / 2 - 0.025), (a0 + a1) / 2, zoff);
          const cols = L > 1.4 ? 3 : 2;
          for (let i = 1; i < cols; i++) B.add(box(0.025, a1 - a0, 0.03), paint, -L / 2 + (i * L) / cols, (a0 + a1) / 2, zoff);
          B.add(box(L, 0.025, 0.03), paint, 0, (a0 + a1) / 2, zoff);
          for (let i = 0; i < cols; i++) for (let j = 0; j < 2; j++) {
            const px0 = -L / 2 + (i * L) / cols + 0.03, px1 = -L / 2 + ((i + 1) * L) / cols - 0.03;
            const py0 = a0 + ((a1 - a0) * j) / 2 + 0.03, py1 = a0 + ((a1 - a0) * (j + 1)) / 2 - 0.03;
            this.shards(G, r, px0, px1, py0, py1, zoff, r() < 0.12);
          }
        }
        if (fallen) B.add(box(L - 0.05, 0.05, (mid - y0)), paint, (r() - 0.5) * 0.1, 0.05, inSign * 0.5, 0, r() - 0.5, 0);
        // Limp curtains on some windows, faded.
        if (!shed && r() < 0.55 && label !== 'small') {
          const cur = this.col(r() < 0.5 ? 0xc9c0a6 : 0xa9b4ad, 1, 0, { side: THREE.DoubleSide });
          const z = inSign * (T / 2 + 0.08);
          B.add(box(L + 0.3, 0.025, 0.025), Mt.iron, 0, y1 + 0.18, z);
          for (const s of [-1, 1]) if (r() < 0.8) this.curtain(B, cur, s * (L / 2 - 0.05), y1 + 0.16, z, 0.38 + r() * 0.2, y1 + 0.16 - (0.4 + r() * 0.2), r);
        }
        if (o.kind === 'header' && label === 'window') this.windowSeen = (this.windowSeen || []).concat([{ o, f, inSign, y0, y1 }]);
        return;
      }

      if (label === 'hole') {
        // Knocked or rotted through: boards snapped at ragged lengths, studs and lath showing.
        const y1 = 104 * M;
        slabs(y1 + 0.25, top);
        const studs = [-L / 2 + 0.04, L / 2 - 0.04];
        for (const x of studs) B.add(box(0.08, top, 0.1), Mt.drift, x, top / 2, 0);
        B.add(box(L, 0.1, 0.1), Mt.drift, 0, y1 + 0.2, 0);
        for (const s of [-1, 1]) for (let i = 0; i < 14; i++) {
          const y = 0.1 + i * 0.2 + r() * 0.05;
          if (y > y1 + 0.15) break;
          const len = 0.05 + r() * 0.45, side = r() < 0.5 ? 1 : -1;
          B.add(box(len, 0.16, 0.025), side === inSign ? fm : fm, s * (L / 2 - len / 2), y, side * (T / 2 - 0.012), 0, 0, (r() - 0.5) * 0.2);
        }
        for (let i = 0; i < 7; i++) B.add(box(0.03, 0.4 + r() * 0.6, 0.012), Mt.drift, (r() - 0.5) * L * 0.8, y1 + 0.1 - r() * 0.2, (r() - 0.5) * T, 0, 0, (r() - 0.5) * 0.9);
        // The wreckage on the floor, both sides.
        for (let i = 0; i < 12; i++) {
          const len = 0.3 + r() * 0.9;
          B.add(box(len, 0.025, 0.14), r() < 0.5 ? Mt.drift : fm, (r() - 0.5) * L * 1.2, 0.04 + r() * 0.05, (r() - 0.5) * 1.6, (r() - 0.5) * 0.2, r() * 3, (r() - 0.5) * 0.2);
        }
        return;
      }

      // Doors: frame, a transom of broken glass and the leaves.
      const dh = 84 * M, y1 = 104 * M;
      slabs(y1, top);
      casing(0, y1, false);
      B.add(box(L, 0.06, T + 0.02), paint, 0, dh, 0);
      if (label !== 'barn') {
        for (let i = 0; i < 3; i++) this.shards(G, r, -L / 2 + (i * L) / 3 + 0.04, -L / 2 + ((i + 1) * L) / 3 - 0.04, dh + 0.06, y1 - 0.04, 0, false);
        for (let i = 1; i < 3; i++) B.add(box(0.03, y1 - dh, 0.04), paint, -L / 2 + (i * L) / 3, (dh + y1) / 2, 0);
        // Threshold, worn hollow.
        B.add(box(L, 0.03, T + 0.06), Mt.drift, 0, 0.015, 0);
      }
      if (!ext && label === 'door') return; // inside: open cased doorways
      const leafW = label === 'barn' ? L / 2 : L / 2 - 0.02;
      const leafH = label === 'barn' ? 104 * M - 0.05 : dh - 0.03;
      const glazed = label === 'french';
      const leafMat = shed ? Mt.shed : this.doorMat();
      const states = label === 'french' ? ['open', 'hanging'] : label === 'barn' ? ['open', 'down'] : [['open', 'gone', 'ajar'][Math.floor(r() * 3)], ['open', 'open', 'hanging', 'gone'][Math.floor(r() * 4)]];
      states.forEach((state, k) => {
        if (state === 'gone') {
          // Lying on the floor inside, or blown off the veranda.
          if (r() < 0.6) this.leaf(B, leafMat, paint, leafW, leafH, glazed, 0, 0.04, inSign * (0.9 + r() * 0.4), -Math.PI / 2, r() * 1.5, 0, r);
          return;
        }
        const hx = (k === 0 ? -1 : 1) * (L / 2 - 0.02);
        const swing = state === 'open' ? 1.75 + r() * 0.25 : state === 'ajar' ? 1.2 : 1.45;
        const open = (k === 0 ? 1 : -1) * swing * -inSign;
        const tilt = state === 'hanging' ? 0.22 : state === 'down' ? 0 : 0;
        if (state === 'down') {
          this.leaf(B, leafMat, paint, leafW, leafH, glazed, hx * 0.4, leafH / 2 - 0.15, -inSign * 0.9, 0.5 * -inSign, 0.3, 0.05, r);
          return;
        }
        if (o.x > 0 && Math.abs(o.x * M - 7.85) < 0.3 && Math.abs(o.y * M - 2.5) < 0.3 && k === 1) {
          // The creaking door: its own mesh so it can move.
          const g = new THREE.Group();
          this.leafMesh(g, leafMat, paint, leafW, leafH, glazed, r);
          const pivot = new THREE.Group();
          pivot.add(g);
          g.position.set(-Math.sign(hx) * leafW / 2, leafH / 2 + (tilt ? -0.05 : 0.02), 0);
          const holder = new THREE.Group();
          holder.position.set(o.x * M, 0, o.y * M);
          holder.rotation.y = f.ry;
          pivot.position.set(hx, 0, inSign * T / 2);
          holder.add(pivot);
          this.scene.add(holder);
          this.anim.push((t) => { pivot.rotation.y = open * 0.55 + Math.sin(t * 0.37) * 0.08 + Math.sin(t * 0.91 + 1) * 0.03; });
          return;
        }
        const ry = open;
        const cx = hx + Math.cos(ry) * (-Math.sign(hx)) * leafW / 2;
        const cz = inSign * T / 2 + Math.sin(-ry) * (-Math.sign(hx)) * leafW / 2;
        this.leaf(B, leafMat, paint, leafW, leafH, glazed, cx, leafH / 2 + 0.02 - (tilt ? 0.06 : 0), cz, 0, ry, tilt * Math.sign(hx), r);
      });
    }

    doorMat() {
      return this.surf('door', { painter: 'boards', args: [60, 0x7f9aa3, { peel: true }], bump: 1 });
    }

    // A door leaf, placed in the current frame.
    leaf(B, mat, paint, w, h, glazed, x, y, z, rx, ry, rz, r) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      this.leafMesh(g, mat, paint, w, h, glazed, r);
      g.position.set(x, y, z);
      g.rotation.set(rx, ry, rz);
      g.updateMatrixWorld(true);
      g.traverse((m) => { if (m.isMesh) { const e = new THREE.Euler().setFromRotationMatrix(m.matrixWorld); const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld); const s = new THREE.Vector3().setFromMatrixScale(m.matrixWorld); B.add(m.geometry, m.material, p.x, p.y, p.z, e.x, e.y, e.z, s.x, s.y, s.z); } });
    }
    leafMesh(g, mat, paint, w, h, glazed, r) {
      const THREE = this.THREE, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const add = (geo, m, x, y, z) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh; };
      if (glazed) {
        add(box(w, 0.1, 0.045), paint, 0, h / 2 - 0.05, 0);
        add(box(w, 0.25, 0.045), paint, 0, -h / 2 + 0.125, 0);
        add(box(w, 0.06, 0.04), paint, 0, -h / 2 + 0.75, 0);
        for (const s of [-1, 1]) add(box(0.09, h, 0.045), paint, s * (w / 2 - 0.045), 0, 0);
        for (let j = 1; j < 4; j++) add(box(w - 0.1, 0.025, 0.03), paint, 0, -h / 2 + 0.75 + (j * (h - 0.85)) / 4, 0);
        add(box(0.025, h - 0.85, 0.03), paint, 0, 0.35, 0);
        add(box(w - 0.12, 0.45, 0.02), mat, 0, -h / 2 + 0.5, 0);
      } else {
        add(box(w, h, 0.045), mat, 0, 0, 0);
        for (const [py, ph] of [[h * 0.22, h * 0.32], [-h * 0.22, h * 0.36]]) for (const s of [-1, 1]) add(box(w * 0.32, ph, 0.012), mat, s * w * 0.21, py, 0.026);
      }
      add(new THREE.SphereGeometry(0.03, 8, 6), this.M.rust, w / 2 - 0.08, -0.05, 0.04);
    }

    // Glass left in a pane: a jagged shard or two hanging from an edge, or the pane still whole.
    shards(G, r, x0, x1, y0, y1, z, whole) {
      const THREE = this.THREE, Mt = this.M;
      if (whole) {
        const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
        G.add(g, Mt.glass, (x0 + x1) / 2, (y0 + y1) / 2, z);
        return;
      }
      const n = r() < 0.45 ? 0 : 1 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        const corner = Math.floor(r() * 4);
        const cx = corner % 2 ? x1 : x0, cy = corner < 2 ? y1 : y0;
        const sx = corner % 2 ? -1 : 1, sy = corner < 2 ? -1 : 1;
        const w = (x1 - x0) * (0.3 + r() * 0.6), h = (y1 - y0) * (0.3 + r() * 0.6);
        const pts = [cx, cy, z, cx + sx * w, cy, z, cx + sx * w * 0.2 * r(), cy + sy * h, z];
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
        G.add(g, Mt.glass, 0, 0, 0);
      }
    }

    // A hanging curtain: a pleated strip, still.
    curtain(B, mat, x, yTop, z, w, yBot, r) {
      const THREE = this.THREE, h = yTop - yBot;
      const g = new THREE.PlaneGeometry(w, h, 10, 4);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i);
        pos.setZ(i, Math.sin(px * 40) * 0.025 + (0.5 - py / h) * 0.02);
        if (py < -h / 2 + 0.05 && r() < 0.3) pos.setY(i, py + 0.06);
      }
      g.computeVertexNormals();
      B.add(g, mat, x, yBot + h / 2, z);
    }

    veranda(hs) {
      const THREE = this.THREE, B = this.B, Mt = this.M, a = this.arena, r = RH.rng(51);
      const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
      const X = hs.x * M + 0.25, S = hs.s * M + 0.06, E = hs.veranda * M, D = E - S;
      B.at(0, 0, 0);
      // Deck boards running out to the sea, gaps, a few missing or sprung.
      const bw = 0.14;
      for (let x = -X; x < X; x += bw + 0.012) {
        const k = r();
        if (k < 0.04) continue;
        const len = k < 0.08 ? D * (0.3 + r() * 0.5) : D;
        const lift = k > 0.97 ? 0.04 : 0;
        B.add(box(bw, 0.03, len), Mt.drift, x + bw / 2, 0.045 + lift, S + len / 2, lift ? 0.06 : 0, (r() - 0.5) * 0.01, 0);
      }
      for (let i = 0; i < 6; i++) B.add(box(2 * X, 0.08, 0.06), Mt.wet, 0, 0.0, S + (i * D) / 5);
      // Fascia and a lattice skirt along the front edge.
      B.add(box(2 * X, 0.16, 0.03), Mt.trim, 0, 0.0, E + 0.02);
      // Steps down at the openings in the rail.
      for (const sx of [-260, 260, 0]) {
        const w = sx === 0 ? 2.6 : 1.7;
        B.add(box(w, 0.04, 0.32), Mt.drift, sx * M, 0.02, E + 0.2, 0.02, (r() - 0.5) * 0.04, 0);
      }
      // Posts and rail come from the solids; the roof is drawn with the main roof.
      for (const o of a.statics) {
        if (o.kind === 'pillar') {
          const lean = o.x < -390 ? 0.05 : (r() - 0.5) * 0.015;
          B.at(o.x * M, o.y * M, 0);
          B.add(box(0.14, 2.62, 0.14), Mt.trim, Math.sin(lean) * 1.3, 1.31, 0, 0, 0, -lean);
          B.add(box(0.2, 0.1, 0.2), Mt.trim, 0, 0.05, 0);
          B.add(box(0.18, 0.08, 0.18), Mt.trim, Math.sin(lean) * 2.5, 2.58, 0);
        }
        if (o.kind === 'rail') {
          const along = o.w >= o.h, L = (along ? o.w : o.h) * M;
          B.at(o.x * M, o.y * M, along ? 0 : -Math.PI / 2);
          const rr = RH.rng(Math.round(o.x * 3 + o.y));
          const broken = rr() < 0.35 ? (rr() - 0.5) * L * 0.6 : null;
          if (broken === null) B.add(box(L, 0.05, 0.1), Mt.trim, 0, 0.9, 0);
          else {
            const l1 = L / 2 + broken - 0.05, l2 = L / 2 - broken - 0.05;
            B.add(box(l1, 0.05, 0.1), Mt.trim, -L / 2 + l1 / 2, 0.9, 0);
            B.add(box(l2, 0.05, 0.1), Mt.trim, L / 2 - l2 / 2 + Math.sin(0.35) * l2 * 0.5, 0.9 - Math.sin(0.35) * l2 / 2, 0, 0, 0, 0.35);
          }
          B.add(box(L, 0.05, 0.07), Mt.trim, 0, 0.12, 0);
          for (let x = -L / 2 + 0.07; x < L / 2; x += 0.13) {
            const k = rr();
            if (k < 0.12) continue;
            if (k < 0.18) { B.add(box(0.04, 0.75, 0.04), Mt.trim, x + 0.2, 0.03, 0.3 * (rr() - 0.5), Math.PI / 2, rr() * 3, 0); continue; }
            B.add(box(0.035, 0.76, 0.035), Mt.trim, x, 0.51, 0, 0, 0, (k - 0.5) * 0.06);
          }
        }
      }
    }

    // Main gable roof (ridge east-west over the hall), a lean-to over the veranda,
    // and the hole over the living room where the shingles went in a storm.
    roof(hs) {
      const THREE = this.THREE, B = this.B, Mt = this.M, r = RH.rng(61);
      const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
      const X = hs.x * M, N = hs.n * M, S = hs.s * M, ridgeZ = (N + S) / 2, half = (S - N) / 2;
      const pitch = 0.5, over = 0.45, eave = WALL_H + 0.06;
      const rise = Math.tan(pitch) * half, slopeLen = (half + over) / Math.cos(pitch);
      const hole = this.data.roofHole ? { x0: this.data.roofHole.x0 * M, x1: this.data.roofHole.x1 * M, z0: this.data.roofHole.y0 * M, z1: this.data.roofHole.y1 * M } : null;
      const inHole = (x, z) => hole && x > hole.x0 && x < hole.x1 && z > hole.z0 && z < hole.z1;
      const holeEdge = (x, z) => hole && x > hole.x0 - 0.6 && x < hole.x1 + 0.6 && z > hole.z0 - 0.5 && z < hole.z1 + 0.6;
      B.at(0, 0, 0);
      // Ceiling joists across, open to the rafters (there never was a ceiling).
      for (let x = -X + 0.3; x < X; x += 0.6) {
        if (inHole(x, (hole ? hole.z0 + hole.z1 : 0) / 2) && r() < 0.5) continue;
        B.add(box(0.05, 0.14, S - N), Mt.drift, x, eave + 0.07, ridgeZ);
      }
      B.add(box(2 * X + 0.6, 0.18, 0.05), Mt.drift, 0, eave + rise + 0.05, ridgeZ);
      for (const side of [-1, 1]) {
        // side -1 = north slope, +1 = south slope.
        const ang = side * pitch;
        const zc = ridgeZ + side * (half + over) / 2, yc = eave + rise - Math.tan(pitch) * (half + over) / 2;
        for (let x = -X - 0.1; x <= X + 0.1; x += 0.6) {
          let len = slopeLen, broken = false;
          if (side === 1 && inHole(x, (hole.z0 + hole.z1) / 2)) {
            const k = r();
            if (k < 0.3) continue;
            if (k < 0.6) broken = true;
          }
          if (!broken) B.add(box(0.05, 0.14, len), Mt.drift, x, yc, zc, ang, 0, 0);
          else {
            const l1 = len * (0.35 + r() * 0.2);
            B.add(box(0.05, 0.14, l1), Mt.drift, x, eave + rise - Math.sin(pitch) * l1 / 2, ridgeZ + Math.cos(pitch) * l1 / 2, pitch, 0, 0);
            B.add(box(0.05, 0.14, len * 0.35), Mt.drift, x + 0.02, eave - 0.3, S - 0.6, 1.25, 0, 0.1);
          }
        }
        // Sarking and shingles in courses; missing patches and the hole.
        const courses = Math.round(slopeLen / 0.2);
        for (let c = 0; c < courses; c++) {
          const s = (c + 0.5) / courses;
          const along = slopeLen * (1 - s);
          const zz = ridgeZ + side * Math.cos(pitch) * (slopeLen - along) , yy = eave + rise - Math.sin(pitch) * (slopeLen - along);
          let x = -X - over;
          while (x < X + over) {
            const seg = 0.6 + r() * 2.4, xe = Math.min(X + over, x + seg), xm = (x + xe) / 2;
            const gone = (side === 1 && inHole(xm, zz)) || r() < 0.025;
            const ragged = side === 1 && holeEdge(xm, zz) && r() < 0.5;
            if (!gone && !ragged) {
              B.add(box(xe - x, 0.025, 0.2), Mt.sheath, xm, yy + Math.cos(pitch) * 0.02, zz, ang, 0, 0);
              B.add(this.tiled(xe - x, 0.03, 0.26, 1.2), Mt.shingle, xm, yy + Math.cos(pitch) * 0.05, zz + side * 0.02, ang + side * 0.04, 0, 0);
            } else if (ragged || (!gone && r() < 0.5)) {
              B.add(box(xe - x, 0.025, 0.2), Mt.sheath, xm, yy + Math.cos(pitch) * 0.02, zz, ang, 0, 0);
            }
            x = xe;
          }
        }
        // Fascia and a gutter that has come away at one end.
        B.add(box(2 * X + 2 * over, 0.18, 0.03), Mt.trim, 0, eave + rise - Math.tan(pitch) * (half + over) - 0.04, ridgeZ + side * (half + over));
        if (side === 1) {
          const gz = ridgeZ + half + over + 0.08, gy = eave - 0.32;
          B.add(this.THREE.CylinderGeometry ? new THREE.CylinderGeometry(0.06, 0.06, X * 1.2, 8, 1, true) : null, Mt.rust, -X * 0.3, gy, gz, 0, 0, Math.PI / 2);
          B.add(new THREE.CylinderGeometry(0.06, 0.06, X * 0.8, 8, 1, true), Mt.rust, X * 0.62, gy - 0.9, gz + 0.1, 0, 0.1, Math.PI / 2 - 0.42);
        }
      }
      // Gable ends: clapboard triangles and barge boards.
      const gable = new THREE.Shape();
      gable.moveTo(-half - 0.05, 0); gable.lineTo(half + 0.05, 0); gable.lineTo(0, rise); gable.closePath();
      const gg = new THREE.ShapeGeometry(gable);
      const uv = gg.attributes.uv, pos = gg.attributes.position;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / TEX_W, (pos.getY(i) + WALL_H * 0.5) / WALL_H);
      for (const sx of [-1, 1]) {
        B.add(gg, Mt.clap, sx * (X + 0.07), eave, ridgeZ, 0, sx * Math.PI / 2, 0);
        B.add(gg, Mt.sheath, sx * (X - 0.01), eave, ridgeZ, 0, -sx * Math.PI / 2, 0);
        for (const side of [-1, 1]) B.add(box(0.04, 0.22, slopeLen), Mt.trim, sx * (X + over * 0.5), eave + rise / 2 - 0.12, ridgeZ + side * (half + over) / 2, side * pitch, 0, 0);
        // A vent louvre high in the gable.
        B.add(box(0.06, 0.5, 0.4), Mt.trim, sx * (X + 0.09), eave + rise * 0.55, ridgeZ, 0, 0, 0);
      }

      // Veranda roof: corrugated iron on rafters, one sheet lifted and bent, two gone.
      const vS = S, vE = hs.veranda * M + 0.15, yHi = eave - 0.12, yLo = 2.62;
      const vang = Math.atan2(yHi - yLo, vE - vS), vlen = Math.hypot(yHi - yLo, vE - vS);
      B.add(box(2 * X + 0.4, 0.16, 0.12), Mt.trim, 0, yLo - 0.02, 226 * M);
      B.add(box(2 * X + 0.4, 0.12, 0.08), Mt.drift, 0, yHi - 0.06, vS + 0.05);
      for (let x = -X - 0.1; x <= X + 0.2; x += 0.75) B.add(box(0.05, 0.12, vlen + 0.1), Mt.drift, x, (yHi + yLo) / 2, (vS + vE) / 2, vang, 0, 0);
      for (let x = -X - 0.2, i = 0; x < X + 0.2; x += 0.8, i++) {
        const k = r();
        if (k < 0.08) continue;
        if (i === 1) {
          B.add(this.tiled(0.84, 0.012, vlen * 0.55, 1), Mt.tinGreen, x + 0.42, yLo + 0.05, vE + 0.25, vang + 0.5, 0.06, 0.05);
          B.add(this.tiled(0.84, 0.012, vlen * 0.45, 1), Mt.tinGreen, x + 0.42, (yHi + yLo) / 2 + 0.25, vS + vlen * 0.25, vang, 0, 0);
          continue;
        }
        B.add(this.tiled(0.84, 0.012, vlen + 0.08, 1), Mt.tinGreen, x + 0.42, (yHi + yLo) / 2 + 0.08, (vS + vE) / 2, vang, (r() - 0.5) * 0.01, 0);
      }
    }

    // Box with texture tiled in metres (wraps kit.box).
    tiled(w, h, d, t) { return this.kit.box(w, h, d, t); }

    chimney() {
      const THREE = this.THREE, B = this.B, Mt = this.M, a = this.arena, r = RH.rng(71);
      const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
      const o = a.statics.find((s) => s.kind === 'chimney');
      if (!o) return;
      const w = o.w * M, d = o.h * M, H = o.height * M;
      B.at(o.x * M, o.y * M, 0);
      B.add(this.tiled(w, H, d, 1), Mt.brick, 0, H / 2, 0);
      // Stack up through the roof.
      B.add(this.tiled(w * 0.7, 3.8, d * 0.9, 1), Mt.brick, 0, H + 1.9, 0);
      B.add(box(w * 0.78, 0.12, d), Mt.stone, 0, H + 3.85, 0);
      for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(0.09, 0.12, s < 0 ? 0.42 : 0.2, 10), Mt.rust, s * 0.3, H + 4.05 + (s < 0 ? 0.1 : 0), 0);
      // Fireplace facing the living room: opening, soot, ash and a log that never caught.
      const fz = d / 2;
      B.add(box(0.9, 0.85, 0.05), Mt.soot, 0, 0.45, fz - 0.03);
      B.add(box(1.5, 0.08, 0.3), Mt.drift, 0, 1.15, fz + 0.12);
      B.add(box(1.3, 0.05, 0.5), Mt.stone, 0, 0.025, fz + 0.25);
      for (let i = 0; i < 3; i++) B.add(new THREE.CylinderGeometry(0.05, 0.06, 0.45, 8), i === 2 ? Mt.drift : Mt.soot, (i - 1) * 0.12, 0.1, fz - 0.15, 0, 0.3 * i, Math.PI / 2);
      B.add(box(0.6, 0.05, 0.25), Mt.ash, 0, 0.05, fz - 0.12);
      // On the mantel: a stopped clock, two candlesticks, a shell, and a photograph face down.
      B.add(box(0.22, 0.26, 0.1), Mt.drift, 0, 1.32, fz + 0.12);
      B.add(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 16), Mt.white, 0, 1.33, fz + 0.18, Math.PI / 2, 0, 0);
      for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(0.015, 0.03, 0.22, 8), Mt.chrome, s * 0.55, 1.3, fz + 0.12);
      B.add(box(0.16, 0.012, 0.12), Mt.black, 0.32, 1.2, fz + 0.14, 0, 0.3, 0);
      B.add(new THREE.SphereGeometry(0.05, 8, 6), Mt.white, -0.3, 1.21, fz + 0.12, 0, 0, 0, 1.2, 0.6, 1);
      // Fire irons fallen over.
      B.add(new THREE.CylinderGeometry(0.01, 0.01, 0.7, 6), Mt.iron, 0.62, 0.03, fz + 0.3, 0, 0.4, Math.PI / 2);
    }

    // ---------------------------------------------------------------------------------------------
    // Furniture: drawn by label; the east copy of the same solid gets a different life.
    // ---------------------------------------------------------------------------------------------
    furniture() {
      const a = this.arena;
      for (const o of a.statics) {
        if (!o.label || o.bound) continue;
        const east = o.x > 0 && !(Math.abs(o.x) < 1);
        const flip = this.mirror && o.side === 1;
        this.B.at(o.x * M, o.y * M, -o.a);
        const put = this.placer(this.B, flip);
        const w = o.w * M, d = o.h * M, H = o.height * M;
        const r = RH.rng(Math.abs(Math.round(o.x * 17 + o.y * 3)) + 9);
        switch (o.label) {
          case 'kitchen': east ? this.bookshelf(put, w, d, H, r, true) : this.kitchen(put, w, d, H, r); break;
          case 'fridge': east ? this.bookshelf(put, w, d, H, r, false) : this.fridge(put, w, d, H, r); break;
          case 'dining': east ? this.cardTable(put, w, d, H, r) : this.dining(put, w, d, H, r); break;
          case 'coffee': this.coffee(put, w, d, H, r); break;
          case 'armchair': this.armchair(put, w, d, H, r); break;
          case 'bed': this.bed(put, w, d, H, r, east); break;
          case 'wardrobe': this.wardrobe(put, w, d, H, r); break;
          case 'tub': east ? this.freezer(put, w, d, H, r) : this.tub(put, w, d, H, r); break;
          case 'bench': this.bench(put, w, d, H, r); break;
          default: break;
        }
      }
      this.B.at(0, 0, 0);
      this.rooms();
    }

    kitchen(put, w, d, H, r) {
      const THREE = this.THREE, Mt = this.M, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const cab = this.surf('cabinet', { painter: 'boards', args: [62, 0x9fb5a4, { peel: true }], bump: 1 });
      // Units along the wall (local z runs along the wall here; w is the depth).
      put(box(w, H - 0.06, d), cab, 0, (H - 0.06) / 2, 0);
      put(box(w + 0.04, 0.05, d + 0.02), this.col(0xb8b4a4, 0.5), 0, H - 0.025, 0);
      // Doors and drawers on the room side, with their knobs; a dark toe space below.
      const run = d - 0.66, nd = Math.max(2, Math.round(run / 0.5)), dw = run / nd;
      put(box(0.02, 0.08, run), Mt.dark, w / 2 + 0.001, 0.05, -0.33);
      for (let i = 0; i < nd; i++) {
        const z = -d / 2 + (i + 0.5) * dw;
        put(box(0.022, H * 0.56, dw - 0.03), cab, w / 2 + 0.01, H * 0.4, z, 0, (i === 1 ? 0.12 : 0)); put(box(0.022, H * 0.15, dw - 0.03), cab, w / 2 + 0.01, H * 0.8, z);
        for (const [y, zz] of [[H * 0.58, z + dw * 0.36], [H * 0.8, z]]) put(new THREE.SphereGeometry(0.014, 10, 8), Mt.chrome, w / 2 + 0.034, y, zz);
      }
      // Sink under the window, a dripping tap gone dry.
      put(box(w * 0.7, 0.04, 0.6), Mt.enamel, 0.02, H + 0.005, -d * 0.12);
      put(new THREE.CylinderGeometry(0.015, 0.015, 0.25, 8), Mt.chrome, -w * 0.38, H + 0.12, -d * 0.12);
      put(box(0.16, 0.02, 0.02), Mt.chrome, -w * 0.3, H + 0.24, -d * 0.12);
      // Stove at the end, kettle on the back ring.
      const sz = d / 2 - 0.35;
      put(box(w + 0.02, H + 0.02, 0.62), Mt.enamel, 0, (H + 0.02) / 2, sz);
      for (const [px, pz] of [[-0.12, -0.15], [0.12, -0.15], [-0.12, 0.15], [0.12, 0.15]]) put(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 14), Mt.black, px, H + 0.03, sz + pz);
      put(box(0.06, 0.4, 0.62), Mt.enamel, -w / 2 + 0.03, H + 0.2, sz);
      put(new THREE.SphereGeometry(0.11, 14, 10), Mt.chrome, 0.1, H + 0.14, sz - 0.15, 0, 0, 0, 1, 0.85, 1);
      put(new THREE.CylinderGeometry(0.015, 0.025, 0.14, 6), Mt.chrome, 0.0, H + 0.17, sz - 0.08, 0.9, 0, 0);
      put(new THREE.TorusGeometry(0.07, 0.012, 6, 12, Math.PI), Mt.black, 0.1, H + 0.23, sz - 0.15);
      // Jars on the sill-side shelf, a tea towel over the oven rail.
      for (let i = 0; i < 4; i++) put(new THREE.CylinderGeometry(0.05, 0.05, 0.14 + r() * 0.06, 10), this.col([0xb9b19a, 0x8fa09a, 0xc9bfa4][i % 3], 0.4), -w * 0.3, H + 0.08, -d / 2 + 0.12 + i * 0.13);
      put(box(0.02, 0.32, 0.2), this.M.towel, w / 2 + 0.02, H - 0.25, sz);
    }

    fridge(put, w, d, H, r) {
      const THREE = this.THREE, Mt = this.M;
      put(new THREE.BoxGeometry(w, H - 0.05, d), Mt.enamel, 0, (H - 0.05) / 2, 0);
      put(new THREE.CylinderGeometry(w / 2, w / 2, d, 16, 1, false, 0, Math.PI), Mt.enamel, 0, H - 0.05, 0, Math.PI / 2, 0, -Math.PI / 2, 1, 1, 0.5);
      put(new THREE.BoxGeometry(0.03, 0.3, 0.05), Mt.chrome, w / 2 + 0.02, H * 0.6, d * 0.3);
      // A child's drawing held on with a magnet, curling.
      put(new THREE.BoxGeometry(0.005, 0.22, 0.17), this.col(0xe8e0c8, 1), w / 2 + 0.006, H * 0.72, -0.02, 0, 0, 0.08);
      put(new THREE.BoxGeometry(0.004, 0.06, 0.06), this.col(0x5f7f8e, 1), w / 2 + 0.009, H * 0.74, -0.02, 0, 0, 0.3);
    }

    bookshelf(put, w, d, H, r, low) {
      const THREE = this.THREE, Mt = this.M, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const wood = this.surf('shelfwood', { painter: 'floor', args: [63, 0x8a6e52], bump: 0.6 });
      put(box(w, H, 0.03), wood, 0, H / 2, -d / 2 + 0.015);
      put(box(w, H, 0.03), wood, 0, H / 2, d / 2 - 0.015);
      put(box(0.02, H, d), wood, -w / 2 + 0.01, H / 2, 0);
      const shelves = low ? 2 : 4;
      for (let s = 0; s <= shelves; s++) {
        const y = 0.04 + (s * (H - 0.06)) / shelves;
        put(box(w, 0.025, d), wood, 0, y, 0);
        if (s === shelves) continue;
        let z = -d / 2 + 0.05;
        while (z < d / 2 - 0.08) {
          const t = 0.025 + r() * 0.03, h = (H / shelves) * (0.55 + r() * 0.3);
          if (r() < 0.12) { z += 0.12; continue; }
          const lean = r() < 0.1 ? 0.4 : 0;
          put(box(w * 0.8, h, t), this.col([0x7a4a3a, 0x5f6e66, 0xa89a7a, 0x6a6458, 0x8a7a5a][Math.floor(r() * 5)], 0.9), 0, y + 0.012 + h / 2, z, lean, 0, 0);
          z += t + 0.005 + lean * 0.06;
        }
      }
      if (low) {
        // Shells, a jar of sea glass and a dead plant on top.
        for (let i = 0; i < 5; i++) put(new THREE.SphereGeometry(0.03 + r() * 0.03, 8, 6), Mt.white, (r() - 0.5) * w * 0.6, H + 0.02, (r() - 0.5) * d * 0.8, 0, 0, 0, 1.3, 0.6, 1);
        put(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 10), Mt.rust, 0, H + 0.07, d * 0.3);
        for (let i = 0; i < 6; i++) put(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 4), this.col(0x7a6a4e, 1), (r() - 0.5) * 0.04, H + 0.28, d * 0.3 + (r() - 0.5) * 0.04, (r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7);
      }
    }

    chair(put, x, z, ry, fallen, r) {
      const THREE = this.THREE, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const wood = this.surf('chairwood', { painter: 'trim', args: [64], color: 0xc8d0c6 });
      const parts = [
        [box(0.42, 0.04, 0.42), 0, 0.46, 0], [box(0.42, 0.5, 0.03), 0, 0.73, -0.2],
        [box(0.035, 0.46, 0.035), -0.19, 0.23, -0.19], [box(0.035, 0.46, 0.035), 0.19, 0.23, -0.19],
        [box(0.035, 0.46, 0.035), -0.19, 0.23, 0.19], [box(0.035, 0.46, 0.035), 0.19, 0.23, 0.19],
      ];
      const g = new THREE.Group();
      for (const [geo, px, py, pz] of parts) { const m = new THREE.Mesh(geo, wood); m.position.set(px, py, pz); g.add(m); }
      // A fallen chair lies on its back, legs to the table.
      if (fallen) { g.rotation.set(-Math.PI / 2 + 0.1, ry, 0); g.position.set(x, 0.22, z); }
      else { g.rotation.set(0, ry, 0); g.position.set(x, 0, z); }
      g.updateMatrixWorld(true);
      g.traverse((m) => {
        if (!m.isMesh) return;
        const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld), e = new THREE.Euler().setFromRotationMatrix(m.matrixWorld);
        put(m.geometry, m.material, p.x, p.y, p.z, e.x, e.y, e.z);
      });
    }

    dining(put, w, d, H, r) {
      const THREE = this.THREE, Mt = this.M, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const top = 0.76;
      const wood = this.surf('tablewood', { painter: 'floor', args: [65, 0x9a8264], bump: 0.6 });
      put(box(w, 0.04, d), wood, 0, top, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(box(0.06, top, 0.06), wood, sx * (w / 2 - 0.08), top / 2, sz * (d / 2 - 0.08));
      put(box(w * 0.7, 0.004, d * 0.85), this.M.linen, 0, top + 0.022, 0);
      // Laid for four: plates, cups, cutlery; one place left in a hurry.
      const places = [[-w * 0.28, -d * 0.3, 0], [w * 0.28, -d * 0.3, 0], [-w * 0.28, d * 0.3, Math.PI], [w * 0.28, d * 0.3, Math.PI]];
      places.forEach(([px, pz, rot], i) => {
        put(new THREE.CylinderGeometry(0.12, 0.1, 0.018, 18), Mt.crockery, px, top + 0.03, pz);
        put(box(0.012, 0.004, 0.18), Mt.chrome, px - 0.16, top + 0.026, pz);
        put(box(0.012, 0.004, 0.18), Mt.chrome, px + 0.16, top + 0.026, pz);
        if (i === 3) put(new THREE.CylinderGeometry(0.04, 0.035, 0.08, 12), Mt.crockery, px + 0.25, top + 0.06, pz + 0.2, Math.PI / 2, 0.6, 0);
        else put(new THREE.CylinderGeometry(0.04, 0.035, 0.08, 12), Mt.crockery, px + 0.18, top + 0.06, pz - Math.sign(pz) * 0.12);
      });
      put(new THREE.CylinderGeometry(0.06, 0.08, 0.2, 12), Mt.enamel, 0, top + 0.12, 0);
      put(new THREE.CylinderGeometry(0.02, 0.02, 0.07, 8), Mt.white, 0.18, top + 0.055, 0.05);
      // Chairs: three tucked in, one pushed back and fallen.
      this.chair(put, -w * 0.28, -d / 2 - 0.12, 0, false, r);
      this.chair(put, w * 0.28, -d / 2 - 0.12, 0.08, false, r);
      this.chair(put, -w * 0.28, d / 2 + 0.12, Math.PI, false, r);
      this.chair(put, w * 0.36, d / 2 + 0.85, Math.PI - 0.5, true, r);
    }

    cardTable(put, w, d, H, r) {
      const THREE = this.THREE, Mt = this.M, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const top = 0.72;
      put(box(w * 0.8, 0.03, d * 0.9), this.col(0x5f6e5a, 1), 0, top, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(box(0.03, top, 0.03), Mt.iron, sx * w * 0.36, top / 2, sz * d * 0.4);
      // The puzzle, two thirds done, and the pieces that are left.
      const t = this.tex('jigsaw', jigsawCanvas, false);
      const pm = this.mats.get('jig') || new THREE.MeshStandardMaterial({ map: t.map, roughness: 0.8, alphaTest: 0.5 });
      this.mats.set('jig', pm);
      const pg = new THREE.PlaneGeometry(w * 0.62, d * 0.62);
      put(pg, pm, -0.04, top + 0.017, 0, -Math.PI / 2, 0, 0);
      for (let i = 0; i < 26; i++) put(box(0.035, 0.004, 0.035), this.col([0x9cb5c4, 0x4f6f78, 0xd9dccf, 0x7a3a2c][Math.floor(r() * 4)], 0.8), w * 0.22 + (r() - 0.5) * 0.25, top + 0.018, (r() - 0.5) * d * 0.7, 0, r() * 3, 0);
      put(box(0.32, 0.04, 0.24), this.col(0xc9bfa4, 0.8), -w * 0.42 + 0.1, top + 0.035, d * 0.32, 0, 0.3, 0);
      // Two wicker chairs, one turned to the window.
      const wick = this.col(0xb59e76, 1);
      for (const [cx, cz, ry] of [[-w * 0.2, -d / 2 - 0.3, 0.2], [w * 0.15, d / 2 + 0.35, Math.PI + 0.9]]) {
        put(new THREE.CylinderGeometry(0.28, 0.24, 0.42, 12), wick, cx, 0.21, cz);
        put(new THREE.CylinderGeometry(0.3, 0.3, 0.45, 12, 1, true, 0, Math.PI * 1.2), wick, cx, 0.6, cz, 0, ry, 0);
      }
    }

    coffee(put, w, d, H, r) {
      const THREE = this.THREE, Mt = this.M, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const wood = this.surf('tablewood', { painter: 'floor', args: [65, 0x9a8264], bump: 0.6 });
      put(box(w, 0.04, d), wood, 0, 0.42, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(box(0.05, 0.42, 0.05), wood, sx * (w / 2 - 0.06), 0.21, sz * (d / 2 - 0.06));
      // A cup with its saucer, a paperback face down, open at the same page for years.
      put(new THREE.CylinderGeometry(0.07, 0.065, 0.012, 14), Mt.crockery, 0.3, 0.447, 0.1);
      put(new THREE.CylinderGeometry(0.04, 0.035, 0.08, 12), Mt.crockery, 0.3, 0.49, 0.1);
      put(box(0.2, 0.025, 0.13), this.col(0x7a5a48, 0.9), -0.25, 0.455, -0.05, 0, 0, 0.1);
      put(box(0.1, 0.012, 0.13), this.col(0x7a5a48, 0.9), -0.15, 0.452, -0.05, 0, 0, -0.18);
      // The rug under it all.
      put(new THREE.PlaneGeometry(2.6, 1.9), Mt.rug, 0, 0.03, 0.2, -Math.PI / 2, 0, 0.03);
    }

    armchair(put, w, d, H, r) {
      const THREE = this.THREE, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const cloth = this.surf('chintz', { painter: 'paper', args: [66, 0x9aa38e, 0x6e5a4e, { flower: true }], color: 0xd8d4c4 });
      put(box(w * 0.8, 0.38, d * 0.8), cloth, 0, 0.19, 0.02);
      put(box(w * 0.8, 0.12, d * 0.65), cloth, 0, 0.44, 0.06, -0.04, 0, 0);
      put(box(w * 0.8, 0.55, 0.18), cloth, 0, 0.55, -d * 0.33, -0.12, 0, 0);
      for (const s of [-1, 1]) put(box(0.16, 0.3, d * 0.8), cloth, s * w * 0.36, 0.48, 0.02);
      // A cardigan over one arm.
      put(box(0.2, 0.06, 0.35), this.col(0x8a6a5a, 1), w * 0.36, 0.64, 0.05, 0, 0.3, 0.2);
    }

    bed(put, w, d, H, r, east) {
      const THREE = this.THREE, Mt = this.M, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const iron = this.col(0xd2ccbc, 0.5, 0.3);
      const bw = east ? w * 0.65 : w, bx = east ? -w * 0.17 : 0;
      // Iron bedstead, head against the wall (local -z).
      for (const s of [-1, 1]) {
        put(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 8), iron, bx + s * bw / 2, 0.5, -d / 2 + 0.03);
        put(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8), iron, bx + s * bw / 2, 0.35, d / 2 - 0.03);
      }
      put(new THREE.CylinderGeometry(0.018, 0.018, bw, 8), iron, bx, 0.98, -d / 2 + 0.03, 0, 0, Math.PI / 2);
      put(new THREE.CylinderGeometry(0.018, 0.018, bw, 8), iron, bx, 0.68, d / 2 - 0.03, 0, 0, Math.PI / 2);
      for (let i = 1; i < 6; i++) put(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 6), iron, bx - bw / 2 + (i * bw) / 6, 0.68, -d / 2 + 0.03);
      put(box(bw - 0.05, 0.2, d - 0.08), Mt.mattress, bx, 0.42, 0);
      // Sheet and blanket thrown back, rumpled, slipping off one side; pillow dented.
      const sheet = new THREE.PlaneGeometry(bw + 0.25, d * 0.62, 12, 10);
      const pos = sheet.attributes.position, nz = makeNoise(Math.floor(r() * 999));
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        let z = nz.fbm(x * 2 + 3, y * 2, 64, 3) * 0.16;
        if (Math.abs(x) > bw / 2) z -= (Math.abs(x) - bw / 2) * 2.2;
        if (y > d * 0.2) z += (y - d * 0.2) * 0.4;
        pos.setZ(i, z);
      }
      sheet.computeVertexNormals();
      put(sheet, east ? Mt.linen : Mt.blanket, bx + 0.05, 0.54, d * 0.13, -Math.PI / 2, 0, 0.05);
      put(box(bw * 0.7, 0.12, 0.34), Mt.linen, bx + (r() - 0.5) * 0.1, 0.58, -d / 2 + 0.25, 0, 0.1, 0);
      if (east) {
        // A small bed and a toy box beside it; a kite against the wall.
        put(box(w * 0.3, 0.4, 0.5), this.col(0xb3a37a, 0.9), w * 0.33, 0.2, d * 0.15);
        put(box(0.02, 0.9, 0.7), this.col(0xc9a24e, 1, 0, { side: THREE.DoubleSide }), w * 0.45, 0.8, -d / 2 + 0.2, 0, 0.4, 0.78);
      } else {
        // A bedside table with a glass of water dried to a ring, and slippers.
        put(box(0.4, 0.55, 0.38), this.surf('shelfwood', { painter: 'floor', args: [63, 0x8a6e52], bump: 0.6 }), -w / 2 - 0.3, 0.275, -d / 2 + 0.25);
        put(new THREE.CylinderGeometry(0.035, 0.03, 0.11, 10), Mt.glass, -w / 2 - 0.3, 0.61, -d / 2 + 0.2);
        for (const s of [-1, 1]) put(box(0.1, 0.05, 0.25), this.col(0x6a5a6e, 1), w / 2 + 0.1 + s * 0.07, 0.025, d * 0.1, 0, 0.2 + s * 0.1, 0);
      }
    }

    wardrobe(put, w, d, H, r) {
      const THREE = this.THREE, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const wood = this.surf('shelfwood', { painter: 'floor', args: [63, 0x8a6e52], bump: 0.6 });
      put(box(w, H - 0.1, d), wood, 0, (H - 0.1) / 2, 0);
      put(box(w + 0.04, 0.08, d + 0.04), wood, 0, H - 0.06, 0);
      // One door hanging open, a dress inside on its hanger.
      put(box(0.025, H - 0.25, d / 2), wood, w / 2 + d * 0.2, (H - 0.15) / 2, d * 0.45, 0, -1.1, 0);
      put(box(0.02, 1.1, 0.4), this.col(0x9a8fa6, 1), w / 2 - 0.08, H - 0.8, d * 0.18, 0, 0, 0.03);
    }

    tub(put, w, d, H, r) {
      const THREE = this.THREE, Mt = this.M;
      put(new THREE.CylinderGeometry(0.4, 0.34, w, 18, 1, true, 0, Math.PI), Mt.enamel, 0, 0.58, 0, 0, 0, Math.PI / 2, 1, 1, 0.85);
      put(new THREE.BoxGeometry(w, 0.02, 0.7), this.col(0xc9bfa4, 1), 0, 0.3, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(new THREE.SphereGeometry(0.05, 8, 6), Mt.iron, sx * (w / 2 - 0.2), 0.08, sz * 0.22);
      put(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 8), Mt.chrome, -w / 2 + 0.06, 0.75, 0);
      // Toilet and basin beside it, mirror cracked, towel stiff on the rail.
      put(new THREE.CylinderGeometry(0.17, 0.13, 0.4, 14), Mt.enamel, w / 2 - 0.3, 0.2, 1.2);
      put(new THREE.BoxGeometry(0.16, 0.4, 0.4), Mt.enamel, w / 2 - 0.12, 0.6, 1.2);
      put(new THREE.BoxGeometry(0.4, 0.1, 0.5), Mt.enamel, -w / 2 + 0.05, 0.85, 1.43);
      put(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 8), Mt.enamel, -w / 2 + 0.05, 0.42, 1.43);
    }

    freezer(put, w, d, H, r) {
      const THREE = this.THREE, Mt = this.M;
      // Twin-tub and a basket of washing never hung out.
      put(new THREE.BoxGeometry(w * 0.55, 0.85, d * 1.6), Mt.enamel, -w * 0.2, 0.425, 0);
      put(new THREE.CylinderGeometry(0.28, 0.22, 0.3, 14), this.col(0xb59e76, 1), w * 0.3, 0.15, d * 0.3);
      put(new THREE.BoxGeometry(0.4, 0.12, 0.3), Mt.linen, w * 0.3, 0.34, d * 0.3, 0.2, 0.4, 0.1);
    }

    bench(put, w, d, H, r) {
      const THREE = this.THREE, Mt = this.M, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      put(box(w, 0.06, d), Mt.drift, 0, H - 0.03, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(box(0.07, H, 0.07), Mt.drift, sx * (w / 2 - 0.06), H / 2, sz * (d / 2 - 0.06));
      // An outboard motor laid on its side, tins, a coil of rope.
      put(box(0.3, 0.35, 0.3), this.col(0x4a5a5e, 0.6, 0.3), -w * 0.25, H + 0.15, 0, 0, 0, Math.PI / 2);
      put(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8), Mt.iron, -w * 0.05, H + 0.07, 0, 0, 0, Math.PI / 2);
      put(new THREE.TorusGeometry(0.16, 0.035, 6, 16), Mt.rope, w * 0.3, H + 0.04, 0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 3; i++) put(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), Mt.rust, w * 0.1 + i * 0.13, H + 0.07, -0.05);
    }

    // Wall things inside: calendar, coat hooks, hall runner, pictures, the porch shoes come from decor.
    rooms() {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      B.at(0, 0, 0);
      const box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      // Kitchen calendar on the hall wall, stopped at August.
      const cal = this.tex('calendar', calendarCanvas, false);
      const calM = new THREE.MeshStandardMaterial({ map: cal.map, roughness: 0.9 });
      B.add(new THREE.PlaneGeometry(0.3, 0.45), calM, -200 * M, 1.6, -103 * M);
      // Hall runner and coat hooks by the back porch.
      B.add(new THREE.PlaneGeometry(14, 1.0), Mt.runner, 0, 0.03, -155 * M, -Math.PI / 2, 0, 0);
      B.add(box(0.03, 0.08, 1.2), Mt.drift, -44 * M + 0.02, 1.75, -262 * M);
      B.add(box(0.12, 0.9, 0.5), this.col(0x9a8a3e, 0.9), -44 * M + 0.1, 1.3, -270 * M, 0.02, 0, -0.05);
      B.add(new THREE.SphereGeometry(0.15, 10, 6, 0, TAU, 0, Math.PI / 2), this.col(0x6a5a4a, 1), -44 * M + 0.14, 1.66, -250 * M);
      // A picture fallen face down in the hall, glass in pieces round it.
      B.add(box(0.5, 0.02, 0.4), Mt.drift, 3.2, 0.04, -165 * M, 0, 0.3, 0);
      // Mirror in the bathroom, its silvering gone in a map of grey islands.
      B.add(box(0.02, 0.6, 0.45), this.col(0x8a918e, 0.25, 0.6), -164 * M + 0.012, 1.5, -240 * M);
    }

    // ---------------------------------------------------------------------------------------------
    // Everything outside that stands as a solid.
    // ---------------------------------------------------------------------------------------------
    solids() {
      const a = this.arena;
      for (const o of a.statics) {
        if (o.bound) continue;
        const flip = this.mirror && o.side === 1;
        const r = RH.rng(Math.abs(Math.round(o.x * 31 + o.y * 17)) + 3);
        switch (o.kind) {
          case 'stone': this.seawall(o, r); break;
          case 'pile': if (o.label !== 'tower') this.pile(o, r); break;
          case 'pierdeck': this.pier(o, r); break;
          case 'tower': this.tower(o, r); break;
          case 'boat': this.rowboat(o, r, flip); break;
          case 'hull': this.wreck(o, r, flip); break;
          case 'rock': this.boulder(o, r); break;
          case 'log': this.log(o, r); break;
          case 'palm': if (o.label === 'pine') this.pine(o, r); else this.palm(o, r); break;
          case 'car': this.car(o, r, flip); break;
          case 'fence': this.fence(o, r); break;
          case 'dune': case 'ridge': this.dune(o, r); break;
          case 'cabinet': case 'counter': case 'table': case 'low': case 'furniture': break;
          default: break;
        }
      }
      this.boathouseRoof();
      this.B.at(0, 0, 0);
    }

    seawall(o, r) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      const w = o.w * M, d = o.h * M, H = o.height * M;
      B.at(o.x * M, o.y * M, -o.a);
      if (o.label === 'seawall-end') {
        // Tumbled blocks where the wall gave way.
        for (let i = 0; i < 4; i++) B.add(this.tiled(0.5 + r() * 0.4, 0.4 + r() * 0.3, 0.6, 1), Mt.stone, (r() - 0.5) * w, 0.15 + r() * 0.2, (r() - 0.5) * d * 1.5, r() * 0.6, r() * 3, r() * 0.5);
        return;
      }
      // Blocks with a coping; a bite out of the top here and there; sand banked on the land side.
      let x = -w / 2;
      while (x < w / 2) {
        const seg = Math.min(w / 2 - x, 0.9 + r() * 1.3), cx = x + seg / 2;
        const bite = r() < 0.2 ? 0.15 + r() * 0.2 : 0;
        const tex = this.kit.box(seg - 0.01, H - bite, d, 1.25);
        B.add(tex, Mt.stone, cx, (H - bite) / 2, 0, 0, (r() - 0.5) * 0.015, 0);
        if (!bite) B.add(this.tiled(seg + 0.02, 0.1, d + 0.08, 1.25), Mt.stone, cx, H + 0.03, 0, (r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.02);
        x += seg;
      }
      B.add(this.moundGeo(w, 0.3, 0.45, 0.6, Math.round(o.x)), Mt.sand, 0, 0, -d / 2 - 0.4);
    }

    pile(o, r) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      B.at(o.x * M, o.y * M, 0);
      const R = o.r * M;
      // Black with tar at the bottom, weed and barnacles to the high-water mark, grey wood above.
      B.add(new THREE.CylinderGeometry(R * 0.95, R, 1.2, 10), this.col(0x2e2b26, 0.9), 0, 0.3, 0);
      B.add(new THREE.CylinderGeometry(R * 1.02, R * 1.05, 0.5, 10), Mt.weed, 0, 0.25, 0);
      // Plain round timber above: the board texture would read as stacked planks on a post.
      B.add(new THREE.CylinderGeometry(R * 0.9, R * 0.94, 2.6, 9), Mt.pileWood, 0, 2.2, 0);
      B.add(new THREE.CylinderGeometry(R * 0.7, R * 0.9, 0.08, 9), Mt.pileWood, 0, 3.54, 0, (r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2);
    }

    pier(o, r) {
      const THREE = this.THREE, B = this.B, Mt = this.M, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      const w = o.w * M, y0 = o.y * M - (o.h * M) / 2, deck = o.base * M;
      B.at(o.x * M, 0, 0);
      const end = y0 + 32, gapA = y0 + o.h * M + 0.3, gapB = gapA + 2.8;
      // Stringers, joists and boards; missing boards, and a whole section fallen in past the bound.
      for (const s of [-1, 1]) {
        B.add(box(0.12, 0.26, gapA - y0), Mt.wet, s * (w / 2 - 0.15), deck - 0.13, (y0 + gapA) / 2);
        B.add(box(0.12, 0.26, end - gapB), Mt.wet, s * (w / 2 - 0.15), deck - 0.13, (gapB + end) / 2);
      }
      B.add(box(0.12, 0.24, 3.1), Mt.wet, -w / 2 + 0.15, deck - 1.2, gapA + 1.3, 0.75, 0, 0);
      for (let z = y0 + 0.1; z < end; z += 0.16) {
        if (z > gapA && z < gapB) { if (r() < 0.08) B.add(box(w * (0.3 + r() * 0.4), 0.04, 0.14), Mt.drift, (r() - 0.5) * w * 0.4, deck, z, 0, 0, (r() - 0.5) * 0.3); continue; }
        const k = r();
        if (k < 0.07) continue;
        const shift = k < 0.12 ? (r() - 0.5) * 0.4 : 0;
        const l = k < 0.16 ? w * (0.4 + r() * 0.3) : w;
        B.add(box(l, 0.04, 0.14), Mt.drift, shift + (l < w ? (r() - 0.5) * (w - l) : 0), deck + 0.02, z, 0, (r() - 0.5) * 0.02, 0);
      }
      // Rail posts and a rope rail, sagging, gone in places.
      for (let z = y0 + 0.3; z < end; z += 3) {
        if (z > gapA - 0.5 && z < gapB + 0.5) continue;
        for (const s of [-1, 1]) {
          if (r() < 0.15) continue;
          B.add(box(0.1, 1.0, 0.1), Mt.drift, s * (w / 2 - 0.05), deck + 0.5, z, 0, 0, s * (r() - 0.5) * 0.08);
          if (r() < 0.8) {
            const seg = new THREE.CylinderGeometry(0.018, 0.018, 3.0, 5);
            B.add(seg, Mt.rope, s * (w / 2 - 0.05), deck + 0.85, z + 1.5, Math.PI / 2 + 0.06, 0, 0);
          }
        }
      }
      // Piles beyond the play area (inside it they are solids).
      for (let z = y0 + o.h * M + 3.0; z < end; z += 3.0) for (const s of [-1, 1]) {
        if (z > gapA && z < gapB && r() < 0.5) continue;
        const R = 0.22, lean = (r() - 0.5) * 0.06;
        B.add(new THREE.CylinderGeometry(R, R * 1.05, 2.0, 10), this.col(0x2e2b26, 0.9), s * 1.1, -0.4, z, lean, 0, 0);
        B.add(this.kit.cyl(R * 0.95, R, 2.6, 10, 1), Mt.drift, s * 1.1, 1.8, z, lean, 0, 0);
      }
      // The steps up from the beach have collapsed into a heap of timber.
      for (let i = 0; i < 9; i++) B.add(box(w * (0.5 + r() * 0.5), 0.05, 0.25), Mt.drift, (r() - 0.5) * 1.2, 0.05 + i * 0.03, y0 - 0.6 - r() * 1.4, (r() - 0.5) * 0.4, (r() - 0.5) * 0.8, (r() - 0.5) * 0.3);
      for (const s of [-1, 1]) B.add(box(0.1, 0.22, 2.4), Mt.wet, s * 0.8, 1.2, y0 - 0.6, 0.9 + s * 0.08, 0, 0);
    }

    tower(o, r) {
      const THREE = this.THREE, B = this.B, Mt = this.M, box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      B.at(o.x * M, o.y * M, -o.a);
      const w = o.w * M, d = o.h * M, base = o.base * M;
      // Legs from the solids, splayed, cross-braced.
      const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      for (const [sx, sz] of legs) {
        B.add(box(0.14, base + 0.1, 0.14), Mt.drift, sx * 0.8, (base + 0.1) / 2, sz * 0.78, sz * 0.03, 0, -sx * 0.03);
      }
      for (const s of [-1, 1]) {
        B.add(box(0.05, 2.4, 0.1), Mt.drift, 0, base * 0.5, s * 0.78, 0, 0, 0.62);
        B.add(box(0.1, 2.4, 0.05), Mt.drift, s * 0.8, base * 0.5, 0, 0.62, 0, 0);
      }
      // Platform, hut with its shutter propped, roof, rail.
      B.add(box(w + 0.3, 0.08, d + 0.3), Mt.drift, 0, base + 0.04, 0);
      const hutH = 1.5, hw = w * 0.85, hd = d * 0.7;
      // Upright painted boards peeling in strips (the trim paint stretched over a whole wall read as camouflage).
      const boards = this.surf('towerBoards', { painter: 'boards', args: [80, 0xd9cdb0, { peel: true }], bump: 1 });
      const tb = (a, b, c) => box(a, b, c);
      for (const [x, z, ww, dd] of [[0, -hd / 2, hw, 0.04], [-hw / 2, 0, 0.04, hd], [hw / 2, 0, 0.04, hd]]) B.add(tb(ww, hutH, dd), boards, x, base + 0.08 + hutH / 2, z);
      B.add(tb(hw, 0.6, 0.04), boards, 0, base + 0.38, hd / 2);
      B.add(tb(hw, 0.04, 0.6), boards, 0, base + 1.0, hd / 2 + 0.35, -0.6, 0, 0);
      B.add(box(hw + 0.5, 0.05, hd + 0.6), Mt.tinRust, 0, base + 0.1 + hutH + 0.1, 0.1, 0.14, 0, 0);
      for (const s of [-1, 1]) B.add(box(0.05, 0.9, 0.05), Mt.drift, s * (w / 2 + 0.1), base + 0.5, d / 2 + 0.1);
      B.add(box(w + 0.2, 0.05, 0.05), Mt.drift, 0, base + 0.92, d / 2 + 0.1);
      // A lifebuoy still on its hook, sun-bleached pink.
      B.add(new THREE.TorusGeometry(0.28, 0.07, 8, 18), this.col(0xc8907e, 0.8), w / 2 + 0.16, base + 0.6, 0.2, 0, Math.PI / 2, 0);
      // Ladder at the back, rungs missing.
      const lh = (base + 0.4) / Math.cos(0.3), lz = -d / 2 - 0.45, ly = (base + 0.4) / 2;
      for (const s of [-1, 1]) B.add(box(0.06, lh, 0.06), Mt.drift, s * 0.25, ly, lz, 0.3, 0, 0);
      for (let i = 0; i < 9; i++) if (r() > 0.25) B.add(box(0.5, 0.04, 0.05), Mt.drift, 0, 0.3 + i * 0.3, lz + (0.3 + i * 0.3 - ly) * Math.tan(0.3), 0, 0, 0);
    }

    rowboat(o, r, flip) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      const L = o.w * M, beam = o.h * M * 1.05, depth = o.height * M * 0.95;
      B.at(o.x * M, o.y * M, -o.a);
      const put = this.placer(B, flip);
      const g = this.hullGeo(L, beam, depth);
      const paint = this.surf('rowboat', { painter: 'hull', args: [81], side: true, color: 0xe6e0d6 });
      // Upside down on its gunwales, one side propped on a block.
      put(g, paint, 0, depth + 0.02, 0, Math.PI + 0.06, 0, 0);
      put(new THREE.BoxGeometry(L * 0.9, 0.05, 0.08), Mt.wet, 0, depth + 0.03, 0);
      put(new THREE.BoxGeometry(0.25, 0.14, 0.25), Mt.drift, L * 0.2, 0.07, beam / 2 - 0.05);
      // Oars underneath and one lying out on the sand.
      put(new THREE.BoxGeometry(2.2, 0.04, 0.08), Mt.drift, 0.4, 0.04, beam / 2 + 0.6, 0, 0.3, 0);
      put(new THREE.BoxGeometry(0.5, 0.02, 0.16), Mt.drift, 1.5, 0.03, beam / 2 + 0.95, 0, 0.3, 0);
    }

    wreck(o, r, flip) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      const L = o.w * M, beam = o.h * M * 1.25, depth = 1.45;
      B.at(o.x * M, o.y * M, -o.a);
      const put = this.placer(B, flip);
      // Planks sprung near the stern, ribs showing through.
      const hole = (u, v) => u < 0.32 && v > 0.55 && v < 0.95 && ((u * 31 + v * 13) % 1 > 0.25 || u < 0.18);
      const g = this.hullGeo(L, beam, depth, { hole });
      const heel = 1.05;
      const zo = -0.6;
      put(g, Mt.hull, 0, -0.35, zo, heel, 0, 0);
      const sec = g.userData.section;
      for (let i = 0; i < 9; i++) {
        const u = 0.03 + i * 0.035;
        for (let j = 0; j < 7; j++) {
          const v0 = 0.5 + j * 0.07, v1 = v0 + 0.07;
          const p0 = sec(u, v0), p1 = sec(u, v1);
          const dx = p1[1] - p0[1], dz = p1[2] - p0[2], len = Math.hypot(dx, dz);
          // Rib piece, rotated with the heel.
          const cy = (p0[1] + p1[1]) / 2, cz = (p0[2] + p1[2]) / 2;
          const yy = cy * Math.cos(heel) - cz * Math.sin(heel) - 0.35, zz = cy * Math.sin(heel) + cz * Math.cos(heel) + zo;
          put(new THREE.BoxGeometry(0.06, len + 0.02, 0.07), Mt.wet, p0[0], yy, zz, Math.atan2(dz, dx) + heel, 0, 0);
        }
      }
      // Keel, rudder hanging, a cabin top torn off and lying beside.
      const k0 = sec(0.5, 0.5);
      put(new THREE.BoxGeometry(L * 0.92, 0.1, 0.12), Mt.wet, 0, k0[1] * Math.cos(heel) - 0.35 - 0.05, k0[1] * Math.sin(heel) + zo, heel, 0, 0);
      put(new THREE.BoxGeometry(1.5, 0.08, 1.2), Mt.trim, L * 0.12, 0.05, -beam * 0.75, 0.05, 0.4, 0.04);
      put(new THREE.BoxGeometry(1.6, 0.03, 1.3), Mt.tinRust, L * 0.12 + 0.04, 0.1, -beam * 0.75, 0.05, 0.4, 0.06);
      put(this.moundGeo(L * 0.8, 0.6, 0.35, 0.8, 5), Mt.sand, 0, 0, -beam * 0.4);
      // Old rope trailing from a cleat into the sand.
      put(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 5), Mt.rope, L * 0.4, 0.1, beam * 0.7, Math.PI / 2 - 0.05, 0.5, 0);
    }

    boulder(o, r) {
      const B = this.B, Mt = this.M;
      B.at(o.x * M, o.y * M, r() * 6);
      const R = o.r * M, H = o.height * M;
      B.add(this.rockGeo(Math.floor(r() * 1000)), Mt.rock, 0, H * 0.35, 0, 0, 0, 0, R * 1.15, H * 0.75, R * 1.05);
      for (let i = 0; i < 3; i++) B.add(this.rockGeo(Math.floor(r() * 1000), 1), Mt.rock, (r() - 0.5) * R * 3, 0.05, (r() - 0.5) * R * 3, 0, r() * 3, 0, 0.15 + r() * 0.2, 0.12, 0.15 + r() * 0.2);
      // Weed and a dark wet band at the foot.
      B.add(new this.THREE.CylinderGeometry(R * 1.12, R * 1.2, 0.12, 12), Mt.weed, 0, 0.04, 0);
    }

    log(o, r) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      B.at(o.x * M, o.y * M, -o.a);
      const L = o.w * M, R = o.h * M * 0.5;
      B.add(this.kit.cyl(R, R * 1.2, L, 10, 1), Mt.drift, 0, R * 0.85, 0, 0, 0, Math.PI / 2);
      // Root plate at one end, a broken branch.
      B.add(this.rockGeo(7, 1), Mt.drift, -L / 2 - 0.1, R, 0, 0, 0, 0, 0.25, R * 2.4, R * 2.6);
      B.add(new THREE.CylinderGeometry(0.04, 0.06, 0.8, 6), Mt.drift, L * 0.2, R * 1.4, 0.2, 0.8, 0, 0.3);
    }

    palm(o, r) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      B.at(o.x * M, o.y * M, 0);
      const H = 6.5 + r() * 2.5, R = o.r * M;
      // Leaning away from the sea, bending back up near the top.
      const lean = 0.12 + r() * 0.12, dir = -Math.PI / 2 + (r() - 0.5) * 1.2;
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, off = Math.sin(t * Math.PI * 0.55) * H * lean;
        pts.push(new THREE.Vector3(Math.cos(dir) * off, t * H, Math.sin(dir) * off));
      }
      for (let i = 0; i < 10; i++) {
        const p0 = pts[i], p1 = pts[i + 1], len = p0.distanceTo(p1), mid = p0.clone().add(p1).multiplyScalar(0.5);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
        const e = new THREE.Euler().setFromQuaternion(q);
        const rr = R * (1.25 - i * 0.05);
        B.add(this.kit.cyl(rr * 0.95, rr, len + 0.04, 10, 0.6), Mt.bark, mid.x, mid.y, mid.z, e.x, e.y, e.z);
      }
      const top = pts[10];
      const live = this.frondMat(false), dead = this.frondMat(true);
      const n = 14;
      for (let i = 0; i < n; i++) {
        const isDead = i >= 9;
        const az = (i / n) * TAU + r() * 0.4, droop = isDead ? 1.9 + r() * 0.6 : 0.2 + r() * 0.9, len = isDead ? 1.6 + r() * 0.8 : 2.4 + r() * 1.0;
        B.add(this.frondGeo(len, 0.55, droop), isDead ? dead : live, top.x, top.y - (isDead ? 0.25 : 0), top.z, 0, az, 0);
      }
      for (let i = 0; i < 4; i++) B.add(new THREE.SphereGeometry(0.1, 8, 6), this.col(0x6e5a3a, 0.8), top.x + (r() - 0.5) * 0.3, top.y - 0.2, top.z + (r() - 0.5) * 0.3);
      // Old fronds lying round the foot.
      for (let i = 0; i < 2; i++) B.add(this.frondGeo(1.8, 0.4, 0.05), dead, (r() - 0.5) * 2, 0.04, (r() - 0.5) * 2, -0.02, r() * 6, 0);
    }
    frondMat(dead) {
      const key = dead ? 'frondDead' : 'frond';
      let m = this.mats.get(key);
      if (!m) {
        const t = this.tex(key, () => frondCanvas(dead, dead ? 5 : 6), false);
        m = new this.THREE.MeshStandardMaterial({ map: t.map, alphaTest: 0.45, side: this.THREE.DoubleSide, roughness: 0.85 });
        this.mats.set(key, m);
      }
      return m;
    }
    // Frond strip from the crown out along +x, drooping.
    frondGeo(len, width, droop) {
      const THREE = this.THREE, n = 10, pos = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = Math.cos(t * droop) * len * t, y = Math.sin(0.5 - t * droop) * len * t * 0.6;
        const wv = width * Math.sin(t * Math.PI * 0.9 + 0.1);
        pos.push(x, y + Math.abs(0) * 0, -wv / 2, x, y, wv / 2);
        uv.push(0, t, 1, t);
      }
      for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      // The leaflets fold up a little: a V along the rib.
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.08 * Math.sin((i >> 1) / n * Math.PI));
      g.computeVertexNormals();
      return g;
    }

    pine(o, r) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      B.at(o.x * M, o.y * M, 0);
      const y0 = o.y0 || 0;
      const H = 5.5 + r() * 1.5, lean = 0.25;
      const bark = this.col(0x5a4c40, 1), needles = this.col(0x46553f, 0.95), needles2 = this.col(0x56614a, 0.95);
      const tip = [Math.sin(lean) * H * 0.4, H, -Math.sin(lean) * H * 0.6];
      for (let i = 0; i < 6; i++) {
        const t0 = i / 6, t1 = (i + 1) / 6;
        const p0 = [tip[0] * t0 * t0, H * t0, tip[2] * t0 * t0], p1 = [tip[0] * t1 * t1, H * t1, tip[2] * t1 * t1];
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2], len = Math.hypot(dx, dy, dz);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
        const e = new THREE.Euler().setFromQuaternion(q);
        B.add(new THREE.CylinderGeometry(0.16 - i * 0.02, 0.2 - i * 0.02, len + 0.05, 14), bark, (p0[0] + p1[0]) / 2, y0 + (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, e.x, e.y, e.z);
      }
      // Windswept: limbs reach away from the sea, each ending in flat, ragged pads of needles.
      const limbs = 6 + Math.floor(r() * 3);
      for (let i = 0; i < limbs; i++) {
        const t = 0.45 + (i / limbs) * 0.55, bx = tip[0] * t * t, by = y0 + H * t, bz = tip[2] * t * t;
        const az = -Math.PI / 2 + (r() - 0.5) * 2.2, reach = (1.0 + r() * 1.4) * (1.15 - t * 0.5);
        const ex = bx + Math.cos(az) * reach, ez = bz + Math.sin(az) * reach, ey = by + 0.2 + r() * 0.3;
        const len = Math.hypot(ex - bx, ey - by, ez - bz);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ex - bx, ey - by, ez - bz).normalize());
        const e = new THREE.Euler().setFromQuaternion(q);
        B.add(new THREE.CylinderGeometry(0.03, 0.06, len, 5), bark, (bx + ex) / 2, (by + ey) / 2, (bz + ez) / 2, e.x, e.y, e.z);
        for (let k = 0; k < 3; k++) {
          const f = 0.45 + k * 0.28;
          B.add(this.rockGeo(Math.floor(r() * 99), 1), r() < 0.5 ? needles : needles2, bx + (ex - bx) * f + (r() - 0.5) * 0.3, by + (ey - by) * f + 0.12, bz + (ez - bz) * f + (r() - 0.5) * 0.3, (r() - 0.5) * 0.3, r() * 3, 0, 0.45 + r() * 0.4, 0.16 + r() * 0.1, 0.4 + r() * 0.35);
        }
      }
      B.add(this.rockGeo(Math.floor(r() * 99), 1), needles, tip[0], y0 + H + 0.1, tip[2], 0, r() * 3, 0, 0.8, 0.3, 0.7);
    }

    car(o, r, flip) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      const L = o.w * M, W = o.h * M;
      B.at(o.x * M, o.y * M, -o.a);
      const put = this.placer(B, flip);
      const sink = 0.1;
      // A station wagon from its side profile, extruded across, sunk to the hubs in sand.
      const s = new THREE.Shape();
      const P = [[-2.2, 0.25], [-2.25, 0.55], [-2.15, 0.8], [-1.95, 1.35], [0.45, 1.38], [1.05, 0.88], [2.05, 0.78], [2.2, 0.55], [2.15, 0.25]];
      s.moveTo(P[0][0] * L / 4.4, P[0][1]);
      for (const p of P.slice(1)) s.lineTo(p[0] * L / 4.4, p[1]);
      s.closePath();
      const body = new THREE.ExtrudeGeometry(s, { depth: W - 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
      body.translate(0, 0, -(W - 0.1) / 2);
      const uv = body.attributes.uv, pos = body.attributes.position;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 2.2) / 4.4, pos.getY(i) / 1.4);
      put(body, Mt.car, 0, -sink, 0);
      // Windows: dark glass, the windscreen crazed and caved.
      const glassD = this.col(0x2a302e, 0.15, 0.2);
      for (const sz of [-1, 1]) {
        put(new THREE.BoxGeometry(2.3 * L / 4.4, 0.42, 0.02), glassD, -0.75 * L / 4.4, 1.12 - sink, sz * (W / 2 + 0.005));
      }
      put(new THREE.BoxGeometry(0.02, 0.45, W * 0.8), glassD, 0.76 * L / 4.4, 1.12 - sink, 0, 0, 0, -0.68);
      put(new THREE.BoxGeometry(0.02, 0.4, W * 0.8), glassD, -2.05 * L / 4.4, 1.1 - sink, 0, 0, 0, 0.28);
      // The driver's door hangs open; the dark inside, a seat, the wheel.
      const dz = W / 2;
      put(new THREE.BoxGeometry(0.95, 0.75, 0.02), Mt.dark, 0.05, 0.75 - sink, dz + 0.01);
      put(new THREE.BoxGeometry(0.95, 0.9, 0.06), Mt.car, 0.05 + 0.48 - Math.cos(0.95) * 0.48, 0.78 - sink, dz + Math.sin(0.95) * 0.48, 0, 0.95, 0);
      put(new THREE.TorusGeometry(0.18, 0.02, 6, 16), Mt.black, 0.35, 0.95 - sink, dz - 0.4, 0, Math.PI / 2 - 0.4, 0);
      put(new THREE.BoxGeometry(0.55, 0.12, 0.5), this.col(0x6e5a48, 1), -0.2, 0.62 - sink, dz - 0.4);
      // Wheels mostly buried, chrome gone dull, a bumper hanging.
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16), Mt.black, sx * L * 0.3, 0.34 - sink - 0.12, sz * (W / 2 - 0.08), Math.PI / 2, 0, 0);
      put(new THREE.BoxGeometry(0.08, 0.12, W + 0.05), Mt.chrome, L / 2 + 0.02, 0.3 - sink, 0, 0, 0, 0);
      put(new THREE.BoxGeometry(0.08, 0.12, W + 0.05), Mt.chrome, -L / 2 - 0.02, 0.24 - sink, 0.1, 0, 0.05, 0.25);
      for (const sz of [-1, 1]) put(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12), Mt.chrome, L / 2 + 0.03, 0.55 - sink, sz * W * 0.32, 0, 0, Math.PI / 2);
      // Sand drifted against the far side and up over the bonnet.
      put(this.moundGeo(L * 0.9, 0.5, 0.75, 1.0, 9), Mt.sand, 0, 0, -W / 2 - 0.5);
      put(this.moundGeo(0.8, W * 0.7, 0.18, 0.2, 10), Mt.sand, L * 0.38, 0.7 - sink, 0);
    }

    fence(o, r) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      const L = o.w * M;
      B.at(o.x * M, o.y * M, -o.a);
      // Pickets lean, some are gone, some lie in the sand; the dune end is buried to the rail.
      const picket = new THREE.BoxGeometry(0.08, 0.95, 0.025), point = new THREE.CylinderGeometry(0, 0.06, 0.1, 4);
      for (let x = -L / 2 + 0.06; x < L / 2; x += 0.15) {
        const k = r();
        const bury = Math.abs(o.x) > 400 ? smooth(L / 2 - 2.2, L / 2 + 0.5, -x) * 0.55 : 0;
        if (k < 0.1) { if (r() < 0.5) B.add(picket, Mt.trim, x + 0.2, 0.02, 0.4 + r() * 0.3, Math.PI / 2, r() * 2, 0); continue; }
        const tilt = (r() - 0.5) * 0.12 + (k > 0.9 ? 0.3 : 0);
        B.add(picket, Mt.trim, x, 0.475 - bury, 0, tilt * 0.3, 0, tilt);
        B.add(point, Mt.trim, x - Math.sin(tilt) * 0.5, 1.0 - bury, 0, 0, Math.PI / 4, tilt);
      }
      for (const y of [0.25, 0.75]) B.add(new THREE.BoxGeometry(L, 0.07, 0.03), Mt.trim, 0, y - 0.1, -0.03, 0, 0, (r() - 0.5) * 0.02);
      for (let x = -L / 2; x <= L / 2 + 0.01; x += 1.8) B.add(new THREE.BoxGeometry(0.09, 1.0, 0.09), Mt.drift, x, 0.5, -0.06, 0, 0, (r() - 0.5) * 0.06);
    }

    dune(o, r) {
      const B = this.B, Mt = this.M;
      const w = o.w * M, d = o.h * M, H = o.height * M;
      const skirt = o.kind === 'ridge' ? 1.6 : 0.9;
      B.at(o.x * M, o.y * M, -o.a);
      B.add(this.moundGeo(w, d, H, skirt, Math.round(o.x + o.y)), Mt.sand, 0, 0, 0);
      this.dunes.push({ x: o.x * M, z: o.y * M, a: o.a, w, d, H, skirt });
    }

    boathouseRoof() {
      const THREE = this.THREE, B = this.B, Mt = this.M, r = RH.rng(91);
      const fl = (this.arena.layout.floors || []).find((f) => f.kind === 'boathouse');
      if (!fl) return;
      for (const sx of [-1, 1]) {
        const cx = sx * fl.x * M, cz = fl.y * M, w = fl.w * M, d = fl.h * M, eave = WALL_H + 0.05, pitch = 0.42;
        const half = d / 2 + 0.3, len = half / Math.cos(pitch), rise = Math.tan(pitch) * d / 2;
        B.at(cx, cz, 0);
        for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.9) for (const side of [-1, 1]) B.add(new THREE.BoxGeometry(0.05, 0.12, len), Mt.drift, x, eave + rise / 2 - 0.1, side * half / 2, side * pitch, 0, 0);
        B.add(new THREE.BoxGeometry(w + 0.3, 0.14, 0.05), Mt.drift, 0, eave + rise, 0);
        for (const side of [-1, 1]) for (let x = -w / 2 - 0.2, i = 0; x < w / 2 + 0.2; x += 0.85, i++) {
          if ((side === 1 && i === 2) || r() < 0.06) continue;
          B.add(this.tiled(0.88, 0.012, len + 0.05, 1), Mt.tinRust, x + 0.44, eave + rise / 2 - 0.02, side * half / 2, side * pitch, 0, 0);
        }
        const gable = new THREE.Shape();
        gable.moveTo(-d / 2, 0); gable.lineTo(d / 2, 0); gable.lineTo(0, rise); gable.closePath();
        const gg = new THREE.ShapeGeometry(gable);
        const uv = gg.attributes.uv, pos = gg.attributes.position;
        for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / TEX_W, (pos.getY(i) + WALL_H * 0.6) / WALL_H);
        for (const s of [-1, 1]) B.add(gg, Mt.shed, s * (w / 2 + 0.06), eave - 0.05, 0, 0, s * Math.PI / 2, 0);
      }
    }

    // ---------------------------------------------------------------------------------------------
    // Decor: the small things left where they were.
    // ---------------------------------------------------------------------------------------------
    decor() {
      const THREE = this.THREE, B = this.B, G = this.G, Mt = this.M;
      const box = (a, b, c) => new THREE.BoxGeometry(a, b, c);
      let n = 0;
      const S = RH.stock(this.kit);
      for (const d of this.arena.decor) {
        const r = RH.rng(101 + n++);
        const flip = !!d.flip;
        B.at(d.x * M, d.y * M, -(d.a || 0));
        const put = this.placer(B, flip), PB = { add: put }; // PB: the same, for the shared parts in stock.js
        const rod = (m, a, b, R) => S.pipe(PB, m, a, b, R, { flange: false });
        switch (d.kind) {
          case 'sandfan': {
            const t = this.tex('fan' + (n % 3), () => fanCanvas(n % 3 + 2), false);
            const m = this.mats.get('fan' + (n % 3)) || new THREE.MeshStandardMaterial({ map: t.map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
            this.mats.set('fan' + (n % 3), m);
            const R = (d.r || 80) * M * 1.1;
            G.at(d.x * M, d.y * M, -(d.a || 0) + Math.PI / 2);
            const g = new THREE.PlaneGeometry(R * 1.4, R);
            g.rotateX(-Math.PI / 2);
            g.translate(0, 0, R / 2);
            G.add(g, m, 0, 0.035, 0);
            break;
          }
          case 'bucket': {
            const red = this.col(0xb8604c, 0.7, 0, { side: THREE.DoubleSide }), blue = this.col(0x5f7f8e, 0.7);
            put(S.turn([[0.078, 0], [0.085, 0.012], [0.105, 0.155], [0.118, 0.16], [0.118, 0.172], [0.108, 0.176], [0.1, 0.168], [0.076, 0.012], [0, 0.01]], 20), red, 0.09, 0.085, 0, 0, 0, 1.45);
            put(new THREE.TorusGeometry(0.108, 0.006, 6, 16, Math.PI), Mt.iron, -0.07, 0.11, 0, 0, Math.PI / 2 - 0.4, 0);
            rod(blue, [0.33, 0.42, 0.2], [0.44, 0.13, 0.14], 0.013); rod(blue, [0.28, 0.435, 0.2], [0.39, 0.41, 0.2], 0.012);
            put(box(0.12, 0.15, 0.012), blue, 0.465, 0.06, 0.125, 0.35, 0, 0.35);
            // A sandcastle's worth of sand still in it, and a shell.
            put(new THREE.ConeGeometry(0.13, 0.05, 14), Mt.sand, -0.12, 0.02, 0.02); put(new THREE.SphereGeometry(0.03, 8, 6), Mt.crockery, 0.2, 0.015, -0.16, 0, 0, 0, 1.3, 0.5, 1);
            break;
          }
          case 'radio': {
            const shell = this.col(0x9a8a6a, 0.6), dark = this.col(0x5a5040, 0.8);
            put(box(0.26, 0.17, 0.08), shell, 0, 0.98, 0);
            put(box(0.15, 0.115, 0.006), dark, -0.045, 0.975, 0.041);
            for (let k = 0; k < 7; k++) put(box(0.145, 0.006, 0.006), Mt.chrome, -0.045, 0.93 + k * 0.015, 0.0455);
            for (const s of [-1, 1]) put(box(0.265, 0.008, 0.085), Mt.chrome, 0, 0.98 + s * 0.08, 0);
            put(box(0.06, 0.03, 0.004), Mt.enamel, 0.08, 1.02, 0.042); put(box(0.003, 0.024, 0.003), this.col(0xb03020, 0.6), 0.088, 1.02, 0.0445);
            for (const [x, y, R] of [[0.065, 0.955, 0.018], [0.1, 0.955, 0.012]]) put(new THREE.CylinderGeometry(R, R * 1.1, 0.018, 14), Mt.chrome, x, y, 0.05, Math.PI / 2);
            put(new THREE.TorusGeometry(0.1, 0.007, 6, 16, Math.PI), this.col(0x4a3426, 0.7), 0, 1.065, 0, 0, 0, 0, 1, 0.55, 1);
            put(new THREE.CylinderGeometry(0.0022, 0.0035, 0.5, 6), Mt.chrome, 0.17, 1.3, 0, 0, 0, -0.3); put(new THREE.SphereGeometry(0.006, 6, 5), Mt.chrome, 0.244, 1.54, 0);
            break;
          }
          case 'deckchair': {
            // Facing the sea, a towel left over it.
            const wood = Mt.drift;
            for (const s of [-1, 1]) {
              put(box(1.2, 0.04, 0.04), wood, -0.1, 0.45, s * 0.3, 0, 0, 0.62);
              put(box(0.85, 0.04, 0.04), wood, 0.15, 0.3, s * 0.3, 0, 0, -0.75);
            }
            put(box(0.04, 0.04, 0.64), wood, -0.55, 0.87, 0);
            put(box(0.04, 0.04, 0.64), wood, 0.38, 0.03, 0);
            const sling = new THREE.PlaneGeometry(1.15, 0.56, 8, 1);
            const p = sling.attributes.position;
            for (let i = 0; i < p.count; i++) p.setZ(i, -Math.sin(((p.getX(i) + 0.575) / 1.15) * Math.PI) * 0.14);
            sling.computeVertexNormals();
            put(sling, Mt.canvasGreen, -0.12, 0.47, 0, Math.PI / 2, 0.62, Math.PI / 2);
            put(box(0.6, 0.012, 0.5), Mt.towel, -0.3, 0.68, 0, 0, 0, 0.62);
            put(box(0.03, 0.4, 0.5), Mt.towel, -0.62, 0.62, 0, 0, 0, 0.1);
            break;
          }
          case 'umbrella': {
            const ribs = (R, H, x, y, rz) => {
              // Eight panels sagging between their ribs, a scalloped valance, a finial.
              const g = new THREE.ConeGeometry(R, H, 32, 5, true), p = g.attributes.position;
              for (let i = 0; i < p.count; i++) {
                const X = p.getX(i), Z = p.getZ(i), q = Math.hypot(X, Z) / R, a = Math.atan2(Z, X), k = Math.abs(Math.sin(a * 4));
                p.setXYZ(i, X * (1 - k * 0.035 * q), p.getY(i) + Math.sin(q * Math.PI) * 0.07 - k * q * 0.05, Z * (1 - k * 0.035 * q));
              }
              g.computeVertexNormals();
              put(g, Mt.canvasBlue, x, y, 0, 0, 0, rz);
              const c = Math.cos(rz), s = Math.sin(rz), at = (X, Y, Z) => [x + X * c - Y * s, y + X * s + Y * c, Z];
              for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, X = Math.cos(a) * R, Z = Math.sin(a) * R; rod(Mt.chrome, at(0, H / 2 - 0.03, 0), at(X * 0.55, 0.03, Z * 0.55), 0.005); rod(Mt.chrome, at(X * 0.55, 0.03, Z * 0.55), at(X, -H / 2, Z), 0.005); rod(Mt.chrome, at(0, -H * 0.55, 0), at(X * 0.5, 0.02, Z * 0.5), 0.004); put(new THREE.SphereGeometry(0.012, 8, 6), Mt.white, ...at(X, -H / 2, Z)); }
              put(new THREE.SphereGeometry(0.028, 10, 8), Mt.white, ...at(0, H / 2 + 0.02, 0));
            };
            const pole = new THREE.CylinderGeometry(0.018, 0.018, 2.2, 12);
            if (d.open) {
              // Half open, blown over onto its canopy.
              put(pole, Mt.chrome, 0, 0.55, 0, 0, 0, 1.1);
              ribs(0.95, 0.4, -0.95, 0.98, 1.1);
            } else {
              put(pole, Mt.chrome, 0, 0.03, 0, 0, 0, Math.PI / 2);
              // Furled: folds gathered round the pole and tied.
              const g = new THREE.CylinderGeometry(0.05, 0.14, 1.1, 32, 6, true), p = g.attributes.position;
              for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), a = Math.atan2(Z, X), k = 1 + 0.24 * Math.sin(a * 8) - 0.35 * Math.exp(-Math.pow((p.getY(i) - 0.05) / 0.12, 2)); p.setX(i, X * k); p.setZ(i, Z * k); }
              g.computeVertexNormals();
              put(g, Mt.canvasBlue, 0.45, 0.12, 0, 0, 0, Math.PI / 2);
              put(new THREE.TorusGeometry(0.075, 0.008, 6, 16), Mt.rope, 0.4, 0.12, 0, 0, Math.PI / 2);
            }
            break;
          }
          case 'shoes': {
            const sandal = d.kind2 === 'sandals', m = sandal ? this.col(0x6a4a36, 0.8) : this.col(0x3e3a36, 0.6), sole = this.col(sandal ? 0xb89a6c : 0x1c1a18, 0.9);
            for (const s of [-1, 1]) {
              const x = s * 0.06, z = s * 0.02;
              put(new THREE.CapsuleGeometry(0.042, 0.17, 4, 12), sole, x, 0.012, z, Math.PI / 2, 0, 0, 1.05, 1.02, 0.28);
              if (sandal) { put(new THREE.TorusGeometry(0.036, 0.009, 6, 12, Math.PI), m, x, 0.018, z + 0.055, 0, 0, 0, 1, 0.9, 2.4); put(new THREE.TorusGeometry(0.036, 0.007, 6, 12, Math.PI), m, x, 0.018, z - 0.05, 0.4, 0, 0, 1, 1.2, 1.4); }
              else {
                put(new THREE.SphereGeometry(0.045, 14, 10), m, x, 0.03, z + 0.06, 0, 0, 0, 1, 0.8, 1.5);
                put(S.turn([[0.044, 0], [0.043, 0.035], [0.036, 0.06], [0.041, 0.066], [0.035, 0.067], [0.03, 0.02], [0, 0.018]], 16), m, x, 0.02, z - 0.045, 0, 0, 0, 1, 1, 1.35);
                for (let k = 0; k < 3; k++) put(box(0.04, 0.004, 0.006), this.col(0x9c9484, 0.9), x, 0.066 - k * 0.004, z + 0.02 + k * 0.014, 0.3);
              }
            }
            break;
          }
          case 'bicycle': {
            // Leaning on the fence, front wheel turned.
            const frame = this.col(0x8a5a4a, 0.6, 0.3), rubber = Mt.black;
            const lean = 0.28;
            const g = new THREE.Group();
            const add = (geo, m, x, y, z, rx, ry, rz) => { const mm = new THREE.Mesh(geo, m); mm.position.set(x, y, z); mm.rotation.set(rx || 0, ry || 0, rz || 0); g.add(mm); };
            add(new THREE.TorusGeometry(0.33, 0.02, 6, 20), rubber, -0.52, 0.34, 0);
            add(new THREE.TorusGeometry(0.33, 0.02, 6, 20), rubber, 0.52, 0.34, 0, 0, 0.4, 0);
            add(new THREE.CylinderGeometry(0.016, 0.016, 0.75, 6), frame, 0, 0.55, 0, 0, 0, 1.2);
            add(new THREE.CylinderGeometry(0.016, 0.016, 0.6, 6), frame, -0.3, 0.5, 0, 0, 0, -0.5);
            add(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 6), frame, 0.42, 0.55, 0, 0, 0, 0.35);
            add(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6), frame, 0.5, 0.9, 0, Math.PI / 2, 0, 0);
            // Sprung saddle, spokes, hubs, chainset with pedals, mudguards, a lamp, grips and a wicker basket.
            const sad = new THREE.SphereGeometry(0.11, 14, 10); sad.scale(1.15, 0.3, 0.62); add(sad, Mt.black, -0.17, 0.83, 0);
            add(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8), Mt.chrome, -0.2, 0.79, 0);
            for (const [wx, ry] of [[-0.52, 0], [0.52, 0.4]]) {
              for (let k = 0; k < 8; k++) add(new THREE.CylinderGeometry(0.0022, 0.0022, 0.62, 3), Mt.chrome, wx, 0.34, 0, 0, ry, (k * Math.PI) / 8);
              add(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 10), Mt.chrome, wx, 0.34, 0, Math.PI / 2, 0, -ry);
              add(new THREE.TorusGeometry(0.315, 0.009, 6, 28), Mt.chrome, wx, 0.34, 0, 0, ry, 0);
              add(new THREE.TorusGeometry(0.365, 0.011, 5, 16, Math.PI * 0.8), frame, wx, 0.34, 0, 0, ry, Math.PI * 0.18);
            }
            add(new THREE.TorusGeometry(0.075, 0.008, 6, 20), Mt.chrome, -0.13, 0.3, 0.03);
            add(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), Mt.chrome, -0.13, 0.3, 0.045, 0, 0, 0.7);
            for (const e of [-1, 1]) add(box(0.075, 0.02, 0.07), Mt.black, -0.13 - e * 0.11, 0.3 + e * 0.13, 0.05 + e * 0.02);
            add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.4, 4), Mt.rust, -0.32, 0.375, 0.03, 0, 0, Math.PI / 2 - 0.1); add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.4, 4), Mt.rust, -0.32, 0.265, 0.03, 0, 0, Math.PI / 2 + 0.1);
            for (const e of [-1, 1]) add(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 10), Mt.black, 0.5, 0.9, e * 0.21, Math.PI / 2, 0, 0);
            add(new THREE.CylinderGeometry(0.04, 0.025, 0.07, 14), Mt.chrome, 0.56, 0.55, 0, 0, 0, -Math.PI / 2);
            const wicker = this.col(0xb59e76, 1);
            for (let k = 0; k < 6; k++) { add(box(0.29, 0.016, 0.012), wicker, 0.68, 0.64 + k * 0.034, 0.14); add(box(0.29, 0.016, 0.012), wicker, 0.68, 0.64 + k * 0.034, -0.14); add(box(0.012, 0.016, 0.29), wicker, 0.54, 0.64 + k * 0.034, 0); add(box(0.012, 0.016, 0.29), wicker, 0.82, 0.64 + k * 0.034, 0); }
            for (let k = 0; k < 5; k++) for (const e of [-1, 1]) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5), wicker, 0.56 + k * 0.06, 0.725, e * 0.14); add(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5), wicker, 0.68 + e * 0.14, 0.725, -0.12 + k * 0.06); }
            add(box(0.27, 0.012, 0.27), wicker, 0.68, 0.63, 0);
            g.rotation.set(lean, 0, 0);
            g.updateMatrixWorld(true);
            g.traverse((m) => { if (!m.isMesh) return; const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld), e = new THREE.Euler().setFromRotationMatrix(m.matrixWorld); put(m.geometry, m.material, p.x, p.y, p.z + 0.3, e.x, e.y, e.z); });
            break;
          }
          case 'clothesline': this.clothesline(d, r); break;
          case 'shutter': {
            // One shutter on the kitchen's west window, loose on its top hinge, swinging.
            const sh = new THREE.Group();
            const m = this.doorMat();
            const panel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.6, 0.035), m);
            panel.position.set(0.42, -0.8, 0);
            panel.castShadow = true;
            for (let i = 0; i < 7; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.05), m); sl.position.set(0.42, -0.15 - i * 0.2, 0.02); sl.rotation.x = 0.5; panel.parent || 0; sh.add(sl); }
            sh.add(panel);
            const hold = new THREE.Group();
            hold.position.set(d.x * M - 0.24, 2.5, d.y * M + 0.9);
            hold.rotation.y = Math.PI / 2;
            hold.add(sh);
            this.scene.add(hold);
            this.anim.push((t) => { sh.rotation.y = -0.6 + Math.sin(t * 0.55) * 0.18 + Math.sin(t * 1.31) * 0.05; sh.rotation.z = -0.12; });
            break;
          }
          case 'curtain': this.blowingCurtain(d); break;
          case 'telescope': {
            for (let i = 0; i < 3; i++) {
              const c = Math.cos(i * 2.1), s = Math.sin(i * 2.1);
              put(new THREE.CylinderGeometry(0.014, 0.011, 1.3, 8), Mt.drift, c * 0.2, 0.62, s * 0.2, -s * 0.3, 0, c * 0.3);
              rod(Mt.iron, [c * 0.21, 0.6, s * 0.21], [0, 0.6, 0], 0.005);
              put(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 10), Mt.chrome, c * 0.2, 0.66, s * 0.2, -s * 0.3, 0, c * 0.3);
            }
            put(new THREE.CylinderGeometry(0.045, 0.055, 0.05, 14), Mt.black, 0, 1.24, 0); put(box(0.04, 0.08, 0.07), Mt.iron, 0, 1.29, 0);
            // Tube in its draws: dew cap, brass rings, focuser and eyepiece, a finder on top.
            const g = S.turn([[0, -0.52], [0.016, -0.52], [0.02, -0.5], [0.02, -0.46], [0.028, -0.455], [0.028, -0.34], [0.041, -0.335], [0.044, -0.32], [0.041, -0.3], [0.045, 0.25], [0.052, 0.26], [0.052, 0.28], [0.058, 0.29], [0.058, 0.45], [0.05, 0.452], [0.048, 0.4], [0, 0.4]], 22);
            put(g, Mt.white, 0.15, 1.34, 0, 0, 0, -Math.PI / 2 + 0.12);
            const brass = this.col(0xa8843c, 0.35, 0.7), cz = Math.cos(0.12), sz = Math.sin(0.12), at = (u, v) => [0.15 + u * cz - v * sz, 1.34 + u * sz + v * cz, 0];
            for (const u of [-0.32, 0.0, 0.27]) put(new THREE.CylinderGeometry(0.0535, 0.0535, 0.018, 20), brass, ...at(u, 0), 0, 0, -Math.PI / 2 + 0.12);
            rod(Mt.black, at(-0.22, 0.075), at(0.02, 0.075), 0.012); for (const u of [-0.18, -0.02]) put(box(0.01, 0.035, 0.012), brass, ...at(u, 0.055));
            put(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 12), brass, ...at(-0.37, -0.035), Math.PI / 2);
            break;
          }
          case 'teddy': {
            const fur = this.col(0x9a7a5a, 1), pale = this.col(0xc4a884, 1), ball = (R, m, x, y, z, a, b, c) => put(new THREE.SphereGeometry(R, 14, 10), m, x, y, z, 0, 0, 0, a, b, c);
            ball(0.11, fur, 0, 0.09, 0, 1.2, 0.8, 1); ball(0.075, pale, 0.02, 0.135, 0, 1.1, 0.5, 0.8);
            ball(0.08, fur, 0.17, 0.09, 0); ball(0.036, pale, 0.19, 0.155, 0, 1, 0.8, 1);
            put(new THREE.SphereGeometry(0.012, 8, 6), Mt.black, 0.185, 0.186, 0); for (const s of [-1, 1]) put(new THREE.SphereGeometry(0.009, 8, 6), Mt.black, 0.21, 0.162, s * 0.034);
            for (const s of [-1, 1]) {
              ball(0.034, fur, 0.225, 0.1, s * 0.066, 1, 1.0, 0.7); ball(0.022, pale, 0.226, 0.115, s * 0.068, 1, 1, 0.7);
              put(new THREE.CapsuleGeometry(0.035, 0.09, 4, 10), fur, -0.13, 0.05, s * 0.08, Math.PI / 2, 0, s * 1.2); ball(0.034, pale, -0.2, 0.06, s * 0.1, 0.5, 1, 1);
              put(new THREE.CapsuleGeometry(0.029, 0.09, 4, 10), fur, 0.07, 0.07, s * 0.13, Math.PI / 2, 0, s * -0.5);
            }
            // A ribbon round the neck and a patch where a seam went.
            put(new THREE.TorusGeometry(0.062, 0.01, 6, 18), this.col(0x9a3a34, 0.8), 0.1, 0.09, 0, 0, Math.PI / 2); put(box(0.045, 0.006, 0.04), this.col(0x5f7f8e, 0.95), -0.05, 0.172, 0.03, 0, 0.3, 0.1);
            break;
          }
          case 'barbecue': {
            // Kettle: rolled rim, ash catcher, wire shelf, one wheel gone; the grill with its bars, the lid blown off.
            const pot = S.turn([[0, 0], [0.1, 0.012], [0.2, 0.065], [0.27, 0.15], [0.3, 0.27], [0.312, 0.275], [0.312, 0.29], [0.298, 0.29], [0.26, 0.15], [0.18, 0.07], [0, 0.03]], 28);
            put(pot, Mt.rust, 0, 0.5, 0); put(new THREE.CylinderGeometry(0.27, 0.24, 0.03, 20), Mt.ash, 0, 0.68, 0);
            for (let k = 0; k < 9; k++) put(S.lump(k), k % 3 ? Mt.ash : Mt.soot, Math.cos(k * 2.4) * 0.03 * k * 0.8, 0.705, Math.sin(k * 2.4) * 0.03 * k * 0.8, k, k, 0, 0.032, 0.026, 0.032);
            for (let k = -7; k <= 7; k++) { const u = k * 0.037, l = Math.sqrt(0.0841 - u * u); rod(Mt.iron, [u, 0.775, -l], [u, 0.775, l], 0.0035); }
            put(new THREE.TorusGeometry(0.29, 0.006, 6, 32), Mt.iron, 0, 0.775, 0, Math.PI / 2);
            for (let i = 0; i < 3; i++) { const c = Math.cos(i * 2.1), s = Math.sin(i * 2.1); rod(Mt.rust, [c * 0.17, 0.56, s * 0.17], [c * 0.33, 0.01, s * 0.33], 0.013); rod(Mt.iron, [c * 0.29, 0.16, s * 0.29], [Math.cos(i * 2.1 + 2.1) * 0.29, 0.16, Math.sin(i * 2.1 + 2.1) * 0.29], 0.006); }
            put(S.turn([[0.075, -0.03], [0.09, -0.03], [0.09, 0.03], [0.075, 0.03]], 18), Mt.black, 0.33, 0.09, 0.03, Math.PI / 2);
            put(new THREE.CylinderGeometry(0.1, 0.09, 0.02, 18), Mt.iron, 0, 0.4, 0);
            for (const s of [-1, 1]) { put(new THREE.TorusGeometry(0.05, 0.007, 6, 12, Math.PI), Mt.iron, s * 0.31, 0.72, 0, Math.PI / 2, 0, -s * Math.PI / 2); }
            put(S.turn([[0.31, 0], [0.312, 0.02], [0.285, 0.11], [0.2, 0.19], [0.1, 0.225], [0, 0.235]], 28), Mt.rust, 0.56, 0.16, 0.24, 1.9 - Math.PI / 2, 0, 0.3);
            break;
          }
          case 'lobsterpots': {
            // D-shaped creels: a slatted floor, bent hoops, laths along them, netted ends with the funnel, a rope and float.
            const hoop = new THREE.TorusGeometry(0.25, 0.011, 6, 18, Math.PI), twine = this.col(0x5c7466, 1);
            for (let i = 0; i < 4; i++) {
              const y = i < 3 ? 0.02 : 0.31, x = i < 3 ? (i - 1) * 0.65 : 0.3, ry = (r() - 0.5) * 0.3, c = Math.cos(ry), s = Math.sin(ry);
              const at = (u, h, v) => [x + v * s + u * c, y + h, -u * s + v * c];
              for (const u of [-0.2, -0.07, 0.07, 0.2]) put(box(0.06, 0.018, 0.6), Mt.wet, ...at(u, 0.01, 0), 0, ry);
              for (const v of [-0.27, 0, 0.27]) { put(box(0.52, 0.026, 0.035), Mt.wet, ...at(0, 0.03, v), 0, ry); put(hoop, Mt.drift, ...at(0, 0.04, v), 0, ry); }
              for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI; rod(Mt.drift, at(Math.cos(a) * 0.255, 0.04 + Math.sin(a) * 0.255, -0.3), at(Math.cos(a) * 0.255, 0.04 + Math.sin(a) * 0.255, 0.3), 0.009); }
              // Netting, over the hoops and across the ends.
              for (let k = 0; k < 9; k++) { const v = -0.27 + (k * 0.54) / 8; put(new THREE.TorusGeometry(0.262, 0.003, 3, 14, Math.PI), twine, ...at(0, 0.04, v), 0, ry); }
              for (const e of [-1, 1]) { for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; rod(twine, at(0, 0.13, e * 0.18), at(Math.cos(a) * 0.25, 0.04 + Math.sin(a) * 0.25, e * 0.27), 0.003); } for (const q of [0.08, 0.15, 0.2]) put(new THREE.TorusGeometry(q, 0.003, 3, 14), twine, ...at(0, 0.13, e * (0.18 + q * 0.3)), 0, ry, 0, 1, 0.75, 1); }
            }
            for (let k = 0; k < 3; k++) put(new THREE.TorusGeometry(0.17 - k * 0.02, 0.012, 6, 22), Mt.rope, -0.95, 0.015 + k * 0.02, 0.35, Math.PI / 2, 0, 0);
            put(new THREE.SphereGeometry(0.1, 16, 12), this.col(0xc0603a, 0.55), -0.7, 0.1, 0.45); put(new THREE.TorusGeometry(0.1, 0.008, 6, 20), Mt.white, -0.7, 0.1, 0.45, 0.4);
            break;
          }
          case 'net': {
            const g = new THREE.PlaneGeometry(2.2, 1.4, 26, 18);
            const p = g.attributes.position, uv = g.attributes.uv, lift = (x, y) => Math.abs(Math.sin(x * 3 + y * 2)) * 0.16 + Math.abs(Math.sin(x * 7.3 - y * 5.1)) * 0.05;
            for (let i = 0; i < p.count; i++) {
              const x = p.getX(i), y = p.getY(i), e = Math.max(Math.abs(x) / 1.1, Math.abs(y) / 0.7);
              p.setXYZ(i, x * (1 + Math.sin(y * 6) * 0.05), y * (1 + Math.sin(x * 5) * 0.1), lift(x, y) * (1.15 - e * e * 0.8));
              uv.setXY(i, uv.getX(i) * 11, uv.getY(i) * 7);
            }
            g.computeVertexNormals();
            // Knotted mesh you can see the sand through, doubled over where it was dropped, corks along the head rope.
            put(g, this.netMat(), 0, 0.03, 0, -Math.PI / 2, 0, 0); put(g, this.netMat(), 0.12, 0.05, -0.08, -Math.PI / 2, 0, 0.5, 0.7, 0.75, 1.1);
            for (let k = 0; k < 11; k++) {
              const u = -1.05 + k * 0.21, w = -0.66 + Math.sin(u * 4) * 0.07, v = -0.66 + Math.sin((u + 0.21) * 4) * 0.07;
              if (k < 10) rod(Mt.rope, [u, 0.05, w], [u + 0.21, 0.05, v], 0.01);
              put(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), this.col(0xa88256, 0.95), u, 0.055, w, 0, 0.3, Math.PI / 2);
            }
            for (const [x, z] of [[0.7, 0.3], [-0.5, -0.4]]) { put(new THREE.SphereGeometry(0.1, 18, 12), this.col(0xb87a4a, 0.55), x, 0.12, z); put(new THREE.TorusGeometry(0.1, 0.009, 6, 20), Mt.rope, x, 0.12, z, 0.5, 0.4); put(new THREE.TorusGeometry(0.022, 0.007, 6, 12), Mt.rope, x, 0.225, z); }
            break;
          }
          case 'driftwood': {
            for (let i = 0; i < 3; i++) put(new THREE.CylinderGeometry(0.03 + r() * 0.04, 0.05 + r() * 0.05, 0.6 + r() * 1.3, 6), Mt.drift, (r() - 0.5) * 0.8, 0.05, (r() - 0.5) * 0.8, Math.PI / 2, r() * 3, Math.PI / 2);
            for (let i = 0; i < 5; i++) put(new THREE.SphereGeometry(0.1 + r() * 0.12, 6, 4), Mt.weed, (r() - 0.5) * 1.6, 0.02, (r() - 0.5) * 1.2, 0, 0, 0, 1.6, 0.25, 1);
            break;
          }
          case 'tidepool': {
            for (let i = 0; i < 5; i++) put(this.rockGeo(Math.floor(r() * 99), 1), Mt.rock, (r() - 0.5) * 3, 0.08, (r() - 0.5) * 1.8, 0, r() * 3, 0, 0.25 + r() * 0.3, 0.18 + r() * 0.12, 0.25 + r() * 0.3);
            break;
          }
          case 'buoy': {
            const paint = this.col(0xc0705a, 0.6);
            put(S.turn([[0.05, -0.33], [0.11, -0.3], [0.22, -0.2], [0.275, -0.05], [0.28, 0.03], [0.24, 0.16], [0.13, 0.26], [0.06, 0.3], [0.055, 0.36], [0, 0.37]], 26), paint, 0, 0.16, 0, 0.3, 0, 1.2);
            put(S.turn([[0.277, -0.045], [0.284, -0.04], [0.287, 0.02], [0.281, 0.035]], 26), Mt.white, 0, 0.16, 0, 0.3, 0, 1.2);
            put(new THREE.TorusGeometry(0.05, 0.012, 8, 16), Mt.iron, -0.38, 0.3, -0.02, 0.4, 0.3, 0);
            for (let k = 0; k < 14; k++) put(new THREE.ConeGeometry(0.012, 0.014, 6), Mt.crockery, 0.1 + r() * 0.12, 0.0 + r() * 0.1, 0.24 + (r() - 0.5) * 0.05);
            // Its line, snaking off over the sand.
            for (let k = 0; k < 14; k++) { const q = (j) => [0.34 + j * 0.1, 0.02, 0.1 + Math.sin(j * 0.75) * 0.17]; rod(Mt.rope, q(k), q(k + 1), 0.013); }
            break;
          }
          case 'sign': {
            const t = this.tex('sign:' + d.text, () => signCanvas(String(d.text)), false);
            const sm = new THREE.MeshStandardMaterial({ map: t.map, roughness: 0.9 });
            put(new THREE.BoxGeometry(0.08, 2.1, 0.08), Mt.drift, 0, 1.05, 0, 0, 0, 0.06);
            put(new THREE.PlaneGeometry(1.4, 0.35), sm, 0.12, 1.85, 0.05, 0, 0, 0.1);
            put(new THREE.PlaneGeometry(1.4, 0.35), Mt.drift, 0.12, 1.85, 0.04, 0, Math.PI, -0.1);
            break;
          }
          case 'boardwalk': {
            const x1 = (flip ? -d.x1 : d.x1) * M, x2 = (flip ? -d.x2 : d.x2) * M, z1 = d.y1 * M, z2 = d.y2 * M;
            const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(z2 - z1, x2 - x1);
            B.at((x1 + x2) / 2, (z1 + z2) / 2, -ang);
            for (let u = -len / 2; u < len / 2; u += 0.3) {
              if (r() < 0.15) continue;
              B.add(new THREE.BoxGeometry(0.22, 0.03, 0.9 + r() * 0.1), Mt.drift, u, 0.01, (r() - 0.5) * 0.1, (r() - 0.5) * 0.05, (r() - 0.5) * 0.08, (r() - 0.5) * 0.05);
            }
            break;
          }
          case 'gate': {
            put(new THREE.BoxGeometry(1.2, 0.07, 0.03), Mt.trim, 0.6, 0.25, 0);
            put(new THREE.BoxGeometry(1.2, 0.07, 0.03), Mt.trim, 0.6, 0.75, 0, 0, 0, -0.04);
            for (let i = 0; i < 7; i++) put(new THREE.BoxGeometry(0.08, 0.95, 0.025), Mt.trim, 0.1 + i * 0.17, 0.5 - i * 0.01, 0.02);
            break;
          }
          default: break;
        }
      }
      B.at(0, 0, 0);
      G.at(0, 0, 0);
    }

    // Fishing net: diamonds of knotted twine, holes between.
    netMat() {
      const m = this.surf('fishnet', { painter: 'net', args: [88], alpha: true, rough: 1, bump: 0 });
      m.alphaTest = 0.35;
      return m;
    }

    // The washing line, with sheets that move in the breeze (their own meshes).
    clothesline(d, r) {
      const THREE = this.THREE, B = this.B, Mt = this.M;
      const x1 = d.x1 * M, z1 = d.y1 * M, x2 = d.x2 * M, z2 = d.y2 * M;
      B.at(0, 0, 0);
      for (const [x, z] of [[x1, z1], [x2, z2]]) {
        B.add(new THREE.BoxGeometry(0.1, 2.3, 0.1), Mt.drift, x, 1.15, z, 0, 0, (r() - 0.5) * 0.06);
        B.add(new THREE.BoxGeometry(0.9, 0.08, 0.08), Mt.drift, x, 2.2, z, 0, Math.atan2(z2 - z1, x2 - x1) + Math.PI / 2, 0);
      }
      const len = Math.hypot(x2 - x1, z2 - z1), dir = new THREE.Vector3((x2 - x1) / len, 0, (z2 - z1) / len);
      const sag = (t) => 2.16 - Math.sin(t * Math.PI) * 0.35;
      // The line itself, in short pieces along the sag.
      for (let i = 0; i < 12; i++) {
        const t0 = i / 12, t1 = (i + 1) / 12;
        const p0 = new THREE.Vector3(x1 + (x2 - x1) * t0, sag(t0), z1 + (z2 - z1) * t0), p1 = new THREE.Vector3(x1 + (x2 - x1) * t1, sag(t1), z1 + (z2 - z1) * t1);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
        const e = new THREE.Euler().setFromQuaternion(q);
        const m = p0.clone().add(p1).multiplyScalar(0.5);
        B.add(new THREE.CylinderGeometry(0.006, 0.006, p0.distanceTo(p1), 4), Mt.rope, m.x, m.y, m.z, e.x, e.y, e.z);
      }
      // Sheets, a pillowcase, a child's shirt.
      const items = [[0.12, 1.5, 1.25, Mt.linen], [0.42, 1.4, 1.35, this.surf('sheetBlue', { painter: 'stripes', args: [70, 0xd9dfe0, 0xb6c6cc, 40], side: true })], [0.68, 0.5, 0.35, Mt.linen], [0.82, 0.42, 0.45, this.col(0xa6b38f, 1, 0, { side: THREE.DoubleSide })]];
      for (const [t, w, h, m] of items) {
        const g = new THREE.PlaneGeometry(w, h, 8, 6);
        g.translate(0, -h / 2, 0);
        const mesh = new THREE.Mesh(g, m);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const y = sag(t);
        mesh.position.set(x1 + (x2 - x1) * t, y + 0.02, z1 + (z2 - z1) * t);
        mesh.rotation.y = -Math.atan2(dir.z, dir.x);
        this.scene.add(mesh);
        const base = g.attributes.position.array.slice(), pos = g.attributes.position;
        const ph = r() * 6;
        this.anim.push((time) => {
          for (let i = 0; i < pos.count; i++) {
            const bx = base[i * 3], by = base[i * 3 + 1], k = -by / h;
            const wave = Math.sin(time * 1.7 + bx * 2.4 + ph + k * 2) * 0.07 + Math.sin(time * 0.6 + ph) * 0.12;
            pos.setZ(i, wave * k * k + k * 0.08 * Math.sin(time * 0.9 + ph));
            pos.setY(i, by + Math.abs(wave) * k * 0.08);
          }
          pos.needsUpdate = true;
          g.computeVertexNormals();
        });
      }
      // Pegs on the line.
      for (let i = 0; i < 9; i++) { const t = 0.08 + i * 0.1; B.add(new THREE.BoxGeometry(0.015, 0.07, 0.02), Mt.drift, x1 + (x2 - x1) * t, sag(t) - 0.02, z1 + (z2 - z1) * t); }
    }

    // A curtain blowing out through the broken sunroom window.
    blowingCurtain(d) {
      const THREE = this.THREE;
      const win = (this.windowSeen || []).reduce((best, wv) => {
        const dd = Math.hypot(wv.o.x - d.x, wv.o.y - d.y);
        return !best || dd < best.dd ? { wv, dd } : best;
      }, null);
      if (!win) return;
      const { o, f, inSign, y1 } = win.wv;
      const w = 0.8, h = 1.7;
      const g = new THREE.PlaneGeometry(w, h, 6, 10);
      g.translate(0, -h / 2, 0);
      const mesh = new THREE.Mesh(g, this.col(0xd8d0bc, 1, 0, { side: THREE.DoubleSide }));
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      const hold = new THREE.Group();
      hold.position.set(o.x * M, 0, o.y * M);
      hold.rotation.y = f.ry;
      mesh.position.set(f.L / 2 - w / 2 - 0.05, y1 + 0.12, inSign * 0.05);
      hold.add(mesh);
      this.scene.add(hold);
      const base = g.attributes.position.array.slice(), pos = g.attributes.position;
      this.anim.push((time) => {
        const gust = 0.5 + 0.5 * Math.sin(time * 0.35) * Math.sin(time * 0.13 + 1);
        for (let i = 0; i < pos.count; i++) {
          const bx = base[i * 3], by = base[i * 3 + 1], k = -by / h;
          const out = -inSign * k * k * (0.35 + gust * 0.9) + Math.sin(time * 2.1 + by * 3 + bx * 4) * 0.05 * k;
          pos.setZ(i, out);
          pos.setY(i, by + k * k * gust * 0.35);
          pos.setX(i, bx + Math.sin(time * 1.3 + by * 2) * 0.04 * k);
        }
        pos.needsUpdate = true;
        g.computeVertexNormals();
      });
    }

    // ---------------------------------------------------------------------------------------------
    // Beyond the bounds: headlands, the far dunes, poles along the road, the far shore.
    // ---------------------------------------------------------------------------------------------
    outskirts() {
      const THREE = this.THREE, B = this.B, Mt = this.M, a = this.arena, r = RH.rng(303);
      const hw = a.w * M / 2, hn = -a.h * M / 2;
      B.at(0, 0, 0);
      // Rocky headlands running into the sea at both ends.
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 34; i++) {
          const z = 4 + r() * 22, x = sx * (hw + 1.5 + r() * 9 + Math.max(0, z - 10) * 0.5);
          const s = 1.0 + r() * 2.2 + Math.max(0, z - 8) * 0.1;
          B.add(this.rockGeo(Math.floor(r() * 9999)), Mt.rock, x, this.terrain(x, z) + s * 0.25 - (z > a.h * M / 2 ? 0.6 : 0), z, r(), r() * 6, r() * 0.4, s * 1.2, s * 0.8, s);
        }
        // A "road closed" trestle where the road vanishes into a drift.
        {
          const tx = sx * (hw + 1.0), tz = hn + 0.6, ty = this.terrain(tx, tz), wood = this.col(0xc9c0a6, 0.9);
          // Two splayed legs each end, a striped bar across, one end kicked lower by the wind.
          for (const e of [-1, 1]) for (const l of [-1, 1]) {
            const drop = e > 0 ? 0.12 : 0;
            B.add(new THREE.BoxGeometry(0.06, 1.05, 0.06), wood, tx + l * 0.18, ty + 0.45 - drop, tz + e * 1.0, l * 0.32, 0, 0);
          }
          B.add(new THREE.BoxGeometry(0.06, 0.24, 2.3), wood, tx, ty + 0.9, tz, 0.06, 0, 0);
          for (let i = 0; i < 4; i++) B.add(new THREE.BoxGeometry(0.065, 0.24, 0.26), this.col(0xa85a44, 0.9), tx, ty + 0.9 + (i - 1.5) * 0.06 * 0.06, tz - 0.86 + i * 0.58, 0.06, 0, 0);
        }
      }
      // Telegraph poles along the road, wires sagging between them, one leaning hard.
      const poles = [];
      for (let x = -hw - 8; x <= hw + 8; x += 13 + r() * 3) {
        const lean = Math.abs(x) < 4 ? 0.14 : (r() - 0.5) * 0.06;
        const z = hn - 1.9, h = 6.4;
        B.add(new THREE.CylinderGeometry(0.11, 0.14, h, 8), this.col(0x4a3e34, 1), x, this.terrain(x, z) + h / 2, z, 0, 0, lean);
        const top = [x - Math.sin(lean) * h, this.terrain(x, z) + h - 0.3, z];
        B.add(new THREE.BoxGeometry(0.1, 0.1, 1.4), this.col(0x4a3e34, 1), top[0], top[1], top[2]);
        poles.push(top);
      }
      for (let i = 1; i < poles.length; i++) for (const off of [-0.6, 0.6]) {
        const p0 = poles[i - 1], p1 = poles[i];
        for (let k = 0; k < 6; k++) {
          const t0 = k / 6, t1 = (k + 1) / 6;
          const y0 = p0[1] + (p1[1] - p0[1]) * t0 - Math.sin(t0 * Math.PI) * 0.6, y1 = p0[1] + (p1[1] - p0[1]) * t1 - Math.sin(t1 * Math.PI) * 0.6;
          const x0 = p0[0] + (p1[0] - p0[0]) * t0, x1 = p0[0] + (p1[0] - p0[0]) * t1;
          const len = Math.hypot(x1 - x0, y1 - y0);
          B.add(new THREE.CylinderGeometry(0.01, 0.01, len, 3), Mt.black, (x0 + x1) / 2, (y0 + y1) / 2, p0[2] + off, 0, 0, Math.atan2(x1 - x0, y1 - y0) * -1 + Math.PI);
        }
      }
      // Wind-bent pines on the far dunes.
      for (let i = 0; i < 14; i++) {
        const x = (r() - 0.5) * 2 * (hw + 14), z = hn - 6 - r() * 16;
        this.pine({ x: x / M, y: z / M, r: 12, y0: this.terrain(x, z) - 0.2 }, r);
      }
      B.at(0, 0, 0);
      // A low far shore across the bay, grey in the haze.
      const far = this.col(0x9aa6a6, 1);
      for (const sx of [-1, 1]) B.add(new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), far, sx * 150, -2, 140, 0, 0, 0, 110, 9, 26);
    }

    // ---------------------------------------------------------------------------------------------
    // Grass: instanced clumps on the dunes, along the north, a few round the house.
    // ---------------------------------------------------------------------------------------------
    grass() {
      const THREE = this.THREE, a = this.arena, r = RH.rng(777);
      const blades = 11, pos = [], col = [], idx = [];
      for (let b = 0; b < blades; b++) {
        const ang = r() * TAU, out = 0.05 + r() * 0.35, h = 0.35 + r() * 0.45, w = 0.025;
        const base = pos.length / 3;
        for (let s = 0; s <= 3; s++) {
          const t = s / 3, bend = out * t * t;
          const cx = Math.cos(ang) * bend, cz = Math.sin(ang) * bend, y = h * t * (1 - out * 0.3 * t);
          const ww = w * (1 - t * 0.9);
          pos.push(cx - Math.sin(ang) * ww, y, cz + Math.cos(ang) * ww, cx + Math.sin(ang) * ww, y, cz - Math.cos(ang) * ww);
          const c = mixc([96, 104, 76], [196, 186, 140], t * 0.9 + r() * 0.1).map((v) => (v / 255) ** 2.2);
          col.push(...c, ...c);
        }
        for (let s = 0; s < 3; s++) { const k = base + s * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const nrm = g.attributes.normal;
      for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, nrm.getX(i) * 0.3, 1, nrm.getZ(i) * 0.3);
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.35 });
      mat.color.setRGB(0.6, 0.55, 0.33); // every blade takes full sun and sky from above: hold it to dry straw green
      const time = { value: 0 };
      this.grassTime = time;
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = time;
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nfloat ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;\ntransformed.x += sin(uTime * 1.1 + ph) * 0.05 * position.y * position.y * 4.0;\ntransformed.z += sin(uTime * 0.8 + ph * 1.3) * 0.03 * position.y;');
      };
      RH.art.leafLight(mat); // the backs of the blades were black
      const spots = [];
      const tryAdd = (x, z, s) => spots.push([x, z, s]);
      // On and round each dune.
      for (const d of this.dunes) {
        const n = Math.round(d.w * d.d * 1.6);
        for (let i = 0; i < n; i++) {
          const u = (r() - 0.5) * (d.w + d.skirt), v = (r() - 0.5) * (d.d + d.skirt);
          const c = Math.cos(-d.a), s = Math.sin(-d.a);
          const x = d.x + u * c + v * s, z = d.z - u * s + v * c;
          const e = Math.hypot(Math.max(0, Math.abs(u) - d.w / 2 + 0.25), Math.max(0, Math.abs(v) - d.d / 2 + 0.25)) / (d.skirt + 0.25);
          if (e >= 1) continue;
          tryAdd(x, z, 0.8 + r() * 0.6, d.H * Math.pow(1 - e, 1.6));
          spots[spots.length - 1].push(d.H * Math.pow(1 - e, 1.6));
        }
      }
      // Scrub along the north edge and the land beyond; tufts by the house walls and fence.
      const hw = a.w * M / 2, hn = -a.h * M / 2;
      for (let i = 0; i < 2600; i++) {
        const x = (r() - 0.5) * 2 * (hw + 24), z = hn - 3 + (r() - 0.6) * 28;
        if (z > hn - 2.4 && z < -16.2) continue;
        if (Math.abs(x) < hw && z > -16.2 && r() < 0.75) continue;
        if (z > -7) continue;
        spots.push([x, z, 0.7 + r() * 0.7, this.terrain(x, z)]);
      }
      for (let i = 0; i < 900; i++) {
        const x = (r() - 0.5) * 2 * (hw + 20), z = -4 + r() * 12;
        if (Math.abs(x) > hw + 0.5) spots.push([x, z, 0.8 + r() * 0.6, this.terrain(x, z)]);
      }
      for (let i = 0; i < 160; i++) {
        const t = r(), sx = r() < 0.5 ? -1 : 1;
        spots.push([sx * (10.2 + r() * 0.6), -8 + t * 10.5, 0.5 + r() * 0.4, 0]);
        spots.push([(r() - 0.5) * 20, -8.3 - r() * 0.5, 0.5 + r() * 0.4, 0]);
      }
      const mesh = new THREE.InstancedMesh(g, mat, spots.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      spots.forEach(([x, z, s, y], i) => {
        e.set((r() - 0.5) * 0.2, r() * TAU, (r() - 0.5) * 0.2);
        q.setFromEuler(e);
        m4.compose(new THREE.Vector3(x, (y || 0) - 0.02, z), q, new THREE.Vector3(s, s * (0.8 + r() * 0.5), s));
        mesh.setMatrixAt(i, m4);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // Sunlight through the hole in the roof: slow dust hanging in it.
    shafts() {
      const THREE = this.THREE, h = this.data.roofHole;
      if (!h) return;
      const S = this.sunDir, top = WALL_H + 1.6;
      const len = top / S.y;
      const r = RH.rng(5);
      // Dust motes drifting in the light.
      const n = 260, p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const t = r();
        p[i * 3] = (h.x0 + (h.x1 - h.x0) * r()) * M - S.x * t * len;
        p[i * 3 + 1] = top - S.y * t * len;
        p[i * 3 + 2] = (h.y0 + (h.y1 - h.y0) * r()) * M - S.z * t * len;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      const dots = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff2dc, size: 0.012, transparent: true, opacity: 0.5, depthWrite: false }));
      this.scene.add(dots);
      this.anim.push((t) => { dots.position.set(Math.sin(t * 0.05) * 0.15, Math.sin(t * 0.07) * 0.1, Math.cos(t * 0.04) * 0.15); });
    }

    // ---------------------------------------------------------------------------------------------
    // Crates (stacked fish boxes) and barrels (fuel drums): their own groups so they can vanish.
    // ---------------------------------------------------------------------------------------------
    makeProps() {
      const THREE = this.THREE, Mt = this.M;
      const props = new Map();
      const S = RH.stock(this.kit);
      const slat = this.surf('fishbox', { painter: 'drift', args: [82], color: 0xb8c4c8, bump: 1 }), pale = this.surf('fishbox2', { painter: 'drift', args: [84], color: 0xd0c4a8, bump: 1 });
      const plank = (w, h, d, r) => S.board(w, h, d, r, 1.1);
      for (const o of this.arena.crates) {
        const s = o.w * M, h = o.height * M, r = RH.rng(Math.round(o.x * 7 + o.y));
        const n = 4, ch = h / n;
        // Fish boxes: three slats a side nailed to corner posts, a hand hole cut in the ends, rope left in the top one.
        const g = RH.stockPiece(this.kit, (B) => {
          for (let i = 0; i < n; i++) {
            const w = s * (0.92 + r() * 0.08), wood = r() < 0.7 ? slat : pale, x0 = (r() - 0.5) * 0.06, z0 = (r() - 0.5) * 0.06;
            B.at(x0, z0, (r() - 0.5) * 0.25);
            const y = i * ch;
            for (let q = 0; q < 5; q++) B.add(plank(w - 0.04, 0.016, w / 5 - 0.012, r), wood, 0, y + 0.012, (q - 2) * ((w - 0.03) / 5));
            for (const e of [-1, 1]) for (const f of [-1, 1]) B.add(plank(ch - 0.012, 0.04, 0.04, r), wood, e * (w / 2 - 0.038), y + ch / 2, f * (w / 2 - 0.038), 0, 0, Math.PI / 2);
            for (let k = 0; k < 3; k++) for (const sd of [-1, 1]) {
              const yy = y + ch * (0.17 + k * 0.32), t = (r() - 0.5) * 0.012;
              B.add(plank(w, ch * 0.27, 0.018, r), wood, 0, yy, sd * (w / 2 - 0.009), 0, 0, t);
              if (k === 2) for (const e of [-1, 1]) B.add(plank(w * 0.36, ch * 0.27, 0.018, r), wood, sd * (w / 2 - 0.009), yy, e * w * 0.31, 0, Math.PI / 2);
              else B.add(plank(w - 0.036, ch * 0.27, 0.018, r), wood, sd * (w / 2 - 0.009), yy, 0, 0, Math.PI / 2, t);
              for (const e of [-1, 1]) { B.add(S.bolt, Mt.rust, e * (w / 2 - 0.035), yy, sd * (w / 2 + 0.001), sd * Math.PI / 2, 0, 0, 0.6, 0.6, 0.6); if (k < 2) B.add(S.bolt, Mt.rust, sd * (w / 2 + 0.001), yy, e * (w / 2 - 0.035), 0, 0, -sd * Math.PI / 2, 0.6, 0.6, 0.6); }
            }
            if (i === n - 1) {
              for (let k = 0; k < 4; k++) B.add(new THREE.TorusGeometry(0.15 + r() * 0.05, 0.014, 6, 22), Mt.rope, (r() - 0.5) * 0.05, y + 0.035 + k * 0.024, (r() - 0.5) * 0.05, Math.PI / 2 + (r() - 0.5) * 0.12, 0, 0);
              B.add(new THREE.SphereGeometry(0.075, 14, 10), this.col(0xc0603a, 0.55), w * 0.26, y + 0.09, w * 0.24);
            }
          }
          B.at(0, 0, 0);
        });
        g.position.set(o.x * M, 0, o.y * M);
        g.rotation.y = -o.a;
        this.scene.add(g);
        props.set('c' + Math.round(o.x) + ',' + Math.round(o.y), g);
      }
      const drum = [0x55707a, 0x8a5a42, 0x5f7a62].map((c, i) => this.surf('drum' + i, { painter: 'sheetmetal', args: [83 + i, c], rough: 0.62, metal: 0.35, bump: 0.6 }));
      for (const o of this.arena.barrels) {
        const R = o.r * M, h = o.height * M, k = Math.abs(Math.round(o.x + o.y));
        const g = RH.stockPiece(this.kit, (B) => { B.at(0, 0, 0); S.drum(B, R, h, { shell: drum[k % 3], lid: Mt.rust, trim: Mt.rust, seed: k, band: k % 2 ? null : this.col(0xcfc6ae, 0.8) }); });
        g.position.set(o.x * M, 0, o.y * M);
        g.rotation.y = o.x * 0.37;
        this.scene.add(g);
        props.set('b' + Math.round(o.x) + ',' + Math.round(o.y), g);
      }
      return props;
    }

    // Returns true when the shadows need drawing again.
    sync(game, time) {
      for (const u of this.uniforms) if (u.uTime) u.uTime.value = time;
      if (this.grassTime) this.grassTime.value = time;
      for (const fn of this.anim) fn(time);
      let changed = false;
      for (const [list, prefix] of [[game.crates, 'c'], [game.barrels, 'b']]) {
        for (const o of list) {
          const mesh = this.props.get(prefix + Math.round(o.x) + ',' + Math.round(o.y));
          if (mesh && mesh.visible === o.dead) { mesh.visible = !o.dead; changed = true; }
        }
      }
      return changed;
    }
  }

  RH.BeachWorld = BeachWorld;
})(globalThis.RH = globalThis.RH || {});
