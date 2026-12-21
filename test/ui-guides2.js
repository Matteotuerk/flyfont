// Hilfslinien wie Glyphs: Doppelklick dreht 90°, sperren (nicht wählbar), Messhilfslinie (.glyphs showMeasurement), Tab durch Hilfslinien und Anker
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.openEdit(['n'], false); window.__ff.setTool('select'); const L = window.__ff.app.font.layer('n', window.__ff.app.master); L.guides = [{ x: 0, y: 250, angle: 0 }, { x: 100, y: 0, angle: 90 }]; window.__ff.changed('layer'); }); await sleep(200);
  const scr = (x, y) => p.evaluate((x, y) => window.__ff.toScreen ? window.__ff.toScreen([x, y]) : null, x, y);
  const G = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__ff.app.font.layer('n', window.__ff.app.master).guides)));
  // Doppelklick auf Hilfslinie (über Ereignis wie die Edit-Ansicht)
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ff-guide-rot', { detail: { k: 0 } }))); await sleep(100);
  chk((await G())[0].angle === 90, 'Doppelklick dreht um 90°');
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['g:0']); window.__ff.changed('sel'); }); await sleep(50);
  await p.keyboard.press('Tab'); await sleep(80);
  chk(await p.evaluate(() => window.__ff.app.sel.has('g:1')), 'Tab: nächste Hilfslinie');
  await p.keyboard.down('Shift'); await p.keyboard.press('Tab'); await p.keyboard.up('Shift'); await sleep(80);
  chk(await p.evaluate(() => window.__ff.app.sel.has('g:0')), 'Umschalt+Tab: vorherige');
  await p.evaluate(() => window.__ff.runCmd('guideMeasure')); await sleep(80);
  chk((await G())[0].measure === true, 'Show Measurements setzt Messhilfslinie');
  await p.evaluate(() => window.__ff.runCmd('guideLock')); await sleep(80);
  chk((await G())[0].locked === true && (await p.evaluate(() => !window.__ff.app.sel.has('g:0'))), 'Lock Guide sperrt und hebt Auswahl auf');
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['g:1']); window.__ff.changed('sel'); }); await p.keyboard.press('Tab'); await sleep(80);
  chk(await p.evaluate(() => window.__ff.app.sel.has('g:1')), 'Tab überspringt gesperrte Hilfslinie');
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  chk(/locked = 1;\npos = \(0,250\);\nshowMeasurement = 1;/.test(txt), 'gespeichert: locked + showMeasurement');
  await p.evaluate(() => window.__ff.runCmd('guideUnlockAll')); await sleep(80);
  chk(!(await G())[0].locked, 'Unlock All Guides');
  // Anker
  await p.evaluate(() => { const L = window.__ff.app.font.layer('n', window.__ff.app.master); L.anchors = [{ name: 'top', x: 200, y: 600 }, { name: 'bottom', x: 200, y: 0 }]; window.__ff.app.sel = new Set(['a:0']); window.__ff.changed('layer'); }); await sleep(80);
  await p.keyboard.press('Tab'); await sleep(80);
  chk(await p.evaluate(() => window.__ff.app.sel.has('a:1')), 'Tab: nächster Anker');
  await p.screenshot({ path: '/tmp/ffshots/guides2.png' });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
