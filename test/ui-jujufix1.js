// jujus Fehlerliste 22.12.: Alt-Ziehen kopiert jede Auswahl, eigener Knopf fürs Einrasten an Punkten (14 px wie Metriken),
// Hilfslinien rasten an Punkten ein (eigener Knopf), Hilfslinien drehen (auch ungewählt, Umschalt = 90°), Show Guides, Lineale
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const F = (f, a) => p.evaluate(f, a);
  await F(() => { const ff = window.__ff; ff.openEdit(['a'], false); ff.setTool('select'); ff.app.settings.infoBox = false; }); await sleep(250);
  const setRect = () => F(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const P = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: true, pts: [P(100, 100), P(300, 100), P(300, 400), P(100, 400)] }]; L.components = []; L.guides = []; a.sel.clear(); window.__ff.changed('layer'); });
  const S = (pt) => F((q) => window.__ff.screenOf(q), pt);
  const altDrag = async (from, to) => { const A = await S(from), B = await S(to); await p.mouse.move(A[0], A[1]); await p.keyboard.down('Alt'); await p.mouse.down(); await p.mouse.move((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, { steps: 4 }); await p.mouse.move(B[0], B[1], { steps: 4 }); await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(200); };
  const shape = () => F(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths.map((P) => (P.closed ? 'c' : 'o') + P.pts.length).join(); });
  // einzelner Punkt
  await setRect(); await F(() => { const a = window.__ff.app; a.sel.add('n:0:0'); window.__ff.changed('sel'); }); await sleep(100);
  await altDrag([100, 100], [150, 60]); chk(await shape() === 'c4,o1', 'Alt-Ziehen an gewähltem Punkt kopiert ihn (' + await shape() + ')');
  // Linie (Segment)
  await setRect(); await F(() => { const a = window.__ff.app; a.sel.add('n:0:0'); a.sel.add('n:0:1'); window.__ff.changed('sel'); }); await sleep(100);
  await altDrag([200, 100], [200, 40]); chk(await shape() === 'c4,o2', 'Alt-Ziehen an gewählter Linie kopiert sie (' + await shape() + ')');
  // ganze Form
  await setRect(); await F(() => { const a = window.__ff.app; for (let i = 0; i < 4; i++) a.sel.add('n:0:' + i); window.__ff.changed('sel'); }); await sleep(100);
  await altDrag([100, 250], [500, 250]); chk(await shape() === 'c4,c4', 'Alt-Ziehen an ganzer Form kopiert sie (' + await shape() + ')');
  // Knöpfe
  chk(await F(() => !!document.querySelector('#btnPointSnap') && !!document.querySelector('#btnMagnet') && !!document.querySelector('#btnGuidePt')), 'eigene Knöpfe: Metrics, Points, Guides→Points');
  await F(() => window.__ff.runCmd('pointSnap')); chk(await F(() => window.__ff.app.settings.pointSnap === false && window.__ff.app.settings.metricMagnet !== false), 'Points aus lässt Metrics an'); await F(() => window.__ff.runCmd('pointSnap'));
  // Hilfslinie an Punkt einrasten
  await setRect(); await F(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); L.guides = [{ x: 600, y: 250, angle: 0 }]; a.sel.clear(); a.sel.add('g:0'); window.__ff.changed('layer'); }); await sleep(150);
  { const A = await S([600, 250]), B = await S([600, 392]); await p.mouse.move(A[0], A[1]); await p.mouse.down(); await p.mouse.move(B[0], B[1], { steps: 6 }); await p.mouse.up(); await sleep(150); }
  { const y = await F(() => { const a = window.__ff.app; return a.font.layer('a', a.master).guides[0].y; }); chk(y === 400, 'waagrechte Hilfslinie rastet an Punkt y=400 ein (' + y + ')'); }
  // Hilfslinie drehen (ungewählt, außerhalb des Knopfs), Umschalt = 90°
  await F(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); L.guides = [{ x: 600, y: 600, angle: 0 }]; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(150);
  { const A = await S([800, 600]), B = await S([780, 640]); await p.mouse.move(A[0], A[1]); await p.mouse.down(); await p.mouse.move(B[0], B[1], { steps: 5 }); await p.mouse.up(); await sleep(150); }
  { const an = await F(() => { const a = window.__ff.app; return a.font.layer('a', a.master).guides[0].angle; }); chk(an > 1 && an < 179, 'Ziehen auf der Linie dreht die Hilfslinie (' + an + '°)'); }
  { const g0 = await F(() => { const a = window.__ff.app; return a.font.layer('a', a.master).guides[0]; }); const r0 = g0.angle * Math.PI / 180; const A = await S([600 + 200 * Math.cos(r0), 600 + 200 * Math.sin(r0)]), B = await S([640, 900]); await p.mouse.move(A[0], A[1]); await p.keyboard.down('Shift'); await p.mouse.down(); await p.mouse.move(B[0], B[1], { steps: 5 }); await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(150); }
  { const an = await F(() => { const a = window.__ff.app; return a.font.layer('a', a.master).guides[0].angle; }); chk(an === 0 || an === 90, 'Umschalt beim Drehen: 0° oder 90° (' + an + '°)'); }
  // Show Guides und Lineale
  chk(await F(() => { const c = window.__ff.commands; return !!c.find((x) => x.id === 'showGuides') && !!c.find((x) => x.id === 'showRulers'); }), 'View › Show Guides und Show Rulers vorhanden');
  await F(() => { window.__ff.app.settings.showRulers = true; window.__ff.changed('view'); }); await sleep(200);
  { const r = await F(() => document.getElementById('editCanvas').getBoundingClientRect().toJSON());
    await p.mouse.move(r.x + 300, r.y + 8); await p.mouse.down(); await p.mouse.move(r.x + 300, r.y + 300, { steps: 6 }); await p.mouse.up(); await sleep(200);
    chk(await F(() => { const a = window.__ff.app; return a.font.layer('a', a.master).guides.length === 2; }), 'Hilfslinie aus dem oberen Lineal gezogen'); }
  await F(() => window.__ff.runCmd('showGuides')); chk(await F(() => window.__ff.app.settings.showGuides === false), 'Show Guides blendet aus (Hilfslinien bleiben erhalten)'); await F(() => window.__ff.runCmd('showGuides'));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'ok   alle' : 'FEHLER gesamt'); process.exit(ok ? 0 : 1);
})();
