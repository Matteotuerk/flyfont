// Bedien-Abgleich Runde 2 (Filter-Strang): Listenansicht (Breite, Spaltenbreite, Klick in Name), Aktionsmenü unten links, Regelgruppe per Alt, Filterdatei-Import, Suchfeld oben links
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(400);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // Suchfeld oben links, Strg+F
  const sr = await p.evaluate(() => { const r = document.getElementById('fontSearch').getBoundingClientRect(); const c = document.getElementById('fontCats').getBoundingClientRect(); return [r.left < 200, r.top < c.top]; });
  chk(sr[0] && sr[1], 'Suchfeld oben links über der Seitenleiste');
  await p.keyboard.down('Control'); await p.keyboard.press('f'); await p.keyboard.up('Control'); await sleep(80);
  chk(await p.evaluate(() => document.activeElement && document.activeElement.id === 'fontSearch'), 'Strg+F setzt den Cursor ins Suchfeld');
  await p.evaluate(() => document.activeElement.blur());
  // Aktionsmenü unten links
  const ab = await p.evaluate(() => { const b = document.getElementById('cfAddBtn'); const r = b.getBoundingClientRect(); return [r.left, r.bottom, innerHeight, !!b.closest('.bottombar')]; });
  chk(ab[3] && ab[0] < 260 && ab[2] - ab[1] < 60, 'Aktionsknopf (Zahnrad) unten links im Fenster ' + ab.join(','));
  await p.click('#cfAddBtn'); await sleep(100);
  chk(await p.evaluate(() => !!document.querySelector('#cfMenu [data-cfm="smart"]') && !!document.querySelector('#cfMenu [data-cfm="import"]')), 'Menü mit Add Smart Filter … und Import Filters…');
  await p.evaluate(() => document.querySelector('#cfMenu [data-cfm="smart"]').click()); await sleep(200);
  // Regelgruppe: Alt-Klick auf das Plus einer Regel
  await p.keyboard.down('Alt'); await sleep(40);
  chk(await p.evaluate(() => document.getElementById('dialog').classList.contains('altKey')), 'Alt gedrückt: Plus wird zu •••');
  await p.click('[data-add-after="0"]'); await p.keyboard.up('Alt'); await sleep(120);
  chk(await p.evaluate(() => document.querySelectorAll('#dlgBody .cfGroup').length === 1), 'Alt-Klick fügt eine Regelgruppe ein');
  await p.click('[data-add-after="0"]'); await sleep(100);
  chk(await p.evaluate(() => document.querySelectorAll('#dlgBody .cfRule').length >= 4), 'Klick ohne Alt fügt eine Regel ein');
  await p.keyboard.press('Escape'); await sleep(100);
  // Filterdatei im Glyphs-Format
  const n = await p.evaluate(() => window.__ffFilterImport('( { name = "Ligs"; predicate = "name CONTAINS \\"a\\""; }, { name = Box; subGroup = ( { name = Pair; list = ( A, a ); } ); } )'));
  await sleep(200);
  chk(n === 2 && await p.evaluate(() => { const L = window.__ff.app.settings.customFilters; return L.some((f) => f.name === 'Ligs' && f.rules[0].f === 'custom') && L.some((f) => f.name === 'Pair' && f.folder === 'Box' && f.names.join() === 'A,a'); }), 'CustomFilter.plist: Smart Filter (predicate), Liste im Ordner');
  // Listenansicht
  await p.click('[data-fl="list"]'); await sleep(300);
  const w = await p.evaluate(() => { const l = document.getElementById('fontList').getBoundingClientRect(); const sb = document.getElementById('sidebar'); const b = document.querySelector('#fontList .flBody'); return [l.right <= (sb && !sb.hidden ? sb.getBoundingClientRect().left + 1 : innerWidth), b.scrollWidth >= b.clientWidth]; });
  chk(w[0] && w[1], 'Liste bleibt links der Palette und rollt waagrecht');
  const cell = await p.evaluate(() => { const row = document.querySelectorAll('#fontList .flRow')[2]; const ks = [...document.querySelectorAll('#fontList .flHead [data-sort]')].map((e) => e.dataset.sort); const r = row.children[ks.indexOf('name')].getBoundingClientRect(); return [r.x + 10, r.y + 10]; });
  await p.mouse.click(cell[0], cell[1]); await sleep(300);
  chk(await p.evaluate(() => document.activeElement && document.activeElement.dataset.fe === 'name'), 'ein Klick auf den Namen setzt den Cursor ins Feld');
  await p.evaluate(() => document.activeElement.blur());
  const z = await p.evaluate(() => { const r = document.querySelector('#fontList [data-rz="name"]').getBoundingClientRect(); return [r.x + 3, r.y + 5]; });
  const w0 = await p.evaluate(() => document.querySelector('#fontList .flHead [data-sort="name"]').getBoundingClientRect().width);
  await p.mouse.move(z[0], z[1]); await p.mouse.down(); await p.mouse.move(z[0] + 50, z[1], { steps: 4 }); await p.mouse.up(); await sleep(150);
  const w1 = await p.evaluate(() => document.querySelector('#fontList .flHead [data-sort="name"]').getBoundingClientRect().width);
  chk(Math.abs(w1 - w0 - 50) < 3, 'Spaltenrand ziehen ändert die Breite ' + w0 + '→' + w1);
  await p.evaluate(() => { window.__ff.app.settings.flColW = {}; window.__ff.app.settings.fontListView = false; });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
