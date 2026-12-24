// The fighters' bodies. They are modelled by tools/fighters (every garment its own piece, three levels of detail)
// and arrive here packed in RH.FIGHTERS (assets/fighters.bin); this unpacks them, dresses them (one shader paints
// weave, leather, knitting, stitches, skin and eyes, per pixel) and brings them to life on the bones of src/rig.js.
(function (RH) {
  'use strict';

  const M = 1 / 40;
  const { B, BONES, ALL, MAT, KEYS, SIDE } = RH.rig;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // Three cuts of clothing: the coat and cap (0), the hooded parka (1) and the rambler's striped roll-neck
  // jumper, bush hat and spectacles (2). Each match deals every seat one of them at random (src/sim.js chars);
  // KIND is only the default. Colour tells the seats apart: jacket, band, skin, hair.
  const KIND = (id) => id & 1;

  // ---------- unpacking ----------
  // Raw deflate, straight through: the browser's own is only offered as a promise, and the first picture waits for this.
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const CO = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  // A table over 15 bits (codes read low bit first): symbol << 4 | length.
  function table(len, n) {
    const count = new Uint16Array(16), next = new Uint16Array(16);
    let max = 1;
    for (let i = 0; i < n; i++) { count[len[i]]++; if (len[i] > max) max = len[i]; }
    count[0] = 0;
    for (let b = 1, c = 0; b < 16; b++) { c = (c + count[b - 1]) << 1; next[b] = c; }
    const T = new Uint16Array(1 << max);
    for (let i = 0; i < n; i++) {
      const l = len[i]; if (!l) continue;
      let c = next[l]++, r = 0; for (let b = 0; b < l; b++) { r = (r << 1) | (c & 1); c >>= 1; }
      for (let j = r; j < T.length; j += 1 << l) T[j] = (i << 4) | l;
    }
    return { T, mask: (1 << max) - 1 };
  }
  function inflate(src) {
    let out = new Uint8Array(src.length * 4), op = 0, ip = 0, hold = 0, nb = 0;
    const need = (n) => { if (op + n > out.length) { const o = new Uint8Array(Math.max(out.length * 2, op + n)); o.set(out); out = o; } };
    const bits = (n) => { while (nb < n) { hold |= src[ip++] << nb; nb += 8; } const v = hold & ((1 << n) - 1); hold >>>= n; nb -= n; return v; };
    const sym = (h) => { while (nb < 15 && ip < src.length) { hold |= src[ip++] << nb; nb += 8; } const e = h.T[hold & h.mask]; hold >>>= e & 15; nb -= e & 15; return e >> 4; };
    const len = new Uint8Array(320);
    for (let last = 0; !last;) {
      last = bits(1); const type = bits(2);
      if (type === 0) {
        ip -= nb >> 3; hold = nb = 0;
        const n = src[ip] | (src[ip + 1] << 8); ip += 4; need(n); out.set(src.subarray(ip, ip + n), op); op += n; ip += n; continue;
      }
      let L, D;
      if (type === 1) { L = table(len.fill(8, 0, 144).fill(9, 144, 256).fill(7, 256, 280).fill(8, 280, 288), 288); D = table(len.fill(5, 0, 30), 30); } else {
        const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4;
        len.fill(0); for (let i = 0; i < nc; i++) len[CO[i]] = bits(3);
        const C = table(len, 19); len.fill(0);
        for (let i = 0; i < nl + nd;) { const s = sym(C); if (s < 16) len[i++] = s; else { const v = s === 16 ? len[i - 1] : 0; for (let n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); n > 0; n--) len[i++] = v; } }
        D = table(len.subarray(nl, nl + nd), nd); L = table(len.slice(0, nl), nl);
      }
      for (;;) {
        const s = sym(L);
        if (s < 256) { if (op === out.length) need(1); out[op++] = s; } else if (s === 256) break;
        else { const n = LB[s - 257] + bits(LX[s - 257]), q = sym(D), d = DB[q] + bits(DX[q]); need(n); for (let i = 0; i < n; i++, op++) out[op] = out[op - d]; }
      }
    }
    return out.subarray(0, op);
  }
  let PACK = null;
  function packed() {
    if (PACK) return PACK;
    const s = atob(RH.FIGHTERS || ''), a = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    RH.FIGHTERS = null;
    const u = inflate(a), v = new DataView(u.buffer, u.byteOffset, u.byteLength);
    PACK = []; let at = 12;
    for (let k = 0; k < 3; k++) { const n = v.getUint32(k * 4, true); PACK.push(u.slice(at, at + n)); at += n; }
    return PACK;
  }

  // One mesh per cut of clothes, shared by everybody who wears it. The three levels of detail lie behind one
  // another in the index and use the same vertices, the coarsest its first few thousand only.
  const BASES = {};
  function buildPieces(THREE, kind) {
    if (BASES[kind]) return BASES[kind];
    const now = () => (typeof performance !== 'undefined' ? performance.now() : 0), t0 = now();
    const u = packed()[kind], v = new DataView(u.buffer, u.byteOffset, u.byteLength), nv = v.getUint32(0, true);
    const ni = [16, 20, 24].map((o) => v.getUint32(o, true)), lo = [28, 32, 36].map((o) => v.getFloat32(o, true)), hi = [40, 44, 48].map((o) => v.getFloat32(o, true));
    let at = 52;
    const bytes = (o, st, of) => { let q = 0; for (let i = 0; i < nv; i++) { q = (q + u[at + i]) & 255; o[i * st + of] = q; } at += nv; };
    const words = (n, f) => { let q = 0; for (let i = 0; i < n; i++) { const d = u[at + i] | (u[at + n + i] << 8); q = (q + ((d >> 1) ^ -(d & 1))) & 65535; f(i, q); } at += n * 2; };
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), dat = new Uint8Array(nv * 4), run = new Float32Array(nv), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), oct = new Uint8Array(nv * 2);
    for (let c = 0; c < 3; c++) { const k = (hi[c] - lo[c]) / 65535; words(nv, (i, q) => { pos[i * 3 + c] = lo[c] + q * k; }); }
    bytes(oct, 2, 0); bytes(oct, 2, 1);
    for (let i = 0; i < nv; i++) {
      let a = oct[i * 2] / 127 - 1, b = oct[i * 2 + 1] / 127 - 1; const c = 1 - Math.abs(a) - Math.abs(b);
      if (c < 0) { const t = (1 - Math.abs(b)) * (a < 0 ? -1 : 1); b = (1 - Math.abs(a)) * (b < 0 ? -1 : 1); a = t; }
      const l = 127 / (Math.hypot(a, b, c) || 1); nor[i * 4] = Math.round(a * l); nor[i * 4 + 1] = Math.round(b * l); nor[i * 4 + 2] = Math.round(c * l);
    }
    for (let c = 0; c < 4; c++) bytes(dat, 4, c); // material, shelter, wear, distance to the seam
    words(nv, (i, q) => { run[i] = (q > 32767 ? q - 65536 : q) / 10000; });
    for (let c = 0; c < 4; c++) bytes(si, 4, c);
    for (let c = 1; c < 4; c++) bytes(sw, 4, c);
    for (let i = 0; i < nv; i++) sw[i * 4] = 255 - sw[i * 4 + 1] - sw[i * 4 + 2] - sw[i * 4 + 3];
    const index = new Uint16Array(ni[0] + ni[1] + ni[2]), lods = [];
    let o = 0; for (const n of ni) { const s = o; words(n, (i, q) => { index[s + i] = q; }); lods.push([s, n]); o += n; }
    const geo = new THREE.BufferGeometry(), A = (n, a, k, norm) => geo.setAttribute(n, new THREE.BufferAttribute(a, k, !!norm));
    A('position', pos, 3); A('normal', nor, 4, true); A('aDat', dat, 4, true); A('aRun', run, 1); A('skinIndex', si, 4); A('skinWeight', sw, 4, true);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingSphere();
    geo.setDrawRange(0, ni[0]);
    return (BASES[kind] = { geo, lods, tris: ni[0] / 3, verts: nv, ms: now() - t0 });
  }

  // ---------- colours and finish ----------
  const PATCHES = ['#6c6650', '#585c5a', '#5a4e6c', '#6a5a2a'];
  const HAIRS = ['#33251a', '#1b1512', '#6a4a26', '#15100e'];
  const IRIS = [['#4d6c80', '#93b0b0'], ['#3a2414', '#6b4424'], ['#46583a', '#8fa060'], ['#2a1a10', '#573822']];
  // What the shader paints on it.
  const TWILL = 0, LEATHER = 1, FLESH = 2, PLAIN = 3, GUM = 4, KNITTED = 5, CORD = 6, STRANDS = 7, EYEBALL = 8, WOOL = 9, WEAVE = 10;
  function palette(id, fit, team, kind) {
    const mul = (hex, k) => '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');
    const P = [];
    // colour, roughness, metalness, finish, glow
    const def = (n, c, r, m, f, glow) => { P[MAT[n]] = { c, r, m, f, glow: glow || 0 }; };
    def('SKIN', fit.skin, 0.56, 0, FLESH);
    def('JACKET', fit.jacket, 0.9, 0, TWILL, 0.04);
    def('JDARK', mul(fit.jacket, 0.62), 0.93, 0, kind === 2 ? KNITTED : TWILL, 0.02);
    def('BAND', mul(team.main, 0.92), 0.62, 0, WEAVE, 0.3);
    def('TROUSER', mul(fit.trousers, kind === 2 ? 1.75 : 1.5), 0.94, 0, kind === 2 ? CORD : TWILL);
    def('PATCH', PATCHES[id] || PATCHES[KIND(id)], 0.74, 0, LEATHER);
    def('BOOT', mul(fit.boots, 1.45), 0.5, 0, LEATHER);
    def('SOLE', '#26221e', 0.9, 0, GUM);
    def('BELT', '#4a3221', 0.54, 0, LEATHER);
    def('METAL', '#a5a39b', 0.36, 0.85, PLAIN);
    def('GLOVE', fit.gloves, 0.6, 0, LEATHER);
    def('LINING', mul(fit.lining, 1.15), 0.96, 0, CORD);
    def('HAIR', HAIRS[id] || HAIRS[KIND(id)], 0.55, 0, STRANDS);
    def('CAP', kind === 2 ? '#7a6f52' : '#6f664c', 0.94, 0, WEAVE);
    def('CANVAS', '#7a6d50', 0.94, 0, WEAVE);
    def('STRAP', '#4b3524', 0.56, 0, LEATHER);
    def('SCARF', '#4a5468', 0.96, 0, WOOL);
    def('EYE', '#e8e3da', 0.1, 0, EYEBALL);
    def('LENS', '#3b2a14', 0.05, 0.55, PLAIN);
    def('RUBBER', '#26231f', 0.62, 0, GUM);
    def('BANDANA', '#4a5256', 0.95, 0, TWILL);
    def('BLANKET', '#6d6f64', 0.98, 0, WOOL);
    def('KNIT', '#e2d6bc', 0.95, 0, KNITTED, 0.01);
    def('LACE', '#b7a888', 0.9, 0, WEAVE);
    def('BRASS', '#b08a48', 0.34, 0.9, PLAIN);
    def('FLEECE', '#cdbf9f', 1, 0, WOOL);
    return P;
  }

  // Fine grain for the finishes, four in one small tile: weave, hide, pores, stains. One for everybody.
  let DETAIL = null;
  function detailMap(THREE) {
    if (DETAIL) return DETAIL;
    const N = 256, d = new Uint8Array(N * N * 4), rnd = RH.rng(9917);
    const layer = (n) => {
      const gr = new Float32Array(n * n), o = new Float32Array(N * N), k = n / N; for (let i = 0; i < gr.length; i++) gr[i] = rnd();
      for (let y = 0; y < N; y++) { const fy = y * k, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty), a = iy * n, b = ((iy + 1) % n) * n; for (let x = 0; x < N; x++) { const fx = x * k, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), i2 = (ix + 1) % n; o[x + y * N] = (gr[ix + a] * (1 - sx) + gr[i2 + a] * sx) * (1 - sy) + (gr[ix + b] * (1 - sx) + gr[i2 + b] * sx) * sy; } }
      return o;
    };
    const g4 = layer(4), g8 = layer(8), g16 = layer(16), g32 = layer(32), g64 = layer(64), g128 = layer(128);
    // Hide: cells with creases between them.
    const C = 26, cx = new Float32Array(C * C), cy = new Float32Array(C * C); for (let i = 0; i < C * C; i++) { cx[i] = rnd(); cy[i] = rnd(); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = x + y * N, u = x * C / N, v = y * C / N, iu = u | 0, iv = v | 0; let a = 9, b = 9;
      for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const c = (iu + p + C) % C + ((iv + q + C) % C) * C, dx = iu + p + cx[c] - u, dy = iv + q + cy[c] - v, r = dx * dx + dy * dy; if (r < a) { b = a; a = r; } else if (r < b) b = r; }
      const crease = clamp((Math.sqrt(b) - Math.sqrt(a)) * 2.6, 0, 1);
      const over = ((x >> 1) + (y >> 1)) & 3, wv = over < 2 ? Math.sin(((x & 1) + 0.5) * Math.PI / 2) : 0.45 * Math.sin(((y & 1) + 0.5) * Math.PI / 2);
      d[i * 4] = 255 * clamp(0.2 + 0.45 * wv + 0.3 * g64[i] + 0.18 * g128[i], 0, 1);
      d[i * 4 + 1] = 255 * clamp(0.12 + 0.62 * crease + 0.26 * g128[i], 0, 1);
      d[i * 4 + 2] = 255 * clamp(0.5 + 0.5 * (g128[i] - 0.5) + 0.35 * (g32[i] - 0.5), 0, 1);
      d[i * 4 + 3] = 255 * clamp(g4[i] * 0.42 + g8[i] * 0.3 + g16[i] * 0.18 + g64[i] * 0.1, 0, 1);
    }
    DETAIL = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    DETAIL.wrapS = DETAIL.wrapT = THREE.RepeatWrapping; DETAIL.magFilter = THREE.LinearFilter; DETAIL.minFilter = THREE.LinearMipmapLinearFilter; DETAIL.generateMipmaps = true; DETAIL.anisotropy = 4; DETAIL.needsUpdate = true;
    return DETAIL;
  }

  const NM = Object.keys(MAT).length;
  const BD = RH.rig.bind();
  // The sleeve's own axes, to lay the knitting round the arm.
  const ARMX = (() => { const s = BD.J.shoulderR, e = BD.J.elbowR, w = BD.J.wristR, d = [w[0] - s[0], w[1] - s[1], w[2] - s[2]], l = Math.hypot(...d), y = d.map((v) => v / l); const k = y[0], x = [1 - k * y[0], -k * y[1], -k * y[2]], lx = Math.hypot(...x), X = x.map((v) => v / lx), Z = [X[1] * y[2] - X[2] * y[1], X[2] * y[0] - X[0] * y[2], X[0] * y[1] - X[1] * y[0]]; void e; return { s, X, Z }; })();
  const v3 = (a) => `vec3(${a.map((v) => v.toFixed(5)).join(', ')})`;

  const VERT_HEAD = `#include <common>
attribute vec4 aDat; attribute float aRun;
uniform vec4 uCol[${NM}]; uniform vec4 uFin[${NM}];
varying vec3 vTint; varying vec4 vFin; varying vec4 vDat; varying vec3 vObj; varying vec3 vObjN;`;
  const FRAG_HEAD = `#include <common>
uniform sampler2D tDetail; uniform vec3 uStripe; uniform vec3 uIris; uniform vec3 uIris2; uniform vec3 uFace;
varying vec3 vTint; varying vec4 vFin; varying vec4 vDat; varying vec3 vObj; varying vec3 vObjN;
vec4 triRH(vec3 p, vec3 w, float s) { return texture2D(tDetail, p.zy * s) * w.x + texture2D(tDetail, p.xz * s) * w.y + texture2D(tDetail, p.xy * s) * w.z; }
vec3 bumpRH(vec3 sp, vec3 n, float h, float side) {
  vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * side;
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
// How far round the leg, the body or the arm (metres): for ribs and stitches.
float roundRH(vec3 p, float run, float cord) {
  if (cord > 0.5) return p.y < 0.93 ? atan(abs(p.z) - 0.111, p.x) * 0.074 : atan(p.z, p.x) * 0.14;
  if (run < 0.72) { vec3 q = vec3(p.x, p.y, abs(p.z)) - ${v3(ARMX.s)}; return atan(dot(q, ${v3(ARMX.Z)}), dot(q, ${v3(ARMX.X)}) - 0.02) * 0.053; }
  return atan(p.z, p.x) * 0.155;
}`;
  const FRAG_COLOR = `#include <color_fragment>
float fRH = floor(vFin.z + 0.5), seenRH = vDat.y, wearRH = vDat.z * 2.0 - 1.0, seamRH = vDat.w * 0.02, runRH = vDat.x;
vec3 onRH = normalize(vObjN), twRH = pow(abs(onRH), vec3(5.0)); twRH /= twRH.x + twRH.y + twRH.z;
bool clothRH = fRH < 0.5 || fRH > 9.5, softRH = clothRH || fRH == 5.0 || fRH == 6.0 || fRH == 9.0;
float distRH = length(vViewPosition), pxRH = max(length(dFdx(vObj)), length(dFdy(vObj)));
vec4 dtRH = triRH(vObj, twRH, fRH == 1.0 ? 8.5 : fRH == 2.0 ? 20.0 : fRH > 9.5 ? 5.2 : 8.0);
vec4 grRH = triRH(vObj + vec3(0.13, 0.0, 0.31), twRH, 1.15);
vec3 cRH = vTint; float hRH = 0.0, roRH = vFin.x, sheenRH = 0.0;
float stainRH = grRH.a;
if (clothRH) {
  // Twill or canvas: threads, slubs, and the sun's bleaching on what faces the sky.
  hRH = dtRH.r * (fRH > 9.5 ? 0.00042 : 0.00028);
  cRH *= 0.8 + 0.4 * dtRH.r; sheenRH = 0.3;
} else if (fRH == 1.0) {
  hRH = dtRH.g * 0.00042; cRH *= 0.76 + 0.42 * dtRH.g; roRH *= 1.18 - 0.36 * dtRH.g; sheenRH = 0.06;
} else if (fRH == 5.0) {
  // Knitting: columns of little Vs; the jumper's stripes change colour stitch by stitch.
  float u = roundRH(vObj, runRH, 0.0) / 0.0074, col = fract(u) - 0.5, row = runRH / 0.0062 + abs(col) * 1.15, r = fract(row) - 0.5;
  float fine = clamp(1.6 - pxRH * 420.0, 0.0, 1.0), vee = (1.0 - 4.0 * r * r) * (1.0 - smoothstep(0.3, 0.5, abs(col)));
  hRH = vee * 0.0019 * fine; cRH *= mix(0.94, 0.72 + 0.4 * vee, fine) * (0.92 + 0.16 * dtRH.r);
  if (vFin.y > 1.5) { float band = (floor(row) + 0.5 - 0.35) * 0.0062, st = step(0.5, fract(band / 0.0792 + 0.22)); cRH = mix(cRH, uStripe * (cRH / max(vTint, vec3(0.02))), st); }
  sheenRH = 0.42;
} else if (fRH == 6.0) {
  float u = roundRH(vObj, runRH, 1.0) / 0.0052, fine = clamp(1.5 - pxRH * 520.0, 0.0, 1.0), rib = abs(sin(u * 3.14159));
  rib = mix(0.62, sqrt(rib), fine); hRH = rib * 0.0010 * fine; cRH *= 0.62 + 0.5 * rib; cRH *= 0.9 + 0.2 * dtRH.b; sheenRH = 0.5;
} else if (fRH == 9.0) {
  // Wool: a fuzz with loose threads across it.
  float fz = triRH(vObj, twRH, 13.0).a, th = triRH(vObj.yzx, twRH.yzx, 9.0).r;
  hRH = (fz * 0.0034 + th * 0.0006) * clamp(1.5 - pxRH * 300.0, 0.0, 1.0); cRH *= 0.66 + 0.46 * fz + 0.2 * th; sheenRH = 0.6;
} else if (fRH == 7.0) {
  float a = atan(vObj.z, vObj.x + 0.015), s = texture2D(tDetail, vec2(a * 2.6, vObj.y * 1.1)).a * 0.6 + texture2D(tDetail, vec2(a * 5.2, vObj.y * 1.7 + 0.4)).b * 0.55;
  hRH = s * 0.0016 * clamp(1.5 - pxRH * 420.0, 0.0, 1.0); cRH *= 0.42 + 1.05 * s; roRH = 0.42 + 0.3 * s; sheenRH = 0.2;
} else if (fRH == 4.0) { hRH = dtRH.g * 0.0002; cRH *= 0.88 + 0.24 * dtRH.g; }
if (fRH == 2.0) {
  // Skin, in the head's own measure: blood under the cheeks, nose and ears, a beard's shadow, lips.
  vec3 q = vec3(vObj.x / 1.075, (vObj.y - 1.58) / 1.075 + 1.6, abs(vObj.z) / 1.075);
  hRH = dtRH.b * 0.00026; cRH *= 0.86 + 0.28 * dtRH.b;
  float front = smoothstep(0.03, 0.06, q.x);
  float blood = front * (0.75 * exp(-dot(vec2(q.y - 1.678, q.z - 0.046) / vec2(0.017, 0.02), vec2(q.y - 1.678, q.z - 0.046) / vec2(0.017, 0.02))) + 0.7 * smoothstep(0.106, 0.121, q.x)) + 0.6 * smoothstep(0.078, 0.09, q.z);
  cRH = mix(cRH, cRH * vec3(1.14, 0.84, 0.78), clamp(blood, 0.0, 1.0) * 0.7);
  float under = front * exp(-pow((q.y - 1.6925) / 0.006, 2.0) - pow((q.z - 0.032) / 0.017, 2.0)) + front * 0.8 * exp(-pow((q.y - 1.7185) / 0.006, 2.0) - pow((q.z - 0.033) / 0.02, 2.0));
  cRH *= mix(vec3(1.0), vec3(0.74, 0.62, 0.62), clamp(under, 0.0, 1.0) * 0.45);
  vec2 lp = vec2((q.y - 1.6372) / 0.0108, q.z / 0.0245); float lip = smoothstep(1.15, 0.7, dot(lp, lp)) * smoothstep(0.088, 0.094, q.x);
  float beard = smoothstep(1.652, 1.63, q.y + q.z * -0.35) * smoothstep(-0.03, 0.02, q.x) * smoothstep(1.565, 1.6, q.y) + 0.7 * front * smoothstep(1.646, 1.65, q.y) * smoothstep(1.664, 1.659, q.y) * smoothstep(0.03, 0.022, q.z);
  float grain = texture2D(tDetail, vec2(vObj.z * 11.0, vObj.y * 11.0 + vObj.x * 4.0)).b;
  cRH = mix(cRH, cRH * vec3(0.5, 0.47, 0.48), clamp(beard, 0.0, 1.0) * uFace.x * (1.0 - lip) * (0.72 + 0.5 * smoothstep(0.42, 0.6, grain)));
  cRH = mix(cRH, vTint * vec3(0.86, 0.5, 0.46), lip * 0.72); roRH = mix(roRH, 0.36, lip) - 0.1 * front * smoothstep(0.1, 0.12, q.x);
  stainRH = 0.62;
}
if (fRH == 8.0) {
  // The eye: white with a little red in the corners, an iris with spokes and a dark rim, the pupil, all wet.
  vec3 e = (vObj - vec3(0.0790, 1.69395, sign(vObj.z) * 0.03494)) / 0.01634; float r = length(e.yz), a = atan(e.y, e.z);
  cRH = mix(vTint, vTint * vec3(1.0, 0.72, 0.66), smoothstep(0.5, 0.95, abs(e.z)) * 0.7) * (1.0 - 0.35 * smoothstep(0.3, 0.75, r));
  float sp = texture2D(tDetail, vec2(a * 0.95, r * 0.35)).b, ir = smoothstep(0.415, 0.385, r) * step(0.0, e.x);
  vec3 ic = mix(uIris2, uIris, smoothstep(0.12, 0.36, r)) * (0.5 + 1.1 * sp) * (1.0 - 0.75 * smoothstep(0.33, 0.4, r)); ic *= 1.0 + 0.5 * smoothstep(0.1, -0.3, e.y);
  cRH = mix(cRH, ic, ir); cRH *= 1.0 - 0.97 * smoothstep(0.165, 0.14, r) * step(0.0, e.x);
  cRH *= 0.55 + 0.45 * smoothstep(0.42, 0.02, e.y); stainRH = 0.62; roRH = 0.07;
}
// Rubbed pale where it sticks out, dark and dirty where it folds in.
if (fRH < 1.5 || fRH == 6.0 || fRH > 9.5 || fRH == 4.0) {
  float rub = smoothstep(0.12, 0.75, wearRH + (dtRH.a - 0.5) * 0.35);
  cRH = mix(cRH, cRH * 1.45 + vec3(0.022, 0.02, 0.016), rub * (fRH == 1.0 ? 0.62 : 0.42)); roRH = mix(roRH, roRH * 0.86, rub * step(0.5, fRH) * step(fRH, 1.5));
}
if (fRH == 3.0) { cRH *= mix(0.55, 1.12, smoothstep(-0.5, 0.35, wearRH)) * (0.86 + 0.26 * dtRH.b); roRH += 0.22 * (1.0 - smoothstep(-0.5, 0.2, wearRH)) + 0.12 * (dtRH.b - 0.5); }
cRH *= 1.0 - 0.32 * smoothstep(0.05, 0.6, -wearRH) * (fRH == 8.0 ? 0.0 : 1.0);
cRH *= 0.8 + 0.34 * stainRH;
if (softRH) cRH = mix(cRH, cRH * 1.16 + 0.006, max(0.0, onRH.y) * 0.5);
// Dust and mud from the ground up.
float mudRH = fRH == 8.0 ? 0.0 : smoothstep(0.5, 0.0, vObj.y) * (0.16 + 0.5 * smoothstep(0.42, 0.72, grRH.a) * smoothstep(0.34, 0.02, vObj.y)); cRH = mix(cRH, vec3(0.142, 0.112, 0.078) * (0.7 + 0.6 * dtRH.b), mudRH); roRH = mix(roRH, 0.96, mudRH);
// Stitches: the cloth drawn in along the seam, and a thread that goes under and over.
float nearRH = clamp(1.7 - pxRH * 900.0, 0.0, 1.0);
if (nearRH > 0.0 && seamRH < 0.008 && fRH != 5.0 && fRH != 8.0) {
  vec2 gs = vec2(dFdx(seamRH), dFdy(seamRH)); vec3 al = abs(dFdx(vObj) * -gs.y + dFdy(vObj) * gs.x);
  float ln = al.x > al.y && al.x > al.z ? vObj.x : al.y > al.z ? vObj.y : vObj.z, ph = fract(ln / 0.0062);
  float dash = smoothstep(0.08, 0.2, ph) * smoothstep(0.78, 0.66, ph), thr = smoothstep(0.00115, 0.0006, seamRH) * dash;
  float pull = exp(-seamRH * seamRH / 0.0000052);
  hRH += (thr * 0.0009 - pull * 0.0013) * nearRH;
  cRH *= 1.0 - 0.34 * pull * nearRH; cRH = mix(cRH, vTint * 1.5 + 0.045, thr * nearRH * 0.8);
}
diffuseColor.rgb = cRH * mix(0.42, 1.0, smoothstep(0.0, 0.85, seenRH));
// Loose fibres catch the light along the outline.
diffuseColor.rgb *= 1.0 + sheenRH * 1.7 * pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
hRH *= clamp(1.5 - distRH * 0.085, 0.0, 1.0);`;

  // ---------- player-made skins (src/skins.js) ----------
  // The same shader with a few things more: colour and finish per part from the skin, patterns, brush paint
  // (a colour per vertex), stickers laid on flat from one sheet, and things that move and glow.
  const VERT_SKIN = `\nattribute vec4 aPaint; uniform vec4 uPc[${NM}]; uniform vec4 uPp[${NM}]; varying vec4 vPaint; varying vec4 vPatC; varying vec4 vPatP;`;
  const SLOTS = 24, FX = { get value() { return ((typeof performance !== 'undefined' ? performance.now() : 0) / 1000) % 1000; } };
  // The materials of the legs: their patterns go round each leg.
  const LEGS = ['TROUSER', 'BOOT', 'SOLE', 'LACE'];
  const FRAG_SKIN = `
varying vec4 vPaint; varying vec4 vPatC; varying vec4 vPatP;
uniform float uGrime; uniform float uTime; uniform sampler2D tDecal; uniform int uDecals; uniform vec4 uDP[${SLOTS}]; uniform vec4 uDT[${SLOTS}]; uniform vec4 uDN[${SLOTS}];
float hashRH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Cells: how far to the nearest middle, how far to the edge, the cell's own number.
vec3 cellRH(vec2 q) {
  vec2 g = floor(q), f = fract(q); float a = 9.0, b = 9.0, id = 0.0;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 o = vec2(float(x), float(y)), c = g + o, r = o + 0.15 + 0.7 * vec2(hashRH(c), hashRH(c + 71.7)) - f; float d = dot(r, r);
    if (d < a) { b = a; a = d; id = hashRH(c + 13.1); } else if (d < b) b = d;
  }
  return vec3(sqrt(a), sqrt(b) - sqrt(a), id);
}
vec3 rainRH(float h) { return pow(clamp(0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.333, 0.667))), 0.0, 1.0), vec3(1.4)); }`;
  const PATTERN = `vec3 tintRH = vTint, plusRH = vec3(0.0);
bool legRH = vPatC.a > 99.0 || (runRH < 0.72 && vObj.y < 0.93 && abs(vObj.z) < 0.3);
int ptRH = int(mod(vPatC.a + 0.5, 100.0)), fxRH = int(vPatP.z + 0.001);
float tmRH = uTime * fract(vPatP.z + 0.001) * 4.0, glowRH = vFin.w, kRH = 0.0;
if (fxRH == 2) tintRH = rainRH(vObj.y * 0.7 + vObj.z * 0.25 - tmRH * 0.12);
if (ptRH > 0) {
  float s = max(vPatP.x, 0.006), ca = cos(vPatP.y), sa = sin(vPatP.y), run = fxRH == 3 ? tmRH * 0.7 : 0.0;
  vec2 q = mat2(ca, sa, -sa, ca) * vec2(roundRH(vObj, runRH, legRH ? 1.0 : 0.0), vObj.y) / s;
  vec3 o = vObj - vec3(0.0, run * s, 0.0); q.y -= run;
  float k = 0.0, mean = 0.5, w = clamp(pxRH / s * 1.2, 0.015, 0.4);
  if (ptRH == 1) k = step(0.5, fract(q.y * 0.5));
  else if (ptRH == 2) { k = step(abs(fract(q.x) - 0.5), 0.09); mean = 0.18; }
  else if (ptRH == 3) k = mod(floor(q.x) + floor(q.y), 2.0);
  else if (ptRH == 4) { vec2 d = q; d.x += 0.5 * mod(floor(d.y), 2.0); k = step(length(fract(d) - 0.5), 0.3); mean = 0.28; }
  else if (ptRH == 5) k = step(0.5, fract(q.y * 0.5 + abs(fract(q.x * 0.5) - 0.5)));
  else if (ptRH == 6) { float n1 = triRH(o, twRH, 0.25 / s).a, n2 = triRH(o.zxy + 0.37, twRH.zxy, 0.25 / s).a; k = n1 > 0.54 ? 1.0 : n2 > 0.56 ? 0.45 : 0.0; }
  else if (ptRH == 7) k = smoothstep(0.64, 0.67, triRH(o + 0.21, twRH, 0.2 / s).a);
  else if (ptRH == 8) { k = dot(vec2(vObj.y - 1.0, vObj.x), vec2(ca, sa)) / (s * 6.0) + 0.5; k = fxRH == 3 ? 0.5 + 0.5 * sin(k * 3.14159 - run * 1.5) : clamp(k, 0.0, 1.0); }
  else if (ptRH == 9) { vec2 r = vec2(1.0, 1.732), h = r * 0.5, a = mod(q, r) - h, b = mod(q - h, r) - h, g = abs(dot(a, a) < dot(b, b) ? a : b); k = smoothstep(0.45 - w * 0.6, 0.45 + w * 0.6, max(dot(g, r * 0.5), g.x)); mean = 0.25; }
  else if (ptRH == 10) { float row = floor(q.y * 2.0); vec2 f = vec2(fract(q.x + 0.5 * mod(row, 2.0)) - 0.5, fract(q.y * 2.0) * 0.5); float d = length(f); if (d > 0.5) d = length(vec2(abs(f.x) - 0.5, f.y - 0.5)); k = pow(clamp(d * 2.0, 0.0, 1.0), 3.0); mean = 0.35; }
  else if (ptRH == 11) { float n1 = triRH(o, twRH, 0.1 / s).a, n2 = triRH(o.zxy + 0.37, twRH.zxy, 0.16 / s).a; k = smoothstep(-0.1, 0.1, sin((q.y * 0.75 + n1 * 2.2) * 6.28318) - 0.2 - (n2 - 0.5) * 4.5); }
  else if (ptRH == 12) { vec3 c = cellRH(q); float n = triRH(o, twRH, 0.9 / s).a; float rim = smoothstep(0.17, 0.2, c.x) * smoothstep(0.42, 0.38, c.x + (n - 0.5) * 0.7); k = max(rim * step(0.44, n + 0.12 * c.z), smoothstep(0.2, 0.17, c.x) * 0.35); mean = 0.35; }
  else if (ptRH == 13) { float row = floor(q.y * 2.0); vec2 f = vec2(fract(q.x + 0.5 * mod(row, 2.0)), fract(q.y * 2.0)); f = 0.5 - abs(f - 0.5); k = max(1.0 - smoothstep(0.035 - w * 0.4, 0.035 + w * 0.6, f.x), 1.0 - smoothstep(0.07 - w * 0.8, 0.07 + w * 1.2, f.y)); mean = 0.2; }
  else if (ptRH == 14) { vec2 f = fract(q * 0.5); k = 0.42 * step(0.5, f.x) + 0.42 * step(0.5, f.y); k = max(k, max(step(abs(f.x - 0.25), 0.03), step(abs(f.y - 0.25), 0.03)) * 0.9); mean = 0.45; }
  else if (ptRH == 15) k = smoothstep(-w, w, sin((q.y + 0.35 * sin(q.x * 3.14159)) * 3.14159));
  else if (ptRH == 16) { vec2 c = floor(q * 2.0), f = fract(q * 2.0); k = mod(c.x + c.y, 4.0) < 1.5 ? 0.35 + 0.65 * sin(f.x * 3.14159) : 0.3 * sin(f.y * 3.14159); mean = 0.4; }
  else if (ptRH == 17) {
    vec2 c = floor(q), f = fract(q) - 0.5; float th = 0.05 - w * 0.4, line = 0.0;
    if (f.x > 0.0 ? hashRH(c) > 0.45 : hashRH(c - vec2(1.0, 0.0)) > 0.45) line = max(line, 1.0 - smoothstep(th, th + w, abs(f.y)));
    if (f.y > 0.0 ? hashRH(c + 57.0) > 0.45 : hashRH(c + 57.0 - vec2(0.0, 1.0)) > 0.45) line = max(line, 1.0 - smoothstep(th, th + w, abs(f.x)));
    float d = length(f); if (hashRH(c + 9.0) > 0.62) line = max(line * step(0.2, d), 1.0 - smoothstep(0.05, 0.05 + w, abs(d - 0.16)));
    k = line; mean = 0.2;
  }
  else if (ptRH == 18) { float n = triRH(o, twRH, 0.35 / s).a; k = 1.0 - smoothstep(max(0.0, 0.05 - w * 0.5), 0.07 + w * 0.5, cellRH(q * 0.7 + n * 1.4).y); mean = 0.16; }
  else if (ptRH == 19) {
    float n = triRH(o, twRH, 0.09 / s).a; vec2 c = floor(q * 2.0), f = fract(q * 2.0) - 0.5; float h = hashRH(c);
    k = smoothstep(0.44, 0.7, n) * 0.75; float star = step(0.82, h) * smoothstep(0.05 + 0.2 * fract(h * 41.0), 0.0, length(f - 0.3 * vec2(fract(h * 77.0) - 0.5, fract(h * 131.0) - 0.5)));
    star *= clamp(1.6 - pxRH / s * 4.0, 0.0, 1.0); plusRH = vec3(star); k = max(k, star); mean = k;
  }
  else if (ptRH == 20) { vec2 c = floor(q * 2.0), b = floor(q * 0.5); float n = 0.5 * hashRH(b) + 0.3 * hashRH(floor(q) + 5.0) + 0.2 * hashRH(c + 11.0); k = n > 0.58 ? 1.0 : n > 0.44 ? 0.45 : 0.0; mean = 0.42; }
  else if (ptRH == 21) { vec2 d = q; d.x += 0.5 * mod(floor(d.y), 2.0); float r = 0.68 * (1.0 - clamp(vObj.y / 1.75, 0.0, 1.0)) + 0.06; k = 1.0 - smoothstep(r - w, r + w, length(fract(d) - 0.5)); mean = clamp(r * r * 3.0, 0.0, 1.0); }
  else if (ptRH == 22) { vec2 h = vec2(q.x - q.y * 0.577, q.y * 1.155), c = floor(h), f = fract(h); k = hashRH(c * 2.0 + (f.x + f.y > 1.0 ? 1.0 : 0.0) + 3.0); mean = k; }
  else if (ptRH == 23) { vec2 d = q; d.x += 0.5 * mod(floor(d.y), 2.0); d = fract(d) - 0.5; float a = abs(mod(atan(d.x, d.y) + 0.62832, 1.25664) - 0.62832), r = length(d); vec2 e = vec2(cos(a), sin(a)) * r - vec2(0.4, 0.0); k = smoothstep(-w, w, -dot(e, vec2(0.314, 0.949))); mean = 0.2; }
  else { float c = q.x * 1.4, i = floor(c), f = fract(c) - 0.5, top = vObj.y > 1.0 ? 1.36 : 0.74, n = hashRH(vec2(i, top)), low = top - (0.04 + 0.22 * n); float d = vObj.y > low ? abs(f) - 0.36 : length(vec2(f, (vObj.y - low) / s * 1.4)) - 0.36; k = max(step(top - 0.02, vObj.y + 0.02 * cos(f * 6.28318)), 1.0 - smoothstep(-w, w, d)); if (vObj.y > 1.0 ? vObj.y < 1.02 : vObj.y < 0.4) k = 0.0; mean = k; }
  if (ptRH != 6 && ptRH != 7 && ptRH != 8) k = mix(mean, k, clamp(1.8 - pxRH / s * 3.0, 0.0, 1.0));
  tintRH = mix(tintRH, vPatC.rgb, k) + plusRH * 0.8; glowRH = mix(glowRH, vPatP.w, k); kRH = k;
}
if (fxRH == 1) glowRH = max(glowRH, 0.5) * (0.2 + 0.8 * (0.5 + 0.5 * sin(tmRH * 2.4)));
else if (fxRH == 4) glowRH = max(glowRH, 0.4) * (0.55 + 0.9 * texture2D(tDetail, vec2(tmRH * 0.055, vObj.y * 0.12 + tmRH * 0.02)).a);
else if (fxRH == 5) { float b = pow(0.5 + 0.5 * sin((vObj.y + vObj.z * 0.4) * 4.5 - tmRH * 1.8), 26.0); tintRH += (tintRH + 0.12) * b; glowRH += 0.5 * b; }
else if (fxRH == 6) tintRH = mix(tintRH, vPatC.rgb, smoothstep(0.9, 0.35, abs(dot(normalize(vNormal), normalize(vViewPosition)))));
glowRH *= 1.0 - vPaint.a;
tintRH = tintRH * (1.0 - vPaint.a) + vPaint.rgb;
`;
  const DECALS = `
vec3 dxRH = dFdx(vObj), dyRH = dFdy(vObj), lampRH = vec3(0.0);
for (int i = 0; i < ${SLOTS}; i++) {
  if (i >= uDecals) break;
  vec3 d = vObj - uDP[i].xyz, n = uDN[i].xyz, t = uDT[i].xyz, b = cross(n, t);
  float u = dot(d, t) * uDP[i].w, v = dot(d, b) * uDT[i].w;
  if (abs(u) < 0.5 && abs(v) < 0.5 && abs(dot(d, n)) < 0.4 / min(uDP[i].w, uDT[i].w) + 0.015 && dot(onRH, n) > 0.2) {
    float c = floor(uDN[i].w + 0.001); vec2 cell = vec2(mod(c, 4.0), 3.0 - floor(c / 4.0));
    vec4 px = textureGrad(tDecal, (cell + vec2(u, v) + 0.5) * 0.25, vec2(dot(dxRH, t) * uDP[i].w, dot(dxRH, b) * uDT[i].w) * 0.25, vec2(dot(dyRH, t) * uDP[i].w, dot(dyRH, b) * uDT[i].w) * 0.25);
    cRH = mix(cRH, px.rgb * (0.86 + 0.28 * dtRH.r), px.a);
    glowRH *= 1.0 - px.a; lampRH = lampRH * (1.0 - px.a) + px.rgb * px.a * fract(uDN[i].w + 0.001) * 4.0;
  }
}
`;
  const SKIN_COLOR = [
    ['wearRH = vDat.z * 2.0 - 1.0,', 'wearRH = (vDat.z * 2.0 - 1.0) * uGrime,'],
    ['float stainRH = grRH.a;', 'float stainRH = mix(0.59, grRH.a, uGrime);'],
    ['vec3 cRH = vTint; float hRH', PATTERN + 'vec3 cRH = tintRH; float hRH'],
    ['cRH = mix(cRH, vTint * vec3(0.86, 0.5, 0.46), lip * 0.72)', 'cRH = mix(cRH, tintRH * vec3(0.86, 0.5, 0.46), lip * 0.72)'],
    ['float mudRH = fRH == 8.0 ? 0.0 : smoothstep', 'float mudRH = fRH == 8.0 ? 0.0 : uGrime * smoothstep'],
    ['vTint * 1.5 + 0.045', 'tintRH * 1.5 + 0.045'],
    ['diffuseColor.rgb = cRH * mix(0.42', DECALS + 'diffuseColor.rgb = cRH * mix(0.42'],
  ].reduce((src, [a, b]) => src.replace(a, () => b), FRAG_COLOR);

  // Puts a compiled skin into a material's uniforms. Also used to change one that is already being drawn.
  function dress(THREE, U, c) {
    const s = c.skin, C = (h) => new THREE.Color(h);
    for (const name in MAT) {
      const i = MAT[name], p = s.parts[name], col = C(p.c), two = C(p.pc);
      U.uCol.value[i].set(col.r, col.g, col.b, p.g);
      U.uFin.value[i].set(p.r, p.m, p.f, 0);
      U.uPc.value[i].set(two.r, two.g, two.b, p.pt + (LEGS.includes(name) ? 100 : 0));
      // The effect's number, and its speed behind the point.
      U.uPp.value[i].set(p.ps, p.pa * Math.PI / 180, p.fx + p.fs / 4, p.pg);
    }
    U.uIris.value.set(s.iris); U.uIris2.value.set(s.iris2); U.uFace.value.x = s.beard; U.uGrime.value = s.grime;
    U.uDecals.value = c.slots.length;
    c.slots.forEach((d, i) => {
      const k = 1 / d.size;
      U.uDP.value[i].set(d.p[0], d.p[1], d.p[2], k);
      U.uDT.value[i].set(d.t[0], d.t[1], d.t[2], 1 / d.high);
      U.uDN.value[i].set(d.n[0], d.n[1], d.n[2], d.cell + d.glow / 4);
    });
    if (!c.tex) { c.tex = new THREE.CanvasTexture(c.atlas); c.tex.colorSpace = THREE.SRGBColorSpace; c.tex.anisotropy = 4; }
    U.tDecal.value = c.tex;
  }

  // A body's geometry with this skin's paint on it: everything else is the shared one's.
  function painted(THREE, base, paint) {
    const geo = new THREE.BufferGeometry();
    for (const n in base.attributes) geo.setAttribute(n, base.attributes[n]);
    geo.setIndex(base.index);
    // The paint goes to the card with its colour in linear light and already weighted by its amount.
    const a = new Float32Array(paint.length);
    for (let i = 0; i < paint.length; i += 4) premultiply(a, paint, i, i);
    geo.setAttribute('aPaint', new THREE.BufferAttribute(a, 4));
    geo.boundingSphere = base.boundingSphere.clone();
    geo.userData = base.userData;
    geo.setDrawRange(base.drawRange.start, base.drawRange.count);
    return geo;
  }
  function premultiply(out, paint, to, from) {
    const k = paint[from + 3] / 255;
    for (let c = 0; c < 3; c++) out[to + c] = Math.pow(paint[from + c] / 255, 2.2) * k;
    out[to + 3] = k;
  }
  function skinGeo(THREE, kind, c) {
    if (!c.geos[kind]) {
      const G = buildPieces(THREE, kind);
      c.geos[kind] = painted(THREE, G.geo, RH.skins.decodePaint(c.skin.paint[kind], G.verts));
    }
    return c.geos[kind];
  }
  function skinArm(THREE, kind, how, c) {
    const key = kind + how;
    if (!c.arms[key]) {
      const base = armShape(THREE, kind, how), all = RH.skins.decodePaint(c.skin.paint[kind], buildPieces(THREE, kind).verts);
      const mine = new Uint8Array(base.userData.src.length * 4);
      base.userData.src.forEach((v, q) => { for (let k = 0; k < 4; k++) mine[q * 4 + k] = all[v * 4 + k]; });
      c.arms[key] = painted(THREE, base, mine);
    }
    return c.arms[key];
  }

  // still: for an arm cut out of the body and set in one pose (sleeve), which brings its place in the bind pose along.
  // skin: a compiled player-made skin, or nothing for the game's own look.
  function bodyMaterial(THREE, L, id, fit, team, kind, still, skin) {
    const pal = palette(id, fit, team, kind), col = [], fin = [];
    for (let i = 0; i < NM; i++) {
      const p = pal[i], c = new THREE.Color(p.c);
      col.push(new THREE.Vector4(c.r, c.g, c.b, p.glow));
      // A metalness of 2 marks the jumper's striped wool.
      fin.push(new THREE.Vector4(p.r, i === MAT.KNIT ? 2 : p.m, p.f, 0));
    }
    const C = (h) => new THREE.Color(h);
    const U = { tDetail: { value: detailMap(THREE) }, uCol: { value: col }, uFin: { value: fin }, uStripe: { value: C(fit.jacket) }, uIris: { value: C(IRIS[id][0]) }, uIris2: { value: C(IRIS[id][1]) }, uFace: { value: new THREE.Vector3(kind === 0 ? 0.62 : kind === 1 ? 0.7 : 0.22, 0, 0) } };
    if (skin) {
      const list = (n) => Array.from({ length: n }, () => new THREE.Vector4());
      Object.assign(U, { uPc: { value: list(NM) }, uPp: { value: list(NM) }, uGrime: { value: 1 }, uTime: FX, tDecal: { value: null }, uDecals: { value: 0 }, uDP: { value: list(SLOTS) }, uDT: { value: list(SLOTS) }, uDN: { value: list(SLOTS) } });
      dress(THREE, U, skin);
    }
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMap: L.env, envMapIntensity: 0.4 });
    // Your own arms are seen from close by and end at the shoulder: look into a cuff or a sleeve and there is cloth, in shadow.
    if (still) mat.side = THREE.DoubleSide;
    mat.userData.U = U;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_HEAD + (skin ? VERT_SKIN : '') + (still ? '\nattribute vec3 aBind; attribute vec3 aBindN;' : '')).replace('#include <begin_vertex>', `#include <begin_vertex>
int mRH = int(aDat.x * 255.0 + 0.5); vTint = uCol[mRH].rgb; vFin = vec4(uFin[mRH].xyz, uCol[mRH].w);
vDat = vec4(aRun, aDat.yzw); ${still ? 'vObj = aBind; vObjN = aBindN;' : 'vObj = position; vObjN = normal;'}${skin ? ' vPaint = aPaint; vPatC = uPc[mRH]; vPatP = uPp[mRH];' : ''}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', FRAG_HEAD + (skin ? FRAG_SKIN : '')).replace('#include <color_fragment>', () => (skin ? SKIN_COLOR : FRAG_COLOR))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roRH, 0.05, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y > 1.5 ? 0.0 : vFin.y;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpRH(-vViewPosition, normal, hRH, faceDirection);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${skin ? 'diffuseColor.rgb * glowRH + lampRH' : 'diffuseColor.rgb * vFin.w'};`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 0.3 + 0.7 * seenRH; reflectedLight.indirectSpecular *= seenRH * seenRH; reflectedLight.directSpecular *= seenRH;' + (still ? ' if (!gl_FrontFacing) { reflectedLight.directDiffuse *= 0.2; reflectedLight.indirectDiffuse *= 0.35; reflectedLight.directSpecular *= 0.0; reflectedLight.indirectSpecular *= 0.0; }' : ''));
    };
    mat.customProgramCacheKey = () => (still ? 'rhsleeve2' : 'rhbody2') + (skin ? 'skin2' : '');
    return mat;
  }

  // ---------- your own arms ----------
  // The arm of the same body, glove, cuff and sleeve, set in one pose for the first-person view. The origin is the
  // spot the hand holds; x runs along the gun, y up, z to the right. how: the ways a hand takes hold, as in
  // RH.skeleton: [palm, fist axis (towards the little finger on the right, the index finger on the left)].
  const TAKE = {
    main: ['R', [0.1, 0, -0.98], [-0.2, -1, 0], [-1, -0.3, 0.16], 1, 0],
    two: ['L', [-0.35, 0.15, 0.92], [0.24, 1, 0], [-0.8, -0.34, -0.5], 0.92, 0],
    vgrip: ['L', [0, 0, 1], [0.28, 1, 0], [-0.85, -0.45, -0.5], 1, 0],
    cup: ['L', [0, 0.9, 0.42], [0.8, 0, -0.6], [-0.75, -0.55, -0.8], 0.55, 0],
    open: ['L', [0.12, -0.95, 0.1], [-0.3, 0.05, 0.95], [-0.75, -0.55, -0.8], 0.05, 0.8],
    // On a ladder, over a rung: here x runs to the right along it, y up, z back towards the eye.
    rungR: ['R', [0, -0.35, -0.94], [1, 0, 0], [0.3, -0.75, 0.6], 1, 0],
    rungL: ['L', [0, -0.35, -0.94], [1, 0, 0], [-0.3, -0.75, 0.6], 1, 0],
  };
  const ARMS = {};
  function armShape(THREE, kind, how) {
    const key = kind + how; if (ARMS[key]) return ARMS[key];
    const [S, palm, axis, back, grip, flat] = TAKE[how], R = RH.rig, G = buildPieces(THREE, kind), g = G.geo, V = (a) => new THREE.Vector3(...a);
    const E = BD.E.map((m) => Array.from(m)), put = (n, x, y, z, o) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o).toArray(E[B[n + S]]);
    const z = V(axis).normalize(), y = z.clone().cross(V(palm)).normalize(), x = y.clone().cross(z), HA = RH.skeleton.HAND_A * M, HB = RH.skeleton.HAND_B * M;
    const wrist = x.clone().multiplyScalar(-HA).addScaledVector(y, -HB), dir = V(back).normalize().negate();
    put('hand_', x, y, z, wrist);
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), J = BD.J, fore = len(J['elbow' + S], J['wrist' + S]), upper = len(J['shoulder' + S], J['elbow' + S]);
    // As frames() lays the forearm: halfway between the way the elbow points and the palm. The arm then runs on nearly straight.
    const square = (a, d) => a.addScaledVector(d, -a.dot(d)).normalize(), pole = V([0, -1, 0]);
    const fx = square(square(pole.clone(), dir).add(square(x.clone(), dir)), dir), elbow = wrist.clone().addScaledVector(dir, -fore);
    put('forearm_', fx, dir, fx.clone().cross(dir), elbow);
    const du = dir.clone().add(V([0.1, 0.12, 0])).normalize(), ux = square(pole.clone(), du);
    put('upperarm_', ux, du, ux.clone().cross(du), elbow.clone().addScaledVector(du, -upper));
    const X0 = R.loose(); X0.gripL = X0.gripR = grip; X0.flatL = X0.flatR = flat; if (how === 'rungR') X0.trig = -1;
    R.small(E, X0);
    const SK = E.map((m, i) => new THREE.Matrix4().fromArray(m).multiply(new THREE.Matrix4().fromArray(BD.inv[i])).elements);
    const mine = new Uint8Array(ALL.length); ALL.forEach((n, i) => { if (n.endsWith('_' + S) && /^(upperarm|forearm|hand|h_elbow|h_wrist|[ift]\d)_/.test(n)) mine[i] = 1; });
    const A = g.attributes, si = A.skinIndex.array, sw = A.skinWeight.array, P = A.position.array, N = A.normal.array, ix = g.index.array, [s0, n0] = G.lods[0];
    // The hand hangs beside the hip in the bind pose, so a few points lean on that a little: only the arm's share counts.
    const own = (v) => { let t = 0; for (let c = 0; c < 4; c++) if (mine[si[v * 4 + c]]) t += sw[v * 4 + c]; return t; }, ok = (v) => own(v) > 150;
    const to = new Map(), idx = [], use = (v) => { let q = to.get(v); if (q === undefined) to.set(v, (q = to.size)); return q; };
    for (let i = s0; i < s0 + n0; i += 3) if (ok(ix[i]) && ok(ix[i + 1]) && ok(ix[i + 2])) idx.push(use(ix[i]), use(ix[i + 1]), use(ix[i + 2]));
    const n = to.size, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), bp = new Float32Array(n * 3), bn = new Int8Array(n * 4), dat = new Uint8Array(n * 4), run = new Float32Array(n);
    for (const [v, q] of to) {
      let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0; const px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2], all = own(v), nx = N[v * 4], ny = N[v * 4 + 1], nz = N[v * 4 + 2];
      for (let k = 0; k < 4; k++) { const w = mine[si[v * 4 + k]] ? sw[v * 4 + k] / all : 0; if (!w) continue; const m = SK[si[v * 4 + k]]; a += w * (m[0] * px + m[4] * py + m[8] * pz + m[12]); b += w * (m[1] * px + m[5] * py + m[9] * pz + m[13]); c += w * (m[2] * px + m[6] * py + m[10] * pz + m[14]); d += w * (m[0] * nx + m[4] * ny + m[8] * nz); e += w * (m[1] * nx + m[5] * ny + m[9] * nz); f += w * (m[2] * nx + m[6] * ny + m[10] * nz); }
      pos.set([a, b, c], q * 3); const l = 127 / (Math.hypot(d, e, f) || 1); nor.set([Math.round(d * l), Math.round(e * l), Math.round(f * l)], q * 4);
      bp.set([px, py, pz], q * 3); bn.set([nx, ny, nz], q * 4); for (let k = 0; k < 4; k++) dat[q * 4 + k] = A.aDat.array[v * 4 + k]; run[q] = A.aRun.array[v];
    }
    const geo = new THREE.BufferGeometry(), at = (name, arr, k, norm) => geo.setAttribute(name, new THREE.BufferAttribute(arr, k, !!norm));
    at('position', pos, 3); at('normal', nor, 4, true); at('aDat', dat, 4, true); at('aRun', run, 1); at('aBind', bp, 3); at('aBindN', bn, 4, true);
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1)); geo.computeBoundingSphere();
    geo.userData.back = dir.clone().negate();
    geo.userData.src = Uint32Array.from(to.keys());
    return (ARMS[key] = geo);
  }
  const arms = (THREE, kind) => { for (const how in TAKE) armShape(THREE, kind, how); };
  const SKINS = new WeakMap();
  // how: a key of TAKE; kind: whose clothes. Returns the mesh; geometry.userData.back is the way the forearm runs back
  // from the hand. m: an arm made before, to put into other clothes.
  function sleeve(kit, id, how, kind, opts, m) {
    let own = SKINS.get(kit); if (!own) SKINS.set(kit, (own = {}));
    const c = opts.skin, key = id + '/' + kind + (c ? '/' + c.key : '');
    const mat = own[key] || (own[key] = bodyMaterial(kit.THREE, opts.look, id, opts.outfit, opts.team, kind, true, c));
    const geo = c ? skinArm(kit.THREE, kind, how, c) : armShape(kit.THREE, kind, how); if (m) { m.geometry = geo; m.material = mat; } else { m = new kit.THREE.Mesh(geo, mat); m.userData.how = how; }
    return m;
  }

  // ---------- the live fighter ----------
  // Ragdoll particle radii (sim units), in RH.skeleton.JOINTS order (without the gun).
  // Sized to the drawn mesh (head with its cap or hood, the padded chest, a gloved fist at
  // the wrist) so a body at rest lies on the floor instead of sinking into it.
  const RAD = [6.4, 7.2, 4.4, 6.2, 4.6, 3.3, 2.9, 1.8, 4.6, 3.3, 2.9, 1.8, 4.5, 4.2, 3.2, 2.9, 4.5, 4.2, 3.2, 2.9];
  const NP = 20;
  const LINKS = [
    [0, 1], [1, 2], [2, 3], [0, 4], [0, 8], [4, 8], [4, 5], [5, 6], [6, 7], [8, 9], [9, 10], [10, 11],
    [1, 12], [12, 13], [13, 14], [14, 15], [1, 16], [16, 17], [17, 18], [18, 19],
    [1, 13], [1, 17], [13, 17], [2, 13], [2, 17], [2, 12], [2, 16], [0, 13, 0.4], [0, 17, 0.4], [1, 4], [1, 8], [3, 1, 0.6], [3, 13, 0.3], [3, 17, 0.3],
    [5, 7, 0.8], [9, 11, 0.8], [4, 13, 0.3], [8, 17, 0.3],
  ];

  // Damped spring on two fields of an object (semi-implicit, steady at any frame rate here).
  function spring(o, x, v, k, c, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { o[v] += (-k * o[x] - c * o[v]) * h; o[x] += o[v] * h; }
  }
  const LIMBS = [[4, 5, 6], [8, 9, 10], [13, 14, 15], [17, 18, 19]];
  const R1 = [0, 0, 0], U1 = [0, 0, 0], HU = [0, 0, 0];
  // Where the drawn body stands (its height damped on steps); solve only reads x, y, z of it.
  const SP = { x: 0, y: 0, z: 0 };

  function fighter(kit, id, opts) {
    const { THREE } = kit;
    const L = opts.look, fit = opts.outfit, team = opts.team;
    const skin = opts.skin, kind = skin ? skin.kind : opts.kind === undefined ? KIND(id) : opts.kind;
    const G = buildPieces(THREE, kind);
    const geo = skin ? skinGeo(THREE, kind, skin) : G.geo;
    const root = new THREE.Group();
    const bones = ALL.map((n) => { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = false; root.add(b); return b; });
    const skel = new THREE.Skeleton(bones, BD.inv.map((m) => new THREE.Matrix4().fromArray(m)));
    const material = bodyMaterial(THREE, L, id, fit, team, kind, false, skin);
    const body = new THREE.SkinnedMesh(geo, material);
    body.bind(skel, new THREE.Matrix4());
    // As fine as it can be seen: by how tall the figure stands on the screen, scopes and split screens included.
    body.onBeforeRender = (renderer, scene, camera) => {
      const e = camera.matrixWorld.elements, w = root.matrixWorld.elements, far = Math.hypot(e[12] - w[12], e[13] - w[13] - 1, e[14] - w[14]);
      const tall = 1.85 * camera.projectionMatrix.elements[5] / Math.max(0.1, far) * 0.5; // share of the picture's height
      const l = G.lods[model.lod = tall > 0.17 ? 0 : tall > 0.062 ? 1 : 2];
      geo.setDrawRange(l[0], l[1]);
    };
    // Culled only when no part of it can be on screen (its ball follows the bones: see cull.js).
    if (!(RH.cull && RH.cull.skinned(THREE, body))) body.frustumCulled = false;
    // The shadow map is baked once per world change, so moving bodies use a soft blob instead.
    body.castShadow = false;
    body.receiveShadow = true;
    body.name = 'fighter-body';
    root.add(body);
    const hold = new THREE.Group();
    hold.name = 'hold';
    root.add(hold);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1),
      new THREE.MeshBasicMaterial({ map: kit.texture(RH.art.puff(false)), color: 0x000000, transparent: true, opacity: 0.65, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    root.add(shadow);

    const STANCE_DRV = ['crouch', 'kneelK', 'flat', 'legsBack', 'hipsDown', 'brace', 'knees', 'low'];
    const mats = bones.map((b) => b.matrix), EL = mats.map((m) => m.elements);
    const rec = RH.skeleton.create();
    const raw = {}, d = { phase: 0, breathe: Math.random() * 6 };
    const st = { walk: null, feetYaw: null, turning: false, ground: true, vz: 0, fwd: 0, side: 0, squat: 0, squatV: 0, fp: 0, fpV: 0, fr: 0, frV: 0, fy: 0, fyV: 0, init: false };
    // had: every kind of gun this body has held; again: whether it held one like the present one before.
    const guns = {}, had = {};
    let again = false;
    const model = {
      root, body, bones, skeleton: skel, hold, guns, shadow, type: null, dead: 0, rec, kind, skinKey: skin ? skin.key : '', drv: d,
      stats: { tris: G.tris, verts: G.verts, ms: G.ms },
    };
    const holdM = new THREE.Matrix4(), tmpM = new THREE.Matrix4();

    model.equip = (type) => {
      if (model.type === type) return;
      if (opts.stow) model.stow();
      else if (model.type) guns[model.type].visible = false;
      if (!guns[type]) { guns[type] = opts.weapon(kit, type); hold.add(guns[type]); }
      guns[type].visible = true;
      model.type = type;
      again = !!had[type];
      had[type] = true;
    };
    // Hands the gun back to the shared rack (src/view.js), for the next fighter who draws one of its kind.
    model.stow = () => {
      const t = model.type;
      if (!t || !opts.stow) return;
      const g = guns[t];
      hold.remove(g);
      delete guns[t];
      model.type = null;
      opts.stow(t, g);
    };

    // Hits: the torso and head snap away along the shot.
    model.hit = (dx, dy, dmg, head) => {
      const a = d.aim || 0, f = (dx || 0) * Math.cos(a) + (dy || 0) * Math.sin(a), r = -(dx || 0) * Math.sin(a) + (dy || 0) * Math.cos(a);
      const k = clamp((dmg || 20) / 30, 0.35, 1.5) * (head ? 1.3 : 1);
      st.fpV += f * k * 6; st.frV += r * k * 5; st.fyV += (r >= 0 ? 1 : -1) * k * 2.5 * (0.5 + Math.random());
      st.fkV = (st.fkV || 0) + k * 9;
    };

    const setBones = (px, py, pz) => {
      RH.rig.frames(rec, px, py, pz, EL);
      if (rag.hands) { mats[B.hand_L].multiplyMatrices(mats[B.forearm_L], handRel[0]); mats[B.hand_R].multiplyMatrices(mats[B.forearm_R], handRel[1]); }
      RH.rig.small(EL, X);
      for (const b of bones) b.matrixWorldNeedsUpdate = true;
    };
    const placeGun = (px, py, pz) => {
      const g = rec.gun, F = rec.gunF;
      const e = holdM.elements;
      e[0] = F[0][0]; e[1] = F[0][2]; e[2] = F[0][1]; e[3] = 0;
      e[4] = F[2][0]; e[5] = F[2][2]; e[6] = F[2][1]; e[7] = 0;
      e[8] = F[1][0]; e[9] = F[1][2]; e[10] = F[1][1]; e[11] = 0;
      e[12] = (g[0] - px) * M; e[13] = (g[2] - pz) * M; e[14] = (g[1] - py) * M; e[15] = 1;
      holdM.decompose(hold.position, hold.quaternion, hold.scale);
      hold.scale.setScalar((RH.skeleton.HOLD[model.type] || RH.skeleton.HOLD[String(model.type).replace(/1$/, '')] || RH.skeleton.HOLD.smg).scale);
    };

    // ---- foot locking ----
    // The pose is stateless, so a change of direction or pace would let a planted foot skate.
    // A planted foot is pinned where it landed (up to a few units of give), and lets go
    // smoothly when it lifts. Visual only: the hitboxes stay on the stateless pose.
    const feet = [{ on: false, x: 0, y: 0, ox: 0, oy: 0 }, { on: false, x: 0, y: 0, ox: 0, oy: 0 }];
    const FK = [['ankleL', 'toeL', 'hipL', 'kneeL', 'kneePoleL'], ['ankleR', 'toeR', 'hipR', 'kneeR', 'kneePoleR']];
    const LT = [0, 0, 0];
    function lockFeet(dt, ground) {
      const s = RH.skeleton.stanceFor(d), R = RH.skeleton.REST;
      for (let si = 0; si < 2; si++) {
        const F = feet[si], K = FK[si], an = rec[K[0]], tp = rec[K[1]];
        const ph = (d.phase + (si ? 0.5 : 0)) % 1;
        if (ground && d.air < 0.15 && d.move > 0.15 && ph < s - 0.02) {
          // The contact point: the heel early in the stance, the ball of the foot once the
          // heel peels up (both are still in between), so the roll itself is never fought.
          const w = smooth(0.25, 0.5, ph / s), cx = an[0] + (tp[0] - an[0]) * w, cy = an[1] + (tp[1] - an[1]) * w;
          if (!F.on) { F.on = true; F.x = cx + F.ox; F.y = cy + F.oy; }
          let ox = F.x - cx, oy = F.y - cy;
          const l = Math.hypot(ox, oy), cap = 5;
          if (l > cap) { ox *= cap / l; oy *= cap / l; F.x = cx + ox; F.y = cy + oy; }
          F.ox = ox; F.oy = oy;
        } else {
          F.on = false;
          const k = Math.exp(-16 * dt); F.ox *= k; F.oy *= k;
        }
        if (Math.abs(F.ox) + Math.abs(F.oy) < 0.02) continue;
        const toe = rec[K[1]], x0 = an[0], y0 = an[1], z0 = an[2];
        LT[0] = x0 + F.ox; LT[1] = y0 + F.oy; LT[2] = z0;
        RH.skeleton.ik(rec[K[3]], an, rec[K[2]], LT, R.thigh, R.shin, rec[K[4]]);
        toe[0] += an[0] - x0; toe[1] += an[1] - y0; toe[2] += an[2] - z0;
      }
    }

    // ---- idle and inertia (drawn only) ----
    // Springs for the gun lagging behind the aim, a slow weight shift, the head looking about and
    // the odd look over the gun, plus how winded the fighter is. Each fidget waits for a calm moment
    // (standing, not shooting, reloading or aiming) and any action cuts it short.
    const idl = { calm: 0, next: 2 + Math.random() * 4, kind: -1, t: 0, len: 0,
      shift: 0, shiftV: 0, shiftT: (Math.random() - 0.5) * 1.4, lookY: 0, lookYV: 0, lookP: 0, lookPV: 0,
      ins: 0, insV: 0, swY: 0, swYV: 0, swP: 0, swPV: 0, puff: 0, aim: null, pitch: 0, seed: Math.random() * 100 };
    function idle(p, dt, raw, free) {
      // Inertia: the gun hangs back on a fast turn and swings through a little when it stops.
      if (idl.aim === null) { idl.aim = d.aim; idl.pitch = d.pitch; }
      const wy = RH.wrapAngle(d.aim - idl.aim) / Math.max(dt, 1e-3), wp = (d.pitch - idl.pitch) / Math.max(dt, 1e-3);
      idl.aim = d.aim; idl.pitch = d.pitch;
      const hold = 1 - 0.7 * (d.ads || 0);
      idl.swYV -= clamp(wy, -14, 14) * 2.0 * hold * dt;
      idl.swPV -= clamp(wp, -10, 10) * 1.5 * hold * dt;
      spring(idl, 'swY', 'swYV', 90, 11, dt); spring(idl, 'swP', 'swPV', 110, 12, dt);
      d.swayY = clamp(idl.swY, -0.22, 0.22); d.swayP = clamp(idl.swP, -0.16, 0.16);
      // Winded: builds while running and fades over a few seconds of standing.
      const run = smooth(0.6, 1.1, d.amp) * (1 - d.air);
      idl.puff += ((run > 0.2 ? 1 : 0) - idl.puff) * (1 - Math.exp(-(run > 0.2 ? 0.25 : 0.35) * dt));
      d.puff = idl.puff * (1 - 0.6 * d.move);
      // Calm: standing still with the gun down.
      const busy = d.move > 0.15 || d.air > 0.1 || (p.recoil || 0) > 0.02 || p.reload > 0 || (p.ads || 0) > 0.05 || p.charge > 0 || !free || Math.abs(wy) > 2.5;
      idl.calm = busy ? 0 : idl.calm + dt;
      if (busy) { idl.kind = -1; idl.next = Math.max(idl.next, 1.5 + Math.random() * 2); }
      else if (idl.kind < 0 && (idl.next -= dt) <= 0) {
        // 0: look round, 1: look the gun over, 2: settle onto the other leg.
        const r = Math.random();
        idl.kind = r < 0.45 ? 0 : r < 0.72 ? 1 : 2; idl.t = 0;
        idl.len = idl.kind === 0 ? 2.6 + Math.random() * 1.6 : idl.kind === 1 ? 2.2 : 0.01;
        if (idl.kind === 2) { idl.shiftT = -Math.sign(idl.shiftT || 1) * (0.55 + Math.random() * 0.45); idl.kind = -1; }
        idl.dir = Math.random() < 0.5 ? -1 : 1;
        idl.next = 4 + Math.random() * 6;
      }
      let ly = 0, lp = 0, ins = 0;
      if (idl.kind >= 0) {
        idl.t += dt;
        const u = clamp(idl.t / idl.len, 0, 1), env = smooth(0, 0.18, u) * (1 - smooth(0.78, 1, u));
        if (idl.kind === 0) {
          // A glance one way, a pause, then across to the other side and back to the front.
          const sweep = u < 0.45 ? smooth(0.05, 0.3, u) : 1 - 2 * smooth(0.45, 0.75, u);
          ly = idl.dir * 0.75 * sweep * env; lp = (0.08 + 0.05 * Math.sin(idl.t * 2.1)) * env * -1 + 0.04 * env;
        } else {
          ins = env; lp = 0.05 * env;
        }
        if (u >= 1) idl.kind = -1;
      }
      // Idle weight: settles onto a leg after a while still; any movement brings it back square.
      const settle = smooth(1.2, 3, idl.calm);
      const sway = Math.sin(idl.seed + idl.calm * 0.7) * 0.08;
      const shiftWant = (idl.shiftT + sway) * settle;
      idl.shiftV += (shiftWant - idl.shift) * 26 * dt; spring(idl, 'shift', 'shiftV', 0, 7, dt);
      idl.lookYV += (ly - idl.lookY) * 70 * dt; spring(idl, 'lookY', 'lookYV', 0, 13, dt);
      idl.lookPV += (lp - idl.lookP) * 70 * dt; spring(idl, 'lookP', 'lookPV', 0, 13, dt);
      idl.insV += (ins - idl.ins) * 60 * dt; spring(idl, 'ins', 'insV', 0, 12, dt);
      d.shift = clamp(idl.shift, -1, 1) * (1 - 0.6 * (d.crouch || 0)) * (1 - (d.legsBack || 0)); d.lookY = idl.lookY; d.lookP = idl.lookP; d.inspect = clamp(idl.ins, 0, 1);
      // A slow tilt of the head as the weight settles, so the stance never looks frozen.
      d.cant = d.shift * 0.06 + Math.sin(idl.seed * 1.3 + idl.calm * 0.45) * 0.03 * settle;
    }

    // ---- the small life (drawn only) ----
    // Eyes that blink and look ahead of the head, fingers on the gun, toes that bend, and all the loose cloth:
    // the skirts of the coat ride on the thighs, the scarf, bag and pack swing after the body.
    const X = RH.rig.loose();
    const lf = { blinkIn: 1 + Math.random() * 3, blinkT: 9, twice: false, eyeT: 0, ey: 0, ep: 0, wy: 0, wp: 0, sk: new Float32Array(6), skV: new Float32Array(6), vx: 0, vy: 0, vz: 0, y: null,
      bagP: 0, bagPV: 0, bagR: 0, bagRV: 0, packP: 0, packPV: 0, packR: 0, packRV: 0, tailP: 0, tailPV: 0, tailR: 0, tailRV: 0, tail2P: 0, tail2PV: 0, tail2R: 0, tail2RV: 0, t: Math.random() * 50 };
    // Something hanging: drawn to an angle, pushed on by what the body does.
    const hangs = (k, to, push, stiff, damp, dt, max) => { const v = k + 'V'; lf[k] -= to; lf[v] += push * dt; spring(lf, k, v, stiff, damp, dt); lf[k] = clamp(lf[k] + to, -max, max); X[k] = lf[k]; };
    const TH = [0, 0, 0, 0];
    function cloth(dt, vx, vz, vy, floorY) {
      // Speeds in the body's own frame (metres a second), and how hard they change.
      const H = EL[B.hips], C = EL[B.chest], fw = vx * H[0] + vz * H[2], sd = vx * H[8] + vz * H[10], k = 1 / Math.max(dt, 1 / 240);
      const af = dt > 0 ? clamp((fw - lf.vx) * k, -40, 40) : 0, as = dt > 0 ? clamp((sd - lf.vz) * k, -40, 40) : 0, au = dt > 0 ? clamp((vy - lf.vy) * k, -60, 60) : 0;
      lf.vx = fw; lf.vz = sd; lf.vy = vy;
      // Which way is down for the hips and for the chest: angles forward (P) and to the right (R).
      const gp = Math.atan2(-H[1], Math.max(0.15, H[5])), gr = Math.atan2(-H[9], Math.max(0.15, H[5])), cp = Math.atan2(-C[1], Math.max(0.15, C[5])), cr = Math.atan2(-C[9], Math.max(0.15, C[5]));
      for (let s = 0; s < 2; s++) { const T = EL[s ? B.thigh_R : B.thigh_L], x = T[4] * H[0] + T[5] * H[1] + T[6] * H[2], y = -(T[4] * H[4] + T[5] * H[5] + T[6] * H[6]), z = T[4] * H[8] + T[5] * H[9] + T[6] * H[10]; TH[s * 2] = Math.atan2(x, Math.max(0.05, y)); TH[s * 2 + 1] = (s ? 1 : -1) * Math.atan2(z, Math.max(0.05, y)); }
      for (let i = 0; i < 6; i++) {
        const s = i & 1, o = 1 - s, sg = s ? 1 : -1, front = i < 2, back = i > 3;
        const leg = front ? Math.max(TH[s * 2] * 0.92 - 0.02, TH[o * 2] * 0.42 - 0.08) : back ? Math.max(-TH[s * 2] * 0.95 - 0.02, -TH[o * 2] * 0.42 - 0.08) : Math.max(TH[s * 2 + 1] * 0.95, Math.abs(TH[s * 2]) * 0.16);
        const fall = front ? gp : back ? -gp : sg * gr, wind = front ? -fw * 0.028 : back ? fw * 0.034 : 0.012 * Math.abs(fw) - sg * sd * 0.03;
        const want = Math.max(clamp(fall, -0.06, 0.9), leg, -0.05) + (front ? Math.max(wind, -0.04) : wind);
        lf.sk[i] -= want; lf.skV[i] += ((front ? -af : back ? af : -sg * as) * 0.12 - au * 0.075) * dt * 6;
        const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let j = 0; j < n; j++) { lf.skV[i] += (-150 * lf.sk[i] - 13 * lf.skV[i]) * h; lf.sk[i] += lf.skV[i] * h; }
        lf.sk[i] = clamp(lf.sk[i] + want, Math.max(-0.07, leg * 0.96), 1.5); X.skirt[i] = lf.sk[i];
      }
      const flat = 1 - smooth(0.5, 1.1, Math.abs(gp));
      hangs('bagP', clamp(gp, -0.5, 0.5) * 0.5 * flat + Math.max(0, Math.max(TH[0], TH[2])) * 0.05, -af * 1.1 - fw * 0.4, 70, 6, dt, 0.4);
      hangs('bagR', -Math.max(0, TH[1]) * 0.8 * flat, as * 1.1 - au * 0.35, 80, 7, dt, 0.35);
      hangs('packP', 0, au * 0.12 + af * 0.25, 190, 13, dt, 0.09); hangs('packR', 0, as * 0.3, 190, 13, dt, 0.09);
      const gust = Math.sin(lf.t * 1.7) * 0.02 + Math.sin(lf.t * 4.3 + 1) * 0.012 * (1 + Math.abs(fw));
      const tp = clamp(cp, -0.03, 1.2) - Math.min(0.02, fw * 0.02) + gust;
      hangs('tailP', Math.max(-0.005, tp), -af * 1.6 - au * 0.5, 60, 6, dt, 1.4); if (lf.tailP < -0.012) X.tailP = lf.tailP = -0.012;
      hangs('tailR', clamp(-cr, -0.6, 0.6) + gust, as * 1.8 - sd * 0.8, 55, 5.5, dt, 0.8);
      hangs('tail2P', gust * 2, -af * 1.4 - au * 0.8 - lf.tailPV * 3, 70, 5, dt, 0.9); if (lf.tail2P < -0.03) X.tail2P = lf.tail2P = -0.03;
      hangs('tail2R', gust * 1.5, as * 1.6 - lf.tailRV * 3, 60, 5, dt, 0.7);
      // Toes stay flat on the floor while the heel comes up.
      for (let s = 0; s < 2; s++) {
        const K = KEYS[SIDE[s]], a = rec[K.ankle], t = rec[K.toe], pitch = Math.asin(clamp((a[2] - t[2]) / 7.6, -1, 1)) - 0.36, down = 1 - smooth(1.5, 5, t[2] - floorY), n = clamp(pitch, 0, 1) * down * 0.95, key = s ? 'toeR' : 'toeL';
        X[key] += (n - X[key]) * (1 - Math.exp(-30 * dt));
      }
    }
    function life(p, dt, floor, stunned) {
      lf.t += dt;
      // Blinking: every few seconds, sometimes twice, and on a hit or a flash.
      lf.blinkT += dt;
      if ((lf.blinkIn -= dt) < 0) { lf.blinkT = 0; lf.twice = !lf.twice && Math.random() < 0.2; lf.blinkIn = lf.twice ? 0.24 : 1.6 + Math.random() * 4.2; }
      const bl = lf.blinkT < 0.07 ? lf.blinkT / 0.07 : 1 - smooth(0.09, 0.2, lf.blinkT);
      X.blink = clamp(Math.max(bl, d.blindK * 0.95, clamp(st.fk || 0, 0, 0.8) * 0.9, d.hurtK * 0.25, stunned ? 0.45 + 0.25 * Math.sin(lf.t * 3) : 0, d.puff * 0.12, d.ads * 0.18), 0, 1);
      // Eyes jump from point to point and get to where the head is turning before it does.
      if ((lf.eyeT -= dt) < 0) { const calm = smooth(0.4, 2, idl.calm); lf.eyeT = 0.35 + Math.random() * (0.7 + 1.4 * calm); lf.wy = (Math.random() - 0.5) * (0.16 + 0.5 * calm); lf.wp = (Math.random() - 0.5) * (0.08 + 0.16 * calm); }
      const lead = clamp(-idl.swY * 1.4 + (idl.lookYV || 0) * 0.12, -0.45, 0.45), ek = 1 - Math.exp(-45 * dt), aim = 1 - d.ads;
      lf.ey += (lf.wy * aim + lead - lf.ey) * ek; lf.ep += (lf.wp * aim - 0.04 - lf.ep) * ek;
      X.eyeY = clamp(lf.ey, -0.5, 0.5); X.eyeP = clamp(lf.ep, -0.25, 0.25);
      // Hands: shut round the gun, the finger along the guard until it fires; the free hand opens for whatever it does.
      const e = 1 - Math.exp(-18 * dt), away = d.danceK > 0.5 ? 1 : 0, off = clamp(Math.max(d.swim * d.swimArm, d.climbK, d.blindK, d.flail, (d.brace || 0) * 0.9), 0, 1);
      X.trig += (clamp((p.recoil || 0) * 3, 0, 1) - X.trig) * (1 - Math.exp(-50 * dt));
      X.gripR += ((away ? 0.35 : 1) - X.gripR) * e; X.flatR += ((d.flail * 0.0) - X.flatR) * e;
      const rl = d.reload >= 0 ? 0.6 + 0.4 * Math.cos(d.reload * 25) : 1;
      X.gripL += ((away ? 0.35 : off > 0.4 ? 0.1 : d.clutchK > 0.4 ? 0.3 : rl) - X.gripL) * e; X.flatL += (off * 0.8 - X.flatL) * e;
      // The bones of this frame, for the cloth to hang from.
      RH.rig.frames(rec, p.x, p.y, st.z, EL);
      const up = (st.z - (lf.y === null ? st.z : lf.y)) * M / Math.max(dt, 1e-3); lf.y = st.z;
      const bob = rec.pelvis[2] - st.z, vb = dt > 0 && lf.bob !== undefined ? (bob - lf.bob) * M / dt : 0; lf.bob = bob;
      cloth(dt, (p.vx || 0) * M, (p.vy || 0) * M, clamp(up + vb, -9, 9), floor);
    }
    // Dead: everything lets go.
    function limp(dt) {
      const e = 1 - Math.exp(-6 * dt); lf.t += dt;
      X.gripL += (0.3 - X.gripL) * e; X.gripR += (0.42 - X.gripR) * e; X.trig += (0.4 - X.trig) * e; X.flatL *= 1 - e; X.flatR *= 1 - e;
      X.blink += (0.86 - X.blink) * e; X.eyeY *= 1 - e; X.eyeP += (0.2 - X.eyeP) * e;
      RH.rig.frames(rec, rag.px, rag.py, rag.pz, EL);
      const x = rec.pelvis[0], y = rec.pelvis[1], z = rec.pelvis[2], h = 1 / Math.max(dt, 1e-3);
      const vx = lf.rx === undefined ? 0 : (x - lf.rx) * M * h, vy = lf.rx === undefined ? 0 : (y - lf.ry) * M * h, vz = lf.rx === undefined ? 0 : (z - lf.rz) * M * h;
      lf.rx = x; lf.ry = y; lf.rz = z;
      cloth(dt, clamp(vx, -8, 8), clamp(vy, -8, 8), clamp(vz, -8, 8), rag.floor);
    }

    // ---- alive ----
    function alive(p, dt, floor) {
      model.equip(RH.heldMake ? RH.heldMake(p) : RH.heldType(p));
      const held = guns[model.type];
      // Dancing to a Booget bomb: the weapon is put away while the hands are busy.
      held.visible = !(RH.skeleton.danceK && RH.skeleton.danceK(p) > 0.5);
      if (held.userData.animate) held.userData.animate(dt, 1 - p.blastCool / p.blastTotal, p.charge / RH.WEAPONS.knol.charge);
      // The loot guns animate themselves from the same state the first-person view uses.
      if (held.userData.tick) {
        const w = RH.WEAPONS[RH.heldType(p)];
        const ts = st.tick || (st.tick = { who: model });
        ts.again = again;
        ts.time = (st.clock = (st.clock || 0) + dt);
        // Shots are timed against this body's own clock: a new shot restarts it.
        if (p.shotAt !== st.lastShotAt) { st.lastShotAt = p.shotAt; st.shotClock = ts.time; }
        ts.shotAt = p.shotType === RH.heldType(p) ? st.shotClock : -9; ts.hand = p.hand;
        ts.charge = w.charge && p.charge > 0 ? Math.min(1, p.charge / w.charge) : 0;
        ts.spin = w.spin ? p.spin || 0 : undefined;
        ts.hold = w.hold && p.charge > 0 ? p.charge : 0;
        ts.ready = w.rate > 1.5 ? 1 - Math.min(1, Math.max(0, p.cool) / w.rate) : 1;
        ts.ammo = p.weapon && Number.isFinite(p.weapon.ammo) ? p.weapon.ammo / w.ammo : 1;
        ts.reload = p.reload > 0 && w.reload ? 1 - p.reload / w.reload : -1;
        if (p.switchAt !== st.lastSwitchAt) { st.lastSwitchAt = p.switchAt; st.switchClock = ts.time; }
        ts.draw = ts.time - (st.switchClock || -9);
        ts.link = 0; ts.move = Math.min(1, Math.hypot(p.vx, p.vy) / RH.SPEED);
        held.userData.tick(dt, ts);
      }
      RH.skeleton.drivers(p, raw);
      const ease = (rate) => 1 - Math.exp(-rate * dt);
      const pz = p.z || 0;
      if (!st.init || st.walk === null || Math.abs(p.walk - st.walk) > 400) {
        st.init = true; st.walk = p.walk || 0; st.vx = p.vx; st.vy = p.vy; feet[0].on = feet[1].on = false; feet[0].ox = feet[0].oy = feet[1].ox = feet[1].oy = 0; st.feetYaw = p.aim; st.fwd = raw.fwd; st.side = raw.side; st.ground = p.ground !== false;
        st.aim = raw.aim; st.pitch = raw.pitch; st.z = pz; st.dash = raw.dash; st.flail = 0; st.flailT = 0; st.stunK = 0; st.stunT = 0; st.blindK = 0; st.hurtK = 0; st.clutchK = 0;
        st.lw = 0; st.lwV = 0; st.fk = 0; st.fkV = 0; st.lastSwitchBody = p.switchAt;
        Object.assign(d, raw, { phase: d.phase || 0, breathe: d.breathe || 0, kickT: d.kickT || Math.random() * 8, treadT: d.treadT || Math.random() * 8 });
        st.climb = 1; st.climbOff = true; st.swam = !!raw.swim; st.armT = 0;
        st.stanceN = p.stanceN; st.stance = p.stance; st.flatHit = (raw.hipsDown || 0) > 0.9;
      }
      // The drawn body damps towards the sim (never past it): the aim, so a bot's snap turn or
      // a jittery remote aim reads as a fast turn instead of a pop, and the height on steps and
      // ledges while grounded. Damping only, so it composes with any interpolation upstream.
      st.aim += RH.wrapAngle(raw.aim - st.aim) * ease(30);
      st.pitch += (raw.pitch - st.pitch) * ease(30);
      if (Math.abs(RH.wrapAngle(raw.aim - st.aim)) > 1.2) st.aim = RH.wrapAngle(raw.aim - Math.sign(RH.wrapAngle(raw.aim - st.aim)) * 1.2);
      const grounded = p.ground !== false && st.ground;
      st.z = grounded && Math.abs(pz - st.z) < 24 ? st.z + (pz - st.z) * ease(22) : pz;
      const zd = st.z;
      root.position.set(p.x * M, zd * M, p.y * M);
      d.aim = st.aim; d.pitch = st.pitch; d.ads = raw.ads; d.recoil = raw.recoil; d.reload = raw.reload; d.type = raw.type; d.vz = raw.vz; d.danceK = raw.danceK; d.danceT = raw.danceT;
      // On a ladder: the climbing body eases in and out over a tenth of a second or so; the hand-over-hand
      // cycle and the climb over the top come straight from the sim (so the hands keep to the rungs).
      st.climb = (st.climb || 0) + ((raw.climb || 0) - (st.climb || 0)) * ease(raw.climb > (st.climb || 0) ? 14 : 10);
      if (st.climb < 0.002 && !raw.climb) st.climb = 0;
      d.climb = st.climb; d.climbYaw = raw.climbYaw; d.climbTop = raw.climbTop; d.climbPh = raw.climbPh; d.climbV = raw.climbV; d.mantle = raw.mantle;
      // Velocity drivers, eased in the world (so turning the aim never drags the stride
      // direction round with it); the lean also feels acceleration.
      const pf = st.fwd, ps = st.side;
      if (st.vx === undefined) { st.vx = p.vx; st.vy = p.vy; }
      st.vx += (p.vx - st.vx) * ease(14); st.vy += (p.vy - st.vy) * ease(14);
      { const ca = Math.cos(p.aim), sa = Math.sin(p.aim);
        st.fwd = (st.vx * ca + st.vy * sa) / 285; st.side = (-st.vx * sa + st.vy * ca) / 285; }
      const accF = (st.fwd - pf) / Math.max(dt, 1e-3), accS = (st.side - ps) / Math.max(dt, 1e-3);
      d.fwd = st.fwd; d.side = st.side;
      const speed = Math.hypot(st.fwd, st.side);
      d.amp = clamp(speed, 0, 1.4);
      d.move += (smooth(0.03, 0.16, Math.hypot(raw.fwd, raw.side)) - (d.move || 0)) * ease(9);
      // Stride direction straight from the sim velocity (already accel-limited): any lag here
      // would drag planted feet sideways on every change of direction.
      const rawSp = Math.hypot(raw.fwd, raw.side);
      d.rel = rawSp > 0.04 ? Math.atan2(raw.side, raw.fwd) : speed > 0.04 ? Math.atan2(st.side, st.fwd) : d.rel || 0;
      let rel = d.rel;
      if (Math.abs(rel) > Math.PI * 0.62) rel = RH.wrapAngle(rel + Math.PI);
      const legT = clamp(rel * 0.75, -0.95, 0.95) * d.move;
      d.legYaw = (d.legYaw || 0) + (legT - (d.legYaw || 0)) * ease(10);
      // Same stride length as the sim integrates p.stride with, so planted feet stay put.
      d.cycle = p.stride !== undefined ? raw.cycle : RH.skeleton.cycleOf(d.amp, p.low);
      const dw = Math.max(0, (p.walk || 0) - st.walk);
      st.walk = p.walk || 0;
      // Stride phase from the sim (p.stride), so the legs match the leg hitboxes exactly.
      d.phase = p.stride !== undefined ? raw.phase : (d.phase + dw / d.cycle) % 1;
      d.carry = (d.carry || 0) + ((raw.carry || 0) - (d.carry || 0)) * ease(raw.carry > (d.carry || 0) ? 5 : 22);
      d.lean += (raw.lean + clamp(accF * 0.012, -0.12, 0.12) - d.lean) * ease(raw.dash ? 14 : 8);
      d.roll += (raw.roll + clamp(accS * 0.01, -0.1, 0.1) - d.roll) * ease(raw.dash ? 14 : 8);
      d.air += (raw.air - d.air) * ease(raw.air ? 9 : 18);
      d.jet = (d.jet || 0) + ((raw.jet || 0) - (d.jet || 0)) * ease(raw.jet ? 7 : 4);
      d.jetT = raw.jetT;
      // Swimming: over into it and out of it smoothly. The stroke keeps to the sim's way covered; the legs and
      // the hand on the spot have clocks of their own (the kick quicker in the push for the surface, idle while
      // sinking), added up here so a change of pace never makes them jump.
      d.swim = (d.swim || 0) + ((raw.swim || 0) - (d.swim || 0)) * ease(raw.swim ? 6 : 9);
      d.swimW = (d.swimW || 0) + ((raw.swimW || 0) - (d.swimW || 0)) * ease(5);
      d.swimV = (d.swimV || 0) + ((raw.swimV || 0) - (d.swimV || 0)) * ease(5);
      d.swimT = raw.swimT || 0;
      d.treadT = (d.treadT || 0) + dt;
      d.kickT = (d.kickT || 0) + dt * (1.1 + 1.2 * (d.swimRise || 0) - 0.5 * (d.swimSink || 0) * (1 - (d.swimLeg || 0)) - 1.1 * (d.swimLeg || 0));
      // Well under way it settles on a whole kick, so the legs beat with the stroke alone, as the hitboxes do.
      d.kickT += (Math.round(d.kickT) - d.kickT) * ease(1.8 * d.swim * smooth(0.6, 1, d.swimLeg || 0) * (1 - (d.swimRise || 0)));
      // The free hand snaps back to the gun to shoot, aim or reload, stays on it a moment, then swims on.
      if (raw.swimArm < 0.6 || p.charge > 0) st.armT = 0.5; else st.armT = Math.max(0, (st.armT || 0) - dt);
      d.swimArm += ((st.armT > 0 ? 0 : 1) - d.swimArm) * ease(st.armT > 0 ? 22 : 4.5);
      // Hopping out of the water: the free arm goes over the edge and pushes down, over half a second.
      if (st.swam && !raw.swim && raw.air && raw.vz > 150 && !raw.jet) { st.climb = 0; st.climbOff = false; }
      st.swam = !!raw.swim;
      if (st.climb < 1) st.climb = Math.min(1, st.climb + dt / 0.55);
      if (raw.swim || raw.jet || st.armT > 0) st.climbOff = true;
      d.climbU = st.climb;
      d.climbK += ((st.climb < 1 && !st.climbOff ? 1 - smooth(0.7, 1, st.climb) : 0) - d.climbK) * ease(16);
      // Dash: snaps in, eases out, so the lean and crouch never pop.
      st.dash += (raw.dash - st.dash) * ease(raw.dash > st.dash ? 30 : 7);
      d.dash = st.dash;
      // Turning on the spot: the feet hold until the twist gets too much, then shuffle round.
      if (d.move > 0.4) { st.feetYaw = d.aim + d.legYaw; st.turning = false; }
      else if (d.swim > 0.3) { st.feetYaw += RH.wrapAngle(d.aim + d.legYaw - st.feetYaw) * ease(6); st.turning = false; d.shuffle = 0; }
      else {
        const diff = RH.wrapAngle(d.aim - st.feetYaw);
        if (Math.abs(diff) > 0.75) st.turning = true;
        if (st.turning) {
          st.feetYaw += diff * ease(9);
          d.shuffle = (d.shuffle + dt * 2.6) % 1;
          if (Math.abs(diff) < 0.05) { st.turning = false; d.shuffle = 0; }
        } else d.shuffle = 0;
      }
      d.stanceYaw = RH.wrapAngle(st.feetYaw - d.aim - d.legYaw) * (1 - d.move);
      // Stances: the shape eases after the sim's (a quick change of mind never pops the body), and
      // each change gets some weight of its own: dropping into a crouch sinks a little past it and
      // comes back, coming up out of one gives a small lift, lying down ends with the chest
      // settling onto the floor. Each one a little different.
      const sE = ease(15), sE2 = ease(22);
      for (const k of STANCE_DRV) d[k] = (d[k] || 0) + ((raw[k] || 0) - (d[k] || 0)) * (k === 'crouch' || k === 'hipsDown' ? sE2 : sE);
      d.drawUp += ((raw.drawUp || 0) - (d.drawUp || 0)) * ease(4);
      d.lowSide = raw.lowSide;
      if (p.stanceN !== st.stanceN) {
        const from = st.stance | 0, to = p.stance | 0, r = 0.75 + Math.random() * 0.5;
        if (to === 1 && from === 0) { st.squatV += 30 * r; st.fpV += 0.5 * r; st.fyV += (Math.random() - 0.5) * 1.2; }
        else if (to === 0) { st.squatV -= 13 * r; st.fpV -= 0.35 * r; }
        else if (to === 1 && from === 2) st.fyV += (Math.random() - 0.5) * 1.4;
        st.stanceN = p.stanceN; st.stance = p.stance;
      }
      const flatNow = (raw.hipsDown || 0) > 0.9 && p.stance === 2;
      if (flatNow && !st.flatHit) { const r = 0.7 + Math.random() * 0.6; st.fpV += 2.2 * r; st.frV += (Math.random() - 0.5) * 1.6; st.fkV = (st.fkV || 0) + 3 * r; }
      st.flatHit = flatNow;
      // Landing squash, and a stretch through the legs on take-off.
      const ground = p.ground !== false;
      if (ground && !st.ground) st.squatV += clamp(-st.vz / 600, 0, 1.2) * 55;
      if (!ground && st.ground && (p.vz || 0) > 120) st.squatV -= 22;
      st.ground = ground; st.vz = p.vz || 0;
      spring(st, 'squat', 'squatV', 160, 13, dt);
      d.squat = Math.max(-1, st.squat) + d.dash * 1.5;
      spring(st, 'fp', 'fpV', 150, 12, dt);
      spring(st, 'fr', 'frV', 150, 12, dt);
      spring(st, 'fy', 'fyV', 120, 11, dt);
      d.flinchP = clamp(st.fp, -0.5, 0.5); d.flinchR = clamp(st.fr, -0.5, 0.5); d.flinchY = clamp(st.fy, -0.5, 0.5);
      // A hit also jolts the arms (on top of the gun's own recoil).
      spring(st, 'fk', 'fkV', 170, 14, dt);
      d.recoil = raw.recoil + clamp(st.fk, 0, 0.8);
      // Weapon switch: the gun dips out of the hands and the new one comes up.
      if (p.switchAt !== st.lastSwitchBody) { st.lastSwitchBody = p.switchAt; st.lwV += 9; }
      spring(st, 'lw', 'lwV', 75, 13, dt);
      // Stunned (a Yaraskyeet landing, a third Stay Connected hit): knees buckle, the head lolls,
      // the gun sags. Thrown: arms and legs flail on the way across the map.
      const stunned = p.stun > 0 && !(raw.danceK > 0) && !(p.bone > 0) && !(p.goo > 0);
      st.stunK += ((stunned ? 1 : 0) - st.stunK) * ease(stunned ? 14 : 5);
      st.stunT += dt;
      const flying = p.flyT > 0;
      st.flail += ((flying ? 1 : 0) - st.flail) * ease(flying ? 10 : 8);
      st.flailT += dt;
      d.stunK = st.stunK; d.stunT = st.stunT; d.flail = st.flail; d.flailT = st.flailT;
      // Blinded by a flash: snaps in, eases off as the sight comes back. Hurt (low health,
      // slowed by Stay Connected, bleeding from a bite): a slow hunch. Bleeding and not shooting:
      // the free hand goes to the wound.
      const free = !(raw.danceK > 0) && !(p.bone > 0) && !(p.goo > 0) && !flying;
      const blindNow = free && p.blind > 0.4;
      st.blindK += ((blindNow ? 1 : 0) - st.blindK) * ease(blindNow ? 12 : 4);
      const hurt = free ? Math.max(p.hp < 35 ? ((35 - p.hp) / 35) * 0.7 : 0, p.slow > 0 ? 0.55 : 0, p.bleedT > 0 ? 0.8 : 0) : 0;
      st.hurtK += (hurt - st.hurtK) * ease(4);
      const clutch = free && p.bleedT > 0 && !(p.reload > 0) && (p.recoil || 0) < 0.05 ? 0.85 : 0;
      st.clutchK += (clutch - st.clutchK) * ease(clutch ? 6 : 10);
      d.blindK = st.blindK; d.hurtK = st.hurtK; d.clutchK = st.clutchK;
      d.lower = clamp(Math.max(st.lw, 0) + 0.55 * st.stunK + 0.45 * st.blindK + 0.6 * (d.brace || 0) + 0.35 * (d.knees || 0), 0, 1);
      idle(p, dt, raw, free && !stunned);
      d.breathe = (d.breathe + dt * (1.5 + d.amp * 2.5 + d.puff * 1.6)) % (Math.PI * 2);
      SP.x = p.x; SP.y = p.y; SP.z = zd;
      RH.skeleton.solve(SP, d, rec);
      lockFeet(dt, ground && st.flail < 0.1 && (d.legsBack || 0) < 0.15 && (d.knees || 0) < 0.2 && (d.kneelK || 0) * (1 - d.move) < 0.3);
      life(p, dt, floor, stunned);
      setBones(p.x, p.y, zd);
      placeGun(p.x, p.y, zd);
      shadow.position.y = floor * M - root.position.y + 0.015;
      // Swimming, the floor is far below in the dark water.
      shadow.material.opacity = 0.65 * (1 - 0.85 * d.swim);
      shadow.visible = true;
    }

    // ---- ragdoll ----
    const rag = { hands: false, near: [], game: null, q: { x: 0, y: 0 }, x: new Float32Array(NP * 3), o: new Float32Array(NP * 3), len: new Float32Array(LINKS.length), acc: 0, t: 0, floor: 0, px: 0, py: 0, pz: 0 };
    const handRel = [new THREE.Matrix4(), new THREE.Matrix4()], gunRel = new THREE.Matrix4();
    const JN = RH.skeleton.JOINTS;
    function startRagdoll(dx, dy, p) {
      const X = rag.x, O = rag.o; lf.rx = undefined;
      for (let i = 0; i < NP; i++) { const j = rec[JN[i]]; X[i * 3] = j[0]; X[i * 3 + 1] = j[1]; X[i * 3 + 2] = j[2]; }
      LINKS.forEach((l, i) => { const a = l[0] * 3, b = l[1] * 3; rag.len[i] = Math.hypot(X[a] - X[b], X[a + 1] - X[b + 1], X[a + 2] - X[b + 2]); });
      // Hands and gun ride the forearms.
      tmpM.copy(mats[B.forearm_L]).invert(); handRel[0].multiplyMatrices(tmpM, mats[B.hand_L]);
      tmpM.copy(mats[B.forearm_R]).invert(); handRel[1].multiplyMatrices(tmpM, mats[B.hand_R]);
      rag.hands = true;
      hold.updateMatrix();
      tmpM.copy(mats[B.hand_R]).invert(); gunRel.multiplyMatrices(tmpM, hold.matrix);
      // Shot direction pushes the top of the body hardest; the knees give.
      const l = Math.hypot(dx || 0, dy || 0) || 1, ux = (dx || 0) / l, uy = (dy || 0) / l;
      const push = [30, 75, 85, 95, 22, 10, -6, -10, 22, 10, -6, -10, 70, 65, 55, 50, 70, 65, 55, 50];
      const vx = p ? p.vx * 0.8 : 0, vy = p ? p.vy * 0.8 : 0, vz = p ? Math.max(-200, p.vz || 0) * 0.5 : 0;
      const step = 1 / 120;
      const fx = Math.cos(d.aim || 0), fy = Math.sin(d.aim || 0);
      const twist = (Math.random() - 0.5) * 40;
      for (let i = 0; i < NP; i++) {
        let ix = vx + ux * push[i], iy = vy + uy * push[i], iz = vz + (i === 5 || i === 9 ? -30 : 0);
        // Knees buckle forward, a little twist so no two deaths look alike.
        if (i === 5 || i === 9) { ix += fx * 35; iy += fy * 35; }
        if (i >= 12) { const s = i < 16 ? -1 : 1; ix += -fy * s * twist * 0.3; iy += fx * s * twist * 0.3; }
        O[i * 3] = X[i * 3] - ix * step; O[i * 3 + 1] = X[i * 3 + 1] - iy * step; O[i * 3 + 2] = X[i * 3 + 2] - iz * step;
      }
      rag.acc = 0; rag.t = 0;
      // Walls, crates and props near the body, so a ragdoll folds against them instead of
      // sinking through (the sim's own solids, checked as columns like the player is).
      rag.near.length = 0;
      const G = rag.game;
      if (G && G.solids) {
        const lists = [G.solids(), G.deck || []], cx = X[0], cy = X[1];
        for (const list of lists) for (const o of list) {
          const b = o.bbox;
          if (!b || !o.move || o.dead || o.plate) continue;
          if (cx + 90 < b[0] || cx - 90 > b[2] || cy + 90 < b[1] || cy - 90 > b[3]) continue;
          rag.near.push(o);
        }
      }
      rag.px = p ? p.x : X[0]; rag.py = p ? p.y : X[1]; rag.pz = p ? p.z || 0 : 0;
      root.position.set(rag.px * M, rag.pz * M, rag.py * M);
    }
    function stepRagdoll(dt, floor) {
      const X = rag.x, O = rag.o, step = 1 / 120;
      rag.acc = Math.min(rag.acc + dt, 0.1);
      rag.t += dt;
      // Shot in the water the body goes limp and sinks slowly instead of dropping.
      const lv = rag.game && rag.game.waterLevel ? rag.game.waterLevel() : 0, wl = lv > 0 ? lv : -Infinity; // no water: nothing is wet, not even down a pit
      while (rag.acc >= step) {
        rag.acc -= step;
        // Settles: free fall at first, then heavier damping so a body comes to rest instead of twitching.
        const damp = rag.t > 2.2 ? 0.9 : rag.t > 1.2 ? 0.975 : 0.996;
        for (let i = 0; i < NP; i++) {
          const a = i * 3;
          const wet = X[a + 2] < wl;
          for (let c = 0; c < 3; c++) {
            const x = X[a + c], v = (x - O[a + c]) * (wet ? Math.min(damp, 0.965) : damp);
            O[a + c] = x;
            X[a + c] = x + v + (c === 2 ? (wet ? -90 : -620) * step * step : 0);
          }
        }
        for (let it = 0; it < 8; it++) {
          for (let li = 0; li < LINKS.length; li++) {
            const l = LINKS[li], a = l[0] * 3, b = l[1] * 3, stiff = l[2] || 1;
            const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2];
            const dd = Math.hypot(dx, dy, dz) || 1e-6, diff = (dd - rag.len[li]) / dd * 0.5 * stiff;
            X[a] += dx * diff; X[a + 1] += dy * diff; X[a + 2] += dz * diff;
            X[b] -= dx * diff; X[b + 1] -= dy * diff; X[b + 2] -= dz * diff;
          }
          // Knees and elbows keep some bend room, and never fold backwards through the joint.
          for (let li = 0; li < 4; li++) {
            const h = LIMBS[li][0], f = LIMBS[li][2];
            const a = h * 3, c = f * 3;
            const dx = X[c] - X[a], dy = X[c + 1] - X[a + 1], dz = X[c + 2] - X[a + 2], dd = Math.hypot(dx, dy, dz) || 1e-6;
            const min = (h < 12 ? 34 * 0.55 : 23.2 * 0.45);
            if (dd < min) { const s = (min - dd) / dd * 0.5; X[a] -= dx * s; X[a + 1] -= dy * s; X[a + 2] -= dz * s; X[c] += dx * s; X[c + 1] += dy * s; X[c + 2] += dz * s; }
          }
          // Knees are hinges: they only ever bend forwards (no scorpion legs). Forward is
          // the pelvis right axis crossed with its up axis.
          {
            const rx = X[24] - X[12], ry = X[25] - X[13], rz = X[26] - X[14];
            const ux = X[3] - X[0], uy = X[4] - X[1], uz = X[5] - X[2];
            let fx = ry * uz - rz * uy, fy = rz * ux - rx * uz, fz = rx * uy - ry * ux;
            const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
            for (let li = 0; li < 2; li++) {
              const a = LIMBS[li][0] * 3, k = LIMBS[li][1] * 3, c = LIMBS[li][2] * 3;
              let lx = X[c] - X[a], ly = X[c + 1] - X[a + 1], lz = X[c + 2] - X[a + 2];
              const ll = Math.hypot(lx, ly, lz) || 1; lx /= ll; ly /= ll; lz /= ll;
              let vx = X[k] - (X[a] + X[c]) / 2, vy = X[k + 1] - (X[a + 1] + X[c + 1]) / 2, vz = X[k + 2] - (X[a + 2] + X[c + 2]) / 2;
              const al = vx * lx + vy * ly + vz * lz; vx -= lx * al; vy -= ly * al; vz -= lz * al;
              const fd = vx * fx + vy * fy + vz * fz;
              if (fd < 0) {
                const e = -fd * 0.5;
                X[k] += fx * e; X[k + 1] += fy * e; X[k + 2] += fz * e;
                X[a] -= fx * e * 0.5; X[a + 1] -= fy * e * 0.5; X[a + 2] -= fz * e * 0.5;
                X[c] -= fx * e * 0.5; X[c + 1] -= fy * e * 0.5; X[c + 2] -= fz * e * 0.5;
              }
            }
          }
          // Nearby solids.
          if (rag.near.length && (it & 1)) {
            const q = rag.q;
            for (let i = 0; i < NP; i++) {
              const a = i * 3, z = X[a + 2];
              for (const o of rag.near) {
                if (!(o.height > z - RAD[i]) || o.base >= z + RAD[i]) continue;
                // Came down from above onto the top (a dune, crate or car someone died on):
                // rest on it rather than being shoved off the side to the ground.
                const top = o.height + RAD[i];
                if (O[a + 2] >= top - 3 && (o.circle ? Math.hypot(X[a] - o.x, X[a + 1] - o.y) < o.r : RH.pointInPts(X[a], X[a + 1], o.pts))) {
                  X[a + 2] = top;
                  O[a] += (X[a] - O[a]) * 0.35; O[a + 1] += (X[a + 1] - O[a + 1]) * 0.35;
                  if (O[a + 2] < top) O[a + 2] = top;
                  continue;
                }
                q.x = X[a]; q.y = X[a + 1];
                if (RH.pushOut(q, RAD[i], o)) {
                  X[a] = q.x; X[a + 1] = q.y;
                  O[a] += (X[a] - O[a]) * 0.3; O[a + 1] += (X[a + 1] - O[a + 1]) * 0.3;
                }
              }
            }
          }
          // Ground.
          for (let i = 0; i < NP; i++) {
            const a = i * 3, lo = floor + RAD[i];
            if (X[a + 2] < lo) {
              X[a + 2] = lo;
              // Friction: drag the previous position along.
              O[a] += (X[a] - O[a]) * 0.35; O[a + 1] += (X[a + 1] - O[a + 1]) * 0.35;
              if (O[a + 2] < lo) O[a + 2] = lo;
            }
          }
        }
      }
      // Rebuild the record from the particles.
      for (let i = 0; i < NP; i++) { const j = rec[JN[i]]; j[0] = X[i * 3]; j[1] = X[i * 3 + 1]; j[2] = X[i * 3 + 2]; }
      const sub = (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; };
      const nrm = (o) => { const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return o; };
      const crs = (o, a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; };
      const frameFrom = (F, right, up) => { nrm(up); crs(F[0], right, up); nrm(F[0]); crs(F[1], up, F[0]); nrm(F[1]); F[2][0] = up[0]; F[2][1] = up[1]; F[2][2] = up[2]; };
      frameFrom(rec.pelvisF, sub(R1, rec.hipR, rec.hipL), sub(U1, rec.chest, rec.pelvis));
      frameFrom(rec.torsoF, sub(R1, rec.shoulderR, rec.shoulderL), sub(U1, rec.neck, rec.chest));
      frameFrom(rec.headF, rec.torsoF[1], sub(HU, rec.head, rec.neck));
      for (let si = 0; si < 2; si++) {
        const L = SIDE[si];
        const K = KEYS[L];
        const hip = rec[K.hip], knee = rec[K.knee], ank = rec[K.ankle];
        const pole = rec[K.kneePole];
        pole[0] = knee[0] - (hip[0] + ank[0]) / 2; pole[1] = knee[1] - (hip[1] + ank[1]) / 2; pole[2] = knee[2] - (hip[2] + ank[2]) / 2;
        const pl = Math.hypot(pole[0], pole[1], pole[2]);
        if (pl < 1.5) { const f = rec.pelvisF[0], k = 1 - pl / 1.5; pole[0] += f[0] * k * 2; pole[1] += f[1] * k * 2; pole[2] += f[2] * k * 2; }
        nrm(pole);
        const sh = rec[K.shoulder], el = rec[K.elbow], wr = rec[K.wrist], ep = rec[K.elbowPole];
        ep[0] = el[0] - (sh[0] + wr[0]) / 2; ep[1] = el[1] - (sh[1] + wr[1]) / 2; ep[2] = el[2] - (sh[2] + wr[2]) / 2;
        const el2 = Math.hypot(ep[0], ep[1], ep[2]);
        if (el2 < 1.5) { const f = rec.torsoF[0], k = 1 - el2 / 1.5; ep[0] -= f[0] * k * 2; ep[1] -= f[1] * k * 2; ep[2] -= f[2] * k * 2; }
        nrm(ep);
        const FF = rec[K.footF];
        sub(FF[2], knee, ank); nrm(FF[2]);
      }
      limp(dt);
      setBones(rag.px, rag.py, rag.pz);
      holdM.multiplyMatrices(mats[B.hand_R], gunRel);
      holdM.decompose(hold.position, hold.quaternion, hold.scale);
    }

    model.die = (dx, dy) => {
      if (model.dead) return;
      model.dead = 0.001;
      model.pendingDie = [dx, dy];
    };
    model.revive = () => {
      model.dead = 0; rag.hands = false;
      model.pendingDie = null;
      st.init = false;
    };
    model.pose = (p, dt, floor, game) => {
      rag.game = game || null;
      if (p.alive) {
        if (model.dead) model.revive();
        alive(p, dt, floor);
        return;
      }
      if (!model.dead) model.die(0, 0);
      if (model.pendingDie) {
        if (!st.init) alive(Object.assign({}, p, { alive: true }), 0, floor);
        startRagdoll(model.pendingDie[0], model.pendingDie[1], p);
        model.pendingDie = null;
      }
      rag.floor = floor;
      stepRagdoll(dt, floor);
      model.dead = Math.min(1, model.dead + dt * 2.2);
      shadow.visible = false;
    };
    return model;
  }

  RH.body = { fighter, sleeve, arms, KIND, BONES, MAT, buildPieces, BASES, inflate, palette, IRIS, material: bodyMaterial, dress, painted, premultiply };
})(globalThis.RH = globalThis.RH || {});
