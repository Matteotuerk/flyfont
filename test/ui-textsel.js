// Text-Werkzeug: Umschalt+Pfeil markiert Glyphen, Strg+A alles, Löschen/Tippen ersetzt die Auswahl, Filter wirken auf markierte Glyphen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const T = () => p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return { text: t.text.join(' '), cur: t.cursor, selA: t.selA }; });
  await p.evaluate(() => { window.__ff.openEdit(['A', 'a', 'n', 'h'], false); window.__ff.setTool('text'); const t = window.__ff.app.tabs[window.__ff.app.tab]; t.cursor = 1; t.selA = null; window.__ff.changed('active'); }); await sleep(200);
  await p.keyboard.down('Shift'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Shift'); await sleep(100);
  let s = await T(); chk(s.selA === 1 && s.cur === 3, 'Umschalt+→ markiert a n ' + JSON.stringify(s));
  // Filter auf markierte Glyphen: Reverse Contours? nehme Transformations-Filter über runCmd 'reverse'? -> direkt Filter-API prüfen über Glyph-Zustand
  const before = await p.evaluate(() => { const a = window.__ff.app; return ['A', 'a', 'n'].map((n) => JSON.stringify(a.font.layer(n, a.master).paths.map((P) => P.pts[0].a))); });
  await p.keyboard.press('ArrowLeft'); await sleep(50); s = await T(); chk(s.selA == null && s.cur === 1, '← ohne Umschalt hebt Auswahl auf, Marke an den Anfang');
  await p.keyboard.down('Shift'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Shift'); await sleep(50);
  await p.keyboard.press('Backspace'); await sleep(100); s = await T(); chk(s.text === 'A n h' && s.cur === 1, 'Löschen entfernt markierte Glyphe ' + s.text);
  await p.keyboard.down('Control'); await p.keyboard.press('KeyA'); await p.keyboard.up('Control'); await sleep(100);
  s = await T(); chk(s.selA === 0 && s.cur === 3, 'Strg+A markiert den ganzen Text ' + JSON.stringify(s));
  const names = await p.evaluate(() => { return window.__ff.textSelNames ? window.__ff.textSelNames() : null; });
  await p.keyboard.type('o'); await sleep(100); s = await T(); chk(s.text.split(' ').length === 1, 'Tippen ersetzt die Auswahl ' + s.text);
  // Filter auf markierte Glyphen
  await p.evaluate(() => { window.__ff.openEdit(['a', 'n', 'h'], false); window.__ff.setTool('text'); const t = window.__ff.app.tabs[window.__ff.app.tab]; t.cursor = 0; t.selA = null; window.__ff.changed('active'); }); await sleep(150);
  await p.keyboard.down('Shift'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Shift'); await sleep(50);
  const snap = () => p.evaluate(() => { const a = window.__ff.app; return ['a', 'h'].map((n) => JSON.stringify(a.font.layer(n, a.master).paths)); });
  const s0 = await snap(); await p.evaluate(() => window.__ff.runCmd('fRoughen')); await sleep(300);
  chk(await p.evaluate(() => /selected in the text/.test(document.querySelector('#dialog').textContent)), 'Filter-Dialog nennt die Textauswahl');
  await p.evaluate(() => { const b = [...document.querySelectorAll('#dialog button')].find((x) => /Apply/.test(x.textContent)); b.click(); }); await sleep(300);
  const s1 = await snap(); chk(s1[0] !== s0[0] && s1[1] === s0[1], 'Filter ändert nur die markierte Glyphe a');
  chk(!errs.length, 'keine Fehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
