const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['A'], false); }); await sleep(200);
  const setPaths = (paths, comps) => p.evaluate((paths, comps) => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = paths; L.components = comps || []; L.guides = []; a.sel.clear(); window.__ff.changed('layer'); }, paths, comps);
  const L = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master))); });
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const sel = (keys) => p.evaluate((k) => { window.__ff.app.sel = new Set(k); window.__ff.changed('sel'); }, keys);
  const zoom = await p.evaluate(() => { const s0 = window.__ff.screenOf([0, 0]), s1 = window.__ff.screenOf([100, 0]); return (s1[0] - s0[0]) / 100; });
  const drag = async (x, y, dx, dy, mods = []) => { const s = await S(x, y); for (const m of mods) await p.keyboard.down(m); await p.mouse.move(s[0], s[1]); await p.mouse.down(); for (let i = 1; i <= 8; i++) await p.mouse.move(s[0] + dx * zoom * i / 8, s[1] - dy * zoom * i / 8); await p.mouse.up(); for (const m of mods) await p.keyboard.up(m); await sleep(80); };
  const J = (v) => JSON.stringify(v);
  // Kurve: Ecke(0,0) → glatter Punkt (200,200) mit Griffen waagrecht → Ecke (400,0)
  const curve = () => [{ closed: false, pts: [{ a: [0, 0], l: [0, 0], r: [0, 110], smooth: false }, { a: [200, 200], l: [100, 200], r: [300, 200], smooth: true }, { a: [400, 0], l: [400, 110], r: [400, 0], smooth: false }] }];
  // 1 Alt-Ziehen glatter Punkt: gleitet zwischen den Griffen, Griffe bleiben
  await setPaths(curve()); await drag(200, 200, 40, 30, ['Alt']); let l = await L(); let q = l.paths[0].pts[1];
  ok(Math.abs(q.a[0] - 240) < 1.5 && q.a[1] === 200 && J(q.l) === '[100,200]' && J(q.r) === '[300,200]', 'Alt-Ziehen grüner Punkt gleitet, Griffe fest (' + J(q.a) + ')');
  // 2 Alt-Ziehen Ecke: Punkt ohne Griffe
  await setPaths(curve()); await drag(0, 0, 0, 40, ['Alt']); l = await L(); q = l.paths[0].pts[0];
  ok(J(q.a) === '[0,40]' && J(q.r) === '[0,110]', 'Alt-Ziehen Ecke: Punkt bewegt sich ohne Griffe (' + J(q) + ')');
  // 3 Alt-Ziehen Griff: Winkel bleibt
  await setPaths(curve()); await drag(0, 110, 30, 40, ['Alt']); l = await L(); q = l.paths[0].pts[0];
  ok(q.r[0] === 0 && Math.abs(q.r[1] - 150) < 1.5, 'Alt-Ziehen Griff: Winkel bleibt, nur Länge (' + J(q.r) + ')');
  // 4 Strg+Alt-Ziehen Griff an glattem Punkt: Gegengriff gleich lang
  await setPaths(curve()); await drag(300, 200, 50, 0, ['Control', 'Alt']); l = await L(); q = l.paths[0].pts[1];
  ok(J(q.r) === '[350,200]' && J(q.l) === '[50,200]', 'Strg+Alt-Ziehen Griff: Gegengriff gleich lang (' + J([q.l, q.r]) + ')');
  // 5 normales Ziehen Griff an glattem Punkt: Gegengriff behält Länge
  await setPaths(curve()); await drag(300, 200, 50, 0); l = await L(); q = l.paths[0].pts[1];
  ok(J(q.r) === '[350,200]' && J(q.l) === '[100,200]', 'Ziehen Griff: Gegengriff behält Länge');
  // 6 Strg+Alt-Ziehen Punkt = Nudge: Nachbargriffe ziehen proportional mit
  await setPaths(curve()); await drag(200, 200, 0, 20, ['Control', 'Alt']); l = await L(); q = l.paths[0].pts;
  ok(J(q[1].a) === '[200,220]' && q[0].r[1] > 110 && q[2].l[1] > 110, 'Strg+Alt-Ziehen = Nudge, Nachbargriffe ziehen mit (' + J([q[0].r, q[2].l]) + ')');
  // 7 Kurvensegment ziehen (Handbuch: verschiebt beide Punkte samt Griffen; Alt: Grifflängen ändern, Winkel bleiben)
  const seg = () => [{ closed: false, pts: [{ a: [0, 0], l: [0, 0], r: [100, 100], smooth: false }, { a: [400, 0], l: [300, 100], r: [400, 0], smooth: false }] }];
  await setPaths(seg()); await drag(200, 75, 0, 60); l = await L(); q = l.paths[0].pts;
  ok(J(q[0].a) === '[0,60]' && J(q[1].a) === '[400,60]' && J(q[0].r) === '[100,160]' && J(q[1].l) === '[300,160]', 'Kurvensegment ziehen verschiebt beide Punkte samt Griffen (' + J([q[0].a, q[1].a]) + ')');
  await setPaths(seg()); await drag(200, 75, 0, 60, ['Alt']); l = await L(); q = l.paths[0].pts;
  ok(J(q[0].a) === '[0,0]' && J(q[1].a) === '[400,0]' && q[0].r[1] > 150 && Math.abs(q[0].r[0] - q[0].r[1]) < 1 && Math.abs((q[1].l[0] - 400) + q[1].l[1]) < 1, 'Alt-Ziehen am Segment: Grifflängen ändern sich, Winkel bleiben (' + J([q[0].r, q[1].l]) + ')');
  // 8 Alt: Griffrichtung bleibt
  await setPaths(seg()); await drag(200, 75, 0, 60, ['Alt']); l = await L(); q = l.paths[0].pts;
  ok(Math.abs(q[0].r[0] - q[0].r[1]) < 1.5 && Math.abs((400 - q[1].l[0]) - q[1].l[1]) < 1.5 && q[0].r[1] > 150, 'Alt-Ziehen Segment: Winkel bleiben, Längen ändern sich (' + J([q[0].r, q[1].l]) + ')');
  // 9 Gerade ziehen verschiebt beide Punkte
  await setPaths([{ closed: false, pts: [{ a: [0, 0], l: [0, 0], r: [0, 0] }, { a: [400, 0], l: [400, 0], r: [400, 0] }] }]); await drag(200, 0, 0, 50); l = await L(); q = l.paths[0].pts;
  ok(J(q[0].a) === '[0,50]' && J(q[1].a) === '[400,50]', 'Gerade ziehen verschiebt beide Punkte');
  // 10 Alt-Ziehen Pfad: Duplikat
  const sq = () => [{ closed: true, pts: [[0, 0], [0, 100], [100, 100], [100, 0]].map((a) => ({ a, l: a, r: a, smooth: false })) }];
  await setPaths(sq()); await sel(['n:0:0', 'n:0:1', 'n:0:2', 'n:0:3']); await drag(0, 50, 200, 0, ['Alt']); l = await L();
  ok(l.paths.length === 2 && J(l.paths[0].pts[0].a) === '[0,0]' && J(l.paths[1].pts[0].a) === '[200,0]', 'Alt-Ziehen Pfad: Kopie, Original bleibt');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(80); l = await L();
  ok(l.paths.length === 1, 'Strg+Z entfernt die Kopie in einem Schritt');
  // 11 Lasso: Umschalt+V, Polygon wählt nur Punkte darin
  await setPaths(sq()); await p.keyboard.down('Shift'); await p.keyboard.press('V'); await p.keyboard.up('Shift'); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.settings.lasso === true), 'Umschalt+V schaltet Lasso ein');
  { const pts = [[-20, -20], [130, -20], [-20, 130]]; const s0 = await S(...pts[0]); await p.mouse.move(s0[0], s0[1]); await p.mouse.down(); for (const q of pts.slice(1).concat([pts[0]])) { const sq2 = await S(...q); for (let i = 1; i <= 5; i++) await p.mouse.move(sq2[0], sq2[1]); } await p.mouse.up(); await sleep(80); }
  const ls = await p.evaluate(() => [...window.__ff.app.sel].sort().join(' '));
  ok(ls === 'n:0:0 n:0:1 n:0:3', 'Lasso wählt nur die Punkte im Dreieck (' + ls + ')');
  await p.keyboard.down('Shift'); await p.keyboard.press('V'); await p.keyboard.up('Shift'); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.settings.lasso === false), 'nochmal Umschalt+V: Rechteck');
  // 12 Alt+Enter: Ecke→Rund ohne Griffe zu bewegen
  await setPaths(curve()); await p.evaluate(() => { const a = window.__ff.app; a.font.layer('A', a.master).paths[0].pts[1].smooth = false; a.sel = new Set(['n:0:1']); window.__ff.changed('sel'); });
  await p.keyboard.down('Alt'); await p.keyboard.press('Enter'); await p.keyboard.up('Alt'); await sleep(80); l = await L(); q = l.paths[0].pts[1];
  ok(q.smooth === true && J(q.l) === '[100,200]' && J(q.r) === '[300,200]', 'Alt+Enter: rund, Griffe unverändert');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
