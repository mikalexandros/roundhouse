// How hard the boss of a map hits: easy, normal, hard or extreme, picked on the start screen or by the host of a room.
// Hard is the boss as each file has it (src/hazards.js, leader.js, tide.js, gravity.js, spirit.js). Easy and normal keep all the
// waves and every attack in them, but slower, smaller, fewer and softer; extreme is quicker and wider than hard, and
// adds attacks of its own to every wave (src/extreme.js).
// Only numbers here. Hard must stay all ones and the plain values, so that nothing changes for it. No DOM.
(function (RH) {
  'use strict';

  const LIST = ['easy', 'normal', 'hard', 'extreme'];

  // The yard. start, full: the clock of the waves. wait: time between attacks. warn: time to get away. dmg: of every hit.
  // slates, vents, carts: most at once. more: the chance of several slates. cart, barrel: their speed. hook: how wide it
  // swings. hop: time between two hops of the crates. shake: the tremors. wild: heat at which the table turns twice as far.
  // spin: how much shorter its rests get.
  const YARD = {
    easy: { start: 45, full: 300, wait: 1.7, warn: 1.45, dmg: 0.5, slates: 1, vents: 1, carts: 1, more: 0, cart: 0.7, barrel: 0.65, hook: 0.55, hop: 1.8, shake: 0.6, wild: 2, spin: 0.25 },
    normal: { start: 40, full: 275, wait: 1.3, warn: 1.2, dmg: 0.75, slates: 2, vents: 1, carts: 1, more: 0.7, cart: 0.85, barrel: 0.85, hook: 0.8, hop: 1.35, shake: 0.8, wild: 1, spin: 0.4 },
    hard: { start: 35, full: 250, wait: 1, warn: 1, dmg: 1, slates: 3, vents: 2, carts: 2, more: 1, cart: 1, barrel: 1, hook: 1, hop: 1, shake: 1, wild: 0.8, spin: 0.55 },
    extreme: { start: 25, full: 195, wait: 0.72, warn: 0.9, dmg: 1.1, slates: 5, vents: 3, carts: 3, more: 1.6, cart: 1.12, barrel: 1.3, hook: 1.1, hop: 0.7, shake: 1.2, wild: 0.6, spin: 0.62 },
  };

  // The Leader. pace: how fast he does everything. dmg: to people; mach: to machines. cool: wait before the same blow;
  // rest: wait between blows. lead: how well he aims at where you will be. again: a second blow straight after the first.
  // medals, shells, lines (from heat `cross` on), quakes, shots [calm, furious], bombs, others (bombs for who he is not
  // after): how many. clap, crack, roar, charge, reach: how far. beam: its speed. blades: cuts of the sabre that send a
  // blade out. leapq: heat from which his leap sends a shockwave.
  const LEADER = {
    easy: { start: 50, full: 340, pace: 0.8, dmg: 0.5, mach: 0.6, cool: 1.5, rest: 1.6, lead: 0.3, again: 0, medals: 3, shells: 4, lines: 1, cross: 2, quakes: 1, shots: [3, 3], bombs: 2, more: 0, others: 0, clap: 0.65, crack: 0.55, roar: 0.65, charge: 0.56, reach: 0.7, beam: 0.8, blades: 1, leapq: 2 },
    normal: { start: 45, full: 320, pace: 0.9, dmg: 0.75, mach: 0.8, cool: 1.25, rest: 1.25, lead: 0.7, again: 0.5, medals: 4, shells: 6, lines: 1, cross: 2, quakes: 2, shots: [4, 5], bombs: 2, more: 2, others: 1, clap: 0.83, crack: 0.78, roar: 0.85, charge: 0.78, reach: 0.86, beam: 0.9, blades: 2, leapq: 2 },
    hard: { start: 40, full: 300, pace: 1, dmg: 1, mach: 1, cool: 1, rest: 1, lead: 1, again: 1, medals: 5, shells: 8, lines: 2, cross: 0.7, quakes: 3, shots: [5, 7], bombs: 3, more: 2, others: 1, clap: 1, crack: 1, roar: 1, charge: 1, reach: 1, beam: 1, blades: 3, leapq: 0.76 },
    extreme: { start: 30, full: 235, pace: 1.12, dmg: 1.12, mach: 1.1, cool: 0.75, rest: 0.65, lead: 1.1, again: 1.3, medals: 7, shells: 7, lines: 3, cross: 0.55, quakes: 4, shots: [7, 9], bombs: 4, more: 2, others: 2, clap: 1.12, crack: 1, roar: 1.1, charge: 1, reach: 1, beam: 0.9, blades: 3, leapq: 0.3 },
  };

  // The night ferry. levels: the water at the end of each wave. first, every, warn, run, high: the surges. dmg: of
  // everything; ram: of the ship herself. push: how far a surge throws you. air: seconds of breath.
  const TIDE = {
    easy: { levels: [0, 12, 28, 52, 80], first: 98, every: 28, warn: 3, run: 2.2, high: 28, push: 0.6, dmg: 0.5, ram: 30, air: 14 },
    normal: { levels: [0, 14, 34, 64, 98], first: 95, every: 23, warn: 2.6, run: 1.95, high: 36, push: 0.8, dmg: 0.75, ram: 48, air: 11 },
    hard: { levels: [0, 16, 40, 76, 114], first: 92, every: 19, warn: 2.2, run: 1.75, high: 44, push: 1, dmg: 1, ram: 65, air: 9 },
    extreme: { levels: [0, 22, 54, 92, 132], first: 84, every: 11, warn: 1.8, run: 1.6, high: 58, push: 1.2, dmg: 1.4, ram: 80, air: 7 },
  };

  // Gravity. pull: how hard, calm and in each wave. drop, lean, turn: when, and how. sweep: how far the lean swings
  // round while it lasts (radians). split: how fast the hand goes round; sway: how much it hesitates and turns back.
  const every = (from, step, to) => { const out = []; for (let t = from; t < to; t += step) out.push(t); return out; };
  const GRAVITY = {
    easy: { pull: [0.88, 0.6, 0.7, 0.78, 0.85], drop: { at: [30, 46], warn: 2.6, slam: 0.42, light: 0.3, heavy: 3 }, slam: 0.5, lean: { at: [66, 84], warn: 3, hold: 3.2, ground: 45, air: 120, sweep: 0 },
      turn: { at: [[102, 111], [129, 138]], warn: 6, back: 4 }, split: { warn: 4, slow: 70, fast: 55, ramp: 65, sway: 0 } },
    normal: { pull: [0.88, 0.52, 0.66, 0.75, 0.82], drop: { at: [29, 39.5, 50], warn: 2.2, slam: 0.42, light: 0.2, heavy: 4 }, slam: 0.75, lean: { at: [64.5, 75.5, 86.5], warn: 2.4, hold: 4, ground: 62, air: 165, sweep: 0 },
      turn: { at: [[102, 114], [129, 141]], warn: 5, back: 3.5 }, split: { warn: 4, slow: 54, fast: 38, ramp: 65, sway: 0 } },
    hard: { pull: [0.88, 0.45, 0.62, 0.72, 0.8], drop: { at: [29, 39.5, 50], warn: 1.8, slam: 0.42, light: 0.13, heavy: 5 }, slam: 1, lean: { at: [64.5, 75.5, 86.5], warn: 2, hold: 4.4, ground: 78, air: 215, sweep: 0 },
      turn: { at: [[102, 116], [129, 143]], warn: 4, back: 3 }, split: { warn: 4, slow: 42, fast: 27, ramp: 65, sway: 0 } },
    // Drops in pairs, and on through every other wave; a lean that swings round; three quick turns; a hand that turns back.
    extreme: { pull: [0.88, 0.45, 0.62, 0.72, 0.8], drop: { at: [27, 29.8, 38, 40.8, 49, 51.8, 94, 113, 130, 147].concat(every(164, 32, 900)), warn: 1.7, slam: 0.42, light: 0.12, heavy: 5.5 }, slam: 1.15,
      lean: { at: [62.5, 70.5, 78.5, 86.5].concat(every(178, 32, 900)), warn: 1.7, hold: 4.4, ground: 88, air: 235, sweep: 1.5 },
      turn: { at: [[100, 109], [117, 126], [134, 143]], warn: 3, back: 2.4 }, split: { warn: 4, slow: 40, fast: 25, ramp: 65, sway: 1.2 } },
  };

  // The spirit. start, full: the clock of its five stages. pace: how fast everything it does goes (the warning, the blow and
  // the way it flies). size: of every blow. less: how many stages behind it is in how much it sends at once. wait: time
  // between two attacks. pairs: how often it does two at once. tough: how much it takes before it flies apart; gone: how
  // long it stays away then; grace: how long its halo is worn; heal: what one feather gives.
  // cloud: when it turns everything they carry to cloud: [seconds into the late part of the match before the first, then from .. to seconds between
  // two, how long there is not even a sidearm]; 0: never.
  const SPIRIT = {
    easy: { start: 30, full: 320, pace: 0.74, dmg: 0.5, size: 0.85, less: 2, wait: 1.6, pairs: 0, tough: 0.6, gone: 10, grace: 26, heal: 45, cloud: 0 },
    normal: { start: 26, full: 285, pace: 0.87, dmg: 0.75, size: 0.93, less: 1, wait: 1.25, pairs: 0.5, tough: 0.8, gone: 8, grace: 22, heal: 35, cloud: [10, 34, 46, 14] },
    hard: { start: 22, full: 250, pace: 1, dmg: 1, size: 1, less: 0, wait: 1, pairs: 1, tough: 1, gone: 7, grace: 18, heal: 30, cloud: [8, 28, 38, 17] },
    extreme: { start: 16, full: 195, pace: 1.12, dmg: 1.12, size: 1.05, less: -1, wait: 0.65, pairs: 1.3, tough: 1.3, gone: 5, grace: 12, heal: 30, cloud: [6, 30, 40, 20] },
  };

  const TABLES = { hazards: YARD, leader: LEADER, tide: TIDE, gravity: GRAVITY, spirit: SPIRIT };
  // Which boss each map has, by the name of its switch (src/game.js); the beach has none.
  const ON = { roundhouse: 'hazards', base: 'leader', cinema: 'tide', plumb: 'gravity', nimbus: 'spirit' };
  const level = (v) => (LIST.includes(v) ? v : 'hard');

  RH.BOSS = { LIST, ON, level, TABLES, of: (boss, lv) => TABLES[boss][level(lv)] };

  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype;
  // The table for one of the bosses at this match's level.
  P.bossLv = function (boss) { return TABLES[boss][this.boss] || TABLES[boss].hard; };
  // The sea, gravity and the spirit are worked out from the clock alone, by functions that know no match: they are told the level
  // of whichever match is being stepped or drawn.
  P.bossUse = function () {
    if (RH.tide) RH.tide.use(this.boss);
    if (RH.gravity) RH.gravity.use(this.boss);
    if (RH.spirit) RH.spirit.use(this.boss);
  };
})(globalThis.RH = globalThis.RH || {});
