// The skin maker (skins.html): the game's own fighters on a stand, to colour, pattern, sticker and paint.
// What it makes is kept by src/skins.js, where the game picks it up. Editing happens on the figure standing still
// in the pose its mesh was made in, so a click lands on the same spot of the cloth in every other pose.
(function (RH) {
  'use strict';

  const S = RH.skins, $ = (id) => document.getElementById(id);
  const say = (text) => { const m = $('msg'); m.textContent = text; m.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { m.hidden = true; }, 3200); };
  if (!window.THREE) { say('The 3D library did not load. Check the connection and reload.'); return; }
  const THREE = window.THREE;

  // What the fighter's body asks of the game, and nothing more.
  RH.heldType = () => 'pistol';
  RH.art = { puff() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return c; } };

  const SWATCHES = ['#15130f', '#3d3f44', '#77736c', '#bdb8ae', '#eee8da', '#ffffff', '#a5532f', '#ff4b2b', '#c8162e', '#ffb43a', '#f2d23a', '#6a7a2a', '#2f9a4a', '#2f746c', '#3fd6c8', '#2a5fb0', '#1c2a55', '#6c4aa4', '#b98bff', '#ff6fae', '#4a3221', '#8d5e45', '#b98466', '#e8c4a4'];
  const EMOJI = ['🔥', '💀', '⭐', '⚡', '❤️', '👑', '🐺', '🐉', '🦊', '🐍', '👁️', '☠️', '🍀', '🎯', '💣', '🚀'];

  // ---------- state ----------
  let doc = null, paint = null, verts = 0;
  let history = [], at = 0, saved = '';
  let tab = 'parts', tool = 'pick', part = 'JACKET', pose = 'edit', spin = false, day = false, selected = -1;
  const brush = { c: '#ff4b2b', size: 4, power: 1, soft: 0.5, mirror: false, only: false };
  const sticker = { k: 'shape', s: 'star', text: 'ACE', emoji: '🔥', img: '', c: '#eee8da', o: '', size: 0.14, rot: 0, a: 1, mirror: false };

  // ---------- the stage ----------
  const canvas = $('view');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { say('This browser could not start 3D graphics.'); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
  const env = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0, '#8d9ab8'); sky.addColorStop(0.5, '#4a4650'); sky.addColorStop(1, '#2a221a');
    g.fillStyle = sky; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#ffd2a0'; g.fillRect(30, 40, 34, 14); g.fillStyle = '#dfe8ff'; g.fillRect(160, 22, 46, 18);
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const hemi = new THREE.HemisphereLight(0x8494b8, 0x3a3028, 1.6);
  const key = new THREE.DirectionalLight(0xb8c6e8, 1.7); key.position.set(2.5, 3, 1.5);
  const warm = new THREE.DirectionalLight(0xffb070, 1.0); warm.position.set(-1, 1.5, -2.5);
  const fill = new THREE.DirectionalLight(0xfff2e0, 0.7); fill.position.set(2, 1, -1.5);
  scene.add(hemi, key, warm, fill);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 48), new THREE.MeshBasicMaterial({ color: 0x000000, map: new THREE.CanvasTexture(RH.art.puff()), transparent: true, opacity: 0.55, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.002;
  scene.add(floor);
  const ringAt = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffb43a, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
  ringAt.renderOrder = 5; ringAt.visible = false;
  scene.add(ringAt);

  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 1024;
  const atlasG = atlas.getContext('2d');
  const tex = new THREE.CanvasTexture(atlas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // The skin as the body shader takes it (see dress() in src/body.js), kept up to date in place.
  const live = { key: 'lab', kind: 0, skin: null, slots: [], atlas, tex, geos: {}, arms: {} };

  // One stand per cut of clothes, made when first needed: the still figure that is edited and the living one.
  const stands = {};
  let stand = null;
  function makeStand(kind) {
    const G = RH.body.buildPieces(THREE, kind);
    const geo = RH.body.painted(THREE, G.geo, new Uint8Array(G.verts * 4));
    geo.setDrawRange(G.lods[0][0], G.lods[0][1]);
    live.geos[kind] = geo;
    const id = kind & 1, mat = RH.body.material(THREE, { env }, id, RH.OUTFIT[id], RH.TEAM[id], kind, false, live);
    const still = new THREE.Mesh(geo, mat);
    const fighter = RH.body.fighter({ THREE, texture: (c) => new THREE.CanvasTexture(c) }, id, { look: { env }, outfit: RH.OUTFIT[id], team: RH.TEAM[id], skin: Object.assign(Object.create(live), { kind }), weapon: () => new THREE.Group() });
    fighter.shadow.visible = false;
    // Which parts this cut has at all.
    const dat = geo.attributes.aDat.array, have = new Set();
    for (let i = 0; i < G.verts; i++) have.add(dat[i * 4]);
    return { kind, G, geo, still, fighter, have, dat, pos: geo.attributes.position.array, nor: geo.attributes.normal.array };
  }
  function useKind(kind) {
    if (stand && stand.kind === kind) return;
    if (stand) scene.remove(stand.still, stand.fighter.root);
    stand = stands[kind] || (stands[kind] = makeStand(kind));
    scene.add(stand.still, stand.fighter.root);
    live.kind = kind;
    verts = stand.G.verts;
  }

  const dressAll = () => { RH.body.dress(THREE, stand.still.material.userData.U, live); RH.body.dress(THREE, stand.fighter.body.material.userData.U, live); };
  function drawStickers() {
    atlasG.clearRect(0, 0, 1024, 1024);
    doc.decals.forEach((d, i) => S.paintCell(atlasG, i, d, () => { drawStickers(); }));
    tex.needsUpdate = true;
    live.slots = S.slots(doc);
    dressAll();
  }
  function paintToCard(list) {
    const attr = stand.geo.attributes.aPaint, a = attr.array;
    if (list) for (const v of list) RH.body.premultiply(a, paint, v * 4, v * 4);
    else for (let i = 0; i < paint.length; i += 4) RH.body.premultiply(a, paint, i, i);
    attr.needsUpdate = true;
  }
  // Everything on the stage afresh from doc.
  function refresh() {
    live.skin = doc;
    useKind(doc.kind);
    paint = S.decodePaint(doc.paint[doc.kind], verts);
    paintToCard();
    drawStickers();
    if (!stand.have.has(RH.rig.MAT[part])) part = ['JACKET', 'KNIT', 'SKIN'].find((n) => stand.have.has(RH.rig.MAT[n]));
    if (selected >= doc.decals.length) selected = -1;
    $('name').value = doc.name;
    draw();
  }

  // ---------- history and keeping ----------
  const pack = () => { const p = S.encodePaint(paint); if (p) doc.paint[doc.kind] = p; else delete doc.paint[doc.kind]; return JSON.stringify(doc); };
  const keepDraft = (s) => { try { localStorage.setItem('roundhouse.draft', s); } catch (e) { /* full or private */ } };
  function commit() {
    const s = pack();
    if (s === history[at]) return;
    history.length = at + 1;
    history.push(s);
    if (history.length > 60) history.shift();
    at = history.length - 1;
    keepDraft(s);
    showState();
  }
  function step(d) {
    if (!history[at + d]) return;
    at += d;
    doc = JSON.parse(history[at]);
    keepDraft(history[at]);
    refresh();
    showState();
  }
  function open(skin, isSaved) {
    doc = skin;
    selected = -1;
    refresh();
    history = [pack()]; at = 0;
    saved = isSaved ? history[0] : '';
    keepDraft(history[0]);
    showState();
    drawLibrary();
  }
  const unsaved = () => history.length > 1 && history[at] !== saved;
  const leaveOk = () => !unsaved() || window.confirm('This skin has changes that are not saved. Leave them behind?');
  function showState() {
    const worn = S.worn(), kept = history[at] === saved;
    $('state').textContent = (kept ? 'Saved' : 'Not saved') + (worn[0] === doc.id ? ' · worn' : '');
    $('undo').disabled = at === 0;
    $('redo').disabled = at >= history.length - 1;
    $('wearme').textContent = worn[0] === doc.id && kept ? 'Take off' : 'Wear it';
  }

  const thumbs = () => { try { return JSON.parse(localStorage.getItem('roundhouse.thumbs')) || {}; } catch (e) { return {}; } };
  function snapshot() {
    const keep = [cam.yaw, cam.pitch, cam.dist, cam.y], wasPose = pose, ring = ringAt.visible;
    Object.assign(cam, { yaw: 0.25, pitch: 0.04, dist: 4.1, y: 0.95 });
    pose = 'edit'; ringAt.visible = false; showPose(); aim(); renderer.render(scene, camera);
    const c = document.createElement('canvas'); c.width = 72; c.height = 96;
    const src = renderer.domElement, h = src.height, w = h * 0.75;
    c.getContext('2d').drawImage(src, (src.width - w) / 2, 0, w, h, 0, 0, 72, 96);
    [cam.yaw, cam.pitch, cam.dist, cam.y] = keep;
    pose = wasPose; ringAt.visible = ring; showPose();
    return c.toDataURL('image/png');
  }
  function save(quiet) {
    pack();
    doc.name = doc.name.trim() || 'My skin';
    if (!S.put(doc)) { say('No room left in the browser. Delete a skin or some pictures.'); return false; }
    try { const t = thumbs(); t[doc.id] = snapshot(); localStorage.setItem('roundhouse.thumbs', JSON.stringify(t)); } catch (e) { /* only the small picture */ }
    commit();
    saved = history[at];
    showState();
    drawLibrary();
    if (!quiet) say('Saved');
    return true;
  }
  function wear(seat) {
    const w = S.worn();
    if (w[seat] === doc.id && history[at] === saved) w[seat] = '';
    else { if (!save(true)) return; w[seat] = doc.id; }
    S.setWorn(w);
    showState();
    drawLibrary();
    draw();
    say(w[seat] ? (seat ? `Bot ${seat} wears it` : 'You wear it in your next match') : 'Taken off');
  }

  // ---------- the camera ----------
  const cam = { yaw: 0.35, pitch: 0.06, dist: 4.3, y: 0.95 };
  function aim() {
    const k = Math.max(1, 0.72 / camera.aspect), d = cam.dist * k, c = Math.cos(cam.pitch);
    camera.position.set(Math.cos(cam.yaw) * c * d, cam.y + Math.sin(cam.pitch) * d, Math.sin(cam.yaw) * c * d);
    camera.lookAt(0, cam.y, 0);
  }
  function size() {
    const s = $('stage'), w = Math.max(1, s.clientWidth), h = Math.max(1, s.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', size);

  // ---------- poses ----------
  const player = { alive: true, id: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, aim: 0, pitch: 0, walk: 0, stride: 0, low: 0, stance: 0, stanceN: 0, ground: true, ads: 0, recoil: 0, reload: 0, dashT: 0, charge: 0, cool: 0 };
  const SPEEDS = { stand: 0, walk: 115, run: 285, crouch: 0, sneak: 90 };
  function showPose() {
    if (!stand) return;
    stand.still.visible = pose === 'edit';
    stand.fighter.root.visible = pose !== 'edit';
    if (pose === 'edit') stand.geo.setDrawRange(stand.G.lods[0][0], stand.G.lods[0][1]);
  }
  function setPose(p) {
    pose = p;
    const low = p === 'crouch' || p === 'sneak' ? 1 : 0;
    if (player.stance !== low) player.stanceN++;
    player.stance = low;
    if (stand) stand.fighter.revive();
    showPose();
    drawBars();
  }
  function move(dt) {
    const v = SPEEDS[pose] || 0;
    player.low += Math.max(-dt * 5, Math.min(dt * 5, player.stance - player.low));
    player.vx = v;
    player.x += v * dt; player.walk += v * dt;
    if (v) player.stride = (player.stride + v * dt / RH.skeleton.cycleOf(v / 285, player.low)) % 1;
    stand.fighter.pose(player, dt, 0);
    // Walking on the spot: the body goes its way in its own numbers and is drawn in the middle.
    stand.fighter.root.position.x = 0;
    stand.fighter.hold.visible = false;
  }

  // ---------- touching the figure ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hitAt(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    aim(); camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObject(stand.still, false)[0];
    if (!h) return null;
    const n = h.face.normal;
    return { p: [h.point.x, h.point.y, h.point.z], n: [n.x, n.y, n.z], mat: stand.dat[h.face.a * 4] };
  }
  const partName = (i) => Object.keys(RH.rig.MAT).find((n) => RH.rig.MAT[n] === i);

  // Brush paint. A stroke keeps what was there before it, so going over a spot twice does not build up past its strength.
  let stroke = null;
  function dab(p, n) {
    const r = brush.size / 100, r2 = r * r, P = stand.pos, N = stand.nor, dat = stand.dat, only = brush.only ? RH.rig.MAT[part] : -1;
    const col = [1, 3, 5].map((i) => parseInt(brush.c.slice(i, i + 2), 16)), touched = [];
    for (let v = 0; v < verts; v++) {
      const x = P[v * 3] - p[0], y = P[v * 3 + 1] - p[1], z = P[v * 3 + 2] - p[2], d2 = x * x + y * y + z * z;
      if (d2 > r2 || (only >= 0 && dat[v * 4] !== only)) continue;
      // Not through to the far side of a thin thing.
      if ((N[v * 4] * n[0] + N[v * 4 + 1] * n[1] + N[v * 4 + 2] * n[2]) / 127 < -0.1) continue;
      const t = Math.sqrt(d2) / r, soft = Math.max(0.001, brush.soft), e = Math.min(1, (1 - t) / soft), w = Math.round(e * e * (3 - 2 * e) * brush.power * 255);
      if (w <= stroke.w[v]) continue;
      stroke.w[v] = w;
      const k = w / 255, o = v * 4, a0 = stroke.was[o + 3] / 255;
      if (tool === 'erase') paint[o + 3] = Math.round(a0 * (1 - k) * 255);
      else {
        const a = a0 * (1 - k) + k;
        for (let c = 0; c < 3; c++) paint[o + c] = Math.round((stroke.was[o + c] * a0 * (1 - k) + col[c] * k) / a);
        paint[o + 3] = Math.round(a * 255);
      }
      // Nothing there: nothing kept, so it packs small.
      if (!paint[o + 3]) paint[o] = paint[o + 1] = paint[o + 2] = 0;
      touched.push(v);
    }
    paintToCard(touched);
  }
  function brushAt(hit) {
    const from = stroke.last, p = hit.p;
    const gap = from ? Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]) : 0;
    const steps = from && gap < 0.2 ? Math.min(12, Math.max(1, Math.ceil(gap / (brush.size / 250)))) : 1;
    for (let i = 1; i <= steps; i++) {
      const q = from && steps > 1 ? p.map((v, c) => from[c] + (v - from[c]) * i / steps) : p;
      dab(q, hit.n);
      if (brush.mirror) dab([q[0], q[1], -q[2]], [hit.n[0], hit.n[1], -hit.n[2]]);
    }
    stroke.last = p;
  }

  const stickerSpec = () => ({
    k: sticker.k, s: sticker.k === 'shape' ? sticker.s : sticker.k === 'text' ? sticker.text : sticker.k === 'emoji' ? sticker.emoji : '', c: sticker.c, o: sticker.o,
    size: sticker.size, rot: sticker.rot, a: sticker.a, mirror: sticker.mirror, ...(sticker.k === 'image' ? { img: sticker.img } : {}),
  });
  function stickerAt(hit, fresh) {
    if (fresh) {
      // On one that is there already: take hold of it.
      const near = doc.decals.findIndex((d) => [d.p, d.mirror ? [d.p[0], d.p[1], -d.p[2]] : d.p].some((p) => Math.hypot(p[0] - hit.p[0], p[1] - hit.p[1], p[2] - hit.p[2]) < d.size * 0.3));
      if (selected < 0 && near >= 0) { selected = near; draw(); return false; }
    }
    if (selected < 0) {
      if (sticker.k === 'image' && !sticker.img) { say('Choose a picture first'); return false; }
      if (doc.decals.length >= S.MAX_DECALS) { say(`${S.MAX_DECALS} stickers is the most`); return false; }
      doc.decals.push(Object.assign(stickerSpec(), { p: hit.p, n: hit.n }));
      selected = doc.decals.length - 1;
      drawStickers();
      draw();
    } else {
      Object.assign(doc.decals[selected], { p: hit.p, n: hit.n });
      live.slots = S.slots(doc);
      dressAll();
    }
    return true;
  }

  const fingers = new Map();
  let drag = null, pinch = null;
  function showRing(hit) {
    ringAt.visible = !!hit && (tool === 'paint' || tool === 'erase') && pose === 'edit';
    if (!ringAt.visible) return;
    ringAt.position.set(hit.p[0], hit.p[1], hit.p[2]);
    ringAt.lookAt(hit.p[0] + hit.n[0], hit.p[1] + hit.n[1], hit.p[2] + hit.n[2]);
    ringAt.scale.setScalar(brush.size / 100);
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      finish();
      const [a, b] = [...fingers.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, y: (a[1] + b[1]) / 2, dist: cam.dist, cy: cam.y };
      return;
    }
    const hit = e.button === 0 && pose === 'edit' ? hitAt(e) : null;
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, mode: e.button === 1 || e.shiftKey ? 'pan' : 'turn', hit };
    if (hit && (tool === 'paint' || tool === 'erase')) {
      drag.mode = 'paint';
      stroke = { was: paint.slice(), w: new Uint8Array(verts), last: null };
      brushAt(hit);
    } else if (hit && tool === 'sticker' && stickerAt(hit, true)) drag.mode = 'sticker';
  });
  canvas.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      cam.dist = clamp(pinch.dist * pinch.d / d, 0.5, 6);
      cam.y = clamp(pinch.cy + ((a[1] + b[1]) / 2 - pinch.y) * cam.dist * 0.0012, 0.05, 1.85);
      return;
    }
    if (!drag) { if (e.pointerType === 'mouse') showRing(pose === 'edit' && (tool === 'paint' || tool === 'erase') ? hitAt(e) : null); return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.mode === 'turn') { cam.yaw += dx * 0.01; cam.pitch = clamp(cam.pitch + dy * 0.006, -0.7, 1.3); }
    else if (drag.mode === 'pan') cam.y = clamp(cam.y + dy * cam.dist * 0.0012, 0.05, 1.85);
    else {
      const hit = hitAt(e);
      showRing(hit);
      if (!hit) { if (stroke) stroke.last = null; }
      else if (drag.mode === 'paint') brushAt(hit);
      else stickerAt(hit, false);
    }
  });
  function finish() {
    if (drag && (drag.mode === 'paint' || drag.mode === 'sticker')) { stroke = null; commit(); }
    drag = null;
  }
  function up(e) {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinch = null;
    // A click that did not turn the figure picks the part under it.
    if (drag && drag.mode === 'turn' && tool === 'pick' && drag.hit && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) selectPart(partName(drag.hit.mat));
    finish();
  }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { if (!drag) ringAt.visible = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const hit = pose === 'edit' ? hitAt(e) : null, k = Math.exp(e.deltaY * 0.0012), dist = clamp(cam.dist * k, 0.5, 6);
    // Closer in: towards what is under the pointer.
    if (hit && dist < cam.dist) cam.y += (hit.p[1] - cam.y) * (1 - dist / cam.dist);
    else if (dist > cam.dist) cam.y += (0.95 - cam.y) * 0.15;
    cam.dist = dist;
  }, { passive: false });
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // A part glows for a moment when chosen, to show where it is.
  let flashT = 0;
  function selectPart(name) {
    if (!name) return;
    part = name; tab = 'parts';
    draw();
    for (const m of [stand.still.material, stand.fighter.body.material]) m.userData.U.uCol.value[RH.rig.MAT[name]].w = doc.parts[name].g + 1.4;
    clearTimeout(flashT);
    flashT = setTimeout(dressAll, 260);
  }

  // ---------- panels ----------
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]);
      else if (k === 'style' || k === 'class' || k.startsWith('aria-') || k === 'title' || k === 'accept') n.setAttribute(k, attrs[k]);
      else n[k] = attrs[k];
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) n.append(c);
    return n;
  }
  const button = (label, click, extra) => el('button', Object.assign({ type: 'button', onclick: click }, extra), label);
  const toggle = (label, on, click, extra) => button(label, click, Object.assign({ 'aria-pressed': String(!!on) }, extra));
  const row = (label, ...kids) => el('div', { class: 'row' }, el('label', null, label), el('div', { class: 'line' }, kids));
  // set: while it moves; done: once let go (that is one step for undo).
  const range = (label, min, max, stepBy, value, set, done) => row(label, el('input', { type: 'range', min, max, step: stepBy, value, 'aria-label': label, oninput: (e) => set(Number(e.target.value)), onchange: () => { if (done) done(); } }));
  function color(label, value, set, done) {
    const input = el('input', { type: 'color', value, 'aria-label': label, oninput: (e) => set(e.target.value), onchange: () => { if (done) done(); } });
    return [row(label, input), el('div', { class: 'line tight' }, SWATCHES.map((c) => button('', () => { input.value = c; set(c); if (done) done(); }, { class: 'sw', style: `background:${c}`, 'aria-label': c })))];
  }
  const change = () => { dressAll(); };
  const done = () => { commit(); draw(); };

  const PANELS = {
    parts() {
      const p = doc.parts[part];
      const list = el('div', { class: 'parts' }, Object.keys(RH.rig.MAT).filter((n) => stand.have.has(RH.rig.MAT[n])).map((n) =>
        toggle([el('span', { class: 'chip', style: `background:${doc.parts[n].c}` }), S.LABEL[n]], n === part, () => selectPart(n))));
      const finish = el('select', { 'aria-label': 'Material', disabled: part === 'EYE', onchange: (e) => { p.f = Number(e.target.value); change(); done(); } },
        S.FINISHES.map(([v, name]) => el('option', { value: v, selected: v === p.f }, name)));
      const pattern = el('select', { 'aria-label': 'Pattern', onchange: (e) => { p.pt = Number(e.target.value); change(); done(); } }, S.PATTERNS.map((name, i) => el('option', { value: i, selected: i === p.pt }, name)));
      return [
        list,
        el('h3', null, S.LABEL[part]),
        color('Colour', p.c, (v) => { p.c = v; change(); }, done),
        row('Material', finish),
        range('Shine', 0, 0.95, 0.01, 1 - p.r, (v) => { p.r = 1 - v; change(); }, done),
        range('Metal', 0, 1, 0.01, p.m, (v) => { p.m = v; change(); }, done),
        range('Glow', 0, 3, 0.05, p.g, (v) => { p.g = v; change(); }, done),
        row('Pattern', pattern),
        p.pt ? [
          color('2nd colour', p.pc, (v) => { p.pc = v; change(); }, done),
          range('Size', 0.008, 0.25, 0.002, p.ps, (v) => { p.ps = v; change(); }, done),
          range('Angle', -90, 90, 5, p.pa, (v) => { p.pa = v; change(); }, done),
        ] : null,
        el('div', { class: 'line tight' },
          button('Colour all cloth', () => { for (const n of ['JACKET', 'JDARK', 'TROUSER', 'CAP', 'KNIT', 'SCARF', 'BANDANA', 'BLANKET', 'CANVAS', 'LINING', 'PATCH']) doc.parts[n].c = p.c; change(); done(); }),
          button('Reset part', () => { Object.assign(p, S.baseParts(doc.base, doc.kind)[part]); change(); done(); })),
      ];
    },
    paint() {
      return [
        el('p', { class: 'note' }, 'Drag on the figure to paint. Drag beside it to turn.'),
        color('Colour', brush.c, (v) => { brush.c = v; if (tool === 'erase') setTool('paint'); }),
        range('Size (cm)', 1, 25, 0.5, brush.size, (v) => { brush.size = v; }),
        range('Strength', 0.05, 1, 0.05, brush.power, (v) => { brush.power = v; }),
        range('Soft edge', 0, 1, 0.05, brush.soft, (v) => { brush.soft = v; }),
        el('div', { class: 'line tight' },
          toggle('Mirror', brush.mirror, () => { brush.mirror = !brush.mirror; draw(); }),
          toggle(`Only ${S.LABEL[part]}`, brush.only, () => { brush.only = !brush.only; draw(); })),
        el('div', { class: 'line tight' },
          button('Fill part', () => {
            const i = RH.rig.MAT[part], col = [1, 3, 5].map((k) => parseInt(brush.c.slice(k, k + 2), 16));
            for (let v = 0; v < verts; v++) if (stand.dat[v * 4] === i) paint.set([col[0], col[1], col[2], Math.round(brush.power * 255)], v * 4);
            paintToCard(); done();
          }),
          button('Clear part', () => { const i = RH.rig.MAT[part]; for (let v = 0; v < verts; v++) if (stand.dat[v * 4] === i) paint.fill(0, v * 4, v * 4 + 4); paintToCard(); done(); }),
          button('Clear all paint', () => { paint.fill(0); paintToCard(); done(); })),
        el('p', { class: 'note' }, 'Paint is soft, like spray. For sharp shapes and letters, use stickers. Pick a part first to fill or keep to it.'),
      ];
    },
    stickers() {
      const d = doc.decals[selected], v = d || sticker;
      // A change goes to the chosen sticker, or to the next one to be placed.
      const set = (k, val) => { if (d) { d[k] = val; drawStickers(); } sticker[k] = val; };
      const after = () => { if (d) done(); else draw(); };
      const kinds = el('div', { class: 'line tight' }, [['shape', 'Shape'], ['text', 'Text'], ['emoji', 'Emoji'], ['image', 'Picture']].map(([k, name]) =>
        toggle(name, v.k === k, () => {
          sticker.k = k;
          // What kind a sticker is stays with it: another kind is the next one.
          selected = -1; draw();
        })));
      let what = null;
      if (v.k === 'shape') {
        what = el('div', { class: 'grid' }, S.SHAPES.map((s) => {
          const c = el('canvas', { width: 256, height: 256 });
          S.paintCell(c.getContext('2d'), 0, { k: 'shape', s, c: '#eee8da', o: '', a: 1 });
          return toggle(c, v.s === s, () => { sticker.s = s; if (d) { d.s = s; drawStickers(); } after(); }, { 'aria-label': s });
        }));
      } else if (v.k === 'text') {
        what = row('Words', el('input', { type: 'text', maxLength: 16, value: d ? d.s : sticker.text, 'aria-label': 'Words', oninput: (e) => { sticker.text = e.target.value; if (d) { d.s = e.target.value; drawStickers(); } }, onchange: () => { if (d) commit(); } }));
      } else if (v.k === 'emoji') {
        const take = (s) => { sticker.emoji = s; if (d) { d.s = s; drawStickers(); } after(); };
        what = [el('div', { class: 'grid' }, EMOJI.map((s) => toggle(s, (d ? d.s : sticker.emoji) === s, () => take(s)))),
          row('Or type', el('input', { type: 'text', maxLength: 8, value: d ? d.s : sticker.emoji, 'aria-label': 'Emoji', onchange: (e) => take(e.target.value) }))];
      } else {
        what = el('div', { class: 'line tight' }, el('label', { class: 'filebtn' }, 'Choose picture', el('input', { type: 'file', accept: 'image/*', onchange: (e) => pickPicture(e.target.files[0], d) })));
      }
      return [
        el('p', { class: 'note' }, d ? 'Click or drag on the figure to move this sticker.' : 'Click the figure to place a sticker.'),
        d ? el('div', { class: 'line tight' }, button('Done', () => { selected = -1; draw(); }, { class: 'go' }), button('Remove', () => { doc.decals.splice(selected, 1); selected = -1; drawStickers(); done(); })) : null,
        kinds, what,
        v.k === 'image' || v.k === 'emoji' ? null : [
          color('Colour', v.c, (c) => set('c', c), after),
          row('Outline', toggle(v.o ? 'On' : 'Off', !!v.o, () => { set('o', v.o ? '' : '#15130f'); after(); }),
            v.o ? el('input', { type: 'color', value: v.o, 'aria-label': 'Outline colour', oninput: (e) => set('o', e.target.value), onchange: after }) : null),
        ],
        range('Size', 0.03, 0.6, 0.005, v.size, (x) => set('size', x), after),
        range('Turn', -180, 180, 5, v.rot, (x) => set('rot', x), after),
        range('Solid', 0.1, 1, 0.05, v.a, (x) => set('a', x), after),
        row('Both sides', toggle(v.mirror ? 'On' : 'Off', v.mirror, () => { set('mirror', !v.mirror); after(); })),
        doc.decals.length ? [el('h3', null, `On this skin (${doc.decals.length}/${S.MAX_DECALS})`),
          el('div', { class: 'list' }, doc.decals.map((x, i) => toggle(`${i + 1}. ${x.k === 'image' ? 'Picture' : x.s || x.k}`, i === selected, () => { selected = i === selected ? -1 : i; draw(); })))] : null,
      ];
    },
    body() {
      return [
        el('h3', null, 'Clothes'),
        el('div', { class: 'list' }, S.CUTS.map((name, k) => toggle(name, doc.kind === k, () => {
          if (doc.kind === k) return;
          pack();
          // A blank or an untouched part takes the new cut's own finish.
          const was = S.baseParts(doc.base, doc.kind), now = S.baseParts(doc.base, k);
          for (const n in doc.parts) if (JSON.stringify(doc.parts[n]) === JSON.stringify(was[n])) doc.parts[n] = now[n];
          doc.kind = k; selected = -1; refresh(); commit();
        }))),
        el('p', { class: 'note' }, 'Each shape keeps its own paint. Stickers stay where they are.'),
        el('h3', null, 'Face'),
        row('Eyes', el('input', { type: 'color', value: doc.iris, 'aria-label': 'Eye colour', oninput: (e) => { doc.iris = e.target.value; change(); }, onchange: done }),
          el('input', { type: 'color', value: doc.iris2, 'aria-label': 'Eye inner colour', oninput: (e) => { doc.iris2 = e.target.value; change(); }, onchange: done })),
        range('Stubble', 0, 1, 0.02, doc.beard, (v) => { doc.beard = v; change(); }, done),
        el('h3', null, 'Wear and tear'),
        range('Dirt', 0, 1, 0.02, doc.grime, (v) => { doc.grime = v; change(); }, done),
        el('h3', null, 'Quick'),
        el('div', { class: 'line tight' },
          button('Surprise me', surprise),
          button('Strip to base', () => {
            if (!window.confirm('Take off all colours, stickers and paint?')) return;
            doc.parts = S.baseParts(doc.base, doc.kind); doc.decals = []; doc.paint = {}; selected = -1; refresh(); commit();
          })),
      ];
    },
    save() {
      const worn = S.worn();
      return [
        el('h3', null, 'Who wears it'),
        el('div', { class: 'line tight' }, ['You', 'Bot 1', 'Bot 2', 'Bot 3'].map((name, i) => toggle(name, worn[i] === doc.id, () => wear(i)))),
        el('p', { class: 'note' }, 'Used from your next match on. Online, others see the skin you wear.'),
        el('h3', null, 'This skin'),
        el('div', { class: 'line tight' },
          button('Save', () => { save(); draw(); }, { class: 'go' }),
          button('Save a copy', () => { pack(); doc.id = S.newId(); doc.name = (doc.name + ' 2').slice(0, 24); $('name').value = doc.name; save(); draw(); }),
          button('Export file', exportFile),
          button('Delete', () => {
            if (!window.confirm(`Delete "${doc.name}"?`)) return;
            S.remove(doc.id); open(S.make('blank'), false); draw();
          })),
        el('p', { class: 'note' }, 'Export keeps a copy as a file, to back up or send to a friend. Skins are stored in this browser.'),
      ];
    },
  };

  function surprise() {
    const one = (list) => list[Math.floor(Math.random() * list.length)];
    const main = one(SWATCHES), two = one(SWATCHES), dark = one(['#15130f', '#3d3f44', '#4a3221', '#1c2a55']);
    const put = (names, c) => { for (const n of names) if (doc.parts[n]) doc.parts[n].c = c; };
    put(['JACKET', 'CAP'], main); put(['JDARK', 'LINING', 'CANVAS', 'BLANKET'], dark); put(['BAND', 'SCARF', 'BANDANA', 'PATCH', 'KNIT'], two);
    put(['TROUSER'], one(SWATCHES)); put(['BOOT', 'GLOVE', 'BELT', 'STRAP'], dark);
    put(['HAIR'], one(['#15100e', '#33251a', '#6a4a26', '#c9a050', '#a5532f', '#eee8da', main]));
    put(['SKIN'], one(['#e8c4a4', '#d2a07c', '#b98466', '#8d5e45', '#6b4632']));
    for (const n of ['JACKET', 'TROUSER']) Object.assign(doc.parts[n], { pt: Math.random() < 0.4 ? 1 + Math.floor(Math.random() * 7) : 0, pc: one(SWATCHES), ps: 0.02 + Math.random() * 0.08, pa: one([0, 45, 90, -45]) });
    change(); done();
  }

  function pickPicture(file, d) {
    if (!file) return;
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      // Small enough to keep in the browser and send to the others.
      let side = 256, data = '';
      do {
        const k = Math.min(1, side / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        data = c.toDataURL('image/webp', 0.85);
        if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/png');
        side = Math.round(side * 0.75);
      } while (data.length > 60000 && side > 40);
      sticker.img = data;
      if (d) { d.img = data; drawStickers(); commit(); }
      draw();
      if (!d) say('Now click the figure to place it');
    };
    img.onerror = () => { URL.revokeObjectURL(url); say('That file is not a picture'); };
    img.src = url;
  }

  function exportFile() {
    const url = URL.createObjectURL(new Blob([pack()], { type: 'application/json' }));
    el('a', { href: url, download: (doc.name.replace(/[^\w -]+/g, '').trim() || 'skin') + '.skin.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  $('import').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3e6) { say('That file is too large for a skin'); return; }
    file.text().then((text) => {
      const s = S.sanitize(JSON.parse(text));
      if (!s) throw new Error('not a skin');
      if (!leaveOk()) return;
      if (S.get(s.id)) s.id = S.newId();
      open(s, false);
      save(true);
      say(`Imported ${s.name}`);
    }).catch(() => say('That file is not a skin'));
  });

  const TOOLS = [['pick', 'Select', 'V'], ['paint', 'Paint', 'B'], ['erase', 'Erase', 'E'], ['sticker', 'Sticker', 'T']];
  const HINTS = { pick: 'Click a part to change it · drag to turn · wheel to zoom', paint: 'Drag on the figure to paint · right drag to turn · [ ] brush size', erase: 'Drag to rub paint off · right drag to turn', sticker: 'Click the figure to place or move · right drag to turn' };
  function setTool(t) {
    tool = t;
    tab = t === 'paint' || t === 'erase' ? 'paint' : t === 'sticker' ? 'stickers' : 'parts';
    if (t !== 'pick' && pose !== 'edit') setPose('edit');
    ringAt.visible = false;
    draw();
  }
  function view(name) {
    const v = { front: [0, 0.04, 4.3, 0.95], back: [Math.PI, 0.04, 4.3, 0.95], left: [-Math.PI / 2, 0.04, 4.3, 0.95], right: [Math.PI / 2, 0.04, 4.3, 0.95], head: [0.3, 0.05, 1.3, 1.66] }[name];
    [cam.yaw, cam.pitch, cam.dist, cam.y] = v;
  }
  function drawBars() {
    $('tools').replaceChildren(...TOOLS.map(([t, name, k]) => toggle(name, tool === t, () => setTool(t), { title: k })));
    $('views').replaceChildren(
      ...['front', 'back', 'left', 'right', 'head'].map((n) => button(n, () => view(n))),
      el('span', { class: 'gap' }),
      ...[['edit', 'Edit pose'], ['stand', 'Stand'], ['walk', 'Walk'], ['run', 'Run'], ['crouch', 'Crouch'], ['sneak', 'Sneak']].map(([p, name]) => toggle(name, pose === p, () => { if (p !== 'edit') setTool('pick'); setPose(p); })),
      el('span', { class: 'gap' }),
      toggle('Spin', spin, () => { spin = !spin; drawBars(); }),
      toggle('Daylight', day, () => {
        day = !day;
        $('stage').classList.toggle('day', day);
        hemi.color.set(day ? 0xdfeaf5 : 0x8494b8); hemi.groundColor.set(day ? 0x8a7a66 : 0x3a3028); hemi.intensity = day ? 2.2 : 1.6;
        key.color.set(day ? 0xfff4e0 : 0xb8c6e8); key.intensity = day ? 2.6 : 1.7; warm.intensity = day ? 0.3 : 1.0;
        drawBars();
      }));
    $('hint').textContent = HINTS[tool];
  }

  const TABS = [['parts', 'Parts'], ['paint', 'Paint'], ['stickers', 'Stickers'], ['body', 'Body'], ['save', 'Wear']];
  const TAB_TOOL = { parts: 'pick', paint: 'paint', stickers: 'sticker', body: 'pick', save: 'pick' };
  // The panel and the two bars afresh, the panel kept scrolled where it was.
  function draw() {
    if (!doc || !stand) return;
    const box = $('inspector'), top = box.scrollTop;
    $('tabs').replaceChildren(...TABS.map(([t, name]) => toggle(name, tab === t, () => { if (tool !== TAB_TOOL[t]) setTool(TAB_TOOL[t]); tab = t; box.scrollTop = 0; draw(); })));
    $('panel').replaceChildren(...PANELS[tab]().flat(Infinity).filter(Boolean));
    box.scrollTop = top;
    drawBars();
  }

  function drawLibrary() {
    const worn = S.worn(), pics = thumbs();
    const start = (base) => { if (!leaveOk()) return; open(S.make(base), false); draw(); };
    $('bases').replaceChildren(...['blank', 0, 1, 2, 3].map((base) =>
      button([el('span', { class: 'chip', style: `background:${base === 'blank' ? '#bdb8ae' : RH.TEAM[base].main}` }), el('span', null, base === 'blank' ? 'Empty fighter' : ['Orange', 'Teal', 'Violet', 'Gold'][base])], () => start(base))));
    const list = S.all();
    $('mine').replaceChildren(...(list.length ? list.map((s) => {
      const who = worn.map((id, i) => (id === s.id ? (i ? 'B' + i : 'You') : '')).filter(Boolean).join(' ');
      return toggle([el('span', { class: 'thumb', style: pics[s.id] ? `background-image:url(${pics[s.id]})` : '' }), el('span', null, s.name), who ? el('span', { class: 'tag' }, who) : null],
        doc && s.id === doc.id, () => { if (s.id === doc.id || !leaveOk()) return; open(s, true); draw(); });
    }) : [el('p', { class: 'note' }, 'None yet. Make one and press Save.')]));
  }

  $('name').addEventListener('input', (e) => { doc.name = e.target.value.replace(/[<>]/g, '').slice(0, 24); });
  $('name').addEventListener('change', () => commit());
  $('undo').addEventListener('click', () => { step(-1); });
  $('redo').addEventListener('click', () => { step(1); });
  $('save').addEventListener('click', () => { save(); draw(); });
  $('wearme').addEventListener('click', () => wear(0));
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase(), typing = e.target.matches && e.target.matches('input[type=text]');
    if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); save(); draw(); return; }
    if (typing) return;
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); step(k === 'y' || e.shiftKey ? 1 : -1); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = TOOLS.find((q) => q[2].toLowerCase() === k);
    if (t) setTool(t[0]);
    else if (k === '[' || k === ']') { brush.size = clamp(brush.size + (k === ']' ? 1 : -1), 1, 25); draw(); }
    else if (k === 'escape' && selected >= 0) { selected = -1; draw(); }
  });

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (spin && !drag) cam.yaw += dt * 0.6;
    if (pose !== 'edit') move(dt);
    aim();
    renderer.render(scene, camera);
  }

  // ---------- start ----------
  function start() {
    size();
    let draft = null;
    try { draft = S.sanitize(JSON.parse(localStorage.getItem('roundhouse.draft'))); } catch (e) { /* none */ }
    const kept = draft && S.get(draft.id);
    open(draft || S.make('blank'), false);
    // The last one worked on may be a saved one, untouched since.
    if (kept && JSON.stringify(kept) === JSON.stringify(doc)) { saved = history[0]; showState(); }
    showPose();
    draw();
    requestAnimationFrame(frame);
  }
  // Stickers with words are drawn in the game's own letters: wait for them briefly.
  if (document.fonts && document.fonts.load) Promise.race([document.fonts.load('800 40px "Big Shoulders Stencil Display"'), new Promise((r) => setTimeout(r, 900))]).then(start, start);
  else start();
})(globalThis.RH = globalThis.RH || {});
