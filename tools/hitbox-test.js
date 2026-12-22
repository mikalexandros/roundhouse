// Hitbox checks: node tools/hitbox-test.js
// Fires rays at a posed player from many angles and in many poses. Exits non-zero on a failure.
'use strict';
const fs = require('fs');
const path = require('path');
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'sim']) require(`../src/${f}.js`);
const RH = globalThis.RH;

let fails = 0, checks = 0;
const failed = [];
function check(ok, what) {
  checks++;
  if (!ok) { fails++; if (failed.length < 25) failed.push(what); }
}

// 1. The capsule test against brute-force sampling along random segments.
{
  const rand = RH.rng(7);
  const r = (a, b) => a + (b - a) * rand();
  let worst = 0;
  for (let i = 0; i < 4000; i++) {
    const A = [r(-10, 10), r(-10, 10), r(-10, 10)], B = i % 7 === 0 ? A.slice() : [r(-10, 10), r(-10, 10), r(-10, 10)];
    const rad = r(1, 6);
    const P = [r(-30, 30), r(-30, 30), r(-30, 30)], Q = [r(-30, 30), r(-30, 30), r(-30, 30)];
    const D = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]];
    const t = RH.segCapsule(P[0], P[1], P[2], D[0], D[1], D[2], A[0], A[1], A[2], B[0], B[1], B[2], rad);
    let tb = -1;
    const N = 4000;
    for (let k = 0; k <= N; k++) {
      const u = k / N;
      if (RH.pointSegDist2(P[0] + D[0] * u, P[1] + D[1] * u, P[2] + D[2] * u, A[0], A[1], A[2], B[0], B[1], B[2]) <= rad * rad) { tb = u; break; }
    }
    const len = Math.hypot(D[0], D[1], D[2]);
    // Grazing hits can fall between samples: allow one sample step either way.
    const tol = 1.5 / N;
    if (tb < 0 && t >= 0) {
      // Analytic hit the sampler missed: must be a graze (entry point within a hair of the surface).
      const u = t;
      const d = Math.sqrt(RH.pointSegDist2(P[0] + D[0] * u, P[1] + D[1] * u, P[2] + D[2] * u, A[0], A[1], A[2], B[0], B[1], B[2]));
      check(Math.abs(d - rad) < 1e-6 && t > 0, `capsule ${i}: analytic hit ${t} that sampling never saw`);
    } else if (tb >= 0 && t < 0) check(false, `capsule ${i}: missed a hit at ${tb}`);
    else if (tb >= 0) { worst = Math.max(worst, Math.abs(t - tb) * len); check(Math.abs(t - tb) <= tol + 1e-9, `capsule ${i}: t ${t} vs ${tb}`); }
  }
  console.log(`capsule vs sampling: worst entry error ${worst.toFixed(4)} units`);
}

// 2. A posed player.
const layout = JSON.parse(fs.readFileSync(path.join(__dirname, '../layouts/roundhouse.json'), 'utf8'));
const game = new RH.Game(RH.buildArena(layout), { seed: 3 });
const p = game.players[1];
const holds = [{ weapon: null }, { weapon: { type: 'rifle', ammo: 5, mag: 5 } }, { weapon: { type: 'shotgun', ammo: 6, mag: 6 } }];
const poses = [];
for (const hold of holds) {
  poses.push(Object.assign({ name: `idle ${hold.weapon ? hold.weapon.type : 'pistol'}` }, hold));
  poses.push(Object.assign({ name: `aim down ${hold.weapon ? hold.weapon.type : 'pistol'}`, pitch: -0.6, ads: 1 }, hold));
  poses.push(Object.assign({ name: `aim up ${hold.weapon ? hold.weapon.type : 'pistol'}`, pitch: 0.7 }, hold));
}
for (let k = 0; k < 8; k++) poses.push({ name: `run phase ${k}`, vx: 285, walk: k * 13, stride: k / 8 });
for (let k = 0; k < 4; k++) poses.push({ name: `strafe phase ${k}`, vy: 285, walk: k * 26, stride: k / 4 });
poses.push({ name: 'jump rising', z: 40, vz: 200, ground: false });
poses.push({ name: 'falling', z: 60, vz: -300, ground: false, pitch: -0.3 });
poses.push({ name: 'dash', vx: 850, dashT: 0.1, walk: 30, stride: 0.3 });
poses.push({ name: 'reload', reload: 0.7, weapon: { type: 'smg', ammo: 50, mag: 0 } });

const base = { x: 100, y: -50, z: 0, vx: 0, vy: 0, vz: 0, aim: 0.4, pitch: 0, ads: 0, walk: 0, stride: 0, ground: true, alive: true, dashT: 0, reload: 0, recoil: 0, invuln: 0, weapon: null, slot: 'gun', blaster: false };
const FAR = 600;
const parts = {};
let maxReach = 0;

// Exact distance from a ray to the body surface by fine sampling (independent of segCapsule).
function rayClearance(boxes, x1, y1, z1, x2, y2, z2) {
  let best = Infinity;
  for (let k = 0; k <= 3000; k++) {
    const u = k / 3000, x = x1 + (x2 - x1) * u, y = y1 + (y2 - y1) * u, z = z1 + (z2 - z1) * u;
    for (const o of boxes) best = Math.min(best, Math.sqrt(RH.pointSegDist2(x, y, z, o.ax, o.ay, o.az, o.bx, o.by, o.bz)) - o.r);
  }
  return best;
}

for (const pose of poses) {
  Object.assign(p, base, pose);
  const boxes = game.hitboxes(p);
  const box = (n) => boxes.find((o) => o.part === n);
  const mid = (o) => [(o.ax + o.bx) / 2, (o.ay + o.by) / 2, (o.az + o.bz) / 2];
  // Shoot from all round, level and from above/below.
  for (let az = 0; az < 360; az += 15) {
    for (const el of [-0.35, 0, 0.35]) {
      const a = (az * Math.PI) / 180;
      const dir = [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)];
      const shoot = (target, label) => {
        const s = [target[0] - dir[0] * FAR, target[1] - dir[1] * FAR, target[2] - dir[2] * FAR];
        const e = [target[0] + dir[0] * FAR, target[1] + dir[1] * FAR, target[2] + dir[2] * FAR];
        const h = game.bodyHit(p, s[0], s[1], s[2], e[0], e[1], e[2], 0);
        if (h) parts[h.part] = (parts[h.part] || 0) + 1;
        return h;
      };
      // Head centre: the head, unless an arm is in the way or, from below a player looking
      // down, the neck under the chin.
      const head = box('head');
      const hh = shoot([head.ax, head.ay, head.az]);
      check(hh && (hh.part === 'head' || /arm/.test(hh.part) || (hh.part === 'neck' && el > 0)), `${pose.name} az${az} el${el}: head shot hit ${hh && hh.part}`);
      check(!hh || hh.head === (hh.part === 'head'), `${pose.name}: head flag mismatch`);
      // Thighs and shins (the hips can cover the top of a thigh, from above or when it is tucked up).
      for (const n of ['thighL', 'shinR']) {
        const hl = shoot(mid(box(n)));
        check(hl && (/thigh|shin|foot|arm/.test(hl.part) || (n === 'thighL' && hl.part === 'pelvis')), `${pose.name} az${az} el${el}: ${n} shot hit ${hl && hl.part}`);
      }
      // Chest centre: torso or an arm in front of it.
      const hc = shoot(mid(box('chest')));
      check(hc && /chest|belly|neck|arm|head|pelvis/.test(hc.part), `${pose.name} az${az} el${el}: chest shot hit ${hc && hc.part}`);
    }
  }
  // Just outside the silhouette: for many rays, a hit exactly when the ray comes within the surface.
  const rand = RH.rng(11);
  let near = 0;
  for (let k = 0; k < 160; k++) {
    const a = rand() * Math.PI * 2, el = (rand() - 0.5) * 0.8;
    const dir = [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)];
    const o = boxes[Math.floor(rand() * boxes.length)];
    const c = mid(o);
    // Aim past the part by a random sideways miss of up to 10 units.
    const side = [-dir[1], dir[0], 0], sl = Math.hypot(side[0], side[1]) || 1, up = [dir[1] * 0, 0, 1];
    const ms = (rand() * 2 - 1) * 10, mu = (rand() * 2 - 1) * 6;
    const t = [c[0] + side[0] / sl * ms + up[0] * mu, c[1] + side[1] / sl * ms + up[1] * mu, c[2] + mu];
    const s = [t[0] - dir[0] * 300, t[1] - dir[1] * 300, t[2] - dir[2] * 300], e = [t[0] + dir[0] * 300, t[1] + dir[1] * 300, t[2] + dir[2] * 300];
    const clear = rayClearance(boxes, s[0], s[1], s[2], e[0], e[1], e[2]);
    if (Math.abs(clear) < 0.15) continue; // grazing: either answer is fine
    const h = game.bodyHit(p, s[0], s[1], s[2], e[0], e[1], e[2], 0);
    if (clear > 0 && clear < 3) near++;
    check(!!h === clear < 0, `${pose.name}: ray ${k} clearance ${clear.toFixed(2)} but ${h ? 'hit ' + h.part : 'missed'}`);
  }
  // Fixed misses around the figure, in the body's own frame.
  const c = Math.cos(p.aim), s = Math.sin(p.aim);
  const W = (f, r, u) => [p.x + c * f - s * r, p.y + s * f + c * r, p.z + u];
  // Misses the body; with arms ok, a hit on an arm (which can stick out, like the model's elbow) is fine.
  const lineMiss = (from, to, what, arms) => {
    const h = game.bodyHit(p, from[0], from[1], from[2], to[0], to[1], to[2], 0);
    check(!h || (arms && /arm/.test(h.part)), `${pose.name}: ${what} should miss, hit ${h && h.part}`);
  };
  const top = Math.max(...boxes.map((o) => Math.max(o.az, o.bz) + o.r));
  // Leaning into a dash lowers the head a little; the soft-kneed stance and run crouch about 1-2 units.
  check(top > p.z + (pose.dashT ? 66 : 68) && top < p.z + 76, `${pose.name}: top of hitboxes at ${(top - p.z).toFixed(1)}`);
  lineMiss(W(-200, 0, top - p.z + 0.6), W(200, 0, top - p.z + 0.6), 'over the head');
  lineMiss(W(0, -200, top - p.z + 0.6), W(0, 200, top - p.z + 0.6), 'over the head sideways');
  // Broad phase: every part inside the reach cylinder, legs mid-stride included.
  for (const o of boxes) for (const [x, y] of [[o.ax, o.ay], [o.bx, o.by]]) maxReach = Math.max(maxReach, Math.hypot(x - p.x, y - p.y) + o.r);
  // Front to back past the shoulders: the body is about 0.55 m across at most.
  const wide = Math.max(...boxes.filter((o) => !/thigh|shin|foot/.test(o.part)).map((o) => Math.max(Math.abs(-s * (o.ax - p.x) + c * (o.ay - p.y)), Math.abs(-s * (o.bx - p.x) + c * (o.by - p.y))) + o.r));
  check(wide < 18, `${pose.name}: hitboxes reach ${wide.toFixed(1)} units sideways`);
  lineMiss(W(-200, -18.5, 55), W(200, -18.5, 55), 'past the left shoulder');
  lineMiss(W(-200, 18.5, 55), W(200, 18.5, 55), 'past the right shoulder');
  lineMiss(W(-200, -13, 55), W(200, -13, 55), 'just past the left of the chest', true);
  lineMiss(W(-200, 13, 55), W(200, 13, 55), 'just past the right of the chest', true);
  if (p.ground && !pose.vx && !pose.vy) {
    // Standing: the old cylinder (18 units) is gone; a shot 14 units off the belly misses.
    lineMiss(W(-200, -14, 44), W(200, -14, 44), 'beside the belly', true);
    lineMiss(W(-200, 14, 44), W(200, 14, 44), 'beside the belly (right)', true);
    lineMiss(W(-200, -12, 28), W(200, -12, 28), 'beside the left thigh');
    lineMiss(W(-200, 12, 28), W(200, 12, 28), 'beside the right thigh');
    lineMiss(W(-14, -200, 30), W(-14, 200, 30), 'behind the legs');
    lineMiss(W(16, -200, 30), W(16, 200, 30), 'in front of the legs');
  }
}

// 2b. Low stances: crouched (squatting or on one knee), lying flat (legs straight or one drawn
// up), crawling, and every step of getting down and back up. The hitboxes follow the body down.
{
  const low = [];
  for (let n = 0; n < 6; n++) {
    low.push({ name: `crouch n${n}`, stance: 1, low: 1, stanceN: n, top: [44, 58] });
    low.push({ name: `crouch walk n${n}`, stance: 1, low: 1, stanceN: n, vx: 140, stride: n / 6, top: [44, 60] });
    low.push({ name: `prone n${n}`, stance: 2, low: 2, stanceN: n, top: [14, 28], weapon: n % 2 ? { type: 'rifle', ammo: 5, mag: 5 } : null });
    low.push({ name: `crawl n${n}`, stance: 2, low: 2, stanceN: n, vx: 62, stride: n / 6, top: [14, 30] });
    for (let k = 1; k < 10; k++) {
      low.push({ name: `down n${n} ${k}`, stance: 2, low: 1 + k / 10, stanceN: n, top: [14, 62] });
      low.push({ name: `up n${n} ${k}`, stance: 1, low: 1 + k / 10, stanceN: n, top: [14, 62] });
    }
  }
  for (const pose of low) {
    Object.assign(p, base, { stance: 0, low: 0, stanceN: 0 }, pose);
    const boxes = game.hitboxes(p);
    const top = Math.max(...boxes.map((o) => Math.max(o.az, o.bz) + o.r));
    check(top > p.z + pose.top[0] && top < p.z + pose.top[1], `${pose.name}: top of hitboxes at ${(top - p.z).toFixed(1)}`);
    const bottom = Math.min(...boxes.map((o) => Math.min(o.az, o.bz) - o.r));
    check(bottom > p.z - 3.5, `${pose.name}: hitboxes ${(p.z - bottom).toFixed(1)} under the floor`);
    for (const o of boxes) for (const [x, y] of [[o.ax, o.ay], [o.bx, o.by]]) maxReach = Math.max(maxReach, Math.hypot(x - p.x, y - p.y) + o.r);
    // Over the head misses; the eye is inside the head.
    lineMiss2(pose, p, top - p.z + 0.6);
    const head = boxes[0], eye = RH.eyeOf(p);
    check(Math.abs(head.az - p.z - eye) < (p.low % 1 ? 30 : 4), `${pose.name}: eye ${eye.toFixed(1)} vs head ${(head.az - p.z).toFixed(1)}`);
    const rand = RH.rng(5);
    for (let k = 0; k < 60; k++) {
      const o = boxes[Math.floor(rand() * boxes.length)];
      const t = [(o.ax + o.bx) / 2 + (rand() - 0.5) * 14, (o.ay + o.by) / 2 + (rand() - 0.5) * 14, (o.az + o.bz) / 2 + (rand() - 0.5) * 8];
      const a = rand() * Math.PI * 2, el = (rand() - 0.3) * 0.6;
      const dir = [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)];
      const s0 = [t[0] - dir[0] * 300, t[1] - dir[1] * 300, t[2] - dir[2] * 300], e0 = [t[0] + dir[0] * 300, t[1] + dir[1] * 300, t[2] + dir[2] * 300];
      const clear = rayClearance(boxes, s0[0], s0[1], s0[2], e0[0], e0[1], e0[2]);
      if (Math.abs(clear) < 0.15) continue;
      const h = game.bodyHit(p, s0[0], s0[1], s0[2], e0[0], e0[1], e0[2], 0);
      check(!!h === clear < 0, `${pose.name}: ray ${k} clearance ${clear.toFixed(2)} but ${h ? 'hit ' + h.part : 'missed'}`);
    }
  }
  console.log(`low stances: ${low.length} poses`);
}
function lineMiss2(pose, q, h) {
  for (const a of [0, Math.PI / 2]) {
    const c = Math.cos(q.aim + a), s = Math.sin(q.aim + a);
    const hit = game.bodyHit(q, q.x - c * 200, q.y - s * 200, q.z + h, q.x + c * 200, q.y + s * 200, q.z + h, 0);
    check(!hit, `${pose.name}: shot over the top hit ${hit && hit.part}`);
  }
}

// 3. Dead players and the reach of the broad phase.
Object.assign(p, base, { stance: 0, low: 0, stanceN: 0 });
const boxes = game.hitboxes(p);
check(maxReach < RH.HIT_REACH, `broad phase reach ${maxReach.toFixed(1)} exceeds HIT_REACH ${RH.HIT_REACH}`);
console.log(`widest reach from the feet over all poses: ${maxReach.toFixed(1)} (broad phase ${RH.HIT_REACH})`);
p.alive = false;
check(!game.bodyHit(p, p.x - 300, p.y, 50, p.x + 300, p.y, 50, 0), 'dead player blocked a shot');
p.alive = true;
// Inflated (rocket) capsules catch a near miss that a bullet would not.
// (On open ground: slack never reaches through a wall, and the signal cabin stands right beside the usual spot.)
open: for (let y = -900; y <= 900; y += 60) for (let x = -1200; x <= 1200; x += 60) {
  if ([-40, 0, 40].every((d) => game.clear3(x - 320, y + d, 60, x + 320, y + d, 60)) && game.clear3(x, y - 40, 60, x, y + 40, 60)) { p.x = x; p.y = y; break open; }
}
const headBox = game.hitboxes(p)[0];
const hz = headBox.az, hy = headBox.ay + 5.9 + 4;
check(!game.bodyHit(p, p.x - 300, hy, hz, p.x + 300, hy, hz, 1), 'bullet 4 units off the head hit');
check(!!game.bodyHit(p, p.x - 300, hy, hz, p.x + 300, hy, hz, 9), 'rocket 4 units off the head missed');
// Splash distance: to the nearest part, not the middle.
const dfoot = RH.hitboxDist(game.hitboxes(p), p.x + 60, p.y, 2).d, dmid = Math.hypot(60, 36) - 18;
check(dfoot > 30 && dfoot < 60, `splash distance at the feet ${dfoot.toFixed(1)} (old ${dmid.toFixed(1)})`);

console.log('parts hit in aimed shots:', JSON.stringify(parts));
console.log(`${checks} checks, ${fails} failed`);
for (const f of failed) console.log('  FAIL', f);
process.exit(fails ? 1 : 0);
