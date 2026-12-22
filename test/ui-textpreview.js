// Window › Text Preview (schwebend, Text/Größe/Master) und Path › Add Selection to Background
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => window.__ff.runCmd('textPreview')); await sleep(200);
  chk(await p.evaluate(() => { const w = document.querySelector('#textPreviewWin'); return w && !w.hidden; }), 'Text Preview öffnet');
  await p.evaluate(() => { const i = document.querySelector('#tpText'); i.value = 'hamn'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  const { inkOf } = require('./_inkB.js'); /* Text steht im Textfeld (eigene Schrift) bzw. bei All Masters auf der Zeichenfläche */ const ink = async () => { await sleep(700); return (await inkOf(p, '#textPreviewWin .tpBody')).k; };
  const i1 = await ink(); chk(i1 > 50, 'Text wird gezeichnet ' + i1);
  await p.evaluate(() => { const i = document.querySelector('#tpSize'); i.value = 120; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  const i2 = await ink(); chk(i2 > i1 * 2, 'größer = mehr Fläche ' + i2);
  const nm = await p.evaluate(() => window.__ff.app.font.masters.length);
  /* All Masters: Zeichenfläche mit einer Zeile je Master unter dem kleinen Textfeld */
  const cvInk = () => p.evaluate(() => { const c = document.querySelector('#tpCanvas'); if (c.style.display === 'none') return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 100) n++; return n; });
  await p.evaluate(() => { const s = document.querySelector('#tpMaster'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  await p.evaluate(() => { const s = document.querySelector('#tpMaster'); s.value = '*'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  const all3 = await cvInk(); await p.evaluate((n) => { window.__ff.app.font.masters.slice(1).forEach(() => {}); }); 
  chk(nm < 2 || (all3 > 0 && await p.evaluate(() => { const c = document.querySelector('#tpCanvas'); return c.height / (window.devicePixelRatio || 1) > 120 * 1.15 * 2.5; })), 'All Masters zeigt mehrere Zeilen (' + nm + ' Master, Fläche ' + all3 + ')');
  await p.evaluate(() => { window.__ff.changed('font'); }); await sleep(150);
  chk(await p.evaluate(() => !document.querySelector('#textPreviewWin').hidden), 'bleibt offen bei Änderungen');
  await p.evaluate(() => window.__ff.runCmd('textPreview')); await sleep(100);
  chk(await p.evaluate(() => document.querySelector('#textPreviewWin').hidden), 'nochmal = schließen');
  // Add Selection to Background
  await p.evaluate(() => { window.__ff.openEdit(['n'], false); const L = window.__ff.app.font.layer('n', window.__ff.app.master); L.background = { paths: [{ closed: true, pts: [{ a: [0, 0], l: [0, 0], r: [0, 0] }, { a: [10, 0], l: [10, 0], r: [10, 0] }, { a: [10, 10], l: [10, 10], r: [10, 10] }] }], components: [], anchors: [] }; window.__ff.changed('layer'); }); await sleep(100);
  const nP = await p.evaluate(() => window.__ff.app.font.flatPaths('n', window.__ff.app.master).length);
  await p.evaluate(() => window.__ff.runCmd('bgAdd')); await sleep(150);
  chk(await p.evaluate((nP) => window.__ff.app.font.layer('n', window.__ff.app.master).background.paths.length === 1 + nP, nP), 'Add Selection to Background behält vorhandenen Hintergrund');
  await p.evaluate(() => window.__ff.runCmd('bgCopy')); await sleep(150);
  chk(await p.evaluate((nP) => window.__ff.app.font.layer('n', window.__ff.app.master).background.paths.length === nP, nP), 'Selection to Background ersetzt');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
