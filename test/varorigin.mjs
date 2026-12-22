// Alias „Variation Font Origin“ (ältere Schreibweise) wird gelesen und mit demselben Namen zurückgeschrieben
import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readLayers } from '../src/glyphsio.js';
let f = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) f++; };
const t0 = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
const d0 = GW.parsePlist(t0); const mid = d0.fontMaster[1].id;
const t = t0.replace(/\ndate = /, '\ncustomParameters = (\n{\nname = "Variation Font Origin";\nvalue = "' + mid + '";\n}\n);\ndate = ');
ok(t !== t0, 'Testdatei mit Alias');
const load = (x) => { const d = GW.parsePlist(x); const fo = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, fo); return fo; };
const fo = load(t); ok(fo.project.variableOrigin === d0.fontMaster[1].name, 'Ursprung = ' + fo.project.variableOrigin);
ok(!(fo.project.customParams || []).some((c) => c.name === 'Variation Font Origin'), 'nicht doppelt als unbekannter Parameter');
const out = buildGlyphsText(fo); ok(/Variation Font Origin/.test(out) && !/Variable Font Origin/.test(out), 'zurückgeschrieben unter dem alten Namen');
ok(load(out).project.variableOrigin === fo.project.variableOrigin, 'Rundreise stabil');
process.exit(f ? 1 : 0);
