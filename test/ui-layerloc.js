// Zwischen-Ebene: leeres Achsenfeld = Koordinate des aktuellen Masters (Handbuch E40)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['A'], true); window.__ff.app.master = window.__ff.app.font.masters[1]; window.__ff.changed('master'); }); await sleep(250);
  const before = await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('A').layers));
  await p.evaluate(() => { window.__ff.runCmd('addIntermediate'); }); await sleep(250);
  const ph = await p.$eval('#dlgBody [data-ax="0"]', (i) => i.placeholder); ok(ph !== '', 'Feld zeigt Master-Wert als Platzhalter: ' + ph);
  await p.$eval('#dlgBody [data-ax="0"]', (i) => { i.value = ''; });
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => /Add/.test(x.textContent)).click()); await sleep(250);
  const nk = await p.evaluate((b) => Object.keys(window.__ff.app.font.glyph('A').layers).filter((k) => !b.includes(k)), before);
  ok(nk.length === 1 && nk[0].includes('{' + ph), 'neue Ebene an Master-Koordinate: ' + nk.join(','));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
