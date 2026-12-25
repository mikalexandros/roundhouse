// The read-outs a player sees while driving or flying a machine (src/vehicles.js): a jet's
// head-up display, a tank's gunner sight, a drone's camera feed and a launcher's strike map.
// Drawn on one canvas per pane, over the 3D view; the infantry HUD is hidden meanwhile.
(function (RH) {
  'use strict';
  if (!RH.Hud) return;
  const H = RH.Hud.prototype;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const KMH = 3.6 / 40, KT = 1.944 / 40, FT = 3.281 / 40;
  const GREEN = '#7dff9a', AMBER = '#ffbf3a', RED = '#ff3a2a', WHITE = '#f6f0da';

  const CSS = `
.pane .vhud { position: absolute; inset: 0; width: 100%; height: 100%; display: none; z-index: 3; }
.pane.driving .vhud { display: block; }
.pane.driving .cross, .pane.driving .ammo, .pane.driving .slots, .pane.driving .scope, .pane.driving .heat { display: none !important; }
.pane.driving .hp { opacity: .55; }
`;

  const origSetup = H.setup;
  H.setup = function (list) {
    origSetup.call(this, list);
    if (typeof document !== 'undefined' && !document.getElementById('hud-veh')) {
      const s = document.createElement('style');
      s.id = 'hud-veh';
      s.textContent = CSS;
      document.head.appendChild(s);
    }
    for (const pane of this.panes) {
      const c = document.createElement('canvas');
      c.className = 'vhud';
      pane.node.insertBefore(c, pane.node.firstChild.nextSibling);
      pane.vc = c;
      pane.vg = c.getContext('2d');
      pane.vs = { blink: 0, warnT: 0, lockTone: 0, grain: 0 };
    }
  };

  const origConsume = H.consume;
  H.consume = function (game, names) {
    origConsume.call(this, game, names);
    if (!game.vehicles) return;
    for (const e of game.events) {
      for (const pane of this.panes) {
        if (e.type === 'vdestroy' && e.by === pane.id && game.vehicles[e.vid] && game.vehicles[e.vid].side !== (pane.id & 1)) {
          this.banner(pane, 'Destroyed', RH.vehLabelOf(game.vehicles[e.vid]) + (RH.VEH_NAMES[e.weapon] ? ' · ' + RH.VEH_NAMES[e.weapon] : ''), 1.6);
        } else if (e.type === 'vdestroy' && game.vehicles[e.vid] && game.vehicles[e.vid].lastDriver === pane.id && e.by !== pane.id && game.players[pane.id].alive) {
          this.banner(pane, 'Machine lost', RH.vehLabelOf(game.vehicles[e.vid]), 1.6);
        } else if (e.type === 'vlost' && e.id === pane.id) {
          this.banner(pane, 'Link lost', 'Your body was hit', 1.4);
        } else if (e.type === 'vbattery' && e.id === pane.id) {
          this.banner(pane, 'Battery flat', 'The drone is coming down', 1.6);
        } else if (e.type === 'eject' && e.id === pane.id) {
          this.banner(pane, 'Ejected', 'Steer the chute down', 1.6);
        } else if (e.type === 'icbmwarn' && e.id !== pane.id) {
          pane.toast = 'Incoming ballistic missile · get clear of the red ring';
          pane.toastT = 3;
        } else if (e.type === 'icbm' && e.id !== pane.id) {
          pane.toast = 'Missile launch detected';
          pane.toastT = 2.2;
        } else if (e.type === 'vwarn' && e.id === pane.id) {
          pane.vs.warnT = 3;
        } else if (e.type === 'vhit' && e.id === pane.id) {
          pane.hot = 0.12;
          pane.markKind = 'hit'; pane.markDur = pane.markT = 0.2;
          pane.mark.classList.remove('head', 'kill', 'ward');
        } else if (e.type === 'vdamage' && e.id === pane.id) {
          pane.hurt = Math.min(1, pane.hurt + e.dmg / 400);
          pane.vs.jolt = Math.min(1, (pane.vs.jolt || 0) + e.dmg / 300);
        }
      }
    }
  };

  // Kill feed names for machine weapons.
  const origFeed = H.feedLine;
  H.feedLine = function (pane, e, names, weapon) {
    if (RH.VEH_NAMES && RH.VEH_NAMES[e.weapon]) weapon = RH.VEH_NAMES[e.weapon];
    return origFeed.call(this, pane, e, names, weapon);
  };

  const origUpdate = H.update;
  H.update = function (game, view, dt) {
    origUpdate.call(this, game, view, dt);
    RH.flyingComet = false;
    if (!game.vehicles || !game.vehicles.length) return;
    for (const pane of this.panes) {
      const me = game.players[pane.id];
      const v = me.alive && me.veh >= 0 ? game.vehicles[me.veh] : null;
      pane.node.classList.toggle('driving', !!v);
      // The touch buttons have a name of their own for the Red Comet's (src/touch.js).
      if (v && v.comet) RH.flyingComet = true;
      // On foot near a free machine: how to get in.
      if (!v && me.alive && pane.toastT <= 0) {
        const near = game.vehNear && game.vehNear(me);
        if (near) {
          const msg = `${pane.swapKey}  ${near.kind === 'drone' || near.kind === 'mgx' ? 'Fly' : near.kind === 'jet' ? 'Fly' : 'Drive'} ${RH.vehLabelOf(near)}`;
          if (pane.prompt.textContent !== msg) pane.prompt.textContent = msg;
          pane.prompt.style.opacity = 1;
          pane.useHint = true;
        }
      }
      if (!pane.vc) continue;
      const W = pane.w || 1, Hh = pane.h || 1;
      const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      if (pane.vc.width !== Math.round(W * dpr) || pane.vc.height !== Math.round(Hh * dpr)) {
        pane.vc.width = Math.round(W * dpr);
        pane.vc.height = Math.round(Hh * dpr);
      }
      const g = pane.vg;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, Hh);
      if (!v) continue;
      pane.vs.blink += dt;
      pane.vs.warnT = Math.max(0, pane.vs.warnT - dt);
      pane.vs.jolt = Math.max(0, (pane.vs.jolt || 0) - dt * 2);
      // Read-outs sit in the middle 2:1 of the picture; full-screen effects still cover every pixel.
      const ix = RH.hudInset(W, Hh);
      const ctx = { g, W: W - 2 * ix, FW: W, inset: ix, H: Hh, game, v, me, pane, view, cam: view.eyes[pane.id].camera, dt, s: pane.vs, scale: Math.min(1.25, Math.max(0.7, Math.min(W - 2 * ix, Hh) / 720)) };
      const fn = DRAW[v.kind];
      if (fn) { g.save(); g.translate(ix, 0); fn(ctx); g.restore(); }
      // Damage: the picture judders and the frame flashes red on hits.
      if (pane.vs.jolt > 0.02) {
        g.fillStyle = `rgba(255,40,20,${(pane.vs.jolt * 0.25).toFixed(3)})`;
        g.fillRect(0, 0, W, Hh);
      }
      // The infantry prompt line, used for the exit hint.
      if (pane.toastT <= 0) {
        const msg = `${pane.swapKey}  ${v.kind === 'jet' && !v.ground ? 'Eject' : v.kind === 'drone' ? 'Drop the controller' : 'Get out'}`;
        if (pane.prompt.textContent !== msg) pane.prompt.textContent = msg;
        pane.prompt.style.opacity = 0.55;
        pane.useHint = true;
      }
    }
  };

  // Plan: machines, missiles in the air and the strike ring.
  RH.Hud.layers.push(function (pane, game, me, g) {
    if (!game.vehicles || !game.vehicles.length) return;
    const P = this._vp || (this._vp = {}), Q = this._vq || (this._vq = {});
    for (const v of game.vehicles) {
      const own = v.side === (me.id & 1) || v.driver === me.id;
      // Your side's machines always; the enemy's only when they are moving or just fired.
      const seen = own || (v.driver >= 0 && (Math.abs(v.speed) > 60 || game.time - v.fired < 2)) || !v.alive;
      if (!seen) continue;
      this.mapXY(pane, v.x, v.y, P);
      if (!v.alive && !this.mapIn(P, 4)) continue;
      this.mapEdge(P, 7);
      g.save();
      g.translate(P.x, P.y);
      g.rotate(this.mapAngle(pane, v.yaw || 0));
      g.globalAlpha = v.alive ? 1 : 0.35;
      g.fillStyle = v.driver === me.id ? '#ffffff' : RH.TEAM[v.side] ? RH.TEAM[v.side].main : '#aaa';
      g.strokeStyle = '#0c0a09';
      g.lineWidth = 1.5;
      g.beginPath();
      if (v.kind === 'jet') { g.moveTo(8, 0); g.lineTo(-6, -7); g.lineTo(-3, 0); g.lineTo(-6, 7); g.closePath(); }
      else if (v.kind === 'drone') { g.arc(0, 0, 3.5, 0, TAU); }
      else if (v.kind === 'tel') { g.rect(-8, -3, 16, 6); }
      else if (v.kind === 'mgx') { g.arc(0, 0, 4.6, 0, TAU); g.moveTo(0, 0); g.lineTo(9.5 * Math.cos(v.tur || 0), 9.5 * Math.sin(v.tur || 0)); }
      else { g.rect(-6, -4, 12, 8); g.moveTo(0, 0); g.lineTo(9 * Math.cos(v.tur || 0), 9 * Math.sin(v.tur || 0)); }
      g.stroke(); g.fill();
      g.restore();
    }
    g.globalAlpha = 1;
    for (const o of game.ord || []) {
      if (o.type === 'icbm') {
        this.mapXY(pane, o.tx, o.ty, P);
        g.strokeStyle = RED; g.lineWidth = 2;
        g.beginPath(); g.arc(P.x, P.y, Math.max(4, this.mapLen(pane, RH.ORD.icbm.r || 660)), 0, TAU); g.stroke();
        this.mapXY(pane, o.x, o.y, P); this.mapEdge(P, 3);
        g.fillStyle = '#fff'; g.fillRect(P.x - 2, P.y - 2, 4, 4);
      } else if (o.type === 'aam' || o.type === 'bomb') {
        this.mapXY(pane, o.x, o.y, P);
        if (!this.mapIn(P, 2)) continue;
        g.fillStyle = '#ffd27a'; g.fillRect(P.x - 1.5, P.y - 1.5, 3, 3);
      }
    }
    const myV = me.veh >= 0 ? game.vehicles[me.veh] : null;
    if (myV && myV.kind === 'tel' && myV.mode) {
      this.mapXY(pane, myV.tx, myV.ty, P); this.mapXY(pane, myV.x, myV.y, Q);
      g.strokeStyle = GREEN; g.lineWidth = 1.5;
      g.beginPath(); g.arc(P.x, P.y, Math.max(4, this.mapLen(pane, RH.ORD.icbm.r)), 0, TAU); g.stroke();
      g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(Q.x, Q.y); g.lineTo(P.x, P.y); g.stroke();
      g.setLineDash([]);
    }
  });

  // ---- Helpers --------------------------------------------------------------------------------
  const V3 = (c) => (c.tmp3 || (c.tmp3 = new c.view.THREE.Vector3()));
  // Screen position of a sim point, or null when behind the camera.
  function project(c, x, y, z) {
    const M = RH.M, p = V3(c).set(x * M, z * M, y * M).project(c.cam);
    if (p.z > 1 || p.z < -1) return null;
    return { x: (p.x * 0.5 + 0.5) * c.FW - c.inset, y: (-p.y * 0.5 + 0.5) * c.H };
  }
  // Screen position of a direction from the camera (sim axes), or null.
  function projectDir(c, dx, dy, dz) {
    const p = V3(c).copy(c.cam.position);
    p.x += dx * 1000; p.y += dz * 1000; p.z += dy * 1000;
    p.project(c.cam);
    if (p.z > 1) return null;
    return { x: (p.x * 0.5 + 0.5) * c.FW - c.inset, y: (-p.y * 0.5 + 0.5) * c.H };
  }
  function font(c, px, weight) { c.g.font = `${weight || 700} ${Math.round(px * c.scale)}px ui-monospace, Menlo, Consolas, monospace`; }
  function label(c, s, x, y, color, align, px) {
    const g = c.g;
    font(c, px || 14);
    g.textAlign = align || 'left';
    g.textBaseline = 'middle';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,.55)';
    g.strokeText(s, x, y);
    g.fillStyle = color || WHITE;
    g.fillText(s, x, y);
  }
  function bar(c, x, y, w, h, k, color, back) {
    const g = c.g;
    g.fillStyle = back || 'rgba(0,0,0,.45)';
    g.fillRect(x, y, w, h);
    g.fillStyle = color;
    g.fillRect(x, y, w * RH.clamp(k, 0, 1), h);
    g.strokeStyle = 'rgba(0,0,0,.6)';
    g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
  function hullBar(c, x, y, w) {
    const v = c.v, k = v.hp / v.maxHp;
    label(c, 'HULL', x, y - 10, WHITE, 'left', 11);
    bar(c, x, y, w, 8, k, k > 0.5 ? '#9fe07a' : k > 0.25 ? AMBER : RED);
    label(c, Math.ceil(k * 100) + '%', x + w + 8, y + 4, k > 0.25 ? WHITE : RED, 'left', 12);
  }
  const compassName = (a) => ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  // Heading in degrees, north up (sim -y is north), clockwise.
  const heading = (a) => (((a * 180) / Math.PI + 90) % 360 + 360) % 360;

  // Whoever is the enemy of this player, and the machines they drive.
  function foes(c) {
    const out = [];
    for (const foe of c.game.players) {
      if (foe.id === c.me.id) continue;
      for (const v of c.game.vehicles) if (v.alive && v.driver === foe.id) out.push({ x: v.x, y: v.y, z: v.z + (v.kind === 'jet' ? 40 : v.kind === 'drone' ? 0 : v.kind === 'mgx' ? 60 : 90), vx: v.vx, vy: v.vy, vz: v.vz, veh: v });
      if (foe.alive && !(foe.veh >= 0 && c.game.shielded(foe))) out.push({ x: foe.x, y: foe.y, z: foe.z + 50, vx: foe.vx, vy: foe.vy, vz: foe.vz || 0, person: true });
    }
    return out;
  }

  // ---- Per machine ----------------------------------------------------------------------------
  const DRAW = {};

  // The Red Comet's Thunderclap: ten cells that fill as it recharges and empty as it burns, and under them what
  // it is waiting for. Below the stores on the right; on a touch screen, where the buttons sit there, under the compass.
  function boomGauge(c, b, right, wy, tapeY) {
    const { g, W, v, s, game } = c;
    const w = 112 * c.scale, h = 9 * c.scale, n = 10, gap = 2, cw = (w - gap * (n - 1)) / n;
    const x = c.pane.touch ? W / 2 - w / 2 : right - w, y = c.pane.touch ? tapeY + 38 + 16 * c.scale : wy + 84 * c.scale;
    const burning = v.boomT > 0, full = !burning && !(v.boomCd > 0);
    const k = burning ? v.boomT / b.t : full ? 1 : 1 - v.boomCd / b.cd;
    const block = full ? game.cometBlock(v) : '';
    // A short bright beat at the moment it comes back.
    if (full && s.boomFull === false) s.boomBeat = 0.7;
    s.boomFull = full;
    s.boomBeat = Math.max(0, (s.boomBeat || 0) - c.dt);
    const color = burning ? '#ff6a48' : full && !block ? GREEN : AMBER;
    g.save();
    g.lineWidth = 1;
    g.strokeStyle = g.fillStyle = color;
    // (A flash on top of the soft glow everything here has, see glowing.)
    if (s.boomBeat > 0) { g.shadowColor = color; g.shadowBlur = 22 * s.boomBeat; }
    for (let i = 0; i < n; i++) {
      const a = RH.clamp(k * n - i, 0, 1), px = x + i * (cw + gap);
      // Raked cells, like the slash on its fin.
      const sk = h * 0.45;
      g.beginPath(); g.moveTo(px + sk, y); g.lineTo(px + cw + sk * 0.4, y); g.lineTo(px + cw - sk * 0.6, y + h); g.lineTo(px, y + h); g.closePath();
      g.globalAlpha = 0.45; g.stroke();
      if (a > 0) { g.globalAlpha = (full ? 1 : 0.85) * a; g.fill(); }
    }
    g.globalAlpha = 1;
    font(c, 11);
    g.textBaseline = 'middle';
    g.textAlign = c.pane.touch ? 'center' : 'right';
    const tx = c.pane.touch ? W / 2 : right;
    g.fillText('THUNDERCLAP', tx, y - 9 * c.scale);
    g.fillText(burning ? (v.sonic ? 'SUPERSONIC' : 'IGNITION') : full ? (block || (c.pane.touch ? 'READY  ·  BOOM' : 'READY  ·  R')) : 'CHARGING ' + Math.ceil(v.boomCd) + 's', tx, y + h + 9 * c.scale);
    g.restore();
  }

  // The soft light round the lines and letters of the display: each is first drawn wider and faint. (As canvas shadows
  // it was a hundred separate blurs a frame, dear on the graphics cards that can least spare it.)
  function glowing(g, on) {
    if (!on) { delete g.stroke; delete g.strokeRect; delete g.fillText; return; }
    const pen = Object.getPrototypeOf(g), wide = (draw, w) => {
      const lw = g.lineWidth, a = g.globalAlpha;
      g.lineWidth = lw + w; g.globalAlpha = a * 0.2; draw();
      g.lineWidth = lw; g.globalAlpha = a;
    };
    g.stroke = () => { wide(() => pen.stroke.call(g), 4); pen.stroke.call(g); };
    g.strokeRect = (x, y, w, h) => { wide(() => pen.strokeRect.call(g, x, y, w, h), 4); pen.strokeRect.call(g, x, y, w, h); };
    g.fillText = (t, x, y) => {
      const st = g.strokeStyle;
      g.lineJoin = 'round'; g.strokeStyle = g.fillStyle; wide(() => pen.strokeText.call(g, t, x, y), 2.5); g.strokeStyle = st;
      pen.fillText.call(g, t, x, y);
    };
  }

  // Jet: a green head-up display.
  DRAW.jet = function (c) {
    const { g, W, H, v, game, s } = c;
    const k = RH.vehSpec(v);
    const cx = W / 2, cy = H / 2;
    const col = GREEN;
    g.save();
    glowing(g, true);
    g.strokeStyle = col;
    g.fillStyle = col;
    g.lineWidth = 1.6;
    const f = v.f || [1, 0, 0];
    const sp = Math.hypot(v.vx, v.vy, v.vz);

    // Mouse aim: a small circle in the middle; the nose follows it.
    g.beginPath(); g.arc(cx, cy, 6 * c.scale, 0, TAU); g.stroke();
    // Boresight: where the nose (and the cannon) actually points.
    const nose = projectDir(c, f[0], f[1], f[2]);
    if (nose) {
      const r = 14 * c.scale;
      g.beginPath();
      g.moveTo(nose.x - r * 1.6, nose.y); g.lineTo(nose.x - r * 0.6, nose.y); g.lineTo(nose.x - r * 0.3, nose.y + r * 0.4);
      g.lineTo(nose.x, nose.y); g.lineTo(nose.x + r * 0.3, nose.y + r * 0.4); g.lineTo(nose.x + r * 0.6, nose.y); g.lineTo(nose.x + r * 1.6, nose.y);
      g.stroke();
      // A thin line from aim to nose shows which way it is turning.
      g.globalAlpha = 0.35;
      g.setLineDash([4, 6]);
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(nose.x, nose.y); g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    }
    // Flight path marker: where the jet is really going.
    if (sp > 200) {
      const fpm = projectDir(c, v.vx / sp, v.vy / sp, v.vz / sp);
      if (fpm) {
        const r = 7 * c.scale;
        g.beginPath(); g.arc(fpm.x, fpm.y, r, 0, TAU);
        g.moveTo(fpm.x - r, fpm.y); g.lineTo(fpm.x - r * 2.3, fpm.y);
        g.moveTo(fpm.x + r, fpm.y); g.lineTo(fpm.x + r * 2.3, fpm.y);
        g.moveTo(fpm.x, fpm.y - r); g.lineTo(fpm.x, fpm.y - r * 1.9);
        g.stroke();
      }
    }

    // Pitch ladder: every 10 degrees along the jet's heading, drawn where those lines sit in the world.
    const hdg = Math.atan2(f[1], f[0]);
    const ladderClip = { x: cx - W * 0.22, y: cy - H * 0.32, w: W * 0.44, h: H * 0.64 };
    g.save();
    g.beginPath(); g.rect(ladderClip.x, ladderClip.y, ladderClip.w, ladderClip.h); g.clip();
    font(c, 11);
    for (let deg = -80; deg <= 80; deg += 10) {
      const q = deg * DEG;
      const dir = (a) => [Math.cos(a) * Math.cos(q), Math.sin(a) * Math.cos(q), Math.sin(q)];
      const a1 = projectDir(c, ...dir(hdg - 0.09)), a2 = projectDir(c, ...dir(hdg + 0.09));
      if (!a1 || !a2) continue;
      const mx = (a1.x + a2.x) / 2, my = (a1.y + a2.y) / 2;
      const ux = (a2.x - a1.x), uy = (a2.y - a1.y), L = Math.hypot(ux, uy) || 1;
      const nx = ux / L, ny = uy / L;
      const half = 70 * c.scale, gap = 22 * c.scale;
      g.lineWidth = deg === 0 ? 2 : 1.4;
      if (deg < 0) g.setLineDash([7, 5]);
      g.beginPath();
      const span = deg === 0 ? half * 2.2 : half;
      g.moveTo(mx - nx * span, my - ny * span); g.lineTo(mx - nx * gap, my - ny * gap);
      g.moveTo(mx + nx * gap, my + ny * gap); g.lineTo(mx + nx * span, my + ny * span);
      // Ticks toward the horizon.
      if (deg !== 0) {
        const t = (deg > 0 ? 1 : -1) * 7 * c.scale;
        g.moveTo(mx - nx * span, my - ny * span); g.lineTo(mx - nx * span - ny * t * -1, my - ny * span + nx * t * -1);
        g.moveTo(mx + nx * span, my + ny * span); g.lineTo(mx + nx * span - ny * t * -1, my + ny * span + nx * t * -1);
      }
      g.stroke();
      g.setLineDash([]);
      if (deg !== 0) {
        g.save();
        g.translate(mx + nx * (span + 16 * c.scale), my + ny * (span + 16 * c.scale));
        g.rotate(Math.atan2(ny, nx));
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(Math.abs(deg)), 0, 0);
        g.restore();
      }
    }
    g.restore();

    // Heading tape across the top.
    const hd = heading(hdg);
    const tapeY = Math.max(40, H * 0.08), tapeW = Math.min(360, W * 0.5);
    g.save();
    g.beginPath(); g.rect(cx - tapeW / 2, tapeY - 18, tapeW, 40); g.clip();
    font(c, 11);
    g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (let d = Math.floor((hd - 40) / 5) * 5; d <= hd + 40; d += 5) {
      const x = cx + (d - hd) * (tapeW / 80);
      g.beginPath(); g.moveTo(x, tapeY); g.lineTo(x, tapeY - (d % 10 === 0 ? 9 : 5)); g.stroke();
      if (d % 10 === 0) { const n = ((d % 360) + 360) % 360; g.fillText(n === 0 ? 'N' : n === 90 ? 'E' : n === 180 ? 'S' : n === 270 ? 'W' : String(n / 10).padStart(2, '0'), x, tapeY - 10); }
    }
    g.restore();
    g.beginPath(); g.moveTo(cx, tapeY + 2); g.lineTo(cx - 5, tapeY + 10); g.lineTo(cx + 5, tapeY + 10); g.closePath(); g.fill();
    label(c, String(Math.round(hd)).padStart(3, '0'), cx, tapeY + 22, col, 'center', 13);

    // Speed (knots) left, altitude (feet) right, in boxes with tapes.
    const bx = cx - Math.min(W * 0.3, 300), ax = cx + Math.min(W * 0.3, 300);
    const kts = Math.round(sp * KT), alt = Math.round(Math.max(0, v.z) * FT);
    const box = (x, y, txt, align) => {
      font(c, 16);
      const w = 70 * c.scale, h = 24 * c.scale;
      g.strokeRect(align === 'right' ? x - w : x, y - h / 2, w, h);
      g.textAlign = align === 'right' ? 'right' : 'left';
      g.textBaseline = 'middle';
      g.fillText(txt, align === 'right' ? x - 6 : x + 6, y + 1);
    };
    box(bx, cy, String(kts), 'left');
    box(ax, cy, String(alt), 'right');
    font(c, 11);
    g.textAlign = 'left'; g.fillText('KT', bx, cy - 22 * c.scale);
    g.textAlign = 'right'; g.fillText('FT', ax, cy - 22 * c.scale);
    // Vertical speed and mach.
    // (The Red Comet's own dial is set so that 1.00 is where its Thunderclap breaks.)
    const mach = sp / (k.boom ? k.boom.sonic : 340 * 40);
    g.textAlign = 'left';
    g.fillText('M ' + mach.toFixed(2), bx, cy + 26 * c.scale);
    g.fillText('G ' + (v.g || 1).toFixed(1), bx, cy + 42 * c.scale);
    g.textAlign = 'right';
    g.fillText('VS ' + Math.round(v.vz * FT * 60 / 100) * 100, ax, cy + 26 * c.scale);
    g.fillText('R ' + Math.round(Math.max(0, v.z) / 40) + 'm', ax, cy + 42 * c.scale);
    // Throttle with the afterburner gate.
    const tx = bx, ty = cy + 64 * c.scale, tw = 70 * c.scale;
    g.strokeRect(tx, ty, tw, 8);
    g.fillRect(tx, ty, tw * (v.throttle || 0), 8);
    if ((v.burner || 0) > 0.05) { g.fillStyle = AMBER; g.fillRect(tx + tw, ty, 14 * c.scale * v.burner, 8); g.fillStyle = col; }
    g.textAlign = 'left';
    g.fillText(v.burner > 0.3 ? 'AB' : 'THR ' + Math.round((v.throttle || 0) * 100), tx, ty + 20 * c.scale);
    if (v.gear > 0.5) g.fillText('GEAR', tx, ty + 36 * c.scale);

    // Weapons and stores, bottom right.
    const wx = ax, wy = cy + 64 * c.scale;
    g.textAlign = 'right';
    g.fillText('GUN ' + v.ammo, wx, wy + 4);
    g.fillText('AAM ' + v.missiles + '  BMB ' + v.bombs, wx, wy + 20 * c.scale);
    g.fillText('FLR ' + v.flares, wx, wy + 36 * c.scale);
    if (v.rearm > 0 || (v.ground && (v.missiles < k.missiles || v.bombs < k.bombs))) g.fillText('REARMING', wx, wy + 52 * c.scale);

    if (k.boom) boomGauge(c, k.boom, wx, wy, tapeY);

    // Targets: boxes round enemy machines and people, range in metres; lead pipper for the gun.
    const cannon = RH.ORD.cannon.speed;
    g.strokeStyle = g.fillStyle = col;
    for (const t of foes(c)) {
      const p = project(c, t.x, t.y, t.z);
      if (!p) continue;
      const d = Math.hypot(t.x - v.x, t.y - v.y, t.z - v.z);
      if (d > 14000) continue;
      const sz = Math.max(10, Math.min(30, 9000 / Math.max(1, d) * 4)) * c.scale;
      const locked = v.lock >= 0 && t.veh && t.veh.id === v.lock;
      g.strokeStyle = locked && v.lockT >= 1.1 ? RED : col;
      g.strokeRect(p.x - sz, p.y - sz, sz * 2, sz * 2);
      font(c, 11);
      g.fillStyle = g.strokeStyle;
      g.textAlign = 'center';
      g.fillText((d / 40 / 1000).toFixed(1) + 'km', p.x, p.y + sz + 10 * c.scale);
      // Gun lead: where to put the boresight so the rounds meet it.
      if (d < 4000) {
        const tt = d / cannon;
        const lp = project(c, t.x + (t.vx - v.vx) * tt, t.y + (t.vy - v.vy) * tt, t.z + ((t.vz || 0) - v.vz) * tt + 0.5 * 0 * tt * tt);
        if (lp) {
          g.beginPath(); g.arc(lp.x, lp.y, 10 * c.scale, 0, TAU); g.stroke();
          g.beginPath(); g.arc(lp.x, lp.y, 1.8, 0, TAU); g.fill();
        }
      }
      g.strokeStyle = col; g.fillStyle = col;
    }
    // Missile seeker: the circle closes to a diamond on the target as the lock builds.
    if (v.missiles > 0 && !v.ground) {
      const lk = RH.clamp((v.lockT || 0) / 1.1, 0, 1);
      if (v.lock >= 0) {
        const tv = v.lockKind === 'veh' ? game.vehicles[v.lock] : null;
        const tp = tv ? project(c, tv.x, tv.y, tv.z) : null;
        if (tp) {
          const r = (34 - 18 * lk) * c.scale;
          g.strokeStyle = lk >= 1 ? RED : AMBER;
          g.lineWidth = 2;
          g.beginPath(); g.moveTo(tp.x, tp.y - r); g.lineTo(tp.x + r, tp.y); g.lineTo(tp.x, tp.y + r); g.lineTo(tp.x - r, tp.y); g.closePath(); g.stroke();
          if (lk >= 1) label(c, 'LOCK', tp.x, tp.y - r - 12 * c.scale, RED, 'center', 13);
          g.lineWidth = 1.6;
          g.strokeStyle = col;
        }
      } else if (nose) {
        g.globalAlpha = 0.5;
        g.beginPath(); g.arc(nose.x, nose.y, 60 * c.scale, 0, TAU); g.stroke();
        g.globalAlpha = 1;
      }
    }
    // Bomb fall line: where a bomb let go now would land (CCIP).
    if (v.bombs > 0 && !v.ground && v.z > 200) {
      const B = RH.ORD.bomb, gr = B.grav || 392;
      let x = v.x, y = v.y, z = v.z, vx = v.vx, vy = v.vy, vz = v.vz;
      for (let i = 0; i < 400 && z > 0; i++) {
        const st = 0.03;
        vx *= 1 - st * 0.05; vy *= 1 - st * 0.05; vz -= gr * st;
        x += vx * st; y += vy * st; z += vz * st;
      }
      const p = project(c, x, y, 0);
      if (p) {
        const r = 8 * c.scale;
        g.beginPath(); g.moveTo(p.x - r, p.y); g.lineTo(p.x + r, p.y); g.moveTo(p.x, p.y - r); g.lineTo(p.x, p.y + r); g.stroke();
        g.beginPath(); g.arc(p.x, p.y, r * 1.6, 0, TAU); g.stroke();
        if (nose) {
          g.globalAlpha = 0.4;
          g.beginPath(); g.moveTo(nose.x, nose.y); g.lineTo(p.x, p.y); g.stroke();
          g.globalAlpha = 1;
        }
      }
    }
    g.restore();
    glowing(g, false);

    // Warnings: missile in the air at you, stall, ground, leaving the area.
    const flash = Math.floor(s.blink * 4) % 2 === 0;
    let incoming = false;
    for (const o of game.ord || []) if (o.type === 'aam' && o.target && o.target.kind === 'veh' && o.target.ref === v.id) incoming = true;
    const warn = [];
    if (incoming || s.warnT > 0) warn.push([c.pane.touch ? 'MISSILE  ·  FLARES' : 'MISSILE  ·  SHIFT FLARES', RED]);
    if ((v.stall || 0) > 0.05 && !v.ground) warn.push(['STALL', RED]);
    const tti = v.vz < -60 ? v.z / -v.vz : 99;
    if (!v.ground && tti < 3.5 && v.z < 1600) warn.push(['PULL UP', RED]);
    if ((v.out || 0) > 0.05) warn.push(['RETURN TO AREA', AMBER]);
    if (v.hp / v.maxHp < 0.25) warn.push([c.pane.touch ? 'DAMAGE  ·  USE TO EJECT' : 'DAMAGE  ·  E TO EJECT', AMBER]);
    if (v.ground && sp < 50 && (v.throttle || 0) < 0.1) warn.push([c.pane.touch ? 'PUSH THE STICK UP  ·  TAKE OFF ON THE RUNWAY' : 'W THROTTLE UP  ·  TAKE OFF ON THE RUNWAY', GREEN]);
    else if (v.ground && sp < k.rotate) warn.push([sp > 200 ? 'ROLLING · ' + kts + ' KT · ROTATE AT ' + Math.round(k.rotate * KT) : '', GREEN]);
    warn.forEach(([t, color], i) => {
      if (!t) return;
      if ((color === RED && !flash) && i === 0) return;
      label(c, t, cx, H * 0.7 + i * 22 * c.scale, color, 'center', 16);
    });
    // Damage readout.
    hullBar(c, 16, H - 34, Math.min(160, W * 0.2));
  };

  // Tank: third person shows where the gun points; the sight shows the gunner's reticle.
  DRAW.tank = function (c) {
    const { g, W, FW, inset, H, v, game, me } = c;
    const k = RH.VEH.tank;
    const cx = W / 2, cy = H / 2;
    const sight = me.input.ads;
    const dir = game.tankGunDir(v);
    const m = game.tankMuzzle(v, dir, v.weapon === 1);
    // Where the gun is laid now: a point a long way out along the barrel.
    const R = 3000;
    const gp = project(c, m[0] + dir[0] * R, m[1] + dir[1] * R, m[2] + dir[2] * R);
    const reloadK = v.weapon === 0 ? 1 - RH.clamp(v.cool / k.reload, 0, 1) : 1;
    const ready = v.weapon === 0 ? v.cool <= 0 : v.overheat <= 0;
    if (sight) {
      // Gunner's sight: dark round optic, ranging marks for the shell's drop.
      const r = Math.min(W, H) * 0.46;
      g.save();
      g.fillStyle = 'rgba(0,0,0,.92)';
      g.beginPath(); g.rect(-inset, 0, FW, H); g.arc(cx, cy, r, 0, TAU, true); g.fill('evenodd');
      const grd = g.createRadialGradient(cx, cy, r * 0.8, cx, cy, r);
      grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.7)');
      g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(20,20,20,.95)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx - 30, cy); g.moveTo(cx + 30, cy); g.lineTo(cx + r, cy); g.moveTo(cx, cy + 30); g.lineTo(cx, cy + r); g.stroke();
      // Chevron.
      const col = v.weapon === 0 ? (ready ? '#ff3a2a' : '#8a2a20') : '#ffbf3a';
      g.strokeStyle = col; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(cx - 14, cy + 12); g.lineTo(cx, cy); g.lineTo(cx + 14, cy + 12); g.stroke();
      // Stadia: drop below the line of sight at 200..1600 m for the shell.
      const reach = (H / 2) / Math.tan((c.cam.fov * DEG) / 2);
      const sp = RH.ORD.shell.speed, gr = RH.ORD.shell.grav || 392;
      font(c, 11);
      g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = 'middle';
      for (const meters of [200, 400, 800, 1200, 1600]) {
        const d = meters * 40, t = d / sp, drop = 0.5 * gr * t * t;
        const y = cy + (drop / d) * reach;
        if (y > cy + r - 10) break;
        g.beginPath(); g.moveTo(cx - 10, y); g.lineTo(cx + 10, y); g.stroke();
        g.fillText(String(meters / 100), cx + 14, y);
      }
      // Mil scale ticks left and right.
      g.strokeStyle = 'rgba(255,58,42,.55)'; g.lineWidth = 1;
      for (let i = 1; i <= 8; i++) {
        const x = (i * 5 / 1000) * reach;
        g.beginPath(); g.moveTo(cx - 30 - x, cy - 4); g.lineTo(cx - 30 - x, cy + 4); g.moveTo(cx + 30 + x, cy - 4); g.lineTo(cx + 30 + x, cy + 4); g.stroke();
      }
      // Gun not yet on the sight line (turret still slewing): a hollow circle where it is.
      if (gp && Math.hypot(gp.x - cx, gp.y - cy) > 6) {
        g.strokeStyle = 'rgba(255,191,58,.8)';
        g.beginPath(); g.arc(gp.x, gp.y, 9, 0, TAU); g.stroke();
      }
      // Laser range: distance to whatever is under the reticle.
      const p0 = game.tankMuzzle(v, dir, false);
      const look = RH.vehDirOf(me.input.aim, me.input.pitch || 0);
      const hit = game.raycast3(p0[0], p0[1], p0[2], p0[0] + look[0] * 12000, p0[1] + look[1] * 12000, p0[2] + look[2] * 12000);
      let rng = hit ? hit.t * 12000 : look[2] < -0.001 ? p0[2] / -look[2] : 0;
      const vh = game.vehicleRay ? game.vehicleRay(p0[0], p0[1], p0[2], p0[0] + look[0] * 12000, p0[1] + look[1] * 12000, p0[2] + look[2] * 12000, v.id, 0) : null;
      if (vh && (!rng || vh.t * 12000 < rng)) rng = vh.t * 12000;
      label(c, rng ? 'RNG ' + String(Math.round(rng / 40)).padStart(4, '0') + ' m' : 'RNG ----', cx + r * 0.45, cy + r * 0.55, col, 'left', 13);
      label(c, v.weapon === 0 ? (v.uni ? 'KONFETTI' : 'APFSDS') : v.uni ? 'SPRINKLES' : 'COAX MG', cx - r * 0.45, cy + r * 0.55, col, 'right', 13);
      label(c, '×' + (70 / Math.max(1, c.cam.fov)).toFixed(0), cx - r * 0.45, cy - r * 0.55, col, 'right', 12);
      g.restore();
    } else {
      // Over the turret: the camera's point, and a ring where the gun is laid.
      g.save();
      g.strokeStyle = WHITE; g.lineWidth = 1.6;
      g.shadowColor = '#000'; g.shadowBlur = 2;
      g.beginPath(); g.moveTo(cx - 10, cy); g.lineTo(cx - 4, cy); g.moveTo(cx + 4, cy); g.lineTo(cx + 10, cy); g.moveTo(cx, cy - 10); g.lineTo(cx, cy - 4); g.moveTo(cx, cy + 4); g.lineTo(cx, cy + 10); g.stroke();
      if (gp) {
        g.strokeStyle = ready ? (v.weapon === 0 ? '#ff4a30' : AMBER) : '#8a7a68';
        g.lineWidth = 2;
        g.beginPath(); g.arc(gp.x, gp.y, 14 * c.scale, 0, TAU); g.stroke();
        if (v.weapon === 0 && reloadK < 1) {
          g.strokeStyle = WHITE;
          g.beginPath(); g.arc(gp.x, gp.y, 18 * c.scale, -Math.PI / 2, -Math.PI / 2 + TAU * reloadK); g.stroke();
        }
      }
      g.restore();
    }
    // Bottom-right panel: weapon, reload, MG heat, smoke, speed.
    const px = W - 20, py = H - 120 * c.scale;
    label(c, v.weapon === 0 ? (v.uni ? '120 mm  KONFETTI' : '120 mm  APFSDS') : v.uni ? '7.62 mm  SPRINKLES' : '7.62 mm  COAX', px, py, v.weapon === 0 ? WHITE : AMBER, 'right', 16);
    if (v.weapon === 0) {
      bar(c, px - 160 * c.scale, py + 14, 160 * c.scale, 7, reloadK, reloadK >= 1 ? '#9fe07a' : AMBER);
      label(c, reloadK >= 1 ? 'READY' : 'LOADING ' + v.cool.toFixed(1) + 's', px, py + 32 * c.scale, reloadK >= 1 ? '#9fe07a' : AMBER, 'right', 12);
    } else {
      const heat = v.overheat > 0 ? 1 : (v.heat || 0) / k.mgHeat;
      bar(c, px - 160 * c.scale, py + 14, 160 * c.scale, 7, heat, v.overheat > 0 ? RED : heat > 0.7 ? AMBER : '#d8d0b8');
      label(c, v.overheat > 0 ? 'OVERHEAT ' + v.overheat.toFixed(1) + 's' : 'BARREL HEAT', px, py + 32 * c.scale, v.overheat > 0 ? RED : WHITE, 'right', 12);
    }
    label(c, (c.pane.touch ? 'Switch gun  ·  Smoke ' : 'Q switch  ·  Shift smoke ') + (v.smokeCd > 0 ? Math.ceil(v.smokeCd) + 's' : 'ready'), px, py + 50 * c.scale, '#bfb49c', 'right', 11);
    label(c, Math.round(Math.abs(v.speed) * KMH) + ' km/h', px, py + 70 * c.scale, WHITE, 'right', 14);
    // Hull and turret: a little plan of the tank, the turret turned on it, the camera's view cone.
    const ix = 70 * c.scale + 10, iy = H - 80 * c.scale;
    g.save();
    g.translate(ix, iy);
    const camYaw = me.input.aim;
    // North-up would confuse: draw it with the camera's view pointing up.
    g.rotate(-(camYaw) - Math.PI / 2);
    g.rotate(v.yaw);
    const hpK = v.hp / v.maxHp;
    g.fillStyle = hpK > 0.5 ? 'rgba(160,220,120,.75)' : hpK > 0.25 ? 'rgba(255,190,60,.8)' : 'rgba(255,60,40,.85)';
    g.strokeStyle = '#0c0a09'; g.lineWidth = 2;
    const L = 30 * c.scale, Wd = 16 * c.scale;
    g.fillRect(-L, -Wd, L * 2, Wd * 2); g.strokeRect(-L, -Wd, L * 2, Wd * 2);
    g.rotate(v.tur || 0);
    g.beginPath(); g.arc(0, 0, 10 * c.scale, 0, TAU); g.fill(); g.stroke();
    g.fillRect(0, -2.5, L * 1.4, 5); g.strokeRect(0, -2.5, L * 1.4, 5);
    g.restore();
    label(c, compassName(me.input.aim) + '  ' + String(Math.round(heading(me.input.aim))).padStart(3, '0'), ix, iy - 50 * c.scale, WHITE, 'center', 12);
    hullBar(c, 16, H - 20, Math.min(150, W * 0.18));
    if (game.time - (v.dmgT || -9) < 0.4) label(c, 'HIT', cx, cy - 60, RED, 'center', 18);
  };

  // Machine-Gun Extreme: the crosshair, and round it a gauge of the gun's heat. The band outside it is the heat that has crept
  // into the steel: the longer it is, the longer the gun stays shut when it overheats.
  DRAW.mgx = function (c) {
    const { g, W, H, v, game, me, s } = c, k = RH.VEH.mgx, cx = W / 2, cy = H / 2, z = c.scale, shut = v.overheat > 0, heat = RH.clamp(v.heat || 0, 0, 1), soak = RH.clamp(v.soak || 0, 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 16), hue = (t) => (t > 0.8 ? '#ff4a26' : t > 0.55 ? '#ffab35' : '#f3e6c4');
    g.save(); g.lineCap = 'butt';
    // The gauge: 26 cells from lower left to lower right, over the top of nothing you aim at.
    const N = 26, A0 = Math.PI * 0.94, A1 = Math.PI * 0.06, r = (me.input.ads ? 92 : 58) * z, st = (A1 - A0) / N, lit = heat * N;
    for (let i = 0; i < N; i++) {
      const a = A0 + st * (i + 0.14), b = A0 + st * (i + 0.86), on = i < Math.ceil(lit);
      g.lineWidth = 9 * z; g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(cx, cy, r, a, b, true); g.stroke();
      g.lineWidth = 6.5 * z; g.strokeStyle = shut ? (on ? `rgba(255,74,38,${(0.55 + 0.45 * pulse).toFixed(2)})` : 'rgba(255,120,90,.16)') : on ? hue((i + 1) / N) : 'rgba(255,255,255,.13)'; g.beginPath(); g.arc(cx, cy, r, a, b, true); g.stroke();
    }
    if (soak > 0.01) { g.lineWidth = 2.5 * z; g.strokeStyle = '#ff6a3a'; g.beginPath(); g.arc(cx, cy, r + 9 * z, A0, A0 + (A1 - A0) * soak, true); g.stroke(); }
    // The crosshair opens while it fires; shut, it is a cross in red.
    s.open = (s.open || 0) + ((game.time - v.fired < 0.12 ? 1 : 0) - (s.open || 0)) * Math.min(1, c.dt * 14);
    const o = (7 + 7 * s.open) * z, l = 9 * z, col = shut ? RED : WHITE;
    if (!me.input.ads || shut) for (const [w, q] of [[4, 'rgba(0,0,0,.6)'], [2, col]]) {
      g.lineWidth = w; g.strokeStyle = q; g.beginPath();
      if (shut) { g.moveTo(cx - 7 * z, cy - 7 * z); g.lineTo(cx + 7 * z, cy + 7 * z); g.moveTo(cx + 7 * z, cy - 7 * z); g.lineTo(cx - 7 * z, cy + 7 * z); }
      else { g.moveTo(cx - o - l, cy); g.lineTo(cx - o, cy); g.moveTo(cx + o, cy); g.lineTo(cx + o + l, cy); g.moveTo(cx, cy - o - l); g.lineTo(cx, cy - o); g.moveTo(cx, cy + o); g.lineTo(cx, cy + o + l); }
      g.stroke();
    }
    if (!shut && !me.input.ads) { g.fillStyle = WHITE; g.beginPath(); g.arc(cx, cy, 1.6, 0, TAU); g.fill(); }
    g.restore();
    if (shut) { label(c, v.overheat.toFixed(1), cx, cy + r + 24 * z, RED, 'center', 26); label(c, 'OVERHEATED', cx, cy + r + 46 * z, pulse > 0.4 ? RED : 'rgba(255,130,110,.8)', 'center', 13); }
    else if (heat > 0.8) label(c, 'HOT', cx, cy + r + 20 * z, pulse > 0.4 ? '#ff4a26' : AMBER, 'center', 15);
    // Read-outs, bottom right: what an overheat would cost now, height, speed.
    const px = W - 20, py = H - 104 * z, up = Math.max(0, v.z - (v.floorZ || 0)) / 40;
    label(c, RH.MGX_NAME ? RH.MGX_NAME[v.mk | 0].toUpperCase() : 'EXTREME', px, py, WHITE, 'right', 16);
    label(c, shut ? 'GUN SHUT ' + v.overheat.toFixed(1) + ' s' : 'OVERHEAT COSTS ' + (k.lock[0] + k.lock[1] * soak).toFixed(1) + ' s', px, py + 20 * z, shut ? RED : soak > 0.5 ? AMBER : '#d8d0b8', 'right', 12);
    label(c, 'ALT ' + up.toFixed(up < 10 ? 1 : 0) + ' m', px, py + 42 * z, WHITE, 'right', 14); label(c, Math.round(v.speed * KMH) + ' km/h', px, py + 62 * z, WHITE, 'right', 14);
    label(c, c.pane.touch ? 'Up  ·  Down' : 'Space up  ·  Shift down', px, py + 82 * z, '#bfb49c', 'right', 11);
    // The tub from above, view pointing up: hull and gun.
    const ix = 58 * z + 10, iy = H - 78 * z, hk = v.hp / v.maxHp, R = 17 * z;
    g.save(); g.translate(ix, iy); g.rotate(-me.input.aim - Math.PI / 2 + v.yaw); g.fillStyle = hk > 0.5 ? 'rgba(160,220,120,.75)' : hk > 0.25 ? 'rgba(255,190,60,.8)' : 'rgba(255,60,40,.85)'; g.strokeStyle = '#0c0a09'; g.lineWidth = 2;
    for (const q of [-1, 1]) { g.beginPath(); g.arc(-2 * z, q * 22 * z, 6 * z, 0, TAU); g.fill(); g.stroke(); }
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.arc(0, 0, R * 0.58, 0, TAU, true); g.fill(); g.stroke(); g.rotate(v.tur || 0); g.fillRect(R * 0.5, -2.5 * z, R * 1.3, 5 * z); g.strokeRect(R * 0.5, -2.5 * z, R * 1.3, 5 * z); g.restore();
    label(c, compassName(me.input.aim) + '  ' + String(Math.round(heading(me.input.aim))).padStart(3, '0'), ix, iy - 40 * z, WHITE, 'center', 12);
    hullBar(c, 16, H - 20, Math.min(150, W * 0.18));
    if (game.time - (v.dmgT || -9) < 0.4) label(c, 'HIT', cx, cy - 60, RED, 'center', 18);
  };

  // Drone: a grainy feed with telemetry round the edges.
  DRAW.drone = function (c) {
    const { g, W, FW, inset, H, v, game, me, s } = c;
    const k = RH.VEH.drone;
    const cx = W / 2, cy = H / 2;
    const sig = v.signal === undefined ? 1 : v.signal;
    g.save();
    // Feed grain and scan lines; worse as the signal fades.
    g.fillStyle = 'rgba(10,20,14,.10)';
    g.fillRect(-inset, 0, FW, H);
    const noise = 0.03 + (1 - sig) * 0.5;
    for (let i = 0; i < 160 * noise * 6; i++) {
      g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${(Math.random() * noise).toFixed(3)})` : `rgba(0,0,0,${(Math.random() * noise).toFixed(3)})`;
      g.fillRect(Math.random() * FW - inset, Math.random() * H, 1 + Math.random() * 3 * (1 - sig) * 20, 1 + Math.random() * 2);
    }
    if (sig < 0.6) {
      // Tearing: whole bands slip sideways.
      for (let i = 0; i < 3; i++) {
        const y = Math.random() * H, h = 4 + Math.random() * 20;
        g.fillStyle = `rgba(200,220,210,${((0.6 - sig) * 0.3).toFixed(3)})`;
        g.fillRect(-inset, y, FW, h);
      }
    }
    g.globalAlpha = 0.12;
    g.fillStyle = '#000';
    for (let y = 0; y < H; y += 3) g.fillRect(-inset, y, FW, 1);
    g.globalAlpha = 1;
    // Corner brackets.
    const col = 'rgba(230,240,232,.9)';
    g.strokeStyle = col; g.lineWidth = 2;
    const m = 30, L = 40;
    for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
      g.beginPath(); g.moveTo(x, y + sy * L); g.lineTo(x, y); g.lineTo(x + sx * L, y); g.stroke();
    }
    // Crosshair.
    g.beginPath(); g.moveTo(cx - 18, cy); g.lineTo(cx - 6, cy); g.moveTo(cx + 6, cy); g.lineTo(cx + 18, cy); g.moveTo(cx, cy - 18); g.lineTo(cx, cy - 6); g.moveTo(cx, cy + 6); g.lineTo(cx, cy + 18); g.stroke();
    g.beginPath(); g.arc(cx, cy, 1.5, 0, TAU); g.fill();
    // Grenade drop point.
    if (v.grenades > 0) {
      const gr = RH.ORD.grenade.grav || 392;
      const z0 = v.z - 16;
      const disc = v.vz * v.vz + 2 * gr * z0;
      const t = (v.vz + Math.sqrt(Math.max(0, disc))) / gr;
      const p = project(c, v.x + v.vx * t, v.y + v.vy * t, 0);
      if (p) {
        g.strokeStyle = AMBER; g.lineWidth = 1.5;
        g.beginPath(); g.arc(p.x, p.y, 12, 0, TAU); g.moveTo(p.x - 18, p.y); g.lineTo(p.x + 18, p.y); g.moveTo(p.x, p.y - 18); g.lineTo(p.x, p.y + 18); g.stroke();
      }
    }
    // Strike: a lock preview on whatever right click would dive into, then the dive itself.
    if (v.striking) {
      const p = project(c, v.sx, v.sy, v.sz);
      const d = Math.hypot(v.sx - v.x, v.sy - v.y, v.sz - v.z) / 40;
      const pulse = 0.5 + 0.5 * Math.sin(game.time * 22);
      // Red bleeding in at the edges, harder as it closes.
      const close = RH.clamp(1 - d / 120, 0, 1);
      const grd = g.createRadialGradient(cx, cy, Math.min(W, H) * 0.25, cx, cy, Math.max(W, H) * 0.7);
      grd.addColorStop(0, 'rgba(255,30,20,0)'); grd.addColorStop(1, `rgba(255,30,20,${(0.18 + 0.3 * close * pulse).toFixed(3)})`);
      g.fillStyle = grd; g.fillRect(-inset, 0, FW, H);
      if (p) {
        // A diamond that tightens round the target as the drone closes in.
        const r = 16 + 40 * (1 - close) + 6 * pulse;
        g.strokeStyle = RED; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r, p.y); g.closePath(); g.stroke();
        g.beginPath(); g.moveTo(p.x - r - 14, p.y); g.lineTo(p.x - r - 4, p.y); g.moveTo(p.x + r + 4, p.y); g.lineTo(p.x + r + 14, p.y); g.stroke();
        label(c, Math.round(d) + ' m', p.x, p.y + r + 16, RED, 'center', 14);
      }
      label(c, 'STRIKE', cx, cy - 110, pulse > 0.4 ? RED : 'rgba(255,120,100,.8)', 'center', 26);
      label(c, 'RMB abort', cx, cy - 84, 'rgba(230,240,232,.7)', 'center', 11);
    } else if (game.droneLock) {
      const t = game.droneLock(v, me);
      if (t) {
        const q = t.kind === 'p' ? game.players[t.id] : t.kind === 'v' ? game.vehicles[t.id] : null;
        const tx = q ? q.x : t.x, ty = q ? q.y : t.y, tz = q ? q.z + (t.kind === 'p' ? 40 : 60) : t.z;
        const p = project(c, tx, ty, tz);
        if (p) {
          const foe = t.kind !== 'pt', r = foe ? 22 : 10, L = foe ? 9 : 6;
          g.strokeStyle = foe ? RED : AMBER; g.lineWidth = 2;
          for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            g.beginPath(); g.moveTo(p.x + sx * r, p.y + sy * (r - L)); g.lineTo(p.x + sx * r, p.y + sy * r); g.lineTo(p.x + sx * (r - L), p.y + sy * r); g.stroke();
          }
          if (foe) label(c, 'RMB STRIKE', p.x, p.y + r + 14, RED, 'center', 11);
        }
      }
    }
    // Telemetry.
    const blinkOn = Math.floor(s.blink * 1.5) % 2 === 0;
    if (blinkOn) { g.fillStyle = RED; g.beginPath(); g.arc(m + 14, m + 56, 5, 0, TAU); g.fill(); }
    label(c, 'REC', m + 26, m + 56, col, 'left', 13);
    label(c, 'ALT ' + Math.round(v.z / 40) + ' m', m + 8, cy - 10, col, 'left', 14);
    label(c, 'SPD ' + Math.round(Math.hypot(v.vx, v.vy) * KMH) + ' km/h', m + 8, cy + 12, col, 'left', 14);
    const dist = Math.hypot(v.x - me.x, v.y - me.y) / 40;
    label(c, 'DIST ' + Math.round(dist) + ' m', m + 8, cy + 34, sig < 0.5 ? RED : col, 'left', 14);
    const bk = v.battery / k.battery;
    label(c, 'BATT ' + Math.round(bk * 100) + '%', W - m - 8, m + 56, bk < 0.25 ? RED : col, 'right', 14);
    bar(c, W - m - 108, m + 70, 100, 6, bk, bk < 0.25 ? RED : '#c8f0d0');
    // Signal bars.
    for (let i = 0; i < 5; i++) {
      g.fillStyle = sig > i / 5 + 0.05 ? col : 'rgba(255,255,255,.18)';
      g.fillRect(W - m - 108 + i * 10, m + 100 - i * 4, 7, 6 + i * 4);
    }
    label(c, sig < 0.3 ? 'SIGNAL LOST' : 'LINK', W - m - 50, m + 112, sig < 0.3 ? RED : col, 'left', 11);
    label(c, 'GUN ' + v.ammo + '   GREN ' + v.grenades, W - m - 8, H - m - 54, col, 'right', 14);
    label(c, c.pane.touch ? 'Strike target  ·  Grenade  ·  Dive  ·  Up  ·  Down' : 'RMB strike target  ·  Q drop  ·  R detonate  ·  Space up  ·  Shift down', cx, H - m - 12, 'rgba(230,240,232,.7)', 'center', 11);
    label(c, compassName(v.cam || 0) + ' ' + String(Math.round(heading(v.cam || 0))).padStart(3, '0'), cx, m + 12, col, 'center', 13);
    if (sig < 0.3 && blinkOn) label(c, 'RETURN TOWARD OPERATOR', cx, cy - 80, RED, 'center', 18);
    if (bk < 0.15 && blinkOn) label(c, 'LOW BATTERY', cx, cy + 80, RED, 'center', 18);
    g.restore();
  };

  // Launcher: driving status, then the strike map with range and bearing.
  DRAW.tel = function (c) {
    const { g, W, FW, inset, H, v, game, me, s } = c;
    const k = RH.VEH.tel;
    const cx = W / 2, cy = H / 2;
    const missile = (game.ord || []).find((o) => o.type === 'icbm' && o.id === v.missile);
    const state0 = v.erect >= 1 && v.loaded ? 'READY' : !v.loaded ? 'RELOAD ' + Math.ceil(v.reload || 0) + 's' : v.rig < 1 ? 'OUTRIGGERS ' + Math.round((v.rig || 0) * 100) + '%' : 'ERECTING ' + Math.round((v.erect || 0) * 100) + '%';
    const state = v.queued && state0 !== 'READY' ? 'LAUNCH QUEUED · ' + state0 : state0;
    const locked = v.lock >= 0 ? game.players[v.lock] : null;
    if (v.mode) {
      g.save();
      // Thermal-ish tint and a coordinate grid over the strike view.
      g.fillStyle = 'rgba(0,30,10,.18)';
      g.fillRect(-inset, 0, FW, H);
      g.strokeStyle = 'rgba(120,255,150,.18)'; g.lineWidth = 1;
      const step = 60 * c.scale;
      for (let x = (cx % step) - Math.ceil(inset / step) * step; x < W + inset; x += step) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = (cy % step); y < H; y += step) { g.beginPath(); g.moveTo(-inset, y); g.lineTo(W + inset, y); g.stroke(); }
      const p = project(c, v.tx, v.ty, 0);
      // Lock: corner brackets that close in on the locked fighter, pulsing.
      if (locked && locked.alive) {
        const lp = project(c, locked.x, locked.y, 40);
        if (lp) {
          const pulse = 0.5 + 0.5 * Math.sin((game.time || 0) * 10), b = 22 + 6 * pulse, e = 9;
          g.strokeStyle = RED; g.lineWidth = 2.5;
          g.beginPath();
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            g.moveTo(lp.x + sx * b, lp.y + sy * (b - e)); g.lineTo(lp.x + sx * b, lp.y + sy * b); g.lineTo(lp.x + sx * (b - e), lp.y + sy * b);
          }
          g.stroke();
          if (p && !missile) { g.setLineDash([4, 5]); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(lp.x, lp.y); g.stroke(); g.setLineDash([]); }
          label(c, 'LOCK', lp.x, lp.y - b - 8, RED, 'center', 12);
        }
      }
      if (p && !missile) {
        g.strokeStyle = locked ? RED : GREEN; g.lineWidth = 2;
        g.beginPath(); g.moveTo(p.x - 40, p.y); g.lineTo(p.x - 10, p.y); g.moveTo(p.x + 10, p.y); g.lineTo(p.x + 40, p.y); g.moveTo(p.x, p.y - 40); g.lineTo(p.x, p.y - 10); g.moveTo(p.x, p.y + 10); g.lineTo(p.x, p.y + 40); g.stroke();
      }
      const range = Math.hypot(v.tx - v.x, v.ty - v.y);
      const brg = Math.atan2(v.ty - v.y, v.tx - v.x);
      label(c, 'STRIKE', 30, 40, GREEN, 'left', 18);
      label(c, 'RNG ' + (range / 40 / 1000).toFixed(2) + ' km', 30, 66, GREEN, 'left', 14);
      label(c, 'BRG ' + String(Math.round(heading(brg))).padStart(3, '0') + ' ' + compassName(brg), 30, 86, GREEN, 'left', 14);
      label(c, 'MIN ' + (k.minR / 40 / 1000).toFixed(2) + ' · MAX ' + (k.maxR / 40 / 1000).toFixed(2) + ' km', 30, 106, 'rgba(125,255,154,.7)', 'left', 11);
      const flight = game.telFlight ? game.telFlight(range) : 4.2 + range / 2600;
      label(c, 'TOF ' + flight.toFixed(1) + ' s', 30, 126, GREEN, 'left', 14);
      // Who is in the ring right now.
      const r = RH.ORD.icbm.r;
      let foeIn = false;
      for (const q of game.players) if (q.id !== me.id && q.alive && Math.hypot(q.x - v.tx, q.y - v.ty) < r) foeIn = true;
      let machines = 0;
      for (const o of game.vehicles) if (o.alive && o.side !== (me.id & 1) && Math.hypot(o.x - v.tx, o.y - v.ty) < r) machines++;
      if (missile) {
        const left = Math.max(0, (missile.T || flight) - (missile.t || 0));
        label(c, 'IMPACT IN ' + left.toFixed(1) + ' s', cx, 60, RED, 'center', 22);
        label(c, (missile.phase === 'boost' ? 'BOOST' : missile.phase === 'terminal' ? 'TERMINAL' : 'MIDCOURSE') + (locked && missile.phase !== 'terminal' ? ' · TRACKING LOCK' : ''), cx, 88, AMBER, 'center', 14);
      } else {
        label(c, state, cx, H - 70, state === 'READY' ? GREEN : AMBER, 'center', 20);
        label(c, c.pane.touch ? (state === 'READY' ? 'Fire to launch  ·  drag or stick moves the reticle  ·  Set up to drive' : 'Fire now: it launches the moment it is up  ·  drag moves the reticle') : state === 'READY' ? 'Click to launch  ·  mouse or WASD moves the reticle  ·  right click to drive' : 'Click now: it launches the moment it is up  ·  mouse or WASD moves the reticle', cx, H - 44, 'rgba(125,255,154,.75)', 'center', 12);
        if (locked) label(c, 'LOCKED ON  ·  the missile tracks them until it dives', cx, 60, RED, 'center', 16);
        else if (foeIn || machines) label(c, (foeIn ? 'TARGET IN RING' : '') + (machines ? (foeIn ? ' · ' : '') + machines + ' VEHICLE' + (machines > 1 ? 'S' : '') : ''), cx, 60, RED, 'center', 16);
      }
      g.restore();
    } else {
      label(c, 'MISSILE LAUNCHER', W - 20, H - 120 * c.scale, WHITE, 'right', 16);
      label(c, v.loaded ? 'MISSILE ON RAIL' : 'RELOADING ' + Math.ceil(v.reload || 0) + 's', W - 20, H - 96 * c.scale, v.loaded ? '#9fe07a' : AMBER, 'right', 13);
      if (!v.loaded) bar(c, W - 20 - 160 * c.scale, H - 86 * c.scale, 160 * c.scale, 6, 1 - (v.reload || 0) / k.reload, AMBER);
      label(c, c.pane.touch ? 'Set up or Fire: stop and open targeting' : 'Click or right click: stop and open targeting', W - 20, H - 66 * c.scale, '#bfb49c', 'right', 11);
      label(c, Math.round(Math.abs(v.speed) * KMH) + ' km/h', W - 20, H - 44 * c.scale, WHITE, 'right', 14);
      if (missile) label(c, 'MISSILE IN FLIGHT', W / 2, 60, AMBER, 'center', 16);
    }
    hullBar(c, 16, H - 20, Math.min(150, W * 0.18));
  };

  RH.vehHud = DRAW;
})(globalThis.RH = globalThis.RH || {});
