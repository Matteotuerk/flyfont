// Metrik-Schlüssel wie Glyphs: „n“ ohne =, „=|“ (Gegenseite), „=H@200“ (auf Höhe gemessen), veraltete Schlüssel rot
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.settings.showMetrics = true; window.__ff.app.settings.infoBox = false; window.__ff.openEdit(['A'], false); }); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // A: Dreieck-Testform: unten breit, oben schmal
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: true, pts: [q(50, 0), q(550, 0), q(350, 400), q(250, 400)] }]; L.components = []; L.width = 600; window.__ff.changed(); }); await sleep(100);
  const side = (k) => p.evaluate((k) => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const b = a.font.bounds('A', a.master); return Math.round(k === 'lsb' ? b.xMin : L.width - b.xMax); }, k);
  const put = async (id, v) => { await p.evaluate((id, v) => { const el = document.getElementById(id); el.focus(); el.value = v; el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.blur(); }, id, v); await sleep(150); };
  const H = await p.evaluate(() => { const a = window.__ff.app; const b = a.font.bounds('n', a.master); return Math.round(b.xMin); });
  await put('mb_lsb', 'n'); chk(await side('lsb') === H, '„n“ ohne = wirkt wie =n: ' + (await side('lsb')) + ' / ' + H);
  await put('mb_rsb', '=|'); chk(await side('rsb') === await side('lsb'), '„=|“ = Gegenseite (zentriert)');
  const l0 = await side('lsb'); await put('mb_lsb', '=A@200'); const l200 = await side('lsb'); chk(l200 === l0 + 100, '„=A@200“ misst auf Höhe 200: ' + l200);
  const v = await p.$eval('#mb_lsb', (e) => e.value); chk(v === '=A@200 (' + (l0 + 100) + ')', 'Anzeige ' + v);
  // veraltet machen: Form verschieben, Schlüssel bleibt
  await p.evaluate(() => { const a = window.__ff.app; a.font.glyph('A').keys = { lsb: '=n' }; const L = a.font.layer('A', a.master); for (const P of L.paths) for (const q of P.pts) { q.a[0] += 30; q.l[0] += 30; q.r[0] += 30; } window.__ff.changed(); }); await sleep(150);
  chk(await p.$eval('#mb_lsb', (e) => e.classList.contains('stale')), 'veralteter Schlüssel rot markiert');
  await p.evaluate(() => window.__ff.runCmd('updateMetrics')); await sleep(150);
  chk(await p.$eval('#mb_lsb', (e) => !e.classList.contains('stale')), 'nach Update Metrics nicht mehr rot');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
