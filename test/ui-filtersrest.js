// Handbuch-Rest: Hatch ohne Offset Path (offene Linien), Remove Overlap entfernt Streupunkte, Enforce Compatibility Check, Hinweis auf extrapolierte Instanzen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(300);
  let ok = true; p.setDefaultTimeout(8000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const sq = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const s = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false })) }); L.paths = [s(100, 0, 400, 500)]; L.components = []; a.sel.clear(); window.__ff.changed('layer'); });
  const setVal = (id, v) => p.$eval('#ff_' + id, (e, v) => { if (e.type === 'checkbox') e.checked = !!v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const btn = (i) => p.click('#dlgBtns [data-i="' + i + '"]');
  // Hatch: Offset Path aus → offene, waagrechte Linien von Rand zu Rand
  await sq(); await p.evaluate(() => { window.__ff.runCmd('fHatch'); }); await sleep(200);
  await setVal('angle', 0); await setVal('step', 100); await setVal('offsetPath', false); await btn(1); await sleep(300);
  const h = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); return L.paths.map((P) => ({ c: P.closed, n: P.pts.length, x: P.pts.map((q) => q.a[0]), y: P.pts.map((q) => q.a[1]) })); });
  chk(h.length >= 4 && h.every((P) => !P.c && P.n === 2 && P.y[0] === P.y[1] && Math.min(...P.x) === 100 && Math.max(...P.x) === 400), 'Hatch ohne Offset Path: ' + h.length + ' offene Linien 100→400');
  // mit Offset Path (Standard) wieder Flächen
  await sq(); await p.evaluate(() => { window.__ff.runCmd('fHatch'); }); await sleep(200); await setVal('offsetPath', true); await btn(1); await sleep(300);
  chk(await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); return L.paths.length > 0 && L.paths.every((P) => P.closed); }), 'Hatch mit Offset Path: geschlossene Balken');
  // Remove Overlap entfernt Streupunkte, offene Linien bleiben
  await sq(); await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const pt = (v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false }); L.paths.push({ closed: false, pts: [pt([600, 100])] }, { closed: false, pts: [pt([600, 200]), pt([700, 300])] }); window.__ff.changed('layer'); window.__ff.runCmd('removeOverlap'); });
  await sleep(200);
  const ro = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); return L.paths.map((P) => (P.closed ? 'c' : 'o') + P.pts.length).join(' '); });
  chk(ro === 'c4 o2', 'Remove Overlap: Streupunkt weg, offene Linie bleibt (' + ro + ')');
  // Extrapolierte Instanz → Hinweis
  const w = await p.evaluate(() => { const pj = window.__ff.app.font.project; const hi = Math.max(...pj.masters.map((m) => +m.loc)); return window.__ff.exportFonts({ otf: true, instances: [{ name: 'Ultra', loc: hi + 50, weightClass: 900 }] }).warnings; });
  chk(w.some((x) => /outside the masters/.test(x)), 'extrapolierte Instanz: Hinweis ' + JSON.stringify(w.filter((x) => /outside/.test(x))));
  // Enforce Compatibility Check: inkompatible Glyphe stoppt den Export von Instanzen
  const ec = await p.evaluate(() => { const f = window.__ff.app.font; const pj = f.project; const L = f.layer('A', f.masters[1]); L.paths = L.paths.slice(0, 0); window.__ff.changed('layer');
    const one = () => { try { window.__ff.exportFonts({ otf: true, instances: [pj.instances[0] || { name: 'X', loc: pj.masters[0].loc }] }); return 'ok'; } catch (e) { return e.message; } };
    const before = one(); pj.customParams = (pj.customParams || []).concat([{ name: 'Enforce Compatibility Check', value: 1 }]); const after = one(); return { before, after }; });
  chk(ec.before === 'ok' && /Enforce Compatibility Check: \d+ glyph/.test(ec.after) && /\bA\b/.test(ec.after), 'Enforce Compatibility Check stoppt den Export: ' + ec.after.slice(0, 120));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
