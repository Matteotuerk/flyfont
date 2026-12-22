// Runde 4 FE3-121: table-Blöcke (GDEF/OS2/hhea/vhea/head/name) und cvParameters im Feature-Code wirken beim Export
import fs from 'fs'; import { execFileSync } from 'child_process'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { readLayers } from '../src/glyphsio.js'; import * as OLmod from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const d = GW.parsePlist(fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f);
const { project, raws } = f.toEngine(); const inst = { name: 'R', loc: project.masters[0].loc };
const names = raws.map((r) => r.name); const A = names.includes('A') ? 'A' : names[1], n = names.includes('n') ? 'n' : names[2];
project.features = (project.features || '') + `
table GDEF { GlyphClassDef [${A}], , [${n}], ; LigatureCaretByPos ${A} 222; } GDEF;
table OS/2 { TypoAscender 777; TypoDescender -233; winAscent 999; FSType 4; Vendor "ABCD"; Panose 2 0 5 3 0 0 0 0 0 0; XHeight 501; WeightClass 450; } OS/2;
table hhea { Ascender 888; LineGap 12; } hhea;
table head { FontRevision 2.5; } head;
table name { nameid 9 "Feature Designer"; nameid 9 3 1 0x407 "Gestalter"; } name;
feature cv01 { cvParameters { FeatUILabelNameID { name "Alternate A"; }; SampleTextNameID { name "AAA"; }; ParamUILabelNameID { name "Flat"; }; Character 0x41; }; sub ${A} by ${n}; } cv01;
`;
const warnings = []; const r = GW.buildFont(project, raws, { instance: inst, warnings }); fs.writeFileSync('/tmp/featables.otf', r.otf);
const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', `from fontTools.ttLib import TTFont
f=TTFont('/tmp/featables.otf'); o=f['OS/2']; h=f['hhea']; g=f['GDEF'].table; nm=f['name']
cd=g.GlyphClassDef.classDefs; lc=g.LigCaretList
print(o.sTypoAscender, o.sTypoDescender, o.usWinAscent, o.fsType, o.achVendID, o.panose.bFamilyType, o.panose.bWeight, o.sxHeight, o.usWeightClass)
print(h.ascent, h.lineGap, round(f['head'].fontRevision,3))
print(cd.get('${A}'), cd.get('${n}'), lc.Coverage.glyphs, [c.Coordinate for c in lc.LigGlyph[0].CaretValue])
print(nm.getDebugName(9), nm.getName(9,3,1,0x407).toUnicode())
fr=[x for x in f['GSUB'].table.FeatureList.FeatureRecord if x.FeatureTag=='cv01'][0].Feature.FeatureParams
print(nm.getDebugName(fr.FeatUILabelNameID), nm.getDebugName(fr.SampleTextNameID), fr.NumNamedParameters, nm.getDebugName(fr.FirstParamUILabelNameID), fr.Character)`]).toString().trim().split('\n');
ok(out[0] === '777 -233 999 4 ABCD 2 5 501 450', 'OS/2-Felder aus table OS/2: ' + out[0]);
ok(out[1] === '888 12 2.5', 'hhea + head: ' + out[1]);
ok(out[2] === `1 3 ['${A}'] [222]`, 'GDEF Klassen + Caret: ' + out[2]);
ok(out[3] === 'Feature Designer Gestalter', 'name-Einträge mit Sprache: ' + out[3]);
ok(out[4] === 'Alternate A AAA 1 Flat [65]', 'cvParameters → FeatureParams: ' + out[4]);
ok(!warnings.some((w) => /table|cvParameters/.test(w)), 'keine Warnungen ' + warnings.filter((w) => /table|cvPar/.test(w)).join(' | '));
/* include(datei.fea): Inhalt wird eingesetzt, auch verschachtelt und in Features; fehlende Datei = Fehler mit Zeile */
const OL = OLmod;
const files = { 'features/kern.fea': `include(sub/more.fea);\nfeature liga { sub ${A} ${n} by ${n}; } liga;`, 'features/sub/more.fea': `@INC = [${A} ${n}];`, 'inner.fea': `sub ${n} by ${A};` };
OL.setIncludeProvider((p) => { for (const k in files) if (k.endsWith(p.replace(/^\.\.?\//, ''))) return files[k]; return null; });
const w2 = [], e2 = []; const c2 = OL.compileFeatures(`include(features/kern.fea);\nfeature salt { include(inner.fea); sub @INC by ${n}; } salt;\ninclude(missing.fea);`, { glyphNames: names, warnings: w2, errors: e2 });
ok(c2.feats.some((x) => x.tag === 'liga') && c2.feats.some((x) => x.tag === 'salt') && !w2.some((w) => /INC|kern|inner/.test(w)), 'include setzt Code ein (verschachtelt, auch im Feature) ' + w2.join(' | '));
ok(e2.some((e) => e.line === 3 && /missing\.fea/.test(e.msg)), 'fehlende include-Datei: Fehler in Zeile 3 ' + JSON.stringify(e2));
OL.setIncludeProvider(null);
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
