// Komponenten-Extras: Schrägstellung, Bezugspunkt-Position/Größe, Mask, Reverse, Formfarben für Komponenten
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.infoBox = true; window.__ff.openEdit(['Adieresis'], false); }); await sleep(250);
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('k:1'); window.__ff.changed('sel'); }); await sleep(150);
  const setF = async (id, v) => { await p.evaluate((id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, id, v); await sleep(120); };
  const c = () => p.evaluate(() => window.__ff.app.font.layer('Adieresis', window.__ff.app.master).components[1]);
  const fields = await p.evaluate(() => ['ib_cslant', 'ib_cbx', 'ib_cby', 'ib_cbw', 'ib_cbh'].map((id) => document.getElementById(id) ? document.getElementById(id).value : null));
  ok(fields.every((x) => x != null), 'Info-Feld der Komponente: Schrägstellung, X, Y, W, H (' + fields.join(' | ') + ')');
  ok(await p.evaluate(() => document.querySelectorAll('#infoBox .ib-ref button').length === 9), 'Bezugspunkt 3×3 im Komponenten-Teil');
  // Schrägstellung
  const w0 = +fields[3];
  await setF('ib_cslant', '12'); const c1 = await c(); ok(c1.slant && c1.slant[0] === 12 && c1.slant[1] === 0, 'Schrägstellung 12° gesetzt');
  const w1 = await p.evaluate(() => +document.getElementById('ib_cbw').value); ok(w1 > w0, 'Komponente wird durch Schrägstellung breiter: ' + w0 + ' → ' + w1);
  let txt = await p.evaluate(() => window.__ff.glyphsText()); ok(/slant = \(12,0\);/.test(txt), '.glyphs speichert slant = (12,0)');
  const re = await p.evaluate((t) => { window.__ff.openText(t, 'R.glyphs'); const f = window.__ff.app.font; const k = f.layer('Adieresis', f.masters[0]).components[1]; return k.slant; }, txt); ok(re && re[0] === 12, 'Wieder geöffnet: slant bleibt');
  ok(await p.evaluate(() => window.__ff.exportFonts({ otf: true }).files.length === 1), 'Export mit schräger Komponente');
  await p.evaluate(() => { window.__ff.openEdit(['Adieresis'], false); const a = window.__ff.app; a.sel.clear(); a.sel.add('k:1'); window.__ff.changed('sel'); }); await sleep(150);
  await setF('ib_cslant', '0'); ok(!(await c()).slant, 'Schrägstellung 0 entfernt den Wert');
  // Position über Bezugspunkt (unten links = 6)
  await p.evaluate(() => { window.__ff.app.settings.ibOrigin = 6; window.__ff.changed('sel'); }); await sleep(100);
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('Adieresis', a.master).components[1].alignment = -1; window.__ff.changed('sel'); }); await sleep(80); /* Handbuch: Position wirkt nur ohne automatische Ausrichtung */
  const bx = await p.evaluate(() => +document.getElementById('ib_cbx').value); const x0 = (await c()).x;
  await setF('ib_cbx', String(bx + 30)); ok(Math.abs((await c()).x - (x0 + 30)) < 0.01, 'X des Bezugspunkts verschiebt die Komponente um 30');
  // Breite über W, Bezugspunkt bleibt stehen
  const bw = await p.evaluate(() => +document.getElementById('ib_cbw').value), bx2 = await p.evaluate(() => +document.getElementById('ib_cbx').value);
  await setF('ib_cbw', String(bw * 2)); const after = await p.evaluate(() => [+document.getElementById('ib_cbw').value, +document.getElementById('ib_cbx').value]);
  ok(Math.abs(after[0] - bw * 2) < 0.1 && Math.abs(after[1] - bx2) < 0.1 && Math.abs((await c()).sx - 2) < 0.001, 'W verdoppelt die Breite, linke Kante bleibt (' + after.join(', ') + ')');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(100); ok(!(await c()).sx, 'Strg+Z');
  // Mask und Reverse: Glyphe aus Rechteck + darübergelegter Komponente
  await p.evaluate(() => { const a = window.__ff.app; const f = a.font; window.__ff.addGlyphsFrom('maskTest'); const L = f.layer('maskTest', a.master); L.width = 600;
    const sq = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((q) => ({ a: q, l: q.slice(), r: q.slice() })) });
    window.__ff.addGlyphsFrom('dotTest'); const D = f.layer('dotTest', a.master); D.paths = [sq(200, 200, 400, 400)]; L.paths = [sq(100, 100, 500, 500)]; L.components = [{ ref: 'dotTest', x: 0, y: 0 }];
    window.__ff.openEdit(['maskTest'], false); a.sel.clear(); a.sel.add('k:0'); window.__ff.changed('sel'); }); await sleep(200);
  ok(await p.evaluate(() => !!document.querySelector('#sidebar [data-cattr="mask"]') && !!document.querySelector('#sidebar [data-cattr="reverse"]')), 'Seitenleiste „Component“ mit Mask und Reverse');
  const clickAttr = (k) => p.evaluate((k) => { const el = document.querySelector('#sidebar [data-cattr="' + k + '"]'); el.checked = !el.checked; el.dispatchEvent(new Event('change', { bubbles: true })); }, k);
  await clickAttr('mask'); await sleep(120);
  const m = await p.evaluate(() => { const a = window.__ff.app; const fp = a.font.flatPaths('maskTest', a.master); const ar = (P) => { let s = 0; const q = P.pts; for (let i = 0; i < q.length; i++) { const u = q[i].a, v = q[(i + 1) % q.length].a; s += u[0] * v[1] - v[0] * u[1]; } return s / 2; }; const A = fp.map(ar); return { n: fp.length, attr: a.font.layer('maskTest', a.master).components[0].attr, hole: A.length === 2 && Math.sign(A[0]) !== Math.sign(A[1]) }; });
  ok(m.attr && m.attr.mask === 1 && m.n === 2 && m.hole, 'Mask: Komponente schneidet ein Loch, Umriss = außen + innen (' + m.n + ' Pfade)');
  txt = await p.evaluate(() => window.__ff.glyphsText()); ok(/ref = dotTest;[\s\S]{0,40}|attr = \{\s*mask = 1;/.test(txt) && /mask = 1;/.test(txt), '.glyphs speichert attr mask = 1');
  ok(await p.evaluate(() => window.__ff.exportFonts({ otf: true }).files.length === 1), 'Export mit Masken-Komponente');
  await clickAttr('mask'); await sleep(80); await clickAttr('reverse'); await sleep(120);
  const rv = await p.evaluate(() => { const a = window.__ff.app; const fp = a.font.flatPaths('maskTest', a.master); const ar = (P) => { let s = 0; const q = P.pts; for (let i = 0; i < q.length; i++) { const u = q[i].a, v = q[(i + 1) % q.length].a; s += u[0] * v[1] - v[0] * u[1]; } return s / 2; }; return { areas: fp.map(ar), attr: a.font.layer('maskTest', a.master).components[0].attr }; });
  ok(rv.attr && rv.attr.reverse === 1 && !rv.attr.mask && Math.sign(rv.areas[0]) !== Math.sign(rv.areas[1]), 'Reverse: Komponente läuft andersherum (' + rv.areas.join(', ') + ')');
  ok(await p.evaluate(() => window.__ff.exportFonts({ otf: true }).files.length === 1), 'Export mit umgekehrter Komponente');
  // Formfarben auch für Komponenten (mehrere Master): ohne Fehler zeichnen
  await p.evaluate(() => { window.__ff.app.settings.shapeOrder = true; window.__ff.changed('sel'); }); await sleep(150);
  await p.screenshot({ path: '/tmp/ffshots/compattr.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
