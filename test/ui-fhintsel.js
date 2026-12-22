// Filter-Strang G4-18/G4-19: dieselben Hint-Schritte im Auswahl-Werkzeug (Glyphs 4 hat kein eigenes Hint-Werkzeug)
// Handbuch F19–F21: PS-Hints wählen (Klick, Umschalt, Tab), Werte im Info-Feld ändern, an den blauen Markern auf andere Knoten ziehen, Entf löscht
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['h'], false); }); await sleep(150);
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  await p.evaluate((P, Q) => { const a = window.__ff.app; const L = a.font.layer('h', a.master); L.paths = [P, Q]; L.components = []; L.width = 500; L.hints = [{ h: false, o: [0, 0], t: [0, 1] }, { h: true, o: [0, 1], t: [0, 2] }]; a.sel.clear(); window.__ff.setTool('select'); window.__ff.changed('layer'); },
    { closed: true, pts: [pt(100, 0), pt(180, 0), pt(180, 700), pt(100, 700)] }, { closed: true, pts: [pt(300, 0), pt(360, 0), pt(360, 700), pt(300, 700)] }); await sleep(150);
  const S = (x, y) => p.evaluate((q) => window.__ff.screenOf(q), [x, y]);
  const sel = () => p.evaluate(() => window.__ffHint.sel());
  const hints = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('h', a.master).hints || [])); });
  const desc = await p.evaluate(() => window.__ff.app.font.project.descender);
  const B = async (k) => { const c = await p.evaluate((k) => window.__ffHint.badges().find((b) => b.k === k).c, k); return S(c[0], c[1]); }; /* Zahlen-Etikett des Hints k */
  let A = await B(0); await p.mouse.click(A[0], A[1]); await sleep(120);
  ok(JSON.stringify(await sel()) === '[0]', 'Klick auf die Marke wählt den vertikalen Hint ' + JSON.stringify(await sel()));
  const box = () => p.evaluate(() => { const b = document.getElementById('psHintBox'); return b && !b.hidden ? { pos: (b.querySelector('#phPos') || {}).value, w: (b.querySelector('#phW') || {}).value, t: b.textContent } : null; });
  let bx = await box(); ok(bx && bx.pos === '100' && bx.w === '80', 'Info-Feld zeigt Position 100, Breite 80 ' + JSON.stringify(bx));
  await p.keyboard.press('Tab'); await sleep(80); ok(JSON.stringify(await sel()) === '[1]', 'Tab: nächster Hint');
  await p.keyboard.down('Shift'); await p.keyboard.press('Tab'); await p.keyboard.up('Shift'); await sleep(80); ok(JSON.stringify(await sel()) === '[0]', 'Umschalt+Tab: voriger Hint');
  A = await B(1); await p.keyboard.down('Shift'); await p.mouse.click(A[0], A[1]); await p.keyboard.up('Shift'); await sleep(120);
  ok((await sel()).length === 2, 'Umschalt-Klick wählt zusätzlich ' + JSON.stringify(await sel()));
  A = await B(0); await p.mouse.click(A[0], A[1]); await sleep(120);
  await p.evaluate(() => { const i = document.getElementById('phW'); i.value = '260'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(120);
  let H = await hints(); ok(JSON.stringify(H[0].t) === '[1,1]', 'Breite 260 im Info-Feld bindet an den Knoten bei x=360 ' + JSON.stringify(H[0]));
  // blauen Marker am ersten Ende auf einen anderen Knoten ziehen
  A = await S(100, 0); const Z = await S(300, 0); await p.mouse.move(A[0], A[1]); await p.mouse.down(); await p.mouse.move(Z[0] + 2, Z[1] - 1, { steps: 6 }); await p.mouse.up(); await sleep(120);
  H = await hints(); ok(JSON.stringify(H[0].o) === '[1,0]' && JSON.stringify(H[0].t) === '[1,1]', 'Marker gezogen: Hint jetzt am Knoten x=300 ' + JSON.stringify(H[0]));
  bx = await box(); ok(bx && bx.pos === '300' && bx.w === '60', 'Info-Feld folgt: 300 / 60 ' + JSON.stringify(bx));
  await p.keyboard.press('Delete'); await sleep(120); H = await hints(); ok(H.length === 1 && H[0].h === true, 'Entf löscht den gewählten Hint');
  await p.keyboard.down('Control'); await p.keyboard.press('KeyZ'); await p.keyboard.up('Control'); await sleep(120); ok((await hints()).length === 2, 'Rückgängig bringt ihn zurück');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
