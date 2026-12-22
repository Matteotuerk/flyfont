// Top-10-Abgleich: Path-Befehle (mit/ohne Auswahl, Übersicht, alle Master, Raster), Spiegeln/Drehen/Schrägstellen mit Komponenten, Komponenten einfügen/auflösen, Stammdicke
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
  const sq = (x0, y0, x1, y1, cw) => ({ closed: true, pts: (cw ? [[x0, y0], [x0, y1], [x1, y1], [x1, y0]] : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]).map(([x, y]) => pt(x, y)) });
  const area = (P) => { let s = 0; const q = P.pts; for (let i = 0; i < q.length; i++) { const u = q[i].a, v = q[(i + 1) % q.length].a; s += u[0] * v[1] - v[0] * u[1]; } return s / 2; };
  const keys = async (combo) => { const ks = combo.split('+'); for (const k of ks.slice(0, -1)) await p.keyboard.down(k); await p.keyboard.press(ks[ks.length - 1]); for (const k of ks.slice(0, -1).reverse()) await p.keyboard.up(k); await sleep(80); };
  const setAll = (paths) => p.evaluate((paths) => { const a = window.__ff.app; for (const m of a.font.masters) { const L = a.font.layer('h', m); L.paths = JSON.parse(JSON.stringify(paths)); L.components = []; } a.sel.clear(); window.__ff.changed('layer'); }, paths);
  const layers = () => p.evaluate(() => { const a = window.__ff.app; return a.font.masters.map((m) => JSON.parse(JSON.stringify(a.font.layer('h', m)))); });
  const cur = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('h', a.master))); });
  // 1) Correct Path Direction: ganze Ebene, Startpunkt unten links; Strg+Alt+Umschalt+R = alle Master
  await setAll([sq(100, 100, 500, 600, true), sq(200, 200, 400, 500, false)]);
  await keys('Control+Shift+R'); let L = await cur();
  ok(area(L.paths[0]) > 0 && area(L.paths[1]) < 0, 'Strg+Umschalt+R: außen gegen, innen im Uhrzeigersinn');
  ok(L.paths.every((P) => P.pts[0].a[0] === Math.min(...P.pts.filter((q) => q.a[1] === Math.min(...P.pts.map((x) => x.a[1]))).map((q) => q.a[0])) && P.pts[0].a[1] === Math.min(...P.pts.map((x) => x.a[1]))), 'Startpunkt unten links');
  let others = (await layers()).filter((x, i) => i > 0); ok(others.every((x) => area(x.paths[0]) < 0), 'andere Master unverändert');
  await keys('Control+Alt+Shift+R'); ok((await layers()).every((x) => area(x.paths[0]) > 0 && area(x.paths[1]) < 0), 'Strg+Alt+Umschalt+R: Correct Path Direction for all Masters');
  ok(await p.evaluate(() => { const c = window.__ff.commands.find((x) => x.id === 'reverse'); return c.keys === ''; }), 'Reverse Contours hat kein Kürzel mehr (wie Glyphs)');
  // Reverse Contours nur gewählter Pfad
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:1:0', 'n:1:1']); window.__ff.runCmd('reverse'); }); L = await cur(); ok(area(L.paths[0]) > 0 && area(L.paths[1]) > 0, 'Reverse Contours: nur der gewählte Pfad');
  // 2) Tidy up: mit Auswahl nur dort, ohne alles; Übersicht mehrere Glyphen
  const redundant = { closed: true, pts: [pt(0, 0), pt(100, 0), pt(200, 0), pt(200, 200), pt(0, 200)] };
  await setAll([redundant, { ...redundant, pts: redundant.pts.map((q) => ({ ...q, a: [q.a[0] + 300, q.a[1]], l: [q.a[0] + 300, q.a[1]], r: [q.a[0] + 300, q.a[1]] })) }]);
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0', 'n:0:1', 'n:0:2']); }); await keys('Control+Shift+T'); L = await cur();
  ok(L.paths[0].pts.length === 4 && L.paths[1].pts.length === 5, 'Tidy up mit Auswahl: nur der gewählte Pfad (' + L.paths.map((P) => P.pts.length) + ')');
  await keys('Control+Shift+T'); L = await cur(); ok(L.paths.every((P) => P.pts.length === 4), 'Tidy up ohne Auswahl: alle Pfade');
  await keys('Control+Alt+Shift+T'); ok((await layers()).every((x) => x.paths.every((P) => P.pts.length === 4)), 'Strg+Alt+Umschalt+T: Tidy up for all Masters');
  // 3) Add Extremes: Punkte aufs Raster
  const blob = { closed: true, pts: [{ a: [0, 0], l: [-60, -40], r: [60, 40], smooth: true }, { a: [300, 300], l: [380, 200], r: [220, 400], smooth: true }] };
  await setAll([blob]); await p.evaluate(() => window.__ff.runCmd('addExtremes')); L = await cur();
  ok(L.paths[0].pts.length > 2 && L.paths[0].pts.every((q) => Number.isInteger(q.a[0]) && Number.isInteger(q.a[1])), 'Add Extremes: neue Punkte (' + L.paths[0].pts.length + '), alle auf ganzen Einheiten');
  // in der Übersicht für mehrere Glyphen
  const dirFont = await p.evaluate(() => { const a = window.__ff.app; const ar = (P) => { let s = 0; const q = P.pts; for (let i = 0; i < q.length; i++) { const u = q[i].a, v = q[(i + 1) % q.length].a; s += u[0] * v[1] - v[0] * u[1]; } return s; };
    for (const n of ['a', 'A']) { const LL = a.font.layer(n, a.master); LL.paths = LL.paths.map((P) => ({ ...P, pts: P.pts.slice().reverse().map((q) => ({ ...q, l: q.r, r: q.l })) })); }
    a.tab = 0; a.fontSel = new Set(['a', 'A']); window.__ff.runCmd('correctDirection'); return ['a', 'A'].map((n) => ar(a.font.layer(n, a.master).paths[0]) > 0); });
  ok(dirFont.every(Boolean), 'Correct Path Direction in der Übersicht für a und A');
  // 4) Spiegeln/Drehen/Schrägstellen mit Komponente
  await p.evaluate(() => { const a = window.__ff.app; const LL = a.font.layer('h', a.master); LL.paths = []; LL.components = [{ ref: 'n', x: 0, y: 0 }]; window.__ff.openEdit(['h'], false); a.sel.clear(); }); await sleep(100);
  const comp = () => p.evaluate(() => { const a = window.__ff.app; return a.font.layer('h', a.master).components[0]; });
  const bb = () => p.evaluate(() => { const a = window.__ff.app; const b = window.__ff.app.font.bounds('h', a.master); return [Math.round(b.xMin), Math.round(b.yMin), Math.round(b.xMax), Math.round(b.yMax)]; });
  const b0 = await bb();
  await p.evaluate(() => window.__ff.runCmd('flipH')); let c = await comp(); let b1 = await bb();
  { const w = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('h', a.master).width; }); /* automatisch ausgerichtet: gespiegelt im Breitenkasten der Glyphe */
  ok(c.sx === -1 && (c.sy == null || c.sy === 1) && !c.angle && b1[0] === w - b0[2] && b1[2] === w - b0[0], 'Spiegeln: Komponente bekommt −100 % Breite und bleibt im Breitenkasten (' + JSON.stringify(c) + ', ' + b0 + ' → ' + b1 + ')'); }
  await p.evaluate(() => window.__ff.runCmd('flipH')); c = await comp(); ok(c.sx == null && c.x === 0, 'zweimal Spiegeln = wie vorher');
  await p.evaluate(() => window.__ff.runCmd('rotCcw')); c = await comp(); const b2 = await bb();
  ok(c.angle === 90 && c.sx == null && Math.abs((b2[2] - b2[0]) - (b0[3] - b0[1])) <= 2, 'Drehen 90°: Komponente bekommt 90° (' + JSON.stringify(c) + ')');
  await p.evaluate(() => window.__ff.runCmd('rotCw')); c = await comp(); ok(!c.angle && Math.abs(c.x) <= 1 && Math.abs(c.y) <= 1, 'zurückgedreht');
  await p.evaluate(() => { window.__ff.app.settings.tSlantX = 10; const el = document.getElementById('tSlantX'); if (el) el.value = 10; window.__ff.runCmd('slantRight'); }); c = await comp();
  const flat = await p.evaluate(() => { const a = window.__ff.app; const b = a.font.bounds('h', a.master); return Math.round(b.xMax - b.xMin); });
  ok(c.slant && Math.abs(c.slant[0] - 10) < 0.01 && !c.angle && c.sx == null, 'Schrägstellen 10°: Komponente bekommt slant 10 (' + JSON.stringify(c) + ', Breite ' + flat + ')');
  // 5) Komponenten auflösen in allen Mastern
  await p.evaluate(() => { const a = window.__ff.app; for (const m of a.font.masters) { const LL = a.font.layer('h', m); LL.paths = []; LL.components = [{ ref: 'n', x: 10, y: 0 }]; } a.sel.clear(); }); await keys('Control+Alt+Shift+D');
  ok((await layers()).every((x) => !x.components.length && x.paths.length > 0), 'Strg+Alt+Umschalt+D: Komponenten in allen Mastern aufgelöst');
  // Komponente einfügen: Zeichen eintippen, Liste mit Vorschau
  await p.evaluate(() => { const a = window.__ff.app; for (const m of a.font.masters) { const LL = a.font.layer('h', m); LL.paths = []; LL.components = []; } window.__ff.openEdit(['h'], false); a.sel.clear(); });
  await keys('Control+Shift+C'); await sleep(150);
  ok(await p.evaluate(() => document.querySelectorAll('#acList .cpRow svg').length > 3), 'Add Component: Trefferliste mit Vorschau');
  await p.keyboard.type('n'); await sleep(100); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('Enter'); await sleep(150);
  c = await comp(); ok(c && c.ref === 'n', 'Zeichen „n“ eintippen + Enter fügt n als Komponente ein');
  // 6) Stammdicke
  ok(await p.evaluate(() => !!window.__ff.commands.find((x) => x.id === 'showStems' && x.keys === 'Alt+S')), 'View › Show Stem Thickness (Alt+S) vorhanden');
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
