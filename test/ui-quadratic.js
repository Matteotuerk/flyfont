// Path › Other › Convert to Quadratic / Cubic in der Oberfläche
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['a'], true); }); await sleep(250);
  const n0 = await p.evaluate(() => window.__ff.app.font.glyph('a').layers[window.__ff.app.master].paths.reduce((s, P) => s + P.pts.length, 0));
  await p.evaluate(() => window.__ff.runCmd('toQuadratic')); await sleep(200);
  const r = await p.evaluate(() => { const L = window.__ff.app.font.glyph('a').layers[window.__ff.app.master]; return [L.paths.every((P) => P.quad), L.paths.reduce((s, P) => s + P.pts.length, 0), /q/.test(window.__ff.glyphsText().split('glyphname = a;')[1].split('glyphname')[0].match(/,q\)|,qs\)|q\)/) || '')]; });
  ok(r[0] && r[1] > n0, 'Convert to Quadratic: Pfade quadratisch, Punkte ' + n0 + ' → ' + r[1]);
  ok(r[2], '.glyphs enthält q-Knoten');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150);
  ok(await p.evaluate(() => !window.__ff.app.font.glyph('a').layers[window.__ff.app.master].paths.some((P) => P.quad)), 'Strg+Z macht es rückgängig');
  await p.evaluate(() => { window.__ff.runCmd('toQuadratic'); window.__ff.runCmd('toCubic'); }); await sleep(200);
  ok(await p.evaluate(() => !window.__ff.app.font.glyph('a').layers[window.__ff.app.master].paths.some((P) => P.quad)), 'Convert to Cubic: wieder kubisch');
  // Bearbeiten: Off-Curve-Punkt ziehen, Knoten ziehen – Kurven bleiben quadratisch
  await p.evaluate(() => { window.__ff.runCmd('toQuadratic'); window.__ff.setTool('select'); window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); await sleep(200);
  const allQ = () => p.evaluate(() => { const L = window.__ff.app.font.glyph('a').layers[window.__ff.app.master]; return L.paths.every((P) => P.quad && P.pts.every((q, i) => { if (!P.closed && i === P.pts.length - 1) return true; const r = P.pts[(i + 1) % P.pts.length]; const line = q.r[0] === q.a[0] && q.r[1] === q.a[1] && r.l[0] === r.a[0] && r.l[1] === r.a[1]; const A = [q.a[0] + (q.r[0] - q.a[0]) * 1.5, q.a[1] + (q.r[1] - q.a[1]) * 1.5], B = [r.a[0] + (r.l[0] - r.a[0]) * 1.5, r.a[1] + (r.l[1] - r.a[1]) * 1.5]; return line || Math.hypot(A[0] - B[0], A[1] - B[1]) < 0.02; })); });
  ok(await allQ(), 'nach Convert alles quadratisch');
  ok(await p.evaluate(() => { const f = window.__ff.app.font; const g = f.glyph('a'); const c = f.masters.map((m) => g.layers[m].paths.map((P) => (P.quad ? 'q' : 'c') + P.pts.length).join()); return c.every((x) => x === c[0] && /q/.test(x)); }), 'alle Master quadratisch und kompatibel'); if (0) console.log('vorher quadratisch:', await allQ(), await p.evaluate(() => window.__ff.glyphsText().split('glyphname = a;')[1].split('glyphname')[0].match(/[^\n]*,c[s]?\)[^\n]*/g)));
  const pt = await p.evaluate(() => { const L = window.__ff.app.font.glyph('a').layers[window.__ff.app.master]; const P = L.paths[0]; for (let i = 0; i < P.pts.length; i++) { const q = P.pts[i], r = P.pts[(i + 1) % P.pts.length]; if (q.r[0] !== q.a[0] || q.r[1] !== q.a[1]) { const c = [q.a[0] + (q.r[0] - q.a[0]) * 1.5, q.a[1] + (q.r[1] - q.a[1]) * 1.5]; return { i, c, s: window.__ff.screenOf(c) }; } } });
  await p.mouse.move(pt.s[0], pt.s[1]); await p.mouse.down(); await p.mouse.move(pt.s[0] + 20, pt.s[1] - 15, { steps: 5 }); await p.mouse.up(); await sleep(150);
  const c2 = await p.evaluate((i) => { const P = window.__ff.app.font.glyph('a').layers[window.__ff.app.master].paths[0]; const q = P.pts[i]; return [q.a[0] + (q.r[0] - q.a[0]) * 1.5, q.a[1] + (q.r[1] - q.a[1]) * 1.5]; }, pt.i);
  ok(Math.abs(c2[0] - pt.c[0]) > 5 && await allQ(), 'Off-Curve-Punkt gezogen, alles bleibt quadratisch: ' + pt.c.map(Math.round) + ' → ' + c2.map(Math.round));
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(120);
  const nd = await p.evaluate((i) => { const P = window.__ff.app.font.glyph('a').layers[window.__ff.app.master].paths[0]; return window.__ff.screenOf(P.pts[i].a); }, pt.i);
  await p.mouse.click(nd[0], nd[1]); await sleep(80); await p.mouse.move(nd[0], nd[1]); await p.mouse.down(); await p.mouse.move(nd[0] + 25, nd[1] + 10, { steps: 5 }); await p.mouse.up(); await sleep(150);
  ok(await allQ(), 'Knoten gezogen: Nachbarkurven bleiben quadratisch');
  ok(await p.evaluate((i) => { const P = window.__ff.app.font.glyph('a').layers[window.__ff.app.master].paths[0]; return P.pts.length > 0; }, pt.i), 'Pfad intakt');
  await p.screenshot({ path: '/tmp/quadedit.png' });
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
