// Zeilen aus runde3-Hauptstrang (an Filter-Strang): Messen über mehrere Glyphen (HS3-044/045), Pencil verlängert offenen Pfad (HS3-024),
// Primitives: Leertaste verschiebt beim Aufziehen (HS3-029), kleines Zittern = Klick → Dialog (HS3-032)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  // zwei Rechteck-Glyphen nebeneinander, aktiv ist die erste
  await p.evaluate(() => { const a = window.__ff.app; a.font.project.gridSpacing = 0; const R = (x0, x1) => ({ closed: true, pts: [[x0, 0], [x1, 0], [x1, 200], [x0, 200]].map((q) => ({ a: q, l: q.slice(), r: q.slice() })) });
    for (const n of ['h', 'n']) { const L = a.font.layer(n, a.master); L.components = []; L.anchors = []; L.paths = [R(100, 300)]; L.width = 400; }
    window.__ff.openEdit(['h', 'n'], false); a.tabs[a.tab].active = 0; window.__ff.changed('layer'); }); await sleep(250);
  await p.evaluate(() => window.__ff.setTool('measure')); await sleep(200);
  chk(JSON.stringify(await p.evaluate(() => window.__ffRuler.glyphs)) === '["h","n"]', 'Messwerkzeug: Koordinaten in allen sichtbaren Glyphen (' + JSON.stringify(await p.evaluate(() => window.__ffRuler.glyphs)) + ')');
  { const a = await S(50, 100), z = await S(750, 100); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(z[0], z[1], { steps: 6 }); await sleep(100);
    const xs = await p.evaluate(() => window.__ffRuler.hits.map((q) => Math.round(q[0]))); await p.mouse.up();
    chk(JSON.stringify(xs) === '[100,300,500,700]', 'Lineal schneidet die Umrisse beider Glyphen ' + JSON.stringify(xs)); }
  // Pencil: Strich am Ende eines offenen Pfads
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('h', a.master); L.paths = [{ closed: false, pts: [[100, 100], [300, 100]].map((q) => ({ a: q, l: q.slice(), r: q.slice() })) }]; window.__ff.setTool('pencil'); window.__ff.changed('layer'); }); await sleep(150);
  { const a = await S(300, 100); await p.mouse.move(a[0], a[1]); await p.mouse.down(); for (let i = 1; i <= 12; i++) { const q = await S(300 + i * 10, 100 + i * 15); await p.mouse.move(q[0], q[1]); } await p.mouse.up(); await sleep(150);
    const r = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('h', a.master); return { n: L.paths.length, k: L.paths[0].pts.length, first: L.paths[0].pts[0].a, closed: L.paths[0].closed }; });
    chk(r.n === 1 && r.k > 2 && r.first[0] === 100 && !r.closed, 'Pencil verlängert den offenen Pfad ' + JSON.stringify(r)); }
  { const a = await S(100, 100); await p.mouse.move(a[0], a[1]); await p.mouse.down(); for (let i = 1; i <= 12; i++) { const q = await S(100 - i * 6, 100 - i * 12); await p.mouse.move(q[0], q[1]); } await p.mouse.up(); await sleep(150);
    const r = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('h', a.master); const P = L.paths[0]; return { n: L.paths.length, k: P.pts.length, end: P.pts[P.pts.length - 1].a.map(Math.round) }; });
    chk(r.n === 1 && r.k >= 4 && Math.abs(r.end[0] - 28) < 6 && Math.abs(r.end[1] + 44) < 6, 'auch am Anfang des Pfads (Richtung wird umgedreht) ' + JSON.stringify(r)); }
  // Primitives: Leertaste verschiebt
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('h', a.master).paths = []; a.settings.shapeKind = 'rect'; window.__ff.setTool('shape'); window.__ff.changed('layer'); }); await sleep(150);
  { const a = await S(100, 100), b1 = await S(200, 200), b2 = await S(300, 250); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(b1[0], b1[1], { steps: 5 });
    await p.keyboard.down(' '); await p.mouse.move(b2[0], b2[1], { steps: 5 }); await p.keyboard.up(' '); await p.mouse.up(); await sleep(150);
    const r = await p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('h', a.master).paths[0]; const xs = P.pts.map((q) => q.a[0]), ys = P.pts.map((q) => q.a[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round); });
    chk(Math.abs(r[0] - 200) <= 2 && Math.abs(r[1] - 150) <= 2 && Math.abs(r[2] - r[0] - 100) <= 2 && Math.abs(r[3] - r[1] - 100) <= 2, 'Leertaste verschiebt die Form statt sie zu vergrößern ' + JSON.stringify(r));
    chk(await p.evaluate(() => window.__ff.app.tool) === 'shape', 'Werkzeug bleibt Primitives (keine Hand)'); }
  // kleines Zittern = Klick → Dialog
  { await p.evaluate(() => { const a = window.__ff.app; a.font.layer('h', a.master).paths = []; window.__ff.changed('layer'); }); const a = await S(150, 150); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(a[0] + 2, a[1] + 1); await p.mouse.up(); await sleep(250);
    const r = await p.evaluate(() => ({ dlg: !!document.querySelector('#dlg:not([hidden]), .dlgWrap:not([hidden]) #dlgBtns, #dlgBtns'), n: window.__ff.app.font.layer('h', window.__ff.app.master).paths.length }));
    chk(r.dlg && r.n === 0, 'Zittern um 2 px gilt als Klick: Dialog, keine 1×1-Form ' + JSON.stringify(r)); }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
