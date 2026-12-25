// Cameras, the guns in your own hands and the fly-round behind the menu.
(function (RH) {
  'use strict';

  const RAD = Math.PI / 180;
  const JUMP_SPEED = 240;

  // Easing and timing helpers. Everything that follows a target uses exp damping with dt.
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (t) => t * t * (3 - 2 * t);
  const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const seg = (t, a, b) => smooth(clamp01((t - a) / (b - a)));
  const hump = (t, a, b) => { const u = (t - a) / (b - a); return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u); };
  const follow = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));
  const passed = (prev, now, at) => prev < at && now >= at;
  const backOut = (t) => { const c = 1.25, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };

  // Damped springs: x is the offset, v its speed; w the natural frequency, z the damping ratio.
  const spring = (w, z) => ({ x: 0, v: 0, w, z });
  // A shove that peaks near `amount` whatever the stiffness.
  const shove = (s, amount) => { s.v += amount * s.w * 2.3; };
  function stepSprings(list, dt) {
    if (dt <= 0) return;
    const n = Math.min(16, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < list.length; i++) {
      const s = list[i], k = s.w * s.w, c = 2 * s.z * s.w;
      for (let j = 0; j < n; j++) { s.v += (-k * s.x - c * s.v) * h; s.x += s.v * h; }
    }
  }

  // Moves cur towards to by at most rate * dt (a hard ceiling on how fast something may change).
  const approach = (cur, to, rate, dt) => { const d = to - cur, m = rate * dt; return d > m ? cur + m : d < -m ? cur - m : to; };
  // Rays that give a third-person lens some thickness: the line itself and a small cross round
  // its far end (sideways, up/down), in sim units.
  const LENS = [[0, 0], [13, 0], [-13, 0], [0, 10], [0, -10]];
  // Guns that throw a brass case out of the right side in your own hands.
  const BRASS = { pistol: 1, smg: 0.85, ar: 0.95, burst: 0.95, rifle: 1.25, shotgun: 1.6, mini: 0.8 };

  // How each gun kicks in the hands (viewmodel) and how much it rocks the camera.
  // w: spring stiffness (snappy for light guns, slow for heavy). Distances in metres, angles in radians.
  const RECOIL = {
    pistol:   { w: 24, back: 0.034, up: 0.006, side: 0.004, pitch: 0.13, yaw: 0.03, roll: 0.06, camP: 0.006, camY: 0.002, camR: 0.004 },
    smg:      { w: 32, back: 0.017, up: 0.002, side: 0.003, pitch: 0.035, yaw: 0.016, roll: 0.022, camP: 0.0028, camY: 0.0016, camR: 0.003 },
    shotgun:  { w: 15, back: 0.08, up: 0.018, side: 0.006, pitch: 0.27, yaw: 0.04, roll: 0.08, camP: 0.022, camY: 0.004, camR: 0.012 },
    ar:       { w: 26, back: 0.026, up: 0.004, side: 0.003, pitch: 0.06, yaw: 0.018, roll: 0.03, camP: 0.0048, camY: 0.0019, camR: 0.004 },
    revolver: { w: 15, back: 0.062, up: 0.02, side: 0.005, pitch: 0.36, yaw: 0.04, roll: 0.08, camP: 0.017, camY: 0.004, camR: 0.009 },
    burst:    { w: 28, back: 0.021, up: 0.003, side: 0.003, pitch: 0.042, yaw: 0.014, roll: 0.022, camP: 0.004, camY: 0.0016, camR: 0.003 },
    crossbow: { w: 17, back: 0.03, up: 0.006, side: 0.003, pitch: 0.07, yaw: 0.016, roll: 0.035, camP: 0.005, camY: 0.002, camR: 0.004 },
    mini:     { w: 30, back: 0.011, up: 0.0022, side: 0.0032, pitch: 0.016, yaw: 0.011, roll: 0.016, camP: 0.0015, camY: 0.0012, camR: 0.002 },
    rifle:    { w: 16, back: 0.075, up: 0.012, side: 0.005, pitch: 0.19, yaw: 0.03, roll: 0.06, camP: 0.017, camY: 0.003, camR: 0.01 },
    launcher: { w: 12, back: 0.1, up: 0.028, side: 0.006, pitch: 0.12, yaw: 0.03, roll: 0.05, camP: 0.022, camY: 0.004, camR: 0.012 },
    ray:      { w: 16, back: 0.05, up: 0.01, side: 0.004, pitch: 0.13, yaw: 0.02, roll: 0.05, camP: 0.012, camY: 0.002, camR: 0.008 },
    stay:     { w: 22, back: 0.03, up: 0.008, side: 0.006, pitch: 0.1, yaw: 0.03, roll: 0.07, camP: 0.005, camY: 0.002, camR: 0.004 },
    bottle:   { w: 12, back: -0.06, up: 0.05, side: 0.0, pitch: -0.3, yaw: 0.0, roll: 0.05, camP: 0.002, camY: 0, camR: 0 },
    boogie:   { w: 11, back: -0.05, up: 0.06, side: 0.0, pitch: -0.25, yaw: 0.0, roll: -0.08, camP: 0.002, camY: 0, camR: 0 },
    yeet:     { w: 14, back: 0.07, up: 0.016, side: 0.004, pitch: 0.18, yaw: 0.02, roll: 0.06, camP: 0.016, camY: 0.003, camR: 0.01 },
    groen:    { w: 16, back: 0.055, up: 0.012, side: 0.006, pitch: 0.17, yaw: 0.03, roll: 0.07, camP: 0.012, camY: 0.003, camR: 0.007 },
    bone:     { w: 17, back: 0.06, up: 0.016, side: 0.006, pitch: 0.2, yaw: 0.03, roll: 0.09, camP: 0.012, camY: 0.003, camR: 0.008 },
    meeuw:    { w: 13, back: 0.07, up: 0.03, side: 0.006, pitch: 0.16, yaw: 0.03, roll: 0.1, camP: 0.012, camY: 0.003, camR: 0.01 },
    drek:     { w: 11, back: 0.085, up: 0.03, side: 0.008, pitch: 0.14, yaw: 0.03, roll: 0.07, camP: 0.016, camY: 0.004, camR: 0.01 },
    knol:     { w: 10, back: 0.13, up: 0.04, side: 0.01, pitch: 0.32, yaw: 0.05, roll: 0.1, camP: 0.035, camY: 0.006, camR: 0.02 },
  };
  // The plain guns, which come in two makes ('smg' and 'smg1'): same handling, another look (src/guns.js).
  const MADE = RH.MADE;
  const baseOf = RH.baseMake;
  // Magazine reloads: how far the gun rolls and tips to show the well, and where the free hand goes.
  const MAG = {
    pistol:   { roll: 0.55, pitch: 0.2, hx: -0.04, hy: -0.16, hz: 0.04, slide: 0.8 },
    smg:      { roll: 0.42, pitch: 0.1, hx: -0.07, hy: -0.17, hz: 0.03, slide: 0.8 },
    ar:       { roll: 0.5, pitch: 0.1, hx: -0.08, hy: -0.18, hz: 0.03, slide: 0.8 },
    burst:    { roll: 0.44, pitch: 0.16, hx: -0.27, hy: -0.15, hz: 0.03, slide: 0.8 },
    rifle:    { roll: 0.62, pitch: 0.08, hx: -0.12, hy: -0.15, hz: 0.03, slide: 0.76 },
    mini:     { roll: -0.24, pitch: 0.14, hx: -0.17, hy: -0.24, hz: -0.1, slide: 0.84 },
    launcher: { roll: 0.2, pitch: -0.18, hx: -0.3, hy: -0.06, hz: 0.04, slide: 2 },
  };
  // Aimed: how far out the gun is held. Nothing is ever clipped away: the whole gun, stock and all, stays in view
  // under the sight line (a cut stock shows its hollow inside).
  const ADS = {
    pistol: -0.5, smg: -0.56, ar: -0.56, revolver: -0.5, burst: -0.33, crossbow: -0.56, shotgun: -0.54, rifle: -0.54,
    launcher: -0.64, mini: -0.56, drek: -0.64, ray: -0.6, knol: -0.56,
    stay: -0.5, bottle: -0.48, boogie: -0.48, yeet: -0.6, bone: -0.56, groen: -0.6, meeuw: -0.6,
  };
  // Swimming: the free hand's way through your own view, an eighth of a stroke apart (right, up, back from the
  // eye, metres): in ahead, out long, down and past, then round the left side to the front again.
  const STROKE = [[-0.13, -0.13, -0.62], [-0.12, -0.19, -0.68], [-0.2, -0.27, -0.6], [-0.34, -0.36, -0.42], [-0.5, -0.42, -0.2], [-0.62, -0.3, -0.1], [-0.6, -0.12, -0.2], [-0.36, -0.05, -0.42]];
  // Reload/animation channels: gun x y z, pitch yaw roll, free hand x y z, trigger hand x y z.
  const CH = 12;
  const setRect = (r, x, y, w, h) => { r.x = x; r.y = y; r.w = w; r.h = h; };

  // Darkening drawn over each pane: aiming tunnel, the blink of putting an eye to the scope,
  // and the soft shadow inside the scope that slides when the rifle moves.
  const OVERLAY_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const OVERLAY_FS = [
    'uniform float uAspect, uTunnel, uBlink, uScope; uniform vec2 uOff; varying vec2 vUv;',
    'void main() {',
    '  vec2 p = (vUv - 0.5) * 2.0;',
    '  if (uAspect > 1.0) p.x *= uAspect; else p.y /= uAspect;',
    '  float d = length(p);',
    '  float a = uTunnel * smoothstep(0.3, 1.6, d);',
    '  float s = length(p - uOff);',
    '  a = max(a, uScope * (smoothstep(0.6, 0.8, s) * 0.9 + smoothstep(0.0, 0.8, d) * 0.1));',
    '  a = max(a, uBlink * (0.55 + 0.45 * smoothstep(0.0, 1.0, d)));',
    '  gl_FragColor = vec4(0.0, 0.0, 0.0, clamp(a, 0.0, 1.0));',
    '}',
  ].join('\n');

  // ---- Glow and grade: a light pass over each finished pane ----
  // The pane is drawn to the screen exactly as before (MSAA, tone mapping and every material
  // untouched), then copied to a texture. Its brightest parts are blurred at half, quarter and
  // eighth size and added back, so bulbs, flashes, neon and embers bloom into the haze. The same
  // blur levels carry plain brightness, which gives a soft local contrast (big shapes separate from
  // their surroundings, corners sink a little), and a light split tone per map. All in display
  // space, so nothing about the maps' tone mapping changes. Fixed shaders: no recompiles.
  const POST_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  // Half-size bright pass from the full pane: rgb = what blooms, a = plain brightness.
  const BRIGHT_FS = [
    'uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold, uKnee; varying vec2 vUv;',
    'void main() {',
    '  vec3 c = 0.25 * (texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb',
    '    + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb);',
    '  float l = max(c.r, max(c.g, c.b));',
    '  float s = clamp(l - uThreshold + uKnee, 0.0, 2.0 * uKnee);',
    '  s = s * s / (4.0 * uKnee + 1e-4);',
    '  float k = max(s, l - uThreshold) / max(l, 1e-4);',
    '  gl_FragColor = vec4(c * k, dot(c, vec3(0.2126, 0.7152, 0.0722)));',
    '}',
  ].join('\n');
  // 2x2 box down to the next level.
  const DOWN_FS = [
    'uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;',
    'void main() {',
    '  gl_FragColor = 0.25 * (texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)) + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0))',
    '    + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)) + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)));',
    '}',
  ].join('\n');
  // 9-tap Gaussian in five linear fetches, one direction per pass.
  const BLUR_FS = [
    'uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;',
    'void main() {',
    '  vec2 a = uDir * 1.3846153846, b = uDir * 3.2307692308;',
    '  gl_FragColor = texture2D(tSrc, vUv) * 0.2270270270',
    '    + (texture2D(tSrc, vUv + a) + texture2D(tSrc, vUv - a)) * 0.3162162162',
    '    + (texture2D(tSrc, vUv + b) + texture2D(tSrc, vUv - b)) * 0.0702702703;',
    '}',
  ].join('\n');
  const FINAL_FS = [
    'uniform sampler2D tSrc, tA, tB, tC; uniform float uBloom, uClarity; uniform vec3 uLow, uHigh; varying vec2 vUv;',
    'void main() {',
    '  vec3 c = texture2D(tSrc, vUv).rgb;',
    '  vec4 a = texture2D(tA, vUv), b = texture2D(tB, vUv), d = texture2D(tC, vUv);',
    '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    // Local contrast against the wide surroundings (quarter and eighth levels).
    '  float mean = b.a * 0.45 + d.a * 0.55;',
    '  c *= clamp(1.0 + uClarity * (l - mean) / (mean + 0.1), 0.75, 1.3);',
    // Split tone: shadows and highlights nudged towards each map\'s own colours.
    '  c *= mix(uLow, vec3(1.0), smoothstep(0.0, 0.42, l));',
    '  c = mix(c, c * uHigh, smoothstep(0.45, 1.0, l));',
    // Bloom: tight, medium and wide, screen-blended so it never clips hard.
    '  vec3 g = uBloom * (a.rgb * 0.42 + b.rgb * 0.36 + d.rgb * 0.32);',
    '  c = 1.0 - (1.0 - c) * (1.0 - g);',
    // A trace of noise keeps soft gradients in the haze from banding.
    '  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
    '  gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);',
    '}',
  ].join('\n');

  // How each map glows and is graded. low: shadow tint (multiplier), high: highlight tint.
  const LOOK = {
    roundhouse: { threshold: 0.6, knee: 0.22, bloom: 0.9, clarity: 0.26, low: [0.94, 0.97, 1.06], high: [1.03, 1.0, 0.95] },
    beach: { threshold: 0.86, knee: 0.12, bloom: 0.35, clarity: 0.24, low: [0.97, 0.99, 1.04], high: [1.02, 1.005, 0.98] },
    base: { threshold: 0.84, knee: 0.14, bloom: 0.4, clarity: 0.26, low: [0.96, 0.98, 1.05], high: [1.03, 1.0, 0.96] },
    // Dust-dry dark with hot pools of light: a wide soft bloom off the screen, the shafts and the neon.
    cinema: { threshold: 0.62, knee: 0.24, bloom: 0.8, clarity: 0.24, low: [0.95, 0.97, 1.06], high: [1.04, 1.0, 0.94] },
    // Black stone and two colours: only the lines of light and the sunlit edges glow, the darks stay neutral.
    plumb: { threshold: 0.72, knee: 0.2, bloom: 0.55, clarity: 0.22, low: [0.98, 0.99, 1.03], high: [1.0, 1.0, 1.01] },
    // Bright cloud: only the light of the spirit and the edges against the sun go over.
    nimbus: { threshold: 0.9, knee: 0.1, bloom: 0.5, clarity: 0.2, low: [0.98, 0.99, 1.04], high: [1.01, 1.0, 0.98] },
  };

  class Post {
    constructor(THREE, renderer) {
      this.THREE = THREE;
      this.renderer = renderer;
      const ext = renderer.extensions;
      this.ok = renderer.capabilities.isWebGL2;
      this.type = this.ok && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float')) ? THREE.HalfFloatType : THREE.UnsignedByteType;
      this.slots = [];
      this.pos = new THREE.Vector2();
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.scene = new THREE.Scene();
      const mat = (fs, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: POST_VS, fragmentShader: fs, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
      this.bright = mat(BRIGHT_FS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.6 }, uKnee: { value: 0.2 } });
      this.down = mat(DOWN_FS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
      this.blur = mat(BLUR_FS, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
      this.final = mat(FINAL_FS, {
        tSrc: { value: null }, tA: { value: null }, tB: { value: null }, tC: { value: null },
        uBloom: { value: 0.8 }, uClarity: { value: 0.2 }, uLow: { value: new THREE.Vector3(1, 1, 1) }, uHigh: { value: new THREE.Vector3(1, 1, 1) },
      });
      this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final);
      this.quad.frustumCulled = false;
      this.scene.add(this.quad);
      this.setLook('roundhouse');
    }

    setLook(theme, over) {
      const L = Object.assign({}, LOOK[theme] || LOOK.roundhouse, over || {});
      this.bright.uniforms.uThreshold.value = L.threshold;
      this.bright.uniforms.uKnee.value = L.knee;
      const u = this.final.uniforms;
      u.uBloom.value = L.bloom;
      u.uClarity.value = L.clarity;
      u.uLow.value.fromArray(L.low);
      u.uHigh.value.fromArray(L.high);
    }

    // Textures for one pane, remade only when its size changes.
    slot(i, w, h) {
      const THREE = this.THREE;
      let s = this.slots[i];
      if (s && s.w === w && s.h === h) return s;
      if (s) { s.src.dispose(); for (const t of s.rts) t.dispose(); }
      const rt = (d) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d)), {
        type: this.type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
      });
      const src = new THREE.FramebufferTexture(w, h);
      src.minFilter = src.magFilter = THREE.LinearFilter;
      // Three levels, each with a spare of the same size for the two blur directions.
      const rts = [rt(2), rt(2), rt(4), rt(4), rt(8), rt(8)];
      s = this.slots[i] = { w, h, src, rts };
      return s;
    }

    pass(mat, target) {
      this.quad.material = mat;
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.scene, this.cam);
    }

    // x, y, w, h: the pane in CSS pixels from the bottom left (as setViewport takes them).
    apply(i, x, y, w, h) {
      if (!this.ok) return;
      const renderer = this.renderer, pr = renderer.getPixelRatio();
      const W = Math.floor(w * pr), H = Math.floor(h * pr);
      if (W < 8 || H < 8) return;
      const s = this.slot(i, W, H), r = s.rts;
      renderer.copyFramebufferToTexture(this.pos.set(Math.floor(x * pr), Math.floor(y * pr)), s.src);
      const bu = this.bright.uniforms, du = this.down.uniforms, lu = this.blur.uniforms;
      bu.tSrc.value = s.src; bu.uTexel.value.set(1 / W, 1 / H);
      this.pass(this.bright, r[0]);
      for (let k = 0; k < 3; k++) {
        const a = r[k * 2], b = r[k * 2 + 1], tw = 1 / a.width, th = 1 / a.height;
        if (k > 0) { const p = r[k * 2 - 2]; du.tSrc.value = p.texture; du.uTexel.value.set(1 / p.width, 1 / p.height); this.pass(this.down, a); }
        lu.tSrc.value = a.texture; lu.uDir.value.set(tw, 0); this.pass(this.blur, b);
        lu.tSrc.value = b.texture; lu.uDir.value.set(0, th); this.pass(this.blur, a);
      }
      const fu = this.final.uniforms;
      fu.tSrc.value = s.src; fu.tA.value = r[0].texture; fu.tB.value = r[2].texture; fu.tC.value = r[4].texture;
      this.quad.material = this.final;
      renderer.setRenderTarget(null);
      renderer.render(this.scene, this.cam);
    }

    dispose() {
      for (const s of this.slots) if (s) { s.src.dispose(); for (const t of s.rts) t.dispose(); }
      this.slots = [];
    }
  }

  // Adaptive resolution: steps of the pixel ratio (and, last, the glow pass) chosen from the
  // measured frame time, so a slower machine stays smooth instead of dropping frames.
  const QUALITY = [1, 0.86, 0.74, 0.64, 0.64];

  class View {
    constructor(canvas, arena) {
      const THREE = window.THREE;
      this.THREE = THREE;
      this.arena = arena;
      const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
      // The ferry in the cinema is cut off at the plane of the screen until she is through it (src/tideview.js).
      renderer.localClippingEnabled = true;
      // Up to 2x on dense screens; the adaptive steps below bring it down if frames run long.
      this.prMax = Math.min(window.devicePixelRatio || 1, 2);
      this.quality = { level: 0, t: 0, n: 0, sum: 0, good: 0, last: 0, drops: [0, 0, 0, 0, 0] };
      // ?q=N pins a quality step (0 best), for testing.
      const pin = /[?&]q=(\d)/.exec(location.search);
      if (pin) this.quality.pinned = this.quality.level = Math.min(QUALITY.length - 1, +pin[1]);
      renderer.setPixelRatio(Math.max(0.6, this.prMax * QUALITY[this.quality.level]));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      // Casters that stand still are kept in a cached shadow map; only moving ones are redrawn (src/shadowcache.js).
      this.shadowCache = RH.shadowCache ? RH.shadowCache(THREE, renderer) : null;
      renderer.autoClear = false;
      // Film-like response so lamp pools roll off instead of clipping; sRGB out.
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      // Asking the card after errors in every shader holds the page up for each one of them.
      renderer.debug.checkShaderErrors = /[?&]dev\b/.test(location.search);
      this.pmrem = new THREE.PMREMGenerator(renderer);
      RH.tune.matrices(THREE);
      RH.fuse.start(THREE);
      this.aniso = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 1);
      // ?nofx turns the glow pass off (for comparing).
      this.post = /[?&]nofx\b/.test(location.search) ? null : new Post(THREE, renderer);
      if (this.post && !this.post.ok) this.post = null;
      this.pickups = new Map();
      // Guns and pickup models are made from a kit of their own, not a map's, so they outlast a change of map. The
      // spare ones wait here: pickups by item (see takePickup), guns for the figures' hands by type (see rack), and
      // the list of what is still to be made ready while the menu is up (see prewarm).
      this.gear = RH.makeKit(THREE);
      this.pickupPool = new Map();
      this.gunPool = new Map();
      this.rack = {
        take: (type) => { const list = this.gunPool.get(type), gun = list && list.length ? list.pop() : RH.models.solidWeapon(this.gear, type); RH.fuse.watch(gun); return gun; },
        give: (type, gun) => { const list = this.gunPool.get(type); if (list) list.push(gun); else this.gunPool.set(type, [gun]); },
      };
      this.warmList = null;
      this.touches = [];
      this.retired = [];
      this.buildWorld(arena);
      this.eyes = [0, 1, 2, 3].map((id) => this.makeEye(id));
      this.orbit = new THREE.PerspectiveCamera(50, 1.6, 0.2, 400);
      this.shot = null; this.panT = 0;
      this.calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      // Free camera for the dev hook: {x, y, z, yaw, pitch} in sim units, or null.
      this.fly = null;
      this.flyCam = new THREE.PerspectiveCamera(70, 1.6, 0.05, 400);
      this.flyCam.rotation.order = 'YXZ';
      this.w = this.h = 1;
      this.time = 0;
      this.seen = new Set();
      this.rectCache = [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 1, h: 1 }];
      this.overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.overlayScene = new THREE.Scene();
      this.overlayMat = new THREE.ShaderMaterial({
        uniforms: { uAspect: { value: 1 }, uTunnel: { value: 0 }, uBlink: { value: 0 }, uScope: { value: 0 }, uOff: { value: new THREE.Vector2() } },
        vertexShader: OVERLAY_VS, fragmentShader: OVERLAY_FS, transparent: true, depthTest: false, depthWrite: false,
      });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.overlayMat);
      quad.frustumCulled = false;
      this.overlayScene.add(quad);
    }

    // Everything that belongs to one map: the world, the fighters, effects and pickups.
    buildWorld(arena) {
      const THREE = this.THREE;
      this.arena = arena;
      this.world = new RH.World(THREE, arena);
      this.scene = this.world.scene;
      // A world may set its own exposure and hand over a small scene for reflections.
      if (this.renderer) {
        this.renderer.toneMappingExposure = this.world.exposure || 1;
        if (this.world.envScene && !this.scene.environment) {
          this.scene.environment = this.pmrem.fromScene(this.world.envScene, 0.02).texture;
          this.world.envScene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
          this.world.envScene = null;
        }
        // Sharp textures at grazing angles: floors, walls and rails read further away.
        const aniso = this.aniso;
        this.scene.traverse((o) => {
          for (const m of [].concat(o.material || [])) {
            // Whatever is still one flat colour gets a surface (kit.flat has done its own).
            if (!o.isSkinnedMesh) RH.art.detail(m);
            for (const k of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'emissiveMap']) {
              const t = m[k];
              if (t && t.isTexture && t.generateMipmaps !== false && t.anisotropy < aniso) { t.anisotropy = aniso; t.needsUpdate = true; }
            }
          }
        });
        if (this.post) this.post.setLook(arena.layout.theme || 'roundhouse', this.world.look);
      }
      // The world's own sky and sun, which the guns in hand are lit to match.
      this.sun = this.hemi = null;
      this.scene.traverse((o) => {
        if (o.isDirectionalLight && o.castShadow && !this.sun) this.sun = o;
        if (o.isHemisphereLight && !this.hemi) this.hemi = o;
      });
      if (this.eyes) for (const e of this.eyes) this.lightEye(e);
      // Two fighters to begin with; the third and fourth are made when a game first has them.
      this.fighters = [];
      this.stands = [];
      this.seat(Math.max(2, this.seated || 2));
      this.fx = new RH.Effects(THREE, this.scene, this.gear);
      if (this.turner) this.turner = null;
      if (arena.plumb) this.turner = this.makeTurner(arena.plumb.ceil);
      // The roundhouse's moving hazards (src/haunt.js); the beach has none.
      // Skeleton Gun victims (src/bones.js).
      this.boneView = RH.BoneView ? new RH.BoneView(THREE, this.scene, this.gear, this.fx) : null;
      // Die Groene's victims and the lumps they lose (src/groeneview.js).
      this.drumFire = RH.DrumFire && arena.barrels.length ? new RH.DrumFire(THREE, this.scene, this.gear, arena, this.world, this.fx) : null;
      this.gooView = RH.GooView ? new RH.GooView(THREE, this.scene, this.gear, this.fx) : null;
      // Jetpacks on the fighters' backs, their flames and smoke (src/jetpack.js).
      this.jetView = RH.jetpack ? new RH.jetpack.JetView(THREE, this.scene, this.gear) : null;
      // Tanks, jets, drones and launchers (src/vehview.js), on maps that have them.
      // Made from the kit that outlasts the map, so a second visit does not build them again, where there is memory for it.
      const machines = RH.tune.roomy ? this.gear : this.world.kit;
      this.veh = RH.VehView && arena.vehicles && arena.vehicles.length ? new RH.VehView(THREE, this.scene, machines, this.fx, arena, this.world) : null;
      this.far = this.veh ? this.veh.far : 400;
      // The Leader on the army base (src/leaderview.js) animates the statue the world built.
      this.leader = RH.LeaderView && this.world.leaderRig ? new RH.LeaderView(THREE, this.scene, machines, this.fx, arena, this.world) : null;
      this.haunt = RH.HazardView && (arena.theme || 'roundhouse') === 'roundhouse' && arena.turntable ? new RH.HazardView(THREE, this.scene, this.world.kit, arena, this.world, this.fx) : null;
      // The night ferry in the cinema: the screen breaking, the ship, the water (src/tideview.js).
      this.tide = RH.TideView && arena.theme === 'cinema' ? new RH.TideView(THREE, this.scene, this.world.kit, this.fx, arena, this.world) : null;
      this.pickups.clear();
      // Whatever stands in the scene as a group of parts is drawn joined (src/fuse.js), but for the bodies.
      for (const o of this.scene.children) if (o.isGroup && !this.fighters.some((f) => f.root === o) && !this.stands.includes(o)) RH.fuse.watch(o);
      // What the effects, the bones and the jetpacks would otherwise build the first time they are needed.
      this.loose = [];
      try {
        this.loose.push(this.fx.warm());
        if (this.boneView) for (let i = 0; i < 4; i++) this.boneView.figure(i);
        if (this.gooView) this.gooView.warm();
        if (this.jetView) for (let i = 0; i < 4; i++) this.jetView.pack(i);
      } catch (err) { console.error(err); }
      // Every shader the world can show, the hidden effect pools and the spare guns included, compiled now while the
      // map loads rather than in the middle of a fight the first time an effect appears. The first frame then draws
      // it all once (touchWorld).
      if (this.renderer) {
        this.compileAll();
        this.fresh = 1;
        // Nothing is shown until the map is ready (settle): the loading screen is over it anyway, and a browser
        // that has no canvas to put on the page gets through the wait sooner.
        this.renderer.domElement.style.visibility = 'hidden';
      }
    }

    // Asks for every shader the map and what stands in it need. Asking is quick: the browser builds them on the side.
    compileAll() {
      const THREE = this.THREE, bag = this.bagOf(this.spares());
      this.scene.add(bag);
      RH.tune.single(THREE, [this.scene]);
      try {
        this.renderer.compile(this.scene, new THREE.PerspectiveCamera());
        RH.tune.shades(this.renderer, this.scene, new THREE.PerspectiveCamera());
        if (this.eyes) for (const e of this.eyes) if (Object.keys(e.guns).length) this.renderer.compile(e.vm, e.camera);
      } catch (err) { console.error(err); }
      RH.tune.pin(this.renderer);
      this.scene.remove(bag);
      bag.clear();
    }
    // The first frames of a map: the shaders of what the match put in it are asked for too, then nothing is drawn (so
    // the page stays alive) until they are all built, and then everything is drawn once. True when that is done.
    settle() {
      if (this.fresh === 1) { this.compileAll(); this.fresh = 2; this.freshAt = performance.now(); return false; }
      if (!RH.tune.ready(this.renderer) && performance.now() - this.freshAt < 30000) return false;
      this.touchWorld();
      RH.tune.pin(this.renderer);
      this.renderer.domElement.style.visibility = '';
      return true;
    }

    // What this map's effects own but only hang in the scene while it is in use (see RH.shelve in src/fx.js).
    shelved() {
      const list = this.loose.concat(this.fx.shelved());
      if (this.boneView) for (const f of this.boneView.figs) if (f) list.push(f.root);
      if (this.gooView) list.push(...this.gooView.shelved());
      if (this.jetView) for (const k of this.jetView.packs) if (k) list.push(k.g);
      return list;
    }
    // All that, and one of each spare model.
    spares() {
      const list = this.shelved();
      for (const pool of [this.pickupPool, this.gunPool]) for (const l of pool.values()) if (l.length) list.push(l[0].root || l[0]);
      return list;
    }
    // Those of list that hang nowhere, gathered in a group.
    bagOf(list) {
      const bag = new this.THREE.Group();
      for (const o of list) if (!o.parent) bag.add(o);
      return bag;
    }

    // Draws scene once, a pixel or two in the corner, with everything in list shown (all of the scene when whole)
    // whether or not it is hidden or in view, and puts it all back. A shader is only finished, and a texture or a
    // buffer only sent to the card, when something is first drawn: done here, that wait never falls in a fight.
    // The pane is cleared and drawn over straight after, so nothing of it is seen.
    speck(scene, list, whole) {
      const THREE = this.THREE, renderer = this.renderer, sm = renderer.shadowMap;
      const cam = this.speckCam || (this.speckCam = new THREE.PerspectiveCamera(50, 1, 0.1, 1));
      cam.position.set(0, -5000, 0);
      const undo = [], balls = [], due = sm.needsUpdate, bypass = sm.bypassCache;
      const bag = this.bagOf(list);
      scene.add(bag);
      const show = (o, hidden) => {
        const was = o.visible;
        // The lights stay exactly as they are: another count of them is another set of shaders.
        if (o.isLight) { if (hidden && was) { undo.push(o, was, o.frustumCulled); o.visible = false; } } else if (!was || o.frustumCulled) { undo.push(o, was, o.frustumCulled); o.visible = true; o.frustumCulled = false; }
        // Drawing measures whatever has not been measured yet; a mesh that is filled in later must be measured then.
        if (o.geometry && o.geometry.boundingSphere === null) balls.push(o.geometry);
        if (o.boundingSphere === null) balls.push(o);
        for (const c of o.children) show(c, hidden || !was);
      };
      try {
        if (whole) show(scene, false); else for (const o of list) show(o, false);
        // The whole world goes through the shadow pass too, the plain way; one model alone leaves the shadows be.
        sm.needsUpdate = !!whole;
        if (whole) sm.bypassCache = true;
        renderer.setScissorTest(true);
        renderer.setViewport(0, 0, 2, 2);
        renderer.setScissor(0, 0, 2, 2);
        renderer.render(scene, cam);
      } catch (err) { console.error(err); }
      for (let i = 0; i < undo.length; i += 3) { undo[i].visible = undo[i + 1]; undo[i].frustumCulled = undo[i + 2]; }
      for (const o of balls) o.boundingSphere = null;
      if (whole) sm.bypassCache = bypass;
      sm.needsUpdate = whole ? true : due;
      scene.remove(bag);
      bag.clear();
    }

    // The first frame of a map: all of it once, the guns in hand under its light, and the aiming overlay.
    touchWorld() {
      this.fresh = 0;
      this.speck(this.scene, this.spares(), true);
      for (const eye of this.eyes) if (Object.keys(eye.guns).length) this.touchHands(eye, Object.values(eye.guns));
      this.renderer.render(this.overlayScene, this.overlayCam);
    }
    touchHands(eye, guns) {
      this.makeBrass(eye);
      // Both the brass and the hull paint, on whichever cases happen to be there.
      const [a, b] = eye.brass, was = [a.m.material, b.m.material];
      a.m.material = a.brassMat; b.m.material = b.hullMat;
      this.speck(eye.vm, [...guns, eye.flash, eye.charge, a.m, b.m], false);
      a.m.material = was[0]; b.m.material = was[1];
    }

    // A pickup model for item: one put back earlier if there is one (building a gun can take a tenth of a second,
    // which showed as a hitch whenever a spot rolled a new one), else a new one.
    takePickup(item) {
      const list = this.pickupPool.get(item);
      const p = list && list.length ? list.pop() : RH.models.pickup(this.gear, item);
      RH.fuse.watch(p.root);
      p.item = item;
      p.spin.rotation.set(0, 0, 0);
      p.spin.position.y = 0.72;
      return p;
    }
    dropPickup(p) {
      this.scene.remove(p.root);
      let list = this.pickupPool.get(p.item);
      if (!list) this.pickupPool.set(p.item, (list = []));
      list.push(p);
    }

    // While the menu is up: make ready, one per frame, every gun for the player's own hands, two pickup models of every
    // item and two spares of each gun that moves inside for the figures' hands (the plain ones are quick copies), so
    // none of that work lands mid-match. It is done once: all of it outlasts a change of map.
    prewarm() {
      if (!this.warmList) {
        this.warmList = [];
        // The three cuts of clothes, so the random character a player is dealt never has to be sculpted mid-match.
        for (const k of [0, 1, 2]) this.warmList.push(['kind', k]);
        for (const type of Object.keys(RECOIL).concat(MADE.map((t) => t + '1'))) this.warmList.push(['hand', type]);
        for (const item of Object.keys(RH.LABEL || {})) this.warmList.push(['pickup', item], ['pickup', item]);
        for (const t of MADE) if (t !== 'pistol') this.warmList.push(['pickup', t + '1'], ['pickup', t + '1']);
        for (let i = 0; i < RH.drekview.KINDS; i++) this.warmList.push(['splat', i]);
        for (const type of Object.keys(RECOIL)) this.warmList.push(['spare', type], ['spare', type]);
        this.warmFirst();
      }
      const job = this.warmList.shift();
      // Everything is made: draw each once (see speck), the shaders have had time to finish by now.
      if (!job) { const t = this.touches.shift(); if (t) this.touch([t]); return; }
      const THREE = this.THREE;
      try {
        if (job[0] === 'kind') {
          RH.body.buildPieces(THREE, job[1]);
          RH.body.arms(THREE, job[1]);
        } else if (job[0] === 'splat') {
          RH.drekview.mask(job[1]);
        } else if (job[0] === 'hand') {
          const type = job[1];
          // Whichever seat has it will do (see equip).
          if (this.eyes.some((e) => e.guns[type])) return;
          const eye = this.eyes[0], g = (eye.guns[type] = this.handGun(eye, type));
          g.visible = false;
          eye.rig.add(g);
          this.renderer.compile(eye.vm, eye.camera);
          this.touches.push(g);
        } else {
          const pick = job[0] === 'pickup', pool = pick ? this.pickupPool : this.gunPool, list = pool.get(job[1]) || [];
          if (list.length >= 2) return;
          const p = pick ? RH.models.pickup(this.gear, job[1]) : RH.models.solidWeapon(this.gear, job[1]), root = pick ? p.root : p;
          if (!pick && !p.userData.tick && !p.userData.animate) return;
          if (pick) p.item = job[1];
          const tmp = new THREE.Scene();
          tmp.add(root);
          RH.tune.single(THREE, [root]);
          this.renderer.compile(tmp, new THREE.PerspectiveCamera(), this.scene);
          tmp.remove(root);
          list.push(p);
          pool.set(job[1], list);
          this.touches.push(root);
        }
      } catch (err) { console.error(err); }
    }
    // What the match about to start hands out (its arsenal) is made ready before everything else.
    warmFirst() {
      const want = this.wanted, list = this.warmList;
      this.warmNeed = 0;
      if (!want || !list) return;
      const need = (j) => j[0] === 'kind' || want.has(j[0] === 'splat' ? 'drek' : baseOf(String(j[1])));
      const first = list.filter(need);
      // (Of the rest the Beerput's splats first: they take longest, and one can turn up in any match.)
      const rest = list.filter((j) => !need(j)), splat = (j) => j[0] === 'splat';
      this.warmList = first.concat(rest.filter(splat), rest.filter((j) => !splat(j)));
      this.warmNeed = first.length;
    }
    prepare(items) {
      this.wanted = items && new Set(['pistol', 'knol', 'medkit'].concat(items));
      this.warmFirst();
    }
    // Draws the given models once: a gun in hand in its own little scene, the rest in the world.
    touch(list) {
      const world = [];
      for (const o of list) {
        const eye = this.eyes.find((e) => o.parent === e.rig);
        if (eye) this.touchHands(eye, [o]);
        else if (!o.userData.limbs) world.push(o);
      }
      if (world.length) this.speck(this.scene, world, false);
    }
    // On the start screen (set by game.js). Leaving it for a match finishes what prewarm had left behind the card that is
    // up at that moment: what this match needs, and the rest as far as a couple of seconds go (see render for what
    // is still left then).
    get showcase() { return !!this.onShow; }
    set showcase(on) {
      if (this.onShow && !on) {
        const t0 = performance.now();
        if (!this.warmList) this.prewarm();
        const all = this.warmList.length, need = this.warmNeed || 0;
        while (this.warmList.length && performance.now() - t0 < (all - this.warmList.length < need ? 8000 : 2500)) this.prewarm();
      }
      this.onShow = !!on;
    }

    // Makes sure there are fighters for the first n players (2 to 4).
    seat(n) {
      n = Math.min(4, n | 0);
      while (this.fighters.length < n) {
        const f = RH.models.fighter(this.gear, this.fighters.length, undefined, this.rack);
        this.standOf(this.fighters.length).add(f.root);
        this.fighters.push(f);
        this.touches.push(f.root);
      }
      this.seated = this.fighters.length;
    }

    // What seat i's figure stands in: the scene, but for the map where bodies turn over (Plumb), a frame of its own.
    standOf(i) {
      if (!this.arena.plumb) return this.scene;
      if (!this.stands[i]) {
        const g = (this.stands[i] = new this.THREE.Group());
        g.matrixAutoUpdate = false;
        this.scene.add(g);
      }
      return this.stands[i];
    }

    // Plumb (src/gravity.js): a body whose down is up is worked out the right way up, in a world given half a turn,
    // and set back in its place by that same half turn. On the way over it rolls about the way it looks.
    makeTurner(ceil) {
      const THREE = this.THREE, M = RH.M, C = ceil * M, view = this;
      const flip = new THREE.Matrix4().makeRotationX(Math.PI).setPosition(0, C, 0), qFlip = new THREE.Quaternion(1, 0, 0, 0);
      const m = new THREE.Matrix4(), r = new THREE.Matrix4(), ax = new THREE.Vector3(), mid = new THREE.Vector3(), q = new THREE.Quaternion();
      const people = [], eyes = [];
      let solidsOf = null, solids = null;
      const T = {
        C: ceil,
        // p as it would be the right way up (p itself when it is), and the game as seen from there.
        body(p) { return p.inv ? RH.turned(p, ceil, people[p.id] || (people[p.id] = {})) : p; },
        game(game, p) {
          if (!p.inv) return game;
          const g = Object.create(game);
          g.players = game.players.map((o) => RH.turned(o, ceil, (T.all || (T.all = []))[o.id] || (T.all[o.id] = {})));
          g.raycast3 = (x1, y1, z1, x2, y2, z2) => game.raycast3(x1, -y1, ceil - z1, x2, -y2, ceil - z2);
          g.solids = () => T.solids(game);
          g.weaponOf = (o) => game.weaponOf(game.players[o.id]);
          g.loaded = (o) => game.loaded(game.players[o.id]);
          return g;
        },
        // Everything solid, turned over with it (for bodies folding up against it).
        solids(game) {
          const list = game.solids();
          if (solidsOf !== list) { solidsOf = list; solids = list.map((o) => (o.circle ? RH.makeCircle(o.kind, o.x, -o.y, o.r) : Object.assign({}, o, { y: -o.y, pts: o.pts.map((k) => [k[0], -k[1]]), bbox: [o.bbox[0], -o.bbox[3], o.bbox[2], -o.bbox[1]] }))); }
          list.forEach((o, i) => { const s = solids[i]; s.base = ceil - o.height; s.height = ceil - (o.base || 0); if (o.circle) { s.x = o.x; s.y = -o.y; s.bbox = RH.bboxOf(s); } });
          return solids;
        },
        // The floor under someone the right way up: the plate, if there is one below.
        floor(game, p) { return (p.inv ? game.underSlab(p.x, p.y, -20) : game.onPlateau(p.x, p.y, -20)) ? 0 : RH.VOID; },
        // How far round a body still has to go: jumps to half a turn when it changes over, then runs out.
        roll(list, id, p, dt, len) {
          const s = list[id] || (list[id] = { inv: p.inv, k: 0, dir: 1, ep: p.ep });
          // Put somewhere else at once (/tp): there is no turning over on the way.
          if (s.ep !== p.ep) { s.ep = p.ep; s.inv = p.inv; s.k = 0; }
          if (s.inv !== p.inv) { s.inv = p.inv; s.k = p.alive ? 1 - s.k : 0; s.dir = Math.random() < 0.5 ? -1 : 1; s.slow = p.lift === 1 ? 2.1 : 1; }
          s.k = p.alive ? Math.max(0, s.k - dt / (len * (s.slow || 1))) : 0; // carried by a lift: one long easy roll
          return s.k * s.k * (3 - 2 * s.k) * Math.PI * s.dir;
        },
        place(i, p, dt) {
          const g = view.standOf(i), a = T.roll(people.rolls || (people.rolls = []), i, p, dt, 0.5);
          m.identity();
          if (p.inv) m.copy(flip);
          if (Math.abs(a) > 1e-3) {
            mid.set(p.x * M, RH.midZ(p) * M, p.y * M); ax.set(Math.cos(p.aim), 0, Math.sin(p.aim));
            r.makeRotationAxis(ax, a); r.setPosition(mid.x, mid.y, mid.z);
            r.multiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z));
            m.premultiply(r);
          }
          g.matrix.copy(m); g.matrixWorldNeedsUpdate = true;
        },
        // The camera, put the way that body sees.
        eye(cam, id, p, dt) {
          const a = T.roll(eyes, id, p, dt, 0.42);
          if (p.inv) { cam.position.set(cam.position.x, C - cam.position.y, -cam.position.z); cam.quaternion.premultiply(qFlip); }
          if (Math.abs(a) > 1e-3) {
            // About the middle of the body, so the head swings round it.
            mid.set(p.x * M, RH.midZ(p) * M, p.y * M);
            ax.set(0, 0, -1).applyQuaternion(cam.quaternion); q.setFromAxisAngle(ax, a);
            cam.position.sub(mid).applyQuaternion(q).add(mid);
            cam.quaternion.premultiply(q);
          }
        },
        clear() { people.length = eyes.length = 0; people.rolls = []; },
      };
      return T;
    }

    // Gives each seat the fighter the match rolled for it (src/sim.js chars), rebuilding a figure
    // whose character changed. The meshes are made once per character and shared.
    cast(chars, n) {
      for (let i = 0; i < n && i < this.fighters.length; i++) {
        // A seat with a player-made skin wears its cut, whatever the match rolled.
        const skin = RH.skins.of(i), kind = skin ? skin.kind : chars[i] | 0, old = this.fighters[i];
        if (old.kind === kind && old.skinKey === (skin ? skin.key : '')) continue;
        const f = RH.models.fighter(this.gear, i, kind, this.rack);
        f.root.visible = old.root.visible;
        old.root.removeFromParent();
        old.stow();
        // Freed a frame later, once the new body has been drawn: with two players this was the last body using the
        // shader, which was then built all over again.
        this.retired.push(old);
        this.standOf(i).add(f.root);
        this.fighters[i] = f;
        this.touches = this.touches.filter((o) => o !== old.root);
        this.touches.push(f.root);
        // Your own sleeves go with it.
        for (const e of this.eyes || []) if (e.id === i) for (const t in e.guns) for (const m of e.guns[t].userData.arms) RH.models.sleeve(this.gear, i, m.userData.how, kind, m);
        for (const e of this.eyes || []) if (e.id === i && e.climbArms) for (const m of e.climbArms.userData.arms) RH.models.sleeve(this.gear, i, m.userData.how, kind, m);
      }
    }
    kindOf(id) { const f = this.fighters && this.fighters[id]; return f ? f.kind : RH.body.KIND(id); }

    // Frees the figures cast() took off, once their replacements have been drawn.
    retire() {
      for (const old of this.retired) {
        if (old.body && old.body.material) old.body.material.dispose();
        if (old.skeleton && old.skeleton.dispose) old.skeleton.dispose();
      }
      this.retired.length = 0;
    }

    // The player nearest to p among the others, the living first; null when alone.
    foeOf(game, p) {
      let best = null, bd = Infinity;
      for (const q of game.players) {
        if (q === p) continue;
        const d = (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y) + (q.alive ? 0 : 1e9);
        if (d < bd) { bd = d; best = q; }
      }
      return best;
    }

    // Stay Connected in the hands: how many links of the thread p holds on anyone (0 for none).
    linkHeld(game, p) {
      let n = 0;
      for (const q of game.players) {
        if (q === p || q.linkBy !== p.id || !(q.linkT > 0)) continue;
        n = Math.max(n, Math.max(1, q.linkHits + 1));
      }
      return n;
    }

    // Changes map on the same renderer. Eyes, the guns in hand and the spare models are kept.
    setArena(arena) {
      if (arena === this.arena) return;
      this.shot = null;
      // Pickups and the figures' guns go back to their pools first, out of reach of the clearing below.
      for (const p of this.pickups.values()) this.dropPickup(p);
      this.pickups.clear();
      for (const f of this.fighters) f.stow();
      this.retire();
      for (const f of this.fighters) if (f.skeleton && f.skeleton.dispose) f.skeleton.dispose();
      // The loose things this map's effects made go with it.
      for (const o of this.shelved()) if (!o.parent) this.scene.add(o);
      this.touches = this.touches.filter((o) => !this.fighters.some((f) => f.root === o));
      const keep = new Set();
      const mark = (o) => {
        if (o.geometry) keep.add(o.geometry);
        for (const m of [].concat(o.material || [])) { keep.add(m); if (m.map) keep.add(m.map); }
      };
      for (const e of this.eyes) e.vm.traverse(mark);
      // What the map made outside its scene (the cinema's film and its render targets).
      if (this.tide && this.tide.dispose) this.tide.dispose();
      if (this.world.dispose) this.world.dispose();
      const textures = new Set();
      this.scene.traverse((o) => {
        if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose();
        for (const m of [].concat(o.material || [])) {
          if (keep.has(m)) continue;
          for (const k in m) if (m[k] && m[k].isTexture && !keep.has(m[k])) textures.add(m[k]);
          if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k].value; if (v && v.isTexture && !keep.has(v)) textures.add(v); }
          m.dispose();
        }
      });
      for (const t of textures) if (!t.userData.shared) t.dispose();
      if (this.scene.background && this.scene.background.isTexture) this.scene.background.dispose();
      if (this.scene.environment) this.scene.environment.dispose();
      for (const e of this.eyes) e.vm.environment = null;
      this.scene.clear();
      const stay = new Set();
      for (const l of this.pickupPool.values()) for (const p of l) stay.add(p.root);
      for (const l of this.gunPool.values()) for (const g of l) stay.add(g);
      for (const e of this.eyes) for (const k in e.guns) stay.add(e.guns[k]);
      RH.fuse.sweep(stay);
      if (this.shadowCache) this.shadowCache.reset();
      this.buildWorld(arena);
      this.renderer.shadowMap.needsUpdate = true;
    }

    makeEye(id) {
      const THREE = this.THREE, kit = this.world.kit;
      const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);
      camera.rotation.order = 'YXZ';
      const vm = new THREE.Scene();
      // The guns are lit like the yard: cool moon from above-left, warm lamp bounce from the right,
      // and enough fill to read the parts.
      // lightEye() then matches them to each map, and updateLights() turns them with the view.
      const hemi = new THREE.HemisphereLight(0x8494b8, 0x3a3028, 1.3);
      vm.add(hemi);
      const key = new THREE.DirectionalLight(0xb8c6e8, 1.5);
      key.position.set(-0.6, 1, 0.7);
      const warm = new THREE.DirectionalLight(0xffb070, 0.9);
      warm.position.set(1, 0.2, -0.3);
      const fill = new THREE.DirectionalLight(0x8494b8, 0);
      fill.position.set(-0.6, 1, 0.7);
      vm.add(key, warm, fill);
      const flashLight = new THREE.PointLight(0xffb050, 0, 3, 1.5);
      flashLight.position.set(0.12, -0.02, -0.75);
      vm.add(flashLight);
      const vmCam = new THREE.PerspectiveCamera(54, 1, 0.02, 12);
      const rig = new THREE.Group();
      vm.add(rig);
      const sprite = (color, shape) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.texture(shape || RH.art.puff(false)), color, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
        s.visible = false;
        rig.add(s);
        return s;
      };
      const eye = {
        id, camera, vm, vmCam, rig, flashLight, hemi, key, warm, fill, flash: sprite(0xffc068, RH.art.flash()), charge: sprite(0xc6ff4f), guns: {}, type: null,
        raise: 1, lower: 0, ads: 0, scoped: false, scopeZ: 0, blink: 0, aim: 0, pitch: 0, fov: 0, deadT: 0, yaw: 0, roll: 0,
        amp: 0, tilt: 0, fwd: 0, dash: 0, air: 0, landed: 0, jumped: 0, lastShot: -9, prevReload: 0, reloadT: 0, shells: 1, shellAt: 0,
        prevCool: 0, crank: 0, sinceShot: 9,
        // Gun kick (position and rotation), mouse sway, jump/land body bounce, camera kick and camera dip.
        kx: spring(24, 0.8), ky: spring(24, 0.8), kz: spring(24, 0.8), kp: spring(24, 0.62), kyw: spring(24, 0.62), kr: spring(24, 0.62),
        sx: spring(9, 0.72), sy: spring(9, 0.72), vb: spring(11, 0.55), vr: spring(11, 0.55),
        cp: spring(22, 0.85), cyw: spring(22, 0.85), cr: spring(18, 0.7), cl: spring(13, 0.68),
        anim: new Float32Array(CH), animTo: new Float32Array(CH),
      };
      eye.springs = [eye.kx, eye.ky, eye.kz, eye.kp, eye.kyw, eye.kr, eye.sx, eye.sy, eye.vb, eye.vr, eye.cp, eye.cyw, eye.cr, eye.cl];
      this.lightEye(eye);
      return eye;
    }

    // The guns in hand take the map's light: its sky and ground colours, its sun or moon (which
    // then turns with the view, so the gun is lit from where the world is), a soft fill from the
    // eye so they always read, and the map's reflections.
    lightEye(eye) {
      const theme = this.arena.layout.theme || 'roundhouse', night = theme === 'roundhouse' || theme === 'cinema' || theme === 'plumb';
      const sun = this.sun, hemi = this.hemi;
      eye.vm.environment = this.scene.environment || null;
      if (hemi) {
        eye.hemi.color.copy(hemi.color);
        eye.hemi.groundColor.copy(hemi.groundColor);
        eye.hemi.intensity = night ? hemi.intensity * 1.1 : 0.55 + hemi.intensity * 0.6;
      }
      if (sun) {
        eye.key.color.copy(sun.color);
        // world.gunKey: indoors the sun only reaches through holes in the roof, so it lights the gun less.
        eye.key.intensity = (night ? sun.intensity * 0.95 : sun.intensity * 0.62) * (this.world.gunKey || 1);
        eye.sunDir = (eye.sunDir || new this.THREE.Vector3()).copy(sun.position).sub(sun.target.position).normalize();
      } else eye.sunDir = null;
      eye.fill.color.copy(eye.hemi.color);
      eye.fill.intensity = night ? 0.55 : 1.1;
      // Night: warm lamp light (it follows the nearest bulbs); day: the bounce off sand and concrete.
      eye.warm.color.setHex(theme === 'plumb' ? 0x6fd6ea : theme === 'nimbus' ? 0xffdfae : night ? 0xffa458 : theme === 'beach' ? 0xe8cfa0 : 0xd8b080);
      eye.warm.intensity = night ? 0.6 : 0.7;
      eye.warm.position.set(0.2, -1, -0.3);
      eye.night = night;
    }

    // Per frame: the key light from the world's sun or moon, and on the night map the lamps nearby.
    updateLights(eye, game) {
      const cam = eye.camera, q = this.lightQ || (this.lightQ = new this.THREE.Quaternion());
      q.copy(cam.quaternion).invert();
      if (eye.sunDir) eye.key.position.copy(eye.sunDir).applyQuaternion(q);
      const lamps = eye.night && this.world.lamps;
      if (!lamps) return;
      const p = game.players[eye.id], M = RH.M, x = p.x * M, z = p.y * M, y = RH.eyeZ(p) * M;
      const d = eye.lampDir || (eye.lampDir = new this.THREE.Vector3());
      d.set(0, 0, 0);
      let sum = 0;
      for (const l of lamps) {
        if (!l.on) continue;
        const dx = l.lx - x, dy = l.ly - y, dz = l.lz - z, r2 = dx * dx + dy * dy + dz * dz;
        if (r2 > 576) continue;
        const k = 30 / (r2 + 4) * (1 - r2 / 576);
        sum += k;
        const r = Math.sqrt(r2) || 1;
        d.x += (dx / r) * k; d.y += (dy / r) * k; d.z += (dz / r) * k;
      }
      const want = 0.35 + Math.min(2.2, sum * 0.6);
      eye.warm.intensity += (want - eye.warm.intensity) * 0.1;
      if (sum > 0.01) {
        d.normalize().applyQuaternion(q);
        eye.warm.position.lerp(d, 0.1);
      }
    }

    // Puts a gun in the hands (made once per make and kept). eye.make: which make; eye.type: what kind of gun it is.
    equip(eye, type) {
      if (eye.make) eye.guns[eye.make].visible = false;
      if (!eye.guns[type]) {
        // The seat online decides whose sleeves these are: a gun made ready for another seat changes hands.
        const other = this.eyes.find((e) => e !== eye && e.guns[type]);
        let gun = null;
        if (other) {
          const g = other.guns[type];
          gun = g.userData.gun;
          RH.fuse.release(g);
          other.rig.remove(g);
          g.remove(gun);
          g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
          delete other.guns[type];
          if (other.make === type) other.make = other.type = null;
        }
        eye.guns[type] = this.handGun(eye, type, gun);
        eye.rig.add(eye.guns[type]);
      }
      this.makeBrass(eye);
      eye.guns[type].visible = true;
      eye.make = type;
      type = eye.type = baseOf(type);
      eye.raise = 0;
      eye.lower = 0;
      const r = RECOIL[type];
      for (const s of [eye.kx, eye.ky, eye.kz]) s.w = r.w;
      for (const s of [eye.kp, eye.kyw, eye.kr]) s.w = r.w * 0.9;
      eye.cp.w = eye.cyw.w = 14 + r.w * 0.35;
    }

    // First person on a ladder: both arms out to the rungs, hand over hand, from the same climbing body
    // the others see (src/skeleton.js solveClimb). Drawn in the gun's own scene, turned so the hands
    // stay on the ladder while the view looks about.
    climbHands(eye, p, dt) {
      const k = eye.climbK || 0;
      if (k < 0.01 || !p.alive) { if (eye.climbArms) eye.climbArms.visible = false; return; }
      const THREE = this.THREE;
      if (!eye.climbArms) {
        const g = new THREE.Group();
        g.rotation.order = 'XYZ';
        // The fighter's own arms, each closed over a rung.
        g.userData.arms = ['rungL', 'rungR'].map((how) => { const m = RH.models.sleeve(this.gear, eye.id, how, this.kindOf(eye.id)); g.add(m); return m; });
        eye.vm.add(g);
        eye.climbArms = g;
        eye.climbRec = RH.skeleton.create();
        eye.climbV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      }
      const g = eye.climbArms, rec = eye.climbRec, V = eye.climbV;
      // The pose with the full climb in it, whatever the blend: the arms slide in from below instead.
      if (!(p.ladder >= 0)) { g.visible = false; return; }
      RH.skeleton.pose(p, rec);
      const yaw = p.ladderYaw || 0, ca = Math.cos(yaw), sa = Math.sin(yaw), ez = (p.z || 0) + RH.eyeOf(p);
      // World sim units to ladder space (metres, x right, y up, -z ahead), the eye at the origin.
      const toL = (v, j) => { const dx = j[0] - p.x, dy = j[1] - p.y; return v.set((-dx * sa + dy * ca) / 40, (j[2] - ez) / 40, -(dx * ca + dy * sa) / 40); };
      const drop = (1 - Math.min(1, k * 1.15)) * 0.35;
      // The arms are drawn with the narrower gun camera: squeeze them by the ratio of the two lenses
      // so the gloves land on the rungs the world camera shows.
      const fovK = Math.tan(eye.vmCam.fov * Math.PI / 360) / Math.tan(eye.camera.fov * Math.PI / 360);
      for (let si = 0; si < 2; si++) {
        const L = si === 0, m = g.userData.arms[si];
        const w = rec[L ? 'wristL' : 'wristR'], H = rec[L ? 'handLF' : 'handRF'];
        const fistW = [w[0] + H[0][0] * RH.skeleton.HAND_A + H[1][0] * RH.skeleton.HAND_B, w[1] + H[0][1] * RH.skeleton.HAND_A + H[1][1] * RH.skeleton.HAND_B, w[2] + H[0][2] * RH.skeleton.HAND_A + H[1][2] * RH.skeleton.HAND_B];
        const F = toL(V[0], fistW), W = toL(V[1], w), E = toL(V[2], rec[L ? 'elbowL' : 'elbowR']);
        // Then drawn a little narrower, lower and further out than true, so the reaching glove reads
        // near the middle of the view and not lost at its edge.
        for (const v of [F, W, E]) { v.x *= fovK * 0.8; v.y = v.y * fovK * 0.72 - 0.03 - drop; v.z *= 1.3; }
        m.position.copy(F);
        m.quaternion.setFromUnitVectors(m.geometry.userData.back, V[3].subVectors(E, W).normalize());
      }
      // Turned from the ladder's frame into the view's.
      const pitch = p.input.pitch + p.punchP;
      g.rotation.set(-pitch, RH.wrapAngle(p.input.aim - yaw), 0);
      g.visible = true;
    }

    // Weapon plus the two forearms holding it. ready: the gun itself, when there is one already.
    handGun(eye, type, ready) {
      const THREE = this.THREE, kit = this.gear;
      const group = new THREE.Group();
      const gun = ready || RH.models.weapon(kit, type);
      type = baseOf(type);
      // Guns are drawn smaller in hand so they do not fill the view.
      const size = { pistol: 0.86, revolver: 0.86, burst: 0.74, crossbow: 0.72, smg: 0.74, ar: 0.72, shotgun: 0.74, rifle: 0.7, mini: 0.6, launcher: 0.68, ray: 0.66, knol: 0.58, stay: 0.86, bottle: 0.9, boogie: 0.9, yeet: 0.64, bone: 0.72, meeuw: 0.56, groen: 0.62, drek: 0.68 }[type] || 0.74;
      gun.scale.setScalar(size);
      group.add(gun);
      const limbs = new THREE.Group();
      group.add(limbs);
      // The trigger hand and the free hand move on their own for reloads and bolt work.
      const main = new THREE.Group(), support = new THREE.Group();
      limbs.add(main, support);
      // The fighter's own arms, holding on where the fighter does (RH.skeleton.HOLD), in the gun's measure here.
      const H = RH.skeleton.HOLD[type] || RH.skeleton.HOLD.smg, k = size / H.scale, arms = [], kind = this.kindOf(eye.id);
      const arm = (into, how, x, y, z) => { const m = RH.models.sleeve(kit, eye.id, how, kind); arms.push(m); m.position.set(x * size, y * size, z * size); m.scale.setScalar(k); into.add(m); return m; };
      arm(main, 'main', -0.028, -0.062, 0);
      const left = arm(support, H.two ? 'two' : H.vgrip ? 'vgrip' : 'cup', H.sup[0], H.sup[1], H.sup[2]);
      // Off the gun, in the water, the hand opens. Where it holds on and which way its arm runs back: for swimHand.
      const open = arm(support, 'open', H.sup[0], H.sup[1], H.sup[2]);
      open.visible = false;
      Object.assign(group.userData, { arms, supHand: left.position.clone(), supDir: left.geometry.userData.back.clone(), supShut: left, supOpen: open });
      group.rotation.y = Math.PI / 2;
      group.userData.muzzle = gun.userData.muzzle * size;
      group.userData.bore = gun.userData.height * size;
      group.userData.sight = gun.userData.sight * size;
      group.userData.animate = gun.userData.animate;
      group.userData.tick = gun.userData.tick;
      group.userData.gun = gun;
      group.userData.limbs = limbs;
      group.userData.main = main;
      group.userData.support = support;
      group.userData.size = size;
      RH.fuse.watch(group);
      return group;
    }

    resize(w, h) {
      this.w = Math.max(1, w);
      this.h = Math.max(1, h);
      this.renderer.setSize(this.w, this.h, false);
    }

    // Screen areas in CSS pixels from the top left.
    rects() {
      return [{ x: 0, y: 0, w: this.w, h: this.h }];
    }

    // Same areas written into kept objects, for the per-frame render.
    rectsInto() {
      const c = this.rectCache;
      setRect(c[0], 0, 0, this.w, this.h);
      return c;
    }

    reset() {
      this.fx.clear();
      this.nextShot();
      if (this.leader && this.leader.home) this.leader.home();
      if (this.tide) this.tide.reset();
      if (this.boneView) this.boneView.clear();
      if (this.gooView) this.gooView.clear();
      if (this.jetView) this.jetView.clear();
      for (const p of this.pickups.values()) this.dropPickup(p);
      this.pickups.clear();
      for (const f of this.fighters) f.revive();
      for (const e of this.eyes) {
        e.deadT = 0; e.raise = 0; e.lower = 0; e.landed = e.jumped = 0; e.blink = 0; e.scopeZ = 0; e.scoped = false; e.adsK = 0; e.swimK = e.swimUp = e.swimGo = e.stroke = 0;
        for (const s of e.springs) s.x = s.v = 0;
        e.anim.fill(0);
      }
      this.renderer.shadowMap.needsUpdate = true;
    }

    syncPickups(game, dt) {
      const M = RH.M, seen = this.seen;
      seen.clear();
      for (const k of game.pickups) {
        if (k.gone) continue;
        seen.add(k.id);
        let p = this.pickups.get(k.id);
        // A loot spot that rolled something new gets a new model.
        const key = RH.gunMake(k.item, k.v);
        if (p && p.item !== key) { this.dropPickup(p); p = null; }
        if (!p) {
          p = this.takePickup(key);
          this.scene.add(p.root);
          this.pickups.set(k.id, p);
        }
        p.root.position.set(k.x * M, (k.z || 0) * M, k.y * M);
        p.root.rotation.x = k.up ? Math.PI : 0;
        const on = k.active;
        // Behind the menus there is only the map.
        p.root.visible = !this.showcase;
        // A sky spot sends a beam up, so it can be found from the ground.
        if (k.sky && !p.beam) {
          const THREE = this.THREE;
          p.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 9, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(RH.rarityOf(k.item).main), transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
          p.beam.position.y = 4.6;
          p.root.add(p.beam);
        }
        if (p.beam) { p.beam.visible = on && !!k.sky; p.beam.material.opacity = 0.16 + 0.08 * Math.sin(this.time * 3 + k.id); }
        p.spin.visible = p.halo.visible = p.tag.visible = on;
        p.ringMat.opacity = on ? 0.9 : 0.28;
        p.fill.scale.setScalar(on ? 1 : Math.max(0.02, 1 - k.timer / (k.wait || RH.RESPAWN[k.item] || 10)));
        p.fill.material.opacity = on ? 0.16 + 0.08 * Math.sin(this.time * 4) : 0.14;
        // The mark turns slowly from rare up, and the curtain of light breathes.
        if (p.rank >= 3) p.ring.rotation.z += dt * 0.12 * (p.rank - 1);
        if (p.veil) { p.veil.visible = on; p.veil.rotation.y -= dt * 0.35; p.veil.material.opacity = 0.42 + 0.14 * Math.sin(this.time * 2.2 + k.id); }
        const model = p.spin.children[0];
        if (model.userData.animate) model.userData.animate(dt, 1, 0);
        if (model.userData.tick) model.userData.tick(dt, { time: this.time });
        if (on) {
          p.spin.rotation.y += dt * 1.4;
          p.spin.position.y = 0.72 + Math.sin(this.time * 2.4 + k.id) * 0.06;
        }
        // Dropped guns blink before they vanish.
        if (k.dropped && k.ttl < 3) p.spin.visible = Math.floor(k.ttl * 6) % 2 === 0;
      }
      for (const [id, p] of this.pickups) if (!seen.has(id)) { this.dropPickup(p); this.pickups.delete(id); }
    }

    // Reload motions, bolt work, the Knol crank and charge tremble, written as offsets into o:
    // gun x y z, pitch yaw roll, free hand x y z, trigger hand x y z (hands in gun space, x forward).
    animate(eye, p, game, vt, w, a, dt, o) {
      const reloading = p.alive && p.reload > 0 && !!w.reload && vt === game.weaponOf(p);
      if (reloading && (eye.prevReload <= 0 || p.reload > eye.prevReload + 1e-4)) {
        // A reload has just begun: count the shells that go in.
        const mag = w.mag || 1;
        eye.shells = RH.clamp(mag - game.loaded(p), 1, mag);
        eye.reloadT = 0;
      }
      eye.prevReload = p.alive ? p.reload : 0;
      const rt = reloading ? 1 - p.reload / w.reload : 0, prev = eye.reloadT;
      if (reloading && vt === 'shotgun') {
        // Break open nose-down, thumb shells in one at a time, snap it shut.
        const open = seg(rt, 0, 0.12) * (1 - seg(rt, 0.86, 0.96));
        o[3] -= 0.32 * open; o[5] -= 0.22 * open; o[1] -= 0.03 * open; o[0] -= 0.045 * open; o[2] -= 0.01 * open;
        if (passed(prev, rt, 0.1)) { shove(eye.kp, -0.09); shove(eye.ky, -0.008); eye.brassDue = 1; }
        if (passed(prev, rt, 0.9)) { shove(eye.kp, 0.14); shove(eye.ky, 0.012); shove(eye.kr, 0.05); }
        const n = eye.shells, u = ((rt - 0.15) / 0.67) * n, was = ((prev - 0.15) / 0.67) * n;
        if (u > 0 && u < n) {
          const dip = Math.sin(Math.PI * (u - Math.floor(u)));
          o[6] -= 0.05 * dip; o[7] -= 0.13 * dip * dip; o[8] += 0.03 * dip;
        }
        if (was >= 0 && Math.floor(u) > Math.floor(was) && Math.floor(u) <= n) { shove(eye.kp, -0.035); shove(eye.ky, -0.005); shove(eye.kz, 0.008); }
      } else if (reloading && vt === 'revolver') {
        // Tipped over on its left side, the cylinder swung out; muzzle up to shake out the empties, a loader pushed
        // home from behind, and a flick of the wrist to shut it (the cylinder itself: src/guns2.js).
        const pose = seg(rt, 0, 0.14) * (1 - seg(rt, 0.86, 1)), dump = hump(rt, 0.16, 0.42), feed = seg(rt, 0.4, 0.58) * (1 - seg(rt, 0.74, 0.86));
        o[5] += 0.5 * pose; o[4] -= 0.14 * pose; o[0] -= 0.05 * pose; o[1] += 0.045 * pose; o[2] += 0.02 * pose;
        o[3] += 0.75 * dump - 0.28 * feed;
        // The free hand: off the grip, slaps the rod, dips for the loader, brings it to the cylinder.
        const away = seg(rt, 0.06, 0.16) * (1 - seg(rt, 0.86, 0.97)), dip = hump(rt, 0.3, 0.56);
        o[6] += (0.075 - 0.13 * feed) * away; o[7] += (0.075 + 0.03 * feed) * away - 0.22 * dip; o[8] -= 0.045 * away;
        if (passed(prev, rt, 0.12)) { shove(eye.kr, 0.05); shove(eye.ky, -0.006); }
        if (passed(prev, rt, 0.29)) { shove(eye.kz, 0.014); shove(eye.kp, 0.05); }
        if (passed(prev, rt, 0.66)) { shove(eye.kz, -0.012); shove(eye.ky, 0.008); }
        if (passed(prev, rt, 0.88)) { shove(eye.kr, -0.12); shove(eye.kyw, 0.04); }
      } else if (reloading && vt === 'crossbow') {
        // Nose down, the string hauled back by hand until it catches, then a bolt laid in the groove.
        const pose = seg(rt, 0.06, 0.2) * (1 - seg(rt, 0.84, 1)), haul = seg(rt, 0.24, 0.52) * (1 - seg(rt, 0.54, 0.62)), lay = hump(rt, 0.6, 0.9);
        o[3] -= 0.3 * pose; o[5] -= 0.2 * pose; o[1] -= 0.02 * pose; o[2] += 0.03 * haul;
        o[6] += (0.05 - 0.21 * haul) * pose; o[7] += 0.075 * pose - 0.14 * lay; o[8] += 0.02 * pose;
        if (passed(prev, rt, 0.52)) { shove(eye.kz, 0.02); shove(eye.kr, 0.05); }
        if (passed(prev, rt, 0.8)) { shove(eye.ky, -0.01); shove(eye.kp, -0.05); }
      } else if (reloading && MAG[vt]) {
        // Roll the gun to show the well, free hand drops the old mag and brings a new one, then rack.
        const m = MAG[vt];
        const pose = seg(rt, 0, 0.16) * (1 - seg(rt, 0.84, 1));
        const out = seg(rt, 0.18, 0.38) * (1 - seg(rt, 0.46, 0.66));
        o[5] -= m.roll * pose; o[3] += m.pitch * pose; o[0] -= 0.035 * pose; o[1] += 0.02 * pose; o[2] += 0.035 * pose;
        o[6] += m.hx * out; o[7] += m.hy * out; o[8] += m.hz * out;
        if (passed(prev, rt, 0.24)) { shove(eye.ky, -0.01); shove(eye.kr, -0.05); }
        if (passed(prev, rt, 0.64)) { shove(eye.ky, 0.014); shove(eye.kp, 0.07); shove(eye.kr, 0.04); }
        if (passed(prev, rt, m.slide)) { shove(eye.kz, 0.022); shove(eye.kr, 0.05); }
        if (passed(prev, rt, m.slide + 0.06)) { shove(eye.kz, -0.016); shove(eye.kp, 0.04); }
        const rack = hump(rt, m.slide - 0.09, m.slide + 0.1);
        if (vt === 'rifle') { o[9] -= 0.05 * rack; o[10] += 0.05 * rack; o[11] += 0.045 * rack; }
        else if (vt !== 'launcher') { o[6] -= 0.05 * rack; o[7] += 0.045 * rack; }
      }
      eye.reloadT = rt;

      // The rifle's bolt is worked after every shot.
      const ts = game.time - p.shotAt;
      if (vt === 'rifle' && p.alive && !reloading && ts < 0.85) {
        const loose = 1 - a * 0.85, b = hump(ts, 0.22, 0.78) * loose;
        o[5] += 0.2 * b; o[1] += 0.008 * b; o[9] -= 0.04 * b; o[10] += 0.05 * b; o[11] += 0.05 * b;
        if (passed(eye.sinceShot, ts, 0.36)) { shove(eye.kz, 0.012 * loose); eye.brassDue = 1; }
        if (passed(eye.sinceShot, ts, 0.6)) { shove(eye.kz, -0.01 * loose); shove(eye.kr, -0.03 * loose); }
      }
      eye.sinceShot = ts;

      // The Knol-powerblast is cranked back up after a blast.
      if (vt === 'knol' && p.alive) {
        if (p.blastCool > 0) {
          const since = game.time - p.shotAt;
          const env = seg(since, 0.35, 0.65) * (1 - seg(since, 1.7, 2.2));
          eye.crank += dt * 14 * env;
          const c = Math.cos(eye.crank), s = Math.sin(eye.crank);
          o[6] += 0.035 * c * env; o[7] += 0.035 * s * env; o[5] += (0.14 + 0.025 * s) * env; o[1] += 0.006 * s * env; o[3] -= 0.05 * env;
        }
        if (eye.prevCool > 0 && p.blastCool <= 0) { shove(eye.kp, 0.06); shove(eye.ky, 0.008); }
      }
      eye.prevCool = p.blastCool;

      const since = game.time - p.shotAt, fired = p.alive && p.shotType === vt;

      // Stay Connected: the gun that fired rocks its own side; a reload tips both back to load eyes.
      if (vt === 'stay' && fired && since < 0.32) {
        const k = 1 - since / 0.32, side = p.hand ? 1 : -1;
        o[5] += side * 0.06 * k * k; o[4] += side * 0.025 * k; o[0] += side * 0.005 * k * k;
      }
      // Skeleton Gun: the shot rattles through the bones and into the hands, a shudder that dies away.
      if (vt === 'bone' && fired && since < 0.5) {
        const k = 1 - since / 0.5;
        o[5] += Math.sin(since * 62) * 0.025 * k; o[4] += Math.sin(since * 47 + 1) * 0.01 * k; o[3] += 0.05 * k * k;
      }
      // Die Groene is carried tipped over a little, so that its face looks up at whoever holds it; a shot sets it wobbling.
      if (vt === 'drek') {
        // Carried a little askew, so that the jar shows; heavy, and it swills.
        o[4] += 0.13 * (1 - a); o[5] -= 0.16 * (1 - a); o[0] += 0.02 * (1 - a);
        if (fired && since < 1) { const k = 1 - since; o[5] += Math.sin(since * 15) * 0.05 * k * k * (1 - 0.7 * a); o[3] += Math.sin(since * 11) * 0.025 * k * k * (1 - 0.7 * a); }
      }
      if (vt === 'groen') {
        o[4] += 0.12 * (1 - a); o[5] -= 0.24 * (1 - a);
        if (fired && since < 0.7) { const k = 1 - since / 0.7; o[5] += Math.sin(since * 34) * 0.03 * k * k; o[1] += Math.sin(since * 27) * 0.004 * k * k; }
      }
      if (vt === 'stay' && reloading) {
        const tip = hump(rt, 0.02, 0.92);
        o[3] += 0.42 * tip; o[1] += 0.035 * tip; o[2] += 0.02 * tip;
        // The free hand thumbs a fresh eye into each tank.
        const press = hump(rt, 0.5, 0.62) + hump(rt, 0.64, 0.76);
        o[6] -= 0.06 * tip; o[7] += 0.1 * tip - 0.03 * press; o[8] += 0.02 * tip;
        if (passed(prev, rt, 0.6) || passed(prev, rt, 0.74)) { shove(eye.ky, -0.006); shove(eye.kr, 0.03); }
        if (passed(prev, rt, 0.9)) { shove(eye.kp, 0.09); shove(eye.kz, 0.01); }
      }

      // Fles-Beng: wrist snaps forward, the arm follows through out of sight, a new bottle comes up.
      if (vt === 'bottle' && p.alive) {
        if (fired && since < 0.85) {
          const thrust = seg(since, 0, 0.09), away = seg(since, 0.09, 0.36) * (1 - seg(since, 0.44, 0.8));
          o[2] -= 0.26 * thrust * (1 - away);
          o[1] += 0.12 * thrust * (1 - away) - 0.42 * away;
          o[3] -= 1.1 * thrust * (1 - away) + 0.4 * away;
          o[5] += 0.5 * away; o[0] += 0.05 * away;
          o[9] -= 0.05 * thrust; o[10] += 0.04 * thrust;
          if (passed(eye.sinceThrow || 0, since, 0.62)) { shove(eye.ky, 0.012); shove(eye.kp, 0.06); }
        } else {
          // Idle: now and then the bottle is tossed a little and caught.
          const cyc = (game.time + eye.id * 1.7) % 4.2, still = RH.hypot(p.vx, p.vy) < 40 ? 1 : 0;
          const toss = hump(cyc, 0, 0.55) * still * (1 - a);
          o[1] += 0.07 * toss; o[3] += 0.35 * toss; o[5] -= 0.25 * toss;
          if (still && passed((eye.prevCyc || 0), cyc, 0.55)) { shove(eye.ky, -0.008); shove(eye.kp, -0.04); }
          eye.prevCyc = cyc;
        }
        eye.sinceThrow = since;
      }

      // Booget bomb: an underarm bowl. The arm swings back and low, then forward and up as the
      // ball leaves the fingers, follows through high and out of sight; the next ball rises from
      // below. Idle, the ball is rolled in the palm and spun on a fingertip now and then.
      if (vt === 'boogie' && p.alive) {
        if (fired && since < 0.9) {
          const flingK = seg(since, 0, 0.12), high = seg(since, 0.12, 0.38) * (1 - seg(since, 0.46, 0.85));
          o[2] -= 0.22 * flingK * (1 - high);
          o[1] += 0.16 * flingK * (1 - high) + 0.1 * high - 0.5 * seg(since, 0.3, 0.45) * (1 - seg(since, 0.46, 0.85));
          o[3] += 0.9 * flingK * (1 - high) + 0.5 * high;
          o[5] -= 0.35 * high; o[0] -= 0.04 * flingK;
          o[9] += 0.03 * flingK; o[10] += 0.05 * flingK;
          // The free hand opens out for balance.
          o[6] -= 0.06 * flingK * (1 - high); o[7] += 0.03 * flingK;
          if (passed(eye.sinceBowl || 0, since, 0.6)) { shove(eye.ky, 0.014); shove(eye.kp, -0.05); }
        } else {
          const cyc = (game.time + eye.id * 1.3) % 5, still = RH.hypot(p.vx, p.vy) < 40 ? 1 : 0;
          // A roll round the palm, then a hop and a spin on the fingertip, caught again.
          const roll = Math.sin(game.time * 2.2) * 0.04 * (1 - a);
          const spin = hump(cyc, 0, 1.1) * still * (1 - a);
          o[5] += roll; o[4] += roll * 0.5;
          o[1] += 0.06 * spin; o[3] += 0.25 * spin; o[5] += 0.3 * Math.sin(spin * Math.PI * 2) * spin;
          if (still && passed(eye.prevSpin || 0, cyc, 1.1)) { shove(eye.ky, -0.008); shove(eye.kr, 0.04); }
          eye.prevSpin = cyc;
        }
        eye.sinceBowl = since;
      }

      // Caught by a Booget bomb: whatever is in hand is waved over the head to the beat.
      // Hands sway left and right on the bar, the gun bobs on every beat and rolls on the off-beat.
      eye.danceK = follow(eye.danceK || 0, p.alive && p.dance > 0 ? 1 : 0, 9, dt);
      if (eye.danceK > 0.001) {
        const inn = eye.danceK;
        const beat = game.time * Math.PI * 2 * 2.05, bar = game.time * Math.PI * 2.05;
        const bob = Math.abs(Math.sin(beat * 0.5));
        o[0] += 0.07 * Math.sin(bar) * inn;
        o[1] += (0.11 + 0.04 * bob) * inn;
        o[2] += 0.05 * inn;
        o[3] += (0.5 + 0.15 * bob) * inn;
        o[4] += 0.25 * Math.sin(bar) * inn;
        o[5] += 0.45 * Math.sin(bar + 0.6) * inn;
        o[6] += 0.06 * Math.sin(bar + Math.PI) * inn; o[7] += 0.12 * bob * inn;
        o[10] += 0.04 * bob * inn;
      }

      // Yaraskyeet: brace into the shoulder while it winds up, and work the pump after a howl.
      if (vt === 'yeet' && p.alive) {
        const c = p.charge > 0 ? Math.min(1, p.charge / w.charge) : 0;
        o[2] += 0.035 * c; o[1] += 0.008 * c; o[3] -= 0.06 * c;
        if (fired && since < 1.3) {
          const pump = hump(since, 0.5, 1.15);
          o[6] -= 0.09 * pump; o[5] += 0.2 * pump; o[3] += 0.06 * pump; o[1] -= 0.01 * pump;
          if (passed(eye.sinceHowl || 0, since, 0.82)) { shove(eye.kz, 0.02); shove(eye.kr, -0.06); }
          if (passed(eye.sinceHowl || 0, since, 1.05)) { shove(eye.kz, -0.016); shove(eye.kp, 0.05); }
        }
        eye.sinceHowl = since;
      }

      // Drawing any gun: each comes up its own way and settles with a check.
      const dk = p.alive && vt === game.weaponOf(p) ? (game.time - p.switchAt) / (w.draw || 0.3) : 9;
      if (dk >= 0 && dk < 1) {
        const off = 1 - smooth(dk);
        if (vt === 'pistol') { o[5] -= 1.1 * off; o[3] += 0.3 * off; }
        // The revolver comes up in a half twirl.
        else if (vt === 'revolver') { o[3] += 1.5 * off; o[1] -= 0.03 * off; o[5] -= 0.3 * off; }
        else if (vt === 'smg' || vt === 'ar' || vt === 'burst' || vt === 'crossbow' || vt === 'rifle' || vt === 'shotgun' || vt === 'launcher' || vt === 'mini' || vt === 'drek') { o[4] += 0.55 * off; o[5] += 0.4 * off; o[0] += 0.05 * off; }
        else if (vt === 'bottle') { o[1] += 0.09 * hump(dk, 0, 0.8); o[3] += 1.2 * off; }
        else if (vt === 'boogie') {
          // Up from below, then the free hand reaches over and yanks the ring off the top.
          o[1] -= 0.12 * off; o[5] -= 0.6 * off;
          const reach = hump(dk, 0.2, 0.75), yank = seg(dk, 0.45, 0.6) * (1 - seg(dk, 0.6, 0.95));
          o[6] += 0.07 * reach + 0.08 * yank; o[7] += 0.09 * reach + 0.06 * yank; o[8] -= 0.03 * reach;
          if (passed(eye.drawK === undefined ? 1 : eye.drawK, dk, 0.5)) { shove(eye.kr, -0.05); shove(eye.ky, 0.006); }
        }
        else if (vt === 'bone') {
          // Held low and level while the bones fly in and click together, then brought up with a rattle.
          o[1] -= 0.08 * off; o[3] -= 0.22 * off; o[4] += 0.3 * off; o[5] += Math.sin(dk * 38) * 0.035 * off;
          if (passed(eye.drawK === undefined ? 1 : eye.drawK, dk, 0.7)) { shove(eye.kr, 0.045); shove(eye.ky, -0.005); }
        }
        else if (vt === 'groen') {
          // Shaken awake on its way up.
          o[1] -= 0.07 * off; o[3] += 0.25 * off; o[5] += Math.sin(dk * 30) * 0.07 * off;
        }
        else if (vt === 'yeet') { o[1] -= 0.06 * off; o[5] += 0.35 * off; o[3] -= 0.3 * off; }
        else if (vt === 'ray') { o[5] += 1.4 * off; }
        else if (vt === 'knol') { o[3] -= 0.5 * off; o[1] -= 0.04 * off; }
        else if (vt === 'stay') { o[1] -= 0.02 * off; }
        if (passed(eye.drawK === undefined ? 1 : eye.drawK, dk, 0.78)) {
          if (vt === 'pistol' || vt === 'revolver' || vt === 'smg' || vt === 'ar' || vt === 'burst' || vt === 'crossbow' || vt === 'rifle' || vt === 'shotgun') { shove(eye.kz, 0.016); shove(eye.kp, 0.05); }
          else if (vt === 'yeet' || vt === 'launcher' || vt === 'mini' || vt === 'drek' || vt === 'knol') { shove(eye.ky, -0.012); shove(eye.kr, 0.05); }
          else { shove(eye.kp, 0.035); }
        }
      }
      eye.drawK = dk;

      // The minigun hums in the hands as it winds up, and leans the way its barrels turn.
      if (w.spin && p.alive && p.spin > 0) {
        const k = p.spin, tt = this.time, j = k * k * 0.0009 * (1 - 0.6 * a);
        o[0] += Math.sin(tt * 97) * j; o[1] += Math.sin(tt * 71 + 1) * j; o[2] += 0.012 * k * (1 - a); o[5] += (0.035 * Math.sin(Math.PI * Math.min(1, k)) + 0.012 * k) * (1 - a);
      }

      // Charging guns pull in and shiver.
      if (p.alive && p.charge > 0 && w.charge) {
        const c = Math.min(1, p.charge / w.charge), tt = this.time;
        const j = c * c * 0.0022 * (vt === 'knol' ? 1.6 : 1);
        o[0] += Math.sin(tt * 83) * j; o[1] += Math.sin(tt * 67 + 1) * j; o[2] += 0.018 * c; o[3] -= 0.025 * c; o[5] += Math.sin(tt * 59) * j * 4;
      }
    }

    updateEye(eye, game, dt) {
      const p = game.players[eye.id], T = this.turner;
      if (!T) return this.lookOut(eye, game, dt);
      // Head down (Plumb): looked out of as if the world were the other way up, then turned back over.
      if (eye.inv !== p.inv) { if (eye.inv !== undefined) { eye.yaw = -eye.yaw - Math.PI; eye.aim = p.inv ? -p.input.aim : p.input.aim; eye.pitch = p.inv ? -p.input.pitch : p.input.pitch; } eye.inv = p.inv; }
      const g = T.game(game, p);
      this.lookOut(eye, g, dt);
      if (!p.alive && T.floor(game, p) < 0) this.lost(eye, game, p, dt);
      T.eye(eye.camera, eye.id, p, dt);
    }

    // Gone over the edge: the eye stays out there, turned back to what it fell from.
    lost(eye, game, p, dt) {
      const M = RH.M, cam = eye.camera, C = this.turner.C, z = p.inv ? C - p.z : p.z, d = RH.hypot(p.x, p.y) || 1, far = d < 200 ? 0 : 1;
      const y = Math.max(-560, z) - eye.deadT * 55;
      cam.position.set((p.x + (p.x / d) * eye.deadT * 40 * far) * M, y * M, ((p.inv ? -p.y : p.y) * (1 + (eye.deadT * 40 * far) / d)) * M);
      cam.lookAt(0, 0, 0);
      cam.rotateZ(0.25 + eye.deadT * 0.22);
    }

    lookOut(eye, game, dt) {
      const M = RH.M, p = game.players[eye.id];
      const type = game.weaponOf(p), key = type === RH.heldType(p) ? RH.heldMake(p) : type;
      // Back from the dead: the gun is drawn up, not just there.
      if (p.alive && !eye.wasAlive) { eye.raise = 0; eye.adsK = 0; }
      eye.wasAlive = p.alive;
      // Switching: the old gun drops out of view first, then the new one is drawn.
      // The drop starts from wherever the gun is now (half drawn, it carries on down from there),
      // and only a gun that is already out of sight is swapped at once.
      if (!eye.make) this.equip(eye, key);
      else if (key !== eye.make) {
        const lowNow = Math.max(1 - backOut(eye.raise), smooth(eye.lower));
        if (!p.alive || lowNow > 0.9) this.equip(eye, key);
        else {
          if (eye.lower < lowNow) eye.lower = lowNow;
          eye.lower += dt / 0.11;
          if (eye.lower >= 1) this.equip(eye, key);
        }
      } else eye.lower = Math.max(0, eye.lower - dt / 0.11);
      const vt = eye.type, w = RH.WEAPONS[vt], R = RECOIL[vt];
      const gun = eye.guns[eye.make].userData;
      eye.raise = Math.min(1, eye.raise + dt / Math.max(0.18, (w.draw || (vt === 'knol' ? 0.42 : vt === 'pistol' ? 0.26 : 0.32)) * 0.8));
      const t = this.time;

      // Sights: the sim's linear ramp, eased so the gun accelerates out and settles in.
      // The sim drops the sights at once on a switch, a death or a dash; a ceiling on the rate
      // turns that into a quick swing out instead of a one-frame jump (normal aiming is slower).
      const a = (eye.adsK = approach(eye.adsK || 0, smoother(p.alive && vt === type ? p.ads : 0), 16, dt));

      // Walking bob locked to the footsteps: one dip per step, a sideways swing every two.
      const speed = RH.hypot(p.vx, p.vy);
      const moving = p.ground && p.dashT <= 0 ? Math.min(1, speed / RH.SPEED) : 0;
      eye.amp = follow(eye.amp, moving, moving > eye.amp ? 10 : 6, dt);
      const amp = eye.amp * (1 - a * 0.8);
      const step = p.walk / 62, fall = Math.abs(Math.cos(Math.PI * step)), sway = Math.cos(Math.PI * step);
      const dipY = fall * fall;

      // Mouse sway: the gun lags behind turns and springs back.
      const aim = p.alive ? p.input.aim : p.aim, pitch = p.alive ? p.input.pitch : 0;
      let da = RH.wrapAngle(aim - eye.aim), dq = pitch - eye.pitch;
      if (Math.abs(da) > 0.6 || Math.abs(dq) > 0.6) da = dq = 0;
      eye.aim = aim; eye.pitch = pitch;
      // The cap is on turn speed (not per frame), so the sway is the same at any frame rate.
      const gain = 7.5 * (1 - a * 0.75), cap = 4.8 * dt;
      eye.sx.v += RH.clamp(-da, -cap, cap) * gain;
      eye.sy.v += RH.clamp(-dq, -cap, cap) * gain;

      // Strafe lean, forward push, dash, air.
      const lat = (p.vx * -Math.sin(aim) + p.vy * Math.cos(aim)) / RH.SPEED;
      const fwd = (p.vx * Math.cos(aim) + p.vy * Math.sin(aim)) / RH.SPEED;
      eye.tilt = follow(eye.tilt, p.dashT > 0 ? 0 : RH.clamp(lat, -1.2, 1.2), 8, dt);
      eye.fwd = follow(eye.fwd, p.dashT > 0 ? 0 : RH.clamp(fwd, -1.2, 1.2), 6, dt);
      eye.dash = follow(eye.dash, p.alive && p.dashT > 0 ? 1 : 0, p.dashT > 0 ? 26 : 6, dt);
      // Which way the dash goes, against the sights: forward/back (dashF) and sideways (dashS, the same
      // sense as the strafe lean). The gun and the view answer that way instead of always tipping one side.
      if (p.alive && p.dashT > 0) {
        const dl = RH.hypot(p.dashX || 0, p.dashY || 0) || 1;
        const dF = ((p.dashX || 0) * Math.cos(aim) + (p.dashY || 0) * Math.sin(aim)) / dl;
        const dS = (-(p.dashX || 0) * Math.sin(aim) + (p.dashY || 0) * Math.cos(aim)) / dl;
        eye.dashF = follow(eye.dashF || 0, dF, 30, dt); eye.dashS = follow(eye.dashS || 0, dS, 30, dt);
        // The first frame of a dash: the view ducks into it and the head is pulled back by the push.
        if (!eye.dashOn) { shove(eye.cl, -0.012); shove(eye.vr, -0.02 - 0.02 * Math.max(0, dF)); shove(eye.cr, -0.026 * dS); shove(eye.vb, -0.012); }
        eye.dashOn = true;
      } else if (eye.dashOn) {
        // Coming out of it the weight settles forward.
        eye.dashOn = false; shove(eye.vr, 0.012 * Math.max(0, eye.dashF || 0)); shove(eye.cr, 0.012 * (eye.dashS || 0));
      }

      // Swimming (the cinema's flood): swimK is how far into it the view is, swimUp how high the gun is held clear
      // of the water (a little less with the feet still on the floor), swimGo whether there is way on ahead.
      const wet = p.alive && p.swim && !(p.veh >= 0), afloat = wet && !p.ground;
      eye.swimK = follow(eye.swimK || 0, afloat ? 1 : 0, afloat ? 5 : 8, dt);
      eye.swimUp = follow(eye.swimUp || 0, afloat ? 1 : wet ? 0.6 : 0, 5, dt);
      eye.swimGo = follow(eye.swimGo || 0, afloat ? smooth(clamp01((fwd - 0.08) / 0.3)) : 0, 5, dt);
      // One stroke of the free arm every 180 units, as on the body the others see (src/skeleton.js).
      const sPh = (p.walk / 180) % 1, sW = Math.PI * 2 * sPh, swim = eye.swimK * (1 - a);
      // Both hands on the gun to shoot, aim, reload, charge, crank or draw; a moment later the free one swims on.
      const busy = !afloat || p.ads > 0.02 || p.reload > 0 || p.charge > 0 || p.dance > 0 || p.flyT > 0 || eye.lower > 0 || eye.raise < 1
        || game.time - p.shotAt < (vt === 'knol' ? 2.3 : vt === 'yeet' ? 1.3 : vt === 'rifle' ? 0.9 : 0.6) || game.time - p.switchAt < (w.draw || 0.3);
      eye.stroke = follow(eye.stroke || 0, busy ? 0 : 1, busy ? 20 : 4.5, dt);
      eye.air = follow(eye.air, p.ground ? 0 : RH.clamp(-p.vz / JUMP_SPEED, -1, 1), 8, dt);
      if (!p.ground) eye.fallV = Math.min(eye.fallV || 0, p.vz); else if (!eye.landed) eye.fallV = 0;
      if (eye.jumped) { shove(eye.vb, -0.016); shove(eye.vr, -0.05); eye.jumped = 0; }
      if (eye.landed) {
        const hard = RH.clamp(-(eye.fallV || -240) / 300, 0.5, 1.6);
        shove(eye.vb, -0.026 * hard); shove(eye.vr, -0.06 * hard); shove(eye.cl, -0.05 * hard);
        eye.landed = 0; eye.fallV = 0;
      }

      // (Nothing here may turn the camera up, down or aside but the aim, the kick and the breath of a scope: what is in
      // the middle of the screen is what a shot goes to. Weight and blows show in height, in roll and in the gun.)
      // Stances. The eye's height is the sim's (shots leave from it); on top of that each change
      // moves the head the way a body would, a little differently every time: into a crouch it
      // sinks a touch past and settles, out of one it lifts; getting down to the floor the view
      // rolls to one side while the gun goes down with the free hand. Crawling rocks the view from shoulder to shoulder.
      if (p.stanceN !== eye.stanceN) {
        if (eye.stanceN !== undefined && p.alive) {
          const from = eye.stance | 0, to = p.stance | 0, r = 0.8 + Math.random() * 0.45, sd = Math.random() < 0.5 ? -1 : 1;
          if (to === 1 && from === 0) { shove(eye.cl, -0.028 * r); shove(eye.cr, sd * 0.018 * r); shove(eye.vb, -0.014 * r); shove(eye.vr, -0.045 * r); }
          else if (to === 0) { shove(eye.cl, 0.015 * r); shove(eye.vb, -0.01 * r); shove(eye.cr, sd * 0.006 * r); }
          else if (to === 1 && from === 2) { shove(eye.cl, 0.014 * r); shove(eye.cr, sd * 0.016 * r); }
          eye.lowSide = sd; eye.lowR = r;
        }
        eye.stanceN = p.stanceN; eye.stance = p.stance;
      }
      {
        const low = p.alive ? p.low || 0 : 0, u = RH.clamp(low - 1, 0, 1);
        const moving2 = low > 1 && low < 2 && low !== p.stance;
        const tw = moving2 ? Math.sin(Math.PI * u) : 0, down = p.stance === 2;
        eye.lowTw = follow(eye.lowTw || 0, tw, 18, dt);
        eye.lowDown = down ? 1 : -1;
        eye.prone = follow(eye.prone || 0, smooth(u), 12, dt);
        // A thump as the chest meets the floor.
        const flat = low >= 2 && p.stance === 2;
        if (flat && !eye.flatHit && p.alive) { const r = eye.lowR || 1; shove(eye.cl, -0.022 * r); shove(eye.vb, -0.018 * r); shove(eye.kp, 0.04 * r); }
        eye.flatHit = flat;
        const crawlWant = eye.prone > 0.8 && p.ground ? RH.clamp(speed / (RH.SPEED * 0.18), 0, 1) : 0;
        eye.crawl = follow(eye.crawl || 0, crawlWant, crawlWant > (eye.crawl || 0) ? 6 : 4, dt);
      }

      // Shots: kick in the hands and a separate, smaller rock of the camera.
      if (!game.over && p.alive && p.shotAt !== eye.lastShot && game.time - p.shotAt < 0.12) {
        // Each shot a little different: the push back varies by a few percent either way.
        const g = (1 - a * 0.5) * (0.88 + Math.random() * 0.24), gr = 1 - a * 0.62, side = Math.random() * 2 - 1;
        shove(eye.kz, R.back * g); shove(eye.ky, R.up * g); shove(eye.kx, R.side * side * g);
        // The muzzle flash in hand is drawn once per shot (size, stretch, turn) and then dies away.
        eye.flashSize = 0.8 + Math.random() * 0.4; eye.flashStretch = 0.9 + Math.random() * 0.35; eye.flashTurn = Math.random() * Math.PI * 2;
        if (BRASS[vt] && vt !== 'rifle' && vt !== 'shotgun') eye.brassDue = 1;
        shove(eye.kp, R.pitch * gr); shove(eye.kyw, R.yaw * (Math.random() * 2 - 1) * gr); shove(eye.kr, R.roll * (Math.random() * 2 - 1) * gr);
        shove(eye.cp, R.camP); shove(eye.cyw, R.camY * side); shove(eye.cr, R.camR * (Math.random() * 2 - 1));
      }
      eye.lastShot = p.shotAt;

      const to = eye.animTo, an = eye.anim;
      to.fill(0);
      this.animate(eye, p, game, vt, w, a, dt, to);
      const ease = 1 - Math.exp(-28 * dt);
      for (let i = 0; i < CH; i++) an[i] += (to[i] - an[i]) * ease;

      stepSprings(eye.springs, dt);
      eye.sx.x = RH.clamp(eye.sx.x, -0.04, 0.04);
      eye.sy.x = RH.clamp(eye.sy.x, -0.04, 0.04);

      // Draw / put away: the gun swings up from below with a slight overshoot.
      let low = 1 - backOut(eye.raise);
      if (eye.lower > 0) low = Math.max(low, smooth(eye.lower));
      // Getting down to the floor or up off it: the gun dips while the free hand takes the weight.
      if (eye.lowTw > 0.01) low = Math.max(low, 0.42 * eye.lowTw * (eye.lowDown > 0 ? 1 : 0.7));
      // Thrown through the air: the gun drops away until the landing.
      if (p.flyT > 0) low = Math.max(low, Math.sin(Math.PI * Math.min(1, (1 - p.flyT / RH.FLIGHT) * 1.15)) * 0.9);
      // On a ladder: the gun goes over the shoulder and both hands take the rungs (climbHands below).
      const onLadder = p.alive && p.ladder >= 0;
      eye.climbK = follow(eye.climbK || 0, onLadder ? 1 : 0, onLadder ? 11 : 7, dt);
      if (eye.climbK > 0.001) low = Math.max(low, Math.min(1, eye.climbK * 1.25));
      // Everything has turned to cloud (src/spirit.js): the hands come away with nothing in them (src/vaporview.js).
      const none = RH.vapor && p.alive ? RH.vapor.empty(p) : 0;
      eye.bareK = follow(eye.bareK || 0, none > 0.3 ? 1 : 0, none > 0.3 ? 9 : 12, dt);
      if (eye.bareK > 0.002) low = Math.max(low, Math.min(1, eye.bareK * 1.2));
      const shown = !(RH.vapor && p.alive && RH.vapor.gone(p));
      if (gun.gun.visible !== shown) gun.gun.visible = shown;
      // Once it has dropped out of sight on a ladder it is put away, hands and all.
      eye.rig.visible = eye.climbK < 0.8;
      this.climbHands(eye, p, dt);
      const loose = 1 - a * 0.85, still = 1 - a * 0.7;
      const br = Math.sin(t * 1.7), br2 = Math.sin(t * 0.85 + 1.3), arc = Math.sin(Math.PI * a);
      const small = vt === 'pistol' || vt === 'revolver' || vt === 'stay' || vt === 'bottle' || vt === 'boogie';
      const hipX = small ? 0.14 : 0.17, hipY = small ? -0.15 : -0.165, hipZ = small ? -0.52 : -0.5;
      // The sight line runs through the middle of the screen for every gun.
      const adsY = -gun.sight, adsZ = ADS[vt];
      const dash = eye.dash * (1 - a), dF = eye.dashF || 0, dS = eye.dashS || 0;
      // Dash: forward pulls the gun in and down, back pushes it out, sideways it trails and leans the other way.
      const dkx = -0.034 * dS * dash, dky = -0.024 * dash, dkz = (dF > 0 ? 0.04 : 0.022) * dF * dash;
      const dkp = -0.07 * dash - 0.05 * Math.max(0, dF) * dash, dkyw = 0.06 * dS * dash, dkr = -0.17 * dS * dash;
      // Crawling: the gun is pushed forward and drawn back with each pull of the elbows, and rocks.
      const cph = Math.PI * 2 * (p.stride || 0), crw = (eye.crawl || 0) * (1 - a * 0.6), pr = eye.prone || 0;
      const lw0 = 0.012 * Math.sin(cph) * crw, lw1 = -0.008 * Math.abs(Math.cos(cph)) * crw - 0.008 * pr, lw2 = 0.02 * Math.cos(cph) * crw;
      const lw5 = 0.05 * Math.sin(cph) * crw + 0.035 * pr * (1 - a);
      eye.rig.position.set(
        hipX * (1 - a) + (eye.sx.x + 0.009 * amp * sway - eye.tilt * 0.007 + 0.0012 * br2 * still) * loose + an[0] + lw0 + eye.kx.x + 0.04 * low + dkx,
        hipY + (adsY - hipY) * a - 0.012 * arc + (eye.sy.x - 0.011 * amp * dipY + 0.0022 * br * still + eye.air * 0.012 + eye.vb.x) * loose + an[1] + lw1 + eye.ky.x - 0.26 * low + dky,
        hipZ + (adsZ - hipZ) * a + (eye.fwd * 0.012 + 0.004 * amp * dipY) * loose + an[2] + lw2 + eye.kz.x + 0.03 * low + dkz);
      eye.rig.rotation.set(
        0.02 * (1 - a) + (eye.sy.x * 1.4 + eye.vr.x + eye.air * 0.03 + 0.004 * br2 * still - 0.012 * amp * dipY) * loose + an[3] + eye.kp.x - 0.85 * low + dkp,
        0.11 * (1 - a) + (eye.sx.x * 1.6 + 0.008 * amp * sway) * loose + an[4] + eye.kyw.x + dkyw,
        (eye.sx.x * 1.8 + 0.014 * amp * sway - eye.tilt * 0.05) * loose + an[5] + lw5 + eye.kr.x + 0.06 * arc + 0.35 * low + dkr);
      if (eye.swimUp > 0.001) {
        // Held high and tipped up, clear of the water, riding the swell and dipping as the other arm pulls.
        const up = eye.swimUp * (1 - a), k = swim * eye.swimGo, s = Math.sin(sW), sl = Math.sin(t * 2.1);
        eye.rig.position.x += 0.012 * k * s;
        eye.rig.position.y += 0.035 * up + 0.007 * swim * sl + 0.009 * k * s;
        eye.rig.position.z += 0.03 * up + 0.012 * k * Math.cos(sW);
        eye.rig.rotation.x += (0.03 + 0.1 * eye.stroke) * up + 0.012 * swim * Math.sin(t * 2.1 + 0.9);
        eye.rig.rotation.z += (0.05 * k * s - 0.1 * eye.stroke) * up;
      }
      if (eye.brassDue) { eye.brassDue = 0; if (p.alive && BRASS[vt]) this.ejectBrass(eye, vt, gun, a); }
      this.stepBrass(eye, dt);
      gun.support.position.set(an[6], an[7], an[8]);
      gun.main.position.set(an[9], an[10], an[11]);
      this.swimHand(eye, gun, sPh, a);
      if (RH.tpHand) RH.tpHand(this, eye, p, dt);
      if (RH.vaporHand) RH.vaporHand(this, eye, p, dt);
      if (gun.tick) {
        const wp = p.weapon && p.weapon.type === vt ? p.weapon : null;
        const st = eye.tickState || (eye.tickState = {});
        st.time = game.time; st.shotAt = p.shotType === vt ? p.shotAt : -9; st.hand = p.hand;
        st.eye = true;
        st.charge = w.charge && p.charge > 0 ? Math.min(1, p.charge / w.charge) : 0;
        st.spin = w.spin ? p.spin || 0 : undefined;
        st.hold = w.hold && p.charge > 0 ? p.charge : 0;
        st.ready = w.rate > 1.5 ? 1 - RH.clamp(p.cool / w.rate, 0, 1) : 1;
        st.ammo = wp && Number.isFinite(wp.ammo) ? wp.ammo / w.ammo : 1;
        st.reload = p.reload > 0 && w.reload ? 1 - p.reload / w.reload : -1;
        st.loaded = wp ? game.loaded(p) : w.mag || 0;
        st.draw = game.time - p.switchAt;
        st.link = this.linkHeld(game, p);
        st.move = Math.min(1, RH.hypot(p.vx, p.vy) / RH.SPEED);
        gun.tick(dt, st);
      }
      if (gun.animate) {
        if (vt === 'yeet') gun.animate(dt, 1 - RH.clamp(p.cool / w.rate, 0, 1), 0, p.weapon && p.weapon.type === 'yeet' ? p.weapon.ammo / w.ammo : 0);
        else gun.animate(dt, 1 - p.blastCool / p.blastTotal, vt === 'knol' ? p.charge / w.charge : 0);
      }
      eye.ads = a;
      eye.vmCam.fov = 54 - a * (vt === 'rifle' ? 6 : 4);

      // Rifle: the eye meets the scope, a blink, then the overlay and the real zoom.
      const wasScoped = eye.scoped;
      eye.scoped = p.alive && vt === 'rifle' && a > 0.93 && eye.lower === 0;
      if (eye.scoped !== wasScoped) eye.blink = Math.max(eye.blink, eye.scoped ? 0.9 : 0.5);
      eye.blink *= Math.exp(-dt * 9);
      eye.scopeZ = follow(eye.scopeZ, eye.scoped ? 1 : 0, 22, dt);
      if (vt === 'rifle') { const base = 1 - 0.14 * a; eye.zoom = base + (w.zoom - base) * eye.scopeZ; }
      else eye.zoom = 1 + (w.zoom - 1) * a;

      const power = vt === 'knol';
      const firing = !game.over && p.alive && p.shotType === vt && game.time - p.shotAt < (power ? 0.16 : 0.055);
      eye.flash.visible = firing && vt !== 'crossbow' && vt !== 'ray' && vt !== 'bottle' && vt !== 'boogie' && vt !== 'yeet' && vt !== 'bone' && vt !== 'meeuw' && vt !== 'groen' && vt !== 'drek';
      // Brightest on the first frame, then it shrinks and fades over its short life.
      const fk = firing ? RH.clamp((game.time - p.shotAt) / (power ? 0.16 : 0.055), 0, 1) : 1;
      if (eye.flash.visible) {
        const size = (power ? 0.7 : vt === 'shotgun' || vt === 'launcher' ? 0.34 : vt === 'revolver' ? 0.3 : 0.2) * (eye.flashSize || 1) * (1 - a * 0.5) * (1 - 0.45 * fk);
        eye.flash.material.color.setHex(power ? 0xff3818 : 0xffc068);
        eye.flash.material.opacity = 1 - fk * fk;
        eye.flash.position.set(0, gun.bore + 0.005, -gun.muzzle - 0.04);
        eye.flash.scale.set(size * (eye.flashStretch || 1), size, 1);
        eye.flash.material.rotation = eye.flashTurn || 0;
      }
      eye.flashLight.intensity = firing && vt !== 'crossbow' ? (power ? 5 : 2.8) * (1 - fk) * (1 - fk) : p.charge > 0 ? 1.4 : 0;
      eye.flashLight.color.setHex(vt === 'ray' ? 0xb0ff40 : vt === 'bone' ? 0x58ff60 : vt === 'groen' ? 0x3cff5a : vt === 'yeet' ? 0x40b0ff : power ? 0xff3818 : 0xffb050);
      eye.charge.visible = !game.over && p.alive && p.charge > 0 && vt === type;
      if (eye.charge.visible) {
        const size = 0.06 + (p.charge / w.charge) * (power ? 0.34 : 0.2) + Math.random() * 0.03;
        eye.charge.material.color.setHex(power ? 0xff4020 : 0xc6ff4f);
        eye.charge.position.set(0, gun.bore, -gun.muzzle);
        eye.charge.scale.set(size, size, 1);
      }

      const cam = eye.camera;
      const shake = dt > 0 ? this.fx.shakeAt(p.x * M, (p.turned ? -p.y : p.y) * M) * 0.035 + (game.turntable.state === 'turn' ? 0.0022 : 0) + p.flash * 0.008 + ((this.scareShake && this.scareShake[p.id]) || 0) : 0;
      const jx = (Math.random() - 0.5) * shake, jy = (Math.random() - 0.5) * shake;
      if (p.alive) {
        eye.deadT = 0;
        eye.yaw = -aim - Math.PI / 2;
        // Strafing tips the view a touch; a sideways dash leans it into the dash, then rights it.
        eye.roll = follow(eye.roll, -RH.clamp(lat, -1.5, 1.5) * 0.012 - (eye.dashS || 0) * (eye.dash || 0) * 0.028, p.dashT > 0 ? 18 : 10, dt);
        // A scoped rifle breathes a little.
        const sc = eye.scopeZ;
        const bx = (Math.sin(t * 0.9) * 0.0006 + Math.sin(t * 2.3) * 0.00015) * sc;
        const by = (Math.sin(t * 1.3 + 0.4) * 0.0005 + amp * dipY * 0.0008) * sc;
        // Crawling rocks the head from shoulder to shoulder with the elbows.
        const cph = Math.PI * 2 * (p.stride || 0), crw = eye.crawl || 0, ltw = eye.lowTw || 0;
        // Swimming the head rides the swell and rolls a very little with each stroke (about the sights: the aim is untouched).
        cam.position.set(p.x * M, (p.z + RH.eyeOf(p)) * M - dipY * 0.016 * amp + br * 0.0012 * (1 - a) + eye.cl.x - 0.012 * Math.abs(Math.sin(cph)) * crw + 0.009 * swim * Math.sin(t * 2.1 - 0.6), p.y * M);
        // The view rides the recoil; the sights go where the shots will.
        // Dazzled by a Fles-Beng the view reels like a drunk; stunned, it trembles; thrown, it tumbles.
        const reel = Math.min(1, p.blind / 2), tremble = p.stun > 0 ? Math.min(1, p.stun * 3) * 0.012 : 0;
        const rx = (Math.random() - 0.5) * tremble, ry = (Math.random() - 0.5) * tremble;
        cam.position.y += reel * Math.sin(t * 1.3) * 0.02 + (jx + jy) * 0.3;
        // Dancing: the head bobs on the beat and sways on the bar.
        const dz = p.dance > 0 ? Math.min(1, p.dance * 3) : 0;
        const dbeat = game.time * Math.PI * 2.05;
        cam.position.y -= dz * Math.abs(Math.sin(dbeat)) * 0.05;
        const dRoll = dz * Math.sin(dbeat) * 0.09, dPitch = dz * Math.abs(Math.sin(dbeat)) * 0.04;
        const fk = p.flyT > 0 ? 1 - p.flyT / RH.FLIGHT : 0;
        const tumble = p.flyT > 0 ? smoother(fk) * Math.PI * 2 : 0;
        const lowRoll = ltw * 0.09 * (eye.lowSide || 1) * (eye.lowR || 1);
        // Climbing: the head rocks from hand to hand and dips with each pull; over the top it nods
        // forward as the chest goes over the edge, and back up as the legs come under.
        const ck = eye.climbK || 0, cmv = p.ladder >= 0 ? RH.clamp(Math.abs(p.vz) / 120, 0, 1) : 0;
        const cph2 = Math.PI * 2 * ((((p.z || 0) + 8) / 48) % 1);
        const mOver = p.ladder >= 0 && p.mantle > 0 ? Math.sin(Math.PI * p.mantle) : 0;
        eye.climbMv = follow(eye.climbMv || 0, cmv, 8, dt);
        cam.position.y -= ck * (0.014 * Math.abs(Math.sin(cph2)) * eye.climbMv + 0.05 * mOver);
        const climbRoll = ck * 0.03 * Math.sin(cph2) * eye.climbMv, climbNod = -0.2 * mOver * ck + ck * 0.01 * Math.cos(cph2 * 2) * eye.climbMv;
        cam.rotation.set(pitch + p.punchP + eye.cp.x + by + rx + Math.sin(Math.PI * fk) * 0.25 - dPitch + climbNod, eye.yaw - p.punchY + eye.cyw.x + bx + ry,
          eye.roll * (1 - a) + eye.cr.x + 0.0022 * amp * sway + (jx - jy) * 1.2 + reel * (Math.sin(t * 1.7) * 0.1 + Math.sin(t * 2.9) * 0.03) + tumble + dRoll + lowRoll + climbRoll + 0.026 * Math.sin(cph) * crw * (1 - a * 0.7) + (0.014 * eye.swimGo * Math.sin(sW) + 0.004 * Math.sin(t * 1.05)) * swim);
        // Made to dance: the camera pulls out in front so you watch yourself, circles slowly to
        // the beat, and comes back in just before the dance ends. Walls push it closer.
        // Down to the bone (the Skeleton Gun): the same camera pulls out lower and closer, to watch
        // the heap you fell into pull itself back up.
        const boned = p.bone > 0.12;
        // Turned to goo (Die Groene): it pulls out behind and above the goo and stays there, looking the way you look,
        // so forward is still forward; it slips back into the head as the last of the goo runs off.
        const gooey = p.goo > 0.4;
        const outWant = p.dance > 0.45 || boned || gooey;
        eye.danceCam = follow(eye.danceCam || 0, outWant ? 1 : 0, boned || gooey ? 7 : outWant ? 4.5 : 9, dt);
        eye.gooCam = p.goo > 0 ? 1 : eye.danceCam > 0.002 && !outWant ? eye.gooCam || 0 : 0;
        if (eye.danceCam > 0.002) {
          const THREE = this.THREE;
          const tv = eye.tv || (eye.tv = { q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), pos: new THREE.Vector3(), at: new THREE.Vector3() });
          const k = smoother(eye.danceCam);
          tv.q0.copy(cam.quaternion);
          const bt = Math.max(0, (p.boneLen || 0) - (p.bone || 0));
          const dt0 = p.bone > 0 ? bt : Math.max(0, (p.danceLen || 0) - p.dance);
          // (Goo: first from the front, to see your own face melt, then round to the back so you can steer.)
          const orb = eye.gooCam ? 1 - smoother(RH.clamp(((p.gooLen || 0) - p.goo - 1) / 0.9, 0, 1)) : 0;
          const ang = eye.gooCam ? p.aim + Math.PI * (1 - 0.78 * orb) : p.bone > 0 ? p.aim + Math.PI * 0.75 + bt * 0.35 : p.aim + Math.PI * 0.82 + dt0 * 0.42 + Math.sin(dt0 * Math.PI * 2.05 * 0.5) * 0.05;
          const want = eye.gooCam ? 135 : p.bone > 0 ? 100 : 115, hgt = eye.gooCam ? 62 - 45 * RH.clamp(p.pitch, -0.5, 0.6) : p.bone > 0 ? 34 : 26;
          // (From the goo itself the line starts low, so that a low roof over it does not count as a wall.)
          const ex = p.x, ey = p.y, ez = p.z + (eye.gooCam ? 26 : 52);
          const cx = ex + Math.cos(ang) * want, cy = ey + Math.sin(ang) * want, cz = ez + hgt;
          // Walls pull the camera in at once (it never goes through one) and let it back out gently.
          const want1 = this.camReach(game, ex, ey, ez, cx, cy, cz, 14);
          eye.camReach = !(eye.camReach >= 0) || want1 < eye.camReach || eye.danceCam < 0.05 ? want1 : follow(eye.camReach, want1, 3, dt);
          const reach = eye.camReach;
          tv.pos.set((ex + (cx - ex) * reach) * M, (ez + (cz - ez) * reach) * M, (ey + (cy - ey) * reach) * M);
          // Boned, the eye follows the bones: down to the heap, then up with the body.
          const lookZ = eye.gooCam ? 16 + 30 * RH.gooTall(p) + 60 * RH.clamp(p.pitch, -0.3, 0.6) : p.bone > 0 ? 44 - 30 * Math.min(1, Math.max(0, bt - 0.35) * 3) * Math.min(1, Math.max(0, p.bone - 0.1) * 2.2) : 44;
          tv.at.set(p.x * M, (p.z + lookZ) * M, p.y * M);
          cam.position.lerp(tv.pos, k);
          cam.lookAt(tv.at);
          tv.q1.copy(cam.quaternion);
          cam.quaternion.copy(tv.q0).slerp(tv.q1, k);
        }
      } else {
        eye.danceCam = 0;
        // Slump and turn to whoever did it.
        eye.deadT += dt;
        const k = Math.min(1, eye.deadT * 2.2);
        const foe = this.foeOf(game, p) || p;
        const to = -Math.atan2(foe.y - p.y, foe.x - p.x) - Math.PI / 2;
        eye.yaw += RH.wrapAngle(to - eye.yaw) * (1 - Math.exp(-dt * 3));
        const floor = Math.max(game.floorBelow(p.x, p.y), 0) * M;
        cam.position.set(p.x * M, floor + (RH.EYE * M) * (1 - k * k * 0.7), p.y * M);
        cam.rotation.set(-0.08 * k, eye.yaw, 0.32 * k);
      }
      const rush = p.alive && p.dashT > 0, flying = p.alive && p.flyT > 0;
      // A dash widens the view, most going forward, a little going back or sideways.
      eye.fov = follow(eye.fov, flying ? 22 : rush ? 5 + 8 * Math.max(0, eye.dashF || 0) : 0, flying ? 16 : rush ? 22 : 6, dt);
    }

    // The free hand while swimming: off the gun and through the view, sleeve and all. Ahead it reaches out over
    // the water, pulls down past the bottom of the picture and swings round the left edge to the front again;
    // on the spot it sculls low on the left. ph: how far along the stroke (0..1), hand in at 0.
    swimHand(eye, gun, ph, a) {
      const sup = gun.support, k = smooth(RH.clamp((eye.stroke || 0) * (1 - a), 0, 1));
      gun.supOpen.visible = k > 0.25; gun.supShut.visible = !gun.supOpen.visible;
      if (k < 0.002) { sup.quaternion.identity(); return; }
      const THREE = this.THREE, go = eye.swimGo;
      const v = eye.swimV || (eye.swimV = { hand: new THREE.Vector3(), dir: new THREE.Vector3(), q: new THREE.Quaternion(), turn: new THREE.Quaternion() });
      // The way through the view, eighths of a stroke, as seen from the eye (right, up, back; metres).
      const s = ph * 8, i = Math.floor(s), u = s - i, u2 = u * u, u3 = u2 * u;
      const A = STROKE[(i + 7) % 8], B = STROKE[i % 8], C = STROKE[(i + 1) % 8], E = STROKE[(i + 2) % 8];
      const at = (n) => 0.5 * (2 * B[n] + (C[n] - A[n]) * u + (2 * A[n] - 5 * B[n] + 4 * C[n] - E[n]) * u2 + (3 * B[n] - A[n] - 3 * C[n] + E[n]) * u3);
      const sc = this.time * 4.2;
      const x = -0.25 + 0.075 * Math.sin(sc), y = -0.2 + 0.012 * Math.sin(sc * 2), z = -0.56 + 0.04 * Math.cos(sc);
      v.hand.set(x + (at(0) - x) * go, y + (at(1) - y) * go, z + (at(2) - z) * go);
      // The forearm runs back to an elbow low on the left, lifted as the arm swings over.
      const over = seg(ph, 0.52, 0.72) * (1 - seg(ph, 0.84, 1)) * go;
      v.dir.set(-0.42 - 0.2 * over, -0.4 + 0.42 * over, 0).sub(v.hand);
      // From the eye into the gun's own space (its x runs forward, its z to the right).
      v.q.copy(eye.rig.quaternion).invert();
      v.hand.sub(eye.rig.position).applyQuaternion(v.q);
      v.dir.applyQuaternion(v.q).normalize();
      v.hand.set(-v.hand.z, v.hand.y - gun.limbs.position.y, v.hand.x);
      v.dir.set(-v.dir.z, v.dir.y, v.dir.x);
      v.turn.setFromUnitVectors(gun.supDir, v.dir);
      sup.quaternion.identity().slerp(v.turn, k);
      // The hand itself goes from its place on the gun (with whatever animate() did to it) to that spot.
      v.hand.sub(gun.supHand).sub(sup.position).multiplyScalar(k).add(gun.supHand).add(sup.position);
      v.dir.copy(gun.supHand).applyQuaternion(sup.quaternion);
      sup.position.copy(v.hand).sub(v.dir);
    }

    // How far a third-person camera may go from (ox, oy, oz) towards (tx, ty, tz), as a fraction,
    // so that it stays `pad` units clear of walls, props, lintels and the floor. Sim units.
    camReach(game, ox, oy, oz, tx, ty, tz, pad) {
      if (!game.raycast3) return 1;
      const dx = tx - ox, dy = ty - oy, len = Math.hypot(dx, dy, tz - oz);
      if (len < 1) return 1;
      const h = Math.hypot(dx, dy) || 1, sx = -dy / h, sy = dx / h;
      let t = 1;
      for (let i = 0; i < LENS.length; i++) {
        const a = LENS[i][0], b = LENS[i][1];
        const hit = game.raycast3(ox, oy, oz, tx + sx * a, ty + sy * a, tz + b);
        if (hit && hit.t < t) t = hit.t;
      }
      return t >= 1 ? 1 : Math.max(0, t - pad / len);
    }

    // Brass cases flung out of the gun in your own hands: a tiny pool per eye in the gun scene,
    // each one tumbling out to the right and dropping out of the picture.
    ejectBrass(eye, vt, gun, a) {
      this.makeBrass(eye);
      const s = eye.brass.reduce((o, q) => (q.t > o.t ? q : o));
      const k = BRASS[vt];
      const m = s.m;
      m.material = vt === 'shotgun' ? s.hullMat : s.brassMat;
      m.scale.set(k, k * (vt === 'shotgun' ? 1.6 : vt === 'rifle' ? 1.5 : 1), k);
      // The port sits a little behind the middle of the gun, on top and to the right.
      eye.rig.updateMatrixWorld();
      m.position.set(0.012, gun.bore + 0.012, -gun.muzzle * 0.45).applyMatrix4(eye.rig.matrixWorld);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const out = 1 - a * 0.35;
      s.vx = (0.9 + Math.random() * 0.5) * out; s.vy = (0.75 + Math.random() * 0.45) * out; s.vz = 0.12 + Math.random() * 0.18;
      s.sx = 14 + Math.random() * 10; s.sy = Math.random() * 8 - 4; s.sz = 18 + Math.random() * 12;
      s.t = 0;
      m.visible = true;
    }

    makeBrass(eye) {
      if (eye.brass) return;
      const THREE = this.THREE;
      const geo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.019, 8);
      const mat = new THREE.MeshStandardMaterial({ color: 0xd8a848, metalness: 0.45, roughness: 0.35, emissive: 0x3a2408 });
      const hull = new THREE.MeshStandardMaterial({ color: 0x9a2018, metalness: 0.2, roughness: 0.5, emissive: 0x1a0402 });
      eye.brass = [];
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.visible = false;
        m.frustumCulled = false;
        eye.vm.add(m);
        eye.brass.push({ m, t: 9, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, sz: 0, brassMat: mat, hullMat: hull });
      }
    }

    stepBrass(eye, dt) {
      if (!eye.brass) return;
      for (const s of eye.brass) {
        if (!s.m.visible) continue;
        s.t += dt;
        if (s.t > 0.55) { s.m.visible = false; continue; }
        s.vy -= 6.5 * dt;
        s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
        s.m.rotation.x += s.sx * dt; s.m.rotation.y += s.sy * dt; s.m.rotation.z += s.sz * dt;
      }
    }

    // ?dev&hitbox only: wireframe hitboxes over the fighters (RH.HitboxDebug in fx.js).
    // (The goo of Die Groene hides a body in the same way.)
    boneHides(id) { return !!((this.boneView && this.boneView.hides(id)) || (this.gooView && this.gooView.hides(id))); }
    boneShow(id, yes) { if (this.boneView) this.boneView.show(id, yes); if (this.gooView) this.gooView.show(id, yes); }

    drawHitboxes(game) {
      if (this.hbDebug === undefined) this.hbDebug = RH.HitboxDebug && RH.HitboxDebug.wanted() ? new RH.HitboxDebug(this.THREE) : null;
      if (this.hbDebug) this.hbDebug.update(game, this.scene);
    }

    pointScale(camera, heightPx) {
      this.world.eye = camera; // where it is being looked at from: the cinema moves its lamps by it
      const s = (heightPx * this.renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * RAD) / 2));
      this.fx.glows.material.uniforms.scale.value = s;
      this.fx.smoke.material.uniforms.scale.value = s;
      if (this.veh) this.veh.pointScale(s);
      if (this.leader) this.leader.pointScale(s);
      if (this.tide) this.tide.pointScale(s);
      if (this.spirit) this.spirit.pointScale(s);
      if (this.world.pointScale) this.world.pointScale(s, this.renderer.getPixelRatio());
    }

    // The camera behind the menus: a slow pan along one of the map's angles (src/shots.js), there and back.
    // s: how far along, -1 to 1; 0 is the angle itself, the way tools/stills.js takes it.
    pan(cam, shot, s) {
      const M = RH.M, on = (i) => (shot.at[i] + shot.go[i] * s) * M, to = (i) => (shot.to[i] + shot.look[i] * s) * M;
      cam.fov = shot.fov;
      cam.position.set(on(0), on(2), on(1));
      cam.lookAt(to(0), to(2), to(1));
    }
    // Another angle than the last one, from the start of its pan.
    nextShot() {
      const list = RH.SHOTS[this.arena.theme];
      const was = this.shot ? list.indexOf(this.shot) : -1, n = list.length;
      this.shot = list[was < 0 ? Math.floor(Math.random() * n) : (was + 1) % n];
      this.panT = 0;
    }

    // The quality setting: 'auto' adapts to the frame rate, the others pin a step (high 0, medium 2, low 4: no glow).
    setQuality(mode) {
      const q = this.quality, pin = { high: 0, medium: 2, low: QUALITY.length - 1 }[mode];
      q.pinned = pin === undefined ? null : pin;
      if (pin !== undefined) q.level = pin;
      const pr = Math.max(0.6, this.prMax * QUALITY[q.level]);
      if (Math.abs(pr - this.renderer.getPixelRatio()) > 0.01) { this.renderer.setPixelRatio(pr); this.renderer.setSize(this.w, this.h, false); }
    }
    glowOn() { return !!this.post && this.quality.level < QUALITY.length - 1; }

    // Frame time over the last stretch picks the quality step: drop a step when frames run long
    // (under ~50 fps), climb back after a long smooth stretch, but not onto a step that has
    // already been dropped from twice (no see-sawing on a machine that is just on the edge).
    adapt(panes) {
      const q = this.quality, now = performance.now(), step = now - (q.last || now);
      q.last = now;
      if (q.panes !== panes) { q.panes = panes; q.t = q.n = q.sum = 0; return; }
      if (step <= 0 || step > 250 || document.hidden || q.pinned != null) return;
      q.sum += step; q.n++; q.t += step;
      if (q.t < 1500) return;
      const avg = q.sum / q.n;
      q.t = q.n = q.sum = 0;
      let level = q.level;
      if (avg > 20.5 && level < QUALITY.length - 1) { q.drops[level]++; level++; q.good = 0; }
      else if (avg < 17.6 && level > 0) { if (++q.good >= 5 && q.drops[level - 1] < 2) { level--; q.good = 0; } }
      else q.good = 0;
      if (level !== q.level) {
        q.level = level;
        const pr = Math.max(0.6, this.prMax * QUALITY[level]);
        if (Math.abs(pr - this.renderer.getPixelRatio()) > 0.01) { this.renderer.setPixelRatio(pr); this.renderer.setSize(this.w, this.h, false); }
      }
    }

    // ids: which players get a view. None: the menus, with nobody in the picture, only the map (see pan).
    render(game, ids, dt) {
      const renderer = this.renderer, M = RH.M;
      this.time += dt;
      this.adapt(ids.length);
      if (this.retired.length) this.retire();
      const count = game.players.length;
      this.seat(count);
      if (game.chars) this.cast(game.chars, count);
      for (const e of game.events) {
        const eye = this.eyes[e.id];
        if (!eye) continue;
        if (e.type === 'land') { eye.landed = 1; if (e.v > 0) eye.fallV = Math.min(eye.fallV || 0, -e.v); }
        else if (e.type === 'jump') eye.jumped = 1;
        else if (e.type === 'hit' && e.from !== e.id && e.weapon !== 'bleed') {
          // Flinch: the view rolls away from the side the hit came from and gives way; the gun jumps, the sights stay.
          const p = game.players[e.id], k = RH.clamp(e.dmg / 40, 0.3, 1.6) * (1 - 0.5 * eye.ads);
          const side = (e.dx || 0) * -Math.sin(p.aim) + (e.dy || 0) * Math.cos(p.aim);
          shove(eye.cr, side * 0.036 * k); shove(eye.cl, -0.012 * k); shove(eye.vr, 0.03 * k);
        }
      }
      if (this.world.fixed >= 0 && ids.length) this.world.fixed = -1;
      if (this.world.sync(game, this.time)) renderer.shadowMap.needsUpdate = true;
      if (this.haunt && this.haunt.update(game, dt)) renderer.shadowMap.needsUpdate = true;
      this.fx.consume(game);
      for (const e of game.events) {
        const fig = this.fighters[e.id];
        if (!fig) continue;
        const dy = game.players[e.id] && game.players[e.id].inv ? -e.dy : e.dy;
        if (e.type === 'bone' && this.boneView) this.boneView.start(e.id, fig.rec, e.t, false, e.dx, dy);
        if (e.type === 'death' && e.weapon === 'bone' && this.boneView) this.boneView.start(e.id, fig.rec, 1.75, true, e.dx, dy);
        if (e.type === 'death') fig.die(e.dx, dy);
        else if (e.type === 'hit' && fig.hit) fig.hit(e.dx, dy, e.dmg, e.head);
      }
      this.fx.update(game, dt);
      // Machines and the Leader move every frame; a machine that is struggling redraws their shadows every other frame.
      if (this.veh) { this.veh.update(game, dt); this.shadowTick = (this.shadowTick || 0) + 1; if (this.quality.level === 0 || this.shadowTick % 2 === 0) renderer.shadowMap.needsUpdate = true; }
      if (this.drumFire) this.drumFire.update(game, dt);
      if (this.leader) this.leader.update(game, dt);
      // The cinema: the film is drawn to its own texture first, then the ferry and the water.
      if (this.world.prerender && !this.fresh) this.world.prerender(renderer, game, this.time, this.quality.level);
      if (this.tide && this.tide.update(game, dt, this.time)) renderer.shadowMap.needsUpdate = true;
      this.fighters.forEach((f, i) => {
        const p = game.players[i];
        // Seats beyond this game's players stay hidden and cost nothing.
        if (!p) { f.root.visible = false; return; }
        const T = this.turner;
        if (T) { T.place(i, p, dt); f.pose(T.body(p), dt, T.floor(game, p), T.game(game, p)); if (T.floor(game, p) < 0) f.shadow.visible = false; } else f.pose(p, dt, game.floorBelow(p.x, p.y), game);
      });
      if (this.boneView) this.boneView.update(game, this.fighters, dt, this.turner && this.stands);
      if (this.gooView) this.gooView.update(game, this.fighters, dt, this.turner, this.stands);
      if (RH.drekview) RH.drekview.world(this, game, dt);
      // Lightning clouds over whoever they were sent to (src/stormview.js).
      if (RH.stormView) RH.stormView(this, game, dt);
      // What the boss does at Extreme (src/extremeview.js).
      if (RH.extremeView) RH.extremeView(this, game, dt);
      // /tp: what lies on the floor, the flash of a trip (src/tpview.js).
      if (RH.tpView) RH.tpView(this, game, dt);
      // The spirit over Cloudhouse (src/spiritview.js).
      if (RH.spiritView) RH.spiritView(this, game, dt);
      if (this.jetView) this.jetView.update(game, this.fighters, this.time, dt);
      // What people carry turning to cloud (src/vaporview.js).
      if (RH.vaporView) RH.vaporView(this, game, dt, ids);
      this.drawHitboxes(game);
      this.syncPickups(game, dt);

      // Before the pane is cleared: a new map drawn once in full, then in the menu one spare model a frame. A frame
      // that did such work says nothing about how fast the machine is, so adapt() leaves it out.
      if (this.fresh) { this.quality.last = 0; if (!this.settle()) return; }
      else if (this.showcase) { if (!this.warmList || this.warmList.length || this.touches.length) this.quality.last = 0; this.prewarm(); }
      else if (this.touches.length) { this.touch(this.touches.splice(0)); this.quality.last = 0; }
      // What was not ready when the match began is made while the game is paused.
      else if (ids.length && dt === 0 && this.warmList && this.warmList.length) { this.prewarm(); this.quality.last = 0; }
      renderer.setScissorTest(true);
      if (this.fly) {
        const f = this.fly, cam = this.flyCam;
        cam.aspect = this.w / this.h;
        cam.updateProjectionMatrix();
        cam.position.set(f.x * M, f.z * M, f.y * M);
        cam.rotation.set(f.pitch || 0, -(f.yaw || 0) - Math.PI / 2, 0);
        cam.far = this.far;
        for (let i = 0; i < this.fighters.length; i++) { this.fighters[i].root.visible = i < count && !this.boneHides(i); this.boneShow(i, true); }
        renderer.setViewport(0, 0, this.w, this.h);
        renderer.setScissor(0, 0, this.w, this.h);
        this.pointScale(cam, this.h);
        renderer.clear();
        if (this.tide) this.tide.eye(cam, game);
        RH.fuse.step();
        renderer.render(this.scene, cam);
        if (this.glowOn()) this.post.apply(0, 0, 0, this.w, this.h);
        return;
      }
      if (!ids.length) {
        const cam = this.orbit;
        if (!this.shot) this.nextShot();
        if (this.world.fixed !== undefined) this.world.fixed = this.shot.hour === undefined ? -1 : this.shot.hour;
        // (Asked for less movement: the angle itself, standing still.)
        if (!this.calm) this.panT += dt;
        cam.aspect = this.w / this.h;
        cam.far = this.far;
        this.pan(cam, this.shot, this.calm ? 0 : -Math.cos((this.panT / RH.PAN_TIME) * Math.PI * 2));
        cam.updateProjectionMatrix();
        for (let i = 0; i < this.fighters.length; i++) { this.fighters[i].root.visible = false; this.boneShow(i, false); }
        renderer.setViewport(0, 0, this.w, this.h);
        renderer.setScissor(0, 0, this.w, this.h);
        this.pointScale(cam, this.h);
        renderer.clear();
        if (this.tide) this.tide.eye(cam, game);
        RH.fuse.step();
        const light = renderer.toneMappingExposure;
        renderer.toneMappingExposure = light * (this.panLight || RH.PAN_LIGHT[this.arena.theme] || 1);
        renderer.render(this.scene, cam);
        renderer.toneMappingExposure = light;
        if (this.glowOn()) this.post.apply(0, 0, 0, this.w, this.h);
        return;
      }
      const rects = this.rectsInto();
      if (ids.length > 1) {
        renderer.setViewport(0, 0, this.w, this.h);
        renderer.setScissor(0, 0, this.w, this.h);
        renderer.setClearColor(0x0c0a09);
        renderer.clear();
      }
      for (let n = 0; n < ids.length; n++) {
        const id = ids[n], r = rects[n], eye = this.eyes[id], cam = eye.camera;
        this.updateEye(eye, game, dt);
        const aspect = r.w / r.h;
        const fit = (2 * Math.atan(Math.tan(50 * RAD) / aspect)) / RAD;
        cam.aspect = eye.vmCam.aspect = aspect;
        // Aiming narrows the view (eased with the sights; the rifle's real zoom waits for the scope).
        const alive = game.players[id].alive;
        // 16:9 and narrower keep a 100 degree sideways view; wider screens grow it a little (RH.wideFov).
        const base = aspect > RH.WIDE_BASE + 0.01 ? RH.wideFov((2 * Math.atan(Math.tan(50 * RAD) / RH.WIDE_BASE)) / RAD, aspect) : RH.clamp(fit, 54, 76);
        // The player's field-of-view setting (RH.fovSet, sideways degrees at 16:9, 100 by default) scales the lens.
        const lens = Math.tan(((RH.fovSet || 100) / 2) * RAD) / Math.tan(50 * RAD);
        cam.fov = (2 * Math.atan(Math.tan((base * RAD) / 2) * lens * (alive ? eye.zoom : 1))) / RAD + eye.fov;
        cam.far = this.far;
        cam.updateProjectionMatrix();
        eye.vmCam.updateProjectionMatrix();
        // In a machine the machine's camera takes over (src/vehview.js).
        const driving = !!(this.veh && this.veh.camera(cam, game, id, dt, eye));
        if (this.veh) this.veh.prepare(game, id);
        // Your own body is drawn only while the dance camera has pulled out to show it, or
        // while you stand flying a drone; nobody inside a tank, jet or launcher is drawn.
        const outside = alive && ((eye.danceCam || 0) > 0.06 || driving);
        const inside = (i) => this.veh && this.veh.hidesBody(game, i);
        // Everybody else is drawn (unless a machine hides them or they are a heap of bones).
        for (let i = 0; i < this.fighters.length; i++) {
          if (i === id) continue;
          this.fighters[i].root.visible = i < count && !this.boneHides(i) && !inside(i);
          this.boneShow(i, true);
        }
        this.fighters[id].root.visible = outside && !this.boneHides(id) && !inside(id);
        // Your own skeleton only from outside; a dead heap always.
        this.boneShow(id, outside || !alive);
        const y = this.h - r.y - r.h;
        renderer.setViewport(r.x, y, r.w, r.h);
        renderer.setScissor(r.x, y, r.w, r.h);
        this.pointScale(cam, r.h);
        renderer.clear();
        if (this.tide) this.tide.eye(cam, game);
        RH.fuse.step();
        renderer.render(this.scene, cam);
        if (alive && !driving && !eye.scoped && !outside) {
          this.updateLights(eye, game);
          renderer.clearDepth();
          renderer.render(eye.vm, eye.vmCam);
        }
        if (this.glowOn()) this.post.apply(n, r.x, y, r.w, r.h);
        if (!alive || driving) continue;
        // Aiming tunnel, scope blink and the scope's sliding edge shadow.
        const rifle = eye.type === 'rifle';
        const tunnel = rifle ? (eye.scoped ? 0 : seg(eye.ads, 0.45, 0.93) * 0.85) : eye.ads * 0.2;
        const scope = eye.scopeZ;
        if (tunnel + eye.blink + scope > 0.004) {
          const u = this.overlayMat.uniforms;
          u.uAspect.value = aspect;
          u.uTunnel.value = tunnel;
          u.uBlink.value = eye.blink;
          u.uScope.value = scope;
          u.uOff.value.set(
            RH.clamp(eye.sx.x * 14 + eye.kx.x * 8 + eye.kyw.x * 0.6, -0.3, 0.3),
            RH.clamp(eye.sy.x * 14 + eye.ky.x * 6 + eye.kp.x * 0.5 + eye.vb.x * 4 - eye.cl.x * 2, -0.3, 0.3));
          renderer.render(this.overlayScene, this.overlayCam);
        }
      }
    }
  }

  RH.View = View;
})(globalThis.RH = globalThis.RH || {});
