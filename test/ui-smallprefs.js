// Rechteck per Klick mit Maßen, Punktgröße, Startfenster-Schalter, Vorschau-Leiste ziehbar, ¶ am Zeilenende
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  chk(await p.$('#wcStartup') != null, 'Startfenster hat „Show this window on startup“');
  await p.click('#wcStartup'); chk(await p.evaluate(() => window.__ff.app.settings.welcomeOnStart === false), 'Schalter wird gemerkt');
  await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['A'], false); window.__ff.setTool('shape'); window.__ff.app.font.project.gridSpacing = 1; }); await sleep(300);
  const n0 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths.length; });
  const sc = await p.evaluate(() => window.__ff.screenOf([50, 50])); await p.mouse.click(sc[0], sc[1]); await sleep(200);
  chk(await p.$eval('#dialog', (e) => !e.hidden), 'Klick öffnet Maß-Dialog');
  await p.evaluate(() => { document.getElementById('shW').value = 120; document.getElementById('shH').value = 80; }); await p.keyboard.press('Enter'); await sleep(150);
  const bb = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const P = L.paths[L.paths.length - 1]; const xs = P.pts.map((q) => q.a[0]), ys = P.pts.map((q) => q.a[1]); return [L.paths.length, Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; });
  chk(bb[0] === n0 + 1 && bb[3] === 120 && bb[4] === 80, 'Rechteck 120 × 80 am Klickpunkt: ' + bb.join(','));
  await p.evaluate(() => window.__ff.runCmd('undo')); chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths.length; }) === n0, 'Rückgängig');
  // Punktgröße
  await p.evaluate(() => { window.__ff.app.settings.nodeSize = 150; window.__ff.changed('view'); }); await sleep(100); chk(!errs.length, 'Punktgröße 150 % ohne Fehler');
  // Vorschau-Leiste ziehen
  await p.evaluate(() => { if (document.getElementById('previewStrip').hidden) window.__ff.runCmd('togglePreview'); }); await sleep(300);
  const g = await p.$eval('#pvGrip', (e) => { const r = e.getBoundingClientRect(); return [r.left + 200, r.top + 3]; });
  const h0 = await p.$eval('#previewStrip', (e) => e.getBoundingClientRect().height);
  await p.mouse.move(g[0], g[1]); await p.mouse.down(); await p.mouse.move(g[0], g[1] - 100, { steps: 5 }); await p.mouse.up(); await sleep(100);
  const h1 = await p.$eval('#previewStrip', (e) => e.getBoundingClientRect().height);
  chk(Math.abs(h1 - h0 - 100) < 3 && await p.evaluate(() => window.__ff.app.settings.previewH) === Math.round(h1), 'Vorschau-Leiste 100 px höher gezogen: ' + h0 + ' → ' + h1);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
