// Tab/Umschalt-Tab, LSB/RSB-Kürzel, Glyphe in der Breite verschieben, ==-Schlüssel (nur ein Master), Transform Metrics
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.infoBox = true; window.__ff.openEdit(['a'], false); window.__ff.setTool('select'); }); await sleep(200);
  // 1) Tab: Punkte und Griffe in Pfadreihenfolge
  const sel = () => p.evaluate(() => [...window.__ff.app.sel].join(' '));
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0']); window.__ff.changed('sel'); }); await sleep(50);
  const seq = []; for (let i = 0; i < 4; i++) { await p.keyboard.press('Tab'); await sleep(40); seq.push(await sel()); }
  ok(seq.join(' ') === 'n:0:1 h:0:1:r h:0:2:l n:0:2', 'Tab: Gerade überspringt Griffe, Kurve geht Punkt → Griff → Griff → Punkt: ' + seq.join(', '));
  await p.keyboard.down('Shift'); await p.keyboard.press('Tab'); await p.keyboard.up('Shift'); await sleep(40); ok(await sel() === 'h:0:2:l', 'Umschalt+Tab zurück');
  // 2) LSB/RSB per Tastatur, Glyphe verschieben
  await p.evaluate(() => { window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); await sleep(50);
  const m = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const bb = a.font.bounds('a', a.master); return { l: Math.round(bb.xMin), r: Math.round(L.width - bb.xMax), w: L.width }; });
  const m0 = await m();
  await p.keyboard.down('Alt'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Alt'); await sleep(60);
  const m1 = await m(); ok(m1.l === m0.l - 1 && m1.r === m0.r, 'Alt+→ macht LSB 1 kleiner (' + m0.l + ' → ' + m1.l + ')');
  await p.keyboard.down('Control'); await p.keyboard.down('Shift'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Shift'); await p.keyboard.up('Control'); await sleep(60);
  const m2 = await m(); ok(m2.r === m1.r + 10, 'Strg+Umschalt+→ macht RSB 10 größer');
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(60);
  const m3 = await m(); ok(m3.l === m2.l + 1 && m3.r === m2.r - 1 && m3.w === m2.w, 'Strg+Alt+→ verschiebt die Glyphe in ihrer Breite');
  // 3) ==n: Schlüssel nur in diesem Master
  const setF = async (id, v) => { await p.evaluate((id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, id, v); await sleep(120); };
  await setF('ib_lsb', '==n');
  const k = await p.evaluate(() => { const a = window.__ff.app; const g = a.font.glyph('a'); return { g: g.keys.lsb || '', l: (a.font.layer('a', a.master).keys || {}).lsb, other: a.font.masters.filter((x) => x !== a.master).map((x) => (a.font.layer('a', x).keys || {}).lsb || '').join(','), shown: document.getElementById('ib_lsb').value, lsb: Math.round(a.font.bounds('a', a.master).xMin), nl: Math.round(a.font.bounds('n', a.master).xMin) }; });
  ok(k.l === '=n' && !k.g && k.other === ',' && k.shown === '==n (100)' /* Anzeige wie Glyphs: Schlüssel (Wert) */ && k.lsb === k.nl, '==n gilt nur für diesen Master, Feld zeigt ==n (' + JSON.stringify(k) + ')');
  const txt = await p.evaluate(() => window.__ff.glyphsText()); ok(/layerId[^}]*?metricLeft = n;|metricLeft = n;/.test(txt), '.glyphs speichert den Ebenen-Schlüssel');
  const re = await p.evaluate((t) => { window.__ff.openText(t, 'R.glyphs'); const a = window.__ff.app; return (a.font.layer('a', a.font.masters[0]).keys || {}).lsb; }, txt); ok(re === '=n', 'Wieder geöffnet: Ebenen-Schlüssel bleibt');
  // Update Metrics nimmt den Ebenen-Schlüssel
  await p.evaluate(() => { const a = window.__ff.app; a.master = a.font.masters[0]; window.__ff.openEdit(['a'], false); const L = a.font.layer('a', a.master); for (const P of L.paths) for (const q of P.pts) for (const s of ['a', 'l', 'r']) q[s][0] += 33; window.__ff.runCmd('updateMetrics'); });
  await sleep(100); ok(await p.evaluate(() => { const a = window.__ff.app; return Math.round(a.font.bounds('a', a.master).xMin) === Math.round(a.font.bounds('n', a.master).xMin); }), 'Update Metrics wendet ==n an');
  await setF('ib_lsb', '40'); ok(await p.evaluate(() => { const a = window.__ff.app; return !a.font.layer('a', a.master).keys; }), 'Zahl eintippen entfernt den Schlüssel');
  // 4) Transform Metrics für mehrere Glyphen
  ok(await p.evaluate(() => !window.__ff.commands.find((c) => c.id === 'transformMetrics').todo), 'Transform Metrics ist kein „soon“ mehr');
  const before = await p.evaluate(() => { const a = window.__ff.app; return ['n', 'a'].map((n) => { const bb = a.font.bounds(n, a.master); return [Math.round(bb.xMin), Math.round(a.font.layer(n, a.master).width - bb.xMax)]; }); });
  await p.evaluate(() => { const a = window.__ff.app; a.tab = 0; a.fontSel = new Set(['n', 'a']); window.__ff.runCmd('transformMetrics'); }); await sleep(200);
  await p.evaluate(() => { document.getElementById('tmUseW').checked = false; document.getElementById('tmUseL').checked = true; document.getElementById('tmUseR').checked = true; document.getElementById('tmL').value = '-10'; document.getElementById('tmR').value = '5*2'; document.getElementById('tmRel').checked = true; }); await p.keyboard.press('Enter'); await sleep(150);
  const after = await p.evaluate(() => { const a = window.__ff.app; return ['n', 'a'].map((n) => { const bb = a.font.bounds(n, a.master); return [Math.round(bb.xMin), Math.round(a.font.layer(n, a.master).width - bb.xMax)]; }); });
  ok(after.every((x, i) => x[0] === before[i][0] - 10 && x[1] === before[i][1] + 10), 'Relativ: LSB −10, RSB +10 bei n und o (' + JSON.stringify(before) + ' → ' + JSON.stringify(after) + ')');
  await p.evaluate(() => { const a = window.__ff.app; a.fontSel = new Set(['a']); window.__ff.runCmd('transformMetrics'); }); await sleep(200);
  await p.evaluate(() => { document.getElementById('tmUseW').checked = true; document.getElementById('tmW').value = '700'; document.getElementById('tmRel').checked = false; document.getElementById('tmCen').checked = true; }); await p.keyboard.press('Enter'); await sleep(150);
  const c = await p.evaluate(() => { const a = window.__ff.app; const bb = a.font.bounds('a', a.master); const L = a.font.layer('a', a.master); return [L.width, Math.round(bb.xMin), Math.round(L.width - bb.xMax)]; });
  ok(c[0] === 700 && Math.abs(c[1] - c[2]) <= 1, 'Breite 700, Glyphe zentriert (' + c.join(', ') + ')');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(80);
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).width !== 700; }), 'Strg+Z');
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
