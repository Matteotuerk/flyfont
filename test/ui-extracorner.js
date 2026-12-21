// Handbuch D124: Rechtsklick auf Extra-Knoten › Add Corner Component
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'C.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/CornerComponents.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const f = window.__ff.app.font; const rect = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((a) => ({ a, l: a, r: a, smooth: false })) });
    const g = f.addGlyph('plusX'); for (const m of f.masters) g.layers[m] = { width: 700, paths: [rect(50, 300, 650, 400), rect(250, 0, 350, 700)], components: [], anchors: [] }; f.touch();
    window.__ff.app.settings.extraNodes = true; window.__ff.openEdit(['plusX'], true); window.__ff.setTool('select'); }); await sleep(300);
  const s = await p.evaluate(() => window.__ff.screenOf([250, 400]));
  await p.mouse.click(s[0], s[1], { button: 'right' }); await sleep(200);
  const idx = await p.$$eval('#ctxMenu .mi', (els) => els.findIndex((e) => /Add Corner Component/.test(e.textContent)));
  ok(idx >= 0, 'Kontextmenü am Extra-Knoten mit „Add Corner Component…“');
  if (idx >= 0) { const items = await p.$$('#ctxMenu .mi'); items[idx].click(); await sleep(300);
    await p.evaluate(() => { const bt = document.querySelector('#ppList [data-ppk="_corner.one"]'); if (bt) bt.click(); }); await sleep(100); await p.click('#dlgBtns .primary'); await sleep(300); }
  const r = await p.evaluate(() => { const f = window.__ff.app.font; const L = f.glyph('plusX').layers[window.__ff.app.master]; return [JSON.stringify(L.parts || []), f.glyph('plusX').layers[window.__ff.app.master].paths.length]; });
  ok(/"at":\[0,3,1,0\]/.test(r[0]), 'Ecke mit 4-Werte-Stelle: ' + r[0]);
  await p.screenshot({ path: '/tmp/extracorner.png' });
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
