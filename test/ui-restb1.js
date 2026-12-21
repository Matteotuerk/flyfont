// Restlücken Teil 1: _-Glyphen ohne Export-Häkchen (B101), Create Composite nur aktueller Master / Alt alle (D55), Pixel-Taste X (D139), Fit-Curve-Bereich 1–100 (B14)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  // B101
  const r1 = await p.evaluate(() => { const f = window.__ff.app.font; f.addGlyph('_part.test'); window.__ff.changed('glyphs'); const { isExported } = window.__ffModel || {}; const g = f.glyph('_part.test'); return { ex: g.export }; });
  ok(r1.ex === undefined, '_-Glyphe ohne export-Feld');
  const txt = await p.evaluate(() => window.__ff.glyphsText()); ok(/\{\nexport = 0;\nglyphname = _part\.test;/.test(txt), '.glyphs schreibt export = 0 für _part.test');
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['_part.test']); window.__ff.runCmd('toggleExport'); }); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('_part.test').export === true), 'Export einschalten bei _-Glyphe = export: true');
  const txt2 = await p.evaluate(() => window.__ff.glyphsText()); ok(/\{\nexport = 1;\nglyphname = _part\.test;/.test(txt2), '.glyphs schreibt export = 1');
  await p.evaluate(async (t) => { await window.__ff.openText(t, 'U2.glyphs'); }, txt2); await sleep(300);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('_part.test').export === true), 'export = 1 bleibt nach dem Öffnen');
  // D55
  const r2 = await p.evaluate(async () => { const ff = window.__ff, f = ff.app.font; const ms = f.masters; for (const m of ms) { const L = f.layer('adieresis', m); L.components = []; L.paths = [{ closed: true, pts: [{ a: [0, 0], l: [0, 0], r: [0, 0] }, { a: [100, 0], l: [100, 0], r: [100, 0] }, { a: [100, 100], l: [100, 100], r: [100, 100] }] }]; }
    f.rev++; ff.changed('glyph'); ff.openEdit(['adieresis'], true); ff.app.master = ms[1]; ff.changed('master'); ff.runCmd('createComposite'); await new Promise((r) => setTimeout(r, 100));
    return ms.map((m) => f.layer('adieresis', m).components.length); });
  ok(r2[1] === 2 && r2[0] === 0 && r2[2] === 0, 'Create Composite nur im aktuellen Master: ' + r2);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = true; window.__ff.runCmd('createComposite'); window.__ff.app.settings.allMasters = false; });
  ok((await p.evaluate(() => window.__ff.app.font.masters.map((m) => window.__ff.app.font.layer('adieresis', m).components.length))).every((n) => n === 2), 'Edit All Masters = alle Master');
  // D139
  await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press('x'); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.tool === 'pencil' && window.__ff.app.settings.pencilKind === 'pixel'), 'Taste X = Pixel-Werkzeug');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
