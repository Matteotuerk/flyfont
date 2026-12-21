// Handbuch D122: Zwischen-Ebenen „Width x% Height y%“ der Bauteil-Glyphe – Skalieren interpoliert statt dehnt
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font, partsHook, clone } from '../src/model.js'; import { readLayers, buildGlyphsText } from '../src/glyphsio.js'; import { applyParts } from '../src/partsgeom.js';
partsHook.apply = (f, n, k, L) => applyParts(f, n, k, L);
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); return f; };
const f = load(fs.readFileSync(process.argv[2], 'utf8')); const m = f.masters[0];
let fails = 0; const ok = (c, s) => { console.log((c ? 'ok   ' : 'FEHLER ') + s); if (!c) fails++; };
const sig = (paths) => paths.map((P) => P.pts.map((q) => q.a.map((v) => Math.round(v)).join(',')).join(';')).join(' | ');
const g = f.glyphs.find((g) => !g.name.endsWith('.expectation') && (g.layers[m].parts || []).some((p) => p.type === 'corner')); const L = g.layers[m];
const P = L.parts.find((p) => p.type === 'corner'); const cg = f.glyph(P.name); console.log('Glyphe', g.name, 'Ecke', P.name);
const run = (sc) => { P.raw = Object.assign({}, P.raw || {}, { scale: sc }); f.touch(); return sig(applyParts(f, g.name, m, L)); };
const one = run([1, 1]), stretch = run([1.25, 1]);
ok(one !== stretch, 'Skalierung 125 % verändert die Form');
// Ebene „Width 150%“ = gedehnte Master-Zeichnung → gleiches Ergebnis wie Dehnen
const base = cg.layers[m]; const S = clone(base); S.paths.forEach((Q) => Q.pts.forEach((q) => { for (const k of ['a', 'l', 'r']) q[k] = [q[k][0] * 1.5, q[k][1]]; })); S.anchors.forEach((a) => { a.x *= 1.5; });
S.meta = { kind: 'backup', master: m, name: 'Width 150% Height 100%' }; cg.layers['~ps'] = S;
{ const r = run([1.25, 1]); ok(r === stretch, 'gedehnte Zwischen-Ebene: wie Dehnen ' + (r === stretch ? '' : r + ' vs ' + stretch)); }
// Ebene „Width 150%“ = ungedehnte Zeichnung → bei 125 % keine Dehnung (wie 100 %)
const U = clone(base); U.meta = S.meta; cg.layers['~ps'] = U;
ok(run([1.25, 1]) === one, 'gleich gezeichnete Zwischen-Ebene: 125 % sieht aus wie 100 %');
ok(run([1.25, 1.2]) === run([1, 1.2]), 'Höhe ohne Zwischen-Ebene wird weiter gedehnt');
// Speichern/Öffnen: Ebene bleibt mit Namen
const f2 = load(buildGlyphsText(f)); const names = Object.values(f2.glyph(P.name).layers).map((x) => x.meta && x.meta.name);
ok(names.includes('Width 150% Height 100%'), 'nach Speichern erhalten: ' + names.filter(Boolean).join(','));
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
