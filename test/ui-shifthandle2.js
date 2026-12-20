// Umschalt erst nach dem Ziehen drücken, ohne Maus zu bewegen: Griff springt sofort
// Umschalt beim Griff-Ziehen: Griff rastet waagrecht oder senkrecht zum Punkt ein, Gegengriff folgt bei rundem Punkt
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  for (const [dx, dy, want] of [[60, -20, 'h'], [10, -90, 'v']]) {
    await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts: [{ a: [100, 100], l: [100, 100], r: [100, 100] }, { a: [300, 300], l: [230, 270], r: [370, 330], smooth: true }, { a: [500, 100], l: [500, 100], r: [500, 100] }] }]; a.sel.clear(); window.__ff.changed(); }); await sleep(100);
    const s = await p.evaluate(() => window.__ff.screenOf([370, 330]));
    await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s[0] + dx, s[1] + dy, { steps: 5 }); await p.keyboard.down('Shift'); await sleep(50); await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100);
    const q = await p.evaluate(() => { const a = window.__ff.app; const q = a.font.layer('A', a.master).paths[0].pts[1]; return [q.a, q.l, q.r]; });
    const okDir = want === 'h' ? q[2][1] === 300 && q[1][1] === 300 : q[2][0] === 300 && q[1][0] === 300;
    chk(okDir, (want === 'h' ? 'waagrecht' : 'senkrecht') + ' eingerastet, Gegengriff folgt ' + JSON.stringify(q));
  }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
