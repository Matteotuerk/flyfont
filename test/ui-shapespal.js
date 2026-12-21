// Handbuch A160: Seitenleiste „Shapes“ – Liste der Pfade/Komponenten, Klick wählt aus, Ziehen ändert die Reihenfolge
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.settings.sidebar = true; window.__ff.openEdit(['A'], true); window.__ff.changed('all'); }); await sleep(250);
  const rows = await p.evaluate(() => [...document.querySelectorAll('[data-pal="shapes"] .shRow')].map((r) => r.textContent));
  ok(rows.length === 2 && /Path 1/.test(rows[0]) && /nodes/.test(rows[0]), 'Liste mit 2 Pfaden ' + JSON.stringify(rows));
  await p.click('[data-pal="shapes"] [data-shk="p"][data-shi="1"]'); await sleep(120);
  ok(await p.evaluate(() => { const L = window.__ff.app.font.layer('A', window.__ff.app.master); return L.paths[1].pts.every((_, i) => window.__ff.app.sel.has('n:1:' + i)) && ![...window.__ff.app.sel].some((k) => k.startsWith('n:0:')); }), 'Klick wählt Pfad 2 aus');
  ok(await p.evaluate(() => document.querySelector('[data-pal="shapes"] [data-shi="1"]').classList.contains('on')), 'Zeile markiert');
  const sig = () => p.evaluate(() => JSON.stringify(window.__ff.app.font.layer('A', window.__ff.app.master).paths.map((P) => P.pts.length)));
  const s0 = await sig();
  // Ziehen per DragEvent (HTML-Drag&Drop)
  await p.evaluate(() => { const src = document.querySelector('[data-pal="shapes"] [data-shi="1"]'), dst = document.querySelector('[data-pal="shapes"] [data-shi="0"]'); const dt = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }); await sleep(150);
  const s1 = await sig(); ok(s1 === JSON.stringify(JSON.parse(s0).reverse()), 'Ziehen tauscht die Reihenfolge ' + s0 + ' → ' + s1);
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150);
  ok(await sig() === s0, 'Strg+Z');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
