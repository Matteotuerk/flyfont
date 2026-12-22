// Bedien-Abgleich Runde 2 (Filter-Strang): Übersicht-Seitenleiste – All über Categories, Kategorienamen/-reihenfolge, Unterkategorien,
// Badges/Häkchen, Rechtsklick auf Unterkategorie-Badge, Sprachen filtern nur, weitere Schriften in der Häkchenliste
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(400);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const side = await p.evaluate(() => [...document.querySelectorAll('#fontCats > *')].slice(0, 10).map((e) => (e.classList.contains('catHead') ? '#' + e.textContent : (e.querySelector('.catL, span') || e).textContent)).join(','));
  chk(/^All,#Categories,Letter,Figures,Separator,Punctuation,Symbol,Mark,Other/.test(side), 'All über „Categories“, Namen und Reihenfolge wie Glyphs: ' + side);
  await p.evaluate(() => { const a = window.__ff.app; for (const n of ['period', 'comma', 'hyphen', 'parenleft']) if (!a.font.glyph(n)) a.font.addGlyph(n); a.settings.catOpen = { Punctuation: true, Letter: true }; window.__ffInstallFilters && window.__ffInstallFilters(); window.__ff.changed('view'); }); await sleep(250);
  const subs = await p.evaluate(() => [...document.querySelectorAll('#fontCats [data-cat^="Punctuation/"]')].map((e) => e.dataset.cat));
  chk(subs.length > 0, 'Punctuation hat Unterkategorien mit Pfeil: ' + subs.join(','));
  const vis = await p.evaluate(async (id) => { document.querySelector('#fontCats [data-cat="' + id + '"]').click(); await new Promise((r) => setTimeout(r, 150)); return window.__ffFV.visibleNames(); }, subs[0]);
  chk(vis.length > 0, 'Unterkategorie filtert (' + vis.length + ' Glyphen)');
  const lb = await p.evaluate(() => { const b = document.querySelector('#fontCats [data-cat="Letter"] .cnt'); return b ? b.className + '|' + b.textContent : 'kein Badge'; });
  chk(/miss/.test(lb) && /\d+\/\d+/.test(lb), 'Letter selbst mit Badge vorhanden/gesamt wie die Unterkategorien: ' + lb);
  await p.click('#fontCats [data-cat="Letter/lower"]', { button: 'right' }); await sleep(200);
  chk(await p.evaluate(() => !!document.querySelector('#ffMissing')), 'Rechtsklick auf Lowercase (Badge) öffnet die Liste der fehlenden Glyphen');
  await p.keyboard.press('Escape'); await p.evaluate(() => document.getElementById('ffMissing')?.remove()); await sleep(80);
  await p.click('#fontCats [data-cat="Letter/lower"] .cnt'); await sleep(200);
  chk(await p.evaluate(() => !document.querySelector('#ffMissing') && window.__ff.app.settings.category === 'Letter/lower'), 'Linksklick auf den Badge wählt nur (kein eigener Klickbereich)');
  await p.evaluate(() => { document.querySelector('#fontCats [data-cat="lang:Latin"]').click(); }); await sleep(250);
  chk(await p.evaluate(() => { const n = window.__ffFV.visibleNames(); return n.length > 0 && n.every((x) => window.__ff.app.font.glyph(x)); }), 'Sprache Latin zeigt nur vorhandene Glyphen');
  const ex = await p.evaluate(() => (document.querySelector('#fontCats [data-cat="exporting"] b') || {}).textContent); chk(/^\d+$/.test(ex || ''), 'Exporting Glyphs zeigt eine Zahl: ' + ex);
  await p.click('[data-langplus]'); await sleep(150);
  const langs = await p.evaluate(() => [...document.querySelectorAll('#langMenu [data-lid]')].map((e) => e.dataset.lid).join(','));
  chk(/Thai/.test(langs) && /Chinese/.test(langs) && /Japanese/.test(langs) && /Korean/.test(langs), 'Häkchenliste kennt Thai, Chinesisch, Japanisch, Koreanisch: ' + langs);
  await p.evaluate(() => document.querySelector('#langMenu [data-lid="Korean"]').click()); await sleep(250);
  await p.evaluate(() => document.getElementById('langMenu')?.remove());
  chk(await p.evaluate(() => !!document.querySelector('#fontCats [data-cat="lang:Korean"]')), 'Korean erscheint nach dem Häkchen in der Seitenleiste');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
