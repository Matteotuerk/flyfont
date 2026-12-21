// Handbuch E34: in „Master übereinander“ Formzentrum auf eine andere Form ziehen = Formen tauschen (rückgängig machbar)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const nm = await p.evaluate(() => { const f = window.__ff.app.font; const g = f.glyphs.find((g) => f.masters.every((m) => g.layers[m] && g.layers[m].paths.length >= 2 && !g.layers[m].components.length)); return g && g.name; });
  ok(!!nm, 'Glyphe mit 2+ Formen: ' + nm);
  await p.evaluate((n) => { window.__ff.openEdit([n], true); window.__ff.setTool && window.__ff.setTool('select'); window.__ff.app.settings.showMasters = true; window.__ff.changed('all'); }, nm); await sleep(250);
  const sig = () => p.evaluate((n) => JSON.stringify(window.__ff.app.font.glyph(n).layers[window.__ff.app.master].paths.map((P) => P.pts[0].a)), nm);
  const s0 = await sig(); const cs = await p.evaluate(() => window.__ffShape.centersOnScreen());
  await p.mouse.move(cs[0][0], cs[0][1]); await p.mouse.down(); await p.mouse.move((cs[0][0] + cs[1][0]) / 2, (cs[0][1] + cs[1][1]) / 2, { steps: 4 }); await p.mouse.move(cs[1][0], cs[1][1], { steps: 4 }); await sleep(50);
  await p.mouse.up(); await sleep(150);
  const s1 = await sig(); const A = JSON.parse(s0), B = JSON.parse(s1);
  ok(JSON.stringify(B[0]) === JSON.stringify(A[1]) && JSON.stringify(B[1]) === JSON.stringify(A[0]), 'Formen 1 und 2 getauscht');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150);
  ok(await sig() === s0, 'Strg+Z stellt die Reihenfolge wieder her');
  // ohne „Master übereinander“: normales Ziehen, kein Tausch
  await p.evaluate(() => { window.__ff.app.settings.showMasters = false; window.__ff.changed('all'); }); await sleep(100);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
