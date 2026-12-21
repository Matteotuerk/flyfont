// Handbuch D62: Rahmen-Ziehen ignoriert Komponenten außer mit Alt (nur-Komponenten-Glyphen bleiben auswählbar)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const band = async (name, alt) => {
    await p.evaluate((n) => { window.__ff.app.sel.clear(); window.__ff.openEdit([n], true); window.__ff.setTool && window.__ff.setTool('select'); }, name); await sleep(250);
    const r = await p.evaluate((n) => { const f = window.__ff.app.font; const L = f.glyph(n).layers[window.__ff.app.master]; return [window.__ff.screenOf([-150, -100]), window.__ff.screenOf([L.width + 150, 1100])]; }, name);
    if (alt) await p.keyboard.down('Alt');
    await p.mouse.move(r[0][0], r[0][1]); await p.mouse.down(); await p.mouse.move(r[1][0], r[1][1], { steps: 8 }); await p.mouse.up();
    if (alt) await p.keyboard.up('Alt'); await sleep(120);
    return p.evaluate(() => [...window.__ff.app.sel]);
  };
  await p.evaluate(() => { const f = window.__ff.app.font; const g = f.addGlyph('Amix'); for (const m of f.masters) { const A = f.layer('A', m); g.layers[m] = { width: A.width + 600, paths: JSON.parse(JSON.stringify(A.paths)), components: [{ ref: 'A', x: 600, y: 0, alignment: -1 }], anchors: [] }; } const g2 = f.addGlyph('Aonly'); for (const m of f.masters) g2.layers[m] = { width: f.layer('A', m).width, paths: [], components: [{ ref: 'A', x: 0, y: 0, alignment: -1 }], anchors: [] }; f.touch(); });
  let s = await band('Amix', false); ok(s.some((k) => k[0] === 'n') && !s.some((k) => k[0] === 'k'), 'ohne Alt: Punkte ja, Komponente nein (' + s.length + ')');
  s = await band('Amix', true); ok(s.includes('k:0'), 'mit Alt: Komponente dabei');
  s = await band('Aonly', false); ok(s.includes('k:0'), 'nur Komponenten: auch ohne Alt auswählbar ' + s);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
