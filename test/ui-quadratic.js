// Path › Other › Convert to Quadratic / Cubic in der Oberfläche
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['a'], true); }); await sleep(250);
  const n0 = await p.evaluate(() => window.__ff.app.font.glyph('a').layers[window.__ff.app.master].paths.reduce((s, P) => s + P.pts.length, 0));
  await p.evaluate(() => window.__ff.runCmd('toQuadratic')); await sleep(200);
  const r = await p.evaluate(() => { const L = window.__ff.app.font.glyph('a').layers[window.__ff.app.master]; return [L.paths.every((P) => P.quad), L.paths.reduce((s, P) => s + P.pts.length, 0), /q/.test(window.__ff.glyphsText().split('glyphname = a;')[1].split('glyphname')[0].match(/,q\)|,qs\)|q\)/) || '')]; });
  ok(r[0] && r[1] > n0, 'Convert to Quadratic: Pfade quadratisch, Punkte ' + n0 + ' → ' + r[1]);
  ok(r[2], '.glyphs enthält q-Knoten');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150);
  ok(await p.evaluate(() => !window.__ff.app.font.glyph('a').layers[window.__ff.app.master].paths.some((P) => P.quad)), 'Strg+Z macht es rückgängig');
  await p.evaluate(() => { window.__ff.runCmd('toQuadratic'); window.__ff.runCmd('toCubic'); }); await sleep(200);
  ok(await p.evaluate(() => !window.__ff.app.font.glyph('a').layers[window.__ff.app.master].paths.some((P) => P.quad)), 'Convert to Cubic: wieder kubisch');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
