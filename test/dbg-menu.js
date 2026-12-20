const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  for (const m of ['File', 'Edit', 'Glyph', 'Path', 'View', 'Window']) {
    await p.click('[data-menu="' + m + '"]'); await sleep(100);
    if (m === 'View') { await p.hover('#menuPop .mi.sub'); await sleep(100); }
    await p.screenshot({ path: '/tmp/ffshots/m-' + m + '.png', clip: { x: 0, y: 0, width: 760, height: 760 } });
    await p.keyboard.press('Escape'); await sleep(50);
  }
  await b.close();
})();
