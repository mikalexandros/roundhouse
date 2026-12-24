// node tools/aim-test.js: the aim (src/aim.js), what shots meet (src/fits.js), and what a guest's shot carries.
'use strict';
const path = require('path');
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme', 'net']) require(`../src/${f}.js`);
const RH = globalThis.RH, W = RH.WEAPONS, DT = 1 / 60, { mark } = require('./fit.js');
let n = 0, bad = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log('  FAIL ' + what); } };
const near = (a, b, e, what) => ok(Math.abs(a - b) <= e, `${what}: ${a} is not ${b}`);
const deg = Math.PI / 180;

// An empty floor with walls where asked: [x, y, w, h, height].
const layout = JSON.parse(JSON.stringify(require('../layouts/roundhouse.json')));
const arenas = {};
for (const m of ['roundhouse', 'beach', 'base', 'cinema', 'plumb', 'nimbus']) arenas[m] = RH.buildArena(require(`../layouts/${m}.json`));
function open(count, walls = []) {
  const A = Object.assign({}, arenas.roundhouse, { statics: walls.map(([x, y, w, h, z]) => RH.makeRect('wall', x, y, w, h, 0, { height: z || 200 })), crates: [], barrels: [], shots: [], turntable: null });
  const g = new RH.Game(A, { seed: 7, count });
  g.noHazards = true; g.deck = []; g.pickups.length = 0;
  g.players.forEach((p, i) => { p.x = i ? 0 : -700; p.y = i * 400; p.z = 0; p.vx = p.vy = p.vz = 0; p.invuln = 0; p.alive = true; });
  return g;
}
const give = (g, p, type) => { p.slots[0] = type === 'pistol' ? null : { type, ammo: 90, mag: W[type].mag || 90, v: 0 }; p.active = 0; p.weapon = p.slots[0]; p.cool = 0; p.reload = 0; p.switchAt = -9; };
// The line from p's eye to a point beside the chest of t: off units to the side.
function sights(g, p, t, off = 0, part = 'chest') {
  const o = g.aimOffset(t, part), d = RH.hypot(t.x - p.x, t.y - p.y), z = t.z + o[2] - RH.eyeZ(p);
  return [Math.atan2(t.y - p.y, t.x - p.x) + off / d, Math.atan2(z, d)];
}
const help = (g, p, type, a, q) => g.assist(p, W[type], a, q, p.x, p.y, RH.eyeZ(p));

{ // Who is helped, and how far.
  const g = open(2), [p, t] = g.players;
  t.y = 0; give(g, p, 'ar'); g.dt = DT; p.ads = 1;
  const wide = g.hitboxes(t).reduce((m, b) => Math.max(m, Math.abs(b.ay - t.y) + b.r, Math.abs(b.by - t.y) + b.r), 0);
  const at = (off) => { const [a, q] = sights(g, p, t, off); return help(g, p, 'ar', a, q); };
  for (const l of [0, 1, 2]) {
    p.assist = l;
    ok(l ? !!at(wide + 3) : !at(wide + 3), `assist ${l}: a near miss is ${l ? '' : 'not '}helped`);
    ok(!at(wide + 25), `assist ${l}: a wide shot is not`);
    if (l) ok(Math.abs(at(0).da) < 0.002 && Math.abs(at(0).dq) < 0.002, `assist ${l}: a shot on the body goes where it is aimed`);
  }
  p.assist = 1;
  for (const [k, v] of [['invuln', 1], ['bone', 1], ['alive', false]]) { const was = t[k]; t[k] = v; ok(!at(3), `nothing for a target with ${k}`); t[k] = was; }
  p.blind = 1; ok(!at(3), 'nothing while dazzled'); p.blind = 0;
  for (const type of ['launcher', 'knol']) { const [a, q] = sights(g, p, t, 3); ok(!help(g, p, type, a, q), `nothing for the ${type}`); }
  { const [a, q] = sights(g, p, t, 0, 'head'); ok(!help(g, p, 'ar', a, q).nohead, 'a shot at the head may hit it'); }
  { const [a, q] = sights(g, p, t, 0); ok(help(g, p, 'ar', a, q).nohead, 'a shot at the chest never counts for the head'); }
}

{ // Walls stop shots, a hair of a corner does not.
  for (const [depth, want] of [[1.5, true], [9, false]]) {
    const g = open(2), [p, t] = g.players;
    t.y = 0; g.dt = DT; p.ads = 1; p.assist = 1; give(g, p, 'ar');
    const top = g.hitboxes(t).reduce((m, b) => Math.max(m, b.ay + b.r, b.by + b.r), 0);
    // A wall half way with its edge so far over the line to the outermost bit of the body.
    const edge = top / 2 + depth, [a, q] = sights(g, p, t, top - 1);
    g.arena.statics = [RH.makeRect('wall', -350, edge - 200, 30, 400, 0, { height: 200 })];
    g._solids = null; g._bars = null;
    ok(!!help(g, p, 'ar', a, q) === want, `a wall ${depth} over the last of the body: ${want ? 'passes' : 'stops'}`);
  }
}

{ // A steady hand and every gun: on the body is a hit, standing or running.
  const FAST = ['pistol', 'smg', 'ar', 'revolver', 'burst', 'rifle', 'crossbow', 'mini'];
  for (const type of FAST) for (const v of [0, 210]) for (const d of [250, 600]) {
    // (The minigun is fired once the held sights have wound it up.)
    let hits = 0, shots = 0;
    for (let s = 0; s < 12; s++) {
      const g = open(2), [p, t] = g.players;
      g.rand = RH.rng ? RH.rng(s + 1) : g.rand;
      p.assist = 1; p.x = -d; p.y = 0; t.x = 0; t.y = -v * 0.45 + (s - 6) * 2; give(g, p, type);
      let hit = false; g.hurt = (q) => { if (q === t) hit = true; return false; };
      for (let i = 0; i < 90; i++) {
        // It really runs, and turns nowhere: a slow round has to meet it on its way.
        Object.assign(t.input, { aim: Math.PI / 2, my: v ? 1 : 0, mx: 0 });
        const [a, q] = sights(g, p, t);
        Object.assign(p.input, { aim: a, pitch: q - p.punchP, ads: true, fire: i === (type === 'mini' ? 45 : 25) });
        g.step(DT); g.events.length = 0;
      }
      shots++;
      if (hit) hits++;
    }
    ok(hits >= shots - (type === 'crossbow' ? 1 : 0), `${type} at ${d}, target at ${v}/s: ${hits} of ${shots} on the body hit`);
  }
}

{ // The stray of a person's gun: a circle, no wider than the crosshair says, smaller than a bot's.
  const g = open(1), p = g.players[0];
  for (const type of ['pistol', 'smg', 'ar', 'shotgun']) for (const ads of [0, 1]) {
    give(g, p, type); p.ads = ads; p.bloom = 0; p.vx = 150;
    p.assist = 0; const b = g.spreadOf(p); p.assist = 1; const h = g.spreadOf(p);
    ok(h < b, `${type} ads ${ads}: ${h.toFixed(4)} is less than ${b.toFixed(4)}`);
    let far = 0;
    for (let i = 0; i < 400; i++) {
      p.pistolMag = 12; if (p.weapon) p.weapon.mag = 20; p.punchP = p.punchY = 0; p.bloom = 0; p.aim = 0; p.pitch = 0; p.vx = 150; p.vy = 0; g.projectiles.length = 0; p.ads = ads;
      g.fire(p, type, W[type]);
      for (const s of g.projectiles) far = Math.max(far, Math.hypot(Math.atan2(s.vy, s.vx), Math.atan2(s.vz, Math.hypot(s.vx, s.vy))));
    }
    ok(far <= h * 1.02 + 0.03 * !!W[type].gravity, `${type} ads ${ads}: strays ${far.toFixed(4)}, shown ${h.toFixed(4)}`);
  }
}

{ // The click: early ones wait for the gun, and the shot leaves where the click was.
  const g = open(1), p = g.players[0];
  for (const [l, want] of [[0, false], [1, true]]) {
    p.assist = l; give(g, p, 'rifle'); p.cool = 0.22; p.fireHeld = false; p.fireBuf = 0; const s0 = p.shots;
    let shot = 0; const f = g.fire; g.fire = function () { shot++; return f.apply(this, arguments); };
    for (let i = 0; i < 25; i++) { p.input.fire = i === 0; g.step(DT); }
    delete g.fire;
    ok(!!shot === want, `assist ${l}: a click 0.22 s early ${want ? 'counts' : 'is lost'} (${s0})`);
  }
  p.assist = 1; give(g, p, 'pistol'); p.pistolMag = 12; p.punchP = 0.01; p.punchY = 0.02;
  Object.assign(p.input, { la: 0.05, lp: -0.03, guest: false }); ok(g.kick(p)[0] === 0.07 && Math.abs(g.kick(p)[1] + 0.02) < 1e-9, 'the click and the kick add up');
  p.input.guest = true; ok(g.kick(p)[0] === 0.05, "a guest's own kick is the one that counts");
}

{ // What everybody did a moment ago, between the moments kept.
  const g = open(2), t = g.players[1];
  g.past = [{ t: 1, s: [] }, { t: 1.1, s: [] }]; g.time = 1.1;
  const at = (x, aim, stride) => Object.assign({}, t, { x, aim, stride, alive: true });
  g.past[0].s[1] = at(0, 3.1, 0.95); g.past[1].s[1] = at(20, -3.1, 0.05);
  const o = g.ghost(t, 0.05);
  near(o.x, 10, 0.01, 'half way'); near(Math.abs(o.aim), Math.PI, 0.05, 'turning the short way'); near(Math.min(o.stride, 1 - o.stride), 0, 0.01, 'in mid stride');
  g.past[1].s[1] = at(500, 0, 0); ok(g.ghost(t, 0.05).x === 0, 'never between here and a leap');
}

{ // The shapes: made for these maps, and never outside the solid they are part of.
  const names = { roundhouse: 1, beach: 1, base: 1, cinema: 1, plumb: 1, nimbus: 1 };
  for (const m in names) {
    const A = arenas[m], F = RH.FITS[A.theme] || {}, keys = new Set(A.statics.map(RH.fitKey));
    ok(RH.FIT_MARKS[A.theme] === mark(A, m), `${m}: src/fits.js is out of date; run node tools/fit.js`);
    for (const k in F) ok(keys.has(k), `${m}: ${k} is not on the map`);
    for (const o of A.statics) for (const [lo, hi, q] of F[RH.fitKey(o)] || []) {
      ok(hi > lo && hi <= o.height + 1 && q.length >= 6 && q.every(Number.isFinite), `${m}: ${RH.fitKey(o)} ${lo}-${hi}`);
    }
    // Whatever stops a shot at all: the box round it does too.
    const g = new RH.Game(A, { seed: 3 }); g.noHazards = true;
    let more = 0, seen = 0, s = 5;
    const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
    const box = g.solids(), bars = g.barriers();
    for (let i = 0; i < 1500; i++) {
      const x = (rnd() - 0.5) * A.w * 0.9, y = (rnd() - 0.5) * A.h * 0.9, a = rnd() * RH.TAU, z = 20 + rnd() * 40;
      const L = [x, y, z, x + Math.cos(a) * 600, y + Math.sin(a) * 600, 20 + rnd() * 40], h = g.raycast3(...L);
      g.barriers = () => box; const b = g.raycast3(...L); g.barriers = () => bars;
      if (b) seen++;
      if (h && h.o && !b && !['palm', 'pile', 'post'].includes(h.o.kind)) more++;
      if (h && h.o) ok(!h.o.of, `${m}: what was hit is the solid itself, not a part`);
    }
    ok(more <= seen * 0.004, `${m}: ${more} of ${seen} lines stopped by a part but not by its box`);
  }
}

{ // An edge that forgives a shot does not forgive more than that.
  // A slow round sent ahead of somebody running into cover must not be sent through the cover.
  for (const type of ['crossbow', 'groen', 'stay']) for (const l of [1, 2]) {
    let grazed = 0, deep = 0;
    for (let y = 30; y < 70; y++) for (let off = -14; off <= 0; off++) {
      const g = open(2, [[-200, 229, 30, 400]]), [p, t] = g.players;
      p.y = 0; t.y = y; t.vy = 285; g.dt = DT; p.ads = 1; p.assist = l; give(g, p, type);
      const [a, q] = sights(g, p, t, off), h = help(g, p, type, a, q);
      if (!h || !h.skip) continue;
      grazed++;
      deep = Math.max(deep, Math.tan(a + h.da) * (h.da > 0 ? 485 : 515) - 29);
    }
    ok(grazed > 0 && deep < 4.5, `${type}, assist ${l}: ${deep.toFixed(1)} deep into a wall, ${grazed} grazed`);
  }
  // Only the middle pellet may pass.
  const g = open(1), p = g.players[0];
  p.assist = 1; g.assist = () => ({ da: 0, dq: 0, skip: new Set([1]), nohead: false });
  give(g, p, 'shotgun'); g.fire(p, 'shotgun', W.shotgun);
  ok(g.projectiles.filter((b) => b.skip).length === 1, 'one pellet of the cone may pass an edge');
}

{ // Two in line: a slow round goes to the one it was aimed at, whatever the one behind does.
  for (const type of ['crossbow', 'groen', 'stay']) {
    const g = open(3), [p, t, u] = g.players;
    let off = 0;
    p.x = -300; p.y = 0; t.x = 0; t.y = 0; u.x = 200; u.vy = 285; g.dt = DT; p.ads = 1; p.assist = 1; give(g, p, type);
    for (let y = -72; y <= 14; y += 2) for (const o of [-7, -3.5, 0, 3.5, 7]) { u.y = y; const [a, q] = sights(g, p, t, o), h = help(g, p, type, a, q); off = Math.max(off, h ? Math.abs(h.da) : 0); }
    ok(off < 0.002, `${type}: ${off.toFixed(3)} away from the near one`);
  }
}

{ // What is drawn solid stops a shot: dunes and boulders through the middle, and both points of the bob.
  const g = new RH.Game(arenas.beach, { seed: 3 });
  for (const o of arenas.beach.statics) if (o.kind === 'ridge' || o.kind === 'rock') for (let z = 8; z < Math.min(60, o.height - 4); z += 7) for (let i = 0; i < 8; i++) {
    const c = Math.cos(i * Math.PI / 4) * 400, s = Math.sin(i * Math.PI / 4) * 400;
    ok(!g.clear3(o.x - c, o.y - s, z, o.x + c, o.y + s, z), `${RH.fitKey(o)} is hollow at ${z}`);
  }
  const P = new RH.Game(arenas.plumb, { seed: 3 }), G = RH.gravity;
  for (const time of [5, 103.5, 153.5]) {
    P.time = time; P.gravSync();
    const o = P.bob, mid = o.base + G.BOB.half, split = !!P.gravState().split;
    for (const side of [1, -1]) {
      const long = 78 * G.bobPoint(mid, split, side), hit = (k) => { const z = mid + side * long * k, h = P.raycast3(o.x - 60, o.y, z, o.x + 60, o.y, z); return !!h && h.o === o; };
      ok(hit(0.1) && hit(0.5) && hit(0.95) && !hit(1.05), `the bob at ${time}, side ${side}`);
    }
  }
}

{ // Over the wire.
  const inp = { aim: 1.2, pitch: -0.3, mx: 0.5, my: -1, fire: true, thumb: true, la: 0.0123, lp: -9 }, c = RH.netCommand(5, DT, inp, 2.5), [d] = RH.unpackCommands(5, JSON.parse(JSON.stringify(RH.packCommands([c]))));
  for (const k of ['s', 'dt', 'a', 'p', 'mx', 'my', 'b', 'v', 'la', 'lp']) near(d[k], c[k], 1e-9, `command ${k}`);
  near(d.lp, -0.4, 1e-9, 'an offset has its limits');
  ok(RH.unpackButtons(d.b, {}).thumb && RH.unpackButtons(d.b, {}).fire, 'the buttons');
  ok(RH.unpackCommands(1, [1000, 1, 1, 0, 0, 1, 1, 'x', 0]).length === 0 && RH.unpackCommands(1, [1000, 1, 1]).length === 0, 'rubbish is not a command');
  ok(RH.unpackCommands(1, [1000, 1, 1, 0, 0, 1, 1, 1e9, -1e9])[0].la === 0.4, 'nor a way to shoot sideways');
  const full = Array.from({ length: 19 }, (_, i) => RH.netCommand(100000 + i, DT, Object.assign({}, inp, { aim: -3.14159, pitch: -1.23456, la: -0.12345, lp: -0.12345, mx: -0.707, my: -0.707, storm: true }), 1234.567));
  ok(JSON.stringify({ t: 'in', g: 99, e: 99, f: 100000, k: 99999, s: 100000, c: RH.packCommands(full) }).length < 1180, `a packet of them fits`);
}

console.log(`aim-test: ${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
