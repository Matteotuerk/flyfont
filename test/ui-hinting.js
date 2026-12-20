// Hinting: Ghost Hints (anlegen, speichern/laden, Export), View › Show Hints, Window › Hinting Preview
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['a', 'n', 'h'], false)); await sleep(300);
  let ok = true; p.setDefaultTimeout(10000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // höchsten Punkt von n wählen
  const top = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); let best = null; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (!best || q.a[1] > best[2]) best = [ci, i, q.a[1]]; })); a.sel.clear(); a.sel.add('n:' + best[0] + ':' + best[1]); window.__ff.changed(); return best; });
  await p.evaluate(() => { window.__ff.runCmd('addGhostHint'); }); await sleep(200);
  const h = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).hints; }); chk(h && h.some((x) => x.ghost === 'top'), 'Ghost Hint oben angelegt ' + JSON.stringify(h));
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/type = TopGhost;/.test(txt), 'Datei enthält TopGhost');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300); await p.evaluate(() => window.__ff.openEdit(['a', 'n', 'h'], false)); await sleep(250);
  const h2 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).hints; }); chk(JSON.stringify(h2) === JSON.stringify(h), 'Wieder geladen gleich');
  await p.evaluate(() => { window.__ff.runCmd('flipGhostHint'); }); await sleep(150);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).hints.some((x) => x.ghost === 'bottom'); }), 'Flip: unten');
  const ex = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true }); return r.files.length; }); chk(ex >= 1, 'Export mit Ghost Hint');
  // Show Hints
  const s0 = await p.evaluate(() => window.__ff.app.settings.showHints !== false); await p.evaluate(() => { window.__ff.runCmd('showHints'); }); await sleep(100);
  chk(await p.evaluate(() => window.__ff.app.settings.showHints !== false) !== s0, 'View › Show Hints schaltet um'); await p.evaluate(() => { window.__ff.runCmd('showHints'); });
  // Hinting Preview
  await p.evaluate(() => { window.__ff.runCmd('hintingPreview'); }); await sleep(1500);
  chk(await p.$$eval('#hpA .hpLine', (x) => x.length) === 13, 'Wasserfall mit 13 Größen');
  const ink = await p.evaluate(() => ['#hpCA', '#hpCB'].map((id) => { const c = document.querySelector(id); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) n++; return n; }));
  chk(ink[0] > 50 && ink[1] > 50, 'Pixel-Ansicht zeigt Schrift ' + JSON.stringify(ink));
  await p.screenshot({ path: '/tmp/ffshots/hinting-preview.png' });
  await p.click('#dlgBtns [data-i="0"]'); await sleep(100);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
