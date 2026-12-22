// Filter › Offset Curve: Keep Compatible (gleiche Punktzahl, keine Überlappungs-Entfernung) und Cap Style beim Make Stroke
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  const n0 = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return L.paths.map((P) => P.pts.length); });
  const xs0 = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const x = L.paths[0].pts.map((q) => q.a[0]); return [Math.min(...x), Math.max(...x)]; });
  await p.evaluate(() => { window.__ff.runCmd('fOffset'); }); await sleep(250);
  await p.evaluate(() => { const S = document.getElementById('ocS'); if (S.checked) S.click(); const k = document.getElementById('ocK'); if (!k.checked) k.click(); const h = document.getElementById('ocH'); h.value = 10; h.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  await p.click('#dlgBtns [data-i="1"]'); await sleep(250);
  const r = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const x = L.paths[0].pts.map((q) => q.a[0]); return { n: L.paths.map((P) => P.pts.length), xs: [Math.min(...x), Math.max(...x)] }; });
  chk(JSON.stringify(r.n) === JSON.stringify(n0), 'Keep Compatible: gleiche Punktzahl ' + JSON.stringify(n0) + ' → ' + JSON.stringify(r.n));
  chk(r.xs[1] - r.xs[0] > xs0[1] - xs0[0] + 15, 'Umriss ist breiter geworden ' + JSON.stringify(xs0) + ' → ' + JSON.stringify(r.xs));
  chk(await p.evaluate(() => { window.__ff.runCmd('fOffset'); return true; }), 'Dialog erneut'); await sleep(250);
  chk(await p.evaluate(() => { const c = document.getElementById('ocC'); return !!c && c.options.length === 5 && c.disabled; }), 'Cap Style mit 5 Arten (Glyphs 4 inkl. Aligned to Axis), nur bei Make Stroke aktiv');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(100);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
