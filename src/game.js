// Input, screens and the main loop.
(function (RH) {
  'use strict';

  // Versions: a big update moves the first number, a feature the second, a fix the third.
  // Each entry: version, a short title, then a few very short lines. Newest first.
  RH.CHANGELOG = [
    ['6.6', 'A calmer online page', ['Online is two simple pages now: the open rooms, and the room you are in', 'Pick the map from pictures, in the room itself. You can still change it while people come in', 'Everybody in the room sees who is there, the map and the rules', 'New rules: kills to win, which guns lie about, and the level of the bots', 'Some rules belong to a map: vehicles on the Army base, burning drums at the Beach house', 'A full room counts down before it starts, so the host has time to change something', 'Hide your room from the list, for friends with the code']],
    ['6.5', 'A better pause', ['The pause screen shows the score and the map, and has a button for everything you need: restart, settings, controls, sound, full screen and leave', 'Volume can be set right there', 'S opens the settings and C the controls while paused. A gamepad works on it too', 'Thumb look speed is now called scope speed']],
    ['6.4', 'Shots that land', ['Aim about right and you hit. A shot that would just slip past somebody now finds the nearest part of them you can see, and a miss nearly always means there really was something in the way', 'Corners you could not see are gone: shots stop at what is drawn, not at an invisible box round it, and a hair of an edge no longer eats a bullet', 'The middle of your screen is where the shot goes, also while landing, crawling, dashing or being hit. The view no longer shakes off target', 'A shot leaves where you aimed at the moment of the click, and a click a touch too early still counts', 'Online: your spray goes where you saw it go, and what you saw is what gets hit', 'Guns stray less in your hands, least of all with the sights up. Headshots still have to be aimed', 'Gamepad and touch: no more pull towards one player. Turning slows near a target and follows it a little, so you can switch targets freely', 'A grey mark means: on target, but they cannot be hurt just now', 'New settings: look speed for thumbs, and while aiming']],
    ['6.3', 'Jets that listen', ['Jets fly where you point, at once: small corrections no longer roll you over, turns are quicker and stop where you aim', 'The camera follows your mouse without delay and stays inside the hangar', 'Easier take-offs, landings and pulling out of a dive. Let go of the power in the air and the air brake comes out', 'Your own jet flies much smoother in online games', 'The Red Comet is lighter to draw, and one slow computer no longer puts the whole online match in slow motion', 'Bots fly round the statue']],
    ['6.2', 'Loot that thinks', ['Every match picks its own arsenal: ten to fourteen things that go together, and other ones than last time', 'Now and then something turns up that is not in it', 'Guns no longer stay on fixed spots. Used up on both sides, they move on to somewhere else', 'They lie where they make sense: rifles at a long view, shotguns in tight corners, plain guns near where you come in, the strong ones where it is dangerous', 'New guns come quicker when the map is empty or full of players, and what nobody wants moves on', 'Both sides always get the same, at the same moment', 'The burst rifle no longer looks cut open when you aim it']],
    ['6.1', 'Three new guns & a calmer Plumb', ['New: the revolver (common). Six heavy shots, three to the body, and every one shoves you back the way you came. Shoot the floor in a jump to go higher', 'New: the burst rifle (uncommon). One click, three rounds', 'New: the crossbow (uncommon). One quiet bolt that falls a little on the way: a head is enough, and no map shows who shot. Bolts stay in the wall', 'Each comes in two makes that look different and play the same', 'Plumb has a new look: plain pale stone, an evening sky, one line of light to say which way is down, fewer walls and guns in the way', 'Fix: the lifts on Plumb. Step in from any side and you are carried up in the middle, turned over once and set down. No more bouncing or flipping at the edge', 'Bots find their way back down']],
    ['6.0', 'New fighters & a much faster game', ['All three fighters modelled again from nothing: new faces, hands, boots and clothes with real folds, seams, straps and buckles. The same outfits as before', 'New walk, run, sidestep, crouch and crawl: feet stay where they are put down and knees bend like knees', 'Your own hands and sleeves are now the real ones of your fighter, and they really hold the gun. While swimming the hand opens', 'The game draws far less for the same picture, so it runs a lot smoother, most of all on the Army base', 'Maps load faster, and going back to a map you already played is much quicker', 'Online: far lighter for the host when bots play along, and a slow computer is no longer thrown out of a room for a short freeze']],
    ['5.7', 'The Leader learns new tricks & the lightning cloud', ['The Leader: eight new attacks. He throws his medals, claps up a blast, leaps at you, calls in an air raid, tosses you across the base, charges, draws his sabre and fires quick shots from his eyes', 'He also reacts to what happens around him, and has 11 new gestures between attacks', 'His whole body moves better: hips, shoulders, wrists, breathing and weight', 'New: the lightning cloud. Two strikes, one every 10 seconds (G, d-pad up or Storm). It hits a random player for 45 to 75% of the health they have left. One time in ten that is you', 'New rarities: grey, green, blue, purple, gold and red. The rarer, the less often you find it. Round pad: gun. Hexagon: power-up. Cross: health', 'Every item has its own emblem on its pad, and now hovers and turns exactly over the middle of it', 'The Spring Boots are now one big purple sneaker with new feathered wings. They work the same']],
    ['5.6', 'The Beerput & twelve new guns', ['New: the Beerput. One launcher in three is a filthy one: it covers 26% of your screen with every hit, on top of what is already there. It runs off 4 seconds after the last hit', 'It has three shots, one every 2.5 seconds. Hit all three and you get a fourth', 'Sidearm, SMG, shotgun, assault rifle, rifle and launcher rebuilt: the same guns, far better made', 'Each of those six also comes in a second make. It looks different and shoots exactly the same']],
    ['5.5', 'Burning drums & the unicorn tank', ['Some oil drums burn. Stay close and every second there is a 25% chance that it blows up', 'New: the unicorn tank. About one tank in three arrives with a rainbow mane and a horn that fires confetti, a little weaker than the real thing', 'Bomb, air-to-air missile and ballistic missile rebuilt', 'Skeleton Gun: a real skull', 'Yaraskyeet: same gun, same wolf, far more depth', 'Stay Connected: the text on the gun is gone']],
    ['5.4', 'New map: Plumb', ['Two plates of black stone between two storms, one over the other, and no outer wall: you can fall off', 'The boss is gravity. It drops you, leans on the whole map, turns it over and at last splits it down the middle', 'Aqua is down, crimson is up. When the bob on its line moves, it is about to happen', 'Both plates are a full map with guns of their own', 'Two shafts of rain work against the pull, and the loose walls fall when you do', 'Gravity on/off switch', 'Fix: Booget balls and Skeleton Gun shots show again']],
    ['5.3', 'Cinema: every room redone', ['Every room of the Cinema gone over: nothing floats, pokes through walls or lies in the way', 'New: upright piano, model of the Majestic, wall lamps, film posters, sweets counter, party tables, coffins and more', 'Real lamps in the back rooms, and far less to draw, so it runs lighter', 'The big screen now rips open: light through the splits, the cloth peels back in torn strips round the ferry', 'Skeleton Gun and Booget Bomb: no more lag when you tap or hold']],
    ['5.2', 'Die Groene', ['New gun: Die Groene. A hit melts you into a small green goo that can only slide, very slowly', 'Shoot the goo and it spreads: the lumps burn everyone they touch', 'When time is up the lumps crawl home and the goo stands up as a person again']],
    ['5.1', 'Smooth online, real swimming', ['Online guests: no more skipping back, others and machines move smoothly', 'Driving and flying answer at once for guests', 'Swimmers really swim: arm strokes, kicking legs, treading water', 'Smile Dog: new run, leap and bite, and it swims', 'Updates list: every missing update added']],
    ['5.0', 'The night ferry & the Red Comet', ['Cinema boss: the ferry in the film turns, comes at you and breaks through the screen', 'Then the water rises in four stages. Hold jump to swim, you have 9 s of air', 'A real 3D film on the big screen', 'New jet on the Army base: the Red Comet, faster, with its own red hangar and strip', 'Thunderclap (R in the Red Comet): a supersonic burst that sheds missiles and hits what you pass', 'Ferry on/off switch', 'Fix: wrecks no longer carry over into a rematch']],
    ['4.3', 'Everything looks better', ['Crates, drums, wagons, machines and scenery rebuilt with planks, rivets, bolts and wear on all four maps', 'More detail on the guns, the drone, the medkit and the Spring Boots', 'Tyres, tins, cones, gas bottles and other clutter remade', 'New rings under pickups', 'Same sizes and cover as before']],
    ['4.2.3', 'Cinema: stairs and street art', ['The stairs can really be climbed now', 'Graffiti, posters, litter and more on the walls', 'A shotgun, an SMG and a rifle out in the open on the Army base']],
    ['4.2.2', 'Cinema: walls and carpets', ['Woven carpets, laid floorboards, moulded walls and ceiling beams']],
    ['4.2.1', 'Cinema: new props', ['Chairs, arcades, projectors, piano, chandelier and counters rebuilt', 'New: radiators, wall clock, coin telephone, gumball machine']],
    ['4.2', 'New map: Cinema', ['New map: the Majestic, an abandoned cinema, all indoors', 'Two screens, a balcony with a projection booth, a grand lobby and back rooms', 'Raked rows of seats to hide behind and jump over', 'The power comes and goes: lights, arcades and a film on the big screen', 'Pigeons scatter at gunfire, the chandelier swings, bullets hole the screens']],
    ['4.1', 'New minimap, lighter online', ['Minimap rebuilt: square, closer, turns with you', 'Fighters show on it only nearby, or when they give themselves away', 'Online matches send a quarter of the data', 'Fighters and the Leader off screen cost nothing to draw', 'New loading stills that keep turning while the game loads', 'Wider, roomier updates list']],
    ['4.0', 'Jetpack & sky loot', ['New: jetpack. Hold jump in the air, 30 s of fuel', 'Flyers show on the map, shots from the air hit 25% softer and stray more', 'Strong guns lie on roofs and wagons: reach them with Spring Boots or a jetpack', 'Threat switch only shows on its own map', 'Updates list (this)', 'Fix: no more beeping after a crash']],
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
    const extra = { len: store.get('len', 'normal'), guns: store.get('guns', 'all'), drums: store.get('drums', 'some'), machines: store.get('machines', 'all') };
    let listed = store.get('listed', 'on') !== 'off';
    // Threats: the Leader on the Army base, the yard's traps on the Roundhouse, the night ferry in the
    // Cinema and gravity itself on Plumb, each on or off.
    // Solo and for a room you host; a guest plays with whatever the host picked.
    const threats = { leader: store.get('leader', 'on') !== 'off', hazards: store.get('hazards', 'on') !== 'off', tide: store.get('tide', 'on') !== 'off', gravity: store.get('gravity', 'on') !== 'off' };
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
      // Online the room's rules hold; solo and the match behind the menu have none of their own.
      const rules = (online() && cfg.rules) || {};
      const live = mode === 'attract' ? { leader: true, hazards: true, tide: true, gravity: true } : mode === 'guest' ? { leader: rules.leader !== 'off', hazards: rules.hazards !== 'off', tide: rules.tide !== 'off', gravity: rules.gravity !== 'off' } : threats;
      game = new RH.Game(arena, { seed, toWin: mode === 'attract' ? 99 : rules.len ? killsFor(rules.len, rules.seats) : RH.toWinFor(count), count, sandbox: sandbox && mode === '1p', chars: cfg.chars, guns: rules.guns, drums: rules.drums, machines: rules.machines, leader: live.leader, hazards: live.hazards, tide: live.tide, gravity: live.gravity,
        // What the last match had is less likely to be in this one.
        before: worn });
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
      guest.match = cfg.match | 0;
      if (mode === 'host') {
        for (const p of game.players) if (p.id && !bots[p.id]) remote.by[p.id] = newRemote();
        game.drive = hostDrive;
      }
      view.reset();
      hud.setup(viewIds().map((id) => ({ id, name: names[id], swapKey: touch.enabled ? 'USE' : 'E', stormKey: touch.enabled ? 'STORM' : 'G', switchKey: 'Q', touch: touch.enabled, switchNote: touch.enabled ? 'tap SWITCH to change gun' : '' })));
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
      // Starting over is for solo: online the others are still in it.
      $('restart').hidden = online();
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
    const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyQ', 'KeyR', 'Semicolon', 'BracketRight', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'Comma', 'Period', 'Slash', 'Quote', 'PageUp', 'PageDown', 'Tab', 'KeyC', 'KeyG']);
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
      let fwd = 0, side = 0, turn = 0, fire = false, dash = false, jump = false, swap = false, ads = false, reload = false, cycle = false, slot1 = false, slot2 = false, stance = false, storm = false;
      // Turning slows as the sights zoom in.
      // In a machine (src/vehicles.js) the look speed is the machine's; jets may look straight up.
      const inVeh = p.veh >= 0 && game.vehLookScale;
      const fine = inVeh ? game.vehLookScale(p) : (1 + (RH.WEAPONS[game.weaponOf(p)].zoom - 1) * p.ads) * (1 + (lookAds - 1) * p.ads);
      let ldx = 0, ldy = 0, clicked = false;
      const pmax = inVeh ? 1.5 : 1.25;
      // Standing on the underside (src/gravity.js) you see the world turned over: left and right, up and down swap.
      const over = p.inv ? -1 : 1;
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

      const c = Math.cos(inp.aim), s = Math.sin(inp.aim);
      side *= over;
      inp.mx = c * fwd - s * side;
      inp.my = s * fwd + c * side;
      inp.hullDrive = false;
      inp.fire = fire; inp.dash = dash; inp.jump = jump; inp.swap = swap;
      inp.ads = ads; inp.reload = reload; inp.cycle = cycle; inp.slot1 = slot1; inp.slot2 = slot2; inp.stance = stance; inp.storm = storm;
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
      $('pausesub').textContent = [MAP_LABEL[mapName] || mapName, rule].concat(mode === '1p' ? [difficulty] : []).join(' · ');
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
        return { kind: 'leader', stages: RH.LEADER_STAGES, start: RH.LEADER_START || 40, stage: L ? L.stage : 0,
          heat: RH.leaderHeat ? RH.leaderHeat(game.time) : L ? L.heat : 0, act: !!(L && WAVE_ACTS.has(L.act)), shake: false };
      }
      if (game.hazardsOn && game.hazardsOn()) {
        const hz = game.hz;
        return { kind: 'rh', stages: RH.HAZARD_STAGES, start: RH.HAZARD_START || 35, stage: hz ? hz.stage : 0,
          heat: RH.hazardHeat ? RH.hazardHeat(game.time) : hz ? hz.heat : 0, act: false, shake: !!(hz && hz.tremor > 0) };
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
    const OWN = new Set(['jump', 'land', 'step', 'dash', 'stance', 'splash', 'stroke']);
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
    const quietInput = (inp) => Object.assign(inp, { mx: 0, my: 0, fire: false, ads: false, dash: false, jump: false, swap: false, reload: false, cycle: false, slot1: false, slot2: false, stance: false, storm: false, la: 0, lp: 0, guest: false });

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
    const newRemote = () => ({ buf: new Map(), run: 0, bits: 0, k: 0, heard: 0, fullAt: 0, credit: 0.1, reserve: 1, gapAt: 0, idle: 0, ep: 0, alive: false, veh: -1, mean: 0.1, v: [0, 0, 0, 0], drawn: null });

    // Set down somewhere else by the match (back to life, into a machine, out of one): p.ep goes up. What the guest
    // pressed before it knew of that is not meant for the new place; commands say which ep they are for.
    function noteSeat(p, r) {
      const moved = p.alive && (!r.alive || p.veh !== r.veh);
      r.alive = p.alive; r.veh = p.veh;
      if (moved) p.ep = (p.ep | 0) + 1;
      return moved;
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
      // Far more than any connection should owe: give up on the oldest.
      if (r.buf.size > 400) { const upto = Math.max(...r.buf.keys()) - 60; dropCommands(r, (c) => c.s > upto); }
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
        if (f.veh >= 0 && game.netPose && game.shielded && game.shielded(f)) { e[0] = e[1] = e[2] = 0; continue; }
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
            newGame('guest', { names: (Array.isArray(m.names) ? m.names : []).map(cleanName), seat: m.seat | 0, match: m.g, chars: Array.isArray(m.chars) ? m.chars.slice(0, 4) : null, rules: readRules(m.rules) });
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

    // ms after a start in which the other end may be silent: a slow page can take many seconds to build the map.
    const GRACE = 20000;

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
        hostSeats = [{ name: myName, human: true }].concat(here.map((g) => ({ name: g.name || 'Guest', human: true })));
        startRules = ownRules();
        // The bots the host seated take the seats after the people.
        for (const n of botNames(hostSeats.length, Math.min(roomBots, 4 - hostSeats.length))) hostSeats.push({ name: n, human: false, picked: true });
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
      newGame('host', { names: hostSeats.map((s) => s.name), bot, rules: startRules });
      for (const g of link.guests) {
        if (!g.open) continue;
        g.grace = performance.now() + GRACE;
        link.send({ t: 'start', v: RH.NET_VERSION, g: matchNo, map: mapName, names: hostSeats.map((s) => s.name), seat: g.seat, chars: game.chars, rules: startRules }, true, g.seat);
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

    function tick(now, draw) {
      frameNo++;
      // Sim time follows real time exactly, cut into steps no longer than STEP; a long stall
      // (tab switch, debugger) is capped so the match never lurches forward.
      const elapsed = Math.max(0, (now - last) / 1000), real = Math.min(0.05, elapsed);
      last = now;
      // A phone held upright shows the turn-it-sideways card; a solo match waits behind it.
      const running = (screen !== 'pause' && !(screen === 'play' && sideways())) || online();
      const events = [];
      if (mode === 'guest') {
        guestFrame(now, Math.min(1, elapsed));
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
      for (const q of moved) { const p = q[0]; p.x = q[1]; p.y = q[2]; p.z = q[3]; p.walk = q[4]; p.stride = q[5]; }
      moved.length = 0;
      if (mode === 'guest') {
        guest.seen = guest.view === null ? -1 : guest.view;
        guest.kick = [game.players[mySeat].punchY, game.players[mySeat].punchP];
      }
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
        'Watch the ferry on the screen. When she turns her bow to the seats, get out of the aisle.',
        'The water comes up in four stages. Swim, or climb: the balcony and the wreck stay above it.',
      ]],
      plumb: ['Plumb', [
        'Two plates in empty space. The boss is gravity, and there is no rail high enough to stop it.',
        'Aqua is down. Crimson is up. The ring under your feet and the bob on its line tell you which is coming.',
        'When it drops, stand up tall under the slab or get out into the open.',
        'When it leans, put a wall between you and the edge.',
        'When it turns, you fall to the other plate and carry on. The loose walls come with you.',
        'Walk into a column of light and it carries you to the other plate. You stay there until you leave.',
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
    // Runs fn once the map in place has been drawn for the first time (its shaders are built by then).
    const whenDrawn = (fn) => afterPaint(function look() { if (view.fresh) requestAnimationFrame(look); else afterPaint(fn); });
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
    for (const b of document.querySelectorAll('[data-map]')) b.addEventListener('click', () => setMap(b.dataset.map));
    choose('map', mapName);
    for (const b of document.querySelectorAll('[data-skill]')) b.addEventListener('click', () => { difficulty = b.dataset.skill; store.set('difficulty', difficulty); choose('skill', difficulty); });
    // Solo: one to three bots.
    const botsNote = () => { $('solosub').textContent = botCount === 1 ? 'Against a bot' : `Against ${botCount} bots`; };
    for (const b of document.querySelectorAll('[data-bots]')) b.addEventListener('click', () => { botCount = Number(b.dataset.bots); store.set('bots', String(botCount)); choose('bots', String(botCount)); botsNote(); });
    choose('bots', String(botCount));
    // Threats: the start screen's switches (a room has its own, see RULES).
    const THREAT_MAP = { leader: 'base', hazards: 'roundhouse', tide: 'cinema', gravity: 'plumb' };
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
    $('logsub').innerHTML = `Now on <b>${RH.VERSION}</b> · ${RH.CHANGELOG.length} releases`;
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
        const modes = Array.from(document.querySelectorAll('.mode'));
        const i = modes.indexOf(document.activeElement);
        modes[(i + (e.code === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + modes.length) % modes.length].focus();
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
    const MAP_LABEL = { roundhouse: 'Roundhouse', beach: 'Beach house', base: 'Army base', cinema: 'Cinema', plumb: 'Plumb' };
    const MAP_NOTE = {
      roundhouse: 'A railway yard at night, close and fast', beach: 'A house on the sand, its decks and the surf', base: 'Huge: tanks, jets, drones and a statue',
      cinema: 'All indoors: two screens and a balcony', plumb: 'Two plates in empty space',
    };
    // Every map's picture, once: anything with data-shot shows it.
    {
      const css = document.createElement('style');
      css.textContent = Object.entries(RH.LOAD_SHOTS || {}).map(([m, url]) => `[data-shot="${m}"]{background-image:url(${url})}`).join('\n');
      document.head.appendChild(css);
    }
    // The rules of a room: k names it, list(rules) gives its choices as [value, label]. map: only there; when: only then.
    const ONOFF = [['on', 'On'], ['off', 'Off']];
    const RULES = [
      { k: 'seats', label: 'Players', list: () => [['2', '2'], ['3', '3'], ['4', '4']] },
      { k: 'len', label: 'Kills to win', list: (r) => ['short', 'normal', 'long'].map((v) => [v, String(killsFor(v, r.seats))]) },
      { k: 'guns', label: 'Guns', list: () => [['all', 'All'], ['plain', 'Plain'], ['none', 'Sidearm']] },
      { k: 'skill', label: 'Bot level', when: (q) => q.bots > 0, list: () => [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { k: 'hazards', map: 'roundhouse', label: 'Yard traps', icon: 'i-yard', list: () => ONOFF },
      { k: 'drums', map: 'beach', label: 'Burning drums', list: () => [['none', 'None'], ['some', 'Some'], ['all', 'All']] },
      { k: 'leader', map: 'base', label: 'The Leader', icon: 'i-leader', list: () => ONOFF },
      { k: 'machines', map: 'base', label: 'Vehicles', list: () => [['all', 'All'], ['ground', 'No jets'], ['none', 'None']] },
      { k: 'tide', map: 'cinema', label: 'Night ferry', icon: 'i-ferry', list: () => ONOFF },
      { k: 'gravity', map: 'plumb', label: 'Gravity', icon: 'i-plumb', list: () => ONOFF },
    ];
    // Half, the usual, or twice the kills for this many players.
    function killsFor(len, n) { const usual = RH.toWinFor(RH.clamp(Number(n) || 2, 2, 4)); return len === 'short' ? Math.ceil(usual / 2) : len === 'long' ? usual * 2 : usual; }
    // The rules as this page has them set, for a room it hosts.
    function ownRules() {
      const r = { seats: String(seats), skill: difficulty };
      for (const k in threats) r[k] = threats[k] ? 'on' : 'off';
      return readRules(Object.assign(r, extra));
    }
    // Rules from the outside (another page, or storage): anything unknown becomes the usual.
    function readRules(from) {
      const r = {}, usual = { seats: '2', len: 'normal', guns: 'all', skill: 'hard', drums: 'some', machines: 'all' };
      for (const o of RULES) { const v = from ? String(from[o.k]) : ''; r[o.k] = o.list(r).some((c) => c[0] === v) ? v : usual[o.k] || 'on'; }
      return r;
    }
    function setRule(k, v) {
      if (k === 'seats') { seats = Number(v); store.set('seats', v); }
      else if (k === 'skill') { difficulty = v; store.set('difficulty', v); choose('skill', v); }
      else if (k in threats) { threats[k] = v === 'on'; store.set(k, v); showThreats(); }
      else { extra[k] = v; store.set(k, v); }
      roomChanged();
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
      const at = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : '';
      const key = (e, k) => { e.dataset.key = k; return e; };
      $('roomview').classList.toggle('guest', !q.host);
      // The map, and the others to pick from.
      $('hero').dataset.shot = q.map;
      $('roommap').textContent = MAP_LABEL[q.map];
      $('roomnote').textContent = MAP_NOTE[q.map];
      $('thumbs').hidden = !q.host;
      $('thumbs').replaceChildren(...(q.host ? Object.keys(MAP_LABEL) : []).map((m) => {
        const b = key(make('button', 'thumb'), 'map:' + m);
        const pic = make('i'); pic.dataset.shot = m;
        b.append(pic, make('span', '', MAP_LABEL[m]));
        b.setAttribute('aria-pressed', String(m === q.map));
        b.addEventListener('click', () => { if (room && room.map !== m) { room.map = m; roomChanged(); } });
        return b;
      }));
      // The rules: what every map has beside the players, what only this one has under its picture.
      const row = (o) => {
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
      };
      const rules = RULES.filter((o) => (!o.map || o.map === q.map) && (!o.when || o.when(q)));
      // How many can play stands over the seats.
      const seatRow = row(RULES[0]);
      seatRow.firstChild.remove();
      $('seatpick').replaceChildren(...(q.host ? [seatRow] : []));
      $('rules').replaceChildren(...rules.filter((o) => !o.map && o.k !== 'seats').map(row));
      $('maprules').replaceChildren(...rules.filter((o) => o.map).map(row));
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
      if (back) back.focus(); else if (at) $('startnow').focus();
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
      l.on.ready = () => { l.send({ t: 'hello', v: RH.NET_VERSION, name: myName }, true); };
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
