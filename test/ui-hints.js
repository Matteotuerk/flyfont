const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  const read = await p.evaluate(() => { const f = window.__ff.app.font; let n = 0; for (const g of f.glyphs) for (const m of f.masters) n += ((g.layers[m] || {}).hints || []).filter((h) => !h.raw).length; return n; }); ok(read > 0, 'Stamm-Hints aus .glyphs gelesen (' + read + ')');
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(150);
  const before = await p.evaluate(() => (window.__ff.app.font.layer('a', window.__ff.app.master).hints || []).length);
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:0'); a.sel.add('n:0:1'); window.__ff.changed('sel'); window.__ff.runCmd('addVHint'); }); await sleep(120);
  const L = await p.evaluate(() => window.__ff.app.font.layer('a', window.__ff.app.master).hints); ok(L.length === before + 1 && L[L.length - 1].h === false, 'Add Vertical Hint');
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  const back = await p.evaluate((t) => { window.__ff.openText(t, 'R.glyphs'); const f = window.__ff.app.font; const H = f.layer('a', window.__ff.app.master).hints; return H[H.length - 1]; }, txt);
  ok(back && back.h === false && back.o.join() === '0,0' && back.t.join() === '0,1', 'Hint bleibt nach Speichern/Öffnen an denselben Punkten (' + JSON.stringify(back) + ')');
  const ex = await p.evaluate(() => window.__ff.exportFonts({ otf: true }).files.length); ok(ex === 1, 'Export mit Hints');
  await p.evaluate(() => { window.__ff.openEdit(['a'], false); const a = window.__ff.app; a.sel.clear(); window.__ff.changed('sel'); window.__ff.runCmd('removeHints'); }); await sleep(100);
  ok(await p.evaluate(() => !(window.__ff.app.font.layer('a', window.__ff.app.master).hints || []).some((h) => !h.raw)), 'Remove Hints');
  // Bezugspunkt im Info-Feld
  await p.evaluate(() => { window.__ff.openEdit(['a'], false); window.__ff.runCmd('selectAll'); }); await sleep(150);
  if (await p.evaluate(() => document.querySelector('#infoBox').hidden)) { await p.evaluate(() => window.__ff.runCmd('infoBox')); await sleep(100); }
  await p.click('[data-ibo="0"]'); await sleep(100);
  const rp = await p.evaluate(() => { const b = window.__ff.app.font.bounds('a', window.__ff.app.master); return [+document.querySelector('#ib_x').value, +document.querySelector('#ib_y').value, Math.round(b.xMin), Math.round(b.yMax)]; });
  ok(Math.abs(rp[0] - rp[2]) <= 1 && Math.abs(rp[1] - rp[3]) <= 1, 'Bezugspunkt oben links: X/Y = linke Oberkante (' + rp + ')');
  await p.evaluate(() => { const el = document.querySelector('#ib_y'); el.value = '600'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(100);
  const top = await p.evaluate(() => Math.round(window.__ff.app.font.bounds('a', window.__ff.app.master).yMax)); ok(top === 600, 'Y eintippen verschiebt die Oberkante auf 600 (' + top + ')');
  await p.click('[data-ibo="6"]');
  ok(await p.evaluate(() => { window.__ff.runCmd('shapeOrder'); const a = window.__ff.app.settings.shapeOrder === false; window.__ff.runCmd('shapeOrder'); return a && window.__ff.app.settings.shapeOrder !== false; }), 'View › Show Shape Order schaltbar');
  ok(!errs.length, 'Keine Skriptfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
