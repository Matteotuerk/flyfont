// Runde 3 (Zuteilung Bauteile): salt aus ss01, @MMK-Klassen, unbekannter Lookup und zu lange Tags als Fehler (FE3-096/110/116/122)
import fs from 'fs'; import { execFileSync } from 'child_process';
import * as GW from '../engine/fontbuilder.js'; import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const d = GW.parsePlist(fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8'));
const build = (fea, extra) => { const r = GW.parseGlyphsFile(d); const P = r.project; P.features = fea; if (extra) extra(P, r); const w = []; const b = GW.buildFont(P, r.raws, { warnings: w }); return { b, w: w.concat(b.warnings || []) }; };
// @MMK-Klassen aus den Kerning-Gruppen
let o = build('feature kern {\npos @MMK_L_A @MMK_R_A -50;\n} kern;\n');
ok(!o.w.some((x) => /MMK/.test(x)), '@MMK_L_A / @MMK_R_A bekannt: ' + (o.w.filter((x) => /MMK/.test(x)).join(' | ') || 'keine Warnung'));
// salt dupliziert ss01 (automatische Features)
const auto = GW.autoFeaCode(['A', 'A.ss01', 'B'], '', []);
const code = typeof auto === 'string' ? auto : auto.code;
ok(/feature salt\s*\{[^}]*sub A by A\.ss01;/.test(code), 'salt enthält die ss01-Regel');
const auto2 = GW.autoFeaCode(['A', 'A.ss01', 'B'], 'feature salt { sub B by A; } salt;', []); const code2 = typeof auto2 === 'string' ? auto2 : auto2.code;
ok(!/feature salt/.test(code2), 'eigenes salt: keine Automatik');
// Fehlerliste (wie die Prüfung in Font Info und Export)
const errs = (fea) => { const e = [], w = []; try { compileFeatures(fea, { glyphNames: ['A', 'B', 'Adieresis'], warnings: w, errors: e }); } catch (x) { e.push({ msg: x.message }); } return e.map((x) => x.msg).join(' | '); };
ok(/Unknown lookup “NOPE”/.test(errs('feature liga {\nlookup NOPE;\n} liga;\n')), 'unbekannter Lookup ist ein Fehler');
ok(/at most four/.test(errs('feature ss011 {\nsub A by Adieresis;\n} ss011;\n')), 'Tag mit 5 Zeichen ist ein Fehler');
ok(errs('feature ss01 {\nsub A by Adieresis;\n} ss01;\n') === '', 'gültiger Code ohne Fehler');
ok(errs('anon sbit {\n  72 % some data\n} sbit;\nfeature liga {\nsub A by B;\n} liga;\n') === '', 'anon-Block wird übergangen');
console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
