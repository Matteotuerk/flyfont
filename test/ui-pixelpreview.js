// View › Show Pixel Preview: die übrigen Glyphen der Textzeile gerastert (Größe/Modus wie die TrueType-Ansicht)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.openEdit(['n', 'h', 'a'], false); }); await sleep(300);
  const px = () => p.evaluate(() => { const c = document.getElementById('editCanvas'); return Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); });
  const a0 = await px(); await p.evaluate(() => { window.__ff.runCmd('showPixel'); }); await sleep(250); const a1 = await px();
  let d = 0; for (let i = 0; i < a0.length; i += 4) if (Math.abs(a0[i] - a1[i]) > 30) d++;
  chk(await p.evaluate(() => window.__ff.app.settings.pixelPreview === true) && d > 500, 'Show Pixel Preview rastert die Zeile (' + d + ' px)');
  await p.screenshot({ path: '/tmp/ffshots/pixelpreview.png' }); await p.evaluate(() => { window.__ff.runCmd('showPixel'); }); await sleep(200);
  chk(await p.evaluate(() => window.__ff.app.settings.pixelPreview === false), 'wieder aus');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
