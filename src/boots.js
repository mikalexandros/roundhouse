// The Spring Boots pickup: one fat cartoon sneaker in purple. A striped bumper sole rises over the toe,
// a puffy vamp sits behind it, a tall tongue and a heel collar with a broad trim stand round the opening,
// and a layered feathered wing beats on each side of the ankle.
// model(kit) builds one. The shoe is a single mesh and each wing one more, all painted from one picture.
// Model axes: z towards the toe, y up, x to the side; metres. userData.tick makes it hop.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // Signed power: rounds a circle towards a box.
  const pow = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k);

  // ---------- the picture ----------
  // One square holds the paint of every part: [x, y, w, h] in pixels.
  const S = 1024;
  const R = {
    hull: [8, 8, 1008, 248], tongue: [8, 272, 368, 368], panel: [392, 272, 624, 240], vamp: [392, 528, 304, 224],
    trim: [712, 528, 304, 96], inside: [712, 640, 144, 112], sole: [872, 640, 144, 112], feather: [8, 768, 640, 120], gem: [664, 768, 112, 112],
  };
  const PAD = 2;
  const at = (r, u, v) => [(r[0] + PAD + clamp(u, 0, 1) * (r[2] - 2 * PAD)) / S, 1 - (r[1] + PAD + (1 - clamp(v, 0, 1)) * (r[3] - 2 * PAD)) / S];

  let picture = null;
  function paint() {
    if (picture) return picture;
    const c = (picture = RH.art.canvas(S, S)), g = c.getContext('2d');
    g.fillStyle = '#4a1690'; g.fillRect(0, 0, S, S);
    // Paints inside a part's patch, a little over its edge so nothing bleeds in at a distance.
    const patch = (r, fn) => {
      g.save(); g.beginPath(); g.rect(r[0] - 6, r[1] - 6, r[2] + 12, r[3] + 12); g.clip(); g.translate(r[0], r[1]);
      fn(r[2], r[3]); g.restore();
    };
    const grad = (x0, y0, x1, y1, stops) => {
      const l = g.createLinearGradient(x0, y0, x1, y1);
      for (const [o, col] of stops) l.addColorStop(o, col);
      return l;
    };
    const fill = (w, h, style) => { g.fillStyle = style; g.fillRect(-8, -8, w + 16, h + 16); };
    const line = (pts, width, style, dash) => {
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.lineWidth = width; g.strokeStyle = style; g.lineJoin = g.lineCap = 'round'; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]);
    };

    // Bumper: u runs heel, one side, toe (0.5), other side, heel. Broad upright stripes, both sides alike:
    // light at the ankle, deep violet over the toe.
    patch(R.hull, (w, h) => {
      const half = [[0, '#6a1fd6'], [0.07, '#6a1fd6'], [0.085, '#a152ff'], [0.13, '#a152ff'], [0.15, '#bd74ff'], [0.24, '#d796ff'], [0.4, '#d796ff'], [0.52, '#bf72ff'], [0.6, '#a653fb'], [0.68, '#7a2be6'], [0.8, '#6a1fd6'], [1, '#6417cf']];
      const stops = half.map(([o, k]) => [o / 2, k]).concat(half.slice().reverse().map(([o, k]) => [1 - o / 2, k]));
      fill(w, h, grad(0, 0, w, 0, stops));
      // Stripes with one soft and one crisp edge.
      const band = (o, wd, core, edge) => {
        for (const m of [0, 1]) {
          const x = (m ? 1 - o / 2 : o / 2) * w, b = (wd * w) / 2, d = m ? -1 : 1;
          g.fillStyle = grad(x, 0, x + d * b, 0, [[0, edge], [0.12, core], [0.7, core], [1, core.slice(0, 7) + '00']]);
          g.fillRect(Math.min(x, x + d * b), -8, b, h + 16);
        }
      };
      band(0.19, 0.03, '#b469ff', '#8a3cf0'); band(0.3, 0.02, '#cf9aff', '#b06cf6');
      band(0.44, 0.035, '#b264ff', '#9443f2'); band(0.62, 0.075, '#c07cff', '#5a14be'); band(0.81, 0.07, '#a85cff', '#4c0fa8'); band(0.94, 0.03, '#8f3ff2', '#4c0fa8');
      // Shaded under, a bright welt along the bottom, a dark seam at the rim with light just below it.
      g.fillStyle = grad(0, 0, 0, h, [[0, 'rgba(40,6,96,0.95)'], [0.05, 'rgba(40,6,96,0.75)'], [0.075, 'rgba(240,215,255,0.65)'], [0.2, 'rgba(240,215,255,0.16)'], [0.45, 'rgba(60,10,140,0)'], [0.86, 'rgba(52,8,128,0.4)'], [0.9, 'rgba(52,8,128,0.5)'], [0.92, 'rgba(226,186,255,0.85)'], [1, 'rgba(190,130,255,0.8)']]);
      g.fillRect(-8, -8, w + 16, h + 16);
    });

    // Tongue: glowing at the top, sinking to plum, a dark outline with a highlight inside and a stitched seam.
    patch(R.tongue, (w, h) => {
      fill(w, h, grad(0, 0, 0, h, [[0, '#cf8cff'], [0.16, '#b35eff'], [0.45, '#842ff0'], [0.75, '#5514ac'], [1, '#2c0766']]));
      const l = g.createRadialGradient(w * 0.36, h * 0.2, 0, w * 0.36, h * 0.2, w * 0.5);
      l.addColorStop(0, 'rgba(244,200,255,0.4)'); l.addColorStop(1, 'rgba(250,232,255,0)');
      g.fillStyle = l; g.fillRect(0, 0, w, h);
      for (const x of [0, w]) {
        const d = x ? -1 : 1;
        g.fillStyle = grad(x, 0, x + d * w * 0.09, 0, [[0, 'rgba(44,6,102,0.85)'], [0.35, 'rgba(44,6,102,0.5)'], [0.55, 'rgba(236,206,255,0.5)'], [1, 'rgba(236,206,255,0)']]);
        g.fillRect(Math.min(x, x + d * w * 0.09), 0, w * 0.09, h);
      }
      for (const s of [0, 1]) {
        const X = (v) => (s ? w - v * w : v * w);
        line([[X(0.17), h * 0.16], [X(0.17), h]], 5, 'rgba(48,8,112,0.45)');
        line([[X(0.17), h * 0.16], [X(0.17), h]], 2.6, 'rgba(240,216,255,0.8)', [9, 9]);
      }
    });

    // Heel panel: u from one front corner round the heel to the other; v up to the trim.
    patch(R.panel, (w, h) => {
      fill(w, h, grad(0, 0, 0, h, [[0, '#cf98ff'], [0.2, '#ab5dff'], [0.5, '#7a2ade'], [0.8, '#4c1099'], [1, '#2c0766']]));
      g.fillStyle = grad(0, 0, w, 0, [[0, 'rgba(38,4,92,0.55)'], [0.2, 'rgba(38,4,92,0)'], [0.42, 'rgba(38,4,92,0)'], [0.5, 'rgba(38,4,92,0.35)'], [0.58, 'rgba(38,4,92,0)'], [0.8, 'rgba(38,4,92,0)'], [1, 'rgba(38,4,92,0.55)']]);
      g.fillRect(0, 0, w, h);
      g.fillStyle = grad(0, 0, 0, h * 0.12, [[0, 'rgba(36,4,88,0.95)'], [0.45, 'rgba(36,4,88,0.7)'], [0.6, 'rgba(240,214,255,0.6)'], [1, 'rgba(240,214,255,0)']]);
      g.fillRect(0, 0, w, h * 0.12);
      line([[0, h * 0.2], [w, h * 0.2]], 2.6, 'rgba(240,216,255,0.75)', [9, 9]);
      // The heel stay: a strip up the back with a seam either side.
      for (const x of [0.455, 0.545]) { line([[w * x, h * 0.12], [w * x, h]], 5, 'rgba(36,4,88,0.8)'); line([[w * x + 4, h * 0.14], [w * x + 4, h]], 2, 'rgba(226,186,255,0.5)'); }
    });

    // Vamp: orchid pillows, dark in the creases (drawn where the shape dips).
    patch(R.vamp, (w, h) => {
      fill(w, h, grad(0, 0, 0, h, [[0, '#ee8cff'], [0.35, '#d04efa'], [0.7, '#9426cf'], [1, '#4d0c86']]));
      for (const x of CREASE) g.fillStyle = grad((x - 0.05) * w, 0, (x + 0.05) * w, 0, [[0, 'rgba(66,6,120,0)'], [0.48, 'rgba(66,6,120,0.75)'], [0.56, 'rgba(66,6,120,0.6)'], [0.68, 'rgba(255,220,255,0.4)'], [1, 'rgba(255,220,255,0)']]), g.fillRect((x - 0.05) * w, 0, 0.1 * w, h);
    });

    // Trim: v runs across it, from the outer seam over the top to the inner one.
    patch(R.trim, (w, h) => {
      fill(w, h, grad(0, 0, 0, h, [[0, '#4a1090'], [0.12, '#6f24cc'], [0.24, '#c07cff'], [0.42, '#e6bcff'], [0.6, '#ca8cff'], [0.82, '#9a4cf4'], [0.93, '#5a18ac'], [1, '#36087a']]));
    });
    patch(R.inside, (w, h) => fill(w, h, grad(0, 0, 0, h, [[0, '#5a1aa0'], [0.4, '#360a70'], [1, '#1c043e']])));
    patch(R.sole, (w, h) => fill(w, h, '#3a0c80'));

    // Feather: u from quill to tip, v across. Violet at the quill, pale down the vane, a violet tip.
    patch(R.feather, (w, h) => {
      fill(w, h, grad(0, 0, w, 0, [[0, '#8a4aee'], [0.2, '#c8a0ff'], [0.48, '#f7efff'], [0.72, '#efdeff'], [0.88, '#c28cff'], [1, '#8c3cf5']]));
      for (let i = 0; i < 46; i++) {
        const x = (i / 46) * w;
        for (const d of [-1, 1]) line([[x, h / 2], [x + w * 0.09, h / 2 + d * h * 0.55]], 2, i % 2 ? 'rgba(124,66,214,0.2)' : 'rgba(255,255,255,0.32)');
      }
      for (const d of [0, 1]) {
        g.fillStyle = grad(0, d ? h : 0, 0, d ? h * 0.8 : h * 0.2, [[0, 'rgba(92,30,190,0.85)'], [0.4, 'rgba(110,50,210,0.45)'], [1, 'rgba(110,50,210,0)']]);
        g.fillRect(-8, d ? h * 0.8 : 0, w + 16, h * 0.2);
      }
      line([[0, h / 2 + 2], [w * 0.93, h / 2 + 2]], 5, 'rgba(98,40,190,0.5)');
      line([[0, h / 2], [w * 0.93, h / 2]], 3, 'rgba(255,255,255,0.95)');
    });
    patch(R.gem, (w, h) => {
      const l = g.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.52);
      l.addColorStop(0, '#fbeaff'); l.addColorStop(0.45, '#d58cff'); l.addColorStop(0.72, '#8a30ea'); l.addColorStop(0.8, '#3a0a7c'); l.addColorStop(0.86, '#ecd2ff'); l.addColorStop(1, '#a866ff');
      fill(w, h, l);
    });
    return c;
  }

  // ---------- shapes ----------

  // Collects surfaces into one geometry. A surface is a grid of points fn(u, v) -> [x, y, z]; the paint comes
  // from patch r at map(u, v, point) (u, v when left out). loop: the u edges meet and share their normals.
  class Mould {
    constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; }
    surface(nu, nv, fn, r, o) {
      o = o || {};
      const base = this.pos.length / 3, w = nu + 1, P = [], N = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, p = fn(u, v), t = o.map ? o.map(u, v, p) : [u, v];
        P.push(p); N.push([0, 0, 0]);
        this.pos.push(p[0], p[1], p[2]); this.uv.push(...at(r, t[0], t[1]));
      }
      const tri = (a, b, c) => {
        if (o.flip) { const t = b; b = c; c = t; }
        this.idx.push(base + a, base + b, base + c);
        const A = P[a], B = P[b], C = P[c], x1 = B[0] - A[0], y1 = B[1] - A[1], z1 = B[2] - A[2], x2 = C[0] - A[0], y2 = C[1] - A[1], z2 = C[2] - A[2];
        const n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2];
        for (const k of [a, b, c]) for (let q = 0; q < 3; q++) N[k][q] += n[q];
      };
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; tri(a, a + 1, a + w); tri(a + 1, a + w + 1, a + w); }
      // Points that fall on the same spot (a closed loop, a pole) are lit as one.
      const weld = (list) => { const s = [0, 0, 0]; for (const k of list) for (let q = 0; q < 3; q++) s[q] += N[k][q]; for (const k of list) N[k] = s.slice(); };
      if (o.loop) for (let j = 0; j <= nv; j++) weld([j * w, j * w + nu]);
      for (const j of o.poles || []) weld(Array.from({ length: w }, (_, i) => (j ? nv : 0) * w + i));
      for (const n of N) { const l = Math.hypot(n[0], n[1], n[2]) || 1; this.nor.push(n[0] / l, n[1] / l, n[2] / l); }
      return this;
    }
    build(THREE) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      geo.setIndex(this.idx);
      geo.computeBoundingSphere();
      return geo;
    }
  }

  const CREASE = [0.34, 0.66];
  const LEN = 0.172;
  // The footprint: a in turns from the heel, round the +x side to the toe at 0.5. grow pushes it out.
  function foot(a, grow) {
    const c = -Math.cos(a * TAU), s = Math.sin(a * TAU), z = pow(c, 0.86) * LEN, k = grow || 0;
    const half = mix(0.076, 0.096, smooth(-0.1, 0.09, z));
    return [pow(s, 0.8) * (half + k), pow(c, 0.86) * (LEN + k)];
  }
  // The toe lifts off the ground a little, the heel less.
  const lift = (z) => 0.02 * Math.pow(Math.max(0, z / LEN - 0.25), 2) + 0.012 * Math.pow(Math.max(0, -z / LEN - 0.6), 2);
  // Height of the bumper's rim: up over the toe, a notch at the ankle, up again at the heel.
  const rimY = (z) => mix(mix(0.078, 0.05, smooth(-0.15, -0.05, z)), 0.128, smooth(-0.045, 0.075, z)) - 0.012 * smooth(0.12, 0.172, z);

  function shoe(THREE) {
    const m = new Mould();
    // Bumper: up the wall, then curling in over the toe.
    m.surface(112, 22, (u, v) => {
      const [x, z] = foot(u), toe = smooth(-0.03, 0.12, z), y0 = 0.012 + lift(z), y1 = rimY(z);
      const rx = x * mix(0.93, 0.74, toe), rz = z - 0.095 * toe * smooth(0, 0.16, z) + 0.006 * (1 - toe);
      // The last bit tucks the rim down behind itself.
      const t = Math.min(1, v / 0.93), f = clamp((t - 0.3) / 0.7, 0, 1), ang = (f * Math.PI) / 2, inn = 1 - Math.cos(ang);
      const up = t < 0.3 ? (t / 0.3) * 0.32 : 0.32 + 0.68 * Math.sin(ang), tuck = clamp((v - 0.93) / 0.07, 0, 1);
      const puff = 1 + 0.035 * Math.sin(Math.PI * Math.min(1, t * 1.3));
      return [mix(x * puff, rx, inn) * (1 - 0.06 * tuck), mix(y0, y1, up) - 0.016 * tuck, mix(z * puff, rz, inn) - 0.004 * tuck * Math.sign(z)];
    }, R.hull, { loop: true, flip: true });
    // Outsole: a darker slab under the bumper, stepped in, with a flat bottom.
    m.surface(80, 4, (u, v) => {
      const k = [-0.001, -0.006, -0.008, -0.05, -0.2][Math.round(v * 4)], [x, z] = foot(u, Math.max(k, -0.05)), q = v === 1 ? 0 : 1;
      return [x * q, (v < 0.3 ? 0.014 : 0) + lift(z) * (v < 0.3 ? 1 : 0.9), z * q];
    }, R.sole, { loop: true });
    // Vamp: three pillows side by side between the toe and the tongue.
    m.surface(40, 18, (u, v) => {
      const a = (u - 0.5) * Math.PI, b = v * Math.PI, dip = CREASE.reduce((s, c) => s + Math.exp(-Math.pow((u - c) / 0.035, 2)), 0);
      const r = 1 - 0.075 * dip * Math.sin(b);
      const z = 0.036 - Math.cos(b) * 0.074;
      return [Math.sin(a) * mix(0.055, 0.083, smooth(-0.01, 0.05, z)) * Math.pow(Math.sin(b), 0.6) * r, 0.078 + Math.cos(a) * Math.sin(b) * 0.082 * r, z];
    }, R.vamp, { flip: true, map: (u, v, p) => [u, clamp((p[1] - 0.09) / 0.068, 0, 1)] });
    // Tongue: a thick shield leaning out over the vamp, hollowed towards the shin.
    m.surface(48, 30, (u, v) => {
      const h = 1 - Math.pow(1 - v, 1.5), a = u * TAU, top = h < 0.5 ? 1 : Math.pow(Math.max(0, 1 - Math.pow((h - 0.5) / 0.5, 2.5)), 0.5);
      const w = mix(0.05, 0.08, smooth(0.1, 0.6, h)) * top, d = 0.0155 * Math.pow(top, 0.7), x = pow(Math.cos(a), 0.75) * w;
      return [x, 0.075 + h * 0.235, 0.002 + 0.034 * h * h - x * x * 4.2 + pow(Math.sin(a), 0.8) * d];
    }, R.tongue, { loop: true, flip: true, poles: [1], map: (u, v, p) => [0.5 + 0.5 * pow(Math.cos(u * TAU), 0.75), (p[1] - 0.075) / 0.235] });
    // Heel collar: u from the +x front corner round the heel to the -x one.
    const F = 0.3;
    const collar = (u, k) => { const p = foot((((0.5 - u) * 2 * F) % 1 + 1) % 1, k); return p; };
    const topY = (z) => mix(0.232, 0.088, Math.pow(smooth(-0.075, 0.075, z), 0.9)) + 0.016 * smooth(-0.09, -0.17, z);
    const wall = (u, h, k) => {
      const [x, z] = collar(u, k), y1 = topY(z), y = mix(0.03, y1, h);
      // Waisted above the heel, opening again at the top.
      const n = Math.sin(clamp((y - 0.05) / 0.17, 0, 1) * Math.PI);
      return [x * (1 - 0.07 * n) * (1 - 0.13 * smooth(0, 0.08, z)), y, z + 0.012 * n * smooth(-0.05, -0.16, z)];
    };
    m.surface(72, 16, (u, v) => wall(u, v, -0.008), R.panel, { map: (u, v) => [u, v] });
    m.surface(56, 8, (u, v) => wall(u, v, -0.032), R.inside, { flip: true });
    // Trim: a broad padded band over the top edge, turned to follow it down the front.
    const sweep = (u, v) => {
      const e = 0.004, uu = clamp(u, 0, 1), a = wall(Math.max(0, uu - e), 1, -0.02), b = wall(Math.min(1, uu + e), 1, -0.02), c = wall(uu, 1, -0.02);
      const T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), side = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 1, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(side, T), f = v * TAU, end = Math.pow(clamp(Math.min(uu, 1 - uu) / 0.012, 0, 1), 0.5);
      const w = pow(Math.cos(f), 0.6) * 0.0185 * end, h = pow(Math.sin(f), 0.6) * 0.0135 * end;
      return [c[0] + side.x * w + up.x * h, c[1] + side.y * w + up.y * h, c[2] + side.z * w + up.z * h];
    };
    m.surface(96, 20, sweep, R.trim, { map: (u, v) => { const f = v * TAU; return [u, 0.5 + 0.5 * Math.cos(f) * (Math.sin(f) < -0.3 ? 1 : 0.8) ]; } });
    // Footbed, so the opening is not a hole.
    m.surface(40, 3, (u, v) => { const [x, z] = foot(u, -0.028); return [x * (1 - v), 0.095, mix(Math.min(z, 0.03), -0.03, v)]; }, R.inside, { loop: true, flip: true, map: () => [0.5, 0.2] });
    // Pull tab on the heel.
    m.surface(20, 12, (u, v) => {
      const a = u * Math.PI, f = v * TAU, r = 0.021 + Math.cos(f) * 0.005;
      return [Math.sin(f) * 0.014, 0.232 + Math.cos(a) * r * 1.15, -0.163 - Math.sin(a) * r];
    }, R.trim, { flip: true, map: (u, v) => [u, 0.45 + 0.2 * Math.cos(v * TAU)] });
    return m.build(THREE);
  }

  // A wing in its own frame: x back along the shoe, y up, z out from the ankle; side -1 mirrors it for the -x side.
  function wing(THREE, side) {
    const m = new Mould();
    // Laid into the shoe's frame: back is -z, out is side * x.
    const put = (x, y, z) => [side * z, y, -x];
    // The arm the feathers hang from: up from the ankle, then reaching back.
    const arm = (t) => { const a = 1 - t; return [2 * a * t * 0.004 + t * t * 0.082, 2 * a * t * 0.096 + t * t * 0.13]; };
    // One feather: from (x, y) at angle dir, long and wide, bending by bend, lying at depth z.
    const feather = (x, y, dir, long, wide, bend, z, thick) => {
      const N = 14, line = [[x, y]];
      for (let i = 1; i <= N; i++) { const a = dir + bend * ((i - 0.5) / N), l = line[i - 1]; line.push([l[0] + (Math.cos(a) * long) / N, l[1] + (Math.sin(a) * long) / N]); }
      m.surface(12, N, (u, v) => {
        const i = Math.round(v * N), p = line[i], a = dir + bend * v, f = u * TAU;
        // Narrow at the quill, full by the middle, a round tip.
        const w = wide * (0.45 + 0.55 * smooth(0, 0.45, v)) * Math.sqrt(Math.max(0, 1 - Math.pow(v, 5)));
        const c = Math.cos(f), q = c * w, rise = Math.sin(f) * thick * (1 - 0.6 * v) * (v === 1 ? 0 : 1);
        // The vane is cupped and the tip curls away from the shoe.
        return put(p[0] - Math.sin(a) * q, p[1] + Math.cos(a) * q, z + rise - c * c * w * 0.16 + 0.03 * v * v * (long / 0.2));
      }, R.feather, { loop: true, flip: side < 0, poles: [1], map: (u, v) => [v, 0.5 + 0.5 * Math.cos(u * TAU)] });
    };
    // Three rows, each shorter and further out: long flight feathers, then two rows of coverts.
    const row = (n, t0, t1, d0, d1, l0, l1, w0, w1, bend, z, thick) => {
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1), [x, y] = arm(mix(t0, t1, k));
        feather(x, y, mix(d0, d1, k), mix(l0, l1, Math.pow(k, 0.85)), mix(w0, w1, k), bend, z + 0.0016 * i, thick);
      }
    };
    row(7, 0.06, 0.98, -0.3, 0.72, 0.085, 0.2, 0.0145, 0.0185, 0.3, 0, 0.0034);
    row(6, 0.08, 0.95, -0.22, 0.74, 0.056, 0.118, 0.013, 0.0165, 0.24, 0.0085, 0.0036);
    row(5, 0.12, 0.92, -0.1, 0.78, 0.034, 0.062, 0.0125, 0.0145, 0.16, 0.0165, 0.004);
    // The arm itself, a padded edge tapering to the wing's wrist.
    m.surface(14, 22, (u, v) => {
      const p = arm(v), q = arm(Math.min(1, v + 0.02)), o = arm(Math.max(0, v - 0.02)), a = Math.atan2(q[1] - o[1], q[0] - o[0]), f = u * TAU;
      const r = mix(0.0165, 0.0105, v) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * v - 1), 9)));
      return put(p[0] - Math.sin(a) * Math.cos(f) * r, p[1] + Math.cos(a) * Math.cos(f) * r, 0.0125 + Math.sin(f) * r * 0.95);
    }, R.trim, { loop: true, flip: side < 0, poles: [0, 1], map: (u, v) => [v, 0.52 + 0.3 * Math.cos(u * TAU)] });
    // A round stud where it joins the ankle.
    m.surface(28, 8, (u, v) => {
      const b = (v * Math.PI) / 2, r = Math.cos(b) * 0.023, f = u * TAU;
      return put(Math.cos(f) * r, Math.sin(f) * r, 0.018 + Math.sin(b) * 0.017);
    }, R.gem, { loop: true, flip: side < 0, poles: [1], map: (u, v) => { const r = Math.cos((v * Math.PI) / 2) * 0.5; return [0.5 + Math.cos(u * TAU) * r, 0.5 + Math.sin(u * TAU) * r]; } });
    return m.build(THREE);
  }

  // Shapes and paint are made once per kit and shared by every copy.
  const MADE = new WeakMap();
  function parts(kit) {
    let p = MADE.get(kit);
    if (!p) {
      const { THREE } = kit, map = kit.texture(paint());
      // Lit partly by its own paint, so the colours stay clean in the dark yards.
      const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.4, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 });
      MADE.set(kit, (p = { mat, shoe: shoe(THREE), wings: [-1, 1].map((s) => wing(THREE, s)) }));
    }
    return p;
  }

  function model(kit) {
    const { THREE } = kit, P = parts(kit);
    const g = new THREE.Group(), body = new THREE.Group();
    g.add(body);
    body.add(new THREE.Mesh(P.shoe, P.mat));
    const wings = [-1, 1].map((s, i) => {
      const w = new THREE.Mesh(P.wings[i], P.mat);
      w.position.set(s * 0.066, 0.135, -0.062);
      body.add(w);
      return { w, s };
    });
    let t = 0;
    g.userData.tick = (dt) => {
      t += dt || 0;
      // It crouches, springs up with a beat of the wings and floats down again.
      const c = (t * 0.85) % 1, air = c < 0.22 ? 0 : (c - 0.22) / 0.78, hop = 4 * air * (1 - air);
      const squash = c < 0.22 ? Math.sin((c / 0.22) * Math.PI) : -0.35 * Math.sin(Math.min(1, air * 2.5) * Math.PI);
      body.position.y = -0.17 + 0.075 * hop;
      body.scale.set(1 + 0.07 * squash, 1 - 0.13 * squash, 1 + 0.07 * squash);
      body.rotation.x = air ? -0.16 * Math.sin(air * TAU) * (1 - air * 0.5) : 0;
      const beat = air ? Math.sin(air * TAU * 2) * (1 - 0.35 * air) : 0;
      for (const { w, s } of wings) {
        w.rotation.y = -s * (0.5 + 0.3 * beat);
        w.rotation.z = -s * (0.16 - 0.2 * beat);
      }
    };
    g.userData.tick(0);
    return g;
  }

  RH.boots = { model };
})(globalThis.RH = globalThis.RH || {});
