// Bedien-Abgleich P-D28–D32: Farbebenen in der Layers-Palette (eingerückt unter dem Master) und Kontextmenü Color Palette / Color / iColor / svg
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.settings.sidebar = true; window.__ff.openEdit(['A'], false); }); await sleep(300);
  await p.evaluate(() => window.__ff.runCmd('addLayerCopy')); await sleep(200);
  const key = await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('A').layers).find((k) => k.startsWith('~')));
  chk(!!key, 'Zusatz-Ebene angelegt ' + key);
  const row = await p.$('[data-lkey="' + key + '"]'); const bb = await row.boundingBox();
  await p.mouse.click(bb.x + 20, bb.y + bb.height / 2, { button: 'right' }); await sleep(200);
  const items = await p.$$eval('#ctxMenu .mi', (els) => els.map((e) => e.textContent.trim()));
  chk(['Color Palette', 'Color', 'iColor', 'svg'].every((x) => items.includes(x)), 'Kontextmenü der Ebene: Color Palette, Color, iColor, svg');
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Color Palette').click()); await sleep(300);
  const st = await p.evaluate((k) => { const a = window.__ff.app; const g = a.font.glyph('A'); const FL = g.layers[a.master]; return { gone: !g.layers[k], n: (FL.assoc || []).length, name: FL.assoc && FL.assoc[0].name, sub: a.subLayer, rows: [...document.querySelectorAll('.layerRow.lyColor')].map((r) => r.textContent + (r.classList.contains('on') ? '*' : '')) }; }, key);
  chk(st.gone && st.n === 1 && st.name === 'Color 0', 'Ebene ist jetzt Farbebene „Color 0“ des Masters ' + JSON.stringify(st));
  chk(st.rows.length === 1 && /Color 0\*/.test(st.rows[0]), 'Layers-Liste zeigt die Farbebene eingerückt und aktiv');
  // P-D33: Farbfeld rechts → Palettenfarbe wählen
  await p.evaluate(() => { const pj = window.__ff.app.font.project; pj.customParams = (pj.customParams || []).concat([{ name: 'Color Palettes', value: [['255,0,0,255', '0,0,255,255']] }]); window.__ff.changed('layer'); }); await sleep(200);
  const sw = await p.$('.layerRow.lyColor .clSw'); chk(!!sw, 'Farbfeld rechts vom Ebenennamen');
  if (sw) { await sw.click(); await sleep(200); const its = await p.$$eval('#ctxMenu .mi', (els) => els.map((e) => e.textContent.trim())); chk(its.length >= 3, 'Palettenfarben zur Wahl ' + its.join('|'));
    await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => /^1\s/.test(e.textContent.trim())).click()); await sleep(200);
    chk(await p.evaluate(() => { const a = window.__ff.app; const X = a.font.layer('A', a.master).assoc[0]; return X.attr.colorPalette === 1 && X.name === 'Color 1'; }), 'Farbe 1 gesetzt, Ebene heißt „Color 1“'); }
  const sigM = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .ctxHead')].filter((x) => !x.closest('[hidden]')).map((x) => x.textContent).join());
  // Farbebene per Kontextmenü in iColor wandeln
  const cr = await (await p.$('.layerRow.lyColor')).boundingBox();
  await p.mouse.click(cr.x + 20, cr.y + cr.height / 2, { button: 'right' }); await sleep(200);
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'svg').click()); await sleep(300);
  const nm = await p.evaluate(() => { const a = window.__ff.app; const FL = a.font.layer('A', a.master); return FL.assoc.map((x) => x.name + ':' + JSON.stringify(x.attr)).join(); });
  chk(/^svg:\{"svg":1\}$/.test(nm), 'Farbebene → svg ' + nm);
  // Klick auf Master-Zeile verlässt die Farbebene, Klick auf die Farbzeile wählt sie
  const mr = await (await p.$('.layerRow.lyMaster')).boundingBox(); await p.mouse.click(mr.x + 40, mr.y + mr.height / 2); await sleep(200);
  chk(await p.evaluate(() => !window.__ff.app.subLayer), 'Master-Zeile: Farbebene verlassen');
  const cr2 = await (await p.$('.layerRow.lyColor')).boundingBox(); await p.mouse.click(cr2.x + 40, cr2.y + cr2.height / 2); await sleep(200);
  chk(await p.evaluate(() => !!window.__ff.app.subLayer && window.__ff.app.subLayer.i === 0), 'Farbzeile wählt die Ebene zum Bearbeiten');
  // Speichern/Laden: bleibt Spezialebene
  const t = await p.evaluate(() => window.__ff.glyphsText()); chk(/svg = 1;/.test(t) || /"svg" = 1|svg = 1/.test(t), 'svg-Ebene in der .glyphs-Datei');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
