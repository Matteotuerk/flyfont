// Handbuch A294: Bild ohne Datei → Warnsymbol, Bild-Dialog mit Relink…
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); L.image = { path: 'scan/a.png', x: 0, y: 0, sx: 5, sy: 5, angle: 0, alpha: 0.5 }; a.settings.showImage = true; window.__ff.openEdit(['a'], false); }); await sleep(400);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const orange = await p.evaluate(() => { const c = document.getElementById('editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 120 && d[i + 1] < 160 && d[i + 2] < 40) k++; return k; });
  chk(orange > 20, 'Warnsymbol bei fehlender Bilddatei (' + orange + ' px)');
  await p.evaluate(() => { window.__ff.runCmd('imageSettings'); }); await sleep(200);
  const btns = await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].map((x) => x.textContent));
  chk(btns.includes('Relink…'), 'Bild-Dialog hat Relink… ' + JSON.stringify(btns));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
