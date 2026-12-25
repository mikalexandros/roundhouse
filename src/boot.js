// The first thing the page runs, straight after the loading screen's markup and before the 3D library and the
// game's own scripts: it puts a map still behind the loading screen, turns over tips while the rest loads,
// and moves the bar as each part arrives. Everything that moves on that screen is a CSS transform or
// opacity animation, which the browser keeps running even while a long script holds the page up.
(function (RH) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = $('load');
  if (!el) return;
  const shots = RH.LOAD_SHOTS || {};
  const TIPS = [
    'Everyone against everyone. First to seven kills wins.',
    'Right click aims down the sights: steadier, and further.',
    'Shift dashes. Tab crouches, then lies flat.',
    'E picks up a gun. Q or the wheel swaps between your two.',
    'A death to the building counts for whoever hurt you last.',
    'On the army base, E climbs into a tank, jet, drone or launcher.',
    'Machine-Gun Extreme: short bursts. The more heat it soaks up, the longer it stays shut.',
    'In a jet, Shift drops flares. In a tank, it lays smoke.',
    'Shoot the waddling barrels before they reach you.',
    'In the Cinema the film gets out. When the horn sounds, leave the seats in front of the screen.',
    'Hold jump to swim. Nine seconds under water is all the air you have.',
    'On Plumb, gravity is the boss. Watch the bob on its line: it moves before anything else does.',
    'Aqua is down, crimson is up. The two columns of light carry you to the other plate.',
    'In Cloudhouse the clouds bounce. Jump as you land and you go higher.',
    'The spirit over Cloudhouse is made of light. Shoot it apart and you wear its halo.',
    'When the hand of the spirit stops above you, keep running.',
    'Karel the seagull draws breath while you hold the trigger.',
    'Press C on the menu for every control, S for look speed.',
  ];
  let mapName = 'roundhouse';
  try { mapName = localStorage.getItem('roundhouse.map') || mapName; } catch (e) { /* private window */ }
  if (!shots[mapName]) mapName = Object.keys(shots)[0] || mapName;
  const order = [mapName].concat(Object.keys(shots).filter((m) => m !== mapName));
  const a = $('loadshot'), b = $('loadshot2');
  // Every map has a few stills from different angles; each time a map's turn comes it is the next one.
  const turns = {};
  try { Object.assign(turns, JSON.parse(localStorage.getItem('roundhouse.stills') || '{}')); } catch (e) { /* private window */ }
  RH.loadShot = function (m) {
    const list = shots[m];
    if (!list || !list.length) return '';
    const i = turns[m] === undefined ? Math.floor(Math.random() * list.length) : (turns[m] + 1) % list.length || 0;
    turns[m] = i;
    try { localStorage.setItem('roundhouse.stills', JSON.stringify(turns)); } catch (e) { /* private window */ }
    return list[i];
  };
  const stills = order.map((m) => RH.loadShot(m));
  if (stills[0]) a.style.backgroundImage = `url(${stills[0]})`;

  // The stills take turns by CSS alone: one layer per map, each on the same loop, a slot apart. Opacity and
  // transform animations run off the main thread, so the pictures keep changing while a long script holds the
  // page up (the timer below would stall there). Each layer fades in, drifts slowly closer, and hands over.
  const cyc = [];
  if (order.length > 1) {
    const SLOT = 7, FADE = 1.4, n = order.length, P = SLOT * n;
    const pc = (t) => `${((t / P) * 100).toFixed(3)}%`;
    const css = document.createElement('style');
    css.textContent = `@keyframes ld-cyc {
  0% { opacity: 0; transform: scale(1.03) translate3d(.6%, 0, 0); }
  ${pc(FADE)} { opacity: 1; }
  ${pc(SLOT)} { opacity: 1; }
  ${pc(SLOT + FADE)} { opacity: 0; transform: scale(1.11) translate3d(-.6%, 0, 0); }
  100% { opacity: 0; transform: scale(1.11) translate3d(-.6%, 0, 0); }
}`;
    document.head.appendChild(css);
    order.forEach((m, i) => {
      const d = document.createElement('div');
      d.className = 'shot cyc';
      d.style.backgroundImage = `url(${stills[i]})`;
      d.style.animationDuration = `${P}s`;
      // The first is already in when the screen appears; the rest follow a slot apart.
      d.style.animationDelay = `${i * SLOT - FADE}s`;
      b.parentNode.insertBefore(d, b);
      cyc.push(d);
    });
    el.classList.add('cycling');
  }

  let tip = 0;
  const started = performance.now();
  const line = $('loadline');
  // Turn over a tip now and then.
  const timer = setInterval(() => {
    if (!el.classList.contains('boot')) return;
    line.classList.add('swap');
    setTimeout(() => { tip = (tip + 1) % TIPS.length; line.textContent = TIPS[tip]; line.classList.remove('swap'); }, 350);
    if (performance.now() - started > 15000) $('loadslow').hidden = false;
  }, 4200);

  // f: 0 to 1 of the way there; label: what is happening now.
  let shown = 0;
  RH.bootStep = function (f, label) {
    shown = Math.max(shown, Math.min(1, f));
    $('loadbar').style.transform = `scaleX(${Math.max(0.02, shown)})`;
    if (label) $('loadstep').textContent = label;
  };
  // The game takes the screen over (and clears the boot look) once the first picture is drawn.
  RH.bootDone = function () {
    clearInterval(timer);
    RH.bootStep(1);
    el.classList.remove('boot');
    $('loadslow').hidden = true;
    b.classList.remove('on');
    for (const d of cyc) d.remove();
    cyc.length = 0;
    el.classList.remove('cycling');
  };
  RH.TIPS = TIPS;
  RH.bootStep(0.04, 'Fetching the 3D engine');
})(globalThis.RH = globalThis.RH || {});
