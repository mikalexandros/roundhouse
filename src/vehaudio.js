// Sounds of the army base's machines (src/vehicles.js): engine loops for every tank, jet,
// drone and launcher, their guns, missiles and blasts, and the cockpit's lock and warning tones.
// Extends RH.Sound (src/audio.js); everything here is synthesised like the rest of the game.
(function (RH) {
  'use strict';
  if (!RH.Sound) return;
  const S = RH.Sound.prototype;

  // Loudness over distance for big sounds: they carry right across the base.
  // Same distance model as every other world sound (RH.spatial in src/audio.js), with a
  // vehicle-sized range: reach is the -6 dB distance, sound is gone at 7.5x reach.
  function placeFar(snd, src, ear, reach) {
    return RH.spatial(src, ear, { ref: reach, max: reach * 7.5 }, null, false);
  }

  // A looping engine voice: tone oscillators plus filtered noise, all on one gain and pan.
  S.vehVoice = function (kind) {
    const c = this.ctx;
    const vol = c.createGain(); vol.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 800;
    lp.connect(vol);
    let pan = null;
    if (c.createStereoPanner) { pan = c.createStereoPanner(); vol.connect(pan); pan.connect(this.out); } else vol.connect(this.out);
    const noise = c.createBufferSource(); noise.buffer = this.noise; noise.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.Q.value = 0.9;
    const ng = c.createGain(); ng.gain.value = 0.4;
    noise.connect(nf); nf.connect(ng); ng.connect(lp);
    const oscs = [];
    const osc = (type, gain) => { const o = c.createOscillator(); o.type = type; const g = c.createGain(); g.gain.value = gain; o.connect(g); g.connect(lp); o.start(); oscs.push({ o, g }); return o; };
    const voice = { kind, vol, lp, pan, nf, ng, oscs, noise };
    if (kind === 'tank' || kind === 'tel') {
      // Diesel: a low sawtooth chopped by the firing strokes, and the tracks' clatter.
      voice.a = osc('sawtooth', 0.4); voice.b = osc('triangle', 0.3);
      const chop = c.createOscillator(); chop.type = 'square';
      const depth = c.createGain(); depth.gain.value = 0.3;
      chop.connect(depth); depth.connect(lp.frequency);
      chop.start(); voice.chop = chop;
      if (kind === 'tank') {
        // Track links slapping the sprockets: a band of noise beaten by a fast square.
        const tn = c.createBufferSource(); tn.buffer = this.noise; tn.loop = true;
        const tf = c.createBiquadFilter(); tf.type = 'bandpass'; tf.frequency.value = 1800; tf.Q.value = 2;
        const tg = c.createGain(); tg.gain.value = 0;
        const tb = c.createOscillator(); tb.type = 'triangle';
        const td = c.createGain(); td.gain.value = 0;
        tb.connect(td); td.connect(tg.gain);
        tn.connect(tf); tf.connect(tg); tg.connect(vol);
        tn.start(); tb.start();
        Object.assign(voice, { tn, tg, tb, td });
      }
    } else if (kind === 'jet') {
      // Turbine whine, the core's roar and the afterburner's rumble.
      voice.a = osc('triangle', 0.08); voice.b = osc('sine', 0.12);
      const rn = c.createBufferSource(); rn.buffer = this.noise; rn.loop = true;
      const rf = c.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 260;
      const rg = c.createGain(); rg.gain.value = 0;
      rn.connect(rf); rf.connect(rg); rg.connect(vol);
      rn.start();
      Object.assign(voice, { rn, rf, rg });
    } else if (kind === 'drone') {
      // Four props: a buzzing saw and its beat.
      voice.a = osc('triangle', 0.35); voice.b = osc('triangle', 0.3);
    }
    if (kind === 'mgx') {
      // A big ducted fan: a low beat, a hum an octave and a bit up, and the whine of the gun's barrels when they turn.
      voice.a = osc('sawtooth', 0.26); voice.b = osc('triangle', 0.34); voice.c = osc('triangle', 0);
      voice.cg = oscs[2].g;
      const chop = c.createOscillator(); chop.type = 'sine';
      const depth = c.createGain(); depth.gain.value = 170;
      chop.connect(depth); depth.connect(lp.frequency);
      chop.start(); voice.chop = chop;
    }
    noise.start();
    return voice;
  };

  S.vehStopVoice = function (voice) {
    try {
      for (const { o } of voice.oscs) o.stop();
      voice.noise.stop();
      if (voice.chop) voice.chop.stop();
      if (voice.tn) { voice.tn.stop(); voice.tb.stop(); }
      if (voice.rn) voice.rn.stop();
      voice.vol.disconnect();
    } catch (e) { /* already stopped */ }
  };

  const origEngines = S.engines;
  S.engines = function (game, ids, width, running) {
    origEngines.call(this, game, ids, width, running);
    if (!this.ctx) return;
    this.vehVoices = this.vehVoices || new Map();
    // A new match, another map or no machines at all: every engine still sounding from before stops at once
    // (a crashed jet's voice used to hang on into the menu, the lobby and the next match).
    if (!game || !game.vehicles || game !== this.vehGame) {
      for (const voice of this.vehVoices.values()) this.vehStopVoice(voice);
      this.vehVoices.clear();
      if (this.vehTone) { this.vehTone.g.gain.value = 0; this.vehTone.am.gain.value = 0; }
      if (this.vehWarn) { this.vehWarn.g.gain.value = 0; this.vehWarn.am.gain.value = 0; }
      this.vehGame = game && game.vehicles ? game : null;
      if (!this.vehGame) return;
    }
    const t = this.ctx.currentTime, now = game.time;
    const ear = ids.length === 1 ? game.players[ids[0]] : null;
    const live = new Set();
    for (const v of game.vehicles) {
      // Which machines are running: driven ones, and for a few seconds after the driver is gone (out,
      // ejected, dead) a drone's rotors or a jet spooling down. Wrecked or left alone: silent.
      const k = v.kind;
      if (v.driver >= 0 && v.alive) v.soundT = now;
      const spool = v.soundT !== undefined && now - v.soundT < 3 && now >= v.soundT;
      const running2 = this.on && running && ids.length > 0 && v.alive && (v.driver >= 0 || (spool && (((k === 'drone' || k === 'mgx') && (v.rotor || 0) > 0.05) || (k === 'jet' && (v.throttle || 0) > 0.02))));
      let voice = this.vehVoices.get(v.id);
      if (!running2) {
        if (voice) { voice.vol.gain.setTargetAtTime(0, t, v.alive ? 0.25 : 0.06); voice.idle = (voice.idle || 0) + 1; if (voice.idle > 90) { this.vehStopVoice(voice); this.vehVoices.delete(v.id); } }
        continue;
      }
      if (!voice || voice.kind !== k) { if (voice) this.vehStopVoice(voice); voice = this.vehVoice(k); this.vehVoices.set(v.id, voice); }
      voice.idle = 0;
      live.add(v.id);
      const inside = ear && ear.veh === v.id;
      let pan = RH.clamp(v.x / (width / 2) * 0.7, -0.8, 0.8), far = 1, mf = 0;
      if (ear && !inside) {
        const reach = k === 'jet' ? 3000 : k === 'drone' ? 400 : k === 'mgx' ? 850 : 1000;
        const src = { x: v.x, y: v.y, z: v.z || 0 };
        const s = placeFar(this, src, ear, reach);
        pan = s.pan; far = s.gain; mf = s.mf;
        // Height: a jet overhead is still loud.
      } else if (ear) pan = 0;
      if (k === 'tank' || k === 'tel') {
        const sp = Math.abs(v.speed || 0), load = RH.clamp(sp / (k === 'tank' ? 500 : 330) + Math.abs(v.accel || 0) / 900, 0, 1.2);
        const f = (k === 'tank' ? 38 : 46) + load * 34;
        voice.a.frequency.setTargetAtTime(f, t, 0.12);
        voice.b.frequency.setTargetAtTime(f * 0.5, t, 0.12);
        voice.chop.frequency.setTargetAtTime(f / 2.2, t, 0.12);
        voice.nf.frequency.setTargetAtTime(220 + load * 500, t, 0.12);
        voice.lp.frequency.setTargetAtTime(Math.min(mf || 20000, 300 + load * 900), t, 0.1);
        if (voice.tn) {
          voice.tb.frequency.setTargetAtTime(4 + sp / 18, t, 0.1);
          voice.td.gain.setTargetAtTime(Math.min(0.25, sp / 1200), t, 0.1);
          voice.tg.gain.setTargetAtTime(Math.min(0.12, sp / 2600), t, 0.1);
        }
        voice.vol.gain.setTargetAtTime((inside ? 0.16 : 0.2 * far) * (0.6 + load * 0.5), t, 0.08);
      } else if (k === 'jet') {
        const thr = v.throttle || 0, ab = v.burner || 0;
        const spool = 0.25 + thr * 0.75;
        // The Red Comet's big engine turns lower and has more bottom to it; in the burst all of it opens up at once.
        const deep = v.comet ? 0.74 : 1, burst = v.boomT > 0 ? 1 : 0;
        voice.a.frequency.setTargetAtTime((500 + spool * 1000) * deep * (1 + burst * 0.35), t, burst ? 0.12 : 0.4);
        voice.b.frequency.setTargetAtTime((110 + spool * 160) * deep * (1 + burst * 0.35), t, burst ? 0.12 : 0.4);
        voice.nf.frequency.setTargetAtTime((500 + spool * 1800) * deep, t, 0.3);
        voice.ng.gain.setTargetAtTime(0.25 + thr * 0.5, t, 0.3);
        voice.rf.frequency.setTargetAtTime(v.comet ? 190 + burst * 220 : 260, t, 0.2);
        voice.rg.gain.setTargetAtTime(ab * 0.9 + thr * 0.25 + (v.comet ? 0.15 + thr * 0.2 : 0) + burst * 0.7, t, burst ? 0.05 : 0.2);
        voice.lp.frequency.setTargetAtTime(Math.min(mf || 20000, inside ? 1500 : 3800), t, 0.2);
        // From outside, ahead of a fast jet is quieter than behind (it outruns its noise).
        let ahead = 1;
        if (ear && !inside) {
          const dx = ear.x - v.x, dy = ear.y - v.y, d = Math.hypot(dx, dy) || 1;
          const f = v.f || [1, 0, 0];
          ahead = 1 - 0.5 * RH.clamp((dx * f[0] + dy * f[1]) / d, 0, 1) * RH.clamp(v.speed / 4000, 0, 1);
          // Faster than its own sound: nothing at all is heard until it has gone by.
          if (burst && v.sonic && dx * f[0] + dy * f[1] > 0) ahead = 0.04;
        }
        voice.vol.gain.setTargetAtTime((inside ? 0.11 : 0.3 * far * ahead) * (0.5 + thr * 0.4 + ab * 0.4), t, 0.15);
      } else if (k === 'mgx') {
        const rot = v.rotor || 0, load = RH.clamp((v.speed || 0) / 780 + Math.max(0, v.vz || 0) / 500, 0, 1.3), spin = v.spool || 0, f = (52 + load * 26) * (0.35 + 0.65 * rot);
        voice.a.frequency.setTargetAtTime(f, t, 0.1);
        voice.b.frequency.setTargetAtTime(f * 2.52, t, 0.1);
        voice.c.frequency.setTargetAtTime(180 + spin * 520, t, 0.05);
        voice.cg.gain.setTargetAtTime(spin * 0.22, t, 0.05);
        voice.chop.frequency.setTargetAtTime(9 + load * 7, t, 0.1);
        voice.nf.frequency.setTargetAtTime(420 + load * 700, t, 0.12);
        voice.ng.gain.setTargetAtTime(0.5 + load * 0.35, t, 0.12);
        voice.lp.frequency.setTargetAtTime(Math.min(mf || 20000, 720 + load * 900 + spin * 500), t, 0.1);
        voice.vol.gain.setTargetAtTime(rot * (inside ? 0.11 : 0.17 * far) * (0.7 + load * 0.4), t, 0.1);
      } else if (k === 'drone') {
        const sp = Math.hypot(v.vx, v.vy), rot = v.rotor || 0;
        const f = 150 + sp / 6 + Math.max(0, v.vz) / 4;
        voice.a.frequency.setTargetAtTime(f * rot, t, 0.08);
        voice.b.frequency.setTargetAtTime(f * rot * 1.02 + 3, t, 0.08);
        voice.nf.frequency.setTargetAtTime(1600, t, 0.2);
        voice.lp.frequency.setTargetAtTime(Math.min(mf || 20000, 1400), t, 0.1);
        // The pilot hears it from where they stand, faintly, plus a little through the tablet.
        voice.vol.gain.setTargetAtTime(rot * (inside ? 0.05 : 0.09 * far), t, 0.08);
      }
      if (voice.pan) voice.pan.pan.setTargetAtTime(pan, t, 0.1);
    }

    // Cockpit tones for the one listening player in a jet: seeker growl, lock tone, missile warning.
    const me = ear && ear.alive && ear.veh >= 0 ? game.vehicles[ear.veh] : null;
    const jet = me && me.kind === 'jet' && me.alive ? me : null;
    let incoming = false;
    if (jet) for (const o of game.ord || []) if (o.type === 'aam' && o.target && o.target.kind === 'veh' && o.target.ref === jet.id) incoming = true;
    const tone = this.vehTone || (this.vehTone = this.vehToneVoice());
    if (tone) {
      const seek = jet && jet.missiles > 0 && !jet.ground ? (jet.lock >= 0 ? RH.clamp(jet.lockT / 1.1, 0, 1) : 0.0) : -1;
      if (seek >= 1) { tone.o.frequency.setTargetAtTime(1600, t, 0.01); tone.g.gain.setTargetAtTime(this.on ? 0.05 : 0, t, 0.02); tone.am.gain.setTargetAtTime(0, t, 0.02); }
      else if (seek > 0) { tone.o.frequency.setTargetAtTime(800 + seek * 400, t, 0.05); tone.g.gain.setTargetAtTime(this.on ? 0.035 : 0, t, 0.05); tone.lfo.frequency.setTargetAtTime(6 + seek * 10, t, 0.05); tone.am.gain.setTargetAtTime(0.035, t, 0.05); }
      // Off means off: the pulse (am) drives the gain too, and left on it kept beeping after a crash.
      else { tone.g.gain.setTargetAtTime(0, t, 0.03); tone.am.gain.setTargetAtTime(0, t, 0.03); }
      const warn = this.vehWarn || (this.vehWarn = this.vehToneVoice());
      if (incoming && this.on) { warn.o.frequency.setTargetAtTime(1100, t, 0.01); warn.lfo.frequency.setTargetAtTime(9, t, 0.02); warn.am.gain.setTargetAtTime(0.06, t, 0.02); warn.g.gain.setTargetAtTime(0.06, t, 0.02); }
      else warn.g.gain.setTargetAtTime(0, t, 0.02), warn.am.gain.setTargetAtTime(0, t, 0.02);
    }
  };

  S.vehToneVoice = function () {
    const c = this.ctx;
    if (!c) return null;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 900;
    const g = c.createGain(); g.gain.value = 0;
    const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 8;
    const am = c.createGain(); am.gain.value = 0;
    lfo.connect(am); am.connect(g.gain);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    o.connect(f); f.connect(g); g.connect(this.out);
    o.start(); lfo.start();
    return { o, g, lfo, am };
  };

  const origConsume = S.consume;
  S.consume = function (events, width, quiet, ids, game) {
    origConsume.call(this, events, width, quiet, ids, game);
    if (!this.ctx || !this.on || !game || !game.vehicles) return;
    const base = quiet ? 0.18 : 1;
    const ear = game && ids && ids.length === 1 ? game.players[ids[0]] : null;
    for (const ev of events) {
      if (!VSND[ev.type]) continue;
      const own = !!ear && ev.id === ear.id && ev.type !== 'vhit' && ev.type !== 'vintercept' && ev.type !== 'icbmhit';
      let v = base, delay = 0;
      this.mf = 0; this.wet = 0.06;
      const reach = BIG.has(ev.type) || ev.weapon === 'shell' || ev.weapon === 'konfetti' ? 1800 : 700;
      if (ear && !own && ev.x !== undefined) {
        // A sonic boom comes off the whole path: it is heard from where the jet passes closest, once it has got there.
        let src = ev, wait = 0;
        if (ev.type === 'vsonic') {
          const along = RH.clamp((ear.x - ev.x) * ev.dx + (ear.y - ev.y) * ev.dy + ((ear.z || 0) - ev.z) * ev.dz, 0, 5200);
          src = { type: ev.type, x: ev.x + ev.dx * along, y: ev.y + ev.dy * along, z: Math.max(0, ev.z + ev.dz * along) };
          wait = along / 4700;
        }
        const s = placeFar(this, src, ear, reach);
        this.pan = s.pan; this.mf = s.mf; v *= s.gain; delay = BIG.has(ev.type) ? s.delay + wait : 0;
      } else this.pan = ear ? 0 : RH.clamp((ev.x || 0) / (width / 2) * 0.7, -0.8, 0.8);
      VSND[ev.type].call(this, ev, v, this.pan, delay, own, game);
    }
  };

  const BIG = new Set(['vboom', 'vdestroy', 'icbmhit', 'icbm', 'vcrash', 'vsonic']);
  const VSND = {
    vfire(ev, v, pan, delay, own) {
      switch (ev.weapon) {
        case 'shell':
          // 120 mm: a hard crack, a chest-thump, and the base answering back.
          this.wet = 0.4;
          this.hiss(0.9 * v, 0.08, 5000, 'lowpass', pan, 0, delay);
          this.tone(0.9 * v, 0.5, 90, 28, 'sine', pan, delay);
          this.tone(0.5 * v, 0.25, 220, 50, 'triangle', pan, delay);
          this.hiss(0.55 * v, 1.4, 500, 'lowpass', pan, 0, delay + 0.03);
          this.hiss(0.18 * v, 2.2, 260, 'lowpass', pan, 0, delay + 0.25);
          if (own) { this.hiss(0.2, 0.25, 3000, 'bandpass', 0, 3, 0.9); this.tone(0.12, 0.05, 900, 600, 'square', 0, 1.0); }
          break;
        case 'konfetti':
          // The biggest party popper there is: the same thump under it, a cork on top, paper rattling out, and a run of bells.
          this.wet = 0.4;
          this.hiss(0.7 * v, 0.06, 6000, 'lowpass', pan, 0, delay);
          this.tone(0.7 * v, 0.4, 110, 34, 'sine', pan, delay);
          this.tone(0.45 * v, 0.09, 900, 180, 'sine', pan, delay);
          for (let i = 0; i < 14; i++) this.hiss(0.1 * v, 0.03, 3000 + Math.random() * 3000, 'bandpass', pan, 2, delay + 0.05 + Math.random() * 0.5);
          [1047, 1319, 1568, 2093, 2637].forEach((f, i) => this.tone(0.075 * v, 0.5, f, f * 0.998, 'triangle', pan, delay + 0.06 + i * 0.055));
          if (own) { this.hiss(0.2, 0.25, 3000, 'bandpass', 0, 3, 0.9); this.tone(0.12, 0.05, 900, 600, 'square', 0, 1.0); }
          break;
        case 'sprinkle':
          this.wet = 0.12;
          this.hiss(0.24 * v, 0.04, 3200, 'lowpass', pan);
          this.tone(0.16 * v, 0.06, 420 + (this.trill = ((this.trill || 0) + 1) % 5) * 90, 240, 'triangle', pan);
          break;
        case 'mg':
          this.wet = 0.12;
          this.hiss(0.32 * v, 0.05, 2600, 'lowpass', pan);
          this.tone(0.22 * v, 0.05, 160, 60, 'square', pan);
          break;
        case 'xmg':
          // Heavier than the tank's: a crack, a thud under it, the case ringing now and then.
          this.wet = 0.16;
          this.hiss(0.4 * v, 0.055, 3400, 'lowpass', pan);
          this.tone(0.34 * v, 0.075, 150 + Math.random() * 14, 46, 'square', pan);
          this.tone(0.2 * v, 0.1, 74, 40, 'sine', pan);
          if (own && Math.random() < 0.3) this.tone(0.022, 0.12, 2600 + Math.random() * 900, 2300, 'triangle', 0, 0.12);
          break;
        case 'cannon':
          // A rotary cannon's rounds blur into a saw-tooth buzz.
          this.wet = 0.05;
          this.hiss(0.25 * v, 0.04, 2200, 'lowpass', pan);
          this.tone(0.2 * v, 0.04, 95, 70, 'sawtooth', pan);
          break;
        case 'dgun':
          this.hiss(0.14 * v, 0.03, 4000, 'highpass', pan);
          this.tone(0.08 * v, 0.03, 420, 200, 'square', pan);
          break;
        case 'aam':
          // Rail release, then the motor's roar sliding away.
          this.hiss(0.3 * v, 0.12, 1800, 'bandpass', pan, 1.2);
          this.hiss(0.45 * v, 1.6, 900, 'lowpass', pan, 0, 0.05);
          this.tone(0.12 * v, 1.4, 260, 90, 'sawtooth', pan, 0.05);
          break;
        case 'bomb':
          this.tone(0.2 * v, 0.08, 300, 120, 'square', pan);
          this.hiss(0.1 * v, 0.2, 2000, 'bandpass', pan, 2);
          break;
        default: break;
      }
    },
    vboom(ev, v, pan, delay) {
      const r = ev.r || 200, big = RH.clamp(r / 250, 0.6, 2);
      this.wet = 0.35;
      this.hiss(0.95 * v, 0.12 * big, 3500, 'lowpass', pan, 0, delay);
      this.tone(0.95 * v, 0.9 * big, 70, 22, 'sine', pan, delay);
      this.hiss(0.7 * v, 1.6 * big, 600, 'lowpass', pan, 0, delay + 0.02);
      this.hiss(0.25 * v, 2.6 * big, 220, 'lowpass', pan, 0, delay + 0.3);
      if (ev.weapon === 'konfetti') {
        // Half the bang goes into a chord.
        [523, 659, 784, 1047, 1568].forEach((f, i) => this.tone(0.1 * v, 0.9, f, f * 0.997, 'triangle', pan, delay + 0.05 + i * 0.03));
        for (let i = 0; i < 16; i++) this.hiss(0.06 * v, 0.04, 3500 + Math.random() * 2500, 'bandpass', pan, 2, delay + 0.1 + Math.random() * 0.9);
      }
      // Debris pattering down.
      for (let i = 0; i < 6; i++) this.hiss(0.05 * v, 0.05, 2500 + Math.random() * 2000, 'bandpass', pan, 3, delay + 0.5 + Math.random() * 1.2);
    },
    vdestroy(ev, v, pan, delay) {
      this.wet = 0.4;
      this.tone(0.8 * v, 1.6, 55, 18, 'sine', pan, delay + 0.05);
      this.hiss(0.6 * v, 2.6, 400, 'lowpass', pan, 0, delay + 0.08);
      if (ev.kind === 'tank') for (let i = 0; i < 8; i++) this.hiss(0.18 * v, 0.12, 1800, 'bandpass', pan, 1.5, delay + 0.4 + i * 0.13 + Math.random() * 0.1);
    },
    vcrash(ev, v, pan, delay) { VSND.vboom.call(this, { r: 300 }, v, pan, delay); },
    vintercept(ev, v, pan) { VSND.vboom.call(this, { r: 250 }, v * 0.8, pan, 0); },
    icbm(ev, v, pan, delay) {
      // Ignition: a rising thunder that holds for seconds.
      this.wet = 0.5;
      this.hiss(0.9 * v, 1, 700, 'lowpass', pan, 0, delay);
      this.hiss(0.5 * v, 1, 180, 'lowpass', pan, 0, delay + 0.2);
      this.tone(0.5 * v, 1, 40, 30, 'sine', pan, delay, 0.25);
    },
    icbmwarn(ev, v, pan, delay, own, game) {
      // The base's siren: everyone hears it, full volume, not placed.
      for (let i = 0; i < 3; i++) this.tone(0.14 * (this.on ? 1 : 0), 0.7, 520, 900, 'sawtooth', 0, i * 0.8, 0.3);
    },
    icbmhit(ev, v, pan, delay) {
      this.wet = 0.6;
      const vv = Math.max(v, 0.35);
      this.hiss(1 * vv, 0.3, 4000, 'lowpass', pan, 0, delay);
      this.tone(1 * vv, 2.8, 50, 14, 'sine', pan, delay);
      this.hiss(0.85 * vv, 4.5, 500, 'lowpass', pan, 0, delay + 0.05);
      this.hiss(0.4 * vv, 7, 140, 'lowpass', pan, 0, delay + 0.6);
    },
    vimpact(ev, v, pan) {
      if (Math.random() < 0.5) this.hiss(0.12 * v, 0.06, ev.veh ? 3200 : 1200, 'bandpass', pan, 2);
    },
    vhit(ev, v, pan) {
      // Steel ringing.
      this.tone(0.18 * v, 0.25, 1300 + Math.random() * 400, 900, 'triangle', pan);
      this.hiss(0.15 * v, 0.05, 4200, 'bandpass', pan, 3);
    },
    vdamage(ev, v, pan, delay, own) {
      if (own) { this.tone(0.25, 0.3, 140, 60, 'square', 0); this.hiss(0.25, 0.2, 1500, 'bandpass', 0, 1.5); }
    },
    venter(ev, v, pan) {
      this.hiss(0.15 * v, 0.08, 1800, 'bandpass', pan, 2);
      this.tone(0.12 * v, 0.12, 180, 120, 'square', pan, 0.08);
      if (ev.kind === 'tank' || ev.kind === 'tel') this.tone(0.2 * v, 0.9, 30, 55, 'sawtooth', pan, 0.25, 0.3);
      if (ev.kind === 'mgx') { this.tone(0.2 * v, 0.9, 24, 60, 'sawtooth', pan, 0.12, 0.3); this.hiss(0.16 * v, 1.1, 700, 'bandpass', pan, 0.8, 0.15); }
      if (ev.kind === 'jet') this.tone(0.1 * v, 1.6, 300, 1800, 'sine', pan, 0.2, 0.6);
    },
    vexit(ev, v, pan) { this.hiss(0.15 * v, 0.08, 1800, 'bandpass', pan, 2); },
    eject(ev, v, pan) {
      this.hiss(0.6 * v, 0.1, 3000, 'lowpass', pan);
      this.hiss(0.4 * v, 0.9, 1200, 'lowpass', pan, 0, 0.05);
    },
    chuteland(ev, v, pan) { this.hiss(0.15 * v, 0.2, 600, 'lowpass', pan); },
    vsmoke(ev, v, pan) { for (let i = 0; i < 6; i++) this.tone(0.14 * v, 0.07, 200, 90, 'square', pan, i * 0.06); this.hiss(0.2 * v, 1.4, 1600, 'bandpass', pan, 0.8, 0.5); },
    voverheat(ev, v, pan, delay, own) {
      this.hiss(0.2 * v, 0.8, 5000, 'highpass', pan);
      if (!(ev.t > 0)) return;
      // The Machine-Gun Extreme boils over: a clank, then steam for as long as it stays shut.
      this.tone(0.3 * v, 0.16, 240, 70, 'square', pan); this.hiss(0.34 * v, 0.7, 2600, 'highpass', pan); this.hiss(0.13 * v, ev.t, 4200, 'highpass', pan, 0, 0.3);
      if (own) for (let i = 0; i < 3; i++) this.tone(0.1, 0.09, 880, 620, 'square', 0, 0.12 + i * 0.16);
    },
    vcool(ev, v, pan, delay, own) { this.tone(0.16 * v, 0.05, 520, 380, 'square', pan); this.hiss(0.14 * v, 0.07, 2200, 'bandpass', pan, 2, 0.05); if (own) { this.tone(0.09, 0.08, 780, 780, 'triangle', 0, 0.08); this.tone(0.1, 0.14, 1170, 1170, 'triangle', 0, 0.17); } },
    vreload(ev, v, pan, delay, own) { if (own) { this.tone(0.15, 0.06, 500, 380, 'square', 0); this.hiss(0.2, 0.1, 1400, 'bandpass', 0, 2, 0.08); } },
    vmode(ev, v, pan, delay, own) { if (own) this.tone(0.12, 0.1, ev.mode ? 700 : 500, ev.mode ? 1000 : 350, 'sine', 0); },
    tellock(ev, v, pan, delay, own) { if (own) { this.tone(0.14, 0.07, 1250, 1250, 'square', 0); this.tone(0.14, 0.07, 1650, 1650, 'square', 0, 0.09); } },
    vtakeoff(ev, v, pan) { this.hiss(0.1 * v, 0.3, 300, 'lowpass', pan); },
    vland(ev, v, pan) { this.hiss(0.35 * v, 0.35, 1800, 'bandpass', pan, 1.2); this.tone(0.15 * v, 0.2, 90, 50, 'sine', pan); },
    vbump(ev, v, pan) { this.tone(0.35 * v, 0.3, 80, 35, 'sine', pan); this.hiss(0.3 * v, 0.2, 900, 'lowpass', pan); },
    vflare(ev, v, pan) { for (let i = 0; i < 4; i++) this.hiss(0.18 * v, 0.12, 2400, 'bandpass', pan, 1.5, i * 0.1); },
    vthunder(ev, v, pan, delay, own) {
      // Lit: a sharp intake, then the burner slamming open.
      this.wet = 0.2;
      const k = own ? 0.7 : v;
      this.hiss(0.35 * k, 0.14, 1400, 'bandpass', pan, 1.4);
      this.tone(0.5 * k, 0.5, 60, 130, 'sine', pan, 0.05, 0.12);
      this.hiss(0.6 * k, 1, 700, 'lowpass', pan, 0, 0.1);
      this.hiss(0.3 * k, 1, 200, 'lowpass', pan, 0, 0.15);
    },
    vsonic(ev, v, pan, delay, own) {
      // Its own pilot only feels the thump through the airframe.
      if (own) { this.wet = 0.05; this.tone(0.5, 0.35, 70, 32, 'sine', 0); this.hiss(0.22, 0.3, 420, 'lowpass', 0); return; }
      // Everyone else: the double crack off the nose and the tail, the push in the chest, the sky rolling after it.
      this.wet = 0.5;
      for (const [at, k] of [[0, 1], [0.115, 0.85]]) {
        this.hiss(k * v, 0.07, 5200, 'lowpass', pan, 0, delay + at);
        this.tone(k * v, 0.42, 82, 24, 'sine', pan, delay + at);
        this.tone(0.4 * k * v, 0.16, 210, 48, 'triangle', pan, delay + at);
      }
      this.hiss(0.6 * v, 1, 420, 'lowpass', pan, 0, delay + 0.16);
      this.hiss(0.3 * v, 1, 190, 'lowpass', pan, 0, delay + 0.6);
      this.hiss(0.14 * v, 1, 140, 'lowpass', pan, 0, delay + 1.25);
    },
    vstrike(ev, v, pan, delay, own) {
      if (ev.on) { for (let i = 0; i < 3; i++) this.tone((own ? 0.16 : 0.1 * v), 0.07, 1300, 1300, 'square', own ? 0 : pan, i * 0.09); this.tone((own ? 0.14 : 0.1 * v), 1.4, 500, 2200, 'sawtooth', own ? 0 : pan, 0.3); }
      else if (own) this.tone(0.12, 0.15, 900, 400, 'square', 0);
    },
    vdrop(ev, v, pan) { this.tone(0.1 * v, 0.06, 900, 500, 'square', pan); },
    vbattery(ev, v, pan, delay, own) { if (own) for (let i = 0; i < 3; i++) this.tone(0.12, 0.12, 700, 700, 'square', 0, i * 0.18); },
    vwarn(ev, v, pan, delay, own) { /* the continuous warning tone is in engines() */ },
    vspawn() {},
    vlost(ev, v, pan, delay, own) { if (own) this.hiss(0.3, 0.6, 3000, 'highpass', 0); },
  };
})(globalThis.RH = globalThis.RH || {});
