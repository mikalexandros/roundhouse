// node tools/bake-clouds.js [scale]  ->  assets/nimbus-sky.webp, assets/nimbus-puffs.webp
// The clouds of Cloudhouse that nobody ever reaches, worked out once as real volumes: light goes into them, is scattered and
// comes out again. The sky is a panorama all the way round (elevation e at (e / 90°)^(1/1.6) from the bottom), the puffs are
// six loose heaps for the edges of things. Each picture is two grey ones above each other: how much light, how much cloud;
// src/nimbus.js gives them the colours of the hour. Needs playwright for the .webp. scale 0.25 is a quick look.
'use strict';
const fs = require('fs'), path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const TAU = Math.PI * 2, SUN = (() => { const v = [-0.66, 0.5, 0.56], l = Math.hypot(...v); return v.map((c) => c / l); })();
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ---- Noise: a cube that repeats, heads and creases at three sizes ------------------------------------------
const N = 96;
function noiseCube() {
  const out = new Float32Array(new SharedArrayBuffer(N * N * N * 4)), rand = rng(1234);
  for (const [n, k] of [[4, 0.56], [9, 0.29], [19, 0.15]]) {
    const pts = new Float32Array(n * n * n * 3); for (let i = 0; i < pts.length; i++) pts[i] = rand();
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / N) * n, v = (y / N) * n, w = (z / N) * n, X = Math.floor(u), Y = Math.floor(v), Z = Math.floor(w); let b = 9;
      for (let c = -1; c <= 1; c++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const q = ((((Z + c + n) % n) * n + ((Y + j + n) % n)) * n + ((X + i + n) % n)) * 3, dx = X + i + pts[q] - u, dy = Y + j + pts[q + 1] - v, dz = Z + c + pts[q + 2] - w, d = dx * dx + dy * dy + dz * dz;
        if (d < b) b = d;
      }
      out[(z * N + y) * N + x] += k * (1 - Math.min(1, Math.sqrt(b)));
    }
  }
  return out;
}
let CUBE = null;
function noise(x, y, z) { // tiles every 1
  x = (x - Math.floor(x)) * N; y = (y - Math.floor(y)) * N; z = (z - Math.floor(z)) * N;
  const X = x | 0, Y = y | 0, Z = z | 0, fx = x - X, fy = y - Y, fz = z - Z, x0 = X % N, x1 = (X + 1) % N, y0 = (Y % N) * N, y1 = ((Y + 1) % N) * N, z0 = (Z % N) * N * N, z1 = ((Z + 1) % N) * N * N, C = CUBE;
  const a = C[z0 + y0 + x0] * (1 - fx) + C[z0 + y0 + x1] * fx, b = C[z0 + y1 + x0] * (1 - fx) + C[z0 + y1 + x1] * fx, c = C[z1 + y0 + x0] * (1 - fx) + C[z1 + y0 + x1] * fx, d = C[z1 + y1 + x0] * (1 - fx) + C[z1 + y1 + x1] * fx;
  return (a * (1 - fy) + b * fy) * (1 - fz) + (c * (1 - fy) + d * fy) * fz;
}

// ---- Clouds ------------------------------------------------------------------------------------------------
// A cloud is a heap of balls round (x, y, z), size s: { x, y, z, s, R (reach), balls: [[x, y, z, r], ...] in units of s, base }
function tower(rand, n, tall, lean, wide) {
  const balls = [];
  for (let i = 0; i < n; i++) {
    const h = Math.pow(i / n, 0.85), w = (1 - 0.68 * h) * (0.8 + 0.35 * Math.sin(h * 8 + n)) * (wide || 1), a = rand() * TAU, r = w * Math.sqrt(rand());
    balls.push([Math.cos(a) * r + lean * h * h, h * tall, Math.sin(a) * r, (0.26 + 0.36 * w * (0.5 + 0.6 * rand())) * (1 - 0.25 * h)]);
  }
  return balls;
}
function raft(rand, n) {
  const balls = [];
  for (let i = 0; i < n; i++) { const a = rand() * TAU, r = Math.sqrt(rand()), k = 1 - r * 0.7; balls.push([Math.cos(a) * r * 1.5, 0.1 + 0.34 * k * rand(), Math.sin(a) * r * 0.8, 0.14 + 0.3 * k * (0.5 + 0.7 * rand())]); }
  return balls;
}
function sky() {
  const rand = rng(41), list = [], s0 = Math.atan2(SUN[2], SUN[0]);
  const put = (az, dist, y, s, balls, base) => list.push({ x: Math.cos(az) * dist, y, z: Math.sin(az) * dist, s, balls, base, off: rand() * 7, R: s * (Math.max(...balls.map((b) => Math.hypot(b[0], b[1], b[2]) + b[3])) + 0.05) });
  // Towers in groups with open sky between them; none stands in front of the sun.
  put(s0 + 0.62, 330, -20, 62, tower(rand, 46, 2.6, 0.35), 0);
  put(s0 + 0.9, 300, -16, 42, tower(rand, 34, 1.6, 0, 1.2), 0);
  put(s0 + 1.25, 420, -20, 60, tower(rand, 30, 1.2, 0, 1.5), 0);
  put(s0 + 1.95, 360, -20, 74, tower(rand, 60, 2.9, -0.3), 0);
  put(s0 + 2.24, 320, -16, 46, tower(rand, 34, 1.5, 0, 1.2), 0);
  put(s0 + 2.75, 520, -20, 60, tower(rand, 28, 1.1, 0, 1.7), 0);
  put(s0 + 3.2, 400, -20, 88, tower(rand, 66, 2.7, 0.5), 0);
  put(s0 + 3.5, 330, -16, 52, tower(rand, 40, 1.9, 0, 1.1), 0);
  put(s0 + 4.1, 480, -20, 62, tower(rand, 30, 1.0, 0, 1.8), 0);
  put(s0 + 4.6, 340, -18, 66, tower(rand, 54, 2.5, 0.25), 0);
  put(s0 + 4.88, 300, -16, 40, tower(rand, 32, 1.4, 0, 1.3), 0);
  put(s0 + 5.45, 430, -20, 66, tower(rand, 40, 1.9, 0, 1.2), 0);
  put(s0 + 5.72, 520, -20, 58, tower(rand, 28, 1.0, 0, 1.7), 0);
  put(s0 + 0.12, 600, -22, 60, tower(rand, 30, 0.8, 0, 2), 0);
  // A low bank all round behind them.
  for (let i = 0; i < 26; i++) put((i / 26) * TAU + rand() * 0.2, 560 + rand() * 260, -22, 52 + rand() * 26, tower(rand, 20, 0.55 + 0.4 * rand(), 0, 1.6), 0);
  // Overhead: flat underneath, heaped on top.
  for (const [az, el, d, s] of [[1.5, 0.5, 190, 34], [2.55, 0.62, 170, 30], [3.7, 0.46, 220, 44], [4.35, 0.8, 150, 26], [5.25, 0.55, 190, 30], [0.75, 0.75, 170, 24], [3.0, 1.12, 150, 27], [0.2, 0.98, 175, 20], [2.0, 0.93, 210, 26], [4.9, 1.16, 160, 20], [5.9, 0.7, 240, 26], [3.3, 0.72, 260, 30]]) { const h = d * Math.sin(el), r = d * Math.cos(el); put(s0 + az, r, h, s, raft(rand, 30), 0.02); }
  return list;
}
function puffs() { const rand = rng(77), list = []; for (let i = 0; i < 6; i++) { const b = []; for (let k = 0; k < 16; k++) { const a = rand() * TAU, r = Math.sqrt(rand()) * 0.5; b.push([Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.72 - 0.08, (rand() - 0.5) * 0.5, 0.16 + 0.22 * (1 - r) * (0.6 + 0.6 * rand())]); } list.push({ x: 0, y: 0, z: 0, s: 1, balls: b, off: i * 1.7, R: 1.2, puff: true }); } return list; }

function density(c, x, y, z) {
  const X = (x - c.x) / c.s, Y = (y - c.y) / c.s, Z = (z - c.z) / c.s; let d = -1;
  for (const b of c.balls) { const dx = X - b[0], dy = Y - b[1], dz = Z - b[2], q = dx * dx + dy * dy + dz * dz; if (q > b[3] * b[3] * 1.7) continue; const e = 1 - Math.sqrt(q) / b[3]; const h = clamp01(0.5 + (e - d) / 0.36); d = d * (1 - h) + e * h + 0.09 * h * (1 - h); }
  if (d < -0.32) return 0;
  const f = c.puff ? 0.62 : 0.42, n = noise(X * f + c.off, Y * f, Z * f) * 0.72 + noise(X * f * 3.3, Y * f * 3.3 + c.off, Z * f * 3.3) * 0.28;
  let v = d + (n - 0.5) * (c.puff ? 1.75 : 1.5);
  if (c.base !== undefined) v -= 2.2 * smooth(c.base + 0.12, c.base - 0.03, Y + (n - 0.5) * 0.12);
  return v <= 0 ? 0 : Math.min(1, v / (c.puff ? 0.85 : 0.16));
}
// Along a ray: [light, cover]
function march(list, ox, oy, oz, dx, dy, dz, sun, thick, jitter) {
  const hits = [];
  for (const c of list) {
    const lx = c.x - ox, ly = c.y + (c.puff ? 0 : c.s * 0.4) - oy, lz = c.z - oz, t = lx * dx + ly * dy + lz * dz, q = lx * lx + ly * ly + lz * lz - t * t, R = c.R;
    if (q > R * R) continue; const h = Math.sqrt(R * R - q); if (t + h > 0) hits.push([Math.max(0, t - h), t + h, c]);
  }
  hits.sort((a, b) => a[0] - b[0]);
  let T = 1, L = 0;
  for (const [t0, t1, c] of hits) {
    const st = c.s * (c.puff ? 0.03 : 0.028); let t = t0 + jitter * st;
    while (t < t1 && T > 0.012) {
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t, d = density(c, x, y, z);
      if (d <= 0) { t += st * 1.6; continue; }
      const a = 1 - Math.exp(-d * thick * st / c.s);
      // Light on its way in: some comes straight through, some after a few turns.
      let tau = 0, s = 0.035 * c.s, at = 0;
      for (let i = 0; i < 6; i++) { at += s; tau += density(c, x + sun[0] * at, y + sun[1] * at, z + sun[2] * at) * s; s *= 1.55; }
      tau *= thick / c.s;
      const mu = dx * sun[0] + dy * sun[1] + dz * sun[2], fwd = 0.75 + 0.6 * Math.pow(Math.max(0, mu), 4);
      const direct = Math.exp(-tau * 0.55) * 0.62 * fwd + Math.exp(-tau * 0.13) * 0.38, up = clamp01((y - c.y) / (c.s * (c.puff ? 0.9 : 1.4)) + (c.puff ? 0.5 : 0.1));
      const l = 0.8 * direct * (1 - 0.35 * Math.exp(-d * 3)) + 0.09 + 0.17 * up + (c.base > 0 ? 0.14 : 0);
      L += T * a * l; T *= 1 - a; t += st;
    }
    if (T <= 0.012) break;
  }
  return T > 0.995 ? [0, 0] : [L / (1 - T), 1 - T];
}

if (!isMainThread) {
  CUBE = workerData.cube; const { what, W, H, light, cover, next } = workerData, list = what === 'sky' ? sky() : puffs(), I = new Int32Array(next), Lo = new Float32Array(light), Co = new Float32Array(cover);
  const S = (() => { const v = [-0.45, 0.75, 0.5], l = Math.hypot(...v); return v.map((c) => c / l); })();
  for (;;) {
    const y = Atomics.add(I, 0, 1); if (y >= H) break;
    for (let x = 0; x < W; x++) {
      let r; const j = (((x * 0.7548776662 + y * 0.5698402909) % 1) + 1) % 1;
      if (what === 'sky') { const v = 1 - (y + 0.5) / H, e = (Math.PI / 2) * Math.pow(v, 1.6), a = ((x + 0.5) / W) * TAU; r = march(list, 0, 2, 0, Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a), SUN, 34, j); }
      else { const s = H / 2, c = list[Math.floor(x / s) + (y >= s ? 3 : 0)], u = ((x % s) + 0.5) / s * 2 - 1, v = 1 - ((y % s) + 0.5) / s * 2; r = march([c], u, v, 2, 0, 0, -1, S, 9, j); r[1] *= smooth(1, 0.72, Math.hypot(u, v)); }
      Lo[y * W + x] = r[0]; Co[y * W + x] = r[1];
    }
  }
  parentPort.postMessage('ok');
} else {
  (async () => {
    const k = +process.argv[2] || 1, cube = noiseCube(), out = [];
    for (const [what, W, H, q] of [['sky', 4096 * k, 1024 * k, 0.8], ['puffs', 768 * k, 512 * k, 0.86]]) {
      const light = new SharedArrayBuffer(W * H * 4), cover = new SharedArrayBuffer(W * H * 4), next = new SharedArrayBuffer(4), t = Date.now();
      await Promise.all(Array.from({ length: 4 }, () => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { cube, what, W, H, light, cover, next } }); w.on('message', ok); w.on('error', no); })));
      console.log(what, W, H, ((Date.now() - t) / 1000).toFixed(1) + ' s');
      // Where there is no cloud the light carries on from the nearest cloud, so an edge has no dark line.
      const L = new Float32Array(light), C = new Float32Array(cover);
      for (let y = 0; y < H; y++) { for (const dir of [1, -1]) { let last = 0; for (let n = 0; n < W * 2; n++) { const x = dir > 0 ? n % W : W - 1 - (n % W), i = y * W + x; if (C[i] > 0.02) last = L[i]; else if (last && !L[i]) L[i] = last; } } }
      const px = Buffer.alloc(W * H * 2); for (let i = 0; i < W * H; i++) { px[i] = Math.round(clamp01((L[i] || 0.6) / 1.05) * 255); px[W * H + i] = Math.round(clamp01(C[i]) * 255); }
      out.push([what, W, H * 2, q, px]);
    }
    const br = await require('playwright').chromium.launch(), p = await br.newPage();
    for (const [what, W, H, q, px] of out) {
      const b64 = await p.evaluate(async ([s, W, H, q]) => { const raw = atob(s), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H); for (let i = 0; i < W * H; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = raw.charCodeAt(i); im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); return c.toDataURL('image/webp', q).split(',')[1]; }, [px.toString('base64'), W, H, q]);
      const f = path.join(__dirname, `../assets/nimbus-${what}.webp`); fs.writeFileSync(f, Buffer.from(b64, 'base64')); console.log(f, (fs.statSync(f).size / 1024).toFixed(0) + ' KB');
    }
    await br.close();
  })();
}
