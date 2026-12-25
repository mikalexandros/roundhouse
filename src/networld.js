// Online guest: machines, what they fire, the Leader, the dogs and the moving props, made smooth.
// The host reports about 30 times a second. Two ways to fill the time between:
//  - What others steer is drawn a little in the past (viewTime, as the other fighters are), between two
//    reports: netKeep stores each report's poses, netPose lays the pose of the moment over the match.
//  - What nobody steers (shells, bombs, slates, handcars, hooks, thrown wrecks) runs on from the newest report
//    to the host's clock (game.time), where its bang will be.
// The machine this guest drives itself is stepped here at once, with the same physics as on the host
// (vehPredict), and eased onto the host's word when that comes back (vehReconcile).
// Only a guest calls any of this. No DOM.
(function (RH) {
  'use strict';

  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype;
  const wrap = RH.wrapAngle, clamp = RH.clamp;

  const KEEP = 48;      // reports kept (over a second and a half)
  const REACH = 0.12;   // seconds others are carried on past the newest report before they wait
  const LATE = 0.35;    // the most that is run on from the newest report to the host's clock
  const HIST = 400;     // own commands remembered, until the host has confirmed them (as many as src/game.js keeps)
  const SETTLE = 10;    // how fast a correction is worked in, per second

  // What makes up a machine's pose. n: carried on past the newest report, c: only ever between two, a: angles;
  // after them a jet's nose (f) and canopy (u).
  const POSE = {
    tank: { n: ['x', 'y', 'z', 'gun'], c: ['vx', 'vy', 'vz', 'speed', 'accel', 'turnRate', 'trackL', 'trackR'], a: ['yaw', 'tur'] },
    jet: { n: ['x', 'y', 'z'], c: ['vx', 'vy', 'vz', 'speed', 'throttle', 'burner', 'gear', 'g', 'ail', 'elev', 'rud', 'pitchRate', 'rollRate', 'yawRate'], a: ['yaw', 'roll'], frame: true },
    drone: { n: ['x', 'y', 'z'], c: ['vx', 'vy', 'vz', 'speed', 'accel', 'camP', 'rotor'], a: ['yaw', 'cam'] },
    mgx: { n: ['x', 'y', 'z', 'gun'], c: ['vx', 'vy', 'vz', 'speed', 'accel', 'spool', 'heat', 'soak', 'rotor'], a: ['yaw', 'tur'] },
    tel: { n: ['x', 'y', 'z'], c: ['vx', 'vy', 'vz', 'speed', 'accel', 'turnRate', 'erect', 'rig', 'steer'], a: ['yaw'] },
  };
  // What the own machine's prediction carries. m: motion, a: angles, s: levers and rates, h: clocks and gauges,
  // f: switches (on, off or a number that is simply right or wrong); then f and u for a jet. All else is the host's.
  const OWN = {
    tank: { m: ['vx', 'vy', 'vz', 'speed'], a: ['yaw', 'tur'], s: ['gun'], h: ['accel', 'turnRate', 'trackL', 'trackR', 'cool', 'recoil', 'heat', 'overheat', 'smokeCd'], f: ['weapon'] },
    jet: { m: ['vx', 'vy', 'vz', 'speed'], a: ['yaw', 'roll'], s: ['throttle', 'burner', 'gear', 'pitchRate', 'rollRate', 'yawRate'], h: ['g', 'out', 'ail', 'elev', 'rud', 'cool', 'recoil', 'boomT', 'boomCd'], f: ['ground', 'stall', 'sonic'], frame: true },
    drone: { m: ['vx', 'vy', 'vz', 'speed'], a: ['yaw', 'cam'], s: ['camP', 'rotor'], h: ['accel', 'cool', 'recoil', 'battery', 'signal', 'strikeT'], f: [] },
    mgx: { m: ['vx', 'vy', 'vz', 'speed'], a: ['yaw', 'tur'], s: ['gun', 'rotor'], h: ['accel', 'cool', 'recoil', 'spool', 'heat', 'soak', 'overheat'], f: [] },
    tel: { m: ['vx', 'vy', 'vz', 'speed'], a: ['yaw'], s: ['steer', 'erect', 'rig'], h: ['accel', 'turnRate', 'cool', 'recoil', 'reload', 'tx', 'ty'], f: ['mode'] },
  };
  // Clocks and levers that stop at nought.
  const FLOOR = new Set(['recoil', 'heat', 'overheat', 'smokeCd', 'throttle', 'burner', 'gear', 'boomT', 'boomCd', 'rotor', 'battery', 'strikeT', 'erect', 'rig', 'reload', 'spool', 'soak']);
  for (const kind of Object.keys(POSE)) {
    const d = POSE[kind];
    d.size = d.n.length + d.c.length + d.a.length + (d.frame ? 6 : 0);
    const o = OWN[kind];
    o.keys = ['x', 'y', 'z'].concat(o.m, o.a, o.s, o.h, o.f);
    o.am = 3; o.aa = o.am + o.m.length; o.as = o.aa + o.a.length; o.ah = o.as + o.s.length; o.af = o.ah + o.h.length; o.fr = o.keys.length;
    o.size = o.fr + (o.frame ? 6 : 0);
    o.floor = o.keys.map((k) => FLOOR.has(k));
  }

  function world(game) {
    const n = game.vehicles ? game.vehicles.length : 0;
    if (game._nw && game._nw.off.length === n) return game._nw;
    // list: the reports, oldest first; off: where each machine's numbers start in one; clock: the host time last drawn;
    // own: the machine this guest drives; look: where its driver's eyes must turn; leave: the one just left.
    const w = { list: [], off: [], size: 0, clock: 0, own: null, look: null, pid: 0, leave: null, beam: { x: 0, y: 0, on: 1 } };
    for (const v of game.vehicles || []) { w.off.push(w.size); w.size += POSE[v.kind].size; }
    return (game._nw = w);
  }

  // ---- small helpers on flat arrays ----
  // Unit vector a (at i) turned toward b (at j): k = 0 is a, 1 is b, past 1 it turns on at the same pace.
  const sv = [0, 0, 0];
  function slerp3(a, i, b, j, k) {
    const d = clamp(a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2], -1, 1), an = Math.acos(d);
    let p = 0, q = 1;
    if (an > 3) { if (k < 0.5) { p = 1; q = 0; } }
    else if (an > 1e-3) { const s = Math.sin(an); p = Math.sin((1 - k) * an) / s; q = Math.sin(k * an) / s; }
    for (let n = 0; n < 3; n++) sv[n] = a[i + n] * p + b[j + n] * q;
    return sv;
  }
  // Turns the frame (f at i, u after it) by the rotation vector r.
  function turnFrame(b, i, r) {
    const an = Math.sqrt(r[0] * r[0] + r[1] * r[1] + r[2] * r[2]);
    if (an < 1e-7) return;
    const x = r[0] / an, y = r[1] / an, z = r[2] / an, c = Math.cos(an), s = Math.sin(an);
    for (let o = i; o < i + 6; o += 3) {
      const vx = b[o], vy = b[o + 1], vz = b[o + 2], d = (x * vx + y * vy + z * vz) * (1 - c);
      b[o] = vx * c + (y * vz - z * vy) * s + x * d;
      b[o + 1] = vy * c + (z * vx - x * vz) * s + y * d;
      b[o + 2] = vz * c + (x * vy - y * vx) * s + z * d;
    }
  }
  // The small rotation that takes frame a (at i) to frame b (at i): half the sum of the axes' cross products has the
  // sine of the angle as its length. Returns the angle's cosine; under 0 the vector means nothing.
  const cr = (o, ax, ay, az, bx, by, bz) => { o[0] += (ay * bz - az * by) / 2; o[1] += (az * bx - ax * bz) / 2; o[2] += (ax * by - ay * bx) / 2; };
  function frameGap(a, b, i, out) {
    out[0] = out[1] = out[2] = 0;
    const f = i, u = i + 3;
    const rx = (q) => q[u + 1] * q[f + 2] - q[u + 2] * q[f + 1], ry = (q) => q[u + 2] * q[f] - q[u] * q[f + 2], rz = (q) => q[u] * q[f + 1] - q[u + 1] * q[f];
    const ax = rx(a), ay = ry(a), az = rz(a), bx = rx(b), by = ry(b), bz = rz(b);
    cr(out, a[f], a[f + 1], a[f + 2], b[f], b[f + 1], b[f + 2]);
    cr(out, a[u], a[u + 1], a[u + 2], b[u], b[u + 1], b[u + 2]);
    cr(out, ax, ay, az, bx, by, bz);
    const cos = (a[f] * b[f] + a[f + 1] * b[f + 1] + a[f + 2] * b[f + 2] + a[u] * b[u] + a[u + 1] * b[u + 1] + a[u + 2] * b[u + 2] + ax * bx + ay * by + az * bz - 1) / 2;
    const s = Math.sqrt(out[0] * out[0] + out[1] * out[1] + out[2] * out[2]);
    if (s > 1e-6 && cos > 0) { const k = Math.asin(Math.min(1, s)) / s; out[0] *= k; out[1] *= k; out[2] *= k; }
    return cos;
  }
  const putFrame = (v, b, i) => {
    v.f = [b[i], b[i + 1], b[i + 2]]; v.u = [b[i + 3], b[i + 4], b[i + 5]];
    RH.vehFrame(v);
  };

  // ---- the reports ----
  // Right after RH.netApply: the match holds exactly what the host reported for host time `time`.
  P.netKeep = function (time) {
    const w = world(this), list = w.list;
    let s = null;
    if (list.length) {
      const last = list[list.length - 1];
      if (time < last.time) list.length = 0; // the clock went back: nothing before it counts
      else if (time === last.time) s = list.pop();
      else if (list.length >= KEEP) s = list.shift();
    }
    if (!s) s = { time: 0, v: new Float64Array(w.size), ver: [], ld: null, pets: [], cr: null, ba: null };
    s.time = time;
    (this.vehicles || []).forEach((v, i) => {
      const d = POSE[v.kind], b = s.v;
      let o = w.off[i];
      for (const k of d.n) b[o++] = +v[k] || 0;
      for (const k of d.c) b[o++] = +v[k] || 0;
      for (const k of d.a) b[o++] = +v[k] || 0;
      if (d.frame) for (let n = 0; n < 3; n++) { b[o + n] = v.f[n]; b[o + 3 + n] = v.u[n]; }
      s.ver[i] = v.version;
    });
    const L = this.leader;
    if (L) {
      const q = s.ld || (s.ld = { feet: [0, 0, 0, 0, 0, 0] });
      q.act = L.act; q.n = L.n; q.t = L.t; q.T = L.T; q.did = L.did; q.v = L.v; q.side = L.side; q.swing = L.swing; q.carry = L.carry;
      q.x = L.x; q.y = L.y; q.z = L.z; q.yaw = L.yaw; q.aim = L.aim; q.tx = L.tx; q.ty = L.ty; q.tz = L.tz || 0; q.fx0 = L.fx0; q.fy0 = L.fy0;
      L.feet.forEach((f, i) => { q.feet[i * 3] = f.x; q.feet[i * 3 + 1] = f.y; q.feet[i * 3 + 2] = f.z; });
      q.beam = !!L.beam; q.bx = L.beam ? L.beam.x : 0; q.by = L.beam ? L.beam.y : 0;
    } else s.ld = null;
    s.pets.length = 0;
    for (const d of this.pets || []) s.pets.push({ id: d.id, x: d.x, y: d.y, z: d.z, vx: d.vx, vy: d.vy, yaw: d.yaw, run: d.run, state: d.state, lungeT: d.lungeT });
    if (this.hz) {
      const cn = this.crates.length * 4, bn = this.barrels.length * 4;
      if (!s.cr || s.cr.length !== cn) s.cr = new Float64Array(cn);
      if (!s.ba || s.ba.length !== bn) s.ba = new Float64Array(bn);
      this.crates.forEach((o, i) => { s.cr[i * 4] = o.x; s.cr[i * 4 + 1] = o.y; s.cr[i * 4 + 2] = o.a || 0; s.cr[i * 4 + 3] = o.hopT || 0; });
      this.barrels.forEach((o, i) => { s.ba[i * 4] = o.x; s.ba[i * 4 + 1] = o.y; s.ba[i * 4 + 2] = o.wad || 0; s.ba[i * 4 + 3] = o.walk || 0; });
    } else s.cr = s.ba = null;
    list.push(s);
    // In flight: the new report starts a new line; what the drawn thing is off it by is kept and eased out.
    for (const o of this.ord || []) {
      let b = o.net;
      if (b && !b.fresh) { fly(this, o, b, w.clock); b.e[0] += at[0]; b.e[1] += at[1]; b.e[2] += at[2]; }
      if (!b) b = o.net = { e: [0, 0, 0], fresh: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, left: 0, time: 0 };
      b.x = o.x; b.y = o.y; b.z = o.z; b.vx = o.vx; b.vy = o.vy; b.vz = o.vz; b.t = o.t || 0; b.left = o.left || 0; b.time = time;
      if (b.fresh) continue;
      fly(this, o, b, w.clock);
      b.e[0] -= at[0]; b.e[1] -= at[1]; b.e[2] -= at[2];
      if (Math.abs(b.e[0]) + Math.abs(b.e[1]) + Math.abs(b.e[2]) > 1500) b.e[0] = b.e[1] = b.e[2] = 0;
    }
  };

  // Where a thing in flight is at host time `clock`, from its last report b: at = [x, y, z, vx, vy, vz].
  // It stops at the ground and at walls; the bang is the host's to tell.
  const at = [0, 0, 0, 0, 0, 0];
  function fly(game, o, b, clock) {
    const t = clamp(clock - b.time, -0.1, LATE), def = RH.ORD[o.type], g = def && def.grav ? def.grav : 0;
    let vx = b.vx, vy = b.vy, vz = b.vz, run = t;
    if (o.type === 'flare') {
      // Air drag: the way still to go thins out.
      const k = Math.exp(-1.6 * t);
      run = (1 - k) / 1.6; vx *= k; vy *= k; vz *= k;
    }
    at[0] = b.x + b.vx * run; at[1] = b.y + b.vy * run; at[2] = b.z + b.vz * run - 0.5 * g * t * t;
    at[3] = vx; at[4] = vy; at[5] = vz - g * t;
    if (o.type === 'flare') { at[2] = Math.max(5, at[2]); return; }
    if (t <= 0 || o.type === 'icbm') { at[2] = Math.max(0, at[2]); return; }
    let k = at[2] < 0 && b.z > 0 ? b.z / (b.z - at[2]) : 1;
    const h = game.raycast3(b.x, b.y, b.z, at[0], at[1], at[2]);
    if (h && h.t < k) k = h.t;
    if (k < 1) { at[0] = b.x + (at[0] - b.x) * k; at[1] = b.y + (at[1] - b.y) * k; at[2] = b.z + (at[2] - b.z) * k; }
    at[2] = Math.max(0, at[2]);
  }

  // ---- once per drawn frame ----
  P.netPose = function (viewTime, dt) {
    const w = world(this), list = w.list;
    w.clock = this.time;
    if (!list.length) return;
    const last = list[list.length - 1];
    // The two reports round the moment drawn, and how far between them (past 1: beyond the newest).
    let i = list.length - 1;
    while (i > 0 && list[i - 1].time > viewTime) i--;
    const B = list[i], A = i > 0 ? list[i - 1] : B, gap = B.time - A.time;
    const k = gap < 0.005 ? 1 : clamp((viewTime - A.time) / gap, 0, 1 + REACH / gap);
    this.dropOwn(w);
    (this.vehicles || []).forEach((v, n) => {
      if (w.own && w.own.vid === n) this.poseOwn(w.own, v, dt);
      else poseMachine(v, w.off[n], A, B, k, gap, n);
    });
    // The machine just left was drawn ahead of the others' time: it falls back to it gently.
    const lv = w.leave;
    if (lv) {
      const v = this.vehicles[lv.vid];
      if (!v || !v.alive || (w.own && w.own.vid === lv.vid) || v.version !== lv.ver) w.leave = null;
      else {
        if (!lv.set) { lv.set = true; lv.x -= v.x; lv.y -= v.y; lv.z -= v.z; }
        const f = Math.exp(-4 * dt);
        lv.x *= f; lv.y *= f; lv.z *= f;
        const e = Math.abs(lv.x) + Math.abs(lv.y) + Math.abs(lv.z);
        if (e < 0.5 || e > 4000) w.leave = null;
        else { v.x += lv.x; v.y += lv.y; v.z += lv.z; }
      }
    }
    // Whoever sits in a machine is where it is drawn.
    for (const p of this.players) {
      const v = p.alive && p.veh >= 0 && this.vehicles ? this.vehicles[p.veh] : null;
      if (!v || v.kind === 'drone') continue;
      this.seatRider(p, v);
    }
    this.takeLook(w);
    const late = clamp(this.time - last.time, 0, LATE);
    this.poseOrd(w, dt);
    for (const s of this.vsmokes || []) { s.t = Math.max(0, s.t0 - late); s.r = Math.min(s.max, s.r0 + 260 * late); }
    if (this.leader && A.ld && B.ld) { this.poseLeader(w, A, B, k, gap, viewTime, last.ld); this.leaderThrown(late); }
    this.posePets(A, B, k, late);
    if (this.hazardsCarry) this.hazardsCarry(late);
    if (this.hz && A.cr && B.cr && A.cr.length === B.cr.length && A.ba.length === B.ba.length) this.poseProps(A, B, Math.min(1, k), viewTime);
  };

  // A machine someone else steers (or nobody), between two reports.
  function poseMachine(v, o, A, B, k, gap, n) {
    const d = POSE[v.kind], a = A.v, b = B.v, vi = o + d.n.length;
    // A machine that stands new on its spot, or was moved by hand, does not slide there.
    const far = Math.abs(a[o] - b[o]) + Math.abs(a[o + 1] - b[o + 1]) + Math.abs(a[o + 2] - b[o + 2]);
    const va = Math.abs(a[vi]) + Math.abs(a[vi + 1]) + Math.abs(a[vi + 2]), vb = Math.abs(b[vi]) + Math.abs(b[vi + 1]) + Math.abs(b[vi + 2]);
    if (A.ver[n] !== B.ver[n]) k = 1;
    else if (far > 300 + 2 * Math.max(va, vb) * gap) k = k >= 1 ? 1 : 0;
    const c = Math.min(1, k);
    for (const key of d.n) { v[key] = a[o] + (b[o] - a[o]) * k; o++; }
    for (const key of d.c) { v[key] = a[o] + (b[o] - a[o]) * c; o++; }
    for (const key of d.a) { v[key] = wrap(a[o] + wrap(b[o] - a[o]) * k); o++; }
    if (v.z < 0) v.z = 0;
    if (d.frame) {
      let q = slerp3(a, o, b, o, k);
      v.f = [q[0], q[1], q[2]];
      q = slerp3(a, o + 3, b, o + 3, k);
      v.u = [q[0], q[1], q[2]];
      RH.vehFrame(v);
    }
  }

  P.poseOrd = function (w, dt) {
    const ease = Math.exp(-SETTLE * dt);
    for (const o of this.ord || []) {
      const b = o.net;
      if (!b) continue;
      fly(this, o, b, this.time);
      if (b.fresh) {
        // First sight: it left the gun as that is drawn here, not where the host had it. Its line starts there and
        // closes on the true one.
        b.fresh = false;
        const age = Math.max(0, this.time - o.born), v = this.vehicles[o.vid];
        o.ox = at[0] - at[3] * age; o.oy = at[1] - at[4] * age; o.oz = Math.max(0, at[2] - at[5] * age);
        const m = age < 0.4 && v && v.alive ? this.vehMuzzle(v, o.type) : null;
        if (m) {
          const ex = m[0] - o.ox, ey = m[1] - o.oy, ez = m[2] - o.oz;
          if (Math.abs(ex) + Math.abs(ey) + Math.abs(ez) < 1500) {
            b.e[0] = ex; b.e[1] = ey; b.e[2] = ez;
            o.ox = m[0]; o.oy = m[1]; o.oz = m[2];
          }
        }
      } else { b.e[0] *= ease; b.e[1] *= ease; b.e[2] *= ease; }
      o.x = at[0] + b.e[0]; o.y = at[1] + b.e[1]; o.z = Math.max(0, at[2] + b.e[2]);
      o.vx = at[3]; o.vy = at[4]; o.vz = at[5];
      if (o.type === 'icbm') { const t = clamp(this.time - b.time, 0, LATE); o.t = b.t + t; o.left = Math.max(0, b.left - t); }
    }
  };

  // Where a round leaves a machine as it stands now, and which way: [x, y, z, dx, dy, dz], or null (as in
  // src/vehicles.js, where the host fires it). pylon: which missile; without it, the one last let go.
  P.vehMuzzle = function (v, type, pylon) {
    if (!v || !v.alive) return null;
    let m = null, d = null;
    if (v.kind === 'tank' && (type === 'shell' || type === 'mg' || type === 'konfetti' || type === 'sprinkle')) { d = this.tankGunDir(v); m = this.tankMuzzle(v, d, type === 'mg' || type === 'sprinkle'); }
    else if (v.kind === 'jet') {
      d = v.f;
      if (type === 'cannon') m = this.jetPoint(v, 300, 22, 52);
      else if (type === 'aam') { const n = pylon === undefined ? RH.vehSpec(v).missiles - v.missiles - 1 : pylon; m = this.jetPoint(v, -20, (Math.abs(n) % 2 ? 1 : -1) * (n < 2 ? 180 : 110), 50); }
      else if (type === 'bomb') m = this.jetPoint(v, 0, v.bombs % 2 ? -40 : 40, 20);
    } else if (v.kind === 'mgx') {
      if (type === 'xmg') { d = this.mgxGunDir(v); m = this.mgxMuzzle(v, d); }
    } else if (v.kind === 'drone') {
      if (type === 'dgun') { d = RH.vehDirOf(v.cam, v.camP); m = [v.x + d[0] * 20, v.y + d[1] * 20, v.z - 10 + d[2] * 20]; }
      else if (type === 'grenade') { d = [0, 0, -1]; m = [v.x, v.y, v.z - 16]; }
    }
    return m && [m[0], m[1], m[2], d[0], d[1], d[2]];
  };

  // The Leader at the moment drawn. His acts have a clock each; between two reports of the same act everything is
  // blended, and where one act gives way to the next it does so at the moment it did on the host.
  P.poseLeader = function (w, A, B, k, gap, viewTime, raw) {
    const L = this.leader, a = A.ld, b = B.ld;
    const same = a.act === b.act && a.n === b.n && b.t >= a.t - 0.011;
    // His clock runs at the pace of his level.
    const pace = L.pace || 1;
    let q = b, t = b.t + (viewTime - B.time) * pace;
    if (same) { if (k < 1) q = a; }
    else if (viewTime < B.time - b.t / pace && A !== B) { q = a; t = a.t + (viewTime - A.time) * pace; }
    L.act = q.act; L.n = q.n; L.T = q.T; L.did = q.did; L.v = q.v; L.side = q.side; L.swing = q.swing; L.fx0 = q.fx0; L.fy0 = q.fy0;
    L.t = q.act === 'dormant' ? q.t : clamp(t, 0, q.T > 0 ? Math.max(q.T, q.t) : Infinity);
    // What he lets go of leaves the hand as it appears in the air.
    L.carry = raw.carry ? q.carry : raw.carry;
    if (RH.hypot(b.x - a.x, b.y - a.y) > 300 + 4000 * gap) k = k >= 1 ? 1 : 0;
    const mix = (key) => a[key] + (b[key] - a[key]) * k;
    L.x = mix('x'); L.y = mix('y'); L.z = Math.max(0, mix('z'));
    L.yaw = wrap(a.yaw + wrap(b.yaw - a.yaw) * k); L.aim = wrap(a.aim + wrap(b.aim - a.aim) * k);
    if (same) { L.tx = mix('tx'); L.ty = mix('ty'); L.tz = mix('tz'); } else { L.tx = q.tx; L.ty = q.ty; L.tz = q.tz; }
    L.feet.forEach((f, i) => {
      const o = i * 3;
      f.x = a.feet[o] + (b.feet[o] - a.feet[o]) * k; f.y = a.feet[o + 1] + (b.feet[o + 1] - a.feet[o + 1]) * k;
      f.z = Math.max(0, a.feet[o + 2] + (b.feet[o + 2] - a.feet[o + 2]) * k);
    });
    if (q.beam) {
      const m = w.beam;
      if (a.beam && b.beam) { m.x = mix('bx'); m.y = mix('by'); } else { m.x = q.bx; m.y = q.by; }
      L.beam = m;
    } else L.beam = null;
    if (L.act !== 'dormant') this.leaderReplay();
  };

  P.posePets = function (A, B, k, late) {
    for (const d of this.pets || []) {
      const b = B.pets.find((q) => q.id === d.id);
      if (!b) continue; // whelped since: it waits where it was reported
      const a = A.pets.find((q) => q.id === d.id) || b;
      const h = RH.hypot(a.x - b.x, a.y - b.y) > 400 ? (k >= 1 ? 1 : 0) : k, c = Math.min(1, h), q = h < 1 ? a : b;
      d.x = a.x + (b.x - a.x) * h; d.y = a.y + (b.y - a.y) * h; d.z = Math.max(0, a.z + (b.z - a.z) * h);
      d.vx = a.vx + (b.vx - a.vx) * c; d.vy = a.vy + (b.vy - a.vy) * c;
      d.yaw = wrap(a.yaw + wrap(b.yaw - a.yaw) * c);
      d.run = a.run + (b.run - a.run) * h;
      d.state = q.state;
      d.lungeT = a.state === b.state ? a.lungeT + (b.lungeT - a.lungeT) * h : q.lungeT;
      d.t = d.t0 - late;
    }
  };

  // Hopping crates and waddling barrels.
  P.poseProps = function (A, B, k, viewTime) {
    this.crates.forEach((o, i) => {
      const n = i * 4, a = A.cr, b = B.cr;
      const h = RH.hypot(b[n] - a[n], b[n + 1] - a[n + 1]) > 200 ? (k >= 1 ? 1 : 0) : k;
      const x = a[n] + (b[n] - a[n]) * h, y = a[n + 1] + (b[n + 1] - a[n + 1]) * h, r = h >= 1 ? b[n + 2] : a[n + 2] + wrap(b[n + 2] - a[n + 2]) * h;
      if (o.x !== x || o.y !== y || (o.a || 0) !== r) { o.x = x; o.y = y; o.a = r; o.pts = RH.rectPts(x, y, o.w, o.h, r); o.bbox = RH.bboxOf(o); }
      // The hop's clock runs down; a hop that began after the moment drawn has not begun yet.
      const t = b[n + 3] > 0 ? b[n + 3] + B.time - viewTime : 0;
      o.hopT = t > 0 && t <= RH.HOP_TIME ? t : Math.max(0, a[n + 3] - Math.max(0, viewTime - A.time));
    });
    this.barrels.forEach((o, i) => {
      const n = i * 4, a = A.ba, b = B.ba;
      const h = RH.hypot(b[n] - a[n], b[n + 1] - a[n + 1]) > 200 ? (k >= 1 ? 1 : 0) : k;
      const x = a[n] + (b[n] - a[n]) * h, y = a[n + 1] + (b[n + 1] - a[n + 1]) * h;
      if (o.x !== x || o.y !== y) { o.x = x; o.y = y; o.bbox = RH.bboxOf(o); }
      o.wad = h >= 1 ? b[n + 2] : a[n + 2] + wrap(b[n + 2] - a[n + 2]) * h;
      o.walk = h < 1 ? a[n + 3] : b[n + 3];
    });
  };

  // ---- the machine this guest drives ----
  // own.b holds where the prediction has it, own.hist what it was after each command; the match's own fields (v.x
  // and so on) hold the drawn pose between frames: own.b plus own.off, the corrections still being worked in.
  const readOwn = (v, b) => {
    const d = OWN[v.kind];
    d.keys.forEach((k, i) => { b[i] = +v[k] || 0; });
    if (d.frame) for (let n = 0; n < 3; n++) { b[d.fr + n] = v.f[n]; b[d.fr + 3 + n] = v.u[n]; }
    return b;
  };
  const writeOwn = (v, b) => {
    const d = OWN[v.kind];
    d.keys.forEach((k, i) => { v[k] = b[i]; });
    // (True or false on the host; the views only ask whether.)
    if (d.frame) { v.ground = !!v.ground; putFrame(v, b, d.fr); }
  };

  // Behind this guest's wheel from now on: the host's state is the start.
  function takeOwn(game, w, p, v) {
    const d = OWN[v.kind];
    const own = w.own = { pid: p.id, vid: v.id, ver: v.version, b: readOwn(v, new Float64Array(d.size)), h: new Float64Array(d.size), off: new Float64Array(d.ah), rot: [0, 0, 0], hist: [], pool: [], miss: new Uint8Array(d.keys.length), hold: 0 };
    w.leave = null; w.pid = p.id;
    // A button still held from climbing in is not a press.
    game.vehHeld(p, p.input);
    v.rev = 0; v.wantT = 0;
    if (v.kind === 'tank') v.steer = 0;
    w.look = game.vehLook(v);
    return own;
  }
  // Taken with the next command or frame, whichever comes first: the driver's eyes turn to where the machine looks (getting in) or stand as he climbs out, as on the host.
  P.takeLook = function (w) {
    const l = w.look, p = l && this.players[w.pid];
    w.look = null;
    if (!p || !p.alive) return;
    p.input.aim = p.aim = l[0]; p.input.pitch = p.pitch = l[1];
  };

  // Lets go of the machine once the host no longer has this guest in it.
  P.dropOwn = function (w) {
    const own = w.own;
    if (!own) return false;
    const p = this.players[own.pid], v = this.vehicles[own.vid];
    if (p && p.alive && p.veh === own.vid && v && v.alive && v.driver === p.id && v.version === own.ver) return false;
    w.own = null;
    if (!v || !p || !p.alive || p.veh >= 0) return true;
    const d = OWN[v.kind], b = own.b, yaw = b[d.aa];
    w.pid = p.id;
    w.look = v.kind === 'drone' ? [Math.atan2(b[1] - p.y, b[0] - p.x), 0] : [v.kind === 'tank' || v.kind === 'mgx' ? wrap(yaw + b[d.aa + 1]) : yaw, 0];
    if (v.alive && v.version === own.ver) w.leave = { vid: v.id, ver: v.version, x: b[0] + own.off[0], y: b[1] + own.off[1], z: b[2] + own.off[2], set: false };
    return true;
  };

  // One command of this guest's, on its own machine.
  P.vehPredict = function (p, dt, seq) {
    const w = world(this);
    this.dropOwn(w);
    const v = p.alive && p.veh >= 0 && this.vehicles ? this.vehicles[p.veh] : null;
    if (!v || !v.alive || v.driver !== p.id) return;
    let own = w.own;
    if (!own) own = takeOwn(this, w, p, v);
    this.takeLook(w);
    const inp = p.input, d = OWN[v.kind], hull = inp.hullDrive;
    // The host steers a guest's machine by the stick's direction, whatever this side's own setting.
    inp.hullDrive = false;
    p.aim = inp.aim; p.pitch = clamp(inp.pitch || 0, -1.5, 1.5);
    writeOwn(v, own.b);
    if (own.hold > 0) own.hold -= dt;
    else if (!this.over) {
      // Only the motion is wanted: what the step would tell the others comes from the host.
      const ev = this.events.length, no = this.noises.length;
      v.hold = 0;
      this.vehStep(v, inp, p, dt);
      own.hold = v.hold || 0;
      if (v.kind !== 'drone' && v.z < 60) for (const o of this.vehicles) if (o !== v && o.alive && o.kind !== 'drone' && o.z < 60) this.shovePair(v, o, v);
      this.events.length = ev; this.noises.length = no;
      readOwn(v, own.b);
    }
    inp.hullDrive = hull;
    this.vehHeld(p, inp);
    if (v.kind !== 'drone') this.seatRider(p, v);
    const e = own.hist.length >= HIST ? own.hist.shift() : own.pool.pop() || { seq: 0, b: new Float64Array(d.size) };
    e.seq = seq; e.b.set(own.b);
    own.hist.push(e);
  };

  // The host's state is in the match (netApply); it has run this guest's commands up to ack. What the prediction
  // had then is compared with it, and the difference put on everything predicted since.
  // The host steps machines on its own clock, not per command, so a few hundredths of a second of way along the
  // path are no error: small differences are only leaned on.
  const NOW = new Set(['recoil', 'heat', 'overheat', 'smokeCd', 'spool', 'soak']);
  const E = new Float64Array(64), rot = [0, 0, 0];
  P.vehReconcile = function (p, ack) {
    const w = world(this);
    this.dropOwn(w);
    const v = p.alive && p.veh >= 0 && this.vehicles ? this.vehicles[p.veh] : null;
    if (!v || !v.alive || v.driver !== p.id) return;
    if (!w.own) { takeOwn(this, w, p, v); return; }
    const own = w.own, d = OWN[v.kind], hist = own.hist, h = readOwn(v, own.h), b = own.b;
    while (hist.length && hist[0].seq < ack) own.pool.push(hist.shift());
    const past = hist.length ? hist[0] : null;
    if (past && past.seq === ack) {
      const q = past.b, sp = Math.sqrt(h[3] * h[3] + h[4] * h[4] + h[5] * h[5]);
      for (let i = 0; i < d.ah; i++) E[i] = i >= d.aa && i < d.as ? wrap(h[i] - q[i]) : h[i] - q[i];
      const far = Math.sqrt(E[0] * E[0] + E[1] * E[1] + E[2] * E[2]);
      let turn = 0;
      for (let i = d.aa; i < d.as; i++) turn = Math.max(turn, Math.abs(E[i]));
      let flip = false;
      if (d.frame) {
        // A jet's heading and bank follow from its frame.
        flip = frameGap(q, h, d.fr, rot) <= 0;
        turn = flip ? Math.PI : Math.sqrt(rot[0] * rot[0] + rot[1] * rot[1] + rot[2] * rot[2]);
      }
      const snap = far > 600 + 0.5 * sp;
      const g = snap ? 1 : far < 12 + 0.12 * sp && turn < 0.15 ? 0.12 : 0.5;
      for (let i = 0; i < d.ah; i++) {
        // What the wire rounds off is no difference.
        const c = Math.abs(E[i]) <= 0.0051 ? 0 : E[i] * g;
        if (!c) continue;
        const ang = i >= d.aa && i < d.as;
        const put = (x) => { x[i] = ang ? wrap(x[i] + c) : d.floor[i] ? Math.max(0, x[i] + c) : x[i] + c; };
        put(b);
        for (const e of hist) put(e.b);
        if (i < 3 || i >= d.aa) own.off[i] = snap ? 0 : ang ? wrap(own.off[i] - c) : own.off[i] - c;
      }
      if (snap) own.rot[0] = own.rot[1] = own.rot[2] = 0;
      if (d.frame) {
        if (flip) { for (let n = d.fr; n < d.size; n++) b[n] = h[n]; for (const e of hist) for (let n = d.fr; n < d.size; n++) e.b[n] = h[n]; own.rot[0] = own.rot[1] = own.rot[2] = 0; }
        else if (turn > 0.002) {
          for (let n = 0; n < 3; n++) { rot[n] *= g; if (!snap) own.rot[n] -= rot[n]; }
          turnFrame(b, d.fr, rot);
          for (const e of hist) turnFrame(e.b, d.fr, rot);
        }
      }
      // Clocks and gauges: a small slip is taken over at once, a big one only when a second report agrees (a press
      // that fell a step apart on the two sides puts itself right). Switches wait for a third.
      for (let i = d.ah; i < d.fr; i++) {
        const c = h[i] - q[i], sw = i >= d.af;
        if (Math.abs(c) <= (sw ? 0 : 0.0051)) { own.miss[i] = 0; continue; }
        if (sw ? ++own.miss[i] < 3 : Math.abs(c) > 0.25 && !NOW.has(d.keys[i]) && ++own.miss[i] < 2) continue;
        own.miss[i] = 0;
        const put = (x) => { x[i] = sw ? h[i] : d.floor[i] ? Math.max(0, x[i] + c) : x[i] + c; };
        put(b);
        for (const e of hist) put(e.b);
      }
    } else if (!past) {
      // Nothing left to compare with (a long stall): the host's word as it is.
      b.set(h);
      own.off.fill(0); own.rot[0] = own.rot[1] = own.rot[2] = 0;
    }
    // (Otherwise the host's state is from before this guest sat down.)
    writeOwn(v, b);
  };

  P.poseOwn = function (own, v, dt) {
    const d = OWN[v.kind], off = own.off, f = Math.exp(-SETTLE * dt);
    writeOwn(v, own.b);
    for (let i = 0; i < d.ah; i++) {
      if (!off[i]) continue;
      off[i] = Math.abs(off[i]) < 1e-4 ? 0 : off[i] * f;
      const k = d.keys[i];
      v[k] = i >= d.aa && i < d.as ? wrap(v[k] + off[i]) : v[k] + off[i];
      if (d.floor[i] && v[k] < 0) v[k] = 0;
    }
    if (v.z < 0) v.z = 0;
    if (d.frame) {
      const r = own.rot;
      r[0] *= f; r[1] *= f; r[2] *= f;
      own.h.set(own.b);
      turnFrame(own.h, d.fr, r);
      putFrame(v, own.h, d.fr);
      v.yaw = Math.atan2(v.f[1], v.f[0]); v.roll = Math.atan2(-v.r[2], v.u[2]);
    }
  };
})(globalThis.RH = globalThis.RH || {});
