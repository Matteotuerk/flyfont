// Smart Components: Eigenschaften anlegen (Pol-Ebenen automatisch), Regler im eingesetzten Teil, Speichern
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate(() => { const a = window.__ff.app, f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
    const g = f.addGlyph('_part.stem'); g.export = false; g.layers.Regular = { width: 200, paths: [{ closed: true, pts: [pt(50, 0), pt(150, 0), pt(150, 300), pt(50, 300)] }], components: [], anchors: [] };
    f.touch(); window.__ff.openEdit(['_part.stem'], true); window.__ff.runCmd('smartGlyphSettings'); }); await sleep(250);
  await p.evaluate(() => { const r = document.querySelector('#sgRows .sgRow'); r.querySelector('[data-f=name]').value = 'Height'; r.querySelector('[data-f=bottom]').value = '300'; r.querySelector('[data-f=top]').value = '700'; });
  await p.keyboard.press('Enter'); await sleep(300);
  const ks = await p.evaluate(() => { const g = window.__ff.app.font.glyph('_part.stem'); return { keys: Object.keys(g.layers), ax: g.extra && g.extra.smartAxes }; }); console.log(JSON.stringify(ks));
  ok(ks.ax && ks.ax[0].name === 'Height' && ks.keys.some((k) => /#Height=/.test(k)), 'Eigenschaft Height angelegt, Pol-Ebene automatisch erzeugt');
  const rows = await p.evaluate(() => [...document.querySelectorAll('#sidebar .lySub')].map((r) => r.textContent)); ok(rows.some((r) => /Height max/.test(r)), 'Pol-Ebene in der Layers-Palette: ' + rows.join(','));
  // Pol-Ebene auswählen und höher ziehen
  await p.click('#sidebar .lySub.smart'); await sleep(200);
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:2', 'n:0:3']); window.__ff.changed('sel'); }); await sleep(50);
  for (let i = 0; i < 4; i++) { await p.keyboard.down('Control'); await p.keyboard.press('ArrowUp'); await p.keyboard.up('Control'); } await sleep(150);
  const top = await p.evaluate(() => { const g = window.__ff.app.font.glyph('_part.stem'); const k = Object.keys(g.layers).find((x) => /#/.test(x)); return g.layers[k].paths[0].pts[2].a[1] + ' / master ' + g.layers.Regular.paths[0].pts[2].a[1]; });
  ok(/^700 \/ master 300/.test(top), 'Pol-Ebene bearbeitet, Master unverändert: ' + top);
  // in I einsetzen, Regler
  await p.evaluate(() => { const a = window.__ff.app, f = a.font; const L = f.glyph('I').layers.Regular; L.components = [{ ref: '_part.stem', x: 0, y: 0 }]; f.touch(); window.__ff.openEdit(['I'], true); a.sel = new Set(['k:0']); window.__ff.changed('sel'); }); await sleep(300);
  const pal = await p.evaluate(() => { const s = document.querySelector('[data-pal="smart"]'); return s ? s.innerText : ''; }); ok(/Height/.test(pal), 'Palette „Smart Component“ mit Regler Height');
  const hAt = () => p.evaluate(() => { const f = window.__ff.app.font; const P = f.flatPaths('I', 'Regular')[0]; return Math.max(...P.pts.map((q) => q.a[1])); });
  ok(await hAt() === 300, 'Ausgangshöhe 300');
  await p.evaluate(() => { const r = document.querySelector('[data-smart="Height"]'); r.value = 500; r.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(120);
  ok(await hAt() === 500, 'Regler beim Ziehen: Höhe 500 live');
  ok(await p.evaluate(() => !!document.querySelector('[data-smart="Height"]') && document.querySelector('[data-smart="Height"]').value === '500'), 'Regler bleibt beim Ziehen bestehen');
  await p.evaluate(() => { const r = document.querySelector('[data-smart="Height"]'); r.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150);
  ok(await hAt() === 300, 'Strg+Z: ein Schritt zurück');
  await p.keyboard.down('Control'); await p.keyboard.down('Shift'); await p.keyboard.press('z'); await p.keyboard.up('Shift'); await p.keyboard.up('Control'); await sleep(150);
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  ok(/partsSettings/.test(txt) && /piece = \{/.test(txt), 'Gespeichert mit partsSettings und piece');
  await p.evaluate((t) => window.__ff.openText(t, 'S.glyphs'), txt); await sleep(300);
  const re = await p.evaluate(() => { const f = window.__ff.app.font; const P = f.flatPaths('I', 'Regular')[0]; return [Math.max(...P.pts.map((q) => q.a[1])), JSON.stringify(f.glyph('I').layers.Regular.components[0].piece)]; });
  ok(re[0] === 500, 'Nach dem Öffnen gleiche Form (' + re.join(' ') + ')');
  await p.screenshot({ path: '/tmp/ffshots/smart-1.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
