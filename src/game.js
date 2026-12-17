// Input, screens and the main loop.
(function (RH) {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STEP = 1 / 60;
  // Radians of turn per mouse count at look speed 1.
  const MOUSE_RAD = 0.0022;
  const store = {
    get(k, d) { try { return localStorage.getItem('roundhouse.' + k) || d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('roundhouse.' + k, v); } catch (e) { /* private window */ } },
  };

  function start(saved) {
    if (!window.THREE) { fail('The 3D library did not load. Reload the page.'); return; }
    const canvas = $('view');
    const params = new URLSearchParams(location.search);
    // One arena and nav grid per map, built the first time the map is picked.
    const layouts = RH.LAYOUTS || { roundhouse: RH.LAYOUT };
    const maps = {};
    const mapData = (name) => {
      if (!maps[name]) { const a = RH.buildArena(layouts[name]); maps[name] = { arena: a, nav: new RH.Nav(a) }; }
      return maps[name];
    };
    // ?map=beach picks the map for this visit only, for testing.
    let mapName = [params.get('map'), saved && saved.map, store.get('map', 'roundhouse')].find((m) => m && layouts[m]) || 'roundhouse';
    let arena = mapData(mapName).arena, nav = mapData(mapName).nav;
    let view;
    try { view = new RH.View(canvas, arena); } catch (e) { console.error(e); fail('This browser could not start 3D graphics.'); return; }
    const hud = new RH.Hud($('panes'), arena);
    const sound = new RH.Sound();

    let difficulty = store.get('difficulty', 'hard');
    if (!RH.SKILLS[difficulty]) difficulty = 'hard';
    let split = store.get('split', 'side') === 'stacked' ? 'stacked' : 'side';
    let look = RH.clamp(Number(store.get('look', '1')) || 1, 0.3, 2.5);
    sound.on = store.get('sound', 'on') === 'on';

    let game, bots, mode = 'attract', screen = 'menu', overAt = 0, names = ['', ''], botsHeld = false;
    let seed = (performance.timeOrigin | 0) >>> 0;
    const keys = new Set(), tapped = new Set();
    const mouse = { down: false, tapped: false, ads: false, dx: 0, dy: 0, rx: 0, ry: 0, raw: false, drag: false };
    let padStartHeld = false, wasLocked = false, lostLock = -1000, shownAt = 0, lastWheel = 0, menuPad = '';
    // Queued wheel switches; each is fed to the sim as one press with a release step after it.
    let wheelAcc = 0, wheelQ = 0, wheelOn = false;
    // What each player last touched: aim help is for sticks and keys, not the mouse.
    const onPad = [false, false];

    // Online: 'host' runs the match as player 0, 'guest' is player 1 and draws the host's reports.
    let link = null, remoteName = '';
    const online = () => mode === 'host' || mode === 'guest';
    const viewIds = () => (mode === '2p' ? [0, 1] : mode === '1p' || mode === 'host' ? [0] : mode === 'guest' ? [1] : []);

    function resize() {
      view.resize(canvas.clientWidth, canvas.clientHeight);
      hud.layout(view.rects(Math.max(1, viewIds().length), split === 'stacked'));
    }
    window.addEventListener('resize', resize);

    function newGame(next) {
      mode = next;
      seed = (seed + 7919) >>> 0;
      game = new RH.Game(arena, { seed, toWin: mode === 'attract' ? 99 : 7 });
      game.guest = mode === 'guest';
      if (mode === 'attract') bots = [new RH.Bot(game, nav, 0, 'hard', seed + 1), new RH.Bot(game, nav, 1, 'hard', seed + 2)];
      else bots = mode === '1p' ? [null, new RH.Bot(game, nav, 1, difficulty, seed + 3)] : [null, null];
      names = mode === '1p' ? ['You', 'Bot'] : mode === 'host' ? ['You', remoteName || 'Guest'] : mode === 'guest' ? [remoteName || 'Host', 'You'] : ['Player 1', 'Player 2'];
      resetNet();
      view.reset();
      hud.setup(viewIds().map((id) => ({ id, name: names[id], swapKey: id === 0 || online() ? 'E' : "'", switchKey: id === 0 || online() ? 'Q' : ']' })));
      resize();
      overAt = 0;
    }

    function show(next) {
      screen = next;
      shownAt = performance.now();
      // Hidden tabs stop drawing frames, so the engines are cut here as well.
      if (next !== 'play' && game) sound.engines(game, [], arena.w, false);
      $('menu').hidden = next !== 'menu';
      $('pause').hidden = next !== 'pause';
      $('over').hidden = next !== 'over';
      $('hud').hidden = next === 'menu' || next === 'net';
      keys.clear(); tapped.clear(); wheelQ = 0; wheelAcc = 0;
      mouse.down = mouse.tapped = mouse.drag = mouse.ads = false;
      mouse.dx = mouse.dy = mouse.rx = mouse.ry = 0; mouse.raw = false;
      if (next !== 'play' && document.pointerLockElement) document.exitPointerLock();
      $('net').hidden = next !== 'net';
      closeSheets();
      view.showcase = next === 'menu' || next === 'net';
      // Online the match cannot stop: the pause card is only a way out.
      $('pausetitle').textContent = online() ? 'Still playing' : 'Paused';
      if (next === 'pause') $('resume').focus();
      if (next === 'over') $('rematch').focus();
      if (next === 'play' && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }

    // Only works from a click or key press; some frames refuse it.
    // Raw mouse counts where the browser offers them (no OS acceleration), plain lock otherwise.
    let rawOk = true, locking = false;
    function lock() {
      try {
        if (!canvas.requestPointerLock || document.pointerLockElement === canvas || locking) return;
        const plain = () => { const d = canvas.requestPointerLock(); if (d && d.catch) d.catch(() => {}); };
        const done = rawOk ? canvas.requestPointerLock({ unadjustedMovement: true }) : canvas.requestPointerLock();
        if (done && done.then) {
          locking = true;
          done.then(() => { locking = false; }, (err) => {
            locking = false;
            // Only fall back when raw input is the problem, not when the lock itself was refused.
            if (rawOk && err && err.name === 'NotSupportedError') { rawOk = false; try { plain(); } catch (e) { /* drag to look */ } }
          });
        }
      } catch (e) {
        if (rawOk) { rawOk = false; try { canvas.requestPointerLock(); } catch (e2) { /* drag to look instead */ } }
      }
    }

    function play(m) {
      sound.wake();
      newGame(m);
      show('play');
      lock();
    }
    function resume() { show('play'); lock(); }
    function toMenu(why) {
      if (link) { const l = link; link = null; l.close(); }
      endHosting();
      $('notice').textContent = typeof why === 'string' ? why : '';
      $('notice').hidden = typeof why !== 'string' || !why;
      newGame('attract');
      show('menu');
      $('one').focus();
    }

    // ---------- input ----------
    const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyQ', 'KeyR', 'Semicolon', 'BracketRight', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'Comma', 'Period', 'Slash', 'Quote', 'PageUp', 'PageDown', 'Tab']);
    window.addEventListener('keydown', (e) => {
      const typing = !!(e.target && e.target.tagName === 'INPUT' && e.target.type !== 'range');
      if (e.code === 'KeyM' && !e.repeat && !typing) toggleSound();
      if ((screen === 'menu' || screen === 'net') && menuKey(e, typing)) return;
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        if (screen === 'play') show('pause');
        else if (screen === 'pause' && performance.now() - lostLock > 300) resume();
        return;
      }
      // A held or late fire key must not skip the result.
      if (screen === 'over' && ['Enter', 'NumpadEnter', 'Space'].includes(e.code) && (e.repeat || performance.now() - shownAt < 800)) e.preventDefault();
      if (screen !== 'play' || e.metaKey || e.altKey) return;
      // Windows can lose the release of one Shift while the other is down.
      if (!e.shiftKey) { keys.delete('ShiftLeft'); keys.delete('ShiftRight'); }
      onPad[mode === '2p' && /^(Arrow|Enter|NumpadEnter|Comma|Period|Slash|Quote|Semicolon|BracketRight|ShiftRight|Page)/.test(e.code) ? 1 : 0] = false;
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) tapped.add(e.code);
      keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      keys.delete(e.code);
      if (!e.shiftKey) { keys.delete('ShiftLeft'); keys.delete('ShiftRight'); }
      if (e.code === 'Space' && screen === 'over' && performance.now() - shownAt < 800) e.preventDefault();
    });
    window.addEventListener('blur', () => { keys.clear(); mouse.down = mouse.ads = false; if (screen === 'play') show('pause'); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'play') show('pause'); });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      // Esc releases the mouse before the page sees the key, so treat that as pause.
      if (!locked && wasLocked && screen === 'play') { lostLock = performance.now(); show('pause'); }
      wasLocked = locked;
    });
    document.addEventListener('pointerlockerror', () => {});
    // Mouse motion is counted from one source per frame: raw pointer updates arrive as the
    // mouse reports, ordinary moves are batched to the frame and can land a frame late.
    // Both are summed apart and the raw sum wins when there is one, so nothing doubles.
    const moveFrom = (e, raw) => {
      if (screen !== 'play' || !(document.pointerLockElement === canvas || mouse.drag)) return;
      // A browser glitch can report a jump of thousands; ordinary flicks stay well inside this.
      const x = RH.clamp(e.movementX || 0, -600, 600), y = RH.clamp(e.movementY || 0, -600, 600);
      // Once raw updates have been seen they are the only source: the batched moves carry the same
      // motion again, and taking them in a frame with no raw update (the tail of a flick) doubled it.
      if (raw) { mouse.rx += x; mouse.ry += y; mouse.raw = true; mouse.rawSeen = true; } else if (!mouse.rawSeen) { mouse.dx += x; mouse.dy += y; }
      if (x || y) onPad[0] = false;
    };
    window.addEventListener('mousemove', (e) => moveFrom(e, false));
    if ('onpointerrawupdate' in window) window.addEventListener('pointerrawupdate', (e) => { if (e.pointerType === 'mouse') moveFrom(e, true); });
    // Motion gathered since the last frame, from whichever source had it.
    const takeMouse = () => {
      const x = mouse.raw || mouse.rawSeen ? mouse.rx : mouse.dx, y = mouse.raw || mouse.rawSeen ? mouse.ry : mouse.dy;
      mouse.dx = mouse.dy = mouse.rx = mouse.ry = 0;
      mouse.raw = false;
      return [x, y];
    };
    canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (screen !== 'play') return;
      window.focus();
      if (online()) sound.wake();
      onPad[0] = false;
      const locked = document.pointerLockElement === canvas;
      if (!locked) { mouse.drag = true; lock(); }
      if (e.button === 0) mouse.down = mouse.tapped = true;
      if (e.button === 2) mouse.ads = true;
    });
    window.addEventListener('wheel', (e) => {
      if (screen !== 'play') return;
      // Every wheel notch is one switch, queued so none is lost however fast it spins.
      // A trackpad's stream of small deltas adds up to notches instead of flooding.
      const now = performance.now();
      if (now - lastWheel > 250) wheelAcc = 0;
      lastWheel = now;
      wheelAcc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      while (Math.abs(wheelAcc) >= 50) { wheelQ = Math.min(4, wheelQ + 1); wheelAcc -= Math.sign(wheelAcc) * 50; }
    }, { passive: true });
    window.addEventListener('mouseup', (e) => { if (e.button === 2) mouse.ads = false; if (e.button === 0) mouse.down = false; mouse.drag = e.buttons > 0 && mouse.drag; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const held = (...codes) => codes.some((c) => keys.has(c) || tapped.has(c));
    const axis = (neg, pos) => (held(...pos) ? 1 : 0) - (held(...neg) ? 1 : 0);

    // Read once per frame: every sim step in a frame sees the same pad state.
    let padList = [], padFrame = -1, frameNo = 0;
    function pads() {
      if (padFrame === frameNo) return padList;
      padFrame = frameNo;
      try { padList = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : []; } catch (e) { padList = []; }
      return padList;
    }

    // One pad goes to player 2; with two, one each. Alone, any pad is yours.
    function padFor(id) {
      const list = pads();
      if (mode === '1p' || online()) return list[0];
      if (list.length >= 2) return list[id];
      return id === 1 ? list[0] : undefined;
    }

    // Where the sights need to be to hit the other player, if they can be seen.
    function target(id) {
      const me = game.players[id], foe = game.players[1 - id];
      if (!me.alive || !foe.alive) return null;
      const d = RH.hypot(foe.x - me.x, foe.y - me.y);
      if (d > 1500 || d < 1) return null;
      const eye = me.z + RH.EYE;
      const chest = [50, 64, 30].find((h) => game.clear3(me.x, me.y, eye, foe.x, foe.y, foe.z + h));
      if (chest === undefined) return null;
      const w = RH.WEAPONS[game.weaponOf(me)];
      const t = w.speed ? d / w.speed : 0;
      const x = foe.x + foe.vx * t * 0.7, y = foe.y + foe.vy * t * 0.7;
      return { yaw: Math.atan2(y - me.y, x - me.x), pitch: Math.atan2(foe.z + chest - 6 - eye, d), d };
    }

    function humanInput(id, dt) {
      const p = game.players[id], inp = p.input;
      const pad = padFor(id);
      let fwd = 0, side = 0, turn = 0, tilt = 0, fire = false, dash = false, jump = false, swap = false, ads = false, reload = false, cycle = false, slot1 = false, slot2 = false;
      // Turning slows as the sights zoom in.
      // In a machine (src/vehicles.js) the look speed is the machine's; jets may look straight up.
      const inVeh = p.veh >= 0 && game.vehLookScale;
      const fine = inVeh ? game.vehLookScale(p) : 1 + (RH.WEAPONS[game.weaponOf(p)].zoom - 1) * p.ads;
      const pmax = inVeh ? 1.5 : 1.25;
      const keyboard2 = mode === '2p' && id === 1;
      if (id === 0 || online()) {
        fwd = axis(['KeyS'], ['KeyW']);
        side = axis(['KeyA'], ['KeyD']);
        fire = mouse.down || mouse.tapped || held('KeyF');
        jump = held('Space');
        dash = held('ShiftLeft');
        swap = held('KeyE');
        ads = mouse.ads;
        reload = held('KeyR');
        cycle = held('KeyQ');
        slot1 = held('Digit1', 'Numpad1');
        slot2 = held('Digit2', 'Numpad2');
        if (wheelQ > 0 && !wheelOn && !cycle) { cycle = true; wheelQ--; wheelOn = true; } else wheelOn = false;
        if (mode === '1p' || online()) {
          fwd = fwd || axis(['ArrowDown'], ['ArrowUp']);
          turn = axis(['ArrowLeft'], ['ArrowRight']);
        }
        // Same scale both ways, so a circle drawn with the mouse is a circle on screen.
        const [mdx, mdy] = takeMouse();
        inp.aim = RH.wrapAngle(inp.aim + mdx * MOUSE_RAD * look * fine);
        inp.pitch = RH.clamp(inp.pitch - mdy * MOUSE_RAD * look * fine, -pmax, pmax);
      } else if (keyboard2) {
        fwd = axis(['ArrowDown'], ['ArrowUp']);
        turn = axis(['ArrowLeft'], ['ArrowRight']);
        side = axis(['Comma'], ['Period']);
        tilt = axis(['PageDown'], ['PageUp']);
        fire = held('Enter', 'NumpadEnter');
        jump = held('ShiftRight');
        dash = held('Slash');
        swap = held('Quote');
        ads = held('Semicolon');
        reload = swap;
        cycle = held('BracketRight');
      }

      let stickAim = false;
      if (pad) {
        const curve = (v) => (Math.abs(v || 0) < 0.16 ? 0 : v);
        const lx = curve(pad.axes[0]), ly = curve(pad.axes[1]), rx = curve(pad.axes[2]), ry = curve(pad.axes[3]);
        const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
        if (lx || ly || rx || ry || pad.buttons.some((x) => x.pressed)) onPad[online() ? 0 : id] = true;
        if (lx || ly) { side = lx; fwd = -ly; }
        if (rx || ry) {
          stickAim = true;
          inp.aim = RH.wrapAngle(inp.aim + rx * Math.abs(rx) * 3.4 * look * fine * dt);
          inp.pitch = RH.clamp(inp.pitch - ry * Math.abs(ry) * 2.3 * look * fine * dt, -pmax, pmax);
        }
        fire = fire || b(7) || b(5);
        jump = jump || b(0);
        dash = dash || b(1) || b(4) || b(10);
        ads = ads || b(6);
        swap = swap || b(2);
        reload = reload || b(2);
        cycle = cycle || b(3);
      }

      if (turn) inp.aim = RH.wrapAngle(inp.aim + turn * 2.9 * fine * dt);
      if (tilt) inp.pitch = RH.clamp(inp.pitch + tilt * 1.6 * dt, -pmax, pmax);

      // Sticks and keys get help holding the sights on a target.
      const stick = !!pad && onPad[online() ? 0 : id];
      const keys2 = keyboard2 && !stick;
      const helped = stick || keyboard2;
      if (helped && p.alive && !inVeh) {
        const t = target(id);
        const off = t ? Math.abs(RH.wrapAngle(t.yaw - inp.aim)) : 9;
        const cone = keys2 ? 0.42 : 0.16;
        if (t && off < cone) {
          const pull = (keys2 ? 4.2 : stickAim || fire ? 1.3 : 0.6) * dt;
          inp.aim = RH.wrapAngle(inp.aim + RH.clamp(RH.wrapAngle(t.yaw - inp.aim), -pull, pull));
          inp.pitch += RH.clamp(t.pitch - p.punchP * 0.7 - inp.pitch, -pull, pull);
        } else if (keys2 && !tilt) inp.pitch += RH.clamp(-inp.pitch, -1.5 * dt, 1.5 * dt);
      }

      const c = Math.cos(inp.aim), s = Math.sin(inp.aim);
      inp.mx = c * fwd - s * side;
      inp.my = s * fwd + c * side;
      inp.fire = fire; inp.dash = dash; inp.jump = jump; inp.swap = swap;
      inp.ads = ads; inp.reload = reload; inp.cycle = cycle; inp.slot1 = slot1; inp.slot2 = slot2;
    }

    // ---------- score line ----------
    let shown = '';
    function scoreboard() {
      const a = game.players[0].score, b = game.players[1].score;
      const key = `${a}|${b}|${mode}`;
      if (key === shown) return;
      shown = key;
      $('s0').textContent = a;
      $('s1').textContent = b;
      $('n0').textContent = names[0];
      $('n1').textContent = names[1];
    }

    // A pad alone can start a match and rematch: A or Start presses, the d-pad moves.
    function padMenus(now) {
      let act = '';
      for (const p of pads()) {
        const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
        if (b(0) || b(9)) act = 'go';
        else if (b(14) || b(12)) act = 'back';
        else if (b(15) || b(13)) act = 'next';
      }
      const fresh = act && act !== menuPad;
      menuPad = act;
      if (!fresh || (screen !== 'menu' && screen !== 'over') || now - shownAt < 800) return;
      const box = $(screen);
      const buttons = Array.from(box.querySelectorAll('button'));
      const i = buttons.indexOf(document.activeElement);
      if (act === 'go') (i >= 0 ? buttons[i] : $(screen === 'menu' ? 'one' : 'rematch')).click();
      else buttons[(i + (act === 'next' ? 1 : -1) + buttons.length) % buttons.length].focus();
    }

    // ---------- online ----------
    // Host: the guest's newest controls, fed to player 1 one report per sim step.
    // Guest: its own inputs kept until the host confirms them, snapshots for the other fighter.
    const EDGES = 0b111111101; // fire, dash, jump, swap, reload, cycle, slot 1, slot 2: a press must never be lost
    const OWN = new Set(['jump', 'land', 'step', 'dash']);
    const INTERP = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'walk'];
    const remote = { q: [], last: 0, heard: 0, ack: 0 };
    const guest = { hist: [], seq: 0, snaps: [], events: [], latest: null, err: [0, 0, 0], was: false, view: null };
    let outbox = [], sendT = 0;
    function resetNet() {
      remote.q.length = 0; remote.last = 0; remote.heard = 0; remote.ack = 0;
      guest.hist.length = 0; guest.snaps.length = 0; guest.events.length = 0; guest.latest = null;
      guest.err = [0, 0, 0]; guest.was = false; guest.view = null;
      outbox = []; sendT = 0;
    }
    const quietInput = (inp) => Object.assign(inp, { mx: 0, my: 0, fire: false, ads: false, dash: false, jump: false, swap: false, reload: false, cycle: false, slot1: false, slot2: false });

    function hostRemoteInput() {
      const inp = game.players[1].input;
      if (performance.now() - remote.heard > 300) { quietInput(inp); return; }
      if (!remote.q.length) return;
      let edge = 0;
      while (remote.q.length > 2) edge |= remote.q.shift().b;
      const m = remote.q.shift();
      inp.aim = m.a; inp.pitch = m.p; inp.mx = m.mx; inp.my = m.my;
      // How late the guest sees this fighter (its delay plus the trip here): its shots are judged there.
      game.players[1].lag = typeof m.vt === 'number' ? RH.clamp(game.time - m.vt, 0, 0.35) : 0;
      RH.unpackButtons(m.b | (edge & EDGES), inp);
      remote.ack = m.s;
    }

    function guestStep(dt) {
      const p = game.players[1], inp = p.input;
      if (screen === 'play') humanInput(1, dt); else quietInput(inp);
      const r = { s: ++guest.seq, dt, a: inp.aim, p: inp.pitch, mx: inp.mx, my: inp.my, b: RH.packButtons(inp), vt: guest.view };
      guest.hist.push(r);
      if (guest.hist.length > 300) guest.hist.shift();
      // The fast channel can drop a report, so each one also carries the buttons of the three
      // before it: the host recovers a lost tap from the next report that arrives.
      const n = guest.hist.length;
      const h = [2, 3, 4].map((k) => (n >= k ? guest.hist[n - k].b : 0));
      link.send(Object.assign({ t: 'in', h }, r));
      for (const e of game.predictMove(p, dt) || []) if (OWN.has(e.type)) guest.events.push(e);
      for (const b of game.projectiles) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; }
      if (game.vehAdvance) game.vehAdvance(dt);
      if (game.leaderAdvance) game.leaderAdvance(dt);
      if (!game.over) game.time += dt;
    }

    // Takes the host's newest word, then replays the inputs it has not seen yet.
    function reconcile(s) {
      const p = game.players[1], inp = p.input;
      const bx = p.x, by = p.y, bz = p.z;
      const live = Object.assign({}, inp);
      RH.netApply(game, s);
      const f = game.players[0], o = {};
      for (const k of INTERP) o[k] = f[k];
      o.aim = f.aim; o.pitch = f.pitch; o.stride = f.stride; o.alive = f.alive; o.time = s.time;
      guest.snaps.push({ at: performance.now(), o });
      if (guest.snaps.length > 40) guest.snaps.shift();
      while (guest.hist.length && guest.hist[0].s <= s.ack) guest.hist.shift();
      if (!p.alive || !guest.was) {
        // Dead, or just back: take the host's place and facing as they are.
        if (p.alive) { inp.aim = live.aim = p.aim; inp.pitch = live.pitch = p.pitch; }
        guest.hist.length = 0;
        guest.err = [0, 0, 0];
      } else {
        for (const h of guest.hist) {
          Object.assign(inp, { aim: h.a, pitch: h.p, mx: h.mx, my: h.my });
          RH.unpackButtons(h.b, inp);
          game.predictMove(p, h.dt);
        }
        const e = guest.err;
        e[0] += bx - p.x; e[1] += by - p.y; e[2] += bz - p.z;
        if (Math.abs(e[0]) + Math.abs(e[1]) + Math.abs(e[2]) > 160) guest.err = [0, 0, 0];
      }
      guest.was = p.alive;
      Object.assign(inp, live);
      if (p.alive) { p.aim = inp.aim; p.pitch = RH.clamp(inp.pitch, -1.5, 1.5); }
    }

    // The other fighter is drawn 100 ms in the past, between two snapshots.
    const shown0 = {};
    function interpolate(now) {
      const list = guest.snaps, at = now - 100, f = game.players[0];
      if (list.length < 2) return;
      let i = list.length - 2;
      while (i > 0 && list[i].at > at) i--;
      const a = list[i], b = list[i + 1];
      const k = RH.clamp((at - a.at) / Math.max(1, b.at - a.at), 0, 1);
      const A = a.o, B = b.o;
      // The host's clock at the moment drawn: sent with every input so the host can rewind to it.
      if (typeof A.time === 'number' && typeof B.time === 'number') guest.view = A.time + (B.time - A.time) * k;
      if (!A.alive || !B.alive || RH.hypot(B.x - A.x, B.y - A.y) > 200) return;
      for (const key of INTERP) f[key] = A[key] + (B[key] - A[key]) * k;
      f.aim = RH.wrapAngle(A.aim + RH.wrapAngle(B.aim - A.aim) * k);
      f.pitch = A.pitch + (B.pitch - A.pitch) * k;
      let ds = B.stride - A.stride;
      if (ds < -0.5) ds += 1; else if (ds > 0.5) ds -= 1;
      f.stride = (((A.stride + ds * k) % 1) + 1) % 1;
      for (const key of INTERP) shown0[key] = f[key];
    }

    function onMessage(m) {
      if (mode === 'host' || (link && link.role === 'host')) {
        if (m.t === 'in' && m.s > remote.last) {
          const missed = Math.min(m.s - remote.last - 1, 3);
          if (remote.last && Array.isArray(m.h)) for (let k = 0; k < missed; k++) m.b |= (m.h[k] | 0) & EDGES;
          remote.last = m.s; remote.heard = performance.now(); remote.q.push(m);
        }
        else if (m.t === 'rematch' && mode === 'host' && game.over) startHosted();
        else if (m.t === 'hello') { remoteName = cleanName(m.name); if (mode === 'host' && remoteName) names[1] = remoteName; }
      } else {
        if (m.t === 'start') {
          sound.wake();
          remoteName = cleanName(m.name);
          setMap(m.map, true, () => {
            newGame('guest');
            show('play');
            lock();
          });
        } else if (m.t === 'st' && mode === 'guest') guest.latest = m;
        else if (m.t === 'ev' && mode === 'guest') {
          for (const e of m.e) if (!(e.id === 1 && OWN.has(e.type))) guest.events.push(e);
          if (guest.events.length > 600) guest.events.splice(0, guest.events.length - 600);
        }
      }
    }

    function startHosted() {
      sound.wake();
      newGame('host');
      link.send({ t: 'start', map: mapName, name: myName }, true);
      show('play');
      lock();
    }

    // ---------- loop ----------
    let last = performance.now();
    function frame(now) {
      // Queued first, so one bad frame can never stop the game.
      requestAnimationFrame(frame);
      drawnAt = performance.now();
      tick(now, true);
    }
    let drawnAt = 0;
    // A hidden tab gets no frames, but an online match must keep going: a worker's clock
    // keeps ticking there (without drawing).
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' })));
      w.onmessage = () => { if (online() && performance.now() - drawnAt > 120) tick(performance.now(), false); };
    } catch (e) { /* no workers: the host simply holds while hidden */ }

    function tick(now, draw) {
      frameNo++;
      // Sim time follows real time exactly, cut into steps no longer than STEP; a long stall
      // (tab switch, debugger) is capped so the match never lurches forward.
      const real = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      const running = screen !== 'pause' || online();
      const events = [];
      if (mode === 'guest') {
        if (guest.latest) { reconcile(guest.latest); guest.latest = null; }
        if (real > 0) {
          const steps = Math.max(1, Math.ceil(real / STEP - 0.05));
          for (let i = 0; i < steps; i++) guestStep(real / steps);
          tapped.clear();
          mouse.tapped = false;
        }
        events.push(...guest.events);
        guest.events.length = 0;
      } else if (running && real > 0) {
        const steps = Math.max(1, Math.ceil(real / STEP - 0.05));
        const dt = real / steps;
        for (let i = 0; i < steps && !game.over; i++) {
          if (screen === 'play') humanInput(0, dt);
          else if (mode === 'host') quietInput(game.players[0].input);
          if (mode === 'host') hostRemoteInput();
          else if (screen === 'play' && mode === '2p') humanInput(1, dt);
          if (!botsHeld) for (const b of bots) if (b) b.update(dt);
          game.step(dt);
          tapped.clear();
          mouse.tapped = false;
          events.push(...game.events);
          game.events.length = 0;
        }
      }
      game.events = events;
      if (game.over && mode === 'attract') newGame('attract');
      if (mode === 'host' && link) {
        if (events.length) link.send({ t: 'ev', e: events }, true);
        sendT += real;
        if (sendT >= 1 / 30) { sendT = Math.min(sendT - 1 / 30, 1 / 30); link.send(RH.netSnapshot(game, remote.ack)); }
      }
      if (game.over && (screen === 'play' || (online() && screen === 'pause'))) {
        overAt += real;
        if (overAt > 1.6) {
          const w = game.winner;
          $('winner').textContent = online() ? (viewIds()[0] === w ? 'You win' : 'You lose') : mode === '1p' ? (w === 0 ? 'You win' : 'Bot wins') : `Player ${w + 1} wins`;
          $('winner').style.color = RH.TEAM[w].main;
          $('final').textContent = `${game.players[0].score} – ${game.players[1].score}`;
          $('rematch').textContent = 'Rematch';
          $('rematch').disabled = false;
          show('over');
        }
      }
      if (!draw) { game.events = []; return; }

      const start = pads().some((p) => p.buttons[9] && p.buttons[9].pressed);
      if (start && !padStartHeld && (screen === 'play' || screen === 'pause')) show(screen === 'play' ? 'pause' : 'play');
      padStartHeld = start;
      padMenus(now);

      // Guest: the other fighter between snapshots, its own fighter eased onto the host's word.
      let ex = 0, ey = 0, ez = 0;
      if (mode === 'guest') {
        interpolate(now);
        const e = guest.err, k = Math.exp(-real * 12);
        e[0] *= k; e[1] *= k; e[2] *= k;
        const p = game.players[1];
        ex = e[0]; ey = e[1]; ez = e[2];
        p.x += ex; p.y += ey; p.z += ez;
      }
      sound.consume(game.events, arena.w, mode === 'attract', screen === 'play' ? viewIds() : [], game);
      sound.engines(game, screen === 'play' || online() ? viewIds() : [], arena.w, running);
      hud.consume(game, names);
      view.render(game, viewIds(), split === 'stacked', running ? real : 0);
      hud.update(game, view, running ? real : 0);
      if (mode === 'guest') { const p = game.players[1]; p.x -= ex; p.y -= ey; p.z -= ez; }
      scoreboard();
      if (screen === 'menu') onAir();
      game.events = [];

    }

    // ---------- menus ----------
    function toggleSound() {
      sound.on = !sound.on;
      if (sound.on) sound.wake();
      store.set('sound', sound.on ? 'on' : 'off');
      $('snd').textContent = sound.on ? 'Sound on' : 'Sound off';
    }
    function choose(attr, value) {
      for (const b of document.querySelectorAll(`[data-${attr}]`)) b.setAttribute('aria-pressed', String(b.dataset[attr] === value));
    }
    // Switching map swaps the world on the same renderer and restarts whatever is running.
    // quiet: the online guest following the host's pick; it keeps its own saved choice.
    // Building a map holds the page up for a while, so a loading screen for that map goes up
    // first; its animations run off the main thread and keep moving through the build.
    // then(): runs once the new map is in place.
    const LOADING = {
      roundhouse: ['Roundhouse', [
        'The building wakes up as the match runs. A red ring on the floor is a roof slate about to land.',
        'A bell at the end of a line means a runaway handcar is coming. Jump it or step off the rails.',
        'Waddling barrels still explode. Shoot them before they reach you.',
        'Deaths to the building count as own goals: the other player scores.',
      ]],
      beach: ['Beach house', [
        'A timber house nobody came back to, with its beach, pier and road.',
        'Karel is a cartoon seagull you hold by its legs. Hold the trigger and it draws breath.',
        'The middle of the map leans towards the strong guns.',
      ]],
      base: ['Army base', [
        'Each side has a jet, two tanks, a drone and a missile launcher. E climbs in or out.',
        "The Leader's statue turns to watch whoever is winning.",
        'In a jet, Shift drops flares. In a tank, it lays smoke.',
      ]],
    };
    let loadTurn = 0, loadShown = 0, waiting = null;
    const loadEl = $('load');
    const afterPaint = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));
    function setMap(name, quiet, then) {
      if (!layouts[name]) return;
      choose('map', name);
      if (name === mapName) {
        // Already this map, or on its way: run then() once it is in place.
        if (then) { if (waiting) waiting.push(then); else then(); }
        return;
      }
      mapName = name;
      if (!quiet) store.set('map', name);
      const turn = ++loadTurn;
      waiting = then ? [then] : [];
      const [title, lines] = LOADING[name] || [name, ['Loading']];
      loadEl.dataset.map = name;
      $('loadshot').style.backgroundImage = RH.LOAD_SHOTS && RH.LOAD_SHOTS[name] ? `url(${RH.LOAD_SHOTS[name]})` : '';
      // Restart the drift for every pick.
      $('loadshot').style.animation = 'none'; void $('loadshot').offsetWidth; $('loadshot').style.animation = '';
      $('loadname').textContent = title;
      $('loadline').textContent = lines[Math.floor(Math.random() * lines.length)];
      if (loadEl.hidden || loadEl.classList.contains('out')) loadShown = performance.now();
      loadEl.hidden = false;
      loadEl.classList.remove('out');
      afterPaint(() => {
        // A later pick while this one waited takes over.
        if (turn !== loadTurn) return;
        const d = mapData(name);
        arena = d.arena; nav = d.nav;
        view.setArena(arena);
        hud.setArena(arena);
        if (!quiet) newGame(screen === 'menu' || screen === 'net' || online() ? 'attract' : mode);
        if (hosting) publish();
        const done = waiting; waiting = null;
        for (const fn of done) fn();
        // The first frames of the new map compile its shaders; lift the screen once they are drawn,
        // and leave it up long enough to read.
        afterPaint(() => setTimeout(() => {
          if (turn !== loadTurn) return;
          loadEl.classList.add('out');
          setTimeout(() => { if (turn === loadTurn) loadEl.hidden = true; }, 400);
        }, Math.max(0, 900 - (performance.now() - loadShown))));
      });
    }
    for (const b of document.querySelectorAll('[data-map]')) b.addEventListener('click', () => setMap(b.dataset.map));
    choose('map', mapName);
    for (const b of document.querySelectorAll('[data-skill]')) b.addEventListener('click', () => { difficulty = b.dataset.skill; store.set('difficulty', difficulty); choose('skill', difficulty); });
    for (const b of document.querySelectorAll('[data-split]')) b.addEventListener('click', () => { split = b.dataset.split; store.set('split', split); choose('split', split); resize(); });
    choose('skill', difficulty);
    choose('split', split);
    // Look speed: fine steps and the number beside the slider, so a setting can be found again.
    const lookSliders = Array.from(document.querySelectorAll('.look'));
    const lookShown = lookSliders.map((slider) => {
      slider.step = '0.01';
      const out = document.createElement('output');
      out.style.cssText = 'flex:none;width:3.2em;text-align:right;font-variant-numeric:tabular-nums';
      slider.after(out);
      return out;
    });
    const setLook = (v, from) => {
      look = RH.clamp(Number(v) || 1, 0.3, 2.5);
      for (const s of lookSliders) if (s !== from) s.value = look;
      for (const o of lookShown) o.textContent = look.toFixed(2);
    };
    for (const slider of lookSliders) {
      slider.addEventListener('input', () => { setLook(slider.value, slider); store.set('look', String(look)); });
    }
    setLook(look);
    $('snd').textContent = sound.on ? 'Sound on' : 'Sound off';
    $('snd').addEventListener('click', toggleSound);

    // Settings and controls: sheets over the start screen.
    function closeSheets() { $('settings').hidden = true; $('controls').hidden = true; }
    function openSheet(id) {
      closeSheets();
      $(id).hidden = false;
      const x = $(id).querySelector('[data-close]');
      if (x) x.focus();
    }
    $('setbtn').addEventListener('click', () => openSheet('settings'));
    $('ctlbtn').addEventListener('click', () => openSheet('controls'));
    for (const id of ['settings', 'controls']) {
      $(id).addEventListener('click', (e) => { if (e.target === $(id) || e.target.closest('[data-close]')) { closeSheets(); $(id === 'settings' ? 'setbtn' : 'ctlbtn').focus(); } });
    }
    const sheetOpen = () => !$('settings').hidden || !$('controls').hidden;
    // Keys on the start screen and in the lobby. True when the key was used here.
    function menuKey(e, typing) {
      if (e.code === 'Escape') {
        if (sheetOpen()) closeSheets();
        else if (screen === 'net') toMenu();
        return true;
      }
      if (typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey || screen !== 'menu' || sheetOpen()) return false;
      if (e.code === 'KeyC') { openSheet('controls'); return true; }
      if (e.code === 'KeyS') { openSheet('settings'); return true; }
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        const modes = Array.from(document.querySelectorAll('.mode'));
        const i = modes.indexOf(document.activeElement);
        modes[(i + (e.code === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + modes.length) % modes.length].focus();
        e.preventDefault();
        return true;
      }
      return false;
    }
    // The match playing behind the menu: its score, the fighter the camera rides with lit.
    let airShown = '';
    function onAir() {
      const a = game.players[0].score, b = game.players[1].score, on = view.show ? view.show.id : -1;
      const key = `${a}|${b}|${on}`;
      if (key === airShown) return;
      airShown = key;
      $('airscore').innerHTML = `<u style="background:var(--p1);opacity:${on === 1 ? 0.5 : 1}">${a}</u> <u style="background:var(--p2);opacity:${on === 0 ? 0.5 : 1}">${b}</u>`;
    }
    $('full').addEventListener('click', () => {
      try {
        const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
        if (done && done.catch) done.catch(() => {});
      } catch (e) { /* not allowed in this frame */ }
    });
    $('one').addEventListener('click', () => play('1p'));
    $('two').addEventListener('click', () => play('2p'));
    $('resume').addEventListener('click', resume);
    $('rematch').addEventListener('click', () => {
      if (mode === 'host') startHosted();
      else if (mode === 'guest') {
        link.send({ t: 'rematch' }, true);
        $('rematch').textContent = 'Asked host…';
        $('rematch').disabled = true;
      } else play(mode);
    });
    $('home').addEventListener('click', () => toMenu());
    $('quit').addEventListener('click', () => toMenu());

    // ---------- online menu ----------
    // The lobby lists every open room live; a click joins. A code still works too.
    const MAP_LABEL = { roundhouse: 'Roundhouse', beach: 'Beach house', base: 'Army base' };
    const NAMES = ['Stoker', 'Shunter', 'Brakeman', 'Fireman', 'Signal', 'Switchman', 'Linesman', 'Driver', 'Guard', 'Ganger'];
    function cleanName(v) { return String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16); }
    let myName = cleanName(store.get('name', '')) || `${NAMES[Math.floor(Math.random() * NAMES.length)]} ${10 + Math.floor(Math.random() * 90)}`;
    $('pname').value = myName;
    $('pname').addEventListener('input', () => {
      myName = cleanName($('pname').value) || 'Someone';
      store.set('name', myName);
      publish();
    });
    $('pname').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') $('pname').blur(); });

    // hosting: the room this browser has open and listed, or null.
    let hosting = null;
    const lobby = RH.Lobby ? new RH.Lobby() : null;
    function publish() {
      if (!lobby) return;
      lobby.set(hosting ? { name: myName, code: hosting.code, map: mapName, open: true, at: hosting.at } : { name: myName });
    }
    function endHosting() {
      if (!hosting) return;
      hosting = null;
      publish();
      $('hosting').hidden = true;
      $('netactions').hidden = false;
    }

    const netMsg = (t) => { $('netmsg').textContent = t; };
    const busy = () => !!link;
    function refreshButtons() {
      const b = busy();
      $('quick').disabled = $('host').disabled = $('join').disabled = b;
      for (const r of document.querySelectorAll('#rooms .room')) r.disabled = b;
    }
    const waited = (at) => {
      const t = Math.max(0, Math.floor((Date.now() - at) / 1000));
      return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    };
    function renderLobby() {
      const st = lobby ? lobby.state : 'down';
      const rooms = lobby && st === 'live' ? lobby.rooms : [];
      // Start screen: the count of open rooms on the Online line.
      const sub = $('onlinesub');
      sub.textContent = rooms.length ? `${rooms.length} open room${rooms.length === 1 ? '' : 's'} · join one` : 'Find a room or host one';
      sub.classList.toggle('live', rooms.length > 0);
      let badge = $('online').querySelector('.count');
      if (rooms.length && !badge) { badge = document.createElement('span'); badge.className = 'count'; $('online').appendChild(badge); }
      if (badge) { if (rooms.length) badge.textContent = `${rooms.length} open`; else badge.remove(); }
      // Lobby
      const tag = $('lobbystate');
      tag.className = 'status ' + (st === 'live' ? 'live' : st === 'down' ? 'down' : '');
      tag.lastElementChild.textContent = st === 'live' ? `${lobby.people} online` : st === 'down' ? 'Room list offline' : 'Connecting';
      $('roomcount').textContent = st === 'live' ? `${rooms.length} open` : '';
      const list = $('rooms');
      list.textContent = '';
      if (!rooms.length) {
        const li = document.createElement('li');
        li.className = 'empty';
        if (st === 'live') li.innerHTML = hosting ? 'Yours is the only open room. It shows up here for anyone who comes looking.' : 'No open rooms right now. <b>Host one</b> and it shows up here for everyone.';
        else if (st === 'down') li.textContent = 'The room list could not be reached. You can still host and share the link, or join with a code.';
        else li.textContent = 'Looking for rooms…';
        list.appendChild(li);
      }
      for (const r of rooms) {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'room';
        const name = document.createElement('b'); name.textContent = r.name;
        const map = document.createElement('span'); map.textContent = MAP_LABEL[r.map] || r.map;
        const time = document.createElement('time'); time.dataset.at = r.at; time.textContent = waited(r.at);
        const go = document.createElement('em'); go.textContent = 'Join →';
        btn.append(name, map, time, go);
        btn.addEventListener('click', () => joinRoom(r.code, r.name));
        li.appendChild(btn);
        list.appendChild(li);
      }
      refreshButtons();
    }
    setInterval(() => {
      if (screen !== 'net') return;
      for (const t of document.querySelectorAll('#rooms time')) t.textContent = waited(Number(t.dataset.at));
    }, 1000);
    if (lobby) {
      lobby.on.change = renderLobby;
      publish();
      lobby.connect();
    }
    renderLobby();

    function openOnline() {
      if (link) { const l = link; link = null; l.close(); }
      endHosting();
      $('notice').hidden = true;
      netMsg('');
      show('net');
      if (lobby && lobby.state === 'down') lobby._reconnect();
      renderLobby();
      $('quick').focus();
    }
    function newLink(role) {
      if (link) { const l = link; link = null; l.close(); }
      const l = link = new RH.NetLink();
      l.role = role;
      remoteName = '';
      l.on.message = (m) => { if (link === l) onMessage(m); };
      l.on.close = (why) => {
        if (link !== l) return;
        link = null;
        endHosting();
        if (screen === 'net' && !online()) { netMsg(why); refreshButtons(); } else toMenu(why);
      };
      refreshButtons();
      return l;
    }
    function hostRoom(why) {
      sound.wake();
      const l = newLink('host');
      netMsg(why || 'Opening a room…');
      l.on.ready = () => {
        endHosting();
        l.send({ t: 'hello', name: myName }, true);
        netMsg('Challenger found.');
        startHosted();
      };
      l.host((code) => {
        if (link !== l) return;
        hosting = { code, at: Date.now() };
        publish();
        $('room').textContent = code;
        $('invite').value = location.origin + location.pathname + '?join=' + code;
        $('netactions').hidden = true;
        $('hosting').hidden = false;
        if (!why) netMsg('');
        renderLobby();
      }).catch((e) => l.close(e.message));
    }
    function joinRoom(code, name) {
      code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
      if (code.length !== 5) { netMsg('A room code is 5 letters.'); return; }
      sound.wake();
      const l = newLink('guest');
      netMsg(`Joining ${name || code}…`);
      l.on.ready = () => { l.send({ t: 'hello', name: myName }, true); netMsg('Connected. Starting…'); };
      l.join(code).catch((e) => l.close(e.message));
    }
    $('online').addEventListener('click', openOnline);
    $('netback').addEventListener('click', () => toMenu());
    $('host').addEventListener('click', () => hostRoom());
    $('quick').addEventListener('click', () => {
      const r = lobby && lobby.state === 'live' && lobby.rooms[0];
      if (r) joinRoom(r.code, r.name);
      else hostRoom('No open rooms yet, so you are hosting one. The next player to look will find it.');
    });
    $('cancelhost').addEventListener('click', () => {
      if (link) { const l = link; link = null; l.close(); }
      endHosting();
      netMsg('');
      renderLobby();
      $('host').focus();
    });
    $('join').addEventListener('click', () => joinRoom($('code').value));
    $('code').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') joinRoom($('code').value); });
    $('copy').addEventListener('click', () => {
      const v = $('invite').value;
      const done = () => { $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy link'; }, 1500); };
      try { navigator.clipboard.writeText(v).then(done, () => { $('invite').select(); document.execCommand('copy'); done(); }); } catch (e) { $('invite').select(); }
    });
    // Leaving the page tells the other side at once.
    for (const ev of ['pagehide', 'beforeunload']) window.addEventListener(ev, () => { if (link) link.leave(); });
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) $('touch').hidden = false;

    // A republish should not lose a match in progress.
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) {
      window.claude.hot.snapshot(() => ({ mode: screen === 'menu' ? null : mode, score: game.players.map((p) => p.score), map: mapName }));
    }

    // ?dev: handles for screenshots and checks from the console. Inert without it.
    if (params.has('dev')) {
      const quiet = (p) => Object.assign(p.input, { mx: 0, my: 0, fire: false, ads: false, dash: false, jump: false, swap: false, reload: false, cycle: false, slot1: false, slot2: false });
      window.RHdev = {
        game: () => game, view: () => view, bots: () => bots, map: setMap,
        net: () => ({ mode, screen, link, code: link && link.code, open: !!(link && link.open), guest, remote }),
        // Puts player 0 at (x, y) facing aim and holds every bot still.
        pose(x, y, aim, pitch) {
          botsHeld = true;
          for (const p of game.players) quiet(p);
          const p = game.players[0];
          Object.assign(p, { x, y, z: 0, vx: 0, vy: 0, vz: 0, ground: true, alive: true, hp: 100 });
          if (aim != null) p.aim = p.input.aim = aim;
          if (pitch != null) p.pitch = p.input.pitch = pitch;
        },
        resume() { botsHeld = false; },
        // Free first-person camera at (x, y, z) in sim units; fly(null) gives the view back.
        fly(x, y, z, yaw, pitch) {
          const on = x != null;
          view.fly = on ? { x, y, z: z == null ? RH.EYE : z, yaw: yaw || 0, pitch: pitch || 0 } : null;
          document.body.classList.toggle('flying', on);
        },
      };
    }
    if (saved && (saved.mode === '1p' || saved.mode === '2p')) {
      newGame(saved.mode);
      saved.score.forEach((s, i) => { game.players[i].score = Math.min(6, s); });
      show('pause');
    } else {
      newGame('attract');
      show('menu');
      // An invite link (?join=CODE) goes straight to the room.
      const invited = (params.get('join') || '').toUpperCase().replace(/[^A-Z]/g, '');
      if (invited) { openOnline(); $('code').value = invited; $('code').closest('details').open = true; joinRoom(invited); }
    }
    requestAnimationFrame(frame);
  }

  function fail(message) {
    const note = $('fail');
    note.textContent = message;
    note.hidden = false;
  }

  function boot() {
    const hot = window.claude && window.claude.hot;
    const go = (data) => {
      const run = () => {
        // The marks are painted onto the Knol-powerblast and the loot, so load them first.
        const pics = [['LOGO', RH.LOGO_URL], ['WOLF', RH.WOLF_URL], ['STAY', RH.STAY_URL]].filter((e) => e[1]);
        let left = pics.length;
        const next = () => { if (--left <= 0) start(data || {}); };
        if (!left) { left = 1; next(); }
        for (const [key, url] of pics) {
          const img = new Image();
          img.onload = () => { RH[key] = img; next(); };
          img.onerror = next;
          img.src = url;
        }
      };
      // Wait briefly for the stencil face so the painted signs use it.
      if (document.fonts && document.fonts.load) {
        Promise.race([document.fonts.load('800 16px "Big Shoulders Stencil Display"'), new Promise((r) => setTimeout(r, 900))]).then(run, run);
      } else run();
    };
    if (hot && hot.ready) hot.ready(go);
    else go(hot && hot.data);
  }

  boot();
})(globalThis.RH = globalThis.RH || {});
