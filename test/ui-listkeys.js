// Metrikschlüssel direkt in der Listenansicht und im Glyph-Info-Feld der Übersicht (wie im Glyphs-Spacing-Video): „=O“, „=n+10“, Anzeige „Schlüssel (Wert)“
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const sb = (n, k) => p.evaluate((n, k) => { const a = window.__ff.app; return Math.round(a.font[k](n, a.master)); }, n, k);
  const oL = await sb('n', 'lsb'), oR = await sb('n', 'rsb');
  // Glyph-Info unten links: Q wählen, LSB „=O“
  await p.evaluate(() => { const a = window.__ff.app; a.fontSel = new Set(['m']); window.__ff.changed('sel'); }); await sleep(300);
  const inp = await p.$('[data-gi="lsb"]'); chk(!!inp, 'Glyph-Info LSB-Feld da');
  if (inp) { await inp.click(); await inp.evaluate((e) => e.select()); await p.keyboard.type('=n'); await p.keyboard.press('Enter'); await sleep(200);
    chk(await sb('m', 'lsb') === oL, 'Glyph-Info: =n setzt LSB ' + (await sb('m', 'lsb')) + ' = ' + oL);
    const shown = await p.evaluate(() => document.querySelector('[data-gi="lsb"]').value); chk(/^=n \(/.test(shown), 'Feld zeigt Schlüssel + Wert: ' + shown); }
  // Listenansicht: RSB „=n+10“
  await p.evaluate(() => window.__ff.runCmd('toggleListView')); await sleep(300);
  let cell = await p.$('[data-row="m"] [data-fe="rsb"]');
  if (!cell) { await p.evaluate(() => { const a = window.__ff.app; a.fontSel = new Set(['m']); window.__ff.changed('sel'); }); await sleep(300); cell = await p.$('[data-row="m"] [data-fe="rsb"]'); }
  chk(!!cell, 'Listen-Zelle RSB da');
  if (cell) { await cell.click(); await cell.evaluate((e) => e.select()); await p.keyboard.type('=n+10'); await p.keyboard.press('Enter'); await sleep(300);
    chk(await sb('m', 'rsb') === oR + 10, 'Liste: =n+10 setzt RSB ' + (await sb('m', 'rsb')) + ' = ' + (oR + 10));
    const keys = await p.evaluate(() => window.__ff.app.font.glyph('m').keys); chk(keys && keys.rsb === '=n+10' && keys.lsb === '=n', 'Schlüssel gespeichert ' + JSON.stringify(keys)); }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
