// Handbuch E76: Edit › Compare Fonts – Unterschiede zu einer zweiten Datei, Vorschau, Use Right (rückgängig machbar)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const TXT = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), TXT); await sleep(300);
  // andere Datei: h breiter, n umgezeichnet, neue Glyphe x
  const diff = await p.evaluate((t) => { const B = window.__ffCF.loadText(t, 'Other.glyphs'); const a = window.__ff.app; const m = B.masters[0];
    B.glyph('h').layers[m].width += 40; B.glyph('a').layers[m].paths[0].pts[0].a[0] += 15; const g = B.addGlyph('x'); for (const k of B.masters) g.layers[k] = { width: 300, paths: [], components: [], anchors: [] };
    window.__cfB = B; return window.__ffCF.compareFonts(a.font, a.font.masters[0], B, m); }, TXT);
  const by = Object.fromEntries(diff.map((d) => [d.name, d.kinds.join('+')]));
  ok(by.h === 'width' && /outline/.test(by.a) && by.x === 'only in other' && diff.length === 3, 'Unterschiede erkannt ' + JSON.stringify(by));
  await p.evaluate(() => { window.__ffCF.openCompare(window.__cfB, 'Other.glyphs'); }); await sleep(250);
  ok(await p.evaluate(() => document.querySelectorAll('.cfRow').length === 3 && document.querySelectorAll('.cfRow svg').length >= 5), 'Fenster: 3 Zeilen mit Vorschau links/rechts');
  await p.click('[data-cfuse="h"]'); await sleep(150);
  const w = await p.evaluate(() => { const a = window.__ff.app; return [a.font.layer('h', a.font.masters[0]).width, window.__cfB.glyph('h').layers[window.__cfB.masters[0]].width]; });
  ok(w[0] === w[1], 'Use Right übernimmt die Breite ' + w);
  ok(await p.evaluate(() => document.querySelectorAll('.cfRow').length === 2), 'Liste aktualisiert (h passt jetzt)');
  // Use Left: Fassung dieser Schrift in die andere Datei (Handbuch E76)
  await p.click('[data-cfleft="a"]'); await sleep(150);
  ok(await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('a', a.font.masters[0]).paths) === JSON.stringify(window.__cfB.glyph('a').layers[window.__cfB.masters[0]].paths); }), 'Use Left übernimmt den linken Umriss in die andere Datei');
  ok(await p.evaluate(() => !!document.querySelector('[data-cfsave]') && document.querySelectorAll('.cfRow').length === 1), 'Knopf „Save Other File…“, Liste aktualisiert');
  await p.evaluate(() => { const s = document.getElementById('cfK'); s.value = 'only in other'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(80);
  ok(await p.evaluate(() => document.querySelectorAll('.cfRow').length === 1), 'Filter „only in other“');
  await p.click('[data-cfall]'); await sleep(150);
  ok(await p.evaluate(() => !!window.__ff.app.font.glyph('x')), 'Use Right for all shown legt x an');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(100);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(80); await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(80);
  ok(await p.evaluate(() => !window.__ff.app.font.glyph('x')), 'Strg+Z macht es rückgängig');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
