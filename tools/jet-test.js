// How the jets fly: node tools/jet-test.js [-v]. No browser. Fails (exit 1) when
//  - the nose does not go where the pilot points, takes its time about it, overshoots, or wobbles once there;
//  - the wings turn over for a small correction, or swing to and fro in a steady turn;
//  - a dive cannot be pulled out of, a take-off or a landing at the runway goes wrong, or the sky's edge is crossed;
//  - an online guest's own jet is drawn in jerks, the Red Comet's burst included.
'use strict';
const path = require('path'), fs = require('fs'), root = path.join(__dirname, '..');
globalThis.RH = {};
const files = fs.readFileSync(path.join(root, 'tools/matches.js'), 'utf8').match(/for \(const f of \[([^\]]+)\]/)[1].match(/'(\w+)'/g).map((s) => s.slice(1, -1));
for (const f of files.concat(['net', 'networld'])) if (fs.existsSync(path.join(root, 'src', f + '.js'))) require(path.join(root, 'src', f + '.js'));
const RH = globalThis.RH, A = RH.buildArena(require('../layouts/base.json')), DEG = 180 / Math.PI, DT = 1 / 60;
let checks = 0, bad = 0;
const ok = (is, what) => { checks++; if (!is) { bad++; console.log('  FAIL ' + what); } };
const JETS = [['camo', 0], ['comet', 12]];

// The match with player 0 in machine id, in the air as asked.
function up(id, o) {
  const g = new RH.Game(A, { seed: 5, count: 2 }), v = g.vehicles[id], p = g.players[0];
  g.enterVehicle(p, v);
  if (o) { Object.assign(v, { ground: false, gear: 0, x: -3000, y: 5200, z: 2500, speed: 2300, throttle: 1, f: [1, 0, 0], u: [0, 0, 1], rollRate: 0, pitchRate: 0, yawRate: 0 }, o); RH.vehFrame(v); }
  return { g, v, p, inp: p.input };
}
// The stick: fwd the throttle hand, side the roll. (Movement is given in the world, turned by where one looks.)
function hold(inp, aim, pitch, fwd, side) {
  inp.aim = RH.wrapAngle(aim); inp.pitch = pitch;
  inp.mx = Math.cos(aim) * fwd - Math.sin(aim) * side; inp.my = Math.sin(aim) * fwd + Math.cos(aim) * side;
}
const dirOf = (a, q) => [Math.cos(a) * Math.cos(q), Math.sin(a) * Math.cos(q), Math.sin(q)];
const angle = (a, b) => Math.acos(RH.clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) * DEG;

// Flown on the spot (only the attitude matters here): aim(t) in degrees. What came of it.
function point(id, aim, T, start) {
  const { g, v, p, inp } = up(id, start || {}), r = { settle: 0, over: 0, rolled: 0, turns: 0, end: 0, wob: 0 };
  let sign = 0, there = false, lo = 9, hi = -9;
  for (let i = 0; i < T * 60; i++) {
    const t = i * DT, [a, q] = aim(t).map((x) => x / DEG);
    v.x = -3000; v.y = 0; v.z = 9000;
    hold(inp, a, q, 0, 0);
    g.stepJet(v, inp, p, DT);
    g.events.length = g.noises.length = 0;
    const e = angle(dirOf(a, q), v.f), s = Math.abs(v.rollRate) > 0.12 ? Math.sign(v.rollRate) : 0;
    if (e > 1.5) r.settle = t;
    if (e < 0.5) there = true;
    if (there) r.over = Math.max(r.over, e);
    if (s && s !== sign) { if (sign) r.turns++; sign = s; }
    r.rolled += Math.abs(v.rollRate) * DT * DEG;
    if (t > T - 1) { r.end = Math.max(r.end, e); lo = Math.min(lo, v.roll); hi = Math.max(hi, v.roll); }
  }
  r.wob = (hi - lo) * DEG;
  return r;
}

for (const [name, id] of JETS) {
  // [to the side, up, most seconds to get there, most degrees rolled on the way (out and back)]
  for (const [a, q, sec, roll] of [[2, 0, 0.3, 40], [5, 0, 0.35, 70], [-5, 0, 0.35, 70], [10, 0, 0.5, 110], [-30, 0, 0.9, 190], [90, 0, 1.6, 230], [179, 0, 2.8, 260], [-120, 20, 2.1, 260], [0, 10, 0.4, 5], [0, 45, 1, 5], [0, 80, 1.5, 20], [0, -5, 0.3, 5], [0, -15, 0.5, 5], [0, -26, 0.8, 5], [0, -40, 1.1, 5], [0, -70, 1.7, 20], [10, -10, 0.6, 130], [4, -20, 0.6, 90], [40, -30, 1.3, 320]]) {
    const r = point(id, () => [a, q], 5), what = `${name}: ${a} to the side, ${q} up`;
    ok(r.settle < sec, `${what}: takes ${r.settle.toFixed(2)} s`);
    ok(r.over < 1, `${what}: overshoots by ${r.over.toFixed(1)}`);
    ok(r.rolled < roll, `${what}: rolls through ${r.rolled.toFixed(0)}`);
    ok(r.end < 0.3 && r.wob < 1, `${what}: not steady at the end (${r.end.toFixed(2)} off, ${r.wob.toFixed(1)} of bank)`);
  }
  for (const rate of [8, 25, -40]) {
    const r = point(id, (t) => [rate * t, 0], 6);
    ok(r.turns < 2, `${name}: wings swing ${r.turns} times in a steady ${rate} a second turn`);
    ok(r.end < 8 && r.wob < 2, `${name}: a steady ${rate} a second turn: ${r.end.toFixed(1)} behind, ${r.wob.toFixed(1)} of wobble`);
  }
  // Upside down, hands off: back upright.
  const r = point(id, () => [0, 0], 4, { u: [0, 0.05, -1] });
  ok(r.end < 0.3 && r.wob < 1 && r.rolled > 90, `${name}: does not right itself from upside down`);
  // Roll by hand, all the way round, with the nose held where it is pointed.
  {
    const { g, v, p, inp } = up(id, {}); let went = 0, worst = 0;
    for (let i = 0; i < 180; i++) { v.x = -3000; v.y = 0; v.z = 2500; hold(inp, 0, 0, 0, 1); g.stepJet(v, inp, p, DT); g.events.length = 0; went += v.rollRate * DT * DEG; worst = Math.max(worst, angle([1, 0, 0], v.f)); }
    ok(went > 450, `${name}: rolls only ${went.toFixed(0)} in 3 s by hand`); ok(worst < 1.5, `${name}: the nose wanders ${worst.toFixed(1)} in a roll`);
  }

  // Dives at the ground, eyes kept on it: always pulled out of.
  for (const q of [-10, -30, -60, -85]) for (const z of [500, 1500, 3500]) for (const speed of [1400, 2300, 3000]) {
    const { g, v, inp } = up(id, { x: -8000, z, speed }); let low = 1e9;
    for (let i = 0; i < 60 * 6 && v.alive && !v.ground; i++) { hold(inp, 0, q / DEG, 1, 0); g.step(DT); g.events.length = g.noises.length = 0; low = Math.min(low, v.z); }
    ok(v.alive, `${name}: dive of ${-q} from ${z} at ${speed} ends in the ground`);
  }
  // Off the runway from standing, only the throttle held; then up.
  {
    const { g, v, inp } = up(id, null), a = v.yaw; let t = 0;
    for (; t < 12 && v.alive && v.ground; t += DT) { hold(inp, a, 0, 1, 0); g.step(DT); g.events.length = g.noises.length = 0; }
    ok(v.alive && !v.ground, `${name}: does not take off`); ok(t < 5, `${name}: take-off takes ${t.toFixed(1)} s`);
    for (let i = 0; i < 60; i++) { hold(inp, a, 0, 1, 0); g.step(DT); g.events.length = 0; }
    ok(v.alive && v.z > 80, `${name}: skims the ground after take-off (${v.z.toFixed(0)})`);
    for (let i = 0; i < 180; i++) { hold(inp, a, 0.3, 1, 0); g.step(DT); g.events.length = 0; }
    ok(v.alive && v.z > 600, `${name}: does not climb away (${v.z.toFixed(0)})`);
  }
  // Throttle back, aim at the ground: down on the wheels, and to a stop.
  {
    const { g, v, inp } = up(id, { x: 6500, y: -3075, z: 700, speed: 2000, f: [-1, 0, 0] }); let t = 0;
    for (; t < 40 && v.alive && !(v.ground && v.speed < 50); t += DT) { hold(inp, Math.PI, -0.12, v.ground || v.throttle > 0.35 ? -1 : 0, 0); g.step(DT); g.events.length = g.noises.length = 0; }
    ok(v.alive && v.ground && v.speed < 50, `${name}: no landing (alive ${v.alive}, ground ${v.ground}, z ${v.z.toFixed(0)}, speed ${v.speed.toFixed(0)}, after ${t.toFixed(0)} s)`);
  }
  // Straight out of the area, never touching anything: turned round before the edge, whichever way.
  for (const a of [0, 1.1, Math.PI, -Math.PI / 2]) {
    const { g, v, inp } = up(id, { x: 0, y: 0, z: 3000, f: [Math.cos(a), Math.sin(a), 0] }), b = g.airBox; let edge = 0;
    for (let i = 0; i < 60 * 25 && v.alive; i++) { hold(inp, a, 0, 1, 0); g.step(DT); g.events.length = g.noises.length = 0; if (Math.abs(v.x) >= b.hw || Math.abs(v.y) >= b.hh) edge++; }
    ok(v.alive && edge === 0, `${name}: flying ${(a * DEG).toFixed(0)} runs into the edge of the sky`);
  }
}

// ---- online ----
// A host and a guest with a line between them (ms there and back, and how much that varies), the guest flying.
// How even its own jet moves on its screen: the change of its speed and of its turn rate from frame to frame.
const at = (a, k) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * k)];
function online(id, how, hostHz, guestHz, ping, vary) {
  const rand = RH.rng(9), H = new RH.Game(A, { seed: 5, count: 2 }), G = new RH.Game(A, { seed: 5, count: 2 });
  G.guest = true;
  const hv = H.vehicles[id];
  H.enterVehicle(H.players[1], hv);
  Object.assign(hv, { ground: false, gear: 0, x: -9000, y: 5200, z: 1500, speed: 2300, throttle: 1, f: [1, 0, 0], u: [0, 0, 1] });
  RH.vehFrame(hv);
  const lines = [], down = [], buf = new Map(), jolt = [], jerk = [], turn = [];
  let hn = 0, gn = 0, sn = 0, seq = 0, ran = 0, bits = 0, off = null, was = null, vel = null, f1 = null, w1 = null, lit = false;
  const steer = (t, inp) => {
    if (how === 'turn') hold(inp, 0.5 * t, 0.1, 0.4, 0);
    else if (how === 'weave') hold(inp, 0.7 * Math.sin(1.7 * t), 0.15 * Math.sin(2.3 * t), 0.4, 0);
    else hold(inp, 0.03 * Math.sin(t), 0.03, 0.4, 0);
    inp.reload = how === 'burst' && t > 1.5 && t < 1.7;
  };
  while (Math.min(hn, gn) < 5) {
    const t = Math.min(hn, gn);
    if (hn <= gn) {
      const dt = (0.8 + 0.4 * rand()) / hostHz;
      hn += dt;
      while (lines.length && lines[0].at <= t) buf.set(lines[0].c.s, lines.shift().c);
      const p = H.players[1], inp = p.input;
      let c, taps = 0;
      while ((c = buf.get(ran + 1))) { buf.delete(++ran); taps |= c.b & ~bits; bits = c.b; inp.aim = c.a; inp.pitch = c.p; inp.mx = c.mx; inp.my = c.my; RH.unpackButtons(c.b, inp); }
      if (taps) { RH.unpackButtons(bits | taps, inp); p.vehReloadHeld = false; }
      const n = Math.max(1, Math.ceil(dt * 60 - 0.05));
      for (let i = 0; i < n; i++) H.step(dt / n);
      H.events.length = H.noises.length = 0;
      if (t >= sn) { sn += 1 / 30; down.push({ at: t + (ping / 2 + vary * rand()) / 1000, s: JSON.parse(JSON.stringify(RH.netPlain(RH.netSnapshot(H, [0, ran])))) }); }
      continue;
    }
    const dt = 1 / guestHz, p = G.players[1], v = G.vehicles[id];
    gn += dt;
    let s = null;
    while (down.length && down[0].at <= t) s = down.shift().s;
    if (s) {
      const keep = Object.assign({}, p.input);
      RH.netApply(G, s); G.netKeep(s.time); G.vehReconcile(p, s.ack[1]);
      Object.assign(p.input, keep);
      off = Math.max(off === null ? -9 : off, s.time - t);
    }
    if (off === null) continue;
    G.time = t + off;
    steer(t, p.input);
    const c = RH.netCommand(++seq, dt, p.input, 0);
    lines.push({ at: Math.max(lines.length ? lines[lines.length - 1].at : 0, t + (ping / 2 + vary * rand()) / 1000), c });
    G.vehPredict(p, c.dt, c.s);
    G.events.length = 0;
    G.netPose(G.time - 0.09, dt);
    if (p.veh !== id || !v.alive) return null;
    lit = lit || v.boomT > 0;
    const now = [v.x, v.y, v.z], f = v.f.slice();
    if (was) {
      const q = now.map((x, i) => (x - was[i]) / dt), w = f.map((x, i) => (x - f1[i]) / dt);
      if (vel && t > 1.2) { jolt.push(Math.hypot(q[0] - vel[0], q[1] - vel[1], q[2] - vel[2]) / 40); jerk.push(Math.hypot(w[0] - w1[0], w[1] - w1[1], w[2] - w1[2]) * DEG); turn.push(Math.hypot(...w) * DEG); }
      vel = q; w1 = w;
    }
    was = now; f1 = f;
  }
  return { jolt50: at(jolt, 0.5), jolt95: at(jolt, 0.95), jerk50: at(jerk, 0.5), jerk95: at(jerk, 0.95), lit };
}
const show = process.argv.includes('-v');
for (const [name, id] of JETS) for (const how of ['turn', 'weave', 'level'].concat(id === 12 ? ['burst'] : [])) for (const [h, g, ping, vary] of [[60, 60, 60, 12], [30, 60, 60, 12], [60, 144, 60, 12], [60, 60, 160, 30], [18, 60, 120, 40]]) {
  const r = online(id, how, h, g, ping, vary), what = `${name} online, ${how}, host ${h} guest ${g} frames, ${ping} ms`;
  ok(r, `${what}: the jet was lost`);
  if (!r) continue;
  if (show) console.log(`${what}: speed ${r.jolt50.toFixed(2)} / ${r.jolt95.toFixed(1)} m/s, turning ${r.jerk50.toFixed(2)} / ${r.jerk95.toFixed(1)} a second`);
  if (how === 'burst') ok(r.lit, `${what}: the burst never lit`);
  ok(r.jolt95 < 4, `${what}: jolts of ${r.jolt95.toFixed(1)} m/s`);
  ok(r.jerk95 < 12, `${what}: turns in jerks of ${r.jerk95.toFixed(1)} a second`);
}
console.log(`${checks} checks, ${bad} bad`);
process.exit(bad ? 1 : 0);
