// Rechtsklick › Close Path Smoothly: Endgriffe gespiegelt, Pfad geschlossen, rückgängig machbar
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts: [{ a: [100, 0], l: [100, 0], r: [100, 100] }, { a: [300, 300], l: [200, 300], r: [400, 300], smooth: true }, { a: [500, 0], l: [500, 100], r: [500, 0] }] }]; a.sel.clear(); a.sel.add('n:0:2'); window.__ff.changed(); }); await sleep(100);
  const s = await p.evaluate(() => window.__ff.screenOf([500, 0]));
  await p.mouse.click(s[0], s[1], { button: 'right' }); await sleep(200);
  const item = await p.$$eval('#ctxMenu .mi', (els) => els.findIndex((e) => /Close Path Smoothly/.test(e.textContent)));
  chk(item >= 0, 'Eintrag im Rechtsklick-Menü');
  const items = await p.$$('#ctxMenu .mi'); if (item >= 0) await items[item].click(); await sleep(150);
  const P = await p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master).paths[0])); });
  chk(P.closed, 'Pfad geschlossen');
  chk(JSON.stringify(P.pts[0].l) === '[100,-100]', 'Anfang: Griff gespiegelt ' + JSON.stringify(P.pts[0].l));
  chk(JSON.stringify(P.pts[2].r) === '[500,-100]', 'Ende: Griff gespiegelt ' + JSON.stringify(P.pts[2].r));
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150);
  chk(await p.evaluate(() => { const a = window.__ff.app; return !a.font.layer('A', a.master).paths[0].closed; }), 'Strg+Z öffnet wieder');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
