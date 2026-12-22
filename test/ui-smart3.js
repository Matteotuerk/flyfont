// Handbuch D103: Smart Glyph Settings – Abschnitt „Layers“: Ebenen den Enden (Min/Max) je Eigenschaft zuordnen, kombinierte Ebene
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
  await p.click('#sgAdd'); await sleep(80);
  await p.evaluate(() => { const r = document.querySelectorAll('#sgRows .sgRow')[1]; r.querySelector('[data-f=name]').value = 'Width'; r.querySelector('[data-f=bottom]').value = '100'; r.querySelector('[data-f=top]').value = '200'; });
  await p.click('#dlgBtns [data-i="1"]'); await sleep(250);
  const k1 = await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('_part.stem').layers)); ok(k1.length === 3, 'zwei Pol-Ebenen angelegt ' + k1.join('|'));
  p.evaluate(() => { window.__ff.runCmd('smartGlyphSettings'); }); await sleep(250);
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-sgtab]')].map((x) => x.textContent).join() === 'Properties,Layers'), 'zwei Reiter Properties / Layers (Handbuch)');
  await p.click('[data-sgtab="layers"]'); await sleep(80);
  ok(await p.evaluate(() => document.querySelectorAll('.sgLItem').length === 3), 'Reiter Layers: Master + 2 Pol-Ebenen in der Seitenleiste');
  ok(await p.evaluate(() => document.querySelectorAll('.sgPole').length === 2 && document.querySelectorAll('[data-sgpole="bottom"]:checked').length === 2), 'Master-Ebene: beide Eigenschaften auf Minimum');
  await p.evaluate(() => document.querySelectorAll('.sgLItem')[1].click()); await sleep(60);
  ok(await p.evaluate(() => document.querySelectorAll('[data-sgpole="top"]:checked').length === 1), 'Pol-Ebene: ein Maximum-Häkchen');
  await p.click('#sgAddLayer'); await sleep(80);
  ok(await p.evaluate(() => document.querySelectorAll('.sgLItem').length === 4), '+ Layer: neue Ebene');
  for (let i = 0; i < 2; i++) { await p.evaluate((i) => { const c = document.querySelectorAll('[data-sgpole="top"]')[i]; c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }, i); await sleep(40); }
  await p.click('#dlgBtns [data-i="1"]'); await sleep(250);
  const k2 = await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('_part.stem').layers)); const comb = k2.find((k) => /Height=oben/.test(k) && /Width=oben/.test(k));
  ok(!!comb, 'kombinierte Ebene (beide Max) ' + k2.join('|'));
  const t = await p.evaluate(() => window.__ff.glyphsText()); ok(/partSelection = \{\s*Height = 2;\s*Width = 2;\s*\}/.test(t), 'als partSelection mit beiden Eigenschaften gespeichert');
  // Zuordnung entfernen: Ebene wird normale Ebene
  p.evaluate(() => { window.__ff.runCmd('smartGlyphSettings'); }); await sleep(250);
  await p.click('[data-sgtab="layers"]'); await sleep(80);
  await p.evaluate(() => { const items = [...document.querySelectorAll('.sgLItem')]; items.find((x) => /Height=oben.*Width=oben|Width=oben.*Height=oben/.test(x.title + x.textContent) || /oben.*oben/.test(x.textContent)).click(); }); await sleep(60);
  for (let i = 0; i < 2; i++) { await p.evaluate(() => { const c = document.querySelector('[data-sgpole]:checked'); if (!c) return; c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(40); }
  await p.click('#dlgBtns [data-i="1"]'); await sleep(250);
  const k3 = await p.evaluate(() => { const g = window.__ff.app.font.glyph('_part.stem'); return Object.keys(g.layers).map((k) => k + ':' + ((g.layers[k].meta || {}).kind || 'master')); });
  ok(!k3.some((k) => /Height=oben, Width=oben|Width=oben, Height=oben/.test(k)) && k3.some((k) => /:backup$/.test(k)), 'ohne Zuordnung = normale Ebene ' + k3.join('|'));
  // − entfernt die gewählte Eigenschaft (nicht nur die letzte)
  p.evaluate(() => { window.__ff.runCmd('smartGlyphSettings'); }); await sleep(250);
  await p.evaluate(() => document.querySelectorAll('#sgRows .sgRow')[0].click()); await p.click('#sgDel'); await sleep(60);
  ok(await p.evaluate(() => [...document.querySelectorAll('#sgRows [data-f=name]')].map((x) => x.value).join() === 'Width'), '− entfernt die gewählte Eigenschaft (Height)');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(150);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
