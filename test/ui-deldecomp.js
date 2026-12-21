// Glyphe löschen, die als Komponente benutzt wird: Option „Decompose“ (Handbuch B91)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const st = () => p.evaluate(() => { const f = window.__ff.app.font; const L = f.layer('adieresis', f.masters[0]); return { dia: !!f.glyph('dieresis'), comps: L.components.map((c) => c.ref).join(','), paths: L.paths.length }; });
  const s0 = await st(); ok(/dieresis/.test(s0.comps), 'adieresis nutzt dieresis: ' + JSON.stringify(s0));
  await p.evaluate(() => { const A = window.__ff.app; A.tab = A.tabs.findIndex((t) => t.type === 'font'); A.fontSel = new Set(['dieresis']); window.__ff.changed('sel'); window.__ff.runCmd('deleteGlyphs'); }); await sleep(250);
  ok(await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].some((x) => x.textContent === 'Decompose')), 'Rückfrage bietet Decompose');
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Decompose').click()); await sleep(250);
  const s1 = await st(); ok(!s1.dia && !/dieresis/.test(s1.comps) && s1.paths > s0.paths, 'gelöscht, Punkte als Umrisse übernommen: ' + JSON.stringify(s1));
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(200);
  const s2 = await st(); ok(s2.dia && s2.comps === s0.comps && s2.paths === s0.paths, 'ein Undo stellt alles wieder her');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
