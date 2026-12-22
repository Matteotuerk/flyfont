const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  const P = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__ff.app.font.project)));
  const typeIn = async (sel, v) => { await p.evaluate((sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v); await sleep(40); };
  await p.keyboard.down('Control'); await p.keyboard.press('i'); await p.keyboard.up('Control'); await sleep(150);
  ok(await p.evaluate(() => [...document.querySelectorAll('.shTabs [data-page]')].map((b) => b.textContent).join(',') === 'Font,Masters,Exports,Features,Other,Notes'), 'Reiter oben: Font, Masters, Exports, Features, Other, Notes');
  await p.screenshot({ path: '/tmp/ffshots/fi-font.png' });
  // Achse ausblenden, Custom Parameter über Suche
  await p.click('[data-ax="0"][data-f="hidden"]'); await sleep(40); ok((await P()).axes[0].hidden === true, 'Achse „Hidden“ setzbar');
  await p.click('[data-cp-add]'); await sleep(60); await p.type('#cpSearch', 'vendor'); await sleep(60);
  ok(await p.evaluate(() => document.querySelectorAll('#cpList [data-cp-pick]').length >= 1 && document.querySelector('#cpList em').textContent.length > 10), 'Parameter-Suche zeigt Treffer mit Erklärung');
  await p.screenshot({ path: '/tmp/ffshots/fi-cp.png' });
  await p.click('#cpList [data-cp-sel="vendorID"]'); await sleep(40); await p.click('#cpList [data-cp-pick="vendorID"]'); await sleep(60); await typeIn('[data-cp="vendorID"]', 'FLYF'); ok((await P()).vendorID === 'FLYF' && await p.evaluate(() => !document.querySelector('.fiPick')), 'vendorID über Suche hinzugefügt (wirkt beim Export)');
  await sleep(100); await p.click('[data-cp-add]'); await sleep(100); await p.type('#cpSearch', 'panose'); await sleep(40); await p.click('#cpList [data-cp-sel="panose"]'); await sleep(40); await p.click('#cpList [data-cp-pick="panose"]'); await sleep(60);
  await typeIn('[data-cp="panose"]', '2, 0, 5, 3, 0, 0, 0, 2, 0, 4'); ok(JSON.stringify((await P()).customParams[0]) === '{"name":"panose","value":[2,0,5,3,0,0,0,2,0,4]}', 'panose als Liste gespeichert');
  await p.click('#fiNow'); await sleep(40); ok(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \+0000$/.test((await P()).date), 'Creation Date „Now“');
  // Masters: Liste links, Metrik-Zeilen
  await p.click('[data-page="masters"]'); await sleep(80);
  ok(await p.evaluate(() => document.querySelectorAll('.fiSide [data-sel-m]').length === 3), 'Masters als Liste links (3)');
  await p.click('[data-sel-m="2"]'); await sleep(60); const mn = await p.evaluate(() => document.querySelector('[data-f="name"][data-m]').value);
  await typeIn('[data-m="2"][data-f="z_xHeight"]', '14'); const zz = (await P()).masters[2].zones; ok(zz && zz.xHeight === 14, 'Overshoot in Metrik-Zeile (' + mn + ')');
  await p.screenshot({ path: '/tmp/ffshots/fi-masters.png' });
  // Exports
  await p.click('[data-page="instances"]'); await sleep(60); const n0 = (await P()).instances.length;
  await p.click('[data-add-i-menu]'); await sleep(40); await p.click('[data-add-i-each]'); await sleep(60); ok((await P()).instances.length === n0 + 3, 'Add Instance for each Master (+3)');
  await p.click('[data-wc-pop]'); await sleep(60); await p.click('[data-wc-set="700"]'); await sleep(60); await p.click('[data-f="isBold"]'); await sleep(40); await typeIn('[data-inst][data-f="linkStyle"]', 'Regular');
  const li = (await P()).instances.slice(-1)[0]; ok(li.weightClass === 700 && li.isBold === true && li.linkStyle === 'Regular', 'Weight Class, Style Linking');
  await p.click('[data-inst][data-f="exports"]'); await sleep(40); ok((await P()).instances.slice(-1)[0].exports === false, 'Instanz abschalten (active)');
  await p.screenshot({ path: '/tmp/ffshots/fi-exports.png' });
  // Features: Liste links
  await p.click('[data-page="features"]'); await sleep(60);
  await typeIn('#feaCode', 'languagesystem DFLT dflt;\n@lc = [a n];\nfeature liga {\n  sub f i by f_i;\n} liga;\n'); await p.click('#feaUpdate'); await sleep(60);
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-fea-line] b')].map((b) => b.textContent).join(',').replace(/,aalt( auto)?/, '').startsWith('languagesystem DFLT,@lc,liga')), 'Features-Liste: Prefix, Klassen, Features ' + await p.evaluate(() => [...document.querySelectorAll('[data-fea-line] b')].map((b) => b.textContent).join(',')));
  await p.screenshot({ path: '/tmp/ffshots/fi-features.png' });
  // Other: Tasten-Schritte
  await p.click('[data-page="other"]'); await sleep(60); await typeIn('[data-k="shiftStep"]', '20'); await typeIn('[data-k="gridSubdivision"]', '4'); await p.click('[data-k="autoAlignOff"]'); await sleep(40);
  let pr = await P(); ok(pr.shiftStep === 20 && pr.gridSubdivision === 4 && pr.autoAlign === false, 'Other: Schritte, Unterteilung, Ausrichtung');
  await p.screenshot({ path: '/tmp/ffshots/fi-other.png' });
  await p.click('[data-page="notes"]'); await sleep(60); await typeIn('.fiNotes', 'Testnotiz'); ok((await P()).note === 'Testnotiz', 'Notes');
  // UPM skalieren
  await p.click('[data-page="font"]'); await sleep(60); const w0 = await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.font.masters[0]).width);
  await typeIn('[data-k="unitsPerEm"]', '2000'); await p.click('#fiScale'); await sleep(60);
  const w1 = await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.font.masters[0]).width); ok((await P()).unitsPerEm === 2000 && w1 === w0 * 2, 'Scale: UPM 2000, Breite ' + w0 + ' → ' + w1);
  await p.keyboard.press('Escape'); await sleep(80);
  // Speichern und wieder lesen
  const txt = await p.evaluate(() => window.__ff.glyphsText()); await p.evaluate((t) => window.__ff.openText(t, 'B.glyphs'), txt); await sleep(200); pr = await P();
  ok(pr.note === 'Testnotiz' && pr.shiftStep === 20 && pr.gridSubdivision === 4 && pr.autoAlign === false && pr.axes[0].hidden && pr.vendorID === 'FLYF' && pr.customParams && pr.customParams[0].name === 'panose' && /^\d{4}/.test(pr.date), 'Alles bleibt nach Speichern/Öffnen erhalten');
  ok(pr.instances.slice(-1)[0].isBold === true && pr.instances.slice(-1)[0].exports === false, 'Instanz-Felder bleiben erhalten');
  ok(/keyboardIncrementBig = 20/.test(txt) && /gridSubDivision = 4/.test(txt), 'Datei enthält keyboardIncrementBig / gridSubDivision');
  // Pfeiltaste mit Umschalt nutzt 20
  await p.evaluate(() => { window.__ff.openEdit(['A'], false); }); await sleep(150);
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0']); window.__ff.changed('sel'); }); const x0 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[0].a[0]; });
  await p.keyboard.down('Shift'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Shift'); await sleep(60);
  const x1 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[0].a[0]; }); ok(x1 - x0 === 20, 'Umschalt+→ verschiebt um 20 (Schriftinfo › Other)');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
