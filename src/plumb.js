// Plumb: two plates of pale stone, one lying and one hanging face down over it, high up in an evening sky. Nothing on
// them but what matters in a fight: plain walls with a line of light along the foot, on the side things are falling to
// (aqua for the plateau, rose for the slab, so a glance at any wall says which way is down), warm ochre for the walls
// that are loose, and a clear column of light for each lift. The sun is slowly covered as the match goes on.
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
    // cel: -1 for an edge taken off, else 0.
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
    block(x, y, w, h, a, z0, z1, b, hang, tall) {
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
        this.face(q.map(([t, z]) => P(t, dep, z)), dir(nx, ny, 0), q.map(([t, z]) => [t + len, up(z)]), pan);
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
      this.exposure = 1.0;
      this.gunKey = 0.5;
      scene.background = new THREE.Color(0x4a4258);
      scene.fog = new THREE.FogExp2(0x8d7480, 0.0036);
      scene.userData.smokeLight = 0.9;
      scene.userData.fxLight = 0.55;
      // The colour of up, the colour of down, how much sun is left.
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
      this.clouds();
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
        uBreath: { value: 0 },                 // the light along the walls swells with it when something is coming
        uProg: { value: 0 },                   // how much of the dial is lit
        uSafe: S(G.up), uEdge: S(G.low),
        uLift: { value: G.columns.map((c) => new THREE.Vector3(c.x * M, c.y * M, c.r * M)) },
      };
    }

    // One stone for everything: pale and smooth, with hardly a mark on it. The loose walls are ochre.
    stoneMat(o) {
      const THREE = this.THREE, U = this.U, floor = o.floor;
      const m = new THREE.MeshStandardMaterial({ color: o.pale ? 0xc98d4e : floor ? 0x6f6d74 : 0x9b9591, roughness: o.pale ? 0.8 : floor ? 0.86 : 0.78, metalness: 0 });
      m.userData.detailed = true; // it has a surface of its own already (RH.art.detail)
      const own = floor ? { tPlan: { value: this.plan[floor - 1] }, tDial: { value: this.dial } } : {};
      m.defines = Object.assign({ PLUMB: 1 }, floor ? { PLATE: floor } : {}, o.pale ? { PALE: 1 } : {});
      m.customProgramCacheKey = () => 'plumb' + (floor || 0) + (o.pale ? 'p' : '');
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U, own);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cel; varying vec2 vCel; varying vec3 vW, vWN, vL;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvCel = cel; vL = transformed; vW = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
  varying vec2 vCel; varying vec3 vW, vWN, vL;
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
    diffuseColor.rgb *= .92 + .16 * cloud + near * .07 * (fine - .5);
    gH = 0.; gMetal = 0.; gRough = .1 * (fine - .5) * near; gGlow = vec3(0.);
    vec2 P = vW.xz;
    float up = upAt(P), low = mix(1., .1, up), high = mix(.16, 1.1, up), hF = vW.y, hC = uCeil - vW.y;
    #ifdef PLATE
      vec4 plan = texture2D(tPlan, vec2(P.x / 67. + .5, P.y / 50. + .5));
      vec3 mine = PLATE == 1 ? uAqua : uRose;
      float amt = PLATE == 1 ? low : high, r = length(P);
      // Great square slabs with a thread of a joint between them.
      vec2 sl = abs(fract(P / 4.2 + .5) - .5) * 4.2; float px = (length(dFdx(P)) + length(dFdy(P))) * .7;
      float joint = max(ink(sl.x, .008, px), ink(sl.y, .008, px)), id = h21(floor(P / 4.2 + .5) + 5.);
      diffuseColor.rgb *= (.96 + .08 * id) * mix(.72, 1., plan.g) * (1. - .28 * joint);
      gH += near * .0006 * fine;
      gGlow += mine * amt * plan.r * plan.r * .3;
      // Let into it in pale metal: the clock round the well, the line under the edge of the slab.
      float inlay = 0., lamp = 0.;
      if (r < 9.4) {
        vec4 dl = texture2D(tDial, vec2(P.x, PLATE == 1 ? -P.y : P.y) / 19. + .5);
        float a01 = fract(atan(P.x, PLATE == 1 ? -P.y : P.y) / 6.28319 + 1. + .5 / 24.);
        inlay = dl.r;
        diffuseColor.rgb *= 1. - .45 * dl.g;
        lamp += dl.g * mix(.05, 1.15, step(floor(a01 * 24.) / 24., uProg - .001));
        // The bob leans: the clock lights up on that side.
        float side = r > .5 ? max(0., dot(P / r, uTell.xy)) : 0.;
        lamp += max(dl.r, dl.g) * uTell.z * pow(side, 10.) * 5.;
      }
      #if PLATE == 1
        float sd = octa(P, uSafe), safe = inkLine(sd, .022);
        inlay = max(inlay, safe);
        lamp += safe * uAlarm * 1.6;
        // About to fall into the sky: the open floor fills with the colour of up, running for shelter.
        float open = smoothstep(.0, .05, sd), dread = uAlarm * open * mix(1., smoothstep(-.3, .3, dot(P, uHand.xy)), uHand.z);
        float run = smoothstep(.4, 1., sin(sd * 2.6 + uT * 6. + 3. * vn(P * .5)) * .5 + .5);
        gGlow += uRose * dread * (.12 + .5 * run * run);
      #endif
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
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .58, .55), inlay);
      gRough -= .2 * inlay;
      gGlow += (mine * .85 + .06) * lamp * (.35 + .65 * amt);
    #else
      // Edges catch the light; a soft dark where wall and floor meet.
      diffuseColor.rgb *= 1. + .22 * max(-vCel.x, 0.);
      if (an.y < .7) gH += near * .0012 * vn(q * vec2(2.9, 3.4));
      diffuseColor.rgb *= 1. - .35 * exp(-max(min(hF, hC), 0.) * 3.);
      #ifdef PALE
        // A darker band at half height: this one is not fixed to anything.
        if (an.y < .7) diffuseColor.rgb *= 1. - .3 * smoothstep(.012, .0, abs(abs(vL.y - 1.625) - .12) - .02);
      #endif
      // One line of light along the foot, on the side things are falling to.
      if (an.y < .7) {
        float w1 = smoothstep(.02, .0, abs(hF - .1) - .02), w2 = smoothstep(.02, .0, abs(hC - .1) - .02), swell = .75 + .35 * uBreath + .1 * uBreath * sin(uT * 3.);
        gGlow += (uAqua * (w1 * 1.5 + .16 * exp(-max(hF, 0.) * 3.)) * low * step(-.02, hF) + uRose * (w2 * 1.9 + .2 * exp(-max(hC, 0.) * 3.)) * high * step(-.02, hC)) * swell;
      }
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
      this.hemi = new THREE.HemisphereLight(0xb8b0c8, 0x8a98a8, 3);
      scene.add(this.hemi);
      const sun = (this.sun = new THREE.DirectionalLight(0xffdcb8, 4.2));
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
        for (let c = 0; c < 3; c++) col.push([0.2, 0.17, 0.2][c] + AQUA[c] * 0.2 * dn + ROSE[c] * 0.15 * up + [1.15, 1, 0.85][c] * k * 0.9);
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

    // Round the well, let into the floor: one ring, and a clock in twenty-four strokes that light up one by one as the
    // match goes on. 19 m across.
    dialTexture() {
      const N = 2048, c = document.createElement('canvas');
      c.width = c.height = N;
      const g = c.getContext('2d'), S = N / 19;
      g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
      g.translate(N / 2, N / 2);
      const ring = (x, y, r, w) => { g.strokeStyle = '#f00'; g.lineWidth = w * S; g.beginPath(); g.arc(x * S, y * S, r * S, 0, TAU); g.stroke(); };
      ring(0, 0, 4.9, 0.045);
      g.lineCap = 'butt';
      for (let i = 0; i < 24; i++) {
        const a = (i * TAU) / 24 - Math.PI / 2, half = TAU / 24 / 2 - 0.018;
        g.strokeStyle = '#0f0'; g.lineWidth = 0.1 * S; g.beginPath(); g.arc(0, 0, 7.4 * S, a - half, a + half); g.stroke();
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
        const z0 = (o.base || 0) * M, z1 = o.height * M;
        // The slot wall is stacked: its two posts butt between the sill and the beam.
        const butt = o.label === 'slot' && o.kind === 'fin' ? 4 : 0;
        B.block(o.x, o.y, o.w - butt, o.h - butt, o.a || 0, z0, z1 - (butt ? 0.02 : 0), 0.03, o.height >= C && o.base > 0, 1.95);
      }
      B.build(this.scene, this.stone);
    }

    // ---- The wells -------------------------------------------------------------------------------------
    wells() {
      const G = this.G, C = G.ceil * M, R = G.well * M, B = new Mason(this.THREE), T = G.thick * M;
      B.shaft(R, -T, 0, [R * TAU / 12, 1.65]); B.shaft(R, C, C + T, [R * TAU / 12, 1.65]);
      B.build(this.scene, this.stone);
    }

    // ---- What falls -------------------------------------------------------------------------------------
    looseWalls() {
      const THREE = this.THREE, B = new Mason(THREE);
      this.falling = this.G.loose.map((o) => {
        const g = new THREE.Group(), a = o.a || 0, T = o.tall * M;
        B.block(0, 0, o.w, o.h, a, 0, T, 0.05, false, 1.95);
        B.build(g, this.pale);
        g.position.set(o.x * M, 0, o.y * M);
        this.scene.add(g);
        return { g, z: 0 };
      });
    }

    // The two lifts: a column of light with rings running along it the way it carries, and a lit ring on the floor at
    // either end to step into.
    lifts() {
      const THREE = this.THREE, C = this.G.ceil * M;
      const vertexShader = 'varying vec2 vU; varying vec3 vN2, vW2; void main(){ vU = uv; vN2 = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW2 = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
      this.shafts = this.G.columns.map((c) => {
        const r = c.r * M, U = { uT: this.U.uT, uUp: { value: 1 }, uCol: { value: new THREE.Vector3() }, uH: { value: C } };
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, C, 72, 1, true), new THREE.ShaderMaterial({
          uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, vertexShader,
          fragmentShader: `uniform float uT, uUp, uH; uniform vec3 uCol; varying vec2 vU; varying vec3 vN2, vW2;
            void main(){ vec3 to = normalize(cameraPosition - vW2); float y = vU.y * uH, side = 1. - abs(dot(normalize(vN2.xz), normalize(to.xz)));
              float f = fract((y - (uUp * 2. - 1.) * uT * 3.2) / 3.25), ring = smoothstep(.035, .0, abs(f - .5) - .012);
              float ends = exp(-y * 1.1) + exp(-(uH - y) * 1.1), near = smoothstep(.15, 1.4, length(cameraPosition - vW2));
              vec3 c = uCol * 1.5 + .12;
              gl_FragColor = vec4(c, (.07 + .3 * pow(side, 4.) + .34 * ring + .22 * ends) * near);
              #include <colorspace_fragment>
            }`,
        }));
        tube.position.set(c.x * M, C / 2, c.y * M); tube.renderOrder = 3;
        this.scene.add(tube);
        const ring = new THREE.ShaderMaterial({
          uniforms: U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide, fog: false, vertexShader,
          fragmentShader: `uniform float uT; uniform vec3 uCol; varying vec2 vU;
            void main(){ float r = length(vU * 2. - 1.), w = fwidth(r) + .004; if (r > 1.) discard;
              float edge = smoothstep(w, 0., abs(r - .955) - .03), p = fract(uT * .55), pulse = smoothstep(.09, 0., abs(r - (1. - p) * .9)) * p * (1. - p) * 4.;
              gl_FragColor = vec4(uCol * 1.7 + .1, .16 + .8 * edge + .35 * pulse);
              #include <colorspace_fragment>
            }`,
        });
        for (const z of [0.004, C - 0.004]) {
          const m = new THREE.Mesh(new THREE.CircleGeometry(r, 72), ring);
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
        for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(blade, iron); f.rotation.y = (i * TAU) / 6; f.castShadow = true; m.add(f); }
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
      // The first stars, high up only.
      const n = 260, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        do {
          v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
        } while (v.lengthSq() > 1 || v.lengthSq() < 0.01 || (v.normalize(), v.y < 0.3));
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

      // An evening sky: peach along the horizon, violet overhead, teal below, a few long thin clouds.
      const dome = new THREE.Mesh(new THREE.SphereGeometry(388, 48, 32), new THREE.ShaderMaterial({
        uniforms: { uAqua: this.U.uAqua, uRose: this.U.uRose, uSky: this.uSky }, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p; }',
        fragmentShader: `uniform vec3 uAqua, uRose; uniform vec4 uSky; varying vec3 vD; ${NOISE}
          void main(){ vec3 d = normalize(vD); float s = max(0., dot(d, normalize(vec3(${SUN.join()}))));
            float h = d.y, day = .45 + .55 * uSky.z;
            vec3 c = mix(vec3(.66, .36, .25), vec3(.27, .16, .27), smoothstep(-.02, .28, h)); c = mix(c, vec3(.06, .055, .15), smoothstep(.2, .85, h));
            c = mix(c, vec3(.13, .15, .21), smoothstep(-.02, -.3, h)); c = mix(c, vec3(.03, .085, .125), smoothstep(-.25, -.9, h));
            vec2 q = vec2(atan(d.z, d.x) * 2.2, h * 11.); float band = smoothstep(.5, .85, fbm(q + 4.)) * smoothstep(.0, .1, h) * smoothstep(.62, .2, h);
            c = mix(c, vec3(.78, .44, .33), band * .32);
            // Whichever way things fall, that end of the sky has more colour in it.
            c += uRose * .10 * (uSky.x - .6) * smoothstep(.1, .8, h) + uAqua * .10 * (uSky.y - .6) * smoothstep(-.1, -.8, h);
            c = c * day + vec3(.5, .27, .14) * pow(s, 6.) * uSky.z * .55 + vec3(.6, .42, .28) * pow(s, 60.) * uSky.z * .5;
            c += (h21(gl_FragCoord.xy) - .5) * .0016;
            gl_FragColor = vec4(max(c, 0.), 1.);
            #include <colorspace_fragment>
          }`,
      }));
      dome.renderOrder = -12; dome.frustumCulled = false;
      this.scene.add(dome);
    }

    // A sea of cloud far below, turning slowly, that runs out into the haze of the horizon.
    clouds() {
      const THREE = this.THREE, g = new THREE.CircleGeometry(385, 96).rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { uT: this.U.uT, uSky: this.uSky }, side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uT; uniform vec4 uSky; varying vec3 vW; ${NOISE}
          void main(){ float r = length(vW.xz), a = uT * .004; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * vW.xz * .017;
            float n = fbm(q + fbm(q * 1.7 + uT * .006) * .9), lit = smoothstep(.2, .8, n - fbm(q + vec2(.12, .1)) * .45 + .22);
            vec3 c = mix(vec3(.075, .115, .165), vec3(.62, .40, .33), lit * .8) * (.45 + .55 * uSky.z);
            gl_FragColor = vec4(c, smoothstep(.22, .55, n) * smoothstep(385., 150., r) * .85);
            #include <colorspace_fragment>
          }`,
      }));
      m.position.y = -52; m.renderOrder = -8; m.frustumCulled = false;
      this.scene.add(m);
    }

    // The eclipse: a pale sun, and what is moving in front of it.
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
            // The corona: brushed outward, longest up and down.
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
      const THREE = this.THREE, C = this.G.ceil * M, rand = rng(5), n = 200, pos = new Float32Array(n * 3), sd = new Float32Array(n);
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
      H.color.setRGB(0.30 + 0.07 * u, 0.27, 0.36, this.THREE.LinearSRGBColorSpace);
      H.groundColor.setRGB(0.27 + 0.06 * u, 0.29 - 0.03 * u, 0.34 - 0.03 * u, this.THREE.LinearSRGBColorSpace);
      // The sun goes: covered by the time it all turns over for the first time.
      const cover = off ? 0.25 : smooth(t / g.TURN.at[0][0]), gone = off ? 0 : smooth((t - g.TURN.at[0][0] + 9) / 9), back = off ? 0 : smooth((t - g.STARTS[3]) / 12);
      this.eclU.uOff.value = 1.5 * (1 - cover) + 0.13 * back; this.eclU.uTotal.value = gone * (1 - 0.35 * back);
      const sunLeft = 1 - 0.2 * cover - 0.25 * gone + 0.1 * back;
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
