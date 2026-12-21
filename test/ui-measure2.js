// Messwerkzeug zeigt alle Koordinaten (blau/grün/rot), G legt Messhilfslinie an; Hilfslinie: Winkel-Schloss,
// Bezug rechter/beide Ränder (wandert mit der Breite), .glyphs lockAngle/alignment hin und zurück
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860, deviceScaleFactor: 1 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const count = (pred) => p.evaluate((f) => { const fn = new Function('r', 'g', 'b', 'return ' + f); const c = document.querySelector('#editView canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (fn(d[i], d[i + 1], d[i + 2])) n++; return n; }, pred);
  await p.evaluate(() => { window.__ff.openEdit(['A'], false); const a = window.__ff.app; a.font.project.gridSpacing = 0; const L = a.font.layer('A', a.master); L.components = []; L.anchors = []; L.guides = [];
    L.paths = [{ closed: true, pts: [{ a: [100, 0], l: [100, 0], r: [100, 0] }, { a: [300, 0], l: [300, 0], r: [380, 0] }, { a: [400, 200], l: [400, 100], r: [400, 200] }, { a: [100, 200], l: [100, 200], r: [100, 200] }] }]; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(200);
  const green = 'g > 110 && r < 60 && b < 120 && g - b > 15', redq = 'r > 190 && g < 90 && b < 70';
  const g0 = await count(green), r0 = await count(redq);
  await p.evaluate(() => window.__ff.setTool('measure')); await sleep(200);
  const g1 = await count(green), r1 = await count(redq);
  chk(g1 > g0 + 8, 'grüne Griff-Koordinaten im Messwerkzeug ' + g0 + '→' + g1);
  chk(r1 > r0 + 8, 'rote Abstände im Messwerkzeug ' + r0 + '→' + r1);
  // G beim Ziehen
  let a = await S(50, 100), c = await S(500, 100);
  await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(c[0], c[1], { steps: 5 }); await p.keyboard.press('KeyG'); await p.mouse.up(); await sleep(150);
  let G = await p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master).guides)); });
  chk(G.length === 1 && G[0].measure && Math.abs(G[0].y - 100) < 1 && Math.abs(G[0].angle) < 0.5, 'G legt Messhilfslinie an ' + JSON.stringify(G));
  chk(await p.evaluate(() => window.__ff.app.tool === 'measure'), 'Werkzeug bleibt Messen');
  // Winkel-Schloss: Doppelklick-Drehung wirkt nicht
  await p.evaluate(() => { const a = window.__ff.app; window.__ff.setTool('select'); const L = a.font.layer('A', a.master); L.guides = [{ x: 200, y: 300, angle: 0, lockAngle: true }, { x: 200, y: 400, angle: 0, align: 'right' }, { x: 200, y: 450, angle: 90, align: 'center' }]; window.__ff.changed('layer'); }); await sleep(150);
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ff-guide-rot', { detail: { k: 0 } }))); await sleep(150);
  G = await p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master).guides)); });
  chk(G[0].angle === 0, 'gesperrter Winkel bleibt beim Drehen');
  // Breite ändern: rechts +50, Mitte +25
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.width += 50; window.__ff.changed('layer'); }); await sleep(200);
  G = await p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master).guides)); });
  chk(G[0].x === 200 && G[1].x === 250 && G[2].x === 225, 'Hilfslinien folgen der Breite (links/rechts/beide) ' + G.map((g) => g.x));
  // .glyphs hin und zurück
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  chk(/lockAngle = 1;/.test(txt) && /alignment = right;/.test(txt) && /alignment = center;/.test(txt), '.glyphs schreibt lockAngle/alignment');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  G = await p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master).guides)); });
  chk(G[0].lockAngle && G[1].align === 'right' && G[2].align === 'center', '.glyphs liest lockAngle/alignment');
  // Strg im Messwerkzeug = vorübergehend Auswahl (Punkt ziehen)
  await p.evaluate(() => { window.__ff.openEdit(['A'], false); const a = window.__ff.app; const L = a.font.layer('A', a.master); L.guides = []; L.anchors = []; L.components = []; L.paths = [{ closed: true, pts: [[100, 0], [300, 0], [300, 200], [100, 200]].map((q) => ({ a: q, l: q, r: q })) }]; a.sel.clear(); window.__ff.setTool('measure'); window.__ff.changed('layer'); }); await sleep(200);
  a = await S(300, 200); await p.keyboard.down('Control'); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(a[0] + 30, a[1], { steps: 4 }); await p.mouse.up(); await p.keyboard.up('Control'); await sleep(150);
  const px = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[2].a[0]; });
  chk(px > 305, 'Strg-Ziehen im Messwerkzeug verschiebt Punkt ' + px);
  // Strg+Pfeil runter öffnet aus der Übersicht
  await p.evaluate(() => { window.__ff.runCmd('fontTab'); }); await sleep(200);
  const nt0 = await p.evaluate(() => window.__ff.app.tabs.length);
  await p.evaluate(() => { const a = window.__ff.app; a.fontSel = new Set(['a']); window.__ff.changed('sel'); }); await sleep(100);
  await p.keyboard.down('Control'); await p.keyboard.press('ArrowDown'); await p.keyboard.up('Control'); await sleep(200);
  chk(await p.evaluate((n) => window.__ff.app.tabs.length === n + 1 && window.__ff.app.tabs[window.__ff.app.tab].type === 'edit', nt0), 'Strg+Pfeil runter öffnet Glyphe in neuem Reiter');
  chk(!errs.length, 'keine Fehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
