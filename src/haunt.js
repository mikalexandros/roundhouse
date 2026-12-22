// What the waking roundhouse looks like (src/hazards.js runs it): slate shadows and falling
// slates, runaway handcars with a pump handle working itself, crane hooks on chains, steam
// vents, crates that chomp and hop after you, barrels that waddle, tremors with dust from the
// roof. Draws whatever state the match holds, so host and guest look the same.
(function (RH) {
  'use strict';
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  class HazardView {
    constructor(THREE, scene, kit, arena, world, fx) {
      this.THREE = THREE; this.scene = scene; this.kit = kit; this.arena = arena; this.world = world; this.fx = fx;
      this.M = RH.M;
      this.root = new THREE.Group();
      scene.add(this.root);
      const { flat, glow, mat, box, cyl } = kit;
      this.mats = {
        iron: flat(0x2a2b2e, 0, 0.55, 0.6), rust: mat('metalRust'), wood: mat('plankBrown'), red: flat(0x8a2216, 0, 0.6),
        chain: flat(0x55575a, 0, 0.4, 0.85), slate: flat(0x34383d, 0, 0.7, 0.1), brass: flat(0xb08a3a, 0, 0.35, 0.8),
        lamp: glow(0xfff2c0), eye: glow(0xff3a1a), amber: glow(0xffa020),
      };
      this.soft = fx.soft;
      this.slates = [];
      this.carts = [];
      this.hooks = null;
      this.vents = null;
      this.props = null;
      this.time = 0;
      this.box = box; this.cyl = cyl;
      // The first few falling slates and the first handcar, made while the map loads and kept hidden till they are due.
      for (let i = 0; i < 3; i++) this.slates.push(this.slateMesh());
      if (arena.tracks && arena.tracks.length) this.carts.push(this.cartMesh());
    }

    additive(color, opacity) {
      return new this.THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: this.THREE.AdditiveBlending, depthWrite: false });
    }

    // ---------- pieces ----------
    slateMesh() {
      const THREE = this.THREE, g = new THREE.Group();
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ map: this.soft, color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 40), this.additive(0xff4020, 0));
      ring.rotation.x = -Math.PI / 2;
      const slate = new THREE.Group();
      const plate = new THREE.Mesh(this.box(0.9, 0.05, 0.6), this.mats.slate);
      const chip = new THREE.Mesh(this.box(0.4, 0.05, 0.35), this.mats.slate);
      chip.position.set(0.5, 0.02, 0.2); chip.rotation.y = 0.4;
      slate.add(plate, chip);
      g.add(shadow, ring, slate);
      g.visible = false;
      this.root.add(g);
      return { g, shadow, ring, slate };
    }

    // A railway handcar with nobody on it: the pump handle works up and down by itself.
    cartMesh() {
      const THREE = this.THREE, M = this.M, m = this.mats, g = new THREE.Group();
      const L = RH.CART_HALF * 2 * M, W = RH.CART_WIDE * 2 * M;
      const deck = new THREE.Mesh(this.box(L, 0.08, W * 0.9, 1), m.wood);
      deck.position.y = 0.42;
      g.add(deck);
      for (const z of [-W * 0.42, W * 0.42]) {
        const beam = new THREE.Mesh(this.box(L * 1.02, 0.12, 0.08), m.iron);
        beam.position.set(0, 0.34, z);
        g.add(beam);
      }
      const wheels = [];
      for (const x of [-L * 0.32, L * 0.32]) for (const z of [-W * 0.42, W * 0.42]) {
        const w = new THREE.Group();
        const disc = new THREE.Mesh(this.cyl(0.2, 0.2, 0.06, 14), m.iron);
        disc.rotation.x = Math.PI / 2;
        const spoke = new THREE.Mesh(this.box(0.36, 0.04, 0.07), m.rust);
        w.add(disc, spoke);
        w.position.set(x, 0.2, z);
        g.add(w);
        wheels.push(w);
      }
      // Pump: an A-frame with a seesaw handle.
      for (const z of [-0.12, 0.12]) {
        const leg = new THREE.Mesh(this.box(0.06, 0.62, 0.06), m.iron);
        leg.position.set(0, 0.76, z); leg.rotation.x = z > 0 ? -0.18 : 0.18;
        g.add(leg);
      }
      const pump = new THREE.Group();
      pump.position.set(0, 1.08, 0);
      const bar = new THREE.Mesh(this.box(1.3, 0.06, 0.06), m.iron);
      pump.add(bar);
      for (const x of [-0.65, 0.65]) {
        const grip = new THREE.Mesh(this.cyl(0.03, 0.03, 0.7, 8), m.wood);
        grip.rotation.x = Math.PI / 2; grip.position.x = x;
        pump.add(grip);
      }
      g.add(pump);
      // Headlamp and bell at the front (+x).
      const lampBody = new THREE.Mesh(this.cyl(0.1, 0.12, 0.16, 12), m.iron);
      lampBody.rotation.z = Math.PI / 2; lampBody.position.set(L / 2, 0.6, 0);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 14), m.lamp);
      lens.rotation.y = Math.PI / 2; lens.position.set(L / 2 + 0.085, 0.6, 0);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4, 16, 1, true), this.additive(0xfff0b0, 0.12));
      beam.rotation.z = Math.PI / 2; beam.position.set(L / 2 + 2.1, 0.55, 0);
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 12), m.brass);
      bell.position.set(L * 0.3, 0.78, 0.25);
      g.add(lampBody, lens, beam, bell);
      const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0xfff0b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glare.position.set(L / 2 + 0.12, 0.6, 0); glare.scale.set(0.8, 0.8, 1);
      g.add(glare);
      g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      g.visible = false;
      this.root.add(g);
      return { g, wheels, pump, lens, beam, glare, bell };
    }

    // A crane hook on a chain from a beam; the deck one hangs from a gantry that rides the table.
    hookMesh(h) {
      const THREE = this.THREE, M = this.M, m = this.mats;
      const top = (46 + h.L + 170) * M;
      const base = new THREE.Group();
      base.position.set(h.ax * M, 0, h.ay * M);
      this.root.add(base);
      const gantry = new THREE.Group();
      base.add(gantry);
      // The deck gantry stands on the table; a yard gantry stands just outside the swing.
      const span = h.deck ? 5.4 : (h.span || 120) * 2 * M;
      const beam = new THREE.Mesh(this.box(span, 0.34, 0.26), m.rust);
      beam.position.y = top + 0.2;
      gantry.add(beam);
      {
        for (const x of [-span / 2, span / 2]) {
          const leg = new THREE.Mesh(this.box(0.22, top + 0.2, 0.22), m.rust);
          leg.position.set(x, (top + 0.2) / 2, 0);
          gantry.add(leg);
        }
      }
      const trolley = new THREE.Mesh(this.box(0.5, 0.26, 0.42), m.iron);
      trolley.position.y = top - 0.08;
      gantry.add(trolley);
      // A rotating amber beacon that comes on when the hook is live.
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 6), m.amber);
      beacon.position.set(0, top + 0.45, 0);
      const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0xffa020, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      beaconGlow.position.copy(beacon.position); beaconGlow.scale.set(1.2, 1.2, 1);
      gantry.add(beacon, beaconGlow);
      // Chain: a stack of links stretched along the swing.
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6, 1), m.chain);
      chain.geometry.translate(0, -0.5, 0);
      this.root.add(chain);
      // The weight: a block with a curved hook and a red-and-white striped band.
      const bob = new THREE.Group();
      const block = new THREE.Mesh(this.box(0.42, 0.5, 0.32), m.iron);
      block.position.y = 0.1;
      const stripe = new THREE.Mesh(this.box(0.44, 0.12, 0.34), m.red);
      stripe.position.y = 0.2;
      const sheave = new THREE.Mesh(this.cyl(0.16, 0.16, 0.36, 14), m.rust);
      sheave.rotation.x = Math.PI / 2; sheave.position.y = 0.36;
      const shank = new THREE.Mesh(this.cyl(0.06, 0.06, 0.3, 8), m.iron);
      shank.position.y = -0.28;
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 18, Math.PI * 1.45), m.iron);
      curl.position.set(0.0, -0.58, 0); curl.rotation.z = Math.PI * 0.78;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 8), m.iron);
      tip.position.set(0.2, -0.52, 0); tip.rotation.z = -0.3;
      bob.add(block, stripe, sheave, shank, curl, tip);
      bob.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      this.root.add(bob);
      return { base, gantry, chain, bob, beacon, beaconGlow, top };
    }

    // Steam vents: a warning ring on the floor and a red lamp on the machine.
    ventMesh(v) {
      const THREE = this.THREE, M = this.M;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 56), this.additive(0xff6a20, 0));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(v.x * M, 0.04, v.y * M);
      ring.scale.setScalar(v.r * M);
      const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0xff2a10, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      lamp.position.set(v.x * M, 2.3, v.y * M);
      lamp.scale.set(0.9, 0.9, 1);
      this.root.add(ring, lamp);
      return { ring, lamp };
    }

    // The crates and barrels already in the world: find their meshes and give them eyes.
    adoptProps(game) {
      const THREE = this.THREE, props = this.world.props;
      if (!props) return [];
      const out = [];
      const addEyes = (g, y, fwd, gap) => {
        const pivot = new THREE.Group();
        pivot.position.y = y;
        const eyes = [];
        for (const s of [-1, 1]) {
          const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), this.mats.eye);
          e.scale.set(1, 0.45, 1);
          e.position.set(fwd, 0, s * gap);
          pivot.add(e);
          eyes.push(e);
        }
        pivot.visible = false;
        g.add(pivot);
        return { pivot, eyes };
      };
      this.arena.crates.forEach((o, i) => {
        const g = props.get('c' + Math.round(o.x) + ',' + Math.round(o.y));
        if (!g) return;
        const s = o.w * this.M, h = o.height * this.M;
        const lid = g.children[1];
        out.push(Object.assign({ kind: 'crate', i, g, lid, lidY: lid ? lid.position.y : 0, moved: false }, addEyes(g, h * 0.36, s / 2 + 0.01, s * 0.18)));
      });
      this.arena.barrels.forEach((o, i) => {
        const g = props.get('b' + Math.round(o.x) + ',' + Math.round(o.y));
        if (!g) return;
        out.push(Object.assign({ kind: 'barrel', i, g, moved: false }, addEyes(g, o.height * this.M * 0.72, o.r * this.M + 0.005, 0.07)));
      });
      return out;
    }

    // ---------- every frame ----------
    // Returns true when shadows need redrawing (a prop just woke and stopped casting).
    update(game, dt) {
      const hz = game.hz;
      if (!hz) return false;
      const THREE = this.THREE, M = this.M, fx = this.fx;
      this.time += dt;
      const t = this.time, heat = hz.heat || 0;
      let shadows = false;

      // Tremors: the view shakes, dust sifts down around the players, props rattle.
      const trem = hz.tremor > 0 ? hz.tremorK * Math.min(1, hz.tremor) : 0;
      fx.tremor = trem * 0.55;
      if (trem > 0) {
        for (const p of game.players) {
          if (!p.alive || Math.random() > dt * 26 * trem) continue;
          const x = p.x * M + rnd(-3, 3), z = p.y * M + rnd(-3, 3);
          fx.smoke.add(x, rnd(4.5, 6), z, rnd(-0.1, 0.1), -rnd(0.4, 1.1), rnd(-0.1, 0.1), { color: 0x8a7c66, size: 0.25, end: 0.9, life: rnd(2, 3.2), alpha: 0.32, drag: 0.6, soft: true });
          if (Math.random() < 0.3) fx.sparks.add(x, rnd(4, 5.5), z, 0, -rnd(1, 3), 0, { color: 0x6a5a48, life: rnd(1, 1.6), len: 0.02, gravity: 9.8 });
        }
      }

      // Slates: shadow and red ring grow, the slate drops in the last moment.
      let used = 0;
      for (const s of hz.slates) {
        const v = this.slates[used] || (this.slates[used] = this.slateMesh());
        used++;
        const k = 1 - s.t / s.T, R = RH.SLATE_R * M;
        v.g.visible = true;
        v.g.position.set(s.x * M, 0.035, s.y * M);
        v.shadow.scale.setScalar(R * (0.3 + 0.9 * k));
        v.shadow.material.opacity = 0.25 + 0.5 * k;
        v.ring.scale.setScalar(R);
        v.ring.material.opacity = (0.35 + 0.35 * Math.sin(t * 18)) * Math.min(1, k * 3);
        const fall = clamp(s.t / 0.45, 0, 1);
        v.slate.visible = s.t < 0.45;
        v.slate.position.y = 0.1 + fall * fall * 9;
        v.slate.rotation.set(s.spin + t * 6, s.spin * 2, Math.sin(t * 9 + s.spin) * 0.6);
      }
      for (let i = used; i < this.slates.length; i++) this.slates[i].g.visible = false;

      // Handcars: the lamp blinks and the bell swings while it waits; then it runs.
      used = 0;
      for (const c of hz.carts) {
        const v = this.carts[used] || (this.carts[used] = this.cartMesh());
        used++;
        v.g.visible = true;
        v.g.position.set(c.x * M, 0, c.y * M);
        v.g.rotation.y = -Math.atan2(c.uy, c.ux);
        const go = c.state === 2, sp = go ? c.v / 800 : 0;
        const blink = go ? 1 : Math.sin(t * 16) > 0 ? 1 : 0.2;
        v.glare.material.opacity = blink;
        v.glare.scale.setScalar(0.6 + 0.5 * blink + sp * 0.6);
        v.beam.material.opacity = 0.05 + 0.12 * blink;
        v.bell.rotation.x = go ? Math.sin(t * 20) * 0.5 : Math.sin(t * 26) * 0.7;
        v.spin = (v.spin || 0) + (go ? c.v * M / 0.2 : 0) * dt;
        for (const w of v.wheels) w.rotation.z = -v.spin;
        v.pump.rotation.z = Math.sin((v.spin || 0) * 0.5) * 0.45;
        // A little rattle at speed, and sparks off the rails.
        v.g.position.y = go ? Math.abs(Math.sin(t * 60)) * 0.015 * sp : 0;
        if (go && Math.random() < dt * 30 * sp) {
          const back = -RH.CART_HALF * M * 0.6;
          fx.sparks.add(c.x * M + c.ux * back, 0.08, c.y * M + c.uy * back, -c.ux * rnd(1, 3) + rnd(-1, 1), rnd(0.5, 2), -c.uy * rnd(1, 3) + rnd(-1, 1), { color: 0xffc060, life: rnd(0.2, 0.5), len: 0.04, gravity: 9.8 });
        }
      }
      for (let i = used; i < this.carts.length; i++) this.carts[i].g.visible = false;

      // Hooks: chain from the trolley to the weight, the gantry turns with the deck.
      if (!this.hooks) this.hooks = hz.hooks.map((h) => this.hookMesh(h));
      hz.hooks.forEach((h, i) => {
        const v = this.hooks[i];
        if (!v) return;
        const b = RH.hookBob(h, game.turntable.angle);
        if (h.deck) v.gantry.rotation.y = -game.turntable.angle;
        // A tremor sets them all trembling a bit more.
        const jig = trem * 0.04 * Math.sin(t * 23 + i);
        const top = new THREE.Vector3(h.ax * M, v.top, h.ay * M);
        const end = new THREE.Vector3(b.x * M + jig, b.z * M + 0.45, b.y * M);
        const d = end.clone().sub(top), len = d.length();
        v.chain.position.copy(top);
        v.chain.scale.set(1, len, 1);
        v.chain.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize());
        v.bob.position.set(end.x, end.y - 0.45, end.z);
        v.bob.quaternion.copy(v.chain.quaternion);
        v.bob.rotateY(Math.sin(t * 0.7 + i) * 0.4);
        const live = h.amp > 0.12 && (h.low || 0) > 0.95;
        v.beacon.rotation.y = t * 6;
        v.beaconGlow.material.opacity = live ? (Math.sin(t * 9 + i) > 0 ? 0.9 : 0.15) : 0;
        // Fast swings shed a streak of dust off the weight.
        if (live && Math.abs(b.v) > 200 && Math.random() < dt * 20) fx.smoke.add(end.x, end.y - 0.4, end.z, 0, -0.2, 0, { color: 0x6a6258, size: 0.12, end: 0.4, life: 0.5, alpha: 0.25, soft: true });
      });

      // Vents: warning ring and lamp, then a scalding cloud.
      if (!this.vents) this.vents = hz.vents.map((v) => this.ventMesh(v));
      hz.vents.forEach((s, i) => {
        const v = this.vents[i];
        if (!v) return;
        const warn = s.state === 1, blast = s.state === 2;
        v.ring.material.opacity = warn ? 0.35 + 0.35 * Math.sin(t * 22) : blast ? 0.25 : 0;
        v.lamp.material.opacity = warn ? (Math.sin(t * 22) > 0 ? 1 : 0.2) : blast ? 0.8 : 0;
        const x = s.x * M, z = s.y * M, R = s.r * M;
        if (warn && Math.random() < dt * 25) fx.smoke.add(x + rnd(-0.4, 0.4), rnd(0.6, 1.6), z + rnd(-0.4, 0.4), rnd(-0.3, 0.3), rnd(0.5, 1.2), rnd(-0.3, 0.3), { color: 0xe8ecef, size: 0.15, end: 0.5, life: 0.7, alpha: 0.5, soft: true });
        if (blast) {
          for (let k = 0; k < 6; k++) {
            const a = Math.random() * TAU, sp = rnd(2, 5);
            fx.smoke.add(x + Math.cos(a) * 0.4, rnd(0.3, 1.8), z + Math.sin(a) * 0.4, Math.cos(a) * sp * (R / 2.5), rnd(0.5, 3.5), Math.sin(a) * sp * (R / 2.5), { color: 0xf4f6f8, size: 0.5, end: 2.2, life: rnd(0.6, 1.1), alpha: 0.55, drag: 2.6, gravity: -1.2, soft: true });
          }
          if (Math.random() < dt * 20) fx.glows.add(x, rnd(0.5, 2), z, rnd(-2, 2), rnd(1, 3), rnd(-2, 2), { color: 0xffffff, size: 0.2, end: 0.05, life: 0.4 });
        }
      });

      // Crates chomp and hop; barrels waddle. Both look at whoever they are after.
      if (!this.props) this.props = this.adoptProps(game);
      const awake = heat >= RH.HAZARD_NEED.crate, wad = heat >= RH.HAZARD_NEED.barrel;
      for (const pr of this.props) {
        const o = pr.kind === 'crate' ? game.crates[pr.i] : game.barrels[pr.i];
        if (!o || o.dead) continue;
        const ox = o.x * M, oz = o.y * M;
        const movedNow = Math.abs(pr.g.position.x - ox) > 1e-4 || Math.abs(pr.g.position.z - oz) > 1e-4;
        if (movedNow && !pr.moved) {
          // Once a prop starts moving it stops casting a shadow, so shadows need not redraw every frame.
          pr.moved = true;
          pr.g.traverse((m) => { if (m.isMesh) m.castShadow = false; });
          shadows = true;
        }
        pr.g.position.set(ox, 0, oz);
        let target = null, bd = Infinity;
        for (const p of game.players) { if (!p.alive) continue; const d = Math.hypot(p.x - o.x, p.y - o.y); if (d < bd) { bd = d; target = p; } }
        const look = target && bd < 600;
        if (pr.kind === 'crate') {
          const hopK = o.hopT > 0 ? 1 - o.hopT / RH.HOP_TIME : 0;
          const arc = Math.sin(Math.PI * hopK);
          pr.g.position.y = arc * 0.45;
          pr.g.rotation.set(trem * 0.03 * Math.sin(t * 31 + pr.i), -(o.a || 0), trem * 0.03 * Math.cos(t * 27 + pr.i) + arc * 0.1);
          // The lid opens like a mouth mid-hop and snaps shut on landing.
          if (pr.lid) { pr.lid.position.y = pr.lidY + arc * 0.16; pr.lid.rotation.z = arc * 0.5; }
          pr.pivot.visible = awake;
        } else {
          const step = o.walk ? Math.sin(o.wad || 0) : 0;
          pr.g.position.y = o.walk ? Math.abs(step) * 0.04 : 0;
          pr.g.rotation.set(trem * 0.04 * Math.sin(t * 29 + pr.i), 0, step * 0.22 + trem * 0.04 * Math.cos(t * 33 + pr.i));
          pr.pivot.visible = wad;
        }
        if (pr.pivot.visible && look) {
          // Eyes turn to face their target (in the prop's own frame).
          const yaw = Math.atan2(target.y - o.y, target.x - o.x);
          let rel = -yaw - pr.g.rotation.y;
          // A crate's eyes stay on a face: the face that is turned most towards the target.
          if (pr.kind === 'crate') rel = Math.round(rel / (Math.PI / 2)) * (Math.PI / 2);
          pr.pivot.rotation.y = rel;
          const blinkK = (Math.sin(t * 0.9 + pr.i * 1.7) > 0.985) ? 0.1 : 0.45;
          for (const e of pr.eyes) e.scale.y = blinkK;
        }
      }
      return shadows;
    }
  }

  RH.HazardView = HazardView;
})(globalThis.RH = globalThis.RH || {});
