// The Leader brought to life (the sim is src/leader.js): poses the articulated statue that
// src/basemap.js builds (a body that rolls from step to step on springs, heel-to-toe feet, weight
// through every landing, two-bone legs that plant on the sim's footfalls, a coat that swings with
// them, a waist that twists and bends, arms that reach, throw and point, a head that tracks its
// prey and eyes that burn), plus everything around him: dust and cracks under every step, the
// red warning rings, thrown jets and tanks tumbling through the air and burning where they land,
// bombs, the beam from his eyes, the roar's shockwave. Then his sounds and the HUD's banners.
(function (RH) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const rnd = (a, b) => a + Math.random() * (b - a);
  // Smooth wobble in -1..1 (a tremor that shakes without popping from frame to frame).
  const wob = (t, s) => (Math.sin(t * 31.7 + s) * 0.5 + Math.sin(t * 19.3 + 2 * s) * 0.3 + Math.sin(t * 47.9 + 3 * s) * 0.2);

  // Thrown things that burst and are gone, rather than lie there as a wreck.
  const SMALL = { bomb: 1 };

  class LeaderView {
    constructor(THREE, scene, kit, fx, arena, world) {
      this.THREE = THREE; this.scene = scene; this.kit = kit; this.fx = fx; this.arena = arena; this.world = world;
      const rig = (this.rig = world.leaderRig);
      world.watch = null;
      this.time = 0;
      this.x = rig.x; this.z = rig.z; this.h = rig.plinth; this.yaw = 0;
      // Where the statue is drawn: the body follows the sim's midpoint between the feet on a soft
      // spring (the feet stay where the sim plants them), so he rolls from step to step instead of
      // lurching and stopping on each one.
      this.rx = this.x; this.rz = this.z; this.rh = this.h; this.rv = [0, 0, 0]; this.ryaw = 0; this.ryv = 0;
      this.footH = [0, 0]; this.footA = [0, 0]; this.footAV = [0, 0];
      this.feet = [new THREE.Vector3(), new THREE.Vector3()];
      // Current pose, eased toward each frame's target.
      const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
      this.Q = Q;
      this.pose = {
        tw: 0, tb: 0.03, tl: 0, crouch: 0, imp: 0, px: 0, puff: 0, hy: 0, hx: 0.12, hyo: 0, hxo: 0, hr: 0, re: 0, le: -1.4, rw: 0, lw: 0, rf: 0, lf: 1, sab: 0, eye: 1, v: {},
        rq: Q(-1.5, 0, -0.12), lq: Q(-0.15, 0, 0.35), rv: new THREE.Vector3(), lv: new THREE.Vector3(),
      };
      this.twD = 0;
      // The view's own dice for his idle life (never the same twice; nothing here touches the match).
      this.amb = { br: rnd(0, TAU), brP: rnd(4.5, 6.5), wt: 0, wts: 0, wtAt: rnd(2, 6), sacAt: rnd(0.5, 2), sy: 0, sx: 0, puffAt: rnd(5, 12), puffT: -1, twAt: rnd(2, 5), twT: -1, twN: 1, rumAt: rnd(6, 16), rumT: -1, crAt: rnd(1, 3) };
      this.flapPh = [0, 1, 2, 3].map(() => [rnd(0, TAU), rnd(0, TAU), rnd(0.7, 1.3)]);
      this.fid = null; this.fidAt = rnd(2, 5); this.flapK = 1;
      this.chest = rig.chest || rig.torso.children.find((c) => c.isMesh) || null;
      this.chestZ = rig.chest ? 1 : 0.64;
      this.tmpQ = new THREE.Quaternion(); this.tmpV = new THREE.Vector3(); this.tmpM = new THREE.Matrix4();
      this.down = new THREE.Vector3(0, -1, 0);

      const soft = kit.texture(RH.art.puff(false));
      this.glows = RH.fxParticles(THREE, 1800, true, soft);
      this.smoke = RH.fxParticles(THREE, 3200, false, kit.texture(RH.art.smoke()), scene.userData.smokeLight || 1);
      this.sparks = RH.fxStreaks(THREE, 500);
      scene.add(this.smoke.points, this.glows.points, this.sparks.lines);

      this.rings = [];      // warning markers on the ground
      this.quakes = [];     // fourth wave: shockwave fronts racing over the ground
      this.fissures = [];   // fourth wave: lines of eruptions
      this.flying = new Map(); // thrown things in the air, by id
      this.wrecks = [];     // thrown machines burning where they fell
      this.carried = null;  // what is in his hand
      this.shakeK = 0;

      // The beam: a hot core and a wide glow from each eye to the ground, and a burning spot.
      const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
      const cyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
      cyl.translate(0, 0.5, 0);
      this.beams = [0, 1].map(() => {
        const g = new THREE.Group();
        const core = new THREE.Mesh(cyl, new THREE.MeshBasicMaterial(Object.assign({ color: new THREE.Color(4, 1.2, 0.8) }, add)));
        core.scale.set(0.18, 1, 0.18);
        const glow = new THREE.Mesh(cyl, new THREE.MeshBasicMaterial(Object.assign({ color: 0xff1808, opacity: 0.35 }, add)));
        glow.scale.set(0.7, 1, 0.7);
        g.add(core, glow);
        g.visible = false;
        scene.add(g);
        return g;
      });
      this.spot = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial(Object.assign({ color: 0xff3010, opacity: 0.8 }, add)));
      this.spot.rotation.x = -Math.PI / 2;
      this.spot.visible = false;
      scene.add(this.spot);
      this.beamT = 0;
      this.ringGeo = new THREE.RingGeometry(0.9, 1, 64);
      this.discGeo = new THREE.CircleGeometry(1, 64);
    }

    // A new match: back up on the plinth (a match played without him leaves him standing there),
    // and nothing left over on the ground from the last one.
    home() {
      const rig = this.rig;
      this.x = this.rx = rig.x; this.z = this.rz = rig.z; this.h = this.rh = rig.plinth; this.yaw = this.ryaw = 0; this.ryv = 0;
      this.rv[0] = this.rv[1] = this.rv[2] = 0;
      for (const q of this.quakes) { this.scene.remove(q.g); q.mats.forEach((m) => m.dispose()); }
      for (const f of this.fissures) { this.scene.remove(f.g); f.warn.material.dispose(); f.crack.material.dispose(); }
      this.quakes.length = 0; this.fissures.length = 0;
      if (this.showHome) this.showHome();
    }

    pointScale(s) {
      this.glows.material.uniforms.scale.value = s;
      this.smoke.material.uniforms.scale.value = s;
    }

    // ---- warning markers ----
    ring(x, z, r, life, kind, a, half) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      const color = kind === 'stomp' ? 0xff2a10 : kind === 'swipe' ? 0xff6a10 : 0xff2a10;
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
      const fill = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
      let edge, disc, grow;
      if (kind === 'cone') {
        // A wedge in front of him, filling up from his feet outwards.
        const arc = half * 2;
        edge = new THREE.Mesh(new THREE.RingGeometry(0.975, 1, 48, 1, 0, arc), mat);
        disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48, 0, arc), fill);
        grow = new THREE.Mesh(new THREE.CircleGeometry(1, 48, 0, arc), fill.clone());
        for (const m of [edge, disc, grow]) { m.rotation.x = -Math.PI / 2; m.rotation.z = -a - arc / 2; }
      } else if (kind === 'swipe') {
        // A sector in front of him: the reach of the backhand.
        const arc = 2.74, inner = RH.LEADER_R.swipeIn * RH.M / r;
        edge = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 48, 1, 0, arc), mat);
        disc = new THREE.Mesh(new THREE.RingGeometry(inner, 1, 48, 1, 0, arc), fill);
        grow = new THREE.Mesh(new THREE.RingGeometry(inner, inner + 0.02, 48, 1, 0, arc), mat);
        g.rotation.y = 0;
        for (const m of [edge, disc, grow]) { m.rotation.x = -Math.PI / 2; m.rotation.z = -a - arc / 2; }
      } else {
        edge = new THREE.Mesh(this.ringGeo, mat);
        disc = new THREE.Mesh(this.discGeo, fill);
        grow = new THREE.Mesh(this.discGeo, fill.clone());
        for (const m of [edge, disc, grow]) m.rotation.x = -Math.PI / 2;
      }
      g.add(edge, disc, grow);
      g.position.set(x, 0.06, z);
      g.scale.setScalar(r);
      g.renderOrder = 6;
      this.scene.add(g);
      this.rings.push({ g, t: 0, life, kind, grow, mats: [mat, fill, grow.material] });
    }

    stepRings(dt) {
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.t += dt;
        const u = r.t / r.life;
        if (u >= 1) { this.scene.remove(r.g); for (const m of r.mats) m.dispose(); if (r.kind === 'swipe' || r.kind === 'cone') r.g.children.forEach((c) => c.geometry.dispose()); this.rings.splice(i, 1); continue; }
        // The inner disc fills up as the blow comes; the edge pulses faster and faster.
        if (r.kind !== 'swipe') r.grow.scale.setScalar(Math.max(0.01, u));
        const pulse = 0.55 + 0.45 * Math.sin(r.t * (8 + u * 26));
        r.mats[0].opacity = 0.5 + 0.5 * pulse;
        r.mats[2].opacity = 0.25 + 0.25 * u;
      }
    }

    // ---- fourth wave: shockwaves and fissures ----
    // A shockwave front: an orange band racing out over the ground at the sim's speed (radius = speed * t),
    // so what you see is exactly where it hits. Dust kicks up all along the front.
    addQuake(x, z, t, speed, reach) {
      const THREE = this.THREE;
      if (!this.quakeGeo) { this.quakeGeo = new THREE.RingGeometry(0.975, 1, 128); this.quakeGeo.rotateX(-Math.PI / 2); this.quakeGeo2 = new THREE.RingGeometry(0.9, 1, 128); this.quakeGeo2.rotateX(-Math.PI / 2); }
      const add = { transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending };
      const core = new THREE.Mesh(this.quakeGeo, new THREE.MeshBasicMaterial(Object.assign({ color: 0xff7a20, opacity: 0.95 }, add)));
      const halo = new THREE.Mesh(this.quakeGeo2, new THREE.MeshBasicMaterial(Object.assign({ color: 0xff3010, opacity: 0.3 }, add)));
      const g = new THREE.Group();
      g.add(core, halo);
      g.position.set(x, 0.08, z);
      g.visible = false;
      g.renderOrder = 6;
      this.scene.add(g);
      this.quakes.push({ g, mats: [core.material, halo.material], x, z, t, speed, reach, puff: 0 });
    }
    stepQuakes(game, dt) {
      for (let i = this.quakes.length - 1; i >= 0; i--) {
        const q = this.quakes[i];
        q.t += dt;
        const r = q.t * q.speed;
        if (r > q.reach) { this.scene.remove(q.g); q.mats.forEach((m) => m.dispose()); this.quakes.splice(i, 1); continue; }
        if (r <= 0.5) continue;
        q.g.visible = true;
        q.g.scale.setScalar(r);
        const fade = 1 - r / q.reach;
        q.mats[0].opacity = 0.95 * Math.min(1, fade * 2.5); q.mats[1].opacity = 0.32 * fade;
        q.puff += dt * 60;
        while (q.puff >= 1) {
          q.puff -= 1;
          const a = Math.random() * TAU, px = q.x + Math.cos(a) * r, pz = q.z + Math.sin(a) * r;
          this.smoke.add(px, 0.2, pz, Math.cos(a) * rnd(3, 7), rnd(1, 3.5), Math.sin(a) * rnd(3, 7), { color: 0xb8a688, size: rnd(1, 2), end: rnd(3, 5), life: rnd(0.6, 1.1), alpha: 0.45, drag: 2 });
          if (Math.random() < 0.3) this.sparks.add(px, 0.3, pz, Math.cos(a) * rnd(2, 6), rnd(3, 8), Math.sin(a) * rnd(2, 6), { color: 0xff9040, life: rnd(0.3, 0.7), len: 0.06 });
        }
        // The ground jolts under you as a front goes by.
        for (const p of game.players) if (p.alive && Math.abs(Math.hypot(p.x * RH.M - q.x, p.y * RH.M - q.z) - r) < 3) this.shakeK = Math.max(this.shakeK, 0.8 * fade);
      }
    }
    // A fissure: a red line glows along the ground first (the warning), then a front of eruptions
    // tears along it at the sim's speed, leaving a glowing crack that cools.
    addFissure(e) {
      const THREE = this.THREE, M = RH.M;
      if (!this.stripGeo) { this.stripGeo = new THREE.PlaneGeometry(1, 1); this.stripGeo.rotateX(-Math.PI / 2); this.stripGeo.translate(0.5, 0, 0); }
      const add = { transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending };
      const warn = new THREE.Mesh(this.stripGeo, new THREE.MeshBasicMaterial(Object.assign({ color: 0xff2a10, opacity: 0.25 }, add)));
      const crack = new THREE.Mesh(this.stripGeo, new THREE.MeshBasicMaterial(Object.assign({ color: 0xff8a30, opacity: 0.9 }, add)));
      const g = new THREE.Group();
      g.add(warn, crack);
      g.position.set(e.x * M, 0.07, e.y * M);
      g.rotation.y = -Math.atan2(e.uy, e.ux);
      warn.scale.set(e.len * M, 1, e.w * 2 * M);
      crack.scale.set(0.001, 1, e.w * 0.5 * M);
      g.renderOrder = 6;
      this.scene.add(g);
      this.fissures.push({ g, warn, crack, x: e.x, y: e.y, ux: e.ux, uy: e.uy, len: e.len, w: e.w, delay: e.delay, speed: e.speed, t: 0, next: 0 });
    }
    stepFissures(game, dt) {
      const M = RH.M, fx = this.fx;
      for (let i = this.fissures.length - 1; i >= 0; i--) {
        const f = this.fissures[i];
        f.t += dt;
        const front = (f.t - f.delay) * f.speed, done = front > f.len;
        const after = done ? (front - f.len) / f.speed : 0;
        if (after > 2.6) { this.scene.remove(f.g); f.warn.material.dispose(); f.crack.material.dispose(); this.fissures.splice(i, 1); continue; }
        // The warning pulses faster as the front nears; it goes out behind the front.
        const u = RH.clamp(f.t / f.delay, 0, 1);
        f.warn.material.opacity = done ? 0 : (0.16 + 0.2 * u) * (0.6 + 0.4 * Math.sin(f.t * (10 + 24 * u)));
        const shown = RH.clamp(front, 0, f.len);
        f.crack.scale.x = Math.max(0.001, shown * M);
        f.crack.material.opacity = 0.9 * (1 - RH.clamp(after / 2.6, 0, 1));
        // Eruptions along the front: rock, dust and fire every few metres.
        while (front > 0 && f.next <= Math.min(front, f.len)) {
          const s = f.next, px = (f.x + f.ux * s) * M, pz = (f.y + f.uy * s) * M;
          f.next += 110;
          this.dust(px, 0, pz, 5, 3, 7, 2.2, 0x6a5a48);
          for (let k = 0; k < 7; k++) this.sparks.add(px + rnd(-1, 1), 0.3, pz + rnd(-1, 1), rnd(-3, 3), rnd(8, 18), rnd(-3, 3), { color: k % 2 ? 0xff8030 : 0x8a7a60, life: rnd(0.5, 1.1), len: 0.12 });
          this.glows.add(px, 0.6, pz, 0, rnd(2, 4), 0, { color: 0xff6a20, size: 2.4, end: 0.3, life: 0.5, drag: 2 });
          if (Math.random() < 0.4) fx.decal(px, 0.03, pz, 0, 1, 0, rnd(4, 6), true, undefined, 0.6, true);
          for (const p of game.players) if (p.alive && Math.hypot(p.x * M - px, p.y * M - pz) < 12) this.shakeK = Math.max(this.shakeK, 1.2);
        }
      }
    }

    // Shake for everyone, weaker with distance from the nearest player.
    shake(game, x, z, k, reach) {
      let d = Infinity;
      for (const p of game.players) if (p.alive) d = Math.min(d, Math.hypot(p.x * RH.M - x, p.y * RH.M - z));
      const s = k * clamp(1 - d / (reach || 70), 0, 1);
      this.shakeK = Math.max(this.shakeK, s);
    }

    dust(x, y, z, n, spread, up, size, color) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = rnd(0.4, 1) * spread;
        this.smoke.add(x + Math.cos(a) * rnd(0, spread * 0.25), y + rnd(0, 0.5), z + Math.sin(a) * rnd(0, spread * 0.25), Math.cos(a) * v, rnd(0.2, 1) * up, Math.sin(a) * v,
          { color: color || 0xb8a688, size: size * rnd(0.7, 1.3), end: size * rnd(2.2, 3.6), life: rnd(1.6, 3.4), alpha: 0.55, drag: 1.6, gravity: -0.15 });
      }
    }

    // ---- events from the sim ----
    event(game, e) {
      const M = RH.M, fx = this.fx;
      const x = e.x * M, z = e.y * M;
      switch (e.type) {
        case 'lwake':
          this.eyeFlare = 2;
          break;
        case 'lcrack':
          // The bronze tears free from the plinth: grit and chips rain off the top.
          for (let i = 0; i < 60; i++) {
            const a = Math.random() * TAU, r = rnd(1, 9);
            this.sparks.add(x + Math.cos(a) * r, this.h + 0.5, z + Math.sin(a) * r, Math.cos(a) * rnd(1, 5), rnd(1, 6), Math.sin(a) * rnd(1, 5), { color: 0xc8b89a, life: rnd(0.6, 1.6), len: 0.06 });
          }
          this.dust(x, this.h, z, 40, 6, 3, 2.5, 0xa89878);
          this.shake(game, x, z, 1.2, 120);
          break;
        case 'lleap':
          if (e.small) {
            // The quake hop: grit blasts out from under his boots.
            this.dust(x, 0, z, 50, 10, 3, 3);
            this.shake(game, x, z, 1.2, 120);
          } else {
            // Off the plinth: the top cracks under the push, chips and dust thrown back.
            for (let i = 0; i < 80; i++) {
              const a = Math.random() * TAU, r = rnd(2, 10);
              this.sparks.add(x + Math.cos(a) * r, this.h + 0.3, z + Math.sin(a) * r, Math.cos(a) * rnd(2, 8), rnd(2, 9), Math.sin(a) * rnd(2, 8), { color: 0xc8b89a, life: rnd(0.6, 1.8), len: 0.08 });
            }
            this.dust(x, this.h, z, 60, 10, 3, 3, 0xa89878);
            fx.decal(x, this.h + 0.02, z, 0, 1, 0, 12, true);
            this.shake(game, x, z, 1.6, 140);
          }
          break;
        case 'lland':
          // Nine hundred tonnes of bronze come down: a deep slam, a crater, a ring of dust ripping outward.
          this.dust(x, 0, z, 140, 24, 4, 4.5);
          for (let i = 0; i < 90; i++) {
            const a = Math.random() * TAU, r = rnd(6, 16), v = rnd(12, 26);
            this.smoke.add(x + Math.cos(a) * r, rnd(0, 1), z + Math.sin(a) * r, Math.cos(a) * v, rnd(0.3, 2), Math.sin(a) * v, { color: 0xb8a688, size: rnd(1.5, 3), end: rnd(5, 9), life: rnd(1.2, 2.4), alpha: 0.5, drag: 1.4 });
          }
          for (let i = 0; i < 60; i++) { const a = Math.random() * TAU; this.sparks.add(x + Math.cos(a) * 8, 0.4, z + Math.sin(a) * 8, Math.cos(a) * rnd(4, 18), rnd(4, 14), Math.sin(a) * rnd(4, 18), { color: 0x9a8a70, life: rnd(0.6, 1.6), len: 0.1 }); }
          fx.wave(x, 0.15, z, 38, 0.9);
          fx.wave(x, 0.35, z, 20, 0.5);
          fx.decal(x, 0.03, z, 0, 1, 0, 22, true);
          fx.light(x, 2, z, 0xffc080, 70, 0.25);
          this.shake(game, x, z, 3.2, 200);
          this.hit(3.4);
          break;
        case 'lyeet':
          // The howl catches him: grit torn off the bronze, a groan, and he is gone into the sky.
          this.dust(x, 0, z, 60, 12, 3, 3);
          for (let i = 0; i < 50; i++) { const a = Math.random() * TAU; this.sparks.add(x, rnd(5, 40), z, Math.cos(a) * rnd(3, 12), rnd(2, 10), Math.sin(a) * rnd(3, 12), { color: 0x9ad0ff, life: rnd(0.5, 1.4), len: 0.1 }); }
          this.ring(e.tx * M, e.ty * M, RH.LEADER_R.shove * 1.3 * M, e.T, 'stomp');
          this.eyeFlare = 3;
          this.shake(game, x, z, 1.4, 140);
          break;
        case 'lquakewarn':
          this.eyeFlare = Math.max(this.eyeFlare || 0, 2.2);
          this.ring(x, z, 420 * M, (RH.LEADER_QUAKE.load + RH.LEADER_QUAKE.fly) / ((game.leader && game.leader.pace) || 1), 'stomp');
          break;
        case 'lquake':
          this.dust(x, 0, z, 120, 22, 3, 4);
          fx.wave(x, 0.2, z, 28, 0.6);
          fx.decal(x, 0.03, z, 0, 1, 0, 20, true);
          fx.light(x, 2, z, 0xff8040, 80, 0.3);
          for (let i = 0; i < (e.n || 3); i++) this.addQuake(x, z, -i * (e.gap || 0.55), e.speed * M, e.reach * M);
          this.shake(game, x, z, 3, 260);
          this.hit(2.8);
          break;
        case 'lfissure':
          this.addFissure(e);
          this.dust(x, 0, z, 40, 9, 3, 3);
          this.shake(game, x, z, 1.6, 140);
          this.hit(1.2);
          break;
        case 'lstep': {
          // A footfall: a ring of dust, a scuffed crater, and the ground jumping.
          this.dust(x, 0, z, 26, 7, 1.5, 2.4);
          fx.wave(x, 0.12, z, 9, 0.45);
          if (Math.random() < 0.6) fx.decal(x, 0.03, z, 0, 1, 0, rnd(5, 7), true, undefined, 0.5, true);
          for (let i = 0; i < 14; i++) { const a = Math.random() * TAU; this.sparks.add(x, 0.3, z, Math.cos(a) * rnd(2, 8), rnd(2, 7), Math.sin(a) * rnd(2, 8), { color: 0x9a8a70, life: rnd(0.4, 1), len: 0.05 }); }
          this.shake(game, x, z, 0.9 * (e.k || 1), 110);
          this.hit(0.8 * (e.k || 1));
          break;
        }
        case 'lstomp':
          this.dust(x, 0, z, 90, 14, 4, 3.5);
          fx.wave(x, 0.15, z, RH.LEADER_R.stomp * M * 1.6, 0.6);
          fx.wave(x, 0.4, z, RH.LEADER_R.stomp * M * 0.9, 0.35);
          fx.decal(x, 0.03, z, 0, 1, 0, 13, true);
          fx.light(x, 2, z, 0xffc080, 60, 0.25);
          for (let i = 0; i < 50; i++) { const a = Math.random() * TAU; this.sparks.add(x, 0.4, z, Math.cos(a) * rnd(4, 16), rnd(3, 12), Math.sin(a) * rnd(4, 16), { color: 0xb09878, life: rnd(0.5, 1.4), len: 0.08 }); }
          this.shake(game, x, z, 2.6, 140);
          this.hit(1.6);
          break;
        case 'lwarn':
          this.ring(x, z, e.r * M, e.t, e.kind, e.a, e.half);
          break;
        case 'lswat':
          fx.light(x, 2, z, 0xffd0a0, 40, 0.2);
          this.dust(x, 0, z, 16, 5, 3, 1.6);
          break;
        case 'limpact':
        case 'lboom': {
          const big = e.type === 'limpact';
          fx.explosion(x, big ? 2.2 : 1.4, z, big ? 4.5 : 3.2, true);
          fx.decal(x, 0.03, z, 0, 1, 0, big ? 16 : 11, true);
          this.dust(x, 0, z, big ? 70 : 40, big ? 14 : 9, 5, 3.2, 0x5a5048);
          for (let i = 0; i < (big ? 50 : 30); i++) this.smoke.add(x + rnd(-3, 3), rnd(1, 4), z + rnd(-3, 3), rnd(-2, 2), rnd(4, 12), rnd(-2, 2), { color: 0x2a2624, size: rnd(3, 5), end: rnd(9, 16), life: rnd(3, 6), alpha: 0.8, drag: 0.8, gravity: -0.4 });
          this.shake(game, x, z, big ? 2 : 1.3, big ? 110 : 80);
          break;
        }
        case 'lroarwarn':
          this.roarCharge = 1;
          break;
        case 'lroar': {
          const y = (e.z || 1700) * M;
          for (let i = 0; i < 4; i++) setTimeout(() => fx.wave(x, 0.3 + i * 0.2, z, 25 + i * 22, 0.7 + i * 0.25), i * 90);
          fx.wave(x, y * 0.6, z, 30, 0.5, true);
          // Dust ripping outward across the ground all round him.
          for (let i = 0; i < 160; i++) {
            const a = Math.random() * TAU, r = rnd(10, 55), v = rnd(10, 22);
            this.smoke.add(x + Math.cos(a) * r, rnd(0, 1.5), z + Math.sin(a) * r, Math.cos(a) * v, rnd(0.5, 3), Math.sin(a) * v, { color: 0xb8a688, size: rnd(1.5, 3), end: rnd(5, 9), life: rnd(1.4, 2.6), alpha: 0.5, drag: 1.2 });
          }
          this.shake(game, x, z, 3, 200);
          break;
        }
        case 'lbeamwarn':
          this.eyeFlare = 3;
          break;
        case 'lbeat': {
          // A fist on the bronze chest: a puff of grit off the medals.
          const p = this.rig.torso.localToWorld(new this.THREE.Vector3(0, 0.36, 0.16));
          for (let i = 0; i < 10; i++) this.sparks.add(p.x, p.y, p.z, rnd(-3, 3), rnd(-1, 3), rnd(-3, 3), { color: 0x9a8a70, life: rnd(0.8, 1.8), len: 0.1 });
          this.smoke.add(p.x, p.y, p.z, rnd(-1, 1), 0, rnd(-1, 1), { color: 0xa89878, size: 1.5, end: 5, life: 1.6, alpha: 0.35, drag: 1.5 });
          this.shake(game, this.x, this.z, 0.35, 90);
          break;
        }
        case 'lpound':
          // He lands from his hop: the whole base jumps.
          this.dust(x, 0, z, 120, 22, 3, 4);
          fx.wave(x, 0.15, z, 40, 1.0);
          fx.wave(x, 0.3, z, 22, 0.6);
          for (let i = 0; i < 4; i++) setTimeout(() => fx.wave(x, 0.1, z, 50 + i * 20, 0.9 + i * 0.3), 80 + i * 110);
          this.shake(game, x, z, 2.2, 260);
          this.hit(2.2);
          break;
        case 'lkick':
          this.dust(x, 0, z, 40, 10, 4, 2.6);
          fx.light(x, 2, z, 0xffd0a0, 40, 0.15);
          for (let i = 0; i < 30; i++) { const a = rnd(-0.6, 0.6) + (Math.PI / 2 - this.yaw); this.sparks.add(x, 1, z, Math.sin(a) * rnd(5, 18), rnd(2, 9), Math.cos(a) * rnd(5, 18), { color: 0xa08868, life: rnd(0.5, 1.3), len: 0.1 }); }
          this.shake(game, x, z, 0.8, 80);
          break;
        case 'lact':
          if (e.act === 'pound' || e.act === 'taunt' || (e.act === 'feint' && e.v === 2)) this.eyeFlare = Math.max(this.eyeFlare || 0, 1.5);
          if (e.act === 'feint' && e.v === 2) this.roarCharge = 0.6;
          break;
        case 'lcatch': {
          const y = e.z * M;
          for (let i = 0; i < 70; i++) { const a = Math.random() * TAU, u = rnd(-1, 1), q = Math.sqrt(1 - u * u); this.sparks.add(x, y, z, Math.cos(a) * q * rnd(5, 20), u * rnd(5, 20), Math.sin(a) * q * rnd(5, 20), { color: 0xffb060, life: rnd(0.3, 1), len: 0.12 }); }
          fx.light(x, y, z, 0xffa040, 120, 0.3);
          for (let i = 0; i < 20; i++) this.smoke.add(x, y, z, rnd(-4, 4), rnd(-1, 4), rnd(-4, 4), { color: 0x2a2624, size: 2, end: 8, life: 2.5, alpha: 0.7, drag: 1 });
          break;
        }
        case 'lland2': {
          // A thrown machine came down: leave it burning where it fell.
          const f = this.flying.get(e.oid);
          if (f && !SMALL[f.type]) {
            f.root.position.set(x, 0.6, z);
            f.root.rotation.set(rnd(-0.4, 0.4), Math.random() * TAU, (Math.random() < 0.5 ? Math.PI : 0) + rnd(-0.3, 0.3));
            this.wrecks.push({ root: f.root, t: 0, x, z });
            this.flying.delete(e.oid);
          } else if (f) { this.scene.remove(f.root); this.flying.delete(e.oid); }
          break;
        }
        default: if (this.showEvent) this.showEvent(game, e); break;
      }
    }

    model(type) {
      const own = this.showModel && this.showModel(type);
      if (own) return own;
      const make = RH.vehModels && RH.vehModels[type];
      let m;
      try { m = make ? make(this.kit, Math.random() < 0.5 ? 0 : 1) : null; } catch (err) { m = null; }
      if (!m) {
        const THREE = this.THREE;
        const g = new THREE.Group();
        g.add(new THREE.Mesh(new THREE.BoxGeometry(type === 'bomb' ? 1.6 : 9, type === 'bomb' ? 0.5 : 2, type === 'bomb' ? 0.5 : 4), new THREE.MeshStandardMaterial({ color: 0x5a5a50 })));
        m = { root: g };
      }
      m.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      if (type === 'bomb') m.root.scale.setScalar(2.6);
      return m.root;
    }

    // ---- the frame ----
    update(game, dt) {
      const L = game.leader, rig = this.rig, M = RH.M, S = rig.S;
      this.time += dt;
      for (const e of game.events) if (e.type && e.type[0] === 'l') this.event(game, e);
      this.glows.update(dt); this.smoke.update(dt); this.sparks.update(dt);
      this.stepRings(dt);
      this.stepQuakes(game, dt);
      this.stepFissures(game, dt);
      this.eyeFlare = Math.max(0, (this.eyeFlare || 0) - dt * 0.8);
      this.roarCharge = Math.max(0, (this.roarCharge || 0) - dt);
      this.shakeK = Math.max(0, this.shakeK - dt * 2.5);
      this.fx.tremor = Math.max(this.fx.tremor && this.fx.tremorOwn !== this ? this.fx.tremor : 0, this.shakeK);
      this.fx.tremorOwn = this;

      // Where he stands (on a guest too: src/networld.js puts him between the host's reports, so nothing eases here).
      // The leaps are drawn as they are, without the spring of follow(), or he floats.
      this.direct = !!(L && (L.act === 'wake' || L.act === 'quake' || L.act === 'yeeted' || L.act === 'leap'));
      if (L) {
        this.x = L.x * M; this.z = L.y * M; this.h = L.z * M;
        this.yaw += wrap((Math.PI / 2 - L.yaw) - this.yaw) * (1 - Math.exp(-dt * (L.act === 'dormant' ? 30 : 14)));
        // A heavy man does not march: in the walk the swinging foot is drawn lower than the sim lifts
        // it (where it lands is untouched), so knees and coat stay sober.
        const sk = (this.stepK = (this.stepK === undefined ? 1 : this.stepK) + ((L.act === 'walk' ? 0.62 : 1) - (this.stepK === undefined ? 1 : this.stepK)) * Math.min(1, dt * 4));
        L.feet.forEach((f, i) => {
          this.feet[i].set(f.x * M, (L.z + (f.z - L.z) * sk) * M, f.y * M);
        });
      } else {
        // No sim yet (the menu behind the title): stand on the plinth.
        const fs = 0.15 * S;
        this.feet[0].set(this.x - fs, this.h, this.z); this.feet[1].set(this.x + fs, this.h, this.z);
      }
      this.follow(dt);
      rig.root.position.set(this.rx, this.rh, this.rz);
      rig.root.rotation.set(0, this.ryaw, 0);
      if (L && L.act === 'yeeted') this.tumble(L);
      this.posture(game, L, dt);
      this.legs(dt);
      if (rig.sync) rig.sync();
      this.effects(game, L, dt);
      this.things(game, L, dt);
      if (this.show) this.show(game, L, dt);
    }

    // The drawn body chases the sim's: a near-critical spring on position (he carries his momentum
    // through each footfall) and a slightly softer one on his heading (he swings round with weight).
    follow(dt) {
      if (!this.drawn) { this.drawn = true; this.rx = this.x; this.rz = this.z; this.rh = this.h; this.ryaw = this.yaw; }
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, v = this.rv;
      const far = Math.hypot(this.x - this.rx, this.z - this.rz) > 40;
      const w = 7, c = 2 * 0.9 * w, wy = 6, cy = 2 * 0.8 * wy;
      if (this.direct) {
        // In the air he goes where gravity takes him: the drawn body is the sim's, no spring
        // (and no momentum left in the spring after, or the landing would bounce).
        this.rx = this.x; this.rz = this.z; this.rh = this.h; v[0] = v[1] = v[2] = 0;
        for (let i = 0; i < n; i++) { this.ryv += (wy * wy * wrap(this.yaw - this.ryaw) - cy * this.ryv) * h; this.ryaw += this.ryv * h; }
        return;
      }
      if (far) { this.rx = this.x; this.rz = this.z; this.rh = this.h; v[0] = v[1] = v[2] = 0; }
      for (let i = 0; i < n; i++) {
        v[0] += (w * w * (this.x - this.rx) - c * v[0]) * h; this.rx += v[0] * h;
        v[2] += (w * w * (this.z - this.rz) - c * v[2]) * h; this.rz += v[2] * h;
        v[1] += (w * w * (this.h - this.rh) - c * v[1]) * h; this.rh += v[1] * h;
        this.ryv += (wy * wy * wrap(this.yaw - this.ryaw) - cy * this.ryv) * h; this.ryaw += this.ryv * h;
      }
    }

    // Thrown: he cartwheels head over heels through the air, slams down flat on his back, lies there
    // a moment, then hauls himself upright. The whole figure turns about his feet; the feet themselves
    // kick and flail in his own frame, so the legs work through all of it.
    tumble(L) {
      const Y = RH.LEADER_YEET, rig = this.rig, t = L.t, tt = this.time;
      let rx = 0, rz = 0;
      if (t < Y.fly) {
        const k = t / Y.fly, e = k * k * (3 - 2 * k);
        rx = -Math.PI * 2.5 * e;               // two and a quarter turns, ending flat on his back
        rz = Math.sin(k * Math.PI) * 0.6 * Math.sin(tt * 2.3);
      } else if (t < Y.fly + 0.9) {
        const q = (t - Y.fly) / 0.9;
        rx = -Math.PI / 2 + Math.sin(q * Math.PI) * 0.08 * (1 - q); // a bounce off the ground
      } else {
        const q = smooth((t - Y.fly - 0.9) / (Y.T - Y.fly - 1.2));
        rx = -Math.PI / 2 * (1 - q);
      }
      rig.root.rotation.set(rx, this.ryaw, rz, 'YXZ');
      rig.root.updateMatrixWorld(true);
      const air = t < Y.fly;
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1, ph = tt * (air ? 9 : 3) + i * Math.PI;
        const lp = new this.THREE.Vector3(sd * 0.17, air ? 0.22 + 0.14 * Math.sin(ph) : 0.06, air ? 0.18 * Math.cos(ph) : 0.04);
        this.feet[i].copy(lp.applyMatrix4(rig.root.matrixWorld));
      }
    }

    // A blow of weight through the body (a footfall, a landing): knees give, the chest and head
    // nod after it, the coat flares; the springs bring it all back.
    hit(k) {
      const p = this.pose, v = p.v;
      v.imp = (v.imp || 0) + 5.5 * k;
      // The arms swing out a little with it and settle back on their own springs.
      p.rv.z -= 0.45 * k; p.lv.z += 0.45 * k; p.rv.x += 0.25 * k; p.lv.x += 0.25 * k;
    }

    // The point he is looking at, in world metres (null: he looks where his body faces).
    lookPoint(game, L) {
      const M = RH.M;
      if (L && L.beam) return [L.beam.x * M, 0, L.beam.y * M];
      const act = L ? L.act : '', u = L ? L.t / (L.T || 1) : 0;
      const own = this.showLook && L ? this.showLook(L, act, u) : undefined;
      if (own !== undefined) return own;
      if (act === 'snatch' && L.t < 0.8) return [L.tx * M, (L.tz || 0) * M, L.ty * M];
      if ((act === 'stomp' || act === 'throw') && L.t < 1.6) return [L.tx * M, 0, L.ty * M];
      if (act === 'swat') return [L.tx * M, (L.tz || 0) * M, L.ty * M];
      if ((act === 'spin' && u < 0.9) || (act === 'kick' && u < 0.65)) return [L.tx * M, 0, L.ty * M];
      if (act === 'fissure' && L.t < 2.2) return [L.tx * M, 0, L.ty * M];
      if (act === 'scan' || act === 'pound' || act === 'stumble' || act === 'quake' || act === 'yeeted' || (act === 'wake' && L.t > 2.2)) return null;
      let p = L && L.target >= 0 ? game.players[L.target] : null;
      if (!p || !p.alive) {
        let best = -Infinity;
        for (const q of game.players) {
          if (!q.alive) continue;
          const s = (q.score || 0) * 1e5 - Math.hypot(q.x * M - this.x, q.y * M - this.z);
          if (s > best) { best = s; p = q; }
        }
      }
      return p ? [p.x * M, (p.z || 0) * M + 1.5, p.y * M] : null;
    }

    // ---- springs: every channel of the pose chases its target with a little overshoot ----
    spr(key, target, w, z, dt) {
      const p = this.pose;
      let x = p[key], v = p.v[key] || 0;
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, w2 = w * w, c = 2 * z * w;
      for (let i = 0; i < n; i++) { v += (w2 * (target - x) - c * v) * h; x += v * h; }
      p[key] = x; p.v[key] = v;
    }
    sprQ(q, vel, target, w, z, dt) {
      const e = this.sq || (this.sq = new this.THREE.Quaternion()), ax = this.sv || (this.sv = new this.THREE.Vector3());
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, w2 = w * w, c = 2 * z * w;
      for (let i = 0; i < n; i++) {
        e.copy(q).invert().premultiply(target);
        if (e.w < 0) { e.x = -e.x; e.y = -e.y; e.z = -e.z; e.w = -e.w; }
        const s = Math.sqrt(Math.max(0, 1 - e.w * e.w)), ang = 2 * Math.acos(Math.min(1, e.w));
        if (s > 1e-6) ax.set(e.x / s * ang, e.y / s * ang, e.z / s * ang); else ax.set(e.x * 2, e.y * 2, e.z * 2);
        vel.x += (w2 * ax.x - c * vel.x) * h; vel.y += (w2 * ax.y - c * vel.y) * h; vel.z += (w2 * ax.z - c * vel.z) * h;
        const len = vel.length() * h;
        if (len > 1e-9) { e.setFromAxisAngle(ax.copy(vel).normalize(), len); q.premultiply(e).normalize(); }
      }
    }

    // Ambient life, all on the view's own dice: breathing, weight shifts, glances, a finger
    // twitch, a chest puffed out now and then, grit cracking off the bronze, a grinding rumble.
    ambient(game, L, act, dt) {
      const a = this.amb, rig = this.rig, THREE = this.THREE;
      const still = act === 'dormant';
      // How restless: more so in the last seconds before he wakes.
      const restless = still ? 0.6 + 0.8 * clamp((game.time - 26) / 14, 0, 1) : 1;
      a.br += dt * TAU / a.brP;
      if (a.br > TAU) { a.br -= TAU; a.brP = rnd(4.2, 6.8) / (still ? 1 : 1.6); }
      a.wtAt -= dt;
      if (a.wtAt <= 0) { a.wt = a.wt > 0 ? rnd(-1, -0.3) : rnd(0.3, 1); a.wtAt = rnd(3.5, 9) / restless; }
      a.wts += (a.wt - a.wts) * (1 - Math.exp(-dt * 0.9));
      // Glances: the eyes and head snap to a new spot, hold, snap back.
      a.sacAt -= dt;
      if (a.sacAt <= 0) {
        const back = Math.random() < 0.35;
        a.sy = back ? 0 : rnd(-0.38, 0.38) * (still ? 1 : 0.6); a.sx = back ? 0 : rnd(-0.14, 0.1);
        a.sacAt = rnd(0.35, 2.6) / restless;
      }
      a.puffAt -= dt;
      if (a.puffAt <= 0 && a.puffT < 0) { a.puffT = 0; a.puffAt = rnd(9, 18); }
      if (a.puffT >= 0) { a.puffT += dt; if (a.puffT > 3.2) a.puffT = -1; }
      a.twAt -= dt;
      if (a.twAt <= 0 && a.twT < 0) { a.twT = 0; a.twN = Math.random() < 0.4 ? 2 : 1; a.twAt = rnd(2, 7) / restless; }
      if (a.twT >= 0) { a.twT += dt; if (a.twT > 0.22 * a.twN) a.twT = -1; }
      a.rumAt -= dt;
      if (a.rumAt <= 0 && a.rumT < 0) {
        a.rumT = 0; a.rumAt = rnd(9, 24) / restless;
        this.noise('lrumble', 0.6 + 0.4 * restless);
      }
      if (a.rumT >= 0) { a.rumT += dt; if (a.rumT > 0.9) a.rumT = -1; }
      // Grit and chips cracking off the bronze.
      a.crAt -= dt;
      if (a.crAt <= 0) {
        a.crAt = rnd(1.2, 4.5) / restless;
        const bits = [[rig.torso, 0.2, 0.25, 0.1], [rig.head, 0.1, 0.15, 0.1], [rig.arms[0].elbow, 0.05, 0.15, 0.05], [rig.arms[1].elbow, 0.05, 0.15, 0.05], [rig.torso, 0.25, 0.48, 0.05]];
        const b = bits[(Math.random() * bits.length) | 0];
        const p = b[0].localToWorld(new THREE.Vector3(rnd(-b[1], b[1]), rnd(0, b[2]), rnd(-b[3], b[3]) + 0.08));
        const n = (rnd(5, 14) * (still ? 1 : 0.6)) | 0;
        for (let i = 0; i < n; i++) this.sparks.add(p.x, p.y, p.z, rnd(-1.5, 1.5), rnd(-0.5, 1.5), rnd(-1.5, 1.5), { color: Math.random() < 0.5 ? 0x8a7a60 : 0x6a5a44, life: rnd(1.5, 3), len: rnd(0.08, 0.2) });
        this.smoke.add(p.x, p.y, p.z, rnd(-0.3, 0.3), rnd(-0.6, 0), rnd(-0.3, 0.3), { color: 0x9a8a70, size: rnd(0.8, 1.6), end: rnd(3, 5), life: rnd(1.5, 2.5), alpha: 0.35, drag: 1.5, gravity: 0.3 });
        if (Math.random() < 0.35) this.noise('lcrumble', 0.7);
      }
      const k = still ? 1 : act === 'walk' ? 0.55 : 0.3;
      const puff = a.puffT >= 0 ? Math.sin(Math.PI * clamp(a.puffT / 3.2, 0, 1)) : 0;
      return {
        tb: 0.012 * Math.sin(a.br) * k - 0.04 * puff * k,
        tl: -0.02 * a.wts * k, px: 0.011 * a.wts * k, tw: 0.025 * a.wts * k,
        puff: (0.014 * (0.5 + 0.5 * Math.sin(a.br)) + 0.045 * puff) * k,
        hxo: -0.08 * puff * k,
        sy: a.sy * k, sx: a.sx * k,
        rw: a.twT >= 0 ? 0.35 * Math.sin(Math.PI * ((a.twT / 0.22) % 1)) * (still ? 1 : 0.5) : 0,
        jit: a.rumT >= 0 ? 0.004 * Math.sin(Math.PI * a.rumT / 0.9) : 0,
        flap: k,
      };
    }

    // A sound of the view's own (ambient grinds and crumbles): played through the sound hook below.
    noise(type, v) {
      const q = RH.leaderNoise || (RH.leaderNoise = []);
      if (q.length < 8) q.push({ type, x: this.x / RH.M, y: this.z / RH.M, z: this.h / RH.M + 1500, v });
    }

    posture(game, L, dt) {
      const rig = this.rig, pose = this.pose, THREE = this.THREE, Q = this.Q;
      const act = L ? L.act : 'dormant', t = L ? L.t : 0, T = L ? L.T || 1 : 1, u = clamp(t / T, 0, 1);
      const v = L ? L.v || 0 : 0, side = L && L.side < 0 ? -1 : 1;
      const sm = (a, b) => smooth((t - a) / (b - a)), su = (a, b) => smooth((u - a) / (b - a));
      const lerp = (a, b, k) => a + (b - a) * k;
      const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
      if (act !== this.lastAct) { this.lastAct = act; this.fid = null; if (act === 'walk') this.wstyle = Math.random() < 0.6 ? 0 : Math.random() < 0.5 ? 1 : 2; }

      // Targets for this frame. Arms as Euler [x, y, z]: x < 0 raises the arm forward, z swings it
      // out (negative for his right arm), y turns it so the elbow folds inward instead of forward.
      let tw = 0, tb = 0.03, tl = 0, crouch = 0, eye = 1, w = 7, z = 0.7;
      let R = [-1.5, 0, -0.12], re = 0, Lf = [-0.15, 0, 0.35], le = -1.4, rw = 0, lw = 0, rf = 0, lf = 1;
      let gaitPx = 0, point = -1, pointLow = false, reach = -1, reachAt = null, hxo = 0, hyo = 0, hr = 0, jitter = 0, mirror = false, puff = 0, headW = 5;
      const DOWN_R = [0.06, 0, -0.14], DOWN_L = [0.06, 0, 0.14];
      const BELT_L = [-0.15, 0, 0.35], BELLY_R = [-0.2, 0.7, 0.12], CHEST_R = [-0.6, 0.85, 0.2], DRAWN_R = [-0.55, 0.25, -0.75];
      const BROW_L = [-1.5, -0.5, 0.3], TEMPLE_R = [-1.3, 0.2, -1.3], SKY_R = [-2.9, 0, -0.45], SALUTE_R = [-1.4, 0.3, -1.4];
      const MR = (e) => [e[0], -e[1], -e[2]];
      // Stride: how far each foot is ahead of the body, for the arm swing.
      const fyaw = Math.PI / 2 - this.ryaw, fx = Math.cos(fyaw), fz = Math.sin(fyaw);
      const ahead = (p) => (p.x - this.x) * fx + (p.z - this.z) * fz;
      const sw = clamp((ahead(this.feet[0]) - ahead(this.feet[1])) / 14, -1, 1);
      const lift = Math.max(this.feet[0].y, this.feet[1].y) - this.h;
      const upFoot = this.feet[0].y > this.feet[1].y + 0.3 ? 1 : this.feet[1].y > this.feet[0].y + 0.3 ? -1 : 0;

      switch (act) {
        case 'dormant':
          break;
        case 'wake': {
          const J = RH.LEADER_LEAP;
          if (t < J.at) { jitter = 0.04 * smooth(t / J.at); eye = 1 + t; puff = 0.04 * smooth(t / J.at); hxo = -0.2 * smooth(t / 1.5); }
          else if (t < J.off) {
            // Loading the jump: knees drive down, the chest folds over them, the arms swing back.
            const q = smooth((t - J.at) / J.load);
            crouch = 0.25 * q; tb = 0.44 * q; hxo = -0.25 * q;
            R = [0.8 * q, 0, -0.22]; Lf = [0.8 * q, 0, 0.22]; re = le = -0.25; rf = lf = q;
            w = 9; z = 0.75; eye = 2; puff = 0.03;
          } else if (t < J.land) {
            const q = (t - J.off) / J.fly;
            if (q < 0.35) {
              // Launch: everything thrown up and forward at once.
              R = [-2.0, 0, -0.45]; Lf = [-2.0, 0, 0.45]; re = le = -0.3; rf = lf = 0;
              tb = -0.1; crouch = 0; w = 24; z = 0.55; hxo = -0.15;
            } else {
              // Coming down: arms out wide for balance, eyes on the landing.
              R = [-0.8, 0, -1.25]; Lf = [-0.8, 0, 1.25]; re = le = -0.2;
              tb = 0.12 + 0.12 * smooth((q - 0.6) / 0.4); crouch = 0.02; w = 11; z = 0.6; hxo = 0.2;
            }
            eye = 2.2;
          } else if (t < J.land + 0.5) {
            // The landing drives him deep into his knees, fists down by the ground.
            crouch = 0.3; tb = 0.58; hxo = 0.28;
            R = [-0.75, 0, -0.75]; Lf = [-0.75, 0, 0.75]; re = le = -0.2; rf = lf = 1;
            w = 26; z = 0.32; eye = 2.6;
          } else {
            // And he rises out of it, slowly, all that weight.
            const q = smooth((t - J.land - 0.5) / 1.3);
            crouch = 0.3 - 0.27 * q; tb = 0.58 - 0.48 * q; hxo = 0.28 * (1 - q);
            R = lerp3([-0.75, 0, -0.75], DOWN_R, q); Lf = lerp3([-0.75, 0, 0.75], BELT_L, q); re = le = -0.2 - 0.2 * q; rf = lf = 1 - q;
            w = 5; z = 0.75; eye = 2;
          }
          break;
        }
        case 'quake': {
          const Q = RH.LEADER_QUAKE, air = t - Q.load;
          if (t < Q.load) {
            const q = smooth(t / Q.load);
            crouch = 0.22 * q; tb = 0.36 * q; R = [0.7 * q, 0, -0.3]; Lf = [0.7 * q, 0, 0.3]; re = le = -0.3; rf = lf = q; w = 9; z = 0.7;
          } else if (air < Q.fly) {
            R = SKY_R; Lf = MR(SKY_R); re = le = -0.5; rf = lf = 1; tb = -0.1 + 0.25 * smooth(air / Q.fly); crouch = 0; w = 18; z = 0.5;
          } else if (air < Q.fly + 0.6) {
            crouch = 0.28; tb = 0.52; R = [-0.95, 0, -0.5]; Lf = [-0.95, 0, 0.5]; re = le = -0.1; rf = lf = 1; w = 24; z = 0.33; hxo = 0.3;
          } else {
            const q = smooth((air - Q.fly - 0.6) / 0.9);
            crouch = 0.28 - 0.24 * q; tb = 0.52 - 0.42 * q; R = lerp3([-0.95, 0, -0.5], DOWN_R, q); Lf = lerp3([-0.95, 0, 0.5], BELT_L, q); re = le = -0.2; w = 5; z = 0.7;
          }
          eye = 2.4;
          break;
        }
        case 'yeeted': {
          const Y = RH.LEADER_YEET, tt = this.time;
          if (t < Y.fly) {
            // Flailing: arms windmilling, head thrown about, eyes blazing.
            R = [-2.0 + 0.9 * Math.sin(tt * 8), 0, -1.2 - 0.3 * Math.sin(tt * 5)]; Lf = [-2.0 + 0.9 * Math.sin(tt * 8 + 2), 0, 1.2 + 0.3 * Math.sin(tt * 6)];
            re = -0.7 + 0.5 * Math.sin(tt * 7); le = -0.7 + 0.5 * Math.sin(tt * 7 + 1.5); rf = lf = 0;
            tb = -0.2; tw = 0.25 * Math.sin(tt * 4); w = 14; z = 0.4; hxo = -0.3; jitter = 0.03; eye = 3.5;
          } else if (t < Y.fly + 0.9) {
            // Flat out, arms flung wide, stunned.
            R = [-0.2, 0, -1.4]; Lf = [-0.2, 0, 1.4]; re = le = -0.2; tb = 0; w = 22; z = 0.3; eye = 0.6;
          } else {
            // Getting up: a hand pushes off the ground, the chest folds forward, then he straightens.
            const q = smooth((t - Y.fly - 0.9) / (Y.T - Y.fly - 1.2));
            R = lerp3([0.6, 0, -0.5], DOWN_R, q); Lf = lerp3([0.6, 0, 0.5], BELT_L, q); re = le = -0.3;
            crouch = 0.22 * (1 - q); tb = 0.5 * (1 - q) + 0.05; w = 6; z = 0.7; eye = 1 + q;
          }
          break;
        }
        case 'fissure': {
          const F = RH.LEADER_FISSURE;
          mirror = true; eye = 2;
          if (t < F.at - 0.35) {
            // The fist goes up high, the body coils.
            const q = smooth(t / (F.at - 0.35));
            R = lerp3(DOWN_R, SKY_R, q); re = -0.5; rf = 1; tw = -0.18 * q; tb = -0.12 * q; crouch = 0.05 * q; Lf = [-0.5, 0, 0.6]; le = -0.5; w = 8; z = 0.7;
          } else if (t < F.at) {
            // And down into the ground.
            R = [-0.75, 0, -0.25]; re = -0.05; rf = 1; tw = 0.22; tb = 0.62; crouch = 0.24; Lf = [-0.4, 0, 0.9]; le = -0.3; w = 26; z = 0.34; hxo = 0.2;
          } else if (t < F.at + 0.9) {
            // Fist in the ground, straining, while the crack runs.
            R = [-0.75, 0, -0.25]; re = -0.05; rf = 1; tw = 0.2; tb = 0.6; crouch = 0.24; Lf = [-0.4, 0, 0.9]; le = -0.3; w = 6; z = 0.6; jitter = 0.012; hxo = 0.1;
          } else {
            const q = smooth((t - F.at - 0.9) / 1.0);
            R = lerp3([-0.75, 0, -0.25], DOWN_R, q); re = -0.3; rf = 1 - q; tw = 0.2 * (1 - q); tb = 0.6 - 0.5 * q; crouch = 0.24 - 0.2 * q; Lf = lerp3([-0.4, 0, 0.9], BELT_L, q); le = -0.4; w = 5; z = 0.7;
          }
          break;
        }
        case 'walk': {
          // Weight rolls over the planted foot; the free arm swings against the stride.
          // A heavy man's gait: highest as the free foot passes the planted one, sinking into each
          // landing; the hips shift over the planted foot and the chest leans after them; the
          // shoulders turn against the stride.
          const liftN = clamp(lift / 6.5, 0, 1), bal = clamp((this.feet[1].y - this.feet[0].y) / 6.5, -1, 1);
          tw = 0.13 * sw; tb = 0.09 + 0.015 * liftN; crouch = 0.035 - 0.022 * Math.sin(Math.PI * 0.5 * liftN);
          tl = 0.05 * bal; gaitPx = -0.028 * bal; hr = -0.6 * tl;
          Lf = [-0.45 * sw, 0, 0.14]; le = -0.35 - 0.2 * Math.max(0, sw);
          if (this.wstyle === 0) point = 0;
          else if (this.wstyle === 1) { R = [0.45 * sw, 0, -0.14]; re = -0.35 - 0.2 * Math.max(0, -sw); rf = 1; tw = 0.16 * sw; }
          else { R = [0.4 * sw, 0, -0.16]; re = -0.3; Lf = [0.15, 0, 0.3]; le = -0.5; }
          this.fidget(dt, (o) => {
            if (o.hyo) hyo += o.hyo; if (o.hr) hr += o.hr; if (o.hxo) hxo += o.hxo; if (o.tb) tb += o.tb; if (o.tw) tw += o.tw;
            if (o.rw) rw += o.rw; if (o.lw) lw += o.lw; if (o.rf !== undefined) rf = o.rf;
            if (o.R) { R = o.R; re = o.re; point = -1; } if (o.Lf) { Lf = o.Lf; le = o.le; } if (o.lf !== undefined) { lf = o.lf; rf = Math.max(rf, o.lf); }
          });
          w = 6;
          break;
        }
        case 'stomp': {
          eye = 1.6; mirror = true;
          if (t < 0.3) { crouch = 0.07; tb = 0.14; R = [-0.2, 0, -0.4]; Lf = [-0.2, 0, 0.4]; re = le = -0.5; w = 9; }
          else if (t < 1.45) {
            tb = -0.14; crouch = 0.04; tl = 0.08; w = 6; z = 0.55; hxo = 0.15;
            if (v === 0) { R = [-0.35, 0, -1.15]; Lf = [-0.35, 0, 1.15]; re = le = -0.3; }
            else if (v === 1) { R = [-2.6, 0, -0.35]; Lf = [-2.6, 0, 0.35]; re = le = -0.7; rf = 1; tb = -0.2; }
            else { point = 0; pointLow = true; Lf = [-0.3, 0, 1.2]; le = -0.3; }
          } else if (t < 1.9) {
            tb = 0.38; crouch = 0.18; w = 20; z = 0.4; hxo = 0.1;
            if (v === 1) { R = [-0.9, 0, -0.2]; Lf = [-0.9, 0, 0.2]; re = le = -0.1; rf = 1; }
            else { R = [-0.2, 0, -0.5]; Lf = [-0.2, 0, 0.5]; re = le = -0.6; }
          } else { point = 0; tb = 0.1; crouch = 0.05; w = 3.5; z = 0.6; }
          break;
        }
        case 'swipe': {
          eye = 1.6; mirror = true;
          const low = v !== 1;
          if (t < 0.3) { tw = -0.15; crouch = 0.08; tb = 0.2; R = [-0.5, 0, -0.3]; re = -0.6; w = 9; }
          else if (t < 1.1) {
            R = low ? [-1.15, 0, 0.75] : [-1.5, 0, 0.8]; re = -0.25; tw = 0.85 * sm(0.3, 0.8); tb = low ? 0.6 : 0.35; crouch = low ? 0.2 : 0.12;
            if (v === 2) { Lf = [-0.6, 0, 0.2]; le = -0.4; } else { Lf = [-0.5, 0, 0.6]; le = -0.8; }
            w = 6; z = 0.6;
          } else if (t < 1.6) {
            const k = sm(1.1, 1.55);
            R = [(low ? -1.15 : -1.5) + 0.2 * k, 0, 0.75 - 2.4 * k]; re = -0.1; Lf = [-0.6, 0, 0.9]; le = -0.6;
            tw = 0.85 - 1.8 * k; tb = low ? 0.65 : 0.4; crouch = 0.22; w = 22; z = 0.5;
          } else { R = [-0.9, 0, -1.3]; tw = -0.6; tb = 0.3; crouch = 0.1; w = 3.5; z = 0.45; hxo = 0.05; }
          break;
        }
        case 'throw':
        case 'snatch': {
          const grab = act === 'throw' ? 0.9 : 0.7, rel = act === 'throw' ? 2.3 : 1.6;
          eye = 1.5;
          if (t < grab) {
            if (act === 'throw') {
              R = [-0.95, 0, -0.2]; Lf = [-0.95, 0, 0.2]; re = le = -0.15; tb = 0.75; crouch = 0.24; w = 7;
              if (v === 1) { Lf = [-0.6, 0, 0.15]; le = -0.3; tw = 0.25; }
              if (v === 2) { tb = 0.85; crouch = 0.28; }
            } else {
              reach = 0; reachAt = L ? [L.tx * RH.M, (L.tz || 0) * RH.M, L.ty * RH.M] : null; tb = -0.3; crouch = 0.03; w = 12; z = 0.5;
              if (v === 1) { reach = 2; } else { Lf = [-0.3, 0, 0.6]; le = -0.5; }
            }
          } else if (t < rel) {
            const k = smooth((t - grab) / (rel - grab - 0.15));
            if (v === 1 && act === 'throw') { R = [-0.9 - 0.6 * k, 0, -0.4 - 0.8 * k]; re = -1.2 * k; tw = 0.9 * k; Lf = [-1.0, 0, 0.5]; le = -0.3; tb = 0.15; }
            else if (v === 2 && act === 'throw') { R = [-1.6 - 0.6 * k, 0, -0.6]; re = -2.0 * k; tw = 0.7 * k; point = 1; pointLow = true; tb = 0.1 - 0.3 * k; }
            else { R = [-1.2 - 1.75 * k, 0, -0.25]; re = -1.5 * k; Lf = [-1.35, 0, 0.12]; le = -0.1; tw = 0.5 * k; tb = 0.2 - 0.45 * k; }
            crouch = 0.06 + 0.04 * k; w = 6; z = 0.7;
          } else if (t < rel + 0.45) {
            R = v === 1 ? [-1.4, 0, 0.6] : [-0.85, 0, 0.35]; re = -0.1; Lf = [-0.3, 0, 0.5]; le = -0.9; tw = v === 1 ? -0.9 : -0.55; tb = 0.4; crouch = 0.12; w = 24; z = 0.42;
          } else { point = 0; tb = 0.1; w = 3.5; z = 0.55; }
          break;
        }
        case 'bombs':
          eye = 1.5;
          if (t < 1.0) { Lf = [-0.5, 0, -0.4]; le = -1.9; R = [-0.3, 0, -0.25]; re = -0.4; tb = 0.1; tw = v === 2 ? -0.3 : 0; if (v === 1) { R = [-0.5, 0.6, 0.1]; re = -1.9; Lf = [-0.3, 0, 0.3]; le = -0.4; } }
          else if (t < 1.4) {
            const k = smooth((t - 1.0) / 0.4);
            if (v === 1) { R = [-0.5 - 2.4 * k, 0, -0.3]; re = -1.6 * k; tb = 0.1 - 0.25 * k; }
            else if (v === 2) { R = [-0.6, 0, -1.4 * k]; re = -0.6; tw = -0.3 + 0.8 * k; tb = 0.2; }
            else { R = [0.7 - 0.2 * k, 0, -0.15]; re = -0.2; Lf = [-0.4, 0, -0.2]; le = -1.2; tb = 0.2; }
            crouch = 0.08; w = 9;
          } else if (t < 1.8) {
            if (v === 1) { R = [-1.4, 0, -0.1]; re = -0.1; tb = 0.35; }
            else if (v === 2) { R = [-1.3, 0, 0.5]; re = -0.1; tw = -0.6; tb = 0.2; }
            else { R = [-1.8, 0, -0.15]; re = -0.1; tb = 0.25; }
            Lf = [-0.4, 0, 0.4]; le = -0.8; crouch = 0.06; w = 20; z = 0.45;
          } else { point = 0; tb = 0.1; w = 3.5; z = 0.55; }
          break;
        case 'beam': {
          eye = t < 1.2 ? 1.5 + t * 2.5 : 5;
          jitter = t > 1.2 ? 0.006 : 0; crouch = 0.04; tb = 0.14;
          if (v === 0) { R = [-0.25, 0, -0.45]; re = -0.7; Lf = [-0.25, 0, 0.45]; le = -0.7; }
          else if (v === 1) { R = TEMPLE_R; re = -2.5; Lf = MR(TEMPLE_R); le = -2.5; tb = 0.2; }
          else { R = [-0.35, 0, -0.35]; re = -1.2; rf = 1; point = 1; pointLow = true; }
          // The kick of it lighting up.
          if (t > 1.2 && t < 1.45) { tb = -0.1; crouch = 0.08; w = 18; z = 0.35; }
          break;
        }
        case 'roar':
          eye = 2.5;
          if (t < 1.0) {
            const k = smooth(t / 0.9);
            if (v === 1) { R = lerp3([-0.5, 0, -0.3], SKY_R, k); Lf = MR(R); re = le = -0.3; rf = 1; }
            else if (v === 2) {
              // Pounds his chest twice before he lets it out.
              const b = Math.max(0, 1 - Math.abs(t - 0.35) / 0.12), c = Math.max(0, 1 - Math.abs(t - 0.65) / 0.12);
              R = lerp3(DRAWN_R, CHEST_R, b); re = lerp(-1.8, -2.3, b); Lf = lerp3(MR(DRAWN_R), MR(CHEST_R), c); le = lerp(-1.8, -2.3, c); rf = 1; w = 20; z = 0.5;
              puff = 0.05;
            } else { R = [-0.5 - 0.6 * k, 0, -0.6 - 1.0 * k]; Lf = MR(R); re = le = -0.6; }
            tb = -0.3 * k; hxo = -0.6 * k; crouch = 0.04;
          } else if (t < 2.2) {
            if (v === 1) { R = SKY_R; Lf = MR(SKY_R); re = le = -0.2; rf = 1; } else { R = [-0.6, 0, -1.4]; Lf = [-0.6, 0, 1.4]; re = le = -1.3; }
            tb = 0.3; hxo = 0.15; crouch = 0.14; w = 14; z = 0.4; jitter = 0.012;
          } else { point = 0; tb = 0.08; w = 3.5; z = 0.55; }
          break;

        // ---- the beats ----
        case 'scan': {
          // Stops, shades his eyes (sometimes), and sweeps the base: hold left, snap right, hold, back.
          const off = side * (-0.95 * su(0.1, 0.17) + 1.9 * su(0.42, 0.5) - 0.95 * su(0.8, 0.9));
          hyo = off; tw = -0.3 * off; tb = 0.1; crouch = 0.05; headW = 8;
          if (v === 1) { Lf = BROW_L; le = -2.4; } else { Lf = BELT_L; }
          R = DOWN_R; re = -0.3;
          break;
        }
        case 'point':
          // Picks you out: draws the arm back, then jabs the finger straight at you.
          point = 0; pointLow = true; Lf = BELT_L;
          if (u < 0.25) { tb = 0.05; }
          else if (u < 0.42) { re = -1.0; tb = -0.05; w = 9; }
          else { tb = 0.18; crouch = 0.05; w = 20; z = 0.4; hxo = 0.08; eye = 1.8; }
          if (u > 0.85) { w = 4; }
          break;
        case 'peer':
          Lf = BROW_L; le = -2.4; R = [-0.5, 0, -0.1]; re = -0.25; tb = 0.5 * su(0, 0.3); crouch = 0.2 * su(0, 0.3); w = 4; z = 0.75;
          hr = 0.15 * side * su(0.3, 0.45); mirror = true;
          if (u > 0.85) { tb = 0.05; crouch = 0; }
          break;
        case 'taunt': {
          // Beats his chest, fists alternating, chest puffed and eyes burning.
          mirror = true; puff = 0.05; eye = 2; tb = -0.06; hxo = 0.1; w = 20; z = 0.5; rf = lf = 1;
          let a0 = 0, a1 = 0;
          for (let i = 0; i < 5; i++) { const c = Math.max(0, 1 - Math.abs(u - (0.2 + i * 0.13)) / 0.06); if (i % 2) a1 = Math.max(a1, c); else a0 = Math.max(a0, c); }
          const ready = su(0, 0.18) * (1 - su(0.85, 0.97));
          R = lerp3(DOWN_R, lerp3(DRAWN_R, CHEST_R, a0), ready); re = lerp(-0.3, lerp(-1.8, -2.3, a0), ready);
          Lf = lerp3(DOWN_L, lerp3(MR(DRAWN_R), MR(CHEST_R), a1), ready); le = lerp(-0.3, lerp(-1.8, -2.3, a1), ready);
          jitter = (a0 + a1) * 0.006;
          break;
        }
        case 'laugh': {
          // Head thrown back, shoulders heaving.
          const env = su(0.05, 0.2) * (1 - su(0.8, 1));
          hxo = -0.55 * env; tb = -0.15 * env + 0.035 * Math.sin(t * 21) * env; crouch = 0.03 + 0.015 * Math.abs(Math.sin(t * 10.5)) * env;
          R = BELLY_R; re = -1.5; Lf = MR(BELLY_R); le = -1.5; w = 9; z = 0.55;
          if (v === 1) { point = 0; pointLow = true; }
          if (v === 2) { R = [-0.4 + 0.3 * Math.sin(t * 10.5), 0, -0.25]; re = -0.3; tb += 0.2 * env; hxo = -0.3 * env; mirror = true; }
          break;
        }
        case 'salute':
          R = lerp3(DOWN_R, SALUTE_R, su(0.08, 0.22) * (1 - su(0.85, 0.95))); re = -2.2 * su(0.08, 0.22) * (1 - su(0.85, 0.95));
          Lf = DOWN_L; le = -0.1; tb = -0.06; hxo = -0.15; puff = 0.03; w = 12; z = 0.6;
          break;
        case 'pose':
          puff = 0.045; tb = -0.08; hxo = -0.2; w = 4; z = 0.7;
          if (v === 0) { R = [-2.4, 0, -0.35]; re = -0.15; Lf = [-0.5, -0.8, -0.1]; le = -2.2; }
          else if (v === 1) { R = [-0.4, 0.9, 0.15]; re = -1.9; Lf = MR(R); le = -1.9; hxo = -0.3; }
          else { R = [-0.5, 0.8, 0.2]; re = -1.9; Lf = [0.15, 0, 0.3]; le = -0.5; tw = 0.25; }
          if (u > 0.88) { R = DOWN_R; Lf = DOWN_L; re = le = -0.3; }
          mirror = v !== 0;
          break;
        case 'feint':
          if (v === 0) {
            // The boot comes up as if to stomp... then mockery.
            R = [-0.35, 0, -1.1]; Lf = [-0.35, 0, 1.1]; re = le = -0.3; tb = -0.1; eye = 1.6; mirror = true;
            if (u > 0.5) { point = 0; pointLow = true; Lf = BELLY_R.map((q, i) => (i ? -q : q)); le = -1.5; }
            if (u > 0.62) { hxo = -0.45; tb = -0.12 + 0.03 * Math.sin(t * 20); }
          } else if (v === 1) {
            if (u < 0.25) { R = [-0.95, 0, -0.2]; Lf = [-0.95, 0, 0.2]; re = le = -0.15; tb = 0.7; crouch = 0.22; }
            else if (u < 0.55) { R = [-2.9, 0, -0.25]; re = -1.5; Lf = [-1.35, 0, 0.12]; le = -0.1; tw = 0.5; tb = -0.25; }
            else { R = [-2.2, 0, -0.3]; re = -1.2; rw = 0.45 * Math.sin(t * 14); Lf = BELT_L; hxo = -0.25; hyo = 0.12 * Math.sin(t * 9); }
            w = 9;
          } else {
            if (u < 0.5) { const k = su(0, 0.4); R = [-0.5 - 0.6 * k, 0, -0.6 - 1.0 * k]; Lf = MR(R); re = le = -0.6; hxo = -0.6 * k; tb = -0.3 * k; eye = 1 + 2 * k; }
            else { R = [-0.3, 0.5, -0.6]; re = -1.5; Lf = MR(R); le = -1.5; hyo = 0.15 * Math.sin(t * 8); hxo = -0.2; tb = 0; }
            w = 8;
          }
          break;
        case 'spin': {
          // The waist leads the turn, the arms fling out after it.
          const rem = L ? wrap(L.y1 - L.yaw) : 0;
          tw = -0.6 * clamp(rem, -1, 1); crouch = 0.06; tb = 0.1; w = 10; z = 0.45;
          R = [-0.5, 0, -0.7]; Lf = [-0.5, 0, 0.7]; re = le = -0.6; eye = 1.8;
          break;
        }
        case 'swat':
          reach = 0; reachAt = L ? [L.tx * RH.M, (L.tz || 0) * RH.M, L.ty * RH.M] : null;
          tw = u < 0.45 ? 0.45 : -0.55; tb = -0.25; w = u < 0.45 ? 7 : 18; z = 0.45; Lf = [-0.6, 0, 0.6]; le = -0.6; eye = 1.8;
          if (u > 0.7) { reach = -1; R = [-0.9, 0, 0.4]; re = -0.3; tw = -0.3; w = 4; }
          break;
        case 'kick': {
          // The arms counter the boot: back on the kicking side, forward on the other.
          const k = upFoot || 1, cock = su(0, 0.4) * (1 - su(0.4, 0.52)), hit = su(0.4, 0.52) * (1 - su(0.7, 0.95));
          R = lerp3(DOWN_R, cock > hit ? [-0.9, 0, -0.4] : [0.6, 0, -0.35], Math.max(cock, hit)); re = -0.5;
          Lf = lerp3(DOWN_L, cock > hit ? [0.5, 0, 0.35] : [-1.0, 0, 0.45], Math.max(cock, hit)); le = -0.5;
          tb = 0.1 * cock - 0.18 * hit; tw = 0.15 * cock - 0.25 * hit; w = hit > 0.2 ? 18 : 8; z = 0.5;
          if (k < 0) { [R, Lf] = [MR(Lf), MR(R)]; tw = -tw; }
          break;
        }
        case 'stumble':
          // A lurch forward, arms flung out, then he hauls himself upright.
          if (u < 0.45) { tb = 0.4; crouch = 0.1; R = [-1.2, 0, -1.3]; Lf = [-0.9, 0, 1.4]; re = le = -0.3; w = 13; z = 0.32; hxo = 0.25; jitter = 0.01; }
          else if (u < 0.7) { tb = -0.12; crouch = 0.06; R = [-0.6, 0, -0.8]; Lf = [-0.6, 0, 0.8]; w = 9; z = 0.4; }
          else { tb = 0.05; w = 4; R = DOWN_R; Lf = BELT_L; re = -0.3; }
          mirror = true;
          break;
        case 'pound':
          // Crouch, hop, and the landing.
          if (u < 0.3) { crouch = 0.16; tb = 0.3; R = [0.6, 0, -0.3]; Lf = [0.6, 0, 0.3]; re = le = -0.3; w = 8; }
          else if (u < 0.52) { crouch = 0; tb = -0.12; R = SKY_R; Lf = MR(SKY_R); re = le = -0.5; rf = lf = 1; w = 14; z = 0.5; }
          else if (u < 0.75) { crouch = 0.22; tb = 0.45; R = [-0.9, 0, -0.5]; Lf = [-0.9, 0, 0.5]; re = le = -0.1; rf = lf = 1; w = 20; z = 0.33; hxo = 0.3; }
          else { tb = 0.08; w = 3.5; z = 0.55; }
          eye = 2;
          break;
        default: {
          // Everything in src/leadershow.js: it names only what differs from standing there.
          const m = this.showPose && L ? this.showPose(L, act, { t, T, u, v, side, sm, su, lerp, lerp3, MR, sw, upFoot }) : null;
          if (m) ({ tw = tw, tb = tb, tl = tl, crouch = crouch, eye = eye, w = w, z = z, R = R, re = re, Lf = Lf, le = le, rw = rw, lw = lw, rf = rf, lf = lf, point = point, pointLow = pointLow,
            reach = reach, reachAt = reachAt, hxo = hxo, hyo = hyo, hr = hr, jitter = jitter, mirror = mirror, puff = puff, headW = headW } = m);
        }
      }
      if (this.eyeFlare) eye = Math.max(eye, 1 + this.eyeFlare);
      if (mirror && side < 0) {
        [R, Lf] = [MR(Lf), MR(R)]; [re, le] = [le, re]; [rw, lw] = [lw, rw]; [rf, lf] = [lf, rf];
        tw = -tw; tl = -tl; hr = -hr; hyo = -hyo;
        if (point >= 0) point = 1 - point;
        if (reach === 0 || reach === 1) reach = 1 - reach;
      }

      // Life on top of it all.
      const am = this.ambient(game, L, act, dt);
      tb += am.tb; tl += am.tl; tw += am.tw; hxo += am.hxo; puff += am.puff; rw += am.rw; jitter += am.jit;
      // Weight, momentum and follow-through, whatever he is doing (src/leadershow.js).
      const nat = this.natural ? this.natural(L, act, dt, sw, tw, tb) : null;
      if (nat) { tb += nat.tb; tl += nat.tl; puff += nat.puff; rw += nat.rw; lw += nat.lw; re += nat.re; le += nat.le; hyo += nat.hyo; }

      // Springs: frame-rate independent, with a touch of overshoot on the quick moves.
      this.spr('tw', tw + (act === 'dormant' ? this.twD : 0), w, z, dt); this.spr('tb', tb, w, z, dt); this.spr('tl', tl, w * 0.8, z, dt);
      this.spr('crouch', crouch, w, z, dt); this.spr('px', am.px + gaitPx, 4.5, 0.85, dt);
      this.spr('imp', 0, 8, 0.3, dt); this.spr('puff', puff, 3, 0.8, dt);
      this.spr('re', re, w * 1.1, z, dt); this.spr('le', le, w * 1.1, z, dt);
      this.spr('rw', rw, 16, 0.5, dt); this.spr('lw', lw, 16, 0.5, dt); this.spr('rf', rf, 10, 0.8, dt); this.spr('lf', lf, 10, 0.8, dt);
      pose.eye += (eye - pose.eye) * Math.min(1, dt * 6);

      // The body first, so the arm aim and the head can be worked out in its frame.
      const imp = pose.imp, tt = this.time;
      rig.pelvis.position.y = 0.95 - pose.crouch - 0.03 * imp;
      rig.pelvis.position.x = pose.px;
      // The hips turn and tip on their own; the chest above them stays where the pose wants it.
      const hip = this.hips, hy0 = hip ? hip.yaw : 0, hr0 = hip ? hip.roll : 0;
      rig.pelvis.position.z = hip ? hip.back : 0;
      rig.pelvis.rotation.set(0, hy0, hr0);
      rig.torso.rotation.set(pose.tb + 0.05 * imp + jitter * wob(tt, 0), pose.tw - hy0, pose.tl - hr0 + jitter * wob(tt, 4));
      if (this.chest) this.chest.scale.set(1 + pose.puff, 1 + pose.puff * 0.3, this.chestZ * (1 + pose.puff * 1.6));
      rig.root.updateMatrixWorld(true);

      const look = this.lookPoint(game, L);
      const aimArm = (arm, target) => {
        const sh = arm.shoulder, wv = new THREE.Vector3(target[0], target[1], target[2]);
        const from = sh.getWorldPosition(new THREE.Vector3());
        const dir = wv.sub(from).normalize();
        const inv = rig.torso.getWorldQuaternion(new THREE.Quaternion()).invert();
        dir.applyQuaternion(inv);
        return new THREE.Quaternion().setFromUnitVectors(this.down, dir);
      };
      let rq = Q(R[0], R[1], R[2]), lq = Q(Lf[0], Lf[1], Lf[2]);
      if (point >= 0 && look) {
        // Not straight at them: high, like on the plinth, over their heads (unless he means it).
        const d = Math.hypot(look[0] - this.x, look[2] - this.z);
        const tq = aimArm(rig.arms[point], [look[0], look[1] + (pointLow ? 1 : 6 + 0.12 * d), look[2]]);
        if (point === 0) { rq = tq; re = Math.min(0, re); } else { lq = tq; }
      }
      if (reach >= 0 && reachAt) {
        if (reach === 0 || reach === 2) rq = aimArm(rig.arms[0], reachAt);
        if (reach === 1 || reach === 2) lq = aimArm(rig.arms[1], reachAt);
      }
      const aw = Math.max(w, 4) * 1.05;
      this.sprQ(pose.rq, pose.rv, rq, aw, z, dt); this.sprQ(pose.lq, pose.lv, lq, aw * 0.92, z + 0.05, dt);
      rig.arms[0].shoulder.quaternion.copy(pose.rq); rig.arms[0].elbow.rotation.set(pose.re, 0, 0);
      rig.arms[1].shoulder.quaternion.copy(pose.lq); rig.arms[1].elbow.rotation.set(pose.le, 0, 0);
      for (let i = 0; i < 2; i++) {
        const hd = rig.arms[i].hand, f = i ? pose.lf : pose.rf;
        hd.rotation.set((i ? pose.lw : pose.rw) - 0.25 * f, 0, 0);
        hd.scale.set(1 + 0.05 * f, 1 - 0.14 * f, 1 + 0.05 * f);
      }

      if (this.shoulders) this.shoulders(dt);

      // The head finds its prey; whatever the neck cannot turn, the waist does when he stands still.
      let hy = 0, hx = 0.12;
      if (look) {
        const head = rig.head.getWorldPosition(new THREE.Vector3());
        const yawW = Math.atan2(look[0] - head.x, look[2] - head.z);
        const rel = wrap(yawW - this.ryaw - pose.tw);
        hy = clamp(rel, -1.15, 1.15);
        if (act === 'dormant') { const over = rel - hy; this.twD = clamp(this.twD + clamp(over * 0.4, -0.6, 0.6) * Math.min(1, dt), -0.7, 0.7); }
        const dh = look[1] - head.y, dd = Math.hypot(look[0] - head.x, look[2] - head.z);
        hx = clamp(-Math.atan2(dh, dd) - pose.tb, -0.7, 0.75);
      } else hx = 0.1 - pose.tb * 0.5;
      this.spr('hy', hy, headW, 0.8, dt); this.spr('hx', hx, headW, 0.8, dt);
      this.spr('hyo', hyo + am.sy, 22, 0.85, dt); this.spr('hxo', hxo + am.sx, 14, 0.75, dt); this.spr('hr', hr, 11, 0.45, dt);
      // After a blow the head holds level a moment while the chest nods under it.
      rig.head.rotation.set(pose.hx + pose.hxo - 0.035 * imp, pose.hy + pose.hyo, pose.hr);
      const flick = 0.85 + 0.15 * Math.sin(this.time * 1.3) + (pose.eye > 2 ? rnd(-0.2, 0.2) : 0);
      rig.eyeMat.color.setRGB(1, 0.18, 0.05).multiplyScalar(pose.eye * flick * (this.lid === undefined ? 1 : this.lid));
      // The sabre swings behind the hips' turns and the stride.
      const yawV = this.ryv;
      this.spr('sab', -0.1 * sw + clamp(yawV * 0.25, -0.5, 0.5) + 0.6 * (pose.v.crouch || 0) * 0.1, 6, 0.3, dt);
      rig.sabre.rotation.z = pose.sab;
      this.flapK = am.flap;
    }

    // Little things while he walks, on the view's own dice: a glance aside, a neck crack, a shrug
    // of the shoulders, fists clenching, a shake of the head, a tug at the cap's peak, a look back
    // over the shoulder, knuckles cracked, dust brushed off a shoulder board, a roll of the arms.
    fidget(dt, apply) {
      this.fidAt -= dt;
      if (!this.fid && this.fidAt <= 0) {
        const kinds = ['glance', 'glance', 'neck', 'shoulders', 'fists', 'shake', 'cap', 'back', 'knuckles', 'brush', 'roll'].concat(this.moreFidgets || []);
        let k = kinds[(Math.random() * kinds.length) | 0];
        if (k === this.lastFid) k = 'glance';
        this.lastFid = k;
        const dur = { glance: rnd(0.8, 1.6), neck: 1.6, cap: 1.5, back: rnd(1.6, 2.2), knuckles: 1.9, brush: 1.7, roll: 2.0, brow: 1.9, behind: 3.4, collar: 1.8, belt: 1.7, sky: 2.4, wrist: 2.1, count: 2.6 };
        this.fid = { k, t: 0, T: dur[k] || rnd(1.2, 1.8), s: Math.random() < 0.5 ? 1 : -1, cracked: 0 };
        this.fidAt = rnd(2.5, 6.5);
      }
      const f = this.fid;
      if (!f) return;
      f.t += dt;
      const u = clamp(f.t / f.T, 0, 1), env = smooth(u / 0.2) * (1 - smooth((u - 0.75) / 0.25));
      if (f.k === 'glance') apply({ hyo: 0.7 * f.s * env, hxo: -0.05 * env });
      else if (f.k === 'neck') {
        // Over to one side, crack, over to the other, crack.
        const a = u < 0.5 ? f.s * smooth(u / 0.3) : -f.s * smooth((u - 0.5) / 0.3);
        apply({ hr: 0.32 * a * (1 - smooth((u - 0.85) / 0.15)), hxo: 0.06 });
        if (u > 0.3 && !(f.cracked & 1)) { f.cracked |= 1; this.noise('lneck', 0.8); }
        if (u > 0.8 && !(f.cracked & 2)) { f.cracked |= 2; this.noise('lneck', 0.8); }
      } else if (f.k === 'shoulders') {
        const r = Math.sin(u * TAU * 1.5) * env;
        apply({ tb: -0.06 * env, R: [0.25 * r, 0, -0.25 - 0.15 * env], re: -0.4, Lf: [-0.25 * r, 0, 0.25 + 0.15 * env], le: -0.4 });
      } else if (f.k === 'fists') apply({ lf: env, tb: 0.03 * env });
      else if (f.k === 'shake') apply({ hyo: 0.22 * Math.sin(f.t * 13) * env, hxo: 0.08 * env });
      else if (f.k === 'cap') {
        // The left hand up to the peak, a tug down, the chin dipping with it.
        const tug = Math.max(0, Math.sin(Math.PI * clamp((u - 0.35) / 0.3, 0, 1)));
        apply({ Lf: [-0.15 - 1.95 * env, -0.45 * env, 0.35 + 0.15 * env], le: -0.3 - 2.0 * env, lw: 0.3 * env, hxo: 0.1 * tug, tb: 0.02 * tug });
      } else if (f.k === 'back') {
        // Turns from the waist to look behind him, holds, turns back.
        const e = smooth(u / 0.3) * (1 - smooth((u - 0.7) / 0.3));
        apply({ hyo: 0.95 * f.s * e, tw: 0.32 * f.s * e, hxo: -0.06 * e });
      } else if (f.k === 'knuckles') {
        // Fist in palm in front of the belt, a twist, a crack; the other hand.
        const r = Math.sin(u * TAU * 2) * env;
        apply({ R: [-0.55 * env, 0.75 * env, -0.12], re: -0.3 - 1.25 * env, Lf: [-0.55 * env, -0.75 * env, 0.12], le: -0.3 - 1.25 * env, rf: 1, lf: 0.5 * env, rw: 0.2 * r, hxo: 0.12 * env, tb: 0.03 * env });
        if (u > 0.45 && !(f.cracked & 1)) { f.cracked |= 1; this.noise('lneck', 0.6); }
        if (u > 0.68 && !(f.cracked & 2)) { f.cracked |= 2; this.noise('lneck', 0.6); }
      } else if (f.k === 'brush') {
        // The right hand flicks grit off the left shoulder board, the head turned to watch.
        const fl = Math.sin(f.t * 16) * env;
        apply({ R: [-1.0 * env, 0.95 * env, 0.25 * env], re: -0.3 - 2.0 * env, rw: 0.35 * fl, hyo: 0.4 * env, hxo: 0.12 * env });
      } else if (f.k === 'roll') {
        // Rolls his shoulders, arms hanging heavy, chest lifting.
        const a = Math.sin(u * TAU * 2), b = Math.cos(u * TAU * 2);
        apply({ R: [0.2 * a * env, 0, -0.18 - 0.12 * env * (0.5 + 0.5 * b)], re: -0.25, Lf: [0.2 * a * env, 0, 0.18 + 0.12 * env * (0.5 + 0.5 * b)], le: -0.25, tb: -0.05 * env * (0.5 + 0.5 * a), hxo: -0.15 * env });
      } else if (this.showFidget) this.showFidget(f, u, env, apply);
      if (u >= 1) this.fid = null;
    }

    // Two-bone legs onto the sim's feet; the coat panels follow the thighs.
    legs(dt) {
      const rig = this.rig;
      dt = dt || 1 / 60;
      // Heel and toe: a foot peels off the ground toe-last as it rises and comes down heel-first.
      const floor = Math.min(this.feet[0].y, this.feet[1].y);
      for (let i = 0; i < 2; i++) {
        const h = this.feet[i].y - floor, vy = (h - this.footH[i]) / Math.max(dt, 1e-3);
        this.footH[i] = h;
        const up = smooth((h - 0.4) / 2.2) * (1 - smooth((h - 9) / 6));
        const want = up * clamp(vy * 0.03, -0.32, 0.42);
        const w = 14, c = 2 * 0.75 * w;
        const n = Math.max(1, Math.ceil(dt * 120)), hh = dt / n;
        for (let j = 0; j < n; j++) { this.footAV[i] += (w * w * (want - this.footA[i]) - c * this.footAV[i]) * hh; this.footA[i] += this.footAV[i] * hh; }
      }
      rig.root.updateMatrixWorld(true);
      const inv = this.tmpM.copy(rig.root.matrixWorld).invert();
      const L1 = 0.45, L2 = 0.42, ANK = 0.083;
      const loc = this.feet.map((f) => f.clone().applyMatrix4(inv));
      // Low enough that both feet can be reached.
      let py = rig.pelvis.position.y;
      for (let i = 0; i < 2; i++) {
        const leg = rig.legs[i], l = loc[i];
        const dx = l.x - leg.hip.position.x - rig.pelvis.position.x, dz = l.z - rig.pelvis.position.z;
        const need = l.y + ANK + Math.sqrt(Math.max(0, (L1 + L2 - 0.012) ** 2 - dx * dx - dz * dz));
        py = Math.min(py, need);
      }
      rig.pelvis.position.y = py;
      // The hips may be turned and tipped: solve each leg in their own frame, and turn the boot back so it stays planted.
      const pq = this.tmpQ.copy(rig.pelvis.quaternion).invert(), pyaw = rig.pelvis.rotation.y, proll = rig.pelvis.rotation.z;
      for (let i = 0; i < 2; i++) {
        // Roll the leg's plane sideways (z), then solve the two bones in that plane (x).
        const leg = rig.legs[i], l = loc[i];
        const q = this.tmpV.set(l.x - rig.pelvis.position.x, l.y + ANK - py, l.z - rig.pelvis.position.z).applyQuaternion(pq);
        const dx = q.x - leg.hip.position.x, dy = q.y, dz = q.z;
        const side = clamp(Math.atan2(dx, -dy), -0.5, 0.5);
        const h = Math.hypot(dx, dy);
        const D = clamp(Math.hypot(h, dz), 0.2, L1 + L2 - 0.001);
        const phi = Math.atan2(dz, h);
        const off = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
        const bend = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
        const thigh = phi + off;
        leg.hip.rotation.set(-thigh, 0, side, 'ZXY');
        leg.knee.rotation.set(bend, 0, 0);
        leg.ankle.rotation.set(thigh - bend + this.footA[i], -pyaw, -side - proll, 'XYZ');
        leg.thigh = thigh;
      }
      this.cloth(dt);
    }

    // The coat's four skirt panels as heavy pendulums hung from the belt: they lag behind the body's
    // starts and stops, swing on after it, flutter, and flare when he drops or spins. The legs push
    // them: no thigh, knee or boot ever passes through the cloth (each panel is held at least as far
    // out as the leg needs at every height the skirt covers).
    cloth(dt) {
      const rig = this.rig, c = rig.coat, S = rig.S, THREE = this.THREE, tm = this.time;
      const st = this.clothSt || (this.clothSt = { a: [0, 0, 0, 0], v: [0, 0, 0, 0], last: null, vel: new THREE.Vector3(), tmpA: new THREE.Vector3(), p: new THREE.Vector3(), m: new THREE.Matrix4() });
      // Pelvis acceleration along his facing, in m/s^2.
      const pw = rig.pelvis.getWorldPosition(st.tmpA);
      const fyaw = this.ryaw, fwdX = Math.sin(fyaw), fwdZ = Math.cos(fyaw);
      let acc = 0;
      if (st.last && dt > 0) {
        const vx = (pw.x - st.last.x) / dt, vz = (pw.z - st.last.z) / dt;
        const ax = (vx - st.vel.x) / dt, az = (vz - st.vel.z) / dt;
        st.vel.set(vx, 0, vz);
        acc = clamp(ax * fwdX + az * fwdZ, -40, 40);
      }
      st.last = (st.last || new THREE.Vector3()).copy(pw);

      // How far out each panel must hang to clear the legs: front panels (c2 over his left leg, c3
      // over his right) may swing no further back than this, back panels (c0 left, c1 right) no
      // further forward.
      const lim = [-Infinity, -Infinity, Infinity, Infinity]; // c0, c1: at least; c2, c3: at most
      const clr = rig.clear;
      if (clr) {
        const piv = clr.pivot - 0.95; // pivot in pelvis space
        const at = (arr, rho) => {
          if (rho <= arr[0].rho) return arr[0];
          for (let k = 1; k < arr.length; k++) if (rho <= arr[k].rho) { const a = arr[k - 1], b = arr[k], f = (rho - a.rho) / (b.rho - a.rho); return { th: a.th + (b.th - a.th) * f, w: a.w + (b.w - a.w) * f }; }
          return null; // below the hem
        };
        for (let i = 0; i < 2; i++) {
          const leg = rig.legs[i];
          leg.hip.updateMatrix(); leg.knee.updateMatrix(); leg.ankle.updateMatrix();
          const fi = i ? 2 : 3, bi = i ? 0 : 1, F = clr.front[i], B = clr.back[i];
          for (let k = 1; k <= 14; k++) {
            // Down the thigh (radius of the breeches) then the shin (the boot's shaft).
            const onShin = k > 7, u = onShin ? (k - 7) / 7 : k / 7, r = (onShin ? 0.088 : 0.1) - 0.012 * u;
            st.p.set(0, onShin ? -0.42 * u : -0.45 * u, 0);
            if (onShin) st.p.applyMatrix4(leg.knee.matrix);
            st.p.applyMatrix4(leg.hip.matrix);
            const dy = piv - st.p.y, dz = st.p.z, rho = Math.hypot(dy, dz);
            if (rho < 0.08) continue;
            const th = Math.atan2(dz, dy), pad = Math.asin(Math.min(1, r / rho));
            const f = at(F, rho), b = at(B, rho);
            // (Cloth turned by a moves through w * a: it is blended with the belt above.)
            // Just under the belt the coat is stitched to the body and rides up over the thigh like a
            // real one; the panels answer only for the cloth below that.
            if (f && f.w > 0.6) lim[fi] = Math.min(lim[fi], (f.th - th - pad) / f.w);
            if (b && b.w > 0.6) lim[bi] = Math.max(lim[bi], (b.th - th + pad) / b.w);
          }
        }
      }

      // Flutter and flare on top of hanging straight; the front panels lift forward (negative), the
      // back ones back (positive).
      const pv = this.pose.v;
      const flare = clamp(Math.abs(pv.crouch || 0) * 0.35 + Math.abs(pv.tw || 0) * 0.06 + Math.abs(this.ryv || 0) * 0.12, 0, 0.4);
      const fl = (i) => { const p = this.flapPh[i]; return (0.018 * Math.sin(tm * 1.7 * p[2] + p[0]) + 0.012 * Math.sin(tm * 4.3 * p[2] + p[1])) * this.flapK + flare; };
      const L = 0.5 * S, w = 2.6, z = 0.22;
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
      for (let i = 0; i < 4; i++) {
        const front = i >= 2, target = front ? -fl(i) : fl(i);
        let a = st.a[i], v = st.v[i];
        for (let k = 0; k < n; k++) {
          // Gravity's pull back to the target, light damping, and the push of the body's acceleration
          // (he lurches forward, the cloth swings back).
          v += (w * w * (target - a) - 2 * z * w * v + acc / L) * h;
          a += v * h;
          if (front && a > Math.max(lim[i], -0.85)) { a = Math.max(lim[i], -0.85); if (v > 0) v *= -0.15; }
          if (!front && a < Math.min(lim[i], 0.75)) { a = Math.min(lim[i], 0.75); if (v < 0) v *= -0.15; }
        }
        a = clamp(a, -1.25, 1.1);
        st.a[i] = a; st.v[i] = v;
        c[i].g.rotation.x = st.a[i];
      }
    }

    // The beam and what is in his hand.
    effects(game, L, dt) {
      const THREE = this.THREE, rig = this.rig, M = RH.M;
      // Beam.
      const on = L && L.beam;
      this.spot.visible = !!on;
      for (const b of this.beams) b.visible = !!on;
      if (on) {
        this.beamT += dt;
        const spot = new THREE.Vector3(L.beam.x * M, 0.08, L.beam.y * M);
        [-1, 1].forEach((sx, i) => {
          const eye = rig.head.localToWorld(new THREE.Vector3(sx * 0.036, 0.113, 0.1));
          const d = spot.clone().sub(eye), len = d.length();
          const b = this.beams[i];
          b.position.copy(eye);
          b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
          const w = 1 + 0.25 * Math.sin(this.time * 60 + i);
          b.children[0].scale.set(0.16 * w, len, 0.16 * w);
          b.children[1].scale.set(0.6 * w, len, 0.6 * w);
        });
        this.spot.position.copy(spot);
        this.spot.scale.setScalar(RH.LEADER_R.beam * M * (0.9 + 0.2 * Math.sin(this.time * 40)));
        // Burning ground, sparks and smoke where it touches.
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * TAU;
          this.sparks.add(spot.x, 0.2, spot.z, Math.cos(a) * rnd(2, 9), rnd(2, 9), Math.sin(a) * rnd(2, 9), { color: 0xff6020, life: rnd(0.2, 0.6), len: 0.08 });
        }
        this.glows.add(spot.x, 0.4, spot.z, 0, 1, 0, { color: 0xff3010, size: 2.6, end: 0.2, life: 0.25 });
        this.smoke.add(spot.x + rnd(-1, 1), 0.5, spot.z + rnd(-1, 1), rnd(-0.5, 0.5), rnd(2, 4), rnd(-0.5, 0.5), { color: 0x1e1a18, size: 1.5, end: 6, life: 2.5, alpha: 0.6, drag: 0.6 });
        if ((this.scorchT = (this.scorchT || 0) - dt) <= 0) { this.scorchT = 0.07; this.fx.decal(spot.x, 0.03, spot.z, 0, 1, 0, rnd(2.5, 3.5), true); }
        this.fx.light(spot.x, 1.5, spot.z, 0xff2010, 30, 0.06);
      } else this.beamT = 0;

      // What is in his right hand.
      let want = '';
      if (L && L.act === 'throw' && L.t >= 0.9 && L.t < 2.3) want = L.carry || 'jet';
      if (L && L.act === 'snatch' && L.t >= 0.6 && L.t < 1.6 && L.carry) want = 'jet';
      if (this.showHand && L) want = this.showHand(L, want);
      if (this.carried && this.carried.type !== want) { this.carried.root.parent.remove(this.carried.root); this.carried = null; }
      if (want && !this.carried) {
        const root = this.model(want);
        const holder = new THREE.Group();
        holder.scale.setScalar(1 / rig.S);
        holder.add(root);
        // Held by the middle, nose out to the side.
        root.rotation.set(0, Math.PI / 2, want === 'jet' ? 0.4 : 0);
        root.position.set(0, -1.5, 0);
        rig.arms[0].grip.add(holder);
        this.carried = { type: want, root: holder };
        if (L.act === 'throw') this.dust(this.x + Math.cos(Math.PI / 2 - this.yaw) * 12, 0, this.z + Math.sin(Math.PI / 2 - this.yaw) * 12, 30, 8, 3, 3);
      }
      // Grit falling off him while he moves; steam venting from the cracks after he wakes.
      if (L && L.act !== 'dormant' && Math.random() < dt * 6) {
        const p = rig.torso.localToWorld(new THREE.Vector3(rnd(-0.2, 0.2), rnd(0, 0.5), rnd(-0.1, 0.1)));
        this.sparks.add(p.x, p.y, p.z, rnd(-1, 1), 0, rnd(-1, 1), { color: 0x8a7a60, life: 2.5, len: 0.15 });
      }
      if (this.roarCharge) {
        const p = rig.head.localToWorld(new THREE.Vector3(0, 0.05, 0.12));
        this.glows.add(p.x, p.y, p.z, rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.5, 0.5), { color: 0xff4020, size: 1.2, end: 0.1, life: 0.3 });
      }
    }

    // Thrown jets, tanks and bombs in the air; wrecks burning where they fell.
    things(game, L, dt) {
      const M = RH.M;
      const live = new Set();
      for (const o of (L && L.thrown) || []) {
        live.add(o.id);
        let f = this.flying.get(o.id);
        if (!f) {
          f = { root: this.model(o.type), type: o.type, axis: new this.THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize() };
          this.scene.add(f.root);
          this.flying.set(o.id, f);
        }
        f.root.position.set(o.x * M, o.z * M, o.y * M);
        if (this.showThrown && this.showThrown(o, f, dt)) continue;
        if (o.type === 'bomb') {
          // Bombs fall nose first along their path.
          const vz = o.vz - RH.LEADER_G * o.t;
          const yaw = Math.atan2(o.vy, o.vx), pitch = Math.atan2(vz, Math.hypot(o.vx, o.vy));
          f.root.rotation.set(0, -yaw, pitch, 'YZX');
          this.smoke.add(f.root.position.x, f.root.position.y, f.root.position.z, 0, 0, 0, { color: 0x8a8070, size: 0.6, end: 2.2, life: 1.2, alpha: 0.4, drag: 1 });
        } else {
          f.root.quaternion.setFromAxisAngle(f.axis, o.t * (o.spin || 2));
          const p = f.root.position;
          this.smoke.add(p.x, p.y, p.z, rnd(-1, 1), rnd(0, 1), rnd(-1, 1), { color: 0x2a2624, size: 2, end: 6, life: 2, alpha: 0.6, drag: 1 });
          this.glows.add(p.x, p.y, p.z, 0, 0, 0, { color: 0xff6a20, size: 2.2, end: 0.3, life: 0.25 });
        }
      }
      for (const [id, f] of this.flying) {
        if (live.has(id)) continue;
        // Gone without a landing report (a guest that missed it): drop it where it is.
        if (!SMALL[f.type]) this.wrecks.push({ root: f.root, t: 0, x: f.root.position.x, z: f.root.position.z });
        else this.scene.remove(f.root);
        this.flying.delete(id);
      }
      for (let i = this.wrecks.length - 1; i >= 0; i--) {
        const w = this.wrecks[i];
        w.t += dt;
        if (Math.random() < dt * 12) {
          this.glows.add(w.x + rnd(-2, 2), rnd(0.5, 2), w.z + rnd(-2, 2), rnd(-0.5, 0.5), rnd(1, 3), rnd(-0.5, 0.5), { color: 0xff7020, size: rnd(1.2, 2.4), end: 0.2, life: rnd(0.4, 0.8) });
          this.smoke.add(w.x + rnd(-1.5, 1.5), 1.5, w.z + rnd(-1.5, 1.5), rnd(-0.5, 0.5), rnd(2, 4), rnd(-0.5, 0.5), { color: 0x221e1c, size: 2, end: 9, life: 4, alpha: 0.7, drag: 0.5, gravity: -0.2 });
        }
        if (w.t > 14) w.root.position.y -= dt * 0.8;
        if (w.t > 17) { this.scene.remove(w.root); this.wrecks.splice(i, 1); }
      }
    }
  }

  RH.LeaderView = LeaderView;
  RH.leaderSmall = SMALL;

  // ---- sounds ----
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    // Only his voice, booms, beam and waking carry map-wide; body noises (steps, grinds) stay loud-class.
    const HUGE = { lyeet: 1, lwake: 1, lroar: 1, lroarwarn: 1, lboom: 1, lbeam: 1, lbeamwarn: 1, lland: 1, limpact: 1, lstomp: 1, lquake: 1, lfissure: 1, lleap: 1 };
    const place = (snd, ev, ear, reach) => {
      // Shared distance model (src/audio.js); a giant carries far, his small noises less so.
      return RH.spatial(ev, ear, reach >= 6000 ? (HUGE[ev.type] ? RH.audioRange.huge : RH.audioRange.loud) : { ref: 800, max: 6000 }, null, false);
    };
    const LS = {
      lwake(v, pan, dl) { this.wet = 0.5; this.tone(0.7 * v, 5, 38, 30, 'sawtooth', pan, dl, 1.5); this.hiss(0.4 * v, 4, 300, 'lowpass', pan, 0, dl); },
      lcrack(v, pan, dl) { this.wet = 0.5; for (let i = 0; i < 8; i++) this.hiss(0.5 * v, 0.15, 1800 + Math.random() * 2000, 'bandpass', pan, 2, dl + i * 0.07 + Math.random() * 0.05); this.tone(0.8 * v, 1.2, 60, 25, 'sine', pan, dl); },
      lland(v, pan, dl) { this.wet = 0.6; this.tone(1 * v, 2.2, 50, 16, 'sine', pan, dl); this.hiss(0.9 * v, 1.8, 400, 'lowpass', pan, 0, dl); this.hiss(0.4 * v, 0.2, 2500, 'lowpass', pan, 0, dl); },
      lstep(v, pan, dl) { this.wet = 0.45; this.tone(0.85 * v, 0.9, 58, 22, 'sine', pan, dl); this.hiss(0.5 * v, 0.7, 300, 'lowpass', pan, 0, dl); this.tone(0.2 * v, 0.25, 180, 60, 'triangle', pan, dl); },
      llift(v, pan, dl) { this.tone(0.12 * v, 0.9, 140, 90, 'sawtooth', pan, dl, 0.3); },
      lstomp(v, pan, dl) { this.wet = 0.6; this.tone(1 * v, 1.8, 46, 14, 'sine', pan, dl); this.hiss(1 * v, 1.4, 500, 'lowpass', pan, 0, dl); this.hiss(0.5 * v, 0.15, 3000, 'lowpass', pan, 0, dl); this.tone(0.4 * v, 0.4, 120, 40, 'square', pan, dl); },
      lwarn(v, pan, dl, ev) { if (ev.kind === 'stomp' || ev.kind === 'throw') this.tone(0.12 * v, 0.6, 440, 430, 'square', pan, 0); },
      lswipe(v, pan, dl) { this.hiss(0.7 * v, 0.7, 700, 'bandpass', pan, 1.2, dl + 0.1); this.tone(0.3 * v, 0.6, 90, 40, 'sawtooth', pan, dl + 0.1); },
      lswat(v, pan) { this.hiss(0.8 * v, 0.2, 2000, 'lowpass', pan); this.tone(0.6 * v, 0.3, 120, 50, 'sine', pan); },
      lgrab(v, pan, dl) { this.wet = 0.4; this.tone(0.3 * v, 1.2, 70, 45, 'sawtooth', pan, dl, 0.2); this.hiss(0.4 * v, 0.6, 1200, 'bandpass', pan, 2, dl); },
      llob(v, pan, dl) { this.hiss(0.45 * v, 1.2, 600, 'bandpass', pan, 1, dl); },
      limpact(v, pan, dl) { this.wet = 0.5; this.hiss(1 * v, 0.15, 3500, 'lowpass', pan, 0, dl); this.tone(1 * v, 1.4, 60, 18, 'sine', pan, dl); this.hiss(0.8 * v, 2, 500, 'lowpass', pan, 0, dl + 0.02); for (let i = 0; i < 6; i++) this.hiss(0.08 * v, 0.06, 2000 + Math.random() * 3000, 'bandpass', pan, 3, dl + 0.4 + Math.random()); },
      lboom(v, pan, dl) { this.wet = 0.45; this.hiss(0.9 * v, 0.12, 3500, 'lowpass', pan, 0, dl); this.tone(0.85 * v, 1, 70, 22, 'sine', pan, dl); this.hiss(0.6 * v, 1.4, 600, 'lowpass', pan, 0, dl + 0.02); },
      lroarwarn(v, pan) { this.hiss(0.4 * v, 1, 900, 'bandpass', pan, 0.8); this.tone(0.25 * v, 1, 60, 110, 'sawtooth', pan, 0, 0.8); },
      lroar(v, pan, dl) {
        this.wet = 0.7;
        for (const [f, g] of [[55, 0.6], [82, 0.45], [110, 0.35], [165, 0.2]]) this.tone(g * v, 2.4, f, f * 0.6, 'sawtooth', pan, dl, 0.15);
        this.hiss(0.9 * v, 2.2, 700, 'lowpass', pan, 0, dl);
        this.hiss(0.5 * v, 1.2, 2200, 'bandpass', pan, 0.7, dl);
      },
      lbeamwarn(v, pan) { this.tone(0.25 * v, 1.2, 200, 1400, 'sawtooth', pan, 0, 1.1); },
      lbeam(v, pan) { this.tone(0.3 * v, 3.2, 95, 90, 'sawtooth', pan, 0, 0.05); this.tone(0.2 * v, 3.2, 1900, 1700, 'square', pan, 0, 0.05); this.hiss(0.35 * v, 3.2, 3000, 'bandpass', pan, 1.5); },
      lcatch(v, pan, dl) { this.wet = 0.4; this.hiss(0.9 * v, 0.5, 1500, 'bandpass', pan, 0.8, dl); this.tone(0.6 * v, 0.8, 160, 50, 'square', pan, dl); this.tone(0.5 * v, 1.2, 70, 25, 'sine', pan, dl); },
      lbeat(v, pan, dl) { this.wet = 0.55; this.tone(0.75 * v, 0.6, 64, 38, 'sine', pan, dl); this.hiss(0.45 * v, 0.14, 800, 'lowpass', pan, 0, dl); this.tone(0.25 * v, 0.25, 150, 70, 'square', pan, dl); this.tone(0.12 * v, 0.9, 420, 400, 'triangle', pan, dl + 0.01); },
      lpound(v, pan, dl) { this.wet = 0.7; this.tone(1 * v, 2.6, 44, 12, 'sine', pan, dl); this.hiss(1 * v, 2.2, 360, 'lowpass', pan, 0, dl); this.hiss(0.5 * v, 0.2, 2600, 'lowpass', pan, 0, dl); for (let i = 0; i < 5; i++) this.hiss(0.1 * v, 0.1, 1500 + Math.random() * 2500, 'bandpass', pan, 3, dl + 0.3 + Math.random() * 0.8); },
      lkick(v, pan, dl) { this.wet = 0.4; this.tone(0.7 * v, 0.7, 80, 30, 'sine', pan, dl); this.tone(0.3 * v, 0.6, 310, 280, 'square', pan, dl, 0.002); this.hiss(0.6 * v, 0.4, 1400, 'lowpass', pan, 0, dl); },
      llaugh(v, pan, dl, ev) {
        // A huge, slow 'ho, ho, ho' through a throat of bronze.
        this.wet = 0.7;
        const n = ev && ev.k < 1 ? 2 : 4;
        for (let i = 0; i < n; i++) {
          const d = dl + i * 0.36, f = 78 - i * 5;
          this.tone(0.4 * v, 0.32, f, f * 0.8, 'sawtooth', pan, d, 0.04);
          this.tone(0.22 * v, 0.32, f * 2, f * 1.6, 'sawtooth', pan, d, 0.04);
          this.hiss(0.25 * v, 0.28, 520, 'bandpass', pan, 2, d);
        }
      },
      lswish(v, pan, dl) { this.hiss(0.6 * v, 0.6, 600, 'bandpass', pan, 1.4, dl); this.tone(0.2 * v, 0.5, 110, 50, 'sawtooth', pan, dl); },
      lgrind(v, pan, dl) { this.wet = 0.5; this.hiss(0.22 * v, 0.9, 240, 'bandpass', pan, 4, dl); this.tone(0.15 * v, 1, 44, 38, 'sawtooth', pan, dl, 0.4); },
      lrumble(v, pan, dl) { this.wet = 0.6; this.tone(0.3 * v, 2, 36, 30, 'sawtooth', pan, dl, 0.7); this.hiss(0.3 * v, 1.8, 180, 'lowpass', pan, 0, dl); this.hiss(0.08 * v, 1.2, 900, 'bandpass', pan, 5, dl + 0.3); },
      lcrumble(v, pan, dl) { for (let i = 0; i < 5; i++) this.hiss(0.1 * v, 0.05, 2200 + Math.random() * 2500, 'bandpass', pan, 4, dl + i * 0.06 + Math.random() * 0.1); },
      lneck(v, pan, dl) { this.wet = 0.5; for (let i = 0; i < 3; i++) this.hiss(0.35 * v, 0.05, 1800 + i * 600, 'bandpass', pan, 3, dl + i * 0.05); this.tone(0.3 * v, 0.3, 90, 50, 'square', pan, dl); this.hiss(0.15 * v, 0.6, 260, 'bandpass', pan, 4, dl); },
      lleap(v, pan, dl, ev) { this.wet = 0.55; this.hiss((ev && ev.small ? 0.5 : 0.8) * v, 0.9, 500, 'bandpass', pan, 0.8, dl); this.tone(0.6 * v, 0.7, 70, 34, 'sawtooth', pan, dl, 0.08); this.tone(0.5 * v, 0.5, 52, 30, 'sine', pan, dl); },
      lyeet(v, pan, dl) { this.wet = 0.7; this.hiss(0.9 * v, 2.4, 700, 'bandpass', pan, 0.7, dl); for (const [f, g] of [[70, 0.5], [104, 0.35]]) this.tone(g * v, 2.2, f, f * 1.8, 'sawtooth', pan, dl, 0.15); },
      lquakewarn(v, pan) { this.tone(0.3 * v, 1.6, 50, 120, 'sawtooth', pan, 0, 1.2); this.hiss(0.3 * v, 1.4, 260, 'lowpass', pan, 0); },
      lquake(v, pan, dl, ev) {
        this.wet = 0.75;
        for (let i = 0; i < ((ev && ev.n) || 3); i++) { const d = dl + i * ((ev && ev.gap) || 0.55); this.tone((1 - i * 0.2) * v, 2.2, 42, 12, 'sine', pan, d); this.hiss((0.9 - i * 0.2) * v, 1.6, 380, 'lowpass', pan, 0, d); }
        this.hiss(0.5 * v, 0.2, 2600, 'lowpass', pan, 0, dl);
      },
      lfissure(v, pan, dl, ev) {
        this.wet = 0.6;
        const d0 = dl + ((ev && ev.delay) || 0.6), T = ev ? Math.min(2.6, ev.len / ev.speed) : 1.8;
        this.tone(0.9 * v, 0.9, 60, 24, 'sine', pan, dl); this.hiss(0.7 * v, 0.5, 600, 'lowpass', pan, 0, dl);
        this.tone(0.5 * v, T + 0.6, 38, 30, 'sawtooth', pan, d0, 0.3); this.hiss(0.6 * v, T + 0.4, 320, 'lowpass', pan, 0, d0);
        for (let i = 0; i < 10; i++) this.hiss(0.15 * v, 0.08, 1500 + Math.random() * 2500, 'bandpass', pan, 3, d0 + Math.random() * T);
      },
      lstage(v) { this.wet = 0.6; this.tone(0.45 * v, 3, 49, 49, 'sawtooth', 0, 0, 0.4); this.tone(0.35 * v, 3, 73.5, 73.5, 'sawtooth', 0, 0, 0.4); for (let i = 0; i < 3; i++) this.tone(0.7 * v, 0.6, 70, 30, 'sine', 0, 0.9 + i * 0.5); },
    };
    // More of both in src/leadershow.js.
    RH.leaderSounds = { LS, HUGE };
    const NEAR = { lwarn: 1, lswat: 1, llift: 1, lcrumble: 1, lneck: 1 };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !this.on || !game || !game.leader) return;
      const base = quiet ? 0.2 : 1;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      // The view's own little noises (grinds, crumbles, his neck) join this frame's events.
      const own = RH.leaderNoise && RH.leaderNoise.length ? RH.leaderNoise.splice(0) : null;
      for (const ev of own ? events.concat(own) : events) {
        const fn = LS[ev.type];
        if (!fn) continue;
        let v = base, pan = 0, dl = 0;
        this.mf = 0; this.wet = 0.2;
        if (ev.type !== 'lstage' && ear && ev.x !== undefined) {
          const s = place(this, ev, ear, NEAR[ev.type] ? 1500 : 6000);
          v *= s.gain; pan = s.pan; dl = s.delay; this.mf = s.mf;
          if (ev.type === 'lwarn' && Math.hypot(ev.x - ear.x, ev.y - ear.y) > ev.r + 400) continue;
        }
        fn.call(this, v * (ev.v || 1), pan, dl, ev);
      }
    };
  }

  // ---- HUD: banners, warnings and the minimap ----
  if (RH.Hud) {
    const H = RH.Hud.prototype, origConsume = H.consume;
    H.consume = function (game, names) {
      origConsume.call(this, game, names);
      if (!game.leader) return;
      for (const e of game.events) {
        for (const pane of this.panes) {
          const me = game.players[pane.id];
          // A new wave shows on the wave bar under the score, not as a banner.
          if (e.type === 'lyeet') {
            if (e.from === pane.id) this.banner(pane, 'Yeeted', 'The Leader flies · throw him again', 2);
            else { pane.toast = 'The Leader is thrown across the base'; pane.toastT = 2; }
          } else if (e.type === 'lcatch' && e.id === pane.id) this.banner(pane, 'Caught', 'He tore your jet out of the sky', 2);
          else if (e.type === 'lact' && me && me.alive && game.leader.target === pane.id) {
            const say = { throw: 'He is throwing at you', bombs: 'Bombs incoming', beam: 'His eyes are on you · run', roar: 'Brace', stomp: 'Get out from under his boot', swipe: 'Duck out of his reach', quake: 'Jump the shockwaves', fissure: 'The ground splits toward you · step aside' }[e.act] || (RH.leaderSay || {})[e.act];
            if (say) { pane.toast = say; pane.toastT = 1.8; }
          }
        }
      }
    };
    RH.Hud.layers.push(function (pane, game, me, g) {
      const L = game.leader;
      if (!L) return;
      const P = this._lp || (this._lp = {}), Q = this._lq || (this._lq = {});
      g.strokeStyle = 'rgba(255,40,20,.9)'; g.lineWidth = 1.5;
      const ring = (x, y, r) => { this.mapXY(pane, x, y, P); if (!this.mapIn(P, this.mapLen(pane, r) + 4)) return; g.beginPath(); g.arc(P.x, P.y, Math.max(3, this.mapLen(pane, r)), 0, TAU); g.stroke(); };
      if (L.act === 'stomp' && !L.did) ring(L.tx, L.ty, RH.LEADER_R.stomp);
      for (const o of L.thrown) ring(o.gx, o.gy, RH.leaderLandR(o.type));
      if (RH.leaderMarks) for (const m of RH.leaderMarks) if (m.draw) m.draw(this, pane, g, P, Q, ring);
      if (L.beam) { this.mapXY(pane, L.beam.x, L.beam.y, P); g.fillStyle = '#ff2010'; g.beginPath(); g.arc(P.x, P.y, 3, 0, TAU); g.fill(); }
      if (L.quakes) for (const q of L.quakes) { const r = q.t * RH.LEADER_QUAKE.speed; if (r > 0) { g.strokeStyle = 'rgba(255,130,40,.85)'; ring(q.x, q.y, r); } }
      if (L.fis) {
        this.mapXY(pane, L.fis.x0, L.fis.y0, P); this.mapXY(pane, L.fis.x0 + L.fis.ux * L.fis.len, L.fis.y0 + L.fis.uy * L.fis.len, Q);
        g.strokeStyle = 'rgba(255,60,20,.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(P.x, P.y); g.lineTo(Q.x, Q.y); g.stroke();
      }
      // Him: a big dark-red figure mark, held at the frame when he is off the window.
      this.mapXY(pane, L.x, L.y, P);
      this.mapEdge(P, 8);
      g.fillStyle = L.act === 'dormant' ? 'rgba(120,90,60,.9)' : '#b01810';
      g.strokeStyle = '#0c0a09'; g.lineWidth = 2;
      g.beginPath(); g.arc(P.x, P.y, 6, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#ffcc40'; g.fillRect(P.x - 2.5, P.y - 1.5, 2, 2); g.fillRect(P.x + 0.5, P.y - 1.5, 2, 2);
    });
  }
})(globalThis.RH = globalThis.RH || {});
