// Benannte Präfixe: .glyphs lesen/schreiben behält Namen, Remove Prefixes / Replace Prefix je Instanz
import { instanceProject, hasPrefix } from '../engine/exportparams.js';
import { splitPrefixes } from '../engine/glyphsfile.js';
let f = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) f++; };
const code = 'languagesystem DFLT dflt;\n\n# Prefix: Calt\nlookup L1 { sub a by b; } L1;\n\n# Prefix: Kern\nlookup K1 { pos a b -10; } K1;\n\n@C = [a b];\n\nfeature liga {\nsub f i by fi;\n} liga;';
const ps = splitPrefixes(code.split('@C')[0]);
ok(ps.length === 3 && ps[0].name === 'Präfix' && ps[1].name === 'Calt' && /L1/.test(ps[1].code) && ps[2].name === 'Kern', 'splitPrefixes: ' + JSON.stringify(ps.map((p) => p.name)));
const r = instanceProject({ features: code }, { customParams: [{ name: 'Remove Prefixes', value: ['Calt'] }] }).features;
ok(!/L1/.test(r) && /K1/.test(r) && /@C = \[a b\]/.test(r) && /liga/.test(r), 'Remove Prefixes Calt');
const r2 = instanceProject({ features: code }, { customParams: [{ name: 'Replace Prefix', value: 'Kern; lookup K2 { pos a b -50; } K2;' }] }).features;
ok(/K2/.test(r2) && !/K1/.test(r2) && /L1/.test(r2) && hasPrefix(r2, 'Kern'), 'Replace Prefix Kern');
const r3 = instanceProject({ features: code }, { customParams: [{ name: 'Replace Prefix', value: 'Neu; @X = [a];' }] }).features;
ok(/^@X = \[a\];/.test(r3), 'Replace Prefix ohne Treffer → vorne ergänzt');
console.log(f ? f + ' Fehler' : 'alles ok'); process.exit(f ? 1 : 0);
