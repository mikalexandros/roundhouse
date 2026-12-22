// The loot rotation: which guns turn up in a match, and where. Runs in the background; there is no setting.
//
// What can turn up, and how often, follows the rarity ladder (src/rarity.js): the higher the step, the rarer the draw,
// without exceptions. Every match draws its own roster from it:
//   - everything common and uncommon is always in it, the backbone of every match;
//   - three of the rare things, three or four of the epic ones and two or three of the legendary ones, picked at random.
//     What is not picked stays home this match, so no two matches feel alike.
//
// Weapon spots are grouped: a spot and its copy on the other side of the map are one group and always
// hold the same thing, so neither side is better stocked. A group keeps its gun for a streak of a few
// refills, then the gun moves on and the group draws something else; strong guns keep shorter streaks.
//
// Draws are fair rather than purely random: inside each tier a shuffled bag hands out every gun once
// before any comes round again, two groups try not to hold the same gun, and only a few groups may hold
// something epic or better at once. The middle spot (where a map has one) draws only from rare upwards.
// Matches are short (a spot is refilled only once or twice), so what lies there at the start matters most:
// the opening layout always shows something epic or better and something else that is at least rare, and spots try not to start with the same gun.
//
// All randomness comes from the match's own rand, so the host's match is the one both players see.
(function (RH) {
  'use strict';

  const TIERS = RH.RARITY_DRAWN, LADDER = RH.RARITY.filter((t) => TIERS[t.id].length);
  // How many of each step a match gets: [least, most]; steps not named here come whole.
  const PICK = { rare: [3, 3], epic: [3, 4], legendary: [2, 3] };
  // How many refills a group keeps its item for: [least, most]. Short, so spots keep moving on; strong ones move on at once.
  const STREAK = { common: [1, 2], uncommon: [1, 2], rare: [1, 2], epic: [1, 1], legendary: [1, 1] };
  const STREAK_CENTER = [1, 2];
  // The strong steps: only a few groups may hold one at once.
  const STRONG = { epic: 1, legendary: 1 };

  const shuffle = (rand, list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  const pickTier = (rand, odds, has) => {
    let total = 0;
    for (const k in odds) if (has(k)) total += odds[k];
    if (total <= 0) return 'common';
    let r = rand() * total;
    for (const k in odds) { if (!has(k)) continue; r -= odds[k]; if (r < 0) return k; }
    return 'common';
  };

  class Rotation {
    // spots: the game's pickups that are loot spots (each with side and center), in arena order.
    // ban: items this map has no use for.
    // make: what really comes out when an item is drawn, [item, make] (src/drek.js); on dice of its own.
    constructor(rand, spots, ban, make) {
      this.make = make || ((item) => [item, 0]);
      this.rand = rand;
      const allowed = (list) => (ban && ban.length ? list.filter((it) => !ban.includes(it)) : list);
      // Each match leans its own way: the odds are nudged a little (never enough to turn two steps of the ladder round).
      const jit = (v, spread) => v * (1 + (rand() * 2 - 1) * spread);
      this.odds = {}; this.oddsCenter = {}; this.roster = {}; this.bags = {};
      for (const t of LADDER) {
        this.odds[t.id] = jit(t.odds, 0.08);
        if (t.mid) this.oddsCenter[t.id] = jit(t.mid, 0.2);
        const all = shuffle(rand, allowed(TIERS[t.id])), n = PICK[t.id];
        this.roster[t.id] = n ? all.slice(0, n[0] + Math.floor(rand() * (n[1] - n[0] + 1))) : all;
        this.bags[t.id] = [];
      }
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
      // Epic or better at once on the plain spots: about one group in three, at least two.
      this.maxStrong = Math.max(2, Math.ceil(plain / 3));
      for (const g of this.groups) this.assign(g);
      // The opening layout always has something to run for: one group (the middle spot counts) starts epic or better, and
      // one more rare or better.
      const rankOf = (g) => RH.RARITY_BY[g.tier].rank;
      const plainGroups = shuffle(rand, this.groups.filter((g) => !g.center));
      for (const [least, tier] of [[4, 'epic'], [3, 'rare']]) {
        const good = this.groups.filter((g) => rankOf(g) >= least).length;
        if (good >= (least === 4 ? 1 : 2)) continue;
        const g = plainGroups.find((o) => rankOf(o) < least);
        if (g) this.assign(g, tier);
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
      const tier = force && this.roster[force] && this.roster[force].length ? force : pickTier(this.rand, g.center ? this.oddsCenter : this.odds, has);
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
