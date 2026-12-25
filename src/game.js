// Input, screens and the main loop.
(function (RH) {
  'use strict';

  // Versions: a big update moves the first number, a feature the second, a fix the third.
  // Each entry: version, a short title, then a few very short lines. Newest first.
  // One fact a line, about ten words at most, no filler. The full rules are in CLAUDE.md.
  RH.CHANGELOG = [
    ['7.1', 'Machine-Gun Extreme', ['New: Machine-Gun Extreme, a flyer on the Army base', 'WASD flies, let go to hover, Space up, Shift down', 'Open top: the gunner can be hit', 'Its gun overheats, and stays shut longer the hotter it got', 'New: quad launcher (epic), four small bombs a shot', 'All four hit: 1.5 times a launcher hit', 'Three looks for each']],
    ['7.0.2', 'Whole guns, steadier online', ['Fix: guns looked cut open and hollow when you aimed', 'Fix: online moves and shots seconds late after a hitch', 'Fix: online match ended when the room server dropped', 'Fix: slow computers thrown out while the map loaded', 'Fix: joining a room could wait forever', 'Fix: guests froze when a new gun came up']],
    ['7.0.1', 'Smoother game', ['Fix: the picture froze after a dash', 'Fix: freeze when you picked up a gun for the first time', 'Fix: stutter while bots looked for a way', 'Fix: Cloudhouse spawns that threw you aside', 'Fix: Yaraskyeet throws from a roof start at the roof', 'Fix: mouse stuck after a quick Esc and Resume', 'Fix: bots stuck at doors in the flooded Cinema']],
    ['7.0', 'New map: Cloudhouse', ['Clouds bounce: jump as you land to go higher', 'Gold rings on the floor launch you to the islands', 'New boss: a spirit of light, five stages, 19 attacks', 'Its heart opens as it attacks: shoot it for double damage', 'Shoot it apart: feathers heal, its halo protects you', 'Four boss levels, or turn it off in the rules', 'New: arrows to scroll through the maps']],
    ['6.11', 'Skin maker', ['New: Skins button on the start screen', 'Start blank or from the four fighters', 'Colours, patterns, stickers, text, pictures and paint', 'Wear your skin, or give it to bots', 'Online: others see your skin']],
    ['6.10', 'Boss levels', ['New: boss level, on the start screen and in rooms', 'Easy, Normal, Hard and Extreme, for every boss', 'Easy and Normal: every wave, with weaker and slower attacks', 'Hard is the boss as it was', 'Extreme: new attacks in every wave', 'Extreme: marks on the floor show where they hit']],
    ['6.9', '/tp', ['New: /tp (epic), press T to set a spot', 'Press T again to go back to it', 'Three trips, no gun slot needed', 'Plumb: it remembers your gravity', 'Phone: /tp button, gamepad: d-pad down']],
    ['6.8', 'Ladders and start screen', ['New: start screen, loading pictures and close buttons', 'Solo: set the kills, guns, drums and vehicles', 'New: ladders on the Army base, walk into one to climb', 'Missile launcher: click to aim, click to launch, locks on, reloads faster', 'Yaraskyeet: throw the Leader without waiting or using ammo', 'Goo and its lumps stick to walls and edges', 'Kill feed: one blast is one line']],
    ['6.7', 'Minigun', ['New: minigun (rare), 20 rounds a second', 'Hold fire or aim to wind it up', 'You walk slower while it spins', 'Two makes: Turntable and Calliope', 'More rare loot on the Army base']],
    ['6.6.1', 'Map names', ['Maps show only their name']],
    ['6.6', 'New online page', ['Two pages: open rooms and your room', 'Pick the map and rules inside the room', 'New rules: kills to win, guns, bot level, vehicles, burning drums', 'A full room counts down before the start', 'Code-only rooms for friends']],
    ['6.5', 'New pause screen', ['Shows the score and the map', 'Restart, settings, controls, sound, full screen and leave', 'Volume slider', 'Works with a gamepad', 'Thumb look speed is now called scope speed']],
    ['6.4', 'Better aim', ['Near misses now hit', 'Shots stop at what you see, not at invisible boxes', 'Shots go to the middle of your screen', 'Less spread on all guns', 'Online: what you saw is what you hit', 'Aim help no longer pulls you to one player', 'Grey mark: on target, but cannot be hurt now']],
    ['6.3', 'Better jets', ['Jets fly where you point', 'Easier take-off and landing', 'Let go of the power to brake in the air', 'Smoother jets online', 'One slow computer no longer slows the match', 'Bots fly around the statue']],
    ['6.2', 'New loot system', ['Every match has its own 10 to 14 items', 'Guns move to a new spot when used up', 'Rifles lie at long views, shotguns in corners', 'Empty maps refill faster', 'Both sides get the same loot', 'Fix: burst rifle looked cut open when aiming']],
    ['6.1', 'Three new guns', ['New: revolver, six heavy shots that push you back', 'New: burst rifle, three rounds per click', 'New: crossbow, quiet and hidden on the map', 'Two makes of each', 'Plumb: new look, fewer walls', 'Fix: lifts on Plumb no longer bounce or flip you']],
    ['6.0', 'New fighters, faster game', ['All three fighters rebuilt', 'New walk, run, crouch and crawl', 'Your own hands and sleeves hold the gun', 'Smoother on every map, most on the Army base', 'Maps load faster', 'Online: short freezes no longer kick you']],
    ['5.7', 'Leader attacks, lightning cloud', ['Leader: 8 new attacks and 11 gestures', 'New: lightning cloud (G), two strikes on random players, sometimes you', 'New rarity colours: grey, green, blue, purple, gold, red', 'Pad shapes: round for guns, hexagon for power-ups, cross for health', 'Spring Boots: new look']],
    ['5.6', 'Beerput, new gun models', ['New: Beerput, a launcher that dirties 26% of your screen per hit', 'Three shots; hit all three for a fourth', 'Six guns rebuilt', 'A second look for each of the six']],
    ['5.5', 'Burning drums, unicorn tank', ['Burning drums can blow up when you stand close', 'New: unicorn tank, fires confetti', 'Bombs and missiles rebuilt', 'New look: Skeleton Gun and Yaraskyeet', 'Stay Connected: text removed']],
    ['5.4', 'New map: Plumb', ['Two plates between two storms; you can fall off', 'Gravity is the boss: it drops, flips and splits the map', 'Aqua is down, crimson is up', 'The bob moves before gravity does', 'Gravity on/off switch', 'Fix: Booget balls and Skeleton Gun shots show again']],
    ['5.3', 'Cinema rooms', ['Every room cleaned up', 'New props: piano, posters, sweets counter, coffins', 'The ferry rips the screen open', 'Runs faster', 'Fix: Skeleton Gun and Booget Bomb lag']],
    ['5.2', 'Die Groene', ['New: Die Groene, melts you into slow green goo', 'Shoot the goo and it splits into burning lumps', 'After a while the goo stands up again']],
    ['5.1', 'Smooth online, swimming', ['Online: smoother movement for guests', 'Online: driving and flying respond at once', 'New swimming animations', 'Smile Dog: new moves, and it swims']],
    ['5.0', 'Night ferry, Red Comet', ['New Cinema boss: a ferry breaks through the screen', 'The water rises; hold jump to swim, 9 s of air', 'New jet: Red Comet, with Thunderclap (R)', 'Ferry on/off switch', 'Fix: wrecks stayed after a rematch']],
    ['4.3', 'New props', ['Crates, wagons, machines and scenery rebuilt', 'More detail on guns, drone, medkit and Spring Boots', 'New rings under pickups', 'Same cover as before']],
    ['4.2.3', 'Cinema stairs', ['Fix: you can climb the stairs', 'Graffiti and posters on the walls', 'Shotgun, SMG and rifle in the open on the Army base']],
    ['4.2.2', 'Cinema walls and floors', ['New carpets, floorboards, walls and ceiling beams']],
    ['4.2.1', 'Cinema props', ['Chairs, arcades, projectors, piano and counters rebuilt', 'New: radiators, clock, telephone, gumball machine']],
    ['4.2', 'New map: Cinema', ['An abandoned cinema, all indoors', 'Two screens, balcony, lobby and back rooms', 'Hide behind the seats or jump over them', 'The power comes and goes']],
    ['4.1', 'New minimap', ['Square, closer, turns with you', 'Shows fighters nearby or when they give themselves away', 'Online uses a quarter of the data', 'New loading screens']],
    ['4.0', 'Jetpack', ['New: jetpack, hold jump in the air, 30 s of fuel', 'Shots from the air hit 25% softer', 'Strong guns on roofs and wagons', 'Updates list', 'Fix: beeping after a crash']],
    ['3.11', 'Balance, dash, Leader wave 4', ['SMG stronger, one-shot guns softer', 'Smoother dash', 'Leader: real leap, 4th wave with quake and fissure', 'Bots in online rooms', 'Leader and Yard on/off', 'Yaraskyeet: launch yourself, throw the Leader', 'Fix: jet sound after a crash']],
    ['3.10', 'Spring Boots', ['New: Spring Boots, one air jump', '5% less damage on all guns', 'Shots stop at walls', 'Higher jump']],
    ['3.9.1', 'Air aim, loading', ['Aim help for jets and drones', 'Loading screens instead of black']],
    ['3.9', 'Crouch and lie down', ['Tab: stand, crouch, prone']],
    ['3.8.2', 'Stay Connected nerf', ['Stay Connected weaker', 'Karel: comic balloon cry']],
    ['3.8.1', 'Boots and knees', ['Boot heels, knee patches']],
    ['3.8', 'Characters', ['Three random characters', 'Idle animations', 'Statue coat swings']],
    ['3.7', 'New statue', ['Leader rebuilt as one bronze figure']],
    ['3.6.2', 'Faster Army base', ['Half the draw calls, same look']],
    ['3.6.1', 'Sound with distance', ['Sounds fade, pan and go dull behind walls', 'Fles-Beng: cartoon fire from the neck']],
    ['3.6', 'Gold key jet', ['A second jet per side on the Army base, with gold keys on its paint', 'Small arms can bring down jets and launchers and wear down a tank', 'Cleaner Army base: berms, sandbags, trucks, flags']],
    ['3.5', 'Settings', ['Volume, field of view and graphics quality', 'Phone: roomier buttons, tap a gun slot to switch, buzz on hits', 'Sandbox: guns laid out in neat rows']],
    ['3.4', 'Smile Dog', ['New: Smile Dog, a grinning husky that hunts for you for 40 s', 'Its bite leaves you bleeding and throws you back']],
    ['3.3.1', 'Skeleton Gun buff', ['Stronger, faster, rarer']],
    ['3.3', 'Touch controls', ['On-screen touch controls', 'Fix: wheel weapon switch']],
    ['3.2', 'Sandbox', ['Hidden sandbox mode', 'More gun variety']],
    ['3.1.2', 'Audio', ['Shorter, softer sounds']],
    ['3.1.1', 'Drone strike', ['Right click in the drone locks a target and dives into it']],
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
    ['1.4.1', 'Fair aim', ['Shots online count where you saw your target', 'Faster bullets, mouse no longer counts double', 'Weaker guns hit a little harder, Easy bots are easier']],
    ['1.4', 'Skeleton Gun', ['New: the Skeleton Gun strips you to a heap of bones that pulls itself back up']],
    ['1.3', 'The Yard wakes up', ['The Roundhouse fights back: falling slates, steam, handcars, crane hooks, hungry crates', 'It gets worse as the match goes on']],
    ['1.2', 'Booget bomb', ['New: a disco ball that makes your opponents dance', 'Five dance routines']],
    ['1.1', 'Two slots', ['Carry two guns', 'Redesigned loot']],
    ['1.0', 'New loot', ['Stay Connected, Fles-Beng, Yaraskyeet', 'Random item spawns']],
    ['0.9', 'Roundhouse', ['The first version: a shooter in an old railway roundhouse', 'Play a bot, or a friend online']],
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
    // Look speed: with the mouse, with a thumb (stick, screen; until set the same as the mouse), and how much of it
    // is left with the sights up (on top of the zoom).
    let look = RH.clamp(Number(store.get('look', '1')) || 1, 0.05, 2.5);
    let lookThumb = RH.clamp(Number(store.get('lookthumb', String(look))) || 1, 0.05, 2.5);
    let lookAds = RH.clamp(Number(store.get('lookads', '1')) || 1, 0.2, 1.5);
    sound.on = store.get('sound', 'on') === 'on';

    // Solo: how many bots (1 to 3) you face.
    let botCount = RH.clamp(Math.floor(Number(store.get('bots', '1'))) || 1, 1, 3);
    // Online: how many seats a room you host has (2 to 4).
    let seats = RH.clamp(Math.floor(Number(store.get('seats', '2'))) || 2, 2, 4);
    // ...and the other rules of a room you host (see RULES): how long a match is, which guns lie about, what burns on
    // the beach, which machines stand on the base. listed: is the room in everybody's list, or only for who has the code?
    const extra = { len: store.get('len', 'normal'), guns: store.get('guns', 'all'), drums: store.get('drums', 'some'), machines: store.get('machines', 'all'),
      // How hard the map's boss hits (src/boss.js).
      boss: store.get('boss', 'hard') };
    let listed = store.get('listed', 'on') !== 'off';
    // Threats: the Leader on the Army base, the yard's traps on the Roundhouse, the night ferry in the
    // Cinema and gravity itself on Plumb, each on or off.
    // Solo and for a room you host; a guest plays with whatever the host picked.
    const threats = { leader: store.get('leader', 'on') !== 'off', hazards: store.get('hazards', 'on') !== 'off', tide: store.get('tide', 'on') !== 'off', gravity: store.get('gravity', 'on') !== 'off', spirit: store.get('spirit', 'on') !== 'off' };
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
    // What you look around with: a mouse, or a thumb (a stick, or the screen). The help with aiming goes by it
    // (p.assist, src/aim.js). A mouse that moved within the last second has the say.
    let thumb = false, mouseAt = -9999;

    // Online: 'host' runs the match as player 0 (the guests are seats 1 to 3, bots take over a seat
    // whose guest leaves); a 'guest' plays its seat and draws the host's reports.
    let link = null, mySeat = 0;
    // The room on screen before a match, your own or somebody else's (see renderRoom), or null.
    let room = null;
    const online = () => mode === 'host' || mode === 'guest';
    const viewIds = () => (mode === '1p' || mode === 'host' ? [0] : mode === 'guest' ? [mySeat] : []);

    function resize() {
      view.resize(canvas.clientWidth, canvas.clientHeight);
      hud.layout(view.rects(1));
    }
    window.addEventListener('resize', resize);

    // cfg: online matches bring their roster, { names: [...every seat's name], seat: your own seat }.
    let worn = null; // the arsenal of the last match played
    function newGame(next, cfg) {
      if (game && mode !== 'attract' && !game.guest) worn = game.rotation.arsenal;
      mode = next;
      seed = (seed + 7919) >>> 0;
      cfg = cfg || {};
      const count = next === '1p' ? 1 + botCount : (next === 'host' || next === 'guest') && cfg.names ? RH.clamp(cfg.names.length, 2, 4) : 2;
      mySeat = next === 'guest' ? RH.clamp(cfg.seat | 0, 1, count - 1) : 0;
      // Who wears which player-made skin (src/skins.js).
      RH.skins.deal(next, count, mySeat, cfg.skins);
      // Online the room's rules hold, solo the ones on the start screen (testing: none).
      const rules = online() ? cfg.rules || {} : mode === '1p' && !sandbox ? ownRules(count) : {};
      const live = mode === 'attract' ? { leader: false, hazards: false, tide: false, gravity: false, spirit: false } : mode === 'guest' ? { leader: rules.leader !== 'off', hazards: rules.hazards !== 'off', tide: rules.tide !== 'off', gravity: rules.gravity !== 'off', spirit: rules.spirit !== 'off' } : threats;
      game = new RH.Game(arena, { seed, toWin: mode === 'attract' ? 99 : rules.len ? killsFor(rules.len, rules.seats) : RH.toWinFor(count), count, sandbox: sandbox && mode === '1p', chars: cfg.chars, guns: rules.guns, boss: rules.boss || (mode === '1p' ? extra.boss : undefined), drums: rules.drums, machines: rules.machines, leader: live.leader, hazards: live.hazards, tide: live.tide, gravity: live.gravity, spirit: live.spirit,
        // What the last match had is less likely to be in this one.
        before: worn });
      sandboxTag.hidden = !(sandbox && mode === '1p');
      game.guest = mode === 'guest';
      // Behind the menus there is only the map: nobody plays, and nobody ever comes in.
      if (mode === 'attract') for (const p of game.players) { p.alive = false; p.respawn = Infinity; }
      if (mode === '1p') bots = game.players.map((p) => (p.id ? new RH.Bot(game, nav, p.id, difficulty, seed + 2 + p.id) : null));
      // Online: a seat nobody sits in is played by a bot (a guest who left before a rematch).
      else if (mode === 'host') bots = game.players.map((p) => (p.id && cfg.bot && cfg.bot[p.id] ? new RH.Bot(game, nav, p.id, difficulty, seed + 2 + p.id) : null));
      else bots = game.players.map(() => null);
      names = mode === '1p' ? game.players.map((p) => (p.id === 0 ? 'You' : botCount === 1 ? 'Bot' : 'Bot ' + p.id))
        : cfg.names ? cfg.names.slice(0, count) : ['Bot', 'Bot'];
      resetNet();
      guest.match = cfg.match | 0;
      if (mode === 'host') {
        for (const p of game.players) if (p.id && !bots[p.id]) remote.by[p.id] = newRemote();
        game.drive = hostDrive;
      }
      view.reset();
      hud.setup(viewIds().map((id) => ({ id, name: names[id], swapKey: touch.enabled ? 'USE' : 'E', stormKey: touch.enabled ? 'STORM' : 'G', tpKey: touch.enabled ? '/tp button' : 'T', switchKey: 'Q', touch: touch.enabled, switchNote: touch.enabled ? 'tap SWITCH to change gun' : '' })));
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
      // (A guest does not know what the host's match will hand out.)
      if (view.showcase && next === 'play') view.prepare(game.guest ? guest.guns : game.rotation.arsenal);
      view.showcase = next === 'menu' || next === 'net';
      // Online the match cannot stop: the pause card is only a way out.
      $('pausetitle').textContent = online() ? 'Still playing' : 'Paused';
      // Starting over is for solo: online the others are still in it.
      $('restart').hidden = online();
      if (next === 'pause') $('resume').focus();
      if (next === 'over') $('rematch').focus();
      if (next === 'play' && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }

    // Only works from a click or key press; some frames refuse it.
    // Raw mouse counts where the browser offers them (no OS acceleration), plain lock otherwise.
    let rawOk = true, locking = false, lockTries = 0, lockTimer = 0;
    // Right after Esc a browser refuses the mouse for about a second: asked again until it is given, so that a quick
    // Resume does not leave the view stuck.
    function relock() {
      clearTimeout(lockTimer);
      if (lockTries >= 8) return;
      lockTimer = setTimeout(() => {
        if (document.pointerLockElement === canvas) return;
        if (screen === 'play') { lockTries++; lock(true); } else if (busyRunning) relock(); // (the match is still being set up)
      }, 250);
    }
    function lock(again) {
      if (!again) lockTries = 0;
      // Fingers have no pointer to capture.
      if (touch.enabled) return;
      try {
        if (!canvas.requestPointerLock || document.pointerLockElement === canvas || locking) return;
        const plain = () => { const d = canvas.requestPointerLock(); if (d && d.catch) d.catch(relock); };
        const done = rawOk ? canvas.requestPointerLock({ unadjustedMovement: true }) : canvas.requestPointerLock();
        if (done && done.then) {
          locking = true;
          done.then(() => {
            locking = false;
            // Given late, with the game paused again by now.
            if (screen === 'pause' && document.pointerLockElement === canvas) document.exitPointerLock();
          }, (err) => {
            locking = false;
            // Only fall back when raw input is the problem, not when the lock itself was refused.
            if (rawOk && err && err.name === 'NotSupportedError') { rawOk = false; try { plain(); } catch (e) { /* drag to look */ } } else relock();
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
      endRoom();
      $('notice').textContent = typeof why === 'string' ? why : '';
      $('notice').hidden = typeof why !== 'string' || !why;
      hold('Back to the yard', () => {
        newGame('attract');
        show('menu');
        $('one').focus();
      });
    }

    // ---------- input ----------
    const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyQ', 'KeyR', 'Semicolon', 'BracketRight', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'Comma', 'Period', 'Slash', 'Quote', 'PageUp', 'PageDown', 'Tab', 'KeyC', 'KeyG', 'KeyT']);
    window.addEventListener('keydown', (e) => {
      const typing = !!(e.target && e.target.tagName === 'INPUT' && e.target.type !== 'range');
      if (e.code === 'KeyM' && !e.repeat && !typing) toggleSound();
      if ((screen === 'menu' || screen === 'net') && menuKey(e, typing)) return;
      if (screen === 'pause' && pauseKey(e)) return;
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
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) tapped.add(e.code);
      keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      keys.delete(e.code);
      // On a Mac no key let go while Command is down is ever reported: nothing stays pressed after it.
      if (e.key === 'Meta') keys.clear();
      if (!e.shiftKey) { keys.delete('ShiftLeft'); keys.delete('ShiftRight'); }
      if (e.code === 'Space' && screen === 'over' && performance.now() - shownAt < 800) e.preventDefault();
    });
    window.addEventListener('blur', () => { keys.clear(); tapped.clear(); mouse.down = mouse.ads = false; if (screen === 'play') show('pause'); });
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
    };
    window.addEventListener('mousemove', (e) => moveFrom(e, false));
    // A real mouse (touches never report as one) takes the screen back from the on-screen controls.
    window.addEventListener('pointermove', (e) => { if (touchAuto && e.pointerType === 'mouse') { touchAuto = false; setTouch(false); } });
    if ('onpointerrawupdate' in window) window.addEventListener('pointerrawupdate', (e) => { if (e.pointerType === 'mouse') moveFrom(e, true); });
    // Motion gathered since the last frame, from whichever source had it.
    const takeMouse = () => {
      const x = mouse.raw || mouse.rawSeen ? mouse.rx : mouse.dx, y = mouse.raw || mouse.rawSeen ? mouse.ry : mouse.dy;
      mouse.dx = mouse.dy = mouse.rx = mouse.ry = 0;
      if (x || y) mouseAt = performance.now();
      mouse.raw = false;
      return [x, y];
    };
    canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (screen !== 'play') return;
      window.focus();
      if (online()) sound.wake();
      const locked = document.pointerLockElement === canvas;
      if (!locked) { mouse.drag = true; lock(); }
      if (e.button === 0) {
        mouse.down = mouse.tapped = true; mouse.presses = (mouse.presses || 0) + 1;
        // How far the mouse had come by then: the shot goes where the sights were at the click (see humanInput).
        mouse.click = mouse.rawSeen ? [mouse.rx, mouse.ry] : [mouse.dx, mouse.dy];
      }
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
    // (One whose buttons the browser knows by name first; others may be anything, a wheel or a pedal.)
    function padFor() { return pads().find((p) => p.mapping === 'standard') || pads()[0]; }

    // Help for a thumb (stick or screen; a mouse needs none). Near a foe that can be seen, its own turning slows
    // down, and part of the way that foe moves across the view is followed. It never turns towards anybody: with the
    // foe and the thumb still, nothing moves. Returns [how much slower, turn, tilt].
    const held1 = { id: -1, yaw: 0, pitch: 0 };
    function thumbHelp(me) {
      const inp = me.input, eye = RH.eyeZ(me);
      let best = null, bestAt = 1;
      if (me.alive && !(me.blind > 0.3) && !(RH.mucky && RH.mucky(me))) {
        for (const foe of game.players) {
          if (foe.id === me.id || !foe.alive || foe.invuln > 0 || foe.bone > 0 || foe.veh >= 0) continue;
          const d = RH.hypot(foe.x - me.x, foe.y - me.y);
          if (d > 1800 || d < 20) continue;
          // Heights from the posed body, so a crouched or lying fighter is found where they are.
          const hc = game.aimOffset(foe, 'chest')[2], hh = game.aimOffset(foe, 'head')[2], lo = Math.min(0, hh), hi = Math.max(0, hh);
          const yaw = Math.atan2(foe.y - me.y, foe.x - me.x), z = eye + Math.tan(inp.pitch) * d - foe.z;
          const gap = Math.max(0, RH.hypot(RH.wrapAngle(yaw - inp.aim) * d, z > hi ? z - hi : z < lo ? lo - z : 0) - 9);
          const k = gap / (18 + d * 0.03), at = held1.id === foe.id ? k - 0.25 : k;
          if (k >= 1 || at >= bestAt) continue;
          if (![hc, hh].some((h) => game.clear3(me.x, me.y, eye, foe.x, foe.y, foe.z + h) && !game.veiled(me.x, me.y, eye, foe.x, foe.y, foe.z + h))) continue;
          bestAt = at; best = { id: foe.id, yaw, pitch: Math.atan2(foe.z + hh * 0.7 - eye, d), w: 1 - k * k * (3 - 2 * k) };
        }
      }
      const same = best && held1.id === best.id, w = best ? best.w : 0;
      const out = [1 - 0.4 * w, same ? RH.clamp(RH.wrapAngle(best.yaw - held1.yaw), -0.05, 0.05) * 0.5 * w : 0, same ? RH.clamp(best.pitch - held1.pitch, -0.05, 0.05) * 0.5 * w : 0];
      if (best) { held1.id = best.id; held1.yaw = best.yaw; held1.pitch = best.pitch; } else held1.id = -1;
      return out;
    }
    // A stick as [sideways, down], the same in every direction: nothing near the middle, slow at first, all of it
    // just before the rim.
    const lookStick = (x, y) => {
      const m = RH.hypot(x || 0, y || 0), n = RH.clamp((m - 0.16) / 0.82, 0, 1), k = m > 0 ? Math.pow(n, 1.8) / m : 0;
      return [(x || 0) * k, (y || 0) * k];
    };

    function humanInput(id, dt) {
      const p = game.players[id], inp = p.input;
      const pad = padFor(id);
      let fwd = 0, side = 0, turn = 0, fire = false, dash = false, jump = false, swap = false, ads = false, reload = false, cycle = false, slot1 = false, slot2 = false, stance = false, storm = false, tp = false;
      // Turning slows as the sights zoom in.
      // In a machine (src/vehicles.js) the look speed is the machine's; jets may look straight up.
      const inVeh = p.veh >= 0 && game.vehLookScale;
      const fine = inVeh ? game.vehLookScale(p) : (1 + (RH.WEAPONS[game.weaponOf(p)].zoom - 1) * p.ads) * (1 + (lookAds - 1) * p.ads);
      let ldx = 0, ldy = 0, clicked = false;
      const pmax = inVeh ? 1.5 : 1.25;
      // Standing on the underside (src/gravity.js) you see the world turned over: left and right, up and down swap.
      const over = p.inv ? -1 : 1;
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
          else { fire = true; mouse.presses = 0; clicked = true; }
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
        // The lightning cloud, on foot and in a machine.
        storm = held('KeyG');
        // The /tp button.
        tp = held('KeyT');
        if (wheelPending && !cycle) { cycle = true; wheelPending = false; }
        if (mode === '1p' || online()) {
          fwd = fwd || axis(['ArrowDown'], ['ArrowUp']);
          turn = axis(['ArrowLeft'], ['ArrowRight']);
        }
        // Same scale both ways, so a circle drawn with the mouse is a circle on screen.
        const [mdx, mdy] = takeMouse();
        const k = over * MOUSE_RAD * look * fine;
        if (mouse.click) {
          mouse.at = [inp.aim + mouse.click[0] * k, RH.clamp(inp.pitch - mouse.click[1] * k, -pmax, pmax)];
          mouse.click = null;
        }
        inp.aim = RH.wrapAngle(inp.aim + mdx * k);
        inp.pitch = RH.clamp(inp.pitch - mdy * k, -pmax, pmax);
      }

      if (touch.enabled) {
        // Which machine is under the buttons, and the sights drop with the gun in hand or the fighter.
        const veh = p.veh >= 0 && game.vehicles ? game.vehicles[p.veh] : null;
        touch.context(veh ? (veh.comet ? 'comet' : veh.kind) : '');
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
        touch.show('storm', p.alive && p.storm > 0, p.stormCd > 0);
        storm = storm || touch.held('storm');
        touch.show('tp', p.alive && p.tp > 0, p.tpCd > 0 || p.veh >= 0);
        tp = tp || touch.held('tp');
        [ldx, ldy] = touch.take();
        ldx *= TOUCH_RAD; ldy *= TOUCH_RAD;
        if (performance.now() - mouseAt > 1000) thumb = true;
      }
      if (pad) {
        const curve = (v) => (Math.abs(v || 0) < 0.16 ? 0 : v);
        const lx = curve(pad.axes[0]), ly = curve(pad.axes[1]), [rx, ry] = lookStick(pad.axes[2], pad.axes[3]);
        const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
        if (lx || ly) { side = lx; fwd = -ly; }
        if ((rx || ry) && performance.now() - mouseAt > 1000) thumb = true;
        ldx += rx * 3.6 * dt; ldy += ry * 2.6 * dt;
        fire = fire || b(7) || b(5);
        jump = jump || b(0);
        dash = dash || b(1) || b(4) || b(10);
        ads = ads || b(6);
        swap = swap || b(2);
        reload = reload || b(2);
        cycle = cycle || b(3);
        // Right stick click: down a stance / up a stance.
        stance = stance || b(11);
        // Up on the cross: the lightning cloud.
        storm = storm || b(12);
        // Down on the cross: the /tp button.
        tp = tp || b(13);
      }

      if (turn) inp.aim = RH.wrapAngle(inp.aim + over * turn * 2.9 * fine * dt);

      if (performance.now() - mouseAt < 1000) thumb = false;
      if (ldx || ldy || (thumb && fire)) {
        const [slow, da, dq] = thumb && !inVeh ? thumbHelp(p) : [1, 0, 0], k = over * lookThumb * fine * slow;
        inp.aim = RH.wrapAngle(inp.aim + ldx * k + da);
        inp.pitch = RH.clamp(inp.pitch - ldy * k + dq, -pmax, pmax);
      } else held1.id = -1;
      p.assist = thumb ? 2 : 1;
      inp.thumb = thumb;

      // A shot goes where the sights were at the click, not where the rest of the frame took them.
      inp.la = inp.lp = 0;
      // (Lying down the sights stop sooner than the hand.)
      const reach = (q) => (inVeh ? q : over * RH.pitchLimit(p, over * q));
      if (clicked && mouse.at) { inp.la = RH.clamp(RH.wrapAngle(mouse.at[0] - inp.aim), -0.4, 0.4); inp.lp = RH.clamp(reach(mouse.at[1]) - reach(inp.pitch), -0.4, 0.4); }
      if (clicked || !p.alive) mouse.at = null;
      // A guest's shot also goes by the kick last drawn on its own screen: the host's is not the one it aimed with.
      if (mode === 'guest' && p.alive && !inVeh) { inp.la += guest.kick[0]; inp.lp += guest.kick[1] * over; }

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
      side *= over;
      inp.mx = c * fwd - s * side;
      inp.my = s * fwd + c * side;
      inp.hullDrive = false;
      inp.fire = fire; inp.dash = dash; inp.jump = jump; inp.swap = swap;
      inp.ads = ads; inp.reload = reload; inp.cycle = cycle; inp.slot1 = slot1; inp.slot2 = slot2; inp.stance = stance; inp.storm = storm; inp.tp = tp;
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
      pauseHead(scores);
    }
    // The pause card's head: the map, what it takes to win, and everybody's score.
    function pauseHead(scores) {
      const rule = game.sandbox ? 'Sandbox' : `First to ${game.toWin}`;
      $('pausesub').textContent = [MAP_LABEL[mapName] || mapName, rule].concat(mode === '1p' ? [difficulty + ' bots'] : [], waveSource() ? [game.boss + ' boss'] : []).join(' · ');
      $('pausescore').replaceChildren(...scores.map((n, i) => {
        const b = document.createElement('b'), who = document.createElement('small');
        b.style.setProperty('--c', `var(--p${i + 1})`);
        who.textContent = names[i];
        b.append(who, String(n));
        return b;
      }));
    }

    // ---------- wave bar ----------
    // The roundhouse waking up and the Leader's fury come in waves. No banners: a segmented bar
    // hangs under the score, one segment per wave, filling as the next one nears. A new wave
    // thumps the bar, sweeps light across it and pops the wave number.
    const waveEl = $('wave');
    const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
    const WAVE_ACTS = new Set(['stomp', 'swipe', 'throw', 'roar', 'bombs', 'beam', 'snatch', 'quake', 'fissure', 'medals', 'clap', 'leap', 'raid', 'pluck', 'charge', 'sabre', 'salvo']);
    let wave = { key: '', segs: [], num: null, stage: -1, surgeT: 0, w: 0, top: 0, look: '', lookT: 0 };
    function waveSource() {
      if (game.leaderOn && game.leaderOn()) {
        const L = game.leader;
        return { kind: 'leader', stages: RH.LEADER_STAGES, start: RH.BOSS.of('leader', game.boss).start, stage: L ? L.stage : 0,
          heat: RH.leaderHeat(game.time, game.boss), act: !!(L && WAVE_ACTS.has(L.act)), shake: false };
      }
      if (game.hazardsOn && game.hazardsOn()) {
        const hz = game.hz;
        return { kind: 'rh', stages: RH.HAZARD_STAGES, start: RH.BOSS.of('hazards', game.boss).start, stage: hz ? hz.stage : 0,
          heat: RH.hazardHeat(game.time, game.boss), act: false, shake: !!(hz && hz.tremor > 0) };
      }
      if (game.tideOn && game.tideOn()) {
        // The cinema: grey until the ferry comes through the screen, then a wave per stage of water.
        const T = RH.tide, t = game.time, s = T.surge(t);
        return { kind: 'tide', stages: T.STAGES, start: T.BREACH, stage: T.stage(t), heat: T.heat(t),
          act: !!s, shake: (t > T.OMEN && t < T.LAND) || !!(s && s.u !== undefined) };
      }
      if (game.gravOn && game.gravOn()) {
        // Plumb: grey while gravity keeps its peace, then a wave per stage. The bar takes the colour of the way down.
        const G = RH.gravity, t = game.time, s = game.gravState();
        waveEl.classList.toggle('up', !!(s.warn ? s.warn.kind === 'turn' && s.warn.up : s.up));
        return { kind: 'gravity', stages: G.STAGES, start: G.STARTS[0], stage: G.stage(t), heat: G.heat(t),
          act: !!(s.warn || s.lean || s.slam || s.split), shake: !!s.slam };
      }
      if (game.spiritOn && game.spiritOn()) {
        // Cloudhouse: a wave per shape of the spirit; the thin line under them is how much light it has left.
        const R = RH.spirit, S = game.spirit, t = game.time, here = !!S && S.stage > 0 && t >= S.gone;
        return { kind: 'spirit', stages: R.STAGES, start: R.STARTS[0], stage: R.stage(t), heat: R.heat(t), act: here && S.acts.length > 0, shake: false, life: here ? RH.clamp(S.hp / R.TOUGH[S.stage], 0, 1) : 0 };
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
        wave = { key, segs: [], num: document.createElement('b'), stage: -1, surgeT: 0, w: 0, top: 0, look: '', lookT: 0 };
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
      waveEl.classList.toggle('extreme', game.boss === 'extreme');
      if (src.life !== undefined && wave.life !== src.life) { wave.life = src.life; waveEl.style.setProperty('--life', src.life.toFixed(3)); }
      // Sit under the score, as wide as it (but never narrower than reads well).
      // Measuring makes the browser lay the page out again, so only when something changed, and now and then.
      const look = `${shown}|${screen}|${window.innerWidth}|${window.innerHeight}`;
      if (look !== wave.look || (wave.lookT -= dt) <= 0) {
        wave.look = look; wave.lookT = 0.5;
        const sw = Math.max(220, scoreEl.offsetWidth), top = scoreEl.offsetTop + scoreEl.offsetHeight + 4;
        if (sw !== wave.w) { wave.w = sw; waveEl.style.width = sw + 'px'; }
        if (top !== wave.top) { wave.top = top; waveEl.style.top = top + 'px'; }
      }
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
      if (!fresh || (screen !== 'menu' && screen !== 'over' && screen !== 'pause') || now - shownAt < 800) return;
      // Paused, the settings or controls may lie over the card.
      const box = screen === 'pause' && ['settings', 'controls'].map($).find((el) => !el.hidden) || $(screen);
      const buttons = Array.from(box.querySelectorAll('button')).filter((b) => b.getClientRects().length);
      const i = buttons.indexOf(document.activeElement);
      if (act === 'go') (i >= 0 ? buttons[i] : (screen === 'pause' ? buttons[0] : $(screen === 'menu' ? 'one' : 'rematch'))).click();
      else buttons[(i + (act === 'next' ? 1 : -1) + buttons.length) % buttons.length].focus();
    }

    // ---------- online ----------
    // The guest steps its own fighter at once and sends every step as a command: what it pressed and how long the
    // step was. The host runs each guest's fighter on exactly those commands, so both come to the same place; a
    // snapshot names the newest command it holds, and the guest replays the ones after it on top. The other
    // fighters are drawn a moment in the past, between two snapshots.
    const OWN = new Set(['jump', 'land', 'step', 'dash', 'stance', 'splash', 'stroke', 'rung', 'soft', 'spring']);
    const INTERP = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'walk', 'low'];
    // remote.by[seat]: the commands of the guest in that seat (host only, see newRemote).
    const remote = { by: {} };
    // hist: own commands the host has not confirmed; clock: the host's time as far as word of it has come, running
    // evenly; delay: how far behind it the others are drawn; view: the host time they are drawn at; seen: the same
    // for the last frame that was on screen; pt: the host's time when it will run the newest own command.
    const guest = {};
    let sendT = 0, matchNo = Math.floor(Math.random() * 1e6) + 1;
    // Snapshots are numbered (the count never restarts while the page is open) and the last SNAP_KEEP kept on
    // both sides: the host sends a guest only what changed since the newest one that guest confirmed (k in its
    // controls), and the guest rebuilds the full snapshot from its copy of that one.
    const SNAP_KEEP = 64, snapHist = new Array(SNAP_KEEP);
    let snapNo = 0;
    function resetNet() {
      remote.by = {};
      Object.assign(guest, { match: 0, hist: [], seq: 0, ep: 0, first: 1, marks: [], packets: 0, sendT: 0, snaps: [], events: [], latest: null, ring: [], snapN: 0, err: [0, 0, 0],
        off: null, late: 0.01, gap: 0.034, heard: 0, clock: null, delay: 0.08, view: null, seen: -1, pt: 0, lead: null, near: [], table: {}, tableA: null, drawn: {}, ease: {}, past: 0, fired: {}, kick: [0, 0] });
      sendT = 0;
    }
    resetNet();
    const quietInput = (inp) => Object.assign(inp, { mx: 0, my: 0, fire: false, ads: false, dash: false, jump: false, swap: false, reload: false, cycle: false, slot1: false, slot2: false, stance: false, storm: false, tp: false, la: 0, lp: 0, guest: false });

    // ---- host: a guest's fighter ----
    // Time a guest may use at once after a pause in its commands; a slower-filling reserve on top of that lets a
    // backlog after a longer drop-out be caught up in a few steps. Together they are all it can ever gain on the clock.
    const CREDIT = 0.3, RESERVE = 2, REFILL = 0.05;
    const HOLD = 0.25;      // no commands for this long: the fighter goes on by itself, with nothing pressed
    const GAP = 70;         // ms to wait for a missing command (later messages bring it again) before going on without it
    const CATCH_UP = 0.2;   // most command time run in one step of the host
    const VEH_HELD = { fire: 'vehFireHeld', ads: 'vehAdsHeld', dash: 'vehDashHeld', jump: 'vehJumpHeld', reload: 'vehReloadHeld', cycle: 'vehCycleHeld', slot1: 'vehS1', slot2: 'vehS2' };
    // buf: commands in, by number; run: the newest one dealt with; bits: the buttons it held; k: the newest snapshot
    // the guest has; ep: the seat (p.ep) its commands are for; the rest keeps the fighter's motion even (see even).
    const newRemote = () => ({ buf: new Map(), run: 0, bits: 0, k: 0, heard: 0, fullAt: 0, credit: 0.1, reserve: 1, gapAt: 0, idle: 0, ep: 0, at: 0, alive: false, veh: -1, mean: 0.1, v: [0, 0, 0, 0], drawn: null });

    // Set down somewhere else by the match (back to life, into a machine, out of one): p.ep goes up. What the guest
    // pressed before it knew of that is not meant for the new place; commands say which ep they are for.
    // (/tp counts it up by itself, see src/tp.js.)
    function noteSeat(p, r) {
      const moved = p.alive && (!r.alive || p.veh !== r.veh), hop = p.alive && (p.ep | 0) !== r.at;
      r.alive = p.alive; r.veh = p.veh;
      if (moved) p.ep = (p.ep | 0) + 1;
      r.at = p.ep | 0;
      return moved || hop;
    }
    // Throws away the commands that fail keep(c). Of the buttons only what was down all along stays down.
    function dropCommands(r, keep) {
      for (const c of Array.from(r.buf.values()).sort((a, b) => a.s - b.s)) {
        if (keep && keep(c)) continue;
        r.buf.delete(c.s);
        if (c.s > r.run) r.run = c.s;
        r.bits &= c.b;
      }
      r.gapAt = 0;
    }
    function nextCommand(r) {
      const c = r.buf.get(r.run + 1);
      if (c || !r.buf.size) { r.gapAt = 0; return c || null; }
      const now = performance.now();
      if (!r.gapAt) r.gapAt = now;
      if (now - r.gapAt < GAP) return null;
      r.gapAt = 0;
      r.run = Math.min(...r.buf.keys()) - 1;
      return r.buf.get(r.run + 1);
    }

    // One host step of a guest's fighter (game.drive): every command that has come in, each with its own length.
    // False: not a guest's seat, the ordinary step will do.
    function hostDrive(p, dt) {
      const r = remote.by[p.id];
      if (!r) return false;
      const inp = p.input;
      r.credit = Math.min(CREDIT, r.credit + dt);
      r.reserve = Math.min(RESERVE, r.reserve + dt * REFILL);
      noteSeat(p, r);
      inp.hullDrive = false;
      if (p.alive && r.ep !== p.ep) {
        dropCommands(r, (c) => c.e === p.ep);
        if (r.buf.size) { r.ep = p.ep; r.run = Math.max(r.run, r.buf.values().next().value.f - 1); }
      }
      if (!p.alive || r.ep !== p.ep) {
        // Dead, or put somewhere the guest does not know of yet: time goes on for the fighter, nothing new is pressed.
        if (!p.alive) dropCommands(r);
        if (performance.now() - r.heard > 300) r.bits = 0;
        inp.mx = inp.my = 0;
        RH.unpackButtons(r.bits, inp);
        game.stepPlayer(p, dt);
        noteSeat(p, r);
        r.idle = 0; r.drawn = null; p.sm = null;
        return true;
      }
      const x = p.x, y = p.y, walk = p.walk, stride = p.stride;
      let spent = 0, taps = 0, moved = false;
      // Whoever reads p.input between commands (the machines) sees what the newest one held.
      RH.unpackButtons(r.bits, inp);
      while (spent < CATCH_UP) {
        const c = nextCommand(r);
        if (!c) break;
        const own = Math.min(r.credit, c.dt), more = c.dt - own;
        if (more > r.reserve) break;
        r.credit -= own; r.reserve -= more;
        spent += c.dt;
        r.buf.delete(c.s); r.run = c.s;
        taps |= c.b & ~r.bits;
        r.bits = c.b;
        inp.aim = c.a; inp.pitch = c.p; inp.mx = c.mx; inp.my = c.my;
        inp.la = c.la; inp.lp = c.lp; inp.guest = true;
        RH.unpackButtons(c.b, inp);
        p.assist = inp.thumb ? 2 : 1;
        // How late that guest saw the other fighters just then: its shots are judged there.
        p.lag = c.v >= 0 ? RH.clamp(game.time - c.v, 0, 0.45) : 0;
        game.stepPlayer(p, c.dt);
        if (game.over || !p.alive || noteSeat(p, r)) { moved = true; break; }
      }
      if (spent > 0) r.idle = 0;
      else if ((r.idle += dt) > HOLD) {
        // Nothing from the guest: gravity, water and clocks go on. This time comes off what it may catch up.
        quietInput(inp);
        r.bits = 0;
        r.credit = Math.max(0, r.credit - dt);
        spent = dt;
        game.stepPlayer(p, dt);
        moved = !p.alive || noteSeat(p, r);
      }
      if (moved || p.veh >= 0) {
        r.drawn = null; p.sm = null;
      } else even(p, r, dt, spent, x, y, walk, stride);
      // The machines look at the buttons once a step. A press that came and went, or let go and came again, among
      // these commands must still be one press to them; the next step they see the button as it is.
      if (taps && !moved) {
        RH.unpackButtons(r.bits | taps, inp);
        if (p.veh >= 0) RH.NET_BUTTONS.forEach((k, i) => { if (taps & (1 << i) && VEH_HELD[k]) p[VEH_HELD[k]] = false; });
      }
      // More than it may ever catch up (the line or this page stood still for long): left waiting, everything that guest
      // does from now on would come that much too late. The oldest goes, and it is up to date again.
      if (r.buf.size > 6) {
        const may = r.credit + r.reserve;
        let owed = 0;
        for (const c of r.buf.values()) owed += c.dt;
        if (owed > may + 0.1) {
          let over = owed - may, upto = 0;
          for (const c of Array.from(r.buf.values()).sort((a, b) => a.s - b.s)) { if (over <= 0) break; over -= c.dt; upto = c.s; }
          dropCommands(r, (c) => c.s > upto);
        }
      }
      return true;
    }

    // Commands arrive in bunches, so the fighter itself moves in hops, always right on average. p.sm is what evens
    // that out for everyone else (the host's screen, the other guests, lag compensation): how far along its way the
    // fighter would be if the commands had come in one steady stream. [x, y, z, walk, stride].
    function even(p, r, dt, spent, x, y, walk, stride) {
      r.mean += (r.credit - r.mean) * (1 - Math.exp(-dt * 3));
      const v = r.v;
      if (spent > 0) {
        const dx = p.x - x, dy = p.y - y;
        let ds = p.stride - stride;
        if (ds < -0.5) ds += 1; else if (ds > 0.5) ds -= 1;
        if (Math.abs(dx) + Math.abs(dy) > 40 + 2000 * spent) { r.drawn = null; v[0] = v[1] = v[2] = v[3] = 0; } else { v[0] = dx / spent; v[1] = dy / spent; v[2] = (p.walk - walk) / spent; v[3] = ds / spent; }
      } else if (r.idle > 0.06) v[0] = v[1] = v[2] = v[3] = 0;
      const owed = RH.clamp(r.credit - r.mean, -0.04, 0.04), k = Math.exp(-dt * 15);
      const s = [v[0] * owed, v[1] * owed, p.ground ? 0 : RH.clamp(p.vz * owed, -3, 6), v[2] * owed, v[3] * owed];
      if (r.drawn) {
        // Whatever step is left (it turned, it stopped) is worked in over a few frames.
        const ex = r.drawn[0] + v[0] * dt - p.x - s[0], ey = r.drawn[1] + v[1] * dt - p.y - s[1];
        if (Math.abs(ex) + Math.abs(ey) < 30) { s[0] += ex * k; s[1] += ey * k; }
      }
      r.drawn = [p.x + s[0], p.y + s[1]];
      p.sm = s;
    }

    // ---- guest: the clock ----
    // Each snapshot says what time it was at the host. The quickest ones to arrive set the clock; how much later the
    // others come, and how far apart they are, sets how far behind it the other fighters are drawn.
    function noteTime(s) {
      const at = performance.now() / 1000, last = guest.snaps[guest.snaps.length - 1];
      if (last) { const g = Math.min(0.2, s.time - last.time) - guest.gap; guest.gap += g * (g > 0 ? 0.2 : 0.03); }
      if (s.over) return;
      const off = s.time - at;
      if (guest.off === null || Math.abs(off - guest.off) > 0.5) { guest.off = off; guest.late = 0.01; guest.heard = 0; return; }
      const d = off - guest.off;
      guest.off += d * (++guest.heard < 10 ? 0.3 : d > 0 ? 0.15 : 0.03);
      const late = Math.max(0, guest.off - off);
      guest.late += (late - guest.late) * (late > guest.late ? 0.4 : 0.01);
    }
    // Moves the clock on by the time that has passed, a touch faster or slower to stay with the host's. Returns by how much.
    function runClock(now, elapsed) {
      if (guest.off === null) return 0;
      const want = Math.max(0, guest.off + now / 1000), was = guest.clock;
      if (was === null || Math.abs(want - was) > 0.3) guest.clock = want;
      else guest.clock = was + elapsed + RH.clamp(want - was - elapsed, -0.1 * elapsed, 0.1 * elapsed);
      const d = RH.clamp(guest.gap + guest.late + 0.012, 0.06, 0.2) - guest.delay;
      guest.delay += RH.clamp(d, -0.03 * elapsed, 0.1 * elapsed);
      const from = game.time;
      if (!game.over) game.time = guest.clock;
      return was === null || Math.abs(game.time - from) > 0.3 ? 0 : game.time - from;
    }

    // ---- guest: the turntable ----
    const half = (a) => a - Math.PI * Math.round(a / Math.PI); // the table is the same both ways round
    // Drawn where the host will have it when it runs the commands made now, so what is under your feet, and in the
    // way, is what counts. Standing on it, you turn with it.
    function showTable() {
      if (!arena.turntable || !game.ttNet) return;
      const t = game.tableAt(game.ttNet, game.time + (game.over ? 0 : guest.lead || 0), guest.table), tt = game.turntable, p = game.players[mySeat];
      const from = guest.tableA, da = from === null ? 0 : half(t.angle - from);
      guest.tableA = t.angle;
      if (da && Math.abs(da) < 0.3 && !game.over && game.rideTable({ x: p.x, y: p.y, alive: p.alive }, from, da)) p.input.aim = RH.wrapAngle(p.input.aim + da);
      if (tt.angle !== t.angle) game.deck = RH.deckObstacles(game.arena, t.angle);
      tt.angle = t.angle; tt.from = t.from; tt.to = t.to; tt.state = t.state; tt.t = t.t; tt.turns = t.turns;
    }
    const tableTmp = {};
    // The host turns the table, and who stands on it, before it runs a command that ends at host time t.
    function rideTo(p, t, dt) {
      if (!arena.turntable || !game.ttNet) return;
      const a = game.tableAt(game.ttNet, t - dt, tableTmp).angle, b = game.tableAt(game.ttNet, t, tableTmp).angle;
      if (a !== b) game.rideTable(p, a, half(b - a));
    }

    // ---- guest: its own fighter ----
    const useCommand = (inp, c) => { inp.aim = c.a; inp.pitch = c.p; inp.mx = c.mx; inp.my = c.my; RH.unpackButtons(c.b, inp); };

    function guestStep(dt) {
      const p = game.players[mySeat], inp = p.input;
      if (screen === 'play') humanInput(mySeat, dt); else { quietInput(inp); mouse.presses = 0; }
      const c = RH.netCommand(++guest.seq, dt, inp, guest.seen);
      guest.hist.push(c);
      if (guest.hist.length > 400) guest.hist.shift();
      // The step uses the rounded numbers that go to the host; the eyes keep the fine ones.
      const aim = inp.aim, pitch = inp.pitch;
      useCommand(inp, c);
      guest.pt += c.dt;
      rideTo(p, guest.pt, c.dt);
      for (const e of game.predictMove(p, c.dt, guest.pt, guest.near)) if (OWN.has(e.type)) guest.events.push(e);
      if (p.alive && p.veh >= 0 && !game.over && game.vehPredict) {
        game.vehPredict(p, c.dt, c.s);
        game.events.length = 0; game.noises.length = 0;
      }
      if (inp.aim === c.a) inp.aim = aim;
      if (inp.pitch === c.p) inp.pitch = pitch;
    }

    // Commands go out about 60 times a second. Each message brings the new ones and those of the four before it
    // again, every third one all that the host has not confirmed (as many as fit a network packet): a lost message
    // costs nothing. If the line is full nothing goes out; the next message has it all.
    const PACKET = 19;
    function guestSend(elapsed) {
      guest.sendT += elapsed;
      if (guest.sendT < 1 / 60 - 0.001) return;
      guest.sendT = Math.min(guest.sendT - 1 / 60, 1 / 60);
      // (No link: on the way back to the menu.)
      if (!link || link.behind()) return;
      const h = guest.hist, sent = guest.marks.length ? guest.marks[guest.marks.length - 1] : guest.first - 1;
      let from = ++guest.packets % 3 === 0 ? 1 : guest.marks.length ? guest.marks[0] + 1 : 1;
      // Never less than what has not gone out yet, within reason.
      from = Math.max(from, Math.min(sent + 1, guest.seq - PACKET + 1), guest.seq - 99);
      if (sent + 1 > guest.seq - PACKET + 1) from = Math.max(from, guest.seq - PACKET + 1);
      const put = (list) => link.send({ t: 'in', g: guest.match, e: guest.ep, f: guest.first, k: guest.snapN, s: list.length ? list[0].s : 0, c: RH.packCommands(list) });
      put(h.slice(Math.max(0, h.length - (guest.seq - from + 1))));
      guest.marks.push(guest.seq);
      if (guest.marks.length > 5) guest.marks.shift();
      // More unconfirmed than the round trip accounts for: the line was dead for a while. All of it goes once more, in
      // parts, so the host can still run what it missed.
      if (guest.packets % 3 === 0 && guest.lead !== null) {
        let owed = 0;
        for (const c of h) owed += c.dt;
        if (owed > guest.lead + 0.1) for (let i = 0, n = Math.min(h.length - PACKET, PACKET * 14); i < n; i += PACKET) put(h.slice(i, Math.min(i + PACKET, n)));
      }
    }

    // Takes the host's newest word, then replays the commands it has not run yet.
    function reconcile(s) {
      const p = game.players[mySeat], inp = p.input;
      const bx = p.x, by = p.y, bz = p.z;
      const reloads = game.players.map((f) => f.reload);
      RH.netApply(game, s);
      if (game.netKeep) game.netKeep(s.time);
      showTable();
      // (After the table: it turns the eyes of whoever stands on it.)
      const live = Object.assign({}, inp);
      game.predictFrom(p);
      // Stand-ins for the others where the host last had them, to bump into while replaying.
      for (const f of game.players) {
        if (f === p) continue;
        guest.near[f.id] = Object.assign(guest.near[f.id] || {}, { x: f.x, y: f.y, z: f.z, vx: f.vx, vy: f.vy, vz: f.vz, low: f.low, stance: f.stance, alive: f.alive, veh: f.veh, flyT: f.flyT, goo: f.goo, id: f.id, invuln: 1, age: 0 });
      }
      const ack = Array.isArray(s.ack) ? s.ack[mySeat] | 0 : 0, h = guest.hist;
      let n = 0;
      while (n < h.length && h[n].s <= ack) n++;
      h.splice(0, n);
      guest.pt = s.time;
      if ((p.ep | 0) !== guest.ep) {
        // The host has put this fighter somewhere: take the place and the facing as they are. What was pressed up
        // to now does not count there (the host skips it too).
        guest.ep = p.ep | 0;
        guest.first = guest.seq + 1;
        h.length = 0; guest.marks.length = 0;
        guest.err = [0, 0, 0];
        if (p.alive) { live.aim = p.aim; live.pitch = p.pitch; }
        if (game.vehReconcile) game.vehReconcile(p, ack);
      } else if (!p.alive || p.veh >= 0) {
        guest.err = [0, 0, 0];
        for (const c of h) guest.pt += c.dt;
        // (humanInput goes by it to tell one click from the next.)
        if (h.length && p.alive) p.fireHeld = !!(h[h.length - 1].b & 1);
        if (game.vehReconcile) game.vehReconcile(p, ack);
      } else {
        for (const c of h) {
          useCommand(inp, c);
          guest.pt += c.dt;
          rideTo(p, guest.pt, c.dt);
          game.predictMove(p, c.dt, guest.pt, guest.near);
        }
        const e = guest.err;
        e[0] += bx - p.x; e[1] += by - p.y; e[2] += bz - p.z;
        if (Math.abs(e[0]) + Math.abs(e[1]) + Math.abs(e[2]) > 160) guest.err = [0, 0, 0];
      }
      const lead = guest.pt - game.time;
      guest.lead = guest.lead === null || Math.abs(lead - guest.lead) > 0.3 ? lead : guest.lead + (lead - guest.lead) * 0.08;
      Object.assign(inp, live);
      if (p.alive) { p.aim = inp.aim; p.pitch = p.veh >= 0 ? RH.clamp(inp.pitch, -1.5, 1.5) : RH.pitchLimit(p, inp.pitch); }
      // The clocks and gauges as they stand at this moment, not when the snapshot was made.
      const late = RH.clamp(game.time - s.time, -0.1, 0.35);
      for (const f of game.players) {
        game.settle(f, late, f === p);
        // A reload that seems to jump back a hair would look like a new one.
        const was = reloads[f.id];
        if (was > 0 && f.reload > was && f.reload - was < 0.1) f.reload = was;
        // A shot first heard of now: its flash and kick last a few hundredths of a second, and on a line that
        // jitters the clock can be past them already. It counts as fired one snapshot ago at most.
        const shot = guest.fired[f.id] || (guest.fired[f.id] = { sent: null, at: 0 });
        if (shot.sent !== f.shotAt) {
          shot.sent = f.shotAt;
          shot.at = game.time - f.shotAt < 0.4 ? Math.max(f.shotAt, game.time - 0.034) : f.shotAt;
        }
        f.shotAt = shot.at;
      }
    }

    // ---- guest: the other fighters ----
    // A little past the newest snapshot they are carried on the way they were going, then they wait.
    const REACH = 0.1;
    const spot = {};
    // Where fighter id is at host time t, into spot. False: nothing known.
    function poseAt(id, t) {
      const list = guest.snaps, n = list.length;
      if (!n) return false;
      let i = n - 1;
      while (i > 0 && list[i].time > t) i--;
      if (i === n - 1 && n > 1) i--;
      const a = list[i], b = list[Math.min(i + 1, n - 1)], A = a.o[id], B = b.o[id];
      if (!A || !B) return false;
      const gap = b.time - a.time, k = gap > 0 ? Math.max(0, (t - a.time) / gap) : 1, k1 = Math.min(1, k);
      // Not one unbroken way from the one to the other (dead, just back, in or out of a machine, thrown clear): no in-between.
      const whole = A.alive && B.alive && (A.veh >= 0) === (B.veh >= 0) && A.ep === B.ep && !A.inv === !B.inv && RH.hypot(B.x - A.x, B.y - A.y) <= Math.max(200, 1500 * gap);
      if (!whole) {
        const from = A.alive && B.alive && k < 1 ? A : B;
        for (const key of INTERP) spot[key] = from[key];
        spot.aim = from.aim; spot.pitch = from.pitch; spot.stride = from.stride;
        return true;
      }
      for (const key of INTERP) spot[key] = A[key] + (B[key] - A[key]) * (key === 'low' || key[0] === 'v' ? k1 : k);
      // Carried on in a fall, not through the floor.
      if (k > 1 && !arena.plumb) spot.z = Math.max(spot.z, Math.min(0, A.z, B.z));
      spot.aim = RH.wrapAngle(A.aim + RH.wrapAngle(B.aim - A.aim) * k1);
      spot.pitch = A.pitch + (B.pitch - A.pitch) * k1;
      let ds = B.stride - A.stride;
      if (ds < -0.5) ds += 1; else if (ds > 0.5) ds -= 1;
      spot.stride = (((A.stride + ds * k) % 1) + 1) % 1;
      return true;
    }
    function interpolate(dt) {
      const list = guest.snaps;
      if (list.length < 2 || guest.clock === null) { guest.view = null; return; }
      const newest = list[list.length - 1].time, before = guest.view;
      // The host's clock at the moment drawn: sent with every command so the host can rewind to it.
      const at = guest.view = Math.min(guest.clock - guest.delay, game.over ? newest : newest + REACH);
      // Last frame they were carried past the newest snapshot, and now it is known how they really went: ease onto that.
      const known = before !== null && guest.past > 0 && newest > guest.past;
      guest.past = at > newest ? newest : 0;
      const k = Math.exp(-dt * 12);
      for (const f of game.players) {
        if (f.id === mySeat) continue;
        const e = guest.ease[f.id] || (guest.ease[f.id] = [0, 0, 0]), d = guest.drawn[f.id];
        if (known && d && poseAt(f.id, before)) {
          e[0] += d[0] - spot.x; e[1] += d[1] - spot.y; e[2] += d[2] - spot.z;
          if (Math.abs(e[0]) + Math.abs(e[1]) + Math.abs(e[2]) > 100) e[0] = e[1] = e[2] = 0;
        }
        if (!poseAt(f.id, at)) continue;
        guest.drawn[f.id] = [spot.x, spot.y, spot.z];
        f.aim = spot.aim; f.pitch = spot.pitch;
        // Inside a machine they are where the machine is (src/networld.js).
        if (f.veh >= 0 && game.netPose && game.seated && game.seated(f)) { e[0] = e[1] = e[2] = 0; continue; }
        e[0] *= k; e[1] *= k; e[2] *= k;
        for (const key of INTERP) f[key] = spot[key];
        f.stride = spot.stride;
        f.x += e[0]; f.y += e[1]; f.z += e[2];
      }
    }

    // One frame of the guest's match, up to drawing it.
    function guestFrame(now, elapsed) {
      const dt = runClock(now, elapsed), s = guest.latest;
      guest.latest = null;
      if (s) reconcile(s);
      else {
        showTable();
        if (!game.over) { game.flyShots(dt); for (const f of game.players) game.settle(f, dt, f.id === mySeat); }
      }
      if (game.tideLoot) game.tideLoot();
      if (game.plumb) game.gravSync();
      if (game.spiritAdvance) game.spiritAdvance(dt);
      if (!game.netPose) {
        if (game.vehAdvance) game.vehAdvance(dt);
        if (game.petAdvance) game.petAdvance(dt);
        if (game.leaderAdvance) game.leaderAdvance(dt);
      }
      interpolate(elapsed);
      // A slow page must not make a slow runner: at the host time goes on, so more of a long frame counts than offline.
      const run = Math.min(0.15, elapsed);
      if (run > 0) {
        const steps = Math.max(1, Math.ceil(run / STEP - 0.05));
        for (let i = 0; i < steps; i++) guestStep(run / steps);
        tapped.clear();
        touch.endStep();
        mouse.tapped = false;
      }
      guestSend(elapsed);
    }

    // m: a message from the other side; seat: on the host, which guest sent it.
    function onMessage(m, seat) {
      if (link && link.role === 'host') {
        const r = remote.by[seat];
        if (m.t === 'in') {
          // Of this match only: one from before the rematch can still be on its way.
          if (!r || m.g !== matchNo) return;
          r.heard = performance.now();
          // The newest snapshot this guest holds (0: none yet).
          if (typeof m.k === 'number' && m.k > r.k) r.k = m.k;
          if (game.over) return;
          for (const c of RH.unpackCommands(m.s, m.c)) if (c.s > r.run && !r.buf.has(c.s)) { c.e = m.e | 0; c.f = m.f | 0; r.buf.set(c.s, c); }
        }
        else if (m.t === 'rematch' && mode === 'host' && game.over) startHosted();
        else if (m.t === 'hello') guestHello(seat, cleanName(m.name), m.v);
        else if (m.t === 'skin') { const g = link.guests.find((q) => q.seat === seat); if (g && !g.skin) g.skin = RH.skins.sanitize(m.skin); }
      } else {
        if ((m.t === 'start' || m.t === 'room') && m.v !== RH.NET_VERSION) link.close(RH.NET_OTHER_VERSION);
        else if (m.t === 'load') {
          // The host is building another map: build it here at the same time.
          link.grace = performance.now() + GRACE;
          setMap(m.map, true, () => { if (!online()) newGame('attract'); });
        } else if (m.t === 'start') {
          // The host builds its match in the same moment, and may be silent for a while.
          const l = link;
          link.grace = performance.now() + GRACE;
          sound.wake();
          setMap(m.map, true, () => {
            // The host left while the map was being built.
            if (link !== l) { newGame('attract'); return; }
            room = null;
            newGame('guest', { names: (Array.isArray(m.names) ? m.names : []).map(cleanName), seat: m.seat | 0, match: m.g, chars: Array.isArray(m.chars) ? m.chars.slice(0, 4) : null, skins: Array.isArray(m.skins) ? m.skins.slice(0, 4) : null, rules: readRules(m.rules) });
            // What the host dealt this match, to have those guns ready before it begins.
            guest.guns = Array.isArray(m.guns) ? m.guns.filter((t) => typeof t === 'string').slice(0, 30) : null;
            show('play');
            lock();
          });
        } else if ((m.t === 'st' || m.t === 'sd') && mode === 'guest') guestSnapshot(m);
        else if (m.t === 'ev' && mode === 'guest') {
          for (const e of m.e) if (!(e.id === mySeat && OWN.has(e.type))) guest.events.push(e);
          if (guest.events.length > 600) guest.events.splice(0, guest.events.length - 600);
        } else if (m.t === 'room' && !online()) {
          // The host's room, before the match starts: who is in it, the map and the rules.
          room = {
            host: false, you: m.you | 0, map: layouts[m.map] ? m.map : 'roundhouse', rules: readRules(m.rules), people: (Array.isArray(m.names) ? m.names : []).slice(0, 4).map(cleanName),
            bots: RH.clamp(m.bots | 0, 0, 3), code: link.code || '', goAt: m.in > 0 ? performance.now() + Math.min(m.in, GO_MS) : 0,
          };
          netMsg('');
          renderRoom();
        } else if (m.t === 'left' && mode === 'guest' && game.players[m.seat | 0]) {
          // A player left and a bot has their seat.
          names[m.seat | 0] = cleanName(m.name);
          shown = '';
        }
      }
    }

    // ms after a start in which the other end may be silent: a slow page can take half a minute to build a big map. (Who
    // closes the page or loses the line in the meantime is noticed all the same: the browser reports it.)
    const GRACE = 60000;

    // Host: one snapshot for every guest, each sent as the change from the newest one that guest has.
    function hostSnapshot() {
      const n = ++snapNo, now = performance.now();
      for (const p of game.players) if (remote.by[p.id]) noteSeat(p, remote.by[p.id]);
      // Exactly what arrives at the other end (numbers rounded, Infinity as null): diffs are taken on this.
      const s = RH.netPlain(RH.netSnapshot(game, game.players.map((p) => (remote.by[p.id] ? remote.by[p.id].run : 0))));
      snapHist[n % SNAP_KEEP] = { n, s };
      for (const g of link.guests) {
        // Its line is still full of earlier ones: this one would only come later still. The next will do.
        if (!g.open || link.behind(g.seat)) continue;
        const r = remote.by[g.seat], k = r ? r.k : 0, base = k > 0 && n - k < SNAP_KEEP ? snapHist[k % SNAP_KEEP] : null;
        if (base && base.n === k) link.send({ t: 'sd', g: matchNo, n, b: k, d: RH.netDiff(base.s, s) || 0 }, false, g.seat);
        else {
          // Whole ones are ten times the size. They go out until one is confirmed, not so many that they are in each
          // other's way, and few while the guest is still building its map and cannot use them.
          if (r) { if (now - r.fullAt < (r.heard ? 60 : 250)) continue; r.fullAt = now; }
          link.send(Object.assign({ g: matchNo, n }, s), false, g.seat);
        }
      }
    }

    // Guest: a snapshot in, whole ('st') or as a change ('sd') from one it already holds.
    function guestSnapshot(m) {
      // From another match (the one before, or one this page is still setting up).
      if (m.g !== guest.match || typeof m.n !== 'number') return;
      // The fast channel can deliver out of order: one older than what is already in is stale.
      const n = m.n;
      if (n <= guest.snapN) return;
      let s;
      if (m.t === 'sd') {
        const base = guest.ring[m.b % SNAP_KEEP];
        // Its base is gone (it can only be very old): the next one, on a newer base, will do.
        if (!base || base.n !== m.b) return;
        s = RH.netPatch(base.s, m.d);
      } else { s = m; delete s.n; delete s.g; }
      // Kept exactly as the host has it: taking it in (netApply) copies, it never writes to it.
      guest.ring[n % SNAP_KEEP] = { n, s };
      guest.snapN = n;
      guest.latest = s;
      noteTime(s);
      // Every other fighter's pose, kept for drawing them a little in the past.
      guest.snaps.push({ time: s.time, o: RH.netPoses(s, mySeat) });
      if (guest.snaps.length > 40) guest.snaps.shift();
    }

    // ---- host: the room and the match ----
    // hostSeats[seat] = { name, human }: who sits where in the match (seat 0 is the host).
    let hostSeats = null;

    // A guest has both channels up (they are named by their hello).
    function guestJoined(seat, g) {
      if (!link || link.role !== 'host' || hostSeats) return;
      roomChanged();
    }
    function guestHello(seat, name, v) {
      if (!link || link.role !== 'host') return;
      const g = link.guests.find((q) => q.seat === seat);
      if (!g) return;
      // Another version of the page plays by other rules (pages from before 4 do not say which, and only know 'full').
      if (v !== RH.NET_VERSION) { link.turnAway(g, { t: v === undefined ? 'full' : 'ver' }); return; }
      g.name = name || 'Guest';
      if (hostSeats && mode === 'host' && game && game.players[seat]) { hostSeats[seat].name = g.name; names[seat] = g.name; shown = ''; }
      else roomChanged();
    }
    // Tells everyone in the room who is there and what will be played. A full room starts by itself after a few
    // seconds; whatever changes in the meantime starts the count again. With only bots in it the host says when.
    const GO_MS = 8000;
    function roomChanged() {
      if (!link || link.role !== 'host' || hostSeats || !room) return;
      const here = link.guests.filter((g) => g.open).sort((a, b) => a.seat - b.seat);
      room.people = [myName].concat(here.map((g) => g.name || 'Guest'));
      // Never fewer seats than people, never more bots than there are seats left over.
      if (seats < room.people.length) seats = room.people.length;
      room.bots = roomBots = RH.clamp(roomBots, 0, seats - room.people.length);
      link.max = seats - roomBots;
      room.rules = ownRules();
      room.goAt = here.length && here.every((g) => g.name) && room.people.length + roomBots >= seats ? performance.now() + GO_MS : 0;
      here.forEach((g, i) => link.send({ t: 'room', v: RH.NET_VERSION, names: room.people, you: i + 1, bots: roomBots, map: room.map, rules: room.rules, in: room.goAt ? GO_MS : 0 }, true, g.seat));
      renderRoom();
      publish();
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
        game.players[seat].sm = null;
        names[seat] = s.name;
        shown = '';
        if (!game.over) { bots[seat] = new RH.Bot(game, nav, seat, difficulty, seed + 20 + seat); const p = game.players[seat]; p.lag = 0; p.assist = 0; quietInput(p.input); }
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
        // Still half way in: too late, and its seat number is about to be given out again.
        for (const g of link.guests.slice()) if (!g.open) link.turnAway(g, { t: 'full' });
        here.forEach((g, i) => { g.seat = i + 1; });
        hostSeats = [{ name: myName, human: true, skin: RH.skins.wire(0) }].concat(here.map((g) => ({ name: g.name || 'Guest', human: true, skin: g.skin || null })));
        startRules = ownRules();
        // The bots the host seated take the seats after the people.
        for (const n of botNames(hostSeats.length, Math.min(roomBots, 4 - hostSeats.length))) hostSeats.push({ name: n, human: false, picked: true, skin: RH.skins.wire(hostSeats.length) });
        startMap = room ? room.map : mapName;
        endRoom();
      }
      // As in play: these need the click itself, and the work below can outlast it.
      lock();
      wide();
      if (startMap === mapName) { launch(); return; }
      // Another map than the one in place: everybody builds it at the same time.
      const l = link;
      for (const g of link.guests) g.grace = performance.now() + GRACE;
      link.send({ t: 'load', map: startMap }, true);
      store.set('map', startMap);
      setMap(startMap, true, () => {
        // Everyone left while it was being built.
        if (link !== l || !hostSeats) { newGame('attract'); return; }
        launch();
      });
    }
    let startMap = '', startRules = null;
    function launch() {
      const bot = hostSeats.map((s) => !s.human);
      matchNo++;
      const skins = hostSeats.map((s) => s.skin || null);
      newGame('host', { names: hostSeats.map((s) => s.name), bot, skins, rules: startRules });
      for (const g of link.guests) {
        if (!g.open) continue;
        g.grace = performance.now() + GRACE;
        link.send({ t: 'start', v: RH.NET_VERSION, g: matchNo, map: mapName, names: hostSeats.map((s) => s.name), seat: g.seat, chars: game.chars, skins, rules: startRules, guns: game.rotation.arsenal }, true, g.seat);
      }
      show('play');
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
    const moved = [];
    function drawAt(p, x, y, z, walk, stride) {
      moved.push([p, p.x, p.y, p.z, p.walk, p.stride]);
      p.x += x; p.y += y; p.z += z; p.walk += walk; p.stride = (p.stride + stride + 1) % 1;
    }
    // A hidden tab gets no frames, but an online match must keep going: a worker's clock
    // keeps ticking there (without drawing).
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' })));
      w.onmessage = () => { if (online() && performance.now() - drawnAt > 120) tick(performance.now(), false); };
    } catch (e) { /* no workers: the host simply holds while hidden */ }

    // Something in one step of the match went wrong. Told once; the match goes on with the next step, and online the
    // others keep hearing from it: stopping here would leave everybody standing still for good.
    const slips = new Set();
    function slip(e) {
      const key = String((e && e.stack) || e).split('\n').slice(0, 2).join(' ');
      if (slips.has(key) || slips.size > 50) return;
      slips.add(key);
      console.error(e);
    }

    function tick(now, draw) {
      frameNo++;
      // Sim time follows real time exactly, cut into steps no longer than STEP; a long stall
      // (tab switch, debugger) is capped so the match never lurches forward.
      // (A frame's own time can lie before that of the worker's last tick: that stretch is not counted twice.)
      const elapsed = Math.max(0, (now - last) / 1000), real = Math.min(0.05, elapsed);
      last = Math.max(last, now);
      // A phone held upright shows the turn-it-sideways card; a solo match waits behind it.
      const running = (screen !== 'pause' && !(screen === 'play' && sideways())) || online();
      const events = [];
      if (mode === 'guest') {
        try { guestFrame(now, Math.min(1, elapsed)); } catch (e) { slip(e); }
        events.push(...guest.events);
        guest.events.length = 0;
      } else if (running && real > 0) {
        // Hosting, the match belongs to everyone: a host whose picture stutters still plays it at full speed
        // (else a few heavy frames there are slow motion for all of them).
        const run = mode === 'host' ? Math.min(0.15, elapsed) : real;
        const steps = Math.max(1, Math.ceil(run / STEP - 0.05));
        const dt = run / steps;
        // The part of a stall the match does not make up for has gone by at the guests: they may still use it.
        if (elapsed > run) for (const id in remote.by) remote.by[id].credit = Math.min(CREDIT, remote.by[id].credit + elapsed - run);
        for (let i = 0; i < steps && !game.over; i++) {
          if (screen === 'play') humanInput(0, dt);
          else if (mode === 'host') quietInput(game.players[0].input);
          if (screen !== 'play') mouse.presses = 0; // menu clicks are not pulls of the trigger
          try {
            if (!botsHeld) for (const b of bots) if (b) b.update(dt);
            game.step(dt);
          } catch (e) { slip(e); }
          tapped.clear();
          touch.endStep();
          mouse.tapped = false;
          events.push(...game.events);
          game.events.length = 0;
        }
      }
      game.events = events;
      if (mode === 'host' && link) {
        if (events.length) link.send({ t: 'ev', e: events }, true);
        sendT += Math.min(0.15, elapsed);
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

      // Drawn a little beside where the match has them, and put back afterwards: a guest's own fighter while a
      // correction is eased in, on the host the guests' fighters (see even).
      try {
        if (mode === 'guest') {
          if (game.netPose && guest.clock !== null) game.netPose(guest.view === null ? guest.clock - guest.delay : guest.view, real);
          const e = guest.err, k = Math.exp(-real * 12);
          e[0] *= k; e[1] *= k; e[2] *= k;
          drawAt(game.players[mySeat], e[0], e[1], e[2], 0, 0);
        } else if (mode === 'host') for (const p of game.players) if (p.sm) drawAt(p, ...p.sm);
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
      } finally {
        // (Also when something in there went wrong: else the fighters would drift off a little more every frame.)
        for (const q of moved) { const p = q[0]; p.x = q[1]; p.y = q[2]; p.z = q[3]; p.walk = q[4]; p.stride = q[5]; }
        moved.length = 0;
        // (And what happened this frame is over: left lying it would come round again, and go wrong again, every frame.)
        game.events = [];
      }
      if (mode === 'guest') {
        guest.seen = guest.view === null ? -1 : guest.view;
        guest.kick = [game.players[mySeat].punchY, game.players[mySeat].punchP];
      }
      scoreboard();
      waveBar(real);
      game.events = [];

    }

    // ---------- menus ----------
    function toggleSound() {
      sound.on = !sound.on;
      if (sound.on) sound.wake();
      store.set('sound', sound.on ? 'on' : 'off');
      showSound();
    }
    function showSound() {
      const text = sound.on ? 'Sound on' : 'Sound off';
      $('snd').textContent = text;
      $('psnd').querySelector('span').textContent = text;
      $('psnd').classList.toggle('muted', !sound.on);
    }
    function choose(attr, value) {
      for (const b of document.querySelectorAll(`[data-${attr}]`)) b.setAttribute('aria-pressed', String(b.dataset[attr] === value));
    }
    // Switching map swaps the world on the same renderer and restarts whatever is running.
    // quiet: the online guest following the host's pick; it keeps its own saved choice.
    // Building a map holds the page up for a while, so a loading screen for that map goes up
    // first; its animations run off the main thread and keep moving through the build.
    // then(): runs once the new map is in place.
    const MAP_LABEL = { roundhouse: 'Roundhouse', beach: 'Beach house', base: 'Army base', cinema: 'Cinema', plumb: 'Plumb', nimbus: 'Cloudhouse' };
    let loadTurn = 0, loadShown = 0, waiting = null;
    const loadEl = $('load');
    // The bar on the loading screen, put straight to f (no slide back from a full bar).
    const loadBar = (f) => {
      const bar = $('loadbar');
      if (!bar) return;
      bar.style.transition = 'none'; bar.style.transform = `scaleX(${f})`; void bar.offsetWidth; bar.style.transition = '';
    };
    // Runs fn once the map in place has been drawn for the first time (its shaders are built by then).
    const whenDrawn = (fn) => afterPaint(function look() { if (view.fresh) requestAnimationFrame(look); else afterPaint(fn); });
    function setMap(name, quiet, then) {
      if (!layouts[name]) return;
      if (name === mapName) {
        // Already this map, or on its way: run then() once it is in place.
        if (then) { if (waiting) waiting.push(then); else then(); }
        return;
      }
      mapName = name;
      renderSolo();
      if (!quiet) store.set('map', name);
      const turn = ++loadTurn;
      waiting = then ? [then] : [];
      loadEl.dataset.map = name;
      const still = RH.loadShot && RH.loadShot(name);
      $('loadshot').style.backgroundImage = still ? `url(${still})` : '';
      // Restart the drift for every pick.
      $('loadshot').style.animation = 'none'; void $('loadshot').offsetWidth; $('loadshot').style.animation = '';
      $('loadname').textContent = MAP_LABEL[name] || name;
      $('loadline').hidden = true;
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
        const done = waiting; waiting = null;
        for (const fn of done) fn();
        // The first frames of the new map compile its shaders; lift the screen once they are drawn,
        // and leave it up long enough to read.
        $('loadstep').textContent = 'Lighting the lamps';
        $('loadbar').style.transform = 'scaleX(0.9)';
        whenDrawn(() => setTimeout(() => {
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
    // Slider fill: the amber part of the track follows the value.
    const fill = (el) => el.style.setProperty('--v', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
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
      look = RH.clamp(Number(v) || 1, 0.05, 2.5);
      for (const s of lookSliders) if (s !== from) { s.value = look; fill(s); }
      for (const o of lookShown) o.textContent = look.toFixed(2);
    };
    for (const slider of lookSliders) {
      slider.addEventListener('input', () => { setLook(slider.value, slider); store.set('look', String(look)); });
    }
    setLook(look);
    // The amber part of every track follows its value.
    for (const el of document.querySelectorAll('.pick input[type=range]')) { fill(el); el.addEventListener('input', () => fill(el)); }
    // The thumbs' own look speed, and what is left of either with the sights up.
    const thumbEls = Array.from(document.querySelectorAll('.lookthumb')), aimedEl = $('settings').querySelector('.lookads');
    const thumbShown = thumbEls.map((el) => { const o = document.createElement('output'); o.style.cssText = 'flex:none;width:3.2em;text-align:right;font-variant-numeric:tabular-nums'; el.after(o); return o; });
    const setThumb = (v) => {
      lookThumb = RH.clamp(Number(v) || 1, 0.05, 2.5);
      thumbEls.forEach((el, i) => { el.value = lookThumb; fill(el); thumbShown[i].textContent = lookThumb.toFixed(2); });
    };
    for (const el of thumbEls) el.addEventListener('input', () => { setThumb(el.value); store.set('lookthumb', String(lookThumb)); });
    // (Until it is set, it goes with the other one.)
    for (const el of lookSliders) el.addEventListener('input', () => { if (!store.get('lookthumb', '')) setThumb(look); });
    setThumb(lookThumb);
    aimedEl.value = lookAds; fill(aimedEl);
    aimedEl.addEventListener('input', () => { lookAds = +aimedEl.value; store.set('lookads', String(lookAds)); });
    // Volume: the master gain (0.5 is the old fixed level), kept on as the audio context comes up.
    const vols = Array.from(document.querySelectorAll('.vol')), fovEl = $('settings').querySelector('.fovset');
    let volume = RH.clamp(Number(store.get('vol', '80')), 0, 100);
    const applyVol = () => { if (sound.gain) sound.gain.gain.value = 0.5 * (volume / 80); };
    const volShown = vols.map((el) => { const o = document.createElement('output'); o.style.cssText = 'flex:none;width:3.2em;text-align:right;font-variant-numeric:tabular-nums'; el.after(o); return o; });
    const showVol = () => vols.forEach((el, i) => { el.value = volume; fill(el); volShown[i].textContent = volume; });
    for (const el of vols) el.addEventListener('input', () => { volume = +el.value; store.set('vol', String(volume)); applyVol(); showVol(); });
    showVol();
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
    // The number beside the field-of-view and aimed sliders.
    for (const el of [fovEl, aimedEl]) {
      const o = document.createElement('output');
      o.style.cssText = 'flex:none;width:3.2em;text-align:right;font-variant-numeric:tabular-nums';
      el.after(o);
      const show = () => { o.textContent = (el === aimedEl ? (+el.value).toFixed(2) : el.value) + (el === fovEl ? '°' : ''); };
      show(); el.addEventListener('input', show);
    }
    showSound();
    for (const id of ['snd', 'psnd']) $(id).addEventListener('click', toggleSound);

    // Settings and controls: sheets over the start screen, or in place of the pause card.
    function closeSheets() { $('settings').hidden = true; $('controls').hidden = true; $('changelog').hidden = true; $('pause').hidden = screen !== 'pause'; }
    function openSheet(id) {
      closeSheets();
      $('pause').hidden = true;
      $(id).hidden = false;
      const x = $(id).querySelector('[data-close]');
      if (x) x.focus();
    }
    for (const id of ['setbtn', 'psetbtn']) $(id).addEventListener('click', () => openSheet('settings'));
    for (const id of ['ctlbtn', 'pctlbtn']) $(id).addEventListener('click', () => openSheet('controls'));
    // Updates: the version in the corner, and the list behind it. A dot marks a version not yet opened.
    $('version').textContent = RH.VERSION;
    $('loglist').innerHTML = RH.CHANGELOG.map(([v, title, items]) => `<li><b>v${v}</b><span>${title}</span><ul>${items.map((t) => `<li>${t}</li>`).join('')}</ul></li>`).join('');
    $('logsub').innerHTML = `Version <b>${RH.CHANGELOG[0][0]}</b> - Update <b>${RH.CHANGELOG.length}</b>`;
    if (store.get('seen') !== RH.VERSION) $('logbtn').classList.add('new');
    $('logbtn').addEventListener('click', () => { openSheet('changelog'); store.set('seen', RH.VERSION); $('logbtn').classList.remove('new'); });
    const SHEET_BTN = { settings: 'setbtn', controls: 'ctlbtn', changelog: 'logbtn' };
    // Back to where it was opened from.
    function leaveSheet(id) { closeSheets(); $((screen === 'pause' ? 'p' : '') + SHEET_BTN[id]).focus(); }
    for (const id of ['settings', 'controls', 'changelog']) {
      $(id).addEventListener('click', (e) => { if (e.target === $(id) || e.target.closest('[data-close]')) leaveSheet(id); });
    }
    const sheetOpen = () => !$('settings').hidden || !$('controls').hidden || !$('changelog').hidden;
    // Keys on the start screen and in the lobby. True when the key was used here.
    function menuKey(e, typing) {
      if (e.code === 'Escape') {
        if (sheetOpen()) closeSheets();
        else if (screen === 'net') netBack();
        return true;
      }
      if (typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey || screen !== 'menu' || sheetOpen()) return false;
      if (e.code === 'KeyC') { openSheet('controls'); return true; }
      if (e.code === 'KeyS') { openSheet('settings'); return true; }
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        $(document.activeElement === $('one') ? 'online' : 'one').focus();
        e.preventDefault();
        return true;
      }
      // Along the maps; Enter picks the one with the focus.
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        const all = Array.from($('solomaps').children), i = all.indexOf(document.activeElement);
        const from = i < 0 ? all.findIndex((b) => b.getAttribute('aria-pressed') === 'true') : i;
        const to = all[RH.clamp(from + (e.code === 'ArrowRight' ? 1 : -1), 0, all.length - 1)];
        if (!e.defaultPrevented) { to.focus({ preventScroll: true }); mapBar($('solomaps')).show(to, true); }
        e.preventDefault();
        return true;
      }
      return false;
    }
    // Keys on the pause card, besides Esc and P to go on. Esc in a sheet only closes the sheet.
    function pauseKey(e) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return false;
      if (sheetOpen()) {
        if (e.code !== 'Escape') return false;
        leaveSheet($('settings').hidden ? 'controls' : 'settings');
        return true;
      }
      if (e.code === 'KeyC') { openSheet('controls'); return true; }
      if (e.code === 'KeyS') { openSheet('settings'); return true; }
      return false;
    }
    // The skin maker is a page of its own beside this one.
    $('skinbtn').addEventListener('click', () => { location.href = 'skins.html'; });
    // Browsers with no full screen for pages (iPhones) get no button for it.
    if (!document.documentElement.requestFullscreen) $('full').hidden = $('pfull').hidden = true;
    document.addEventListener('fullscreenchange', () => { $('pfull').querySelector('span').textContent = document.fullscreenElement ? 'Windowed' : 'Full screen'; });
    for (const id of ['full', 'pfull']) $(id).addEventListener('click', () => {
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
    $('restart').addEventListener('click', () => play('1p'));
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
    // Two pages: the open rooms (a click joins, a code works too), and the room you are in. The host picks the map
    // and the rules in the room itself; everybody in it sees them change.
    // Every map's picture, once: anything with data-shot shows it.
    {
      const css = document.createElement('style');
      css.textContent = Object.entries(RH.LOAD_SHOTS || {}).map(([m, urls]) => `[data-shot="${m}"]{background-image:url(${urls[0]})}`).join('\n');
      document.head.appendChild(css);
    }
    // The rules of a room: k names it, list(rules) gives its choices as [value, label]. map: only there; when: only then.
    const ONOFF = [['on', 'On'], ['off', 'Off']];
    const RULES = [
      { k: 'bots', solo: true, label: 'Bots', list: () => [['1', '1'], ['2', '2'], ['3', '3']] },
      { k: 'seats', label: 'Players', list: () => [['2', '2'], ['3', '3'], ['4', '4']] },
      { k: 'len', label: 'Kills to win', list: (r) => ['short', 'normal', 'long'].map((v) => [v, String(killsFor(v, r.seats))]) },
      { k: 'guns', label: 'Guns', list: () => [['all', 'All'], ['plain', 'Plain'], ['none', 'Sidearm']] },
      { k: 'skill', label: 'Bot level', when: (q) => q.solo || q.bots > 0, list: () => [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { k: 'hazards', map: 'roundhouse', label: 'Yard traps', icon: 'i-yard', list: () => ONOFF },
      { k: 'leader', map: 'base', label: 'The Leader', icon: 'i-leader', list: () => ONOFF },
      { k: 'tide', map: 'cinema', label: 'Night ferry', icon: 'i-ferry', list: () => ONOFF },
      { k: 'gravity', map: 'plumb', label: 'Gravity', icon: 'i-plumb', list: () => ONOFF },
      { k: 'spirit', map: 'nimbus', label: 'The spirit', icon: 'i-nimbus', list: () => ONOFF },
      // Whichever of those five this map has, as long as it is on. (here: with the map's own rules.)
      { k: 'boss', here: true, label: 'Boss level', when: (q) => q.rules[RH.BOSS.ON[q.map]] === 'on', list: () => [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['extreme', 'Extreme']] },
      { k: 'drums', map: 'beach', label: 'Burning drums', list: () => [['none', 'None'], ['some', 'Some'], ['all', 'All']] },
      { k: 'machines', map: 'base', label: 'Vehicles', list: () => [['all', 'All'], ['ground', 'No jets'], ['none', 'None']] },
    ];
    // Half, the usual, or twice the kills for this many players.
    function killsFor(len, n) { const usual = RH.toWinFor(RH.clamp(Number(n) || 2, 2, 4)); return len === 'short' ? Math.ceil(usual / 2) : len === 'long' ? usual * 2 : usual; }
    // The rules as this page has them set, for a room it hosts or, with n fighters, a match against bots.
    function ownRules(n) {
      const r = { bots: String(botCount), seats: String(n || seats), skill: difficulty };
      for (const k in threats) r[k] = threats[k] ? 'on' : 'off';
      return readRules(Object.assign(r, extra));
    }
    // Rules from the outside (another page, or storage): anything unknown becomes the usual.
    function readRules(from) {
      const r = {}, usual = { bots: '1', seats: '2', len: 'normal', guns: 'all', skill: 'hard', drums: 'some', machines: 'all', boss: 'hard' };
      for (const o of RULES) { const v = from ? String(from[o.k]) : ''; r[o.k] = o.list(r).some((c) => c[0] === v) ? v : usual[o.k] || 'on'; }
      return r;
    }
    function setRule(k, v) {
      if (k === 'bots') { botCount = Number(v); store.set('bots', v); }
      else if (k === 'seats') { seats = Number(v); store.set('seats', v); }
      else if (k === 'skill') { difficulty = v; store.set('difficulty', v); }
      else if (k in threats) { threats[k] = v === 'on'; store.set(k, v); }
      else { extra[k] = v; store.set(k, v); }
      roomChanged();
      renderSolo();
    }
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

    // hosting: the room this browser has open, { code, at }, or null.
    let hosting = null;
    const lobby = RH.Lobby ? new RH.Lobby() : null;
    function publish() {
      if (!lobby) return;
      const n = hosting && room ? room.people.length + room.bots : 1;
      lobby.set(hosting && room && listed ? { name: myName, code: hosting.code, map: room.map, open: n < seats, at: hosting.at, n, max: seats } : { name: myName });
    }
    // Out of the room, whoever's it is: the list of rooms again.
    function endRoom() {
      const was = hosting;
      hosting = null; room = null;
      if (was) publish();
      renderRoom();
    }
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
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };

    const focusKey = () => (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key || '' : '');
    const key = (e, k) => { e.dataset.key = k; return e; };
    // The maps as pictures to pick from.
    const mapThumbs = (now, pick) => Object.keys(MAP_LABEL).map((m) => {
      const b = key(make('button', 'thumb'), 'map:' + m), pic = make('i');
      pic.dataset.shot = m;
      b.append(pic, make('span', '', MAP_LABEL[m]));
      b.setAttribute('aria-pressed', String(m === now));
      b.addEventListener('click', () => { if (m !== now) pick(m); });
      return b;
    });
    // They stand in a row that slides: an arrow at each end, gone when there is nothing further that way. Swiping works too,
    // and so do the arrow keys (they walk along the pictures, Enter picks one).
    const mapBars = new Map();
    function mapBar(row) {
      let bar = mapBars.get(row);
      if (bar) return bar;
      const go = (d) => { const one = row.firstChild ? row.firstChild.offsetWidth + 4 : row.clientWidth; row.scrollTo({ left: row.scrollLeft + d * Math.max(one, row.clientWidth - 2 * one), behavior: 'smooth' }); };
      const arrow = (d) => {
        const b = make('button', 'mapgo ' + (d < 0 ? 'back' : 'on')); b.append(icon('i-chevron')); b.setAttribute('aria-label', d < 0 ? 'Earlier maps' : 'More maps');
        b.addEventListener('click', () => go(d)); row.parentNode.append(b); return b;
      };
      const back = arrow(-1), on = arrow(1);
      bar = { map: '', wide: 0,
        look() {
          const l = row.scrollLeft, end = row.scrollWidth - row.clientWidth;
          for (const [b, gone] of [[back, l < 4], [on, l > end - 4]]) if (b.classList.contains('gone') !== gone) { b.classList.toggle('gone', gone); b.tabIndex = gone ? -1 : 0; }
        },
        // The picked one in sight, without sliding when it is there already.
        show(e, glide) { if (!e || !row.clientWidth) return; const x = e.offsetLeft - row.offsetLeft, l = row.scrollLeft, w = row.clientWidth; const to = x < l ? x : x + e.offsetWidth > l + w ? x + e.offsetWidth - w : l; if (Math.abs(to - l) > 1) row.scrollTo({ left: to, behavior: glide ? 'smooth' : 'instant' }); },
      };
      row.addEventListener('scroll', () => bar.look(), { passive: true });
      row.addEventListener('keydown', (e) => {
        const d = e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0, all = [...row.children], i = all.indexOf(document.activeElement);
        if (!d || i < 0) return;
        const to = all[RH.clamp(i + d, 0, all.length - 1)]; e.preventDefault(); to.focus({ preventScroll: true }); bar.show(to, true);
      });
      // It was hidden, or the window changed: look again.
      new ResizeObserver(() => { if (row.clientWidth !== bar.wide) { bar.wide = row.clientWidth; bar.show(row.querySelector('[aria-pressed="true"]')); } bar.look(); }).observe(row);
      mapBars.set(row, bar);
      return bar;
    }
    function fillMaps(row, now, pick) {
      const bar = mapBar(row), at = row.scrollLeft;
      row.replaceChildren(...(pick ? mapThumbs(now, pick) : []));
      row.scrollLeft = at;
      if (bar.map !== now) { bar.map = now; bar.show(row.querySelector('[aria-pressed="true"]')); }
      bar.look();
    }
    // One rule as a line: its name and its choices (for a guest only the one that holds).
    function ruleRow(o, q) {
      const seg = make('div', 'seg'), name = make('span', '', o.label);
      seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', o.label);
      if (o.icon) name.prepend(icon(o.icon));
      seg.append(name);
      for (const [v, label] of o.list(q.rules)) {
        const on = q.rules[o.k] === v;
        if (!q.host) { if (on) seg.append(make('b', '', label)); continue; }
        const b = key(make('button', '', label), o.k + ':' + v);
        b.setAttribute('aria-pressed', String(on));
        b.disabled = o.k === 'seats' && Number(v) < q.people.length;
        b.addEventListener('click', () => { if (!on) setRule(o.k, v); });
        seg.append(b);
      }
      return seg;
    }
    // The start screen is a room for one: the same map pictures and rules, for a match against bots.
    function renderSolo() {
      const q = { solo: true, host: true, map: mapName, rules: ownRules(1 + botCount) };
      const at = focusKey();
      const rules = RULES.filter((o) => o.k !== 'seats' && (!o.map || o.map === q.map) && (!o.when || o.when(q)));
      fillMaps($('solomaps'), q.map, (m) => setMap(m));
      // (How good the bots are goes with how many.)
      const first = ['bots', 'skill'], place = (o) => (first.indexOf(o.k) + 1 || 9);
      $('solorules').replaceChildren(...rules.filter((o) => !o.map && !o.here).sort((a, b) => place(a) - place(b)).map((o) => ruleRow(o, q)));
      $('solomaprules').replaceChildren(...rules.filter((o) => o.map || o.here).map((o) => ruleRow(o, q)));
      const back = at && document.querySelector(`#menu [data-key="${at}"]`);
      if (back) back.focus({ preventScroll: true });
    }
    renderSolo();

    // The room on screen, the same for the host and the guests; only the host's has anything to press.
    // room: { host, map, rules, people: [names], bots, code, goAt: when it starts by itself (0: it does not) }.
    function renderRoom() {
      const q = room;
      $('browse').hidden = !!q;
      $('roomview').hidden = $('roombar').hidden = !q;
      $('lobbystate').hidden = !!q;
      $('net').classList.toggle('inroom', !!q);
      $('netbacktext').textContent = q ? 'Leave room' : 'Back';
      if (!q) return;
      // Everything is made anew: what had the focus gets it back.
      const at = focusKey();
      $('roomview').classList.toggle('guest', !q.host);
      // The map, and the others to pick from.
      $('hero').dataset.shot = q.map;
      $('roommap').textContent = MAP_LABEL[q.map];
      $('thumbs').parentNode.hidden = !q.host;
      fillMaps($('thumbs'), q.map, q.host ? (m) => { if (room) { room.map = m; roomChanged(); } } : null);
      // The rules: what every map has beside the players, what only this one has under its picture.
      const row = (o) => ruleRow(o, q);
      const rules = RULES.filter((o) => !o.solo && (!o.map || o.map === q.map) && (!o.when || o.when(q)));
      // How many can play stands over the seats.
      const seatRow = row(RULES.find((o) => o.k === 'seats'));
      seatRow.firstChild.remove();
      $('seatpick').replaceChildren(...(q.host ? [seatRow] : []));
      $('rules').replaceChildren(...rules.filter((o) => !o.map && !o.here && o.k !== 'seats').map(row));
      $('maprules').replaceChildren(...rules.filter((o) => o.map || o.here).map(row));
      // The seats: people, then the host's bots, then the open ones.
      const max = Number(q.rules.seats), names = q.people.concat(botNames(q.people.length, q.bots));
      $('roomcrowd').textContent = `${names.length} of ${max}`;
      $('roster').replaceChildren(...Array.from({ length: Math.max(max, names.length) }, (_, i) => {
        const bot = i >= q.people.length && i < names.length, free = i >= names.length;
        const li = make('li', bot ? 'bot' : free ? 'free' : '');
        li.style.setProperty('--c', `var(--p${i + 1})`);
        if (bot) li.append(icon('i-bot'));
        li.append(make('span', 'who', free ? 'Open seat' : names[i]));
        const tag = [i === (q.you || 0) ? 'You' : '', i === 0 ? 'Host' : ''].filter(Boolean).join(' · ');
        if (tag) li.append(make('em', '', tag));
        if (q.host && (bot || free)) {
          const b = key(make('button', 'seatbtn ' + (bot ? 'rm' : 'add'), bot ? 'Remove' : 'Add bot'), bot ? 'rm:' + (i - q.people.length) : 'add:' + (i - names.length));
          b.setAttribute('aria-label', bot ? `Remove ${names[i]}` : 'Fill this seat with a bot');
          b.addEventListener('click', () => { roomBots += bot ? -1 : 1; roomChanged(); });
          li.append(b);
        }
        return li;
      }));
      $('privacy').hidden = !q.host;
      $('privacy').classList.toggle('shut', !listed);
      $('privacytext').textContent = listed ? 'Public' : 'Code only';
      $('privacy').title = listed ? 'Everyone can find this room. Click to hide it' : 'Only who has the code or the link can join. Click to show it to everyone';
      $('copy').hidden = !q.code;
      $('room').textContent = q.code;
      startLabel();
      const back = at && document.querySelector(`#roomview [data-key="${at}"]`);
      if (back) back.focus({ preventScroll: true }); else if (at) $('startnow').focus();
    }
    // The Start button, or for a guest what everybody waits for.
    function startLabel() {
      const q = room;
      if (!q) return;
      const left = q.goAt ? Math.max(1, Math.ceil((q.goAt - performance.now()) / 1000)) : 0, ready = q.people.length + q.bots > 1;
      $('startnow').hidden = !q.host;
      $('startnow').disabled = !ready;
      $('startnow').textContent = left ? `Start now · ${left}` : 'Start match';
      const say = left && !q.host ? `Starting in ${left}` : !ready ? 'Waiting for players. Or add a bot.' : q.host ? '' : `Waiting for ${q.people[0]} to start`;
      if ($('roomsay').textContent !== say) $('roomsay').textContent = say;
      $('roomsay').hidden = !say;
    }
    setInterval(() => {
      if (!room) return;
      if (room.host && room.goAt && performance.now() >= room.goAt) startHosted(); else startLabel();
    }, 250);

    const netMsg = (t) => { $('netmsg').textContent = t; };
    const busy = () => !!link;
    function refreshButtons() {
      const b = busy();
      $('quick').disabled = $('host').disabled = $('join').disabled = $('code').disabled = b;
      for (const r of document.querySelectorAll('#rooms .room')) r.disabled = b;
    }
    const waited = (at) => {
      const t = Math.max(0, Math.floor((Date.now() - at) / 1000));
      return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    };
    function renderLobby() {
      const st = lobby ? lobby.state : 'down';
      const rooms = lobby && st === 'live' ? lobby.rooms : [];
      // Lobby
      const tag = $('lobbystate');
      tag.className = 'status ' + (st === 'live' ? 'live' : st === 'down' ? 'down' : '');
      tag.lastElementChild.textContent = st === 'live' ? `${lobby.people} online` : st === 'down' ? 'Room list offline' : 'Connecting';
      $('roomcount').textContent = rooms.length || '';
      // One way in when there is only one: with no room to join, quick match would only open one.
      $('quick').hidden = !rooms.length;
      $('host').classList.toggle('go', !rooms.length);
      if (rooms.length) $('quicksub').textContent = `With ${rooms[0].name} · ${MAP_LABEL[rooms[0].map] || rooms[0].map}`;
      const list = $('rooms');
      list.textContent = '';
      if (!rooms.length) list.append(make('li', 'empty', st === 'live' ? 'Nobody is waiting right now. Create a room and it shows up here for everyone.'
        : st === 'down' ? 'The list cannot be reached. Create a room and send the link, or join with a code.' : 'Looking for rooms…'));
      for (const r of rooms) {
        const li = make('li'), btn = make('button', 'room'), pic = make('i'), words = make('span', 'words'), time = make('time', '', waited(r.at)), pips = make('span', 'pips');
        pic.dataset.shot = r.map;
        words.append(make('b', '', r.name), make('small', '', MAP_LABEL[r.map] || r.map));
        for (let i = 0; i < r.max; i++) pips.append(make('u', i < r.n ? 'on' : ''));
        pips.setAttribute('aria-label', `${r.n} of ${r.max} players`);
        time.dataset.at = r.at; time.title = 'Waiting';
        btn.append(pic, words, pips, time, make('em', '', 'Join'));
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
      endRoom();
      $('notice').hidden = true;
      netMsg('');
      show('net');
      if (lobby && lobby.state === 'down') lobby._reconnect();
      renderLobby();
      ($('quick').hidden ? $('host') : $('quick')).focus();
    }
    // Back: out of the room first, then to the start screen.
    function netBack() { if (room) openOnline(); else toMenu(); }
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
        endRoom();
        if (screen === 'net' && !online()) { netMsg(why); refreshButtons(); } else toMenu(why);
      };
      refreshButtons();
      return l;
    }
    function hostRoom() {
      sound.wake();
      const l = newLink('host');
      netMsg('Opening a room…');
      l.max = seats;
      l.host((code) => {
        if (link !== l) return;
        hosting = { code, at: Date.now() };
        roomBots = 0;
        room = { host: true, map: mapName, rules: ownRules(), people: [myName], bots: 0, code, goAt: 0 };
        netMsg('');
        roomChanged();
        $('net').scrollTop = 0;
        const now = document.querySelector('#thumbs [aria-pressed="true"]');
        if (now) now.focus({ preventScroll: true });
      }).catch((e) => l.close(e.message));
    }
    function joinRoom(code, name) {
      code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
      if (code.length !== 5) { netMsg('A room code is 5 letters.'); return; }
      sound.wake();
      const l = newLink('guest');
      l.code = code;
      netMsg(`Joining ${name || code}…`);
      l.on.ready = () => {
        l.send({ t: 'hello', v: RH.NET_VERSION, name: myName }, true);
        const skin = RH.skins.wire(0);
        if (skin) l.send({ t: 'skin', skin }, true);
      };
      l.join(code).catch((e) => l.close(e.message));
    }
    $('online').addEventListener('click', openOnline);
    $('netback').addEventListener('click', netBack);
    $('host').addEventListener('click', () => hostRoom());
    $('quick').addEventListener('click', () => {
      const r = lobby && lobby.state === 'live' && lobby.rooms[0];
      if (r) joinRoom(r.code, r.name);
      else hostRoom();
    });
    $('startnow').addEventListener('click', () => startHosted());
    $('privacy').addEventListener('click', () => { listed = !listed; store.set('listed', listed ? 'on' : 'off'); renderRoom(); publish(); });
    $('join').addEventListener('click', () => joinRoom($('code').value));
    $('code').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') joinRoom($('code').value); });
    $('copy').addEventListener('click', () => {
      if (!room) return;
      const v = location.origin + location.pathname + '?join=' + room.code;
      const done = () => { $('copytext').textContent = 'Copied'; setTimeout(() => { $('copytext').textContent = 'Copy link'; }, 1500); };
      // No clipboard here: show the link instead.
      const show = () => netMsg('Send this link: ' + v);
      try { navigator.clipboard.writeText(v).then(done, show); } catch (e) { show(); }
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
        fly(x, y, z, yaw, pitch) { // (the menu's own angles are in src/shots.js)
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
      if (invited) { openOnline(); $('code').value = invited; joinRoom(invited); }
    }
    requestAnimationFrame(frame);
    // The first frames compile the rest of the shaders; the start-up screen lifts once they are drawn
    // (unless a map pick has taken the screen over meanwhile).
    bootStep(0.92, 'Lighting the lamps');
    whenDrawn(() => setTimeout(() => {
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
