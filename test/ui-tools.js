const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['A'], false); }); await sleep(200);
  const L = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master))); });
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const drag = async (a, c, mods = []) => { const s = await S(...a), e = await S(...c); for (const m of mods) await p.keyboard.down(m); await p.mouse.move(s[0], s[1]); await p.mouse.down(); for (let i = 1; i <= 8; i++) await p.mouse.move(s[0] + (e[0] - s[0]) * i / 8, s[1] + (e[1] - s[1]) * i / 8); await p.mouse.up(); for (const m of mods) await p.keyboard.up(m); await sleep(80); };
  const undo = async () => { await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(60); };
  const n0 = (await L()).paths.length;
  // Werkzeugleiste: Reihenfolge
  const order = await p.evaluate(() => [...document.querySelectorAll('#tools [data-tool]')].map((x) => x.dataset.tool).join(','));
  ok(order === 'select,draw,pencil,shape,rotate,pivot,scale,erase,annotate,hand,zoom,measure,text,hint,ttinstr,hoi', 'Werkzeuge in Glyphs-Reihenfolge (plus jujus Drehpunkt-Werkzeug nach Rotate, Erase/Knife-Gruppe, Hint- und TrueType-Instructor-Werkzeug am Ende): ' + order);
  // Rechteck
  await p.evaluate(() => { window.__ff.setTool('shape'); window.__ff.app.settings.shapeKind = 'rect'; });
  await drag([100, 100], [300, 250]);
  let l = await L(); const r = l.paths[l.paths.length - 1];
  ok(l.paths.length === n0 + 1 && r.pts.length === 4 && r.closed, 'Rechteck gezeichnet (' + (r && r.pts.map((q) => q.a.join(',')).join(' ')) + ')');
  // Oval
  await p.evaluate(() => { window.__ff.app.settings.shapeKind = 'oval'; }); await drag([100, 300], [300, 500]);
  l = await L(); const o = l.paths[l.paths.length - 1]; ok(l.paths.length === n0 + 2 && o.pts.length >= 4 && o.pts.some((q) => q.l || q.r), 'Oval mit Kurven gezeichnet');
  await undo(); await undo(); ok((await L()).paths.length === n0, 'Strg+Z entfernt beide Formen');
  // Bleistift
  await p.evaluate(() => window.__ff.setTool('pencil'));
  { const pts = []; for (let i = 0; i <= 30; i++) pts.push([100 + i * 10, 300 + Math.sin(i / 5) * 80]); const sc = []; for (const q of pts) sc.push(await S(...q));
    await p.mouse.move(...sc[0]); await p.mouse.down(); for (const q of sc) await p.mouse.move(...q); await p.mouse.up(); await sleep(80); }
  l = await L(); const pc = l.paths[l.paths.length - 1]; ok(l.paths.length === n0 + 1 && !pc.closed && pc.pts.length >= 3 && pc.pts.length < 20, 'Bleistift: offene, vereinfachte Linie (' + (pc && pc.pts.length) + ' Punkte)');
  await undo();
  // Messer: quer durch beide Schenkel des A
  const before = (await L()).paths.reduce((s, P) => s + P.pts.length, 0);
  await p.evaluate(() => window.__ff.setTool('knife')); await drag([-50, 200], [700, 200]);
  l = await L(); const after = l.paths.reduce((s, P) => s + P.pts.length, 0); ok(l.paths.length === n0 + 2 && l.paths.every((P) => P.closed), 'Messer schneidet beide Beine ab (' + n0 + '→' + l.paths.length + ' Pfade, ' + before + '→' + after + ' Punkte)');
  await undo(); ok((await L()).paths.length === n0, 'Strg+Z nimmt den Schnitt zurück');
  // Drehen + Skalieren (ganze Glyphe)
  const bb = (L) => { const xs = L.paths.flatMap((P) => P.pts.map((q) => q.a[0])), ys = L.paths.flatMap((P) => P.pts.map((q) => q.a[1])); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  const b0 = bb(await L());
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(a.font.layer('A', a.master).paths.flatMap((P, ci) => P.pts.map((_, i) => 'n:' + ci + ':' + i))); window.__ff.setTool('scale'); }); /* Handbuch: Rotate/Scale wirken auf die Auswahl */ await drag([600, 700], [700, 800]);
  let b1 = bb(await L()); ok(b1[2] - b1[0] > b0[2] - b0[0] + 5, 'Skalieren vergrößert: ' + (b0[2] - b0[0]) + '→' + (b1[2] - b1[0])); await undo();
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(a.font.layer('A', a.master).paths.flatMap((P, ci) => P.pts.map((_, i) => 'n:' + ci + ':' + i))); window.__ff.setTool('rotate'); }); await drag([600, 350], [300, 700]);
  b1 = bb(await L()); ok(JSON.stringify(b1) !== JSON.stringify(b0), 'Drehen verändert die Form'); await undo();
  ok(JSON.stringify(bb(await L())) === JSON.stringify(b0), 'Undo stellt alles wieder her');
  // Messen: zeichnet nichts in die Glyphe
  await p.evaluate(() => window.__ff.setTool('measure')); await drag([-50, 200], [700, 200]);
  ok((await L()).paths.length === n0, 'Messen ändert nichts an der Glyphe');
  await p.evaluate(() => window.__ff.setTool('select'));
  // Palette: Skalieren 110 %, Drehen 90°, Spiegeln, Ausrichten
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); });
  await p.evaluate(() => document.querySelector('#sidebar [data-cmd="scaleUp"], #sidebar [data-run="scaleUp"]').click()); await sleep(60);
  b1 = bb(await L()); ok(Math.abs((b1[2] - b1[0]) - (b0[2] - b0[0]) * 1.1) < 2, 'Palette Skalieren +10 %: ' + (b1[2] - b1[0]) + ' (≈' + ((b0[2] - b0[0]) * 1.1) + ')'); await undo();
  await p.evaluate(() => { const i = document.querySelector('#tRot'); i.value = '90'; i.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('#sidebar [data-cmd="rotCw"], #sidebar [data-run="rotCw"]').click(); }); await sleep(60);
  b1 = bb(await L()); ok(Math.abs((b1[2] - b1[0]) - (b0[3] - b0[1])) < 2, 'Palette Drehen 90°: Breite = alte Höhe'); await undo();
  // Info-Feld: Griff Winkel/Länge
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(150);
  const hk = await p.evaluate(() => { const a = window.__ff.app; const Lo = a.font.layer('a', a.master); for (let c = 0; c < Lo.paths.length; c++) { const P = Lo.paths[c]; for (let i = 0; i < P.pts.length; i++) if (P.pts[i].r && (P.pts[i].r[0] !== P.pts[i].a[0] || P.pts[i].r[1] !== P.pts[i].a[1])) { a.sel.clear(); a.sel.add('h:' + c + ':' + i + ':r'); return [c, i]; } } return null; });
  await p.evaluate(() => window.__ff.changed('sel')); await sleep(100);
  const hasAng = await p.evaluate(() => !!document.querySelector('#ib_ang'));
  ok(hasAng, 'Info-Feld zeigt Winkel/Länge für einen Griff');
  if (hasAng) {
    await p.click('#ib_ang'); await p.keyboard.type('45'); await p.keyboard.press('Enter'); await sleep(80);
    await p.click('#ib_len'); await p.keyboard.type('100'); await p.keyboard.press('Enter'); await sleep(80);
    const h = await p.evaluate(([c, i]) => { const a = window.__ff.app; const q = a.font.layer('a', a.master).paths[c].pts[i]; return [q.r[0] - q.a[0], q.r[1] - q.a[1], q.r]; }, hk);
    ok(Math.abs(Math.atan2(h[1], h[0]) * 180 / Math.PI - 45) < 1.5 && Math.abs(Math.hypot(h[0], h[1]) - 100) < 1.5 && Number.isInteger(h[2][0]) && Number.isInteger(h[2][1]), 'Griff 45°/100 auf Raster: ' + JSON.stringify(h));
  }
  // Doppelklick Ecke ↔ Rund
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(150);
  const a0 = await p.evaluate(() => { const a = window.__ff.app; const q = a.font.layer('A', a.master).paths[0].pts[0]; return { s: !!q.smooth, x: q.a }; });
  const sp = await S(...a0.x); await p.mouse.click(sp[0], sp[1], { count: 2 }); await sleep(100);
  const a1 = await p.evaluate(() => { const a = window.__ff.app; const q = a.font.layer('A', a.master).paths[0].pts[0]; return !!q.smooth; });
  ok(a1 !== a0.s, 'Doppelklick schaltet Ecke/Rund: ' + a0.s + '→' + a1);
  // W/H mit Auswahl
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); const P = a.font.layer('A', a.master).paths[0]; P.pts.forEach((_, i) => a.sel.add('n:0:' + i)); window.__ff.changed('sel'); }); await sleep(120);
  const wOff = await p.evaluate(() => document.querySelector('#ib_w') && document.querySelector('#ib_w').disabled);
  ok(wOff === false, 'W ist mit Auswahl eingabebereit'); await p.evaluate(() => { document.activeElement.blur(); const a = window.__ff.app; a.sel.clear(); window.__ff.changed('sel'); }); await sleep(120); ok(await p.evaluate(() => !document.querySelector('#ib_x')), 'Ohne Auswahl kein Auswahl-Teil');
  errs.length ? console.log('Seitenfehler:', errs.join('\n')) : console.log('keine Seitenfehler');
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
