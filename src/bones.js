// The Skeleton Gun's victims, drawn. A hit hides the fighter and puts a skeleton in its place,
// posed bone for bone from the fighter's own joints. It stands a moment and rattles, falls into
// a heap of loose bones, lies there with its eyes burning, and then the heap pulls itself back
// together from the feet up, bones spiralling into place, the skull hopping on last. Then the
// flesh comes back in a green flash. A Skeleton Gun kill falls into the heap and stays there.
(function (RH) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const ease = (k) => k * k * (3 - 2 * k);
  const backOut = (k) => { const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

  // Timeline, in seconds from the hit (the rise is timed back from the end of p.bone).
  const HIDE = 0.05;      // flesh gone
  const FALL = 0.42;      // the standing skeleton gives way
  const RISE = 0.68;      // the heap starts to stand this long before the end
  const BACK = 0.06;      // the flesh is back this long before the end

  // The pieces. long: a bone from joint a to joint b (or out of a along a frame axis for hands);
  // frame: a shaped piece on a joint, turned by one of the skeleton's frames.
  // order: when it rejoins the body on the rise (feet first, skull last).
  const PIECES = [
    { n: 'footL', kind: 'long', a: 'ankleL', b: 'toeL', len: 8, r: 0.9, shape: 'foot', order: 0 },
    { n: 'footR', kind: 'long', a: 'ankleR', b: 'toeR', len: 8, r: 0.9, shape: 'foot', order: 0.3 },
    { n: 'shinL', kind: 'long', a: 'kneeL', b: 'ankleL', len: 16, r: 1.0, order: 1 },
    { n: 'shinR', kind: 'long', a: 'kneeR', b: 'ankleR', len: 16, r: 1.0, order: 1.3 },
    { n: 'thighL', kind: 'long', a: 'hipL', b: 'kneeL', len: 18, r: 1.25, order: 2 },
    { n: 'thighR', kind: 'long', a: 'hipR', b: 'kneeR', len: 18, r: 1.25, order: 2.3 },
    { n: 'pelvis', kind: 'frame', a: 'pelvis', f: 'pelvisF', shape: 'pelvis', order: 3.2 },
    { n: 'lumbar', kind: 'long', a: 'pelvis', b: 'chest', len: 12, r: 1.3, shape: 'spine', order: 4 },
    { n: 'ribs', kind: 'frame', a: 'chest', f: 'torsoF', shape: 'ribs', order: 5 },
    { n: 'neck', kind: 'long', a: 'chest', b: 'neck', len: 9, r: 1.0, shape: 'spine', order: 5.6 },
    { n: 'clavL', kind: 'long', a: 'clavL', b: 'shoulderL', len: 7, r: 0.6, order: 6 },
    { n: 'clavR', kind: 'long', a: 'clavR', b: 'shoulderR', len: 7, r: 0.6, order: 6.2 },
    { n: 'armL', kind: 'long', a: 'shoulderL', b: 'elbowL', len: 12.4, r: 0.95, order: 6.6 },
    { n: 'armR', kind: 'long', a: 'shoulderR', b: 'elbowR', len: 12.4, r: 0.95, order: 6.8 },
    { n: 'foreL', kind: 'long', a: 'elbowL', b: 'wristL', len: 10.8, r: 0.75, shape: 'pair', order: 7.2 },
    { n: 'foreR', kind: 'long', a: 'elbowR', b: 'wristR', len: 10.8, r: 0.75, shape: 'pair', order: 7.4 },
    { n: 'handL', kind: 'long', a: 'wristL', f: 'handLF', len: 5.5, r: 0.5, shape: 'hand', order: 7.8 },
    { n: 'handR', kind: 'long', a: 'wristR', f: 'handRF', len: 5.5, r: 0.5, shape: 'hand', order: 8 },
    { n: 'skull', kind: 'frame', a: 'head', f: 'headF', shape: 'skull', order: 9.4 },
  ];
  // Where each piece comes to rest above the floor (sim units), so the heap does not sink in.
  const REST_UP = { skull: 4.6, ribs: 3.2, pelvis: 2.6 };

  class BoneView {
    constructor(THREE, scene, kit, fx) {
      this.THREE = THREE;
      this.scene = scene;
      this.kit = kit;
      this.fx = fx;
      this.geos = null;
      this.figs = [null, null];
      // Scratch.
      this.v0 = new THREE.Vector3(); this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3();
      this.q0 = new THREE.Quaternion(); this.q1 = new THREE.Quaternion();
      this.m4 = new THREE.Matrix4();
      this.UP = new THREE.Vector3(0, 1, 0);
      this.tA = new THREE.Vector3(); this.tB = new THREE.Vector3(); this.tC = new THREE.Vector3();
      this.tp = new THREE.Vector3();
      this.eul = new THREE.Euler();
    }

    // ---------- geometry, shared by both figures ----------

    shapes() {
      if (this.geos) return this.geos;
      const THREE = this.THREE, M = RH.M;
      const out = {};
      // Several primitives baked into one geometry each, so a piece is a single mesh.
      const bake = (list) => {
        const gs = list.map(([geo, x, y, z, rx, ry, rz, sx, sy, sz]) => {
          const g = geo.index ? geo.toNonIndexed() : geo;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x || 0, y || 0, z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(sx || 1, sy || 1, sz || 1));
          g.applyMatrix4(m);
          return g;
        });
        return merge(THREE, gs);
      };
      // A long bone of nominal length L (sim units) centred on the origin along +y, with
      // a knuckle at each end. r is its thickness.
      const long = (L, r) => {
        const l = L * M, rr = r * M;
        return bake([
          [new THREE.CylinderGeometry(rr * 0.8, rr * 0.8, l * 0.86, 8)],
          [new THREE.SphereGeometry(rr * 1.35, 8, 6), -rr * 0.6, l / 2 - rr * 0.6, 0],
          [new THREE.SphereGeometry(rr * 1.35, 8, 6), rr * 0.6, l / 2 - rr * 0.6, 0],
          [new THREE.SphereGeometry(rr * 1.4, 8, 6), -rr * 0.5, -l / 2 + rr * 0.6, 0],
          [new THREE.SphereGeometry(rr * 1.4, 8, 6), rr * 0.5, -l / 2 + rr * 0.6, 0],
        ]);
      };
      // A column of vertebrae with spiky backs.
      const spine = (L, r) => {
        const l = L * M, rr = r * M, n = Math.max(3, Math.round(L / 2.2)), list = [];
        for (let i = 0; i < n; i++) {
          const y = -l / 2 + (i + 0.5) * (l / n);
          list.push([new THREE.CylinderGeometry(rr * 1.1, rr * 1.2, (l / n) * 0.62, 8), 0, y, 0]);
          list.push([new THREE.ConeGeometry(rr * 0.5, rr * 2.4, 4), -rr * 1.6, y, 0, 0, 0, Math.PI / 2 + 0.35]);
          for (const s of [-1, 1]) list.push([new THREE.ConeGeometry(rr * 0.35, rr * 2, 4), 0, y, s * rr * 1.3, s * Math.PI / 2]);
        }
        return bake(list);
      };
      // Forearm: radius and ulna side by side.
      const pair = (L, r) => {
        const l = L * M, rr = r * M;
        return bake([
          [new THREE.CylinderGeometry(rr * 0.6, rr * 0.75, l * 0.9, 7), 0, 0, -rr * 0.8],
          [new THREE.CylinderGeometry(rr * 0.7, rr * 0.55, l * 0.9, 7), 0, 0, rr * 0.8],
          [new THREE.SphereGeometry(rr * 1.4, 8, 6), 0, l / 2 - rr * 0.4, 0],
          [new THREE.SphereGeometry(rr * 1.2, 8, 6), 0, -l / 2 + rr * 0.4, 0],
        ]);
      };
      // Hand and foot: a fan of thin bones out of a knot of small ones.
      const fan = (L, r, spread, knuckles) => {
        const l = L * M, rr = r * M, list = [[new THREE.SphereGeometry(rr * 1.8, 8, 6), 0, -l / 2 + rr, 0, 0, 0, 0, 1, 0.8, 1.2]];
        for (let i = 0; i < 5; i++) {
          const a = (i - 2) * spread, len = l * (i === 0 ? 0.6 : 0.9 - Math.abs(i - 2.5) * 0.05);
          list.push([new THREE.CylinderGeometry(rr * 0.42, rr * 0.55, len, 5), Math.sin(a) * len * 0.5, -l / 2 + len * 0.5 + rr, Math.sin(a) * len * 0.5 * 0.4, 0, 0, -a]);
          for (let k = 1; k <= knuckles; k++) list.push([new THREE.SphereGeometry(rr * 0.6, 6, 4), Math.sin(a) * len * (k / knuckles), -l / 2 + len * (k / knuckles) + rr, Math.sin(a) * len * 0.4 * (k / knuckles)]);
        }
        // Built knot-down; the piece runs from its tip (-y) to its joint (+y), so turn it over.
        const g = bake(list);
        g.rotateZ(Math.PI);
        return g;
      };
      // Ribcage, built round the chest joint: x forward, y up, z to the right.
      const ribs = () => {
        const list = [];
        const gap = 0.55;
        for (let i = 0; i < 6; i++) {
          const y = (3.6 - i * 2.2) * M, w = (7.2 + Math.sin((i / 5) * Math.PI) * 1.6) * M, d = (4.6 + Math.sin((i / 5) * Math.PI) * 0.8) * M;
          const g = new THREE.TorusGeometry(1, 0.075, 5, 22, TAU - gap);
          g.rotateX(Math.PI / 2);
          g.rotateY(Math.PI - gap / 2);
          list.push([g, -0.6 * M, y, 0, 0, 0, -0.22, d, 1, w]);
        }
        // Sternum and the spine behind it.
        list.push([new THREE.BoxGeometry(0.9 * M, 9 * M, 1.4 * M), 3.9 * M, -0.8 * M, 0, 0, 0, -0.12]);
        for (let i = 0; i < 7; i++) list.push([new THREE.CylinderGeometry(1.2 * M, 1.3 * M, 1.3 * M, 8), -5 * M, (4.2 - i * 2) * M, 0]);
        // Shoulder blades.
        for (const s of [-1, 1]) list.push([new THREE.SphereGeometry(3 * M, 8, 6), -4.6 * M, 3 * M, s * 4.6 * M, 0, s * 0.4, 0, 0.25, 1, 0.8]);
        return bake(list);
      };
      // Pelvis: two flared wings, the sacrum, and the ring.
      const pelvis = () => {
        const list = [];
        for (const s of [-1, 1]) {
          list.push([new THREE.SphereGeometry(4.2 * M, 10, 8), -0.6 * M, 1.4 * M, s * 4 * M, 0, s * 0.5, s * 0.3, 0.5, 0.85, 0.32]);
          list.push([new THREE.SphereGeometry(1.5 * M, 8, 6), 0, -1.8 * M, s * 4.4 * M]);
        }
        const ring = new THREE.TorusGeometry(3.6 * M, 0.7 * M, 6, 18);
        list.push([ring, 0.8 * M, -1.5 * M, 0, Math.PI / 2 - 0.4, 0, 0, 1, 1, 1.15]);
        list.push([new THREE.ConeGeometry(2 * M, 5 * M, 6), -2.6 * M, -0.5 * M, 0, 0, 0, Math.PI]);
        return bake(list);
      };
      // Skull: the cranium, cheekbones and teeth. The jaw is its own mesh so it can chatter.
      // The sockets and nose are dark inlays; the eyes inside them glow.
      const skull = () => bake([
        [new THREE.SphereGeometry(5.6 * M, 18, 14), -1.2 * M, 1.6 * M, 0, 0, 0, 0, 1.05, 1.0, 0.92],
        [new THREE.SphereGeometry(3.2 * M, 12, 10), 3 * M, -2.2 * M, 0, 0, 0, 0, 0.9, 0.95, 1.15],
        [new THREE.SphereGeometry(1.4 * M, 8, 6), 3.4 * M, -1.6 * M, -3.2 * M],
        [new THREE.SphereGeometry(1.4 * M, 8, 6), 3.4 * M, -1.6 * M, 3.2 * M],
        ...[-1.5, -0.5, 0.5, 1.5].map((z) => [new THREE.BoxGeometry(0.9 * M, 1.3 * M, 0.85 * M), 5.4 * M - Math.abs(z) * 0.25 * M, -3.6 * M, z * 0.95 * M]),
      ]);
      const jaw = () => bake([
        [new THREE.TorusGeometry(3.2 * M, 0.85 * M, 6, 14, Math.PI), 2 * M, 0, 0, Math.PI / 2, 0, -Math.PI / 2, 1.05, 1, 1],
        [new THREE.BoxGeometry(2 * M, 1.2 * M, 3.4 * M), 4.4 * M, 0, 0],
        ...[-1.5, -0.5, 0.5, 1.5].map((z) => [new THREE.BoxGeometry(0.8 * M, 1.1 * M, 0.8 * M), 4.9 * M - Math.abs(z) * 0.25 * M, 1 * M, z * 0.95 * M]),
      ]);
      const holes = () => bake([
        [new THREE.SphereGeometry(1.55 * M, 10, 8), 4.4 * M, 0.2 * M, -1.9 * M, 0, 0, 0, 0.55, 1, 1],
        [new THREE.SphereGeometry(1.55 * M, 10, 8), 4.4 * M, 0.2 * M, 1.9 * M, 0, 0, 0, 0.55, 1, 1],
        [new THREE.ConeGeometry(0.75 * M, 1.6 * M, 3), 5.5 * M, -1.5 * M, 0, 0, 0, Math.PI, 0.5, 1, 1],
      ]);
      for (const p of PIECES) {
        if (p.kind !== 'long') continue;
        out[p.n] = p.shape === 'spine' ? spine(p.len, p.r) : p.shape === 'pair' ? pair(p.len, p.r)
          : p.shape === 'foot' ? fan(p.len, p.r * 1.3, 0.12, 2) : p.shape === 'hand' ? fan(p.len, p.r * 1.2, 0.22, 3) : long(p.len, p.r);
      }
      out.ribs = ribs(); out.pelvis = pelvis(); out.skull = skull(); out.jaw = jaw(); out.holes = holes();
      out.eye = new THREE.SphereGeometry(0.75 * M, 8, 6);
      return (this.geos = out);
    }

    // ---------- one figure per fighter ----------

    figure(id) {
      if (this.figs[id]) return this.figs[id];
      const THREE = this.THREE, G = this.shapes(), M = RH.M;
      const root = new THREE.Group();
      root.visible = false;
      this.scene.add(root);
      const tex = this.kit.texture(RH.loot.boneMap(), true);
      const bone = new THREE.MeshStandardMaterial({ map: tex, color: 0xf2ead6, roughness: 0.7, metalness: 0.02, emissive: 0x2aff48, emissiveIntensity: 0 });
      const dark = new THREE.MeshBasicMaterial({ color: 0x050403 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x9cff6a });
      const pieces = PIECES.map((def) => {
        const o = new THREE.Group();
        const mesh = new THREE.Mesh(G[def.n], bone);
        o.add(mesh);
        root.add(o);
        return { def, o, mesh, pos: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), spin: new THREE.Vector3(), from: new THREE.Vector3(), fromQ: new THREE.Quaternion(), rest: new THREE.Quaternion(), len: 1, down: false, delay: 0 };
      });
      const sk = pieces.find((p) => p.def.n === 'skull');
      sk.o.add(new THREE.Mesh(G.holes, dark));
      const jaw = new THREE.Group();
      jaw.position.set(-0.6 * M, -3.2 * M, 0);
      const jm = new THREE.Mesh(G.jaw, bone);
      jm.position.set(0.6 * M, -0.8 * M, 0);
      jaw.add(jm);
      sk.o.add(jaw);
      const eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(G.eye, eyeMat); e.position.set(4.75 * M, 0.2 * M, s * 1.9 * M); sk.o.add(e); return e; });
      const fig = { root, pieces, bone, eyeMat, jaw, eyes, on: false, t: 0, L: 1.75, die: false, phase: 'off', cx: 0, cy: 0, floor: 0, flashed: false, landed: 0, frozen: null };
      this.figs[id] = fig;
      return fig;
    }

    // A Skeleton Gun hit (die: the hit killed). rec: the fighter's joints this moment.
    start(id, rec, L, die, dx, dy) {
      const fig = this.figure(id);
      fig.on = true; fig.t = 0; fig.L = L || 1.75; fig.die = !!die; fig.phase = 'stand';
      fig.flashed = false; fig.back = false; fig.landed = 0;
      fig.dx = dx || 0; fig.dy = dy || 0;
      // A killed fighter's body goes to the ragdoll, so the standing skeleton keeps this pose.
      fig.frozen = die ? copyRec(rec) : null;
      for (const p of fig.pieces) { p.down = false; p.o.visible = true; }
      fig.root.visible = true;
      fig.sink = 0;
    }

    // Whether the fighter's own body should be hidden this frame.
    hides(id) {
      const f = this.figs[id];
      return !!(f && f.on && f.t >= HIDE && !f.back);
    }

    // Per eye: your own skeleton shows only while the camera is out of your head.
    show(id, yes) {
      const f = this.figs[id];
      if (f) f.root.visible = f.on && !f.back && yes;
    }

    clear() {
      for (const f of this.figs) if (f) { f.on = false; f.root.visible = false; }
    }

    update(game, fighters, dt) {
      for (let id = 0; id < 2; id++) {
        const f = this.figs[id];
        if (!f || !f.on) continue;
        const p = game.players[id];
        // Kept in step with the sim's clock where there is one (the host's word, online).
        if (!f.die && p.boneLen > 0 && p.bone > 0) f.t = Math.max(f.t, p.boneLen - p.bone);
        else f.t += dt;
        if (!f.die && (!p.alive || (p.bone <= 0 && f.t > HIDE + 0.2 && f.t < f.L - 0.25))) { this.end(f); continue; }
        if (f.die && p.alive && f.t > 0.5) { this.end(f); continue; }
        this.step(f, p, fighters[id], game, dt);
      }
    }

    end(f) {
      f.on = false; f.root.visible = false; f.phase = 'off';
    }

    // Pose of piece P from the joints in rec into pos/q (three.js space); returns the length scale.
    target(P, rec, pos, q) {
      const M = RH.M, d = P.def, v = this.tA, m = this.m4;
      if (d.kind === 'long') {
        const a = rec[d.a];
        let bx, by, bz;
        if (d.b) { const b = rec[d.b]; bx = b[0]; by = b[1]; bz = b[2]; }
        else { const F = rec[d.f][1]; bx = a[0] + F[0] * d.len; by = a[1] + F[1] * d.len; bz = a[2] + F[2] * d.len; }
        pos.set((a[0] + bx) * 0.5 * M, (a[2] + bz) * 0.5 * M, (a[1] + by) * 0.5 * M);
        // The bone runs from b (bottom, -y) to a (top, +y): long bones point up the body.
        v.set(a[0] - bx, a[2] - bz, a[1] - by);
        const l = v.length() || 1;
        q.setFromUnitVectors(this.UP, v.multiplyScalar(1 / l));
        return clamp(l / d.len, 0.6, 1.5);
      }
      const j = rec[d.a], F = rec[d.f];
      pos.set(j[0] * M, j[2] * M, j[1] * M);
      m.makeBasis(v.set(F[0][0], F[0][2], F[0][1]), this.tB.set(F[2][0], F[2][2], F[2][1]), this.tC.set(F[1][0], F[1][2], F[1][1]));
      q.setFromRotationMatrix(m);
      return 1;
    }

    step(f, p, fighter, game, dt) {
      const THREE = this.THREE, M = RH.M, t = f.t, L = f.L;
      const rec = f.frozen || fighter.rec;
      const floorU = Math.max(0, game.floorBelow(p.x, p.y));
      const floor = floorU * M;
      const riseAt = L - RISE;
      const time = game.time;
      // The flash as the flesh goes: the bones glow green and fade to ivory.
      const glow = t < 0.35 ? 1 - t / 0.35 : 0;
      if (!f.flashed) {
        f.flashed = true;
        const c = rec.chest;
        this.fx.light(c[0] * M, c[2] * M, c[1] * M, 0x5cff6a, 40, 0.35);
        for (let i = 0; i < 40; i++) {
          const j = rec[RH.skeleton.JOINTS[i % 20]];
          this.fx.glows.add(j[0] * M, j[2] * M, j[1] * M, (Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3, { color: i % 3 ? 0x6aff58 : 0xe8ffd8, size: 0.09, end: 0.01, life: 0.5 });
        }
      }

      if (t < FALL) {
        // Standing: on the fighter's joints, every bone shivering on its own beat.
        f.phase = 'stand';
        const shake = (1 - t / FALL) * 0.6 + 0.4;
        for (const P of f.pieces) {
          const s = this.target(P, rec, P.pos, P.q);
          const j = (P.def.order + 1) * 1.7;
          P.pos.x += Math.sin(time * 61 + j) * 0.006 * shake;
          P.pos.y += Math.abs(Math.sin(time * 47 + j * 1.3)) * 0.006 * shake;
          P.pos.z += Math.cos(time * 57 + j) * 0.006 * shake;
          this.place(P, s);
        }
        // Knees start to go just before it drops.
        const sag = seg(t, FALL - 0.12, FALL);
        for (const P of f.pieces) P.o.position.y -= sag * sag * 0.08 * (P.def.order + 1) / 10;
      } else if (t < riseAt || f.die) {
        // Collapse: let go of everything at once and let it fall into a heap.
        if (f.phase !== 'fall') {
          f.phase = 'fall';
          const c = rec.pelvis;
          f.cx = c[0] * M; f.cy = c[1] * M;
          for (const P of f.pieces) {
            P.pos.copy(P.o.position); P.q.copy(P.o.quaternion);
            P.len = P.o.scale.y;
            // Mostly straight down, a little outward from the middle, and a push along the shot.
            const ox = P.pos.x - f.cx, oz = P.pos.z - f.cy;
            P.vel.set(ox * 2.2 + (Math.random() - 0.5) * 0.9 + f.dx * 0.6, Math.random() * 0.6, oz * 2.2 + (Math.random() - 0.5) * 0.9 + f.dy * 0.6);
            P.spin.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10);
            P.down = false; P.bounces = 0;
            // The skull lags a hair, so it drops on top of the heap.
            P.delay = P.def.n === 'skull' ? 0.07 : P.def.n === 'ribs' ? 0.03 : 0;
            // How it lies once settled: its own heading, tipped flat.
            const yaw = Math.atan2(-(2 * (P.q.x * P.q.z + P.q.w * P.q.y)), 1 - 2 * (P.q.y * P.q.y + P.q.z * P.q.z)) || 0;
            const e = new THREE.Euler();
            if (P.def.kind === 'long') e.set(Math.PI / 2 + (Math.random() - 0.5) * 0.3, Math.random() * TAU, 0, 'YXZ');
            else if (P.def.n === 'skull') e.set((Math.random() - 0.5) * 0.5, yaw + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.7 + 0.3, 'YXZ');
            else e.set(0, yaw, P.def.n === 'ribs' ? Math.PI / 2 - 0.2 : 0.4, 'YXZ');
            P.rest.setFromEuler(e);
          }
          f.landed = 0;
        }
        const g = 9.8 * 1.5;
        for (const P of f.pieces) {
          if (P.delay > 0) { P.delay -= dt; continue; }
          // A dead heap slowly sinks into the floor after a while.
          const restY = floor + ((REST_UP[P.def.n] || P.def.r * 1.3 || 1) * M) - (f.die ? Math.max(0, t - 2.6) * 0.05 : 0);
          if (!P.down) {
            P.vel.y -= g * dt;
            P.pos.addScaledVector(P.vel, dt);
            this.q0.setFromEuler(this.eul.set(P.spin.x * dt, P.spin.y * dt, P.spin.z * dt, 'XYZ'));
            P.q.multiply(this.q0);
            if (P.pos.y <= restY) {
              P.pos.y = restY;
              P.bounces++;
              if (Math.abs(P.vel.y) > 0.9 && P.bounces < 3) {
                // A bounce and a clack.
                P.vel.y *= -0.28; P.vel.x *= 0.55; P.vel.z *= 0.55; P.spin.multiplyScalar(0.5);
                if (Math.random() < 0.5) this.fx.glows.add(P.pos.x, P.pos.y, P.pos.z, 0, 0.3, 0, { color: 0xd8ffc8, size: 0.05, end: 0.005, life: 0.2 });
              } else { P.down = true; f.landed++; }
              if ((P.def.n === 'skull' || P.def.n === 'ribs') && P.bounces === 1) {
                for (let i = 0; i < 5; i++) this.fx.smoke.add(P.pos.x, P.pos.y, P.pos.z, (Math.random() - 0.5) * 0.8, Math.random() * 0.3, (Math.random() - 0.5) * 0.8, { color: 0x9a9080, size: 0.12, end: 0.45, life: 0.8, alpha: 0.3, drag: 2 });
              }
            }
          } else {
            // Rolling to rest: slide to a stop and lie flat.
            P.vel.multiplyScalar(Math.exp(-dt * 7));
            P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
            P.pos.y = restY;
            P.q.slerp(P.rest, 1 - Math.exp(-dt * 12));
          }
          this.place(P, P.len);
        }
        // In the heap, before it stands: the bones twitch, and twitch harder as the time comes.
        if (!f.die && t > FALL + 0.45) {
          const urge = seg(t, FALL + 0.45, riseAt);
          for (const P of f.pieces) {
            if (!P.down) continue;
            const j = P.def.order * 2.3;
            if (Math.sin(time * 13 + j) > 0.75 - urge * 0.6) P.o.position.y += Math.abs(Math.sin(time * 40 + j)) * 0.012 * urge;
          }
        }
      } else {
        // The rise: each bone in turn lifts off the heap, spirals in round the body and clicks
        // into its place, the feet first and the skull last with a little hop.
        if (f.phase !== 'rise') {
          f.phase = 'rise';
          for (const P of f.pieces) { P.from.copy(P.o.position); P.fromQ.copy(P.o.quaternion); }
          const c = rec.pelvis;
          f.cx = c[0] * M; f.cy = c[1] * M;
          this.fx.light(f.cx, floor + 0.3, f.cy, 0x48ff60, 30, 0.6);
        }
        const tr = t - riseAt;
        for (const P of f.pieces) {
          const tp = this.tp;
          const s = this.target(P, rec, tp, this.q1);
          const start = P.def.order * 0.034, k = seg(tr, start, start + 0.27);
          const e = P.def.n === 'skull' ? backOut(k) : ease(k);
          // Spiral: the offset from the body's middle turns round the vertical as it rises.
          const turn = (1 - ease(k)) * 2.2;
          const fx = P.from.x - f.cx, fz = P.from.z - f.cy;
          const c = Math.cos(turn), sn = Math.sin(turn);
          const sx = f.cx + fx * c - fz * sn, sz = f.cy + fx * sn + fz * c;
          P.o.position.set(sx + (tp.x - sx) * e, P.from.y + (tp.y - P.from.y) * e + Math.sin(Math.PI * k) * (P.def.n === 'skull' ? 0.35 : 0.12), sz + (tp.z - sz) * e);
          P.o.quaternion.copy(P.fromQ).slerp(this.q1, Math.min(1, e));
          P.o.scale.set(1, P.len + (s - P.len) * k, 1);
          // A spark where each bone clicks home.
          if (k >= 1 && !P.home) {
            P.home = true;
            this.fx.glows.add(tp.x, tp.y, tp.z, 0, 0.2, 0, { color: 0x9cff7a, size: 0.07, end: 0.01, life: 0.25 });
          }
          if (k < 1) P.home = false;
          // Streaks of green behind bones in flight.
          if (k > 0 && k < 1 && Math.random() < dt * 25) this.fx.glows.add(P.o.position.x, P.o.position.y, P.o.position.z, 0, 0.1, 0, { color: 0x48ff60, size: 0.05, end: 0.005, life: 0.3 });
        }
        // The flesh comes back: a ring of light climbs the body and the skeleton is gone.
        if (t >= L - BACK && !f.back) {
          f.back = true;
          f.root.visible = false;
          const c = rec.chest;
          this.fx.light(c[0] * M, c[2] * M, c[1] * M, 0x9cff7a, 46, 0.3);
          for (let i = 0; i < 28; i++) {
            const a = (i / 28) * TAU, h = (i % 7) / 7;
            this.fx.glows.add(f.cx + Math.cos(a) * 0.35, floor + h * 1.7, f.cy + Math.sin(a) * 0.35, -Math.cos(a) * 0.6, 1.2, -Math.sin(a) * 0.6, { color: i % 2 ? 0x9cff7a : 0xffffff, size: 0.08, end: 0.01, life: 0.45 });
          }
        }
        if (t >= L) this.end(f);
      }

      // The skull: jaw chatters standing and rising, hangs open in the heap; the eyes burn.
      const jawOpen = f.phase === 'stand' ? 0.15 + Math.abs(Math.sin(time * 34)) * 0.4
        : f.phase === 'rise' ? 0.1 + Math.abs(Math.sin(time * 26)) * 0.5
          : f.die ? 0.5 : 0.35 + Math.sin(time * 3) * 0.05;
      f.jaw.rotation.z = -jawOpen;
      const burn = f.die && f.phase === 'fall' ? Math.max(0, 1 - Math.max(0, t - 0.9) * 0.5) : f.phase === 'rise' ? 1.3 : 0.8 + Math.sin(time * 19) * 0.15;
      f.eyeMat.color.setRGB(0.55 * burn, burn, 0.4 * burn);
      for (const e of f.eyes) e.scale.setScalar(0.6 + burn * 0.5);
      f.bone.emissiveIntensity = glow * 1.6 + (f.phase === 'rise' ? 0.25 : 0);
    }

    place(P, s) {
      P.o.position.copy(P.pos);
      P.o.quaternion.copy(P.q);
      P.o.scale.set(1, s, 1);
    }
  }

  function copyRec(rec) {
    const o = {};
    for (const k in rec) {
      const v = rec[k];
      if (Array.isArray(v) && Array.isArray(v[0])) o[k] = v.map((a) => a.slice());
      else if (v && v.length === 3 && typeof v[0] === 'number') o[k] = Array.from(v);
    }
    return o;
  }

  // Merges non-indexed geometries (position, normal, uv) into one, for builds without the
  // three.js addon.
  function merge(THREE, gs) {
    let n = 0;
    for (const g of gs) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of gs) {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      o += c;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    return out;
  }

  RH.BoneView = BoneView;
})(globalThis.RH = globalThis.RH || {});
