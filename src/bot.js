// Computer opponent. It only knows what it has seen, heard or felt,
// and it plays through the same inputs a person has.
(function (RH) {
  'use strict';

  const DEG = Math.PI / 180;
  const SKILLS = {
    easy:   { react: 0.62, err: 0.21, floor: 0.6, settle: 0.4, turn: 2.4, lead: 0.05, dodge: 0.10, think: 0.45, fov: 95,  memory: 3,  hearing: 0.6, head: 0,    hop: 0,   hunt: 24, aim: 0,   comp: 0,   timers: false, tricks: false, peek: false, flank: 0,   burst: 0.38 },
    normal: { react: 0.36, err: 0.1, floor: 0.4, settle: 1.2, turn: 5.0, lead: 0.55, dodge: 0.45, think: 0.24, fov: 125, memory: 6,  hearing: 1.0, head: 0.12, hop: 0.35, hunt: 11, aim: 0.7, comp: 0.5, timers: false, tricks: true,  peek: true,  flank: 0.7, burst: 0.72 },
    hard:   { react: 0.2, err: 0.04, floor: 0.3, settle: 3.0, turn: 11,  lead: 1.0, dodge: 0.85, think: 0.12, fov: 160, memory: 10, hearing: 1.25, head: 0.34, hop: 1,  hunt: 6, aim: 1,   comp: 0.9, timers: true,  tricks: true,  peek: true,  flank: 1.4, burst: 1 },
  };
  // How it plays like a person, by skill:
  //   ease      the slowest the crosshair moves on the last bit of a turn (a hand slows down to land on a target)
  //   overshoot how far a sudden flick sails past before it is pulled back
  //   flinch    how far a hit knocks its aim about (radians at a heavy hit)
  //   panic     how badly it copes when blinded, thrown or caught out (random flailing against a calm retreat)
  //   aware     the chance it reads an item coming its way (a bottle, a disco ball, a dog's leap, a glare cloud)
  //   punish    how hard it goes in on someone who cannot fight back (dancing, stunned, blinded)
  //   retreat   how readily it breaks off hurt to heal
  //   slip      human mistakes a second (a reload at the wrong moment, a look the wrong way)
  //   stand     how often it plants its feet to shoot instead of moving
  //   prefire   the chance it keeps shooting at a corner someone just ducked behind
  //   swapEmpty the chance it draws the other gun instead of reloading in someone's face
  //   strafe    shortest and longest stretch of a strafe before it changes direction
  //   reloadAt  the share of a magazine below which it tops up between fights
  //   celebrate the chance of a little show after a kill (hops, a flourish, a nod at the body)
  //   check     how often it glances behind on the move
  //   counter   stops dead for a precise shot (rifle, skeleton gun, Karel)
  const STYLE = {
    easy:   { ease: 0.45, overshoot: 0.28, flinch: 0.12, panic: 1,    aware: 0.2,  punish: 0.15, retreat: 0.55, slip: 0.1,  stand: 0.45, prefire: 0,    swapEmpty: 0,   strafe: [0.6, 1.5],   reloadAt: 0.35, celebrate: 0.6,  check: 0.15, counter: false },
    normal: { ease: 0.55, overshoot: 0.14, flinch: 0.06, panic: 0.55, aware: 0.55, punish: 0.6,  retreat: 1,    slip: 0.04, stand: 0.12, prefire: 0.35, swapEmpty: 0.5, strafe: [0.3, 1.0],   reloadAt: 0.55, celebrate: 0.45, check: 0.4,  counter: false },
    hard:   { ease: 0.7,  overshoot: 0.05, flinch: 0.025, panic: 0.2, aware: 0.9,  punish: 1,    retreat: 1.25, slip: 0.01, stand: 0,    prefire: 0.8,  swapEmpty: 1,   strafe: [0.16, 0.55], reloadAt: 0.75, celebrate: 0.25, check: 0.8,  counter: true },
  };
  for (const k in SKILLS) Object.assign(SKILLS[k], STYLE[k]);
  // Fully automatic guns: worth spraying at a corner and topping up early.
  const AUTO = (w) => !!w && w.rate <= 0.16 && !w.charge && !w.throw;
  // Can't fight back right now: a free kill for whoever is quick.
  const helpless = (f) => !!f && f.alive && (f.dance > 0.5 || f.stun > 0.2 || f.blind > 0.6 || RH.mucky(f));

  // How high a pickup lies when dry: floating loot (the cinema's flood) is no climb.
  const dryZ = (k) => (k.dry === undefined ? k.z : k.dry) || 0;

  // How high over its own floor a pickup lies: on Plumb's upper plate that floor is the ceiling.
  const climb = (game, k) => (game.plumb && k.up ? game.plumb.ceil - k.z : dryZ(k));

  // A way is looked for this many cells of the grid at a time: more at once on the big map, where the ways are long.
  const CELLS = (nav) => (nav.size > 60000 ? 4000 : 1500);
  // Which 60 by 60 tile of the floor each cell of the grid lies in: whether an enemy sees it is asked once a tile.
  function tiles(nav) {
    const at = new Uint16Array(nav.size), seen = new Map();
    for (let k = 0; k < nav.size; k++) {
      const key = Math.floor(nav.cx(k) / 60) * 1000 + Math.floor(nav.cy(k) / 60);
      if (!seen.has(key)) seen.set(key, seen.size);
      at[k] = seen.get(key);
    }
    return { at, n: seen.size };
  }

  class Bot {
    constructor(game, nav, id, skill, seed) {
      this.game = game;
      this.nav = nav;
      this.id = id;
      this.skillName = SKILLS[skill] ? skill : 'normal';
      this.skill = SKILLS[this.skillName];
      this.rand = RH.rng(seed || 99 + id * 7919);
      this.killedBy = {};
      this.streak = 0;
      this.lastScores = null;
      this.reset();
    }

    reset() {
      this.goal = null;
      this.path = this.quest = null;
      this.pathTimer = 0;
      this.thinkTimer = 0;
      this.moveTimer = 0;
      this.spot = null;
      this.hist = [];
      this.mem = null;
      this.visible = false;
      this.sightT = 0;
      this.lock = 0;
      this.lastSeenWeapon = null;
      this.noiseT = this.game.time;
      this.contact = this.game.time;
      this.hitT = this.game.time;
      this.headAim = false;
      this.errNow = 0; this.errGoal = 0; this.errUp = 0; this.errUpGoal = 0; this.errTimer = 0;
      this.strafe = this.rand() < 0.5 ? -1 : 1;
      this.strafeTimer = 0.4;
      this.dodge = null;
      this.seenShots = new WeakSet();
      this.stuckTimer = 0;
      this.stuckFrom = null;
      this.unstick = null;
      this.banned = new Map();
      this.visited = [];
      this.search = null;
      this.burstTimer = 0;
      this.firing = true;
      this.swapPulse = false;
      this.cyclePulse = false;
      this.reloadPulse = false;
      // Temperament changes from life to life.
      this.mood = 0.38 + this.rand() * 0.45 - Math.min(0.2, this.streak * 0.07);
      this.flankSide = this.rand() < 0.5 ? -1 : 1;
      // Free-for-all: who it is fighting, and what it knows about everybody else.
      this.target = null;
      this.tSwitch = -9;
      this.know = {};
      this.memOf = {};
      this.wepOf = {};
      this.attacker = null;
      this.hitFoe = undefined;
      this.scanT = 0;
      // Being a person: aim that flicks past and is knocked about by hits, items read in the air,
      // a show after a kill, glances behind.
      this.flick = 0; this.lastWant = null;
      this.punchYaw = 0; this.punchPitch = 0;
      this.hurtSeen = this.game.time;
      this.lastHp = 100;
      this.freeze = 0;
      this.standT = 0; this.standing = false;
      this.rolls = new WeakMap();
      this.lookAway = null;
      this.dazed = 0;
      this.wasFlying = false; this.wasBone = false; this.wasSee = false;
      this.prefireOn = false;
      this.blindDir = null; this.blindT = 0; this.blindPanic = false;
      this.emote = null;
      this.lookBack = 0; this.checkT = 2 + this.rand() * 4;
      this.slipT = 0;
      this.dogState = new WeakMap();
    }

    // One die roll per thing it might notice (a bottle in the air, a dog's leap), kept for that thing.
    rollFor(obj, p) {
      if (!obj || typeof obj !== 'object') return this.rand() < p;
      let r = this.rolls.get(obj);
      if (r === undefined) { r = this.rand() < p; this.rolls.set(obj, r); }
      return r;
    }

    foes() {
      const game = this.game;
      return game.foesOf ? game.foesOf(this.id) : game.players.filter((p) => p.id !== this.id);
    }

    // Raw line of sight and field of view towards a player, as the bot's eyes would have it.
    canSee(me, foe) {
      const game = this.game, skill = this.skill;
      const dx = foe.x - me.x, dy = foe.y - me.y, d = RH.hypot(dx, dy);
      const off = Math.abs(RH.wrapAngle(Math.atan2(dy, dx) - me.aim));
      const eye = RH.eyeZ(me);
      // Head and chest of the posed body: a fighter down behind cover is out of sight.
      const hz = foe.alive ? game.aimOffset(foe, 'head')[2] : 62, cz = foe.alive ? game.aimOffset(foe, 'chest')[2] * 0.75 : 36;
      return (d < 150 || off < (skill.fov * DEG) / 2) &&
        (game.clear3(me.x, me.y, eye, foe.x, foe.y, foe.z + hz) || game.clear3(me.x, me.y, eye, foe.x, foe.y, foe.z + cz));
    }

    // Choose who to fight. With one opponent that is simply them. With several, stick with the
    // current target unless it died, someone else is clearly the better one to deal with, or
    // someone else is shooting at us; seen beats heard beats guessed, near beats far.
    pickTarget(me, dt) {
      const game = this.game, skill = this.skill, t = game.time;
      const foes = this.foes();
      if (foes.length < 2) return (this.target = foes[0] || null);
      this.hitFoe = undefined;

      // Who was that? The last one to fire a shot, if anybody did.
      let retaliate = null;
      if (me.lastHit > this.hitT) {
        let a = null, at = -9;
        for (const f of foes) if (f.shotAt > at && f.shotAt >= me.lastHit - 2) { at = f.shotAt; a = f; }
        this.hitFoe = a ? a.id : -1;
        if (a) {
          this.attacker = { id: a.id, t };
          const old = this.know[a.id];
          this.know[a.id] = { t, x: a.x + (this.rand() - 0.5) * 120, y: a.y + (this.rand() - 0.5) * 120, z: 0, vx: 0, vy: 0, seen: false, weapon: old ? old.weapon : null };
          retaliate = a;
        }
      }

      // Everybody who made a noise is a little bit known.
      for (const n of game.noises) {
        if (n.t <= this.noiseT || n.from === this.id) continue;
        const o = game.players[n.from];
        if (!o || !o.alive) continue;
        const nd = RH.hypot(n.x - me.x, n.y - me.y);
        if (nd > n.loud * skill.hearing) continue;
        const k = this.know[o.id];
        if (k && k.seen && t - k.t < 0.3) continue;
        const err = (nd * 0.14) / skill.hearing;
        this.know[o.id] = { t, x: n.x + (this.rand() - 0.5) * err, y: n.y + (this.rand() - 0.5) * err, z: 0, vx: 0, vy: 0, seen: false, weapon: k ? k.weapon : null };
      }

      // A glance round, a few times a second.
      this.scanT -= dt;
      if (this.scanT <= 0) {
        this.scanT = 0.12 + this.rand() * 0.06;
        for (const f of foes) {
          if (!f.alive) { delete this.know[f.id]; continue; }
          if (this.canSee(me, f)) this.know[f.id] = { t, x: f.x, y: f.y, z: f.z, vx: f.vx, vy: f.vy, seen: true, weapon: f.weapon && f.weapon.type };
        }
      }

      let cur = this.target && this.target.alive ? this.target : null;
      let best = null, bs = -Infinity, cs = -Infinity;
      for (const f of foes) {
        if (!f.alive) continue;
        const k = this.know[f.id];
        const age = k ? t - k.t : 99;
        const sighted = !!k && k.seen && age < 0.5;
        let s = 0;
        if (sighted) {
          s += 3 + (1 - RH.clamp(f.hp, 0, 100) / 100) * 1.6 + (f.hp <= 35 ? 0.6 : 0);
          if (t - f.shotAt < 1 && !(RH.WEAPONS[f.shotType] || {}).quiet) s += 0.7;
        } else if (k && age < skill.memory) s += 1.6 - (age / skill.memory);
        else s -= 1.2;
        const d = k && age < skill.memory ? RH.hypot(k.x - me.x, k.y - me.y) : RH.hypot(f.x - me.x, f.y - me.y);
        s -= Math.min(2400, d) / 700;
        if (f.invuln > 0.25) s -= 1.5;
        if (this.attacker && this.attacker.id === f.id && t - this.attacker.t < 4) s += 1.4;
        // Whoever has it connected (Stay Connected) can see it through walls: deal with them.
        if (me.linkT > 0 && me.linkBy === f.id) s += 0.9;
        // Someone dancing, stunned or blinded in plain sight is a free kill; a heap of bones can't be hurt.
        if (sighted && helpless(f)) s += 1.3 * skill.punish;
        if (f.bone > 0.4) s -= 1;
        // Goo hardly feels a shot, and shooting it makes a mess: only if there is nothing better.
        if (f.goo > 0.4) s -= 0.8;
        if (f === cur) { s += 1; cs = s; }
        if (s > bs) { bs = s; best = f; }
      }

      const hold = t - this.tSwitch;
      if (!best) return (this.target = this.target || foes[0]);
      if (!cur) this.switchTo(me, best);
      else if (best !== cur && hold > 0.8 && bs > cs) this.switchTo(me, best);
      else if (retaliate && retaliate !== cur && retaliate.alive && hold > 0.3) {
        const k = this.know[cur.id];
        if (!(k && k.seen && t - k.t < 0.5)) this.switchTo(me, retaliate);
      }
      return this.target;
    }

    switchTo(me, foe) {
      const t = this.game.time, skill = this.skill, old = this.target;
      if (old === foe) return;
      if (old) { this.memOf[old.id] = this.mem; this.wepOf[old.id] = this.lastSeenWeapon; }
      this.target = foe;
      this.tSwitch = t;
      // What it already knows about the new one: an older memory, or a glimpse or a sound.
      let m = this.memOf[foe.id];
      if (m && t - m.t > skill.memory) m = null;
      const k = this.know[foe.id];
      if (k && t - k.t <= skill.memory && (!m || k.t > m.t)) m = { x: k.x, y: k.y, z: k.seen ? k.z : 0, vx: k.seen ? k.vx : 0, vy: k.seen ? k.vy : 0, t: k.t };
      this.mem = m ? { x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, t: m.t, seen: false } : null;
      this.lastSeenWeapon = this.wepOf[foe.id] || (k && k.weapon) || null;
      this.hist.length = 0;
      this.sightT = 0;
      this.lock = 0;
      this.headAim = false;
      this.visible = false;
      this.rayRoll = undefined;
      this.spot = null;
      this.path = this.quest = null;
      this.pathTimer = 0;
      this.thinkTimer = 0;
      if (this.mem) this.contact = t;
    }

    // Eyes, ears and pain. Returns the enemy as the bot believes it to be.
    sense(me, foe, dt) {
      const game = this.game, skill = this.skill, t = game.time;
      this.visible = false;
      if (!foe.alive) {
        this.mem = null; this.sightT = 0; this.hist.length = 0;
      } else {
        const inView = this.canSee(me, foe);
        const known = this.mem && this.mem.seen && t - this.mem.t < 0.6;
        this.sightT = inView ? this.sightT + dt : Math.max(0, this.sightT - dt * 3);
        if (inView && (known || this.sightT >= skill.react)) {
          if (!known) this.headAim = this.rand() < skill.head;
          this.visible = true;
          this.hist.push({ t, x: foe.x, y: foe.y, z: foe.z, vx: foe.vx, vy: foe.vy });
          while (this.hist.length > 1 && this.hist[1].t <= t - skill.react * 0.6) this.hist.shift();
          const h = this.hist[0];
          this.mem = { x: h.x, y: h.y, z: h.z, vx: h.vx, vy: h.vy, t, seen: true };
          this.lastSeenWeapon = foe.weapon && foe.weapon.type;
        } else this.hist.length = 0;

        if (!this.visible) {
          for (const n of game.noises) {
            if (n.t <= this.noiseT || n.from === this.id) continue;
            // Somebody else's noise is not about this one (see pickTarget).
            if (n.from !== foe.id && game.players[n.from]) continue;
            const nd = RH.hypot(n.x - me.x, n.y - me.y);
            if (nd > n.loud * skill.hearing) continue;
            const err = (nd * 0.14) / skill.hearing;
            this.mem = { x: n.x + (this.rand() - 0.5) * err, y: n.y + (this.rand() - 0.5) * err, z: 0, vx: 0, vy: 0, t, seen: false };
          }
          if (me.lastHit > this.hitT && (this.hitFoe === undefined || this.hitFoe === foe.id)) {
            this.mem = { x: foe.x + (this.rand() - 0.5) * 120, y: foe.y + (this.rand() - 0.5) * 120, z: 0, vx: 0, vy: 0, t, seen: false };
          }
          // Walked there and found nothing.
          if (this.mem && t - this.mem.t > 0.9 && RH.hypot(this.mem.x - me.x, this.mem.y - me.y) < 90) this.mem = null;
          if (this.mem && t - this.mem.t > skill.memory) this.mem = null;
        }
      }
      // Too long without a trace: go on a hunch about which way they went.
      if (this.mem && this.mem.seen !== undefined && (this.visible || this.mem.t === t)) this.contact = t;
      if (foe.alive && !this.mem && t - this.contact > skill.hunt) {
        this.mem = { x: foe.x + (this.rand() - 0.5) * 420, y: foe.y + (this.rand() - 0.5) * 420, z: 0, vx: 0, vy: 0, t: t - 1.6, seen: false };
        this.contact = t;
      }
      this.noiseT = t;
      this.hitT = me.lastHit > this.hitT ? me.lastHit : this.hitT;
      const m = this.mem;
      return {
        alive: !!m && foe.alive,
        x: m ? m.x : 0, y: m ? m.y : 0, z: m ? m.z : 0, vx: m ? m.vx : 0, vy: m ? m.vy : 0,
        age: m ? t - m.t : 99,
        hp: foe.hp,
        charge: this.visible ? foe.charge : 0,
        weapon: this.lastSeenWeapon,
      };
    }

    update(dt) {
      const game = this.game, me = game.players[this.id];
      if (!game.plumb) return this.think(dt);
      // Two plates (Plumb): it walks and looks along the one it is on, and keeps off the rails.
      this.nav.layer = me.inv;
      game.plane = me.inv ? game.plumb.ceil - RH.EYE : 0;
      if (this.layer !== me.inv) { this.layer = me.inv; this.path = this.quest = this.spot = this.search = this.goal = null; }
      this.think(dt);
      if (me.alive && !(me.flyT > 0)) game.gravGuard(me, me.input);
      game.plane = 0;
    }

    think(dt) {
      const game = this.game;
      const me = game.players[this.id];
      const inp = me.input;
      this.watchScore();
      inp.jump = false;
      if (!me.alive) {
        if (!this.wasDead) { this.wasDead = true; this.reset(); }
        inp.mx = inp.my = 0; inp.fire = inp.dash = inp.swap = inp.ads = inp.reload = inp.cycle = false;
        this.noiseT = this.hitT = game.time;
        return;
      }
      this.wasDead = false;

      const skill = this.skill;
      this.feel(me, dt);
      const foe = this.pickTarget(me, dt);
      const seen = this.sense(me, foe, dt);
      // Blinded by a Fles-Beng: it cannot see, so it fights from memory.
      const blind = me.blind > 0.5 || RH.mucky(me);
      const see = this.visible && !blind;
      this.lock = see ? this.lock + dt : Math.max(0, this.lock - dt * 3);
      // Just lost them round a corner: a good player keeps the trigger down where they went.
      if (this.wasSee && !see && seen.alive) this.prefireOn = this.rand() < skill.prefire;
      if (see) this.prefireOn = false;
      this.wasSee = see;

      this.thinkTimer -= dt;
      const startled = see && this.goal && this.goal.kind === 'search';
      if (this.thinkTimer <= 0 || !this.goal || startled || this.goalDone()) {
        this.thinkTimer = skill.think * (0.8 + this.rand() * 0.4);
        this.decide(me, foe, seen, see);
      }

      // Strafes: short and unpredictable for a sharp player, long and easy to read for a beginner.
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafe = this.rand() < 0.62 ? -this.strafe : this.strafe;
        const s = skill.strafe;
        this.strafeTimer = s[0] + this.rand() * (s[1] - s[0]);
      }
      // Now and then a lesser player plants its feet to shoot.
      this.standT -= dt;
      if (this.standT <= 0) { this.standT = 0.8 + this.rand() * 1.4; this.standing = this.rand() < skill.stand; }

      inp.dash = false;
      if (this.bolt) { this.bolt = false; if (me.dashCd <= 0) inp.dash = true; }
      let move = this.steer(me, seen, see, dt);
      if (blind) move = this.blindMove(me, seen, dt);
      else if (me.dance > 0) move = this.danceMove(me, seen, move);
      // As goo it creeps away from whoever is after it.
      else if (me.goo > 0 && see) { const dx = me.x - seen.x, dy = me.y - seen.y, l = RH.hypot(dx, dy) || 1; move = [dx / l, dy / l]; }
      // Blind, it cannot see shots coming either.
      const evade = blind ? null : this.evade(me, foe, seen, see, dt);
      if (evade) { move[0] = evade[0]; move[1] = evade[1]; }
      // Caught out by a hit from nowhere: frozen for a beat.
      if (this.freeze > 0) { this.freeze -= dt; if (!evade) { move[0] = 0; move[1] = 0; } }
      // Coming round after a throw: unsteady, barely moving.
      if (this.dazed > 0) { move[0] *= 0.25; move[1] *= 0.25; }
      this.checkStuck(me, move, dt);
      if (this.unstick) {
        this.unstick.t -= dt;
        move[0] = this.unstick.x; move[1] = this.unstick.y;
        if (this.unstick.t <= 0) this.unstick = null;
        else if (this.unstick.hop) inp.jump = true;
      }
      this.dodgeHazards(me, move, inp);
      if (!blind) this.dodgeItems(me, move, inp, dt);
      inp.mx = move[0];
      inp.my = move[1];

      // Hop about in close fights so the head is harder to hit.
      if (see && skill.hop && me.ground && RH.hypot(seen.x - me.x, seen.y - me.y) < 330 && this.rand() < dt * 0.6 * skill.hop) inp.jump = true;
      // On a long run with nothing about, the odd hop, as people do.
      if (!seen.alive && me.ground && RH.hypot(move[0], move[1]) > 0.8 && this.rand() < dt * 0.1 * (0.4 + skill.hop)) inp.jump = true;
      // Spring Boots: now and then, at the top of a hop in a fight, the charge goes on a vault over the other's aim.
      if (me.boost > 0 && see && !me.ground && !me.jumpHeld && Math.abs(me.vz) < 60 && this.rand() < dt * 3 * (0.3 + (skill.hop || 0))) inp.jump = true;

      // Jetpack: up to the sky spot it is heading for, and now and then up out of a close fight for a moment.
      if (me.jet > 0) {
        const g = this.goal, k = g && g.kind === 'item' ? game.pickups.find((q) => q.id === g.id) : null;
        if (k && climb(game, k) > 40 && RH.hypot(k.x - me.x, k.y - me.y) < 160 && (me.inv ? me.z > k.z - 30 : me.z < k.z + 30)) inp.jump = true;
        if (see && !(this.jetHop > 0) && this.rand() < dt * 0.25) this.jetHop = 0.5 + this.rand() * 0.9;
        if (this.jetHop > 0) { this.jetHop -= dt; inp.jump = true; }
      } else this.jetHop = 0;
      this.swim(me, inp);
      this.shoot(me, foe, seen, see, move, dt);
      this.useSwap(me);
      this.handle(me, seen, see, dt);
      this.show(me, seen, see, dt);
    }

    // How it takes what was done to it: a hit knocks the aim and may freeze it for a beat, a
    // throw leaves it dazed, a Fles-Beng flash either rattles it or not, the bones let go.
    feel(me, dt) {
      const game = this.game, skill = this.skill;
      if (me.lastHit > this.hurtSeen) {
        this.hurtSeen = me.lastHit;
        const k = Math.min(1, Math.max(0, this.lastHp - me.hp) / 25);
        if (k > 0.05) {
          this.punchYaw += (this.rand() - 0.5) * 2 * skill.flinch * k;
          this.punchPitch += (0.3 + this.rand() * 0.7) * skill.flinch * k;
          // Shot from somewhere it was not watching: a beginner stops dead, a good player does not.
          if (!this.visible && k > 0.3 && this.rand() < skill.panic * 0.7) this.freeze = 0.1 + this.rand() * 0.25 * skill.panic;
          this.emote = null;
          this.lookBack = 0;
        }
      }
      this.lastHp = me.hp;
      const decay = Math.exp(-dt * 7);
      this.punchYaw *= decay; this.punchPitch *= decay;
      // Thrown across the map by a Yaraskyeet: lands not knowing which way is which.
      const flying = me.flyT > 0;
      if (this.wasFlying && !flying) {
        this.dazed = 0.25 + skill.panic * 0.8 + this.rand() * 0.3;
        this.path = this.quest = null; this.spot = null; this.goal = null; this.search = null;
      }
      this.wasFlying = flying;
      if (this.dazed > 0) this.dazed -= dt;
      // Flesh again after the Skeleton Gun: get moving at once, the shooter has been waiting.
      const bone = me.bone > 0;
      if (this.wasBone && !bone && this.rand() < skill.aware) {
        const a = me.aim + (this.rand() < 0.5 ? 1 : -1) * Math.PI / 2;
        this.dodge = { x: Math.cos(a), y: Math.sin(a), t: 0.4 };
        this.bolt = true;
      }
      this.wasBone = bone;
      // Blinded: does it keep its head?
      if (me.blind > 0.5 || RH.mucky(me)) {
        if (!this.blindT) { this.blindPanic = this.rand() < skill.panic; this.blindDir = null; }
        this.blindT += dt;
      } else this.blindT = 0;
    }

    // Blinded: a calm player backs off from where the enemy was, zig-zagging; a rattled one
    // stumbles about at random.
    blindMove(me, seen, dt) {
      this.blindDirT = (this.blindDirT || 0) - dt;
      if (!this.blindDir || this.blindDirT <= 0) {
        this.blindDirT = 0.3 + this.rand() * 0.6;
        const a = !this.blindPanic && seen.alive
          ? Math.atan2(me.y - seen.y, me.x - seen.x) + (this.rand() - 0.5) * 1.8
          : this.rand() * RH.TAU;
        const k = this.blindPanic ? 0.5 + this.rand() * 0.5 : 1;
        this.blindDir = [Math.cos(a) * k, Math.sin(a) * k];
      }
      return [this.blindDir[0], this.blindDir[1]];
    }

    // Dancing to a Booget bomb: the feet still shuffle, so a player with its wits about it
    // shuffles away from the enemy, sideways, instead of standing there.
    danceMove(me, seen, move) {
      if (!seen.alive || this.skill.aware < 0.4) return move;
      const dx = me.x - seen.x, dy = me.y - seen.y, d = RH.hypot(dx, dy) || 1;
      const ux = dx / d, uy = dy / d, s = this.strafe;
      return [(ux - uy * s) * 0.71, (uy + ux * s) * 0.71];
    }

    // Items and dangers it can see coming: a bottle or disco ball in the air (get clear, and do
    // not look at a bottle), a disco ball still pulling people in, a glare cloud, a Smile Dog
    // going for it, and on the army base the Leader's feet and blows. Read in time or not by skill.
    dodgeItems(me, move, inp, dt) {
      const game = this.game, skill = this.skill, W = RH.WEAPONS;
      let px = 0, py = 0;
      const away = (x, y, r, k) => {
        const dx = me.x - x, dy = me.y - y, d = RH.hypot(dx, dy);
        if (d > r) return;
        const w = k * (1 - d / r) + 0.3;
        px += (d > 1 ? dx / d : 1) * w; py += (d > 1 ? dy / d : 0) * w;
      };
      if (this.lookAway) { this.lookAway.t -= dt; if (this.lookAway.t <= 0) this.lookAway = null; }
      for (const b of game.projectiles) {
        if (b.owner === this.id || (b.type !== 'bottle' && b.type !== 'boogie')) continue;
        const d = RH.hypot(b.x - me.x, b.y - me.y);
        if (d > 700 || !game.lineClear(me.x, me.y, b.x, b.y)) continue;
        if (!this.rollFor(b, skill.aware)) continue;
        const reach = b.type === 'bottle' ? W.bottle.flash : W.boogie.danceR * 1.5;
        away(b.x + b.vx * 0.25, b.y + b.vy * 0.25, reach + 120, 2);
        if (b.type === 'bottle' && d < W.bottle.flash + 160) this.lookAway = { x: b.x, y: b.y, t: 0.5 };
      }
      for (const c of game.discos || []) {
        if (c.owner === this.id || W.boogie.disco - c.t > 1.3) continue;
        if (this.rollFor(c, skill.aware)) away(c.x, c.y, W.boogie.danceR * 0.75 + 70, 2.2);
      }
      // Karel's letters lying on the floor bite: step round them.
      for (const k of game.kaahs || []) {
        if (k.owner !== this.id && this.rollFor(k, 0.3 + skill.aware * 0.7)) away(k.x, k.y, k.half + 50, 1.3);
      }
      // Die Groene's lumps: not in those either (its own cannot hurt it).
      for (const g of game.goos || []) {
        if (g.owner !== this.id && g.owner !== -1 - this.id && this.rollFor(g, 0.3 + skill.aware * 0.7)) away(g.x, g.y, g.r + 48, 1.3);
      }
      for (const c of game.clouds || []) {
        if (this.rollFor(c, 0.3 + skill.aware * 0.7)) away(c.x, c.y, W.bottle.cloudR + 50, 1.6);
      }
      for (const d of game.pets || []) {
        if (d.owner === this.id || d.target !== this.id) continue;
        const dx = me.x - d.x, dy = me.y - d.y, dist = RH.hypot(dx, dy) || 1;
        const last = this.dogState.get(d);
        this.dogState.set(d, d.state);
        if (d.state === 2) {
          // Mid-leap: sidestep across its line (and hop), if it was read in time.
          if (last !== 2) this.dogDodge = this.rand() < skill.aware ? d : null;
          if (this.dogDodge === d && dist < 320) {
            const sp = RH.hypot(d.vx, d.vy) || 1;
            let sx = -d.vy / sp, sy = d.vx / sp;
            if (sx * dx + sy * dy < 0) { sx = -sx; sy = -sy; }
            px += sx * 2.5; py += sy * 2.5;
            if (me.ground && dist < 200 && this.rand() < 0.5) inp.jump = true;
          }
        } else if (dist < 520) {
          // Coming in: back off so it has to chase; a rattled player simply runs.
          const k = (1 - dist / 520) * (0.4 + 0.5 * skill.panic + 0.3 * skill.aware);
          px += (dx / dist) * k; py += (dy / dist) * k;
        }
      }
      const L = game.leader;
      if (L && L.act !== 'dormant' && game.leaderOn && game.leaderOn()) {
        const R = RH.LEADER_R || {}, k = 0.5 + 0.7 * skill.aware;
        away(L.x, L.y, 650, 1.1 * k);
        if (L.act === 'walk' && L.swing >= 0) away(L.fx1, L.fy1, (R.step || 200) + 140, 1.8 * k);
        if (this.leaderRoll === undefined || this.leaderRoll.n !== L.n) this.leaderRoll = { n: L.n, ok: this.rand() < 0.35 + skill.aware * 0.65 };
        if (this.leaderRoll.ok) {
          if (L.act === 'stomp' || L.act === 'throw') away(L.tx, L.ty, (R[L.act] || 340) + 140, 2.4);
          else if (L.act === 'swipe') away(L.x, L.y, (R.swipe || 1180) + 60, 1.5);
        }
      }
      if (px || py) {
        const l = RH.hypot(px, py), k = Math.min(1, l);
        move[0] = move[0] * (1 - k) + (px / l) * k;
        move[1] = move[1] * (1 - k) + (py / l) * k;
      }
    }

    // A little show after a kill when nobody else is about: a couple of hops, a weapon
    // flourish (out and back), or a nod down at the body. Anything happening cuts it short.
    show(me, seen, see, dt) {
      const game = this.game, inp = me.input;
      if (this.killT && game.time - this.killT < 0.25 && !this.emote) {
        this.killT = 0;
        if (!see && this.rand() < this.skill.celebrate) {
          const kinds = ['hops', 'flourish', 'nod', 'look'];
          const kind = kinds[Math.floor(this.rand() * kinds.length)];
          this.emote = { kind, t: 0, T: kind === 'flourish' ? 1.3 : kind === 'hops' ? 1.4 : 1.1, aim: me.aim, did: 0 };
        }
      }
      const e = this.emote;
      if (!e) return;
      if (see || me.flyT > 0 || me.blind > 0.5 || RH.mucky(me)) { this.emote = null; return; }
      e.t += dt;
      if (e.t >= e.T) { this.emote = null; return; }
      inp.fire = false; inp.ads = false;
      if (e.kind === 'hops') {
        inp.mx *= 0.2; inp.my *= 0.2;
        if (me.ground && e.t > 0.15 && this.rand() < 0.5) inp.jump = true;
        inp.pitch = me.pitch + (-0.35 - me.pitch) * Math.min(1, dt * 6);
      } else if (e.kind === 'flourish') {
        // Out and back: two weapon switches a beat apart.
        if ((e.did === 0 && e.t > 0.1) || (e.did === 1 && e.t > 0.75)) { e.did++; this.cyclePulse = true; inp.cycle = true; }
        else { this.cyclePulse = false; inp.cycle = false; }
      } else if (e.kind === 'nod') {
        inp.mx = 0; inp.my = 0;
        inp.pitch = -0.45 + Math.sin(e.t * 9) * 0.25;
      } else {
        // A look down where it happened, then round.
        inp.mx *= 0.4; inp.my *= 0.4;
        inp.pitch = me.pitch + (-0.5 - me.pitch) * Math.min(1, dt * 5);
        inp.aim = RH.wrapAngle(me.aim + Math.sin(e.t * 2.4) * 1.2 * dt);
      }
    }

    // The cinema's flood: hold jump to stay at the surface, out from under the wreck when the air runs low,
    // and a fresh press (a hop out of the water) when something is in the way.
    swim(me, inp) {
      const game = this.game, lv = game.waterLevel ? game.waterLevel() : 0;
      if (lv - me.z < 50) return;
      const under = me.air > 2 ? this.lintel(me, lv) : Infinity;
      // A doorway on the way with its top under water: down far enough to pass it, and up again behind it.
      if (under < Infinity) inp.jump = me.z < under - RH.BODY - 16;
      else inp.jump = this.unstick && this.unstick.hop && me.swim ? !me.jumpHeld : true;
      if (me.air < 5 && game.shipSolids && Math.abs(me.x) < 112 && me.y < -270) { inp.mx = me.x < 0 ? -1 : 1; inp.my = 0; }
    }

    // The underside of the lowest lintel a swimmer at the surface would run into over the next stretch of its way.
    lintel(me, lv) {
      const list = this.lintels || (this.lintels = this.game.arena.statics.filter((o) => o.move && o.base >= RH.BODY + 8 && o.base < 200));
      const to = this.path && this.path[0], d = to ? RH.hypot(to[0] - me.x, to[1] - me.y) : 0;
      let low = Infinity;
      if (!list.length || d < 1) return low;
      for (const o of list) {
        if (o.base >= low || o.base > lv + 24) continue;
        for (let s = 0; s <= 80; s += 20) if (RH.circleTouches(me.x + ((to[0] - me.x) / d) * s, me.y + ((to[1] - me.y) / d) * s, RH.PLAYER_R + 2, o)) { low = o.base; break; }
      }
      return low;
    }

    // How much more a spot counts for lying higher, while the water is up (0 on dry maps).
    highGround(x, y) {
      const lv = this.game.waterLevel ? this.game.waterLevel() : 0, fl = this.nav.floor;
      return lv > 0 && fl ? Math.min(1, lv / 76) * 0.006 * fl[this.nav.index(x, y)] : 0;
    }

    // Out of the ferry's way while the screen bulges, and off the aisle when a wave gathers: the sharper the
    // player, the more often it reads the signs in time.
    dodgeTide(me, move, inp) {
      const th = this.game.tideThreat ? this.game.tideThreat(me.x, me.y, me.z) : null;
      if (!th) { this.tideRoll = null; return; }
      if (!this.tideRoll || this.tideRoll.kind !== th.kind) this.tideRoll = { kind: th.kind, ok: this.rand() < 0.4 + 0.6 * this.skill.aware };
      if (!this.tideRoll.ok) return;
      const l = RH.hypot(th.dx, th.dy), k = th.kind === 'ferry' ? 0.9 : 0.65;
      move[0] = move[0] * (1 - k) + (th.dx / l) * k;
      move[1] = move[1] * (1 - k) + (th.dy / l) * k;
      // The seats shut the aisles in: over them, not against them.
      if (th.kind === 'ferry' && me.ground && !me.jumpHeld && Math.abs(me.vx) < 60) inp.jump = true;
    }

    // Round a burning drum in a bow, wide enough not to be there when it goes. A beginner cuts it finer.
    dodgeDrums(me, move) {
      for (const o of this.game.barrels) {
        if (!o.lit || o.dead) continue;
        const dx = me.x - o.x, dy = me.y - o.y, d = RH.hypot(dx, dy) || 1, r = RH.DRUM.reach + 30;
        if (d > r) continue;
        const w = (0.25 + 0.6 * this.skill.aware) * Math.min(1, (r - d) / 45);
        move[0] += (dx / d) * w; move[1] += (dy / d) * w;
        const l = RH.hypot(move[0], move[1]);
        if (l > 1) { move[0] /= l; move[1] /= l; }
      }
    }

    // The waking roundhouse: step out of slate shadows and steam rings, jump or sidestep a
    // handcar coming down the line. Not perfect, so bots still get caught now and then.
    dodgeHazards(me, move, inp) {
      this.dodgeTide(me, move, inp);
      this.dodgeDrums(me, move);
      const hz = this.game.hz;
      if (!hz || !(hz.heat > 0)) return;
      let px = 0, py = 0;
      const away = (x, y, r, k) => {
        const dx = me.x - x, dy = me.y - y, d = RH.hypot(dx, dy);
        if (d > r) return;
        const w = k * (1 - d / r) + 0.4;
        px += (d > 1 ? dx / d : 1) * w; py += (d > 1 ? dy / d : 0) * w;
      };
      for (const sl of hz.slates) away(sl.x, sl.y, RH.SLATE_R + 34, 1.6);
      for (const v of hz.vents) if (v.state) away(v.x, v.y, v.r + 30, 1.4);
      for (const c of hz.carts) {
        const rx = me.x - c.x, ry = me.y - c.y, along = rx * c.ux + ry * c.uy, off = rx * c.uy - ry * c.ux;
        if (along < -20 || along > (c.state === 2 ? 520 : 260) || Math.abs(off) > 70) continue;
        const side = off >= 0 ? 1 : -1;
        px += c.uy * side * 1.8; py += -c.ux * side * 1.8;
        if (c.state === 2 && along < 120 && me.ground && this.rand() < 0.5) inp.jump = true;
      }
      if (px || py) {
        const l = RH.hypot(px, py), k = Math.min(1, l);
        move[0] = move[0] * (1 - k) + (px / l) * k;
        move[1] = move[1] * (1 - k) + (py / l) * k;
      }
    }

    watchScore() {
      const game = this.game, me = game.players[this.id], foes = this.foes();
      const died = this.lastAlive !== undefined && this.lastAlive && !me.alive;
      this.lastAlive = me.alive;
      const mine = me.score, last = this.lastScores;
      if (last) {
        // With more than two, a foe scoring says little unless it was me who died.
        if (foes.length < 2 || died) {
          for (const f of foes) {
            if (f.score > (last.foes[f.id] || 0)) {
              this.streak++;
              const type = f.weapon ? f.weapon.type : 'pistol';
              this.killedBy[type] = (this.killedBy[type] || 0) + 1;
              break;
            }
          }
        }
        if (mine > last.mine) { this.streak = 0; if (me.alive) this.killT = game.time; }
      }
      const fs = {};
      for (const f of foes) fs[f.id] = f.score;
      this.lastScores = { mine, foes: fs };
    }

    power(weapon, ammo) {
      const w = RH.WEAPONS[weapon || 'pistol'];
      if (!weapon || weapon === 'pistol') return w.value;
      return 1 + (w.value - 1) * RH.clamp(0.35 + (ammo / w.ammo) * 0.9, 0, 1);
    }

    goalDone() {
      const g = this.goal;
      if (g.kind !== 'item') return false;
      const k = this.game.pickups.find((p) => p.id === g.id);
      return !k || k.gone || (!k.active && !this.skill.timers);
    }

    // Rough travel distance; going round the pit costs extra.
    reach(ax, ay, bx, by) {
      const tt = this.game.arena.turntable, R = tt ? tt.radius : 0;
      let d = RH.hypot(bx - ax, by - ay);
      const dx = bx - ax, dy = by - ay;
      const t = RH.clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const miss = RH.hypot(ax + dx * t, ay + dy * t);
      if (miss < R) d += (R - miss) * 0.9;
      return d * 1.18;
    }

    decide(me, foe, seen, see) {
      const game = this.game, skill = this.skill;
      // Two slots: how strong the best one is, and what the weakest (or an empty one) is worth.
      // (Their things gone to cloud: an empty hand is worth nothing, and any gun is worth the run.)
      const bare = RH.unarmed(me), none = bare ? 0 : 1;
      const carried = me.slots.filter((w) => w && w.type !== 'knol');
      const powers = me.slots.map((w) => (w && w.type !== 'knol' ? this.power(w.type, w.ammo) : none));
      // The Knol is never traded away, so the slot it sits in is not one a gun could go into.
      const tradeable = me.slots.filter((w) => !(w && w.type === 'knol')).map((w) => (w ? this.power(w.type, w.ammo) : none));
      const mine = Math.max(...powers), weakest = tradeable.length ? Math.min(...tradeable) : Infinity;
      const myType = me.weapon && me.weapon.type;
      const theirs = seen.weapon ? RH.WEAPONS[seen.weapon].value : 1;
      // Bleeding from a Smile Dog bite counts as health already gone.
      const hp = me.hp - (me.bleedT || 0) * 7;
      const options = [];

      for (const k of game.pickups) {
        if (k.gone) continue;
        if ((this.banned.get(k.id) || 0) > game.time) continue;
        // A sky spot is out of reach without fuel to fly up to it; with fuel it is worth the climb.
        const travel = this.reach(me.x, me.y, k.x, k.y) / RH.SPEED;
        if (game.plumb ? !game.gravReach(me, k, travel) : dryZ(k) > 40 && !(me.jet > 3)) continue;
        if (!k.active && !(skill.timers && !k.dropped && k.timer < travel + 1.5)) continue;
        let gain;
        if (k.item === 'medkit') {
          gain = ((100 - hp) / 100) * 6 - 0.6;
        } else if (k.item === 'knol') {
          gain = RH.hasType(me, 'knol') ? 0 : 3.2;
        } else if (k.item === 'jetpack') {
          gain = me.jet > 0 ? 0 : 1.3;
        } else if (k.item === 'storm') {
          // Two strikes, most of them on somebody else.
          gain = me.storm >= 2 ? 0 : me.storm > 0 ? 0.8 : 1.9;
        } else if (k.item === 'tp') {
          // A way out of a lost fight.
          gain = me.tp > 0 ? 0 : 1.4;
        } else if (k.item === 'boots') {
          // Spring Boots: one charge at a time, so worth the walk only without one.
          gain = me.boost > 0 ? 0 : 1.1;
        } else if (k.item === 'smile') {
          // A Smile Dog fights for whoever takes it; one at heel already makes another worth less.
          const dog = (game.pets || []).find((d) => d.owner === me.id);
          gain = dog ? (dog.t < 12 ? 1.2 : 0.3) : 2.6;
        } else {
          const w = RH.WEAPONS[k.item];
          const ammo = k.ammo == null ? w.ammo : k.ammo;
          const have = carried.find((c) => c.type === k.item);
          if (have) gain = ((w.ammo - have.ammo) / w.ammo) * 1.4 - 0.5;
          else gain = this.power(k.item, ammo) - weakest - 0.25 + (this.power(k.item, ammo) > mine ? 0.3 : 0);
          // Both slots full: only worth the walk if it is worth the trade (the rule useSwap uses).
          if (!have && me.slots[0] && me.slots[1] && this.power(k.item, ammo) <= weakest + 0.25) gain = 0;
          if (k.item === 'ray' && gain > 0) gain += 0.4;
          if (gain > 0) gain += (this.killedBy[k.item] || 0) * 0.15;
        }
        if (bare && RH.WEAPONS[k.item] && gain > 0) gain = gain * 1.6 + 1.2;
        if (gain <= 0) continue;
        if (seen.alive) {
          const lead = travel - this.reach(seen.x, seen.y, k.x, k.y) / RH.SPEED;
          if (lead > 0.8) gain *= 0.6;
        }
        if (!k.active) gain *= 0.75;
        options.push({ kind: 'item', id: k.id, x: k.x, y: k.y, item: k.item, score: (gain * 1.9) / (0.7 + travel) });
      }

      if (seen.alive) {
        const edge = (me.hp - seen.hp) / 100 + (mine - theirs) * 0.3 + this.mood - 0.5;
        const d = RH.hypot(seen.x - me.x, seen.y - me.y);
        let score = 0.95 + edge * 1.3;
        if (see) score += 0.4 + (d < 320 ? 0.45 : 0);
        else score -= Math.min(0.5, seen.age * 0.07);
        if (me.weapon && !seen.weapon) score += 0.45;
        if (seen.hp <= 30) score += 0.8;
        if (!me.weapon && !see) score -= 0.3;
        if (bare) { score -= 2; if (seen.weapon && seen.age < 2.5) options.push({ kind: 'hide', score: 1.1 }); }
        // Dancing, stunned or blinded in sight: go and finish it.
        if (see && helpless(foe)) score += 1.2 * skill.punish;
        options.push({ kind: 'fight', score: Math.max(0.15, score) });

        if (hp < 45 && seen.hp > hp + 10 && seen.age < 2.5 && !(see && helpless(foe))) {
          // Marked by Stay Connected it cannot hide well, but it can still break off.
          const marked = me.linkT > 0 ? 0.3 : 0;
          options.push({ kind: 'hide', score: (((55 - hp) / 55) * 2.4 * (1.3 - this.mood) + 0.3 + marked) * skill.retreat });
        }
        const closing = (seen.vx * (me.x - seen.x) + seen.vy * (me.y - seen.y)) / (d || 1);
        if (skill.tricks && !see && seen.age < 1.5 && (myType === 'shotgun' || myType === 'smg') && d > 180 && d < 620 && closing > 60) {
          options.push({ kind: 'ambush', score: 1.55 - this.mood * 0.5 });
        }
      } else {
        options.push({ kind: 'search', score: 0.35 + this.mood * 0.5 + (me.weapon ? 0.25 : 0) });
      }

      const old = this.goal;
      for (const o of options) if (old && o.kind === old.kind && o.id === old.id) o.score *= 1.3;
      options.sort((a, b) => b.score - a.score);
      const next = options[0];
      if (!old || old.kind !== next.kind || old.id !== next.id) {
        this.path = this.quest = null;
        this.pathTimer = 0;
        this.spot = null;
        this.moveTimer = 0;
        if (next.kind === 'ambush') next.until = game.time + 1.6 + this.rand() * 1.6;
      } else {
        next.until = old.until;
      }
      this.goal = next;
      if (next.kind === 'ambush' && game.time > next.until) this.goal = { kind: 'fight', score: next.score };
    }

    // Extra path cost for floor the enemy can see.
    exposure(seen, weight) {
      if (!weight || !seen || !seen.alive) return null;
      const nav = this.nav, game = this.game, T = nav.tiles || (nav.tiles = tiles(nav)), memo = new Uint8Array(T.n);
      let sees = null;
      return (k) => {
        const t = T.at[k];
        let v = memo[t];
        if (v === 0) {
          const bx = (Math.floor(nav.cx(k) / 60) + 0.5) * 60, by = (Math.floor(nav.cy(k) / 60) + 0.5) * 60;
          if (!sees) sees = game.lookout(seen.x, seen.y);
          v = memo[t] = sees(bx, by) ? 2 : 1;
        }
        return v === 2 ? weight : 0;
      };
    }

    follow(me, tx, ty, extra, dt) {
      this.pathTimer -= dt;
      const moved = this.pathTarget ? RH.hypot(tx - this.pathTarget[0], ty - this.pathTarget[1]) : Infinity;
      const version = this.game.turntable.state === 'turn' ? -1 : this.game.turntable.turns * 100 + this.game.worldVersion;
      // (One under way for a mark that has only shifted a little is finished first.)
      const due = this.quest ? moved > 400 || version !== this.pathVersion : (!this.path && !(this.noWay > this.game.time)) || this.pathTimer <= 0 || moved > 90 || version !== this.pathVersion;
      if (due) {
        // A way can lead past a hundred thousand cells on the army base, and one that keeps out of sight is slow to work
        // out anywhere: it is looked for a part at a time, walking on the old way meanwhile, so no single frame has to
        // wait for all of it.
        this.quest = this.nav.seek(this.game, me.x, me.y, tx, ty, extra, this.desk || (this.desk = this.nav.desk()));
        this.pathTarget = [tx, ty];
        this.pathVersion = version;
        this.pathTimer = 0.45 + this.rand() * 0.25;
      } else if (this.quest) this.pathTimer += dt;
      if (this.quest && this.nav.search(this.quest, CELLS(this.nav) * (this.path ? 1 : 3))) {
        this.path = this.nav.route(this.quest, me.x, me.y, true);
        this.quest = null;
        // No way there: not looked for again on every single step.
        if (!this.path) this.noWay = this.game.time + 0.4;
      }
      if (!this.path) return [0, 0];
      while (this.path.length > 1 && RH.hypot(this.path[0][0] - me.x, this.path[0][1] - me.y) < 18) this.path.shift();
      const p = this.path[0];
      const dx = p[0] - me.x, dy = p[1] - me.y, d = RH.hypot(dx, dy);
      if (d < 7) return [0, 0];
      return [dx / d, dy / d];
    }

    // Plumb: standing where the sky is about to have it, under the slab with it. The better the player, the sooner
    // the signs are read; a beginner now and then not at all.
    shelter(me, dt) {
      const game = this.game, sk = this.skill;
      const doom = me.inv ? Infinity : game.gravDoom(me.x, me.y, 4.2);
      if (doom === Infinity) { this.doomRoll = null; return null; }
      if (this.doomRoll === null || this.doomRoll === undefined) this.doomRoll = this.rand() < 0.62 + 0.38 * sk.aware ? 4.2 - this.rand() * 1.2 * (1 - sk.aware) : 1.2;
      if (doom > this.doomRoll) return null;
      const [x, y] = game.gravRefuge(me.x, me.y), away = RH.hypot(x - me.x, y - me.y);
      if (away / RH.SPEED > doom * 0.6 && me.dashCd <= 0) me.input.dash = true;
      return this.follow(me, x, y, null, dt);
    }

    riding(me) {
      const g = this.game;
      return !!g.arena.turntable && g.turntable.state === 'turn' && RH.hypot(me.x, me.y) < g.arena.turntable.radius;
    }

    steer(me, seen, see, dt) {
      const goal = this.goal, skill = this.skill, game = this.game;
      const out = game.plumb && this.shelter(me, dt);
      if (out) return out;
      // Brought up by a lift, and nobody there to fight: back down the same way after a while.
      if (me.grip && !me.lift && !see && !game.players.some((q) => q.alive && q.id !== me.id && q.inv === me.inv)) {
        this.alone = (this.alone || 0) + dt;
        if (this.alone > 7 && !(goal.kind === 'item')) { let c = null; for (const q of game.plumb.columns) if (!c || RH.hypot(q.x - me.x, q.y - me.y) < RH.hypot(c.x - me.x, c.y - me.y)) c = q; if (c) return this.follow(me, c.x, c.y, null, dt); }
      } else this.alone = 0;
      // On a turning deck the only floor is the deck itself.
      if (this.riding(me)) {
        const a = game.turntable.angle, along = me.x * Math.cos(a) + me.y * Math.sin(a);
        const s = Math.abs(along) > 120 ? -Math.sign(along) : this.strafe * 0.7;
        return [Math.cos(a) * s, Math.sin(a) * s];
      }
      if (goal.kind === 'item') {
        const k = game.pickups.find((p) => p.id === goal.id);
        if (!k) return [0, 0];
        let m = this.follow(me, k.x, k.y, this.exposure(me.hp < 60 ? seen : null, skill.flank), dt);
        const left = RH.hypot(k.x - me.x, k.y - me.y);
        // A spot on top of something: the path ends at its foot, so close in (or once up level with it) go straight for it.
        if (climb(game, k) > 40 && left > 6 && left < 200 && ((me.inv ? me.z < k.z + 24 : me.z > (k.z || 0) - 24) || (!m[0] && !m[1]))) m = [(k.x - me.x) / left, (k.y - me.y) / left];
        // No way there from here (a pocket the grid can't see out of): give it up for a while, and nudge loose.
        if (!m[0] && !m[1] && !this.path && left > RH.PICK_R) {
          this.banned.set(goal.id, game.time + 4);
          this.goal = null;
          const a = this.rand() * RH.TAU;
          this.unstick = { x: Math.cos(a), y: Math.sin(a), t: 0.35, hop: true };
          return [0, 0];
        }
        if (see && skill.peek && left > 140) return this.weave(m);
        if (see && skill.dodge > 0.5 && left > 260 && me.dashCd <= 0 && this.rand() < dt * 1.5) me.input.dash = true;
        return m;
      }
      if (goal.kind === 'hide' && seen.alive) return this.hide(me, seen, dt);
      if (goal.kind === 'ambush' && seen.alive) return this.ambush(me, seen, dt);
      if (goal.kind === 'fight' && seen.alive) return this.fight(me, seen, see, dt);
      return this.patrol(me, dt);
    }

    // Sweep the places an opponent is likely to turn up.
    patrol(me, dt) {
      const game = this.game;
      if (this.search && RH.hypot(this.search[0] - me.x, this.search[1] - me.y) < 70) {
        this.visited.push(this.search);
        if (this.visited.length > 6) this.visited.shift();
        this.search = null;
      }
      if (!this.search) {
        const tt = game.arena.turntable, R = tt ? tt.radius + 90 : 0;
        const here = (q) => !game.plumb || ((q.up ? 1 : 0) === me.inv && game.gravDoom(q.x, q.y, 6) === Infinity);
        const places = game.arena.spawns.filter(here).map((s) => [s.x * 0.88, s.y * 0.88])
          .concat(game.pickups.filter((k) => !k.center && !k.dropped && !k.sky && !k.gone && here(k)).map((k) => [k.x, k.y]))
          .concat(tt ? [[R, 0], [-R, 0], [0, R], [0, -R]] : [])
          // With the sea in the building people gather at the back of the stalls, the highest rows.
          .concat(game.waterLevel && game.waterLevel() > 30 ? [[300, -880], [-300, -880]] : []);
        let best = null, bs = -Infinity;
        for (const p of places) {
          let s = this.rand() * 900 - this.reach(me.x, me.y, p[0], p[1]) * 0.35 + this.highGround(p[0], p[1]) * 260;
          for (const v of this.visited) if (RH.hypot(p[0] - v[0], p[1] - v[1]) < 260) s -= 600;
          if (s > bs) { bs = s; best = p; }
        }
        this.search = best || [me.x, me.y];
        this.path = this.quest = null;
      }
      const m = this.follow(me, this.search[0], this.search[1], null, dt);
      if (!m[0] && !m[1]) this.search = null;
      return m;
    }

    weave(m) {
      const s = this.strafe * 0.55;
      const x = m[0] - m[1] * s, y = m[1] + m[0] * s, l = RH.hypot(x, y) || 1;
      return [x / l, y / l];
    }

    open(grid, me, x, y) {
      return grid[this.nav.index(x, y)] && this.nav.walkLine(grid, me.x, me.y, x, y);
    }

    nearBarrel(x, y, r) {
      // One that burns can go up on its own: better further off.
      return this.game.barrels.some((b) => !b.dead && RH.hypot(b.x - x, b.y - y) < r + (b.lit ? 30 : 0));
    }

    fight(me, seen, see, dt) {
      const game = this.game, skill = this.skill, nav = this.nav;
      const type = game.weaponOf(me), w = RH.WEAPONS[type];
      let ideal = w.ideal;
      if (seen.weapon === 'shotgun' && type !== 'shotgun') ideal = Math.max(ideal, 330);
      if (seen.hp < 30 && me.hp > 40) ideal *= 0.65;
      // They can't fight back: close in for the sure kill (a beginner just carries on as it was).
      const prey = see && helpless(this.target) && skill.punish > 0.5;
      if (prey) ideal = Math.min(w.ideal, type === 'shotgun' ? 110 : type === 'rifle' ? 450 : 220);
      const d = RH.hypot(seen.x - me.x, seen.y - me.y);
      const grid = nav.grid(game);

      if (see && d < w.ideal * 2.2 + 200) {
        this.path = this.quest = null;
        this.moveTimer -= dt;
        const reached = this.spot && RH.hypot(this.spot[0] - me.x, this.spot[1] - me.y) < 14;
        if (!this.spot || reached || this.moveTimer <= 0) {
          this.moveTimer = 0.16 + this.rand() * 0.22;
          // Step out to shoot, step back while the weapon cycles.
          const wantSight = prey || !(skill.peek && w.rate > 0.55 && me.cool > 0.38);
          const fx = (seen.x - me.x) / (d || 1), fy = (seen.y - me.y) / (d || 1);
          let best = null, bs = -Infinity;
          for (let i = 0; i < 24; i++) {
            const a = (i / 12) * RH.TAU + (i >= 12 ? 0.26 : 0);
            const r = i >= 12 ? 160 : 75;
            const x = me.x + Math.cos(a) * r, y = me.y + Math.sin(a) * r;
            if (!this.open(grid, me, x, y)) continue;
            const sight = game.lineClear(x, y, seen.x, seen.y);
            const nd = RH.hypot(seen.x - x, seen.y - y);
            let s = sight === wantSight ? 2.2 : 0;
            s -= Math.abs(nd - ideal) / 190;
            s += (Math.cos(a) * -fy + Math.sin(a) * fx) * this.strafe * 1.1;
            if (seen.weapon === 'shotgun' && nd < 250) s -= 1.4;
            if (this.nearBarrel(x, y, 115)) s -= 1.3;
            if (skill.peek && sight) {
              // Cover within a step is worth holding near.
              if (!game.lineClear(x - fy * 55, y + fx * 55, seen.x, seen.y) || !game.lineClear(x + fy * 55, y - fx * 55, seen.x, seen.y)) s += 0.55;
            }
            s += this.highGround(x, y) + this.rand() * 0.5;
            if (s > bs) { bs = s; best = [x, y]; }
          }
          this.spot = best;
        }
        if (!this.spot) return [0, 0];
        const dx = this.spot[0] - me.x, dy = this.spot[1] - me.y, l = RH.hypot(dx, dy);
        if (l < 8) return [0, 0];
        // A beginner plants its feet to shoot; a sharpshooter stops dead for the precise shot.
        if (this.standing && me.cool <= 0 && this.lock > 0.15) return [0, 0];
        if (skill.counter && (type === 'rifle' || type === 'crossbow' || type === 'revolver' || type === 'bone' || type === 'meeuw' || type === 'groen') && this.lock > 0.25 && me.cool <= 0 && d > 350 && !prey) return [0, 0];
        if (skill.dodge > 0.5 && (seen.hp < 30 || prey) && d > ideal + 150 && me.dashCd <= 0) me.input.dash = true;
        return [dx / l, dy / l];
      }

      // No shot from here: walk to somewhere that has one, preferably off the direct line.
      this.moveTimer -= dt;
      if (!this.spot || this.moveTimer <= 0 || !game.lineClear(this.spot[0], this.spot[1], seen.x, seen.y)) {
        this.moveTimer = 0.8 + this.rand() * 0.6;
        const base = Math.atan2(me.y - seen.y, me.x - seen.x);
        let best = null, bs = Infinity;
        for (let i = 0; i < 28; i++) {
          const off = ((i % 14) / 14) * RH.TAU;
          const r = (i < 14 ? 0.8 : 0.4) * Math.min(ideal, 450) + 40;
          const x = seen.x + Math.cos(base + off) * r, y = seen.y + Math.sin(base + off) * r;
          if (Math.abs(x) > game.arena.w / 2 - 30 || Math.abs(y) > game.arena.h / 2 - 30) continue;
          if (!grid[nav.index(x, y)] || !game.lineClear(x, y, seen.x, seen.y)) continue;
          const swing = RH.wrapAngle(off);
          let s = this.reach(me.x, me.y, x, y);
          s -= skill.flank * 130 * Math.max(0, Math.sin(swing * this.flankSide));
          if (this.nearBarrel(x, y, 115)) s += 250;
          s += this.rand() * 90 - this.highGround(x, y) * 110;
          if (s < bs) { bs = s; best = [x, y]; }
        }
        this.spot = best || [seen.x, seen.y];
      }
      const m = this.follow(me, this.spot[0], this.spot[1], this.exposure(seen, skill.flank), dt);
      if (m[0] === 0 && m[1] === 0) {
        this.spot = null;
        if (!see && this.mem && !this.mem.seen) this.mem = null;
      }
      return m;
    }

    hide(me, seen, dt) {
      const game = this.game, nav = this.nav;
      this.moveTimer -= dt;
      const safe = this.spot && !game.lineClear(seen.x, seen.y, this.spot[0], this.spot[1]);
      if (!safe || this.moveTimer <= 0) {
        this.moveTimer = 0.9;
        const grid = nav.grid(game);
        let best = null, bs = -Infinity;
        for (let i = 0; i < 40; i++) {
          const a = this.rand() * RH.TAU, r = 60 + this.rand() * 420;
          const x = me.x + Math.cos(a) * r, y = me.y + Math.sin(a) * r;
          if (Math.abs(x) > game.arena.w / 2 - 30 || Math.abs(y) > game.arena.h / 2 - 30) continue;
          if (!grid[nav.index(x, y)] || game.lineClear(seen.x, seen.y, x, y)) continue;
          let s = RH.hypot(x - seen.x, y - seen.y) * 0.6 - this.reach(me.x, me.y, x, y);
          for (const k of game.pickups) if (k.item === 'medkit' && k.active && !k.gone) s += Math.max(0, 320 - RH.hypot(x - k.x, y - k.y)) * 1.5;
          if (s > bs) { bs = s; best = [x, y]; }
        }
        this.spot = best;
      }
      if (!this.spot) return this.fight(me, seen, true, dt);
      if (me.dashCd <= 0 && this.skill.dodge > 0.5 && game.lineClear(seen.x, seen.y, me.x, me.y) && this.rand() < dt * 3) me.input.dash = true;
      return this.follow(me, this.spot[0], this.spot[1], this.exposure(seen, this.skill.flank * 2), dt);
    }

    ambush(me, seen, dt) {
      const game = this.game, nav = this.nav;
      if (!this.spot) {
        const grid = nav.grid(game);
        let best = null, bs = Infinity;
        for (let i = 0; i < 32; i++) {
          const a = this.rand() * RH.TAU, r = this.rand() * 180;
          const x = me.x + Math.cos(a) * r, y = me.y + Math.sin(a) * r;
          if (!grid[nav.index(x, y)] || game.lineClear(seen.x, seen.y, x, y)) continue;
          const s = r + RH.hypot(x - seen.x, y - seen.y) * 0.3;
          if (s < bs) { bs = s; best = [x, y]; }
        }
        this.spot = best || [me.x, me.y];
      }
      if (RH.hypot(this.spot[0] - me.x, this.spot[1] - me.y) < 16) return [0, 0];
      return this.follow(me, this.spot[0], this.spot[1], null, dt);
    }

    // Sidestep, jump or dash out of the way of incoming fire.
    evade(me, foe, seen, see, dt) {
      const game = this.game, skill = this.skill;
      if (this.dodge) {
        this.dodge.t -= dt;
        if (this.dodge.t <= 0) this.dodge = null;
      }
      const side = (ux, uy) => {
        let px = -uy, py = ux;
        if (px * me.vx + py * me.vy < 0) { px = -px; py = -py; }
        const grid = this.nav.grid(game);
        if (!grid[this.nav.index(me.x + px * 70, me.y + py * 70)]) { px = -px; py = -py; }
        return [px, py];
      };
      for (const b of game.projectiles) {
        if (b.owner === this.id || this.seenShots.has(b) || game.time - b.born < skill.react * 0.6) continue;
        const rx = me.x - b.x, ry = me.y - b.y;
        const v2 = b.vx * b.vx + b.vy * b.vy || 1;
        const t = (rx * b.vx + ry * b.vy) / v2;
        if (t < 0 || t > 0.7) continue;
        const miss = RH.hypot(rx - b.vx * t, ry - b.vy * t);
        const rocket = !!RH.WEAPONS[b.type].rocket;
        if (miss > (rocket ? 120 : RH.PLAYER_R + 16)) continue;
        this.seenShots.add(b);
        if (this.rand() > skill.dodge) continue;
        const sp = Math.sqrt(v2);
        const [px, py] = side(b.vx / sp, b.vy / sp);
        this.dodge = { x: px, y: py, t: Math.min(0.35, t + 0.1) };
        if (rocket && this.rand() < 0.5) me.input.jump = true;
        if ((rocket || b.dmg >= 30) && me.dashCd <= 0) me.input.dash = true;
      }
      const ray = this.rayThreat(me, foe, seen, see);
      if (ray) {
        const dx = me.x - ray.x, dy = me.y - ray.y, d = RH.hypot(dx, dy) || 1;
        if (this.rayRoll === undefined) this.rayRoll = this.rand() < skill.dodge;
        if (this.rayRoll) {
          const [px, py] = side(dx / d, dy / d);
          this.dodge = { x: px, y: py, t: 0.18 };
          if (ray.charge > RH.WEAPONS[game.weaponOf(ray.foe)].charge - 0.09 && me.dashCd <= 0) me.input.dash = true;
        }
      } else this.rayRoll = undefined;
      return this.dodge ? [this.dodge.x, this.dodge.y] : null;
    }

    // A charging beam aimed our way: the target's if it is in sight, else anybody else's who
    // was glimpsed a moment ago and is pointing at us.
    rayThreat(me, foe, seen, see) {
      if (see && seen.charge > 0.08) return { x: seen.x, y: seen.y, charge: seen.charge, foe };
      const t = this.game.time;
      for (const f of this.foes()) {
        if (f === foe || !f.alive || !(f.charge > 0.08)) continue;
        const k = this.know[f.id];
        if (!k || !k.seen || t - k.t > 0.5 || me.blind > 0.5 || RH.mucky(me)) continue;
        const dx = me.x - f.x, dy = me.y - f.y;
        if (Math.abs(RH.wrapAngle(Math.atan2(dy, dx) - f.aim)) > 0.35) continue;
        return { x: f.x, y: f.y, charge: f.charge, foe: f };
      }
      return null;
    }

    checkStuck(me, move, dt) {
      this.stuckTimer += dt;
      if (!this.stuckFrom) this.stuckFrom = [me.x, me.y, 0];
      this.stuckFrom[2] += RH.hypot(move[0], move[1]) * dt;
      if (this.stuckTimer < 0.8) return;
      const went = RH.hypot(me.x - this.stuckFrom[0], me.y - this.stuckFrom[1]);
      if (this.stuckFrom[2] > 0.5 && went < 22) {
        const a = this.rand() * RH.TAU;
        this.unstick = { x: Math.cos(a), y: Math.sin(a), t: 0.3, hop: this.rand() < 0.5 };
        this.path = this.quest = null;
        this.spot = null;
        this.search = null;
        if (this.goal && this.goal.kind === 'item') this.banned.set(this.goal.id, this.game.time + 3);
        this.goal = null;
      }
      this.stuckTimer = 0;
      this.stuckFrom = null;
    }

    // A hand on a mouse: quick across a big turn, slowing to land on the target. A sudden new
    // target is flicked at and overshot a little (less the better the player), then pulled back.
    // In a machine (src/vehbot.js) the plain steady turn is kept.
    turnToward(me, yaw, pitch, dt) {
      const sk = this.skill, human = !(me.veh >= 0);
      let want = yaw;
      if (human) {
        const jump = this.lastWant == null ? 0 : Math.abs(RH.wrapAngle(yaw - this.lastWant));
        this.lastWant = yaw;
        const d0 = RH.wrapAngle(yaw - me.aim);
        if (jump > 0.35 && Math.abs(d0) > 0.35) this.flick = d0 * (sk.overshoot || 0) * (0.5 + this.rand());
        if (this.flick && Math.abs(d0) < Math.abs(this.flick) * 1.5) this.flick *= Math.exp(-dt * 6);
        if (Math.abs(this.flick) < 0.002) this.flick = 0;
        want = yaw + this.flick;
      }
      const diff = RH.wrapAngle(want - me.aim);
      const e = sk.ease === undefined ? 1 : sk.ease;
      const step = sk.turn * dt * (human ? e + (1 - e) * Math.min(1, Math.abs(diff) / 0.5) : 1);
      me.input.aim = RH.wrapAngle(me.aim + RH.clamp(diff, -step, step));
      me.input.pitch = me.pitch + RH.clamp(pitch - me.pitch, -step, step);
      return [Math.abs(RH.wrapAngle(yaw - me.input.aim)), Math.abs(pitch - me.input.pitch)];
    }

    // Moments it is not really aiming: turned away from a bottle about to burst, coming round
    // after a throw, or blinded (calm: holds on the last place it saw them and sprays there with
    // an automatic; rattled: the aim wanders and a nervous finger fires now and then).
    override(me, seen, dt) {
      const game = this.game, inp = me.input;
      const w = RH.WEAPONS[game.weaponOf(me)];
      if (this.lookAway) {
        this.turnToward(me, Math.atan2(me.y - this.lookAway.y, me.x - this.lookAway.x), -0.25, dt);
        return true;
      }
      if (this.dazed > 0) {
        this.turnToward(me, me.aim + Math.sin(game.time * 3.3 + this.id) * 1.2, Math.sin(game.time * 2.1) * 0.25, dt);
        return true;
      }
      if (me.blind > 0.5 || RH.mucky(me)) {
        if (this.blindPanic) {
          this.turnToward(me, me.aim + Math.sin(game.time * 2.7 + this.id * 3) * 1.4, Math.sin(game.time * 1.9) * 0.3, dt);
          inp.fire = !w.throw && !w.howl && Math.sin(game.time * 4.1 + this.id) > 0.6;
        } else if (seen.alive && seen.age < 2.5) {
          this.aimAt(me, seen.x, seen.y, seen.z + (this.target && this.target.inv ? -48 : 48), dt);
          inp.fire = AUTO(w) && game.loaded(me) > 0 && Math.sin(game.time * 5 + this.id) > -0.2;
        } else this.turnToward(me, me.aim + 1, 0, dt);
        return true;
      }
      return false;
    }

    aimAt(me, x, y, z, dt) {
      const d = RH.hypot(x - me.x, y - me.y) || 1;
      return this.turnToward(me, Math.atan2(y - me.y, x - me.x), Math.atan2(z - RH.eyeZ(me), d), dt);
    }

    shoot(me, foe, seen, see, move, dt) {
      const game = this.game, skill = this.skill, inp = me.input;
      const type = game.weaponOf(me), w = RH.WEAPONS[type];
      inp.fire = false;
      inp.ads = false;
      if (RH.unarmed(me)) { if (seen.alive) this.aimAt(me, seen.x, seen.y, seen.z + 48, dt); return; }

      this.errTimer -= dt;
      if (this.errTimer <= 0) {
        this.errTimer = 0.16 + this.rand() * 0.3;
        this.errGoal = this.rand() * 2 - 1;
        this.errUpGoal = this.rand() * 2 - 1;
      }
      this.errNow += (this.errGoal - this.errNow) * Math.min(1, dt * 8);
      this.errUp += (this.errUpGoal - this.errUp) * Math.min(1, dt * 8);

      if (this.override(me, seen, dt)) return;

      const barrel = skill.tricks && see ? this.barrelShot(me, seen) : null;
      if (barrel) {
        const off = this.aimAt(me, barrel.x, barrel.y, 24, dt);
        if (off[0] < 0.025 && off[1] < 0.035) inp.fire = true;
        return;
      }

      if (!seen.alive) {
        // Look where it is going, sweeping the corners.
        const ahead = move[0] || move[1] ? Math.atan2(move[1], move[0]) : me.aim + 1;
        // Now and then a glance over the shoulder: a good player checks its back far more.
        this.checkT -= dt;
        if (this.checkT <= 0) {
          this.checkT = 2.5 + this.rand() * 5;
          if (this.rand() < skill.check) this.lookBack = 0.5 + this.rand() * 0.35;
        }
        if (this.lookBack > 0) {
          this.lookBack -= dt;
          this.turnToward(me, ahead + Math.PI * 0.9 * this.flankSide, 0, dt);
          return;
        }
        // A beginner's mind wanders: the odd look at nothing in particular.
        if (this.rand() < dt * skill.slip * 2) this.lookBack = -0.6;
        if (this.lookBack < 0) {
          this.lookBack = Math.min(0, this.lookBack + dt);
          this.turnToward(me, ahead + 1.3 * this.flankSide, -0.35, dt);
          return;
        }
        this.turnToward(me, ahead + Math.sin(game.time * 2.1 + this.id * 2) * 0.85, 0, dt);
        return;
      }

      const eye = RH.eyeZ(me);
      if (!see) {
        if (type === 'launcher' && skill.tricks && seen.age < 2) {
          const p = this.splashSpot(me, seen);
          if (p) {
            const off = this.aimAt(me, p[0], p[1], 24, dt);
            if (off[0] < 0.035 && off[1] < 0.05) inp.fire = true;
            return;
          }
        }
        // Keep the muzzle on where the enemy was; just lost round a corner, keep spraying it.
        const off = this.aimAt(me, seen.x, seen.y, seen.z + (this.target && this.target.inv ? -48 : 48), dt);
        if (this.prefireOn && seen.age < 0.7 && AUTO(w) && game.loaded(me) > (w.mag || 30) * 0.3 && off[0] < 0.08 && off[1] < 0.1) inp.fire = true;
        if (me.charge > 0) inp.fire = true;
        return;
      }

      // Lead the target: where will it be when the shot arrives?
      const d0 = RH.hypot(seen.x - me.x, seen.y - me.y);
      const windup = w.charge ? Math.max(0, w.charge - me.charge) : 0;
      const flight = windup + (w.beam || w.howl || !w.speed ? 0 : d0 / w.speed);
      // Aim at the real body: the chest (or the head, for a sharpshooter's life) of the
      // posed skeleton, carried over to where the bot believes the enemy is.
      const chest = game.aimOffset(foe, 'chest'), skull = game.aimOffset(foe, 'head');
      const aimAt = w.rocket ? null : this.headAim ? skull : chest;
      let tx = seen.x + (aimAt ? aimAt[0] : 0) + seen.vx * (skill.react * 0.6 + flight) * skill.lead;
      let ty = seen.y + (aimAt ? aimAt[1] : 0) + seen.vy * (skill.react * 0.6 + flight) * skill.lead;
      let tz = seen.z + (aimAt ? aimAt[2] : game.plumb ? (foe.inv ? -20 : 20) : seen.z < 5 ? 8 : 36);
      if (!game.clear3(me.x, me.y, eye, tx, ty, tz)) {
        tx = seen.x + skull[0]; ty = seen.y + skull[1];
        if (!game.clear3(me.x, me.y, eye, tx, ty, tz)) tz = seen.z + skull[2];
      }

      // The glob falls on its way over, a crossbow's bolt a little too: aim that much above.
      if (type === 'drek' || type === 'crossbow') tz += (me.inv ? -1 : 1) * 0.5 * w.gravity * flight * flight;

      const d = RH.hypot(tx - me.x, ty - me.y) || 1;
      const lateral = Math.abs(seen.vx * -(ty - me.y) + seen.vy * (tx - me.x)) / d;
      // The error never shrinks below floor of itself: an easy bot keeps missing some even at rest.
      const fl = skill.floor === undefined ? 0.3 : skill.floor;
      const wobble = skill.err * (fl + (1 - fl) * Math.exp(-this.lock * skill.settle)) * (1 + lateral / 420) * (me.muckT > 0 ? 1 + 3 * me.muck : 1);
      // Sights up at range, and pull back down against the kick.
      inp.ads = d > (type === 'rifle' ? 200 : 260) && me.reload <= 0 && skill.aim > 0.5 && (skill.aim >= 1 || d > 330 || type === 'rifle');
      // A minigun is kept turning as long as there is somebody to shoot at.
      if (w.spin && me.reload <= 0 && d < 1000) inp.ads = true;
      // A hit knocks the aim off for a moment (see feel).
      const yaw = Math.atan2(ty - me.y, tx - me.x) + this.errNow * wobble - me.punchY * skill.comp + this.punchYaw;
      const pitch = Math.atan2(tz - eye, d) + this.errUp * wobble * 0.55 - me.punchP * skill.comp + this.punchPitch;
      const off = this.turnToward(me, yaw, pitch, dt);

      const spread = game.spreadOf(me);
      // Fire when the crosshair is on the body: torso half-width across, chest height up and down.
      const tol = Math.atan((this.headAim && !w.rocket ? 7 : 12) / Math.max(30, d)) + spread * 0.6;
      const tolUp = Math.atan((this.headAim && !w.rocket ? 8 : 22) / Math.max(30, d)) + spread * 0.6;
      const range = { pistol: 1100, revolver: 1300, burst: 1700, crossbow: 1500, mini: 900, smg: 800, ar: 1500, shotgun: 400, rifle: 2600, launcher: 1100, drek: 900, ray: 3000, knol: 900, stay: 900, bottle: 650, boogie: 620, yeet: 1600, bone: 1100, meeuw: 1500, groen: 900 }[type] || 900;
      let ok = off[0] < tol && off[1] < tolUp && d < range;
      // A bottle thrown too close blinds the thrower too.
      if (type === 'bottle' && d < 320) ok = false;
      // Nor is a splash of your own muck any good.
      if (type === 'drek' && d < 130) ok = false;
      // A Booget bomb is no use once they are already dancing.
      if (type === 'boogie' && foe.dance > 0.6) ok = false;
      // Bones cannot be hurt: wait for the flesh to come back.
      if (foe.bone > 0.12) ok = false;
      // Goo soaks it up, and up close the lumps come back at the shooter. A second dose of slime does nothing at all.
      if (foe.goo > 0 && (type === 'groen' || d < 260 * skill.aware)) ok = false;
      if (w.rocket && ok) {
        const c = Math.cos(inp.aim), s = Math.sin(inp.aim);
        const hit = game.raycast(me.x, me.y, me.x + c * 220, me.y + s * 220);
        if (d < 140 || (hit && hit.t * 220 < 140)) ok = false;
      }
      if (foe.invuln > 0.25) ok = false;

      // A sniper shot is only worth taking with the sights settled.
      if (type === 'rifle' && skill.aim > 0.5 && d > 320 && me.ads < 0.9) ok = false;

      // Lesser opponents pause between bursts.
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.firing = this.rand() < skill.burst;
        this.burstTimer = 0.25 + this.rand() * 0.5;
      }
      inp.fire = (ok && this.firing) || me.charge > 0;
      // A semi-automatic gun (the Skeleton Gun) wants a fresh pull per shot: let go between them.
      if (w.semi) { if (inp.fire && this.semiHeld && me.cool <= 0) inp.fire = false; this.semiHeld = inp.fire; }
      // Karel: draw a breath worth the distance (and a bit of luck), and let go with the sights on them.
      if (type === 'meeuw') {
        if (me.charge > 0) {
          if (!this.kaahWant) this.kaahWant = RH.clamp(0.6 + d / 500 + this.rand() * 3, 0.6, 9);
          const done = me.charge >= this.kaahWant && (ok || me.charge > this.kaahWant + 1.5);
          inp.fire = !done;
          if (done) this.kaahWant = 0;
        } else inp.fire = ok && this.firing && me.cool <= 0;
      }
    }

    barrelShot(me, seen) {
      const type = this.game.weaponOf(me);
      if (type === 'shotgun' || type === 'launcher' || type === 'drek' || type === 'knol' || type === 'bottle' || type === 'boogie' || type === 'yeet') return null;
      for (const b of this.game.barrels) {
        if (b.dead || RH.hypot(b.x - seen.x, b.y - seen.y) > 105) continue;
        const d = RH.hypot(b.x - me.x, b.y - me.y);
        if (d < 200) continue;
        const k = 1 - 18 / d, eye = RH.eyeZ(me);
        if (!this.game.clear3(me.x, me.y, eye, me.x + (b.x - me.x) * k, me.y + (b.y - me.y) * k, eye + (24 - eye) * k)) continue;
        return b;
      }
      return null;
    }

    // A wall close to a hidden enemy makes a fine rocket target.
    splashSpot(me, seen) {
      const base = Math.atan2(seen.y - me.y, seen.x - me.x);
      const d = RH.hypot(seen.x - me.x, seen.y - me.y);
      if (d > 900) return null;
      let best = null, bd = 90;
      for (let i = -6; i <= 6; i++) {
        const a = base + i * 0.05, len = d + 90;
        const hit = this.game.raycast(me.x, me.y, me.x + Math.cos(a) * len, me.y + Math.sin(a) * len);
        if (!hit) continue;
        const x = me.x + Math.cos(a) * len * hit.t, y = me.y + Math.sin(a) * len * hit.t;
        if (RH.hypot(x - me.x, y - me.y) < 200) continue;
        const near = RH.hypot(x - seen.x, y - seen.y);
        if (near < bd) { bd = near; best = [x, y]; }
      }
      return best;
    }

    useSwap(me) {
      let want = false;
      this.needCycle = false;
      // Only when both slots are full does taking something cost the gun in hand. When the gun
      // worth giving up is the one in the other slot (or the hand holds the Knol, which is never
      // traded), draw that slot first; then the swap happens.
      const full = me.slots[0] && me.slots[1];
      if (full && me.weapon) {
        const held = me.weapon, other = me.slots[1 - me.active];
        const heldP = held.type === 'knol' ? Infinity : this.power(held.type, held.ammo);
        const otherP = other && other.type !== 'knol' ? this.power(other.type, other.ammo) : Infinity;
        for (const k of this.game.pickups) {
          if (!k.active || k.gone || RH.noSlot(k.item) || RH.hasType(me, k.item)) continue;
          if (RH.hypot(k.x - me.x, k.y - me.y) > RH.PICK_R) continue;
          const gain = k.item === 'knol' ? 5 : this.power(k.item, k.ammo == null ? RH.WEAPONS[k.item].ammo : k.ammo);
          if (gain > heldP + 0.25) want = true;
          else if (gain > otherP + 0.25) this.needCycle = true;
        }
      }
      this.swapPulse = want && !this.swapPulse;
      me.input.swap = this.swapPulse;
    }

    // Keeping the guns loaded, and drawing the blast when it is charged.
    handle(me, seen, see, dt) {
      const inp = me.input, game = this.game, skill = this.skill;
      const held = RH.WEAPONS[game.weaponOf(me)];
      let cycle = false;
      // Dry in someone's face: a good player draws the other gun, quicker than reloading.
      const dry = see && held.mag && game.loaded(me) <= 0 && me.reload > 0;
      if (dry && !this.wasDry) this.swapRoll = this.rand() < skill.swapEmpty;
      this.wasDry = dry;
      const other = me.slots[1 - me.active];
      const otherReady = other ? other.type !== 'knol' && (other.mag > 0 || other.mag === Infinity) : me.weapon && me.pistolMag > 0;
      if (dry && this.swapRoll && otherReady && game.time - me.switchAt > 0.4 && seen.alive && RH.hypot(seen.x - me.x, seen.y - me.y) < 750) {
        cycle = true;
      } else if (this.needCycle && me.charge <= 0 && game.time - me.switchAt > 0.3) {
        cycle = true;
      } else if (me.charge <= 0 && me.reload <= 0 && this.game.time - me.switchAt > 0.6) {
        // Hold whichever slot is best right now: the Knol when charged and not face to face.
        const close = see && RH.hypot(seen.x - me.x, seen.y - me.y) < 170;
        const d = seen.alive ? RH.hypot(seen.x - me.x, seen.y - me.y) : 600;
        const worth = (w) => {
          if (!w) return 1;
          if (w.type === 'knol') return me.blastCool <= 0.6 && !close ? 6 : 0.5;
          if (w.type === 'bottle') return d > 320 && d < 650 && see ? 2.2 : 0.8;
          if (w.type === 'boogie') return d < 560 && see && !(this.target && this.target.dance > 0) ? 2.7 : 0.7;
          if (w.type === 'yeet' && me.cool > 0.3 && me.active === me.slots.indexOf(w)) return 0.9;
          // An empty magazine is worth little while someone is in sight.
          if (see && w.mag === 0) return this.power(w.type, w.ammo) * 0.3;
          return this.power(w.type, w.ammo);
        };
        const here = worth(me.slots[me.active]), there = worth(me.slots[1 - me.active]);
        cycle = there > here + 0.3;
      }
      this.cyclePulse = cycle && !this.cyclePulse;
      inp.cycle = this.cyclePulse;

      // Topping up between fights: a good player early (and while the target is a heap of bones),
      // a beginner late. A beginner also now and then reloads at just the wrong moment.
      const w = held, mag = w.mag ? game.loaded(me) : 0;
      let low = !see && seen.age > (skill.reloadAt > 0.6 ? 0.8 : 1.2) && w.mag && mag < w.mag * skill.reloadAt;
      if (w.mag && mag < w.mag && skill.tricks && this.target && this.target.bone > 1) low = true;
      if (see && w.mag && mag < w.mag * 0.6 && this.rand() < (dt || 0) * skill.slip) low = true;
      this.reloadPulse = !!low && me.reload <= 0 && !this.reloadPulse;
      inp.reload = this.reloadPulse;
    }
  }

  Object.assign(RH, { Bot, SKILLS });
})(globalThis.RH = globalThis.RH || {});
