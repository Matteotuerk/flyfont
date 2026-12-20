// Umschalt-Ziehen: Punkt bewegt sich nur waagrecht oder senkrecht; Umschalt-Ziehen eines schon gewählten Punkts geht
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  const get = () => p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[0].a.slice(); });
  const scr = () => p.evaluate(() => { const a = window.__ff.app; return window.__ff.screenOf(a.font.layer('A', a.master).paths[0].pts[0].a); });
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  for (const pre of [false, true]) {
    const a0 = await get(); const s = await scr();
    if (pre) { await p.mouse.click(s[0], s[1]); await sleep(100); }
    await p.keyboard.down('Shift'); await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s[0] + 40, s[1] - 15, { steps: 6 }); await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100);
    const a1 = await get(); chk(a1[1] === a0[1] && a1[0] !== a0[0], (pre ? 'schon gewählt: ' : '') + 'Umschalt-Ziehen nur waagrecht ' + JSON.stringify([a0, a1]));
  }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
