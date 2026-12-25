// Machines on the army base: tanks, fighter jets, drones and ballistic-missile launchers.
// Anyone on foot can climb into any free machine (E). Host-side simulation, no DOM: runs headless.
// An online guest steps only the machine it drives itself, ahead of the host's word (src/networld.js): on it
// (this.guest) nothing here is fired, hurt, broken or blown up, that is all the host's.
// Units as everywhere: 40 = 1 m, z up, sim y "south". Angles: yaw a points along (cos a, sin a),
// turning right is yaw going up.
(function (RH) {
  'use strict';

  const Game = RH.Game;
  if (!Game) return;
  const P = Game.prototype;
  const G = 392; // 9.8 m/s^2

  // ---- What each machine is ----------------------------------------------------------------
  const KIND = {
    // A main battle tank: slow, very tough, a cannon that drops its shells over range and a coaxial MG.
    tank: { hp: 1000, len: 304, wid: 146, top: 100, maxF: 500, maxB: 260, accel: 250, brake: 560, turn: 0.95, turret: 0.95, gunMin: -0.14, gunMax: 0.34, gunRate: 0.55,
      reload: 3.4, mgRate: 0.085, mgHeat: 70, smokeCd: 24, reach: 240, circles: [[-100, 0, 72], [0, 0, 74], [100, 0, 72]], seatZ: 104 },
    // A light fighter: 14 m long, 9 m span.
    jet: { hp: 480, len: 560, span: 360, reach: 320, stall: 1050, rotate: 1120, cruise: 2300, gunRate: 0.055, gunAmmo: 480, missiles: 4, bombs: 2, flares: 4,
      thrust: 1, drag: 1, roll: 3.4, circles: [[-200, 0, 46], [0, 0, 50], [200, 0, 42], [-60, 150, 38], [-60, -150, 38]], seatZ: 118 },
    // A quadcopter flown from a tablet: the pilot's body stays where it was.
    drone: { hp: 45, reach: 130, speed: 560, climb: 360, battery: 90, gunRate: 0.1, ammo: 150, grenades: 3, r: 22, circles: [[0, 0, 22]] },
    // An eight-wheeled launcher with one ballistic missile on its erector.
    tel: { hp: 650, len: 440, wid: 122, top: 140, maxF: 330, maxB: 150, accel: 150, brake: 420, turn: 0.55, reach: 260, reload: 22, rig: 0.55, erect: 1.15, minR: 900, maxR: 16000, lockR: 560,
      circles: [[-150, 0, 62], [0, 0, 62], [150, 0, 62]], seatZ: 110 },
    // The Machine-Gun Extreme: a steel bowl on a fan with a heavy machine gun on a ring round its rim. It goes where the
    // stick says and hangs still without it. The gunner stands in it: the hull covers the legs, the rest can be hit.
    // floor: how high they stand in it; rim: how high it comes; hover: how far off the ground it hangs by itself.
    // Heat runs from 0 to 1. shot: what a round adds; cool: what a second off the trigger takes away, after wait; soak: how
    // much of it creeps into the steel per round, and dry: how much of that a second gives back. The more has crept in, the
    // faster it heats, the slower it cools and the longer it stays shut when it overheats: lock[0], and up to lock[1] more.
    mgx: { hp: 560, len: 124, wid: 104, top: 58, reach: 135, speed: 780, climb: 460, accel: 1500, turn: 4.6, swing: 10, gunMin: -1.15, gunMax: 1.15, r: 52, tall: 104, floor: 18, rim: 58, hover: 26, ceiling: 2400,
      gunRate: 0.07, spool: 0.28, shot: 1 / 64, cool: 0.42, wait: 0.3, soak: 1 / 170, dry: 0.045, lock: [1.8, 3.6], circles: [[0, 0, 52]], makes: 3 },
  };
  // The Red Comet: the one hot-rodded jet each side keeps in its own hangar (livery 'comet' in the layout).
  // The same machine to everything else (kind 'jet'), with more push, less drag, a quicker roll and thinner skin.
  // boom: the Thunderclap. t: seconds of burst; cd: from one press to the next; vmax: the speed it runs up to;
  // sonic: where the shock breaks; low, high: the least height it lights at, and the most it still hits the ground from;
  // reach: how far off its path the shock wave hits; dmg, vdmg: on a body and on a machine, right beside it.
  const COMET = Object.assign({}, KIND.jet, { hp: 420, thrust: 1.11, drag: 0.9, roll: 3.95,
    boom: { t: 1.3, cd: 14, vmax: 4800, sonic: 3950, low: 200, high: 700, reach: 820, dmg: 62, vdmg: 165, stun: 0.6 } });
  // What this very machine can do: its kind's numbers, or the Red Comet's own.
  const specOf = (v) => (v.comet ? COMET : KIND[v.kind]);
  const RESPAWN = { tank: 30, jet: 40, drone: 20, tel: 45, mgx: 30 };
  // Now and then the depot sends the unicorn (UNICORN: how often) in place of a tank: the same machine to drive, with a
  // horn for a gun that fires confetti, a little weaker than the real thing.
  const UNICORN = 0.32;
  const LABEL = { tank: 'Tank', jet: 'Jet', drone: 'Drone', tel: 'Missile launcher', mgx: 'Machine-Gun Extreme' };
  const MGX_NAME = ['Anvil', 'Black Forge', 'Chrome Maw'];
  // A machine's name for the player to read.
  const labelOf = (v) => (v && v.comet ? 'Red Comet' : v && v.uni ? 'Unicorn tank' : v ? LABEL[v.kind] || v.kind : '');

  // ---- Ordnance -----------------------------------------------------------------------------
  // dmg: hit on a person; vdmg: hit on a machine; r/splash/vsplash: blast radius and its damage.
  const ORD = {
    shell:   { speed: 6200, grav: G, life: 3.2, dmg: 120, vdmg: 340, r: 210, splash: 105, vsplash: 140, inflate: 8 },
    // The unicorn's: a shell packed with confetti, and sprinkles.
    konfetti: { speed: 6200, grav: G, life: 3.2, dmg: 106, vdmg: 300, r: 200, splash: 92, vsplash: 124, inflate: 8 },
    sprinkle: { speed: 15000, grav: 0, life: 0.24, dmg: 12.5, vdmg: 12.5, inflate: 2.5, bullet: true },
    mg:      { speed: 15000, grav: 0, life: 0.24, dmg: 14, vdmg: 14, inflate: 2.5, bullet: true },
    cannon:  { speed: 26000, grav: 0, life: 0.6, dmg: 30, vdmg: 30, r: 46, splash: 8, vsplash: 0, inflate: 6, bullet: true },
    xmg:     { speed: 15000, grav: 0, life: 0.3, dmg: 15, vdmg: 15, inflate: 2.5, bullet: true },
    dgun:    { speed: 13000, grav: 0, life: 0.32, dmg: 11, vdmg: 11, inflate: 2.5, bullet: true },
    aam:     { speed: 0, grav: 0, life: 6.5, dmg: 70, vdmg: 420, r: 230, splash: 70, vsplash: 300, inflate: 14, fuse: 120 },
    bomb:    { speed: 0, grav: G, life: 14, dmg: 230, vdmg: 700, r: 360, splash: 230, vsplash: 560, inflate: 10 },
    grenade: { speed: 0, grav: G, life: 8, dmg: 105, vdmg: 160, r: 170, splash: 105, vsplash: 140, inflate: 4 },
    icbm:    { speed: 0, grav: 0, life: 40, dmg: 420, vdmg: 1500, r: 660, splash: 420, vsplash: 1400, inflate: 24 },
    flare:   { speed: 0, grav: 90, life: 3.2 },
  };
  // How much of a hit a machine's armour lets through, by what hit it.
  const ARMOR = {
    tank:  { bullet: 0.15, rifle: 0.3, cannon: 0.35, rocket: 5, knol: 4, ray: 2, beam: 2, blast: 1 },
    tel:   { bullet: 0.4, rifle: 0.6, cannon: 0.8, rocket: 6, knol: 4, ray: 2, beam: 2, blast: 1.1 },
    jet:   { bullet: 0.85, rifle: 1.4, cannon: 1, rocket: 6, knol: 4, ray: 2, beam: 2, blast: 1.3 },
    mgx:   { bullet: 0.35, rifle: 0.6, cannon: 0.8, rocket: 5, knol: 4, ray: 2, beam: 2, blast: 1.2 },
    drone: { bullet: 1, rifle: 1, cannon: 1, rocket: 3, knol: 3, ray: 2, beam: 2, blast: 1 },
  };
  const NAMES = { shell: 'Tank shell', mg: 'Tank MG', konfetti: 'Confetti cannon', sprinkle: 'Sprinkle gun', cannon: 'Jet cannon', aam: 'Missile', bomb: 'Bomb', dgun: 'Drone gun', xmg: 'Machine-Gun Extreme', grenade: 'Drone grenade', kamikaze: 'Kamikaze drone',
    icbm: 'Ballistic missile', crush: 'Run over', crash: 'Crash', wreck: 'Exploding wreck', thunder: 'Thunderclap' };
  const BULLETS = new Set(['pistol', 'revolver', 'burst', 'crossbow', 'mini', 'smg', 'ar', 'shotgun', 'stay', 'bone', 'meeuw', 'groen', 'drek', 'mg', 'sprinkle', 'dgun', 'xmg']);
  const armorClass = (type) => (BULLETS.has(type) ? 'bullet' : type === 'rifle' ? 'rifle' : type === 'cannon' ? 'cannon' : type === 'launcher' || type === 'quad' ? 'rocket'
    : type === 'knol' ? 'knol' : type === 'ray' ? 'ray' : 'blast');

  // ---- Small vector helpers (arrays [x, y, z]) ----------------------------------------------
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len3 = (a) => Math.sqrt(dot(a, a));
  const norm = (a) => { const l = len3(a) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // Rotate unit vectors a toward b by angle t (both perpendicular): a' = a cos + b sin, b' = b cos - a sin.
  function turn(a, b, t) {
    const c = Math.cos(t), s = Math.sin(t);
    for (let i = 0; i < 3; i++) { const ai = a[i], bi = b[i]; a[i] = ai * c + bi * s; b[i] = bi * c - ai * s; }
  }
  // Keep the jet's frame square: f forward, r right, u up (r = u x f, u = f x r).
  function orthoFrame(v) {
    norm(v.f);
    const r = cross(v.u, v.f); norm(r);
    const u = cross(v.f, r); norm(u);
    v.r = r; v.u = u;
  }
  const BODY_MID = 40;
  // A guest's own machine that has run into its end stops there this long: the host's word on it is on its way.
  const HOLD = 0.4;
  const dirOf = (aim, pitch) => [Math.cos(aim) * Math.cos(pitch), Math.sin(aim) * Math.cos(pitch), Math.sin(pitch)];

  // Segment (local) against an axis-aligned box centred at c with half sizes h: entry t or -1.
  function segBox(px, py, pz, dx, dy, dz, cx, cy, cz, hx, hy, hz) {
    let t0 = 0, t1 = 1;
    const o = [px - cx, py - cy, pz - cz], d = [dx, dy, dz], h = [hx, hy, hz];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < -h[i] || o[i] > h[i]) return -1; continue; }
      let a = (-h[i] - o[i]) / d[i], b = (h[i] - o[i]) / d[i];
      if (a > b) { const t = a; a = b; b = t; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) return -1;
    }
    return t0;
  }

  // ---- Setup ----------------------------------------------------------------------------------
  P.vehInit = function () {
    const a = this.arena;
    // Its own dice, from the match's seed: nothing else rolls differently for it.
    this.uniDice = RH.rng(((this.seed || 1234) ^ 0x71c3a5e9) >>> 0);
    this.mkDice = RH.rng(((this.seed || 1234) ^ 0x2f6e2b1d) >>> 0);
    // Which machines stand ready: 'all', 'ground' (no jets) or 'none' (this.machines, from the room's rules).
    const homes = (a.vehicles || []).filter((h) => this.machines !== 'none' && (this.machines !== 'ground' || h.kind !== 'jet'));
    this.vehicles = homes.map((h, i) => this.makeVehicle(h, i));
    this.ord = [];
    this.vsmokes = [];
    this.ordId = 1;
    this.airBox = a.air ? { hw: a.air.w / 2, hh: a.air.h / 2, top: a.air.ceiling } : { hw: a.w / 2, hh: a.h / 2, top: 900 };
    const rs = (a.layout.vehicles && a.layout.vehicles.respawn) || {};
    this.vehRespawn = Object.assign({}, RESPAWN, rs);
  };

  P.makeVehicle = function (home, i) {
    const comet = home.kind === 'jet' && home.livery === 'comet', k = specOf({ kind: home.kind, comet });
    const v = { id: i, kind: home.kind, comet, side: home.side, home, alive: true, hp: k.hp, maxHp: k.hp, driver: -1, lastDriver: -1, lastBy: -1, lastByT: -99, respawn: 0, wreck: 0, version: 0 };
    this.resetVehicle(v);
    return v;
  };

  // Back on its spot, as new.
  P.resetVehicle = function (v) {
    const h = v.home, k = specOf(v);
    Object.assign(v, {
      x: h.x, y: h.y, z: v.kind === 'drone' ? 12 : 0, vx: 0, vy: 0, vz: 0, yaw: h.a, speed: 0, alive: true, hp: k.hp, driver: -1, wreck: 0, cool: 0, fired: -9, recoil: 0,
      ground: true, burn: 0, dmgT: -9, firedType: '',
    });
    v.version = (v.version || 0) + 1;
    if (v.kind === 'tank') Object.assign(v, { uni: this.uniDice() < UNICORN, tur: 0, gun: 0, weapon: 0, heat: 0, overheat: 0, smokeCd: 0, mgCool: 0, trackL: 0, trackR: 0, accel: 0, turnRate: 0 });
    if (v.kind === 'jet') {
      Object.assign(v, { f: [Math.cos(h.a), Math.sin(h.a), 0], u: [0, 0, 1], r: [0, 0, 0], throttle: 0, burner: 0, gear: 1, ammo: k.gunAmmo, missiles: k.missiles, bombs: k.bombs, flares: k.flares,
        rearm: 0, flareCd: 0, lock: -1, lockT: 0, lockKind: '', roll: 0, pitchRate: 0, rollRate: 0, yawRate: 0, g: 1, stall: 0, out: 0, ail: 0, elev: 0, rud: 0, gunHeat: 0,
        boomT: 0, boomCd: 0, sonic: 0, boomHit: null });
      orthoFrame(v);
    }
    if (v.kind === 'drone') Object.assign(v, { cam: h.a, camP: -0.25, battery: KIND.drone.battery, ammo: KIND.drone.ammo, grenades: KIND.drone.grenades, rotor: 0, docked: true, home: h, auto: '', striking: 0, strike: null, sx: 0, sy: 0, sz: 0, strikeT: 0 });
    // mk: which of its three makes stands there. quiet: seconds since the last round; lockT: how long this overheating lasts in all.
    if (v.kind === 'mgx') Object.assign(v, { mk: Math.floor(this.mkDice() * k.makes), tur: 0, gun: 0, spool: 0, heat: 0, soak: 0, overheat: 0, lockT: 0, quiet: 9, accel: 0, rotor: 0, floorZ: 0 });
    if (v.kind === 'tel') Object.assign(v, { mode: 0, erect: 0, rig: 0, loaded: true, reload: 0, lock: -1, queued: false, tx: h.x + Math.cos(h.a) * 2000, ty: h.y + Math.sin(h.a) * 2000, steer: 0, missile: -1 });
  };

  // ---- Who is where ---------------------------------------------------------------------------
  // In a tank, jet or launcher the body is inside and cannot be hit; a drone pilot stands in the open, and whoever flies
  // the Machine-Gun Extreme sticks out of the top of it.
  P.shielded = function (p) { const v = p.veh >= 0 && this.vehicles[p.veh]; return !!v && v.kind !== 'drone' && v.kind !== 'mgx'; };
  // In a machine that carries the body along (all but the drone, whose pilot stays behind).
  P.seated = function (p) { const v = p.veh >= 0 && this.vehicles && this.vehicles[p.veh]; return !!v && v.kind !== 'drone'; };
  // Puts whoever is in a machine where it is.
  P.seatRider = function (p, v) { p.x = v.x; p.y = v.y; p.z = v.kind === 'mgx' ? v.z + KIND.mgx.floor : v.z; p.vx = v.vx; p.vy = v.vy; p.vz = v.vz; p.ground = true;
    // At the gun of a Machine-Gun Extreme: where it points (src/skeleton.js puts the hands on it).
    p.mount = v.kind === 'mgx' ? 1 : 0; if (p.mount) { p.mountA = v.yaw + v.tur; p.mountG = v.gun; } };
  // Standing at the gun of a Machine-Gun Extreme: that machine, else null.
  P.gunnerOf = function (p) { const v = p.veh >= 0 && this.vehicles && this.vehicles[p.veh]; return v && v.kind === 'mgx' ? v : null; };
  P.vehOf = function (p) { return p.veh >= 0 ? this.vehicles[p.veh] : null; };

  // The machine a person on foot could climb into right now, if any.
  P.vehNear = function (p) {
    if (!this.vehicles || !p.alive || p.veh >= 0 || p.flyT > 0 || p.chute) return null;
    let best = null, bd = Infinity;
    for (const v of this.vehicles) {
      if (!v.alive || v.driver >= 0) continue;
      const k = KIND[v.kind];
      if (v.kind === 'jet' && (!v.ground || Math.abs(v.speed) > 160)) continue;
      if (v.kind === 'drone' && !v.docked) continue;
      const d = RH.hypot(p.x - v.x, p.y - v.y);
      if (d < k.reach && d < bd && Math.abs(p.z - (v.kind === 'drone' ? 0 : v.z)) < 120) { bd = d; best = v; }
    }
    return best;
  };

  P.vehLabel = (kind) => LABEL[kind] || kind;

  // E pressed on foot: climb in if something is in reach. Returns true when it took the press.
  P.vehTryEnter = function (p) {
    if (!this.vehicles || !this.vehicles.length) return false;
    const press = p.input.swap && !p.swapHeld;
    if (!press) return false;
    const v = this.vehNear(p);
    if (!v) return false;
    this.enterVehicle(p, v);
    return true;
  };

  P.enterVehicle = function (p, v) {
    p.veh = v.id; v.driver = p.id; v.lastDriver = p.id;
    p.seatT = 0; p.ads = 0; p.reload = 0; p.charge = 0; p.spin = 0; p.dashT = 0; p.vehFireHeld = !!p.input.fire;
    p.vehAdsHeld = !!p.input.ads; p.vehJumpHeld = !!p.input.jump; p.vehDashHeld = !!p.input.dash; p.vehCycleHeld = !!p.input.cycle; p.vehReloadHeld = !!p.input.reload;
    // The eyes start where the machine looks.
    const look = this.vehLook(v);
    p.input.aim = p.aim = look[0];
    p.input.pitch = p.pitch = look[1];
    if (v.kind === 'drone') { p.droneX = p.x; p.droneY = p.y; v.docked = false; v.auto = ''; v.cam = p.aim; }
    else { p.vx = p.vy = p.vz = 0; }
    if (v.kind === 'mgx') { p.stance = 0; p.low = 0; this.seatRider(p, v); }
    p.invuln = 0;
    this.emit('venter', { x: v.x, y: v.y, z: v.z, id: p.id, vid: v.id, kind: v.kind });
    this.noise(v.x, v.y, p.id, 700);
  };

  // Which way someone climbing in finds the machine looking: [aim, pitch].
  P.vehLook = function (v) {
    const look = v.kind === 'tank' || v.kind === 'mgx' ? v.yaw + v.tur : v.kind === 'drone' ? v.cam : v.kind === 'tel' && v.mode ? Math.atan2(v.ty - v.y, v.tx - v.x) : v.yaw;
    return [RH.wrapAngle(look), v.kind === 'tank' || v.kind === 'mgx' ? v.gun : v.kind === 'drone' ? v.camP : 0];
  };

  // Out on foot, beside the machine; out of a jet in the air means ejecting under a parachute.
  P.exitVehicle = function (p, quiet) {
    const v = this.vehOf(p);
    p.veh = -1;
    if (!v) return;
    v.driver = -1;
    if (v.kind === 'tel') { v.mode = 0; }
    if (v.kind === 'drone') { v.striking = 0; v.strike = null; }
    if (v.kind === 'drone') {
      // Back to the body, which never left; the drone flies itself home.
      p.aim = p.input.aim = Math.atan2(v.y - p.y, v.x - p.x);
      p.pitch = p.input.pitch = 0;
      if (v.alive) v.auto = 'home';
      if (!quiet) this.emit('vexit', { x: p.x, y: p.y, z: p.z, id: p.id, vid: v.id, kind: v.kind });
      return;
    }
    if (v.kind === 'mgx') {
      const drop = v.z - (v.floorZ || 0), a = v.yaw + v.tur;
      p.aim = p.input.aim = RH.wrapAngle(a); p.pitch = p.input.pitch = 0;
      p.invuln = Math.max(p.invuln, 0.4); p.swapHeld = true;
      if (drop < 44 && v.z < 44) {
        const spot = this.exitSpot(v);
        p.x = spot[0]; p.y = spot[1]; p.z = 0; p.vx = p.vy = p.vz = 0; p.ground = true;
      } else {
        // Out over the back of the rim; from any height, under a parachute.
        p.x = v.x; p.y = v.y; p.z = v.z + KIND.mgx.rim + 34;
        p.vx = v.vx * 0.5 - Math.cos(a) * 190; p.vy = v.vy * 0.5 - Math.sin(a) * 190; p.vz = 240; p.ground = false;
        if (drop > 240) { p.chute = 1; p.chuteT = 0; }
      }
      if (!quiet) this.emit('vexit', { x: p.x, y: p.y, z: p.z, id: p.id, vid: v.id, kind: v.kind });
      return;
    }
    const airborne = v.kind === 'jet' && (!v.ground || Math.abs(v.speed) > 260);
    if (airborne) {
      // Ejection seat: up and clear, then the chute.
      p.x = v.x + v.u[0] * 160; p.y = v.y + v.u[1] * 160; p.z = Math.max(60, v.z + v.u[2] * 160 + 80);
      p.vx = v.vx * 0.35 + v.u[0] * 200; p.vy = v.vy * 0.35 + v.u[1] * 200; p.vz = Math.max(260, v.vz * 0.3 + 520);
      p.ground = false; p.chute = 1; p.chuteT = 0;
      this.emit('eject', { x: p.x, y: p.y, z: p.z, id: p.id, vid: v.id });
    } else {
      const spot = this.exitSpot(v);
      p.x = spot[0]; p.y = spot[1]; p.z = 0; p.vx = p.vy = p.vz = 0; p.ground = true;
      if (!quiet) this.emit('vexit', { x: p.x, y: p.y, z: 0, id: p.id, vid: v.id, kind: v.kind });
    }
    p.aim = p.input.aim = v.kind === 'tank' ? v.yaw + v.tur : v.yaw;
    p.pitch = p.input.pitch = 0;
    p.invuln = Math.max(p.invuln, 0.4);
    p.swapHeld = true;
  };

  // A free patch of ground next to a machine: left, right, behind, in front.
  P.exitSpot = function (v) {
    const k = KIND[v.kind], c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    const side = (k.wid || k.span || 120) / 2 + 40, back = (k.len || 200) / 2 + 40;
    const tries = [[0, -side], [0, side], [-back, 0], [back, 0], [-back, -side], [-back, side]];
    const hw = this.arena.w / 2 - 30, hh = this.arena.h / 2 - 30;
    for (const [f, l] of tries) {
      const x = v.x + c * f - s * l, y = v.y + s * f + c * l;
      if (Math.abs(x) > hw || Math.abs(y) > hh) continue;
      let ok = true;
      for (const o of this.solids()) if (!o.dead && o.height > 44 && !(o.base >= RH.BODY) && RH.circleTouches(x, y, RH.PLAYER_R + 4, o)) { ok = false; break; }
      if (ok) return [x, y];
    }
    return [RH.clamp(v.x, -hw, hw), RH.clamp(v.y, -hh, hh)];
  };

  // ---- A person's step while in a machine (called from stepPlayer) ---------------------------
  P.stepRider = function (p, dt) {
    const v = this.vehOf(p), inp = p.input;
    p.seatT = (p.seatT || 0) + dt;
    if (!v || !v.alive) { this.exitVehicle(p, true); return; }
    const press = inp.swap && !p.swapHeld;
    p.swapHeld = inp.swap;
    if (press && p.seatT > 0.35) { this.exitVehicle(p); return; }
    p.aim = inp.aim;
    p.pitch = RH.clamp(inp.pitch || 0, -1.5, 1.5);
    if (v.kind === 'drone') {
      // The body stands still with the tablet; looking is the drone's.
      p.vx = p.vy = 0;
      this.fall(p, dt);
      return;
    }
    this.seatRider(p, v);
  };

  // ---- All machines, every step ---------------------------------------------------------------
  P.stepVehicles = function (dt) {
    if (!this.vehicles) return;
    for (const v of this.vehicles) {
      if (!v.alive) { this.stepWreck(v, dt); continue; }
      const p = v.driver >= 0 ? this.players[v.driver] : null;
      const inp = p && p.alive ? p.input : null;
      this.vehStep(v, inp, p, dt);
      if (p && p.veh === v.id && v.kind !== 'drone') this.seatRider(p, v);
      // Burning below a fifth: it cooks off on its own.
      if (v.alive && v.hp < v.maxHp * 0.2 && v.kind !== 'drone') {
        v.burn += dt;
        if (v.burn > 7) this.damageVehicle(v, v.maxHp, v.lastBy >= 0 && this.time - v.lastByT < 12 ? v.lastBy : -1, 'wreck');
      }
      if (p) this.vehHeld(p, inp);
    }
    this.separateVehicles();
    this.stepOrdnance(dt);
    for (let i = this.vsmokes.length - 1; i >= 0; i--) { const s = this.vsmokes[i]; s.t -= dt; s.r = Math.min(s.max, s.r + dt * 260); if (s.t <= 0) this.vsmokes.splice(i, 1); }
  };

  // One machine's own step: its clocks, its motion and what its crew does with it.
  P.vehStep = function (v, inp, p, dt) {
    v.recoil = Math.max(0, v.recoil - dt * 2.2);
    v.cool -= dt;
    if (v.kind === 'tank') this.stepTank(v, inp, p, dt);
    else if (v.kind === 'jet') this.stepJet(v, inp, p, dt);
    else if (v.kind === 'drone') this.stepDrone(v, inp, p, dt);
    else if (v.kind === 'tel') this.stepTel(v, inp, p, dt);
    else if (v.kind === 'mgx') this.stepMgx(v, inp, p, dt);
  };
  // Edge flags for the next step.
  P.vehHeld = function (p, inp) {
    p.vehFireHeld = !!inp.fire; p.vehAdsHeld = !!inp.ads; p.vehJumpHeld = !!inp.jump; p.vehDashHeld = !!inp.dash;
    p.vehCycleHeld = !!inp.cycle; p.vehReloadHeld = !!inp.reload; p.vehS1 = !!inp.slot1; p.vehS2 = !!inp.slot2;
  };

  const edge = (p, key, held) => !!p && !!p.input[key] && !p[held];
  const fwdSide = (inp) => {
    if (!inp) return [0, 0];
    const c = Math.cos(inp.aim), s = Math.sin(inp.aim);
    return [RH.clamp(inp.mx * c + inp.my * s, -1, 1), RH.clamp(-inp.mx * s + inp.my * c, -1, 1)];
  };

  // A person drives a ground machine relative to where they look, not to the hull: W goes the way
  // the camera faces, A to its left, and so on. The hull swings round to the wanted heading (a tank
  // pivots on its tracks, wheels steer while rolling), and a wish to go mostly backwards reverses
  // instead of turning all the way round. So the keys never flip when the turret is turned away.
  // Bots drive hull-relative (inp.hullDrive): throttle and turn straight through.
  P.driveIntent = function (v, k, inp, carLike, dt) {
    if (!inp) { v.rev = 0; return [0, 0]; }
    if (inp.hullDrive) return fwdSide(inp);
    const mag = Math.min(1, RH.hypot(inp.mx || 0, inp.my || 0));
    if (mag < 0.12) { v.wantT = 0; return [0, 0]; }
    const want = Math.atan2(inp.my, inp.mx), diff = RH.wrapAngle(want - v.yaw);
    // Hysteresis: start reversing past ~110 degrees off the nose, stop under ~75; at speed, finish
    // the brake first so a tap the other way does not flip a fast hull end for end.
    const fast = Math.abs(v.speed) > k.maxF * 0.45;
    if (v.rev) { if (Math.abs(diff) < 1.3 && !(fast && v.speed < 0)) v.rev = 0; }
    else if (Math.abs(diff) > 1.92 && !(fast && v.speed > 0)) v.rev = 1;
    const head = v.rev ? RH.wrapAngle(want + Math.PI) : want;
    const err = RH.wrapAngle(head - v.yaw), align = Math.cos(err);
    const dir = v.rev ? -1 : 1;
    let fwd, steer = RH.clamp(err * 2.6, -1, 1);
    if (carLike) {
      // Wheels: must roll to turn; ease off in a sharp turn but never stop dead.
      fwd = dir * mag * RH.clamp(0.35 + align * 0.75, 0.35, 1);
      if (v.rev) steer = -steer;
    } else {
      // Tracks: pivot on the spot when far off, roll on as the nose comes round.
      fwd = dir * mag * RH.clamp((align - 0.35) / 0.55, 0, 1);
    }
    v.wantT = (v.wantT || 0) + dt;
    return [fwd, steer];
  };

  // Ground machines: speed along the hull, a turn rate, and pushing out of what they hit.
  P.groundMove = function (v, k, want, steer, dt, carLike) {
    const target = want >= 0 ? want * k.maxF : want * k.maxB;
    const braking = Math.sign(target) !== Math.sign(v.speed) && Math.abs(v.speed) > 5 || Math.abs(target) < Math.abs(v.speed);
    const rate = (braking ? k.brake : k.accel) * dt;
    const before = v.speed;
    v.speed += RH.clamp(target - v.speed, -rate, rate);
    v.accel = (v.speed - before) / Math.max(dt, 1e-4);
    // Tracks turn on the spot; wheels only turn while rolling.
    const turnK = carLike ? RH.clamp(v.speed / 160, -1, 1) : 1 - 0.35 * Math.min(1, Math.abs(v.speed) / k.maxF);
    v.turnRate = steer * k.turn * turnK;
    v.yaw = RH.wrapAngle(v.yaw + v.turnRate * dt);
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    v.vx = c * v.speed; v.vy = s * v.speed; v.vz = 0;
    v.x += v.vx * dt; v.y += v.vy * dt; v.z = 0;
    this.vehCollide(v, k);
  };

  // Pushes a machine out of walls; it rolls over anything knee-high and crushes crates and barrels.
  P.vehCollide = function (v, k) {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      let mx = 0, my = 0, n = 0;
      // What is anywhere near it, picked out once for all its circles.
      const near = [], X0 = v.x - 700, X1 = v.x + 700, Y0 = v.y - 700, Y1 = v.y + 700;
      for (const o of this.solids()) { const b = o.bbox; if (b[2] >= X0 && b[0] <= X1 && b[3] >= Y0 && b[1] <= Y1) near.push(o); }
      for (const [f, l, r] of k.circles) {
        const q = { x: v.x + c * f - s * l, y: v.y + s * f + c * l };
        for (const o of near) {
          if (o.dead || !o.move || o.bound) continue;
          if (o.base >= (k.top || 100) || o.height <= 44) continue;
          if (o.kind === 'crate' || o.kind === 'barrel') {
            if (!this.guest && RH.circleTouches(q.x, q.y, r, o)) this.damageProp(o, 999, v.driver >= 0 ? v.driver : (v.lastDriver >= 0 ? v.lastDriver : 0));
            continue;
          }
          const ox = q.x, oy = q.y;
          if (RH.pushOut(q, r, o)) { mx += q.x - ox; my += q.y - oy; n++; }
        }
      }
      if (!n) break;
      hit = true;
      v.x += mx / Math.max(1, n * 0.6); v.y += my / Math.max(1, n * 0.6);
    }
    if (hit) {
      const loss = Math.abs(v.speed) > 180 ? 0.55 : 0.85;
      if (Math.abs(v.speed) > 250) this.emit('vbump', { x: v.x, y: v.y, z: 30, vid: v.id, v: Math.abs(v.speed) });
      v.speed *= loss;
    }
    const R = (k.len || 2 * k.r) / 2, hw = this.arena.w / 2 - R * 0.5, hh = this.arena.h / 2 - R * 0.5;
    if (Math.abs(v.x) > hw || Math.abs(v.y) > hh) { v.x = RH.clamp(v.x, -hw, hw); v.y = RH.clamp(v.y, -hh, hh); v.speed *= 0.5; }
  };

  // Ground machines (and jets on the ground) shove each other apart.
  P.separateVehicles = function () {
    const list = this.vehicles.filter((v) => v.alive && v.kind !== 'drone' && v.z < 60);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) this.shovePair(list[i], list[j], null);
  };
  // own: only that one of the two gives way (a guest moves no machine but its own; the other's share is the host's).
  P.shovePair = function (a, b, own) {
    if (RH.hypot(a.x - b.x, a.y - b.y) > 700) return;
    const ka = KIND[a.kind], kb = KIND[b.kind];
    const ca = Math.cos(a.yaw), sa = Math.sin(a.yaw), cb = Math.cos(b.yaw), sb = Math.sin(b.yaw);
    for (const [f1, l1, r1] of ka.circles) for (const [f2, l2, r2] of kb.circles) {
      const ax = a.x + ca * f1 - sa * l1, ay = a.y + sa * f1 + ca * l1, bx = b.x + cb * f2 - sb * l2, by = b.y + sb * f2 + cb * l2;
      const dx = bx - ax, dy = by - ay, d = RH.hypot(dx, dy), m = r1 + r2;
      if (d >= m || d < 1e-6) continue;
      const push = (m - d) / 2, nx = dx / d, ny = dy / d;
      // The heavier one gives less.
      const wa = a.kind === 'tank' ? 0.3 : 0.7, wb = b.kind === 'tank' ? 0.3 : 0.7, sum = wa + wb;
      if (own) {
        const k = own === a ? -wa : wb;
        own.x += nx * push * 2 * k / sum; own.y += ny * push * 2 * k / sum;
        own.speed *= 0.7;
        continue;
      }
      a.x -= nx * push * 2 * wa / sum; a.y -= ny * push * 2 * wa / sum;
      b.x += nx * push * 2 * wb / sum; b.y += ny * push * 2 * wb / sum;
      const rel = Math.abs(a.speed || 0) + Math.abs(b.speed || 0);
      if (rel > 300) {
        this.emit('vbump', { x: (ax + bx) / 2, y: (ay + by) / 2, z: 40, vid: a.id, v: rel });
        // A fast jet on the ground into a tank wrecks it.
        if (a.kind === 'jet' && Math.abs(a.speed) > 600) this.damageVehicle(a, a.maxHp, b.driver, 'crash');
        if (b.kind === 'jet' && Math.abs(b.speed) > 600) this.damageVehicle(b, b.maxHp, a.driver, 'crash');
      }
      a.speed *= 0.7; b.speed *= 0.7;
    }
  };

  // Called from collide(): people are pushed out of machines; a fast one runs them over.
  P.vehPush = function (p) {
    if (!this.vehicles || this.seated(p)) return false;
    let hit = false;
    for (const v of this.vehicles) {
      if (v.kind === 'drone') continue;
      if (!v.alive && v.wreck <= 0) continue;
      if (Math.abs(v.x - p.x) > 400 || Math.abs(v.y - p.y) > 400) continue;
      const k = KIND[v.kind];
      const top = v.kind === 'jet' ? v.z + 190 : (k.top || 100) + 40;
      if (p.z > top - 10 || p.z + RH.BODY < v.z) continue;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      for (const [f, l, r] of k.circles) {
        const cx = v.x + c * f - s * l, cy = v.y + s * f + c * l;
        const dx = p.x - cx, dy = p.y - cy, d = RH.hypot(dx, dy), m = r + RH.PLAYER_R;
        if (d >= m) continue;
        const speed = v.alive ? Math.abs(v.speed || 0) : 0;
        // A flying steel bowl knocks down whoever it meets; it does not run them over.
        if (v.kind === 'mgx') {
          if (speed > 330 && p.alive && p.invuln <= 0 && !this.guest && !(p.ramT > this.time)) {
            p.ramT = this.time + 0.9;
            const by = v.driver >= 0 ? v.driver : p.id, l = speed || 1;
            this.emit('vbump', { x: p.x, y: p.y, z: p.z + 40, vid: v.id, v: speed });
            this.hurt(p, 42, by, v.vx / l, v.vy / l, 'crush', false, null);
            p.vx += v.vx * 0.9; p.vy += v.vy * 0.9; p.vz += 190; p.ground = false;
            if (!p.alive) return true;
          }
          if (d < 1e-6) p.x += m; else { p.x = cx + dx / d * m; p.y = cy + dy / d * m; }
          hit = true;
          continue;
        }
        if (speed > 170 && p.alive && v.alive && p.invuln <= 0 && !this.guest) {
          const by = v.driver >= 0 ? v.driver : v.lastDriver >= 0 && v.lastDriver !== p.id ? v.lastDriver : p.id;
          this.hurt(p, 250, by, c, s, 'crush', false, null);
          if (!p.alive) return true;
        }
        if (d < 1e-6) { p.x += m; } else { p.x = cx + dx / d * m; p.y = cy + dy / d * m; }
        hit = true;
      }
    }
    return hit;
  };

  // ---- Tank -----------------------------------------------------------------------------------
  P.stepTank = function (v, inp, p, dt) {
    const k = KIND.tank;
    const [fwd, side] = this.driveIntent(v, k, inp, false, dt);
    // Steering eases in and out so the hull does not snap from one pivot to the other.
    v.steer = (v.steer || 0) + (side - (v.steer || 0)) * Math.min(1, dt * 9);
    this.groundMove(v, k, fwd, v.steer, dt, false);
    // Each track's speed (the view runs the treads by it): opposite ways in a pivot.
    const halfW = k.wid / 2;
    v.trackL = v.speed + v.turnRate * halfW; v.trackR = v.speed - v.turnRate * halfW;
    // The turret chases the eyes; the gun follows within its limits. The hull carries both.
    if (inp) {
      const want = RH.wrapAngle(inp.aim - v.yaw - v.tur);
      v.tur = RH.wrapAngle(v.tur + RH.clamp(want, -k.turret * dt, k.turret * dt));
      const g = RH.clamp(inp.pitch, k.gunMin, k.gunMax);
      v.gun += RH.clamp(g - v.gun, -k.gunRate * dt, k.gunRate * dt);
    }
    v.heat = Math.max(0, v.heat - dt * 18);
    if (v.overheat > 0) v.overheat = Math.max(0, v.overheat - dt);
    v.smokeCd = Math.max(0, v.smokeCd - dt);
    v.mgCool -= dt;
    if (!p) return;
    if (edge(p, 'cycle', 'vehCycleHeld')) v.weapon = 1 - v.weapon;
    if (edge(p, 'slot1', 'vehS1')) v.weapon = 0;
    if (edge(p, 'slot2', 'vehS2')) v.weapon = 1;
    if (this.guest) {
      // The shell itself is the host's; the loader's clock and the kick are the same here.
      if (inp.fire && v.weapon === 0 && v.cool <= 0) { v.cool = k.reload; v.speed -= Math.cos(v.tur) * 40; }
      return;
    }
    if (edge(p, 'dash', 'vehDashHeld') && v.smokeCd <= 0) {
      v.smokeCd = k.smokeCd;
      const a = v.yaw + v.tur;
      for (let i = 0; i < 6; i++) {
        const sa = a + (i - 2.5) * 0.32;
        this.vsmokes.push({ x: v.x + Math.cos(sa) * 360, y: v.y + Math.sin(sa) * 360, r: 30, max: 190, t: 13 + i * 0.3 });
      }
      this.emit('vsmoke', { x: v.x, y: v.y, z: 120, vid: v.id, a });
      this.noise(v.x, v.y, p.id, 900);
    }
    if (!inp.fire) return;
    const dir = this.tankGunDir(v);
    if (v.weapon === 0) {
      if (v.cool > 0) return;
      v.cool = k.reload; v.fired = this.time; v.firedType = v.uni ? 'konfetti' : 'shell'; v.recoil = 1;
      const m = this.tankMuzzle(v, dir);
      this.vlaunch(v.firedType, m[0], m[1], m[2], dir, ORD.shell.speed, v, p.id, 0.0012);
      v.speed -= Math.cos(v.tur) * 40;
      this.emit('vfire', { x: m[0], y: m[1], z: m[2], vid: v.id, id: p.id, weapon: v.firedType, dx: dir[0], dy: dir[1], dz: dir[2] });
      this.noise(v.x, v.y, p.id, 3000);
    } else {
      if (v.mgCool > 0 || v.overheat > 0) return;
      v.mgCool = k.mgRate; v.fired = this.time; v.firedType = v.uni ? 'sprinkle' : 'mg';
      v.heat += 1;
      if (v.heat >= k.mgHeat) { v.overheat = 3; v.heat = 0; this.emit('voverheat', { x: v.x, y: v.y, z: 100, vid: v.id, id: p.id }); }
      const m = this.tankMuzzle(v, dir, true);
      this.vlaunch(v.firedType, m[0], m[1], m[2], dir, ORD.mg.speed, v, p.id, 0.006);
      this.emit('vfire', { x: m[0], y: m[1], z: m[2], vid: v.id, id: p.id, weapon: v.firedType, dx: dir[0], dy: dir[1], dz: dir[2] });
      this.noise(v.x, v.y, p.id, 1500);
    }
  };
  P.tankGunDir = function (v) { return dirOf(v.yaw + v.tur, v.gun); };
  // The turret ring sits a little forward of the middle; the barrel reaches 5.4 m from the trunnions.
  P.tankMuzzle = function (v, dir, coax) {
    const a = v.yaw + v.tur, px = v.x + Math.cos(v.yaw) * 10, py = v.y + Math.sin(v.yaw) * 10, pz = 92;
    if (coax) return [px + dir[0] * 90 - Math.sin(a) * 22, py + dir[1] * 90 + Math.cos(a) * 22, pz + dir[2] * 90];
    return [px + dir[0] * 230, py + dir[1] * 230, pz + dir[2] * 230];
  };

  // ---- Missile launcher -------------------------------------------------------------------------
  // Right click (or a click while driving) stops and opens the strike map. A click there launches;
  // clicked while the jacks and the erector are still going up, the launch waits and goes the moment
  // the missile stands ready. A fighter near the reticle is locked (v.lock): the missile then tracks
  // them through boost and midcourse, and only holds its aim point once it dives (the warning goes
  // out then, so the target still has a chance to run). Without a lock the reticle steers it.
  P.stepTel = function (v, inp, p, dt) {
    const k = KIND.tel;
    if (!v.loaded) { v.reload -= dt; if (v.reload <= 0) { v.loaded = true; v.reload = 0; this.emit('vreload', { x: v.x, y: v.y, z: 60, vid: v.id, id: v.driver }); } }
    const fireEdge = edge(p, 'fire', 'vehFireHeld');
    const open = p && !v.mode && fireEdge;
    if (p && (edge(p, 'ads', 'vehAdsHeld') || open)) {
      v.mode = v.mode ? 0 : 1;
      v.queued = false;
      if (v.mode) { p.input.aim = p.aim = Math.atan2(v.ty - v.y, v.tx - v.x); p.input.pitch = p.pitch = this.telPitchFor(RH.hypot(v.tx - v.x, v.ty - v.y)); }
      this.emit('vmode', { x: v.x, y: v.y, z: 60, vid: v.id, id: p.id, mode: v.mode });
    }
    const targeting = !!p && v.mode === 1;
    if (!targeting) { v.queued = false; v.lock = -1; }
    // Jacks down and missile up while targeting; folded away to drive.
    const up = targeting && v.loaded;
    v.rig = RH.clamp(v.rig + (targeting ? dt : -dt) / k.rig, 0, 1);
    v.erect = RH.clamp(v.erect + (up && v.rig >= 1 ? dt : -dt * 1.4) / k.erect, 0, 1);
    const [fwd, side] = targeting || v.rig > 0 ? [0, 0] : this.driveIntent(v, k, inp, true, dt);
    v.steer += (side - v.steer) * Math.min(1, dt * 5);
    this.groundMove(v, k, fwd, v.steer, dt, true);
    if (inp && v.mode) {
      const r = this.telRange(inp.pitch);
      v.tx = RH.clamp(v.x + Math.cos(inp.aim) * r, -this.airBox.hw + 200, this.airBox.hw - 200);
      v.ty = RH.clamp(v.y + Math.sin(inp.aim) * r, -this.airBox.hh + 200, this.airBox.hh - 200);
    }
    // Lock: the fighter nearest the reticle, within reach of it.
    if (targeting) {
      let best = -1, bd = k.lockR;
      for (const q of this.players) {
        if (q.id === p.id || !q.alive) continue;
        const d = RH.hypot(q.x - v.tx, q.y - v.ty);
        if (d < bd) { bd = d; best = q.id; }
      }
      // Once a locked missile is up, the lock holds even if the target runs out from under the
      // reticle; laying the reticle on someone else moves it.
      const held = v.lock >= 0 && v.missile >= 0 && this.players[v.lock] && this.players[v.lock].alive;
      if (best !== v.lock && best >= 0) this.emit('tellock', { x: v.x, y: v.y, z: 60, vid: v.id, id: p.id, target: best });
      if (best >= 0 || !held) v.lock = best;
    }
    // A missile in flight follows the reticle or the lock: terminal guidance by the crew.
    const m = v.missile >= 0 ? this.ord.find((o) => o.id === v.missile) : null;
    if (!m) v.missile = -1;
    else if (targeting) {
      m.lock = v.lock;
      if (v.lock < 0) { m.gx = v.tx; m.gy = v.ty; }
    }
    // (Only the host launches: a guest hears of it.)
    if (!this.guest && targeting && fireEdge && !open && !m && v.loaded) v.queued = true;
    if (!this.guest && targeting && v.queued && v.loaded && v.erect >= 1 && !m) { v.queued = false; this.launchIcbm(v, p); }
  };
  // Up and down with the mouse sets the range, left and right the bearing.
  P.telRange = (pitch) => KIND.tel.minR + (KIND.tel.maxR - KIND.tel.minR) * RH.clamp((pitch + 1.25) / 2.5, 0, 1);
  P.telPitchFor = (r) => RH.clamp((r - KIND.tel.minR) / (KIND.tel.maxR - KIND.tel.minR), 0, 1) * 2.5 - 1.25;
  // Seconds from launch to impact over a ground distance.
  P.telFlight = (d) => 4.2 + d / 2600;
  P.telBase = function (v) {
    // The missile stands on the pad at the rear of the truck.
    return [v.x - Math.cos(v.yaw) * 200, v.y - Math.sin(v.yaw) * 200, 120];
  };

  P.launchIcbm = function (v, p) {
    const b = this.telBase(v);
    const d = RH.hypot(v.tx - b[0], v.ty - b[1]);
    const o = {
      id: this.ordId++, type: 'icbm', x: b[0], y: b[1], z: b[2] + 180, vx: 0, vy: 0, vz: 0, owner: p.id, vid: v.id, life: 40, born: this.time,
      sx: b[0], sy: b[1], sz: b[2] + 180, gx: v.tx, gy: v.ty, tx: v.tx, ty: v.ty, t: 0, T: this.telFlight(d), apex: 4200 + d * 0.13, hp: 80, phase: 'boost', lock: v.lock >= 0 ? v.lock : -1,
    };
    this.ord.push(o);
    v.missile = o.id; v.loaded = false; v.reload = KIND.tel.reload; v.fired = this.time; v.firedType = 'icbm'; v.recoil = 1;
    this.emit('icbm', { x: b[0], y: b[1], z: b[2], vid: v.id, id: p.id, oid: o.id, tx: o.gx, ty: o.gy, T: o.T });
    this.noise(b[0], b[1], p.id, 5000);
  };

  // ---- Drone -------------------------------------------------------------------------------------
  P.stepDrone = function (v, inp, p, dt) {
    const k = KIND.drone;
    const home = v.home;
    let tvx = 0, tvy = 0, tvz = 0;
    if (inp) {
      // Battery: the pilot's own clock. The body was hit: the link drops (handled in hurt).
      v.battery -= dt;
      const [fwd, side] = fwdSide(inp);
      const c = Math.cos(inp.aim), s = Math.sin(inp.aim);
      const fast = 1;
      tvx = (c * fwd - s * side) * k.speed * fast; tvy = (s * fwd + c * side) * k.speed * fast;
      tvz = (inp.jump ? 1 : 0) * k.climb - (inp.dash ? 1 : 0) * k.climb;
      // Ground effect: the descent eases off near the floor so holding down sets it gently on the ground.
      if (tvz < 0) tvz = Math.max(tvz, -Math.max(60, (v.z - 12) * 3.2));
      v.cam = inp.aim; v.camP = RH.clamp(inp.pitch, -1.45, 0.5);
      v.rotor = Math.min(1, v.rotor + dt * 3);
      // Too far from its pilot, the picture breaks up and the drone stops answering past the edge.
      const reach = 5200, dx = v.x - p.x, dy = v.y - p.y, d = RH.hypot(dx, dy);
      v.signal = RH.clamp(1 - (d - reach * 0.7) / (reach * 0.3), 0, 1);
      if (d > reach) { tvx = -dx / d * k.speed * 0.6; tvy = -dy / d * k.speed * 0.6; }
      if (v.striking) {
        // Diving: full power straight at the target, the pilot just rides the camera in.
        v.strikeT += dt;
        if (!this.guest && !this.droneStrikePos(v)) { const t = v.strike; v.strike = { kind: 'pt', x: v.sx, y: v.sy, z: v.sz }; if (!t) v.striking = 0; }
        const dx = v.sx - v.x, dy = v.sy - v.y, dz = v.sz - v.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        if (d < 60 || v.strikeT > 7) { this.droneDetonate(v, p); return; }
        const sp = 1350;
        tvx = dx / d * sp; tvy = dy / d * sp; tvz = dz / d * sp;
        v.cam = Math.atan2(dy, dx); v.camP = RH.clamp(Math.atan2(dz, Math.hypot(dx, dy)), -1.45, 0.5);
        p.input.aim = p.aim = v.cam; p.input.pitch = p.pitch = v.camP;
      }
      if (this.guest) v.battery = Math.max(0, v.battery);
      else if (v.battery <= 0) { this.emit('vbattery', { x: v.x, y: v.y, z: v.z, vid: v.id, id: p.id }); this.exitVehicle(p, true); v.auto = 'fall'; }
      else this.droneWeapons(v, p, inp, dt);
    } else if (v.auto === 'home') {
      // Up to a safe height, across to the pad, down and off.
      const dx = home.x - v.x, dy = home.y - v.y, d = RH.hypot(dx, dy);
      const cruise = 300;
      v.battery -= dt * 0.3;
      if (d > 30) {
        tvz = v.z < cruise - 20 ? k.climb : v.z > cruise + 20 && d < 200 ? -k.climb * 0.5 : 0;
        if (v.z > cruise * 0.6 || d < 200) { tvx = dx / d * Math.min(k.speed, d * 2); tvy = dy / d * Math.min(k.speed, d * 2); }
        v.cam = Math.atan2(dy, dx);
      } else {
        tvz = -k.climb * 0.6;
        if (v.z <= 13) { v.auto = ''; v.docked = true; v.x = home.x; v.y = home.y; this.emit('vdock', { x: v.x, y: v.y, z: 0, vid: v.id }); }
      }
      v.rotor = Math.min(1, v.rotor + dt * 3);
      if (v.battery <= 0) v.auto = 'fall';
    } else if (v.auto === 'fall') {
      v.rotor = Math.max(0, v.rotor - dt * 2);
    } else {
      v.rotor = Math.max(0, v.rotor - dt * 1.5);
      if (v.docked) v.battery = Math.min(k.battery, v.battery + dt * 6), v.ammo = Math.min(k.ammo, v.ammo + dt * 20), v.grenades = v.battery > k.battery * 0.6 ? k.grenades : v.grenades;
    }
    if (v.auto === 'fall') {
      v.vz -= G * dt; v.vx *= 1 - dt * 0.3; v.vy *= 1 - dt * 0.3;
    } else if (!v.docked) {
      const a = (v.striking ? 2600 : 1100) * dt;
      const ax = RH.clamp(tvx - v.vx, -a, a), ay = RH.clamp(tvy - v.vy, -a, a);
      v.vx += ax; v.vy += ay; v.vz += RH.clamp(tvz - v.vz, -a, a);
      v.accel = RH.hypot(ax, ay) / Math.max(dt, 1e-4);
    } else { v.vx = v.vy = v.vz = 0; }
    v.yaw = RH.wrapAngle(v.yaw + RH.clamp(RH.wrapAngle(v.cam - v.yaw), -3 * dt, 3 * dt));
    const ox = v.x, oy = v.y, oz = v.z;
    v.x += v.vx * dt; v.y += v.vy * dt; v.z += v.vz * dt;
    // Walls push it back; a roof or the ground holds it up.
    const q = { x: v.x, y: v.y };
    for (const o of this.solids()) {
      if (o.dead || o.bound) continue;
      const base = o.base > 0 ? o.base : 0;
      if (v.z > o.height + k.r || v.z < base - k.r) continue;
      if (!RH.circleTouches(q.x, q.y, k.r, o)) continue;
      // Coming down onto a top: sit on it.
      if (oz >= o.height + k.r * 0.5 && v.z < o.height + k.r) { v.z = o.height + k.r; if (v.vz < 0) v.vz = 0; continue; }
      if (v.striking && v.driver >= 0) { v.x = q.x; v.y = q.y; this.droneDetonate(v, this.players[v.driver]); return; }
      const bx = q.x, by = q.y;
      RH.pushOut(q, k.r, o);
      // Kill the speed into the wall (so it slides along instead of grinding), and only a hard
      // knock, once, costs health.
      let nx = q.x - bx, ny = q.y - by;
      const nl = RH.hypot(nx, ny);
      if (nl > 1e-6) {
        nx /= nl; ny /= nl;
        const into = -(v.vx * nx + v.vy * ny);
        if (into > 0) {
          if ((v.auto === 'fall' || into > 430) && !(v.knockT > this.time)) { v.knockT = this.time + 0.6; this.damageVehicle(v, v.auto === 'fall' ? 30 : 12, -1, 'crash'); this.emit('vbump', { x: q.x, y: q.y, z: v.z, vid: v.id, v: into }); }
          v.vx += nx * into * 1.3; v.vy += ny * into * 1.3;
        }
      }
    }
    v.x = q.x; v.y = q.y;
    if (v.z < 14 && v.striking && v.driver >= 0) { v.z = 14; this.droneDetonate(v, this.players[v.driver]); return; }
    if (v.z < 12) {
      if (v.vz < -420 || v.auto === 'fall') { v.z = 12; this.damageVehicle(v, v.maxHp, v.lastBy >= 0 && this.time - v.lastByT < 6 ? v.lastBy : -1, 'crash'); return; }
      v.z = 12; v.vz = Math.max(0, v.vz);
    }
    const lim = this.airBox;
    v.x = RH.clamp(v.x, -this.arena.w / 2 - 1600, this.arena.w / 2 + 1600);
    v.y = RH.clamp(v.y, -this.arena.h / 2 - 1600, this.arena.h / 2 + 1600);
    if (v.z > Math.min(lim.top, 2400)) { v.z = Math.min(lim.top, 2400); v.vz = Math.min(0, v.vz); }
    v.speed = RH.hypot(v.vx, v.vy);
    if (RH.hypot(v.x - ox, v.y - oy) < 0.01 && Math.abs(v.z - oz) < 0.01) v.speed = 0;
  };

  // ---- Machine-Gun Extreme ---------------------------------------------------------------------
  P.stepMgx = function (v, inp, p, dt) {
    const k = KIND.mgx, oz = v.z;
    // What is under it: the ground, or the highest top it is over.
    const near = [];
    let floor = 0;
    for (const o of this.solids()) {
      if (o.dead || o.bound) continue;
      const b = o.bbox;
      if (b[2] < v.x - 70 || b[0] > v.x + 70 || b[3] < v.y - 70 || b[1] > v.y + 70) continue;
      near.push(o);
      if (o.height <= oz + 14 && o.height > floor && RH.circleTouches(v.x, v.y, k.r * 0.8, o)) floor = o.height;
    }
    v.floorZ = floor;
    let tvx = 0, tvy = 0, tvz = 0;
    if (inp) {
      const [fwd, side] = fwdSide(inp), c = Math.cos(inp.aim), s = Math.sin(inp.aim), l = Math.max(1, RH.hypot(fwd, side));
      tvx = (c * fwd - s * side) / l * k.speed; tvy = (s * fwd + c * side) / l * k.speed;
      tvz = ((inp.jump ? 1 : 0) - (inp.dash ? 1 : 0)) * k.climb;
      const up = v.z - floor;
      // Down eases off near the ground and sets it on its skids; let go, and it lifts itself to where it hangs.
      if (tvz < 0) tvz = Math.max(tvz, -Math.max(50, up * 3.2));
      else if (!tvz && up < k.hover) tvz = Math.max(18, (k.hover - up) * 5);
      v.rotor = Math.min(1, v.rotor + dt * 2.2);
      // The hull comes round after the eyes; the gun on its ring is there almost at once.
      v.yaw = RH.wrapAngle(v.yaw + RH.clamp(RH.wrapAngle(inp.aim - v.yaw) * 5, -k.turn, k.turn) * dt);
      const off = RH.wrapAngle(inp.aim - v.yaw - v.tur), g = RH.clamp(inp.pitch || 0, k.gunMin, k.gunMax) - v.gun, e = 1 - Math.exp(-dt * 26);
      v.tur = RH.wrapAngle(v.tur + RH.clamp(off * e, -k.swing * dt, k.swing * dt));
      v.gun += RH.clamp(g * e, -k.swing * dt, k.swing * dt);
    } else if (v.z > floor) {
      // Nobody in it: it comes down by itself, softly.
      tvz = -Math.max(40, Math.min(300, (v.z - floor) * 2.4));
      v.rotor = Math.max(0.45, v.rotor - dt * 0.5);
    } else v.rotor = Math.max(0, v.rotor - dt * 0.6);
    const a = k.accel * dt, ax = tvx - v.vx, ay = tvy - v.vy, al = RH.hypot(ax, ay), m = al > a ? a / al : 1;
    v.vx += ax * m; v.vy += ay * m; v.vz += RH.clamp(tvz - v.vz, -a * 1.1, a * 1.1);
    v.accel = Math.min(al, a) / Math.max(dt, 1e-4);
    v.x += v.vx * dt; v.y += v.vy * dt; v.z += v.vz * dt;
    // Walls turn it along themselves; a top holds it, what hangs over it stops it.
    const q = { x: v.x, y: v.y };
    for (const o of near) {
      const base = o.base > 0 ? o.base : 0;
      if (v.z >= o.height || v.z + k.tall <= base || !RH.circleTouches(q.x, q.y, k.r, o)) continue;
      if (o.height <= oz + 14) { if (RH.circleTouches(q.x, q.y, k.r * 0.8, o)) { v.z = o.height; if (v.vz < 0) v.vz = 0; } continue; }
      if (base > 0 && oz + k.tall <= base + 10) { v.z = Math.min(v.z, base - k.tall); if (v.vz > 0) v.vz = 0; continue; }
      if (o.kind === 'crate' && RH.hypot(v.vx, v.vy) > 300) { if (!this.guest) this.damageProp(o, 999, v.driver >= 0 ? v.driver : Math.max(0, v.lastDriver)); continue; }
      const bx = q.x, by = q.y;
      RH.pushOut(q, k.r, o);
      let nx = q.x - bx, ny = q.y - by;
      const nl = RH.hypot(nx, ny);
      if (nl < 1e-6) continue;
      nx /= nl; ny /= nl;
      const into = -(v.vx * nx + v.vy * ny);
      if (into > 0) {
        if (into > 420 && !(v.knockT > this.time)) { v.knockT = this.time + 0.6; this.emit('vbump', { x: q.x - nx * k.r, y: q.y - ny * k.r, z: v.z + 34, vid: v.id, v: into }); }
        v.vx += nx * into * 1.15; v.vy += ny * into * 1.15;
      }
    }
    v.x = q.x; v.y = q.y;
    if (v.z <= 0) { v.z = 0; if (v.vz < 0) v.vz = 0; }
    const lim = this.airBox, top = Math.min(lim.top, k.ceiling);
    v.x = RH.clamp(v.x, -this.arena.w / 2 - 1600, this.arena.w / 2 + 1600);
    v.y = RH.clamp(v.y, -this.arena.h / 2 - 1600, this.arena.h / 2 + 1600);
    if (v.z > top) { v.z = top; v.vz = Math.min(0, v.vz); }
    v.speed = RH.hypot(v.vx, v.vy);
    v.ground = v.z - floor < 1;
    this.mgxGun(v, p, inp, dt);
  };

  // Its gun: the barrels run up, then it fires for as long as the steel can take it.
  P.mgxGun = function (v, p, inp, dt) {
    const k = KIND.mgx, want = !!(inp && inp.fire && p);
    v.quiet += dt;
    if (v.overheat > 0) {
      // Shut: the gauge runs back with the time that is left.
      v.overheat = Math.max(0, v.overheat - dt);
      v.heat = v.lockT > 0 ? v.overheat / v.lockT : 0;
      if (v.overheat <= 0) { v.heat = 0; v.lockT = 0; if (!this.guest) this.emit('vcool', { x: v.x, y: v.y, z: v.z + 60, vid: v.id, id: v.driver }); }
    } else if (v.quiet > k.wait) v.heat = Math.max(0, v.heat - dt * k.cool * (1 - 0.5 * v.soak));
    if (v.quiet > k.wait) v.soak = Math.max(0, v.soak - dt * k.dry);
    v.spool = RH.clamp(v.spool + (want && v.overheat <= 0 ? dt / k.spool : -dt * 1.4), 0, 1);
    if (!want || v.overheat > 0 || v.spool < 1 || v.cool > 0 || this.guest) return;
    v.cool = Math.max(v.cool, -dt) + k.gunRate;
    v.fired = this.time; v.firedType = 'xmg'; v.recoil = 1; v.quiet = 0;
    v.soak = Math.min(1, v.soak + k.soak);
    v.heat = Math.min(1, v.heat + k.shot * (1 + 0.35 * v.soak));
    const d = this.mgxGunDir(v), b = this.mgxMuzzle(v, d), dir = this.mgxAim(v, p, b, d);
    this.vlaunch('xmg', b[0], b[1], b[2], this.airAssist(v, p, b, dir, 'xmg', null), ORD.xmg.speed, v, p.id, 0.0065);
    this.emit('vfire', { x: b[0], y: b[1], z: b[2], vid: v.id, id: p.id, weapon: 'xmg', dx: dir[0], dy: dir[1], dz: dir[2] });
    this.noise(v.x, v.y, p.id, 1700);
    if (v.heat >= 1) {
      v.lockT = v.overheat = k.lock[0] + k.lock[1] * v.soak;
      this.emit('voverheat', { x: v.x, y: v.y, z: v.z + 66, vid: v.id, id: p.id, t: v.lockT });
    }
  };
  P.mgxGunDir = function (v) { return dirOf(v.yaw + v.tur, v.gun); };
  // The pin the gun tips on, over the rim in front of the gunner, and the muzzle.
  const PIN = [29, 69], SIGHT = [34, 13], REACH = 56, OVER = 134;
  P.mgxPin = function (v) { const a = v.yaw + v.tur; return [v.x + Math.cos(a) * PIN[0], v.y + Math.sin(a) * PIN[0], v.z + PIN[1]]; };
  P.mgxMuzzle = function (v, dir) { const q = this.mgxPin(v); return [q[0] + dir[0] * REACH, q[1] + dir[1] * REACH, q[2] + dir[2] * REACH]; };
  // Where the line of sight runs through: a point over the gunner's head, or down on the sights the eye behind the gun.
  P.mgxEye = function (v, ads) {
    if (!ads) return [v.x, v.y, v.z + OVER];
    const a = v.yaw + v.tur, q = this.mgxPin(v), c = Math.cos(v.gun), s = Math.sin(v.gun);
    const f = -SIGHT[0] * c - SIGHT[1] * s, u = -SIGHT[0] * s + SIGHT[1] * c;
    return [q[0] + Math.cos(a) * f, q[1] + Math.sin(a) * f, q[2] + u];
  };
  // From the muzzle at whatever the crosshair is on.
  P.mgxAim = function (v, p, b, d) {
    const e = this.mgxEye(v, !!p.input.ads), look = dirOf(p.aim, RH.clamp(p.pitch, KIND.mgx.gunMin, KIND.mgx.gunMax)), R = ORD.xmg.speed * ORD.xmg.life;
    const x = e[0] + look[0] * R, y = e[1] + look[1] * R, z = e[2] + look[2] * R, h = this.raycast3(e[0], e[1], e[2], x, y, z);
    let t = h ? h.t : 1;
    if (look[2] < 0) t = Math.min(t, e[2] / (-look[2] * R));
    const m = this.vehicleRay(e[0], e[1], e[2], x, y, z, v.id, 3);
    if (m) t = Math.min(t, m.t);
    for (const q of this.players) {
      if (q.id === p.id || !q.alive || this.shielded(q)) continue;
      const g = this.bodyHit(q, e[0], e[1], e[2], x, y, z, 5);
      if (g) t = Math.min(t, g.t);
    }
    t = Math.max(t, 170 / R);
    const o = norm([e[0] + look[0] * R * t - b[0], e[1] + look[1] * R * t - b[1], e[2] + look[2] * R * t - b[2]]);
    // Never far from where the barrels point.
    return dot(o, d) > 0.8 ? o : d;
  };

  P.droneWeapons = function (v, p, inp, dt) {
    const k = KIND.drone;
    const dir = dirOf(v.cam, v.camP);
    if (inp.fire && v.cool <= 0 && v.ammo > 0) {
      v.cool = k.gunRate; v.ammo--; v.fired = this.time; v.firedType = 'dgun';
      const m = [v.x + dir[0] * 20, v.y + dir[1] * 20, v.z - 10 + dir[2] * 20];
      this.vlaunch('dgun', m[0], m[1], m[2], this.airAssist(v, p, m, dir, 'dgun', null), ORD.dgun.speed, v, p.id, 0.012);
      this.emit('vfire', { x: m[0], y: m[1], z: m[2], vid: v.id, id: p.id, weapon: 'dgun', dx: dir[0], dy: dir[1], dz: dir[2] });
      this.noise(v.x, v.y, p.id, 900);
    }
    if (edge(p, 'cycle', 'vehCycleHeld') && v.grenades > 0) {
      v.grenades--;
      this.vlaunch('grenade', v.x, v.y, v.z - 16, [0, 0, -1], 40, v, p.id, 0, [v.vx, v.vy, v.vz]);
      this.emit('vdrop', { x: v.x, y: v.y, z: v.z, vid: v.id, id: p.id });
    }
    // Kamikaze: blow up right here.
    if (edge(p, 'reload', 'vehReloadHeld')) { this.droneDetonate(v, p); return; }
    // Strike (right click): lock on to whatever is under the crosshair and dive into it. Again to call it off.
    if (edge(p, 'ads', 'vehAdsHeld')) {
      if (v.striking) { v.striking = 0; v.strike = null; this.emit('vstrike', { x: v.x, y: v.y, z: v.z, vid: v.id, id: p.id, on: 0 }); }
      else {
        const t = this.droneLock(v, p);
        if (t) { v.strike = t; v.striking = 1; v.strikeT = 0; this.droneStrikePos(v); this.emit('vstrike', { x: v.x, y: v.y, z: v.z, vid: v.id, id: p.id, on: 1 }); }
      }
    }
  };

  P.droneDetonate = function (v, p) {
    if (this.guest) { v.hold = HOLD; return; }
    const x = v.x, y = v.y, z = v.z, by = p ? p.id : v.lastDriver;
    v.striking = 0; v.strike = null;
    if (p) this.exitVehicle(p, true);
    this.vehBlast(x, y, z, 230, 150, 300, by, 'kamikaze', v);
    this.damageVehicle(v, v.maxHp, by, 'kamikaze', true);
  };

  // What the crosshair is on: an enemy (on foot or in a machine) close to the line of sight, else
  // the first thing the line hits (a wall, a roof, the ground). Null if it points at open sky.
  P.droneLock = function (v, p) {
    const dir = dirOf(v.cam, v.camP), R = 6000;
    let best = null, bo = 0.13;
    const consider = (x, y, z, ref) => {
      const dx = x - v.x, dy = y - v.y, dz = z - v.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 40 || d > R) return;
      const off = Math.acos(RH.clamp((dx * dir[0] + dy * dir[1] + dz * dir[2]) / d, -1, 1));
      if (off < bo && this.clear3(v.x, v.y, v.z, x, y, z)) { bo = off; best = ref; }
    };
    for (const q of this.players) if (q.id !== p.id && q.alive && q.veh < 0) consider(q.x, q.y, q.z + 40, { kind: 'p', id: q.id });
    for (const o of this.vehicles) if (o !== v && o.alive && o.driver >= 0 && o.driver !== p.id) consider(o.x, o.y, o.z + (o.kind === 'drone' ? 0 : 70), { kind: 'v', id: o.id });
    if (best) return best;
    const h = this.raycast3(v.x, v.y, v.z, v.x + dir[0] * R, v.y + dir[1] * R, v.z + dir[2] * R);
    if (!h) return null;
    return { kind: 'pt', x: v.x + dir[0] * R * h.t, y: v.y + dir[1] * R * h.t, z: Math.max(0, v.z + dir[2] * R * h.t) };
  };

  // Where the locked target is now (it follows a moving one); false once it is gone.
  P.droneStrikePos = function (v) {
    const t = v.strike;
    if (!t) return false;
    if (t.kind === 'p') { const q = this.players[t.id]; if (!q || !q.alive) return false; v.sx = q.x; v.sy = q.y; v.sz = q.z + 40; }
    else if (t.kind === 'v') { const o = this.vehicles[t.id]; if (!o || !o.alive) return false; v.sx = o.x; v.sy = o.y; v.sz = o.z + (o.kind === 'drone' ? 0 : 70); }
    else { v.sx = t.x; v.sy = t.y; v.sz = t.z; }
    return true;
  };

  // ---- Jet -----------------------------------------------------------------------------------------
  // The pilot points, the jet flies there. One rule for every direction, with nothing in it that switches over: the
  // nose is turned straight towards the point aimed at (as fast as the pull allows, slowing as it gets there), and
  // the wings bank by how far off to the side that point is, so that the pull is what carries the nose round.
  const FLY = {
    k: 6, ease: 16,           // nose: turn rate per radian off, and how fast the rates follow
    kr: 5.5, easeR: 13,       // the same for the bank
    level: 0.13,              // radians off to the side that make a 45 degree bank (less: steeper sooner)
    yaw: 0.5, push: 0.7,      // rudder (rad/s), and how much of the pull there is the other way
    lever: 1.1, brake: 520,   // throttle lever per second; the air brake (idle in the air), units/s/s
  };
  P.stepJet = function (v, inp, p, dt) {
    const k = specOf(v), box = this.airBox;
    const [fwd, side] = fwdSide(inp);
    // Throttle: W and S move the lever; held at the top it lights the afterburner.
    if (inp) {
      v.throttle = RH.clamp(v.throttle + fwd * dt * FLY.lever, 0, 1);
      v.burner = RH.clamp(v.burner + (fwd > 0.5 && v.throttle >= 1 ? dt * 4 : -dt * 2.5), 0, 1);
    } else { v.throttle = Math.max(0, v.throttle - dt * 0.4); v.burner = 0; }
    const brake = !!inp && fwd < -0.5 && v.throttle <= 0.02;

    const s = v.speed;
    const lift = RH.clamp((s / k.stall) * (s / k.stall), 0, 1);
    const auth = RH.clamp((s - 450) / 1100, 0.12, 1);
    const ROLL = k.roll * auth, PITCH = Math.min(1.35, (9 * G) / Math.max(400, s)) * auth, YAW = FLY.yaw * auth;

    // Where the pilot wants the nose: the eyes (mouse-aim), steered back in near the edge of the air.
    let D = inp ? dirOf(inp.aim, RH.clamp(inp.pitch, -1.5, 1.5)) : [v.f[0], v.f[1], Math.min(v.f[2], 0.05)];
    if (!inp && !v.ground) D = norm([v.f[0], v.f[1], 0.12]);
    // (A fast one flying straight at the edge needs more room to come round, so for it the turn begins sooner.)
    const R = s / Math.max(0.2, PITCH), wide = Math.max(0, R * 1.5 - 1700);
    const edgeX = Math.abs(v.x) - (box.hw - 2600) + wide * Math.max(0, v.f[0] * Math.sign(v.x));
    const edgeY = Math.abs(v.y) - (box.hh - 2600) + wide * Math.max(0, v.f[1] * Math.sign(v.y));
    v.out = Math.max(0, Math.max(edgeX, edgeY) / 1600);
    if (v.out > 0) {
      // Turned by degrees from where the pilot looks to the way home; looking straight away from it, round by the
      // side the nose is already on.
      const k2 = Math.min(1, v.out * 2.5), look = Math.atan2(D[1], D[0]), q = Math.asin(RH.clamp(D[2], -1, 1)) * (1 - k2) + 0.05 * k2;
      let da = RH.wrapAngle(Math.atan2(-v.y, -v.x) - look);
      if (Math.abs(da) > 2.4 && da * RH.wrapAngle(Math.atan2(v.f[1], v.f[0]) - look) < 0) da -= Math.sign(da) * 2 * Math.PI;
      D = dirOf(look + da * k2, q);
    }
    if (v.z > box.top - 500) D = norm([D[0], D[1], Math.min(D[2], -0.2 * (v.z - (box.top - 500)) / 500)]);
    // The ground: never a steeper dive than can still be pulled out of from this height. With the wheels out and
    // slow enough a sink is left over that eases off with the height, so aiming at the runway lands on it, gently;
    // and the last of it the wings are held level (landAssist).
    v.landAssist = !v.ground && v.z < 220 && v.gear > 0.5 && v.vz < 40 && s < 2400 ? RH.clamp(1 - v.z / 220, 0, 1) : 0;
    let sunk = 0; // 0..1: the nose is below what the height allows
    if (inp && !v.ground && Math.min(D[2], v.f[2]) < 0.1) {
      const room = Math.max(0, v.z - 50 + Math.min(0, v.vz) * 0.12), c1 = RH.clamp(1 - room / (R * 1.35), 0, 1);
      let low = -Math.sqrt(1 - c1 * c1);
      if (v.gear > 0.6 && s < 2400) low = Math.min(low, RH.clamp(((1 - lift) * 640 - 60 - Math.max(0, v.z) * 1.1) / Math.max(700, s), -0.19, 0.1));
      // Under power it does not skim along on its wheels: a little up, until there is some air underneath.
      if (v.throttle > 0.7 && v.z < 200) low = Math.max(low, 0.12 * (1 - v.z / 200));
      if (D[2] < low) {
        const h = RH.hypot(D[0], D[1]), c = Math.sqrt(1 - low * low);
        const q = h > 1e-3 ? [D[0] / h, D[1] / h] : norm([v.f[0], v.f[1], 0]);
        D = [q[0] * c, q[1] * c, low];
      }
      sunk = RH.clamp((low - 0.02 - v.f[2]) * 6, 0, 1);
    }
    // A long way round is flown as a level turn: the shortest way to a point behind may well lead under the horizon.
    // Never more than a good way round at a time, then; and up before round while too low.
    const flat = RH.hypot(v.f[0], v.f[1]), hd = RH.hypot(D[0], D[1]);
    if (!v.ground && flat > 0.3 && hd > 1e-3) {
      const yaw = Math.atan2(v.f[1], v.f[0]), da = RH.wrapAngle(Math.atan2(D[1], D[0]) - yaw);
      const most = (1 + (Math.PI - 1) * RH.clamp((0.6 - flat) / 0.3, 0, 1)) * (1 - 0.85 * sunk);
      if (Math.abs(da) > most) { const a = yaw + Math.sign(da) * most; D = [Math.cos(a) * hd, Math.sin(a) * hd, D[2]]; }
    }

    const df = dot(D, v.f), dr = dot(D, v.r), du = dot(D, v.u);
    const off = Math.acos(RH.clamp(df, -1, 1)), across = Math.sqrt(dr * dr + du * du);

    let rollCmd = 0, pitchCmd = 0, yawCmd = 0, ease = 1 - Math.exp(-dt * FLY.ease);
    if (!v.ground) {
      // How far off, split along the wings (er) and the canopy (eu). (Dead astern: round by the right.)
      const er = across > 1e-4 ? (dr / across) * off : df < 0 ? off : 0, eu = across > 1e-4 ? (du / across) * off : 0;
      pitchCmd = RH.clamp((eu * FLY.k) / PITCH, -FLY.push, 1);
      // (With the pull at its limit the rudder gives way in step, or the nose would leave the straight way there.)
      const slack = Math.min(1, PITCH / Math.max(1e-6, Math.abs(eu) * FLY.k));
      yawCmd = RH.clamp((er * FLY.k * slack) / YAW, -1, 1);
      // The bank: the wings' top is turned towards where the nose has to go, and towards the sky. The sky counts
      // for little once the turn is a big one, and for nothing when flying straight up or down.
      // upR, upU: the world's up, seen from the seat. side, rise: the way still to go, level and upwards.
      const upR = v.r[2], upU = v.u[2], cosP = RH.hypot(upR, upU);
      const nr = cosP > 1e-3 ? upR / cosP : 0, nu = cosP > 1e-3 ? upU / cosP : 1;
      const lat = er * nu - eu * nr;
      let rise = er * nr + eu * nu;
      // Straight down is pushed, not rolled over for; down and well to the side is rolled into.
      if (rise < 0) rise *= Math.abs(lat) / (Math.abs(lat) - rise + 1e-6);
      const up = FLY.level * cosP + rise;
      const Lr = lat * nu + up * nr, Lu = -lat * nr + up * nu, L = RH.hypot(Lr, Lu);
      const bank = L > 1e-5 ? Math.atan2(Lr, Lu) * RH.clamp(L / 0.05, 0, 1) : 0;
      let auto = RH.clamp((bank * FLY.kr) / Math.max(0.3, ROLL), -1, 1);
      if (v.landAssist > 0) auto = RH.clamp(auto * (1 - v.landAssist) + Math.atan2(upR, upU) * 2.4 * v.landAssist, -1, 1);
      // A and D (or the stick) roll it by hand; the nose keeps to its point meanwhile. A stick pushed forward for
      // the throttle is never quite straight: that much to the side is let go by.
      const hand = RH.clamp((Math.abs(side) - 0.3) / 0.35, 0, 1);
      rollCmd = auto * (1 - hand) + side * hand;
    } else {
      // On the wheels: steer the nose wheel, rotate at take-off speed (by itself at full power, once well past it).
      yawCmd = RH.clamp(side + dr * 3, -1, 1);
      pitchCmd = s > k.rotate && du > 0.03 ? RH.clamp(du * 5, 0, 1) : 0;
      if (inp && s > k.rotate * 1.12 && v.throttle > 0.7 && v.f[2] < 0.12) pitchCmd = Math.max(pitchCmd, 0.45);
      ease = 1 - Math.exp(-dt * 9);
    }
    // Rates ease in like real controls.
    v.rollRate += (rollCmd * ROLL - v.rollRate) * (v.ground ? ease : 1 - Math.exp(-dt * FLY.easeR));
    v.pitchRate += (pitchCmd * PITCH - v.pitchRate) * ease;
    v.yawRate += (yawCmd * (v.ground ? 0.75 * RH.clamp(1 - s / 2200, 0.25, 1) : YAW) - v.yawRate) * ease;
    v.ail = RH.clamp(rollCmd, -1, 1); v.elev = RH.clamp(pitchCmd, -1, 1); v.rud = RH.clamp(yawCmd, -1, 1);

    if (v.ground) {
      // Yaw about the world vertical, nose up only by rotation.
      const a = Math.atan2(v.f[1], v.f[0]) + v.yawRate * dt;
      let pitch = Math.asin(RH.clamp(v.f[2], -1, 1)) + v.pitchRate * dt * 0.6;
      pitch = s > k.rotate ? RH.clamp(pitch, 0, 0.28) : Math.max(0, pitch - dt * 0.4);
      v.f = [Math.cos(a) * Math.cos(pitch), Math.sin(a) * Math.cos(pitch), Math.sin(pitch)];
      v.u = [-Math.cos(a) * Math.sin(pitch), -Math.sin(a) * Math.sin(pitch), Math.cos(pitch)];
      orthoFrame(v);
    } else {
      turn(v.u, v.r, v.rollRate * dt);
      turn(v.f, v.u, v.pitchRate * dt);
      turn(v.f, v.r, v.yawRate * dt);
      // Without enough air over the wings the nose falls through.
      if (lift < 1) {
        const down = (1 - lift) * 1.1 * dt;
        const nf = norm([v.f[0], v.f[1], v.f[2] - down]);
        v.f = nf;
      }
      orthoFrame(v);
    }
    v.stall = !v.ground && s < k.stall * 1.08 ? 1 : 0;

    // Speed: thrust against drag, gravity along the nose, turning bleeds energy.
    if (k.boom) this.cometStep(v, p, inp, k.boom, dt);
    const thrust = (v.throttle * 700) * (1 + v.burner * 0.95) * k.thrust;
    const drag = 1.22e-4 * k.drag * s * s + 0.12 * Math.abs(v.pitchRate) * s * (v.ground ? 0 : 1);
    // (The air brake lets go before it could bring on a stall.)
    const roll = v.ground ? 18 + (brake ? 760 : 0) : inp && v.throttle <= 0.02 ? FLY.brake * RH.clamp((s - k.stall * 1.25) / 500, 0, 1) : 0;
    v.speed = Math.max(0, s + (thrust - drag - G * v.f[2] - roll) * dt);
    // In the burst nothing holds it back; afterwards the drag alone brings it down to its own top speed again.
    if (v.boomT > 0) v.speed = Math.max(s, s + (k.boom.vmax - s) * (1 - Math.exp(-dt * 5)));
    if (v.ground && v.throttle < 0.05 && v.speed < 8 && !brake) v.speed = Math.max(0, v.speed - 40 * dt);
    v.g = 1 + (v.speed * v.pitchRate) / G;
    const sink = v.ground ? 0 : (1 - lift) * 640;
    v.vx = v.f[0] * v.speed; v.vy = v.f[1] * v.speed; v.vz = v.f[2] * v.speed - sink;
    v.yaw = Math.atan2(v.f[1], v.f[0]);
    v.roll = Math.atan2(-v.r[2], v.u[2]);
    // Gear: up once clear of the ground, down for the approach.
    if (!v.ground && v.z > 300 && v.vz > -400) v.gear = Math.max(0, v.gear - dt / 1.6);
    else if (v.z < 240 && v.speed < 2100) v.gear = Math.min(1, v.gear + dt / 1.4);

    const ox = v.x, oy = v.y, oz = v.z;
    v.x += v.vx * dt; v.y += v.vy * dt; v.z += v.vz * dt;
    v.x = RH.clamp(v.x, -box.hw, box.hw); v.y = RH.clamp(v.y, -box.hh, box.hh);
    if (v.z > box.top) { v.z = box.top; if (v.f[2] > 0) { v.f[2] *= 0.5; orthoFrame(v); } }

    if (v.ground) {
      v.z = 0;
      // Lifting off: enough speed and the nose up.
      if (v.speed > k.stall && v.f[2] > 0.05 && v.vz > 0) { v.ground = false; v.z = 1; this.emit('vtakeoff', { x: v.x, y: v.y, z: 0, vid: v.id, id: v.driver }); }
      else this.jetTaxiCollide(v);
    } else if (v.z <= 0) {
      // Touchdown: gentle, wings level, nose not down and the gear out; anything else is a crash.
      const bank = Math.abs(v.roll), pitch = Math.asin(RH.clamp(v.f[2], -1, 1));
      if (v.vz < -520 || bank > 0.6 || pitch < -0.25 || v.gear < 0.6 || v.speed > 2700) {
        v.z = 0; this.jetCrash(v); return;
      }
      v.z = 0; v.ground = true; v.vz = 0;
      const a = Math.atan2(v.f[1], v.f[0]);
      v.f = [Math.cos(a), Math.sin(a), 0]; v.u = [0, 0, 1]; orthoFrame(v);
      this.emit('vland', { x: v.x, y: v.y, z: 0, vid: v.id, id: v.driver, v: -v.vz });
    } else {
      // In the air: did the nose run into something?
      const h = this.raycast3(ox, oy, oz + 70, v.x + v.f[0] * 260, v.y + v.f[1] * 260, v.z + 70 + v.f[2] * 260);
      if (h && h.o && !h.o.bound) { this.jetCrash(v); return; }
      if (h && h.o && h.o.bound && v.z + 70 < h.o.height) { this.jetCrash(v); return; }
    }
    if (this.guest) return;
    if (v.boomT > 0 && v.sonic) this.cometShock(v, p, k.boom, ox, oy, oz);
    this.jetWeapons(v, p, inp, dt);
  };

  // ---- The Red Comet's Thunderclap -----------------------------------------------------------------
  // Why it cannot be lit right now, in a word or two for the pilot ('' when it can): it needs height, room ahead
  // before the edge of the sky, and a nose that is not about to fly it into the ground.
  P.cometBlock = function (v) {
    if (!v.comet || !v.f) return 'NO';
    const b = COMET.boom, box = this.airBox;
    if (v.ground) return 'ON GROUND';
    if (v.z < b.low) return 'TOO LOW';
    if (v.f[2] < 0 && v.z / -v.f[2] < 3200) return 'NOSE UP';
    if (v.z > box.top - 1200 && v.f[2] > 0.1) return 'TOO HIGH';
    // How far straight on until the air runs out (it turns every jet back 2600 short of the edge).
    const rx = (box.hw - 2600 - v.x * Math.sign(v.f[0])) / Math.max(0.02, Math.abs(v.f[0]));
    const ry = (box.hh - 2600 - v.y * Math.sign(v.f[1])) / Math.max(0.02, Math.abs(v.f[1]));
    return v.out > 0 || Math.min(rx, ry) < 4200 ? 'TURN BACK' : '';
  };

  // R lights it: every seeker loses the jet at once, and the burst runs until its time is up.
  P.cometStep = function (v, p, inp, b, dt) {
    v.boomCd = Math.max(0, v.boomCd - dt);
    if (v.boomT > 0) {
      v.boomT = inp && !v.ground ? Math.max(0, v.boomT - dt) : 0;
      if (!v.sonic && v.speed >= b.sonic) {
        v.sonic = 1;
        this.emit('vsonic', { x: v.x, y: v.y, z: v.z, vid: v.id, id: v.driver, dx: v.f[0], dy: v.f[1], dz: v.f[2] });
        this.noise(v.x, v.y, v.driver, 5000);
      }
      if (v.boomT <= 0) { v.sonic = 0; v.boomHit = null; }
      return;
    }
    // R, or the weapon-switch button (on a gamepad R's button is also the one that ejects).
    const lit = !!inp && (edge(p, 'reload', 'vehReloadHeld') || edge(p, 'cycle', 'vehCycleHeld'));
    if (!lit || v.boomCd > 0 || this.cometBlock(v)) return;
    v.boomT = b.t; v.boomCd = b.cd; v.sonic = 0; v.boomHit = new Set();
    if (this.guest) return;
    for (const o of this.ord) if (o.type === 'aam' && o.target && o.target.kind === 'veh' && o.target.ref === v.id) { o.target = null; o.decoyed = 1; }
    for (const o of this.vehicles) if (o.kind === 'jet' && o.lockKind === 'veh' && o.lock === v.id) { o.lock = -1; o.lockT = 0; }
    this.emit('vthunder', { x: v.x, y: v.y, z: v.z, vid: v.id, id: p.id, dx: v.f[0], dy: v.f[1], dz: v.f[2] });
  };

  // The shock wave trailing off its flanks, over this step's path (from ox, oy, oz): whatever it has just come
  // abeam of is hit, once per burst, less the farther off. People and machines on the ground only feel a low pass.
  P.cometShock = function (v, p, b, ox, oy, oz) {
    if (!p || !v.boomHit) return;
    const f = v.f, sx = v.x - ox, sy = v.y - oy, sz = v.z - oz, sl = sx * sx + sy * sy + sz * sz || 1;
    // Strength (0..1) on a point, and which way it shoves; null while still ahead, out of reach or behind a wall.
    const feel = (x, y, z, high) => {
      if (z < 120 && v.z > b.high) return null;
      if ((x - v.x) * f[0] + (y - v.y) * f[1] + (z - v.z - 60) * f[2] > 0) return null;
      const t = RH.clamp(((x - ox) * sx + (y - oy) * sy + (z - oz - 60) * sz) / sl, 0, 1);
      const cx = ox + sx * t, cy = oy + sy * t, cz = oz + sz * t + 60;
      const dx = x - cx, dy = y - cy, dz = z - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > b.reach) return null;
      if (!this.clear3(cx, cy, cz, x, y, z) && !this.clear3(cx, cy, cz, x, y, z + high)) return null;
      // Outwards from the path, and dragged along with it.
      const px = dx / (d || 1) + f[0] * 0.7, py = dy / (d || 1) + f[1] * 0.7, pl = RH.hypot(px, py) || 1;
      return { k: 1 - 0.85 * (d / b.reach), px: px / pl, py: py / pl };
    };
    for (const q of this.players) {
      if (!q.alive || q.id === p.id || q.invuln > 0 || this.shielded(q) || v.boomHit.has('p' + q.id)) continue;
      const h = feel(q.x, q.y, q.z + BODY_MID, 24);
      if (!h) continue;
      v.boomHit.add('p' + q.id);
      q.vx += h.px * 560 * h.k; q.vy += h.py * 560 * h.k; q.vz += 210 * h.k; q.ground = false;
      q.stun = Math.max(q.stun, b.stun * h.k);
      this.hurt(q, b.dmg * h.k, p.id, h.px, h.py, 'thunder', false, null);
    }
    for (const o of this.vehicles) {
      if (o === v || !o.alive || v.boomHit.has('v' + o.id)) continue;
      const h = feel(o.x, o.y, o.z + 60, 70);
      if (!h) continue;
      v.boomHit.add('v' + o.id);
      // What flies is thrown about: a jet rolls and loses speed, a drone is blown off its line.
      if (o.kind === 'jet' && !o.ground) { o.rollRate += (o.r[0] * h.px + o.r[1] * h.py > 0 ? 1 : -1) * 4 * h.k; o.speed *= 1 - 0.18 * h.k; }
      else if (o.kind === 'drone' || o.kind === 'mgx') { o.vx += h.px * 700 * h.k; o.vy += h.py * 700 * h.k; }
      this.damageVehicle(o, b.vdmg * h.k, p.id, 'thunder');
    }
  };

  P.jetTaxiCollide = function (v) {
    const k = specOf(v);
    const before = v.speed;
    const tmp = { circles: k.circles.slice(0, 3), top: 190, len: k.len };
    this.vehCollide(v, tmp);
    if (before > 500 && v.speed < before * 0.8) this.damageVehicle(v, v.maxHp, -1, 'crash');
  };

  P.jetCrash = function (v) {
    if (this.guest) { v.hold = HOLD; return; }
    this.emit('vcrash', { x: v.x, y: v.y, z: Math.max(0, v.z), vid: v.id, vx: v.vx, vy: v.vy });
    const by = v.lastBy >= 0 && this.time - v.lastByT < 8 ? v.lastBy : -1;
    this.damageVehicle(v, v.maxHp * 3, by, 'crash');
  };

  // Which enemy machine sits in the seeker's cone, if any.
  P.seekerTarget = function (v, cone, range) {
    let best = null, bv = Infinity;
    const me = v.driver;
    const consider = (x, y, z, ref, kind) => {
      const dx = x - v.x, dy = y - v.y, dz = z - v.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > range || d < 150) return;
      const c = (dx * v.f[0] + dy * v.f[1] + dz * v.f[2]) / d;
      if (c < Math.cos(cone)) return;
      // Smoke screens hide what is behind them.
      for (const s of this.vsmokes) if (RH.pointSegDist2(s.x, s.y, 60, v.x, v.y, v.z, x, y, z) < s.r * s.r && z < 400) return;
      if (!this.clear3(v.x, v.y, v.z + 80, x, y, z + 40)) return;
      const val = (1 - c) * 4000 + d * 0.2;
      if (val < bv) { bv = val; best = { kind, ref }; }
    };
    for (const o of this.vehicles) {
      if (o === v || !o.alive || o.driver < 0 || o.driver === me || o.boomT > 0) continue;
      consider(o.x, o.y, o.z + (o.kind === 'jet' ? 70 : 40), o.id, 'veh');
    }
    for (const o of this.ord) if (o.type === 'icbm' && o.owner !== me) consider(o.x, o.y, o.z, o.id, 'ord');
    return best;
  };

  P.jetWeapons = function (v, p, inp, dt) {
    const k = specOf(v);
    v.flareCd = Math.max(0, v.flareCd - dt);
    v.gunHeat = Math.max(0, v.gunHeat - dt * 0.8);
    // Slow re-arm over time; on the ground at its shelter it is quick.
    const home = v.ground && RH.hypot(v.x - v.home.x, v.y - v.home.y) < 700 && v.speed < 100;
    v.rearm += dt * (home ? 6 : 1);
    if (v.rearm > 12) {
      v.rearm = 0;
      if (v.missiles < k.missiles) v.missiles++;
      else if (v.bombs < k.bombs) v.bombs++;
      if (v.flares < k.flares) v.flares++;
    }
    if (v.cool < -2 || home) v.ammo = Math.min(k.gunAmmo, v.ammo + dt * (home ? 120 : 20));
    if (!p) { v.lock = -1; v.lockT = 0; return; }
    // Seeker: hold an enemy machine in the cone to lock it.
    const t = v.missiles > 0 ? this.seekerTarget(v, 0.32, 6400) : null;
    if (t && v.lockKind === t.kind && v.lock === t.ref) v.lockT = Math.min(1.4, v.lockT + dt);
    else if (t) { v.lock = t.ref; v.lockKind = t.kind; v.lockT = 0; }
    else { v.lockT = Math.max(0, v.lockT - dt * 3); if (v.lockT <= 0) v.lock = -1; }
    const locked = v.lock >= 0 && v.lockT >= 1.1;
    if (inp.fire && v.cool <= 0 && v.ammo > 0) {
      v.cool = k.gunRate; v.ammo--; v.fired = this.time; v.firedType = 'cannon';
      v.gunHeat = Math.min(1, v.gunHeat + 0.012);
      const m = this.jetPoint(v, 300, 22, 52);
      this.vlaunch('cannon', m[0], m[1], m[2], this.airAssist(v, p, m, v.f, 'cannon', [v.vx, v.vy, v.vz]), ORD.cannon.speed, v, p.id, 0.0035 + v.gunHeat * 0.004, [v.vx, v.vy, v.vz]);
      this.emit('vfire', { x: m[0], y: m[1], z: m[2], vid: v.id, id: p.id, weapon: 'cannon', dx: v.f[0], dy: v.f[1], dz: v.f[2] });
      this.noise(v.x, v.y, p.id, 2600);
    }
    if (edge(p, 'ads', 'vehAdsHeld') && v.missiles > 0 && !v.ground) {
      const pyl = k.missiles - v.missiles, side = pyl % 2 ? 1 : -1;
      const m = this.jetPoint(v, -20, side * (pyl < 2 ? 180 : 110), 50);
      const o = this.vlaunch('aam', m[0], m[1], m[2], v.f, 0, v, p.id, 0, [v.vx, v.vy, v.vz - 120]);
      o.speed = v.speed; o.target = locked ? { kind: v.lockKind, ref: v.lock } : null; o.armed = 0.25;
      v.missiles--;
      this.emit('vfire', { x: m[0], y: m[1], z: m[2], vid: v.id, id: p.id, weapon: 'aam', dx: v.f[0], dy: v.f[1], dz: v.f[2], locked, oid: o.id, pylon: pyl });
      this.noise(v.x, v.y, p.id, 2400);
      if (locked && o.target.kind === 'veh') { const tv = this.vehicles[o.target.ref]; if (tv && tv.driver >= 0) this.emit('vwarn', { x: tv.x, y: tv.y, z: tv.z, id: tv.driver, vid: tv.id, from: p.id }); }
    }
    if (edge(p, 'jump', 'vehJumpHeld') && v.bombs > 0 && !v.ground) {
      const m = this.jetPoint(v, 0, (v.bombs % 2 ? 40 : -40), 20);
      this.vlaunch('bomb', m[0], m[1], m[2], v.f, 0, v, p.id, 0, [v.vx, v.vy, v.vz - 60]);
      v.bombs--;
      this.emit('vfire', { x: m[0], y: m[1], z: m[2], vid: v.id, id: p.id, weapon: 'bomb', dx: v.f[0], dy: v.f[1], dz: v.f[2] });
    }
    if (edge(p, 'dash', 'vehDashHeld') && v.flares > 0 && v.flareCd <= 0) {
      v.flares--; v.flareCd = 0.8;
      for (let i = 0; i < 6; i++) {
        const sd = (i % 2 ? 1 : -1) * (0.6 + this.rand() * 0.6);
        const d = norm([-v.f[0] + v.r[0] * sd - v.u[0] * 0.4, -v.f[1] + v.r[1] * sd - v.u[1] * 0.4, -v.f[2] + v.r[2] * sd - v.u[2] * 0.4]);
        const o = this.vlaunch('flare', v.x - v.f[0] * 200, v.y - v.f[1] * 200, v.z + 50, d, 700 + this.rand() * 300, v, p.id, 0, [v.vx * 0.5, v.vy * 0.5, v.vz * 0.5]);
        o.life = 2.4 + this.rand() * 1.2;
      }
      // Each missile chasing this jet may bite on a flare.
      for (const o of this.ord) {
        if (o.type !== 'aam' || !o.target || o.target.kind !== 'veh' || o.target.ref !== v.id) continue;
        if (this.rand() < 0.78) { o.target = { kind: 'flare', x: v.x - v.f[0] * 500, y: v.y - v.f[1] * 500, z: v.z - 80 }; o.decoyed = 1; }
      }
      this.emit('vflare', { x: v.x, y: v.y, z: v.z, vid: v.id, id: p.id });
      this.noise(v.x, v.y, p.id, 900);
    }
  };
  // A quiet helping hand for the guns fired from the air (jet cannon, drone gun). A shot that leaves within a
  // small cone of an enemy machine or body is turned most of the way onto it, led for both sides' motion.
  // Nothing is shown and nothing locks: aim near enough and the stream simply finds it a little more often.
  const ASSIST = { cannon: { cone: 0.035, pull: 0.8 }, dgun: { cone: 0.045, pull: 0.75 }, xmg: { cone: 0.028, pull: 0.55 } };
  P.airAssist = function (v, p, m, dir, type, inherit) {
    const a = ASSIST[type], def = ORD[type];
    if (!a) return dir;
    const iv = inherit || [0, 0, 0];
    const fwd = def.speed + dot(iv, dir);
    const range = fwd * def.life;
    let best = null, bc = a.cone;
    const consider = (x, y, z, vx, vy, vz) => {
      let dx = x - m[0], dy = y - m[1], dz = z - m[2];
      const d0 = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d0 < 60 || d0 > range) return;
      // Lead: the round carries the shooter's own velocity, so only the difference matters.
      const t = d0 / Math.max(1000, fwd);
      dx += (vx - iv[0]) * t; dy += (vy - iv[1]) * t; dz += (vz - iv[2]) * t;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const ang = Math.acos(RH.clamp((dx * dir[0] + dy * dir[1] + dz * dir[2]) / d, -1, 1));
      if (ang >= bc) return;
      if (!this.clear3(m[0], m[1], m[2], x, y, z)) return;
      bc = ang; best = [dx / d, dy / d, dz / d];
    };
    for (const o of this.vehicles) {
      if (o === v || !o.alive || o.driver < 0 || o.driver === p.id) continue;
      consider(o.x, o.y, o.z + (o.kind === 'drone' ? 0 : o.kind === 'jet' ? 70 : o.kind === 'mgx' ? 34 : 50), o.vx || 0, o.vy || 0, o.vz || 0);
    }
    for (const t of this.players) {
      if (t.id === p.id || !t.alive || this.shielded(t)) continue;
      consider(t.x, t.y, t.z + BODY_MID, t.vx || 0, t.vy || 0, t.vz || 0);
    }
    if (!best) return dir;
    return norm([dir[0] + (best[0] - dir[0]) * a.pull, dir[1] + (best[1] - dir[1]) * a.pull, dir[2] + (best[2] - dir[2]) * a.pull]);
  };

  // A point on the jet: f metres-in-units forward, l to the right, h above the wheels' origin.
  P.jetPoint = function (v, f, l, h) {
    return [v.x + v.f[0] * f + v.r[0] * l + v.u[0] * h, v.y + v.f[1] * f + v.r[1] * l + v.u[1] * h, v.z + v.f[2] * f + v.r[2] * l + v.u[2] * h];
  };

  // ---- Ordnance in flight ------------------------------------------------------------------------
  // spread: random cone; inherit: the launcher's own velocity.
  P.vlaunch = function (type, x, y, z, dir, speed, v, owner, spread, inherit) {
    let d = dir;
    if (spread) {
      d = norm([dir[0] + (this.rand() - 0.5) * 2 * spread, dir[1] + (this.rand() - 0.5) * 2 * spread, dir[2] + (this.rand() - 0.5) * 2 * spread]);
    }
    const i = inherit || [0, 0, 0];
    const o = { id: this.ordId++, type, x, y, z, ox: x, oy: y, oz: z, vx: d[0] * speed + i[0], vy: d[1] * speed + i[1], vz: d[2] * speed + i[2], owner, vid: v ? v.id : -1, life: ORD[type].life, born: this.time };
    this.ord.push(o);
    return o;
  };

  P.stepOrdnance = function (dt) {
    const box = this.airBox;
    for (let i = this.ord.length - 1; i >= 0; i--) {
      const o = this.ord[i], def = ORD[o.type];
      o.life -= dt;
      if (o.type === 'icbm') { if (this.stepIcbm(o, dt)) this.ord.splice(i, 1); continue; }
      if (o.type === 'aam') this.steerMissile(o, dt);
      if (o.type === 'bomb') { o.vx *= 1 - dt * 0.05; o.vy *= 1 - dt * 0.05; }
      if (o.type === 'flare') { o.vx *= 1 - dt * 1.6; o.vy *= 1 - dt * 1.6; o.vz = o.vz * (1 - dt * 1.6); }
      if (def.grav) o.vz -= def.grav * dt;
      const x2 = o.x + o.vx * dt, y2 = o.y + o.vy * dt, z2 = o.z + o.vz * dt;
      if (o.type === 'flare') {
        o.x = x2; o.y = y2; o.z = Math.max(5, z2);
        if (o.life <= 0) this.ord.splice(i, 1);
        continue;
      }
      // What does this step's path run into: the world, a body, a machine?
      let best = null;
      const h = this.raycast3(o.x, o.y, o.z, x2, y2, z2);
      if (h) best = { t: h.t, o: h.o, nx: h.nx, ny: h.ny, top: h.top };
      if (z2 <= 0 && (!best || true)) {
        const t = o.z > 0 ? o.z / Math.max(1e-6, o.z - z2) : 0;
        if (!best || t < best.t) best = { t, o: null, nx: 0, ny: 0, top: true };
      }
      for (const p of this.players) {
        if (!p.alive || p.id === o.owner && this.time - o.born < 0.3) continue;
        if (this.shielded(p)) continue;
        const b = this.bodyHit(p, o.x, o.y, o.z, x2, y2, z2, def.inflate || 3);
        if (b && (!best || b.t < best.t)) best = { t: b.t, player: p, body: b };
      }
      const vh = this.vehicleRay(o.x, o.y, o.z, x2, y2, z2, o.vid, def.inflate || 0);
      if (vh && (!best || vh.t < best.t)) best = { t: vh.t, veh: vh.v };
      // A missile's proximity fuse.
      if (o.type === 'aam' && o.armed <= 0 && o.target && !best) {
        const tp = this.targetPos(o.target);
        if (tp && RH.pointSegDist2(tp[0], tp[1], tp[2], o.x, o.y, o.z, x2, y2, z2) < def.fuse * def.fuse) {
          best = { t: 1, veh: o.target.kind === 'veh' ? this.vehicles[o.target.ref] : null, prox: true, ordHit: o.target.kind === 'ord' ? o.target.ref : -1 };
        }
      }
      if (!best) {
        o.x = x2; o.y = y2; o.z = z2;
        const gone = o.life <= 0 || Math.abs(o.x) > box.hw + 400 || Math.abs(o.y) > box.hh + 400 || o.z > box.top + 2000;
        if (gone) {
          this.ord.splice(i, 1);
          if (def.r && o.life <= 0 && o.type !== 'cannon') this.vehBlast(o.x, o.y, o.z, def.r, def.splash, def.vsplash, o.owner, o.type, null);
        }
        continue;
      }
      const hx = o.x + (x2 - o.x) * best.t, hy = o.y + (y2 - o.y) * best.t, hz = Math.max(0, o.z + (z2 - o.z) * best.t);
      this.ord.splice(i, 1);
      const sp = Math.sqrt(o.vx * o.vx + o.vy * o.vy + o.vz * o.vz) || 1, ux = o.vx / sp, uy = o.vy / sp;
      if (best.ordHit >= 0) {
        const m = this.ord.find((q) => q.id === best.ordHit);
        if (m) { this.emit('vintercept', { x: m.x, y: m.y, z: m.z, id: o.owner, oid: m.id }); this.ord.splice(this.ord.indexOf(m), 1); i = Math.min(i, this.ord.length); }
      }
      if (best.player) {
        const fall = def.bullet ? 1 : 1;
        this.hurt(best.player, def.dmg * fall * (def.bullet ? RH.partMultOf(best.body.kind, 1.5) : 1), o.owner, ux, uy, o.type, def.bullet && best.body.head, best.body);
      } else if (best.veh) {
        if (!best.prox || best.veh) this.damageVehicle(best.veh, def.vdmg, o.owner, o.type);
        this.emit('vhit', { x: hx, y: hy, z: hz, vid: best.veh.id, weapon: o.type, id: o.owner });
      } else if (best.o && best.o.hp !== undefined) this.damageProp(best.o, def.dmg, o.owner);
      if (def.r && o.type !== 'cannon') this.vehBlast(hx - ux * 6, hy - uy * 6, hz + 4, def.r, def.splash, best.veh ? 0 : def.vsplash, o.owner, o.type, best.veh);
      else if (o.type === 'cannon') this.emit('vimpact', { x: hx, y: hy, z: hz, weapon: o.type, kind: best.veh ? 'metal' : best.o ? best.o.kind : 'floor', up: !best.o || best.top, nx: best.nx || 0, ny: best.ny || 0, veh: !!best.veh, flesh: !!best.player });
      else if (!best.player) this.emit('vimpact', { x: hx, y: hy, z: hz, weapon: o.type, kind: best.veh ? 'metal' : best.o ? best.o.kind : 'floor', up: !best.o || best.top, nx: best.nx || 0, ny: best.ny || 0, veh: !!best.veh });
    }
  };

  P.targetPos = function (t) {
    if (t.kind === 'veh') { const v = this.vehicles[t.ref]; return v && v.alive ? [v.x, v.y, v.z + (v.kind === 'jet' ? 70 : v.kind === 'mgx' ? 34 : 40)] : null; }
    if (t.kind === 'ord') { const o = this.ord.find((q) => q.id === t.ref); return o ? [o.x, o.y, o.z] : null; }
    if (t.kind === 'flare') return [t.x, t.y, t.z];
    return null;
  };

  // Heat seeker: proportional navigation with a turn limit; the motor burns for 2.5 s.
  P.steerMissile = function (o, dt) {
    o.armed = (o.armed || 0) - dt;
    const age = this.time - o.born;
    o.speed = Math.min(5400, (o.speed || 0) + (age < 2.5 ? 2600 : -300) * dt);
    let d = norm([o.vx, o.vy, o.vz]);
    const tp = o.target ? this.targetPos(o.target) : null;
    if (o.target && o.target.kind === 'flare') { o.target.z -= 90 * dt; }
    if (tp && age > 0.15) {
      const want = norm([tp[0] - o.x, tp[1] - o.y, tp[2] - o.z]);
      const c = RH.clamp(dot(d, want), -1, 1), ang = Math.acos(c);
      // Gimbal limit: it loses what drifts out of its seeker's view.
      if (ang > 1.2) o.target = null;
      else if (ang > 1e-4) {
        const maxT = 3.1 * dt, k = Math.min(1, maxT / ang);
        d = norm([d[0] + (want[0] - d[0]) * k, d[1] + (want[1] - d[1]) * k, d[2] + (want[2] - d[2]) * k]);
      }
    }
    o.vx = d[0] * o.speed; o.vy = d[1] * o.speed; o.vz = d[2] * o.speed;
  };

  // Boost straight up, then a high arc onto wherever the crew's reticle is.
  P.stepIcbm = function (o, dt) {
    o.t += dt;
    const boost = 0.9;
    const px = o.x, py = o.y, pz = o.z;
    // Locked on: until the dive the aim point rides the target, led a little by how fast they go.
    const dive = o.t > boost && (o.t - boost) / Math.max(0.1, o.T - boost) > 0.6;
    const q = o.lock >= 0 ? this.players[o.lock] : null;
    if (q && !q.alive) o.lock = -1;
    else if (q && !dive) {
      const lead = Math.min(1.5, Math.max(0, o.T - o.t)) * 0.5;
      o.gx = q.x + (q.vx || 0) * lead; o.gy = q.y + (q.vy || 0) * lead;
    }
    // The aim point moves towards the reticle (or the lock) at a limited rate.
    const gd = RH.hypot(o.gx - o.tx, o.gy - o.ty);
    if (gd > 1) { const m = Math.min(gd, 2000 * dt); o.tx += (o.gx - o.tx) / gd * m; o.ty += (o.gy - o.ty) / gd * m; }
    if (o.t < boost) {
      const k = o.t / boost;
      o.x = o.sx; o.y = o.sy; o.z = o.sz + 1400 * k * k;
      o.phase = 'boost';
    } else {
      const u = RH.clamp((o.t - boost) / (o.T - boost), 0, 1);
      // Quadratic Bezier from the top of the boost, over a high control point, to the target.
      const ax = o.sx, ay = o.sy, az = o.sz + 1400;
      const cx = (ax + o.tx) / 2 * 0.6 + ax * 0.4, cy = (ay + o.ty) / 2 * 0.6 + ay * 0.4, cz = o.apex * 1.6;
      const e = u * u * (1.3 - 0.3 * u);
      const a1 = (1 - e) * (1 - e), a2 = 2 * (1 - e) * e, a3 = e * e;
      o.x = a1 * ax + a2 * cx + a3 * o.tx; o.y = a1 * ay + a2 * cy + a3 * o.ty; o.z = a1 * az + a2 * cz + a3 * 0;
      o.phase = u > 0.62 ? 'terminal' : 'mid';
      if (u > 0.6 && !o.warned) { o.warned = 1; this.emit('icbmwarn', { x: o.tx, y: o.ty, z: 0, oid: o.id, id: o.owner, t: (o.T - o.t) }); }
    }
    o.vx = (o.x - px) / Math.max(dt, 1e-4); o.vy = (o.y - py) / Math.max(dt, 1e-4); o.vz = (o.z - pz) / Math.max(dt, 1e-4);
    o.left = Math.max(0, o.T - o.t);
    if (o.t >= o.T || (o.t > boost + 0.5 && o.z <= 2)) {
      const d = ORD.icbm;
      this.vehBlast(o.tx, o.ty, 10, d.r, d.splash, d.vsplash, o.owner, 'icbm', null);
      this.emit('icbmhit', { x: o.tx, y: o.ty, z: 0, oid: o.id, id: o.owner, r: d.r });
      return true;
    }
    return false;
  };

  // ---- Hits on machines --------------------------------------------------------------------------
  // Nearest machine a segment enters: {t, v} or null. skip: the firing machine.
  P.vehicleRay = function (x1, y1, z1, x2, y2, z2, skip, inflate) {
    if (!this.vehicles) return null;
    let best = null;
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
    for (const v of this.vehicles) {
      if (!v.alive || v.id === skip) continue;
      // Shots at what flies get a little hidden slack round it (the HUD's own probe passes 0 and gets none).
      const pad = !inflate ? 0 : inflate + (v.kind === 'drone' ? 8 : v.kind === 'jet' && !v.ground ? 12 : v.kind === 'mgx' && !v.ground ? 4 : 0);
      const mx = Math.min(x1, x2) - 400, Mx = Math.max(x1, x2) + 400, my = Math.min(y1, y2) - 400, My = Math.max(y1, y2) + 400;
      if (v.x < mx || v.x > Mx || v.y < my || v.y > My) continue;
      let t = -1;
      const ox = x1 - v.x, oy = y1 - v.y, oz = z1 - v.z;
      if (v.kind === 'jet') {
        const L = (a) => [dot(a, v.f), dot(a, v.r), dot(a, v.u)];
        const o = L([ox, oy, oz]), d = L([dx, dy, dz]);
        const t1 = segBox(o[0], o[1], o[2], d[0], d[1], d[2], 0, 0, 72, 280 + pad, 38 + pad, 40 + pad);
        const t2 = segBox(o[0], o[1], o[2], d[0], d[1], d[2], -40, 0, 66, 70 + pad, 180 + pad, 10 + pad);
        const t3 = segBox(o[0], o[1], o[2], d[0], d[1], d[2], -230, 0, 150, 50 + pad, 6 + pad, 70 + pad);
        for (const q of [t1, t2, t3]) if (q >= 0 && (t < 0 || q < t)) t = q;
      } else if (v.kind === 'drone') {
        t = RH.segCapsule(x1, y1, z1, dx, dy, dz, v.x, v.y, v.z, v.x, v.y, v.z, 22 + pad);
      } else if (v.kind === 'mgx') {
        // The belly as an eight-sided drum, longer than it is wide, and the narrower collar under the rim.
        const c = Math.cos(v.yaw), s = Math.sin(v.yaw), a = ox * c + oy * s, b = -ox * s + oy * c, e = dx * c + dy * s, f = -dx * s + dy * c;
        const t1 = segBox(a, b, oz, e, f, dz, -1, 0, 28, 62 + pad, 26 + pad, 19 + pad), t2 = segBox(a, b, oz, e, f, dz, 0, 0, 28, 30 + pad, 50 + pad, 19 + pad), t3 = segBox(a, b, oz, e, f, dz, 0, 0, 28, 48 + pad, 40 + pad, 20 + pad), t4 = segBox(a, b, oz, e, f, dz, 0, 0, 49, 38 + pad, 36 + pad, 9 + pad);
        for (const q of [t1, t2, t3, t4]) if (q >= 0 && (t < 0 || q < t)) t = q;
      } else {
        const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
        const lo = [ox * c + oy * s, -ox * s + oy * c, oz], ld = [dx * c + dy * s, -dx * s + dy * c, dz];
        if (v.kind === 'tank') {
          t = segBox(lo[0], lo[1], lo[2], ld[0], ld[1], ld[2], 0, 0, 50, 152 + pad, 73 + pad, 50 + pad);
          // Turret, in its own frame.
          const ct = Math.cos(v.tur), st = Math.sin(v.tur);
          const tx = lo[0] - 10, ty = lo[1];
          const t2 = segBox(tx * ct + ty * st, -tx * st + ty * ct, lo[2], ld[0] * ct + ld[1] * st, -ld[0] * st + ld[1] * ct, ld[2], -14, 0, 118, 88 + pad, 62 + pad, 20 + pad);
          if (t2 >= 0 && (t < 0 || t2 < t)) t = t2;
        } else {
          t = segBox(lo[0], lo[1], lo[2], ld[0], ld[1], ld[2], 0, 0, 70, 220 + pad, 61 + pad, 70 + pad);
          if (v.erect > 0.5) {
            const t2 = segBox(lo[0], lo[1], lo[2], ld[0], ld[1], ld[2], -200, 0, 300, 20 + pad, 20 + pad, 190 + pad);
            if (t2 >= 0 && (t < 0 || t2 < t)) t = t2;
          }
        }
      }
      if (t >= 0 && (!best || t < best.t)) best = { t, v };
    }
    return best;
  };

  // Damage to a machine from a hit of a weapon type `src` (person weapons are scaled by armour;
  // vehicle ordnance passes its own vehicle damage, `raw`).
  P.hitVehicleWith = function (v, dmg, owner, src) {
    const mult = (ARMOR[v.kind] || ARMOR.tank)[armorClass(src)] || 1;
    return this.damageVehicle(v, dmg * mult, owner, src);
  };

  P.damageVehicle = function (v, dmg, by, weapon, quiet) {
    if (!v.alive || this.over || this.guest) return false;
    if (this.sandbox && v.driver === 0) return false;
    v.hp -= dmg;
    v.dmgT = this.time;
    if (by >= 0 && by !== v.driver) { v.lastBy = by; v.lastByT = this.time; const shooter = this.players[by]; if (shooter) shooter.dealt = { t: this.time, head: false, dmg, kill: v.hp <= 0, weapon, veh: true }; }
    if (!quiet) this.emit('vdamage', { x: v.x, y: v.y, z: v.z, vid: v.id, dmg, by, weapon, id: v.driver });
    if (v.hp > 0) return true;
    v.hp = 0; v.alive = false; v.wreck = 14;
    v.respawn = this.vehRespawn[v.kind] || 30;
    const killer = by >= 0 ? by : v.lastBy >= 0 && this.time - v.lastByT < 10 ? v.lastBy : -1;
    this.emit('vdestroy', { x: v.x, y: v.y, z: v.z, vid: v.id, kind: v.kind, by: killer, weapon, vx: v.vx, vy: v.vy, vz: v.vz });
    // The crew goes with it (a drone pilot only loses the drone).
    const d = v.driver;
    if (d >= 0) {
      const p = this.players[d];
      if (v.kind === 'drone') { this.exitVehicle(p, true); this.emit('vlost', { x: p.x, y: p.y, z: p.z, id: p.id, vid: v.id }); }
      else {
        v.driver = -1; p.veh = -1;
        p.invuln = 0; p.bone = 0; p.goo = 0;
        this.hurt(p, 9999, killer >= 0 && killer !== d ? killer : d, 0, 0, weapon || 'wreck', false, null);
      }
    }
    if (v.kind === 'drone') this.vehBlast(v.x, v.y, v.z, 120, 35, 30, killer >= 0 ? killer : v.lastDriver, 'wreck', v);
    else if (v.kind === 'mgx') this.vehBlast(v.x, v.y, v.z + 30, 220, 80, 90, killer >= 0 ? killer : (v.lastDriver >= 0 ? v.lastDriver : 0), 'wreck', v);
    else this.vehBlast(v.x, v.y, v.z + 40, v.kind === 'jet' ? 380 : 300, v.kind === 'tel' ? 160 : 120, 150, killer >= 0 ? killer : (v.lastDriver >= 0 ? v.lastDriver : 0), 'wreck', v);
    v.vx = v.vx || 0; v.vy = v.vy || 0;
    this.noise(v.x, v.y, killer, 4000);
    return true;
  };

  // A blast: people (through the normal explosion rules), machines, props.
  P.vehBlast = function (x, y, z, r, dmg, vdmg, owner, weapon, skip) {
    this.emit('vboom', { x, y, z, r, weapon });
    this.noise(x, y, owner, 3000);
    for (const p of this.players) {
      if (!p.alive || this.shielded(p)) continue;
      const near = RH.hitboxDist(this.hitboxes(p), x, y, z), d = near.d;
      if (d > r) continue;
      if (d > 4 && !this.clear3(x, y, z + 4, p.x, p.y, p.z + 40) && !this.clear3(x, y, z + 4, p.x, p.y, p.z + RH.eyeOf(p)) && !this.clear3(x, y, z + 4, near.x, near.y, near.z)) continue;
      const k = 1 - 0.7 * (d / r), dx = p.x - x, dy = p.y - y, fl = RH.hypot(dx, dy) || 1;
      p.vx += dx / fl * 520 * k; p.vy += dy / fl * 520 * k; p.vz += 220 * k; p.ground = false;
      const own = p.id === owner ? 0.5 : 1;
      this.hurt(p, dmg * k * own, owner >= 0 ? owner : p.id, dx / fl, dy / fl, weapon, false, near);
    }
    if (vdmg > 0) for (const v of this.vehicles) {
      if (!v.alive || v === skip) continue;
      const d = Math.max(0, Math.sqrt((v.x - x) ** 2 + (v.y - y) ** 2 + (v.z + 50 - z) ** 2) - (v.kind === 'drone' ? 20 : v.kind === 'mgx' ? 44 : 110));
      if (d > r) continue;
      const k = 1 - 0.7 * (d / r);
      this.damageVehicle(v, vdmg * k * (v.kind === 'drone' ? 1.5 : 1), owner, weapon);
    }
    for (const o of this.crates.concat(this.barrels)) if (!o.dead && RH.hypot(o.x - x, o.y - y) - 20 <= r && z < 200) this.damageProp(o, 200, owner >= 0 ? owner : 0);
  };

  // A wreck burns where it fell, then is towed away; a new machine waits on the spot.
  P.stepWreck = function (v, dt) {
    if (v.wreck > 0) {
      v.wreck -= dt;
      if (v.z > 0 || v.vz) {
        v.vz = (v.vz || 0) - G * dt; v.x += (v.vx || 0) * dt; v.y += (v.vy || 0) * dt; v.z += v.vz * dt;
        v.vx *= 1 - dt * 0.4; v.vy *= 1 - dt * 0.4;
        if (v.z <= 0) { v.z = 0; v.vx = v.vy = v.vz = 0; this.emit('vwreckland', { x: v.x, y: v.y, z: 0, vid: v.id, kind: v.kind }); }
        v.x = RH.clamp(v.x, -this.airBox.hw, this.airBox.hw); v.y = RH.clamp(v.y, -this.airBox.hh, this.airBox.hh);
      }
      return;
    }
    v.respawn -= dt;
    if (v.respawn > 0) return;
    const h = v.home;
    const busy = this.players.some((p) => p.alive && RH.hypot(p.x - h.x, p.y - h.y) < 260 && p.veh < 0)
      || this.vehicles.some((o) => o !== v && o.alive && o.kind !== 'drone' && RH.hypot(o.x - h.x, o.y - h.y) < 420);
    if (busy) { v.respawn = 1.5; return; }
    this.resetVehicle(v);
    this.emit('vspawn', { x: v.x, y: v.y, z: 0, vid: v.id, kind: v.kind });
  };

  // ---- Players' bodies near machines ---------------------------------------------------------------
  // Person weapons hitting a machine (called by stepProjectiles / fireBeam via hooks).
  P.vehProjectileHit = function (b, x2, y2, z2) {
    const def = RH.WEAPONS[b.type];
    const h = this.vehicleRay(b.x, b.y, b.z, x2, y2, z2, -1, def && def.rocket ? 9 : 2);
    if (!h) return null;
    // Your own machine never stops your own shots fired from outside it (the drone pilot's body).
    return h;
  };

  // A chute: drifts down slowly; touching the ground packs it away.
  P.stepChute = function (p, dt) {
    if (!p.chute) return;
    p.chuteT = (p.chuteT || 0) + dt;
    if (p.vz < -150) p.vz += (-150 - p.vz) * Math.min(1, dt * 4);
    // Steering under the canopy, and the base pulls the drift back inside the fence.
    const hw = this.arena.w / 2 - 60, hh = this.arena.h / 2 - 60;
    if (Math.abs(p.x) > hw) p.vx -= Math.sign(p.x) * 300 * dt;
    if (Math.abs(p.y) > hh) p.vy -= Math.sign(p.y) * 300 * dt;
    p.vx *= 1 - dt * 0.4; p.vy *= 1 - dt * 0.4;
    if (p.ground && p.chuteT > 0.3) { p.chute = 0; this.emit('chuteland', { x: p.x, y: p.y, z: p.z, id: p.id }); }
  };

  // ---- On the wire ---------------------------------------------------------------------------------
  const r2 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : v);
  // Directions and angles take a digit more: a hundredth of a radian is 6 cm at the nose of a jet.
  const r3 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v);
  const FINE = new Set(['yaw', 'tur', 'gun', 'cam', 'camP', 'heat', 'soak', 'spool', 'roll', 'turnRate', 'pitchRate', 'rollRate', 'yawRate']);
  const pk = (v, k) => (FINE.has(k) ? r3 : r2)(v[k]);
  const VKEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'speed', 'alive', 'hp', 'driver', 'lastDriver', 'respawn', 'wreck', 'cool', 'fired', 'firedType', 'recoil', 'ground', 'burn', 'dmgT', 'version', 'accel', 'turnRate'];
  const XKEYS = {
    tank: ['tur', 'gun', 'weapon', 'heat', 'overheat', 'smokeCd', 'trackL', 'trackR', 'turnRate', 'accel', 'uni'],
    jet: ['throttle', 'burner', 'gear', 'ammo', 'missiles', 'bombs', 'flares', 'lock', 'lockT', 'lockKind', 'roll', 'g', 'stall', 'out', 'ail', 'elev', 'rud', 'pitchRate', 'rollRate', 'yawRate', 'boomT', 'boomCd', 'sonic'],
    drone: ['cam', 'camP', 'battery', 'ammo', 'grenades', 'rotor', 'docked', 'auto', 'signal', 'striking', 'sx', 'sy', 'sz', 'strikeT'],
    mgx: ['tur', 'gun', 'spool', 'heat', 'soak', 'overheat', 'lockT', 'mk', 'accel', 'rotor', 'floorZ'],
    tel: ['mode', 'erect', 'rig', 'loaded', 'reload', 'tx', 'ty', 'steer', 'missile', 'turnRate', 'accel', 'lock', 'queued'],
  };
  P.vehPack = function () {
    if (!this.vehicles || !this.vehicles.length) return null;
    const vs = this.vehicles.map((v) => {
      const a = VKEYS.map((k) => pk(v, k)).concat(XKEYS[v.kind].map((k) => pk(v, k)));
      if (v.kind === 'jet') a.push(v.f.map(r3), v.u.map(r3));
      return a;
    });
    const os = this.ord.map((o) => [o.id, o.type, r2(o.x), r2(o.y), r2(o.z), r2(o.vx), r2(o.vy), r2(o.vz), o.owner, o.vid, r2(o.born), o.type === 'icbm' ? [r2(o.tx), r2(o.ty), r2(o.left), o.phase, r2(o.t), r2(o.T)] : o.type === 'aam' && o.target && o.target.kind === 'veh' ? [o.target.ref] : null]);
    const ss = this.vsmokes.map((s) => [r2(s.x), r2(s.y), r2(s.r), r2(s.t)]);
    return { vs, os, ss };
  };
  P.vehUnpack = function (s) {
    if (!s || !this.vehicles) return;
    s.vs.forEach((a, i) => {
      const v = this.vehicles[i];
      if (!v) return;
      VKEYS.forEach((k, j) => { v[k] = a[j]; });
      const ex = XKEYS[v.kind];
      ex.forEach((k, j) => { v[k] = a[VKEYS.length + j]; });
      // Copies: the snapshot itself must stay as it came (the next one is built on it).
      if (v.kind === 'jet') { v.f = a[VKEYS.length + ex.length].slice(); v.u = a[VKEYS.length + ex.length + 1].slice(); orthoFrame(v); }
    });
    // What is in the air keeps its object from one snapshot to the next.
    const had = this._ordHad || (this._ordHad = new Map());
    had.clear();
    for (const o of this.ord) had.set(o.id, o);
    this.ord = s.os.map((a) => {
      const o = had.get(a[0]) || { id: a[0], type: a[1] };
      o.x = a[2]; o.y = a[3]; o.z = a[4]; o.vx = a[5]; o.vy = a[6]; o.vz = a[7]; o.owner = a[8]; o.vid = a[9]; o.born = a[10];
      if (a[11] && o.type === 'icbm') { o.tx = a[11][0]; o.ty = a[11][1]; o.left = a[11][2]; o.phase = a[11][3]; o.t = a[11][4]; o.T = a[11][5]; }
      else if (o.type === 'aam') { if (!a[11]) o.target = null; else if (o.target) o.target.ref = a[11][0]; else o.target = { kind: 'veh', ref: a[11][0] }; }
      return o;
    });
    had.clear();
    // r0, t0: as reported; src/networld.js lets them grow and thin out from there.
    const old = this.vsmokes;
    this.vsmokes = s.ss.map((a, i) => { const c = old[i] || { max: 190 }; c.x = a[0]; c.y = a[1]; c.r = c.r0 = a[2]; c.t = c.t0 = a[3]; return c; });
  };

  // The look speed in a machine: zoomed sights turn slower.
  P.vehLookScale = function (p) {
    const v = this.vehOf(p);
    if (!v) return 1;
    if (v.kind === 'tank') return p.input.ads ? 0.32 : 1;
    if (v.kind === 'drone') return p.input.ads ? 0.35 : 0.9;
    if (v.kind === 'mgx') return p.input.ads ? 0.5 : 0.95;
    if (v.kind === 'tel') return v.mode ? 0.5 : 1;
    return 0.85;
  };

  RH.partMultOf = (kind, head) => (kind === 'head' ? head : kind === 'limb' ? RH.LIMB_MULT : 1);
  Object.assign(RH, { VEH: KIND, ORD, MGX_NAME, VEH_NAMES: NAMES, VEH_ARMOR: ARMOR, VEH_LABEL: LABEL, UNICORN, vehSpec: specOf, vehLabelOf: labelOf, vehDirOf: dirOf, vehFrame: orthoFrame });
})(globalThis.RH = globalThis.RH || {});
