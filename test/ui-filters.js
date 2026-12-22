// Filter-Menü (Round Corners, Roughen, Hatch Outline, Extrude, Rounded Font, Shape Order, Glyph as Image) und Path › Harmonize / Cursivy
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; p.setDefaultTimeout(8000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const info = (g = 'A') => p.evaluate((g) => { const a = window.__ff.app; const L = a.font.layer(g, a.master); return { n: L.paths.length, pts: L.paths.map((P) => P.pts.length), xs: L.paths.flatMap((P) => P.pts.map((q) => q.a[0])), ys: L.paths.flatMap((P) => P.pts.map((q) => q.a[1])), sm: L.paths.flatMap((P) => P.pts.map((q) => !!q.smooth)) }; }, g);
  const setSquare = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const sq = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false })) }); L.paths = [sq(100, 0, 400, 600)]; L.components = []; a.sel.clear(); window.__ff.changed(); });
  const setVal = (id, v) => p.$eval('#ff_' + id, (e, v) => { if (e.type === 'checkbox') e.checked = !!v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const btn = (i) => p.click('#dlgBtns [data-i="' + i + '"]');
  const undo = async () => { await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150); };

  // Menü: Filter-Einträge aktiv
  const menu = await p.evaluate(() => ['fRoundCorners', 'fRoughen', 'fHatch', 'fExtrude', 'fRoundedFont', 'fShapeOrder', 'fGlyphImage', 'harmonize', 'cursivy'].map((id) => { const c = window.__ff.commands.find((x) => x.id === id); return c ? !c.todo && (!c.enabled || c.enabled()) : null; }));
  chk(menu.every((x) => x === true || x === null), 'Befehle aktiv ' + JSON.stringify(menu));

  // Round Corners: Vorschau, Abbrechen, Anwenden, Rückgängig
  await setSquare(); const i0 = await info();
  await p.evaluate(() => { window.__ff.runCmd('fRoundCorners'); }); await sleep(200);
  chk(await p.$eval('#dialog', (d) => !d.hidden), 'Round Corners: Dialog offen');
  await setVal('radius', 40); await sleep(150);
  chk((await info()).pts[0] === 8, 'Vorschau: 4 Ecken → 8 Punkte');
  await btn(0); await sleep(150); chk((await info()).pts[0] === 4, 'Abbrechen stellt wieder her');
  await p.evaluate(() => { window.__ff.runCmd('fRoundCorners'); }); await sleep(200); await setVal('radius', 40); await btn(1); await sleep(200);
  const ir = await info(); chk(ir.pts[0] === 8 && ir.xs.includes(140) && ir.ys.includes(40), 'Anwenden: Rundung 40 ' + JSON.stringify(ir.xs));
  await undo(); chk((await info()).pts[0] === 4, 'Strg+Z');
  // Innenecken (negativer Radius) am L
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: [[0, 0], [300, 0], [300, 80], [80, 80], [80, 500], [0, 500]].map((v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false })) }]; window.__ff.changed(); });
  await p.evaluate(() => { window.__ff.runCmd('fRoundCorners'); }); await sleep(200); await setVal('radius', -20); await btn(1); await sleep(200);
  chk((await info()).pts[0] === 7, 'Negativer Radius rundet nur die Innenecke ' + (await info()).pts[0]);
  // nur gewählte Ecke
  await setSquare(); await p.evaluate(() => { window.__ff.app.sel.add('n:0:1'); });
  await p.evaluate(() => { window.__ff.runCmd('fRoundCorners'); }); await sleep(200); await setVal('radius', 30); await btn(1); await sleep(200);
  chk((await info()).pts[0] === 5, 'Nur gewählter Punkt wird gerundet');
  // Rerun Last Filter (Strg+R)
  await setSquare(); await p.keyboard.down('Control'); await p.keyboard.press('r'); await p.keyboard.up('Control'); await sleep(200);
  chk((await info()).pts[0] >= 5, 'Strg+R wiederholt Round Corners');

  // Roughen
  await setSquare(); await p.evaluate(() => { window.__ff.runCmd('fRoughen'); }); await sleep(200); await setVal('seg', 30); await setVal('h', 6); await setVal('v', 6); await btn(1); await sleep(200);
  const ig = await info(); chk(ig.pts[0] > 50, 'Roughen: viele Punkte ' + ig.pts[0]);
  // Hatch Outline
  await setSquare(); await p.evaluate(() => { window.__ff.runCmd('fHatch'); }); await sleep(200); await setVal('angle', 0); await setVal('step', 100); await setVal('width', 20); await btn(1); await sleep(300);
  const ih = await info(); chk(ih.n >= 5 && ih.n <= 7, 'Hatch: waagrechte Balken ' + ih.n);
  // Extrude
  await setSquare(); await p.evaluate(() => { window.__ff.runCmd('fExtrude'); }); await sleep(200); await setVal('offset', 60); await setVal('angle', -45); await btn(1); await sleep(300);
  const ie = await info(); chk(ie.n === 2 && ie.pts[0] === 4 && ie.pts[1] === 6 && Math.min(...ie.ys) < -40, 'Extrude wie Glyphs: Vorderseite + Tiefe ohne Vorderseite (4 + 6 Punkte) ' + JSON.stringify(ie.pts));
  // Rounded Font
  await setSquare(); await p.evaluate(() => { window.__ff.runCmd('fRoundedFont'); }); await sleep(200); await setVal('stem', 60); await btn(1); await sleep(400);
  const io = await info(); chk(io.n === 1 && io.pts[0] >= 8 && io.sm.filter(Boolean).length >= 4, 'Rounded Font: runde Ecken ' + JSON.stringify(io.pts));

  // Harmonize
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: [{ a: [0, 100], l: [0, 40], r: [0, 160], smooth: true }, { a: [100, 200], l: [40, 200], r: [170, 200], smooth: true }, { a: [200, 100], l: [200, 160], r: [200, 40], smooth: true }, { a: [100, 0], l: [160, 0], r: [40, 0], smooth: true }] }]; window.__ff.changed(); });
  await p.evaluate(() => { window.__ff.runCmd('harmonize'); }); await sleep(200);
  const ih2 = await info(); chk(ih2.xs[1] !== 100, 'Harmonize verschiebt den Knoten auf der Griff-Linie ' + ih2.xs[1]);
  // Cursivy
  await setSquare(); await p.evaluate(() => { window.__ff.runCmd('cursivy'); }); await sleep(200); await setVal('angle', 10); await setVal('oy', 0); await btn(1); await sleep(200);
  const ic = await info(); chk(Math.abs(ic.xs[2] - (400 + 600 * Math.tan(10 * Math.PI / 180))) < 1, 'Cursivy schrägt Stämme ' + ic.xs[2]);

  // Shape Order: zwei Master mit vertauschten Formen
  await p.evaluate(() => { const a = window.__ff.app; const f = a.font; const sq = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false })) });
    const ms = f.masters; f.layer('A', ms[0]).paths = [sq(0, 0, 100, 100), sq(200, 0, 300, 100)]; if (ms[1]) f.layer('A', ms[1]).paths = [sq(210, 0, 320, 100), sq(0, 0, 120, 100)]; window.__ff.changed(); });
  const nm = await p.evaluate(() => window.__ff.app.font.masters.length);
  await p.evaluate(() => { window.__ff.runCmd('fShapeOrder'); }); await sleep(250);
  chk(await p.$$eval('.soCell', (x) => x.length) === nm * 2, 'Shape Order zeigt alle Formen aller Master');
  await p.click('#soAuto'); await sleep(100); await btn(1); await sleep(200);
  if (nm > 1) { const x1 = await p.evaluate(() => { const f = window.__ff.app.font; return f.layer('A', f.masters[1]).paths[0].pts[0].a[0]; }); chk(x1 === 0, 'Match First Master ordnet um ' + x1); }

  // Übersicht: Roughen auf mehrere Glyphen
  await p.evaluate(() => { const a = window.__ff.app; a.fontSel = new Set(['a', 'n']); }); await p.evaluate(() => { window.__ff.runCmd('fontTab'); }); await sleep(200);
  const isFont = await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].type === 'font');
  if (isFont) { const b0 = (await info('a')).pts.reduce((s, x) => s + x, 0); await p.evaluate(() => { window.__ff.runCmd('fRoughen'); }); await sleep(200); await btn(1); await sleep(400); const b1 = (await info('a')).pts.reduce((s, x) => s + x, 0); chk(b1 > b0, 'Übersicht: Roughen auf gewählte Glyphen ' + b0 + '→' + b1); }
  else console.log('(Übersicht-Test übersprungen: showTab fehlt)');

  // Glyph as Image (SVG)
  await p.evaluate(() => window.__ff.openEdit(['n'], false)); await sleep(200);
  await p.evaluate(() => { window.__dl = []; HTMLAnchorElement.prototype.click = function () { window.__dl.push(this.download); }; });
  await p.evaluate(() => { window.__ff.runCmd('fGlyphImage'); }); await sleep(200); await p.select('#giF', 'svg'); await btn(1); await sleep(300);
  chk((await p.evaluate(() => window.__dl)).includes('n.svg'), 'Glyph as Image speichert n.svg');
  await p.evaluate(() => { window.__ff.runCmd('fGlyphImage'); }); await sleep(200); await p.select('#giF', 'png'); await btn(1); await sleep(600);
  chk((await p.evaluate(() => window.__dl)).includes('n.png'), 'Glyph as Image speichert n.png');
  await p.evaluate(() => { window.__pdf = null; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { if (bl.type === 'application/pdf') window.__pdf = bl; return o(bl); }; window.__ff.runCmd('fGlyphImage'); }); await sleep(200); await p.select('#giF', 'pdf'); await btn(1); await sleep(300);
  const pdf = await p.evaluate(async () => window.__pdf && (await window.__pdf.text())); fs.writeFileSync('/tmp/n_test.pdf', pdf || '');
  chk((await p.evaluate(() => window.__dl)).includes('n.pdf') && /^%PDF-1\.4/.test(pdf || '') && / c\n/.test(pdf) && /%%EOF/.test(pdf), 'Glyph as Image speichert n.pdf als Vektor-PDF');

  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
