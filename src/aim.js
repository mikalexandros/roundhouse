// The aim behind the scenes: what becomes of a person's shot between the trigger and the barrel. The view is never
// touched, bots get none of it, and the host decides (a guest's page only shows what came of it).
//  - A shot that passes close by a body goes into the nearest part of it that can be seen from the eye.
//  - A round that takes time to arrive is sent to where they will be by then, the drop reckoned in.
//  - A corner that is only just in the way (graze) does not stop it.
//  - A head has to be aimed at: a shot bent onto somebody counts for the body.
// p.assist says who: 0 nobody (bots), 1 mouse and keyboard, 2 thumbs (pad, touch).
(function (RH) {
  'use strict';
  const G = RH.Game.prototype;
  const AIM = RH.AIM = {
    reach: [0, 8, 12],      // how far beside the skin a shot still counts as meant for it, in units
    near: [0, 0.045, 0.07], // and never at a wider angle than this (that is what counts close by)
    hip: { rifle: 0.5 },    // share of the reach without the sights up: a scoped gun wants its scope
    head: 2.5,              // as reach, for a head
    graze: 3,               // how deep in a corner's edge a shot may pass
    lead: 0.115,            // the most a slow round is sent ahead, in radians
    fast: 7000,             // rounds at least this quick are judged by what was seen when the trigger was pulled...
    flight: 0.15,           // ...for this long; after that they too have to catch up with their target
    keep: 0.75,             // seconds of everybody's past the host remembers
    spread: 0.6, wide: { rifle: 0.8, shotgun: 0.85 }, // share of a gun's stray that people get; without the sights up
    tries: 16,
  };
  // How much of its stray a gun has in a person's hands.
  AIM.stray = (type, ads) => {
    const w = AIM.wide[type];
    return w === undefined ? AIM.spread : type === 'shotgun' ? w : w + (AIM.spread - w) * ads;
  };

  // Is something in between that hides without stopping a shot, or a machine?
  G.veiled = function (x1, y1, z1, x2, y2, z2) {
    for (const s of this.vsmokes || []) if (RH.pointSegDist2(s.x, s.y, 60, x1, y1, z1, x2, y2, z2) < s.r * s.r * 0.7) return true;
    return !!(this.vehicleRay && this.vehicleRay(x1, y1, z1, x2, y2, z2, -1, 0));
  };

  // The line is blocked: only by an edge? Then what it may pass through, as a set; otherwise null. Asked by bending
  // the line e units aside where it crosses: left, right, or over it.
  G.grazed = function (x1, y1, z1, x2, y2, z2, e) {
    const a = this.raycast3(x1, y1, z1, x2, y2, z2);
    if (!a || !a.o) return null;
    const b = this.raycast3(x2, y2, z2, x1, y1, z1);
    if (!b || !b.o) return null;
    const dx = x2 - x1, dy = y2 - y1, h = RH.hypot(dx, dy) || 1, m = (a.t + 1 - b.t) / 2;
    const mx = x1 + dx * m, my = y1 + dy * m, mz = z1 + (z2 - z1) * m;
    for (let k = 0; k < (this.plumb ? 4 : 3); k++) {
      const s = k === 0 ? e : k === 1 ? -e : 0, x = mx - dy / h * s, y = my + dx / h * s, z = mz + (k === 2 ? e : k === 3 ? -e : 0);
      if (!this.clear3(x1, y1, z1, x, y, z) || !this.clear3(x, y, z, x2, y2, z2)) continue;
      const skip = new Set();
      for (let i = 0; i < 5; i++) {
        const w = this.raycast3(x1, y1, z1, x2, y2, z2, skip);
        if (!w || w.t > 0.999) return skip;
        if (!w.o) return null;
        skip.add(w.part);
      }
      return null;
    }
    return null;
  };

  const cand = [];
  // p fires w along yaw a and pitch q from (ox, oy, oz). Null: the shot is on its own. Otherwise { da, dq: what to
  // add to the line; skip: the edges it may pass through, or null; nohead: a head it meets counts as the body }.
  G.assist = function (p, w, a, q, ox, oy, oz) {
    const L = p.assist | 0;
    if (!L || w.throw || w.howl || w.rocket || p.blind > 0.3 || (p.muckT > 0.3 && p.muck > 0.75)) return null;
    const cq = Math.cos(q), ux = Math.cos(a) * cq, uy = Math.sin(a) * cq, uz = Math.sin(q);
    const sp = w.speed || 0, slow = sp > 0 && sp < AIM.fast, lag = Math.max(p.lag || 0, this.dt || 0), hip = AIM.hip[this.weaponOf(p)];
    const own = AIM.reach[L] * (hip === undefined ? 1 : hip + (1 - hip) * p.ads);
    let headGap = Infinity;
    cand.length = 0;
    for (const t of this.players) {
      if (t.id === p.id || !t.alive || t.invuln > 0 || t.bone > 0 || (t.veh >= 0 && this.shielded && this.shielded(t))) continue;
      const o = this.ghost(t, lag);
      if (!o.alive) continue;
      const mx = o.x - ox, my = o.y - oy, mz = RH.midZ(o) - oz, along = mx * ux + my * uy + mz * uz;
      if (along < 12 || along > (sp ? sp * w.life : w.range)) continue;
      const d = Math.sqrt(mx * mx + my * my + mz * mz), tof = sp ? d / sp : 0;
      // A dash is over before a slow round lands: no more than running pace is carried on.
      const v = RH.hypot(o.vx, o.vy), k = v > RH.SPEED ? RH.SPEED / v : 1, vx = o.vx * k, vy = o.vy * k;
      if (Math.sqrt(Math.max(0, d * d - along * along)) > 100 + v * k * tof) continue;
      const R = Math.min(own, d * AIM.near[L]), inv = o.inv ? -1 : 1;
      let fall = t.ground ? 0 : o.vz * tof - inv * RH.GRAVITY / 2 * tof * tof;
      if (!this.plumb && fall < -o.z) fall = -Math.max(0, o.z);
      const g = (w.gravity || 0) * (this.plumb ? this.pullAt((o.x + ox) / 2, (o.y + oy) / 2) : 1);
      const lx = vx * tof, ly = vy * tof, lz = fall, drop = 0.5 * g * tof * tof;
      // Held against the body where it is, half way, and where it will be: whoever leads by hand is not led again.
      const boxes = this.hitboxes(o), sets = sp && (lx || ly || lz || drop) ? 3 : 1;
      for (let s = 0; s < sets; s++) {
        const f = s / 2, bx = lx * f - ox, by = ly * f - oy, bz = (lz + drop) * f - oz;
        for (const b of boxes) {
          const head = b.kind === 'head', hx = b.bx - b.ax, hy = b.by - b.ay, hz = b.bz - b.az;
          // Both ends and the middle of the part, and the spot on it nearest to the line.
          for (let i = 0; i < 4; i++) {
            if (head && i && i < 3) continue;
            let m = i / 2;
            if (i === 3) {
              const ee = hx * hx + hy * hy + hz * hz;
              if (ee < 1e-6) continue;
              const rx = -b.ax - bx, ry = -b.ay - by, rz = -b.az - bz, de = ux * hx + uy * hy + uz * hz, dr = ux * rx + uy * ry + uz * rz, den = ee - de * de;
              m = den > 1e-6 ? RH.clamp((hx * rx + hy * ry + hz * rz - de * dr) / den, 0, 1) : 0.5;
            }
            const x = b.ax + hx * m, y = b.ay + hy * m, z = b.az + hz * m, n = (x + bx) * ux + (y + by) * uy + (z + bz) * uz;
            if (n < 5) continue;
            const ex = ux * n - bx, ey = uy * n - by, ez = uz * n - bz, off = Math.sqrt((ex - x) * (ex - x) + (ey - y) * (ey - y) + (ez - z) * (ez - z)), gap = off - b.r;
            if (head && gap < headGap) headGap = gap;
            if (gap > R) continue;
            // On it already: straight on. Beside it: a third of its thickness inside the skin.
            const c = gap > 0 ? 1 - 0.65 * b.r / off : 0;
            cand.push({ gap, d, rank: Math.max(0, gap) + s * 0.01 + (head && gap > AIM.head ? 3 : 0), x: ex + (x - ex) * c, y: ey + (y - ey) * c, z: ez + (z - ez) * c, lx, ly, lz, drop });
          }
        }
      }
    }
    if (!cand.length) return null;
    cand.sort((A, B) => A.rank - B.rank || A.d - B.d || A.gap - B.gap);
    let to = null, skip = null;
    for (let i = 0; i < cand.length && i < AIM.tries && !to; i++) {
      const c = cand[i];
      if (this.clear3(ox, oy, oz, c.x, c.y, c.z) && !this.veiled(ox, oy, oz, c.x, c.y, c.z)) to = c;
    }
    for (let i = 0; i < cand.length && i < 3 && !to; i++) {
      const c = cand[i];
      if (!this.veiled(ox, oy, oz, c.x, c.y, c.z) && (skip = this.grazed(ox, oy, oz, c.x, c.y, c.z, AIM.graze))) to = c;
    }
    if (!to) return null;
    // A quick round goes to what was seen; a slow one to where they will be, or half way if that is behind something.
    let da = 0, dq = 0;
    for (let f = slow ? 1 : 0; f >= 0; f -= 0.5) {
      const x = to.x + to.lx * f, y = to.y + to.ly * f, z = to.z + to.lz * f;
      if (f && !this.clear3(ox, oy, oz, x, y, z)) {
        // (An edge that forgave the line to where they are has not forgiven this one.)
        const edge = skip && this.grazed(ox, oy, oz, x, y, z, AIM.graze);
        if (!edge) continue;
        skip = edge;
      }
      da = RH.wrapAngle(Math.atan2(y - oy, x - ox) - a);
      dq = Math.atan2(z + (slow ? to.drop : 0) - oz, RH.hypot(x - ox, y - oy)) - q;
      const m = Math.sqrt(da * da * cq * cq + dq * dq), most = AIM.lead + AIM.near[L] * 1.5;
      if (m > most) { da *= most / m; dq *= most / m; }
      break;
    }
    return { da, dq, skip, nohead: headGap > AIM.head };
  };

  // What the shot just put in the air carries with it. i: which pellet; only the middle one was held against the edge
  // it may pass, the rest of the cone stops there.
  G.brief = function (p, w, help, i) {
    if (!p.assist) return;
    const b = this.projectiles[this.projectiles.length - 1];
    b.lag = Math.max(p.lag || 0, this.dt || 0);
    if (w.speed >= AIM.fast) b.quick = true;
    if (help) { b.skip = i ? null : help.skip; b.nohead = help.nohead; }
  };
})(globalThis.RH = globalThis.RH || {});
