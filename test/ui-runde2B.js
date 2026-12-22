// Bedien-Abgleich Runde 2 (Bauteile): K044, Übersicht-Palette folgt der Auswahl, Layers in der Übersicht, Ebene umbenennen, K176, K117, K251, Export-Dialog
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  // Übersicht: Klick auf eine Kachel → Palette zeigt sofort die Ebenen
  await p.evaluate(() => { window.__ff.runCmd('fontTab'); window.__ff.app.settings.sidebar = true; window.__ff.app.fontSel = new Set(); window.__ff.changed('view'); }); await sleep(300);
  const pt = await p.evaluate(() => { const cv = document.getElementById('fontCanvas'); const r = cv.getBoundingClientRect(); for (let y = r.top + 20; y < r.bottom; y += 10) for (let x = r.left + 10; x < r.right; x += 10) { const g = window.__ffOvImg.glyphAt({ clientX: x, clientY: y }); if (g && g.name === 'A') return [x, y]; } return null; });
  ok(!!pt, 'Kachel A gefunden');
  await p.mouse.click(pt[0], pt[1]); await sleep(250);
  ok(await p.evaluate(() => document.querySelectorAll('#sidebar [data-flkey]').length >= 3), 'T14: Layers-Palette zeigt nach dem Klick sofort die Ebenen von A');
  ok(await p.evaluate(() => !/Select glyphs in the grid/.test(document.getElementById('sidebar').textContent)), 'T11/P-L03: Kopf der Transformations folgt der Auswahl');
  ok(await p.evaluate(() => ['add', 'del', 'filter', 'menu'].every((k) => document.querySelector('#sidebar [data-flact="' + k + '"]'))), 'P-L02: Layers in der Übersicht mit +, −, Filter und ⋯');
  const n0 = await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('A').layers).length);
  await p.click('#sidebar [data-flact="add"]'); await sleep(200);
  ok(await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('A').layers).length) === n0 + 1, '+ legt eine Sicherungs-Ebene an');
  const sub = await p.evaluate(() => { const r = [...document.querySelectorAll('#sidebar .lySub[data-flkey]')].pop(); return r ? r.dataset.flkey : null; });
  await p.click('#sidebar .lySub[data-flkey="' + sub + '"]'); await sleep(150);
  ok(await p.evaluate(() => !document.querySelector('#sidebar [data-flact="del"]').disabled), '− wird nach Wahl einer Unter-Ebene aktiv');
  await p.click('#sidebar [data-flact="del"]'); await sleep(200);
  ok(await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('A').layers).length) === n0, '− löscht sie wieder');
  await p.click('#sidebar [data-flact="filter"]'); await sleep(120);
  ok(await p.evaluate(() => !document.getElementById('ctxMenu').hidden && /Hide Backup Layers/.test(document.getElementById('ctxMenu').textContent)), 'Filter-Menü in der Übersicht');
  await p.keyboard.press('Escape'); await p.mouse.click(5, 5); await sleep(100);
  // Edit: Ebene umbenennen, Enter schließt das Feld
  await p.evaluate(() => { window.__ff.openEdit('A'); window.__ff.setTool('select'); }); await sleep(250);
  await p.evaluate(() => window.__ff.runCmd('addLayer') || document.querySelector('#sidebar [data-lyact="add"]').click()); await sleep(200);
  const bk = await p.evaluate(() => { const g = window.__ff.app.font.glyph('A'); return Object.keys(g.layers).find((k) => g.layers[k].meta && g.layers[k].meta.kind === 'backup'); });
  await p.evaluate((k) => document.querySelector('#sidebar [data-lkey="' + k + '"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })), bk); await sleep(150);
  ok(await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('lyNameEd')), 'Doppelklick öffnet das Namensfeld in der Zeile');
  await p.keyboard.type('Test'); await p.keyboard.press('Enter'); await sleep(200);
  ok(await p.evaluate((k) => window.__ff.app.font.glyph('A').layers[k].meta.name === 'Test' && !document.querySelector('.lyNameEd') && !(document.activeElement && document.activeElement.tagName === 'INPUT'), bk), 'P-D14: Enter speichert und schließt das Feld, Fokus ist frei');
  await p.keyboard.press('t'); await sleep(80); ok(await p.evaluate(() => window.__ff.app.tool === 'text'), 'Werkzeugtaste wirkt danach sofort');
  await p.evaluate(() => { window.__ff.openEdit('A'); window.__ff.setTool('select'); }); await sleep(150);
  // K176: Fokus in einem Feld, dann Anker anklicken, Return benennt um
  await p.evaluate(() => { const z = document.getElementById('zoomLabel'); if (z) z.focus(); }); 
  const ap = await p.evaluate(() => { const L = window.__ff.app.font.layer('A', window.__ff.app.master); const a = L.anchors.find((x) => x.name === 'top'); return window.__ff.screenOf([a.x, a.y]); });
  await p.mouse.click(ap[0], ap[1]); await sleep(150); await p.keyboard.press('Enter'); await sleep(150);
  ok(await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('anchorEd')), 'K176: nach Klick aus einem Eingabefeld öffnet Return das Anker-Namensfeld');
  await p.keyboard.press('Escape'); await sleep(80);
  // K117: Umschalt+B bei aktivem Bleistift
  await p.keyboard.press('b'); await sleep(80); await p.keyboard.down('Shift'); await p.keyboard.press('B'); await p.keyboard.up('Shift'); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.tool === 'pencil' && window.__ff.app.settings.pencilKind === 'pixel'), 'K117: Umschalt+B macht aus dem Bleistift das Pixel-Werkzeug');
  await p.keyboard.down('Shift'); await p.keyboard.press('B'); await p.keyboard.up('Shift'); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.settings.pencilKind !== 'pixel'), 'Umschalt+B schaltet zurück');
  await p.keyboard.press('v'); await sleep(80);
  // K044: Strg+Alt+Umschalt+C = Add Component in allen Mastern
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.down('Shift'); await p.keyboard.press('KeyC'); await p.keyboard.up('Shift'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(250);
  ok(await p.evaluate(() => !document.getElementById('dialog').hidden && /Add Component/.test(document.getElementById('dlgTitle').textContent)), 'K044: Strg+Alt+Umschalt+C öffnet Add Component (alle Master)');
  await p.keyboard.press('Escape'); await sleep(100);
  // K251/K041: Alt-Einträge im Glyph-Menü
  await p.click('[data-menu="Glyph"]'); await sleep(120); await p.keyboard.down('Alt'); await sleep(120);
  const alts = await p.evaluate(() => [...document.querySelectorAll('#menuPop .mi.altOn .lb')].map((x) => x.textContent));
  await p.keyboard.up('Alt'); await p.keyboard.press('Escape');
  ok(['Update Metrics for all Masters', 'Add Component in all Masters', 'Create Composite in all Masters', 'Decompose Components in all Masters'].every((x) => alts.includes(x)), 'K251/K041: Alt zeigt die Alle-Master-Einträge (' + alts.join(', ') + ')');
  // Export-Dialog
  await p.evaluate(() => { window.__ff.runCmd('export'); }); await sleep(250);
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-ex-tab]')].map((b) => b.textContent).join(',')) === 'OTF,Variable Fonts,UFO,Metrics', 'EX03: Reiter OTF, Variable Fonts, UFO, Metrics');
  ok(await p.evaluate(() => ['#exPlain', '#exWoff', '#exWoff2'].every((s) => document.querySelector('[data-pane="otf"] ' + s))), 'EX05: Formate .otf/WOFF/WOFF2 im OTF-Reiter');
  await p.click('[name="exFl"][value="ttf"]'); await sleep(60);
  ok(await p.evaluate(() => document.querySelector('[data-pane="otf"] .exPlainLbl').textContent === '.ttf'), 'Format-Häkchen heißt bei TrueType „.ttf“');
  await p.click('[data-ex-tab="var"]'); await sleep(60);
  ok(await p.evaluate(() => ['#vfPlain', '#vfWoff', '#vfWoff2'].every((s) => document.querySelector('[data-pane="var"] ' + s)) && !document.querySelector('.exDest').hidden), 'EX11: Variable Fonts mit Formaten und Ziel');
  await p.click('[data-ex-tab="ufo"]'); await sleep(60);
  const rows = await p.$$('.exMRow'); await rows[0].click(); await sleep(50);
  ok(await p.evaluate(() => document.querySelectorAll('.exMRow.on').length) === 1, 'EX12: Klick wählt einen Master');
  await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await sleep(60);
  ok(await p.evaluate(() => document.querySelectorAll('.exMRow.on').length === document.querySelectorAll('.exMRow').length), 'EX12/K221: Strg+A wählt alle Master');
  await rows[1].click(); await p.keyboard.down('Shift'); await rows[2].click(); await p.keyboard.up('Shift'); await sleep(60);
  ok(await p.evaluate(() => document.querySelectorAll('.exMRow.on').length) === 2, 'Umschalt-Klick wählt einen Bereich');
  await p.click('[data-ex-tab="metrics"]'); await sleep(60); await p.click('#dlgBtns .primary'); await sleep(200);
  ok(await p.evaluate(() => document.getElementById('dlgTitle').textContent === 'Export Metrics' && !!document.querySelector('[name="exMetFmt"][value="afm"]')), 'Metrics: Format erst nach Next…');
  await p.keyboard.press('Escape');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
