// Player-made skins: what one holds, the fighters' own colours to start from, keeping them in the browser, and
// turning one into what src/body.js draws with. Shared by the game and the skin maker (skins.html).
//
//   RH.skins.make(base, kind)   a new skin from a base ('blank' or 0..3, the four fighters)
//   RH.skins.sanitize(o)        a skin from anywhere (file, another player) made safe, or null
//   RH.skins.compile(skin)      what the body shader needs; the same object for the same skin
//   (each part: c colour, f finish, r roughness, m metal, g glow, pt pattern, pc its colour, ps size, pa angle,
//   pg the pattern's glow, fx effect, fs its speed)
//   RH.skins.deal(...)          who wears what in the match about to start
//   RH.skins.of(seat)           the compiled skin of a seat, or null for the game's own look
(function (RH) {
  'use strict';

  const TEAM = [
    { main: '#ff6a3d', coat: '#b8432a', dark: '#6e2617' },
    { main: '#3fd6c8', coat: '#23807c', dark: '#12494a' },
    { main: '#b98bff', coat: '#6f4aa8', dark: '#3a2460' },
    { main: '#f2d23a', coat: '#a88a1a', dark: '#5c4a0c' },
  ];
  const OUTFIT = [
    { jacket: '#a5532f', trousers: '#4a4634', lining: '#5a3f2b', boots: '#4a3424', gloves: '#8a6a48', skin: '#b98466' },
    { jacket: '#2f746c', trousers: '#3d4044', lining: '#2a2c2c', boots: '#2e2925', gloves: '#3a3833', skin: '#8d5e45' },
    { jacket: '#6c4aa4', trousers: '#34383a', lining: '#3a2a4a', boots: '#3a3030', gloves: '#5a4a68', skin: '#d2a07c' },
    { jacket: '#b09a28', trousers: '#4a3f30', lining: '#3a3220', boots: '#3a2c20', gloves: '#6a5a30', skin: '#6b4632' },
  ];

  const LABEL = {
    SKIN: 'Skin', JACKET: 'Jacket', JDARK: 'Jacket trim', BAND: 'Team band', TROUSER: 'Trousers', PATCH: 'Patches', BOOT: 'Boots', SOLE: 'Soles',
    BELT: 'Belt', METAL: 'Metal', GLOVE: 'Gloves', LINING: 'Lining', HAIR: 'Hair and brows', CAP: 'Cap', CANVAS: 'Bags', STRAP: 'Straps',
    SCARF: 'Scarf', EYE: 'Eye whites', LENS: 'Lenses', RUBBER: 'Rubber', BANDANA: 'Mask', BLANKET: 'Bedroll', KNIT: 'Jumper', LACE: 'Laces',
    BRASS: 'Buckles', FLEECE: 'Fur',
  };
  // [the shader's number, name]. 8 is the eye's own and only the eyes have it.
  const FINISHES = [[0, 'Cloth'], [10, 'Canvas'], [1, 'Leather'], [3, 'Smooth'], [4, 'Rubber'], [5, 'Knit'], [6, 'Corduroy'], [9, 'Wool'], [7, 'Hair'], [2, 'Skin']];
  const PATTERNS = ['None', 'Stripes', 'Pinstripes', 'Checks', 'Dots', 'Zigzag', 'Camo', 'Splatter', 'Fade',
    'Hexagons', 'Scales', 'Tiger', 'Leopard', 'Bricks', 'Tartan', 'Waves', 'Carbon', 'Circuit', 'Cracks', 'Galaxy', 'Pixel camo', 'Halftone', 'Shards', 'Stars', 'Drips'];
  // What moves on a part, by the shader's number.
  const EFFECTS = ['None', 'Pulse', 'Rainbow', 'Flow', 'Flicker', 'Sheen', 'Two-tone'];
  const CUTS = ['Coat and cap', 'Hooded parka', 'Jumper and bush hat'];
  const SHAPES = ['star', 'heart', 'bolt', 'circle', 'ring', 'target', 'triangle', 'cross', 'bars', 'skull', 'smile', 'paw', 'flame', 'crown', 'eye', 'chevron',
    'moon', 'sun', 'drop', 'diamond', 'spade', 'club', 'gear', 'arrow', 'ghost', 'alien', 'cat', 'wings', 'sword', 'leaf', 'checker', 'stripe'];
  const MAX_DECALS = 16, SLOTS = 24;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d);
  const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
  const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, n);
  const newId = () => 's_' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

  // ---------- bases ----------
  function baseParts(base, kind) {
    const id = base === 'blank' ? 0 : base, P = RH.body.palette(id, OUTFIT[id], TEAM[id], kind), out = {};
    for (const name in RH.rig.MAT) {
      const p = P[RH.rig.MAT[name]];
      out[name] = { c: p.c, f: p.f, r: p.r, m: p.m, g: p.glow, pt: 0, pc: '#eee8da', ps: 0.06, pa: 0, pg: 0, fx: 0, fs: 1 };
    }
    // The rambler's jumper is striped with the jacket's colour.
    if (kind === 2) Object.assign(out.KNIT, { pt: 1, pc: OUTFIT[id].jacket, ps: 0.04 });
    if (base === 'blank') {
      for (const name in out) Object.assign(out[name], { c: '#bdb8ae', r: 0.85, m: 0, g: 0, pt: 0 });
      out.HAIR.c = '#8d887f';
      out.EYE.c = '#e8e3da';
      out.SOLE.c = '#77736c';
    }
    return out;
  }
  function make(base, kind) {
    base = base === 'blank' ? 'blank' : clamp(base | 0, 0, 3);
    kind = clamp(kind === undefined ? (base === 'blank' ? 0 : base & 1) : kind | 0, 0, 2);
    const blank = base === 'blank', iris = blank ? ['#5b5852', '#9a958c'] : RH.body.IRIS[base];
    return {
      v: 1, id: newId(), name: blank ? 'Blank' : ['Orange', 'Teal', 'Violet', 'Gold'][base] + ' remix', base, kind,
      grime: blank ? 0 : 1, beard: blank ? 0 : [0.62, 0.7, 0.22][kind], iris: iris[0], iris2: iris[1],
      parts: baseParts(base, kind), decals: [], paint: {},
    };
  }

  // ---------- safety ----------
  const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const B64 = /^[A-Za-z0-9+/=]*$/;
  function sanitizeDecal(d) {
    if (!d || typeof d !== 'object') return null;
    const k = ['text', 'emoji', 'shape', 'image'].indexOf(d.k) >= 0 ? d.k : null;
    if (!k) return null;
    const vec = (v, a) => [0, 1, 2].map((i) => num(v && v[i], -a, a, 0));
    const n = vec(d.n, 1), l = Math.hypot(n[0], n[1], n[2]);
    const out = {
      k, s: clean(d.s, k === 'text' ? 16 : 12), c: hex(d.c, '#ffffff'), o: hex(d.o, ''), p: vec(d.p, 3), n: l > 1e-3 ? n.map((v) => v / l) : [1, 0, 0],
      size: num(d.size, 0.02, 0.8, 0.14), rot: num(d.rot, -180, 180, 0), a: num(d.a, 0.1, 1, 1), mirror: !!d.mirror,
      st: num(d.st, 0.25, 4, 1), g: num(d.g, 0, 3, 0), flip: !!d.flip,
    };
    if (k === 'image') {
      if (typeof d.img !== 'string' || d.img.length > 150000 || !IMG.test(d.img)) return null;
      out.img = d.img;
    }
    return out;
  }
  function sanitize(o) {
    if (!o || typeof o !== 'object' || o.v !== 1) return null;
    const base = o.base === 'blank' ? 'blank' : clamp(o.base | 0, 0, 3), kind = clamp(o.kind | 0, 0, 2), s = make(base, kind);
    if (typeof o.id === 'string' && /^[a-z0-9_]{1,40}$/.test(o.id)) s.id = o.id;
    s.name = clean(o.name, 24) || s.name;
    s.grime = num(o.grime, 0, 1, s.grime);
    s.beard = num(o.beard, 0, 1, s.beard);
    s.iris = hex(o.iris, s.iris);
    s.iris2 = hex(o.iris2, s.iris2);
    for (const name in s.parts) {
      const q = o.parts && o.parts[name], p = s.parts[name];
      if (!q || typeof q !== 'object') continue;
      p.c = hex(q.c, p.c);
      if (name !== 'EYE' && FINISHES.some((f) => f[0] === q.f)) p.f = q.f;
      p.r = num(q.r, 0.05, 1, p.r);
      p.m = num(q.m, 0, 1, p.m);
      p.g = num(q.g, 0, 3, p.g);
      p.pt = num(q.pt, 0, PATTERNS.length - 1, p.pt) | 0;
      p.pc = hex(q.pc, p.pc);
      p.ps = num(q.ps, 0.008, 0.5, p.ps);
      p.pa = num(q.pa, -180, 180, p.pa);
      p.pg = num(q.pg, 0, 3, p.pg);
      p.fx = num(q.fx, 0, EFFECTS.length - 1, p.fx) | 0;
      p.fs = num(q.fs, 0.1, 3, p.fs);
    }
    s.decals = (Array.isArray(o.decals) ? o.decals : []).slice(0, MAX_DECALS).map(sanitizeDecal).filter(Boolean);
    for (const k of ['0', '1', '2']) {
      const v = o.paint && o.paint[k];
      if (typeof v === 'string' && v.length < 200000 && B64.test(v)) s.paint[k] = v;
    }
    return s;
  }

  // ---------- paint: a colour and an amount for every point of the mesh, run-length packed ----------
  function encodePaint(a) {
    const out = [];
    let any = false;
    for (let i = 0; i < a.length;) {
      let n = 1;
      while (n < 65535 && i + n * 4 < a.length && a[i + n * 4] === a[i] && a[i + n * 4 + 1] === a[i + 1] && a[i + n * 4 + 2] === a[i + 2] && a[i + n * 4 + 3] === a[i + 3]) n++;
      out.push(n & 255, n >> 8, a[i], a[i + 1], a[i + 2], a[i + 3]);
      if (a[i + 3]) any = true;
      i += n * 4;
    }
    if (!any) return '';
    let s = '';
    for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode.apply(null, out.slice(i, i + 8192));
    return btoa(s);
  }
  function decodePaint(text, verts) {
    const a = new Uint8Array(verts * 4);
    if (!text) return a;
    let s;
    try { s = atob(text); } catch (e) { return a; }
    for (let i = 0, at = 0; i + 6 <= s.length && at < a.length; i += 6) {
      let n = s.charCodeAt(i) | (s.charCodeAt(i + 1) << 8);
      for (; n > 0 && at < a.length; n--, at += 4) for (let c = 0; c < 4; c++) a[at + c] = s.charCodeAt(i + 2 + c);
    }
    return a;
  }

  // ---------- stickers ----------
  const PATHS = {
    star(g) { for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = -Math.PI / 2 + i * Math.PI / 5; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); },
    heart(g) { g.moveTo(0, 0.85); g.bezierCurveTo(-1.5, -0.1, -0.75, -1.15, 0, -0.4); g.bezierCurveTo(0.75, -1.15, 1.5, -0.1, 0, 0.85); g.closePath(); },
    bolt(g) { [[0.25, -1], [-0.55, 0.15], [-0.05, 0.15], [-0.25, 1], [0.55, -0.15], [0.05, -0.15]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); },
    circle(g) { g.arc(0, 0, 0.9, 0, 7); },
    ring(g) { g.arc(0, 0, 0.95, 0, Math.PI * 2); g.moveTo(0.62, 0); g.arc(0, 0, 0.62, 0, Math.PI * 2, true); },
    target(g) { for (const [r, i] of [[0.98, 0.72], [0.5, 0.26]]) { g.moveTo(r, 0); g.arc(0, 0, r, 0, Math.PI * 2); g.moveTo(i, 0); g.arc(0, 0, i, 0, Math.PI * 2, true); } },
    triangle(g) { g.moveTo(0, -0.95); g.lineTo(0.92, 0.7); g.lineTo(-0.92, 0.7); g.closePath(); },
    cross(g) { [[-0.3, -0.95], [0.3, -0.95], [0.3, -0.3], [0.95, -0.3], [0.95, 0.3], [0.3, 0.3], [0.3, 0.95], [-0.3, 0.95], [-0.3, 0.3], [-0.95, 0.3], [-0.95, -0.3], [-0.3, -0.3]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); },
    bars(g) { for (const y of [-0.7, -0.15, 0.4]) g.rect(-0.98, y, 1.96, 0.32); },
    skull(g) {
      g.moveTo(0.82, -0.15); g.arc(0, -0.15, 0.82, 0, Math.PI, true); g.lineTo(-0.82, 0.25); g.lineTo(-0.45, 0.45); g.lineTo(-0.45, 0.95); g.lineTo(0.45, 0.95); g.lineTo(0.45, 0.45); g.lineTo(0.82, 0.25); g.closePath();
      for (const x of [-0.34, 0.34]) { g.moveTo(x + 0.23, -0.05); g.arc(x, -0.05, 0.23, 0, Math.PI * 2, true); }
      g.moveTo(0, 0.2); g.lineTo(-0.11, 0.42); g.lineTo(0.11, 0.42); g.closePath();
    },
    smile(g) {
      g.arc(0, 0, 0.95, 0, Math.PI * 2);
      for (const x of [-0.33, 0.33]) { g.moveTo(x + 0.14, -0.28); g.arc(x, -0.28, 0.14, 0, Math.PI * 2, true); }
      g.moveTo(0.6, 0.18); g.quadraticCurveTo(0, 0.98, -0.6, 0.18); g.quadraticCurveTo(0, 0.52, 0.6, 0.18);
    },
    paw(g) { g.ellipse(0, 0.4, 0.52, 0.45, 0, 0, Math.PI * 2); for (const [x, y] of [[-0.68, -0.15], [-0.26, -0.6], [0.26, -0.6], [0.68, -0.15]]) { g.moveTo(x + 0.22, y); g.ellipse(x, y, 0.22, 0.28, x * 0.5, 0, Math.PI * 2); } },
    flame(g) { g.moveTo(0.05, -1); g.bezierCurveTo(0.35, -0.45, 0.9, -0.2, 0.7, 0.4); g.bezierCurveTo(0.55, 1.1, -0.55, 1.1, -0.7, 0.4); g.bezierCurveTo(-0.8, 0, -0.55, -0.25, -0.4, -0.45); g.quadraticCurveTo(-0.3, -0.05, -0.05, -0.1); g.quadraticCurveTo(-0.3, -0.5, 0.05, -1); g.closePath(); },
    crown(g) { [[-0.95, 0.6], [-0.95, -0.55], [-0.45, -0.05], [0, -0.85], [0.45, -0.05], [0.95, -0.55], [0.95, 0.6]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); },
    eye(g) { g.moveTo(-1, 0); g.quadraticCurveTo(0, -0.95, 1, 0); g.quadraticCurveTo(0, 0.95, -1, 0); g.moveTo(0.34, 0); g.arc(0, 0, 0.34, 0, Math.PI * 2, true); },
    chevron(g) { for (const y of [-0.55, 0.15]) { g.moveTo(-0.95, y); g.lineTo(0, y + 0.5); g.lineTo(0.95, y); g.lineTo(0.95, y + 0.4); g.lineTo(0, y + 0.9); g.lineTo(-0.95, y + 0.4); g.closePath(); } },
    moon(g) { g.arc(0, 0, 0.92, 0.9, Math.PI * 2 - 0.9); g.arc(0.42, 0, 0.74, Math.PI * 2 - 1.35, 1.35, true); g.closePath(); },
    sun(g) { g.arc(0, 0, 0.5, 0, Math.PI * 2); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, p = (r, d) => [Math.cos(a + d) * r, Math.sin(a + d) * r]; g.moveTo(...p(0.6, -0.2)); g.lineTo(...p(0.98, 0)); g.lineTo(...p(0.6, 0.2)); g.closePath(); } },
    drop(g) { g.moveTo(0, -1); g.bezierCurveTo(0.2, -0.45, 0.68, -0.05, 0.68, 0.36); g.arc(0, 0.32, 0.68, 0, Math.PI); g.bezierCurveTo(-0.68, -0.05, -0.2, -0.45, 0, -1); g.closePath(); },
    diamond(g) { g.moveTo(0, -0.98); g.lineTo(0.7, 0); g.lineTo(0, 0.98); g.lineTo(-0.7, 0); g.closePath(); },
    spade(g) { g.moveTo(0, -0.95); g.bezierCurveTo(1.5, 0.15, 0.75, 1, 0.1, 0.4); g.lineTo(0.32, 0.95); g.lineTo(-0.32, 0.95); g.lineTo(-0.1, 0.4); g.bezierCurveTo(-0.75, 1, -1.5, 0.15, 0, -0.95); g.closePath(); },
    club(g) { for (const [x, y] of [[0, -0.5], [-0.48, 0.18], [0.48, 0.18]]) { g.moveTo(x + 0.42, y); g.arc(x, y, 0.42, 0, Math.PI * 2); } g.moveTo(0.1, -0.1); g.lineTo(0.32, 0.95); g.lineTo(-0.32, 0.95); g.lineTo(-0.1, -0.1); g.closePath(); },
    gear(g) { for (let i = 0; i < 32; i++) { const a = (i - 0.5) * Math.PI / 16, k = i % 4 < 2 ? 0.96 : 0.72; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); g.moveTo(0.34, 0); g.arc(0, 0, 0.34, 0, Math.PI * 2, true); },
    arrow(g) { [[-0.95, -0.24], [0.1, -0.24], [0.1, -0.72], [0.95, 0], [0.1, 0.72], [0.1, 0.24], [-0.95, 0.24]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); },
    ghost(g) {
      g.arc(0, -0.2, 0.74, Math.PI, 0); g.lineTo(0.74, 0.92); g.lineTo(0.37, 0.64); g.lineTo(0, 0.92); g.lineTo(-0.37, 0.64); g.lineTo(-0.74, 0.92); g.closePath();
      for (const x of [-0.28, 0.28]) { g.moveTo(x + 0.15, -0.22); g.arc(x, -0.22, 0.15, 0, Math.PI * 2, true); }
    },
    alien(g) {
      g.moveTo(0, 0.96); g.bezierCurveTo(-0.5, 0.75, -0.86, 0.1, -0.8, -0.3); g.bezierCurveTo(-0.7, -1.18, 0.7, -1.18, 0.8, -0.3); g.bezierCurveTo(0.86, 0.1, 0.5, 0.75, 0, 0.96); g.closePath();
      for (const s of [-1, 1]) { g.moveTo(s * 0.12, 0.3); g.quadraticCurveTo(s * 0.12, -0.12, s * 0.62, -0.16); g.quadraticCurveTo(s * 0.62, 0.26, s * 0.12, 0.3); g.closePath(); }
    },
    cat(g) {
      g.moveTo(-0.85, -0.95); g.lineTo(-0.36, -0.58); g.quadraticCurveTo(0, -0.66, 0.36, -0.58); g.lineTo(0.85, -0.95); g.quadraticCurveTo(0.98, 0, 0.78, 0.36); g.quadraticCurveTo(0.45, 0.88, 0, 0.88); g.quadraticCurveTo(-0.45, 0.88, -0.78, 0.36); g.quadraticCurveTo(-0.98, 0, -0.85, -0.95); g.closePath();
      for (const x of [-0.36, 0.36]) { g.moveTo(x + 0.17, 0); g.ellipse(x, 0, 0.17, 0.12, 0, 0, Math.PI * 2, true); }
      g.moveTo(0, 0.5); g.lineTo(0.12, 0.34); g.lineTo(-0.12, 0.34); g.closePath();
    },
    wings(g) { for (const s of [-1, 1]) { g.moveTo(s * 0.08, 0.5); g.quadraticCurveTo(s * 0.15, -0.4, s * 0.98, -0.72); g.lineTo(s * 0.84, -0.3); g.lineTo(s * 0.86, -0.02); g.lineTo(s * 0.64, 0.06); g.lineTo(s * 0.62, 0.32); g.lineTo(s * 0.4, 0.32); g.lineTo(s * 0.34, 0.54); g.closePath(); } },
    sword(g) { [[0, -1], [0.14, -0.78], [0.14, 0.38], [0.42, 0.38], [0.42, 0.54], [0.1, 0.54], [0.1, 0.96], [-0.1, 0.96], [-0.1, 0.54], [-0.42, 0.54], [-0.42, 0.38], [-0.14, 0.38], [-0.14, -0.78]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); },
    leaf(g) { g.moveTo(0, -0.98); g.bezierCurveTo(0.95, -0.4, 0.75, 0.5, 0.06, 0.62); g.lineTo(0.06, 0.98); g.lineTo(-0.06, 0.98); g.lineTo(-0.06, 0.62); g.bezierCurveTo(-0.75, 0.5, -0.95, -0.4, 0, -0.98); g.closePath(); },
    checker(g) { for (let y = 0; y < 4; y++) for (let x = y % 2; x < 4; x += 2) g.rect(-0.98 + x * 0.49, -0.98 + y * 0.49, 0.49, 0.49); },
    stripe(g) { g.rect(-0.62, -1.1, 0.42, 2.2); g.rect(0.2, -1.1, 0.42, 2.2); },
  };
  const IMAGES = new Map();
  function image(url, again) {
    let img = IMAGES.get(url);
    if (!img) { img = new Image(); img.waiting = []; img.onload = () => { for (const f of img.waiting.splice(0)) f(); }; img.src = url; IMAGES.set(url, img); }
    if (!img.complete && again) img.waiting.push(again);
    return img.complete && img.naturalWidth ? img : null;
  }
  // One sticker into its 256 px cell of a 4 x 4 sheet. again: called when a picture has only now arrived.
  function paintCell(g, i, d, again) {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 256;
    g.clearRect(x, y, 256, 256);
    g.save();
    g.beginPath(); g.rect(x + 3, y + 3, 250, 250); g.clip();
    g.translate(x + 128, y + 128);
    if (d.flip) g.scale(-1, 1);
    g.globalAlpha = d.a;
    g.fillStyle = d.c;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (d.k === 'shape') {
      const path = PATHS[d.s] || PATHS.star;
      g.scale(112, 112);
      g.beginPath(); path(g);
      if (d.o) { g.lineWidth = 0.14; g.lineJoin = 'round'; g.strokeStyle = d.o; g.stroke(); }
      g.fill();
    } else if (d.k === 'image') {
      const img = image(d.img, again);
      if (img) { const k = 244 / Math.max(img.naturalWidth, img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; g.drawImage(img, -w / 2, -h / 2, w, h); }
    } else {
      const text = d.s || (d.k === 'emoji' ? '🔥' : 'TEXT');
      const font = (px) => (d.k === 'emoji' ? `${px}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif` : `800 ${px}px "Big Shoulders Stencil Display", Impact, sans-serif`);
      g.font = font(200);
      const px = Math.max(12, Math.min(200, 200 * 232 / Math.max(1, g.measureText(text).width)));
      g.font = font(px);
      if (d.o && d.k === 'text') { g.lineWidth = px * 0.14; g.lineJoin = 'round'; g.strokeStyle = d.o; g.strokeText(text, 0, 0); }
      g.fillText(text, 0, 0);
    }
    g.restore();
  }
  // Where each sticker lies on the body: its middle, the way it faces and its right-hand edge. A mirrored one twice.
  function slots(skin) {
    const out = [];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const add = (d, cell, p, n, rot) => {
      if (out.length >= SLOTS) return;
      const up = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], T = unit(cross(up, n)), B = cross(n, T), c = Math.cos(rot), s = Math.sin(rot);
      out.push({ p, n, t: T.map((v, i) => v * c + B[i] * s), size: d.size, high: d.size * (d.st || 1), glow: d.g || 0, cell });
    };
    skin.decals.forEach((d, i) => {
      const r = d.rot * Math.PI / 180;
      add(d, i, d.p, d.n, r);
      if (d.mirror) add(d, i, [d.p[0], d.p[1], -d.p[2]], [d.n[0], d.n[1], -d.n[2]], -r);
    });
    return out;
  }

  // ---------- into what is drawn ----------
  const hash = (s) => { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  const COMPILED = new Map();
  function compile(skin) {
    if (!skin) return null;
    const key = hash(JSON.stringify(skin));
    let c = COMPILED.get(key);
    if (c) return c;
    const atlas = document.createElement('canvas');
    atlas.width = atlas.height = 1024;
    const g = atlas.getContext('2d');
    c = { key, skin, kind: skin.kind, slots: slots(skin), atlas, tex: null, geos: {}, arms: {} };
    const draw = (d, i) => paintCell(g, i, d, () => { draw(d, i); if (c.tex) c.tex.needsUpdate = true; });
    skin.decals.forEach(draw);
    COMPILED.set(key, c);
    return c;
  }

  // ---------- kept in the browser ----------
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem('roundhouse.' + k)) || d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem('roundhouse.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const all = () => read('skins', []).map(sanitize).filter(Boolean);
  const get = (id) => all().find((s) => s.id === id) || null;
  function put(skin) {
    const list = all(), i = list.findIndex((s) => s.id === skin.id);
    if (i >= 0) list[i] = skin; else list.push(skin);
    return write('skins', list);
  }
  function remove(id) {
    write('skins', all().filter((s) => s.id !== id));
    setWorn(worn().map((w) => (w === id ? '' : w)));
  }
  // Who wears which: [you, bot 1, bot 2, bot 3], a skin's id or ''.
  function worn() { const w = read('worn', []); return [0, 1, 2, 3].map((i) => (typeof w[i] === 'string' ? w[i] : '')); }
  function setWorn(w) { return write('worn', w); }

  // What goes to the others online for slot i of worn(): the skin itself, lighter if it is very large.
  function wire(i) {
    const s = get(worn()[i]);
    if (!s) return null;
    if (JSON.stringify(s).length > 250000) s.paint = {};
    if (JSON.stringify(s).length > 250000) s.decals = s.decals.filter((d) => d.k !== 'image');
    return s;
  }

  // ---------- the match ----------
  const match = [];
  // mode: the game's ('attract', '1p', 'host', 'guest'); theirs: online, every seat's skin as the host sent it.
  function deal(mode, count, mySeat, theirs) {
    match.length = 0;
    if (mode === 'attract') return;
    const mine = worn();
    for (let i = 0; i < count; i++) {
      let s = null;
      if (i === mySeat) s = get(mine[0]);
      else if (mode === '1p') s = get(mine[i]);
      else if (theirs && theirs[i]) s = sanitize(theirs[i]);
      match[i] = compile(s);
    }
  }
  const of = (seat) => match[seat] || null;

  Object.assign(RH, {
    TEAM, OUTFIT,
    skins: { LABEL, FINISHES, PATTERNS, EFFECTS, CUTS, SHAPES, MAX_DECALS, SLOTS, make, baseParts, sanitize, encodePaint, decodePaint, paintCell, slots, compile, all, get, put, remove, worn, setWorn, wire, deal, of, newId },
  });
})(globalThis.RH = globalThis.RH || {});
