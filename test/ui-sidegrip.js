// Seitenleiste in der Edit-Ansicht breiter/schmaler ziehen, Breite bleibt gemerkt; Übersicht ohne Werkzeugleiste
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  chk(await p.evaluate(() => document.getElementById('tools').offsetParent === null), 'Übersicht: Werkzeugleiste ausgeblendet');
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  chk(await p.evaluate(() => document.getElementById('tools').offsetParent !== null), 'Edit: Werkzeugleiste da');
  const w0 = await p.evaluate(() => document.getElementById('sidebar').getBoundingClientRect().width);
  const g = await p.evaluate(() => { const r = document.getElementById('sideGrip').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await p.mouse.move(g[0], g[1]); await p.mouse.down(); await p.mouse.move(g[0] - 80, g[1], { steps: 5 }); await p.mouse.up(); await sleep(150);
  const w1 = await p.evaluate(() => document.getElementById('sidebar').getBoundingClientRect().width); chk(Math.abs(w1 - w0 - 80) < 2, 'breiter gezogen ' + w0 + ' → ' + w1);
  // Auswahlrahmen-Griffe: Pfeil-Cursor
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); a.sel.clear(); L.paths.forEach((P, ci) => P.pts.forEach((q, i) => a.sel.add('n:' + ci + ':' + i))); window.__ff.changed(); }); await sleep(200);
  const bh = await p.evaluate(() => { const L = window.__ff.app.font.layer('A', window.__ff.app.master); let x0 = 1e9, y0 = 1e9; for (const P of L.paths) for (const q of P.pts) { x0 = Math.min(x0, q.a[0]); y0 = Math.min(y0, q.a[1]); } const s = window.__ff.screenOf([x0, y0]); return [s[0] - 6.5, s[1] + 6.5]; });
  await p.mouse.move(bh[0], bh[1]); await sleep(100); const cur = await p.evaluate(() => document.getElementById('editCanvas').style.cursor); chk(cur === 'nesw-resize', 'Pfeil-Cursor am Eckgriff: ' + cur);
  await p.reload(); await sleep(400); const w2 = await p.evaluate(() => JSON.parse(localStorage.getItem('flyfont-settings')).sideW); chk(Math.abs(w2 - w1) < 2, 'Breite gemerkt ' + w2);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
