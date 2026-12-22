// The lightning cloud at work: a thunderhead boils up over whoever it was sent to and follows them about, growling; then the
// bolt comes down through them, the light goes white, and the cloud thins out. Also its sounds and what the HUD says.
// Everything here runs on the events of src/storm.js, so a guest sees the same.
(function (RH) {
  'use strict';
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // How high over a fighter it hangs, in metres: lower under a ceiling.
  function height(game, p) {
    const M = RH.M;
    let room = Infinity;
    if (game.plumb) room = (p.inv ? p.z : game.plumb.ceil - p.z) * M;
    else { const c = RH.ceilingAt(game.arena, p.x, p.y); if (c > p.z) room = (c - p.z) * M; }
    return clamp(Math.min(p.veh >= 0 ? 9 : 6.2, room - 0.7), 2.5, 9);
  }

  class Storm {
    constructor(view) {
      const THREE = view.THREE;
      this.g = new THREE.Group();
      this.cloud = RH.storm.cloud(THREE);
      this.g.add(this.cloud);
      this.crack = new RH.storm.Crackle(THREE, this.cloud, 3, 1, 0.012);
      this.bolts = [0, 1].map((i) => { const b = new RH.storm.Bolt(THREE, i ? 0.03 : 0.065); b.power(0); this.g.add(b.group); return b; });
      // Small arcs that go on running over the one it hit.
      this.arcs = [0, 1, 2].map(() => { const b = new RH.storm.Bolt(THREE, 0.007); b.power(0); this.g.add(b.group); return b; });
      this.free = true;
    }
    start(view, game, e) {
      const p = game.players[e.id];
      this.free = false; this.id = e.id; this.by = e.by; this.t = 0; this.T = e.t; this.hitT = -1; this.end = 0; this.size = 1.9; this.next = 0;
      this.s = p.inv ? -1 : 1;
      this.h = height(game, p);
      this.x = p.x * RH.M; this.z = p.y * RH.M; this.y = p.z * RH.M;
      view.scene.add(this.g);
    }
    stop(view) { view.scene.remove(this.g); this.free = true; for (const b of this.bolts.concat(this.arcs, this.crack.bolts)) b.power(0); }
    step(view, game, dt) {
      const M = RH.M, p = game.players[this.id];
      this.t += dt;
      if (this.hitT < 0 && p && p.alive) {
        // It comes along with them, a little behind.
        const k = 1 - Math.exp(-dt * 7);
        this.x += (p.x * M - this.x) * k; this.z += (p.y * M - this.z) * k; this.y += (p.z * M - this.y) * k;
        this.h += (height(game, p) - this.h) * Math.min(1, dt * 4);
      }
      const u = this.cloud.material.uniforms, grown = clamp(this.t / 0.7, 0, 1), near = clamp(this.t / this.T, 0, 1);
      // The report of the strike can be lost with the one it was for: it does not hang there for ever.
      if (this.hitT < 0 && this.t > this.T + 6) this.end = Math.max(this.end, 0.001);
      if (this.hitT >= 0) { this.hitT += dt; if (this.hitT > 0.55) this.end += dt; }
      else if (this.end > 0) this.end += dt;
      const out = clamp(this.end / 1.1, 0, 1), s = this.size * (0.35 + 0.65 * (1 - Math.pow(1 - grown, 3))) * (1 + 0.25 * out);
      u.grow.value = Math.max(0.02, grown * (1 - 0.55 * out));
      u.dark.value = 0.55 + 0.45 * near; u.alpha.value = Math.min(1, this.t * 4) * (1 - out);
      this.cloud.scale.set(s, s, s);
      this.g.position.set(this.x, this.y, this.z);
      this.g.scale.y = this.s;
      const j = this.hitT < 0 ? 0.05 * near : 0;
      this.cloud.position.set(rnd(-j, j), this.h + rnd(-j, j), rnd(-j, j));
      this.crack.rate = 0.6 + 2.6 * near; this.crack.drop = s * (0.35 + 0.5 * near);
      if (out <= 0) this.crack.step(dt); else { u.time.value += dt; u.flash.value *= Math.exp(-dt * 9); for (const b of this.crack.bolts) b.power(0); }
      // The strike: three flickers down the same air, then arcs over the body.
      if (this.hitT >= 0) {
        const t = this.hitT, on = t < 0.09 || (t > 0.13 && t < 0.2) || (t > 0.25 && t < 0.4);
        this.next -= dt;
        if (this.next <= 0) {
          this.next = 0.045;
          for (const b of this.bolts) b.build(rnd(-0.3, 0.3), this.h - 0.2, rnd(-0.2, 0.2), rnd(-0.12, 0.12), 0.02, rnd(-0.12, 0.12), 0.09);
          const tall = p && p.alive ? 1.7 : 0.6;
          for (const b of this.arcs) { const a = rnd(0, TAU), c = a + rnd(1.2, 3.4), y = rnd(0.1, tall); b.build(Math.cos(a) * 0.36, y, Math.sin(a) * 0.36, Math.cos(c) * 0.36, clamp(y + rnd(-0.7, 0.7), 0.05, tall), Math.sin(c) * 0.36, 0.2, 2); }
        }
        const k = on ? 1 - 0.5 * (t / 0.4) : 0;
        this.bolts[0].power(k); this.bolts[1].power(k * 0.8);
        if (on) u.flash.value = 1.3;
        // Not in the eyes of the one who was hit: their own screen flashes already.
        const own = view.eyes && view.ownStorm === this.id;
        for (const b of this.arcs) b.power(!own && t > 0.05 && t < 1.1 ? rnd(0.2, 0.9) * (1 - t / 1.1) : 0);
        if (p && p.alive && t < 1.1) {
          const dx = p.x * M - this.x, dy = (p.z * M - this.y) * this.s, dz = p.y * M - this.z;
          for (const b of this.arcs) b.group.position.set(dx, dy, dz);
        }
      }
      if (out >= 1) this.stop(view);
    }
    strike(view, game, e) {
      const M = RH.M, fx = view.fx, x = (this.x = e.x * M), z = (this.z = e.y * M), y = (this.y = e.z * M), s = this.s;
      this.hitT = 0; this.next = 0;
      this.h = height(game, game.players[e.id]);
      fx.over = 0;
      fx.light(x, y + 1.6 * s, z, 0xcdb8ff, 420, 0.42);
      fx.light(x, y + (this.h - 0.8) * s, z, 0xa88aff, 260, 0.6);
      fx.sprite(x, y + 1.0 * s, z, 0xe8dcff, 1.6, 5.2, 0.16);
      fx.sprite(x, y + 0.15 * s, z, 0x9a5cff, 1.0, 4.2, 0.45, 0.8);
      fx.burst(fx.glows, x, y + 0.9 * s, z, 34, 5.5, { color: 0xc9a8ff, size: 0.07, end: 0.01, life: 0.5, drag: 3 });
      for (let i = 0; i < 46; i++) { const a = Math.random() * TAU, v = rnd(2, 8); fx.sparks.add(x, y + 0.1 * s, z, Math.cos(a) * v, rnd(1, 7) * s, Math.sin(a) * v, { color: i % 3 ? 0xb890ff : 0xffffff, life: rnd(0.25, 0.7), len: 0.03, gravity: 9 * s }); }
      for (let i = 0; i < 10; i++) fx.smoke.add(x + rnd(-0.3, 0.3), y + rnd(0.1, 1.2) * s, z + rnd(-0.3, 0.3), rnd(-0.4, 0.4), rnd(0.5, 1.4) * s, rnd(-0.4, 0.4), { color: 0x3a3444, size: 0.25, end: 1.1, life: rnd(0.9, 1.6), alpha: 0.4, drag: 1.5, soft: true });
      if (e.z < 30 || s < 0) { fx.wave(x, y + 0.05 * s, z, 3.4, 0.4, null, 0x9a5cff); fx.decal(x, y, z, 0, s, 0, 1.9, true); }
      if (fx.quakes) fx.quakes.push({ x, z, k: 1.1 });
    }
  }

  RH.stormView = function (view, game, dt) {
    if (view.stormScene !== view.scene) { view.stormScene = view.scene; view.storms = []; }
    const list = view.storms;
    for (const e of game.events) {
      if (e.type === 'stormat') {
        let s = list.find((q) => q.free);
        // The one it was over died: the same cloud moves on.
        const same = list.find((q) => !q.free && q.by === e.by && q.hitT < 0);
        if (same) { same.id = e.id; same.t = 0.7; same.T = e.t + 0.7; same.s = game.players[e.id].inv ? -1 : 1; continue; }
        if (!s) list.push(s = new Storm(view));
        s.start(view, game, e);
      } else if (e.type === 'bolt') {
        let s = list.find((q) => !q.free && q.id === e.id && q.by === e.by && q.hitT < 0);
        if (!s) { s = list.find((q) => q.free); if (!s) list.push(s = new Storm(view)); s.start(view, game, { id: e.id, by: e.by, t: 0.1 }); s.t = 0.8; }
        s.strike(view, game, e);
      } else if (e.type === 'stormoff') {
        const s = list.find((q) => !q.free && q.by === e.by && q.hitT < 0);
        if (s) s.end = Math.max(s.end, 0.001);
      } else if (e.type === 'storm') {
        // Let go: a wisp shoots up out of the hand.
        const M = RH.M, up = game.players[e.id].inv ? -1 : 1, x = e.x * M, y = e.z * M, z = e.y * M;
        view.fx.over = 0;
        for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU * 2.5; view.fx.glows.add(x + Math.cos(a) * 0.35, y + (0.9 + i * 0.05) * up, z + Math.sin(a) * 0.35, -Math.sin(a), rnd(2.5, 5) * up, Math.cos(a), { color: i % 3 ? 0xb890ff : 0xffffff, size: 0.09, end: 0.01, life: 0.6, drag: 1 }); }
        view.fx.light(x, y + 1.4 * up, z, 0xa070ff, 40, 0.3);
      }
    }
    for (const s of list) if (!s.free) s.step(view, game, dt);
  };

  // ---- sounds ----
  if (RH.Sound) {
    const S = RH.Sound.prototype, orig = S.consume;
    const LS = {
      storm(v, pan, dl) { this.wet = 0.3; this.hiss(0.22 * v, 0.5, 1800, 'bandpass', pan, 1.2, dl); this.tone(0.1 * v, 0.45, 220, 880, 'triangle', pan, dl, 0.05); for (let i = 0; i < 6; i++) this.hiss(0.12 * v, 0.03, 3000 + Math.random() * 3000, 'bandpass', pan, 5, dl + Math.random() * 0.4); },
      stormat(v, pan, dl, e) { this.wet = 0.6; const T = (e.t || 1) + 0.3; this.tone(0.4 * v, T, 46, 34, 'sawtooth', pan, dl, 0.4); this.hiss(0.42 * v, T, 190, 'lowpass', pan, 0, dl); for (let i = 0; i < 9; i++) this.hiss(0.14 * v, 0.03, 2600 + Math.random() * 4000, 'bandpass', pan, 6, dl + Math.pow(Math.random(), 0.6) * T); },
      bolt(v, pan, dl) {
        // The crack first, tearing down, then the thunder rolling away.
        this.wet = 0.75;
        this.hiss(1 * v, 0.07, 7000, 'lowpass', pan, 0, dl); this.hiss(0.7 * v, 0.22, 3400, 'bandpass', pan, 0.8, dl + 0.01); this.tone(0.5 * v, 0.16, 1500, 90, 'sawtooth', pan, dl);
        this.tone(0.95 * v, 1.3, 74, 24, 'sine', pan, dl + 0.02); this.hiss(0.85 * v, 1.8, 420, 'lowpass', pan, 0, dl + 0.04);
        for (let i = 0; i < 4; i++) this.hiss((0.5 - i * 0.1) * v, 0.5, 260 - i * 35, 'lowpass', pan, 0, dl + 0.45 + i * 0.32 + Math.random() * 0.1);
      },
      stormno(v, pan) { this.tone(0.07 * v, 0.07, 240, 200, 'square', pan); this.tone(0.06 * v, 0.09, 180, 150, 'square', pan, 0.09); },
    };
    S.consume = function (events, width, quiet, ids, game) {
      orig.call(this, events, width, quiet, ids, game);
      if (!this.ctx || !this.on || !game) return;
      const ear = ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const e of events) {
        const fn = LS[e.type];
        if (!fn || (e.type === 'stormno' && ids && !ids.includes(e.id))) continue;
        let v = quiet ? 0.2 : 1, pan = 0, dl = 0;
        this.mf = 0; this.wet = 0.2;
        if (ear && e.id !== ear.id) { const s = RH.spatial(e, ear, e.type === 'bolt' ? RH.audioRange.huge : RH.audioRange.loud, null, false); v *= s.gain; pan = s.pan; dl = s.delay; this.mf = s.mf; }
        if (v > 0) fn.call(this, v, pan, dl, e);
      }
    };
  }

  // ---- HUD ----
  if (RH.Hud) {
    const H = RH.Hud.prototype, consume = H.consume, update = H.update;
    H.consume = function (game, names) {
      consume.call(this, game, names);
      for (const e of game.events) for (const pane of this.panes) {
        const say = (t, s) => { pane.toast = t; pane.toastT = s; pane.toastFor = t; pane.toastTier = RH.rarityOf('storm'); };
        if (e.type === 'stormno' && e.id === pane.id) say(e.left > 0 ? `Lightning  ·  ready in ${Math.ceil(e.left)}s` : 'Lightning  ·  nobody to strike', 1.2);
        else if (e.type === 'stormat' && e.id === pane.id) say(e.by === pane.id ? 'Your own cloud gathers over you' : 'A cloud gathers over you', 1.4);
        else if (e.type === 'bolt') {
          if (e.id === pane.id) {
            pane.zap = 1;
            this.banner(pane, 'Lightning', e.by === pane.id ? `It picked you · -${e.pct}%` : `${names[e.by] || ''} called it down · -${e.pct}%`, 1.8);
          } else if (e.by === pane.id) say(`Lightning strikes ${names[e.id] || ''}  ·  -${e.pct}%`, 2.4);
        }
      }
    };
    H.update = function (game, view, dt) {
      update.call(this, game, view, dt);
      view.ownStorm = this.panes.length === 1 ? this.panes[0].id : -1;
      for (const pane of this.panes) {
        if (!(pane.zap > 0) && !pane.zapEl) continue;
        if (!pane.zapEl) { pane.zapEl = document.createElement('div'); pane.zapEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5;background:radial-gradient(circle at 50% 40%, rgba(244,238,255,.95) 0%, rgba(190,150,255,.7) 45%, rgba(90,30,190,.75) 100%);opacity:0'; pane.node.appendChild(pane.zapEl); }
        pane.zap = Math.max(0, pane.zap - dt * 1.5);
        // White at once, a second flicker, then violet edges draining away.
        const t = 1 - pane.zap, o = pane.zap <= 0 ? 0 : t < 0.1 ? 0.85 : t < 0.2 ? 0.25 : t < 0.3 ? 0.6 : 0.5 * pane.zap;
        pane.zapEl.style.opacity = o.toFixed(2);
      }
    };
  }
})(globalThis.RH = globalThis.RH || {});
