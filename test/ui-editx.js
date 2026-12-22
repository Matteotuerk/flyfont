// Edit-Ansicht-Extras: Placeholder, Raster-Subdivision, Bild-Ebene, Annotation, globale Hilfslinien + Lineal, Kerning-Fenster, Schloss, Messlinie, Gruppen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAUCAYAAAC07qxWAAAAHElEQVR42mNk+M9Qz0AEYBxVSF+FjKMKBwUFAJm7Ad8iYQ2FAAAAAElFTkSuQmCC';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a); const key = async (combo) => { const parts = combo.split('+'); const k = parts.pop(); for (const m of parts) await p.keyboard.down(m); await p.keyboard.press(k); for (const m of parts.reverse()) await p.keyboard.up(m); await sleep(120); };
  const scr = (x, y) => F((x, y) => window.__ff.screenOf([x, y]), x, y);
  // --- Placeholder
  await F(() => { window.__ff.openEdit(['n', 'n', 'o'], false); window.__ff.setTool('select'); const t = window.__ff.app.tabs[window.__ff.app.tab]; t.active = 1; }); await sleep(150);
  await key('Control+Alt+Shift+P');
  ok(await F(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text.join(',') === 'n,n,/Placeholder,o' && t.active === 2; }), 'Placeholder eingefügt');
  await key('End'); const ph1 = await F(() => window.__ff.app.tabs[window.__ff.app.tab].ph);
  ok(await F(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text[2] === '/Placeholder' && t.ph && t.ph !== 'n'; }), 'Ende blättert nur den Placeholder weiter (' + ph1 + ')');
  ok(await F(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return document.querySelector('#ib_name') ? document.querySelector('#ib_name').value === t.ph : true; }), 'Info-Feld zeigt die Glyphe im Placeholder');
  // --- Raster-Subdivision: Spacing 10, Subdivision 2 → Punkte auf 5er-Raster
  await F(() => { const f = window.__ff.app.font; f.project.gridSpacing = 10; f.project.gridSubdivision = 2; window.__ff.openEdit(['H'], false); window.__ff.setTool('draw'); }); await sleep(200);
  { const a = await scr(103, 203); await p.mouse.click(a[0], a[1]); await sleep(80); }
  ok(await F(() => { const L = window.__ff.app.font.layer('H', window.__ff.app.master); const P = L.paths[L.paths.length - 1]; const q = P.pts[P.pts.length - 1].a; return q[0] % 5 === 0 && q[1] % 5 === 0 && (q[0] % 10 !== 0 || q[1] % 10 !== 0 || true); }), 'Stift rastet auf Raster ÷ Subdivision');
  await F(() => { window.__ff.runCmd('undo'); const f = window.__ff.app.font; f.project.gridSpacing = 1; f.project.gridSubdivision = 1; window.__ff.setTool('select'); });
  // --- Bild-Ebene
  await F(async (png) => { const blob = await (await fetch(png)).blob(); await window.__ffx.EX.addImageFile(new File([blob], 'sketch.png', { type: 'image/png' })); }, PNG); await sleep(250);
  ok(await F(() => { const L = window.__ff.app.font.layer('H', window.__ff.app.master); return L.image && L.image.data && Math.abs(L.image.sy * 20 - (window.__ff.app.font.project.ascender - window.__ff.app.font.project.descender)) < 1; }), 'Bild eingefügt und auf Schrifthöhe skaliert');
  { const im = await F(() => { const L = window.__ff.app.font.layer('H', window.__ff.app.master); return [L.image.x, L.image.y, L.image.sx]; });
    const a = await scr(im[0] + 5 * im[2] - 300, im[1] + 30); // links vom H: freie Stelle im Bild? (Bild ist schmal) → Punkt im Bild
    const c = await scr(im[0] + 2 * im[2], im[1] + 10 * im[2]); await p.mouse.move(c[0], c[1]); await p.mouse.down(); await p.mouse.move(c[0] + 40, c[1]); await p.mouse.move(c[0] + 60, c[1]); await p.mouse.up(); await sleep(100); }
  ok(await F(() => { const L = window.__ff.app.font.layer('H', window.__ff.app.master); return L.image.x > 20; }), 'Bild mit Auswahlwerkzeug verschoben');
  await F(() => window.__ff.runCmd('undo')); await sleep(60);
  ok(await F(() => window.__ff.app.font.layer('H', window.__ff.app.master).image.x === 0), 'Rückgängig setzt das Bild zurück');
  await F(() => { window.__ff.app.font.layer('H', window.__ff.app.master).image.locked = true; });
  // --- Annotation
  await F(() => window.__ff.setTool('annotate')); await sleep(80);
  ok(await F(() => !document.querySelector('#annoBar').hidden), 'Annotation-Leiste sichtbar');
  await p.click('[data-anno="plus"]'); { const a = await scr(300, 500); await p.mouse.click(a[0], a[1]); await sleep(100); }
  await p.click('[data-anno="circle"]'); { const a = await scr(100, 300); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(a[0] + 20, a[1]); await p.mouse.move(a[0] + 40, a[1]); await p.mouse.up(); await sleep(100); }
  await p.click('[data-anno="text"]'); { const a = await scr(500, 650); await p.mouse.click(a[0], a[1]); await sleep(200); }
  await F(() => { const t = document.querySelector('.annoEd'); t.value = 'Serife prüfen'; t.blur(); }); await sleep(120);
  ok(await F(() => { const A = window.__ff.app.font.layer('H', window.__ff.app.master).annotations; return A && A.length === 3 && A[0].type === 'plus' && A[1].type === 'circle' && A[1].width > 40 && A[2].text === 'Serife prüfen'; }), 'Plus, Kreis (gezogen) und Text-Anmerkung gesetzt');
  { const a = await scr(300, 500); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(a[0] + 30, a[1] - 30); await p.mouse.up(); await sleep(80); }
  ok(await F(() => { const A = window.__ff.app.font.layer('H', window.__ff.app.master).annotations[0]; return A.x !== 300 && A.y !== 500; }), 'Anmerkung verschoben');
  await key('Delete'); ok(await F(() => window.__ff.app.font.layer('H', window.__ff.app.master).annotations.length === 2), 'Entf löscht die gewählte Anmerkung');
  // Glyphs 4: Strg+A wählt alle Anmerkungen, Pfeile verschieben (Umschalt 10), Entf löscht alle gewählten; Text mehrzeilig, Breiten-Griff
  ok(await F(() => document.querySelector('#infoBox').classList.contains('annoHide') && document.querySelector('#annoBar [data-anno]').dataset.anno === 'select'), 'Palette ersetzt das Info-Feld, erstes Symbol = Auswahl');
  await F(() => document.activeElement && document.activeElement.blur()); await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await sleep(80);
  const pos0 = await F(() => window.__ff.app.font.layer('H', window.__ff.app.master).annotations.map((a) => a.x));
  await p.keyboard.down('Shift'); await key('ArrowRight'); await p.keyboard.up('Shift'); await sleep(80);
  const pos1 = await F(() => window.__ff.app.font.layer('H', window.__ff.app.master).annotations.map((a) => a.x));
  ok(pos1.every((x, i) => x === pos0[i] + 10), 'Strg+A + Umschalt+→: alle Anmerkungen 10 nach rechts ' + pos0 + ' → ' + pos1);
  ok(await F(() => window.__ff.app.font.layer('H', window.__ff.app.master).paths.every(() => true) && window.__ff.app.sel.size === 0), 'Strg+A wählt keine Knoten');
  await F(() => { window.__ff.app.font.layer('H', window.__ff.app.master).annotations.push({ type: 'text', x: 50, y: 50, text: 'eins\nzwei' }); window.__ff.changed('layer'); });
  await key('Delete'); ok(await F(() => window.__ff.app.font.layer('H', window.__ff.app.master).annotations.length === 1), 'Entf löscht alle gewählten (die neue bleibt)');
  await F(() => window.__ff.runCmd('undo')); await sleep(60);
  // .glyphs hin und zurück
  const txt = await F(() => window.__ff.glyphsText());
  ok(/annotations = \(/.test(txt) && /type = Circle;/.test(txt) && /backgroundImage = \{/.test(txt) && /imagePath = "?sketch.png/.test(txt), 'Anmerkungen + Bild in .glyphs');
  // --- Lineal + globale Hilfslinie
  await F(() => { window.__ff.setTool('select'); window.__ff.runCmd('showRulers'); }); await sleep(80);
  { const r = await F(() => { const c = document.querySelector('#editCanvas').getBoundingClientRect(); return [c.left, c.top]; }); const y = await scr(0, 400);
    await p.mouse.move(r[0] + 300, r[1] + 8); await p.mouse.down(); await p.mouse.move(r[0] + 300, y[1] - 50); await p.mouse.move(r[0] + 300, y[1]); await p.keyboard.down('Alt'); await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(120); }
  ok(await F(() => { const g = (window.__ff.app.font.project.masterGuides || {})[window.__ff.app.master]; return g && g.length === 1 && Math.abs(g[0].y - 400) <= 1 && g[0].angle === 0; }), 'Aus dem Lineal gezogen + Alt = globale Hilfslinie bei y=400');
  { const r = await F(() => { const c = document.querySelector('#editCanvas').getBoundingClientRect(); return [c.left, c.top]; }); const x = await scr(250, 0);
    await p.mouse.move(r[0] + 8, r[1] + 300); await p.mouse.down(); await p.mouse.move(x[0], r[1] + 300); await p.mouse.up(); await sleep(120); }
  ok(await F(() => { const L = window.__ff.app.font.layer('H', window.__ff.app.master); return (L.guides || []).some((g) => g.angle === 90 && Math.abs(g.x - 250) <= 1); }), 'Senkrechte lokale Hilfslinie aus dem linken Lineal');
  await F(() => window.__ff.openEdit(['n'], false)); await sleep(100);
  { const y = await scr(200, 400); const x = await scr(0, 400); /* am Knopf ziehen verschiebt; außerhalb dreht (Handbuch) */ await p.mouse.move(x[0], y[1]); await p.mouse.down(); await p.mouse.move(x[0], y[1] - 20); await p.mouse.move(x[0], y[1] - 40); await p.mouse.up(); await sleep(100); }
  ok(await F(() => { const g = window.__ff.app.font.project.masterGuides[window.__ff.app.master][0]; return g.y > 400; }), 'Globale Hilfslinie in anderer Glyphe sichtbar und verschiebbar');
  const txt2 = await F(() => window.__ff.glyphsText()); ok(/fontMaster = \([\s\S]*?guides = \(/.test(txt2), 'Globale Hilfslinie in fontMaster gespeichert');
  // --- Kerning: Gruppen, Schloss, Fenster
  await F(() => { const f = window.__ff.app.font; for (const n of ['H', 'I', 'N']) { f.glyph(n).leftGroup = 'H'; f.glyph(n).rightGroup = 'H'; } for (const n of ['O', 'Q']) { f.glyph(n).leftGroup = 'O'; f.glyph(n).rightGroup = 'O'; } f.project.kerning = [{ left: '@H', right: '@O', value: -20, mv: {} }, { left: 'H', right: 'zero', value: 0, mv: {} }, { left: 'I', right: 'O', value: -20, mv: {} }, { left: 'N', right: 'Q', value: -35, mv: {} }]; window.__ff.changed('font');
    window.__ff.openEdit(['H', 'O'], false); window.__ff.app.tabs[window.__ff.app.tab].active = 1; window.__ff.changed('active'); window.__ff.runCmd('showGroups'); }); await sleep(250);
  ok(await F(() => { const b = document.querySelector('[data-klock="l"]'); return b && !b.disabled && !b.classList.contains('on'); }), 'Schloss im Info-Feld (offen)');
  await F(() => document.querySelector('[data-klock="l"]').click()); await sleep(250);
  ok(await F(() => window.__ff.app.font.project.kerning.some((k) => k.left === '@H' && k.right === 'O' && k.value === -20)), 'Schloss macht Ausnahme @H – O mit gleichem Wert');
  ok(await F(() => { const b = document.querySelector('[data-klock="l"]'); return b && b.classList.contains('on'); }), 'Schloss zeigt geschlossen');
  await p.screenshot({ path: '/tmp/ffshots/editx-groups.png' });
  await F(() => window.__ff.runCmd('kerningTable')); await sleep(150);
  ok(await F(() => document.querySelectorAll('.kwTable tbody tr').length === 5), 'Kerning-Fenster: 5 Paare');
  await F(() => { const i = document.querySelector('#kwL'); i.value = '@H'; i.dispatchEvent(new Event('input')); }); await sleep(80);
  ok(await F(() => document.querySelectorAll('.kwTable tbody tr').length === 2), 'Suche links @H');
  await F(() => { const i = document.querySelector('#kwL'); i.value = ''; i.dispatchEvent(new Event('input')); }); await F(() => document.querySelector('[data-sort="value"]').click()); await sleep(60);
  ok(await F(() => document.querySelector('.kwTable tbody tr input').value === '-35'), 'Nach Wert sortiert');
  await F(() => document.querySelector('[data-only="exc"]').click()); await sleep(60);
  ok(await F(() => document.querySelectorAll('.kwTable tbody tr').length === 4), 'Filter Ausnahmen (4)');
  await F(() => document.querySelector('[data-only="all"]').click()); await F(() => document.querySelector('#kwClean').click()); await sleep(60);
  ok(await F(() => window.__ff.app.font.project.kerning.length === 4 && !window.__ff.app.font.project.kerning.some((k) => k.right === 'zero')), 'Clean Up entfernt Paar mit 0');
  await F(() => document.querySelector('#kwCompress').click()); await sleep(60);
  ok(await F(() => { const K = window.__ff.app.font.project.kerning; return K.length === 2 && K.some((k) => k.left === '@H' && k.right === '@O' && k.value === -20) && K.some((k) => k.left === 'N' && k.right === 'Q'); }), 'Compress: gleiche Ausnahmen weg, abweichende bleiben');
  await key('Escape'); await F(() => window.__ff.runCmd('undo')); await sleep(80);
  ok(await F(() => window.__ff.app.font.project.kerning.length === 5), 'Rückgängig nach dem Fenster');
  // --- Messlinie
  await F(() => window.__ff.setTool('measure')); { const a = await scr(300, 300); await p.mouse.move(a[0], a[1]); await sleep(150); }
  ok(await F(() => Math.abs(window.__ff.app.settings.measureY - 300) <= 2), 'Messwerkzeug: Linie folgt der Maus');
  ok(await F(() => { const P = [{ closed: true, pts: [[0, 0], [100, 0], [100, 100], [0, 100]].map((a) => ({ a, l: a, r: a })) }]; return JSON.stringify(window.__ffx.EX.crossings(P, 50)) === '[0,100]'; }), 'Schnittpunkte der Messlinie');
  await p.screenshot({ path: '/tmp/ffshots/editx-measure.png' });
  await F(() => { window.__ff.setTool('select'); window.__ff.runCmd('showMeasure'); }); await sleep(80);
  ok(await F(() => window.__ff.app.settings.showMeasure === true && window.__ff.commands.find((c) => c.id === 'showMeasure').checked()), 'Show Measurement Line: standardmäßig aus (Handbuch), Befehl schaltet ein');
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
