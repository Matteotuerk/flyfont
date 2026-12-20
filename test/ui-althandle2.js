// Alt erst mitten im Griff-Ziehen drücken: Winkel springt zurück auf den ursprünglichen und bleibt
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  for (const grid of [0, 1, 10]) {
  await p.evaluate((g) => { const a = window.__ff.app; a.font.project.gridSpacing = g; const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts: [{ a: [100, 100], l: [100, 100], r: [100, 100] }, { a: [300, 300], l: [230, 270], r: [370, 330], smooth: true }, { a: [500, 100], l: [500, 100], r: [500, 100] }] }]; a.sel.clear(); window.__ff.changed(); }, grid); await sleep(100);
  const s = await p.evaluate(() => window.__ff.screenOf([370, 330]));
  await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s[0] + 10, s[1] + 20, { steps: 2 }); await p.keyboard.down("Alt"); await p.mouse.move(s[0] + 47, s[1] - 31, { steps: 5 }); await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(100);
  const q = await p.evaluate(() => { const a = window.__ff.app; const q = a.font.layer('A', a.master).paths[0].pts[1]; return [q.a, q.l, q.r]; });
  const ang = Math.atan2(q[2][1] - q[0][1], q[2][0] - q[0][0]) * 180 / Math.PI; const ok = Math.abs(ang - Math.atan2(30, 70) * 180 / Math.PI) < 0.05 && (grid === 0 || (q[2][0] % grid === 0 && q[2][1] % grid === 0)); console.log((ok ? 'ok   ' : 'FEHLER ') + 'Raster ' + grid + ': Winkel ' + ang.toFixed(2)); if (!ok) process.exitCode = 1;
  }
  await b.close();
})();
