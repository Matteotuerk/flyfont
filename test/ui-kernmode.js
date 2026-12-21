// Kerning-Modus je Tab: an / aus / gesperrt (Knopf unten), Kürzel passend gesperrt
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['n', 'n'], false); window.__ff.setTool('text'); const a = window.__ff.app; const t = a.tabs[a.tab]; t.cursor = 1; t.active = 1; window.__ff.changed('text'); }); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const kern = () => p.evaluate(() => { const a = window.__ff.app; const k = (a.font.project.kerning || {})[a.master] || a.font.kerning || {}; return JSON.stringify(k).length; });
  const rsb = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('n', a.master); const b = a.font.bounds('n', a.master); return Math.round(L.width - b.xMax); });
  chk((await p.$eval('#btnKernMode', (e) => e.textContent)) === 'Kerning', 'Knopf zeigt Kerning (an)');
  await p.click('#btnKernMode'); await sleep(100);
  chk((await p.$eval('#btnKernMode', (e) => e.textContent)) === 'Kerning off', 'Klick: aus');
  const k0 = await p.evaluate(() => JSON.stringify(window.__ff.app.font.kerning || window.__ff.app.font.project.kerning || {}));
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('ArrowLeft'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(100);
  const k1 = await p.evaluate(() => JSON.stringify(window.__ff.app.font.kerning || window.__ff.app.font.project.kerning || {}));
  chk(k0 === k1, 'aus: Kerning-Kürzel ändert nichts');
  await p.click('#btnKernMode'); await sleep(100);
  chk((await p.$eval('#btnKernMode', (e) => e.textContent)) === 'Kerning locked', 'Klick: gesperrt');
  const r0 = await rsb(); await p.keyboard.down('Control'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Control'); await sleep(100);
  chk(await rsb() === r0, 'gesperrt: Spacing-Kürzel ändert nichts');
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('ArrowLeft'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(100);
  const k2 = await p.evaluate(() => JSON.stringify(window.__ff.app.font.kerning || window.__ff.app.font.project.kerning || {}));
  chk(k2 !== k1, 'gesperrt: Kerning-Kürzel wirkt');
  await p.click('#btnKernMode'); await sleep(100); chk((await p.$eval('#btnKernMode', (e) => e.textContent)) === 'Kerning', 'Klick: wieder an');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
