// Die Groene: a gun that spits green slime. Whoever it hits melts into a small green puddle of a creature: no gun,
// no dash, no jump, only a very slow slide over the floor in any direction. The goo soaks up most of what is shot
// at it, but every shot by somebody else knocks lumps off. Those lumps fly out, land and lie there, and they burn
// everyone but the player they came from. When the time is up the lumps crawl home, the goo pulls itself together
// and stands up as a person again.
// Sim side only (the match, bots and the wire); the clocks and the hitboxes' heights are RH.GOO and RH.gooTall in
// src/sim.js, the look, sound and HUD live in src/groeneview.js.
(function (RH) {
  'use strict';
  if (!RH.Game) return;
  const P = RH.Game.prototype, GOO = RH.GOO;
  const G = 900;              // what pulls a flying lump down
  const MOST = 12;            // lumps one goo can have lying about
  const SPLAT = 9;            // damage of a lump that lands on someone
  const BURN = 5, TICK = 0.45; // damage of lying in one, and how often
  const DRY = 5;              // seconds a lump lies when there is nobody left to go home to
  // Damage that is not a shot: it hurts goo as it hurts anyone, but knocks nothing loose.
  const SOFT = new Set(['bleed', 'kaahfloor', 'groenvlek', 'smile', 'drown', 'yeet', 'crush']);

  // Four capsules in place of the body's fifteen: low and wide as goo, stretching up as it becomes a person again.
  // The first and the third are where the head and the chest would be, which is what aim help and bots ask for.
  RH.gooBoxes = function (p, out) {
    out = out || [];
    const tall = RH.gooTall(p), z = p.z || 0, c = Math.cos(p.aim || 0), s = Math.sin(p.aim || 0);
    const small = 1 - 0.03 * (p.gooOut || 0);
    const put = (i, part, r, half, z0, z1) => {
      const o = out[i] || (out[i] = {});
      o.part = part; o.kind = 'body'; o.r = r;
      o.ax = p.x - s * half; o.ay = p.y + c * half; o.az = z + z0;
      o.bx = p.x + s * half; o.by = p.y - c * half; o.bz = z + z1;
    };
    const top = RH.lerp(15 * small, 64, tall);
    put(0, 'head', RH.lerp(7.5, 6, tall) * small, 0, top, top);
    put(1, 'belly', RH.lerp(9, 6.5, tall) * small, RH.lerp(8, 3, tall), top * 0.5, top * 0.5);
    put(2, 'chest', RH.lerp(9, 7, tall) * small, RH.lerp(5, 4.5, tall), top * 0.72, top * 0.72);
    put(3, 'pelvis', RH.lerp(7, 5, tall) * small, RH.lerp(13, 5, tall), 6, 6);
    out.length = 4;
    // Head down (Plumb): the same boxes, hanging from the soles.
    if (p.inv) for (const o of out) { o.az = 2 * z - o.az; o.bz = 2 * z - o.bz; }
    return out;
  };

  // A hit that did not kill: down it goes. Goo already on the floor only gets knocked about (see gooSplash).
  P.gooify = function (t, owner, w, dx, dy) {
    if (t.goo > 0 || t.bone > 0 || t.flyT > 0 || t.veh >= 0 || !t.alive) return;
    t.goo = t.gooLen = w.goo;
    t.gooOut = 0;
    t.charge = 0; t.ads = 0; t.reload = 0; t.dashT = 0; t.dance = 0; t.chute = 0;
    t.vx *= 0.25; t.vy *= 0.25;
    this.gooDrop(t.id);
    this.emit('goo', { x: t.x, y: t.y, z: t.z, id: t.id, from: owner, t: w.goo, dx, dy });
    this.noise(t.x, t.y, owner, 700);
  };

  // Somebody shot the goo: lumps come off, the harder the shot the more, thrown on with it and out to the sides.
  // Returns the share of the damage that still gets through.
  P.gooSplash = function (p, from, dx, dy, dmg, weapon, hit) {
    if (from < 0 || from === p.id || SOFT.has(weapon)) return 1;
    const list = this.goos || (this.goos = []);
    // Pulling itself together it holds firm: nothing comes loose any more.
    const room = p.goo > GOO.HOME + 0.2 ? MOST - (p.gooOut || 0) : 0;
    const n = Math.max(0, Math.min(room, dmg > 0 ? 1 + Math.floor(dmg / 16) : 0, 5));
    const at = hit && hit.x !== undefined ? hit : { x: p.x, y: p.y, z: p.z + (p.inv ? -10 : 10) }, k = p.inv ? -1 : 1;
    const base = dx || dy ? Math.atan2(dy, dx) : this.rand() * RH.TAU;
    for (let i = 0; i < n; i++) {
      // Mostly onward, but slime goes everywhere, back at the one who shot it as well.
      const a = base + (this.rand() + this.rand() - 1) * Math.PI * 1.05, v = 130 + this.rand() * 270;
      list.push({
        id: (this.nextGoo = (this.nextGoo || 0) + 1), owner: p.id, x: p.x, y: p.y, z: p.z + 12 * k, inv: p.inv || 0,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (190 + this.rand() * 190) * k,
        r: 10 + this.rand() * 7, state: 0, t: 0, tick: 0, sx: 0, sy: 0, sz: 0, late: this.rand(),
      });
      p.gooOut = (p.gooOut || 0) + 1;
    }
    this.emit('goosplat', { x: at.x, y: at.y, z: at.z, id: p.id, dx, dy, n });
    return GOO.SOAK;
  };

  // The goo is gone (it died, or is about to start over): what is lying about stays a little and dries up.
  P.gooDrop = function (id) {
    for (const g of this.goos || []) if (g.owner === id) { g.owner = -1 - id; g.t = 0; if (g.state === 2) g.state = 0; }
  };

  // Whether a lump at g touches p: in reach across, and between the soles and the top of the head.
  P.gooTouches = function (g, p) {
    if (!p.alive || p.id === g.owner || p.id === -1 - g.owner || p.flyT > 0 || p.veh >= 0) return false;
    // How far the lump is above the soles, whichever way up this body is.
    const h = p.inv ? p.z - g.z : g.z - p.z;
    if (h > RH.bodyOf(p) || h < -16) return false;
    if (g.state === 1 && (h < -14 || (g.inv || 0) !== (p.inv || 0))) return false;
    return RH.hypot(p.x - g.x, p.y - g.y) < g.r + RH.PLAYER_R * 0.8;
  };

  // state: 0 in the air, 1 lying, 2 on its way home.
  P.stepGoo = function (dt) {
    for (const p of this.players) {
      if (p.goo > 0 && p.alive) {
        // (Its last value, not p.goo + dt: an online guest's clock comes in hops.)
        const was = p.gooWas > 0 ? p.gooWas : p.gooLen;
        if (was > GOO.HOME && p.goo <= GOO.HOME) {
          this.emit('gooback', { x: p.x, y: p.y, z: p.z, id: p.id, n: p.gooOut || 0 });
          for (const g of this.goos || []) if (g.owner === p.id) { g.state = 2; g.sx = g.x; g.sy = g.y; g.sz = g.z; }
        }
        if (was > GOO.RISE && p.goo <= GOO.RISE) this.emit('goorise', { x: p.x, y: p.y, z: p.z, id: p.id });
        p.gooWas = p.goo;
      } else if (p.gooWas > 0) {
        p.gooWas = 0;
        if (p.alive) {
          // On its feet again, with a blink of mercy so nobody is shot in the very moment they come back.
          p.invuln = Math.max(p.invuln, 0.5);
          this.emit('gooend', { x: p.x, y: p.y, z: p.z, id: p.id });
        }
        p.gooOut = 0;
        this.gooDrop(p.id);
      }
    }
    const list = this.goos;
    if (!list || !list.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const g = list[i], home = g.owner >= 0 ? this.players[g.owner] : null;
      g.t += dt;
      if (!home && g.t > DRY) { list.splice(i, 1); continue; }
      if (g.state === 2 && home) {
        // Home: the last to leave starts late, all of them are in before the rising begins.
        const k = RH.clamp((GOO.HOME - home.goo) / (GOO.HOME - GOO.RISE), 0, 1);
        const u = RH.clamp((k - g.late * 0.35) / 0.62, 0, 1), e = u * u * (2.4 - 1.4 * u);
        g.x = RH.lerp(g.sx, home.x, e); g.y = RH.lerp(g.sy, home.y, e); g.z = RH.lerp(g.sz, home.z, e);
        if (u >= 1) {
          list.splice(i, 1);
          home.gooOut = Math.max(0, (home.gooOut || 0) - 1);
          this.emit('goojoin', { x: home.x, y: home.y, z: home.z, id: home.id });
          continue;
        }
      } else {
        // Down has changed where it lies or flies (Plumb): it comes off and falls the other way.
        // Lumps of somebody who holds on to the other plate stay there with them.
        if (this.plumb && !(home && home.grip) && this.upHere(g.x, g.y, g.inv) !== g.inv) { g.inv = 1 - g.inv; g.z += g.inv ? 4 : -4; g.state = 0; }
        if (g.state === 0 && !this.gooFly(g, dt)) {
          list.splice(i, 1);
          if (home) home.gooOut = Math.max(0, (home.gooOut || 0) - 1);
          continue;
        }
      }
      g.tick = Math.max(0, g.tick - dt);
      if (g.tick > 0) continue;
      for (const p of this.players) {
        if (!this.gooTouches(g, p)) continue;
        if (g.state === 1 && !this.clear3(g.x, g.y, g.z + (g.inv ? -6 : 6), p.x, p.y, p.z + (p.inv ? -10 : 10))) continue;
        const wet = g.state === 0;
        const by = g.owner >= 0 ? g.owner : -1 - g.owner;
        g.tick = TICK;
        const done = this.hurt(p, wet ? SPLAT : BURN, by, 0, 0, 'groenvlek', false, { part: 'legs', x: p.x, y: p.y, z: wet ? g.z : p.z + (p.inv ? -8 : 8) });
        if (!done) continue;
        // It sticks to the boots, and a lump that hit a body slides off it.
        p.slow = Math.max(p.slow, 0.35);
        if (wet) { g.vx *= 0.1; g.vy *= 0.1; g.vz = g.inv ? Math.max(0, g.vz) : Math.min(0, g.vz); }
        this.emit('gooburn', { x: p.x, y: p.y, z: wet ? g.z : p.z + (p.inv ? -6 : 6), id: p.id, from: by, wet, up: p.inv || 0 });
      }
      if (this.over) return;
    }
  };

  // False once it is gone for good: over the edge of Plumb there is nothing to land on.
  P.gooFly = function (g, dt) {
    g.vz -= (g.inv ? -G : G) * dt;
    const x2 = g.x + g.vx * dt, y2 = g.y + g.vy * dt, z2 = g.z + g.vz * dt;
    const h = this.raycast3(g.x, g.y, g.z, x2, y2, z2);
    if (!h) { g.x = x2; g.y = y2; g.z = z2;
      if (this.plumb) return g.z > -700 && g.z < this.plumb.ceil + 700;
      if (g.z > -400) return true;
      g.z = this.floorBelow(g.x, g.y); this.gooLand(g); return true;
    }
    g.x += (x2 - g.x) * h.t; g.y += (y2 - g.y) * h.t; g.z += (z2 - g.z) * h.t;
    if (h.nx || h.ny) {
      // A wall: it slaps against it and slides down.
      const d = g.vx * h.nx + g.vy * h.ny;
      g.vx = (g.vx - 2 * d * h.nx) * 0.14; g.vy = (g.vy - 2 * d * h.ny) * 0.14; g.vz *= 0.3;
      g.x += h.nx * 3; g.y += h.ny * 3;
      this.emit('gooslap', { x: g.x, y: g.y, z: g.z, nx: h.nx, ny: h.ny, r: g.r });
    } else if (g.inv ? !h.under : h.under) { g.vz = g.inv ? 20 : -20; g.z += g.inv ? 3 : -3; } else this.gooLand(g);
    return true;
  };
  P.gooLand = function (g) {
    const q = { x: g.x, y: g.y };
    RH.pitPush(this.arena.turntable, q, this.turntable.angle);
    g.x = q.x; g.y = q.y;
    g.vx = g.vy = g.vz = 0;
    g.state = 1;
    this.emit('gooland', { x: g.x, y: g.y, z: g.z, r: g.r, id: g.owner, up: g.inv || 0 });
  };

  // Lumps on the turntable go round with it.
  const turn = P.rotateDeck;
  P.rotateDeck = function (da) {
    turn.call(this, da);
    const def = this.arena.turntable, c = Math.cos(da), s = Math.sin(da);
    for (const g of this.goos || []) {
      if (g.state !== 1 || RH.hypot(g.x, g.y) > def.radius + 4 || !RH.onDeck(def, g.x, g.y, this.turntable.angle, 0)) continue;
      const x = g.x * c - g.y * s;
      g.y = g.x * s + g.y * c; g.x = x;
    }
  };

  // On the wire: whole units will do, the view evens out the way between two snapshots.
  const r1 = (v) => Math.round(v * 10) / 10;
  P.gooPack = function () {
    return (this.goos || []).map((g) => [g.id, g.owner, r1(g.x), r1(g.y), r1(g.z), r1(g.r), g.state, r1(g.vx), r1(g.vy), r1(g.vz), r1(g.t), g.inv || 0]);
  };
  P.gooUnpack = function (list) {
    const was = new Map();
    for (const g of this.goos || []) was.set(g.id, g);
    this.goos = list.map((a) => {
      const g = was.get(a[0]) || { id: a[0] };
      g.owner = a[1]; g.x = a[2]; g.y = a[3]; g.z = a[4]; g.r = a[5]; g.state = a[6]; g.vx = a[7]; g.vy = a[8]; g.vz = a[9]; g.t = a[10]; g.inv = a[11] || 0;
      return g;
    });
  };
  GOO.DRY = DRY;
})(globalThis.RH = globalThis.RH || {});
