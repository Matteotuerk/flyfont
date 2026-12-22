// Set Anchors für mehrere Glyphen, Ligatur-Anker, Attach to Anchor, Automatic Alignment, Komponenten-Nutzung
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const lastToast = (p) => p.evaluate(() => { const t = [...document.querySelectorAll('.toast')].pop(); return t ? t.textContent : ''; });
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'A.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/gf/Nunito.glyphs', 'utf8')); await sleep(300);
  const F = () => window.__ff;
  // 1) Set Anchors für mehrere Glyphen in der Schriftübersicht
  const r1 = await p.evaluate(() => { const a = window.__ff.app; a.tab = 0; for (const n of ['n', 'b', 'O']) a.font.layer(n, a.master).anchors = []; a.fontSel = new Set(['n', 'b', 'O']); window.__ff.runCmd('autoAnchors');
    const an = (n) => a.font.layer(n, a.master).anchors.map((x) => x.name + '@' + x.y).sort().join(' ');
    return { n: an('n'), b: an('b'), O: an('O'), other: a.font.masters.filter((m) => m !== a.master).map((m) => a.font.layer('n', m).anchors.length).join(','), xh: a.font.project.masters.find((m) => m.name === a.master).xHeight };
  });
  ok(/top@/.test(r1.n) && /bottom@0/.test(r1.n) && /top@/.test(r1.b) && /ogonek/.test(r1.O), 'Set Anchors für 3 Glyphen: n[' + r1.n + '] b[' + r1.b + '] O[' + r1.O + ']');
  console.log('   ', await p.evaluate(() => { const a = window.__ff.app; const m = a.font.project.masters.find((x) => x.name === a.master); return JSON.stringify({ asc: m.ascender, ch: m.capHeight, xh: m.xHeight }); }));
  ok(+r1.b.match(/top@(-?\d+)/)[1] > +r1.n.match(/top@(-?\d+)/)[1], 'b bekommt top auf Oberlänge, n auf x-Höhe');
  console.log('   ', await lastToast(p));
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.font.layer('n', window.__ff.app.master).anchors.length === 0), 'Strg+Z nimmt Set Anchors für alle zurück');
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('u'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(80);
  const r2 = await p.evaluate(() => { const a = window.__ff.app; return a.font.masters.map((m) => a.font.layer('n', m).anchors.length); });
  ok(r2.every((x) => x >= 2), 'Strg+Alt+U setzt Anker in allen Mastern: ' + r2.join(','));
  // Reset: verschobenen Anker zurücksetzen, eigener Anker wird gelöscht (Handbuch)
  const r3 = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('n', a.master); const t = L.anchors.find((x) => x.name === 'top'); const y0 = t.y; t.y += 77; L.anchors.push({ name: 'mine', x: 5, y: 5 }); a.fontSel = new Set(['n']); window.__ff.runCmd('resetAnchors');
    const L2 = a.font.layer('n', a.master); return { y: L2.anchors.find((x) => x.name === 'top').y, y0, mine: !!L2.anchors.find((x) => x.name === 'mine') }; });
  ok(r3.y === r3.y0 && !r3.mine, 'Reset Anchors setzt top zurück und löscht eigene Anker (Handbuch)');
  // Markenkombination ist keine Ligatur
  const r4 = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('dieresiscomb_acutecomb', a.master); L.anchors = []; a.fontSel = new Set(['dieresiscomb_acutecomb']); window.__ff.runCmd('autoAnchors'); return a.font.layer('dieresiscomb_acutecomb', a.master).anchors.map((x) => x.name).sort().join(' '); });
  ok(/_top/.test(r4) && !/_1/.test(r4), 'dieresiscomb_acutecomb bekommt Marken-Anker statt Ligatur-Anker: ' + r4);
  // 2) Ligatur-Anker
  const r5 = await p.evaluate(() => { const a = window.__ff.app; window.__ff.addGlyphsFrom('f_f_i'); const L = a.font.layer('f_f_i', a.master); L.width = 900; L.anchors = []; a.fontSel = new Set(['f_f_i']); window.__ff.runCmd('autoAnchors'); return a.font.layer('f_f_i', a.master).anchors.map((x) => x.name + '@' + x.x).join(' '); });
  ok(/top_1@150/.test(r5) && /top_2@450/.test(r5) && /top_3@750/.test(r5) && /caret_1@300/.test(r5) && /caret_2@600/.test(r5) && /bottom_3/.test(r5), 'Ligatur f_f_i: ' + r5);
  // 3) Attach to Anchor: Akzent auf top_2 einer Ligatur aus Komponenten
  const r6 = await p.evaluate(() => { const a = window.__ff.app; window.__ff.addGlyphsFrom('f_f_i.test');
    a.font.glyph('f_f_i.test').layers[a.master].components = [{ ref: 'f_f_i', x: 0, y: 0 }, { ref: 'acutecomb', x: 0, y: 0 }];
    window.__ff.openEdit(['f_f_i.test'], true); a.sel.clear(); a.sel.add('k:1'); return true; });
  await sleep(150);
  await p.evaluate(() => window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'edit', x: 400, y: 300 } }))); await sleep(100);
  const menu = await p.evaluate(() => document.querySelector('#ctxMenu').textContent);
  ok(/Attach to Anchor/.test(menu) && /Disable Automatic Alignment/.test(menu) && /Show all glyphs using/.test(menu), 'Kontextmenü mit Komponente: Attach to Anchor, Automatic Alignment, Show all glyphs');
  await p.keyboard.press('Escape');
  const r7 = await p.evaluate(() => { const a = window.__ff.app; const m = a.master; const lig = a.font.layer('f_f_i', m).anchors.find((x) => x.name === 'top_2'); const ac = a.font.layer('acutecomb', m).anchors.find((x) => x.name === '_top');
    return { lig, ac }; });
  await p.evaluate(() => { const items = []; window.dispatchEvent(new CustomEvent('ff-context', { detail: { where: 'edit', x: 400, y: 300 } })); });
  await sleep(80);
  // Untermenü-Eintrag „top_2“ anklicken
  const clicked = await p.evaluate(() => { const el = [...document.querySelectorAll('#ctxMenu [data-fn]')].find((x) => x.textContent.trim().startsWith('top_2')); if (!el) return false; el.click(); return true; });
  await sleep(80);
  const c1 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('f_f_i.test', a.master).components[1]; });
  ok(clicked && c1.anchor === 'top_2' && r7.ac && c1.x === Math.round(r7.lig.x - r7.ac.x) && c1.y === Math.round(r7.lig.y - r7.ac.y), 'Akzent hängt an top_2: ' + JSON.stringify(c1));
  // Realign behält top_2 bei (nicht zurück auf top)
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('f_f_i.test', a.master).components[1].x += 33; window.__ff.runCmd('realignComps'); }); await sleep(80);
  const c2 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('f_f_i.test', a.master).components[1]; });
  ok(c2.x === c1.x && c2.y === c1.y, 'Realign Components folgt dem gewählten Anker top_2');
  // Speichern und wieder öffnen: anchor bleibt
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  ok(/anchor = top_2;/.test(txt), '.glyphs speichert anchor = top_2');
  // 4) Automatic Alignment aus
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('k:1'); window.__ff.runCmd('toggleAutoAlign'); a.font.layer('f_f_i.test', a.master).components[1].x += 50; window.__ff.runCmd('realignComps'); }); await sleep(80);
  const c3 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('f_f_i.test', a.master).components[1]; });
  ok(c3.alignment === -1 && c3.x === c1.x + 50, 'Automatische Ausrichtung aus: Komponente bleibt, wo sie ist');
  ok(/alignment = -1;/.test(await p.evaluate(() => window.__ff.glyphsText())), '.glyphs speichert alignment = -1');
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('k:1'); window.__ff.runCmd('toggleAutoAlign'); });
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('f_f_i.test', a.master).components[1].alignment == null; }), 'Wieder eingeschaltet');
  // 5) Show all glyphs using this glyph as component
  const before = await p.evaluate(() => window.__ff.app.tabs.length);
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('k:1'); window.__ff.runCmd('showCompUsers'); }); await sleep(150);
  const r8 = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return { n: a.tabs.length, text: (t.text || []).map((x) => (typeof x === 'string' ? x : x.name || x)).join(' ') }; });
  ok(r8.n === before + 1 && /aacute/.test(r8.text) && /eacute/.test(r8.text) && /f_f_i\.test/.test(r8.text), 'Neuer Reiter mit allen Glyphen, die acutecomb benutzen: ' + r8.text.slice(0, 80));
  console.log('   ', await lastToast(p));
  await p.screenshot({ path: '/tmp/ffshots/anchors2.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
