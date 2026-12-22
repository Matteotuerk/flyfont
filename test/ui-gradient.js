// Handbuch F134: Farbverläufe in Ebenen mit voller Farbe: Art (linear/radial), Stopps, Knöpfe in der Edit-Ansicht ziehen, Speichern, Export COLRv1
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.settings.sidebar = true; window.__ff.openEdit(['a'], false); }); await sleep(300);
  await p.click('[data-pal="colors"] [data-cl="addFull"]'); await sleep(250);
  const set = (sel, v) => p.evaluate((sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, sel, v);
  /* Handbuch: „+“ neben Attributes → Gradient */
  await p.click('[data-pal="attributes"] [data-at="plus"]'); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Gradient').click()); await sleep(200);
  chk(!(await p.$('[data-pal="attributes"] [data-at="fc"]')), 'Fill-Zeile verschwindet mit Verlauf');
  const G = () => p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('a', a.master).assoc[a.subLayer.i]; return JSON.parse(JSON.stringify(S.paths.map((P) => (P.attr || {}).gradient))); });
  let g = await G(); chk(g.length && g.every((x) => x && x.colors.length === 2 && !x.type), 'Linearer Verlauf mit 2 Stopps ' + JSON.stringify(g[0]));
  chk(await p.$$eval('[data-pal="attributes"] .grKnob', (x) => x.length) === 2 && !!(await p.$('[data-pal="attributes"] .grBar')), 'Verlaufsbalken mit 2 Knöpfen');
  await p.click('[data-pal="attributes"] .grKnob[data-i="1"]'); await sleep(150);
  await set('[data-pal="attributes"] [data-gr="col"][data-i="1"]', '#e5484d'); await sleep(150);
  g = await G(); chk(g[0].colors[1][0][0] === 229 && g[0].colors[1][0][1] === 72, 'Knopf anklicken, Farbe des Stopps geändert');
  { const r = await p.$eval('[data-pal="attributes"] .grBar', (e) => { const q = e.getBoundingClientRect(); return [q.left + q.width * 0.25, q.top + q.height / 2]; }); await p.mouse.click(r[0], r[1]); await sleep(200); }
  g = await G(); chk(g[0].colors.length === 3 && Math.abs(g[0].colors[1][1] - 0.25) < 0.02, 'Klick auf den Balken setzt einen Stopp bei 25 % ' + JSON.stringify(g[0].colors.map((c) => c[1])));
  { const k = await p.$eval('[data-pal="attributes"] .grKnob[data-i="1"]', (e) => { const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); await p.mouse.move(k[0], k[1]); await p.mouse.down(); await p.mouse.move(k[0] + 5, k[1] + 60, { steps: 5 }); await p.mouse.up(); await sleep(200); }
  g = await G(); chk(g[0].colors.length === 2, 'Knopf vom Balken wegziehen entfernt den Stopp');
  { const r = await p.$eval('[data-pal="attributes"] .grBar', (e) => { const q = e.getBoundingClientRect(); return [q.left + q.width * 0.5, q.top + q.height / 2]; }); await p.mouse.click(r[0], r[1]); await sleep(200); }
  g = await G(); chk(g[0].colors.length === 3 && Math.abs(g[0].colors[1][1] - 0.5) < 0.02, 'Stopp in der Mitte ergänzt');
  // Knopf am Ende ziehen
  const pts0 = await p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('a', a.master).assoc[a.subLayer.i]; return JSON.stringify(S.paths.map((P) => P.pts.map((q) => q.a))); });
  const K = await p.evaluate(() => window.__ffGrad.knobs()); chk(!!K, 'Knöpfe vorhanden ' + JSON.stringify(K));
  const E = await p.evaluate((q) => window.__ff.screenOf(q), K.e); const Z = await p.evaluate((q) => window.__ff.screenOf(q), [K.s[0], K.s[1] + 300]);
  await p.mouse.move(E[0], E[1]); await p.mouse.down(); await p.mouse.move(Z[0], Z[1], { steps: 6 }); await p.mouse.up(); await sleep(200);
  g = await G(); chk(Math.abs(g[0].end[0]) < 0.05 && g[0].end[1] > 0.5, 'Endknopf gezogen → end ' + JSON.stringify(g[0].end));
  chk(await p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('a', a.master).assoc[a.subLayer.i]; return JSON.stringify(S.paths.map((P) => P.pts.map((q) => q.a))); }) === pts0, 'Ziehen am Knopf verschiebt keine Punkte');
  await p.click('[data-pal="attributes"] [data-gr="type"][data-v="radial"]'); await sleep(150); g = await G(); chk(g[0].type === 'circle', 'Radial über das Symbol');
  chk(await p.evaluate(() => { const K = window.__ffGrad.knobs(); return !!K; }), 'Radial: Knopf für den Ursprung');
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/gradient = \{/.test(txt) && /type = circle;/.test(txt), 'Verlauf wird gespeichert');
  fs.mkdirSync('/tmp/ffshots', { recursive: true });
  const d = await p.evaluate(() => Array.from(window.__ff.exportFonts({ ttf: true }).files[0].data)); fs.writeFileSync('/tmp/ffshots/grad.ttf', Buffer.from(d));
  const o = execFileSync('/tmp/ttfa/v/bin/python', ['-c', "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/grad.ttf'); c=f['COLR']; print(c.version, 'RadialGradient' in str(c.table.BaseGlyphList.BaseGlyphPaintRecord[0].Paint.__dict__) or 'Radial' in repr(c.table.BaseGlyphList.toXML if False else [x.Paint.Format for x in c.table.BaseGlyphList.BaseGlyphPaintRecord]))"]).toString();
  chk(/^1 /.test(o), 'Export COLRv1 ' + o.trim());
  { /* F137: SVG-Tabelle aus Farbebenen mit Verlauf */ const d2 = await p.evaluate(() => { window.__ff.app.font.project.svgTable = true; return Array.from(window.__ff.exportFonts({ ttf: true }).files[0].data); }); fs.writeFileSync('/tmp/ffshots/grad2.ttf', Buffer.from(d2));
    const o2 = execFileSync('/tmp/ttfa/v/bin/python', ['-c', "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/grad2.ttf')\nprint(f['SVG '].docList[0][0][:600])"]).toString();
    chk(/<(radial|linear)Gradient id="g\d+_\d+" gradientUnits="userSpaceOnUse"/.test(o2) && /<stop offset=/.test(o2) && /fill="url\(#g/.test(o2), 'SVG-Tabelle mit Verlauf ' + o2.slice(0, 160)); }
  { /* F136/F135: Glyph as Image als SVG und PDF in Farbe mit Verlauf */ await p.evaluate(() => { window.__blobs = []; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__blobs.push(bl); return o(bl); }; HTMLAnchorElement.prototype.click = function () {}; });
    for (const fm of ['svg', 'pdf']) { await p.evaluate(() => { window.__ff.runCmd('fGlyphImage'); }); await sleep(250); await p.select('#giF', fm); await p.click('#dlgBtns [data-i="1"]'); await sleep(400); }
    const [sv, pd] = await p.evaluate(async () => Promise.all(window.__blobs.slice(-2).map((b) => b.text())));
    chk(/<(radial|linear)Gradient id="gr\d+"/.test(sv) && /fill="url\(#gr\d+\)"/.test(sv), 'Glyph as Image SVG mit Verlauf');
    require('fs').writeFileSync('/tmp/ffshots/grad.pdf', pd); chk(/\/ShadingType [23]/.test(pd) && /\/Sh0 sh/.test(pd), 'Glyph as Image PDF mit Verlauf (Shading)'); }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
