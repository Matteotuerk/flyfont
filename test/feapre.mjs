// #ifdef VARIABLE und condition im Feature-Code (statische Instanzen und variable Schrift)
import fs from 'fs';
import * as GW from '../engine/fontbuilder.js';
import { buildVariableFont } from '../engine/variable.js';
import { preprocessFea, applyConditions, parseCondition } from '../engine/feapre.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const src = 'feature salt {\n#ifdef VARIABLE\n  sub a by b;\n#else\n  sub a by c;\n#endif\n} salt;\n';
ok(/sub a by b/.test(preprocessFea(src, { variable: true })) && !/sub a by c/.test(preprocessFea(src, { variable: true })), '#ifdef VARIABLE: variabler Zweig');
ok(/sub a by c/.test(preprocessFea(src)) && !/sub a by b/.test(preprocessFea(src)), '#else: statischer Zweig');
ok(preprocessFea(src).split('\n').length === src.split('\n').length, 'Zeilenzahl bleibt');
ok(JSON.stringify(parseCondition('400 < wght < 700')) === '[{"tag":"wght","min":400,"max":700}]' && parseCondition('wght > 600')[0].max === Infinity && parseCondition('600 < wght, wdth < 80').length === 2, 'Bedingungen lesen');
const c2 = 'feature rvrn {\ncondition 600 < wght;\nsub a by b;\n} rvrn;\n';
ok(/sub a by b/.test(applyConditions(c2, { loc: { wght: 700 } }).code) && !/sub a by b/.test(applyConditions(c2, { loc: { wght: 400 } }).code), 'statisch: nur im Bereich');
const vb = applyConditions(c2, { variable: true }); ok(vb.blocks.length === 1 && vb.blocks[0].subs[0].join() === 'a,b' && !/sub a by b/.test(vb.code), 'variabel: als FeatureVariation');
// echte Schrift
const d = GW.parsePlist(fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8')); const r = GW.parseGlyphsFile(d);
const P = r.project; P.features = 'feature salt {\n#ifdef VARIABLE\ncondition 150 < wght;\nsub A by Adieresis;\n#else\ncondition 150 < wght;\nsub A by Adieresis;\n#endif\n} salt;\n';
const gsubHas = (bytes) => { const { tables } = GW.readTables(bytes); const g = tables.GSUB; return g ? String.fromCharCode(...g).includes('salt') : false; };
const locs = P.masters.map((m) => m.loc); const lo = Math.min(...locs), hi = Math.max(...locs);
const bLo = GW.buildFont(P, r.raws, { instance: { name: 'Lo', loc: lo } }); const bHi = GW.buildFont(P, r.raws, { instance: { name: 'Hi', loc: hi } });
ok(!gsubHas(bLo.otf) && gsubHas(bHi.otf), 'statische Instanzen: salt nur bei wght ' + hi + ' (nicht ' + lo + ')');
const vf = buildVariableFont(P, r.raws, {}); const { tables } = GW.readTables(vf.ttf); const g = tables.GSUB; const ver = g ? (g[0] << 24 | g[1] << 16 | g[2] << 8 | g[3]) : 0;
ok(ver === 0x00010001, 'variable Schrift: GSUB 1.1 mit FeatureVariations (' + ver.toString(16) + ')');
process.exit(fails ? 1 : 0);
