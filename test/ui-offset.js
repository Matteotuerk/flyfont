// Filter › Offset Curve: Make Stroke an offenem Pfad, Versatz an geschlossenem, Vorschau, Abbrechen, Rerun
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; p.setDefaultTimeout(8000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const info = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); return { n: L.paths.length, closed: L.paths.map((P) => P.closed), pts: L.paths.map((P) => P.pts.length), ys: L.paths.flatMap((P) => P.pts.map((q) => q.a[1])) }; });
  // offenen Pfad ergänzen
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts: [{ a: [100, 100], l: [100, 100], r: [100, 250], smooth: false }, { a: [300, 400], l: [150, 400], r: [300, 400], smooth: false }] }]; window.__ff.changed(); });
  const i0 = await info();
  await p.evaluate(() => { window.__ff.runCmd('fOffset'); }); await sleep(200);
  chk(await p.$eval('#dialog', (d) => !d.hidden), 'Dialog offen');
  await p.$eval('#ocH', (e) => { e.value = 20; e.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  const iv = await info(); chk(iv.n === 1 && iv.closed[0] === true, 'Vorschau: offener Pfad wird Kontur ' + JSON.stringify(iv.closed));
  await p.click('#dlgBtns [data-i="0"]'); await sleep(150);
  const ic = await info(); chk(ic.closed[0] === false && ic.pts[0] === 2, 'Abbrechen stellt wieder her');
  await p.evaluate(() => { window.__ff.runCmd('fOffset'); }); await sleep(200);
  await p.$eval('#ocS', (e) => { e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await p.click('#dlgBtns [data-i="1"]'); await sleep(200);
  const i1 = await info(); chk(i1.n === 1 && i1.closed[0] && i1.pts[0] >= 4, 'Make Stroke: geschlossene Fläche ' + JSON.stringify(i1.pts));
  chk(Math.max(...i1.ys) >= 409, 'Kontur breiter als Pfad ' + Math.max(...i1.ys));
  // Rückgängig
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150);
  chk((await info()).closed[0] === false, 'Strg+Z macht es rückgängig');
  // geschlossener Pfad: Versatz
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: [[0, 0], [100, 0], [100, 100], [0, 100]].map((v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false })) }]; window.__ff.changed(); });
  await p.evaluate(() => { window.__ff.runCmd('fOffset'); }); await sleep(200);
  await p.$eval('#ocS', (e) => { e.checked = false; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await p.$eval('#ocH', (e) => { e.value = 10; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.click('#dlgBtns [data-i="1"]'); await sleep(200);
  const i2 = await info(); const span = Math.max(...i2.ys) - Math.min(...i2.ys); chk(i2.n === 1 && Math.abs(span - 100) === 20, 'Versatz geschlossen: Höhe ' + span);
  await p.evaluate(() => window.__ff.runCmd('rerunFilter')); await sleep(150);
  const i3 = await info(); const span3 = Math.max(...i3.ys) - Math.min(...i3.ys); chk(Math.abs(span3 - span) === 20, 'Rerun Last Filter: Höhe ' + span3);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
