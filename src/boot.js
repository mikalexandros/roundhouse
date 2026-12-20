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
    'In a jet, Shift drops flares. In a tank, it lays smoke.',
    'Shoot the waddling barrels before they reach you.',
    'Karel the seagull draws breath while you hold the trigger.',
    'Press C on the menu for every control, S for look speed.',
  ];
  let mapName = 'roundhouse';
  try { mapName = localStorage.getItem('roundhouse.map') || mapName; } catch (e) { /* private window */ }
  if (!shots[mapName]) mapName = Object.keys(shots)[0] || mapName;
  const order = [mapName].concat(Object.keys(shots).filter((m) => m !== mapName));
  const a = $('loadshot'), b = $('loadshot2');
  if (shots[order[0]]) a.style.backgroundImage = `url(${shots[order[0]]})`;

  let tip = 0, shot = 0;
  const started = performance.now();
  const line = $('loadline');
  // Turn over a tip and, every other time, cross-fade to the next map's still (the top still fades in
  // over the bottom one, or out to show the bottom one with its new picture).
  const timer = setInterval(() => {
    if (!el.classList.contains('boot')) return;
    line.classList.add('swap');
    setTimeout(() => { tip = (tip + 1) % TIPS.length; line.textContent = TIPS[tip]; line.classList.remove('swap'); }, 350);
    if (order.length > 1 && tip % 2 === 1) {
      shot = (shot + 1) % order.length;
      const url = `url(${shots[order[shot]]})`;
      if (b.classList.contains('on')) { a.style.backgroundImage = url; b.classList.remove('on'); }
      else { b.style.backgroundImage = url; b.classList.add('on'); }
    }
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
  };
  RH.TIPS = TIPS;
  RH.bootStep(0.04, 'Fetching the 3D engine');
})(globalThis.RH = globalThis.RH || {});
