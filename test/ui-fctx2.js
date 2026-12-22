// Bedien-Abgleich Runde 2 (Filter-Strang): Kontextmenü an Hilfslinien (E206/E209), Component from Selection mit Komponente (E255), Anker-Menü ohne Doppel (E258), Kerning-Zahnrad vorn (KN13)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(250);
  const items = () => p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi .lb')].map((e) => e.textContent.trim()));
  const close = async () => { await p.keyboard.press('Escape'); await sleep(80); };
  const rclick = async (q) => { const s = await p.evaluate((q) => window.__ff.screenOf(q), q); await p.mouse.click(s[0], s[1], { button: 'right' }); await sleep(150); };
  // E206: gesperrte lokale Hilfslinie
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.guides = [{ x: 0, y: 610, angle: 0, locked: true }]; a.sel = new Set(); window.__ff.changed(); }); await sleep(150);
  await rclick([-60, 610]); let it = await items();
  chk(it[0] === 'Unlock Guide', 'gesperrte Linie: „Unlock Guide“ oben ' + it.slice(0, 3).join(','));
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.includes('Unlock Guide')).click()); await sleep(120);
  chk(await p.evaluate(() => { const a = window.__ff.app; return !a.font.layer('A', a.master).guides[0].locked; }), 'Unlock Guide entsperrt die Linie');
  // E209: globale Linie per Rechtsklick gewählt
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.guides = []; const P = a.font.project; P.masterGuides = { [a.master]: [{ x: 0, y: 640, angle: 0 }] }; a.sel = new Set(); window.__ff.changed(); }); await sleep(150);
  await rclick([-60, 640]); it = await items();
  chk(it.some((x) => /Make (Global|Local) Guide/.test(x)), 'globale Linie: Rechtsklick wählt sie, Make Guide Global / Local im Menü ' + it.join('|'));
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => /Make (Global|Local) Guide/.test(e.textContent)).click()); await sleep(150);
  chk(await p.evaluate(() => { const a = window.__ff.app; return (a.font.layer('A', a.master).guides || []).length === 1 && !(a.font.project.masterGuides[a.master] || []).length; }), 'wird lokal');
  // E255: Komponente allein gewählt
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.guides = []; L.components = [{ ref: 'a', x: 0, y: 0 }]; a.sel = new Set(['k:0']); window.__ff.changed(); }); await sleep(150);
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'edit', x: 400, y: 300 } }))); await sleep(150); it = await items();
  chk(it.includes('Component from Selection'), 'Component from Selection bei gewählter Komponente ' + it.join(',') + ' SEL ' + await p.evaluate(() => [...window.__ff.app.sel].join(',')));
  await close();
  // E258: Anker-Menü ohne doppeltes „Show Glyph in Font View“
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.anchors = [{ name: 'top', x: 300, y: 700 }]; a.sel = new Set(['a:0']); window.__ff.changed(); }); await sleep(150);
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'edit', x: 400, y: 300 } }))); await sleep(150); it = await items();
  chk(it.filter((x) => x === 'Show Glyph in Font View').length === 1, 'Anker-Menü: Show Glyph in Font View genau einmal (' + it.join(',') + ')');
  await close();
  // KN13: Zahnrad-Menü über dem Kerning-Fenster
  const z = await p.evaluate(() => { const m = document.createElement('div'); m.id = 'kfMenu'; m.className = 'feaPop'; document.body.appendChild(m); const w = document.createElement('div'); w.className = 'kfWin'; document.body.appendChild(w); const r = [+getComputedStyle(m).zIndex, +getComputedStyle(w).zIndex]; m.remove(); w.remove(); return r; });
  chk(z[0] > z[1], 'Zahnrad-Menü liegt vor dem Kerning-Fenster ' + z.join(' > '));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
