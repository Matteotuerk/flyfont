// Handbuch-Details Edit-Ansicht: Anker Alt-Ziehen dupliziert (Name_), Doppelklick benennt um, Select All in zwei Stufen,
// Zoomfeld unten rechts, Textbreite (Umbruch), Pen mit Strg: nur der nächste Griff ändert die Länge
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const LA = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master))); });
  await p.evaluate(() => { window.__ff.openEdit(['A'], false); window.__ff.setTool('select'); const a = window.__ff.app; const L = a.font.layer('A', a.master); L.anchors = [{ name: 'top', x: 300, y: 650 }]; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(250);
  // Anker Alt-Ziehen
  let s = await p.evaluate(() => window.__ff.screenOf([300, 650]));
  await p.keyboard.down('Alt'); await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s[0] + 40, s[1], { steps: 4 }); await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(150);
  let L = await LA(); chk(L.anchors.length === 2 && L.anchors[0].x === 300 && L.anchors[1].name === 'top_' && L.anchors[1].x > 300, 'Alt-Ziehen dupliziert Anker als top_ ' + JSON.stringify(L.anchors));
  // Doppelklick benennt um
  await p.mouse.click(s[0], s[1], { count: 2 }); await sleep(200);
  const dlg = await p.evaluate(() => !!document.querySelector('.anchorEd'));
  chk(dlg, 'Doppelklick auf Anker öffnet Umbenennen');
  if (dlg) { await p.evaluate(() => { const i = document.querySelector('.anchorEd'); i.value = 'topright'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); await sleep(150); }
  L = await LA(); chk(L.anchors[0].name === 'topright', 'Anker umbenannt');
  // Select All
  await p.evaluate(() => { window.__ff.app.sel.clear(); window.__ff.runCmd('selectAll'); }); await sleep(50);
  chk(await p.evaluate(() => ![...window.__ff.app.sel].some((k) => k[0] === 'a') && [...window.__ff.app.sel].some((k) => k[0] === 'n')), 'Select All: zuerst nur Pfade');
  await p.evaluate(() => window.__ff.runCmd('selectAll')); await sleep(50);
  chk(await p.evaluate(() => [...window.__ff.app.sel].some((k) => k[0] === 'a')), 'zweites Select All: auch Anker');
  // Zoomfeld
  chk(await p.evaluate(() => / pt$/.test(document.querySelector('#zoomLabel').value)), 'Zoomfeld zeigt pt');
  await p.click('#zoomLabel'); await p.keyboard.type('200'); await p.keyboard.press('Enter'); await sleep(150);
  chk(await p.evaluate(() => document.querySelector('#zoomLabel').value === '200 pt'), 'Zoom 200 pt eingetippt: ' + (await p.evaluate(() => document.querySelector('#zoomLabel').value)));
  await p.evaluate(() => document.querySelector('.zoomBox [data-cmd="zoomIn"]').click()); await sleep(100);
  chk(await p.evaluate(() => parseFloat(document.querySelector('#zoomLabel').value) > 200), '+ zoomt hinein');
  // Textbreite
  await p.evaluate(() => { const a = window.__ff.app; a.settings.textWidth = 2500; window.__ff.openEdit(['A', 'A', 'space', 'A', 'A', 'space', 'A', 'A'], false); }); await sleep(200);
  const ys = await p.evaluate(() => [...new Set(window.__ff.layout(window.__ff.app.tabs[window.__ff.app.tab]).filter((it) => !it.nl).map((it) => it.y))].length);
  chk(ys >= 2, 'Textbreite bricht die Zeile um (' + ys + ' Zeilen)');
  await p.evaluate(() => { window.__ff.app.settings.textWidth = 0; window.__ff.changed('text'); }); await sleep(100);
  chk(await p.evaluate(() => [...new Set(window.__ff.layout(window.__ff.app.tabs[window.__ff.app.tab]).filter((it) => !it.nl).map((it) => it.y))].length) === 1, 'Textbreite 0 = kein Umbruch');
  // Pen mit Strg
  await p.evaluate(() => { window.__ff.openEdit(['A'], false); const a = window.__ff.app; a.font.project.gridSpacing = 0; const L = a.font.layer('A', a.master); L.paths = []; L.anchors = []; a.sel.clear(); window.__ff.setTool('draw'); window.__ff.changed('layer'); }); await sleep(200);
  const S = async (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  s = await S(100, 100); await p.mouse.click(s[0], s[1]); await sleep(80);
  s = await S(300, 100); const s2 = await S(300, 200), s3 = await S(300, 300);
  await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s2[0], s2[1], { steps: 6 }); await p.keyboard.down('Control'); await p.mouse.move(s3[0], s3[1], { steps: 6 }); await p.mouse.up(); await p.keyboard.up('Control'); await sleep(150);
  L = await LA(); const q = L.paths[0] && L.paths[0].pts[1];
  if (q) { const lo = Math.hypot(q.r[0] - q.a[0], q.r[1] - q.a[1]), li = Math.hypot(q.l[0] - q.a[0], q.l[1] - q.a[1]); const col = Math.abs((q.r[0] - q.a[0]) * (q.l[1] - q.a[1]) - (q.r[1] - q.a[1]) * (q.l[0] - q.a[0])) < 1;
    chk(Math.abs(lo - 200) < 6 && Math.abs(li - 100) < 6 && col, 'Strg: nächster Griff ' + Math.round(lo) + ', voriger bleibt ' + Math.round(li) + ', in einer Linie'); } else chk(false, 'Pen-Punkt fehlt');
  // Align Selection: ein Punkt springt auf den nächsten Hintergrundpunkt; Punkt + Komponente = Komponente an den Punkt
  await p.evaluate(() => { const a = window.__ff.app; window.__ff.setTool('select'); const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts: [{ a: [100, 100], l: [100, 100], r: [100, 100] }, { a: [300, 300], l: [300, 300], r: [300, 300] }] }]; L.background = { paths: [{ closed: false, pts: [{ a: [107, 95], l: [107, 95], r: [107, 95] }, { a: [500, 500], l: [500, 500], r: [500, 500] }] }], components: [], anchors: [] }; L.components = [{ ref: 'dieresis', x: 0, y: 0 }]; a.sel = new Set(['n:0:0']); window.__ff.changed('layer'); }); await sleep(100);
  await p.evaluate(() => window.__ff.runCmd('alignSel')); await sleep(100);
  L = await LA(); chk(L.paths[0].pts[0].a[0] === 107 && L.paths[0].pts[0].a[1] === 95, 'ein Punkt springt auf den Hintergrundpunkt');
  await p.evaluate(() => { window.__ff.app.sel = new Set(['n:0:1', 'k:0']); }); await p.evaluate(() => window.__ff.runCmd('alignSel')); await sleep(100);
  L = await LA(); chk(L.components[0].x === 300 && L.components[0].y === 300, 'Komponente mit Ursprung auf den Punkt');
  // Fit Curve: aktuelle Grifflänge in %; Force Extremes; Pfeiltasten im Info-Feld; Alt-Ziehen dupliziert Hilfslinie
  await p.evaluate(() => { const a = window.__ff.app; a.settings.sidebar = true; const L = a.font.layer('A', a.master); L.components = []; L.background = null; L.paths = [{ closed: false, pts: [{ a: [0, 0], l: [0, 0], r: [0, 60] }, { a: [100, 100], l: [40, 100], r: [100, 100] }] }]; a.sel = new Set(['n:0:0', 'n:0:1']); window.__ff.changed('layer'); }); await sleep(200);
  chk(await p.evaluate(() => { const e = document.querySelector('.fitCur'); return e && /60 %/.test(e.textContent); }), 'Fit Curve zeigt aktuelle Grifflänge 60 %: ' + (await p.evaluate(() => (document.querySelector('.fitCur') || {}).textContent)));
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: false, pts: [{ a: [0, 0], l: [0, 0], r: [-1, 100] }, { a: [200, 100], l: [100, 100], r: [200, 100] }] }]; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(80);
  await p.evaluate(() => window.__ff.runCmd('addExtremes')); await sleep(80); const nA = (await LA()).paths[0].pts.length;
  await p.evaluate(() => window.__ff.runCmd('forceExtremes')); await sleep(80); const nF = (await LA()).paths[0].pts.length;
  chk(nA === 2 && nF === 3, 'Force Extremes setzt auch am sehr kurzen Stück einen Punkt (' + nA + ' → ' + nF + ')');
  await p.evaluate(() => { window.__ff.app.sel = new Set(['n:0:1']); window.__ff.changed('sel'); }); await sleep(150);
  const fid = await p.evaluate(() => { const i = [...document.querySelectorAll('#infoBox input')].find((x) => !x.disabled && x.offsetParent && /^-?\d+$/.test(x.value) && x.id); return i ? i.id : null; });
  if (fid) { const v0 = await p.$eval('#' + fid, (e) => +e.value); await p.focus('#' + fid); await p.keyboard.press('ArrowUp'); await sleep(150); await p.keyboard.down('Shift'); await p.keyboard.press('ArrowUp'); await p.keyboard.up('Shift'); await sleep(150);
    chk((await p.$eval('#' + fid, (e) => +e.value)) === v0 + 11, 'Pfeiltasten im Info-Feld ' + fid + ': ' + v0 + ' → ' + (await p.$eval('#' + fid, (e) => +e.value))); } else chk(false, 'Zahlenfeld im Info-Feld gefunden');
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.guides = [{ x: 0, y: 300, angle: 0 }]; a.sel.clear(); document.activeElement.blur(); window.__ff.changed('layer'); }); await sleep(150);
  s = await p.evaluate(() => window.__ff.screenOf([-40, 300]));
  await p.keyboard.down('Alt'); await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s[0], s[1] - 40, { steps: 4 }); await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(150);
  L = await LA(); chk(L.guides.length === 2 && L.guides[0].y === 300 && L.guides[1].y > 300, 'Alt-Ziehen dupliziert Hilfslinie ' + JSON.stringify(L.guides));
  // Transformations-Ursprung an Metrikpunkt (x-Höhe): Spiegeln senkrecht um die x-Höhe
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.guides = []; L.paths = [{ closed: true, pts: [{ a: [0, 0], l: [0, 0], r: [0, 0] }, { a: [100, 0], l: [100, 0], r: [100, 0] }, { a: [100, 100], l: [100, 100], r: [100, 100] }] }]; a.sel = new Set(['n:0:0', 'n:0:1', 'n:0:2']); window.__ff.changed('layer'); }); await sleep(200);
  const xh = await p.evaluate(() => { const a = window.__ff.app; const m = a.font.project.masters.find((x) => x.name === a.master) || {}; return +(m.xHeight ?? a.font.project.xHeight); });
  await p.evaluate(() => { const s = document.querySelector('#tOriginY'); if (s) { s.value = 'xh'; s.dispatchEvent(new Event('change', { bubbles: true })); } else { const a = window.__ff.app; a.settings.tOriginY = 'xh'; a.settings.tOriginMode = 'box'; window.__ff.changed(); } }); await sleep(100); /* Palette wie Glyphs 4: Metrikpunkt als Knopf (data-my) */
  await p.evaluate(() => window.__ff.runCmd('flipV')); await sleep(100);
  L = await LA(); chk(Math.min(...L.paths[0].pts.map((q) => q.a[1])) === 2 * xh - 100 && Math.max(...L.paths[0].pts.map((q) => q.a[1])) === 2 * xh, 'Spiegeln um die x-Höhe (' + xh + ')');
  await p.evaluate(() => { delete window.__ff.app.settings.tOriginY; window.__ff.changed(); }); await sleep(80);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
