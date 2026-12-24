// Headless bot-versus-bot matches.
// node tools/matches.js <layout.json> [matches] [skillA] [skillB] [heat.png]
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
for (const f of ['geom', 'skeleton', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme']) require(`../src/${f}.js`);
const RH = globalThis.RH;

const [file, count = '10', skillA = 'hard', skillB = 'hard', heatOut] = process.argv.slice(2);
const layout = JSON.parse(fs.readFileSync(file, 'utf8'));
const arena = RH.buildArena(layout);
const nav = new RH.Nav(arena);
const CELL = 40, cols = arena.w / CELL;
const heat = new Array(cols * Math.ceil(arena.h / CELL)).fill(0);

const stats = { wins: [0, 0], unfinished: 0, seconds: 0, kills: 0, weapons: {}, self: 0, pickups: {}, idle: [0, 0], idleSpots: [], shots: {}, hits: {}, turns: 0, bad: [] };
const t0 = Date.now();
let ticks = 0, botTime = 0;

for (let m = 0; m < Number(count); m++) {
  const game = new RH.Game(arena, { seed: 1000 + m, toWin: 7 });
  // Swap sides every other match so neither skill owns a corner.
  const flip = m % 2 === 1;
  const bots = [new RH.Bot(game, nav, 0, flip ? skillB : skillA, 5 + m * 31), new RH.Bot(game, nav, 1, flip ? skillA : skillB, 11 + m * 17)];
  const still = [0, 0], anchor = [null, null];
  const dt = 1 / 60;
  while (!game.over && game.time < 420) {
    const a = process.hrtime.bigint();
    for (const b of bots) b.update(dt);
    botTime += Number(process.hrtime.bigint() - a) / 1e6;
    game.step(dt);
    ticks++;
    for (const e of game.events) {
      if (e.type === 'death') { stats.kills++; stats.weapons[e.weapon] = (stats.weapons[e.weapon] || 0) + 1; if (e.self) stats.self++; }
      if (e.type === 'pickup') stats.pickups[e.item] = (stats.pickups[e.item] || 0) + 1;
      if (e.type === 'shot') stats.shots[e.weapon] = (stats.shots[e.weapon] || 0) + 1;
      if (e.type === 'hit') stats.hits[e.weapon] = (stats.hits[e.weapon] || 0) + 1;
      if (e.type === 'ttstop') stats.turns++;
    }
    game.events.length = 0;
    for (const p of game.players) {
      if (!Number.isFinite(p.x + p.y + p.aim)) { stats.bad.push(`NaN in match ${m} at ${game.time.toFixed(1)}`); game.over = true; }
      if (!p.alive) { anchor[p.id] = null; still[p.id] = 0; continue; }
      if (ticks % 15 === 0) {
        const i = Math.floor((p.x + arena.w / 2) / CELL), j = Math.floor((p.y + arena.h / 2) / CELL);
        heat[j * cols + i]++;
      }
      if (!anchor[p.id] || RH.hypot(p.x - anchor[p.id][0], p.y - anchor[p.id][1]) > 40) { anchor[p.id] = [p.x, p.y]; still[p.id] = 0; }
      else {
        still[p.id] += dt;
        if (still[p.id] > 4) {
          stats.idle[p.id]++;
          if (stats.idleSpots.length < 12) stats.idleSpots.push(`m${m} t${game.time.toFixed(0)} p${p.id} (${p.x.toFixed(0)},${p.y.toFixed(0)}) goal=${bots[p.id].goal && bots[p.id].goal.kind}:${bots[p.id].goal && (bots[p.id].goal.item || '')}`);
          still[p.id] = 0;
        }
      }
      if (arena.turntable && RH.hypot(p.x, p.y) < arena.turntable.radius - 2 && !RH.onDeck(arena.turntable, p.x, p.y, game.turntable.angle, 0) && game.turntable.state !== 'turn') stats.bad.push(`in pit match ${m} t=${game.time.toFixed(1)} (${p.x.toFixed(0)},${p.y.toFixed(0)})`);
    }
  }
  stats.seconds += game.time;
  if (!game.over) stats.unfinished++;
  else if (game.winner >= 0) stats.wins[flip ? 1 - game.winner : game.winner]++;
}

console.log(`${count} matches, ${skillA} (A) vs ${skillB} (B): A won ${stats.wins[0]}, B won ${stats.wins[1]}, unfinished ${stats.unfinished}`);
console.log(`average match ${(stats.seconds / count).toFixed(0)} s, ${(stats.seconds / Math.max(1, stats.kills)).toFixed(1)} s per kill, self kills ${stats.self}, deck turns ${stats.turns}`);
console.log('kills by weapon:', JSON.stringify(stats.weapons));
console.log('pickups:', JSON.stringify(stats.pickups));
console.log('hits per shot:', Object.keys(stats.shots).map((k) => `${k} ${((stats.hits[k] || 0) / stats.shots[k]).toFixed(2)}`).join('  '));
console.log(`stood still over 4 s: ${stats.idle[0] + stats.idle[1]} times`);
for (const s of stats.idleSpots) console.log('   ', s);
console.log(`bad states: ${stats.bad.length}`, stats.bad.slice(0, 6));
console.log(`bot cost ${(botTime / ticks).toFixed(3)} ms per tick, run took ${((Date.now() - t0) / 1000).toFixed(1)} s`);

if (heatOut) {
  const tmp = heatOut + '.draw.json';
  fs.writeFileSync(tmp, JSON.stringify({
    w: arena.w, h: arena.h, turntable: arena.turntable,
    obstacles: arena.statics.filter((o) => !o.bound).concat(arena.crates, arena.barrels).map((o) => ({ kind: o.kind, pts: o.pts, x: o.x, y: o.y, r: o.r })),
    pickups: arena.pickups, spawns: arena.spawns, lamps: [], tracks: arena.tracks, floors: arena.floors,
    heat: { cell: CELL, cols, values: heat },
  }));
  execFileSync('python', [path.join(__dirname, 'draw.py'), tmp, heatOut], { stdio: 'inherit' });
  fs.unlinkSync(tmp);
}
