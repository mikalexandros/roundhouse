// The loot rotation: which guns turn up in a match, and where. Runs in the background; there is no setting.
//
// Every match draws its own roster:
//   - the core guns (SMG, AR, shotgun, rifle) are always in it, the backbone of every match;
//   - casual extras, picked at random (two or three of launcher / Fles-Beng / Booget Bomb / Spring Boots / jetpack,
//     the last not a gun but one big double jump, see src/sim.js);
//   - specials, picked at random (two to four of ray gun / Stay Connected / Karel / Yaraskyeet / Die Groene / Smile Dog,
//     the last not a gun at all but a dog at heel for 40 s, see src/smile.js);
//   - the Skeleton Gun is a legend of its own: in most matches' rosters, but drawn far less often than a special;
//   - everything else is an outsider: it can still turn up, but only now and then.
//
// Weapon spots are grouped: a spot and its copy on the other side of the map are one group and always
// hold the same thing, so neither side is better stocked. A group keeps its gun for a streak of a few
// refills, then the gun moves on and the group draws something else; strong guns keep shorter streaks.
//
// Draws are fair rather than purely random: inside each tier a shuffled bag hands out every gun once
// before any comes round again, two groups try not to hold the same gun, and only a few groups may hold
// a special at once. The middle spot (where a map has one) draws from the strong end of the roster.
// Matches are short (a spot is refilled only once or twice), so what lies there at the start matters most:
// the opening layout always shows a couple of specials, and spots try not to start with the same gun.
//
// All randomness comes from the match's own rand, so the host's match is the one both players see.
(function (RH) {
  'use strict';

  const TIERS = {
    core: ['smg', 'ar', 'shotgun', 'rifle'],
    casual: ['launcher', 'bottle', 'boogie', 'boots', 'jetpack'],
    special: ['ray', 'stay', 'meeuw', 'yeet', 'groen', 'smile'],
    legend: ['bone'],
  };
  // Odds (percent) that a group's draw comes from each part of the roster.
  const ODDS = { core: 38, casual: 28, special: 24, legend: 4, outsider: 6 };
  // The middle spot leans strong: mostly the roster's specials.
  const ODDS_CENTER = { core: 0, casual: 14, special: 62, legend: 10, outsider: 14 };
  // How many refills a group keeps its gun for: [least, most]. Short, so spots keep moving on.
  const STREAK = { core: [1, 2], casual: [1, 2], special: [1, 1], legend: [1, 1], outsider: [1, 1] };
  const STREAK_CENTER = [1, 2];
  // The strong tiers: only a few groups may hold one at once.
  const STRONG = { special: 1, legend: 1, outsider: 1 };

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
    // ban: items this map has no use for.
    // make: what really comes out when an item is drawn, [item, make] (src/drek.js); on dice of its own.
    constructor(rand, spots, ban, make) {
      this.make = make || ((item) => [item, 0]);
      this.rand = rand;
      const allowed = (list) => (ban && ban.length ? list.filter((it) => !ban.includes(it)) : list);
      // Each match leans its own way: the odds are nudged and the roster size varies, so no two feel alike.
      const jit = (v, spread) => Math.max(1, v * (1 + (rand() * 2 - 1) * spread));
      this.odds = {}; this.oddsCenter = {};
      for (const k in ODDS) this.odds[k] = jit(ODDS[k], 0.45);
      for (const k in ODDS_CENTER) this.oddsCenter[k] = ODDS_CENTER[k] ? jit(ODDS_CENTER[k], 0.3) : 0;
      const casual = shuffle(rand, allowed(TIERS.casual)), special = shuffle(rand, allowed(TIERS.special));
      const nCasual = 2 + Math.floor(rand() * 2), nSpecial = 2 + Math.floor(rand() * 3);
      const legend = rand() < 0.75;
      this.roster = {
        core: shuffle(rand, TIERS.core),
        casual: casual.slice(0, nCasual),
        special: special.slice(0, nSpecial),
        legend: legend ? TIERS.legend.slice() : [],
        outsider: casual.slice(nCasual).concat(special.slice(nSpecial), legend ? [] : TIERS.legend),
      };
      this.bags = { core: [], casual: [], special: [], legend: [], outsider: [] };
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
      // Specials (legends, outsiders) at once on the plain spots: about one group in three, at least two.
      this.maxStrong = Math.max(2, Math.ceil(plain / 3));
      for (const g of this.groups) this.assign(g);
      // The opening layout always shows some variety: at least two groups (the middle spot counts) start on a special.
      const want = Math.min(2, this.roster.special.length, plain);
      const plainGroups = shuffle(rand, this.groups.filter((g) => !g.center));
      let have = this.groups.filter((g) => g.tier === 'special').length;
      for (const g of plainGroups) {
        if (have >= want) break;
        if (g.tier === 'special') continue;
        if (g.tier === 'legend' || g.tier === 'outsider') continue;
        this.assign(g, 'special');
        have++;
      }
    }

    // The next gun from a tier's bag, refilling (reshuffled) when it runs dry.
    fromBag(tier, avoid) {
      const bag = this.bags[tier];
      if (!bag.length) bag.push(...shuffle(this.rand, this.roster[tier]));
      // Skip a gun already lying in another group when the bag has something else.
      const i = bag.findIndex((it) => !avoid.has(it));
      return bag.splice(i >= 0 ? i : 0, 1)[0];
    }

    // force: draw from this tier whatever the odds say (the opening layout uses it).
    assign(g, force) {
      const held = new Set(), strong = { n: 0 };
      for (const o of this.groups) {
        if (o === g || !o.item) continue;
        held.add(o.item);
        if (!o.center && STRONG[o.tier]) strong.n++;
      }
      const roomy = g.center || strong.n < this.maxStrong;
      const has = (k) => this.roster[k].length > 0 && (roomy || !STRONG[k]);
      const tier = force && this.roster[force].length ? force : pickTier(this.rand, g.center ? this.oddsCenter : this.odds, has);
      // A gun just held here should move on, so avoid it too.
      if (g.item) held.add(g.item);
      g.tier = tier;
      g.item = this.fromBag(tier, held);
      [g.lay, g.v] = this.make(g.item);
      const [a, b] = g.center ? STREAK_CENTER : STREAK[tier];
      // Counted in rounds: a round is one fill on each side of a pair (whichever side fills first starts it).
      g.left = a + Math.floor(this.rand() * (b - a + 1));
      // The copy still lying on the other side changes with it, so both sides always match.
      for (const k of g.spots) if (k.active && !k.dropped) { k.item = g.lay; k.v = g.v; }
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
      return g.lay;
    }
  }

  RH.Rotation = Rotation;
  RH.ROTATION_TIERS = TIERS;
})(globalThis.RH = globalThis.RH || {});
