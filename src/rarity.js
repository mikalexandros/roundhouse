// The rarity ladder: one table that says how special every item is. Everything else reads it: how often a thing turns up
// (src/rotation.js), how long it takes to turn up (RH.RESPAWN), what may lie on a roof, and the one colour
// an item has on its pad, its name, its glow, the minimap and the HUD.
//
// Colour says how rare, shape says what it is: guns lie on a round pad, power-ups (no slot) on a hexagon, health on a cross.
// The colours climb from cold and dull to hot and bright, steps wide enough to tell apart at a glance (also by lightness,
// for who does not see red and green apart), and every step adds a pip under the name.
(function (RH) {
  'use strict';

  // odds: percent of the draws, halfway through a match; mid: on the middle spot. wait: seconds until the next one is there,
  // before the rotation makes it quicker or slower.
  // main / light / deep: the paint, its highlight and its shadow.
  const TIERS = [
    { id: 'common', name: 'Common', odds: 32, mid: 0, wait: 10, main: '#aebac4', light: '#e6edf2', deep: '#4d5963' },
    { id: 'uncommon', name: 'Uncommon', odds: 27, mid: 0, wait: 13, main: '#4fc463', light: '#b4f5b0', deep: '#155c2c' },
    { id: 'rare', name: 'Rare', odds: 21, mid: 26, wait: 20, main: '#2f9bff', light: '#a8dcff', deep: '#0b3f8c' },
    { id: 'epic', name: 'Epic', odds: 14, mid: 46, wait: 29, main: '#b152ff', light: '#e6bcff', deep: '#4b1291' },
    { id: 'legendary', name: 'Legendary', odds: 6, mid: 28, wait: 40, main: '#ffb224', light: '#fff0a8', deep: '#8f4300' },
    // Mythic is never drawn: the Knol lies on spots of its own.
    { id: 'mythic', name: 'Mythic', odds: 0, mid: 0, wait: 45, main: '#ff2f4e', light: '#ffc0b4', deep: '#7a0220' },
  ];
  TIERS.forEach((t, i) => { t.rank = i + 1; });
  // Not on the ladder: health is always there.
  const SUPPLY = { id: 'supply', name: 'Health', rank: 0, odds: 0, mid: 0, wait: 16, main: '#ff9d8c', light: '#ffe4dc', deep: '#8a2c22' };

  // Which step each item stands on, by what it does for you: plain guns at the bottom, the ones that win a fight on their
  // own at the top.
  const ITEMS = {
    pistol: 'common', smg: 'common', shotgun: 'common', revolver: 'common',
    ar: 'uncommon', rifle: 'uncommon', burst: 'uncommon', crossbow: 'uncommon', bottle: 'uncommon',
    launcher: 'rare', mini: 'rare', drek: 'rare', boots: 'rare', jetpack: 'rare',
    quad: 'epic', boogie: 'epic', meeuw: 'epic', stay: 'epic', yeet: 'epic', storm: 'epic', tp: 'epic',
    ray: 'legendary', groen: 'legendary', smile: 'legendary', bone: 'legendary',
    knol: 'mythic', medkit: 'supply',
  };
  // The plain guns come in two makes, 'smg' and 'smg1': the same gun, another look (src/guns.js, src/guns2.js, src/guns3.js).
  const MADE = ['pistol', 'smg', 'ar', 'shotgun', 'rifle', 'launcher', 'revolver', 'burst', 'crossbow', 'mini', 'quad'];
  // How many makes each has, and the keys of all but the first; one the quad launcher has three of.
  const MANY = { quad: 3 }, makesOf = (item) => (MADE.includes(item) ? MANY[item] || 2 : 1);
  const MADE_MORE = MADE.flatMap((t) => Array.from({ length: makesOf(t) - 1 }, (_, i) => t + (i + 1)));
  const MADE_KEY = new RegExp(`^(${MADE.join('|')})(1?|(?<=quad)2)$`);
  // 'smg1' -> 'smg'; anything else as it is.
  const baseMake = (key) => { const m = MADE_KEY.exec(key); return m ? m[1] : key; };
  const BY = {};
  for (const t of TIERS.concat(SUPPLY)) BY[t.id] = t;

  // Things that take no gun slot.
  const POWERS = new Set(['boots', 'jetpack', 'smile', 'storm', 'tp']);
  const noSlot = (item) => item === 'medkit' || POWERS.has(item);
  const rarityOf = (item) => BY[ITEMS[item]] || TIERS[0];
  const kindOf = (item) => (item === 'medkit' ? 'health' : POWERS.has(item) ? 'power' : 'gun');

  const ITEM_COLOR = {};
  for (const it in ITEMS) ITEM_COLOR[it] = rarityOf(it).main;

  // What the rotation may draw, step by step (a Beerput comes out of a launcher draw; the Knol and medkits have spots of
  // their own; the sidearm is what you start with).
  const DRAWN = {};
  for (const t of TIERS) DRAWN[t.id] = Object.keys(ITEMS).filter((it) => ITEMS[it] === t.id && !['pistol', 'drek', 'knol'].includes(it));

  // Within a step the stronger ones take a little longer to come back.
  const LONGER = { bone: 8, quad: 3, jetpack: 6, yeet: 4, shotgun: 1, launcher: 2, drek: 2, bottle: 1 };
  const RESPAWN = {};
  for (const it in ITEMS) if (it !== 'pistol') RESPAWN[it] = rarityOf(it).wait + (LONGER[it] || 0);

  Object.assign(RH, { MADE, MADE_MORE, makesOf, MADE_KEY, baseMake, RARITY: TIERS, RARITY_BY: BY, ITEM_RARITY: ITEMS, ITEM_COLOR, rarityOf, kindOf, noSlot, RARITY_DRAWN: DRAWN, RARITY_RESPAWN: RESPAWN });
})(globalThis.RH = globalThis.RH || {});
