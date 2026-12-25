// node tools/build.js [out.html]  ->  roundhouse.html (one self-contained page with every map)
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// The old form "build.js <layout.json> <out.html>" still works: a .json argument is ignored.
const outFile = process.argv.slice(2).filter((a) => !a.endsWith('.json'))[0] || 'roundhouse.html';
// Every map that ships; layouts/<name>.json each.
const MAPS = ['roundhouse', 'beach', 'base', 'cinema', 'plumb', 'nimbus'];
const layouts = {};
for (const m of MAPS) layouts[m] = JSON.parse(read(`layouts/${m}.json`));
// Pictures painted onto the loot. Stay Connected's skin is optional: assets/stay.jpg, .jpeg, .png or .webp.
const dataUrl = (f) => {
  const ext = path.extname(f).slice(1).toLowerCase();
  const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/' + ext;
  return `data:${mime};base64,${fs.readFileSync(path.join(root, f)).toString('base64')}`;
};
const stayFile = ['jpg', 'jpeg', 'png', 'webp'].map((e) => `assets/stay.${e}`).find((f) => fs.existsSync(path.join(root, f)));
// Stills on the loading screens: assets/load-<map>-<n>.webp, a few angles per map (tools/stills.js takes them).
// The first of each map is also its picture in the menus.
const shots = {};
for (const m of MAPS) {
  const list = fs.readdirSync(path.join(root, 'assets')).filter((f) => new RegExp(`^load-${m}-\\d+\\.webp$`).test(f)).sort();
  if (list.length) shots[m] = list.map((f) => dataUrl(`assets/${f}`));
}
const files = ['geom', 'skeleton', 'rig', 'skins', 'arena', 'rarity', 'places', 'rotation', 'fits', 'sim', 'aim', 'boss', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'leadermoves', 'tide', 'gravity', 'smile', 'groene', 'drums', 'drek', 'storm', 'tp', 'sky', 'spirit', 'extreme', 'art', 'tune', 'fuse', 'world', 'stock', 'beach', 'ferry', 'cinema', 'plumb', 'nimbus', 'basemap', 'props', 'knol', 'emblem', 'loot', 'meeuw', 'models', 'guns', 'guns2', 'guns3', 'guns4', 'jetpack', 'boots', 'stormcloud', 'keyart', 'vehmodels', 'mgxmodel', 'cull', 'body', 'sculpt', 'statue', 'fx', 'drumfire', 'confetti', 'haunt', 'tideview', 'bones', 'shadowcache', 'shots', 'view', 'vehview', 'hud', 'vehhud', 'audio', 'vehaudio', 'smileview', 'groeneview', 'drekview', 'leaderview', 'leadershow', 'stormview', 'extremeview', 'tpview', 'spiritform', 'spiritview', 'net', 'networld', 'wheel', 'touch', 'game'];
// Cloudhouse's far clouds, baked (tools/bake-clouds.js).
const nimbusArt = ['sky', 'puffs'].map((k) => `globalThis.RH.NIMBUS_${k.toUpperCase()} = '${dataUrl(`assets/nimbus-${k}.webp`)}';\n`).join('');
const code = files.map((f) => read(`src/${f}.js`));
const data = `(globalThis.RH = globalThis.RH || {}).LAYOUTS = ${JSON.stringify(layouts).replace(/</g, '\\u003c')};\nglobalThis.RH.LAYOUT = globalThis.RH.LAYOUTS.roundhouse;\nglobalThis.RH.LOGO_URL = 'data:image/png;base64,${fs.readFileSync(path.join(root, 'assets/kp.png')).toString('base64')}';\nglobalThis.RH.WOLF_URL = '${dataUrl('assets/wolf.png')}';\nglobalThis.RH.FIGHTERS = '${fs.readFileSync(path.join(root, 'assets/fighters.bin')).toString('base64')}';\nglobalThis.RH.STAY_URL = '${stayFile ? dataUrl(stayFile) : ''}';`;
// Between the parts a one-line script moves the loading bar on (the browser can paint between scripts).
const step = (i, n, label) => `<script>globalThis.RH && RH.bootStep && RH.bootStep(${(0.1 + 0.5 * i / n).toFixed(3)}${label ? `, ${JSON.stringify(label)}` : ''})</script>`;
const LABELS = { geom: 'Reading the rules', sim: 'Loading the rules', bot: 'Training the bots', art: 'Mixing the paint', world: 'Drawing the yard', beach: 'Drawing the beach', cinema: 'Drawing the cinema', plumb: 'Hanging the bob', nimbus: 'Heaping the clouds', basemap: 'Drawing the base', models: 'Carving the guns', body: 'Dressing the fighters', fx: 'Packing the sparks', audio: 'Tuning the sound', game: 'Almost there' };
const scripts = [`<script>\n${data}\n${nimbusArt}</script>`, step(0, 1, 'Unpacking')].concat(code.map((s, i) => `<script>\n${s}</script>\n${step(i + 1, code.length, LABELS[files[i + 1]])}`)).join('\n');
// The loading screen's own script, with the map stills, runs before anything else.
const boot = `<script>\n(globalThis.RH = globalThis.RH || {}).LOAD_SHOTS = ${JSON.stringify(shots)};\n${read('src/boot.js')}</script>`;
const html = read('src/page.html').replace('<!--BOOT-->', () => boot).replace('<!--SCRIPTS-->', () => scripts);
// Parsing each script here catches syntax errors before the page is published.
[read('src/boot.js')].concat(code).forEach((s, i) => { try { new Function(s); } catch (e) { console.error(`src/${i ? files[i - 1] : 'boot'}.js: ${e.message}`); process.exit(1); } });
fs.writeFileSync(path.join(root, outFile), html);
// GitHub Pages serves index.html at the site root.
if (outFile === 'roundhouse.html') fs.writeFileSync(path.join(root, 'index.html'), html);
// The skin maker: a page of its own with the fighters and only the code they need, beside the game.
if (outFile === 'roundhouse.html') {
  const parts = ['geom', 'skeleton', 'rig', 'skins', 'body', 'skinlab'].map((f) => [f, read(`src/${f}.js`)]);
  parts.forEach(([f, s]) => { try { new Function(s); } catch (e) { console.error(`src/${f}.js: ${e.message}`); process.exit(1); } });
  const lab = [`<script>\n(globalThis.RH = globalThis.RH || {}).FIGHTERS = '${fs.readFileSync(path.join(root, 'assets/fighters.bin')).toString('base64')}';</script>`]
    .concat(parts.map(([, s]) => `<script>\n${s}</script>`)).join('\n');
  fs.writeFileSync(path.join(root, 'skins.html'), read('src/skinpage.html').replace('<!--SCRIPTS-->', () => lab));
}
console.log(`${outFile} ${(html.length / 1024).toFixed(0)} KB, maps: ${MAPS.join(', ')}`);
