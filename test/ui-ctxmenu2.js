// Kontextmenü der Edit-Ansicht in Glyphs-Reihenfolge; Lock Path, Locked (Glyphe), Reverse Selected Contours, Autohint, Copy Glyph Names
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  const menu = async () => { await p.evaluate(() => window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'edit', x: 400, y: 300 } }))); await sleep(120);
    return p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi .lb, #ctxMenu .msep, #ctxMenu .ctxHead')].map((e) => (e.classList.contains('msep') ? '|' : e.textContent.trim()))); };
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:3'); window.__ff.changed('sel'); });
  let m = await menu(); console.log(m.join(' · '));
  const pos = (x) => m.indexOf(x);
  chk(!m.includes('Cut') && !m.includes('Copy') && !m.includes('Paste'), 'kein Cut/Copy/Paste (wie Glyphs)');
  const before = (a, b2) => pos(a) < 0 || pos(b2) < 0 || pos(a) < pos(b2);
  chk(pos('Lock Path') >= 0 && before('Add Corner Component…', 'Lock Path') && before('Open Corners', 'Lock Path') && before('Sharpen Corner', 'Lock Path') && pos('Reverse Selected Contours') > pos('Lock Path') && pos('Component from Selection') > pos('Reverse Selected Contours'), 'Gruppe 1: Ecken, Lock Path, Reverse Selected, Component from Selection');
  chk(pos('Set Start Point') > pos('Component from Selection') && pos('Reverse Contours') > pos('Set Start Point'), 'Gruppe 2: Make Node First, Reverse Contour');
  chk(pos('Add Component') > pos('Reverse Contours') && pos('Add Anchor…') > pos('Add Component') && before('Add Anchor…', 'Add Horizontal Hint') && before('Add Horizontal Hint', 'Add Guide') && pos('Autohint') > pos('Add Guide'), 'Gruppe 3: Add Component … Autohint');
  chk(pos('Locked') > pos('Export') && pos('Set Glyph Color') > pos('Locked') && pos('Show Glyph in Font View') > pos('Set Glyph Color') && pos('Copy Glyph Names') > pos('Show Glyph in Font View'), 'Export, Locked | Set Glyph Color | Show Glyph in Font View, Copy Glyph Names ›');
  await p.keyboard.press('Escape'); await sleep(50);
  // Reverse Selected Contours
  const s0 = await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('a', a.master).paths[0].pts.map((q) => q.a)); });
  await p.evaluate(() => { window.__ff.runCmd('reverseSelected'); }); await sleep(80);
  chk(await p.evaluate((s0) => { const a = window.__ff.app; const t = a.font.layer('a', a.master).paths[0].pts.map((q) => q.a); return JSON.stringify(t) !== s0 && t.length === JSON.parse(s0).length; }, s0), 'Reverse Selected Contours dreht den gewählten Pfad');
  // Lock Path
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:3'); window.__ff.runCmd('lockPath'); }); await sleep(80);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].locked === true && a.sel.size === 0; }), 'Lock Path sperrt den Pfad');
  await p.evaluate(() => { window.__ff.runCmd('selectAll'); }); await sleep(80);
  let txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/closed = 1;\s*locked = 1;\s*nodes/.test(txt), 'gesperrter Pfad als locked = 1 gespeichert');
  m = await menu(); chk(m.includes('Unlock All Paths'), 'Unlock All Paths im Menü'); await p.keyboard.press('Escape');
  await p.evaluate(() => { window.__ff.runCmd('unlockPaths'); }); await sleep(80);
  // Locked (Glyphe)
  await p.evaluate(() => { window.__ff.runCmd('toggleGlyphLock'); }); await sleep(80);
  const w0 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].pts[0].a[0]; });
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:0'); window.__ff.changed('sel'); }); await p.keyboard.press('ArrowRight'); await sleep(80);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].pts[0].a[0]; }) === w0, 'gesperrte Glyphe lässt sich nicht verschieben');
  txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/locked = 1;/.test((/glyphname = a;[\s\S]*?(?=glyphname = )/.exec(txt) || [''])[0].replace(/closed = 1;\s*locked = 1;/g, '')), 'Glyphe als locked = 1 gespeichert');
  await p.evaluate(() => { window.__ff.runCmd('toggleGlyphLock'); }); await sleep(80);
  // Autohint (PostScript)
  await p.evaluate(() => { window.__ff.openEdit(['h'], false); }); await sleep(150);
  await p.evaluate(() => { window.__ff.openEdit(['a'], false); window.__ff.runCmd('psAutohint'); }); await sleep(100);
  chk(await p.evaluate(() => { const a = window.__ff.app; return (a.font.layer('a', a.master).hints || []).filter((h) => !h.tt && !h.ghost).length; }) >= 2, 'Autohint setzt PostScript-Stamm-Hints');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
