// node tools/fighters/bake.js [kind ...]  ->  assets/fighters.bin
// Models the fighters (outfits.js): meshes every garment, cuts away what other garments hide, thins it to three
// levels of detail over one set of vertices, bakes how sheltered and how worn each spot is, binds it to the bones
// of src/rig.js, and packs it all small. src/body.js unpacks it. Run it again after changing outfits.js or rig.js.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
globalThis.RH = globalThis.RH || {};
RH.skeleton = require('../../src/skeleton.js');
const rig = require('../../src/rig.js');
const S = require('./sdf.js'), outfit = require('./outfits.js');
const { clamp, smooth, norm, cross, dot, sub } = S;
const B = rig.B, BD = rig.bind(), J = Object.assign({}, BD.J, { handML: BD.E[B.hand_L], handMR: BD.E[B.hand_R] });
const LODS = [1, 0.36, 0.115];
const RATE = [0.74, 0.66, 0.74]; // how much of outfits.js's triangle counts each fighter gets

// ---------- which bones move a vertex ----------
// A joint in three steps: the bone above, the half-way helper, the bone below. q: -1 .. 1 across the joint.
function joint(W, k, q, up, half, down) {
  q = clamp(q, -1, 1);
  if (q < 0) { const h = smooth(-1, 0, q); W[half] = (W[half] || 0) + k * h; up(k * (1 - h)); } else { const h = smooth(0, 1, q); W[half] = (W[half] || 0) + k * (1 - h); down(k * h); }
}
const put = (W, b, k) => { if (k > 1e-4) W[b] = (W[b] || 0) + k; };
const side = (z) => (z < 0 ? 'L' : 'R');
function torso(W, x, y, z, k) {
  const a = smooth(0.98, 1.1, y), b = smooth(1.2, 1.36, y);
  // Below the belt the cloth hangs on the skirt bones by the way it faces.
  const sk = smooth(1.0, 0.92, y) * (1 - a);
  if (sk > 0) {
    const th = Math.atan2(z / 1.3, x), near = rig.SKIRT.map(([n, c]) => { let d = Math.abs(th - c); if (d > Math.PI) d = 2 * Math.PI - d; return [n, Math.exp(-((d / 0.55) ** 2))]; });
    let t = 0; for (const n of near) t += n[1];
    for (const n of near) put(W, B[n[0]], k * sk * n[1] / t);
  }
  put(W, B.hips, k * (1 - a) * (1 - sk)); put(W, B.spine, k * a * (1 - b));
  // Up at the shoulder the yoke goes with the collar bone and a little with the arm.
  const L = side(z), az = Math.abs(z), c = smooth(0.05, 0.16, az) * smooth(1.3, 1.44, y) * 0.75, h = smooth(0.135, 0.215, az) * smooth(1.27, 1.4, y) * 0.62;
  put(W, B['h_shoulder_' + L], k * b * h); put(W, B['clavicle_' + L], k * b * (1 - h) * c); put(W, B.chest, k * b * (1 - h) * (1 - c));
}
function leg(W, x, y, z) {
  // Between the legs both sides pull.
  const m = smooth(-0.035, 0.035, z), up = (k) => put(W, B.hips, k);
  const one = (L, k) => {
    if (k < 1e-3) return;
    if (y > 0.7) joint(W, k, (0.92 - y) / (y > 0.92 ? 0.085 : 0.11), up, B['h_hip_' + L], (q) => put(W, B['thigh_' + L], q));
    else if (y > 0.28) joint(W, k, (0.5 - y) / 0.085, (q) => put(W, B['thigh_' + L], q), B['h_knee_' + L], (q) => put(W, B['shin_' + L], q));
    else joint(W, k, (0.115 - y) / 0.06, (q) => put(W, B['shin_' + L], q), B['h_ankle_' + L], (q) => { const t = smooth(0.095, 0.15, x); put(W, B['foot_' + L], q * (1 - t)); put(W, B['toe_' + L], q * t); });
  };
  if (y < 0.7) one(side(z), 1); else { one('L', 1 - m); one('R', m); }
}
const ARM = {};
for (const L of ['L', 'R']) { const d1 = sub(J['elbow' + L], J['shoulder' + L]), d2 = sub(J['wrist' + L], J['elbow' + L]); ARM[L] = { d1: norm(d1), l1: S.len(d1), d2: norm(d2), l2: S.len(d2), mid: norm(S.add(norm(d1), norm(d2))) }; }
function arm(W, x, y, z) {
  const L = side(z), A = ARM[L], p = [x, y, z], s1 = dot(sub(p, J['shoulder' + L]), A.d1), e = dot(sub(p, J['elbow' + L]), A.mid);
  if (s1 < A.l1 * 0.5) joint(W, 1, (s1 - 0.012) / 0.075, (k) => { put(W, B['clavicle_' + L], k * 0.6); put(W, B.chest, k * 0.4); }, B['h_shoulder_' + L], (k) => put(W, B['upperarm_' + L], k));
  else if (e < A.l2 * 0.5) joint(W, 1, e / 0.07, (k) => put(W, B['upperarm_' + L], k), B['h_elbow_' + L], (k) => put(W, B['forearm_' + L], k));
  else joint(W, 1, (dot(sub(p, J['wrist' + L]), A.d2)) / 0.045, (k) => put(W, B['forearm_' + L], k), B['h_wrist_' + L], (k) => put(W, B['hand_' + L], k));
}
// q: hand space, the left hand turned into a right one.
function hand(W, q, L) {
  const [x, y, z] = q, b = (n) => B[n + '_' + L];
  if (y < 0.03) {
    // The wrist; where the ball of the thumb begins it goes over into the thumb's own weights, little by little.
    const t = smooth(-0.004, 0.024, y) * smooth(-0.01, -0.024, z) * smooth(0, 0.012, x);
    joint(W, 1 - t, (y + 0.012) / 0.04, (k) => put(W, B['forearm_' + L], k), b('h_wrist'), (k) => put(W, b('hand'), k));
    if (t < 1e-3) return;
    const U = {}; palmed(U, q, L); for (const n in U) put(W, +n, U[n] * t);
    return;
  }
  palmed(W, q, L);
}
function palmed(W, q, L) {
  const [x, y, z] = q, b = (n) => B[n + '_' + L];
  const near = (P) => { let bd = 1e9, bi = 0, bt = 0; for (let i = 0; i < P.length - 1; i++) { const a = P[i], d = sub(P[i + 1], a), t = clamp(dot(sub(q, a), d) / dot(d, d), 0, 1), r = Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t); if (r < bd) { bd = r; bi = i; bt = t; } } return [bd, bi, bt, P]; };
  const T = near(outfit.THUMB);
  let F = [1e9], fi = 0;
  FCH.forEach((P, i) => { const n = near(P); if (n[0] < F[0]) { F = n; fi = i; } });
  // The thumb: from its root in the ball of the hand to its tip.
  const tk = T[0] < F[0] && z < 0.002 ? smooth(0.0195, 0.0145, T[0]) * (T[1] === 0 ? smooth(0.0, 0.75, T[2]) : 1) : 0;
  if (tk > 0) { const t2 = T[1] === 0 ? smooth(0.8, 1, T[2]) * 0.5 : T[1] === 1 ? 0.5 + smooth(0, 0.25, T[2]) * 0.5 : 1; put(W, b('t1'), tk * (1 - t2)); put(W, b('t2'), tk * t2); put(W, b('hand'), 1 - tk); return; }
  const n = fi === 0 ? ['i1', 'i2', 'i3'] : ['f1', 'f2', 'f3'], len = outfit.FINGERS[fi].len, s = F[1] === 0 ? (F[2] - 1) * 0.02 : F[1] === 1 ? F[2] * len[0] : F[1] === 2 ? len[0] + F[2] * len[1] : len[0] + len[1] + F[2] * len[2];
  const k1 = smooth(-0.012, 0.01, s), k2 = smooth(len[0] - 0.009, len[0] + 0.009, s), k3 = smooth(len[0] + len[1] - 0.008, len[0] + len[1] + 0.008, s);
  put(W, b('hand'), 1 - k1); put(W, b(n[0]), k1 * (1 - k2)); put(W, b(n[1]), k1 * k2 * (1 - k3)); put(W, b(n[2]), k1 * k2 * k3);
}
const FCH = outfit.FINGERS.map((f) => { const P = [[0.001, f.y - 0.02, f.z], [0.001, f.y, f.z]]; let a = 0; for (let j = 0; j < 3; j++) { a += outfit.CURL[j]; const p = P[P.length - 1]; P.push([p[0] + Math.sin(a) * f.len[j], p[1] + Math.cos(a) * f.len[j], f.z]); } return P; });
function weights(g, p, local) {
  const W = {}, [x, y, z] = p, r = g.reg;
  if (r === 'T') torso(W, x, y, z, 1);
  else if (r === 'LEG') leg(W, x, y, z);
  else if (r === 'ARM') arm(W, x, y, z);
  else if (r === 'NECK') { const n = smooth(1.5, 1.62, y) * 0.6; put(W, B.neck, n); torso(W, x, y, z, 1 - n); }
  else if (r === 'HEAD') { const h = smooth(1.53, 1.6, y), n = smooth(1.46, 1.54, y); put(W, B.head, h); put(W, B.neck, (1 - h) * n); put(W, B.chest, (1 - h) * (1 - n)); }
  else if (r === 'TAIL') { const t = smooth(1.52, 1.47, y), u = smooth(1.42, 1.32, y); put(W, B.chest, 1 - t); put(W, B.tail1, t * (1 - u)); put(W, B.tail2, t * u); }
  else if (r === 'BAG') put(W, B.bag, 1);
  else if (r === 'PACK') put(W, B.pack, 1);
  else if (r.startsWith('EYE_') || r.startsWith('LID_')) put(W, B[r.toLowerCase().slice(0, 4) + r.slice(4)], 1);
  else if (r.startsWith('HAND_')) hand(W, [local[0], local[1], r.endsWith('L') ? -local[2] : local[2]], r.slice(5));
  else if (r.startsWith('R:')) put(W, B[r.slice(2)], 1);
  else throw new Error('region ' + r);
  const best = Object.entries(W).map(([b, w]) => [+b, w]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  let t = 0; for (const e of best) { if (Number.isNaN(e[1]) || Number.isNaN(e[0])) throw new Error('weight ' + g.name); t += e[1]; }
  // To bytes that add up to 255 exactly.
  const o = best.map(([b, w]) => [b, Math.round(w / t * 255)]); let sum = 0; for (const e of o) sum += e[1]; o[0][1] += 255 - sum;
  while (o.length < 4) o.push([0, 0]);
  return o;
}

// ---------- one garment ----------
const HS = 1.075;
const place = (g, p) => (g.xf ? g.xf(p) : g.m4 ? [0, 1, 2].map((i) => g.m4[i] * p[0] + g.m4[4 + i] * p[1] + g.m4[8 + i] * p[2] + g.m4[12 + i]) : p);
const turn = (g, n) => (g.m4 ? [0, 1, 2].map((i) => g.m4[i] * n[0] + g.m4[4 + i] * n[1] + g.m4[8 + i] * n[2]) : n);
const back = (g, p, o) => { // world to the garment's own space
  if (g.xf) { o[0] = p[0] / HS; o[1] = (p[1] - 1.58) / HS + 1.6; o[2] = p[2] / HS; } else if (g.m4) { const m = g.m4, x = p[0] - m[12], y = p[1] - m[13], z = p[2] - m[14]; o[0] = m[0] * x + m[1] * y + m[2] * z; o[1] = m[4] * x + m[5] * y + m[6] * z; o[2] = m[8] * x + m[9] * y + m[10] * z; } else { o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; }
  return o;
};
const cache = {};
function garments(kind) {
  if (cache[kind]) return cache[kind];
  const G = outfit(kind, J, rig.MAT);
  for (const g of G) {
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let c = 0; c < 8; c++) { const p = place(g, [c & 1 ? g.hi[0] : g.lo[0], c & 2 ? g.hi[1] : g.lo[1], c & 4 ? g.hi[2] : g.lo[2]]); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } }
    g.wlo = lo; g.whi = hi;
  }
  return (cache[kind] = G);
}
function garment(kind, gi) {
  const G = garments(kind), g = G[gi], t0 = Date.now();
  const m = S.mesh(g.f, g.lo, g.hi, g.h, g.xf ? 8 : 3);
  let { P, N, T } = m, nv = P.length / 3;
  if (!nv) throw new Error(`${g.name} (${kind}) is empty`);
  // Pull the vertices next to a seam onto its line.
  const cls = new Uint8Array(nv);
  if (g.seam) {
    const e = 0.0006, sm = (x, y, z) => { const v = g.seam(x, y, z); return Number.isFinite(v) ? v : 1; };
    for (let v = 0; v < nv; v++) {
      let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; const d0 = sm(x, y, z); if (d0 > g.h * 0.52) continue;
      const n = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]], ox = x, oy = y, oz = z;
      for (let it = 0; it < 4; it++) {
        const d = sm(x, y, z); if (d < 1e-4) break;
        let gr = [sm(x + e, y, z) - sm(x - e, y, z), sm(x, y + e, z) - sm(x, y - e, z), sm(x, y, z + e) - sm(x, y, z - e)]; const k = dot(gr, n); gr = sub(gr, S.mul(n, k)); const l = S.len(gr); if (l < 1e-5) break; const st = Math.min(d / Math.max(0.35, l / (2 * e)), g.h * 0.5) / l; x -= gr[0] * st; y -= gr[1] * st; z -= gr[2] * st;
      }
      const f = g.f(x, y, z); x -= n[0] * f; y -= n[1] * f; z -= n[2] * f;
      if (sm(x, y, z) > 0.0005 || Math.hypot(x - ox, y - oy, z - oz) > g.h * 0.62) continue;
      cls[v] = 1; P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; const nn = S.grad(g.f, x, y, z, g.h * 0.35); N[v * 3] = nn[0]; N[v * 3 + 1] = nn[1]; N[v * 3 + 2] = nn[2];
    }
  }
  // What lies well inside another garment is never seen; under a patch sewn flat on it, just inside is enough.
  const others = G.filter((o) => o !== g && !o.tiny && [0, 1, 2].every((i) => o.whi[i] > g.wlo[i] - 0.09 && o.wlo[i] < g.whi[i] + 0.09));
  const q = [0, 0, 0], inside = (o, p, r) => p[0] > o.wlo[0] - r && p[0] < o.whi[0] + r && p[1] > o.wlo[1] - r && p[1] < o.whi[1] + r && p[2] > o.wlo[2] - r && p[2] < o.whi[2] + r;
  const deep = new Uint8Array(nv), margin = g.reg === 'ARM' || g.reg === 'T' ? 0.011 : 0.008;
  // Under a patch a cut stays a good way in from the patch's rim: the rim of a cut shifts a little when it is thinned.
  const around = (o, p, v) => { const n = norm(turn(g, [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]])), a = norm(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), b = cross(n, a); for (let c = 0; c < 8; c++) { const s = Math.cos(c * Math.PI / 4) * 0.0105, t = Math.sin(c * Math.PI / 4) * 0.0105; back(o, [p[0] + a[0] * s + b[0] * t, p[1] + a[1] * s + b[1] * t, p[2] + a[2] * s + b[2] * t], q); if (o.f(q[0], q[1], q[2]) > -0.0005) return false; } return true; };
  for (let v = 0; v < nv; v++) { const p = place(g, [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]); for (const o of others) if (inside(o, p, 0)) { back(o, p, q); if (o.f(q[0], q[1], q[2]) < (o.f.cover ? -0.0034 : -margin) && (!o.f.cover || around(o, p, v))) { deep[v] = 1; break; } } }
  const T2 = []; for (let i = 0; i < T.length; i += 3) if (!(deep[T[i]] && deep[T[i + 1]] && deep[T[i + 2]])) T2.push(T[i], T[i + 1], T[i + 2]);
  const part = T2.length / T.length;
  if (!T2.length) return { name: g.name, tris: [0, 0, 0], v: null };
  const keep = Math.max(24, Math.round(g.keep * RATE[kind] * (0.35 + 0.65 * part))), tg = LODS.map((k, i) => (i === 2 && g.tiny ? 0 : Math.max(g.tiny ? 12 : 20, Math.round(keep * k))));
  const L = S.thin({ P, N, T: T2, cls: g.seam ? cls : null, on: g.seam }, tg.map((x) => x || 1), g.dens ? (v) => g.dens(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]) : null);
  if (g.tiny) L[2] = [];
  // The vertices still in use, and what is baked into them.
  const id = new Int32Array(nv).fill(-1), used = [];
  for (const l of [L[2], L[1], L[0]]) for (const v of l) if (id[v] < 0) { id[v] = used.length; used.push(v); }
  const n = used.length, out = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), ao: new Uint8Array(n), edge: new Uint8Array(n), seam: new Uint8Array(n), along: new Int16Array(n), mat: new Uint8Array(n).fill(g.mat), si: new Uint8Array(n * 4), sw: new Uint8Array(n * 4) };
  const all = others.concat([g]);
  const union = (p, r) => { let d = r; for (const o of all) if (inside(o, p, r)) { back(o, p, q); const v = o.f(q[0], q[1], q[2]); if (v < d) d = v; } return d; };
  for (let i = 0; i < n; i++) {
    const v = used[i], l = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], ln = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]], p = place(g, l), nn = norm(turn(g, ln));
    out.pos.set(p, i * 3); out.nor.set(nn, i * 3);
    // Shelter: how soon rays over the surface run into something.
    const a = norm(Math.abs(nn[1]) < 0.9 ? cross(nn, [0, 1, 0]) : cross(nn, [1, 0, 0])), b = cross(nn, a);
    let ao = 0, wt = 0;
    for (let c = 0; c < 9; c++) {
      const th = c * 2.39996, up = c === 0 ? 1 : c < 5 ? 0.76 : 0.4, sd = Math.sqrt(1 - up * up), d = [0, 1, 2].map((k) => nn[k] * up + (a[k] * Math.cos(th) + b[k] * Math.sin(th)) * sd), w = 0.35 + up;
      let vis = 1; for (const t of [0.006, 0.016, 0.034, 0.066]) { const r = t * 0.62, u = union([p[0] + nn[0] * 0.002 + d[0] * t, p[1] + nn[1] * 0.002 + d[1] * t, p[2] + nn[2] * 0.002 + d[2] * t], r); vis = Math.min(vis, clamp(u / r, 0, 1)); }
      ao += vis * w; wt += w;
    }
    out.ao[i] = Math.round(255 * clamp(ao / wt, 0, 1));
    // Edges that stick out wear, hollows keep the dirt.
    const e = Math.max(0.0045, g.h * 1.2), la = norm(Math.abs(ln[1]) < 0.9 ? cross(ln, [0, 1, 0]) : cross(ln, [1, 0, 0])), lb = cross(ln, la);
    let cv = 0; for (let c = 0; c < 6; c++) { const th = c * Math.PI / 3, x = l[0] + (la[0] * Math.cos(th) + lb[0] * Math.sin(th)) * e, y = l[1] + (la[1] * Math.cos(th) + lb[1] * Math.sin(th)) * e, z = l[2] + (la[2] * Math.cos(th) + lb[2] * Math.sin(th)) * e; cv += g.f(x, y, z); }
    out.edge[i] = Math.round(clamp(128 + (cv / 6 / e) * 300, 0, 255));
    const sm = g.seam ? g.seam(l[0], l[1], l[2]) : 1; out.seam[i] = Math.round(clamp((Number.isFinite(sm) ? sm : 1) / 0.02, 0, 1) * 255);
    out.along[i] = Math.round(clamp(g.along ? g.along(l[0], l[1], l[2]) : l[1], -3.2, 3.2) * 10000);
    weights(g, p, l).forEach(([bn, w], k) => { out.si[i * 4 + k] = bn; out.sw[i * 4 + k] = w; });
  }
  return { name: g.name, v: out, L: L.map((l) => Int32Array.from(l, (v) => id[v])), tris: L.map((l) => l.length / 3), part, ms: Date.now() - t0 };
}

// ---------- packing ----------
// Every stream is split into its bytes and stored as steps from the value before: that is what deflate likes.
function pack(kind, parts) {
  const lod = [0, 1, 2], order = [];
  // The vertices the coarsest level needs come first, then those the next one adds, and so on.
  parts.forEach((p, pi) => { if (!p.v) return; const seen = new Uint8Array(p.v.ao.length); p.first = [0, 0, 0]; for (const l of [2, 1, 0]) { for (const v of p.L[l]) if (!seen[v]) { seen[v] = 1; } p.first[l] = seen.reduce((a, b) => a + b, 0); } void pi; });
  const map = parts.map((p) => (p.v ? new Int32Array(p.v.ao.length) : null)), counts = [0, 0, 0];
  for (const l of [2, 1, 0]) { parts.forEach((p, pi) => { if (!p.v) return; const a = l === 2 ? 0 : p.first[l + 1]; for (let v = a; v < p.first[l]; v++) { map[pi][v] = order.length; order.push([p, v]); } }); counts[l] = order.length; }
  const nv = order.length, idx = lod.map((l) => { const o = []; parts.forEach((p, pi) => { if (p.v) for (const v of p.L[l]) o.push(map[pi][v]); }); return o; });
  if (nv > 65535) throw new Error('too many vertices');
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const [p, v] of order) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.v.pos[v * 3 + i]); hi[i] = Math.max(hi[i], p.v.pos[v * 3 + i]); }
  const st = [], bytes = (n, f) => { const a = new Uint8Array(n); let q = 0; for (let i = 0; i < n; i++) { const v = f(i) & 255; a[i] = (v - q) & 255; q = v; } st.push(a); };
  const words = (n, f) => { const a = new Uint8Array(n * 2); let q = 0; for (let i = 0; i < n; i++) { const v = f(i) & 65535; let d = (v - q) & 65535; q = v; if (d & 32768) d = ((~d & 65535) << 1 | 1) & 65535; else d <<= 1; a[i] = d & 255; a[n + i] = d >> 8; } st.push(a); };
  for (let i = 0; i < 3; i++) words(nv, (v) => Math.round((order[v][0].v.pos[order[v][1] * 3 + i] - lo[i]) / (hi[i] - lo[i]) * 65535));
  // Normals folded onto an octahedron.
  const oct = (v) => { const N = order[v][0].v.nor, k = order[v][1] * 3, l = Math.abs(N[k]) + Math.abs(N[k + 1]) + Math.abs(N[k + 2]); let a = N[k] / l, b = N[k + 1] / l; if (N[k + 2] < 0) { const t = (1 - Math.abs(b)) * (a < 0 ? -1 : 1); b = (1 - Math.abs(a)) * (b < 0 ? -1 : 1); a = t; } return [Math.round((a + 1) * 127), Math.round((b + 1) * 127)]; };
  bytes(nv, (v) => oct(v)[0]); bytes(nv, (v) => oct(v)[1]);
  for (const k of ['mat', 'ao', 'edge', 'seam']) bytes(nv, (v) => order[v][0].v[k][order[v][1]]);
  words(nv, (v) => order[v][0].v.along[order[v][1]]);
  for (let i = 0; i < 4; i++) bytes(nv, (v) => order[v][0].v.si[order[v][1] * 4 + i]);
  for (let i = 1; i < 4; i++) bytes(nv, (v) => order[v][0].v.sw[order[v][1] * 4 + i]); // the first is what is left of 255
  for (const l of idx) words(l.length, (i) => l[i]);
  const head = Buffer.alloc(4 * (1 + 3 + 3 + 6)); head.writeUInt32LE(nv, 0); counts.forEach((c, i) => head.writeUInt32LE(c, 4 + i * 4)); idx.forEach((l, i) => head.writeUInt32LE(l.length, 16 + i * 4)); lo.concat(hi).forEach((v, i) => head.writeFloatLE(v, 28 + i * 4));
  return { buf: Buffer.concat([head, ...st.map((a) => Buffer.from(a))]), nv, counts, tris: idx.map((l) => l.length / 3) };
}

if (!isMainThread) {
  parentPort.on('message', (t) => { try { parentPort.postMessage({ t, r: garment(t[0], t[1]) }); } catch (e) { parentPort.postMessage({ t, e: e.stack }); } });
} else {
  const root = path.join(__dirname, '../..'), kinds = [0, 1, 2], t0 = Date.now(), verbose = process.argv.includes('-v'), jobs = [], res = kinds.map(() => []);
  const only = process.argv.slice(2).filter((a) => /^[012]$/.test(a)).map(Number), keepDir = path.join(require('os').tmpdir(), 'rh-fighters');
  fs.mkdirSync(keepDir, { recursive: true });
  for (const k of kinds) if (!only.length || only.includes(k)) garments(k).forEach((g, i) => jobs.push([k, i, (g.hi[0] - g.lo[0]) * (g.hi[1] - g.lo[1]) * (g.hi[2] - g.lo[2]) / g.h ** 3]));
  jobs.sort((a, b) => b[2] - a[2]);
  let left = jobs.length, bad = 0;
  const done = () => {
    const packs = kinds.map((k) => { const f = path.join(keepDir, `k${k}.bin`); if (only.length && !only.includes(k)) return fs.readFileSync(f); const p = pack(k, res[k]); fs.writeFileSync(f, p.buf); console.log(`fighter ${k}: ${p.nv} vertices ${p.counts}, triangles ${p.tris}, ${(zlib.deflateRawSync(p.buf, { level: 9 }).length / 1024).toFixed(0)} KB`); return p.buf; });
    const head = Buffer.alloc(12); packs.forEach((b, i) => head.writeUInt32LE(b.length, i * 4));
    const out = zlib.deflateRawSync(Buffer.concat([head, ...packs]), { level: 9, memLevel: 9 });
    fs.writeFileSync(path.join(root, 'assets/fighters.bin'), out);
    console.log(`assets/fighters.bin ${(out.length / 1024).toFixed(0)} KB in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  };
  const n = Math.max(1, Math.min(8, require('os').cpus().length));
  for (let i = 0; i < n; i++) {
    const w = new Worker(__filename, { workerData: null }), next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else w.terminate(); };
    w.on('message', ({ t, r, e }) => { if (e) { bad++; console.error(e); } else { res[t[0]][t[1]] = r; if (verbose) console.log(t[0], r.name, r.tris.join('/'), r.part && r.part.toFixed(2), r.ms + 'ms'); } if (--left === 0) { if (bad) process.exit(1); done(); } next(); });
    next();
  }
}
void workerData;
