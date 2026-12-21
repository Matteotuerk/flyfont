// Path › Other › Convert to Quadratic / Cubic: Genauigkeit, .glyphs „q“-Knoten hin und zurück, TrueType-Mittelpunkte
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { readLayers, buildGlyphsText, pathToShape, shapeToPath } from '../src/glyphsio.js'; import { pathToQuadratic, pathToCubic } from '../src/quadratic.js';
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); return f; };
let fails = 0; const ok = (c, s) => { console.log((c ? 'ok   ' : 'FEHLER ') + s); if (!c) fails++; };
const f = load(fs.readFileSync(process.argv[2], 'utf8')); const m = f.masters[0];
const g = f.glyphs.find((g) => g.layers[m] && g.layers[m].paths.some((P) => P.pts.some((q) => q.l[0] !== q.a[0] || q.l[1] !== q.a[1])));
const L = g.layers[m]; console.log('Glyphe', g.name);
const sample = (paths) => { const o = []; for (const P of paths) { const n = P.pts.length; for (let i = 0; i < (P.closed ? n : n - 1); i++) { const p = P.pts[i], q = P.pts[(i + 1) % n]; for (let k = 0; k <= 20; k++) { const t = k / 20, u = 1 - t; o.push([0, 1].map((j) => u * u * u * p.a[j] + 3 * u * u * t * p.r[j] + 3 * u * t * t * q.l[j] + t * t * t * q.a[j])); } } } return o; };
const dist = (A, B) => { let m = 0; for (const a of A) { let best = Infinity; for (const b of B) best = Math.min(best, Math.hypot(a[0] - b[0], a[1] - b[1])); m = Math.max(m, best); } return m; };
const Q = L.paths.map((P) => pathToQuadratic(P));
const d = dist(sample(L.paths), sample(Q)); ok(d < 1.6, 'Abweichung nach Convert to Quadratic: ' + d.toFixed(2));
ok(Q.every((P) => P.quad), 'Pfade als quadratisch markiert');
const sh = Q.map(pathToShape); const types = sh.flatMap((s) => s.nodes.map((n) => String((n.items || n)[2]))); ok(types.some((t) => t[0] === 'q') && !types.some((t) => t[0] === 'c'), 'Knoten q statt c: ' + [...new Set(types)].join(','));
const C = Q.map(pathToCubic); ok(!pathToShape(C[0]).nodes.some((n) => String((n.items || n)[2])[0] === 'q'), 'Convert to Cubic schreibt wieder c-Knoten');
// TrueType: zwei Off-Curves hintereinander = gedachter Mittelpunkt
const tt = shapeToPath({ closed: 1, nodes: [[0, 0, 'l'], [0, 100, 'o'], [100, 100, 'o'], [100, 0, 'q']] });
ok(tt.pts.length === 3 && Math.abs(tt.pts[2].a[0] - 50) < 1e-6 && Math.abs(tt.pts[2].a[1] - 100) < 1e-6 || tt.pts.some((q) => Math.abs(q.a[0] - 50) < 1e-6 && Math.abs(q.a[1] - 100) < 1e-6), 'gedachter Mittelpunkt (50,100) eingefügt: ' + tt.pts.map((q) => q.a.join(',')).join(' '));
L.paths = Q; const f2 = load(buildGlyphsText(f)); { const B = f2.glyph(g.name).layers[m].paths; const dd = dist(sample(Q), sample(B)); ok(B.every((P) => P.quad) && dd < 0.05, '.glyphs speichern/öffnen: quadratisch und gleich (' + dd.toFixed(3) + ')'); }
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
