// Bedien-Abgleich (Selection Info baut der Bauteile-Strang) U7/GI02 (Glyph Info: Spaltenkopf sortiert)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const TXT = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), TXT); await sleep(400);
  // R16: Bild aus dem Dateimanager auf eine Zelle ziehen
  const dr = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 20; c.height = 40; c.getContext('2d').fillRect(0, 0, 10, 10); const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'scan.png', { type: 'image/png' })); const cv = document.getElementById('fontCanvas'); const R = cv.getBoundingClientRect(); const pt = { clientX: R.left + 40, clientY: R.top + 60 };
    const n = window.__ffGlyphAt(pt); cv.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, ...pt })); await new Promise((r) => setTimeout(r, 500));
    const a = window.__ff.app; const im = a.font.layer(n, a.master).image; return [n, im && im.path, im && im.sx]; });
  ok(dr[1] === 'scan.png' && dr[2] > 1, 'Bild landet in der Ebene der Glyphe unter dem Zeiger ' + JSON.stringify(dr));
  // I4: Symbol wechselt im Inspector zu den senkrechten Metriken
  await p.evaluate(() => { const a = window.__ff.app; a.settings.infoBox = true; a.settings.giVert = false; a.fontSel = new Set(['A']); window.__ff.changed('sel'); }); await sleep(300);
  await p.evaluate(() => document.querySelector('[data-gi-metsw]').click()); await sleep(150);
  ok(await p.evaluate(() => !!document.querySelector('[data-gi="tsb"]') && !!document.querySelector('[data-gi="bsb"]') && !!document.querySelector('[data-gi="vorigin"]') && !document.querySelector('[data-gi="lsb"]')), 'Inspector zeigt TSB / Height / BSB');
  const vt = await p.evaluate(() => { const i = document.querySelector('[data-gi="tsb"]'); i.value = '50'; i.dispatchEvent(new Event('change', { bubbles: true })); const a = window.__ff.app; const L = a.font.layer('A', a.master); const b = a.font.bounds('A', a.master); return [L.vertOrigin, Math.round(a.font.project.ascender - L.vertOrigin - b.yMax)]; });
  ok(vt[1] === 50, 'TSB 50 setzt den senkrechten Ursprung ' + vt);
  await p.evaluate(() => document.querySelector('[data-gi-metsw]').click()); await sleep(150);
  ok(await p.evaluate(() => !!document.querySelector('[data-gi="lsb"]')), 'zweiter Klick zurück zu LSB / Width / RSB');
  // Glyph Info sortieren
  p.evaluate(() => { window.__ff.runCmd('glyphInfoWin'); }).catch(() => {}); await sleep(300);
  await p.evaluate(() => { const i = document.getElementById('gwQ'); i.value = 'alpha'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
  const names = () => p.evaluate(() => [...document.querySelectorAll('.gwRow .gwName')].map((x) => x.textContent.trim()));
  await p.click('[data-gwsort="name"]'); await sleep(100); const n1 = await names();
  ok(n1.length > 3 && n1.every((x, i) => !i || n1[i - 1].toLowerCase() <= x.toLowerCase()), 'Klick auf „Name“ sortiert aufsteigend');
  await p.click('[data-gwsort="name"]'); await sleep(100); const n2 = await names();
  ok(n2.length === n1.length && n2.every((x, i) => !i || n2[i - 1].toLowerCase() >= x.toLowerCase()), 'zweiter Klick dreht um');
  await p.click('[data-gwsort="u"]'); await sleep(100); ok(await p.evaluate(() => document.querySelector('.gwSort.on').textContent === 'Unicode'), 'Unicode-Spalte markiert');
  // G4-11: Update Glyph Info – Name aus Unicode, Eigenschaften zurück
  await p.keyboard.press('Escape'); await sleep(100);
  const r = await p.evaluate(() => { const a = window.__ff.app; const F = a.font; const g = F.addGlyph('uni00E4x'); g.name = 'uni00E4'; F.reindex(); g.unicode = 0xE4; for (const m of F.masters) g.layers[m] = { width: 500, paths: [], components: [], anchors: [] };
    if (F.glyph('adieresis')) F.removeGlyph('adieresis'); F.glyph('A').extra = { ...(F.glyph('A').extra || {}), category: 'Symbol' };
    a.fontSel = new Set(['uni00E4', 'A']); window.__ff.runCmd('updateGlyphInfo'); return { n: !!F.glyph('adieresis') && !F.glyph('uni00E4'), u: F.glyph('adieresis') && F.glyph('adieresis').unicode, c: (F.glyph('A').extra || {}).category, sel: [...a.fontSel].join() }; });
  ok(r.n && r.u === 0xE4, 'Update Glyph Info benennt uni00E4 → adieresis ' + JSON.stringify(r));
  ok(!r.c && /adieresis/.test(r.sel), 'eigene Kategorie zurückgesetzt, Auswahl folgt dem neuen Namen');
  // U5: Add Glyphs mit vorhandenem Namen fragt Replace / Keep Existing / Cancel; L128: Zähler zeigt auch „1 selected“
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('A', a.master).paths = [{ closed: true, pts: [[0, 0], [10, 0], [10, 10]].map((q) => ({ a: q, l: q, r: q })) }]; });
  p.evaluate(() => { window.__ff.runCmd('addGlyphs'); }).catch(() => {}); await sleep(300);
  await p.evaluate(() => { document.getElementById('dlgAdd').value = 'A zzq'; document.querySelector('#dlgBtns .primary').click(); }); await sleep(300);
  ok(await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].map((b) => b.textContent).join() === 'Cancel,Replace,Keep Existing'), 'Add Glyphs: Nachfrage bei vorhandener Glyphe');
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((b) => b.textContent === 'Keep Existing').click()); await sleep(300);
  ok(await p.evaluate(() => { const a = window.__ff.app; return !!a.font.glyph('zzq') && a.font.layer('A', a.master).paths.length === 1; }), 'Keep Existing: neue angelegt, A unverändert');
  await p.evaluate(() => { const a = window.__ff.app; a.fontSel = new Set(['zzq']); window.__ff.changed('sel'); window.__ff.runCmd('deselect'); a.fontSel = new Set(['zzq']); window.__ff.runCmd('invertSel'); window.__ff.runCmd('invertSel'); }); await sleep(200);
  ok(await p.evaluate(() => / · 1 selected$/.test(document.getElementById('fontCount').textContent)), 'Zähler zeigt „1 selected“ und folgt Invert Selection: ' + await p.evaluate(() => document.getElementById('fontCount').textContent));
  // R11: Umschalt+Pfeil erweitert und verkleinert wieder; Z11: kleinste Größe ohne Namen
  await p.keyboard.press('Escape'); await sleep(100);
  { const R = await p.evaluate(() => { const r = document.getElementById('fontCanvas').getBoundingClientRect(); return [r.left + 40, r.top + 60]; }); await p.mouse.click(R[0], R[1]); await sleep(450); }
  for (let i = 0; i < 3; i++) { await p.keyboard.down('Shift'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Shift'); await sleep(60); }
  const s3 = await p.evaluate(() => window.__ff.app.fontSel.size);
  await p.keyboard.down('Shift'); await p.keyboard.press('ArrowLeft'); await p.keyboard.up('Shift'); await sleep(80);
  const s2 = await p.evaluate(() => window.__ff.app.fontSel.size);
  ok(s3 === 4 && s2 === 3, 'Umschalt+→ ×3 = 4 gewählt, Umschalt+← = 3 (' + s3 + ', ' + s2 + ')');
  // K016: Ausschneiden in der Übersicht
  await p.evaluate(() => { const a = window.__ff.app; a.fontSel = new Set(['zzq']); window.__ff.runCmd('cut'); }); await sleep(200);
  ok(await p.evaluate(() => !window.__ff.app.font.glyph('zzq')), 'Strg+X schneidet die Glyphe aus');
  await p.evaluate(() => window.__ff.runCmd('paste')); await sleep(400);
  ok(await p.evaluate(() => !!window.__ff.app.font.glyph('zzq')), 'Strg+V fügt sie wieder ein');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
