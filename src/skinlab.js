// The skin maker (skins.html): the game's own fighters on a stand, to colour, pattern, sticker and paint.
// What it makes is kept by src/skins.js, where the game picks it up. Editing happens on the figure standing still
// in the pose its mesh was made in, so a click lands on the same spot of the cloth in every other pose.
(function (RH) {
  'use strict';

  const S = RH.skins, I = RH.skinIdeas, $ = (id) => document.getElementById(id);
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
  let tab = 'ideas', tool = 'pick', part = 'JACKET', pose = 'edit', spin = false, day = false, selected = -1;
  // Every part a change goes to (part is the one shown), the parts ideas must leave alone, and a look to paste.
  let sel = new Set([part]), more = false, copied = null, autoName = '';
  const locks = new Set();
  const brush = { c: '#ff4b2b', size: 4, power: 1, soft: 0.5, mirror: false, only: false, kind: 'soft' };
  const sticker = { k: 'shape', s: 'star', text: 'ACE', emoji: '🔥', img: '', c: '#eee8da', o: '', size: 0.14, rot: 0, a: 1, mirror: false, st: 1, g: 0, flip: false };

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
    return { kind, G, geo, still, fighter, have, dat, pos: geo.attributes.position.array, nor: geo.attributes.normal.array, pieces: null, plain: null };
  }
  // Which piece of clothing each point belongs to (one boot, one sleeve): what hangs together in one material.
  function piecesOf(st) {
    if (st.pieces) return st.pieces;
    const n = st.G.verts, up = new Int32Array(n).map((_, i) => i), at = new Map(), ix = st.geo.index.array, [s0, n0] = st.G.lods[0];
    const top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { up[top(a)] = top(b); };
    for (let v = 0; v < n; v++) {
      const k = st.dat[v * 4] + ':' + [0, 1, 2].map((c) => Math.round(st.pos[v * 3 + c] * 4000)).join(), was = at.get(k);
      if (was === undefined) at.set(k, v); else join(v, was);
    }
    for (let i = s0; i < s0 + n0; i += 3) for (const j of [1, 2]) if (st.dat[ix[i] * 4] === st.dat[ix[i + j] * 4]) join(ix[i], ix[i + j]);
    return (st.pieces = up.map((_, i) => top(i)));
  }
  const standOf = (kind) => stands[kind] || (stands[kind] = makeStand(kind));

  // ---------- places by name ----------
  const SPOTS = { chest: ['Chest', [1, 1.24, 0], [-1, 0, 0]], pocket: ['Pocket', [1, 1.28, -0.09], [-1, 0, 0]], back: ['Back', [-1, 1.24, 0], [1, 0, 0]], cap: ['Hat', [1, 1.81, 0], [-1, 0, 0]], armR: ['Right arm', [0, 1.33, 1], [0, 0, -1]], armL: ['Left arm', [0, 1.33, -1], [0, 0, 1]], knee: ['Knee', [1, 0.52, 0.11], [-1, 0, 0]] };
  const found = {}, spotRay = new THREE.Raycaster();
  function spot(kind, at) {
    const k = kind + at;
    if (!found[k]) {
      const [, o, d] = SPOTS[at] || SPOTS.back, mesh = standOf(kind).still;
      mesh.updateMatrixWorld();
      spotRay.set(new THREE.Vector3(...o), new THREE.Vector3(...d));
      const h = spotRay.intersectObject(mesh, false)[0], p = h ? h.point : new THREE.Vector3(o[0] * 0.15, o[1], o[2] * 0.15);
      found[k] = { p: [p.x, p.y, p.z], n: d.map((v) => -v || 0) };
    }
    return { p: found[k].p.slice(), n: found[k].n.slice() };
  }
  // Stickers from src/skinideas.js say where they go by name.
  function settle(skin) {
    for (const d of skin.decals) if (d.at) { Object.assign(d, spot(skin.kind, d.at)); delete d.at; }
    return skin;
  }

  // ---------- small pictures of skins, a few per frame ----------
  const shotCanvas = document.createElement('canvas');
  shotCanvas.width = shotCanvas.height = 1024;
  const shotG = shotCanvas.getContext('2d'), shotTex = new THREE.CanvasTexture(shotCanvas), shotCam = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
  shotTex.colorSpace = THREE.SRGBColorSpace;
  const VIEWS = { front: [0.35, 0.05, 3.65, 0.96], back: [Math.PI + 0.35, 0.05, 3.65, 0.96], cloth: [Math.PI, 0.05, 0.95, 1.2] };
  const jobs = [];
  function picture(canvas, skin, view) {
    const st = standOf(skin.kind), was = stand && stand.still.parent ? [stand.still.visible, stand.fighter.root.visible] : null, ring = ringAt.visible, mine = skin.paint[skin.kind];
    const shot = { skin, slots: S.slots(skin), atlas: shotCanvas, tex: shotTex };
    if (skin.decals.length) {
      shotG.clearRect(0, 0, 1024, 1024);
      skin.decals.forEach((d, i) => S.paintCell(shotG, i, d));
      shotTex.needsUpdate = true;
    }
    let geo = st.geo, own = false;
    if (!mine) geo = st.plain || (st.plain = RH.body.painted(THREE, st.G.geo, new Uint8Array(st.G.verts * 4)));
    else if (st !== stand || mine !== doc.paint[doc.kind]) { geo = RH.body.painted(THREE, st.G.geo, S.decodePaint(mine, st.G.verts)); own = true; }
    const lod = st.G.lods[view === 'cloth' ? 0 : 1], full = [geo.drawRange.start, geo.drawRange.count];
    geo.setDrawRange(lod[0], lod[1]);
    st.still.geometry = geo;
    RH.body.dress(THREE, st.still.material.userData.U, shot);
    if (stand) { stand.still.visible = false; stand.fighter.root.visible = false; }
    if (!st.still.parent) scene.add(st.still);
    st.still.visible = true; ringAt.visible = false;
    const [yaw, pitch, dist, y] = VIEWS[view], c = Math.cos(pitch), pr = renderer.getPixelRatio(), w = canvas.width, h = canvas.height, src = renderer.domElement;
    shotCam.aspect = w / h; shotCam.updateProjectionMatrix();
    shotCam.position.set(Math.cos(yaw) * c * dist, y + Math.sin(pitch) * dist, Math.sin(yaw) * c * dist);
    shotCam.lookAt(0, y, 0);
    renderer.setViewport(0, 0, w / pr, h / pr); renderer.setScissor(0, 0, w / pr, h / pr); renderer.setScissorTest(true);
    renderer.toneMappingExposure = 1.3;
    renderer.render(scene, shotCam);
    renderer.toneMappingExposure = 1;
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, w, h);
    g.drawImage(src, 0, src.height - h, w, h, 0, 0, w, h);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, src.width / pr, src.height / pr);
    geo.setDrawRange(full[0], full[1]);
    st.still.geometry = st.geo;
    if (own) geo.dispose();
    if (st !== stand) scene.remove(st.still);
    if (stand) { RH.body.dress(THREE, stand.still.material.userData.U, live); if (was) [stand.still.visible, stand.fighter.root.visible] = was; }
    ringAt.visible = ring;
  }
  // A canvas that gets its picture when there is time. make: gives the skin to show.
  function later(w, h, view, make) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    jobs.push({ c, view, make });
    return c;
  }
  function develop() {
    const t0 = performance.now();
    while (jobs.length && performance.now() - t0 < 10) {
      // What is on the page first; the rest waits its turn.
      const i = Math.max(0, jobs.findIndex((j) => j.c.isConnected)), [j] = jobs.splice(i, 1);
      picture(j.c, settle(j.make()), j.view);
    }
  }
  function useKind(kind) {
    if (stand && stand.kind === kind) return;
    if (stand) scene.remove(stand.still, stand.fighter.root);
    stand = standOf(kind);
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
    showPose();
    if (!stand.have.has(RH.rig.MAT[part])) part = ['JACKET', 'KNIT', 'SKIN'].find((n) => stand.have.has(RH.rig.MAT[n]));
    for (const n of [...sel]) if (!stand.have.has(RH.rig.MAT[n])) sel.delete(n);
    sel.add(part);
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
    const c = document.createElement('canvas');
    c.width = 96; c.height = 128;
    picture(c, doc, 'front');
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
    return { p: [h.point.x, h.point.y, h.point.z], n: [n.x, n.y, n.z], mat: stand.dat[h.face.a * 4], v: h.face.a };
  }
  const partName = (i) => Object.keys(RH.rig.MAT).find((n) => RH.rig.MAT[n] === i);

  // Brush paint. A stroke keeps what was there before it, so going over a spot twice does not build up past its strength.
  let stroke = null;
  function dab(p, n) {
    const r = brush.size / 100, r2 = r * r, P = stand.pos, N = stand.nor, dat = stand.dat, only = brush.only ? new Set([...sel].map((q) => RH.rig.MAT[q])) : null;
    const col = [1, 3, 5].map((i) => parseInt(brush.c.slice(i, i + 2), 16)), touched = [];
    for (let v = 0; v < verts; v++) {
      const x = P[v * 3] - p[0], y = P[v * 3 + 1] - p[1], z = P[v * 3 + 2] - p[2], d2 = x * x + y * y + z * z;
      if (d2 > r2 || (only && !only.has(dat[v * 4]))) continue;
      // Not through to the far side of a thin thing.
      if ((N[v * 4] * n[0] + N[v * 4 + 1] * n[1] + N[v * 4 + 2] * n[2]) / 127 < -0.1) continue;
      const t = Math.sqrt(d2) / r, soft = Math.max(0.001, brush.soft), e = Math.min(1, (1 - t) / soft);
      if (brush.kind === 'spray' && tool === 'paint' && Math.random() > 0.12) continue;
      const w = Math.round(e * e * (3 - 2 * e) * brush.power * 255);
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
  // Paint of its own spot and what is round it, run together.
  function smudge(p) {
    const r2 = (brush.size / 100) ** 2, P = stand.pos, near = [], sum = [0, 0, 0, 0];
    let all = 0;
    for (let v = 0; v < verts; v++) {
      const d2 = (P[v * 3] - p[0]) ** 2 + (P[v * 3 + 1] - p[1]) ** 2 + (P[v * 3 + 2] - p[2]) ** 2;
      if (d2 > r2 || (brush.only && !sel.has(partName(stand.dat[v * 4])))) continue;
      const w = 1 - d2 / r2, a = paint[v * 4 + 3];
      near.push(v, w); all += w; sum[3] += a * w;
      for (let c = 0; c < 3; c++) sum[c] += paint[v * 4 + c] * a * w;
    }
    if (!sum[3]) return;
    const mean = [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3], sum[3] / all], touched = [];
    for (let i = 0; i < near.length; i += 2) {
      const o = near[i] * 4, k = near[i + 1] * brush.power * 0.35, a0 = paint[o + 3], a = a0 * (1 - k) + mean[3] * k;
      for (let c = 0; c < 3; c++) paint[o + c] = a ? Math.round((paint[o + c] * a0 * (1 - k) + mean[c] * mean[3] * k) / a) : 0;
      paint[o + 3] = Math.round(a);
      if (!paint[o + 3]) paint[o] = paint[o + 1] = paint[o + 2] = 0;
      touched.push(near[i]);
    }
    paintToCard(touched);
  }
  const brushCol = () => [1, 3, 5].map((i) => parseInt(brush.c.slice(i, i + 2), 16));
  // Colour over what is there. k: how much of it, 0 to 1.
  function lay(v, col, k) {
    const o = v * 4, a0 = paint[o + 3] / 255, a = a0 * (1 - k) + k;
    if (a <= 0) return;
    for (let c = 0; c < 3; c++) paint[o + c] = Math.round((paint[o + c] * a0 * (1 - k) + col[c] * k) / a);
    paint[o + 3] = Math.round(a * 255);
    if (!paint[o + 3]) paint[o] = paint[o + 1] = paint[o + 2] = 0;
  }
  function fillPiece(hit) {
    const of = piecesOf(stand), ids = new Set([of[hit.v]]), P = stand.pos, col = brushCol();
    if (brush.mirror) {
      let best = -1, near = 9;
      for (let v = 0; v < verts; v++) { if (stand.dat[v * 4] !== hit.mat) continue; const d = (P[v * 3] - hit.p[0]) ** 2 + (P[v * 3 + 1] - hit.p[1]) ** 2 + (P[v * 3 + 2] + hit.p[2]) ** 2; if (d < near) { near = d; best = v; } }
      if (near < 0.01) ids.add(of[best]);
    }
    for (let v = 0; v < verts; v++) if (ids.has(of[v])) lay(v, col, brush.power);
    paintToCard();
    commit();
  }
  // Colour that fades out over the body, from one end. way: 'feet', 'head', 'left', 'right'.
  function fadeOver(way) {
    const P = stand.pos, col = brushCol();
    for (let v = 0; v < verts; v++) {
      if (brush.only && !sel.has(partName(stand.dat[v * 4]))) continue;
      const y = P[v * 3 + 1] / 1.8, z = P[v * 3 + 2] / 0.45, t = way === 'feet' ? y : way === 'head' ? 1 - y : way === 'left' ? (1 + z) / 2 : (1 - z) / 2, k = clamp(1 - t * 1.6, 0, 1);
      lay(v, col, k * k * (3 - 2 * k) * brush.power);
    }
    paintToCard(); done();
  }
  function pipette(hit) {
    const o = hit.v * 4;
    brush.c = paint[o + 3] > 100 ? '#' + [0, 1, 2].map((c) => paint[o + c].toString(16).padStart(2, '0')).join('') : doc.parts[partName(hit.mat)].c;
    sticker.c = brush.c;
    setTool('paint');
  }
  function brushAt(hit) {
    const from = stroke.last, p = hit.p;
    const gap = from ? Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]) : 0;
    const steps = from && gap < 0.2 ? Math.min(12, Math.max(1, Math.ceil(gap / (brush.size / 250)))) : 1;
    for (let i = 1; i <= steps; i++) {
      const q = from && steps > 1 ? p.map((v, c) => from[c] + (v - from[c]) * i / steps) : p;
      const dabs = brush.kind === 'smooth' && tool === 'paint' ? smudge : dab;
      dabs(q, hit.n);
      if (brush.mirror) dabs([q[0], q[1], -q[2]], [hit.n[0], hit.n[1], -hit.n[2]]);
    }
    stroke.last = p;
  }

  const stickerSpec = () => ({
    k: sticker.k, s: sticker.k === 'shape' ? sticker.s : sticker.k === 'text' ? sticker.text : sticker.k === 'emoji' ? sticker.emoji : '', c: sticker.c, o: sticker.o,
    size: sticker.size, rot: sticker.rot, a: sticker.a, mirror: sticker.mirror, st: sticker.st, g: sticker.g, flip: sticker.flip, ...(sticker.k === 'image' ? { img: sticker.img } : {}),
  });
  function addSticker(at) {
    if (sticker.k === 'image' && !sticker.img) { say('Choose or draw a picture first'); return false; }
    if (doc.decals.length >= S.MAX_DECALS) { say(`${S.MAX_DECALS} stickers is the most`); return false; }
    doc.decals.push(Object.assign(stickerSpec(), { p: at.p, n: at.n }));
    selected = doc.decals.length - 1;
    drawStickers();
    draw();
    return true;
  }
  function removeSticker() { doc.decals.splice(selected, 1); selected = -1; drawStickers(); done(); }
  function copySticker() {
    if (doc.decals.length >= S.MAX_DECALS) { say(`${S.MAX_DECALS} stickers is the most`); return; }
    const d = JSON.parse(JSON.stringify(doc.decals[selected]));
    d.p[1] -= Math.min(0.1, d.size * 0.6);
    doc.decals.push(d); selected = doc.decals.length - 1;
    drawStickers(); done();
  }
  function stickerAt(hit, fresh) {
    if (fresh) {
      // On one that is there already: take hold of it.
      const near = doc.decals.findIndex((d) => [d.p, d.mirror ? [d.p[0], d.p[1], -d.p[2]] : d.p].some((p) => Math.hypot(p[0] - hit.p[0], p[1] - hit.p[1], p[2] - hit.p[2]) < d.size * 0.3));
      if (selected < 0 && near >= 0) { selected = near; draw(); return false; }
    }
    if (selected < 0) {
      if (!addSticker(hit)) return false;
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
    if (hit && (tool === 'pipette' || (tool === 'paint' && e.altKey))) { pipette(hit); drag.mode = 'none'; } else if (hit && tool === 'fill') { fillPiece(hit); drag.mode = 'none'; } else if (hit && (tool === 'paint' || tool === 'erase')) {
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
    else if (drag.mode === 'none') return;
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
    if (drag && drag.mode === 'turn' && tool === 'pick' && drag.hit && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) selectPart(partName(drag.hit.mat), e.ctrlKey || e.metaKey || more);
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
  function selectPart(name, add) {
    if (!name) return;
    if (!add) sel.clear();
    if (add && sel.has(name) && sel.size > 1) { sel.delete(name); if (part === name) part = [...sel][0]; } else { sel.add(name); part = name; }
    tab = 'parts';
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
    return [row(label, input), el('div', { class: 'line tight' }, [...new Set([...(doc && stand ? usedColours() : []), ...SWATCHES])].slice(0, 36).map((c) => button('', () => { input.value = c; set(c); if (done) done(); }, { class: 'sw', style: `background:${c}`, 'aria-label': c })))];
  }
  const change = () => { dressAll(); };
  const done = () => { commit(); draw(); };
  // A part of the panel that folds, and stays the way it was left.
  const folds = { looks: true, patterns: true, effect: true, fine: true, place: true, shape: true };
  const fold = (id, title, ...kids) => { const d = el('details', { open: folds[id] }, el('summary', null, title), kids); d.addEventListener('toggle', () => { folds[id] = d.open; }); return d; };

  // ---------- ideas ----------
  const idea = { words: '', list: [], from: '', note: '', tries: 0, side: 'front', used: null, keep: { body: false, stickers: false, paint: true } };
  const WISHES = ['lava ninja', 'frozen samurai', 'red tiger 07', 'glowing robot', 'gold skull king', 'pink hex racer', 'toxic green zombie', 'dark blue dragon', 'candy soldier', 'rainbow knight', 'black and yellow bee 23', 'chrome vampire', 'purple space wizard', 'shiny orange shark'];
  const wishes = WISHES.slice().sort(() => Math.random() - 0.5).slice(0, 4);
  const seedNow = () => Math.floor(Math.random() * 2 ** 31);
  const wrapIdea = (skin) => ({ skin: settle(skin), pics: {} });
  const ideaPic = (q) => q.pics[idea.side] || (q.pics[idea.side] = later(180, 240, idea.side, () => q.skin));
  function show(from, list, note) { Object.assign(idea, { from, list: list.map(wrapIdea), note: note || '', used: null }); }
  function wish(text) {
    text = text.trim();
    if (!text) { say('Type what it should look like'); return; }
    if (text !== idea.words || idea.from !== 'words') idea.tries = 0; else idea.tries++;
    idea.words = text;
    const got = Array.from({ length: 9 }, (_, i) => I.fromWords(text, idea.tries, idea.tries ? i + 1 : i)), odd = got[0].unknown;
    show('words', got.map((q) => q.skin), odd.length ? `Not a word it knows: ${odd.join(', ')}. The rest was used.` : '');
    draw();
  }
  const inventMore = () => { show('invent', Array.from({ length: 9 }, () => I.invent(seedNow()))); };
  // An idea onto the figure, one step for undo.
  function wearIdea(q) {
    pack();
    const next = I.keep(doc, q.skin, { locks, body: idea.keep.body, stickers: idea.keep.stickers, paint: idea.keep.paint });
    next.name = doc.name;
    if (doc.name === autoName) next.name = autoName = q.skin.name;
    doc = next; selected = -1; idea.used = q;
    refresh(); commit(); draw();
  }
  const card = (q, name) => toggle([ideaPic(q), name], idea.used === q, () => wearIdea(q), { title: name });
  let themes = null;

  // ---------- small squares of cloth ----------
  const cloths = {};
  const cloth = (key, o) => cloths[key] || (cloths[key] = later(150, 100, 'cloth', () => {
    const s = S.make('blank', 0);
    for (const n of ['JACKET', 'JDARK', 'STRAP', 'BELT', 'CANVAS']) Object.assign(s.parts[n], { c: '#b8433a' }, o, n === 'JACKET' ? null : { c: '#2a2826', pt: 0, g: 0, fx: 0, m: 0, f: 1 });
    return s;
  }));

  const GROUPS = [['All cloth', ['JACKET', 'JDARK', 'TROUSER', 'CAP', 'KNIT', 'SCARF', 'BANDANA', 'BLANKET', 'CANVAS', 'LINING', 'PATCH', 'FLEECE']], ['Top', ['JACKET', 'KNIT', 'JDARK']], ['Accents', ['BAND', 'SCARF', 'BANDANA', 'LACE', 'BLANKET']], ['Leather', ['BOOT', 'GLOVE', 'BELT', 'STRAP']], ['Metal', ['METAL', 'BRASS', 'LENS']]];
  const usedColours = () => { const c = new Set(I.colours(doc)); for (const n in doc.parts) if (stand.have.has(RH.rig.MAT[n])) { c.add(doc.parts[n].c); if (doc.parts[n].pt) c.add(doc.parts[n].pc); } return [...c].slice(0, 22); };
  const swatchRow = (list, take) => el('div', { class: 'line tight' }, list.map((c) => button('', () => take(c), { class: 'sw', style: `background:${c}`, 'aria-label': c })));

  const icons = {};
  const shapeIcon = (s) => {
    if (icons[s]) return icons[s];
    const c = el('canvas', { width: 256, height: 256 });
    S.paintCell(c.getContext('2d'), 0, { k: 'shape', s, c: '#8f8a80', o: '', a: 1 });
    return (icons[s] = c);
  };

  // ---------- pictures: the drawing pad, colours out of a photo, cutting out ----------
  const loadPic = (url, fn) => { const img = new Image(); img.onload = () => fn(img); img.onerror = () => say('That file is not a picture'); img.src = url; };
  function usePic(data, d) {
    sticker.img = data; sticker.k = 'image';
    if (d) { d.img = data; drawStickers(); commit(); }
    draw();
  }
  function coloursFrom(file, use) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    loadPic(url, (img) => {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 96, 96);
      URL.revokeObjectURL(url);
      const p = I.fromPixels(g.getImageData(0, 0, 96, 96).data);
      if (p) use(p);
    });
  }
  // What touches the edge and has the colour of the edge goes.
  function cutOut(url, d) {
    loadPic(url, (img) => {
      const w = img.width, h = img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, w, h), a = px.data, seen = new Uint8Array(w * h), go = [];
      const push = (i, from) => { if (seen[i]) return; if (from >= 0 && a[i * 4 + 3] > 40 && Math.abs(a[i * 4] - a[from]) + Math.abs(a[i * 4 + 1] - a[from + 1]) + Math.abs(a[i * 4 + 2] - a[from + 2]) > 70) return; seen[i] = 1; go.push(i, from >= 0 ? from : i * 4); };
      for (const i of [0, w - 1, (h - 1) * w, h * w - 1]) push(i, -1);
      while (go.length) { const from = go.pop(), i = go.pop(), x = i % w; if (x) push(i - 1, from); if (x < w - 1) push(i + 1, from); if (i >= w) push(i - w, from); if (i < (h - 1) * w) push(i + w, from); }
      for (let i = 0; i < seen.length; i++) if (seen[i]) a[i * 4 + 3] = 0;
      g.putImageData(px, 0, 0);
      usePic(squeeze(c, w, h), d);
    });
  }
  // Only the part of the pad that was drawn on, so a sticker is as large as it says.
  function trimmed(g, N) {
    const a = g.getImageData(0, 0, N, N).data;
    let x0 = N, y0 = N, x1 = -1, y1 = -1;
    for (let i = 0; i < N * N; i++) if (a[i * 4 + 3] > 8) { const x = i % N, y = (i - x) / N; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const c = document.createElement('canvas'), w = x1 - x0 + 1, h = y1 - y0 + 1;
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(g.canvas, x0, y0, w, h, 0, 0, w, h);
    return c;
  }
  const pen = { c: '#ff4b2b', size: 14, tool: 'pen', mirror: false };
  function openPad(url, d) {
    const N = 256, c = el('canvas', { width: N, height: N }), g = c.getContext('2d', { willReadFrequently: true }), box = $('pad'), past = [];
    let last = null;
    const close = () => { box.hidden = true; box.replaceChildren(); };
    const keepOne = () => { past.push(g.getImageData(0, 0, N, N)); if (past.length > 30) past.shift(); };
    const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N]; };
    const line = (p, q) => {
      g.globalCompositeOperation = pen.tool === 'rub' ? 'destination-out' : 'source-over';
      g.strokeStyle = pen.c; g.lineWidth = pen.size; g.lineCap = g.lineJoin = 'round';
      for (const f of pen.mirror ? [(x) => x, (x) => N - x] : [(x) => x]) { g.beginPath(); g.moveTo(f(p[0]), p[1]); g.lineTo(f(q[0]) + 0.01, q[1]); g.stroke(); }
      g.globalCompositeOperation = 'source-over';
    };
    const flood = (p) => {
      const px = g.getImageData(0, 0, N, N), a = new Uint32Array(px.data.buffer), i0 = Math.floor(p[0]) + Math.floor(p[1]) * N, from = [...px.data.slice(i0 * 4, i0 * 4 + 4)], [r, gr, b] = [1, 3, 5].map((k) => parseInt(pen.c.slice(k, k + 2), 16)), to = (255 << 24 | b << 16 | gr << 8 | r) >>> 0, seen = new Uint8Array(N * N), go = [i0];
      while (go.length) {
        const i = go.pop(); if (seen[i]) continue; seen[i] = 1;
        const o = i * 4, D = px.data, x = i % N, same = Math.abs(D[o + 3] - from[3]) < 90 && (from[3] < 30 || Math.abs(D[o] - from[0]) + Math.abs(D[o + 1] - from[1]) + Math.abs(D[o + 2] - from[2]) < 90);
        if (!same) continue;
        a[i] = to; if (x) go.push(i - 1); if (x < N - 1) go.push(i + 1); if (i >= N) go.push(i - N); if (i < N * (N - 1)) go.push(i + N);
      }
      g.putImageData(px, 0, 0);
    };
    c.addEventListener('pointerdown', (e) => { e.preventDefault(); c.setPointerCapture(e.pointerId); keepOne(); const p = at(e); if (pen.tool === 'fill') flood(p.map((v) => clamp(v, 0, N - 1))); else { last = p; line(p, p); } });
    c.addEventListener('pointermove', (e) => { if (!last) return; const p = at(e); line(last, p); last = p; });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { last = null; });
    const bar = el('div', null);
    const redraw = () => bar.replaceChildren(
      el('div', { class: 'line' }, [['pen', 'Pen'], ['fill', 'Fill'], ['rub', 'Rub out']].map(([k, n]) => toggle(n, pen.tool === k, () => { pen.tool = k; redraw(); })), toggle('Mirror', pen.mirror, () => { pen.mirror = !pen.mirror; redraw(); })),
      ...color('Colour', pen.c, (v) => { pen.c = v; if (pen.tool === 'rub') pen.tool = 'pen'; }, redraw),
      range('Size', 2, 70, 1, pen.size, (v) => { pen.size = v; }));
    if (url) loadPic(url, (img) => { const k = N / Math.max(img.width, img.height); g.drawImage(img, (N - img.width * k) / 2, (N - img.height * k) / 2, img.width * k, img.height * k); });
    redraw();
    box.replaceChildren(el('div', null, el('h3', null, 'Draw a sticker'), c, bar, el('div', { class: 'line tight' },
      button('Use it', () => { const cut = trimmed(g, N); if (!cut) { say('Draw something first'); return; } close(); usePic(squeeze(cut, cut.width, cut.height), d); if (!d) say('Now click the figure to place it'); }, { class: 'go' }),
      button('Undo', () => { const p = past.pop(); if (p) g.putImageData(p, 0, 0); }),
      button('Clear', () => { keepOne(); g.clearRect(0, 0, N, N); }), button('Close', close))));
    box.hidden = false;
  }

  const PANELS = {
    ideas() {
      if (!idea.list.length) inventMore();
      if (!themes) themes = I.THEMES.map((t) => Object.assign(wrapIdea(I.theme(t)), { name: t.name }));
      const input = el('input', { type: 'text', maxLength: 60, value: idea.words, placeholder: 'lava ninja', 'aria-label': 'What should it look like?', onkeydown: (e) => { if (e.key === 'Enter') wish(e.target.value); } });
      const keep = (k, name) => toggle(name, idea.keep[k], () => { idea.keep[k] = !idea.keep[k]; draw(); });
      return [
        el('h3', null, 'What should it look like?'),
        el('div', { class: 'ask' }, input, button('Make', () => wish(input.value), { class: 'go' })),
        el('div', { class: 'line tight small' }, wishes.map((w) => button(w, () => wish(w)))),
        el('div', { class: 'line tight' },
          button('Surprise me', () => { inventMore(); draw(); }),
          button('More like mine', () => { pack(); show('mine', Array.from({ length: 9 }, () => I.mutate(doc, seedNow()))); draw(); }),
          idea.from === 'words' ? button('Try again', () => wish(idea.words)) : null,
          toggle('Backs', idea.side === 'back', () => { idea.side = idea.side === 'back' ? 'front' : 'back'; draw(); })),
        idea.note ? el('p', { class: 'note' }, idea.note) : null,
        el('div', { class: 'cards big' }, idea.list.map((q) => card(q, q.skin.name))),
        el('div', { class: 'row' }, el('label', null, 'Keep my'), el('div', { class: 'line small' }, keep('body', 'Clothes and face'), keep('stickers', 'Stickers'), keep('paint', 'Paint'))),
        locks.size ? el('p', { class: 'note' }, `Locked parts stay too: ${[...locks].map((n) => S.LABEL[n]).join(', ')}. `, button('Unlock all', () => { locks.clear(); draw(); })) : null,
        el('h3', null, 'Themes'),
        el('div', { class: 'cards big' }, themes.map((q) => card(q, q.name))),
      ];
    },
    colours() {
      const now = I.colours(doc), after = () => { drawStickers(); };
      const base = JSON.stringify(doc), turn = { h: 0, s: 0, l: 0 };
      const shifted = (k) => (v) => { turn[k] = v; const s = I.shiftAll(JSON.parse(base), turn.h, turn.s, turn.l, locks); doc.parts = s.parts; doc.decals = s.decals; after(); };
      const use = (p) => { I.recolour(doc, p, locks); after(); done(); };
      return [
        el('h3', null, 'Five colours for the whole outfit'),
        el('div', { class: 'five' }, I.ROLES.map((name, i) => el('label', null, el('input', { type: 'color', value: now[i], 'aria-label': name, oninput: (e) => { const p = I.colours(doc); p[i] = e.target.value; I.recolour(doc, p, locks); after(); }, onchange: done }), name))),
        el('div', { class: 'line tight' },
          button('Mix new colours', () => use(I.harmony(Math.random))),
          button('Swap around', () => use([now[1], now[2], now[0], now[3], now[4]])),
          el('label', { class: 'filebtn' }, 'From a picture', el('input', { type: 'file', accept: 'image/*', onchange: (e) => coloursFrom(e.target.files[0], use) }))),
        el('div', { class: 'strips' }, I.PALETTES.map((p) => button([el('span', { class: 'strip' }, p.c.map((c) => el('i', { style: `background:${c}` }))), p.name], () => use(p.c)))),
        el('h3', null, 'Change all at once'),
        range('Hue', -180, 180, 2, 0, shifted('h'), done),
        range('Strength', -1, 1, 0.02, 0, shifted('s'), done),
        range('Light', -0.8, 0.8, 0.02, 0, shifted('l'), done),
        el('p', { class: 'note' }, 'Patterns and stickers follow. Locked parts, skin, hair and paint stay.'),
      ];
    },
    parts() {
      const p = doc.parts[part], many = sel.size > 1;
      const each = (fn) => { for (const n of sel) fn(doc.parts[n], n); change(); };
      const set = (k) => (v) => each((q) => { q[k] = v; });
      const put = (o) => { each((q, n) => { const f = q.f; Object.assign(q, o); if (n === 'EYE') q.f = f; }); done(); };
      const have = (n) => stand.have.has(RH.rig.MAT[n]);
      const list = el('div', { class: 'parts' }, Object.keys(RH.rig.MAT).filter(have).map((n) =>
        toggle([el('span', { class: 'chip', style: `background:${doc.parts[n].c}` }), S.LABEL[n], locks.has(n) ? ' 🔒' : ''], sel.has(n), (e) => selectPart(n, more || e.ctrlKey || e.metaKey || e.shiftKey))));
      const locked = [...sel].every((n) => locks.has(n));
      const pick = (label, list2, key, value) => el('select', { 'aria-label': label, disabled: part === 'EYE' && key === 'f', onchange: (e) => { set(key)(Number(e.target.value)); done(); } }, list2.map(([v, name]) => el('option', { value: v, selected: v === value }, name)));
      return [
        el('div', { class: 'line small' }, toggle('Select more', more, () => { more = !more; draw(); }), GROUPS.map(([name, parts]) => button(name, () => { const on = parts.filter(have); if (!on.length) return; sel = new Set(on); part = on[0]; draw(); }))),
        el('div', { class: 'gap' }), list,
        el('h3', null, many ? `${sel.size} parts` : S.LABEL[part]),
        color('Colour', p.c, set('c'), done),
        el('div', { class: 'line tight small' },
          toggle(locked ? 'Locked' : 'Lock', locked, () => { for (const n of sel) if (locked) locks.delete(n); else locks.add(n); draw(); }, { title: 'Ideas and colour sets leave a locked part alone' }),
          button('Copy look', () => { copied = Object.assign({}, p); say('Look copied'); draw(); }),
          button('Paste look', () => put(copied), { disabled: !copied }),
          button('Reset', () => { const b = S.baseParts(doc.base, doc.kind); each((q, n) => Object.assign(q, b[n])); done(); })),
        fold('looks', 'Looks', el('div', { class: 'cards' }, I.STYLES.map((s) => button([cloth('s' + s.name, s.o), s.name], () => put(s.o))))),
        fold('patterns', 'Patterns', el('div', { class: 'cards' }, S.PATTERNS.map((name, i) => toggle([cloth('p' + i, { c: '#2c3340', pt: i, pc: '#ffb43a', ps: { 2: 0.03, 6: 0.05, 11: 0.06, 14: 0.05, 16: 0.02, 21: 0.03, 8: 0.05 }[i] || 0.04 }), name], i === p.pt, () => { set('pt')(i); done(); }))),
          p.pt ? [
            color('Its colour', p.pc, set('pc'), done),
            range('Size', 0.008, 0.25, 0.002, p.ps, set('ps'), done),
            range('Angle', -90, 90, 5, p.pa, set('pa'), done),
            range('Its glow', 0, 3, 0.05, p.pg, set('pg'), done),
            button('Swap colours', () => { each((q) => { [q.c, q.pc] = [q.pc, q.c]; }); done(); }),
          ] : null),
        fold('effect', 'Moving effect', row('Effect', pick('Effect', S.EFFECTS.map((n, i) => [i, n]), 'fx', p.fx)),
          p.fx && p.fx !== 6 ? range('Speed', 0.1, 3, 0.05, p.fs, set('fs'), done) : null,
          p.fx === 3 && !p.pt ? el('p', { class: 'note' }, 'Flow moves a pattern. Choose a pattern first.') : null,
          p.fx === 6 && !p.pt ? color('2nd colour', p.pc, set('pc'), done) : null),
        fold('fine', 'Material',
          row('Material', pick('Material', S.FINISHES, 'f', p.f)),
          range('Shine', 0, 0.95, 0.01, 1 - p.r, (v) => set('r')(1 - v), done),
          range('Metal', 0, 1, 0.01, p.m, set('m'), done),
          range('Glow', 0, 3, 0.05, p.g, set('g'), done)),
      ];
    },
    paint() {
      const names = sel.size > 1 ? `${sel.size} parts` : S.LABEL[part];
      const onSel = (fn) => { const ids = new Set([...sel].map((n) => RH.rig.MAT[n])); for (let v = 0; v < verts; v++) if (ids.has(stand.dat[v * 4])) fn(v); paintToCard(); done(); };
      return [
        el('div', { class: 'line' }, [['soft', 'Brush'], ['spray', 'Spray'], ['smooth', 'Smooth']].map(([k, name]) => toggle(name, brush.kind === k, () => { brush.kind = k; if (tool !== 'paint') setTool('paint'); else draw(); }))),
        color('Colour', brush.c, (v) => { brush.c = v; if (tool === 'erase') setTool('paint'); }),
        range('Size (cm)', 1, 25, 0.5, brush.size, (v) => { brush.size = v; }),
        range('Strength', 0.05, 1, 0.05, brush.power, (v) => { brush.power = v; }),
        range('Soft edge', 0, 1, 0.05, brush.soft, (v) => { brush.soft = v; }),
        el('div', { class: 'line tight' },
          toggle('Both sides', brush.mirror, () => { brush.mirror = !brush.mirror; draw(); }),
          toggle(`Only ${names}`, brush.only, () => { brush.only = !brush.only; draw(); })),
        el('h3', null, 'Fade this colour in'),
        el('div', { class: 'line tight' }, [['feet', 'From the feet'], ['head', 'From the head'], ['left', 'From the left'], ['right', 'From the right']].map(([w, name]) => button(name, () => fadeOver(w)))),
        el('h3', null, 'Whole parts'),
        el('div', { class: 'line tight' },
          button(`Fill ${names}`, () => { const col = brushCol(); onSel((v) => lay(v, col, brush.power)); }),
          button(`Clear ${names}`, () => onSel((v) => paint.fill(0, v * 4, v * 4 + 4))),
          button('Clear all paint', () => { paint.fill(0); paintToCard(); done(); })),
        el('p', { class: 'note' }, 'Fill at the top fills one piece, such as one boot. For sharp shapes and letters, use stickers.'),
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
        what = el('div', { class: 'grid' }, S.SHAPES.map((s) => toggle(shapeIcon(s), v.s === s, () => { sticker.s = s; if (d) { d.s = s; drawStickers(); } after(); }, { 'aria-label': s, title: s })));
      } else if (v.k === 'text') {
        what = row('Words', el('input', { type: 'text', maxLength: 16, value: d ? d.s : sticker.text, 'aria-label': 'Words', oninput: (e) => { sticker.text = e.target.value; if (d) { d.s = e.target.value; drawStickers(); } }, onchange: () => { if (d) commit(); } }));
      } else if (v.k === 'emoji') {
        const take = (s) => { sticker.emoji = s; if (d) { d.s = s; drawStickers(); } after(); };
        what = [el('div', { class: 'grid' }, EMOJI.map((s) => toggle(s, (d ? d.s : sticker.emoji) === s, () => take(s)))),
          row('Or type', el('input', { type: 'text', maxLength: 8, value: d ? d.s : sticker.emoji, 'aria-label': 'Emoji', onchange: (e) => take(e.target.value) }))];
      } else {
        const img = v.img;
        what = [el('div', { class: 'line tight' },
          button(img ? 'Draw on it' : 'Draw one', () => openPad(img, d), { class: img ? '' : 'go' }),
          img ? button('Draw new', () => openPad('', d)) : null,
          el('label', { class: 'filebtn' }, 'Choose picture', el('input', { type: 'file', accept: 'image/*', onchange: (e) => pickPicture(e.target.files[0], d) })),
          img ? button('Cut out background', () => cutOut(img, d)) : null),
        img ? el('img', { src: img, alt: 'Your picture', style: 'max-width:96px;max-height:96px;display:block;background:#3a3835' }) : null];
      }
      const order = (to) => { const [x] = doc.decals.splice(selected, 1); doc.decals.splice(to, 0, x); selected = to; drawStickers(); done(); };
      return [
        el('p', { class: 'note' }, d ? 'Click or drag on the figure to move this sticker.' : 'Click the figure to place a sticker, or choose a place below.'),
        d ? el('div', { class: 'line tight small' }, button('Done', () => { selected = -1; draw(); }, { class: 'go' }), button('Copy', copySticker, { title: 'Ctrl+D' }), button('Remove', removeSticker, { title: 'Del' }),
          button('Up', () => order(selected + 1), { disabled: selected >= doc.decals.length - 1, title: 'On top of the next one' }), button('Down', () => order(selected - 1), { disabled: selected === 0, title: 'Under the one before' })) : null,
        kinds, what,
        fold('place', d ? 'Move to' : 'Put it on', el('div', { class: 'line tight small' }, Object.entries(SPOTS).map(([k, [name]]) => button(name, () => { const at = spot(doc.kind, k); if (d) { Object.assign(d, at); drawStickers(); done(); } else if (addSticker(at)) commit(); view(k === 'back' ? 'back' : k === 'armL' ? 'left' : k === 'armR' ? 'right' : k === 'cap' ? 'head' : 'front'); })))),
        v.k === 'image' || v.k === 'emoji' ? null : [
          color('Colour', v.c, (c) => set('c', c), after),
          row('Outline', toggle(v.o ? 'On' : 'Off', !!v.o, () => { set('o', v.o ? '' : '#15130f'); after(); }),
            v.o ? el('input', { type: 'color', value: v.o, 'aria-label': 'Outline colour', oninput: (e) => set('o', e.target.value), onchange: after }) : null),
        ],
        range('Size', 0.03, 0.6, 0.005, v.size, (x) => set('size', x), after),
        range('Stretch', 0.25, 4, 0.05, v.st || 1, (x) => set('st', x), after),
        range('Turn', -180, 180, 5, v.rot, (x) => set('rot', x), after),
        range('Solid', 0.1, 1, 0.05, v.a, (x) => set('a', x), after),
        range('Glow', 0, 3, 0.05, v.g || 0, (x) => set('g', x), after),
        row('Options', toggle('Both sides', v.mirror, () => { set('mirror', !v.mirror); after(); }), toggle('Flip', v.flip, () => { set('flip', !v.flip); after(); })),
        doc.decals.length ? [el('h3', null, `On this skin (${doc.decals.length}/${S.MAX_DECALS})`),
          el('div', { class: 'list' }, doc.decals.map((x, i) => toggle(`${i + 1}. ${x.k === 'image' ? 'Picture' : x.s || x.k}`, i === selected, () => { selected = i === selected ? -1 : i; draw(); })))] : null,
      ];
    },
    body() {
      const tone = (n, c) => { doc.parts[n].c = c; change(); done(); };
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
        el('h3', null, 'Skin'),
        swatchRow(['#f0d4bc', '#e8c4a4', '#d2a07c', '#b98466', '#8d5e45', '#6b4632', '#4a2e20', '#7f9a68', '#a8c4d8', '#c8a0e0', '#e06a5a'], (c) => tone('SKIN', c)),
        el('h3', null, 'Hair'),
        swatchRow(['#15100e', '#33251a', '#6a4a26', '#a5532f', '#c9a050', '#e8d8a8', '#d8d4cc', '#ff6fae', '#2fc8ff', '#6ac01a', '#7a3fd0'], (c) => tone('HAIR', c)),
        el('h3', null, 'Face'),
        row('Eyes', el('input', { type: 'color', value: doc.iris, 'aria-label': 'Eye colour', oninput: (e) => { doc.iris = e.target.value; change(); }, onchange: done }),
          el('input', { type: 'color', value: doc.iris2, 'aria-label': 'Eye inner colour', oninput: (e) => { doc.iris2 = e.target.value; change(); }, onchange: done })),
        range('Stubble', 0, 1, 0.02, doc.beard, (v) => { doc.beard = v; change(); }, done),
        el('h3', null, 'Wear and tear'),
        range('Dirt', 0, 1, 0.02, doc.grime, (v) => { doc.grime = v; change(); }, done),
        el('h3', null, 'Start over'),
        button('Strip to base', () => {
          if (!window.confirm('Take off all colours, stickers and paint?')) return;
          doc.parts = S.baseParts(doc.base, doc.kind); doc.decals = []; doc.paint = {}; selected = -1; refresh(); commit(); draw();
        }),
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

  // Small enough to keep in the browser and send to the others.
  function squeeze(from, w, h) {
    let side = 256, data = '';
    do {
      const k = Math.min(1, side / Math.max(w, h)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d').drawImage(from, 0, 0, c.width, c.height);
      data = c.toDataURL('image/webp', 0.85);
      if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/png');
      side = Math.round(side * 0.75);
    } while (data.length > 60000 && side > 40);
    return data;
  }
  function pickPicture(file, d) {
    if (!file) return;
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const data = squeeze(img, img.width, img.height);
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

  const TOOLS = [['pick', 'Select', 'V'], ['paint', 'Paint', 'B'], ['fill', 'Fill', 'G'], ['erase', 'Erase', 'E'], ['pipette', 'Take colour', 'I'], ['sticker', 'Sticker', 'T']];
  const HINTS = { pick: 'Click a part to change it · Ctrl+click for more · drag to turn · wheel to zoom', paint: 'Drag on the figure to paint · right drag to turn · [ ] brush size · Alt+click takes a colour', fill: 'Click one piece of clothing to fill it', erase: 'Drag to rub paint off · right drag to turn', pipette: 'Click the figure to take its colour', sticker: 'Click the figure to place or move · right drag to turn · Del removes' };
  const PAINTING = ['paint', 'erase', 'fill', 'pipette'];
  function setTool(t) {
    tool = t;
    if (PAINTING.includes(t)) tab = 'paint'; else if (t === 'sticker') tab = 'stickers'; else if (TAB_TOOL[tab] !== 'pick') tab = 'parts';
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

  const TABS = [['ideas', 'Ideas'], ['colours', 'Colours'], ['parts', 'Parts'], ['paint', 'Paint'], ['stickers', 'Stickers'], ['body', 'Body'], ['save', 'Wear']];
  const TAB_TOOL = { ideas: 'pick', colours: 'pick', parts: 'pick', paint: 'paint', stickers: 'sticker', body: 'pick', save: 'pick' };
  // The panel and the two bars afresh, the panel kept scrolled where it was.
  function draw() {
    if (!doc || !stand) return;
    const box = $('inspector'), top = box.scrollTop;
    $('tabs').replaceChildren(...TABS.map(([t, name]) => toggle(name, tab === t, () => { if (tool !== TAB_TOOL[t] && !(t === 'paint' && PAINTING.includes(tool))) setTool(TAB_TOOL[t]); tab = t; box.scrollTop = 0; draw(); })));
    $('panel').replaceChildren(...PANELS[tab]().flat(Infinity).filter(Boolean));
    box.scrollTop = top;
    drawBars();
  }

  function drawLibrary() {
    const worn = S.worn(), pics = thumbs();
    const start = (base) => { if (!leaveOk()) return; open(S.make(base), false); autoName = doc.name; draw(); };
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
    if (typing || !$('pad').hidden) return;
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); step(k === 'y' || e.shiftKey ? 1 : -1); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'd' && selected >= 0) { e.preventDefault(); copySticker(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((k === 'delete' || k === 'backspace') && selected >= 0) { removeSticker(); return; }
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
    if (!drag) develop();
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
    if (/^Blank$| remix$/.test(doc.name)) autoName = doc.name;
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
