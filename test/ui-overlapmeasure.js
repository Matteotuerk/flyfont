// Messen wie Glyphs: Kanten in überlappenden Formen zählen nicht (hellgrau)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const r = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const sq = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false })) });
    L.paths = [sq(100, 0, 300, 400), sq(250, 0, 450, 400)]; L.components = []; window.__ff.changed('layer');
    const fp = a.font.flatPaths('a', a.master); const M = window.__ffMeasure; const xs = M.crossings(fp, 200); return { all: xs.map(Math.round), so: M.splitOverlap(fp, 200, xs) }; });
  chk(JSON.stringify(r.all) === '[100,250,300,450]' && JSON.stringify(r.so.xs.map(Math.round)) === '[100,450]' && JSON.stringify(r.so.gray.map(Math.round)) === '[250,300]', 'Messlinie: innere Kanten 250/300 grau, gemessen 100–450 ' + JSON.stringify(r));
  // Messlinie zeichnen ohne Fehler
  await p.evaluate(() => { const a = window.__ff.app; a.settings.showMeasure = true; a.settings.measureY = 200; window.__ff.setTool('text'); window.__ff.changed('view'); }); await sleep(200);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
