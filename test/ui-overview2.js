// Übersicht wie Glyphs-Handbuch: Suche (Match Case/Regex/Notiz), Copy Glyph Names, Tags, Smart-Filter-Regeln + Gruppen,
// Glyphen kopieren/einfügen + Paste Special, Inspector „More“, Kachel-Markierungen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a); const cnt = () => F(() => document.getElementById('fontCount').textContent);
  const search = async (q) => { await F((q) => { const s = document.getElementById('fontSearch'); s.value = q; s.dispatchEvent(new Event('input', { bubbles: true })); }, q); await sleep(80); return +(await cnt()).split(' ')[0]; };
  // Suche
  const n1 = await search('A'); ok(n1 > 1, 'normale Suche findet A und a (' + n1 + ')');
  await F(() => document.getElementById('fontSearchOpts').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))); await sleep(80);
  ok(await F(() => !!document.querySelector('#searchMenu [data-so="regex"]')), 'Lupen-Menü mit Optionen');
  await F(() => { const c = document.querySelector('#searchMenu [data-so="matchCase"]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(60);
  const n2 = await search('A'); ok(n2 < n1, 'Match Case: weniger Treffer (' + n2 + ')');
  await F(() => { const c = document.querySelector('#searchMenu [data-so="regex"]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(60);
  const n3 = await search('^[an]$'); ok(n3 === 2, 'Regex ^[an]$ → 2 (' + n3 + ')');
  await F(() => { window.__ff.app.font.glyph('n').extra = { note: 'Probe-Notiz' }; const c = document.querySelector('#searchMenu [data-sf="note"]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(60);
  const n4 = await search('Probe-Notiz'); ok(n4 === 1, 'Suche in Notizen (' + n4 + ')'); ok(await F(() => document.querySelectorAll('#searchMenu [data-sf]').length === 3 && !document.querySelector('#searchMenu [data-so="tags"]')), 'genau ein Feld: Name, Unicode oder Note (Glyphs 4)');
  await F(() => { window.__ff.app.settings.searchOpts = {}; document.getElementById('searchMenu')?.remove(); }); await search('');
  // Copy Glyph Names
  await F(() => { window.__ff.app.fontSel = new Set(['A', 'n']); window.__ff.changed('sel'); });
  const fm = await F(() => { const o = {}; for (const k of ['space', 'lines', 'comma', 'slash', 'python', 'unicodes']) { window.__ff.runCmd('copyNames:' + k); o[k] = window.__ff.app.lastCopiedNames; } return o; });
  ok(fm.space === 'A n' && fm.lines === 'A\nn' && fm.comma === 'A, n,' && fm.slash === '/A/n' && fm.python === '"A",\n"n",' && fm.unicodes === '0041\n006E', 'Formate: ' + JSON.stringify(fm));
  // Kontextmenü
  await F(() => window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'font', glyph: 'A', x: 300, y: 300 } }))); await sleep(80);
  ok(await F(() => [...document.querySelectorAll('#ctxMenu .mi.sub .lb')].some((x) => x.textContent === 'Copy Glyph Names') && [...document.querySelectorAll('#ctxMenu .lb')].some((x) => x.textContent === 'Paste Special…')), 'Kontextmenü: Copy Glyph Names › Formate, Tags, Paste Special');
  await F(() => { document.getElementById('ctxMenu').hidden = true; });
  // Tags im Inspector
  await F(() => { window.__ff.app.fontSel = new Set(['n']); window.__ff.changed('sel'); }); await sleep(80);
  await F(() => { const i = document.querySelector('#fontInfo [data-gi="tags"]'); i.value = 'round, test'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(80);
  ok(JSON.stringify(await F(() => window.__ff.app.font.glyph('n').extra.tags)) === '["round","test"]', 'Tags aus dem Inspector');
  ok(/tags = \(\s*round,\s*test\s*\);/.test(await F(() => window.__ff.glyphsText())), 'Tags in .glyphs');
  // Smart Filter: neue Regeln und verschachtelte Gruppen
  const sm = await F(() => { const fm = window.__ffov.filterMatch; const G = (n) => window.__ff.app.font.glyph(n);
    return { tag: fm({ rules: [{ f: 'tags', op: 'contains', v: 'round' }] }, G('n')), notag: fm({ rules: [{ f: 'tags', op: 'contains', v: 'round' }] }, G('A')),
      paths: fm({ rules: [{ f: 'pathCount', op: 'is', v: '0' }] }, G('n')), none: fm({ mode: 'none', rules: [{ f: 'name', op: 'is', v: 'n' }] }, G('n')),
      nested: fm({ mode: 'all', rules: [{ f: 'pathCount', op: 'is less than', v: '1' }, { f: 'rules', op: 'any', rules: [{ f: 'name', op: 'is', v: 'zz' }, { f: 'tags', op: 'contains', v: 'test' }] }] }, G('n')),
      uni: fm({ rules: [{ f: 'unicodeVal', op: 'in range', v: '0061-007A' }] }, G('n')) && !fm({ rules: [{ f: 'unicodeVal', op: 'in range', v: '0061-007A' }] }, G('A')) }; });
  ok(sm.tag && !sm.notag && sm.paths && !sm.none && sm.nested && sm.uni, 'Regeln Tags/Pfadzahl/none/Gruppe/Unicode-Bereich: ' + JSON.stringify(sm));
  // Filter-Dialog: Gruppe hinzufügen
  await F(() => { window.__ff.runCmd && document.getElementById('cfAddBtn').click(); }); await sleep(80); await F(() => document.querySelector('[data-cfm="smart"]').click()); await sleep(120);
  await F(() => { const s = document.querySelector('.cfRule select[data-r="f"]'); s.value = 'rules'; s.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(80);
  ok(await F(() => !!document.querySelector('.cfGroup .cfSub .cfRule') && !!document.querySelector('[data-add-sub]')), 'Dialog: verschachtelte Gruppe mit eigenen Regeln');
  await F(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Cancel').click()); await sleep(60);
  // Kopieren / Einfügen
  await F(() => { window.__ff.app.fontSel = new Set(['n']); window.__ff.runCmd('copy'); }); await sleep(50);
  await F(() => { window.__ff.runCmd('paste'); }); await sleep(200);
  ok(await F(() => !!window.__ff.app.font.glyph('n.001') && window.__ff.app.font.glyph('n.001').unicode == null), 'Einfügen: n.001 ohne doppelten Unicode');
  await F(() => { window.__ff.app.font.glyph('n').layers[window.__ff.app.master].width = 777; window.__ff.app.fontSel = new Set(['n']); window.__ff.runCmd('copy'); window.__ff.app.font.glyph('n').layers[window.__ff.app.master].width = 600; window.__ff.app.fontSel = new Set(['n.001']); });
  await F(() => { window.__ff.runCmd('pasteSpecial'); }); await sleep(150);
  await F(() => { document.querySelector('[name="psMode"][value="selected"]').checked = true; document.querySelector('[name="psWhat"][value="some"]').checked = true; document.getElementById('psWidth').checked = true; [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Paste').click(); }); await sleep(250);
  ok(await F(() => window.__ff.app.font.glyph('n.001').layers[window.__ff.app.master].width === 777), 'Paste Special › Selected Glyphs › nur Breite');
  // Inspector More: Kategorie überschreiben
  await F(() => { window.__ff.app.fontSel = new Set(['n.001']); window.__ff.changed('sel'); }); await sleep(80);
  ok(await F(() => !!document.querySelector('#fontInfo .giMore [data-gi="productionName"]')), 'Inspector: More mit Production Name/Script/Category');
  await F(() => { const i = document.querySelector('#fontInfo [data-gi="category"]'); i.value = 'Symbol'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(100);
  ok(await F(() => window.__ff.app.font.glyph('n.001').extra.category === 'Symbol'), 'Kategorie gespeichert');
  // Markierung: verwaister Metrik-Schlüssel
  ok(await F(() => { const g = window.__ff.app.font.glyph('n.001'); g.keys = { lsb: '=gibtsnicht' }; window.__ff.app.font.touch && window.__ff.app.font.touch(); return window.__ffov.metricState(g); }) === 'orphan', 'verwaister Schlüssel erkannt');
  // Add Glyphs: vorhandene Rezept-Glyphe → Replace / Keep Existing
  const addG = async (t) => { await F(() => { window.__ff.runCmd('addGlyphs'); }); await sleep(80); await F((t) => { document.getElementById('dlgAdd').value = t; document.querySelector('#dlgBtns .primary').click(); }, t); await sleep(150); };
  await addG('n+A=nA.test'); ok(await F(() => window.__ff.app.font.glyph('nA.test').layers[window.__ff.app.master].components.length === 2), 'Rezept baut Glyphe');
  await F(() => { window.__ff.app.font.glyph('nA.test').layers[window.__ff.app.master].components.pop(); });
  await addG('n+A=nA.test'); ok(await F(() => document.getElementById('dlgTitle').textContent === 'Glyphs Already Exist'), 'Nachfrage bei vorhandener Glyphe');
  await F(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Keep Existing').click()); await sleep(120);
  ok(await F(() => window.__ff.app.font.glyph('nA.test').layers[window.__ff.app.master].components.length === 1), 'Keep Existing lässt sie unverändert');
  await addG('n+A=nA.test'); await F(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Replace').click()); await sleep(120);
  ok(await F(() => window.__ff.app.font.glyph('nA.test').layers[window.__ff.app.master].components.length === 2), 'Replace baut neu');
  // Seitenleiste: Metrics out of sync zählt den verwaisten Schlüssel
  await F(() => { window.__ff.app.settings.category = 'metricsync'; window.__ff.changed('font'); }); await sleep(150);
  ok(await F(() => /^1 of/.test(document.getElementById('fontCount').textContent) && document.querySelector('[data-cat="metricsync"] b').textContent === '1'), 'Filter „Metrics out of sync“ mit Zähler');
  await F(() => { window.__ff.app.settings.category = 'all'; window.__ff.changed('font'); });
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
