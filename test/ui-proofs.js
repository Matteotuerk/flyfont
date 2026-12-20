const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2], 'utf8')); await sleep(300);
  await p.evaluate(() => { const a = window.__ff.app; a.settings.preview = true; a.settings.previewMode = 'words'; window.__ff.openEdit(['g'], false); }); await sleep(300);
  ok(await p.evaluate(() => !document.querySelector('#previewStrip').hidden), 'Vorschau unten sichtbar');
  ok(await p.evaluate(() => document.querySelectorAll('#previewModes button').length === 3), 'Drei Probe-Arten');
  await p.screenshot({ path: '/tmp/ffshots/21-woerter.png' });
  await p.click('#previewModes [data-pm="spacing"]'); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.settings.previewMode === 'spacing'), 'Umschalten auf Spacing');
  await p.screenshot({ path: '/tmp/ffshots/22-spacing.png', clip: { x: 0, y: 640, width: 1400, height: 220 } });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
