// Palette „Stroke“: Kontur an offenen Pfaden (Monoline), Anzeige, Maße, Speichern/Laden, Export, Expand; Glyphs-3-Datei mit strokeWidth
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; p.setDefaultTimeout(8000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const a = window.__ff.app; a.settings.sidebar = true; const L = a.font.layer('A', a.master); L.components = []; L.paths = [{ closed: false, pts: [{ a: [100, 0], l: [100, 0], r: [100, 0], smooth: false }, { a: [100, 500], l: [100, 500], r: [100, 500], smooth: false }] }]; a.sel.clear(); window.__ff.runCmd('toggleSidebar'); window.__ff.runCmd('toggleSidebar'); window.__ff.changed(); }); await sleep(300);
  chk(await p.$('[data-pal="stroke"] [data-stk="strokeWidth"]') !== null, 'Palette Stroke mit W-Feld (Glyphs 4: immer da)');
  await p.$eval('[data-pal="stroke"] [data-stk="strokeWidth"]', (e) => { e.value = 40; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250);
  const w0 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].attr; }); chk(w0 && +w0.strokeWidth > 0, 'Kontur gesetzt ' + JSON.stringify(w0));
  await p.$eval('[data-pal="stroke"] [data-stk="strokeWidth"]', (e) => { e.value = 60; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250);
  const bb = await p.evaluate(() => { const a = window.__ff.app; return a.font.bounds('A', a.master); }); chk(Math.abs(bb.xMin - 70) < 0.6 && Math.abs(bb.xMax - 130) < 0.6, 'Maße aus der Kontur: LSB 70 ' + JSON.stringify(bb));
  await p.click('[data-pal="stroke"] [data-stk="pct"][data-v="-100"]'); await sleep(250);
  const bl = await p.evaluate(() => { const a = window.__ff.app; return a.font.bounds('A', a.master); }); chk(Math.abs(bl.xMin - 40) < 0.6 && Math.abs(bl.xMax - 100) < 0.6, 'Position links: 40…100 ' + JSON.stringify(bl));
  await p.click('[data-pal="stroke"] [data-stk="lineCapEnd"][data-v="1"]'); await sleep(250);
  const bc = await p.evaluate(() => { const a = window.__ff.app; return a.font.bounds('A', a.master); }); chk(bc.yMax > 520, 'Runde Kappe oben ' + bc.yMax);
  // Speichern und wieder laden
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/attr = \{[^}]*strokeWidth = 60/.test(txt), 'Datei enthält attr strokeWidth');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300); await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(200);
  const re = await p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('A', a.master).paths[0]; return { closed: P.closed, n: P.pts.length, attr: P.attr }; });
  chk(re.closed === false && re.n === 2 && re.attr && +re.attr.strokeWidth === 60 && +re.attr.lineCapEnd === 1, 'Wieder geladen: offener Pfad mit Kontur ' + JSON.stringify(re));
  // Export: Kontur wird Fläche
  const ex = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true }); return r.files.length; }); chk(ex >= 1, 'OTF-Export mit Kontur');
  // Expand
  await p.evaluate(() => { const a = window.__ff.app; a.settings.sidebar = true; window.__ff.changed(); }); await sleep(250);
  await p.click('[data-pal="stroke"] [data-stk="expand"]'); await sleep(250);
  const exd = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); return L.paths.map((P) => [P.closed, P.pts.length, !!P.attr]); }); chk(exd.length === 1 && exd[0][0] === true && exd[0][1] >= 4 && !exd[0][2], 'Expand: echte Umrisse ' + JSON.stringify(exd));
  // Glyphs-3-Testdatei mit Kontur
  await p.evaluate((t) => window.__ff.openText(t, 'v3.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsFileFormatv3.glyphs', 'utf8')); await sleep(400);
  const sv = await p.evaluate(() => { const f = window.__ff.app.font; for (const g of f.glyphs) for (const m of f.masters) { const L = g.layers[m]; if (L && L.paths.some((P) => P.attr && P.attr.strokeWidth)) return g.name + ' ' + m; } return null; });
  chk(!!sv, 'Glyphs-3-Datei: Pfad mit Kontur bleibt bearbeitbar ' + sv);
  const t2 = await p.evaluate(() => window.__ff.glyphsText()); chk(/strokeWidth/.test(t2), 'und wird wieder mit strokeWidth gespeichert');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
