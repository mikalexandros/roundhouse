// Ideas for the skin maker (skins.html): looks for a part, ready themes, colour sets, a reader of plain words
// ("frozen samurai", "red tiger 07") and changes on a skin that is there already. Rules only, nothing drawn here.
//
//   RH.skinIdeas.fromWords(text, seed, i)   { skin, unknown }: the i-th try at what was asked for
//   RH.skinIdeas.invent(seed)               a new skin out of nothing
//   RH.skinIdeas.mutate(skin, seed)         the same skin with a few things changed
//   RH.skinIdeas.keep(old, now, what)       now, with what must stay taken from old
// A sticker made here says where it goes by name (at); skinlab.js looks up the spot on the body.
(function (RH) {
  'use strict';
  const S = RH.skins;

  // ---------- colour ----------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hexOf = (c) => '#' + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const shade = (h, k) => hexOf(rgb(h).map((v) => v * k));
  function toHsl(h) {
    const [r, g, b] = rgb(h).map((v) => v / 255), a = Math.max(r, g, b), i = Math.min(r, g, b), d = a - i, l = (a + i) / 2;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1)), u = a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [u * 60, s, l];
  }
  function hsl(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
    const f = (n) => { const k = (n + h / 30) % 12; return (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; };
    return hexOf([f(0), f(8), f(4)]);
  }
  const shift = (h, dh, ds, dl) => { const c = toHsl(h); return hsl(c[0] + dh, c[1] * (1 + ds), c[2] + dl * (dl > 0 ? 1 - c[2] : c[2])); };

  // ---------- five colours dress everything ----------
  const ROLES = ['Main', 'Second', 'Accent', 'Leather', 'Metal'];
  // Which of the five a part takes, and how much darker or lighter.
  const PART = {
    JACKET: [0, 1], KNIT: [0, 1], CAP: [0, 0.8], JDARK: [0, 0.62], TROUSER: [1, 1], LINING: [1, 0.8], CANVAS: [1, 1.15], BAND: [2, 1], SCARF: [2, 1], BANDANA: [2, 0.9],
    BLANKET: [2, 0.75], FLEECE: [2, 1.2], LACE: [2, 1], BOOT: [3, 1], GLOVE: [3, 1], BELT: [3, 0.9], STRAP: [3, 0.85], PATCH: [3, 1.1], SOLE: [3, 0.5], RUBBER: [3, 0.6],
    METAL: [4, 1], BRASS: [4, 1], LENS: [4, 0.6],
  };
  const FIELDS = ['f', 'r', 'm', 'g', 'pt', 'pc', 'ps', 'pa', 'pg', 'fx', 'fs'];
  const colours = (s) => [s.kind === 2 ? 'KNIT' : 'JACKET', 'TROUSER', 'BAND', 'BOOT', 'BRASS'].map((n) => s.parts[n].c);
  // The five colours of a skin changed, in patterns and stickers too. locks: parts to leave alone.
  function recolour(s, pal, locks) {
    const was = colours(s), swap = (c) => { const i = was.indexOf(c); return i < 0 ? c : pal[i]; };
    for (const n in PART) {
      if (locks && locks.has(n)) continue;
      const p = s.parts[n], [role, k] = PART[n];
      if (pal[role] !== was[role]) p.c = shade(pal[role], k);
      p.pc = swap(p.pc);
    }
    for (const d of s.decals) { d.c = swap(d.c); if (d.o) d.o = swap(d.o); }
    return s;
  }
  function shiftAll(s, dh, ds, dl, locks) {
    for (const n in PART) if (!locks || !locks.has(n)) { const p = s.parts[n]; p.c = shift(p.c, dh, ds, dl); p.pc = shift(p.pc, dh, ds, dl); }
    for (const d of s.decals) { d.c = shift(d.c, dh, ds, dl); if (d.o) d.o = shift(d.o, dh, ds, dl); }
    return s;
  }
  const PALETTES = [
    ['Ember', '#d8431f', '#2a1a16', '#ffb43a', '#3a2219', '#c98a3a'], ['Lagoon', '#1f8f94', '#123340', '#ffd166', '#2b2622', '#d8c08a'],
    ['Forest', '#3f5a2c', '#2f2a1c', '#c9b458', '#4a3221', '#8a8468'], ['Midnight', '#1c2a55', '#12131c', '#6fb7ff', '#22222c', '#a9b4c8'],
    ['Candy', '#ff8fc0', '#7fd8e8', '#fff27a', '#ffffff', '#ffd0e4'], ['Royal', '#4a2a8a', '#1e1636', '#f2c94c', '#2a1a2a', '#e0b040'],
    ['Desert', '#c9a26a', '#7a5a3a', '#b8452a', '#5a3a22', '#a08a5a'], ['Snow', '#e8eef2', '#8fa3b2', '#3f8fd0', '#4a5058', '#c8d0d8'],
    ['Toxic', '#2a2f22', '#1a1c16', '#a8ff2a', '#2c2c26', '#6a7a4a'], ['Sunset', '#ff6a4a', '#5a2a5a', '#ffc46a', '#3a1c2c', '#e8a070'],
    ['Mono', '#2c2c2e', '#161617', '#f0f0f0', '#1c1c1c', '#9a9a9a'], ['Retro', '#e0a030', '#2f6a68', '#d8502a', '#5a3a26', '#c8b080'],
    ['Cherry', '#a8102a', '#f0e8e0', '#1a1416', '#3a1216', '#d8d0c8'], ['Mint', '#9fe0c0', '#38564e', '#ff8a70', '#f0ead8', '#b8c8b8'],
    ['Cyber', '#1a1626', '#0e0d16', '#ff2fa0', '#1c1a24', '#2fe8ff'], ['Rust', '#8a4a2a', '#4a4438', '#4fa090', '#32261c', '#8a7a68'],
  ].map(([name, ...c]) => ({ name, c }));

  // ---------- looks for one part ----------
  // Only what makes the material: a colour comes along where the material is nothing without it.
  const plain = { r: 0.9, m: 0, g: 0, pt: 0, pg: 0, fx: 0 };
  const STYLES = [
    ['Cotton', { f: 0 }], ['Leather', { f: 1, r: 0.5 }], ['Wool', { f: 9, r: 0.98 }], ['Knit', { f: 5 }], ['Corduroy', { f: 6 }], ['Rubber', { f: 4, r: 0.6 }],
    ['Plastic', { f: 3, r: 0.25 }], ['Satin', { f: 3, r: 0.4, fx: 6, pc: '#ffffff' }], ['Steel', { f: 3, r: 0.3, m: 0.9, c: '#a5a9ae' }], ['Gold', { f: 3, r: 0.24, m: 1, c: '#f0b83c' }], ['Copper', { f: 3, r: 0.3, m: 1, c: '#d8794a' }], ['Chrome', { f: 3, r: 0.06, m: 1, c: '#e8ecf0' }],
    ['Neon', { f: 3, r: 0.5, g: 0.9 }], ['Lava', { f: 3, r: 0.8, c: '#1c1210', pt: 18, pc: '#ff5a14', pg: 1.8, ps: 0.08, fx: 4, fs: 1 }], ['Ice', { f: 3, r: 0.12, m: 0.1, c: '#bfe6f5', pt: 18, pc: '#ffffff', pg: 0.3, ps: 0.09 }], ['Galaxy', { f: 3, r: 0.45, c: '#0c0a20', pt: 19, pc: '#7a3fd0', pg: 0.9, ps: 0.05 }],
    ['Circuit', { f: 3, r: 0.4, c: '#0d1614', pt: 17, pc: '#2fffb0', pg: 1.2, ps: 0.05, fx: 1, fs: 0.6 }], ['Carbon', { f: 3, r: 0.3, m: 0.3, c: '#101113', pt: 16, pc: '#3a3d42', ps: 0.02 }], ['Snake', { f: 1, r: 0.35, c: '#5a7a2a', pt: 10, pc: '#1c2410', ps: 0.03 }], ['Rainbow', { f: 3, r: 0.5, g: 0.35, fx: 2, fs: 1 }],
    ['Chameleon', { f: 3, r: 0.2, m: 0.5, c: '#5a2fd0', fx: 6, pc: '#20e0b0' }], ['Hologram', { f: 3, r: 0.3, c: '#2a90c8', g: 0.2, pt: 1, pc: '#8ff0ff', pg: 0.6, ps: 0.012, fx: 3, fs: 0.8 }], ['Polished', { f: 3, r: 0.18, m: 0.6, fx: 5, fs: 1 }], ['Bone', { f: 3, r: 0.7, c: '#e2d8be', pt: 18, pc: '#8a7c5e', ps: 0.12 }],
  ].map(([name, o]) => ({ name, o: Object.assign({}, plain, o) }));
  const style = (name, more) => Object.assign({}, STYLES.find((s) => s.name === name).o, { c: undefined }, more);

  // ---------- themes ----------
  // p: the five colours. main, second, accent, leather, metal, skin, hair: what else those parts get. A pattern's
  // colour (pc) may be the number of one of the five. d: stickers [kind, what, where, size, colour, more].
  const T = (name, words, p, o) => Object.assign({ name, words: words.split(' '), p }, o);
  const THEMES = [
    T('Lava', 'lava magma volcano fire demon hell inferno burning', ['#1c1210', '#241512', '#ff5a14', '#1a100e', '#ff9a3a'], { main: style('Lava', { pc: 2 }), second: style('Lava', { pc: 2, ps: 0.1 }), accent: { g: 1.4, fx: 4 }, skin: { c: '#5a2a1c' }, hair: { c: '#ff5a14', g: 1.2 }, eyes: ['#ff8a1a', '#ffe08a'], d: [['shape', 'flame', 'back', 0.24, 2, { g: 1.8 }]] }),
    T('Frost', 'ice frost frozen snow winter arctic cold glacier', ['#bfe6f5', '#6f9fc0', '#ffffff', '#3a5a78', '#e8f4fa'], { main: style('Ice'), second: { f: 3, r: 0.3, pt: 8, pc: 2, ps: 0.05 }, accent: { f: 9 }, skin: { c: '#a8c4d8' }, hair: { c: '#f0f8ff' }, eyes: ['#4fc8ff', '#e0f8ff'], kind: 1 }),
    T('Midas', 'gold golden midas king rich treasure trophy', ['#f0b83c', '#8a5a14', '#fff0b0', '#5a3410', '#ffd060'], { main: style('Gold', { fx: 5, fs: 0.8 }), second: style('Satin', { pc: '#ffd98a' }), accent: { f: 3, r: 0.3, m: 1 }, metal: { r: 0.1, m: 1 }, eyes: ['#c98a10', '#ffe890'], d: [['shape', 'crown', 'back', 0.24, 2, { o: '#5a3410' }]] }),
    T('Chrome', 'chrome silver steel robot android machine cyborg metal', ['#d8dee4', '#4a5058', '#2fc8ff', '#22262a', '#ffffff'], { main: style('Chrome'), second: { f: 3, r: 0.25, m: 0.9, pt: 9, pc: 3, ps: 0.05 }, accent: { f: 3, g: 0.9, fx: 1 }, skin: { c: '#a8b0b8', f: 3, r: 0.2, m: 0.95 }, hair: { c: '#5a6068', f: 3, m: 0.8 }, eyes: ['#2fc8ff', '#e0ffff'], beard: 0 }),
    T('Neon', 'neon cyber cyberpunk glow synthwave tron arcade', ['#14101e', '#0e0c16', '#ff2fa0', '#1a1624', '#2fe8ff'], { main: style('Circuit', { pc: 4 }), second: { f: 3, r: 0.4, pt: 22, pc: 0, ps: 0.12 }, accent: style('Neon'), metal: { g: 1.4 }, hair: { c: '#ff2fa0', g: 0.6 }, eyes: ['#2fe8ff', '#ffffff'], d: [['shape', 'triangle', 'back', 0.24, 2, { g: 2 }]] }),
    T('Galaxy', 'galaxy space cosmic universe nebula astronaut cosmos', ['#0c0a20', '#141030', '#7a3fd0', '#1a1430', '#c8b8ff'], { main: style('Galaxy', { pc: 2 }), second: style('Galaxy', { pc: '#2060c0', ps: 0.07 }), accent: { fx: 6, pc: '#40e0ff', f: 3, r: 0.4 }, hair: { c: '#3a2a80' }, eyes: ['#8a5aff', '#e0d0ff'], d: [['shape', 'moon', 'back', 0.24, '#f0e8c0', { g: 1 }]] }),
    T('Zombie', 'zombie undead rotten dead corpse infected', ['#5a5a48', '#3f3a30', '#6a1a1a', '#2f2820', '#6a6050'], { main: { pt: 7, pc: 2, ps: 0.09 }, second: { pt: 7, pc: '#2a1a14', ps: 0.07 }, skin: { c: '#7f9a68', pt: 7, pc: '#4a5a38', ps: 0.05 }, hair: { c: '#2a2a22' }, eyes: ['#d8e060', '#f8ffb0'], grime: 1, beard: 0.6 }),
    T('Skeleton', 'skeleton bones bone skull reaper death ghoul', ['#141414', '#141414', '#e8e0c8', '#1a1a1a', '#c8c0a8'], { main: { pt: 1, pc: 2, ps: 0.035, f: 3 }, second: { f: 0 }, accent: style('Bone'), skin: { c: '#e2dcc8' }, hair: { c: '#141414' }, eyes: ['#e02020', '#ff8080'], d: [['shape', 'skull', 'back', 0.28, 2], ['shape', 'skull', 'cap', 0.06, 2]], beard: 0 }),
    T('Toxic', 'toxic poison acid slime radioactive nuclear hazard goo', ['#24281c', '#1a1c16', '#a8ff2a', '#20221c', '#6a7a4a'], { main: { pt: 24, pc: 2, ps: 0.045, pg: 0.4, f: 4, r: 0.4 }, second: { pt: 5, pc: 2, ps: 0.05 }, accent: style('Neon'), skin: { c: '#a8b878' }, hair: { c: '#6ac01a' }, eyes: ['#a8ff2a', '#f0ffc0'], kind: 1 }),
    T('Ninja', 'ninja shadow stealth assassin night rogue thief', ['#17181c', '#121316', '#b01c24', '#0f1012', '#4a4e56'], { main: { f: 10 }, second: { f: 10 }, accent: { f: 0 }, hair: { c: '#0e0e10' }, eyes: ['#5a1010', '#c04040'], kind: 1, grime: 0.3, d: [['shape', 'star', 'back', 0.18, 2]] }),
    T('Samurai', 'samurai ronin shogun japan warrior', ['#8a1420', '#1c1a22', '#e8c060', '#241a16', '#d8a840'], { main: { f: 3, r: 0.35, pt: 10, pc: 1, ps: 0.05 }, second: { pt: 15, pc: 2, ps: 0.06 }, accent: { f: 3, r: 0.4 }, hair: { c: '#0e0c0c' }, eyes: ['#2a1810', '#6a4020'], d: [['shape', 'circle', 'back', 0.24, '#f0e8d8'], ['shape', 'sun', 'back', 0.18, 0]] }),
    T('Pirate', 'pirate captain sea sailor buccaneer', ['#1c2a4a', '#6a4a30', '#c8202a', '#3a2418', '#e0b040'], { main: { f: 9 }, second: { pt: 1, pc: '#d8ccb0', ps: 0.05 }, accent: { pt: 4, pc: '#ffffff', ps: 0.03 }, d: [['shape', 'skull', 'back', 0.26, '#f0e8d8'], ['shape', 'skull', 'cap', 0.06, '#f0e8d8']], beard: 1, grime: 0.8, kind: 0 }),
    T('Tiger', 'tiger wild beast', ['#e87a1c', '#d86a14', '#f8ecd8', '#1c1410', '#c89a50'], { main: { f: 9, pt: 11, pc: 3, ps: 0.07 }, second: { f: 9, pt: 11, pc: 3, ps: 0.07 }, hair: { c: '#e87a1c' }, eyes: ['#6aa020', '#e8f080'] }),
    T('Leopard', 'leopard cheetah jaguar panther', ['#d8a458', '#c89048', '#1e1610', '#2a1c14', '#c8a050'], { main: { f: 9, pt: 12, pc: 2, ps: 0.045 }, second: { f: 9, pt: 12, pc: 2, ps: 0.045 }, eyes: ['#5a9a2a', '#d8f080'] }),
    T('Dragon', 'dragon lizard reptile snake dinosaur croc', ['#2a7a4a', '#1c4a34', '#ffb030', '#2a1e14', '#d89030'], { main: { f: 1, r: 0.3, pt: 10, pc: '#0c2a1a', ps: 0.045 }, second: { f: 1, r: 0.35, pt: 10, pc: '#0a1c14', ps: 0.03 }, skin: { c: '#5a9a5a', pt: 10, pc: '#2a5a34', ps: 0.018 }, hair: { c: '#123020' }, eyes: ['#ffb030', '#fff0a0'], d: [['shape', 'wings', 'back', 0.34, 2]], beard: 0 }),
    T('Candy', 'candy sweet sugar cute kawaii bubblegum pink barbie', ['#ff9ccc', '#8fe0f0', '#fff48a', '#ffffff', '#ffd0e8'], { main: { f: 3, r: 0.35, pt: 4, pc: '#ffffff', ps: 0.05 }, second: { pt: 1, pc: '#ffffff', ps: 0.05, pa: 45 }, accent: { f: 9 }, hair: { c: '#ff6fae' }, eyes: ['#4fb8e8', '#d0f4ff'], d: [['shape', 'heart', 'back', 0.24, '#ff4f90', { o: '#ffffff' }]], grime: 0, beard: 0, kind: 2 }),
    T('Rainbow', 'rainbow pride unicorn colourful colorful disco party', ['#ffffff', '#f0f0f8', '#ff6fae', '#ffffff', '#ffe08a'], { main: style('Rainbow'), second: { f: 3, r: 0.4 }, accent: style('Rainbow'), hair: { c: '#ff8ad0', fx: 2 }, d: [['shape', 'star', 'back', 0.24, '#ffffff', { g: 0.6 }]], grime: 0, beard: 0 }),
    T('Soldier', 'soldier army military commando sniper jungle war', ['#5a6040', '#4a4a34', '#2a2c1e', '#3a2c1e', '#4a4c44'], { main: { f: 10, pt: 6, pc: 2, ps: 0.06 }, second: { f: 10, pt: 6, pc: 2, ps: 0.06 }, d: [['shape', 'star', 'cap', 0.05, '#d8d0b0'], ['shape', 'chevron', 'armR', 0.08, '#d8d0b0']], grime: 1 }),
    T('Digital', 'digital pixel minecraft blocky 8bit gamer marine', ['#4a5a68', '#3a4650', '#9ab0b8', '#22282c', '#8a949a'], { main: { f: 10, pt: 20, pc: 2, ps: 0.05 }, second: { f: 10, pt: 20, pc: 2, ps: 0.05 }, d: [['shape', 'checker', 'back', 0.2, '#dce4e8']] }),
    T('Racer', 'racer racing driver speed formula motor sport', ['#d01820', '#f4f4f4', '#101012', '#141416', '#c0c4c8'], { main: { f: 3, r: 0.3 }, second: { f: 3, r: 0.35 }, d: [['shape', 'stripe', 'chest', 0.2, '#ffffff', { st: 2.4 }], ['text', '07', 'back', 0.28, '#ffffff', { o: '#101012' }], ['shape', 'checker', 'armR', 0.1, '#ffffff', { mirror: true }]], grime: 0.1, kind: 0 }),
    T('Knight', 'knight medieval armour armor paladin crusader castle', ['#9aa0a8', '#2a4a9a', '#e8c050', '#3a2a1e', '#d8dce0'], { main: { f: 3, r: 0.28, m: 0.95, pt: 10, pc: '#4a4e54', ps: 0.05 }, second: { f: 3, r: 0.32, m: 0.9 }, accent: { f: 9 }, d: [['shape', 'cross', 'back', 0.24, 2], ['shape', 'sword', 'armR', 0.13, 2]] }),
    T('Vampire', 'vampire dracula blood gothic goth bat', ['#1a1016', '#120c10', '#a80c20', '#1a0e10', '#c0a8a0'], { main: { f: 3, r: 0.45, fx: 6, pc: 2 }, second: { f: 3, r: 0.6 }, accent: { f: 3, r: 0.35, fx: 6, pc: '#ff5060' }, skin: { c: '#dcd0cc' }, hair: { c: '#0c0a0c' }, eyes: ['#c01020', '#ff6060'], d: [['shape', 'wings', 'back', 0.32, 2]], grime: 0, beard: 0 }),
    T('Wizard', 'wizard mage magic witch sorcerer spell', ['#3a2a90', '#241a5a', '#f0d060', '#4a3020', '#e8c050'], { main: { f: 9, pt: 23, pc: 2, ps: 0.09, pg: 0.4 }, second: { f: 9 }, accent: { f: 9 }, hair: { c: '#e8e4dc' }, eyes: ['#7a5aff', '#e0d0ff'], d: [['shape', 'moon', 'back', 0.24, 2, { g: 0.8 }]], beard: 0.2, kind: 1 }),
    T('Lumberjack', 'lumberjack woodcutter flannel tartan farmer hipster plaid', ['#a8241c', '#2a3a58', '#e8dcc0', '#5a3820', '#a08050'], { main: { f: 9, pt: 14, pc: '#1c1210', ps: 0.06 }, second: { f: 0 }, hair: { c: '#6a3a1a' }, beard: 1, kind: 2 }),
    T('Ghost', 'ghost spirit phantom hologram hologramme spectre', ['#2a90c8', '#1f6f9a', '#c0f4ff', '#2a6080', '#a0e8ff'], { main: style('Hologram', { pc: 2 }), second: style('Hologram', { pc: 2 }), accent: { g: 0.4 }, leather: { g: 0.3 }, skin: { c: '#8fdcf0', g: 0.2 }, hair: { c: '#c0f4ff', g: 0.3 }, eyes: ['#ffffff', '#c0ffff'], d: [['shape', 'ghost', 'back', 0.22, '#ffffff', { g: 1.5 }]], grime: 0, beard: 0 }),
    T('Alien', 'alien martian ufo invader', ['#5a2fd0', '#2a1a5a', '#6aff8a', '#1e1636', '#b0ffc8'], { main: style('Chameleon'), second: { f: 4, r: 0.35, pt: 9, pc: 2, ps: 0.05, pg: 0.7 }, accent: style('Neon'), skin: { c: '#6ac87a' }, hair: { c: '#2a6a3a' }, eyes: ['#101010', '#6aff8a'], d: [['shape', 'alien', 'back', 0.24, 2, { g: 1.4 }]], grime: 0, beard: 0 }),
    T('Clown', 'clown joker circus jester harlequin', ['#7a2fa0', '#f0d020', '#30c060', '#d02030', '#f0f0f0'], { main: { f: 3, r: 0.5, pt: 3, pc: 2, ps: 0.09, pa: 45 }, second: { pt: 4, pc: 3, ps: 0.07 }, skin: { c: '#f4f0ec' }, hair: { c: '#30c040' }, eyes: ['#208a30', '#a0ffa0'], d: [['shape', 'smile', 'back', 0.24, 1]], grime: 0, beard: 0 }),
    T('Desert', 'desert cowboy sand western sheriff nomad', ['#c9a26a', '#7a5a3a', '#b8452a', '#5a3a22', '#c8a858'], { main: { f: 10, pt: 8, pc: 1, ps: 0.06 }, second: { f: 6 }, accent: { pt: 23, pc: '#f0e0c0', ps: 0.03 }, d: [['shape', 'star', 'chest', 0.07, 4, { o: '#5a3a22' }]], grime: 1, beard: 0.9, kind: 2 }),
    T('Storm', 'storm lightning thunder electric shock zeus', ['#1c2438', '#141a28', '#ffe03a', '#181c26', '#a8c8ff'], { main: { f: 3, r: 0.4, pt: 18, pc: '#9ad0ff', pg: 1.6, ps: 0.15, fx: 4, fs: 1.6 }, second: { f: 3, r: 0.5 }, accent: { g: 1 }, hair: { c: '#e8f0ff' }, eyes: ['#ffe03a', '#ffffff'], d: [['shape', 'bolt', 'back', 0.28, 2, { g: 2 }]] }),
    T('Ocean', 'ocean water deep shark fish mermaid wave aqua', ['#1a6aa0', '#0e3a5a', '#7fe8e0', '#123048', '#c8e8e8'], { main: { f: 3, r: 0.25, pt: 15, pc: 2, ps: 0.06, fx: 3, fs: 0.5 }, second: { f: 3, r: 0.3, pt: 10, pc: '#1f7a9a', ps: 0.035 }, accent: { f: 3 }, hair: { c: '#2fb0a8' }, eyes: ['#20c0c0', '#d0ffff'] }),
  ];

  // ---------- words that are not a theme ----------
  const COLOUR = {
    red: '#c8202a', crimson: '#8a1420', orange: '#f07a1c', yellow: '#f2d23a', lime: '#a8e02a', green: '#2f9a4a', olive: '#6a7a2a', teal: '#2f8f88', turquoise: '#3fd6c8', cyan: '#2fd8f0', blue: '#2a5fc0', navy: '#1c2a55', purple: '#6c3ab0', violet: '#9a6aff', magenta: '#e02fa0',
    brown: '#6a4428', tan: '#c9a26a', beige: '#dccfb0', cream: '#f0e6cc', white: '#f4f4f2', grey: '#77777a', gray: '#77777a', black: '#17171a', maroon: '#5a1420', peach: '#ffb898', lavender: '#c0a8f0', bronze: '#a8703a',
  };
  const PATTERN = {
    stripe: 1, striped: 1, line: 1, pinstripe: 2, suit: 2, check: 3, checker: 3, checkered: 3, chess: 3, dot: 4, dotted: 4, spotted: 4, polka: 4, zigzag: 5, camo: 6, camouflage: 6, splatter: 7, paint: 7, splash: 7, fade: 8, gradient: 8, ombre: 8, hexagon: 9, hex: 9, honeycomb: 9, bee: 9, scale: 10, scaly: 10, brick: 13, wall: 13,
    wavy: 15, carbon: 16, circuit: 17, tech: 17, computer: 17, hacker: 17, crack: 18, cracked: 18, broken: 18, stone: 18, halftone: 21, comic: 21, shard: 22, crystal: 22, geometric: 22, polygon: 22, starry: 23, drip: 24, dripping: 24, melting: 24,
  };
  const EFFECT = { glowing: 'glow', bright: 'glow', shiny: 'shiny', glossy: 'shiny', pulsing: 1, pulse: 1, animated: 3, moving: 3, flowing: 3, flicker: 4, flickering: 4, shimmering: 5, sparkling: 5, holographic: 6, chameleon: 6, iridescent: 6 };
  const TWIST = { dark: [0, 0, -0.5], light: [0, -0.1, 0.35], pastel: [0, -0.35, 0.5], pale: [0, -0.5, 0.4], vivid: [0, 0.6, 0], dull: [0, -0.6, 0] };
  const CUT = { coat: 0, cap: 0, hood: 1, hooded: 1, hoodie: 1, parka: 1, jumper: 2, sweater: 2, hat: 2, glasses: 2 };
  const NOISE = new Set('a an the and or with of in on for my me make made like some very skin suit-up fighter guy man woman girl boy person look'.split(' '));

  // ---------- from a recipe to a skin ----------
  const one = (list, rnd) => list[Math.floor(rnd() * list.length) % list.length];
  const PATTERNED = { main: ['JACKET', 'KNIT'], second: ['TROUSER'], accent: ['SCARF', 'BANDANA', 'BLANKET'] };
  function build(t, kind) {
    const s = S.make(0, kind), fix = (v) => (typeof v === 'number' ? t.p[v] : v);
    s.parts.KNIT.pt = 0;
    for (const n in PART) {
      const [role, k] = PART[n], key = ROLES[role].toLowerCase(), o = t[key] || {}, p = s.parts[n], own = !PATTERNED[key] || PATTERNED[key].includes(n);
      p.c = shade(t.p[role], k); p.g = 0;
      for (const f of FIELDS) {
        if (o[f] === undefined) continue;
        // Trim takes the material but not the pattern, so the shape of the clothes stays clear.
        if (!own && (f === 'pt' || f === 'pg' || (f === 'fx' && o.pt))) continue;
        p[f] = f === 'pc' ? fix(o.pc) : o[f];
      }
    }
    for (const [key, n] of [['skin', 'SKIN'], ['hair', 'HAIR']]) if (t[key]) Object.assign(s.parts[n], t[key]);
    if (t.eyes) { s.iris = t.eyes[0]; s.iris2 = t.eyes[1]; }
    s.grime = t.grime === undefined ? 0.4 : t.grime;
    if (t.beard !== undefined) s.beard = t.beard;
    s.decals = (t.d || []).map(([k, what, at, size, c, more]) => Object.assign({ k, s: what, at, c: fix(c), o: '', p: [0, 0, 0], n: [1, 0, 0], size, rot: 0, a: 1, mirror: false, st: 1, g: 0, flip: false }, more));
    s.name = t.name.slice(0, 24);
    return s;
  }
  const theme = (t) => build(t, t.kind === undefined ? 0 : t.kind);

  // Five colours that go together.
  function harmony(rnd) {
    const h = rnd() * 360, way = one(['near', 'across', 'three', 'mono', 'pastel', 'dark', 'loud'], rnd), j = () => (rnd() - 0.5) * 14;
    const [d2, d3] = { near: [30, 60], across: [15, 180], three: [120, 240], mono: [0, 0], pastel: [60, 180], dark: [10, 170], loud: [150, 210] }[way];
    const sat = way === 'pastel' ? 0.5 : way === 'loud' ? 0.95 : way === 'mono' ? 0.4 : 0.62, l = way === 'pastel' ? 0.78 : way === 'dark' ? 0.13 : 0.3 + rnd() * 0.25;
    return [hsl(h + j(), sat, l), hsl(h + d2 + j(), sat * 0.6, way === 'pastel' ? 0.62 : clamp(l * 0.55, 0.08, 1)), hsl(h + d3 + j(), Math.min(1, sat + 0.25), way === 'mono' ? 0.85 : 0.6), hsl(rnd() < 0.5 ? 25 : h, 0.25, one([0.1, 0.16, 0.22, 0.85], rnd)), one(['#d8a840', '#c8ccd0', '#c8794a', '#4a4e54'], rnd)];
  }
  const SKINS = ['#e8c4a4', '#d2a07c', '#b98466', '#8d5e45', '#6b4632'], HAIRS = ['#15100e', '#33251a', '#6a4a26', '#c9a050', '#a5532f', '#d8d4cc'];
  const FIRST = ['Lone', 'Silent', 'Electric', 'Royal', 'Wild', 'Broken', 'Velvet', 'Rusty', 'Lucky', 'Savage', 'Hollow', 'Final', 'Turbo', 'Crooked', 'Holy', 'Lost'], LAST = ['Fox', 'Comet', 'Raven', 'Baron', 'Viper', 'Wolf', 'Signal', 'Hunter', 'Mirage', 'Outlaw', 'Echo', 'Titan', 'Bandit', 'Hornet', 'Nomad', 'Bishop'];
  const EMBLEMS = ['star', 'bolt', 'skull', 'crown', 'flame', 'eye', 'chevron', 'wings', 'gear', 'moon', 'cat', 'paw', 'diamond', 'spade', 'target', 'sword', 'ghost', 'leaf'];
  const SIZE = { 2: 0.03, 6: 0.06, 8: 0.05, 16: 0.02, 21: 0.03, 22: 0.1, 11: 0.07, 14: 0.06 };
  const pattern = (rnd) => { const pt = 1 + Math.floor(rnd() * (S.PATTERNS.length - 1)); return { pt, ps: (SIZE[pt] || 0.045) * (0.75 + rnd() * 0.7), pa: [6, 7, 8, 10, 18, 19, 24].includes(pt) ? 0 : one([0, 0, 0, 45, -45, 90], rnd) }; };

  function invent(seed) {
    const rnd = RH.rng(seed), kind = Math.floor(rnd() * 3), roll = rnd();
    if (roll < 0.45) {
      // One theme's colours in another one's cloth.
      const a = one(THEMES, rnd), b = one(THEMES.filter((t) => t !== a), rnd);
      return build(Object.assign({}, a, { p: b.p, skin: b.skin, hair: b.hair, eyes: b.eyes, d: rnd() < 0.5 ? a.d : b.d, name: `${b.name} ${a.name}` }), kind);
    }
    const t = { name: `${one(FIRST, rnd)} ${one(LAST, rnd)}`, p: harmony(rnd), skin: { c: one(SKINS, rnd) }, hair: { c: one(HAIRS, rnd) }, grime: rnd() < 0.5 ? 0.2 : 0.7 };
    const cloth = () => ({ f: one([0, 0, 10, 1, 9, 3, 6], rnd), r: one([0.9, 0.9, 0.5, 0.3], rnd) });
    t.main = cloth(); t.second = cloth(); t.accent = cloth();
    if (rnd() < 0.7) Object.assign(t.main, pattern(rnd), { pc: rnd() < 0.6 ? 2 : 1 });
    if (rnd() < 0.4) Object.assign(t.second, pattern(rnd), { pc: rnd() < 0.5 ? 0 : 2 });
    if (rnd() < 0.3) { t.accent.g = 1.2; if (t.main.pt && t.main.pc === 2) t.main.pg = 1; }
    if (rnd() < 0.25) { t.main.fx = one([1, 3, 5, 6], rnd); t.main.fs = 0.6 + rnd(); if (!t.main.pt) t.main.pc = 2; }
    if (rnd() < 0.65) t.d = [['shape', one(EMBLEMS, rnd), 'back', 0.24, 2, { g: t.accent.g ? 1 : 0 }]];
    return build(t, kind);
  }

  // Plain words into a skin. The first try keeps to the letter, the later ones wander.
  function read(text) {
    const got = { themes: [], colours: [], patterns: [], effects: [], twists: [], shapes: [], styles: [], number: '', kind: undefined, unknown: [] };
    const words = String(text).toLowerCase().replace(/[^\p{L}\p{N} -]+/gu, ' ').split(/[\s-]+/).filter(Boolean).slice(0, 24);
    for (const w of words) {
      if (NOISE.has(w)) continue;
      const forms = [w, w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/y$/, ''), w.replace(/ies$/, 'y')], find = (f) => { for (const q of forms) { const v = q && f(q); if (v !== undefined && v !== false && v !== null) return v; } };
      const has = (o) => find((q) => (Object.prototype.hasOwnProperty.call(o, q) ? o[q] : undefined));
      let v;
      if (/^\d{1,3}$/.test(w)) got.number = w;
      else if ((v = has(COLOUR)) !== undefined) got.colours.push(v);
      else if ((v = find((q) => THEMES.find((t) => t.words.includes(q) || t.name.toLowerCase() === q)))) got.themes.push(v);
      else if ((v = has(PATTERN)) !== undefined) got.patterns.push(v);
      else if ((v = has(EFFECT)) !== undefined) got.effects.push(v);
      else if ((v = has(TWIST)) !== undefined) got.twists.push(v);
      else if ((v = has(CUT)) !== undefined) got.kind = v;
      else if ((v = find((q) => S.SHAPES.includes(q) && q))) got.shapes.push(v);
      else if ((v = find((q) => STYLES.find((s) => s.name.toLowerCase() === q)))) got.styles.push(v);
      else if (w === 'dirty') got.grime = 1; else if (w === 'clean') got.grime = 0; else if (w === 'bearded' || w === 'beard') got.beard = 1;
      else got.unknown.push(w);
    }
    return got;
  }
  const hash = (s) => { let a = 2166136261; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 16777619); return a >>> 0; };
  function fromWords(text, seed, i) {
    const got = read(text), rnd = RH.rng((hash(String(text).toLowerCase()) ^ Math.imul((seed | 0) + 1, 7919) ^ Math.imul(i + 1, 104729)) >>> 0), [a, b] = got.themes;
    // The first theme gives the clothes, the second the colours and the emblem.
    const t = a ? Object.assign({}, a) : { p: harmony(rnd), skin: { c: one(SKINS, rnd) }, hair: { c: one(HAIRS, rnd) }, main: { f: one([0, 10, 3, 9], rnd) }, second: { f: 0 }, accent: {} };
    if (b) { const [x, y] = i % 2 ? [b, a] : [a, b]; Object.assign(t, x, { p: y.p, skin: y.skin || x.skin, hair: y.hair || x.hair, eyes: y.eyes || x.eyes, d: (y.d || x.d || []).slice(), second: i % 3 === 2 ? y.second : x.second }); }
    t.p = t.p.slice(); t.d = (t.d || []).slice();
    for (const k of ['main', 'second', 'accent']) t[k] = Object.assign({}, t[k]);
    const [c1, c2, c3] = got.colours;
    if (c1) {
      const was = t.p[0], dark = a && toHsl(was)[2] < 0.2;
      // On a dark theme one colour is its light: a blue lava is black rock with blue in it.
      if (dark && !c2) { t.p[2] = c1; for (const k of ['main', 'second']) if (typeof t[k].pc === 'string') t[k].pc = 2; if (t.hair && t.hair.g) t.hair = Object.assign({}, t.hair, { c: c1 }); if (t.eyes) t.eyes = [c1, shift(c1, 0, 0, 0.6)]; } else {
        t.p[0] = c1; t.p[1] = c3 ? c2 : shade(c1, 0.45); t.p[2] = c3 || c2 || (toHsl(c1)[2] > 0.5 ? shade(c1, 0.35) : shift(c1, 0, -0.2, 0.6));
        if (c2 && !c3) t.p[1] = i % 2 ? c2 : shade(c1, 0.45);
        if (typeof t.main.pc === 'string' && !a) t.main.pc = 2;
      }
    }
    if (got.styles[0]) { const o = got.styles[0].o; Object.assign(t.main, o); if (o.c && !c1) t.p[0] = o.c; }
    if (got.patterns.length) { Object.assign(t.main, { pt: got.patterns[0], pc: 2, ps: SIZE[got.patterns[0]] || 0.05, pa: 0, pg: t.main.pg || 0 }); const q = got.patterns[1] || (i % 2 ? got.patterns[0] : 0); if (q) Object.assign(t.second, { pt: q, pc: 2, ps: SIZE[q] || 0.05, pa: 0 }); }
    for (const e of got.effects) {
      if (e === 'glow') { t.accent.g = 1.6; if (t.main.pt) t.main.pg = 1.5; else t.main.g = 0.5; } else if (e === 'shiny') { for (const k of ['main', 'second', 'accent']) Object.assign(t[k], { f: 3, r: 0.18 }); } else { t.main.fx = e; t.main.fs = 1; if (t.main.pc === undefined) t.main.pc = 2; }
    }
    if (got.shapes.length) t.d = got.shapes.slice(0, 2).map((n, k) => ['shape', n, k ? 'chest' : 'back', k ? 0.1 : 0.25, 2, { g: got.effects.includes('glow') ? 1.5 : 0 }]);
    if (got.number) { t.d = t.d.filter((d) => d[2] !== 'back'); t.d.push(['text', got.number, 'back', 0.27, toHsl(t.p[0])[2] > 0.55 ? '#15130f' : '#f4f0e6', { o: '' }]); }
    if (got.grime !== undefined) t.grime = got.grime;
    if (got.beard !== undefined) t.beard = got.beard;
    t.name = String(text).replace(/[<>]/g, '').trim().replace(/\s+/g, ' ').slice(0, 24).replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()) || 'New skin';
    if (i) {
      // Wander: another cut, another pattern, the colours turned a little or changed about.
      const turn = c1 ? 8 : 26;
      t.p = t.p.map((c, k) => (k > 2 ? c : shift(c, (rnd() - 0.5) * turn * 2, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.3)));
      if (rnd() < 0.3) [t.p[1], t.p[2]] = [t.p[2], t.p[1]];
      if (!got.patterns.length && rnd() < (a ? 0.35 : 0.75)) Object.assign(t.main, pattern(rnd), { pc: 2 });
      if (rnd() < 0.4) Object.assign(t.second, pattern(rnd), { pc: rnd() < 0.5 ? 0 : 2 });
      for (const k of ['main', 'second']) if (t[k].ps) t[k].ps = clamp(t[k].ps * (0.65 + rnd() * 0.9), 0.012, 0.25);
      if (!got.shapes.length && !got.number && rnd() < 0.4) t.d = [['shape', one(EMBLEMS, rnd), 'back', 0.25, 2, { g: t.accent.g ? 1.2 : 0 }]];
    }
    const s = build(t, got.kind !== undefined ? got.kind : i ? Math.floor(rnd() * 3) : t.kind || 0);
    for (const q of got.twists) shiftAll(s, q[0], q[1], q[2]);
    return { skin: s, unknown: got.unknown };
  }

  function mutate(skin, seed) {
    const rnd = RH.rng(seed), s = JSON.parse(JSON.stringify(skin)), body = s.parts[s.kind === 2 ? 'KNIT' : 'JACKET'], legs = s.parts.TROUSER, accent = colours(s)[2];
    const ways = [
      () => shiftAll(s, one([-60, -35, -20, 20, 35, 60, 180], rnd), 0, 0),
      () => { const p = colours(s); recolour(s, [p[1], p[0], p[2], p[3], p[4]]); },
      () => { const p = colours(s); p[2] = harmony(rnd)[2]; recolour(s, p); },
      () => Object.assign(body, pattern(rnd), { pc: accent }),
      () => Object.assign(legs, pattern(rnd), { pc: rnd() < 0.5 ? accent : body.c }),
      () => { for (const p of [body, legs]) if (p.pt) { p.ps = clamp(p.ps * one([0.5, 0.7, 1.5, 2], rnd), 0.012, 0.3); p.pa = one([0, 45, 90, -45], rnd); } else Object.assign(p, pattern(rnd), { pc: accent }); },
      () => { const o = one(STYLES, rnd).o; for (const k of ['f', 'r', 'm']) body[k] = o[k]; },
      () => { for (const n of ['BAND', 'SCARF', 'BANDANA', 'LACE']) s.parts[n].g = s.parts[n].g > 0.5 ? 0 : 1.3; if (body.pt) body.pg = body.pg ? 0 : 1.2; },
    ];
    for (let n = 1 + Math.floor(rnd() * 2.4); n > 0; n--) ways.splice(Math.floor(rnd() * ways.length), 1)[0]();
    return s;
  }

  // what: { locks: Set of parts, body, stickers, paint }: true for what stays as it was.
  function keep(old, now, what) {
    const s = JSON.parse(JSON.stringify(now));
    s.id = old.id;
    if (what.body) { s.kind = old.kind; s.beard = old.beard; s.iris = old.iris; s.iris2 = old.iris2; for (const n of ['SKIN', 'HAIR', 'EYE']) s.parts[n] = Object.assign({}, old.parts[n]); }
    for (const n of what.locks || []) if (old.parts[n]) s.parts[n] = Object.assign({}, old.parts[n]);
    if (what.stickers) s.decals = JSON.parse(JSON.stringify(old.decals));
    s.paint = what.paint ? Object.assign({}, old.paint) : {};
    return s;
  }

  // Five colours out of a picture's pixels (RGBA): the most common ones that differ enough.
  function fromPixels(a) {
    const bins = new Map();
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3] < 128) continue;
      const k = (a[i] >> 4) << 8 | (a[i + 1] >> 4) << 4 | (a[i + 2] >> 4), b = bins.get(k) || [0, 0, 0, 0];
      b[0]++; b[1] += a[i]; b[2] += a[i + 1]; b[3] += a[i + 2]; bins.set(k, b);
    }
    const list = [...bins.values()].map((b) => { const c = [b[1] / b[0], b[2] / b[0], b[3] / b[0]]; return { c, n: Math.sqrt(b[0]) * (1 + (Math.max(...c) - Math.min(...c)) / 160) }; });
    if (!list.length) return null;
    const out = [];
    while (out.length < 5) {
      let best = null, top = -1;
      for (const q of list) { const far = out.length ? Math.min(...out.map((o) => Math.hypot(o[0] - q.c[0], o[1] - q.c[1], o[2] - q.c[2]))) : 100, v = q.n * Math.min(far, 140); if (v > top) { top = v; best = q; } }
      out.push(best.c);
    }
    const cols = out.map(hexOf), main = cols.shift(), sat = (c) => { const h = toHsl(c); return h[1] * (1 - Math.abs(h[2] - 0.5)); };
    cols.sort((x, y) => sat(y) - sat(x));
    const accent = cols.shift();
    cols.sort((x, y) => toHsl(x)[2] - toHsl(y)[2]);
    return [main, cols[1], accent, cols[0], cols[2]];
  }

  RH.skinIdeas = { ROLES, PART, PALETTES, STYLES, THEMES, shade, shift, toHsl, hsl, colours, recolour, shiftAll, harmony, theme, invent, read, fromWords, mutate, keep, fromPixels };
})(globalThis.RH = globalThis.RH || {});
