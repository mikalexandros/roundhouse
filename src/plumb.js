// Plumb: two plates of black stone hanging between two storms. Far below turns an aqua one, far above a wine-red one,
// and out of each grows a range of mountains, points towards each other, like teeth that have not closed. In the gap
// stands an eclipse. It closes as the match goes on: that is the boss arriving.
// Every wall is carved with blind lancets, pointing the way that is up for whoever built it: up from the plateau, down
// from the slab, tip to tip on the great piers. There is light a long way in behind some of them. The side things
// are falling to is awake and the other sleeps, so a glance at the walls says which way is down.
//
// Contract (as src/beach.js): RH.World hands over here when arena.layout.theme === 'plumb'. The state of the
// boss comes from RH.gravity (src/gravity.js); nothing here changes the game.
(function (RH) {
  'use strict';

  const M = 1 / 40, TAU = Math.PI * 2;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
  const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // The two accents, linear.
  const AQUA = [0.045, 0.5, 0.62], ROSE = [0.5, 0.026, 0.13];
  // Where the sunlight comes from (three.js axes).
  const SUN = [-0.7, 0.41, -0.585];

  // ---- Solid stone, cut to size ----------------------------------------------------------------------
  // Collects faces with a normal, a place on the face in metres (uv) and the size of the panels it is laid in (pan).
  class Mason {
    constructor(THREE) { this.THREE = THREE; this.p = []; this.n = []; this.u = []; this.s = []; this.c = []; this.seed = 11; }
    // A convex face, its corners in order either way round, facing n.
    // cel: how deep in a carving it is (0 the face, 1 the back of a lancet, -1 a worn edge) and which lancet.
    face(pts, n, uv, pan, cel) {
      const a = pts[0], b = pts[1], c = pts[2];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const turn = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0;
      for (let i = 1; i < pts.length - 1; i++) for (const k of turn ? [0, i + 1, i] : [0, i, i + 1]) {
        this.p.push(pts[k][0], pts[k][1], pts[k][2]); this.n.push(n[0], n[1], n[2]);
        this.u.push(uv[k][0], uv[k][1]); this.s.push(pan[0], pan[1]); this.c.push(cel ? cel[0] : 0, cel ? cel[1] : 0);
      }
    }
    // A block w by h (sim units) round (x, y), turned a radians, from z0 to z1 (metres), its edges taken off by b.
    // hang: laid out from the top down, as what hangs from the slab is.
    // carve: 'up', 'down', 'meet' (both, tip to tip) or 'eye' (pointed at both ends).
    block(x, y, w, h, a, z0, z1, b, hang, tall, carve) {
      const c = Math.cos(a), s = Math.sin(a), W = (w * M) / 2, H = (h * M) / 2, X = x * M, Y = y * M;
      const at = (lx, ly, z) => [X + lx * c - ly * s, z, Y + lx * s + ly * c];
      const dir = (lx, ly, z) => [lx * c - ly * s, z, lx * s + ly * c];
      const foot = hang ? z1 : z0, up = (z) => Math.abs(z - foot), T = z1 - z0, rows = Math.max(1, Math.round(T / (tall || 1.95)));
      const r = Math.SQRT1_2;
      const lo = z0 + b, hi = z1 - b;
      // Sides: [normal, half width, half depth].
      for (const [nx, ny, len, dep] of [[0, -1, W, H], [1, 0, H, W], [0, 1, W, H], [-1, 0, H, W]]) {
        const P = (t, d, z) => (nx ? at(nx * d, t, z) : at(t, ny * d, z));
        const n = Math.max(1, Math.round((2 * len) / 2.4)), pan = [(2 * len) / n, T / rows];
        const q = [[-len + b, lo], [len - b, lo], [len - b, hi], [-len + b, hi]];
        if (!carve || !this.relief(P, dep, len - b, lo, hi, dir(nx, ny, 0), carve)) this.face(q.map(([t, z]) => P(t, dep, z)), dir(nx, ny, 0), q.map(([t, z]) => [t + len, up(z)]), pan);
        // The bevels along its top and bottom.
        for (const [e, i] of [[z1, hi], [z0, lo]]) {
          this.face([P(-len + b, dep, i), P(len - b, dep, i), P(len - b, dep - b, e), P(-len + b, dep - b, e)], dir(nx * r, ny * r, e > i ? r : -r), [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], [9, 9], [-1, 0]);
        }
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const A = (z) => at(sx * (W - b), sy * H, z), B = (z) => at(sx * W, sy * (H - b), z);
        this.face([A(lo), B(lo), B(hi), A(hi)], dir(sx * r, sy * r, 0), [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], [9, 9], [-1, 0]);
        for (const [e, i] of [[z1, hi], [z0, lo]]) this.face([A(i), B(i), at(sx * (W - b), sy * (H - b), e)], dir(sx * 0.577, sy * 0.577, e > i ? 0.577 : -0.577), [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], [9, 9], [-1, 0]);
      }
      const cap = [[-W + b, -H + b], [W - b, -H + b], [W - b, H - b], [-W + b, H - b]], nw = Math.max(1, Math.round((2 * W) / 2.4)), nh = Math.max(1, Math.round((2 * H) / 2.4));
      for (const [e, k] of [[z1, 1], [z0, -1]]) this.face(cap.map(([lx, ly]) => at(lx, ly, e)), [0, k, 0], cap.map(([lx, ly]) => [lx + W, ly + H]), [(2 * W) / nw, (2 * H) / nh]);
    }
    // One side of a wall cut with a row of lancets, each stepped in twice. P(t, depth, z) places a point; the side
    // runs from -L to L and from lo to hi. False when there is no room for one.
    relief(P, dep, L, lo, hi, n, carve) {
      const T = hi - lo, W = 2 * L;
      if (W < 0.42 || T < 0.5) return false;
      const THREE = this.THREE, small = T < 1.3, great = T > 6;
      const ms = small ? 0.09 : 0.15, gap = small ? 0.15 : great ? 0.26 : 0.19, pitch = small ? 0.66 : great ? 1.05 : 0.8;
      const N = Math.max(1, Math.round((W - 2 * ms) / pitch)), pw = (W - 2 * ms) / N, bw = pw - gap;
      if (bw < 0.12) return false;
      const plinth = small ? 0.1 : great ? 0.5 : 0.26, crown = small ? 0.12 : 0.24, mid = (lo + hi) / 2;
      const rows = carve === 'meet' ? [[lo + plinth, mid - 0.12, 1], [hi - plinth, mid + 0.12, 1]] : carve === 'down' ? [[hi - plinth, lo + crown, 1]] : carve === 'eye' ? [[lo + 0.3, hi - 0.3, 2]] : [[lo + plinth, hi - crown, 1]];
      const steps = small ? [[0.045, 0.028]] : great ? [[0.07, 0.03], [0.09, 0.05]] : [[0.05, 0.024], [0.07, 0.04]];
      // The outline of a lancet: foot, tip, half width; two pointed ends for an eye.
      const outline = (c, w, foot, tip, ends) => {
        const k = tip > foot ? 1 : -1, H = Math.abs(tip - foot), rise = Math.min(w * 2.5, H * (ends === 2 ? 0.5 : 0.62)), R = (rise * rise + w * w) / (2 * w), S = 7, out = [];
        const arch = (z, d) => { const q = []; for (let i = 0; i <= S; i++) { const an = Math.asin(Math.min(1, rise / R)) * (i / S); q.push([w - R + R * Math.cos(an), z + d * R * Math.sin(an)]); } return q; };
        const top = arch(tip - k * rise, k);
        const right = ends === 2 ? arch(foot + k * rise, -k).reverse().concat(top) : [[w, foot]].concat(top);
        for (const q of right) out.push([c + q[0], q[1]]);
        for (let i = right.length - (1 + 1); i >= (ends === 2 ? 1 : 0); i--) out.push([c - right[i][0], right[i][1]]);
        return out;
      };
      const sh = new THREE.Shape([[-L, lo], [L, lo], [L, hi], [-L, hi]].map((q) => new THREE.Vector2(q[0], q[1])));
      const uv = (q) => [q[0] + L, q[1] - lo];
      for (let i = 0; i < N; i++) for (const [foot, tip, ends] of rows) {
        this.seed = (this.seed * 16807) % 2147483647;
        const c = -L + ms + pw * (i + 0.5), id = (this.seed % 9973) / 9973, k = tip > foot ? 1 : -1;
        let w = bw / 2, f = foot, t = tip, d = dep, o = outline(c, w, f, t, ends);
        sh.holes.push(new THREE.Path(o.map((q) => new THREE.Vector2(q[0], q[1]))));
        steps.forEach(([deep, inn], j) => {
          const w2 = w - inn, f2 = f + k * inn, t2 = t - k * inn * 2.2, d2 = d - deep, p = outline(c, w2, f2, t2, ends);
          for (let a = 0; a < o.length; a++) {
            const b = (a + 1) % o.length, A = P(o[a][0], d, o[a][1]), B = P(o[b][0], d, o[b][1]), C = P(p[b][0], d2, p[b][1]), D = P(p[a][0], d2, p[a][1]);
            const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
            let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const l = Math.hypot(...m) || 1, g = m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0 ? -1 / l : 1 / l;
            m = m.map((q) => q * g);
            this.face([A, B, C, D], m, [uv(o[a]), uv(o[b]), uv(p[b]), uv(p[a])], [9, 9], [(j + 0.5) / steps.length, id]);
          }
          if (j < steps.length - 1) {
            // A narrow ledge between one step and the next.
            const w3 = w2 - 0.035, f3 = f2 + k * 0.035, t3 = t2 - k * 0.08, q3 = outline(c, w3, f3, t3, ends);
            for (let a = 0; a < p.length; a++) { const b = (a + 1) % p.length; this.face([P(p[a][0], d2, p[a][1]), P(p[b][0], d2, p[b][1]), P(q3[b][0], d2, q3[b][1]), P(q3[a][0], d2, q3[a][1])], n, [uv(p[a]), uv(p[b]), uv(q3[b]), uv(q3[a])], [9, 9], [0.4, id]); }
            w = w3; f = f3; t = t3; o = q3;
          } else this.face(p.map((q) => P(q[0], d2, q[1])), n, p.map((q) => [(q[0] - c) / w2, ends === 2 ? Math.abs(q[1] - (f2 + t2) / 2) : Math.abs(q[1] - f2)]), [9, 9], [1, id]);
          d = d2;
        });
      }
      const g = new THREE.ShapeGeometry(sh, 1), pos = g.attributes.position, ix = g.index;
      for (let i = 0; i < ix.count; i += 3) {
        const q = [0, 1, 2].map((j) => { const v = ix.getX(i + j); return [pos.getX(v), pos.getY(v)]; });
        this.face(q.map((v) => P(v[0], dep, v[1])), n, q.map(uv), [9, 9]);
      }
      g.dispose();
      return true;
    }
    // A six-sided column of basalt between two heights, its free end (z1) broken off a little askew.
    prism(x, y, r, turn, z0, z1, id) {
      const at = [], k = z1 > z0 ? 1 : -1;
      for (let i = 0; i < 6; i++) { const a = turn + (i * TAU) / 6; at.push([x + Math.cos(a) * r, y + Math.sin(a) * r, z1 + (Math.cos(a + id * 9) * 0.12 + k * 0.02) * r]); }
      for (let i = 0; i < 6; i++) {
        const A = at[i], B = at[(i + 1) % 6], m = turn + ((i + 0.5) * TAU) / 6;
        this.face([[A[0], z0, A[1]], [B[0], z0, B[1]], [B[0], B[2], B[1]], [A[0], A[2], A[1]]], [Math.cos(m), 0, Math.sin(m)], [[0, 0], [r, 0], [r, 1], [0, 1]], [9, 9], [0, id]);
      }
      this.face(at.map((q) => [q[0], q[2], q[1]]), [0, k, 0], at.map(() => [0.5, 0.5]), [9, 9], [-1, id]);
    }
    // A flat outline with a round hole, facing up or down at height z.
    sheet(oct, hole, z, k, pan) {
      const THREE = this.THREE, sh = new THREE.Shape(oct.map((q) => new THREE.Vector2(q[0], q[1])));
      if (hole) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, TAU, true); sh.holes.push(h); }
      const g = new THREE.ShapeGeometry(sh, 48), pos = g.attributes.position, ix = g.index;
      for (let i = 0; i < ix.count; i += 3) {
        const q = [0, 1, 2].map((j) => { const v = ix.getX(i + j); return [pos.getX(v), z, pos.getY(v)]; });
        this.face(q, [0, k, 0], q.map((v) => [v[0], v[2]]), pan);
      }
      g.dispose();
    }
    // The upright side of an outline between two heights.
    skirt(oct, z0, z1, pan) {
      for (let i = 0; i < oct.length; i++) {
        const a = oct[i], b = oct[(i + 1) % oct.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
        if (nx * (a[0] + b[0]) + nz * (a[1] + b[1]) < 0) { nx = -nx; nz = -nz; }
        const n = Math.max(1, Math.round(L / pan[0]));
        this.face([[a[0], z0, a[1]], [b[0], z0, b[1]], [b[0], z1, b[1]], [a[0], z1, a[1]]], [nx, 0, nz], [[0, 0], [L, 0], [L, z1 - z0], [0, z1 - z0]], [L / n, pan[1]]);
      }
    }
    // The wall of a round shaft, seen from inside.
    shaft(r, z0, z1, pan) {
      const N = 64;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, m = (a + b) / 2, L = r * TAU;
        const A = [Math.cos(a) * r, Math.sin(a) * r], B = [Math.cos(b) * r, Math.sin(b) * r];
        this.face([[A[0], z0, A[1]], [B[0], z0, B[1]], [B[0], z1, B[1]], [A[0], z1, A[1]]], [-Math.cos(m), 0, -Math.sin(m)], [[(i / N) * L, 0], [((i + 1) / N) * L, 0], [((i + 1) / N) * L, z1 - z0], [(i / N) * L, z1 - z0]], pan);
      }
    }
    build(parent, mat, cast) {
      const THREE = this.THREE, g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
      g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.u, 2)); g.setAttribute('pan', F(this.s, 2)); g.setAttribute('cel', F(this.c, 2));
      const m = new THREE.Mesh(g, mat);
      m.castShadow = cast !== false; m.receiveShadow = true; m.matrixAutoUpdate = false;
      parent.add(m);
      this.p = []; this.n = []; this.u = []; this.s = []; this.c = [];
      return m;
    }
  }

  // The outline of a plate drawn in by d metres.
  const oct = (S, d) => {
    const x = S.x * M - d, y = S.y * M - d, c = S.cut * M - d * 0.586;
    return [[x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c], [-x + c, -y], [x - c, -y]];
  };

  const NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  // A line of half width w round d = 0, never thinner than a pixel, but fainter instead.
  float ink(float d, float w, float px){ float a = px + 1e-5; float W = max(w, a * .6); return (1. - smoothstep(W - a * .5, W + a * .5, abs(d))) * min(1., w / (a * .6)); }
  float inkLine(float d, float w){ return ink(d, w, fwidth(d)); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 3.7; a *= .5; } return s; }
  float octa(vec2 p, vec3 s){ p = abs(p); return max(max(p.x - s.x, p.y - s.y), (p.x + p.y - (s.x + s.y - s.z)) * .70711); }`;

  class PlumbWorld {
    constructor(THREE, arena) {
      this.THREE = THREE;
      this.arena = arena;
      this.G = arena.plumb;
      const kit = (this.kit = RH.makeKit(THREE)), scene = (this.scene = new THREE.Scene());
      this.exposure = 1.18;
      this.gunKey = 0.5;
      scene.background = new THREE.Color(0x040309);
      scene.fog = new THREE.FogExp2(0x0b0912, 0.0042);
      scene.userData.smokeLight = 0.6;
      scene.userData.fxLight = 0.55;
      // The storm above, the storm below, how much sun is left.
      this.uSky = { value: new THREE.Vector4(1, 1, 1, 0) };
      this.uniforms();
      this.lights();
      this.makeEnv();
      this.bakeFloors();
      this.dial = this.dialTexture();
      this.stone = this.stoneMat({});
      this.pale = this.stoneMat({ pale: true });
      this.plates();
      this.walls();
      this.wells();
      this.looseWalls();
      this.lifts();
      this.makeBob();
      this.veil();
      this.sky();
      this.storms();
      this.eclipse();
      this.dust();
      this.last = -1;
      this.k = null;
    }

    uniforms() {
      const THREE = this.THREE, G = this.G, V = (x, y, z) => ({ value: new THREE.Vector3(x || 0, y || 0, z || 0) });
      const S = (s) => V(s.x * M, s.y * M, s.cut * M);
      this.U = {
        uT: { value: 0 }, uAqua: V(...AQUA), uRose: V(...ROSE), uCeil: { value: G.ceil * M },
        uTurned: { value: 0 },                 // how far all of it has turned over: 0 down, 1 up
        uHand: V(),                            // the split: which way its upper half lies (x, y), and how much of it there is
        uLean: V(), uAlarm: { value: 0 },      // the lean's way and strength; how loudly the open floor warns
        uSlam: { value: 9 }, uCharge: { value: 0 }, uTell: V(), // seconds since the last slam; the next one gathering; which way the bob points
        uBreath: { value: 0 },                 // the light behind the lancets rises and falls with it
        uProg: { value: 0 },                   // how much of the dial is lit
        uSafe: S(G.up), uEdge: S(G.low),
        uLift: { value: G.columns.map((c) => new THREE.Vector3(c.x * M, c.y * M, c.r * M)) },
      };
    }

    // One stone for everything: black, dressed by hand. The floors are laid in rings round the well.
    stoneMat(o) {
      const THREE = this.THREE, U = this.U, floor = o.floor;
      const m = new THREE.MeshStandardMaterial({ color: o.pale ? 0x77727c : floor ? 0x2d2c34 : 0x3d3a46, roughness: o.pale ? 0.8 : floor ? 0.86 : 0.62, metalness: 0 });
      m.userData.detailed = true; // it has a surface of its own already (RH.art.detail)
      const own = floor ? { tPlan: { value: this.plan[floor - 1] }, tDial: { value: this.dial } } : {};
      m.defines = Object.assign({ PLUMB: 1 }, floor ? { PLATE: floor } : {}, o.pale ? { PALE: 1 } : {});
      m.customProgramCacheKey = () => 'plumb' + (floor || 0) + (o.pale ? 'p' : '');
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U, own);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cel; varying vec2 vCel, vIn; varying vec3 vW, vWN, vL;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvCel = cel; vIn = uv; vL = transformed; vW = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
  varying vec2 vCel, vIn; varying vec3 vW, vWN, vL;
  uniform float uT, uCeil, uTurned, uAlarm, uSlam, uCharge, uProg, uBreath;
  uniform vec3 uAqua, uRose, uHand, uLean, uTell, uSafe, uEdge, uLift[2];
  ${floor ? 'uniform sampler2D tPlan, tDial;' : ''}
  ${NOISE}
  // 1 where things fall up.
  float upAt(vec2 p){ return mix(uTurned, smoothstep(-.12, .12, dot(p, uHand.xy)), uHand.z); }
  float gH, gMetal, gRough; vec3 gGlow;`)
          .replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec3 an = abs(vWN);
    vec2 q = an.y > .75 ? vW.xz : an.x > an.z * 1.07 ? vW.zy : vW.xy;
    float dist = length(cameraPosition - vW), near = 1. - smoothstep(5., 20., dist);
    float cloud = vn(q * .23 + 7.) * .6 + vn(q * .9 + 3.) * .4, fine = vn(q * 7.) * .5 + vn(q * 19.) * .5;
    diffuseColor.rgb *= .72 + .5 * cloud + near * (.24 * (fine - .5) + .3 * (1. - smoothstep(1.5, 7., dist)) * (vn(q * 46.) * .6 + vn(q * 101.) * .4 - .5));
    gH = 0.; gMetal = 0.; gRough = .16 * (fine - .5) * near; gGlow = vec3(0.);
    vec2 P = vW.xz;
    float up = upAt(P), low = mix(1., .1, up), high = mix(.16, 1.1, up), hF = vW.y, hC = uCeil - vW.y;
    #ifdef PLATE
      vec4 plan = texture2D(tPlan, vec2(P.x / 67. + .5, P.y / 50. + .5));
      vec3 mine = PLATE == 1 ? uAqua : uRose;
      float amt = PLATE == 1 ? low : high, r = length(P);
      // Flagstones in rings round the well, no two rings alike.
      const float RW = 1.72;
      float ring = floor(r / RW), n = max(6., floor(6.28319 * (ring + .5) * RW / (2.1 + 1.3 * h21(vec2(ring, 2.)))));
      float c = (atan(P.y, P.x) / 6.28319 + .5 + h21(vec2(ring, 9.))) * n, tile = mod(floor(c), n);
      float px = (length(dFdx(P)) + length(dFdy(P))) * .7, ea = min(fract(c), 1. - fract(c)) * 6.28319 * r / n, er = min(fract(r / RW), 1. - fract(r / RW)) * RW;
      float joint = max(ink(ea, .007, px), ink(er, .007, px)), id = h21(vec2(tile, ring) + 5.);
      diffuseColor.rgb *= (.66 + .56 * id) * mix(1., plan.g, .8);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, .94, 1.1), step(.8, h21(vec2(ring, tile))));
      diffuseColor.rgb *= 1. - .85 * joint;
      gRough += .22 * (id - .5) - .12 * smoothstep(.35, .75, cloud);
      gH += near * (.0016 * fine - .006 * (exp(-ea * 26.) + exp(-er * 26.)));
      gGlow += mine * amt * plan.r * plan.r * .95;
      // Let into it in pale metal: the orbits round the well, the line under the edge of the slab, the lifts.
      float inlay = 0., lamp = 0.;
      if (r < 9.4) {
        vec4 dl = texture2D(tDial, vec2(P.x, PLATE == 1 ? -P.y : P.y) / 19. + .5);
        float a01 = fract(atan(P.x, PLATE == 1 ? -P.y : P.y) / 6.28319 + 1. + .5 / 24.);
        inlay = dl.r;
        diffuseColor.rgb *= 1. - .7 * dl.g;
        lamp += dl.g * mix(.05, 1.15, step(floor(a01 * 24.) / 24., uProg - .001));
        // The bob leans: the orbits light up on that side.
        float side = r > .5 ? max(0., dot(P / r, uTell.xy)) : 0.;
        lamp += max(dl.r, dl.g) * uTell.z * pow(side, 10.) * 5.;
      }
      #if PLATE == 1
        float sd = octa(P, uSafe), safe = max(inkLine(sd, .016), inkLine(sd - .17, .007));
        inlay = max(inlay, safe);
        lamp += safe * uAlarm * 1.6;
        // About to fall into the sky: the open floor fills with the colour of up, running for shelter.
        float open = smoothstep(.0, .05, sd), dread = uAlarm * open * mix(1., smoothstep(-.3, .3, dot(P, uHand.xy)), uHand.z);
        float run = smoothstep(.4, 1., sin(sd * 2.6 + uT * 6. + 3. * vn(P * .5)) * .5 + .5);
        gGlow += uRose * dread * (.05 + .3 * run * run);
      #endif
      for (int i = 0; i < 2; i++) { float d = length(P - uLift[i].xy) - uLift[i].z; inlay = max(inlay, max(inkLine(d - .12, .03), inkLine(d - .26, .008))); }
      // The slam rolls out from the middle; while it gathers, rings are drawn in to it.
      float roll = r - uSlam * 26.;
      gGlow += mine * exp(-roll * roll * 1.4) * max(0., 1. - uSlam * 1.1) * 1.3 * step(uSlam, 1.);
      gGlow += mine * smoothstep(.7, 1., sin(r * 1.9 + uT * 9. + 2. * vn(P * .7)) * .5 + .5) * uCharge * .2 * smoothstep(26., 3., r);
      // The lean: light streams over the floor the way everything slides.
      if (uLean.z > .001) {
        float al = dot(P, uLean.xy), ac = dot(P, vec2(-uLean.y, uLean.x)), wob = vn(vec2(al * .13, ac * .4)) * 1.2;
        gGlow += mine * uLean.z * pow(vn(vec2(al * .16 - uT * 1.7, (ac + wob) * 3.1)), 5.) * 1.5;
      }
      // Where the split runs: a hairline with the two colours falling away from it.
      if (uHand.z > .001) {
        float hd = dot(P, uHand.xy);
        gGlow += (uAqua * step(hd, 0.) + uRose * step(0., hd)) * uHand.z * (.6 * exp(-abs(hd) * 1.7));
        lamp += inkLine(hd, .02) * uHand.z * 4.;
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .33, .38), inlay);
      gMetal = inlay; gRough -= .26 * inlay;
      gGlow += (mine * .85 + .06) * lamp * (.35 + .65 * amt);
    #else
      float rec = max(vCel.x, 0.), worn = max(-vCel.x, 0.), pick = vCel.y;
      // Dressed with a toothed chisel, up and down; the backs of the lancets are left smooth.
      if (an.y < .7) {
        float skew = vn(q * 2.1) * 9., face = 1. - step(.3, rec);
        gH += near * face * (.0003 * sin(q.x * 120. + q.y * 34. + skew) * smoothstep(.5, .85, vn(q * vec2(2.7, 1.9) + 4.)) + .0032 * vn(q * vec2(2.9, 3.4)) + .0002 * fine);
        #ifndef PALE
          // Laid in courses, each stone its own shade.
          float row = floor(hF / .98), off = h21(vec2(row, 4.)) * 7., wide = 1.7 + .9 * h21(vec2(row, 8.));
          float bx = (q.x + off) / wide, id = h21(vec2(floor(bx), row) + 3.);
          float jx = min(fract(bx), 1. - fract(bx)) * wide, jy = min(fract(hF / .98), 1. - fract(hF / .98)) * .98;
          float pw = (length(dFdx(q)) + length(dFdy(q))) * .7, seam = max(ink(jx, .006, pw), ink(jy, .006, pw)) * face;
          diffuseColor.rgb *= (.74 + .46 * id) * (1. - .75 * seam);
          gRough += .2 * (id - .5) * face;
          gH -= near * face * .005 * (exp(-jx * 30.) + exp(-jy * 30.));
        #endif
      } else gH += near * .003 * fine;
      diffuseColor.rgb *= 1. + worn * (.5 + .7 * vn(q * 3.));
      gRough += .1 * worn - .12 * rec;
      // Dark gathers in the carving and in the corner with the floor.
      diffuseColor.rgb *= (1. - .55 * rec) * (1. - .55 * exp(-max(min(hF, hC), 0.) * 3.5));
      // Far in behind some of the lancets there is light. It stands deepest at the foot and it moves, slowly.
      float a1 = exp(-max(hF, 0.) * .62) * step(-.02, hF), a2 = exp(-max(hC, 0.) * .62) * step(-.02, hC);
      float lit = smoothstep(.22, .95, pick) * (.62 + .38 * uBreath * sin(uT * (.5 + pick) + pick * 40.));
      float move = .5 + vn(vec2(q.x * 1.6 + pick * 30., q.y * .9 - uT * .16));
      // On the back wall it is a low flame out of sight behind the sill: bright at the foot, gone by the tip.
      float back = step(.99, rec), flame = mix(.16 * rec * rec, .07 + 1.15 * exp(-vIn.y * 2.1 - vIn.x * vIn.x * 1.1), back);
      float seep = flame * lit * move;
      #ifdef PALE
        // Clouded like smoke in ice, with wine-dark veins through it. They fall with the wall.
        vec3 lN = abs(normalize(cross(dFdx(vL), dFdy(vL))));
        vec2 l = lN.y > .8 ? vL.xz : lN.x > lN.z * 1.25 ? vL.zy : vL.xy; l += vL.y * .37;
        vec2 bend = vec2(vn(l * .8 + 3.), vn(l * .8 + 31.)) * 2.4 + vec2(vn(l * 3.1), vn(l * 3.1 + 9.)) * .45;
        float v1 = abs(vn((l + bend) * vec2(.62, .4)) - .5), v2 = abs(vn((l - bend) * vec2(1.5, 1.1) + 17.) - .5);
        float vein = exp(-v1 * 34.) + .45 * exp(-v2 * 46.) * smoothstep(.4, .7, vn(l * .6 + 50.));
        diffuseColor.rgb *= .5 + .75 * smoothstep(.15, .85, vn(l * .55 + bend * .6));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .012, .032), min(.82, vein * .8));
        gRough -= .2 * vein;
        seep *= .22;
      #endif
      gGlow += (uAqua + vec3(.10, .06, .05) * flame) * low * a1 * seep * 1.25 + (uRose + vec3(.10, .04, .03) * flame) * high * a2 * seep * 1.5;
      // What the storms send up through the wells and over the edge.
      gGlow += uAqua * mix(1., .35, up) * smoothstep(-1., -15., hF) * .5 * smoothstep(3.4, 2.7, length(P));
      gGlow += uRose * mix(.35, 1., up) * smoothstep(-1., -13., hC) * .5 * smoothstep(3.4, 2.7, length(P));
      gGlow += diffuseColor.rgb * (uAqua * smoothstep(-1., -18., hF) + uRose * smoothstep(-1., -16., hC)) * 1.6;
    #endif
  }`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gRough, .24, 1.);')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gMetal;')
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1);
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(gH) * R1 + dFdy(gH) * R2) + 1e-9 * normal); }`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;');
      };
      return m;
    }

    lights() {
      const THREE = this.THREE, scene = this.scene;
      // Up from the plateau comes aqua, down from the slab purple-red: whoever stands between them is lit by both.
      this.hemi = new THREE.HemisphereLight(0x6a5a78, 0x3f8ea0, 3);
      scene.add(this.hemi);
      const sun = (this.sun = new THREE.DirectionalLight(0xe9e2f2, 4.2));
      sun.position.set(SUN[0] * 60, SUN[1] * 60, SUN[2] * 60);
      sun.target.position.set(0, 4, 0);
      sun.castShadow = true;
      sun.shadow.mapSize.set(4096, 4096);
      Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 32, bottom: -32, near: 10, far: 120 });
      sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
      scene.add(sun, sun.target);
      sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
      this.glint = new THREE.PointLight(0x7fe8ff, 0, 17, 1.8);
      scene.add(this.glint);
    }

    makeEnv() {
      const THREE = this.THREE, env = new THREE.Scene(), geo = new THREE.SphereGeometry(10, 32, 24), col = [], pos = geo.attributes.position;
      const s = new THREE.Vector3(...SUN).normalize(), v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).normalize();
        const dn = Math.pow(clamp01(-v.y), 1.4), up = Math.pow(clamp01(v.y), 1.6), k = Math.pow(clamp01(v.dot(s)), 6);
        for (let c = 0; c < 3; c++) col.push(0.02 + AQUA[c] * 0.2 * dn + ROSE[c] * 0.2 * up + [0.9, 1, 1.15][c] * k * 0.9);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      this.envScene = env;
    }

    // ---- The light in the floors, worked out once ----------------------------------------------------
    // Two maps of each plate, seen from above: how much of the wash at the foot of the walls reaches a place (r),
    // and how open to the sky it is (g).
    bakeFloors() {
      const THREE = this.THREE, W = 1340, H = 1000, C = this.G.ceil, sx = SUN[0], sy = SUN[2];
      this.plan = [0, 1].map((up) => {
        const glow = new Float32Array(W * H), open = new Float32Array(W * H).fill(1);
        const list = this.arena.statics.filter((o) => o.pts && (up ? C - o.height : o.base || 0) < 50);
        for (const o of list) {
          const tall = Math.min(4, (o.height - (o.base || 0)) * M), rail = o.kind === 'kerb', reach = rail ? 20 : 26 + tall * 26, b = o.bbox;
          const lit = [];
          if (!rail) o.pts.forEach((a, i) => {
            const c = o.pts[(i + 1) % o.pts.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
            let nx = (c[1] - a[1]) / L, ny = -(c[0] - a[0]) / L;
            if (nx * ((a[0] + c[0]) / 2 - o.x) + ny * ((a[1] + c[1]) / 2 - o.y) < 0) { nx = -nx; ny = -ny; }
            const k = smooth((0.12 - (nx * sx + ny * sy)) / 0.37);
            if (k > 0.01) lit.push({ a, tx: (c[0] - a[0]) / L, ty: (c[1] - a[1]) / L, L, nx, ny, k });
          });
          const x0 = Math.max(0, Math.floor((b[0] - 130 + 1340) / 2)), x1 = Math.min(W - 1, Math.ceil((b[2] + 130 + 1340) / 2)), y0 = Math.max(0, Math.floor((b[1] - 130 + 1000) / 2)), y1 = Math.min(H - 1, Math.ceil((b[3] + 130 + 1000) / 2));
          for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
            const x = (i + 0.5) * 2 - 1340, y = (j + 0.5) * 2 - 1000, k = j * W + i;
            const d = RH.pointInPts(x, y, o.pts) ? 0 : RH.closestOnPts(x, y, o.pts)[2];
            if (d < reach * 2) open[k] *= 1 - (rail ? 0.5 : 0.72) * Math.exp((-d / reach) * 2.2);
            for (const e of lit) {
              const rx = x - e.a[0], ry = y - e.a[1], out = rx * e.nx + ry * e.ny;
              if (out < -2 || out > 130) continue;
              // The light spreads past the ends of the wall, and is thinner there.
              const al = rx * e.tx + ry * e.ty, sp = 6 + out * 0.8, f = smooth((al + sp * 0.5) / sp) * smooth((e.L - al + sp * 0.5) / sp);
              glow[k] = Math.max(glow[k], e.k * f * (0.62 * Math.exp(-Math.max(0, out) / 13) + 0.5 * Math.exp(-Math.max(0, out) / 44)));
            }
          }
        }
        const px = new Uint8Array(W * H * 4);
        for (let k = 0; k < W * H; k++) { px[k * 4] = Math.min(255, glow[k] * 235); px[k * 4 + 1] = open[k] * 255; px[k * 4 + 3] = 255; }
        const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat);
        t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
        return t;
      });
    }

    // Round the well, let into the floor: orbits, two of them off centre, and an eclipse in twenty-four parts, from the
    // whole disc to nothing but its edge. Those in g light up one by one as the match goes on. 19 m across.
    dialTexture() {
      const N = 2048, c = document.createElement('canvas');
      c.width = c.height = N;
      const g = c.getContext('2d'), S = N / 19;
      g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
      g.translate(N / 2, N / 2);
      const ring = (x, y, r, w) => { g.strokeStyle = '#f00'; g.lineWidth = w * S; g.beginPath(); g.arc(x * S, y * S, r * S, 0, TAU); g.stroke(); };
      ring(0, 0, 4.9, 0.05); ring(0, 0, 5.05, 0.016); ring(0, 0, 9.1, 0.05); ring(0, 0, 8.94, 0.016);
      ring(0.62, -0.36, 6.05, 0.018); ring(-0.62, 0.36, 6.05, 0.018);
      ring(0, 0, 7.55, 0.014);
      for (let i = 0; i < 72; i++) {
        const a = (i * TAU) / 72;
        g.strokeStyle = '#f00'; g.lineWidth = 0.016 * S;
        g.beginPath(); g.moveTo(Math.cos(a) * 8.94 * S, Math.sin(a) * 8.94 * S); g.lineTo(Math.cos(a) * (i % 3 ? 8.86 : 8.74) * S, Math.sin(a) * (i % 3 ? 8.86 : 8.74) * S); g.stroke();
      }
      for (let i = 0; i < 24; i++) {
        const a = (i * TAU) / 24 - Math.PI / 2, x = Math.cos(a) * 7.55, y = Math.sin(a) * 7.55, r = i % 6 ? 0.25 : 0.36;
        g.save();
        g.translate(x * S, y * S); g.rotate(a);
        g.beginPath(); g.arc(0, 0, r * S, 0, TAU); g.clip();
        g.fillStyle = '#0f0'; g.fillRect(-S, -S, 2 * S, 2 * S);
        g.fillStyle = '#000'; g.beginPath(); g.arc(0, (1 - (i + 1) / 24) * 2 * r * S, r * 0.97 * S, 0, TAU); g.fill();
        g.restore();
        ring(x, y, r + 0.035, 0.022);
      }
      const t = new this.THREE.CanvasTexture(c);
      t.anisotropy = 8;
      return t;
    }

    // ---- The plates ---------------------------------------------------------------------------------
    plates() {
      const THREE = this.THREE, G = this.G, C = G.ceil * M, T = G.thick * M, R = G.well * M, B = new Mason(THREE), pan = [2.7, 2.643];
      B.sheet(oct(G.low, 0), R, 0, 1, pan); B.build(this.scene, this.stoneMat({ floor: 1 }));
      B.sheet(oct(G.up, 0), R, C, -1, pan); B.build(this.scene, this.stoneMat({ floor: 2 }), true);
      for (const [S, z, k] of [[G.low, 0, -1], [G.up, C, 1]]) {
        B.skirt(oct(S, 0), Math.min(z, z + k * T), Math.max(z, z + k * T), [2.7, 3]);
        B.sheet(oct(S, 0), R, z + k * T, k, pan);
      }
      B.build(this.scene, this.stone);
      // Behind each of them, columns of basalt grown out into the storm: short at the edge, long over the middle.
      for (const [S, z, k, seed, most] of [[G.low, -T, -1, 5, 15], [G.up, C + T, 1, 9, 9]]) {
        const rand = rng(seed * 991), r = 0.98, dx = r * 1.5, dy = r * Math.sqrt(3), X = S.x * M, Y = S.y * M;
        for (let i = -Math.ceil(X / dx); i * dx <= X; i++) for (let j = -Math.ceil(Y / dy) - 1; j * dy <= Y + dy; j++) {
          const x = i * dx, y = j * dy + (i & 1 ? dy / 2 : 0), e = Math.min(X - Math.abs(x), Y - Math.abs(y), (X + Y - S.cut * M - Math.abs(x) - Math.abs(y)) * 0.707) - r - 0.25, a = rand(), b = rand();
          if (e < 0 || Math.hypot(x, y) < R + r * 0.8) continue;
          const wave = 0.5 + 0.5 * Math.sin(x * 0.31 + seed) * Math.cos(y * 0.37 - seed), deep = 0.5 + most * Math.pow(Math.min(1, e / (Math.min(X, Y) * 0.8)), 1.25) * (0.35 + 0.65 * wave) + a * a * 2.4 + (k > 0 && b > 0.9 ? 5 * a : 0), far = Math.hypot(x, y);
          B.prism(x, y, r, 0, z, z + k * (far < R + 2.6 ? Math.max(deep, (k < 0 ? 15 : 9) + a * 2) : deep), a);
        }
      }
      B.build(this.scene, this.stone, false);
    }

    lamp(col, k) {
      const m = new this.THREE.MeshBasicMaterial({ color: new this.THREE.Color().setRGB(col[0] * k, col[1] * k, col[2] * k, this.THREE.LinearSRGBColorSpace) });
      m.userData.col = col;
      return m;
    }
    dim(m, k) { const c = m.userData.col; m.color.setRGB(c[0] * k + 0.02 * k, c[1] * k + 0.02 * k, c[2] * k + 0.02 * k, this.THREE.LinearSRGBColorSpace); }

    // ---- The walls ------------------------------------------------------------------------------------
    walls() {
      const B = new Mason(this.THREE), C = this.G.ceil;
      for (const o of this.arena.statics) {
        if (!o.w) continue;
        const z0 = (o.base || 0) * M, z1 = o.height * M, low = !(o.base > 0), high = o.height >= C;
        const carve = low && high ? 'meet' : high ? 'down' : 'up', rail = o.kind === 'kerb';
        // The slot wall is stacked: its two posts butt between the sill and the beam.
        const butt = o.label === 'slot' && o.kind === 'fin' ? 4 : 0;
        B.block(o.x, o.y, o.w - butt, o.h - butt, o.a || 0, z0, z1 - (butt ? 0.02 : 0), rail ? 0.03 : 0.045, high && !low, 1.95, butt || o.label === 'well' ? null : carve);
      }
      B.build(this.scene, this.stone);
    }

    // ---- The wells -------------------------------------------------------------------------------------
    // Both holes go on through the columns behind the plate, with the light of the storm coming in at the far end.
    wells() {
      const G = this.G, C = G.ceil * M, R = G.well * M, B = new Mason(this.THREE), T = G.thick * M;
      B.shaft(R, -T - 15, 0, [R * TAU / 12, 1.65]); B.shaft(R, C, C + T + 9, [R * TAU / 12, 1.65]);
      B.build(this.scene, this.stone);
    }

    // ---- What falls -------------------------------------------------------------------------------------
    looseWalls() {
      const THREE = this.THREE, B = new Mason(THREE);
      this.falling = this.G.loose.map((o) => {
        const g = new THREE.Group(), a = o.a || 0, T = o.tall * M;
        B.block(0, 0, o.w, o.h, a, 0, T, 0.05, false, 1.95, 'eye');
        B.build(g, this.pale);
        g.position.set(o.x * M, 0, o.y * M);
        this.scene.add(g);
        return { g, z: 0 };
      });
    }

    // The two lifts: rain that falls the wrong way, onto a ring of wet stone at the other end.
    lifts() {
      const THREE = this.THREE, C = this.G.ceil * M;
      this.shafts = this.G.columns.map((c, ci) => {
        const r = c.r * M, U = { uT: this.U.uT, uUp: { value: 1 }, uCol: { value: new THREE.Vector3() }, uH: { value: C } };
        const rand = rng(31 + ci), n = 620, pos = new Float32Array(n * 12), end = new Float32Array(n * 12), ix = [];
        for (let i = 0; i < n; i++) {
          const a = rand() * TAU, d = r * Math.sqrt(0.12 + 0.86 * rand()), y = rand() * C, sp = 4 + 3 * rand(), len = 0.5 + 1.5 * rand(), wd = 0.0035 + 0.004 * rand();
          for (let k = 0; k < 4; k++) { pos.set([Math.cos(a) * d, y, Math.sin(a) * d], (i * 4 + k) * 3); end.set([(k & 1 ? 1 : -1) * wd, k < 2 ? 0 : len, sp], (i * 4 + k) * 3); }
          ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('end', new THREE.BufferAttribute(end, 3)); g.setIndex(ix);
        const rain = new THREE.Mesh(g, new THREE.ShaderMaterial({
          uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
          vertexShader: `attribute vec3 end; uniform float uT, uUp, uH; varying vec3 vS;
            void main(){ vec3 q = position; float k = uUp * 2. - 1.; q.y = mod(q.y + k * uT * end.z, uH); float y = clamp(q.y - k * end.y, 0., uH);
              vec4 w = modelMatrix * vec4(q.x, y, q.z, 1.); vec3 to = cameraPosition - w.xyz; vec3 side = normalize(cross(vec3(0., 1., 0.), to));
              float d = length(to); w.xyz += side * end.x * max(1., d * .09);
              vS = vec3(1. - end.y / 2. * step(.001, end.y), smoothstep(0., 1.5, q.y) * smoothstep(uH, uH - 1.5, q.y) / max(1., d * .06), (uUp > .5 ? q.y : uH - q.y) / uH);
              gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: `uniform vec3 uCol; varying vec3 vS; void main(){ gl_FragColor = vec4((uCol * 1.25 + .05) * vS.x * vS.x * vS.y * (.35 + .75 * vS.z), 1.);
            #include <colorspace_fragment>
          }`,
        }));
        rain.position.set(c.x * M, 0, c.y * M); rain.frustumCulled = false; rain.renderOrder = 3;
        this.scene.add(rain);
        // Where it lands, and where it comes from: water standing on the stone, struck by drops.
        const pool = new THREE.ShaderMaterial({
          uniforms: Object.assign({}, U), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide,
          vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: `uniform float uT; uniform vec3 uCol; varying vec2 vU; ${NOISE}
            void main(){ float r = length(vU); if (r > 1.) discard; float g = 0.;
              for (int i = 0; i < 6; i++) { float fi = float(i), t = uT * .9 + fi * .37, k = floor(t); vec2 c = (vec2(h21(vec2(k, fi)), h21(vec2(fi + 9., k))) - .5) * 1.3;
                float d = length(vU - c), a = fract(t); g += smoothstep(.05, .0, abs(d - a * .5)) * (1. - a) * (1. - a); }
              gl_FragColor = vec4(uCol * (.10 + .22 * smoothstep(.5, 1., r) + .8 * g) + .05 * g, .8);
              #include <colorspace_fragment>
            }`,
        });
        for (const z of [0.004, C - 0.004]) {
          const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), pool);
          m.rotation.x = -Math.PI / 2; m.position.set(c.x * M, z, c.y * M); m.renderOrder = 1;
          this.scene.add(m);
        }
        return { U };
      });
    }

    // ---- The bob ----------------------------------------------------------------------------------------
    // Two points on one waist, each a cage of black iron blades round something that glows: the point it falls to is
    // drawn out long, the other sits short under its line.
    makeBob() {
      const THREE = this.THREE, B = RH.gravity.BOB, r = B.r * M, h = B.half * M, g = (this.bobRoot = new THREE.Group());
      const iron = new THREE.MeshStandardMaterial({ color: 0x3a363f, metalness: 0.85, roughness: 0.38 });
      this.bobLamp = this.lamp(AQUA, 3);
      // Half the outline of one point: radius, height.
      const O = [[0.045, 1], [0.06, 0.9], [0.13, 0.72], [0.28, 0.52], [0.52, 0.34], [0.8, 0.2], [0.98, 0.1], [1, 0]], I = [[0.8, 0], [0.76, 0.1], [0.58, 0.2], [0.36, 0.33], [0.17, 0.5], [0.05, 0.7]];
      const sh = new THREE.Shape(); O.concat(I).forEach(([q, z], i) => (i ? sh.lineTo(q * r, z * h) : sh.moveTo(q * r, z * h)));
      const blade = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 }).translate(0, 0, -0.015);
      const heart = new THREE.LatheGeometry([[0, 0.78], [0.02, 0.7], [0.07, 0.5], [0.17, 0.34], [0.3, 0.2], [0.4, 0.08], [0.42, 0]].map(([q, z]) => new THREE.Vector2(q * r, z * h)), 24);
      this.tips = [1, -1].map((k) => {
        const m = new THREE.Group();
        for (let i = 0; i < 12; i++) { const f = new THREE.Mesh(blade, iron); f.rotation.y = (i * TAU) / 12; f.castShadow = true; m.add(f); }
        const e = new THREE.Mesh(heart, this.bobLamp), c = new THREE.Mesh(new THREE.TorusGeometry(0.3 * r, 0.014, 8, 48).rotateX(Math.PI / 2), iron);
        c.position.y = 0.5 * h; m.add(e, c);
        if (k < 0) m.rotation.x = Math.PI;
        g.add(m);
        return m;
      });
      const waist = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.05, 12, 96).rotateX(Math.PI / 2), iron);
      waist.castShadow = true;
      g.add(waist);
      this.scene.add(g);
      const wire = new THREE.MeshStandardMaterial({ color: 0x8b939b, metalness: 0.8, roughness: 0.35, emissive: 0x0d1216 });
      this.wires = [1, -1].map((k) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 6, 1, true).translate(0, 0.5, 0), wire); if (k < 0) m.userData.down = true; m.frustumCulled = false; this.scene.add(m); return m; });
    }

    // The split seen in the air: a thin curtain between the half that falls down and the half that falls up.
    veil() {
      const THREE = this.THREE, C = this.G.ceil * M;
      this.curtain = new THREE.Mesh(new THREE.PlaneGeometry(56, C, 1, 1).translate(0, C / 2, 0), new THREE.ShaderMaterial({
        uniforms: { uT: this.U.uT, uK: { value: 0 }, uAqua: this.U.uAqua, uRose: this.U.uRose, uH: { value: C } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
        vertexShader: 'varying vec3 vP; varying vec3 vW2; void main(){ vP = position; vW2 = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: `uniform float uT, uK, uH; uniform vec3 uAqua, uRose; varying vec3 vP, vW2; ${NOISE}
          void main(){ float h = vP.y / uH, n = vn(vec2(vP.x * 3.2, vP.y * .12 + uT * .25)) * vn(vec2(vP.x * 11., vP.y * .3 - uT * .4));
            // Out of the way of whoever stands in it.
            float near = smoothstep(.4, 3., length(cameraPosition - vW2));
            vec3 c = uAqua * pow(1. - h, 3.) + uRose * pow(h, 3.);
            gl_FragColor = vec4(c * uK * near * (.1 + .5 * n) * smoothstep(28., 20., abs(vP.x)), 1.);
            #include <colorspace_fragment>
          }`,
      }));
      this.curtain.renderOrder = 4; this.curtain.visible = false;
      this.scene.add(this.curtain);
    }

    // ---- Outside ------------------------------------------------------------------------------------------
    sky() {
      const THREE = this.THREE, rand = rng(77), sun = new THREE.Vector3(...SUN).normalize();
      // Stars as they are: a few bright, most of them barely there, thicker along one band. No twinkle, there is no air.
      const n = 1500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), v = new THREE.Vector3(), pole = new THREE.Vector3(0.5, 0.35, -0.79).normalize();
      for (let i = 0; i < n; i++) {
        do {
          v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
        } while (v.lengthSq() > 1 || v.lengthSq() < 0.01 || (v.normalize(), rand() > 0.24 + 0.76 * Math.exp(-Math.pow(v.dot(pole) * 4.2, 2))));
        pos.set([v.x * 360, v.y * 360, v.z * 360], i * 3);
        const mag = Math.pow(rand(), 7), warm = rand(), b = 0.07 + 0.6 * mag;
        col.set([b * (warm > 0.8 ? 1 : 0.84), b * 0.9, b * (warm > 0.8 ? 0.76 : 1)], i * 3);
        size[i] = 1.1 + 1.7 * mag;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
      this.uPix = { value: 1 };
      const stars = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: { uPix: this.uPix }, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, fog: false,
        vertexShader: 'attribute vec3 color; attribute float size; varying vec3 vC; uniform float uPix; void main(){ vC = color; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p; gl_PointSize = size * uPix; }',
        fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vC * smoothstep(.5, .15, d), 1.);\n#include <colorspace_fragment>\n}',
      }));
      stars.frustumCulled = false; stars.renderOrder = -10;
      this.scene.add(stars);

      // Behind them no plain black: the last of the light of both storms, in long veils.
      const dome = new THREE.Mesh(new THREE.SphereGeometry(388, 48, 32), new THREE.ShaderMaterial({
        uniforms: { uAqua: this.U.uAqua, uRose: this.U.uRose, uSky: this.uSky }, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p; }',
        fragmentShader: `uniform vec3 uAqua, uRose; uniform vec4 uSky; varying vec3 vD; ${NOISE}
          void main(){ vec3 d = normalize(vD); float s = max(0., dot(d, normalize(vec3(${SUN.join()}))));
            vec2 q = d.xz / (abs(d.y) + .55) ; float v = fbm(q * 2.2 + vec2(d.y * 5., 1.)), w = fbm(q * 4.4 + v * 2.2 + 9.);
            vec3 c = vec3(.0062, .0048, .0118) * (.3 + 2.8 * v * v);
            c += uRose * .075 * uSky.x * smoothstep(.02, .75, d.y) * w * w * 2. + uAqua * .06 * uSky.y * smoothstep(.12, -.4, d.y) * w * w * 2.;
            c += vec3(.055, .032, .058) * pow(s, 9.) * (.2 + 1.2 * w) * uSky.z + vec3(.13, .09, .13) * pow(s, 90.) * uSky.z * .4;
            c += (h21(gl_FragCoord.xy) - .5) * .0016;
            gl_FragColor = vec4(max(c, 0.), 1.);
            #include <colorspace_fragment>
          }`,
      }));
      dome.renderOrder = -12; dome.frustumCulled = false;
      this.scene.add(dome);
    }

    // The two storms, one far below and one far above, turning slowly the same way round, and the mountains that stand
    // in them: one range rooted in each, points towards one another.
    storms() {
      const THREE = this.THREE, sunAt = Math.atan2(SUN[2], SUN[0]);
      const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
      const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = smooth(x - i), g = smooth(y - j); return (h2(i, j) * (1 - f) + h2(i + 1, j) * f) * (1 - g) + (h2(i, j + 1) * (1 - f) + h2(i + 1, j + 1) * f) * g; };
      const ridge = (x, y) => { let s = 0, a = 0.5, w = 1; for (let i = 0; i < 6; i++) { let v = 1 - Math.abs(vn(x, y) * 2 - 1); v = v * v * w; w = clamp01(v * 1.9); s += v * a; a *= 0.5; const t = x * 1.7 + y * 1.1 + 5.2; y = y * 1.7 - x * 1.1 + 1.3; x = t; } return s; };
      this.storm = [-1, 1].map((k) => {
        const U = { uT: this.U.uT, uCol: k < 0 ? this.U.uAqua : this.U.uRose, uAwake: { value: 1 }, uK: { value: k }, uSun: { value: new THREE.Vector3(...SUN).normalize() }, uSky: this.uSky };
        const base = (r) => (k < 0 ? -60 - 26 * Math.exp(-r / 34) : 92 + 0.4 * r + 30 * Math.exp(-r / 40));
        // The cloud.
        const cg = new THREE.RingGeometry(0.5, 385, 128, 40), cp = cg.attributes.position;
        for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), q = Math.hypot(x, y), r = (q * q) / 385; cp.setXYZ(i, (x / q) * r, base(r), (y / q) * r); }
        const cloud = new THREE.Mesh(cg, new THREE.ShaderMaterial({
          uniforms: U, side: THREE.DoubleSide, fog: false,
          vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `uniform float uT, uAwake, uK; uniform vec3 uCol; uniform vec4 uSky; varying vec3 vW; ${NOISE}
            void main(){ float r = length(vW.xz), a = 2.35 * log(r + 9.) - uT * .035; mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));
              vec2 q = R * vW.xz * mix(.05, .016, smoothstep(20., 160., r));
              float w = fbm(q * 1.4 + uT * .012), n = fbm(q * vec2(2.4, 2.4) + w * 2.6), arm = .5 + .5 * sin(atan(q.y, q.x) * 2. + n * 5.);
              float body = smoothstep(.25, .85, n), vein = pow(1. - abs(n * 2. - 1.), 9.) * smoothstep(.3, .6, w);
              float core = exp(-r / 26.), reach = exp(-r / 120.);
              vec3 c = vec3(.006, .005, .011) + vec3(.03, .028, .045) * body * (.3 + .7 * arm) * reach;
              c += uCol * uAwake * ((.5 * body * body * (.35 + .65 * arm) + .55 * vein) * reach * .5 + core * (.25 + .5 * n));
              c += vec3(.8, .8, .9) * core * core * .16 * uAwake * n;
              c = mix(c, vec3(.0085, .0065, .014) + uCol * .02 * uAwake, smoothstep(170., 370., r));
              c += (h21(gl_FragCoord.xy) - .5) * .002;
              gl_FragColor = vec4(max(c, 0.), 1.);
              #include <colorspace_fragment>
            }`,
        }));
        cloud.renderOrder = -8;
        // The mountains.
        const A = 420, Rn = 64, pos = new Float32Array((A + 1) * Rn * 3), hh = new Float32Array((A + 1) * Rn), ix = [], off = k < 0 ? 0 : 41.7;
        for (let j = 0; j < Rn; j++) for (let i = 0; i <= A; i++) {
          const a = ((i % A) / A) * TAU, r = 84 + 280 * Math.pow(j / (Rn - 1), 1.25), x = Math.cos(a) * r, z = Math.sin(a) * r;
          // Low before the eclipse, so that it stands free.
          let da = Math.abs(((a - sunAt) % TAU + TAU * 1.5) % TAU - Math.PI); da = smooth((da - 0.2) / 0.6);
          const env = smooth((r - 84) / 90) * (0.55 + 0.45 * vn(Math.cos(a) * 2.3 + off, Math.sin(a) * 2.3 + 8)) * (k < 0 ? 0.55 + 0.45 * da : 0.12 + 0.88 * da);
          const h = Math.pow(ridge(x * 0.0135 + off, z * 0.0135 + 3), 1.75) * (k < 0 ? 175 : 205) * env - 7, n = j * (A + 1) + i;
          pos.set([x, base(r) - k * h, z], n * 3); hh[n] = h;
          if (j && i) ix.push(n, n - 1, n - A - 1, n - 1, n - A - 2, n - A - 1);
        }
        const mg = new THREE.BufferGeometry();
        mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); mg.setAttribute('hh', new THREE.BufferAttribute(hh, 1)); mg.setIndex(ix); mg.computeVertexNormals();
        const peaks = new THREE.Mesh(mg, new THREE.ShaderMaterial({
          uniforms: U, side: THREE.DoubleSide, fog: false,
          vertexShader: 'attribute float hh; varying vec3 vW, vN2; varying float vH; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN2 = normal; vH = hh; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `uniform float uT, uAwake, uK; uniform vec3 uCol, uSun; uniform vec4 uSky; varying vec3 vW, vN2; varying float vH; ${NOISE}
            void main(){ vec3 to = normalize(cameraPosition - vW), n = normalize(vN2); n *= sign(dot(n, vec3(0., -uK, 0.)));
              vec2 p = vec2(atan(vW.z, vW.x) * 60., vW.y * .35); n = normalize(n + (vec3(vn(p), vn(p + 7.), vn(p + 13.)) - .5) * .5 + (vec3(vn(p * 3.1), vn(p * 3.1 + 7.), vn(p * 3.1 + 13.)) - .5) * .22);
              float r = length(vW.xz), sun = max(0., dot(n, uSun)), rim = pow(1. - max(0., dot(n, to)), 3.);
              vec3 c = vec3(.009, .008, .013);
              c += vec3(.34, .29, .35) * sun * uSky.z * .13 + vec3(.2, .16, .22) * rim * .10 * uSky.z;
              // The storm lights them from the root.
              c += uCol * uAwake * exp(-max(vH, 0.) / 24.) * (.05 + .2 * max(0., dot(n, normalize(vec3(-vW.x, uK * 60., -vW.z)))));
              vec3 haze = vec3(.009, .007, .015) + uCol * .022 * uAwake;
              c = mix(c, haze, smoothstep(110., 400., r) * .75);
              c = mix(c, haze + uCol * .03 * uAwake, smoothstep(14., -4., vH + 6. * vn(p * .7 + uT * .02)));
              c += (h21(gl_FragCoord.xy) - .5) * .002;
              gl_FragColor = vec4(max(c, 0.), 1.);
              #include <colorspace_fragment>
            }`,
        }));
        peaks.renderOrder = -7;
        for (const m of [cloud, peaks]) { m.frustumCulled = false; this.scene.add(m); }
        return U;
      });
    }

    // The eclipse: a pale sun, and what is moving in front of it. Both storms drink from it.
    eclipse() {
      const THREE = this.THREE, d = new THREE.Vector3(...SUN).normalize(), R = 25;
      this.eclU = { uOff: { value: 1 }, uTotal: { value: 0 }, uT: this.U.uT, uAqua: this.U.uAqua, uRose: this.U.uRose, uSky: this.uSky };
      const m = new THREE.Mesh(new THREE.PlaneGeometry(R * 12, R * 12), new THREE.ShaderMaterial({
        uniforms: this.eclU, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: 'varying vec2 vP; void main(){ vP = (uv - .5) * 12.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uOff, uTotal, uT; uniform vec3 uAqua, uRose; uniform vec4 uSky; varying vec2 vP; ${NOISE}
          void main(){ float r = length(vP), aw = fwidth(r) * 1.2; vec2 mc = vP - normalize(vec2(.8, .6)) * uOff; float rm = length(mc);
            float sun = smoothstep(1. + aw, 1. - aw, r), dark = smoothstep(1.025 + aw, 1.025 - aw, rm), a = atan(vP.y, vP.x);
            vec2 u = vP / max(r, .001);
            // The corona: brushed outward, longest where the storms pull.
            float hair = fbm(u * 3.1 + vec2(r * .22, uT * .012)) * .65 + fbm(u * 9. + vec2(r * .35, 4.)) * .35, pull = .55 + .45 * abs(u.y);
            float o = max(r - .98, 0.), cor = exp(-o * mix(6., 2.9, uTotal) / (.25 + 3.4 * hair * hair * hair * 2.)) * pull;
            vec3 c = vec3(.93, .86, .92) * cor * mix(.3, .62, uTotal) * step(.98, r);
            c += (vP.y > 0. ? uRose : uAqua) * exp(-o * .85) * smoothstep(.1, .9, abs(u.y)) * (.05 + 1.5 * hair * hair * hair) * mix(.25, .8, uTotal);
            c += uRose * 1.7 * exp(-abs(r - 1.02) * 26.) * uTotal;
            // What is left of the sun, and its glare.
            float left = sun * (1. - dark); c = mix(c, vec3(0.), dark);
            c += vec3(1.25, 1.12, 1.1) * left * (.82 + .18 * sqrt(max(0., 1. - r * r)));
            vec2 bead = vP + normalize(vec2(.8, .6)) * 1.; float gl = smoothstep(.0, .12, uOff);
            c += vec3(.9, .78, .85) * gl * (.26 * exp(-length(bead) * 2.6) + .1 * exp(-length(bead) * .9));
            c *= smoothstep(6., 3.4, r) ; c += (h21(gl_FragCoord.xy) - .5) * .0008 * step(r, 5.);
            gl_FragColor = vec4(max(c, 0.), max(sun, dark * smoothstep(3., 1., r)));
            #include <colorspace_fragment>
          }`,
      }));
      m.position.copy(d).multiplyScalar(330); m.lookAt(0, 6, 0); m.renderOrder = -9; m.frustumCulled = false;
      this.scene.add(m);
    }

    // Fine dust in the air between the plates. It falls the way everything falls, as fast as the pull is strong.
    dust() {
      const THREE = this.THREE, C = this.G.ceil * M, rand = rng(5), n = 900, pos = new Float32Array(n * 3), sd = new Float32Array(n);
      for (let i = 0; i < n; i++) { pos.set([(rand() - 0.5) * 50, rand() * C, (rand() - 0.5) * 34], i * 3); sd[i] = rand(); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sd', new THREE.BufferAttribute(sd, 1));
      this.dustU = { uFall: { value: new THREE.Vector2() }, uTurned: this.U.uTurned, uHand: this.U.uHand, uH: { value: C }, uScale: { value: 500 }, uAqua: this.U.uAqua, uRose: this.U.uRose, uLift: this.U.uLift };
      const p = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: this.dustU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        vertexShader: `attribute float sd; varying vec3 vC; uniform vec2 uFall; uniform float uTurned, uH, uScale; uniform vec3 uHand, uAqua, uRose, uLift[2];
          void main(){ vec3 q = position; float up = mix(step(.5, uTurned), step(0., dot(q.xz, uHand.xy)), step(.5, uHand.z));
            for (int i = 0; i < 2; i++) if (length(q.xz - uLift[i].xy) < uLift[i].z) up = 1. - up;
            q.y = mod(q.y + mix(-uFall.x, uFall.x, up) * (.4 + sd), uH);
            float fade = smoothstep(0., 1.4, q.y) * smoothstep(uH, uH - 1.4, q.y);
            vC = (mix(uAqua, uRose, up) * .7 + .25) * fade * (.2 + .5 * sd);
            vec4 v = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((.008 + .014 * sd) * uScale / -v.z, 1., 5.); }`,
        fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vC * smoothstep(.5, .0, d), 1.);\n#include <colorspace_fragment>\n}',
      }));
      p.frustumCulled = false;
      this.scene.add(p);
    }

    pointScale(s, px) { this.dustU.uScale.value = s; this.uPix.value = px || 1; }

    // ---- Every frame --------------------------------------------------------------------------------------
    // Returns whether something that casts a shadow has moved.
    sync(game, time) {
      const g = RH.gravity, U = this.U, t = game.time, off = !!game.noGravity, s = g.state(t, off), dt = this.last < 0 ? 0 : Math.max(0, Math.min(0.1, time - this.last));
      this.last = time;
      const k = this.k || (this.k = { up: s.up ? 1 : 0, hand: s.split ? 1 : 0, alarm: 0, charge: 0, tell: 0, light: 1 });
      const ease = (key, to, rate) => { k[key] += (to - k[key]) * (1 - Math.exp(-dt * rate)); };
      const w = s.warn;
      ease('up', s.up ? 1 : 0, 6); ease('hand', s.split ? 1 : 0, 3);
      // The open floor cries out from the warning until it is over; in the split only the half that has turned, a little.
      ease('alarm', w && w.kind === 'turn' && w.up ? 0.35 + 0.65 * w.k : w && w.kind === 'split' ? w.k * 0.8 : s.up ? 0.9 : s.split ? 0.55 : 0, 5);
      ease('charge', w && w.kind === 'drop' ? 0.3 + 0.7 * w.k : 0, 7);
      const tell = w && w.kind === 'lean' ? { x: w.x, y: w.y, k: w.k } : s.lean;
      if (tell) U.uTell.value.set(tell.x, tell.y, 0);
      ease('tell', tell ? (s.lean ? 1 : tell.k) : 0, 6);
      U.uTell.value.z = k.tell;
      U.uT.value = t; U.uTurned.value = k.up; U.uAlarm.value = k.alarm; U.uCharge.value = k.charge;
      if (s.split) U.uHand.value.set(s.split.nx, s.split.ny, k.hand);
      else if (w && w.kind === 'split') U.uHand.value.set(w.x, w.y, 0.35 * w.k);
      else U.uHand.value.z = k.hand;
      if (s.lean) U.uLean.value.set(s.lean.x, s.lean.y, s.lean.k); else U.uLean.value.z = 0;
      let slam = 9;
      if (!off) for (const T of g.DROP.at) if (t >= T) slam = t - T;
      U.uSlam.value = slam;
      U.uProg.value = off ? 0 : g.heat(t);
      this.dustU.uFall.value.x += dt * s.g * (s.slam ? 2.4 : 0.9);

      // The room takes the colour of the plate that is down.
      const H = this.hemi, half = k.hand * 0.5, u = k.up * (1 - k.hand) + half;
      H.color.setRGB(0.09 + 0.12 * u, 0.09, 0.13 + 0.03 * u, this.THREE.LinearSRGBColorSpace);
      H.groundColor.setRGB(0.06 + 0.01 * u, 0.13 - 0.06 * u, 0.165 - 0.06 * u, this.THREE.LinearSRGBColorSpace);
      // The storm things are falling to wakes. The sun goes: covered by the time it all turns over for the first time.
      this.storm[0].uAwake.value = 0.45 + 0.75 * (1 - u); this.storm[1].uAwake.value = 0.45 + 0.75 * u;
      const cover = off ? 0.25 : smooth(t / g.TURN.at[0][0]), gone = off ? 0 : smooth((t - g.TURN.at[0][0] + 9) / 9), back = off ? 0 : smooth((t - g.STARTS[3]) / 12);
      this.eclU.uOff.value = 1.5 * (1 - cover) + 0.13 * back; this.eclU.uTotal.value = gone * (1 - 0.35 * back);
      const sunLeft = 1 - 0.3 * cover - 0.36 * gone + 0.14 * back;
      this.uSky.value.set(0.6 + 0.9 * u, 0.6 + 0.9 * (1 - u), sunLeft, 0);
      this.sun.intensity = 4.4 * (0.05 + 0.95 * sunLeft);
      U.uBreath.value = 1 + Math.min(1.2, k.charge + k.tell + (w ? w.k : 0));
      for (const f of this.shafts) {
        const down = s.up; // a lift goes the other way
        f.U.uUp.value = down ? 0 : 1;
        f.U.uCol.value.set(...(down ? AQUA : ROSE));
      }
      if (s.split) this.shafts.forEach((f, i) => { const c = this.G.columns[i], up = c.x * s.split.nx + c.y * s.split.ny > 0; f.U.uUp.value = up ? 0 : 1; f.U.uCol.value.set(...(up ? AQUA : ROSE)); });

      // The bob on its line.
      const b = g.bob(t, off), q = Math.max(0, Math.min(1, (b.z - g.BOB.low) / (g.BOB.high - g.BOB.low))), y = b.z * M, h = g.BOB.half * M;
      const R = this.bobRoot;
      R.position.set(b.x * M, y, b.y * M);
      const e = smooth(q), split = s.split ? 1 : 0;
      this.tips[0].scale.y = 0.42 + 0.58 * (split ? 1 : e); this.tips[1].scale.y = 0.42 + 0.58 * (split ? 1 : 1 - e);
      R.rotation.y = s.split ? -s.split.a : 0;
      // The line leans with it, from where it is made fast far above (or below).
      const top = split || e < 0.5, bot = split || e >= 0.5;
      this.wires.forEach((m, i) => {
        m.visible = i === 0 ? top : bot;
        if (!m.visible) return;
        const k2 = i === 0 ? 1 : -1, y0 = y + k2 * h * this.tips[i].scale.y, y1 = k2 > 0 ? 60 : -48;
        m.position.set(b.x * M, y0, b.y * M);
        const dx = -b.x * M, dz = -b.y * M, dy = y1 - y0, len = Math.hypot(dx, dy, dz);
        m.scale.set(1, len, 1);
        m.quaternion.setFromUnitVectors(this.Y || (this.Y = new this.THREE.Vector3(0, 1, 0)), (this.V || (this.V = new this.THREE.Vector3())).set(dx / len, dy / len, dz / len));
      });
      const hot = 1.4 + 3.5 * Math.max(k.charge, k.tell, w ? w.k : 0) + (slam < 0.5 ? 5 * (1 - slam * 2) : 0), mix = split ? 0.5 + 0.5 * Math.sin(time * 1.3) : w && w.kind === 'turn' ? (w.up ? w.k : 1 - w.k) : e;
      const c = [0, 1, 2].map((i) => AQUA[i] * (1 - mix) + ROSE[i] * mix);
      this.bobLamp.color.setRGB(c[0] * hot + 0.05, c[1] * hot + 0.05, c[2] * hot + 0.05, this.THREE.LinearSRGBColorSpace);
      this.glint.position.set(b.x * M, y, b.y * M);
      this.glint.color.setRGB(c[0], c[1], c[2], this.THREE.LinearSRGBColorSpace);
      this.glint.intensity = 14 + 16 * hot;

      const cu = this.curtain;
      cu.visible = k.hand > 0.01 && !!s.split;
      if (cu.visible) { cu.material.uniforms.uK.value = k.hand; cu.rotation.y = -s.split.a + Math.PI / 2; }

      let moved = !this.bobAt || Math.abs(this.bobAt[0] - b.x) + Math.abs(this.bobAt[1] - b.y) + Math.abs(this.bobAt[2] - b.z) > 0.5;
      if (moved) this.bobAt = [b.x, b.y, b.z];
      this.falling.forEach((f, i) => {
        const z = g.looseAt(this.G, i, t, off).z * M;
        if (Math.abs(z - f.z) > 0.002) { f.z = z; f.g.position.y = z; moved = true; }
      });
      return moved;
    }

    dispose() {
      this.scene.traverse((o) => { if (o.isMesh || o.isPoints) o.geometry.dispose(); });
      for (const t of this.plan) t.dispose();
      this.dial.dispose();
    }
  }

  RH.PlumbWorld = PlumbWorld;
})(globalThis.RH = globalThis.RH || {});
