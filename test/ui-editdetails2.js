// Handbuch-Details 2: Zeichenwerkzeug öffnet Pfad am Punkt, Umschalt+F wechselt Grundform, Hilfslinie durch Ziehen drehen,
// Messen mit Umschalt waagrecht/senkrecht, Vorschau-Unschärfe
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const LA = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master))); });
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const sq = (pts) => pts.map((a) => ({ a, l: a, r: a }));
  // Zeichenwerkzeug: Klick auf Punkt eines geschlossenen Pfads öffnet ihn
  await p.evaluate((pts) => { window.__ff.openEdit(['A'], false); const a = window.__ff.app; a.font.project.gridSpacing = 0; const L = a.font.layer('A', a.master); L.components = []; L.anchors = []; L.paths = [{ closed: true, pts }]; a.sel.clear(); window.__ff.setTool('draw'); window.__ff.changed('layer'); }, sq([[100, 100], [300, 100], [300, 300], [100, 300]])); await sleep(200);
  let s = await S(300, 300); await p.mouse.click(s[0], s[1]); await sleep(150);
  let L = await LA(); chk(!L.paths[0].closed && L.paths[0].pts.length === 5 && L.paths[0].pts[0].a[0] === 300 && L.paths[0].pts[0].a[1] === 300, 'geschlossener Pfad am Punkt geöffnet ' + JSON.stringify(L.paths[0].pts.map((q) => q.a)));
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150);
  chk((await LA()).paths[0].closed, 'Strg+Z schließt ihn wieder');
  // offener Pfad: innerer Punkt teilt
  await p.evaluate((pts) => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts }]; window.__ff.changed('layer'); }, sq([[100, 100], [300, 100], [300, 300]])); await sleep(150);
  s = await S(300, 100); await p.mouse.click(s[0], s[1]); await sleep(150);
  L = await LA(); chk(L.paths.length === 2 && L.paths[0].pts.length === 2 && L.paths[1].pts.length === 2, 'offener Pfad am inneren Punkt geteilt');
  // Umschalt+F
  const k0 = await p.evaluate(() => window.__ff.app.settings.shapeKind || 'rect');
  await p.keyboard.down('Shift'); await p.keyboard.press('KeyF'); await p.keyboard.up('Shift'); await sleep(100);
  chk(await p.evaluate((k0) => (window.__ff.app.settings.shapeKind || 'rect') !== k0 && window.__ff.app.tool === 'shape', k0), 'Umschalt+F wechselt Rechteck/Oval und wählt das Werkzeug');
  // Hilfslinie drehen
  await p.evaluate(() => { const a = window.__ff.app; window.__ff.setTool('select'); const L = a.font.layer('A', a.master); L.paths = []; L.guides = [{ x: 200, y: 200, angle: 0 }]; a.sel = new Set(['g:0']); window.__ff.changed('layer'); }); await sleep(150);
  s = await S(400, 200); const s2 = await S(400, 400);
  await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s2[0], s2[1], { steps: 6 }); await p.mouse.up(); await sleep(150);
  L = await LA(); chk(Math.abs(L.guides[0].angle - 45) < 1 && L.guides[0].x === 200 && L.guides[0].y === 200, 'Hilfslinie außerhalb des Knaufs gezogen = gedreht ' + L.guides[0].angle);
  // Vorschau-Unschärfe
  await p.evaluate(() => { if (!window.__ff.app.settings.preview) window.__ff.runCmd('togglePreview'); }); await sleep(200);
  chk(await p.evaluate(() => !!document.querySelector('.pvOpts [data-pv="blur"]')), 'Regler „Blur“ in der Vorschau');
  await p.evaluate(() => { const r = document.querySelector('.pvOpts [data-pv="blur"]'); r.value = 4; r.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.settings.previewOpts.blur === 4), 'Unschärfe gesetzt');
  await p.evaluate(() => { window.__ff.app.settings.previewOpts.blur = 0; });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
