// What the cinema's boss looks like outside the film (src/tide.js runs it): the cloth of the screen bulging,
// weeping and tearing, the ferry coming through and falling on her nose, the sea behind the hole, the heavy
// pour over the sill, the breakers that run up the stalls and the flood that fills the house room by room.
// Every picture is worked out from the match clock each frame, so a restart, a late guest or a long frame shows
// the right state; only spray, dust and rings are thrown as they happen.
// The water is one family of shaders (WET below): the same ripple texture, lamps, sky tones and a true mirror
// image of the picture on the screen, so fall, wave and flood read as one body of water.
(function (RH) {
  'use strict';

  const M = 1 / 40, TAU = Math.PI * 2, G = 392;
  const SY = -281.5;            // the plane of the screen (sim y)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  // ---- The hole ------------------------------------------------------------------------------------
  // Its outline drawn by hand: how far the cloth is torn from (0, 205), every 11.25 degrees from east over the
  // top. It runs off the bottom of the cloth, so the sill is open along the middle.
  const HOLE = [236, 214, 242, 205, 226, 188, 202, 168, 181, 160, 196, 178, 231, 209, 251, 222, 244, 218, 246, 224, 236, 206, 190, 176, 170, 178, 192, 214, 232, 216, 240, 221];
  const HZ = 205, SILL = 178;
  const holeR = (a) => {
    const f = (((a % TAU) + TAU) % TAU) / TAU * 32, i = Math.floor(f);
    return lerp(HOLE[i % 32], HOLE[(i + 1) % 32], f - i) + 5 * Math.sin(a * 23 + 1) + 3 * Math.sin(a * 57);
  };
  // Long rips that run on up and down the weave: [x, height at the hole, height at the tip, half width].
  const RIPS = [[-150, 330, 391, 11], [38, 355, 391, 8], [206, 280, 376, 10], [-176, 150, 71, 12], [172, 122, 71, 14], [118, 345, 390, 6]];
  // Under 1 inside the hole, over 1 on the cloth that is left.
  function holeF(x, z) {
    let f = Math.hypot(x, z - HZ) / holeR(Math.atan2(z - HZ, x));
    for (const [X, z0, z1, w] of RIPS) {
      const u = (z - z0) / (z1 - z0);
      if (u < -0.35 || u >= 1) continue;
      f = Math.min(f, Math.abs(x - X - 6 * Math.sin(z * 0.05 + X)) / (w * (1 - Math.max(0, u)) + 0.5));
    }
    return f;
  }

  // The lines the cloth tears along, from the stem to the edge of the hole: degrees, wander, how late each one
  // starts. Before the breach they are splits that light and water come through; after it, what lies between
  // two of them is one petal of cloth, thrown open.
  const TEARS = [[22, 0.1, 0.5], [54, -0.12, 0.3], [91, 0.05, 0], [127, 0.13, 0.35], [158, -0.1, 0.55], [187, 0.08, 0.7], [216, -0.12, 0.4], [243, 0.1, 0.25], [269, -0.04, 0.05], [297, 0.11, 0.2], [325, -0.1, 0.45], [353, 0.09, 0.65]];
  const tearAt = (k, r) => { const T = TEARS[k]; return T[0] * Math.PI / 180 + T[1] * Math.sin(r * 0.021 + k * 1.7) + 0.018 * Math.sin(r * 0.083 + k * 4.1) + 0.004 * Math.sin(r * 0.31 + k); };

  // How far the stem is pressing the cloth out into the house (metres) at a point of the screen.
  function bulge(x, z, t, k) {
    const X = x * M;
    const pin = sstep(0, 70, 430 - Math.abs(x)) * sstep(68, 130, z) * sstep(0, 60, 392 - z);
    const beat = 1 + 0.24 * Math.pow(Math.abs(Math.sin(t * 1.9)), 8);
    const dome = 0.55 * Math.exp(-(X * X) / 13 - ((z - 210) * (z - 210)) / 9500);
    const w = 0.3 + 0.75 * clamp01((z - 80) / 260);
    const stem = 0.8 * k * Math.exp(-(X * X) / (w * w)) * (1 - sstep(260, 375, z));
    const shiver = 0.03 * Math.sin(t * 17 + x * 0.05) * Math.sin(t * 11 + z * 0.07) + 0.02 * Math.sin(t * 29 - x * 0.09);
    return pin * k * ((dome + stem) * beat + shiver);
  }

  // ---- Textures made here ---------------------------------------------------------------------------
  function halfTex(THREE, src, w, h) {
    const a = new Uint16Array(src.length);
    for (let i = 0; i < src.length; i++) a[i] = THREE.DataUtils.toHalfFloat(src[i]);
    const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }

  // Tiling water: slope in r and g (0.5 is flat), height in b, a lace of foam (bright along its strings) in a.
  function ripTex(THREE) {
    const N = 256, r = RH.rng(4242);
    const lattice = (n) => {
      const a = new Float32Array(n * n);
      for (let i = 0; i < a.length; i++) a[i] = r();
      return (x, y) => {
        const fx = x * n, fy = y * n, i = Math.floor(fx), j = Math.floor(fy);
        let u = fx - i, v = fy - j;
        u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const i0 = i % n, i1 = (i + 1) % n, j0 = (j % n) * n, j1 = ((j + 1) % n) * n;
        return lerp(lerp(a[j0 + i0], a[j0 + i1], u), lerp(a[j1 + i0], a[j1 + i1], u), v);
      };
    };
    const oct = [[5, 0.42, 0], [9, 0.28, 1], [17, 0.17, 1], [33, 0.09, 0], [61, 0.045, 0]].map(([n, a, ridge]) => ({ f: lattice(n), a, ridge }));
    const ht = new Float32Array(N * N);
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let h = 0;
      for (const o of oct) { const v = o.f(i / N, j / N); h += o.a * (o.ridge ? 1 - Math.abs(2 * v - 1) : v); }
      ht[j * N + i] = h;
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
    // Foam: the borders between round cells, broken up by the finest noise.
    const C = 13, px = new Float32Array(C * C), py = new Float32Array(C * C);
    for (let i = 0; i < C * C; i++) { px[i] = 0.1 + 0.8 * r(); py[i] = 0.1 + 0.8 * r(); }
    const fine = lattice(48), data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const at = (x, y) => (ht[((y + N) % N) * N + ((x + N) % N)] - lo) / (hi - lo);
      const cx = i / N * C, cy = j / N * C, ci = Math.floor(cx), cj = Math.floor(cy);
      let d1 = 9, d2 = 9;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const k = ((cj + b + C) % C) * C + ((ci + a + C) % C);
        const d = Math.hypot(ci + a + px[k] - cx, cj + b + py[k] - cy);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const f = fine(i / N, j / N), k = (j * N + i) * 4;
      data[k] = clamp01(0.5 + (at(i - 1, j) - at(i + 1, j)) * 5) * 255;
      data[k + 1] = clamp01(0.5 + (at(i, j - 1) - at(i, j + 1)) * 5) * 255;
      data[k + 2] = at(i, j) * 255;
      data[k + 3] = clamp01((1 - sstep(0, 0.42, d2 - d1)) * 0.68 + f * 0.4 - 0.04) * 255;
    }
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }

  // The splits before the breach, as distances, so they can open as smoothly as she pushes. r how far a spot of
  // the cloth lies from the nearest tear line, g how far along that line it is (0 the stem, 1 the edge of the
  // hole), b how late that line starts, a which one it is.
  function crackTex(THREE) {
    const w = 512, h = 192, f = new Float32Array(w * h * 4), order = TEARS.map((_, k) => k).sort((p, q) => TEARS[p][2] - TEARS[q][2]);
    for (let j = 0, q = 0; j < h; j++) for (let i = 0; i < w; i++, q += 4) {
      const x = 430 - (i + 0.5) / w * 860, z = 70 + (j + 0.5) / h * 322 - HZ, r = Math.hypot(x, z), a = Math.atan2(z, x), R = holeR(a);
      let best = 99, at = 0, held = false;
      for (const k of order) {
        const d = a - tearAt(k, r), o = Math.abs(d - TAU * Math.round(d / TAU)), n = TEARS[k][2] < 0.1 ? r * Math.sin(Math.min(o, Math.PI / 2)) : o * Math.max(r, 5);
        // The stem's own split wins over the others near it, or they would pinch it shut in the middle.
        const own = TEARS[k][2] < 0.1 && n < 24 * Math.sqrt(Math.max(0, 1 - r / R));
        if (own ? !held || n < best : !held && n < best) { best = n; at = k; }
        if (own) held = true;
      }
      f[q] = best; f[q + 1] = r / R; f[q + 2] = TEARS[at][2]; f[q + 3] = at;
    }
    return halfTex(THREE, f, w, h);
  }

  // Which way the water runs: the distance every spot lies from the foot of the screen along the open floor
  // (through the doors, round the counters), and the direction in which that distance grows.
  function bakeFlow(THREE, arena) {
    const C = 20, cols = Math.ceil(arena.w / C), rows = Math.ceil(arena.h / C), n = cols * rows, FAR = 6000;
    const ox = arena.w / 2, oy = arena.h / 2;
    const cx = (i) => -ox + (i + 0.5) * C, cy = (j) => -oy + (j + 0.5) * C;
    const solid = new Uint8Array(n), floor = new Float32Array(n);
    for (const o of arena.statics) {
      if (!o.move || o.bound) continue;
      const wall = o.walk ? !(o.base > 0) && o.height > 120 : !(o.base >= (RH.BODY || 74)) && o.kind !== 'seats';
      const ground = o.walk && !(o.base > 0);
      if (!wall && !ground) continue;
      const b = o.bbox;
      const i0 = clamp(Math.floor((b[0] - 6 + ox) / C), 0, cols - 1), i1 = clamp(Math.floor((b[2] + 6 + ox) / C), 0, cols - 1);
      const j0 = clamp(Math.floor((b[1] - 6 + oy) / C), 0, rows - 1), j1 = clamp(Math.floor((b[3] + 6 + oy) / C), 0, rows - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * cols + i, x = cx(i), y = cy(j);
        if (wall && RH.circleTouches(x, y, 6, o)) solid[k] = 1;
        if (ground && o.height > floor[k] && (o.circle ? RH.hypot(x - o.x, y - o.y) < o.r : RH.pointInPts(x, y, o.pts))) floor[k] = o.height;
      }
    }
    const D = new Float32Array(n).fill(FAR);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (!solid[j * cols + i] && Math.abs(cx(i)) < 180 && cy(j) > -300 && cy(j) < -280) D[j * cols + i] = 0;
    const open = (i, j) => i >= 0 && j >= 0 && i < cols && j < rows && !solid[j * cols + i];
    const relax = (i, j) => {
      const k = j * cols + i;
      if (solid[k]) return false;
      let best = D[k];
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if ((!a && !b) || !open(i + a, j + b)) continue;
        // No cutting across the corner of a wall.
        if (a && b && (!open(i + a, j) || !open(i, j + b))) continue;
        const d = D[(j + b) * cols + i + a] + (a && b ? C * 1.4142 : C);
        if (d < best - 0.01) best = d;
      }
      if (best >= D[k]) return false;
      D[k] = best;
      return true;
    };
    for (let pass = 0, moved = true; moved && pass < 60; pass++) {
      moved = false;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (relax(i, j)) moved = true;
      for (let j = rows - 1; j >= 0; j--) for (let i = cols - 1; i >= 0; i--) if (relax(i, j)) moved = true;
    }
    // Rounded off, so the stream bends instead of turning in eighths.
    let S = D.slice();
    for (let pass = 0; pass < 3; pass++) {
      const next = S.slice();
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        if (solid[k] || D[k] >= FAR) continue;
        let s = S[k] * 2, w = 2;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (open(i + a, j + b)) { s += S[k + b * cols + a]; w++; }
        next[k] = s / w;
      }
      S = next;
    }
    const dx = new Float32Array(n), dy = new Float32Array(n);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (solid[k] || D[k] >= FAR) continue;
      const v = (a, b) => (open(i + a, j + b) ? S[k + b * cols + a] : S[k]);
      const gx = v(1, 0) - v(-1, 0), gy = v(0, 1) - v(0, -1), l = Math.hypot(gx, gy);
      if (l > 0.5) { dx[k] = gx / l; dy[k] = gy / l; }
    }
    // Walls take over what is beside them, so nothing leaks into the picture where the map is blended.
    const X = dx.slice(), Y = dy.slice(), known = new Uint8Array(n);
    for (let k = 0; k < n; k++) known[k] = !solid[k] && D[k] < FAR ? 1 : 0;
    for (let pass = 0; pass < 4; pass++) {
      const was = known.slice();
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        if (was[k] || !solid[k]) continue;
        let s = 0, sx = 0, sy = 0, w = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const ii = i + a, jj = j + b, q = jj * cols + ii;
          if (ii < 0 || jj < 0 || ii >= cols || jj >= rows || !was[q]) continue;
          s += S[q]; sx += X[q]; sy += Y[q]; w++;
        }
        if (w) { S[k] = s / w; X[k] = sx / w; Y[k] = sy / w; known[k] = 1; }
      }
    }
    const px = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) { px[k * 4] = X[k]; px[k * 4 + 1] = Y[k]; px[k * 4 + 2] = S[k]; px[k * 4 + 3] = solid[k]; }
    return {
      tex: halfTex(THREE, px, cols, rows), D: S, dx, dy, solid, floor, cols, rows,
      at: (x, y) => clamp(Math.floor((y + oy) / C), 0, rows - 1) * cols + clamp(Math.floor((x + ox) / C), 0, cols - 1),
    };
  }

  // ---- Shaders ---------------------------------------------------------------------------------------
  const FOG_V = '\n#include <fog_vertex>\n';
  const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n';
  const HEAD_V = '#include <common>\n#include <fog_pars_vertex>\n';
  const HEAD_F = '#include <common>\n#include <fog_pars_fragment>\n';

  // The shape of the surface, shared by the flood, the rings on it and the eye that looks through it (and by
  // swell() below in plain numbers). s: sim x, y. Result in sim units above the level.
  const SWELL = `
uniform float uT;
uniform float uLevel;
uniform vec3 uSwell;
uniform highp sampler2D tFlow;
uniform vec4 uMap;
vec4 flowAt(vec2 s) { return texture2D(tFlow, (s + uMap.xy) * uMap.zw); }
float swell(vec2 s, float D) {
  float nearK = exp(-D / 330.0);
  float w = 0.5 * sin(s.x * 0.021 + uT * 1.1) * sin(s.y * 0.017 - uT * 0.9)
    + 0.3 * sin(s.x * 0.034 + s.y * 0.045 - uT * 1.7) + 0.2 * sin(s.y * 0.038 - s.x * 0.061 - uT * 2.3);
  float r = sin(s.y * 0.055 + uT * 5.1 + sin(s.x * 0.03) * 2.0) * sin(s.x * 0.047 - uT * 1.3);
  return w * uSwell.x + nearK * (r * uSwell.z - uSwell.y);
}
`;

  // How anything wet is lit. Metres, three.js axes.
  const WET = `
uniform sampler2D tRip;
uniform sampler2D tFilm;
uniform vec4 uFilmK;
uniform vec3 uTint;
uniform vec3 uAmb;
uniform vec3 uLP[5];
uniform vec3 uLC[5];
uniform vec4 uLB[5];
void lamps(vec3 p, vec3 n, vec3 v, float gloss, out vec3 dif, out vec3 spc) {
  dif = uAmb;
  spc = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    vec4 b = uLB[i];
    if (p.x < b.x || p.x > b.z || p.z < b.y || p.z > b.w) continue;
    vec3 l = uLP[i] - p;
    float d2 = dot(l, l) + 0.3;
    l *= inversesqrt(d2);
    vec3 c = uLC[i] / d2;
    dif += c * (0.25 + 0.75 * max(dot(n, l), 0.0)) * RECIPROCAL_PI;
    vec3 h = normalize(l + v);
    spc += c * pow(max(dot(n, h), 0.0), gloss) * gloss * 0.035;
  }
  spc = min(spc, vec3(9.0));
}
// The hall seen in the water: dim gilt walls, a paler ceiling, and the picture itself, mirrored where the
// ray really meets the screen (the ship stands in its way once she is in).
vec3 mirrored(vec3 p, vec3 r) {
  vec3 e = mix(vec3(0.1, 0.07, 0.055), vec3(0.26, 0.26, 0.29), smoothstep(0.0, 0.85, r.y)) * (0.12 + uAmb * 1.4);
  if (r.z > 0.02 && p.z < ${(SY * M).toFixed(4)} && abs(p.x) < 15.7) {
    vec3 q = p + r * ((${(SY * M).toFixed(4)} - p.z) / r.z);
    vec2 uv = vec2((10.75 - q.x) / 21.5, (q.y - 1.75) / 8.05);
    vec2 m = smoothstep(vec2(-0.02), vec2(0.03), uv) * (1.0 - smoothstep(vec2(0.97), vec2(1.02), uv));
    float sk = (-11.2 - p.z) / r.z;
    vec3 h = p + r * sk;
    float hull = sk > 0.0 ? uFilmK.y * (1.0 - smoothstep(1.9, 2.5, abs(h.x))) * smoothstep(3.6, 4.6, h.y) : 0.0;
    e = mix(e, texture2D(tFilm, clamp(uv, 0.0, 1.0)).rgb * uFilmK.x, m.x * m.y * (1.0 - 0.85 * hull));
  }
  return e;
}
float fresnel(float c) { float k = 1.0 - clamp(c, 0.0, 1.0); return 0.02 + 0.98 * k * k * k * k * k; }
`;

  // ---- The flood
  const FLOOD_V = HEAD_V + SWELL + `
varying vec3 vW;
void main() {
  vec2 s = position.xz * 40.0;
  float D = flowAt(s).b;
  vW = vec3(position.x, (uLevel + swell(s, D)) / 40.0, position.z);
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';
  const FLOOD_F = HEAD_F + SWELL + WET + `
uniform sampler2D tAge;
uniform vec3 uRun;
varying vec3 vW;
void main() {
  vec2 s = vW.xz * 40.0;
  vec4 age = texture2D(tAge, (s + uMap.xy) * uMap.zw);
  vec4 fl = flowAt(s);
  float depth = vW.y * 40.0 - age.b * 255.0;
  if (depth <= 0.0) discard;
  // The first sheet: a ragged tongue feeling its way over the carpet.
  float ragged = texture2D(tRip, s / 420.0).b * 0.7 + texture2D(tRip, s / 97.0).b * 0.3;
  float run = uRun.z - fl.b + (ragged - 0.5) * 190.0;
  if (run < 0.0) discard;
  float lead = 1.0 - smoothstep(0.0, 150.0, run);
  depth *= smoothstep(0.0, 70.0, run);
  float nearK = exp(-fl.b / 700.0);
  vec2 vel = fl.xy * (uRun.x + uRun.y * nearK + 60.0 * lead);
  // Two copies of the ripples carried down the stream, each let go and picked up again out of sight.
  float ph = uT * 0.42, p0 = fract(ph), p1 = fract(ph + 0.5), w = abs(p0 * 2.0 - 1.0);
  vec2 s0 = s - vel * ((p0 - 0.5) * 2.38), s1 = s - vel * ((p1 - 0.5) * 2.38) + 61.0;
  vec4 big = mix(texture2D(tRip, s0 / 171.0), texture2D(tRip, s1 / 171.0), w);
  vec4 fine = mix(texture2D(tRip, s0.yx / 53.0 + 0.3), texture2D(tRip, s1.yx / 53.0 + 0.3), w);
  vec2 slow = texture2D(tRip, s / 510.0 + vec2(uT * 0.011, -uT * 0.008)).rg - 0.5;
  float calm = smoothstep(0.0, 9.0, depth);
  vec2 g = ((big.rg - 0.5) * (0.42 + 0.85 * nearK) + (fine.gr - 0.5) * (0.2 + 0.45 * nearK) + slow * 0.4) * (0.3 + 0.7 * calm);
  vec3 up = normalize(vec3(g.x, 1.0, g.y));
  vec3 v = normalize(cameraPosition - vW);
  vec3 dif, spc;
  lamps(vW, up, v, 190.0, dif, spc);
  vec3 col;
  float a;
  if (gl_FrontFacing) {
    float c = max(dot(up, v), 0.0);
    float f = fresnel(c);
    vec3 r = reflect(-v, up);
    r.y = abs(r.y);
    float path = depth / 40.0 / max(0.3, v.y);
    float through = exp(-path * 1.55);
    // Bottle green near the floor, black where it is deep; silt stirred up by the fall.
    vec3 murk = mix(vec3(0.075, 0.105, 0.085), vec3(0.011, 0.034, 0.033), 1.0 - exp(-depth / 26.0));
    murk += vec3(0.05, 0.075, 0.066) * nearK * uSwell.z * 0.15;
    vec3 wet = murk * dif * (1.0 - through) + mirrored(vW, r) * f + spc * (0.25 + f);
    // Light drawn together on the floor by the ripples.
    float net = 1.0 - abs(big.b - fine.b) * 4.0;
    wet += dif * vec3(0.2, 0.25, 0.21) * pow(clamp(net, 0.0, 1.0), 4.0) * through * calm;
    a = clamp(max(1.0 - through * (1.0 - f), max(wet.r, max(wet.g, wet.b))), 0.05, 1.0);
    col = wet / a;
    // Foam: along whatever it laps against, at the tongue, under the fall, and rags of it carried off.
    float lap = sin(uT * 1.4 + (s.x + s.y) * 0.031) * 0.5 + 0.5;
    float shore = 1.0 - smoothstep(0.4, 2.2 + 2.0 * lap, depth);
    float wall = smoothstep(0.24, 0.6, age.r + 0.12 * lap);
    float fall = (1.0 - smoothstep(60.0, 460.0, fl.b)) * clamp(uSwell.z * 0.3, 0.0, 1.0);
    float rags = smoothstep(0.52, 0.8, texture2D(tRip, (s - vec2(uT * 4.0, uT * -3.0)) / 640.0).b) * (0.18 + 0.42 * nearK);
    float fm = clamp(0.5 * shore * (1.0 - 0.6 * lead) + 0.44 * wall + 0.95 * lead + 0.85 * fall + rags, 0.0, 1.0);
    float lace = big.a * 0.62 + fine.a * 0.38;
    float foam = smoothstep(0.98 - fm, 1.2 - fm, lace);
    col = mix(col, vec3(0.5, 0.55, 0.52) * dif * (0.75 + 0.5 * fine.b) + spc * 0.03, foam * 0.92);
    a = mix(a, 0.95, foam);
    // Years of dust and tar float in the still corners.
    float still = 1.0 - smoothstep(0.02, 0.3, nearK);
    float scum = smoothstep(0.56, 0.72, texture2D(tRip, (s + vec2(uT * 1.5, uT)) / 760.0 + 0.6).b) * still * smoothstep(0.35, 0.6, fine.a + 0.2);
    col = mix(col, vec3(0.085, 0.072, 0.05) * dif * (0.6 + big.b), scum * 0.6);
    a = mix(a, 0.93, scum * 0.6) * smoothstep(0.0, 0.7, depth);
  } else {
    // From below: a bright window straight up, and round it the underside like a sheet of rolled silver.
    float c = clamp(dot(-up, v), 0.0, 1.0);
    float s2 = 1.77 * (1.0 - c * c);
    float win = 1.0 - smoothstep(0.72, 1.08, s2);
    vec3 air = vec3(0.1, 0.15, 0.14) * (0.35 + dif) + uTint * uFilmK.x * 0.12;
    float silver = pow(clamp(0.5 + (big.b - 0.5) * 1.6 + (fine.b - 0.5), 0.0, 1.0), 5.0);
    vec3 dark = vec3(0.012, 0.035, 0.031) * (0.4 + dif) + silver * vec3(0.12, 0.17, 0.16) * dif;
    col = mix(dark, air + silver * 0.25 * dif, win);
    float rim = smoothstep(0.7, 0.95, s2) * (1.0 - smoothstep(0.95, 1.2, s2));
    col += rim * vec3(0.1, 0.14, 0.13) * dif;
    a = mix(0.95, 0.6, win);
  }
  if (a < 0.02) discard;
  gl_FragColor = vec4(col, a);` + TAIL + '}';

  // ---- The fall out of the hole: a sheet laid along a path worked out in pourPath()
  const CAT = `
vec4 cat4(vec4 a, vec4 b, vec4 c, vec4 d, float u) {
  return 0.5 * (2.0 * b + (c - a) * u + (2.0 * a - 5.0 * b + 4.0 * c - d) * u * u + (3.0 * b - a - 3.0 * c + d) * u * u * u);
}
`;
  const POUR_V = HEAD_V + SWELL + CAT + `
uniform vec4 uP[32];
uniform vec4 uPour;
uniform sampler2D tRip;
varying vec3 vW;
varying vec3 vN;
varying vec4 vQ;
varying float vS;
vec4 path(float p) {
  float f = clamp(p, 0.0, 1.0) * 31.0;
  int k = int(min(floor(f), 30.0));
  return cat4(uP[max(k - 1, 0)], uP[k], uP[k + 1], uP[min(k + 2, 31)], f - float(k));
}
// x, height and distance from the screen, sim units.
vec3 sheet(float s, float p, out vec4 q) {
  q = path(p);
  float x = s * (uPour.y + q.x * 0.72) + 7.0 * sin(q.x * 0.06 + s * 9.0);
  float edge = smoothstep(0.0, 0.3, 1.0 - abs(s));
  float base = mix(max(70.0, uLevel), q.x < 98.5 ? max(30.0, uLevel) : uLevel, smoothstep(0.0, 22.0, q.x)) - 1.0;
  float n = texture2D(tRip, vec2(x / 230.0, (q.w - uT) * 0.45)).b + 0.5 * texture2D(tRip, vec2(x / 83.0 + 0.3, (q.w - uT) * 0.95)).b - 0.75;
  float z = mix(base, q.y + n * (3.0 + 15.0 * uPour.x) * smoothstep(0.0, 0.08, p), edge);
  return vec3(x, z - 6.0 * smoothstep(0.86, 1.0, p), q.x);
}
void main() {
  vec4 q, q2;
  vec3 a = sheet(position.x, position.y, q);
  float e = position.y > 0.5 ? -0.012 : 0.012, d = position.x > 0.0 ? -0.02 : 0.02;
  vec3 b = (sheet(position.x + d, position.y, q2) - a) / d;
  vec3 c = (sheet(position.x, position.y + e, q2) - a) / e;
  vN = normalize(cross(vec3(b.x, b.y, -b.z), vec3(c.x, c.y, -c.z)));
  vW = vec3(a.x, a.y, ${SY.toFixed(1)} - a.z) / 40.0;
  vQ = q;
  vS = position.x;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';
  const POUR_F = HEAD_F + WET + `
uniform float uT;
uniform vec4 uPour;
varying vec3 vW;
varying vec3 vN;
varying vec4 vQ;
varying float vS;
void main() {
  float x = vW.x * 40.0, run = vQ.w - uT;
  vec4 a = texture2D(tRip, vec2(x / 150.0, run * 0.75));
  vec4 b = texture2D(tRip, vec2(x / 47.0 + 0.4, run * 1.3));
  vec4 c = texture2D(tRip, vec2(x / 21.0 + 0.7, run * 0.6));
  vec3 v = normalize(cameraPosition - vW);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  n = normalize(n + vec3((a.r + b.r - 1.0) * 0.9 + (c.r - 0.5) * 0.5, (a.g + b.g - 1.0) * 0.35, (a.g + b.g - 1.0) * 0.35));
  vec3 dif, spc;
  lamps(vW, n, v, 90.0, dif, spc);
  float f = fresnel(dot(n, v));
  // Glassy where it bends over the sill with the sea's light coming through it, white where it breaks.
  vec3 glass = vec3(0.016, 0.05, 0.046) * dif + uTint * uFilmK.x * vec3(0.1, 0.3, 0.25) * exp(-vQ.x / 42.0) * (0.5 + a.b);
  vec3 col = glass + mirrored(vW, reflect(-v, n)) * f + spc * (0.12 + f);
  float edge = smoothstep(0.62, 1.0, abs(vS));
  float fm = clamp(vQ.z * 0.75 + 0.5 * edge + 0.25 * uPour.x * a.b, 0.0, 1.0);
  float lace = a.a * 0.3 + b.a * 0.3 + c.b * 0.4;
  float foam = smoothstep(0.86 - fm, 1.2 - fm, lace);
  col = mix(col, vec3(0.56, 0.61, 0.59) * dif * (0.7 + 0.5 * c.b) + uTint * uFilmK.x * 0.05, foam);
  float al = mix(0.86, 0.97, foam) * uPour.z;
  al *= 1.0 - smoothstep(0.86, 1.0, abs(vS) + 0.16 * (b.b - 0.5));
  al *= 1.0 - smoothstep(196.0, 230.0, vQ.x + 26.0 * (a.b - 0.5));
  if (al < 0.03) discard;
  gl_FragColor = vec4(col, al);` + TAIL + '}';

  // ---- The breaker that runs up the stalls: one cross-section swept across the house
  const WAVE_V = HEAD_V + CAT + `
uniform vec2 uW[14];
uniform vec4 uBr;
uniform float uLevel;
uniform float uT;
uniform sampler2D tRip;
varying vec3 vW;
varying vec3 vN;
varying vec3 vQ;
float rake(float y) {
  return max(30.0 * smoothstep(-392.0, -372.0, y), clamp((-440.0 - y) / 44.0 * 6.0 + 6.0, 0.0, 60.0));
}
vec3 crest(float s, float q, out float h) {
  float f = clamp(q, 0.0, 1.0) * 13.0;
  int k = int(min(floor(f), 12.0));
  vec4 w = cat4(vec4(uW[max(k - 1, 0)], 0.0, 0.0), vec4(uW[k], 0.0, 0.0), vec4(uW[k + 1], 0.0, 0.0), vec4(uW[min(k + 2, 13)], 0.0, 0.0), f - float(k));
  float x = s * 622.0;
  float off = 26.0 * sin(x * 0.0095 + uBr.w * 1.9) + 11.0 * sin(x * 0.027 + uBr.w * 3.1 + uT * 2.0);
  float high = uBr.y * (0.86 + 0.22 * sin(x * 0.0135 + uBr.w * 2.3 + uT * 0.8) + 0.12 * sin(x * 0.041 - uT * 1.7));
  float k2 = 0.4 + 0.6 * clamp(uBr.y / 32.0, 0.0, 1.2);
  float y = uBr.x + off - w.x * k2;
  h = w.y;
  float n = texture2D(tRip, vec2(x / 160.0, (w.x + uT * 60.0) / 210.0)).b - 0.5;
  return vec3(x, max(uLevel, rake(y)) - 1.5 + h * high + n * 7.0 * h, y);
}
void main() {
  float h, h2;
  vec3 a = crest(position.x, position.y, h);
  float e = position.y > 0.5 ? -0.012 : 0.012, d = position.x > 0.0 ? -0.01 : 0.01;
  vec3 b = (crest(position.x + d, position.y, h2) - a) / d;
  vec3 c = (crest(position.x, position.y + e, h2) - a) / e;
  vN = normalize(cross(b, c));
  vW = a / 40.0;
  vQ = vec3(position.y, h, a.x);
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';
  const WAVE_F = HEAD_F + WET + `
uniform float uT;
uniform vec4 uBr;
varying vec3 vW;
varying vec3 vN;
varying vec3 vQ;
void main() {
  float y = vW.z * 40.0;
  if (y < -998.0 || y > -283.0 || abs(vQ.z) > 619.0) discard;
  float q = vQ.x;
  vec4 a = texture2D(tRip, vec2(vQ.z / 140.0, y / 170.0 + uT * 0.35));
  vec4 b = texture2D(tRip, vec2(vQ.z / 52.0 + 0.4, q * 2.6 - uT * 0.9));
  vec3 v = normalize(cameraPosition - vW);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  n = normalize(n + vec3((a.r + b.r - 1.0) * 0.7, (a.g - 0.5) * 0.4, (b.g - 0.5) * 0.6));
  vec3 dif, spc;
  lamps(vW, n, v, 110.0, dif, spc);
  float f = fresnel(dot(n, v));
  // The sea's light shines through the thin top of the wave from behind.
  vec3 glow = uTint * uFilmK.x * vec3(0.08, 0.26, 0.21) * smoothstep(0.45, 1.0, vQ.y) * (0.6 + 0.8 * a.b);
  vec3 col = vec3(0.016, 0.052, 0.047) * dif + glow + mirrored(vW, reflect(-v, n)) * f + spc * (0.12 + f);
  float lip = smoothstep(0.3, 0.42, q) * (1.0 - smoothstep(0.6, 0.74, q));
  float toe = smoothstep(0.76, 0.93, q);
  float tail = 1.0 - smoothstep(0.02, 0.3, q);
  float fm = clamp(0.14 + 0.62 * lip + 0.95 * toe + 0.5 * tail + 0.5 * uBr.z, 0.0, 1.0);
  float foam = smoothstep(0.92 - fm, 1.2 - fm, a.a * 0.5 + b.a * 0.35 + b.b * 0.2);
  col = mix(col, vec3(0.57, 0.62, 0.6) * dif * (0.7 + 0.5 * b.b) + uTint * uFilmK.x * 0.05, foam);
  float al = mix(0.9, 0.97, foam) * smoothstep(0.0, 0.16, q + 0.1 * (a.b - 0.5)) * (1.0 - smoothstep(0.95, 1.0, q)) * (1.0 - uBr.z);
  if (al < 0.03) discard;
  gl_FragColor = vec4(col, al);` + TAIL + '}';

  // ---- Through the hole: the sea lies far beyond the cloth, so it slides against the torn edge as you move
  const PLAIN_V = HEAD_V + `
varying vec3 vW;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';
  const SEA_F = HEAD_F + WET + `
uniform float uT;
uniform highp sampler2D tHole;
uniform float uOpen;
uniform vec2 uSea;
varying vec3 vW;
varying vec2 vUv;
void main() {
  float F = texture2D(tHole, vUv).r;
  if (F > 1.34) discard;
  vec3 d = normalize(vW - cameraPosition);
  vec3 q = vW + d * (8.0 / max(d.z, 0.22));
  vec2 uv = clamp(vec2(0.5 - q.x / 36.0, (q.y + 1.4) / 13.4), 0.015, 0.985);
  float x = vW.x * 40.0, z = vW.y * 40.0;
  vec4 far = texture2D(tRip, vec2(x / 300.0 - uT * 0.06, z / 190.0 - uT * 0.1));
  // Deeper and colder than the picture on the cloth, so the hole reads as a hole; brightest round the ship.
  vec3 pic = texture2D(tFilm, uv).rgb * uFilmK.x;
  float mid = exp(-dot(vec2(x / 190.0, (z - 215.0) / 130.0), vec2(x / 190.0, (z - 215.0) / 130.0)));
  vec3 col = pic * mix(vec3(0.2, 0.33, 0.37), vec3(0.62, 0.78, 0.8), 0.25 + 0.75 * mid) * (0.75 + 0.35 * uOpen);
  // Spray blowing across it.
  col += uTint * uFilmK.x * 0.16 * smoothstep(0.5, 0.95, far.b) * (1.0 - smoothstep(0.0, 150.0, z - uSea.x));
  // The swell that stands right behind the sill and slops over it.
  float top = uSea.x + uSea.y + 5.0 * sin(x * 0.021 + uT * 1.3) + 3.0 * sin(x * 0.052 - uT * 2.1)
    + 11.0 * (texture2D(tRip, vec2(x / 260.0 + uT * 0.05, uT * 0.07)).b - 0.5);
  float k = top - z;
  if (k > -2.0) {
    vec4 r = texture2D(tRip, vec2(x / 120.0, z / 90.0 + uT * 0.5));
    vec3 lit = texture2D(tFilm, clamp(uv + (r.rg - 0.5) * vec2(0.09, 0.14) + vec2(0.0, 0.05), 0.015, 0.985)).rgb * uFilmK.x;
    vec3 body = lit * vec3(0.3, 0.72, 0.64) * exp(-max(k, 0.0) / 48.0) + vec3(0.006, 0.02, 0.019);
    float foam = smoothstep(0.75, 1.0, (1.0 - smoothstep(0.0, 20.0, k)) * 0.7 + r.a * 0.45);
    body = mix(body, uTint * uFilmK.x * 0.55 + vec3(0.04), foam);
    col = mix(col, body, smoothstep(-2.0, 1.0, k));
  }
  // The dark under the torn edge.
  col *= 0.16 + 0.84 * (1.0 - smoothstep(0.62, 1.06, F));
  gl_FragColor = vec4(col, 1.0);` + TAIL + '}';

  // ---- What is left of the cloth, its flaps, and the scraps and splinters that fly
  const CLOTH_V = HEAD_V + `
uniform float uT;
uniform float uOpen;
uniform highp sampler2D tHole;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vUv = uv;
  float F = texture2D(tHole, uv).r;
  float lip = uOpen * (1.0 - smoothstep(0.95, 1.8, F));
  float fl = 0.5 * sin(uT * 6.3 + uv.x * 31.0) + 0.5 * sin(uT * 4.1 + uv.y * 23.0 + uv.x * 9.0);
  vec3 p = position;
  float pin = smoothstep(0.0, 0.06, uv.x) * smoothstep(0.0, 0.06, 1.0 - uv.x);
  p.z += lip * lip * (0.6 + 0.17 * fl) + pin * uOpen * 0.05 * (sin(uT * 1.7 + uv.x * 14.0) + sin(uv.x * 47.0) * 0.5 + 1.5);
  p.y -= lip * lip * 0.12;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';
  const FLAP_V = HEAD_V + `
uniform float uT;
uniform float uOpen;
attribute vec3 aRoot;
attribute vec2 aIn;
attribute vec3 aDim;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vUv = uv;
  float v = position.y, k = aDim.y + 0.35 * sin(uT * 2.3 + aDim.z) + 0.3 * sin(uT * 5.7 + aDim.z * 2.0 + v * 4.0);
  k = max(k, 0.15);
  float a = k * v, L = aDim.x * uOpen;
  vec3 p = aRoot + vec3(aIn, 0.0) * (L * sin(a) / k) + vec3(-aIn.y, aIn.x, 0.0) * position.x;
  p.z -= L * (1.0 - cos(a)) / k + 0.02;
  p.y -= 0.35 * L * v * v * (1.0 - abs(aIn.y));
  vW = p;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';
  // One petal: bent about its hinge on the edge of the hole. aRoot the point of the hinge this vertex swings from,
  // aIn towards the stem, aArc metres of cloth from the hinge, that over the petal's length, across the petal;
  // aHow: how late, how far it curls over (radians at the tip), how much of it is left afterwards, a phase.
  const PETAL_V = HEAD_V + `
uniform float uT;
uniform float uSince;
uniform float uOpen;
attribute vec2 aRoot;
attribute vec2 aIn;
attribute vec3 aArc;
attribute vec4 aHow;
varying vec3 vW;
varying vec2 vUv;
varying vec4 vCut;
void main() {
  vUv = uv;
  float e = max(0.0, uSince - aHow.x), go = 1.0 - pow(1.0 - clamp(e / 0.75, 0.0, 1.0), 2.6);
  // Thrown open past where it ends up, then swinging back and never quite still.
  float bend = mix(0.75, aHow.y, go) + 0.75 * exp(-e * 1.7) * sin(e * 6.5) + (0.12 + 0.3 * exp(-e * 0.6)) * go * sin(uT * 3.1 + aHow.w) * (0.4 + aArc.y);
  float len = aArc.x / max(aArc.y, 0.02), k = max(bend, 0.05) / max(len, 0.3), s = aArc.x;
  // Ripples run up it, and it cups across its width.
  float rip = (0.09 * sin(s * 5.0 - uT * 13.0 + aHow.w * 3.0 + aArc.z * 2.0) + 0.03 * sin(s * 9.0 - uT * 19.0 + aArc.z * 5.0)) * aArc.y * (0.35 + exp(-e * 0.8));
  float a = k * s, along = sin(a) / k, out_ = (1.0 - cos(a)) / k;
  vec3 p = vec3(aRoot + aIn * (along - rip * sin(a)), 0.0);
  p.z = ${(SY * M).toFixed(4)} - 0.025 - out_ - rip * cos(a) - 0.22 * go * aArc.z * aArc.z * aArc.y * sin(a);
  float fl = 0.5 * sin(uT * 6.3 + uv.x * 31.0) + 0.5 * sin(uT * 4.1 + uv.y * 23.0 + uv.x * 9.0);
  p.z -= uOpen * uOpen * (0.6 + 0.17 * fl);
  p.y -= uOpen * uOpen * 0.12 + 0.5 * go * aArc.y * aArc.y * (1.0 - abs(aIn.y)) * min(1.0, e);
  float left = mix(1.6, aHow.z, smoothstep(0.35, 1.5, e));
  vCut = vec4(aArc.z, aArc.y, left, aHow.w);
  vW = p;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';

  // ---- Blades of light that stand out of the splits into the dusty house, and burst as she comes through
  const BLADE_V = `
uniform float uSince;
uniform float uOmen;
uniform float uT;
attribute vec4 aB;
varying float vA;
varying float vV;
void main() {
  // aB: how far out along the blade, along the split, how late, a phase.
  float before = uSince < 0.0 ? 1.0 : 0.0, on = smoothstep(0.0, 0.22, uOmen * 1.25 - aB.z * 0.8 - aB.y * 0.5);
  float len = before > 0.5 ? 1.2 + 2.6 * uOmen * uOmen : 4.4 + 6.0 * uSince;
  vec3 p = position;
  p.xy += (position.xy - vec2(0.0, 5.1)) * aB.x * 0.09 * len;
  p.z -= aB.x * len;
  vV = aB.x;
  vA = on * sin(3.14159 * clamp(aB.y * 0.94 + 0.03, 0.0, 1.0)) * (before > 0.5 ? 0.3 * uOmen * uOmen : 0.5 * exp(-uSince * 2.4)) * (0.82 + 0.18 * sin(uT * 5.0 + aB.w));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
  const BLADE_F = `
uniform vec3 uTint;
varying float vA;
varying float vV;
void main() {
  float a = vA * pow(1.0 - vV, 1.7);
  gl_FragColor = vec4((uTint * 0.6 + vec3(0.32, 0.42, 0.42)) * a, 0.0);
}`;
  const CLOTH_F = HEAD_F + WET + `
uniform float uOpen;
uniform float uClothK;
uniform highp sampler2D tHole;
varying vec3 vW;
varying vec2 vUv;
#ifdef PETAL
varying vec4 vCut;
#endif
void main() {
  float rim = 0.0;
  vec4 w = texture2D(tRip, vUv * vec2(9.0, 3.4));
  #ifdef PETAL
    // Torn shorter strip by strip: along the weave, each strip to a length of its own, frayed at the end.
    float strip = texture2D(tRip, vec2(vCut.x * 1.3 + vCut.w, vCut.w * 3.7)).b;
    float left = vCut.z * (0.55 + 0.9 * strip) + 0.07 * (w.a - 0.5) - vCut.y;
    if (left < 0.0) discard;
    rim = 1.0 - smoothstep(0.0, 0.03, left);
  #endif
  #ifndef FLAP
    float F = texture2D(tHole, vUv).r + (w.b - 0.5) * 0.09 + (w.a - 0.5) * 0.03;
    // The hole is there from the start (the petals cover it until they are thrown open); the long rips run on.
    if (F < 1.0 && texture2D(tHole, vUv).g < uOpen * 1.15 - 0.1) discard;
    rim = 0.3 * uOpen * (1.0 - smoothstep(0.0, 0.045, F - 1.0));
  #endif
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = -n;
  vec3 dif, spc;
  lamps(vW, n, v, 24.0, dif, spc);
  float front = step(0.0, -n.z);
  vec3 cloth = vec3(0.3, 0.29, 0.26) * (0.8 + 0.3 * w.b);
  // Soaked at the bottom and along the tear.
  float wet = max(1.0 - smoothstep(0.02, 0.4, vUv.y + 0.2 * (w.b - 0.5)), rim);
  cloth *= 1.0 - 0.5 * wet;
  #ifdef PETAL
    // Turned out of the beam it goes dark, and its back only glows with what comes through the weave.
    float face = mix(0.16 + 0.2 * abs(n.z), 0.1 + 0.8 * abs(n.z), front) * (0.8 + 0.4 * w.b);
  #else
    float face = (0.4 + 0.6 * abs(n.z)) * mix(0.35, 0.85, front);
  #endif
  vec3 col = texture2D(tFilm, clamp(vUv, 0.0, 1.0)).rgb * uClothK * face + cloth * dif * 0.4 + spc * wet * 0.06;
  col = mix(col, vec3(0.42, 0.4, 0.36) * dif * 0.8 + uTint * uFilmK.x * 0.1, rim * 0.6);
  gl_FragColor = vec4(col, 1.0);` + TAIL + '}';
  const SCRAP_V = HEAD_V + `
uniform float uT;
attribute vec3 aC;
attribute vec3 aV;
attribute vec4 aSpin;
attribute vec4 aI;
varying vec3 vW;
varying vec2 vUv;
varying float vKind;
varying vec3 vL;
void main() {
  // aI: kind (0 cloth, 1 wood), moment it starts, seconds until it lands, drag.
  float t = uT - aI.y, k = aI.w, f = clamp(t, 0.0, aI.z);
  float e = (1.0 - exp(-k * f)) / k;
  vec3 c = aC + aV * e;
  c.y -= 9.8 / k * (f - e);
  float a = aSpin.w * (f - aI.z), ca = cos(a), sa = sin(a);
  vec3 x = normalize(aSpin.xyz), p = position;
  // Cloth curls and flaps in the air and lies down in folds.
  float air = 1.0 - smoothstep(aI.z - 0.15, aI.z + 0.1, t);
  p.y += (1.0 - aI.x) * (sin(p.z * 4.0 + aSpin.w * 3.0 - t * 9.0 * air) * (0.02 + 0.13 * air) * smoothstep(0.0, 0.5, abs(p.z)) + sin(p.x * 11.0 + p.z * 3.0) * 0.012);
  p = p * ca + cross(x, p) * sa + x * dot(x, p) * (1.0 - ca);
  // (Nothing big flies right through the eye.)
  p *= step(0.0, t) * (1.0 - smoothstep(16.0, 22.0, t)) * smoothstep(0.7, 3.2, distance(c, cameraPosition));
  vUv = uv;
  vKind = aI.x;
  vL = position;
  vW = c + p;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';
  const SCRAP_F = HEAD_F + WET + `
uniform float uClothK;
varying vec3 vW;
varying vec2 vUv;
varying float vKind;
varying vec3 vL;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = -n;
  vec3 dif, spc;
  lamps(vW, n, v, 20.0, dif, spc);
  vec3 cloth = vec3(0.3, 0.29, 0.26) * dif * 0.6 + texture2D(tFilm, clamp(vUv, 0.0, 1.0)).rgb * uClothK * 0.4;
  float grain = texture2D(tRip, vec2(vL.x * 0.7, vL.y * 9.0 + vL.z * 7.0) + vUv).b;
  vec3 wood = mix(vec3(0.05, 0.03, 0.018), vec3(0.2, 0.13, 0.075), grain) * dif;
  gl_FragColor = vec4(mix(cloth, wood, vKind), 1.0);` + TAIL + '}';

  // ---- The omen: laid over the picture on the same pushed-out cloth. Colour is added, alpha darkens.
  const OMEN_V = HEAD_V + `
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';
  const OMEN_F = `
uniform sampler2D tRip;
uniform sampler2D tCrack;
uniform float uT;
uniform float uOmen;
uniform vec3 uTint;
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
void main() {
  vec3 n = normalize(vN);
  vec2 p = vec2((0.5 - vUv.x) * 860.0, vUv.y * 322.0 + 70.0);
  vec2 c = p - vec2(0.0, 212.0);
  float r = length(c), ang = atan(c.y, c.x);
  // Shading of the bulge: lit from the west, so the ridge of the stem stands out of the picture.
  float side = dot(n, normalize(vec3(-0.75, 0.25, -0.62)));
  float shade = clamp(0.64 - side, 0.0, 1.0) * 1.3 * uOmen;
  // Folds pulled tight from the stem to the corners.
  // (One mip level by hand: the angle jumps where it wraps, which would draw a seam.)
  float fold = textureLod(tRip, vec2(ang * 2.22817, r / 900.0), 1.0).b * 0.6 + textureLod(tRip, vec2(ang * 5.41127 + 0.3, r / 700.0), 1.0).b * 0.4;
  float ring = smoothstep(30.0, 150.0, r) * (1.0 - smoothstep(300.0, 470.0, r));
  shade += (1.0 - smoothstep(0.3, 0.48, fold)) * 0.4 * ring * uOmen;
  float gleam = smoothstep(0.6, 0.76, fold) * 0.1 * ring * uOmen;
  // The splits: up and down the stem first, then out along the lines it will tear by, wider as she pushes,
  // threads of the weave still strung across them.
  vec4 cr = texture2D(tCrack, vUv);
  float run = uOmen * 1.5 - cr.b * 1.25 - cr.g;
  // The one up the stem gapes, a long eye of light; the rest are slits that thin out to a hair at both ends.
  float spine = 1.0 - smoothstep(0.02, 0.12, cr.b), some = clamp(1.0 - cr.b * 1.25, 0.12, 1.0);
  float wide = mix(5.5 * some * smoothstep(0.03, 0.3, cr.g) * smoothstep(1.0, 0.45, cr.g), 21.0 * sqrt(max(0.0, 1.0 - cr.g)), spine) * uOmen * uOmen * smoothstep(0.0, 0.5, run)
    + mix(0.7 * smoothstep(0.05, 0.12, cr.g), 1.4, spine) * smoothstep(0.0, 0.12, run);
  float grain = texture2D(tRip, p / 47.0).b;
  float gap = wide * (0.8 + 0.4 * grain) - cr.r;
  float aa = fwidth(cr.r) + 0.35;
  float split = smoothstep(-aa * 0.5, aa * 0.5, gap) * step(0.001, run);
  float threads = smoothstep(0.62, 0.7, texture2D(tRip, vec2(cr.g * 7.0 + cr.a * 0.37, cr.r / 160.0)).b) * smoothstep(9.0, 3.0, wide);
  split *= 1.0 - 0.75 * threads;
  // The cloth beside a split is drawn up and turned out: a tight shadow, then a lit lip.
  float by = smoothstep(0.0, 0.1, run) * uOmen;
  float lipD = -gap;
  shade = max(shade, by * mix(0.32, 0.6, spine) * (1.0 - smoothstep(0.0, mix(4.0, 15.0, spine), lipD)));
  gleam += by * 0.12 * spine * smoothstep(3.0, 7.0, lipD) * (1.0 - smoothstep(7.0, 15.0, lipD));
  shade = max(shade, split * 0.93);
  vec3 light = split * mix(vec3(0.42, 0.5, 0.5), vec3(1.0, 1.05, 1.0), smoothstep(0.0, 6.0, gap)) * (0.55 + 0.6 * uOmen);
  // Water finds its way through and runs down the cloth.
  float col = texture2D(tRip, vec2(p.x / 95.0, 0.37)).b * 0.6 + texture2D(tRip, vec2(p.x / 31.0, 0.81)).b * 0.4;
  float from = 210.0 + 330.0 * (texture2D(tRip, vec2(p.x / 57.0, 0.13)).b - 0.5);
  float reach = (from - p.y) / max(1.0, uOmen * 420.0 * (0.4 + col));
  float runs = smoothstep(0.58, 0.68, col) * smoothstep(0.0, 0.25, reach) * (1.0 - smoothstep(0.9, 1.0, reach)) * (1.0 - smoothstep(230.0, 400.0 * uOmen + 231.0, abs(p.x)));
  float bead = texture2D(tRip, vec2(p.x / 40.0, p.y / 130.0 + uT * 0.55)).b;
  shade = max(shade, runs * 0.26);
  light += runs * smoothstep(0.62, 0.8, bead) * uTint * 0.3;
  float soak = (1.0 - smoothstep(0.0, 90.0 * uOmen + 1.0, p.y - 70.0 + 30.0 * (col - 0.5))) * uOmen;
  shade = max(shade, soak * 0.5);
  gl_FragColor = vec4(light + gleam * uTint, clamp(shade, 0.0, 0.93));
}`;

  // ---- Jets through the splits and streams off the hull: ten bent ropes of water
  const JET_V = HEAD_V + `
uniform vec4 uA[10];
uniform vec4 uD[10];
uniform float uT;
attribute float aWhich;
varying vec3 vW;
varying vec3 vN;
varying vec2 vS;
void main() {
  int k = int(aWhich + 0.5);
  vec4 A = uA[k], D = uD[k];
  float v = position.y, f = v * D.w;
  vec3 c = A.xyz + D.xyz * f;
  c.y -= 4.9 * f * f;
  float wob = sin(v * 9.0 - uT * 11.0 + aWhich * 2.0) * 0.03 * v;
  c.x += wob; c.z += wob * 0.6;
  vec3 dir = normalize(D.xyz - vec3(0.0, 9.8 * f, 0.0) + vec3(0.0001));
  vec3 u = normalize(cross(dir, vec3(0.31, 0.2, 0.93))), w = cross(u, dir);
  vN = u * cos(position.x) + w * sin(position.x);
  vW = c + vN * A.w * (0.55 + 1.1 * v) * (1.0 + 0.3 * sin(v * 26.0 - uT * 19.0 + position.x * 2.0));
  vS = vec2(position.x, v * D.w);
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
  gl_Position = projectionMatrix * mvPosition;` + FOG_V + '}';
  const JET_F = HEAD_F + WET + `
uniform float uT;
varying vec3 vW;
varying vec3 vN;
varying vec2 vS;
void main() {
  vec4 a = texture2D(tRip, vec2(vS.x * 0.35, (vS.y - uT) * 0.9));
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN + vec3(a.rg - 0.5, 0.0) * 1.2);
  vec3 dif, spc;
  lamps(vW, n, v, 60.0, dif, spc);
  float f = fresnel(dot(n, v));
  float foam = smoothstep(0.45, 0.8, a.b * 0.6 + a.a * 0.5 + vS.y * 0.25);
  vec3 col = mix(vec3(0.03, 0.08, 0.075) * dif + mirrored(vW, reflect(-v, n)) * f + spc * 0.4 + uTint * uFilmK.x * 0.05, vec3(0.55, 0.6, 0.58) * dif, foam);
  gl_FragColor = vec4(col, mix(0.55, 0.9, foam) * smoothstep(0.0, 0.35, a.b + 0.2));` + TAIL + '}';

  // ---- Drops, foam flecks and bubbles: thrown once, flown by the shader
  const DROP_V = HEAD_V + `
uniform float uT;
uniform float uScale;
attribute vec3 aV;
attribute vec4 aI;
varying vec3 vK;
varying vec2 vDir;
void main() {
  // aI: born, lives, size, kind (0 drop, 1 fleck of foam, 2 bubble).
  float t = uT - aI.x;
  if (t < 0.0 || t > aI.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vK = vec3(0.0); vDir = vec2(1.0, 0.0); return; }
  vec3 p = position, vel = aV;
  if (aI.w < 0.5) { p += aV * t; p.y -= 4.9 * t * t; vel.y -= 9.8 * t; }
  else if (aI.w < 1.5) { float e = (1.0 - exp(-1.6 * t)) / 1.6; p += aV * e; p.y -= 2.2 * t * t; vel = vec3(0.0); }
  else { p += aV * t + 0.05 * vec3(sin(t * 9.0 + aI.x * 7.0), 0.0, cos(t * 8.0 + aI.x * 5.0)); vel = vec3(0.0); }
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vec3 vv = mat3(viewMatrix) * vel;
  float sp = length(vv.xy);
  float stretch = 1.0 + min(3.0, sp * 0.45);
  vDir = sp > 0.01 ? vv.xy / sp : vec2(1.0, 0.0);
  float life = t / aI.y;
  vK = vec3(aI.w, stretch, (1.0 - life * life) * min(1.0, 40.0 * t + 0.3));
  float size = aI.z * (aI.w > 0.5 && aI.w < 1.5 ? 1.0 + 2.2 * life : 1.0);
  gl_PointSize = clamp(size * stretch * uScale / max(0.15, -mvPosition.z), 1.0, 90.0);` + FOG_V + '}';
  const DROP_F = HEAD_F + `
uniform vec3 uDrop;
varying vec3 vK;
varying vec2 vDir;
void main() {
  vec2 c = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
  float a;
  vec3 col = uDrop;
  if (vK.x < 0.5) {
    vec2 q = vec2(dot(c, vDir), dot(c, vec2(-vDir.y, vDir.x)) * vK.y);
    a = (1.0 - smoothstep(0.35, 1.0, length(q))) * 0.75;
  } else if (vK.x < 1.5) {
    a = (1.0 - smoothstep(0.0, 1.0, length(c))) * 0.3;
  } else {
    float r = length(c);
    a = smoothstep(0.5, 0.8, r) * (1.0 - smoothstep(0.85, 1.0, r)) * 0.7 + (1.0 - smoothstep(0.0, 0.3, length(c - vec2(-0.3, 0.35))));
    col *= 0.7;
  }
  a *= vK.z;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);` + TAIL + '}';

  // ---- Rings on the water
  const RING_V = HEAD_V + SWELL + `
attribute vec4 aR;
attribute vec2 aS;
varying vec2 vP;
varying vec3 vK;
varying vec3 vW;
void main() {
  float t = (uT - aR.z) / aR.w;
  float on = t >= 0.0 && t <= 1.0 && uLevel > 0.5 ? 1.0 : 0.0;
  vP = position.xz;
  vK = vec3(clamp(t, 0.0, 1.0), aS.y * on, aS.x);
  vec2 s = aR.xy + position.xz * aS.x * 40.0;
  vW = vec3(s.x, uLevel + swell(s, flowAt(s).b) + 0.7, s.y) / 40.0;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
  gl_Position = on > 0.5 ? projectionMatrix * mvPosition : vec4(2.0, 2.0, 2.0, 1.0);` + FOG_V + '}';
  const RING_F = HEAD_F + WET + `
varying vec2 vP;
varying vec3 vK;
varying vec3 vW;
void main() {
  float r = length(vP), front = max(0.02, sqrt(vK.x) * 0.92), w = 0.05 + 0.05 * vK.x;
  float d = (r - front) / w;
  float band = exp(-d * d) + 0.55 * exp(-(d + 3.0) * (d + 3.0)) + 0.3 * exp(-(d + 5.6) * (d + 5.6));
  vec2 dir = vP / max(r, 0.001);
  vec3 n = normalize(vec3(dir.x * -d * exp(-d * d * 0.5), 1.3, dir.y * -d * exp(-d * d * 0.5)));
  vec3 v = normalize(cameraPosition - vW);
  vec3 dif, spc;
  lamps(vW, n, v, 60.0, dif, spc);
  float lace = texture2D(tRip, vW.xz * 0.9).a;
  float a = band * (1.0 - vK.x) * vK.y * (0.45 + 0.7 * lace) + (1.0 - smoothstep(0.0, front, r)) * smoothstep(0.55, 0.9, lace) * vK.y * 0.5 * (1.0 - vK.x);
  if (a < 0.01 || r > 1.0) discard;
  gl_FragColor = vec4(vec3(0.42, 0.47, 0.45) * dif + mirrored(vW, reflect(-v, n)) * 0.25 + spc * 0.2, min(a, 0.85));` + TAIL + '}';

  // ---- The surface across the lens: when the eye is at the waterline half the view is under
  const EYE_V = `
varying vec3 vP;
varying vec3 vD;
void main() {
  vec3 ray = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0);
  vD = ray * mat3(viewMatrix);
  vP = cameraPosition + vD * 0.07;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
  const EYE_F = SWELL + `
uniform sampler2D tRip;
uniform float uUnder;
uniform vec3 uMurk;
varying vec3 vP;
varying vec3 vD;
void main() {
  vec2 s = vP.xz * 40.0;
  float dy = vP.y * 40.0 - uLevel - swell(s, flowAt(s).b) - 0.25 * (texture2D(tRip, s / 26.0 + uT * 0.15).b - 0.5);
  float below = 1.0 - smoothstep(-0.03, 0.03, dy);
  vec3 d = normalize(vD);
  // Shafts of light wavering down from the surface.
  vec2 q = d.xz / (abs(d.y) + 0.55);
  float sh = texture2D(tRip, q * 0.21 + vec2(uT * 0.013, uT * 0.009)).b * texture2D(tRip, q * 0.37 - vec2(uT * 0.017, 0.2)).b;
  sh = smoothstep(0.26, 0.6, sh) * smoothstep(-0.35, 0.8, d.y);
  float silt = texture2D(tRip, s * 0.3 + vec2(d.x, d.y) * 1.7 + uT * 0.02).a;
  vec3 col = uMurk * (1.0 + 0.35 * silt) + vec3(0.05, 0.11, 0.095) * sh;
  float a = below * mix(0.93, 0.2 + 0.4 * sh, uUnder);
  // The line itself: a dark bend of glass with a bright rim.
  float line = exp(-dy * dy / 0.03), rim = exp(-(dy - 0.2) * (dy - 0.2) / 0.006);
  col = mix(col, vec3(0.02, 0.045, 0.04), line * 0.7) + rim * vec3(0.16, 0.2, 0.19);
  a = max(a, max(line * 0.7, rim * 0.5));
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
#include <colorspace_fragment>
}`;

  // ---- Small geometry helpers ---------------------------------------------------------------------
  // Welds [geometry, matrix or null, colour] parts into one, coloured by vertex. colour: a hex, or fn(x, y, z) -> hex.
  function weld(THREE, parts) {
    const pos = [], nor = [], col = [], c = new THREE.Color();
    for (const [src, m, paint] of parts) {
      const g = src.index ? src.toNonIndexed() : src.clone();
      const P0 = g.attributes.position;
      const shades = [];
      for (let i = 0; i < P0.count; i += 3) {
        const x = (P0.getX(i) + P0.getX(i + 1) + P0.getX(i + 2)) / 3, y = (P0.getY(i) + P0.getY(i + 1) + P0.getY(i + 2)) / 3, z = (P0.getZ(i) + P0.getZ(i + 1) + P0.getZ(i + 2)) / 3;
        c.setHex(typeof paint === 'function' ? paint(x, y, z) : paint);
        for (let k = 0; k < 3; k++) shades.push(c.r, c.g, c.b);
      }
      if (m) g.applyMatrix4(m);
      const P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); }
      for (const v of shades) col.push(v);
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  }

  // What floats: how many of each and how deep each sits (sim units).
  const FLOTSAM = { cushion: { n: 14, draft: 3.2, lie: 2.2 }, plank: { n: 11, draft: 1.4, lie: 1 }, tub: { n: 8, draft: 2, lie: 3.5 }, can: { n: 6, draft: 1.4, lie: 1 }, buoy: { n: 1, draft: 2.2, lie: 2.4 } };
  const STEP = 0.5, DROPS = 1700, RINGS = 40;

  class TideView {
    constructor(THREE, scene, kit, fx, arena, world) {
      this.THREE = THREE; this.scene = scene; this.fx = fx; this.arena = arena; this.world = world;
      this.on = false;          // something of the tide is showing (or has been changed) right now
      this.t = -1;              // the match time last drawn
      this.done = new Set();    // the one-off bursts already thrown (their moments)
      this.lv = 0;              // the surface as drawn
      this.warm = 0;
      this.redraw = false;
      this.film = world.film || {};
      this.root = new THREE.Group();
      this.root.visible = false;
      scene.add(this.root);
      this.fog0 = scene.fog ? { c: scene.fog.color.clone(), d: scene.fog.density } : null;
      this.back0 = scene.background && scene.background.isColor ? scene.background.clone() : null;
      this.murk = new THREE.Color();
      this.wetFog = false;

      this.findSeats();
      this.flow = bakeFlow(THREE, arena);
      this.uniforms();
      this.buildCloth();
      this.buildWater();
      this.buildBits();
      this.buildFlotsam();
      this.buildShip(kit);
    }

    // Everything the shaders share: one set of values, handed to every material by reference.
    uniforms() {
      const THREE = this.THREE, a = this.arena, V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4();
      const five = (f) => [0, 1, 2, 3, 4].map(f);
      const rip = ripTex(THREE);
      this.U = {
        uT: { value: 0 }, uLevel: { value: 0 }, uSwell: { value: V3() }, tFlow: { value: this.flow.tex },
        uMap: { value: new THREE.Vector4(a.w / 2, a.h / 2, 1 / a.w, 1 / a.h) },
        tRip: { value: rip }, tFilm: { value: this.film.tex || rip }, uFilmK: { value: new THREE.Vector4(1, 0, 0, 0) },
        uTint: { value: new THREE.Vector3(0.4, 0.5, 0.6) }, uAmb: { value: new THREE.Vector3(0.05, 0.06, 0.07) },
        uLP: { value: five(V3) }, uLC: { value: five(V3) }, uLB: { value: five(V4) },
        uOpen: { value: 0 }, uClothK: { value: 1 },
      };
      // The lamps that reach the water, and the room each of them lights (sim x0, y0, x1, y1).
      this.lampAt = [['screen1', -628, -1000, 628, -279], ['chandelier', -1008, -272, 1008, 400], ['foyer-1', -1600, -272, -1000, 400], ['foyer1', 1000, -272, 1600, 400], ['screen2', -408, 400, 408, 1000]];
      this.lampAt.forEach((l, i) => this.U.uLB.value[i].set(l[1] * M, l[2] * M, l[3] * M, l[4] * M));
    }

    shader(vs, fs, own, opts) {
      const THREE = this.THREE;
      return new THREE.ShaderMaterial(Object.assign({
        uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), this.U, own || {}),
        vertexShader: vs, fragmentShader: fs, fog: true,
      }, opts || {}));
    }
    add(geo, mat, order) {
      const m = new this.THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.renderOrder = order || 0;
      m.visible = false;
      this.root.add(m);
      return m;
    }

    // ---- the screen: the pressed cloth, the torn cloth, flaps, frame, scraps, the sea behind ----
    buildCloth() {
      const THREE = this.THREE, W = 860, H = 322, S2 = THREE.DoubleSide;
      const r = RH.rng(909);
      // The film's own mesh is what gets pushed out; keep its flat shape to go back to.
      const fm = this.film.mesh;
      if (fm && fm.geometry && fm.geometry.attributes.position) {
        const g = fm.geometry, P = g.attributes.position, N = g.attributes.normal, par = g.parameters || {};
        this.cloth = { mesh: fm, P, N, base: P.array.slice(), nor: N.array.slice(), cols: (par.widthSegments || 1) + 1, rows: (par.heightSegments || 1) + 1, bent: false };
        this.cloth.grid = this.cloth.cols * this.cloth.rows === P.count;
      }
      // The tear as a field, read by the cloth and by the sea behind it.
      const w = 512, h = 192, f = new Float32Array(w * h * 4);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const x = 430 - (i + 0.5) / w * W, z = 70 + (j + 0.5) / h * H, q = (j * w + i) * 4;
        f[q] = Math.min(4, holeF(x, z));
        // The long rips: how far along one this is, so they run instead of being there at once.
        if (Math.hypot(x, z - HZ) / holeR(Math.atan2(z - HZ, x)) > 1) for (const [X, z0, z1] of RIPS) if (Math.abs(x - X) < 34) { const u = (z - z0) / (z1 - z0); if (u > 0 && u < 1.2) f[q + 1] = Math.max(f[q + 1], u); }
      }
      const hole = { tHole: { value: halfTex(THREE, f, w, h) } };
      const plane = new THREE.PlaneGeometry(W * M, H * M, 96, 36);
      const hang = (m, z) => { m.position.set(0, 231 * M, z * M); m.rotation.y = Math.PI; return m; };

      this.omenU = { tCrack: { value: crackTex(THREE) }, uOmen: { value: 0 } };
      const omenMat = this.shader(OMEN_V, OMEN_F, this.omenU, {
        transparent: true, depthWrite: false, side: S2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false,
      });
      this.omen = this.add(fm ? fm.geometry : plane, omenMat, -4);
      if (fm) { this.omen.position.copy(fm.position); this.omen.quaternion.copy(fm.quaternion); this.omen.scale.copy(fm.scale); }
      else hang(this.omen, SY);

      this.seaU = { uSea: { value: new THREE.Vector2(100, 0) } };
      this.sea = hang(this.add(new THREE.PlaneGeometry(W * M, H * M), this.shader(PLAIN_V, SEA_F, Object.assign({}, hole, this.seaU), {}), 0), -281.2);
      this.torn = hang(this.add(plane, this.shader(CLOTH_V, CLOTH_F, hole, { side: S2 }), 0), SY);

      // Flaps: strips still joined to the edge, hanging and slapping. [angle of the root, length, width, curl]
      const pos = [], uv = [], root = [], dir = [], dim = [], idx = [];
      const flaps = [[88, 95, 34, 0.5], [70, 60, 26, 0.8], [104, 118, 24, 0.4], [122, 70, 38, 0.7], [52, 82, 30, 0.6], [79, 42, 14, 0.9], [112, 46, 12, 0.7], [152, 40, 16, 1.4]];
      for (const [deg, L, wide, curl] of flaps) {
        const a = deg * Math.PI / 180, R = holeR(a) + 3, x = Math.cos(a) * R, z = HZ + Math.sin(a) * R;
        // From the top they hang straight down; from the sides they are blown in and curl.
        const top = Math.sin(a) > 0.55, ix = top ? 0 : -Math.sign(Math.cos(a)), iz = top ? -1 : 0;
        const n0 = pos.length / 3, N = 9, ph = r() * TAU;
        for (let i = 0; i <= N; i++) for (const s of [-1, 0, 1]) {
          const v = i / N, half = wide / 2 * (1 - 0.75 * v * v) * (i === N ? 0.35 : 1) * (0.88 + 0.24 * r());
          const off = s * half;
          pos.push(off * M, v, 0);
          root.push(x * M, z * M, (SY - 0.6) * M);
          dir.push(ix, iz);
          dim.push(L * M, curl, ph);
          // Where on the picture this bit of cloth came from.
          const px = x + ix * L * v - iz * off, pz = z + iz * L * v + ix * off;
          uv.push((430 - px) / W, (pz - 70) / H);
        }
        for (let i = 0; i < N; i++) for (let s = 0; s < 2; s++) { const k = n0 + i * 3 + s; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); }
      }
      const fg = new THREE.BufferGeometry();
      const F32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
      fg.setAttribute('position', F32(pos, 3)); fg.setAttribute('uv', F32(uv, 2));
      fg.setAttribute('aRoot', F32(root, 3)); fg.setAttribute('aIn', F32(dir, 2)); fg.setAttribute('aDim', F32(dim, 3));
      fg.setIndex(idx);
      this.flaps = this.add(fg, this.shader(FLAP_V, CLOTH_F, hole, { side: S2, defines: { FLAP: 1 } }), 0);

      this.buildPetals(hole, r);
      this.buildFrame(r);
      this.buildScraps(r);
    }

    // The cloth over the hole, cut along the tears into petals, each hinged on the edge of the hole. And the
    // blades of light that stand in the splits between them.
    buildPetals(hole, r) {
      const THREE = this.THREE, N = TEARS.length, COLS = 14, ROWS = 26, F32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
      const uv = [], root = [], dir = [], arc = [], how = [], idx = [], pos = [];
      const out = (x, z) => Math.hypot(x, z - HZ) / holeR(Math.atan2(z - HZ, x)) > 1.05 || z < 71 || z > 391;
      for (let k = 0; k < N; k++) {
        const k2 = (k + 1) % N, a0 = TEARS[k][0] * Math.PI / 180, wide = ((TEARS[k2][0] - TEARS[k][0] + 360) % 360) * Math.PI / 180, mid = a0 + wide / 2;
        const ox = Math.cos(mid), oz = Math.sin(mid), pts = [];
        let L = 0;
        for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
          // Rows from the stem to the edge; the sides follow the two tears.
          const q = j / ROWS;
          let R0 = 0, a = mid;
          for (let n = 0; n < 3; n++) { R0 = q * holeR(a) * 1.05; const l = tearAt(k, R0); let h = tearAt(k2, R0); if (h < l) h += TAU; a = lerp(l, h, i / COLS); }
          const x = Math.cos(a) * R0, z = Math.max(71, Math.min(391, HZ + Math.sin(a) * R0));
          let s = 0;
          while (s < 330 && !out(x + ox * s, z + oz * s)) s += 2;
          if (s > L) L = s;
          pts.push([x, z, s, i / COLS * 2 - 1]);
        }
        // Up the sides they stay, rolled back; over the ship they are torn short; at the sill the sea takes them.
        const down = oz < -0.45, up = oz > 0.7;
        const h = [TEARS[k][2] * 0.16 + r() * 0.05, down ? 1.7 + r() * 0.5 : up ? 2.7 + r() * 0.5 : 2.5 + r() * 1.1, down ? 0.02 : up ? 0.2 + r() * 0.14 : 0.62 + r() * 0.3, r() * TAU];
        const n0 = uv.length / 2;
        for (const [x, z, s, c] of pts) {
          pos.push(x * M, z * M, SY * M);
          uv.push((430 - x) / 860, (z - 70) / 322);
          root.push((x + ox * s) * M, (z + oz * s) * M); dir.push(-ox, -oz);
          arc.push(s * M, s / L, c); how.push(h[0], h[1], h[2], h[3]);
        }
        for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const q = n0 + j * (COLS + 1) + i; idx.push(q, q + 1, q + COLS + 1, q + 1, q + COLS + 2, q + COLS + 1); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', F32(pos, 3)); g.setAttribute('uv', F32(uv, 2)); g.setAttribute('aRoot', F32(root, 2));
      g.setAttribute('aIn', F32(dir, 2)); g.setAttribute('aArc', F32(arc, 3)); g.setAttribute('aHow', F32(how, 4));
      g.setIndex(idx);
      this.since = { uSince: { value: -1 }, uOmen: this.omenU.uOmen };
      this.petals = this.add(g, this.shader(PETAL_V, CLOTH_F, Object.assign({}, hole, this.since), { side: THREE.DoubleSide, defines: { FLAP: 1, PETAL: 1 } }), 0);

      const bp = [], ba = [], bi = [], ALONG = 12;
      for (let k = 0; k < N; k++) {
        const n0 = bp.length / 3, ph = r() * TAU;
        for (let j = 0; j <= ALONG; j++) for (const v of [0, 1]) {
          const R0 = j / ALONG * 190, a = tearAt(k, R0), z = Math.max(74, Math.min(388, HZ + Math.sin(a) * R0));
          bp.push(Math.cos(a) * R0 * M, z * M, SY * M - 0.5 * (1 - j / ALONG)); ba.push(v, j / ALONG, TEARS[k][2], ph);
        }
        for (let j = 0; j < ALONG; j++) { const q = n0 + j * 2; bi.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', F32(bp, 3)); bg.setAttribute('aB', F32(ba, 4));
      bg.setIndex(bi);
      this.blades = this.add(bg, new THREE.ShaderMaterial({ uniforms: Object.assign({}, this.U, this.since), vertexShader: BLADE_V, fragmentShader: BLADE_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), 3);
    }

    // The timber frame the cloth was laced to, snapped off round the hole and bent out into the house.
    buildFrame(r) {
      const THREE = this.THREE, parts = [], m4 = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
      const wood = () => [0x4a3422, 0x3c2a1c, 0x5a4028][Math.floor(r() * 3)];
      // A batten from (x, z) running len along (ux, uz), split into slivers at its far end.
      const stub = (x, z, ux, uz, len) => {
        const a = Math.atan2(uz, ux), lean = (0.18 + r() * 0.3), base = m4(x * M, z * M, (SY + 3) * M, 0, 0, a).multiply(m4(0, 0, 0, 0, lean, 0));
        const L = len * M;
        parts.push([new THREE.BoxGeometry(L, 0.13, 0.07, 3, 1, 1).translate(L / 2, 0, 0), base, wood()]);
        for (let i = 0; i < 6; i++) {
          const l = 0.1 + r() * 0.32, c = new THREE.ConeGeometry(0.012 + r() * 0.018, l, 4).rotateZ(-Math.PI / 2).translate(L + l / 2 - 0.02, (i / 5 - 0.5) * 0.11, (r() - 0.5) * 0.05);
          parts.push([c, base, r() < 0.5 ? 0xa8845a : 0x86663f]);
        }
      };
      const edge = (x, z, ux, uz) => { let d = 0; while (d < 260 && holeF(x + ux * d, z + uz * d) > 1) d += 3; return d; };
      for (const x of [-190, -118, -40, 34, 108, 184]) { const d = edge(x, 391, 0, -1); if (d < 250) stub(x, 391 - d + 6, 0, -1, 18 + r() * 34); }
      for (const z of [118, 176, 238, 300]) for (const s of [-1, 1]) { const d = edge(s * 428, z, -s, 0); stub(s * (428 - d + 6), z, -s, 0, 20 + r() * 44); }
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
      mat.envMapIntensity = 0.5;
      this.frame = this.add(weld(THREE, parts), mat, 0);
      this.frame.receiveShadow = true;
    }

    // Scraps of cloth that still carry the picture, and splinters of the frame, blown into the stalls.
    buildScraps(r) {
      const THREE = this.THREE, T = RH.tide;
      const pos = [], uv = [], C = [], V = [], S = [], I = [], fl = this.flow;
      const throwOne = (x, z, vx, vy, vz, drag, kind, tris, uvs) => {
        // Fly it here once to find when and where it comes down.
        let t = 0, X = 0, Y = 0, Z = 0;
        for (; t < 6; t += 0.05) {
          const e = (1 - Math.exp(-drag * t)) / drag;
          X = x * M + vx * e; Y = z * M + vy * e - 9.8 / drag * (t - e); Z = SY * M + vz * e;
          if (Y <= fl.floor[fl.at(X / M, Z / M)] * M + 0.04) break;
        }
        const born = T.BREACH + r() * 0.35 + (kind ? 0 : Math.abs(x) / 1400);
        const ax = [r() - 0.5, r() * 0.4 - 0.2, r() - 0.5, (r() < 0.5 ? -1 : 1) * (kind ? 5 + r() * 9 : 3 + r() * 5)];
        for (let i = 0; i < tris.length; i++) {
          pos.push(tris[i][0], tris[i][1], tris[i][2]);
          uv.push(uvs[i][0], uvs[i][1]);
          C.push(x * M, z * M, SY * M); V.push(vx, vy, vz); S.push(ax[0], ax[1], ax[2], ax[3]); I.push(kind, born, t, drag);
        }
      };
      for (let i = 0; i < 84; i++) {
        const a = r() * TAU, q = Math.sqrt(r()) * 0.94, R = holeR(a) * q, x = Math.cos(a) * R, z = Math.max(84, HZ + Math.sin(a) * R);
        // A torn patch, longer along the weave than across, its edges ragged; the shader makes it flutter.
        const w = 0.07 + Math.pow(r(), 2) * 0.27, l = w * (1.3 + r() * 2.2), nx = 3, nz = 6, tris = [], uvs = [], grid = [];
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
          const v = j / nz * 2 - 1, u = i / nx * 2 - 1, slim = 1 - 0.55 * Math.pow(Math.abs(v), 2.5) * (0.6 + r() * 0.6);
          grid.push([(u * slim + (r() - 0.5) * 0.24) * w, 0, (v + (Math.abs(v) === 1 ? (r() - 0.5) * 0.36 : 0)) * l]);
        }
        const put = (p) => { tris.push(p); uvs.push([(430 - x + p[0] / M) / 860, (z - 70 + p[2] / M) / 322]); };
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; for (const q of [k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1]) put(grid[q]); }
        throwOne(x, z, x * M * 1.6 + (r() - 0.5) * 7, 1.5 + r() * 9, -(9 + r() * 26), 1.7 + r() * 1.3, 0, tris, uvs);
      }
      for (let i = 0; i < 54; i++) {
        const a = r() * TAU, R = holeR(a) * (0.75 + r() * 0.25), x = Math.cos(a) * R, z = Math.max(84, HZ + Math.sin(a) * R);
        const l = 0.12 + Math.pow(r(), 1.6) * 0.95, w = 0.02 + r() * 0.05;
        const g = new THREE.BoxGeometry(l, w * 0.6, w).toNonIndexed(), P = g.attributes.position, tris = [], uvs = [], k = r();
        // Drawn out to a point at one end.
        for (let j = 0; j < P.count; j++) { const px = P.getX(j), s = px > 0 ? 0.15 : 1; tris.push([px, P.getY(j) * s, P.getZ(j) * s]); uvs.push([k, k]); }
        throwOne(x, z, x * M * 1.4 + (r() - 0.5) * 8, r() * 8, -(4 + r() * 13), 0.25, 1, tris, uvs);
      }
      const g = new THREE.BufferGeometry(), F32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
      g.setAttribute('position', F32(pos, 3)); g.setAttribute('uv', F32(uv, 2));
      g.setAttribute('aC', F32(C, 3)); g.setAttribute('aV', F32(V, 3)); g.setAttribute('aSpin', F32(S, 4)); g.setAttribute('aI', F32(I, 4));
      this.scraps = this.add(g, this.shader(SCRAP_V, SCRAP_F, null, { side: THREE.DoubleSide }), 0);
    }

    // ---- the water: flood, fall, breaker, jets, rings, drops, the lens ----
    buildWater() {
      const THREE = this.THREE, a = this.arena, S2 = THREE.DoubleSide;
      // A flat grid of cells x cells, x from x0 to x1 and y from 0 to 1.
      const strip = (nx, ny, x0, x1) => {
        const p = new Float32Array((nx + 1) * (ny + 1) * 3), idx = [];
        for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k += 3) { p[k] = x0 + (x1 - x0) * i / nx; p[k + 1] = j / ny; }
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; idx.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p, 3));
        g.setIndex(idx);
        return g;
      };
      // Writes depth and is drawn before every other see-through thing: what lies under the surface (puddles,
      // the foot of the light shafts) is hidden by it, what hangs above it (smoke, glass, the beam) goes on top.
      this.floodU = { tAge: { value: this.world.ageTex || null }, uRun: { value: new THREE.Vector3(0, 0, 0) } };
      if (!this.floodU.tAge.value && this.world.ageUniforms) this.floodU.tAge.value = this.world.ageUniforms.rhAge.value;
      this.flood = this.add(new THREE.PlaneGeometry(a.w * M, a.h * M, 160, 100).rotateX(-Math.PI / 2), this.shader(FLOOD_V, FLOOD_F, this.floodU, { transparent: true, depthWrite: true, side: S2, forceSinglePass: true }), -3);

      this.pourU = { uP: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }, uPour: { value: new THREE.Vector4(0, SILL, 0, 0) } };
      this.fall = this.add(strip(72, 80, -1, 1), this.shader(POUR_V, POUR_F, this.pourU, { transparent: true, depthWrite: true, side: S2, forceSinglePass: true }), -2);

      // The wave in section: how far ahead of the crest, and how high (1 is the crest): back, lip, hollow, toe.
      const sec = [[-270, 0], [-160, 0.13], [-92, 0.34], [-42, 0.74], [-12, 0.98], [10, 1], [27, 0.9], [35, 0.7], [25, 0.6], [11, 0.5], [6, 0.33], [13, 0.15], [32, 0.05], [58, 0]];
      this.waveU = { uW: { value: sec.map((s) => new THREE.Vector2(s[0], s[1])) }, uBr: { value: new THREE.Vector4() } };
      this.wave = this.add(strip(96, 52, -1, 1), this.shader(WAVE_V, WAVE_F, this.waveU, { transparent: true, depthWrite: true, side: S2, forceSinglePass: true }), -1.5);

      // Ropes of water: x of each vertex is the angle round the rope, y how far along.
      const jp = [], jw = [], ji = [], SIDES = 6, RUN = 14;
      for (let k = 0; k < 10; k++) {
        const n0 = jp.length / 3;
        for (let j = 0; j <= RUN; j++) for (let i = 0; i <= SIDES; i++) { jp.push(i / SIDES * TAU, j / RUN, 0); jw.push(k); }
        for (let j = 0; j < RUN; j++) for (let i = 0; i < SIDES; i++) { const q = n0 + j * (SIDES + 1) + i; ji.push(q, q + SIDES + 1, q + 1, q + 1, q + SIDES + 1, q + SIDES + 2); }
      }
      const jg = new THREE.BufferGeometry();
      jg.setAttribute('position', new THREE.Float32BufferAttribute(jp, 3));
      jg.setAttribute('aWhich', new THREE.Float32BufferAttribute(jw, 1));
      jg.setIndex(ji);
      const ten = () => Array.from({ length: 10 }, () => new THREE.Vector4());
      this.jetU = { uA: { value: ten() }, uD: { value: ten() } };
      this.jets = this.add(jg, this.shader(JET_V, JET_F, this.jetU, { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), 0);

      const rg = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2, 6, 6).rotateX(-Math.PI / 2);
      rg.setIndex(quad.index);
      rg.setAttribute('position', quad.attributes.position);
      this.ringR = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 4), 4);
      this.ringS = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 2), 2);
      rg.setAttribute('aR', this.ringR); rg.setAttribute('aS', this.ringS);
      rg.instanceCount = RINGS;
      this.ringNext = 0;
      this.rings = this.add(rg, this.shader(RING_V, RING_F, null, { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), -1);

      const dg = new THREE.BufferGeometry(), dyn = (n) => { const b = new THREE.BufferAttribute(new Float32Array(DROPS * n), n); b.setUsage(THREE.DynamicDrawUsage); return b; };
      this.dropP = dyn(3); this.dropV = dyn(3); this.dropI = dyn(4);
      dg.setAttribute('position', this.dropP); dg.setAttribute('aV', this.dropV); dg.setAttribute('aI', this.dropI);
      this.dropU = { uScale: { value: 600 }, uDrop: { value: new THREE.Vector3(0.4, 0.45, 0.45) } };
      this.drops = new THREE.Points(dg, this.shader(DROP_V, DROP_F, this.dropU, { transparent: true, depthWrite: false }));
      this.drops.frustumCulled = false; this.drops.renderOrder = 1; this.drops.visible = false;
      this.root.add(this.drops);
      this.dropNext = 0; this.dropDirty = false;

      this.eyeU = { uUnder: { value: 0 }, uMurk: { value: new THREE.Vector3() } };
      this.lens = this.add(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: Object.assign({}, this.U, this.eyeU), vertexShader: EYE_V, fragmentShader: EYE_F, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
      }), 60);
      this.wipe();
    }

    // Seats the ship lands on: where they stand in their instanced meshes, and flattened.
    findSeats() {
      const THREE = this.THREE, r = RH.rng(31), m = new THREE.Matrix4(), p = new THREE.Vector3();
      this.seats = [];
      this.crushed = false;
      this.scene.traverse((o) => {
        if (!o.isInstancedMesh) return;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m);
          p.setFromMatrixPosition(m);
          if (Math.abs(p.x) > 2.5 || p.y > 1.9 || p.z < -17.3 || p.z > -14.1) continue;
          // The same seat's parts share a spot, so they fold the same way.
          const q = hash(Math.round(p.x * 40) + Math.round(p.z * 40) * 3), rot = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.5 - q * 0.6, (q - 0.5) * 1.2, (r() - 0.5) * 0.1 + (q - 0.5) * 0.5));
          const flat = new THREE.Matrix4().makeTranslation(p.x * 1.08, p.y + 0.03, p.z - 0.12 * q).multiply(new THREE.Matrix4().makeScale(1.12, 0.26 + 0.12 * q, 1.1)).multiply(rot).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)).multiply(m);
          this.seats.push({ o, i, up: m.clone(), flat });
        }
      });
    }
    crush(yes) {
      if (this.crushed === yes) return;
      this.crushed = yes;
      for (const s of this.seats) { s.o.setMatrixAt(s.i, yes ? s.flat : s.up); s.o.instanceMatrix.needsUpdate = true; }
      this.redraw = true;
    }

    // Where the jets come through before the breach, [x, height, when (omen), thickness], and where the ship drains
    // afterwards: points on her sides in her own frame (metres), and which way.
    buildBits() {
      this.splits = [[-34, 236, 0.14, 0.018], [28, 176, 0.24, 0.024], [-88, 188, 0.34, 0.02], [70, 262, 0.42, 0.018], [6, 118, 0.5, 0.034], [-150, 240, 0.58, 0.022], [132, 196, 0.64, 0.026], [-58, 132, 0.72, 0.034], [178, 142, 0.8, 0.026], [-212, 158, 0.86, 0.024]];
      this.drains = [[-1, 2.2, 1.2], [1, 2.2, 1.6], [-1, 2.15, 3.4], [1, 2.15, 3.9], [-1, 2.1, 5.8], [1, 2.1, 6.2], [-1, 2.1, 8.2], [1, 2.1, 8.6], [-1, 1.3, 4.6], [1, 1.2, 2.8]];
      this.v = new this.THREE.Vector3();
      this.wades = [];
    }

    // ---- what floats ----
    buildFlotsam() {
      const THREE = this.THREE, T = RH.tide, fl = this.flow, r = RH.rng(5150);
      const at = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1));
      // A seat cushion: a stuffed box, fuller in the middle, its board underneath.
      const pad = new THREE.BoxGeometry(0.46, 0.12, 0.43, 8, 3, 8), P = pad.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i) / 0.23, y = P.getY(i) / 0.06, z = P.getZ(i) / 0.215, k = 1 - 0.12 * Math.pow(Math.max(Math.abs(x), Math.abs(z)), 6) * Math.abs(y);
        P.setXYZ(i, P.getX(i) * k * (1 - 0.05 * z * z), P.getY(i) * (0.72 + 0.4 * (1 - x * x) * (1 - z * z)), P.getZ(i) * k * (1 - 0.05 * x * x));
      }
      pad.computeVertexNormals();
      const geo = { cushion: weld(THREE, [[pad, null, (x, y) => (y < -0.03 ? 0x3a2a1c : 0x5c1218)], [new THREE.BoxGeometry(0.4, 0.02, 0.37), at(0, -0.055, 0), 0x3a2618]]) };
      const board = (l, w, z, ry) => [new THREE.BoxGeometry(l, 0.035, w, 4, 1, 1), at(0, 0, z, 0, ry, 0), 0x5a4028];
      geo.plank = weld(THREE, [board(1.15, 0.13, 0, 0), [new THREE.ConeGeometry(0.05, 0.3, 4), at(0.68, 0, 0.03, 0, 0, -Math.PI / 2), 0x9a784e], [new THREE.ConeGeometry(0.03, 0.2, 4), at(0.65, 0, -0.04, 0, 0, -Math.PI / 2), 0x8a6a42], [new THREE.ConeGeometry(0.045, 0.24, 4), at(-0.66, 0, 0, 0, 0, Math.PI / 2), 0x9a784e]]);
      // Turned inside out: the inner wall faces the middle.
      const inside = new THREE.CylinderGeometry(0.106, 0.072, 0.21, 20, 1, true).scale(-1, 1, 1);
      for (let i = 0, a = inside.attributes.normal.array; i < a.length; i++) a[i] = -a[i];
      const tub = [[new THREE.CylinderGeometry(0.11, 0.075, 0.22, 20, 1, true), at(0, 0, 0, 0, 0, Math.PI / 2 - 0.25), (x, y, z) => (Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 10) % 2 ? 0xb8241c : 0xd8d0bc)], [inside, at(0, 0, 0, 0, 0, Math.PI / 2 - 0.25), 0xb8b09c], [new THREE.TorusGeometry(0.11, 0.007, 5, 20).rotateX(Math.PI / 2).translate(0, 0.11, 0), at(0, 0, 0, 0, 0, Math.PI / 2 - 0.25), 0xe0d8c4]];
      for (let i = 0; i < 16; i++) tub.push([new THREE.IcosahedronGeometry(0.017 + r() * 0.009, 0), at(-0.13 - r() * 0.26, -0.01 + r() * 0.012, (r() - 0.5) * 0.34, r() * 3, r() * 3, 0), r() < 0.5 ? 0xe8dcb0 : 0xd8c078]);
      geo.tub = weld(THREE, tub);
      geo.can = weld(THREE, [[new THREE.CylinderGeometry(0.185, 0.185, 0.034, 28), null, 0x6e7274], [new THREE.CylinderGeometry(0.19, 0.19, 0.012, 28), at(0, 0.012, 0), 0x8a8e90], [new THREE.CylinderGeometry(0.075, 0.075, 0.008, 18), at(0, 0.022, 0), 0x54585a], [new THREE.BoxGeometry(0.14, 0.002, 0.06), at(0.09, 0.0195, 0.03, 0, 0.3, 0), 0xc8bc98]]);
      geo.buoy = weld(THREE, [[new THREE.TorusGeometry(0.3, 0.075, 10, 32).rotateX(Math.PI / 2), null, (x, y, z) => (Math.abs(((Math.atan2(z, x) / (Math.PI / 2)) % 1 + 1) % 1 - 0.5) < 0.2 ? 0xe4ddd0 : 0xc23a1c)], [new THREE.TorusGeometry(0.385, 0.01, 5, 32).rotateX(Math.PI / 2), null, 0xc8b88c]]);
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
      mat.envMapIntensity = 0.6;

      // Each one's whole journey is worked out now, so it is the same on every screen and after every restart.
      const blocked = (x, y, lv, draft) => {
        for (const [a, b] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
          const k = fl.at(x + a, y + b);
          if (fl.solid[k] || fl.floor[k] > lv - draft * 0.4) return true;
        }
        // The ship's nose stands on the floor here.
        return Math.abs(x) < 74 && y > -652 && y < -555;
      };
      const N = Math.ceil((T.FULL + 200 - T.BREACH) / STEP);
      this.float = {};
      for (const kind of Object.keys(FLOTSAM)) {
        const K = FLOTSAM[kind], list = [];
        for (let i = 0; i < K.n; i++) {
          const it = { path: new Float32Array(N * 2), yaw: r() * TAU, spin: (r() - 0.5) * 0.5, ph: r() * TAU, grow: 0 };
          let x, y;
          if (kind === 'cushion') {
            // Thrown up by the landing.
            const s = i % 2 ? 1 : -1;
            it.from = T.LAND + r() * 0.12; it.fly = 0.8 + r() * 0.6;
            it.x0 = s * (30 + r() * 60); it.y0 = -628 + (r() - 0.5) * 70; it.z0 = 44;
            x = s * (120 + r() * 330); y = -470 - r() * 330;
          } else if (kind === 'plank') {
            it.from = T.BREACH + r() * 0.3; it.fly = 0.7 + r() * 0.5;
            it.x0 = (r() - 0.5) * 320; it.y0 = SY - 4; it.z0 = 110 + r() * 210;
            x = clamp(it.x0 * 1.6 + (r() - 0.5) * 160, -560, 560); y = -415 - r() * 190;
            if (Math.abs(x) < 95) x = x < 0 ? -110 : 110;
          } else {
            // Washed in over the sill: it surfaces in the foam at the foot of the stage.
            it.from = T.LAND + 3 + i * (kind === 'can' ? 7 : 4.3) + r() * 3; it.fly = 0; it.grow = 1.2;
            x = (r() < 0.5 ? -1 : 1) * (60 + r() * 220); y = -412;
          }
          it.x1 = x; it.y1 = y; it.start = it.from + it.fly;
          list.push(it);
        }
        const mesh = new THREE.InstancedMesh(geo[kind], mat, K.n);
        mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.visible = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.root.add(mesh);
        this.float[kind] = { mesh, list, K, N };
      }
      // The way each drifts goes by how high the water stands, and that by the level of the match (src/boss.js).
      this.drift = () => {
        const high = T.LEVELS.join();
        if (high === this.drifted) return;
        this.drifted = high;
        for (const kind in this.float) for (const it of this.float[kind].list) {
          const K = FLOTSAM[kind]; let x = it.x1, y = it.y1;
          for (let j = 0; j < N; j++) {
            it.path[j * 2] = x; it.path[j * 2 + 1] = y;
            const t = it.start + j * STEP, lv = T.level(t), k = fl.at(x, y);
            if (lv < fl.floor[k] + K.draft * 0.7) continue;
            const sp = 9 + 62 * Math.exp(-fl.D[k] / 800), e = 7 + 5 * Math.exp(-fl.D[k] / 500);
            const nx = x + (fl.dx[k] * sp + Math.sin(t * 0.21 + it.ph) * e + Math.sin(t * 0.083 + it.ph * 3) * 5) * STEP;
            const ny = y + (fl.dy[k] * sp + Math.cos(t * 0.17 + it.ph * 2) * e + Math.cos(t * 0.071 + it.ph) * 5) * STEP;
            if (!blocked(nx, ny, lv, K.draft)) { x = nx; y = ny; }
            else if (!blocked(nx, y, lv, K.draft)) x = nx;
            else if (!blocked(x, ny, lv, K.draft)) y = ny;
          }
        }
      };
      this.drift();
      this.dummy = new THREE.Object3D();
    }

    // ---- the ship ----
    buildShip(kit) {
      const THREE = this.THREE;
      this.ship = null;
      try {
        const m = RH.ferry && RH.ferry.model ? RH.ferry.model(THREE, kit) : null;
        if (!m || !m.root) return;
        // Only what is on this side of the screen is there: she comes out of the picture.
        const plane = [new THREE.Plane(new THREE.Vector3(0, 0, -1), SY * M)];
        for (const q of m.materials || []) { q.clippingPlanes = plane; q.clipShadows = true; }
        const meshes = [];
        m.root.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { o.castShadow = false; meshes.push([o, o.frustumCulled]); } });
        m.root.visible = false;
        this.root.add(m.root);
        this.ship = m;
        this.shipMeshes = meshes;
      } catch (err) { console.error(err); this.ship = null; }
    }
    // The clipped materials can only be compiled by drawing them: two frames as a speck under the floor, long
    // before she is due, so the breach does not hitch.
    warmShip() {
      const S = this.ship;
      if (!S) this.warm = 3;
      if (this.warm > 2) return;
      this.warm++;
      const go = this.warm <= 2;
      for (const [o, cull] of this.shipMeshes) o.frustumCulled = go ? false : cull;
      S.root.visible = go;
      S.root.scale.setScalar(go ? 0.0001 : 1);
      S.root.position.set(0, -20, -12);
      if (go) this.root.visible = true;
    }

    // ---- throwing things ----
    // One drop. x, y, z in sim units, velocity in metres a second along sim x, y and up; floor: where it dies.
    drop(kind, x, y, z, vx, vy, vz, life, size, floor) {
      const i = this.dropNext;
      this.dropNext = (i + 1) % DROPS;
      if (kind === 0) {
        const h = (z - (floor || 0)) * M;
        if (h <= 0) return;
        life = Math.min(life, (vz + Math.sqrt(vz * vz + 19.6 * h)) / 9.8);
      }
      this.dropP.setXYZ(i, x * M, z * M, y * M);
      this.dropV.setXYZ(i, vx, vz, vy);
      this.dropI.setXYZW(i, this.t, life, size, kind);
      this.dropDirty = true;
    }
    ring(x, y, size, strength, life) {
      const i = this.ringNext;
      this.ringNext = (i + 1) % RINGS;
      this.ringR.setXYZW(i, x, y, this.t, life);
      this.ringS.setXY(i, size, strength);
      this.ringR.needsUpdate = this.ringS.needsUpdate = true;
    }
    mist(x, y, z, vx, vy, vz, size, end, life, alpha, color) {
      this.fx.smoke.add(x * M, z * M, y * M, vx, vz, vy, { color: color || 0xb4c4c4, size, end, life, alpha, drag: 1.5, gravity: color ? 0.5 : 0.25, soft: true });
    }
    // A body, or something heavy, hitting the water: a crown of drops and a double ring.
    splash(x, y, z, k) {
      const n = Math.round(12 + 34 * k);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = rnd(0.5, 2.2) * (0.6 + k * 0.7);
        this.drop(0, x + Math.cos(a) * 9, y + Math.sin(a) * 9, z + 1, Math.cos(a) * v, Math.sin(a) * v, rnd(1.2, 4.2) * (0.5 + 0.6 * k), 2, rnd(0.012, 0.034), z);
      }
      for (let i = 0; i < 6 + 8 * k; i++) { const a = Math.random() * TAU; this.drop(1, x, y, z + 3, Math.cos(a) * rnd(0.3, 1.4), Math.sin(a) * rnd(0.3, 1.4), rnd(0.6, 1.8), rnd(0.4, 0.9), rnd(0.12, 0.3), z); }
      this.ring(x, y, 1.1 + k * 1.3, 0.9, 1.3 + 0.5 * k);
      this.ring(x, y, 0.7 + k * 0.7, 0.7, 0.9);
    }
    wipe() {
      this.dropI.array.fill(0);
      for (let i = 0; i < DROPS; i++) this.dropI.array[i * 4] = -1e4;
      this.dropI.needsUpdate = true;
      this.ringR.array.fill(0);
      for (let i = 0; i < RINGS; i++) { this.ringR.array[i * 4 + 2] = -1e4; this.ringR.array[i * 4 + 3] = 1; }
      this.ringR.needsUpdate = true;
    }

    // The same sum as in the shaders (SWELL).
    swell(x, y) {
      const t = this.U.uT.value, s = this.U.uSwell.value, near = Math.exp(-this.flow.D[this.flow.at(x, y)] / 330);
      const w = 0.5 * Math.sin(x * 0.021 + t * 1.1) * Math.sin(y * 0.017 - t * 0.9) + 0.3 * Math.sin(x * 0.034 + y * 0.045 - t * 1.7) + 0.2 * Math.sin(y * 0.038 - x * 0.061 - t * 2.3);
      const r = Math.sin(y * 0.055 + t * 5.1 + Math.sin(x * 0.03) * 2) * Math.sin(x * 0.047 - t * 1.3);
      return w * s.x + near * (r * s.z - s.y);
    }

    // ---- every frame ----
    update(game, dt, time) {
      const T = RH.tide, on = !!(T && game.tideOn && game.tideOn());
      if (!on) { if (this.on) this.reset(); return this.shadows(); }
      let t = game.time || 0;
      const prev = this.t < 0 ? t : this.t;
      // A guest's clock is nudged by every snapshot, a little back as often as forward. Run on evenly and drift
      // towards it, so ship, waves and drops never stutter; only a real jump is followed at once.
      if (this.t >= 0 && !game.over) { const run = prev + dt, off = t - run; if (Math.abs(off) < 0.3) t = run + off * Math.min(1, dt * 3); }
      if (t < prev - 1) this.reset();
      this.t = t;
      if (this.warm <= 2) { this.on = true; this.warmShip(); if (t < T.OMEN) return this.shadows(); }
      if (t < T.OMEN) { if (this.on) { this.reset(); this.t = t; } return this.shadows(); }
      const step = clamp(t - prev, 0, 0.1), passed = (at) => prev < at && t >= at && t - prev < 0.6 && !this.done.has(at) && !!this.done.add(at);
      this.on = true;
      this.root.visible = true;
      this.U.uT.value = t;
      this.light(t);
      this.screen(t, step);
      if (t >= T.BREACH) {
        if (passed(T.BREACH)) this.breach();
        this.water(game, t, step);
        this.sail(t, step);
        if (passed(T.LAND)) this.landed();
        this.crush(t >= T.LAND);
        this.bob(t);
        this.bodies(game, t, step);
      } else {
        this.lv = 0;
        for (const m of [this.sea, this.torn, this.petals, this.flaps, this.frame, this.scraps, this.flood, this.fall, this.wave, this.rings]) m.visible = false;
        for (const k in this.float) this.float[k].mesh.visible = false;
        if (this.ship && this.warm > 2) this.ship.root.visible = false;
        this.crush(false);
      }
      for (const e of game.events) this.event(game, e);
      this.drops.visible = true;
      if (this.dropDirty) { this.dropP.needsUpdate = this.dropV.needsUpdate = this.dropI.needsUpdate = true; this.dropDirty = false; }
      return this.shadows();
    }
    shadows() { const r = this.redraw; this.redraw = false; return r; }

    // The lamps as the water sees them, and the house power failing: dips while she pushes, a storm of flicker
    // as she comes through, then what is left of the light. world.sync sets the lamps every frame; this only
    // turns them down after it.
    light(t) {
      const T = RH.tide, w = this.world, pts = w.points || {}, om = T.omen(t), F = this.film;
      let k = 1;
      if (t < T.BREACH) k = hash(Math.floor(t * 11)) < 0.16 * om ? 0.3 : 1;
      // Slow on purpose: under three flashes a second, so it cannot trouble anyone sensitive to strobing.
      else if (t < T.LAND + 2.2) k = hash(Math.floor(t * 5)) < 0.5 ? 0.2 : 0.85;
      else k = hash(Math.floor(t * 9)) < 0.03 ? 0.2 : 0.55;
      if (k < 1) {
        if (pts.chandelier) pts.chandelier.intensity *= k;
        if (w.hemi) w.hemi.intensity *= 0.72 + 0.28 * k;
        for (const q of w.toggles || []) if (q.mat) q.mat.emissiveIntensity *= k;
        if (w.chBulb) w.chBulb.emissiveIntensity *= k;
      }
      if (t >= T.BREACH) {
        // The sea's own light falls into the house; the projector is throwing its beam into the hole.
        if (pts.screen1) pts.screen1.intensity = Math.max(pts.screen1.intensity, 95);
        if (w.beamLight) w.beamLight.intensity *= 0.3;
      }
      const U = this.U;
      if (F.tex) U.tFilm.value = F.tex;
      if (F.tint) U.uTint.value.set(F.tint.r, F.tint.g, F.tint.b);
      const glow = F.mat && typeof F.mat.emissiveIntensity === 'number' ? F.mat.emissiveIntensity : 1;
      U.uFilmK.value.set(t < T.BREACH ? glow : 1.15, t < T.BREACH ? 0 : sstep(T.BREACH, T.LAND, t), 0, 0);
      // The picture flares white as she comes through; the cloth takes it up slowly, or nothing of the tear would show.
      U.uClothK.value = glow * (t < T.BREACH ? 1 : 0.42 + 0.58 * sstep(0, 0.9, t - T.BREACH));
      const h = w.hemi ? w.hemi.intensity / (w.hemiK || 1) : 0.5;
      U.uAmb.value.set(0.085 * h, 0.1 * h, 0.125 * h);
      this.lampAt.forEach((l, i) => {
        const p = pts[l[0]];
        if (!p) { U.uLC.value[i].set(0, 0, 0); return; }
        U.uLP.value[i].copy(p.position);
        const I = p.intensity * (l[0] === 'chandelier' ? 0.33 : 1);
        U.uLC.value[i].set(p.color.r * I, p.color.g * I, p.color.b * I);
      });
      const b = 0.16 + 0.1 * h + (pts.screen1 ? Math.min(0.32, pts.screen1.intensity / 700) : 0.1);
      this.dropU.uDrop.value.set(b * 0.95, b * 1.06, b * 1.05);
    }

    // The cloth: pushed out before the breach, a torn hole with the sea in it after.
    screen(t, step) {
      const T = RH.tide, om = T.omen(t), before = t < T.BREACH, C = this.cloth;
      for (const c of this.world.curtains || []) {
        // Trembling with the hull behind them, then blown out into the house and left to swing.
        const gust = before ? 0 : Math.exp(-(t - T.BREACH) * 0.55);
        c.g.rotation.x += before ? om * 0.012 * Math.sin(t * 21 + c.phase) + om * 0.02 : 0.13 * gust + 0.035 * Math.sin(t * 1.9 + c.phase) * (0.35 + gust);
      }
      this.omen.visible = before;
      const open = before ? 0 : 1 - Math.pow(1 - clamp01((t - T.BREACH) / 0.55), 2.2);
      this.U.uOpen.value = open;
      if (C) C.mesh.visible = before;
      this.sea.visible = this.torn.visible = this.petals.visible = !before;
      this.flaps.visible = this.frame.visible = t > T.BREACH + 0.16;
      this.since.uSince.value = before ? -1 : t - T.BREACH;
      this.blades.visible = before ? om > 0.02 : t < T.BREACH + 2;
      this.scraps.visible = !before && t < T.BREACH + 23;
      this.jets.visible = true;
      if (!before) return;

      this.omenU.uOmen.value = om;
      if (C) this.bend(t, om);
      // Jets through the splits.
      const A = this.jetU.uA.value, D = this.jetU.uD.value;
      this.splits.forEach(([x, z, at, r], i) => {
        const k = clamp01((om - at) / 0.12), out = bulge(x, z, t, om);
        const v = (2.2 + 4.5 * om) * k * (0.85 + 0.15 * Math.sin(t * 9 + i * 2)), zf = 30;
        A[i].set(x * M, z * M, SY * M - out, r * k);
        D[i].set((x < 0 ? -0.35 : 0.35) * (i % 3), 0.4, -v, Math.max(0.01, (0.4 + Math.sqrt(0.16 + 19.6 * Math.max(0.05, (z - zf) * M))) / 9.8));
        // Where it strikes the boards, or past the lip the carpet.
        if (k > 0 && step > 0 && Math.random() < step * 26 * k) {
          const f = D[i].w, y = SY - (out + v * f) / M;
          this.drop(0, x + rnd(-6, 6), y + rnd(-6, 6), zf + 2, rnd(-0.9, 0.9), rnd(-1.4, 0.4), rnd(0.8, 2.4), 1, rnd(0.008, 0.02), y < -380 ? 0 : 30);
        }
      });
      if (step <= 0) return;
      // Drips off the wet cloth, and plaster shaken out of the arch above.
      if (Math.random() < step * 40 * om) this.drop(0, rnd(-230, 230) * (0.3 + om), SY - 4, rnd(80, 210), 0, -rnd(0, 0.3), 0, 2, rnd(0.01, 0.02), 30);
      const slam = Math.pow(Math.abs(Math.sin(t * 1.9)), 8);
      if (Math.random() < step * (2 + 26 * slam) * om) {
        const s = Math.random() < 0.5, x = s ? rnd(-520, 520) : (Math.random() < 0.5 ? -1 : 1) * rnd(478, 524), z = s ? rnd(392, 436) : rnd(250, 420);
        this.mist(x, SY - rnd(6, 22), z, rnd(-0.2, 0.2), -rnd(0, 0.5), -rnd(0.4, 1.2), 0.16, rnd(0.7, 1.3), rnd(1.4, 2.4), 0.4, 0xa89c88);
        if (Math.random() < 0.5) this.fx.debris.add(x * M, z * M, (SY - 12) * M, rnd(-0.4, 0.4), 0, -rnd(0, 0.8), { life: 3, floor: 30 * M, r: 0.02, spin: 9, scale: rnd(0.25, 0.7) });
      }
      if (om > 0.25 && slam > 0.93 && step > 0 && Math.random() < step * 7) this.fx.quakes.push({ x: 0, z: (SY - 60) * M, k: 0.35 * om });
    }

    // Moves the vertices of the film's own mesh, so whatever is showing on it bends with the cloth.
    bend(t, k) {
      const C = this.cloth, P = C.P.array, N = C.N.array, B = C.base, n = C.P.count, y0 = C.mesh.position.y;
      for (let i = 0; i < n; i++) P[i * 3 + 2] = B[i * 3 + 2] + bulge(-B[i * 3] / M, (y0 + B[i * 3 + 1]) / M, t, k);
      if (C.grid) {
        const W = C.cols, H = C.rows;
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
          const q = j * W + i, l = i ? q - 1 : q, r = i < W - 1 ? q + 1 : q, u = j ? q - W : q, d = j < H - 1 ? q + W : q;
          const sx = (P[r * 3 + 2] - P[l * 3 + 2]) / (P[r * 3] - P[l * 3] || 1), sy = (P[u * 3 + 2] - P[d * 3 + 2]) / (P[u * 3 + 1] - P[d * 3 + 1] || 1);
          const m = 1 / Math.sqrt(1 + sx * sx + sy * sy);
          N[q * 3] = -sx * m; N[q * 3 + 1] = -sy * m; N[q * 3 + 2] = m;
        }
        C.N.needsUpdate = true;
      }
      C.P.needsUpdate = true;
      C.bent = true;
    }
    unbend() {
      const C = this.cloth;
      if (!C) return;
      C.mesh.visible = true;
      if (!C.bent) return;
      C.P.array.set(C.base); C.N.array.set(C.nor);
      C.P.needsUpdate = C.N.needsUpdate = true;
      C.bent = false;
    }

    // The surge now: gathering (warn), running (y, H), or its wash sliding back down the rake (post).
    surgeAt(t) {
      const S = RH.tide.SURGE, g = RH.tide.surge(t), s = this.sg || (this.sg = { warn: 0, u: -1, post: -1, y: 0, h: 0, n: 0 });
      s.warn = 0; s.u = -1; s.post = -1; s.h = 0;
      if (t < S.first) return s;
      if (g) {
        s.n = g.n;
        if (g.u === undefined) { s.warn = g.warn; return s; }
        s.u = g.u; s.y = g.y; s.h = S.high * g.k * Math.min(1, 0.35 + g.u * 7);
        return s;
      }
      const n = Math.floor((t - S.first) / S.every), p = (t - S.first - n * S.every - S.warn - S.run) / 2.4;
      if (p < 0 || p >= 1) return s;
      const end = 0.25 * (0.6 + 0.1 * RH.tide.stage(t));
      s.n = n; s.post = p; s.y = S.y1 + 130 * p * p; s.h = S.high * end * Math.pow(1 - p, 1.4);
      return s;
    }

    // Flood, fall and wave.
    water(game, t, step) {
      const T = RH.tide, e = t - T.BREACH, U = this.U, s = this.surgeAt(t), stage = T.stage(t);
      // Until the water is over the shoes the first sheet is drawn at least this thick, so it can be seen to run.
      const lv = (this.lv = Math.max(T.level(t), Math.min(2.2, e * 1.1)));
      U.uLevel.value = lv;
      // How hard it pours: more each stage, held back as a surge gathers, then all at once.
      let V = sstep(0, 1.4, e) * (0.6 + 0.12 * stage), rise = 0;
      if (s.warn > 0) { V *= 1 - 0.85 * sstep(0, 0.55, s.warn); rise = 95 * Math.pow(sstep(0.1, 1, s.warn), 1.6); }
      else if (s.u >= 0) { V *= 1 + 1.1 * (1 - sstep(0.2, 1, s.u)); rise = 95 * (1 - sstep(0, 0.4, s.u)); }
      const gush = e < 3 ? 0.7 * Math.sin(Math.PI * clamp01(e / 3)) : 0;
      V += gush;
      this.V = V;
      const wet = clamp01(lv / 12);
      U.uSwell.value.set(Math.min(2.6, lv * 0.06), 9 * (s.u >= 0 ? 1 - sstep(0, 0.3, s.u) : sstep(0, 0.7, s.warn)) * wet, 5.2 * V * wet);
      this.floodU.uRun.value.set(16, 95 * (0.5 + 0.5 * V), t > T.BREACH + 42 ? 1e5 : T.spread(t));
      if (!this.floodU.tAge.value && this.world.ageTex) this.floodU.tAge.value = this.world.ageTex;
      this.flood.visible = !!this.floodU.tAge.value;

      const top = this.pourPath(t, V, lv);
      this.pourU.uPour.value.set(Math.min(1.5, V), SILL * (0.74 + 0.26 * Math.min(1, V)), clamp01(e * 4), 0);
      this.fall.visible = true;
      this.seaU.uSea.value.set(top, rise);

      const B = this.waveU.uBr.value;
      this.wave.visible = s.h > 0.5;
      B.set(s.y, s.h, s.post > 0 ? s.post : 0, s.n);
      this.rings.visible = true;
      if (step > 0) this.spray(t, step, V, lv, top, s);
    }

    // The path of the fall, sill to stalls: thrown out over the stage by the head of water behind it, running
    // over the boards, off the lip and into the flood. Fills uP with (distance from the screen, height, foam,
    // seconds since the sill) and returns the height at the sill.
    pourPath(t, V, lv) {
      const P = this.pourU.uP.value, dd = 232 / 62;
      const slop = 4 * Math.sin(t * 1.1) + 2.5 * Math.sin(t * 1.93 + 1);
      const top = Math.max(76 + 27 * V + slop * Math.min(1, V), lv + 5 + 9 * V);
      let d = 0, z = top, vz = 0, vd = Math.max(60, 66 + 118 * V), foam = 0.2, tau = 0;
      for (let i = 0; i <= 62; i++) {
        if (i % 2 === 0) P[i / 2].set(d, z, foam, tau);
        const dt = dd / vd;
        vz -= G * dt; z += vz * dt; d += dd; tau += dt;
        const stage = d < 98.5, ground = stage ? Math.max(30, lv) : d < 158.5 ? lv : Math.max(lv, Math.min(54, 6 * Math.ceil((d - 158.5) / 44)));
        const sheet = ground + (stage ? 3 + 8 * V : 2 + 4 * V);
        if (z < sheet) {
          if (vz < -50) { foam = 1; if (stage) this.hitA = d; else this.hitB = d; }
          z = sheet; vz = 0; vd = Math.max(vd * 0.985, 60);
        }
        foam = Math.max(0.24, foam * 0.966);
      }
      return top;
    }

    // What the falling water throws up.
    spray(t, step, V, lv, top, s) {
      const many = (rate) => Math.min(60, Math.floor(rate * step + Math.random())), e = t - RH.tide.BREACH;
      const boost = e < 3 ? 3 : 1, stageTop = Math.max(30, lv);
      const dA = Math.min(96, this.hitA || 60), dB = clamp(this.hitB || 150, 110, 200);
      for (let i = many(120 * V * boost); i > 0; i--) {
        const x = rnd(-1, 1) * (SILL + dA * 0.7), far = Math.random() < 0.6;
        const y = SY - (far ? dB : dA) + rnd(-12, 12), z = (far ? lv : stageTop) + 5;
        this.drop(0, far ? x * 1.25 : x, y, z, rnd(-1.6, 1.6), rnd(-3.2, 0.6), rnd(1, 4.6) * (0.7 + 0.4 * V), 1.6, rnd(0.012, 0.036), far ? lv : stageTop);
      }
      for (let i = many(34 * V * boost); i > 0; i--) this.drop(1, rnd(-290, 290), SY - dB + rnd(-16, 16), lv + 6, rnd(-0.6, 0.6), -rnd(0, 2), rnd(0.8, 2.6), rnd(0.5, 1), rnd(0.14, 0.38), lv);
      // Drops thrown off the sill itself.
      for (let i = many(40 * V); i > 0; i--) this.drop(0, rnd(-SILL, SILL), SY - 4, top + rnd(-4, 6), rnd(-0.5, 0.5), -rnd(1.5, 5), rnd(0.2, 2.2), 1.6, rnd(0.01, 0.026), lv);
      for (let i = many(9 * V * boost); i > 0; i--) this.mist(rnd(-300, 300), SY - dB + rnd(-30, 20), lv + 14, rnd(-0.4, 0.4), -rnd(0.3, 1.3), rnd(0.4, 1.3), 0.5, rnd(1.6, 3), rnd(1.4, 2.6), 0.16);
      if (s.u >= 0 && s.h > 6) {
        // Spindrift off the crest, and foam thrown ahead of its foot.
        const base = Math.max(lv, clamp((-440 - s.y) / 44 * 6 + 6, 0, 60)), sp = 5 + 9 * (1 - s.u);
        for (let i = many(420 * s.h / 44); i > 0; i--) this.drop(0, rnd(-610, 610), s.y - rnd(0, 34), base + s.h * rnd(0.5, 1.05), rnd(-1, 1), -rnd(0.4, 1.1) * sp, rnd(0.4, 3.4), 1.4, rnd(0.012, 0.04), base);
        for (let i = many(110 * s.h / 44); i > 0; i--) this.drop(1, rnd(-610, 610), s.y - rnd(10, 40), base + rnd(3, 14), rnd(-0.6, 0.6), -rnd(0.3, 0.8) * sp, rnd(0.5, 2), rnd(0.5, 0.9), rnd(0.18, 0.5), base);
      }
      if (s.u >= 0 && s.u < 0.12) for (let i = many(500); i > 0; i--) this.drop(0, rnd(-SILL, SILL), SY - 6, rnd(80, top + 70), rnd(-2.5, 2.5), -rnd(4, 13), rnd(0, 5), 2, rnd(0.016, 0.05), lv);
    }

    // The moment the cloth goes.
    breach() {
      const lv = this.lv;
      for (let i = 0; i < 480; i++) {
        const a = Math.random() * TAU, R = holeR(a) * Math.sqrt(Math.random()) * 0.9, x = Math.cos(a) * R, z = Math.max(74, HZ + Math.sin(a) * R);
        this.drop(0, x, SY - 5, z, x * 0.02 + rnd(-2, 2), -rnd(3, 19), rnd(-1, 6.5), 2.4, rnd(0.014, 0.06), lv);
      }
      for (let i = 0; i < 90; i++) this.drop(1, rnd(-200, 200), SY - 8, rnd(80, 340), rnd(-2, 2), -rnd(3, 15), rnd(0, 3), rnd(0.6, 1.2), rnd(0.25, 0.7), lv);
      for (let i = 0; i < 34; i++) this.mist(rnd(-210, 210), SY - 12, rnd(80, 350), rnd(-1.6, 1.6), -rnd(2, 10), rnd(-0.3, 1.6), rnd(0.5, 1), rnd(2.4, 4.6), rnd(1.2, 2.4), 0.34);
      for (let i = 0; i < 16; i++) this.mist(rnd(-430, 430), SY - 20, rnd(330, 430), rnd(-0.8, 0.8), -rnd(0.5, 3), -rnd(0.2, 1.2), 0.5, rnd(1.6, 3), rnd(1.8, 3), 0.42, 0xa89c88);
      for (let i = 0; i < 16; i++) this.fx.debris.add(rnd(-5, 5), rnd(2, 9), SY * M - 0.2, rnd(-3, 3), rnd(0, 5), -rnd(4, 14), { life: 4, floor: 0.1, r: 0.04, spin: 14, scale: rnd(0.7, 2) });
      this.fx.quakes.push({ x: 0, z: -9, k: 2.4 });
    }

    // Her nose hits the floor.
    landed() {
      const F = RH.tide.FERRY.rest, lv = Math.max(this.lv, 24);
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * TAU, v = rnd(2, 7);
        this.mist(Math.cos(a) * 70, F.y + Math.sin(a) * 50, 26 + rnd(0, 20), Math.cos(a) * v, Math.sin(a) * v, rnd(0.3, 2.4), rnd(0.5, 1), rnd(2.2, 4), rnd(1.6, 3), 0.45, i % 3 ? 0x9a8c74 : 0xb4c4c4);
      }
      for (let i = 0; i < 260; i++) {
        const a = Math.random() * TAU, v = rnd(2, 8);
        this.drop(0, Math.cos(a) * 66, F.y + Math.sin(a) * 40, lv + 6, Math.cos(a) * v, Math.sin(a) * v, rnd(2, 8), 2.4, rnd(0.014, 0.05), lv);
      }
      for (let i = 0; i < 24; i++) { const a = Math.random() * TAU, v = rnd(2, 7); this.fx.debris.add(Math.cos(a) * 1.8, 0.9, F.y * M + Math.sin(a) * 1.2, Math.cos(a) * v, rnd(2, 6), Math.sin(a) * v, { life: 5, floor: 0.6, r: 0.04, spin: 16, scale: rnd(0.8, 2.2) }); }
      for (let i = 0; i < 46; i++) { const a = Math.random() * TAU, v = rnd(2, 8); this.fx.sparks.add(Math.cos(a) * 1.6, 0.9, F.y * M + Math.sin(a), Math.cos(a) * v, rnd(1, 5), Math.sin(a) * v, { color: 0xffb868, life: rnd(0.3, 0.9), len: 0.04 }); }
      this.fx.quakes.push({ x: 0, z: F.y * M, k: 3 });
    }

    // The ship, where the clock says she is; her wash on the way in, and the sea running out of her after.
    sail(t, step) {
      const T = RH.tide, p = T.ship(t), S = this.ship, A = this.jetU.uA.value, D = this.jetU.uD.value;
      if (!p) return;
      if (S && this.warm > 2) {
        S.root.visible = true;
        S.root.scale.setScalar(1);
        S.root.position.set(p.x * M, p.z * M, p.y * M);
        // Lean about her own length first, then nose down: the order three.js applies x and z in.
        S.root.rotation.set(-p.pitch, 0, -p.roll);
        S.root.updateMatrixWorld(true);
        const since = t - T.LAND;
        const lamp = t < T.LAND ? (hash(Math.floor(t * 16)) < 0.2 ? 0.4 : 1) : since < 2 ? (hash(Math.floor(t * 18)) < 0.55 ? 0.05 : 0.8) : 0.5 * (hash(Math.floor(t * 7)) < 0.07 ? 0.2 : 1);
        if (S.update) {
          try { S.update(t, { lamp, screw: since < 0 ? 1 : Math.exp(-since * 0.45), wet: since < 0 ? 1 : 0.35 + 0.65 * Math.exp(-since / 25) }); }
          catch (err) { if (!this.moaned) { this.moaned = true; console.error(err); } }
        }
      }
      // Off her scuppers and out of the hawse: hard at first, then a trickle for as long as she lies there.
      const since = t - T.LAND, drain = since < 0 ? 0 : 0.2 + 0.8 * Math.exp(-since / 14), cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), cr = Math.cos(p.roll), sr = Math.sin(p.roll);
      this.drains.forEach(([side, h, along], i) => {
        // Her frame to the hall: x' = x cos + y sin (roll to starboard), then the pitch about x.
        const lx = side * Math.min(2.18, 0.5 + along * 0.62), x1 = lx * cr + h * sr, y1 = -lx * sr + h * cr;
        const x = p.x * M + x1, y = p.z * M + y1 * cp + along * sp, z = p.y * M - y1 * sp + along * cp;
        const flicker = 0.75 + 0.25 * Math.sin(t * 1.3 + i * 2.1), r = z > SY * M ? 0 : 0.055 * drain * flicker;
        const fall = Math.max(0.03, y - this.lv * M);
        A[i].set(x, y, z, r);
        D[i].set(side * (0.5 + 1.5 * drain), 0.1, -0.2, (0.1 + Math.sqrt(0.01 + 19.6 * fall)) / 9.8);
        if (r > 0.004 && step > 0 && Math.random() < step * 22 * drain) this.drop(0, (x + side * (0.5 + 1.5 * drain) * D[i].w) / M + rnd(-5, 5), z / M + rnd(-5, 5), this.lv + 3, rnd(-1, 1), rnd(-1, 1), rnd(0.8, 2.4), 1, rnd(0.01, 0.024), this.lv);
      });
      // The bow wave she carries out of the picture with her.
      if (step > 0 && t < T.LAND) {
        const n = Math.min(50, Math.floor(620 * step + Math.random()));
        for (let i = 0; i < n; i++) {
          const s = Math.random() < 0.5 ? -1 : 1, back = rnd(0, 150), y = p.y + back * cp, z = p.z + rnd(20, 90) + back * sp;
          if (y < SY - 2) this.drop(0, s * Math.min(88, 14 + back * 0.6), y, z, s * rnd(1, 6), -rnd(1, 9), rnd(-0.5, 5), 2, rnd(0.014, 0.05), this.lv);
        }
        if (Math.random() < step * 30) this.mist(rnd(-90, 90), Math.min(SY - 10, p.y + 60), p.z + rnd(10, 90), rnd(-1.5, 1.5), -rnd(1, 5), rnd(0, 1), 0.6, rnd(2, 3.4), rnd(1, 1.8), 0.24);
      }
    }

    // Everything afloat, each at its place on its own journey.
    bob(t) {
      const d = this.dummy, fl = this.flow, T = RH.tide;
      for (const kind in this.float) {
        const F = this.float[kind], K = F.K;
        let any = false;
        F.list.forEach((it, i) => {
          const u = t - it.from;
          if (u < 0) { d.position.set(0, -30, 0); d.scale.setScalar(0.0001); d.rotation.set(0, 0, 0); d.updateMatrix(); F.mesh.setMatrixAt(i, d.matrix); return; }
          any = true;
          let x, y, z, rx = 0, rz = 0, yaw = it.yaw;
          if (u < it.fly) {
            const k = u / it.fly, z1 = fl.floor[fl.at(it.x1, it.y1)] + K.lie;
            x = lerp(it.x0, it.x1, k); y = lerp(it.y0, it.y1, k);
            // Thrown so that it comes down on z1 at the end of its flight.
            z = lerp(it.z0, z1, k) + 0.5 * G * it.fly * it.fly * k * (1 - k);
            rx = (1 - k) * 9 * (it.spin > 0 ? 1 : -1); rz = (1 - k) * 5;
          } else {
            const f = Math.min(F.N - 1.001, (u - it.fly) / STEP), j = Math.floor(f), k = f - j, q = it.path;
            x = lerp(q[j * 2], q[j * 2 + 2], k); y = lerp(q[j * 2 + 1], q[j * 2 + 3], k);
            const ground = fl.floor[fl.at(x, y)] + K.lie, lv = this.lv, afloat = clamp01((lv - (ground - K.lie) - K.draft * 0.6) / 2);
            z = Math.max(ground, afloat > 0 ? lv + this.swell(x, y) + Math.sin(t * 1.6 + it.ph) * 0.5 + (kind === 'cushion' ? 0.4 : 0) : ground);
            rx = afloat * (0.11 * Math.sin(t * 1.1 + it.ph) + 0.05 * Math.sin(t * 2.3 + it.ph * 2));
            rz = afloat * 0.12 * Math.sin(t * 0.9 + it.ph * 3);
            yaw += afloat * (Math.sin(t * 0.13 + it.ph) * 1.4 + it.spin * (t - it.start) * 0.4);
            if (it.grow) z -= 8 * (1 - sstep(0, it.grow, u));
          }
          d.position.set(x * M, z * M, y * M);
          d.rotation.set(rx, yaw, rz);
          d.scale.setScalar(1);
          d.updateMatrix();
          F.mesh.setMatrixAt(i, d.matrix);
        });
        F.mesh.visible = any && t >= T.BREACH;
        F.mesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Rings and spray round whoever wades or swims, bubbles from whoever is under.
    bodies(game, t, step) {
      if (step <= 0) return;
      const lv = this.lv;
      for (let i = 0; i < game.players.length; i++) {
        const p = game.players[i];
        let w = this.wades[i];
        if (!w) this.wades[i] = w = { t: 0 };
        w.t -= step;
        if (!p.alive || p.z > lv + 1 || p.veh >= 0 || lv < 1) continue;
        const v = Math.hypot(p.vx || 0, p.vy || 0), deep = lv - p.z, head = p.z + RH.eyeOf(p) + 6 < lv;
        if (head) {
          if (Math.random() < step * 7) this.drop(2, p.x + rnd(-5, 5), p.y + rnd(-5, 5), p.z + 60, 0, 0, rnd(0.35, 0.6), clamp((lv - p.z - 60) * M / 0.5, 0.15, 2.5), rnd(0.02, 0.05), 0);
          continue;
        }
        if (w.t <= 0 && v > 25) {
          w.t = clamp(34 / v, 0.12, 0.6);
          this.ring(p.x + rnd(-5, 5), p.y + rnd(-5, 5), 0.5 + 0.5 * clamp01(v / 230), 0.35 + 0.45 * clamp01(v / 230) * clamp01(deep / 10), 1.1);
          const n = Math.floor(clamp01(v / 230) * 7 * clamp01(deep / 8));
          for (let k = 0; k < n; k++) this.drop(0, p.x + rnd(-8, 8), p.y + rnd(-8, 8), lv + 1, (p.vx || 0) * M * rnd(0.3, 1) + rnd(-0.8, 0.8), (p.vy || 0) * M * rnd(0.3, 1) + rnd(-0.8, 0.8), rnd(0.6, 2.4), 1, rnd(0.01, 0.024), lv);
        } else if (w.t <= 0 && deep > 6) { w.t = 1.3; this.ring(p.x, p.y, 0.55, 0.25, 1.6); }
      }
    }

    event(game, e) {
      const p = e.id >= 0 ? game.players[e.id] : null, lv = this.lv;
      if (e.type === 'splash' && lv > 0.5) {
        const x = e.x !== undefined ? e.x : p && p.x, y = e.y !== undefined ? e.y : p && p.y;
        if (x !== undefined && x !== null) this.splash(x, y, lv, clamp(e.k === undefined ? 0.6 : e.k, 0.15, 1.6));
      } else if (e.type === 'stroke' && p && lv > 0.5) {
        // Swimming ahead it is where the arm goes in: the left hand and the gun's side in turn (src/skeleton.js), told by
        // the way swum, to the nearest stroke (a guest sees the others a little late). Any other way, round the body.
        const c = Math.cos(p.aim), s = Math.sin(p.aim), v = Math.hypot(p.vx || 0, p.vy || 0), ahead = v > 25 && (p.vx * c + p.vy * s) / v > 0.5;
        const side = Math.round((p.walk || 0) / 90) % 2 ? 8 : -8, x = ahead ? p.x + c * 19 - s * side : p.x, y = ahead ? p.y + s * 19 + c * side : p.y, r = ahead ? 5 : 10;
        this.ring(x, y, 0.8, 0.6, 1.2);
        if (p.z + RH.eyeOf(p) > lv - 4) for (let k = 0; k < 9; k++) this.drop(0, x + rnd(-r, r), y + rnd(-r, r), lv + 2, rnd(-1.2, 1.2), rnd(-1.2, 1.2), rnd(0.8, 2.2), 1, rnd(0.01, 0.024), lv);
      } else if (e.type === 'drowning' && p) {
        for (let k = 0; k < 14; k++) this.drop(2, p.x + rnd(-6, 6), p.y + rnd(-6, 6), p.z + 58, rnd(-0.15, 0.15), rnd(-0.15, 0.15), rnd(0.35, 0.8), clamp((lv - p.z - 58) * M / 0.55, 0.2, 2.5), rnd(0.02, 0.07), 0);
      }
    }

    // ---- the eye ----
    // Called right before the hall is drawn with this camera: under the surface it is green-black and short.
    eye(camera, game) {
      if (!this.on || this.lv <= 0.5 || !this.fog0) { this.dry(); return; }
      const x = camera.position.x / M, y = camera.position.z / M, z = camera.position.y / M;
      const h = this.lv + this.swell(x, y), dy = z - h;
      if (dy > 5 || Math.abs(x) > this.arena.w / 2 || Math.abs(y) > this.arena.h / 2) { this.dry(); return; }
      const near = Math.exp(-this.flow.D[this.flow.at(x, y)] / 900);
      // Darker the deeper the eye is, a little green light left near the hall.
      const k = (0.55 + 0.45 * Math.exp(dy / 45)) * (0.7 + 0.5 * near);
      this.murk.setRGB(0.0052 * k, 0.0175 * k, 0.0148 * k);
      this.eyeU.uMurk.value.set(this.murk.r, this.murk.g, this.murk.b);
      this.eyeU.uUnder.value = dy < 0 ? 1 : 0;
      this.lens.visible = true;
      const S = this.scene;
      if (dy < 0) {
        S.fog.color.copy(this.murk);
        S.fog.density = 0.2;
        if (this.back0) S.background.copy(this.murk);
        this.wetFog = true;
      } else this.air();
    }
    air() {
      if (!this.wetFog) return;
      this.wetFog = false;
      this.scene.fog.color.copy(this.fog0.c);
      this.scene.fog.density = this.fog0.d;
      if (this.back0 && this.scene.background && this.scene.background.isColor) this.scene.background.copy(this.back0);
    }
    dry() { this.lens.visible = false; this.air(); }

    pointScale(s) { this.dropU.uScale.value = s; }

    // Back to a dry, whole house.
    reset() {
      if (this.drift) this.drift();
      this.air();
      this.unbend();
      this.crush(false);
      this.root.visible = false;
      for (const o of this.root.children) o.visible = false;
      if (this.ship) { this.ship.root.scale.setScalar(1); if (this.shipMeshes) for (const [o, cull] of this.shipMeshes) o.frustumCulled = cull; }
      this.wipe();
      this.lv = 0;
      this.t = -1;
      this.done.clear();
      this.U.uOpen.value = 0;
      this.U.uLevel.value = 0;
      this.hitA = this.hitB = 0;
      for (const w of this.wades) w.t = 0;
      this.on = false;
    }
    // The scene around it is freed by view.js (geometries, materials and the textures they hold).
    dispose() {
      this.reset();
      this.flow = null;
      this.seats.length = 0;
    }
  }

  RH.TideView = TideView;
})(globalThis.RH = globalThis.RH || {});
