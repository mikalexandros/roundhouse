// Cloudhouse: a cloister of cloud on top of the clouds. Every wall, column, arch and stair is a box or a drum of the layout
// (layouts/gen-nimbus.js) drawn as a carved bank of cumulus: heaped, creased, with a scroll cut into its ends and a skirt
// that runs out into the floor. The floor has no end: past the last wall it swells into hills and those into the sky.
// More of it hangs overhead, with the sky between. A few thin hoops of gold are all that is not cloud.
// The hour of the day follows the spirit (src/spirit.js): morning, gold, rose, night with stars, and the glory.
//
// Contract (as src/beach.js): RH.World hands over here when arena.layout.theme === 'nimbus'. Nothing here changes the game.
(function (RH) {
  'use strict';

  const M = 1 / 40, TAU = Math.PI * 2;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
  const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // Where the sunlight comes from (three.js axes).
  const SUN = (() => { const v = [-0.66, 0.5, 0.56], l = Math.hypot(...v); return v.map((c) => c / l); })();

  // ---- The hours --------------------------------------------------------------------------------------
  // zen, mid, hor: the sky from overhead to the horizon. lit, shade, deep: cloud in the sun, out of it, and in its
  // creases, blush: between sun and shade. rim: light that comes through an edge. sun: the disc and its glow. star: how many stars are out.
  const HOURS = [
    { zen: 0x1c58a8, mid: 0x5d9fd8, hor: 0xf2dcc4, lit: 0xfff3df, blush: 0xdcd6e6, shade: 0x93a7d6, deep: 0x6079b4, rim: 0xfffbf0, sun: 0xfff0c8, star: 0, key: 3.3, fill: 2.3 },
    { zen: 0x2b5c9f, mid: 0x88a9c8, hor: 0xffcf92, lit: 0xffe6bc, blush: 0xe6bfae, shade: 0x9c9bc6, deep: 0x6c6aa2, rim: 0xffdf9a, sun: 0xffcf7a, star: 0, key: 3.3, fill: 2.1 },
    { zen: 0x2a3078, mid: 0x9a70a6, hor: 0xff9b76, lit: 0xffbb9c, blush: 0xd28ea4, shade: 0x8178b4, deep: 0x4e4a8e, rim: 0xffb07c, sun: 0xff8a58, star: 0.25, key: 2.9, fill: 1.9 },
    { zen: 0x0a0f30, mid: 0x26316a, hor: 0x8d5c8c, lit: 0x949ad2, blush: 0x6b70b4, shade: 0x4c5599, deep: 0x2a3068, rim: 0xcabfff, sun: 0xc4a2e0, star: 1, key: 2.2, fill: 1.75 },
    { zen: 0x141646, mid: 0x5a4580, hor: 0xffcb86, lit: 0xffe9bd, blush: 0xe2a594, shade: 0x7c6cae, deep: 0x443f7c, rim: 0xfff0bc, sun: 0xffd27a, star: 0.75, key: 2.9, fill: 1.9 },
  ];
  const KEYS = ['zen', 'mid', 'hor', 'lit', 'blush', 'shade', 'deep', 'rim', 'sun'];

  // ---- Heaps ------------------------------------------------------------------------------------------
  const h3 = (x, y, z) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483629)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  // Round heads packed against one another, with a crease between them: 1 on top of a head, 0 in the crease.
  function heap(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    let best = 9;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = X + i, b = Y + j, c = Z + k;
      const dx = a + 0.15 + 0.7 * h3(a, b, c) - x, dy = b + 0.15 + 0.7 * h3(a + 57, b, c) - y, dz = c + 0.15 + 0.7 * h3(a, b + 91, c) - z, d = dx * dx + dy * dy + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(Math.max(0, 1 - best / 0.92));
  }

  // Collects cloud: closed skins, one after the other, in metres (three.js axes).
  class Heaper {
    constructor(THREE) { this.THREE = THREE; this.p = []; this.n = []; this.c = []; this.i = []; }
    // A skin of nu by nv squares; at(u, v) gives [x, y, z, crease]. Welded round where wrap says so.
    skin(nu, nv, at, flip) {
      const o = this.p.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = at(i / nu, j / nv); this.p.push(q[0], q[1], q[2]); this.n.push(0, 0, 0); this.c.push(q[3]); }
      const w = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = o + j * w + i, b = a + 1, c = a + w, d = c + 1;
        if (flip) this.i.push(a, b, c, b, d, c); else this.i.push(a, c, b, b, c, d);
      }
    }
    // How far cloud stands out at a place with normal n; foot: its distance from the floor it grows out of (or none).
    out(x, y, z, ny, k, foot) {
      const b1 = heap(x * 0.92, y * 0.92, z * 0.92), b2 = heap(x * 2.3 + 9, y * 2.3, z * 2.3);
      const flat = ny > 0.6 ? 0.55 : 1;
      let d = (-0.24 + 0.34 * b1 + 0.13 * b2) * k * flat;
      if (foot !== undefined && ny < 0.6) d += 0.36 * smooth(1 - foot / 0.6) * (0.3 + 0.7 * b1) * k;
      return [d, clamp01(0.06 + 0.6 * b1 + 0.42 * b2)];
    }
    // A bank of cloud: a shape with heads swelling out of it, melted together, then skinned.
    // o: { x, y, a: where its middle is (sim) and how it is turned, half: [w, h, d] half sizes, lo, top (metres),
    //   shape(x, y, z): how far outside the plain shape a place is, heads: [[x, y, z, r], ...], scroll, flat: a floor on top }
    bank(o) {
      const E = o.cell || 0.15, pad = 0.75, [W, , D] = o.half, lo = o.lo, top = o.top, a = ((o.a || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), X0 = o.x * M, Z0 = o.y * M;
      const nx = Math.ceil((2 * (W + pad)) / E) + 1, ny = Math.ceil((top - lo + 2 * pad) / E) + 1, nz = Math.ceil((2 * (D + pad)) / E) + 1, ox = -W - pad, oy = lo - pad, oz = -D - pad;
      const F = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i;
      for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) F[n] = o.shape(ox + i * E, oy + j * E, oz + k * E);
      for (const [hx, hy, hz, r] of o.heads) {
        const R = r + 0.42, i0 = Math.max(0, Math.floor((hx - R - ox) / E)), i1 = Math.min(nx - 1, Math.ceil((hx + R - ox) / E)), j0 = Math.max(0, Math.floor((hy - R - oy) / E)), j1 = Math.min(ny - 1, Math.ceil((hy + R - oy) / E)), k0 = Math.max(0, Math.floor((hz - R - oz) / E)), k1 = Math.min(nz - 1, Math.ceil((hz + R - oz) / E));
        for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const dx = ox + i * E - hx, dy = oy + j * E - hy, dz = oz + k * E - hz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - r, n = at(i, j, k), f = F[n], q = 0.13;
          const h = clamp01(0.5 + (0.5 * (f - d)) / q); F[n] = f * (1 - h) + d * h - q * h * (1 - h);
        }
      }
      for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) {
        if (F[n] > 0.5 || F[n] < -0.4) continue;
        const x = ox + i * E, y = oy + j * E, z = oz + k * E, wx = X0 + x * c - z * s, wz = Z0 + x * s + z * c, flat = o.flat && y > top - 0.3 ? 0 : 1;
        F[n] -= flat * (0.13 * heap(wx * 2.1 + 9, y * 2.1, wz * 2.1) - 0.05);
        if (o.scroll && Math.abs(z) > D - 0.45) { // a wave rolled up on itself at both ends of the long sides
          const R = Math.min(1.05, (top - lo) * 0.4, W * 0.8), sx = x < 0 ? -1 : 1, ux = (x - sx * (W - R * 0.95)) * sx, uy = y - (top - R * 1.02), rr = Math.hypot(ux, uy);
          if (rr < R * 1.25) { const turn = Math.atan2(uy, ux) / TAU, f = rr / 0.36 - turn, w = Math.cos((f - Math.floor(f) - 0.5) * TAU), e = smooth((R * 1.25 - rr) / 0.3); F[n] = F[n] * (1 - e) + e * (Math.abs(z) - D - 0.08 - 0.1 * w - 0.14 * (1 - rr / R)); }
        }
        if (o.flat) F[n] = Math.max(F[n], y - top);
      }
      const val = (x, y, z) => { // the field between its points
        const u = Math.max(0, Math.min(nx - 1.001, (x - ox) / E)), v = Math.max(0, Math.min(ny - 1.001, (y - oy) / E)), w = Math.max(0, Math.min(nz - 1.001, (z - oz) / E)), i = u | 0, j = v | 0, k = w | 0, f = u - i, g = v - j, h = w - k, n = at(i, j, k), q = nx, t = nx * ny;
        return ((F[n] * (1 - f) + F[n + 1] * f) * (1 - g) + (F[n + q] * (1 - f) + F[n + q + 1] * f) * g) * (1 - h) + ((F[n + t] * (1 - f) + F[n + t + 1] * f) * (1 - g) + (F[n + t + q] * (1 - f) + F[n + t + q + 1] * f) * g) * h;
      };
      // One corner in every cell the skin runs through, in the middle of where it crosses the edges.
      const id = new Int32Array(nx * ny * nz).fill(-1), base = this.p.length / 3, ST = [1, nx, nx * ny]; let count = 0;
      const floorY = lo - 0.02;
      for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) { if (oy + (j + 1) * E < floorY) continue; for (let i = 0; i < nx - 1; i++) {
        const n = at(i, j, k); let m = 0; const v = [];
        for (let q = 0; q < 8; q++) { const f = F[n + (q & 1) + (q & 2 ? nx : 0) + (q & 4 ? nx * ny : 0)]; v.push(f); if (f < 0) m |= 1 << q; }
        if (m === 0 || m === 255) continue;
        let x = 0, y = 0, z = 0, e = 0;
        for (let q = 0; q < 8; q++) for (let b = 1; b < 8; b <<= 1) { if (q & b) continue; const u = v[q], w = v[q | b]; if (u < 0 === w < 0) continue; const t = u / (u - w); x += (q & 1) + (b === 1 ? t : 0); y += ((q >> 1) & 1) + (b === 2 ? t : 0); z += ((q >> 2) & 1) + (b === 4 ? t : 0); e++; }
        const px = ox + (i + x / e) * E, py = oy + (j + y / e) * E, pz = oz + (k + z / e) * E, g = 0.06;
        let gx = val(px + g, py, pz) - val(px - g, py, pz), gy = val(px, py + g, pz) - val(px, py - g, pz), gz = val(px, py, pz + g) - val(px, py, pz - g); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
        // How open it is round here: the field a hand and an arm's length out.
        const near = val(px + gx * 0.16, py + gy * 0.16, pz + gz * 0.16) / 0.16, wide = val(px + gx * 0.5, py + gy * 0.5, pz + gz * 0.5) / 0.5;
        id[n] = base + count++;
        this.p.push(X0 + px * c - pz * s, py, Z0 + px * s + pz * c); this.n.push(gx * c - gz * s, gy, gx * s + gz * c); this.c.push(clamp01((near * 0.4 + wide * 0.75 - 0.32) * 1.35));
      } }
      for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const n = at(i, j, k), f = F[n] < 0;
        for (let q = 0; q < 3; q++) {
          if (F[n + ST[q]] < 0 === f) continue;
          const u = ST[(q + 1) % 3], v = ST[(q + 2) % 3], A = id[n], B = id[n - u], C = id[n - u - v], G = id[n - v];
          if (A < 0 || B < 0 || C < 0 || G < 0) continue;
          if (f) this.i.push(A, B, C, A, C, G); else this.i.push(A, C, B, A, G, C);
        }
      }
    }
    // Heads over the sides and the top edge of a block w by d (metres), from lo to top. Big ones low, small ones above.
    heads(W, D, lo, top, rand, o) {
      o = o || {}; const out = [], H = top - lo, k = o.k || 1;
      for (const [L, T, along] of [[W, D, 0], [D, W, 1]]) for (const e of [-1, 1]) {
        const n = Math.round((2 * L * H) / (0.17 / (k * k) + 0.012 * H) * (o.few || 1));
        for (let i = 0; i < n; i++) {
          const u = (rand() * 2 - 1) * L, v = Math.pow(rand(), 0.9), r = (0.2 + 0.32 * Math.pow(rand(), 1.6)) * k * (1.15 - 0.3 * v), y = lo + 0.05 + v * (H - r * (o.flat ? 1.05 : 0.7)), t = e * (T - r * (0.62 + 0.3 * rand()));
          out.push(along ? [t, y, u, r] : [u, y, t, r]);
        }
      }
      if (!o.flat && top > 1) { const n = Math.round(4 * W * D * 1.6); for (let i = 0; i < n; i++) { const r = (0.24 + 0.3 * rand()) * k; out.push([(rand() * 2 - 1) * (W - 0.1), top - r * (0.55 + 0.3 * rand()), (rand() * 2 - 1) * (D - 0.1), r]); } }
      return out;
    }
    // Something round and upright: prof(v) gives [radius, height, roughness] from the foot (0) up over the top (1).
    turned(x, y, prof, nu, nv, twist) {
      const X = x * M, Y = y * M;
      this.skin(nu, nv, (u, v) => {
        const [r0, h, k, foot] = prof(v), a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), rr = r0 * (twist ? twist(a, h) : 1);
        const q = this.out(X + ca * rr, h, Y + sa * rr, 0, k, foot);
        const r = Math.max(0, rr + (r0 > 0.02 ? q[0] : 0));
        return [X + ca * r, h, Y + sa * r, twist ? clamp01(q[1] * 0.5 + 0.5 * (twist(a, h) - 0.86) / 0.24) : q[1]];
      }, false);
    }
    build(mat, parent, half) {
      const THREE = this.THREE, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('cav', new THREE.Float32BufferAttribute(this.c, 1));
      g.setIndex(this.i.length > 65535 * 3 || this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
      // Skins get their normals here; at a seam the same place has the same one.
      const P = this.p, N = this.n, I = this.i, skin = N.map((v, i) => { const j = i - (i % 3); return N[j] === 0 && N[j + 1] === 0 && N[j + 2] === 0; });
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (!skin[a]) continue;
        const x1 = P[b] - P[a], y1 = P[b + 1] - P[a + 1], z1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], y2 = P[c + 1] - P[a + 1], z2 = P[c + 2] - P[a + 2], nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
        for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
      }
      const seen = new Map();
      for (let i = 0; i < P.length; i += 3) { if (!skin[i]) continue; const key = Math.round(P[i] * 400) + ',' + Math.round(P[i + 1] * 400) + ',' + Math.round(P[i + 2] * 400), o = seen.get(key); if (o) { o[0] += N[i]; o[1] += N[i + 1]; o[2] += N[i + 2]; o.push(i); } else seen.set(key, [N[i], N[i + 1], N[i + 2], i]); }
      for (const o of seen.values()) { const l = Math.hypot(o[0], o[1], o[2]) || 1; for (let j = 3; j < o.length; j++) { N[o[j]] = o[0] / l; N[o[j] + 1] = o[1] / l; N[o[j] + 2] = o[2] / l; } }
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      const out = [];
      // Half the map is described, the other half is the same thing turned round.
      for (const turn of half ? [0, Math.PI] : [0]) { const m = new THREE.Mesh(g, mat); m.rotation.y = turn; m.castShadow = m.receiveShadow = true; parent.add(m); out.push(m); }
      this.p = []; this.n = []; this.c = []; this.i = [];
      return out;
    }
  }

  // ---- The grain of cloud: one picture that repeats, height and slope --------------------------------------
  function grain(THREE) {
    const N = 256, H = new Float32Array(N * N), W = new Float32Array(N * N);
    const lay = (n, seed, k, into) => {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x / N) * n, v = (y / N) * n, X = Math.floor(u), Y = Math.floor(v);
        let b = 9;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = (X + i + n) % n, c = (Y + j + n) % n, dx = X + i + 0.1 + 0.8 * h3(a, c, seed) - u, dy = Y + j + 0.1 + 0.8 * h3(a, c, seed + 7) - v, d = dx * dx + dy * dy; if (d < b) b = d; }
        into[y * N + x] += k * smooth(1 - b / 0.85);
      }
    };
    lay(5, 1, 0.5, H); lay(11, 2, 0.28, H); lay(23, 3, 0.15, H); lay(47, 4, 0.07, H);
    const vn = (u, v, n, s) => { const X = Math.floor(u), Y = Math.floor(v), f = u - X, g = v - Y, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), q = (i, j) => h3((X + i) % n, (Y + j) % n, s); return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, k = 0.5; for (let o = 0, n = 4; o < 5; o++, n *= 2, k *= 0.5) s += k * vn((x / N) * n, (y / N) * n, n, 40 + o); W[y * N + x] = s; }
    const d = new Uint8Array(N * N * 4), at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      d[i] = 127.5 + clamp01(0.5 + (at(x + 1, y) - at(x - 1, y)) * 2.6) * 255 - 127.5; d[i + 1] = clamp01(0.5 + (at(x, y + 1) - at(x, y - 1)) * 2.6) * 255;
      d[i + 2] = clamp01(H[y * N + x]) * 255; d[i + 3] = clamp01(W[y * N + x]) * 255;
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  }

  // ---- Shaders ------------------------------------------------------------------------------------------
  const HEAD = `
  uniform vec3 uZen, uMid, uHor, uLit, uShade, uDeep, uRim, uSunC, uBlush; uniform float uT, uStar, uDark; uniform vec4 uGold;
  const vec3 SUN = vec3(${SUN.map((v) => v.toFixed(5)).join()});
  // The sky in direction d, without its clouds.
  vec3 skyAt(vec3 d){
    float h = d.y, s = max(0., dot(d, SUN)), flat_ = max(0., dot(normalize(d.xz + 1e-4), normalize(SUN.xz)));
    vec3 hor = mix(uHor * vec3(.72, .8, 1.02), uHor, .35 + .65 * flat_);
    vec3 c = mix(hor, uMid, smoothstep(-.02, .24, h)); c = mix(c, uZen, smoothstep(.12, .82, h));
    c += uSunC * (pow(s, 5.) * .13 + pow(s, 42.) * .32);
    return c; }
  vec3 hazeAt(vec3 d){ d.y = max(d.y, .015); return skyAt(normalize(d)); }
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;

  // The baked clouds in the colours of the hour: L how much light, A how much cloud, thru how much we look into the sun.
  const AIR = `
  // Far off it goes into the colour of the horizon behind it.
  vec3 air(vec3 c, vec3 w){ vec3 d = w - cameraPosition; float l = length(d); vec3 q = d / l; q.y = max(q.y, .015);
    return mix(c, skyAt(normalize(q)), 1. - exp(-pow(l * .0052, 1.6))); }
  // The spirit draws the light in: everything goes to dusk but what it lights itself.
  vec3 dusk(vec3 c){ return mix(c, c * vec3(.2, .2, .34), uDark); }
  vec3 soft(vec3 c){ c = dusk(c); return mix(c, 1. - exp(-c * 1.25) * .97, smoothstep(.55, 1.4, max(c.r, max(c.g, c.b)))); }
  vec3 heapLight(float L, float A, float thru){ vec3 c = mix(uDeep, uShade, smoothstep(.04, .36, L)); c = mix(c, uBlush, smoothstep(.26, .6, L)); c = mix(c, uLit * .97, smoothstep(.48, .86, L));
    return c + uRim * thru * (1. - A * .75) * .8; }`;

  // How cloud takes the light. N: its surface. cav: 0 in a crease. sh: how much of the sun gets here.
  const CLOUD = `
  vec3 cloudLight(vec3 N, vec3 V, float cav, float sh){
    float nl = dot(N, SUN), wrap = smoothstep(-.3, 1.22, nl), up = N.y * .5 + .5;
    vec3 dark = mix(uDeep, uShade, .25 + .75 * up);
    // Light goes on into cloud for a way: out of the sun it is never flat, in a crease it is never black.
    float w = wrap * mix(.1, 1., sh) * mix(.12, 1., smoothstep(.12, .95, cav));
    // From blue over a blush to cream: between shade and sun cloud has a colour of its own.
    vec3 c = mix(dark, uBlush, smoothstep(0., .52, w)); c = mix(c, uLit * .94, smoothstep(.4, .98, w));
    c = mix(mix(uDeep, c, .38), c, smoothstep(.0, .72, cav));
    c *= mix(.84, 1., smoothstep(.15, .85, cav)); c += uLit * .05 * smoothstep(.7, 1., cav) * (.3 + .7 * sh);
    float edge = pow(1. - max(0., dot(N, V)), 3.), thru = pow(max(0., dot(-V, SUN)), 3.);
    c += uRim * edge * (.13 + .75 * thru);
    // The spirit is a lamp of its own.
    vec3 g = uGold.xyz - vW; float gd = length(g);
    c += vec3(1., .72, .28) * uGold.w * (.35 + .65 * max(0., dot(N, g / gd) * .7 + .3)) / (1. + gd * gd * .012);
    return c; }
  vec3 lamps(vec3 N, vec3 vP){
    vec3 s = vec3(0.);
    #if NUM_POINT_LIGHTS > 0
      IncidentLight li;
      #pragma unroll_loop_start
      for (int i = 0; i < NUM_POINT_LIGHTS; i ++) { getPointLightInfo(pointLights[i], vP, li); s += li.color * (.35 + .65 * max(0., dot(N, inverseTransformDirection(li.direction, viewMatrix)))); }
      #pragma unroll_loop_end
    #endif
    return s * .2; }`;

  // (The clouds that things turn into take the light the same way: src/vaporview.js.)
  RH.NIMBUS_GLSL = HEAD + AIR + CLOUD.split('vec3 lamps')[0];

  const LIT_PARS = '#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\n';

  class NimbusWorld {
    constructor(THREE, arena) {
      this.THREE = THREE;
      this.arena = arena;
      const kit = (this.kit = RH.makeKit(THREE)), scene = (this.scene = new THREE.Scene());
      this.exposure = 0.92;
      this.gunKey = 0.9;
      scene.background = new THREE.Color(0x5d9fd8);
      scene.fog = new THREE.FogExp2(0xdcd3d0, 0.0026);
      scene.userData.smokeLight = 1.5;
      scene.userData.fxLight = 0.8;
      const C = (h) => new THREE.Color(h);
      this.hours = HOURS.map((o) => { const q = Object.assign({}, o); for (const k of KEYS) q[k] = C(o[k]); return q; });
      this.now = Object.assign({}, this.hours[0]); for (const k of KEYS) this.now[k] = this.hours[0][k].clone();
      this.hour = 0; this.fixed = -1; this.hits = []; this.hitN = 0;
      this.U = { uT: { value: 0 }, uStar: { value: 0 }, uGold: { value: new THREE.Vector4(0, 12, 0, 0) }, tG: { value: RH.tune.keep('nimbus-grain', () => grain(THREE)) }, uTurn: { value: 0 }, uDark: { value: 0 }, uPan: { value: 0 }, tSky: { value: null }, tPuff: { value: null } };
      this.picture('tSky', RH.NIMBUS_SKY, () => { this.U.uPan.value = 1; }); this.picture('tPuff', RH.NIMBUS_PUFFS);
      for (const k of KEYS) this.U[k === 'sun' ? 'uSunC' : 'u' + k[0].toUpperCase() + k.slice(1)] = { value: this.now[k] };
      this.uHit = { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 99, 0)) };
      this.lights();
      this.makeEnv();
      this.cloud = this.cloudMat({});
      this.build();
      this.floor();
      this.gold();
      this.puffs();
      this.shreds();
      this.sky();
      this.motes();
      this.last = -1;
    }

    // A picture out of assets/, there a moment after the map is.
    picture(key, url, done) {
      const THREE = this.THREE, t = RH.tune.keep('nimbus-' + key, () => {
        const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
        const q = { blank, t: null, wait: [] };
        if (url && typeof Image !== 'undefined') { const im = new Image(); im.onload = () => { const x = new THREE.Texture(im); x.generateMipmaps = false; x.minFilter = x.magFilter = THREE.LinearFilter; x.wrapS = THREE.RepeatWrapping; x.needsUpdate = true; q.t = x; q.wait.forEach((f) => f()); q.wait = []; }; im.src = url; }
        return q;
      });
      const set = () => { this.U[key].value = t.t; if (done) done(); };
      this.U[key].value = t.blank;
      if (t.t) set(); else t.wait.push(set);
    }

    lights() {
      const THREE = this.THREE, scene = this.scene;
      this.hemi = new THREE.HemisphereLight(0xbfd2f2, 0xf0e2d2, 2.3);
      scene.add(this.hemi);
      const sun = (this.sun = new THREE.DirectionalLight(0xfff0d8, 3.3));
      sun.position.set(SUN[0] * 70, SUN[1] * 70, SUN[2] * 70);
      sun.target.position.set(0, 0, 0);
      sun.castShadow = true;
      sun.shadow.mapSize.set(4096, 4096);
      Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 28, bottom: -28, near: 10, far: 135 });
      sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; sun.shadow.radius = 3.2;
      scene.add(sun, sun.target);
      sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
      // The light of the spirit on fighters and guns (src/spiritview.js moves it; it is never switched off, only down).
      this.glow = new THREE.PointLight(0xffc860, 0, 60, 1.3);
      this.glow.position.set(0, 12, 0);
      scene.add(this.glow);
    }

    makeEnv() {
      const THREE = this.THREE, env = new THREE.Scene(), geo = new THREE.SphereGeometry(10, 32, 24), col = [], pos = geo.attributes.position, H = this.hours[1];
      const s = new THREE.Vector3(...SUN), v = new THREE.Vector3(), c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).normalize();
        if (v.y > 0) c.copy(H.hor).lerp(H.mid, smooth(v.y * 4)).lerp(H.zen, smooth(v.y * 1.2)); else c.copy(H.shade).lerp(H.lit, 0.45).multiplyScalar(0.9);
        const k = Math.pow(clamp01(v.dot(s)), 18) * 5;
        col.push(c.r + k, c.g + k * 0.85, c.b + k * 0.6);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      this.envScene = env;
    }

    // Cloud. floor: the endless one, flat for the feet. far: too far off for shadows and fine grain.
    cloudMat(o) {
      const THREE = this.THREE, own = {};
      const m = new THREE.ShaderMaterial({
        uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), own), lights: true, fog: false,
        defines: Object.assign({}, o.floor ? { FLOOR: 1 } : {}, o.far ? { FAR: 1 } : {}),
        vertexShader: `#include <common>
          #include <shadowmap_pars_vertex>
          attribute float cav; varying float vCav; varying vec3 vW, vN; varying vec3 vP;
          void main(){
            vec4 q = vec4(position, 1.); vec3 n = normal;
            #ifdef USE_INSTANCING
              q = instanceMatrix * q; n = mat3(instanceMatrix) * n;
            #endif
            vec4 worldPosition = modelMatrix * q; vec3 transformedNormal = normalize(normalMatrix * n);
            vW = worldPosition.xyz; vN = normalize(mat3(modelMatrix) * n); vCav = cav;
            #ifndef FAR
              #include <shadowmap_vertex>
            #endif
            vec4 mv = viewMatrix * worldPosition; vP = mv.xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `${LIT_PARS}
          varying float vCav; varying vec3 vW, vN, vP; uniform sampler2D tG;
          ${HEAD} ${AIR} ${CLOUD}
          #ifdef FLOOR
            uniform vec4 uHit[10];
          #endif
          void main(){
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float cav = vCav, d = length(cameraPosition - vW);
            #ifdef FLOOR
              // Three sizes of the same grain, turned against each other, and drifting apart ever so slowly.
              vec2 p = vW.xz; float near = smoothstep(26., 4., d);
              vec4 a = texture2D(tG, p * .034 + uT * .0008), b = texture2D(tG, mat2(.8, .6, -.6, .8) * p * .145 + vec2(.3) - uT * .0011), e = texture2D(tG, mat2(.6, -.8, .8, .6) * p * .52);
              vec2 g = (a.rg - .5) * 1.5 + (vec2(.8 * (b.r - .5) - .6 * (b.g - .5), .6 * (b.r - .5) + .8 * (b.g - .5))) * .55 + (vec2(.6 * (e.r - .5) + .8 * (e.g - .5), -.8 * (e.r - .5) + .6 * (e.g - .5))) * .2 * near;
              float hgt = a.b * .62 + b.b * .3 + e.b * .08;
              // Where somebody came down it gives, and a ring runs out from there.
              for (int i = 0; i < 10; i++) { vec4 q = uHit[i]; if (q.w <= 0. || q.z > 1.6) continue; vec2 r = p - q.xy; float l = length(r) + 1e-3, w = q.z * 3.4, fade = q.w * (1. - q.z / 1.6);
                g += r / l * fade * (1.5 * exp(-l * l * 5.) * l * 2.4 - .8 * exp(-(l - w) * (l - w) * 9.)); hgt -= fade * .5 * exp(-l * l * 5.); }
              N = normalize(N + vec3(-g.x, 0., -g.y) * 1.7);
              cav = clamp(vCav * .7 + hgt * .7 - .14, 0., 1.);
            #else
              vec3 w = pow(abs(N), vec3(4.)); w /= w.x + w.y + w.z;
              #ifdef FAR
                float s = .045;
              #else
                float s = .3;
              #endif
              vec4 x = texture2D(tG, vW.zy * s), y = texture2D(tG, vW.xz * s), z = texture2D(tG, vW.xy * s);
              vec3 g = vec3(0., x.g - .5, x.r - .5) * w.x + vec3(y.r - .5, 0., y.g - .5) * w.y + vec3(z.r - .5, z.g - .5, 0.) * w.z;
              float hgt = x.b * w.x + y.b * w.y + z.b * w.z;
              #ifndef FAR
                float near = smoothstep(16., 2., d) * .7; s = 1.13;
                x = texture2D(tG, vW.zy * s); y = texture2D(tG, vW.xz * s); z = texture2D(tG, vW.xy * s);
                g += (vec3(0., x.g - .5, x.r - .5) * w.x + vec3(y.r - .5, 0., y.g - .5) * w.y * .3 + vec3(z.r - .5, z.g - .5, 0.) * w.z) * near;
              #endif
              N = normalize(N - g * .8);
              cav = clamp(cav * .86 + hgt * .34 - .04, 0., 1.);
            #endif
            #ifdef FAR
              float sh = 1.;
            #else
              float sh = getShadowMask();
            #endif
            vec3 c = cloudLight(N, V, cav, sh);
            #ifndef FAR
              c += c * lamps(N, vP);
            #endif
            c = air(c, vW);
            float A = 1.;
            #if !defined(FLOOR) && !defined(FAR)
              // The last few centimetres before an outline are thin. (Only there: along a flat wall it stays shut.)
              vec3 gn = cross(dFdx(vW), dFdy(vW)); float f = dot(normalize(vN), V), px = clamp(30. / d, 1.2, 9.);
              A = clamp(f / (fwidth(f) * px + 1e-4) * (.55 + .9 * hgt) + (h21(gl_FragCoord.xy) - .5) * .12, 0., 1.);
              // Where the face itself looks at us it is no outline, whatever the grain says; and close by nothing is thin.
              A = max(A, max(smoothstep(.1, .24, abs(dot(normalize(gn), V))), smoothstep(9., 4., d)));
            #endif
            gl_FragColor = vec4(soft(c) + (h21(gl_FragCoord.xy) - .5) * .004, A);
            #include <colorspace_fragment>
          }`,
      });
      m.alphaToCoverage = !o.floor && !o.far;
      Object.assign(m.uniforms, this.U, o.floor ? { uHit: this.uHit } : {});
      m.userData.detailed = true;
      return m;
    }

    // ---- What stands on it -----------------------------------------------------------------------------
    build() {
      const H = new Heaper(this.THREE), half = this.arena.statics.filter((o) => o.side === 0 && !o.solo && !o.bound), parts = [[], [], []];
      this.hoops = [];
      for (const o of half) parts[o.y < -260 ? 0 : o.y > 260 ? 2 : 1].push(o);
      for (const list of parts) {
        for (const o of list) this.piece(H, o);
        if (H.p.length) H.build(this.cloud, this.scene, true);
      }
      for (const o of this.arena.statics) if (o.solo) this.piece(H, o);
      H.build(this.cloud, this.scene, false);
    }
    piece(H, o) {
      const z0 = (o.base || 0) * M, z1 = o.height * M;
      if (o.kind === 'cloudstep' && !o.circle) { // a plain soft slab: feet have to know where it ends
        const W = o.w * M / 2, D = o.h * M / 2, r = 0.07; return H.bank({ x: o.x, y: o.y, a: o.a || 0, half: [W, 0, D], lo: 0, top: z1, cell: 0.13, flat: true, heads: [], shape: (x, y, z) => { const qx = Math.abs(x) - W + r, qy = y - z1 + r, qz = Math.abs(z) - D + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; } });
      }
      if (o.kind === 'cloudstep') { // a round one: a drum with a soft edge
        const R = o.r * M; return H.turned(o.x, o.y, (v) => (v < 0.3 ? [R + 0.16 * (1 - v / 0.3) ** 2, -0.1 + (z1 + 0.04) * (v / 0.3), 0.3] : v < 0.42 ? [R - 0.1 * ((v - 0.3) / 0.12), z1 - 0.06 + 0.06 * Math.sin(((v - 0.3) / 0.12) * 1.57), 0.2] : [(R - 0.1) * (1 - (v - 0.42) / 0.58), z1, 0]), 150, 34);
      }
      if (o.kind === 'spire') { // twisted, like the columns round an altar
        const R = o.r * M, top = z1; this.hoops.push([o.x, o.y, 0.62, R * 0.94], [o.x, o.y, top - 0.72, R * 0.94]);
        return H.turned(o.x, o.y, (v) => {
          const h = v * top, foot = smooth(1 - h / 0.55), cap = smooth((h - top + 0.75) / 0.75);
          if (v > 0.985) return [R * 1.12 * (1 - (v - 0.985) / 0.015), top, 0];
          return [R * (0.8 - 0.06 * v + 0.42 * foot + 0.36 * cap), h - 0.05, 0.3 + 0.7 * Math.max(foot, cap), h];
        }, 56, 88, (a, h) => 1 + 0.12 * smooth((h - 0.6) / 0.3) * smooth((top - 0.7 - h) / 0.3) * Math.cos(3 * a + h * 2.3));
      }
      const rand = rng(Math.round(Math.abs(o.x * 7.3 + o.y * 13.1)) + 11), box = (W, H, D, r, y0) => (x, y, z) => { const qx = Math.abs(x) - W + r, qy = Math.abs(y - y0) - H + r, qz = Math.abs(z) - D + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; };
      if (o.kind === 'islet') { // a floor on top, a hanging bank below
        const R = o.r * M, T = (z1 - z0) * 1.1, lo = z1 - T, heads = [];
        for (let i = 0; i < 90; i++) { const a = rand() * TAU, v = Math.pow(rand(), 0.7), r = (0.3 + 0.4 * rand()) * (0.6 + 0.5 * v), q = Math.max(0, R * Math.sqrt(Math.max(0, 1 - Math.pow(1 - v, 2.2))) - r * 0.6); heads.push([Math.cos(a) * q, Math.min(z1 - r * 1.05, lo + v * T), Math.sin(a) * q, r]); }
        return H.bank({ x: o.x, y: o.y, half: [R, 0, R], lo: lo - 1, top: z1, heads, flat: true, shape: (x, y, z) => { const q = Math.hypot(x, z) / (R - 0.12), h = (z1 - y) / T; return y > z1 ? y - z1 : (Math.sqrt(q * q + Math.max(0, h) ** 1.6) - 1) * 0.8; } });
      }
      if (o.kind === 'pipe') { // fluted, with a lip round its mouth; the tall ones wear gold
        const R = o.r * M, top = z1; if (top > 3.2) this.hoops.push([o.x, o.y, top - 0.62, R * 0.97]);
        return H.turned(o.x, o.y, (v) => {
          const h = v * top, foot = smooth(1 - h / 0.5), lip = smooth((h - top + 0.42) / 0.16);
          if (v > 0.955) return [(R - 0.03) * (1 - (v - 0.955) / 0.045), top, 0.05];
          return [R * (0.9 + 0.16 * foot + 0.09 * lip), h - 0.04, 0.35 + 0.65 * Math.max(foot, lip), h];
        }, 72, 60, (a, h) => 1 + 0.045 * smooth((h - 0.4) / 0.3) * smooth((top - 0.5 - h) / 0.2) * Math.cos(a * 12));
      }
      if (o.kind === 'bridge') { // flat to walk on, a shallow vault of hanging heads below
        const W = o.w * M / 2, D = o.h * M / 2, heads = [], deep = (x) => 0.55 + 0.75 * Math.pow(Math.min(1, Math.abs(x) / W), 2);
        for (let i = 0; i < W * D * 30; i++) { const x = (rand() * 2 - 1) * W, z = (rand() * 2 - 1) * (D - 0.18), r = 0.2 + 0.26 * rand(), t = deep(x) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(z) / D, 2.4))); heads.push([x, Math.min(z1 - r * 1.05, z1 - 0.15 - t * (0.35 + 0.65 * rand())), z, r]); }
        return H.bank({ x: o.x, y: o.y, a: o.a || 0, half: [W, 0, D], lo: z1 - 2.2, top: z1, heads, flat: true, shape: (x, y, z) => { const t = deep(x) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(z) / D), 2.4))); return Math.max(Math.abs(x) - W, Math.abs(z) - D + 0.06, y - z1, z1 - 0.2 - t - y); } });
      }
      if (o.kind === 'pillow' && o.circle) {
        const R = o.r * M, heads = []; for (let i = 0; i < 16; i++) { const a = rand() * TAU, r = 0.24 + 0.22 * rand(); heads.push([Math.cos(a) * (R - r * 0.6), r * 0.5 + rand() * (z1 - r * 1.2), Math.sin(a) * (R - r * 0.6), r]); }
        return H.bank({ x: o.x, y: o.y, half: [R, 0, R], lo: 0, top: z1, heads, shape: (x, y, z) => (Math.hypot(Math.hypot(x, z) / R, Math.max(0, y) / z1) - 1) * 0.6 });
      }
      const W = (o.w * M) / 2, D = (o.h * M) / 2, at = { x: o.x, y: o.y, a: o.a || 0, half: [W, 0, D] };
      if (o.kind === 'arch') { // the underside curves up
        const mid = (z0 + z1) / 2, HH = (z1 - z0) / 2, b = box(W + 0.25, HH + 0.32, D - 0.12, 0.3, mid - 0.32), heads = [];
        for (let i = 0; i < W * HH * 26; i++) { const x = (rand() * 2 - 1) * W, r = 0.2 + 0.24 * rand(), e = rand() < 0.5 ? -1 : 1, low = z0 + 0.62 - 1.2 * Math.pow(Math.abs(x) / W, 2.6); heads.push([x, low + r * 0.7 + rand() * Math.max(0.1, z1 - low - r * 1.3), e * (D - r * 0.7), r]); }
        return H.bank(Object.assign(at, { lo: z0 - 0.7, top: z1, heads, shape: (x, y, z) => Math.max(b(x, y, z), z0 + 0.5 - 1.2 * Math.pow(Math.min(1.1, Math.abs(x) / W), 2.6) - y) }));
      }
      const under = o.kind === 'pillow' ? this.under(o) : 0, flat = o.kind === 'terrace', lo = under > 0 ? under : -0.12, H2 = (z1 - lo) / 2, thick = Math.min(W, D), k = flat ? 0.62 : Math.min(1.1, 0.4 + 0.42 * thick, 0.35 + z1 * 0.5);
      const inset = flat ? 0.05 : Math.min(0.27, thick * 0.26);
      return H.bank(Object.assign(at, { lo: under > 0 ? lo : 0, top: z1, flat, scroll: o.height > 130 && o.w > 100 && o.kind === 'puff', cell: flat ? 0.18 : 0.165,
        shape: flat ? box(W - inset, H2 + 0.3, D - inset, 0.1, lo + H2 + 0.25) : box(W - inset, H2 - inset / 2, D - inset, Math.min(0.3, thick * 0.5, H2 * 0.6), lo + H2), heads: H.heads(W, D, Math.max(0, lo), z1, rand, { k, flat }) }));
    }
    under(o) { let z = 0; for (const q of this.arena.statics) if (q.walk && q.height < o.height && (q.circle ? Math.hypot(o.x - q.x, o.y - q.y) < q.r : RH.pointInPts(o.x, o.y, q.pts))) z = Math.max(z, q.height); return z ? z * M - 0.18 : 0; }

    // ---- The floor, and where it goes ---------------------------------------------------------------------
    floor() {
      const THREE = this.THREE, HX = this.arena.w * M / 2, HY = this.arena.h * M / 2, n = 330, line = [];
      // Close together where people walk, further and further apart outside.
      for (let i = 0; i <= n; i++) { const u = (2 * i) / n - 1, a = Math.abs(u); line.push(Math.sign(u) * (a < 0.8 ? (a / 0.8) * 47 : 47 + 343 * Math.pow((a - 0.8) / 0.2, 2.4))); }
      const pos = [], cav = [], idx = [], wells = this.arena.sky.wells;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const x = line[i], z = line[j], out = Math.max(Math.abs(x) - HX + 1.6, Math.abs(z) - HY + 1.6, 0), k = smooth(out / 26);
        // Hills of it, higher the further out, with valleys that let the horizon through.
        const b = heap(x * 0.085, 3.3, z * 0.085), c = heap(x * 0.25, 8.1, z * 0.25), far = smooth(out / 120);
        const lump = heap(x * 0.42, 5.7, z * 0.42) * 0.62 + heap(x * 1.15, 2.2, z * 1.15) * 0.38;
        let y = -0.13 + 0.25 * lump + (out > 0 ? k * (0.25 + 2.9 * b * b + 0.9 * c) + far * (7 * heap(x * 0.021, 1.7, z * 0.021) - 5.5) : 0);
        for (const w of wells) { const d = Math.hypot(x - w.x * M, z - w.y * M) / (w.r * M); if (d < 1.5) y -= 0.55 * smooth(1.35 - d); }
        pos.push(x, y, z); cav.push(clamp01(0.12 + 1.15 * lump));
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('cav', new THREE.Float32BufferAttribute(cav, 1)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.cloudMat({ floor: true }));
      m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false;
      this.scene.add(m);
    }

    // ---- The gold: hoops round the columns, a rim to every spring, and the ring the columns carry ----------------
    gold() {
      const THREE = this.THREE, rot = (list) => list.concat(list.map(([x, y, ...r]) => [-x, -y, ...r]));
      const metal = (this.metal = new THREE.MeshStandardMaterial({ color: 0xe9b04a, metalness: 1, roughness: 0.28, emissive: 0x3a2204, emissiveIntensity: 0.6 }));
      metal.userData.detailed = true;
      const put = (geo, list, mat) => { const m = new THREE.InstancedMesh(geo, mat, list.length), q = new THREE.Matrix4(); list.forEach((e, i) => { q.makeScale(e[3], e[3], e[3]); q.setPosition(e[0], e[1], e[2]); m.setMatrixAt(i, q); }); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m); return m; };
      const hoop = new THREE.TorusGeometry(1, 0.05, 8, 40).rotateX(Math.PI / 2);
      put(hoop, rot(this.hoops).map(([x, y, z, r]) => [x * M, z, y * M, r]), metal);
      put(new THREE.TorusGeometry(1, 0.034, 8, 56).rotateX(Math.PI / 2), this.arena.sky.wells.map((w) => [w.x * M, 0.05, w.y * M, w.r * M * 1.02]), metal);
      // The ring over the dais: a clock. A fifth of it is lit for every stage of the spirit.
      const R = this.arena.sky.ring.r * M, y = this.ringY = this.arena.sky.ring.z * M + 0.12;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.11, 10, 160).rotateX(Math.PI / 2), metal);
      ring.position.y = y; ring.castShadow = true; this.scene.add(ring);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(R - 0.42, 0.035, 8, 140).rotateX(Math.PI / 2), metal); inner.position.y = y; this.scene.add(inner);
      const g = new THREE.CylinderGeometry(R - 0.12, R - 0.36, 0.05, 160, 1, true);
      this.ringU = { uProg: { value: 0 }, uHot: { value: 0 }, uT: this.U.uT };
      const lamp = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: this.ringU, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uProg, uHot, uT; varying vec2 vU; void main(){ float f = vU.x * 5., cell = fract(f), gap = smoothstep(.0, .02, cell) * smoothstep(1., .98, cell);
          float on = smoothstep(uProg + .004, uProg - .004, vU.x) * gap, run = pow(.5 + .5 * sin(vU.x * 44. - uT * 2.2), 6.);
          gl_FragColor = vec4(vec3(1., .74, .3) * (on * (1.1 + .5 * run + uHot) + .05 * gap), 1.);
          #include <colorspace_fragment>
        }`,
      }));
      lamp.position.y = y; lamp.renderOrder = 3; this.scene.add(lamp);
    }

    // A ball of cloud, heaped all over.
    ball(detail, rough, seed) {
      const THREE = this.THREE, g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, cav = new Float32Array(p.count), nor = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), b = heap(x * 1.7 + seed, y * 1.7, z * 1.7), c = heap(x * 4 + seed, y * 4, z * 4), r = 1 + rough * (0.62 * b + 0.3 * c - 0.42);
        p.setXYZ(i, x * r, y * r, z * r); cav[i] = clamp01(0.15 + 0.6 * b + 0.35 * c);
      }
      // One normal for each place, though the triangles are loose.
      const seen = new Map(), key = (i) => Math.round(p.getX(i) * 900) + ',' + Math.round(p.getY(i) * 900) + ',' + Math.round(p.getZ(i) * 900), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); for (let j = 0; j < 3; j++) { const k = key(i + j), o = seen.get(k) || seen.set(k, [0, 0, 0]).get(k); o[0] += b.x; o[1] += b.y; o[2] += b.z; } }
      for (let i = 0; i < p.count; i++) { const o = seen.get(key(i)), l = Math.hypot(o[0], o[1], o[2]) || 1; nor[i * 3] = o[0] / l; nor[i * 3 + 1] = o[1] / l; nor[i * 3 + 2] = o[2] / l; }
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('cav', new THREE.BufferAttribute(cav, 1)); g.deleteAttribute('uv');
      return g;
    }
    // Hills beyond the wind.
    puffs() {
      const THREE = this.THREE, rand = rng(404), g = this.ball(5, 0.42, 3), list = [], hw = this.arena.w / 2, hh = this.arena.h / 2;
      for (let i = 0; i < 130; i++) { // beyond the wind they grow
        const a = rand() * TAU, f = 1 + rand() * 0.5, x = Math.cos(a) * hw * 1.28 * f, y = Math.sin(a) * hh * 1.36 * f; if (Math.abs(x) < hw + 10 && Math.abs(y) < hh + 10) continue;
        const s = 40 + rand() * 90; list.push([x, 18 * f, y, s, 0.55 + rand() * 0.35]);
      }
      const m = new THREE.InstancedMesh(g, this.cloud, list.length), q = new THREE.Matrix4(), e = new THREE.Euler(), v = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion();
      list.forEach(([x, z, y, s, k], i) => { e.set(0, rand() * TAU, 0); Q.setFromEuler(e); m.setMatrixAt(i, q.compose(v.set(x * M, z * M, y * M), Q, S.set(s * M, s * k * M, s * M))); });
      m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false;
      this.scene.add(m);
    }

    // Loose cloud (assets/nimbus-puffs.webp): along the tops, corners and feet of things, so that nothing has a hard edge
    // for long, and in low drifts over the floor. Each knows whether it stands in the sun.
    shreds() {
      const THREE = this.THREE, rand = rng(66), list = [], hw = this.arena.w * M / 2, hh = this.arena.h * M / 2, S = this.arena.statics.filter((o) => !o.bound);
      const add = (x, y, z, s, a, drift) => list.push([x, y, z, s, a, drift || 0]);
      for (const o of S) {
        const H = o.height * M, B = (o.base || 0) * M, tall = H > 1.4, ring = [];
        if (o.kind === 'cloudstep' || o.kind === 'spire') continue;
        if (o.kind === 'pipe') { if (H > 2.6) for (let i = 0; i < 5; i++) { const a = rand() * TAU; add(o.x * M + Math.cos(a) * o.r * M * 1.05, 0.15 + rand() * 0.3, o.y * M + Math.sin(a) * o.r * M * 1.05, 0.7 + rand() * 0.5, 0.8); } continue; }
        if (o.circle) { const n = Math.round(o.r * 6.3 * M / 0.8); for (let i = 0; i < n; i++) { const a = (i + rand() * 0.6) / n * TAU; ring.push([(o.x + Math.cos(a) * o.r) * M, (o.y + Math.sin(a) * o.r) * M]); } }
        else for (let k = 0; k < o.pts.length; k++) { const p = o.pts[k], q = o.pts[(k + 1) % o.pts.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) * M / 0.85)); for (let i = 0; i < n; i++) { const u = (i + rand() * 0.5) / n; ring.push([(p[0] + (q[0] - p[0]) * u) * M, (p[1] + (q[1] - p[1]) * u) * M]); } }
        for (const [x, z] of ring) {
          if (o.kind === 'islet' || o.kind === 'bridge') { add(x, H - 0.25 - rand() * 0.5, z, 0.9 + rand() * 0.8, 0.75); if (rand() < 0.5) add(o.x * M + (x - o.x * M) * 0.6, B - 0.2 - rand() * 0.5, o.y * M + (z - o.y * M) * 0.6, 1 + rand(), 0.6); continue; }
          if (tall && !o.walk) add(x, H - 0.12 - rand() * 0.2, z, 0.55 + rand() * 0.6, 0.85);
          if (B < 0.1 && rand() < 0.62) add(x, 0.12 + rand() * 0.15, z, 0.6 + rand() * 0.8, 0.8);
          if (tall && !o.walk && rand() < 0.4) add(x, 0.5 + rand() * (H - 0.8), z, 0.5 + rand() * 0.4, 0.5);
        }
      }
      for (let i = 0; i < 150; i++) add((rand() * 2 - 1) * hw * 1.1, 0.05 + rand() * 0.12, (rand() * 2 - 1) * hh * 1.1, 0.9 + rand() * 1.5, 0.42, 1);
      for (let i = 0; i < 90; i++) { const a = rand() * TAU, f = 1.12 + rand() * 0.9; add(Math.cos(a) * hw * 1.3 * f, 0.4 + rand() * 1.6 * f, Math.sin(a) * hh * 1.35 * f, 3 + rand() * 6, 0.7, 1); }
      const n = list.length, at = new Float32Array(n * 4), sd = new Float32Array(n * 4), v = new THREE.Vector3();
      const dark = (x, y, z) => { for (const o of S) { // is something between here and the sun?
        const t0 = Math.max(0.3, ((o.base || 0) * M - y) / SUN[1]), t1 = (o.height * M - y) / SUN[1]; if (t1 <= t0) continue;
        for (let k = 0; k < 6; k++) { const t = t0 + (t1 - t0) * (k + 0.3) / 6, px = (x + SUN[0] * t) / M, py = (z + SUN[2] * t) / M; if (o.circle ? Math.hypot(px - o.x, py - o.y) < o.r : RH.pointInPts(px, py, o.pts)) return 1; } } return 0; };
      list.forEach((e, i) => { at.set([e[0], e[1], e[2], e[3]], i * 4); sd.set([Math.floor(rand() * 6) + rand() * 0.99, e[4], e[5], dark(e[0], e[1] + 0.15, e[2])], i * 4); });
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('sd', new THREE.InstancedBufferAttribute(sd, 4)); g.instanceCount = n;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: this.U, transparent: true, depthWrite: false, fog: false,
        vertexShader: `attribute vec4 at, sd; varying vec2 vU; varying vec3 vW; varying float vA, vS, vTop; uniform float uT;
          void main(){ vec3 c = at.xyz; float id = floor(sd.x), r = fract(sd.x), ph = uT * (.05 + .06 * r) + r * 40.; c += vec3(sin(ph), 0., cos(ph * .8)) * mix(.07, 2.2, sd.z) * step(at.w, 3.); c.y += sin(ph * 2.3) * .04;
            vec4 v = viewMatrix * vec4(c, 1.); float d = -v.z; vA = sd.y * smoothstep(.7, 2.4 + at.w * .5, d); vS = sd.w; vTop = position.y;
            float a = (r - .5) * .7, s = sin(a), k = cos(a), f = r > .5 ? 1. : -1.; vec2 q = mat2(k, s, -s, k) * position.xy; float sw = 1. + .06 * sin(ph * 3.);
            v.xyz += vec3(q * at.w * vec2(1.25, mix(1., .5, sd.z)) * sw, 0.) ; v.xyz *= 1. - min(.35, at.w * .3) / max(d, 1.); vW = c + vec3(0., position.y * at.w * .6, 0.);
            vU = (vec2(mod(id, 3.), floor(id / 3.)) + vec2(position.x * f, -position.y) * .485 + .5) / vec2(3., 2.); gl_Position = projectionMatrix * v; }`,
        fragmentShader: `uniform sampler2D tPuff; varying vec2 vU; varying float vA, vS, vTop; varying vec3 vW; ${HEAD} ${AIR}
          void main(){ float A = texture2D(tPuff, vec2(vU.x, 1. - (vU.y * .5 + .5))).r * vA; if (A < .006) discard; float L = texture2D(tPuff, vec2(vU.x, 1. - vU.y * .5)).r;
            vec3 V = normalize(cameraPosition - vW); float thru = pow(max(0., dot(-V, SUN)), 3.);
            vec3 c = heapLight(L * mix(1.02, .58, vS) + .06 * vTop, A, thru * (1. - .7 * vS));
            vec3 g = uGold.xyz - vW; c += vec3(1., .72, .28) * uGold.w * .6 / (1. + dot(g, g) * .012);
            gl_FragColor = vec4(soft(air(c, vW)), A);
            #include <colorspace_fragment>
          }`,
      }));
      m.frustumCulled = false; m.renderOrder = 2;
      this.scene.add(m);
    }

    // ---- The sky -------------------------------------------------------------------------------------------
    sky() {
      const THREE = this.THREE, dome = new THREE.Mesh(new THREE.SphereGeometry(390, 48, 32), new THREE.ShaderMaterial({
        uniforms: this.U, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); }',
        fragmentShader: `uniform sampler2D tG, tSky; uniform float uTurn, uPan; varying vec3 vD; ${HEAD} ${AIR}
          void main(){ vec3 d = normalize(vD); vec3 c = skyAt(d); float s = max(0., dot(d, SUN));
            // Stars, behind everything.
            if (uStar > .01 && d.y > .02) { vec2 q = vec2(atan(d.z, d.x) * 60., asin(d.y) * 78.), i = floor(q), f = fract(q) - .5; float r = h21(i), tw = .65 + .35 * sin(uT * (1. + 3. * r) + r * 40.);
              f -= (vec2(h21(i + 3.), h21(i + 9.)) - .5) * .7; float st = smoothstep(.12 * r, .0, length(f * vec2(cos(asin(d.y)), 1.)) - .03 * r) * step(.86, r); c += vec3(.9, .92, 1.) * st * tw * uStar * smoothstep(.04, .4, d.y) * (r - .8) * 5.; }
            // High up, thin ice cloud, combed out by the wind.
            if (d.y > .015) {
              vec2 p = d.xz / (d.y + .13);
              float comb = texture2D(tG, vec2(p.x * .05 + p.y * .02, p.y * .3 - p.x * .1) + uT * .0004).a * texture2D(tG, p * .045 + .4).a;
              float ice = smoothstep(.2, .46, comb) * smoothstep(.08, .4, d.y) * .42;
              c = mix(c, mix(uMid, uLit, .72) + uSunC * pow(s, 8.) * .4, ice);
            }
            c += uSunC * (smoothstep(.9993, .99965, s) * 1.6 + pow(s, 900.) * .8);
            // The great clouds (assets/nimbus-sky.webp), turning very slowly, with the light eaten out of their edges.
            if (d.y > 0.) {
              float az = fract(atan(d.z, d.x) / 6.28318 + uTurn), el = pow(asin(d.y) / 1.5708, .625);
              vec4 gr = texture2D(tG, vec2(az * 34., el * 9.));
              vec2 q = vec2(az, el) + (gr.rg - .5) * vec2(.0009, .0034);
              float A = texture2D(tSky, vec2(q.x, clamp(q.y, .002, .998) * .5)).r, L = texture2D(tSky, vec2(q.x, clamp(q.y, .002, .998) * .5 + .5)).r;
              A = clamp(A * 1.06 - (1. - A) * A * (gr.b - .35) * 1.6, 0., 1.) * uPan;
              vec3 cl = heapLight(L * (.93 + .16 * gr.b), A, pow(s, 3.));
              float dist = smoothstep(.35, .0, d.y); cl = mix(cl, hazeAt(d), .2 + .5 * dist * dist);
              c = mix(c, cl, A);
            }
            // Its light in the air round it.
            vec3 gs = uGold.xyz - cameraPosition; float gd = length(gs), gk = max(0., dot(d, gs / gd)); c = mix(c, c * vec3(.2, .2, .34), uDark);
            // Behind it the day goes out: it stands in a well of blue, or gold on white would not be seen.
            c = mix(c, c * vec3(.2, .27, .5), min(1., uGold.w * 1.3) * smoothstep(.62, .985, gk) * .86);
            c += vec3(1., .66, .22) * uGold.w * (pow(gk, 60.) * .3 + pow(gk, 9.) * .055);
            gl_FragColor = vec4(1. - exp(-c * 1.18) * mix(1., .97, uStar) + (h21(gl_FragCoord.xy) - .5) * .005, 1.);
            #include <colorspace_fragment>
          }`,
      }));
      dome.renderOrder = -12; dome.frustumCulled = false;
      this.scene.add(dome);
    }

    // Specks of light: they rise out of the springs, and hang about everywhere else.
    motes() {
      const THREE = this.THREE, rand = rng(5), W = this.arena.sky.wells, n = 90 + W.length * 26, pos = new Float32Array(n * 3), sd = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const w = i < W.length * 26 ? W[i % W.length] : null, a = rand() * TAU, r = w ? Math.sqrt(rand()) * w.r * M * 0.9 : 0;
        pos.set(w ? [w.x * M + Math.cos(a) * r, rand() * 5, w.y * M + Math.sin(a) * r] : [(rand() - 0.5) * 82, rand() * 5, (rand() - 0.5) * 62], i * 3); sd.set([rand(), w ? 1 : 0], i * 2);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sd', new THREE.BufferAttribute(sd, 2));
      this.moteU = { uT: this.U.uT, uScale: { value: 500 } };
      const p = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: this.moteU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        vertexShader: `attribute vec2 sd; varying float vA; uniform float uT, uScale; void main(){ vec3 q = position; q.y = mod(q.y + uT * mix(.06, 1.5, sd.y) * (.5 + sd.x), 5.); q.x += sin(uT * .5 + sd.x * 20.) * .22; q.z += cos(uT * .4 + sd.x * 30.) * .22;
          vA = smoothstep(0., .5, q.y) * smoothstep(5., 2.5, q.y) * mix(.35, .95, sd.y); vec4 v = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((.02 + .03 * sd.x) * uScale / -v.z, 1., 9.); }`,
        fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .8, .42) * smoothstep(.5, .0, d) * vA, 1.);\n#include <colorspace_fragment>\n}',
      }));
      p.frustumCulled = false; p.renderOrder = 4;
      this.scene.add(p);
    }

    pointScale(s) { this.moteU.uScale.value = s; }

    // The floor gives way under a weight coming down at (x, y).
    dent(x, y, k) { const h = this.uHit.value[this.hitN++ % 10]; h.set(x * M, y * M, 0, k); }

    // ---- Every frame -----------------------------------------------------------------------------------------
    sync(game, time) {
      const dt = this.last < 0 ? 0 : Math.max(0, Math.min(0.1, time - this.last)), S = game.spirit, U = this.U;
      this.last = time;
      U.uT.value = time; U.uTurn.value = time * 0.00006;
      for (const h of this.uHit.value) h.z += dt;
      for (const e of game.events) {
        if ((e.type === 'soft' || e.type === 'land') && (e.z || 0) < 4) this.dent(e.x, e.y, Math.min(1.3, (e.v || 300) / 340));
        else if (e.type === 'step' && (e.z || 0) < 4) this.dent(e.x, e.y, 0.28);
        else if (e.type === 'spring') this.dent(e.x, e.y, 1.6);
      }
      // The hour: the spirit brings it on; without it the day goes by on its own, and stops short of the night.
      const on = game.spiritOn && game.spiritOn(), t = game.time, want = on ? Math.max(0, (S ? S.stage : 0) - 1) : Math.min(2, t / 150);
      // The menu's angles have an hour each (src/shots.js).
      if (this.fixed >= 0) this.hour = this.fixed;
      else if (Math.abs(want - this.hour) > 1.5 && this.fresh !== game) this.hour = want;
      this.fresh = game;
      if (!(this.fixed >= 0)) this.hour += Math.max(-dt * 0.22, Math.min(dt * 0.22, want - this.hour));
      const i = Math.min(HOURS.length - 2, Math.floor(this.hour)), f = this.hour - i, a = this.hours[i], b = this.hours[i + 1], N = this.now;
      for (const k of KEYS) N[k].copy(a[k]).lerp(b[k], f);
      U.uStar.value = a.star + (b.star - a.star) * f;
      const key = a.key + (b.key - a.key) * f, fill = a.fill + (b.fill - a.fill) * f;
      this.sun.color.copy(N.lit).lerp(N.sun, 0.25); this.sun.intensity = key * (1 - 0.7 * U.uDark.value);
      this.hemi.color.copy(N.mid).lerp(N.lit, 0.45); this.hemi.groundColor.copy(N.shade).lerp(N.lit, 0.4); this.hemi.intensity = fill * (1 - 0.6 * U.uDark.value);
      this.scene.fog.color.copy(N.hor).lerp(N.mid, 0.4);
      const heat = on && RH.spirit && S && S.stage ? S.stage - 1 + clamp01((t - RH.spirit.STARTS[S.stage - 1]) / ((RH.spirit.STARTS[S.stage] || RH.spirit.FULL) - RH.spirit.STARTS[S.stage - 1])) : 0;
      this.ringU.uProg.value = heat / 5;
      this.ringU.uHot.value = S && S.acts.length ? 0.8 : 0;
      return false;
    }

    dispose() { this.scene.traverse((o) => { if (o.isMesh || o.isPoints) o.geometry.dispose(); }); }
  }

  RH.NimbusWorld = NimbusWorld;
})(globalThis.RH = globalThis.RH || {});
