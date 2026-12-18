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
      this.path = null;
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
      const eye = me.z + RH.EYE;
      return (d < 150 || off < (skill.fov * DEG) / 2) &&
        (game.clear3(me.x, me.y, eye, foe.x, foe.y, foe.z + 62) || game.clear3(me.x, me.y, eye, foe.x, foe.y, foe.z + 36));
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
          if (t - f.shotAt < 1) s += 0.7;
        } else if (k && age < skill.memory) s += 1.6 - (age / skill.memory);
        else s -= 1.2;
        const d = k && age < skill.memory ? RH.hypot(k.x - me.x, k.y - me.y) : RH.hypot(f.x - me.x, f.y - me.y);
        s -= Math.min(2400, d) / 700;
        if (f.invuln > 0.25) s -= 1.5;
        if (this.attacker && this.attacker.id === f.id && t - this.attacker.t < 4) s += 1.4;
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
      this.path = null;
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
      const foe = this.pickTarget(me, dt);
      const seen = this.sense(me, foe, dt);
      // Blinded by a Fles-Beng: it cannot see, so it fights from memory.
      const see = this.visible && !(me.blind > 0.5);
      this.lock = see ? this.lock + dt : Math.max(0, this.lock - dt * 3);

      this.thinkTimer -= dt;
      const startled = see && this.goal && this.goal.kind === 'search';
      if (this.thinkTimer <= 0 || !this.goal || startled || this.goalDone()) {
        this.thinkTimer = skill.think * (0.8 + this.rand() * 0.4);
        this.decide(me, foe, seen, see);
      }

      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafe = this.rand() < 0.62 ? -this.strafe : this.strafe;
        this.strafeTimer = 0.25 + this.rand() * 0.9;
      }

      inp.dash = false;
      const move = this.steer(me, seen, see, dt);
      const evade = this.evade(me, foe, seen, see, dt);
      if (evade) { move[0] = evade[0]; move[1] = evade[1]; }
      this.checkStuck(me, move, dt);
      if (this.unstick) {
        this.unstick.t -= dt;
        move[0] = this.unstick.x; move[1] = this.unstick.y;
        if (this.unstick.t <= 0) this.unstick = null;
        else if (this.unstick.hop) inp.jump = true;
      }
      this.dodgeHazards(me, move, inp);
      inp.mx = move[0];
      inp.my = move[1];

      // Hop about in close fights so the head is harder to hit.
      if (see && skill.hop && me.ground && RH.hypot(seen.x - me.x, seen.y - me.y) < 330 && this.rand() < dt * 0.6 * skill.hop) inp.jump = true;

      this.shoot(me, foe, seen, see, move, dt);
      this.useSwap(me);
      this.handle(me, seen, see);
    }

    // The waking roundhouse: step out of slate shadows and steam rings, jump or sidestep a
    // handcar coming down the line. Not perfect, so bots still get caught now and then.
    dodgeHazards(me, move, inp) {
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
        if (mine > last.mine) this.streak = 0;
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
      const carried = me.slots.filter((w) => w && w.type !== 'knol');
      const powers = me.slots.map((w) => (w && w.type !== 'knol' ? this.power(w.type, w.ammo) : 1));
      const mine = Math.max(...powers), weakest = Math.min(...powers);
      const myType = me.weapon && me.weapon.type;
      const theirs = seen.weapon ? RH.WEAPONS[seen.weapon].value : 1;
      const options = [];

      for (const k of game.pickups) {
        if (k.gone) continue;
        if ((this.banned.get(k.id) || 0) > game.time) continue;
        const travel = this.reach(me.x, me.y, k.x, k.y) / RH.SPEED;
        if (!k.active && !(skill.timers && !k.dropped && k.timer < travel + 1.5)) continue;
        let gain;
        if (k.item === 'medkit') {
          gain = ((100 - me.hp) / 100) * 6 - 0.6;
        } else if (k.item === 'knol') {
          gain = RH.hasType(me, 'knol') ? 0 : 3.2;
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
          if (k.item === 'ray' && gain > 0) gain += 0.4;
          if (gain > 0) gain += (this.killedBy[k.item] || 0) * 0.15;
        }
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
        options.push({ kind: 'fight', score: Math.max(0.15, score) });

        if (me.hp < 45 && seen.hp > me.hp + 10 && seen.age < 2.5) {
          options.push({ kind: 'hide', score: ((55 - me.hp) / 55) * 2.4 * (1.3 - this.mood) + 0.3 });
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
        this.path = null;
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
      const memo = new Map(), nav = this.nav, game = this.game;
      return (k) => {
        const x = nav.cx(k), y = nav.cy(k);
        const key = Math.floor(x / 60) * 1000 + Math.floor(y / 60);
        let v = memo.get(key);
        if (v === undefined) {
          const bx = (Math.floor(x / 60) + 0.5) * 60, by = (Math.floor(y / 60) + 0.5) * 60;
          v = game.lineClear(seen.x, seen.y, bx, by) ? weight : 0;
          memo.set(key, v);
        }
        return v;
      };
    }

    follow(me, tx, ty, extra, dt) {
      this.pathTimer -= dt;
      const moved = this.pathTarget ? RH.hypot(tx - this.pathTarget[0], ty - this.pathTarget[1]) : Infinity;
      const version = this.game.turntable.state === 'turn' ? -1 : this.game.turntable.turns * 100 + this.game.worldVersion;
      if (!this.path || this.pathTimer <= 0 || moved > 90 || version !== this.pathVersion) {
        this.path = this.nav.path(this.game, me.x, me.y, tx, ty, extra);
        this.pathTarget = [tx, ty];
        this.pathVersion = version;
        this.pathTimer = 0.45 + this.rand() * 0.25;
      }
      if (!this.path) return [0, 0];
      while (this.path.length > 1 && RH.hypot(this.path[0][0] - me.x, this.path[0][1] - me.y) < 18) this.path.shift();
      const p = this.path[0];
      const dx = p[0] - me.x, dy = p[1] - me.y, d = RH.hypot(dx, dy);
      if (d < 7) return [0, 0];
      return [dx / d, dy / d];
    }

    riding(me) {
      const g = this.game;
      return !!g.arena.turntable && g.turntable.state === 'turn' && RH.hypot(me.x, me.y) < g.arena.turntable.radius;
    }

    steer(me, seen, see, dt) {
      const goal = this.goal, skill = this.skill, game = this.game;
      // On a turning deck the only floor is the deck itself.
      if (this.riding(me)) {
        const a = game.turntable.angle, along = me.x * Math.cos(a) + me.y * Math.sin(a);
        const s = Math.abs(along) > 120 ? -Math.sign(along) : this.strafe * 0.7;
        return [Math.cos(a) * s, Math.sin(a) * s];
      }
      if (goal.kind === 'item') {
        const k = game.pickups.find((p) => p.id === goal.id);
        if (!k) return [0, 0];
        const m = this.follow(me, k.x, k.y, this.exposure(me.hp < 60 ? seen : null, skill.flank), dt);
        const left = RH.hypot(k.x - me.x, k.y - me.y);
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
        const places = game.arena.spawns.map((s) => [s.x * 0.88, s.y * 0.88])
          .concat(game.arena.pickups.filter((k) => !k.center).map((k) => [k.x, k.y]))
          .concat(tt ? [[R, 0], [-R, 0], [0, R], [0, -R]] : []);
        let best = null, bs = -Infinity;
        for (const p of places) {
          let s = this.rand() * 900 - this.reach(me.x, me.y, p[0], p[1]) * 0.35;
          for (const v of this.visited) if (RH.hypot(p[0] - v[0], p[1] - v[1]) < 260) s -= 600;
          if (s > bs) { bs = s; best = p; }
        }
        this.search = best;
        this.path = null;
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
      return this.game.barrels.some((b) => !b.dead && RH.hypot(b.x - x, b.y - y) < r);
    }

    fight(me, seen, see, dt) {
      const game = this.game, skill = this.skill, nav = this.nav;
      const type = game.weaponOf(me), w = RH.WEAPONS[type];
      let ideal = w.ideal;
      if (seen.weapon === 'shotgun' && type !== 'shotgun') ideal = Math.max(ideal, 330);
      if (seen.hp < 30 && me.hp > 40) ideal *= 0.65;
      const d = RH.hypot(seen.x - me.x, seen.y - me.y);
      const grid = nav.grid(game);

      if (see && d < w.ideal * 2.2 + 200) {
        this.path = null;
        this.moveTimer -= dt;
        const reached = this.spot && RH.hypot(this.spot[0] - me.x, this.spot[1] - me.y) < 14;
        if (!this.spot || reached || this.moveTimer <= 0) {
          this.moveTimer = 0.16 + this.rand() * 0.22;
          // Step out to shoot, step back while the weapon cycles.
          const wantSight = !(skill.peek && w.rate > 0.55 && me.cool > 0.38);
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
            s += this.rand() * 0.5;
            if (s > bs) { bs = s; best = [x, y]; }
          }
          this.spot = best;
        }
        if (!this.spot) return [0, 0];
        const dx = this.spot[0] - me.x, dy = this.spot[1] - me.y, l = RH.hypot(dx, dy);
        if (l < 8) return [0, 0];
        if (skill.dodge > 0.5 && seen.hp < 30 && d > ideal + 150 && me.dashCd <= 0) me.input.dash = true;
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
          s += this.rand() * 90;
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
        if (!k || !k.seen || t - k.t > 0.5 || me.blind > 0.5) continue;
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
        this.path = null;
        this.spot = null;
        this.search = null;
        if (this.goal && this.goal.kind === 'item') this.banned.set(this.goal.id, this.game.time + 3);
        this.goal = null;
      }
      this.stuckTimer = 0;
      this.stuckFrom = null;
    }

    turnToward(me, yaw, pitch, dt) {
      const step = this.skill.turn * dt;
      me.input.aim = RH.wrapAngle(me.aim + RH.clamp(RH.wrapAngle(yaw - me.aim), -step, step));
      me.input.pitch = me.pitch + RH.clamp(pitch - me.pitch, -step, step);
      return [Math.abs(RH.wrapAngle(yaw - me.input.aim)), Math.abs(pitch - me.input.pitch)];
    }

    aimAt(me, x, y, z, dt) {
      const d = RH.hypot(x - me.x, y - me.y) || 1;
      return this.turnToward(me, Math.atan2(y - me.y, x - me.x), Math.atan2(z - (me.z + RH.EYE), d), dt);
    }

    shoot(me, foe, seen, see, move, dt) {
      const game = this.game, skill = this.skill, inp = me.input;
      const type = game.weaponOf(me), w = RH.WEAPONS[type];
      inp.fire = false;
      inp.ads = false;

      this.errTimer -= dt;
      if (this.errTimer <= 0) {
        this.errTimer = 0.16 + this.rand() * 0.3;
        this.errGoal = this.rand() * 2 - 1;
        this.errUpGoal = this.rand() * 2 - 1;
      }
      this.errNow += (this.errGoal - this.errNow) * Math.min(1, dt * 8);
      this.errUp += (this.errUpGoal - this.errUp) * Math.min(1, dt * 8);

      const barrel = skill.tricks && see ? this.barrelShot(me, seen) : null;
      if (barrel) {
        const off = this.aimAt(me, barrel.x, barrel.y, 24, dt);
        if (off[0] < 0.025 && off[1] < 0.035) inp.fire = true;
        return;
      }

      if (!seen.alive) {
        // Look where it is going, sweeping the corners.
        const ahead = move[0] || move[1] ? Math.atan2(move[1], move[0]) : me.aim + 1;
        this.turnToward(me, ahead + Math.sin(game.time * 2.1 + this.id * 2) * 0.85, 0, dt);
        return;
      }

      const eye = me.z + RH.EYE;
      if (!see) {
        if (type === 'launcher' && skill.tricks && seen.age < 2) {
          const p = this.splashSpot(me, seen);
          if (p) {
            const off = this.aimAt(me, p[0], p[1], 24, dt);
            if (off[0] < 0.035 && off[1] < 0.05) inp.fire = true;
            return;
          }
        }
        // Keep the muzzle on where the enemy was.
        this.aimAt(me, seen.x, seen.y, seen.z + 48, dt);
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
      let tz = seen.z + (aimAt ? aimAt[2] : seen.z < 5 ? 8 : 36);
      if (!game.clear3(me.x, me.y, eye, tx, ty, tz)) {
        tx = seen.x + skull[0]; ty = seen.y + skull[1];
        if (!game.clear3(me.x, me.y, eye, tx, ty, tz)) tz = seen.z + skull[2];
      }

      const d = RH.hypot(tx - me.x, ty - me.y) || 1;
      const lateral = Math.abs(seen.vx * -(ty - me.y) + seen.vy * (tx - me.x)) / d;
      // The error never shrinks below floor of itself: an easy bot keeps missing some even at rest.
      const fl = skill.floor === undefined ? 0.3 : skill.floor;
      const wobble = skill.err * (fl + (1 - fl) * Math.exp(-this.lock * skill.settle)) * (1 + lateral / 420);
      // Sights up at range, and pull back down against the kick.
      inp.ads = d > (type === 'rifle' ? 200 : 260) && me.reload <= 0 && skill.aim > 0.5 && (skill.aim >= 1 || d > 330 || type === 'rifle');
      const yaw = Math.atan2(ty - me.y, tx - me.x) + this.errNow * wobble - me.punchY * skill.comp;
      const pitch = Math.atan2(tz - eye, d) + this.errUp * wobble * 0.55 - me.punchP * skill.comp;
      const off = this.turnToward(me, yaw, pitch, dt);

      const spread = game.spreadOf(me);
      // Fire when the crosshair is on the body: torso half-width across, chest height up and down.
      const tol = Math.atan((this.headAim && !w.rocket ? 7 : 12) / Math.max(30, d)) + spread * 0.6;
      const tolUp = Math.atan((this.headAim && !w.rocket ? 8 : 22) / Math.max(30, d)) + spread * 0.6;
      const range = { pistol: 1100, smg: 800, ar: 1500, shotgun: 400, rifle: 2600, launcher: 1100, ray: 3000, knol: 900, stay: 900, bottle: 650, boogie: 620, yeet: 1600, bone: 1100, meeuw: 1500 }[type] || 900;
      let ok = off[0] < tol && off[1] < tolUp && d < range;
      // A bottle thrown too close blinds the thrower too.
      if (type === 'bottle' && d < 320) ok = false;
      // A Booget bomb is no use once they are already dancing.
      if (type === 'boogie' && foe.dance > 0.6) ok = false;
      // Bones cannot be hurt: wait for the flesh to come back.
      if (foe.bone > 0.12) ok = false;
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
      if (type === 'shotgun' || type === 'launcher' || type === 'knol' || type === 'bottle' || type === 'boogie' || type === 'yeet') return null;
      for (const b of this.game.barrels) {
        if (b.dead || RH.hypot(b.x - seen.x, b.y - seen.y) > 105) continue;
        const d = RH.hypot(b.x - me.x, b.y - me.y);
        if (d < 200) continue;
        const k = 1 - 18 / d, eye = me.z + RH.EYE;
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
      // Only when both slots are full does taking something cost the gun in hand.
      const full = me.slots[0] && me.slots[1];
      for (const k of this.game.pickups) {
        if (!full || !k.active || k.gone || k.item === 'medkit' || k.item === 'smile' || !me.weapon || me.weapon.type === 'knol' || RH.hasType(me, k.item)) continue;
        if (RH.hypot(k.x - me.x, k.y - me.y) > RH.PICK_R) continue;
        const ammo = k.item === 'knol' ? 1 : k.ammo == null ? RH.WEAPONS[k.item].ammo : k.ammo;
        const gain = k.item === 'knol' ? 5 : this.power(k.item, ammo);
        if (gain > this.power(me.weapon.type, me.weapon.ammo) + 0.25) want = true;
      }
      this.swapPulse = want && !this.swapPulse;
      me.input.swap = this.swapPulse;
    }

    // Keeping the guns loaded, and drawing the blast when it is charged.
    handle(me, seen, see) {
      const inp = me.input;
      let cycle = false;
      if (me.charge <= 0 && me.reload <= 0 && this.game.time - me.switchAt > 0.6) {
        // Hold whichever slot is best right now: the Knol when charged and not face to face.
        const close = see && RH.hypot(seen.x - me.x, seen.y - me.y) < 170;
        const d = seen.alive ? RH.hypot(seen.x - me.x, seen.y - me.y) : 600;
        const worth = (w) => {
          if (!w) return 1;
          if (w.type === 'knol') return me.blastCool <= 0.6 && !close ? 6 : 0.5;
          if (w.type === 'bottle') return d > 320 && d < 650 && see ? 2.2 : 0.8;
          if (w.type === 'boogie') return d < 560 && see && !(this.target && this.target.dance > 0) ? 2.7 : 0.7;
          if (w.type === 'yeet' && me.cool > 0.3 && me.active === me.slots.indexOf(w)) return 0.9;
          return this.power(w.type, w.ammo);
        };
        const here = worth(me.slots[me.active]), there = worth(me.slots[1 - me.active]);
        cycle = there > here + 0.3;
      }
      this.cyclePulse = cycle && !this.cyclePulse;
      inp.cycle = this.cyclePulse;

      const w = RH.WEAPONS[this.game.weaponOf(me)];
      const low = !see && seen.age > 1.2 && w.mag && this.game.loaded(me) < w.mag * 0.55;
      this.reloadPulse = !!low && me.reload <= 0 && !this.reloadPulse;
      inp.reload = this.reloadPulse;
    }
  }

  Object.assign(RH, { Bot, SKILLS });
})(globalThis.RH = globalThis.RH || {});
