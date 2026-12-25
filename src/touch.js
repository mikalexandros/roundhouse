// On-screen controls for phones and tablets: a floating stick under the left thumb, look by dragging
// anywhere on the right, and a ring of signal-lamp buttons under the right thumb. Nothing here knows the
// game: src/game.js asks it for the stick, the look drag and which buttons are held each step.
(function (RH) {
  'use strict';

  // Everything is drawn in "design pixels" for a 390 px tall phone and scaled by --u.
  const CSS = `
html.touchui, html.touchui body { overscroll-behavior: none; -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; touch-action: manipulation; -webkit-user-select: none; user-select: none; }
#tui { position: fixed; inset: 0; z-index: 20; display: none; --u: 1; --sl: 0px; --sr: 0px; --st: 0px; --sb: 0px; touch-action: none; user-select: none; -webkit-user-select: none; }
html.touchui.playing #tui { display: block; }
#tui .tzone { position: absolute; inset: 0; touch-action: none; }
#tui .tstick { position: absolute; left: 0; top: 0; width: calc(132px * var(--u)); height: calc(132px * var(--u)); margin: calc(-66px * var(--u)) 0 0 calc(-66px * var(--u)); pointer-events: none; opacity: .4; transition: opacity .15s; will-change: transform; }
#tui .tstick.live { opacity: 1; }
#tui .tstick i { position: absolute; border-radius: 50%; }
#tui .tbase { inset: 0; background: radial-gradient(circle, rgba(14, 13, 12, .12) 0, rgba(14, 13, 12, .5) 100%); border: 2px solid rgba(238, 232, 218, .5); }
#tui .tknob { left: 50%; top: 50%; width: calc(58px * var(--u)); height: calc(58px * var(--u)); margin: calc(-29px * var(--u)) 0 0 calc(-29px * var(--u)); background: rgba(238, 232, 218, .86); border: 2px solid rgba(11, 10, 9, .6); box-shadow: 0 2px 8px rgba(0, 0, 0, .5); will-change: transform; }
#tui .tstick.live .tknob { background: var(--amber); }

#tui .tb { position: absolute; display: grid; place-items: center; padding: 0; text-align: center; touch-action: none; user-select: none; -webkit-user-select: none; cursor: pointer;
  --d: calc(var(--s) * var(--u) * 1px);
  width: var(--d); height: var(--d); border-radius: 50%;
  right: calc(var(--sr) + (var(--r) - var(--s) / 2) * var(--u) * 1px + 8px);
  bottom: calc(var(--sb) + (var(--b) - var(--s) / 2) * var(--u) * 1px + 4px);
  color: var(--paper); background: rgba(14, 13, 12, .58); border: 2px solid rgba(238, 232, 218, .62); box-shadow: 0 2px 10px rgba(0, 0, 0, .45);
  font: 700 calc(11.5px * var(--u) * var(--fs, 1))/1 var(--ui); letter-spacing: .05em; white-space: nowrap; text-transform: uppercase; transition: background .08s, color .08s, opacity .15s, transform .08s; }
/* A little more to hit than what is drawn: a thumb lands off-centre, and the gaps are wide enough to share. */
#tui .tb::after { content: ""; position: absolute; inset: -3px; border-radius: 50%; }
#tui .tb span { pointer-events: none; padding-left: .1em; }
#tui .tb.fire { background: rgba(255, 75, 43, .78); border-color: rgba(255, 226, 214, .92); font: 900 calc(26px * var(--u))/1 var(--display); letter-spacing: .06em; }
#tui .tb.down { background: rgba(238, 232, 218, .94); color: var(--ink); transform: scale(.93); }
#tui .tb.fire.down { background: #ff8a6e; color: #fff; }
#tui .tb.on { background: var(--amber); border-color: #ffe3a0; color: var(--ink); }
#tui .tb.dim { opacity: .3; }
#tui .tb.storm { background: rgba(75, 18, 145, .82); border-color: #e6bcff; color: #fff; display: none; }
#tui .tb.storm.have, #tui .tb.tp.have { display: grid; }
#tui .tb.tp { background: rgba(10, 70, 120, .82); border-color: #9fe6ff; color: #fff; display: none; text-transform: none; }
#tui .tb.hint { border-color: var(--amber); color: var(--amber); animation: tpulse 1.1s ease-out infinite; }
#tui .tb.hint.down { color: var(--ink); }
@keyframes tpulse { from { box-shadow: 0 0 0 0 rgba(255, 180, 58, .7), 0 2px 10px rgba(0, 0, 0, .45); } to { box-shadow: 0 0 0 calc(14px * var(--u)) rgba(255, 180, 58, 0), 0 2px 10px rgba(0, 0, 0, .45); } }

#tui .tpause { position: absolute; top: calc(var(--st) + 10px); right: calc(var(--sr) + 12px); width: max(44px, calc(46px * var(--u))); height: max(44px, calc(46px * var(--u))); padding: 0; border-radius: 50%; display: grid; place-items: center; touch-action: none; cursor: pointer;
  background: rgba(14, 13, 12, .58); border: 2px solid rgba(238, 232, 218, .5); }
#tui .tpause::before, #tui .tpause::after { content: ""; grid-area: 1 / 1; width: 4px; height: 38%; background: var(--paper); border-radius: 1px; }
#tui .tpause::before { transform: translateX(-5px); }
#tui .tpause::after { transform: translateX(5px); }
#tui .tpause.down { background: rgba(238, 232, 218, .9); }
#tui .tpause.down::before, #tui .tpause.down::after { background: var(--ink); }

/* The match screen on a touch device: the read-outs make room for the thumbs. Health and ammo sit side by
   side in the free stretch of the bottom edge between the stick and the buttons (--tmid is its middle, --tz
   shrinks them when it is narrow), the two gun slots above them. */
html.touchui .pane .hp { left: auto; right: calc(100% - var(--tmid, 50%) + 4px); bottom: 8px; }
html.touchui .pane .ammo { right: auto; left: calc(var(--tmid, 50%) + 4px); bottom: 8px; text-align: left; border-right: 0; border-left: 4px solid var(--team); }
html.touchui .pane .hp, html.touchui .pane .ammo { zoom: calc(var(--hs, 1) * var(--tz, 1)); }
html.touchui .pane .slots, html.touchui .pane.narrow .slots { right: auto; left: var(--tmid, 50%); bottom: 112px; transform: translateX(-50%); zoom: calc(var(--hs, 1) * var(--tz, 1)); }
html.touchui .pane.short .slots, html.touchui .pane.narrow .slots { bottom: 100px; }
html.touchui .pane .prompt { bottom: 40%; max-width: 62%; }
html.touchui .pane.short .hp, html.touchui .pane.narrow .hp { width: 150px; }
html.touchui .pane.short .ammo, html.touchui .pane.narrow .ammo { min-width: 84px; }
html.touchui #score { top: 8px; }
/* The two gun slots can be tapped: make them big enough for a thumb. */
html.touchui .pane .slots div { padding-top: 8px; padding-bottom: 8px; padding-right: 12px; }
html.touchui .pane .slots div b { top: 9px; }

/* Portrait on a phone: the shooter needs the wide view, so ask for it rather than squeeze it. */
#rotate { position: fixed; inset: 0; z-index: 40; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 32px; text-align: center; background: rgba(8, 7, 6, .94); }
#rotate svg { width: 84px; height: 84px; color: var(--signal); animation: tturn 2.4s var(--ease) infinite; }
#rotate b { font: 900 44px/.9 var(--display); text-transform: uppercase; }
#rotate p { max-width: 20em; font: 600 17px/1.3 var(--ui); letter-spacing: .04em; color: var(--dim); }
@keyframes tturn { 0%, 15% { transform: rotate(0); } 55%, 100% { transform: rotate(-90deg); } }
@media (orientation: portrait) and (max-width: 639px) { html.touchui.playing #rotate { display: flex; } }
`;

  // [id, label, right, bottom, size]: the centre of each button from the bottom-right corner, in design pixels.
  // Fire is the big one in the corner; Aim and Jump sit a thumb's reach from it; the rest fan out along an arc.
  // Every button is at least 56 design pixels (48 px on the smallest phone) and the gaps are 8 or more.
  const BUTTONS = [
    ['fire', 'Fire', 84, 88, 96],
    ['ads', 'Aim', 196, 74, 64],
    ['jump', 'Jump', 76, 200, 64],
    ['reload', 'Reload', 176, 156, 56],
    ['dash', 'Dash', 276, 112, 56],
    ['cycle', 'Switch', 180, 238, 56],
    ['swap', 'Use', 72, 290, 56],
    ['stance', 'Duck', 272, 198, 56],
    // Only there while you carry a lightning cloud.
    ['storm', 'Storm', 272, 284, 60],
    // The same for /tp.
    ['tp', '/tp', 176, 322, 56],
  ];
  // How far in from the right edge the buttons reach (the furthest one's outer edge), in design pixels.
  const REACH = 276 + 28;
  const LABEL = { fire: 'Fire', ads: 'Aim', jump: 'Jump', reload: 'Reload', dash: 'Dash', cycle: 'Switch', swap: 'Use', stance: 'Duck', storm: 'Storm', tp: '/tp' };
  // What the buttons do inside a machine (src/vehicles.js); null is a button that does nothing there.
  const MACHINE = {
    tank: { ads: 'Sight', cycle: 'Gun', dash: 'Smoke', jump: null, reload: null, stance: null },
    jet: { ads: 'Missile', jump: 'Bomb', dash: 'Flares', swap: 'Eject', cycle: null, reload: null, stance: null },
    // The Red Comet: a jet whose Reload button is the Thunderclap.
    comet: { ads: 'Missile', jump: 'Bomb', dash: 'Flares', swap: 'Eject', cycle: null, reload: 'Boom', stance: null },
    drone: { ads: 'Strike', jump: 'Up', dash: 'Down', cycle: 'Grenade', reload: 'Dive', stance: null },
    mgx: { ads: 'Sight', jump: 'Up', dash: 'Down', cycle: null, reload: null, stance: null },
    tel: { ads: 'Set up', jump: null, dash: null, cycle: null, reload: null, stance: null },
  };
  // Sights are held on foot and in a tank; in the others the button is a one-off command.
  const MOMENTARY = new Set(['jet', 'comet', 'drone', 'tel']);

  const MOVE_SPLIT = 0.46; // left of this a touch is the stick, right of it the look drag
  const DEAD = 0.1;

  const el = (tag, cls, parent) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  };

  class Touch {
    // o: { onPause(), onFirstTouch() }
    constructor(o) {
      this.o = o || {};
      this.on = false;
      this.playing = false;
      this.state = {};
      this.ptrs = new Map();
      this.moveId = -1; this.lookId = -1;
      this.ox = 0; this.oy = 0; this.sx = 0; this.sy = 0;
      this.dx = 0; this.dy = 0;
      this.kind = '';
      this.slotPulse = [false, false];
      this.haptics = true;
      this.safe = { l: 0, r: 0, t: 0, b: 0 };
      this.u = 1;
      this.build();
      this.layout();
      window.addEventListener('resize', () => this.layout());
      window.addEventListener('orientationchange', () => setTimeout(() => this.layout(), 200));
    }

    build() {
      const style = el('style');
      style.textContent = CSS;
      document.head.appendChild(style);
      const root = (this.root = el('div'));
      root.id = 'tui';
      document.body.appendChild(root);
      const zone = (this.zone = el('div', 'tzone', root));
      this.stickEl = el('div', 'tstick', root);
      this.baseEl = el('i', 'tbase', this.stickEl);
      this.knobEl = el('i', 'tknob', this.stickEl);

      for (const [id, label, r, b, s] of BUTTONS) {
        const btn = el('button', 'tb ' + id, root);
        btn.type = 'button';
        btn.tabIndex = -1;
        btn.style.setProperty('--r', r);
        btn.style.setProperty('--b', b);
        btn.style.setProperty('--s', s);
        btn.setAttribute('aria-label', label);
        const text = el('span', '', btn);
        text.textContent = label;
        this.state[id] = { el: btn, label: text, down: false, pulse: false, on: false, id: -1, momentary: false };
        this.bindButton(id, btn);
      }
      const pause = (this.pauseEl = el('button', 'tpause', root));
      pause.type = 'button';
      pause.tabIndex = -1;
      pause.setAttribute('aria-label', 'Pause');
      pause.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.seen(e);
        pause.classList.add('down');
        if (this.o.onPause) this.o.onPause();
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pause.addEventListener(ev, () => pause.classList.remove('down'));

      // The stick and the look drag share the one surface behind the buttons.
      zone.addEventListener('pointerdown', (e) => this.zoneDown(e));
      zone.addEventListener('pointermove', (e) => this.zoneMove(e));
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, (e) => this.zoneUp(e));
      root.addEventListener('contextmenu', (e) => e.preventDefault());

      // Turn the phone: the match waits behind this card (src/game.js stops the clock too).
      const rot = (this.rotateEl = el('div'));
      rot.id = 'rotate';
      rot.setAttribute('role', 'alert');
      rot.innerHTML = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><rect x="19" y="5" width="26" height="54" rx="5"/><path d="M28 11h8"/></svg><b>Turn your phone</b><p>Roundhouse is played sideways. Rotate the screen to carry on.</p>';
      const menu = el('button', 'btn sm', rot);
      menu.type = 'button';
      menu.textContent = 'Pause menu';
      menu.addEventListener('click', () => { if (this.o.onPause) this.o.onPause(); });
      document.body.appendChild(rot);
    }

    bindButton(id, btn) {
      const st = this.state[id];
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.seen(e);
        try { btn.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
        if (st.id >= 0) return;
        st.id = e.pointerId;
        this.buzz(id === 'fire' ? 6 : 10);
        if (id === 'ads' && !st.momentary) st.on = !st.on;
        else { st.down = true; st.pulse = true; }
        // Fire also steers: drag from it to look while firing.
        if (id === 'fire') this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.paint(id);
      });
      btn.addEventListener('pointermove', (e) => {
        if (e.pointerId === st.id && id === 'fire') this.lookMove(e);
      });
      const up = (e) => {
        if (e.pointerId !== st.id) return;
        st.id = -1; st.down = false;
        this.ptrs.delete(e.pointerId);
        this.paint(id);
      };
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, up);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    paint(id) {
      const st = this.state[id];
      st.el.classList.toggle('down', st.down);
      st.el.classList.toggle('on', st.on);
      if (id === 'ads') st.el.setAttribute('aria-pressed', st.on ? 'true' : 'false');
    }

    // A button that is only there while there is something to use it for; dim: there, but not ready.
    show(id, on, dim) {
      const st = this.state[id];
      if (st.have !== on) { st.have = on; st.el.classList.toggle('have', on); }
      if (st.dim !== !!dim) { st.dim = !!dim; st.el.classList.toggle('dim', st.dim); }
    }

    // A short buzz (Android; iPhones have no web vibration). ms is a length or a pattern.
    buzz(ms) {
      if (!this.on || !this.haptics || !navigator.vibrate) return;
      try { navigator.vibrate(ms); } catch (err) { /* not allowed right now */ }
    }

    // A tap on one of the two gun slots in the read-out switches to it (the slot labels sit under the zone).
    slotAt(e) {
      const list = document.querySelectorAll('.pane .slots > div');
      for (let i = 0; i < list.length && i < 2; i++) {
        const r = list[i].getBoundingClientRect();
        if (r.width && e.clientX >= r.left - 8 && e.clientX <= r.right + 8 && e.clientY >= r.top - 14 && e.clientY <= r.bottom + 10) return i;
      }
      return -1;
    }

    // A real touch: tell the game, which turns the controls on for a laptop with a touch screen.
    seen(e) { if (e.pointerType === 'touch' && this.o.onFirstTouch) this.o.onFirstTouch(); }

    // ----- the stick and the look drag -----
    zoneDown(e) {
      if (!this.playing) return;
      e.preventDefault();
      this.seen(e);
      const slot = this.slotAt(e);
      if (slot >= 0) { this.slotPulse[slot] = true; this.buzz(8); return; }
      try { this.zone.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
      const left = e.clientX < window.innerWidth * MOVE_SPLIT;
      if (left && this.moveId < 0) {
        this.moveId = e.pointerId;
        const R = 66 * this.u + 8, s = this.safe;
        // The stick opens under the thumb but stays whole on the screen.
        this.ox = Math.max(s.l + R, Math.min(window.innerWidth * MOVE_SPLIT, e.clientX));
        this.oy = Math.max(R, Math.min(window.innerHeight - s.b - R, e.clientY));
        this.stickEl.classList.add('live');
        this.stickMove(e);
      } else if (this.lookId < 0) {
        this.lookId = e.pointerId;
        this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
    }

    zoneMove(e) {
      if (e.pointerId === this.moveId) this.stickMove(e);
      else if (e.pointerId === this.lookId) this.lookMove(e);
    }

    zoneUp(e) {
      if (e.pointerId === this.moveId) this.stickEnd();
      else if (e.pointerId === this.lookId) { this.lookId = -1; this.ptrs.delete(e.pointerId); }
    }

    stickMove(e) {
      const R = 52 * this.u;
      let ex = e.clientX - this.ox, ey = e.clientY - this.oy, d = Math.hypot(ex, ey);
      // Dragged well past the rim, the stick follows the thumb so coming back is always a short way.
      const far = R * 1.35;
      if (d > far) {
        const k = (d - far) / d;
        this.ox += ex * k; this.oy += ey * k;
        ex = e.clientX - this.ox; ey = e.clientY - this.oy; d = Math.hypot(ex, ey);
      }
      const m = Math.min(1, d / R);
      const k = m < DEAD ? 0 : (m - DEAD) / (1 - DEAD);
      this.sx = d ? (ex / d) * k : 0;
      this.sy = d ? (ey / d) * k : 0;
      this.stickTo(this.ox, this.oy, d ? (ex / d) * Math.min(d, R) : 0, d ? (ey / d) * Math.min(d, R) : 0);
    }

    stickEnd() {
      this.moveId = -1;
      this.sx = this.sy = 0;
      this.stickEl.classList.remove('live');
      this.home();
    }

    stickTo(x, y, kx, ky) {
      this.stickEl.style.transform = `translate(${x}px, ${y}px)`;
      this.knobEl.style.transform = `translate(${kx}px, ${ky}px)`;
    }

    // The faint ring where the stick opens by default.
    home() {
      const s = this.safe;
      this.stickTo(s.l + 26 * this.u + 66 * this.u, window.innerHeight - s.b - 20 * this.u - 66 * this.u, 0, 0);
    }

    lookMove(e) {
      const p = this.ptrs.get(e.pointerId);
      if (!p) return;
      // Coalesced moves carry every sample the screen made between frames.
      const list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      for (const q of list && list.length ? list : [e]) { this.dx += q.clientX - p.x; this.dy += q.clientY - p.y; p.x = q.clientX; p.y = q.clientY; }
    }

    // ----- layout -----
    measureSafe() {
      let probe = this.probe;
      if (!probe) {
        probe = this.probe = el('div', '', document.body);
        probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      }
      const c = getComputedStyle(probe);
      this.safe = { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 };
    }

    layout() {
      this.measureSafe();
      const W = window.innerWidth, H = window.innerHeight;
      this.u = Math.max(0.9, Math.min(1.35, Math.min(H / 390, W / 800)));
      const st = this.root.style;
      st.setProperty('--u', this.u.toFixed(3));
      st.setProperty('--sl', this.safe.l + 'px');
      st.setProperty('--sr', this.safe.r + 'px');
      st.setProperty('--st', this.safe.t + 'px');
      st.setProperty('--sb', this.safe.b + 'px');
      // The free stretch of the bottom edge, between the stick and the buttons, is where the read-outs go.
      const zl = this.safe.l + 164 * this.u, zr = W - (this.safe.r + 8 + REACH * this.u);
      const doc = document.documentElement.style;
      doc.setProperty('--tmid', ((zl + zr) / 2).toFixed(1) + 'px');
      doc.setProperty('--tz', Math.max(0.7, Math.min(1, (zr - zl) / 280)).toFixed(3));
      if (this.moveId < 0) this.home();
    }

    // ----- what the game reads -----
    // How far in from the sides the read-outs must stay (a notch or rounded corner).
    get inset() { return Math.max(this.safe.l, this.safe.r); }

    set enabled(v) {
      v = !!v;
      if (v === this.on) return;
      this.on = v;
      document.documentElement.classList.toggle('touchui', v);
      if (!v) this.reset();
      this.layout();
    }
    get enabled() { return this.on; }

    setPlaying(v) {
      v = !!v;
      this.playing = v;
      document.documentElement.classList.toggle('playing', v);
      if (!v) this.reset();
    }

    // Lets go of everything: a fresh screen, a lost focus.
    reset() {
      this.moveId = this.lookId = -1;
      this.ptrs.clear();
      this.sx = this.sy = this.dx = this.dy = 0;
      this.slotPulse[0] = this.slotPulse[1] = false;
      this.stickEl.classList.remove('live');
      this.home();
      for (const id in this.state) {
        const st = this.state[id];
        st.down = st.pulse = st.on = false; st.id = -1;
        this.paint(id);
      }
    }

    // Stick deflection, -1 to 1 each way; y is down the screen.
    stick() { return [this.sx, this.sy]; }

    // Pixels dragged since the last call.
    take() { const r = [this.dx, this.dy]; this.dx = this.dy = 0; return r; }

    held(id) { const st = this.state[id]; return !!st && (st.down || st.pulse || st.on); }

    // A press shorter than a sim step still counts once; the game calls this after each step.
    endStep() { for (const id in this.state) this.state[id].pulse = false; this.slotPulse[0] = this.slotPulse[1] = false; }

    // A slot was tapped in the read-out (1 or 2).
    slot(n) { return this.slotPulse[n - 1]; }

    // The sights toggle comes off when the gun changes or the fighter dies.
    clearAim() { const st = this.state.ads; if (st.on) { st.on = false; this.paint('ads'); } }

    // What the buttons are called and do: on foot (''), or in a machine ('tank', 'jet', 'comet', 'drone', 'tel').
    // The game only knows a jet as a jet; the read-out (src/vehhud.js) says when the one being flown is the Red Comet.
    context(kind) {
      kind = kind === 'jet' && RH.flyingComet ? 'comet' : kind || '';
      if (kind === this.kind) return;
      this.kind = kind;
      const m = MACHINE[kind] || {};
      for (const id in this.state) {
        const st = this.state[id];
        const name = id in m ? m[id] : LABEL[id];
        const text = name || LABEL[id];
        if (st.label.textContent !== text) {
          st.label.textContent = text; st.el.setAttribute('aria-label', text);
          // Longer names (Missile, Grenade) shrink to stay inside the ring.
          st.el.style.setProperty('--fs', text.length > 7 ? 0.78 : text.length > 6 ? 0.86 : 1);
        }
        st.el.classList.toggle('dim', name === null);
      }
      this.state.ads.momentary = MOMENTARY.has(kind);
      this.clearAim();
    }

    // The Use button lights up when there is something to use.
    hintUse(on) { this.state.swap.el.classList.toggle('hint', !!on); }
  }

  RH.Touch = Touch;
})((globalThis.RH = globalThis.RH || {}));
