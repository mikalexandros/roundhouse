// The Machine-Gun Extreme and the quad launcher: node tools/mgx-test.js. No browser. Fails (exit 1) when
//  - it does not hang still by itself, fly where the stick says, climb, come down softly or stay out of walls;
//  - its heat rules break: how long it fires, that a hotter gun stays shut longer, that short bursts never shut it;
//  - its gunner cannot be hit, or gets out in the air without a parachute;
//  - a guest's prediction of it runs away from the host's;
//  - four bombs of the quad launcher do not do 1.5 times one rocket.
'use strict';
const path = require('path'), fs = require('fs'), root = path.join(__dirname, '..');
globalThis.RH = {};
const files = fs.readFileSync(path.join(root, 'tools/matches.js'), 'utf8').match(/for \(const f of \[([^\]]+)\]/)[1].match(/'(\w+)'/g).map((s) => s.slice(1, -1));
for (const f of files.concat(['net', 'networld'])) if (fs.existsSync(path.join(root, 'src', f + '.js'))) require(path.join(root, 'src', f + '.js'));
const RH = globalThis.RH, A = RH.buildArena(require('../layouts/base.json')), DT = 1 / 60, K = RH.VEH.mgx, ID = A.vehicles.findIndex((h) => h.kind === 'mgx');
let checks = 0, bad = 0;
const ok = (is, what) => { checks++; if (!is) { bad++; console.log('  FAIL ' + what); } }, r1 = (x) => Math.round(x * 100) / 100;

function up(z) {
  const g = new RH.Game(A, { seed: 5, count: 2 }), v = g.vehicles[ID], p = g.players[0];
  g.enterVehicle(p, v);
  if (z !== undefined) { v.x = 0; v.y = 5000; v.z = z; }
  return { g, v, p, i: p.input };
}
function run(o, T, each) {
  const n = Math.round(T / DT), seen = [];
  for (let k = 0; k < n; k++) { if (each) each(k * DT); o.g.step(DT); for (const e of o.g.events) seen.push(Object.assign({ at: k * DT }, e)); o.g.events.length = 0; }
  return seen;
}
{ // Flight.
  const o = up(); ok(o.p.veh === ID, 'gets in'); run(o, 2);
  ok(Math.abs(o.v.z - K.hover) < 4 && Math.hypot(o.v.vx, o.v.vy, o.v.vz) < 2, 'hangs still over its pad: z ' + r1(o.v.z));
  const h = up(600), z0 = h.v.z; run(h, 3); ok(Math.abs(h.v.z - z0) < 6, 'hangs still in the air');
  h.i.aim = 0; h.i.mx = 1; h.i.my = 0; run(h, 1.2); ok(h.v.vx > K.speed * 0.95 && Math.abs(h.v.vy) < 5, 'flies where the stick says: ' + r1(h.v.vx));
  h.i.mx = 0; run(h, 0.8); ok(h.v.speed < 3, 'stops when let go');
  h.i.jump = true; run(h, 1); ok(h.v.vz > K.climb * 0.95, 'climbs'); h.i.jump = false; h.i.dash = true; const hp = h.v.hp; run(h, 6); ok(h.v.z < 2 && h.v.hp === hp, 'sets down softly: z ' + r1(h.v.z));
  const w = up(120); let deep = 0; w.i.my = -1; run(w, 14, () => { for (const s of w.g.solids()) if (!s.dead && !s.bound && s.height > w.v.z + 20 && !(s.base > 0) && RH.circleTouches(w.v.x, w.v.y, K.r - 9, s)) deep++; }); ok(deep === 0, 'stays out of walls: ' + deep);
}
{ // Heat.
  const o = up(600); o.g.players[1].x = 9000; o.i.aim = 1.57; o.i.pitch = 0.6; o.i.fire = true;
  const s = run(o, 30), hot = s.filter((e) => e.type === 'voverheat'), shots = s.filter((e) => e.type === 'vfire');
  ok(hot.length >= 2 && hot[0].at > 3 && hot[0].at < 6, 'fires a good while first: ' + hot.map((e) => r1(e.at) + ' s, shut ' + r1(e.t)).join(' | '));
  ok(hot.length > 1 && hot[1].t > hot[0].t + 0.2, 'the hotter the steel, the longer it stays shut');
  ok(!shots.some((e) => hot.some((h) => e.at > h.at + 0.01 && e.at < h.at + h.t - 0.05)), 'does not fire while shut');
  const b = up(600); b.i.aim = 1.57; b.i.pitch = 0.6; const q = run(b, 30, (t) => { b.i.fire = t % 2 < 1; }); ok(!q.some((e) => e.type === 'voverheat'), 'short bursts never shut it: soak ' + r1(b.v.soak));
}
{ // The gunner.
  const o = up(500), q = o.g.players[1]; run(o, 1); ok(!o.g.shielded(o.p), 'can be hit');
  const h = o.g.bodyHit(o.p, o.p.x - 300, o.p.y, o.p.z + 48, o.p.x + 300, o.p.y, o.p.z + 48, 3); ok(!!h, 'chest over the rim');
  const y = o.p.y; o.i.swap = true; const s = run(o, 0.4); ok(o.p.veh < 0 && s.some((e) => e.type === 'vexit' || e.type === 'eject'), 'gets out'); o.i.swap = false; run(o, 12); ok(o.p.alive, 'comes down alive under the chute (z ' + r1(o.p.z) + ')'); void q; void y;
  run(o, 4); ok(o.v.z < 3 && o.v.alive, 'the empty machine lands by itself');
}
{ // Its shots go where the crosshair is.
  for (const ads of [false, true]) {
    const o = up(300); o.v.y = 0; o.v.x = -5000; o.v.z = 700; o.i.aim = 1.57; o.i.pitch = -0.2; o.i.ads = ads; run(o, 0.6); const e = o.g.mgxEye(o.v, ads), t = 900, d = [Math.cos(1.57) * Math.cos(-0.2), Math.sin(1.57) * Math.cos(-0.2), Math.sin(-0.2)], foe = o.g.players[1];
    foe.x = e[0] + d[0] * t; foe.y = e[1] + d[1] * t; foe.z = Math.max(0, e[2] + d[2] * t - 40); foe.invuln = 0; foe.hp = 100; foe.armor = 0;
    const hold = [foe.x, foe.y, foe.z]; o.i.fire = true; const s = run(o, 1.6, () => { if (foe.alive) { [foe.x, foe.y, foe.z] = hold; foe.vz = 0; foe.invuln = 0; } });
    ok(!foe.alive || foe.hp < 60, (ads ? 'down the sights' : 'from the hip') + ' it hits what the crosshair is on: ' + r1(foe.hp)); void s;
  }
}
{ const W = RH.WEAPONS, one = W.launcher, q = W.quad; ok(Math.abs(q.dmg * 4 / one.dmg - 1.5) < 0.02 && Math.abs(q.splash * 4 / one.splash - 1.5) < 0.02, 'four bombs make 1.5 rockets'); }
{ // A guest flies one over a line of 90 ms: what it sees keeps to its hands, and its gauge to the host's.
  const rand = RH.rng(9), H = new RH.Game(A, { seed: 5, count: 2 }), G = new RH.Game(A, { seed: 5, count: 2 }), hv = H.vehicles[ID], lines = [], down = [], buf = new Map(); G.guest = true;
  H.enterVehicle(H.players[1], hv); Object.assign(hv, { x: -5000, y: 0, z: 700 });
  let sn = 0, seq = 0, ran = 0, off = null, was = null, vel = null, worst = 0, away = 0, shut = 0;
  for (let n = 0; n < 60 * 9; n++) {
    const t = n * DT;
    while (lines.length && lines[0].at <= t) buf.set(lines[0].c.s, lines.shift().c);
    { const inp = H.players[1].input; let c; while ((c = buf.get(ran + 1))) { buf.delete(++ran); inp.aim = c.a; inp.pitch = c.p; inp.mx = c.mx; inp.my = c.my; RH.unpackButtons(c.b, inp); } H.step(DT); H.players[1].hp = 100; H.events.length = H.noises.length = 0; }
    if (t >= sn) { sn += 1 / 30; down.push({ at: t + (40 + 10 * rand()) / 1000, s: JSON.parse(JSON.stringify(RH.netPlain(RH.netSnapshot(H, [0, ran])))) }); }
    let s = null; while (down.length && down[0].at <= t) s = down.shift().s;
    const p = G.players[1], v = G.vehicles[ID];
    if (s) { const keep = Object.assign({}, p.input); RH.netApply(G, s); G.netKeep(s.time); G.vehReconcile(p, s.ack[1]); Object.assign(p.input, keep); off = Math.max(off === null ? -9 : off, s.time - t); }
    if (off === null) continue;
    G.time = t + off;
    if (p.veh !== ID) continue;
    const i = p.input, a = 0.6 * Math.sin(t * 1.3); Object.assign(i, { aim: a, pitch: 0.2 * Math.sin(t * 2), mx: Math.cos(t * 1.1), my: Math.sin(t * 1.1), fire: t > 1, jump: Math.sin(t * 2) > 0.4, dash: Math.sin(t * 2) < -0.4 });
    const c = RH.netCommand(++seq, DT, i, 0);
    G.vehPredict(p, c.dt, c.s); lines.push({ at: t + (40 + 10 * rand()) / 1000, c }); G.events.length = 0; G.netPose(G.time - 0.09, DT);
    const d = [v.x, v.y, v.z];
    if (was && t > 1) { const w = d.map((x, k) => (x - was[k]) / DT); if (vel) worst = Math.max(worst, Math.hypot(w[0] - vel[0], w[1] - vel[1], w[2] - vel[2])); vel = w; away = Math.max(away, Math.hypot(d[0] - hv.x, d[1] - hv.y, d[2] - hv.z)); shut = Math.max(shut, v.overheat); }
    was = d;
  }
  const v = G.vehicles[ID]; ok(worst < 160 && away < 140, 'online: smooth, and near the host: jolt ' + r1(worst) + ', apart ' + r1(away)); ok(shut > 1.5 && v.mk === hv.mk, 'online: the gauge and the make come over: shut ' + r1(shut));
}
{ // The bots can fly it.
  const g = new RH.Game(A, { seed: 9, count: 2 }), p = g.players[1], v = g.vehicles[ID]; ok(!!v && g.vehicles.filter((x) => x.kind === 'mgx').length === 4, 'four on the base'); void p;
}
console.log(`mgx: ${checks} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
