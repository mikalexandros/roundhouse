// node tools/fit.js [dir]: cuts the shapes shots meet (src/fits.js) from what the page really draws. Run it after a
// layout, or the drawing of anything in PICK, has changed (tools/aim-test.js says when), then build again.
// Needs Playwright with Chromium and a built roundhouse.html. THREE_JS=file: a local three.min.js, without internet.
// dir: where the triangles drawn are kept (<map>.bin and .json); what is there already is used as it is.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), root = path.join(__dirname, '..');
globalThis.RH = globalThis.RH || {};
for (const f of ['geom', 'arena']) require(path.join(root, 'src', f + '.js'));
const RH = globalThis.RH, MAPS = ['roundhouse', 'beach', 'base', 'cinema', 'plumb', 'nimbus'];
// What is drawn clearly slimmer than the box or drum that stops feet. Walls, crates, drums and roofs are right as they are.
const PICK = {
  roundhouse: ['post', 'coal', 'loco', 'flatbed', 'machine'],
  beach: ['hull', 'palm', 'pillar', 'pile', 'stone', 'car', 'boat', 'log'],
  base: ['mast', 'wtower', 'ctower', 'plinth', 'radome', 'bunker', 'truck', 'blast', 'deflector', 'sandbag', 'jersey', 'generator'],
  cinema: ['furniture', 'kiosk', 'counter', 'rubble', 'shelf', 'car', 'standee', 'table', 'speaker', 'cabinet'],
  plumb: ['fin'],
  nimbus: [],
};
// How far outside its box a thing may be drawn: palms lean.
const EXTRA = { palm: 30, pile: 8, post: 1 };
const eight = (x, y, r) => Array.from({ length: 8 }, (_, i) => [x + r * Math.cos(i * Math.PI / 4), y + r * Math.sin(i * Math.PI / 4)]);
const inside = (o) => o.pts.map((p) => p);
// By hand: glass, rope and open wire are drawn, but do not stop a shot.
const BY_HAND = {
  boxoffice: (o) => [[0, 52, inside(o)], [108, o.height, inside(o)]],
  trolley: (o) => [[0, 16, inside(o)]],
  stanchion: (o) => [[0, o.height, eight(o.x, o.y, 1.6)]],
};

// ---------- in the page: every triangle in the arena, in sim units ----------
async function dump(map, dir) {
  const { chromium } = require('playwright');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await b.newPage({ viewport: { width: 320, height: 180 } });
    if (process.env.THREE_JS) await page.route(/three\.min\.js/, (r) => r.fulfill({ path: process.env.THREE_JS, contentType: 'text/javascript' }));
    await page.goto(`file://${root}/roundhouse.html?dev&q=0&map=${map}`);
    await page.waitForFunction(() => window.RHdev && document.getElementById('load').hidden, null, { timeout: 170000 });
    await page.evaluate(() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('no')); document.getElementById('one').click(); });
    await page.waitForFunction(() => { const s = RHdev.net().screen; if (s === 'pause') RHdev.resume(); return s === 'play'; }, null, { timeout: 30000 });
    await page.waitForTimeout(2500);
    const info = await page.evaluate(() => {
      const V = RHdev.view(), g = RHdev.game(), M = RH.M, skip = new Set(), meshes = [], chunks = [];
      V.scene.updateMatrixWorld(true);
      for (const p of V.pickups.values()) skip.add(p.root);
      for (const f of V.fighters) skip.add(f.root);
      const W = g.arena.w / 2 + 80, H = g.arena.h / 2 + 80, v = new THREE.Vector3(), im = new THREE.Matrix4(), mw = new THREE.Matrix4();
      let n = 0;
      const walk = (o, way) => {
        if (!o.visible || skip.has(o)) return;
        const name = way + '/' + (o.name || o.type[0]), pos = o.isMesh && !o.isSkinnedMesh && o.geometry && o.geometry.attributes.position;
        if (pos && (o.layers.mask & 1)) {
          const m = Array.isArray(o.material) ? o.material[0] : o.material, idx = o.geometry.index, dr = o.geometry.drawRange, end = Math.min(idx ? idx.count : pos.count, dr.start + dr.count), id = meshes.length;
          meshes.push({ path: name, tr: !!m.transparent, dw: m.depthWrite, at: m.alphaTest || 0, vis: m.visible, shader: m.type === 'ShaderMaterial' });
          for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
            if (o.isInstancedMesh) { o.getMatrixAt(k, im); mw.multiplyMatrices(o.matrixWorld, im); } else mw.copy(o.matrixWorld);
            const out = new Float32Array(Math.max(0, end - dr.start) / 3 * 10 + 10);
            let w = 0;
            for (let i = dr.start; i + 2 < end; i += 3) {
              const at = w;
              let ok = false;
              for (let c = 0; c < 3; c++) {
                v.fromBufferAttribute(pos, idx ? idx.getX(i + c) : i + c).applyMatrix4(mw);
                const x = v.x / M, y = v.z / M, z = v.y / M;
                out[w++] = x; out[w++] = y; out[w++] = z;
                if (Math.abs(x) < W && Math.abs(y) < H && z < 700) ok = true;
              }
              if (ok) out[w++] = id; else w = at;
            }
            if (w) { chunks.push(out.slice(0, w)); n += w; }
          }
        }
        for (const c of o.children) walk(c, name);
      };
      walk(V.scene, '');
      const all = new Float32Array(n);
      let at = 0;
      for (const c of chunks) { all.set(c, at); at += c.length; }
      window.__all = new Uint8Array(all.buffer);
      return { bytes: n * 4, meshes };
    });
    const f = fs.openSync(path.join(dir, map + '.bin'), 'w'), step = 6e6;
    for (let i = 0; i < info.bytes; i += step) {
      fs.writeSync(f, Buffer.from(await page.evaluate(([i, e]) => {
        const a = __all.subarray(i, e);
        let s = '';
        for (let k = 0; k < a.length; k += 32766) s += btoa(String.fromCharCode.apply(null, a.subarray(k, k + 32766)));
        return s;
      }, [i, Math.min(info.bytes, i + step)]), 'base64'));
    }
    fs.closeSync(f);
    fs.writeFileSync(path.join(dir, map + '.json'), JSON.stringify(info));
  } finally { await b.close(); }
}

// The solid ones of them: no glows, glass or cut-out cards.
function triangles(map, dir) {
  const info = JSON.parse(fs.readFileSync(path.join(dir, map + '.json'))), b = fs.readFileSync(path.join(dir, map + '.bin')), F = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const solid = info.meshes.map((m) => !(/hold/.test(m.path) || m.vis === false || m.shader || (!m.dw && !(m.at > 0)) || (m.tr && !(m.at > 0))));
  const V = new Float32Array(F.length / 10 * 9);
  let n = 0;
  for (let i = 0; i < F.length; i += 10) if (solid[F[i + 9]]) { V.set(F.subarray(i, i + 9), n); n += 9; }
  return V.subarray(0, n);
}

// ---------- outlines ----------
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function hull(P) {
  P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const h = [];
  for (let s = 0; s < 2; s++) {
    const n = h.length;
    for (const p of P) { while (h.length >= n + 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); }
    h.pop();
    P.reverse();
  }
  return h;
}
const area = (h) => Math.abs(h.reduce((a, p, i) => { const q = h[(i + 1) % h.length]; return a + p[0] * q[1] - p[1] * q[0]; }, 0) / 2);
// Fewer corners: again and again without the one that matters least, while that is under 0.6.
function thin(h) {
  h = h.slice();
  while (h.length > 4) {
    let b = -1, bd = 0.6;
    for (let i = 0; i < h.length; i++) {
      const a = h[(i + h.length - 1) % h.length], c = h[(i + 1) % h.length], d = Math.abs(cross(a, c, h[i])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
      if (d < bd) { bd = d; b = i; }
    }
    if (b < 0) break;
    h.splice(b, 1);
  }
  return h;
}
// The piece of stroke a-b within the convex outline P (counter-clockwise), or null.
function within(a, b, P) {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], da = cross(p, q, a), db = cross(p, q, b);
    if (da < 0 && db < 0) return null;
    if (da < 0) t0 = Math.max(t0, da / (da - db)); else if (db < 0) t1 = Math.min(t1, da / (da - db));
  }
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return t0 < t1 ? [at(t0), at(t1)] : null;
}

// One solid, cut in bands of height; in each the outline of every clump drawn there. Null: keep the box.
function cut(o, V) {
  if (BY_HAND[o.label]) return BY_HAND[o.label](o);
  const ex = EXTRA[o.kind] || 0.5;
  const F = hull(o.circle ? Array.from({ length: 20 }, (_, i) => [o.x + (o.r + ex) * Math.cos(i * Math.PI / 10), o.y + (o.r + ex) * Math.sin(i * Math.PI / 10)])
    : o.pts.map((p) => { const dx = p[0] - o.x, dy = p[1] - o.y, l = Math.hypot(dx, dy); return [p[0] + dx / l * ex * 1.4, p[1] + dy / l * ex * 1.4]; }));
  const xs = F.map((p) => p[0]), ys = F.map((p) => p[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys), near = [];
  for (let q = 0; q < V.length; q += 9) {
    if (Math.max(V[q], V[q + 3], V[q + 6]) < X0 || Math.min(V[q], V[q + 3], V[q + 6]) > X1 || Math.max(V[q + 1], V[q + 4], V[q + 7]) < Y0 || Math.min(V[q + 1], V[q + 4], V[q + 7]) > Y1) continue;
    near.push(q);
  }
  const lo = o.base || 0, top = Math.min(o.height, 320), n = o.kind === 'hull' ? 14 : Math.max(2, Math.min(8, Math.round((top - lo) / 14))), dz = (top - lo) / n, bands = [];
  for (let k = 0; k < n; k++) {
    const S = [];
    for (const u of [0.08, 0.29, 0.5, 0.71, 0.92]) {
      const z = lo + dz * (k + u);
      if (z < 1.5) continue;
      for (const q of near) {
        const X = [];
        for (let e = 0; e < 3; e++) {
          const a = q + e * 3, b = q + ((e + 1) % 3) * 3, za = V[a + 2], zb = V[b + 2];
          if ((za - z) * (zb - z) < 0) { const t = (z - za) / (zb - za); X.push([V[a] + (V[b] - V[a]) * t, V[a + 1] + (V[b + 1] - V[a + 1]) * t]); }
        }
        const c = X.length === 2 && within(X[0], X[1], F);
        if (c) S.push(c);
      }
    }
    // Strokes nearer than 3 to each other are one clump.
    const G = S.map((_, i) => i), find = (i) => { while (G[i] !== i) i = G[i] = G[G[i]]; return i; }, many = S.length >= 4000;
    const B = S.map((s) => [Math.min(s[0][0], s[1][0]), Math.min(s[0][1], s[1][1]), Math.max(s[0][0], s[1][0]), Math.max(s[0][1], s[1][1])]);
    if (!many) for (let i = 0; i < S.length; i++) for (let j = 0; j < i; j++) if (B[i][0] < B[j][2] + 3 && B[j][0] < B[i][2] + 3 && B[i][1] < B[j][3] + 3 && B[j][1] < B[i][3] + 3) G[find(i)] = find(j);
    const C = {};
    S.forEach((s, i) => { const c = many ? 0 : find(i); (C[c] = C[c] || []).push(s[0], s[1]); });
    bands.push({ lo: lo + dz * k, hi: lo + dz * (k + 1), P: Object.values(C).map(hull).filter((h) => h.length > 2 && area(h) > 4).map(thin) });
  }
  // Bands that are alike become one.
  const parts = [];
  let last = null;
  for (const b of bands) {
    const size = b.P.reduce((a, h) => a + area(h), 0);
    if (last && last.P.length === 1 && b.P.length === 1 && Math.abs(size - last.size) < 0.04 * size) {
      const h = thin(hull(last.P[0].concat(b.P[0])));
      if (area(h) < 1.05 * Math.max(size, last.size)) { last.P = [h]; last.size = area(h); last.hi = b.hi; continue; }
    }
    parts.push(last = { lo: b.lo, hi: b.hi, P: b.P, size });
  }
  if (o.height > 320 && parts.length) parts[parts.length - 1].hi = o.height;
  const share = parts.reduce((a, b) => a + b.size * (b.hi - b.lo), 0) / ((o.circle ? Math.PI * o.r * o.r : area(o.pts)) * (top - lo)), count = parts.reduce((a, b) => a + b.P.length, 0);
  // (Near enough the box already. The very tall ones are drawn stepped, whatever their bulk.)
  if ((share > 0.93 && o.kind !== 'palm' && o.height <= 320) || share < 0.04 || count > 40) return null;
  return parts.flatMap((b) => b.P.map((h) => [b.lo, b.hi, h]));
}

// What the shapes were cut for: the solids they stand in for. (As one number.)
function mark(A, map) {
  let h = 7;
  for (const o of A.statics) if (!o.bound && PICK[map].includes(o.kind)) for (const c of [RH.fitKey(o), o.circle ? o.r : o.pts, o.base || 0, o.height].join()) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return h;
}
RH.fitKey = RH.fitKey || ((o) => `${o.kind}@${o.x.toFixed(0)},${o.y.toFixed(0)}`);
module.exports = { mark, PICK };

if (require.main === module) (async () => {
  const dir = process.argv[2] ? path.resolve(process.argv[2]) : fs.mkdtempSync(path.join(os.tmpdir(), 'fit-')), all = {}, marks = {};
  for (const map of MAPS) {
    if (!fs.existsSync(path.join(dir, map + '.json'))) await dump(map, dir);
    const A = RH.buildArena(JSON.parse(fs.readFileSync(path.join(root, 'layouts', map + '.json')))), V = triangles(map, dir), out = all[A.theme] = {};
    for (const o of A.statics) {
      if (o.bound || !PICK[map].includes(o.kind)) continue;
      const parts = cut(o, V);
      if (parts && parts.length) out[RH.fitKey(o)] = parts.map(([lo, hi, h]) => [Math.round(lo), Math.round(hi), h.flatMap((p) => [+(p[0] - o.x).toFixed(1), +(p[1] - o.y).toFixed(1)])]);
    }
    marks[A.theme] = mark(A, map);
    console.log(`${map}: ${Object.keys(out).length} solids in ${Object.values(out).reduce((a, p) => a + p.length, 0)} parts`);
  }
  const body = Object.entries(all).map(([t, F]) => `    ${JSON.stringify(t)}: {\n${Object.entries(F).map(([k, v]) => `      ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n    },`).join('\n');
  fs.writeFileSync(path.join(root, 'src/fits.js'), `// Made by tools/fit.js from what the page draws; do not edit. What shots and looks meet where a thing is drawn slimmer\n// than the box that stops feet (Game.barriers, src/sim.js): per solid its parts, [from, to, outline about its middle].\n(function (RH) {\n  'use strict';\n  RH.FITS = {\n${body}\n  };\n  RH.FIT_MARKS = ${JSON.stringify(marks)};\n})(globalThis.RH = globalThis.RH || {});\n`);
  console.log(`src/fits.js ${(fs.statSync(path.join(root, 'src/fits.js')).size / 1024).toFixed(0)} KB`);
})().catch((e) => { console.error(e.message); process.exit(1); });
