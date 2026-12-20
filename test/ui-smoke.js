const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('PAGE ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await p.goto('file:///tmp/ff/index.html'); await new Promise((r) => setTimeout(r, 600));
  await p.screenshot({ path: '/tmp/ffshots/01-start.png' });
  await p.evaluate(() => { document.querySelector('[data-w="close"]').click(); });
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans3.glyphs'), txt); await new Promise((r) => setTimeout(r, 500));
  await p.screenshot({ path: '/tmp/ffshots/02-font.png' });
  await p.evaluate(() => window.__ff.openEdit(['A', 'a', 'h', 'n', 'Adieresis', 'a'], false)); await new Promise((r) => setTimeout(r, 400));
  await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; t.active = 1; window.__ff.runCmd('zoomFit'); });
  await new Promise((r) => setTimeout(r, 300));
  await p.screenshot({ path: '/tmp/ffshots/03-edit.png' });
  // Punkt anklicken und ziehen
  const st = await p.evaluate(() => { const L = window.__ff.app.font.layer('a', window.__ff.app.master); return { n: L.paths.length, p0: L.paths[0].pts[0].a }; });
  console.log('a paths', JSON.stringify(st));
  console.log(errs.join('\n') || 'keine Fehler');
  await b.close();
})();
