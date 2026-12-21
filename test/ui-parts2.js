// Bauteile wie Glyphs: auf der Fläche anklicken (blauer Grund), Info-Feld (Name tauschen, ↔/↕ negativ spiegelt, Ausrichtung), Kopieren/Einfügen, Entf, Spiegeln, Decompose Corner; Brush/Segment an Segmenten
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate((t) => window.__ff.openText(t, 'Corners.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/CornerComponents.glyphs', 'utf8')); await sleep(400);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['aa_simple_angleinstroke'], true); window.__ff.setTool('select'); }); await sleep(300);
  const G = 'aa_simple_angleinstroke';
  const L = () => p.evaluate((G) => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.glyph(G).layers[a.master])); }, G);
  const keys = async (combo) => { const ks = combo.split('+'); for (const k of ks.slice(0, -1)) await p.keyboard.down(k); await p.keyboard.press(ks[ks.length - 1]); for (const k of ks.slice(0, -1).reverse()) await p.keyboard.up(k); await sleep(120); };
  const sel = (keys) => p.evaluate((k) => { if (document.activeElement) document.activeElement.blur(); window.__ff.app.sel = new Set(k); window.__ff.changed('sel'); }, keys);
  const rp = await p.evaluate(() => window.__ffParts.regionPoint(0)); ok(!!rp, 'Bereich der Ecke gefunden ' + rp);
  const s = await p.evaluate((q) => window.__ff.screenOf(q), rp); await p.mouse.click(s[0], s[1]); await sleep(150);
  ok(await p.evaluate(() => [...window.__ff.app.sel].join() === 'p:0'), 'Klick auf die Ecke wählt das Bauteil: ' + await p.evaluate(() => [...window.__ff.app.sel].join()));
  const ib = await p.evaluate(() => document.getElementById('infoBox').innerText); ok(/Corner Component/.test(ib) && !!(await p.$('#ib_pname')) && !!(await p.$('#ib_psx')) && (await p.$$('[data-ibpal]')).length === 4, 'Info-Feld: Corner Component, Name, ↔/↕, 4 Ausrichtungen');
  // ↔ −100 %: spiegeln
  await p.click('#ib_psx', { clickCount: 3 }); await p.keyboard.type('-100'); await p.keyboard.press('Enter'); await sleep(150);
  let l = await L(); ok(l.parts[0].raw && JSON.stringify(l.parts[0].raw.scale) === '[-1,1]', 'Info-Feld ↔ −100 % spiegelt: ' + JSON.stringify(l.parts[0].raw));
  await sel(['p:0']); await p.evaluate(() => window.__ff.runCmd('flipH')); await sleep(120); l = await L(); ok(!l.parts[0].raw || !l.parts[0].raw.scale, 'Flip Horizontally bei gewähltem Bauteil: wieder +100 %');
  await p.evaluate(() => window.__ff.runCmd('flipV')); await sleep(120); l = await L(); ok(JSON.stringify(l.parts[0].raw && l.parts[0].raw.scale) === '[1,-1]', 'Flip Vertically: ↕ −100 %');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(100);
  await sel(['p:0']); await sleep(120);
  await p.click('[data-ibpal="2"]'); await sleep(120); l = await L(); ok(l.parts[0].raw && l.parts[0].raw.options === 2, 'Ausrichtung → im Info-Feld');
  // Kopieren / auf anderen Punkt einfügen
  const n0 = l.parts.length;
  await sel(['p:0']); await keys('Control+c'); await sel(['n:0:2']); await keys('Control+v');
  l = await L(); ok(l.parts.length === n0 + 1 && JSON.stringify(l.parts[n0].at) === '[0,2]' && l.parts[n0].raw && l.parts[n0].raw.options === 2, 'Strg+C / Strg+V: Ecke samt Einstellungen am gewählten Punkt ' + JSON.stringify(l.parts.map((x) => x.at)));
  // normale Kopie danach: keine Bauteile mehr in der Ablage
  await sel(['n:0:2']); await keys('Control+c'); await keys('Control+v'); l = await L(); ok(l.parts.length === n0 + 1, 'normale Kopie von Punkten fügt keine Bauteile ein');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(100); l = await L();
  // Entf löscht gewähltes Bauteil
  await sel(['p:' + n0]); await keys('Delete');
  l = await L(); ok(l.parts.length === n0 && l.paths[0].pts.length > 0, 'Entf: nur das Bauteil gelöscht (' + l.parts.length + ')');
  // Kontextmenü: Decompose Corner
  const lab = await p.evaluate(() => { window.__ff.app.sel = new Set(['p:0']); const c = window.__ff.commands.find((x) => x.id === 'decomposeSelPart'); return typeof c.label === 'function' ? c.label() : c.label; });
  ok(lab === 'Decompose Corner', 'Befehl heißt „Decompose Corner“');
  const pts0 = l.paths[0].pts.length; await p.evaluate(() => window.__ff.runCmd('decomposeSelPart')); await sleep(150); l = await L();
  ok((l.parts || []).length === n0 - 1 && l.paths.reduce((t, P) => t + P.pts.length, 0) > pts0, 'Decompose Corner: Form übernommen');
  // Brush an einem Segment, dann an mehreren Segmenten
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  await p.evaluate((P) => { const a = window.__ff.app; const L = a.font.glyph('aa_simple_angleinstroke').layers[a.master]; L.paths.push(P); a.sel = new Set(['n:' + (L.paths.length - 1) + ':1', 'n:' + (L.paths.length - 1) + ':2']); window.__ff.changed('layer'); window.__ff.runCmd('addBrush'); }, { closed: false, pts: [pt(0, 900), pt(200, 900), pt(400, 1000), pt(600, 900)] }); await sleep(250);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#dlgBtns button')].find((x) => /Create New/.test(x.textContent)); b.click(); }); await sleep(250);
  l = await L(); const ci = l.paths.length - 1; let br = (l.parts || []).filter((x) => x.type === 'brush');
  ok(br.length === 1 && JSON.stringify([br[0].at, br[0].to]) === JSON.stringify([[ci, 1], [ci, 2]]), 'Add Brush am Segment (Punkte 2–3): ' + JSON.stringify(br));
  await p.evaluate((ci) => { const a = window.__ff.app; a.sel = new Set(['n:' + ci + ':0', 'n:' + ci + ':1', 'n:' + ci + ':2', 'n:' + ci + ':3']); window.__ff.runCmd('addBrush'); }, ci); await sleep(250);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent.trim() === 'Add'); b.click(); }); await sleep(250);
  l = await L(); br = l.parts.filter((x) => x.type === 'brush'); ok(br.length === 3, 'drei Segmente gewählt: je ein Brush, doppelter am Segment 2–3 nicht (' + br.length + ')');
  const exp = await p.evaluate(() => { const a = window.__ff.app; const r = a.font.toEngine().raws.find((x) => x.name === 'aa_simple_angleinstroke'); return r.layers[a.master].contours.length; }); ok(exp >= 3, 'Export rechnet die Brushes (' + exp + ' Konturen)');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
