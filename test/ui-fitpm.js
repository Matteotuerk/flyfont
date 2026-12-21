// Fit Curve −/+ (Handbuch B11): Griffe der gewählten Segmente gleichmäßig länger/kürzer
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['a'], true); window.__ff.app.master = window.__ff.app.font.masters[0]; window.__ff.changed('master'); }); await sleep(250);
  const hl = () => p.evaluate(() => { const L = window.__ff.app.font.layer('a', window.__ff.app.master); let s = 0; for (const P of L.paths) for (const q of P.pts) s += Math.hypot(q.r[0] - q.a[0], q.r[1] - q.a[1]) + Math.hypot(q.l[0] - q.a[0], q.l[1] - q.a[1]); return s; });
  await p.evaluate(() => window.__ff.runCmd('selectAll')); await sleep(100);
  const h0 = await hl();
  const pm = await p.$$('.fitPm'); ok(pm.length === 2, 'zwei Knöpfe −/+ in der Palette');
  if (pm.length === 2) { await p.evaluate(() => document.querySelectorAll('.fitPm')[1].click()); await sleep(150); } else await p.evaluate(() => window.__ff.runCmd('curveRounder'));
  const h1 = await hl(); ok(h1 > h0 + 1, '„+“ verlängert Griffe: ' + Math.round(h0) + ' → ' + Math.round(h1));
  if (pm.length === 2) { await p.evaluate(() => document.querySelectorAll('.fitPm')[0].click()); await sleep(150); } else await p.evaluate(() => window.__ff.runCmd('curveFlatter'));
  const h2 = await hl(); ok(Math.abs(h2 - h0) < 6, '„−“ wieder zurück: ' + Math.round(h2));
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(100); ok(Math.abs(await hl() - h1) < 0.5, 'Undo');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
