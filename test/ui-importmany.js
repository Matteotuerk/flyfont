// Umrisse aus mehreren SVG-Dateien auf gleichnamige Glyphen verteilen (Übersicht), fehlende Glyphen melden, Strg+Z
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 820 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  const n0 = await F(() => { const a = window.__ff.app; return ['a', 'b'].map((n) => a.font.layer(n, a.master).paths.length); });
  const r = await F(async () => { const svg = (d) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="' + d + '"/></svg>';
    const files = [new File([svg('M10 10 L90 10 L90 90 Z')], 'a.svg'), new File([svg('M0 0 L50 0 L50 50 L0 50 Z M60 0 L90 0 L90 30 Z')], 'b.svg'), new File([svg('M0 0 L10 0 L10 10 Z')], 'gibtsnicht.svg')];
    return window.__ffImportOutlines(files); });
  ok(r.placed.join() === 'a,b' && r.missing.join() === 'gibtsnicht.svg', 'a.svg → a, b.svg → b, fehlende gemeldet ' + JSON.stringify(r));
  const n1 = await F(() => { const a = window.__ff.app; return ['a', 'b'].map((n) => a.font.layer(n, a.master).paths.length); });
  ok(n1[0] === n0[0] + 1 && n1[1] === n0[1] + 2, 'Pfade hinzugefügt ' + n0 + ' → ' + n1);
  ok(await F(() => /2 files placed/.test((document.querySelector('.toast:last-child') || document.body).textContent)), 'Meldung nennt Anzahl');
  await F(() => window.__ff.runCmd('undo')); await sleep(100);
  const n2 = await F(() => { const a = window.__ff.app; return ['a', 'b'].map((n) => a.font.layer(n, a.master).paths.length); });
  ok(n2.join() === n0.join(), 'ein Strg+Z nimmt alle zurück');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
