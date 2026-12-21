// What sits on top of each player's view: health, ammo, hits, the yard plan.
(function (RH) {
  'use strict';

  const MAP_W = 264, MAP_H = 165;
  const el = (cls, parent, tag) => {
    const e = document.createElement(tag || 'div');
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  };
  const text = (node, value) => { if (node.textContent !== String(value)) node.textContent = value; };

  // Styles for the combat read-outs (hit marks, kill feed, ammo warning, reload bar).
  // Kept here so the page's own sheet stays as it is; uses the page's fonts and colours.
  const CSS = `
.pane .mark { transform-origin: 0 0; }
.pane .mark i { transition: none; }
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
.pane .cross.hot i { background: #fff; }
.pane .feed { zoom: var(--hs, 1); position: absolute; top: 146px; left: calc(12px + var(--ix, 0px)); display: flex; flex-direction: column; align-items: flex-start; gap: 3px; }
.pane.narrow .feed, .pane.short .feed { top: 108px; }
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
.pane .slots div.flash { animation: slotflash .35s ease-out; }
@keyframes slotflash { 0% { background-color: rgba(255,240,200,.5); } 100% { background-color: transparent; } }
.pane .chip { display: none; }
.pane .boost { zoom: var(--hs, 1); position: absolute; right: calc(12px + var(--ix, 0px)); bottom: 150px; padding: 4px 10px 5px 8px; background: var(--iron); border-bottom: 2px solid #b48cff; color: #e8defc; font: 700 13px/1 var(--ui); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; pointer-events: none; opacity: 0; transform: translateY(6px); transition: opacity .15s, transform .2s cubic-bezier(.3,1.6,.5,1); }
.pane .boost b { color: #b48cff; margin-right: 6px; text-shadow: 0 0 6px #b48cff; }
.pane .boost.on { opacity: 1; transform: none; }
.pane.narrow .boost { bottom: 130px; }
.pane .jet { zoom: var(--hs, 1); position: absolute; right: calc(12px + var(--ix, 0px)); bottom: 178px; width: 150px; padding: 4px 8px 6px; background: var(--iron); border-bottom: 2px solid #ff8a2a; color: #ffe6cc; font: 700 13px/1 var(--ui); letter-spacing: .06em; text-transform: uppercase; pointer-events: none; opacity: 0; transition: opacity .15s; }
.pane .jet.on { opacity: 1; }
.pane .jet b { color: #ff8a2a; margin-right: 6px; }
.pane .jet i { display: block; height: 4px; margin-top: 4px; background: #3a2a20; }
.pane .jet u { display: block; height: 100%; background: linear-gradient(90deg, #ff4a1a, #ffc23a); }
.pane .jet.burn u { box-shadow: 0 0 6px #ff8a2a; }
.pane.narrow .jet { bottom: 158px; }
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
  const KICK_PX = { pistol: 5, smg: 2.6, ar: 4, shotgun: 12, rifle: 10, launcher: 12, ray: 9, knol: 14, stay: 6, bottle: 2, boogie: 2, yeet: 10, bone: 8, meeuw: 7 };

  // The plan keeps the arena's shape; a wider or taller map is fitted inside the same box.
  const planScale = (arena) => Math.min(MAP_W / arena.w, MAP_H / arena.h);

  function planBase(arena) {
    const c = RH.art.canvas(MAP_W, MAP_H), g = c.getContext('2d');
    const k = planScale(arena);
    g.fillStyle = 'rgba(14,12,11,.78)';
    g.fillRect(0, 0, MAP_W, MAP_H);
    g.translate(MAP_W / 2, MAP_H / 2);
    g.scale(k, k);
    if (arena.theme === 'beach') {
      // Sand, and the sea along the south edge.
      const shore = (arena.layout.beach && arena.layout.beach.shore) || arena.h / 2 - 150;
      g.fillStyle = 'rgba(205,184,140,.16)';
      g.fillRect(-arena.w / 2, -arena.h / 2, arena.w, shore + arena.h / 2);
      g.fillStyle = 'rgba(70,112,124,.45)';
      g.fillRect(-arena.w / 2, shore, arena.w, arena.h / 2 - shore);
    }
    RH.eachCopy(arena.layout, arena.layout.floors, (f) => {
      g.save(); g.translate(f.x, f.y); g.rotate(((f.a || 0) * Math.PI) / 180);
      g.fillStyle = 'rgba(230,220,192,.09)'; g.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
      g.restore();
    });
    const draw = (o, fill) => {
      g.fillStyle = fill;
      g.beginPath();
      if (o.circle) g.arc(o.x, o.y, Math.max(o.r, 9), 0, RH.TAU);
      else o.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.fill();
    };
    // Lintels and other raised solids are only a faint line: you walk under them.
    for (const o of arena.statics) if (!o.bound && o.kind !== 'post') draw(o, o.base >= RH.BODY ? 'rgba(181,170,148,.3)' : o.height > 60 ? '#b5aa94' : '#6f685c');
    for (const o of arena.crates) draw(o, '#8a683c');
    if (arena.turntable) {
      g.fillStyle = '#050404';
      g.beginPath(); g.arc(0, 0, arena.turntable.radius, 0, RH.TAU); g.fill();
      g.strokeStyle = '#d9a521'; g.lineWidth = 9; g.stroke();
    }
    return c;
  }

  class Hud {
    constructor(root, arena) {
      this.root = root;
      this.arena = arena;
      this.base = planBase(arena);
      this.panes = [];
      addStyle();
    }

    // New map: only the plan depends on it.
    setArena(arena) {
      if (arena === this.arena) return;
      this.arena = arena;
      this.base = planBase(arena);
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
        map.width = MAP_W;
        map.height = MAP_H;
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
        // Jetpack: the fuel left, burning while Space is held in the air.
        const jet = el('jet', node);
        el('', jet, 'b').textContent = '▲';
        const jetTxt = el('', jet, 'span');
        const jetFill = el('', el('', jet, 'i'), 'u');
        const slotEls = [0, 1].map((i) => {
          const d = el('', slots);
          el('', d, 'b').textContent = String(i + 1);
          const name = el('', d, 'span');
          const fill = el('', el('', d, 'i'), 'u');
          return { d, name, fill, key: '' };
        });
        return {
          id: info.id, name: info.name, swapKey: info.swapKey, switchKey: info.switchKey, switchNote: info.switchNote, touch: !!info.touch, useHint: false, scope, reserve, chip, node, vig, blind, stun, disco, danceTag, xray, boneTag, cross, mark, arcs: [], arcRoot: arcs, nums, numbers: [], map, g: map.getContext('2d'), banner, bannerTop, bannerSub, prompt, hpn, bar, dash, count, gun, hurt: 0, markT: 0, bannerT: 0, toast: '', toastT: 0,
          ammo, reloadBar, feed, slotEls, boost, jet, jetTxt, jetFill, lastSwitch: -9, lines: [], markDur: 0.2, markKind: '', gap: 8, kick: 0, hot: 0, state: {},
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
              a.node.style.transform = `rotate(${RH.wrapAngle(from - me.aim)}rad)`;
            } else if (e.from === pane.id) {
              if (pane.markKind !== 'kill' || pane.markT <= 0) {
                pane.markKind = e.head ? 'head' : 'hit';
                pane.markDur = pane.markT = e.head ? 0.32 : 0.2;
                pane.mark.classList.toggle('head', !!e.head);
                pane.mark.classList.remove('kill');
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
          } else if (e.type === 'death') {
            const hazard = RH.HAZARD_NAMES && RH.HAZARD_NAMES[e.weapon];
            const weapon = e.weapon === 'blast' ? 'Blast' : e.weapon === 'kaahfloor' ? 'Karel · stepped on the letters' : e.weapon === 'smile' || e.weapon === 'bleed' ? (e.weapon === 'bleed' ? 'Bled out · Smile Dog' : 'Smile Dog') : hazard || (RH.WEAPONS[e.weapon] ? RH.WEAPONS[e.weapon].name : String(e.weapon || ''));
            this.feedLine(pane, e, names, weapon);
            if (e.by === pane.id && !e.self) {
              pane.markKind = 'kill';
              pane.markDur = pane.markT = 0.55;
              pane.mark.classList.remove('head');
              pane.mark.classList.add('kill');
            }
            // by is -1 when nobody scores: the death cost a point and no name goes with it.
            const scorer = e.by >= 0 && names[e.by] ? names[e.by] : '';
            if (e.id === pane.id) this.banner(pane, hazard ? (RH.LEADER_NAMES && RH.LEADER_NAMES[e.weapon] ? 'The Leader' : 'The roundhouse') : e.self ? 'Own goal' : 'Down', hazard ? (scorer ? `${weapon} · point to ${scorer}` : `${weapon} · lost a point`) : e.self ? (scorer ? 'Point to ' + scorer : 'Lost a point') : `${scorer} · ${weapon}`, 2.4);
            else if (e.by === pane.id) this.banner(pane, e.self ? 'Free point' : 'Kill', e.head ? 'Headshot' : weapon, 1.4);
          } else if (e.type === 'pickup' && e.id === pane.id) {
            const mine = game.players[pane.id], inHand = mine.weapon && mine.weapon.type === e.item;
            pane.toast = e.item === 'smile' ? `${RH.LABEL.smile}  ·  at heel 40s` : e.item === 'boots' ? `${RH.LABEL.boots}  ·  jump again in the air` : e.item === 'jetpack' ? `${RH.LABEL.jetpack}  ·  hold jump in the air` : e.item === 'medkit' || inHand ? RH.LABEL[e.item] : `${RH.LABEL[e.item]}  ·  ${pane.switchNote || pane.switchKey + ' / wheel to switch'}`;
            pane.toastT = inHand ? 1.1 : 2.2;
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
    feedLine(pane, e, names, weapon) {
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
      pane.lines.push({ node: line, t: 5 });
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
        pane.bar.style.width = hp + '%';
        pane.node.classList.toggle('low', hp <= 35 && me.alive);
        pane.dash.style.width = Math.round((1 - me.dashCd / RH.DASH_COOLDOWN) * 100) + '%';
        const power = type === 'knol';
        const wait = me.blastCool > 0 ? Math.ceil(me.blastCool) + 's' : 'Ready';
        // The Yaraskyeet's long wait between its two shots shows as a countdown.
        const yeetWait = type === 'yeet' && me.cool > 0.05 ? Math.ceil(me.cool) + 's' : '';
        text(pane.count, power ? wait : yeetWait || (me.weapon ? me.weapon.mag : me.pistolMag));
        // Blinded: white that holds, then fades over the last second and a half.
        pane.blind.style.opacity = me.alive && me.blind > 0 ? Math.min(1, me.blind / 1.5).toFixed(3) : 0;
        pane.stun.style.opacity = me.alive && me.stun > 0 ? Math.min(1, me.stun / 0.2).toFixed(2) : 0;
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
        text(pane.gun, w.name);
        text(pane.reserve, power || (me.weapon && !w.mag) ? '' : me.weapon ? '/ ' + (me.weapon.ammo - me.weapon.mag) : '/ ∞');
        // Slots: name, a fill bar (ammo, or the Knol's recharge) and which one is up.
        pane.slotEls.forEach((s, i) => {
          const wp = me.slots && me.slots[i];
          const t = wp ? wp.type : 'pistol';
          const name = t === 'knol' ? 'Knol' : RH.WEAPONS[t].name;
          text(s.name, name);
          const full = t === 'knol' ? 1 - me.blastCool / me.blastTotal : wp ? wp.ammo / RH.WEAPONS[t].ammo : 1;
          s.fill.style.width = (RH.clamp(full, 0, 1) * 100).toFixed(0) + '%';
          s.d.style.color = me.active === i ? '' : RH.ITEM_COLOR[t] ? RH.ITEM_COLOR[t] + 'aa' : '';
          s.d.classList.toggle('on', me.active === i);
        });
        pane.boost.classList.toggle('on', !!(me.alive && me.boost > 0));
        const jetOn = !!(me.alive && me.jet > 0);
        pane.jet.classList.toggle('on', jetOn);
        pane.jet.classList.toggle('burn', !!me.jetOn);
        if (jetOn) {
          const left = Math.ceil(me.jet);
          if (pane.jetLeft !== left) { pane.jetLeft = left; pane.jetTxt.textContent = `Jetpack ${left}s`; }
          pane.jetFill.style.width = (RH.clamp(me.jet / (RH.JET_FUEL || 30), 0, 1) * 100).toFixed(1) + '%';
        }
        if (me.switchAt !== pane.lastSwitch) {
          pane.lastSwitch = me.switchAt;
          const s = pane.slotEls[me.active];
          if (s) { s.d.classList.remove('flash'); void s.d.offsetWidth; s.d.classList.add('flash'); }
        }
        pane.node.classList.toggle('dead', !me.alive);

        pane.hurt = Math.max(0, pane.hurt - dt * 1.5);
        const low = me.alive && me.hp < 40 ? (40 - me.hp) / 60 : 0;
        pane.vig.style.opacity = me.alive ? Math.min(1, pane.hurt * 0.9 + low) : 0.75;

        // The gap shows how far a shot can stray from the middle right now.
        const eye = view.eyes[pane.id];
        const reach = (pane.h / 2) / Math.tan((eye.camera.fov * Math.PI) / 360);
        // The gap eases towards the true spread and opens briefly with each shot.
        const target = 4 + Math.tan(game.spreadOf(me)) * reach;
        pane.gap = dt > 0 ? pane.gap + (target - pane.gap) * (1 - Math.exp(-dt * 16)) : target;
        pane.kick *= Math.exp(-dt * 11);
        const gap = Math.min(pane.h * 0.3, pane.gap + pane.kick * (pane.kickPx || 5) * (1 - me.ads * 0.6));
        const aiming = me.alive && me.ads > 0.6;
        const reloading = me.reload > 0;
        const charging = me.charge > 0;
        const recharging = power && me.blastCool > 0;
        pane.cross.style.setProperty('--gap', gap.toFixed(1) + 'px');
        const ring = reloading ? 1 - me.reload / w.reload : charging ? me.charge / w.charge : recharging ? 1 - me.blastCool / me.blastTotal : 0;
        pane.cross.style.setProperty('--charge', (ring * 100).toFixed(0) + '%');
        pane.cross.style.setProperty('--tint', power ? '#ff3a2a' : charging ? '#c6ff4f' : '#f6f0da');
        pane.cross.classList.toggle('charging', reloading || charging || recharging);
        pane.cross.classList.toggle('ads', aiming);
        pane.cross.classList.toggle('power', power);
        pane.scope.style.opacity = me.alive ? Math.min(1, (eye.scopeZ || 0) * 1.25).toFixed(3) : 0;
        pane.node.classList.toggle('scoped', eye.scoped && me.alive);
        // Hit marks pop in a little large, settle, and fade out at the end.
        pane.markT = Math.max(0, pane.markT - dt);
        const mk = pane.markDur > 0 ? pane.markT / pane.markDur : 0;
        pane.mark.style.opacity = pane.markT > 0 ? Math.min(1, mk * 4).toFixed(2) : 0;
        const pop = pane.markKind === 'kill' ? 0.45 : pane.markKind === 'head' ? 0.35 : 0.22;
        pane.mark.style.transform = `scale(${(1 + pop * Math.pow(mk, 3)).toFixed(3)})`;
        pane.hot = Math.max(0, pane.hot - dt);
        pane.cross.classList.toggle('hot', pane.hot > 0);

        for (let i = pane.arcs.length - 1; i >= 0; i--) {
          const a = pane.arcs[i];
          a.t -= dt;
          if (a.t <= 0) { a.node.remove(); pane.arcs.splice(i, 1); continue; }
          a.node.style.opacity = (Math.min(1, a.t * 1.4) * a.peak).toFixed(2);
          a.node.style.transform = `rotate(${RH.wrapAngle(a.from - me.aim)}rad)`;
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
        if (reloading && w.reload) pane.reloadBar.style.width = (RH.clamp(1 - me.reload / w.reload, 0, 1) * 100).toFixed(1) + '%';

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
        pane.banner.style.opacity = showBanner ? 1 : 0;
        if (!me.alive && pane.bannerT <= 0.8 && !game.over) {
          text(pane.bannerTop, Math.max(1, Math.ceil(me.respawn)));
          text(pane.bannerSub, 'Back in');
        }

        pane.toastT = Math.max(0, pane.toastT - dt);
        pane.useHint = false;
        let prompt = pane.toastT > 0 ? pane.toast : '';
        if (!prompt && reloading) prompt = 'Reloading';
        // Both slots full: E trades the gun in hand.
        if (me.alive && me.slots && me.slots[0] && me.slots[1]) {
          for (const k of game.pickups) {
            if (!k.active || k.gone || k.item === 'medkit' || k.item === 'smile' || k.item === 'boots' || k.item === 'jetpack' || RH.hasType(me, k.item)) continue;
            if (RH.hypot(k.x - me.x, k.y - me.y) > RH.PICK_R) continue;
            prompt = `${pane.swapKey}  Take ${RH.LABEL[k.item]}  ·  drops ${RH.LABEL[me.weapon.type] || ''}`;
            pane.useHint = true;
          }
        }
        if (!prompt && this.arena.turntable && game.turntable.state !== 'idle' && RH.hypot(me.x, me.y) < this.arena.turntable.radius + 70) prompt = 'Table turning';
        text(pane.prompt, prompt);
        pane.prompt.style.opacity = prompt ? 1 : 0;

        this.plan(pane, game, me);
      }
    }

    // The yard plan: pickups, you, and anyone who has just fired (that gives their position away).
    plan(pane, game, me) {
      const g = pane.g, a = this.arena, k = planScale(a);
      g.clearRect(0, 0, MAP_W, MAP_H);
      g.drawImage(this.base, 0, 0);
      g.save();
      g.translate(MAP_W / 2, MAP_H / 2);
      if (a.turntable) {
        g.save();
        g.rotate(game.turntable.angle);
        g.fillStyle = game.turntable.state === 'idle' ? '#7a6243' : '#e8a91f';
        g.fillRect(-(a.turntable.radius + 20) * k, (-a.turntable.deckWidth / 2) * k, (a.turntable.radius + 20) * 2 * k, a.turntable.deckWidth * k);
        g.restore();
      }
      for (const p of game.pickups) {
        if (!p.active || p.gone) continue;
        g.fillStyle = p.item === 'knol' ? '#ff2a1c' : p.item === 'medkit' ? '#ff5a48' : RH.ITEM_COLOR[p.item] || '#ffd27a';
        const s = p.item === 'ray' || p.item === 'knol' || p.item === 'stay' || p.item === 'yeet' || p.item === 'bone' || p.item === 'meeuw' || p.item === 'smile' || p.item === 'boots' || p.item === 'jetpack' || p.sky ? 8 : 5;
        g.fillRect(p.x * k - s / 2, p.y * k - s / 2, s, s);
      }
      // A jetpack in flight shows on every map: a ring round the flyer.
      for (const foe of game.players) {
        if (foe === me || !foe.alive || !foe.jetOn) continue;
        g.strokeStyle = '#ff8a2a'; g.lineWidth = 2;
        g.beginPath(); g.arc(foe.x * k, foe.y * k, 7 + 2 * Math.sin(game.time * 10), 0, RH.TAU); g.stroke();
        g.fillStyle = (RH.TEAM[foe.id] || RH.TEAM[0]).main;
        g.beginPath(); g.arc(foe.x * k, foe.y * k, 4, 0, RH.TAU); g.fill();
      }
      // Firing gives your position away.
      for (const foe of game.players) {
        if (foe === me || !foe.alive || !(game.time - foe.shotAt < 1.3)) continue;
        g.globalAlpha = 1 - (game.time - foe.shotAt) / 1.3;
        g.fillStyle = (RH.TEAM[foe.id] || RH.TEAM[0]).main;
        g.beginPath(); g.arc(foe.x * k, foe.y * k, 6, 0, RH.TAU); g.fill();
        g.globalAlpha = 1;
      }
      g.translate(me.x * k, me.y * k);
      g.rotate(me.aim);
      g.fillStyle = RH.TEAM[me.id].main;
      g.strokeStyle = '#0c0a09';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(10, 0); g.lineTo(-6, -6); g.lineTo(-3, 0); g.lineTo(-6, 6); g.closePath();
      g.stroke(); g.fill();
      g.restore();
    }
  }

  RH.Hud = Hud;
})(globalThis.RH = globalThis.RH || {});
