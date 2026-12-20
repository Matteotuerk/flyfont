// Auswahlrahmen mit 8 Griffen: Ziehen skaliert die Auswahl (Umschalt proportional), rückgängig machbar
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const setup = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: [[100, 0], [300, 0], [300, 200], [100, 200]].map((v) => ({ a: v, l: v.slice(), r: v.slice() })) }]; a.sel.clear(); for (let i = 0; i < 4; i++) a.sel.add('n:0:' + i); window.__ff.changed(); });
  const pts = () => p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts.map((q) => q.a); });
  await setup(); await sleep(150);
  // rechter mittlerer Griff: Bildschirmposition = rechte Kante + 6.5 px
  const R = await p.evaluate(() => window.__ff.screenOf([300, 100])); const R2 = await p.evaluate(() => window.__ff.screenOf([400, 100]));
  await p.mouse.move(R[0] + 6.5, R[1]); await p.mouse.down(); await p.mouse.move(R2[0] + 6.5, R2[1], { steps: 6 }); await p.mouse.up(); await sleep(150);
  let q = await pts(); chk(q[1][0] === 400 && q[0][0] === 100 && q[2][1] === 200, 'rechts ziehen: nur breiter ' + JSON.stringify(q));
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150);
  q = await pts(); chk(q[1][0] === 300, 'Strg+Z');
  // Ecke oben rechts mit Umschalt: proportional
  const C = await p.evaluate(() => window.__ff.screenOf([300, 200])); const C2 = await p.evaluate(() => window.__ff.screenOf([500, 250]));
  await p.keyboard.down('Shift'); await p.mouse.move(C[0] + 6.5, C[1] - 6.5); await p.mouse.down(); await p.mouse.move(C2[0] + 6.5, C2[1] - 6.5, { steps: 6 }); await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(150);
  q = await pts(); const w = q[1][0] - q[0][0], h = q[2][1] - q[1][1]; chk(Math.abs(w / h - 1) < 0.02 && w > 300, 'Umschalt-Ecke proportional ' + w + '×' + h);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
