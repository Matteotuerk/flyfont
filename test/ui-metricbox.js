// Maße unter der Glyphe: Metrikschlüssel zeigen „Schlüssel (Ergebnis)“ wie Glyphs („=H/4 (25)“), Eingabe mit Klammer-Ergebnis wird richtig gelesen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const a = window.__ff.app; a.settings.infoBox = false; a.settings.showMetrics = true; window.__ff.openEdit(['m'], false); }); await sleep(400);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const el = await p.$('#mb_lsb'); chk(!!el && await p.evaluate(() => !document.getElementById('metricBox').hidden), 'Maß-Leiste sichtbar');
  if (el) { await el.click(); await el.evaluate((e) => e.select()); await p.keyboard.type('=n'); await p.keyboard.press('Enter'); await p.evaluate(() => document.activeElement.blur()); await sleep(300);
    const v = await p.evaluate(() => document.getElementById('mb_lsb').value); chk(/^=n \(\d+(\.\d+)?\)$/.test(v), 'zeigt Schlüssel (Ergebnis): ' + v);
    await el.click(); await el.evaluate((e) => { e.value = '=n+10 (100)'; e.dispatchEvent(new Event('change')); }); await sleep(300);
    const k = await p.evaluate(() => window.__ff.app.font.glyph('m').keys.lsb); chk(k === '=n+10', 'Eingabe mit Klammer gelesen: ' + k); }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
