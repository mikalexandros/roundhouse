// Smile Dog: a pickup that is not a weapon. Walk over it and a husky with a wide human grin comes to
// heel for 40 seconds. It trots beside its owner, picks the nearest fighter it can see and goes for
// them in leaps: a jumpscare lunge with the grin wide open. The bite itself is small; what hurts is
// the bleeding it leaves (damage over time, credited to the owner) and the shove that throws the
// victim around. It never touches its owner. After 40 s it is gone in a puff of red.
// Where the water is too deep to stand in (the cinema's flood, src/tide.js) it swims, and leaps out of it.
// Sim side only (the match, bots and the wire); the look, sound and HUD live in src/smileview.js.
(function (RH) {
  'use strict';
  if (!RH.Game) return;
  const P = RH.Game.prototype;
  const LIFE = 40;          // seconds a dog stays
  const SIGHT = 480;        // 12 m: how far it notices a victim
  const RUN = 335;          // a bit quicker than a fighter (7% slower than it was)
  const LUNGE_R = 250;      // leaps from this close
  const LUNGE_T = 0.42;     // seconds in the air
  const LUNGE_CD = 1.6;     // between leaps
  const BITE = 6;           // direct damage
  const BLEED_RATE = 7;     // damage a second while bleeding
  const BLEED_ADD = 4.5;    // seconds of bleeding per bite (about 31 damage)
  const BLEED_MAX = 7.5;    // stacking cap
  const BLEED_TICK = 0.35;
  const SHOVE = 540, SHOVE_UP = 210;
  const G = 1500;           // the dog's own gravity, snappier than a fighter's
  const DOG_R = 18;
  const MAX_LEAPS = 2;      // attacks before it dies
  const FLOAT = 21;         // deeper than this over its paws and they leave the floor: the back awash, the head out
  const PADDLE = 0.66;      // share of its running pace left when it swims
  const STROKE = 80;        // way between two strokes that are heard
  const SMILE = { name: 'Smile Dog', LIFE, SIGHT, BITE, BLEED_RATE, BLEED_ADD, LUNGE_R, LUNGE_T, LUNGE_CD, FLOAT };

  // Floor under a point (crate tops, steps): the same rule a fighter's feet use.
  P.petFloor = function (x, y, z) {
    let floor = 0;
    for (const o of this.solids()) {
      if (o.dead || o.base > 0) continue;
      if (o.height > z + 20 || (o.height > RH.STAND_H && z < o.height - 1)) continue;
      const b = o.bbox;
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      if (!(o.circle ? RH.hypot(x - o.x, y - o.y) < o.r : RH.pointInPts(x, y, o.pts))) continue;
      floor = Math.max(floor, o.height);
    }
    for (const r of this.roofs || []) {
      const top = RH.roofTop(r, x, y);
      if (top !== null && z >= top - 20) floor = Math.max(floor, top);
    }
    return floor;
  };

  // The water over the floor, and how high it carries a dog's paws (-Infinity where it is dry).
  P.petWater = function () { return this.waterLevel ? this.waterLevel() : 0; };
  P.petAfloat = function () { const lv = this.petWater(); return lv > 0 ? lv - FLOAT : -Infinity; };
  // Into the water, or out of it. vz: the speed up or down it had before a floor stopped it.
  P.petSplash = function (d, vz) {
    const lv = this.petWater(), wet = lv > 2 && lv - d.z > 3;
    if (wet === !!d.wet) return;
    d.wet = wet;
    if (wet ? vz < -110 : vz > 140) this.emit('splash', { x: d.x, y: d.y, z: lv, k: RH.clamp(Math.abs(vz) / 620, 0.15, 0.8) });
  };

  // Who a dog may go for: anyone alive and reachable but its owner (every match is free-for-all).
  P.petPrey = function (d, q) {
    return q.alive && q.id !== d.owner && !(q.flyT > 0) && !(q.bone > 0) && !(q.goo > 0) && !(this.shielded && this.shielded(q));
  };

  // Picking one up: a new dog, or the one already at heel gets its 40 s back.
  P.summonPet = function (p) {
    const pets = this.pets || (this.pets = []);
    const old = pets.find((d) => d.owner === p.id);
    if (old && !(old.vapT > 0)) { old.t = LIFE; old.leaps = 0; this.emit('smile', { x: old.x, y: old.y, z: old.z, id: p.id, pet: old.id, again: true }); return old; }
    const a = p.aim + Math.PI * 0.75;
    const d = { id: (this.nextPetId = (this.nextPetId || 0) + 1), owner: p.id, x: p.x + Math.cos(a) * 50, y: p.y + Math.sin(a) * 50, z: Math.max(p.z, this.petAfloat()), vx: 0, vy: 0, vz: 0, yaw: p.aim, state: 0, t: LIFE, target: -1, cd: 0.8, lungeT: 0, bit: false, run: 0 };
    const q = { x: d.x, y: d.y, z: d.z, veh: -1 };
    this.collide(q); d.x = q.x; d.y = q.y;
    pets.push(d);
    this.emit('smile', { x: d.x, y: d.y, z: d.z, id: p.id, pet: d.id });
    return d;
  };

  // state: 0 at heel / idle, 1 running, 2 in the leap.
  P.stepPets = function (dt) {
    const pets = this.pets;
    if (!pets || !pets.length) return;
    for (let i = pets.length - 1; i >= 0; i--) {
      const d = pets[i], owner = this.players[d.owner];
      d.t -= dt;
      if (d.t <= 0) { pets.splice(i, 1); this.emit('smilegone', { x: d.x, y: d.y, z: d.z, id: d.owner, pet: d.id }); continue; }
      // Turning to cloud (src/spirit.js): it stands and wonders where its feet went, and then there is no dog.
      if (d.vapT > 0) {
        d.vapT -= dt; d.t = Math.max(d.t, 1); d.target = -1; d.state = 0;
        const k = Math.exp(-dt * 7); d.vx *= k; d.vy *= k;
        this.petMove(d, dt);
        if (d.vapT <= 0) { pets.splice(i, 1); this.emit('vapdog', { x: d.x, y: d.y, z: d.z, id: d.owner, pet: d.id }); }
        continue;
      }
      d.cd = Math.max(0, d.cd - dt);
      if (d.state === 2) { this.petLeap(d, dt); continue; }
      // Keep the victim while it stays in reach and in sight; else the nearest one in sight.
      let tgt = d.target >= 0 ? this.players[d.target] : null;
      if (tgt && (!this.petPrey(d, tgt) || RH.hypot(tgt.x - d.x, tgt.y - d.y) > SIGHT * 1.4)) tgt = null;
      if (!tgt) {
        let best = SIGHT;
        for (const q of this.players) {
          if (!this.petPrey(d, q)) continue;
          const r = RH.hypot(q.x - d.x, q.y - d.y);
          if (r < best && this.lineClear(d.x, d.y, q.x, q.y)) { best = r; tgt = q; }
        }
        if (tgt && tgt.id !== d.target) this.emit('smilegrowl', { x: d.x, y: d.y, z: d.z, id: d.owner, pet: d.id, victim: tgt.id });
      }
      d.target = tgt ? tgt.id : -1;
      let gx, gy, speed;
      if (tgt) {
        const dx = tgt.x - d.x, dy = tgt.y - d.y, r = RH.hypot(dx, dy) || 1;
        if (r < LUNGE_R && d.cd <= 0 && Math.abs(tgt.z - d.z) < 120 && this.lineClear(d.x, d.y, tgt.x, tgt.y)) {
          // Leap where the victim will be, a little past them so the jaws arrive at speed.
          const lx = tgt.x + tgt.vx * LUNGE_T * 0.7 - d.x, ly = tgt.y + tgt.vy * LUNGE_T * 0.7 - d.y, lr = RH.hypot(lx, ly) || 1;
          const reach = Math.max(lr + 30, 120);
          d.vx = (lx / lr) * reach / LUNGE_T; d.vy = (ly / lr) * reach / LUNGE_T;
          // (A swimmer hangs below the surface the dog comes down on: aimed any lower, the leap would end short.)
          d.vz = 0.5 * G * LUNGE_T + (Math.max(tgt.z, this.petAfloat()) - d.z) / LUNGE_T;
          d.state = 2; d.lungeT = 0; d.bit = false; d.yaw = Math.atan2(ly, lx);
          d.leaps = (d.leaps || 0) + 1;
          this.emit('smilelunge', { x: d.x, y: d.y, z: d.z + 30, id: d.owner, pet: d.id, victim: tgt.id });
          this.noise(d.x, d.y, d.owner, 400);
          continue;
        }
        gx = tgt.x; gy = tgt.y; speed = RUN;
      } else if (owner && owner.alive) {
        // Heel: a spot just behind the owner's shoulder.
        const a = owner.aim + Math.PI * 0.72;
        gx = owner.x + Math.cos(a) * 60; gy = owner.y + Math.sin(a) * 60;
        const r = RH.hypot(gx - d.x, gy - d.y);
        // Lost far behind (round a wall): it blinks back to heel.
        if (r > 1100) {
          this.emit('smilegone', { x: d.x, y: d.y, z: d.z, id: d.owner, pet: d.id, blink: true });
          const q = { x: gx, y: gy, z: owner.z, veh: -1 }; this.collide(q);
          d.x = q.x; d.y = q.y; d.z = Math.max(owner.z, this.petAfloat()); d.vx = d.vy = 0;
          this.emit('smile', { x: d.x, y: d.y, z: d.z, id: d.owner, pet: d.id, again: true });
          continue;
        }
        speed = r < 30 ? 0 : Math.min(RUN, r * 3.2);
      } else { gx = d.x; gy = d.y; speed = 0; }
      const dx = gx - d.x, dy = gy - d.y, r = RH.hypot(dx, dy) || 1;
      // Slower the moment its paws lose the floor.
      const deep = this.petWater() - d.z, u = RH.clamp((deep - FLOAT + 3) / 2.5, 0, 1);
      if (u > 0) speed *= 1 - (1 - PADDLE) * u * u * (3 - 2 * u);
      const tx = (dx / r) * speed, ty = (dy / r) * speed;
      const k = Math.min(1, dt * 9);
      d.vx += (tx - d.vx) * k; d.vy += (ty - d.vy) * k;
      const sp = RH.hypot(d.vx, d.vy);
      d.state = sp > 40 ? 1 : 0;
      if (sp > 20) d.yaw = Math.atan2(d.vy, d.vx);
      else if (tgt) d.yaw = Math.atan2(tgt.y - d.y, tgt.x - d.x);
      d.run += sp * dt;
      const floor = this.petMove(d, dt), lv = this.petWater();
      if (lv - d.z > FLOAT - 4 && d.z > floor && Math.floor(d.run / STROKE) !== Math.floor((d.run - sp * dt) / STROKE)) this.emit('stroke', { x: d.x, y: d.y, z: lv });
    }
  };

  P.petMove = function (d, dt) {
    const q = { x: d.x + d.vx * dt, y: d.y + d.vy * dt, z: d.z, veh: -1 };
    this.collide(q);
    d.x = q.x; d.y = q.y;
    const floor = this.petFloor(d.x, d.y, d.z);
    if (d.state === 2) return floor;
    const lv = this.petWater(), v0 = d.vz;
    if (lv - FLOAT > floor) {
      // Afloat: the water carries it the more the deeper it lies in it, and swallows its bobbing.
      const sunk = RH.clamp((lv - d.z) / FLOAT, 0, 2);
      d.vz += (G * (sunk - 1) - 9 * Math.min(1, sunk) * d.vz) * Math.min(dt, 0.05);
      d.z += d.vz * dt;
      if (d.z <= floor) { d.z = floor; d.vz = 0; }
      this.petSplash(d, v0);
      return floor;
    }
    // On the ground: drop to the floor, hop up low steps.
    if (d.z > floor) { d.vz -= G * dt; d.z = Math.max(floor, d.z + d.vz * dt); }
    else d.z = floor;
    this.petSplash(d, v0);
    if (d.z <= floor) d.vz = 0;
    return floor;
  };

  P.petLeap = function (d, dt) {
    d.lungeT += dt;
    d.vz -= G * dt;
    d.z += d.vz * dt;
    // Over deep water the leap ends at the surface, or as far under it as the jaws need for someone down on the bottom.
    const floor = this.petMove(d, dt), prey = this.players[d.target];
    let afloat = this.petAfloat();
    if (!d.bit && prey && this.petPrey(d, prey)) afloat = Math.min(afloat, prey.z + 80);
    this.petSplash(d, d.vz);
    // The jaws: anyone it may bite who is under the leap (the chosen victim first).
    if (!d.bit) {
      const order = [this.players[d.target], ...this.players].filter(Boolean);
      for (const q of order) {
        if (!this.petPrey(d, q)) continue;
        if (RH.hypot(q.x - d.x, q.y - d.y) > RH.PLAYER_R + DOG_R + 14 || d.z > q.z + 90 || d.z + 30 < q.z) continue;
        this.petBite(d, q);
        break;
      }
    }
    if (d.z <= Math.max(floor, afloat) && d.vz < 0) {
      // It goes under a little and comes up again; a floor stops it dead.
      if (d.z > floor) d.vz *= 0.5; else { d.z = floor; d.vz = 0; }
      d.state = 0; d.cd = LUNGE_CD;
      d.vx *= 0.2; d.vy *= 0.2;
      this.emit('smileland', { x: d.x, y: d.y, z: d.z, id: d.owner, pet: d.id });
      // Two attacks and it is spent: gone in red smoke on the next step.
      if (d.leaps >= MAX_LEAPS) d.t = 0;
    }
  };

  P.petBite = function (d, q) {
    d.bit = true;
    const ux0 = q.x - d.x, uy0 = q.y - d.y, l = RH.hypot(ux0, uy0);
    // Straight through the victim along the leap when they are dead ahead.
    const ux = l > 4 ? ux0 / l : Math.cos(d.yaw), uy = l > 4 ? uy0 / l : Math.sin(d.yaw);
    const bitten = this.hurt(q, BITE, d.owner, ux, uy, 'smile', false, { part: 'torso', x: q.x - ux * 10, y: q.y - uy * 10, z: q.z + 50 });
    // The fright works through spawn shields too, the bleeding and the shove only on a real bite.
    this.emit('smilebite', { x: q.x, y: q.y, z: q.z + 50, id: q.id, from: d.owner, pet: d.id, dx: ux, dy: uy, bit: bitten });
    if (!bitten || !q.alive) { d.vx *= -0.3; d.vy *= -0.3; return; }
    q.bleedT = Math.min(BLEED_MAX, (q.bleedT || 0) + BLEED_ADD);
    q.bleedBy = d.owner;
    if (!(q.bleedTick > 0)) q.bleedTick = BLEED_TICK;
    // Thrown back and off the feet: steering takes a moment to win against this.
    q.vx += ux * SHOVE; q.vy += uy * SHOVE;
    q.vz = Math.max(q.vz, SHOVE_UP); q.ground = false;
    q.dashT = 0; q.charge = 0;
    // The dog springs back off the victim.
    d.vx = -ux * 160; d.vy = -uy * 160; d.vz = Math.max(d.vz, 240);
  };

  // Bleeding: small ticks for the owner, until the time runs out or the victim dies.
  P.stepBleed = function (dt) {
    for (const p of this.players) {
      if (!(p.bleedT > 0)) continue;
      if (!p.alive || this.over || (this.shielded && this.shielded(p))) { p.bleedT = 0; p.bleedBy = -1; p.bleedTick = 0; continue; }
      p.bleedT = Math.max(0, p.bleedT - dt);
      p.bleedTick = (p.bleedTick || BLEED_TICK) - dt;
      if (p.bleedTick > 0 && p.bleedT > 0) continue;
      const span = BLEED_TICK + Math.min(0, p.bleedTick);
      p.bleedTick = BLEED_TICK;
      const by = p.bleedBy >= 0 && this.players[p.bleedBy] ? p.bleedBy : p.id;
      // Spawn shields and sandbox stop it; a drop is shed now and then.
      this.hurt(p, BLEED_RATE * span, by, 0, 0, 'bleed', false, { part: 'torso', x: p.x, y: p.y, z: p.z + 40 });
      if (p.bleedT <= 0) { p.bleedBy = -1; p.bleedTick = 0; }
    }
  };

  // ---- on the wire ----
  const r2 = (v) => Math.round(v * 100) / 100;
  P.petPack = function () {
    return (this.pets || []).map((d) => [d.id, d.owner, r2(d.x), r2(d.y), r2(d.z), r2(d.vx), r2(d.vy), r2(d.vz), r2(d.yaw), d.state, r2(d.t), d.target, r2(d.lungeT), r2(d.run), r2(d.vapT || 0)]);
  };
  // A dog keeps its object from one snapshot to the next; between them src/networld.js moves it (t0: its clock as reported).
  P.petUnpack = function (a) {
    const old = this.pets || [];
    this.pets = a.map((o) => {
      const d = old.find((q) => q.id === o[0]) || { id: o[0] };
      d.owner = o[1]; d.x = o[2]; d.y = o[3]; d.z = o[4]; d.vx = o[5]; d.vy = o[6]; d.vz = o[7]; d.yaw = o[8]; d.state = o[9]; d.t = d.t0 = o[10]; d.target = o[11]; d.lungeT = o[12]; d.run = o[13]; d.vapT = d.vap0 = o[14] || 0;
      return d;
    });
  };

  RH.SMILE = SMILE;
})(globalThis.RH = globalThis.RH || {});
