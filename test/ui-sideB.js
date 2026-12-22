// Seitenleiste der Übersicht wie Handbuch: Strg-Klick (Vereinigung/Schnittmenge), Umschalt-Bereich, Listen-Reihenfolge, Filter umbenennen/ziehen/Ordner in Ordnern
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(400);
  const vis = () => p.evaluate(() => { const c = document.getElementById('fontCount').textContent; return c; });
  await p.evaluate(() => { window.__ff.app.settings.customFilters = [{ name: 'Liste', type: 'list', names: ['n', 'A', 'a'] }, { name: 'Smart', type: 'smart', mode: 'all', rules: [{ f: 'name', op: 'contains', v: 'a' }] }, { name: 'Dritter', type: 'smart', mode: 'all', rules: [{ f: 'name', op: 'contains', v: 'dieresis' }] }]; window.__ff.app.settings.catOpen = { Letter: true }; window.__ffInstallFilters(); });
  await sleep(200);
  const click = async (id, mod) => { if (mod) await p.keyboard.down(mod); await p.click('#fontCats [data-cat="' + id + '"]'); if (mod) await p.keyboard.up(mod); await sleep(200); };
  const cats = await p.evaluate(() => [...document.querySelectorAll('#fontCats [data-cat]')].map((x) => x.dataset.cat));
  console.log('Einträge', cats.slice(0, 14).join(' '));
  const cU = 'Letter/upper', cL = 'Letter/lower';
  // Strg-Klick zwei Kategorien = Vereinigung
  await click(cU); const nU = await vis(); await click(cL); const nL = await vis(); await click(cU, 'Control'); const nUL = await vis();
  const on = await p.evaluate(() => document.querySelectorAll('#fontCats .cat.on').length);
  const num = (s) => parseInt(s, 10);
  ok(num(nUL) === num(nU) + num(nL) && on === 2, 'Strg-Klick: zwei Kategorien zeigen beide (' + nU + ' + ' + nL + ' = ' + nUL + ', markiert ' + on + ')');
  // Kategorie ∩ Filter
  await click(cL); await click('cf:1', 'Control'); const lf = await vis();
  ok(num(lf) > 0 && num(lf) < num(nL), 'Kategorie + Filter mit Strg: Schnittmenge (' + lf + ')');
  // zwei Filter = Schnittmenge
  await click('cf:1'); const n1 = await vis(); await click('cf:2', 'Control'); const n12 = await vis();
  const want = await p.evaluate(() => window.__ff.app.font.glyphs.filter((g) => g.name.includes('a') && g.name.includes('dieresis')).length);
  ok(num(n12) === want && num(n12) < num(n1), 'zwei Filter: nur Glyphen in beiden (' + n12 + ' = ' + want + ')');
  // Umschalt-Klick: Bereich
  await click('cf:0'); await click('cf:2', 'Shift'); const rng = await p.evaluate(() => [window.__ff.app.settings.category, ...(window.__ff.app.settings.catMulti || [])].sort()); ok(JSON.stringify(rng) === '["cf:0","cf:1","cf:2"]', 'Umschalt-Klick wählt einen Bereich von Filtern ' + JSON.stringify(rng));
  // Listen-Filter: Reihenfolge der Liste
  await click('cf:0'); const order = await p.evaluate(() => { const m = window.__ff.app; return (window.__ffFontVisible || (() => null))(); });
  const ord = await p.evaluate(async () => { const fv = await import('/tmp/ff/src/fontview.js').catch(() => null); return null; });
  const ord2 = await p.evaluate(() => window.__ffFV ? window.__ffFV.visibleNames() : null);
  ok(ord2 && ord2.join(' ') === 'n A a', 'Listen-Filter zeigt die Glyphen in der Reihenfolge der Liste (' + (ord2 || []).join(' ') + ')');
  // Umbenennen per Return
  await click('cf:1'); await p.keyboard.press('Enter'); await sleep(150); const hasInp = await p.evaluate(() => !!document.querySelector('#fontCats .catRename'));
  await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await p.keyboard.type('Neu'); await p.keyboard.press('Enter'); await sleep(200);
  ok(hasInp && await p.evaluate(() => window.__ff.app.settings.customFilters[1].name === 'Neu'), 'Return benennt den gewählten Filter direkt in der Seitenleiste um');
  // Doppelklick auf den Namen = umbenennen (nicht der Editor)
  const bx = await p.evaluate(() => { const r = document.querySelector('#fontCats [data-cat="cf:2"] .catL').getBoundingClientRect(); return [r.left + 10, r.top + r.height / 2]; });
  await p.mouse.click(bx[0], bx[1], { count: 2 }); await sleep(200); const dbl = await p.evaluate(() => [!!document.querySelector('#fontCats .catRename'), !!document.querySelector('.sheet:not([hidden]) #cfBody, #cfBody')]); await p.keyboard.press('Escape'); await sleep(100);
  ok(dbl[0] && !dbl[1], 'Doppelklick auf den Namen: umbenennen ohne Editor');
  // Ordner, Ordner im Ordner, Ziehen
  const fo = await p.evaluate(() => { const a = window.__ff.app; a.settings.filterFolders = ['Aussen', 'Innen']; a.settings.catOpen = { 'cfd:Aussen': true, 'cfd:Aussen/Innen': true }; window.__ffInstallFilters(); const F = window.__ffFilters; F.dropFilter('cf:2', 'cfd:Innen'); F.dropFilter('cfd:Innen', 'cfd:Aussen'); F.dropFilter('cf:0', 'cfd:Aussen'); a.settings.catOpen = { 'cfd:Aussen': true, 'cfd:Aussen/Innen': true }; window.__ffInstallFilters();
    return { folders: a.settings.filterFolders, filters: a.settings.customFilters.map((f) => f.name + '@' + (f.folder || '')), rows: [...document.querySelectorAll('#fontCats [data-cat^="cf"]')].map((x) => x.dataset.cat + '|' + x.textContent.replace(/\d+$/, '')) }; });
  ok(fo.folders.includes('Aussen/Innen') && fo.filters.includes('Dritter@Aussen/Innen') && fo.filters.includes('Liste@Aussen'), 'Filter und Ordner in Ordner ziehen (' + JSON.stringify(fo.filters) + ')');
  ok(fo.rows.some((r) => /^cfd:Aussen\/Innen\|Innen/.test(r)), 'verschachtelter Ordner steht in der Seitenleiste (' + fo.rows.join(', ') + ')');
  await click('cfd:Aussen'); const nOut = await vis(); const wantOut = await p.evaluate(() => window.__ff.app.font.glyphs.filter((g) => ['n', 'A', 'a'].includes(g.name) || g.name.includes('dieresis')).length);
  ok(num(nOut) === wantOut, 'Ordner zeigt alle Glyphen seiner Filter, auch aus Unterordnern (' + nOut + ' = ' + wantOut + ')');
  // Ziehen (HTML5 Drag & Drop): Filter „Neu“ auf den inneren Ordner
  await p.evaluate(() => { const a = window.__ff.app; a.settings.catOpen = { 'cfd:Aussen': true, 'cfd:Aussen/Innen': true }; window.__ffInstallFilters(); const i = a.settings.customFilters.findIndex((f) => f.name === 'Neu'); const src = document.querySelector('#fontCats [data-cat="cf:' + i + '"]'); const dst = document.querySelector('#fontCats [data-cat="cfd:Aussen/Innen"]'); const dt = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt })); dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); src.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); }); await sleep(200);
  ok(await p.evaluate(() => (window.__ff.app.settings.customFilters.find((f) => f.name === 'Neu') || {}).folder === 'Aussen/Innen'), 'Filter auf einen (verschachtelten) Ordner ziehen');
  // Ordner entfernen entfernt die Filter darin
  await click('cfd:Aussen'); await p.evaluate(() => { document.getElementById('cfAddBtn').click(); }); await sleep(100); await p.evaluate(() => document.querySelector('[data-cfm="remove"]').click()); await sleep(200);
  ok(await p.evaluate(() => window.__ff.app.settings.customFilters.length === 0 && !(window.__ff.app.settings.filterFolders || []).length), 'Remove Filter auf einem Ordner entfernt auch seine Filter und Unterordner');
  // „+“ neben Languages: Script einblenden
  const g0 = await p.evaluate(() => !!document.querySelector('#fontCats [data-cat="lang:Greek"]'));
  await p.click('#fontCats [data-langplus]'); await sleep(150); await p.click('#langMenu [data-lid="Greek"]'); await sleep(200);
  const g1 = await p.evaluate(() => !!document.querySelector('#fontCats [data-cat="lang:Greek"]'));
  ok(!g0 && g1, 'Plus neben „Languages“ blendet ein Script (Greek) ein');
  // Glyph-Info: Umschalter waagrecht/senkrecht (Handbuch „Metrics“)
  await click('all'); const gv = await p.evaluate(async () => { const a = window.__ff.app; const sl = (ms) => new Promise((r) => setTimeout(r, ms)); a.fontSel = new Set(['A']); window.__ff.changed('sel'); await sl(200);
    const sw = document.querySelector('[data-gi-metsw]'); if (!sw) return 'kein Umschalter'; sw.click(); await sl(150); const f = document.querySelector('[data-gi="tsb"]'); if (!f) return 'kein TSB'; const names = [...document.querySelectorAll('.giVert [data-gi]')].map((x) => x.dataset.gi).join(',');
    f.value = '80'; f.dispatchEvent(new Event('change', { bubbles: true })); await sl(150); const b = a.font.bounds('A', a.master); const L = a.font.layer('A', a.master); const tsb = a.font.project.ascender - (L.vertOrigin || 0) - b.yMax;
    document.querySelector('[data-gi-metsw]').click(); await sl(100); return names + '|' + Math.round(tsb) + '|' + !!document.querySelector('[data-gi="lsb"]'); });
  ok(gv === 'tsb,vorigin,bsb,vwidth|80|true', 'Glyph-Info: Umschalter zeigt TSB/Origin/BSB/Height, TSB 80 wirkt, zurück zu LSB (' + gv + ')');
  // B149: Fit Curve in der Übersicht (Palette) auf gewählte Glyphen
  const fc = await p.evaluate(async () => { const a = window.__ff.app; const sl = (ms) => new Promise((r) => setTimeout(r, ms)); const nm = a.font.glyphs.find((g) => (a.font.layer(g.name, a.master).paths || []).some((P) => P.pts.some((q) => q.l[0] !== q.a[0] || q.l[1] !== q.a[1]))).name;
    a.settings.sidebar = true; a.fontSel = new Set([nm]); window.__ff.changed('sel'); await sl(250); const btn = document.querySelector('#sidebar [data-cmd="fitCurve8"]'); if (!btn) return 'kein Fit-Knopf in der Übersicht';
    const sig = () => JSON.stringify(a.font.layer(nm, a.master).paths.map((P) => P.pts.map((q) => [q.l, q.r]))); const s0 = sig(); btn.click(); await sl(150); const s1 = sig(); const pm = [...document.querySelectorAll('#sidebar .fitPm')].pop(); pm.click(); await sl(150); const s2 = sig(); window.__ff.runCmd('undo'); window.__ff.runCmd('undo'); await sl(100); return [nm, s0 !== s1, s1 !== s2, sig() === s0].join(','); });
  ok(/,true,true,true$/.test(fc), 'Übersicht: Fit Curve 8 und „+“ ändern die Kurven der gewählten Glyphe, Strg+Z zurück (' + fc + ')');
  // B157: Unterkategorien mit Fehlend-Zähler
  const b157 = await p.evaluate(async () => { const a = window.__ff.app; a.settings.catOpen = { Letter: true }; window.__ffInstallFilters(); await new Promise((r) => setTimeout(r, 150)); const b = document.querySelector('#fontCats [data-cat="Letter/upper"] .cnt'); return b ? b.className + '|' + b.textContent : 'kein Zähler'; });
  ok(/miss/.test(b157), 'Letter › Uppercase zeigt einen grauen Zähler für fehlende Großbuchstaben (' + b157 + ')');
  // B185: eigene Einträge aus Groups.plist (Format der Glyphs-Anleitung)
  const gp = await p.evaluate(async () => { const a = window.__ff.app; const sl = (ms) => new Promise((r) => setTimeout(r, ms));
    const txt = '{ categories = ( { name = "Compatibility"; subGroup = ( { name = "Web"; list = ( .notdef, hyphen, space ); }, { name = Windows; list = ( A, a ); } ); } ); languages = ( { name = "Esperanto"; predicate = "script == \\"latin\\""; subGroup = ( { name = "Letters"; list = ( Ccircumflex, n, a ); } ); } ); }';
    const g = window.__ffGroups.parseGroups(txt); a.settings.sidebarGroups = [{ file: 'Groups.plist', ...g }]; window.__ffGroups.installGroups(); a.settings.catOpen = { 'cg:Compatibility': true }; window.__ffInstallFilters(); await sl(150);
    const rows = [...document.querySelectorAll('#fontCats [data-cat]')].map((x) => x.dataset.cat).filter((x) => /cg/.test(x));
    document.querySelector('#fontCats [data-cat="cg:Compatibility/Windows"]').click(); await sl(150); const v1 = window.__ffFV.visibleNames().join(' ');
    document.querySelector('#fontCats [data-cat="lang:cg_Esperanto"]').click(); await sl(150); const v2 = window.__ffFV.visibleNames().join(' ');
    a.settings.sidebarGroups = []; window.__ffGroups.installGroups(); window.__ffInstallFilters(); return rows.join(',') + '|' + v1 + '|' + v2; });
  ok(/cg:Compatibility,cg:Compatibility\/Web,cg:Compatibility\/Windows,lang:cg_Esperanto/.test(gp) && /\|A a\|/.test(gp) && /\bn a\b/.test(gp.split('|')[2]) && !/Ccircumflex/.test(gp.split('|')[2]), 'Groups.plist: eigene Kategorie mit Unterpunkten und eigene Sprache in der Seitenleiste; Sprache filtert nur Vorhandene, Fehlende über den Badge (Runde 2 L5) (' + gp + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
