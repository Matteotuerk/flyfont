// Smart Components (Handbuch D105–D108): Extrapolation, 0/1-Kästchen, Smart-Kennzeichen im Info-Feld, W/H über Width/Height, Smart Handles
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  // Teil: Rechteck 100×300; Pol „Width oben“ = 300 breit; Pol „Serif oben“ (0/1) = höher; Anker „Width“ an der rechten Kante
  await p.evaluate(() => { const a = window.__ff.app, f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); const R = (x0, x1, y1) => ({ closed: true, pts: [pt(x0, 0), pt(x1, 0), pt(x1, y1), pt(x0, y1)] });
    const g = f.addGlyph('_part.bar'); g.export = false; g.extra = { smartAxes: [{ name: 'Width', bottom: 100, top: 300, masterPole: 'bottom' }, { name: 'Serif', bottom: 0, top: 1, masterPole: 'bottom' }] };
    g.layers.Regular = { width: 200, paths: [R(0, 100, 300)], components: [], anchors: [{ name: 'Width', x: 100, y: 150 }] };
    g.layers['Regular #Width=oben'] = { width: 400, paths: [R(0, 300, 300)], components: [], anchors: [{ name: 'Width', x: 300, y: 150 }], meta: { kind: 'smart', master: 'Regular' } };
    g.layers['Regular #Serif=oben'] = { width: 200, paths: [R(0, 100, 400)], components: [], anchors: [{ name: 'Width', x: 100, y: 150 }], meta: { kind: 'smart', master: 'Regular' } };
    const L = f.glyph('I').layers.Regular; L.paths = []; L.components = [{ ref: '_part.bar', x: 50, y: 0 }]; a.settings.allMasters = false; a.settings.sidebar = true; a.settings.infoBox = true; f.touch(); window.__ff.openEdit(['I'], true); a.sel = new Set(['k:0']); window.__ff.changed('sel'); }); await sleep(300);
  const box = () => p.evaluate(() => { const P = window.__ff.app.font.flatPaths('I', 'Regular')[0]; const xs = P.pts.map((q) => q.a[0]), ys = P.pts.map((q) => q.a[1]); return [Math.min(...xs), Math.max(...xs), Math.max(...ys)]; });
  const piece = (o) => p.evaluate((o) => { const a = window.__ff.app; a.font.glyph('I').layers.Regular.components[0].piece = o; a.font.touch(); window.__ff.changed('layer'); }, o);
  await piece({ Width: 400 }); ok((await box())[1] === 450, 'Extrapolation: Width 400 (über max 300) → 400 breit ' + (await box()));
  await piece({ Width: 200 }); ok((await box())[1] === 250, 'Interpolation Width 200 ' + (await box()));
  // 0/1 als Kästchen
  ok(await p.evaluate(() => !!document.querySelector('[data-pal="smart"] [data-smartc="Serif"]') && !document.querySelector('[data-pal="smart"] [data-smart="Serif"]')), 'Eigenschaft 0/1 als Kästchen statt Regler');
  await p.evaluate(() => { const c = document.querySelector('[data-smartc="Serif"]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(120);
  ok((await box())[2] === 400, 'Kästchen an → Pol Serif (Höhe 400) ' + (await box()));
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(80); ok((await box())[2] === 300, 'Strg+Z');
  // Smart-Kennzeichen im Info-Feld
  ok(await p.evaluate(() => !!document.querySelector('#infoBox [data-ibsmart]')), 'Info-Feld zeigt „Smart“');
  // W im Info-Feld ändert die Eigenschaft Width statt zu skalieren
  await p.evaluate(() => { const i = document.getElementById('ib_cbw'); i.focus(); i.value = '250'; i.dispatchEvent(new Event('change', { bubbles: true })); i.blur(); }); await sleep(150);
  const c1 = await p.evaluate(() => { const c = window.__ff.app.font.glyph('I').layers.Regular.components[0]; return [c.piece && c.piece.Width, c.sx || 1]; });
  ok(c1[0] === 250 && c1[1] === 1, 'W 250 → Width 250, nicht skaliert ' + c1);
  // Handbuch „Width & Height Properties“: Bounding-Box-Ziehen ändert Width statt zu skalieren
  await p.evaluate(() => { const a = window.__ff.app; a.font.glyph('I').layers.Regular.components[0].piece = { Width: 200 }; a.setTool ? 0 : 0; window.__ff.setTool('select'); a.sel = new Set(['k:0']); window.__ff.changed('sel'); }); await sleep(250);
  const hb = await p.evaluate(() => { const u = window.__ffUi(); const h = (u.boxH || []).find((x) => x.ix === 2 && x.iy === 1); const r = document.querySelector('#editCanvas, #edit canvas, canvas.editCanvas'); return h ? [h.x, h.y] : null; });
  const cvr = await p.evaluate(() => { const c = window.__ff && document.querySelector('canvas#cv, #editView canvas, canvas'); const els = [...document.querySelectorAll('canvas')].filter((x) => x.offsetWidth > 300); const r = els[0].getBoundingClientRect(); return [r.left, r.top]; });
  if (hb) { const b0 = await box(); const s = await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].view.s); await p.mouse.move(cvr[0] + hb[0], cvr[1] + hb[1]); await p.mouse.down(); await p.mouse.move(cvr[0] + hb[0] + 30, cvr[1] + hb[1], { steps: 4 }); await p.mouse.move(cvr[0] + hb[0] + 60 * s, cvr[1] + hb[1], { steps: 4 }); await p.mouse.up(); await sleep(200);
    const c2 = await p.evaluate(() => { const c = window.__ff.app.font.glyph('I').layers.Regular.components[0]; return [c.piece && c.piece.Width, c.sx || 1, c.x]; }); const b1 = await box();
    ok(c2[1] === 1 && c2[0] > 215 && Math.abs(b1[0] - b0[0]) < 1.5 && Math.abs((b1[1] - b0[1]) - (c2[0] - 200)) < 1.5, 'Rahmen rechts ziehen: Width ' + c2[0] + ' statt Skalierung, linke Kante bleibt (' + b0 + ' → ' + b1 + ')'); }
  else ok(false, 'Rahmen-Griffe der Smart-Komponente fehlen');
  await p.evaluate(() => { window.__ff.runCmd('undo'); const a = window.__ff.app; const c = a.font.glyph('I').layers.Regular.components[0]; c.piece = { Width: 250 }; c.x = 50; c.alignment = -1; /* Handbuch: Position wirkt nur ohne automatische Ausrichtung */ a.font.touch(); window.__ff.changed('layer'); }); await sleep(150);
  // Smart Handle: Griff an Anker „Width“ ziehen
  const hs = await p.evaluate(() => window.__ffSH.smartHandles(window.__ff.app.font.glyph('I').layers.Regular, 'Regular'));
  ok(hs.length === 1 && hs[0].axis === 'Width' && Math.round(hs[0].at[0]) === 300, 'Griff an der rechten Kante ' + JSON.stringify(hs.map((h) => h.at)));
  const S = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  const a = await S([300, 150]), z = await S([350, 150]);
  await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(z[0], z[1], { steps: 5 }); await p.mouse.up(); await sleep(150);
  const w2 = await p.evaluate(() => window.__ff.app.font.glyph('I').layers.Regular.components[0].piece.Width);
  ok(Math.abs(w2 - 300) <= 2, 'Ziehen um 50 nach rechts → Width ≈ 300 (' + w2 + ')');
  ok(await p.evaluate(() => window.__ff.app.font.glyph('I').layers.Regular.components[0].x === 50), 'Komponente selbst nicht verschoben');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(80);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('I').layers.Regular.components[0].piece.Width === 250), 'Strg+Z setzt den Griff zurück');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
