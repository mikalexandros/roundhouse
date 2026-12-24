// The four boss levels (src/boss.js, src/extreme.js): node tools/boss-test.js [map...]
// Every map in a process of its own. Each level is played for the length of all its waves by three bodies that wander
// about without looking; then what Extreme adds is tried one by one.
'use strict';
const { spawn } = require('child_process');
const MAPS = ['roundhouse', 'base', 'cinema', 'plumb', 'nimbus'], want = process.argv.slice(2);
if (want.length !== 1) {
  let bad = 0;
  Promise.all((want.length ? want : MAPS).map((m) => new Promise((ok) => {
    const p = spawn(process.execPath, [__filename, m], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('close', (code) => { process.stdout.write(out); if (code) bad++; ok(); });
  }))).then(() => { console.log(bad ? `${bad} maps failed` : 'boss-test: all right'); process.exit(bad ? 1 : 0); });
} else {
  for (const f of require('fs').readFileSync(__dirname + '/loot-test.js', 'utf8').match(/for \(const f of \[([^\]]+)\]/)[1].match(/\w+/g)) require(`../src/${f}.js`);
  const RH = globalThis.RH, map = want[0], boss = RH.BOSS.ON[map], A = RH.buildArena(require(`../layouts/${map}.json`)), DT = 1 / 60;
  let checks = 0; const failed = [];
  const ok = (v, what) => { checks++; if (!v) failed.push(what); };
  const start = (lv, o) => new RH.Game(A, Object.assign({ seed: 41, count: 3, toWin: 99999, boss: lv, machines: 'none' }, o));
  const WAVES = boss === 'spirit' ? 5 : 4;
  const stage = (g) => (boss === 'spirit' ? (g.spirit ? g.spirit.stage : 0) : boss === 'gravity' ? RH.gravity.stage(g.time) : boss === 'tide' ? RH.tide.stage(g.time) : boss === 'leader' ? (g.leader ? g.leader.stage : 0) : g.hz ? g.hz.stage : 0);
  const names = Object.keys(RH.HAZARD_NAMES), X = RH.extreme;

  ok(start(undefined).boss === 'hard' && start('nonsense').boss === 'hard', 'the usual level is hard');
  // Bodies that wander: the same steps at every level, and nobody ever dies of it (but the drop still counts as a full life).
  function wander(lv, until, watch) {
    const g = start(lv), r = RH.rng(9), out = { dmg: 0, hits: 0, waves: new Array(WAVES).fill(0), kinds: {}, calls: {}, most: 0 };
    const hurt = g.hurt;
    g.hurt = function (p, dmg, from, dx, dy, weapon) {
      if (names.includes(weapon)) {
        const d = Math.min(100, dmg);
        // (Walking off a plate says more about the wanderer than about the level.)
        if (weapon !== 'void') out.dmg += d; out.hits++; out.kinds[weapon] = (out.kinds[weapon] || 0) + d;
        const s = stage(g); if (s) out.waves[s - 1] += d;
      }
      if (p.hp < 9999) p.hp = 1e6;
      if (weapon === 'void') return hurt.apply(this, arguments);
      p.invuln = 0;
      const was = p.hp, res = hurt.apply(this, arguments);
      if (p.alive) p.hp = was;
      return res;
    };
    for (const p of g.players) p.pitch = 0;
    while (g.time < until) {
      for (const p of g.players) {
        const i = p.input;
        if (g.time >= (p.turn || 0)) { p.turn = g.time + 0.6 + r() * 1.6; const a = r() * Math.PI * 2; i.mx = Math.cos(a); i.my = Math.sin(a); if (boss === 'leader' && g.leader) { const l = Math.hypot(g.leader.x - p.x, g.leader.y - p.y); if (l > 2600) { i.mx = (g.leader.x - p.x) / l; i.my = (g.leader.y - p.y) / l; } } }
        i.jump = r() < 0.01;
        if (boss === 'gravity') { const l = Math.hypot(p.x, p.y); if (l > 420) { i.mx = -p.x / l; i.my = -p.y / l; } }
      }
      g.step(DT);
      for (const e of g.events) if (e.type === 'xcall') out.calls[e.move] = (out.calls[e.move] || 0) + 1;
      g.events.length = 0;
      for (const p of g.players) if (!Number.isFinite(p.x + p.y + p.z + p.vx + p.vy + p.vz)) { ok(false, `${lv}: a body at NaN at ${g.time.toFixed(1)}`); return out; }
      const n = g.xList().filter(Boolean).length; out.most = Math.max(out.most, n);
      if (watch) watch(g);
    }
    out.stage = stage(g); out.g = g;
    return out;
  }
  const until = { hazards: 330, leader: 370, tide: 270, gravity: 260, spirit: 330 }[boss], res = {};
  const nets = [];
  for (const lv of RH.BOSS.LIST) {
    // Now and then over the wire: the guest's copy has the same things in the same places.
    let guest = null, base = null, k = 0;
    res[lv] = wander(lv, until, lv !== 'extreme' ? null : (g) => {
      if (k++ % 45) return;
      if (!guest) { guest = start(lv); guest.guest = true; }
      const s = JSON.parse(JSON.stringify(RH.netPlain(RH.netSnapshot(g, [])))), d = base && RH.netDiff(base, s), back = base ? RH.netPatch(base, d && JSON.parse(JSON.stringify(d))) : s;
      if (base) nets.push(JSON.stringify(d || {}).length);
      base = s;
      RH.netApply(guest, back); guest.time = g.time;
      const a = g.xList().map((o) => o && [o.id, o.type, o.kind, o.x, o.y, o.z, o.t, o.T, o.a, o.b, o.c, o.d].join()), b = guest.xList().map((o) => o && [o.id, o.type, o.kind, o.x, o.y, o.z, o.t, o.T, o.a, o.b, o.c, o.d].join());
      ok(a.join('|') === b.join('|'), `a guest has other things at ${g.time.toFixed(1)}`);
    });
    ok(res[lv].stage === WAVES, `${lv}: only ${res[lv].stage} waves`);
    if (lv !== 'extreme') ok(res[lv].most === 0, `${lv} has things only extreme should have`);
  }
  const per = (r) => (r.dmg / until * 60 / 3);
  console.log(`${map}: harm a minute to a blind wanderer: ${RH.BOSS.LIST.map((l) => `${l} ${per(res[l]).toFixed(0)}`).join(', ')}; waves ${RH.BOSS.LIST.map((l) => res[l].waves.map((v) => Math.round(v / 3)).join('/')).join('  ')}`);
  for (let i = 1; i < 4; i++) ok(per(res[RH.BOSS.LIST[i]]) > per(res[RH.BOSS.LIST[i - 1]]), `${RH.BOSS.LIST[i]} hurts no more than ${RH.BOSS.LIST[i - 1]}`);
  console.log(`  extreme: at most ${res.extreme.most} things at once; moves ${JSON.stringify(res.extreme.calls)}`);
  console.log(`  by kind ${JSON.stringify(res.extreme.kinds)}`);
  if (nets.length) { nets.sort((a, b) => a - b); console.log(`  difference on the wire: half under ${nets[nets.length >> 1]}, most ${nets[nets.length - 1]}`); }

  // Every move and every answer by itself.
  const M = X.MOVES[boss], waves = new Set(M.map((m) => m.w));
  ok(res.hard.waves.map((v, i) => i + 1).every((w) => waves.has(w) && M.filter((m) => m.w === w && m.first).length === 1), 'a wave without an opener');
  const at = { hazards: 200, leader: 240, tide: 246, gravity: 160, spirit: 180 }[boss];
  for (const m of M) {
    ok(X.SAY[m.k] && X.SAY[m.k].length === 2, `${m.k} has no words`);
    let put = 0, hit = 0;
    for (let n = 0; n < 4; n++) {
      const g = start('extreme', { seed: 100 + n });
      g.time = at; for (let i = 0; i < 40; i++) { g.step(DT); g.events.length = 0; }
      const p = g.players[0]; for (const q of g.players) { q.invuln = 0; q.hp = 1e6; }
      g.xt.slots.fill(0); g.xt.jobs.length = 0; g.xt.next = 1e9; g.xt.wave = WAVES; if (g.spirit) { g.spirit.quiet = 1; g.spirit.acts = []; }
      const hurt = g.hurt; g.hurt = function (q, d, f, x, y, w) { if (String(w)[0] === 'x') hit++; q.invuln = 0; return hurt.apply(this, arguments); };
      g.xMove(g.xt.hand, boss, WAVES, p, m.k);
      const seen = new Set();
      // In the flood it keeps itself afloat: at the bottom most of this goes over its head.
      for (let i = 0; i < 60 * 9; i++) { for (const q of g.players) q.input.jump = boss === 'tide'; g.step(DT); g.events.length = 0; for (const o of g.xList()) if (o) seen.add(o.id); }
      put += seen.size;
      for (const o of g.xList()) if (o) ok(Number.isFinite(o.x + o.y + o.z + o.t + o.T + o.a + o.b + o.c + o.d), `${m.k} put down something at NaN`);
    }
    ok(put > 0, `${m.k} did nothing`);
    ok(hit > 0, `${m.k} never hit a body that does not move away`);
  }
  // Nothing without a warning, and no pull that cannot be outrun.
  {
    const g = start('extreme'), add = g.xAdd; g.time = at;
    g.xAdd = function (type, kind, x, y, z, up, t, T, a, b, c, d) {
      if (type === 'blast') ok(T >= 0.55 && t - this.time >= T - 0.01, `${kind} comes after ${T} s`);
      if (type === 'lane') ok(t - this.time >= 0.55, `${kind} runs after ${(t - this.time).toFixed(2)} s`);
      if (type === 'well') ok(b < 285 * 0.85, `${kind} pulls at ${b}`);
      return add.call(this, type, kind, x, y, z, up, t, T, a, b, c, d);
    };
    for (let i = 0; i < 60 * 50; i++) { g.step(DT); g.events.length = 0; }
  }
  for (const k of X.KEYS) ok(RH.HAZARD_NAMES['x' + k], `${k} has no name`);
  // With the boss switched off, and on the beach, extreme is nothing at all.
  { const g = start('extreme', { [boss]: false }); g.time = at; for (let i = 0; i < 900; i++) { g.step(DT); g.events.length = 0; } ok(!g.xList().some(Boolean), 'extreme without its boss'); }
  // Bots get through it.
  {
    const g = new RH.Game(A, { seed: 7, count: 3, toWin: 99999, boss: 'extreme' }), nav = new RH.Nav(A), bots = [0, 1, 2].map((i) => new RH.Bot(g, nav, i, 'hard', 3 + i)); g.time = at;
    let own = 0, all = 0;
    for (let i = 0; i < 60 * 45; i++) { for (const b of bots) b.update(DT); g.step(DT); for (const e of g.events) if (e.type === 'death') { all++; if (names.includes(e.weapon)) own++; } g.events.length = 0; }
    ok(g.players.every((p) => Number.isFinite(p.x + p.y + p.z)), 'a bot at NaN');
    console.log(`  bots: ${all} deaths in 45 s of the last wave, ${own} of the boss`);
  }
  console.log(`  ${checks} checks, ${failed.length} failed`);
  for (const f of Array.from(new Set(failed)).slice(0, 20)) console.log('  FAIL', f);
  process.exit(failed.length ? 1 : 0);
}
