// node tools/build.js [out.html]  ->  roundhouse.html (one self-contained page with every map)
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// The old form "build.js <layout.json> <out.html>" still works: a .json argument is ignored.
const outFile = process.argv.slice(2).filter((a) => !a.endsWith('.json'))[0] || 'roundhouse.html';
// Every map that ships; layouts/<name>.json each.
const MAPS = ['roundhouse', 'beach', 'base'];
const layouts = {};
for (const m of MAPS) layouts[m] = JSON.parse(read(`layouts/${m}.json`));
// Pictures painted onto the loot. Stay Connected's skin is optional: assets/stay.jpg, .jpeg, .png or .webp.
const dataUrl = (f) => {
  const ext = path.extname(f).slice(1).toLowerCase();
  const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/' + ext;
  return `data:${mime};base64,${fs.readFileSync(path.join(root, f)).toString('base64')}`;
};
const stayFile = ['jpg', 'jpeg', 'png', 'webp'].map((e) => `assets/stay.${e}`).find((f) => fs.existsSync(path.join(root, f)));
// Stills shown on the loading screen while a map builds: assets/load-<map>.jpg, optional.
const shots = {};
for (const m of MAPS) if (fs.existsSync(path.join(root, `assets/load-${m}.jpg`))) shots[m] = dataUrl(`assets/load-${m}.jpg`);
const files = ['geom', 'skeleton', 'arena', 'rotation', 'sim', 'hazards', 'vehicles', 'nav', 'bot', 'vehbot', 'leader', 'smile', 'art', 'world', 'beach', 'basemap', 'props', 'knol', 'loot', 'meeuw', 'models', 'keyart', 'vehmodels', 'body', 'statue', 'fx', 'haunt', 'bones', 'shadowcache', 'view', 'vehview', 'hud', 'vehhud', 'audio', 'vehaudio', 'smileview', 'leaderview', 'net', 'wheel', 'touch', 'game'];
const code = files.map((f) => read(`src/${f}.js`));
const data = `(globalThis.RH = globalThis.RH || {}).LAYOUTS = ${JSON.stringify(layouts).replace(/</g, '\\u003c')};\nglobalThis.RH.LAYOUT = globalThis.RH.LAYOUTS.roundhouse;\nglobalThis.RH.LOGO_URL = 'data:image/png;base64,${fs.readFileSync(path.join(root, 'assets/kp.png')).toString('base64')}';\nglobalThis.RH.WOLF_URL = '${dataUrl('assets/wolf.png')}';\nglobalThis.RH.STAY_URL = '${stayFile ? dataUrl(stayFile) : ''}';\nglobalThis.RH.LOAD_SHOTS = ${JSON.stringify(shots)};`;
const scripts = [data, ...code].map((s) => `<script>\n${s}</script>`).join('\n');
const html = read('src/page.html').replace('<!--SCRIPTS-->', () => scripts);
// Parsing each script here catches syntax errors before the page is published.
code.forEach((s, i) => { try { new Function(s); } catch (e) { console.error(`src/${files[i]}.js: ${e.message}`); process.exit(1); } });
fs.writeFileSync(path.join(root, outFile), html);
// GitHub Pages serves index.html at the site root.
if (outFile === 'roundhouse.html') fs.writeFileSync(path.join(root, 'index.html'), html);
console.log(`${outFile} ${(html.length / 1024).toFixed(0)} KB, maps: ${MAPS.join(', ')}`);
