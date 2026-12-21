// Input, screens and the main loop.
(function (RH) {
  'use strict';

  // Versions: a big update moves the first number, a feature the second, a fix the third.
  // Each entry: version, a short title, then a few very short lines. Newest first.
  RH.CHANGELOG = [
    ['4.2', 'New map: Cinema', ['New map: the Majestic, an abandoned cinema, all indoors', 'Two screens, a balcony with a projection booth, a grand lobby and back rooms', 'Raked rows of seats to hide behind and jump over', 'The power comes and goes: lights, arcades and a film on the big screen', 'Pigeons scatter at gunfire, the chandelier swings, bullets hole the screens']],
    ['4.1', 'New minimap, lighter online', ['Minimap rebuilt: square, closer, turns with you', 'Fighters show on it only nearby, or when they give themselves away', 'Online matches send a quarter of the data', 'Fighters and the Leader off screen cost nothing to draw', 'New loading stills that keep turning while the game loads', 'Wider, roomier updates list']],
    ['4.0', 'Jetpack & sky loot', ['New: jetpack. Hold jump in the air, 30 s of fuel', 'Flyers show on the map, shots from the air hit 25% softer and stray more', 'Strong guns lie on roofs and wagons: reach them with Spring Boots or a jetpack', 'Threat switch only shows on its own map', 'Updates list (this)', 'Fix: no more beeping after a crash']],
    ['3.9', 'Ladders and a quicker launcher', ['New: climb the ladders on the Army base, just walk into one', 'Missile launcher: click to target, click again to launch the moment it is up', 'Missile launcher: lock on to a fighter near the reticle, the missile follows them', 'Missile launcher: quicker set-up, reload and flight', 'Yaraskyeet: throw the Leader as often as you like, free of ammo', 'Kill feed: one blast is one line, no repeats']],
    ['3.8', 'Balance, dash, Leader wave 4', ['SMG stronger, one-shot guns softer', 'Smoother dash', 'Leader: real leap, 4th wave with quake and fissure', 'Bots in online rooms', 'Leader and Yard on/off', 'Yaraskyeet: launch yourself, throw the Leader', 'Fix: jet sound after a crash']],
    ['3.7', 'Spring Boots', ['New: Spring Boots, one air jump', '5% less damage on all guns', 'Shots stop at walls', 'Higher jump']],
    ['3.6.1', 'Air aim, loading', ['Aim help for jets and drones', 'Loading screens instead of black']],
    ['3.6', 'Crouch and lie down', ['Tab: stand, crouch, prone']],
    ['3.5.2', 'Stay Connected nerf', ['Stay Connected weaker', 'Karel: comic balloon cry']],
    ['3.5.1', 'Boots and knees', ['Boot heels, knee patches']],
    ['3.5', 'Characters', ['Three random characters', 'Idle animations', 'Statue coat swings']],
    ['3.4', 'New statue', ['Leader rebuilt as one bronze figure']],
    ['3.3.2', 'Faster Army base', ['Half the draw calls, same look']],
    ['3.3.1', 'Skeleton Gun buff', ['Stronger, faster, rarer']],
    ['3.3', 'Touch controls', ['On-screen touch controls', 'Fix: wheel weapon switch']],
    ['3.2', 'Sandbox', ['Hidden sandbox mode', 'More gun variety']],
    ['3.1.1', 'Audio', ['Shorter, softer sounds']],
    ['3.1', 'Wave bar', ['Wave bar under the score', 'OBEY on the plinth', 'Better vehicle handling']],
    ['3.0.2', 'Loading screens', ['A loading screen per map']],
    ['3.0.1', 'No split screen', ['Split screen removed']],
    ['3.0', '3 and 4 fighters', ['Up to 3 bots', 'Online rooms for 2 to 4']],
    ['2.5', 'Graphics pass', ['New gun: AR', 'Smoother shooting', 'Map props']],
    ['2.4', 'Loot rotation', ['New guns per match, spots move']],
    ['2.3.1', 'Ultra-wide', ['Sane field of view', 'Centred HUD']],
    ['2.3', 'New menu, online lobby', ['New start screen', 'Open rooms list']],
    ['2.2', 'Karel', ['New: Karel, the seagull gun']],
    ['2.1', 'Leader boss', ['The statue comes alive']],
    ['2.0', 'Army base', ['New map', 'Tanks, jets, drones, missiles']],
    ['1.1', 'Two slots', ['Carry two guns', 'Redesigned loot']],
    ['1.0', 'New loot', ['Stay Connected, Fles-Beng, Yaraskyeet', 'Random item spawns']],
  ];
  RH.VERSION = 'v' + RH.CHANGELOG[0][0];

  const $ = (id) => document.getElementById(id);
  const STEP = 1 / 60;
  // Radians of turn per mouse count at look speed 1.
  const MOUSE_RAD = 0.0022;
  // Radians of turn per pixel of finger drag at look speed 1.
  const TOUCH_RAD = 0.0046;
  const store = {
    get(k, d) { try { return localStorage.getItem('roundhouse.' + k) || d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('roundhouse.' + k, v); } catch (e) { /* private window */ } },
  };

  // One arena and nav grid per map, built the first time the map is picked (the first one while the
  // start-up screen shows, so the bar can move on between the steps).
  const layouts = RH.LAYOUTS || { roundhouse: RH.LAYOUT };
  const maps = {};
  const mapData = (name) => {
    if (!maps[name]) { const a = RH.buildArena(layouts[name]); maps[name] = { arena: a, nav: new RH.Nav(a) }; }
    return maps[name];
  };
  // ?map=beach picks the map for this visit only, for testing.
  const firstMap = (saved) => [new URLSearchParams(location.search).get('map'), saved && saved.map, store.get('map', 'roundhouse')].find((m) => m && layouts[m]) || 'roundhouse';
  // Runs fn once the screen has shown what was just put up: two frames on, or a moment later in a
  // background tab, which gets no frames at all.
  const afterPaint = (fn) => {
    let done = false;
    const go = () => { if (!done) { done = true; fn(); } };
    requestAnimationFrame(() => requestAnimationFrame(go));
    setTimeout(go, 300);
  };
  const bootStep = (f, label) => { if (RH.bootStep) RH.bootStep(f, label); };

  function start(saved) {
    if (!window.THREE) { fail('The 3D library did not load. Check the connection and reload the page.'); return; }
    const canvas = $('view');
    const params = new URLSearchParams(location.search);
    let mapName = firstMap(saved);
    let arena = mapData(mapName).arena, nav = mapData(mapName).nav;
    let view;
    try { view = new RH.View(canvas, arena); } catch (e) { console.error(e); fail('This browser could not start 3D graphics.'); return; }
    const hud = new RH.Hud($('panes'), arena);
    const sound = new RH.Sound();
    // On-screen controls for phones and tablets (src/touch.js). On for a coarse pointer from the start; a
    // laptop with a touch screen turns them on at the first real touch and off again at the first mouse move
    // or key press.
    let touchAuto = false;
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches && window.matchMedia('(hover: none)').matches);
    const touch = new RH.Touch({
      onPause() { if (screen === 'play') show('pause'); },
      onFirstTouch() { if (!touch.enabled) { touchAuto = true; setTouch(true); } },
    });
    RH.safeInset = () => (touch.enabled ? touch.inset : 0);
    function setTouch(on) {
      touch.enabled = on;
      hud.setTouch(on);
      if (typeof resize === 'function') resize();
    }

    let difficulty = store.get('difficulty', 'hard');
    if (!RH.SKILLS[difficulty]) difficulty = 'hard';
    let look = RH.clamp(Number(store.get('look', '1')) || 1, 0.3, 2.5);
    sound.on = store.get('sound', 'on') === 'on';

    // Solo: how many bots (1 to 3) you face.
    let botCount = RH.clamp(Math.floor(Number(store.get('bots', '1'))) || 1, 1, 3);
    // Online: how many seats a room you host has (2 to 4).
    let seats = RH.clamp(Math.floor(Number(store.get('seats', '2'))) || 2, 2, 4);
    // Threats: the Leader on the Army base and the yard's traps on the Roundhouse, each on or off.
    // Solo and for a room you host; a guest plays with whatever the host picked.
    const threats = { leader: store.get('leader', 'on') !== 'off', hazards: store.get('hazards', 'on') !== 'off' };
    // Online: bots the host has seated in the room's open seats (they sit after the people).
    let roomBots = 0;
    let game, bots, mode = 'attract', screen = 'menu', overAt = 0, names = ['', ''], botsHeld = false, touchSig = '';
    // Mixed with Math.random so two loads in the same moment still get different matches.
    // Hidden test mode (click the wheel on the menu five times): no damage, endless ammo, every gun laid out.
    let sandbox = false;
    const sandboxTag = document.createElement('div');
    sandboxTag.hidden = true;
    sandboxTag.textContent = 'SANDBOX · no damage';
    sandboxTag.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:50;padding:3px 10px;border-radius:4px;background:#000a;color:#ffb347;font:600 12px/1.4 monospace;letter-spacing:.08em;pointer-events:none';
    document.body.appendChild(sandboxTag);
    let seed = ((performance.timeOrigin | 0) ^ Math.floor(Math.random() * 4294967296)) >>> 0;
    const keys = new Set(), tapped = new Set();
    const mouse = { down: false, tapped: false, ads: false, dx: 0, dy: 0, rx: 0, ry: 0, raw: false, drag: false };
    let padStartHeld = false, wasLocked = false, lostLock = -1000, shownAt = 0, menuPad = '';
    // One flick of the wheel is one switch (src/wheel.js); it is fed to the sim as a single press.
    const wheel = RH.wheelGate();
    let wheelPending = false;
    // What each player last touched: aim help is for sticks and keys, not the mouse.
    const onPad = [false];

    // Online: 'host' runs the match as player 0 (the guests are seats 1 to 3, bots take over a seat
    // whose guest leaves); a 'guest' plays its seat and draws the host's reports.
    let link = null, mySeat = 0;
    const online = () => mode === 'host' || mode === 'guest';
    const viewIds = () => (mode === '1p' || mode === 'host' ? [0] : mode === 'guest' ? [mySeat] : []);

    function resize() {
      view.resize(canvas.clientWidth, canvas.clientHeight);
      hud.layout(view.rects(1));
    }
    window.addEventListener('resize', resize);

    // cfg: online matches bring their roster, { names: [...every seat's name], seat: your own seat }.
    function newGame(next, cfg) {
      mode = next;
      seed = (seed + 7919) >>> 0;
      cfg = cfg || {};
      const count = next === '1p' ? 1 + botCount : (next === 'host' || next === 'guest') && cfg.names ? RH.clamp(cfg.names.length, 2, 4) : 2;
      mySeat = next === 'guest' ? RH.clamp(cfg.seat | 0, 1, count - 1) : 0;
      const live = mode === 'attract' ? { leader: true, hazards: true } : mode === 'guest' ? { leader: cfg.leader !== false, hazards: cfg.hazards !== false } : threats;
      game = new RH.Game(arena, { seed, toWin: mode === 'attract' ? 99 : RH.toWinFor(count), count, sandbox: sandbox && mode === '1p', chars: cfg.chars, leader: live.leader, hazards: live.hazards });
      sandboxTag.hidden = !(sandbox && mode === '1p');
      game.guest = mode === 'guest';
      if (mode === 'attract') bots = [new RH.Bot(game, nav, 0, 'hard', seed + 1), new RH.Bot(game, nav, 1, 'hard', seed + 2)];
      else if (mode === '1p') bots = game.players.map((p) => (p.id ? new RH.Bot(game, nav, p.id, difficulty, seed + 2 + p.id) : null));
      // Online: a seat nobody sits in is played by a bot (a guest who left before a rematch).
      else if (mode === 'host') bots = game.players.map((p) => (p.id && cfg.bot && cfg.bot[p.id] ? new RH.Bot(game, nav, p.id, difficulty, seed + 2 + p.id) : null));
      else bots = game.players.map(() => null);
      names = mode === '1p' ? game.players.map((p) => (p.id === 0 ? 'You' : botCount === 1 ? 'Bot' : 'Bot ' + p.id))
        : cfg.names ? cfg.names.slice(0, count) : ['Bot', 'Bot'];
      resetNet();
      if (mode === 'host') for (const p of game.players) if (p.id && !bots[p.id]) remote.by[p.id] = { q: [], last: 0, heard: 0, ack: 0, k: 0 };
      view.reset();
      hud.setup(viewIds().map((id) => ({ id, name: names[id], swapKey: touch.enabled ? 'USE' : 'E', switchKey: 'Q', touch: touch.enabled, switchNote: touch.enabled ? 'tap SWITCH to change gun' : '' })));
      buildScore();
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
      keys.clear(); tapped.clear(); wheelPending = false; wheel.reset();
      touch.setPlaying(next === 'play');
      keepAwake(next === 'play');
      mouse.down = mouse.tapped = mouse.drag = mouse.ads = false; mouse.presses = 0;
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
      // Fingers have no pointer to capture.
      if (touch.enabled) return;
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

    // Held upright, a phone cannot show the wide view the match needs.
    const sideways = () => touch.enabled && window.innerHeight > window.innerWidth && window.innerWidth < 640;
    // Phones: fill the screen, keep it sideways and awake while a match runs. All are polite requests
    // the browser may refuse (iPhones have no full screen for pages at all).
    let wake = null, wakeWant = false;
    function wide() {
      if (!touch.enabled) return;
      try {
        const d = document.documentElement;
        if (document.fullscreenElement || !d.requestFullscreen) return;
        const done = d.requestFullscreen({ navigationUI: 'hide' });
        if (done && done.then) {
          done.then(() => { try { window.screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not on this browser */ } }, () => {});
        }
      } catch (e) { /* not allowed here */ }
    }
    function keepAwake(on) {
      wakeWant = on && touch.enabled;
      try {
        if (!wakeWant) { if (wake) { const w = wake; wake = null; w.release().catch(() => {}); } return; }
        if (wake || !navigator.wakeLock) return;
        navigator.wakeLock.request('screen').then((w) => {
          if (!wakeWant) { w.release().catch(() => {}); return; }
          wake = w;
          w.addEventListener('release', () => { if (wake === w) wake = null; });
        }, () => {});
      } catch (e) { /* no wake lock here */ }
    }

    function play(m) {
      if (busyRunning) return;
      sound.wake();
      // The pointer lock and full screen need the click itself, so they are asked for before the wait.
      lock();
      wide();
      hold(m === '1p' && sandbox ? 'Opening the sandbox' : 'Setting up the match', () => {
        newGame(m);
        show('play');
      });
    }
    function resume() { show('play'); lock(); }
    function toMenu(why) {
      if (link) { const l = link; link = null; l.close(); }
      hostSeats = null;
      endHosting();
      $('notice').textContent = typeof why === 'string' ? why : '';
      $('notice').hidden = typeof why !== 'string' || !why;
      hold('Back to the yard', () => {
        newGame('attract');
        show('menu');
        $('one').focus();
      });
    }

    // ---------- input ----------
    const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyQ', 'KeyR', 'Semicolon', 'BracketRight', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'Comma', 'Period', 'Slash', 'Quote', 'PageUp', 'PageDown', 'Tab', 'KeyC']);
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
      if (touchAuto) { touchAuto = false; setTouch(false); }
      // Windows can lose the release of one Shift while the other is down.
      if (!e.shiftKey) { keys.delete('ShiftLeft'); keys.delete('ShiftRight'); }
      onPad[0] = false;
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
    // A real mouse (touches never report as one) takes the screen back from the on-screen controls.
    window.addEventListener('pointermove', (e) => { if (touchAuto && e.pointerType === 'mouse') { touchAuto = false; setTouch(false); } });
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
      if (e.button === 0) { mouse.down = mouse.tapped = true; mouse.presses = (mouse.presses || 0) + 1; }
      if (e.button === 2) mouse.ads = true;
    });
    window.addEventListener('wheel', (e) => {
      // Ctrl + wheel is the browser's zoom.
      if (screen !== 'play' || e.ctrlKey) return;
      if (wheel.feed(RH.wheelPixels(e), performance.now())) wheelPending = true;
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

    // Any pad is yours.
    function padFor() { return pads()[0]; }

    // Where the sights need to be to hit another player, if one can be seen: of everyone in
    // sight, the one the sights are already closest to.
    function target(id) {
      const me = game.players[id];
      if (!me.alive) return null;
      let best = null, bestOff = Infinity;
      for (const foe of game.players) {
        if (foe.id === id || !foe.alive) continue;
        const d = RH.hypot(foe.x - me.x, foe.y - me.y);
        if (d > 1500 || d < 1) continue;
        const eye = me.z + RH.eyeOf(me);
        // Heights from the posed body, so a crouched or lying fighter is found where they are.
        const hc = game.aimOffset(foe, 'chest')[2], hh = game.aimOffset(foe, 'head')[2];
        const chest = [hc, hh, hc * 0.6].find((h) => game.clear3(me.x, me.y, eye, foe.x, foe.y, foe.z + h));
        if (chest === undefined) continue;
        const w = RH.WEAPONS[game.weaponOf(me)];
        const t = w.speed ? d / w.speed : 0;
        const x = foe.x + foe.vx * t * 0.7, y = foe.y + foe.vy * t * 0.7;
        const yaw = Math.atan2(y - me.y, x - me.x), off = Math.abs(RH.wrapAngle(yaw - me.input.aim));
        if (off < bestOff) { bestOff = off; best = { yaw, pitch: Math.atan2(foe.z + chest - 6 - eye, d), d }; }
      }
      return best;
    }

    function humanInput(id, dt) {
      const p = game.players[id], inp = p.input;
      const pad = padFor(id);
      let fwd = 0, side = 0, turn = 0, fire = false, dash = false, jump = false, swap = false, ads = false, reload = false, cycle = false, slot1 = false, slot2 = false, stance = false;
      // Turning slows as the sights zoom in.
      // In a machine (src/vehicles.js) the look speed is the machine's; jets may look straight up.
      const inVeh = p.veh >= 0 && game.vehLookScale;
      const fine = inVeh ? game.vehLookScale(p) : 1 + (RH.WEAPONS[game.weaponOf(p)].zoom - 1) * p.ads;
      const pmax = inVeh ? 1.5 : 1.25;
      // On a launcher's strike map the look controls move the reticle over the ground (below).
      const telV = inVeh && game.vehOf ? game.vehOf(p) : null;
      const telMode = !!(telV && telV.kind === 'tel' && telV.mode && game.telRange);
      const a0 = inp.aim, q0 = inp.pitch;
      if (id === 0 || online()) {
        fwd = axis(['KeyS'], ['KeyW']);
        side = axis(['KeyA'], ['KeyD']);
        fire = mouse.down || mouse.tapped || held('KeyF');
        // A quick click can let go and press again between two steps, which would read as one long
        // hold: let go for one step so every click is its own pull (semi-automatic guns need it).
        if (mouse.presses > 0) {
          if (p.fireHeld) fire = false;
          else { fire = true; mouse.presses = 0; }
        }
        jump = held('Space');
        dash = held('ShiftLeft');
        swap = held('KeyE');
        ads = mouse.ads;
        reload = held('KeyR');
        cycle = held('KeyQ');
        slot1 = held('Digit1', 'Numpad1');
        slot2 = held('Digit2', 'Numpad2');
        // Tab: crouch, then lie down; again: crouch, then stand. (C works too, as in many games.)
        stance = held('Tab', 'KeyC');
        if (wheelPending && !cycle) { cycle = true; wheelPending = false; }
        if (mode === '1p' || online()) {
          fwd = fwd || axis(['ArrowDown'], ['ArrowUp']);
          turn = axis(['ArrowLeft'], ['ArrowRight']);
        }
        // Same scale both ways, so a circle drawn with the mouse is a circle on screen.
        const [mdx, mdy] = takeMouse();
        inp.aim = RH.wrapAngle(inp.aim + mdx * MOUSE_RAD * look * fine);
        inp.pitch = RH.clamp(inp.pitch - mdy * MOUSE_RAD * look * fine, -pmax, pmax);
      }

      let stickAim = false;
      if (touch.enabled) {
        // Which machine is under the buttons, and the sights drop with the gun in hand or the fighter.
        const veh = p.veh >= 0 && game.vehicles ? game.vehicles[p.veh] : null;
        touch.context(veh ? veh.kind : '');
        const sig = `${p.alive}|${p.active}|${p.weapon ? p.weapon.type : ''}|${p.veh}`;
        if (sig !== touchSig) { touchSig = sig; touch.clearAim(); }
        const [tx, ty] = touch.stick();
        if (tx || ty) { side = tx; fwd = -ty; }
        fire = fire || touch.held('fire');
        ads = ads || touch.held('ads');
        jump = jump || touch.held('jump');
        dash = dash || touch.held('dash');
        swap = swap || touch.held('swap');
        reload = reload || touch.held('reload');
        cycle = cycle || touch.held('cycle');
        slot1 = slot1 || touch.slot(1);
        slot2 = slot2 || touch.slot(2);
        stance = stance || touch.held('stance');
        const [ldx, ldy] = touch.take();
        if (ldx || ldy) {
          stickAim = true;
          inp.aim = RH.wrapAngle(inp.aim + ldx * TOUCH_RAD * look * fine);
          inp.pitch = RH.clamp(inp.pitch - ldy * TOUCH_RAD * look * fine, -pmax, pmax);
        }
      }
      if (pad) {
        const curve = (v) => (Math.abs(v || 0) < 0.16 ? 0 : v);
        const lx = curve(pad.axes[0]), ly = curve(pad.axes[1]), rx = curve(pad.axes[2]), ry = curve(pad.axes[3]);
        const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
        if (lx || ly || rx || ry || pad.buttons.some((x) => x.pressed)) onPad[0] = true;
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
        // Right stick click: down a stance / up a stance.
        stance = stance || b(11);
      }

      if (turn) inp.aim = RH.wrapAngle(inp.aim + turn * 2.9 * fine * dt);

      // Sticks and keys get help holding the sights on a target.
      const stick = !!pad && onPad[0];
      const helped = stick || touch.enabled;
      if (helped && p.alive && !inVeh) {
        const t = target(id);
        const off = t ? Math.abs(RH.wrapAngle(t.yaw - inp.aim)) : 9;
        const cone = 0.16;
        if (t && off < cone) {
          const pull = (stickAim || fire ? 1.3 : 0.6) * dt;
          inp.aim = RH.wrapAngle(inp.aim + RH.clamp(RH.wrapAngle(t.yaw - inp.aim), -pull, pull));
          inp.pitch += RH.clamp(t.pitch - p.punchP * 0.7 - inp.pitch, -pull, pull);
        }
      }

      // Strike map: the reticle slides over the ground at the same speed whatever the range (in bearing and
      // range it raced at long range and crawled close in), the way the mouse, stick or drag goes on screen,
      // and the movement keys (or the move stick) pan it too. It still travels as a bearing and a range.
      if (telMode) {
        const daim = RH.wrapAngle(inp.aim - a0), dq = inp.pitch - q0;
        const r0 = game.telRange(q0), fx = Math.cos(a0), fy = Math.sin(a0);
        const gain = 4200 + 0.2 * r0, pan = (3200 + 0.25 * r0) * dt;
        const along = dq * gain + fwd * pan, across = daim * gain + side * pan;
        const k = RH.VEH.tel;
        let tx = fx * r0 + fx * along - fy * across, ty = fy * r0 + fy * along + fx * across;
        let d = RH.hypot(tx, ty);
        if (d < 1) { tx = fx; ty = fy; d = 1; }
        const dc = RH.clamp(d, k.minR, k.maxR);
        inp.aim = Math.atan2(ty, tx);
        inp.pitch = game.telPitchFor(dc);
        fwd = side = 0;
      }
      const c = Math.cos(inp.aim), s = Math.sin(inp.aim);
      inp.mx = c * fwd - s * side;
      inp.my = s * fwd + c * side;
      inp.hullDrive = false;
      inp.fire = fire; inp.dash = dash; inp.jump = jump; inp.swap = swap;
      inp.ads = ads; inp.reload = reload; inp.cycle = cycle; inp.slot1 = slot1; inp.slot2 = slot2; inp.stance = stance;
    }

    // ---------- score line ----------
    // Two players: score, the names with the target between them, score. More: one coloured
    // plate per player (name over score) and the target underneath.
    let shown = '';
    const scoreEl = $('score');
    let scoreCells = [];
    function buildScore() {
      const n = game.players.length;
      shown = '';
      scoreEl.textContent = '';
      scoreEl.classList.toggle('crowd', n > 2);
      const cell = (id) => {
        const b = document.createElement('b');
        b.style.setProperty('--c', `var(--p${id + 1})`);
        const nm = document.createElement('small');
        const sc = document.createElement('i');
        b.append(nm, sc);
        if (viewIds().includes(id) && viewIds().length === 1 && n > 2) b.classList.add('me');
        return { b, nm, sc };
      };
      scoreCells = game.players.map((p) => cell(p.id));
      const mid = document.createElement('span');
      mid.id = 'scoremid';
      if (n === 2) {
        scoreEl.append(scoreCells[0].b, mid, scoreCells[1].b);
        scoreCells.forEach((c) => c.nm.hidden = true);
      } else {
        for (const c of scoreCells) scoreEl.appendChild(c.b);
        scoreEl.appendChild(mid);
      }
      scoreEl.dataset.n = String(n);
    }
    function scoreboard() {
      const scores = game.players.map((p) => p.score);
      const key = `${scores.join('|')}|${mode}|${names.join('|')}`;
      if (key === shown) return;
      shown = key;
      scoreCells.forEach((c, i) => { c.sc.textContent = scores[i]; c.nm.textContent = names[i]; });
      const mid = $('scoremid');
      if (game.players.length === 2) {
        mid.innerHTML = '';
        const a = document.createElement('em'), b = document.createElement('em');
        a.style.fontStyle = b.style.fontStyle = 'normal';
        a.textContent = names[0]; b.textContent = names[1];
        mid.append(a, ` · first to ${game.toWin} · `, b);
      } else mid.textContent = `first to ${game.toWin}`;
    }

    // ---------- wave bar ----------
    // The roundhouse waking up and the Leader's fury come in waves. No banners: a segmented bar
    // hangs under the score, one segment per wave, filling as the next one nears. A new wave
    // thumps the bar, sweeps light across it and pops the wave number.
    const waveEl = $('wave');
    const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
    const WAVE_ACTS = new Set(['stomp', 'swipe', 'throw', 'roar', 'bombs', 'beam', 'snatch', 'quake', 'fissure']);
    let wave = { key: '', segs: [], num: null, stage: -1, surgeT: 0, w: 0, top: 0 };
    function waveSource() {
      if (game.leaderOn && game.leaderOn()) {
        const L = game.leader;
        return { kind: 'leader', stages: RH.LEADER_STAGES, start: RH.LEADER_START || 40, stage: L ? L.stage : 0,
          heat: RH.leaderHeat ? RH.leaderHeat(game.time) : L ? L.heat : 0, act: !!(L && WAVE_ACTS.has(L.act)), shake: false };
      }
      if (game.hazardsOn && game.hazardsOn()) {
        const hz = game.hz;
        return { kind: 'rh', stages: RH.HAZARD_STAGES, start: RH.HAZARD_START || 35, stage: hz ? hz.stage : 0,
          heat: RH.hazardHeat ? RH.hazardHeat(game.time) : hz ? hz.heat : 0, act: false, shake: !!(hz && hz.tremor > 0) };
      }
      return null;
    }
    function waveBar(dt) {
      const src = waveSource();
      if (!src || !src.stages) { if (waveEl.classList.contains('on')) waveEl.classList.remove('on'); return; }
      // Segments start at every stage threshold below full heat; reaching full heat is the last wave.
      const starts = src.stages.filter((v) => v < 1);
      const key = src.kind + starts.length;
      if (wave.key !== key) {
        waveEl.textContent = '';
        waveEl.className = src.kind;
        wave = { key, segs: [], num: document.createElement('b'), stage: -1, surgeT: 0, w: 0, top: 0 };
        wave.num.className = 'wn';
        const track = document.createElement('span');
        track.className = 'wt';
        waveEl.append(wave.num, track);
        starts.forEach((a, i) => {
          const b = i + 1 < starts.length ? starts[i + 1] : 1;
          const sg = document.createElement('i'), u = document.createElement('u');
          sg.className = 'sg'; sg.style.flex = String(Math.max(0.05, b - a)); sg.appendChild(u);
          track.appendChild(sg);
          wave.segs.push({ sg, u, a, b, cls: '', w: '' });
        });
      }
      waveEl.classList.add('on');
      // Sit under the score, as wide as it (but never narrower than reads well).
      const sw = Math.max(220, scoreEl.offsetWidth), top = scoreEl.offsetTop + scoreEl.offsetHeight + 4;
      if (sw !== wave.w) { wave.w = sw; waveEl.style.width = sw + 'px'; }
      if (top !== wave.top) { wave.top = top; waveEl.style.top = top + 'px'; }
      const stage = src.stage, heat = src.heat;
      // Before the first wave: a grey charge creeps along the first segment as it nears.
      const charge = stage === 0 ? RH.clamp(game.time / src.start, 0, 1) : 0;
      wave.segs.forEach((s, i) => {
        let cls, w;
        if (stage === 0) { cls = i === 0 ? 'sg charge' : 'sg'; w = i === 0 ? charge : 0; }
        else if (i < stage - 1 || heat >= 1) { cls = 'sg done'; w = 1; }
        else if (i === stage - 1) { cls = 'sg cur'; w = RH.clamp((heat - s.a) / (s.b - s.a), 0, 1); }
        else { cls = 'sg'; w = 0; }
        if (cls !== s.cls) { s.cls = cls; s.sg.className = cls; }
        const ws = (w * 100).toFixed(1) + '%';
        if (ws !== s.w) { s.w = ws; s.u.style.width = ws; }
      });
      if (stage !== wave.stage) {
        const up = wave.stage >= 0 && stage > wave.stage;
        wave.stage = stage;
        wave.num.textContent = ROMAN[Math.max(0, stage - 1)] || String(stage);
        wave.num.classList.toggle('idle', stage === 0);
        if (up) { waveEl.classList.remove('surge'); void waveEl.offsetWidth; waveEl.classList.add('surge'); wave.surgeT = 1; }
      }
      if (wave.surgeT > 0 && (wave.surgeT -= dt) <= 0) waveEl.classList.remove('surge');
      waveEl.classList.toggle('max', heat >= 1);
      waveEl.classList.toggle('shake', src.shake && wave.surgeT <= 0);
      waveEl.classList.toggle('act', src.act);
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
    // Host: each guest's newest controls, fed to its fighter one report per sim step.
    // Guest: its own inputs kept until the host confirms them, snapshots for the other fighters.
    const EDGES = 0b1111111101; // fire, dash, jump, swap, reload, cycle, slot 1, slot 2, stance: a press must never be lost
    const OWN = new Set(['jump', 'land', 'step', 'dash', 'stance', 'rung']);
    const INTERP = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'walk', 'low'];
    // remote.by[seat]: the controls queue of the guest in that seat (host only).
    const remote = { by: {} };
    const guest = { hist: [], seq: 0, snaps: [], events: [], latest: null, err: [0, 0, 0], was: false, view: null, ring: [], snapN: 0 };
    let outbox = [], sendT = 0;
    // Snapshots are numbered (the count never restarts while the page is open) and the last SNAP_KEEP kept on
    // both sides: the host sends a guest only what changed since the newest one that guest confirmed (k in its
    // controls), and the guest rebuilds the full snapshot from its copy of that one.
    const SNAP_KEEP = 64, snapHist = new Array(SNAP_KEEP);
    let snapNo = 0;
    function resetNet() {
      remote.by = {};
      guest.hist.length = 0; guest.snaps.length = 0; guest.events.length = 0; guest.latest = null;
      guest.ring = []; guest.snapN = 0;
      guest.err = [0, 0, 0]; guest.was = false; guest.view = null;
      outbox = []; sendT = 0;
    }
    const quietInput = (inp) => Object.assign(inp, { mx: 0, my: 0, fire: false, ads: false, dash: false, jump: false, swap: false, reload: false, cycle: false, slot1: false, slot2: false, stance: false });

    function hostRemoteInput() {
      for (const key of Object.keys(remote.by)) {
        const seat = Number(key), r = remote.by[key];
        const p = game.players[seat], inp = p.input;
        if (performance.now() - r.heard > 300) { quietInput(inp); continue; }
        if (!r.q.length) continue;
        let edge = 0;
        while (r.q.length > 2) edge |= r.q.shift().b;
        const m = r.q.shift();
        inp.aim = m.a; inp.pitch = m.p; inp.mx = m.mx; inp.my = m.my; inp.hullDrive = false;
        // How late that guest sees the other fighters (its delay plus the trip here): its shots are judged there.
        p.lag = typeof m.vt === 'number' ? RH.clamp(game.time - m.vt, 0, 0.35) : 0;
        RH.unpackButtons(m.b | (edge & EDGES), inp);
        r.ack = m.s;
      }
    }

    function guestStep(dt) {
      const p = game.players[mySeat], inp = p.input;
      if (screen === 'play') humanInput(mySeat, dt); else quietInput(inp);
      const r = { s: ++guest.seq, dt, a: inp.aim, p: inp.pitch, mx: inp.mx, my: inp.my, b: RH.packButtons(inp), vt: guest.view, k: guest.snapN };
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
      if (game.petAdvance) game.petAdvance(dt);
      if (game.leaderAdvance) game.leaderAdvance(dt);
      if (!game.over) game.time += dt;
    }

    // Takes the host's newest word, then replays the inputs it has not seen yet.
    function reconcile(s) {
      const p = game.players[mySeat], inp = p.input;
      const bx = p.x, by = p.y, bz = p.z;
      const live = Object.assign({}, inp);
      RH.netApply(game, s);
      // Every other fighter's pose, kept for drawing them a little in the past.
      const o = game.players.map((f) => {
        if (f.id === mySeat) return null;
        const q = {};
        for (const k of INTERP) q[k] = f[k];
        q.aim = f.aim; q.pitch = f.pitch; q.stride = f.stride; q.alive = f.alive;
        return q;
      });
      guest.snaps.push({ at: performance.now(), time: s.time, o });
      if (guest.snaps.length > 40) guest.snaps.shift();
      const ack = Array.isArray(s.ack) ? s.ack[mySeat] | 0 : 0;
      while (guest.hist.length && guest.hist[0].s <= ack) guest.hist.shift();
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

    // The other fighters are drawn 100 ms in the past, between two snapshots.
    function interpolate(now) {
      const list = guest.snaps, at = now - 100;
      if (list.length < 2) return;
      let i = list.length - 2;
      while (i > 0 && list[i].at > at) i--;
      const a = list[i], b = list[i + 1];
      const k = RH.clamp((at - a.at) / Math.max(1, b.at - a.at), 0, 1);
      // The host's clock at the moment drawn: sent with every input so the host can rewind to it.
      if (typeof a.time === 'number' && typeof b.time === 'number') guest.view = a.time + (b.time - a.time) * k;
      for (const f of game.players) {
        if (f.id === mySeat) continue;
        const A = a.o[f.id], B = b.o[f.id];
        if (!A || !B || !A.alive || !B.alive || RH.hypot(B.x - A.x, B.y - A.y) > 200) continue;
        for (const key of INTERP) f[key] = A[key] + (B[key] - A[key]) * k;
        f.aim = RH.wrapAngle(A.aim + RH.wrapAngle(B.aim - A.aim) * k);
        f.pitch = A.pitch + (B.pitch - A.pitch) * k;
        let ds = B.stride - A.stride;
        if (ds < -0.5) ds += 1; else if (ds > 0.5) ds -= 1;
        f.stride = (((A.stride + ds * k) % 1) + 1) % 1;
      }
    }

    // m: a message from the other side; seat: on the host, which guest sent it.
    function onMessage(m, seat) {
      if (link && link.role === 'host') {
        const r = remote.by[seat];
        if (m.t === 'in' && r && m.s > r.last) {
          const missed = Math.min(m.s - r.last - 1, 3);
          if (r.last && Array.isArray(m.h)) for (let k = 0; k < missed; k++) m.b |= (m.h[k] | 0) & EDGES;
          r.last = m.s; r.heard = performance.now(); r.q.push(m);
          // The newest snapshot this guest holds (0: none yet, or it has just started over).
          r.k = typeof m.k === 'number' ? m.k : 0;
        }
        else if (m.t === 'rematch' && mode === 'host' && game.over) startHosted();
        else if (m.t === 'hello') guestHello(seat, cleanName(m.name));
      } else {
        if (m.t === 'start') {
          sound.wake();
          setMap(m.map, true, () => {
            newGame('guest', { names: (Array.isArray(m.names) ? m.names : []).map(cleanName), seat: m.seat | 0, chars: Array.isArray(m.chars) ? m.chars.slice(0, 4) : null, leader: m.leader !== false, hazards: m.hazards !== false });
            show('play');
            lock();
          });
        } else if ((m.t === 'st' || m.t === 'sd') && mode === 'guest') guestSnapshot(m);
        else if (m.t === 'ev' && mode === 'guest') {
          for (const e of m.e) if (!(e.id === mySeat && OWN.has(e.type))) guest.events.push(e);
          if (guest.events.length > 600) guest.events.splice(0, guest.events.length - 600);
        } else if (m.t === 'room' && !online()) {
          // The host's room filling up, before the match starts.
          const list = (Array.isArray(m.names) ? m.names : []).map(cleanName);
          netMsg(`Connected. ${list.length} of ${m.max | 0} in the room: ${list.join(', ')}. Waiting for the host to start…`);
        } else if (m.t === 'left' && mode === 'guest' && game.players[m.seat | 0]) {
          // A player left and a bot has their seat.
          names[m.seat | 0] = cleanName(m.name);
          shown = '';
        }
      }
    }

    // Host: one snapshot for every guest, each sent as the change from the newest one that guest has.
    function hostSnapshot() {
      const n = ++snapNo;
      // Exactly what arrives at the other end (numbers rounded, Infinity as null): diffs are taken on this.
      const s = JSON.parse(JSON.stringify(RH.netSnapshot(game, game.players.map((p) => (remote.by[p.id] ? remote.by[p.id].ack : 0)))));
      snapHist[n % SNAP_KEEP] = { n, s };
      for (const g of link.guests) {
        if (!g.open) continue;
        const r = remote.by[g.seat], k = r ? r.k : 0, base = k > 0 && n - k < SNAP_KEEP ? snapHist[k % SNAP_KEEP] : null;
        if (base && base.n === k) link.send({ t: 'sd', n, b: k, d: RH.netDiff(base.s, s) || 0 }, false, g.seat);
        else link.send(Object.assign({ n }, s), false, g.seat);
      }
    }

    // Guest: a snapshot in, whole ('st') or as a change ('sd') from one it already holds.
    function guestSnapshot(m) {
      // A host from before numbered snapshots: take it as it is.
      if (typeof m.n !== 'number') { guest.latest = m; return; }
      // The fast channel can deliver out of order: one older than what is already in is stale.
      const n = m.n;
      if (n <= guest.snapN) return;
      let s;
      if (m.t === 'sd') {
        const base = guest.ring[m.b % SNAP_KEEP];
        // Its base is gone (it can only be very old): the next one, on a newer base, will do.
        if (!base || base.n !== m.b) return;
        s = RH.netPatch(base.s, m.d);
      } else { s = m; delete s.n; }
      guest.ring[n % SNAP_KEEP] = { n, s };
      guest.snapN = n;
      // The match takes its own copy: the kept one must stay exactly as the host has it.
      guest.latest = JSON.parse(JSON.stringify(s));
    }

    // ---- host: the room and the match ----
    // hostSeats[seat] = { name, human }: who sits where in the match (seat 0 is the host).
    let hostSeats = null;

    // A guest has both channels up (they are named by their hello).
    function guestJoined(seat, g) {
      if (!link || link.role !== 'host' || hostSeats) return;
      roomChanged();
    }
    function guestHello(seat, name) {
      if (!link || link.role !== 'host') return;
      const g = link.guests.find((q) => q.seat === seat);
      if (!g) return;
      g.name = name || 'Guest';
      if (hostSeats && mode === 'host' && game && game.players[seat]) { hostSeats[seat].name = g.name; names[seat] = g.name; shown = ''; }
      else roomChanged();
    }
    // Tells everyone in the room who is there; a full room starts by itself.
    function roomChanged() {
      if (!link || link.role !== 'host' || hostSeats) return;
      const here = link.guests.filter((g) => g.open).sort((a, b) => a.seat - b.seat);
      const list = [myName].concat(here.map((g) => g.name || 'Guest'));
      const all = list.concat(botNames(list.length, roomBots));
      link.send({ t: 'room', names: all, max: hosting ? hosting.seats : link.max }, true);
      renderRoster(list);
      publish();
      if (hosting && list.length + roomBots >= hosting.seats && here.every((g) => g.name)) startHosted();
    }
    // A guest left: before the match its seat opens up again; in a match a bot plays on.
    function guestLeft(seat, why, g) {
      if (!link || link.role !== 'host') return;
      if (!hostSeats) { roomChanged(); return; }
      const s = hostSeats[seat];
      if (!s || !s.human) return;
      s.human = false;
      s.name = (g && g.name ? g.name : s.name) + ' (bot)';
      delete remote.by[seat];
      if (mode === 'host' && game && game.players[seat]) {
        names[seat] = s.name;
        shown = '';
        if (!game.over) { bots[seat] = new RH.Bot(game, nav, seat, difficulty, seed + 20 + seat); game.players[seat].lag = 0; }
        link.send({ t: 'left', seat, name: s.name }, true);
      }
      // Everyone else gone: back to the menu, unless the host filled seats with bots on purpose.
      if (!hostSeats.some((q, i) => i && (q.human || q.picked))) { toMenu('Everyone else left the match.'); }
    }

    // Starts (or restarts) the match with whoever is in the room.
    function startHosted() {
      if (!link || link.role !== 'host') return;
      sound.wake();
      if (!hostSeats) {
        // Close the doors, and number the guests 1, 2, 3 in the order they came.
        link.locked = true;
        const here = link.guests.filter((g) => g.open).sort((a, b) => a.seat - b.seat);
        if (!here.length && !roomBots) return;
        here.forEach((g, i) => { g.seat = i + 1; });
        hostSeats = [{ name: myName, human: true }].concat(here.map((g) => ({ name: g.name || 'Guest', human: true })));
        // The bots the host seated take the seats after the people.
        for (const n of botNames(hostSeats.length, Math.min(roomBots, 4 - hostSeats.length))) hostSeats.push({ name: n, human: false, picked: true });
        endHosting();
      }
      const bot = hostSeats.map((s) => !s.human);
      newGame('host', { names: hostSeats.map((s) => s.name), bot });
      for (const g of link.guests) if (g.open) link.send({ t: 'start', map: mapName, names: hostSeats.map((s) => s.name), seat: g.seat, chars: game.chars, leader: threats.leader, hazards: threats.hazards }, true, g.seat);
      show('play');
      lock();
      wide();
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
      // A phone held upright shows the turn-it-sideways card; a solo match waits behind it.
      const running = (screen !== 'pause' && !(screen === 'play' && sideways())) || online();
      const events = [];
      if (mode === 'guest') {
        if (guest.latest) { reconcile(guest.latest); guest.latest = null; }
        if (real > 0) {
          const steps = Math.max(1, Math.ceil(real / STEP - 0.05));
          for (let i = 0; i < steps; i++) guestStep(real / steps);
          tapped.clear();
          touch.endStep();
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
          if (screen !== 'play') mouse.presses = 0; // menu clicks are not pulls of the trigger
          if (mode === 'host') hostRemoteInput();
          if (!botsHeld) for (const b of bots) if (b) b.update(dt);
          game.step(dt);
          tapped.clear();
          touch.endStep();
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
        if (sendT >= 1 / 30) { sendT = Math.min(sendT - 1 / 30, 1 / 30); hostSnapshot(); }
      }
      if (game.over && (screen === 'play' || (online() && screen === 'pause'))) {
        overAt += real;
        if (overAt > 1.6) {
          const w = game.winner;
          const you = viewIds().length === 1 ? viewIds()[0] : -1, many = game.players.length > 2;
          $('winner').textContent = you === w ? 'You win' : online() || mode === '1p' ? (many ? `${names[w]} wins` : 'You lose') : `Player ${w + 1} wins`;
          if (mode === '1p' && !many && w !== 0) $('winner').textContent = 'Bot wins';
          $('winner').style.color = RH.TEAM[w].main;
          $('final').textContent = game.players.map((p) => p.score).join(' – ');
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
        const p = game.players[mySeat];
        ex = e[0]; ey = e[1]; ez = e[2];
        p.x += ex; p.y += ey; p.z += ez;
      }
      sound.consume(game.events, arena.w, mode === 'attract', screen === 'play' ? viewIds() : [], game);
      sound.engines(game, screen === 'play' || online() ? viewIds() : [], arena.w, running);
      hud.consume(game, names);
      view.render(game, viewIds(), running ? real : 0);
      hud.update(game, view, running ? real : 0);
      if (touch.enabled) touch.hintUse(screen === 'play' && !!(hud.panes[0] && hud.panes[0].useHint));
      if (touch.enabled && screen === 'play') {
        // Buzz when you are hit, when you hit someone, and for a kill or a death (phones that can).
        const me = viewIds()[0];
        for (const e of game.events) {
          if (e.type === 'hit') { if (e.id === me && e.from !== me) touch.buzz(22); else if (e.from === me && e.id !== me) touch.buzz(9); }
          else if (e.type === 'death') { if (e.id === me) touch.buzz([60, 40, 120]); else if (e.by === me) touch.buzz([30, 30, 30]); }
        }
      }
      if (mode === 'guest') { const p = game.players[mySeat]; p.x -= ex; p.y -= ey; p.z -= ez; }
      scoreboard();
      waveBar(real);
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
      cinema: ['Cinema', [
        'The Majestic: two screens, a balcony and a lobby nobody has swept since the last show.',
        'Crouch behind a row of seats and nobody sees you. Jump over the rows, or take the aisles.',
        'Now and then the power comes back on. Then the projector rolls, and the lights die again.',
        'The Knol waits on the balcony, up the stairs beside Screen 1.',
      ]],
      base: ['Army base', [
        'Each side has a jet, two tanks, a drone and a missile launcher. E climbs in or out.',
        "The Leader's statue turns to watch whoever is winning.",
        'In a jet, Shift drops flares. In a tank, it lays smoke.',
      ]],
    };
    let loadTurn = 0, loadShown = 0, waiting = null;
    const loadEl = $('load');
    // The bar on the loading screen, put straight to f (no slide back from a full bar).
    const loadBar = (f) => {
      const bar = $('loadbar');
      if (!bar) return;
      bar.style.transition = 'none'; bar.style.transform = `scaleX(${f})`; void bar.offsetWidth; bar.style.transition = '';
    };
    function setMap(name, quiet, then) {
      if (!layouts[name]) return;
      choose('map', name);
      if (RH.showThreats) setTimeout(RH.showThreats, 0);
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
      if (RH.bootDone) RH.bootDone();
      $('loadkicker').textContent = 'Next map';
      $('loadstep').textContent = maps[name] ? 'Building' : 'Laying the track';
      if (loadEl.hidden || loadEl.classList.contains('out')) loadShown = performance.now();
      loadEl.hidden = false;
      loadEl.classList.remove('out');
      loadBar(0.12);
      $('loadbar').style.transform = 'scaleX(0.3)';
      afterPaint(() => {
        // A later pick while this one waited takes over.
        if (turn !== loadTurn) return;
        if (!maps[name]) {
          mapData(name);
          $('loadstep').textContent = 'Raising the buildings';
          $('loadbar').style.transform = 'scaleX(0.55)';
          afterPaint(() => { if (turn === loadTurn) build(); });
        } else build();
      });
      const build = () => {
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
        $('loadstep').textContent = 'Lighting the lamps';
        $('loadbar').style.transform = 'scaleX(0.9)';
        afterPaint(() => setTimeout(() => {
          if (turn !== loadTurn) return;
          $('loadbar').style.transform = 'scaleX(1)';
          loadEl.classList.add('out');
          setTimeout(() => { if (turn === loadTurn) loadEl.hidden = true; }, 400);
        }, Math.max(0, 900 - (performance.now() - loadShown))));
      };
    }

    // A click that builds a match (Solo, Rematch, Leave match) holds the page up for a moment, longer on a slow
    // computer. The card goes up first and the work runs once it is on screen; it only fades in (by CSS, so
    // even through the freeze) when the work takes long enough to notice.
    let busyTurn = 0, busyRunning = false;
    function hold(label, fn) {
      // Already waiting on one: this one runs straight away (a guest dropped back to the menu mid-start).
      if (busyRunning) { fn(); return; }
      busyRunning = true;
      const turn = ++busyTurn, el = $('busy');
      $('busytext').textContent = label;
      $('busytip').textContent = RH.TIPS ? RH.TIPS[Math.floor(Math.random() * RH.TIPS.length)] : '';
      el.classList.remove('out');
      el.hidden = false;
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      afterPaint(() => {
        try { fn(); } catch (e) { console.error(e); }
        busyRunning = false;
        // The new match's first frames are the slow part (shaders); lift the card once they are drawn.
        afterPaint(() => {
          if (turn !== busyTurn) return;
          el.classList.add('out');
          setTimeout(() => { if (turn === busyTurn) el.hidden = true; }, 220);
        });
      });
    }
    for (const b of document.querySelectorAll('[data-map]')) b.addEventListener('click', () => setMap(b.dataset.map));
    choose('map', mapName);
    for (const b of document.querySelectorAll('[data-skill]')) b.addEventListener('click', () => { difficulty = b.dataset.skill; store.set('difficulty', difficulty); choose('skill', difficulty); });
    // Solo: one to three bots. Online: how many seats a room you host has.
    const botsNote = () => { $('solosub').textContent = botCount === 1 ? 'Against a bot' : `Against ${botCount} bots`; };
    for (const b of document.querySelectorAll('[data-bots]')) b.addEventListener('click', () => { botCount = Number(b.dataset.bots); store.set('bots', String(botCount)); choose('bots', String(botCount)); botsNote(); });
    for (const b of document.querySelectorAll('[data-seats]')) b.addEventListener('click', () => { seats = Number(b.dataset.seats); store.set('seats', String(seats)); choose('seats', String(seats)); });
    choose('bots', String(botCount));
    choose('seats', String(seats));
    // Threats: every switch for one threat (the menu's and the lobby's) shows the same; the one the chosen
    // map does not have dims, and says so.
    const THREAT_MAP = { leader: 'base', hazards: 'roundhouse' };
    // Each map has at most one threat: only its switch shows, and a map without one shows none.
    function showThreats() {
      for (const b of document.querySelectorAll('[data-threat]')) {
        const k = b.dataset.threat, here = THREAT_MAP[k] === mapName;
        b.setAttribute('aria-pressed', String(threats[k]));
        b.hidden = !here;
        if (!b.dataset.tip) b.dataset.tip = b.title;
        b.title = (threats[k] ? 'On · ' : 'Off · ') + b.dataset.tip;
      }
      for (const seg of document.querySelectorAll('.seg.threats')) seg.hidden = !seg.querySelector('[data-threat]:not([hidden])');
    }
    for (const b of document.querySelectorAll('[data-threat]')) b.addEventListener('click', () => {
      const k = b.dataset.threat;
      threats[k] = !threats[k];
      store.set(k, threats[k] ? 'on' : 'off');
      showThreats();
      // The match behind the menu is a showcase: it keeps them. A paused solo match keeps its own.
    });
    RH.showThreats = showThreats;
    showThreats();
    botsNote();
    choose('skill', difficulty);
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
    // Slider fill: the amber part of the track follows the value.
    const fill = (el) => el.style.setProperty('--v', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
    for (const el of document.querySelectorAll('.pick input[type=range]')) { fill(el); el.addEventListener('input', () => fill(el)); }
    // Volume: the master gain (0.5 is the old fixed level), kept on as the audio context comes up.
    const vol = $('settings').querySelector('.vol'), fovEl = $('settings').querySelector('.fovset');
    let volume = RH.clamp(Number(store.get('vol', '80')), 0, 100);
    const applyVol = () => { if (sound.gain) sound.gain.gain.value = 0.5 * (volume / 80); };
    vol.value = volume; fill(vol);
    vol.addEventListener('input', () => { volume = +vol.value; store.set('vol', String(volume)); applyVol(); });
    setInterval(applyVol, 500);
    // Field of view, sideways degrees at 16:9.
    RH.fovSet = RH.clamp(Number(store.get('fov', '100')) || 100, 80, 120);
    fovEl.value = RH.fovSet; fill(fovEl);
    fovEl.addEventListener('input', () => { RH.fovSet = +fovEl.value; store.set('fov', String(RH.fovSet)); });
    // Graphics quality.
    let gfx = store.get('gfx', 'auto');
    const setGfx = (m) => { gfx = m; choose('gfx', m); store.set('gfx', m); if (view && view.setQuality) view.setQuality(m); };
    for (const b of document.querySelectorAll('[data-gfx]')) b.addEventListener('click', () => setGfx(b.dataset.gfx));
    setGfx(gfx);
    // The number beside the volume and field-of-view sliders.
    for (const el of [vol, fovEl]) {
      const o = document.createElement('output');
      o.style.cssText = 'flex:none;width:3.2em;text-align:right;font-variant-numeric:tabular-nums';
      el.after(o);
      const show = () => { o.textContent = el.value + (el === fovEl ? '°' : ''); };
      show(); el.addEventListener('input', show);
    }
    $('snd').textContent = sound.on ? 'Sound on' : 'Sound off';
    $('snd').addEventListener('click', toggleSound);

    // Settings and controls: sheets over the start screen.
    function closeSheets() { $('settings').hidden = true; $('controls').hidden = true; $('changelog').hidden = true; }
    function openSheet(id) {
      closeSheets();
      $(id).hidden = false;
      const x = $(id).querySelector('[data-close]');
      if (x) x.focus();
    }
    $('setbtn').addEventListener('click', () => openSheet('settings'));
    $('ctlbtn').addEventListener('click', () => openSheet('controls'));
    // Updates: the version in the corner, and the list behind it. A dot marks a version not yet opened.
    $('version').textContent = RH.VERSION;
    $('loglist').innerHTML = RH.CHANGELOG.map(([v, title, items]) => `<li><b>v${v}</b><span>${title}</span><ul>${items.map((t) => `<li>${t}</li>`).join('')}</ul></li>`).join('');
    $('logsub').innerHTML = `Now on <b>${RH.VERSION}</b> · ${RH.CHANGELOG.length} releases`;
    if (store.get('seen') !== RH.VERSION) $('logbtn').classList.add('new');
    $('logbtn').addEventListener('click', () => { openSheet('changelog'); store.set('seen', RH.VERSION); $('logbtn').classList.remove('new'); });
    const SHEET_BTN = { settings: 'setbtn', controls: 'ctlbtn', changelog: 'logbtn' };
    for (const id of ['settings', 'controls', 'changelog']) {
      $(id).addEventListener('click', (e) => { if (e.target === $(id) || e.target.closest('[data-close]')) { closeSheets(); $(SHEET_BTN[id]).focus(); } });
    }
    const sheetOpen = () => !$('settings').hidden || !$('controls').hidden || !$('changelog').hidden;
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
    // Browsers with no full screen for pages (iPhones) get no button for it.
    if (!document.documentElement.requestFullscreen) $('full').hidden = true;
    $('full').addEventListener('click', () => {
      try {
        const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
        if (done && done.catch) done.catch(() => {});
      } catch (e) { /* not allowed in this frame */ }
    });
    $('one').addEventListener('click', () => { sandbox = false; play('1p'); });
    {
      let taps = [];
      const brand = document.querySelector('.brand');
      if (brand) brand.addEventListener('click', () => {
        const now = performance.now();
        taps = taps.filter((t) => now - t < 2500).concat(now);
        if (taps.length >= 5 && screen === 'menu') { taps = []; sandbox = true; play('1p'); }
      });
    }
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
    const MAP_LABEL = { roundhouse: 'Roundhouse', beach: 'Beach house', base: 'Army base', cinema: 'Cinema' };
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
      const n = hosting && link && link.role === 'host' ? 1 + link.guests.filter((g) => g.open).length + roomBots : 1;
      lobby.set(hosting ? { name: myName, code: hosting.code, map: mapName, open: n < hosting.seats, at: hosting.at, n, max: hosting.seats } : { name: myName });
    }
    function endHosting() {
      if (!hosting) return;
      hosting = null;
      publish();
      $('hosting').hidden = true;
      $('netactions').hidden = false;
    }
    // The waiting room: who is in so far, and a Start button once there are two.
    // People first, then the host's bots, then the open seats: each open seat can take a bot, each bot be sent away.
    const botNames = (from, n) => Array.from({ length: Math.max(0, n) }, (_, i) => `Bot ${from + i + 1}`);
    const icon = (id, cls) => {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', '#' + id);
      svg.appendChild(use);
      svg.setAttribute('aria-hidden', 'true');
      if (cls) svg.setAttribute('class', cls);
      return svg;
    };
    let rosterList = null;
    function renderRoster(list) {
      if (!hosting) return;
      const here = (rosterList = list || rosterList || [myName]);
      // Never more bots than there are seats left over.
      roomBots = RH.clamp(roomBots, 0, hosting.seats - here.length);
      if (link && link.role === 'host') link.max = hosting.seats - roomBots;
      const bots = botNames(here.length, roomBots), filled = here.length + bots.length;
      $('roomtitle').textContent = filled < 2 ? 'Waiting for players' : `${filled} of ${hosting.seats} here`;
      const ul = $('roster');
      ul.textContent = '';
      for (let i = 0; i < hosting.seats; i++) {
        const li = document.createElement('li');
        const dot = document.createElement('u');
        dot.style.background = `var(--p${i + 1})`;
        li.appendChild(dot);
        const name = document.createElement('span');
        name.className = 'who';
        const btn = (cls, label, aria, fn) => {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'seatbtn ' + cls; b.setAttribute('aria-label', aria);
          if (cls === 'add') b.appendChild(icon('i-bot'));
          b.append(label);
          b.addEventListener('click', fn);
          return b;
        };
        if (i < here.length) name.textContent = here[i] + (i === 0 ? ' (you)' : '');
        else if (i < filled) {
          li.className = 'bot';
          li.appendChild(icon('i-bot', 'ico'));
          name.textContent = bots[i - here.length];
          li.appendChild(name);
          li.appendChild(btn('rm', '✕', `Remove ${bots[i - here.length]}`, () => setRoomBots(roomBots - 1)));
          ul.appendChild(li);
          continue;
        } else { name.textContent = 'Open seat'; li.className = 'free'; }
        li.appendChild(name);
        if (i >= filled) li.appendChild(btn('add', 'Add bot', 'Fill this seat with a bot', () => setRoomBots(roomBots + 1)));
        ul.appendChild(li);
      }
      $('startnow').disabled = filled < 2;
      $('startnow').hidden = hosting.seats < 3;
    }
    function setRoomBots(n) {
      if (!hosting) return;
      roomBots = n;
      renderRoster();
      roomChanged();
      publish();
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
        const map = document.createElement('span'); map.textContent = `${MAP_LABEL[r.map] || r.map} · ${r.n}/${r.max}`;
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
      hostSeats = null;
      l.on.message = (m, seat) => { if (link === l) onMessage(m, seat); };
      l.on.join = (seat, g) => { if (link === l) guestJoined(seat, g); };
      l.on.leave = (seat, why, g) => { if (link === l) guestLeft(seat, why, g); };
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
      l.max = seats;
      l.host((code) => {
        if (link !== l) return;
        hosting = { code, at: Date.now(), seats };
        roomBots = 0;
        publish();
        renderRoster([myName]);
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
      l.on.ready = () => { l.send({ t: 'hello', name: myName }, true); netMsg('Connected. Waiting for the host to start…'); };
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
    $('startnow').addEventListener('click', () => startHosted());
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
    if (coarse) setTouch(true);
    if (saved && saved.mode === '1p') {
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
    // The first frames compile the rest of the shaders; the start-up screen lifts once they are drawn
    // (unless a map pick has taken the screen over meanwhile).
    bootStep(0.92, 'Lighting the lamps');
    afterPaint(() => setTimeout(() => {
      if (RH.bootDone) RH.bootDone();
      if (loadTurn) return;
      loadEl.classList.add('out');
      setTimeout(() => { if (!loadTurn) loadEl.hidden = true; }, 400);
    }, 250));
  }

  function fail(message) {
    if (RH.bootDone) RH.bootDone();
    const load = $('load');
    if (load) load.hidden = true;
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
        const next = () => {
          if (--left > 0) return;
          if (!window.THREE) { start(data || {}); return; }
          bootStep(0.64, 'Laying the track');
          afterPaint(() => {
            try { mapData(firstMap(data || {})); } catch (e) { console.error(e); }
            bootStep(0.76, 'Raising the buildings');
            afterPaint(() => start(data || {}));
          });
        };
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
