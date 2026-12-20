const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); p.on('console', (m) => console.log('C', m.text())); p.on('pageerror', (e) => console.log('E', e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(400); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A', 'V'], false)); await sleep(200);
  await p.keyboard.press('t'); await p.evaluate(() => { const t = window.__ff.app.tabs[1]; t.cursor = 1; });
  console.log(await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify({ tool: a.tool, text: a.tabs[1].text, master: a.master, hasV: !!a.font.glyph('V'), groupsA: a.font.glyph('A').rightGroup }); }));
  await p.evaluate(() => { document.addEventListener('keydown', (e) => console.log('key', e.key, e.ctrlKey, e.altKey), true); });
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('ArrowLeft'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(100);
  await b.close();
})();
