// The match itself: players, weapons, projectiles, pickups and the turntable.
// No DOM here so matches can run headless. Units: 40 = 1 metre. z is up.
(function (RH) {
  'use strict';

  // spread: hip / aimed / extra while running / growth per shot. punch: view climb per shot. zoom: view scale when aiming.
  const WEAPONS = {
    // Sidearm: dead accurate first shot, rewards tapping. SMG: close-range hose with a learnable climb.
    // Shotgun: nearly a one-pump kill up close. Rifle: two body shots at any range; a headshot leaves a sliver.
    // Launcher: splash for corners and groups. Ray: strong but slow, short of ammo and loud.
    pistol:   { name: 'Sidearm',  dmg: 16.15, rate: 0.24,  speed: 11000, pellets: 1, ammo: Infinity, life: 0.29,  kick: 1.0, value: 1.0, ideal: 340, hip: 0.014, aim: 0.003,  move: 0.03,  bloom: 0.011, punch: 0.02,  drift: 0.006, zoom: 0.8,  adsTime: 0.11, adsMove: 0.8,  mag: 12, reload: 1.1, head: 1.8 },
    smg:      { name: 'SMG',      dmg: 12.3, rate: 0.085, speed: 11000, pellets: 1, ammo: 90, life: 0.15, kick: 0.6, value: 3.1, ideal: 290, hip: 0.025, aim: 0.0065, move: 0.016, bloom: 0.0025, punch: 0.009, drift: 0.006, zoom: 0.72, adsTime: 0.13, adsMove: 0.75, mag: 30, reload: 1.5 },
    shotgun:  { name: 'Shotgun',  dmg: 11.1, rate: 0.85,  speed: 8000, pellets: 8, ammo: 18, life: 0.1, kick: 2.6, value: 2.8, ideal: 150, hip: 0.082, aim: 0.06,   move: 0.012, bloom: 0,     punch: 0.075, drift: 0.012, zoom: 0.85, adsTime: 0.17, adsMove: 0.75, mag: 6,  reload: 2.0 },
    // AR: the all-rounder between the two: full-auto, steadier and harder-hitting than the SMG at range.
    ar:       { name: 'AR',       dmg: 16.15, rate: 0.11,  speed: 14000, pellets: 1, ammo: 90, life: 0.2,  kick: 0.9, value: 3.3, ideal: 430, hip: 0.034, aim: 0.0035, move: 0.026, bloom: 0.0032, punch: 0.0135, drift: 0.007, zoom: 0.62, adsTime: 0.17, adsMove: 0.65, mag: 30, reload: 1.9, head: 1.5 },
    // Revolver: three to the body, or one to the head and one more. push: every shot shoves whoever fires it the other
    // way (see recoilPush), in the air nearly as fast as they run.
    revolver: { name: 'Revolver', dmg: 36, rate: 0.45, semi: true, push: 330, speed: 15000, pellets: 1, ammo: 24, life: 0.2, kick: 2.3, value: 3.0, ideal: 330, hip: 0.018, aim: 0.0016, move: 0.03, bloom: 0.03, punch: 0.07, drift: 0.011, zoom: 0.76, adsTime: 0.14, adsMove: 0.75, mag: 6, reload: 2.2, head: 1.9 },
    // Burst rifle: a pull of the trigger is three rounds, gap seconds apart. Two whole bursts put a body down.
    burst:    { name: 'Burst rifle', dmg: 17, rate: 0.46, semi: true, burst: 3, gap: 0.055, speed: 15000, pellets: 1, ammo: 72, life: 0.2, kick: 0.9, value: 3.4, ideal: 480, hip: 0.03, aim: 0.0022, move: 0.026, bloom: 0.004, punch: 0.011, drift: 0.005, zoom: 0.58, adsTime: 0.18, adsMove: 0.62, mag: 24, reload: 1.9, head: 1.5 },
    // Crossbow: one bolt, slow enough to lead with and falling a little. quiet: nobody hears it, no map shows it.
    crossbow: { name: 'Crossbow', dmg: 78, rate: 0.5, semi: true, quiet: true, speed: 3600, gravity: 420, pellets: 1, ammo: 10, life: 1.4, kick: 0.8, value: 3.5, ideal: 460, hip: 0.02, aim: 0.0008, move: 0.03, bloom: 0, punch: 0.02, drift: 0.006, zoom: 0.55, adsTime: 0.2, adsMove: 0.6, mag: 1, reload: 1.45, head: 1.5 },
    rifle:    { name: 'Rifle',    dmg: 50, rate: 0.85,  speed: 20000, pellets: 1, ammo: 15, life: 0.155, kick: 2.4, value: 3.6, ideal: 650, hip: 0.07,  aim: 0.0006, move: 0.08,  bloom: 0.02,  punch: 0.085, drift: 0.01,  zoom: 0.3,  adsTime: 0.24, adsMove: 0.45, mag: 5,  reload: 2.1, head: 1.9 },
    // Minigun: spin seconds of winding up before the first round, coast seconds to run down. Held sights keep it turning
    // without a shot. Heavy to carry (heavy), heavier with the barrels going round (drag): shares of the pace it costs.
    mini:     { name: 'Minigun',  dmg: 8.8, rate: 0.05, spin: 0.7, coast: 1.2, heavy: 0.06, drag: 0.34, speed: 12000, pellets: 1, ammo: 240, life: 0.17, kick: 0.6, value: 4.0, ideal: 300, hip: 0.04, aim: 0.013, move: 0.014, bloom: 0.0012, punch: 0.0055, drift: 0.005, zoom: 0.78, adsTime: 0.22, adsMove: 0.85, mag: 120, reload: 3.0, head: 1.4, draw: 0.5 },
    launcher: { name: 'Launcher', dmg: 33.25, rate: 1.0,   speed: 1350, pellets: 1, ammo: 6,  life: 2.6,  kick: 3.0, value: 4.0, ideal: 420, rocket: true, splash: 68, radius: 140, hip: 0.01, aim: 0.002, move: 0.015, bloom: 0, punch: 0.06, drift: 0.01, zoom: 0.75, adsTime: 0.2, adsMove: 0.65, mag: 1, reload: 1.3 },
    // The quad launcher: four small bombs with every pull, side by side in a square. All four on one target do exactly one
    // and a half times what the launcher does with a rocket (4 x 0.375 of its hit and of its blast); one of them does little.
    quad:     { name: 'Quad launcher', dmg: 33.25 * 0.375, rate: 1.05, speed: 1450, pellets: 1, four: 0.011, ammo: 4, life: 2.4, kick: 3.4, value: 4.7, ideal: 400, rocket: true, small: true, splash: 68 * 0.375, radius: 95, hip: 0.012, aim: 0.002, move: 0.016, bloom: 0, punch: 0.075, drift: 0.012, zoom: 0.78, adsTime: 0.22, adsMove: 0.6, mag: 1, reload: 2.1 },
    // Beerput: the launcher that was filled at the cesspit. Little damage, but every hit covers a quarter of what the
    // target sees (src/drek.js). Three globs, a long wait between, a fourth if all three were hits.
    drek:     { name: 'Beerput', dmg: 24, rate: 2.5, speed: 1500, pellets: 1, ammo: 3, life: 2.3, kick: 2.6, value: 4.0, ideal: 400, splash: 14, fat: 6, gravity: 420, hip: 0.01, aim: 0.002, move: 0.015, bloom: 0, punch: 0.06, drift: 0.01, zoom: 0.75, adsTime: 0.2, adsMove: 0.65, head: 1 },
    ray:      { name: 'Ray gun',  dmg: 70, rate: 0.85,  speed: 0,    pellets: 1, ammo: 7,  life: 0,    kick: 2.8, value: 4.7, ideal: 520, beam: true, charge: 0.4, range: 2600, hip: 0.006, aim: 0, move: 0.012, bloom: 0, punch: 0.055, drift: 0.008, zoom: 0.65, adsTime: 0.2, adsMove: 0.65 },
    // Stay Connected: two linked pistols firing eyeballs in turn. A hit slows and "connects" the target:
    // marked through walls, eyeballs bend towards them, and every third connected hit stuns. Rare.
    stay:     { name: 'Stay Connected', dmg: 12.35, rate: 0.17, speed: 2500, pellets: 1, ammo: 72, life: 1.0, kick: 1.1, value: 4.4, ideal: 380, gravity: 120, link: 3, slow: 0.8, stun: 0.45, home: 2.2, hip: 0.014, aim: 0.005, move: 0.02, bloom: 0.005, punch: 0.016, drift: 0.006, zoom: 0.8, adsTime: 0.12, adsMove: 0.8, mag: 24, reload: 1.6, head: 1.6, draw: 0.42 },
    // Fles-Beng: a swing-top bottle, lobbed. Glances off one wall, bursts on the floor, a body or a second wall
    // into a white flash that blinds (and makes you reel) everyone who sees it, the thrower too. Leaves a glare
    // cloud for a moment. No fire, no damage.
    bottle:   { name: 'Fles-Beng', dmg: 0, rate: 0.8, speed: 1150, pellets: 1, ammo: 3, life: 2.4, kick: 0.6, value: 2.6, ideal: 480, throw: true, gravity: 720, flash: 340, blind: 3.6, cloud: 2.6, cloudR: 110, hip: 0, aim: 0, move: 0, bloom: 0, punch: 0.01, drift: 0, zoom: 0.9, adsTime: 0.15, adsMove: 0.85, draw: 0.5 },
    // Booget bomb: a black disco ball, lobbed. Glances off one wall like the bottle, then pops open and
    // hangs in the air throwing neon light: every opponent in reach who it can see is made to dance.
    // Dancing (5 to 7 s): no shooting, no sights, no dash or jump, a slow shuffle. The thrower is never caught.
    boogie:   { name: 'Booget Bomb', dmg: 0, rate: 0.8, speed: 1100, pellets: 1, ammo: 1, life: 2.4, kick: 0.6, value: 3.0, ideal: 420, throw: true, dance: 5, danceMax: 7, gravity: 700, danceR: 175, disco: 4.5, hip: 0, aim: 0, move: 0, bloom: 0, punch: 0.01, drift: 0, zoom: 0.9, adsTime: 0.15, adsMove: 0.85, draw: 0.5 },
    // Yaraskyeet: wind it up, it howls, and whoever is in the cone in front of it is thrown in a high arc
    // to the far side of the map, landing stunned. Hard to miss. Three howls, a wait between. Rare.
    yeet:     { name: 'Yaraskyeet', dmg: 14.25, rate: 2.6, speed: 0, pellets: 1, ammo: 3, life: 0, kick: 2.6, value: 4.2, ideal: 700, howl: true, charge: 0.32, range: 2100, cone: 0.1, hip: 0.004, aim: 0.001, move: 0.01, bloom: 0, punch: 0.07, drift: 0.01, zoom: 0.72, adsTime: 0.18, adsMove: 0.7, draw: 0.6 },
    // Skeleton Gun: fires a howling green skull. A hit that does not kill strips the target to the bone
    // for a moment: the skeleton rattles, falls into a heap of bones, and the heap pulls itself back up.
    // While they are bones they can do nothing, and nothing can hurt them. Rare and strong: a headshot all but
    // kills, a body hit leaves over a third of their health, and the bones stay down for 3.2 s.
    bone:     { name: 'Skeleton Gun', dmg: 58, rate: 0.75, semi: true, speed: 8000, pellets: 1, ammo: 8, life: 1.2, kick: 1.8, value: 5, ideal: 560, bone: 3.2, hip: 0.012, aim: 0.0025, move: 0.02, bloom: 0, punch: 0.05, drift: 0.008, zoom: 0.75, adsTime: 0.16, adsMove: 0.75, head: 1.6, draw: 0.55 },
    // Karel: a seagull with its beak wide open. Hold the trigger and it draws breath: every half second
    // adds an A to the cry, up to fifteen seconds. Let go and the cry flies out as letters, KAAAAH!!, and the
    // more A's the harder (and bigger) it hits. A miss lies on the floor flapping for a while. Rare.
    meeuw:    { name: 'Karel', dmg: 21.85, rate: 0.5, speed: 3100, pellets: 1, ammo: 6, life: 2.4, kick: 1.6, value: 4.3, ideal: 520, hold: 15, gravity: 100, hip: 0.006, aim: 0.002, move: 0.02, bloom: 0, punch: 0.05, drift: 0.008, zoom: 0.78, adsTime: 0.16, adsMove: 0.6, head: 1.4, draw: 0.55 },
    // Die Groene: spits a glob of slime. A hit that does not kill melts the target into goo for 8 s: small, helpless
    // and very slow. Shots at the goo mostly soak in, but knock lumps off it that burn whoever they touch (src/groene.js).
    groen:    { name: 'Die Groene', dmg: 16, rate: 1.05, semi: true, speed: 2600, pellets: 1, ammo: 6, life: 1.5, kick: 1.7, value: 4.5, ideal: 420, goo: 8, fat: 6, gravity: 260, hip: 0.01, aim: 0.0025, move: 0.018, bloom: 0, punch: 0.05, drift: 0.008, zoom: 0.78, adsTime: 0.16, adsMove: 0.75, head: 1.3, draw: 0.6 },
    knol:     { name: 'Knol-powerblast', dmg: 74, rate: 8, hitRate: 5, speed: 2300, pellets: 1, ammo: Infinity, life: 1.8, kick: 4.6, value: 5, ideal: 420, rocket: true, charge: 0.45, splash: 70, radius: 160, hip: 0.006, aim: 0, move: 0.01, bloom: 0, punch: 0.17, drift: 0.02, zoom: 0.7, adsTime: 0.2, adsMove: 0.65 },
  };
  // Seconds until a taken item is back, by rarity (src/rarity.js).
  const RESPAWN = RH.RARITY_RESPAWN;
  // Sky spots: loot on high tops (wall heads, roofs, wagons) that takes the Spring Boots or a jetpack to
  // reach. They hold the top of the ladder (Rotation.high), both copies of a pair alike.
  // Jetpack: 30 s of burn, spent only while Space is held in the air. Flying is loud and shown on every
  // map, shots from it stray more and hit for less, so the sky is a way round, not a safe perch.
  const JET_FUEL = 30, JET_ACC = 1500, JET_CLIMB = 300, JET_DMG = 0.75, JET_SPREAD = 0.03;
  const BLIND_MAX = 3.2;
  // Two slots: each holds a weapon or nothing (nothing = the sidearm). p.weapon is the slot in hand.
  // What a heavy gun leaves of the running pace.
  const laden = (p) => { const w = WEAPONS[p.typeP || heldType(p)]; return w.spin ? (1 - w.heavy) * (1 - w.drag * ((p.spinP === undefined ? p.spin : p.spinP) || 0)) : 1; };
  // How far a minigun's barrels have wound up, dt later (0 to 1): up while the trigger or the sights are held, else running down.
  const wind = (spin, w, on, dt) => RH.clamp((spin || 0) + (on ? dt / w.spin : -dt / w.coast), 0, 1);
  const heldType = (p) => (p.weapon ? p.weapon.type : 'pistol');
  const hasType = (p, type) => !!(p.slots && p.slots.some((w) => w && w.type === type));
  // Karel: how many A's a held breath is worth (one more every half second, 30 at most) and what they do.
  const kaahN = (held) => RH.clamp(1 + Math.floor(held * 2), 1, 30);
  const kaahDmg = (n) => 0.85 * (14 + 6 * n);
  // How far either side of its line a word reaches: the half-width it is drawn at (src/meeuw.js),
  // so what you see is what hits, in the air and on the floor.
  const kaahReach = (n) => 14 + n * 2.2;
  // A missed word lies on the floor flapping: touching the letters nips, little and often.
  const KAAH_FLOOR = { life: 7, tick: 0.12, dmg: 1.9, r: 14 };
  // First to this many kills: a little more with every extra fighter.
  const toWinFor = (n) => (n >= 4 ? 10 : n === 3 ? 9 : 7);
  const FLIGHT = 1.45; // seconds a Yaraskyeet throw lasts
  const FLIGHT_H = 560; // how high the arc goes
  // Ladders (arena.ladders). Walk into the rungs and you are on them: up and down with the keys
  // (looking well down, forward climbs down), hold crouch to slide, jump to push off backwards, a
  // strafe steps off to the side. At the top you climb over onto it; walking off the top over a
  // ladder takes you onto it. stand: how far the body hangs in front of the rungs; reach: how far
  // out a body can be and still take hold; over: how far in past the rungs a climb over ends.
  const LADDER = { up: 135, down: 200, slide: 520, stand: 15, reach: 32, over: 36, rung: 12, topOut: 44, mantle: 0.5, mount: 0.42 };
  const smoothK = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  const SPEED = 285;
  const ACCEL = 2600;
  // Stopping and turning back bite harder than speeding up, so a counter-strafe settles fast.
  const BRAKE = 3800;
  const AIR = 0.35;
  // Dash: a short burst along the keys held (or straight ahead). It comes in over a few hundredths of a
  // second instead of a jump in speed, holds, then hands back to running pace on a smooth curve and
  // keeps a little of the push; the keys can bend it a little while it lasts.
  const DASH_SPEED = 860;
  const DASH_TIME = 0.22;
  const DASH_IN = 0.035;   // seconds to come up to full burst
  const DASH_HOLD = 0.4;   // share of the dash held at full burst after that
  const DASH_CARRY = 1.12; // running pace (x SPEED) the dash hands back to
  const DASH_STEER = 3.2;  // radians a second the keys can bend it
  // Presses a little early still count: a jump just before landing, a shot just before the gun is ready.
  const JUMP_BUFFER = 0.12;
  const FIRE_BUFFER = 0.12;
  // A jump just after running off a ledge still counts.
  const COYOTE = 0.09;
  const DASH_COOLDOWN = 1.6;
  const RESPAWN_TIME = 2.4;
  const TURN_WARN = 3;
  const TURN_TIME = 2.4;
  const PICK_R = 38;
  const EYE = 64;
  const BODY = 74;
  // A jump peaks at JUMP^2 / (2 GRAVITY) = 80.2: just over STAND_H, so anything up to 80 high (a coal
  // heap, an earth bank, a car, a tall dune, a boat hull) can be jumped onto; taller things are walls.
  const JUMP = 335;
  const GRAVITY = 700;
  // The revolver's push (recoilPush): the fastest it drives anybody back, and the fastest it leaves them going up.
  const PUSH_MOST = 400, PUSH_LIFT = 380;
  const STAND_H = 80;
  // Spring Boots: the second jump in the air sets the climb to this, good for 520^2 / 1400 = 193 more.
  // Used at the top of a normal jump that is 273 up: over the beach house ridge (249) and the base's
  // hall roof (236); used straight off the floor still 193, over any wall top (132) onto a roof.
  const BOOST_JUMP = 520;
  const PIT_DEPTH = 140;

  // ---- Stances: standing, crouched, lying flat ---------------------------------
  // p.stance is where the fighter is headed (0 stand, 1 crouch, 2 prone); p.low follows it on its
  // own clock (0..2, fractions on the way), so the eye, the shots, the hitboxes and the drawn body
  // all agree on how low the fighter is at any moment. Tab steps down to the floor and back up,
  // one stance a press: stand, crouch, prone, crouch, stand.
  const STANCE_EYE = [64, 48, 14];
  const STANCE_BODY = [74, 58, 24];
  const STANCE_SPEED = [1, 0.5, 0.22];
  // Shots stray less the lower and steadier the body, and the kick climbs less.
  const STANCE_AIM = [1, 0.8, 0.62];
  const STANCE_KICK = [1, 0.85, 0.68];
  // Seconds per step: [stand-crouch, crouch-prone] x [going down, coming up]. Getting up is slower.
  const STANCE_TIME = [[0.2, 0.26], [0.5, 0.62]];
  const sstep = (t) => t * t * (3 - 2 * t);
  function lowLerp(tab, low) {
    low = low > 0 ? (low < 2 ? low : 2) : 0;
    const i = low < 1 ? 0 : 1, u = sstep(low - i);
    return tab[i] + (tab[i + 1] - tab[i]) * u;
  }
  // Die Groene's goo, in seconds left on p.goo: MELT to go down, from HOME the lumps crawl back, from RISE it stands
  // up. PACE: its share of a runner's speed. SOAK: how much of a shot still hurts it.
  const GOO = { MELT: 0.7, HOME: 2.5, RISE: 1.3, PACE: 0.17, SOAK: 0.3 };
  // How upright a goo is: 1 a person, 0 flat on the floor.
  const gooTall = (p) => {
    if (!(p.goo > 0)) return 1;
    const ease = (k) => k * k * (3 - 2 * k);
    return Math.max(1 - ease(RH.clamp(((p.gooLen || 0) - p.goo) / GOO.MELT, 0, 1)), ease(RH.clamp(1 - p.goo / GOO.RISE, 0, 1)));
  };
  const eyeOf = (p) => (p.goo > 0 ? RH.lerp(14, STANCE_EYE[0], gooTall(p)) : lowLerp(STANCE_EYE, p.low));
  const bodyOf = (p) => lowLerp(STANCE_BODY, p.low);
  // Where the eyes are, and the middle of the body. For someone whose down is up (p.inv, Plumb) both are below the feet.
  const eyeZ = (p) => (p.inv ? p.z - eyeOf(p) : p.z + eyeOf(p));
  const midZ = (p) => (p.inv ? p.z - BODY / 2 : p.z + BODY / 2);
  // The pitch of a shot thrown q above the sights, above being wherever that body's up is.
  const tilt = (p, q) => (p.inv ? Math.max(-1.4, p.pitch - q) : Math.min(1.4, p.pitch + q));
  // The floor where there is none.
  const VOID = -1e5;
  // Lying down the sights cannot go far up or down.
  function pitchLimit(p, q) {
    const k = RH.clamp((p.low || 0) - 1, 0, 1);
    return RH.clamp(q || 0, -1.3 + 0.75 * k, 1.3 - 0.4 * k);
  }

  // ---- Hitboxes -------------------------------------------------------------
  // Per-part capsules laid over the same skeleton the fighter model is animated with
  // (RH.skeleton, src/skeleton.js), so what you see is what you hit in every pose.
  // kind: 'head' takes the weapon's headshot multiplier, 'limb' takes LIMB_MULT, 'body' takes 1.
  const LIMB_MULT = 0.75;
  // name, joint a, joint b, radius (sim units, 40 = 1 m), kind.
  // Torso parts are crosswise capsules (shoulder to shoulder, hip to hip) so the chest
  // is wide but not deep, like the model. Their ends are built in buildHitboxes.
  const HIT_PARTS = [
    ['head', 'head', 'head', 5.9, 'head'],
    ['neck', 'neck', 'headBase', 3.4, 'body'],
    ['chest', 'chestL', 'chestR', 6.6, 'body'],
    ['belly', 'bellyL', 'bellyR', 6.1, 'body'],
    ['pelvis', 'pelvisL', 'pelvisR', 6.2, 'body'],
    ['thighL', 'hipL', 'kneeL', 4.6, 'limb'],
    ['thighR', 'hipR', 'kneeR', 4.6, 'limb'],
    ['shinL', 'kneeL', 'soleL', 3.7, 'limb'],
    ['shinR', 'kneeR', 'soleR', 3.7, 'limb'],
    ['footL', 'heelL', 'toeL', 2.6, 'limb'],
    ['footR', 'heelR', 'toeR', 2.6, 'limb'],
    ['armL', 'shoulderL', 'elbowL', 3.5, 'limb'],
    ['armR', 'shoulderR', 'elbowR', 3.5, 'limb'],
    ['forearmL', 'elbowL', 'wristL', 3.1, 'limb'],
    ['forearmR', 'elbowR', 'wristR', 3.1, 'limb'],
  ];
  // Everything above fits inside this upright cylinder around the player (broad phase),
  // a full running stride with the toe out in front included, and the toes of a fighter lying flat.
  const NO_SHOTS = [];
  const HIT_REACH = 60; // diving in the cinema's flood the feet trail furthest

  // Joint positions as [x, y, z]; accepts {x,y,z} or arrays from the skeleton module.
  const jx = (j) => (j.x !== undefined ? j.x : j[0]);
  const jy = (j) => (j.y !== undefined ? j.y : j[1]);
  const jz = (j) => (j.z !== undefined ? j.z : j[2]);

  // Fallback skeleton following the shared contract, used only if src/skeleton.js is missing.
  function fallbackPose(p) {
    const a = p.aim || 0, q = p.pitch || 0, c = Math.cos(a), s = Math.sin(a);
    const speed = Math.min(1, RH.hypot(p.vx || 0, p.vy || 0) / SPEED), ph = ((p.walk || 0) / 62) * Math.PI;
    const swing = p.ground === false ? 0.4 : Math.sin(ph) * speed;
    const P = (f, l, u) => [p.x + c * f - s * l, p.y + s * f + c * l, p.z + u];
    const cq = Math.cos(q), sq = Math.sin(q);
    // Arms pivot about the shoulders with the pitch.
    const arm = (f, l, u) => { const du = u - 58; return P(f * cq - du * sq, l, 58 + f * sq + du * cq); };
    return {
      pelvis: P(0, 0, 40), chest: P(0, 0, 52), neck: P(sq * 1.5, 0, 61), head: P(sq * 4, 0, 67 - Math.abs(sq) * 0.6),
      hipL: P(0, 4.5, 38), hipR: P(0, -4.5, 38),
      kneeL: P(swing * 7, 4.5, 20), kneeR: P(-swing * 7, -4.5, 20),
      ankleL: P(swing * 11, 4.5, 4), ankleR: P(-swing * 11, -4.5, 4),
      shoulderL: P(0, 8.5, 58), shoulderR: P(0, -8.5, 58),
      elbowL: arm(9, 7, 48), elbowR: arm(4, -11, 47),
      wristL: arm(19, 1, 53), wristR: arm(13, -4, 51),
    };
  }

  // Fills out[] (reused) with {part, kind, r, ax..bz} capsules for player p.
  // skel: optional reusable RH.skeleton.create() record.
  function buildHitboxes(p, out, skel) {
    out = out || [];
    if (p.goo > 0 && p.alive && RH.gooBoxes) return RH.gooBoxes(p, out);
    const S = RH.skeleton;
    let J = S && S.pose && p.alive ? S.pose(p, skel || S.create()) : null;
    if (!J || !J.alive) J = fallbackPose(p);
    const g = (n) => J[n];
    const V = {};
    const put = (n, x, y, z) => { V[n] = [x, y, z]; };
    const cp = (n, j) => put(n, jx(j), jy(j), jz(j));
    for (const n of ['head', 'neck', 'hipL', 'hipR', 'kneeL', 'kneeR', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR']) cp(n, g(n));
    const head = V.head, neck = V.neck, chest = g('chest'), pelvis = g('pelvis');
    // Lower end of the neck capsule: where the head sphere starts, along neck -> head.
    put('headBase', neck[0] + (head[0] - neck[0]) * 0.45, neck[1] + (head[1] - neck[1]) * 0.45, neck[2] + (head[2] - neck[2]) * 0.45);
    // Shins run from knee to the sole: carry the ankle down by its height above the floor.
    for (const side of ['L', 'R']) {
      const k = V['knee' + side], an = g('ankle' + side);
      const ax = jx(an), ay = jy(an), az = jz(an);
      const dx = ax - k[0], dy = ay - k[1], dz = az - k[2], len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const ext = 1.4 / len;
      put('sole' + side, ax + dx * ext, ay + dy * ext, az + dz * ext);
      // Foot: from just behind the ankle, low, to the toe.
      const toe = g('toe' + side);
      if (toe) {
        const tx = jx(toe), ty = jy(toe), tz = jz(toe);
        put('toe' + side, tx, ty, Math.max(tz, az - 1.2));
        put('heel' + side, ax - (tx - ax) * 0.15, ay - (ty - ay) * 0.15, az - 1.2);
      } else { put('toe' + side, ax, ay, az); put('heel' + side, ax, ay, az); }
    }
    // Torso: crosswise capsules. Side axis from the shoulders for the chest, from the hips below.
    const sL = V.shoulderL, sR = V.shoulderR, hL = V.hipL, hR = V.hipR;
    const side = (A, B) => { const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], l = Math.sqrt(x * x + y * y + z * z) || 1; return [x / l, y / l, z / l]; };
    const ss = side(sL, sR), hs = side(hL, hR), bs = side([0, 0, 0], [ss[0] + hs[0], ss[1] + hs[1], ss[2] + hs[2]]);
    const cx = jx(chest), cy = jy(chest), cz = jz(chest), px = jx(pelvis), py = jy(pelvis), pz = jz(pelvis);
    const mid = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    const sm = mid(sL, sR, 0.5), hm = mid(hL, hR, 0.5);
    const across = (n, c, ax, half) => { put(n + 'L', c[0] - ax[0] * half, c[1] - ax[1] * half, c[2] - ax[2] * half); put(n + 'R', c[0] + ax[0] * half, c[1] + ax[1] * half, c[2] + ax[2] * half); };
    across('chest', mid([cx, cy, cz], sm, 0.42), ss, 4.6);
    across('belly', mid([px, py, pz], [cx, cy, cz], 0.5), bs, 3.4);
    across('pelvis', mid([px, py, pz], hm, 0.4), hs, 3.6);
    for (let i = 0; i < HIT_PARTS.length; i++) {
      const d = HIT_PARTS[i], A = V[d[1]], B = V[d[2]];
      const o = out[i] || (out[i] = {});
      o.part = d[0]; o.kind = d[4]; o.r = d[3];
      o.ax = A[0]; o.ay = A[1]; o.az = A[2]; o.bx = B[0]; o.by = B[1]; o.bz = B[2];
    }
    out.length = HIT_PARTS.length;
    return out;
  }

  // Player fields the pose depends on; the cached hitboxes are rebuilt when any changes.
  // (Those of them that lie between two moments kept, see ghost.)
  const MIXED = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'walk', 'low', 'pitch'];
  const HB_KEYS = ['x', 'y', 'z', 'aim', 'pitch', 'walk', 'stride', 'vx', 'vy', 'vz', 'ground', 'ads', 'dashT', 'recoil', 'reload', 'alive', 'low', 'stance', 'stanceN', 'swim', 'inv', 'goo', 'gooOut'];

  // Damage scale for a part kind; headMult is the weapon's headshot multiplier.
  const partMult = (kind, headMult) => (kind === 'head' ? headMult : kind === 'limb' ? LIMB_MULT : 1);

  // Nearest capsule a segment enters: {t, part, kind, x, y, z} or null.
  // inflate grows every capsule (projectile radius). Broad phase: the upright reach cylinder.
  // game, when given, keeps a shot's slack from reaching through a wall: a part that is only grazed
  // (the path misses the part itself) counts only if nothing solid stands between the path and it.
  function hitboxRay(p, boxes, x1, y1, z1, x2, y2, z2, inflate, game) {
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
    let best = null, bt = Infinity;
    for (const o of boxes) {
      const t = RH.segCapsule(x1, y1, z1, dx, dy, dz, o.ax, o.ay, o.az, o.bx, o.by, o.bz, o.r + inflate);
      if (!(t >= 0 && t < bt)) continue;
      if (game && inflate > 0) {
        const px = x1 + dx * t, py = y1 + dy * t, pz = z1 + dz * t;
        const ex = o.bx - o.ax, ey = o.by - o.ay, ez = o.bz - o.az, ee = ex * ex + ey * ey + ez * ez;
        const u = ee > 1e-9 ? RH.clamp(((px - o.ax) * ex + (py - o.ay) * ey + (pz - o.az) * ez) / ee, 0, 1) : 0;
        const qx = o.ax + ex * u - px, qy = o.ay + ey * u - py, qz = o.az + ez * u - pz;
        const d = Math.sqrt(qx * qx + qy * qy + qz * qz);
        if (d > o.r) {
          // To the skin of the part, on the side facing the path.
          const k = (d - o.r) / d;
          const w = game.raycast3(px, py, pz, px + qx * k, py + qy * k, pz + qz * k);
          if (w && w.t < 0.999) continue;
        }
      }
      bt = t; best = o;
    }
    if (!best) return null;
    return { t: bt, part: best.part, kind: best.kind, head: best.kind === 'head', x: x1 + dx * bt, y: y1 + dy * bt, z: z1 + dz * bt };
  }

  // Distance from a point to the body surface and the nearest point on it.
  function hitboxDist(boxes, x, y, z) {
    let bd = Infinity, bo = null;
    for (const o of boxes) {
      const d = Math.sqrt(RH.pointSegDist2(x, y, z, o.ax, o.ay, o.az, o.bx, o.by, o.bz)) - o.r;
      if (d < bd) { bd = d; bo = o; }
    }
    // Also the middle of that part, so a blast can check nothing solid is in the way.
    return { d: Math.max(0, bd), part: bo && bo.part, x: bo ? (bo.ax + bo.bx) / 2 : x, y: bo ? (bo.ay + bo.by) / 2 : y, z: bo ? (bo.az + bo.bz) / 2 : z };
  }

  // Plumb's bob as it is drawn (src/plumb.js), for shots: one of its two points, [from, to, half its width] from the
  // middle out. The one that shows which way is down is at full length, both of them in the split, the other short.
  const BOB_FIT = [[0, 10, 34], [10, 20, 28], [20, 30, 19], [30, 42, 12.5], [42, 54, 7], [54, 78, 3.5]];
  // How long a pull of the trigger is remembered: for people longer with a slow gun, so a click a bit early still counts.
  const fireBuffer = (p, type) => (p.assist ? RH.clamp(0.35 * WEAPONS[type].rate, FIRE_BUFFER, 0.3) : FIRE_BUFFER);

  // Two rolls within a square, made into a spot in the circle inside it, more often near the middle.
  const inCircle = (a, b, r) => {
    if (!(r > 0)) return [a, b];
    const l = r * Math.pow(Math.abs(b / r), 0.7), c = a / r * Math.PI;
    return [Math.cos(c) * l, Math.sin(c) * l];
  };

  const blankInput = () => ({ mx: 0, my: 0, aim: 0, pitch: 0, fire: false, ads: false, dash: false, jump: false, swap: false, reload: false, cycle: false, slot1: false, slot2: false, stance: false });

  // True when a line on the floor plan certainly passes box b by: all of it to one side, or all four corners of the
  // box on one side of the line.
  function misses(x1, y1, x2, y2, b) {
    if ((x1 < b[0] && x2 < b[0]) || (x1 > b[2] && x2 > b[2]) || (y1 < b[1] && y2 < b[1]) || (y1 > b[3] && y2 > b[3])) return true;
    const dx = x2 - x1, dy = y2 - y1, m = ((b[0] + b[2]) / 2 - x1) * dy - ((b[1] + b[3]) / 2 - y1) * dx;
    const r = ((b[2] - b[0]) / 2 + 0.01) * (dy < 0 ? -dy : dy) + ((b[3] - b[1]) / 2 + 0.01) * (dx < 0 ? -dx : dx);
    return m > r || m < -r;
  }

  class Game {
    constructor(arena, opts) {
      opts = opts || {};
      this.arena = arena;
      // The map where gravity turns over (src/gravity.js), or null: down is down.
      this.plumb = arena.plumb || null;
      // The map in the clouds (src/sky.js), or null: floors are hard.
      this.sky = (this.skyMove && arena.sky) || null;
      this.seed = opts.seed || 1234;
      this.rand = RH.rng(this.seed);
      // Who plays whom: each seat gets one of the three fighters at random every match (its own
      // dice, so the rest of the match rolls the same; online guests are told the host's roll).
      {
        const pick = RH.rng((this.seed ^ 0x5bd1e995) >>> 0);
        this.chars = Array.isArray(opts.chars) && opts.chars.length ? opts.chars.map((c) => RH.clamp(c | 0, 0, 2)) : [0, 1, 2, 3].map(() => Math.floor(pick() * 3) % 3);
      }
      // 2 to 4 fighters, everyone against everyone. The target score grows a little with the crowd.
      const count = RH.clamp(Math.floor(opts.count) || 2, 2, 4);
      this.toWin = opts.sandbox ? 99999 : opts.toWin || toWinFor(count);
      this.time = 0;
      this.over = false;
      // How hard the map's boss hits: 'easy', 'normal', 'hard' or 'extreme' (src/boss.js).
      this.boss = RH.BOSS ? RH.BOSS.level(opts.boss) : 'hard';
      if (this.bossUse) this.bossUse();
      this.airMax = RH.tide ? RH.tide.AIR : 9;
      this.winner = -1;
      this.events = [];
      this.noises = [];
      this.projectiles = [];
      this.pending = [];
      this.crates = arena.crates.map((c) => Object.assign({}, c));
      this.barrels = arena.barrels.map((c) => Object.assign({}, c));
      // The rules of the room (src/game.js). guns: 'all', 'plain' (nothing above rare, no Knol) or 'none' (the sidearm and
      // what health there is); drums: which ones burn, 'some', 'all' or 'none'; machines: see src/vehicles.js.
      this.guns = opts.guns === 'plain' || opts.guns === 'none' ? opts.guns : 'all';
      this.drums = opts.drums || 'some';
      this.machines = opts.machines || 'all';
      if (this.drumsInit) this.drumsInit(this.seed);
      this.worldVersion = 0;
      if (this.makesInit) this.makesInit(this.seed);
      // Medkits and the Knol have spots of their own; everything else is the rotation's (src/rotation.js).
      this.pickups = arena.pickups.filter((p) => (p.item === 'knol' && this.guns === 'all') || p.item === 'medkit').map((p, i) => {
        const wait = p.item === 'knol' ? 6 : 0;
        return { id: i, x: p.x, y: p.y, z: p.z || 0, item: p.item, side: p.side, loot: false, center: false, active: !wait, timer: wait, wait, dropped: false, ammo: null, up: p.up ? 1 : 0, v: 0 };
      });
      const sky = this.guns === 'none' ? [] : this.plumb ? this.plumbSky() : this.skySpots(arena);
      this.rotation = new RH.Rotation(this, {
        count, sky, guns: this.guns, before: opts.before, ban: this.plumb ? RH.PLUMB_BAN : null, must: arena.vehicles && arena.vehicles.length ? ['launcher'] : null,
        make: this.makeOf ? (item) => this.makeOf(item) : null,
      });
      this.nextPickupId = this.pickups.length;
      this.placeSky(sky);
      // A map without a table keeps an idle one that never turns, so readers need no checks.
      this.turntable = { angle: 0, from: 0, to: 0, state: 'idle', t: arena.turntable ? arena.turntable.period : Infinity, turns: 0 };
      this.deck = RH.deckObstacles(arena, 0);
      this.roofs = arena.roofs || [];
      this.ladders = arena.ladders || [];
      this.players = Array.from({ length: count }, (_, id) => ({
        id, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, aim: 0, pitch: 0, hp: 100, alive: false, respawn: 0, score: 0,
        weapon: null, cool: 0, charge: 0, spin: 0, dashT: 0, dashCd: 0, dashX: 0, dashY: 0, invuln: 0, ground: true,
        swapHeld: false, dashHeld: false, jumpHeld: false, reloadHeld: false, cycleHeld: false, ads: 0, bloom: 0, punchP: 0, punchY: 0, shots: 0, reload: 0, pistolMag: 12, blaster: false, blastCool: 0, blastTotal: 8, rewarded: false, walk: 0, stride: 0, recoil: 0, flash: 0, lastHit: -9, shotAt: -9, input: blankInput(),
        fireHeld: false, fireBuf: 0, pulled: false, assist: 0, jumpBuf: 0, coyote: 0, lastHitHead: false, dealt: null, stun: 0, blind: 0, hand: 0, dance: 0, danceLen: 0, danceMove: 0, bone: 0, boneLen: 0, goo: 0, gooLen: 0, gooOut: 0, muck: 0, muckT: 0, pv: 0,
        slots: [null, null], active: 0, switchAt: -9, slot1Held: false, slot2Held: false,
        slow: 0, boost: 0, storm: 0, stormCd: 0, stormHeld: false, tp: 0, tpCd: 0, tpHeld: false, jet: 0, jetOn: false, jetPuff: 0, dashV0: 0, selfFly: false, linkT: 0, linkBy: -1, linkHits: 0, flyT: 0, fx0: 0, fy0: 0, fz0: 0, fx1: 0, fy1: 0, lag: 0,
        veh: -1, chute: 0, chuteT: 0, seatT: 0, hitBy: -1, hitByT: -99,
        bleedT: 0, bleedBy: -1, bleedTick: 0,
        stance: 0, stanceDir: 1, stanceHeld: false, low: 0, stanceN: 0,
        // Water (the cinema's flood, src/tide.js): seconds of breath, swimming, feet wet.
        air: this.airMax, swim: false, wet: false,
        // 1 while down is up for this one (Plumb, src/gravity.js): z is still where the feet are, the head is below them.
        inv: 0,
        ladder: -1, ladderYaw: 0, ladderTop: 0, ladderCd: 0, mantle: 0, mantleDir: 0, mtx0: 0, mty0: 0, mtz0: 0, mtx1: 0, mty1: 0, mtz1: 0,
      }));
      // Machines to drive and fly (the army base; src/vehicles.js).
      if (this.vehInit) this.vehInit();
      // Everyone opens on their own spot: two sides to start on, each spot used once while any is free.
      this.used = [];
      for (const p of this.players) this.spawn(p, p.id % 2);
      this.used = null;
      // Sandbox (a hidden menu mode for testing): player 0 cannot be hurt, never runs dry, and every gun,
      // the Knol and a medkit lie in a grid in front of the spawn, refilling within a second of being taken.
      this.sandbox = !!opts.sandbox;
      // Threats a match can be played without: the Leader (Army base) and the yard's traps (Roundhouse).
      this.noLeader = opts.leader === false;
      this.noHazards = opts.hazards === false;
      // ...and the night ferry (Cinema, src/tide.js).
      this.noTide = opts.tide === false;
      // ...and gravity's own moods (Plumb, src/gravity.js).
      this.noGravity = opts.gravity === false;
      // ...and the spirit over Cloudhouse (src/spirit.js).
      this.noSpirit = opts.spirit === false;
      if (this.sandbox) this.stockSandbox();
    }

    // Sky spots: a few high tops on each side (copied to the other side like everything else) get a
    // loot spot each, out of reach of a plain jump: up to 273 with the Spring Boots, any height with a jetpack.
    // Returns them as pairs: [[here, its copy], ...].
    skySpots(arena) {
      const mirror = arena.symmetry === 'mirror', big = arena.w > 5000;
      const copy = (q) => (mirror ? { x: -q.x, y: q.y, z: q.z } : { x: -q.x, y: -q.y, z: q.z });
      // Indoors a top counts only with a body's room (and some) under the ceiling over it.
      const cands = [], roofs = (arena.roofs || []).filter((r) => !r.ceiling);
      const covered = (x, y, h, self) => arena.statics.some((o) => o !== self && !o.bound && (o.height || 0) > h - 4 &&
        (o.circle ? RH.hypot(x - o.x, y - o.y) < o.r + 20 : RH.pointInPts(x, y, o.pts)));
      for (const o of arena.statics) {
        if (o.bound || o.side !== 0 || o.base > 0 || o.walk || !(o.height > 100 && o.height <= 245)) continue;
        if (o.circle ? o.r < 22 : Math.min(o.w, o.h) < 30) continue;
        if (RH.ceilingAt(arena, o.x, o.y) - o.height < 96) continue;
        if (covered(o.x, o.y, o.height, o) || roofs.some((r) => RH.roofTop(r, o.x, o.y) !== null)) continue;
        cands.push({ x: o.x, y: o.y, z: o.height, w: o.circle ? o.r * 2 : Math.min(o.w, o.h) });
      }
      for (const r of roofs) {
        const x = r.x0 + (r.x1 - r.x0) * 0.3, y = r.h1 > r.h0 ? r.y1 - 4 : r.y0 + 4;
        const z = RH.roofTop(r, x, y);
        if (x < -20 && z !== null && z <= 255) cands.push({ x, y, z, w: 60 });
      }
      // Bigger, higher tops first, shuffled a little; spaced apart and clear of their own copy.
      for (const c of cands) c.score = Math.min(c.w, 120) + c.z * 0.3 + this.rand() * 90;
      cands.sort((a, b) => b.score - a.score);
      const want = big ? 4 : 3, gap = big ? 1400 : 380, picked = [];
      for (const c of cands) {
        if (picked.length >= want) break;
        const m = copy(c);
        if (RH.hypot(c.x - m.x, c.y - m.y) < gap * 0.6) continue;
        if (picked.some((o) => RH.hypot(o.x - c.x, o.y - c.y) < gap || RH.hypot(o.x - m.x, o.y - m.y) < gap)) continue;
        picked.push(c);
      }
      return picked.map((c) => [c, copy(c)]);
    }

    placeSky(pairs) {
      for (const pair of pairs) {
        const item = this.rotation.high(), a = this.pickups.length;
        pair.forEach((q, side) => this.pickups.push({ id: this.nextPickupId++, x: q.x, y: q.y, z: q.z, up: q.up ? 1 : 0, sky: true, item, side, loot: false, center: false, active: true, timer: 0, wait: 0, dropped: false, ammo: null }));
        this.pickups[a].pair = this.pickups[a + 1].id;
        this.pickups[a + 1].pair = this.pickups[a].id;
      }
    }

    stockSandbox() {
      const me = this.players[0];
      // A gallery in the order of the rarity ladder, nearest row first.
      const rows = [
        ['smg', 'shotgun', 'revolver', 'ar', 'rifle', 'burst', 'crossbow', 'bottle', 'medkit'],
        ['launcher', 'mini', 'drek', 'boots', 'jetpack', 'boogie', 'storm', 'stay', 'tp'],
        ['quad', 'meeuw', 'yeet', 'ray', 'groen', 'smile', 'bone', 'knol'],
      ];
      const GAP = 120, ROW = 130, NEAR = 190, MIN = 100;
      // A spot is free when nothing pushes a body standing there (walls, props, the pit, machines).
      const free = (x, y) => { const q = { x, y, z: 0, veh: -1 }; this.collide(q); return RH.hypot(q.x - x, q.y - y) < 1; };
      const slots = (aim) => {
        const fx = Math.cos(aim), fy = Math.sin(aim), sx = -fy, sy = fx, out = [];
        rows.forEach((row, r) => row.forEach((item, c) => {
          const off = (c - (row.length - 1) / 2) * GAP;
          out.push({ item, x: me.x + fx * (NEAR + r * ROW) + sx * off, y: me.y + fy * (NEAR + r * ROW) + sy * off });
        }));
        return out;
      };
      // Face the way with the most room: the heading where the fewest slots would be blocked.
      let best = me.aim, bestBlocked = Infinity;
      for (let k = 0; k < 16; k++) {
        const aim = me.aim + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
        const blocked = slots(aim).filter((q) => !free(q.x, q.y)).length;
        if (blocked < bestBlocked) { bestBlocked = blocked; best = aim; }
        if (!blocked) break;
      }
      me.aim = best;
      const placed = [];
      for (const q of slots(best)) {
        // The slot itself if it is free, else the nearest free spot that keeps its distance from the rest.
        let at = null, bd = Infinity;
        for (let dx = -480; dx <= 480 && bd > 0; dx += 40) {
          for (let dy = -480; dy <= 480; dy += 40) {
            const d = dx * dx + dy * dy, x = q.x + dx, y = q.y + dy;
            if (d >= bd || !free(x, y)) continue;
            if (placed.some((o) => RH.hypot(o.x - x, o.y - y) < MIN) || RH.hypot(me.x - x, me.y - y) < 110) continue;
            at = { x, y }; bd = d;
          }
        }
        if (!at) continue;
        placed.push(at);
        this.pickups.push({ id: this.nextPickupId++, x: at.x, y: at.y, item: q.item, side: 0, loot: false, center: false, active: true, timer: 0, wait: 0, dropped: false, ammo: null, sandbox: true });
      }
    }

    // The other fighters, alive or not.
    foesOf(id) { return this.players.filter((q) => q.id !== id); }

    emit(type, data) { data.type = type; this.events.push(data); }
    // Things an opponent could hear.
    noise(x, y, from, loud) { this.noises.push({ x, y, from, loud, t: this.time }); }

    weaponOf(p) { return heldType(p); }

    // Rounds loaded in whatever is in hand.
    loaded(p) { return p.weapon ? p.weapon.mag : p.pistolMag; }

    // How far shots can stray right now.
    spreadOf(p) {
      const w = WEAPONS[heldType(p)];
      const speed = Math.min(1, RH.hypot(p.vx, p.vy) / SPEED);
      // Standing still and aimed is where shots go true; the first shot after a pause is the truest.
      const still = speed < 0.2 && p.ground;
      const base = (w.hip * 0.8 + (w.aim - w.hip * 0.8) * p.ads) * (still && p.shots === 0 ? 0.55 : still ? 0.85 : 1) * lowLerp(STANCE_AIM, p.low);
      // Dazzled by a Fles-Beng: shots reel about.
      const reel = (p.blind > 0 ? Math.min(0.09, p.blind * 0.03) : 0) + (this.hz && this.hz.tremor > 0 ? this.hz.tremorK * 0.018 : 0);
      if (!p.assist) return base + w.move * 0.75 * Math.pow(speed, 1.3) * (1 - p.ads * 0.45) + (p.ground || p.soft > 0 ? 0 : 0.025) + (p.jetOn ? JET_SPREAD : 0) + p.bloom * 0.8 * (1 - p.ads * 0.35) + reel;
      // In a person's hands (src/aim.js): less of it all, and with the sights up running hardly matters.
      return (base + w.move * 0.75 * Math.pow(speed, 1.3) * (1 - p.ads * 0.9) + (p.ground || p.soft > 0 ? 0 : 0.025) + p.bloom * 0.8 * (1 - p.ads * 0.35)) * RH.AIM.stray(heldType(p), p.ads) + (p.jetOn ? JET_SPREAD : 0) + reel;
    }

    startReload(p) {
      const type = heldType(p), w = WEAPONS[type];
      if (!w.mag || p.reload > 0) return;
      if (this.loaded(p) >= Math.min(w.mag, p.weapon ? p.weapon.ammo : w.mag)) return;
      p.reload = w.reload;
      this.emit('reload', { x: p.x, y: p.y, z: p.z, id: p.id, weapon: type });
      this.noise(p.x, p.y, p.id, 420);
    }

    solids() { if (this.plumb) return this.plumbSolids(); return this._solids || (this._solids = (this.shipStatics || this.arena.statics).concat(this.crates, this.barrels, this.shipSolids || NO_SHOTS)); }

    // What stops a shot or a look: the solids, but those that are drawn slimmer than the box that stops feet come
    // in the parts they are drawn in (src/fits.js, cut from the drawing by tools/fit.js). of: the solid a part is of.
    barriers() {
      const S = this.solids(), kept = this._bars || (this._bars = new WeakMap());
      let out = kept.get(S);
      if (!out) {
        const F = (RH.FITS && RH.FITS[this.arena.theme]) || {};
        out = [];
        for (const o of S) {
          if (o.twin) { out.push(o); continue; }
          if (o.kind === 'bob') { out.bob = [1, -1].flatMap((side) => BOB_FIT.map(([lo, hi, r]) => ({ kind: 'bob', circle: true, r, lo, hi, side, x: NaN, y: 0, base: 0, height: 0, bbox: [0, 0, 0, 0], of: o }))); out.push(...out.bob); continue; }
          const fit = F[RH.fitKey(o)];
          if (!fit) { out.push(o); continue; }
          for (const [lo, hi, q] of fit) {
            const pts = [];
            for (let i = 0; i < q.length; i += 2) pts.push([o.x + q[i], o.y + q[i + 1]]);
            const e = Object.assign({}, o, { circle: false, pts, base: lo, height: hi, of: o });
            e.bbox = RH.bboxOf(e);
            out.push(e);
          }
        }
        kept.set(S, out);
      }
      if (out.bob) {
        const o = out.bob[0].of, e0 = out.bob[0], split = !!this.gravState().split;
        if (e0.x !== o.x || e0.y !== o.y || out.bobAt !== o.base || out.bobSplit !== split) for (const e of out.bob) {
          const long = RH.gravity.bobPoint(o.base + RH.gravity.BOB.half, split, e.side), mid = o.base + RH.gravity.BOB.half;
          out.bobAt = o.base; out.bobSplit = split;
          e.x = o.x; e.y = o.y; e.base = mid + (e.side > 0 ? e.lo : -e.hi) * long; e.height = mid + (e.side > 0 ? e.hi : -e.lo) * long; e.bbox = [e.x - e.r, e.y - e.r, e.x + e.r, e.y + e.r]; }
      }
      return out;
    }

    floorBelow(x, y) {
      if (this.plumb) return VOID;
      const def = this.arena.turntable;
      if (!def || RH.hypot(x, y) >= def.radius) return 0;
      return RH.onDeck(def, x, y, this.turntable.angle, 0) ? 0 : -PIT_DEPTH;
    }

    // Nearest thing a line through the air runs into: {t, nx, ny, o, part} (o is null for the floor; part: the part of
    // o it met, see barriers). skip: what it may pass through, solids or parts.
    // near: only these solids are looked at (many lines about one spot: gooNear, src/groene.js).
    raycast3(x1, y1, z1, x2, y2, z2, skip, near) {
      let best = null;
      const dz = z2 - z1;
      // Shot blockers (arena.shots) stop lines of fire and sight but never feet.
      const lists = near ? [near] : [this.barriers(), this.deck, this.arena.shots || NO_SHOTS];
      for (let l = 0; l < lists.length; l++) {
        const list = lists[l];
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          if (o.dead || misses(x1, y1, x2, y2, o.bbox) || (skip && (skip.has(o) || (o.of && skip.has(o.of))))) continue;
          // (A line that starts within a part, up against a leaning trunk say, is not stopped by it.)
          if (o.of && (o.of.dead || (z1 >= o.base && z1 <= o.height && (o.circle ? RH.hypot(x1 - o.x, y1 - o.y) < o.r : RH.pointInPts(x1, y1, o.pts))))) continue;
          const h = RH.segHit(x1, y1, x2, y2, o);
          if (!h) continue;
          const z = z1 + dz * h.t, lo = o.base > 0 ? o.base : -Infinity;
          let c = z <= o.height && z >= lo ? { t: h.t, nx: h.nx, ny: h.ny, o } : null;
          // Through the top or the bottom: a falling line can land on the top, a rising one can
          // strike the underside of something raised (a lintel). Checked even when a side is hit:
          // a line that starts above the thing (a long step) meets the top before the far side.
          const face = dz < 0 ? o.height : dz > 0 && o.base > 0 ? o.base : null;
          if (face !== null) {
            const t = (face - z1) / dz;
            if (t >= 0 && t <= 1 && (!c || t < c.t)) {
              const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
              if (o.circle ? RH.hypot(px - o.x, py - o.y) <= o.r : RH.pointInPts(px, py, o.pts)) c = { t, nx: 0, ny: 0, o, top: dz < 0, under: dz > 0 };
            }
          }
          if (c && (!best || c.t < best.t)) best = c;
        }
      }
      if (best) { best.part = best.o; if (best.o.of) best.o = best.o.of; }
      // Pitched roofs are thin sheets: a line through one stops on it, from above (top) or below.
      const roofs = this.roofs || NO_SHOTS;
      for (let i = 0; i < roofs.length; i++) {
        const r = roofs[i], k = (r.h1 - r.h0) / (r.y1 - r.y0), dy = y2 - y1;
        const f0 = z1 - (r.h0 + k * (y1 - r.y0)), fd = dz - k * dy;
        if (fd > -1e-9 && fd < 1e-9) continue;
        const t = -f0 / fd;
        if (t < 0 || t > 1 || (best && t >= best.t)) continue;
        if (RH.roofTop(r, x1 + (x2 - x1) * t, y1 + dy * t) === null) continue;
        best = { t, nx: 0, ny: 0, o: null, roof: r, top: f0 > 0, under: f0 <= 0 };
      }
      if (dz < 0) {
        const level = this.floorBelow(x2, y2);
        if (z2 < level) {
          const t = RH.clamp((level - z1) / dz, 0, 1);
          if (!best || t < best.t) best = { t, nx: 0, ny: 0, o: null };
        }
      }
      return best;
    }

    clear3(x1, y1, z1, x2, y2, z2) {
      const h = this.raycast3(x1, y1, z1, x2, y2, z2);
      return !h || h.t > 0.999;
    }

    // Eye-height line across the floor, used for tactics.
    // plane: that height for someone standing on the ceiling (Plumb), set while his bot thinks.
    // The same answer as clear3 gives, without looking for the nearest thing: the first one in the way will do. A
    // bot weighing a long way across the base asks this thousands of times.
    lineClear(x1, y1, x2, y2) {
      const z = this.plane || EYE;
      for (let l = 0; l < 3; l++) {
        const list = l === 0 ? this.barriers() : l === 1 ? this.deck : this.arena.shots || NO_SHOTS;
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          if (o.dead || (o.of && o.of.dead) || z > o.height || (o.base > 0 && z < o.base) || misses(x1, y1, x2, y2, o.bbox)) continue;
          const h = RH.segHit(x1, y1, x2, y2, o);
          if (h && h.t <= 0.999) return false;
        }
      }
      if (this.roofs && this.roofs.length) return this.clear3(x1, y1, z, x2, y2, z);
      return true;
    }
    // lineClear from one spot to many: what stands about it is sorted by direction once, and each question then looks
    // only at what lies that way and no further off. For use at once, while nothing moves.
    lookout(x1, y1) {
      const z = this.plane || EYE, N = 256, way = Array.from({ length: N }, () => []), per = N / RH.TAU;
      for (const list of [this.barriers(), this.deck, this.arena.shots || NO_SHOTS]) for (const o of list) {
        if (o.dead || (o.of && o.of.dead) || z > o.height || (o.base > 0 && z < o.base)) continue;
        const b = o.bbox, dx = Math.max(b[0] - x1, 0, x1 - b[2]), dy = Math.max(b[1] - y1, 0, y1 - b[3]), e = { o, near: RH.hypot(dx, dy) - 1 };
        if (e.near < 1) { for (const w of way) w.push(e); continue; }
        // The corners as seen from here, measured from the middle: never more than half a turn apart.
        const mid = Math.atan2((b[1] + b[3]) / 2 - y1, (b[0] + b[2]) / 2 - x1);
        let lo = 0, hi = 0;
        for (let c = 0; c < 4; c++) { const a = RH.wrapAngle(Math.atan2(b[c & 1 ? 1 : 3] - y1, b[c & 2 ? 0 : 2] - x1) - mid); if (a < lo) lo = a; if (a > hi) hi = a; }
        for (let i = Math.floor((mid + lo) * per - 0.01), n = Math.floor((mid + hi) * per + 0.01); i <= n; i++) way[((i % N) + N) % N].push(e);
      }
      for (const w of way) w.sort((a, b) => a.near - b.near);
      const roofs = this.roofs && this.roofs.length;
      return (x2, y2) => {
        const w = way[((Math.floor(Math.atan2(y2 - y1, x2 - x1) * per) % N) + N) % N], far = RH.hypot(x2 - x1, y2 - y1);
        for (let i = 0; i < w.length && w[i].near <= far; i++) {
          if (misses(x1, y1, x2, y2, w[i].o.bbox)) continue;
          const h = RH.segHit(x1, y1, x2, y2, w[i].o);
          if (h && h.t <= 0.999) return false;
        }
        return roofs ? this.clear3(x1, y1, z, x2, y2, z) : true;
      };
    }

    raycast(x1, y1, x2, y2) { const z = this.plane || EYE; return this.raycast3(x1, y1, z, x2, y2, z); }

    // Face the most open way out, leaning towards the middle of the yard.
    outlook(x, y) {
      const home = Math.atan2(-y, -x);
      let face = home, best = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = home + (i / 24) * RH.TAU;
        let reach = 900;
        for (const off of [-0.2, 0, 0.2]) {
          const hit = this.raycast(x, y, x + Math.cos(a + off) * 900, y + Math.sin(a + off) * 900);
          if (hit) reach = Math.min(reach, hit.t * 900);
        }
        const v = reach + Math.cos(a - home) * 220;
        if (v > best) { best = v; face = a; }
      }
      return RH.wrapAngle(face);
    }

    spawn(p, forced) {
      const spots = this.plumb ? this.plumbSpawns() : this.arena.spawns;
      let spot;
      if (forced !== undefined) {
        // The opening spawn: a spot on the given side that nobody else started on.
        const used = this.used || [];
        const side = spots.filter((s) => s.side === forced && !used.includes(s));
        const any = spots.filter((s) => !used.includes(s));
        const pool = side.length ? side : any.length ? any : spots;
        spot = pool[Math.floor(this.rand() * pool.length)] || spots[forced % spots.length];
        used.push(spot);
      } else {
        // Respawn: as far from everyone else as it gets, and out of sight of anyone alive.
        const others = this.players.filter((q) => q.id !== p.id);
        const ranked = spots.map((s) => {
          let near = Infinity, seen = false;
          for (const o of others) {
            near = Math.min(near, RH.hypot(s.x - o.x, s.y - o.y));
            if (o.alive && this.lineClear(s.x, s.y, o.x, o.y)) seen = true;
          }
          let v = near === Infinity ? 0 : near;
          if (seen) v -= 900;
          return { s, v: v + this.rand() * 260 };
        }).sort((a, b) => b.v - a.v);
        spot = ranked[0].s;
      }
      if (this.beacons) this.beacons[p.id] = null;
      p.x = spot.x; p.y = spot.y; p.z = 0; p.vx = p.vy = p.vz = 0; p.ground = true; p.soft = p.softT = 0; p.inv = 0; p.lift = 0; p.grip = 0;
      if (spot.up) { p.z = this.plumb.ceil; p.inv = 1; }
      // A spot on a terrace or a cloud: on top of it, not inside (that shoved you clean out of its side).
      else if (!this.plumb) { p.z = this.floorUnder(p.x, p.y, STAND_H); this.collide(p); }
      // In a flood (src/tide.js) you come back afloat, with full lungs.
      p.air = this.airMax; p.swim = p.wet = false;
      if (this.afloat) this.afloat(p);
      p.hp = 100; p.alive = true; p.weapon = null; p.slots = [null, null]; p.active = 0; p.cool = 0.2; p.charge = 0; p.spin = 0;
      p.slow = 0; p.boost = 0; p.storm = 0; p.tp = 0; p.tpCd = 0; p.jet = 0; p.jetOn = false; p.linkT = 0; p.linkBy = -1; p.linkHits = 0; p.flyT = 0; p.selfFly = false;
      p.dashT = 0; p.dashCd = 0; p.invuln = 1.4; p.flash = 0; p.recoil = 0;
      p.ads = 0; p.bloom = 0; p.punchP = 0; p.punchY = 0; p.shots = 0; p.reload = 0; p.pistolMag = WEAPONS.pistol.mag;
      p.blaster = false; p.blastCool = 0; p.blastTotal = 8;
      p.fireBuf = 0; p.semiArmed = false; p.jumpBuf = 0; p.coyote = 0; p.stun = 0; p.blind = 0; p.dance = 0; p.bone = 0; p.goo = 0; p.gooOut = 0; p.muck = 0; p.muckT = 0;
      p.burstN = 0; p.burstT = 0; p.kicks = 0;
      // Which make of sidearm this life comes with.
      p.pv = this.makeOf ? this.makeOf('pistol')[1] : 0;
      p.bleedT = 0; p.bleedBy = -1; p.bleedTick = 0;
      p.fireHeld = !!p.input.fire; p.jumpHeld = !!p.input.jump;
      p.veh = -1; p.chute = 0;
      p.ladder = -1; p.mantle = 0; p.mantleDir = 0; p.ladderCd = 0;
      p.stance = 0; p.stanceDir = 1; p.low = 0; p.stanceHeld = !!p.input.stance;
      if (this.plumb) this.plane = p.inv ? this.plumb.ceil - EYE : 0;
      p.aim = this.outlook(p.x, p.y); p.pitch = 0;
      this.plane = 0;
      p.input.aim = p.aim; p.input.pitch = 0;
      this.emit('spawn', { x: p.x, y: p.y, z: p.z, id: p.id });
    }

    step(dt) {
      if (this.over) return;
      this.time += dt; this.dt = dt;
      if (this.bossUse) this.bossUse();
      if (this.plumb) this.gravSync();
      while (this.noises.length && this.time - this.noises[0].t > 0.6) this.noises.shift();
      this.stepTurntable(dt);
      // Online host: a guest's fighter runs on the guest's own commands (drive, set by src/game.js).
      for (const p of this.players) if (!this.drive || !this.drive(p, dt)) this.stepPlayer(p, dt);
      this.separatePlayers();
      this.record();
      this.stepProjectiles(dt);
      if (this.stepVehicles) this.stepVehicles(dt);
      this.stepClouds(dt);
      this.stepDiscos(dt);
      // Smile Dogs and the bleeding they leave (src/smile.js).
      if (this.stepPets) this.stepPets(dt);
      if (this.stepBleed) this.stepBleed(dt);
      if (this.stepStorm) this.stepStorm(dt);
      this.stepKaahs(dt);
      // Die Groene's goo and the lumps it loses (src/groene.js).
      if (this.stepGoo) this.stepGoo(dt);
      for (let i = this.pending.length - 1; i >= 0; i--) {
        const q = this.pending[i];
        q.t -= dt;
        if (q.t <= 0) { this.pending.splice(i, 1); this.explode(q.x, q.y, q.z, q.radius, q.damage, q.owner); }
      }
      this.stepWorld(dt);
      if (this.stepDrums) this.stepDrums(dt);
      if (this.stepHazards) this.stepHazards(dt);
      if (this.stepLeader) this.stepLeader(dt);
      if (this.stepTide) this.stepTide(dt);
      if (this.plumb) this.stepGravity(dt);
      if (this.stepTp) this.stepTp(dt);
      if (this.stepSpirit) this.stepSpirit(dt);
      // What extreme adds to all of them (src/extreme.js).
      if (this.stepExtreme) this.stepExtreme(dt);
    }

    stepTurntable(dt) {
      const tt = this.turntable, def = this.arena.turntable;
      if (!def) return;
      tt.t -= dt;
      if (tt.state === 'idle' && tt.t <= 0) {
        tt.state = 'warn'; tt.t = TURN_WARN;
        this.emit('ttwarn', { x: 0, y: 0, z: 0 });
      } else if (tt.state === 'warn' && tt.t <= 0) {
        tt.state = 'turn'; tt.t = TURN_TIME;
        // Late in a match the table goes wild: it turns twice as far (see hazards.js).
        const wild = this.tableWild ? this.tableWild() : 1;
        tt.from = tt.angle; tt.to = tt.angle + def.step * wild * Math.PI / 180;
        this.emit('ttstart', { x: 0, y: 0, z: 0 });
      } else if (tt.state === 'turn') {
        const k = RH.clamp(1 - tt.t / TURN_TIME, 0, 1);
        const ease = k * k * (3 - 2 * k);
        const next = RH.lerp(tt.from, tt.to, ease);
        this.rotateDeck(next - tt.angle);
        tt.angle = next;
        this.deck = RH.deckObstacles(this.arena, tt.angle);
        if (tt.t <= 0) {
          // ...and waits less and less between turns.
          tt.state = 'idle'; tt.t = def.period * (this.tableRest ? this.tableRest() : 1); tt.turns++;
          tt.angle = tt.to % Math.PI;
          this.deck = RH.deckObstacles(this.arena, tt.angle);
          this.emit('ttstop', { x: 0, y: 0, z: 0 });
        }
      }
    }

    rotateDeck(da) {
      const def = this.arena.turntable, c = Math.cos(da), s = Math.sin(da), a = this.turntable.angle;
      const carry = (e) => {
        if (RH.hypot(e.x, e.y) > def.radius + 4 || !RH.onDeck(def, e.x, e.y, a, 0)) return false;
        const x = e.x * c - e.y * s;
        e.y = e.x * s + e.y * c;
        e.x = x;
        return true;
      };
      for (const p of this.players) {
        if (p.alive && carry(p)) { p.aim = RH.wrapAngle(p.aim + da); p.input.aim = RH.wrapAngle(p.input.aim + da); p.carried = (p.carried || 0) + da; }
      }
      for (const k of this.pickups) if (k.dropped) carry(k);
      if (this.beacons) for (const b of this.beacons) if (b && carry(b)) b.aim = RH.wrapAngle(b.aim + da);
    }

    stepPlayer(p, dt) {
      const inp = p.input;
      if (!p.alive) {
        p.respawn -= dt;
        if (p.respawn <= 0) this.spawn(p);
        return;
      }
      if (this.sandbox && p.id === 0) {
        // Always topped up: full health, full magazines.
        p.hp = 100;
        for (const w of p.slots) if (w && w.type !== 'knol') { const d = WEAPONS[w.type]; w.ammo = d.ammo; w.mag = d.mag ? Math.min(d.mag, d.ammo) : d.ammo; }
        p.pistolMag = WEAPONS.pistol.mag;
      }
      p.invuln = Math.max(0, p.invuln - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.blind = Math.max(0, p.blind - dt);
      if (p.muckT > 0) { p.muckT = Math.max(0, p.muckT - dt); if (p.muckT <= 0) p.muck = 0; }
      p.dance = Math.max(0, p.dance - dt);
      p.bone = Math.max(0, p.bone - dt);
      p.goo = Math.max(0, p.goo - dt);
      p.slow = Math.max(0, p.slow - dt);
      if (p.linkT > 0) { p.linkT = Math.max(0, p.linkT - dt); if (p.linkT <= 0) { p.linkBy = -1; p.linkHits = 0; } }
      // The lightning cloud answers on foot and in a machine.
      if (this.stormUse) this.stormUse(p, dt);
      // The /tp button: puts it down, or goes back to it (src/tp.js).
      if (this.tpUse) this.tpUse(p, dt);
      // Driving or flying something: the machine does the moving (src/vehicles.js).
      if (p.veh >= 0 && this.stepRider) {
        this.stepRider(p, dt);
        p.stance = 0; p.stanceDir = 1; p.low = 0; p.stanceHeld = !!inp.stance;
        p.fireHeld = !!inp.fire; p.jumpHeld = !!inp.jump; p.dashHeld = inp.dash; p.reloadHeld = inp.reload;
        p.cycleHeld = inp.cycle; p.slot1Held = inp.slot1; p.slot2Held = inp.slot2;
        return;
      }
      // E next to a free machine climbs in.
      if (this.vehTryEnter && !(p.goo > 0) && this.vehTryEnter(p)) { p.swapHeld = inp.swap; return; }
      if (p.chute && this.stepChute) this.stepChute(p, dt);
      // Thrown by a Yaraskyeet: only the eyes move until the landing.
      if (p.flyT > 0) {
        p.stance = 0; p.stanceDir = 1; p.low = 0; p.stanceHeld = !!inp.stance;
        p.aim = inp.aim; p.pitch = RH.clamp(inp.pitch || 0, -1.3, 1.3);
        this.fly(p, dt);
        p.swapHeld = inp.swap; p.cycleHeld = inp.cycle; p.slot1Held = inp.slot1; p.slot2Held = inp.slot2;
        p.fireHeld = !!inp.fire; p.jumpHeld = !!inp.jump; p.dashHeld = inp.dash; p.reloadHeld = inp.reload;
        return;
      }
      // The trigger keeps the part of a tick it overshot, so fire rates are exact at any frame rate.
      p.pulled = !!inp.fire && !p.fireHeld;
      if (p.pulled) p.fireBuf = fireBuffer(p, heldType(p));
      else p.fireBuf = Math.max(0, p.fireBuf - dt);
      p.fireHeld = !!inp.fire;
      p.cool = inp.fire || p.fireBuf > 0 ? Math.max(-dt, p.cool - dt) : Math.max(0, p.cool - dt);
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.flash = Math.max(0, p.flash - dt * 4);
      p.recoil = Math.max(0, p.recoil - dt * 6);
      p.aim = inp.aim;
      p.pitch = inp.pitch = p.inv ? -pitchLimit(p, -(inp.pitch || 0)) : pitchLimit(p, inp.pitch);
      this.stepHands(p, dt);
      const ox = p.x, oy = p.y, oz = p.z, oi = !!p.inv;
      this.move(p, dt);
      // A person's shot leaves from where they stood when they saw what they shot at, not a step further on.
      const nx = p.x, ny = p.y, nz = p.z, back = p.assist && oi === !!p.inv && Math.abs(nx - ox) + Math.abs(ny - oy) + Math.abs(nz - oz) < 40;
      if (back) { p.x = ox; p.y = oy; p.z = oz; }
      // Both hands on the rungs: nothing is fired (a wind-up or a breath drawn is let go).
      if (p.ladder >= 0) { p.charge = 0; p.spin = 0; p.fireBuf = 0; }
      else this.stepWeapon(p, dt);
      if (back) { p.x = nx; p.y = ny; p.z = nz; }
      // (Goo has no hands.)
      if (!(p.goo > 0)) this.stepPickups(p);
      p.swapHeld = inp.swap;
    }

    // Online guest: its own fighter's movement, sights and stride run ahead of the host's word
    // so look and move answer at once. Nothing is fired, picked up or announced. It must do the same
    // sums in the same order as stepPlayer: the host runs the very same commands.
    // at: the host's clock when it will run this command (the water is where it is then).
    // near: stand-ins for the other fighters (see nudge). Returns what happened, for its own sounds.
    predictMove(p, dt, at, near) {
      if (this.tideSync) this.tideSync();
      if (!p.alive || this.over) return [];
      const ev = this.events.length, nz = this.noises.length, now = this.time;
      if (at !== undefined) this.time = at;
      if (this.plumb) this.gravSync();
      this.predictStep(p, dt, near);
      this.time = now;
      if (this.plumb) this.gravSync();
      this.noises.length = nz;
      return this.events.splice(ev);
    }

    predictStep(p, dt, near) {
      const inp = p.input;
      const held = () => {
        p.fireHeld = !!inp.fire; p.jumpHeld = !!inp.jump; p.dashHeld = inp.dash; p.reloadHeld = inp.reload;
        p.swapHeld = inp.swap; p.cycleHeld = inp.cycle; p.slot1Held = !!inp.slot1; p.slot2Held = !!inp.slot2;
      };
      p.stun = Math.max(0, p.stun - dt);
      p.dance = Math.max(0, p.dance - dt);
      p.bone = Math.max(0, p.bone - dt);
      p.goo = Math.max(0, p.goo - dt);
      p.slow = Math.max(0, p.slow - dt);
      if (p.veh >= 0) {
        p.aim = inp.aim; p.pitch = RH.clamp(inp.pitch || 0, -1.5, 1.5);
        p.stance = 0; p.stanceDir = 1; p.low = 0; p.stanceHeld = !!inp.stance;
        held();
        return;
      }
      if (p.chute && this.stepChute) this.stepChute(p, dt);
      if (p.flyT > 0) {
        p.stance = 0; p.stanceDir = 1; p.low = 0; p.stanceHeld = !!inp.stance;
        p.aim = inp.aim; p.pitch = RH.clamp(inp.pitch || 0, -1.3, 1.3);
        this.fly(p, dt);
        held();
        return;
      }
      if (inp.fire && !p.fireHeld) p.fireBuf = fireBuffer(p, p.typeP || heldType(p));
      else p.fireBuf = Math.max(0, p.fireBuf - dt);
      p.fireHeld = !!inp.fire;
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.aim = inp.aim;
      p.pitch = inp.pitch = p.inv ? -pitchLimit(p, -(inp.pitch || 0)) : pitchLimit(p, inp.pitch);
      this.predictHands(p, dt);
      this.move(p, dt);
      this.predictTrigger(p, dt);
      p.swapHeld = inp.swap;
      if (near) this.nudge(p, near, dt);
    }

    // What a switch, a reload and a wind-up do to the running pace and the sights, worked out ahead of the
    // host's word. Kept in fields of their own (typeP, activeP, reloadP, chargeP, spinP, coolP), so the gun drawn, its
    // sounds and its rounds still follow the host (coolP: the same for the wait between shots). predictFrom: start from what the host just said.
    predictFrom(p) { p.typeP = null; p.activeP = p.active; p.reloadP = p.reload; p.chargeP = p.charge; p.spinP = p.spin; p.coolP = p.cool; }

    predictHands(p, dt) {
      const inp = p.input;
      if (p.activeP === undefined) this.predictFrom(p);
      p.coolP = inp.fire || p.fireBuf > 0 ? Math.max(-dt, p.coolP - dt) : Math.max(0, p.coolP - dt);
      let to = -1;
      if (inp.slot1 && !p.slot1Held) to = 0;
      else if (inp.slot2 && !p.slot2Held) to = 1;
      else if (inp.cycle && !p.cycleHeld) to = 1 - p.activeP;
      p.cycleHeld = inp.cycle; p.slot1Held = !!inp.slot1; p.slot2Held = !!inp.slot2;
      if (to >= 0 && to !== p.activeP) {
        p.activeP = to;
        p.typeP = p.slots[to] ? p.slots[to].type : 'pistol';
        p.ads = 0; p.reloadP = 0; p.chargeP = 0; p.spinP = 0; p.fireBuf = 0;
        p.coolP = Math.max(p.coolP, WEAPONS[p.typeP].draw || 0.28);
      }
      if (inp.reload && !p.reloadHeld && !p.typeP && !(p.reloadP > 0)) {
        const w = WEAPONS[heldType(p)];
        if (w.mag && this.loaded(p) < Math.min(w.mag, p.weapon ? p.weapon.ammo : w.mag)) p.reloadP = w.reload;
      }
      p.reloadHeld = inp.reload;
      if (p.reloadP > 0) p.reloadP = Math.max(0, p.reloadP - dt);
      const want = inp.ads && p.dashT <= 0 && p.reloadP <= 0 && !(p.dance > 0) && !(p.bone > 0) && !(p.goo > 0) && !(p.ladder >= 0);
      p.ads = RH.clamp(p.ads + ((want ? 1 : -1) * dt) / WEAPONS[p.typeP || heldType(p)].adsTime, 0, 1);
    }

    predictTrigger(p, dt) {
      const type = p.typeP || heldType(p), w = WEAPONS[type];
      const out = p.stun > 0 || p.dance > 0 || p.bone > 0 || p.goo > 0 || p.ladder >= 0;
      if (p.ladder >= 0) p.fireBuf = 0;
      p.spinP = w.spin ? wind(p.spinP, w, !out && p.reloadP <= 0 && (p.input.fire || p.input.ads), dt) : 0;
      if (out || !(w.hold || w.charge)) { p.chargeP = 0; return; }
      const want = p.input.fire || p.fireBuf > 0;
      if (p.chargeP > 0) {
        p.chargeP += dt;
        if (w.hold ? !p.input.fire || p.chargeP >= w.hold : p.chargeP >= w.charge) { p.chargeP = 0; p.coolP = type === 'knol' ? 0.5 : Math.min(0, p.coolP) + w.rate; }
      } else if (want && p.coolP <= 0 && (w.hold ? p.reloadP <= 0 : !(type === 'knol' && p.blastCool > 0))) {
        p.chargeP = dt; p.fireBuf = 0;
      }
    }

    // Two bodies in one place are pushed apart (as in separatePlayers). near holds stand-ins for the other
    // fighters where the host last had them, { x, y, z, vx, vy, low, alive, veh, flyT, age }, carried on for a moment.
    nudge(p, near, dt) {
      const m = RH.PLAYER_R * 2;
      for (const o of near) {
        if (!o || !o.alive) continue;
        if (!(o.veh >= 0) && !(o.flyT > 0) && o.age < 0.25) { o.age += dt; o.x += o.vx * dt; o.y += o.vy * dt; }
        if (Math.abs(midZ(p) - midZ(o)) > BODY || (this.seated && this.seated(o)) || p.goo > GOO.RISE || o.goo > GOO.RISE) continue;
        const dx = o.x - p.x, dy = o.y - p.y, d = RH.hypot(dx, dy);
        if (d >= m || d < 1e-6) continue;
        const k = (m - d) / 2 / d;
        p.x -= dx * k; p.y -= dy * k;
        o.x += dx * k; o.y += dy * k;
        this.collide(p); this.collide(o);
      }
    }

    // Online guest: the clocks and gauges of a fighter, e seconds on from where the host reported them (e can be
    // a little under 0). They run on here but never out: that something has ended is the host's to say.
    // own: this guest's fighter, whose stun, dance and the like go with its commands (predictMove).
    settle(p, e, own) {
      if (!p.alive || !e) return;
      const run = (k, rate) => { const v = p[k]; if (v > 0) p[k] = Math.max(Math.min(v, 0.001), v - e * rate); };
      run('invuln', 1); run('blind', 1); run('muckT', 1); run('reload', 1); run('blastCool', 1); run('linkT', 1); run('cool', 1);
      run('flash', 4); run('recoil', 6);
      p.flash = Math.min(1, p.flash); p.recoil = Math.min(1, p.recoil);
      if (!own) { run('stun', 1); run('dance', 1); run('bone', 1); run('goo', 1); run('slow', 1); run('dashT', 1); }
      const w = WEAPONS[heldType(p)];
      if (p.charge > 0 && (w.charge || w.hold)) p.charge = RH.clamp(p.charge + e, 0.001, (w.charge || w.hold) - 0.001);
      if (!(e > 0)) return;
      p.bloom *= Math.exp(-e * 7);
      const held = (this.time - p.shotAt - (Math.min(w.rate, 0.4) * 1.15 + 0.03)) / 0.08;
      const back = held <= 0 ? 0 : held >= 1 ? 1 : held * held * (3 - 2 * held);
      const s = 1 - Math.exp(-e * (1.4 + 7.6 * back));
      p.punchP -= p.punchP * s; p.punchY -= p.punchY * s;
    }

    // Online guest: shots in flight, dt seconds further along (or back).
    flyShots(dt) { for (const b of this.projectiles) this.flyShot(b, dt); }
    flyShot(b, dt) {
      const g = WEAPONS[b.type].gravity;
      if (g) b.vz -= g * (this.plumb ? this.pullAt(b.x, b.y) : 1) * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    }

    // Online guest: the turntable at host time t, worked out from the host's report n (its fields, and at: the
    // time it was made). It runs like stepTurntable; out is filled in and returned.
    tableAt(n, t, out) {
      const def = this.arena.turntable;
      Object.assign(out, n);
      if (!def) return out;
      let e = Math.max(0, t - n.at);
      for (let i = 0; i < 4 && e >= out.t; i++) {
        e -= out.t;
        if (out.state === 'idle') { out.state = 'warn'; out.t = TURN_WARN; }
        else if (out.state === 'warn') {
          const wild = this.tableWild ? this.tableWild() : 1;
          out.state = 'turn'; out.t = TURN_TIME;
          out.from = out.angle; out.to = out.angle + def.step * wild * Math.PI / 180;
        } else {
          out.state = 'idle'; out.t = def.period * (this.tableRest ? this.tableRest() : 1); out.turns++;
          out.angle = out.to % Math.PI;
        }
      }
      out.t -= e;
      if (out.state === 'turn') {
        const k = RH.clamp(1 - out.t / TURN_TIME, 0, 1);
        out.angle = RH.lerp(out.from, out.to, k * k * (3 - 2 * k));
      }
      return out;
    }

    // Carries a fighter standing on the table round with it, from angle a by da (as rotateDeck does). True if it was on it.
    rideTable(p, a, da) {
      const def = this.arena.turntable;
      if (!def || !da || !p.alive || RH.hypot(p.x, p.y) > def.radius + 4 || !RH.onDeck(def, p.x, p.y, a, 0)) return false;
      const c = Math.cos(da), s = Math.sin(da), x = p.x * c - p.y * s;
      p.y = p.x * s + p.y * c;
      p.x = x;
      return true;
    }

    // Dash, jump, running, collision, falling and the stride.
    move(p, dt) {
      const inp = p.input;
      // Stunned: the legs stop answering for a moment.
      // Dancing (a Booget bomb): the feet keep to the beat, no dash, no jump.
      // A heap of bones (the Skeleton Gun) does not walk at all.
      // Goo (Die Groene) slides, very slowly, until it starts to stand up.
      const goo = p.goo > 0;
      const stunned = p.stun > 0 || p.dance > 0 || p.bone > 0 || goo;
      const shuffle = p.stun <= 0 && p.bone <= 0 && (goo ? p.goo > GOO.RISE : p.dance > 0);
      let mx = stunned && !shuffle ? 0 : inp.mx, my = stunned && !shuffle ? 0 : inp.my;
      const ml = RH.hypot(mx, my);
      if (ml > 1) { mx /= ml; my /= ml; }
      p.ladderCd = Math.max(0, (p.ladderCd || 0) - dt);
      if (p.ladder >= 0) { this.climb(p, dt, mx, my, stunned); return; }
      // The cinema's flood: how far it comes up the body, and what is left of the pace in it (src/tide.js).
      const deep = this.soak ? this.soak(p) : 0, wade = deep > 0 ? this.wadePace(p, deep) : 1;
      this.stepStance(p, dt, p.dance > 0 || p.bone > 0 || p.swim || goo);
      // No lying down in it.
      if (deep > 20 && p.stance === 2) { p.stance = 1; p.stanceDir = -1; }
      // Lying down there is no dash; crouched, a dash comes up out of the crouch.
      const flat = p.low > 1.05;
      if (inp.dash && !p.dashHeld && p.dashCd <= 0 && !stunned && !flat && p.stance > 0) { p.stance = 0; p.stanceDir = 1; }

      if (inp.dash && !p.dashHeld && p.dashCd <= 0 && !stunned && !flat) {
        const dx = ml > 0.1 ? mx : Math.cos(p.aim);
        const dy = ml > 0.1 ? my : Math.sin(p.aim);
        const l = RH.hypot(dx, dy) || 1;
        p.dashX = dx / l; p.dashY = dy / l;
        // The burst starts from the speed already along that line, so it never snaps.
        p.dashV0 = RH.clamp(p.vx * p.dashX + p.vy * p.dashY, 0, SPEED * DASH_CARRY);
        p.dashT = DASH_TIME; p.dashCd = DASH_COOLDOWN;
        this.emit('dash', { x: p.x, y: p.y, z: p.z, id: p.id, dx: p.dashX, dy: p.dashY });
        this.noise(p.x, p.y, p.id, 520);
      }
      p.dashHeld = inp.dash;

      const jumpPress = !!inp.jump && !p.jumpHeld;
      if (jumpPress) p.jumpBuf = JUMP_BUFFER;
      else p.jumpBuf = Math.max(0, p.jumpBuf - dt);
      p.jumpHeld = !!inp.jump;
      p.coyote = p.ground || p.soft > 0 ? COYOTE : Math.max(0, p.coyote - dt);
      // Jump: crouched, straight up out of it; lying down, it only gets the fighter back on their feet.
      if (p.jumpBuf > 0 && !stunned && p.stance > 0) {
        if (flat) p.jumpBuf = 0;
        p.stance = 0; p.stanceDir = 1;
      }
      if (p.jumpBuf > 0 && !stunned && (p.ground || p.soft > 0 || (p.coyote > 0 && p.vz <= 0))) {
        p.vz = JUMP + (this.sky ? this.skyJump(p) : 0); p.ground = false; p.jumpBuf = 0; p.coyote = 0; p.swim = false;
        this.emit('jump', { x: p.x, y: p.y, z: p.z, id: p.id });
        this.noise(p.x, p.y, p.id, 420);
      } else if (jumpPress && p.swim && deep < 70 && !stunned) {
        // Treading at the surface, a fresh press throws the body up out of the water: onto a step, a seat, a deck.
        p.vz = JUMP; p.jumpBuf = 0; p.coyote = 0; p.swim = false;
        this.emit('jump', { x: p.x, y: p.y, z: p.z, id: p.id });
        this.noise(p.x, p.y, p.id, 420);
      } else if (jumpPress && !p.swim && p.boost > 0 && !p.ground && p.vz > -240 && !stunned && !flat && !p.chute) {
        // Spring Boots: a fresh press in the air spends the one charge on a big second jump. Not when
        // dropping fast: a press just before landing (a normal jump, buffered) must not waste it.
        p.boost = 0; p.vz = BOOST_JUMP; p.jumpBuf = 0; p.coyote = 0;
        this.emit('jump', { x: p.x, y: p.y, z: p.z, id: p.id, boost: true });
        this.noise(p.x, p.y, p.id, 640);
      }
      // Jetpack: Space held in the air burns fuel and lifts, up to a ceiling over the tallest tops.
      const jetOn = p.jet > 0 && !!inp.jump && !p.ground && !p.swim && !stunned && !flat && !p.chute && !(p.veh >= 0);
      if (jetOn !== p.jetOn) this.emit(jetOn ? 'jeton' : 'jetoff', { x: p.x, y: p.y, z: p.z, id: p.id });
      p.jetOn = jetOn;
      if (jetOn) {
        const top = this.arena.w > 5000 ? 900 : 430;
        p.vz = Math.min(p.z > top ? 0 : JET_CLIMB, p.vz + JET_ACC * dt);
        p.jet = Math.max(0, p.jet - dt);
        p.jetPuff -= dt;
        // Loud: anyone near hears it, and every map shows a flyer.
        if (p.jetPuff <= 0) { p.jetPuff = 0.25; this.noise(p.x, p.y, p.id, 700); }
        if (p.jet <= 0) { p.jetOn = false; this.emit('jetout', { x: p.x, y: p.y, z: p.z, id: p.id }); }
      }

      if (p.dashT > 0) {
        // Ease in to the full burst, hold it, then an eased hand-back to running pace (never a hard stop).
        p.dashT = Math.max(0, p.dashT - dt);
        const e = DASH_TIME - p.dashT, carry = SPEED * DASH_CARRY;
        let sp;
        if (e < DASH_IN) { const k = e / DASH_IN; sp = (p.dashV0 || 0) + (DASH_SPEED - (p.dashV0 || 0)) * (1 - (1 - k) * (1 - k)); }
        else {
          const k = RH.clamp((e - DASH_IN) / ((DASH_TIME - DASH_IN) * (1 - DASH_HOLD)) - DASH_HOLD / (1 - DASH_HOLD), 0, 1);
          sp = DASH_SPEED + (carry - DASH_SPEED) * k * k * (3 - 2 * k);
        }
        // The keys bend the line a little (not back on itself): a dash can curve round a corner.
        if (ml > 0.1 && !stunned) {
          const want = Math.atan2(my, mx), cur = Math.atan2(p.dashY, p.dashX), off = RH.wrapAngle(want - cur);
          if (Math.abs(off) < 2.2) {
            const a = cur + RH.clamp(off, -DASH_STEER * dt, DASH_STEER * dt);
            p.dashX = Math.cos(a); p.dashY = Math.sin(a);
          }
        }
        // Water takes the sting out of it.
        if (deep > 0) sp *= 1 - 0.45 * Math.min(1, deep / 54);
        p.vx = p.dashX * sp; p.vy = p.dashY * sp;
      } else {
        // Mid-way between crouch and prone the body is busy getting down or up: barely any way on.
        const tween = p.low > 1 && p.low < 2 && p.low !== p.stance ? 1 - 0.7 * Math.sin(Math.PI * (p.low - 1)) : 1;
        const slow = goo ? GOO.PACE * wade : lowLerp(STANCE_SPEED, p.low) * tween * wade * ((p.chargeP === undefined ? p.charge : p.chargeP) > 0 ? 0.6 : 1) * laden(p) * (p.slow > 0 ? 0.55 : 1) * (p.dance > 0 ? 0.32 : 1) * (1 - (1 - WEAPONS[p.typeP || heldType(p)].adsMove) * p.ads);
        const tx = mx * SPEED * slow, ty = my * SPEED * slow;
        // In the air with no keys held, momentum carries; keys steer gently.
        if (p.ground || p.swim || ml > 0.1) {
          const v2 = p.vx * p.vx + p.vy * p.vy;
          const braking = tx * p.vx + ty * p.vy < 0 || tx * tx + ty * ty < v2 - 1;
          const dx = tx - p.vx, dy = ty - p.vy, d = RH.hypot(dx, dy);
          const m = (braking ? BRAKE : ACCEL) * (p.ground || p.soft > 0 ? 1 : p.jetOn ? 0.7 : p.swim ? 0.5 : AIR) * dt;
          if (d <= m) { p.vx = tx; p.vy = ty; } else { p.vx += (dx / d) * m; p.vy += (dy / d) * m; }
        }
      }
      const ox = p.x, oy = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (deep > 0) this.current(p, deep, dt);
      if (this.sky) this.skyMove(p, dt);
      this.collide(p);
      const vz0 = p.vz;
      this.fall(p, dt);
      if (this.sky) this.skySpring(p);
      if (this.ladders.length && !stunned && this.grabLadder(p, mx, my, ml)) return;
      const moved = RH.hypot(p.x - ox, p.y - oy);
      p.walk += moved;
      if (deep > 0 || p.wet) this.splashes(p, moved, vz0);
      // Stride phase (0..1) for the shared skeleton, integrated here so the drawn legs and the
      // leg hitboxes step together, and a change of pace never makes the legs jump.
      const amp = Math.min(1.4, RH.hypot(p.vx, p.vy) / SPEED), ga = RH.clamp((amp - 0.35) / 0.6, 0, 1);
      const foot = Math.floor((p.stride || 0) * 2);
      p.stride = ((p.stride || 0) + moved / (RH.skeleton && RH.skeleton.cycleOf ? RH.skeleton.cycleOf(amp, p.low) : 70 + 54 * ga * ga * (3 - 2 * ga))) % 1;
      // A step sounds when a foot comes down: the left one at 0 of the stride, the right one half way.
      if (!goo && p.ground && Math.floor(p.stride * 2) !== foot && p.dashT <= 0) {
        // Creeping with the sights up is quieter than running.
        const pace = Math.min(1, moved / Math.max(1e-6, dt) / SPEED);
        this.emit('step', { x: p.x, y: p.y, z: p.z, id: p.id, pace, foot: Math.floor(p.stride * 2) & 1, wet: deep > 3 });
        this.noise(p.x, p.y, p.id, p.low > 1.5 ? 110 : pace < 0.7 ? 200 : 340);
      }
    }

    // Takes hold of a ladder the fighter walks into: from the floor or the air in front of the rungs, or
    // from the top, walking off its edge over the ladder (then a short climb over onto the rungs).
    grabLadder(p, mx, my, ml) {
      if (ml < 0.3 || p.ladderCd > 0 || p.veh >= 0 || p.flyT > 0 || p.chute || p.low > 1.05 || p.dance > 0 || p.bone > 0 || p.goo > 0) return false;
      for (let i = 0; i < this.ladders.length; i++) {
        const L = this.ladders[i], rx = p.x - L.x, ry = p.y - L.y;
        if (rx > 90 || rx < -90 || ry > 90 || ry < -90) continue;
        const tx = -L.ny, ty = L.nx, lat = rx * tx + ry * ty, out = rx * L.nx + ry * L.ny;
        if (lat > L.half + 8 || lat < -L.half - 8) continue;
        const toward = -(mx * L.nx + my * L.ny) / Math.max(ml, 1e-6);
        if (out > -4 && out < LADDER.reach && p.z >= L.z0 - 1 && p.z < L.top - LADDER.topOut - 6 && toward > 0.5 && p.vz < 260) {
          this.takeLadder(p, i);
          if (p.jetOn) { p.jetOn = false; this.emit('jetoff', { x: p.x, y: p.y, z: p.z, id: p.id }); }
          p.vz = 0;
          return true;
        }
        if (p.ground && Math.abs(p.z - L.top) < 3 && out < -L.face + 4 && out > -L.face - 34 && toward < -0.6) {
          this.takeLadder(p, i);
          p.mantle = 1e-4; p.mantleDir = -1;
          p.mtx0 = p.x; p.mty0 = p.y; p.mtz0 = p.z;
          p.mtx1 = L.x + tx * RH.clamp(lat, -4, 4) + L.nx * LADDER.stand; p.mty1 = L.y + ty * RH.clamp(lat, -4, 4) + L.ny * LADDER.stand; p.mtz1 = L.top - LADDER.topOut - 14;
          return true;
        }
      }
      return false;
    }

    takeLadder(p, i) {
      const L = this.ladders[i];
      p.ladder = i; p.ladderYaw = Math.atan2(-L.ny, -L.nx); p.ladderTop = L.top;
      p.vx = p.vy = 0; p.dashT = 0; p.ground = false; p.coyote = 0; p.jumpBuf = 0;
      p.stance = 0; p.stanceDir = 1; p.charge = 0;
      this.emit('rung', { x: p.x, y: p.y, z: p.z + 40, id: p.id, grab: true });
      this.noise(p.x, p.y, p.id, 260);
    }

    leaveLadder(p, cd) {
      p.ladder = -1; p.mantle = 0; p.mantleDir = 0; p.ladderCd = cd;
    }

    // On a ladder: hands and feet on the rungs, the body held in front of them, no gravity.
    climb(p, dt, mx, my, stunned) {
      const inp = p.input, L = this.ladders[p.ladder];
      const jumpPress = !!inp.jump && !p.jumpHeld;
      p.jumpHeld = !!inp.jump; p.dashHeld = inp.dash; p.jumpBuf = 0; p.stanceHeld = !!inp.stance;
      p.stance = 0; p.stanceDir = 1; p.low = Math.max(0, (p.low || 0) - dt * 4); p.dashT = 0; p.coyote = 0;
      // (Goo has no hands to hold on with.)
      if (!L || !p.alive || p.veh >= 0 || p.goo > 0) { this.leaveLadder(p, 0.3); return; }
      const tx = -L.ny, ty = L.nx;
      // Climbing over the top (mantleDir 1) or down onto the rungs from it (-1): a set move.
      if (p.mantle > 0) {
        const z0 = p.z;
        p.mantle = Math.min(1, p.mantle + dt / (p.mantleDir > 0 ? LADDER.mantle : LADDER.mount));
        const u = p.mantle;
        const hk = p.mantleDir > 0 ? smoothK(0.4, 1, u) : smoothK(0, 0.55, u), zk = p.mantleDir > 0 ? smoothK(0, 0.62, u) : smoothK(0.3, 1, u);
        p.x = p.mtx0 + (p.mtx1 - p.mtx0) * hk; p.y = p.mty0 + (p.mty1 - p.mty0) * hk; p.z = p.mtz0 + (p.mtz1 - p.mtz0) * zk;
        p.vx = p.vy = 0; p.vz = (p.z - z0) / Math.max(dt, 1e-4); p.ground = false;
        if (u >= 1) {
          p.mantle = 0; p.vz = 0;
          if (p.mantleDir > 0) {
            this.leaveLadder(p, 0.35);
            p.z = p.mtz1; p.ground = true;
            this.emit('land', { x: p.x, y: p.y, z: p.z, id: p.id, v: 160 });
          }
          p.mantleDir = 0;
        }
        return;
      }
      // A blast or a shove since the last step knocks the fighter off.
      if (p.vx * p.vx + p.vy * p.vy > 300 * 300) { this.leaveLadder(p, 0.6); p.ground = false; return; }
      const rx = p.x - L.x, ry = p.y - L.y;
      const lat = rx * tx + ry * ty, out = rx * L.nx + ry * L.ny;
      const into = -(mx * L.nx + my * L.ny), side = mx * tx + my * ty;
      // Jump: push off backwards. A strafe with no climbing in it: step off to the side.
      if (jumpPress && !stunned) {
        this.leaveLadder(p, 0.5);
        p.vx = L.nx * 250 + tx * side * 120; p.vy = L.ny * 250 + ty * side * 120; p.vz = 240; p.ground = false;
        this.emit('jump', { x: p.x, y: p.y, z: p.z, id: p.id });
        this.noise(p.x, p.y, p.id, 420);
        return;
      }
      if (!stunned && Math.abs(side) > 0.7 && Math.abs(into) < 0.45) {
        this.leaveLadder(p, 0.45);
        p.vx = tx * side * 170 + L.nx * 60; p.vy = ty * side * 170 + L.ny * 60; p.vz = 0; p.ground = false;
        return;
      }
      // Up or down: forward climbs (down, when looking well down), back climbs down; crouch held slides.
      let want = 0;
      if (!stunned) {
        const v = into * (p.pitch < -0.6 && into > 0 ? -1 : 1);
        want = v > 0 ? v * LADDER.up : v * LADDER.down;
        if (inp.stance) want = -LADDER.slide;
      }
      p.vz += (want - p.vz) * Math.min(1, dt * (want < -LADDER.down ? 6 : 14));
      const z0 = p.z;
      p.z += p.vz * dt;
      // Held in the line in front of the rungs.
      const k = Math.min(1, dt * 14), nl = lat * (1 - k), no = out + (LADDER.stand - out) * k;
      p.x = L.x + tx * nl + L.nx * no; p.y = L.y + ty * nl + L.ny * no;
      p.vx = p.vy = 0; p.ground = false;
      // A rung under each hand and foot as it passes: the clank of the climb.
      if (Math.floor(z0 / (LADDER.rung * 2)) !== Math.floor(p.z / (LADDER.rung * 2))) {
        this.emit('rung', { x: p.x, y: p.y, z: p.z + 40, id: p.id, slide: p.vz < -LADDER.down - 40 });
        this.noise(p.x, p.y, p.id, 200);
      }
      // The floor: off and standing.
      if (p.z <= L.z0) {
        p.z = L.z0;
        if (p.vz < 0) {
          const hard = p.vz < -300;
          this.leaveLadder(p, 0.35);
          p.ground = true; p.vz = 0;
          if (hard) this.emit('land', { x: p.x, y: p.y, z: p.z, id: p.id, v: 300 });
          return;
        }
      }
      // The top: over onto it.
      if (p.z >= L.top - LADDER.topOut && p.vz > 0) {
        p.z = Math.min(p.z, L.top - LADDER.topOut + 4);
        p.mantle = 1e-4; p.mantleDir = 1;
        p.mtx0 = p.x; p.mty0 = p.y; p.mtz0 = p.z;
        p.mtx1 = L.x - L.nx * LADDER.over + tx * RH.clamp(nl, -6, 6); p.mty1 = L.y - L.ny * LADDER.over + ty * RH.clamp(nl, -6, 6); p.mtz1 = L.top;
        this.emit('rung', { x: p.x, y: p.y, z: p.z + 40, id: p.id, grab: true });
      }
    }

    // Tab: down a stance, or back up one. Standing it goes crouch, then prone; lying down, crouch,
    // then stand. Getting up needs headroom: under something low the body rises only as far as fits
    // and comes the rest of the way up once out from under it.
    stepStance(p, dt, busy) {
      const inp = p.input;
      const press = !!inp.stance && !p.stanceHeld;
      p.stanceHeld = !!inp.stance;
      // Goo is as low as someone lying flat, so it fits under what they fit under.
      if (busy) { p.stance = p.goo > GOO.RISE && !p.swim ? 2 : 0; p.stanceDir = 1; }
      else if (press && (p.ground || p.soft > 0)) {
        const from = p.stance | 0;
        const to = from === 0 ? 1 : from === 2 ? 1 : p.stanceDir > 0 ? 2 : 0;
        if (to === 1) p.stanceDir = from === 0 ? 1 : -1;
        p.stance = to;
        p.stanceN = ((p.stanceN | 0) + 1) % 4096;
        this.emit('stance', { x: p.x, y: p.y, z: p.z, id: p.id, from, to, n: p.stanceN });
        this.noise(p.x, p.y, p.id, from === 2 || to === 2 ? 240 : 150);
      }
      if (p.low === undefined) p.low = 0;
      let tgt = p.stance | 0;
      if (tgt < p.low) {
        const room = this.headroom(p);
        if (room < Infinity) {
          while (tgt < 2 && lowLerp(STANCE_BODY, tgt) > room - 2) tgt++;
          tgt = Math.min(tgt, Math.max(p.low, p.stance));
        }
      }
      if (p.low !== tgt) {
        const down = tgt > p.low, seg = (down ? p.low : p.low - 1e-6) < 1 ? 0 : 1;
        const rate = 1 / STANCE_TIME[seg][down ? 0 : 1];
        p.low = down ? Math.min(tgt, p.low + rate * dt) : Math.max(tgt, p.low - rate * dt);
      }
    }

    // Free height over the fighter's feet: the underside of the lowest raised thing above them.
    headroom(p) {
      let room = Infinity;
      const R = RH.PLAYER_R * 0.8;
      for (const o of this.solids()) {
        if (o.dead || !(o.base > p.z + 4)) continue;
        if (RH.circleTouches ? !RH.circleTouches(p.x, p.y, R, o) : !(o.circle ? RH.hypot(p.x - o.x, p.y - o.y) < o.r : RH.pointInPts(p.x, p.y, o.pts))) continue;
        room = Math.min(room, o.base - p.z);
      }
      return room;
    }

    // Switching, reloading, sights and recoil settling.
    stepHands(p, dt) {
      const inp = p.input;
      // Switching always answers: the wheel, Q or the pad flip slots; 1 and 2 pick one. It cuts a
      // reload or a wind-up short, and the new gun takes a moment to come up.
      let to = -1;
      if (inp.slot1 && !p.slot1Held) to = 0;
      else if (inp.slot2 && !p.slot2Held) to = 1;
      else if (inp.cycle && !p.cycleHeld) to = 1 - p.active;
      p.cycleHeld = inp.cycle; p.slot1Held = !!inp.slot1; p.slot2Held = !!inp.slot2;
      if (to >= 0 && to !== p.active) this.selectSlot(p, to);
      if (inp.reload && !p.reloadHeld) this.startReload(p);
      p.reloadHeld = inp.reload;
      const w = WEAPONS[heldType(p)];
      if (p.ground) p.kicks = 0;
      if (p.reload > 0) {
        p.reload -= dt;
        if (p.reload <= 0) {
          p.reload = 0;
          if (p.weapon && w.mag) p.weapon.mag = Math.min(w.mag, p.weapon.ammo);
          else if (!p.weapon) p.pistolMag = WEAPONS.pistol.mag;
        }
      }
      const want = inp.ads && p.dashT <= 0 && p.reload <= 0 && !(p.dance > 0) && !(p.bone > 0) && !(p.goo > 0) && !(p.ladder >= 0);
      p.ads = RH.clamp(p.ads + ((want ? 1 : -1) * dt) / w.adsTime, 0, 1);
      p.bloom *= Math.exp(-dt * 7);
      // The sights hold up while firing, then come back down; the change of pace is eased over
      // a few frames so the recovery has no kink, and the decay is the same at any frame rate.
      const held = (this.time - p.shotAt - (Math.min(w.rate, 0.4) * 1.15 + 0.03)) / 0.08;
      const back = held <= 0 ? 0 : held >= 1 ? 1 : held * held * (3 - 2 * held);
      const settle = 1 - Math.exp(-dt * (1.4 + 7.6 * back));
      p.punchP -= p.punchP * settle;
      p.punchY -= p.punchY * settle;
      if (this.time - p.shotAt > 0.35) p.shots = 0;
      if (p.blastCool > 0) {
        p.blastCool -= dt;
        if (p.blastCool <= 0) { p.blastCool = 0; this.emit('knolready', { x: p.x, y: p.y, z: p.z, id: p.id }); }
      }
    }

    // Each shot throws the sights up and to the side, in a pattern that can be learnt:
    // the first shots climb straight, then the climb eases and the sights sway right, then left.
    // KICK per weapon: [climb at first, climb later, sway, shots before the sway, sway speed, jitter].
    punch(p, type, w) {
      const KICK = {
        pistol: [1, 1.15, 0.7, 2, 0.9, 0.5], smg: [1.25, 0.3, 1.5, 7, 0.42, 0.25], ar: [1.2, 0.45, 1.1, 6, 0.5, 0.3], shotgun: [1, 1, 0.5, 1, 1.4, 1.6],
        revolver: [1, 1.1, 0.7, 1, 1.2, 1], burst: [1, 0.9, 0.8, 3, 0.8, 0.35], crossbow: [1, 1, 0.3, 1, 1.4, 0.8], mini: [1.1, 0.2, 1.4, 12, 0.24, 0.5],
        rifle: [1, 1, 0.4, 1, 1.4, 1.6], launcher: [1, 1, 0.4, 1, 1.4, 1.6], quad: [1, 1, 0.4, 1, 1.4, 1.4], drek: [1, 1, 0.4, 1, 1.4, 1.6], ray: [1, 1, 0.4, 1, 1.4, 1.6], knol: [1, 1, 0.6, 1, 1.4, 1.6],
        stay: [1, 0.8, 0.9, 2, 1.6, 0.8], bottle: [0.5, 0.5, 0.2, 1, 1, 0.5], boogie: [0.5, 0.5, 0.2, 1, 1, 0.5], yeet: [1, 1, 0.5, 1, 1.4, 1.2], bone: [1, 1, 0.5, 1, 1.4, 1.1],
        meeuw: [1, 1, 0.5, 1, 1.4, 1.2], groen: [1, 1, 0.5, 1, 1.4, 1.1],
      };
      const k = KICK[type] || KICK.pistol, n = p.shots;
      const steady = (1 - 0.35 * p.ads) * (p.ground ? 1 : 1.25) * lowLerp(STANCE_KICK, p.low);
      const up = n < k[3] ? k[0] : k[1];
      // Before the sway a slight lean right; after it, a slow side to side.
      const side = (n < k[3] ? 0.25 : Math.cos((n - k[3]) * k[4]) * k[2]) + (this.rand() - 0.5) * k[5];
      p.punchP = Math.min(0.3, p.punchP + w.punch * up * steady);
      p.punchY = RH.clamp(p.punchY + w.drift * side * steady, -0.12, 0.12);
      p.bloom = Math.min(0.06, p.bloom + w.bloom * (n < 2 ? 0.5 : 1));
      p.shots++;
    }

    // Anything up to STAND_H high can be jumped onto; taller things are walls from the side but floors
    // from above: feet within 6 of the top (where collide stops pushing) land on it (a wall
    // top, a container, a roof reached with the Spring Boots).
    fall(p, dt) {
      const WALK_REACH = 10;
      let floor = this.plumb ? VOID : 0, ceiling = Infinity;
      for (const o of this.solids()) {
        if (o.dead) continue;
        const raised = o.base > 0 && o.base >= p.z + bodyOf(p) - 8;
        if (!raised && (o.height > p.z + 8 || (o.height > STAND_H && p.z < o.height - 6))) continue;
        // A floor to walk on (stair treads, raked rows) lifts the feet as soon as they reach its edge: a
        // tread is shallower than a body is wide, so the next one would stop the body before its middle
        // was over this one.
        const b = o.bbox, m = o.walk && !raised ? WALK_REACH : 0;
        if (p.x < b[0] - m || p.x > b[2] + m || p.y < b[1] - m || p.y > b[3] + m) continue;
        if (!(o.circle ? RH.hypot(p.x - o.x, p.y - o.y) < o.r : RH.pointInPts(p.x, p.y, o.pts)) && !(m && RH.circleTouches(p.x, p.y, m, o))) continue;
        if (raised) ceiling = Math.min(ceiling, o.base);
        else floor = Math.max(floor, o.height);
      }
      let slope = false;
      // Pitched roofs (the beach house, the boathouses): a floor for feet on, over or just into the slope
      // (walking or jumping up it), a ceiling for anyone well under it (so nobody hops up through it from a
      // wardrobe); a body that rises in past the edge nearly level with it passes on and lands on top.
      for (const r of this.roofs) {
        const top = RH.roofTop(r, p.x, p.y);
        if (top === null) continue;
        if (p.z >= top - 20) { if (top >= floor) { floor = top; slope = true; } }
        else if (p.z <= top - 34) ceiling = Math.min(ceiling, top - 4);
      }
      if (p.swim && this.buoy) this.buoy(p, dt);
      else p.vz -= GRAVITY * (this.plumb ? this.pull : 1) * dt;
      p.z += p.vz * dt;
      // A jump under a lintel stops at its underside.
      if (p.vz > 0 && p.z + bodyOf(p) > ceiling) { p.z = ceiling - bodyOf(p); p.vz = 0; }
      if (p.z <= floor) {
        if (!p.ground && p.vz < -120) {
          this.emit('land', { x: p.x, y: p.y, z: floor, id: p.id, v: -p.vz });
          this.noise(p.x, p.y, p.id, 380);
        }
        // Cloud gives, and throws the feet up again (src/sky.js).
        if (this.sky && !p.ground && this.skyLand(p, floor)) return;
        p.z = floor; p.vz = 0; p.ground = true;
      } else if (slope && p.ground && p.vz <= 0 && p.z - floor <= 8) {
        // Walking down a roof the feet keep to the slope instead of hopping down it.
        p.z = floor; p.vz = 0;
      } else if (p.z > floor + 1) p.ground = false;
    }

    collide(p) {
      const R = RH.PLAYER_R, top = p.z + bodyOf(p);
      const hw = this.arena.w / 2 - R, hh = this.arena.h / 2 - R;
      for (let pass = 0; pass < 3; pass++) {
        let hit = false;
        for (const list of [this.solids(), this.deck]) {
          for (let i = 0; i < list.length; i++) {
            const o = list[i];
            // Raised solids only stop a body whose head reaches them.
            if (o.move && !o.dead && o.height > p.z + 6 && !(o.base >= top) && RH.pushOut(p, R, o)) hit = true;
          }
        }
        for (const r of this.roofs) if (r.gables && this.gablePush(p, r, R, top)) hit = true;
        if (this.vehPush && this.vehPush(p)) hit = true;
        if (RH.pitPush(this.arena.turntable, p, this.turntable.angle)) hit = true;
        p.x = RH.clamp(p.x, -hw, hw);
        p.y = RH.clamp(p.y, -hh, hh);
        if (!hit) break;
      }
    }

    // The triangle of a roof's end wall above the 132-high wall itself: a wall for a body up there that
    // is not yet over the roof (rising past a gable with the Spring Boots, or inside under the rafters).
    gablePush(p, r, R, top) {
      if (p.y < r.y0 || p.y > r.y1 || top <= 132) return false;
      const t = r.h0 + ((r.h1 - r.h0) * (p.y - r.y0)) / (r.y1 - r.y0);
      if (p.z >= t - 20) return false;
      for (const gx of r.gables) {
        const d = p.x - gx;
        if (Math.abs(d) >= R) continue;
        p.x = gx + (d < 0 ? -R : R);
        return true;
      }
      return false;
    }

    separatePlayers() {
      const list = this.players, m = RH.PLAYER_R * 2;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (!b.alive || Math.abs(midZ(a) - midZ(b)) > BODY) continue;
          // Goo is stepped over, until it stands up.
          if (a.goo > GOO.RISE || b.goo > GOO.RISE) continue;
          if (this.seated && (this.seated(a) || this.seated(b))) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = RH.hypot(dx, dy);
          if (d >= m || d < 1e-6) continue;
          const k = (m - d) / 2 / d;
          a.x -= dx * k; a.y -= dy * k;
          b.x += dx * k; b.y += dy * k;
          this.collide(a); this.collide(b);
        }
      }
    }

    stepWeapon(p, dt) {
      const type = this.weaponOf(p), w = WEAPONS[type];
      const out = p.stun > 0 || p.dance > 0 || p.bone > 0 || p.goo > 0;
      if (w.spin) {
        const was = p.spin;
        p.spin = wind(was, w, !out && p.reload <= 0 && (p.input.fire || p.input.ads), dt);
        if (!was && p.spin > 0) this.noise(p.x, p.y, p.id, 700);
      } else p.spin = 0;
      if (out) { p.charge = 0; p.burstN = 0; return; }
      // The rest of a burst follows by itself, unless the gun went away or ran dry.
      if (p.burstN > 0) {
        if (p.burstOf !== type || p.reload > 0 || this.loaded(p) <= 0) p.burstN = 0;
        else if ((p.burstT -= dt) <= 1e-6) {
          const cool = p.cool, left = p.burstN - 1, late = p.burstT;
          this.fire(p, type, w);
          p.cool = cool; p.burstN = left; p.burstT = w.gap + late;
        }
      }
      const want = p.input.fire || p.fireBuf > 0;
      // A fresh pull on a gun that cannot answer gives a dry click.
      if (p.pulled && p.fireBuf > 0 && p.charge <= 0 && (p.reload > 0 || (type === 'knol' && p.blastCool > 0 && p.cool <= 0))) {
        this.emit('dry', { x: p.x, y: p.y, z: p.z, id: p.id, weapon: type });
      }
      if (w.hold) {
        // Karel: held, it draws breath (p.charge counts the seconds); let go, or run out of breath, and it cries.
        if (p.charge > 0) {
          const n0 = kaahN(p.charge);
          p.charge = Math.min(w.hold, p.charge + dt);
          const n1 = kaahN(p.charge);
          if (n1 > n0) this.emit('kaahtick', { x: p.x, y: p.y, z: p.z, id: p.id, n: n1 });
          if (!p.input.fire || p.charge >= w.hold) { const held = p.charge; p.charge = 0; this.fireKaah(p, w, held); }
        } else if (want && p.cool <= 0 && p.reload <= 0) {
          p.charge = dt;
          p.fireBuf = 0;
          this.emit('charge', { x: p.x, y: p.y, z: p.z, id: p.id, weapon: type });
        }
        return;
      }
      if (w.charge) {
        if (p.charge > 0) {
          p.charge += dt;
          if (p.charge >= w.charge) { p.charge = 0; if (w.howl) this.fireHowl(p, w); else if (w.beam) this.fireBeam(p, w); else this.fireKnol(p, w); }
        } else if (want && p.cool <= 0 && !(type === 'knol' && p.blastCool > 0)) {
          p.charge = dt;
          p.fireBuf = 0;
          this.emit('charge', { x: p.x, y: p.y, z: p.z, id: p.id, weapon: type });
          this.noise(p.x, p.y, p.id, 700);
        }
        return;
      }
      p.charge = 0;
      // Semi-automatic (the Skeleton Gun): one shot per pull. Holding fires nothing more; a pull
      // made just before it is ready is kept for a moment (the buffer), extra clicks are ignored.
      // A pull stays armed while the trigger is held, so a click a bit early still fires the moment
      // the gun is ready; letting go (past the buffer) disarms it. Firing uses the pull up.
      if (w.semi) {
        if (p.pulled && p.fireBuf > 0) p.semiArmed = true;
        else if (!p.input.fire && !(p.fireBuf > 0)) p.semiArmed = false;
        if (!p.semiArmed) return;
      }
      if (!want || p.cool > 0 || p.reload > 0) return;
      // Not a round before the barrels are up to speed.
      if (w.spin && p.spin < 1) return;
      p.semiArmed = false;
      p.fireBuf = 0;
      if (this.loaded(p) <= 0) this.startReload(p);
      else this.fire(p, type, w);
    }

    // How far off the aim the sights are: [sideways, up] (up: away from the feet). The gun's kick, and where in this
    // step's look the click came (inp.la, inp.lp, src/game.js). For a guest both together, as its own screen showed them.
    kick(p) {
      const i = p.input, la = i.la || 0, lp = (i.lp || 0) * (p.inv ? -1 : 1);
      return i.guest ? [la, lp] : [p.punchY + la, p.punchP + lp];
    }

    fire(p, type, w) {
      const spread = this.spreadOf(p);
      p.cool = Math.min(0, p.cool) + w.rate;
      p.recoil = 1;
      p.invuln = 0;
      p.shotAt = this.time;
      p.shotType = type;
      const eye = eyeZ(p);
      // Two guns fire in turn, one from each hand.
      // Each barrel is turned in a touch so both meet the sight line at the gun's best range.
      const [ky, kp] = this.kick(p);
      let sx = p.x, sy = p.y, conv = 0, help = null;
      if (type === 'stay') {
        p.hand = p.hand ? 0 : 1;
        const side = p.hand ? 4 : -4;
        sx += -Math.sin(p.aim) * side; sy += Math.cos(p.aim) * side;
        conv = -side / w.ideal;
      }
      // A bottle or a Booget bomb is lobbed: it leaves a little above the sights.
      const lift = w.throw ? 0.14 : 0, up = p.inv ? -1 : 1;
      for (let i = 0; i < w.pellets; i++) {
        let da = (this.rand() - 0.5) * 2 * spread, dp = (this.rand() - 0.5) * 2 * spread;
        // (The same two rolls, for people as a circle, thicker in the middle: never outside what the crosshair shows.)
        if (p.assist) [da, dp] = inCircle(da, dp, spread);
        if (w.pellets > 1 && i > 0) {
          const ring = ((i - 1) / (w.pellets - 1)) * RH.TAU, R = p.assist ? 0.65 : 0.8;
          da = Math.cos(ring) * spread * R + da * 0.35;
          dp = Math.sin(ring) * spread * R + dp * 0.35;
        }
        let a = p.aim + ky + da + conv, q = tilt(p, kp + dp * up + lift);
        // The help behind the scenes (src/aim.js); a cone of pellets is helped as one.
        if (i === 0 && p.assist) help = w.pellets > 1 ? this.assist(p, w, p.aim + ky, tilt(p, kp), sx, sy, eye) : this.assist(p, w, a, q, sx, sy, eye);
        if (help) { a += help.da; q += help.dq; }
        const sp = w.speed * (w.pellets > 1 ? 0.92 + this.rand() * 0.16 : 1);
        // Four at once, a little apart both ways and all as fast, so they arrive together.
        if (w.four) {
          for (let n = 0; n < 4; n++) {
            const b = a + (n & 1 ? w.four : -w.four), r = q + (n & 2 ? w.four : -w.four), c = Math.cos(r) * sp;
            this.projectiles.push({
              id: this.shotNo = (this.shotNo || 0) + 1, x: sx, y: sy, z: eye, ox: sx, oy: sy, oz: eye,
              vx: Math.cos(b) * c, vy: Math.sin(b) * c, vz: Math.sin(r) * sp,
              owner: p.id, type, dmg: w.dmg, life: w.life, max: w.life, born: this.time, lag: p.lag || 0,
            });
          }
          continue;
        }
        const ch = Math.cos(q) * sp;
        this.projectiles.push({
          id: this.shotNo = (this.shotNo || 0) + 1, x: sx, y: sy, z: eye, ox: sx, oy: sy, oz: eye,
          vx: Math.cos(a) * ch, vy: Math.sin(a) * ch, vz: Math.sin(q) * sp,
          owner: p.id, type, dmg: w.dmg, life: w.life, max: w.life, born: this.time, lag: p.lag || 0,
        });
        this.brief(p, w, help, i);
        if (type === 'crossbow' && p.weapon && p.weapon.v) this.projectiles[this.projectiles.length - 1].v = 1;
        if (type === 'drek') this.drekShot(this.projectiles[this.projectiles.length - 1], p.weapon);
      }
      this.emit('shot', { x: p.x, y: p.y, z: eye, a: p.aim + ky, q: p.pitch + kp * up, id: p.id, weapon: type, hand: p.hand });
      this.noise(p.x, p.y, p.id, w.quiet ? 150 : w.throw ? 500 : 1700);
      if (w.push) this.recoilPush(p, w);
      if (w.burst) { p.burstN = w.burst - 1; p.burstT = w.gap; p.burstOf = type; }
      this.punch(p, type, w);
      this.spend(p);
    }

    // The revolver shoves whoever fires it away from where it points. On the feet that is a stumble, less the lower the
    // body is; in the air there is nothing to brace against. Fired at the floor in mid-air it lifts as well: once well,
    // a second time by half, and then no more until the feet have been down, so nobody can climb on it.
    recoilPush(p, w) {
      if (p.dashT > 0 || p.swim || p.veh >= 0) return;
      const up = p.inv ? -1 : 1, flat = Math.cos(p.pitch), low = RH.clamp(p.low || 0, 0, 2);
      const k = w.push * flat * (p.ground ? (low < 1 ? 1 - 0.45 * low : 0.55 - 0.43 * (low - 1)) : 0.88), bx = -Math.cos(p.aim), by = -Math.sin(p.aim);
      // Never beyond a good sprint that way.
      const add = Math.max(0, Math.min(k, PUSH_MOST - (p.vx * bx + p.vy * by)));
      p.vx += bx * add; p.vy += by * add;
      const down = -Math.sin(p.pitch) * up;
      if (p.ground || down < 0.25) return;
      const lift = [230, 115][p.kicks || 0] || 0, v = p.vz * up;
      p.kicks = (p.kicks || 0) + 1;
      if (lift) p.vz = up * Math.max(v, Math.min(v + lift * down, PUSH_LIFT));
    }

    // The cry leaves the beak as one word: K, the A's, H!!. More A's: more damage, a bigger word, a slower flight.
    fireKaah(p, w, held) {
      const n = kaahN(held), spread = this.spreadOf(p);
      p.cool = Math.min(0, p.cool) + w.rate;
      p.recoil = 1; p.invuln = 0; p.shotAt = this.time; p.shotType = 'meeuw';
      const eye = eyeZ(p);
      const [ky, kp] = this.kick(p);
      let da = (this.rand() - 0.5) * 2 * spread, dp = (this.rand() - 0.5) * 2 * spread;
      if (p.assist) [da, dp] = inCircle(da, dp, spread);
      let a = p.aim + ky + da, q = tilt(p, kp + dp + 0.02);
      const help = p.assist ? this.assist(p, w, a, q, p.x, p.y, eye) : null;
      if (help) { a += help.da; q += help.dq; }
      const sp = w.speed * (1 - n * 0.004), ch = Math.cos(q) * sp;
      this.projectiles.push({
        id: this.shotNo = (this.shotNo || 0) + 1, x: p.x, y: p.y, z: eye, ox: p.x, oy: p.y, oz: eye,
        vx: Math.cos(a) * ch, vy: Math.sin(a) * ch, vz: Math.sin(q) * sp,
        owner: p.id, type: 'meeuw', dmg: kaahDmg(n), n, life: w.life, max: w.life, born: this.time, lag: p.lag || 0,
      });
      this.brief(p, w, help);
      this.emit('shot', { x: p.x, y: p.y, z: eye, a: p.aim + ky, q: p.pitch + kp * (p.inv ? -1 : 1), id: p.id, weapon: 'meeuw', hand: p.hand, n });
      this.noise(p.x, p.y, p.id, 900 + n * 60);
      this.punch(p, 'meeuw', w);
      this.spend(p);
    }

    spend(p) {
      if (!p.weapon) {
        if (--p.pistolMag <= 0) this.startReload(p);
        return;
      }
      p.weapon.mag--;
      if (--p.weapon.ammo <= 0) { if (p.weapon.type !== 'drek' || !this.drekHopes(p.weapon)) this.emptied(p); }
      else if (p.weapon.mag <= 0) this.startReload(p);
    }

    // The gun in hand ran dry: the slot empties and the other slot comes up if it holds anything.
    emptied(p) {
      p.slots[p.active] = null;
      p.weapon = null;
      p.cool = Math.max(p.cool, 0.35);
      this.emit('empty', { x: p.x, y: p.y, z: p.z, id: p.id });
      if (p.slots[1 - p.active]) this.selectSlot(p, 1 - p.active);
    }

    selectSlot(p, i) {
      p.active = i;
      p.weapon = p.slots[i];
      const w = WEAPONS[heldType(p)];
      p.ads = 0; p.reload = 0; p.charge = 0; p.spin = 0; p.fireBuf = 0; p.shots = 0;
      p.cool = Math.max(p.cool, w.draw || 0.28);
      p.switchAt = this.time;
      this.emit('switch', { x: p.x, y: p.y, z: p.z, id: p.id, weapon: heldType(p), slot: i });
    }

    // Puts a weapon into a slot; the one in hand is kept up to date.
    putSlot(p, i, wpn) {
      p.slots[i] = wpn;
      if (i === p.active) p.weapon = wpn;
      p.blaster = hasType(p, 'knol');
    }

    fireKnol(p, w) {
      const [ky, kp] = this.kick(p), a = p.aim + ky, q = p.pitch + kp * (p.inv ? -1 : 1), eye = eyeZ(p);
      p.cool = 0.5;
      p.recoil = 1;
      p.invuln = 0;
      p.shotAt = this.time;
      p.shotType = 'knol';
      p.blastCool = p.blastTotal = w.rate;
      p.rewarded = false;
      const ch = Math.cos(q) * w.speed;
      this.projectiles.push({
        id: this.shotNo = (this.shotNo || 0) + 1, x: p.x, y: p.y, z: eye, ox: p.x, oy: p.y, oz: eye,
        vx: Math.cos(a) * ch, vy: Math.sin(a) * ch, vz: Math.sin(q) * w.speed,
        owner: p.id, type: 'knol', dmg: w.dmg, life: w.life, max: w.life, born: this.time,
      });
      // It kicks its owner backwards.
      p.vx -= Math.cos(a) * 260; p.vy -= Math.sin(a) * 260;
      this.emit('shot', { x: p.x, y: p.y, z: eye, a, q, id: p.id, weapon: 'knol' });
      this.noise(p.x, p.y, p.id, 2200);
      this.punch(p, 'knol', w);
    }

    // Landing a blast cuts the recharge from 8 seconds to 5.
    reward(owner) {
      const p = this.players[owner], w = WEAPONS.knol;
      if (p.rewarded || !p.alive) return;
      p.rewarded = true;
      p.blastCool = Math.max(0.01, p.blastCool - (w.rate - w.hitRate));
      p.blastTotal = w.hitRate;
      this.emit('knolhit', { x: p.x, y: p.y, z: p.z, id: p.id });
    }

    // Current hitbox capsules of player p, rebuilt only when its pose inputs change.
    hitboxes(p) {
      const cache = this.hbCache || (this.hbCache = []);
      const slot = p.hb !== undefined ? p.hb : p.id;
      const c = cache[slot] || (cache[slot] = { boxes: [], key: new Array(HB_KEYS.length + 1).fill(NaN), skel: RH.skeleton ? RH.skeleton.create() : null });
      const k = c.key;
      let same = k[0] === heldType(p);
      for (let i = 0; same && i < HB_KEYS.length; i++) same = k[i + 1] === p[HB_KEYS[i]];
      if (!same) {
        if (p.inv) {
          // Head down: the same body, built the right way up and turned over (as it is drawn: RH.turned, src/gravity.js).
          buildHitboxes(RH.turned(p, 0, this._hbUp || (this._hbUp = {})), c.boxes, c.skel);
          for (const o of c.boxes) { o.ay = -o.ay; o.by = -o.by; o.az = -o.az; o.bz = -o.bz; }
        } else buildHitboxes(p, c.boxes, c.skel);
        k[0] = heldType(p);
        for (let i = 0; i < HB_KEYS.length; i++) k[i + 1] = p[HB_KEYS[i]];
      }
      return c.boxes;
    }

    // Lag compensation. The host keeps the last moments (AIM.keep) of each fighter's pose; a shot by a
    // player who sees the world lag seconds late (the online guest) is tested against the target
    // as it stood then, so what the guest hit on screen is what counts.
    // An online guest's fighter moves here in the hops its commands come in; the others see it evened out
    // (p.sm, see src/game.js), so that is where it is kept.
    record() {
      const past = this.past || (this.past = []);
      const e = past.length && this.time - past[0].t > RH.AIM.keep ? past.shift() : { t: 0, s: this.players.map(() => ({})) };
      while (past.length && this.time - past[0].t > RH.AIM.keep) past.shift();
      e.t = this.time;
      for (const p of this.players) {
        const o = e.s[p.id];
        for (const k of HB_KEYS) o[k] = p[k];
        if (p.sm) { o.x += p.sm[0]; o.y += p.sm[1]; o.z += p.sm[2]; o.walk += p.sm[3]; o.stride = (o.stride + p.sm[4] + 1) % 1; }
      }
      past.push(e);
    }

    ghost(p, lag) {
      const past = this.past;
      if (!past || !past.length || !(lag > 0)) return p;
      const at = this.time - Math.min(lag, RH.AIM.keep - 0.05);
      let i = past.length - 1;
      while (i > 0 && past[i].t > at + 1e-9) i--;
      const next = past[Math.min(i + 1, past.length - 1)], A = past[i].s[p.id], B = next.s[p.id];
      const g = (this.ghosts || (this.ghosts = []))[p.id] || (this.ghosts[p.id] = {});
      Object.assign(g, p, A);
      // Between the two moments kept, unless something sudden came in between.
      const k = next.t > past[i].t ? RH.clamp((at - past[i].t) / (next.t - past[i].t), 0, 1) : 0;
      if (k > 0 && A.alive && B.alive && !A.inv === !B.inv && Math.abs(A.x - B.x) + Math.abs(A.y - B.y) + Math.abs(A.z - B.z) < 60) {
        for (const f of MIXED) g[f] = A[f] + (B[f] - A[f]) * k;
        g.aim = RH.wrapAngle(A.aim + RH.wrapAngle(B.aim - A.aim) * k);
        let s = B.stride - A.stride;
        if (s > 0.5) s -= 1; else if (s < -0.5) s += 1;
        g.stride = (A.stride + s * k + 1) % 1;
      }
      g.alive = p.alive && A.alive;
      g.hb = p.id + 4;
      return g;
    }

    // Where a part of p is right now, as an offset from its feet: [dx, dy, dz].
    // 'head' is the head sphere's centre, 'chest' the middle of the upper chest.
    aimOffset(p, part) {
      const boxes = this.hitboxes(p);
      const o = boxes[part === 'head' ? 0 : 2];
      return [(o.ax + o.bx) / 2 - p.x, (o.ay + o.by) / 2 - p.y, (o.az + o.bz) / 2 - p.z];
    }

    // Segment against a player's body: {t, x, y, z, part, kind, head} or null.
    // inflate is the projectile's radius. Dead players are not solid.
    bodyHit(t, x1, y1, z1, x2, y2, z2, inflate) {
      if (!t.alive || (t.veh >= 0 && this.shielded && this.shielded(t))) return null;
      inflate = inflate || 0;
      // Broad phase: the upright cylinder every part fits inside.
      const r = HIT_REACH + inflate;
      const h = RH.segHit(x1, y1, x2, y2, { circle: true, x: t.x, y: t.y, r, bbox: [t.x - r, t.y - r, t.x + r, t.y + r] });
      if (!h) return null;
      const top = t.z + (t.inv ? 3 : BODY + 6) + inflate, bottom = t.z - (t.inv ? BODY + 6 : 3) - inflate;
      if ((z1 > top && z2 > top) || (z1 < bottom && z2 < bottom)) return null;
      return hitboxRay(t, this.hitboxes(t), x1, y1, z1, x2, y2, z2, inflate, this);
    }

    fireBeam(p, w) {
      p.cool = Math.min(0, p.cool) + w.rate;
      p.recoil = 1;
      p.invuln = 0;
      p.shotAt = this.time; p.shotType = 'ray';
      const [ky, kp] = this.kick(p), x1 = p.x, y1 = p.y, z1 = eyeZ(p);
      let yaw = p.aim + ky, up = p.pitch + kp * (p.inv ? -1 : 1);
      const help = p.assist ? this.assist(p, w, yaw, up, x1, y1, z1) : null;
      if (help) { yaw += help.da; up += help.dq; }
      const ch = Math.cos(up), ux = Math.cos(yaw) * ch, uy = Math.sin(yaw) * ch, uz = Math.sin(up);
      const ex = x1 + ux * w.range, ey = y1 + uy * w.range, ez = z1 + uz * w.range;
      const skip = new Set(help && help.skip ? help.skip : []);
      let end = 1;
      for (;;) {
        const h = this.raycast3(x1, y1, z1, ex, ey, ez, skip);
        if (!h) break;
        if (h.o && (h.o.kind === 'crate' || h.o.kind === 'barrel')) {
          skip.add(h.o);
          this.damageProp(h.o, 100, p.id);
          continue;
        }
        end = h.t;
        break;
      }
      if (this.vehicleRay) {
        const vh = this.vehicleRay(x1, y1, z1, x1 + (ex - x1) * end, y1 + (ey - y1) * end, z1 + (ez - z1) * end, -1, 4);
        if (vh) { end *= vh.t; this.hitVehicleWith(vh.v, w.dmg, p.id, 'ray'); }
      }
      if (this.spirit) {
        const sh = this.spiritRay(x1, y1, z1, x1 + (ex - x1) * end, y1 + (ey - y1) * end, z1 + (ez - z1) * end, 4);
        if (sh) this.spiritHurt(sh, w.dmg, p.id, x1 + (ex - x1) * end * sh.t, y1 + (ey - y1) * end * sh.t, z1 + (ez - z1) * end * sh.t);
      }
      for (const t of this.players) {
        if (t.id === p.id || !t.alive) continue;
        // The beam is a thick bolt: a few units of slack around every part.
        const h = this.bodyHit(p.lag || p.assist ? this.ghost(t, Math.max(p.lag || 0, p.assist ? this.dt || 0 : 0)) : t, x1, y1, z1, x1 + (ex - x1) * end, y1 + (ey - y1) * end, z1 + (ez - z1) * end, 4);
        if (h && help && help.nohead && h.head) { h.head = false; h.kind = 'body'; }
        if (h) this.hurt(t, w.dmg * partMult(h.kind, 1.4), p.id, ux, uy, 'ray', h.head, h);
      }
      if (this.splish) this.splish(x1, y1, z1, x1 + (ex - x1) * end, y1 + (ey - y1) * end, z1 + (ez - z1) * end);
      this.emit('beam', { x: x1, y: y1, z: z1, x2: x1 + (ex - x1) * end, y2: y1 + (ey - y1) * end, z2: z1 + (ez - z1) * end, id: p.id });
      this.emit('shot', { x: x1, y: y1, z: z1, a: yaw, q: up, id: p.id, weapon: 'ray' });
      this.noise(p.x, p.y, p.id, 1900);
      this.punch(p, 'ray', w);
      if (p.weapon) p.weapon.mag--;
      if (p.weapon && --p.weapon.ammo <= 0) this.emptied(p);
    }

    stepProjectiles(dt) {
      const list = this.projectiles;
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i];
        const step = Math.min(dt, b.life);
        const grav = WEAPONS[b.type].gravity;
        if (grav) b.vz -= grav * (this.plumb ? this.pullAt(b.x, b.y) : 1) * step;
        if (b.type === 'stay') this.homeIn(b, step);
        const x2 = b.x + b.vx * step, y2 = b.y + b.vy * step, z2 = b.z + b.vz * step;
        b.life -= dt;
        let hit = this.raycast3(b.x, b.y, b.z, x2, y2, z2, b.skip);
        // An online guest's shots are tested against the target where the guest saw it; a person's quick round for a
        // moment against the very pose the trigger was pulled on (src/aim.js), so what looked like a hit is one.
        const back = b.quick ? b.lag + Math.min(this.time - b.born, RH.AIM.flight) : b.lag;
        for (const t of this.players) {
          if (t.id === b.owner || !t.alive) continue;
          // Bullets get a little slack round every part; rockets are fat and graze sooner.
          const h = this.bodyHit(back ? this.ghost(t, back) : t, b.x, b.y, b.z, x2, y2, z2, b.n ? kaahReach(b.n) : WEAPONS[b.type].rocket ? 9 : WEAPONS[b.type].fat || 2.5);
          if (h && (!hit || h.t < hit.t)) hit = { t: h.t, player: t, z: h.z, body: h };
        }
        // The spirit over Cloudhouse, and the wisps it sends out (src/spirit.js).
        if (this.spirit) {
          const sh = this.spiritRay(b.x, b.y, b.z, x2, y2, z2, WEAPONS[b.type].rocket ? 9 : WEAPONS[b.type].fat || 2.5);
          if (sh && (!hit || sh.t < hit.t)) hit = { t: sh.t, spirit: sh };
        }
        // Machines are hit too (the army base).
        if (this.vehicleRay) {
          const vh = this.vehicleRay(b.x, b.y, b.z, x2, y2, z2, -1, b.n ? kaahReach(b.n) : WEAPONS[b.type].rocket ? 9 : WEAPONS[b.type].fat || 2.5);
          if (vh && (!hit || vh.t < hit.t)) hit = { t: vh.t, veh: vh.v };
        }
        if (!hit) {
          if (this.splish) this.splish(b.x, b.y, b.z, x2, y2, z2);
          b.x = x2; b.y = y2; b.z = z2;
          const ab = this.airBox, bw = ab ? ab.hw : this.arena.w / 2 + 40, bh = ab ? ab.hh : this.arena.h / 2 + 40, top = ab ? ab.top : 900;
          if (b.life <= 0 || Math.abs(b.x) > bw || Math.abs(b.y) > bh || b.z > top || (this.plumb && b.z < -700)) {
            list.splice(i, 1);
            if (WEAPONS[b.type].rocket) this.explode(b.x, b.y, b.z, WEAPONS[b.type].radius, WEAPONS[b.type].splash, b.owner, b.type);
            else if (WEAPONS[b.type].throw && b.life <= 0) this.burst(b.type, b.x, b.y, b.z, b.owner);
            else if (b.type === 'drek') this.drekLand(b, b.x, b.y, b.z);
            else if (b.type === 'meeuw') this.dropKaah({ x: b.x, y: b.y, z: b.z, n: b.n, a: Math.atan2(b.vy, b.vx), nx: 0, ny: 0, up: false }, b.owner);
          }
          continue;
        }
        if (this.splish) this.splish(b.x, b.y, b.z, b.x + (x2 - b.x) * hit.t, b.y + (y2 - b.y) * hit.t, b.z + (z2 - b.z) * hit.t);
        const hx = b.x + (x2 - b.x) * hit.t, hy = b.y + (y2 - b.y) * hit.t, hz = b.z + (z2 - b.z) * hit.t;
        list.splice(i, 1);
        const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) || 1, ux = b.vx / sp, uy = b.vy / sp, uz = b.vz / sp;
        // Shotgun and SMG lose punch at the end of their reach.
        const fall = b.type === 'shotgun' || b.type === 'smg' ? RH.clamp(0.45 + (b.life / b.max) * 1.1, 0.45, 1) : 1;
        if (WEAPONS[b.type].throw) {
          // The first wall it meets turns it aside (it rings off and drops); the floor, a body or a
          // second wall breaks it: a flash, no fire, no damage.
          const wall = !hit.player && hit.o && !hit.top && !hit.under && (hit.nx || hit.ny);
          if (wall && !b.bounced) {
            b.bounced = 1;
            const d = b.vx * hit.nx + b.vy * hit.ny;
            b.vx = (b.vx - 2 * d * hit.nx) * 0.45; b.vy = (b.vy - 2 * d * hit.ny) * 0.45; b.vz *= 0.5;
            b.x = hx + hit.nx * 4; b.y = hy + hit.ny * 4; b.z = hz;
            list.splice(i, 0, b);
            this.emit('clink', { x: hx, y: hy, z: hz });
            continue;
          }
          this.burst(b.type, hx - ux * 6, hy - uy * 6, this.plumb ? hz - uz * 6 : Math.max(4, hz - uz * 6), b.owner);
          continue;
        }
        let took = false;
        if (hit.spirit) this.spiritHurt(hit.spirit, b.dmg * fall, b.owner, hx, hy, hz);
        else if (hit.player) {
          // Rockets do the same damage wherever they land; bullets care which part they hit.
          const w = WEAPONS[b.type], h = hit.body;
          // (A head it was not aimed at.)
          if (b.nohead && h.head) { h.head = false; h.kind = 'body'; }
          const head = !w.rocket && h.head;
          const done = this.hurt(hit.player, b.dmg * fall * (w.rocket ? 1 : partMult(h.kind, w.head || 1.5)), b.owner, ux, uy, b.type, head, h);
          took = done;
          // A long cry knocks them back.
          if (b.n && hit.player.alive) { const k = Math.min(1, b.n / 30); hit.player.vx += ux * 520 * k; hit.player.vy += uy * 520 * k; if (k > 0.3) { hit.player.vz += (hit.player.inv ? -140 : 140) * k; hit.player.ground = false; } }
          if (done && b.type === 'knol') this.reward(b.owner);
          if (done && hit.player.alive && w.link) this.connect(hit.player, b.owner, w, hx, hy, hz);
          if (done && hit.player.alive && w.bone) this.skeletonize(hit.player, b.owner, w, ux, uy);
          if (done && hit.player.alive && w.goo && this.gooify) this.gooify(hit.player, b.owner, w, ux, uy);
        } else if (hit.veh) {
          this.hitVehicleWith(hit.veh, b.dmg * fall, b.owner, b.type);
          this.emit('vhit', { x: hx, y: hy, z: hz, vid: hit.veh.id, weapon: b.type, id: b.owner });
        } else if (hit.o && hit.o.hp !== undefined) this.damageProp(hit.o, b.dmg * fall, b.owner);
        if (WEAPONS[b.type].rocket) {
          const w = WEAPONS[b.type];
          this._skipVeh = hit.veh || null;
          this.explode(hx - ux * 5, hy - uy * 5, hz - uz * 5, w.radius, w.splash, b.owner, b.type);
          this._skipVeh = null;
        } else if (b.type === 'meeuw') {
          // A hit word bursts into flying letters; a miss drops to the floor and lies there flapping.
          if (hit.player || hit.veh || hit.spirit) this.emit('kaahhit', { x: hx, y: hy, z: hz, n: b.n, a: Math.atan2(b.vy, b.vx), id: hit.player ? hit.player.id : -1 });
          // Under a roof the word drops from just below it, so it falls to the floor inside, not onto the roof.
          else this.dropKaah({ x: hx, y: hy, z: hit.under && hit.roof ? hz - 10 : hz, n: b.n, a: Math.atan2(b.vy, b.vx), nx: hit.nx || 0, ny: hit.ny || 0, up: hit.roof ? !!hit.top : !hit.o || !!hit.top }, b.owner);
        } else if (hit.spirit) {
          // Straight into the light: nothing to leave a mark on.
        } else if (b.type === 'drek') {
          const up = hit.veh ? false : hit.roof ? !!hit.top : !hit.o || !!hit.top;
          this.emit('dreksplat', { x: hx, y: hy, z: hz, nx: hit.nx || 0, ny: hit.ny || 0, up, under: !!hit.under, dx: ux, dy: uy, body: !!(hit.player || hit.veh), id: hit.player ? hit.player.id : -1 });
          this.noise(hx, hy, b.owner, 700);
          this.drekLand(b, hx - ux * 5, hy - uy * 5, hz - uz * 5, hit.player, took, hit.veh);
        } else if (b.type === 'groen') {
          // Slime splats on whatever it meets; on a floor, wall or roof it leaves its mark.
          const up = hit.veh ? false : hit.roof ? !!hit.top : !hit.o || !!hit.top;
          this.emit('groensplat', { x: hx, y: hy, z: hz, nx: hit.nx || 0, ny: hit.ny || 0, up, under: !!hit.under, dx: ux, dy: uy, body: !!(hit.player || hit.veh), id: hit.player ? hit.player.id : -1 });
        } else if (!hit.player) {
          this.emit('impact', { x: hx, y: hy, z: hz, nx: hit.nx || 0, ny: hit.ny || 0, up: hit.veh ? false : hit.roof ? !!hit.top : !hit.o || hit.top, kind: hit.veh ? 'vehicle' : hit.o ? hit.o.kind : hit.roof ? 'plank' : 'floor', deck: !!(hit.o && hit.o.deck) });
          // A bolt stays where it struck, unless that is something that moves or breaks.
          if (b.type === 'crossbow') this.emit('boltstick', { x: hx, y: hy, z: hz, dx: ux, dy: uy, dz: uz, keep: !hit.veh && !(hit.o && (hit.o.hp !== undefined || hit.o.deck || hit.o.loose !== undefined || hit.o.kind === 'bob')), v: b.v || 0 });
        }
      }
    }

    explode(x, y, z, radius, damage, owner, source) {
      // small: one of the quad launcher's bombs, which shoves a third as hard.
      const power = source === 'knol', small = !!(WEAPONS[source] && WEAPONS[source].small), shove = small ? 0.33 : 1;
      this.emit('explosion', { x, y, z, radius, power, small });
      this.noise(x, y, owner, 2000);
      for (const p of this.players) {
        if (!p.alive || (this.shielded && this.shielded(p))) continue;
        const dx = p.x - x, dy = p.y - y;
        const flat = RH.hypot(dx, dy) || 1;
        // Distance to the nearest part of the body, not to its middle.
        const near = hitboxDist(this.hitboxes(p), x, y, z), d = near.d;
        if (d > radius) continue;
        // A wall between the blast and the body shields it, however close (only a blast right on
        // the skin skips the check). Seen if the middle of the body, the head or the nearest part is.
        const lip = p.inv ? -2 : 2;
        if (d > 4 && !this.clear3(x, y, z + lip, p.x, p.y, p.z + lip * 20) && !this.clear3(x, y, z + lip, p.x, p.y, eyeZ(p)) && !this.clear3(x, y, z + lip, near.x, near.y, near.z)) continue;
        const k = 1 - 0.65 * (d / radius);
        p.vx += (dx / flat) * (power ? 900 : 420) * shove * k; p.vy += (dy / flat) * (power ? 900 : 420) * shove * k;
        p.vz += (power ? 260 : 170) * shove * (p.inv ? -k : k); p.ground = false;
        const done = this.hurt(p, damage * k * (p.id === owner ? (power ? 0.35 : 0.55) : 1), owner, dx / flat, dy / flat, power ? 'knol' : 'blast', false, near);
        if (done && power && p.id !== owner) this.reward(owner);
      }
      for (const o of this.crates.concat(this.barrels)) {
        if (o.dead) continue;
        if (RH.hypot(o.x - x, o.y - y) - 20 <= radius) this.damageProp(o, 100, owner);
      }
      // Machines in the blast (the one a rocket struck has already taken its hit).
      if (this.vehicles) for (const v of this.vehicles) {
        if (!v.alive || v === this._skipVeh) continue;
        const d = Math.max(0, Math.sqrt((v.x - x) ** 2 + (v.y - y) ** 2 + (v.z + 50 - z) ** 2) - (v.kind === 'drone' ? 20 : v.kind === 'mgx' ? 44 : 100));
        if (d > radius) continue;
        this.hitVehicleWith(v, damage * (1 - 0.65 * d / radius), owner, source || 'blast');
      }
    }

    // A missed word comes down where it stopped and lies across its line of flight, as wide as it
    // was drawn. Anyone but the one who screamed it who steps on or brushes the letters is nipped.
    dropKaah(e, owner) {
      // Where nothing lies still (Plumb) it bursts where it hit.
      if (this.plumb) { this.emit('kaahhit', { x: e.x, y: e.y, z: e.z, n: e.n, a: e.a, id: -1 }); return; }
      e.life = KAAH_FLOOR.life;
      const x = e.x + (e.nx || 0) * 8, y = e.y + (e.ny || 0) * 8;
      const down = this.raycast3(x, y, e.z + 4, x, y, e.z - 3000);
      const z = down ? e.z + 4 - 3004 * down.t : this.floorBelow(x, y);
      // The row stops at the first wall either way: no letters (and no bites) on the far side.
      const half = kaahReach(e.n), sx = -Math.sin(e.a), sy = Math.cos(e.a);
      const reach = (dir) => {
        const h = this.raycast3(x, y, z + 8, x + sx * half * dir, y + sy * half * dir, z + 8);
        return h ? Math.max(0, h.t * half - 6) : half;
      };
      e.lo = -reach(-1); e.hi = reach(1);
      this.emit('kaahdrop', e);
      (this.kaahs || (this.kaahs = [])).push({ x, y, z, a: e.a, half, lo: e.lo, hi: e.hi, t: KAAH_FLOOR.life, tick: 0, owner });
    }

    stepKaahs(dt) {
      const list = this.kaahs;
      if (!list || !list.length) return;
      for (let i = list.length - 1; i >= 0; i--) {
        const k = list[i];
        k.t -= dt;
        if (k.t <= 0) { list.splice(i, 1); continue; }
        k.tick -= dt;
        if (k.tick > 0) continue;
        k.tick += KAAH_FLOOR.tick;
        // The row runs across the line of flight.
        const sx = -Math.sin(k.a), sy = Math.cos(k.a);
        for (const p of this.players) {
          if (!p.alive || p.id === k.owner || p.flyT > 0 || p.veh >= 0 || p.z > k.z + 34 || p.z < k.z - 20) continue;
          const rx = p.x - k.x, ry = p.y - k.y;
          const along = RH.clamp(rx * sx + ry * sy, k.lo, k.hi);
          if (RH.hypot(rx - sx * along, ry - sy * along) > RH.PLAYER_R + KAAH_FLOOR.r) continue;
          if (!this.clear3(k.x + sx * along, k.y + sy * along, k.z + 8, p.x, p.y, p.z + 8)) continue;
          this.hurt(p, KAAH_FLOOR.dmg, k.owner, 0, 0, 'kaahfloor', false, { part: 'torso', x: p.x, y: p.y, z: p.z + 12 });
        }
      }
    }

    // Stay Connected hit: slowed, marked for the shooter, and every third connected hit stuns.
    connect(t, owner, w, x, y, z) {
      if (t.linkBy !== owner) t.linkHits = 0;
      t.linkBy = owner; t.linkT = w.link; t.slow = Math.max(t.slow, w.slow);
      t.linkHits++;
      if (t.linkHits >= 3) {
        t.linkHits = 0;
        t.stun = Math.max(t.stun, w.stun);
        this.emit('stun', { x, y, z, id: t.id, from: owner });
      } else this.emit('link', { x, y, z, id: t.id, from: owner, n: t.linkHits });
    }

    // Skeleton Gun hit: down to the bone. The flesh comes back when the heap has stood up again.
    skeletonize(t, owner, w, dx, dy) {
      if (t.flyT > 0 || t.goo > 0) return;
      t.bone = t.boneLen = w.bone;
      t.charge = 0; t.ads = 0; t.reload = 0; t.dashT = 0; t.dance = 0;
      t.vx *= 0.2; t.vy *= 0.2;
      this.emit('bone', { x: t.x, y: t.y, z: t.z, id: t.id, from: owner, t: w.bone, dx, dy });
    }

    // Eyeballs bend towards a target connected to their shooter, if it is ahead of them.
    homeIn(b, dt) {
      // The nearest of the shooter's connected targets that the eyeball is already heading towards.
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) || 1;
      let t = null, bd = Infinity, bx = 0, by = 0, bz = 0, bn = 1;
      for (const q of this.players) {
        if (q.id === b.owner || !q.alive || q.linkBy !== b.owner || q.linkT <= 0) continue;
        const tx = q.x - b.x, ty = q.y - b.y, tz = q.z + (q.inv ? -50 : 50) - b.z;
        const d = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
        const ahead = (tx * b.vx + ty * b.vy + tz * b.vz) / (d * sp);
        if (ahead < 0.7 || d >= bd) continue;
        t = q; bd = d; bx = tx; by = ty; bz = tz; bn = d;
      }
      if (!t) return;
      const k = Math.min(1, WEAPONS.stay.home * dt);
      b.vx += (bx / bn * sp - b.vx) * k; b.vy += (by / bn * sp - b.vy) * k; b.vz += (bz / bn * sp - b.vz) * k;
      const s2 = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) || 1;
      b.vx *= sp / s2; b.vy *= sp / s2; b.vz *= sp / s2;
    }

    // Yaraskyeet: a howl down a cone. Whoever stands in it, in sight, is thrown.
    fireHowl(p, w) {
      p.cool = Math.min(0, p.cool) + w.rate;
      p.recoil = 1; p.invuln = 0;
      p.shotAt = this.time; p.shotType = 'yeet';
      const [ky, kp] = this.kick(p), yaw = p.aim + ky, up = p.pitch + kp * (p.inv ? -1 : 1), ch = Math.cos(up);
      const ux = Math.cos(yaw) * ch, uy = Math.sin(yaw) * ch, uz = Math.sin(up);
      const x1 = p.x, y1 = p.y, z1 = eyeZ(p);
      const wall = this.raycast3(x1, y1, z1, x1 + ux * w.range, y1 + uy * w.range, z1 + uz * w.range);
      let end = wall ? wall.t * w.range : w.range;
      let caught = false;
      const hits = [];
      for (const t of this.players) {
        if (t.id === p.id || !t.alive || t.flyT > 0 || (this.shielded && this.shielded(t))) continue;
        // In the cone if any of head, chest or hips is: near the line, wider the further it reaches.
        for (const part of [[0, 66], [0, 50], [0, 34]]) {
          const tx = t.x - x1, ty = t.y - y1, tz = t.z + (t.inv ? -part[1] : part[1]) - z1;
          const along = tx * ux + ty * uy + tz * uz;
          if (along < 0 || along > w.range) continue;
          const off = Math.sqrt(Math.max(0, tx * tx + ty * ty + tz * tz - along * along));
          if (off > 26 + along * Math.tan(w.cone)) continue;
          if (!this.clear3(x1, y1, z1, t.x, t.y, z1 + tz)) continue;
          caught = true; end = Math.min(end, along); hits.push(t); break;
        }
      }
      for (const t of hits) if (this.hurt(t, w.dmg, p.id, ux, uy, 'yeet', false, null) && t.alive) this.launch(t, p.id);
      // Aimed down at your own feet with nobody in the cone: it throws you, unhurt, to the far side.
      const self = !caught && (p.inv ? -up : up) < -0.8 && p.alive && !(p.veh >= 0);
      if (self) { end = Math.min(end, 60); p.selfFly = true; this.launch(p, p.id); }
      // The Leader on the Army base can be thrown too, as often as the howl catches him: those howls
      // cost no charge, so the statue can be thrown for as long as you like.
      let free = false;
      if (!caught && !self && this.leaderYeet && this.leaderYeet(p, x1, y1, ux, uy)) caught = free = true;
      this.emit('howl', { x: x1, y: y1, z: z1, x2: x1 + ux * end, y2: y1 + uy * end, z2: z1 + uz * end, id: p.id, hit: caught });
      this.emit('shot', { x: x1, y: y1, z: z1, a: yaw, q: up, id: p.id, weapon: 'yeet' });
      this.noise(p.x, p.y, p.id, 2100);
      this.punch(p, 'yeet', w);
      if (free) return;
      if (p.weapon) p.weapon.mag--;
      if (p.weapon && --p.weapon.ammo <= 0) this.emptied(p);
    }

    // Starts a throw to the far side: the spot nearest the mirror image of where they stand,
    // never one close by.
    launch(t, owner) {
      const spots = this.plumb ? this.plumbSpawns(t.inv) : this.arena.spawns, clear = this.plumb ? 500 : 900;
      if (!spots.length) return;
      const mx = -t.x, my = this.arena.symmetry === 'mirror' ? t.y : -t.y;
      let best = spots[0], bv = Infinity;
      for (const s of spots) {
        if (RH.hypot(s.x - t.x, s.y - t.y) < clear) continue;
        const v = RH.hypot(s.x - mx, s.y - my) + this.rand() * 80;
        if (v < bv) { bv = v; best = s; }
      }
      t.fx0 = t.x; t.fy0 = t.y; t.fz0 = t.z; t.fx1 = best.x; t.fy1 = best.y;
      t.flyT = FLIGHT;
      t.charge = 0; t.reload = 0; t.ads = 0; t.dashT = 0; t.ground = false;
      t.ladder = -1; t.mantle = 0; t.mantleDir = 0;
      this.emit('yeet', { x: t.x, y: t.y, z: t.z, x2: best.x, y2: best.y, id: t.id, from: owner });
      this.noise(t.x, t.y, owner, 1800);
    }

    // One step along the throw's arc; lands stunned.
    fly(p, dt) {
      p.flyT = Math.max(0, p.flyT - dt);
      const k = 1 - p.flyT / FLIGHT, e = k * k * (3 - 2 * k) * 0.6 + k * 0.4;
      const nx = p.fx0 + (p.fx1 - p.fx0) * e, ny = p.fy0 + (p.fy1 - p.fy0) * e;
      p.vx = (nx - p.x) / Math.max(dt, 1e-4); p.vy = (ny - p.y) / Math.max(dt, 1e-4);
      p.x = nx; p.y = ny;
      // Between two plates there is less room to be thrown in, and from the upper one it goes the other way.
      const H = this.plumb ? 320 : FLIGHT_H, home = p.inv ? this.plumb.ceil : this.plumb ? 0 : this.floorUnder(p.fx1, p.fy1, STAND_H), up = p.inv ? -1 : 1;
      // From the height they were thrown at (a roof, a jump) to the floor they come down on.
      p.z = home + (p.fz0 - home) * (1 - k) + up * H * 4 * k * (1 - k);
      p.vz = up * H * 4 * (1 - 2 * k) / FLIGHT;
      p.ground = false;
      if (p.flyT <= 0) {
        p.x = p.fx1; p.y = p.fy1; p.z = home; p.vx = p.vy = p.vz = 0; p.ground = true;
        if (this.afloat) this.afloat(p);
        this.collide(p);
        // Thrown by your own howl: you land on your feet.
        if (!p.selfFly) p.stun = Math.max(p.stun, 0.55);
        p.selfFly = false;
        this.emit('land', { x: p.x, y: p.y, z: p.z, id: p.id, v: 700 });
        this.emit('yeetland', { x: p.x, y: p.y, z: p.z, id: p.id });
        this.noise(p.x, p.y, p.id, 1200);
      }
    }

    burst(type, x, y, z, owner) {
      if (WEAPONS[type].dance) this.boogie(x, y, z, owner);
      else this.flashBang(x, y, z, owner);
    }

    // Booget bomb: the ball pops up to head height and spins; every opponent in reach who it
    // can see starts to dance. The thrower dances with nobody.
    boogie(x, y, z, owner) {
      const w = WEAPONS.boogie;
      const bz = this.plumb ? RH.clamp(z, 56, this.plumb.ceil - 56) : Math.max(z, 56);
      this.emit('boogie', { x, y, z: bz, id: owner, t: w.disco, r: w.danceR });
      this.noise(x, y, owner, 1500);
      (this.discos || (this.discos = [])).push({ x, y, z: bz, t: w.disco, owner });
      for (const p of this.players) {
        if (!p.alive || p.id === owner || p.flyT > 0 || (this.shielded && this.shielded(p))) continue;
        const ex = p.x, ey = p.y, ez = p.z + (eyeZ(p) - p.z) * 0.6;
        const d = Math.sqrt((ex - x) * (ex - x) + (ey - y) * (ey - y) + (ez - bz) * (ez - bz));
        if (d > w.danceR) continue;
        if (d > 8 && !this.clear3(x, y, bz, ex, ey, ez)) continue;
        this.startDance(p, w.dance + this.rand() * (w.danceMax - w.dance), owner);
      }
    }

    startDance(p, t, owner) {
      // Goo has no feet to dance with.
      if (p.goo > 0) return;
      const fresh = p.dance <= 0;
      // danceLen - dance is the dance's own clock, so a longer second dose extends it smoothly.
      if (fresh) { p.danceLen = t; p.danceMove = Math.floor(this.rand() * 5); }
      else if (t > p.dance) p.danceLen += t - p.dance;
      p.dance = Math.max(p.dance, t);
      p.charge = 0; p.ads = 0; p.reload = 0; p.dashT = 0;
      if (fresh) this.emit('dance', { x: p.x, y: p.y, z: p.z, id: p.id, t, from: owner, move: p.danceMove });
    }

    // A hanging Booget ball keeps pulling in whoever walks under it in its first moments.
    stepDiscos(dt) {
      if (!this.discos) return;
      const w = WEAPONS.boogie;
      for (let i = this.discos.length - 1; i >= 0; i--) {
        const c = this.discos[i];
        c.t -= dt;
        if (c.t <= 0) { this.discos.splice(i, 1); continue; }
        if (w.disco - c.t > 1.2) continue;
        for (const p of this.players) {
          if (!p.alive || p.id === c.owner || p.dance > 0 || p.flyT > 0 || (this.shielded && this.shielded(p))) continue;
          if (RH.hypot(p.x - c.x, p.y - c.y) > w.danceR * 0.75) continue;
          if (!this.clear3(c.x, c.y, c.z, p.x, p.y, p.z + (eyeZ(p) - p.z) * 0.6)) continue;
          this.startDance(p, w.dance + this.rand() * (w.danceMax - w.dance) * 0.5, c.owner);
        }
      }
    }

    // Fles-Beng: everyone who can see the burst goes white, the thrower too. Closer and
    // facing it is worse. No damage.
    flashBang(x, y, z, owner) {
      const w = WEAPONS.bottle;
      this.emit('flashbang', { x, y, z, id: owner });
      this.noise(x, y, owner, 1500);
      (this.clouds || (this.clouds = [])).push({ x, y, z: this.plumb ? z : Math.max(30, z), t: w.cloud, owner });
      for (const p of this.players) {
        if (!p.alive || (this.shielded && this.shielded(p))) continue;
        const ex = p.x, ey = p.y, ez = eyeZ(p);
        const d = Math.sqrt((ex - x) * (ex - x) + (ey - y) * (ey - y) + (ez - z) * (ez - z));
        if (d > w.flash) continue;
        if (d > 8 && !this.clear3(x, y, z, ex, ey, ez)) continue;
        // Looking towards it: full flash. Facing away still catches some of it.
        const fx = (x - ex) / (d || 1), fy = (y - ey) / (d || 1);
        const facing = Math.cos(p.aim) * fx + Math.sin(p.aim) * fy;
        const k = (1 - 0.65 * (d / w.flash)) * (0.5 + 0.5 * Math.max(0, facing));
        const t = Math.min(BLIND_MAX, w.blind * k);
        if (t < 0.25) continue;
        p.blind = Math.max(p.blind, t);
        this.emit('blind', { x: p.x, y: p.y, z: p.z, id: p.id, t, from: owner });
      }
    }

    // The glare left by a Fles-Beng: walking into it keeps you dazzled.
    stepClouds(dt) {
      if (!this.clouds) return;
      const w = WEAPONS.bottle;
      for (let i = this.clouds.length - 1; i >= 0; i--) {
        const c = this.clouds[i];
        c.t -= dt;
        if (c.t <= 0) { this.clouds.splice(i, 1); continue; }
        for (const p of this.players) {
          if (!p.alive || RH.hypot(p.x - c.x, p.y - c.y) > w.cloudR || (this.plumb && Math.abs(midZ(p) - c.z) > w.cloudR) || (this.shielded && this.shielded(p))) continue;
          if (p.blind < 1.1) { if (p.blind <= 0) this.emit('blind', { x: p.x, y: p.y, z: p.z, id: p.id, t: 1.1, from: c.owner }); p.blind = 1.1; }
        }
      }
    }

    damageProp(o, dmg, owner) {
      if (o.dead) return;
      o.hp -= dmg;
      if (o.hp > 0) return;
      o.dead = true;
      o.respawn = o.kind === 'barrel' ? 28 : 24;
      this.worldVersion++;
      if (o.kind === 'barrel') this.pending.push({ t: 0.09, x: o.x, y: o.y, z: 24, radius: 140, damage: 70, owner });
      else this.emit('break', { x: o.x, y: o.y, z: 36, size: o.w });
    }

    // hit: optional {part, x, y, z} where the body was struck.
    hurt(p, dmg, from, dx, dy, weapon, head, hit) {
      if (this.over || !p.alive) return false;
      // Just back, or bones: nothing gets through, and whoever shot is told so.
      if ((p.invuln > 0 || p.bone > 0) && hit && from >= 0 && from !== p.id) this.emit('ward', { x: hit.x, y: hit.y, z: hit.z, id: p.id, from });
      if (p.invuln > 0) return false;
      if (this.sandbox && p.id === 0) return false;
      // Bones cannot be hurt: the skeleton is already as dead as it looks.
      if (p.bone > 0) return false;
      // Goo (Die Groene) soaks up most of a shot, but bits of it fly off.
      // Lightning takes exactly the share it rolled, whatever stands in between.
      if (weapon !== 'storm' && p.goo > 0 && this.gooSplash) dmg *= this.gooSplash(p, from, dx, dy, dmg, weapon, hit);
      // Shots from a jetpack in flight hit for less.
      const flyer = from >= 0 && from !== p.id ? this.players[from] : null;
      if (weapon !== 'storm' && flyer && flyer.jetOn && !flyer.ground && !(flyer.veh >= 0) && !(flyer.flyT > 0)) dmg *= JET_DMG;
      p.hp -= dmg;
      p.flash = 1;
      p.lastHit = this.time;
      p.lastHitHead = !!head;
      // Who last hurt them, for the credit when the building or their own blast finishes the job.
      if (from !== p.id && from >= 0) { p.hitBy = from; p.hitByT = this.time; }
      // The shooter's side of the hit, for markers and the confirm tick.
      const by = from !== p.id ? this.players[from] : null;
      if (by) by.dealt = { t: this.time, head: !!head, dmg, kill: p.hp <= 0, weapon };
      const at = hit && hit.x !== undefined ? hit : null;
      this.emit('hit', { x: at ? at.x : p.x, y: at ? at.y : p.y, z: at ? at.z : p.z + (head ? 66 : 42) * (p.inv ? -1 : 1), dx, dy, id: p.id, dmg, from, weapon, head: !!head, part: hit ? hit.part : null });
      // A drone pilot who is hit drops the tablet: the link is lost and the drone flies home.
      if (p.veh >= 0 && this.vehicles && this.vehicles[p.veh] && this.vehicles[p.veh].kind === 'drone' && p.hp > 0) {
        this.exitVehicle(p, true);
        this.emit('vlost', { x: p.x, y: p.y, z: p.z, id: p.id });
      }
      if (p.hp > 0) return true;
      p.hp = 0;
      if (p.veh >= 0 && this.vehicles) {
        const v = this.vehicles[p.veh];
        if (v) { v.driver = -1; if (v.kind === 'drone' && v.alive) v.auto = 'home'; if (v.kind === 'tel') v.mode = 0; }
        p.veh = -1;
      }
      p.chute = 0;
      p.alive = false;
      // Killed as goo: whatever was lying about dries up on its own.
      if (p.goo > 0) { this.emit('goodie', { x: p.x, y: p.y, z: p.z, id: p.id }); p.goo = 0; p.gooOut = 0; if (this.gooDrop) this.gooDrop(p.id); }
      p.charge = 0; p.reload = 0; p.ads = 0; p.boost = 0; p.storm = 0; p.tp = 0; p.jetOn = false;
      p.respawn = RESPAWN_TIME;
      // The gun in hand falls; the Knol never does.
      if (p.weapon && p.weapon.ammo > 0 && p.weapon.type !== 'knol') this.drop(p.x, p.y, p.weapon, p.z);
      p.weapon = null; p.slots = [null, null]; p.blaster = false; p.flyT = 0;
      p.ladder = -1; p.mantle = 0; p.mantleDir = 0;
      // Blowing yourself up gives the point away: to the other player, or in a crowd to whoever
      // hurt you last (within 8 s). With nobody to credit, the fall costs you a point instead.
      const self = from === p.id || !this.players[from];
      let scorer = from;
      if (self) {
        if (this.players.length === 2) scorer = 1 - p.id;
        else scorer = p.hitBy >= 0 && p.hitBy !== p.id && this.time - p.hitByT < 8 ? p.hitBy : -1;
      }
      p.hitBy = -1;
      if (scorer >= 0) this.players[scorer].score++;
      else p.score = Math.max(0, p.score - 1);
      this.emit('death', { x: p.x, y: p.y, z: p.z, dx, dy, id: p.id, by: scorer, weapon, self, head: !!head });
      if (scorer >= 0 && this.players[scorer].score >= this.toWin) {
        this.over = true;
        this.winner = scorer;
        for (const q of this.players) q.charge = 0;
      }
      return true;
    }

    drop(x, y, weapon, z) {
      if (this.plumb) return this.plumbDrop(x, y, weapon, z);
      // Weapons never fall into the pit.
      const q = { x, y };
      RH.pitPush(this.arena.turntable, q, this.turntable.angle);
      // A gun dropped up on something (a raked row, a balcony, a container) lies on it, not inside it.
      const gz = z > 0 ? this.floorUnder(q.x, q.y, z) : 0;
      this.pickups.push({ id: this.nextPickupId++, x: q.x, y: q.y, z: gz, item: weapon.type, v: weapon.v || 0, ammo: weapon.ammo, mag: weapon.mag, hits: weapon.hits, prize: weapon.prize, active: true, timer: 0, dropped: true, ttl: 12 });
    }

    // The highest top under (x, y) at or below height z (a body's feet there would come to rest on it).
    floorUnder(x, y, z) {
      let floor = this.plumb ? VOID : 0;
      for (const o of this.solids()) {
        if (o.dead || o.bound || o.height > z + 8) continue;
        const b = o.bbox;
        if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
        if (o.circle ? RH.hypot(x - o.x, y - o.y) < o.r : RH.pointInPts(x, y, o.pts)) floor = Math.max(floor, o.height);
      }
      for (const r of this.roofs) {
        const top = RH.roofTop(r, x, y);
        if (top !== null && !r.ceiling && top <= z + 8) floor = Math.max(floor, top);
      }
      return floor;
    }

    stepPickups(p) {
      const press = p.input.swap && !p.swapHeld;
      for (let i = 0; i < this.pickups.length; i++) {
        const k = this.pickups[i];
        if (!k.active || k.gone) continue;
        const kz = k.z || 0;
        if (RH.hypot(p.x - k.x, p.y - k.y) > PICK_R) continue;
        // Loot on the other plate (Plumb) is out of reach, whatever is close by.
        if (this.plumb) { if ((k.up ? 1 : 0) !== p.inv || Math.abs(p.z - kz) > 50) continue; }
        else if (p.z > kz + 50 || p.z < kz - (k.dry < kz ? 46 : 30)) continue;
        if (k.item === 'medkit') {
          if (p.hp >= 100) continue;
          p.hp = Math.min(100, p.hp + 50);
          this.take(k, p);
          continue;
        }
        // Spring Boots: no slot, one charge of a big second jump in the air. One at a time.
        if (k.item === 'boots') {
          if (p.boost > 0) continue;
          p.boost = 1;
          this.take(k, p);
          continue;
        }
        // Jetpack: no slot, 30 s of flight. One at a time.
        if (k.item === 'jetpack') {
          if (p.jet > 0) continue;
          p.jet = JET_FUEL;
          this.take(k, p);
          continue;
        }
        // Lightning cloud: no slot, two strikes (src/storm.js). Another one fills it up again.
        if (k.item === 'storm') {
          if (!this.stormTake || !this.stormTake(p)) continue;
          this.take(k, p);
          continue;
        }
        // /tp: no slot, three trips back to where you put it down (src/tp.js). Another one fills it up again.
        if (k.item === 'tp') {
          if (!this.tpTake || !this.tpTake(p)) continue;
          this.take(k, p);
          continue;
        }
        // Smile Dog: no slot, a dog at heel for 40 s (src/smile.js).
        if (k.item === 'smile') {
          if (!this.summonPet) continue;
          this.summonPet(p);
          this.take(k, p);
          continue;
        }
        const knol = k.item === 'knol', w = WEAPONS[k.item];
        const ammo = knol ? Infinity : k.ammo == null ? w.ammo : k.ammo;
        const fresh = () => (knol ? { type: 'knol', ammo: Infinity, mag: Infinity } : { type: k.item, v: k.v || 0, hits: k.hits || 0, prize: !!k.prize, ammo, mag: w.mag ? Math.min(k.mag != null ? k.mag : w.mag, ammo) : ammo });
        // Already carried: top it up.
        const same = p.slots.findIndex((s) => s && s.type === k.item);
        if (same >= 0) {
          const s = p.slots[same];
          if (knol || s.ammo >= w.ammo) continue;
          s.ammo = Math.min(w.ammo, s.ammo + ammo);
          // Filled up, the Beerput counts its three from the start.
          if (s.type === 'drek') { s.mag = s.ammo; s.hits = s.air = 0; s.prize = false; s.run = (s.run || 0) + 1; }
          this.take(k, p);
          continue;
        }
        // A free slot: the one in hand first (out goes the sidearm), else the other.
        const free = !p.slots[p.active] ? p.active : !p.slots[1 - p.active] ? 1 - p.active : -1;
        if (free >= 0) {
          this.putSlot(p, free, fresh());
          if (knol) p.blastCool = 0;
          if (free === p.active) this.selectSlot(p, free);
          this.take(k, p);
          continue;
        }
        // Both full: E trades the gun in hand for it.
        if (!press) continue;
        const old = p.weapon;
        this.putSlot(p, p.active, fresh());
        if (knol) p.blastCool = 0;
        this.selectSlot(p, p.active);
        this.take(k, p);
        if (old && old.type !== 'knol' && old.ammo > 0) this.drop(p.x, p.y, old, p.z);
        break;
      }
    }

    take(k, p) {
      let taken = false;
      k.active = false;
      if (k.dropped) k.gone = true;
      else if (k.loot) { const g = this.rotation.groups[k.group]; if (g && g.spots.includes(k)) taken = true; }
      // Refills come at uneven times.
      else k.timer = k.wait = k.sandbox ? 0.8 : RESPAWN[k.item] * (0.6 + this.rand() * 0.8);
      this.emit('pickup', { x: k.x, y: k.y, z: (k.z || 0) + (k.up ? -20 : 20), item: k.item, id: p.id });
      this.noise(p.x, p.y, p.id, 480);
      // Last, for it may be somewhere else after this.
      if (taken) this.rotation.taken(k);
    }

    stepWorld(dt) {
      this.rotation.step();
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const k = this.pickups[i];
        if (k.dropped) {
          k.ttl -= dt;
          if (k.gone || k.ttl <= 0) this.pickups.splice(i, 1);
        } else if (!k.active && !k.gone) {
          k.timer -= dt;
          if (k.timer <= 0) {
            k.active = true;
            // The gallery shows every make in turn.
            if (k.sandbox) k.v = ((k.v || 0) + 1) % RH.makesOf(k.item);
            // A sky spot matches its copy if that still lies there, else both draw anew.
            if (k.sky) { const o = this.pickups.find((q) => q.id === k.pair); k.item = o && o.active ? o.item : this.rotation.high(); }
            this.emit('restock', { x: k.x, y: k.y, z: (k.z || 0) + (k.up ? -20 : 20), item: k.item });
          }
        }
      }
      for (const list of [this.crates, this.barrels]) {
        for (const o of list) {
          if (!o.dead) continue;
          o.respawn -= dt;
          if (o.respawn > 0) continue;
          if (this.players.some((p) => p.alive && RH.hypot(p.x - o.x, p.y - o.y) < 70)) { o.respawn = 2; continue; }
          o.dead = false;
          o.hp = o.maxHp;
          if (o.kind === 'barrel' && this.drumRoll) this.drumRoll(o);
          this.worldVersion++;
        }
      }
    }
  }

  // A solid's name in src/fits.js.
  RH.fitKey = (o) => `${o.kind}@${o.x.toFixed(0)},${o.y.toFixed(0)}`;
  Object.assign(RH, { LADDER, eyeZ, midZ, VOID, GRAVITY, GOO, gooTall, kaahReach, pitchLimit, KAAH_FLOOR, Game, toWinFor, WEAPONS, heldType, hasType, FLIGHT, RESPAWN, JET_FUEL, BLIND_MAX, SPEED, DASH_COOLDOWN, TURN_WARN, TURN_TIME, PICK_R, EYE, BODY, STAND_H, BOOST_JUMP, PIT_DEPTH, LIMB_MULT, eyeOf, bodyOf, STANCE_EYE, STANCE_BODY, STANCE_SPEED, HIT_PARTS, HIT_REACH, buildHitboxes, hitboxRay, hitboxDist });
})(globalThis.RH = globalThis.RH || {});
