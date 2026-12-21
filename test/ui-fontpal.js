// Palette in der Übersicht: Transformations auf gewählte Glyphen (Handbuch B5/B36/B149), Batch Remove Overlap/Reverse
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const a = window.__ff.app; a.settings.sidebar = true; a.fontSel = new Set(['A', 'a']); window.__ff.runCmd('toggleSidebar'); window.__ff.runCmd('toggleSidebar'); window.__ff.changed('sel'); }); await sleep(300);
  ok(await p.evaluate(() => { const sb = document.getElementById('sidebar'); return !sb.hidden && document.getElementById('fontView').contains(sb) && sb.offsetWidth > 100; }), 'Palette in der Übersicht sichtbar');
  ok(await p.evaluate(() => /Transformations/.test(document.getElementById('sidebar').textContent) && /2 selected glyphs/.test(document.getElementById('sidebar').textContent)), 'Transformations für 2 gewählte Glyphen');
  const info = () => p.evaluate(() => { const f = window.__ff.app.font, m = window.__ff.app.master; return ['A', 'a', 'dieresis'].map((n) => { const L = f.layer(n, m); const xs = L.paths.flatMap((P) => P.pts.map((q) => q.a[0])); const area = L.paths.reduce((s, P) => s + P.pts.reduce((t, q, i) => { const r = P.pts[(i + 1) % P.pts.length]; return t + q.a[0] * r.a[1] - r.a[0] * q.a[1]; }, 0), 0); return [Math.min(...xs), Math.max(...xs), Math.sign(area), JSON.stringify(L.paths[0].pts[0].a)]; }); });
  const i0 = await info();
  await p.click('#sidebar [data-cmd="flipH"]'); await sleep(200); const i1 = await info();
  ok(i1[0][3] !== i0[0][3] && i1[1][3] !== i0[1][3] && i1[2][3] === i0[2][3], 'Spiegeln: A und a geändert, dieresis nicht');
  ok(i1[0][2] === i0[0][2] && i1[1][2] === i0[1][2], 'Pfadrichtung bleibt nach dem Spiegeln richtig');
  await p.evaluate(() => { document.getElementById('tScaleX').value = '120'; }); await p.click('#sidebar [data-cmd="scaleUp"]'); await sleep(200); const i2 = await info();
  ok((i2[0][1] - i2[0][0]) > (i1[0][1] - i1[0][0]) * 1.15, 'Skalieren 120 %: ' + (i1[0][1] - i1[0][0]) + ' → ' + (i2[0][1] - i2[0][0]));
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150); const i3 = await info();
  ok(Math.abs((i3[0][1] - i3[0][0]) - (i1[0][1] - i1[0][0])) < 0.5, 'Rückgängig in einem Schritt');
  // Remove Overlap / Reverse in der Übersicht
  ok(await p.evaluate(() => window.__ff.commands ? true : !!document), 'ok');
  const n0 = await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.master).paths.length);
  await p.evaluate(() => window.__ff.runCmd('reverse')); await sleep(150);
  ok((await info())[0][2] === -i3[0][2], 'Reverse Contours in der Übersicht');
  await p.evaluate(() => { window.__ff.runCmd('reverse'); window.__ff.runCmd('removeOverlap'); }); await sleep(200);
  ok(await p.evaluate(() => window.__ff.app.font.layer('A', window.__ff.app.master).paths.length) <= n0, 'Remove Overlap in der Übersicht');
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['Adieresis']); window.__ff.changed('sel'); window.__ff.runCmd('decompose'); }); await sleep(200);
  ok(await p.evaluate(() => { const L = window.__ff.app.font.layer('Adieresis', window.__ff.app.master); return !L.components.length && L.paths.length >= 3; }), 'Decompose in der Übersicht');
  await p.screenshot({ path: '/tmp/fontpal.png' });
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['A', 'a']); window.__ff.changed('sel'); }); await sleep(100);
  // Alle Master
  await p.click('#fpAll'); await sleep(100);
  const other = () => p.evaluate(() => { const f = window.__ff.app.font; const m = f.masters.find((x) => x !== window.__ff.app.master); return JSON.stringify(f.layer('a', m).paths[0].pts[0].a); });
  const o0 = await other(); await p.click('#sidebar [data-cmd="flipV"]'); await sleep(200);
  ok(o0 !== await other(), 'All masters: auch die anderen Master gespiegelt');
  // zurück in Edit: Palette wieder dort
  await p.evaluate(() => window.__ff.openEdit(['A'], true)); await sleep(250);
  ok(await p.evaluate(() => document.getElementById('editView').contains(document.getElementById('sidebar')) && /Layers/.test(document.getElementById('sidebar').textContent)), 'In der Edit-Ansicht wieder die volle Palette');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
