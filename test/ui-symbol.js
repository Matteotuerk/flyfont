// File › Export Symbol Template: SVG-Vorlage mit Ultralight/Regular/Black (S), Grundlinie/Capline, Ränder, Master-Zuordnung
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  const g = await F(() => window.__ffsym.guessMasters());
  ok(g.Ultralight === 'Light' && g.Regular === 'Regular' && g.Black === 'Bold', 'Master-Zuordnung: leichtester/mittlerer/schwerster (' + JSON.stringify(g) + ')');
  ok(await F(() => window.__ff.commands && [...(window.__ff.commands.values ? window.__ff.commands.values() : Object.values(window.__ff.commands))].some((c) => c.id === 'exportSymbolTemplate')), 'Befehl File › Export Symbol Template…');
  const svg = await F((g) => window.__ffsym.symbolSVG('A', g), g);
  ok(['Ultralight-S', 'Regular-S', 'Black-S', 'Baseline-S', 'Capline-S', 'left-margin-Regular-S', 'right-margin-Black-S', 'template-version'].every((id) => svg.includes('id="' + id + '"')), 'SVG enthält alle Gruppen, Hilfslinien und Ränder');
  const ds = [...svg.matchAll(/<g id="(\w+)-S"><path d="([^"]+)"/g)].map((m) => [m[1], m[2]]);
  ok(ds.length === 3 && ds.every(([, d]) => /^M[\d.]+ [\d.]+/.test(d) && /Z$/.test(d)), 'drei Pfade mit Umriss');
  // Höhe des A in der Vorlage = Capline-Abstand (70.459)
  const ys = ds[1][1].match(/-?[\d.]+/g).map(Number).filter((_, i) => i % 2 === 1); const top = Math.min(...ys), bot = Math.max(...ys);
  ok(Math.abs(bot - 696) < 1 && Math.abs(top - 625.541) < 3, 'Regular-A steht auf der Grundlinie, Spitze an der Capline (' + top.toFixed(1) + '–' + bot.toFixed(1) + ')');
  // Dialog
  await F(() => { window.__ff.openEdit('A'); }); await sleep(200);
  await F(() => { window.__ff.runCmd('exportSymbolTemplate'); }); await sleep(150);
  ok(await F(() => document.querySelectorAll('[data-sfw]').length === 3), 'Dialog mit drei Gewichts-Auswahlen');
  await p.click('#dlgBtns .primary'); await sleep(150);
  const pg = await b.newPage(); await pg.setContent(svg); await pg.screenshot({ path: '/tmp/ffshots/symbol.png', clip: { x: 300, y: 560, width: 2300, height: 200 } });
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FEHLER Ausnahme " + e.message); process.exit(1); });
