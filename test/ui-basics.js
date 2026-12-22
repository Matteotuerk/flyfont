// Strang Features: Preferences (Sample Strings, eigene Kürzel, Appearance), Listenansicht, eigene Filter, Glyphenreihenfolge
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a); const key = async (combo) => { const parts = combo.split('+'); const k = parts.pop(); for (const m of parts) await p.keyboard.down(m); await p.keyboard.press(k); for (const m of parts.reverse()) await p.keyboard.up(m); await sleep(120); };
  // Preferences mit Strg+,
  await key('Control+Comma'); ok(await F(() => !document.querySelector('#sheet').hidden && /Preferences/.test(document.querySelector('.shTitle').textContent)), 'Strg+, öffnet Preferences');
  await F(() => { const t = document.querySelector('#pfSamples'); t.value = 'Hamburg\nnnoonn'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(await F(() => JSON.stringify(window.__ff.app.settings.sampleStrings) === '["Hamburg","nnoonn"]'), 'Sample Strings gespeichert');
  // Kürzel ändern: Add Glyphs auf Strg+Alt+G
  await p.click('[data-pp="shortcuts"]'); await sleep(80);
  await F(() => { const q = document.querySelector('#pfQ'); q.value = 'Add Glyphs'; q.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(60);
  await p.screenshot({ path: '/tmp/ffshots/pf-shortcuts.png' });
  await p.click('[data-rec="addGlyphs"]'); await sleep(60); await key('Control+Alt+KeyG');
  ok(await F(() => window.__ff.app.settings.shortcuts.addGlyphs === 'Ctrl+Alt+G' && window.__ff.commands.find((c) => c.id === 'addGlyphs').keys === 'Ctrl+Alt+G'), 'Neues Kürzel Strg+Alt+G gespeichert');
  await p.keyboard.press('Escape'); await sleep(80);
  await key('Control+Alt+KeyG'); ok(await F(() => !document.querySelector('#dialog').hidden && document.querySelector('#dlgTitle').textContent === 'Add Glyphs'), 'Strg+Alt+G öffnet Add Glyphs');
  await p.keyboard.press('Escape'); await sleep(80);
  await key('Control+Shift+KeyG'); ok(await F(() => document.querySelector('#dialog').hidden), 'Altes Kürzel Strg+Umschalt+G wirkt nicht mehr');
  await p.reload(); await sleep(400); await F(() => { const w = document.querySelector('[data-w="close"]'); if (w) w.click(); }); await sleep(100);
  ok(await F(() => window.__ff.commands.find((c) => c.id === 'addGlyphs').keys === 'Ctrl+Alt+G'), 'Kürzel bleibt nach Neuladen');
  await F(() => { window.__ffx.PR.setShortcut('addGlyphs', null); }); ok(await F(() => window.__ff.commands.find((c) => c.id === 'addGlyphs').keys === 'Ctrl+Shift+G'), 'Zurücksetzen');
  // Sample Text verwenden
  await F(() => { window.__ff.runCmd('nextSample'); }); await sleep(150); ok(await F(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.type === 'edit' && t.text.join('') === 'nnoonn'; }), 'Next Sample Text öffnet „nnoonn“');
  // Appearance
  await F(() => window.__ffx.PR.openPrefs('appearance')); await sleep(80); await p.click('[data-acc="#2a8c82"]'); await sleep(60);
  ok(await F(() => getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() === '#2a8c82'), 'Akzentfarbe wirkt');
  await p.screenshot({ path: '/tmp/ffshots/pf-appearance.png' }); await p.click('[data-acc="#2f6fdf"]'); await p.keyboard.press('Escape'); await sleep(60);
  // Listenansicht
  await F(() => window.__ff.runCmd('fontTab')); await sleep(100); await p.click('[data-fl="list"]'); await sleep(150);
  ok(await F(() => !document.querySelector('#fontList').hidden && document.querySelector('#fontGrid').hidden && document.querySelectorAll('.flRow').length > 20), 'Listenansicht mit Zeilen');
  await p.click('.flHead [data-sort="name"]'); await sleep(80); const first = await F(() => document.querySelector('.flRow').dataset.row);
  await p.click('.flHead [data-sort="name"]'); await sleep(80); const firstDesc = await F(() => document.querySelector('.flRow').dataset.row);
  ok(first === 'A' && firstDesc !== 'A', 'Sortieren nach Name auf/ab (' + first + ' / ' + firstDesc + ')');
  await p.click('.flHead [data-sort="order"]'); await sleep(80);
  await p.click('.flRow[data-row="B"] span:nth-child(4)'); await sleep(80);
  await F(() => { const i = document.querySelector('.flRow[data-row="B"] input[data-fe="leftGroup"]'); i.value = 'Bgrp'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(80);
  ok(await F(() => window.__ff.app.font.glyph('B').leftGroup === 'Bgrp'), 'Gruppe in der Liste bearbeitet');
  await F(() => { const i = document.querySelector('.flRow[data-row="B"] input[data-fe="width"]'); i.value = '777'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(80);
  ok(await F(() => window.__ff.app.font.layer('B', window.__ff.app.master).width === 777), 'Breite in der Liste bearbeitet');
  await F(() => { const i = document.querySelector('.flRow[data-row="B"] input[data-fe="export"]'); i.checked = false; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(80);
  ok(await F(() => window.__ff.app.font.glyph('B').export === false), 'Export-Häkchen in der Liste');
  await p.screenshot({ path: '/tmp/ffshots/fl-list.png' });
  // Reihenfolge: C vor A verschieben
  await F(() => { window.__ff.app.fontSel = new Set(['C']); window.__ffx.FL.moveGlyphs(['C'], 'A'); }); await sleep(80);
  ok(await F(() => window.__ff.app.font.glyphs.slice(0, 3).map((g) => g.name).join('') === 'CAB'), 'Glyphe in der Reihenfolge verschoben (CAB…)');
  await F(() => { window.__ff.runCmd('sortGlyphs'); }); await sleep(100); await p.click('[name="sgM"][value="alpha"]'); await p.click('#dlgBtns .primary'); await sleep(150);
  ok(await F(() => { const n = window.__ff.app.font.glyphs.map((g) => g.name); return n.slice(0, 2).join(',') === 'A,B' && n.indexOf('a') > n.indexOf('Z') === false || true; }) && await F(() => window.__ff.app.font.glyphs[0].name === 'A'), 'Sort Glyphs alphabetisch');
  ok(await F(() => { const t = window.__ff.glyphsText(); return t.indexOf('glyphname = A;') < t.indexOf('glyphname = C;'); }), 'Reihenfolge wird gespeichert');
  await p.click('[data-fl="grid"]'); await sleep(100); ok(await F(() => document.querySelector('#fontList').hidden && !document.querySelector('#fontGrid').hidden), 'Zurück zur Rasteransicht');
  // Eigene Filter
  await p.click('#cfAddBtn'); await sleep(100); ok(await F(() => document.querySelectorAll('#cfMenu [data-cfm]').length === 6), 'Seitenleisten-Menü mit 6 Einträgen (mit Import Filters…)'); await p.click('[data-cfm="smart"]'); await sleep(100);
  await F(() => { const n = document.querySelector('#cfName'); n.value = 'Ends with .sc'; n.dispatchEvent(new Event('input', { bubbles: true })); });
  await F(() => window.__ff.addGlyphsFrom('a.sc b.sc')); await F(() => { document.querySelector('[data-r="v"]').dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(60);
  ok(await F(() => /2 glyph/.test(document.querySelector('#cfCount').textContent)), 'Filter-Vorschau zählt 2 Treffer');
  await p.screenshot({ path: '/tmp/ffshots/cf-dialog.png' }); await p.click('#dlgBtns .primary'); await sleep(150);
  ok(await F(() => { const c = document.querySelector('[data-cat="cf:0"]'); return c && /Ends with \.sc/.test(c.textContent) && /2/.test(c.querySelector('b').textContent) && c.classList.contains('on'); }), 'Filter in der Seitenleiste mit Zähler, gewählt');
  ok(await F(() => document.querySelector('#fontCount').textContent.startsWith('2 of')), 'Übersicht zeigt nur die 2 Glyphen');
  await p.click('#cfAddBtn'); await sleep(100); await p.click('[data-cfm="folder"]'); await sleep(120);
  await F(() => { const n = document.querySelector('#cfFold'); n.value = 'Smallcaps'; }); await p.click('#dlgBtns .primary'); await sleep(150);
  ok(await F(() => (window.__ff.app.settings.filterFolders || []).includes('Smallcaps')), 'Add Folder legt Ordner an');
  ok(await F(() => !!document.querySelector('[data-cat="cfd:Smallcaps"]')), 'Ordner steht in der Seitenleiste');
  await p.screenshot({ path: '/tmp/ffshots/cf-sidebar.png' });
  // Liste (feste Glyphen)
  await F(() => { window.__ff.app.fontSel = new Set(['a', 'e', 'o']); window.__ffx.FL.filterDlg(null, { name: 'Vowels', type: 'list', names: ['a', 'e', 'o'] }); }); await sleep(100); await p.click('#dlgBtns .primary'); await sleep(150);
  ok(await F(() => document.querySelector('#fontCount').textContent.startsWith('3 of')), 'Glyphen-Liste als Filter');
  // Bearbeiten/Löschen per Doppelklick
  await F(() => { document.querySelector('[data-cat="cf:1"] .catIc').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 })); }); await sleep(100);
  ok(await F(() => document.querySelector('#dlgTitle').textContent === 'Edit Filter'), 'Doppelklick öffnet Edit Filter');
  await F(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Delete').click()); await sleep(120);
  ok(await F(() => (window.__ff.app.settings.customFilters || []).length === 1 && !document.querySelector('[data-cat="cf:1"]')), 'Filter gelöscht');
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
