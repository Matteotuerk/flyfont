// File › Import › Symbol Template (SVG): Vorlage aus File › Export Symbol Template wieder einlesen → gleiche Umrisse und Breiten je Master
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const svg = await p.evaluate(() => { const map = window.__ffsym.guessMasters(); window.__map = map; return window.__ffsym.symbolSVG('n', map); });
  fs.writeFileSync('/tmp/ffshots/n-symbol.svg', svg);
  const [fc] = await Promise.all([p.waitForFileChooser(), p.evaluate(() => { window.__ff.runCmd('importSymbolTemplate'); })]); await fc.accept(['/tmp/ffshots/n-symbol.svg']); await sleep(400);
  await p.evaluate(() => { document.getElementById('sfiN').value = 'n.sym'; }); await p.click('#dlgBtns [data-i="1"]'); await sleep(400);
  const cmp = await p.evaluate(() => { const f = window.__ff.app.font; const out = {}; for (const m of f.masters) { const A = f.layer('n', m), B = f.layer('n.sym', m); if (!B) { out[m] = 'fehlt'; continue; }
      const bb = (L) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const P of f.flatPaths(L === A ? 'n' : 'n.sym', m)) for (const q of P.pts) { x0 = Math.min(x0, q.a[0]); y0 = Math.min(y0, q.a[1]); x1 = Math.max(x1, q.a[0]); y1 = Math.max(y1, q.a[1]); } return [x0, y0, x1, y1].map((v) => Math.round(v)); };
      const ar = (P) => { let s = 0; const n = P.pts.length; for (let i = 0; i < n; i++) { const a = P.pts[i].a, c = P.pts[(i + 1) % n].a; s += a[0] * c[1] - c[0] * a[1]; } return Math.sign(s); };
      out[m] = { w: [A.width, B.width], a: bb(A), b: bb(B), dir: [f.flatPaths('n', m).map(ar).join(), f.flatPaths('n.sym', m).map(ar).join()] }; } return out; });
  console.log(JSON.stringify(cmp));
  const vals = Object.values(cmp); chk(vals.filter((x) => x !== 'fehlt').length >= 2, 'Master aus der Vorlage gefüllt');
  chk(vals.every((x) => x === 'fehlt' || (Math.abs(x.w[0] - x.w[1]) <= 1 && x.a.every((v, i) => Math.abs(v - x.b[i]) <= 1) && x.dir[0] === x.dir[1])), 'Umrisse, Breiten und Pfadrichtung wie im Original (±1)');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
