// Bedien-Abgleich Glyphs 4 (Features-Strang): +/− unten, Rückfragen, Tags, Alt-Farbe, Doppelklick Mehrfachauswahl, Listenansicht, eigener Filter, Font-Info-Kürzel, Features-Menü tippen, Kürzel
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
  const dlg = () => F(() => (document.getElementById('dialog').hidden ? null : document.getElementById('dlgTitle').textContent));
  const btn = (label) => F((l) => { const x = [...document.querySelectorAll('#dlgBtns button')].find((y) => y.textContent === l); if (x) x.click(); return !!x; }, label);
  const n0 = await F(() => window.__ff.app.font.glyphs.length);
  /* + legt sofort newGlyph an */
  await p.click('#fontView .bottombar [data-cmd="newGlyph"]'); await sleep(200);
  ok(await F(() => !!window.__ff.app.font.glyph('newGlyph')) && !(await dlg()), '„+“ legt sofort „newGlyph“ an');
  await p.click('#fontView .bottombar [data-cmd="newGlyph"]'); await sleep(200);
  ok(await F(() => !!window.__ff.app.font.glyph('newGlyph.001')), 'zweites „+“ → newGlyph.001');
  /* − fragt nach */
  await F(() => { const A = window.__ff.app; A.fontSel = new Set(['newGlyph']); window.__ff.changed('sel'); }); await p.click('.bottombar [data-cmd="deleteGlyphs"]'); await sleep(200);
  ok(/Remove/.test(await dlg() || ''), '„−“ fragt nach: ' + await dlg());
  await btn('Cancel'); await sleep(150); ok(await F(() => !!window.__ff.app.font.glyph('newGlyph')), 'Cancel behält die Glyphe');
  /* Metrikschlüssel zeigt auf gelöschte Glyphe → zweite Rückfrage löst den Schlüssel */
  await F(() => { const f = window.__ff.app.font; f.glyph('newGlyph.001').keys = { lsb: '=newGlyph' }; window.__ff.app.fontSel = new Set(['newGlyph']); window.__ff.changed('sel'); window.__ff.runCmd('deleteGlyphs'); }); await sleep(200);
  ok(/newGlyph\.001/.test(await F(() => document.getElementById('dlgBody').textContent)), 'Rückfrage nennt die Glyphe mit Metrikschlüssel');
  ok(/Linked metrics keys/.test(await dlg() || ''), 'Rückfrage: Linked metrics keys');
  await btn('Resolve Keys'); await sleep(200);
  ok(await F(() => !window.__ff.app.font.glyph('newGlyph') && !window.__ff.app.font.glyph('newGlyph.001').keys.lsb), 'Glyphe weg, Schlüssel gelöst');
  /* Tags: nur Komma trennt */
  await F(() => { window.__ff.app.fontSel = new Set(['A']); window.__ff.changed('sel'); }); await sleep(150);
  const tg = await F(() => { const t = document.querySelector('#fontInfo [data-gi="tags"]'); if (!t) return null; t.value = 'foo bar, baz'; t.dispatchEvent(new Event('change', { bubbles: true })); return true; }); await sleep(150);
  ok(tg && JSON.stringify(await F(() => window.__ff.app.font.glyph('A').extra.tags)) === JSON.stringify(['baz', 'foo bar']), 'Tags: „foo bar, baz“ → foo bar | baz');
  /* Alt-Klick auf Farbe = Ebenenfarbe */
  await p.keyboard.down('Alt'); await p.click('#fontInfo [data-gi-color="rot"]'); await p.keyboard.up('Alt'); await sleep(150);
  const lc = await F(() => { const A = window.__ff.app; const g = A.font.glyph('A'); return { layer: A.font.layer('A', A.master).color, glyph: g.extra && g.extra.color }; });
  ok(lc.layer === 0 && !lc.glyph, 'Alt-Klick setzt die Ebenen-Farbe: ' + JSON.stringify(lc));
  /* Doppelklick in Mehrfachauswahl öffnet alle */
  const cv = await p.$('#fontCanvas'); const bb = await cv.boundingBox();
  await F(() => { window.__ff.app.fontSel = new Set(['A', 'Adieresis', 'I']); window.__ff.changed('sel'); });
  await p.mouse.click(bb.x + 40, bb.y + 60, { count: 2 }); await sleep(400);
  const op = await F(() => { const A = window.__ff.app; const t = A.tabs[A.tab]; return t && t.type === 'edit' ? t.text.length : 0; });
  ok(op >= 3, 'Doppelklick öffnet die ganze Auswahl (' + op + ' Glyphen)');
  await F(() => window.__ff.runCmd('closeTab')); await sleep(300);
  /* Features-Menü: tippen wählt, geht nicht in den Text */
  /* Paste Special Strg+Alt+V in der Übersicht */
  await F(() => { window.__ff.app.fontSel = new Set(['A']); window.__ff.changed('sel'); document.activeElement && document.activeElement.blur(); });
  await F(() => { document.addEventListener('keydown', (e) => { window.__k = (window.__k || '') + e.key + ':' + (document.activeElement && (document.activeElement.id || document.activeElement.tagName)) + ' '; }, true); window.__ffPS = 0; const c = window.__ff.commands.find((x) => x.id === 'pasteSpecial'); const r = c.run; c.run = () => { window.__ffPS++; }; window.__psRestore = () => { c.run = r; }; });
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('v'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(250);
  ok(await F(() => window.__ffPS === 1 && window.__ff.app.font.glyph('A') && true), 'Strg+Alt+V in der Übersicht = Paste Special ' + await F(() => window.__k + ' tab=' + window.__ff.app.tabs[window.__ff.app.tab].type + ' ' + window.__ff.commands.filter((c) => c.keys.split(',').includes('Ctrl+Alt+V')).map((c) => c.id + (c.enabled ? c.enabled() : '')).join()));
  await F(() => window.__psRestore());
  ok(await F(() => window.__ff.commands.find((c) => c.id === 'reloadScripts').keys === 'Ctrl+Alt+Shift+Y' && window.__ff.commands.find((c) => c.id === 'scriptsFolder').keys === 'Ctrl+Shift+Y'), 'Reload Scripts = Strg+Alt+Umschalt+Y, Ordner = Strg+Umschalt+Y');
  /* Font Info: Kürzel gehen nicht durch das Blatt */
  const nB = await F(() => window.__ff.app.font.glyphs.length);
  await F(() => { window.__ff.app.fontSel = new Set(['A']); window.__ff.changed('sel'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await F(() => { const t = [...document.querySelectorAll('#fiSheet [data-page]')].find((x) => x.dataset.page === 'instances'); if (t) t.click(); }); await sleep(200);
  await F(() => document.activeElement && document.activeElement.blur());
  const nI = await F(() => window.__ff.app.font.project.instances.length);
  await p.keyboard.down('Control'); await p.keyboard.press('Delete'); await p.keyboard.up('Control'); await sleep(250);
  ok(await F(() => window.__ff.app.font.glyphs.length) === nB, 'Strg+Entf in Font Info löscht keine Glyphe');
  ok(await F(() => window.__ff.app.font.project.instances.length) === nI - 1, 'Strg+Entf löscht den gewählten Export');
  await F(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.down('Control'); await p.keyboard.press('c'); await p.keyboard.press('v'); await p.keyboard.up('Control'); await sleep(250);
  ok(await F(() => window.__ff.app.font.project.instances.length) === nI, 'Strg+C/V kopiert einen Export');
  await p.keyboard.down('Control'); await p.keyboard.down('Shift'); await p.keyboard.press('g'); await p.keyboard.up('Shift'); await p.keyboard.up('Control'); await sleep(200);
  ok(!(await dlg()), 'Strg+Umschalt+G öffnet nichts über dem Blatt');
  let saved = 0; await F(() => { const c = window.__ff.commands.find((x) => x.id === 'save'); window.__saveRuns = 0; const r = c.run; c.run = () => { window.__saveRuns++; }; window.__restoreSave = () => { c.run = r; }; });
  await p.keyboard.down('Control'); await p.keyboard.press('s'); await p.keyboard.up('Control'); await sleep(200);
  saved = await F(() => window.__saveRuns); ok(saved === 1 && await F(() => !document.getElementById('fiSheet').hidden), 'Strg+S speichert, Blatt bleibt offen');
  await F(() => { const t = [...document.querySelectorAll('#fiSheet [data-page]')].find((x) => x.dataset.page === 'masters'); if (t) t.click(); }); await sleep(150);
  await F(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press('Escape'); await sleep(200);
  ok(await F(() => document.getElementById('fiSheet').hidden), 'Esc schließt auch nach Reiterwechsel');
  await F(() => window.__ff.runCmd('fontInfo')); await sleep(200); await p.keyboard.down('Control'); await p.keyboard.press('w'); await p.keyboard.up('Control'); await sleep(200);
  ok(await F(() => document.getElementById('fiSheet').hidden) && !(await dlg()), 'Strg+W schließt nur das Blatt');
  /* eigener Listen-Filter: Rechtsklick zeigt fehlende Glyphen */
  await F(() => { const A = window.__ff.app; A.settings.customFilters = [{ name: 'Probe', type: 'list', names: ['A', 'B', 'C'] }]; });
  await F(() => window.__ffInstallFilters && window.__ffInstallFilters()); await sleep(200);
  const hasCf = await F(() => !!document.querySelector('#fontCats [data-cat="cf:0"]'));
  if (hasCf) { const el = await p.$('#fontCats [data-cat="cf:0"]'); await el.click({ button: 'right' }); await sleep(250);
    ok(await F(() => { const d = document.getElementById('ffMissing'); return !!d && /Missing Glyphs/.test(d.textContent) && d.querySelectorAll('input').length === 2; }), 'Rechtsklick auf Listen-Filter: 2 fehlende Glyphen (B, C)'); await p.keyboard.press('Escape'); await F(() => { const d = document.getElementById('ffMissing'); if (d) d.remove(); }); }
  else ok(false, 'Filter in der Seitenleiste');
  /* Listenansicht: Info folgt sofort, Pfeil runter = nächste Zeile */
  await p.click('[data-fl="list"]'); await sleep(300);
  const lv = await F(() => !!document.getElementById('fontList') && !document.getElementById('fontList').hidden);
  if (lv) { const rows = await p.$$('#fontList [data-row]'); await rows[2].click(); await sleep(150);
    const r1 = await F(() => ({ sel: [...window.__ff.app.fontSel][0], info: (document.querySelector('[data-gi="name"]') || {}).value }));
    ok(r1.sel === r1.info, 'Listenansicht: Glyph-Info zeigt sofort die angeklickte Zeile ' + JSON.stringify(r1));
    const order = await F(() => [...document.querySelectorAll('#fontList [data-row]')].map((r) => r.dataset.row));
    await F(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press('ArrowDown'); await sleep(150);
    const r2 = await F(() => [...window.__ff.app.fontSel][0]); ok(r2 === order[order.indexOf(r1.sel) + 1], 'Pfeil runter: nächste Zeile (' + r1.sel + ' → ' + r2 + ')');
    await p.click('[data-fl="grid"]').catch(() => {}); await sleep(200); }
  else ok(false, 'Listenansicht nicht geöffnet');
  /* Features-Menü: Tippen wählt einen Eintrag und schreibt nicht in den Text */
  await F(() => { window.__ff.app.font.project.features = 'feature smcp {\nsub a by n;\n} smcp;\nfeature liga {\nsub n n by m;\n} liga;\n'; window.__ff.changed('font'); window.__ff.openEdit(['a', 'n']); window.__ff.setTool('text'); }); await sleep(400);
  const fb = await p.$('#btnFeatures'); if (fb) { await fb.click(); await sleep(200);
    const before = await F(() => JSON.stringify(window.__ff.app.tabs[window.__ff.app.tab].text));
    await p.keyboard.type('li'); await sleep(100);
    const st = await F(() => { const k = document.querySelector('#feaPop label.kbd'); return { mark: k && k.textContent, text: JSON.stringify(window.__ff.app.tabs[window.__ff.app.tab].text) }; });
    ok(!!st.mark && /liga/.test(st.mark) && st.text === before, 'Tippen im Features-Menü markiert „' + (st.mark || '') + '“, Text bleibt');
    await p.keyboard.press('Enter'); await sleep(150); ok(await F(() => (window.__ff.app.tabs[window.__ff.app.tab].fea || []).includes('liga')), 'Enter schaltet liga ein'); await p.keyboard.press('Escape'); }
  else ok(false, 'Features-Knopf fehlt');

  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
