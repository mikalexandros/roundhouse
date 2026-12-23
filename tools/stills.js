// node tools/stills.js [map ...]  ->  assets/load-<map>-<n>.webp
// Takes the pictures for the loading screens and the menus: every angle in src/shots.js, drawn by the game itself
// with nobody and no loot in the picture, then graded by tools/grade.py. Build the page first (tools/build.js),
// and once more afterwards to put the new pictures in it.
// Needs playwright, Python with Pillow and NumPy, and three's build/three.min.js (0.160) for a machine that cannot
// reach the CDN: THREE_JS=path/to/three.min.js.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
require('../src/shots.js');
const SHOTS = globalThis.RH.SHOTS, W = 2560, H = 1440;
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SHOTS);

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stills-'));
  const page = fs.readFileSync(path.join(root, 'roundhouse.html'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const map of want) {
    const p = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await p.route('http://stills.test/**', (r) => r.fulfill({ contentType: 'text/html', body: page }));
    if (process.env.THREE_JS) await p.route(/three\.min\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.THREE_JS) }));
    await p.goto(`http://stills.test/?dev&map=${map}`, { waitUntil: 'commit' });
    await p.waitForFunction(() => window.RHdev && !RHdev.view().fresh, null, { timeout: 300000, polling: 300 });
    // From here on only this script draws.
    await p.evaluate(([w, h]) => {
      window.requestAnimationFrame = () => 0;
      const v = RHdev.view();
      v.setQuality('high'); v.prewarm = () => {}; v.calm = true; v.panLight = 1; v.resize(w, h);
      for (let i = 0; i < 20; i++) RHdev.game().step(1 / 30);
    }, [W, H]);
    for (let i = 0; i < SHOTS[map].length; i++) {
      const url = await p.evaluate((shot) => {
        const v = RHdev.view(), g = RHdev.game();
        v.shot = shot;
        // Twice: what moves with the camera (lamps, shadows) settles in the first.
        v.render(g, [], 0.016); v.render(g, [], 0.016);
        return v.renderer.domElement.toDataURL('image/png');
      }, SHOTS[map][i]);
      const raw = path.join(tmp, `${map}-${i + 1}.png`), out = path.join(root, `assets/load-${map}-${i + 1}.webp`);
      fs.writeFileSync(raw, Buffer.from(url.split(',')[1], 'base64'));
      execFileSync('python3', [path.join(__dirname, 'grade.py'), map, raw, out]);
      console.log(path.relative(root, out), `${Math.round(fs.statSync(out).size / 1024)} KB`);
    }
    await p.close();
  }
  await browser.close();
  fs.rmSync(tmp, { recursive: true });
})().catch((e) => { console.error(e); process.exit(1); });
