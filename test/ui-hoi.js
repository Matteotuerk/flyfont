// HOI-Werkzeug (Handbuch E61–E64): Knoten-Bahnen biegen (Zwischenpunkt, Griffe, Drehung), Vorschau, .glyphs, Export
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const M = await p.evaluate(() => { const f = window.__ff.app.font; const ms = f.project.masters.map((m) => [m.name, +m.loc]).sort((a, b) => a[1] - b[1]); window.__ff.openEdit(['A'], true); window.__ff.app.master = ms[0][0]; window.__ff.changed('master'); return ms; }); await sleep(250);
  console.log('Master', JSON.stringify(M));
  await p.keyboard.press('Escape'); await p.keyboard.press('i'); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.tool) === 'hoi', 'Taste I wählt das HOI-Werkzeug');
  ok(await p.evaluate(() => !document.getElementById('hoiBox').hidden), 'Info-Feld unten rechts mit Achsenwahl');
  // Knopf in der Mitte der ersten Spanne (Punkt 0 von Pfad 0, Master 0 → Master 1)
  const g = await p.evaluate((m0, m1) => { const f = window.__ff.app.font; const A = f.layer('A', m0).paths[0].pts[0].a, B = f.layer('A', m1).paths[0].pts[0].a; return { A, B, mid: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2] }; }, M[0][0], M[1][0]);
  const sc = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  const s0 = await sc(g.mid); const s1 = await sc([g.mid[0] + 60, g.mid[1]]);
  await p.mouse.move(s0[0], s0[1]); await p.mouse.down(); await p.mouse.move(s1[0], s1[1], { steps: 5 }); await p.mouse.up(); await sleep(200);
  const sp = await p.evaluate((m0) => JSON.stringify(window.__ff.app.font.layer('A', m0).paths[0].pts[0].nd), M[0][0]);
  ok(/"hoi":\{"wght":\{"ip":\[/.test(sp), 'Zwischenpunkt am unteren Knoten gespeichert: ' + sp);
  // Vorschau in der Mitte folgt der Kurve
  const mid = await p.evaluate((l) => { const { interpolateGlyph } = window.__ffHOIL || {}; return null; });
  const ip = await p.evaluate((loc) => { const ff = window.__ff; const f = ff.app.font; const i = window.__ffHOI.interp('A', [loc]); return i.layer.paths[0].pts[0].a; }, (M[0][1] + M[1][1]) / 2);
  ok(Math.abs(ip[0] - (g.mid[0] + 60)) < 1.5, 'Vorschau in der Mitte liegt auf dem Zwischenpunkt: ' + ip.map(Math.round) + ' (linear ' + g.mid.map(Math.round) + ')');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(100);
  ok(await p.evaluate((m0) => !window.__ff.app.font.layer('A', m0).paths[0].pts[0].nd, M[0][0]), 'Undo nimmt die Kurve zurück');
  await p.evaluate(() => window.__ff.runCmd('redo')); await sleep(100);
  // Return = Griffe
  await p.keyboard.press('Enter'); await sleep(120);
  const sp2 = await p.evaluate((m0) => window.__ff.app.font.layer('A', m0).paths[0].pts[0].nd.hoi.wght, M[0][0]);
  ok(sp2.tl != null && sp2.au != null, 'Return wandelt in Griffe (tl/tu/al/au): ' + JSON.stringify(sp2));
  const ip2 = await p.evaluate((loc) => window.__ffHOI.interp('A', [loc]).layer.paths[0].pts[0].a, (M[0][1] + M[1][1]) / 2);
  ok(Math.abs(ip2[0] - ip[0]) < 1.5 && Math.abs(ip2[1] - ip[1]) < 1.5, 'Griffe beschreiben dieselbe Bahn: ' + ip2.map(Math.round));
  // Drehung + Richtung über Info-Feld
  await p.select('#hoiKind', 'rot'); await sleep(150);
  ok(await p.evaluate((m0) => window.__ff.app.font.layer('A', m0).paths[0].pts[0].nd.hoi.wght.rc === 'auto', M[0][0]), 'Rotation mit automatischem Mittelpunkt');
  await p.select('#hoiDir', 'cw'); await sleep(120);
  ok(await p.evaluate((m0) => window.__ff.app.font.layer('A', m0).paths[0].pts[0].nd.hoi.wght.rd === 'cw', M[0][0]), 'Richtung Clockwise');
  ok(await p.$('#hoiGraph') !== null, 'Zeitverlauf-Grafik');
  // Mathematik: Drehung eines Punkts um 90° gegen den Uhrzeigersinn
  const r = await p.evaluate(() => window.__ffHOI.hoiPos([100, 0], [0, 100], { rc: [0, 0] }, 0.5));
  ok(Math.abs(Math.hypot(r[0], r[1]) - 100) < 0.01 && Math.abs(r[0] - r[1]) < 0.01, 'Drehung: Mitte liegt auf dem Kreis ' + r.map((v) => v.toFixed(2)));
  const rcw = await p.evaluate(() => window.__ffHOI.hoiPos([100, 0], [0, 100], { rc: [0, 0], rd: 'cw' }, 0.5)); ok(rcw[0] < 0 && rcw[1] < 0, 'im Uhrzeigersinn der lange Weg: ' + rcw.map((v) => v.toFixed(1)));
  // Linear per Delete
  await p.select('#hoiKind', 'ip'); await sleep(100); await p.focus('#editCanvas').catch(() => {}); await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press('Delete'); await sleep(120);
  ok(await p.evaluate((m0) => !(window.__ff.app.font.layer('A', m0).paths[0].pts[0].nd || {}).hoi, M[0][0]), 'Delete = wieder linear');
  await p.select('#hoiKind', 'ip'); await sleep(100);
  // .glyphs hin und zurück
  const txt = await p.evaluate(() => window.__ff.glyphsText()); ok(/hoi = \{/.test(txt) && /wght = \{/.test(txt) && /ip = \(/.test(txt), '.glyphs: Knoten-Attribut hoi');
  await p.evaluate(async (t) => { await window.__ff.openText(t, 'U2.glyphs'); }, txt); await sleep(300);
  ok(await p.evaluate((m0) => !!(window.__ff.app.font.layer('A', m0).paths[0].pts[0].nd || {}).hoi, M[0][0]), 'nach dem Öffnen wieder da');
  // Export: Zwischen-Ebenen + VF
  const ex = await p.evaluate(async () => { try { const r = await window.__ff.exportFonts({ variable: true }); return r.warnings.filter((w) => /Higher-order/.test(w)).join('') + '|' + r.files.length; } catch (e) { return 'err ' + e.message; } });
  ok(/extra intermediate layer/.test(ex), 'Export legt Zwischen-Ebenen an: ' + ex);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
