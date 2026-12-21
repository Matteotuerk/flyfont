// Handbuch E49: auf einer Wechsel-Ebene „Add Intermediate Layer“ → Zwischen-Ebene der Wechsel-Form
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.master = 'Bold'; window.__ff.openEdit(['A'], true); }); await sleep(120);
  p.evaluate(() => { window.__ff.runCmd('addAlternate'); }); await sleep(200);
  await p.evaluate(() => { const a = document.querySelector('#brMin'); if (a) a.value = '150'; }); await p.click('#dlgBtns [data-i="1"]'); await sleep(200);
  const k1 = await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return (t.keys || [])[t.active || 0] || null; }); ok(/^Bold \[150\]$/.test(k1 || ''), 'Wechsel-Ebene aktiv: ' + k1);
  p.evaluate(() => { window.__ff.runCmd('addIntermediate'); }); await sleep(200);
  await p.evaluate(() => { document.querySelector('#dlgBody [data-ax="0"]').value = '180'; }); await p.click('#dlgBtns [data-i="1"]'); await sleep(200);
  const ks = await p.evaluate(() => { const g = window.__ff.app.font.glyph('A'); return Object.keys(g.layers).map((k) => k + ':' + ((g.layers[k].meta || {}).kind || 'm')); });
  ok(ks.includes('Bold {180} [150]:bracket'), 'Zwischen-Ebene der Wechsel-Form angelegt: ' + ks.join('|'));
  const t = await p.evaluate(() => window.__ff.glyphsText()); await p.evaluate((t) => window.__ff.openText(t, 'V.glyphs'), t); await sleep(300);
  ok(await p.evaluate(() => !!window.__ff.app.font.glyph('A').layers['Bold {180} [150]']), 'nach Speichern/Öffnen erhalten');
  ok(await p.evaluate(() => window.__ff.exportFonts({ variable: true }).files.length === 1), 'variabler Export läuft');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
