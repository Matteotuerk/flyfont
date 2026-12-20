// Bauteile: CornerComponents.glyphs – jede Glyphe mit Ecken muss nach dem Anwenden ihrer „.expectation“ entsprechen
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font, partsHook } from '../src/model.js'; import { readLayers, buildGlyphsText } from '../src/glyphsio.js'; import { applyParts } from '../src/partsgeom.js';
partsHook.apply = (f, n, k, L) => applyParts(f, n, k, L);
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); return f; };
const f = load(fs.readFileSync(process.argv[2], 'utf8'));
const sig = (paths) => paths.map((P) => P.pts.map((q) => [q.a, q.l, q.r].map((v) => v.map(Math.round).join(',')).join(';')).sort().join(' ')).sort().join(' | ');
let ok = 0, bad = 0, none = 0; const m = f.masters[0];
for (const g of f.glyphs) {
  const ex = f.glyph(g.name + '.expectation'); if (!ex) continue; const L = g.layers[m];
  if (!L.parts || !L.parts.length) { none++; continue; }
  const warn = []; const got = applyParts(f, g.name, m, L, (w) => warn.push(w)); const exp = ex.layers[m].paths;
  if (sig(got) === sig(exp)) ok++; else { bad++; if (bad <= 6) console.log('ABWEICHUNG', g.name, warn.join(';'), '\n  got', sig(got).slice(0, 200), '\n  exp', sig(exp).slice(0, 200)); }
}
// Speichern und Öffnen: Bauteile bleiben
const f2 = load(buildGlyphsText(f)); let kept = 0, tot = 0; for (const g of f.glyphs) { const a = g.layers[m].parts || []; tot += a.length; const b = (f2.glyph(g.name).layers[m].parts || []); if (JSON.stringify(a) === JSON.stringify(b)) kept += a.length; }
console.log('gleich', ok, 'abweichend', bad, 'ohne Bauteile', none, '| nach Speichern erhalten', kept, 'von', tot);
