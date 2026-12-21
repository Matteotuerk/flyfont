// Lock Path, Focus on Selected Path, Lock Glyph (wie Glyphs) – gesperrte Pfade bleiben beim Speichern erhalten
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const sq = (x) => [[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]].map((q) => ({ a: q, l: q, r: q }));
  await p.evaluate((a, c) => { const A = window.__ff.app; const L = A.font.layer('A', A.master); L.paths = [{ closed: true, pts: a }, { closed: true, pts: c }]; L.components = []; A.sel.clear(); A.sel.add('n:0:0'); window.__ff.changed(); }, sq(100), sq(300)); await sleep(100);
  await p.evaluate(() => window.__ff.runCmd('lockPath')); await sleep(50);
  const L1 = await p.evaluate(() => { const A = window.__ff.app; window.__ff.runCmd('selectAll'); return { locked: A.font.layer('A', A.master).paths[0].locked, sel: [...A.sel] }; });
  chk(L1.locked && L1.sel.every((k) => !k.startsWith('n:0:')) && L1.sel.filter((k) => k[0] === 'n').length === 4, 'Pfad gesperrt, Strg+A lässt ihn aus: ' + L1.sel.join(' '));
  const sc = await p.evaluate(() => window.__ff.screenOf([100, 0])); await p.mouse.click(sc[0], sc[1]); await sleep(50);
  chk(await p.evaluate(() => ![...window.__ff.app.sel].some((k) => k.startsWith('n:0:'))), 'Klick auf gesperrten Punkt wählt nichts');
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/locked = 1;\s*nodes/.test(txt), 'locked = 1 wird gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300); await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(200);
  chk(await p.evaluate(() => { const A = window.__ff.app; return !!A.font.layer('A', A.master).paths[0].locked; }), 'nach Neuladen noch gesperrt');
  await p.evaluate(() => window.__ff.runCmd('unlockPaths')); chk(await p.evaluate(() => { const A = window.__ff.app; return !A.font.layer('A', A.master).paths[0].locked; }), 'Unlock All Paths');
  // Fokus
  await p.evaluate(() => { const A = window.__ff.app; A.sel.clear(); A.sel.add('n:1:2'); window.__ff.runCmd('focusPath'); window.__ff.runCmd('selectAll'); }); await sleep(50);
  chk(await p.evaluate(() => [...window.__ff.app.sel].filter((k) => k[0] === 'n').every((k) => k.startsWith('n:1:'))), 'Fokus: nur der Pfad wird gewählt');
  await p.evaluate(() => window.__ff.runCmd('clearFocus')); await p.evaluate(() => window.__ff.runCmd('selectAll'));
  chk(await p.evaluate(() => [...window.__ff.app.sel].filter((k) => k[0] === 'n').length === 8), 'Clear Focus: wieder alles');
  // Glyphe sperren
  await p.evaluate(() => window.__ff.runCmd('lockGlyph')); await sleep(50);
  const before = await p.evaluate(() => { const A = window.__ff.app; return JSON.stringify(A.font.layer('A', A.master).paths); });
  await p.evaluate(() => { const A = window.__ff.app; A.sel.clear(); A.sel.add('n:0:0'); window.__ff.runCmd('reverse'); }); await sleep(50);
  const sc2 = await p.evaluate(() => window.__ff.screenOf([300, 0])); await p.mouse.move(sc2[0], sc2[1]); await p.mouse.down(); await p.mouse.move(sc2[0] + 40, sc2[1], { steps: 4 }); await p.mouse.up(); await sleep(50);
  const after = await p.evaluate(() => { const A = window.__ff.app; return JSON.stringify(A.font.layer('A', A.master).paths); });
  chk(before === after, 'gesperrte Glyphe: Befehl und Ziehen ändern nichts');
  const t2 = await p.evaluate(() => window.__ff.glyphsText()); { const i = t2.indexOf('glyphname = A;'); const j = t2.indexOf('glyphname = ', i + 5); chk(t2.slice(i, j).includes('locked = 1;'), 'Glyphe locked wird gespeichert'); }
  await p.evaluate(() => window.__ff.runCmd('lockGlyph')); chk(await p.evaluate(() => !(window.__ff.app.font.glyph('A').extra || {}).locked), 'Unlock Glyph');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
