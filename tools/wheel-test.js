// Wheel switching checks: node tools/wheel-test.js
// Feeds the gate the event streams real mice and trackpads produce and counts the switches.
'use strict';
require('../src/wheel.js');
const RH = globalThis.RH;

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('FAIL', what); } };
// events: [[timeMs, deltaY, deltaMode]]; returns how many switches the gate asks for.
function run(events) {
  const g = RH.wheelGate();
  let n = 0;
  for (const [t, dy, mode] of events) if (g.feed(RH.wheelPixels({ deltaY: dy, deltaMode: mode || 0 }), t)) n++;
  return n;
}
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));

// Windows / Linux Chrome: one click is a single 100 px step. It used to be two switches (they cancel out).
check(run([[0, 100]]) === 1, 'one 100px click switches once');
check(run([[0, -100]]) === 1, 'one 100px click up switches once');
check(run([[0, 120]]) === 1, 'one 120px click switches once');
// Firefox: 3 lines per click.
check(run([[0, 3, 1]]) === 1, 'one 3-line click switches once');
// Slow clicks, a third of a second apart, each switch.
check(run([[0, 100], [350, 100], [700, -100]]) === 3, 'slow clicks each switch');
// A fast spin of the wheel (a click every 30 ms for a second) is one switch.
check(run(range(33, (i) => [i * 30, 100])) === 1, 'a fast spin is one switch');
// A free-spinning wheel that keeps going for two seconds is one switch.
check(run(range(200, (i) => [i * 10, 100 * Math.exp(-i / 90)])) === 1, 'a free spin is one switch');
// Two flicks separated by a pause are two switches.
check(run([...range(10, (i) => [i * 20, 100]), ...range(10, (i) => [1000 + i * 20, -100])]) === 2, 'two flicks, two switches');
// Trackpad swipe: ramp up, then momentum tail at 60 Hz, one switch.
check(run(range(80, (i) => [i * 16, Math.max(1, 90 * Math.exp(-i / 22)) * (i < 6 ? i / 6 : 1)])) === 1, 'a trackpad swipe is one switch');
// A swipe, a pause, a swipe back: two.
const swipe = (t0, s) => range(60, (i) => [t0 + i * 16, s * Math.max(2, 70 * Math.exp(-i / 18))]);
check(run([...swipe(0, 1), ...swipe(1500, -1)]) === 2, 'swipe, pause, swipe is two switches');
// Sideways scrolling and dust do nothing.
check(run(range(30, (i) => [i * 16, 0])) === 0, 'sideways scroll is ignored');
check(run(range(30, (i) => [i * 16, 0.3])) === 0, 'sub-pixel dust is ignored');
// Dust after a swipe does not keep the flick alive forever or start a new one.
check(run([...swipe(0, 1), [1500, 0.2], [1516, 0.2]]) === 1, 'dust after a swipe adds nothing');
// A gate is per player: a fresh one switches again.
{
  const g = RH.wheelGate();
  check(g.feed(100, 0) && !g.feed(100, 50), 'second step of one flick is ignored');
  g.reset();
  check(g.feed(100, 60), 'reset starts a new flick');
}

if (fails) { console.log(`${fails} wheel check(s) failed`); process.exit(1); }
console.log('wheel: all checks passed');
