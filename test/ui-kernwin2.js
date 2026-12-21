// Kerning-Tabelle: mehrere Zeilen wählen (Umschalt/Strg), Wert setzen, löschen, Gruppe umbenennen (Doppelklick), Werte aus anderem Master kopieren
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 820 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  const src = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs');
  await F(async (d) => { await window.__ffOpenFile(new File([new Uint8Array(d)], 'u.glyphs')); }, Array.from(src)); await sleep(400);
  await F(() => { const f = window.__ff.app.font; for (const n of ['I', 'A']) { const g = f.glyph(n); if (g) { g.leftGroup = n; g.rightGroup = n; } }
    const ms = f.masters; const mv = (a, b2) => { const o = {}; o[ms[0]] = a; o[ms[1]] = b2; return o; };
    f.project.kerning = [{ left: '@I', right: '@A', value: -50, mv: mv(-50, -90) }, { left: 'A', right: 'I', value: -20, mv: mv(-20, -30) }, { left: '@A', right: 'I', value: -10, mv: mv(-10, -15) }];
    window.__ff.app.master = ms[0]; window.__ff.changed('font'); window.__ff.runCmd('kerningTable'); }); await sleep(250);
  ok(await F(() => !document.getElementById('sheet').hidden && document.querySelectorAll('.kwTable tr[data-row]').length === 3), 'Tabelle mit 3 Paaren');
  const rowsSel = () => F(() => [...document.querySelectorAll('.kwTable tr.sel')].length);
  await p.click('.kwTable tr[data-row]:nth-child(1) td:nth-child(2)'); await sleep(80);
  await p.keyboard.down('Shift'); await p.click('.kwTable tr[data-row]:nth-child(3) td:nth-child(2)'); await p.keyboard.up('Shift'); await sleep(80);
  ok(await rowsSel() === 3, 'Umschalt-Klick wählt Bereich');
  await p.keyboard.down('Control'); await p.click('.kwTable tr[data-row]:nth-child(2) td:nth-child(2)'); await p.keyboard.up('Control'); await sleep(80);
  ok(await rowsSel() === 2 && await F(() => /2 selected/.test(document.querySelector('.kwSelT').textContent)), 'Strg-Klick nimmt eine Zeile heraus');
  await F(() => { document.getElementById('kwSetV').value = '-77'; document.getElementById('kwSetBtn').click(); }); await sleep(80);
  ok(await F(() => { const a = window.__ff.app; return a.font.project.kerning.filter((k) => k.mv[a.master] === -77).length === 2; }), 'Set gibt beiden gewählten Paaren -77');
  /* Werte aus Master 2 kopieren (nur Auswahl) */
  await F(() => document.getElementById('kwCopyM').click()); await sleep(80);
  ok(await F(() => { const a = window.__ff.app; const ms = a.font.masters; const K = a.font.project.kerning; return K.filter((k) => k.mv[ms[0]] === k.mv[ms[1]]).length === 2 && K.filter((k) => k.mv[ms[0]] !== k.mv[ms[1]]).length === 1; }), 'Copy into Master kopiert nur die gewählten Paare');
  /* Gruppe umbenennen per Doppelklick */
  await p.click('.kwTable td[data-grp="LI"]', { count: 2 }); await sleep(100);
  ok(await F(() => !!document.querySelector('.kwRen')), 'Doppelklick auf Gruppe → Eingabefeld');
  await F(() => { const i = document.querySelector('.kwRen'); i.value = 'I_shape'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); await sleep(120);
  ok(await F(() => { const f = window.__ff.app.font; return f.glyph('I').rightGroup === 'I_shape' && f.glyph('I').leftGroup === 'I' && f.project.kerning.some((k) => k.left === '@I_shape') && !f.project.kerning.some((k) => k.left === '@I'); }), 'Gruppe umbenannt: Glyphe und Kerning-Paare');
  ok(await F(() => !document.getElementById('sheet').hidden), 'Fenster bleibt nach Enter offen');
  /* Escape im Feld bricht nur ab */
  await p.click('.kwTable td[data-grp="RA"]', { count: 2 }); await sleep(100); await p.keyboard.press('Escape'); await sleep(100);
  ok(await F(() => !document.getElementById('sheet').hidden && window.__ff.app.font.glyph('A').leftGroup === 'A'), 'Esc im Feld bricht ab, Fenster bleibt');
  /* Löschen der Auswahl */
  await p.click('.kwTable tr[data-row]:nth-child(1) td:nth-child(2)'); await sleep(80); await F(() => document.getElementById('kwDelSel').click()); await sleep(80);
  ok(await F(() => window.__ff.app.font.project.kerning.length === 2), 'Delete entfernt gewählte Zeile');
  await p.keyboard.press('Escape'); await sleep(150);
  await F(() => window.__ff.runCmd('undo')); await sleep(150);
  ok(await F(() => { const f = window.__ff.app.font; return f.project.kerning.length === 3 && f.glyph('I').rightGroup === 'I'; }), 'Strg+Z nimmt alles inkl. Umbenennen zurück');
  /* Suchmodi und nur ausgewählte Glyphen */
  await F(() => { window.__ff.app.font.project.kerning = [{ left: 'A', right: 'h', value: -5, mv: {} }, { left: 'Adieresis', right: 'h', value: -6, mv: {} }, { left: 'h', right: 'A', value: -7, mv: {} }]; window.__ff.runCmd('kerningTable'); }); await sleep(200);
  const shown = () => F(() => [...document.querySelectorAll('.kwTable tr[data-row]')].map((r) => r.children[1].textContent + '|' + r.children[2].textContent).sort().join(' '));
  const mode = (m, q) => F((m, q) => { const s = document.getElementById('kwMode'); s.value = m; s.dispatchEvent(new Event('change', { bubbles: true })); const i = document.getElementById('kwL'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }, m, q);
  await mode('contains', 'A'); await sleep(80); ok(await shown() === 'Adieresis|h A|h', 'enthält A: ' + await shown());
  await mode('is', 'A'); await sleep(80); ok(await shown() === 'A|h', 'ist genau A');
  await mode('ends', 'is'); await sleep(80); ok(await shown() === 'Adieresis|h', 'endet mit is');
  await mode('not', 'A'); await sleep(80); ok(await shown() === 'h|A', 'enthält nicht A');
  await mode('contains', ''); await F(() => { window.__ff.app.fontSel = new Set(['Adieresis']); const c = document.getElementById('kwOnlySel'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(80);
  ok(await shown() === 'Adieresis|h', 'nur ausgewählte Glyphen');
  await F(() => document.getElementById('sheet').click()); await sleep(100);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
