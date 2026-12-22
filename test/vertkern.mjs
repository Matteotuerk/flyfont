// Handbuch A204: senkrechtes Kerning und obere/untere Kerning-Gruppen – .glyphs hin und zurück, Export als vkrn
import fs from 'fs'; import { execFileSync } from 'child_process'; import * as GW from '../engine/fontbuilder.js'; import { Font, vertKernValue } from '../src/model.js'; import { buildGlyphsText, readLayers } from '../src/glyphsio.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
let t = fs.readFileSync(process.argv[2], 'utf8');
t = t.replace('glyphname = A;', 'glyphname = A;\nkernBottom = AB;').replace('glyphname = n;', 'glyphname = n;\nkernTop = VT;');
const d0 = GW.parsePlist(t); const mid = d0.fontMaster[0].id;
t = t.replace(/\nkerningLTR = /, '\nkerningVertical = {\n"' + mid + '" = {\n"@MMK_T_AB" = {\n"@MMK_B_VT" = -40;\n};\n};\n};\nkerningLTR = ');
const load = (x) => { const d = GW.parsePlist(x); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); return f; };
const f = load(t); const m0 = f.masters[0];
ok(f.glyph('A').bottomGroup === 'AB' && f.glyph('n').topGroup === 'VT', 'obere/untere Gruppen gelesen');
ok(vertKernValue(f, 'A', 'n', m0) === -40, 'senkrechtes Kerning A über n = -40 (' + vertKernValue(f, 'A', 'n', m0) + ')');
const out = buildGlyphsText(f); const f2 = load(out);
ok(/kernTop = VT/.test(out) && /kernBottom = AB/.test(out) && vertKernValue(f2, 'A', 'n', f2.masters[0]) === -40, '.glyphs hin und zurück verlustfrei');
const { project, raws } = f.toEngine(); const r = GW.buildFont(project, raws, { instance: { name: 'R', loc: project.masters[0].loc } }); fs.writeFileSync('/tmp/vertkern.otf', r.otf);
const py = execFileSync('/tmp/ttfa/v/bin/python', ['-c', `from fontTools.ttLib import TTFont
f=TTFont('/tmp/vertkern.otf'); g=f['GPOS'].table
fs=[fr.FeatureTag for fr in g.FeatureList.FeatureRecord]
out=[]
for fr in g.FeatureList.FeatureRecord:
  if fr.FeatureTag!='vkrn': continue
  for li in fr.Feature.LookupListIndex:
    for st in g.LookupList.Lookup[li].SubTable:
      for i,gn in enumerate(st.Coverage.glyphs):
        for pv in st.PairSet[i].PairValueRecord: out.append((gn,pv.SecondGlyph,pv.Value1.YAdvance))
print('vkrn' in fs, out[:3])`]).toString().trim();
ok(/True/.test(py) && /'A', 'n', -40/.test(py), 'Export: vkrn mit A–n YAdvance -40: ' + py);
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
