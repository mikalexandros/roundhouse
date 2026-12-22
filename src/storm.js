// The lightning cloud: a power-up with two strikes in it (no gun slot). Call one and a cloud gathers over one fighter picked
// at random, wherever they are, and a second later the lightning comes down. One time in ten that fighter is you; the other
// nine are shared evenly by everybody else alive. It always takes between 45 and 75 percent of the health its victim has
// left, so on its own it never kills: it only makes the next bullet count. Ten seconds between two strikes.
// Runs on the host; guests see the cloud and the strike from the events (src/stormview.js). No DOM.
(function (RH) {
  'use strict';
  const P = RH.Game && RH.Game.prototype;
  if (!P) return;

  const STORM = { charges: 2, wait: 10, self: 0.1, low: 0.45, high: 0.75, gather: 1.15, hold: 4 };

  P.stormTake = function (p) {
    if (p.storm >= STORM.charges) return false;
    p.storm = STORM.charges;
    return true;
  };

  // Hands free and awake: not dancing, melted, boned, stunned or in the middle of a throw.
  const able = (p) => p.alive && p.storm > 0 && !(p.stormCd > 0) && !(p.goo > 0) && !(p.bone > 0) && !(p.dance > 0) && !(p.stun > 0);
  // Whom it can hurt right now: a fighter who just came back or lies there as bones cannot be.
  const open = (p) => p.alive && !(p.invuln > 0) && !(p.bone > 0);

  P.stormUse = function (p, dt) {
    if (p.stormCd > 0) p.stormCd = Math.max(0, p.stormCd - dt);
    if (this.sandbox && p.id === 0 && p.storm > 0) p.storm = STORM.charges;
    const press = !!p.input.storm && !p.stormHeld;
    p.stormHeld = !!p.input.storm;
    if (!press || !(p.storm > 0)) return;
    if (!able(p)) { if (p.stormCd > 0) this.emit('stormno', { x: p.x, y: p.y, z: p.z, id: p.id, left: p.stormCd }); return; }
    const to = this.stormPick(p);
    // Nobody else about: keep the strike rather than waste it.
    if (to < 0) { this.emit('stormno', { x: p.x, y: p.y, z: p.z, id: p.id, left: 0 }); return; }
    p.storm--;
    p.stormCd = STORM.wait;
    (this.strikes || (this.strikes = [])).push({ by: p.id, to, t: STORM.gather, wait: STORM.hold });
    const v = this.players[to];
    this.emit('storm', { x: p.x, y: p.y, z: p.z, id: p.id, to, t: STORM.gather });
    this.emit('stormat', { x: v.x, y: v.y, z: v.z, id: to, by: p.id, t: STORM.gather });
    this.noise(p.x, p.y, p.id, 900);
  };

  // Who it goes for: yourself one time in ten, else any of the others alive with the same chance each.
  P.stormPick = function (p) {
    const others = this.players.filter((q) => q.id !== p.id && q.alive);
    if (!others.length) return -1;
    if (this.rand() < STORM.self) return p.id;
    const ready = others.filter(open), list = ready.length ? ready : others;
    return list[Math.min(list.length - 1, Math.floor(this.rand() * list.length))].id;
  };

  P.stepStorm = function (dt) {
    const list = this.strikes;
    if (!list || !list.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      s.t -= dt;
      if (s.t > 0) continue;
      let v = this.players[s.to];
      if (!v.alive) {
        // Dead before it came: the cloud drifts on to somebody else (never round to its owner), or goes out.
        const rest = this.players.filter((q) => q.id !== s.by && q.alive);
        if (s.to === s.by || !rest.length) { this.emit('stormoff', { x: v.x, y: v.y, z: v.z, id: s.to, by: s.by }); list.splice(i, 1); continue; }
        v = rest[Math.floor(this.rand() * rest.length)];
        s.to = v.id; s.t = STORM.gather * 0.7;
        this.emit('stormat', { x: v.x, y: v.y, z: v.z, id: v.id, by: s.by, t: s.t });
        continue;
      }
      // It hangs over somebody it cannot hurt yet and waits.
      if (!open(v) && s.wait > 0) { s.wait -= dt; continue; }
      list.splice(i, 1);
      const share = STORM.low + (STORM.high - STORM.low) * this.rand(), dmg = v.hp * share;
      const a = this.rand() * Math.PI * 2;
      this.emit('bolt', { x: v.x, y: v.y, z: v.z, id: v.id, by: s.by, pct: Math.round(share * 100), up: v.inv ? 1 : 0 });
      this.hurt(v, dmg, s.by, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 'storm', false, null);
      this.noise(v.x, v.y, v.id, 1800);
    }
  };

  // ---- bots ----
  // They call it when they are in a fight or somebody is ahead of them, not with so little health that one time in ten
  // would cost them the round.
  if (RH.Bot) {
    const B = RH.Bot.prototype, orig = B.update;
    B.update = function (dt) {
      const r = orig.call(this, dt);
      const me = this.game.players[this.id], inp = me.input;
      inp.storm = false;
      if (able(me) && me.hp > 30 && !me.stormHeld) {
        const foes = this.game.players.some((q) => q.id !== me.id && open(q));
        const behind = this.game.players.some((q) => q.score > me.score);
        if (foes && this.rand() < dt * (this.visible ? 1.1 : behind ? 0.35 : 0.15)) inp.storm = true;
      }
      return r;
    };
  }

  RH.STORM = STORM;
})(globalThis.RH = globalThis.RH || {});
