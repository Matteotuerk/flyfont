// Pen Points wie Glyphs: Knoten eines Pfads mit Kontur bekommen eigene Breite/Winkel/Lage, dazwischen übergeblendet; Join und Offset in Prozent
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const f = window.__ff.app.font; const N = (a) => ({ a, l: a.slice(), r: a.slice(), smooth: false });
    const g = f.addGlyph('pen'); for (const m of f.masters) { g.layers[m].paths = [{ closed: false, pts: [N([100, 100]), N([300, 100]), N([500, 100])], attr: { strokeWidth: 20 } }]; g.layers[m].width = 600; } window.__ff.changed('font'); window.__ff.openEdit(['pen'], false); });
  await sleep(300);
  const height = () => p.evaluate(() => { const a = window.__ff.app; const fp = a.font.flatPaths('pen', a.master); const ys = (x) => fp.flatMap((P) => P.pts.filter((q) => Math.abs(q.a[0] - x) < 0.6).map((q) => q.a[1])); const h = (x) => { const v = ys(x); return v.length ? Math.round(Math.max(...v) - Math.min(...v)) : null; }; return [h(100), h(300), h(500)]; });
  chk(JSON.stringify(await height()) === '[20,20,20]', 'ohne Pen Points überall 20');
  // letzten Punkt wählen, Kontextmenü zeigt Add Pen Point
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:2']); window.__ff.changed('sel'); const s = window.__ff.screenOf ? null : null; });
  const ctx = await p.evaluate(() => { const a = window.__ff.app; const pt = window.__ff.screenOf([500, 100]); window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: 300, y: 300, where: 'edit' } })); return document.querySelector('#ctxMenu').textContent; });
  chk(/Add Pen Point/.test(ctx), 'Kontextmenü: Add Pen Point');
  await p.evaluate(() => { document.querySelector('#ctxMenu').hidden = true; window.__ff.runCmd('addPenPoint'); }); await sleep(200);
  // in der Stroke-Palette Breite 80 setzen
  const inp = await p.$('[data-pal="stroke"] [data-stk="pen:width"]'); chk(!!inp, 'Stroke-Palette zeigt den Pen Point');
  if (inp) { await p.evaluate(() => { const e = document.querySelector('[data-pal="stroke"] [data-stk="pen:width"]'); e.value = '80'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(200); }
  const h2 = await height(); chk(h2[0] === 20 && h2[2] === 80 && h2[1] > 20 && h2[1] < 80, 'Breite blendet von 20 auf 80 über ' + JSON.stringify(h2));
  // Speichern/Laden
  const txt = await p.evaluate(() => window.__ff.glyphsText()); await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(await p.evaluate(() => { const a = window.__ff.app; const q = a.font.layer('pen', a.master).paths[0].pts[2]; return !!(q.nd && q.nd.userData && q.nd.userData['com.ductus.pen'] && q.nd.userData['com.ductus.pen'].width === 80); }), 'Pen Point gespeichert und wieder gelesen');
  // Offset in Prozent und Join
  await p.evaluate(() => { window.__ff.openEdit(['pen'], false); const a = window.__ff.app; a.sel = new Set(['n:0:0']); window.__ff.changed('sel'); }); await sleep(300);
  const pc = await p.$('[data-pal="stroke"] [data-stk="pctIn"]'); await pc.evaluate((e) => { e.focus(); e.select(); }); await pc.type('-100'); await p.keyboard.press('Tab'); await sleep(200);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('pen', a.master).paths[0].attr.strokePos; }) === 1, 'Position −100 % (links) → strokePos 1 ' + await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('pen', a.master).paths[0].attr) + document.querySelector('[data-stk="pctIn"]')?.value; }));
  chk(await p.evaluate(() => document.querySelectorAll('[data-pal="stroke"] button[data-stk="lineJoin"]').length === 4), "Join-Symbolknöpfe in der Palette (Miter, Round, Bevel, Round Full)");
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
