// The army base map in late-afternoon sun: two halves of a forward air base facing each other
// across a central plaza, each with a runway, a hardened aircraft shelter, a control tower,
// fuel farm, maintenance hall, tank revetments, a missile compound, barracks and a radar site,
// all inside a fenced perimeter on a dry plain ringed by hills.
//
// Contract (as src/beach.js): RH.World hands over here when arena.layout.theme === 'base'.
//   world.scene, world.kit, world.sync(game, time) -> bool, world.exposure, world.envScene,
//   world.far: the camera's far plane in metres (jets fly far out over the plain).
// Units: sim x,y on the ground (y south), z up, 40 = 1 m; three = (x*M, z*M, y*M).
// Symmetry is 'rotate' (x,y -> -x,-y): copies carry a = a + PI.
(function (RH) {
  'use strict';

  const M = 1 / 40;
  const TAU = Math.PI * 2;
  const ENV = 0.42;

  // ---------------------------------------------------------------------------------------------
  // Painting
  // ---------------------------------------------------------------------------------------------
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d', { willReadFrequently: true }); // painted pixel by pixel and read back: kept in plain memory
    return c;
  }
  function makeNoise(seed) {
    const r = RH.rng(seed), N = 256, v = new Float32Array(N * N);
    for (let i = 0; i < v.length; i++) v[i] = r();
    const noise = (x, y) => {
      let xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      xi &= 255; yi &= 255;
      const x1 = (xi + 1) & 255, y1 = (yi + 1) & 255;
      const a = v[(yi << 8) + xi], b = v[(yi << 8) + x1], c = v[(y1 << 8) + xi], d = v[(y1 << 8) + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    const fbm = (x, y, oct) => {
      let s = 0, amp = 0.5, tot = 0;
      for (let i = 0; i < (oct || 4); i++) { s += noise(x, y) * amp; tot += amp; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; amp *= 0.5; }
      return s / tot;
    };
    return { noise, fbm, r };
  }
  const NZ = makeNoise(4242);
  const hexRGB = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

  // Fills a canvas pixel by pixel; fn(x, y) -> [r, g, b] (0..255).
  function pixels(w, h, fn) {
    const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = fn(x, y), i = (y * w + x) * 4;
      d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = p[3] === undefined ? 255 : p[3];
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  // Tileable fbm for textures: sample on a torus.
  const TURN = new Map();
  // Cosine and sine of whole steps round a side of n pixels, worked out once.
  function turn(n) {
    let t = TURN.get(n);
    if (!t) { t = new Float64Array(8192); for (let i = 0; i < 4096; i++) { const a = (i / n) * TAU; t[i * 2] = Math.cos(a); t[i * 2 + 1] = Math.sin(a); } TURN.set(n, t); }
    return t;
  }
  function tile(x, y, w, h, scale, oct) {
    const A = turn(w), B = turn(h), R = scale / TAU, i = x * 2, j = y * 2;
    const ca = A[i], sa = A[i + 1], cb = B[j], sb = B[j + 1];
    return NZ.fbm(ca * R + 50, sa * R + cb * R * 0.7 + 90, oct) * 0.5
      + NZ.fbm(sb * R + 20, ca * R * 0.5 + sa * R * 0.3 + 40, oct) * 0.5;
  }

  const painters = {
    // Weathered concrete: grey with pale and dark mottling and form-tie dots.
    concrete(base, w, h) {
      const [R, G, B] = hexRGB(base || 0x9a968c);
      return pixels(w || 256, h || 256, (x, y) => {
        const n = tile(x, y, w || 256, h || 256, 12, 4), f = tile(x + 31, y + 7, w || 256, h || 256, 60, 2);
        const k = 0.82 + n * 0.3 + (f - 0.5) * 0.12 + (Math.random() - 0.5) * 0.05;
        return [R * k, G * k, B * k];
      });
    },
    asphalt() {
      // Worn binder with the aggregate showing: pale chips, black tar-rich spots, fine crazing.
      const S = 512;
      const c = pixels(S, S, (x, y) => {
        const n = tile(x, y, S, S, 30, 3), m = tile(x + 70, y + 30, S, S, 6, 3), s = Math.random();
        const k = 0.72 + n * 0.3 + (m - 0.5) * 0.16 + (s > 0.98 ? 0.28 + Math.random() * 0.2 : s < 0.03 ? -0.2 : (s - 0.5) * 0.08);
        const warm = s > 0.975 && Math.random() < 0.5 ? 1.08 : 1;
        return [62 * k * warm, 61 * k, 63 * k / warm];
      });
      const g = c.getContext('2d'), r = RH.rng(77);
      // Hairline cracks, drawn on all nine copies so the tile still wraps.
      g.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        let x = r() * S, y = r() * S, a = r() * TAU;
        const pts = [[x, y]];
        for (let k = 0; k < 9; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 14; y += Math.sin(a) * 14; pts.push([x, y]); }
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
          g.beginPath(); pts.forEach((p, j) => (j ? g.lineTo(p[0] + ox, p[1] + oy) : g.moveTo(p[0] + ox, p[1] + oy)));
          g.strokeStyle = 'rgba(14,14,15,.55)'; g.lineWidth = 1.3; g.stroke();
          g.strokeStyle = 'rgba(150,146,138,.12)'; g.lineWidth = 3; g.stroke();
        }
      }
      return c;
    },
    gravel() {
      return pixels(256, 256, (x, y) => {
        const n = tile(x, y, 256, 256, 18, 3), s = Math.random();
        const k = 0.7 + n * 0.45 + (s - 0.5) * 0.35;
        return [150 * k, 138 * k, 118 * k];
      });
    },
    // Dry plain: sun-bleached grass and dust; the large-scale tint comes from vertex colours.
    grass() {
      return pixels(256, 256, (x, y) => {
        const n = tile(x, y, 256, 256, 10, 4), s = Math.random();
        const blade = s > 0.7 ? (s - 0.7) * 0.9 : 0;
        const k = 0.75 + n * 0.4 + blade;
        return [168 * k, 150 * k, 104 * k];
      });
    },
    sand() {
      return pixels(256, 256, (x, y) => {
        const n = tile(x, y, 256, 256, 14, 4), s = Math.random();
        const k = 0.82 + n * 0.3 + (s - 0.5) * 0.12;
        return [176 * k, 150 * k, 110 * k];
      });
    },
    // Corrugated sheet: vertical ribs, paint and rust streaks.
    corrugated(base, rust) {
      const [R, G, B] = hexRGB(base);
      return pixels(128, 256, (x, y) => {
        const rib = 0.82 + 0.18 * Math.cos((x / 128) * TAU * 8);
        const n = tile(x, y, 128, 256, 8, 3);
        const streak = rust ? Math.max(0, NZ.noise(x * 0.4, y * 0.01) - 0.6) * 1.8 : 0;
        const k = rib * (0.85 + n * 0.25);
        return [R * k * (1 - streak * 0.3) + streak * 60, G * k * (1 - streak * 0.5) + streak * 20, B * k * (1 - streak * 0.7)];
      });
    },
    // Shipping container side: deep trapezoid corrugation, painted, a few dents and rust.
    container(base) {
      const [R, G, B] = hexRGB(base), W = 512, H = 256;
      const c = pixels(W, H, (x, y) => {
        const u = (x / W) * 12 % 1;
        const rib = u < 0.3 ? 0.78 : u < 0.4 ? 0.95 : u < 0.8 ? 1.06 : 0.9;
        const n = tile(x, y, W, H, 9, 3), fade = tile(x + 40, y + 11, W, H, 3, 2);
        // Rust gathers at the bottom rail and weeps down from the roof seam in the rib valleys.
        const weep = u < 0.3 ? Math.max(0, NZ.noise(x * 0.09, 3.1) - 0.55) * Math.max(0, 1 - y / (H * 0.6)) * 2.2 : 0;
        const rust = Math.max(0, tile(x + 9, y + 50, W, H, 20, 3) - 0.62) * 3 + (y > H - 14 ? 0.35 + Math.random() * 0.2 : 0) + weep;
        // Sun-bleached towards the top, dusty towards the foot.
        const k = rib * (0.86 + n * 0.2) * (1.04 - y / H * 0.1) * (0.94 + fade * 0.12);
        const dust = Math.max(0, (y / H - 0.7) / 0.3) * 0.25;
        const p = [R * k * (1 - rust * 0.3) + rust * 70, G * k * (1 - rust * 0.5) + rust * 28, B * k * (1 - rust * 0.6)];
        return [p[0] + (170 - p[0]) * dust, p[1] + (148 - p[1]) * dust, p[2] + (110 - p[2]) * dust];
      });
      const g = c.getContext('2d'), r = RH.rng(base & 0xffff);
      // Dents: a light top edge and a dark lower edge across a few ribs.
      for (let i = 0; i < 3; i++) {
        const x = r() * W, y = H * (0.2 + r() * 0.6), w = 30 + r() * 50, h = 14 + r() * 22;
        const grd = g.createLinearGradient(x, y - h, x, y + h);
        grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.35, 'rgba(255,245,230,.07)');
        grd.addColorStop(0.65, 'rgba(0,0,0,.13)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, TAU); g.fill();
      }
      // Scrapes through the paint to primer.
      for (let i = 0; i < 14; i++) {
        const x = r() * W, y = H * (0.3 + r() * 0.65), L = 8 + r() * 40, a = (r() - 0.5) * 0.5;
        g.strokeStyle = r() < 0.5 ? 'rgba(150,140,124,.35)' : 'rgba(96,48,26,.45)'; g.lineWidth = 0.8 + r() * 1.5;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
      }
      return c;
    },
    // HESCO: tan geotextile with the wire grid over it.
    hesco() {
      return pixels(128, 128, (x, y) => {
        const n = tile(x, y, 128, 128, 10, 3);
        const wire = (x % 32 < 2 || y % 32 < 2) ? 0.55 : 1;
        const bulge = 0.9 + 0.1 * Math.sin((x % 32) / 32 * Math.PI) * Math.sin((y % 32) / 32 * Math.PI);
        const k = (0.8 + n * 0.3) * bulge * wire;
        return [178 * k, 160 * k, 120 * k];
      });
    },
    sandbag() {
      return pixels(128, 128, (x, y) => {
        const row = Math.floor(y / 32), off = row % 2 ? 32 : 0;
        const bx = (x + off) % 64, by = y % 32;
        const edge = Math.min(bx, 64 - bx, by * 2, (32 - by) * 2) / 10;
        const k = (0.55 + Math.min(1, edge) * 0.45) * (0.85 + tile(x, y, 128, 128, 16, 3) * 0.3);
        return [150 * k, 132 * k, 96 * k];
      });
    },
    // Sackcloth for single sandbags: a coarse weave, darker towards the seams.
    sackcloth(base) {
      const [R, G, Bc] = hexRGB(base);
      return pixels(64, 64, (x, y) => {
        const n = tile(x, y, 64, 64, 8, 3);
        const weave = ((x % 4 < 2) !== (y % 4 < 2)) ? 0.94 : 1;
        const seam = Math.min(1, Math.min(x, 63 - x, y, 63 - y) / 7);
        const k = (0.72 + n * 0.32) * weave * (0.7 + 0.3 * seam);
        return [R * k, G * k, Bc * k];
      });
    },
    // Camouflage net: leaf scrim in two greens and tan, with holes.
    camonet() {
      const c = canvas(256, 256), g = c.getContext('2d');
      const r = RH.rng(77);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = ['#4d5536', '#5f6640', '#7a704c', '#3c4430'][Math.floor(r() * 4)];
        const x = r() * 256, y = r() * 256, s = 4 + r() * 9;
        g.beginPath();
        g.moveTo(x, y - s); g.lineTo(x + s * 0.7, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.7, y); g.closePath();
        g.fill();
      }
      g.strokeStyle = 'rgba(30,30,24,.8)'; g.lineWidth = 1;
      for (let i = 0; i < 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
      return c;
    },
    // Chain link fence with a soft alpha.
    chain() {
      const c = canvas(64, 64), g = c.getContext('2d');
      g.strokeStyle = 'rgba(150,150,145,1)'; g.lineWidth = 1.6;
      for (let i = -64; i < 128; i += 16) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke();
        g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke();
      }
      return c;
    },
    // Windows: a grid of dark panes with frames and the odd blind drawn.
    windows(cols, rows, frame, glass) {
      const w = 64 * cols, h = 64 * rows, c = canvas(w, h), g = c.getContext('2d');
      g.fillStyle = frame; g.fillRect(0, 0, w, h);
      const r = RH.rng(cols * 13 + rows);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const x = i * 64 + 8, y = j * 64 + 8;
        const grd = g.createLinearGradient(x, y, x + 48, y + 48);
        grd.addColorStop(0, glass); grd.addColorStop(1, '#0d1418');
        g.fillStyle = grd; g.fillRect(x, y, 48, 48);
        if (r() < 0.4) { g.fillStyle = 'rgba(200,190,160,.8)'; g.fillRect(x, y, 48, 10 + r() * 30); }
        g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x + 4, y + 4, 6, 40);
      }
      return c;
    },
    // Text sign on a coloured board.
    sign(text, bg, fg, w, h) {
      const c = canvas(w || 256, h || 64), g = c.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = fg;
      g.font = `bold ${Math.round(c.height * 0.62)}px "Arial Narrow", Arial, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, c.width / 2, c.height / 2 + 2);
      return c;
    },
  };

  // ---------------------------------------------------------------------------------------------
  // The world
  // ---------------------------------------------------------------------------------------------
  class BaseWorld {
    constructor(THREE, arena) {
      this.THREE = THREE;
      this.arena = arena;
      const kit = (this.kit = RH.makeKit(THREE));
      const scene = (this.scene = new THREE.Scene());
      this.data = arena.layout.base || {};
      this.exposure = 0.82;
      this.far = 3600;
      this.mats = new Map();
      this.texCache = new Map();
      this.anim = [];
      this.uniforms = [];
      // A low western sun: long shadows across the base, warm light on the walls.
      this.sunDir = new THREE.Vector3(-0.62, 0.52, 0.42).normalize();
      this.fogColor = new THREE.Color(0xc9c4b6);
      scene.fog = new THREE.Fog(this.fogColor, 320, 3100);
      scene.background = this.fogColor.clone();
      scene.userData.smokeLight = 1.15;

      this.makeSky();
      this.makeLights();
      this.makeEnv();
      this.makeGround();
      const B = (this.B = RH.makeBatch(kit));
      const G = (this.G = RH.makeBatch(kit)); // no shadows: decals, glass, wires
      // Painted decals (windows, signs, plaques) sit a centimetre or two off their walls; at the far
      // end of a 300 m base that is less than the depth buffer can tell apart, so bias them forward.
      const gAdd = G.add;
      G.add = (geo, mat, ...rest) => {
        if (mat && mat.map && !mat.polygonOffset) Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
        return gAdd.call(G, geo, mat, ...rest);
      };
      this.floors();
      this.solids();
      this.decor();
      this.perimeter();
      this.outskirts();
      B.build(scene);
      G.build(scene, false);
      this.props = this.makeProps();
      if (RH.props) RH.props.dress('base', this);
    }

    // ---- materials ----
    tex(name, make, opts) {
      let t = this.texCache.get(name);
      if (!t) {
        const THREE = this.THREE;
        t = new THREE.CanvasTexture(RH.tune.keep('base ' + name, make));
        t.colorSpace = THREE.SRGBColorSpace;
        if (!opts || opts.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        this.texCache.set(name, t);
      }
      return t;
    }
    surf(name, make, o) {
      const key = 's:' + name;
      let m = this.mats.get(key);
      if (m) return m;
      o = o || {};
      m = new this.THREE.MeshStandardMaterial({ map: this.tex(name, make, o), roughness: o.rough === undefined ? 0.9 : o.rough, metalness: o.metal || 0, color: o.color === undefined ? 0xffffff : o.color, envMapIntensity: ENV });
      if (o.alpha) { m.alphaTest = 0.4; m.side = this.THREE.DoubleSide; m.transparent = false; }
      if (o.side) m.side = this.THREE.DoubleSide;
      if (o.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -40; }
      this.mats.set(key, m);
      return m;
    }
    col(color, rough, metal, opts) {
      const key = 'c:' + color + ':' + rough + ':' + metal + ':' + JSON.stringify(opts || {});
      let m = this.mats.get(key);
      if (!m) {
        m = new this.THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough === undefined ? 0.85 : rough, metalness: metal || 0, envMapIntensity: ENV }, opts || {}));
        this.mats.set(key, m);
      }
      return m;
    }
    glow(color) {
      const key = 'g:' + color;
      let m = this.mats.get(key);
      if (!m) { m = new this.THREE.MeshBasicMaterial({ color, toneMapped: false }); this.mats.set(key, m); }
      return m;
    }
    get P() {
      if (this._p) return this._p;
      const s = (n, f, o) => this.surf(n, f, o);
      this._p = {
        concrete: s('concrete', () => painters.concrete(0x9d998f), { rough: 0.92 }),
        concreteDark: s('concreteDark', () => painters.concrete(0x7d7a72), { rough: 0.95 }),
        concreteWarm: s('concreteWarm', () => painters.concrete(0xb1a78f), { rough: 0.92 }),
        asphalt: s('asphalt', painters.asphalt, { rough: 0.95 }),
        gravel: s('gravel', painters.gravel, { rough: 1 }),
        sand: s('sand', painters.sand, { rough: 1 }),
        tinGrey: s('tinGrey', () => painters.corrugated(0x8d918c, true), { rough: 0.55, metal: 0.45 }),
        tinGreen: s('tinGreen', () => painters.corrugated(0x5e6a4e, true), { rough: 0.6, metal: 0.35 }),
        tinTan: s('tinTan', () => painters.corrugated(0xb2a27c, true), { rough: 0.65, metal: 0.3 }),
        hesco: s('hesco', painters.hesco, { rough: 1 }),
        sandbag: s('sandbag', painters.sandbag, { rough: 1 }),
        camonet: s('camonet', painters.camonet, { rough: 1, alpha: true }),
        chain: s('chain', painters.chain, { rough: 0.6, metal: 0.5, alpha: true }),
        olive: this.col(0x4f5638, 0.75, 0.15),
        oliveDark: this.col(0x3a3f2a, 0.8, 0.15),
        tan: this.col(0xa89470, 0.8, 0.1),
        steel: this.col(0x6c6f70, 0.45, 0.75),
        dark: this.col(0x1d1d1c, 0.9),
        rubber: this.col(0x151515, 0.95),
        white: this.col(0xdad8d0, 0.6),
        red: this.col(0xa42a22, 0.6),
        yellow: this.col(0xd8a822, 0.6),
        wood: this.col(0x7a5e3e, 0.9),
        glass: this.col(0x6f8a96, 0.08, 0.3, { transparent: true, opacity: 0.45, depthWrite: false }),
        glassDark: this.col(0x223038, 0.1, 0.6),
        earth: this.col(0x8a7454, 1),
      };
      // Sun-bleached patches and sand-brown dust banked up the foot of every wall, so the big plain
      // surfaces do not read as one flat colour or one tile repeated.
      const dust = [0.9, 0.78, 0.6];
      for (const [names, o] of [
        [['concrete', 'concreteDark', 'concreteWarm'], { amp: 0.13, scale: 0.22, grime: 0.45, gh: 1.3, tint: dust, rough: 0.12 }],
        [['tinGrey', 'tinGreen', 'tinTan'], { amp: 0.12, scale: 0.3, grime: 0.4, gh: 1.0, tint: dust, rough: 0.3 }],
        [['hesco', 'sandbag'], { amp: 0.1, scale: 0.5, grime: 0.3, gh: 0.6, tint: dust }],
        [['olive', 'oliveDark', 'tan', 'white', 'wood'], { amp: 0.1, scale: 0.35, grime: 0.35, gh: 1.0, tint: dust, rough: 0.15 }],
        [['gravel', 'sand', 'asphalt', 'earth'], { amp: 0.12, scale: 0.12, grime: 0 }],
      ]) for (const n of names) RH.art.weather(this._p[n], o);
      return this._p;
    }

    // ---- sky, light, environment ----
    makeSky() {
      const THREE = this.THREE;
      const u = { uSun: { value: this.sunDir }, uTime: { value: 0 }, uHaze: { value: this.fogColor } };
      this.uniforms.push(u);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3300, 32, 16), new THREE.ShaderMaterial({
        uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; }',
        fragmentShader: `
          uniform vec3 uSun; uniform vec3 uHaze; uniform float uTime; varying vec3 vD;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ s += a*n(p); p = p*2.03 + 1.7; a *= 0.5; } return s; }
          void main(){
            vec3 d = normalize(vD);
            float y = max(d.y, 0.0);
            // Dusty late-afternoon sky: warm haze at the horizon, a deep clear blue overhead.
            vec3 top = vec3(0.20, 0.36, 0.62), mid = vec3(0.56, 0.64, 0.74);
            vec3 c = mix(uHaze, mid, smoothstep(0.0, 0.2, y));
            c = mix(c, top, smoothstep(0.18, 0.95, y));
            float s = max(dot(d, uSun), 0.0);
            c += vec3(1.0, 0.82, 0.55) * (pow(s, 6.0) * 0.4 + pow(s, 48.0) * 0.6) + vec3(8.0, 7.0, 5.5) * smoothstep(0.9994, 0.9998, s);
            // Fair-weather cumulus low over the hills, and high streaks.
            vec2 q = d.xz / (d.y + 0.08);
            float cu = fbm(q * 1.3 + vec2(uTime * 0.006, 0.0));
            cu = smoothstep(0.55, 0.75, cu) * smoothstep(0.03, 0.14, y) * (1.0 - smoothstep(0.4, 0.8, y));
            float lit = 0.75 + 0.35 * pow(s, 2.0);
            c = mix(c, vec3(1.0, 0.95, 0.88) * lit, cu * 0.8);
            float ci = smoothstep(0.58, 0.85, fbm(q * vec2(0.5, 1.8) + vec2(uTime * 0.003, 5.0))) * smoothstep(0.1, 0.4, y);
            c = mix(c, vec3(0.96, 0.94, 0.9), ci * 0.35);
            c = mix(c, uHaze, smoothstep(0.06, -0.03, d.y));
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }));
      dome.frustumCulled = false;
      dome.renderOrder = -10;
      this.scene.add(dome);
      this.dome = dome;
    }

    makeLights() {
      const THREE = this.THREE, scene = this.scene, a = this.arena;
      scene.add(new THREE.HemisphereLight(0xc8d8ea, 0xa08a66, 0.46));
      const sun = new THREE.DirectionalLight(0xffe2b8, 4.4);
      const target = new THREE.Object3D();
      scene.add(target);
      sun.target = target;
      sun.position.copy(this.sunDir).multiplyScalar(320);
      sun.castShadow = true;
      sun.shadow.mapSize.set(4096, 4096);
      const cam = sun.shadow.camera;
      sun.updateMatrixWorld(); target.updateMatrixWorld();
      const look = new THREE.Matrix4().lookAt(sun.position, target.position, new THREE.Vector3(0, 1, 0));
      const inv = look.clone().invert();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const W = a.w * M / 2 + 8, H = a.h * M / 2 + 8;
      for (const x of [-W, W]) for (const z of [-H, H]) for (const y of [0, 58]) {
        const p = new THREE.Vector3(x, y, z).sub(sun.position).applyMatrix4(inv);
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      }
      Object.assign(cam, { left: x0, right: x1, bottom: y0, top: y1, near: 40, far: 800 });
      cam.updateProjectionMatrix();
      sun.shadow.bias = -0.0003;
      sun.shadow.normalBias = 0.03;
      scene.add(sun);
      this.sunLight = sun;
    }

    makeEnv() {
      const THREE = this.THREE, env = new THREE.Scene();
      const geo = new THREE.SphereGeometry(10, 24, 12), col = [];
      const pos = geo.attributes.position, c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) / 10;
        if (y > 0) c.setRGB(0.45 + 0.3 * (1 - y), 0.55 + 0.2 * (1 - y), 0.78, THREE.LinearSRGBColorSpace);
        else c.setRGB(0.5, 0.42, 0.3, THREE.LinearSRGBColorSpace);
        col.push(c.r, c.g, c.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 6.6, 4.8) }));
      sun.position.copy(this.sunDir).multiplyScalar(9);
      env.add(sun);
      this.envScene = env;
    }

    // ---- ground ----
    // Flat where the sim is flat (inside the fence plus a margin), rising to hills far out.
    terrain(x, z) {
      const a = this.arena, hx = a.w * M / 2 + 14, hz = a.h * M / 2 + 14;
      const dx = Math.max(0, Math.abs(x) - hx), dz = Math.max(0, Math.abs(z) - hz);
      const d = Math.hypot(dx, dz);
      if (d <= 0) return 0;
      const ramp = Math.min(1, d / 60);
      const roll = (NZ.fbm(x * 0.006 + 3, z * 0.006 + 7, 4) - 0.45) * 26 * ramp;
      // A ring of hills between 500 and 1200 m, higher to the north and west.
      // Kept outside the airspace so jets never fly through a hillside.
      const r = Math.hypot(x, z), air = this.arena.air, r0 = air ? Math.hypot(air.w, air.h) * M / 2 + 60 : 520;
      const ridge = Math.max(0, r - r0) / 900;
      const hills = Math.pow(Math.min(1.4, ridge), 1.6) * (80 + NZ.fbm(Math.atan2(z, x) * 3 + 11, r * 0.003, 5) * 260);
      return Math.max(-0.5, roll + hills) * (d < 4 ? d / 4 : 1);
    }

    makeGround() {
      const THREE = this.THREE;
      const S = 8000, n = 240;
      const geo = new THREE.PlaneGeometry(S, S, n, n);
      geo.rotateX(-Math.PI / 2);
      // Bunch vertices toward the middle so the base edge is fine and the far hills coarse.
      const pos = geo.attributes.position, uv = geo.attributes.uv, col = new Float32Array(pos.count * 3);
      const warp = (v) => Math.sign(v) * Math.pow(Math.abs(v) / (S / 2), 2.2) * (S / 2);
      for (let i = 0; i < pos.count; i++) {
        const x = warp(pos.getX(i)), z = warp(pos.getZ(i));
        const y = this.terrain(x, z);
        pos.setXYZ(i, x, y, z);
        uv.setXY(i, x / 6, z / 6);
        // Big patches of colour: dry gold grass, dust, darker scrub and rock on the hills.
        const p = NZ.fbm(x * 0.01 + 40, z * 0.01 + 10, 4), q = NZ.fbm(x * 0.05, z * 0.05, 3);
        let r = 0.95 + (p - 0.5) * 0.4, g = 0.92 + (p - 0.5) * 0.35, b = 0.82 + (q - 0.5) * 0.2;
        if (p < 0.42) { r *= 0.78; g *= 0.84; b *= 0.72; }
        if (y > 40) { const k = Math.min(1, (y - 40) / 140); r = r * (1 - k) + 0.72 * k; g = g * (1 - k) + 0.66 * k; b = b * (1 - k) + 0.6 * k; }
        // Worn dust inside the base.
        const inBase = Math.max(Math.abs(x) - (this.arena.w * M / 2), Math.abs(z) - (this.arena.h * M / 2));
        if (inBase < 10) { const k = Math.min(1, (10 - inBase) / 14); r = r * (1 - k) + 1.02 * k; g = g * (1 - k) + 0.9 * k; b = b * (1 - k) + 0.74 * k; }
        col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ map: this.tex('grass', painters.grass), vertexColors: true, roughness: 1, envMapIntensity: ENV * 0.6 });
      RH.art.weather(mat, { amp: 0.1, scale: 0.09, grime: 0, rough: 0 });
      const ground = new THREE.Mesh(geo, mat);
      ground.receiveShadow = true;
      this.scene.add(ground);
    }

    // ---- floors: asphalt, concrete and gravel areas with their markings painted in ----
    floors() {
      const THREE = this.THREE, scene = this.scene;
      // Floors overlap at junctions and under the plaza. Each later floor sits a step above the last,
      // in depth as well as height, so far away the two never fight over the same pixels.
      let lift = 0, rank = 0;
      const all = [];
      RH.eachCopy(this.arena.layout, this.arena.layout.floors, (f) => all.push(f));
      // Is the world point (metres) on some hard floor other than f?
      const onFloor = (f, wx, wz) => all.some((o) => {
        if (o === f || o.kind === 'gravel') return false;
        const a = ((o.a || 0) * Math.PI) / 180, dx = wx - o.x * M, dy = -(wz - o.y * M);
        const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
        return Math.abs(lx) < (o.w * M) / 2 && Math.abs(ly) < (o.h * M) / 2;
      });
      RH.eachCopy(this.arena.layout, this.arena.layout.floors, (f) => {
        lift += 0.0007;
        rank++;
        const w = f.w * M, h = f.h * M;
        const ppm = Math.min(24, 4096 / Math.max(w, h));
        const cw = Math.max(16, Math.round(w * ppm)), ch = Math.max(16, Math.round(h * ppm));
        const c = canvas(cw, ch), g = c.getContext('2d');
        // Base surface, tiled from the shared painter.
        const base = f.kind === 'asphalt' || f.kind === 'runway' ? painters.asphalt() : f.kind === 'gravel' ? painters.gravel() : painters.concrete(0xa9a497, 256, 256);
        const tileM = f.kind === 'gravel' ? 3 : 5;
        const tpx = tileM * ppm;
        for (let x = 0; x < cw; x += tpx) for (let y = 0; y < ch; y += tpx) g.drawImage(base, x, y, tpx + 1, tpx + 1);
        // Large-scale stains and tyre wear.
        const r = RH.rng(Math.abs(Math.round(f.x * 3 + f.y)) + 9);
        for (let i = 0; i < (w * h) / 40; i++) {
          const x = r() * cw, y = r() * ch, s = (1 + r() * 4) * ppm;
          const grd = g.createRadialGradient(x, y, 0, x, y, s);
          const dark = r() < 0.7;
          grd.addColorStop(0, dark ? 'rgba(20,18,15,.22)' : 'rgba(220,210,190,.18)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = grd; g.fillRect(x - s, y - s, s * 2, s * 2);
        }
        if (f.kind === 'concrete') {
          // Slab joints every 5 m.
          g.strokeStyle = 'rgba(40,38,34,.55)'; g.lineWidth = Math.max(1, ppm * 0.03);
          for (let x = 0; x < cw; x += 5 * ppm) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ch); g.stroke(); }
          for (let y = 0; y < ch; y += 5 * ppm) { g.beginPath(); g.moveTo(0, y); g.lineTo(cw, y); g.stroke(); }
          // A few cracks.
          for (let i = 0; i < w * h / 60; i++) {
            let x = r() * cw, y = r() * ch;
            g.strokeStyle = 'rgba(30,28,24,.5)'; g.lineWidth = 1;
            g.beginPath(); g.moveTo(x, y);
            for (let k = 0; k < 6; k++) { x += (r() - 0.5) * ppm * 1.2; y += (r() - 0.5) * ppm * 1.2; g.lineTo(x, y); }
            g.stroke();
          }
        }
        this.markings(g, f, cw, ch, ppm, r);
        if (f.kind !== 'gravel') this.drift(g, f, cw, ch, ppm, r, onFloor);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        const mat = new THREE.MeshStandardMaterial({ map: t, roughness: f.kind === 'concrete' ? 0.9 : 0.95, envMapIntensity: ENV, polygonOffset: true, polygonOffsetFactor: -1 - rank * 0.12, polygonOffsetUnits: -1 - rank * 2 });
        // The base surface repeats every few metres; wide patches of wear hide the repeat.
        RH.art.weather(mat, { amp: 0.11, scale: 0.07, grime: 0, rough: 0.12 });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = -((f.a || 0) * Math.PI) / 180;
        m.position.set(f.x * M, 0.012 + lift, f.y * M);
        m.receiveShadow = true;
        scene.add(m);
        // Kerbs along asphalt roads.
        if (f.kind === 'gravel') return;
      });
    }

    // Sand blown up against the edges of a floor, deeper in some places than others; none where
    // the floor runs on into another road or pad.
    drift(g, f, cw, ch, ppm, r, onFloor) {
      const w = f.w * M, h = f.h * M, a = -((f.a || 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      const world = (u, v) => {
        const lx = u - w / 2, ly = h / 2 - v;
        return [f.x * M + lx * ca - ly * sa, f.y * M - (lx * sa + ly * ca)];
      };
      const edges = [[0, 0, 1, 0, 0, 1, w], [0, h, 1, 0, 0, -1, w], [0, 0, 0, 1, 1, 0, h], [w, 0, 0, 1, -1, 0, h]];
      const sandy = f.kind === 'concrete' ? '192,166,116' : '188,156,104';
      for (const [u0, v0, du, dv, nu, nv, len] of edges) {
        for (let t = 0; t < len; t += 0.22) {
          const u = u0 + du * t, v = v0 + dv * t;
          const [wx, wz] = world(u - nu * 0.4, v - nv * 0.4);
          if (onFloor(f, wx, wz)) continue;
          const depth = 0.1 + Math.pow(NZ.fbm(wx * 0.12 + 5, wz * 0.12 + 9, 3), 2) * 2.6;
          for (let k = 0; k < 3; k++) {
            const d = r() * depth, rad = (0.12 + r() * 0.3) * ppm, al = 0.42 * (1 - d / depth) * (0.6 + r() * 0.4);
            if (al < 0.03) continue;
            g.fillStyle = `rgba(${sandy},${al.toFixed(3)})`;
            g.beginPath();
            g.ellipse((u + nu * d + du * (r() - 0.5) * 0.3) * ppm, (v + nv * d + dv * (r() - 0.5) * 0.3) * ppm, rad * (1.2 + r()), rad, Math.atan2(dv, du), 0, TAU);
            g.fill();
          }
        }
      }
    }

    // Paint the lines for a floor: x across w (east), y across h (south) in canvas pixels.
    markings(g, f, cw, ch, ppm, r) {
      const line = (x0, y0, x1, y1, wM, color, dash) => {
        g.strokeStyle = color; g.lineWidth = wM * ppm;
        g.setLineDash(dash ? dash.map((d) => d * ppm) : []);
        g.beginPath(); g.moveTo(x0 * ppm, y0 * ppm); g.lineTo(x1 * ppm, y1 * ppm); g.stroke();
        g.setLineDash([]);
      };
      const W = cw / ppm, H = ch / ppm;
      const worn = (a) => `rgba(236,232,220,${a})`, yellow = (a) => `rgba(222,178,40,${a})`;
      if (f.lines === 'road') {
        const along = W > H;
        if (along) { line(0, H / 2, W, H / 2, 0.15, yellow(0.8), [3, 4]); line(0, 0.35, W, 0.35, 0.12, worn(0.7)); line(0, H - 0.35, W, H - 0.35, 0.12, worn(0.7)); }
        else { line(W / 2, 0, W / 2, H, 0.15, yellow(0.8), [3, 4]); line(0.35, 0, 0.35, H, 0.12, worn(0.7)); line(W - 0.35, 0, W - 0.35, H, 0.12, worn(0.7)); }
      } else if (f.lines === 'runway') {
        // Edge lines, a dashed centreline, piano-key thresholds and the runway numbers at each end.
        line(0, 0.6, W, 0.6, 0.3, worn(0.85)); line(0, H - 0.6, W, H - 0.6, 0.3, worn(0.85));
        line(8, H / 2, W - 8, H / 2, 0.35, worn(0.85), [6, 5]);
        for (const end of [0, 1]) {
          const x0 = end ? W - 4.5 : 1.5;
          for (let k = 0; k < 8; k++) {
            const y = 1.2 + k * ((H - 2.4) / 8);
            g.fillStyle = worn(0.85); g.fillRect(x0 * ppm, y * ppm, 3 * ppm, ((H - 2.4) / 8 - 0.35) * ppm);
          }
          g.save();
          g.translate((end ? W - 7.5 : 7.5) * ppm, (H / 2) * ppm);
          g.rotate(end ? -Math.PI / 2 : Math.PI / 2);
          g.fillStyle = worn(0.85);
          g.font = `bold ${Math.round(3.2 * ppm)}px "Arial Narrow", Arial, sans-serif`;
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(end ? '27' : '09', 0, 0);
          g.restore();
          // Touchdown zone bars and rubber from landings.
          for (let k = 0; k < 2; k++) {
            const x = end ? W - 12 - k * 3 : 12 + k * 3;
            g.fillRect((x - 0.9) * ppm, (H / 2 - 2.5) * ppm, 1.8 * ppm, 0.6 * ppm);
            g.fillRect((x - 0.9) * ppm, (H / 2 + 1.9) * ppm, 1.8 * ppm, 0.6 * ppm);
          }
          for (let i = 0; i < 40; i++) {
            const x = (end ? W - 16 - r() * 14 : 16 + r() * 14), y = H / 2 + (r() - 0.5) * 2.2;
            g.fillStyle = 'rgba(10,10,10,.18)'; g.fillRect(x * ppm, y * ppm, (3 + r() * 5) * ppm, 0.25 * ppm);
          }
        }
      } else if (f.lines === 'apron') {
        line(W, H / 2, 2, H / 2, 0.2, yellow(0.9));
        g.strokeStyle = yellow(0.9); g.lineWidth = 0.2 * ppm;
        g.strokeRect(1 * ppm, 1 * ppm, (W - 2) * ppm, (H - 2) * ppm);
        g.setLineDash([1 * ppm, 1 * ppm]); g.strokeRect(1.6 * ppm, 1.6 * ppm, (W - 3.2) * ppm, (H - 3.2) * ppm); g.setLineDash([]);
      } else if (f.lines === 'bays') {
        for (let x = 1; x < W; x += 5.5) line(x, 0.5, x, H * 0.55, 0.15, worn(0.7));
        line(0.5, H * 0.55, W - 0.5, H * 0.55, 0.15, worn(0.7));
      } else if (f.lines === 'hazard') {
        // Black and yellow chevron border round the missile pad.
        const b = 0.9;
        g.save();
        g.beginPath(); g.rect(0, 0, cw, ch); g.rect(b * ppm, b * ppm, (W - 2 * b) * ppm, (H - 2 * b) * ppm); g.clip('evenodd');
        for (let k = -H; k < W + H; k += 1.2) { g.fillStyle = 'rgba(214,170,30,.85)'; g.beginPath(); g.moveTo(k * ppm, 0); g.lineTo((k + 0.6) * ppm, 0); g.lineTo((k + 0.6 - H) * ppm, ch); g.lineTo((k - H) * ppm, ch); g.fill(); }
        g.restore();
        g.strokeStyle = 'rgba(30,26,20,.5)'; g.lineWidth = 0.4 * ppm;
        g.beginPath(); g.arc((W / 2) * ppm, (H / 2) * ppm, 4 * ppm, 0, TAU); g.stroke();
        g.beginPath(); g.arc((W / 2) * ppm, (H / 2) * ppm, 2.5 * ppm, 0, TAU); g.fillStyle = 'rgba(20,16,12,.35)'; g.fill();
      } else if (f.lines === 'comet' || f.lines === 'cometbay') {
        const red = (a) => `rgba(158,22,20,${a})`, bay = f.lines === 'cometbay';
        // The red lead-in: a broad stripe with ivory edges, arrowheads down it, the way out to the right (east).
        const x0 = bay ? 5.2 : 0, y = H / 2;
        line(x0, y, W, y, 0.9, red(0.82)); line(x0, y - 0.52, W, y - 0.52, 0.1, worn(0.75)); line(x0, y + 0.52, W, y + 0.52, 0.1, worn(0.75));
        for (let x = x0 + 6; x < W - 3; x += 9) for (const s of [-1, 1]) {
          g.fillStyle = red(0.8); g.beginPath(); g.moveTo((x + 2.2) * ppm, (y + s * 0.75) * ppm); g.lineTo(x * ppm, (y + s * 2.6) * ppm); g.lineTo((x - 0.9) * ppm, (y + s * 2.6) * ppm); g.lineTo((x + 1.3) * ppm, (y + s * 0.75) * ppm); g.fill();
        }
        if (bay) {
          // Where the machine stands: a comet's ring, and the ground in front of the deflector cooked black.
          g.strokeStyle = red(0.8); g.lineWidth = 0.35 * ppm; g.beginPath(); g.arc((W - 7) * ppm, y * ppm, 3.6 * ppm, 0, TAU); g.stroke();
          g.strokeStyle = worn(0.7); g.lineWidth = 0.1 * ppm; g.beginPath(); g.arc((W - 7) * ppm, y * ppm, 3.95 * ppm, 0, TAU); g.stroke();
          const q = g.createRadialGradient(3 * ppm, y * ppm, 0, 3 * ppm, y * ppm, 4.6 * ppm);
          q.addColorStop(0, 'rgba(10,9,9,.85)'); q.addColorStop(0.5, 'rgba(14,12,12,.55)'); q.addColorStop(1, 'rgba(14,12,12,0)');
          g.fillStyle = q; g.fillRect(0, 0, 8 * ppm, ch);
          line(5, 0.6, 5, H - 0.6, 0.18, red(0.85), [0.7, 0.5]);
        } else {
          line(0, 0.35, W, 0.35, 0.16, worn(0.8)); line(0, H - 0.35, W, H - 0.35, 0.16, worn(0.8));
          // Numbers to roll past, burnt rubber, and scorch where the burner is lit.
          g.fillStyle = worn(0.75); g.font = `bold ${Math.round(1.7 * ppm)}px "Arial Narrow", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          for (let i = 1; i * 15 < W; i++) { g.save(); g.translate(i * 15 * ppm, (H - 1.7) * ppm); g.rotate(Math.PI / 2); g.fillText(String(i), 0, 0); g.restore(); }
          for (let i = 0; i < 70; i++) { const s = r() < 0.5 ? -1 : 1; g.fillStyle = `rgba(10,9,9,${0.08 + r() * 0.14})`; g.fillRect(r() * r() * W * 0.7 * ppm, (y + s * 1.12 + (r() - 0.5) * 0.3) * ppm, (3 + r() * 9) * ppm, 0.2 * ppm); }
          for (let i = 0; i < 24; i++) { const x = r() * 14, q = g.createRadialGradient(x * ppm, y * ppm, 0, x * ppm, y * ppm, (1 + r() * 2.4) * ppm); q.addColorStop(0, 'rgba(12,10,10,.2)'); q.addColorStop(1, 'rgba(12,10,10,0)'); g.fillStyle = q; g.fillRect((x - 4) * ppm, 0, 8 * ppm, ch); }
        }
      } else if (f.lines === 'plaza') {
        g.strokeStyle = worn(0.75); g.lineWidth = 0.25 * ppm;
        g.beginPath(); g.arc((W / 2) * ppm, (H / 2) * ppm, Math.min(W, H) * 0.42 * ppm, 0, TAU); g.stroke();
        g.beginPath(); g.arc((W / 2) * ppm, (H / 2) * ppm, Math.min(W, H) * 0.12 * ppm, 0, TAU); g.stroke();
        // A faded compass star.
        g.fillStyle = 'rgba(160,40,30,.35)';
        for (let i = 0; i < 4; i++) {
          g.save(); g.translate((W / 2) * ppm, (H / 2) * ppm); g.rotate((i * Math.PI) / 2);
          g.beginPath(); g.moveTo(0, -Math.min(W, H) * 0.4 * ppm); g.lineTo(0.8 * ppm, 0); g.lineTo(-0.8 * ppm, 0); g.fill(); g.restore();
        }
      }
    }

    // ---- solids ----
    // Each obstacle drawn from its footprint: x along w, z along h (depth), centred.
    at(o) { this.B.at(o.x * M, o.y * M, -(o.a || 0)); this.G.at(o.x * M, o.y * M, -(o.a || 0)); }
    solids() {
      for (const o of this.arena.statics) {
        if (o.bound) continue;
        const r = RH.rng(Math.abs(Math.round(o.x * 31 + o.y * 17)) + 3);
        const fn = this['k_' + o.kind];
        if (fn) { this.at(o); fn.call(this, o, r); }
        else if (!o.circle && o.pts) { this.at(o); this.k_brick(o, r); }
      }
      this.ladders();
      this.B.at(0, 0, 0); this.G.at(0, 0, 0);
    }
    // Every ladder that can be climbed (src/arena.js laddersOf, src/sim.js climb), where the sim has it:
    // two rails from the floor to just over the top, where they bend over to the edge as grab handles,
    // a rung every 0.3 m (the sim's climb cycle steps two at a time), stand-offs to the wall and, up a
    // fuel tank, a safety cage from head height.
    ladders() {
      const THREE = this.THREE, P = this.P, B = this.B;
      for (const L of this.arena.ladders || []) {
        B.at(L.x * M, L.y * M, Math.atan2(L.nx, L.ny));
        const top = L.top * M, face = L.face * M, hw = (L.half + 0.5) * M, rail = top + 0.95;
        for (const sx of [-1, 1]) {
          B.add(new THREE.BoxGeometry(0.055, rail, 0.06), P.steel, sx * hw, rail / 2, 0);
          // Over the top: the rail bends back to the edge.
          B.add(new THREE.BoxGeometry(0.055, 0.055, face + 0.06), P.steel, sx * hw, rail - 0.03, -face / 2);
          B.add(new THREE.BoxGeometry(0.05, 0.95, 0.05), P.steel, sx * hw, top + 0.47, -face + 0.02);
          // Stand-offs bolted to the wall.
          for (let y = 0.9; y < top - 0.3; y += 1.8) B.add(new THREE.BoxGeometry(0.04, 0.05, face), P.steel, sx * hw, y, -face / 2);
        }
        for (let y = 0.3; y < top - 0.05; y += 0.3) B.add(new THREE.CylinderGeometry(0.017, 0.017, hw * 2, 6), P.steel, 0, y, 0, 0, 0, Math.PI / 2);
        if (L.kind === 'fueltank') {
          for (let y = 2.2; y < rail; y += 0.9) B.add(new THREE.TorusGeometry(0.42, 0.018, 4, 14, Math.PI), P.steel, 0, y, 0.12, Math.PI / 2, 0, 0);
          for (const a of [0.35, Math.PI / 2, Math.PI - 0.35]) B.add(new THREE.BoxGeometry(0.03, rail - 2.2, 0.03), P.steel, Math.cos(a) * 0.42, 2.2 + (rail - 2.2) / 2, 0.12 + Math.sin(a) * 0.42);
        }
      }
    }
    dims(o) { return { w: (o.w || 2 * o.r) * M, d: (o.h || 2 * o.r) * M, h: o.height * M, y0: (o.base || 0) * M }; }

    k_brick(o) {
      const { w, d, h } = this.dims(o), P = this.P, B = this.B, kit = this.kit;
      B.add(kit.box(w, h, d, 3), P.concrete, 0, h / 2, 0);
      B.add(kit.box(w + 0.1, 0.12, d + 0.1, 3), P.concreteDark, 0, h + 0.06, 0);
    }
    // Hardened aircraft shelter wall: thick sloped concrete with drip stains.
    k_shelter(o) {
      const { w, d, h } = this.dims(o), P = this.P, B = this.B, kit = this.kit;
      B.add(kit.box(w, h, d, 4), P.concreteDark, 0, h / 2, 0);
      // Buttresses every 3 m along the long side.
      const long = w > d, L = Math.max(w, d);
      for (let s = -L / 2 + 1.5; s < L / 2; s += 3) {
        if (long) B.add(kit.box(0.6, h * 0.8, d + 0.8, 3), P.concrete, s, h * 0.4, 0);
        else B.add(kit.box(w + 0.8, h * 0.8, 0.6, 3), P.concrete, 0, h * 0.4, s);
      }
    }
    // The shelter's vaulted roof, sitting on the walls.
    k_roof(o) {
      const THREE = this.THREE, { w, d, h, y0 } = this.dims(o), P = this.P, B = this.B;
      const span = d, rise = Math.max(1.2, h - y0) * 1.6;
      const shape = [];
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; shape.push([Math.cos(a) * (span / 2 + 0.6), y0 + Math.sin(a) * rise]); }
      for (let i = 16; i >= 0; i--) { const a = (i / 16) * Math.PI; shape.push([Math.cos(a) * (span / 2 - 0.2), y0 - 0.5 + Math.sin(a) * (rise - 0.6)]); }
      const s = new THREE.Shape(); shape.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
      const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 1 });
      g.translate(0, 0, -w / 2);
      // Re-project UVs so the concrete tiles in metres.
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getZ(i) / 4, (pos.getX(i) + pos.getY(i)) / 4);
      B.add(g, P.concrete, 0, 0, 0, 0, Math.PI / 2, 0);
      // On top: a hall gets a steel ridge vent, a shelter a layer of earth that follows the vault's crown.
      const hall = this.arena.statics.some((q) => q.kind === 'hall' && Math.abs(q.x - o.x) < o.w / 2 + 40 && Math.abs(q.y - o.y) < o.h / 2 + 40);
      const R0 = span / 2 + 0.6;
      if (hall) {
        B.add(this.kit.box(w * 0.92, 0.35, 0.7, 2), P.steel, 0, y0 + rise + 0.15, 0);
        B.add(this.kit.box(w * 0.92, 0.06, 1.0, 2), P.steel, 0, y0 + rise + 0.36, 0);
      } else {
        const cap = [];
        const a0 = Math.PI * 0.3, a1 = Math.PI * 0.7;
        for (let i = 0; i <= 12; i++) { const a = a0 + (a1 - a0) * (i / 12); cap.push([Math.cos(a) * (R0 - 0.05), y0 + Math.sin(a) * rise - 0.05]); }
        for (let i = 12; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / 12), lift = 0.35 * Math.sin(((a - a0) / (a1 - a0)) * Math.PI); cap.push([Math.cos(a) * (R0 + lift * 0.4), y0 + Math.sin(a) * rise + lift]); }
        const cs = new THREE.Shape(); cap.forEach((p, i) => (i ? cs.lineTo(p[0], p[1]) : cs.moveTo(p[0], p[1])));
        const cg = new THREE.ExtrudeGeometry(cs, { depth: w * 0.94, bevelEnabled: false, curveSegments: 1 });
        cg.translate(0, 0, -w * 0.47);
        const cp = cg.attributes.position, cu = cg.attributes.uv;
        for (let i = 0; i < cp.count; i++) cu.setXY(i, cp.getZ(i) / 3, cp.getX(i) / 3);
        B.add(cg, P.sand, 0, 0, 0, 0, Math.PI / 2, 0);
      }
    }
    // ---- The Red Hangar -------------------------------------------------------------------------
    get redHangar() {
      if (this._rh) return this._rh;
      this._rh = {
        black: this.surf('concreteBlack', () => painters.concrete(0x3b3834), { rough: 0.88 }),
        blacker: this.surf('concreteBlacker', () => painters.concrete(0x27252a), { rough: 0.9 }),
        red: this.col(0x9c1a18, 0.42, 0.3), ivory: this.col(0xded4bc, 0.55),
      };
      const dust = [0.9, 0.78, 0.6];
      for (const m of [this._rh.black, this._rh.blacker]) RH.art.weather(m, { amp: 0.13, scale: 0.24, grime: 0.55, gh: 1.6, tint: dust, rough: 0.12 });
      RH.art.weather(this._rh.red, { amp: 0.1, scale: 0.4, grime: 0.3, gh: 0.8, tint: dust, rough: 0.2 });
      return this._rh;
    }
    // Its walls: black armoured concrete on a heavy foot, pilasters, a red steel channel along the top.
    k_bastion(o) {
      const { w, d, h } = this.dims(o), P = this.P, Q = this.redHangar, B = this.B, kit = this.kit, S = RH.stock(kit);
      B.add(kit.box(w, h, d, 4), Q.black, 0, h / 2, 0);
      B.add(kit.box(w + 0.16, 0.7, d + 0.16, 3), Q.blacker, 0, 0.35, 0);
      const n = Math.round(w / 3);
      for (let i = 0; i <= n; i++) {
        const x = -w / 2 + 0.35 + ((w - 0.7) * i) / n;
        B.add(kit.box(0.7, h - 0.45, d + 0.24, 3), Q.blacker, x, (h - 0.45) / 2, 0);
        // A steel shoe with its bolts where each one meets the channel.
        B.add(kit.box(0.8, 0.3, d + 0.3), P.steel, x, h - 0.6, 0);
        for (const s of [-1, 1]) for (const e of [-0.26, 0.26]) B.add(new this.THREE.CylinderGeometry(0.045, 0.045, 0.05, 6), P.dark, x + e, h - 0.6, s * (d / 2 + 0.165), Math.PI / 2);
      }
      B.add(kit.box(w + 0.1, 0.34, d + 0.2), Q.red, 0, h - 0.17, 0);
      for (const s of [-1, 1]) {
        B.add(kit.box(w + 0.12, 0.05, 0.08), Q.red, 0, h - 0.36, s * (d / 2 + 0.1));
        // The red line that runs round the whole place at chest height, with its ivory edge.
        B.add(kit.box(w - 0.02, 0.36, 0.03), Q.red, 0, 1.55, s * (d / 2 + 0.005));
        B.add(kit.box(w - 0.02, 0.05, 0.032), Q.ivory, 0, 1.8, s * (d / 2 + 0.005));
      }
      // Ends: sheet-steel armour, scarred by things that have been towed past.
      for (const s of [-1, 1]) { B.add(kit.box(0.06, h - 0.6, d + 0.26), P.steel, s * (w / 2 + 0.06), (h - 0.6) / 2 + 0.1, 0); S.bolts(B, P.dark, s * (w / 2 + 0.095), 1.2, 0, 0.42, 8, 'x', s); S.bolts(B, P.dark, s * (w / 2 + 0.095), 4.6, 0, 0.42, 8, 'x', s); }
    }
    // The slab over it: chamfered shoulders, steel ribs beneath, sand thrown over the top, and the name on the front.
    k_bastionroof(o) {
      const THREE = this.THREE, { w, d, h, y0 } = this.dims(o), P = this.P, Q = this.redHangar, B = this.B, kit = this.kit;
      const H = d / 2;
      // Section across the bay (z, y), drawn out along it.
      const slab = (pts, len, mat, tile) => {
        const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
        const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 1 });
        g.translate(0, 0, -len / 2);
        const p = g.attributes.position, uv = g.attributes.uv;
        for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / tile, (p.getX(i) + p.getY(i)) / tile);
        B.add(g, mat, 0, 0, 0, 0, Math.PI / 2, 0);
      };
      slab([[-H, 7.5], [-H + 1, h], [H - 1, h], [H, 7.5], [H - 1.25, y0 + 0.05], [H - 2.3, 7.3], [-H + 2.3, 7.3], [-H + 1.25, y0 + 0.05]], w, Q.black, 4);
      slab([[-H + 1.3, h - 0.04], [-H + 3, h + 0.34], [0, h + 0.5], [H - 3, h + 0.34], [H - 1.3, h - 0.04]], w * 0.93, P.sand, 3);
      for (let i = 0; i < 6; i++) {
        const x = -w / 2 + 0.8 + ((w - 1.6) * i) / 5;
        B.add(kit.box(0.22, 0.3, d - 4.8), P.steel, x, 7.17, 0);
        for (const s of [-1, 1]) B.add(kit.box(0.22, 0.3, 1.35), P.steel, x, 6.93, s * (H - 1.75), s * 0.64, 0, 0);
      }
      // Long lamps slung between the ribs.
      for (const z of [-2.4, 2.4]) for (let i = 0; i < 5; i++) {
        const x = -w / 2 + 0.8 + ((w - 1.6) * (i + 0.5)) / 5;
        B.add(kit.box(1.5, 0.1, 0.28), P.dark, x, 7.18, z); this.G.add(kit.box(1.4, 0.03, 0.18), this.glow(0xffe2b4), x, 7.115, z);
      }
      // Front beam with a hazard lip, floodlight hoods, and the sign.
      const fx = w / 2;
      B.add(kit.box(0.36, 1.35, d - 2.3), Q.blacker, fx + 0.12, 7.6, 0);
      B.add(kit.box(0.42, 0.14, d - 2.2), Q.red, fx + 0.12, 8.3, 0);
      const hz = this.surf('rhHazard', () => {
        const c = canvas(512, 32), g = c.getContext('2d');
        g.fillStyle = '#1b1918'; g.fillRect(0, 0, 512, 32); g.fillStyle = '#a81e1a';
        for (let x = -32; x < 512; x += 64) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 32, 32); g.lineTo(x + 64, 0); g.lineTo(x + 32, 0); g.fill(); }
        return c;
      }, { rough: 0.6 });
      this.G.add(new THREE.PlaneGeometry(d - 2.4, 0.24), hz, fx + 0.312, 7.05, 0, 0, Math.PI / 2, 0);
      const sign = this.surf('rhSign', () => {
        const W = 1024, Hc = 176, c = canvas(W, Hc), g = c.getContext('2d'), r = RH.rng(31);
        g.fillStyle = '#8f1512'; g.fillRect(0, 0, W, Hc);
        g.strokeStyle = '#ded4bc'; g.lineWidth = 5; g.strokeRect(9, 9, W - 18, Hc - 18);
        // A comet crossing the board from the left, the name in its tail's lee.
        g.fillStyle = '#ded4bc';
        for (const [y1, t] of [[150, 26], [96, 30], [50, 18]]) { g.beginPath(); g.moveTo(236, 88 - t); g.quadraticCurveTo(130, 80, 26, y1); g.quadraticCurveTo(130, 104, 236, 88 + t); g.fill(); }
        g.beginPath(); g.arc(240, 88, 44, 0, TAU); g.fill();
        g.fillStyle = '#8f1512'; g.beginPath();
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, q = i % 2 ? 13 : i % 4 ? 26 : 37; g.lineTo(240 + Math.cos(a) * q, 88 + Math.sin(a) * q); }
        g.fill();
        g.fillStyle = '#ded4bc'; g.font = 'bold 118px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('RED COMET', 648, 94, 660);
        // Sun and sand have been at it.
        for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(60,40,30,${0.1 + r() * 0.3})`; g.fillRect(r() * W, r() * Hc, 1 + r() * 4, 1 + r() * 2); }
        return c;
      }, { rough: 0.55 });
      B.add(kit.box(0.1, 1.06, 5.9), P.steel, fx + 0.34, 7.72, 0);
      this.G.add(new THREE.PlaneGeometry(5.8, 0.997), sign, fx + 0.405, 7.72, 0, 0, Math.PI / 2, 0);
      for (const z of [-2.2, 0, 2.2]) {
        B.add(kit.box(0.7, 0.04, 0.04), P.steel, fx + 0.65, 8.45, z); B.add(kit.box(0.3, 0.1, 0.5), P.dark, fx + 0.95, 8.4, z, 0, 0, -0.5);
      }
    }
    // The blast deflector: a curved steel slab that turns the exhaust up, burnt where it takes it, on plate ribs.
    k_deflector(o) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, Q = this.redHangar, B = this.B, kit = this.kit;
      const lean = (t) => w / 2 - w * 0.6 * (1 - Math.pow(1 - t, 2.2)), N = 14, pts = [];
      for (let i = 0; i <= N; i++) pts.push([lean(i / N), (i / N) * h]);
      for (let i = N; i >= 0; i--) pts.push([lean(i / N) - 0.13, (i / N) * h]);
      const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
      const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 1 });
      g.translate(0, 0, -d / 2);
      const p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getZ(i) / d, p.getY(i) / h);
      const face = this.surf('rhDeflector', () => {
        const W = 1024, H = 448, c = canvas(W, H), g = c.getContext('2d'), r = RH.rng(58);
        g.fillStyle = '#6f6a64'; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? 'rgba(40,36,32,.12)' : 'rgba(170,160,146,.1)'; g.fillRect(r() * W, r() * H, 20 + r() * 120, 1 + r() * 3); }
        // Red and black chevrons along the lip.
        g.fillStyle = '#1b1918'; g.fillRect(0, 0, W, 46); g.fillStyle = '#a81e1a';
        for (let x = -46; x < W; x += 92) { g.beginPath(); g.moveTo(x, 46); g.lineTo(x + 46, 46); g.lineTo(x + 92, 0); g.lineTo(x + 46, 0); g.fill(); }
        // Heat: a blue and straw ring round soot, streaming up the plate.
        const spot = (rad, col, a, sy) => { g.save(); g.translate(W / 2, H * 0.6); g.scale(1, sy); const q = g.createRadialGradient(0, 0, 0, 0, 0, rad); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(0.6, `rgba(${col},${a * 0.6})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(-W / 2, -H, W, H * 2); g.restore(); };
        spot(430, '150,104,58', 0.5, 0.75); spot(330, '66,70,110', 0.5, 0.8); spot(260, '14,12,12', 0.92, 1.1);
        for (let i = 0; i < 90; i++) { const x = W / 2 + (r() + r() - 1) * 300, y = H * (0.3 + r() * 0.3); const q = g.createLinearGradient(0, y, 0, y - 180); q.addColorStop(0, 'rgba(12,10,10,.3)'); q.addColorStop(1, 'rgba(12,10,10,0)'); g.fillStyle = q; g.fillRect(x, y - 180, 6 + r() * 22, 180); }
        // Plate joints and their rivets.
        for (let x = 0; x <= W; x += W / 6) { g.fillStyle = 'rgba(14,12,12,.8)'; g.fillRect(x - 1.5, 0, 3, H); g.fillStyle = 'rgba(190,180,166,.35)'; for (let y = 60; y < H; y += 18) { g.fillRect(x - 10, y, 3, 3); g.fillRect(x + 8, y, 3, 3); } }
        g.fillStyle = 'rgba(14,12,12,.7)'; g.fillRect(0, H * 0.52, W, 3);
        return c;
      }, { rough: 0.5, metal: 0.55 });
      B.add(g, face, 0, 0, 0);
      const rib = new THREE.Shape(); rib.moveTo(-w / 2, 0); rib.lineTo(lean(0.02) - 0.13, 0);
      for (let i = 1; i <= N; i++) rib.lineTo(lean(i / N) - 0.12, (i / N) * h);
      rib.lineTo(lean(1) - 0.24, h); rib.lineTo(-w / 2, 0.4);
      const rg = new THREE.ExtrudeGeometry(rib, { depth: 0.08, bevelEnabled: false, curveSegments: 1 });
      for (let i = 0; i <= 6; i++) B.add(rg, i % 6 ? P.steel : Q.red, 0, 0, -d / 2 + 0.02 + ((d - 0.12) * i) / 6);
      B.add(kit.box(0.16, 0.16, d), P.steel, lean(0.75) - 0.24, h * 0.75, 0);
      B.add(kit.box(0.3, 0.12, d), P.steel, -w / 2 + 0.15, 0.06, 0);
    }
    // T-walls: 1.2 m concrete panels on a wide foot, with lifting eyes.
    k_blast(o, r) {
      const { w, d, h } = this.dims(o), P = this.P, B = this.B, kit = this.kit;
      const long = w >= d, L = long ? w : d, n = Math.max(1, Math.round(L / 1.25)), seg = L / n;
      for (let i = 0; i < n; i++) {
        const s = -L / 2 + seg * (i + 0.5), tilt = (r() - 0.5) * 0.02;
        const pw = seg - 0.05, tk = Math.min(long ? d : w, 0.35);
        if (long) {
          B.add(kit.box(pw, h, tk, 3), i % 5 === 3 ? P.concreteWarm : P.concrete, s, h / 2, 0, tilt, 0, 0);
          B.add(kit.box(pw, 0.5, Math.max(d, 1.3), 3), P.concreteDark, s, 0.25, 0);
          B.add(new this.THREE.TorusGeometry(0.08, 0.025, 6, 10), P.steel, s, h + 0.07, 0);
        } else {
          B.add(kit.box(tk, h, pw, 3), i % 5 === 3 ? P.concreteWarm : P.concrete, 0, h / 2, s, 0, 0, tilt);
          B.add(kit.box(Math.max(w, 1.3), 0.5, pw, 3), P.concreteDark, 0, 0.25, s);
          B.add(new this.THREE.TorusGeometry(0.08, 0.025, 6, 10), P.steel, 0, h + 0.07, s, 0, Math.PI / 2, 0);
        }
      }
    }
    // Control tower: concrete shaft, a wider glass cab with slanted panes, railing, antennas and a beacon.
    k_ctower(o) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, B = this.B, G = this.G, kit = this.kit;
      const cabH = 3.2, shaftH = h - cabH - 0.6;
      B.add(kit.box(w * 0.8, shaftH, d * 0.8, 3), P.concreteWarm, 0, shaftH / 2, 0);
      // Stair windows up the shaft.
      const win = this.surf('towerwin', () => painters.windows(1, 4, '#6a655a', '#5a7480'), { rough: 0.3 });
      G.add(new THREE.PlaneGeometry(1.2, shaftH * 0.7), win, 0, shaftH * 0.5, d * 0.4 + 0.02);
      G.add(new THREE.PlaneGeometry(1.2, shaftH * 0.7), win, 0, shaftH * 0.5, -d * 0.4 - 0.02, 0, Math.PI, 0);
      B.add(kit.box(w * 1.15, 0.5, d * 1.15, 3), P.concreteDark, 0, shaftH + 0.25, 0);
      // Cab: an eight-sided frustum of glass, wider at the top, with mullions.
      const cab = new THREE.CylinderGeometry(w * 0.66, w * 0.56, cabH, 8, 1, true);
      G.add(cab, P.glassDark, 0, shaftH + 0.5 + cabH / 2, 0, 0, Math.PI / 8, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        B.add(kit.box(0.12, cabH, 0.12), P.white, Math.cos(a) * w * 0.61, shaftH + 0.5 + cabH / 2, Math.sin(a) * w * 0.61, 0, -a, 0);
      }
      B.add(new THREE.CylinderGeometry(w * 0.72, w * 0.72, 0.5, 8), P.white, 0, h - 0.35, 0, 0, Math.PI / 8, 0);
      // Railed walkway round the cab.
      B.add(new THREE.CylinderGeometry(w * 0.78, w * 0.78, 0.12, 16), P.steel, 0, shaftH + 0.55, 0);
      B.add(new THREE.TorusGeometry(w * 0.78, 0.03, 4, 24), P.steel, 0, shaftH + 1.5, 0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; B.add(new THREE.CylinderGeometry(0.025, 0.025, 1, 4), P.steel, Math.cos(a) * w * 0.78, shaftH + 1.05, Math.sin(a) * w * 0.78); }
      // Roof gear: antennas, a dish, the rotating beacon.
      B.add(new THREE.CylinderGeometry(0.04, 0.06, 3, 6), P.steel, w * 0.3, h + 1.5, 0);
      B.add(new THREE.CylinderGeometry(0.03, 0.04, 2, 6), P.steel, -w * 0.3, h + 1, d * 0.2);
      B.add(new THREE.SphereGeometry(0.3, 12, 8, 0, TAU, 0, Math.PI / 2), P.white, -w * 0.2, h, -d * 0.25, -0.6, 0, 0);
      this.beacon(o.x * M, h + 0.3, o.y * M);
    }
    beacon(x, y, z) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.35, 12), this.glow(0x9fd8ff));
      lamp.position.y = 0.18; g.add(lamp);
      // No visible beam: in the afternoon sun a light cone only read as a pale blob beside the cab.
      const beam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 6, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0, visible: false, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      beam.rotation.z = Math.PI / 2; beam.position.set(3, 0.2, 0);
      const spin = new THREE.Group(); spin.add(beam); g.add(spin);
      this.scene.add(g);
      this.anim.push((t) => { spin.rotation.y = t * 1.6; });
    }
    // A one-storey brick-and-render block with windows, a door, AC units and a parapet.
    k_hq(o, r) { this.building(o, r, { wall: 0xc8b896, roof: 0x6c6a62, cols: 4, sign: 'OPS' }); }
    k_barracks(o, r) { this.building(o, r, { wall: 0xa8a080, roof: 0x5d6a4e, cols: 6, tin: true }); }
    building(o, r, opt) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, B = this.B, G = this.G, kit = this.kit;
      const wall = this.surf('render' + opt.wall, () => painters.concrete(opt.wall), { rough: 0.95 });
      B.add(kit.box(w, h, d, 3), wall, 0, h / 2, 0);
      B.add(kit.box(w + 0.2, 0.35, d + 0.2, 3), P.concreteDark, 0, 0.17, 0);
      if (opt.tin) {
        // Shallow pitched corrugated roof.
        const roofM = P.tinGreen;
        for (const s of [-1, 1]) B.add(kit.box(w + 0.5, 0.08, d / 2 + 0.4, 1.5), roofM, 0, h + 0.4, s * d / 4, s * 0.22, 0, 0);
        B.add(kit.box(w + 0.5, 0.15, 0.2), P.steel, 0, h + 0.62, 0);
        // Gable ends: close the triangle between the wall top and the pitched roof (it showed sky through).
        const eave = 0.4 - (d / 4) * Math.sin(0.22), ridge = 0.4 + (d / 4 + 0.2) * Math.sin(0.22) - 0.04;
        const gs = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(d / 2, eave), new THREE.Vector2(0, ridge), new THREE.Vector2(-d / 2, eave)]);
        const gable = new THREE.ExtrudeGeometry(gs, { depth: 0.12, bevelEnabled: false });
        for (const s of [-1, 1]) B.add(gable, wall, s * (w / 2) - 0.06 * (s + 1), h - 0.01, 0, 0, Math.PI / 2, 0);
      } else {
        B.add(kit.box(w + 0.15, 0.4, d + 0.15, 3), P.concreteDark, 0, h + 0.1, 0);
        for (let i = 0; i < 2; i++) {
          B.add(kit.box(1.2, 0.8, 0.9), P.white, -w / 4 + i * w / 2, h + 0.7, 0);
          B.add(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 16), P.dark, -w / 4 + i * w / 2, h + 1.12, 0);
        }
      }
      // Windows and a door on both long faces.
      const long = w >= d, L = long ? w : d, D = long ? d : w;
      const win = this.surf('win' + opt.cols, () => painters.windows(1, 1, '#d8d2c0', '#4a6470'), { rough: 0.2, metal: 0.2 });
      const n = Math.max(2, Math.floor(L / 3));
      for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
        const u = -L / 2 + (i + 0.5) * (L / n);
        if (i === Math.floor(n / 2)) {
          // Door with a small canopy and steps.
          const door = P.olive;
          if (long) { B.add(kit.box(1.1, 2.1, 0.1), door, u, 1.05 + 0.2, s * (D / 2 + 0.02)); B.add(kit.box(1.6, 0.08, 0.9), P.steel, u, 2.6, s * (D / 2 + 0.45)); B.add(kit.box(1.6, 0.2, 0.8), P.concrete, u, 0.1, s * (D / 2 + 0.4)); }
          else { B.add(kit.box(0.1, 2.1, 1.1), door, s * (D / 2 + 0.02), 1.25, u); B.add(kit.box(0.9, 0.08, 1.6), P.steel, s * (D / 2 + 0.45), 2.6, u); B.add(kit.box(0.8, 0.2, 1.6), P.concrete, s * (D / 2 + 0.4), 0.1, u); }
          continue;
        }
        if (long) G.add(new THREE.PlaneGeometry(1.2, 1.1), win, u, h * 0.55, s * (D / 2 + 0.015), 0, s > 0 ? 0 : Math.PI, 0);
        else G.add(new THREE.PlaneGeometry(1.2, 1.1), win, s * (D / 2 + 0.015), h * 0.55, u, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      }
      if (opt.sign) {
        const sign = this.surf('sign' + opt.sign, () => painters.sign(opt.sign, '#2c3a2a', '#e8e0c8'), { rough: 0.6 });
        if (long) G.add(new THREE.PlaneGeometry(2.2, 0.55), sign, 0, h - 0.4, D / 2 + 0.03);
      }
    }
    // Fuel tank: white cylinder, ribbed, a domed top, ladder, railing and hazard diamond.
    k_fueltank(o) {
      const THREE = this.THREE, R = o.r * M, h = o.height * M, P = this.P, B = this.B, G = this.G;
      const shell = this.surf('tankshell', () => painters.concrete(0xd8d4c8), { rough: 0.6, metal: 0.2 });
      B.add(new THREE.CylinderGeometry(R, R, h, 32), shell, 0, h / 2, 0);
      for (let k = 1; k < 4; k++) B.add(new THREE.TorusGeometry(R + 0.01, 0.04, 4, 32), P.steel, 0, (h * k) / 4, 0, Math.PI / 2, 0, 0);
      B.add(new THREE.SphereGeometry(R, 32, 8, 0, TAU, 0, 0.35), shell, 0, h - R * Math.cos(0.35), 0);
      B.add(new THREE.TorusGeometry(R, 0.03, 4, 32), P.yellow, 0, h + 0.9, 0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; B.add(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 4), P.yellow, Math.cos(a) * R, h + 0.45, Math.sin(a) * R); }
      // The caged ladder up one side is drawn with the others (ladders(), from arena.ladders).
      const diamond = this.surf('fuelsign', () => {
        const c = canvas(128, 128), g = c.getContext('2d');
        g.translate(64, 64); g.rotate(Math.PI / 4); g.fillStyle = '#c8281e'; g.fillRect(-40, -40, 80, 80); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(-34, -34, 68, 68);
        g.rotate(-Math.PI / 4); g.fillStyle = '#fff'; g.font = 'bold 36px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('3', 0, 4);
        return c;
      }, { alpha: true });
      G.add(new THREE.PlaneGeometry(1.2, 1.2), diamond, 0, h * 0.55, R + 0.02);
      G.add(new THREE.PlaneGeometry(1.2, 1.2), diamond, 0, h * 0.55, -R - 0.02, 0, Math.PI, 0);
      // Pipework to the ground.
      const S = RH.stock(this.kit);
      S.pipe(B, P.steel, [-R + 0.1, 0.3, 0], [-R - 1.4, 0.3, 0], 0.12); S.pipe(B, P.red, [-R - 1.4, 0.3, 0], [-R - 1.8, 0.3, 0], 0.14);
      for (const x of [-R - 1.38, -R - 1.82]) S.bolts(B, P.dark, x, 0.3, 0, 0.18, 8, 'x', x < -R - 1.5 ? -1 : 1);
      B.add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), P.steel, -R - 1.6, 0.6, 0); S.handwheel(B, P.red, -R - 1.6, 0.8, 0, 0.17, Math.PI / 2, 0);
      // Weld seams up the plates, a manhole near the foot, a gauge.
      for (let k = 0; k < 4; k++) for (let j = 0; j < 6; j++) { const a = ((j + (k % 2) * 0.5) / 6) * TAU; B.add(this.kit.box(0.02, h / 4 - 0.1, 0.03), shell, Math.cos(a) * (R + 0.004), (h * (k + 0.5)) / 4, Math.sin(a) * (R + 0.004), 0, -a); }
      const ma = 2.2, mx = Math.cos(ma), mz = Math.sin(ma);
      B.add(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 20), P.steel, mx * R, 0.75, mz * R, 0, -ma, Math.PI / 2);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; B.add(S.bolt, P.dark, mx * (R + 0.09) - mz * Math.cos(a) * 0.27, 0.75 + Math.sin(a) * 0.27, mz * (R + 0.09) + mx * Math.cos(a) * 0.27, 0, -ma, -Math.PI / 2, 1.6, 1.6, 1.6); }
    }
    // Earth berm: a long mound with sloped sides.
    k_berm(o) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P;
      const long = w >= d, L = long ? w : d, D = long ? d : w;
      // A height field over a footprint a little longer and wider than the obstacle: a flat-topped
      // mound across, its ends rounding down to the ground past the obstacle's ends.
      // A thin berm still needs a sloped foot: it widens to at least 0.75x its height.
      const ext = Math.min(D * 0.45, 1.4), spread = Math.max(D * 0.68, h * 0.75), Lv = L + 2 * ext;
      const nL = Math.max(8, Math.round(Lv / 0.8)), nC = 12;
      const g = new THREE.PlaneGeometry(Lv, spread * 2, nL, nC);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position, uv = g.attributes.uv;
      const round = Math.min(L / 2, Math.max(D, spread) * 0.9) + ext;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const t = Math.abs(z) / spread;
        const across = t < 0.28 ? 1 : Math.pow(Math.cos(((t - 0.28) / 0.72) * Math.PI / 2), 1.3);
        const fromEnd = Lv / 2 - Math.abs(x);
        const e = Math.min(1, fromEnd / round);
        const along = Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e)));
        const n = (NZ.fbm(x * 0.45 + o.x * 0.01, z * 0.45 + o.y * 0.01, 3) - 0.5) * 0.35;
        const y = Math.max(0, h * across * along + (across * along > 0.05 ? n * across : 0));
        pos.setY(i, y);
        uv.setXY(i, x / 3, z / 3 + y / 3);
      }
      g.computeVertexNormals();
      this.B.add(g, P.sand, 0, 0, 0, 0, long ? 0 : Math.PI / 2, 0);
    }
    // Maintenance hall walls: corrugated sheet on a concrete plinth with steel columns.
    k_hall(o) {
      const { w, d, h } = this.dims(o), P = this.P, B = this.B, kit = this.kit;
      B.add(kit.box(w, 0.8, d, 3), P.concreteDark, 0, 0.4, 0);
      B.add(kit.box(w * 0.98, h - 0.8, d * 0.98, 1.6), P.tinGrey, 0, 0.8 + (h - 0.8) / 2, 0);
      const long = w >= d, L = long ? w : d;
      for (let s = -L / 2; s <= L / 2 + 0.01; s += 4) {
        if (long) B.add(kit.box(0.25, h + 0.3, d + 0.2), P.steel, s, (h + 0.3) / 2, 0);
        else B.add(kit.box(w + 0.2, h + 0.3, 0.25), P.steel, 0, (h + 0.3) / 2, s);
      }
    }
    k_machine(o) {
      const { w, d, h } = this.dims(o), P = this.P, B = this.B, kit = this.kit;
      B.add(kit.box(w, h * 0.7, d), this.col(0x3f5a4a, 0.6, 0.3), 0, h * 0.35, 0);
      B.add(kit.box(w * 0.4, h * 0.3, d * 0.6), P.steel, w * 0.2, h * 0.85, 0);
      B.add(new this.THREE.CylinderGeometry(0.05, 0.05, d * 1.1, 8), P.steel, -w * 0.2, h * 0.8, 0, Math.PI / 2, 0, 0);
    }
    k_counter(o) {
      // Workshop cabinet: drawers one side and doors the other, a timber top, a toolbox, a vice and oil cans on it.
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, kit = this.kit, S = RH.stock(kit), r = RH.rng(Math.abs(Math.round(o.x + o.y)) + 3);
      const long = w >= d, L = long ? w : d, D = long ? d : w, body = this.col(0x5a5f5c, 0.6, 0.4), B0 = this.B;
      const B = B0;
      if (!long) { // standing along z: the plain cabinet with its edges and handles
        B0.add(kit.box(w, h - 0.06, d), body, 0, (h - 0.06) / 2, 0); B0.add(kit.box(w + 0.05, 0.06, d + 0.05), P.wood, 0, h - 0.03, 0);
        const m = Math.max(2, Math.round(d / 0.7));
        for (const s of [-1, 1]) for (let i = 0; i < m; i++) { const z = -d / 2 + ((i + 0.5) * d) / m; B0.add(kit.box(0.02, h * 0.74, d / m - 0.05), body, s * (w / 2 + 0.006), h * 0.48, z); B0.add(kit.box(0.03, 0.12, 0.025), P.steel, s * (w / 2 + 0.025), h * 0.62, z + (d / m) * 0.36); }
        return;
      }
      B.add(kit.box(L - 0.04, 0.09, D - 0.08), P.dark, 0, 0.045, 0);
      B.add(kit.box(L, h - 0.15, D), body, 0, 0.09 + (h - 0.15) / 2, 0);
      const nb = Math.max(3, Math.round(D / 0.2));
      for (let i = 0; i < nb; i++) B.add(kit.box(L + 0.05, 0.06, (D + 0.05) / nb - 0.005), P.wood, 0, h - 0.03 + (r() - 0.5) * 0.004, ((i + 0.5) / nb - 0.5) * (D + 0.05));
      const n = Math.max(2, Math.round(L / 0.65)), cw = (L - 0.06) / n;
      for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
        const x = -L / 2 + 0.03 + (i + 0.5) * cw, z = s * (D / 2 + 0.006), H = h - 0.24;
        if ((i + (s > 0 ? 0 : 1)) % 2) {
          B.add(kit.box(cw - 0.04, H, 0.024), body, x, 0.13 + H / 2, z);
          B.add(kit.box(0.022, 0.14, 0.03), P.steel, x + cw * 0.36, 0.13 + H * 0.6, z + s * 0.024);
          for (let k = 0; k < 4; k++) B.add(kit.box(cw * 0.4, 0.016, 0.02), P.dark, x, 0.24 + k * 0.035, z + s * 0.01, s * 0.5);
        } else for (let k = 0; k < 4; k++) {
          B.add(kit.box(cw - 0.04, H / 4 - 0.018, 0.024), body, x, 0.13 + (k + 0.5) * (H / 4), z + (k === 2 ? s * 0.03 : 0));
          B.add(kit.box(cw * 0.42, 0.022, 0.03), P.steel, x, 0.13 + (k + 0.62) * (H / 4), z + s * (k === 2 ? 0.054 : 0.024));
        }
      }
      // Toolbox with a lid, tray and handle.
      const tx = -L * 0.3, red = this.col(0xb02a22, 0.5);
      B.add(kit.box(0.5, 0.2, 0.26), red, tx, h + 0.1, 0); B.add(kit.box(0.51, 0.07, 0.27), red, tx, h + 0.235, 0);
      B.add(kit.box(0.46, 0.012, 0.27), P.dark, tx, h + 0.198, 0);
      for (const e of [-1, 1]) { B.add(kit.box(0.04, 0.06, 0.02), P.steel, tx + e * 0.15, h + 0.2, 0.14); B.add(kit.box(0.02, 0.05, 0.03), P.steel, tx + e * 0.1, h + 0.29, 0); }
      B.add(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), P.dark, tx, h + 0.315, 0, 0, 0, Math.PI / 2);
      // Vice, a rag, cans.
      const vx = L * 0.33;
      B.add(kit.box(0.14, 0.04, 0.18), P.dark, vx, h + 0.02, 0.02); B.add(kit.box(0.1, 0.12, 0.09), P.steel, vx, h + 0.09, -0.02); B.add(kit.box(0.15, 0.05, 0.035), P.steel, vx, h + 0.15, 0.03); B.add(kit.box(0.15, 0.1, 0.035), P.steel, vx, h + 0.125, 0.09);
      S.pipe(B, P.steel, [vx, h + 0.08, 0], [vx, h + 0.08, 0.2], 0.013, { flange: false }); S.pipe(B, P.steel, [vx - 0.08, h + 0.08, 0.2], [vx + 0.08, h + 0.08, 0.2], 0.007, { flange: false });
      B.add(new THREE.CylinderGeometry(0.05, 0.05, 0.15, 14), P.yellow, L * 0.1, h + 0.075, -D * 0.22); B.add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 14), P.steel, L * 0.1 + 0.13, h + 0.06, -D * 0.18);
      B.add(kit.box(0.22, 0.014, 0.03), P.steel, 0, h + 0.007, D * 0.14, 0, 0.6);
    }
    k_bench(o) {
      // Folding camp table: boards in a steel edge, crossed legs with stretchers, a mess tin, mugs and a map left on it.
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, B0 = this.B, kit = this.kit, S = RH.stock(kit);
      const long = w >= d, L = long ? w : d, D = long ? d : w, q = long ? 0 : Math.PI / 2;
      const put = (g, m, x, y, z, ry) => B0.add(g, m, long ? x : z, y, long ? z : -x, 0, q + (ry || 0));
      const bar = (a, b, R) => S.pipe(B0, P.steel, long ? a : [a[2], a[1], -a[0]], long ? b : [b[2], b[1], -b[0]], R, { flange: false });
      const n = Math.max(2, Math.round(D / 0.18));
      for (let i = 0; i < n; i++) put(kit.box(L - 0.03, 0.045, D / n - 0.008), P.wood, 0, h, ((i + 0.5) / n - 0.5) * D);
      for (const s of [-1, 1]) {
        put(kit.box(L, 0.05, 0.02), P.steel, 0, h - 0.004, s * (D / 2 + 0.004)); put(kit.box(0.02, 0.05, D), P.steel, s * L / 2, h - 0.004, 0);
        const x = s * (L / 2 - 0.22);
        for (const e of [-1, 1]) bar([x, 0.01, e * D * 0.42], [x, h - 0.02, -e * D * 0.38], 0.02);
        for (const e of [-1, 1]) put(kit.box(0.05, 0.02, 0.07), P.dark, x, 0.01, e * D * 0.42);
        bar([x - s * 0.02, h * 0.5, 0], [0, h - 0.03, 0], 0.013);
      }
      bar([-L / 2 + 0.22, h * 0.5, 0], [L / 2 - 0.22, h * 0.5, 0], 0.013);
      put(kit.box(0.2, 0.06, 0.13), P.steel, L * 0.22, h + 0.052, D * 0.1, 0.4);
      for (const e of [0, 1]) put(new THREE.CylinderGeometry(0.038, 0.035, 0.085, 14), e ? P.olive : P.steel, L * 0.08 + e * 0.1, h + 0.065, -D * 0.2 + e * 0.07);
      put(kit.box(0.42, 0.003, 0.3), this.col(0xcfc7a4, 0.95), -L * 0.2, h + 0.026, 0, 0.15);
    }
    k_generator(o) {
      const { w, d, h } = this.dims(o);
      this.genset(w, d, h);
    }
    genset(w, d, h) {
      const P = this.P, B = this.B, kit = this.kit, S = RH.stock(kit), skid = 0.2, bh = h - skid - 0.1, y = skid + bh / 2;
      const grille = this.surf('grille', () => painters.corrugated(0x2a2c28), { rough: 0.7, metal: 0.5 });
      // Skid with fork pockets, the canopy with its panel seams, doors, hinges and louvres, a drip rail and a lid.
      for (const s of [-1, 1]) B.add(kit.box(w, 0.16, 0.12), P.steel, 0, 0.08, s * (d / 2 - 0.07));
      for (const s of [-1, 1]) B.add(kit.box(0.14, 0.14, d - 0.1), P.dark, s * w * 0.28, 0.09, 0);
      B.add(kit.box(w * 0.99, 0.05, d * 0.98), P.dark, 0, skid - 0.02, 0);
      B.add(kit.box(w * 0.95, bh, d * 0.9, 1), P.olive, 0, y, 0);
      B.add(kit.box(w * 0.98, 0.07, d * 0.95), P.olive, 0, h - 0.09, 0);
      B.add(kit.box(w * 0.9, 0.05, d * 0.85), P.olive, 0, h - 0.035, 0);
      const n = Math.max(2, Math.round(w / 0.75)), dw = (w * 0.9) / n;
      for (const s of [-1, 1]) {
        const z = s * (d * 0.45 + 0.008);
        for (let i = 0; i < n; i++) {
          const x = -w * 0.45 + (i + 0.5) * dw;
          B.add(kit.box(dw - 0.035, bh * 0.9, 0.03), P.olive, x, y, z);
          for (const e of [-1, 1]) B.add(kit.box(0.03, 0.09, 0.02), P.dark, x - dw / 2 + 0.05, y + e * bh * 0.32, z + s * 0.02);
          B.add(kit.box(0.035, 0.11, 0.03), P.steel, x + dw / 2 - 0.08, y, z + s * 0.022);
          if (i === n - 1) {
            // Control panel: a dark plate with gauges, breakers, lamps and an emergency stop.
            B.add(kit.box(dw * 0.62, bh * 0.36, 0.02), P.dark, x, y + bh * 0.2, z + s * 0.018);
            for (const e of [-1, 1]) S.gauge(B, x + e * dw * 0.17, y + bh * 0.27, z + s * 0.03, 0.055, s > 0 ? 0 : Math.PI, P.steel);
            for (let k = 0; k < 4; k++) B.add(kit.box(0.025, 0.045, 0.02), k ? P.steel : P.red, x - dw * 0.2 + k * 0.06, y + bh * 0.1, z + s * 0.035);
            B.add(new this.THREE.CylinderGeometry(0.028, 0.028, 0.03, 12), P.red, x + dw * 0.2, y + bh * 0.1, z + s * 0.035, Math.PI / 2);
          } else for (let k = 0; k < 6; k++) B.add(kit.box(dw * 0.66, 0.03, 0.035), P.dark, x, y - bh * 0.32 + k * 0.055, z + s * 0.018, s * 0.6);
        }
        B.add(kit.box(0.03, bh * 0.72, d * 0.66), grille, s * w * 0.48, y, 0);
        for (let k = 0; k < 7; k++) B.add(kit.box(0.045, 0.025, d * 0.68), P.dark, s * w * 0.485, y - bh * 0.3 + k * bh * 0.1, 0, 0, 0, -s * 0.5);
        // Lifting eyes on the roof.
        B.add(new this.THREE.TorusGeometry(0.05, 0.014, 6, 14), P.steel, s * w * 0.34, h + 0.03, 0);
      }
      // Exhaust: a silencer lying on the roof, the pipe up with a rain flap; the filler cap.
      B.add(new this.THREE.CylinderGeometry(0.1, 0.1, w * 0.34, 16), P.dark, w * 0.12, h + 0.1, d * 0.22, 0, 0, Math.PI / 2);
      for (const e of [-1, 1]) B.add(new this.THREE.CylinderGeometry(0.108, 0.108, 0.03, 16), P.steel, w * 0.12 + e * w * 0.12, h + 0.1, d * 0.22, 0, 0, Math.PI / 2);
      S.pipe(B, P.dark, [w * 0.3, h + 0.1, d * 0.22], [w * 0.3, h + 0.5, d * 0.22], 0.05, { trim: P.steel });
      B.add(new this.THREE.CylinderGeometry(0.06, 0.06, 0.012, 12), P.steel, w * 0.3 + 0.02, h + 0.53, d * 0.22, 0, 0, -0.5);
      B.add(new this.THREE.CylinderGeometry(0.06, 0.065, 0.05, 14), P.red, -w * 0.3, h + 0.01, -d * 0.2);
    }
    // Shipping containers: corrugated sides, door end with locking bars, corner castings.
    k_container(o, r) { this.container(o, r, 1); }
    k_container2(o, r) { this.container(o, r, 2); }
    container(o, r, stack) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), B = this.B, kit = this.kit;
      const long = w >= d, L = long ? w : d, D = long ? d : w;
      const cols = [0x6a4a34, 0x3f5a6a, 0x5a6a3c, 0x8a3a2a, 0x2f4a3a, 0x9a7a3a];
      const hh = h / stack;
      for (let k = 0; k < stack; k++) {
        const c = cols[Math.floor(r() * cols.length)];
        const side = this.surf('cont' + c, () => painters.container(c), { rough: 0.7, metal: 0.3 });
        RH.art.weather(side, { amp: 0.12, scale: 0.3, grime: 0.35, gh: 0.9, tint: [0.9, 0.78, 0.6], rough: 0.25 });
        const g = new THREE.BoxGeometry(L - 0.06, hh - 0.04, D - 0.06);
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (L / 2.5), uv.getY(i));
        const y = k * hh + hh / 2, yaw = long ? 0 : Math.PI / 2, off = k ? (r() - 0.5) * 0.3 : 0;
        B.add(g, side, off, y, 0, 0, yaw, 0);
        // Door bars at one end and corner castings.
        for (let b = 0; b < 4; b++) {
          const z = -D / 2 + 0.35 + b * ((D - 0.7) / 3);
          const p = long ? [L / 2, z] : [z, L / 2];
          B.add(new THREE.CylinderGeometry(0.025, 0.025, hh - 0.2, 5), this.P.steel, p[0] + (long ? 0.02 : 0), y, p[1] + (long ? 0 : 0.02));
        }
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const sy of [-1, 1]) {
          const p = long ? [sx * (L / 2 - 0.08), sz * (D / 2 - 0.08)] : [sz * (D / 2 - 0.08), sx * (L / 2 - 0.08)];
          B.add(kit.box(0.18, 0.12, 0.18), this.P.dark, p[0], y + sy * (hh / 2 - 0.06), p[1]);
        }
      }
    }
    // HESCO bastions: wire cages of sand, ~1 m cubes in a row, slightly bulged and sagging.
    k_hesco(o, r) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, B = this.B;
      const long = w >= d, L = long ? w : d, D = long ? d : w, n = Math.max(1, Math.round(L / 1.05)), seg = L / n;
      for (let i = 0; i < n; i++) {
        const s = -L / 2 + seg * (i + 0.5), sag = r() * 0.08;
        const g = new THREE.BoxGeometry(seg - 0.04, h - sag, D, 2, 2, 2);
        const pos = g.attributes.position;
        for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k); const b = 1 + 0.04 * (1 - Math.abs(y) / (h / 2)); pos.setXYZ(k, x * b, y, z * b); }
        g.computeVertexNormals();
        if (long) B.add(g, P.hesco, s, (h - sag) / 2, 0); else B.add(g, P.hesco, 0, (h - sag) / 2, s, 0, Math.PI / 2, 0);
        // Sand showing on top.
        if (long) B.add(new THREE.BoxGeometry(seg - 0.1, 0.05, D - 0.1), P.sand, s, h - sag - 0.03, 0);
        else B.add(new THREE.BoxGeometry(D - 0.1, 0.05, seg - 0.1), P.sand, 0, h - sag - 0.03, s);
      }
    }
    // Military cargo truck: cab, canvas-covered bed, six wheels.
    k_truck(o, r) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, B = this.B, G = this.G, kit = this.kit;
      const long = w >= d, L = long ? w : d, D = long ? d : w;
      const yaw = long ? 0 : Math.PI / 2;
      const put = (g, m, x, y, z, rx, ry, rz, sx, sy, sz) => {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        B.add(g, m, x * c + z * s, y, -x * s + z * c, rx, (ry || 0) + yaw, rz, sx, sy, sz);
      };
      const canvasM = this.col(0x6a6844, 1);
      // Chassis rails and bumper.
      put(new THREE.BoxGeometry(L * 0.98, 0.28, D * 0.7), P.dark, 0, 0.92, 0);
      put(new THREE.BoxGeometry(0.18, 0.3, D * 0.96), P.dark, L * 0.49, 0.82, 0);
      // Cab: a box with a sloped windscreen, the bonnet out in front of it lower down.
      put(new THREE.BoxGeometry(L * 0.19, 1.55, D * 0.96), P.olive, L * 0.305, 1.83, 0);
      put(new THREE.BoxGeometry(0.06, 0.62, D * 0.8), P.glassDark, L * 0.4 + 0.02, 2.15, 0, 0, 0, -0.12);
      for (const sd of [-1, 1]) put(new THREE.BoxGeometry(L * 0.1, 0.5, 0.04), P.glassDark, L * 0.31, 2.15, sd * (D * 0.48 + 0.01));
      put(new THREE.BoxGeometry(L * 0.1, 0.8, D * 0.86), P.olive, L * 0.45, 1.46, 0);
      put(new THREE.BoxGeometry(0.05, 0.5, D * 0.6), P.dark, L * 0.5 + 0.01, 1.4, 0);
      for (const sd of [-1, 1]) {
        put(new THREE.BoxGeometry(0.06, 0.2, 0.32), this.glow(0xfff0c0), L * 0.5 + 0.02, 1.62, sd * D * 0.34);
        // Mudguards over the front wheels and a fuel tank under the cab door.
        put(new THREE.BoxGeometry(1.2, 0.08, 0.5), P.olive, L * 0.33, 1.1, sd * (D / 2 - 0.18));
        put(new THREE.CylinderGeometry(0.22, 0.22, 0.9, 12), P.steel, L * 0.22, 0.95, sd * (D / 2 - 0.25), 0, 0, Math.PI / 2);
      }
      // Bed: drop sides, then a canvas tilt with straight sides and a low arch over hoops, along the truck.
      put(new THREE.BoxGeometry(L * 0.6, 0.55, D), P.olive, -L * 0.17, 1.32, 0);
      put(new THREE.BoxGeometry(L * 0.6, 0.75, D * 0.98), canvasM, -L * 0.17, 1.95, 0);
      const tarp = new THREE.CylinderGeometry(D * 0.49, D * 0.49, L * 0.6, 14, 1, false, 0, Math.PI);
      tarp.scale(0.55, 1, 1);
      put(tarp, canvasM, -L * 0.17, 2.32, 0, 0, 0, Math.PI / 2);
      for (const x of [-L * 0.45, -L * 0.17, L * 0.11]) put(new THREE.TorusGeometry(D * 0.49, 0.025, 4, 12, Math.PI), canvasM, x, 2.32, 0, 0, Math.PI / 2, 0, 1, 0.55, 1);
      for (const x of [L * 0.33, -L * 0.12, -L * 0.34]) for (const sd of [-1, 1]) {
        put(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 16), P.rubber, x, 0.5, sd * (D / 2 - 0.16), Math.PI / 2, 0, 0);
        put(new THREE.CylinderGeometry(0.24, 0.24, 0.38, 10), P.steel, x, 0.5, sd * (D / 2 - 0.16), Math.PI / 2, 0, 0);
      }
    }
    k_jersey(o) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, B = this.B;
      const long = w >= d, L = long ? w : d, D = long ? d : w;
      const prof = [[-D / 2, 0], [D / 2, 0], [D / 2, 0.08], [D * 0.3, 0.3], [D * 0.18, h], [-D * 0.18, h], [-D * 0.3, 0.3], [-D / 2, 0.08]];
      const s = new THREE.Shape(); prof.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
      const n = Math.max(1, Math.round(L / 2));
      const at = (g, m, u, y, v) => B.add(g, m, long ? u : v, y, long ? -v : u, 0, long ? 0 : -Math.PI / 2);
      for (let i = 0; i < n; i++) {
        const g = new THREE.ExtrudeGeometry(s, { depth: L / n - 0.05 - 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 2 });
        g.translate(0, 0, -L / 2 + i * (L / n) + 0.015);
        // Reflectors, lifting loops of rebar, and a pin joining each block to the next.
        const mid = -L / 2 + (i + 0.5) * (L / n);
        for (const e of [-1, 1]) {
          at(this.kit.box(0.14, 0.05, 0.015), this.col(0xd8781c, 0.35), mid + e * L / n * 0.3, h * 0.72, e * (D * 0.2 + 0.006));
          at(new THREE.TorusGeometry(0.045, 0.01, 6, 12, Math.PI), P.steel, mid + e * L / n * 0.28, h - 0.004, 0);
        }
        if (i) { at(new THREE.CylinderGeometry(0.02, 0.02, h * 0.72, 8), P.steel, mid - L / n / 2 - 0.022, h * 0.42, 0); }
        const uv = g.attributes.uv, pos = g.attributes.position;
        for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getZ(k) / 2, pos.getY(k) / 2);
        B.add(g, i % 2 ? P.concrete : this.surf('jerseyStripe', () => painters.concrete(0xb8b4a8), { rough: 0.9 }), 0, 0, 0, 0, long ? Math.PI / 2 : 0, 0);
      }
    }
    // Sandbag wall: staggered rows of single bags, each a little pillow, the courses stepping in.
    k_sandbag(o, r) {
      const { w, d, h } = this.dims(o);
      const long = w >= d;
      this.bags(long ? w : d, long ? d : w, h, 0, 0, 0, long ? 0 : Math.PI / 2, r);
    }
    // One unit bag: a box pinched at the ends and edges, puffed in the middle.
    bagGeo(k) { return RH.stock(this.kit).sack(k || 0, true); }
    // Fills a wall of length L (x), depth D (z) and height H with bags, centred on (x, y0, z), turned by yaw.
    bags(L, D, H, x, y0, z, yaw, r, opt) {
      const THREE = this.THREE, B = this.B;
      if (!this._bagMats) this._bagMats = [0xa8946a, 0x9c8a64, 0xb09c74].map((c) => this.surf('sack' + c, () => painters.sackcloth(c), { rough: 1 }));
      const mats = this._bagMats, rnd = r || Math.random, bend = [0, 1, 2, 3].map((k) => this.bagGeo(k));
      const rows = Math.max(1, Math.round(H / 0.15)), bh = H / rows;
      const nD = Math.max(1, Math.round(D / 0.4)), bd = D / nD;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (let k = 0; k < rows; k++) {
        const odd = k % 2 === 1, step = Math.min(0.04 * k, D * 0.12);
        const nL = Math.max(1, Math.round(L / 0.58)), bl = L / nL;
        const n = odd && nL > 1 ? nL - 1 : nL, start = -L / 2 + (odd && nL > 1 ? bl : bl / 2);
        for (let j = 0; j < nD; j++) {
          const zz = -D / 2 + bd * (j + 0.5);
          // The top course of a deep wall leaves the middle bags out only if asked (parapets).
          if (opt && opt.rim && k === rows - 1 && nD > 2 && j > 0 && j < nD - 1) continue;
          const zs = zz * (1 - step / Math.max(D, 0.01));
          for (let i = 0; i < n; i++) {
            const xx = start + i * bl;
            const lx = xx + (rnd() - 0.5) * 0.04, lz = zs + (rnd() - 0.5) * 0.03, ly = y0 + bh * (k + 0.5) - bh * 0.06;
            B.add(bend[(i + k * 3 + j) & 3], mats[Math.floor(rnd() * mats.length)], x + lx * c + lz * s, ly, z - lx * s + lz * c,
              (rnd() - 0.5) * 0.06, yaw + (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.05, bl * 0.97, bh * 1.12, bd * 0.96);
          }
        }
      }
    }
    // Watchtower: four steel legs, a sandbagged cabin with a tin roof, ladder and searchlight.
    k_wtower(o) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, B = this.B, kit = this.kit;
      const deck = h - 2.6;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        B.add(new THREE.CylinderGeometry(0.08, 0.1, deck, 6), P.steel, sx * w * 0.42, deck / 2, sz * d * 0.42, sz * 0.03, 0, -sx * 0.03);
      }
      for (let y = 1.5; y < deck; y += 2) for (const s of [-1, 1]) {
        B.add(new THREE.CylinderGeometry(0.03, 0.03, w * 1.15, 4), P.steel, 0, y, s * d * 0.42, 0.6, 0, Math.PI / 2);
        B.add(new THREE.CylinderGeometry(0.03, 0.03, d * 1.15, 4), P.steel, s * w * 0.42, y, 0, Math.PI / 2, 0, 0.6);
      }
      B.add(kit.box(w + 0.4, 0.15, d + 0.4), P.wood, 0, deck, 0);
      // Sandbag parapet and the cabin.
      const rr = RH.rng(Math.abs(Math.round(o.x * 7 + o.y * 3)) + 5);
      for (const s of [-1, 1]) {
        this.bags(w + 0.4, 0.38, 1.0, 0, deck + 0.07, s * (d / 2 + 0.05), 0, rr);
        this.bags(d - 0.36, 0.38, 1.0, s * (w / 2 + 0.05), deck + 0.07, 0, Math.PI / 2, rr);
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(kit.box(0.1, 2.4, 0.1), P.wood, sx * w / 2, deck + 1.2, sz * d / 2);
      B.add(kit.box(w + 0.8, 0.08, d + 0.8, 1.5), P.tinGreen, 0, h - 0.1, 0, 0.08, 0, 0);
      // Its ladder is drawn with the others (ladders(), from arena.ladders), up to the roof.
      // Searchlight that sweeps slowly.
      const THREEg = new THREE.Group();
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.4, 12), P.dark);
      sl.rotation.z = Math.PI / 2;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 12), this.glow(0xfff4d8));
      lens.position.x = 0.21; lens.rotation.y = Math.PI / 2;
      THREEg.add(sl, lens);
      THREEg.position.set(o.x * M, deck + 1.25, o.y * M);
      this.scene.add(THREEg);
      const ph = o.x * 0.01;
      this.anim.push((t) => { THREEg.rotation.y = Math.sin(t * 0.25 + ph) * 1.4 + ph; });
    }
    // Lattice radio mast with guy wires and aircraft warning lights.
    k_mast(o) {
      // A flag uses a thin mast obstacle for its pole and draws the pole itself: no radio lattice round it.
      if ((this.arena.decor || []).some((d) => d.kind === 'flag' && Math.hypot(d.x - o.x, d.y - o.y) < 30)) return;
      const THREE = this.THREE, h = o.height * M, P = this.P, B = this.B, G = this.G;
      const W = 0.5;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        B.add(new THREE.CylinderGeometry(0.035, 0.035, h, 4), P.red, Math.cos(a) * W * 0.5, h / 2, Math.sin(a) * W * 0.5);
      }
      for (let y = 0.6; y < h; y += 1.2) B.add(new THREE.TorusGeometry(W * 0.5, 0.015, 3, 3), y % 2.4 < 1.2 ? P.white : P.red, 0, y, 0, Math.PI / 2, 0, 0);
      const lights = [];
      for (const y of [h * 0.5, h]) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2010, toneMapped: false }));
        l.position.set(o.x * M, y + 0.1, o.y * M);
        this.scene.add(l); lights.push(l);
      }
      this.anim.push((t) => { const on = Math.floor(t * 0.8 + o.x) % 2 === 0; for (const l of lights) l.visible = on; });
      // Guy wires.
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5, R = h * 0.45;
        const p0 = new THREE.Vector3(0, h * 0.85, 0), p1 = new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R);
        const len = p0.distanceTo(p1), mid = p0.clone().add(p1).multiplyScalar(0.5);
        const g = new THREE.CylinderGeometry(0.01, 0.01, len, 3);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
        const e = new THREE.Euler().setFromQuaternion(q);
        G.add(g, P.steel, mid.x, mid.y, mid.z, e.x, e.y, e.z);
        B.add(new THREE.BoxGeometry(0.4, 0.3, 0.4), P.concrete, p1.x, 0.15, p1.z);
      }
    }
    // Radar dome: a white geodesic ball on a concrete drum.
    k_radome(o) {
      const THREE = this.THREE, R = o.r * M, h = o.height * M, P = this.P, B = this.B;
      const drum = h - R * 1.4;
      B.add(new THREE.CylinderGeometry(R * 0.85, R * 0.9, drum, 24), P.concreteWarm, 0, drum / 2, 0);
      const dome = new THREE.IcosahedronGeometry(R, 2);
      B.add(dome, this.col(0xe8e6de, 0.5, 0, { flatShading: true }), 0, drum + R * 0.4, 0);
      B.add(new THREE.BoxGeometry(1, 2.1, 0.1), P.olive, 0, 1.05, R * 0.87);
    }
    // Bunker: sloped concrete with a firing slit, sandbags on top and an entrance.
    k_bunker(o) {
      const THREE = this.THREE, { w, d, h } = this.dims(o), P = this.P, B = this.B, kit = this.kit;
      const g = new THREE.BoxGeometry(w, h, d);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) pos.setXYZ(i, pos.getX(i) * 0.85, pos.getY(i), pos.getZ(i) * 0.85);
      g.computeVertexNormals();
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 3, uv.getY(i) * h / 3);
      B.add(g, P.concreteDark, 0, h / 2, 0);
      B.add(kit.box(w * 0.6, 0.2, 0.1), P.dark, 0, h * 0.62, d * 0.47);
      // A course of sandbags round the roof's edge, earth heaped inside.
      const rr = RH.rng(Math.abs(Math.round(o.x * 5 + o.y * 11)) + 9), tw = w * 0.85 - 0.3, td = d * 0.85 - 0.3;
      for (const sd of [-1, 1]) {
        this.bags(tw, 0.38, 0.32, 0, h, sd * (td / 2 - 0.19), 0, rr);
        this.bags(td - 0.76, 0.38, 0.32, sd * (tw / 2 - 0.19), h, 0, Math.PI / 2, rr);
      }
      B.add(kit.box(tw - 0.7, 0.22, td - 0.7, 3), P.sand, 0, h + 0.1, 0);
    }

    // ---- The Leader: a colossal bronze of the base's (invented) dictator ----
    // The plinth: three broad steps, a granite block with the inscription, a cornice, banners.
    k_plinth(o) {
      const THREE = this.THREE, { w, h } = this.dims(o), B = this.B, G = this.G, kit = this.kit;
      const granite = this.surf('granite', () => painters.concrete(0x5d5a56), { rough: 0.7 });
      const graniteDark = this.surf('graniteDark', () => painters.concrete(0x3e3c3a), { rough: 0.6 });
      B.add(kit.box(w, 0.9, w, 3), granite, 0, 0.45, 0);
      B.add(kit.box(w - 2, 0.9, w - 2, 3), granite, 0, 1.35, 0);
      B.add(kit.box(w - 4, 0.9, w - 4, 3), granite, 0, 2.25, 0);
      const bw = w - 7, top = h - 1.4;
      B.add(kit.box(bw, top - 2.7, bw, 3), graniteDark, 0, 2.7 + (top - 2.7) / 2, 0);
      // Pilasters at the corners and a heavy cornice.
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(kit.box(1.4, top - 2.7, 1.4, 3), granite, sx * (bw / 2 - 0.3), 2.7 + (top - 2.7) / 2, sz * (bw / 2 - 0.3));
      B.add(kit.box(bw + 1.6, 0.6, bw + 1.6, 3), granite, 0, top + 0.3, 0);
      B.add(kit.box(bw + 0.8, 0.8, bw + 0.8, 3), graniteDark, 0, top + 1.0, 0);
      // Inscriptions in gilt letters and long red banners either side, on all four faces.
      const words = ['OBEY', 'OBEY', 'OBEY', 'OBEY'];
      const banner = this.surf('banner', () => {
        const c = canvas(128, 384), g = c.getContext('2d');
        const grd = g.createLinearGradient(0, 0, 128, 0);
        grd.addColorStop(0, '#5e0c0a'); grd.addColorStop(0.5, '#9a1812'); grd.addColorStop(1, '#5e0c0a');
        g.fillStyle = grd; g.fillRect(0, 0, 128, 384);
        g.fillStyle = '#c9a23a'; g.fillRect(8, 0, 4, 384); g.fillRect(116, 0, 4, 384);
        // The emblem: a black disc with a gold ring and a fist-like wedge rising through it.
        g.fillStyle = '#c9a23a'; g.beginPath(); g.arc(64, 120, 44, 0, TAU); g.fill();
        g.fillStyle = '#141010'; g.beginPath(); g.arc(64, 120, 38, 0, TAU); g.fill();
        g.fillStyle = '#c9a23a';
        g.beginPath(); g.moveTo(64, 82); g.lineTo(84, 140); g.lineTo(64, 128); g.lineTo(44, 140); g.closePath(); g.fill();
        g.fillRect(58, 128, 12, 24);
        for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(40, 200 + i * 40); g.lineTo(64, 186 + i * 40); g.lineTo(88, 200 + i * 40); g.lineTo(88, 212 + i * 40); g.lineTo(64, 198 + i * 40); g.lineTo(40, 212 + i * 40); g.fill(); }
        g.beginPath(); g.moveTo(0, 384); g.lineTo(64, 340); g.lineTo(128, 384); g.fillStyle = 'rgba(0,0,0,1)'; g.globalCompositeOperation = 'destination-out'; g.fill();
        return c;
      }, { alpha: true, rough: 0.95 });
      for (let f = 0; f < 4; f++) {
        const ang = (f * Math.PI) / 2, c = Math.cos(ang), s = Math.sin(ang), off = bw / 2 + 0.03;
        const text = this.surf('inscr' + f, () => {
          const cv = canvas(1024, 96), g = cv.getContext('2d');
          g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, 1024, 96);
          g.fillStyle = '#c9a23a'; g.font = 'bold 64px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
          // A single short word stands larger and spaced out, carved across the whole face.
          if (words[f].length < 8) { g.font = 'bold 86px Georgia, "Times New Roman", serif'; if ('letterSpacing' in g) g.letterSpacing = '40px'; }
          // Long lines shrink to fit the face with a margin (they ran off both ends).
          else { const wide = g.measureText(words[f]).width; if (wide > 940) g.font = `bold ${Math.floor(64 * 940 / wide)}px Georgia, "Times New Roman", serif`; }
          g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4; g.fillText(words[f], 512 + (words[f].length < 8 && 'letterSpacing' in g ? 20 : 0), 52);
          return cv;
        }, { alpha: true, rough: 0.35, metal: 0.8, repeat: false });
        G.add(new THREE.PlaneGeometry(bw * 0.86, bw * 0.08), text, s * off, top - 1.6, c * off, 0, ang, 0);
        for (const side of [-1, 1]) {
          const u = side * bw * 0.3;
          const bx = s * (off + 0.06) + c * u, bz = c * (off + 0.06) - s * u;
          G.add(new THREE.PlaneGeometry(2.6, 7.8), banner, bx, top - 6.2, bz, 0, ang, 0);
          B.add(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), this.P.steel, bx, top - 2.25, bz, 0, ang, Math.PI / 2);
        }
      }
      // Floodlights on the cornice, aimed up at him.
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = sx * (bw / 2 - 0.6), z = sz * (bw / 2 - 0.6);
        B.add(new THREE.CylinderGeometry(0.35, 0.3, 0.6, 12), this.P.dark, x, top + 1.7, z, sz * 0.5, 0, -sx * 0.5);
        G.add(new THREE.CircleGeometry(0.3, 12), this.glow(0xfff0c8), x - sx * 0.16, top + 1.95, z - sz * 0.16, -Math.PI / 2 + sz * 0.5, 0, -sx * 0.5);
      }
      this.plinthTop = h;
    }

    d_statue(it) {
      const THREE = this.THREE;
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3010, toneMapped: false });
      const S = 21.5; // figure units are metres of a 1.85 m man
      const root = new THREE.Group();
      root.position.set(it.x * M, this.plinthTop || 13, it.y * M);
      root.scale.setScalar(S);
      this.scene.add(root);
      // One skinned bronze figure (src/statue.js), jointed where src/leaderview.js poses him.
      const R = RH.statue.rig(THREE, root, eyeMat);
      const { pelvis, legs, coat, torso, arms, head, sabre } = R;

      // Where he looks: at whoever is ahead, or failing that whoever is nearest; slowly.
      const self = this;
      let last = 0, aim = 0;
      this.statue = { root, torso, head, eyeMat };
      this.leaderRig = { root, pelvis, legs, coat, torso, chest: R.chest, arms, head, eyeMat, sabre, hilt: R.hilt, sync: R.sync, clear: R.clear, S, plinth: this.plinthTop || 13, x: it.x * M, z: it.y * M };
      // Resting pose until something animates him: arm out pointing, left fist at the belt.
      arms[0].shoulder.rotation.set(-1.5, 0, -0.12); arms[1].shoulder.rotation.set(-0.15, 0, 0.35); arms[1].elbow.rotation.set(-1.4, 0, 0);
      arms[1].hand.scale.set(1.05, 0.86, 1.05);
      R.sync();
      this.watch = (game, t) => {
        const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
        let best = null, score = -1;
        for (const p of (game && game.players) || []) {
          if (!p.alive) continue;
          const d = RH.hypot(p.x - it.x, p.y - it.y);
          const s = (p.score || 0) * 100000 - d;
          if (s > score) { score = s; best = p; }
        }
        if (best) {
          let want = Math.atan2(best.x - it.x, best.y - it.y);
          want = RH.wrapAngle ? RH.wrapAngle(want) : want;
          const diff = RH.wrapAngle ? RH.wrapAngle(want - aim) : want - aim;
          aim += Math.sign(diff) * Math.min(Math.abs(diff), dt * 0.45);
        }
        const tor = RH.clamp(aim * 0.35, -0.55, 0.55);
        torso.rotation.y = tor;
        head.rotation.y = RH.clamp(aim - tor, -1.1, 1.1);
        head.rotation.x = 0.12;
        eyeMat.color.setRGB(1, 0.16 + 0.08 * Math.sin(t * 1.3), 0.05).multiplyScalar(0.8 + 0.4 * (0.5 + 0.5 * Math.sin(t * 0.7)));
        return false;
      };
      void self;
    }

    // ---- decor ----
    decor() {
      for (const it of this.arena.decor || []) {
        const fn = this['d_' + it.kind];
        if (!fn) continue;
        this.B.at(it.x * M, it.y * M, -(it.a || 0));
        this.G.at(it.x * M, it.y * M, -(it.a || 0));
        fn.call(this, it, RH.rng(Math.abs(Math.round(it.x * 13 + it.y * 7)) + 1));
      }
      this.B.at(0, 0, 0); this.G.at(0, 0, 0);
    }
    d_windsock(it) {
      const THREE = this.THREE, P = this.P;
      this.B.add(new THREE.CylinderGeometry(0.05, 0.07, 6, 12), P.white, 0, 3, 0);
      this.B.add(RH.stock(this.kit).turn([[0.24, 0], [0.24, 0.05], [0.12, 0.09], [0.1, 0.4], [0.075, 0.44]], 16), P.steel, 0, 0, 0);
      RH.stock(this.kit).bolts(this.B, P.dark, 0, 0.056, 0, 0.19, 6, 'y');
      for (const y of [1.6, 3.2, 4.8]) this.B.add(new THREE.CylinderGeometry(0.075, 0.078, 0.5, 12), this.col(0xe8601c, 0.8), 0, y, 0);
      // The sock: alternating orange and white rings that stream and flutter.
      const g = new THREE.Group();
      g.position.set(it.x * M, 6, it.y * M);
      const segs = [];
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32 - i * 0.035, 0.32 - (i + 1) * 0.035, 0.6, 12, 1, true), this.col(i % 2 ? 0xf0ece0 : 0xe8601c, 0.9, 0, { side: THREE.DoubleSide }));
        m.rotation.z = Math.PI / 2;
        m.position.x = 0.3 + i * 0.6;
        m.castShadow = true;
        g.add(m); segs.push(m);
      }
      this.scene.add(g);
      this.anim.push((t) => {
        g.rotation.y = -0.8 + Math.sin(t * 0.13) * 0.25;
        g.rotation.z = -0.12 + Math.sin(t * 2.1) * 0.05;
        segs.forEach((m, i) => { m.position.y = Math.sin(t * 6 - i) * 0.04 * i; });
      });
    }
    d_runwaysign(it) {
      const THREE = this.THREE, P = this.P;
      const sign = this.surf('rsign' + it.text, () => painters.sign(it.text || 'A1', '#141414', '#f2c21c', 128, 64), { rough: 0.6 });
      this.B.add(new THREE.BoxGeometry(1.4, 0.75, 0.2), P.dark, 0, 0.6, 0);
      // Frame, frangible legs on their plates, and the lamp hood.
      for (const s of [-1, 1]) {
        this.B.add(new THREE.BoxGeometry(1.46, 0.045, 0.245), P.steel, 0, 0.6 + s * 0.365, 0); this.B.add(new THREE.BoxGeometry(0.045, 0.75, 0.245), P.steel, s * 0.71, 0.6, 0);
        this.B.add(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 10), P.yellow, s * 0.5, 0.12, 0); this.B.add(new THREE.CylinderGeometry(0.1, 0.11, 0.03, 14), P.steel, s * 0.5, 0.015, 0);
      }
      this.G.add(new THREE.PlaneGeometry(1.3, 0.65), sign, 0, 0.6, 0.112);
      this.G.add(new THREE.PlaneGeometry(1.3, 0.65), sign, 0, 0.6, -0.112, 0, Math.PI, 0);
    }
    d_camonet(it) {
      const THREE = this.THREE, P = this.P;
      const w = (it.w || 400) * M, d = (it.h || 300) * M;
      const g = new THREE.PlaneGeometry(w, d, 12, 10);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        // Draped over poles: high at the poles, sagging between, drooping to the ground at the edges.
        const ex = 1 - Math.pow(Math.abs(x) / (w / 2), 6), ez = 1 - Math.pow(Math.abs(z) / (d / 2), 6);
        const sag = Math.abs(Math.sin((x / w) * Math.PI * 2)) * 0.4 + Math.abs(Math.sin((z / d) * Math.PI * 2)) * 0.3;
        pos.setY(i, Math.max(0.1, (3.6 - sag) * Math.min(1, ex * 1.2) * Math.min(1, ez * 1.2)));
        uv.setXY(i, x / 4, z / 4);
      }
      g.computeVertexNormals();
      this.B.add(g, P.camonet, 0, 0, 0);
      for (const sx of [-0.25, 0.25]) for (const sz of [-0.25, 0.25]) this.B.add(new THREE.CylinderGeometry(0.04, 0.04, 3.5, 5), P.wood, sx * w, 1.75, sz * d);
    }
    d_tirestack(it, r) {
      const THREE = this.THREE, P = this.P;
      const n = 3 + Math.floor(r() * 3);
      const S = RH.stock(this.kit);
      // Square-shouldered tyres with a lugged tread.
      const tyre = S.turn([[0.29, 0.02], [0.33, 0], [0.45, 0.005], [0.5, 0.035], [0.515, 0.075], [0.515, 0.185], [0.5, 0.225], [0.45, 0.255], [0.33, 0.26], [0.29, 0.24], [0.27, 0.13], [0.29, 0.02]], 28);
      for (let i = 0; i < n; i++) {
        const x = (r() - 0.5) * 0.08, z = (r() - 0.5) * 0.08, y = i * 0.262, a0 = r();
        this.B.add(tyre, P.rubber, x, y, z);
        for (let k = 0; k < 22; k++) { const a = a0 + (k / 22) * TAU; for (const e of [-1, 1]) this.B.add(this.kit.box(0.022, 0.085, 0.055), P.rubber, x + Math.cos(a + e * 0.07) * 0.515, y + 0.13 + e * 0.05, z + Math.sin(a + e * 0.07) * 0.515, 0, -a); }
      }
    }
    d_generator() { this.genset(1.6, 1, 1.4); }
    d_satdish(it) {
      const THREE = this.THREE, P = this.P;
      const S = RH.stock(this.kit);
      this.B.add(S.turn([[0.3, 0], [0.3, 0.05], [0.14, 0.08], [0.11, 0.3], [0.085, 1.4], [0.12, 1.42], [0.12, 1.55], [0, 1.6]], 16), P.steel, 0, 0, 0);
      S.bolts(this.B, P.dark, 0, 0.056, 0, 0.24, 6, 'y');
      this.B.add(this.kit.box(0.34, 0.42, 0.2), P.olive, 0, 0.75, -0.17); this.B.add(this.kit.box(0.1, 0.3, 0.3), P.dark, 0, 1.68, 0.0, 0.5);
      S.pipe(this.B, P.dark, [0.1, 0.9, -0.12], [0.06, 1.5, -0.05], 0.012, { flange: false });
      this.B.add(new THREE.SphereGeometry(1.0, 20, 8, 0, TAU, 0, 0.6), this.col(0xe2e0d8, 0.5, 0, { side: THREE.DoubleSide }), 0, 2.2, 0.2, -2.1, 0, 0);
      this.B.add(new THREE.CylinderGeometry(0.02, 0.02, 1, 4), P.steel, 0, 2.0, 0.8, 0.9, 0, 0);
    }
    d_floodlight(it) {
      const THREE = this.THREE, P = this.P;
      this.B.add(new THREE.CylinderGeometry(0.08, 0.14, 7, 14), P.steel, 0, 3.5, 0);
      this.B.add(new THREE.BoxGeometry(1.4, 0.1, 0.1), P.steel, 0, 7, 0);
      const S = RH.stock(this.kit);
      this.B.add(S.turn([[0.28, 0], [0.28, 0.05], [0.16, 0.08], [0.15, 0.35]], 16), P.steel, 0, 0, 0); S.bolts(this.B, P.dark, 0, 0.056, 0, 0.23, 6, 'y');
      this.B.add(this.kit.box(0.2, 0.34, 0.12), P.olive, 0, 1.3, 0.16); this.B.add(this.kit.box(0.05, 0.02, 0.02), P.steel, 0.05, 1.3, 0.225);
      for (let y = 2.2; y < 6.8; y += 0.4) this.B.add(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), P.steel, 0, y, 0, 0, 0, Math.PI / 2);
      for (const s of [-0.45, 0.45]) {
        this.B.add(new THREE.BoxGeometry(0.4, 0.35, 0.2), P.dark, s, 7.1, 0.12, -0.4, 0, 0);
        // Yoke, cooling fins behind, a visor over the glass.
        for (const e of [-1, 1]) this.B.add(new THREE.BoxGeometry(0.03, 0.26, 0.06), P.steel, s + e * 0.225, 7.08, 0.1);
        for (let k = 0; k < 5; k++) this.B.add(new THREE.BoxGeometry(0.03, 0.3, 0.09), P.dark, s - 0.14 + k * 0.07, 7.05, 0.0, -0.4);
        this.B.add(new THREE.BoxGeometry(0.42, 0.02, 0.16), P.dark, s, 7.32, 0.27, -0.25);
        // Lens 1 cm proud of the tilted housing's face (it sat almost in it and flickered far off).
        this.G.add(new THREE.PlaneGeometry(0.34, 0.28), this.glow(0xfff2d0), s, 7.1 + 0.11 * Math.sin(0.4), 0.12 + 0.11 * Math.cos(0.4), -0.4, 0, 0);
      }
    }
    // What stands about inside the Red Hangar, along its two walls: x towards the door, z across.
    d_cometbay(it, r) {
      const THREE = this.THREE, P = this.P, Q = this.redHangar, B = this.B, G = this.G, kit = this.kit, S = RH.stock(kit);
      const Z = 6.25; // the walls' inner faces
      for (const s of [-1, 1]) {
        // Caged wall lamps on a conduit.
        S.pipe(B, P.steel, [-7.2, 5.3, s * (Z - 0.2)], [7.2, 5.3, s * (Z - 0.2)], 0.035, { flange: false });
        for (let i = 0; i < 4; i++) {
          const x = -5.6 + i * 3.7;
          B.add(kit.box(0.34, 0.16, 0.2), P.dark, x, 4.98, s * (Z - 0.2));
          G.add(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 12), this.glow(0xff7a4a), x, 4.8, s * (Z - 0.2));
          for (const y of [4.74, 4.84]) B.add(new THREE.TorusGeometry(0.15, 0.012, 5, 14), P.steel, x, y, s * (Z - 0.2), Math.PI / 2);
          S.pipe(B, P.steel, [x, 5.05, s * (Z - 0.2)], [x, 5.3, s * (Z - 0.2)], 0.025, { flange: false });
        }
      }
      // Rolling tool chest, one drawer left open, a rag on the lid.
      const cx = -3.2, cz = -Z + 0.62;
      B.add(kit.box(1.1, 0.8, 0.5), Q.red, cx, 0.58, cz); B.add(kit.box(1.14, 0.05, 0.54), P.steel, cx, 1.0, cz);
      for (let i = 0; i < 4; i++) { const out = i === 1 ? 0.22 : 0; B.add(kit.box(1.02, 0.16, 0.03 + out), Q.red, cx, 0.28 + i * 0.19, cz + 0.26 + out / 2); B.add(kit.box(0.9, 0.02, 0.03), P.steel, cx, 0.34 + i * 0.19, cz + 0.29 + out); }
      for (const e of [-0.42, 0.42]) for (const f of [-0.17, 0.17]) B.add(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), P.rubber, cx + e, 0.08, cz + f, Math.PI / 2);
      B.add(kit.box(0.34, 0.025, 0.26), Q.ivory, cx + 0.2, 1.04, cz, 0, 0.4, 0.03);
      // Two missiles on a loading dolly.
      const mx = 3.0, mz = Z - 0.75;
      for (const f of [-0.32, 0.32]) B.add(kit.box(2.3, 0.07, 0.07), P.yellow, mx, 0.36, mz + f);
      for (const e of [-0.95, 0, 0.95]) B.add(kit.box(0.08, 0.1, 0.78), P.yellow, mx + e, 0.42, mz);
      for (const e of [-0.95, 0.95]) for (const f of [-0.4, 0.4]) B.add(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 16), P.rubber, mx + e, 0.17, mz + f, Math.PI / 2);
      S.pipe(B, P.yellow, [mx + 1.15, 0.36, mz], [mx + 1.8, 0.62, mz], 0.025, { flange: false });
      for (const f of [-0.2, 0.2]) {
        B.add(new THREE.CylinderGeometry(0.064, 0.064, 2.6, 14), Q.ivory, mx, 0.55, mz + f, 0, 0, Math.PI / 2);
        B.add(new THREE.SphereGeometry(0.063, 12, 8), P.dark, mx + 1.32, 0.55, mz + f, 0, 0, 0, 1.6, 1, 1);
        for (const e of [-1.12, 0.85]) for (let k = 0; k < 2; k++) B.add(kit.box(0.24, 0.44 - (e > 0 ? 0.14 : 0), 0.012), k ? P.steel : Q.red, mx + e, 0.55, mz + f, Math.PI / 4 + (k * Math.PI) / 2);
      }
      // Boarding ladder parked against the wall, wheeled extinguisher, hose on its reel.
      const lz = Z - 0.32;
      for (const e of [-0.22, 0.22]) B.add(kit.box(0.05, 3.3, 0.08), P.yellow, 5.6 + e, 1.62, lz, 0.12);
      for (let i = 0; i < 9; i++) B.add(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8), P.steel, 5.6, 0.3 + i * 0.34, lz + (0.3 + i * 0.34 - 1.62) * 0.12, 0, 0, Math.PI / 2);
      const ez = -Z + 0.4;
      B.add(S.turn([[0, 0], [0.17, 0.02], [0.19, 0.08], [0.19, 0.85], [0.12, 1.0], [0.05, 1.05], [0.05, 1.14], [0, 1.15]], 18), P.red, 5.4, 0.16, ez);
      for (const e of [-0.24, 0.24]) B.add(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16), P.rubber, 5.4 + e, 0.17, ez - 0.06, 0, 0, Math.PI / 2);
      B.add(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 20), P.steel, 3.6, 1.0 + 1.6, -Z + 0.2, Math.PI / 2); // on the wall over the red line
      for (let i = 0; i < 3; i++) B.add(new THREE.TorusGeometry(0.3 + i * 0.045, 0.026, 6, 24), P.rubber, 3.6, 2.6, -Z + 0.27);
      // Chocks and their rope thrown in a corner.
      for (let i = 0; i < 3; i++) B.add(kit.box(0.3, 0.16, 0.2), P.yellow, -6.3 + i * 0.36, 0.08 + (i === 2 ? 0.02 : 0), Z - 0.45 - r() * 0.15, 0, r() * 1.2, 0);
    }
    // Lamps let into the edges of the red strip. A pulse runs down them the way the jet will go; one draw call each side.
    d_cometlights(it) {
      const THREE = this.THREE, L = (it.len || 2400) * M, W = (it.w || 360) * M, step = 2.6, n = Math.floor(L / step) + 1;
      const x0 = -((n - 1) * step) / 2, rim = RH.stock(this.kit).turn([[0.19, 0], [0.19, 0.025], [0.13, 0.05], [0, 0.05]], 14);
      const lens = new THREE.SphereGeometry(0.11, 12, 6, 0, TAU, 0, Math.PI / 2);
      const u = { uTime: { value: 0 }, uLen: { value: L } };
      const mat = new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: `varying float vX; varying float vUp; uniform float uLen;
          void main(){
            vec4 at = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            vX = at.x / uLen + 0.5; vUp = normal.y;
            vec4 c = modelMatrix * at;
            // Far off they are drawn a little larger, or they would be lost between pixels.
            float big = 1.0 + min(3.0, distance(cameraPosition, c.xyz) * 0.012);
            gl_Position = projectionMatrix * viewMatrix * (c + modelMatrix * vec4(position * big, 0.0));
          }`,
        fragmentShader: `uniform float uTime; varying float vX; varying float vUp;
          void main(){
            float p = fract(vX * 2.0 - uTime * 0.7);
            float lit = pow(p, 9.0);
            vec3 c = mix(vec3(0.34, 0.03, 0.025), vec3(2.6, 0.5, 0.22), lit) * (0.65 + 0.35 * vUp);
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      const mesh = new THREE.InstancedMesh(lens, mat, n * 2), m4 = new THREE.Matrix4();
      let k = 0;
      for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
        const x = x0 + i * step, z = s * (W / 2 - 0.35);
        this.G.add(rim, this.P.steel, x, 0.02, z);
        mesh.setMatrixAt(k++, m4.makeTranslation(x, 0.055, z));
      }
      mesh.position.set(it.x * M, 0, it.y * M);
      mesh.rotation.y = -(it.a || 0);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.uniforms.push(u);
    }
    d_helipad(it) {
      const THREE = this.THREE;
      const R = (it.r || 110) * M;
      const mat = this.surf('helipad', () => {
        const c = canvas(256, 256), g = c.getContext('2d');
        g.clearRect(0, 0, 256, 256);
        g.strokeStyle = 'rgba(236,232,220,.85)'; g.lineWidth = 8; g.beginPath(); g.arc(128, 128, 118, 0, TAU); g.stroke();
        g.fillStyle = 'rgba(236,232,220,.85)'; g.font = 'bold 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 136);
        return c;
      }, { alpha: true, polygonOffset: true });
      this.G.add(new THREE.PlaneGeometry(R * 2, R * 2), mat, 0, 0.03, 0, -Math.PI / 2, 0, 0);
    }
    d_antenna() {
      const THREE = this.THREE, P = this.P;
      this.B.add(new THREE.CylinderGeometry(0.03, 0.06, 8, 6), P.steel, 0, 4, 0);
      for (let i = 0; i < 4; i++) this.B.add(new THREE.CylinderGeometry(0.015, 0.015, 1.2 - i * 0.2, 4), P.steel, 0, 5 + i * 0.8, 0, 0, 0, Math.PI / 2);
    }
    d_flag(it) {
      const THREE = this.THREE, P = this.P;
      const tall = it.big ? 10 : 6;
      this.B.add(new THREE.CylinderGeometry(0.05, 0.08, tall, 12), P.white, 0, tall / 2, 0);
      const S = RH.stock(this.kit);
      this.B.add(S.turn([[0.42, 0], [0.42, 0.1], [0.3, 0.13], [0.3, 0.22], [0.13, 0.25], [0.12, 0.4], [0.085, 0.45]], 20), P.concrete, 0, 0, 0);
      // Halyard and its cleat.
      S.pipe(this.B, P.dark, [0.1, 1.2, 0], [0.075, tall - 0.05, 0], 0.005, { flange: false }); this.B.add(this.kit.box(0.03, 0.16, 0.03), P.steel, 0.095, 1.2, 0);
      this.B.add(new THREE.SphereGeometry(0.1, 8, 6), P.yellow, 0, tall + 0.05, 0);
      // The cloth: a plane whose vertices wave, in the side's colour (or neutral at the centre).
      const team = it.side === undefined || it.solo ? null : (RH.TEAM || [])[it.side];
      const color = team ? team.main : '#d8d4c4';
      const w = it.big ? 3 : 2, h = it.big ? 1.8 : 1.2;
      const geo = new THREE.PlaneGeometry(w, h, 16, 6);
      const cloth = this.surf('flag' + color, () => {
        const c = canvas(128, 80), g = c.getContext('2d');
        g.fillStyle = color; g.fillRect(0, 0, 128, 80);
        g.fillStyle = 'rgba(20,20,20,.75)'; g.fillRect(0, 34, 128, 12);
        g.beginPath(); g.arc(40, 40, 16, 0, TAU); g.fill();
        g.fillStyle = color; g.beginPath(); g.arc(40, 40, 10, 0, TAU); g.fill();
        return c;
      }, { side: true, rough: 1 });
      const mesh = new THREE.Mesh(geo, cloth);
      mesh.position.set(it.x * M + w / 2, tall - h / 2 - 0.1, it.y * M);
      mesh.castShadow = true;
      const base = Float32Array.from(geo.attributes.position.array);
      const holder = new THREE.Group();
      holder.position.set(it.x * M, 0, it.y * M);
      mesh.position.set(w / 2, tall - h / 2 - 0.1, 0);
      holder.add(mesh);
      this.scene.add(holder);
      const pos = geo.attributes.position;
      this.anim.push((t) => {
        holder.rotation.y = -0.8 + Math.sin(t * 0.13) * 0.25;
        for (let i = 0; i < pos.count; i++) {
          const x = base[i * 3] + w / 2;
          pos.setZ(i, Math.sin(x * 2.6 - t * 7) * 0.12 * x + Math.sin(x * 5 - t * 11) * 0.03 * x);
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
      });
    }
    d_radar(it) {
      // A rotating surveillance radar on a short trailer.
      const THREE = this.THREE, P = this.P;
      this.B.add(new THREE.BoxGeometry(3, 1, 1.8), P.olive, 0, 0.9, 0);
      const S = RH.stock(this.kit);
      for (const s of [-1, 1]) {
        this.B.add(S.turn([[0.2, -0.14], [0.37, -0.15], [0.4, -0.11], [0.4, 0.11], [0.37, 0.15], [0.2, 0.14]], 24), P.rubber, -0.6, 0.4, s * 0.95, Math.PI / 2, 0, 0);
        this.B.add(new THREE.CylinderGeometry(0.21, 0.21, 0.2, 18), P.olive, -0.6, 0.4, s * 0.98, Math.PI / 2); S.bolts(this.B, P.steel, -0.6, 0.4, s * 1.085, 0.12, 6, 'z', s);
        this.B.add(new THREE.BoxGeometry(1.1, 0.05, 0.4), P.olive, -0.6, 0.86, s * 1.02);
        // Doors with louvres, corner jacks.
        for (const x of [-0.95, 0.1, 1.0]) { this.B.add(new THREE.BoxGeometry(0.8, 0.44, 0.03), P.olive, x, 1.12, s * 0.905); this.B.add(new THREE.BoxGeometry(0.12, 0.03, 0.03), P.steel, x + 0.28, 1.12, s * 0.93); for (let k = 0; k < 4; k++) this.B.add(new THREE.BoxGeometry(0.4, 0.02, 0.03), P.dark, x - 0.1, 1.02 + k * 0.05, s * 0.922, s * 0.5); }
        for (const x of [-1.4, 1.4]) { this.B.add(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 10), P.steel, x, 0.5, s * 0.96); this.B.add(new THREE.CylinderGeometry(0.13, 0.14, 0.04, 14), P.dark, x, 0.02, s * 0.96); }
      }
      S.pipe(this.B, P.steel, [1.5, 0.5, 0.3], [2.3, 0.45, 0], 0.035, { flange: false }); S.pipe(this.B, P.steel, [1.5, 0.5, -0.3], [2.3, 0.45, 0], 0.035, { flange: false });
      this.B.add(new THREE.CylinderGeometry(0.15, 0.2, 1.2, 10), P.steel, 0.6, 2, 0);
      const g = new THREE.Group();
      g.position.set(it.x * M, 2.7, it.y * M);
      const dish = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.0, 3.6), this.col(0x6a7060, 0.6, 0.4));
      dish.position.x = 0.1; dish.rotation.z = 0.25; dish.castShadow = true;
      const feed = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.06), P.steel);
      feed.position.set(0.5, 0.2, 0);
      g.add(dish, feed);
      // Ribs behind the reflector, slots across its face, and the head it turns on.
      const add = (geo, m, x, y, z, rz) => { const q = new THREE.Mesh(this.kit.chamfer(geo) || geo, m); q.position.set(x, y, z); q.rotation.z = rz || 0; q.castShadow = true; g.add(q); };
      for (let k = -3; k <= 3; k++) add(new THREE.BoxGeometry(0.12, 0.96, 0.05), P.steel, -0.09, -0.045, k * 0.52, 0.25);
      for (let k = -2; k <= 2; k++) add(new THREE.BoxGeometry(0.02, 0.05, 3.5), P.dark, 0.255 - k * 0.045, 0.04 + k * 0.17, 0, 0.25);
      add(new THREE.CylinderGeometry(0.24, 0.28, 0.3, 16), P.olive, 0, -0.5, 0);
      add(new THREE.BoxGeometry(0.12, 0.22, 0.5), P.dark, 0.82, 0.2, 0);
      this.scene.add(g);
      const sp = 1.2 + (it.x > 0 ? 0.3 : 0);
      this.anim.push((t) => { g.rotation.y = t * sp; });
    }
    d_streetlight(it) {
      const THREE = this.THREE, P = this.P;
      this.B.add(new THREE.CylinderGeometry(0.06, 0.1, 6, 14), P.steel, 0, 3, 0);
      const S = RH.stock(this.kit);
      this.B.add(S.turn([[0.22, 0], [0.22, 0.04], [0.135, 0.07], [0.125, 0.75], [0.1, 0.8]], 16), P.steel, 0, 0, 0); S.bolts(this.B, P.dark, 0, 0.046, 0, 0.18, 4, 'y');
      this.B.add(this.kit.box(0.09, 0.3, 0.02), P.dark, 0, 0.45, 0.125);
      S.pipe(this.B, P.steel, [0, 5.4, 0], [0.55, 5.97, 0], 0.02, { flange: false });
      this.B.add(new THREE.BoxGeometry(1.2, 0.06, 0.06), P.steel, 0.55, 6, 0);
      this.B.add(new THREE.BoxGeometry(0.5, 0.12, 0.25), P.dark, 1.1, 5.95, 0);
      this.G.add(new THREE.PlaneGeometry(0.42, 0.2), this.col(0xe8e4d0, 0.3, 0, { emissive: 0x2a2820 }), 1.1, 5.88, 0, Math.PI / 2, 0, 0);
    }

    // ---- perimeter: chain-link on posts with barbed wire, guard lamps and the gates ----
    perimeter() {
      if (!this.data.fence) return;
      const THREE = this.THREE, P = this.P, a = this.arena;
      const hx = a.w * M / 2 + 1.5, hz = a.h * M / 2 + 1.5, H = 3.2;
      const sides = [[-hx, -hz, hx, -hz], [hx, -hz, hx, hz], [hx, hz, -hx, hz], [-hx, hz, -hx, -hz]];
      this.B.at(0, 0, 0); this.G.at(0, 0, 0);
      for (const [x0, z0, x1, z1] of sides) {
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 3), yaw = -Math.atan2(z1 - z0, x1 - x0);
        for (let i = 0; i <= n; i++) {
          const k = i / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k;
          this.B.add(new THREE.CylinderGeometry(0.04, 0.05, H + 0.5, 6), P.steel, x, (H + 0.5) / 2, z);
          // Outrigger arm leaning out with three strands of barbed wire.
          this.B.add(new THREE.BoxGeometry(0.04, 0.6, 0.04), P.steel, x - Math.sin(-yaw) * 0.0, H + 0.7, z, 0, 0, 0);
        }
        const mid = [(x0 + x1) / 2, (z0 + z1) / 2];
        const mesh = new THREE.PlaneGeometry(L, H);
        const uv = mesh.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L / 0.9, uv.getY(i) * H / 0.9);
        this.G.add(mesh, P.chain, mid[0], H / 2, mid[1], 0, yaw, 0);
        for (const y of [H + 0.4, H + 0.7, H + 0.95]) this.G.add(new THREE.CylinderGeometry(0.012, 0.012, L, 3), P.steel, mid[0], y, mid[1], 0, yaw, Math.PI / 2);
        // Concertina wire coil along the foot, outside.
        const coil = new THREE.TorusGeometry(0.4, 0.01, 3, 10);
        const nx = Math.sin(-yaw) * 0.7, nz = -Math.cos(-yaw) * 0.7;
        for (let s = 0; s < L; s += 0.35) {
          const k = s / L;
          this.G.add(coil, P.steel, x0 + (x1 - x0) * k - nz * 0, 0.4, z0 + (z1 - z0) * k + 0, 0, yaw + Math.PI / 2, 0);
        }
        // Warning signs every 20 m.
        const warn = this.surf('warnsign', () => painters.sign('RESTRICTED AREA', '#b8261c', '#f4efe0', 256, 64), { rough: 0.6 });
        for (let s = 10; s < L; s += 20) {
          const k = s / L;
          this.G.add(new THREE.PlaneGeometry(1.2, 0.3), warn, x0 + (x1 - x0) * k, 1.6, z0 + (z1 - z0) * k, 0, yaw, 0);
        }
      }
    }

    // ---- outside: scrub, a few trees, rocks, a distant dirt track ----
    outskirts() {
      const THREE = this.THREE, a = this.arena, r = RH.rng(9182);
      const hx = a.w * M / 2 + 6, hz = a.h * M / 2 + 6;
      const bush = new THREE.IcosahedronGeometry(1, 1);
      const scrub = this.col(0x6a6a40, 1, 0, { flatShading: true }), scrub2 = this.col(0x7d7348, 1, 0, { flatShading: true });
      const rock = this.col(0x8a8070, 0.95, 0, { flatShading: true });
      const trunk = this.col(0x5a4632, 1);
      const crown = this.col(0x55603a, 1, 0, { flatShading: true });
      const place = (n, rmin, rmax, fn) => {
        for (let i = 0; i < n; i++) {
          let x, z;
          do { const ang = r() * TAU, d = rmin + Math.pow(r(), 0.7) * (rmax - rmin); x = Math.cos(ang) * d; z = Math.sin(ang) * d * 0.75; } while (Math.abs(x) < hx && Math.abs(z) < hz);
          fn(x, this.terrain(x, z), z);
        }
      };
      // Only the few instances that reach into the sun's shadow box can darken anything there; the rest of the
      // scrub out to the horizon would be drawn into the shadow map every frame for nothing. Each set is split
      // into two instanced meshes, the same instances in the same places, and only the near one casts.
      const sun = this.sunLight;
      sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      const box = sun.shadow.getFrustum().clone(), ball = new THREE.Sphere();
      const split = (geo, mat, list, recv) => {
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        const near = [], far = [];
        for (const mx of list) (box.intersectsSphere(ball.copy(geo.boundingSphere).applyMatrix4(mx)) ? near : far).push(mx);
        for (const [set, cast] of [[near, true], [far, false]]) {
          if (!set.length) continue;
          const m = new THREE.InstancedMesh(geo, mat, set.length);
          set.forEach((mx, i) => m.setMatrixAt(i, mx));
          m.castShadow = cast; m.receiveShadow = recv;
          this.scene.add(m);
        }
      };
      const inst = (geo, mat, n, rmin, rmax, size) => {
        const d = new THREE.Object3D(), list = [];
        place(n, rmin, rmax, (x, y, z) => {
          const s = size[0] + r() * (size[1] - size[0]);
          d.position.set(x, y + s * 0.3, z);
          d.rotation.set(r() * 0.3, r() * TAU, r() * 0.3);
          d.scale.set(s * (0.8 + r() * 0.5), s * (0.5 + r() * 0.4), s * (0.8 + r() * 0.5));
          d.updateMatrix(); list.push(d.matrix.clone());
        });
        split(geo, mat, list, true);
      };
      inst(bush, scrub, 1600, 150, 1100, [0.4, 1.2]);
      inst(bush, scrub2, 1100, 150, 1500, [0.5, 1.6]);
      inst(new THREE.DodecahedronGeometry(1, 0), rock, 600, 150, 1500, [0.4, 2.6]);
      // Scattered acacia-like trees: a trunk and a flat crown.
      const trunks = [], crowns = [];
      const d = new THREE.Object3D();
      place(260, 160, 1300, (x, y, z) => {
        const h = 3 + r() * 4, s = 2.5 + r() * 3;
        d.position.set(x, y + h / 2, z); d.rotation.set(0, 0, (r() - 0.5) * 0.2); d.scale.set(1, h, 1); d.updateMatrix(); trunks.push(d.matrix.clone());
        d.position.set(x, y + h + 0.3, z); d.rotation.set(0, r() * TAU, 0); d.scale.set(s, s * 0.32, s * (0.8 + r() * 0.3)); d.updateMatrix(); crowns.push(d.matrix.clone());
      });
      split(new THREE.CylinderGeometry(0.15, 0.25, 1, 6), trunk, trunks, false);
      split(new THREE.SphereGeometry(1, 10, 6), crown, crowns, false);
      // Access road out of each gate to the horizon.
      const roadM = new THREE.MeshStandardMaterial({ map: this.tex('asphalt', painters.asphalt), color: 0xb0aaa0, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 });
      roadM.map.repeat.set(1, 1);
      for (const s of [-1, 1]) {
        const L = 420, geo = new THREE.PlaneGeometry(9, L, 1, 140);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position, uv = geo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          const x = s * (a.w * M / 2 + L / 2) + pos.getZ(i) * s * -1, z = pos.getX(i) + Math.sin(pos.getZ(i) * 0.01) * 20 * (Math.abs(pos.getZ(i) - L / 2) / L);
          pos.setXYZ(i, x, this.terrain(x, z) + 0.05, z);
          uv.setXY(i, pos.getX(i) / 5, z / 5);
        }
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, roadM);
        m.receiveShadow = true;
        this.scene.add(m);
      }
    }

    // ---- crates (ammo boxes) and barrels (fuel drums) ----
    makeProps() {
      const THREE = this.THREE, P = this.P;
      // Built piece by piece as before, then baked into a few shared meshes (RH.mergeProps): same look, far fewer draws.
      const props = [];
      const S = RH.stock(this.kit), drab = [this.col(0x4c5636, 0.62, 0.3), this.col(0x565c3c, 0.66, 0.25), this.col(0x434d34, 0.62, 0.3)];
      const stamp = this.surf('ammostamp', () => {
        const c = canvas(256, 80), g = c.getContext('2d'), r = RH.rng(9);
        g.fillStyle = '#e0c23a'; g.textAlign = 'center'; g.font = 'bold 30px "Arial Narrow", Arial';
        g.fillText('200 CTG 7.62MM', 128, 34); g.font = 'bold 22px "Arial Narrow", Arial'; g.fillText('LOT 44-17  LINKED', 128, 64);
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(r() * 256, r() * 80, 1 + r() * 7, 1 + r()); }
        return c;
      }, { alpha: true, rough: 0.8, polygonOffset: true });
      const wood = this.kit.mat('pine'), woodD = this.kit.mat('pineDark'), gloom = this.col(0x0c0b08, 1);
      for (const o of this.arena.crates) {
        const s = o.w * M, h = o.height * M, r = RH.rng(Math.round(o.x * 7 + o.y) + 5), ph = 0.13, layers = Math.max(1, Math.round((h - ph) / 0.42)), lh = (h - ph) / layers;
        // Ammunition cans stacked on a small pallet, a wooden case among them now and then, held by a strap.
        const g = RH.stockPiece(this.kit, (B) => {
          B.at(0, 0, 0);
          for (let i = 0; i < 5; i++) B.add(S.board(s, 0.028, s / 5 - 0.03, r), woodD, 0, ph - 0.014, (i - 2) * (s / 5));
          for (const x of [-1, 0, 1]) B.add(S.board(s, 0.075, 0.09, r), woodD, x * (s / 2 - 0.05), 0.0615, 0, 0, Math.PI / 2);
          for (const z of [-1, 0, 1]) B.add(S.board(s, 0.024, 0.1, r), woodD, 0, 0.012, z * (s / 2 - 0.06));
          const box = layers > 1 ? Math.floor(r() * layers) : -1;
          for (let k = 0; k < layers; k++) {
            const y = ph + k * lh;
            if (k === box) { S.crate(B, s * 0.93, lh - 0.012, s * 0.93, { wood, frame: wood, iron: P.dark, dark: gloom, r, y, brace: false, ry: (r() - 0.5) * 0.08 }); continue; }
            const n = Math.max(2, Math.round(s / 0.3)), dz = (s * 0.94) / n, turn = k % 2 ? Math.PI / 2 : 0;
            for (let i = 0; i < n; i++) {
              const u = ((i + 0.5) / n - 0.5) * s * 0.94;
              S.ammoCan(B, s * (0.9 + r() * 0.04), lh - 0.045, dz - 0.018, { paint: drab[Math.floor(r() * 3)], dark: P.dark, label: stamp, x: turn ? u : 0, z: turn ? 0 : u, y, ry: turn + (r() - 0.5) * 0.03 });
            }
          }
        });
        g.position.set(o.x * M, 0, o.y * M);
        g.rotation.y = -(o.a || 0);
        props.push(['c' + Math.round(o.x) + ',' + Math.round(o.y), g]);
      }
      const drums = [0x2f4a3a, 0x8a2a20, 0x2a4a6a, 0x5a5a3a];
      const flame = this.surf('flamsign', () => {
        const c = canvas(128, 128), g = c.getContext('2d');
        g.translate(64, 64); g.rotate(Math.PI / 4); g.fillStyle = '#c23a22'; g.fillRect(-42, -42, 84, 84); g.strokeStyle = '#efe6d2'; g.lineWidth = 4; g.strokeRect(-36, -36, 72, 72);
        g.rotate(-Math.PI / 4); g.fillStyle = '#efe6d2'; g.beginPath(); g.moveTo(0, -34); g.quadraticCurveTo(24, -4, 12, 14); g.quadraticCurveTo(0, 24, -12, 14); g.quadraticCurveTo(-24, -2, -6, -12); g.closePath(); g.fill();
        g.font = 'bold 15px Arial'; g.textAlign = 'center'; g.fillText('3', 0, 40);
        return c;
      }, { alpha: true, polygonOffset: true });
      for (const o of this.arena.barrels) {
        const R = o.r * M, h = o.height * M, k = Math.abs(Math.round(o.x + o.y));
        const drum = this.col(drums[k % drums.length], 0.55, 0.4);
        const g = RH.stockPiece(this.kit, (B) => {
          B.at(0, 0, 0);
          S.drum(B, R, h, { shell: drum, trim: P.steel, seed: k, band: k % 3 ? null : this.col(0xc9c2a8, 0.7) });
          B.add(new THREE.CylinderGeometry(R * 0.985, R * 0.985, h * 0.24, 10, 1, true, -0.42, 0.84), flame, 0, h * 0.82, 0);
        });
        g.position.set(o.x * M, 0, o.y * M);
        g.rotation.y = o.x * 0.37;
        props.push(['b' + Math.round(o.x) + ',' + Math.round(o.y), g]);
      }
      return RH.mergeProps(THREE, this.scene, props);
    }

    sync(game, time) {
      for (const u of this.uniforms) if (u.uTime) u.uTime.value = time;
      for (const fn of this.anim) fn(time);
      if (this.watch) this.watch(game, time);
      let changed = false;
      for (const [list, prefix] of [[game.crates, 'c'], [game.barrels, 'b']]) {
        for (const o of list) {
          const mesh = this.props.get(prefix + Math.round(o.x) + ',' + Math.round(o.y));
          if (mesh && mesh.visible === o.dead) { mesh.visible = !o.dead; changed = true; }
        }
      }
      return changed;
    }
  }

  RH.BaseWorld = BaseWorld;
})(globalThis.RH = globalThis.RH || {});
