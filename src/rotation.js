// The loot rotation: which guns turn up in a match, and where. Runs in the background; there is no setting.
//
// Every match draws its own roster:
//   - the core guns (SMG, AR, shotgun, rifle) are always in it, the backbone of every match;
//   - a few casual extras, picked at random (two of launcher / Fles-Beng / Booget Bomb);
//   - a few specials, picked at random (two of ray gun / Stay Connected / Skeleton Gun / Karel / Yaraskyeet);
//   - everything else is an outsider: it can still turn up, but only now and then.
//
// Weapon spots are grouped: a spot and its copy on the other side of the map are one group and always
// hold the same thing, so neither side is better stocked. A group keeps its gun for a streak of a few
// refills, then the gun moves on and the group draws something else; strong guns keep shorter streaks.
//
// Draws are fair rather than purely random: inside each tier a shuffled bag hands out every gun once
// before any comes round again, two groups try not to hold the same gun, and only a few groups may hold
// a special at once. The middle spot (where a map has one) draws from the strong end of the roster.
//
// All randomness comes from the match's own rand, so the host's match is the one both players see.
(function (RH) {
  'use strict';

  const TIERS = {
    core: ['smg', 'ar', 'shotgun', 'rifle'],
    casual: ['launcher', 'bottle', 'boogie'],
    special: ['ray', 'stay', 'bone', 'meeuw', 'yeet'],
  };
  // How many of each optional tier make the roster.
  const PICK = { casual: 2, special: 2 };
  // Odds (percent) that a group's draw comes from each part of the roster.
  const ODDS = { core: 46, casual: 29, special: 16, outsider: 9 };
  // The middle spot leans strong: mostly the roster's specials.
  const ODDS_CENTER = { core: 0, casual: 18, special: 70, outsider: 12 };
  // How many refills a group keeps its gun for: [least, most].
  const STREAK = { core: [1, 3], casual: [1, 3], special: [1, 2], outsider: [1, 1] };
  const STREAK_CENTER = [1, 3];

  const shuffle = (rand, list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  const pickTier = (rand, odds, has) => {
    let total = 0;
    for (const k in odds) if (has(k)) total += odds[k];
    if (total <= 0) return 'core';
    let r = rand() * total;
    for (const k in odds) { if (!has(k)) continue; r -= odds[k]; if (r < 0) return k; }
    return 'core';
  };

  class Rotation {
    // spots: the game's pickups that are loot spots (each with side and center), in arena order.
    constructor(rand, spots) {
      this.rand = rand;
      // Each match leans its own way: the odds are nudged and the roster size varies, so no two feel alike.
      const jit = (v, spread) => Math.max(1, v * (1 + (rand() * 2 - 1) * spread));
      this.odds = {}; this.oddsCenter = {};
      for (const k in ODDS) this.odds[k] = jit(ODDS[k], 0.45);
      for (const k in ODDS_CENTER) this.oddsCenter[k] = ODDS_CENTER[k] ? jit(ODDS_CENTER[k], 0.3) : 0;
      const casual = shuffle(rand, TIERS.casual), special = shuffle(rand, TIERS.special);
      const nCasual = 1 + Math.floor(rand() * 3), nSpecial = 1 + Math.floor(rand() * 3);
      this.roster = {
        core: shuffle(rand, TIERS.core),
        casual: casual.slice(0, nCasual),
        special: special.slice(0, nSpecial),
        outsider: casual.slice(nCasual).concat(special.slice(nSpecial)),
      };
      this.bags = { core: [], casual: [], special: [], outsider: [] };
      // Pair each side-0 spot with the copy that follows it (the arena places an item, then its copy).
      this.groups = [];
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i], next = spots[i + 1];
        const g = { spots: [s], center: !!s.center, item: null, tier: null, left: 0, round: 0 };
        if (!s.center && s.side === 0 && next && next.side === 1 && !next.center) { g.spots.push(next); i++; }
        for (const k of g.spots) k.group = this.groups.length;
        this.groups.push(g);
      }
      const plain = this.groups.filter((g) => !g.center).length;
      // Specials (and outsiders) at once on the plain spots: about one group in four, at least one.
      this.maxStrong = Math.max(1, Math.round(plain / 4));
      for (const g of this.groups) this.assign(g);
    }

    // The next gun from a tier's bag, refilling (reshuffled) when it runs dry.
    fromBag(tier, avoid) {
      const bag = this.bags[tier];
      if (!bag.length) bag.push(...shuffle(this.rand, this.roster[tier]));
      // Skip a gun already lying in another group when the bag has something else.
      const i = bag.findIndex((it) => !avoid.has(it));
      return bag.splice(i >= 0 ? i : 0, 1)[0];
    }

    assign(g) {
      const held = new Set(), strong = { n: 0 };
      for (const o of this.groups) {
        if (o === g || !o.item) continue;
        held.add(o.item);
        if (!o.center && (o.tier === 'special' || o.tier === 'outsider')) strong.n++;
      }
      const roomy = g.center || strong.n < this.maxStrong;
      const has = (k) => this.roster[k].length > 0 && (roomy || (k !== 'special' && k !== 'outsider'));
      const tier = pickTier(this.rand, g.center ? this.oddsCenter : this.odds, has);
      // A gun just held here should move on, so avoid it too.
      if (g.item) held.add(g.item);
      g.tier = tier;
      g.item = this.fromBag(tier, held);
      const [a, b] = g.center ? STREAK_CENTER : STREAK[tier];
      // Counted in rounds: a round is one fill on each side of a pair (whichever side fills first starts it).
      g.left = a + Math.floor(this.rand() * (b - a + 1));
      // The copy still lying on the other side changes with it, so both sides always match.
      for (const k of g.spots) if (k.active && !k.dropped) k.item = g.item;
    }

    // Spot k (of its group) fills: what goes in it.
    fill(k) {
      const g = this.groups[k.group];
      if (!g) return k.item;
      k.fills = (k.fills || 0) + 1;
      if (k.fills > g.round) {
        // First fill of a new round: the streak counts down, and moves on when it is spent.
        g.round = k.fills;
        if (g.left <= 0) this.assign(g);
        g.left--;
      }
      return g.item;
    }
  }

  RH.Rotation = Rotation;
  RH.ROTATION_TIERS = TIERS;
})(globalThis.RH = globalThis.RH || {});
