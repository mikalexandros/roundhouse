// Every sound is synthesised, so the page ships no audio files.
// With one player on screen, sounds sit around that player: direction, distance, walls between.
(function (RH) {
  'use strict';

  // Sounds a player makes with their own body or gun, heard dead centre by that player.
  const OWN = new Set(['shot', 'step', 'rung', 'stance', 'jump', 'land', 'reload', 'dash', 'switch', 'dry', 'charge', 'empty', 'knolready', 'knolhit', 'pickup', 'splash', 'stroke', 'gulp', 'drowning', 'flip', 'soft', 'spring']);
  // Worth a line-of-sight check: heard through a wall, these go dull.
  // ---- distance audio: one curve for every world sound ----
  // ref = distance (units, 40 = 1 m) where a sound is at -6 dB, max = where it is gone.
  const RANGE = {
    quiet: { ref: 300, max: 1000 },    // steps, reloads, pickups, charge-ups: ~8 m clear, gone by 25 m
    normal: { ref: 800, max: 4000 },   // guns: clear to ~25 m, faint at 60 m, gone at 100 m
    loud: { ref: 1600, max: 12000 },   // explosions, launcher, Knol blast, tank gun: gone at 300 m
    huge: { ref: 3200, max: 24000 },   // jets, the Leader: carries over the whole base
  };
  const QUIET = new Set(['soft', 'spring', 'step', 'rung', 'stance', 'jump', 'land', 'dash', 'reload', 'switch', 'dry', 'empty', 'pickup', 'charge', 'knolready', 'knolhit', 'clink', 'link', 'bleed', 'hop', 'creak', 'bonk', 'hit', 'death', 'kaahtick', 'kaahdrop', 'smilegrowl', 'splash', 'stroke', 'gulp', 'drowning', 'splish']);
  const LOUD = new Set(['looseland', 'looseoff', 'explosion', 'flashbang', 'slate', 'cartcrash', 'vent', 'break', 'screencrack', 'surgewarn', 'surge']);
  const HUGE = new Set(['ferryhorn', 'breach', 'ferryland', 'tidestage', 'gravstage', 'gravwarn', 'gravslam', 'gravlean', 'gravturn']);
  const LOUDGUN = new Set(['launcher', 'quad', 'drek', 'knol', 'rifle', 'shotgun', 'revolver']);
  function soundClass(ev) {
    if (!ev) return 'normal';
    if (ev.type === 'shot') return LOUDGUN.has(ev.weapon) ? 'loud' : 'normal';
    if (QUIET.has(ev.type)) return 'quiet';
    if (LOUD.has(ev.type)) return 'loud';
    if (HUGE.has(ev.type)) return 'huge';
    return 'normal';
  }
  // Loudness 0..1 at distance d: inverse-square-ish near, eased to exactly 0 at max.
  function falloff(d, cls) {
    const R = typeof cls === 'object' ? cls : (RANGE[cls] || RANGE.normal);
    if (d >= R.max) return 0;
    const k = d / R.max;
    return (1 / (1 + (d / R.ref) * (d / R.ref))) * (1 - k * k);
  }
  // Listener-relative placement for any world position: 3D distance, pan, lowpass, delay.
  function spatial(src, ear, cls, game, occlude) {
    const R = typeof cls === 'object' ? cls : (RANGE[cls] || RANGE.normal);
    const dx = src.x - ear.x, dy = src.y - ear.y, dz = (src.z || 0) - (ear.z || 0);
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const rel = RH.wrapAngle(Math.atan2(dy, dx) - ear.aim);
    const side = Math.sin(rel), front = Math.cos(rel);
    let gain = falloff(d, R);
    // Far is dull: the lowpass closes from 20 kHz near to ~350 Hz at the edge of hearing.
    const k = Math.min(1, d / R.max);
    let mf = d > R.ref * 0.4 ? 20000 * Math.pow(350 / 20000, Math.sqrt(k)) : 0;
    if (front < 0) { gain *= 1 + 0.3 * front; mf = Math.min(mf || 20000, 4500 + 7000 * (1 + front)); }
    if (gain > 0 && occlude && game && d > 60 && game.clear3 && !game.clear3(ear.x, ear.y, ear.inv ? RH.eyeZ(ear) : (ear.z || 0) + RH.EYE, src.x, src.y, (src.z || 0) + 40)) {
      gain *= 0.4; mf = Math.min(mf || 20000, 900);
    }
    if (RH.audioLog) RH.audioLog.push({ type: src.type, cls: typeof cls === 'string' ? cls : 'custom', m: +(d / 40).toFixed(1), gain: +gain.toFixed(4), mf: Math.round(mf) });
    return { pan: side * 0.85 * Math.min(1, d / 120), gain, mf: mf > 15000 ? 0 : mf, d, delay: Math.min(1.2, d / 40 / 340) };
  }
  RH.audioRange = RANGE; RH.soundClass = soundClass; RH.falloff = falloff; RH.spatial = spatial;
  const OCCLUDE = new Set(['shot', 'step', 'rung', 'stance', 'land', 'jump', 'reload', 'dash', 'charge', 'explosion', 'dry']);

  // No sound rings on for longer than this (seconds), and none is left buzzing or shrill:
  // long envelopes are cut short, harsh waves are rounded off, the top end is capped.
  const MAX_DECAY = 1.0, MAX_ATTACK = 0.25, CEILING = 7000, MAX_WET = 0.3;

  class Sound {
    constructor() {
      this.ctx = null;
      this.on = true;
      this.motors = [];
      this.reloads = [[], [], [], []];
      // Placement of the sound being made: pan, muffle cutoff (0 = open), reverb send.
      this.pan = 0; this.mf = 0; this.wet = 0.08;
      this.track = null;
    }

    // Must be called from a click or key press.
    wake() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          const c = this.ctx = new AC({ latencyHint: 'interactive' });
          this.out = c.createDynamicsCompressor();
          this.out.threshold.value = -16; this.out.knee.value = 10; this.out.ratio.value = 4;
          this.out.attack.value = 0.002; this.out.release.value = 0.16;
          this.gain = c.createGain();
          this.gain.gain.value = 0.5;
          // Head under water (the cinema's flood): the whole mix closes down through this.
          this.under = c.createBiquadFilter();
          this.under.type = 'lowpass'; this.under.frequency.value = 20000; this.under.Q.value = 0.4;
          this.out.connect(this.under);
          this.under.connect(this.gain);
          this.gain.connect(c.destination);
          const len = c.sampleRate;
          this.noise = c.createBuffer(1, len, len);
          const d = this.noise.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          // A short stone-yard room: shots and blasts ring off the walls a little.
          try {
            const n = Math.floor(c.sampleRate * 0.7), ir = c.createBuffer(2, n, c.sampleRate);
            for (let ch = 0; ch < 2; ch++) {
              const b = ir.getChannelData(ch);
              for (let i = 0; i < n; i++) {
                const k = i / n;
                b[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 2.6) * (i < c.sampleRate * 0.012 ? i / (c.sampleRate * 0.012) : 1);
              }
            }
            this.verb = c.createConvolver();
            this.verb.buffer = ir;
            const tone = c.createBiquadFilter();
            tone.type = 'lowpass'; tone.frequency.value = 3200;
            const back = c.createGain(); back.gain.value = 0.5;
            this.verb.connect(tone); tone.connect(back); back.connect(this.out);
          } catch (e) { this.verb = null; }
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
      } catch (e) { this.ctx = null; }
    }

    env(vol, attack, decay, pan, delay) {
      const c = this.ctx;
      attack = Math.min(attack, MAX_ATTACK);
      decay = Math.min(decay, MAX_DECAY);
      const t = c.currentTime + (delay || 0);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
      let tail = g;
      // Muffled by distance or walls, else a soft ceiling so nothing is shrill.
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = this.mf > 0 ? Math.min(this.mf, CEILING) : CEILING; f.Q.value = 0.5;
      tail.connect(f); tail = f;
      if (c.createStereoPanner) {
        const p = c.createStereoPanner();
        p.pan.value = RH.clamp(pan == null ? this.pan : pan, -0.9, 0.9);
        tail.connect(p); tail = p;
      }
      tail.connect(this.out);
      const wet = Math.min(this.wet, MAX_WET);
      let send = null;
      if (this.verb && wet > 0.001) {
        send = c.createGain();
        send.gain.value = wet;
        tail.connect(send); send.connect(this.verb);
      }
      // done: for the source's onended. Unhooks the finished sound at once, rather than whenever the browser
      // gets round to it: a long burst of fire makes hundreds of them.
      const done = () => { tail.disconnect(); if (send) send.disconnect(); };
      return { g, t, dec: decay, end: t + attack + decay + 0.02, done };
    }

    hiss(vol, decay, freq, type, pan, q, delay) {
      const e = this.env(vol, 0.002, decay, pan, delay);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      const f = this.ctx.createBiquadFilter();
      f.type = type || 'lowpass';
      // A bright hiss is the ugliest part of a noise burst: keep it to a soft shush.
      f.frequency.value = f.type === 'highpass' ? Math.min(freq, 2800) : freq;
      if (q) f.Q.value = q;
      src.connect(f); f.connect(e.g);
      src.start(e.t, Math.random() * 0.4);
      src.stop(e.end);
      src.onended = e.done;
      if (this.track) this.track.push(src);
    }

    tone(vol, decay, from, to, type, pan, delay, attack) {
      const e = this.env(vol, attack || 0.003, decay, pan, delay);
      const o = this.ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(from, e.t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, to), e.t + e.dec);
      if (o.type === 'sawtooth' || o.type === 'square') {
        // Round the buzzing harmonics off, so the body stays and the rasp goes.
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = RH.clamp(Math.max(from, to) * 2.5, 300, 2400); lp.Q.value = 0.3;
        o.connect(lp); lp.connect(e.g);
      } else o.connect(e.g);
      o.start(e.t);
      o.stop(e.end);
      o.onended = e.done;
      if (this.track) this.track.push(o);
    }

    // One engine per player, running while their Knol-powerblast reloads.
    motor(i) {
      if (this.motors[i]) return this.motors[i];
      const c = this.ctx;
      const low = c.createOscillator(), sub = c.createOscillator(), beat = c.createOscillator();
      low.type = 'sawtooth'; sub.type = 'square'; beat.type = 'square';
      const rasp = c.createBufferSource(), band = c.createBiquadFilter(), grit = c.createGain();
      rasp.buffer = this.noise; rasp.loop = true;
      band.type = 'bandpass'; band.Q.value = 1.4; grit.gain.value = 0.5;
      // The beat chops the tone into firing strokes.
      const chop = c.createGain(), depth = c.createGain(), muffle = c.createBiquadFilter(), vol = c.createGain();
      chop.gain.value = 0.62; depth.gain.value = 0.38; muffle.type = 'lowpass'; vol.gain.value = 0;
      low.connect(chop); sub.connect(chop); rasp.connect(band); band.connect(grit); grit.connect(chop);
      beat.connect(depth); depth.connect(chop.gain);
      chop.connect(muffle); muffle.connect(vol);
      let pan = null;
      if (c.createStereoPanner) { pan = c.createStereoPanner(); vol.connect(pan); pan.connect(this.out); } else vol.connect(this.out);
      for (const n of [low, sub, beat, rasp]) n.start();
      return (this.motors[i] = { low, sub, beat, band, muffle, vol, pan });
    }

    // One jet roar per player: a rushing noise through a lowpass with a low rumble, up while the jetpack burns.
    jetVoice(i) {
      if (!this.jets) this.jets = [];
      if (this.jets[i]) return this.jets[i];
      const c = this.ctx;
      const src = c.createBufferSource(), lp = c.createBiquadFilter(), vol = c.createGain();
      src.buffer = this.noise; src.loop = true;
      lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.8; vol.gain.value = 0;
      const rum = c.createOscillator(), rg = c.createGain();
      rum.type = 'triangle'; rum.frequency.value = 52; rg.gain.value = 0.35;
      src.connect(lp); lp.connect(vol); rum.connect(rg); rg.connect(vol);
      let pan = null;
      if (c.createStereoPanner) { pan = c.createStereoPanner(); vol.connect(pan); pan.connect(this.out); } else vol.connect(this.out);
      src.start(); rum.start();
      return (this.jets[i] = { lp, vol, pan, rum });
    }

    // One whine per player for a minigun's barrels: a motor note, its fifth, and the wind of the barrels chopping by.
    spinVoice(i) {
      if (!this.spins) this.spins = [];
      if (this.spins[i]) return this.spins[i];
      const c = this.ctx, lo = c.createOscillator(), hi = c.createOscillator(), src = c.createBufferSource(), band = c.createBiquadFilter(), lp = c.createBiquadFilter(), gl = c.createGain(), gh = c.createGain(), gn = c.createGain(), vol = c.createGain();
      lo.type = 'sawtooth'; hi.type = 'triangle'; src.buffer = this.noise; src.loop = true;
      band.type = 'bandpass'; band.Q.value = 2.2; lp.type = 'lowpass'; lp.frequency.value = 1500;
      gl.gain.value = 0.3; gh.gain.value = 0.42; gn.gain.value = 0.7; vol.gain.value = 0;
      lo.connect(gl); hi.connect(gh); src.connect(band); band.connect(gn);
      for (const g of [gl, gh, gn]) g.connect(lp);
      lp.connect(vol);
      let pan = null;
      if (c.createStereoPanner) { pan = c.createStereoPanner(); vol.connect(pan); pan.connect(this.out); } else vol.connect(this.out);
      lo.start(); hi.start(); src.start();
      return (this.spins[i] = { lo, hi, band, lp, vol, pan });
    }

    whine(game, ids, ear, live) {
      const t = this.ctx.currentTime;
      for (const p of game.players) {
        const k = live && p.alive && !(p.veh >= 0) ? p.spin || 0 : 0;
        if (!k && !(this.spins && this.spins[p.id])) continue;
        const s = this.spinVoice(p.id), mine = ids.includes(p.id);
        let pan = 0, far = 1, mf = 0;
        if (ear && !mine) { const q = this.place(p, ear, game, true, { ref: 300, max: 1500 }); pan = q.pan; far = q.gain; mf = q.mf; }
        const f = 48 + 190 * k;
        s.lo.frequency.setTargetAtTime(f, t, 0.03); s.hi.frequency.setTargetAtTime(f * 3, t, 0.03); s.band.frequency.setTargetAtTime(300 + 1100 * k, t, 0.04);
        s.lp.frequency.setTargetAtTime(Math.min(mf || 9000, 500 + 1500 * k), t, 0.05);
        s.vol.gain.setTargetAtTime((mine ? 0.075 : 0.12 * far) * Math.sqrt(k), t, 0.03);
        if (s.pan) s.pan.pan.setTargetAtTime(pan, t, 0.1);
      }
      if (this.spins) for (let i = game.players.length; i < this.spins.length; i++) if (this.spins[i]) this.spins[i].vol.gain.setTargetAtTime(0, t, 0.03);
    }

    engines(game, ids, width, running) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const ear = ids.length === 1 ? game.players[ids[0]] : null;
      this.sea(game, ear, this.on && running && ids.length > 0);
      this.whine(game, ids, ear, this.on && running && ids.length > 0);
      if (game.plumb) this.storms(game, this.on && running && ids.length > 0);
      for (const p of game.players) {
        const on = this.on && running && ids.length > 0 && p.alive && p.jetOn;
        if (!on && !(this.jets && this.jets[p.id])) continue;
        const j = this.jetVoice(p.id), mine = ids.includes(p.id);
        let pan = 0, far = 1;
        if (ear && !mine) { const s = this.place(p, ear, game, true, { ref: 400, max: 2200 }); pan = s.pan; far = s.gain; }
        const flick = 0.85 + Math.random() * 0.3;
        j.vol.gain.setTargetAtTime(on ? (mine ? 0.09 : 0.16 * far) * flick : 0, t, on ? 0.05 : 0.03);
        j.lp.frequency.setTargetAtTime(on ? 700 + Math.random() * 500 : 300, t, 0.04);
        j.rum.frequency.setTargetAtTime(48 + Math.random() * 10, t, 0.05);
        if (j.pan) j.pan.pan.setTargetAtTime(pan, t, 0.1);
      }
      // Seats this game does not have go quiet too.
      if (this.jets) for (let i = game.players.length; i < this.jets.length; i++) if (this.jets[i]) this.jets[i].vol.gain.setTargetAtTime(0, t, 0.03);
      for (const p of game.players) {
        const on = this.on && running && ids.length > 0 && p.alive && p.blaster && p.blastCool > 0;
        if (!on && !this.motors[p.id]) continue;
        const m = this.motor(p.id);
        // Revs climb as the charge comes back, after a short cough on starting.
        const k = on ? RH.clamp(1 - p.blastCool / p.blastTotal, 0, 1) : 0;
        const catching = Math.min(1, k * 9);
        const freq = 34 + catching * 14 + k * k * 120;
        m.low.frequency.setTargetAtTime(freq, t, 0.05);
        m.sub.frequency.setTargetAtTime(freq * 0.5, t, 0.05);
        m.beat.frequency.setTargetAtTime(7 + catching * 5 + k * k * 34, t, 0.05);
        m.band.frequency.setTargetAtTime(freq * 7, t, 0.05);
                const mine = ids.includes(p.id);
        let pan = RH.clamp(p.x / (width / 2) * 0.7, -0.8, 0.8), far = 1;
        let mfar = 0;
        if (ear && !mine) { const s = this.place(p, ear, game, true, { ref: 320, max: 1400 }); pan = s.pan; far = s.gain; mfar = s.mf; }
        else if (ear) pan = 0;
        m.muffle.frequency.setTargetAtTime(mfar ? Math.min(320 + k * 1500, mfar) : 320 + k * 1500, t, 0.05);
        m.vol.gain.setTargetAtTime(on ? (mine ? 0.13 : 0.09 * far) * (0.7 + k * 0.5) : 0, t, on ? 0.04 : 0.02);
        if (m.pan) m.pan.pan.setTargetAtTime(pan, t, 0.1);
      }
    }

    // The sea falling in through the screen: a low roar and the hiss of spray over it, looped. Each layer
    // plays two spans of the noise at odd speeds, so no repeat can be heard.
    pourVoice() {
      if (this.pour) return this.pour;
      const c = this.ctx, vol = c.createGain(), dull = c.createBiquadFilter(), layers = [];
      vol.gain.value = 0; dull.type = 'lowpass'; dull.frequency.value = 6000;
      for (const [type, freq, q, k, rates] of [['lowpass', 260, 0.6, 1, [0.5, 0.37]], ['bandpass', 1500, 0.5, 0.4, [1, 0.83]]]) {
        const f = c.createBiquadFilter(), g = c.createGain();
        f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = k;
        for (const rate of rates) {
          const src = c.createBufferSource();
          src.buffer = this.noise; src.loop = true; src.playbackRate.value = rate;
          src.connect(f); src.start(0, rate * 0.6);
        }
        f.connect(g); g.connect(dull);
        layers.push({ f, g });
      }
      dull.connect(vol);
      let pan = null;
      if (c.createStereoPanner) { pan = c.createStereoPanner(); vol.connect(pan); pan.connect(this.out); } else vol.connect(this.out);
      return (this.pour = { vol, dull, pan, low: layers[0], high: layers[1] });
    }

    // Every frame: how loud the pour is from here, what a surge does to it, and the mix under water.
    sea(game, ear, on) {
      const t = this.ctx.currentTime, T = RH.tide, wet = !!(T && on && game.tideOn && game.tideOn() && game.time > T.BREACH);
      const head = wet && ear && ear.alive && (ear.z || 0) + RH.eyeOf(ear) < game.waterLevel() - 1;
      if (this.under) this.under.frequency.setTargetAtTime(head ? 420 : 20000, t, head ? 0.05 : 0.09);
      if (!wet && !this.pour) return;
      const V = this.pourVoice();
      if (!wet) { V.vol.gain.setTargetAtTime(0, t, 0.05); return; }
      let pan = 0, far = 0.5, mf = 0;
      if (ear) {
        const s = this.place({ x: 0, y: T.SCREEN.y - 40, z: 70 }, ear, game, false, { ref: 560, max: 3200 });
        pan = s.pan; far = s.gain; mf = s.mf;
      }
      // A surge: the water draws back first (thinner, higher), then comes in with everything it has.
      const s = T.surge(game.time), run = s && s.u !== undefined ? Math.sin(Math.PI * Math.min(1, s.u * 0.9 + 0.1)) : 0, suck = s && !run ? s.warn : 0;
      const start = RH.clamp((game.time - T.BREACH) * 2, 0, 1);
      V.vol.gain.setTargetAtTime((0.3 + 0.12 * T.heat(game.time) + 0.5 * run - 0.2 * suck) * far * start, t, 0.08);
      V.low.f.frequency.setTargetAtTime(260 + 320 * run - 110 * suck, t, 0.1);
      V.high.f.frequency.setTargetAtTime(1500 + 700 * suck - 500 * run, t, 0.1);
      V.dull.frequency.setTargetAtTime(mf ? Math.min(6000, mf) : 6000, t, 0.1);
      if (V.pan) V.pan.pan.setTargetAtTime(pan, t, 0.1);
    }

    // Plumb: the two storms turning, a very low wind that swells when gravity is about to do something.
    storms(game, on) {
      const t = this.ctx.currentTime, V = this.pourVoice(), s = game.gravState(), w = s.warn ? s.warn.k : 0, act = s.slam || s.lean ? 1 : 0;
      V.vol.gain.setTargetAtTime(on ? 0.13 + 0.05 * Math.sin(t * 0.31) + 0.2 * w + 0.14 * act : 0, t, 0.25);
      V.low.f.frequency.setTargetAtTime(110 + 26 * Math.sin(t * 0.17) + 160 * w * (s.warn && s.warn.up ? 1.6 : 1), t, 0.3);
      V.high.f.frequency.setTargetAtTime(420 + 110 * Math.sin(t * 0.23 + 2) + 700 * w, t, 0.3);
      V.dull.frequency.setTargetAtTime(1500 + 1500 * w, t, 0.3);
      if (V.pan) V.pan.pan.setTargetAtTime(0.35 * Math.sin(t * 0.09), t, 0.4);
    }

    // The ferry's horn: two brass reeds a rough third apart, a breath of steam, the pitch settling as the
    // pressure comes up and sagging as it goes, and the hall's far wall giving it back twice.
    horn(v, pan, long) {
      const c = this.ctx, t = c.currentTime + 0.01, end = t + long + 0.7;
      const g = c.createGain(), lp = c.createBiquadFilter();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.34 * v), t + 0.22);
      g.gain.setValueAtTime(Math.max(0.0002, 0.34 * v), t + long);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      lp.type = 'lowpass'; lp.Q.value = 0.7;
      const top = this.mf ? Math.min(this.mf, 1100) : 1100;
      lp.frequency.setValueAtTime(Math.min(top, 240), t);
      lp.frequency.linearRampToValueAtTime(top, t + 0.4);
      lp.frequency.linearRampToValueAtTime(Math.min(top, 300), end);
      for (const [f, k] of [[73, 0.5], [73.6, 0.35], [87.5, 0.42], [146.5, 0.14]]) {
        const o = c.createOscillator(), og = c.createGain();
        o.type = 'sawtooth'; og.gain.value = k;
        o.frequency.setValueAtTime(f * 0.94, t);
        o.frequency.linearRampToValueAtTime(f, t + 0.28);
        o.frequency.setValueAtTime(f, t + long);
        o.frequency.linearRampToValueAtTime(f * 0.9, end);
        o.connect(og); og.connect(g);
        o.start(t); o.stop(end + 0.02);
      }
      const air = c.createBufferSource(), af = c.createBiquadFilter(), ag = c.createGain();
      air.buffer = this.noise; air.loop = true; af.type = 'bandpass'; af.frequency.value = 520; af.Q.value = 0.8; ag.gain.value = 0.16;
      air.connect(af); af.connect(ag); ag.connect(g);
      air.start(t); air.stop(end + 0.02);
      g.connect(lp);
      const place = (gain, side, wait) => {
        const q = c.createGain(); q.gain.value = gain;
        let n = lp;
        if (wait) { const d = c.createDelay(1); d.delayTime.value = wait; lp.connect(d); n = d; }
        n.connect(q);
        if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = RH.clamp(side, -0.9, 0.9); q.connect(p); p.connect(this.out); } else q.connect(this.out);
        if (this.verb && !wait) { const w = c.createGain(); w.gain.value = 0.5; q.connect(w); w.connect(this.verb); }
      };
      place(1, pan, 0); place(0.3, -pan - 0.3, 0.27); place(0.16, pan + 0.4, 0.52);
    }

    // Plates and frames taking a load: a slow bend in pitch, with the grain of steel on steel.
    groan(v, pan, at, low) {
      this.tone(0.2 * v, 1, low, low * 0.7, 'sawtooth', pan, at, 0.25);
      this.tone(0.1 * v, 0.9, low * 2.7, low * 2.05, 'triangle', pan, at + 0.08, 0.2);
      this.hiss(0.1 * v, 0.8, low * 6, 'bandpass', pan, 6, at + 0.05);
    }

    // Where a sound at (src.x, src.y) sits for the listener: pan, loudness, muffle.
    place(src, ear, game, occlude, cls) {
      return spatial(src, ear, cls || soundClass(src), game, occlude);
    }

    // Cut the rest of a reload that was interrupted.
    stopReload(id) {
      const list = this.reloads[id];
      if (!list || !list.length) return;
      const t = this.ctx.currentTime;
      for (const n of list) { try { n.stop(t); } catch (e) { /* already done */ } }
      list.length = 0;
    }

    // Mag out, mag in, slide or bolt, timed to each gun's reload.
    reloadSteps(weapon, v, long) {
      const out = (t) => { this.hiss(0.2 * v, 0.06, 1500, 'bandpass', null, 5, t); this.tone(0.06 * v, 0.04, 320, 180, 'square', null, t); };
      const into = (t) => { this.hiss(0.24 * v, 0.04, 2300, 'bandpass', null, 8, t); this.tone(0.1 * v, 0.05, 160, 90, 'sine', null, t); this.hiss(0.14 * v, 0.02, 4200, 'bandpass', null, 12, t + 0.03); };
      const slide = (t) => { this.hiss(0.16 * v, 0.07, 2800, 'bandpass', null, 3, t); this.hiss(0.26 * v, 0.02, 3400, 'bandpass', null, 14, t + 0.07); this.tone(0.07 * v, 0.03, 1400, 900, 'square', null, t + 0.07); };
      const shell = (t) => { this.hiss(0.18 * v, 0.03, 2600, 'bandpass', null, 10, t); this.tone(0.06 * v, 0.04, 520, 380, 'triangle', null, t); };
      const pump = (t) => { this.hiss(0.22 * v, 0.08, 1300, 'bandpass', null, 2, t); this.hiss(0.3 * v, 0.025, 2400, 'bandpass', null, 10, t + 0.13); this.tone(0.1 * v, 0.04, 260, 140, 'square', null, t + 0.13); };
      if (weapon === 'shotgun') {
        for (let i = 0; i < 5; i++) shell(long * (0.12 + i * 0.14));
        pump(long * 0.86);
      } else if (weapon === 'rifle') {
        slide(long * 0.05); out(long * 0.3); into(long * 0.6); slide(long * 0.84);
      } else if (weapon === 'revolver') {
        // The latch, the cylinder out, six empties on the floor, the loader home, and shut with a flick.
        const tick = (t, f) => { this.hiss(0.2 * v, 0.018, f, 'bandpass', null, 12, t); this.tone(0.06 * v, 0.02, f * 0.4, f * 0.3, 'square', null, t); };
        tick(long * 0.08, 3000); this.hiss(0.16 * v, 0.06, 1700, 'bandpass', null, 4, long * 0.12);
        for (let i = 0; i < 6; i++) this.tone(0.045 * v, 0.07, 2500 + ((i * 371) % 900), 2300 + ((i * 371) % 900), 'triangle', null, long * 0.33 + 0.2 + i * 0.045 + (i % 2) * 0.02);
        into(long * 0.64); for (let i = 0; i < 4; i++) tick(long * 0.76 + i * 0.035, 3600); slide(long * 0.86);
      } else if (weapon === 'crossbow') {
        // The string creaks back until it catches; a bolt drops in the groove.
        for (let i = 0; i < 7; i++) this.tone(0.035 * v, 0.05, 210 + i * 26, 230 + i * 28, 'sawtooth', null, long * (0.25 + i * 0.037));
        this.hiss(0.26 * v, 0.025, 2100, 'bandpass', null, 9, long * 0.53); this.tone(0.1 * v, 0.04, 420, 260, 'square', null, long * 0.53);
        this.hiss(0.12 * v, 0.05, 3300, 'bandpass', null, 6, long * 0.78);
      } else if (weapon === 'mini') {
        // The box unhooked and off, a full one hung on, the belt rattled in, the feeder shut.
        out(long * 0.14); this.hiss(0.18 * v, 0.12, 1100, 'bandpass', null, 2, long * 0.2); this.tone(0.14 * v, 0.09, 130, 70, 'sine', null, long * 0.62); into(long * 0.63);
        for (let i = 0; i < 6; i++) shell(long * 0.7 + i * 0.05);
        slide(long * 0.86);
      } else if (weapon === 'quad') {
        // Swung open, four bombs dropped home one after the other, shut with a clank.
        out(long * 0.12); this.hiss(0.16 * v, 0.24, 900, 'bandpass', null, 1.5, long * 0.14);
        for (let i = 0; i < 4; i++) { const t = long * (0.3 + i * 0.12); this.tone(0.13 * v, 0.07, 240 - i * 14, 96, 'sine', null, t); this.hiss(0.13 * v, 0.03, 1700 + i * 160, 'bandpass', null, 4, t + 0.01); }
        slide(long * 0.84);
      } else if (weapon === 'launcher') {
        this.hiss(0.2 * v, 0.3, 900, 'bandpass', null, 1.5, long * 0.25); into(long * 0.62); slide(long * 0.85);
      } else {
        out(long * 0.14); into(long * 0.56); slide(long * 0.84);
      }
    }

    shot(weapon, v, own) {
      // Your own gun has weight under it; others crack and fade with distance.
      if (own && weapon !== 'crossbow') this.tone(0.22 * v, 0.09, 110, 42, 'sine');
      // The deepest of the hand guns, with the yard answering.
      if (weapon === 'revolver') { this.hiss(0.6 * v, 0.17, 2300, 'lowpass'); this.tone(0.42 * v, 0.17, 185, 40, 'square'); this.tone(0.26 * v, 0.28, 74, 34, 'sine'); this.hiss(0.2 * v, 0.014, 6800, 'highpass'); this.hiss(0.12 * v, 0.42, 700, 'lowpass', null, 0, 0.07); return; }
      // Twenty of these a second run together into one tearing roar.
      if (weapon === 'mini') { this.hiss(0.27 * v, 0.05, 3000, 'lowpass'); this.tone(0.17 * v, 0.045, 230 + Math.random() * 26, 62, 'square'); this.hiss(0.08 * v, 0.009, 6800, 'highpass'); return; }
      if (weapon === 'burst') { this.hiss(0.34 * v, 0.06, 4400, 'lowpass'); this.tone(0.2 * v, 0.055, 310, 76, 'square'); this.hiss(0.15 * v, 0.01, 7800, 'highpass'); this.hiss(0.06 * v, 0.14, 1300, 'lowpass', null, 0, 0.04); return; }
      // A thrum of the string and a whisper.
      if (weapon === 'crossbow') { this.tone(0.24 * v, 0.13, 165, 118, 'triangle'); this.tone(0.1 * v, 0.2, 330, 300, 'sine'); this.hiss(0.2 * v, 0.03, 1500, 'bandpass', null, 5); this.hiss(0.08 * v, 0.16, 3600, 'bandpass', null, 1.5, 0.02); return; }
      if (weapon === 'pistol') { this.hiss(0.36 * v, 0.09, 2800, 'lowpass'); this.tone(0.2 * v, 0.07, 280, 70, 'square'); this.hiss(0.14 * v, 0.012, 6500, 'highpass'); }
      else if (weapon === 'smg') { this.hiss(0.28 * v, 0.055, 3600, 'lowpass'); this.tone(0.13 * v, 0.045, 340, 90, 'square'); this.hiss(0.1 * v, 0.01, 7000, 'highpass'); }
      else if (weapon === 'ar') { this.hiss(0.4 * v, 0.09, 4000, 'lowpass'); this.tone(0.22 * v, 0.07, 260, 60, 'square'); this.hiss(0.15 * v, 0.012, 7600, 'highpass'); this.hiss(0.07 * v, 0.2, 1100, 'lowpass', null, 0, 0.05); }
      else if (weapon === 'shotgun') { this.hiss(0.72 * v, 0.26, 1500, 'lowpass'); this.tone(0.42 * v, 0.2, 140, 38, 'sawtooth'); this.hiss(0.2 * v, 0.02, 5000, 'highpass'); }
      else if (weapon === 'rifle') { this.hiss(0.62 * v, 0.2, 4400, 'lowpass'); this.tone(0.36 * v, 0.15, 210, 44, 'square'); this.hiss(0.22 * v, 0.015, 8000, 'highpass'); this.hiss(0.14 * v, 0.4, 900, 'lowpass', null, 0, 0.08); }
      // Four hollow thumps so close together that they are one, and four little motors catching.
      else if (weapon === 'quad') { for (let i = 0; i < 4; i++) { const t = i * 0.013; this.tone(0.17 * v, 0.17, 175 - i * 13, 52, 'square', null, t); this.hiss(0.16 * v, 0.06, 1500 + i * 420, 'bandpass', null, 1.6, t); } this.hiss(0.4 * v, 0.26, 850, 'lowpass'); this.hiss(0.14 * v, 0.55, 3100, 'bandpass', null, 0.8, 0.05); this.tone(0.24 * v, 0.24, 82, 36, 'sine'); }
      else if (weapon === 'launcher') { this.hiss(0.42 * v, 0.38, 700, 'lowpass'); this.tone(0.3 * v, 0.3, 110, 50, 'sawtooth'); this.hiss(0.16 * v, 0.5, 2400, 'bandpass', null, 0.7, 0.04); }
      else if (weapon === 'knol') { this.hiss(1 * v, 0.6, 900, 'lowpass'); this.tone(0.8 * v, 0.7, 170, 24, 'sawtooth'); this.tone(0.6 * v, 0.9, 70, 22, 'sine'); this.tone(0.3 * v, 0.4, 1800, 130, 'square'); this.hiss(0.3 * v, 0.5, 5000, 'highpass'); }
      else if (weapon === 'ray') { this.tone(0.42 * v, 0.4, 1700, 90, 'sawtooth'); this.tone(0.3 * v, 0.5, 760, 50, 'square'); this.hiss(0.26 * v, 0.28, 6000, 'highpass'); this.tone(0.2 * v, 0.3, 90, 40, 'sine'); }
      // A wet pop: an eyeball leaving the barrel.
      else if (weapon === 'stay') { this.tone(0.24 * v, 0.08, 520, 140, 'sine'); this.hiss(0.24 * v, 0.06, 1400, 'bandpass', null, 2); this.tone(0.1 * v, 0.05, 1200, 600, 'triangle', null, 0.02); }
      // A swish of the arm.
      else if (weapon === 'bottle') { this.hiss(0.18 * v, 0.22, 900, 'bandpass', null, 1.2); }
      // An underarm bowl: a swish and the ball's lights chirping as it goes.
      else if (weapon === 'boogie') { this.hiss(0.16 * v, 0.25, 700, 'bandpass', null, 1); this.tone(0.06 * v, 0.06, 1600, 2400, 'square', null, 0.05); this.tone(0.05 * v, 0.06, 2400, 3200, 'square', null, 0.12); }
      // A ghost's wail that falls away, over the clack of bone on bone.
      else if (weapon === 'bone') { this.tone(0.2 * v, 0.5, 820, 210, 'sawtooth', null, 0, 0.03); this.tone(0.14 * v, 0.45, 1230, 330, 'triangle', null, 0.02, 0.03); this.hiss(0.2 * v, 0.03, 2400, 'bandpass', null, 9); this.hiss(0.16 * v, 0.03, 1900, 'bandpass', null, 9, 0.05); this.tone(0.16 * v, 0.12, 160, 60, 'sine'); }
      // A fat wet spit: the cheeks pop, the glob squelches out.
      // A cork out of a blocked drain: a hollow cough down the pipe, then everything behind it.
      else if (weapon === 'drek') { this.tone(0.42 * v, 0.2, 190, 44, 'sine'); this.tone(0.2 * v, 0.3, 92, 58, 'sawtooth', null, 0.02, 0.02); this.hiss(0.36 * v, 0.24, 420, 'bandpass', null, 1.6, 0.01); this.hiss(0.22 * v, 0.34, 900, 'bandpass', null, 2.4, 0.07); for (let i = 0; i < 4; i++) this.tone(0.1 * v, 0.07, 130 + i * 38 + Math.random() * 40, 290 + i * 50, 'sine', null, 0.16 + i * 0.075, 0.012); }
      else if (weapon === 'groen') { this.tone(0.3 * v, 0.12, 620, 110, 'sine'); this.hiss(0.32 * v, 0.1, 800, 'bandpass', null, 1.4); this.hiss(0.16 * v, 0.2, 380, 'bandpass', null, 3, 0.04); this.tone(0.14 * v, 0.1, 150, 420, 'sine', null, 0.1, 0.01); }
      // A howl that rises.
      else if (weapon === 'yeet') { this.tone(0.28 * v, 0.55, 380, 980, 'sawtooth', null, 0, 0.05); this.tone(0.18 * v, 0.5, 760, 1900, 'triangle', null, 0.03); this.hiss(0.22 * v, 0.3, 3000, 'bandpass', null, 1); }
    }

    // One dry bone knocking another: a short hollow click.
    bonk(v, pan, at, pitch) {
      this.tone(0.12 * v, 0.035, pitch, pitch * 0.8, 'triangle', pan, at);
      this.hiss(0.1 * v, 0.02, pitch * 1.4, 'bandpass', pan, 10, at);
    }

    // A round that passes close by snaps past the ear.
    // The Booget bomb's disco beat, beats from..to (123 a minute): four on the floor, open hats on
    // the off-beat, claps on two and four, an octave bass line and a stab every bar. Fades at the end.
    discoBeat(v, pan, from, to) {
      to = Math.min(to, from + 6);
      const b = 60 / 123, bass = [55, 110, 55, 110, 65.4, 130.8, 49, 98];
      for (let i = from; i < to; i++) {
        const at = 0.18 + i * b, fade = 1 - Math.max(0, i - to + 3) * 0.25;
        this.tone(0.55 * v * fade, 0.2, 140, 42, 'sine', pan, at);
        this.hiss(0.12 * v * fade, 0.07, 8000, 'highpass', pan, 0, at + b / 2);
        if (i % 2) this.hiss(0.22 * v * fade, 0.1, 1500, 'bandpass', pan, 1.4, at);
        this.tone(0.16 * v * fade, b * 0.45, bass[i % 8], bass[i % 8], 'sawtooth', pan, at + b / 2);
        if (i % 4 === 0) for (const f of [523, 659, 784]) this.tone(0.05 * v * fade, 0.18, f, f, 'square', pan, at + b * 0.75);
      }
    }

    whiz(ev, ear, v) {
      const w = RH.WEAPONS[ev.weapon];
      if (!w || w.rocket || ev.weapon === 'knol') return;
      const ux = Math.cos(ev.a), uy = Math.sin(ev.a);
      const rx = ear.x - ev.x, ry = ear.y - ev.y;
      const along = rx * ux + ry * uy, off = rx * uy - ry * ux;
      if (along < 160 || Math.abs(off) > 75 || along > (w.beam ? w.range : w.speed * w.life)) return;
      // Which ear it passes: the shooter's line crosses to the listener's left or right.
      const rel = RH.wrapAngle(Math.atan2(-ry, -rx) - ear.aim);
      const pan = Math.sin(rel) * 0.6;
      const delay = w.beam ? 0 : along / w.speed;
      const keep = this.mf; this.mf = 0; this.wet = 0.04;
      this.hiss(0.2 * v, 0.07, 3800, 'bandpass', pan, 1.8, delay);
      this.tone(0.06 * v, 0.06, 2400, 900, 'sawtooth', pan, delay);
      this.mf = keep;
    }

    // ids: players on screen. One player means sounds are placed around them.
    consume(events, width, quiet, ids, game) {
      if (!this.ctx || !this.on) return;
      const base = quiet ? 0.18 : 1;
      const ear = game && ids && ids.length === 1 ? game.players[ids[0]] : null;
      for (const ev of events) {
        let v = base;
        this.mf = 0; this.wet = 0.08;
        const own = !!ear && ev.id === ear.id && OWN.has(ev.type);
        if (ear && !own && ev.x !== undefined && ev.type !== 'stir' && ev.type !== 'tremor') {
          const s = this.place(ev, ear, game, OCCLUDE.has(ev.type));
          this.pan = s.pan; this.mf = s.mf; v *= s.gain;
        } else this.pan = ear ? 0 : RH.clamp((ev.x || 0) / (width / 2) * 0.7, -0.8, 0.8);
        const pan = this.pan;
        // Interrupted reloads stop making noise.
        if ((ev.type === 'switch' || ev.type === 'spawn' || ev.type === 'death' || (ev.type === 'pickup' && !RH.noSlot(ev.item))) && ev.id !== undefined) this.stopReload(ev.id);
        // Out of earshot: nothing to play (hits and deaths still give their own confirm sounds).
        if (v <= 0 && ev.type !== 'hit' && ev.type !== 'death' && ev.type !== 'ward') continue;

        if (SEA[ev.type]) { SEA[ev.type].call(this, ev, v, pan, own); continue; }
        if (ev.type === 'shot') {
          this.wet = own ? 0.16 : 0.26;
          this.shot(ev.weapon, own ? v * 0.9 : v, own);
          if (ear && ev.id !== ear.id && ear.alive) this.whiz(ev, ear, base);
        } else if (ev.type === 'boltstick') { this.hiss(0.3 * v, 0.03, 1100, 'bandpass', pan, 6); this.tone(0.2 * v, 0.12, 240, 190, 'triangle', pan);
        } else if (ev.type === 'charge') {
          if (ev.weapon === 'yeet') { this.tone(0.2 * v, 0.34, 120, 380, 'sawtooth', pan, 0, 0.3); this.hiss(0.12 * v, 0.3, 1400, 'bandpass', pan, 2); }
          else if (ev.weapon === 'knol') { this.tone(0.26 * v, 0.45, 60, 420, 'sawtooth', pan, 0, 0.2); this.tone(0.14 * v, 0.45, 300, 1800, 'triangle', pan, 0, 0.3); }
          else if (ev.weapon !== 'meeuw') this.tone(0.16 * v, 0.34, 220, 1300, 'triangle', pan);
        } else if (ev.type === 'reload') {
          const w = RH.WEAPONS[ev.weapon];
          this.stopReload(ev.id);
          this.track = this.reloads[ev.id] || (this.reloads[ev.id] = []);
          this.wet = 0.04;
          this.reloadSteps(ev.weapon, own ? v * 0.9 : v, (w && w.reload) || 1.2);
          this.track = null;
        } else if (ev.type === 'dry') {
          // The hammer falls on nothing.
          this.wet = 0;
          this.hiss(0.22 * v, 0.012, 4200, 'bandpass', pan, 12);
          this.tone(0.07 * v, 0.018, 1900, 1100, 'square', pan);
        } else if (ev.type === 'knolready') { this.hiss(0.24 * v, 0.25, 4500, 'highpass', pan); this.tone(0.16 * v, 0.14, 520, 540, 'square', pan, 0.05); this.tone(0.16 * v, 0.22, 780, 800, 'square', pan, 0.17); }
        else if (ev.type === 'knolhit') { this.tone(0.18 * v, 0.09, 1300, 1320, 'triangle', pan, 0.03); this.tone(0.18 * v, 0.16, 1950, 1970, 'triangle', pan, 0.12); }
        else if (ev.type === 'switch') {
          // Each gun announces itself as it comes out.
          this.hiss(0.15 * v, 0.05, 1800, 'bandpass', pan, 7); this.hiss(0.15 * v, 0.05, 2600, 'bandpass', pan, 7, 0.09);
          if (ev.weapon === 'bottle') { this.tone(0.08 * v, 0.12, 2300, 2250, 'triangle', pan, 0.18); this.tone(0.12 * v, 0.06, 520, 180, 'sine', pan, 0.35); }
          else if (ev.weapon === 'stay') { this.tone(0.07 * v, 0.03, 1500, 1400, 'square', pan, 0.12); this.tone(0.07 * v, 0.03, 1700, 1600, 'square', pan, 0.22); }
          else if (ev.weapon === 'boogie') { this.tone(0.1 * v, 0.03, 900, 300, 'square', pan, 0.2); this.tone(0.06 * v, 0.05, 1200, 1250, 'square', pan, 0.32); this.tone(0.06 * v, 0.05, 1600, 1650, 'square', pan, 0.38); this.tone(0.06 * v, 0.08, 2000, 2050, 'square', pan, 0.44); }
          else if (ev.weapon === 'yeet') { this.tone(0.12 * v, 0.35, 95, 70, 'sawtooth', pan, 0.1, 0.2); }
          else if (ev.weapon === 'bone') { for (let i = 0; i < 6; i++) this.bonk(v * 0.5, pan, 0.06 + i * 0.05, 1500 + i * 180); this.tone(0.06 * v, 0.3, 300, 600, 'triangle', pan, 0.36); }
          else if (ev.weapon === 'drek') { this.hiss(0.1 * v, 0.03, 1500, 'bandpass', pan, 9, 0.06); this.tone(0.1 * v, 0.16, 420, 300, 'triangle', pan, 0.1); for (let i = 0; i < 3; i++) this.tone(0.14 * v, 0.11, 110 + i * 26, 250 + i * 40, 'sine', pan, 0.18 + i * 0.12, 0.014); }
          else if (ev.weapon === 'groen') { for (let i = 0; i < 4; i++) this.tone(0.12 * v, 0.09, 150 + i * 40, 380 + i * 70, 'sine', pan, 0.12 + i * 0.1, 0.012); this.hiss(0.1 * v, 0.2, 500, 'bandpass', pan, 2.5, 0.3); }
          else if (ev.weapon === 'knol') { this.tone(0.1 * v, 0.3, 60, 180, 'sawtooth', pan, 0.05); }
        }
        else if (ev.type === 'drumlick') {
          // A burning drum spits: a gulp of air down the hole and a crackle of oil.
          this.wet = 0.12;
          this.tone(0.2 * v, 0.28, 130, 62, 'sine', pan, 0, 0.05); this.hiss(0.26 * v, 0.34, 700, 'lowpass', pan, 0, 0.03);
          for (let i = 0; i < 6; i++) this.hiss(0.1 * v, 0.014, 2200 + Math.random() * 2600, 'bandpass', pan, 4, 0.05 + Math.random() * 0.4);
        } else if (ev.type === 'drumgo') {
          // And this is the one: it draws in, the steel groans.
          this.wet = 0.2;
          this.hiss(0.6 * v, 0.34, 1500, 'bandpass', pan, 0.8); this.tone(0.4 * v, 0.32, 90, 420, 'sawtooth', pan, 0, 0.18); this.tone(0.2 * v, 0.3, 640, 380, 'triangle', pan, 0.02);
        } else if (ev.type === 'drumout') { this.hiss(0.4 * v, 0.9, 3800, 'highpass', pan); this.hiss(0.25 * v, 0.6, 900, 'bandpass', pan, 1); }
        else if (ev.type === 'explosion' && ev.small) {
          // A quarter of a rocket: short, dry and higher. No two of the four alike.
          this.wet = 0.3;
          const d = Math.random() * 0.045, k = 0.85 + Math.random() * 0.35;
          this.hiss(0.42 * v, 0.34, 980 * k, 'lowpass', pan, 0, d); this.tone(0.32 * v, 0.27, 165 * k, 36, 'sine', pan, d); this.hiss(0.15 * v, 0.1, 3600 * k, 'lowpass', pan, 0, d); this.hiss(0.05 * v, 0.6, 420, 'lowpass', pan, 0, d + 0.08);
        } else if (ev.type === 'explosion') {
          this.wet = 0.4;
          this.hiss(0.95 * v, 0.8, 620, 'lowpass', pan); this.tone(0.7 * v, 0.6, 110, 24, 'sine', pan); this.hiss(0.25 * v, 0.3, 2800, 'lowpass', pan);
          this.hiss(0.12 * v, 1.1, 300, 'lowpass', pan, 0, 0.12);
        } else if (ev.type === 'flashbang') {
          // Glass breaking, then a sharp crack.
          this.wet = 0.3;
          for (let i = 0; i < 5; i++) this.tone(0.08 * v, 0.12, 2400 + i * 700, 2000 + i * 600, 'triangle', pan, i * 0.012);
          this.hiss(0.4 * v, 0.12, 5200, 'highpass', pan);
          this.hiss(0.7 * v, 0.35, 1800, 'bandpass', pan, 0.8, 0.02);
        // ---- the waking roundhouse (src/hazards.js) ----
        } else if (ev.type === 'stir') {
          // A shunting horn far off and the iron of the building groaning.
          this.wet = 0.6;
          this.tone(0.22 * v, 2.4, 110, 104, 'sawtooth', 0, 0, 0.4); this.tone(0.16 * v, 2.4, 138, 131, 'sawtooth', 0, 0, 0.4);
          this.tone(0.2 * v, 1.8, 90, 55, 'triangle', 0, 0.6, 0.6); this.hiss(0.3 * v, 2, 160, 'lowpass', 0, 0, 0.2);
        } else if (ev.type === 'tremor') {
          this.wet = 0.5;
          const k = ev.k || 0.5;
          this.hiss(0.35 * v * k, ev.t || 1.2, 130, 'lowpass', 0); this.tone(0.3 * v * k, ev.t || 1.2, 42, 30, 'sine', 0, 0, 0.3);
          for (let i = 0; i < 4; i++) this.tone(0.04 * v * k, 0.08, 900 + i * 230, 700 + i * 200, 'triangle', 0, 0.2 + i * 0.27);
        } else if (ev.type === 'slatewarn') {
          this.tone(0.07 * v, ev.t || 1.1, 2200, 700, 'sine', pan, 0, 0.6);
        } else if (ev.type === 'slate') {
          this.wet = 0.3;
          this.hiss(0.5 * v, 0.25, 4200, 'highpass', pan); this.tone(0.35 * v, 0.2, 140, 50, 'sine', pan);
          for (let i = 0; i < 6; i++) this.tone(0.06 * v, 0.12, 2600 + i * 450, 2300 + i * 400, 'triangle', pan, 0.02 + i * 0.03);
        } else if (ev.type === 'ventwarn') {
          this.hiss(0.16 * v, 1.0, 2600, 'bandpass', pan, 3); this.tone(0.05 * v, 1, 700, 1500, 'sine', pan, 0, 0.8);
        } else if (ev.type === 'vent') {
          this.wet = 0.35;
          this.hiss(0.7 * v, ev.t || 1.6, 2400, 'lowpass', pan); this.hiss(0.3 * v, (ev.t || 1.6) * 0.8, 6000, 'highpass', pan); this.tone(0.12 * v, 0.6, 90, 60, 'sine', pan);
        } else if (ev.type === 'cartwarn') {
          // The handcar's bell, ringing on its own.
          for (let i = 0; i < 5; i++) { this.tone(0.16 * v, 0.35, 1260, 1250, 'triangle', pan, i * 0.28); this.tone(0.06 * v, 0.3, 3150, 3120, 'sine', pan, i * 0.28); }
          this.tone(0.12 * v, 0.1, 160, 90, 'square', pan, 1.35);
        } else if (ev.type === 'cartgo') {
          // Wheels over rail joints, faster and faster.
          let at = 0;
          for (let i = 0; i < 18; i++) { this.tone(0.1 * v, 0.05, 240, 120, 'square', pan, at); this.hiss(0.06 * v, 0.04, 3200, 'bandpass', pan, 2, at + 0.02); at += Math.max(0.07, 0.24 - i * 0.012); }
          this.hiss(0.1 * v, 2.2, 600, 'lowpass', pan);
        } else if (ev.type === 'cartcrash') {
          this.wet = 0.4;
          this.hiss(0.9 * v, 0.5, 2200, 'lowpass', pan); this.tone(0.5 * v, 0.4, 130, 35, 'sine', pan); this.hiss(0.3 * v, 0.2, 6000, 'highpass', pan);
          for (let i = 0; i < 5; i++) this.tone(0.07 * v, 0.4, 700 + i * 380, 640 + i * 350, 'triangle', pan, 0.03 + i * 0.05);
        } else if (ev.type === 'carthit' || ev.type === 'hookhit') {
          this.tone(0.3 * v, 0.7, 520, 500, 'triangle', pan); this.tone(0.16 * v, 0.6, 1290, 1260, 'triangle', pan, 0.005); this.tone(0.4 * v, 0.15, 150, 60, 'sine', pan);
        } else if (ev.type === 'creak') {
          this.tone(0.07 * v * (ev.k || 0.5), 0.6, 170, 128, 'sawtooth', pan, 0, 0.25);
        } else if (ev.type === 'hop') {
          this.tone(0.1 * v, 0.25, 300, 460, 'triangle', pan, 0, 0.08); this.hiss(0.06 * v, 0.15, 900, 'bandpass', pan, 2);
        } else if (ev.type === 'thud') {
          this.tone(0.35 * v, 0.2, 120, 50, 'sine', pan); this.hiss(0.25 * v, 0.15, 500, 'lowpass', pan);
        } else if (ev.type === 'bonk') {
          this.tone(0.25 * v, 0.35, 330, 300, 'triangle', pan); this.tone(0.2 * v, 0.12, 140, 70, 'sine', pan);
        } else if (ev.type === 'boogie') {
          // The pop, a glitter of bells, then a disco beat for as long as the ball hangs there:
          // four on the floor, open hats on the off-beat, claps on two and four, an octave bass.
          this.wet = 0.35;
          this.tone(0.4 * v, 0.2, 180, 900, 'square', pan); this.hiss(0.5 * v, 0.15, 2400, 'bandpass', pan, 0.7);
          for (let i = 0; i < 8; i++) this.tone(0.06 * v, 0.25, 2600 + ((i * 7) % 5) * 500, 2600 + ((i * 7) % 5) * 500, 'sine', pan, 0.05 + i * 0.04);
          this.discoBeat(v, pan, 0, Math.floor((ev.t || 4.5) / (60 / 123)));
        } else if (ev.type === 'dance' && ear && ev.id === ear.id) {
          // Caught: a record scratch, and the beat carries on in your ears as long as you dance.
          this.tone(0.2 * base, 0.12, 300, 1400, 'sawtooth', 0); this.tone(0.2 * base, 0.14, 1400, 200, 'sawtooth', 0, 0.12);
          const b = 60 / 123, from = Math.floor(RH.WEAPONS.boogie.disco / b), to = Math.floor((ev.t || 0) / b);
          if (to > from) this.discoBeat(base * 0.8, 0, from, to);
        } else if (ev.type === 'blind' && ear && ev.id === ear.id) {
          // Ears ring while the eyes are gone.
          this.mf = 0;
          this.tone(0.07 * base, Math.min(3, ev.t), 3900, 3850, 'sine', 0);
        } else if (ev.type === 'link') {
          // A rising beep per connected hit: one, two, three.
          const n = ev.n || 1;
          this.tone(0.12 * v, 0.07, 900 + n * 300, 920 + n * 300, 'square', pan);
        } else if (ev.type === 'clink') {
          this.tone(0.1 * v, 0.15, 2600, 2500, 'triangle', pan); this.tone(0.06 * v, 0.2, 3900, 3800, 'sine', pan, 0.01);
        } else if (ev.type === 'yeetland') {
          this.wet = 0.3;
          this.tone(0.5 * v, 0.4, 90, 30, 'sine', pan); this.hiss(0.4 * v, 0.35, 700, 'lowpass', pan);
        } else if (ev.type === 'howl') {
          this.wet = 0.5;
          this.tone(0.32 * v, 0.9, 420, 640, 'sawtooth', pan, 0.02, 0.08); this.tone(0.2 * v, 1.0, 840, 1280, 'triangle', pan, 0.04, 0.08);
          if (ev.hit) this.tone(0.2 * v, 0.5, 300, 1800, 'square', pan, 0.05);
        } else if (ev.type === 'bone') {
          // Down to the bone: the flesh goes with a whoosh, the skeleton rattles, the heap clatters
          // down (the skull last), twitches, then climbs back up on a rising rattle and a chime.
          this.wet = 0.35;
          const L = ev.t || 1.75, rise = L - 0.68;
          this.hiss(0.4 * v, 0.3, 3200, 'highpass', pan); this.tone(0.16 * v, 0.6, 330, 330, 'triangle', pan, 0, 0.05); this.tone(0.12 * v, 0.6, 392, 392, 'triangle', pan, 0, 0.05); this.tone(0.1 * v, 0.6, 466, 466, 'triangle', pan, 0, 0.05);
          for (let i = 0; i < 9; i++) this.bonk(v * 0.45, pan, 0.05 + i * 0.04 + Math.random() * 0.02, 1700 + Math.random() * 900);
          for (let i = 0; i < 16; i++) this.bonk(v * (0.9 - i * 0.04), pan, 0.5 + i * 0.03 + Math.random() * 0.04, 900 + Math.random() * 1400);
          this.tone(0.26 * v, 0.18, 150, 60, 'sine', pan, 0.55); this.tone(0.3 * v, 0.25, 420, 380, 'triangle', pan, 0.64); this.tone(0.2 * v, 0.2, 140, 70, 'sine', pan, 0.64);
          for (let i = 0; i < 4; i++) this.bonk(v * 0.25, pan, rise - 0.3 + i * 0.07, 1200 + i * 200);
          for (let i = 0; i < 14; i++) this.bonk(v * 0.55, pan, rise + i * 0.04, 900 + i * 120);
          this.tone(0.14 * v, 0.5, 200, 900, 'sawtooth', pan, rise, 0.25);
          this.hiss(0.3 * v, 0.25, 2600, 'highpass', pan, 0, L - 0.08);
          this.tone(0.12 * v, 0.4, 1320, 1320, 'sine', pan, L - 0.06); this.tone(0.1 * v, 0.45, 1760, 1760, 'sine', pan, L - 0.02);
        } else if (ev.type === 'stun') {
          this.tone(0.14 * v, 0.18, 900, 300, 'square', pan); this.tone(0.1 * v, 0.2, 1400, 1300, 'triangle', pan, 0.05);
        } else if (ev.type === 'yeet') {
          this.wet = 0.35;
          this.tone(0.3 * v, 0.6, 300, 1600, 'sawtooth', pan, 0, 0.04); this.hiss(0.3 * v, 0.5, 2200, 'bandpass', pan, 1);
        } else if (ev.type === 'hit' && ev.weapon === 'bleed') {
          // A bleed tick: no thud, just a wet drip for the one bleeding (src/smileview.js does the rest).
          if (ear && ev.id === ear.id) { this.tone(0.05 * base, 0.08, 900, 300, 'sine', 0); this.hiss(0.04 * base, 0.04, 600, 'lowpass', 0); }
        } else if (ev.type === 'hit') this.hit(ev, ear, base, pan, v);
        else if (ev.type === 'ward') {
          // On target, but it does not get through: a dull tick, for whoever shot.
          if (ear && ev.from === ear.id) { this.wet = 0; this.tone(0.1 * base, 0.05, 420, 300, 'triangle', 0); }
        }
        else if (ev.type === 'death') {
          this.death(ev, ear, base, pan, v);
          // A Skeleton Gun kill: the bones fall and stay down.
          if (ev.weapon === 'bone') for (let i = 0; i < 16; i++) this.bonk(v * (0.9 - i * 0.04), pan, 0.4 + i * 0.03 + Math.random() * 0.04, 900 + Math.random() * 1400);
        }
        else if (ev.type === 'impact') {
          this.wet = 0.05;
          if (ev.kind === 'barrel') { this.tone(0.07 * v, 0.12, 1250, 1180, 'triangle', pan); this.hiss(0.06 * v, 0.03, 3600, 'bandpass', pan, 4); }
          else if (ev.kind === 'crate') { this.hiss(0.11 * v, 0.05, 760, 'bandpass', pan, 3); this.tone(0.05 * v, 0.04, 240, 150, 'triangle', pan); }
          else { this.hiss(0.08 * v, 0.04, 3000, 'bandpass', pan, 3); this.hiss(0.05 * v, 0.07, 900, 'lowpass', pan, 0, 0.01); }
        } else if (ev.type === 'break') { this.hiss(0.35 * v, 0.2, 1100, 'bandpass', pan, 1); this.tone(0.14 * v, 0.1, 170, 60, 'square', pan); this.hiss(0.12 * v, 0.06, 2400, 'bandpass', pan, 4, 0.08); }
        else if (ev.type === 'pickup' && ev.item === 'boots') {
          // Spring Boots: a rising two-note chime over a soft coil twang.
          this.tone(0.08 * v, 0.18, 330, 520, 'triangle', pan); this.tone(0.07 * v, 0.22, 660, 990, 'sine', pan, 0.08); this.hiss(0.08 * v, 0.06, 3000, 'bandpass', pan, 6, 0.08);
        }
        else if (ev.type === 'pickup') { this.hiss(0.16 * v, 0.04, 2400, 'bandpass', pan, 8); this.hiss(0.16 * v, 0.05, 1600, 'bandpass', pan, 8, 0.07); this.tone(0.07 * v, 0.1, 620, 640, 'triangle', pan, 0.1); }
        else if (ev.type === 'empty') { this.hiss(0.14 * v, 0.03, 3200, 'bandpass', pan, 10); this.hiss(0.1 * v, 0.03, 2400, 'bandpass', pan, 10, 0.06); }
        else if (ev.type === 'dash') { this.hiss(0.18 * v, 0.2, 1300, 'bandpass', pan, 0.8); this.hiss(0.06 * v, 0.12, 400, 'lowpass', pan); }
        else if (ev.type === 'pickup' && ev.item === 'jetpack') {
          // Jetpack: a metal clunk of the straps and a little test burst.
          this.tone(0.1 * v, 0.08, 160, 110, 'square', pan); this.hiss(0.12 * v, 0.25, 700, 'lowpass', pan, 0, 0.08); this.tone(0.06 * v, 0.15, 520, 780, 'triangle', pan, 0.1);
        }
        else if (ev.type === 'jeton') { this.wet = 0; this.hiss((own ? 0.12 : 0.18) * v, 0.22, 600, 'lowpass', pan); this.tone((own ? 0.06 : 0.09) * v, 0.18, 70, 140, 'sine', pan); }
        else if (ev.type === 'jetout') { for (let i = 0; i < 3; i++) this.hiss(0.1 * v, 0.06, 500, 'lowpass', pan, 0, i * 0.11); this.tone(0.05 * v, 0.3, 300, 90, 'triangle', pan, 0.3); }
        else if (ev.type === 'jump' && ev.boost) {
          // The Spring Boots firing: a coil's boing sweeping up, and a rush of air.
          this.wet = 0;
          this.tone((own ? 0.12 : 0.16) * v, 0.32, 180, 720, 'triangle', pan, 0, 0.004);
          this.tone((own ? 0.05 : 0.07) * v, 0.24, 90, 360, 'sine', pan);
          this.hiss((own ? 0.1 : 0.14) * v, 0.3, 900, 'bandpass', pan, 0.7);
          this.hiss((own ? 0.04 : 0.06) * v, 0.1, 4200, 'bandpass', pan, 4, 0.04);
        }
        else if (ev.type === 'jump') { this.wet = 0; this.hiss((own ? 0.05 : 0.1) * v, 0.08, 1100, 'bandpass', pan, 1); this.tone((own ? 0.04 : 0.07) * v, 0.05, 120, 70, 'sine', pan); }
        else if (ev.type === 'soft') { // down into cloud, and it gives back
          const k = Math.min(1, (ev.v || 200) / 420); this.hiss((0.1 + 0.22 * k) * v, 0.16 + 0.12 * k, 520, 'lowpass', pan); this.tone((0.05 + 0.12 * k) * v, 0.2, 95, 190, 'sine', pan, 0.04);
        } else if (ev.type === 'spring') { this.hiss(0.4 * v, 0.7, 900, 'bandpass', pan, 0.7); this.tone(0.16 * v, 0.5, 220, 660, 'sine', pan); this.tone(0.1 * v, 0.7, 440, 990, 'triangle', pan, 0.05); }
        else if (ev.type === 'land') {
          // Heavier the further the drop.
          const k = RH.clamp(((ev.v || 200) - 100) / 380, 0.25, 1) * (own ? 0.8 : 1.3);
          this.wet = 0.03;
          this.tone(0.24 * k * v, 0.13, 95, 38, 'sine', pan);
          this.hiss(0.16 * k * v, 0.1, 620, 'lowpass', pan);
          this.hiss(0.07 * k * v, 0.03, 2600, 'bandpass', pan, 5, 0.03);
        } else if (ev.type === 'step') {
          // Enemy steps carry: hearing them is how you know where they are.
          this.wet = 0.02;
          const pace = ev.pace == null ? 1 : ev.pace;
          const k = (own ? 0.4 : 1.35) * (pace < 0.7 ? 0.45 : 1) * v;
          const tilt = own ? (ev.foot ? 0.07 : -0.07) : pan;
          const pitch = 1 + (Math.random() - 0.5) * 0.18;
          this.tone(0.09 * k, 0.055, 120 * pitch, 55, 'sine', tilt);
          this.hiss(0.075 * k, 0.045, 820 * pitch, 'lowpass', tilt);
          this.hiss(0.03 * k, 0.025, 2600 * pitch, 'bandpass', tilt, 2, 0.012);
          // Wading: the foot goes in, the water closes behind it.
          if (ev.wet) { this.hiss(0.16 * k, 0.11, 1100 * pitch, 'bandpass', tilt, 1.1); this.hiss(0.1 * k, 0.16, 520 * pitch, 'lowpass', tilt, 0, 0.09); }
        } else if (ev.type === 'rung') {
          // A ladder: the ring of a steel rung under a boot or a glove; taking hold is a firmer clank,
          // sliding down a hiss of gloves on the rails.
          this.wet = 0.04;
          const k = (own ? 0.45 : 1.2) * v, pitch = 1 + (Math.random() - 0.5) * 0.16, tilt = own ? (Math.random() - 0.5) * 0.2 : pan;
          if (ev.slide) this.hiss(0.05 * k, 0.12, 3400 * pitch, 'bandpass', tilt, 3);
          else {
            this.tone((ev.grab ? 0.08 : 0.05) * k, 0.05, 210 * pitch, 120, 'triangle', tilt);
            this.tone((ev.grab ? 0.05 : 0.032) * k, ev.grab ? 0.3 : 0.18, 1480 * pitch, 1440 * pitch, 'sine', tilt, 0.004);
            this.hiss(0.03 * k, 0.03, 4200 * pitch, 'bandpass', tilt, 2);
          }
        } else if (ev.type === 'stance') {
          // Clothes and kit: a swish down or up; lying down a hand slaps the floor, then the body and
          // its kit land. Every one pitched a little differently.
          this.wet = 0.02;
          const k = (own ? 0.5 : 1.1) * v, pt = 0.9 + Math.random() * 0.2, to = ev.to | 0, from = ev.from | 0;
          this.hiss(0.07 * k, to < from ? 0.16 : 0.12, (to < from ? 1900 : 1400) * pt, 'bandpass', pan, 1.3);
          if (to === 1 && from === 0) { this.hiss(0.05 * k, 0.05, 700 * pt, 'lowpass', pan, 0, 0.11); this.tone(0.03 * k, 0.05, 110 * pt, 60, 'sine', pan, 0.11); }
          else if (to === 2) {
            const at = 0.2 + Math.random() * 0.06;
            this.hiss(0.06 * k, 0.03, 2300 * pt, 'bandpass', pan, 3, at);
            this.tone(0.11 * k, 0.15, 88 * pt, 38, 'sine', pan, at + 0.22);
            this.hiss(0.09 * k, 0.12, 520 * pt, 'lowpass', pan, 0, at + 0.22);
            this.hiss(0.035 * k, 0.05, 3300 * pt, 'bandpass', pan, 6, at + 0.25);
          } else if (from === 2) { this.hiss(0.05 * k, 0.06, 2100 * pt, 'bandpass', pan, 3, 0.04); this.hiss(0.04 * k, 0.08, 600 * pt, 'lowpass', pan, 0, 0.3); }
          else this.hiss(0.03 * k, 0.04, 900 * pt, 'lowpass', pan, 0, 0.12);
        } else if (ev.type === 'ttwarn') for (let i = 0; i < 6; i++) { this.tone(0.14 * v, 0.4, 880, 872, 'sine', 0, i * 0.48); this.tone(0.07 * v, 0.3, 2210, 2200, 'sine', 0, i * 0.48); }
        else if (ev.type === 'ttstart') { this.hiss(0.3 * v, 2.4, 190, 'lowpass', 0); this.tone(0.14 * v, 2.3, 52, 47, 'sawtooth', 0, 0, 0.2); }
        else if (ev.type === 'ttstop') { this.tone(0.3 * v, 0.25, 90, 40, 'square', 0); this.hiss(0.2 * v, 0.15, 800, 'lowpass', 0); }
      }
      this.mf = 0; this.pan = 0; this.wet = 0.08;
    }

    hit(ev, ear, v, pan, vfar) {
      this.wet = 0.02;
      if (ear && ev.from === ear.id && ev.id !== ear.id) {
        // Confirm tick in your ear; a headshot rings bright and metallic.
        this.mf = 0;
        if (ev.head) {
          this.tone(0.2 * v, 0.14, 2700, 2600, 'triangle', 0);
          this.tone(0.1 * v, 0.1, 5400, 5300, 'sine', 0, 0.004);
          this.hiss(0.12 * v, 0.02, 7500, 'highpass', 0);
        } else {
          this.tone(0.15 * v, 0.045, 1750, 1500, 'triangle', 0);
          this.hiss(0.07 * v, 0.015, 5000, 'bandpass', 0, 3);
        }
        // The thud of the round landing, from where they stand.
        const s = this.place(ev, ear, null);
        this.mf = s.mf;
        this.tone(0.1 * v * s.gain, 0.06, 170, 80, 'triangle', s.pan);
      } else if (ear && ev.id === ear.id) {
        // Taking a hit: a body blow, close and low.
        this.mf = 0;
        this.tone(0.26 * v, 0.1, 150, 55, 'sine', 0);
        this.hiss(0.18 * v, 0.07, 700, 'lowpass', 0);
        if (ev.head) this.tone(0.1 * v, 0.3, 3100, 2900, 'sine', 0, 0.01);
      } else {
        const w = vfar === undefined ? v : vfar; if (w <= 0) return;
        this.tone(0.2 * w, 0.07, 190, 90, 'triangle', pan); this.hiss(0.16 * w, 0.05, 900, 'bandpass', pan, 2);
      }
    }

    death(ev, ear, v, pan, vfar) {
      this.wet = 0.12;
      if (ear && ev.by === ear.id && ev.id !== ear.id) {
        this.mf = 0;
        // Kill confirm: a falling thump and a two-note chime.
        this.tone(0.24 * v, 0.2, 140, 45, 'sine', 0);
        this.tone(0.13 * v, 0.16, 990, 980, 'triangle', 0, 0.05);
        this.tone(0.13 * v, 0.28, 1480, 1470, 'triangle', 0, 0.13);
        if (ev.head) this.tone(0.07 * v, 0.3, 2960, 2940, 'sine', 0, 0.13);
        const s = this.place(ev, ear, null);
        this.mf = s.mf;
        this.tone(0.2 * v * s.gain, 0.4, 220, 45, 'sawtooth', s.pan);
      } else if (ear && ev.id === ear.id) {
        this.mf = 900;
        this.tone(0.3 * v, 0.6, 180, 40, 'sawtooth', 0); this.hiss(0.22 * v, 0.5, 400, 'lowpass', 0);
      } else {
        const w = vfar === undefined ? v : vfar; if (w <= 0) return;
        this.tone(0.32 * w, 0.45, 220, 45, 'sawtooth', pan); this.hiss(0.2 * w, 0.3, 500, 'lowpass', pan);
      }
    }
  }

  // ---- the night ferry and the sea she lets in (src/tide.js) ----
  const SEA = {
    ferryhorn(ev, v, pan) { this.horn(v * (0.35 + 0.65 * ev.k), pan, 1.4 + 1.5 * ev.k); },
    screencrack(ev, v, pan) {
      // Threads giving way one after another, then the timber behind them, then something heavy settling.
      this.wet = 0.25;
      const k = 0.4 + 0.6 * ev.k, w = v * k;
      for (let i = 0, n = 5 + Math.round(9 * ev.k); i < n; i++) this.hiss(0.2 * w, 0.03 + Math.random() * 0.03, 1500 + Math.random() * 1700, 'bandpass', pan, 2.5, i * 0.032 + Math.random() * 0.02);
      this.hiss(0.5 * w, 0.05, 1900, 'lowpass', pan, 0, 0.1);
      this.tone(0.34 * w, 0.12, 210, 70, 'triangle', pan, 0.1);
      this.hiss(0.26 * w, 0.07, 800, 'bandpass', pan, 3, 0.24);
      this.groan(0.8 * w, pan, 0.3, 58);
    },
    breach(ev, v, pan) {
      // The cloth goes with one long rip, the frame bursts, and the stem and the sea come through together.
      this.wet = 0.3;
      for (let i = 0; i < 16; i++) this.hiss(0.3 * v, 0.06, 900 + i * 110, 'bandpass', pan, 1.6, i * 0.026);
      this.hiss(1 * v, 0.9, 900, 'lowpass', pan, 0, 0.12);
      this.tone(0.95 * v, 1, 74, 21, 'sine', pan, 0.12);
      this.tone(0.5 * v, 0.4, 150, 40, 'sawtooth', pan, 0.12);
      for (let i = 0; i < 9; i++) this.hiss(0.32 * v, 0.09, 500 + Math.random() * 900, 'bandpass', pan, 2.5, 0.2 + i * 0.11 + Math.random() * 0.07);
      this.hiss(0.8 * v, 1, 420, 'lowpass', pan, 0, 0.7);
      this.hiss(0.55 * v, 1, 1300, 'lowpass', pan, 0, 1.1);
      this.groan(1.3 * v, pan, 0.5, 47);
      this.groan(1.1 * v, pan, 1.3, 63);
    },
    ferryland(ev, v, pan) {
      // Forty tonnes on her nose: the floor, the plates, the seats under her, then a long groan as she settles.
      this.wet = 0.3;
      this.tone(1 * v, 1, 58, 18, 'sine', pan);
      this.hiss(0.95 * v, 0.7, 520, 'lowpass', pan);
      this.tone(0.4 * v, 0.9, 128, 112, 'triangle', pan, 0.02);
      this.tone(0.24 * v, 1, 311, 290, 'triangle', pan, 0.03);
      this.tone(0.12 * v, 0.8, 547, 530, 'triangle', pan, 0.03);
      for (let i = 0; i < 12; i++) this.hiss(0.26 * v, 0.07, 700 + Math.random() * 1300, 'bandpass', pan, 3, 0.05 + i * 0.07 + Math.random() * 0.06);
      this.tone(0.6 * v, 0.5, 66, 26, 'sine', pan, 0.44);
      this.hiss(0.4 * v, 0.4, 420, 'lowpass', pan, 0, 0.44);
      this.groan(1.2 * v, pan, 0.7, 52); this.groan(0.9 * v, pan, 1.6, 44); this.groan(0.6 * v, pan, 2.6, 57);
    },
    tidestage(ev, v, pan) {
      // The first comes with the breach. The others: a plate lets go somewhere, and more of the sea is in.
      if (ev.stage < 2) return;
      this.wet = 0.3;
      this.tone(0.6 * v, 0.7, 70, 26, 'sine', pan);
      this.groan(1.1 * v, pan, 0.1, 50 + ev.stage * 4);
      this.hiss(0.6 * v, 1, 700, 'lowpass', pan, 0, 0.35);
      this.hiss(0.4 * v, 1, 380, 'lowpass', pan, 0, 1);
    },
    surgewarn(ev, v, pan) {
      // The water draws back over the boards.
      this.wet = 0.2;
      for (let i = 0; i < 4; i++) this.hiss(0.12 * v * (1 + i * 0.3), 0.7, 1500 - i * 260, 'bandpass', pan, 1.2, i * 0.45);
      this.groan(0.5 * v, pan, 0.6, 60);
    },
    surge(ev, v, pan) {
      this.wet = 0.25;
      this.tone(0.7 * v, 0.8, 62, 24, 'sine', pan);
      this.hiss(0.9 * v, 1, 620, 'lowpass', pan);
      this.hiss(0.5 * v, 1, 1800, 'lowpass', pan, 0, 0.35);
      this.hiss(0.3 * v, 1, 900, 'bandpass', pan, 0.8, 1);
    },
    splash(ev, v, pan, own) {
      // The slap, the hole closing, and drops coming back down.
      const k = (ev.k || 0.3) * (own ? 0.8 : 1.4) * v, pt = 0.9 + Math.random() * 0.2;
      this.wet = 0.14;
      this.hiss(0.42 * k, 0.12, 1500 * pt, 'lowpass', pan);
      this.tone(0.24 * k, 0.16, 190 * pt, 60, 'sine', pan, 0.03);
      this.hiss(0.3 * k, 0.4, 780 * pt, 'bandpass', pan, 0.8, 0.07);
      for (let i = 0; i < 5; i++) this.tone(0.035 * k, 0.04, 700 + Math.random() * 900, 1100 + Math.random() * 900, 'sine', pan, 0.18 + Math.random() * 0.35);
    },
    stroke(ev, v, pan, own) {
      const k = (own ? 0.6 : 1.2) * v, pt = 0.85 + Math.random() * 0.3;
      this.wet = 0.06;
      this.hiss(0.1 * k, 0.24, 620 * pt, 'bandpass', pan, 1);
      this.hiss(0.05 * k, 0.16, 1500 * pt, 'bandpass', pan, 1.2, 0.12);
    },
    splish(ev, v, pan) {
      this.wet = 0.04;
      this.hiss(0.16 * v, 0.05, 1900, 'bandpass', pan, 1.2);
      this.tone(0.08 * v, 0.07, 420, 160, 'sine', pan, 0.01);
    },
    gulp(ev, v, pan, own) {
      // Air going: a swallow and a string of bubbles, each higher than the last.
      const k = (own ? 1 : 0.8) * v;
      this.wet = 0.02;
      this.tone(0.2 * k, 0.09, 210, 95, 'sine', pan);
      for (let i = 0; i < 6; i++) { const f = 240 + i * 55 + Math.random() * 60; this.tone(0.1 * k, 0.05, f, f * 1.7, 'sine', pan, 0.12 + i * 0.07 + Math.random() * 0.03); }
    },
    drowning(ev, v, pan, own) {
      const k = (own ? 1 : 0.8) * v;
      this.wet = 0.02;
      this.tone(0.34 * k, 0.16, 82, 40, 'sine', pan); this.tone(0.26 * k, 0.16, 74, 38, 'sine', pan, 0.22);
      for (let i = 0; i < 9; i++) { const f = 180 + Math.random() * 260; this.tone(0.1 * k, 0.06, f, f * 1.8, 'sine', pan, 0.05 + i * 0.05 + Math.random() * 0.03); }
    },
  };

  // ---- gravity (src/gravity.js) ----
  Object.assign(SEA, {
    gravstage(ev, v) {
      // A great bell, struck once, a long way down. Lower each time.
      const f = 98 / Math.pow(1.122, ev.stage - 1);
      this.wet = 0.5;
      for (const [k, a, d] of [[0.5, 0.5, 1], [1, 0.42, 1], [1.19, 0.22, 1], [1.5, 0.14, 0.9], [2, 0.16, 0.8], [2.74, 0.07, 0.5]]) this.tone(a * v, d, f * k, f * k * 0.995, 'sine', 0, 0, 0.004);
      for (const [k, a, at] of [[0.5, 0.36, 0.5], [1, 0.26, 0.55], [1.19, 0.14, 0.6], [0.5, 0.2, 1.2]]) this.tone(a * v, 1, f * k, f * k * 0.99, 'sine', 0, at, 0.05);
      this.hiss(0.3 * v, 0.05, 700, 'lowpass', 0);
    },
    gravwarn(ev, v) {
      this.wet = 0.4;
      if (ev.kind === 'drop') {
        // The line draws tight: ticks closing up under a note that climbs.
        for (let i = 0, at = 0; i < 11; i++) { this.tone(0.1 * v, 0.03, 620 + i * 40, 500, 'triangle', 0, at); at += 0.26 * Math.pow(0.84, i); }
        for (let i = 0; i < 3; i++) this.tone(0.2 * v, 0.6, 52 + i * 14, 66 + i * 18, 'triangle', 0, i * 0.5, 0.2);
      } else if (ev.kind === 'lean') {
        this.groan(1 * v, -0.4, 0, 46); this.groan(0.9 * v, 0.4, 0.8, 52);
      } else {
        // Breath drawn in, four times, each deeper: up when it is about to go up, down when it comes back.
        const n = ev.kind === 'turn' && !ev.up ? 3 : 4;
        for (let i = 0; i < n; i++) {
          const k = 0.4 + (0.6 * i) / n, r = ev.kind === 'turn' && !ev.up ? 0.6 : 1.7;
          this.tone(0.24 * v * k, 0.8, 70 + i * 8, (70 + i * 8) * r, 'sine', 0, i * 0.95, 0.3);
          this.hiss(0.16 * v * k, 0.7, 420 + i * 150, 'bandpass', i & 1 ? 0.3 : -0.3, 1, i * 0.95);
        }
      }
    },
    gravslam(ev, v) {
      this.wet = 0.35;
      this.tone(1 * v, 1, 66, 17, 'sine', 0);
      this.tone(0.5 * v, 0.3, 150, 34, 'triangle', 0);
      this.hiss(0.9 * v, 0.5, 480, 'lowpass', 0);
      this.hiss(0.35 * v, 1, 900, 'bandpass', 0, 0.7, 0.08);
      for (let i = 0; i < 7; i++) this.hiss(0.16 * v, 0.05, 900 + Math.random() * 1300, 'bandpass', Math.random() - 0.5, 3, 0.1 + i * 0.09 + Math.random() * 0.05);
    },
    gravlean(ev, v) {
      this.wet = 0.35;
      this.tone(0.6 * v, 1, 58, 40, 'sine', 0, 0, 0.1);
      this.groan(1.2 * v, 0, 0, 40); this.groan(0.9 * v, 0.3, 1.1, 48);
      this.hiss(0.4 * v, 1, 500, 'bandpass', 0, 0.8);
    },
    gravturn(ev, v) {
      // The world lets go. A second of nothing underfoot, then the bell from the other side.
      this.wet = 0.5;
      const a = ev.up ? 46 : 120, b = ev.up ? 150 : 38;
      this.tone(0.8 * v, 1, a, b, 'sine', 0, 0, 0.08); this.tone(0.3 * v, 1, a * 2, b * 2, 'triangle', 0, 0.05, 0.1);
      this.hiss(0.6 * v, 1, ev.up ? 700 : 1100, 'bandpass', 0, 0.6);
      this.hiss(0.4 * v, 1, 320, 'lowpass', 0, 0, 0.5);
      for (const k of [1, 1.19, 1.5]) this.tone(0.14 * v, 1, (ev.up ? 196 : 98) * k, (ev.up ? 196 : 98) * k, 'sine', 0, 0.75, 0.06);
    },
    looseoff(ev, v, pan) { this.wet = 0.2; for (let i = 0; i < 5; i++) this.hiss(0.26 * v, 0.14, 420 + Math.random() * 260, 'bandpass', pan, 2, i * 0.07); },
    looseland(ev, v, pan) {
      this.wet = 0.3;
      this.tone(0.9 * v, 0.6, 82, 24, 'sine', pan); this.hiss(0.8 * v, 0.24, 700, 'lowpass', pan);
      for (let i = 0; i < 6; i++) this.hiss(0.2 * v, 0.05, 1000 + Math.random() * 900, 'bandpass', pan, 3, 0.05 + i * 0.06);
    },
    flip(ev, v, pan, own) { if (!own) return; this.wet = 0.1; this.hiss(0.2 * v, 0.5, 620, 'bandpass', 0, 0.8); this.tone(0.14 * v, 0.4, ev.up ? 120 : 190, ev.up ? 190 : 110, 'sine', 0, 0, 0.06); },
  });

  RH.Sound = Sound;
})(globalThis.RH = globalThis.RH || {});
