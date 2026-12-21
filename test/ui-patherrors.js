// Pfadfehler-Markierung, Select Glyphs with Outline Errors, Show Curvature
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  // saubere Schrift: keine Fehler
  const clean = await p.evaluate(() => { window.__ff.runCmd('selectOutlineErrors'); const a = window.__ff.app; return [...a.fontSel].map((n) => n + ': ' + a.font.masters.map((m) => window.__ffPE(a.font.layer(n, m)).map((e) => e.text + '@' + e.at.map(Math.round)).join(', ')).join(' / ')); }); console.log('    vorhandene Glyphen mit Fehlern:\n     ' + clean.join('\n     '));
  // Testglyphe mit absichtlichen Fehlern
  await p.evaluate(() => { const a = window.__ff.app; const f = a.font; window.__ff.addGlyphsFrom('errTest');
    const pt = (x, y, l, r) => ({ a: [x, y], l: l || [x, y], r: r || [x, y] });
    for (const m of f.masters) { const L = f.layer('errTest', m); L.width = 800;
      L.paths = [
        { closed: true, pts: [pt(100, 100), pt(100, 500), pt(500, 503), pt(500, 100)] }, // im Uhrzeigersinn (falsch) + fast waagrechte Linie
        { closed: true, pts: [pt(600, 100, [600, 100], [750, 100]), pt(600, 400, [750, 400], [600, 400])] }, // Bogen ohne Extrempunkt rechts
        { closed: false, pts: [pt(50, 600), pt(300, 700)] }, // offener Pfad
      ]; } });
  await p.evaluate(() => window.__ff.openEdit(['errTest'], false));
  await p.evaluate(() => { window.__ff.runCmd('showPathErrors'); }); await sleep(250);
  const sel = await p.evaluate(() => { window.__ff.runCmd('selectOutlineErrors'); return [...window.__ff.app.fontSel]; }); await sleep(150);
  ok(sel.includes('errTest'), 'Select Glyphs with Outline Errors wählt errTest (' + sel.length + ' Glyphen)');
  ok(await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].type === 'font'), 'springt in die Übersicht');
  await p.evaluate(() => { window.__ff.openEdit(['errTest'], false); }); await sleep(250);
  const kinds = await p.evaluate(() => window.__ffPE(window.__ff.app.font.layer('errTest', window.__ff.app.master)).map((e) => e.text));
  for (const k of ['Wrong path direction', 'Almost horizontal line', 'Missing extreme', 'Open path']) ok(kinds.includes(k), 'erkannt: ' + k);
  ok(kinds.filter((k) => k === 'Wrong path direction').length === 1, 'nur das Rechteck hat falsche Richtung (Bogen ist richtig)');
  const px = () => p.evaluate(() => { const c = document.querySelector('#editView canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] > 200 && d[i + 1] < 120) n++; return n; });
  const r1 = await px(); await p.evaluate(() => window.__ff.runCmd('showPathErrors')); await sleep(200); const r0 = await px(); ok(r1 > r0 + 50, 'rote Markierungen im Bild, aus mit View › Show Path Errors (' + r1 + ' → ' + r0 + ')');
  const blue = () => p.evaluate(() => { const c = document.querySelector('#editView canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i + 2] > 200 && d[i] < 150 && d[i + 1] < 170) n++; return n; });
  const b0 = await blue(); await p.evaluate(() => window.__ff.runCmd('showSpeedPunk')); await sleep(200); const b1 = await blue();
  ok(b1 > b0 + 10 && await p.evaluate(() => !window.__ff.commands.find((c) => c.id === 'showSpeedPunk').todo), 'View › Show Curvature zeichnet den Krümmungskamm (' + b0 + ' → ' + b1 + ')');
  await p.evaluate(() => window.__ff.runCmd('showPathErrors'));
  await p.screenshot({ path: '/tmp/ffshots/patherrors.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
