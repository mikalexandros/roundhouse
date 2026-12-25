// What sits on top of each player's view: health, ammo, hits, the yard plan.
(function (RH) {
  'use strict';

  const el = (cls, parent, tag) => {
    const e = document.createElement(tag || 'div');
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  };
  const text = (node, value) => { if (node.textContent !== String(value)) node.textContent = value; };
  // A style or a custom property, written only when it is not what the node already has: most of the read-outs stand
  // still most frames, and every write makes the browser go over the styles again.
  const css = (node, key, value) => { const v = String(value); if (node.style[key] !== v) node.style[key] = v; };
  const vary = (node, key, value) => { if (node.style.getPropertyValue(key) !== value) node.style.setProperty(key, value); };

  // Styles for the combat read-outs (hit marks, kill feed, ammo warning, reload bar).
  // Kept here so the page's own sheet stays as it is; uses the page's fonts and colours.
  const CSS = `
.pane .mark { transform-origin: 0 0; }
.pane .mark i { transition: none; }
.pane .mark.ward i { background: #8d96a0; }
.pane .mark.head i { background: #fff; width: 17px; height: 3px; left: -8.5px; }
.pane .mark.head i:nth-child(1) { transform: rotate(45deg) translateX(-17px); }
.pane .mark.head i:nth-child(2) { transform: rotate(135deg) translateX(-17px); }
.pane .mark.head i:nth-child(3) { transform: rotate(225deg) translateX(-17px); }
.pane .mark.head i:nth-child(4) { transform: rotate(315deg) translateX(-17px); }
.pane .mark.kill i { background: #ff2a1c; width: 18px; height: 3.5px; left: -9px; top: -1.75px; box-shadow: 0 0 0 1px rgba(0,0,0,.65), 0 0 6px rgba(255,40,20,.55); }
.pane .mark.kill i:nth-child(1) { transform: rotate(45deg) translateX(-14px); }
.pane .mark.kill i:nth-child(2) { transform: rotate(135deg) translateX(-14px); }
.pane .mark.kill i:nth-child(3) { transform: rotate(225deg) translateX(-14px); }
.pane .mark.kill i:nth-child(4) { transform: rotate(315deg) translateX(-14px); }
.pane .cross i { transition: background-color .12s; }
.pane .cross.stray::before { content: ""; position: absolute; box-sizing: border-box; width: calc(var(--stray) * 2); height: calc(var(--stray) * 2); left: calc(var(--stray) * -1); top: calc(var(--stray) * -1); border: 1px solid rgba(246,240,218,.6); border-radius: 50%; }
.pane .cross.hot i { background: #fff; }
.pane .feed { zoom: var(--hs, 1); position: absolute; top: 232px; left: calc(12px + var(--ix, 0px)); display: flex; flex-direction: column; align-items: flex-start; gap: 3px; }
.pane.narrow .feed, .pane.short .feed { top: 166px; }
.pane .feed div { white-space: nowrap; background: var(--iron); border-left: 3px solid var(--team); padding: 5px 9px; font: 600 14px/1 var(--ui); letter-spacing: .05em; color: #d8d0c0; text-transform: uppercase; }
.pane .feed div.mine { background: rgba(40, 30, 22, .9); }
.pane .feed b { font: 800 16px/1 var(--display); }
.pane .feed b.t0 { color: var(--p1); }
.pane .feed b.t1 { color: var(--p2); }
.pane .feed b.t2 { color: var(--p3); }
.pane .feed b.t3 { color: var(--p4); }
.pane .feed em { font-style: normal; color: var(--dim); padding: 0 6px; }
.pane .feed em.hs { color: #ffcf2e; padding: 0 4px 0 0; }
.pane.narrow .feed div { font-size: 11px; padding: 2px 6px 3px; }
.pane.narrow .feed b { font-size: 12px; }
.pane .ammo .n { transition: color .15s; }
.pane .ammo.lowammo .n { color: #ff4a2e; }
.pane .ammo.empty .n { color: #ff2a1c; }
.pane .ammo .rl { display: block; height: 3px; margin-top: 5px; background: rgba(255,255,255,.08); opacity: 0; }
.pane .ammo .rl i { display: block; height: 100%; width: 0; background: var(--enamel); }
.pane .ammo.reloading .rl { opacity: 1; }
.pane .ammo.reloading .n { color: #8a8070; }
.pane .slots { zoom: var(--hs, 1); position: absolute; right: calc(12px + var(--ix, 0px)); bottom: 116px; display: flex; gap: 6px; pointer-events: none; }
.pane.narrow .slots { bottom: 98px; }
.pane .slots div { position: relative; min-width: 86px; padding: 4px 9px 5px 22px; background: var(--iron); border-bottom: 2px solid transparent; color: #8d8578; font: 700 14px/1 var(--ui); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; transform: translateY(0) scale(.94); transform-origin: 50% 100%; transition: transform .16s cubic-bezier(.3,1.6,.5,1), color .12s, border-color .12s, opacity .12s; opacity: .72; }
.pane .slots div b { position: absolute; left: 7px; top: 5px; font: 800 13px/1 var(--display); color: #6a6258; }
.pane .slots div i { display: block; height: 2px; margin-top: 5px; background: rgba(255,255,255,.08); }
.pane .slots div i u { display: block; height: 100%; background: currentColor; }
.pane .slots div.on { color: #f6f0da; border-color: var(--team); opacity: 1; transform: translateY(-4px) scale(1); }
.pane .slots div.on b { color: var(--team); }
.pane .slots div.vap { animation: slotvap 2.1s ease-in both; }
.pane .slots div.none { color: #cfd9e8; --rar: #cfe0f4; background: linear-gradient(90deg, rgba(226,236,250,.24), rgba(226,236,250,.08)); transition: background .4s; }
.pane .slots div.none i { opacity: 0; }
@keyframes slotvap { 0% { filter: none; } 35% { filter: blur(.6px) brightness(1.5); text-shadow: 0 0 6px #fff; } 70% { filter: blur(3px) brightness(2.2); text-shadow: 0 -5px 10px #fff, 6px -9px 14px #dfeaff; letter-spacing: .16em; opacity: .8; } 100% { filter: blur(8px) brightness(2.6); text-shadow: 0 -12px 16px #fff, -8px -16px 20px #dfeaff; letter-spacing: .28em; opacity: .15; } }
.pane .slots div.flash { animation: slotflash .35s ease-out; }
@keyframes slotflash { 0% { background-color: rgba(255,240,200,.5); } 100% { background-color: transparent; } }
.pane .chip { display: none; }
.pane .boost { zoom: var(--hs, 1); position: absolute; right: calc(12px + var(--ix, 0px)); bottom: 150px; padding: 4px 10px 5px 8px; background: var(--iron); border-bottom: 2px solid var(--rar, #b48cff); color: #eef2fa; font: 700 13px/1 var(--ui); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; pointer-events: none; opacity: 0; transform: translateY(6px); transition: opacity .15s, transform .2s cubic-bezier(.3,1.6,.5,1); }
.pane .boost b { color: var(--rar, #b48cff); margin-right: 6px; text-shadow: 0 0 6px var(--rar, #b48cff); }
.pane .boost.on { opacity: 1; transform: none; }
.pane.narrow .boost { bottom: 130px; }
.pane .storm { --rar: #b152ff; zoom: var(--hs, 1); position: absolute; right: calc(12px + var(--ix, 0px)); bottom: 212px; width: 176px; padding: 4px 8px 6px; background: var(--iron); border-bottom: 2px solid var(--rar); color: #f1e2ff; font: 700 13px/1 var(--ui); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; pointer-events: none; opacity: 0; transform: translateY(6px); transition: opacity .15s, transform .2s cubic-bezier(.3,1.6,.5,1); }
.pane .storm.on { opacity: 1; transform: none; }
.pane .storm b { display: inline-block; width: 9px; height: 14px; margin-right: 3px; vertical-align: -2px; background: #ffe46a; clip-path: polygon(62% 0, 8% 56%, 44% 56%, 28% 100%, 96% 38%, 56% 38%, 86% 0); transition: opacity .2s; }
.pane .storm b.spent { opacity: .22; }
.pane .storm span { margin-left: 4px; }
.pane .storm i { display: block; height: 4px; margin-top: 4px; background: rgba(255,255,255,.1); }
.pane .storm u { display: block; height: 100%; background: linear-gradient(90deg, var(--rar), #e6bcff); }
.pane .storm.ready u { box-shadow: 0 0 7px var(--rar); }
.pane.narrow .storm { bottom: 192px; }
.pane .tp { --rar: #b152ff; zoom: var(--hs, 1); position: absolute; right: calc(12px + var(--ix, 0px)); bottom: 254px; min-width: 176px; padding: 5px 8px 6px; background: var(--iron); border-bottom: 2px solid var(--rar); color: #dff6ff; font: 700 13px/1 var(--ui); letter-spacing: .06em; white-space: nowrap; pointer-events: none; opacity: 0; transform: translateY(6px); transition: opacity .15s, transform .2s cubic-bezier(.3,1.6,.5,1); }
.pane .tp.on { opacity: 1; transform: none; }
.pane .tp b { display: inline-block; width: 9px; height: 9px; margin-right: 4px; border-radius: 50%; background: #ff4a36; box-shadow: 0 0 5px #ff4a36; transition: opacity .2s; }
.pane .tp.set b { background: #4dff94; box-shadow: 0 0 5px #4dff94; }
.pane .tp b.spent { opacity: .2; box-shadow: none; }
.pane .tp span { margin-left: 4px; }
.pane.narrow .tp { bottom: 234px; }
.pane .slots div { box-shadow: inset 4px 0 0 var(--rar, transparent); }
.pane .slots div i u { background: var(--rar, currentColor); }
.pane .jet { zoom: var(--hs, 1); position: absolute; right: calc(12px + var(--ix, 0px)); bottom: 178px; width: 150px; padding: 4px 8px 6px; background: var(--iron); border-bottom: 2px solid #ff8a2a; color: #ffe6cc; font: 700 13px/1 var(--ui); letter-spacing: .06em; text-transform: uppercase; pointer-events: none; opacity: 0; transition: opacity .15s; }
.pane .jet.on { opacity: 1; }
.pane .jet b { color: #ff8a2a; margin-right: 6px; }
.pane .jet i { display: block; height: 4px; margin-top: 4px; background: #3a2a20; }
.pane .jet u { display: block; height: 100%; background: linear-gradient(90deg, #ff4a1a, #ffc23a); }
.pane .jet.burn u { box-shadow: 0 0 6px #ff8a2a; }
.pane.narrow .jet { bottom: 158px; }
.pane .air { position: absolute; left: 50%; bottom: calc(24% + 46px); width: 190px; padding: 5px 9px 7px; background: var(--iron); border-bottom: 2px solid #9fc4b8; color: #d5e4de; font: 700 13px/1 var(--ui); letter-spacing: .06em; text-transform: uppercase; pointer-events: none; opacity: 0; transform: translate(-50%, 6px); transition: opacity .2s, transform .25s, border-color .2s; }
.pane .air.on { opacity: 1; transform: translate(-50%, 0); }
.pane .air b { float: right; font: 800 15px/.9 var(--display); }
.pane .air i { display: flex; gap: 2px; height: 5px; margin-top: 5px; }
.pane .air u { flex: 1 1 0; height: 100%; background: linear-gradient(90deg, #9fc4b8 var(--f, 100%), rgba(255,255,255,.1) 0); }
.pane .air.low { border-color: #e2513a; color: #ffd9cf; }
.pane .air.low b { color: #ff6a4e; }
.pane .air.low u { background: linear-gradient(90deg, #e2513a var(--f, 100%), rgba(255,255,255,.1) 0); }
.pane .cold { position: absolute; inset: 0; pointer-events: none; opacity: 0; background: radial-gradient(ellipse at 50% 48%, transparent 28%, rgba(8,26,32,.62) 72%, rgba(3,10,14,.95) 100%); }
`;
  let styled = false;
  function addStyle() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    const s = document.createElement('style');
    s.id = 'hud-combat';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // How much each shot opens the crosshair, in pixels.
  const KICK_PX = { pistol: 5, smg: 2.6, ar: 4, revolver: 11, burst: 3.4, crossbow: 5, mini: 1.4, shotgun: 12, rifle: 10, launcher: 12, drek: 11, ray: 9, knol: 14, stay: 6, bottle: 2, boogie: 2, yeet: 10, bone: 8, meeuw: 7, groen: 7 };

  // ---------- the minimap ----------
  // A square window on the map that turns with you: what is ahead is up, and you sit a little below the middle so
  // more of the way ahead shows. The map itself is drawn once per arena into one picture at exactly the scale the
  // window shows it (crisp, and a frame costs a single drawImage); the fog, the sensing ring and your view cone
  // never move in the window, so they are one more picture made once. Only the live marks are drawn each frame.
  // Other fighters show inside the sensing ring; beyond it only while their shots or a jetpack give them away.
  const MM = 208;                                     // the window, CSS pixels (narrow panes scale it down)
  const MM_DPR = Math.min(2, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
  const MM_PX = Math.round(MM * MM_DPR);
  const MM_CY = MM * 0.6;                             // where you sit, from the top
  // How much map the window spans (sim units across), per map: big maps show more.
  const MM_SPAN = { roundhouse: 1180, beach: 1120, base: 3600, cinema: 1250, plumb: 1300, nimbus: 1300 };
  const spanOf = (arena) => MM_SPAN[arena.theme] || Math.max(900, Math.min(arena.w, arena.h) * 0.75);
  // The sensing ring, as a share of the span.
  const MM_SENSE = 0.4;
  const INK = '#0c0a09';
  const GROUND = { roundhouse: '#1d1a17', beach: '#3b3327', base: '#1e211a', cinema: '#1c1818', plumb: '#1b1a21', nimbus: '#232a3c' };
  const FLOOR = { brickfloor: '#2b2521', concrete: '#292825', asphalt: '#222325', house: '#31291f', veranda: '#3a2f22', deck: '#3a2f22',
    carpet: '#3a2024', stagewood: '#3b2d20', terrazzo: '#302d29', lino: '#27282a', boards: '#33291f', tile: '#2b302f' };

  // up: the underside of Plumb's slab as a floor, for whoever stands on it.
  function mmBase(arena, up) {
    const span = spanOf(arena), u = MM_PX / span;      // picture pixels per sim unit
    const pad = 40;                                    // a little ground past the boundary
    const W = Math.ceil((arena.w + pad * 2) * u), Hh = Math.ceil((arena.h + pad * 2) * u);
    const c = RH.art.canvas(W, Hh), g = c.getContext('2d');
    const px = 1 / u;                                  // one picture pixel, in sim units
    g.fillStyle = '#0d0c0b'; g.fillRect(0, 0, W, Hh);
    g.scale(u, u);
    g.translate(arena.w / 2 + pad, arena.h / 2 + pad);
    const hw = arena.w / 2, hh = arena.h / 2;
    g.fillStyle = GROUND[arena.theme] || GROUND.roundhouse;
    const P = arena.plumb, plate = (s, d) => {
      const x = s.x - (d || 0), y = s.y - (d || 0), c = s.cut - (d || 0) * 0.586;
      g.beginPath();
      [[x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c], [-x + c, -y], [x - c, -y]].forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
      g.closePath();
    };
    if (P) {
      // Two plates with nothing round them: only the one underfoot, its hole, its orbits and the edge of the other.
      g.fillStyle = '#07060a'; g.fillRect(-hw - pad, -hh - pad, arena.w + pad * 2, arena.h + pad * 2);
      plate(up ? P.up : P.low); g.fillStyle = GROUND.plumb; g.fill();
      g.strokeStyle = up ? '#b83a6c' : '#3fa9b4'; g.lineWidth = 2.5 * px; g.stroke();
      if (!up) { plate(P.up); g.strokeStyle = 'rgba(200,80,130,.55)'; g.lineWidth = 1.5 * px; g.setLineDash([5 * px, 4 * px]); g.stroke(); g.setLineDash([]); }
      g.strokeStyle = 'rgba(220,210,235,.12)'; g.lineWidth = px;
      for (const r of [202, 364]) { g.beginPath(); g.arc(0, 0, r, 0, RH.TAU); g.stroke(); }
      g.fillStyle = '#07060a'; g.beginPath(); g.arc(0, 0, P.well, 0, RH.TAU); g.fill();
      for (const o of P.columns) { g.beginPath(); g.arc(o.x, o.y, o.r, 0, RH.TAU); g.fillStyle = up ? 'rgba(70,190,205,.28)' : 'rgba(200,60,115,.28)'; g.fill(); g.strokeStyle = up ? '#46becd' : '#c83c73'; g.lineWidth = 1.5 * px; g.stroke(); }
    } else g.fillRect(-hw, -hh, arena.w, arena.h);
    if (arena.theme === 'beach') {
      const shore = (arena.layout.beach && arena.layout.beach.shore) || hh - 150;
      g.fillStyle = '#1c3740'; g.fillRect(-hw, shore, arena.w, hh - shore);
      g.fillStyle = '#4b6e72'; g.fillRect(-hw, shore - 3 * px, arena.w, 3 * px);
      g.fillStyle = 'rgba(28,55,64,.5)'; g.fillRect(-hw, shore - 40, arena.w, 37);
    }
    // A faint grid, so movement reads even on open ground.
    const step = arena.theme === 'base' ? 500 : 150;
    g.strokeStyle = 'rgba(255,240,210,.045)'; g.lineWidth = px;
    g.beginPath();
    if (!P) for (let x = Math.ceil(-hw / step) * step; x <= hw; x += step) { g.moveTo(x, -hh); g.lineTo(x, hh); }
    if (!P) for (let y = Math.ceil(-hh / step) * step; y <= hh; y += step) { g.moveTo(-hw, y); g.lineTo(hw, y); }
    g.stroke();
    const run = arena.layout.base && arena.layout.base.runway;
    RH.eachCopy(arena.layout, arena.layout.floors, (f) => {
      g.save(); g.translate(f.x, f.y); g.rotate(((f.a || 0) * Math.PI) / 180);
      g.fillStyle = FLOOR[f.kind] || 'rgba(230,220,192,.07)';
      g.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
      if (f.lines === 'road') {
        // A dashed centre line along the long side.
        g.strokeStyle = 'rgba(230,214,170,.22)'; g.lineWidth = 2 * px; g.setLineDash([24 * px, 18 * px]);
        g.beginPath();
        if (f.w >= f.h) { g.moveTo(-f.w / 2, 0); g.lineTo(f.w / 2, 0); } else { g.moveTo(0, -f.h / 2); g.lineTo(0, f.h / 2); }
        g.stroke(); g.setLineDash([]);
      }
      g.restore();
    });
    if (run) {
      const x0 = Math.min(run.x1, run.x2), len = Math.abs(run.x2 - run.x1);
      g.fillStyle = '#1f2022'; g.fillRect(x0, run.y - run.w / 2, len, run.w);
      g.strokeStyle = 'rgba(240,236,220,.35)'; g.lineWidth = 2 * px; g.setLineDash([60, 50]);
      g.beginPath(); g.moveTo(x0 + 120, run.y); g.lineTo(x0 + len - 120, run.y); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(240,236,220,.3)';
      for (const ex of [x0 + 30, x0 + len - 70]) for (let i = -3; i <= 3; i++) if (i) g.fillRect(ex, run.y + i * run.w / 8 - 10, 40, 20);
    }
    // Rails: two thin lines.
    if (arena.tracks && arena.tracks.length) {
      g.strokeStyle = '#5d5247'; g.lineWidth = Math.max(px, 4);
      for (const t of arena.tracks) {
        const dx = t.x2 - t.x1, dy = t.y2 - t.y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l * 9, ny = dx / l * 9;
        g.beginPath();
        g.moveTo(t.x1 + nx, t.y1 + ny); g.lineTo(t.x2 + nx, t.y2 + ny);
        g.moveTo(t.x1 - nx, t.y1 - ny); g.lineTo(t.x2 - nx, t.y2 - ny);
        g.stroke();
      }
    }
    const shape = (o, grow) => {
      g.beginPath();
      if (o.circle) g.arc(o.x, o.y, Math.max(o.r, 2.5 * px) + grow, 0, RH.TAU);
      else o.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.closePath();
    };
    let solids = arena.statics.filter((o) => !o.bound && o.kind !== 'post' && o.kind !== 'statue');
    // Each plate knows its own walls, measured from its own floor.
    if (P) solids = up ? solids.filter((o) => o.height >= P.ceil).map((o) => Object.assign({}, o, { base: P.ceil - o.height, height: P.ceil - (o.base || 0) })) : solids.filter((o) => !(o.base > 200));
    // Floors to stand on (raked rows, stairs, the stage) are floor, a touch lighter the higher they stand.
    for (const o of solids) if (o.walk && !(o.base > 0) && o.kind !== 'ledge') {
      shape(o, 0);
      g.fillStyle = `rgba(255,236,210,${(0.02 + Math.min(1, o.height / 170) * 0.1).toFixed(3)})`; g.fill();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = px; g.stroke();
    }
    const over = solids.filter((o) => o.base >= RH.BODY), standing = solids.filter((o) => !(o.base >= RH.BODY) && !(o.walk && o.kind !== 'ledge'));
    // Overhead (roofs, lintels, the pier deck): a dashed outline, you walk under them.
    g.strokeStyle = 'rgba(214,200,170,.3)'; g.lineWidth = px; g.setLineDash([4 * px, 3 * px]);
    for (const o of over) { shape(o, 0); g.stroke(); }
    g.setLineDash([]);
    // Standing things cast a short shadow down-right, then their top in a shade by height, with a lit edge.
    g.fillStyle = 'rgba(0,0,0,.45)';
    const sh = 2.5 * px;
    g.save(); g.translate(sh, sh);
    for (const o of standing) if (o.height > 40) { shape(o, 0); g.fill(); }
    g.restore();
    const tone = P ? (o) => (o.height >= 200 ? '#9a94a6' : o.height >= 110 ? '#837d90' : o.height >= 60 ? '#645f70' : '#494553') : (o) => (o.height >= 200 ? '#a39a89' : o.height >= 110 ? '#8c8475' : o.height >= 60 ? '#6c665b' : '#4f4a42');
    for (const o of standing) {
      shape(o, 0);
      g.fillStyle = tone(o); g.fill();
      g.strokeStyle = o.height >= 110 ? 'rgba(255,246,226,.35)' : 'rgba(255,246,226,.14)'; g.lineWidth = px; g.stroke();
    }
    for (const o of arena.crates || []) { shape(o, 0); g.fillStyle = '#8a683c'; g.fill(); g.strokeStyle = 'rgba(20,14,8,.8)'; g.lineWidth = px; g.stroke(); }
    for (const o of arena.barrels || []) { shape(o, 0); g.fillStyle = '#7d3f2a'; g.fill(); }
    if (arena.turntable) {
      g.fillStyle = '#070606';
      g.beginPath(); g.arc(0, 0, arena.turntable.radius, 0, RH.TAU); g.fill();
      g.strokeStyle = '#c9971f'; g.lineWidth = Math.max(2 * px, 7); g.stroke();
    }
    // Cloudhouse: the springs, and the ring over the middle.
    if (arena.sky && arena.theme === 'nimbus') {
      g.strokeStyle = '#f0c052'; g.lineWidth = 2 * px;
      for (const w of arena.sky.wells) { g.beginPath(); g.arc(w.x, w.y, w.r, 0, RH.TAU); g.fillStyle = 'rgba(240,192,82,.35)'; g.fill(); g.stroke(); }
      g.strokeStyle = 'rgba(240,192,82,.4)'; g.beginPath(); g.arc(0, 0, arena.sky.ring.r, 0, RH.TAU); g.stroke();
    }
    // The yard's edge.
    g.strokeStyle = 'rgba(201,151,31,.55)'; g.lineWidth = 2 * px;
    if (!P) g.strokeRect(-hw, -hh, arena.w, arena.h);
    return { c, u, x0: -hw - pad, y0: -hh - pad, w: W / u, h: Hh / u, span, sense: span * MM_SENSE };
  }
  const mmBaseCache = new WeakMap(), mmUpCache = new WeakMap();
  const mmBaseFor = (arena, up) => { const c = up ? mmUpCache : mmBaseCache; return c.get(arena) || (c.set(arena, mmBase(arena, up)), c.get(arena)); };

  // What never moves in the window: fog past the sensing ring, the ring, your view cone, a thin frame.
  let mmTop = null, mmTopR = 0, mmFont = '';
  function mmOverlay(ringPx) {
    if (mmTop && mmTopR === ringPx) return mmTop;
    const c = RH.art.canvas(MM_PX, MM_PX), g = c.getContext('2d');
    g.scale(MM_DPR, MM_DPR);
    const cx = MM / 2, cy = MM_CY;
    // View cone (about the camera's sideways reach), fading out.
    const cone = g.createRadialGradient(cx, cy, 0, cx, cy, ringPx * 1.15);
    cone.addColorStop(0, 'rgba(255,226,160,.16)'); cone.addColorStop(1, 'rgba(255,226,160,0)');
    g.fillStyle = cone;
    g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, ringPx * 1.15, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62); g.closePath(); g.fill();
    // Fog outside the ring (even-odd: the square minus the disc).
    g.fillStyle = 'rgba(8,7,6,.42)';
    g.beginPath(); g.rect(0, 0, MM, MM); g.arc(cx, cy, ringPx, 0, RH.TAU, true); g.fill();
    g.strokeStyle = 'rgba(255,214,140,.28)'; g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, ringPx, 0, RH.TAU); g.stroke();
    // Ticks on the ring every 45 degrees.
    g.strokeStyle = 'rgba(255,214,140,.4)';
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c0 = Math.cos(a), s0 = Math.sin(a); g.moveTo(cx + c0 * (ringPx - 4), cy + s0 * (ringPx - 4)); g.lineTo(cx + c0 * ringPx, cy + s0 * ringPx); }
    g.stroke();
    // Inner frame.
    g.strokeStyle = 'rgba(255,240,214,.14)'; g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, MM - 1, MM - 1);
    mmTop = c; mmTopR = ringPx;
    return c;
  }

  class Hud {
    constructor(root, arena) {
      this.root = root;
      this.arena = arena;
      this.mm = mmBaseFor(arena);
      this.mmUp = arena.plumb ? mmBaseFor(arena, true) : null;
      this.panes = [];
      addStyle();
    }

    // New map: only the plan depends on it.
    setArena(arena) {
      if (arena === this.arena) return;
      this.arena = arena;
      this.mm = mmBaseFor(arena);
      this.mmUp = arena.plumb ? mmBaseFor(arena, true) : null;
    }

    // list: [{id, name, swapKey, switchKey, switchNote, touch}]
    setup(list) {
      this.root.textContent = '';
      this.panes = list.map((info) => {
        // p0..p3 pick the player's colour.
        const node = el('pane p' + info.id, this.root);
        const scope = el('scope', node);
        el('', scope, 'i');
        const vig = el('vig', node);
        // Out of breath under water: the dark comes in from the edges.
        const cold = el('cold', node);
        // Fles-Beng: the whole view goes white, then fades back.
        const blind = el('', node);
        blind.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle at 50% 50%, #ffffff 0%, #fffdf4 55%, #f4efe0 100%);opacity:0;pointer-events:none;z-index:5';
        // Stay Connected: a dizzy tint for the split second you are stunned.
        const stun = el('', node);
        stun.style.cssText = 'position:absolute;inset:0;box-shadow:inset 0 0 120px 30px rgba(255,214,40,.55);opacity:0;pointer-events:none;z-index:4';
        // Booget bomb: coloured light washes round the edges on the beat, and the word bounces.
        const disco = el('', node);
        disco.style.cssText = 'position:absolute;inset:0;opacity:0;pointer-events:none;z-index:4;mix-blend-mode:screen';
        const danceTag = el('', node);
        danceTag.style.cssText = "position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);font:900 46px/1 'Arial Black',Impact,sans-serif;letter-spacing:.08em;color:#fff;opacity:0;pointer-events:none;z-index:6;text-shadow:0 0 12px #ff2bd6,0 0 26px #29f0ff,3px 3px 0 #000";
        danceTag.textContent = 'DANCE!';
        // Skeleton Gun: a green x-ray wash with scan lines, and a rattling caption.
        const xray = el('', node);
        xray.style.cssText = 'position:absolute;inset:0;opacity:0;pointer-events:none;z-index:4;mix-blend-mode:screen';
        const boneTag = el('', node);
        boneTag.style.cssText = "position:absolute;left:50%;top:26%;transform:translate(-50%,-50%);font:900 42px/1 'Arial Black',Impact,sans-serif;letter-spacing:.12em;color:#d8ffc8;opacity:0;pointer-events:none;z-index:6;text-align:center;text-shadow:0 0 10px #3cff5a,0 0 26px #1a8a2a,3px 3px 0 #000";
        const cross = el('cross', node);
        for (let i = 0; i < 4; i++) el('', cross, 'i');
        el('', cross, 'b');
        const mark = el('mark', node);
        for (let i = 0; i < 4; i++) el('', mark, 'i');
        const arcs = el('arcs', node);
        const nums = el('nums', node);
        const map = el('map', node, 'canvas');
        map.width = MM_PX;
        map.height = MM_PX;
        const banner = el('banner', node);
        const bannerTop = el('', banner, 'b'), bannerSub = el('', banner, 'span');
        const prompt = el('prompt', node);
        const hp = el('hp', node);
        const who = el('who', hp, 'span');
        who.textContent = info.name;
        const hpn = el('n', hp, 'b');
        const bar = el('', el('track', hp), 'i');
        const dash = el('', el('track thin', hp), 'i');
        const ammo = el('ammo', node);
        const count = el('n', ammo, 'b');
        const gun = el('', ammo, 'span');
        const reserve = el('', ammo, 'em');
        const reloadBar = el('', el('rl', ammo, 'span'), 'i');
        const chip = el('chip', node);
        const feed = el('feed', node);
        // The two weapon slots: what each holds, which is in hand, how full it is.
        const slots = el('slots', node);
        // Spring Boots: shows while the one air jump is still to spend.
        const boost = el('boost', node);
        el('', boost, 'b').textContent = '⇈';
        el('', boost, 'span').textContent = 'Spring Boots · air jump';
        // Lightning cloud: the strikes left and the wait until the next.
        const storm = el('storm', node), stormBolts = [0, 1].map(() => el('', storm, 'b'));
        const stormTxt = el('', storm, 'span');
        const stormFill = el('', el('', storm, 'i'), 'u');
        // /tp: the trips left, red until it is put down, and how far off it is (src/tpview.js fills it in).
        const tpBox = el('tp', node), tpPips = [0, 1, 2].map(() => el('', tpBox, 'b')), tpEl = { box: tpBox, pips: tpPips, txt: el('', tpBox, 'span'), was: '' };
        for (const [n, it] of [[boost, 'boots'], [storm, 'storm'], [tpBox, 'tp']]) n.style.setProperty('--rar', RH.rarityOf(it).main);
        // Jetpack: the fuel left, burning while Space is held in the air.
        const jet = el('jet', node);
        el('', jet, 'b').textContent = '▲';
        const jetTxt = el('', jet, 'span');
        const jetFill = el('', el('', jet, 'i'), 'u');
        // Breath, a mark per second, while under water or getting it back.
        const air = el('air', node), airTxt = el('', air, 'b');
        el('', air, 'span').textContent = 'Air';
        const airRow = el('', air, 'i'), airMarks = [];
        for (let i = 0; i < Math.round(RH.tide ? RH.tide.AIR : 9); i++) airMarks.push(el('', airRow, 'u'));
        const slotEls = [0, 1].map((i) => {
          const d = el('', slots);
          el('', d, 'b').textContent = String(i + 1);
          const name = el('', d, 'span');
          const fill = el('', el('', d, 'i'), 'u');
          return { d, name, fill, key: '' };
        });
        return {
          id: info.id, name: info.name, swapKey: info.swapKey, switchKey: info.switchKey, stormKey: info.stormKey || 'G', tpKey: info.tpKey || 'T', tpEl, switchNote: info.switchNote, touch: !!info.touch, useHint: false, cold, air, airTxt, airMarks, airWas: [], swimTip: 0, swimTold: false, scope, reserve, chip, node, vig, blind, stun, disco, danceTag, xray, boneTag, cross, mark, arcs: [], arcRoot: arcs, nums, numbers: [], map, g: map.getContext('2d'), banner, bannerTop, bannerSub, prompt, hpn, bar, dash, count, gun, hurt: 0, markT: 0, bannerT: 0, toast: '', toastT: 0,
          ammo, reloadBar, feed, slotEls, boost, storm, stormBolts, stormTxt, stormFill, jet, jetTxt, jetFill, lastSwitch: -9, lines: [], markDur: 0.2, markKind: '', gap: 8, kick: 0, hot: 0, state: {},
        };
      });
    }

    // Touch screens name the on-screen buttons instead of keys.
    setTouch(on) {
      for (const p of this.panes || []) {
        p.touch = !!on;
        p.swapKey = on ? 'USE' : 'E';
        p.switchNote = on ? 'tap SWITCH to change gun' : '';
      }
    }

    layout(rects) {
      this.panes.forEach((p, i) => {
        const r = rects[i];
        if (!r) return;
        Object.assign(p.node.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
        // Ultra-wide: keep the read-outs in the middle 2:1 of the pane; tall panes get slightly larger ones.
        // Notches and rounded corners (phones) push the read-outs in as well.
        const ix = Math.max(RH.hudInset(r.w, r.h), RH.safeInset ? RH.safeInset() : 0), hs = RH.clamp(r.h / 1080, 1, 1.2);
        p.node.style.setProperty('--ix', ix + 'px');
        p.node.style.setProperty('--hs', hs.toFixed(3));
        p.node.classList.toggle('wide', ix > 0);
        p.node.classList.toggle('narrow', r.w < 620);
        p.node.classList.toggle('short', r.h < 420);
        p.w = r.w;
        p.h = r.h;
      });
    }

    banner(pane, top, sub, seconds) {
      text(pane.bannerTop, top);
      text(pane.bannerSub, sub || '');
      pane.bannerT = seconds;
    }

    consume(game, names) {
      for (const e of game.events) {
        for (const pane of this.panes) {
          if (e.type === 'shot' && e.id === pane.id) {
            pane.kick = Math.min(2.2, pane.kick + 1);
            pane.kickPx = KICK_PX[e.weapon] || 5;
          } else if (e.type === 'hit') {
            if (e.id === pane.id) {
              pane.hurt = Math.min(1, pane.hurt + e.dmg / 45);
              const me = game.players[pane.id];
              const from = Math.atan2(-e.dy, -e.dx);
              // A hit from the same side refreshes that marker instead of stacking another.
              let a = pane.arcs.find((q) => Math.abs(RH.wrapAngle(q.from - from)) < 0.35);
              if (!a) {
                a = { node: el('', pane.arcRoot, 'i'), from, t: 0, peak: 0 };
                pane.arcs.push(a);
                if (pane.arcs.length > 4) pane.arcs.shift().node.remove();
              }
              a.from = from;
              a.t = 1.1 + Math.min(0.6, e.dmg / 60);
              a.peak = Math.min(1, Math.max(a.peak, 0.5 + e.dmg / 50));
              a.node.style.transform = `rotate(${RH.wrapAngle(from - me.aim) * (me.inv ? -1 : 1)}rad)`;
            } else if (e.from === pane.id) {
              if (pane.markKind !== 'kill' || pane.markT <= 0) {
                pane.markKind = e.head ? 'head' : 'hit';
                pane.markDur = pane.markT = e.head ? 0.32 : 0.2;
                pane.mark.classList.toggle('head', !!e.head);
                pane.mark.classList.remove('kill', 'ward');
              }
              pane.hot = 0.12;
              let n = pane.numbers[pane.numbers.length - 1];
              if (!n || n.age > 0.09) {
                n = { node: el('', pane.nums, 'b'), age: 0, total: 0, head: false, drift: (Math.random() - 0.5) * 36 };
                pane.numbers.push(n);
              }
              n.total += e.dmg;
              n.head = n.head || e.head;
              n.x = e.x; n.y = e.y; n.z = e.z;
              n.node.textContent = Math.round(n.total);
              n.node.className = n.head ? 'head' : '';
            }
          } else if (e.type === 'ward') {
            // On target, but nothing gets through just now (only just back, or a heap of bones).
            if (e.from === pane.id && pane.markT <= 0) {
              pane.markKind = 'ward'; pane.markDur = pane.markT = 0.2;
              pane.mark.classList.remove('head', 'kill'); pane.mark.classList.add('ward');
            }
          } else if (e.type === 'death') {
            const hazard = RH.HAZARD_NAMES && RH.HAZARD_NAMES[e.weapon];
            const weapon = e.weapon === 'blast' ? 'Blast' : e.weapon === 'kaahfloor' ? 'Karel · stepped on the letters' : e.weapon === 'groenvlek' ? 'Die Groene · touched the goo' : e.weapon === 'smile' || e.weapon === 'bleed' ? (e.weapon === 'bleed' ? 'Bled out · Smile Dog' : 'Smile Dog') : hazard || (RH.WEAPONS[e.weapon] ? RH.WEAPONS[e.weapon].name : String(e.weapon || ''));
            this.feedLine(pane, e, names, weapon);
            if (e.by === pane.id && !e.self) {
              pane.markKind = 'kill';
              pane.markDur = pane.markT = 0.55;
              pane.mark.classList.remove('head', 'ward');
              pane.mark.classList.add('kill');
            }
            // by is -1 when nobody scores: the death cost a point and no name goes with it.
            const scorer = e.by >= 0 && names[e.by] ? names[e.by] : '';
            if (e.id === pane.id) this.banner(pane, hazard ? (RH.TIDE_NAMES && RH.TIDE_NAMES[e.weapon] ? RH.TIDE_NAMES[e.weapon] : RH.GRAVITY_NAMES && RH.GRAVITY_NAMES[e.weapon] ? RH.GRAVITY_NAMES[e.weapon] : RH.SPIRIT_NAMES && RH.SPIRIT_NAMES[e.weapon] ? 'The spirit' : RH.LEADER_NAMES && RH.LEADER_NAMES[e.weapon] ? 'The Leader' : 'The roundhouse') : e.self ? 'Own goal' : 'Down', hazard ? (scorer ? `${weapon} · point to ${scorer}` : `${weapon} · lost a point`) : e.self ? (scorer ? 'Point to ' + scorer : 'Lost a point') : `${scorer} · ${weapon}`, 2.4);
            else if (e.by === pane.id) this.banner(pane, e.self ? 'Free point' : 'Kill', e.head ? 'Headshot' : weapon, 1.4);
          } else if (e.type === 'pickup' && e.id === pane.id) {
            const mine = game.players[pane.id], inHand = mine.weapon && mine.weapon.type === e.item;
const what = { smile: 'at heel 40s', boots: 'jump again in the air', jetpack: 'hold jump in the air', storm: `${pane.stormKey} calls it down · two strikes`, tp: `${pane.tpKey} sets it · ${pane.tpKey} again takes you back` }[e.item];
            pane.toast = what ? `${RH.LABEL[e.item]}  ·  ${what}` : e.item === 'medkit' || inHand ? RH.LABEL[e.item] : `${RH.LABEL[e.item]}  ·  ${pane.switchNote || pane.switchKey + ' / wheel to switch'}`;
            // Named by its rarity, in its colour.
            pane.toastTier = RH.rarityOf(e.item);
            if (pane.toastTier.rank && !inHand) pane.toast = `${pane.toastTier.name}  ·  ${pane.toast}`;
            pane.toastFor = pane.toast;
            pane.toastT = inHand ? 1.1 : 2.2;
          } else if (e.type === 'drekprize' && e.id === pane.id) {
            pane.toast = 'Three out of three  ·  one more in the pipe';
            pane.toastT = 2.2;
          } else if (e.type === 'gravstage') {
            // Gravity is up to something new: its name, and what to do about it.
            pane.toast = ['The drop  ·  be on the ground when the bob lets go', 'The lean  ·  put a wall between you and the edge', 'The turn  ·  get under the slab', 'The split  ·  two halves, two ways down'][e.stage - 1] || '';
            pane.toastT = 4;
          } else if (e.type === 'knolhit' && e.id === pane.id) {
            pane.toast = 'Blast landed  ·  recharge 5s';
            pane.toastT = 1.6;
          } else if (e.type === 'spawn' && e.id === pane.id) {
            pane.hurt = 0;
            pane.bannerT = 0;
            for (const a of pane.arcs) a.node.remove();
            pane.arcs.length = 0;
          }
        }
      }
    }

    // One line in the kill feed: killer, weapon, victim. Own kills and deaths stand out.
    // One blast that takes several fighters at once (a ballistic missile, a rocket into a crowd, a
    // wreck going up) is one line, killer and weapon once and the victims after it, with a count,
    // instead of a line each that would push everything else out of the four the feed holds.
    // The same death reported twice (it can reach a screen by two ways) is shown once.
    feedLine(pane, e, names, weapon) {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const seen = pane.feedSeen || (pane.feedSeen = new Map());
      const key = e.id + '|' + e.by + '|' + weapon;
      if (seen.get(key) > now - 1.5) return;
      seen.set(key, now);
      if (seen.size > 32) for (const [k, t] of seen) if (t < now - 1.5) seen.delete(k);
      const g = pane.feedGroup;
      if (!e.self && e.by >= 0 && g && g.by === e.by && g.weapon === weapon && now - g.t < 0.9 && g.entry.t > 0 && pane.lines.includes(g.entry)) {
        const plus = el('', null, 'em'); plus.textContent = '+';
        g.line.insertBefore(plus, g.count);
        const b = el('t' + e.id, null, 'b'); b.textContent = names[e.id] || '';
        g.line.insertBefore(b, g.count);
        g.n++; g.t = now;
        g.count.textContent = '×' + g.n;
        g.count.style.display = '';
        g.entry.t = 5;
        if (e.by === pane.id || e.id === pane.id) g.line.className = 'mine';
        return;
      }
      const line = el('', null);
      const who = (id) => { const b = el('t' + id, line, 'b'); b.textContent = names[id] || ''; };
      if (e.self || !(e.by >= 0)) {
        who(e.id);
        const w = el('', line, 'em'); w.textContent = weapon;
      } else {
        who(e.by);
        const w = el('', line, 'em'); w.textContent = weapon;
        if (e.head) { const h = el('hs', line, 'em'); h.textContent = '✕'; }
        who(e.id);
      }
      if (e.by === pane.id || e.id === pane.id) line.className = 'mine';
      pane.feed.appendChild(line);
      const entry = { node: line, t: 5 };
      pane.lines.push(entry);
      if (!e.self && e.by >= 0) {
        const count = el('hs', line, 'em');
        count.style.display = 'none';
        count.style.padding = '0 0 0 6px';
        pane.feedGroup = { by: e.by, weapon, t: now, n: 1, line, count, entry };
      } else pane.feedGroup = null;
      while (pane.lines.length > 4) pane.lines.shift().node.remove();
    }

    update(game, view, dt) {
      const M = RH.M;
      const v = this.tmp || (this.tmp = new view.THREE.Vector3());
      for (const pane of this.panes) {
        const me = game.players[pane.id];
        const type = game.weaponOf(me), w = RH.WEAPONS[type];
        const hp = Math.ceil(me.hp);
        text(pane.hpn, hp);
        css(pane.bar, 'width', hp + '%');
        pane.node.classList.toggle('low', hp <= 35 && me.alive);
        css(pane.dash, 'width', Math.round((1 - me.dashCd / RH.DASH_COOLDOWN) * 100) + '%');
        const power = type === 'knol';
        const wait = me.blastCool > 0 ? Math.ceil(me.blastCool) + 's' : 'Ready';
        // The long wait between shots of the Yaraskyeet and the Beerput shows as a countdown.
        const yeetWait = (type === 'yeet' || type === 'drek') && me.cool > 0.05 ? Math.ceil(me.cool) + 's' : '';
        // Nothing in hand, not even the sidearm (src/spirit.js).
        const none = me.alive && !me.weapon && me.bare > 0;
        text(pane.count, none ? '' : power ? wait : yeetWait || (me.weapon ? me.weapon.mag : me.pistolMag));
        // Blinded: white that holds, then fades over the last second and a half.
        css(pane.blind, 'opacity', me.alive && me.blind > 0 ? Math.min(1, me.blind / 1.5).toFixed(3) : 0);
        css(pane.stun, 'opacity', me.alive && me.stun > 0 ? Math.min(1, me.stun / 0.2).toFixed(2) : 0);
        const dancing = me.alive && me.dance > 0;
        if (dancing) {
          const NE = ['255,43,214', '41,240,255', '157,255,46', '255,232,58', '138,75,255'];
          const beat = game.time * 4.1, n = Math.floor(beat) % NE.length, pulse = 1 - (beat % 1);
          const c0 = NE[n], c1 = NE[(n + 2) % NE.length];
          pane.disco.style.background = `radial-gradient(ellipse at ${30 + 40 * Math.sin(game.time * 2.05)}% 100%, rgba(${c0},.55) 0%, transparent 55%), radial-gradient(ellipse at ${70 - 40 * Math.sin(game.time * 2.05)}% 0%, rgba(${c1},.45) 0%, transparent 50%)`;
          pane.disco.style.boxShadow = `inset 0 0 ${90 + 60 * pulse}px ${20 + 20 * pulse}px rgba(${c0},.6)`;
          pane.disco.style.opacity = Math.min(1, me.dance * 2.5).toFixed(2);
          pane.danceTag.style.opacity = Math.min(1, me.dance * 2.5).toFixed(2);
          pane.danceTag.style.transform = `translate(-50%,-50%) scale(${(1 + 0.12 * pulse).toFixed(3)}) rotate(${(Math.sin(game.time * Math.PI * 2.05) * 8).toFixed(1)}deg)`;
          pane.danceTag.style.color = `rgb(${c1})`;
          const MOVES = ['DISCO', 'RUNNING MAN', 'ROBOT', 'WAVE', 'HYPE'];
          const move = MOVES[((me.danceMove | 0) + Math.floor(Math.max(0, (me.danceLen || 0) - me.dance) / 2.4)) % 5];
          const html = 'DANCE! ' + Math.ceil(me.dance) + '<div style="font-size:20px;margin-top:8px;letter-spacing:.3em">' + move + '</div>';
          if (pane.danceHtml !== html) { pane.danceHtml = html; pane.danceTag.innerHTML = html; }
          pane.danceTag.style.textAlign = 'center';
          pane.cross.style.opacity = 0;
        } else if (pane.wasDancing) { pane.disco.style.opacity = 0; pane.danceTag.style.opacity = 0; pane.cross.style.opacity = ''; }
        pane.wasDancing = dancing;
        const boned = me.alive && me.bone > 0;
        if (boned) {
          const L = me.boneLen || 1.75, t = L - me.bone, rising = me.bone < 0.68;
          const fade = Math.min(1, t * 8, me.bone * 6);
          const flash = Math.max(0, 1 - t * 3);
          pane.xray.style.background = `repeating-linear-gradient(0deg, rgba(60,255,90,.10) 0 2px, transparent 2px 5px), radial-gradient(ellipse at 50% 60%, transparent 35%, rgba(40,255,80,${(0.35 + flash * 0.4).toFixed(2)}) 100%)`;
          pane.xray.style.backgroundPosition = `0 ${((game.time * 60) % 5).toFixed(1)}px, 0 0`;
          pane.xray.style.opacity = fade.toFixed(2);
          const html = rising ? 'PULL YOURSELF<br>TOGETHER' : 'SKELETONIZED';
          if (pane.boneHtml !== html) { pane.boneHtml = html; pane.boneTag.innerHTML = html; }
          const rattle = rising ? 3 : 6 * (1 - t / L) + 1.5;
          pane.boneTag.style.opacity = fade.toFixed(2);
          pane.boneTag.style.transform = `translate(calc(-50% + ${((Math.random() - 0.5) * rattle).toFixed(1)}px), calc(-50% + ${((Math.random() - 0.5) * rattle).toFixed(1)}px)) scale(${(1 + flash * 0.25).toFixed(3)})`;
          pane.cross.style.opacity = 0;
        } else if (pane.wasBoned) { pane.xray.style.opacity = 0; pane.boneTag.style.opacity = 0; if (!dancing) pane.cross.style.opacity = ''; }
        pane.wasBoned = boned;
        text(pane.gun, none ? 'Empty hands' : w.name);
        text(pane.reserve, none ? `Sidearm ${Math.ceil(me.bare)}s` : power || (me.weapon && !w.mag) ? '' : me.weapon ? '/ ' + (me.weapon.ammo - me.weapon.mag) : '/ ∞');
        // Slots: name, a fill bar (ammo, or the Knol's recharge) and which one is up.
        pane.slotEls.forEach((s, i) => {
          const wp = me.slots && me.slots[i];
          const t = wp ? wp.type : 'pistol';
          const nil = !wp && me.alive && me.bare > 0, vap = me.alive && me.vapT > 0;
          if (s.nil !== nil) { s.nil = nil; s.d.classList.toggle('none', nil); }
          if (s.vap !== vap) { s.vap = vap; s.d.classList.toggle('vap', vap); }
          const name = nil ? 'Empty' : t === 'knol' ? 'Knol' : RH.WEAPONS[t].name;
          text(s.name, name);
          const full = t === 'knol' ? 1 - me.blastCool / me.blastTotal : wp ? wp.ammo / RH.WEAPONS[t].ammo : 1;
          css(s.fill, 'width', (RH.clamp(full, 0, 1) * 100).toFixed(0) + '%');
          // The edge and the bar of a slot carry the rarity of what is in it; so does the name of the one not in hand.
          const tier = RH.rarityOf(t), col = me.active === i ? '' : tier.light + 'b0';
          if (s.col !== col) { s.col = col; s.d.style.color = col; }
          if (s.tier !== tier) { s.tier = tier; s.d.style.setProperty('--rar', tier.main); }
          s.d.classList.toggle('on', me.active === i);
        });
        pane.boost.classList.toggle('on', !!(me.alive && me.boost > 0));
        const stormOn = !!(me.alive && me.storm > 0);
        pane.storm.classList.toggle('on', stormOn);
        if (stormOn) {
          const wait = me.stormCd || 0;
          pane.storm.classList.toggle('ready', !(wait > 0));
          pane.stormBolts.forEach((b, i) => b.classList.toggle('spent', i >= me.storm));
          text(pane.stormTxt, wait > 0 ? `Lightning ${Math.ceil(wait)}s` : `Lightning · ${pane.stormKey}`);
          css(pane.stormFill, 'width', ((1 - RH.clamp(wait / RH.STORM.wait, 0, 1)) * 100).toFixed(1) + '%');
        }
        const jetOn = !!(me.alive && me.jet > 0);
        pane.jet.classList.toggle('on', jetOn);
        pane.jet.classList.toggle('burn', !!me.jetOn);
        if (jetOn) {
          const left = Math.ceil(me.jet);
          if (pane.jetLeft !== left) { pane.jetLeft = left; pane.jetTxt.textContent = `Jetpack ${left}s`; }
          css(pane.jetFill, 'width', (RH.clamp(me.jet / (RH.JET_FUEL || 30), 0, 1) * 100).toFixed(1) + '%');
        }
        this.breath(pane, game, me, dt);
        if (me.switchAt !== pane.lastSwitch) {
          pane.lastSwitch = me.switchAt;
          const s = pane.slotEls[me.active];
          if (s) { s.d.classList.remove('flash'); void s.d.offsetWidth; s.d.classList.add('flash'); }
        }
        pane.node.classList.toggle('dead', !me.alive);

        pane.hurt = Math.max(0, pane.hurt - dt * 1.5);
        const low = me.alive && me.hp < 40 ? (40 - me.hp) / 60 : 0;
        css(pane.vig, 'opacity', me.alive ? Math.min(1, pane.hurt * 0.9 + low) : 0.75);

        // The gap shows how far a shot can stray from the middle right now.
        const eye = view.eyes[pane.id];
        const reach = (pane.h / 2) / Math.tan((eye.camera.fov * Math.PI) / 360);
        // The gap eases towards the true spread and opens briefly with each shot.
        const stray = Math.tan(game.spreadOf(me)) * reach, target = 2 + stray;
        pane.gap = dt > 0 ? pane.gap + (target - pane.gap) * (1 - Math.exp(-dt * 16)) : target;
        pane.kick *= Math.exp(-dt * 11);
        const gap = Math.min(pane.h * 0.3, pane.gap + pane.kick * (pane.kickPx || 5) * (1 - me.ads * 0.6));
        const aiming = me.alive && me.ads > 0.6;
        const reloading = me.reload > 0;
        const charging = me.charge > 0;
        const winding = !!w.spin && me.spin > 0 && me.spin < 1;
        const recharging = power && me.blastCool > 0;
        vary(pane.cross, '--gap', gap.toFixed(1) + 'px');
        const ring = reloading ? 1 - me.reload / w.reload : charging ? me.charge / w.charge : winding ? me.spin : recharging ? 1 - me.blastCool / me.blastTotal : 0;
        vary(pane.cross, '--charge', (ring * 100).toFixed(0) + '%');
        vary(pane.cross, '--tint', power ? '#ff3a2a' : charging ? '#c6ff4f' : '#f6f0da');
        pane.cross.classList.toggle('charging', reloading || charging || winding || recharging);
        pane.cross.classList.toggle('ads', aiming);
        // Sights up and still not sure (jumping, dazzled, a hot barrel, a shotgun): a thin ring as wide as it strays.
        pane.cross.classList.toggle('stray', aiming && !power && stray > 6);
        vary(pane.cross, '--stray', aiming ? (gap - 2).toFixed(0) + 'px' : '0px');
        pane.cross.classList.toggle('power', power);
        css(pane.scope, 'opacity', me.alive ? Math.min(1, (eye.scopeZ || 0) * 1.25).toFixed(3) : 0);
        pane.node.classList.toggle('scoped', eye.scoped && me.alive);
        // Hit marks pop in a little large, settle, and fade out at the end.
        pane.markT = Math.max(0, pane.markT - dt);
        const mk = pane.markDur > 0 ? pane.markT / pane.markDur : 0;
        css(pane.mark, 'opacity', pane.markT > 0 ? Math.min(1, mk * 4).toFixed(2) : 0);
        const pop = pane.markKind === 'kill' ? 0.45 : pane.markKind === 'head' ? 0.35 : 0.22;
        pane.mark.style.transform = `scale(${(1 + pop * Math.pow(mk, 3)).toFixed(3)})`;
        pane.hot = Math.max(0, pane.hot - dt);
        pane.cross.classList.toggle('hot', pane.hot > 0);

        for (let i = pane.arcs.length - 1; i >= 0; i--) {
          const a = pane.arcs[i];
          a.t -= dt;
          if (a.t <= 0) { a.node.remove(); pane.arcs.splice(i, 1); continue; }
          a.node.style.opacity = (Math.min(1, a.t * 1.4) * a.peak).toFixed(2);
          a.node.style.transform = `rotate(${RH.wrapAngle(a.from - me.aim) * (me.inv ? -1 : 1)}rad)`;
        }

        for (let i = pane.lines.length - 1; i >= 0; i--) {
          const l = pane.lines[i];
          l.t -= dt;
          if (l.t <= 0) { l.node.remove(); pane.lines.splice(i, 1); continue; }
          l.node.style.opacity = Math.min(1, l.t * 1.5).toFixed(2);
        }

        // Ammo: running low turns the count red; a reload shows a filling bar.
        const mag = power ? 0 : me.weapon ? me.weapon.mag : me.pistolMag;
        const full = power ? 0 : w.mag || (Number.isFinite(w.ammo) ? w.ammo : 0);
        const lowAmmo = !power && me.alive && full > 1 && !reloading && mag <= Math.max(1, Math.ceil(full * 0.25));
        pane.ammo.classList.toggle('lowammo', lowAmmo && mag > 0);
        pane.ammo.classList.toggle('empty', lowAmmo && mag <= 0);
        pane.ammo.classList.toggle('reloading', reloading && !!w.reload);
        if (reloading && w.reload) css(pane.reloadBar, 'width', (RH.clamp(1 - me.reload / w.reload, 0, 1) * 100).toFixed(1) + '%');

        const cam = view.eyes[pane.id].camera;
        for (let i = pane.numbers.length - 1; i >= 0; i--) {
          const n = pane.numbers[i];
          n.age += dt;
          if (n.age > 0.8) { n.node.remove(); pane.numbers.splice(i, 1); continue; }
          v.set(n.x * M, n.z * M + 0.35, n.y * M).project(cam);
          if (v.z > 1) { n.node.style.opacity = 0; continue; }
          n.node.style.opacity = Math.min(1, (0.8 - n.age) * 3);
          n.node.style.transform = `translate(${(v.x * 0.5 + 0.5) * pane.w + n.drift}px, ${(-v.y * 0.5 + 0.5) * pane.h - n.age * 46}px) translate(-50%, -50%)`;
        }

        // Banner: deaths and kills, then the countdown back.
        pane.bannerT = Math.max(0, pane.bannerT - dt);
        const showBanner = pane.bannerT > 0 || !me.alive;
        css(pane.banner, 'opacity', showBanner ? 1 : 0);
        if (!me.alive && pane.bannerT <= 0.8 && !game.over) {
          text(pane.bannerTop, Math.max(1, Math.ceil(me.respawn)));
          text(pane.bannerSub, 'Back in');
        }

        pane.toastT = Math.max(0, pane.toastT - dt);
        pane.useHint = false;
        let prompt = pane.toastT > 0 ? pane.toast : '', takeTier = null;
        // The first time the water lifts you off your feet: how to stay up.
        if (!prompt && pane.swimTip > 0) prompt = pane.touch ? 'Hold JUMP to swim up' : 'Hold SPACE to swim up';
        // About to fall into the sky with nothing overhead to land on.
        if (game.plumb && me.alive && !me.inv && !game.noGravity) {
          const s = game.gravState(), w = s.warn;
          if (w && (w.kind === 'turn' ? w.up : w.kind === 'split' && me.x * w.x + me.y * w.y > 0) && !game.underSlab(me.x, me.y, 22)) prompt = 'Get under the slab';
        }
        if (!prompt && reloading) prompt = 'Reloading';
        // Both slots full: E trades the gun in hand.
        if (me.alive && me.slots && me.slots[0] && me.slots[1]) {
          for (const k of game.pickups) {
            if (!k.active || k.gone || RH.noSlot(k.item) || RH.hasType(me, k.item)) continue;
            if (RH.hypot(k.x - me.x, k.y - me.y) > RH.PICK_R || (game.plumb && ((k.up ? 1 : 0) !== (me.inv || 0) || Math.abs((k.z || 0) - me.z) > 50))) continue;
            takeTier = RH.rarityOf(k.item);
            prompt = `${pane.swapKey}  Take ${RH.LABEL[k.item]}  ·  drops ${RH.LABEL[me.weapon.type] || ''}`;
            pane.useHint = true;
          }
        }
        if (!prompt && this.arena.turntable && game.turntable.state !== 'idle' && RH.hypot(me.x, me.y) < this.arena.turntable.radius + 70) prompt = 'Table turning';
        const pt = takeTier || (prompt && prompt === pane.toastFor ? pane.toastTier : null);
        css(pane.prompt, 'color', pt ? pt.light : '');
        css(pane.prompt, 'boxShadow', pt ? `inset 0 -3px 0 ${pt.main}` : '');
        text(pane.prompt, prompt);
        css(pane.prompt, 'opacity', prompt ? 1 : 0);

        this.plan(pane, game, me);
      }
    }

    // The cinema's flood: the breath gauge, the dark closing in, and the one-time word on swimming.
    breath(pane, game, me, dt) {
      const full = RH.tide ? RH.tide.AIR : 9, air = me.air === undefined ? full : me.air;
      const on = me.alive && air < full - 0.05, low = on && air < 3.2;
      pane.air.classList.toggle('on', on);
      pane.air.classList.toggle('low', low);
      if (on) {
        text(pane.airTxt, air > 0 ? Math.ceil(air) + 's' : 'Out');
        pane.airMarks.forEach((m, i) => {
          const f = Math.round(RH.clamp(air - i, 0, 1) * 20) * 5;
          if (pane.airWas[i] !== f) { pane.airWas[i] = f; m.style.setProperty('--f', f + '%'); }
        });
      }
      const dark = low ? 1 - air / 3.2 : 0;
      css(pane.cold, 'opacity', (dark * (0.8 + 0.2 * Math.sin(game.time * 7))).toFixed(2));
      if (me.alive && me.swim && !pane.swimTold) { pane.swimTold = true; pane.swimTip = 4.5; }
      pane.swimTip = Math.max(0, pane.swimTip - dt);
    }

    // ---- minimap helpers (also used by the Leader's and the machines' marks) ----
    // A sim point in the window, in CSS pixels: o.x, o.y (o is reused; returns it).
    mapXY(pane, x, y, o) {
      const f = pane.mmf, dx = (x - f.mx) * f.k, dy = (y - f.my) * f.k * f.m;
      o = o || {};
      o.x = MM / 2 + dx * f.c - dy * f.s;
      o.y = MM_CY + dx * f.s + dy * f.c;
      return o;
    }
    // A sim heading as drawn in the window.
    mapAngle(pane, a) { return a * pane.mmf.m + pane.mmf.th; }
    // Sim units to window pixels.
    mapLen(pane, d) { return d * pane.mmf.k; }
    // Whether a window point is inside (with a margin), and pulling one back onto the frame (for marks beyond it).
    mapIn(o, m) { return o.x >= -m && o.y >= -m && o.x <= MM + m && o.y <= MM + m; }
    mapEdge(o, inset) {
      const cx = MM / 2, cy = MM_CY, dx = o.x - cx, dy = o.y - cy;
      const lo = inset, hi = MM - inset;
      let t = 1;
      if (o.x < lo) t = Math.min(t, (lo - cx) / dx); if (o.x > hi) t = Math.min(t, (hi - cx) / dx);
      if (o.y < lo) t = Math.min(t, (lo - cy) / dy); if (o.y > hi) t = Math.min(t, (hi - cy) / dy);
      o.x = cx + dx * t; o.y = cy + dy * t;
      return t < 1;
    }

    // The minimap: the map turned to your heading, pickups, fighters you can sense or who give themselves away,
    // then whatever the Leader and the machines add (RH.Hud.layers), and you on top.
    plan(pane, game, me) {
      const g = pane.g, a = this.arena, B = me.inv && this.mmUp ? this.mmUp : this.mm;
      // Seen from over your head, which on the slab is from below: the map lies mirrored.
      const m = me.inv ? -1 : 1;
      const k = MM / B.span, th = -Math.PI / 2 - (me.aim || 0) * m;
      const f = pane.mmf || (pane.mmf = {});
      f.k = k; f.th = th; f.m = m; f.c = Math.cos(th); f.s = Math.sin(th); f.mx = me.x; f.my = me.y;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#0d0c0b';
      g.fillRect(0, 0, MM_PX, MM_PX);
      // The map, turned and moved under you.
      g.setTransform(MM_DPR, 0, 0, MM_DPR, 0, 0);
      g.translate(MM / 2, MM_CY); g.rotate(th); g.scale(k, k * m); g.translate(-me.x, -me.y);
      g.drawImage(B.c, B.x0, B.y0, B.w, B.h);
      if (a.plumb) a.plumb.loose.forEach((o, i) => {
        // The loose walls, on whichever plate they stand now.
        if (((RH.gravity.looseAt(a.plumb, i, game.time, game.noGravity).z > 100) ? 1 : 0) !== (me.inv || 0)) return;
        g.save(); g.translate(o.x, o.y); g.rotate(o.a || 0);
        g.fillStyle = '#cfc8d8'; g.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
        g.restore();
      });
      if (a.turntable) {
        g.rotate(game.turntable.angle);
        g.fillStyle = game.turntable.state === 'idle' ? '#7a6243' : '#e8a91f';
        g.fillRect(-(a.turntable.radius + 20), -a.turntable.deckWidth / 2, (a.turntable.radius + 20) * 2, a.turntable.deckWidth);
      }
      g.setTransform(MM_DPR, 0, 0, MM_DPR, 0, 0);
      const ring = B.sense * k;
      g.drawImage(mmOverlay(ring), 0, 0, MM, MM);
      const P = this._mp || (this._mp = {});
      // Pickups.
      g.strokeStyle = INK; g.lineWidth = 1.5;
      for (const p of game.pickups) {
        if (!p.active || p.gone || (a.plumb && (p.up ? 1 : 0) !== (me.inv || 0))) continue;
        this.mapXY(pane, p.x, p.y, P);
        if (!this.mapIn(P, 6)) continue;
        // The colour is the rarity, the outline the kind (as on the pads): guns are squares, from epic up diamonds; power-ups
        // are hexagons, health a cross. The rarer, the bigger.
        const T = RH.rarityOf(p.item), kind = RH.kindOf(p.item), q = p.sky ? 5.5 : 2.6 + T.rank * 0.5;
        g.fillStyle = T.main;
        g.beginPath();
        if (kind === 'health') { const a = 1.7, b = 4.6; g.moveTo(P.x - a, P.y - b); for (const [x, y] of [[a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]]) g.lineTo(P.x + x, P.y + y); g.closePath(); }
        else if (kind === 'power') { for (let i = 0; i < 6; i++) { const a = i / 6 * RH.TAU + RH.TAU / 12; g[i ? 'lineTo' : 'moveTo'](P.x + Math.cos(a) * (q + 0.8), P.y + Math.sin(a) * (q + 0.8)); } g.closePath(); }
        else if (T.rank >= 4) { g.moveTo(P.x, P.y - q - 1); g.lineTo(P.x + q + 1, P.y); g.lineTo(P.x, P.y + q + 1); g.lineTo(P.x - q - 1, P.y); g.closePath(); }
        else g.rect(P.x - q, P.y - q, q * 2, q * 2);
        g.stroke(); g.fill();
        if (p.sky) { g.strokeStyle = 'rgba(255,240,200,.7)'; g.lineWidth = 1; g.beginPath(); g.arc(P.x, P.y, 7.5, 0, RH.TAU); g.stroke(); g.strokeStyle = INK; g.lineWidth = 1.5; }
      }
      // Other fighters: sensed inside the ring; beyond it only a jetpack's flame or a recent shot gives them away.
      const sense2 = B.sense * B.sense;
      for (const foe of game.players) {
        if (foe === me || !foe.alive) continue;
        const dx = foe.x - me.x, dy = foe.y - me.y, near = dx * dx + dy * dy <= sense2;
        const shot = game.time - foe.shotAt < 1.3 && !(RH.WEAPONS[foe.shotType] || {}).quiet, jet = !!foe.jetOn;
        if (!near && !shot && !jet) continue;
        const col = (RH.TEAM[foe.id] || RH.TEAM[0]).main;
        this.mapXY(pane, foe.x, foe.y, P);
        const edge = this.mapEdge(P, 7);
        if (jet) { g.strokeStyle = '#ff8a2a'; g.lineWidth = 2; g.beginPath(); g.arc(P.x, P.y, 8.5 + 1.5 * Math.sin(game.time * 10), 0, RH.TAU); g.stroke(); }
        if (near && !edge) {
          // A clear arrowhead in their colour, pointing where they face.
          g.save(); g.translate(P.x, P.y); g.rotate(this.mapAngle(pane, foe.aim || 0));
          g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -5); g.lineTo(-2.5, 0); g.lineTo(-5, 5); g.closePath();
          if ((foe.inv || 0) !== (me.inv || 0)) { g.strokeStyle = col; g.lineWidth = 1.5; g.stroke(); } // on the other plate: hollow
          else { g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); g.fillStyle = col; g.fill(); }
          g.restore();
        } else {
          // Heard, not seen: a dot that fades with the shot (held at the frame when off the window).
          g.globalAlpha = shot ? 1 - (game.time - foe.shotAt) / 1.3 * 0.7 : 0.85;
          g.beginPath(); g.arc(P.x, P.y, edge ? 3.5 : 4.5, 0, RH.TAU);
          g.fillStyle = col; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
          g.globalAlpha = 1;
        }
      }
      for (const fn of Hud.layers) fn.call(this, pane, game, me, g);
      // North, on the frame.
      P.x = MM / 2 + Math.sin(th) * 400 * m; P.y = MM_CY - Math.cos(th) * 400 * m; this.mapEdge(P, 9);
      if (!mmFont) mmFont = '700 10px ' + ((typeof getComputedStyle === 'function' && getComputedStyle(document.documentElement).getPropertyValue('--ui').trim()) || 'sans-serif');
      g.font = mmFont; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(12,10,9,.75)'; g.beginPath(); g.arc(P.x, P.y, 6.5, 0, RH.TAU); g.fill();
      g.fillStyle = '#e8c36a'; g.fillText('N', P.x, P.y + 0.5);
      // You: always pointing up, in your colour.
      const cx = MM / 2;
      g.beginPath(); g.moveTo(cx, MM_CY - 9); g.lineTo(cx + 6.5, MM_CY + 6); g.lineTo(cx, MM_CY + 3); g.lineTo(cx - 6.5, MM_CY + 6); g.closePath();
      g.strokeStyle = INK; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
      g.fillStyle = me.alive ? RH.TEAM[me.id].main : '#6a645a'; g.fill();
      g.strokeStyle = 'rgba(255,248,232,.9)'; g.lineWidth = 1; g.stroke();
    }
  }
  // Extra minimap marks: fn(pane, game, me, g), called with the Hud as this, after the fighters and before you.
  Hud.layers = [];

  RH.Hud = Hud;
})(globalThis.RH = globalThis.RH || {});
