// The Leader brought to life (the sim is src/leader.js): poses the articulated statue that
// src/basemap.js builds (two-bone legs that plant on the sim's footfalls, a coat that swings with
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

  class LeaderView {
    constructor(THREE, scene, kit, fx, arena, world) {
      this.THREE = THREE; this.scene = scene; this.kit = kit; this.fx = fx; this.arena = arena; this.world = world;
      const rig = (this.rig = world.leaderRig);
      world.watch = null;
      this.time = 0;
      this.x = rig.x; this.z = rig.z; this.h = rig.plinth; this.yaw = 0; this.seen = false;
      this.feet = [new THREE.Vector3(), new THREE.Vector3()];
      // Current pose, eased toward each frame's target.
      const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
      this.Q = Q;
      this.pose = { tw: 0, tb: 0, tl: 0, crouch: 0, hy: 0, hx: 0.12, rq: Q(-1.5, 0, -0.12), re: 0, lq: Q(-0.15, 0, 0.35), le: -1.4, eye: 1 };
      this.tmpQ = new THREE.Quaternion(); this.tmpV = new THREE.Vector3(); this.tmpM = new THREE.Matrix4();
      this.down = new THREE.Vector3(0, -1, 0);

      const soft = kit.texture(RH.art.puff(false));
      this.glows = RH.fxParticles(THREE, 1800, true, soft);
      this.smoke = RH.fxParticles(THREE, 3200, false, kit.texture(RH.art.smoke()), scene.userData.smokeLight || 1);
      this.sparks = RH.fxStreaks(THREE, 500);
      scene.add(this.smoke.points, this.glows.points, this.sparks.lines);

      this.rings = [];      // warning markers on the ground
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

    pointScale(s) {
      this.glows.material.uniforms.scale.value = s;
      this.smoke.material.uniforms.scale.value = s;
    }

    // ---- warning markers ----
    ring(x, z, r, life, kind, a) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      const color = kind === 'stomp' ? 0xff2a10 : kind === 'swipe' ? 0xff6a10 : 0xff2a10;
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
      const fill = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
      let edge, disc, grow;
      if (kind === 'swipe') {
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
        if (u >= 1) { this.scene.remove(r.g); for (const m of r.mats) m.dispose(); if (r.kind === 'swipe') r.g.children.forEach((c) => c.geometry.dispose()); this.rings.splice(i, 1); continue; }
        // The inner disc fills up as the blow comes; the edge pulses faster and faster.
        if (r.kind !== 'swipe') r.grow.scale.setScalar(Math.max(0.01, u));
        const pulse = 0.55 + 0.45 * Math.sin(r.t * (8 + u * 26));
        r.mats[0].opacity = 0.5 + 0.5 * pulse;
        r.mats[2].opacity = 0.25 + 0.25 * u;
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
        case 'lland':
          this.dust(x, 0, z, 90, 18, 4, 4);
          fx.wave(x, 0.15, z, 30, 0.9);
          fx.decal(x, 0.03, z, 0, 1, 0, 18, true);
          this.shake(game, x, z, 2.4, 160);
          break;
        case 'lstep': {
          // A footfall: a ring of dust, a scuffed crater, and the ground jumping.
          this.dust(x, 0, z, 26, 7, 1.5, 2.4);
          fx.wave(x, 0.12, z, 9, 0.45);
          if (Math.random() < 0.6) fx.decal(x, 0.03, z, 0, 1, 0, rnd(5, 7), true, undefined, 0.5, true);
          for (let i = 0; i < 14; i++) { const a = Math.random() * TAU; this.sparks.add(x, 0.3, z, Math.cos(a) * rnd(2, 8), rnd(2, 7), Math.sin(a) * rnd(2, 8), { color: 0x9a8a70, life: rnd(0.4, 1), len: 0.05 }); }
          this.shake(game, x, z, 0.9 * (e.k || 1), 110);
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
          break;
        case 'lwarn':
          this.ring(x, z, e.r * M, e.t, e.kind, e.a);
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
          if (f && f.type !== 'bomb') {
            f.root.position.set(x, 0.6, z);
            f.root.rotation.set(rnd(-0.4, 0.4), Math.random() * TAU, (Math.random() < 0.5 ? Math.PI : 0) + rnd(-0.3, 0.3));
            this.wrecks.push({ root: f.root, t: 0, x, z });
            this.flying.delete(e.oid);
          } else if (f) { this.scene.remove(f.root); this.flying.delete(e.oid); }
          break;
        }
        default: break;
      }
    }

    model(type) {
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
      this.eyeFlare = Math.max(0, (this.eyeFlare || 0) - dt * 0.8);
      this.roarCharge = Math.max(0, (this.roarCharge || 0) - dt);
      this.shakeK = Math.max(0, this.shakeK - dt * 2.5);
      this.fx.tremor = Math.max(this.fx.tremor && this.fx.tremorOwn !== this ? this.fx.tremor : 0, this.shakeK);
      this.fx.tremorOwn = this;

      // Where he stands; a guest eases toward the host's reports.
      const k = game.guest ? 1 - Math.exp(-dt * 10) : 1;
      if (L) {
        this.x += (L.x * M - this.x) * k; this.z += (L.y * M - this.z) * k; this.h += (L.z * M - this.h) * k;
        this.yaw += wrap((Math.PI / 2 - L.yaw) - this.yaw) * (1 - Math.exp(-dt * (L.act === 'dormant' ? 30 : 5)));
        L.feet.forEach((f, i) => {
          const v = this.feet[i], tx = f.x * M, ty = f.z * M, tz = f.y * M;
          if (!this.seen) v.set(tx, ty, tz); else v.set(v.x + (tx - v.x) * k, v.y + (ty - v.y) * k, v.z + (tz - v.z) * k);
        });
        this.seen = true;
      } else {
        // No sim yet (the menu behind the title): stand on the plinth.
        const fs = 0.15 * S;
        this.feet[0].set(this.x - fs, this.h, this.z); this.feet[1].set(this.x + fs, this.h, this.z);
      }
      rig.root.position.set(this.x, this.h, this.z);
      rig.root.rotation.set(0, this.yaw, 0);
      this.posture(game, L, dt);
      this.legs();
      this.effects(game, L, dt);
      this.things(game, L, dt);
    }

    // The point he is looking at, in world metres.
    lookPoint(game, L) {
      const M = RH.M;
      if (L && L.beam) return [L.beam.x * M, 0, L.beam.y * M];
      if (L && L.act === 'snatch' && L.t < 0.8) return [L.tx * M, (L.tz || 0) * M, L.ty * M];
      if (L && (L.act === 'stomp' || L.act === 'throw') && L.t < 1.6) return [L.tx * M, 0, L.ty * M];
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

    posture(game, L, dt) {
      const rig = this.rig, Q = this.Q, S = rig.S, pose = this.pose, THREE = this.THREE;
      const act = L ? L.act : 'dormant', t = L ? L.t : 0;
      // Targets for this frame.
      let tw = 0, tb = 0.03, tl = 0, crouch = 0, eye = 1, rate = 6;
      let rq = Q(-1.5, 0, -0.12), re = 0, lq = Q(-0.15, 0, 0.35), le = -1.4;
      let point = false, reach = null, headBack = 0, jitter = 0;
      // Stride: how far each foot is ahead of the body, for the arm swing.
      const fyaw = Math.PI / 2 - this.yaw, fx = Math.cos(fyaw), fz = Math.sin(fyaw);
      const ahead = (v) => (v.x - this.x) * fx + (v.z - this.z) * fz;
      const sw = clamp((ahead(this.feet[0]) - ahead(this.feet[1])) / 14, -1, 1);
      const lift = Math.max(this.feet[0].y, this.feet[1].y) - this.h;

      switch (act) {
        case 'dormant':
          break;
        case 'wake':
          if (t < 2.2) { jitter = 0.04 * smooth(t / 2.2); eye = 1 + t; }
          else { rq = Q(-0.6, 0, -0.45); lq = Q(-0.6, 0, 0.45); le = -0.4; tb = 0.15; crouch = 0.08 * Math.sin(Math.PI * smooth((t - 2.2) / 2.6)); eye = 2; }
          break;
        case 'walk':
          point = true;
          lq = Q(-0.45 * sw, 0, 0.14); le = -0.35 - 0.2 * Math.max(0, sw);
          tw = 0.1 * sw; tb = 0.08; crouch = 0.02 + lift * 0.002;
          break;
        case 'stomp':
          if (t < 1.45) { rq = Q(-0.35, 0, -1.15); lq = Q(-0.35, 0, 1.15); re = -0.3; le = -0.3; tb = -0.14; crouch = 0.04; }
          else if (t < 1.9) { rq = Q(-0.2, 0, -0.5); lq = Q(-0.2, 0, 0.5); re = -0.6; le = -0.6; tb = 0.35; crouch = 0.16; rate = 16; }
          else { point = true; tb = 0.1; crouch = 0.05; }
          eye = 1.6;
          break;
        case 'swipe':
          if (t < 1.1) { rq = Q(-1.15, 0, 0.75); re = -0.25; lq = Q(-0.5, 0, 0.6); le = -0.8; tw = 0.85 * smooth(t / 0.6); tb = 0.6; crouch = 0.2; }
          else if (t < 1.6) {
            const u = smooth((t - 1.1) / 0.45);
            rq = Q(-1.15 + 0.2 * u, 0, 0.75 - 2.4 * u); re = -0.1; lq = Q(-0.6, 0, 0.9); le = -0.6;
            tw = 0.85 - 1.8 * u; tb = 0.65; crouch = 0.22; rate = 22;
          } else { rq = Q(-0.9, 0, -1.3); tw = -0.6; tb = 0.3; crouch = 0.1; rate = 4; }
          eye = 1.6;
          break;
        case 'throw':
        case 'snatch': {
          const grab = act === 'throw' ? 0.9 : 0.7, rel = act === 'throw' ? 2.3 : 1.6;
          if (t < grab) {
            if (act === 'throw') { rq = Q(-0.95, 0, -0.2); lq = Q(-0.95, 0, 0.2); re = -0.15; le = -0.15; tb = 0.75; crouch = 0.24; }
            else { reach = true; lq = Q(-0.3, 0, 0.6); le = -0.5; tb = -0.3; crouch = 0.03; rate = 10; }
          } else if (t < rel) {
            const u = smooth((t - grab) / (rel - grab - 0.15));
            rq = Q(-1.2 - 1.75 * u, 0, -0.25); re = -1.5 * u; lq = Q(-1.35, 0, 0.12); le = -0.1; tw = 0.5 * u; tb = 0.2 - 0.45 * u; crouch = 0.06;
          } else if (t < rel + 0.45) {
            rq = Q(-0.85, 0, 0.35); re = -0.1; lq = Q(-0.3, 0, 0.5); le = -0.9; tw = -0.55; tb = 0.4; crouch = 0.12; rate = 24;
          } else { point = true; tb = 0.1; rate = 4; }
          eye = 1.5;
          break;
        }
        case 'bombs':
          if (t < 1.0) { lq = Q(-0.5, 0, -0.4); le = -1.9; rq = Q(-0.3, 0, -0.25); re = -0.4; tb = 0.1; }
          else if (t < 1.4) { const u = smooth((t - 1.0) / 0.4); rq = Q(0.7 - 0.2 * u, 0, -0.15); re = -0.2; lq = Q(-0.4, 0, -0.2); le = -1.2; tb = 0.2; crouch = 0.08; }
          else if (t < 1.8) { rq = Q(-1.8, 0, -0.15); re = -0.1; lq = Q(-0.4, 0, 0.4); le = -0.8; tb = 0.25; crouch = 0.06; rate = 20; }
          else { point = true; tb = 0.1; rate = 4; }
          eye = 1.5;
          break;
        case 'beam':
          rq = Q(-0.25, 0, -0.45); re = -0.7; lq = Q(-0.25, 0, 0.45); le = -0.7; tb = 0.14; crouch = 0.04;
          eye = t < 1.2 ? 1.5 + t * 2.5 : 5;
          jitter = t > 1.2 ? 0.006 : 0;
          break;
        case 'roar':
          if (t < 1.0) { const u = smooth(t / 0.9); rq = Q(-0.5 - 0.6 * u, 0, -0.6 - 1.0 * u); lq = Q(-0.5 - 0.6 * u, 0, 0.6 + 1.0 * u); re = -0.6; le = -0.6; tb = -0.3 * u; headBack = 0.6 * u; crouch = 0.04; }
          else if (t < 2.2) { rq = Q(-0.6, 0, -1.4); lq = Q(-0.6, 0, 1.4); re = -1.3; le = -1.3; tb = 0.3; headBack = -0.15; crouch = 0.14; rate = 14; jitter = 0.012; }
          else { point = true; tb = 0.08; rate = 4; }
          eye = 2.5;
          break;
        default: break;
      }
      if (this.eyeFlare) eye = Math.max(eye, 1 + this.eyeFlare);

      const e = 1 - Math.exp(-dt * rate);
      pose.tw += (tw - pose.tw) * e; pose.tb += (tb - pose.tb) * e; pose.tl += (tl - pose.tl) * e; pose.crouch += (crouch - pose.crouch) * e;
      pose.re += (re - pose.re) * e; pose.le += (le - pose.le) * e; pose.eye += (eye - pose.eye) * Math.min(1, dt * 6);

      // The body first, so the arm aim and the head can be worked out in its frame.
      rig.pelvis.position.y = 0.95 - pose.crouch;
      rig.torso.rotation.set(pose.tb + (jitter ? rnd(-jitter, jitter) : 0), pose.tw, pose.tl + (jitter ? rnd(-jitter, jitter) : 0));
      rig.root.updateMatrixWorld(true);

      // Aim the pointing arm (or the reaching one) by direction.
      const look = this.lookPoint(game, L);
      const aimArm = (arm, target) => {
        const sh = arm.shoulder, w = new THREE.Vector3(target[0], target[1], target[2]);
        const from = sh.getWorldPosition(new THREE.Vector3());
        const dir = w.sub(from).normalize();
        const inv = rig.torso.getWorldQuaternion(new THREE.Quaternion()).invert();
        dir.applyQuaternion(inv);
        return new THREE.Quaternion().setFromUnitVectors(this.down, dir);
      };
      if (point && look) {
        // Not straight at them: high, like on the plinth, over their heads.
        const tq = aimArm(rig.arms[0], [look[0], look[1] + 6 + 0.12 * Math.hypot(look[0] - this.x, look[2] - this.z), look[2]]);
        rq = tq; re = 0;
      }
      if (reach && L) rq = aimArm(rig.arms[0], [L.tx * RH.M, (L.tz || 0) * RH.M, L.ty * RH.M]);
      pose.rq.slerp(rq, e); pose.lq.slerp(lq, e);
      rig.arms[0].shoulder.quaternion.copy(pose.rq); rig.arms[0].elbow.rotation.set(pose.re, 0, 0);
      rig.arms[1].shoulder.quaternion.copy(pose.lq); rig.arms[1].elbow.rotation.set(pose.le, 0, 0);

      // The head finds its prey; whatever the neck cannot turn, the waist does when he stands still.
      let hy = 0, hx = 0.12;
      if (look) {
        const head = rig.head.getWorldPosition(new THREE.Vector3());
        const yawW = Math.atan2(look[0] - head.x, look[2] - head.z);
        const rel = wrap(yawW - this.yaw - pose.tw);
        hy = clamp(rel, -1.15, 1.15);
        if (act === 'dormant') { const over = rel - hy; pose.tw += clamp(over * 0.4, -0.6, 0.6) * Math.min(1, dt); }
        const dh = look[1] - head.y, dd = Math.hypot(look[0] - head.x, look[2] - head.z);
        hx = clamp(-Math.atan2(dh, dd) - pose.tb, -0.7, 0.75);
      }
      hx -= headBack;
      pose.hy += (hy - pose.hy) * Math.min(1, dt * 3); pose.hx += (hx - pose.hx) * Math.min(1, dt * 3);
      rig.head.rotation.set(pose.hx, pose.hy, 0);
      const flick = 0.85 + 0.15 * Math.sin(this.time * 1.3) + (pose.eye > 2 ? rnd(-0.2, 0.2) : 0);
      rig.eyeMat.color.setRGB(1, 0.18, 0.05).multiplyScalar(pose.eye * flick);
      rig.sabre.rotation.z = -0.1 * sw;
    }

    // Two-bone legs onto the sim's feet; the coat panels follow the thighs.
    legs() {
      const rig = this.rig;
      rig.root.updateMatrixWorld(true);
      const inv = this.tmpM.copy(rig.root.matrixWorld).invert();
      const L1 = 0.45, L2 = 0.42, ANK = 0.083;
      const loc = this.feet.map((f) => f.clone().applyMatrix4(inv));
      // Low enough that both feet can be reached.
      let py = rig.pelvis.position.y;
      for (let i = 0; i < 2; i++) {
        const leg = rig.legs[i], l = loc[i];
        const dx = l.x - leg.hip.position.x, dz = l.z;
        const need = l.y + ANK + Math.sqrt(Math.max(0, (L1 + L2 - 0.012) ** 2 - dx * dx - dz * dz));
        py = Math.min(py, need);
      }
      rig.pelvis.position.y = py;
      for (let i = 0; i < 2; i++) {
        // Roll the leg's plane sideways (z), then solve the two bones in that plane (x).
        const leg = rig.legs[i], l = loc[i];
        const dx = l.x - leg.hip.position.x, dy = l.y + ANK - py, dz = l.z;
        const side = clamp(Math.atan2(dx, -dy), -0.5, 0.5);
        const h = Math.hypot(dx, dy);
        const D = clamp(Math.hypot(h, dz), 0.2, L1 + L2 - 0.001);
        const phi = Math.atan2(dz, h);
        const off = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
        const bend = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
        const thigh = phi + off;
        leg.hip.rotation.set(-thigh, 0, side, 'ZXY');
        leg.knee.rotation.set(bend, 0, 0);
        leg.ankle.rotation.set(thigh - bend, 0, -side, 'XYZ');
        leg.thigh = thigh;
      }
      // Coat: front panels lift with a forward thigh, back panels with a thigh swung back.
      const c = rig.coat, th = rig.legs.map((g) => g.thigh || 0);
      c[2].g.rotation.x = -Math.max(0, th[1]) * 0.8; // front-left
      c[3].g.rotation.x = -Math.max(0, th[0]) * 0.8; // front-right
      c[0].g.rotation.x = Math.max(0, -th[1]) * 0.7; // back-left
      c[1].g.rotation.x = Math.max(0, -th[0]) * 0.7; // back-right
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
        if (f.type !== 'bomb') this.wrecks.push({ root: f.root, t: 0, x: f.root.position.x, z: f.root.position.z });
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

  // ---- sounds ----
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    const place = (snd, ev, ear, reach) => {
      const dx = ev.x - ear.x, dy = ev.y - ear.y, d = Math.sqrt(dx * dx + dy * dy);
      const rel = RH.wrapAngle(Math.atan2(dy, dx) - ear.aim);
      return { pan: Math.sin(rel) * 0.8 * Math.min(1, d / 150), gain: 1 / (1 + Math.pow(d / reach, 1.3)), delay: Math.min(1.4, d / 40 / 340), mf: d > reach ? Math.max(400, 16000 / (1 + d / reach)) : 0 };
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
      lstage(v) { this.wet = 0.6; this.tone(0.45 * v, 3, 49, 49, 'sawtooth', 0, 0, 0.4); this.tone(0.35 * v, 3, 73.5, 73.5, 'sawtooth', 0, 0, 0.4); for (let i = 0; i < 3; i++) this.tone(0.7 * v, 0.6, 70, 30, 'sine', 0, 0.9 + i * 0.5); },
    };
    const NEAR = { lwarn: 1, lswat: 1, llift: 1 };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !this.on || !game || !game.leader) return;
      const base = quiet ? 0.2 : 1;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const ev of events) {
        const fn = LS[ev.type];
        if (!fn) continue;
        let v = base, pan = 0, dl = 0;
        this.mf = 0; this.wet = 0.2;
        if (ev.type !== 'lstage' && ear && ev.x !== undefined) {
          const s = place(this, ev, ear, NEAR[ev.type] ? 1500 : 6000);
          v *= s.gain; pan = s.pan; dl = s.delay; this.mf = s.mf;
          if (ev.type === 'lwarn' && Math.hypot(ev.x - ear.x, ev.y - ear.y) > ev.r + 400) continue;
        }
        fn.call(this, v, pan, dl, ev);
      }
    };
  }

  // ---- HUD: banners, warnings and the minimap ----
  if (RH.Hud) {
    const H = RH.Hud.prototype, origConsume = H.consume, origPlan = H.plan;
    const STAGE = [
      ['The Leader awakens', 'Get away from the statue'],
      ['The Leader is angry', 'He throws jets now · watch the red rings'],
      ['Total war', 'Bombs and the burning gaze · nowhere is safe'],
    ];
    H.consume = function (game, names) {
      origConsume.call(this, game, names);
      if (!game.leader) return;
      for (const e of game.events) {
        for (const pane of this.panes) {
          const me = game.players[pane.id];
          if (e.type === 'lstage') { const s = STAGE[(e.stage || 1) - 1]; if (s) this.banner(pane, s[0], s[1], 3.2); }
          else if (e.type === 'lcatch' && e.id === pane.id) this.banner(pane, 'Caught', 'He tore your jet out of the sky', 2);
          else if (e.type === 'lact' && me && me.alive && game.leader.target === pane.id) {
            const say = { throw: 'He is throwing at you', bombs: 'Bombs incoming', beam: 'His eyes are on you · run', roar: 'Brace', stomp: 'Get out from under his boot', swipe: 'Duck out of his reach' }[e.act];
            if (say) { pane.toast = say; pane.toastT = 1.8; }
          }
        }
      }
    };
    H.plan = function (pane, game, me, foe) {
      origPlan.call(this, pane, game, me, foe);
      const L = game.leader;
      if (!L) return;
      const g = pane.g, a = this.arena;
      const k = Math.min(264 / a.w, 165 / a.h);
      g.save();
      g.translate(132, 82.5);
      g.strokeStyle = 'rgba(255,40,20,.9)'; g.lineWidth = 1.5;
      const ring = (x, y, r) => { g.beginPath(); g.arc(x * k, y * k, Math.max(3, r * k), 0, TAU); g.stroke(); };
      if (L.act === 'stomp' && !L.did) ring(L.tx, L.ty, RH.LEADER_R.stomp);
      for (const o of L.thrown) ring(o.gx, o.gy, o.type === 'bomb' ? RH.LEADER_R.bomb : RH.LEADER_R.throw);
      if (L.beam) { g.fillStyle = '#ff2010'; g.beginPath(); g.arc(L.beam.x * k, L.beam.y * k, 3, 0, TAU); g.fill(); }
      // Him: a big dark-red figure mark.
      const x = clamp(L.x * k, -128, 128), y = clamp(L.y * k, -78, 78);
      g.fillStyle = L.act === 'dormant' ? 'rgba(120,90,60,.9)' : '#b01810';
      g.strokeStyle = '#0c0a09'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#ffcc40'; g.fillRect(x - 2.5, y - 1.5, 2, 2); g.fillRect(x + 0.5, y - 1.5, 2, 2);
      g.restore();
    };
  }
})(globalThis.RH = globalThis.RH || {});
