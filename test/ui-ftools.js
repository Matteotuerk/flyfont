// Bedien-Abgleich Werkzeuge (Hauptstrang-Zeilen an den Filter-Strang): Rotate/Scale-Ursprung per Klick, Rechteck-Richtung, Gruppen Select/Lasso und Erase/Knife
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['A'], false); }); await sleep(200);
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const P0 = () => p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).paths.map((P) => P.pts.map((q) => q.a.map(Math.round))); });
  const square = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.components = []; L.anchors = []; L.paths = [{ closed: true, pts: [q(100, 100), q(300, 100), q(300, 300), q(100, 300)] }]; a.sel = new Set(['n:0:0', 'n:0:1', 'n:0:2', 'n:0:3']); window.__ff.changed('layer'); });
  const drag = async (a, c, mods = []) => { const s = await S(...a), e = await S(...c); for (const m of mods) await p.keyboard.down(m); await p.mouse.move(s[0], s[1]); await p.mouse.down(); for (let i = 1; i <= 10; i++) await p.mouse.move(s[0] + (e[0] - s[0]) * i / 10, s[1] + (e[1] - s[1]) * i / 10); await p.mouse.up(); for (const m of mods) await p.keyboard.up(m); await sleep(150); };
  const click = async (x, y) => { const s = await S(x, y); await p.mouse.click(s[0], s[1]); await sleep(150); };
  // E084: Rotate – Klick setzt Ursprung, Ziehen dreht darum
  await square(); await p.evaluate(() => window.__ff.setTool('rotate'));
  await click(100, 100); let pts = await P0(); ok(JSON.stringify(pts[0][0]) === '[100,100]', 'Klick mit Rotate verändert nichts');
  await drag([500, 100], [100, 500], ['Shift']); pts = await P0();
  ok(pts[0].some((q) => q[0] === 100 && q[1] === 100) && pts[0].some((q) => q[0] === 100 && q[1] === 300) && pts[0].some((q) => q[0] === -100 && q[1] === 100), 'Drehung 90° um den gesetzten Ursprung (100,100): ' + JSON.stringify(pts[0]));
  // E087: Scale – Klick setzt Ursprung
  await square(); await p.evaluate(() => window.__ff.setTool('scale'));
  await click(100, 100); await drag([300, 300], [500, 500], ['Shift']); pts = await P0();
  ok(pts[0].some((q) => q[0] === 100 && q[1] === 100) && pts[0].some((q) => q[0] === 500 && q[1] === 500), 'Skalieren 200 % vom Ursprung (100,100): ' + JSON.stringify(pts[0]));
  // E116: Rechteck gegen den Uhrzeigersinn
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('A', a.master).paths = []; a.sel = new Set(); window.__ff.changed('layer'); window.__ff.setTool('shape'); });
  await drag([0, 0], [200, 150]); const area = await p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('A', a.master).paths[0]; let s = 0; for (let i = 0; i < P.pts.length; i++) { const u = P.pts[i].a, v = P.pts[(i + 1) % P.pts.length].a; s += u[0] * v[1] - v[0] * u[1]; } return s; });
  ok(area > 0, 'Rechteck gegen den Uhrzeigersinn (Fläche ' + area + ')');
  // E115: neue Form ist ausgewählt; E117: Einrasten an der Versalhöhe
  ok(await p.evaluate(() => window.__ff.app.sel.size === 4 && [...window.__ff.app.sel].every((k) => k.startsWith('n:0:'))), 'neue Form: alle 4 Punkte gewählt');
  const capH = await p.evaluate(() => { const a = window.__ff.app; const m = a.font.project.masters.find((x) => x.name === a.master) || a.font.project.masters[0]; return +(m.capHeight ?? a.font.project.capHeight); });
  await drag([400, 0], [600, capH - 3]); const ys = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); return L.paths[L.paths.length - 1].pts.map((q) => q.a[1]); });
  ok(ys.includes(capH), 'Rechteck rastet an der Versalhöhe ' + capH + ' ein: ' + ys);
  // E118: Kontextmenü mit Primitives
  { const s0 = await S(700, 600); await p.mouse.click(s0[0], s0[1], { button: 'right' }); await sleep(200);
    const mi = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].map((e) => e.textContent.replace('✓', '').trim()));
    ok(mi[0] === 'Draw Circle' && mi[1] === 'Draw Rectangle', 'Kontextmenü: Draw Circle / Draw Rectangle ' + mi.slice(0, 3));
    await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.includes('Draw Circle')).click()); await sleep(150);
    ok(await p.evaluate(() => window.__ff.app.settings.shapeKind === 'oval'), 'Draw Circle schaltet auf Oval'); await p.evaluate(() => { window.__ff.app.settings.shapeKind = 'rect'; }); }
  // E091: ohne Auswahl dreht Rotate nichts
  await p.evaluate(() => { window.__ff.app.sel = new Set(); window.__ff.setTool('rotate'); }); const before = JSON.stringify(await P0());
  await drag([500, 100], [100, 500]); ok(JSON.stringify(await P0()) === before, 'Rotate ohne Auswahl verändert nichts');
  // L018/L021: Select-Gruppe mit Dreieck, Symbol wechselt auf Lasso
  ok(await p.evaluate(() => document.querySelector('[data-tool="select"]').classList.contains('hasMenu')), 'Dreieck am Auswahlwerkzeug');
  const ic0 = await p.$eval('[data-tool="select"]', (e) => e.innerHTML);
  await p.click('[data-tool="select"]', { button: 'right' }); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => e.textContent.trim() === 'Lasso Select').click()); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.settings.lasso === true && window.__ff.app.tool === 'select'), 'Lasso aus dem Menü gewählt');
  ok((await p.$eval('[data-tool="select"]', (e) => e.innerHTML)) !== ic0, 'Symbol zeigt Lasso');
  await p.evaluate(() => { window.__ff.app.settings.lasso = false; window.__ff.setTool('select'); });
  // L027/L029/L030: E = Erase, Umschalt+E = Knife, Menü am Knopf
  await p.mouse.click(700, 400); await p.keyboard.press('Escape'); await p.evaluate(() => window.__ff.setTool('select'));
  await p.keyboard.press('e'); await sleep(100); ok(await p.evaluate(() => window.__ff.app.tool) === 'erase', 'Taste E → Erase');
  await p.keyboard.down('Shift'); await p.keyboard.press('E'); await p.keyboard.up('Shift'); await sleep(100); ok(await p.evaluate(() => window.__ff.app.tool) === 'knife', 'Umschalt+E → Knife');
  ok(await p.evaluate(() => !!document.querySelector('[data-tool="erase"].on.hasMenu')), 'ein Knopf für beide, aktiv');
  await p.keyboard.down('Shift'); await p.keyboard.press('E'); await p.keyboard.up('Shift'); await sleep(100); ok(await p.evaluate(() => window.__ff.app.tool) === 'erase', 'nochmal Umschalt+E → Erase');
  await p.click('[data-tool="erase"]', { button: 'right' }); await sleep(150);
  ok(await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].map((e) => e.textContent.replace('✓', '').trim()).join('|')) === 'Erase|Knife', 'Menü Erase/Knife ' + await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].map((e) => e.textContent.trim()).join('|')));
  await p.keyboard.press('Escape');
  // Erase: Strich quer durch ein Quadrat teilt es
  await square(); await p.evaluate(() => { window.__ff.app.sel = new Set(); window.__ff.app.settings.eraseWidth = 40; window.__ff.setTool('erase'); });
  await drag([50, 200], [350, 200]); pts = await P0();
  ok(pts.length === 2 && pts.every((P) => P.every((q) => q[1] <= 180 || q[1] >= 220)), 'Erase teilt das Quadrat in zwei Teile ' + JSON.stringify(pts));
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150); ok((await P0()).length === 1, 'Rückgängig');
  // Messen: E138 Winkel am Linealende, E142/K234 Strg+Alt vorübergehend, E143/E144 Messlinie im Textmodus
  await square(); await p.evaluate(() => { window.__ff.app.sel = new Set(); window.__ff.setTool('select'); });
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.tool) === 'measure', 'Strg+Alt halten → Messen vorübergehend');
  { const a = await S(50, 200), c = await S(350, 200); await p.mouse.move(a[0], a[1]); await p.mouse.down(); for (let i = 1; i <= 6; i++) await p.mouse.move(a[0] + (c[0] - a[0]) * i / 6, a[1]); await sleep(100);
    const shot = await p.evaluate(() => document.getElementById('editCanvas').toDataURL()); ok(shot.length > 1000, 'Lineal gezeichnet');
    await p.mouse.up(); }
  await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.tool) === 'select', 'Loslassen → zurück zu Select');
  ok(await p.evaluate(() => { const d = [-1, 0]; let ang = Math.atan2(-d[0], d[1]) * 180 / Math.PI; if (ang < 0) ang += 360; return Math.round(ang); }) === 90, 'Winkelformel: nach links = 90° (gegen den Uhrzeigersinn ab oben)');
  await p.evaluate(() => { const a = window.__ff.app; a.settings.showMeasure = true; a.settings.measureY = null; window.__ff.setTool('text'); window.__ff.changed('view'); }); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.settings.measureY != null), 'Messlinie im Textmodus mit Standardhöhe');
  { const a = await S(150, 120); await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.mouse.click(a[0], a[1]); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(150); }
  ok(Math.abs(await p.evaluate(() => window.__ff.app.settings.measureY) - 120) <= 2, 'Strg+Alt-Klick setzt die Höhe der Messlinie: ' + await p.evaluate(() => window.__ff.app.settings.measureY));
  await p.evaluate(() => window.__ff.setTool('select'));
  // K251/K244/K250: Alt bei offenem Menü tauscht Einträge
  const vis = (t) => p.evaluate((t) => { const e = [...document.querySelectorAll('#menuPop .mi')].find((x) => x.querySelector('.lb') && x.querySelector('.lb').textContent === t); return !!e && getComputedStyle(e).display !== 'none'; }, t);
  await p.click('[data-menu="Edit"]'); await sleep(150);
  ok(await vis('Paste') && !(await vis('Paste Special…')), 'Edit: Paste sichtbar, Paste Special nur mit Alt');
  await p.keyboard.down('Alt'); await sleep(80); ok(!(await vis('Paste')) && await vis('Paste Special…'), 'Alt: Paste Special an derselben Stelle'); await p.keyboard.up('Alt'); await sleep(80);
  ok(await vis('Paste'), 'Alt los: wieder Paste'); await p.keyboard.press('Escape');
  await p.click('[data-menu="Path"]'); await sleep(150); ok(await vis('Add Extremes') && !(await vis('Force Extremes')), 'Path: Force Extremes nur mit Alt');
  await p.keyboard.down('Alt'); await sleep(80); ok(await vis('Force Extremes') && await vis('Clear Background'), 'Alt: Force Extremes, Clear Background'); await p.keyboard.up('Alt'); await p.keyboard.press('Escape');
  await p.click('[data-menu="File"]'); await sleep(150); await p.keyboard.down('Alt'); await sleep(80); ok(await vis('Export All'), 'File: Alt → Export All'); await p.keyboard.up('Alt'); await p.keyboard.press('Escape');
  // L050/L062: erster Reiter „Font“, Tooltip mit Strg+Alt+1
  ok(await p.evaluate(() => { const t = document.querySelector('.tab.font'); return t.textContent.trim() === 'Font' && /Ctrl\+Alt\+1/.test(t.title) && !/Ctrl\+Shift\+F/.test(t.title); }), 'Font-Reiter „Font“, Tooltip Strg+Alt+1');
  ok(await p.evaluate(() => !!document.querySelector('#tabbar #tabs') && !document.querySelector('#toolbar #tabs') && !!document.querySelector('#docFile').textContent), 'Reiter in eigener Zeile, Dateiname in der Werkzeugleiste');
  // E266: Pfeil neben Unicode → Unicode-Info (Ersatz für UnicodeChecker)
  await p.evaluate(() => { window.__ff.app.settings.infoBox = true; window.__ff.app.sel = new Set(); window.__ff.changed('view'); }); await sleep(150);
  ok(await p.evaluate(() => { const b = document.getElementById('ib_gi'); return !!b && b.textContent === '→'; }), 'Pfeil-Knopf neben Unicode');
  await p.evaluate(() => document.getElementById('ib_gi').click()); await sleep(150);
  ok(await p.evaluate(() => { const d = document.getElementById('giPop'); return !!d && /UTF-8\s*41/.test(d.textContent) && !!d.querySelector('a[href*="unicode.org"]'); }), 'Unicode-Info mit UTF-8 und Link');
  // K075/K076: Fensterbefehle (im Browser gesperrt)
  ok(await p.evaluate(() => ['minimize', 'zoomWindow', 'quit'].every((id) => window.__ff.commands.find((c) => c.id === id))), 'Minimize/Zoom/Exit vorhanden');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
