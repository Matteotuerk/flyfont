// View › Show Mark Cloud: Marks an den Ankern der Basisglyphe, Basisglyphen hinter einer Mark-Glyphe
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(10000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const info = await p.evaluate(() => { const a = window.__ff.app; const f = a.font; const m = a.master;
    const marks = f.glyphs.filter((g) => (g.layers[m].anchors || []).some((x) => x.name.startsWith('_'))).map((g) => g.name);
    return { marks, a: (f.layer('a', m).anchors || []).map((x) => x.name) }; });
  console.log(JSON.stringify(info));
  // eine zusätzliche Mark-Glyphe mit _top (Quadrat) anlegen, damit sicher etwas über dem a erscheint
  await p.evaluate(() => { const f = window.__ff.app.font; const g = f.addGlyph('acutecomb'); for (const m of f.masters) { const L = g.layers[m]; L.paths = [{ closed: true, pts: [[0, 0], [120, 0], [120, 120], [0, 120]].map((a) => ({ a: [a[0] - 60, a[1] + 520], l: [a[0] - 60, a[1] + 520], r: [a[0] - 60, a[1] + 520], smooth: false })) }]; L.anchors = [{ name: '_top', x: 0, y: 470 }]; } window.__ff.changed('font'); });
  await p.evaluate(() => { window.__ff.app.settings.markCloud = false; window.__ff.openEdit(['a'], false); }); await sleep(300);
  const blue = () => p.evaluate(() => { const c = document.getElementById('editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > d[i] + 8 && d[i + 2] > 200 && d[i] < 245) n++; return n; });
  const b0 = await blue();
  await p.evaluate(() => { window.__ff.runCmd('showMarkCloud'); }); await sleep(300); const b1 = await blue();
  chk(await p.evaluate(() => window.__ff.app.settings.markCloud === true), 'View › Show Mark Cloud an');
  chk(b1 > b0 + 200, 'Marks erscheinen blass am Anker ' + b0 + '→' + b1);
  await p.screenshot({ path: '/tmp/ffshots/markcloud.png' });
  // Mark-Glyphe: Basisglyphen dahinter
  await p.evaluate(() => { window.__ff.openEdit(['acutecomb'], false); }); await sleep(300); const b2 = await blue();
  await p.evaluate(() => { window.__ff.runCmd('showMarkCloud'); }); await sleep(300); const b3 = await blue();
  chk(b2 > b3 + 200, 'bei der Mark: Basisglyphen dahinter ' + b3 + '→' + b2);
  await p.screenshot({ path: '/tmp/ffshots/markcloud2.png' });
  // CJK-Raster über Parameter
  await p.evaluate(() => { window.__ff.app.settings.markCloud = false; window.__ff.openEdit(['h'], false); }); await sleep(300); const c0 = await blue();
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).concat([{ name: 'CJK Grid', value: 8 }, { name: 'CJK Guide', value: 80 }]); window.__ff.changed('font'); }); await sleep(300); const c1 = await blue();
  chk(c1 > c0 + 300, 'CJK Grid/Guide zeichnet Geviert-Raster ' + c0 + '→' + c1); await p.screenshot({ path: '/tmp/ffshots/cjkgrid.png' });
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/name = "CJK Grid";\s*value = 8;/.test(txt), 'Parameter wird gespeichert');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
