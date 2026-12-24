// node tools/rules-test.js [map ...]: the rules a room can set (guns, machines, drums, kills), played by bots on the rules alone.
'use strict';
globalThis.RH = {};
for (const f of require('fs').readFileSync(__dirname + '/loot-test.js', 'utf8').match(/for \(const f of \[([^\]]+)\]/)[1].match(/\w+/g)) require(`../src/${f}.js`);
const RH = globalThis.RH, DT = 1 / 60, MAPS = process.argv.length > 2 ? process.argv.slice(2) : ['roundhouse', 'beach', 'cinema', 'plumb', 'nimbus', 'base'];
let n = 0, bad = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('  FAIL ' + what); } };
const rank = (it) => RH.rarityOf(it).rank;

for (const m of MAPS) {
  const A = RH.buildArena(require(`../layouts/${m}.json`)), nav = new RH.Nav(A);
  const play = (o, secs) => {
    const g = new RH.Game(A, Object.assign({ seed: 4242, count: 3 }, o)), bots = g.players.map((p) => new RH.Bot(g, nav, p.id, 'hard', p.id + 7)), seen = new Set();
    for (let i = 0; i < secs / DT && !g.over; i++) {
      for (const b of bots) b.update(DT);
      g.step(DT);
      g.events.length = 0;
      if (i % 30 === 0) for (const k of g.pickups) if (!k.gone) seen.add(k.item);
    }
    return { g, seen: [...seen] };
  };
  for (const guns of ['all', 'plain', 'none']) {
    const { g, seen } = play({ guns, toWin: 99 }, 60), special = seen.filter((it) => it !== 'medkit' && rank(it) > 3);
    ok(g.time > 59, `${m} ${guns}: stopped after ${g.time}`);
    if (guns === 'all') ok(special.length > 0, `${m}: nothing special with all guns`);
    if (guns === 'plain') ok(!special.length && seen.filter((it) => it !== 'medkit').length > 3, `${m} plain: ${seen}`);
    if (guns === 'none') ok(seen.every((it) => it === 'medkit'), `${m} sidearm: ${seen}`);
  }
  for (const [drums, want] of [['none', 0], ['all', A.barrels.length]]) ok(new RH.Game(A, { drums }).barrels.filter((o) => o.lit).length === want, `${m}: ${drums} drums burning`);
  if (A.vehicles.length) {
    const ground = play({ machines: 'ground' }, 30).g, none = play({ machines: 'none' }, 30).g;
    ok(ground.vehicles.length && ground.vehicles.every((v, i) => v.id === i && v.kind !== 'jet'), `${m}: jets without jets`);
    ok(!none.vehicles.length && none.time > 29, `${m}: machines without machines`);
  }
  ok(play({ toWin: 4 }, 0.1).g.toWin === 4, `${m}: kills to win`);
}
console.log(`${n - bad} of ${n} right`);
process.exit(bad ? 1 : 0);
