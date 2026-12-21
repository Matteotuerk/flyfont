// Mehrere Punktpaare auf einmal: PostScript- und TrueType-Stämme paarweise (schmalste Paarung zuerst)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // Glyphe mit zwei Balken übereinander (Stämme 0–80 und 300–370), alle 8 Punkte gewählt
  await p.evaluate(() => { const a = window.__ff.app; const f = a.font; const R = (x, y, w, h) => ({ closed: true, pts: [[x, y], [x, y + h], [x + w, y + h], [x + w, y]].map((q) => ({ a: q.slice(), l: q.slice(), r: q.slice(), smooth: false })) });
    const g = f.addGlyph('bars'); for (const m of f.masters) { g.layers[m].paths = [R(50, 0, 400, 80), R(50, 300, 400, 70)]; g.layers[m].width = 500; } window.__ff.changed('font'); window.__ff.openEdit(['bars'], false); });
  await sleep(300);
  const sel = async () => p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(); for (const ci of [0, 1]) for (const i of [0, 1]) a.sel.add('n:' + ci + ':' + i); window.__ff.changed('sel'); });
  await sel(); await p.evaluate(() => { window.__ff.runCmd('addHHint'); }); await sleep(100);
  const ps = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('bars', a.master); return (L.hints || []).filter((h) => !h.tt).map((h) => [h.h, L.paths[h.o[0]].pts[h.o[1]].a[1], L.paths[h.t[0]].pts[h.t[1]].a[1]]); });
  chk(JSON.stringify(ps) === '[[true,0,80],[true,300,370]]', 'Add Horizontal Hint mit 4 Punkten → 2 Stämme ' + JSON.stringify(ps));
  await sel(); await p.evaluate(() => { window.__ff.runCmd('addTTStem'); }); await sleep(100);
  const tt = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('bars', a.master); return (L.hints || []).filter((h) => h.tt === 'stem').map((h) => [L.paths[h.o[0]].pts[h.o[1]].a[1], L.paths[h.t[0]].pts[h.t[1]].a[1]]); });
  chk(JSON.stringify(tt) === '[[0,80],[300,370]]', 'Add TrueType Stem mit 4 Punkten → 2 Stämme ' + JSON.stringify(tt));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
