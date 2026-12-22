// Small hand-made detail on every map: drums, pallets, sandbags, rope, shells, stains and the soft dark
// where things meet the floor. None of it changes play. Solid-looking props only stand where a player
// can never be (hard against walls, in pockets nobody fits into, or beyond the fence); out in the open
// there are only stains, cracks and debris lower than a boot.
// Contract: each world calls RH.props.dress(theme, world) once its scene is built.
(function (RH) {
  'use strict';

  const M = 1 / 40;
  const TAU = Math.PI * 2;

  // ---------- where things may go ----------

  // Which floor a player can reach, from the arena alone: a flood fill of player-centre positions from the
  // spawns. A prop whose footprint touches no reachable centre can never be walked into.
  function makeSpace(arena) {
    const R = RH.PLAYER_R || 18, w = arena.w, h = arena.h;
    const cell = w > 5000 ? 20 : 8;
    // Things a body cannot pass: tall enough not to step onto, and not floating over head height.
    // Crates and barrels are left out: they break, hop and roll, so their ground counts as open.
    const solid = arena.statics.filter((o) => (o.height || 0) > 44 && !o.walk && !((o.base || 0) >= 70));
    const BK = 160, buckets = new Map();
    const key = (i, j) => i * 100003 + j;
    for (const o of solid) {
      const b = o.bbox;
      for (let i = Math.floor(b[0] / BK); i <= Math.floor(b[2] / BK); i++) {
        for (let j = Math.floor(b[1] / BK); j <= Math.floor(b[3] / BK); j++) {
          let l = buckets.get(key(i, j));
          if (!l) buckets.set(key(i, j), (l = []));
          l.push(o);
        }
      }
    }
    const near = (x, y, r) => {
      const out = new Set();
      for (let i = Math.floor((x - r) / BK); i <= Math.floor((x + r) / BK); i++) {
        for (let j = Math.floor((y - r) / BK); j <= Math.floor((y + r) / BK); j++) {
          const l = buckets.get(key(i, j));
          if (l) for (const o of l) out.add(o);
        }
      }
      return out;
    };
    const touches = (x, y, r) => {
      if (Math.abs(x) > w / 2 - r || Math.abs(y) > h / 2 - r) return Math.abs(x) < w / 2 + 40 && Math.abs(y) < h / 2 + 40;
      for (const o of near(x, y, r)) if (RH.circleTouches(x, y, r, o)) return true;
      return false;
    };
    const nx = Math.ceil(w / cell), ny = Math.ceil(h / cell);
    const reach = new Uint8Array(nx * ny); // 0 unknown, 1 open, 2 reached, 3 shut
    const idx = (x, y) => {
      const i = Math.floor((x + w / 2) / cell), j = Math.floor((y + h / 2) / cell);
      return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i;
    };
    const centre = (k) => [((k % nx) + 0.5) * cell - w / 2, (Math.floor(k / nx) + 0.5) * cell - h / 2];
    const open = (k) => {
      if (!reach[k]) { const [x, y] = centre(k); reach[k] = touches(x, y, R) ? 3 : 1; }
      return reach[k] === 1;
    };
    const stack = [];
    const seeds = (arena.spawns || []).concat(arena.pickups || []);
    for (const s of seeds) {
      const k = idx(s.x, s.y);
      if (k >= 0 && open(k)) { reach[k] = 2; stack.push(k); }
    }
    while (stack.length) {
      const k = stack.pop(), i = k % nx, j = (k - i) / nx;
      if (i > 0 && open(k - 1)) { reach[k - 1] = 2; stack.push(k - 1); }
      if (i < nx - 1 && open(k + 1)) { reach[k + 1] = 2; stack.push(k + 1); }
      if (j > 0 && open(k - nx)) { reach[k - nx] = 2; stack.push(k - nx); }
      if (j < ny - 1 && open(k + nx)) { reach[k + nx] = 2; stack.push(k + nx); }
    }
    // Can a player's centre come within `pad` of (x, y)? Hard against a wall the answer is exact (the
    // circle of radius R - pad around the point touches the wall); elsewhere the flood fill decides.
    const reached = (x, y, pad) => {
      pad = pad || 0;
      if (touches(x, y, Math.max(0.5, R - pad))) return false;
      const p = Math.max(0, pad) + cell * 0.75;
      for (let yy = y - p; yy <= y + p; yy += cell) {
        for (let xx = x - p; xx <= x + p; xx += cell) {
          const k = idx(xx, yy);
          if (k >= 0 && reach[k] === 2) return true;
        }
      }
      return false;
    };
    // Places to keep entirely clear: spawns, pickups, the turntable, rails, parked machines.
    const keep = [];
    for (const s of arena.spawns || []) keep.push([s.x, s.y, 56]);
    for (const p of arena.pickups || []) keep.push([p.x, p.y, 48]);
    for (const v of arena.vehicles || []) keep.push([v.x, v.y, 260]);
    for (const c of (arena.crates || []).concat(arena.barrels || [])) keep.push([c.x, c.y, 34]);
    const tt = arena.turntable;
    const tracks = [];
    RH.art.mirrored(arena.tracks, (t) => tracks.push(t));
    const clear = (x, y, r) => {
      if (tt && Math.hypot(x, y) < tt.radius + 40 + r) return false;
      for (const [kx, ky, kr] of keep) if (Math.hypot(x - kx, y - ky) < kr + r) return false;
      for (const t of tracks) {
        const dx = t.x2 - t.x1, dy = t.y2 - t.y1, L2 = dx * dx + dy * dy || 1;
        const u = Math.max(0, Math.min(1, ((x - t.x1) * dx + (y - t.y1) * dy) / L2));
        if (Math.hypot(x - t.x1 - dx * u, y - t.y1 - dy * u) < 30 + r) return false;
      }
      return true;
    };
    // Inside an obstacle by more than a skin: nothing should be built into a wall.
    const buried = (x, y) => {
      for (const o of near(x, y, 2)) {
        if (o.circle) { if (Math.hypot(x - o.x, y - o.y) < o.r - 4) return true; continue; }
        if (RH.pointInPts(x, y, o.pts) && RH.closestOnPts(x, y, o.pts)[2] > 4) return true;
      }
      return false;
    };
    // Every corner and edge point of a footprint (x, y centre, w along angle a, d across) must be out of reach.
    const fits = (x, y, a, fw, fd, pad) => {
      const c = Math.cos(a), s = Math.sin(a);
      if (!clear(x, y, Math.max(fw, fd) / 2)) return false;
      const nu = Math.max(1, Math.ceil(fw / 6)), nv = Math.max(1, Math.ceil(fd / 6));
      for (let i = 0; i <= nu; i++) {
        for (let j = 0; j <= nv; j++) {
          const u = (i / nu - 0.5) * fw, v = (j / nv - 0.5) * fd;
          const px = x + u * c - v * s, py = y + u * s + v * c;
          if (reached(px, py, pad || 0) || buried(px, py)) return false;
        }
      }
      return true;
    };
    // Wall faces long enough to lean things on: start, end, outward normal, the obstacle.
    const faces = [];
    for (const o of solid) {
      if (o.circle || o.bound) continue;
      for (let i = 0; i < 4; i++) {
        const p = o.pts[i], q = o.pts[(i + 1) % 4];
        const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (L < 30) continue;
        const tx = (q[0] - p[0]) / L, ty = (q[1] - p[1]) / L;
        // Points go round the rect; the outward normal is the side away from the centre.
        let nxv = ty, nyv = -tx;
        const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
        if ((mx - o.x) * nxv + (my - o.y) * nyv < 0) { nxv = -nxv; nyv = -nyv; }
        faces.push({ o, p, q, L, tx, ty, nx: nxv, ny: nyv });
      }
    }
    // The fence itself, seen from inside.
    const bw = w / 2, bh = h / 2;
    for (const [p, q] of [[[-bw, -bh], [bw, -bh]], [[bw, -bh], [bw, bh]], [[bw, bh], [-bw, bh]], [[-bw, bh], [-bw, -bh]]]) {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), tx = (q[0] - p[0]) / L, ty = (q[1] - p[1]) / L;
      faces.push({ o: { kind: 'bound', height: 999, bound: true }, p, q, L, tx, ty, nx: -ty, ny: tx });
    }
    return { cell, solid, faces, reached, clear, fits, touches, near, buried };
  }

  // ---------- painted textures ----------
  // One atlas for every solid prop (colour, plus a second map: R = where paint is, which takes each copy's
  // own colour; G = roughness; B = metalness), and one for decals laid flat on floors.

  const A = 1024;
  const RECT = {
    steel: [0, 0, 256, 256], lid: [256, 0, 256, 256], wood: [512, 0, 256, 256], crate: [768, 0, 256, 256],
    burlap: [0, 256, 256, 256], rubber: [256, 256, 256, 256], rope: [512, 256, 256, 256], drift: [768, 256, 256, 256],
    plastic: [0, 512, 256, 256], stone: [256, 512, 128, 256], fire: [384, 512, 128, 64], notice: [384, 576, 128, 192], meat: [512, 512, 128, 256], heater: [640, 512, 128, 256], menu: [768, 512, 256, 256],
    sign: [0, 768, 512, 128], awning: [0, 896, 512, 128], towelA: [512, 768, 256, 128], towelB: [512, 896, 256, 128],
    danger: [768, 768, 128, 128], nosmoke: [896, 768, 128, 128], keepclear: [768, 896, 128, 128], restricted: [896, 896, 128, 128],
  };
  const DA = 512, DC = 128;
  const DECAL = { blob: 0, strip: 1, oil: 2, oil2: 3, crack: 4, ring: 5, steps: 6, tread: 7, weed: 8, soot: 9, litter: 10, drift: 11, wet: 12, crack2: 13 };

  const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lerp3 = (c, d, k) => [c[0] + (d[0] - c[0]) * k, c[1] + (d[1] - c[1]) * k, c[2] + (d[2] - c[2]) * k];
  const mul3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const FONT = '"Big Shoulders Stencil Display", "Bahnschrift Condensed", Bahnschrift, "Arial Narrow", sans-serif';
  const HAND = '"Segoe Print", "Bradley Hand", "Comic Sans MS", "Chalkboard SE", cursive, sans-serif';

  // Per-pixel pass over one rect of the atlas. fn(u, v, nx, ny) returns [r, g, b, paint, rough, metal, alpha?];
  // u, v run 0..1 across the rect with v = 0 at the top of the picture.
  function pixelPass(col, par, rect, fn) {
    const [x0, y0, w, h] = rect;
    const ci = col.getImageData(x0, y0, w, h), pi = par.getImageData(x0, y0, w, h), c = ci.data, p = pi.data;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        const o = fn((x + 0.5) / w, (y + 0.5) / h, x, y);
        c[i] = o[0]; c[i + 1] = o[1]; c[i + 2] = o[2]; c[i + 3] = o[6] === undefined ? 255 : o[6] * 255;
        p[i] = o[3] * 255; p[i + 1] = o[4] * 255; p[i + 2] = o[5] * 255; p[i + 3] = 255;
      }
    }
    col.putImageData(ci, x0, y0); par.putImageData(pi, x0, y0);
  }
  // Draws on both maps inside a rect: fn(g, isParams). Params strokes should use parCol(paint, rough, metal).
  function overlay(col, par, rect, fn) {
    for (const [g, isPar] of [[col, false], [par, true]]) {
      g.save(); g.beginPath(); g.rect(rect[0], rect[1], rect[2], rect[3]); g.clip(); g.translate(rect[0], rect[1]);
      fn(g, isPar);
      g.restore();
    }
  }
  const parCol = (m, r, me) => `rgb(${Math.round(m * 255)},${Math.round(r * 255)},${Math.round(me * 255)})`;
  // Noise sampler over any rect size (the art noise is square and tiles).
  const sampler = (seed, cx, cy, oct, n) => {
    n = n || 128;
    const f = RH.art.noise(n, cx, cy, RH.rng(seed), oct || 4);
    return (u, v) => f[(((v * n) | 0) % n + n) % n * n + ((((u * n) | 0) % n) + n) % n];
  };

  // Wobbly hand lettering: each glyph a touch off the line and turned.
  function handText(g, text, x, y, size, font, fill, r, opt) {
    opt = opt || {};
    g.font = `${opt.weight || 800} ${size}px ${font}`;
    g.textBaseline = 'middle';
    let total = 0;
    for (const ch of text) total += g.measureText(ch).width * (opt.track || 1);
    let cx = opt.align === 'left' ? x : x - total / 2;
    for (const ch of text) {
      const cw = g.measureText(ch).width * (opt.track || 1);
      g.save();
      g.translate(cx + cw / 2 + (r() - 0.5) * size * 0.04, y + (r() - 0.5) * size * 0.07);
      g.rotate((r() - 0.5) * (opt.wobble || 0.07));
      g.textAlign = 'center';
      if (opt.shadow) { g.fillStyle = opt.shadow; g.fillText(ch, size * 0.06, size * 0.07); }
      g.fillStyle = fill;
      g.globalAlpha = opt.alpha || 1;
      g.fillText(ch, 0, 0);
      g.restore();
      cx += cw;
    }
  }

  function paintAtlas() {
    const art = RH.art;
    const colC = art.canvas(A, A), parC = art.canvas(A, A);
    const col = colC.getContext('2d', { willReadFrequently: true }), par = parC.getContext('2d', { willReadFrequently: true });
    col.fillStyle = '#808080'; col.fillRect(0, 0, A, A);
    par.fillStyle = parCol(1, 0.8, 0); par.fillRect(0, 0, A, A);
    const RUST = [112, 54, 24], RUST2 = [78, 40, 22], BARE = [86, 84, 80], DIRT = [62, 52, 40];

    // Painted steel: the paint takes each drum's colour; chips to bare metal at the rims, rust runs from
    // the chips, grime and splash thrown up from the floor.
    {
      const n1 = sampler(11, 5, 5, 5, 256), n2 = sampler(12, 22, 22, 3, 256), st = sampler(13, 40, 3, 3, 256), ch = sampler(14, 12, 12, 4, 256);
      pixelPass(col, par, RECT.steel, (u, v) => {
        const a = n1(u, v), b = n2(u, v), edge = Math.max(sm(0.09, 0, v), sm(0.91, 1, v), sm(0.05, 0, u) * 0.6, sm(0.95, 1, u) * 0.6);
        const cn = ch(u, v) + edge * 0.3 + (b - 0.5) * 0.12;
        let c = mul3([236, 234, 228], 0.8 + a * 0.22 - b * 0.05), m = 1, ro = 0.5 + b * 0.18, me = 0.18;
        const run = sm(0.68, 0.86, st(u, v)) * sm(0.03, 0.14, v) * (1 - sm(0.2, 0.8, v)) * 0.8;
        if (run > 0) { c = lerp3(c, mul3(RUST, 0.75 + b * 0.5), run * 0.85); m *= 1 - run * 0.85; ro += run * 0.3; }
        const blot = sm(0.88, 0.97, a * 0.55 + b * 0.55);
        if (blot > 0) { c = lerp3(c, mul3(RUST2, 0.8 + b * 0.5), blot); m *= 1 - blot; ro = Math.max(ro, 0.85 * blot); }
        const rim = sm(0.7, 0.74, cn), chip = sm(0.75, 0.77, cn);
        if (rim > 0) { c = lerp3(c, RUST, (rim - chip) * 0.8); m *= 1 - (rim - chip) * 0.8; }
        if (chip > 0) { c = lerp3(c, mul3(BARE, 0.75 + b * 0.5), chip); m *= 1 - chip; ro = ro * (1 - chip) + 0.4 * chip; me = me * (1 - chip) + 0.65 * chip; }
        const gr = sm(0.62, 1.0, v) * (0.55 + a * 0.6);
        c = lerp3(mul3(c, 1 - gr * 0.25), DIRT, gr * 0.4); m *= 1 - gr * 0.35; ro += gr * 0.2;
        return [c[0], c[1], c[2], m, Math.min(1, ro), me];
      });
      const r = RH.rng(15);
      overlay(col, par, RECT.steel, (g, P) => {
        for (let i = 0; i < 46; i++) {
          const x = r() * 256, y = 30 + r() * 200, a = (r() - 0.5) * 1.2 + (r() < 0.5 ? 0 : Math.PI);
          art.line(g, x, y, x + Math.cos(a) * (6 + r() * 26), y + Math.sin(a) * (2 + r() * 8), P ? parCol(0, 0.4, 0.6) : 'rgba(150,146,140,.8)', 0.8 + r());
        }
      });
    }

    // Drum head: pressed rings, two bungs, rain standing in the rim and rusting it.
    {
      const n1 = sampler(21, 6, 6, 5, 256), n2 = sampler(22, 24, 24, 3, 256);
      pixelPass(col, par, RECT.lid, (u, v) => {
        const dx = u - 0.5, dy = v - 0.5, d = Math.hypot(dx, dy) * 2, a = n1(u, v), b = n2(u, v);
        let c = mul3([232, 230, 224], 0.78 + a * 0.25), m = 1, ro = 0.5, me = 0.18;
        const groove = Math.exp(-Math.pow((d - 0.78) / 0.025, 2)) + Math.exp(-Math.pow((d - 0.5) / 0.02, 2)) * 0.6;
        c = mul3(c, 1 - groove * 0.35);
        const pool = sm(0.68, 0.8, d) * sm(1.0, 0.86, d) * sm(0.35, 0.65, a + b * 0.3);
        const rust = Math.max(pool, sm(0.78, 0.9, a * 0.5 + b * 0.6));
        if (rust > 0) { c = lerp3(c, mul3(RUST, 0.7 + b * 0.6), rust); m *= 1 - rust; ro = 0.5 + rust * 0.45; }
        const stain = sm(0.5, 0.7, a) * 0.25;
        c = mul3(c, 1 - stain);
        for (const bx of [0.24, 0.76]) {
          const bd = Math.hypot(u - bx, v - 0.5);
          if (bd < 0.075) { const k = sm(0.075, 0.06, bd); c = lerp3(c, mul3(BARE, bd < 0.04 ? 0.7 : 1.05), k); m *= 1 - k; me = 0.6 * k + me * (1 - k); }
        }
        return [c[0], c[1], c[2], m, Math.min(1, ro), me];
      });
    }

    // Bare boards: grain along u, knots, silvering, nail stains, dirt in from the edges.
    {
      const g1 = sampler(31, 3, 36, 4, 256), g2 = sampler(32, 8, 80, 2, 256), w1 = sampler(33, 4, 4, 4, 256);
      pixelPass(col, par, RECT.wood, (u, v) => {
        const a = g1(u, v), b = g2(u, v), s = w1(u, v);
        let c = mul3([204, 190, 170], 0.72 + a * 0.42 + (b - 0.5) * 0.18);
        c = lerp3(c, [128, 124, 114], sm(0.45, 0.85, s) * 0.55);
        const e = Math.min(u, 1 - u, v, 1 - v);
        c = mul3(c, 0.7 + 0.3 * sm(0, 0.07, e));
        return [c[0], c[1], c[2], 1, 0.86 + b * 0.1, 0];
      });
      const r = RH.rng(34);
      overlay(col, par, RECT.wood, (g, P) => {
        if (P) return;
        for (let i = 0; i < 5; i++) {
          const x = r() * 256, y = r() * 256;
          g.save(); g.translate(x, y); g.scale(2.6, 1);
          art.disc(g, 0, 0, 3 + r() * 4, 'rgba(60,36,20,.55)'); art.ring(g, 0, 0, 7 + r() * 3, 'rgba(60,36,20,.22)', 1.6);
          g.restore();
        }
        for (const x of [14, 242]) for (const y of [64, 192]) { art.disc(g, x, y, 3, '#2a1c14'); g.fillStyle = 'rgba(90,40,16,.35)'; g.fillRect(x - 2, y, 4, 20 + r() * 20); }
        for (let i = 0; i < 6; i++) art.line(g, r() * 256, r() * 256, r() * 256, r() * 256, 'rgba(30,20,12,.25)', 1);
      });
    }

    // Ammunition crate: painted boards (paint takes the copy's colour), stencil, wear to the wood at the edges.
    {
      const g1 = sampler(41, 3, 40, 4, 256), wear = sampler(42, 10, 10, 4, 256), n1 = sampler(43, 5, 5, 4, 256);
      pixelPass(col, par, RECT.crate, (u, v) => {
        const a = g1(u, v), e = Math.min(u, 1 - u, v, 1 - v), seam = Math.min(Math.abs(v - 0.25), Math.abs(v - 0.5), Math.abs(v - 0.75));
        let c = mul3([214, 212, 200], 0.82 + a * 0.2 + n1(u, v) * 0.1), m = 1, ro = 0.75;
        const worn = sm(0.66, 0.7, wear(u, v) + sm(0.08, 0, e) * 0.35 + sm(0.02, 0, seam) * 0.2);
        if (worn > 0) { c = lerp3(c, mul3([150, 118, 80], 0.7 + a * 0.5), worn); m *= 1 - worn; ro = 0.9; }
        if (seam < 0.006) { c = mul3(c, 0.35); m *= 0.3; }
        c = mul3(c, 0.72 + 0.28 * sm(0, 0.06, e));
        return [c[0], c[1], c[2], m, ro, 0];
      });
      const r = RH.rng(44);
      overlay(col, par, RECT.crate, (g, P) => {
        const ink = P ? parCol(0, 0.7, 0) : 'rgba(226,214,160,.9)';
        g.globalAlpha = 0.9;
        handText(g, 'CTG 7.62MM', 128, 104, 30, FONT, ink, r, { wobble: 0.03 });
        handText(g, '880 LINKED', 128, 142, 24, FONT, ink, r, { wobble: 0.03 });
        if (!P) { g.fillStyle = 'rgba(226,214,160,.85)'; g.fillRect(70, 166, 116, 6); }
        else { g.fillStyle = ink; g.fillRect(70, 166, 116, 6); }
      });
    }

    // Hessian: a coarse weave, fibres, dust settled in it.
    {
      const n1 = sampler(51, 6, 6, 4, 256), f = sampler(52, 64, 64, 2, 256);
      pixelPass(col, par, RECT.burlap, (u, v) => {
        const wx = Math.sin(u * TAU * 40) * 0.5 + 0.5, wy = Math.sin(v * TAU * 40) * 0.5 + 0.5;
        const weave = ((Math.floor(u * 40) + Math.floor(v * 40)) % 2 ? wx : wy);
        const k = 0.72 + weave * 0.22 + (f(u, v) - 0.5) * 0.25 + (n1(u, v) - 0.5) * 0.18;
        let c = mul3([214, 208, 196], k);
        c = lerp3(c, [160, 150, 132], sm(0.55, 0.9, n1(u, v)) * 0.4);
        return [c[0], c[1], c[2], 1, 1, 0];
      });
    }

    // Rubber: tread blocks across the middle, sidewall lettering ghosts, dust packed in the grooves.
    {
      const n1 = sampler(61, 8, 8, 4, 256);
      pixelPass(col, par, RECT.rubber, (u, v) => {
        const band = v > 0.22 && v < 0.78;
        let k = 0.85 + (n1(u, v) - 0.5) * 0.25;
        let c = [58, 56, 54];
        if (band) {
          const t = (u * 24 + Math.abs(v - 0.5) * 3) % 1;
          if (t < 0.16 || Math.abs(v - 0.5) < 0.02) { c = lerp3(c, [120, 108, 90], 0.45); k *= 0.75; }
        }
        c = lerp3(mul3(c, k), [140, 126, 104], sm(0.6, 0.9, n1(u, v)) * 0.25);
        return [c[0], c[1], c[2], 1, 0.92, 0];
      });
    }

    // Rope: three-strand lay, fibres standing up, darker in the cores.
    {
      const f = sampler(71, 80, 20, 2, 256), n1 = sampler(72, 5, 5, 4, 256);
      pixelPass(col, par, RECT.rope, (u, v) => {
        const t = (u * 10 + v * 3) % 1, k = 0.55 + 0.45 * Math.sin(Math.PI * t);
        let c = mul3([220, 212, 196], k * (0.85 + (f(u, v) - 0.5) * 0.35));
        c = lerp3(c, [120, 108, 86], sm(0.6, 0.9, n1(u, v)) * 0.35);
        return [c[0], c[1], c[2], 1, 0.95, 0];
      });
    }

    // Driftwood: sun-bleached silver, long checks along the grain, sand in the cracks.
    {
      const g1 = sampler(81, 2, 30, 4, 256), g2 = sampler(82, 4, 90, 2, 256), n1 = sampler(83, 6, 6, 4, 256);
      pixelPass(col, par, RECT.drift, (u, v) => {
        const a = g1(u, v), b = g2(u, v);
        let c = mul3([186, 178, 162], 0.74 + a * 0.32);
        if (b > 0.72) c = mul3(c, 0.55);
        c = lerp3(c, [150, 126, 96], sm(0.55, 0.85, n1(u, v)) * 0.4);
        return [c[0], c[1], c[2], 1, 0.95, 0];
      });
    }

    // Moulded plastic: scuffs, a dull bloom from the sun, dirt from the bottom up.
    {
      const n1 = sampler(91, 6, 6, 4, 256), n2 = sampler(92, 30, 30, 2, 256);
      pixelPass(col, par, RECT.plastic, (u, v) => {
        let c = mul3([240, 238, 234], 0.86 + n1(u, v) * 0.14 - sm(0.7, 0.95, n2(u, v)) * 0.15);
        const gr = sm(0.7, 1, v) * (0.5 + n1(u, v) * 0.6);
        c = lerp3(c, [96, 84, 66], gr * 0.45);
        return [c[0], c[1], c[2], 1 - gr * 0.4, 0.5 + gr * 0.3 + n2(u, v) * 0.15, 0];
      });
      const r = RH.rng(93);
      overlay(col, par, RECT.plastic, (g, P) => {
        for (let i = 0; i < 60; i++) {
          const x = r() * 256, y = r() * 256;
          art.line(g, x, y, x + (r() - 0.5) * 30, y + (r() - 0.5) * 8, P ? parCol(1, 0.85, 0) : 'rgba(80,70,60,.28)', 0.8);
        }
      });
    }

    // Stone and shell: speckle and grain.
    {
      const n1 = sampler(101, 10, 10, 4, 256), n2 = sampler(102, 60, 60, 2, 256);
      pixelPass(col, par, RECT.stone, (u, v) => {
        const k = 0.7 + n1(u, v) * 0.3 + (n2(u, v) > 0.7 ? -0.25 : n2(u, v) < 0.2 ? 0.12 : 0);
        const c = mul3([220, 214, 204], k);
        return [c[0], c[1], c[2], 1, 0.8, 0];
      });
    }

    // Fire board: red, white letters, hooks below for the buckets.
    {
      const n1 = sampler(181, 8, 3, 4, 128);
      pixelPass(col, par, RECT.fire, (u, v) => { const c = mul3([176, 30, 22], 0.8 + n1(u, v) * 0.3); return [c[0], c[1], c[2], 0, 0.6, 0]; });
      const r = RH.rng(182);
      overlay(col, par, RECT.fire, (g, P) => { if (!P) handText(g, 'FIRE', 64, 33, 40, FONT, '#efe8da', r, { track: 1.2, wobble: 0.04 }); });
    }
    // Notice board: cork, curling papers, a timetable, a lost-dog bill, pins.
    {
      const n1 = sampler(183, 20, 20, 3, 128);
      pixelPass(col, par, RECT.notice, (u, v) => {
        const e = Math.min(u, 1 - u, v * 1.5, (1 - v) * 1.5);
        const c = e < 0.06 ? mul3([92, 60, 36], 0.8 + n1(u, v) * 0.4) : mul3([150, 108, 70], 0.75 + n1(u, v) * 0.4);
        return [c[0], c[1], c[2], 0, 0.95, 0];
      });
      const r = RH.rng(184);
      overlay(col, par, RECT.notice, (g, P) => {
        if (P) return;
        const papers = [[14, 16, 52, 70, '#e8e2d0'], [70, 12, 44, 56, '#f0dc8a'], [20, 94, 46, 60, '#dfe6e8'], [72, 78, 42, 86, '#ece6d8']];
        for (const [x, y, w, h, c] of papers) {
          g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((r() - 0.5) * 0.12);
          g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
          g.fillStyle = c; g.fillRect(-w / 2, -h / 2, w, h);
          g.fillStyle = 'rgba(40,36,30,.7)'; g.fillRect(-w / 2 + 5, -h / 2 + 6, w * 0.6, 4);
          for (let k = 0; k < Math.floor(h / 8) - 1; k++) g.fillRect(-w / 2 + 5, -h / 2 + 15 + k * 7, (w - 10) * (0.5 + r() * 0.5), 1.6);
          RH.art.disc(g, 0, -h / 2 + 4, 2.5, ['#c8281e', '#2a5ac8', '#e8c020'][Math.floor(r() * 3)]);
          g.restore();
        }
      });
    }

    // Döner: stacked slices, the outside seared, fat running down, burnt tips at the edges.
    {
      const n1 = sampler(111, 4, 30, 4, 128), n2 = sampler(112, 16, 60, 3, 128), n3 = sampler(113, 30, 8, 3, 128);
      pixelPass(col, par, RECT.meat, (u, v) => {
        const a = n1(u, v), b = n2(u, v), layer = 0.5 + 0.5 * Math.sin(v * TAU * 22 + a * 6);
        let c = lerp3([164, 92, 52], [112, 58, 30], layer * 0.6);
        c = lerp3(c, [78, 36, 18], sm(0.62, 0.85, b));
        c = lerp3(c, [212, 160, 104], sm(0.7, 0.9, n3(u, v)) * 0.6);
        c = mul3(c, 0.85 + a * 0.3);
        return [c[0], c[1], c[2], 0, 0.45 + b * 0.2, 0];
      });
    }

    // Grill back: soot-black steel with a grid of burner tiles (the glow is laid over these).
    {
      const n1 = sampler(121, 8, 8, 4, 128);
      pixelPass(col, par, RECT.heater, (u, v) => {
        const gx = (u * 3) % 1, gy = (v * 6) % 1, tile = gx > 0.08 && gx < 0.92 && gy > 0.06 && gy < 0.94;
        let c = tile ? [150, 72, 34] : [40, 38, 36];
        c = mul3(c, 0.75 + n1(u, v) * 0.4);
        return [c[0], c[1], c[2], 0, tile ? 0.9 : 0.5, tile ? 0 : 0.6];
      });
    }

    // Menu: a chalkboard in a painted frame, written by hand.
    {
      const n1 = sampler(131, 8, 8, 4, 256), n2 = sampler(132, 40, 40, 2, 256);
      pixelPass(col, par, RECT.menu, (u, v) => {
        const e = Math.min(u, 1 - u, v, 1 - v);
        if (e < 0.05) {
          const c = mul3([178, 40, 30], 0.75 + n1(u, v) * 0.35);
          return [c[0], c[1], c[2], 0, 0.7, 0];
        }
        const c = mul3([34, 40, 36], 0.85 + n1(u, v) * 0.35 + (n2(u, v) - 0.5) * 0.15);
        return [c[0], c[1], c[2], 0, 0.95, 0];
      });
      const r = RH.rng(133);
      overlay(col, par, RECT.menu, (g, P) => {
        if (P) return;
        const chalk = 'rgba(236,232,220,.86)';
        handText(g, 'MENU', 128, 40, 34, HAND, chalk, r, { weight: 700, wobble: 0.1 });
        art.line(g, 70, 60, 188, 62, 'rgba(236,232,220,.5)', 2);
        const items = [['Döner', '6.50'], ['Dürüm', '7.00'], ['Lahmacun', '4.50'], ['Chips', '3.00'], ['Çay', '1.50']];
        items.forEach(([name, price], i) => {
          const y = 88 + i * 30;
          handText(g, name, 28, y, 21, HAND, chalk, r, { weight: 600, align: 'left', wobble: 0.08 });
          handText(g, price, 200, y, 20, HAND, 'rgba(250,214,120,.9)', r, { weight: 600, wobble: 0.08 });
        });
        // Smudges where it was wiped.
        for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(200,200,190,.05)'; g.beginPath(); g.ellipse(30 + r() * 200, 40 + r() * 190, 30 + r() * 30, 8 + r() * 10, r(), 0, TAU); g.fill(); }
      });
    }

    // Shop sign: red board, cream border, the name in big hand-cut letters; sun and rain have had it.
    {
      const n1 = sampler(141, 10, 3, 5, 256), n2 = sampler(142, 40, 10, 3, 256);
      pixelPass(col, par, RECT.sign, (u, v) => {
        const c = mul3([168, 34, 26], 0.8 + n1(u, v) * 0.3);
        return [c[0], c[1], c[2], 0, 0.6, 0];
      });
      const r = RH.rng(143);
      overlay(col, par, RECT.sign, (g, P) => {
        if (P) return;
        g.strokeStyle = '#efe2c0'; g.lineWidth = 6;
        g.strokeRect(9 + r() * 2, 9, 492 - r() * 3, 109 - r() * 2);
        handText(g, 'NIGHT TRAIN', 256, 30, 26, FONT, '#ffd25a', r, { weight: 800, track: 1.18, wobble: 0.05 });
        handText(g, 'KEBAB', 256, 82, 68, FONT, '#f6ead0', r, { weight: 900, track: 1.12, wobble: 0.05, shadow: 'rgba(40,8,4,.85)' });
        g.fillStyle = '#ffd25a';
        art.disc(g, 70, 82, 5, '#ffd25a'); art.disc(g, 442, 82, 5, '#ffd25a');
      });
      // Weather: flaking paint to grey board, dirt from the top edge.
      const ci = col.getImageData(0, 768, 512, 128), d = ci.data;
      for (let y = 0, i = 0; y < 128; y++) for (let x = 0; x < 512; x++, i += 4) {
        const u = x / 512, v = y / 128, flake = sm(0.78, 0.8, n2(u, v) + n1(u, v) * 0.15) * 0.85;
        const k = (0.85 + n1(u, v) * 0.2) * (1 - sm(0.25, 0, v) * 0.25);
        d[i] = d[i] * k * (1 - flake) + 108 * flake; d[i + 1] = d[i + 1] * k * (1 - flake) + 100 * flake; d[i + 2] = d[i + 2] * k * (1 - flake) + 92 * flake;
      }
      col.putImageData(ci, 0, 768);
    }

    // Awning canvas: red and cream stripes, sun-faded on top, a scalloped edge (alpha cut).
    {
      const n1 = sampler(151, 8, 3, 4, 256);
      pixelPass(col, par, RECT.awning, (u, v) => {
        const stripe = Math.floor(u * 12) % 2;
        let c = stripe ? [182, 36, 30] : [232, 220, 196];
        c = mul3(c, 0.78 + n1(u, v) * 0.3);
        c = lerp3(c, [90, 80, 70], sm(0.55, 1, v) * 0.25);
        const sc = (u * 24) % 1, edge = 0.86 + Math.sqrt(Math.max(0, 0.25 - (sc - 0.5) * (sc - 0.5))) * 0.26;
        return [c[0], c[1], c[2], 0, 0.95, 0, v < edge ? 1 : 0];
      });
    }

    // Two beach towels, fringed at the ends.
    {
      const n1 = sampler(161, 20, 4, 3, 256), n2 = sampler(162, 60, 60, 2, 256);
      const towel = (rect, bands) => pixelPass(col, par, rect, (u, v) => {
        const fr = u < 0.04 || u > 0.96;
        const b = bands[Math.min(bands.length - 1, Math.floor(v * bands.length))];
        const c = mul3(b, 0.82 + n1(u, v) * 0.15 + (n2(u, v) - 0.5) * 0.12);
        const fringe = fr ? ((v * 64) % 1 < 0.55 ? 1 : 0) * (u < 0.04 ? sm(0, 0.03, u + n2(u, v) * 0.01) : sm(1, 0.97, u)) : 1;
        return [c[0], c[1], c[2], 0, 1, 0, fringe > 0.5 ? 1 : 0];
      });
      towel(RECT.towelA, [[40, 92, 170], [236, 234, 226], [40, 92, 170], [236, 234, 226], [40, 92, 170], [236, 234, 226], [40, 92, 170]]);
      towel(RECT.towelB, [[234, 128, 36], [246, 206, 64], [44, 150, 150], [246, 206, 64], [234, 128, 36]]);
    }

    // Small enamel plates.
    {
      const plate = (rect, bg, draw, seed) => {
        const n1 = sampler(seed, 6, 6, 4, 128);
        pixelPass(col, par, rect, (u, v) => {
          const c = mul3(bg, 0.86 + n1(u, v) * 0.16);
          return [c[0], c[1], c[2], 0, 0.42, 0.1];
        });
        const r = RH.rng(seed + 1);
        overlay(col, par, rect, (g, P) => {
          if (P) return;
          draw(g, r);
          // Chips to black iron, rust weeping from the screws, grime from below.
          for (let i = 0; i < 8; i++) {
            const x = r() < 0.5 ? r() * 128 : (r() < 0.5 ? r() * 10 : 118 + r() * 10), y = r() < 0.6 ? (r() < 0.5 ? r() * 10 : 118 + r() * 10) : r() * 128, s = 1.5 + r() * 4;
            art.disc(g, x, y, s, '#24201c'); art.ring(g, x, y, s + 1, 'rgba(120,60,28,.5)', 1.5);
          }
          for (const [x, y] of [[9, 9], [119, 9], [9, 119], [119, 119]]) {
            art.disc(g, x, y, 3, '#3a3430');
            g.fillStyle = 'rgba(110,50,20,.3)'; g.fillRect(x - 1.5, y, 3, 10 + r() * 14);
          }
          const grd = g.createLinearGradient(0, 70, 0, 128); grd.addColorStop(0, 'rgba(40,32,24,0)'); grd.addColorStop(1, 'rgba(40,32,24,.35)');
          g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
        });
      };
      plate(RECT.danger, [232, 190, 40], (g, r) => {
        g.lineWidth = 5; g.strokeStyle = '#1c1814'; g.strokeRect(6, 6, 116, 116);
        art.poly(g, [[64, 18], [104, 82], [24, 82]], '#1c1814');
        art.poly(g, [[64, 30], [94, 76], [34, 76]], '#e8be28');
        handText(g, '!', 64, 60, 34, FONT, '#1c1814', r, { wobble: 0.02 });
        handText(g, 'DANGER', 64, 102, 24, FONT, '#1c1814', r, { wobble: 0.03 });
      }, 171);
      plate(RECT.nosmoke, [236, 232, 222], (g, r) => {
        g.fillStyle = '#d8d2c4'; g.fillRect(56, 44, 38, 9); g.fillStyle = '#c86a2a'; g.fillRect(88, 44, 8, 9);
        art.ring(g, 64, 50, 32, '#b8241c', 8);
        art.line(g, 42, 28, 86, 72, '#b8241c', 8);
        handText(g, 'NO SMOKING', 64, 102, 19, FONT, '#b8241c', r, { wobble: 0.03 });
      }, 173);
      plate(RECT.keepclear, [34, 70, 132], (g, r) => {
        g.lineWidth = 4; g.strokeStyle = '#e8e4da'; g.strokeRect(8, 8, 112, 112);
        handText(g, 'KEEP', 64, 46, 34, FONT, '#ece8de', r, { wobble: 0.03 });
        handText(g, 'CLEAR', 64, 84, 34, FONT, '#ece8de', r, { wobble: 0.03 });
      }, 175);
      plate(RECT.restricted, [182, 36, 26], (g, r) => {
        g.fillStyle = '#ece6d6'; g.fillRect(8, 64, 112, 50);
        handText(g, 'NO', 64, 36, 34, FONT, '#ece6d6', r, { wobble: 0.03 });
        handText(g, 'ENTRY', 64, 82, 26, FONT, '#b8241c', r, { wobble: 0.03 });
        handText(g, 'AUTH ONLY', 64, 104, 15, FONT, '#2a2420', r, { wobble: 0.03 });
      }, 177);
    }
    return { colC, parC };
  }

  // Decals: soft alpha shapes with their own colour. Black ones darken whatever they lie on.
  function paintDecals() {
    const art = RH.art, c = art.canvas(DA, DA), g = c.getContext('2d', { willReadFrequently: true });
    const cell = (i) => [(i % 4) * DC, Math.floor(i / 4) * DC];
    const pass = (i, seed, fn) => {
      const [x0, y0] = cell(i), img = g.getImageData(x0, y0, DC, DC), d = img.data;
      const n1 = sampler(seed, 4, 4, 4, DC), n2 = sampler(seed + 1, 16, 16, 3, DC);
      for (let y = 0, k = 0; y < DC; y++) for (let x = 0; x < DC; x++, k += 4) {
        const o = fn((x + 0.5) / DC, (y + 0.5) / DC, n1, n2);
        d[k] = o[0]; d[k + 1] = o[1]; d[k + 2] = o[2]; d[k + 3] = Math.max(0, Math.min(1, o[3])) * 255;
      }
      g.putImageData(img, x0, y0);
    };
    const radial = (u, v) => Math.hypot(u - 0.5, v - 0.5) * 2;
    // Contact shadow: dense in the middle, long soft tail.
    // White, so the same soft disc serves as a glow (additive) and, tinted black, as a contact shadow.
    pass(DECAL.blob, 201, (u, v, n1) => { const d = radial(u, v); return [255, 255, 255, Math.pow(Math.max(0, 1 - d), 1.7) * (0.9 + (n1(u, v) - 0.5) * 0.2)]; });
    // Wall foot: v = 0 at the wall, fading out, ragged along its length.
    pass(DECAL.strip, 203, (u, v, n1, n2) => {
      const w = Math.min(1, Math.min(u, 1 - u) * 14);
      return [0, 0, 0, Math.pow(Math.max(0, 1 - v), 1.5) * (0.8 + (n1(u, v) - 0.5) * 0.5 + (n2(u, v) - 0.5) * 0.2) * w];
    });
    // Oil: a dark core, a darker tide line, a thin halo soaked into the concrete.
    const oil = (i, seed, sq) => pass(i, seed, (u, v, n1, n2) => {
      const d = radial(u, v * sq + (1 - sq) / 2) + (n1(u, v) - 0.5) * 0.7 + (n2(u, v) - 0.5) * 0.15;
      const core = 1 - sm(0.42, 0.62, d), tide = Math.exp(-Math.pow((d - 0.6) / 0.05, 2)) * 0.5, halo = (1 - sm(0.6, 0.95, d)) * 0.25;
      return [14, 12, 10, Math.min(1, core * 0.75 + tide + halo)];
    });
    oil(DECAL.oil, 205, 1); oil(DECAL.oil2, 207, 1.6);
    // Rust ring left by a drum that stood here for years.
    pass(DECAL.ring, 209, (u, v, n1, n2) => {
      const d = radial(u, v), k = Math.exp(-Math.pow((d - 0.78 + (n1(u, v) - 0.5) * 0.1) / 0.07, 2));
      return [92, 44, 20, k * (0.6 + n2(u, v) * 0.5) + (1 - sm(0.2, 0.8, d)) * 0.1];
    });
    // Damp patch.
    pass(DECAL.wet, 211, (u, v, n1) => { const d = radial(u, v) + (n1(u, v) - 0.5) * 0.8; return [10, 12, 14, (1 - sm(0.4, 0.9, d)) * 0.55]; });
    // Soot.
    pass(DECAL.soot, 213, (u, v, n1, n2) => { const d = radial(u, v) + (n1(u, v) - 0.5) * 0.6; return [8, 6, 5, (1 - sm(0.1, 0.95, d)) * (0.7 + n2(u, v) * 0.3)]; });
    // Wind-blown sand banked against a wall foot (v = 0 at the wall).
    pass(DECAL.drift, 215, (u, v, n1, n2) => {
      const w = Math.min(1, Math.min(u, 1 - u) * 10);
      const k = (1 - sm(0.1 + n1(u, v) * 0.5, 0.8 + n1(u, v) * 0.2, v)) * w;
      return [206, 186, 148, k * (0.7 + (n2(u, v) - 0.5) * 0.3)];
    });
    // Vector cells.
    const r = RH.rng(217);
    const at = (i, fn) => { const [x0, y0] = cell(i); g.save(); g.beginPath(); g.rect(x0, y0, DC, DC); g.clip(); g.translate(x0, y0); fn(); g.restore(); };
    const crack = (i) => at(i, () => {
      g.lineCap = 'round';
      const branch = (x, y, a, n, w) => {
        for (let k = 0; k < n; k++) {
          const nx = x + Math.cos(a) * (6 + r() * 6), ny = y + Math.sin(a) * (6 + r() * 6);
          art.line(g, x, y, nx, ny, `rgba(10,8,6,${0.55 + w * 0.1})`, w);
          art.line(g, x + 0.8, y + 0.8, nx + 0.8, ny + 0.8, 'rgba(10,8,6,.15)', w * 2.6);
          x = nx; y = ny; a += (r() - 0.5) * 0.9;
          if (r() < 0.18 && w > 0.8) branch(x, y, a + (r() < 0.5 ? 0.9 : -0.9), Math.floor(n / 2), w * 0.6);
        }
      };
      branch(6, 64 + (r() - 0.5) * 30, (r() - 0.5) * 0.4, 16, 2.0);
    });
    crack(DECAL.crack); crack(DECAL.crack2);
    // Two prints of bare feet / shoes in sand: darker, with a light rim kicked up.
    at(DECAL.steps, () => {
      for (let k = 0; k < 4; k++) {
        const x = 20 + k * 28, y = 64 + (k % 2 ? 16 : -16);
        g.save(); g.translate(x, y); g.rotate(Math.PI / 2 + (r() - 0.5) * 0.2);
        g.fillStyle = 'rgba(120,96,64,.45)'; g.beginPath(); g.ellipse(0, -4, 6, 9, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(0, 10, 4.5, 5.5, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(250,236,206,.35)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(0.8, -4, 7, 10, 0, 0, TAU); g.stroke();
        g.restore();
      }
    });
    // Tyre track: two lines of blocks, dust-dark.
    at(DECAL.tread, () => {
      for (const y of [30, 98]) for (let x = 0; x < 128; x += 9) {
        g.fillStyle = `rgba(40,32,24,${0.3 + r() * 0.15})`;
        g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 5, y - 14); g.lineTo(x + 8, y); g.lineTo(x + 5, y + 14); g.lineTo(x, y + 14); g.lineTo(x + 3, y); g.closePath(); g.fill();
      }
    });
    // Wrack line: weed, a few sticks and shell bits.
    at(DECAL.weed, () => {
      for (let k = 0; k < 190; k++) {
        const x = 4 + r() * 120, y = 64 + (r() - 0.5) * 70 * r() * (0.4 + 0.6 * Math.sin((x / 128) * Math.PI)), a = (r() - 0.5) * 1.4, L = 4 + r() * 18;
        const cols = ['rgba(52,58,26,.9)', 'rgba(70,62,30,.9)', 'rgba(36,40,22,.95)', 'rgba(96,82,48,.85)'];
        g.strokeStyle = cols[Math.floor(r() * 4)]; g.lineWidth = 1.5 + r() * 3.5; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (r() - 0.5) * 5, y + Math.sin(a) * L * 0.5 + (r() - 0.5) * 5, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
      }
      for (let k = 0; k < 14; k++) art.disc(g, r() * 128, 64 + (r() - 0.5) * 30, 1 + r() * 1.6, 'rgba(236,226,206,.9)');
      for (let k = 0; k < 3; k++) art.line(g, r() * 128, 50 + r() * 28, r() * 128, 50 + r() * 28, 'rgba(120,104,80,.9)', 2);
    });
    // Litter: fag ends, a crushed cup, ticket scraps.
    at(DECAL.litter, () => {
      for (let k = 0; k < 9; k++) {
        const x = 10 + r() * 108, y = 10 + r() * 108, a = r() * TAU;
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = 'rgba(236,230,214,.95)'; g.fillRect(-4, -1.2, 6, 2.4); g.fillStyle = 'rgba(200,140,60,.95)'; g.fillRect(2, -1.2, 3, 2.4);
        g.restore();
      }
      for (let k = 0; k < 4; k++) {
        const x = 10 + r() * 108, y = 10 + r() * 108;
        g.save(); g.translate(x, y); g.rotate(r() * TAU);
        g.fillStyle = k % 2 ? 'rgba(210,204,186,.9)' : 'rgba(170,60,40,.85)'; g.fillRect(-6, -4, 12, 8);
        g.restore();
      }
    });
    return c;
  }

  // ---------- materials (one set per page; every map shares them) ----------
  let shared = null;
  function materials(THREE) {
    if (shared && shared.THREE === THREE) return shared;
    const t0 = performance.now();
    const { colC, parC } = paintAtlas();
    const colT = new THREE.CanvasTexture(colC);
    colT.colorSpace = THREE.SRGBColorSpace;
    colT.anisotropy = 4;
    const parT = new THREE.CanvasTexture(parC);
    parT.anisotropy = 4;
    // vColor.rgb is the copy's paint colour, vColor.a its occlusion. Paint colour only goes where the
    // params map says there is paint; rust, bare metal and printed things keep their own colour.
    const solid = new THREE.MeshStandardMaterial({ map: colT, roughnessMap: parT, metalnessMap: parT, roughness: 1, metalness: 1, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
    solid.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_fragment>', [
          '#ifdef USE_MAP',
          '  vec4 propTex = texture2D( map, vMapUv );',
          '  float propPaint = texture2D( roughnessMap, vMapUv ).r;',
          '  diffuseColor.rgb *= mix( propTex.rgb, propTex.rgb * vColor.rgb, propPaint ) * vColor.a;',
          '  diffuseColor.a *= propTex.a;',
          '#endif'].join('\n'))
        .replace('#include <color_fragment>', '');
    };
    solid.customProgramCacheKey = () => 'rh-props-solid';
    const decT = new THREE.CanvasTexture(paintDecals());
    decT.colorSpace = THREE.SRGBColorSpace;
    decT.anisotropy = 4;
    const decal = new THREE.MeshStandardMaterial({
      map: decT, vertexColors: true, transparent: true, depthWrite: false, roughness: 1, metalness: 0, envMapIntensity: 0.5,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
    });
    // Things that give light: the grill, the strip light. Plain colour, brighter than anything lit.
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    // Light falling on the floor and wall around the kebab stand.
    const pool = new THREE.MeshBasicMaterial({ map: decT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });
    shared = { THREE, solid, decal, glow, pool, ms: Math.round(performance.now() - t0) };
    return shared;
  }

  // ---------- geometry packing ----------
  // Collects parts into one mesh per material. Each vertex carries the copy's colour and an occlusion
  // term that darkens towards the floor, so every prop sits in its own grime.
  function makePacker(THREE) {
    const lists = new Map();
    const base = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), nm = new THREE.Matrix3();
    const P = {
      ground: 0,
      THREE,
      // Following parts are placed in this frame: sim position, sim angle a (local +z points along
      // (-sin a, cos a), i.e. out from a wall whose face runs along a), and the height of the floor there.
      frame(sx, sy, a, gy, tilt, keep) {
        if (keep) return this;
        this.ground = gy || 0;
        q.setFromEuler(e.set(tilt ? tilt[0] : 0, -a, tilt ? tilt[1] : 0, 'YXZ'));
        base.compose(v.set(sx * M, this.ground, sy * M), q, sc.set(1, 1, 1));
        return this;
      },
      // geo: geometry (not consumed); rect: atlas rect name or decal cell (for 'decal'); tint: hex or [r,g,b] 0..1.
      // o: { mat: 'solid' | 'decal' | 'glow' | 'pool', ao: lowest occlusion, aoH: metres it fades over, shade, alpha, uv: [u0,v0,u1,v1] }
      add(geo, rect, tint, x, y, z, rx, ry, rz, sx, sy, sz, o) {
        o = o || {};
        q.setFromEuler(e.set(rx || 0, ry || 0, rz || 0));
        tmp.compose(v.set(x || 0, y || 0, z || 0), q, sc.set(sx || 1, sy || 1, sz || 1));
        tmp.premultiply(base);
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.applyMatrix4(tmp);
        const n = g.attributes.position.count, pos = g.attributes.position.array, uv = g.attributes.uv ? g.attributes.uv.array : new Float32Array(n * 2);
        const mat = o.mat || 'solid';
        let r0, r1, s0, s1;
        if (mat === 'decal' || mat === 'pool') {
          const i = DECAL[rect] || 0, cx = (i % 4) * DC, cy = Math.floor(i / 4) * DC;
          r0 = (cx + 1) / DA; r1 = (cx + DC - 1) / DA; s0 = 1 - (cy + DC - 1) / DA; s1 = 1 - (cy + 1) / DA;
        } else if (mat === 'solid') {
          const R = RECT[rect] || RECT.steel, sub = o.uv || [0, 0, 1, 1];
          const px0 = R[0] + 1.5 + sub[0] * (R[2] - 3), px1 = R[0] + 1.5 + sub[2] * (R[2] - 3);
          const py0 = R[1] + 1.5 + (1 - sub[3]) * (R[3] - 3), py1 = R[1] + 1.5 + (1 - sub[1]) * (R[3] - 3);
          r0 = px0 / A; r1 = px1 / A; s0 = 1 - py1 / A; s1 = 1 - py0 / A;
        } else { r0 = 0; r1 = 1; s0 = 0; s1 = 1; }
        const out = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
          const uu = Math.min(1, Math.max(0, uv[i * 2])), vv = Math.min(1, Math.max(0, uv[i * 2 + 1]));
          out[i * 2] = r0 + (r1 - r0) * uu; out[i * 2 + 1] = s0 + (s1 - s0) * vv;
        }
        const c = toLinear(THREE, tint);
        const col = new Float32Array(n * 4), lo = o.ao === undefined ? 0.45 : o.ao, h = o.aoH || 0.3, shade = o.shade || 1, al = o.alpha === undefined ? 1 : o.alpha;
        for (let i = 0; i < n; i++) {
          const yy = pos[i * 3 + 1] - this.ground;
          const k = mat === 'solid' ? (lo + (1 - lo) * sm(0, h, yy)) * shade : al;
          col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = k;
        }
        let l = lists.get(mat);
        if (!l) lists.set(mat, (l = []));
        l.push({ pos, nor: g.attributes.normal.array, uv: out, col });
        g.dispose();
      },
      // Flat quad on the floor: centre (sim), size in metres, angle, decal name, colour and alpha.
      decal(sx, sy, w, d, a, name, tint, alpha, y, o) {
        this.frame(sx, sy, a, y);
        this.add(QUAD, name, tint === undefined ? 0 : tint, 0, 0, 0, 0, 0, 0, w, 1, d, Object.assign({ mat: 'decal', alpha }, o));
      },
      count(mat) { return (lists.get(mat) || []).reduce((s, p) => s + p.pos.length / 3, 0); },
      build(scene, mats, opt) {
        const meshes = [];
        for (const [mat, l] of lists) {
          let n = 0;
          for (const p of l) n += p.pos.length / 3;
          if (!n) continue;
          const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 4);
          let o = 0;
          for (const p of l) { pos.set(p.pos, o * 3); nor.set(p.nor, o * 3); uv.set(p.uv, o * 2); col.set(p.col, o * 4); o += p.pos.length / 3; }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
          geo.computeBoundingSphere();
          const mesh = new THREE.Mesh(geo, mats[mat]);
          mesh.matrixAutoUpdate = false;
          mesh.updateMatrix();
          mesh.castShadow = mat === 'solid';
          mesh.receiveShadow = mat === 'solid' || mat === 'decal';
          if (mat === 'decal') mesh.renderOrder = 1;
          if (mat === 'pool') mesh.renderOrder = 2;
          mesh.name = 'props-' + mat;
          if (!(opt && opt.keep)) scene.add(mesh);
          meshes.push(mesh);
        }
        lists.clear();
        return meshes;
      },
    };
    void nm;
    return P;
  }
  // Tints: a hex number or [r, g, b] are sRGB as written; a THREE.Color is already linear.
  const tc = { c: null };
  function toLinear(THREE, t) {
    if (t === undefined || t === null) return [1, 1, 1];
    if (t.isColor) return [t.r, t.g, t.b];
    const c = tc.c || (tc.c = new THREE.Color());
    if (Array.isArray(t)) c.setRGB(t[0], t[1], t[2], THREE.SRGBColorSpace); else c.set(t);
    return [c.r, c.g, c.b];
  }
  // A colour nudged in hue, saturation and value so no two copies match.
  function jitter(THREE, hex, r, dh, ds, dv) {
    const c = new THREE.Color(hex), hsl = {};
    c.getHSL(hsl);
    c.setHSL((hsl.h + (r() - 0.5) * (dh || 0.03) + 1) % 1, Math.max(0, Math.min(1, hsl.s * (1 + (r() - 0.5) * (ds || 0.3)))), Math.max(0, Math.min(1, hsl.l * (1 + (r() - 0.5) * (dv || 0.25)))));
    return c;
  }
  let QUAD = null;

  // ---------- models ----------
  // Every model is built in a wall frame: x along the wall, z out from it, y up, metres. Nothing is
  // square to anything else: small turns, leans and drops make them look put there by hand.

  function library(THREE, kit) {
    const cache = new Map();
    const get = (key, make) => { let g = cache.get(key); if (!g) { g = make(); cache.set(key, g); } return g; };
    const L = {
      // Boxes with their edges softened, as everywhere else (kit.chamfer leaves thin ones alone).
      box: (w, h, d) => get(`b${w},${h},${d}`, () => { const g = new THREE.BoxGeometry(w, h, d); return (kit && kit.chamfer(g)) || g; }),
      // Turned part: [radius, height] from the bottom up.
      turn: (pts, s) => get(`l${pts.join()},${s}`, () => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), s || 16)),
      cyl: (r1, r2, h, s) => get(`c${r1},${r2},${h},${s}`, () => new THREE.CylinderGeometry(r1, r2, h, s || 12)),
      sphere: (s1, s2) => get(`s${s1},${s2}`, () => new THREE.SphereGeometry(1, s1 || 10, s2 || 7)),
      torus: (R, r, s1, s2, arc) => get(`t${R},${r},${s1},${s2},${arc}`, () => new THREE.TorusGeometry(R, r, s1 || 6, s2 || 18, arc || TAU)),
      plane: () => get('p', () => new THREE.PlaneGeometry(1, 1)),
      ico: () => get('ico', () => new THREE.IcosahedronGeometry(1, 0)),
    };
    // Drum shell with chimes and two rolling hoops, dented here and there.
    L.drum = (seed) => get('drum' + (seed % 4), () => {
      const prof = [[0.27, 0], [0.288, 0.008], [0.288, 0.022], [0.281, 0.034], [0.281, 0.285], [0.29, 0.297], [0.29, 0.307], [0.281, 0.319],
        [0.281, 0.561], [0.29, 0.573], [0.29, 0.583], [0.281, 0.595], [0.281, 0.846], [0.288, 0.858], [0.288, 0.872], [0.272, 0.88]];
      const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 22);
      const r = RH.rng(seed * 7 + 3), dents = [];
      for (let i = 0; i < 1 + (seed % 3); i++) dents.push([r() * TAU, 0.1 + r() * 0.7, 0.03 + r() * 0.05, 0.3 + r() * 0.4, 0.08 + r() * 0.1]);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), rr = Math.hypot(x, z);
        let k = 0;
        for (const [a0, y0, depth, wa, wy] of dents) {
          let da = Math.abs(a - a0); if (da > Math.PI) da = TAU - da;
          k += depth * Math.exp(-(da * da) / (wa * wa) - ((y - y0) * (y - y0)) / (wy * wy));
        }
        const s = (rr - k) / (rr || 1);
        p.setX(i, x * s); p.setZ(i, z * s);
      }
      g.computeVertexNormals();
      return g;
    });
    // Lumpy cone of döner on its spit, centred on the axis.
    L.meat = () => get('meat', () => {
      const prof = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, y = t * 0.5;
        const rad = 0.075 + Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * 0.065 - t * t * 0.03;
        prof.push(new THREE.Vector2(rad, y));
      }
      prof.unshift(new THREE.Vector2(0.004, 0)); prof.push(new THREE.Vector2(0.004, 0.5));
      const g = new THREE.LatheGeometry(prof, 20);
      const r = RH.rng(77), p = g.attributes.position;
      const bumps = Array.from({ length: 26 }, () => [r() * TAU, r() * 0.5, 0.004 + r() * 0.012]);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), rr = Math.hypot(x, z);
        let k = Math.sin(y * 90) * 0.003;
        for (const [a0, y0, h] of bumps) { let da = Math.abs(a - a0); if (da > Math.PI) da = TAU - da; k += h * Math.exp(-da * da * 14 - (y - y0) * (y - y0) * 900); }
        const s = (rr + k * Math.min(1, rr * 30)) / (rr || 1);
        p.setX(i, x * s); p.setZ(i, z * s);
      }
      g.computeVertexNormals();
      return g;
    });
    // Sandbag: a pillow with flattened faces and a tied ear.
    L.bag = (seed) => get('bag' + (seed % 3), () => {
      // A rounded box: flat where it lies and where the next bag presses, full at the sides, seams pinched.
      const g = new THREE.BoxGeometry(2, 2, 2, 10, 3, 5), p = g.attributes.position, r = RH.rng(seed * 13 + 1), v = new THREE.Vector3();
      const lump = [r() - 0.5, r() - 0.5, r() - 0.5];
      for (let i = 0; i < p.count; i++) {
        v.set(p.getX(i), p.getY(i), p.getZ(i));
        const n = v.clone().normalize().multiplyScalar(1.3);
        v.lerp(n, 0.5);
        const end = Math.abs(v.x) / 1.3;
        v.y *= 1 - end * end * 0.45;
        v.z *= 1 - end * end * 0.2;
        v.y += lump[0] * 0.15 * v.x + (v.y > 0 ? -Math.exp(-v.x * v.x * 3) * 0.12 : 0);
        v.z += lump[1] * 0.1 * v.x;
        p.setXYZ(i, v.x * 0.24, v.y * 0.082 + 0.01 * lump[2], v.z * 0.13);
      }
      g.computeVertexNormals();
      return g;
    });
    // Tyre lying flat, centred: beads, bulging walls, square shoulders and a tread cut into blocks.
    L.tread = () => get('tread', () => {
      const prof = [[0.215, -0.07], [0.23, -0.088], [0.3, -0.099], [0.365, -0.09], [0.4, -0.07], [0.411, -0.035], [0.4, -0.02], [0.411, -0.006], [0.411, 0.006], [0.4, 0.02], [0.411, 0.035], [0.4, 0.07], [0.365, 0.09], [0.3, 0.099], [0.23, 0.088], [0.215, 0.07], [0.225, 0], [0.215, -0.07]];
      const n = 40, g = new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0], p[1])), n), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const j = i % prof.length, a = Math.floor(i / prof.length), out = j >= 4 && j <= 11;
        if (out && (a % 2) === (Math.abs(prof[j][1]) > 0.03 ? 1 : 0)) { const k = 0.965; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      }
      g.computeVertexNormals();
      return g;
    });
    // Tube along points, for hoses, cables and rope.
    L.tube = (pts, radius, seg) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      return new THREE.TubeGeometry(curve, seg || pts.length * 6, radius, 6, false);
    };
    // Flat coil lying on the floor: turns of a hose or rope, with a loose end.
    L.coil = (seed, R0, R1, turns, radius, layers) => get(`coil${seed},${R0},${R1},${turns},${radius},${layers}`, () => {
      const r = RH.rng(seed), pts = [];
      const n = Math.round(turns * 18);
      for (let i = 0; i <= n; i++) {
        const t = i / n, a = t * turns * TAU, rr = R0 + (R1 - R0) * ((t * (layers || 1)) % 1) + (r() - 0.5) * 0.012;
        const layer = Math.floor(t * (layers || 1) * 0.999);
        pts.push([Math.cos(a) * rr, radius + layer * radius * 1.7 + Math.max(0, Math.sin(a * 3 + 1)) * 0.006, Math.sin(a) * rr]);
      }
      const last = pts[pts.length - 1], ang = Math.atan2(last[2], last[0]) + 0.5;
      for (let k = 1; k <= 5; k++) pts.push([last[0] + Math.cos(ang) * k * 0.09 + (r() - 0.5) * 0.04, radius, last[2] + Math.sin(ang) * k * 0.09 + (r() - 0.5) * 0.04]);
      return L.tube(pts, radius, pts.length * 3);
    });
    return L;
  }

  // Each model: (P, L, r, opt) builds at the current frame. Returns nothing.
  // Paint tin, unit height: rolled rims top and bottom.
  const TIN = [[0.08, 0], [0.087, 0.012], [0.087, 0.035], [0.084, 0.05], [0.084, 0.94], [0.088, 0.955], [0.088, 0.985], [0.08, 1], [0.077, 0.97]];
  const MODELS = {
    // Oil drum. opt: tint, x, z (centre), lid (false for open), stain.
    drum(P, L, r, o) {
      const T = P.THREE, tint = o.tint, x = o.x || 0, z = o.z || 0.3, ry = r() * TAU, tilt = (r() - 0.5) * 0.03;
      P.add(L.drum(Math.floor(r() * 4)), 'steel', tint, x, 0, z, tilt, ry, -tilt * 0.6, 1, 1, 1, { ao: 0.35, aoH: 0.4 });
      if (o.lid !== false) {
        P.add(L.cyl(0.274, 0.274, 0.012, 22), 'lid', tint, x, 0.872, z, tilt, ry, -tilt * 0.6, 1, 1, 1, { ao: 1 });
        for (const s of [-1, 1]) P.add(L.cyl(0.03, 0.03, 0.02, 8), 'steel', [0.5, 0.5, 0.48], x + Math.cos(ry) * s * 0.15, 0.88, z - Math.sin(ry) * s * 0.15, 0, 0, 0, 1, 1, 1, { ao: 1 });
      }
      void T;
    },
    // Euro pallet. opt: lean (radians from vertical; null to lie flat), x, z, missing board.
    pallet(P, L, r, o) {
      const parts = [];
      const tint = o.tint || jitter(P.THREE, 0xc8b089, r, 0.03, 0.4, 0.3);
      const W = 1.2, D = 0.8;
      for (let i = 0; i < 5; i++) if (i !== o.missing) parts.push([W, 0.022, 0.1 + (i % 2 ? 0 : 0.04), 0, 0.061, -D / 2 + 0.07 + i * ((D - 0.14) / 4), (r() - 0.5) * 0.02]);
      for (const zz of [-D / 2 + 0.05, 0, D / 2 - 0.05]) {
        parts.push([W, 0.022, 0.1, 0, -0.061, zz, 0]);
        for (const xx of [-W / 2 + 0.05, 0, W / 2 - 0.05]) parts.push([0.1, 0.078, 0.1, xx, 0, zz, 0]);
      }
      for (const xx of [-W / 2 + 0.05, 0, W / 2 - 0.05]) parts.push([0.1, 0.022, D, xx, 0.039, 0, 0]);
      // Build into a local matrix: lean against the wall or lie flat.
      const lean = o.lean, base = new P.THREE.Matrix4(), q = new P.THREE.Quaternion(), e = new P.THREE.Euler();
      let cx = o.x || 0, cy, cz;
      if (lean == null) { cy = 0.072; cz = o.z || D / 2; q.setFromEuler(e.set(0, o.ry || 0, 0)); }
      else {
        cy = (D / 2) * Math.cos(lean) + 0.072 * Math.sin(lean);
        cz = 0.012 + (D / 2) * Math.sin(lean) + 0.072 * Math.cos(lean) + (o.z || 0);
        q.setFromEuler(e.set(-(Math.PI / 2 + lean), 0, (r() - 0.5) * 0.04, 'XYZ'));
      }
      base.compose(new P.THREE.Vector3(cx, cy + (o.y || 0), cz), q, new P.THREE.Vector3(1, 1, 1));
      const m = new P.THREE.Matrix4(), pos = new P.THREE.Vector3(), rot = new P.THREE.Quaternion(), s = new P.THREE.Vector3();
      for (const [w, h, d, x, y, z, rz] of parts) {
        m.compose(pos.set(x, y, z), rot.setFromEuler(e.set(0, 0, rz)), s.set(1, 1, 1)).premultiply(base);
        m.decompose(pos, rot, s); e.setFromQuaternion(rot);
        P.add(L.box(w, h, d), 'wood', tint, pos.x, pos.y, pos.z, e.x, e.y, e.z, 1, 1, 1, { ao: 0.5, aoH: 0.5 });
      }
    },
    // Gas bottles chained to the wall. opt: n, tints.
    bottles(P, L, r, o) {
      const n = o.n || 2;
      for (let i = 0; i < n; i++) {
        const x = (o.x || 0) + (i - (n - 1) / 2) * 0.25 + (r() - 0.5) * 0.02, z = 0.125, t = o.tints[i % o.tints.length], h = 1.18 + (r() - 0.5) * 0.06, lean = (r() - 0.5) * 0.04;
        // Foot ring, shell, shoulder in its own colour, neck ring, brass valve with its wheel and outlet; an open guard over it.
        const brass = [0.78, 0.62, 0.3];
        P.add(L.turn([[0.1, 0], [0.113, 0.004], [0.113, 0.04], [0.1, 0.05]], 20), 'steel', [0.24, 0.23, 0.22], x, 0, z, 0, 0, 0, 1, 1, 1, { ao: 0.4, aoH: 0.2 });
        P.add(L.cyl(0.108, 0.108, 1, 22), 'steel', t, x, h / 2 + 0.01, z, lean, r() * TAU, 0, 1, h - 0.02, 1, { ao: 0.4, aoH: 0.5 });
        P.add(L.turn([[0.108, 0], [0.1, 0.035], [0.078, 0.07], [0.045, 0.092], [0.036, 0.1], [0.036, 0.13], [0, 0.132]], 22), 'steel', [0.72, 0.7, 0.64], x, h, z, 0, 0, 0, 1, 1, 1, { ao: 1 });
        P.add(L.cyl(0.1095, 0.1095, 0.05, 22), 'steel', [0.85, 0.82, 0.74], x, h * 0.7, z, lean, 0, 0, 1, 1, 1, { ao: 1 });
        P.add(L.turn([[0.02, 0], [0.02, 0.03], [0.014, 0.04], [0.014, 0.075], [0, 0.076]], 12), 'steel', brass, x, h + 0.13, z, 0, 0, 0, 1, 1, 1, { ao: 1 });
        P.add(L.cyl(0.009, 0.012, 0.05, 8), 'steel', brass, x + 0.03, h + 0.155, z, 0, 0, Math.PI / 2, 1, 1, 1, { ao: 1 });
        P.add(L.torus(0.026, 0.005, 6, 14), 'steel', [0.3, 0.42, 0.34], x, h + 0.208, z, Math.PI / 2, 0, 0, 1, 1, 1, { ao: 1 });
        for (const a of [0.8, 0.8 + TAU / 3, 0.8 + (2 * TAU) / 3]) P.add(L.cyl(0.005, 0.005, 0.13, 6), 'steel', t, x + Math.cos(a) * 0.05, h + 0.15, z + Math.sin(a) * 0.05, 0, 0, 0, 1, 1, 1, { ao: 1 });
        P.add(L.torus(0.05, 0.007, 6, 18), 'steel', t, x, h + 0.215, z, Math.PI / 2, 0, 0, 1, 1, 1, { ao: 1 });
      }
      // Chain across, sagging, with wall eyes either end.
      const span = n * 0.25 + (n > 1 ? 0.1 : 0), links = Math.round(span / 0.045);
      for (let k = 0; k <= links; k++) {
        const t = k / links, x = (o.x || 0) - span / 2 + t * span, y = 0.86 - Math.sin(t * Math.PI) * 0.05, z = 0.245 - Math.sin(t * Math.PI) * 0.0;
        P.add(L.torus(0.018, 0.005, 4, 8), 'steel', [0.4, 0.38, 0.36], x, y, z, k % 2 ? 0 : Math.PI / 2, Math.PI / 2, 0, 1, 1, 1, { ao: 1, shade: 0.7 });
      }
      for (const s of [-1, 1]) P.add(L.box(0.04, 0.06, 0.04), 'steel', [0.3, 0.3, 0.3], (o.x || 0) + s * span / 2, 0.86, 0.02, 0, 0, 0, 1, 1, 1, { ao: 1 });
    },
    // Steel toolbox on the floor, lid shut, handle down.
    toolbox(P, L, r, o) {
      const t = o.tint, x = o.x || 0, ry = (r() - 0.5) * 0.12, z = 0.13;
      P.add(L.box(0.5, 0.2, 0.22), 'steel', t, x, 0.1, z, 0, ry, 0, 1, 1, 1, { ao: 0.4, aoH: 0.22 });
      P.add(L.box(0.51, 0.06, 0.23), 'steel', t, x, 0.225, z, 0, ry, 0, 1, 1, 1, { ao: 0.9 });
      P.add(L.box(0.3, 0.02, 0.02), 'steel', [0.15, 0.15, 0.15], x, 0.27, z, 0, ry, 0, 1, 1, 1, { ao: 1 });
      const c = Math.cos(ry), sn = Math.sin(ry), at = (u, v) => [x + u * c + v * sn, z - u * sn + v * c];
      const bit = (w, h, d, col, u, y, v) => { const [X, Z] = at(u, v); P.add(L.box(w, h, d), 'steel', col, X, y, Z, 0, ry, 0, 1, 1, 1, { ao: 1 }); };
      // Latches with their keepers, corner plates, handle brackets, a pressed panel line and a maker's plate.
      for (const s of [-1, 1]) {
        bit(0.03, 0.055, 0.012, [0.7, 0.7, 0.68], s * 0.18, 0.195, 0.115); bit(0.02, 0.014, 0.018, [0.55, 0.55, 0.52], s * 0.18, 0.222, 0.121);
        bit(0.016, 0.03, 0.026, [0.5, 0.5, 0.48], s * 0.15, 0.264, 0);
        for (const e of [-1, 1]) bit(0.03, 0.2, 0.03, [0.42, 0.41, 0.4], s * 0.238, 0.1, e * 0.098);
        bit(0.4, 0.008, 0.006, t, 0, 0.1 + s * 0.055, 0.1115);
      }
      bit(0.1, 0.035, 0.006, [0.74, 0.66, 0.46], 0, 0.1, 0.112);
    },
    // Paint and oil tins, one lying on its side.
    tins(P, L, r, o) {
      const n = 2 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        const x = (o.x || 0) + (i - n / 2) * 0.2 + r() * 0.04, t = o.tints[Math.floor(r() * o.tints.length)];
        if (i === n - 1 && r() < 0.6) { const ry = r() * TAU; P.add(L.turn(TIN, 20), 'steel', t, x + Math.cos(ry) * 0.095, 0.088, 0.1 - Math.sin(ry) * 0.095, 0, ry, Math.PI / 2, 1, 0.19, 1, { ao: 0.5, aoH: 0.17 }); P.add(L.cyl(0.076, 0.076, 0.004, 18), 'lid', t, x - Math.cos(ry) * 0.085, 0.088, 0.1 + Math.sin(ry) * 0.085, 0, ry, Math.PI / 2, 1, 1, 1, { ao: 1, shade: 0.35 }); continue; }
        const h = 0.17 + r() * 0.06;
        const z = 0.1 + r() * 0.02, a = r() * TAU, drip = jitter(P.THREE, [0xc8482a, 0x3a6a8a, 0xd8cfb4, 0xc9a02c][Math.floor(r() * 4)], r, 0.02, 0.2, 0.1);
        P.add(L.turn(TIN, 20), 'steel', t, x, 0, z, 0, a, 0, 1, h, 1, { ao: 0.45, aoH: h });
        P.add(L.turn([[0, 0.004], [0.05, 0.004], [0.054, 0.007], [0.07, 0.007], [0.074, 0], [0.079, 0]].reverse(), 20), 'lid', t, x, h - 0.004, z, 0, a, 0, 1, 1, 1, { ao: 1 });
        // Wire handle dropped to one side, paint run down from the rim.
        P.add(L.torus(0.088, 0.0025, 4, 16, Math.PI), 'steel', [0.6, 0.6, 0.58], x, h * 0.8, z, 2.4, a, 0, 1, 1, 1, { ao: 1 });
        for (let k = 0; k < 4; k++) { const b = a + k * 0.32 + r() * 0.15, l = h * (0.25 + r() * 0.5); P.add(L.box(0.014, 1, 0.004), 'steel', drip, x + Math.cos(b) * 0.0855, h - l / 2 - 0.008, z + Math.sin(b) * 0.0855, 0, Math.PI / 2 - b, 0, 0.6 + r() * 0.7, l, 1, { ao: 1 }); }
      }
    },
    // Shovel or broom leaning on the wall.
    tool(P, L, r, o) {
      const x = o.x || 0, lean = 0.14 + r() * 0.08, ry = (r() - 0.5) * 0.3, h = 1.25;
      const top = [x + Math.sin(ry) * 0.1, h * Math.cos(lean), 0.03];
      const bot = [x, 0, 0.03 + h * Math.sin(lean)];
      const mid = [(top[0] + bot[0]) / 2, (top[1] + bot[1]) / 2, (top[2] + bot[2]) / 2];
      const rx = -lean;
      P.add(L.cyl(0.016, 0.018, h, 6), 'wood', [0.78, 0.6, 0.42], mid[0], mid[1], mid[2], rx, 0, 0, 1, 1, 1, { ao: 0.7, aoH: 0.4 });
      if (o.broom) {
        P.add(L.box(0.34, 0.05, 0.06), 'wood', [0.6, 0.42, 0.28], bot[0], 0.09, bot[2] - 0.02, rx, 0, 0, 1, 1, 1, { ao: 0.6 });
        P.add(L.box(0.33, 0.08, 0.05), 'burlap', [0.28, 0.24, 0.2], bot[0], 0.04, bot[2] - 0.0, rx, 0, 0, 1, 1, 1, { ao: 0.5 });
      } else {
        P.add(L.box(0.24, 0.3, 0.012), 'steel', [0.42, 0.4, 0.38], bot[0], 0.15, bot[2] - 0.03, rx - 0.08, 0, 0, 1, 1, 1, { ao: 0.6 });
        P.add(L.box(0.13, 0.03, 0.03), 'wood', [0.6, 0.42, 0.28], top[0], top[1] + 0.03, top[2], rx, 0, 0, 1, 1, 1, { ao: 1 });
      }
    },
    // Hose coiled on a wall bracket with its tail hanging.
    wallHose(P, L, r, o) {
      const x = o.x || 0, y = 1.35, t = o.tint;
      P.add(L.box(0.05, 0.05, 0.12), 'steel', [0.3, 0.3, 0.3], x, y + 0.2, 0.06, 0, 0, 0, 1, 1, 1, { ao: 1 });
      for (let k = 0; k < 4; k++) P.add(L.torus(0.2 - k * 0.006, 0.02, 6, 22), 'rubber', t, x + (r() - 0.5) * 0.02, y - k * 0.012, 0.07 + k * 0.03, 0.12, 0, (r() - 0.5) * 0.2, 1, 1.1, 1, { ao: 1, shade: 0.85 });
      const tail = L.tube([[x + 0.18, y - 0.08, 0.14], [x + 0.24, y - 0.45, 0.16], [x + 0.2, y - 0.85, 0.17], [x + 0.28, y - 1.2, 0.2], [x + 0.45, y - 1.33, 0.22]], 0.02, 30);
      P.add(tail, 'rubber', t, 0, 0, 0, 0, 0, 0, 1, 1, 1, { ao: 0.6, aoH: 0.2 });
      tail.dispose();
    },
    // Enamel plate screwed to the wall.
    plate(P, L, r, o) {
      const s = o.size || 0.42, y = o.y || 1.55, x = o.x || 0, rz = (r() - 0.5) * 0.06;
      P.add(L.box(s + 0.01, s + 0.01, 0.008), 'steel', [0.25, 0.24, 0.23], x, y, 0.004, 0, 0, rz, 1, 1, 1, { ao: 1 });
      P.add(L.plane(), o.rect, 0xffffff, x, y, 0.0095, 0, 0, rz, s, s, 1, { ao: 1 });
    },
    // Fire buckets on their board: four red pails, sand in them, one gone.
    fireBuckets(P, L, r, o) {
      const x = o.x || 0, y = 1.35;
      P.add(L.box(1.0, 0.5, 0.03), 'fire', 0xffffff, x, y + 0.12, 0.015, 0, 0, (r() - 0.5) * 0.02, 1, 1, 1, { ao: 1, uv: [0, 0, 1, 1] });
      const gone = Math.floor(r() * 5);
      for (let i = 0; i < 4; i++) {
        const bx = x - 0.36 + i * 0.24;
        P.add(L.cyl(0.006, 0.006, 0.08, 4), 'steel', [0.2, 0.2, 0.2], bx, y - 0.1, 0.06, Math.PI / 2, 0, 0, 1, 1, 1, { ao: 1 });
        if (i === gone) continue;
        const sway = (r() - 0.5) * 0.08;
        P.add(L.cyl(0.11, 0.08, 0.24, 14), 'steel', jitter(P.THREE, 0xa8241a, r, 0.02, 0.2, 0.2), bx, y - 0.28, 0.12, sway, r() * TAU, sway * 0.5, 1, 1, 1, { ao: 0.7, aoH: 0.2, shade: 0.9 });
        P.add(L.cyl(0.1, 0.1, 0.01, 14), 'stone', [0.7, 0.62, 0.5], bx, y - 0.17, 0.12, sway, 0, sway * 0.5, 1, 1, 1, { ao: 1 });
        P.add(L.torus(0.1, 0.005, 4, 12, Math.PI), 'steel', [0.3, 0.3, 0.3], bx, y - 0.16, 0.12, 0, 0, 0, 1, 1, 1, { ao: 1 });
      }
    },
    // Grey junction box with its conduit running up the wall, a warning plate on the door.
    junction(P, L, r, o) {
      const x = o.x || 0, y = 1.25;
      P.add(L.box(0.34, 0.44, 0.14), 'steel', jitter(P.THREE, 0x6a6e68, r, 0.02, 0.2, 0.2), x, y, 0.075, 0, 0, 0, 1, 1, 1, { ao: 0.8, shade: 0.95 });
      P.add(L.box(0.3, 0.4, 0.01), 'steel', jitter(P.THREE, 0x7a7e78, r, 0.02, 0.2, 0.2), x, y, 0.15, 0, 0, 0, 1, 1, 1, { ao: 1 });
      P.add(L.plane(), 'danger', 0xffffff, x, y + 0.08, 0.156, 0, 0, 0, 0.12, 0.12, 1, { ao: 1 });
      P.add(L.box(0.02, 0.06, 0.02), 'steel', [0.2, 0.2, 0.2], x + 0.12, y - 0.05, 0.16, 0, 0, 0, 1, 1, 1, { ao: 1 });
      const top = 3.0 + r() * 0.8, off = (r() - 0.5) * 0.1;
      P.add(L.cyl(0.022, 0.022, top - y - 0.22, 8), 'steel', [0.5, 0.5, 0.48], x + 0.08 + off, (top + y + 0.22) / 2, 0.04, 0, 0, 0, 1, 1, 1, { ao: 1 });
      P.add(L.cyl(0.016, 0.016, top - y - 0.22, 8), 'steel', [0.4, 0.4, 0.38], x - 0.08, (top + y + 0.22) / 2, 0.035, 0, 0, 0, 1, 1, 1, { ao: 1 });
      for (let k = 0; k < 4; k++) P.add(L.box(0.22, 0.025, 0.05), 'steel', [0.35, 0.35, 0.33], x, y + 0.4 + k * (top - y - 0.6) / 3, 0.03, 0, 0, 0, 1, 1, 1, { ao: 1 });
      P.add(L.cyl(0.02, 0.02, 0.5, 8), 'steel', [0.45, 0.45, 0.43], x, y - 0.47, 0.06, 0, 0, 0, 1, 1, 1, { ao: 0.8 });
    },
    // Notice board on two screws.
    notice(P, L, r, o) {
      const x = o.x || 0, y = 1.45, rz = (r() - 0.5) * 0.04;
      P.add(L.box(0.72, 1.06, 0.03), 'wood', [0.45, 0.3, 0.2], x, y, 0.015, 0, 0, rz, 1, 1, 1, { ao: 1 });
      P.add(L.plane(), 'notice', 0xffffff, x, y, 0.031, 0, 0, rz, 0.66, 1.0, 1, { ao: 1 });
    },
    // Chain hanging from a bracket high on the wall, a hook at the end, well over head height.
    chain(P, L, r, o) {
      const x = o.x || 0, top = 3.0 + r() * 0.4, n = 14 + Math.floor(r() * 6), sway = (r() - 0.5) * 0.06;
      P.add(L.box(0.06, 0.08, 0.32), 'steel', [0.25, 0.24, 0.22], x, top + 0.04, 0.16, 0, 0, 0, 1, 1, 1, { ao: 1 });
      for (let k = 0; k < n; k++) P.add(L.torus(0.022, 0.006, 4, 8), 'steel', [0.38, 0.32, 0.28], x + Math.sin(sway) * k * 0.04, top - 0.03 - k * 0.04, 0.3, 0, k % 2 ? Math.PI / 2 : 0, Math.PI / 2, 1, 1.25, 1, { ao: 1 });
      const hy = top - 0.03 - n * 0.04;
      P.add(L.torus(0.05, 0.012, 6, 12, Math.PI * 1.3), 'steel', [0.4, 0.34, 0.3], x + Math.sin(sway) * n * 0.04, hy - 0.04, 0.3, 0, Math.PI / 2, Math.PI * 0.85, 1, 1, 1, { ao: 1 });
    },
    // Railway hand lamp hung on a nail, still burning: glass glowing, a soft wash on the bricks round it.
    lantern(P, L, r, o) {
      const x = o.x || 0, y = 1.7, c = o.color || [1.0, 0.7, 0.35], z = 0.1;
      P.add(L.cyl(0.004, 0.004, 0.08, 4), 'steel', [0.2, 0.2, 0.2], x, y + 0.24, 0.04, Math.PI / 2, 0, 0, 1, 1, 1, { ao: 1 });
      P.add(L.torus(0.05, 0.006, 4, 10, Math.PI), 'steel', [0.2, 0.2, 0.2], x, y + 0.17, z, 0, 0, 0, 1, 1, 1, { ao: 1 });
      P.add(L.cyl(0.075, 0.08, 0.05, 10), 'steel', [0.14, 0.13, 0.12], x, y - 0.1, z, 0, 0, 0, 1, 1, 1, { ao: 1 });
      P.add(L.cyl(0.035, 0.075, 0.07, 10), 'steel', [0.14, 0.13, 0.12], x, y + 0.11, z, 0, 0, 0, 1, 1, 1, { ao: 1 });
      P.add(L.cyl(0.062, 0.062, 0.15, 10), null, c, x, y, z, 0, 0, 0, 1, 1, 1, { mat: 'glow' });
      for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.4; P.add(L.box(0.01, 0.16, 0.01), 'steel', [0.12, 0.12, 0.12], x + Math.cos(a) * 0.066, y, z + Math.sin(a) * 0.066, 0, 0, 0, 1, 1, 1, { ao: 1 }); }
      P.add(L.plane(), 'blob', c, x, y, 0.006, 0, 0, 0, 1.2, 1.2, 1, { mat: 'pool', alpha: 0.42 });
      P.add(QUAD, 'blob', c, x, 0.008, 0.5, 0, 0, 0, 1.2, 1, 0.9, { mat: 'pool', alpha: 0.12 });
    },
    // A row of sandbags laid along the wall, layers bonded and settling. opt: len, layers.
    bags(P, L, r, o) {
      const len = o.len || 1.8, layers = o.layers || 2, tint = o.tint;
      for (let k = 0; k < layers; k++) {
        const n = Math.max(1, Math.floor(len / 0.58) - (k % 2));
        for (let i = 0; i < n; i++) {
          const x = (o.x || 0) - ((n - 1) * 0.58) / 2 + i * 0.58 + (r() - 0.5) * 0.04;
          const sag = k === layers - 1 ? Math.sin(((i + 0.5) / n) * Math.PI) * 0.025 : 0;
          const tt = jitter(P.THREE, tint, r, 0.02, 0.3, 0.18);
          P.add(L.bag(Math.floor(r() * 3)), 'burlap', tt, x, 0.095 + k * 0.17 - sag, 0.16 + (r() - 0.5) * 0.02, (r() - 0.5) * 0.06, (r() - 0.5) * 0.12, (r() - 0.5) * 0.08, 1, 1, 0.95, { ao: 0.45, aoH: 0.5 });
        }
      }
    },
    // Ammunition cans, stacked a bit off true.
    ammo(P, L, r, o) {
      const n = o.n || 3, t = o.tint;
      let y = 0;
      for (let i = 0; i < n; i++) {
        const x = (o.x || 0) + (i === n - 1 && n > 2 ? 0.3 : 0) + (r() - 0.5) * 0.03, onFloor = i === n - 1 && n > 2;
        const yy = (onFloor ? 0 : y) + (o.y || 0), ry = (r() - 0.5) * 0.14;
        P.add(L.box(0.3, 0.18, 0.15), 'steel', t, x, yy + 0.09, 0.09, 0, ry, 0, 1, 1, 1, { ao: 0.45, aoH: 0.3 });
        // Pressed ribs, the end latch, the hinge pin, handle posts, a yellow stencil bar.
        const c = Math.cos(ry), sn = Math.sin(ry), bit = (w, h, d, col, u, v, q) => P.add(L.box(w, h, d), 'steel', col, x + u * c + q * sn, yy + v, 0.09 - u * sn + q * c, 0, ry, 0, 1, 1, 1, { ao: 0.9 });
        for (const e of [-1, 1]) {
          for (const u of [-0.12, 0.12]) bit(0.014, 0.15, 0.01, t, u, 0.09, e * 0.0765);
          bit(0.25, 0.01, 0.008, t, 0, 0.145, e * 0.0765); bit(0.01, 0.07, 0.05, [0.24, 0.24, 0.23], e * 0.156, 0.155, 0); bit(0.01, 0.02, 0.018, [0.2, 0.2, 0.2], e * 0.05, 0.203, 0);
          bit(0.13, 0.014, 0.002, [0.78, 0.66, 0.26], 0, 0.11, e * 0.0758); bit(0.09, 0.01, 0.002, [0.78, 0.66, 0.26], 0, 0.085, e * 0.0758);
        }
        P.add(L.box(0.31, 0.03, 0.16), 'steel', t, x, yy + 0.19, 0.09, 0, ry, 0, 1, 1, 1, { ao: 1, shade: 0.9 });
        P.add(L.box(0.1, 0.015, 0.02), 'steel', [0.2, 0.2, 0.2], x, yy + 0.212, 0.09, 0, ry, 0, 1, 1, 1, { ao: 1 });
        if (!onFloor) y += 0.205;
      }
    },
    // Jerrycans side-on to the wall, one with its cap off.
    jerry(P, L, r, o) {
      const n = o.n || 2;
      for (let i = 0; i < n; i++) {
        const x = (o.x || 0) + (i - (n - 1) / 2) * 0.38 + (r() - 0.5) * 0.04, t = o.tints[Math.floor(r() * o.tints.length)], ry = (r() - 0.5) * 0.12;
        P.add(L.box(0.345, 0.47, 0.165), 'steel', t, x, 0.235, 0.095, 0, ry, 0, 1, 1, 1, { ao: 0.4, aoH: 0.45 });
        for (const s of [-1, 1]) {
          P.add(L.box(0.37, 0.022, 0.012), 'steel', t, x, 0.22, 0.095 + s * 0.084, 0, ry, s * 0.93, 1, 1, 1, { ao: 0.8 });
          P.add(L.box(0.37, 0.022, 0.012), 'steel', t, x, 0.22, 0.095 + s * 0.084, 0, ry, -s * 0.93, 1, 1, 1, { ao: 0.8 });
        }
        // Weld seam round the middle, a pressed frame on each face, three bar handles on their posts, spout with its cam cap.
        const c = Math.cos(ry), sn = Math.sin(ry), bit = (w, h, d, col, u, y, q) => P.add(L.box(w, h, d), 'steel', col, x + u * c + q * sn, y, 0.095 - u * sn + q * c, 0, ry, 0, 1, 1, 1, { ao: 0.8 });
        bit(0.356, 0.48, 0.01, t, 0, 0.236, 0);
        for (const e of [-1, 1]) { for (const u of [-0.14, 0.14]) bit(0.014, 0.36, 0.01, t, u, 0.22, e * 0.0845); for (const y of [0.05, 0.39]) bit(0.29, 0.014, 0.01, t, 0, y, e * 0.0845); }
        for (const q of [-0.05, 0, 0.05]) P.add(L.cyl(0.009, 0.009, 0.17, 8), 'steel', t, x - 0.03 * c + q * sn, 0.515, 0.095 + 0.03 * sn + q * c, 0, ry, Math.PI / 2, 1, 1, 1, { ao: 1 });
        for (const u of [-0.11, 0.05]) bit(0.014, 0.05, 0.125, t, u, 0.49, 0);
        P.add(L.cyl(0.026, 0.028, 0.05, 14), 'steel', t, x + 0.125, 0.487, 0.095, 0, ry, -0.5, 1, 1, 1, { ao: 1 });
        P.add(L.cyl(0.031, 0.031, 0.016, 14), 'steel', [0.4, 0.4, 0.38], x + 0.139, 0.513, 0.095, 0, ry, -0.5, 1, 1, 1, { ao: 1 });
      }
    },
    // A tyre leaning flat to the wall, or a stack lying flat (opt.stack).
    tire(P, L, r, o) {
      const t = [0.95, 0.95, 0.95];
      if (o.stack) {
        for (let k = 0; k < o.stack; k++) P.add(L.tread(), 'rubber', t, (o.x || 0) + (r() - 0.5) * 0.06, 0.1 + k * 0.198, (o.z || 0.45) + (r() - 0.5) * 0.06, (r() - 0.5) * 0.04, r() * TAU, (r() - 0.5) * 0.04, 1, 1, 1, { ao: 0.45, aoH: 0.6 });
        return;
      }
      const lean = 0.12 + r() * 0.08;
      P.add(L.tread(), 'rubber', t, o.x || 0, 0.41 * Math.cos(lean), 0.1 + 0.41 * Math.sin(lean), Math.PI / 2 - lean, 0, (r() - 0.5) * 0.1, 1, 1, 1, { ao: 0.6, aoH: 0.5 });
    },
    // Traffic cone; opt.down lays it over.
    cone(P, L, r, o) {
      const x = o.x || 0, z = o.z || 0.19, org = jitter(P.THREE, 0xe2551c, r, 0.02, 0.2, 0.2), wh = [0.92, 0.92, 0.9];
      if (o.down) {
        const ry = r() * TAU, c = Math.cos(ry), s = Math.sin(ry);
        P.add(L.box(0.36, 0.36, 0.03), 'plastic', [0.12, 0.12, 0.12], x - s * 0, 0.18, z, 0, ry, 0, 1, 1, 1, { ao: 0.6 });
        const seg = [[0.15, 0.125, 0.24, org], [0.125, 0.1, 0.12, wh], [0.1, 0.03, 0.22, org]];
        let d = 0.015;
        for (const [r1, r2, h, col] of seg) { P.add(L.cyl(r2, r1, h, 14), 'plastic', col, x + c * (d + h / 2), 0.15, z - s * (d + h / 2), 0, ry, -Math.PI / 2, 1, 1, 1, { ao: 0.5, aoH: 0.25 }); d += h; }
        return;
      }
      const ry = r(), c = Math.cos(ry), s = Math.sin(ry);
      P.add(L.box(0.36, 0.03, 0.36), 'plastic', [0.12, 0.12, 0.12], x, 0.017, z, 0, ry, 0, 1, 1, 1, { ao: 0.6 });
      for (const e of [-1, 1]) for (const f of [-1, 1]) P.add(L.box(0.07, 0.024, 0.07), 'plastic', [0.1, 0.1, 0.1], x + (e * c + f * s) * 0.14, 0.035, z + (-e * s + f * c) * 0.14, 0, ry, 0, 1, 1, 1, { ao: 0.6 });
      // Moulded skirt, two reflective sleeves standing a little proud, an open lip at the top.
      P.add(L.turn([[0.168, 0], [0.166, 0.012], [0.146, 0.026], [0.124, 0.24], [0.1, 0.36], [0.034, 0.57], [0.037, 0.576], [0.036, 0.588], [0.026, 0.59], [0.024, 0.55]], 22), 'plastic', org, x, 0.03, z, 0, 0, 0, 1, 1, 1, { ao: 0.6, aoH: 0.3 });
      P.add(L.cyl(0.103, 0.127, 0.12, 22), 'plastic', wh, x, 0.33, z, 0, 0, 0, 1, 1, 1, { ao: 0.8 });
      P.add(L.cyl(0.064, 0.082, 0.06, 22), 'plastic', wh, x, 0.475, z, 0, 0, 0, 1, 1, 1, { ao: 0.9 });
    },
    // Cable drum on its side or flat.
    reel(P, L, r, o) {
      const x = o.x || 0, z = o.z || 0.5, wood = jitter(P.THREE, 0xb8955f, r, 0.03, 0.3, 0.2), flat = !!o.flat, R = 0.5;
      const put = (geo, rect, col, y, ex) => P.add(geo, rect, col, x, flat ? y : R, flat ? z : z + (y - 0.3), flat ? 0 : Math.PI / 2, o.ry || 0, 0, 1, 1, 1, ex || { ao: 0.5, aoH: 0.5 });
      put(L.cyl(R, R, 0.04, 20), 'wood', wood, 0.02);
      put(L.cyl(R, R, 0.04, 20), 'wood', wood, 0.58);
      put(L.cyl(0.38, 0.38, 0.52, 20), 'rubber', o.tint || [0.95, 0.95, 0.95], 0.3);
      put(L.cyl(0.08, 0.08, 0.64, 14), 'steel', [0.4, 0.38, 0.36], 0.3);
      // Turns of cable, battens and tie bolts on the cheeks, an iron rim.
      for (let k = 0; k < 9; k++) { const y = 0.075 + k * 0.056; P.add(L.torus(0.375, 0.028, 4, 18), 'rubber', o.tint || [0.95, 0.95, 0.95], x, flat ? y : R, flat ? z : z + (y - 0.3), flat ? Math.PI / 2 : 0, flat ? 0 : o.ry || 0, 0, 1, 1, 1, { ao: 0.5, aoH: 0.5 }); }
      for (const e of [-1, 1]) {
        const y = 0.3 + e * 0.305;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU + 0.3, u = Math.cos(a) * 0.22, v = Math.sin(a) * 0.22;
          if (flat) P.add(L.cyl(0.016, 0.016, 0.02, 6), 'steel', [0.4, 0.36, 0.32], x + u, y, z + v, 0, 0, 0, 1, 1, 1, { ao: 1 });
          else P.add(L.cyl(0.016, 0.016, 0.02, 6), 'steel', [0.4, 0.36, 0.32], x + u, R + v, z + e * 0.305, Math.PI / 2, 0, 0, 1, 1, 1, { ao: 1 });
        }
        P.add(L.torus(R, 0.012, 4, 28), 'steel', [0.38, 0.33, 0.3], x, flat ? 0.3 + e * 0.28 : R, flat ? z : z + e * 0.28, flat ? Math.PI / 2 : 0, 0, 0, 1, 1, 1, { ao: 0.7 });
      }
    },
    // Flat coil on the floor (hose, cable or rope). Low enough to walk over.
    coil(P, L, r, o) {
      const g = L.coil(o.seed || Math.floor(r() * 5), o.r0 || 0.12, o.r1 || 0.28, o.turns || 4, o.thick || 0.014, o.layers || 1);
      P.add(g, o.rect || 'rubber', o.tint || [0.9, 0.9, 0.9], o.x || 0, 0, o.z || 0, 0, r() * TAU, 0, 1, 1, 1, { ao: 0.55, aoH: 0.05 });
    },
    // A scatter of small low stuff: track spikes and bolts, shells, pebbles.
    bits(P, L, r, o) {
      const n = o.n || 12, rad = o.r || 0.5;
      for (let i = 0; i < n; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * rad, x = (o.x || 0) + Math.cos(a) * d, z = (o.z || 0) + Math.sin(a) * d;
        if (o.kind === 'spike') {
          const ry = r() * TAU;
          P.add(L.box(0.16, 0.016, 0.016), 'steel', [0.42, 0.34, 0.3], x, 0.01, z, 0, ry, 0, 1, 1, 1, { ao: 0.5, aoH: 0.03 });
          P.add(L.box(0.03, 0.02, 0.04), 'steel', [0.42, 0.34, 0.3], x + Math.cos(ry) * 0.08, 0.012, z - Math.sin(ry) * 0.08, 0, ry, 0, 1, 1, 1, { ao: 0.5, aoH: 0.03 });
        } else if (o.kind === 'shell') {
          const s = 0.018 + r() * 0.022, col = jitter(P.THREE, [0xe8dccb, 0xd9b8a0, 0xcfc6b8, 0x8a8a92][Math.floor(r() * 4)], r, 0.04, 0.4, 0.15);
          P.add(L.sphere(7, 3), 'stone', col, x, 0, z, (r() - 0.5) * 0.4, r() * TAU, 0, s, s * 0.45, s * 0.8, { ao: 0.6, aoH: 0.02 });
        } else {
          const s = 0.015 + r() * r() * 0.05, col = jitter(P.THREE, [0x8a8580, 0x6f6a62, 0xa8a094, 0x5a5650][Math.floor(r() * 4)], r, 0.03, 0.3, 0.2);
          P.add(L.ico(), 'stone', col, x, s * 0.3, z, r() * 3, r() * 3, r() * 3, s, s * 0.6, s * 0.85, { ao: 0.5, aoH: s });
        }
      }
    },
    // Lifebuoy hanging on a peg, quartered red and white, with grab line.
    buoy(P, L, r, o) {
      const x = o.x || 0, y = o.y || 1.45, rz = (r() - 0.5) * 0.3;
      P.add(L.cyl(0.015, 0.015, 0.1, 6), 'steel', [0.3, 0.3, 0.3], x, y + 0.31, 0.05, Math.PI / 2, 0, 0, 1, 1, 1, { ao: 1 });
      for (let i = 0; i < 4; i++) P.add(L.torus(0.27, 0.065, 12, 10, Math.PI / 2), 'plastic', i % 2 ? [0.92, 0.9, 0.86] : [0.8, 0.12, 0.08], x, y, 0.075, 0, 0, rz + i * Math.PI / 2, 1, 1, 0.9, { ao: 1 });
      P.add(L.torus(0.335, 0.008, 6, 32), 'rope', [0.95, 0.9, 0.8], x, y, 0.075, 0, 0, 0, 1, 1, 1, { ao: 1 });
      // Canvas bands holding the grab line on.
      for (let i = 0; i < 4; i++) { const a = rz + i * Math.PI / 2; P.add(L.torus(0.0675, 0.006, 6, 16), 'rope', [0.9, 0.86, 0.76], x + Math.cos(a) * 0.27, y + Math.sin(a) * 0.27, 0.075, Math.PI / 2, a, 0, 1, 1, 3, { ao: 1 }); }
    },
    // Cool box against a wall, lid on.
    cooler(P, L, r, o) {
      const x = o.x || 0, ry = (r() - 0.5) * 0.1, t = o.tint;
      P.add(L.box(0.56, 0.32, 0.34), 'plastic', t, x, 0.16, 0.18, 0, ry, 0, 1, 1, 1, { ao: 0.45, aoH: 0.3 });
      P.add(L.box(0.58, 0.06, 0.36), 'plastic', [0.93, 0.93, 0.9], x, 0.35, 0.18, 0, ry, 0, 1, 1, 1, { ao: 1 });
      for (const s of [-1, 1]) P.add(L.box(0.03, 0.03, 0.18), 'plastic', [0.2, 0.2, 0.2], x + s * 0.3, 0.3, 0.18, 0, ry, 0, 1, 1, 1, { ao: 1 });
      // Moulded lid step, side panels, hinges, the catch and a drain plug.
      const c = Math.cos(ry), sn = Math.sin(ry), bit = (w, h, d, col, u, yy, q) => P.add(L.box(w, h, d), 'plastic', col, x + u * c + q * sn, yy, 0.18 - u * sn + q * c, 0, ry, 0, 1, 1, 1, { ao: 0.9 });
      bit(0.48, 0.024, 0.27, [0.93, 0.93, 0.9], 0, 0.39, 0); bit(0.5, 0.2, 0.012, t, 0, 0.16, 0.172); bit(0.44, 0.03, 0.014, [0.93, 0.93, 0.9], 0, 0.2, 0.176); bit(0.05, 0.07, 0.016, [0.2, 0.2, 0.2], 0, 0.325, 0.182); bit(0.035, 0.035, 0.02, [0.2, 0.2, 0.2], 0.21, 0.045, 0.176);
      for (const u of [-0.24, 0.24]) bit(0.05, 0.025, 0.3, [0.16, 0.16, 0.16], u, 0.008, 0);
    },
    // Surfboard or folded deckchair leaning against a wall.
    board(P, L, r, o) {
      const x = o.x || 0, lean = 0.11 + r() * 0.03, h = o.h || 2.0, t = o.tint, cy = (h / 2) * Math.cos(lean), cz = 0.06 + (h / 2) * Math.sin(lean);
      P.add(L.sphere(14, 8), 'plastic', t, x, cy, cz, -lean, 0, 0, 0.26, h / 2, 0.035, { ao: 0.6, aoH: 0.8 });
      // Stripe down the deck and a fin near the tail, which stands on the sand.
      P.add(L.box(0.05, h * 0.9, 0.004), 'plastic', o.stripe || [0.85, 0.25, 0.15], x, cy, cz + 0.034 * Math.cos(lean), -lean, 0, 0, 1, 1, 1, { ao: 0.7, aoH: 0.8 });
      P.add(L.box(0.012, 0.12, 0.1), 'plastic', [0.15, 0.15, 0.15], x, 0.2 * Math.cos(lean), 0.06 + 0.2 * Math.sin(lean) + 0.07, -lean, 0, 0, 1, 1, 1, { ao: 0.6 });
    },
    deckchair(P, L, r, o) {
      const x = o.x || 0, lean = 0.2, cloth = o.tint;
      for (const s of [-1, 1]) P.add(L.box(0.03, 1.15, 0.025), 'wood', [0.85, 0.7, 0.5], x + s * 0.27, 0.575 * Math.cos(lean), 0.04 + 0.575 * Math.sin(lean), -lean, 0, 0, 1, 1, 1, { ao: 0.6, aoH: 0.6 });
      P.add(L.box(0.5, 0.9, 0.006), 'towelA', cloth, x, 0.62 * Math.cos(lean), 0.06 + 0.62 * Math.sin(lean), -lean, 0, 0, 1, 1, 1, { ao: 0.7, uv: [0.1, 0, 0.9, 1] });
      for (const y of [0.12, 1.05]) P.add(L.box(0.56, 0.03, 0.025), 'wood', [0.8, 0.66, 0.46], x, y * Math.cos(lean), 0.055 + (1.15 - y) * Math.sin(lean), -lean, 0, 0, 1, 1, 1, { ao: 0.7 });
    },
    // Towel laid on the sand with a corner kicked over, flip-flops, a bottle.
    towel(P, L, r, o) {
      const T = P.THREE, g = new T.PlaneGeometry(1.5, 0.8, 16, 8);
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position, flip = r() < 0.5 ? 1 : -1;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        let y = 0.006 + Math.max(0, Math.sin(x * 9 + z * 4) * 0.008) + Math.max(0, Math.sin(x * 3.1 - z * 7) * 0.006);
        // One corner folded back over.
        const cx = 0.75 * flip, cz = -0.4, d = (x - cx) * flip * -1 + (z - cz) * 1;
        if (d < 0.25) {
          const k = (0.25 - d);
          y += 0.012 + k * 0.03;
          p.setX(i, x - flip * k * 0.9); p.setZ(i, z + k * 0.9);
        }
        p.setY(i, y);
      }
      g.computeVertexNormals();
      P.add(g, o.rect || 'towelA', 0xffffff, o.x || 0, 0, o.z || 0, 0, o.ry || 0, 0, 1, 1, 1, { ao: 0.8, aoH: 0.02 });
      g.dispose();
      const fc = jitter(T, [0x2a6ad0, 0xe8442a, 0x2a9a6a][Math.floor(r() * 3)], r);
      for (const s of [0, 1]) P.add(L.box(0.25, 0.018, 0.09), 'plastic', fc, (o.x || 0) + 0.35 + s * 0.12, 0.02, (o.z || 0) + 0.25 + s * 0.05, 0, (o.ry || 0) + 0.3 + s * 0.4, 0, 1, 1, 1, { ao: 0.8, aoH: 0.02 });
      P.add(L.cyl(0.024, 0.024, 0.17, 8), 'plastic', [0.95, 0.75, 0.2], (o.x || 0) - 0.5, 0.034, (o.z || 0) + 0.1, 0, (o.ry || 0) + 1.2, Math.PI / 2, 1, 1, 1, { ao: 0.7, aoH: 0.03 });
    },
    // Sand fence post with rope run to the next, on the dunes beyond the bounds.
    post(P, L, r, o) {
      const h = 0.9 + r() * 0.3, lx = (r() - 0.5) * 0.15, lz = (r() - 0.5) * 0.15;
      P.add(L.cyl(0.045, 0.055, h + 0.3, 7), 'drift', [1, 1, 1], 0, h / 2 - 0.15, 0, lx, r() * 3, lz, 1, 1, 1, { ao: 0.5, aoH: 0.6 });
    },
  };

  // The kebab stand: a lean-to street kiosk against a wall, 1.9 m wide and barely 0.4 m deep, so it
  // stands where nobody can walk anyway. Its spit turns slowly in front of a glowing grill.
  function kebabStand(P, L, r, M3, world) {
    const T = P.THREE, cream = [0.86, 0.82, 0.72], red = [0.62, 0.1, 0.07], dark = [0.16, 0.15, 0.14], steelC = [0.72, 0.72, 0.7];
    const W = 1.9;
    // Back panel against the wall, cabinet, red band, counter on brackets.
    P.add(L.box(W - 0.04, 1.4, 0.015), 'plastic', [0.88, 0.86, 0.8], 0, 1.68, 0.01, 0, 0, 0, 1, 1, 1, { ao: 0.75, shade: 0.9 });
    P.add(L.box(W, 0.92, 0.12), 'steel', cream, 0, 0.46, 0.065, 0, 0, 0, 1, 1, 1, { ao: 0.35, aoH: 0.5 });
    P.add(L.box(W + 0.01, 0.09, 0.125), 'steel', red, 0, 0.74, 0.066, 0, 0, 0, 1, 1, 1, { ao: 1 });
    P.add(L.box(W + 0.01, 0.06, 0.125), 'steel', dark, 0, 0.03, 0.066, 0, 0, 0, 1, 1, 1, { ao: 0.5 });
    P.add(L.box(W + 0.06, 0.04, 0.38), 'steel', steelC, 0, 0.96, 0.19, 0, 0, 0, 1, 1, 1, { ao: 1 });
    for (const x of [-0.8, 0, 0.8]) P.add(L.box(0.03, 0.18, 0.2), 'steel', dark, x, 0.85, 0.2, 0, 0, 0, 1, 1, 1, { ao: 0.8 });
    // Posts up to the sign box.
    for (const s of [-1, 1]) P.add(L.box(0.05, 1.36, 0.05), 'steel', cream, s * (W / 2 - 0.02), 1.66, 0.3, 0, 0, 0, 1, 1, 1, { ao: 1 });
    // Sign box with the painted board on its face.
    P.add(L.box(W + 0.06, 0.44, 0.32), 'steel', cream, 0, 2.56, 0.16, 0, 0, 0, 1, 1, 1, { ao: 1 });
    P.add(L.plane(), 'sign', 0xffffff, 0, 2.56, 0.322, 0, 0, (r() - 0.5) * 0.008, W - 0.04, 0.4, 1, { ao: 1 });
    // Awning: striped canvas sloping out, scalloped valance, thin frame.
    const out = 0.62, y0 = 2.32, y1 = 2.16, slope = Math.atan2(y0 - y1, out), len = Math.hypot(out, y0 - y1);
    P.add(L.plane(), 'awning', 0xffffff, 0, (y0 + y1) / 2, 0.32 + out / 2, -Math.PI / 2 + slope, 0, 0, W + 0.1, len, 1, { ao: 1, uv: [0, 0.3, 1, 1] });
    P.add(L.plane(), 'awning', 0xffffff, 0, y1 - 0.075, 0.32 + out, 0, 0, 0, W + 0.1, 0.15, 1, { ao: 1, uv: [0, 0, 1, 0.3] });
    P.add(L.cyl(0.01, 0.01, W + 0.1, 6), 'steel', dark, 0, y1, 0.32 + out, 0, 0, Math.PI / 2, 1, 1, 1, { ao: 1 });
    for (const s of [-1, 1]) P.add(L.cyl(0.008, 0.008, len, 6), 'steel', dark, s * (W / 2 + 0.04), (y0 + y1) / 2, 0.32 + out / 2, Math.PI / 2 + slope, 0, 0, 1, 1, 1, { ao: 1 });
    // Two little lamps over the sign.
    for (const s of [-1, 1]) {
      P.add(L.cyl(0.006, 0.006, 0.25, 4), 'steel', dark, s * 0.6, 2.86, 0.38, 0.9, 0, 0, 1, 1, 1, { ao: 1 });
      P.add(L.cyl(0.025, 0.05, 0.06, 10), 'steel', dark, s * 0.6, 2.9, 0.48, 0.5, 0, 0, 1, 1, 1, { ao: 1 });
    }
    // Grill: burner panel against the back, drip tray, spit, top bracket.
    const sx = -0.42, sz = 0.2;
    P.add(L.box(0.38, 0.66, 0.06), 'steel', dark, sx, 1.4, 0.05, 0, 0, 0, 1, 1, 1, { ao: 1 });
    P.add(L.plane(), 'heater', 0xffffff, sx, 1.4, 0.081, 0, 0, 0, 0.34, 0.6, 1, { ao: 1 });
    P.add(L.cyl(0.15, 0.13, 0.035, 18), 'steel', steelC, sx, 0.995, sz, 0, 0, 0, 1, 1, 1, { ao: 1 });
    P.add(L.cyl(0.006, 0.006, 0.82, 6), 'steel', steelC, sx, 1.4, sz, 0, 0, 0, 1, 1, 1, { ao: 1 });
    P.add(L.box(0.03, 0.03, 0.18), 'steel', dark, sx, 1.82, sz - 0.08, 0, 0, 0, 1, 1, 1, { ao: 1 });
    P.add(L.cyl(0.05, 0.05, 0.02, 10), 'steel', steelC, sx, 1.8, sz, 0, 0, 0, 1, 1, 1, { ao: 1 });
    // Burner tiles glow.
    for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
      const k = 0.75 + r() * 0.35;
      P.add(L.plane(), null, [1.0 * k, 0.42 * k, 0.12 * k], sx - 0.113 + i * 0.113, 1.15 + j * 0.1, 0.083, 0, 0, 0, 0.095, 0.082, 1, { mat: 'glow' });
    }
    // Strip light under the sign box.
    P.add(L.box(1.5, 0.025, 0.025), null, [1.0, 0.86, 0.62], 0.1, 2.31, 0.28, 0, 0, 0, 1, 1, 1, { mat: 'glow' });
    for (const s of [-1, 1]) P.add(L.plane(), null, [1.0, 0.82, 0.5], s * 0.6, 2.885, 0.505, -Math.PI / 2 - 0.5, 0, 0, 0.07, 0.07, 1, { mat: 'glow' });
    // Shelf with cans and foil boxes.
    P.add(L.box(0.7, 0.025, 0.18), 'wood', [0.6, 0.44, 0.3], 0.45, 1.72, 0.1, 0, 0, 0, 1, 1, 1, { ao: 1 });
    for (let i = 0; i < 6; i++) P.add(L.cyl(0.032, 0.032, 0.12, 10), 'steel', [[0.75, 0.1, 0.08], [0.1, 0.45, 0.2], [0.9, 0.6, 0.1]][i % 3], 0.18 + i * 0.075, 1.795, 0.09 + (i % 2) * 0.03, 0, r() * 3, 0, 1, 1, 1, { ao: 0.8, aoH: 0.08 });
    P.add(L.box(0.2, 0.12, 0.13), 'plastic', [0.85, 0.85, 0.85], 0.68, 1.795, 0.09, 0, 0.1, 0, 1, 1, 1, { ao: 0.8, aoH: 0.1 });
    // On the counter: cutting board and knife, pitta stack, salad trays, sauce bottles, napkins.
    const top = 0.98;
    P.add(L.box(0.38, 0.02, 0.24), 'wood', [0.86, 0.7, 0.5], 0.05, top + 0.01, 0.2, 0, 0.06, 0, 1, 1, 1, { ao: 1 });
    P.add(L.box(0.26, 0.004, 0.035), 'steel', [0.85, 0.85, 0.85], 0.06, top + 0.024, 0.18, 0, 0.5, 0, 1, 1, 1, { ao: 1 });
    P.add(L.box(0.1, 0.018, 0.022), 'wood', [0.2, 0.15, 0.12], -0.08, top + 0.03, 0.26, 0, 0.5, 0, 1, 1, 1, { ao: 1 });
    for (let i = 0; i < 4; i++) P.add(L.cyl(0.1, 0.1, 0.014, 16), 'stone', [0.92, 0.78, 0.55], 0.32 + (r() - 0.5) * 0.01, top + 0.01 + i * 0.015, 0.14, 0, 0, 0, 1, 1, 1, { ao: 1, shade: 0.9 + i * 0.03 });
    const salads = [[0.35, 0.62, 0.2], [0.75, 0.16, 0.1], [0.92, 0.9, 0.82], [0.62, 0.2, 0.45]];
    salads.forEach((c, i) => {
      P.add(L.box(0.12, 0.05, 0.16), 'steel', steelC, 0.55 + i * 0.125, top + 0.025, 0.12, 0, 0, 0, 1, 1, 1, { ao: 1 });
      P.add(L.box(0.105, 0.012, 0.145), 'stone', c, 0.55 + i * 0.125, top + 0.05, 0.12, 0, 0, 0, 1, 1, 1, { ao: 1 });
    });
    [[0.85, 0.12, 0.08], [0.94, 0.93, 0.88], [0.9, 0.76, 0.18]].forEach((c, i) => {
      const x = -0.12 + i * 0.07 - 0.12, z = 0.31;
      P.add(L.cyl(0.03, 0.03, 0.16, 10), 'plastic', c, x, top + 0.08, z, 0, 0, (r() - 0.5) * 0.1, 1, 1, 1, { ao: 0.9, aoH: 0.1 });
      P.add(L.cyl(0.004, 0.02, 0.05, 8), 'plastic', c, x, top + 0.185, z, 0, 0, 0, 1, 1, 1, { ao: 1 });
    });
    P.add(L.box(0.13, 0.13, 0.09), 'steel', steelC, -0.78, top + 0.065, 0.28, 0, 0.2, 0, 1, 1, 1, { ao: 0.8, aoH: 0.1 });
    // Stools pushed in under the counter.
    for (const x of [0.35, 0.82]) {
      const ry = r();
      P.add(L.cyl(0.12, 0.12, 0.05, 14), 'plastic', red, x, 0.7, 0.2, 0, ry, 0, 1, 1, 1, { ao: 0.9 });
      P.add(L.cyl(0.018, 0.018, 0.66, 6), 'steel', steelC, x, 0.35, 0.2, 0, 0, 0, 1, 1, 1, { ao: 0.6, aoH: 0.4 });
      P.add(L.cyl(0.11, 0.13, 0.025, 14), 'steel', dark, x, 0.0125, 0.2, 0, 0, 0, 1, 1, 1, { ao: 0.6 });
      P.add(L.torus(0.09, 0.008, 4, 14), 'steel', steelC, x, 0.28, 0.2, Math.PI / 2, 0, 0, 1, 1, 1, { ao: 0.8 });
    }
    // Menu on the wall beside it, and the gas bottle for the grill on the other side.
    P.add(L.box(0.64, 0.64, 0.02), 'wood', [0.4, 0.24, 0.14], -W / 2 - 0.5, 1.5, 0.01, 0, 0, 0.015, 1, 1, 1, { ao: 1 });
    P.add(L.plane(), 'menu', 0xffffff, -W / 2 - 0.5, 1.5, 0.0215, 0, 0, 0.015, 0.6, 0.6, 1, { ao: 1 });
    MODELS.bottles(P, L, r, { n: 1, x: W / 2 + 0.13, tints: [[0.2, 0.36, 0.62]] });
    void M3; void world;
    return { spit: [sx, 1.017, sz] };
  }

  // ---------- placing ----------

  // Leans props against wall faces. spec: { kinds, n, w, d (metres), pad, gap, build(P, L, r, face) }.
  function alongWalls(ctx, spec) {
    const { space, P, L, placed } = ctx, r = ctx.r;
    const faces = space.faces.filter((f) => spec.kinds.includes(f.o.kind) && f.L > spec.w / M + 20);
    if (!faces.length) return 0;
    const total = faces.reduce((s, f) => s + f.L, 0);
    let made = 0;
    for (let tries = 0; tries < spec.n * 60 && made < spec.n; tries++) {
      let pick = r() * total, f = faces[0];
      for (const ff of faces) { pick -= ff.L; if (pick <= 0) { f = ff; break; } }
      const wu = spec.w / M, du = spec.d / M;
      const u = wu / 2 + 6 + r() * (f.L - wu - 12);
      const fx = f.p[0] + f.tx * u, fy = f.p[1] + f.ty * u;
      const cx = fx + f.nx * (du / 2 + 0.5), cy = fy + f.ny * (du / 2 + 0.5);
      const rad = Math.hypot(wu, du) / 2;
      if (placed.some(([px, py, pr]) => Math.hypot(px - cx, py - cy) < pr + rad + (spec.gap || 40))) continue;
      if (spec.where && !spec.where(cx, cy, f)) continue;
      if (ctx.where && !ctx.where(cx, cy, f, spec.w)) continue;
      if (ctx.prefer && r() > ctx.prefer(cx, cy)) continue;
      if (!space.fits(cx, cy, Math.atan2(f.ty, f.tx), wu, du, spec.pad === undefined ? 5 : spec.pad)) continue;
      const a = Math.atan2(f.ny, f.nx) - Math.PI / 2;
      const gy = ctx.groundAt(cx, cy);
      P.frame(fx, fy, a, gy);
      spec.build(P, L, r, f, cx, cy);
      // Contact shadow under it.
      P.decal(cx, cy, spec.w * 1.25 + 0.2, spec.d * 1.6 + 0.2, a, 'blob', 0x000000, ctx.aoStrength * 0.9, gy + 0.004);
      placed.push([cx, cy, rad]);
      ctx.log.push([spec.name || spec.build.toString().match(/MODELS\.(\w+)/)[1], Math.round(cx), Math.round(cy), Math.round(Math.atan2(f.ny, f.nx) * 180 / Math.PI)]);
      made++;
    }
    return made;
  }

  // Soft dark where walls meet the floor, and on daylight maps a little blown sand banked against them.
  function wallFeet(ctx, opt) {
    const { arena, P } = ctx, skip = new Set(opt.skip || []);
    const width = opt.width || 0.55, strength = ctx.aoStrength;
    for (const o of arena.statics) {
      if (o.bound ? !opt.bounds : skip.has(o.kind) || (o.base || 0) > 10) continue;
      if (opt.where && !opt.where(o)) continue;
      const tall = (o.height || 0) > 44;
      const k = tall ? 1 : 0.7, wd = tall ? width : width * 0.7;
      if (o.circle) {
        const n = Math.max(8, Math.round(o.r / 4));
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, am = (a0 + a1) / 2;
          const seg = 2 * Math.sin((a1 - a0) / 2) * (o.r + wd / M / 2) * M * 1.08;
          const mx = o.x + Math.cos(am) * (o.r + wd / M / 2 - 2), my = o.y + Math.sin(am) * (o.r + wd / M / 2 - 2);
          stripAt(ctx, mx, my, am, seg, wd, strength * k, opt.sand);
        }
        continue;
      }
      const pts = o.bound ? null : o.pts;
      const faces = pts ? [0, 1, 2, 3].map((i) => [pts[i], pts[(i + 1) % 4]]) : [];
      for (const [p, q] of faces) {
        const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (L < 8) continue;
        const tx = (q[0] - p[0]) / L, ty = (q[1] - p[1]) / L;
        let nx = ty, ny = -tx;
        if (((p[0] + q[0]) / 2 - o.x) * nx + ((p[1] + q[1]) / 2 - o.y) * ny < 0) { nx = -nx; ny = -ny; }
        const mx = (p[0] + q[0]) / 2 + nx * (wd / M / 2 - 2), my = (p[1] + q[1]) / 2 + ny * (wd / M / 2 - 2);
        stripAt(ctx, mx, my, Math.atan2(ny, nx), L * M + 0.1, wd, strength * k, opt.sand);
      }
    }
    if (opt.bounds) {
      const w = arena.w / 2, h = arena.h / 2;
      for (const [mx, my, am, L] of [[0, -h, Math.PI / 2, arena.w], [0, h, -Math.PI / 2, arena.w], [-w, 0, 0, arena.h], [w, 0, Math.PI, arena.h]]) {
        const steps = Math.ceil(L / 400);
        for (let i = 0; i < steps; i++) {
          const t = ((i + 0.5) / steps - 0.5) * L, ox = Math.abs(am) < 0.1 || Math.abs(am - Math.PI) < 0.1 ? 0 : t, oy = ox ? 0 : t;
          stripAt(ctx, mx + ox + Math.cos(am) * (width / M / 2 - 2), my + oy + Math.sin(am) * (width / M / 2 - 2), am, (L / steps) * M + 0.05, width, strength, opt.sand);
        }
      }
    }
  }
  // One strip: centre (sim), outward angle, length and width in metres.
  function stripAt(ctx, mx, my, am, len, wd, alpha, sand) {
    const gy = ctx.groundAt(mx, my);
    if (gy === null) return;
    // The strip's local z must run away from the wall: frame angle a has local z = (cos(a+pi/2), sin(a+pi/2)).
    const a = am - Math.PI / 2;
    ctx.P.decal(mx, my, len, wd, a, 'strip', 0x000000, alpha, gy + 0.003, { flipV: true });
    if (sand && sand(mx, my)) ctx.P.decal(mx + Math.cos(am) * 2, my + Math.sin(am) * 2, len, wd * 1.2, a, 'drift', 0xffffff, 0.65, gy + 0.005, { flipV: true });
  }

  // Lays decals over open floor: stains, cracks, litter. list: [{ name, n, size: [min, max], alpha, tint, where }]
  function scatterDecals(ctx, list) {
    const { arena, P, r } = ctx;
    for (const d of list) {
      let made = 0;
      for (let t = 0; t < d.n * 20 && made < d.n; t++) {
        const x = (r() - 0.5) * (arena.w - 60), y = (r() - 0.5) * (arena.h - 60);
        if (d.where && !d.where(x, y)) continue;
        if ((arena.pickups || []).some((p) => Math.hypot(p.x - x, p.y - y) < 40)) continue;
        if (arena.turntable && Math.hypot(x, y) < arena.turntable.radius + 30) continue;
        const gy = ctx.groundAt(x, y);
        if (gy === null) continue;
        const s = d.size[0] + r() * (d.size[1] - d.size[0]);
        P.decal(x, y, s * (d.long || 1), s, r() * TAU, d.name, d.tint === undefined ? 0xffffff : d.tint, d.alpha * (0.7 + r() * 0.3), gy + 0.002 + made * 0.00001);
        made++;
      }
    }
  }

  // ---------- the three maps ----------

  // Wall frame to world position (three.js), for lights and moving parts.
  function toWorld(THREE, sx, sy, a, lx, ly, lz) {
    const c = Math.cos(a), s = Math.sin(a);
    return new THREE.Vector3(sx * M + lx * c - lz * s, ly, sy * M + lx * s + lz * c);
  }

  // Blobs of shadow under the decor each map already has, so it stops floating.
  function decorShadows(ctx, sizes) {
    for (const d of ctx.arena.decor || []) {
      const s = sizes[d.kind];
      if (!s) continue;
      const gy = ctx.groundAt(d.x, d.y);
      if (gy === null) continue;
      ctx.P.decal(d.x, d.y, s[0], s[1] || s[0], d.a || 0, 'blob', 0x000000, ctx.aoStrength * (s[2] || 1), gy + 0.004);
    }
  }

  // Loose low things near the foot of walls (never in anyone's way: they are a few centimetres tall).
  function nearWalls(ctx, kinds, n, off, fn) {
    const { space, r, P, L } = ctx;
    const faces = space.faces.filter((f) => kinds.includes(f.o.kind) && f.L > 40);
    let made = 0;
    for (let t = 0; t < n * 40 && made < n && faces.length; t++) {
      const f = faces[Math.floor(r() * faces.length)], u = 20 + r() * (f.L - 40), d = (off[0] + r() * (off[1] - off[0])) / M;
      const x = f.p[0] + f.tx * u + f.nx * d, y = f.p[1] + f.ty * u + f.ny * d;
      if (!space.clear(x, y, 20) || space.buried(x, y)) continue;
      if (ctx.placed.some(([px, py, pr]) => Math.hypot(px - x, py - y) < pr + 30)) continue;
      const gy = ctx.groundAt(x, y);
      if (gy === null) continue;
      P.frame(x, y, Math.atan2(f.ny, f.nx) - Math.PI / 2, gy);
      fn(P, L, r, f, x, y);
      ctx.placed.push([x, y, 20]);
      made++;
    }
  }

  const THEMES = {
    roundhouse(ctx, world) {
      const { P, L, r, space, arena } = ctx, THREE = P.THREE;
      wallFeet(ctx, { bounds: true, skip: ['post', 'sleepers', 'bench', 'flatbed'], width: 0.85 });
      decorShadows(ctx, { wheelset: [2.2, 1.4], pipes: [2.6, 1.2], cart: [2.4, 1.6], signal: [0.9, 0.9, 0.8] });

      // The kebab stand, in a bay of the south wall next to the yard office, under a working lamp.
      const kx = -500, ky = arena.h / 2, ka = -Math.PI;
      if (space.fits(kx, ky - 8, 0, 76, 14, -4)) {
        P.frame(kx, ky, ka, 0);
        const k = kebabStand(P, L, r);
        P.frame(kx, ky, ka, 0);
        // Light from the strip and grill: a pool on the ground, a wash up the wall behind.
        P.add(L.plane(), 'blob', [1.0, 0.62, 0.3], 0, 1.7, 0.006, 0, 0, 0, 4.6, 3.6, 1, { mat: 'pool', alpha: 0.2 });
        P.add(L.plane(), 'blob', [1.0, 0.45, 0.15], k.spit[0], 1.4, 0.095, 0, 0, 0, 0.9, 1.0, 1, { mat: 'pool', alpha: 0.5 });
        P.add(QUAD, 'blob', [1.0, 0.66, 0.36], 0, 0, 1.0, 0, 0, 0, 3.6, 1, 2.6, { mat: 'pool', alpha: 0.26 });
        const front = toWorld(THREE, kx, ky, ka, 0, 0, 0.9);
        P.decal(front.x / M, front.z / M, 1.6, 1.2, r() * TAU, 'litter', 0xffffff, 0.9, 0.006);
        P.decal(front.x / M + 18, front.z / M - 6, 0.9, 0.7, r() * TAU, 'oil', 0xffffff, 0.45, 0.006);
        P.decal(kx, ky - 10, 2.4, 1.0, ka, 'blob', 0x000000, 0.55, 0.005);
        ctx.placed.push([kx, ky - 10, 80]);
        // The spit turns on its own, a slow turn every eight seconds or so.
        const MP = makePacker(THREE);
        MP.THREE = THREE;
        MP.frame(0, 0, 0, 0);
        MP.add(L.meat(), 'meat', 0xffffff, 0, 0, 0, 0, 0, 0, 1, 1, 1, { ao: 1 });
        const meat = MP.build(world.scene, ctx.mats, { keep: true })[0];
        meat.matrixAutoUpdate = true;
        meat.castShadow = false;
        meat.position.copy(toWorld(THREE, kx, ky, ka, k.spit[0], k.spit[1] + 0.03, k.spit[2]));
        meat.onBeforeRender = () => { meat.rotation.y = (performance.now() * 0.0008) % TAU; };
        world.scene.add(meat);
        ctx.extra.push(meat);
        const lamp = new THREE.PointLight(0xffa860, 5, 5.5, 2);
        lamp.position.copy(toWorld(THREE, kx, ky, ka, 0, 2.15, 0.75));
        world.scene.add(lamp);
        ctx.extra.push(lamp);
      }

      // The yard wall has a pier every bay and downpipes beside them: keep clear of those.
      const W = arena.w * M, H = arena.h * M;
      ctx.where = (cx, cy, f, w) => {
        if (f.o.kind !== 'bound') return true;
        const horiz = Math.abs(f.ty) < 0.5, len = horiz ? W : H, n = Math.round(len / 5), u = (horiz ? cx : cy) * M + len / 2;
        for (let i = 0; i <= n; i++) if (Math.abs(u - (i * len) / n) < w / 2 + 0.6) return false;
        return true;
      };
      // Most of the yard is dark: put things where a working lamp shows them.
      const lit = (world.lamps || []).filter((l) => l.on);
      ctx.prefer = (x, y) => (lit.some((l) => Math.hypot(l.lx - x * M, l.lz - y * M) < 7) ? 1 : 0.15);
      const walls = ['brick', 'bound', 'tank'];
      const rust = [0x7a2a1a, 0x2c4a6e, 0x3e5a34, 0x8a6a2a, 0x5a5a58, 0x9a3a1e];
      alongWalls(ctx, { kinds: walls, n: 3, w: 1.25, d: 0.32, pad: 4, build: (P, L, r) => MODELS.pallet(P, L, r, { lean: 0.16 + r() * 0.08, missing: r() < 0.4 ? Math.floor(r() * 5) : -1 }) });
      alongWalls(ctx, { kinds: walls, n: 2, w: 0.62, d: 0.27, build: (P, L, r) => MODELS.bottles(P, L, r, { n: 2, tints: [jitter(THREE, 0x6a2018, r), jitter(THREE, 0x2a3a4a, r), jitter(THREE, 0x2a2a2a, r)] }) });
      alongWalls(ctx, { kinds: walls, n: 2, w: 0.6, d: 0.27, build: (P, L, r) => MODELS.toolbox(P, L, r, { tint: jitter(THREE, r() < 0.5 ? 0x9a1e14 : 0x2a4a7a, r) }) });
      alongWalls(ctx, { kinds: walls, n: 3, w: 0.8, d: 0.22, build: (P, L, r) => MODELS.tins(P, L, r, { tints: rust.map((h) => jitter(THREE, h, r)) }) });
      alongWalls(ctx, { kinds: walls, n: 3, w: 0.45, d: 0.3, pad: 4, build: (P, L, r) => MODELS.tool(P, L, r, { broom: r() < 0.4 }) });
      alongWalls(ctx, { kinds: walls, n: 2, w: 0.7, d: 0.26, build: (P, L, r) => MODELS.wallHose(P, L, r, { tint: jitter(THREE, r() < 0.5 ? 0x2a4a2a : 0x8a2a1a, r) }) });
      alongWalls(ctx, { kinds: ['brick', 'bound'], n: 7, w: 0.5, d: 0.04, pad: -20, gap: 120, build: (P, L, r) => MODELS.plate(P, L, r, { rect: ['danger', 'nosmoke', 'keepclear', 'danger'][Math.floor(r() * 4)], y: 1.45 + r() * 0.3 }) });
      alongWalls(ctx, { kinds: ['brick', 'bound'], n: 3, w: 1.1, d: 0.26, gap: 200, build: (P, L, r) => MODELS.fireBuckets(P, L, r, {}) });
      alongWalls(ctx, { kinds: ['brick', 'bound'], n: 4, w: 0.45, d: 0.18, pad: 0, gap: 120, build: (P, L, r) => MODELS.junction(P, L, r, {}) });
      alongWalls(ctx, { kinds: ['brick', 'bound'], n: 2, w: 0.8, d: 0.05, pad: -20, gap: 200, build: (P, L, r) => MODELS.notice(P, L, r, {}) });
      alongWalls(ctx, { kinds: ['brick', 'bound'], n: 4, w: 0.3, d: 0.34, pad: -40, gap: 120, build: (P, L, r) => MODELS.chain(P, L, r, {}) });
      alongWalls(ctx, { kinds: ['brick', 'bound'], n: 4, w: 0.25, d: 0.2, pad: -20, gap: 160, build: (P, L, r) => MODELS.lantern(P, L, r, { color: r() < 0.3 ? [1.0, 0.2, 0.12] : [1.0, 0.72, 0.38] }) });
      // Drums only where nobody fits: corners and narrow gaps.
      alongWalls(ctx, { kinds: walls.concat(['coal', 'boxcar', 'loco']), n: 4, w: 0.62, d: 0.62, pad: 5, gap: 60, build: (P, L, r) => {
        MODELS.drum(P, L, r, { tint: jitter(THREE, rust[Math.floor(r() * rust.length)], r), z: 0.31 });
      } });
      // Low clutter: hoses and cable on the floor, track spikes by the rails.
      nearWalls(ctx, walls, 4, [0.5, 1.2], (P, L, r) => MODELS.coil(P, L, r, { tint: r() < 0.5 ? [0.95, 0.95, 0.95] : jitter(THREE, 0x2a4a2a, r), thick: 0.014 }));
      const tracks = [];
      RH.art.mirrored(arena.tracks, (t) => tracks.push(t));
      for (let i = 0; i < 9 && tracks.length; i++) {
        const t = tracks[Math.floor(r() * tracks.length)], k = 0.1 + r() * 0.8, dx = t.x2 - t.x1, dy = t.y2 - t.y1, Ld = Math.hypot(dx, dy) || 1, side = r() < 0.5 ? -1 : 1;
        const x = t.x1 + dx * k - (dy / Ld) * side * 30, y = t.y1 + dy * k + (dx / Ld) * side * 30;
        if (arena.turntable && Math.hypot(x, y) < arena.turntable.radius + 40) continue;
        if ((arena.pickups || []).some((p) => Math.hypot(p.x - x, p.y - y) < 50)) continue;
        P.frame(x, y, 0, 0);
        MODELS.bits(P, L, r, { kind: 'spike', n: 3 + Math.floor(r() * 5), r: 0.4 });
      }
      scatterDecals(ctx, [
        { name: 'oil', n: 12, size: [0.5, 1.4], alpha: 0.75 },
        { name: 'oil2', n: 8, size: [0.5, 1.2], alpha: 0.7 },
        { name: 'crack', n: 14, size: [0.6, 1.4], long: 2, alpha: 0.6 },
        { name: 'crack2', n: 10, size: [0.5, 1.1], long: 2, alpha: 0.6 },
        { name: 'wet', n: 8, size: [1.0, 2.4], alpha: 0.6 },
        { name: 'litter', n: 6, size: [0.8, 1.2], alpha: 0.8 },
      ]);
      // Rust rings where drums stood for years before someone moved them.
      nearWalls(ctx, walls, 7, [0.35, 0.7], (P, L, r, f, x, y) => P.decal(x, y, 0.66, 0.66, r() * TAU, 'ring', 0xffffff, 0.75, 0.007));
    },

    beach(ctx, world) {
      const { P, L, r, arena } = ctx, THREE = P.THREE;
      const outside = (x, y) => !ctx.inRoom(x, y);
      wallFeet(ctx, { skip: ['dune', 'ridge', 'log', 'pile', 'boat', 'fence', 'rail', 'pillar', 'header', 'sill', 'tower', 'pierdeck'], width: 0.5, sand: (x, y) => outside(x, y) });
      decorShadows(ctx, { umbrella: [1.6, 1.6, 0.5], deckchair: [1.4, 0.9], barbecue: [1.0, 1.0], bicycle: [1.8, 0.6], lobsterpots: [1.6, 1.2], bucket: [0.5, 0.5], radio: [0.6, 0.5], telescope: [0.9, 0.9] });
      const walls = ['plank', 'shack', 'brick', 'chimney'];
      const out = (x, y) => outside(x, y) && ctx.groundAt(x, y) !== null;
      alongWalls(ctx, { kinds: walls, n: 3, w: 0.75, d: 0.15, pad: -20, gap: 160, where: out, build: (P, L, r) => MODELS.buoy(P, L, r, { y: 1.35 + r() * 0.25 }) });
      alongWalls(ctx, { kinds: walls, n: 2, w: 0.6, d: 0.32, pad: 4, where: out, build: (P, L, r) => MODELS.board(P, L, r, { h: 1.8, tint: jitter(THREE, [0xf2e6c8, 0x5ab4d0, 0xe8a03a][Math.floor(r() * 3)], r), stripe: [[0.85, 0.25, 0.15], [0.1, 0.3, 0.6], [0.95, 0.95, 0.9]][Math.floor(r() * 3)] }) });
      alongWalls(ctx, { kinds: walls, n: 2, w: 0.65, d: 0.3, pad: 4, where: out, build: (P, L, r) => MODELS.deckchair(P, L, r, { tint: 0xffffff }) });
      alongWalls(ctx, { kinds: walls, n: 2, w: 0.65, d: 0.37, pad: 4, where: out, build: (P, L, r) => MODELS.cooler(P, L, r, { tint: jitter(THREE, r() < 0.5 ? 0x2a6ab0 : 0xc83a2a, r) }) });
      alongWalls(ctx, { kinds: ['shack'], n: 2, w: 0.5, d: 0.04, pad: -20, gap: 200, where: out, build: (P, L, r) => MODELS.plate(P, L, r, { rect: 'keepclear', y: 1.6 }) });
      // Wrack line along the tide mark: weed, sticks and shell grit, in clumps with gaps.
      const hw = arena.w / 2 * M;
      for (let x = -hw + 1; x < hw - 1; x += 0.9 + r() * 1.4) {
        if (r() < 0.25) { x += 2 + r() * 4; continue; }
        const z = ctx.shoreAt(x) - 4.15 - r() * 0.6 - Math.abs(Math.sin(x * 0.3)) * 0.4;
        P.decal(x / M, z / M, 1.2 + r() * 1.4, 0.45 + r() * 0.4, Math.sin(x * 0.2) * 0.2 + (r() - 0.5) * 0.3, 'weed', 0xffffff, 0.9, 0.012);
        if (r() < 0.3) { P.frame(x / M, z / M, 0, 0); MODELS.bits(P, L, r, { kind: r() < 0.6 ? 'shell' : 'pebble', n: 4 + Math.floor(r() * 6), r: 0.35 }); }
      }
      // Shells and pebbles where the sand meets rocks and pools.
      for (const o of arena.statics.filter((s) => s.kind === 'rock')) {
        for (let i = 0; i < 3; i++) {
          const a = r() * TAU, d = (o.r || 30) + 26 + r() * 30, x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d;
          if (ctx.groundAt(x, y) === null) continue;
          P.frame(x, y, 0, 0);
          MODELS.bits(P, L, r, { kind: r() < 0.5 ? 'shell' : 'pebble', n: 8 + Math.floor(r() * 10), r: 0.5 });
        }
      }
      // Towels by the umbrellas, footprints down to the water from one of them.
      let towels = 0;
      for (const d of (arena.decor || []).filter((d) => d.kind === 'umbrella')) {
        if (towels >= 2) break;
        const a = r() * TAU, x = d.x + Math.cos(a) * 50, y = d.y + Math.sin(a) * 50;
        if (!ctx.space.clear(x, y, 30) || ctx.groundAt(x, y) === null || ctx.space.touches(x, y, 30)) continue;
        P.frame(x, y, 0, 0.004);
        MODELS.towel(P, L, r, { rect: towels ? 'towelB' : 'towelA', ry: r() * TAU });
        P.decal(x, y, 1.9, 1.1, 0, 'blob', 0x000000, 0.12, 0.003);
        if (!towels) {
          const sz = ctx.shoreAt(x * M);
          for (let k = 1, z = y * M + 0.6; z < sz - 0.5 && k < 24; k++, z += 0.75) P.decal(x + Math.sin(k * 0.7) * 8, z / M, 0.42, 0.42, -Math.PI / 2 + (r() - 0.5) * 0.15, 'steps', 0xffffff, 0.55, 0.004);
        }
        towels++;
      }
      // Rope left coiled by the boats.
      for (const o of arena.statics.filter((s) => s.kind === 'boat' || s.kind === 'hull')) {
        const a = r() * TAU, x = o.x + Math.cos(a) * 70, y = o.y + Math.sin(a) * 70;
        if (!ctx.space.clear(x, y, 20) || ctx.groundAt(x, y) === null || ctx.space.touches(x, y, 20)) continue;
        P.frame(x, y, 0, 0);
        MODELS.coil(P, L, r, { rect: 'rope', tint: jitter(THREE, r() < 0.5 ? 0xd8c8a0 : 0x3a6aa8, r), r0: 0.08, r1: 0.26, turns: 6, thick: 0.016, layers: 2 });
        P.decal(x, y, 0.8, 0.8, 0, 'blob', 0x000000, 0.25, 0.003);
      }
      // Sand fence on the dunes beyond the north bound: leaning posts, rope sagging between, a few gone.
      if (world.terrain) {
        const zf = -arena.h / 2 * M - 5.5, posts = [];
        for (let x = -hw - 6; x < hw + 6; x += 2.2 + r() * 0.6) {
          if (r() < 0.12) { posts.push(null); continue; }
          const z = zf + Math.sin(x * 0.11) * 0.8 + (r() - 0.5) * 0.4, y = world.terrain(x, z);
          P.frame(x / M, z / M, 0, y - 0.05);
          MODELS.post(P, L, r, {});
          posts.push([x, y + 0.75 + (r() - 0.5) * 0.1, z]);
        }
        for (let i = 1; i < posts.length; i++) {
          const a = posts[i - 1], b = posts[i];
          if (!a || !b || r() < 0.1) continue;
          const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.18, (a[2] + b[2]) / 2];
          P.frame(0, 0, 0, 0);
          const g = L.tube([a, [(a[0] + mid[0]) / 2, (a[1] + mid[1]) / 2 - 0.05, (a[2] + mid[2]) / 2], mid, [(b[0] + mid[0]) / 2, (b[1] + mid[1]) / 2 - 0.05, (b[2] + mid[2]) / 2], b], 0.012, 16);
          P.add(g, 'rope', [0.85, 0.78, 0.62], 0, 0, 0, 0, 0, 0, 1, 1, 1, { ao: 1 });
          g.dispose();
        }
      }
    },

    base(ctx, world) {
      const { P, L, r, arena } = ctx, THREE = P.THREE;
      wallFeet(ctx, { skip: ['berm', 'bunker', 'roof', 'bastionroof', 'statue', 'wtower', 'mast', 'sandbag', 'jersey', 'bench', 'counter'], width: 0.8, sand: () => r() < 0.7 });
      decorShadows(ctx, { tirestack: [1.6, 1.6], generator: [3, 2], satdish: [2, 2], floodlight: [1.4, 1.4, 0.6], antenna: [1.2, 1.2, 0.6], radar: [3, 3, 0.6] });
      const walls = ['hesco', 'blast', 'container', 'container2', 'hall', 'barracks', 'hq', 'shelter', 'ctower', 'brick'];
      const olive = [0x4a5232, 0x56603a, 0x3e4630, 0x6a6448], sand = [0xa89a78, 0x9a8e70, 0x8e8a6e, 0xb0a07c];
      const sandT = () => sand[Math.floor(r() * 4)], oliveT = () => jitter(THREE, olive[Math.floor(r() * 4)], r);
      // Little scenes rather than lone objects: someone's ammo point, a fuel corner, the tyre bay.
      alongWalls(ctx, { name: 'ammo point', kinds: walls, n: 7, w: 2.8, d: 0.34, pad: 4, gap: 120, build: (P, L, r) => {
        const len = 1.2 + r() * 0.6, layers = 2 + (r() < 0.35 ? 1 : 0);
        MODELS.bags(P, L, r, { len, layers, tint: sandT() });
        if (r() < 0.7) MODELS.ammo(P, L, r, { n: 2, tint: oliveT(), x: (r() - 0.5) * 0.4, y: layers * 0.17 - 0.01 });
        MODELS.jerry(P, L, r, { n: 1 + Math.floor(r() * 2), x: len / 2 + 0.45, tints: [oliveT(), jitter(THREE, 0x6a6448, r)] });
        if (r() < 0.5) MODELS.ammo(P, L, r, { n: 3, tint: oliveT(), x: -len / 2 - 0.45 });
      } });
      alongWalls(ctx, { name: 'fuel corner', kinds: walls, n: 6, w: 1.6, d: 0.22, gap: 100, build: (P, L, r, f, cx, cy) => {
        MODELS.jerry(P, L, r, { n: 2 + Math.floor(r() * 2), x: -0.1, tints: [oliveT(), oliveT(), jitter(THREE, 0x8a2a1a, r)] });
        MODELS.tins(P, L, r, { x: 0.65, tints: [jitter(THREE, 0x3a3a34, r), oliveT()] });
        ctx.P.decal(cx, cy + 0, 1.4, 0.9, r() * TAU, 'oil', 0xffffff, 0.6, 0.032);
      } });
      alongWalls(ctx, { name: 'tyre bay', kinds: walls, n: 5, w: 2.4, d: 0.32, pad: 4, gap: 120, build: (P, L, r) => {
        MODELS.pallet(P, L, r, { lean: 0.16 + r() * 0.08, x: -0.5, missing: r() < 0.3 ? Math.floor(r() * 5) : -1, tint: jitter(THREE, 0xb89a70, r) });
        MODELS.tire(P, L, r, { x: 0.65 });
        if (r() < 0.5) MODELS.tire(P, L, r, { x: 0.95 });
      } });
      alongWalls(ctx, { kinds: walls, n: 4, w: 0.85, d: 0.32, pad: 4, build: (P, L, r) => MODELS.tire(P, L, r, {}) });
      alongWalls(ctx, { kinds: walls, n: 3, w: 0.62, d: 0.27, build: (P, L, r) => MODELS.bottles(P, L, r, { n: 2, tints: [jitter(THREE, 0x3a4a2a, r), jitter(THREE, 0x6a6448, r)] }) });
      alongWalls(ctx, { kinds: walls, n: 10, w: 0.5, d: 0.04, pad: -20, gap: 200, build: (P, L, r) => MODELS.plate(P, L, r, { rect: ['restricted', 'danger', 'nosmoke'][Math.floor(r() * 3)], y: 1.5 + r() * 0.3 }) });
      alongWalls(ctx, { kinds: walls, n: 6, w: 0.7, d: 0.7, pad: 5, gap: 80, build: (P, L, r) => MODELS.drum(P, L, r, { tint: oliveT(), z: 0.33 }) });
      alongWalls(ctx, { kinds: walls, n: 5, w: 0.45, d: 0.42, pad: 5, gap: 60, build: (P, L, r) => MODELS.cone(P, L, r, { z: 0.2 }) });
      // Stores beyond the fence: drums, tyre stacks, pallets, cable drums, a sandbag wall.
      const hx = arena.w / 2, hy = arena.h / 2;
      for (let i = 0; i < 22; i++) {
        const side = Math.floor(r() * 4), t = r() - 0.5, off = 260 + r() * 340;
        const x = side < 2 ? t * (arena.w - 400) : (side === 2 ? -hx - off : hx + off);
        const y = side < 2 ? (side === 0 ? -hy - off : hy + off) : t * (arena.h - 400);
        const a = side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? -Math.PI / 2 : Math.PI / 2;
        const gy = world.terrain ? world.terrain(x * M, y * M) : 0;
        P.frame(x, y, a + (r() - 0.5) * 0.6, gy);
        const kind = i % 5;
        if (kind === 0) for (let k = 0; k < 4 + Math.floor(r() * 4); k++) MODELS.drum(P, L, r, { tint: jitter(THREE, olive[Math.floor(r() * 4)], r), x: (k % 4) * 0.62 - 0.9 + (r() - 0.5) * 0.06, z: Math.floor(k / 4) * 0.62 + (r() - 0.5) * 0.06 });
        else if (kind === 1) for (let k = 0; k < 3; k++) MODELS.tire(P, L, r, { stack: 2 + Math.floor(r() * 4), x: k * 0.72 - 0.72, z: (r() - 0.5) * 0.3 });
        else if (kind === 2) for (let k = 0; k < 2 + Math.floor(r() * 5); k++) MODELS.pallet(P, L, r, { lean: null, y: k * 0.145, ry: (r() - 0.5) * 0.15 });
        else if (kind === 3) { MODELS.reel(P, L, r, { ry: r() * 3 }); MODELS.reel(P, L, r, { x: 1.3, flat: true, z: 0.2 }); }
        else MODELS.bags(P, L, r, { len: 2.4 + r() * 2, layers: 3, tint: sand[Math.floor(r() * 4)] });
        P.decal(x, y, 4, 3, a, 'blob', 0x000000, 0.35, gy + 0.02);
      }
      // The open ground is not one even sand: broad darker and paler patches, and vehicle tracks
      // wandering off the roads where tanks and trucks have cut across.
      const bare = (x, y) => !onFloorB(x, y) && !ctx.space.touches(x, y, 60);
      const onFloorB = ctx.onFloor;
      for (let i = 0; i < 160; i++) {
        const x = (r() - 0.5) * (arena.w - 200), y = (r() - 0.5) * (arena.h - 200);
        if (!bare(x, y)) continue;
        const s = 3 + r() * 11, dark = r() < 0.6;
        P.decal(x, y, s * (1 + r()), s, r() * TAU, r() < 0.5 ? 'wet' : 'soot', dark ? 0x5a4630 : 0xe8d8b0, dark ? 0.16 + r() * 0.1 : 0.12 + r() * 0.08, 0.026 + i * 0.00002);
      }
      const starts = (arena.vehicles || []).filter((v) => v.kind === 'tank' || v.kind === 'launcher').map((v) => [v.x, v.y, v.a]);
      for (let i = 0; i < 14; i++) starts.push([(r() - 0.5) * (arena.w - 800), (r() - 0.5) * (arena.h - 800), r() * TAU]);
      for (const [sx0, sy0, a0] of starts) {
        for (const dir of [0, Math.PI]) {
          let x = sx0, y = sy0, h = a0 + dir + (r() - 0.5) * 0.3, turn = (r() - 0.5) * 0.04;
          const n = 20 + Math.floor(r() * 40);
          for (let k = 0; k < n; k++) {
            x += Math.cos(h) * 64; y += Math.sin(h) * 64;
            h += turn + (r() - 0.5) * 0.06;
            if (r() < 0.05) turn = (r() - 0.5) * 0.06;
            if (Math.abs(x) > arena.w / 2 - 100 || Math.abs(y) > arena.h / 2 - 100 || ctx.space.touches(x, y, 50)) break;
            if (onFloorB(x, y)) continue;
            P.decal(x, y, 1.7, 2.4, h, 'tread', 0xffffff, 0.32 + r() * 0.1, 0.028);
          }
        }
      }
      // Oil under every parked machine, cracks and stains on the concrete, tracks on the dirt.
      for (const v of arena.vehicles || []) {
        const s = v.kind === 'jet' ? [5, 3] : v.kind === 'drone' ? [1, 1] : [3.4, 2.2];
        P.decal(v.x, v.y, s[0], s[1], v.a, 'oil2', 0xffffff, 0.55, 0.03);
      }
      const onFloor = ctx.onFloor;
      scatterDecals(ctx, [
        { name: 'oil', n: 60, size: [0.6, 1.8], alpha: 0.6, where: onFloor },
        { name: 'oil2', n: 30, size: [0.6, 1.6], alpha: 0.55, where: onFloor },
        { name: 'crack', n: 80, size: [0.8, 2.2], long: 2, alpha: 0.5, where: onFloor },
        { name: 'crack2', n: 50, size: [0.8, 1.8], long: 2, alpha: 0.5, where: onFloor },
        { name: 'soot', n: 10, size: [1.5, 3.5], alpha: 0.35, where: onFloor },
      ]);
    },
  };

  // The cinema: grime along every wall foot, stains, damp, cracks in the lino and litter blown about.
  THEMES.cinema = function (ctx, world) {
    wallFeet(ctx, { bounds: true, skip: ['tier', 'step', 'stage', 'seats', 'deck', 'parapet', 'ledge', 'rubble'], width: 0.6 });
    const inside = (x, y) => ctx.onFloor(x, y) && !(world.floorAt && world.floorAt(x, y) > 0);
    scatterDecals(ctx, [
      { name: 'wet', n: 40, size: [0.8, 2.4], alpha: 0.5, where: inside },
      { name: 'oil2', n: 30, size: [0.6, 1.6], alpha: 0.4, where: inside },
      { name: 'crack', n: 50, size: [0.8, 2.0], long: 2, alpha: 0.45, where: inside },
      { name: 'litter', n: 70, size: [0.5, 1.2], alpha: 0.75, where: inside },
      { name: 'soot', n: 14, size: [1.2, 3.0], alpha: 0.3, where: inside },
    ]);
  };

  function dress(theme, world) {
    if (!THEMES[theme] || !world || !world.scene) return null;
    const t0 = performance.now();
    const THREE = world.THREE, arena = world.arena;
    const mats = materials(THREE);
    if (!QUAD) { QUAD = new THREE.PlaneGeometry(1, 1); QUAD.rotateX(-Math.PI / 2); }
    const P = makePacker(THREE);
    P.THREE = THREE;
    const space = makeSpace(arena);
    // Floor height under a sim point, or null where props should not go (the sea).
    const rooms = [];
    if (theme === 'beach') for (const rm of (world.data && world.data.rooms) || []) { rooms.push([rm.x0, rm.x1, rm.y0, rm.y1]); rooms.push([-rm.x1, -rm.x0, rm.y0, rm.y1]); }
    const inRoom = (x, y) => rooms.some(([x0, x1, y0, y1]) => x > x0 && x < x1 && y > y0 && y < y1);
    const shore = world.shore || 1e9;
    const shoreAt = (x) => shore + 0.5 * Math.sin(x * 0.21 + 1.3) + 0.35 * Math.sin(x * 0.53);
    const floors = [];
    RH.art.mirrored(arena.floors, (f) => floors.push(f));
    const onFloor = (x, y) => floors.some((f) => {
      const a = -(f.a || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = x - f.x, dy = y - f.y;
      return Math.abs(dx * c - dy * s) < f.w / 2 - 10 && Math.abs(dx * s + dy * c) < f.h / 2 - 10;
    });
    const groundAt = theme === 'beach'
      ? (x, y) => (y * M > shoreAt(x * M) - 4.3 ? null : inRoom(x, y) ? 0.026 : 0.004)
      : theme === 'base' ? (x, y) => (Math.abs(x) > arena.w / 2 + 60 || Math.abs(y) > arena.h / 2 + 60 ? (world.terrain ? world.terrain(x * M, y * M) + 0.02 : 0.02) : 0.03)
        : theme === 'cinema' ? (x, y) => (world.floorAt ? world.floorAt(x, y) * M : 0) + 0.006
        : () => 0.006;
    const ctx = {
      arena, P, L: library(THREE, world.kit), space, placed: [], extra: [], log: [], mats, r: RH.rng(theme.length * 4099 + 17),
      aoStrength: theme === 'roundhouse' ? 0.62 : 0.5, groundAt, inRoom, shoreAt, onFloor,
    };
    THEMES[theme](ctx, world);
    const meshes = P.build(world.scene, mats);
    const info = { theme, meshes: meshes.length + ctx.extra.filter((o) => o.isMesh).length, ms: Math.round(performance.now() - t0), paintMs: mats.ms, list: ctx.log };
    world.propsInfo = info;
    return info;
  }

  RH.props = { dress, makeSpace, THEMES, MODELS };
})(globalThis.RH = globalThis.RH || {});
