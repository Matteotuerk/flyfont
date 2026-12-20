// Ausrichten wie Glyphs: Komponenten/ganze Pfade als Ganzes, Teilauswahl Punkt für Punkt
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const sq = (x0, y0, w, h) => [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]].map((v) => ({ a: v, l: v.slice(), r: v.slice() }));
  await p.evaluate((a1, a2) => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: a1 }, { closed: true, pts: a2 }]; a.sel.clear(); for (let c = 0; c < 2; c++) for (let i = 0; i < 4; i++) a.sel.add('n:' + c + ':' + i); window.__ff.changed(); }, sq(0, 0, 400, 100), sq(50, 200, 100, 100));
  await p.evaluate(() => window.__ff.runCmd('alignCenterX')); await sleep(100);
  const r = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths.map((P) => P.pts.map((q) => q.a[0])); });
  chk(JSON.stringify(r[1]) === '[150,250,250,150]' && JSON.stringify(r[0]) === '[0,400,400,0]', 'zwei Pfade: kleiner Pfad als Ganzes zur Mitte ' + JSON.stringify(r));
  // Teilauswahl: zwei Punkte eines Pfads → Punkte auf eine Linie
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:0'); a.sel.add('n:0:1'); window.__ff.changed(); });
  await p.evaluate(() => window.__ff.runCmd('alignLeft')); await sleep(100);
  const r2 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts.map((q) => q.a[0]); });
  chk(r2[0] === 0 && r2[1] === 0, 'Teilauswahl: Punkte links bündig ' + JSON.stringify(r2));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
