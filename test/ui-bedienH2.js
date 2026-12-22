// Bedien-Abgleich Hauptstrang Runde 4 (Glyphs-4-Handbuch): schräge Auswahl, Alt-Ziehen an Teilpfaden, gesperrte Pfade,
// Add Global Guide per Alt im Kontextmenü, Info-Feld (Zähler, Tab, Strg+Pfeil)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const P = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] });
  await p.evaluate(() => { window.__ff.app.settings.infoBox = true; window.__ff.openEdit(['a'], false); window.__ff.setTool('select'); }); await sleep(250);
  const setRect = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const P = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: true, pts: [P(100, 100), P(300, 100), P(300, 400), P(100, 400)] }]; L.components = []; L.anchors = []; L.guides = []; a.sel.clear(); window.__ff.changed(); window.__ff.runCmd('zoomFit'); });
  const scr = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  // 1. Schräge Auswahl: Strg während des Ziehens ändert den Winkel
  await setRect(); await sleep(200);
  { const s0 = await scr([60, 80]), s1 = await scr([200, 420]), s2 = await scr([380, 420]);
    await p.mouse.move(s0[0], s0[1]); await p.mouse.down(); await p.mouse.move(s1[0], s1[1], { steps: 4 });
    const straight = await p.evaluate(() => [...window.__ff.app.sel].sort().join());
    await p.keyboard.down('Control'); await p.mouse.move(s2[0], s2[1], { steps: 4 }); await p.keyboard.up('Control'); await sleep(50);
    const slanted = await p.evaluate(() => [...window.__ff.app.sel].sort().join()); await p.mouse.up(); await sleep(100);
    chk(straight === 'n:0:0,n:0:3' && /n:0:2/.test(slanted) && !/n:0:1/.test(slanted), 'Strg beim Auswahlrahmen: schräge Auswahl (gerade ' + straight + ' → schräg ' + slanted + ')'); }
  // 2. Alt-Ziehen an Teilpfad dupliziert die gewählten Segmente
  await setRect(); await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:1', 'n:0:2']); window.__ff.changed(); }); await sleep(100);
  { const q = await scr([300, 250]); const q2 = await scr([420, 250]);
    await p.keyboard.down('Alt'); await p.mouse.move(q[0], q[1]); await p.mouse.down(); await p.mouse.move(q2[0], q2[1], { steps: 5 }); await p.mouse.up(); await p.keyboard.up('Alt'); await sleep(150);
    const r = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return { n: L.paths.length, orig: L.paths[0].pts.map((x) => x.a.join(',')).join(' '), cp: L.paths[1] && { closed: L.paths[1].closed, pts: L.paths[1].pts.map((x) => x.a.join(',')).join(' ') }, sel: [...a.sel].join() }; });
    chk(r.n === 2 && r.orig === '100,100 300,100 300,400 100,400' && r.cp && r.cp.closed === false && /^4\d\d,100 4\d\d,400$/.test(r.cp.pts), 'Alt-Ziehen an zwei Punkten: Segment als offener Pfad kopiert, Original bleibt (' + JSON.stringify(r.cp) + ')'); }
  // 3. Gesperrter Pfad: Punkt unter dem Zeiger wird rot, Zeiger „nicht erlaubt“
  await setRect(); await p.evaluate(() => { const a = window.__ff.app; a.font.layer('a', a.master).paths[0].locked = true; window.__ff.changed(); }); await sleep(100);
  { const q = await scr([100, 400]); await p.mouse.move(q[0] + 20, q[1] + 20); await p.mouse.move(q[0], q[1], { steps: 3 }); await sleep(120);
    const px = await p.evaluate((q) => { const cv = document.querySelector('#editCanvas') || document.querySelector('#editView canvas'); const r = cv.getBoundingClientRect(); const d = window.devicePixelRatio || 1; const c = cv.getContext('2d').getImageData(Math.round((q[0] - r.left) * d), Math.round((q[1] - r.top) * d), 1, 1).data; return [c[0], c[1], c[2], cv.style.cursor]; }, q);
    chk(px[0] > 200 && px[1] < 110 && px[2] < 110 && px[3] === 'not-allowed', 'gesperrter Pfad: Punkt unter dem Zeiger rot, Zeiger „nicht erlaubt“ (' + px.join(',') + ')'); }
  await p.evaluate(() => { const a = window.__ff.app; delete a.font.layer('a', a.master).paths[0].locked; window.__ff.changed(); });
  // 4. Alt im Kontextmenü: Add Guide → Add Global Guide
  await setRect(); await sleep(100);
  { const q = await scr([200, 600]); await p.mouse.click(q[0], q[1], { button: 'right' }); await sleep(150);
    const l0 = await p.evaluate(() => { const b = document.querySelector('#ctxMenu [data-run="addGuide"] .lb'); return b && b.textContent; });
    await p.keyboard.down('Alt'); await sleep(60);
    const l1 = await p.evaluate(() => { const b = document.querySelector('#ctxMenu [data-run="addGlobalGuide"] .lb'); return b && b.textContent; });
    const n0 = await p.evaluate(() => { const a = window.__ff.app; return (((a.font.project.masterGuides || {})[a.master]) || []).length; });
    await p.evaluate(() => document.querySelector('#ctxMenu [data-run="addGlobalGuide"]').click()); await p.keyboard.up('Alt'); await sleep(150);
    const r = await p.evaluate(() => { const a = window.__ff.app; return [(((a.font.project.masterGuides || {})[a.master]) || []).length, (a.font.layer('a', a.master).guides || []).length]; });
    chk(l0 === 'Add Guide' && l1 === 'Add Global Guide' && r[0] === n0 + 1 && r[1] === 0, 'Alt im Kontextmenü: „' + l0 + '“ → „' + l1 + '“, globale Linie angelegt (' + r + ')'); }
  // 5. Info-Feld: kein Zähler oben, ■/□ im Auswahlteil
  await setRect(); await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0', 'n:0:1']); window.__ff.changed(); }); await sleep(150);
  chk(await p.evaluate(() => !document.querySelector('#infoBox .ib-cnt') && document.querySelectorAll('#infoBox .ib-sc .ib-sq').length === 2 && /2\s*4/.test(document.querySelector('#infoBox .ib-sc').textContent)), 'Info-Feld: Zähler nur im Auswahlteil, ■ 2 □ 4');
  // 6. Strg+↑ im Feld: +100
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0']); window.__ff.changed(); }); await sleep(120);
  await p.focus('#ib_x'); await p.keyboard.down('Control'); await p.keyboard.press('ArrowUp'); await p.keyboard.up('Control'); await sleep(150);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].pts[0].a[0] === 200; }), 'Strg+↑ im X-Feld: +100');
  await p.evaluate(() => document.activeElement.blur()); await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); window.__ff.changed(); }); await sleep(120);
  // 7. Tab von LSB → RSB → Breite behält den Fokus im Info-Feld
  await p.focus('#ib_lsb'); await p.keyboard.type('40'); await p.keyboard.press('Tab'); await sleep(150);
  const f1 = await p.evaluate(() => document.activeElement && document.activeElement.id);
  await p.keyboard.press('Tab'); await sleep(150); const f2 = await p.evaluate(() => document.activeElement && document.activeElement.id);
  chk(await p.evaluate(() => { const a = window.__ff.app; return Math.round(window.__ff.app.font.bounds('a', a.master).xMin) === 40; }) && f1 && f2 && f1 !== 'ib_lsb' && f2 !== f1 && /^ib_/.test(f1) && /^ib_/.test(f2), 'Tab nach LSB-Eingabe: Wert gesetzt, Fokus wandert weiter (' + f1 + ' → ' + f2 + ')');
  await p.evaluate(() => document.activeElement.blur()); await sleep(80);
  // 8. Andere Glyphe der Zeile: Einfachklick bleibt, Doppelklick aktiviert
  await p.evaluate(() => { window.__ff.openEdit(['n', 'h'], false); window.__ff.setTool('select'); const a = window.__ff.app; a.tabs[a.tab].active = 0; window.__ff.changed('active'); window.__ff.runCmd('zoomFit'); }); await sleep(250);
  { const pos = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; const L = window.__ff.layout(t); const it = L.find((x) => x.i === 1), ac = L.find((x) => x.i === t.active); return window.__ff.screenOf([it.x - ac.x + it.w / 2, it.y - ac.y + 420]); });
    await p.mouse.click(pos[0], pos[1]); await sleep(400); const a1 = await p.evaluate(() => { const a = window.__ff.app; return a.tabs[a.tab].active; });
    await p.mouse.click(pos[0], pos[1], { count: 2 }); await sleep(250); const a2 = await p.evaluate(() => { const a = window.__ff.app; return a.tabs[a.tab].active; });
    chk(a1 === 0 && a2 === 1, 'andere Glyphe: Einfachklick bleibt (' + a1 + '), Doppelklick aktiviert (' + a2 + ')'); }
  // 9. Esc im Zeichenwerkzeug: erst Pfad beenden, dann Textmodus
  await p.evaluate(() => { window.__ff.setTool('draw'); window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); await sleep(80);
  { const a = await scr([100, 100]), b2 = await scr([200, 100]); await p.mouse.click(a[0], a[1]); await sleep(60); await p.mouse.click(b2[0], b2[1]); await sleep(60);
    await p.keyboard.press('Escape'); await sleep(80); const t1 = await p.evaluate(() => window.__ff.app.tool);
    await p.keyboard.press('Escape'); await sleep(80); const t2 = await p.evaluate(() => window.__ff.app.tool);
    chk(t1 === 'draw' && t2 === 'text', 'Esc beim Zeichnen: Pfad beenden (' + t1 + '), nochmal Esc → Textmodus (' + t2 + ')'); }
  await p.evaluate(() => window.__ff.setTool('select'));
  // 10. Metrikschlüssel im Info-Feld: „=n (Wert)“ in einer Zeile, beim Bearbeiten nur der Schlüssel
  await p.evaluate(() => { window.__ff.openEdit(['h'], false); const a = window.__ff.app; const g = a.font.glyph('h'); g.keys = { ...(g.keys || {}), lsb: '=n' }; a.sel.clear(); window.__ff.changed('font'); }); await sleep(200);
  { const v0 = await p.evaluate(() => document.getElementById('ib_lsb').value); await p.focus('#ib_lsb'); await sleep(50); const v1 = await p.evaluate(() => document.getElementById('ib_lsb').value); await p.evaluate(() => document.activeElement.blur()); await sleep(80);
    chk(/^=n \(-?\d+\)$/.test(v0) && v1 === '=n', 'Schlüssel und Ergebnis in einer Zeile „' + v0 + '“, beim Bearbeiten „' + v1 + '“'); }
  // 11. Bezugspunkte links im Auswahlteil, Glyphen-/Ebenenfarbe links/rechts
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(150); await setRect(); await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0', 'n:0:1']); const g = a.font.glyph('a'); g.extra = { ...(g.extra || {}), color: 'rot' }; a.font.layer('a', a.master).color = 4; window.__ff.changed('font'); }); await sleep(150);
  chk(await p.evaluate(() => { const h = document.querySelector('#infoBox .ib-selp .ib-head'); return !!h && h.firstElementChild && h.firstElementChild.classList.contains('ib-ref'); }), 'Bezugspunkte 3×3 links im Auswahlteil');
  chk(await p.evaluate(() => { const t = document.querySelector('#infoBox .ib-top'); return !!t && /linear-gradient/.test(t.style.backgroundImage) && /50%/.test(t.style.backgroundImage); }), 'Info-Feld: Glyphenfarbe links, Ebenenfarbe rechts');
  // 12. Select-Werkzeug gedrückt halten: Menü Select / Lasso Select
  await p.evaluate(() => document.querySelector('#tools [data-tool="select"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))); await sleep(120);
  const lm = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .lb')].map((x) => x.textContent).join('|'));
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((x) => /Lasso/.test(x.textContent)).click()); await sleep(120);
  chk(lm === 'Select|Lasso Select' && await p.evaluate(() => window.__ff.app.settings.lasso === true), 'Select gedrückt halten: Menü ' + lm + ', Lasso gewählt');
  await p.evaluate(() => { window.__ff.app.settings.lasso = false; });
  await p.evaluate(() => window.__ff.runCmd('updateMetricsMasters')); chk(!errs.length, 'Update Metrics for all Masters als Befehl');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
