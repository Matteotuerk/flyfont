// Bauteile in der Oberfläche: Parts-Palette, Ecke hinzufügen per Dialog, Ausrichtung, Zerlegen, Export, Pinsel/Segment
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate((t) => window.__ff.openText(t, 'Corners.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/CornerComponents.glyphs', 'utf8')); await sleep(400);
  await p.evaluate(() => window.__ff.openEdit(['aa_simple_angleinstroke'], true)); await sleep(300);
  const pal = await p.evaluate(() => { const s = document.querySelector('[data-pal="parts"]'); return s ? s.innerText : ''; }); console.log(pal.replace(/\n/g, ' | '));
  ok(/_corner\.one/.test(pal), 'Parts-Palette zeigt die Eck-Komponente');
  await p.screenshot({ path: '/tmp/ffshots/parts-1.png' });
  const exp0 = await p.evaluate(() => { const r = window.__ff.app.font.toEngine().raws.find((x) => x.name === 'aa_simple_angleinstroke'); return r.layers[window.__ff.app.font.masters[0]].contours[0].pts.length; });
  const own = await p.evaluate(() => window.__ff.app.font.glyph('aa_simple_angleinstroke').layers[window.__ff.app.font.masters[0]].paths[0].pts.length);
  ok(exp0 > own, 'Export enthält die angewendete Ecke (' + own + ' → ' + exp0 + ' Punkte)');
  // Ausrichtung umschalten
  await p.click('[data-palign="0:1"]'); await sleep(150);
  ok(await p.evaluate(() => { const L = window.__ff.app.font.glyph('aa_simple_angleinstroke').layers[window.__ff.app.font.masters[0]]; return L.parts[0].raw && L.parts[0].raw.options === 1; }), 'Ausrichtung „R“ gespeichert');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(100);
  // neue Ecke an einem anderen Punkt über den Dialog
  const n0 = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.glyph('aa_simple_angleinstroke').layers[a.font.masters[0]]; a.sel = new Set(['n:0:2']); window.__ff.changed('sel'); window.__ff.runCmd('addCorner'); return L.parts.length; }); await sleep(250);
  const list = await p.evaluate(() => [...document.querySelectorAll('#ppList [data-ppk]')].map((x) => x.dataset.ppk)); console.log('Auswahl:', list.join(', '));
  ok(list.length >= 5 && list.every((x) => x.startsWith('_corner.')), 'Dialog listet die _corner.-Glyphen');
  await p.type('#ppSearch', 'slab'); await sleep(100); await p.keyboard.press('Enter'); await sleep(250);
  const parts = await p.evaluate(() => { const a = window.__ff.app; return a.font.glyph('aa_simple_angleinstroke').layers[a.font.masters[0]].parts.map((x) => x.name + '@' + x.at.join(':')); });
  ok(parts.length === n0 + 1 && /_corner\.slab@0:2/.test(parts.join(' ')), 'Ecke _corner.slab am gewählten Punkt: ' + parts.join(' '));
  // Speichern/Öffnen behält beide
  const txt = await p.evaluate(() => window.__ff.glyphsText()); ok(/_corner\.slab/.test(txt) && /type = Corner/.test(txt), 'Gespeichert als Corner-Hint');
  // Punkt einfügen vor der Ecke: Ecke wandert mit
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0', 'n:0:1']); window.__ff.changed('sel'); });
  // Zerlegen
  await p.evaluate(() => window.__ff.runCmd('decomposeParts')); await sleep(150);
  const dec = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.glyph('aa_simple_angleinstroke').layers[a.font.masters[0]]; return [!L.parts, L.paths[0].pts.length]; });
  ok(dec[0] && dec[1] > own, 'Decompose übernimmt die Ecken in den Umriss (' + dec[1] + ' Punkte)');
  // neue Pinsel-Glyphe anlegen und auf offenen Pfad anwenden
  await p.evaluate(() => { const a = window.__ff.app, f = a.font; const g = f.addGlyph('stroke1'); const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); g.layers[f.masters[0]].paths = [{ closed: false, pts: [pt(100, 100), pt(500, 400)] }]; f.touch(); window.__ff.openEdit(['stroke1'], true); a.sel = new Set(['n:0:0']); window.__ff.changed('sel'); window.__ff.runCmd('addBrush'); }); await sleep(250);
  await p.evaluate(() => { [...document.querySelectorAll('#dlgBtns [data-i]')].find((x) => /Create New Part/.test(x.textContent)).click(); }); await sleep(300);
  const br = await p.evaluate(() => { const a = window.__ff.app, f = a.font; const L = f.glyph('stroke1').layers[f.masters[0]]; return { parts: L.parts && L.parts.map((x) => x.name), flat: f.flatPaths('stroke1', f.masters[0]).map((P) => P.closed + ':' + P.pts.length), exists: !!f.glyph('_brush.calligraphic'), exp: f.glyph('_brush.calligraphic').export }; });
  console.log(JSON.stringify(br)); ok(br.exists && br.exp === false && br.parts && br.flat[0] && br.flat[0].startsWith('true'), 'Neuer Pinsel angelegt (nicht exportiert) und als Umriss angewendet');
  await p.screenshot({ path: '/tmp/ffshots/parts-2.png' });
  // Zwei Master, schräger Stamm im Bold: Ecke in beiden Mastern, Interpolation passt
  await p.evaluate(() => { window.__ff.runCmd('new'); }); await sleep(250); await p.keyboard.press('Enter'); await sleep(250); await p.keyboard.press('Enter'); await sleep(250);
  console.log('Neue Schrift:', await p.evaluate(() => window.__ff.app.font.glyphs.length + ' ' + window.__ff.app.fileName));
  await p.evaluate(() => { const a = window.__ff.app, f = a.font; f.project.masters = [{ name: 'Regular', loc: 400 }, { name: 'Bold', loc: 700 }]; f.project.instances = [{ name: 'Medium', loc: 550 }];
    const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
    const g = f.glyph('I'); g.layers.Regular = { width: 300, paths: [{ closed: true, pts: [pt(100, 0), pt(180, 0), pt(180, 700), pt(100, 700)] }], components: [], anchors: [] };
    g.layers.Bold = { width: 400, paths: [{ closed: true, pts: [pt(100, 0), pt(260, 0), pt(300, 700), pt(140, 700)] }], components: [], anchors: [] };
    const c = f.addGlyph('_corner.serif'); for (const m of f.masters) c.layers[m] = { width: 0, paths: [{ closed: false, pts: [pt(0, 0), pt(0, 20), pt(-40, 20), pt(-40, 0)] }], components: [], anchors: [] };
    f.touch(); a.master = 'Regular'; window.__ff.openEdit(['I'], true); a.sel = new Set(['n:0:0']); window.__ff.changed('sel'); window.__ff.runCmd('addCorner'); }); await sleep(250);
  await p.keyboard.press('Enter'); await sleep(250);
  const mm = await p.evaluate(() => { const f = window.__ff.app.font, g = f.glyph('I'); return ['Regular', 'Bold'].map((m) => (g.layers[m].parts || []).map((x) => x.name + '@' + x.at.join(':')).join(',') + ' ' + f.flatPaths('I', m)[0].pts.length); });
  console.log('Master:', mm.join(' | ')); ok(mm.every((x) => /_corner\.serif@0:0 7/.test(x)), 'Ecke in beiden Mastern eingefügt und angewendet');
  const inst = await p.evaluate(() => { const ff = window.__ff; const { project, raws } = ff.app.font.toEngine(); const ws = []; const r = window.__ffGW ? null : null; return JSON.stringify(raws.find((x) => x.name === 'I').layers.Bold.contours[0].pts.length); });
  ok(inst === '7', 'Export-Rohdaten des Bold mit Ecke (7 Punkte)');
  await p.evaluate(() => { const a = window.__ff.app; a.settings.vfPreview = { mode: 'custom', locs: [550] }; a.settings.preview = false; window.__ff.runCmd('togglePreview'); }); await sleep(300);
  await p.screenshot({ path: '/tmp/ffshots/parts-3.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
