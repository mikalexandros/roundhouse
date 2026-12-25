// The computer opponent at the army base: walks to a free machine, climbs in, and fights with
// it — drives a tank and lays the gun with the shell's drop, flies the jet off the runway and
// into gun and missile passes, flies a drone over to drop grenades, and fires the launcher at
// wherever it last knew the enemy to be. It still only knows what it has seen or heard.
(function (RH) {
  'use strict';
  if (!RH.Bot) return;
  const B = RH.Bot.prototype;
  const G = 392;

  // How much each machine appeals, by skill; easy bots stay out of the jet.
  const LIKE = {
    easy: { mgx: 1.2, tank: 1.3, jet: 0, drone: 0.4, tel: 0.7 },
    normal: { mgx: 1.6, tank: 1.6, jet: 1.3, drone: 0.6, tel: 1.0 },
    hard: { mgx: 1.9, tank: 1.8, jet: 1.7, drone: 0.7, tel: 1.2 },
  };

  const origDecide = B.decide;
  B.decide = function (me, foe, seen, see) {
    origDecide.call(this, me, foe, seen, see);
    const game = this.game;
    if (!game.vehicles || !game.vehicles.length || me.veh >= 0) return;
    if ((this.vehBan || 0) > game.time) return;
    const like = LIKE[this.skillName] || LIKE.normal;
    let best = null;
    for (const v of game.vehicles) {
      if (!v.alive || v.driver >= 0 || !like[v.kind]) continue;
      if (v.kind === 'jet' && (!v.ground || Math.abs(v.speed) > 100)) continue;
      if (v.kind === 'drone' && !v.docked) continue;
      if (v.kind === 'mgx' && !v.ground) continue;
      if (v.kind === 'tel' && !v.loaded) continue;
      const d = RH.hypot(v.x - me.x, v.y - me.y);
      const travel = d / RH.SPEED;
      let score = like[v.kind] * (v.hp / v.maxHp) / (0.6 + travel / 4);
      // A foe close by and in sight: no time for a long walk.
      if (see && RH.hypot(seen.x - me.x, seen.y - me.y) < 500) score *= 0.4;
      if (v.side !== me.id % 2) score *= 0.8;
      // The Red Comet is worth a longer walk than the plain jets.
      if (v.comet) score *= 1.25;
      if (v.kind === 'tel' && (!seen.alive || RH.hypot(seen.x - v.x, seen.y - v.y) < 1200)) score *= 0.4;
      if (!best || score > best.score) best = { kind: 'vehicle', id: 'v' + v.id, vid: v.id, x: v.x, y: v.y, score };
    }
    const cur = this.goal;
    if (best && (!cur || best.score > cur.score * 0.9 || (cur.kind === 'vehicle' && cur.vid === best.vid))) {
      if (!cur || cur.kind !== 'vehicle' || cur.vid !== best.vid) { this.path = this.quest = null; this.pathTimer = 0; }
      this.goal = best;
    }
  };

  const origGoalDone = B.goalDone;
  B.goalDone = function () {
    const g = this.goal;
    if (g && g.kind === 'vehicle') {
      const v = this.game.vehicles[g.vid];
      return !v || !v.alive || (v.driver >= 0 && v.driver !== this.id);
    }
    return origGoalDone.call(this);
  };

  const origSteer = B.steer;
  B.steer = function (me, seen, see, dt) {
    const g = this.goal;
    if (g && g.kind === 'vehicle') {
      const v = this.game.vehicles[g.vid];
      if (v) return this.follow(me, v.x, v.y, null, dt);
    }
    return origSteer.call(this, me, seen, see, dt);
  };

  const origUpdate = B.update;
  B.update = function (dt) {
    const game = this.game, me = game.players[this.id];
    if (!game.vehicles || !game.vehicles.length) return origUpdate.call(this, dt);
    if (me.alive && me.veh >= 0) return this.drive(dt);
    this.inVeh = null;
    origUpdate.call(this, dt);
    // At the machine: E.
    const g = this.goal;
    if (me.alive && g && g.kind === 'vehicle') {
      const near = game.vehNear(me);
      if (near && near.id === g.vid) {
        this.vehPulse = !this.vehPulse;
        me.input.swap = this.vehPulse;
        me.input.fire = false;
      }
    }
  };

  // ---- In a machine ---------------------------------------------------------------------------
  B.drive = function (dt) {
    const game = this.game, me = game.players[this.id], inp = me.input;
    const v = game.vehicles[me.veh];
    this.watchScore();
    if (!this.inVeh || this.inVeh.vid !== v.id) this.inVeh = { vid: v.id, t: 0, stuck: 0, back: 0, pulse: {}, fired: 0, score0: me.score };
    const st = this.inVeh;
    st.t += dt;
    // Eyes in a tank or launcher are up in the hatch, not at a standing person's height.
    const lift = v.kind === 'tank' || v.kind === 'tel' ? 50 : 0, z0 = me.z;
    me.z += lift;
    const foe = this.pickTarget(me, dt);
    const seen = this.sense(me, foe, dt);
    me.z = z0;
    const see = this.visible;
    inp.fire = inp.ads = inp.jump = inp.dash = inp.cycle = inp.reload = inp.slot1 = inp.slot2 = false;
    inp.swap = false;
    // Where the enemy really is when seen: their machine if they are in one.
    const fv = foe.alive && foe.veh >= 0 ? game.vehicles[foe.veh] : null;
    const tgt = seen.alive ? {
      x: see && fv ? fv.x : seen.x, y: see && fv ? fv.y : seen.y, z: see && fv ? fv.z : seen.z,
      vx: see ? (fv ? fv.vx : foe.vx) : 0, vy: see ? (fv ? fv.vy : foe.vy) : 0, vz: see && fv ? fv.vz : 0, veh: see ? fv : null, age: seen.age,
    } : null;
    // Wrecked or done: out.
    // Bored: nothing seen for a long while, or a jet with nothing left to shoot.
    if (see) st.seenT = st.t;
    const bored = st.t - (st.seenT || 0) > 45 && st.t > 60;
    const dry = v.kind === 'jet' && v.ammo < 30 && v.missiles === 0 && v.bombs === 0;
    // A jet that has found nothing to kill in two minutes: punch out and fight on foot.
    const futile = v.kind === 'jet' && st.t > 120 && me.score === st.score0;
    const bail = bored || dry || futile || v.hp < v.maxHp * 0.14 || (v.kind === 'tel' && !v.loaded && v.missile < 0 && st.t > 3) || (v.kind === 'drone' && v.battery < 6);
    if (bail && st.t > 1 && !(v.kind === 'jet' && !v.ground && v.z < 600)) {
      this.vehBan = game.time + (bored ? 25 : 8);
      this.press('swap');
      if (v.kind === 'tel') this.vehBan = game.time + 20;
      return;
    }
    const fn = this['drive_' + v.kind];
    if (fn) fn.call(this, me, v, tgt, see, dt);
  };

  // One-frame presses for edge-triggered controls.
  B.press = function (key) {
    const st = this.inVeh, me = this.game.players[this.id];
    st.pulse[key] = !st.pulse[key];
    me.input[key] = st.pulse[key];
  };

  // Throttle and turn (hull-relative) into the camera-relative move vector the sim expects.
  function setDrive(inp, fwd, turn) {
    const c = Math.cos(inp.aim), s = Math.sin(inp.aim);
    inp.mx = c * fwd - s * turn;
    inp.my = s * fwd + c * turn;
    inp.hullDrive = true;
  }

  // Ground machines: follow a path toward (tx, ty), backing out when stuck.
  B.groundTo = function (me, v, tx, ty, dt, stopAt) {
    const st = this.inVeh;
    const d = RH.hypot(tx - v.x, ty - v.y);
    if (d < stopAt) return [0, 0];
    let dir = [tx - v.x, ty - v.y];
    if (this.nav) {
      st.pathT = (st.pathT || 0) - dt;
      // (A part of the search at a time, driving on along the old way meanwhile: see follow in src/bot.js.)
      if (!st.quest && (!st.path || st.pathT <= 0)) { st.quest = this.nav.seek(this.game, v.x, v.y, tx, ty, null, this.vehDesk || (this.vehDesk = this.nav.desk())); st.pathT = 1.2; }
      if (st.quest && this.nav.search(st.quest, st.path ? 4000 : 12000)) { st.path = this.nav.route(st.quest, v.x, v.y, true); st.quest = null; }
      if (st.path) {
        while (st.path.length > 1 && RH.hypot(st.path[0][0] - v.x, st.path[0][1] - v.y) < 140) st.path.shift();
        if (st.path.length) dir = [st.path[0][0] - v.x, st.path[0][1] - v.y];
      }
    }
    const want = Math.atan2(dir[1], dir[0]);
    const off = RH.wrapAngle(want - v.yaw);
    // Stuck against something: reverse and swing round.
    if (Math.abs(v.speed) < 25 && st.t > 2) st.stuck += dt; else st.stuck = Math.max(0, st.stuck - dt);
    if (st.stuck > 1.2) { st.back = 1.4; st.stuck = 0; st.path = null; }
    if (st.back > 0) { st.back -= dt; return [-0.8, -Math.sign(off || 1)]; }
    const fwd = Math.abs(off) > 1.3 ? 0.15 : Math.cos(off) * RH.clamp(d / 600, 0.35, 1);
    return [fwd, RH.clamp(off * 2.2, -1, 1)];
  };

  B.drive_tank = function (me, v, tgt, see, dt) {
    const game = this.game, inp = me.input, k = RH.VEH.tank, skill = this.skill;
    let fwd = 0, turn = 0;
    if (tgt) {
      const d = RH.hypot(tgt.x - v.x, tgt.y - v.y);
      // Close in until in good gun range with a clear line, then hold and fight.
      const hold = see && d < 2600 ? d : 0;
      const st = this.inVeh;
      if (see) st.blind = 0; else st.blind = (st.blind || 0) + dt;
      if (hold) [fwd, turn] = [0, 0];
      else if (d < 1300 && st.blind > 1.5) {
        // Close but no line: swing round to a flank, switching sides now and then.
        if (!st.flank || st.t > st.flankUntil) { st.flank = this.rand() < 0.5 ? -1 : 1; st.flankUntil = st.t + 7; st.path = null; }
        const a = Math.atan2(v.y - tgt.y, v.x - tgt.x) + st.flank * 1.1;
        [fwd, turn] = this.groundTo(me, v, tgt.x + Math.cos(a) * 900, tgt.y + Math.sin(a) * 900, dt, 120);
      } else [fwd, turn] = this.groundTo(me, v, tgt.x, tgt.y, dt, 500);
      // A jet overhead: the cannon cannot follow it; keep moving.
      const air = tgt.veh && tgt.veh.kind === 'jet' && !tgt.veh.ground;
      if (see && !air) {
        // Lead and drop: the shell takes d / speed seconds and falls g t^2 / 2.
        const spd = v.weapon === 0 ? RH.ORD.shell.speed : RH.ORD.mg.speed;
        const t = d / spd * skill.lead;
        const lx = tgt.x + tgt.vx * t, ly = tgt.y + tgt.vy * t;
        const ld = RH.hypot(lx - v.x, ly - v.y);
        const tz = (tgt.veh ? 60 : 40) + (tgt.z || 0);
        const drop = v.weapon === 0 ? 0.5 * Math.asin(RH.clamp(G * ld / (spd * spd), -1, 1)) : 0;
        this.errTick(dt);
        const yaw = Math.atan2(ly - v.y, lx - v.x) + this.errNow * 0.6;
        const pitch = Math.atan2(tz - 92, ld) + drop + this.errUp * 0.3;
        this.turnToward(me, yaw, pitch, dt);
        // Fire when the barrel has caught up with the sight.
        const gd = game.tankGunDir(v), want = RH.vehDirOf(yaw, pitch);
        const err = Math.acos(RH.clamp(gd[0] * want[0] + gd[1] * want[1] + gd[2] * want[2], -1, 1));
        // Main gun at machines and far targets; the MG for people close up.
        const wantW = !tgt.veh && d < 1400 ? 1 : 0;
        if (v.weapon !== wantW) this.press('cycle');
        // Too close to depress the gun onto someone on foot: back off to open the range.
        if (!tgt.veh && pitch < k.gunMin + 0.02) st.backoff = 1.2;
        if (err < (v.weapon === 0 ? 0.012 : 0.03) && this.lock > skill.react) inp.fire = v.weapon === 0 ? v.cool <= 0 : v.overheat <= 0 && v.heat < k.mgHeat * 0.8;
        // Hit hard and the enemy has a launcher or a tank: smoke and back off.
        if (v.hp < v.maxHp * 0.45 && v.smokeCd <= 0 && game.time - v.dmgT < 1 && skill.tricks) this.press('dash');
      } else {
        // Turret ahead (or toward the last known spot) while moving.
        this.turnToward(me, Math.atan2(tgt.y - v.y, tgt.x - v.x), 0.02, dt);
      }
    } else {
      // Patrol across the base toward the far side.
      const tx = -Math.sign(v.home.x || 1) * 600, ty = (this.id % 2 ? 1 : -1) * 300;
      [fwd, turn] = this.groundTo(me, v, tx, ty, dt, 300);
      this.turnToward(me, v.yaw, 0.02, dt);
    }
    setDrive(inp, fwd, turn);
  };

  B.errTick = function (dt) {
    const skill = this.skill;
    this.errTimer -= dt;
    if (this.errTimer <= 0) {
      this.errTimer = 0.4 + this.rand() * 0.5;
      this.errGoal = (this.rand() - 0.5) * 2 * skill.err * 0.25;
      this.errUpGoal = (this.rand() - 0.5) * 2 * skill.err * 0.12;
    }
    this.errNow += (this.errGoal - this.errNow) * Math.min(1, dt * 3);
    this.errUp += (this.errUpGoal - this.errUp) * Math.min(1, dt * 3);
  };

  B.drive_tel = function (me, v, tgt, see, dt) {
    const game = this.game, inp = me.input, k = RH.VEH.tel;
    const st = this.inVeh;
    const m = v.missile >= 0 ? (game.ord || []).find((o) => o.id === v.missile) : null;
    const d = tgt ? RH.hypot(tgt.x - v.x, tgt.y - v.y) : 0;
    const inRange = tgt && d > k.minR + 100 && d < k.maxR - 100 && tgt.age < 6;
    if (v.mode) {
      if (!tgt || (!inRange && !m) || (!v.loaded && !m)) { if (st.t - (st.modeT || 0) > 1) { this.press('ads'); st.modeT = st.t; } setDrive(inp, 0, 0); return; }
      // Lay the reticle on the target (leading a moving one by the flight time), and keep
      // steering the missile after launch.
      const flight = m ? Math.max(0.5, (m.T || 10) - (m.t || 0)) : game.telFlight(d);
      const lead = Math.min(flight, 6) * 0.6 * this.skill.lead;
      const tx = tgt.x + (tgt.vx || 0) * lead, ty = tgt.y + (tgt.vy || 0) * lead;
      inp.aim = Math.atan2(ty - v.y, tx - v.x);
      inp.pitch = game.telPitchFor(RH.hypot(tx - v.x, ty - v.y));
      if (!m && v.loaded && v.erect >= 1 && st.t - (st.firedT || -9) > 1) { this.press('fire'); st.firedT = st.t; }
      setDrive(inp, 0, 0);
      return;
    }
    if (inRange && v.loaded) { if (Math.abs(v.speed) < 40 && st.t - (st.modeT || 0) > 1) { this.press('ads'); st.modeT = st.t; } setDrive(inp, 0, 0); return; }
    // Drive to a spot within range of the last known position, else sit tight.
    if (tgt && d > k.maxR - 300) { const [f, t] = this.groundTo(me, v, tgt.x, tgt.y, dt, 0); inp.aim = v.yaw; setDrive(inp, f, t); }
    else { inp.aim = v.yaw; setDrive(inp, 0, 0); }
  };

  // The Machine-Gun Extreme: hang at a good distance a little above them, drift from side to side, fire in bursts and let
  // the gun cool before it shuts. Hurt badly it backs off behind something and lands.
  B.drive_mgx = function (me, v, tgt, see, dt) {
    const game = this.game, inp = me.input, skill = this.skill, st = this.inVeh;
    let vx = 0, vy = 0, high = 330;
    if (st.side === undefined) { st.side = this.rand() < 0.5 ? -1 : 1; st.sideT = 0; }
    // How long they have been in sight (the walking bot's own count stands still in a machine).
    st.lock = see ? (st.lock || 0) + dt : Math.max(0, (st.lock || 0) - dt * 3);
    if (tgt) {
      const dx = tgt.x - v.x, dy = tgt.y - v.y, d = RH.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const like = tgt.veh && !tgt.veh.ground ? 700 : 620, tz = (tgt.z || 0) + (tgt.veh ? 34 : 44);
      st.sideT -= dt;
      if (st.sideT <= 0) { st.side = -st.side; st.sideT = 1.1 + this.rand() * 2.2; }
      const go = see ? RH.clamp((d - like) / 260, -1, 1) : d > 260 ? 1 : 0, drift = see && d < 1700 ? st.side * (0.35 + 0.5 * skill.dodge) : 0;
      vx = ux * go - uy * drift; vy = uy * go + ux * drift;
      high = see ? Math.max(150, tz + RH.clamp(d * 0.28, 90, 300)) : 560;
      // Badly shot up: away and down behind whatever there is.
      if (me.hp < 40 && skill.dodge > 0.3 && game.time - me.lastHit < 3) { vx = -ux; vy = -uy; high = 760; }
      const lead = d / RH.ORD.xmg.speed * skill.lead, e = game.mgxPin(v), lx = tgt.x + tgt.vx * lead, ly = tgt.y + tgt.vy * lead, ld = RH.hypot(lx - v.x, ly - v.y);
      this.errTick(dt);
      const yaw = Math.atan2(ly - v.y, lx - v.x) + this.errNow * 0.75, pitch = Math.atan2(tz - (see ? v.z + 134 : e[2]), Math.max(60, ld)) + this.errUp * 0.6;
      this.turnToward(me, yaw, RH.clamp(pitch, -1.1, 1.1), dt);
      if (v.heat > 0.84) st.rest = 1; else if (v.heat < 0.35) st.rest = 0;
      const on = Math.abs(RH.wrapAngle(yaw - inp.aim)) < Math.atan(26 / Math.max(80, ld)) + 0.03 && Math.abs(pitch - inp.pitch) < 0.09;
      if (see && on && d < 2300 && v.overheat <= 0 && st.lock > skill.react && !(st.rest && skill.tricks)) inp.fire = true;
    } else {
      // Nobody about: a slow round over the base.
      const a = Math.atan2(-v.y, -v.x), far = RH.hypot(v.x, v.y) > 1500;
      this.turnToward(me, far ? a : v.yaw + 0.5, -0.12, dt);
      vx = Math.cos(inp.aim) * 0.6; vy = Math.sin(inp.aim) * 0.6; high = 560;
    }
    // Something tall in the way: over it.
    const s = RH.hypot(vx, vy);
    if (s > 0.1) { const h = game.raycast3(v.x, v.y, v.z + 20, v.x + vx / s * 420, v.y + vy / s * 420, v.z + 20); if (h && h.o) { high = Math.max(high, v.z + 200); if (h.t < 0.3) { vx *= 0.1; vy *= 0.1; } } }
    inp.mx = vx; inp.my = vy;
    inp.jump = v.z < high - 40; inp.dash = !inp.jump && v.z > high + 70;
  };

  B.drive_drone = function (me, v, tgt, see, dt) {
    const game = this.game, inp = me.input;
    const cruise = 520;
    if (!tgt) {
      // Climb and look round.
      inp.aim = RH.wrapAngle((v.cam || 0) + dt * 0.6);
      inp.pitch = -0.35;
      inp.mx = inp.my = 0;
      inp.jump = v.z < cruise;
      return;
    }
    const dx = tgt.x - v.x, dy = tgt.y - v.y, d = RH.hypot(dx, dy);
    const yaw = Math.atan2(dy, dx);
    const pitch = Math.atan2((tgt.z || 0) + 40 - v.z, d);
    this.turnToward(me, yaw, Math.max(-1.4, Math.min(0.4, pitch)), dt);
    // Over the target: drop; otherwise close in high, then hover and shoot.
    const over = d < 70;
    const fwd = d > 160 ? 1 : d > 60 ? 0.4 : 0;
    const c = Math.cos(inp.aim), s = Math.sin(inp.aim);
    inp.mx = c * fwd; inp.my = s * fwd;
    inp.jump = v.z < cruise - 40;
    inp.dash = v.z > cruise + 80;
    if (over && v.grenades > 0 && this.inVeh.t - (this.inVeh.dropT || -9) > 1.2) { this.press('cycle'); this.inVeh.dropT = this.inVeh.t; }
    if (see && d < 1500 && Math.abs(RH.wrapAngle(yaw - inp.aim)) < 0.08) inp.fire = true;
    // Nothing left: dive in.
    if (v.grenades === 0 && v.ammo === 0 && d < 200) this.press('reload');
  };

  // Jet: the pilot only sets throttle and where to look; the sim's flight model does the rest.
  B.drive_jet = function (me, v, tgt, see, dt) {
    const game = this.game, inp = me.input, k = RH.vehSpec(v), skill = this.skill;
    const st = this.inVeh;
    const sp = v.speed;
    let throttle = 1;
    let aim = v.yaw, pitch = 0;
    if (v.ground) {
      // Line up with the nose, full power, rotate at speed.
      aim = st.rwy === undefined ? (st.rwy = v.yaw) : st.rwy;
      pitch = sp > k.rotate ? 0.25 : 0;
      inp.aim = aim; inp.pitch = pitch;
      setDrive(inp, 1, 0);
      return;
    }
    const box = game.airBox;
    // The Red Comet's Thunderclap, if it could be lit this moment (only pilots with some skill think of it).
    const clap = !!v.comet && skill.dodge > 0.3 && v.boomCd <= 0 && !game.cometBlock(v);
    let boom = false;
    st.low = false;
    if (tgt) {
      const air = tgt.veh && (tgt.veh.kind === 'jet' || tgt.veh.kind === 'drone' || tgt.veh.kind === 'mgx') && !tgt.veh.ground;
      const dx = tgt.x - v.x, dy = tgt.y - v.y, dz = (tgt.z || 0) + (air ? 0 : 60) - v.z;
      const d = Math.hypot(dx, dy, dz);
      const tt = d / RH.ORD.cannon.speed * skill.lead;
      const lx = dx + ((tgt.vx || 0) - 0) * tt, ly = dy + ((tgt.vy || 0)) * tt, lz = dz + ((tgt.vz || 0)) * tt;
      const hd = Math.hypot(lx, ly);
      aim = Math.atan2(ly, lx);
      pitch = Math.atan2(lz, hd);
      // Ground target too close to make the dive: fly past and come round.
      // Ground targets: run out to a few kilometres at medium height, turn in, and make a shallow
      // diving pass; break off when close and go round again.
      if (!air) {
        if (st.extend > 0) st.extend -= dt;
        if (!st.phase) st.phase = 'out';
        if (st.phase === 'run' && ((hd < 1400 && !(v.boomT > 0)) || st.extend > 0)) st.phase = 'out';
        if (st.phase === 'out' && hd > 7000) st.phase = 'run';
        if (st.phase === 'out') {
          aim = Math.atan2(-ly, -lx) + 0.35;
          pitch = RH.clamp((2300 - v.z) / 2500, -0.25, 0.35);
        } else if (v.comet && skill.dodge > 0.3 && (v.boomCd <= 0 || v.boomT > 0)) {
          // With the Thunderclap ready: come down to rooftop height instead and break the sound barrier over them.
          st.low = true;
          pitch = RH.clamp((480 - v.z) / 1500, -0.42, 0.2);
          if (clap && hd < 2600 && v.z < RH.vehSpec(v).boom.high - 30 && Math.abs(RH.wrapAngle(aim - v.yaw)) < 0.2
            && game.clear3(v.x, v.y, v.z + 60, v.x + v.f[0] * 5200, v.y + v.f[1] * 5200, v.z + 60)) boom = true;
        } else pitch = Math.max(pitch, -0.5);
      }
      const nose = v.f;
      const ll = Math.hypot(lx, ly, lz) || 1, want = [lx / ll, ly / ll, lz / ll];
      const off = Math.acos(RH.clamp(nose[0] * want[0] + nose[1] * want[1] + nose[2] * want[2], -1, 1));
      if (see && d < (air ? 3400 : 5400) && off < 0.012 + skill.err * 0.15 + (tgt.veh ? 0.028 : 0) && v.ammo > 0) inp.fire = true;
      // Another machine in the air just ahead: run through beside it in the burst.
      if (clap && air && see && d > 600 && d < 3600 && off < 0.14) boom = true;
      // Missile once locked.
      if (v.missiles > 0 && v.lock >= 0 && v.lockT >= 1.15 && st.t - (st.mslT || -9) > 2.5) { this.press('ads'); st.mslT = st.t; }
      // Bomb a ground machine when the fall line crosses it.
      if (!air && v.bombs > 0 && tgt.veh && v.z > 400) {
        let x = v.x, y = v.y, z = v.z, vx = v.vx, vy = v.vy, vz = v.vz;
        for (let i = 0; i < 300 && z > 0; i++) { vz -= G * 0.03; x += vx * 0.03; y += vy * 0.03; z += vz * 0.03; }
        if (Math.hypot(x - tgt.x, y - tgt.y) < 220 && st.t - (st.bombT || -9) > 1) { this.press('jump'); st.bombT = st.t; }
      }
      throttle = air ? (d < 2500 ? 0.75 : 1) : hd < 9000 ? 0.4 : 1;
    } else {
      // Orbit the base at height.
      const a = Math.atan2(-v.y, -v.x) + 1.2;
      aim = a; pitch = v.z < 2200 ? 0.15 : 0;
    }
    // Walls, then the floor, which beats everything: pull straight up along the heading.
    if (Math.abs(v.x) > box.hw - 2800 || Math.abs(v.y) > box.hh - 2800) { aim = Math.atan2(-v.y, -v.x); pitch = Math.max(pitch, 0.05); }
    // Altitude floor: never below 700 units unless pulling out, or on the Red Comet's low pass (about 330).
    const floor = st.low ? 330 : 700;
    const pullAlt = st.low ? 300 + Math.max(0, -v.vz) * 0.6 : 700 + Math.max(0, -v.vz) * 1.5;
    if (v.z < pullAlt && v.f[2] < 0.08) { aim = Math.atan2(v.f[1], v.f[0]); pitch = 0.5; st.extend = Math.max(st.extend || 0, 1.5); }
    else if (v.z < floor && pitch < 0.2) pitch = 0.3;
    if (v.z > box.top - 900 && pitch > 0) pitch = 0;
    // In the burst: hold it straight and just off level.
    if (v.boomT > 0) { aim = Math.atan2(v.f[1], v.f[0]); pitch = v.z < 900 ? 0.12 : RH.clamp(pitch, -0.2, 0.2); }
    // A tower, a mast or the Leader himself in the way of a low pass: over the top of it.
    if (st.low && v.boomT <= 0) {
      const h = game.raycast3(v.x, v.y, v.z + 60, v.x + v.f[0] * 2600, v.y + v.f[1] * 2600, v.z + 60 + Math.max(0, v.f[2]) * 2600);
      if (h && h.o) { aim = Math.atan2(v.f[1], v.f[0]); pitch = 0.7; st.extend = 1.5; boom = false; }
    }
    // Higher up too, something tall may stand in the way (the statue, a tower), ahead or where it is about to turn:
    // round it, by the side it is less on, and no turning in while it is there.
    if (!st.low && v.z < 2600 && v.boomT <= 0) {
      const look = (a, far) => { const c = Math.max(0.3, Math.sqrt(1 - v.f[2] * v.f[2])), h = game.raycast3(v.x, v.y, v.z + 60, v.x + Math.cos(a) * c * far, v.y + Math.sin(a) * c * far, v.z + 60 + v.f[2] * far); return h && h.o; };
      const turn = RH.wrapAngle(aim - v.yaw), ahead = look(v.yaw, 900 + sp * 0.9);
      const o = ahead || (Math.abs(turn) > 0.15 && (look(v.yaw + RH.clamp(turn, -0.45, 0.45), 1900) || look(v.yaw + RH.clamp(turn, -1, 1), 1700)));
      if (o) { st.dodge = ahead ? 0.6 : 0.25; st.dodgeA = v.yaw + (RH.wrapAngle(Math.atan2(o.y - v.y, o.x - v.x) - v.yaw) > 0 ? -1 : 1) * (ahead ? 0.9 : 0.15); }
    }
    if (st.dodge > 0) { st.dodge -= dt; aim = st.dodgeA; pitch = Math.max(pitch, 0.35); boom = false; }
    // Something coming: flares and a hard turn.
    let incoming = false;
    for (const o of game.ord || []) if (o.type === 'aam' && o.target && o.target.kind === 'veh' && o.target.ref === v.id) incoming = true;
    // The burst shakes any missile off for certain, so it comes before the flares.
    if (incoming && clap) boom = true;
    if (boom) inp.reload = !me.vehReloadHeld;
    else if (incoming && v.flares > 0 && skill.dodge > 0.3 && st.t - (st.flareT || -9) > 1.5) { this.press('dash'); st.flareT = st.t; aim = v.yaw + 1.4; }
    // Burner when slow.
    if (sp < 1700) throttle = 1;
    // Smooth the look like a hand on a mouse.
    const step = skill.turn * 0.5 * dt;
    inp.aim = RH.wrapAngle(inp.aim + RH.clamp(RH.wrapAngle(aim - inp.aim), -step, step));
    inp.pitch = RH.clamp(inp.pitch + RH.clamp(pitch - inp.pitch, -step, step), -1.4, 1.4);
    // W keeps the lever at the top (afterburner while held); S eases it back.
    const fwd = throttle >= 1 ? 1 : (v.throttle > throttle ? -1 : 0.4);
    setDrive(inp, fwd, 0);
  };
})(globalThis.RH = globalThis.RH || {});
