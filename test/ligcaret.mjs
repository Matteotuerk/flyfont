// Handbuch A178: Ligatur-Carets (caret_1, caret_2 …) landen als LigCaretList in GDEF
import fs from 'fs'; import { execFileSync } from 'child_process'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { readLayers } from '../src/glyphsio.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const d = GW.parsePlist(fs.readFileSync(process.argv[2], 'utf8')); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f);
const { project, raws } = f.toEngine(); const inst = { name: 'R', loc: project.masters[0].loc };
const lig = raws.find((r) => r.name === 'f_i') || raws.find((r) => /_/.test(r.name)); ok(!!lig, 'Ligatur in der Testdatei: ' + (lig && lig.name));
for (const k in lig.layers) { const L = lig.layers[k]; L.anchors = (L.anchors || []).filter((a) => !/^caret_/.test(a.name)).concat([{ name: 'caret_1', x: 300, y: 0 }]); }
const r = GW.buildFont(project, raws, { instance: inst }); fs.writeFileSync('/tmp/ligcaret.otf', r.otf);
const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', `from fontTools.ttLib import TTFont
f=TTFont('/tmp/ligcaret.otf'); g=f['GDEF'].table; lc=g.LigCaretList
print(lc.Coverage.glyphs if lc else None, [c.Coordinate for c in lc.LigGlyph[0].CaretValue] if lc else None)`]).toString().trim();
ok(/300/.test(out), 'GDEF LigCaretList mit Caret bei 300: ' + out);
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
