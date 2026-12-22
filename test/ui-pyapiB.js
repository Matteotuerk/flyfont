// Skript-Schnittstelle: gebräuchliche Aufrufe (Hilfslinien, Hintergrund, Ebenenfarbe, syncMetrics, Extrempunkte, Features/Klassen)
// Python: lokale Laufzeit, wenn /tmp/pyo/package existiert (npm pack pyodide), sonst Standard (Internet)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const http = require('http'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const PYO = '/tmp/pyo/package'; let srv = null, base = null;
if (fs.existsSync(PYO + '/pyodide.js')) { srv = http.createServer((q, r) => { const f = path.join(PYO, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { r.setHeader('Access-Control-Allow-Origin', '*'); if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': /\.m?js$/.test(f) ? 'text/javascript' : /\.wasm$/.test(f) ? 'application/wasm' : 'application/octet-stream' }); r.end(d); }); }).listen(8766); base = 'http://127.0.0.1:8766/'; }
const SCRIPT = `
f = Glyphs.font
m = f.masters[0].id
L = f.glyphs['A'].layers[m]
L.guides.append(GSGuide((100, 200), 45))
L.guides[-1].x = 120
bg = L.background
bg.anchors = [GSAnchor('bgdot', (5, 6))]
L.color = 3
L.leftMetricsKey = '=50'
L.syncMetrics()
n = f.glyphs['n'].layers[m]
before = sum(len(p.nodes) for p in n.paths)
p = GSPath()
for xy in [(0, 0), (100, 100), (200, 0)]:
    nd = GSNode(xy, GSLINE); p.nodes.append(nd)
p.closed = True
n.paths.append(p)
p.applyTransform((1, 0, 0, 1, 0, 0))
print('features', [x.name for x in f.features], 'classes', [c.name for c in f.classes])
f.classes.append(GSClass('Vowels', 'a e'))
f.features['liga'] = GSFeature('liga', 'sub f i by fi;')
f.features['liga'].code = 'sub f l by fl;'
f.updateFeatures()
print('ok', len(L.guides), before)
print('zones', len(f.masters[0].alignmentZones), f.masters[0].alignmentZones[0].size != 0, f.glyphs['A'].mastersCompatible)
`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1500, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  if (base) await F((u) => { window.__ff.app.settings.pyodideBase = u; }, base);
  await F((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await F(() => { window.__ff.app.font.project.features = '@UC = [A B];\nlanguagesystem DFLT dflt;\nfeature smcp {\nsub a by a.sc;\n} smcp;\n'; });
  const r = await F((s) => window.__ffus.runPython(s), SCRIPT);
  ok(!r.error, 'Skript läuft ' + (r.error || '') + ' ' + r.output);
  ok(/zones [3-5] True True/.test(r.output), 'alignmentZones und mastersCompatible: ' + (r.output.match(/zones.*/) || [''])[0]);
  ok(/features \['smcp'\] classes \['UC'\]/.test(r.output), 'font.features/classes gelesen: ' + r.output.split('\n')[0]);
  const st = await F(() => { const f = window.__ff.app.font; const m = f.masters[0]; const L = f.glyph('A').layers[m]; return { g: L.guides, bg: L.background && L.background.anchors, col: L.color, lsb: Math.round(f.bounds('A', m).xMin), fea: f.project.features, np: f.glyph('n').layers[m].paths.length }; });
  ok(st.g && st.g.length && st.g[st.g.length - 1].x === 120 && st.g[st.g.length - 1].angle === 45, 'Hilfslinie angelegt und verschoben: ' + JSON.stringify(st.g));
  ok(st.bg && st.bg.some((a) => a.name === 'bgdot'), 'Hintergrund-Anker gesetzt');
  ok(st.col === 'gelb', 'Ebenenfarbe: ' + st.col);
  ok(st.lsb === 50, 'syncMetrics wendet =50 an: LSB ' + st.lsb);
  ok(/@UC = \[A B\];/.test(st.fea) && /@Vowels = \[a e\];/.test(st.fea) && /languagesystem DFLT dflt;/.test(st.fea) && /feature smcp \{\nsub a by a\.sc;\n\} smcp;/.test(st.fea) && /feature liga \{\nsub f l by fl;\n\} liga;/.test(st.fea), 'Features/Klassen zurückgeschrieben:\n' + st.fea);
  // Extrempunkte
  const r2 = await F((s) => window.__ffus.runPython(s), `
L = Glyphs.font.glyphs['n'].layers[Glyphs.font.masters[0].id]
p = GSPath()
for xy, t in [((0, 0), GSLINE), ((0, 100), GSOFFCURVE), ((100, 200), GSOFFCURVE), ((200, 0), GSCURVE)]:
    p.nodes.append(GSNode(xy, t))
p.closed = True
L.paths = [p]
c0 = len(p.nodes)
L.addNodesAtExtremes()
print(c0, len(L.paths[0].nodes))
`);
  const nn = (r2.output || '').trim().split(' ').map(Number);
  ok(!r2.error && nn[1] > nn[0], 'addNodesAtExtremes fügt Punkte ein: ' + (r2.error || r2.output));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); if (srv) srv.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
