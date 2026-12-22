// Pixel-Schrift: Pixel-Werkzeug (Variante des Pencil), Malen/Löschen/Ziehen, Filter › Pixelate…, Export
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.font.project.gridSpacing = 50; window.__ff.openEdit(['n'], false); }); await sleep(300);
  let ok = true; p.setDefaultTimeout(10000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // Rechtsklick auf Pencil → Menü mit Pixel
  await p.click('[data-tool="pencil"]', { button: 'right' }); await sleep(150);
  const items = await p.$$eval('#ctxMenu .mi .lb', (x) => x.map((e) => e.textContent)); chk(items.join() === 'Pencil,Pixel', 'Kontextmenü Pencil/Pixel ' + items);
  await p.evaluate(() => { [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.includes('Pixel')).click(); }); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.tool === 'pencil' && window.__ff.app.settings.pencilKind === 'pixel'), 'Pixel-Werkzeug aktiv');
  chk(/Pixel/.test(await p.$eval('[data-tool="pencil"]', (e) => e.dataset.tip)), 'Werkzeug-Tipp zeigt Pixel');
  const nPix = () => p.evaluate(() => { const a = window.__ff.app; return a.font.layer('n', a.master).components.filter((c) => c.ref === 'pixel').map((c) => c.x + ',' + c.y); });
  const at = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  let s = await at(125, 325); await p.mouse.click(s[0], s[1]); await sleep(200);
  chk(await p.evaluate(() => /pixel/.test((document.getElementById('dlgBody') || {}).textContent || '') && !window.__ff.app.font.glyph('pixel')), 'erster Klick fragt, ob die Glyphe „pixel“ angelegt werden soll (Handbuch)');
  await p.click('#dlgBtns .primary'); await sleep(200); s = await at(125, 325); await p.mouse.click(s[0], s[1]); await sleep(150);
  chk(await p.evaluate(() => !!window.__ff.app.font.glyph('pixel') && window.__ff.app.font.glyph('pixel').export === false), 'Glyphe „pixel“ angelegt, nicht exportiert');
  chk(JSON.stringify(await nPix()) === '["100,300"]', 'Klick setzt Pixel in Zelle 100,300 ' + JSON.stringify(await nPix()));
  await p.mouse.click(s[0], s[1]); await sleep(150); chk((await nPix()).length === 0, 'zweiter Klick löscht Pixel');
  // Ziehen malt eine Reihe
  const a0 = await at(25, 425), a1 = await at(275, 425); await p.mouse.move(a0[0], a0[1]); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(a0[0] + (a1[0] - a0[0]) * i / 10, a0[1]); await sleep(15); } await p.mouse.up(); await sleep(150);
  const row = await nPix(); chk(row.length === 6 && row.every((k) => k.endsWith(',400')), 'Ziehen malt 6 Pixel ' + JSON.stringify(row));
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150);
  chk((await nPix()).length === 0, 'Undo nimmt Zug als Ganzes zurück');
  // Filter › Pixelate auf a
  await p.evaluate(() => { window.__ff.app.font.project.gridSpacing = 20; window.__ff.openEdit(['a'], false); }); await sleep(200);
  await p.evaluate(() => { window.__ff.runCmd('fPixelate'); }); await sleep(200);
  await p.click('#pxK'); await p.click('#dlgBtns [data-i="1"]'); await sleep(300);
  const pa = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return { n: L.components.filter((c) => c.ref === 'pixel').length, paths: L.paths.length, bg: L.background && L.background.paths.length }; });
  chk(pa.n > 20 && pa.paths === 0 && pa.bg > 0, 'Pixelate: ' + JSON.stringify(pa));
  await p.screenshot({ path: '/tmp/ffshots/pixel.png' });
  const ex = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true }); return r.files.length; }); chk(ex >= 1, 'Export mit Pixel-Komponenten');
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/ref = pixel;|name = pixel;/.test(txt), 'Datei enthält pixel');
  // zurück zum Pencil
  await p.click('[data-tool="pencil"]', { button: 'right' }); await sleep(100);
  await p.evaluate(() => { [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.includes('Pencil')).click(); }); await sleep(100);
  chk(await p.evaluate(() => window.__ff.app.settings.pencilKind === 'pencil'), 'zurück auf Pencil');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
