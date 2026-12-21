// Markierte Segmente bekommen die blaue Linie entlang der Kontur, auch ohne Maus darüber (juju)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: [[100, 0], [400, 0], [400, 300], [100, 300]].map((q) => ({ a: q, l: q, r: q })) }]; L.components = []; a.sel.clear(); window.__ff.changed(); }); await sleep(100);
  const px = async () => { const sc = await p.evaluate(() => window.__ff.screenOf([100, 150])); return p.evaluate((x, y) => { const c = document.querySelector('#editCanvas'); const r = c.getBoundingClientRect(); const k = c.width / r.width; const d = c.getContext('2d').getImageData(Math.round((x - r.left) * k), Math.round((y - r.top) * k), 1, 1).data; return [d[0], d[1], d[2]]; }, sc[0], sc[1]); };
  await p.mouse.move(5, 400); const before = await px();
  await p.evaluate(() => { window.__ff.runCmd('selectAll'); }); await sleep(150); await p.mouse.move(6, 401); await sleep(100);
  const after = await px();
  chk(after[2] > after[0] + 60 && JSON.stringify(after) !== JSON.stringify(before), 'linke Kante blau nach Alles auswählen: ' + after + ' (vorher ' + before + ')');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
