// The loot rotation: which guns turn up in a match, where they lie and when. Runs in the background; there is no setting.
//
// What: the arsenal. Every match picks its own ten to fourteen things out of the twenty there are, and lives off those.
// The pick is balanced, not blind: always something for close by, for the middle distance and for far; enough of the
// plain guns; a way up when there is loot on the roofs; what the map needs (a launcher where there are tanks); and what
// was in the last match is less likely to be in this one. Now and then something from outside the arsenal turns up all
// the same: a stray. The chance grows with every draw that brings none, so there is nearly always one, and never a run.
// How rare a thing is still comes from the ladder (src/rarity.js); the ladder leans to the plain side early in a match
// and to the strong side late, but no step ever overtakes the one below it.
//
// Where: the places. Each map has about twice as many places as there are things lying about (src/places.js, worked out
// by tools/survey.js). A thing goes where it makes sense: a rifle to a long view, a shotgun to a tight corner; the plain
// guns near where people come in, the strong ones where it is dangerous and as far for one side as for the other. Then
// it moves on: once both copies are gone, something else turns up somewhere else. New loot fills the emptiest part of the
// map, not under anybody's nose, and something strong only where no one has a head start.
//
// When: a match opens with plain guns close to every spawn, a first prize a dozen seconds later. After that the supply
// follows the match: quicker when the map is picked clean and with more players, slower when plenty lies about. What
// nobody wants moves on. When there has been nothing strong for a while, the next thing is.
//
// Fair: everything lies there twice, once for each side, at the same moment and for as many takes; when one copy is
// used up the other does not stay behind for long. A place on the seam of a mirrored map holds one, as near for both.
//
// All dice are the rotation's own, rolled from the match's seed, so the host's match is the one everybody sees.
(function (RH) {
  'use strict';

  const TIERS = RH.RARITY_DRAWN, LADDER = RH.RARITY.filter((t) => TIERS[t.id].length), STRONG = { epic: 1, legendary: 1 }, PLAIN = { common: 1, uncommon: 1 };
  // What a thing is for, and the distance it is at home at: 0 in your face, 1 as far as you can see. Power-ups do not mind.
  const USE = {
    shotgun: ['close', 0], smg: ['close', 0.2], revolver: ['mid', 0.4], ar: ['mid', 0.5], burst: ['mid', 0.65], crossbow: ['far', 0.8], rifle: ['far', 1], bottle: ['trick', 0.35],
    launcher: ['blast', 0.5], quad: ['blast', 0.4], mini: ['mid', 0.35], boots: ['power', null], jetpack: ['power', null],
    boogie: ['trick', 0.3], meeuw: ['blast', 0.55], stay: ['mid', 0.45], yeet: ['trick', 0.7], storm: ['power', null], tp: ['power', null],
    ray: ['far', 0.85], groen: ['trick', 0.4], bone: ['blast', 0.7], smile: ['power', null],
  };
  const NEEDS = ['close', 'mid', 'far'], UPWARD = ['boots', 'jetpack'];
  // How dangerous a place each step belongs in.
  const RISK = { common: 0.2, uncommon: 0.42, rare: 0.62, epic: 0.82, legendary: 0.95 };
  // How much each step gains (or loses) between the first minute and the last.
  const TILT = { common: -0.4, uncommon: -0.25, rare: 0.1, epic: 0.7, legendary: 0.9 };
  // How often each copy fills before the thing moves on: [least, most].
  const FILLS = { common: [1, 2], uncommon: [1, 2], rare: [1, 2], epic: [1, 1], legendary: [1, 1] };
  // Seconds something may lie untouched, and what is left of a pair after the other copy is used up.
  const STALE = { common: 38, uncommon: 44, rare: 52, epic: 65, legendary: 75 }, LINGER = 15;
  // Strays: the chance on the first draw, what each draw without one adds (more on the big map, with its few draws), and the most it gets to.
  const STRAY = [0.01, 0.006, 0.2];
  const DROUGHT = 22;   // seconds without anything strong before the next draw makes up for it
  const FULL = 270;     // seconds after which a match counts as late, whatever the score

  const shuffle = (rand, list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  // One of a list by weight; -1 when none has any.
  const weigh = (rand, w) => {
    let total = 0; for (const v of w) total += v;
    if (!(total > 0)) return -1;
    let r = rand() * total;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; }
    return w.length - 1;
  };
  const tierOf = (item) => RH.ITEM_RARITY[item];

  class Rotation {
    // o.sky: high spots [[a, b], ...]; o.ban: things this map has no use for; o.must: things it cannot do without;
    // o.guns: 'all', 'plain' (nothing above rare) or 'none' (nothing lies about at all);
    // o.before: the arsenal of the match before; o.make: what really comes out when a thing is drawn, [item, make]
    // (src/drek.js). Puts its own pickups on game.pickups.
    constructor(game, o) {
      o = o || {};
      const arena = (this.arena = game.arena), rand = (this.rand = RH.rng((game.seed ^ 0x2f6e2b1) >>> 0));
      this.game = game;
      this.make = o.make || ((item) => [item, 0]);
      this.guns = o.guns || 'all';
      this.ban = (o.ban || []).concat(this.guns === 'plain' ? Object.keys(USE).filter((it) => STRONG[tierOf(it)]) : []);
      this.sky = o.sky || [];
      this.count = RH.clamp(o.count || 2, 2, 4);
      this.big = arena.w > 5000;
      this.reach = Math.sqrt(arena.w * arena.h) / 6; // two things closer than this are neighbours
      this.places = this.layPlaces();
      this.strays = 0; this.dry = 0; this.lastStrong = 0; this.checkT = 0; this.last = new Map();
      const center = arena.pickups.find((k) => k.center);
      const n = this.guns === 'none' ? 0 : Math.min(Math.round(this.places.length * 0.5) + this.count - 2, Math.max(1, this.places.length - 1), this.places.length);
      this.arsenal = this.pick(o.must || [], o.before || []);
      this.bags = {};
      this.groups = [];
      const spot = (g, side) => { const k = { id: game.pickups.length, x: 0, y: 0, z: 0, item: 'smg', side, loot: true, center: g.center, active: false, gone: false, timer: 0, wait: 0, dropped: false, ammo: null, up: 0, v: 0, group: this.groups.length }; g.spots.push(k); game.pickups.push(k); };
      const group = (mid) => { const g = { spots: [], left: [], center: !!mid, place: null, item: null, tier: null, lay: null, v: 0, stray: false, at: 0, spent: -1 }; spot(g, 0); if (!mid) spot(g, 1); this.groups.push(g); return g; };
      for (let i = 0; i < n; i++) group(false);
      this.plain = this.groups.slice();
      if (center && this.guns !== 'none') { const g = group(true); g.place = { x: center.x, y: center.y, z: center.z || 0, up: 0, solo: 1, view: 0.8, risk: 1, away: [] }; }
      if (n) this.open();
    }

    // The places of this map, both copies of each. A map without a survey makes do with the spots in its layout.
    layPlaces() {
      const A = this.arena, mirror = A.symmetry === 'mirror';
      let list = A.places;
      if (!list) {
        list = A.pickups.filter((k) => k.side === 0 && !k.center && k.item !== 'medkit' && k.item !== 'knol')
          .map((k) => ({ x: k.x, y: k.y, z: k.z || 0, up: k.up ? 1 : 0, solo: mirror && k.x === 0 ? 1 : 0, view: 0.5, risk: 0.5, away: A.spawns.map((s) => RH.hypot(s.x - k.x, s.y - k.y) * 1.2) }));
      }
      return list.map((p, i) => Object.assign({ i, at: p.solo ? [[p.x, p.y]] : [[p.x, p.y], [-p.x, mirror ? p.y : -p.y]] }, p));
    }

    // ---- What -------------------------------------------------------------------------------------------
    allowed(tier) { return TIERS[tier].filter((it) => !this.ban.includes(it)); }

    // The arsenal of this match: smaller on the maps where less lies about.
    pick(must, before) {
      const rand = this.rand, small = this.places.length <= 16, out = [], use = (it) => USE[it][0], was = new Set(before);
      // What fits the map is a little more likely, what everybody had last time a good deal less.
      const wide = this.places.length ? this.big ? 1 : 0.5 : 0.5;
      const like = (it) => (was.has(it) ? (PLAIN[tierOf(it)] ? 0.6 : 0.4) : 1) * (USE[it][1] === null ? 1 : 1 + 0.5 * (wide - 0.5) * (USE[it][1] - 0.5));
      const take = (list, more) => { const free = list.filter((it) => !out.includes(it)), i = weigh(rand, free.map((it) => like(it) * (more ? more(it) : 1))); if (i >= 0) out.push(free[i]); return i >= 0; };
      for (const it of must) if (!this.ban.includes(it)) out.push(it);
      // Plain: one for every distance, then up to the number with two of each step at least.
      const plain = this.allowed('common').concat(this.allowed('uncommon')), size = small ? 5 : this.big ? 7 : 6, of = (t) => out.filter((it) => tierOf(it) === t).length;
      for (const u of NEEDS) if (!out.some((it) => use(it) === u && PLAIN[tierOf(it)])) take(plain.filter((it) => use(it) === u));
      while (of('common') < 2) if (!take(this.allowed('common'))) break;
      while (of('uncommon') < 2) if (!take(this.allowed('uncommon'))) break;
      while (of('common') + of('uncommon') < size) if (!take(plain)) break;
      // The special things: rather two that differ than two of a kind.
      const differ = (it) => Math.pow(0.45, out.filter((q) => !PLAIN[tierOf(q)] && use(q) === use(it)).length);
      if (this.sky.length && !out.some((it) => UPWARD.includes(it))) take(UPWARD.filter((it) => !this.ban.includes(it)));
      // On a big map the launcher and a way up are always in: every other match a third rare thing comes instead of an epic one.
      const third = this.big && rand() < 0.5 ? 1 : 0;
      while (of('rare') < 2 + third) if (!take(this.allowed('rare'), differ)) break;
      const epic = small ? 2 : 3 - third, legend = small ? 1 + (rand() < 0.5 ? 1 : 0) : 2;
      while (of('epic') < epic) if (!take(this.allowed('epic'), differ)) break;
      while (of('legendary') < legend) if (!take(this.allowed('legendary'), differ)) break;
      return out;
    }

    // How far along the match is, 0 to 1: by the clock or by the leader's score, whichever is further.
    heat() {
      const g = this.game; let top = 0;
      if (g.players) for (const p of g.players) top = Math.max(top, p.score);
      return RH.clamp(Math.max(top / (g.toWin || 7), (g.time || 0) / FULL), 0, 1);
    }
    odds(center) {
      const h = this.heat() - 0.5, o = {};
      for (const t of LADDER) o[t.id] = center ? t.mid : t.odds * (1 + h * TILT[t.id]);
      return o;
    }
    // How many of the plain groups may hold something epic or better at once.
    most() { const n = this.plain.length; return Math.max(1, Math.round(n * (0.22 + 0.16 * this.heat()))); }
    strong(but) { return this.plain.filter((g) => g !== but && g.item && STRONG[g.tier]).length; }

    // The next thing of a step out of its bag: everything comes round once before anything does again.
    fromBag(tier, avoid) {
      const all = this.arsenal.filter((it) => tierOf(it) === tier), bag = this.bags[tier] || (this.bags[tier] = []);
      if (!bag.length) bag.push(...shuffle(this.rand, all));
      let i = bag.findIndex((it) => !avoid.has(it));
      // Only things that already lie about: look past the end of the bag before doubling up.
      if (i < 0) { const more = shuffle(this.rand, all).find((it) => !avoid.has(it) && !bag.includes(it)); if (more) return more; i = 0; }
      return bag.splice(i, 1)[0];
    }

    // What group g gets next: [item, is it a stray]. want: a list of steps to keep to.
    what(g, want) {
      const held = new Set(); for (const q of this.groups) if (q.item) held.add(q.item);
      const room = g.center || this.strong(g) < this.most(), odds = this.odds(g.center), steps = Object.keys(odds);
      const ok = (t) => (want ? want.includes(t) : room || !STRONG[t]);
      // Too long without anything to run for.
      if (this.guns === 'all' && !want && !g.center && room && this.game.time - this.lastStrong > DROUGHT && !this.strong(g)) want = ['epic', 'legendary'];
      // A match does not open with two of the same while there is something else to put down. Later on it may: the
      // ladder counts for more then.
      const have = (t, fresh) => this.arsenal.some((it) => tierOf(it) === t && !(fresh && held.has(it)));
      let i = weigh(this.rand, steps.map((t) => (ok(t) && have(t, !this.game.time) ? odds[t] : 0)));
      if (i < 0) i = weigh(this.rand, steps.map((t) => (ok(t) && have(t) ? odds[t] : 0)));
      const tier = i < 0 ? 'common' : steps[i];
      // A stray, of the same step: what stayed at home this match.
      if (this.game.time > 0) {
        const out = this.allowed(tier).filter((it) => !this.arsenal.includes(it) && !held.has(it)), chance = Math.min(STRAY[2], STRAY[0] + STRAY[1] * this.dry * (this.big ? 2.5 : 1));
        if (!this.groups.some((q) => q !== g && q.stray) && out.length && this.rand() < chance) { this.dry = 0; this.strays++; return [out[Math.floor(this.rand() * out.length)], true]; }
        this.dry++;
      }
      return [this.fromBag(tier, held), false];
    }

    // What lies on a high spot: the strong part of the arsenal or the Knol, seldom a stray.
    high() {
      // Plain guns only: the best there is of those.
      if (this.guns === 'plain') { const list = this.arsenal.filter((it) => tierOf(it) === 'rare'); return list[Math.floor(this.rand() * list.length)] || 'boots'; }
      const strong = (list) => list.filter((it) => STRONG[tierOf(it)] && it !== 'smile' && !this.ban.includes(it)), all = strong(Object.keys(USE));
      const lies = new Set(this.game.pickups.filter((k) => k.sky && !k.gone).map((k) => k.item)); for (const g of this.groups) lies.add(g.item);
      let list = strong(this.arsenal);
      if (this.game.time > 0 && this.rand() < 0.12) list = all.filter((it) => !this.arsenal.includes(it));
      list = list.concat('knol');
      return list[Math.max(0, weigh(this.rand, list.map((it) => (lies.has(it) ? 0.2 : 1))))];
    }

    // ---- Where ------------------------------------------------------------------------------------------
    // Distance from (x, y) to the nearer copy of a place (on the same plate).
    near(p, x, y, up) { if (up !== undefined && up !== p.up) return Infinity; let d = Infinity; for (const [a, b] of p.at) d = Math.min(d, RH.hypot(a - x, b - y)); return d; }
    apart(p, q) { let d = Infinity; for (const [x, y] of q.at) d = Math.min(d, this.near(p, x, y, q.up)); return d; }
    // How far it is on foot to a place (either copy) from spawn i. Spawns come in pairs, one a side.
    walk(p, i) { const a = p.away; if (!a.length) return Infinity; const j = i ^ 1; return p.solo || a[j] === undefined ? a[i] : Math.min(a[i], a[j]); }

    // Can something lie there right now? (Crates, wagons, tanks, loose walls and ferries move.)
    clear(p) {
      const g = this.game; if (!g.deck || !g.players) return true;
      return p.at.every(([x, y]) => { const q = { x, y, z: p.z, veh: -1, inv: p.up }; g.collide(q); return RH.hypot(q.x - x, q.y - y) < 1; });
    }

    // Where this thing should lie: every free place weighed. lead: the opening, when reaching everybody comes first.
    where(g, item, lead) {
      const tier = tierOf(item), range = USE[item][1], game = this.game, now = game.time || 0, strong = !!STRONG[tier], S = this.arena.spawns.length;
      const others = this.plain.filter((q) => q !== g && q.place && q.item), folk = (game.players || []).filter((p) => p.alive);
      const free = this.places.filter((p) => p !== g.place && !others.some((q) => q.place === p));
      // How far everybody is from a plain gun as it is.
      let gain = null;
      if (PLAIN[tier] && S) {
        const guns = others.filter((q) => PLAIN[q.tier]), base = [];
        for (let i = 0; i < S; i++) { let d = this.reach * 7; for (const q of guns) d = Math.min(d, this.walk(q.place, i)); base.push(d); }
        gain = free.map((p) => { let s = 0; for (let i = 0; i < S; i++) s += Math.max(0, base[i] - this.walk(p, i)); return s; });
        const top = Math.max(...gain) || 1; gain = gain.map((v) => v / top);
      }
      const w = free.map((p, i) => {
        let v = Math.exp(-3.4 * Math.abs(RISK[tier] - p.risk)) * (range === null ? 0.4 : Math.exp(-2.6 * Math.abs(range - p.view)));
        if (strong && p.risk < 0.5) v *= 1e-6;
        if (gain) v = lead ? Math.sqrt(v) * Math.exp(6 * gain[i]) : v * (0.4 + 1.6 * gain[i]);
        // Not next to what lies there already, least of all next to the same kind of thing.
        for (const q of others) { const d = this.apart(p, q.place) / this.reach; if (d < 1) v *= Math.max(0.06, d * d) * (USE[q.item][0] === USE[item][0] ? 0.5 : 1); }
        // Not where something was just now.
        const ago = now - (this.last.has(p.i) ? this.last.get(p.i) : -999); if (ago < 45) v *= 0.15 + 0.85 * ago / 45;
        // A way up belongs near something worth going up for.
        if (UPWARD.includes(item) && this.sky.length) { let d = Infinity; for (const [q] of this.sky) d = Math.min(d, this.near(p, q.x, q.y)); v *= 1 + 1.5 * Math.exp(-d / this.reach); }
        // Not under anybody's nose; and something strong where nobody has a head start.
        if (folk.length) {
          const d = folk.map((q) => this.near(p, q.x, q.y, this.game.plumb ? q.inv : undefined)).sort((a, b) => a - b);
          if (d[0] < 280) v *= 0.08;
          if (strong && d.length > 1 && Number.isFinite(d[1])) v *= Math.exp(-(d[1] - d[0]) / (this.reach * 2.5));
        }
        return v;
      });
      // The first choice that is not blocked at the moment.
      for (let n = free.length; n > 0; n--) { const i = weigh(this.rand, w); if (i < 0) break; if (this.clear(free[i])) return free[i]; w[i] = 0; }
      return g.place || free[0];
    }

    // ---- When -------------------------------------------------------------------------------------------
    // Seconds until something of this kind is there, as things are now.
    pace(item) {
      let on = 0, all = 0; for (const g of this.plain) for (const k of g.spots) { if (g.place && g.place.solo && k.side) continue; all++; if (k.active) on++; }
      return RH.RARITY_RESPAWN[item] * (1.12 - 0.12 * this.count) * (0.65 + 0.6 * (all ? on / all : 1)) * (0.9 + 0.2 * this.rand());
    }

    // The first things of a match.
    open() {
      const rand = this.rand, todo = this.plain.slice(), steps = Object.keys(PLAIN), first = Math.max(2, Math.round(todo.length * (this.big ? 0.75 : 0.4)));
      // Plain guns within reach of every spawn, there from the start, each for another distance as far as that goes.
      const uses = shuffle(rand, NEEDS);
      for (let i = 0; i < first; i++) {
        const g = todo.shift(), lies = this.groups.map((q) => q.item), ours = this.arsenal.filter((it) => PLAIN[tierOf(it)] && it !== 'bottle' && !lies.includes(it));
        const fit = ours.filter((it) => USE[it][0] === uses[i % 3]), list = fit.length ? fit : ours;
        this.lay(g, list.length ? list[Math.floor(rand() * list.length)] : this.fromBag('common', new Set()), 0, { lead: true });
      }
      // Something to run for: a prize after a dozen seconds, something rare before that.
      if (todo.length) this.lay(todo.shift(), this.what({ center: false }, ['epic', 'legendary'])[0], 11 + rand() * 4);
      if (todo.length) this.lay(todo.shift(), this.what({ center: false }, ['rare'])[0], 5 + rand() * 3);
      for (const g of todo) this.lay(g, this.what(g, steps)[0], 1.5 + rand() * 7);
      for (const g of this.groups) if (g.center) this.lay(g, this.what(g)[0], 9);
    }

    // Puts item down for group g, to be there in `wait` seconds.
    lay(g, item, wait, o) {
      const now = this.game.time || 0;
      if (g.place && !g.center) this.last.set(g.place.i, now);
      if (!g.center) g.place = this.where(g, item, o && o.lead);
      g.item = item; g.tier = tierOf(item); g.stray = !!(o && o.stray); g.at = now + wait; g.spent = -1;
      [g.lay, g.v] = this.make(item);
      const [a, b] = g.stray ? [1, 1] : FILLS[g.tier], n = a + Math.floor(this.rand() * (b - a + 1)), P = g.place;
      g.spots.forEach((k, i) => {
        const at = P.at ? P.at[i] : [P.x, P.y];
        g.left[i] = at ? n : 0;
        k.gone = !at; k.active = !!at && wait <= 0; k.timer = k.wait = Math.max(0, wait);
        if (at) { k.x = at[0]; k.y = at[1]; k.z = P.z; k.up = P.up; k.dry = undefined; }
        k.item = g.lay; k.v = g.v;
      });
      if (STRONG[g.tier] && !g.center) this.lastStrong = Math.max(this.lastStrong, g.at);
    }
    next(g) { const [item, stray] = this.what(g); this.lay(g, item, this.pace(item), { stray }); }

    // Somebody took k.
    taken(k) {
      const g = this.groups[k.group], i = g.spots.indexOf(k);
      if (STRONG[g.tier] && !g.center) this.lastStrong = this.game.time;
      g.at = this.game.time;
      if (--g.left[i] > 0) { k.timer = k.wait = this.pace(g.item); return; }
      if (g.left.some((n) => n > 0)) { k.gone = true; if (g.spent < 0) g.spent = this.game.time; } else this.next(g);
    }

    // Now and then: what has lain there too long moves on, if nobody is near it.
    step() {
      const now = this.game.time;
      if (now < this.checkT) return;
      this.checkT = now + 0.5;
      const wide = this.big ? 900 : 420, slow = this.big ? 2 : 1;
      if (this.strong()) this.lastStrong = now;
      for (const g of this.plain) {
        const old = now - g.at > STALE[g.tier] * slow, alone = g.spent >= 0 && now - g.spent > LINGER * slow;
        if (!old && !alone) continue;
        if (this.game.players.some((p) => p.alive && g.spots.some((k) => !k.gone && RH.hypot(p.x - k.x, p.y - k.y) < wide))) continue;
        this.next(g);
      }
    }
  }

  RH.Rotation = Rotation;
  RH.LOOT_USE = USE;
})(globalThis.RH = globalThis.RH || {});
