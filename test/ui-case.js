// Change Case (Seitenleiste) und Abstand/Winkel zwischen zwei gewählten Punkten
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => window.__ff.openEdit(['a', 'adieresis', 'a.sc', 'h'], false)); await sleep(300);
  chk(!!(await p.$('[data-pal="case"] [data-cmd="caseUpper"]')), 'Change-Case-Palette da');
  const txt = () => p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.join(' '));
  await p.click('[data-cmd="caseUpper"]'); await sleep(100); chk((await txt()) === 'A Adieresis a.sc H', 'Uppercase: ' + await txt());
  await p.click('[data-cmd="caseLower"]'); await sleep(100); chk((await txt()) === 'a adieresis a.sc h', 'Lowercase: ' + await txt());
  await p.click('[data-cmd="caseTitle"]'); await sleep(100); chk((await txt()).startsWith('A adieresis'), 'Title: ' + await txt());
  await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; t.active = 0; const L = a.font.layer(t.text[0], a.master); L.paths = [{ closed: true, pts: [[0, 0], [100, 0], [100, 100], [0, 100]].map((v) => ({ a: v, l: v.slice(), r: v.slice() })) }]; a.sel.clear(); a.sel.add('n:0:0'); a.sel.add('n:0:2'); window.__ff.changed(); }); await sleep(150);
  await p.screenshot({ path: '/tmp/ffshots/dist.png' });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
