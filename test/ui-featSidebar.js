// Seitenleiste der Schriftübersicht wie Glyphs 4: Symbole, Auf-/Zuklappen, Häkchen, Mehrfachauswahl, Rechtsklick, Filter umbenennen/ziehen/bearbeiten, Schriften ein-/ausblenden
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans.glyphs'), txt); await sleep(300);
  const F = (f, ...a) => p.evaluate(f, ...a);
  const count = () => F(() => document.getElementById('fontCount').textContent);
  const cat = (id) => '#fontCats [data-cat="' + id + '"]';

  ok(await F(() => document.querySelectorAll('#fontCats .cat .catIc').length >= 8), 'Symbole vor den Einträgen');
  ok(await F(() => !document.querySelector('[data-cat="Letter/upper"]') && !!document.querySelector('[data-tw="Letter"]')), 'Unterkategorien anfangs zu, Pfeil da');
  await p.click('[data-tw="Letter"]'); await sleep(150);
  ok(await F(() => !!document.querySelector('[data-cat="Letter/upper"]') && document.querySelector('[data-tw="Letter"]').classList.contains('open')), 'Pfeil klappt auf');
  await p.click('[data-tw="Letter"]'); await sleep(150);
  ok(await F(() => !document.querySelector('[data-cat="Letter/upper"]')), 'Pfeil klappt zu');
  ok(await F(() => !document.querySelector('[data-cat="lang:Latin/basic"]')), 'Sprache anfangs zugeklappt');

  // Strg-Klick: Vereinigung zweier Kategorien
  const CAT2 = await F(() => ['Number', 'Punctuation', 'Mark', 'Symbol', 'Separator', 'Other'].find((id) => document.querySelector('#fontCats [data-cat="' + id + '"]')));
  await p.click(cat('Letter')); await sleep(120); const nL = parseInt(await count());
  await p.click(cat(CAT2)); await sleep(120); const nN = parseInt(await count());
  await p.click(cat('Letter')); await sleep(100); await p.keyboard.down('Control'); await p.click(cat(CAT2)); await p.keyboard.up('Control'); await sleep(150);
  ok(parseInt(await count()) === nL + nN && await F(() => document.querySelectorAll('#fontCats .cat.on').length === 2), 'Strg-Klick: Letters + Numbers vereinigt (' + nL + '+' + nN + ')');
  // Kategorie + Sprache: Schnittmenge
  await p.click(cat(CAT2)); await sleep(100); await p.keyboard.down('Control'); await p.click(cat('lang:Latin')); await p.keyboard.up('Control'); await sleep(150);
  ok(parseInt(await count()) <= nN, 'Kategorie + Sprache = Schnittmenge (' + (await count()) + ')');
  await p.click(cat('all')); await sleep(100);
  ok(await F(() => document.querySelectorAll('#fontCats .cat.on').length === 1), 'normaler Klick hebt Mehrfachauswahl auf');

  // Rechtsklick auf Sprache mit fehlenden Glyphen: Liste der fehlenden
  await p.click(cat('lang:Latin'), { button: 'right' }); await sleep(200);
  ok(await F(() => !!document.getElementById('ffMissing')), 'Rechtsklick auf Sprache zeigt fehlende Glyphen');
  await p.keyboard.press('Escape'); await F(() => { const m = document.getElementById('ffMissing'); if (m) m.remove(); }); await sleep(100);
  // Häkchen bei vollständiger Gruppe
  await F(() => { window.__ff.app.settings.catOpen = { 'lang:Latin': true }; window.__ff.changed('font'); }); await sleep(150);
  ok(await F(() => [...document.querySelectorAll('#fontCats b.cnt')].every((b) => b.classList.contains('ok') ? !!b.querySelector('svg') : /\//.test(b.textContent))), 'vollständig = Häkchen, sonst vorhanden/gesamt');

  // „+“ neben Languages: Schrift ausblenden
  await p.click('[data-langplus]'); await sleep(120);
  ok(await F(() => document.querySelectorAll('#langMenu input[type=checkbox]').length > 3), 'Schriften-Liste mit Häkchen');
  await F(() => { const i = document.querySelector('#langMenu [data-lid="Latin"]'); i.checked = false; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await F(() => !document.querySelector('[data-cat="lang:Latin"]')), 'Latin ausgeblendet');
  await F(() => { const i = document.querySelector('#langMenu [data-lid="Latin"]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('langMenu').remove(); }); await sleep(150);
  ok(await F(() => !!document.querySelector('[data-cat="lang:Latin"]')), 'Latin wieder da');

  // eigene Filter: Liste mit Reihenfolge und fehlenden Namen
  await F(() => { const s = window.__ff.app.settings; s.customFilters = [{ name: 'Liste', type: 'list', names: ['c', 'a', 'b', 'zzmissing'] }, { name: 'Smart', type: 'smart', mode: 'all', rules: [{ f: 'name', op: 'begins with', v: 'a' }] }, { name: 'Dritter', type: 'smart', mode: 'all', rules: [{ f: 'name', op: 'contains', v: 'e' }] }]; window.__ffInstallFilters(); }); await sleep(150);
  await p.click(cat('cf:0')); await sleep(150);
  ok(await F(() => { return window.__ffVisible().join(' ') === 'c a b zzmissing'; }), 'Listen-Filter zeigt Reihenfolge der Liste mit fehlender Glyphe');
  { const t0 = await F(() => document.querySelector('[data-cat="cf:0"]').textContent); const have = await F(() => ['c', 'a', 'b'].filter((n) => window.__ff.app.font.glyph(n)).length); ok(t0.includes(have + '/4'), 'Listen-Filter: Zähler vorhanden/gesamt (' + t0 + ')'); }
  // Umschalt-Klick: Bereich von Filtern = Schnittmenge
  await p.keyboard.down('Shift'); await p.click(cat('cf:2')); await p.keyboard.up('Shift'); await sleep(150);
  ok(await F(() => document.querySelectorAll('#fontCats .cat.on').length === 3), 'Umschalt-Klick wählt den Bereich der Filter');
  // F2 benennt um
  await p.click(cat('cf:1')); await sleep(120); await p.keyboard.press('F2'); await sleep(100);
  ok(await F(() => !!document.querySelector('#fontCats .catRename')), 'F2 öffnet Umbenennen');
  await F(() => { document.querySelector('#fontCats .catRename').value = 'Mit A'; }); await p.keyboard.press('Enter'); await sleep(150);
  ok(await F(() => window.__ff.app.settings.customFilters[1].name === 'Mit A'), 'Filter umbenannt');
  // Doppelklick auf Namen: umbenennen; auf Symbol: Editor
  await p.click(cat('cf:2') + ' .catL', { count: 2 }); await sleep(150);
  ok(await F(() => !!document.querySelector('#fontCats .catRename')), 'Doppelklick auf Namen benennt um');
  await p.keyboard.press('Escape'); await sleep(100);
  await p.click(cat('cf:2') + ' .catIc', { count: 2 }); await sleep(200);
  ok(await F(() => document.querySelector('#dlgTitle') && document.querySelector('#dlgTitle').textContent === 'Edit Filter' && !document.getElementById('dialog').hidden), 'Doppelklick auf Symbol öffnet Editor');
  await F(() => { [...document.querySelectorAll('#dialog button')].find((x) => x.textContent === 'Cancel').click(); }); await sleep(100);
  // Ziehen: Reihenfolge
  await F(() => { const a = document.querySelector('[data-cat="cf:2"]'), z = document.querySelector('[data-cat="cf:0"]'); const dt = new DataTransfer(); a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); z.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); z.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }); await sleep(150);
  ok(await F(() => window.__ff.app.settings.customFilters.map((f) => f.name).join(',') === 'Dritter,Liste,Mit A'), 'Filter per Ziehen nach oben');
  // eingebauten Filter bearbeiten: Kopie ersetzt ihn
  await p.click('#cfAddBtn'); await sleep(100); ok(await F(() => !!document.querySelector('#cfMenu [data-cfm="edit"]')), 'Menü: Edit Filter…'); await F(() => document.getElementById('cfMenu').remove());
  await p.click(cat('exporting') + ' .catIc', { count: 2 }); await sleep(200);
  ok(await F(() => document.querySelector('#dlgTitle').textContent === 'New Filter' && document.getElementById('cfName').value === 'Exporting Glyphs'), 'eingebauter Filter öffnet im Editor');
  await F(() => { [...document.querySelectorAll('#dialog button')].find((x) => x.textContent === 'Add Filter').click(); }); await sleep(200);
  ok(await F(() => !document.querySelector('[data-cat="exporting"]') && window.__ff.app.settings.customFilters.some((f) => f.name === 'Exporting Glyphs')), 'bearbeitete Kopie ersetzt den eingebauten Filter');

  // C11: Unterkategorie mit fehlenden Glyphen zeigt grauen Badge vorhanden/gesamt
  const c11 = await p.evaluate(() => { const a = window.__ff.app; a.settings.catOpen = { ...(a.settings.catOpen || {}), Letter: true }; window.__ff.addGlyphsFrom('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'.split('').map((c) => window.__ff.app.font.glyphForChar(c)).join(' ')); a.font.removeGlyph('B'); a.settings.category = 'all'; a.settings.catMulti = []; window.__ff.changed('font'); return true; }); await sleep(300);
  const bd = await p.evaluate(() => { const b = document.querySelector('[data-cat="Letter/upper"] .cnt.miss'); return b ? b.textContent : ''; });
  ok(/^\d+\/\d+$/.test(bd) && +bd.split('/')[1] - +bd.split('/')[0] >= 1, 'Uppercase zeigt Badge vorhanden/gesamt: ' + bd);
  await p.click('[data-cat="Letter/upper"]', { button: 'right' }); await sleep(150);
  ok(await p.evaluate(() => { const d = document.getElementById('ffMissing'); return !!d && [...d.querySelectorAll('input')].some((x) => x.value === 'B'); }), 'Rechtsklick listet B als fehlend');
  await p.keyboard.press('Escape'); await sleep(80);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
