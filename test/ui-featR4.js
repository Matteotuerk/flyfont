// Strang Features, Bedien-Abgleich Runde 4: Export All über alle offenen Schriften (C90)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.keyboard.down('Control'); await p.keyboard.press('n'); await p.keyboard.up('Control'); await sleep(300);
  const r = await p.evaluate(async () => { const dl = []; const a = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { dl.push(this.download); };
    window.__ff.runCmd('exportAll'); for (let i = 0; i < 80 && new Set(dl.map((x) => String(x).split('-')[0])).size < 2; i++) await new Promise((res) => setTimeout(res, 250)); HTMLAnchorElement.prototype.click = a; return { dl, cur: window.__ff.app.fileName }; });
  ok(new Set(r.dl.map((x) => String(x).split('-')[0])).size >= 2 && r.cur === 'Untitled.glyphs', 'Export All exportiert beide offenen Schriften, aktives Dokument bleibt (' + [...new Set(r.dl.map((x) => String(x).split('-')[0]))].join(', ') + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
