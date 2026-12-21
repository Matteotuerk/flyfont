// Set Layer Color wie Glyphs: Alt+Rechtsklick in der Edit-Ansicht bzw. Kontextmenü der Ebenen-Palette, gespeichert als „color“ an der Ebene
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(400);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const box = await p.$eval('#editCanvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.x + 40, y: r.y + 40 }; });
  await p.keyboard.down('Alt'); await p.mouse.click(box.x, box.y, { button: 'right' }); await sleep(200);
  const head = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .ctxHead')].filter((x) => !x.closest('[hidden]')).map((x) => x.textContent));
  chk(head.includes('Set Layer Color') && !head.includes('Set Glyph Color'), 'Alt+Rechtsklick: Set Layer Color statt Glyph Color ' + JSON.stringify(head));
  await p.click('#ctxMenu [data-ctx-lcolor="7"]'); await p.keyboard.up('Alt'); /* wie Glyphs: Alt gedrückt halten, während man wählt */ await sleep(200);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).color === 7; }), 'Ebene hat Farbe 7 (Dark Blue)');
  // ohne Alt: Glyphenfarbe wie bisher
  await p.mouse.click(box.x, box.y, { button: 'right' }); await sleep(200);
  const head2 = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .ctxHead')].filter((x) => !x.closest('[hidden]')).map((x) => x.textContent)); await p.keyboard.press('Escape');
  chk(head2.includes('Set Glyph Color') && !head2.includes('Set Layer Color'), 'ohne Alt: Set Glyph Color');
  // Ebenen-Palette zeigt die Farbe
  const row = await p.evaluate(() => { const r = document.querySelector('[data-lkey][data-lcolor]'); return r ? r.getAttribute('style') : null; });
  chk(row && /inset 4px/.test(row), 'Ebenen-Palette: Farbstreifen ' + row);
  // speichern und wieder öffnen
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  chk(/color = 7;/.test(txt), '.glyphs: color = 7 an der Ebene');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.font.masters[0]).color === 7; }), 'Ebenenfarbe wieder gelesen');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
