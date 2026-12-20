const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/gf/Nunito.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['H', 'n', 'o'], false); }); await sleep(200);
  await p.evaluate(() => { const a = window.__ff.app; a.tabs[a.tab].active = 1; a.sel.clear(); a.sel.add('h:0:1:r'); window.__ff.runCmd('zoomFit'); }); await sleep(300);
  await p.screenshot({ path: '/tmp/ffshots/info-new.png' });
  // W/H with a path selected
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('n', a.master); a.sel.clear(); L.paths[0].pts.forEach((_, i) => a.sel.add('n:0:' + i)); window.__ff.runCmd('zoomFit'); }); await sleep(200);
  const w0 = await p.$eval('#ib_w', (e) => e.value); await p.click('#ib_w', { count: 3 }); await p.keyboard.type('300'); await p.keyboard.press('Enter'); await sleep(150);
  console.log('W before', w0, 'after', await p.$eval('#ib_w', (e) => e.value));
  await b.close();
})();
