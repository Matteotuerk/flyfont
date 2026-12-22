// Hint-Werkzeug: Ziehen Punkt→Punkt = Stamm-Hint (Richtung), Klick = Ghost Hint, Klick nochmal = oben↔unten, Alt-Klick entfernt
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['h'], false); }); await sleep(150);
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  await p.evaluate((P) => { const a = window.__ff.app; const L = a.font.layer('h', a.master); L.paths = [P]; L.components = []; delete L.hints; a.sel.clear(); window.__ff.changed('layer'); }, { closed: true, pts: [pt(100, 0), pt(180, 0), pt(180, 700), pt(100, 700)] }); await sleep(100);
  ok(await p.evaluate(() => !!document.querySelector('#tools [data-tool="hint"] svg')), 'Werkzeug in der Leiste (am Ende, mit Symbol)');
  await p.keyboard.down('Shift'); await p.keyboard.press('KeyH'); await p.keyboard.up('Shift'); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.tool === 'hint'), 'Umschalt+H wählt das Hint-Werkzeug');
  const S = (x, y) => p.evaluate((q) => window.__ff.screenOf(q), [x, y]);
  const drag = async (a, z, alt) => { const A = await S(...a), Z = await S(...z); if (alt) await p.keyboard.down('Alt'); await p.mouse.move(A[0], A[1]); await p.mouse.down(); await p.mouse.move(Z[0] + 2, Z[1] - 2, { steps: 6 }); await p.mouse.up(); if (alt) await p.keyboard.up('Alt'); await sleep(100); };
  const click = async (a, alt) => { const A = await S(...a); if (alt) await p.keyboard.down('Alt'); await p.mouse.click(A[0], A[1]); if (alt) await p.keyboard.up('Alt'); await sleep(100); };
  const hints = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('h', a.master).hints || [])); });
  await drag([100, 0], [180, 0]); let H = await hints();
  ok(H.length === 1 && H[0].h === false && H[0].o[1] === 0 && H[0].t[1] === 1, 'waagrecht gezogen: vertikaler Hint (Stammbreite) ' + JSON.stringify(H));
  await drag([180, 700], [180, 0]); H = await hints();
  ok(H.length === 2 && H[1].h === true && H[1].o[1] === 1 && H[1].t[1] === 2, 'senkrecht gezogen: horizontaler Hint, unten zuerst ' + JSON.stringify(H[1]));
  await drag([100, 0], [180, 0]); ok((await hints()).length === 2, 'doppelter Hint wird nicht angelegt');
  await drag([100, 0], [140, 300]); ok((await hints()).length === 2, 'ins Leere gezogen: nichts');
  await click([100, 700]); H = await hints(); ok(H.length === 3 && H[2].ghost === 'top' && H[2].o[1] === 3, 'Klick auf oberen Punkt: Ghost Hint oben');
  await click([100, 700]); H = await hints(); ok(H[2].ghost === 'bottom', 'nochmal Klick: unten');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(80); ok((await hints())[2].ghost === 'top', 'Strg+Z zurück');
  // Marke links neben der Glyphe: Alt-Klick entfernt den horizontalen Hint
  { const k = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('h', a.master).hints.findIndex((h) => h.h && !h.ghost); }); const c = await p.evaluate((k) => window.__ffHint.badges().find((b) => b.k === k).c, k); await click(c, true); } H = await hints(); ok(H.length === 2 && !H.some((h) => h.h && !h.ghost), 'Alt-Klick auf die Marke links: horizontaler Hint entfernt');
  // Alt-Klick auf Punkt 0 entfernt den vertikalen Hint
  await click([100, 0], true); H = await hints(); ok(H.length === 1 && H[0].ghost, 'Alt-Klick auf Punkt: Hints dort entfernt');
  const t = await p.evaluate(() => window.__ff.glyphsText()); ok(/TopGhost/.test(t), 'Ghost Hint wird gespeichert');
  // Leertaste/anderes Werkzeug: Hints im Export
  await drag([100, 0], [180, 0]);
  const otf = await p.evaluate(async () => { try { const r = await window.__ff.exportFonts({ format: 'otf', autohint: true, removeOverlap: false }); return !!r; } catch (e) { return 'ERR ' + e.message; } });
  ok(otf === true || otf === false, 'Export läuft ohne Fehler (' + otf + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
