// Bedien-Abgleich Runde 2 (Bauteile) Teil 2: Edit-Fläche E049/E024/E108/E161, Hilfslinien E196/E207, K111, K196, K033, L076, KN15
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const S = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  const L = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer(a.tabs[a.tab].text[a.tabs[a.tab].active], a.master))); });
  // Testglyphe: ein Quadrat mit Kurvensegment
  await p.evaluate(() => { const a = window.__ff.app; const f = a.font; const pt = (x, y, l, r) => ({ a: [x, y], l: l || [x, y], r: r || [x, y] }); const Ly = f.layer('A', a.master);
    Ly.paths = [{ closed: true, pts: [pt(100, 100, [100, 100], [100, 200]), pt(100, 400, [100, 300], [200, 500]), pt(400, 400, [300, 500], [400, 400]), pt(400, 100)] }]; Ly.components = []; f.rev++;
    window.__ff.openEdit('A'); window.__ff.setTool('select'); a.sel.clear(); window.__ff.changed('font'); }); await sleep(300);
  // E049: Ziehen am Kurvensegment (zwischen Punkt 1 und 2) verschiebt beide Punkte samt Griffen
  const q = await S([250, 475]); await p.mouse.move(q[0], q[1]); await p.mouse.down(); await p.mouse.move(q[0] + 20, q[1] - 20, { steps: 4 }); await p.mouse.up(); await sleep(150);
  let l = await L(); const P1 = l.paths[0].pts[1], P2 = l.paths[0].pts[2];
  ok(P1.a[0] !== 100 && P2.a[0] !== 400 && Math.abs((P1.r[0] - P1.a[0]) - 100) < 0.01 && Math.abs((P1.r[1] - P1.a[1]) - 100) < 0.01, 'E049: Segment ziehen verschiebt beide Punkte, Griffe wandern mit (' + P1.a.join(',') + ' / ' + P2.a.join(',') + ')');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(100);
  // E024: Einfachklick in die Fläche wählt nichts
  await p.evaluate(() => { window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); const c = await S([250, 250]); await p.mouse.click(c[0], c[1]); await sleep(120);
  ok(await p.evaluate(() => window.__ff.app.sel.size) === 0, 'E024: Klick in die Fläche wählt nichts');
  await p.mouse.click(c[0], c[1], { count: 2 }); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.sel.size) === 4, 'Doppelklick wählt den ganzen Pfad');
  // E108: Strg im Zeichenwerkzeug = kurz Auswahl
  await p.evaluate(() => { window.__ff.setTool('draw'); window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); await sleep(80);
  const n0 = await S([100, 100]); await p.keyboard.down('Control'); await p.mouse.click(n0[0], n0[1]); await p.keyboard.up('Control'); await sleep(120);
  l = await L(); ok(l.paths.length === 1 && l.paths[0].closed !== false && await p.evaluate(() => window.__ff.app.sel.has('n:0:0')), 'E108: Strg-Klick im Zeichenwerkzeug wählt den Punkt, ohne den Pfad zu öffnen');
  ok(await p.evaluate(() => window.__ff.app.tool) === 'draw', 'Werkzeug bleibt Draw');
  // E196/E207: Hilfslinie gesperrt → nicht wählbar, Unlock im Kontextmenü
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('A', a.master).guides = [{ x: 250, y: 600, angle: 0, locked: true }]; window.__ff.setTool('select'); a.sel.clear(); window.__ff.changed('font'); }); await sleep(150);
  const gq = await S([250, 600]); await p.mouse.click(gq[0] + 60, gq[1]); await sleep(100);
  ok(await p.evaluate(() => ![...window.__ff.app.sel].some((k) => k[0] === 'g')), 'E207: gesperrte Hilfslinie nicht wählbar');
  const lockPx = await p.evaluate((gq) => { const cv = document.getElementById('editCanvas'); const r = cv.getBoundingClientRect(); const ctx = cv.getContext('2d'); const dpr = cv.width / r.width; const d = ctx.getImageData(Math.round((gq[0] - r.left - 4) * dpr), Math.round((gq[1] - r.top - 4) * dpr), Math.round(8 * dpr), Math.round(6 * dpr)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 150 && d[i] < 120) n++; return n; }, gq);
  ok(lockPx > 3, 'Schloss-Symbol an der gesperrten Hilfslinie (' + lockPx + ' blaue Pixel)');
  await p.mouse.click(gq[0], gq[1], { button: 'right' }); await sleep(150);
  const hasUnl = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi .lb')].some((x) => x.textContent === 'Unlock Guide'));
  ok(hasUnl, 'Rechtsklick aufs Schloss: Unlock Guide');
  if (hasUnl) { await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((x) => /Unlock Guide/.test(x.textContent)).click()); await sleep(120); }
  ok(await p.evaluate(() => { const a = window.__ff.app; return !a.font.layer('A', a.master).guides[0].locked; }), 'Unlock Guide entsperrt');
  await p.keyboard.press('Escape');
  // E161: Text mit der Maus markieren
  await p.evaluate(() => { window.__ff.openEdit(['A', 'V', 'A', 'V']); }); await sleep(250);
  await p.evaluate(() => window.__ff.setTool('text')); await sleep(80);
  const pos = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return [window.__ff.screenOf([5, 300]), t.text.length]; });
  const xr = await p.evaluate(() => { const cv = document.getElementById('editCanvas').getBoundingClientRect(); return cv.right - 40; });
  await p.mouse.move(pos[0][0], pos[0][1]); await p.mouse.down(); await p.mouse.move(xr, pos[0][1], { steps: 6 }); await p.mouse.up(); await sleep(150);
  const rg = await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return [t.selA, t.cursor]; });
  ok(rg[0] != null && Math.abs(rg[1] - rg[0]) >= 2, 'E161: Ziehen markiert Text (' + rg.join('–') + ')');
  // K196: Text leeren, dann Strg+V fügt ein (Zwischenablage des Systems im Test nicht lesbar → interner Puffer)
  await p.evaluate(() => { if (navigator.clipboard) { navigator.clipboard.readText = () => Promise.reject(new Error('no')); navigator.clipboard.read = () => Promise.reject(new Error('no')); navigator.clipboard.writeText = () => Promise.resolve(); } });
  await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.press('c'); await p.keyboard.up('Control'); await sleep(80);
  await p.keyboard.press('Delete'); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.length) === 0, 'Text geleert');
  await p.keyboard.down('Control'); await p.keyboard.press('v'); await p.keyboard.up('Control'); await sleep(250);
  ok(await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.length) >= 2, 'K196: Strg+V fügt in den leeren Text ein (' + await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.join(' ')) + ')');
  // K111: Pos1/Ende wechseln die Glyphe
  await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; t.cursor = 0; t.selA = null; window.__ff.changed('active'); }); await sleep(80);
  const g0 = await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text.join(' '); });
  await p.keyboard.press('End'); await sleep(150);
  const g1 = await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text.join(' '); });
  ok(g0 !== g1, 'K111: Ende wechselt im Text-Werkzeug die Glyphe (' + g0 + ' → ' + g1 + ')');
  // K033: Character Picker
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('Space'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(200);
  ok(await p.evaluate(() => document.getElementById('dlgTitle').textContent === 'Character Picker' && document.querySelectorAll('.cpCell').length > 5), 'K033: Strg+Alt+Leertaste öffnet den Character Picker');
  const before = await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.length);
  await p.type('#cpQ', 'Adieresis'); await sleep(100); await p.click('.cpCell[data-cpn="Adieresis"]'); await sleep(120);
  ok(await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.includes('Adieresis')) && await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.length) === before + 1, 'Klick fügt Ä an der Schreibmarke ein');
  await p.click('#dlgBtns .primary'); await sleep(100);
  // L076: Instanz-Popup neben dem Auge, auch ohne Vorschau
  const pop = await p.evaluate(() => { const e = document.getElementById('pvEye').getBoundingClientRect(), s = document.querySelector('#vfPop select'); if (!s) return null; const r = s.getBoundingClientRect(); return [Math.round(r.left - e.right), r.width > 0, document.getElementById('previewStrip').hidden]; });
  ok(pop && pop[0] >= 0 && pop[0] < 20 && pop[1], 'L076: Instanz-Popup direkt rechts neben dem Auge (Vorschau ' + (pop && pop[2] ? 'zu' : 'offen') + ')');
  // KN15: Kerning-Tabelle Pfeile / Entf
  await p.evaluate(() => { window.__ff.app.font.project.kerning = [{ left: 'A', right: 'V', value: -50 }, { left: 'T', right: 'o', value: -40 }, { left: 'V', right: 'A', value: -30 }]; window.__ff.runCmd('kerningTable'); }); await sleep(300);
  const kwOpen = await p.evaluate(() => !document.getElementById('sheet').hidden && !!document.querySelector('.kwTable'));
  if (!kwOpen) await p.evaluate(() => import('./dist/flyfont.js').catch(() => null));
  await p.evaluate(() => { const r = document.querySelector('.kwTable tr[data-row]'); if (r) r.querySelector('td').click(); }); await sleep(80);
  await p.keyboard.press('ArrowDown'); await sleep(80);
  const selRows = await p.evaluate(() => [...document.querySelectorAll('.kwTable tr.sel')].map((r) => r.dataset.row).join(','));
  await p.keyboard.press('Delete'); await sleep(100);
  ok(kwOpen && selRows.split(',').length === 1 && await p.evaluate(() => window.__ff.app.font.project.kerning.length) === 2, 'KN15: Pfeil wählt das nächste Paar, Entf löscht es (' + selRows + ')');
  await p.keyboard.press('Escape');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
