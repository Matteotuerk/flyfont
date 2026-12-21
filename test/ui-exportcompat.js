// Export: inkompatible exportierte Glyphen blockieren Instanzen/VF auch ohne Parameter (Handbuch E26)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const run = (mid) => p.evaluate(async (mid) => { const ms = window.__ff.app.font.project.masters; const loc = mid ? (+ms[0].loc + +ms[1].loc) / 2 : +ms[0].loc;
    try { await window.__ff.exportFonts({ otf: true, instances: [{ name: 'T', loc }] }); return 'ok'; } catch (e) { return 'err:' + e.message; } }, mid);
  ok((await run(true)) === 'ok', 'kompatibel: Export läuft');
  await p.evaluate(() => { const f = window.__ff.app.font; const L = f.layer('A', f.masters[1]); L.paths[0].pts.pop(); f.rev = (f.rev || 0) + 1; window.__ff.changed('font'); }); await sleep(150);
  const r = await run(true); ok(/not compatible/.test(r) && /\bA\b/.test(r), 'inkompatibles A blockiert Zwischen-Instanz: ' + r.slice(0, 120));
  ok((await run(false)) === 'ok', 'Instanz genau auf einem Master wird weiter exportiert');
  await p.evaluate(() => { window.__ff.app.font.glyph('A').export = false; window.__ff.changed('font'); }); await sleep(100);
  ok((await run(true)) === 'ok', 'nicht exportierte Glyphe blockiert nicht');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
