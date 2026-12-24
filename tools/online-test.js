// The connection between players (src/net.js) when things go wrong: the broker drops, a room never answers.
// And the gun in your hands: nothing may be cut off it while aiming (src/view.js).
// node tools/online-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('FAIL ' + what); } };

// A clock of our own, and a stand-in for PeerJS.
let now = 0, tid = 0, jobs = [];
const at = (f, ms, every) => { jobs.push({ f, t: now + (ms || 0), every, id: ++tid }); return tid; };
const clear = (id) => { jobs = jobs.filter((j) => j.id !== id); };
async function run(ms) {
  const end = now + ms;
  for (;;) {
    for (let i = 0; i < 5; i++) await null;
    const j = jobs.filter((q) => q.t <= end).sort((a, b) => a.t - b.t)[0];
    if (!j) break;
    now = Math.max(now, j.t);
    if (j.every) j.t = now + j.every; else clear(j.id);
    j.f();
  }
  now = end;
}
class Em { constructor() { this.h = {}; } on(k, f) { (this.h[k] = this.h[k] || []).push(f); } emit(k, a) { for (const f of this.h[k] || []) f(a); } }
class Conn extends Em { constructor(label) { super(); this.label = label; this.sent = []; } send(m) { this.sent.push(m); } close() { this.shut = true; } }
const peers = [];
let broker = true;
class Peer extends Em {
  constructor(id) { super(); this.id = id; this.calls = 0; this.disconnected = false; peers.push(this); at(() => broker && this.emit('open', id), 10); }
  connect(to, o) { return (this[o.label] = new Conn(o.label)); }
  // As PeerJS does it: an error, then the news that the line is gone.
  lose() { this.disconnected = true; this.emit('error', { type: 'network' }); this.emit('disconnected'); }
  reconnect() { this.calls++; at(() => { if (broker) { this.disconnected = false; this.emit('open', this.id); } else this.lose(); }, 10); }
  destroy() { this.destroyed = true; }
}
const box = { console, Math, JSON, Promise, performance: { now: () => now }, setTimeout: at, setInterval: (f, ms) => at(f, ms, ms), clearTimeout: clear, clearInterval: clear };
box.window = box; box.globalThis = box; box.Peer = Peer; box.RH = { clamp: (v, a, b) => Math.min(b, Math.max(a, v)), hypot: Math.hypot, WEAPONS: {} };
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/net.js'), 'utf8'), box);
const { NetLink } = box.RH;

(async () => {
  // A guest in a match loses the broker.
  let why = null, l = new NetLink();
  l.on.close = (w) => { why = w; };
  l.join('ABCDE'); await run(50);
  let p = peers[peers.length - 1];
  p.rel.emit('open'); p.fast.emit('open');
  ok(l.open, 'the guest is in once both channels stand');
  p.lose(); await run(500);
  ok(l.open && why === null, 'losing the broker does not throw a guest out of the match');
  for (let i = 0; i < 25; i++) { p.rel.emit('data', { t: 'ping' }); await run(1000); }
  ok(l.open && why === null, 'nor does the time allowed for joining run out during the match');
  p.rel.emit('close');
  ok(why === 'The host left.', 'a host that goes is still noticed');

  // A room that never answers.
  why = null; l = new NetLink(); l.on.close = (w) => { why = w; };
  l.join('ABCDE'); await run(15000);
  ok(why === null, 'joining is given time');
  await run(6000);
  ok(/Could not connect/.test(why || ''), 'a room that never answers is given up');

  // A host waiting in its room, and in a match.
  let codes = 0; why = null; l = new NetLink(); l.on.close = (w) => { why = w; };
  l.host(() => codes++); await run(50);
  p = peers[peers.length - 1];
  ok(codes === 1, 'the room opens');
  broker = false; p.lose(); await run(60000);
  ok(why === null && !l.closed, 'a room outlives an outage of the broker');
  ok(p.calls >= 4 && p.calls < 20, `the broker is called again, with pauses (${p.calls} times in a minute)`);
  broker = true; await run(16000);
  ok(!p.disconnected, 'the line to the broker comes back');
  ok(codes === 1, 'the room does not open a second time');
  p.emit('error', { type: 'unavailable-id' });
  ok(!p.destroyed && why === null, 'a refused name after an outage does not end the match');
  l.close(); await run(100);

  // No broker at all.
  broker = false; why = null; l = new NetLink(); l.on.close = (w) => { why = w; };
  l.host(() => codes++); await run(21000);
  ok(/matchmaking/.test(why || ''), 'a room that cannot open says so');
  broker = true;

  // The gun in hand.
  const view = fs.readFileSync(path.join(__dirname, '../src/view.js'), 'utf8');
  ok(!/vmCam\.near\s*=/.test(view), 'the near plane of the gun camera never moves: aiming cuts nothing off a gun');
  const near = /vmCam = new THREE\.PerspectiveCamera\(54, 1, ([\d.]+)/.exec(view);
  ok(near && +near[1] <= 0.02, 'and it lies right before the eye');

  console.log(`${n} checks, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
