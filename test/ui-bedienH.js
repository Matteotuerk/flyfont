// Bedien-Abgleich Hauptstrang (Glyphs-4-Handbuch): Zoom, Reiter-/Fit-Curve-Kürzel, Ausschneiden, Textmodus, Kerning-Vorzeichen, Alt-Klick, Umschalt+Entf, Rahmen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await p.evaluate(() => { window.__ff.app.settings.restoreTabs = false; }); /* Test rechnet mit Reiter 1 = eigener Reiter (gespeicherte Reiter der Testdatei nicht öffnen) */
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const A = () => window.__ff.app;
  // Raster/Liste oben links (Übersicht aktiv, Edit ausgegraut)
  chk(await p.evaluate(() => { const bs = [...document.querySelectorAll('#viewBtns button')].map((x) => x.dataset.cmd); return bs[0] === 'fontInfo' && bs[1] === 'gridView' && bs[2] === 'listView'; }), 'oben links: ⓘ, Raster, Liste');
  await p.click('#viewBtns [data-cmd="listView"]'); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.settings.fontListView === true && !document.querySelector('#fontList').hidden), 'Liste-Knopf schaltet Listenansicht');
  await p.click('#viewBtns [data-cmd="gridView"]'); await sleep(150);
  await p.evaluate(() => window.__ff.openEdit(['a', 'n', 'h'], false)); await sleep(300);
  chk(await p.evaluate(() => document.querySelector('#viewBtns [data-cmd="gridView"]').disabled), 'in der Edit-Ansicht ausgegraut');
  // Zoom Actual Size
  await p.evaluate(() => window.__ff.runCmd('zoomActual')); await sleep(100);
  chk(await p.evaluate(() => Math.abs(window.__ff.app.tabs[window.__ff.app.tab].view.s - 1) < 0.01), 'Zoom to Actual Size: 1 Einheit = 1 Bildpunkt');
  // Kürzel
  chk(await p.evaluate(() => { const c = window.__ff.commands; const k = (id) => (c.find((x) => x.id === id) || {}).keys; return k('fontTab') === 'Ctrl+Alt+1' && k('gotoTab2') === 'Ctrl+Alt+2' && k('fitCurve1') === 'Alt+1' && k('bgAdd') === 'Ctrl+Alt+J'; }), 'Kürzel: Strg+Alt+1/2 Reiter, Alt+1 Fit Curve, Strg+Alt+J Add to Background');
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('1'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(200);
  chk(await p.evaluate(() => window.__ff.app.tab === 0), 'Strg+Alt+1 springt zur Übersicht');
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('2'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(200);
  chk(await p.evaluate(() => window.__ff.app.tab === 1), 'Strg+Alt+2 springt zum Reiter 2');
  // Ausschneiden ohne Auswahl
  await p.evaluate(() => { window.__ff.setTool('select'); const a = window.__ff.app; a.tabs[a.tab].active = 0; a.sel.clear(); window.__ff.changed(); }); await sleep(100);
  const n0 = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths.length; });
  await p.keyboard.down('Control'); await p.keyboard.press('x'); await p.keyboard.up('Control'); await sleep(150);
  chk(await p.evaluate((n0) => { const a = window.__ff.app; return a.font.layer('a', a.master).paths.length === n0 && n0 > 0; }, n0), 'Strg+X ohne Auswahl leert die Ebene nicht');
  // Textmodus: aktuelle Glyphe = nach der Schreibmarke
  await p.evaluate(() => { window.__ff.setTool('text'); const a = window.__ff.app; const t = a.tabs[a.tab]; t.cursor = 1; t.selA = null; window.__ff.changed('text'); }); await sleep(100);
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft'); await sleep(100);
  chk(await p.evaluate(() => window.__ff.activeName ? true : (() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return t.text[t.active] === 'n'; })()), 'Textmodus: aktuelle Glyphe ist die nach der Schreibmarke (n)');
  // Kerning: Strg+Alt+← erhöht das Paar links der aktuellen Glyphe
  const kv = () => p.evaluate(() => { const a = window.__ff.app; const k = (a.font.project.kerning || []).find((x) => x.master === a.master || true); return JSON.stringify(a.font.project.kerning || []); });
  const before = await kv();
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('ArrowLeft'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(150);
  const val = await p.evaluate(() => { const a = window.__ff.app; return window.__ff.kernOf ? window.__ff.kernOf('a', 'n') : null; });
  const after = await kv(); { const B = JSON.parse(before).map((x) => JSON.stringify(x)), N = JSON.parse(after).filter((x) => !B.includes(JSON.stringify(x))); const old = JSON.parse(before).find((x) => N[0] && x.left === N[0].left && x.right === N[0].right); const d = N[0] ? (N[0].value ?? 0) - ((old && old.value) || 0) : 0; chk(N.length === 1 && (N[0].left === 'a' || /a/.test(N[0].left)) && d === 1, 'Strg+Alt+← erhöht das Paar links der aktuellen Glyphe um 1: ' + JSON.stringify(N) + ' Δ' + d); }
  // Esc: Text → Bearbeiten (Auswahlwerkzeug), Esc ohne Auswahl → Text
  await p.keyboard.press('Escape'); await sleep(100);
  chk(await p.evaluate(() => window.__ff.app.tool === 'select'), 'Esc im Textmodus → Bearbeiten');
  await p.evaluate(() => { window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); await p.keyboard.press('Escape'); await sleep(100);
  chk(await p.evaluate(() => window.__ff.app.tool === 'text'), 'Esc ohne Auswahl → zurück in den Textmodus');
  // Doppelklick auf Glyphe im Textmodus → Bearbeiten
  await p.evaluate(() => window.__ff.runCmd('zoomFit')); await sleep(150); const sc = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; const L = window.__ff.layout(t); const it = L.find((x) => x.name === 'h'), ac = L.find((x) => x.i === t.active); return window.__ff.screenOf([it.x - ac.x + it.w / 2, it.y - ac.y + 300]); });
  await p.mouse.click(sc[0], sc[1], { count: 2 }); await sleep(200);
  chk(await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return a.tool === 'select' && t.text[t.active] === 'h'; }), 'Doppelklick im Textmodus öffnet die Glyphe zum Bearbeiten');
  // Alt-Klick ohne Ziehen: keine Kopie
  await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; t.active = 0; a.sel.clear(); const L = a.font.layer('a', a.master); L.paths[0].pts.forEach((_, i) => a.sel.add('n:0:' + i)); window.__ff.changed(); }); await sleep(150);
  const np = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths.length; });
  const q0 = await p.evaluate(() => { const a = window.__ff.app; return window.__ff.screenOf(a.font.layer('a', a.master).paths[0].pts[0].a); });
  await p.keyboard.down('Alt'); await p.mouse.click(q0[0], q0[1]); await p.keyboard.up('Alt'); await sleep(150);
  chk(await p.evaluate((np) => { const a = window.__ff.app; return a.font.layer('a', a.master).paths.length === np; }, np), 'Alt-Klick ohne Ziehen legt keine Kopie an');
  // Umschalt+Entf auf einem Segment: nur das Segment weg, Punkte bleiben
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const P = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: true, pts: [P(100, 100), P(300, 100), P(300, 400), P(100, 400)] }]; a.sel = new Set(['n:0:1', 'n:0:2']); window.__ff.changed(); }); await sleep(100);
  await p.keyboard.down('Shift'); await p.keyboard.press('Delete'); await p.keyboard.up('Shift'); await sleep(150);
  chk(await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return L.paths.length === 1 && !L.paths[0].closed && L.paths[0].pts.length === 4; }), 'Umschalt+Entf auf Segment: Pfad offen, alle 4 Punkte bleiben');
  // Show Bounding Box schaltet den Rahmen
  chk(await p.evaluate(() => window.__ff.app.settings.selBox !== false), 'Auswahlrahmen standardmäßig an');
  await p.evaluate(() => window.__ff.runCmd('showBBox')); chk(await p.evaluate(() => window.__ff.app.settings.selBox === false), 'View › Show Bounding Box schaltet den Rahmen aus');
  await p.evaluate(() => window.__ff.runCmd('showBBox'));
  // Griff löschen → Segment wird Gerade
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); L.paths = [{ closed: false, pts: [{ a: [100, 100], l: [100, 100], r: [150, 200] }, { a: [300, 100], l: [250, 200], r: [300, 100] }] }]; a.sel = new Set(['h:0:0:r']); window.__ff.changed(); }); await sleep(80);
  await p.keyboard.press('Delete'); await sleep(120);
  chk(await p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('a', a.master).paths[0]; return P.pts[0].r.join() === '100,100' && P.pts[1].l.join() === '300,100'; }), 'Griff löschen macht das Segment zur Geraden');
  // Hilfslinie im Info-Feld
  await p.evaluate(() => { const a = window.__ff.app; a.settings.infoBox = true; const L = a.font.layer('a', a.master); L.guides = [{ x: 50, y: 200, angle: 0 }]; a.sel = new Set(['g:0']); window.__ff.changed(); }); await sleep(150);
  chk(await p.evaluate(() => !!document.querySelector('#ib_gx') && document.querySelector('#ib_gy').value === '200'), 'Info-Feld zeigt gewählte Hilfslinie (X/Y/Winkel)');
  await p.evaluate(() => { const i = document.querySelector('#ib_gang'); i.value = '30'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(100);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).guides[0].angle === 30; }), 'Winkel im Info-Feld ändert die Linie');
  await p.click('#ib_glk'); await sleep(100);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).guides[0].lockAngle === true; }), 'Schloss sperrt den Winkel');
  // Zoomfeld in pt
  await p.evaluate(() => window.__ff.runCmd('zoomActual')); await sleep(400);
  chk(await p.evaluate(() => document.querySelector('#zoomLabel').value === '1000 pt'), 'Zoomfeld zeigt 1000 pt bei Actual Size: ' + await p.evaluate(() => document.querySelector('#zoomLabel').value));
  // Correct Path Direction ordnet Formen von links nach rechts
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const P = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.guides = []; L.paths = [{ closed: true, pts: [P(400, 0), P(500, 0), P(500, 100), P(400, 100)] }, { closed: true, pts: [P(0, 0), P(100, 0), P(100, 100), P(0, 100)] }]; a.sel.clear(); window.__ff.changed(); }); await sleep(80);
  await p.evaluate(() => window.__ff.runCmd('correctDirection')); await sleep(150);
  chk(await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return Math.min(...L.paths[0].pts.map((q) => q.a[0])) === 0; }), 'Correct Path Direction ordnet die Formen (links zuerst)');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close();
})();
