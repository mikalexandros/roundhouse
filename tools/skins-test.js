// node tools/skins-test.js: player-made skins (src/skins.js) and the skin maker's ideas (src/skinideas.js).
'use strict';
globalThis.RH = {};
for (const f of ['geom', 'skeleton', 'rig', 'skins', 'body', 'skinideas']) require(`../src/${f}.js`);
const RH = globalThis.RH, S = RH.skins, I = RH.skinIdeas;
let n = 0, bad = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('  FAIL ' + what); } };
const J = JSON.stringify;
// A place on the body is looked up by the page; here any will do.
const placed = (s) => { s = JSON.parse(J(s)); for (const d of s.decals) delete d.at; return s; };
// What is made is what comes back after saving or being sent.
const safe = (s, what) => { const q = placed(s), r = S.sanitize(q); ok(r && J(r.parts) === J(q.parts), what + ': parts change when made safe'); ok(r && r.decals.length === q.decals.length && r.name === q.name && r.kind === q.kind && r.iris === q.iris, what + ': something is lost when made safe'); for (const d of q.decals) ok(d.k !== 'shape' || S.SHAPES.includes(d.s), what + ': no such shape ' + d.s); };

for (const b of ['blank', 0, 1, 2, 3]) for (const k of [0, 1, 2]) safe(S.make(b, k), `base ${b}/${k}`);
for (const t of I.THEMES) safe(I.theme(t), 'theme ' + t.name);
for (let i = 0; i < 400; i++) { const s = I.invent(i * 7919); safe(s, 'invent ' + i); safe(I.mutate(s, i), 'mutate ' + i); }
ok(J(I.invent(5).parts) === J(I.invent(5).parts), 'same seed, another skin');

// Words.
for (const w of ['lava ninja', 'red tiger 07', 'glowing hex robot', 'xyzzy', 'dark blue', 'gold', 'chrome skull', '', '<b>', 'constructor __proto__', 'épée 9000']) for (let i = 0; i < 9; i++) safe(I.fromWords(w, 0, i).skin, `"${w}" ${i}`);
for (const t of I.THEMES) for (const w of t.words) ok(I.THEMES.filter((q) => q.words.includes(w)).length === 1, 'two themes for ' + w);
ok(I.colours(I.fromWords('red', 0, 0).skin)[0] === '#c8202a', 'red is not red');
ok(I.fromWords('red tiger 07', 0, 0).skin.decals.some((d) => d.k === 'text' && d.s === '07'), 'no number on the back');
ok(I.fromWords('tigers', 0, 0).skin.parts.JACKET.pt === S.PATTERNS.indexOf('Tiger'), 'tigers have no stripes');
ok(I.fromWords('hooded ninja', 0, 4).skin.kind === 1 && I.fromWords('lava blorp', 0, 0).unknown.join() === 'blorp', 'words read wrong');

// Locks, keeping, colours.
{
  const mine = S.make(0, 1), now = I.theme(I.THEMES[0]);
  mine.parts.BOOT.c = '#123456'; mine.paint = { 1: 'AAAA' }; mine.decals = [{ k: 'text', s: 'ME' }];
  const a = I.keep(mine, now, { locks: new Set(['BOOT']), paint: true }), b = I.keep(mine, now, { body: true, stickers: true });
  ok(a.parts.BOOT.c === '#123456' && a.parts.JACKET.c === now.parts.JACKET.c && a.paint[1] === 'AAAA' && a.id === mine.id && a.kind === now.kind, 'a locked part changed');
  ok(b.kind === 1 && b.decals[0].s === 'ME' && b.parts.SKIN.c === mine.parts.SKIN.c && !b.paint[1], 'what is kept changed');
  const s = I.theme(I.THEMES.find((t) => t.name === 'Tiger')), p = ['#112233', '#223344', '#334455', '#445566', '#556677'];
  I.recolour(s, p, new Set(['CAP']));
  ok(J(I.colours(s)) === J(p) && s.parts.JACKET.pc === p[3] && s.parts.CAP.c !== I.shade(p[0], 0.8), 'five colours: not taken over');
  const px = []; for (let i = 0; i < 400; i++) px.push(...(i < 250 ? [200, 20, 20, 255] : i < 350 ? [20, 20, 30, 255] : [250, 220, 40, 255]));
  const q = I.fromPixels(px); ok(q.length === 5 && q[0] === '#c81414' && q[2] === '#fadc28', 'colours of a picture: ' + q); ok(I.fromPixels([0, 0, 0, 0]) === null, 'an empty picture has colours');
}
// Skins from before the new fields, and nonsense.
{
  const old = S.make(1, 0); for (const k in old.parts) for (const f of ['pg', 'fx', 'fs']) delete old.parts[k][f];
  const s = S.sanitize(old); ok(s.parts.JACKET.fx === 0 && s.parts.JACKET.pg === 0 && s.parts.JACKET.fs === 1, 'an old skin does not load');
  old.parts.JACKET = { pt: 999, fx: 'x', fs: -4, pg: 1e9, c: 'red' }; old.decals = Array(40).fill({ k: 'shape', s: 'star', st: 99, g: 99 });
  const w = S.sanitize(old), j = w.parts.JACKET; ok(j.pt === S.PATTERNS.length - 1 && j.fx === 0 && j.fs === 0.1 && j.pg === 3, 'nonsense gets through'); ok(w.decals.length === S.MAX_DECALS && w.decals[0].st === 4 && w.decals[0].g === 3 && S.slots(w).length <= S.SLOTS, 'sticker nonsense gets through');
}
console.log(bad ? `${bad} of ${n} failed` : `all ${n} checks passed`);
process.exit(bad ? 1 : 0);
