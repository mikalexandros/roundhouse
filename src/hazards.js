// The roundhouse wakes up. The longer a match runs, the more the building turns on the players:
// first it trembles and sheds roof slates, then the machines vent scalding steam and runaway
// handcars come down the lines, then the crane hooks start to swing, the crates start hopping
// after you, the barrels waddle towards you, and the turntable turns faster and further.
// Host-side only (the guest draws the state it is sent, carried on from the newest report: hazardsCarry). No DOM: runs headless.
(function (RH) {
  'use strict';

  // How it goes at each boss level (src/boss.js): when it first stirs, when it is at full steam, and how hard it hits.
  const heatAt = (t, lv) => { const B = RH.BOSS.of('hazards', lv); return RH.clamp((t - B.start) / (B.full - B.start), 0, 1); };
  // Heat at which each stage is announced, and what each hazard needs before it joins in.
  const STAGES = [0.0001, 0.3, 0.62, 1];
  const NEED = { tremor: 0, slate: 0.06, vent: 0.14, cart: 0.22, hook: 0.36, crate: 0.5, barrel: 0.72 };
  // What a hazard is called when it kills (the kill feed and banners).
  const NAMES = { slate: 'Falling slate', vent: 'Steam vent', cart: 'Runaway handcar', hook: 'Crane hook', crate: 'Hungry crate', barrel: 'Waddling barrel' };

  const HOOK_G = 392; // gravity in units/s^2 (9.8 m/s^2)
  const CART_HALF = 30, CART_WIDE = 22, CART_HIGH = 38;
  const SLATE_R = 40, SLATE_WARN = 1.15;
  const HOP_TIME = 0.42;

  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype;

  // Only the roundhouse theme haunts; other maps (the beach) keep still.
  P.hazardsOn = function () { return !this.noHazards && (this.arena.theme || 'roundhouse') === 'roundhouse' && !!this.arena.turntable; };

  // Fixed layout of the hazards, worked out from the map alone (no dice), so the guest can
  // build the same thing and only needs the moving parts sent.
  P.hazardsInit = function () {
    const a = this.arena, rot = a.symmetry !== 'mirror';
    const twin = (x, y) => (rot ? [-x, -y] : [-x, y]);
    const statics = a.statics;
    const clearAt = (x, y, r) => {
      for (const o of statics) if (RH.circleTouches(x, y, r, o)) return false;
      return true;
    };
    const ttR = a.turntable.radius;
    const hz = {
      heat: 0, stage: 0,
      tremor: 0, tremorK: 0, nextTremor: 6,
      slates: [], nextSlate: 3,
      carts: [], nextCart: 4, runs: [],
      hooks: [], vents: [], nextVent: 3,
      nextHop: 2,
    };
    // Handcar runs: each track, both ways, as far as it is clear of buildings and wagons.
    const tracks = [];
    for (const t of a.tracks || []) {
      tracks.push([t.x1, t.y1, t.x2, t.y2]);
      const p1 = twin(t.x1, t.y1), p2 = twin(t.x2, t.y2);
      tracks.push([p1[0], p1[1], p2[0], p2[1]]);
    }
    const hw = a.w / 2 - 10, hh = a.h / 2 - 10;
    for (const [x1, y1, x2, y2] of tracks) {
      const len = RH.hypot(x2 - x1, y2 - y1);
      if (len < 260) continue;
      for (const [sx, sy, ex, ey] of [[x1, y1, x2, y2], [x2, y2, x1, y1]]) {
        // Start a little in from the end (and inside the walls), run until the first solid.
        const ux = (ex - sx) / len, uy = (ey - sy) / len;
        let ox = sx, oy = sy, s0 = 0;
        while (s0 < len && (Math.abs(ox) > hw || Math.abs(oy) > hh || RH.hypot(ox, oy) < ttR + 20 || !clearAt(ox, oy, CART_WIDE))) { s0 += 10; ox = sx + ux * s0; oy = sy + uy * s0; }
        if (s0 >= len - 200) continue;
        let free = len - s0;
        for (const o of statics) {
          if (o.bound) continue;
          // Step along until the cart would touch this solid.
          for (let s = 0; s < free; s += 12) {
            if (RH.circleTouches(ox + ux * s, oy + uy * s, CART_WIDE, o)) { free = Math.max(0, s - CART_HALF); break; }
          }
        }
        if (RH.hypot(ox + ux * free, oy + uy * free) < ttR + 20) free = Math.max(0, free - 60);
        if (free >= 240) hz.runs.push({ x: ox, y: oy, ux, uy, len: free });
      }
    }
    // Crane hooks: one on a gantry over the turntable (it rides with the deck and sweeps across
    // it), and one in the most open floor of each half.
    hz.hooks.push({ ax: 0, ay: 0, L: 210, deck: true, maxAmp: 0.92, phi: 0, amp: 0, psi: 0, low: 0, hitT: [0, 0, 0, 0] });
    let best = null;
    for (let r = 150; r >= 80 && !best; r -= 20) {
      let bd = Infinity;
      for (let x = -a.w / 2 + 160; x < -ttR - 120; x += 30) {
        for (let y = -a.h / 2 + 140; y < a.h / 2 - 140; y += 30) {
          if (!clearAt(x, y, r)) continue;
          if (a.spawns.some((s) => RH.hypot(s.x - x, s.y - y) < 170)) continue;
          // Prefer the open ground nearest the middle of the half, where the fighting is.
          const d = RH.hypot(x + a.w * 0.24, y * 1.6);
          if (d < bd) { bd = d; best = { x, y, r }; }
        }
      }
    }
    if (best) {
      const L = 200, amp = Math.min(1.05, Math.asin(RH.clamp((best.r + 10) / L, 0.2, 0.95)));
      hz.hooks.push({ ax: best.x, ay: best.y, L, maxAmp: amp, phi: 0, amp: 0, psi: 0.6, low: 0, hitT: [0, 0, 0, 0], span: best.r + 24 });
      const tw = twin(best.x, best.y);
      hz.hooks.push({ ax: tw[0], ay: tw[1], L, maxAmp: amp, phi: Math.PI, amp: 0, psi: 0.6 + Math.PI, low: 0, hitT: [0, 0, 0, 0], span: best.r + 24 });
    }
    // Steam vents: every machine in the sheds.
    for (const o of statics) {
      if (o.kind !== 'machine') continue;
      const r = (o.circle ? o.r : Math.max(o.w, o.h) / 2) + 48;
      hz.vents.push({ x: o.x, y: o.y, r, state: 0, t: 0, tick: 0 });
    }
    this.hz = hz;
    return hz;
  };

  // Where a hook's weight is now: {x, y, z, v} (v: signed swing speed).
  function hookBob(h, deckAngle) {
    const th = h.amp * Math.sin(h.phi);
    const psi = h.deck ? deckAngle + Math.PI / 2 : h.psi;
    const off = h.L * Math.sin(th);
    // Wound up out of reach until the building wakes; then lowered to chest height.
    const top = 46 + h.L + (1 - (h.low || 0)) * 170;
    return {
      x: h.ax + Math.cos(psi) * off, y: h.ay + Math.sin(psi) * off, z: top - h.L * Math.cos(th),
      v: h.L * h.amp * Math.sqrt(HOOK_G / h.L) * Math.cos(h.phi), psi, top, th,
    };
  }

  // A body thrown by the building: damage (credited as an own goal: the opponent scores, or in a crowd whoever hurt them last),
  // a shove and a hop.
  P.hazardHit = function (p, dmg, kind, dx, dy, push, lift) {
    const l = RH.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    if (!this.hurt(p, dmg, p.id, dx, dy, kind, false)) return false;
    if (p.alive) {
      p.vx += dx * push; p.vy += dy * push;
      if (lift) { p.vz = Math.max(p.vz, lift); p.ground = false; }
    }
    return true;
  };

  P.stepHazards = function (dt) {
    if (!this.hazardsOn()) return;
    const hz = this.hz || this.hazardsInit();
    const B = this.bossLv('hazards'), D = (v) => Math.max(1, Math.round(v * B.dmg));
    const heat = (hz.heat = heatAt(this.time, this.boss));
    while (hz.stage < STAGES.length && heat >= STAGES[hz.stage]) {
      hz.stage++;
      this.emit('stir', { x: 0, y: 0, z: 0, stage: hz.stage });
    }
    if (heat <= 0) return;
    const alive = this.players.filter((p) => p.alive);
    const rand = this.rand;

    // ---- tremors: the whole building shudders, harder and more often ----
    hz.nextTremor -= dt;
    if (hz.nextTremor <= 0) {
      hz.tremorK = (0.3 + 0.7 * heat) * B.shake;
      hz.tremor = 0.9 + 0.9 * heat;
      hz.nextTremor = (15 - 9 * heat + rand() * 4) * B.wait;
      this.emit('tremor', { x: 0, y: 0, z: 0, k: hz.tremorK, t: hz.tremor });
    }
    hz.tremor = Math.max(0, hz.tremor - dt);

    // ---- roof slates: a shadow grows on the floor, then a slate smashes there ----
    if (heat >= NEED.slate) {
      hz.nextSlate -= dt;
      if (hz.nextSlate <= 0 && alive.length) {
        hz.nextSlate = (6.5 - 5 * heat + rand() * 1.6) * B.wait;
        const who = alive[Math.floor(rand() * alive.length)];
        const n = Math.min(B.slates, heat > 0.7 && rand() < 0.45 * B.more ? Math.max(3, B.slates) : heat > 0.4 && rand() < 0.3 * B.more ? Math.max(2, B.slates - 2) : 1);
        for (let i = 0; i < n; i++) {
          const a = rand() * Math.PI * 2, d = 30 + rand() * (190 - 110 * heat);
          const x = RH.clamp(who.x + who.vx * 0.6 + Math.cos(a) * d, -this.arena.w / 2 + 30, this.arena.w / 2 - 30);
          const y = RH.clamp(who.y + who.vy * 0.6 + Math.sin(a) * d, -this.arena.h / 2 + 30, this.arena.h / 2 - 30);
          if (RH.hypot(x, y) < this.arena.turntable.radius + 10) continue;
          const t = SLATE_WARN * B.warn + i * 0.22;
          hz.slates.push({ x, y, t, T: t, spin: rand() * 6 });
          this.emit('slatewarn', { x, y, z: 0, t });
        }
      }
    }
    for (let i = hz.slates.length - 1; i >= 0; i--) {
      const s = hz.slates[i];
      s.t -= dt;
      if (s.t > 0) continue;
      hz.slates.splice(i, 1);
      let hit = false;
      for (const p of alive) {
        const d = RH.hypot(p.x - s.x, p.y - s.y);
        if (d > SLATE_R + RH.PLAYER_R * 0.5 || p.z > 100) continue;
        hit = true;
        this.hazardHit(p, D(24), 'slate', p.x - s.x || 1, p.y - s.y, 260, 120);
        p.stun = Math.max(p.stun, 0.25);
      }
      this.emit('slate', { x: s.x, y: s.y, z: 0, hit });
    }

    // ---- steam vents: a machine hisses a warning, then blows a scalding cloud round itself ----
    if (heat >= NEED.vent && hz.vents.length) {
      hz.nextVent -= dt;
      if (hz.nextVent <= 0) {
        hz.nextVent = (6 - 4 * heat + rand() * 2) * B.wait;
        const n = heat > 0.7 ? B.vents : Math.max(1, B.vents - 1);
        for (let k = 0; k < n; k++) {
          // Mostly a vent near someone; sometimes any.
          const idle = hz.vents.filter((v) => v.state === 0);
          if (!idle.length) break;
          let pick = idle[Math.floor(rand() * idle.length)];
          if (alive.length && rand() < 0.7) {
            let bd = Infinity;
            for (const v of idle) for (const p of alive) { const d = RH.hypot(v.x - p.x, v.y - p.y) + rand() * 120; if (d < bd) { bd = d; pick = v; } }
          }
          pick.state = 1; pick.t = B.warn;
          this.emit('ventwarn', { x: pick.x, y: pick.y, z: 40, r: pick.r });
        }
      }
    }
    for (const v of hz.vents) {
      if (v.state === 0) continue;
      v.t -= dt;
      if (v.state === 1 && v.t <= 0) {
        v.state = 2; v.t = 1.4 + 0.6 * heat; v.tick = 0;
        this.emit('vent', { x: v.x, y: v.y, z: 40, r: v.r, t: v.t });
      } else if (v.state === 2) {
        v.tick -= dt;
        if (v.tick <= 0) {
          v.tick = 0.3;
          for (const p of alive) {
            const dx = p.x - v.x, dy = p.y - v.y, d = RH.hypot(dx, dy);
            if (d > v.r + RH.PLAYER_R || p.z > 130) continue;
            this.hazardHit(p, D(7), 'vent', dx || 1, dy, 230, 0);
            p.blind = Math.max(p.blind, 0.45);
          }
        }
        if (v.t <= 0) { v.state = 0; v.t = 0; }
      }
    }

    // ---- runaway handcars: a bell and a lamp at the end of a line, then it comes ----
    if (heat >= NEED.cart && hz.runs.length) {
      hz.nextCart -= dt;
      if (hz.nextCart <= 0 && hz.carts.length < (heat > 0.65 ? B.carts : Math.max(1, B.carts - 1))) {
        hz.nextCart = (12 - 7 * heat + rand() * 3) * B.wait;
        // Lines that pass near someone are likelier.
        const near = hz.runs.filter((r) => alive.some((p) => {
          const rx = p.x - r.x, ry = p.y - r.y, along = rx * r.ux + ry * r.uy;
          return along > 80 && along < r.len && Math.abs(rx * r.uy - ry * r.ux) < 260;
        }));
        const pool = near.length && rand() < 0.75 ? near : hz.runs;
        const run = pool[Math.floor(rand() * pool.length)];
        if (!hz.carts.some((c) => c.run === hz.runs.indexOf(run))) {
          const c = { run: hz.runs.indexOf(run), s: 0, v: 0, state: 1, t: 1.4 * B.warn, x: run.x, y: run.y, ux: run.ux, uy: run.uy, hit: 0, vmax: (380 + 440 * heat) * B.cart };
          hz.carts.push(c);
          this.emit('cartwarn', { x: c.x, y: c.y, z: 20, ux: c.ux, uy: c.uy });
        }
      }
    }
    for (let i = hz.carts.length - 1; i >= 0; i--) {
      const c = hz.carts[i], run = hz.runs[c.run];
      if (c.state === 1) {
        c.t -= dt;
        if (c.t <= 0) { c.state = 2; this.emit('cartgo', { x: c.x, y: c.y, z: 20, ux: c.ux, uy: c.uy }); }
        continue;
      }
      c.v = Math.min(c.vmax, c.v + 900 * dt);
      const step = c.v * dt;
      // Anything breakable on the line in front is smashed; anything else stops it dead.
      let crash = c.s + step >= run.len;
      const ahead = this.raycast3(c.x, c.y, 20, c.x + c.ux * (step + CART_HALF), c.y + c.uy * (step + CART_HALF), 20);
      if (ahead && ahead.o) {
        if (ahead.o.kind === 'crate' && !ahead.o.dead) this.damageProp(ahead.o, 999, 0);
        else crash = true;
      }
      c.s = Math.min(run.len, c.s + step);
      c.x = run.x + run.ux * c.s; c.y = run.y + run.uy * c.s;
      for (const p of alive) {
        if (c.hit & (1 << p.id) || p.z > CART_HIGH - 4) continue;
        const rx = p.x - c.x, ry = p.y - c.y, along = RH.clamp(rx * c.ux + ry * c.uy, -CART_HALF, CART_HALF);
        const ox = rx - c.ux * along, oy = ry - c.uy * along, d = RH.hypot(ox, oy);
        if (d > CART_WIDE + RH.PLAYER_R) continue;
        c.hit |= 1 << p.id;
        // Thrown forward and to the side it was standing on.
        const side = d > 1 ? 1 / d : 0;
        const sp = c.v / c.vmax;
        this.hazardHit(p, D(18 + 22 * sp), 'cart', c.ux * 1.2 + ox * side, c.uy * 1.2 + oy * side, 500 + 500 * sp, 260 + 140 * sp);
        this.emit('carthit', { x: p.x, y: p.y, z: 30, id: p.id });
      }
      if (crash) {
        hz.carts.splice(i, 1);
        this.emit('cartcrash', { x: c.x + c.ux * CART_HALF, y: c.y + c.uy * CART_HALF, z: 20, ux: c.ux, uy: c.uy, v: c.v });
      }
    }

    // ---- crane hooks: they sway, then swing wider and wider; the deck hook rides the table ----
    for (const h of hz.hooks) {
      const want = heat < 0.15 ? 0 : heat < NEED.hook ? 0.05 : 0.05 + (h.maxAmp * B.hook - 0.05) * RH.clamp((heat - NEED.hook) / 0.4, 0, 1);
      h.amp += (want - h.amp) * Math.min(1, dt * 0.4);
      h.low = Math.min(1, (h.low || 0) + (heat >= 0.15 ? dt * 0.25 : 0));
      const before = Math.cos(h.phi);
      h.phi += Math.sqrt(HOOK_G / h.L) * dt;
      if (h.phi > Math.PI * 2) h.phi -= Math.PI * 2;
      // The free hooks' swing turns slowly round, so no spot stays safe.
      if (!h.deck) h.psi += dt * (0.12 + 0.25 * heat);
      // A creak at each end of the swing.
      if (h.amp > 0.2 && Math.sign(before) !== Math.sign(Math.cos(h.phi))) {
        const b = hookBob(h, this.turntable.angle);
        this.emit('creak', { x: b.x, y: b.y, z: b.z, k: h.amp });
      }
      for (let i = 0; i < h.hitT.length; i++) h.hitT[i] = Math.max(0, h.hitT[i] - dt);
      if (h.amp < 0.12 || h.low < 0.95) continue;
      const b = hookBob(h, this.turntable.angle);
      if (Math.abs(b.v) < 110) continue;
      for (const p of alive) {
        if (h.hitT[p.id] > 0) continue;
        const dz = RH.clamp(b.z, p.z, p.z + RH.BODY) - b.z, dx = p.x - b.x, dy = p.y - b.y;
        if (dx * dx + dy * dy + dz * dz > (26 + RH.PLAYER_R) * (26 + RH.PLAYER_R)) continue;
        h.hitT[p.id] = 0.9;
        const dir = Math.sign(b.v) || 1;
        this.hazardHit(p, D(16 + Math.abs(b.v) * 0.08), 'hook', Math.cos(b.psi) * dir, Math.sin(b.psi) * dir, 650 + Math.abs(b.v) * 1.2, 300);
        this.emit('hookhit', { x: b.x, y: b.y, z: b.z, id: p.id });
      }
    }

    // ---- crates: they hop after whoever they can see ----
    if (heat >= NEED.crate && alive.length) {
      hz.nextHop -= dt;
      if (hz.nextHop <= 0) {
        hz.nextHop = (2.4 - 1.6 * RH.clamp((heat - NEED.crate) / 0.5, 0, 1) + rand() * 0.8) * B.hop;
        const pick = [];
        for (const o of this.crates) {
          if (o.dead || o.hopT > 0) continue;
          for (const p of alive) {
            const d = RH.hypot(p.x - o.x, p.y - o.y);
            if (d < 560 && d > o.w * 0.7 + 10 && this.propSees(o, 70, p)) pick.push([o, p, d]);
          }
        }
        if (pick.length) {
          const [o, p, d] = pick[Math.floor(rand() * pick.length)];
          const step = Math.min(52, d - o.w * 0.5);
          const tx = o.x + ((p.x - o.x) / d) * step, ty = o.y + ((p.y - o.y) / d) * step;
          if (this.hazardRoom(o, tx, ty, o.w * 0.62)) {
            Object.assign(o, { hopT: HOP_TIME, hx0: o.x, hy0: o.y, hx1: tx, hy1: ty, ha0: o.a, ha1: o.a + (rand() - 0.5) * 0.9 });
            this.emit('hop', { x: o.x, y: o.y, z: 0 });
          }
        }
      }
    }
    for (const o of this.crates) {
      if (!(o.hopT > 0)) continue;
      if (o.dead) { o.hopT = 0; continue; }
      o.hopT = Math.max(0, o.hopT - dt);
      const k = 1 - o.hopT / HOP_TIME, e = k * k * (3 - 2 * k);
      o.x = o.hx0 + (o.hx1 - o.hx0) * e; o.y = o.hy0 + (o.hy1 - o.hy0) * e; o.a = o.ha0 + (o.ha1 - o.ha0) * e;
      o.pts = RH.rectPts(o.x, o.y, o.w, o.h, o.a); o.bbox = RH.bboxOf(o);
      if (o.hopT <= 0) {
        this.emit('thud', { x: o.x, y: o.y, z: 0 });
        for (const p of alive) {
          if (p.z > o.height || !RH.circleTouches(p.x, p.y, RH.PLAYER_R + 6, o)) continue;
          this.hazardHit(p, D(14), 'crate', p.x - o.x || 1, p.y - o.y, 420, 160);
          this.collide(p);
        }
      }
    }

    // ---- barrels: they waddle towards the nearest player they can see ----
    if (heat >= NEED.barrel && alive.length) {
      const speed = (70 + 100 * RH.clamp((heat - NEED.barrel) / (1 - NEED.barrel), 0, 1)) * B.barrel;
      for (const o of this.barrels) {
        o.rest = Math.max(0, (o.rest || 0) - dt);
        if (o.dead || o.rest > 0) continue;
        let tgt = null, bd = 480;
        for (const p of alive) { const d = RH.hypot(p.x - o.x, p.y - o.y); if (d < bd && this.propSees(o, 40, p)) { bd = d; tgt = p; } }
        if (!tgt) { o.walk = 0; continue; }
        o.wad = ((o.wad || 0) + dt * 7) % (Math.PI * 2);
        o.walk = 1;
        const ux = (tgt.x - o.x) / bd, uy = (tgt.y - o.y) / bd;
        // A sideways sway with every step.
        const sway = Math.sin(o.wad) * 0.5;
        const nx = o.x + (ux - uy * sway) * speed * dt, ny = o.y + (uy + ux * sway) * speed * dt;
        if (bd < o.r + RH.PLAYER_R + 3) {
          this.hazardHit(tgt, D(12), 'barrel', ux, uy, 380, 140);
          o.rest = 2.6; o.walk = 0;
          this.emit('bonk', { x: o.x, y: o.y, z: 30 });
          continue;
        }
        if (this.hazardRoom(o, nx, ny, o.r)) { o.x = nx; o.y = ny; o.bbox = RH.bboxOf(o); }
      }
    }
  };

  // Late in a match the turntable goes wild: it turns twice as far, and waits less and less between turns (src/sim.js).
  P.tableWild = function () { return this.hz && this.hz.heat >= this.bossLv('hazards').wild ? 2 : 1; };
  P.tableRest = function () { return this.hz ? 1 - this.bossLv('hazards').spin * this.hz.heat : 1; };

  // Can this prop see the player? (Looks past itself.)
  P.propSees = function (o, z, p) {
    const skip = this._propSkip || (this._propSkip = new Set());
    skip.clear(); skip.add(o);
    const h = this.raycast3(o.x, o.y, z, p.x, p.y, p.z + 45, skip);
    return !h || h.t > 0.999;
  };

  // Can a moving prop stand at (x, y) with radius r? Not in a wall, another prop, the pit or out.
  P.hazardRoom = function (self, x, y, r) {
    const a = this.arena;
    if (Math.abs(x) > a.w / 2 - r || Math.abs(y) > a.h / 2 - r) return false;
    if (RH.hypot(x, y) < a.turntable.radius + r + 8) return false;
    for (const list of [this.solids(), this.deck]) {
      for (const o of list) {
        if (o === self || o.dead || (o.base > 0)) continue;
        if (RH.circleTouches(x, y, r, o)) return false;
      }
    }
    return true;
  };

  // ---- on the wire: only the moving parts ----
  const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
  P.hazardsPack = function () {
    const hz = this.hz;
    if (!hz) return null;
    return [hz.stage, r2(hz.tremor), r2(hz.tremorK),
      hz.slates.map((s) => [r2(s.x), r2(s.y), r2(s.t), r2(s.T), r2(s.spin)]),
      hz.carts.map((c) => [c.run, r2(c.s), r2(c.v), c.state, r2(c.t)]),
      hz.hooks.map((h) => [r3(h.phi), r2(h.amp * 1000) / 1000, r3(h.psi), r2(h.low || 0)]),
      hz.vents.map((v) => [v.state, r2(v.t)]),
      this.crates.map((o) => [r2(o.x), r2(o.y), r2(o.a || 0), r2(o.hopT || 0)]),
      this.barrels.map((o) => [r2(o.x), r2(o.y), r2(o.wad || 0), o.walk ? 1 : 0])];
  };
  P.hazardsUnpack = function (s) {
    if (!s || !this.hazardsOn()) return;
    const hz = this.hz || this.hazardsInit();
    hz.heat = heatAt(this.time, this.boss);
    [hz.stage, hz.tremor, hz.tremorK] = s;
    // What runs by itself also keeps its reported value (t0, s0, phi0, ...), for hazardsCarry.
    hz.tremor0 = hz.tremor;
    hz.slates = s[3].map((a) => ({ x: a[0], y: a[1], t: a[2], t0: a[2], T: a[3], spin: a[4] }));
    hz.carts = s[4].map((a) => {
      const run = hz.runs[a[0]] || hz.runs[0];
      return { run: a[0], s: a[1], s0: a[1], v: a[2], state: a[3], t: a[4], x: run.x + run.ux * a[1], y: run.y + run.uy * a[1], ux: run.ux, uy: run.uy };
    });
    s[5].forEach((a, i) => { const h = hz.hooks[i]; if (h) { h.phi = h.phi0 = a[0]; h.amp = a[1]; h.psi = h.psi0 = a[2]; h.low = a[3]; } });
    s[6].forEach((a, i) => { const v = hz.vents[i]; if (v) { v.state = a[0]; v.t = v.t0 = a[1]; } });
    s[7].forEach((a, i) => {
      const o = this.crates[i];
      if (!o) return;
      if (o.x !== a[0] || o.y !== a[1] || o.a !== a[2]) { o.x = a[0]; o.y = a[1]; o.a = a[2]; o.pts = RH.rectPts(o.x, o.y, o.w, o.h, o.a); o.bbox = RH.bboxOf(o); }
      o.hopT = a[3];
    });
    s[8].forEach((a, i) => {
      const o = this.barrels[i];
      if (!o) return;
      if (o.x !== a[0] || o.y !== a[1]) { o.x = a[0]; o.y = a[1]; o.bbox = RH.bboxOf(o); }
      o.wad = a[2]; o.walk = a[3];
    });
  };

  // Guest: late seconds after the newest report. Swings, runs and timers need no second report to go on smoothly.
  // (Crates and barrels do: src/networld.js moves them between two.)
  P.hazardsCarry = function (late) {
    const hz = this.hz;
    if (!hz || hz.tremor0 === undefined) return;
    hz.tremor = Math.max(0, hz.tremor0 - late);
    for (const s of hz.slates) s.t = Math.max(0, s.t0 - late);
    for (const v of hz.vents) if (v.state) v.t = Math.max(0, v.t0 - late);
    for (const c of hz.carts) {
      if (c.state !== 2) continue;
      const run = hz.runs[c.run] || hz.runs[0];
      c.s = Math.min(run.len, c.s0 + c.v * late);
      c.x = run.x + run.ux * c.s; c.y = run.y + run.uy * c.s;
    }
    for (const h of hz.hooks) {
      if (h.phi0 === undefined) continue;
      h.phi = h.phi0 + Math.sqrt(HOOK_G / h.L) * late;
      if (!h.deck) h.psi = h.psi0 + late * (0.12 + 0.25 * hz.heat);
    }
  };

  Object.assign(RH, { hazardHeat: heatAt, hookBob, HAZARD_NAMES: NAMES, HAZARD_NEED: NEED, HAZARD_STAGES: STAGES, SLATE_R, CART_HALF, CART_WIDE, HOP_TIME });
})(globalThis.RH = globalThis.RH || {});
