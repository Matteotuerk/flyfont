// View › Show Angled Handles: fast waagrechte/senkrechte Griffe und Geraden, doppelte Punkte, Griffe der Länge 0, gekreuzte Griffe
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['h'], false); }); await sleep(150);
  const n = (x, y, l, r) => ({ a: [x, y], l: l || [x, y], r: r || [x, y], smooth: false });
  const set = (paths) => p.evaluate((P) => { const a = window.__ff.app; const L = a.font.layer('h', a.master); L.paths = P; L.components = []; window.__ff.changed('layer'); }, paths);
  const issues = () => p.evaluate(() => { const a = window.__ff.app; return window.__ffAngled.angledIssues(a.font.layer('h', a.master)).map((e) => e.kind + (e.off != null ? ':' + e.off.toFixed(1) : '')); });
  // sauberes Rechteck: nichts
  await set([{ closed: true, pts: [n(0, 0), n(100, 0), n(100, 100), n(0, 100)] }]);
  ok((await issues()).length === 0, 'genaue Geraden: keine Markierung');
  // schiefe Gerade 2° (100 lang, 3.5 hoch), 20° (deutlich schräg = gewollt), 0.05° (unter 0.1)
  await set([{ closed: false, pts: [n(0, 0), n(100, 3.5), n(200, 40), n(10000, 49)] }]);
  let I = await issues(); ok(I.length === 1 && I[0] === 'line:2.0', 'fast waagrechte Gerade 2° markiert, 20° und 0,05° nicht ' + I);
  // Griff fast senkrecht (3°)
  await set([{ closed: false, pts: [n(0, 0, null, [5.24, 100]), n(200, 200, [100, 200])] }]);
  I = await issues(); ok(I.includes('handle:3.0') && I.length === 1, 'fast senkrechter Griff markiert ' + I);
  // Griff Länge 0 (nur einer eingezogen)
  await set([{ closed: false, pts: [n(0, 0, null, [0, 0]), n(200, 200, [100, 200])] }]);
  I = await issues(); ok(I.includes('zero'), 'Griff der Länge 0 markiert ' + I);
  // gekreuzte Griffe
  await set([{ closed: false, pts: [n(0, 0, null, [150, 100]), n(200, 0, [50, 100])] }]);
  I = await issues(); ok(I.includes('cross'), 'gekreuzte Griffe markiert ' + I);
  // doppelter Punkt
  await set([{ closed: true, pts: [n(0, 0), n(100, 0), n(100, 0), n(100, 100)] }]);
  I = await issues(); ok(I.includes('dup'), 'doppelter Punkt markiert ' + I);
  // Menü-Schalter, zeichnet ohne Fehler
  ok(await p.evaluate(() => !window.__ff.app.settings.showAngled), 'aus als Standard');
  await p.evaluate(() => window.__ff.runCmd('showAngled')); await sleep(120);
  ok(await p.evaluate(() => !!window.__ff.app.settings.showAngled), 'View › Show Angled Handles schaltet ein');
  await set([{ closed: false, pts: [n(0, 0), n(300, 8)] }]); await sleep(120);
  const pink = await p.evaluate(() => { const c = document.getElementById('editCanvas'); const x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 140 && d[i + 2] > 120 && d[i + 2] < 190) k++; return k; });
  ok(pink > 20, 'Markierung wird gezeichnet (' + pink + ' rosa Pixel)');
  await p.evaluate(() => window.__ff.runCmd('showAngled')); await sleep(60);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
