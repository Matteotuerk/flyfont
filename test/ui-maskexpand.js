// Path › Other › Mask (Pfad als Maske, .glyphs attr mask) und Expand mit Alt auf allen Mastern
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const sq = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((q) => ({ a: q, l: q, r: q })) });
  await p.evaluate((A, B) => { window.__ff.openEdit(['a'], false); const a = window.__ff.app; const L = a.font.layer('a', a.master); L.components = []; L.paths = [A, B]; a.sel = new Set(['n:1:0', 'n:1:1', 'n:1:2', 'n:1:3']); window.__ff.changed('layer'); }, sq(0, 0, 300, 300), sq(100, 100, 200, 200)); await sleep(150);
  await p.evaluate(() => window.__ff.runCmd('pathMask')); await sleep(150);
  const m = await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('a', a.master).paths[1].attr); });
  chk(m === '{"mask":1}', 'Mask setzt attr.mask ' + m);
  const flat = await p.evaluate(() => { const a = window.__ff.app; return a.font.flatPaths('a', a.master).length; });
  chk(flat === 2, 'Maske stanzt aus (2 Konturen: außen + Loch) ' + flat);
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  chk(/mask = 1;/.test(txt), '.glyphs schreibt mask');
  await p.evaluate(() => window.__ff.runCmd('pathMask')); await sleep(100);
  chk(await p.evaluate(() => { const a = window.__ff.app; return !a.font.layer('a', a.master).paths[1].attr; }), 'zweimal = aus');
  // Expand mit Alt auf allen Mastern
  const ok2 = await p.evaluate(() => { const a = window.__ff.app; const ms = a.font.masters; for (const M of ms) { const L = a.font.layer('a', M); L.components = []; L.paths = [{ closed: false, attr: { strokeWidth: 40 }, pts: [[100, 100], [300, 100]].map((q) => ({ a: q, l: q, r: q })) }]; } a.sel = new Set(['n:0:0', 'n:0:1']); a.settings.allMasters = false; a.settings.sidebar = true; window.__ff.changed('layer'); return ms.length; });
  await sleep(300);
  const has = await p.evaluate(() => !!document.querySelector('[data-pal="stroke"] [data-stk="expand"]'));
  chk(has, 'Stroke-Palette mit Expand sichtbar');
  if (has) { await p.keyboard.down('Alt'); await p.click('[data-pal="stroke"] [data-stk="expand"]'); await p.keyboard.up('Alt'); await sleep(300); }
  const res = await p.evaluate(() => { const a = window.__ff.app; return a.font.masters.map((M) => { const P = a.font.layer('a', M).paths[0]; return P.closed && !(P.attr && P.attr.strokeWidth); }); });
  chk(res.every(Boolean) && res.length === ok2, 'Alt+Expand auf allen Mastern ' + res);
  chk(await p.evaluate(() => !window.__ff.app.settings.allMasters), 'Alle-Master-Modus danach wieder aus');
  chk(!errs.length, 'keine Fehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
