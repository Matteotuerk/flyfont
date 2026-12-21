// Hints von Hand: Marke anklicken wählt, Ziehen auf anderen Punkt hängt die Kante um, Doppelklick h↔v, Entf löscht;
// View › Show Pixel Preview rastert die übrigen Glyphen der Zeile
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const f = window.__ff.app.font; const R = (x, y, w, h) => ({ closed: true, pts: [[x, y], [x, y + h], [x + w, y + h], [x + w, y]].map((a) => ({ a: a.slice(), l: a.slice(), r: a.slice(), smooth: false })) });
    const g = f.addGlyph('hedit'); for (const m of f.masters) { g.layers[m].paths = [R(100, 0, 400, 100), R(100, 300, 400, 120)]; g.layers[m].width = 600; g.layers[m].hints = [{ h: true, o: [0, 0], t: [0, 1] }]; }
    window.__ff.changed('font'); window.__ff.openEdit(['hedit'], false); window.__ff.setTool('select'); }); await sleep(400);
  const scr = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  const o = await scr([0, 0]); // Marke der unteren Kante liegt 5 px links vom Rahmen
  await p.mouse.click(o[0] - 5, o[1]); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.sel.size === 0), 'Klick auf Marke wählt den Hint (keine Punkte)');
  await p.screenshot({ path: '/tmp/ffshots/hintsel.png' });
  // obere Kante (y=100) auf den Punkt bei y=420 ziehen
  const t = await scr([0, 100]); const n = await scr([100, 420]);
  await p.mouse.move(t[0] - 5, t[1]); await p.mouse.down(); await p.mouse.move(n[0], n[1], { steps: 6 }); await p.mouse.up(); await sleep(200);
  const h1 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('hedit', a.master).hints[0]; });
  chk(JSON.stringify(h1.t) === '[1,1]' && JSON.stringify(h1.o) === '[0,0]', 'Kante auf anderen Punkt gezogen: ' + JSON.stringify(h1));
  await p.evaluate(() => { window.__ff.runCmd('undo'); }); await sleep(150);
  chk(await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('hedit', a.master).hints[0].t); }) === '[0,1]', 'Rückgängig');
  // Doppelklick → senkrecht
  await p.mouse.click(o[0] - 5, o[1]); await sleep(60); await p.mouse.click(o[0] - 5, o[1]); await sleep(200);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('hedit', a.master).hints[0].h === false; }), 'Doppelklick macht ihn senkrecht');
  await p.evaluate(() => { window.__ff.runCmd('undo'); }); await sleep(150);
  await p.mouse.click(o[0] - 5, o[1]); await sleep(100); await p.keyboard.press('Delete'); await sleep(200);
  const left = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('hedit', a.master); return { h: L.hints.length, p: L.paths.length }; });
  chk(left.h === 0 && left.p === 2, 'Entf löscht nur den Hint ' + JSON.stringify(left));
  // Pixel Preview
  await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; window.__ff.openEdit(['H', 'O', 'hedit'], false); }); await sleep(300);
  const px = () => p.evaluate(() => { const c = document.getElementById('editCanvas'); return Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); });
  const a0 = await px(); await p.evaluate(() => { window.__ff.runCmd('showPixel'); }); await sleep(250); const a1 = await px();
  let d = 0; for (let i = 0; i < a0.length; i += 4) if (Math.abs(a0[i] - a1[i]) > 30) d++;
  chk(await p.evaluate(() => window.__ff.app.settings.pixelPreview === true) && d > 500, 'Show Pixel Preview rastert die Zeile (' + d + ' px)');
  await p.screenshot({ path: '/tmp/ffshots/pixelpreview.png' }); await p.evaluate(() => { window.__ff.runCmd('showPixel'); });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
