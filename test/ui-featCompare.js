// Bedien-Abgleich G4-01..08: Compare Fonts (Gruppen, Werte, Use Left/Right, gleicher Font andere Master) und Compare Family (Eigenschaften, Filter, Doppelklick, Pin, Update)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/'; const TXT = fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), TXT); await sleep(300);
  // gleicher Font, zwei Master
  p.evaluate(() => { window.__ffCF.openCompare(); }); await sleep(300);
  const g = await p.evaluate(() => [...document.querySelectorAll('.cfGrpH')].map((x) => x.textContent.replace(/\s+\d+$/, '').trim()));
  ok(g.join('|') === 'Master Metrics|Glyphs|Kerning', 'gleiche Datei: Gruppen ohne Font Info ' + g.join('|'));
  ok(await p.evaluate(() => document.getElementById('cfSrc').value === '0' && document.getElementById('cfA').value !== document.getElementById('cfB').value), 'gleiche Datei vergleicht zwei verschiedene Master');
  const nk = await p.evaluate(() => document.querySelectorAll('.cfGrp:last-child .cfVRow').length); ok(nk > 0, 'Kerning-Paare mit Unterschied: ' + nk);
  await p.click('[data-cfgrp="kern"]'); await sleep(100);
  ok(await p.evaluate(() => !document.querySelector('.cfGrp:last-child .cfVRow') && !document.querySelector('.cfGrp:last-child').classList.contains('open')), 'Dreieck klappt Kerning zu');
  await p.click('[data-cfgrp="kern"]'); await sleep(100);
  // Master-Metrik wählen + Use Right
  const xk = await p.evaluate(() => { const A = window.__ff.app.font; const P = A.project; P.masters[1].xHeight = 517; window.__ff.changed('font'); return [P.masters[0].name, P.masters[1].name]; });
  await p.evaluate((m) => { const s = document.getElementById('cfB'); s.value = m; s.dispatchEvent(new Event('change', { bubbles: true })); }, xk[1]); await sleep(150);
  ok(await p.evaluate(() => document.querySelector('[data-cfv="met:xHeight"]').classList.contains('diff')), 'x-Height-Unterschied markiert');
  ok(await p.evaluate(() => document.querySelector('[data-cfvright]').disabled), 'Use Right ohne Auswahl gesperrt');
  await p.click('[data-cfv="met:xHeight"]'); await sleep(100);
  ok(await p.evaluate(() => document.querySelector('[data-cfv="met:xHeight"]').classList.contains('sel') && !document.querySelector('[data-cfvright]').disabled), 'Klick wählt die Zeile');
  await p.click('[data-cfvright]'); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.project.masters[0].xHeight) === 517, 'Use Right schreibt den rechten Wert nach links');
  // Kerning Use Left
  const kp = await p.evaluate(() => document.querySelector('.cfGrp:last-child .cfVRow').dataset.cfv);
  await p.evaluate((k) => document.querySelector('[data-cfv="' + CSS.escape(k) + '"]').click(), kp); await sleep(80); await p.click('[data-cfvleft]'); await sleep(150);
  ok(await p.evaluate((k) => !document.querySelector('[data-cfv="' + CSS.escape(k) + '"]'), kp), 'Use Left gleicht das Kerning-Paar an (Zeile verschwindet)');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(100);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.font.project.masters[0].xHeight) === 517, 'Strg+Z nimmt nur den letzten Schritt (Kerning) zurück');
  // andere Datei: Font Info
  await p.evaluate((t) => { const B = window.__ffCF.loadText(t, 'Other.glyphs'); B.project.designer = 'Someone Else'; window.__cfB = B; window.__ffCF.openCompare(B, 'Other.glyphs'); }, TXT); await sleep(300);
  ok(await p.evaluate(() => document.querySelector('[data-cfv="info:designer"]').classList.contains('diff')), 'Font Info: Designer-Unterschied');
  await p.click('[data-cfv="info:designer"]'); await sleep(80); await p.click('[data-cfvleft]'); await sleep(150);
  ok(await p.evaluate(() => window.__cfB.project.designer === window.__ff.app.font.project.designer && !!document.querySelector('[data-cfsave]')), 'Use Left schreibt in die andere Datei, „Save Other File…“ erscheint');
  ok(await p.evaluate(() => document.querySelector('[data-cfv="info:unitsPerEm"] span:last-child').textContent !== ''), 'Werte sichtbar');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(100);
  // Compare Family
  await p.evaluate((t) => { const B = window.__ffCF.loadText(t, 'Other.glyphs'); const m = B.masters[0]; B.glyph('A').leftGroup = 'Agrp'; const g = B.glyph('Adieresis'); g.layers[m].components = [{ ref: 'A', x: 0, y: 0 }]; B.glyphs.splice(B.glyphs.findIndex((x) => x.name === 'n'), 1); B.reindex && B.reindex(); window.__cfB2 = B; window.__ffCF.CF.attr = 'comps'; window.__ffCF.CF.q = ''; window.__ffCF.CF.onlyDiff = false; window.__ffCF.openCompareFamily([B], ['Other']); }, TXT); await sleep(300);
  ok(await p.evaluate(() => document.querySelectorAll('.cfmHead .cfmCol').length === 2), 'eine Spalte je Dokument (2)');
  const opts = await p.evaluate(() => [...document.querySelectorAll('#cfmAttr option')].map((o) => o.textContent).join('|'));
  ok(opts === 'Component Names|Anchors|Left Kerning Group|Right Kerning Group|Glyphs', 'Eigenschaften-Menü ' + opts);
  const rowAd = await p.evaluate(() => { const r = document.querySelector('[data-cfmrow="Adieresis"]'); return r ? [...r.querySelectorAll('.cfmCell')].map((c) => c.textContent).join('|') : ''; });
  ok(/A, dieresis/.test(rowAd) && /\|A$|\|A\|/.test(rowAd), 'Component Names je Dokument ' + rowAd);
  await p.evaluate(() => { const s = document.getElementById('cfmAttr'); s.value = 'lgroup'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(120);
  const rA = await p.evaluate(() => { const r = document.querySelector('[data-cfmrow="A"]'); return r ? [...r.querySelectorAll('.cfmCell')].map((c) => c.textContent).join('|') : ''; });
  ok(/--/.test(rA) || /Agrp/.test(rA), 'Left Kerning Group, leere Werte als -- ' + rA);
  await p.evaluate(() => { const s = document.getElementById('cfmAttr'); s.value = 'glyphs'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(120);
  await p.click('[data-cfmf="missing"]'); await sleep(120);
  const miss = await p.evaluate(() => [...document.querySelectorAll('[data-cfmrow]')].map((r) => r.dataset.cfmrow));
  ok(miss.includes('n') && !miss.includes('A') && await p.evaluate(() => !!document.querySelector('[data-cfmrow="n"] .cfmMissIc')), 'Missing in One: n mit rotem Ring ' + miss.slice(0, 5));
  await p.click('[data-cfmf="ignore"]'); await sleep(120);
  ok(await p.evaluate(() => !document.querySelector('[data-cfmrow="n"]') && !!document.querySelector('[data-cfmrow="A"]')), 'Ignore If Missing in One');
  // Pin + Klick ins Hauptfenster
  await p.mouse.click(700, 830); await sleep(100);
  ok(await p.evaluate(() => document.getElementById('cfmWin').classList.contains('behind')), 'ohne Pin: Klick ins Dokument legt das Fenster nach hinten');
  await p.click('[data-cfmpinwin]'); await sleep(100); await p.mouse.click(700, 830); await sleep(100);
  ok(await p.evaluate(() => !document.getElementById('cfmWin').classList.contains('behind') && document.getElementById('cfmWin').classList.contains('pinned')), 'Pin hält das Fenster vorn');
  // Update liest neu
  await p.evaluate(() => { const a = window.__ff.app; a.font.addGlyph('zzz'); for (const m of a.font.masters) a.font.glyph('zzz').layers[m] = { width: 100, paths: [], components: [], anchors: [] }; });
  await p.click('[data-cfmf="all"]'); await sleep(50); await p.click('[data-cfmupd]'); await sleep(150);
  ok(await p.evaluate(() => { const i = document.getElementById('cfmQ'); i.value = 'zzz'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; }) && await p.evaluate(() => new Promise((r) => setTimeout(() => r(!!document.querySelector('[data-cfmrow="zzz"]')), 100))), 'Update zeigt neue Glyphe');
  await p.evaluate(() => { const i = document.getElementById('cfmQ'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  // Doppelklick öffnet die Glyphe
  await p.click('[data-cfmrow="A"] [data-cfmcell="0"]', { count: 2 }); await sleep(250);
  ok(await p.evaluate(() => window.__ff.app.view === 'edit' || !!document.querySelector('.tab.on:not([data-tab="font"])')), 'Doppelklick öffnet A in der Edit-Ansicht');
  await p.focus('#cfmWin'); await p.keyboard.press('Escape'); await sleep(100);
  ok(await p.evaluate(() => document.getElementById('cfmWin').hidden), 'Esc schließt');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
