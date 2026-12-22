// The rarity ladder: one table that says how special every item is. Everything else reads it: how often a thing turns up
// (src/rotation.js), how long its spot stays empty (RH.RESPAWN), what may lie on a roof (RH.SKY_LOOT), and the one colour
// an item has on its pad, its name, its glow, the minimap and the HUD.
//
// Colour says how rare, shape says what it is: guns lie on a round pad, power-ups (no slot) on a hexagon, health on a cross.
// The colours climb from cold and dull to hot and bright, steps wide enough to tell apart at a glance (also by lightness,
// for who does not see red and green apart), and every step adds a pip under the name.
(function (RH) {
  'use strict';

  // odds: percent of the draws on a plain spot; mid: on the middle spot. wait: seconds until a taken one is back.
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
    launcher: 'rare', drek: 'rare', boots: 'rare', jetpack: 'rare',
    boogie: 'epic', meeuw: 'epic', stay: 'epic', yeet: 'epic', storm: 'epic',
    ray: 'legendary', groen: 'legendary', smile: 'legendary', bone: 'legendary',
    knol: 'mythic', medkit: 'supply',
  };
  // The plain guns come in two makes, 'smg' and 'smg1': the same gun, another look (src/guns.js, src/guns2.js).
  const MADE = ['pistol', 'smg', 'ar', 'shotgun', 'rifle', 'launcher', 'revolver', 'burst', 'crossbow'];
  const MADE_KEY = new RegExp(`^(${MADE.join('|')})(1?)$`);
  // 'smg1' -> 'smg'; anything else as it is.
  const baseMake = (key) => { const m = MADE_KEY.exec(key); return m ? m[1] : key; };
  const BY = {};
  for (const t of TIERS.concat(SUPPLY)) BY[t.id] = t;

  // Things that take no gun slot.
  const POWERS = new Set(['boots', 'jetpack', 'smile', 'storm']);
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
  const LONGER = { bone: 8, jetpack: 6, yeet: 4, shotgun: 1, launcher: 2, drek: 2, bottle: 1 };
  const RESPAWN = {};
  for (const it in ITEMS) if (it !== 'pistol') RESPAWN[it] = rarityOf(it).wait + (LONGER[it] || 0);

  // High spots are hard to reach, so they hold the top of the ladder: [item, weight].
  const SKY = DRAWN.epic.map((it) => [it, 2]).concat(DRAWN.legendary.filter((it) => it !== 'smile').map((it) => [it, 2.5]), [['knol', 2]]);

  Object.assign(RH, { MADE, MADE_KEY, baseMake, RARITY: TIERS, RARITY_BY: BY, ITEM_RARITY: ITEMS, ITEM_COLOR, rarityOf, kindOf, noSlot, RARITY_DRAWN: DRAWN, RARITY_RESPAWN: RESPAWN, RARITY_SKY: SKY });
})(globalThis.RH = globalThis.RH || {});
