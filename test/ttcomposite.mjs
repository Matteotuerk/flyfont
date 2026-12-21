// TrueType-Komposit-Glyphen (P87/P88): statische TTF; Prüfung mit fontTools, wenn /tmp/ttfa/v/bin/python3 da ist
import fs from 'fs'; import { execFileSync } from 'child_process'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { readLayers } from '../src/glyphsio.js';
import { compositePlan, compositeTTF } from '../engine/ttcomposite.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const d = GW.parsePlist(fs.readFileSync(process.argv[2], 'utf8')); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f);
const { project, raws } = f.toEngine();
const build = (pj) => { const r = GW.buildFont(pj, raws, { instance: { name: 'R', loc: pj.masters[0].loc }, ttf: true, removeOverlap: true }); const c = compositeTTF(r.ttf, r.names, compositePlan(pj, r.glyphs)); return { r, ...c }; };
const PY = '/tmp/ttfa/v/bin/python3'; const hasFT = fs.existsSync(PY);
const ft = (bytes, code) => { fs.writeFileSync('/tmp/_tc.ttf', bytes); return execFileSync(PY, ['-c', 'from fontTools.ttLib import TTFont\nfrom fontTools.pens.recordingPen import DecomposingRecordingPen\nf=TTFont("/tmp/_tc.ttf")\ngs=f.getGlyphSet()\n' + code], { encoding: 'utf8' }).trim(); };
const a = build(project); ok(a.n === 1, 'Adieresis als Komposit; adieresis nicht (Remove Overlap verändert dort das a), Smart-Komponenten h m n bleiben Umriss: ' + a.n);
const KO = { name: 'Keep Overlapping Components', value: 1 }; const ko = build({ ...project, customParams: [...(project.customParams || []), KO] }); ok(ko.n === 2, 'Keep Overlapping Components: auch adieresis');
if (hasFT) {
  ok(ft(ko.ttf, 'g=f["glyf"]\nprint(",".join(n for n in f.getGlyphOrder() if g[n].isComposite()))') === 'Adieresis,adieresis', 'fontTools sieht Komposits Adieresis, adieresis');
  // Umriss identisch zur aufgelösten Fassung
  const code = 'import sys\nres=[]\nfor n in ["Adieresis","adieresis"]:\n  p=DecomposingRecordingPen(gs); gs[n].draw(p); res.append(str(sorted(map(str,p.value))))\nprint("|".join(res))';
  ok(ft(a.ttf, code) === ft(a.r.ttf, code), 'aufgelöste Umrisse gleich wie vorher');
  ft(ko.ttf, 'pass');
  ok(/maxComponentElements value="2"/.test(execFileSync(PY, ['-m', 'fontTools.ttx', '-q', '-t', 'maxp', '-o', '-', '/tmp/_tc.ttf'], { encoding: 'utf8' })), 'maxp maxComponentElements = 2');
  ok(ft(a.ttf, 'print(f["hmtx"]["adieresis"][1] == f["glyf"]["adieresis"].xMin if hasattr(f["glyf"]["adieresis"],"xMin") else "nobb")') === 'True', 'lsb = xMin');
} else console.log('(fontTools fehlt – nur interne Prüfungen)');
// Decompose Glyphs
const b = build({ ...project, customParams: [...(project.customParams || []), { name: 'Decompose Glyphs', value: ['Adieresis'] }] }); ok(b.n === 0, 'Decompose Glyphs: Adieresis bleibt Umriss');
// transformierte Komponente: nur mit Keep Transformed Components
const g = f.glyph('adieresis'); for (const m of f.masters) { const c = g.layers[m].components.find((x) => x.ref === 'dieresis'); c.sx = 1.2; c.sy = 1.2; }
const p2 = f.toEngine(); const bt = (pj) => { const r = GW.buildFont(pj, p2.raws, { instance: { name: 'R', loc: pj.masters[0].loc }, ttf: true, removeOverlap: true }); return compositeTTF(r.ttf, r.names, compositePlan(pj, r.glyphs)); };
{ const n0 = bt({ ...p2.project, customParams: [...(p2.project.customParams || []), KO] }).n; ok(n0 === 1, 'skalierte Komponente: Standard = auflösen: ' + n0); }
const kt = bt({ ...p2.project, customParams: [...(p2.project.customParams || []), { name: 'Keep Transformed Components', value: 1 }, KO] }); ok(kt.n === 2, 'Keep Transformed Components: auch skalierte Komponente als Komposit');
if (hasFT) ok(ft(kt.ttf, 'print([vars(c) for c in f["glyf"]["adieresis"].components])').includes('1.2'), 'Skalierung 1.2 im Komposit');

// Variable Font: Komposits mit gvar-Deltas der Komponenten; Umrisse an mehreren Stellen gleich wie ohne Komposits
{ const P0 = f.toEngine(); for (const m of f.masters) { const c = f.glyph('adieresis').layers[m].components.find((x) => x.ref === 'dieresis'); delete c.sx; delete c.sy; } const V = f.toEngine();
  const vf = GW.buildVariableFont(V.project, V.raws, {}); const vf0 = GW.buildVariableFont(V.project, V.raws, { noComposites: true });
  ok((vf.warnings || []).some((w) => /TrueType-Komposit/.test(w)), 'VF: ' + ((vf.warnings || []).find((w) => /Komposit/.test(w)) || 'keine Komposits'));
  if (hasFT) { fs.writeFileSync('/tmp/_vf0.ttf', vf0.ttf);
    const comp = ft(vf.ttf, 'g=f["glyf"]\nprint(",".join(n for n in f.getGlyphOrder() if g[n].isComposite()))'); ok(comp.length > 0, 'VF-Komposits: ' + comp);
    const axes = ft(vf.ttf, 'a=f["fvar"].axes[0]\nprint(a.axisTag, a.minValue, a.maxValue)').split(' ');
    const code = (ttfPath) => 'from fontTools.varLib.instancer import instantiateVariableFont\nfrom fontTools.ttLib import TTFont\nimport sys\nres=[]\nfor v in [' + [+axes[1], (+axes[1] + +axes[2]) / 2, +axes[2]].join(',') + ']:\n  i=instantiateVariableFont(TTFont("' + ttfPath + '"),{"' + axes[0] + '":v})\n  gs=i.getGlyphSet()\n  for n in ["Adieresis","adieresis"]:\n    p=DecomposingRecordingPen(gs); gs[n].draw(p); res.append(n+str(v)+":"+str([(o,tuple((round(a,3),round(b,3)) for a,b in q)) for o,q in p.value])+str(i["hmtx"][n]))\nprint("|".join(res))';
    const A = ft(vf.ttf, code('/tmp/_tc.ttf')); const B = ft(vf0.ttf, code('/tmp/_vf0.ttf'));
    { const AA = A.split('|'), BB = B.split('|'); const k = AA.findIndex((x, i) => x !== BB[i]); let j = 0; if (k >= 0) while (AA[k][j] === BB[k][j]) j++; ok(A === B, 'VF mit Komposits: Instanzen Minimum/Mitte/Maximum identisch zu aufgelöst' + (k < 0 ? '' : ' – ' + AA[k].slice(0, 14) + ' … ' + AA[k].slice(j - 40, j + 60) + ' ≠ ' + BB[k].slice(j - 40, j + 60))); }
    fs.writeFileSync('/tmp/_tc.ttf', vf.ttf); ok(/maxComponentElements value="2"/.test(execFileSync(PY, ['-m', 'fontTools.ttx', '-q', '-t', 'maxp', '-o', '-', '/tmp/_tc.ttf'], { encoding: 'utf8' })), 'VF maxp Komponenten');
  } }
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
