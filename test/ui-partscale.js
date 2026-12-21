// Handbuch D122 in der Oberfläche: Add Intermediate Layer… in einer Bauteil-Glyphe fragt Breite/Höhe
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'C.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/CornerComponents.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['_corner.one'], true); }); await sleep(250);
  p.evaluate(() => { window.__ff.runCmd('addIntermediate'); }); await sleep(250);
  ok(await p.$('#psW') !== null, 'Dialog mit Breite/Höhe');
  await p.evaluate(() => { document.getElementById('psW').value = '140'; }); await p.click('#dlgBtns .primary'); await sleep(200);
  const n = await p.evaluate(() => Object.values(window.__ff.app.font.glyph('_corner.one').layers).map((L) => L.meta && L.meta.name).filter(Boolean));
  ok(n.includes('Width 140% Height 100%'), 'Ebene angelegt: ' + n);
  ok(await p.evaluate(() => document.querySelector('.layerRow.on') && document.querySelector('.layerRow.on').textContent.includes('Width 140%')), 'Ebene aktiv in der Ebenen-Palette');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
