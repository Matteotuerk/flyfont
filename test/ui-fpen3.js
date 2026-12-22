// Runde 3: frei platzierte Pen Points (FT3-088), Kontur-Darstellung (FT3-081), Pfeiltasten im W-Feld (FT3-075), Verlaufsgrenzen −1…2 in der Palette (FT3-091)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const f = window.__ff.app.font; const N = (a) => ({ a, l: a.slice(), r: a.slice(), smooth: false });
    const g = f.addGlyph('pen'); for (const m of f.masters) { g.layers[m].paths = [{ closed: false, pts: [N([100, 100]), N([500, 100])], attr: { strokeWidth: 20 } }]; g.layers[m].width = 600; } window.__ff.changed('font'); window.__ff.openEdit(['pen'], false); window.__ff.setTool('select'); });
  await sleep(300);
  const L = () => p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('pen', a.master).paths[0]; return { n: P.pts.length, attr: P.attr }; });
  const height = (x) => p.evaluate((x) => { const a = window.__ff.app; const fp = a.font.flatPaths('pen', a.master); const v = fp.flatMap((P) => P.pts.filter((q) => Math.abs(q.a[0] - x) < 0.6).map((q) => q.a[1])); return v.length ? Math.round(Math.max(...v) - Math.min(...v)) : null; }, x);
  // Rechtsklick auf das Segment → Add Pen Point
  const s = await p.evaluate(() => window.__ff.screenOf([300, 100]));
  await p.mouse.click(s[0], s[1], { button: 'right' }); await sleep(250);
  const items = await p.$$eval('#ctxMenu .mi, #ctxMenu [data-i], #ctxMenu div', (x) => x.map((e) => e.textContent.trim()));
  chk(items.some((t) => /^Add Pen Point/.test(t)), 'Kontextmenü auf dem Segment: Add Pen Point');
  await p.evaluate(() => { const e = [...document.querySelectorAll('#ctxMenu *')].find((x) => x.children.length === 0 && /^Add Pen Point/.test(x.textContent.trim())); (e.closest('[data-i]') || e).click(); }); await sleep(250);
  let l = await L(); chk(l.n === 2 && l.attr.penPoints && l.attr.penPoints.length === 1 && Math.abs(l.attr.penPoints[0].t - 0.5) < 0.02, 'Pfad behält 2 Knoten, Pen Point frei bei t≈0.5 ' + JSON.stringify(l.attr.penPoints));
  chk(await p.evaluate(() => window.__ff.app.sel.has('pp:0:0')), 'neuer Pen Point ist ausgewählt');
  // Info-Feld zeigt Pen-Felder; Breite 80
  const w = await p.$('#ibpen_width'); chk(!!w, 'Info-Feld zeigt die Pen-Point-Felder');
  if (w) { await p.evaluate(() => { const e = document.querySelector('#ibpen_width'); e.value = '80'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250); }
  const hs = [await height(100), await height(300), await height(500)]; chk(hs[0] === 20 && hs[1] === 80 && hs[2] === 20, 'Kontur 20 → 80 in der Mitte → 20 ' + JSON.stringify(hs));
  if (await p.$('#ibpen_progIn')) { await p.evaluate(() => { const e = document.querySelector('#ibpen_progIn'); e.value = '5'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(200); }
  l = await L(); chk(l.attr.penPoints[0].progIn === 2, 'Verlauf im Info-Feld auf 2 begrenzt');
  // Klick wählt, Entf löscht
  await p.evaluate(() => { window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); await sleep(100);
  await p.mouse.click(s[0], s[1]); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.sel.has('pp:0:0')), 'Klick auf die Feder wählt den Pen Point');
  await p.keyboard.press('Delete'); await sleep(200); l = await L();
  chk(l.n === 2 && !l.attr.penPoints && l.attr.strokeWidth === 20, 'Entf löscht nur den Pen Point ' + JSON.stringify(l));
  // Speichern/Laden mit freiem Pen Point
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('pen', a.master).paths[0].attr.penPoints = [{ s: 0, t: 0.25, width: 60 }]; window.__ff.changed('font'); });
  const txt = await p.evaluate(() => window.__ff.glyphsText()); await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(await p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('pen', a.master).paths[0]; return P.attr && P.attr.penPoints && P.attr.penPoints[0].width === 60; }), 'freier Pen Point gespeichert und gelesen');
  // Palette: Pfeil hoch im W-Feld zweimal → +2 (FT3-075)
  await p.evaluate(() => { window.__ff.openEdit(['pen'], false); const a = window.__ff.app; a.sel = new Set(['n:0:0']); window.__ff.changed('sel'); }); await sleep(300);
  await p.evaluate(() => { const e = document.querySelector('[data-pal="stroke"] [data-stk="strokeWidth"]'); e.focus(); }); await p.keyboard.press('ArrowUp'); await sleep(150); await p.keyboard.press('ArrowUp'); await sleep(150); await p.keyboard.down('Shift'); await p.keyboard.press('ArrowUp'); await p.keyboard.up('Shift'); await sleep(150);
  l = await L(); chk(+l.attr.strokeWidth === 32, 'W-Feld: Pfeil, Pfeil, Umschalt+Pfeil = 20 → 32 (' + l.attr.strokeWidth + ')');
  // Palette: Verlauf auf −1…2 begrenzt (FT3-091)
  await p.evaluate(() => { window.__ff.runCmd('addPenPoint'); }); await sleep(200);
  await p.evaluate(() => { const e = document.querySelector('[data-pal="stroke"] [data-stk="pen:progOut"]'); e.value = '-7'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(200);
  chk(await p.evaluate(() => { const a = window.__ff.app; const q = a.font.layer('pen', a.master).paths[0].pts[0]; return q.nd.userData['com.ductus.pen'].progOut; }) === -1, 'Palette: Verlauf −7 → −1');
  // Darstellung: Ausgangspfad hellgrau, Konturumriss dunkel (Pixel auf der Mittellinie vs. Rand)
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.font.layer('pen', a.master).paths[0].attr.penPoints = undefined; delete a.font.layer('pen', a.master).paths[0].attr.penPoints; window.__ff.changed('font'); }); await sleep(250);
  const px = await p.evaluate(() => { const c = document.querySelector('#editCanvas') || document.querySelector('canvas'); const r = c.getBoundingClientRect(); const d = c.width / r.width; const g = c.getContext('2d');
    const at = (w) => { const s = window.__ff.screenOf(w); let best = 765; for (let dy = -1; dy <= 1; dy++) { const v = g.getImageData(Math.round((s[0] - r.left) * d), Math.round((s[1] - r.top) * d) + dy, 1, 1).data; best = Math.min(best, v[0] + v[1] + v[2]); } return best; };
    return { mid: at([300, 100]), edge: at([300, 116]) }; });
  chk(px.edge < px.mid && px.mid > 300, 'Kontur: Umriss dunkel, Mittelpfad hell ' + JSON.stringify(px));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
