// Übersicht: Update Metrics für gewählte Glyphen (aktueller Master, Alt = alle) und Add Component als Batch (Handbuch B130/B132/D11)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const M = await p.evaluate(() => { const f = window.__ff.app.font; f.glyph('m').keys = { lsb: '=n' }; f.glyph('h').keys = { lsb: '=n' }; window.__ff.app.master = f.masters[0];
    window.__ff.app.tab = window.__ff.app.tabs.findIndex((t) => t.type === 'font'); window.__ff.app.fontSel = new Set(['m', 'h']); window.__ff.changed('font'); return f.masters; }); await sleep(250);
  const lsb = (g, m) => p.evaluate((g, m) => { const b = window.__ff.app.font.bounds(g, m); return b ? Math.round(b.xMin) : null; }, g, m);
  const ln0 = await lsb('n', M[0]), ln1 = await lsb('n', M[1]); const lm1 = await lsb('m', M[1]);
  await p.evaluate(() => window.__ff.runCmd('updateMetrics')); await sleep(200);
  ok(await lsb('m', M[0]) === ln0 && await lsb('h', M[0]) === ln0, 'beide gewählten Glyphen im aktuellen Master = LSB von n (' + ln0 + ')');
  ok(await lsb('m', M[1]) === lm1, 'anderer Master unverändert ohne Alt');
  // Alt beim Menüklick: alle Master
  await p.evaluate(() => { const m = document.querySelector('#menuPop'); m.hidden = false; m.style.left = '300px'; m.style.top = '300px'; m.innerHTML = '<button data-run="updateMetrics" style="display:block;width:120px;height:24px">x</button>'; }); await p.keyboard.down('Alt'); await p.click('#menuPop [data-run="updateMetrics"]'); await p.keyboard.up('Alt'); await sleep(200);
  ok(await lsb('m', M[1]) === ln1, 'Alt-Klick im Menü: auch zweiter Master (' + ln1 + ')');
  // Add Component Batch
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['a', 'h']); window.__ff.changed('sel'); window.__ff.runCmd('addComponent'); }); await sleep(250);
  await p.type('#acSearch', 'dieresis'); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => /Add/.test(x.textContent)).click()); await sleep(250);
  const r = await p.evaluate((m0, m1) => { const f = window.__ff.app.font; const has = (g, m) => f.layer(g, m).components.some((c) => c.ref === 'dieresis'); return [has('a', m0), has('h', m0), has('a', m1)]; }, M[0], M[1]);
  ok(r[0] && r[1] && !r[2], 'Komponente in beiden gewählten Glyphen (nur aktueller Master): ' + r);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150);
  ok(await p.evaluate((m0) => !window.__ff.app.font.layer('a', m0).components.some((c) => c.ref === 'dieresis'), M[0]), 'ein Undo nimmt alles zurück');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
