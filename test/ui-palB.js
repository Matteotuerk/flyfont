// Bedien-Abgleich Palette (P-A09, P-B10, P-E02, P-E05, P-F07, P-G05, P-G06): Kontext-Regler nur bei Show Info, Dimensions je Schrift,
// Bezugspunkt/Ebenenmitte als Ursprung, Pfeilpaare an Zahlenfeldern, Hilfslinien und Bilder transformieren
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const a = window.__ff.app; a.settings.sidebar = true; a.settings.infoBox = true; window.__ff.openEdit(['Adieresis'], true); window.__ff.setTool('select'); a.sel.clear(); a.sel.add('k:0'); window.__ff.changed('sel'); }); await sleep(250);
  // P-A09: Kontext-Regler (Komponente) nur mit Show Info
  const hasComp = () => p.evaluate(() => !!document.querySelector('#sidebar [data-pal="component"]'));
  const c1 = await hasComp(); await p.evaluate(() => window.__ff.runCmd('toggleInfo')); await sleep(200); const c2 = await hasComp(); await p.evaluate(() => window.__ff.runCmd('toggleInfo')); await sleep(200);
  ok(c1 && !c2 && await hasComp(), 'Komponenten-Regler unten in der Palette nur bei View › Show Info (' + c1 + '/' + c2 + ')');
  // P-B10: Dimensions wechseln mit dem Schriftsystem
  const dimKeys = () => p.evaluate(() => [...document.querySelectorAll('#sidebar [data-dim]')].map((x) => x.dataset.dim).join(','));
  const lat = await dimKeys();
  await p.evaluate(() => { const f = window.__ff.app.font; if (!f.glyph('alef-ar')) f.addGlyph('alef-ar'); f.rev++; window.__ff.openEdit(['alef-ar'], true); window.__ff.changed('font'); }); await sleep(250);
  const ar = await dimKeys(); ok(/HV/.test(lat) && ar === 'arAlef,arBar', 'Dimensions: Latein H/O/n/o/t, bei alef-ar Alef/Beh-Felder (' + ar + ')');
  await p.evaluate(() => { const i = document.querySelector('#sidebar [data-dim="arAlef"]'); i.value = '84'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => { const a = window.__ff.app; const m = a.font.project.masters.find((x) => x.name === a.master); return m.dims && +m.dims.arAlef === 84 && /arAlef = "?84"?;/.test(window.__ff.glyphsText()); }), 'arAlef-Wert gespeichert (.glyphs GSDimensionPlugin) ' + await p.evaluate(() => { const a = window.__ff.app; const m = a.font.project.masters.find((x) => x.name === a.master); return JSON.stringify(m.dims) + (window.__ff.glyphsText().match(/GSDimensionPlugin[\s\S]{0,400}/) || [''])[0]; }));
  // P-F07: Pfeilpaare an allen Zahlenfeldern
  await p.evaluate(() => { window.__ff.openEdit(['A'], true); window.__ff.changed('text'); }); await sleep(200);
  ok(await p.evaluate(() => ['tScaleX', 'tRot', 'tSlantX', 'tSlantY'].every((id) => !!document.querySelector('[data-tstep="' + id + '"][data-d="1"]') && !!document.querySelector('[data-tstep="' + id + '"][data-d="-1"]'))), 'Skalieren, Drehen, Schrägstellen haben Pfeilpaare');
  const r0 = await p.evaluate(() => +document.getElementById('tRot').value); await p.click('[data-tstep="tRot"][data-d="1"]'); await sleep(80);
  await p.keyboard.down('Shift'); await p.click('[data-tstep="tRot"][data-d="1"]'); await p.keyboard.up('Shift'); await sleep(80);
  ok(await p.evaluate(() => +document.getElementById('tRot').value) === r0 + 11, 'Pfeil +1, mit Umschalt +10');
  // P-E02: Bezugspunkt aus dem Werkzeug „Rotate around Point“
  await p.evaluate(() => { const ui = window.__ff.layout && null; const a = window.__ff.app; a.sel.clear(); a.sel.add('a:0'); window.__ff.changed('sel'); }); await sleep(100);
  await p.evaluate(() => { document.querySelector('[data-tomode="ref"]').click(); }); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.settings.tOriginMode === 'ref' && document.querySelector('[data-tomode="ref"]').classList.contains('on')), 'Knopf Bezugspunkt neben dem Ursprungsraster');
  /* Bezugspunkt setzen wie mit dem Werkzeug: Pivot-Klick */
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.font.layer('A', a.master).paths[0].pts.forEach((_, i) => a.sel.add('n:0:' + i)); window.__ff.changed('sel'); window.__ff.setTool('pivot'); }); await sleep(120);
  const sp = await p.evaluate(() => window.__ff.screenOf([0, 0])); await p.mouse.click(sp[0], sp[1]); await sleep(120); await p.evaluate(() => window.__ff.setTool('select')); await sleep(80);
  const an0 = await p.evaluate(() => { const a = window.__ff.app; const x = a.font.layer('A', a.master).anchors[0]; return [x.x, x.y]; });
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('a:0'); window.__ff.changed('sel'); window.__ff.runCmd('flipH'); }); await sleep(150);
  const an1 = await p.evaluate(() => { const a = window.__ff.app; const x = a.font.layer('A', a.master).anchors[0]; return [x.x, x.y]; });
  ok(Math.abs(an1[0] + an0[0]) <= 2 && an1[1] === an0[1], 'Spiegeln um den Bezugspunkt (0,0): Anker ' + an0 + ' → ' + an1);
  await p.evaluate(() => { document.querySelector('[data-origin="c"]').click(); }); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.settings.tOriginMode === 'box'), 'Klick ins Raster schaltet zurück auf den Rahmen');
  // P-E05: CJK-Glyphe: Ebenenmitte statt Metrikpunkt
  await p.evaluate(() => { const f = window.__ff.app.font; if (!f.glyph('uni4E00')) f.addGlyph('uni4E00'); f.rev++; window.__ff.openEdit(['uni4E00'], true); window.__ff.changed('font'); }); await sleep(250);
  ok(await p.evaluate(() => !!document.querySelector('[data-tomode="layer"]') && !document.querySelector('.tMetricPick')), 'CJK: Knopf „Layer dimensions“ statt Metrikpunkt-Auswahl');
  await p.evaluate(() => { window.__ff.openEdit(['A'], true); window.__ff.changed('text'); }); await sleep(200);
  ok(await p.evaluate(() => !document.querySelector('[data-tomode="layer"]') && !!document.querySelector('.tMetricPick')), 'Latein: Metrikpunkt-Auswahl, kein Ebenenmitte-Knopf');
  // P-G05: gewählte Hilfslinie wird mit transformiert
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.guides = [{ x: 100, y: 200, angle: 30 }]; a.font.rev++; a.sel.clear(); a.sel.add('g:0'); window.__ff.changed('sel'); a.settings.tOrigin = 'c'; window.__ff.runCmd('flipH'); }); await sleep(150);
  const gd = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).guides[0]; });
  ok(Math.abs(gd.angle - 150) < 0.01 && gd.x === 100, 'Spiegeln dreht die gewählte Hilfslinie (30° → ' + gd.angle + '°)');
  await p.evaluate(() => { document.getElementById('tRot').value = '90'; window.__ff.runCmd('rotCcw'); }); await sleep(120);
  ok(await p.evaluate(() => { const a = window.__ff.app; return Math.abs(a.font.layer('A', a.master).guides[0].angle - 60) < 0.01; }), 'Drehen 90° dreht die Hilfslinie mit');
  // P-G06: Bild wird mit transformiert
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.guides = []; L.image = { path: 'x.png', x: 10, y: 20, sx: 1, sy: 1, angle: 0, alpha: 0.5 }; a.font.rev++; a.sel.clear(); window.__ff.changed('font'); }); await sleep(150);
  const im = await p.evaluate(async () => { const ex = await import('/tmp/ff/src/editextras.js').catch(() => null); return !!ex; });
  await p.evaluate(() => { window.__ffSetImgSel && window.__ffSetImgSel(); }); 
  const sel = await p.evaluate(() => { const c = document.querySelector('#editCanvas, canvas'); return !!c; });
  /* Bild per Klick wählen: Mitte des Platzhalters (100×100) */
  const ip = await p.evaluate(() => window.__ff.screenOf([14, 116])); await p.mouse.click(ip[0], ip[1]); await sleep(150);
  const before = await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('A', a.master).paths[0].pts[0].a); });
  await p.evaluate(() => { window.__ff.app.settings.tOrigin = 'bl'; window.__ff.runCmd('flipH'); }); await sleep(150);
  const r = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); return { im: L.image, p: JSON.stringify(L.paths[0].pts[0].a) }; });
  ok(r.im && r.im.sx < 0 || (r.im && Math.abs(Math.abs(r.im.angle) - 180) < 0.01), 'Spiegeln spiegelt das gewählte Bild (' + JSON.stringify(r.im && { x: r.im.x, sx: r.im.sx, sy: r.im.sy, angle: r.im.angle }) + ')');
  ok(r.p === before, 'Pfade bleiben, wenn nur das Bild gewählt ist');
  // Layout wie Glyphs-Bild (⚠-Zeilen P-A06/07/10, P-B03/04/07/08, P-C01/02/15/17, P-E03/06, P-F03/05/08, P-H02)
  await p.evaluate(() => { window.__ff.openEdit(['A'], true); window.__ff.changed('text'); }); await sleep(200);
  ok(await p.evaluate(() => [...document.querySelectorAll('#sidebar .pal')].slice(0, 4).map((x) => x.dataset.pal).join(',')) === 'dims,fit,layers,transform', 'Reihenfolge: Dimensions, Fit Curve, Layers, Transformations zuerst');
  ok(await p.evaluate(() => { const h = document.querySelector('#sidebar .palH'); return getComputedStyle(h, '::before').content !== 'none' && getComputedStyle(h, '::after').display === 'none'; }), 'Chevron links vor dem Titel');
  ok(await p.evaluate(() => document.querySelector('[data-dim="HV"]').placeholder === '--' || document.querySelector('[data-dim="OV"]').placeholder === '--'), 'leeres Maßfeld zeigt „--“');
  ok(await p.evaluate(() => document.querySelectorAll('.dimLines path').length === 9), 'neun Maßlinien zu den Feldern');
  // Tab ins nächste Feld, Dezimalkomma
  await p.evaluate(() => { const i = document.querySelector('[data-dim="OV"]'); i.focus(); i.select(); }); await p.keyboard.type('12,5'); await p.keyboard.press('Tab'); await sleep(200);
  const tb = await p.evaluate(() => { const a = window.__ff.app; const m = a.font.project.masters.find((x) => x.name === a.master); return { v: m.dims.OV, f: document.activeElement && (document.activeElement.dataset.dim || document.activeElement.id || document.activeElement.tagName) }; });
  ok(tb.v === 12.5, 'Dezimalkomma: 12,5 übernommen (' + tb.v + ')'); ok(tb.f && tb.f !== 'BODY', 'Tab: Fokus im nächsten Feld (' + tb.f + ')');
  // Pfeiltasten in Palette-Feldern
  await p.evaluate(() => { const i = document.getElementById('tRot'); i.value = '45'; i.focus(); }); await p.keyboard.press('ArrowUp'); await p.keyboard.down('Shift'); await p.keyboard.press('ArrowUp'); await p.keyboard.up('Shift'); await sleep(80);
  ok(await p.evaluate(() => +document.getElementById('tRot').value) === 56, 'Pfeil hoch +1, Umschalt+Pfeil +10 im Drehfeld');
  await p.evaluate(() => { const i = document.querySelector('[data-dim="OV"]'); i.focus(); }); await p.keyboard.press('ArrowUp'); await sleep(200);
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.font.project.masters.find((x) => x.name === a.master).dims.OV === 13.5; }), 'Pfeil hoch im Maßfeld ändert und speichert den Wert');
  await p.evaluate(() => document.activeElement.blur());
  // Fit Curve: Felder oben links/rechts, − Knöpfe +, Ausgleichen als Symbol
  const fc = await p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); const lo = r('#fitLo'), hi = r('#fitHi'), d1 = r('[data-cmd="fitCurve1"]'), sb = r('#sidebar'); const pm = [...document.querySelectorAll('.fitPm')].map((b) => b.getBoundingClientRect());
    return { above: lo.bottom <= d1.top && hi.bottom <= d1.top, inside: hi.right <= sb.right - 4 && !(document.querySelector('#sidebar').scrollWidth > document.querySelector('#sidebar').clientWidth + 1), pmW: pm.map((x) => x.width), bal: !!document.querySelector('.fitBal svg') && !document.querySelector('[data-pal="fit"] .pbtn') }; });
  ok(fc.above && fc.inside, 'Prozentfelder über der Knopfreihe, rechts nicht abgeschnitten');
  ok(fc.pmW.every((w) => w >= 18) && fc.bal, '−/+ mit großer Trefferfläche, Ausgleichen als Symbolknopf');
  ok(await p.evaluate(() => { const b = document.querySelectorAll('.fitPm')[1]; const r = b.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b === el || b.contains(el); }), '+ genau in der Mitte trifft den Knopf');
  // Transformations-Kopf: Raster | Bezugspunkt | Metrikpunkt-Grafik; Spiegeln darunter mittig
  const tt = await p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); const g = r('.tOrigin'), rf = r('[data-tomode="ref"]'), m = r('.tMetricPick'), f = r('.tFlipRow'); return { row: Math.abs((g.top + g.bottom) / 2 - (m.top + m.bottom) / 2) < 8 && g.right < rf.left && rf.right < m.left, flipBelow: f.top >= g.bottom - 1, noSel: !document.querySelector('#tOriginY'), dots: document.querySelectorAll('.tmDot').length }; });
  ok(tt.row && tt.flipBelow && tt.noSel && tt.dots === 5, 'Kopfzeile wie Bild, Metrikpunkt als Grafik mit 5 Punkten, Spiegeln eigene Zeile (' + JSON.stringify(tt) + ')');
  await p.evaluate(() => document.querySelector('.tmDot[data-my="xh2"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await sleep(120);
  ok(await p.evaluate(() => window.__ff.app.settings.tOriginY === 'xh2' && document.querySelector('.tmDot[data-my="xh2"]').classList.contains('on')), 'Klick auf Punkt „halbe x-Höhe“ setzt den Ursprung');
  await p.evaluate(() => document.querySelector('.tmDot[data-my="xh2"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await sleep(120);
  ok(await p.evaluate(() => !window.__ff.app.settings.tOriginY), 'zweiter Klick schaltet ihn ab');
  // Schloss zwischen Knopf und Feldern auf halber Höhe, Ausrichtknöpfe in einer Zeile
  ok(await p.evaluate(() => { const l = document.querySelector('.tLock').getBoundingClientRect(), b = document.querySelector('[data-cmd="scaleDown"]').getBoundingClientRect(), x = document.getElementById('tScaleX').getBoundingClientRect(), y = document.getElementById('tScaleY').getBoundingClientRect(); const cy = (l.top + l.bottom) / 2; return l.left >= b.right - 6 && l.right <= x.left + 6 && cy > x.top + x.height / 2 && cy < y.top + y.height / 2; }), 'Schloss zwischen Knopf und Feldern, auf halber Höhe');
  ok(await p.evaluate(() => new Set(['alignLeft', 'alignCenterX', 'alignRight', 'alignTop', 'alignCenterY', 'alignBottom'].map((c) => Math.round(document.querySelector('#sidebar [data-cmd="' + c + '"]').getBoundingClientRect().top))).size === 1), 'sechs Ausrichtknöpfe in einer Zeile');
  // P-K01: Annotation-Werkzeug: Palette an der Stelle des Info-Felds
  await p.evaluate(() => { window.__ff.app.settings.infoBox = true; window.__ff.setTool('select'); window.__ff.changed('view'); }); await sleep(200);
  const ibPos = await p.evaluate(() => { const r = document.getElementById('infoBox').getBoundingClientRect(); return [r.left + r.width / 2, r.top]; });
  await p.evaluate(() => { window.__ff.setTool('annotate'); window.__ff.changed('view'); }); await sleep(300);
  const ab = await p.evaluate(() => { const b = document.getElementById('annoBar'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top, ib: getComputedStyle(document.getElementById('infoBox')).display, st: document.getElementById('infoBox').style.top, bt: b.style.top, cl: b.className, same: b.parentElement === document.getElementById('infoBox').parentElement }; });
  ok(Math.abs(ab.x - ibPos[0]) < 4 && Math.abs(ab.y - ibPos[1]) < 4 && ab.ib === 'none', 'Annotation: Palette sitzt statt des Info-Felds unter der Glyphe (' + JSON.stringify(ab) + ' / ' + ibPos + ')');
  await p.evaluate(() => window.__ff.setTool('select'));
  // TP02: Text Preview = großes, mehrzeiliges Textfeld in der eigenen Schrift
  await p.evaluate(() => { window.__ff.app.settings.textPreview = { text: 'Hah', size: 40, master: '' }; window.__ff.runCmd('textPreview'); }); await sleep(900);
  await p.click('#tpText'); await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.type('nah'); await sleep(900);
  const tp = await p.evaluate(() => { const t = document.getElementById('tpText'); const b = document.querySelector('#textPreviewWin .tpBody').getBoundingClientRect(), r = t.getBoundingClientRect(); return { tag: t.tagName, text: window.__ff.app.settings.textPreview.text, fam: t.style.fontFamily, fill: r.height > b.height * 0.8, fs: t.style.fontSize, loaded: [...document.fonts].some((f) => t.style.fontFamily.includes(f.family) && f.status === 'loaded') }; });
  ok(tp.tag === 'TEXTAREA' && tp.text === 'Hah\nnah' && tp.fill, 'Textfeld füllt das Fenster, mehrzeilig (' + JSON.stringify(tp.text) + ')');
  ok(/ductusTP/.test(tp.fam) && tp.loaded && tp.fs === '40px', 'Text im Feld in der Schrift selbst gesetzt (' + tp.fam + ', ' + tp.fs + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
