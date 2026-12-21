// Pen-Werkzeug im Detail + offene Enden durch Ziehen verbinden + Leertaste verschiebt neuen Punkt
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.app.settings.snapGrid = false; window.__ff.openEdit(['A'], false); }); await sleep(200);
  const setPaths = (paths) => p.evaluate((paths) => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = paths; L.components = []; L.guides = []; L.anchors = []; a.sel.clear(); window.__ff.changed('layer'); }, paths);
  const L = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master))); });
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const zoom = await p.evaluate(() => { const s0 = window.__ff.screenOf([0, 0]), s1 = window.__ff.screenOf([100, 0]); return (s1[0] - s0[0]) / 100; });
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  const click = async (x, y, mods = []) => { const s = await S(x, y); for (const m of mods) await p.keyboard.down(m); await p.mouse.click(s[0], s[1]); for (const m of mods) await p.keyboard.up(m); await sleep(40); };
  const drag = async (x, y, dx, dy, mods = [], mid) => { const s = await S(x, y); for (const m of mods) await p.keyboard.down(m); await p.mouse.move(s[0], s[1]); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(s[0] + dx * zoom * i / 8, s[1] - dy * zoom * i / 8); if (mid && i === 4) await mid(); } await p.mouse.up(); for (const m of mods) await p.keyboard.up(m); await sleep(50); };
  const near = (a, b, t = 1.5) => Math.abs(a[0] - b[0]) < t && Math.abs(a[1] - b[1]) < t;
  // 1) Pen: Klick, Klick, Ziehen → Kurvenpunkt, Klick auf Start schließt
  await setPaths([]); await p.evaluate(() => window.__ff.setTool('draw'));
  await click(100, 100); await click(300, 100); await drag(300, 300, 60, 0); await click(100, 100); let l = await L();
  const P = l.paths[0]; ok(l.paths.length === 1 && P.closed && P.pts.length === 3, 'Pen: drei Punkte, Klick auf Start schließt (' + (P && P.pts.length) + ', closed ' + (P && P.closed) + ')');
  ok(P && P.pts[2].smooth && near(P.pts[2].r, [360, 300]) && near(P.pts[2].l, [240, 300]), 'Ziehen macht glatten Punkt mit symmetrischen Griffen');
  // 2) Alt beim Ziehen: nur ausgehender Griff, Ecke
  await setPaths([]); await click(100, 100); await drag(300, 100, 0, 80); await drag(300, 100 + 0, 0, 0); // nichts
  await setPaths([]); await click(100, 100); await drag(300, 200, 50, 0); await p.keyboard.down('Alt'); { const s = await S(300, 200); } await p.keyboard.up('Alt');
  await setPaths([]); await p.keyboard.press('Escape'); await click(100, 100);
  { const s = await S(300, 200); await p.mouse.move(s[0], s[1]); await p.mouse.down(); for (let i = 1; i <= 4; i++) await p.mouse.move(s[0] + 50 * zoom * i / 4, s[1]); await p.keyboard.down('Alt'); for (let i = 1; i <= 4; i++) await p.mouse.move(s[0] + 50 * zoom, s[1] - 40 * zoom * i / 4); await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(50); }
  l = await L(); let q = l.paths[0] && l.paths[0].pts[1];
  ok(q && !q.smooth && near(q.r, [350, 240]) && near(q.l, [250, 200]), 'Alt während des Ziehens: nur ausgehender Griff bewegt sich, Ecke (' + (q && JSON.stringify([q.l, q.r])) + ')');
  // 3) Umschalt: 45°-Schritte für den nächsten Punkt
  await click(420, 215, ['Shift']); l = await L(); q = l.paths[0].pts[2];
  ok(q && Math.abs(q.a[1] - 200) < 0.6, 'Umschalt-Klick setzt den Punkt waagrecht (' + (q && q.a) + ')');
  // 4) Fortsetzen an offenem Ende
  await p.keyboard.press('Escape'); await sleep(40); const n0 = (await L()).paths[0].pts.length;
  await click(420, 200); await click(500, 300); l = await L();
  ok(l.paths.length === 1 && l.paths[0].pts.length === n0 + 1, 'Klick auf offenes Ende setzt den Pfad fort (' + n0 + ' → ' + l.paths[0].pts.length + ')');
  // 5) Leertaste während des Ziehens verschiebt den neuen Punkt
  await p.keyboard.press('Escape'); await setPaths([]); await click(100, 100);
  await drag(300, 100, 80, 0, [], async () => { await p.keyboard.down(' '); const s = await S(340, 100); for (let i = 1; i <= 4; i++) await p.mouse.move(s[0], s[1] - 60 * zoom * i / 4); await p.keyboard.up(' '); });
  l = await L(); q = l.paths[0] && l.paths[0].pts[1];
  ok(q && q.a[1] > 140 && near(q.r, [380, 100], 3) && near(q.l, [2 * q.a[0] - 380, 2 * q.a[1] - 100], 3), 'Leertaste: Punkt wandert mit (' + (q && q.a.map(Math.round)) + '), danach zieht die Maus wieder den Griff');
  // 6) Auswahlwerkzeug: offenes Ende auf anderes offenes Ende ziehen verbindet
  await p.keyboard.press('Escape'); await p.evaluate(() => window.__ff.setTool('select'));
  await setPaths([{ closed: false, pts: [pt(0, 0), pt(100, 0)] }, { closed: false, pts: [pt(200, 100), pt(300, 100)] }]); await sleep(50);
  await drag(100, 0, 100, 100); l = await L();
  ok(l.paths.length === 1 && l.paths[0].pts.length === 3 && !l.paths[0].closed && near(l.paths[0].pts[1].a, [200, 100]), 'Ende auf Ende gezogen: ein Pfad (' + l.paths.length + ' Pfad, ' + (l.paths[0] && l.paths[0].pts.length) + ' Punkte)');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(60); ok((await L()).paths.length === 2, 'Strg+Z trennt wieder');
  // gleicher Pfad: schließen
  await setPaths([{ closed: false, pts: [pt(0, 0), pt(200, 0), pt(200, 200), pt(0, 200)] }]); await sleep(50);
  await drag(0, 200, 0, -199); l = await L();
  ok(l.paths[0].closed && l.paths[0].pts.length === 3, 'Ende auf Anfang gezogen: Pfad geschlossen (' + l.paths[0].pts.length + ' Punkte)');
  // nicht verbinden, wenn weit weg
  await setPaths([{ closed: false, pts: [pt(0, 0), pt(100, 0)] }, { closed: false, pts: [pt(200, 100), pt(300, 100)] }]); await sleep(50);
  await drag(100, 0, 50, 50); ok((await L()).paths.length === 2, 'weit weg: bleibt getrennt');
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
