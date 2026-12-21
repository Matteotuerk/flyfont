// Handbuch D79: Glyphe aus genau einer automatisch ausgerichteten Komponente – blau, nur senkrecht verschiebbar
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const f = window.__ff.app.font; const g = f.addGlyph('A.sups'); for (const m of f.masters) g.layers[m] = { width: f.layer('A', m).width, paths: [], components: [{ ref: 'A', x: 0, y: 0 }], anchors: [] }; f.touch(); window.__ff.openEdit(['A.sups'], true); window.__ff.setTool && window.__ff.setTool('select'); }); await sleep(250);
  const s = await p.evaluate(() => { const L = window.__ff.app.font.glyph('A.sups').layers[window.__ff.app.master]; const A = window.__ff.app.font.layer('A', window.__ff.app.master); const q = A.paths[1].pts; return window.__ff.screenOf([(q[0].a[0] + q[1].a[0]) / 2, (q[0].a[1] + q[2].a[1]) / 2]); });
  await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s[0] + 40, s[1] - 40, { steps: 6 }); await p.mouse.up(); await sleep(150);
  const c = await p.evaluate(() => { const c = window.__ff.app.font.glyph('A.sups').layers[window.__ff.app.master].components[0]; return [c.x || 0, c.y || 0, [...window.__ff.app.sel]]; });
  ok(c[0] === 0 && c[1] > 10, 'nur senkrecht verschoben: x=' + c[0] + ' y=' + c[1] + ' sel=' + c[2]);
  // automatische Ausrichtung aus: wieder frei
  await p.evaluate(() => { const f = window.__ff.app.font; const L = f.glyph('A.sups').layers[window.__ff.app.master]; L.components.push({ ref: 'A', x: 600, y: 0 }); L.components[0].alignment = -1; f.touch(); window.__ff.changed('all'); }); await sleep(150);
  const s2 = await p.evaluate(() => { const A = window.__ff.app.font.layer('A', window.__ff.app.master); const c = window.__ff.app.font.glyph('A.sups').layers[window.__ff.app.master].components[0]; const q = A.paths[1].pts; return window.__ff.screenOf([(q[0].a[0] + q[1].a[0]) / 2 + (c.x || 0), (q[0].a[1] + q[2].a[1]) / 2 + (c.y || 0)]); });
  await p.mouse.click(s2[0], s2[1]); await sleep(80); await p.mouse.move(s2[0], s2[1]); await p.mouse.down(); await p.mouse.move(s2[0] + 40, s2[1] - 40, { steps: 6 }); await p.mouse.up(); await sleep(150);
  ok(await p.evaluate(() => { const L = window.__ff.app.font.glyph('A.sups').layers[window.__ff.app.master]; return L.components.some((c) => (c.x || 0) !== 0 && (c.x || 0) !== 600); }), 'Ausrichtung aus (alignment -1): frei verschiebbar');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
