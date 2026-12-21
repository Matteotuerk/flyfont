// Handbuch D124: Ecke an einem Extra-Knoten (Kreuzung überlappender Pfade), .glyphs origin mit 4 Werten
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font, partsHook } from '../src/model.js'; import { readLayers, buildGlyphsText } from '../src/glyphsio.js'; import { applyParts, crossOf } from '../src/partsgeom.js';
partsHook.apply = (f, n, k, L) => applyParts(f, n, k, L);
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); return f; };
const f = load(fs.readFileSync(process.argv[2], 'utf8')); const m = f.masters[0];
let fails = 0; const ok = (c, s) => { console.log((c ? 'ok   ' : 'FEHLER ') + s); if (!c) fails++; };
const rect = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((a) => ({ a, l: a, r: a, smooth: false })) });
const g = f.addGlyph('plusX'); for (const mm of f.masters) g.layers[mm] = { width: 700, paths: [rect(50, 300, 650, 400), rect(250, 0, 350, 700)], components: [], anchors: [] };
const L = g.layers[m]; let at = null;
for (let i = 0; i < 4 && !at; i++) for (let j = 0; j < 4; j++) { const x = crossOf(L.paths, [0, i, 1, j]); if (x && Math.hypot(x[0] - 250, x[1] - 400) < 0.5) { at = [0, i, 1, j]; break; } }
ok(!!at, 'Kreuzung (250,400) gefunden: ' + at);
const before = applyParts(f, 'plusX', m, L); ok(before.length === 2, 'ohne Bauteile: zwei Pfade');
L.parts = [{ type: 'corner', name: '_corner.one', at }]; f.touch(); const warn = [];
const out = applyParts(f, 'plusX', m, L, (w) => warn.push(w));
ok(out.length === 1, 'Überlappung entfernt: ' + out.length + ' Pfad(e) ' + warn.join(';'));
const pts = out.flatMap((P) => P.pts.map((q) => q.a)); ok(!pts.some((a) => Math.hypot(a[0] - 250, a[1] - 400) < 0.5), 'Ecke ersetzt den Extra-Knoten');
ok(pts.length > 12, 'Ecken-Punkte eingefügt: ' + pts.length);
const t = buildGlyphsText(f); ok(/type = Corner/.test(t), 'als Corner-Hint gespeichert');
const f2 = load(t); const P2 = (f2.glyph('plusX').layers[m].parts || [])[0]; ok(P2 && JSON.stringify(P2.at) === JSON.stringify(at), 'nach Öffnen gleiche Stelle: ' + (P2 && P2.at));
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
