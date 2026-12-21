// Parameter „Propagate Anchors“ (Handbuch D94/P122) und Filter nicht im Variable Font (E18)
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { readLayers } from '../src/glyphsio.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const d = GW.parsePlist(fs.readFileSync(process.argv[2], 'utf8')); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f);
const { project, raws } = f.toEngine(); const inst = { name: 'R', loc: project.masters[0].loc };
const anc = (P) => { const r = GW.buildFont(P, raws, { instance: inst }); const g = r.glyphs.find((x) => x.name === 'adieresis'); return (g && g.anchors || []).map((a) => a.name).sort().join(','); };
const a1 = anc(project); ok(a1.length > 0, 'Standard: adieresis erbt Anker: ' + a1);
const a2 = anc({ ...project, customParams: [...(project.customParams || []), { name: 'Propagate Anchors', value: 0 }] }); ok(a2 === '', 'Propagate Anchors = aus: keine geerbten Anker: „' + a2 + '“');
const a3 = anc({ ...project, customParams: [...(project.customParams || []), { name: 'Propagate Anchors', value: 0, disabled: true }] }); ok(a3 === a1, 'deaktivierter Parameter wirkt nicht');
const src = fs.readFileSync('engine/variable.js', 'utf8'); ok(/c\.name === 'Filter' \|\| c\.name === 'PreFilter'/.test(src), 'VF baut ohne Filter/PreFilter-Parameter');
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
