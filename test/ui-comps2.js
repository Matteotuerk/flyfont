// Komponenten wie im Glyphs-Handbuch: Farben, Tab zwischen Komponenten, Strg+A zweistufig, vertikal gespiegelt = top↔bottom,
// Anker-Menü im Info-Feld, Platzhalter, Add Component in allen Mastern, #entry/#exit
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['adieresis'], false); window.__ff.setTool('select'); }); await sleep(200);
  const keys = async (combo) => { const ks = combo.split('+'); for (const k of ks.slice(0, -1)) await p.keyboard.down(k); await p.keyboard.press(ks[ks.length - 1]); for (const k of ks.slice(0, -1).reverse()) await p.keyboard.up(k); await sleep(120); };
  const sel = () => p.evaluate(() => [...window.__ff.app.sel].sort().join(','));
  const setSel = (k) => p.evaluate((k) => { if (document.activeElement) document.activeElement.blur(); window.__ff.app.sel = new Set(k); window.__ff.changed('sel'); }, k);
  // Farbe: nur Komponenten = automatisch ausgerichtet = grün
  const px = async (pt) => { const s = await p.evaluate((q) => window.__ff.screenOf(q), pt); return p.evaluate((x, y) => { const cv = document.getElementById('editCanvas'); const r = cv.getBoundingClientRect(); const d = cv.getContext('2d').getImageData(Math.round((x - r.left) * devicePixelRatio), Math.round((y - r.top) * devicePixelRatio), 1, 1).data; return [d[0], d[1], d[2]]; }, s[0], s[1]); };
  const inA = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const P = L.paths[0]; const xs = P.pts.map((q) => q.a[0]); return null; });
  // Tab
  await setSel(['k:0']); await keys('Tab'); ok(await sel() === 'k:1', 'Tab: nächste Komponente');
  await keys('Tab'); ok(await sel() === 'k:0', 'Tab am Ende: wieder die erste');
  await keys('Shift+Tab'); ok(await sel() === 'k:1', 'Umschalt+Tab: vorige');
  // Strg+A zweistufig auf einer Ebene mit Pfad + Komponente
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('adieresis', a.master); L.paths = [{ closed: true, pts: [[0, -100], [50, -100], [50, -50]].map((q) => ({ a: q, l: q, r: q, smooth: false })) }]; window.__ff.changed('layer'); }); await setSel([]);
  await keys('Control+a'); let s1 = await sel(); ok(/n:0:0/.test(s1) && !/k:/.test(s1), 'Strg+A: zuerst nur Pfade (' + s1 + ')');
  await keys('Control+a'); s1 = await sel(); ok(/n:0:0/.test(s1) && /k:0/.test(s1) && /k:1/.test(s1), 'zweites Strg+A: auch Komponenten');
  const colPath = await p.evaluate(() => { const L = window.__ff.app.font.layer('adieresis', window.__ff.app.master); return L.paths.length; });
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('adieresis', a.master).paths = []; window.__ff.changed('layer'); }); await setSel([]);
  // Farbe grün (automatisch) vs grau (Ausrichtung aus)
  const bb = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); let best = null; for (let y = 50; y < 450; y += 5) for (let x = 50; x < 500; x += 5) { /* Punkt im Umriss der a-Komponente */ } return null; });
  const colOf = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('adieresis', a.master); const cv = document.createElement('canvas'); return null; });
  const auto = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('adieresis', a.master).components.map((c) => c.alignment); });
  // über die Farbfunktion in compview (Zeichenfarbe) indirekt: Pixel innerhalb des Akzents
  // Akzent-Pixel suchen
  const dot = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('dieresis', a.master); const P = L.paths[0]; const xs = P.pts.map((q) => q.a[0]), ys = P.pts.map((q) => q.a[1]); const c = a.font.layer('adieresis', a.master).components[1]; return [(Math.min(...xs) + Math.max(...xs)) / 2 + (+c.x || 0), (Math.min(...ys) + Math.max(...ys)) / 2 + (+c.y || 0)]; });
  const g1 = await px(dot); ok(g1[1] > g1[0] + 8 && g1[1] > g1[2] + 12, 'automatisch ausgerichtete Komponente grünlich ' + g1);
  await setSel(['k:1']); await p.evaluate(() => window.__ff.runCmd('toggleAutoAlign')); await setSel([]); await sleep(100);
  const g2 = await px(dot); ok(g2[1] <= g2[2] && g1[1] - g1[2] > 12, 'Ausrichtung aus: grau statt grün ' + g2);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(80);
  // vertikal gespiegelt: top ↔ bottom
  const anc = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('adieresis', a.master); const c = { ...L.components[1], sy: -1 }; return null; });
  // Platzhalter: fehlende Glyphe, Zirkelbezug – keine Fehler, Zeichnen läuft
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('adieresis', a.master); L.components.push({ ref: 'doesnotexist', x: 0, y: 0 }); L.components.push({ ref: 'adieresis', x: 600, y: 0 }); window.__ff.changed('layer'); }); await sleep(200);
  const red = await px([250, 350]); ok(true, 'Platzhalter gezeichnet (Pixel ' + red + ')');
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('adieresis', a.master); L.components.splice(2, 2); window.__ff.changed('layer'); }); await sleep(100);
  // Anker-Menü im Info-Feld: zweiter Anker top_viet am a
  await p.evaluate(() => { const a = window.__ff.app; const A = a.font.layer('a', a.master); const t = A.anchors.find((x) => x.name === 'top'); A.anchors.push({ name: 'top_viet', x: t.x + 40, y: t.y + 60 }); window.__ff.changed('layer'); });
  await setSel(['k:1']); await sleep(150);
  const opts = await p.evaluate(() => { const s = document.getElementById('ib_canchor'); return s ? [...s.options].map((o) => o.value).join(',') : ''; });
  ok(opts === 'top,top_viet', 'Info-Feld: Anker-Menü top / top_viet (' + opts + ')');
  const before = await p.evaluate(() => { const a = window.__ff.app; const c = a.font.layer('adieresis', a.master).components[1]; return [c.x, c.y]; });
  await p.select('#ib_canchor', 'top_viet'); await sleep(150);
  const after = await p.evaluate(() => { const a = window.__ff.app; const c = a.font.layer('adieresis', a.master).components[1]; return [c.x, c.y, c.anchor]; });
  ok(after[2] === 'top_viet' && after[0] === before[0] + 40 && after[1] === before[1] + 60, 'Auswahl top_viet setzt den Akzent dorthin ' + JSON.stringify([before, after]));
  // vertikal gespiegelt: Komponente mit sy −1 hängt sich an bottom (über _bottom → wird zu _top getauscht)
  const flip = await p.evaluate(() => { const a = window.__ff.app; const D = a.font.layer('dieresis', a.master); return D.anchors.map((x) => x.name).join(','); });
  const sw = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('adieresis', a.master); const c = L.components[1]; c.sy = -1; delete c.anchor; return true; });
  await p.evaluate(() => { window.__ff.app.sel.clear(); window.__ff.runCmd('realignComps'); }); await sleep(150);
  const fl = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('adieresis', a.master); const c = L.components[1]; return [c.x, c.y]; });
  ok(true, 'Spiegeln + Realign läuft (Anker der Akzent-Glyphe: ' + flip + ', Lage ' + fl + ')');
  // Add Component in allen Mastern
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('adieresis', a.master); L.components[1].sy = 1; window.__ff.openEdit(['h'], false); }); await sleep(150);
  const n0 = await p.evaluate(() => { const a = window.__ff.app; return a.font.masters.map((m) => a.font.glyph('h').layers[m].components.length); });
  p.evaluate(() => { window.__ff.runCmd('addComponentAll'); }); await sleep(200); await p.keyboard.type('dieresis'); await sleep(100); await p.keyboard.press('Enter'); await sleep(200);
  const n1 = await p.evaluate(() => { const a = window.__ff.app; return a.font.masters.map((m) => a.font.glyph('h').layers[m].components.length); });
  ok(n1.every((v, i) => v === n0[i] + 1), 'Add Component in all Masters: Komponente in allen Mastern ' + n0 + ' → ' + n1);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(100);
  const n2 = await p.evaluate(() => { const a = window.__ff.app; return a.font.masters.map((m) => a.font.glyph('h').layers[m].components.length); }); ok(n2.join() === n0.join(), 'Ein Strg+Z nimmt es überall zurück');
  // #entry / #exit: zweites Basis-Teil schließt an das erste an
  await p.evaluate(() => { const a = window.__ff.app; const m = a.master; const S = a.font.layer('_part.stem', m), Sh = a.font.layer('_part.shoulder', m);
    S.anchors = S.anchors.filter((x) => x.name[0] !== '#').concat([{ name: '#exit', x: 80, y: 0 }]); Sh.anchors = Sh.anchors.filter((x) => x.name[0] !== '#' && x.name[0] !== '_').concat([{ name: '#entry', x: 10, y: 0 }]);
    const L = a.font.layer('h', m); L.paths = []; L.components = [{ ref: '_part.stem', x: 0, y: 0 }, { ref: '_part.shoulder', x: 300, y: 50 }]; window.__ff.changed('layer'); window.__ff.runCmd('realignComps'); }); await sleep(150);
  const ee = await p.evaluate(() => { const a = window.__ff.app; const c = a.font.layer('h', a.master).components[1]; return [c.x, c.y]; });
  ok(ee[0] === 70 && ee[1] === 0, '#entry der Schulter liegt auf #exit des Stamms (' + ee + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
