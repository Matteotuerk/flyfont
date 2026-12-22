// Handbuch A177/A310: Cursive Attachment – bei Rechts-nach-links hängt „entry“ der nächsten Glyphe am „exit“ der vorigen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const r = await p.evaluate(() => { const ff = window.__ff, a = ff.app; ff.openEdit(['a', 'n'], false); const t = a.tabs[a.tab];
    const La = a.font.layer('a', a.master), Ln = a.font.layer('n', a.master);
    La.anchors = (La.anchors || []).filter((x) => !/entry|exit/.test(x.name)).concat([{ name: 'exit', x: 20, y: 100 }]);
    Ln.anchors = (Ln.anchors || []).filter((x) => !/entry|exit/.test(x.name)).concat([{ name: 'entry', x: Ln.width - 30, y: 60 }]);
    const off = ff.layout(t).filter((x) => !x.nl).map((x) => [x.x, x.y]);
    t.rtl = true; const it = ff.layout(t).filter((x) => !x.nl); t.rtl = false;
    const A = it[0], B = it[1]; return { exitScreen: [A.x + 20, A.y + 100], entryScreen: [B.x + Ln.width - 30, B.y + 60], off }; });
  chk(r.exitScreen[0] === r.entryScreen[0] && r.exitScreen[1] === r.entryScreen[1], 'RTL: entry von n liegt auf exit von a ' + JSON.stringify(r));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'ok   alle' : 'FEHLER gesamt'); process.exit(ok ? 0 : 1);
})();
