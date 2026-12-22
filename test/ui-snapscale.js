// Einrasten beim Skalieren am Rahmen (Metriklinien) und Einrasten an Hilfslinien (eigener Schalter, Knopf #btnGuideSnap)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const xh = 517;
  const setup = (guides) => p.evaluate((xh, guides) => { const a = window.__ff.app; const pr = a.font.project; const m = (pr.masters || []).find((x) => x.name === a.master) || {}; m.xHeight = xh; pr.xHeight = xh; pr.gridSpacing = 1;
    const L = a.font.layer('A', a.master); const P = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: true, pts: [P(100, 100), P(300, 100), P(300, 400), P(100, 400)] }]; L.components = []; L.anchors = []; L.guides = guides;
    a.sel = new Set(['n:0:0', 'n:0:1', 'n:0:2', 'n:0:3']); window.__ff.setTool('select'); window.__ff.changed(); }, xh, guides);
  const s1 = await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].view.s);
  const box = () => p.evaluate(() => { const a = window.__ff.app; const pts = a.font.layer('A', a.master).paths[0].pts.map((q) => q.a); const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
  const drag = async (from, dx, dy) => { await p.mouse.move(from[0], from[1]); await p.mouse.down(); await p.mouse.move(from[0] + dx, from[1] + dy, { steps: 6 }); await p.mouse.up(); await sleep(120); };
  // 1) oberen Griff Richtung x-Höhe ziehen, 5 px davor loslassen → Oberkante rastet auf 517
  await setup([]); await sleep(150);
  let t = await p.evaluate(() => window.__ff.screenOf([200, 400])); await drag([t[0], t[1] - 6.5], 0, -((xh - 400) * s1 - 5));
  let bb = await box(); chk(bb[3] === xh && bb[1] === 100, 'Skalieren oben rastet an der x-Höhe ein: ' + bb.join(','));
  // 2) weit weg: frei
  await setup([]); await sleep(150);
  t = await p.evaluate(() => window.__ff.screenOf([200, 400])); await drag([t[0], t[1] - 6.5], 0, -((xh - 400) * s1 - 40));
  bb = await box(); chk(bb[3] !== xh && bb[3] > 400, 'weiter weg bleibt frei: ' + bb[3]);
  // 3) Umschalt (proportional) am Eckgriff rastet auch ein
  await setup([]); await sleep(150);
  t = await p.evaluate(() => window.__ff.screenOf([300, 400])); await p.keyboard.down('Shift'); await drag([t[0] + 6.5, t[1] - 6.5], 30, -((xh - 400) * s1 - 4)); await p.keyboard.up('Shift');
  bb = await box(); chk(bb[3] === xh && Math.abs((bb[2] - bb[0]) / (bb[3] - bb[1]) - 200 / 300) < 0.02, 'Umschalt-Ecke proportional + eingerastet: ' + bb.join(','));
  // 4) Hilfslinie y=600: ohne Schalter kein Einrasten
  const G = [{ x: 0, y: 600, angle: 0 }, { x: 350, y: 0, angle: 90 }, { x: 0, y: 0, angle: 45 }];
  await setup(G); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.settings.guideSnap !== true), 'Hilfslinien-Einrasten ist standardmäßig aus');
  t = await p.evaluate(() => window.__ff.screenOf([200, 400])); await drag([t[0], t[1] - 6.5], 0, -((600 - 400) * s1 - 5));
  bb = await box(); chk(bb[3] !== 600, 'Schalter aus: Hilfslinie zieht nicht: ' + bb[3]);
  // Knopf an
  await p.click('#btnGuideSnap'); await sleep(100);
  chk(await p.evaluate(() => window.__ff.app.settings.guideSnap === true && document.querySelector('#btnGuideSnap').classList.contains('on')), 'Knopf Guides schaltet ein');
  chk(await p.evaluate(() => window.__ff.app.settings.metricMagnet !== false), 'Snap (Metrik) bleibt unabhängig an');
  await setup(G); await sleep(150);
  t = await p.evaluate(() => window.__ff.screenOf([200, 400])); await drag([t[0], t[1] - 6.5], 0, -((600 - 400) * s1 - 3));
  bb = await box(); chk(bb[3] === 600, 'Skalieren oben rastet an der waagrechten Hilfslinie ein: ' + bb[3]);
  // rechter Griff an senkrechte Hilfslinie x=350
  await setup(G); await sleep(150);
  t = await p.evaluate(() => window.__ff.screenOf([300, 250])); await drag([t[0] + 6.5, t[1]], (350 - 300) * s1 - 5, 0);
  bb = await box(); chk(bb[2] === 350 && bb[0] === 100, 'Skalieren rechts rastet an der senkrechten Hilfslinie ein: ' + bb.join(','));
  // einzelner Punkt an senkrechte Hilfslinie
  await setup(G); await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:1']); window.__ff.changed(); }); await sleep(150);
  t = await p.evaluate(() => window.__ff.screenOf([300, 100])); await drag(t, (350 - 300) * s1 - 4, 0);
  let q = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[1].a; });
  chk(q[0] === 350, 'Punkt rastet an senkrechter Hilfslinie ein: ' + q.join(','));
  // Punkt an schräge Hilfslinie (45°): landet auf der Linie
  await setup(G); await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0']); window.__ff.changed(); }); await sleep(150);
  t = await p.evaluate(() => window.__ff.screenOf([100, 100])); await drag(t, 3, 4);
  q = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths[0].pts[0].a; });
  chk(Math.abs(q[0] - q[1]) <= 1, 'Punkt rastet an schräger Hilfslinie ein: ' + q.join(','));
  // Menüeintrag
  chk(await p.evaluate(() => !!window.__ff.commands.find((c) => c.id === 'guideSnap' && c.menu === 'View')), 'View › Snap to Guides vorhanden');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close();
})();
