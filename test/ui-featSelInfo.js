// Bedien-Abgleich R23 (Info for Selection in der Übersicht) + U7/GI02 (Glyph Info: Spaltenkopf sortiert)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const TXT = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), TXT); await sleep(400);
  await p.evaluate(() => { const a = window.__ff.app; a.fontSel = new Set(['A']); window.__ff.changed('sel'); }); await sleep(100);
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('KeyI'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(200);
  ok(await p.evaluate(() => { const w = document.getElementById('selInfoWin'); return !!w && !w.hidden; }), 'Strg+Alt+I öffnet in der Übersicht Selection Info');
  ok(await p.evaluate(() => document.querySelector('[data-si="name"]').value === 'A' && document.querySelector('[data-si="productionName"]').placeholder === 'A'), 'Name und Production Name (Vorgabe grau)');
  ok(await p.evaluate(() => document.querySelector('[data-si="sortName"]').disabled), 'Sort Name gesperrt ohne Häkchen');
  await p.click('[data-si-keep]'); await sleep(150);
  ok(await p.evaluate(() => !document.querySelector('[data-si="sortName"]').disabled), 'Häkchen gibt Sort Name frei');
  await p.evaluate(() => { const i = document.querySelector('[data-si="sortName"]'); i.value = 'zzA'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('A').extra.sortName === 'zzA' && window.__ff.app.font.glyph('A').extra.sortNameKeep), 'Sort Name gespeichert');
  // Mehrfachauswahl: Multiple Values, Eingabe gilt für alle
  await p.evaluate(() => { const a = window.__ff.app; a.font.glyph('a').extra = { ...(a.font.glyph('a').extra || {}), script: 'greek' }; a.fontSel = new Set(['A', 'a']); }); await sleep(450);
  ok(await p.evaluate(() => { const i = document.querySelector('[data-si="script"]'); return i.value === '' && i.placeholder === 'Multiple Values' && document.querySelector('[data-si="name"]').disabled; }), 'Auswahl folgt: gemischte Werte als „Multiple Values“');
  await p.evaluate(() => { const i = document.querySelector('[data-si="script"]'); i.value = 'latin'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => ['A', 'a'].every((n) => window.__ff.app.font.glyph(n).extra.script === 'latin')), 'Eingabe gilt für alle gewählten');
  await p.evaluate(() => { const s = document.querySelector('[data-si="direction"]'); s.value = 'RTL'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('a').extra.direction === 'RTL'), 'Writing Direction');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150);
  ok(await p.evaluate(() => !(window.__ff.app.font.glyph('a').extra || {}).direction), 'Strg+Z');
  await p.focus('#selInfoWin'); await p.keyboard.press('Escape'); await sleep(100);
  ok(await p.evaluate(() => document.getElementById('selInfoWin').hidden), 'Esc schließt');
  // R16: Bild aus dem Dateimanager auf eine Zelle ziehen
  const dr = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 20; c.height = 40; c.getContext('2d').fillRect(0, 0, 10, 10); const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'scan.png', { type: 'image/png' })); const cv = document.getElementById('fontCanvas'); const R = cv.getBoundingClientRect(); const pt = { clientX: R.left + 40, clientY: R.top + 60 };
    const n = window.__ffGlyphAt(pt); cv.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, ...pt })); await new Promise((r) => setTimeout(r, 500));
    const a = window.__ff.app; const im = a.font.layer(n, a.master).image; return [n, im && im.path, im && im.sx]; });
  ok(dr[1] === 'scan.png' && dr[2] > 1, 'Bild landet in der Ebene der Glyphe unter dem Zeiger ' + JSON.stringify(dr));
  // I4: Symbol wechselt im Inspector zu den senkrechten Metriken
  await p.evaluate(() => { const a = window.__ff.app; a.settings.infoBox = true; a.settings.giVert = false; a.fontSel = new Set(['A']); window.__ff.changed('sel'); }); await sleep(300);
  await p.evaluate(() => document.querySelector('[data-gi-vert]').click()); await sleep(150);
  ok(await p.evaluate(() => !!document.querySelector('[data-gi="tsb"]') && !!document.querySelector('[data-gi="bsb"]') && !!document.querySelector('[data-gi="vertWidth"]') && !document.querySelector('[data-gi="lsb"]')), 'Inspector zeigt TSB / Height / BSB');
  const vt = await p.evaluate(() => { const i = document.querySelector('[data-gi="tsb"]'); i.value = '50'; i.dispatchEvent(new Event('change', { bubbles: true })); const a = window.__ff.app; const L = a.font.layer('A', a.master); const b = a.font.bounds('A', a.master); return [L.vertOrigin, Math.round(a.font.project.ascender - L.vertOrigin - b.yMax)]; });
  ok(vt[1] === 50, 'TSB 50 setzt den senkrechten Ursprung ' + vt);
  await p.evaluate(() => document.querySelector('[data-gi-vert]').click()); await sleep(150);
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
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
