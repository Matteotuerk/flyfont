// Akzent-Video: Mark-Vorschau am Anker, Make First, Lock Component, Show Glyph in Font View, Suchliste für Komponentennamen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'A.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/gf/Nunito.glyphs', 'utf8')); await sleep(300);
  // 1) Mark-Vorschau: Anker top in o wählen
  await p.evaluate(() => { const a = window.__ff.app; a.settings.infoBox = true; window.__ff.openEdit(['o'], false); }); await sleep(200);
  const px = async () => p.evaluate(() => { const c = document.querySelector('#editView canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] !== d[i + 1] || d[i] < 250) n++; return n; });
  const n0 = await px();
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('o', a.master); const k = L.anchors.findIndex((x) => x.name === 'top'); a.sel.clear(); a.sel.add('a:' + k); window.__ff.changed('sel'); }); await sleep(200);
  const n1 = await px(); ok(n1 > n0 + 200, 'Anker „top“ gewählt: passende Marks erscheinen als graue Vorschau (' + n0 + ' → ' + n1 + ' Pixel)');
  await p.screenshot({ path: '/tmp/ffshots/markpreview.png' });
  // 2) Kontextmenü an Komponente
  await p.evaluate(() => { const a = window.__ff.app; window.__ff.openEdit(['aacute'], false); a.sel.clear(); a.sel.add('k:1'); window.__ff.changed('sel'); }); await sleep(150);
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'edit', x: 400, y: 300 } }))); await sleep(100);
  const menu = await p.evaluate(() => document.querySelector('#ctxMenu').textContent);
  ok(['Make First', 'Decompose', 'Disable Automatic Alignment', 'Lock Component', 'Show Glyph in Font View'].every((x) => menu.includes(x)), 'Kontextmenü: Make First, Decompose, Automatic Alignment, Lock Component, Show Glyph in Font View');
  ok(menu.indexOf('Make First') < menu.indexOf('Lock Component'), 'Reihenfolge wie Glyphs: Make First zuerst');
  await p.keyboard.press('Escape');
  const refs = () => p.evaluate(() => { const a = window.__ff.app; return a.font.layer('aacute', a.master).components.map((c) => c.ref).join(' '); });
  const r0 = await refs(); await p.evaluate(() => window.__ff.runCmd('makeFirstComp')); await sleep(80);
  const r1 = await refs(); ok(r1.split(' ')[0] === r0.split(' ')[1] && await p.evaluate(() => window.__ff.app.sel.has('k:0')), 'Make First: ' + r0 + ' → ' + r1);
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(80); ok(await refs() === r0, 'Strg+Z');
  // Lock
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('k:1'); window.__ff.runCmd('lockComp'); }); await sleep(80);
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('aacute', a.master).components[1].locked === true && a.sel.size === 0; }), 'Lock Component sperrt die Komponente');
  ok(/locked = 1;/.test(await p.evaluate(() => window.__ff.glyphsText())), '.glyphs speichert locked = 1');
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'edit', x: 400, y: 300 } }))); await sleep(100);
  ok(/Unlock Components/.test(await p.evaluate(() => document.querySelector('#ctxMenu').textContent)), 'Rechtsklick ohne Auswahl bietet Unlock Components');
  await p.keyboard.press('Escape'); await p.evaluate(() => window.__ff.runCmd('unlockComps')); await sleep(80);
  ok(await p.evaluate(() => { const a = window.__ff.app; return !a.font.layer('aacute', a.master).components[1].locked; }), 'Entsperrt');
  // 3) Suchliste für den Komponentennamen
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('k:1'); window.__ff.changed('sel'); }); await sleep(150);
  await p.focus('#ib_cref'); await sleep(100);
  ok(await p.evaluate(() => { const x = document.getElementById('compPick'); return x && !x.hidden && x.querySelectorAll('.cpRow').length > 5; }), 'Klick ins Namensfeld öffnet Trefferliste mit Vorschau');
  await p.keyboard.type('gravec'); await sleep(120);
  const list = await p.evaluate(() => [...document.querySelectorAll('#compPick .cpRow')].map((r) => r.textContent).slice(0, 4).join(' | '));
  ok(/gravecomb/.test(list) && /0300/.test(list), 'Filter „gravec“: ' + list);
  await p.keyboard.press('Enter'); await sleep(150);
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('aacute', a.master).components[1].ref; }) === 'gravecomb', 'Enter übernimmt den ersten Treffer: Komponente getauscht');
  // 4) Show Glyph in Font View
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('k:1'); window.__ff.runCmd('showInFontView'); }); await sleep(250);
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.tabs[a.tab].type === 'font' && a.fontSel.size === 1 && a.fontSel.has('gravecomb'); }), 'Show Glyph in Font View: Übersicht, gravecomb gewählt');
  await p.screenshot({ path: '/tmp/ffshots/showinfont.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
