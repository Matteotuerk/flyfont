// Glyph › Auto Spacing…: Weißraum-Fläche je Seite, Regeln je Kategorie, Kalibrieren, Metrikschlüssel haben Vorrang, Vorschau
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  const rect = (x0, x1, y0, y1) => ({ closed: true, pts: [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)] });
  // h = Stamm 60–140 (LSB 60, RSB 60), m = gleicher Stamm, schlechte Abstände 10/200; n = zwei Stämme mit Bogen-Lücke oben
  await p.evaluate((H, M, N) => { const a = window.__ff.app; a.settings.allMasters = false; a.settings.autospace = null; const set = (g, P, w) => { const L = a.font.layer(g, a.master); L.paths = P; L.components = []; L.width = w; const G = a.font.glyph(g); G.keys = {}; delete L.keys; }; set('h', [H], 200); set('m', [M], 290); set('n', N, 400); window.__ff.changed('all'); }, rect(60, 140, 0, 500), rect(10, 90, 0, 500), [rect(50, 110, 0, 500), rect(250, 310, 0, 500)]);
  const sb = (n) => p.evaluate((n) => { const a = window.__ff.app; const b = a.font.bounds(n, a.master); return [Math.round(b.xMin), Math.round(a.font.layer(n, a.master).width - b.xMax)]; }, n);
  const o = () => p.evaluate(() => window.__ffAS.asOpts());
  ok(await p.evaluate(() => window.__ffAS.ruleOf('A', window.__ffAS.asOpts().rules).id === 'upper' && window.__ffAS.ruleOf('a.sc', window.__ffAS.asOpts().rules).id === 'sc' && window.__ffAS.ruleOf('n', window.__ffAS.asOpts().rules).id === 'lower'), 'Regeln: Großbuchstaben, Kapitälchen, Kleinbuchstaben erkannt');
  // Kalibrieren an h → h bleibt gleich, m bekommt dieselben Abstände wie h
  const area = await p.evaluate(() => { const O = window.__ffAS.asOpts(); return window.__ffAS.calibrate('h', window.__ff.app.master, O); });
  ok(area > 0, 'Area aus h kalibriert: ' + area);
  let res = await p.evaluate((A) => { const O = window.__ffAS.asOpts(); O.area = A; return window.__ffAS.runAutoSpace(['h', 'm'], O, false); }, area);
  const h = await sb('h'), m = await sb('m');
  ok(Math.abs(h[0] - 60) <= 1 && Math.abs(h[1] - 60) <= 1, 'kalibrierte Glyphe bleibt wie sie war ' + h);
  ok(Math.abs(m[0] - 60) <= 1 && Math.abs(m[1] - 60) <= 1, 'gleiche Form → gleiche Abstände ' + m);
  // n: offene Lücke zwischen den Stämmen zählt nicht (nur Außenseiten) → wie h
  await p.evaluate((A) => { const O = window.__ffAS.asOpts(); O.area = A; window.__ffAS.runAutoSpace(['n'], O, false); }, area);
  const n = await sb('n'); ok(Math.abs(n[0] - 60) <= 1 && Math.abs(n[1] - 60) <= 1, 'n mit zwei Stämmen: Außenseiten wie h ' + n);
  // größere Area = luftiger, Faktor der Regel wirkt
  await p.evaluate((A) => { const O = window.__ffAS.asOpts(); O.area = A * 1.5; window.__ffAS.runAutoSpace(['m'], O, false); }, area);
  ok((await sb('m'))[0] === 90, 'Area ×1,5 → Abstände ×1,5 ' + (await sb('m')));
  await p.evaluate((A) => { const O = window.__ffAS.asOpts(); O.area = A; O.rules.find((r) => r.id === 'lower').factor = 2; window.__ffAS.runAutoSpace(['m'], O, false); }, area);
  ok((await sb('m'))[0] === 120, 'Faktor 2 der Regel verdoppelt ' + (await sb('m')));
  // Bucht: Form mit tiefer Einbuchtung links (Depth begrenzt)
  const dl = await p.evaluate((A) => { const a = window.__ff.app; const L = a.font.layer('m', a.master); const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); L.paths = [{ closed: true, pts: [pt(50, 0), pt(130, 0), pt(130, 500), pt(50, 500), pt(50, 400), pt(110, 400), pt(110, 100), pt(50, 100)] }]; L.width = 200; const O = window.__ffAS.asOpts(); O.area = A; O.depth = 5; const r1 = window.__ffAS.propose('m', a.master, O); O.depth = 40; const r2 = window.__ffAS.propose('m', a.master, O); return [r1.lsb, r2.lsb, r1.rsb]; }, area);
  ok(dl[0] < 60 && dl[1] < dl[0] && dl[2] === 60, 'offene Bucht links: kleinerer LSB, tiefer gezählt bei mehr Depth ' + dl);
  // Metrikschlüssel: m.lsb = =h bleibt
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('m', a.master); const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); L.paths = [{ closed: true, pts: [pt(10, 0), pt(90, 0), pt(90, 500), pt(10, 500)] }]; L.width = 290; a.font.glyph('m').keys = { lsb: '=h' }; window.__ff.changed('all'); });
  await p.evaluate((A) => { const O = window.__ffAS.asOpts(); O.area = A * 2; window.__ffAS.runAutoSpace(['h', 'm'], O, false); }, area);
  const h2 = await sb('h'), m2 = await sb('m');
  ok(h2[0] === 120 && m2[0] === 120 && m2[1] === 120, 'Schlüssel =h: LSB folgt h statt eigener Messung ' + h2 + ' / ' + m2);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(60); ok((await sb('h'))[0] === 60, 'Strg+Z');
  // Fenster mit Vorschau
  await p.evaluate(() => { window.__ff.openEdit(['n'], false); }); await sleep(100);
  await p.evaluate(() => { window.__ff.runCmd('autoSpacing'); }); await sleep(200);
  ok(await p.evaluate(() => !document.getElementById('dialog').hidden && !!document.getElementById('asArea') && document.querySelectorAll('[data-rf]').length === 6), 'Fenster mit Area/Depth/Overshoot und 6 Regeln');
  const blue = await p.evaluate(() => { const c = document.getElementById('asCv'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0, g = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 2] > 200 && d[i] < 220 && d[i] > 150) k++; if (d[i + 1] > 200 && d[i] < 230 && d[i + 2] < 225 && d[i + 1] > d[i] + 10) g++; } return [k, g]; });
  ok(blue[0] > 100 && blue[1] > 100, 'Vorschau zeigt Weißraum (blau) und neue Abstände (grün) ' + blue);
  await p.evaluate(() => { document.getElementById('asCalG').value = 'h'; document.getElementById('asCal').click(); }); await sleep(60);
  ok(await p.evaluate((A) => Math.abs(+document.getElementById('asArea').value - A) <= 1, area), 'Knopf „Calibrate from“ setzt Area');
  await p.click('#dlgBtns [data-i="1"]'); await sleep(150);
  const n2 = await sb('n'); ok(Math.abs(n2[0] - 60) <= 1, 'Apply setzt Abstände ' + n2);
  ok(await p.evaluate(() => !!window.__ff.app.settings.autospace && window.__ff.app.settings.autospace.area > 0), 'Einstellungen gemerkt');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
